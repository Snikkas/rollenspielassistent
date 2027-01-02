// Ein Raum pro Charakter. Der Baum ist die Wahrheit für Text, Zeilen und Werte.
// Lebenspunkte, Status und Wunden bleiben auf dem Kampfkanal.

import * as Y from './vendor/yjs.js';
import { hooks } from './ui-hooks.js';
import { S, UI, CLOUD, LIVE_TAB_ID, captureScrollState, restoreScrollState, save, saveLastActiveTab } from './state.js';
import { $ } from './utils.js';
import { projectSheet, applyProjection } from './sheet-proj.js';
import { readTree, mergeLocal, findYText } from './sheet-bind.js';

const COLORS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
const TAB_LABEL = { attributes: 'Attribute', skills: 'Fertigkeiten', powers: 'Kräfte', equipment: 'Ausrüstung', chronicle: 'Chronik' };
const FIELD_LABEL = {
  'profile.name': 'Name', 'profile.ancestry': 'Volk', 'profile.concept': 'Konzept',
  equipNotes: 'Notizen', 'bio.aussehen': 'Aussehen', 'bio.persoenlichkeit': 'Persönlichkeit',
  'bio.faehigkeiten': 'Fähigkeiten', 'bio.persoenlicheDaten': 'Daten', 'bio.geschichte': 'Geschichte', 'bio.notizen': 'Notizen'
};

let epoch = 0;
let doc = null;
let charId = '';
let canWrite = false;
let ready = false;
let echo = null;
let joined = null;
let appliedGen = '';
let ackSv = null;
let pulling = false;
let pullAgain = false;
let pushing = false;
let pushAgain = false;
let applying = false;
let pullTimer = 0;
let syncTimer = 0;
let locusTimer = 0;
let renderAf = 0;
let renderHold = 0;
let paintAf = 0;
let bound = false;
let obs = null;
let quietUntil = 0;
let lastSig = '';
let locusSig = '';
let lastSentLocus = '';
let heldLocus = null;
const seen = new Set();
const loci = new Map();
let roomWarn = '';

function actorName() {
  return String(CLOUD.currentUser || (CLOUD.isAdmin ? 'Admin' : '')).trim().slice(0, 48);
}

function colorOf(name) {
  const s = String(name || '');
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 33 + s.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

function bytesToB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 1) s += String.fromCharCode(u8[i]);
  return btoa(s);
}

function b64ToBytes(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function tree() {
  return doc ? doc.getMap('tree') : null;
}

function endpoint() {
  return hooks.getCloudEndpoint?.() || '';
}

async function postRoom(payload) {
  const url = endpoint();
  if (!url) throw new Error('Kein Server');
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function pathOf(el) {
  if (!el?.dataset) return '';
  if (el.dataset.bind) return el.dataset.bind;
  if (el.dataset.bindRtf) return el.dataset.bindRtf;
  if (el.dataset.bio) return `bio.${el.dataset.bio}`;
  if (el.dataset.qnote) return `combatNotes.${el.dataset.qnote}`;
  if (el.dataset.cnContent) return `campaignNotes.${el.dataset.cnContent}.content`;
  if (el.dataset.pwf) {
    const [kind, id, field] = String(el.dataset.pwf).split(':');
    if (!id || !field) return '';
    return `${kind === 'augment' ? 'augments' : 'powers'}.${id}.${field}`;
  }
  return '';
}

function fieldLabel(path, tab) {
  if (FIELD_LABEL[path]) return FIELD_LABEL[path];
  if (path.startsWith('powers.')) return 'Kraft';
  if (path.startsWith('augments.')) return 'Augment';
  if (path.startsWith('skills.')) return 'Fertigkeit';
  if (path.startsWith('weapons.') || path.startsWith('armors.') || path.startsWith('inventory.')) return 'Ausrüstung';
  if (path.startsWith('campaignNotes.')) return 'Notiz';
  return TAB_LABEL[tab] || 'Bogen';
}

function findEl(path) {
  if (!path || typeof document === 'undefined') return null;
  const sel = (attr, val) => document.querySelector(`[${attr}="${CSS.escape(val)}"]`);
  if (path.startsWith('bio.')) return sel('data-bio', path.slice(4));
  if (path.startsWith('combatNotes.')) return sel('data-qnote', path.slice(12));
  const note = path.match(/^campaignNotes\.([^.]+)\.content$/);
  if (note) return sel('data-cn-content', note[1]);
  const pw = path.match(/^(powers|augments)\.([^.]+)\.([^.]+)$/);
  if (pw) return sel('data-pwf', `${pw[1] === 'augments' ? 'augment' : 'power'}:${pw[2]}:${pw[3]}`);
  return sel('data-bind', path) || sel('data-bind-rtf', path);
}

function caretOffset(el) {
  if (!el) return 0;
  if (typeof el.selectionStart === 'number') return el.selectionStart;
  const sel = document.getSelection?.();
  if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return 0;
  const range = sel.getRangeAt(0).cloneRange();
  const pre = range.cloneRange();
  pre.selectNodeContents(el);
  pre.setEnd(range.startContainer, range.startOffset);
  return pre.toString().length;
}

function captureRel() {
  const el = document.activeElement;
  const path = pathOf(el);
  if (!path || !doc) return null;
  const offset = caretOffset(el);
  const ytext = findYText(tree(), path);
  if (!ytext) return { path, offset, wasActive: true };
  try {
    return { path, offset, wasActive: true, rel: Y.createRelativePositionFromTypeIndex(ytext, offset) };
  } catch (e) {
    return { path, offset, wasActive: true };
  }
}

function safeHtmlIndex(html, index) {
  const i = Math.max(0, Math.min(html.length, index || 0));
  const lt = html.lastIndexOf('<', i);
  const gt = html.lastIndexOf('>', i);
  if (lt > gt) {
    const close = html.indexOf('>', i);
    return close === -1 ? html.length : close + 1;
  }
  return i;
}

function setHtmlCaret(el, html, index) {
  const idx = safeHtmlIndex(html, index);
  el.innerHTML = `${html.slice(0, idx)}<!--c-->${html.slice(idx)}`;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_COMMENT);
  let node = walker.nextNode();
  while (node && node.nodeValue !== 'c') node = walker.nextNode();
  if (!node) return;
  const range = document.createRange();
  range.setStartBefore(node);
  range.collapse(true);
  node.remove();
  const sel = document.getSelection?.();
  if (!sel) return;
  sel.removeAllRanges();
  sel.addRange(range);
}

function restoreField(rel) {
  if (!rel?.path) return;
  const el = findEl(rel.path);
  if (!el) return;
  const ytext = findYText(tree(), rel.path);
  if (!ytext) return;
  let index = rel.offset || 0;
  if (rel.rel) {
    try {
      const abs = Y.createAbsolutePositionFromRelativePosition(rel.rel, doc);
      if (abs && typeof abs.index === 'number') index = abs.index;
    } catch (e) {}
  }
  if (rel.wasActive && document.activeElement !== el) {
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (err) {} }
  }
  const next = ytext.toString();
  if (el.isContentEditable) {
    if (el.innerHTML !== next) setHtmlCaret(el, next, index);
    return;
  }
  if ('value' in el && el.value !== next) el.value = next;
  try { el.setSelectionRange(index, index); } catch (e) {}
}

function editingText() {
  const el = document.activeElement;
  if (!el || el === document.body) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName === 'INPUT') {
    const type = String(el.type || 'text');
    return !['checkbox', 'radio', 'button', 'range', 'color', 'file'].includes(type);
  }
  return false;
}

function projSig(proj) {
  try { return JSON.stringify(proj ?? null); } catch (e) { return ''; }
}

function isValidSheetProj(proj, sheet = S) {
  if (!proj || typeof proj !== 'object' || Array.isArray(proj)) return false;
  if (sheet?.profile && typeof sheet.profile === 'object' && (!proj.profile || typeof proj.profile !== 'object')) return false;
  if (sheet?.attributes && typeof sheet.attributes === 'object' && (!proj.attributes || typeof proj.attributes !== 'object')) return false;
  if (sheet?.secondary && typeof sheet.secondary === 'object' && (!proj.secondary || typeof proj.secondary !== 'object')) return false;
  return Object.keys(proj).length > 0;
}

function applyDocToSheet() {
  const ymap = tree();
  if (!ymap) return;
  const proj = readTree(ymap);
  if (!isValidSheetProj(proj, S)) return;
  applying = true;
  try {
    const sig = projSig(proj);
    applyProjection(S, proj);
    echo = proj;
    if (sig && sig === lastSig) return;
    lastSig = sig;
    scheduleRender();
    if (!CLOUD.viewingRemote) save(false);
  } finally {
    applying = false;
  }
}

function absorb(data) {
  if (!doc || !data) return;
  if (data.unchanged || data.pending) {
    roomWarn = '';
    return;
  }
  const isDelta = Boolean(data.delta && appliedGen && data.snap?.gen === appliedGen);
  if (!isDelta && !data?.snap?.stateB64) return;
  const during = projectSheet(S);
  const base = ready ? (echo || during) : joined;
  let changed = false;
  if (!isDelta) {
    if (data.snap.gen && data.snap.gen !== appliedGen && appliedGen) {
      const fresh = new Y.Doc();
      doc.destroy();
      doc = fresh;
      doc.on('update', onUpdate);
      ackSv = null;
      seen.clear();
      changed = true;
    }
    if (!appliedGen || data.snap.gen !== appliedGen) {
      try { Y.applyUpdate(doc, b64ToBytes(data.snap.stateB64), 'remote'); changed = true; } catch (e) { roomWarn = 'Raum-Snapshot unlesbar'; }
    }
  }
  for (const op of data.ops || []) {
    if (!op?.updateB64 || (op.id && seen.has(op.id))) continue;
    try { Y.applyUpdate(doc, b64ToBytes(op.updateB64), 'remote'); changed = true; } catch (e) { continue; }
    if (op.id) seen.add(op.id);
  }
  if (!isValidSheetProj(readTree(tree()), S)) {
    roomWarn = '';
    return;
  }
  if (!isDelta) appliedGen = data.snap.gen || appliedGen;
  if (!changed && ready) return;
  ackSv = Y.encodeStateVector(doc);
  ready = true;
  roomWarn = '';
  if (canWrite && base) mergeLocal(Y, tree(), base, during);
  applyDocToSheet();
}

function schedulePullTimer() {
  clearTimeout(pullTimer);
  pullTimer = 0;
  if (!charId) return;
  const delay = CLOUD.diceConnected ? 8000 : 2500;
  const my = epoch;
  pullTimer = setTimeout(() => {
    pullTimer = 0;
    if (my !== epoch || !charId) return;
    if (document.hidden) {
      schedulePullTimer();
      return;
    }
    pull({ urgent: false });
  }, delay);
}

async function pull({ urgent = false } = {}) {
  if (!charId) return;
  if (pulling) {
    if (urgent) pullAgain = true;
    return;
  }
  clearTimeout(pullTimer);
  pullTimer = 0;
  const my = epoch;
  pulling = true;
  try {
    const payload = {
      action: 'sheetRoomPull',
      charId
    };
    if (appliedGen && ready) {
      payload.knownGen = appliedGen;
      payload.knownOpIds = [...seen].slice(-200);
    }
    const { status, data } = await postRoom(payload);
    if (my !== epoch) return;
    if (status === 401) {
      if (hooks.onPossibleSessionExpired) {
        const alive = await hooks.onPossibleSessionExpired();
        if (alive) {
          if (my === epoch) roomWarn = 'Sitzung wird geprüft';
          return;
        }
      }
      stopSheetRoom();
      if (!hooks.onPossibleSessionExpired) hooks.onSessionExpired?.();
      return;
    }
    if (status === 200 && data?.ok) absorb(data);
    else roomWarn = 'Raum nicht erreichbar';
  } catch (e) {
    if (my === epoch) roomWarn = 'Raum nicht erreichbar';
  } finally {
    if (my === epoch) {
      pulling = false;
      if (pullAgain) {
        pullAgain = false;
        pull({ urgent: false });
      } else {
        schedulePullTimer();
      }
    }
  }
}

function onUpdate(update, origin) {
  if (origin !== 'local' || !canWrite || !ready) return;
  queuePush();
}

function queuePush() {
  if (!canWrite || !ready) return;
  if (pushing) { pushAgain = true; return; }
  flushPush();
}

async function flushPush() {
  if (!doc || !canWrite || pushing) return;
  pushing = true;
  const my = epoch;
  try {
    const svAtEncode = Y.encodeStateVector(doc);
    const update = Y.encodeStateAsUpdate(doc, ackSv || undefined);
    if (update.length <= 2) return;
    const updateB64 = bytesToB64(update);
    const { status, data } = await postRoom({
      action: 'sheetRoomPush',
      charId,
      updateB64,
      tabId: LIVE_TAB_ID
    });
    if (my !== epoch) return;
    if (status === 401) {
      if (hooks.onPossibleSessionExpired) {
        const alive = await hooks.onPossibleSessionExpired();
        if (alive) {
          if (my === epoch) {
            roomWarn = 'Änderung wartet';
            setTimeout(() => { if (my === epoch) flushPush(); }, 1600);
          }
          return;
        }
      }
      stopSheetRoom();
      if (!hooks.onPossibleSessionExpired) hooks.onSessionExpired?.();
      return;
    }
    if (status === 403) { canWrite = false; roomWarn = 'Nur Ansicht'; return; }
    if (status !== 200 || !data?.ok) { roomWarn = 'Änderung wartet'; setTimeout(() => { if (my === epoch) flushPush(); }, 1600); return; }
    ackSv = svAtEncode;
    roomWarn = '';
    if (data.id) seen.add(data.id);
    const msg = { type: 'sheet_room', charId, id: data.id, tabId: LIVE_TAB_ID, actorUser: actorName() };
    if (updateB64.length < 3200) msg.updateB64 = updateB64;
    else msg.pull = true;
    hooks.sendLiveBroadcast?.(msg);
  } catch (e) {
    if (my === epoch) setTimeout(() => flushPush(), 1600);
  } finally {
    pushing = false;
    if (pushAgain && my === epoch) { pushAgain = false; queuePush(); }
  }
}

function publishLocal() {
  if (!ready || applying || !canWrite || !doc) return;
  const local = projectSheet(S);
  if (projSig(local) === projSig(echo)) return;
  mergeLocal(Y, tree(), echo || local, local);
  echo = readTree(tree());
  lastSig = projSig(echo);
}

export function onSheetEdited() {
  if (!ready || applying) return;
  clearTimeout(syncTimer);
  publishLocal();
}

function onInput() {
  if (!charId || applying || Date.now() < quietUntil) return;
  onSheetEdited();
}

function scheduleLocus() {
  clearTimeout(locusTimer);
  locusTimer = setTimeout(() => sendLocus(), 120);
}

function sendLocus() {
  if (!charId || !actorName()) return;
  const el = document.activeElement;
  let path = pathOf(el);
  let tab = S.activeTab || '';
  let widget = el?.closest?.('[data-wg-id]')?.dataset?.wgId || '';
  if (path) heldLocus = { path, tab, widget, at: Date.now() };
  else if (heldLocus && Date.now() - heldLocus.at < 5000) {
    path = heldLocus.path;
    tab = heldLocus.tab;
    widget = heldLocus.widget;
  } else {
    heldLocus = null;
  }
  const key = `${tab}|${widget}|${path}`;
  if (key === lastSentLocus) return;
  lastSentLocus = key;
  hooks.sendLiveBroadcast?.({
    type: 'sheet_locus',
    charId,
    user: actorName(),
    tabId: LIVE_TAB_ID,
    tab,
    widget,
    path,
    tsMs: Date.now()
  });
}

function noteLocus(msg) {
  const id = String(msg?.charId || '');
  const tabId = String(msg?.tabId || '');
  if (!id || id !== charId || !tabId || tabId === LIVE_TAB_ID) return;
  const user = String(msg.user || '').trim().slice(0, 48);
  if (!user) return;
  loci.set(tabId, {
    user,
    tab: String(msg.tab || ''),
    widget: String(msg.widget || ''),
    path: String(msg.path || '').slice(0, 180),
    offset: Number(msg.offset) || 0,
    writing: Boolean(msg.writing),
    at: Date.now(),
    color: colorOf(user)
  });
  schedulePaint();
}

function liveLoci() {
  const now = Date.now();
  const out = [];
  for (const [tabId, loc] of loci) {
    if (!loc || now - loc.at > 20000) { loci.delete(tabId); continue; }
    out.push({ tabId, ...loc });
  }
  return out;
}

function schedulePaint() {
  if (paintAf) return;
  paintAf = requestAnimationFrame(() => { paintAf = 0; paintLocus(); });
}

function clearPaint() {
  document.querySelectorAll('.sheet-locus-ring').forEach((el) => {
    el.classList.remove('sheet-locus-ring', 'sheet-locus-c1', 'sheet-locus-c2', 'sheet-locus-c3', 'sheet-locus-c4', 'sheet-locus-c5', 'sheet-locus-c6');
    el.removeAttribute('data-locus-user');
  });
  document.querySelectorAll('.sheet-tab-locus').forEach((el) => el.remove());
  const row = $('sheetLocusRow');
  if (row) row.remove();
}

export function paintLocus() {
  if (typeof document === 'undefined') return;
  const list = liveLoci();
  const sig = list.map((loc) => `${loc.tabId}|${loc.tab}|${loc.path}|${loc.user}`).join('\n') + '|' + roomWarn;
  if (sig === locusSig && $('sheetLocusMount')?.childElementCount) return;
  locusSig = sig;
  clearPaint();
  const host = $('sheetLocusMount');
  const stray = $('sheetLocusFloat');
  if (stray) stray.remove();
  if (!host) return;
  host.replaceChildren();
  if (!list.length && !roomWarn) {
    host.hidden = true;
    return;
  }
  host.hidden = false;
  if (roomWarn) {
    const warn = document.createElement('span');
    warn.className = 'sheet-locus-warn';
    warn.textContent = roomWarn;
    host.appendChild(warn);
  }
  for (const loc of list) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sheet-locus-follow sheet-locus-${loc.color}`;
    btn.dataset.followTab = loc.tabId;
    const where = loc.path ? fieldLabel(loc.path, loc.tab) : (TAB_LABEL[loc.tab] || 'Bogen');
    const mine = actorName() && loc.user.toLowerCase() === actorName().toLowerCase();
    btn.textContent = `${mine ? 'Du, anderes Fenster' : loc.user} · ${where}`;
    btn.title = 'Zu dieser Stelle springen';
    host.appendChild(btn);
    const tabBtn = document.querySelector(`[data-action="switch-tab"][data-tab="${CSS.escape(loc.tab)}"]`);
    if (tabBtn && loc.tab && loc.tab !== S.activeTab) {
      const dot = document.createElement('span');
      dot.className = `sheet-tab-locus sheet-locus-${loc.color}`;
      dot.title = loc.user;
      tabBtn.appendChild(dot);
    }
    const el = findEl(loc.path) || (loc.widget ? document.querySelector(`[data-wg-id="${CSS.escape(loc.widget)}"]`) : null);
    if (!el || el.closest('#sheetLocusMount')) continue;
    el.classList.add('sheet-locus-ring', `sheet-locus-${loc.color}`);
    el.dataset.locusUser = loc.user;
  }
}

function caretRect(el, offset) {
  try {
    const html = el.innerHTML;
    const idx = Math.max(0, Math.min(html.length, offset || 0));
    const probe = el.cloneNode(false);
    probe.innerHTML = `${html.slice(0, safeHtmlIndex(html, idx))}<span id="sheet-caret-probe"></span>${html.slice(safeHtmlIndex(html, idx))}`;
    probe.style.cssText = `position:fixed;left:-9999px;top:0;width:${el.clientWidth}px;visibility:hidden;pointer-events:none`;
    document.body.appendChild(probe);
    const mark = probe.querySelector('#sheet-caret-probe');
    const mr = mark?.getBoundingClientRect();
    const pr = probe.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    probe.remove();
    if (!mr) return null;
    return { left: er.left + (mr.left - pr.left), top: er.top + (mr.top - pr.top), height: mr.height || 16 };
  } catch (e) {
    return null;
  }
}

function scheduleRender() {
  if (hooks.isWgDragging?.() || editingText()) {
    clearTimeout(renderHold);
    renderHold = setTimeout(() => { renderHold = 0; scheduleRender(); }, 900);
    return;
  }
  if (renderAf) return;
  renderAf = requestAnimationFrame(() => {
    renderAf = 0;
    quietUntil = Date.now() + 1000;
    const main = $('mainMount');
    const snap = main ? captureScrollState(main) : null;
    hooks.renderHeader?.();
    hooks.renderMain?.();
    hooks.syncLiveCalculations?.(true);
    if (main && snap) restoreScrollState(main, snap);
    locusSig = '';
    paintLocus();
  });
}

function bindUi() {
  if (bound || typeof document === 'undefined') return;
  bound = true;
  document.addEventListener('input', onInput);
  document.addEventListener('focusin', () => scheduleLocus());
  document.addEventListener('focusout', () => scheduleLocus());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && charId) pull({ urgent: true });
  });
  document.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('[data-follow-tab]');
    if (!btn) return;
    e.preventDefault();
    followLocus(btn.dataset.followTab);
  });

}

function followLocus(tabId) {
  const loc = loci.get(tabId);
  if (!loc) return;
  if (loc.tab && loc.tab !== S.activeTab && !UI.inLobby && !UI.inHome) {
    S.activeTab = loc.tab;
    saveLastActiveTab(S.charId, S.activeTab);
    hooks.renderAll?.(false);
  }
  requestAnimationFrame(() => {
    const el = findEl(loc.path) || (loc.widget ? document.querySelector(`[data-wg-id="${CSS.escape(loc.widget)}"]`) : null);
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    paintLocus();
  });
}

function stopInternals() {
  clearTimeout(syncTimer);
  clearTimeout(locusTimer);
  clearTimeout(renderHold);
  clearTimeout(pullTimer);
  if (renderAf) {
    try { cancelAnimationFrame(renderAf); } catch (e) {}
    renderAf = 0;
  }
  pullTimer = 0;
  pulling = false;
  pullAgain = false;
  renderHold = 0;
  if (doc) { try { doc.destroy(); } catch (e) {} }
  doc = null;
  ready = false;
  echo = null;
  joined = null;
  appliedGen = '';
  ackSv = null;
  quietUntil = 0;
  lastSig = '';
  locusSig = '';
  lastSentLocus = '';
  heldLocus = null;
  seen.clear();
  loci.clear();
  roomWarn = '';
  clearPaint();
  const float = $('sheetLocusFloat');
  if (float) float.remove();
}

export function stopSheetRoom() {
  epoch += 1;
  charId = '';
  canWrite = false;
  stopInternals();
}

export function sheetRoomIsActive() {
  return Boolean(ready && doc && charId && S?.charId === charId);
}

export function syncSheetRoom(cid, writable, opts = {}) {
  const id = String(cid || '').trim();
  if (!id || id.startsWith('_')) { stopSheetRoom(); return; }
  if (charId === id && doc && canWrite === Boolean(writable)) {
    if (opts?.forcePull && !ready) {
      joined = projectSheet(S);
      pull({ urgent: true }).then(() => { if (charId === id) sendLocus(false); });
      return;
    }
    schedulePaint();
    return;
  }
  stopSheetRoom();
  const my = epoch;
  charId = id;
  canWrite = Boolean(writable && actorName());
  joined = projectSheet(S);
  doc = new Y.Doc();
  doc.getMap('tree');
  doc.on('update', onUpdate);
  bindUi();
  pull({ urgent: true }).then(() => { if (my === epoch) sendLocus(false); });
}

export function onSheetRoomEvent(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'sheet_locus') { noteLocus(msg); return; }
  if (msg.type !== 'sheet_room') return;
  if (!charId || String(msg.charId || '') !== charId) return;
  if (msg.tabId && msg.tabId === LIVE_TAB_ID) return;
  if (msg.pull || !msg.updateB64) { pull({ urgent: true }); return; }
  if (msg.id && seen.has(msg.id)) return;
  if (!doc) return;
  publishLocal();
  try { Y.applyUpdate(doc, b64ToBytes(msg.updateB64), 'remote'); } catch (e) { pull({ urgent: true }); return; }
  if (msg.id) seen.add(msg.id);
  applyDocToSheet();
}

export function sheetRoomLocusOf(user) {
  const key = String(user || '').trim().toLowerCase();
  if (!key) return '';
  const hit = liveLoci().find((loc) => loc.user.toLowerCase() === key);
  if (!hit) return '';
  return hit.path ? fieldLabel(hit.path, hit.tab) : (TAB_LABEL[hit.tab] || '');
}

// Startseite, Spielzeit und optionale Bogen-Stats.
// Additive Felder only. Fehlende Flags = bisheriges Verhalten.
// charLobby[id] === false → privat. Fehlend oder true → in der Lobby sichtbar.
// Bestehende user-Records werden nicht gelöscht und nicht neu gehasht.

import { $, esc, toInt } from './utils.js';
import { hooks } from './ui-hooks.js';
import {
  CLOUD, UI, S, saveRegistryLocal, getCharOwner, getCharCampaignId, isEnemySheet,
  findUserKeyByName, getUserAvatar, toast, getCampaigns
} from './state.js';

const PLAY_CAP_MS = 90000;
const STAT_KEYS = ['rolls', 'ok', 'fail', 'egSum', 'megSum', 'dmgOut', 'dmgOutN', 'dmgIn', 'dmgInN', 'rests', 'pauses'];

let beatAt = 0;
let playTimer = 0;
let playSyncTimer = 0;
let confirmKey = '';
const openStatIds = new Set();

function userKey() {
  return CLOUD.currentUser ? (findUserKeyByName(CLOUD.currentUser) || '') : '';
}

function userRec() {
  const key = userKey();
  const rec = key ? CLOUD.registry?.users?.[key] : null;
  return rec && !rec._deleted ? rec : null;
}

function owns(charId) {
  const me = String(CLOUD.currentUser || '').trim().toLowerCase();
  if (!me || !charId) return false;
  return String(getCharOwner(charId) || '').trim().toLowerCase() === me;
}

export function isCharLobbyVisible(charId) {
  return CLOUD.registry?.charLobby?.[charId] !== false;
}

export function markCharPrivate(charId) {
  const cid = String(charId || '').trim();
  if (!cid) return;
  if (!CLOUD.registry.charLobby || typeof CLOUD.registry.charLobby !== 'object') CLOUD.registry.charLobby = {};
  CLOUD.registry.charLobby[cid] = false;
}

export function markCharLobbyVisible(charId) {
  const cid = String(charId || '').trim();
  if (!cid) return;
  if (!CLOUD.registry.charLobby || typeof CLOUD.registry.charLobby !== 'object') CLOUD.registry.charLobby = {};
  CLOUD.registry.charLobby[cid] = true;
}

export function dropCharAccountMeta(charId) {
  const cid = String(charId || '').trim();
  if (!cid || !CLOUD.registry) return;
  if (CLOUD.registry.charLobby) delete CLOUD.registry.charLobby[cid];
  if (CLOUD.registry.charStats) delete CLOUD.registry.charStats[cid];
  Object.values(CLOUD.registry.users || {}).forEach(rec => {
    if (rec && Array.isArray(rec.charOrder)) rec.charOrder = rec.charOrder.filter(id => id !== cid);
  });
}

function blankStat(on) {
  const out = { on: Boolean(on), rev: 1 };
  STAT_KEYS.forEach(k => { out[k] = 0; });
  return out;
}

function statOf(charId, create) {
  if (!CLOUD.registry.charStats || typeof CLOUD.registry.charStats !== 'object') {
    if (!create) return null;
    CLOUD.registry.charStats = {};
  }
  const cur = CLOUD.registry.charStats[charId];
  if (!cur || typeof cur !== 'object') {
    if (!create) return null;
    CLOUD.registry.charStats[charId] = blankStat(false);
  }
  return CLOUD.registry.charStats[charId];
}

function bump(st) {
  st.rev = Math.max(0, toInt(st.rev, 0)) + 1;
}

function captureOpenStats() {
  document.querySelectorAll('details[data-stat-char]').forEach(el => {
    const id = el.getAttribute('data-stat-char') || '';
    if (!id) return;
    if (el.open) openStatIds.add(id);
    else openStatIds.delete(id);
  });
}
function persistStats() {
  captureOpenStats();
  saveRegistryLocal();
  clearTimeout(playSyncTimer);
  playSyncTimer = setTimeout(() => hooks.syncCloudRegistry?.(true), 1500);
  if (UI.modal === 'accountStats' || UI.modal === 'settings') hooks.renderModal?.();
  if (UI.inHome && !UI.sheetLoaded) hooks.renderMain?.();
}

export function noteRollStats(charId, rolls) {
  const cid = String(charId || '').trim();
  if (!cid || !owns(cid) || isEnemySheet(cid)) return;
  const st = statOf(cid, false);
  if (!st?.on || !Array.isArray(rolls) || !rolls.length) return;
  rolls.forEach(r => {
    if (!r) return;
    st.rolls += 1;
    const eg = Math.max(0, toInt(r.eg, 0));
    const meg = Math.max(0, toInt(r.meg, 0));
    if (r.ok) {
      st.ok += 1;
      st.egSum += eg;
    } else {
      st.fail += 1;
      st.megSum += meg;
    }
  });
  bump(st);
  persistStats();
}

export function noteDamageDealt(charId, amount) {
  const cid = String(charId || '').trim();
  const n = Math.max(0, toInt(amount, 0));
  if (!cid || n <= 0 || !owns(cid)) return;
  const st = statOf(cid, false);
  if (!st?.on) return;
  st.dmgOut += n;
  st.dmgOutN += 1;
  bump(st);
  persistStats();
}

export function noteDamageTaken(charId, amount) {
  const cid = String(charId || '').trim();
  const n = Math.max(0, toInt(amount, 0));
  if (!cid || n <= 0) return;
  const st = statOf(cid, false);
  if (!st?.on) return;
  st.dmgIn += n;
  st.dmgInN += 1;
  bump(st);
  persistStats();
}

export function noteCharRest(kind) {
  if (UI.inLobby || UI.inHome || !UI.sheetLoaded || CLOUD.viewingRemote) return;
  const cid = String(S.charId || '').trim();
  if (!cid || !owns(cid) || isEnemySheet(cid)) return;
  const st = statOf(cid, false);
  if (!st?.on) return;
  if (kind === 'pause') st.pauses += 1;
  else if (kind === 'rest') st.rests += 1;
  else return;
  bump(st);
  persistStats();
}

export function presenceCounts() {
  if (!CLOUD.currentUser || document.visibilityState !== 'visible') return false;
  if (UI.mapOpen) {
    const q = new URLSearchParams(window.location.search);
    return q.get('karte') === '1' && q.get('editor') !== '1';
  }
  if (UI.inHome || UI.inLobby || !UI.sheetLoaded || CLOUD.viewingRemote) return false;
  const cid = String(S.charId || '').trim();
  return Boolean(cid && owns(cid) && !isEnemySheet(cid));
}

function addPlayMs(ms) {
  const rec = userRec();
  if (!rec || ms <= 0) return;
  rec.playMs = Math.max(0, toInt(rec.playMs, 0)) + ms;
  if (rec.playGen == null) rec.playGen = 0;
  saveRegistryLocal();
  clearTimeout(playSyncTimer);
  playSyncTimer = setTimeout(() => hooks.syncCloudRegistry?.(true), 20000);
  const readout = document.querySelector('[data-play-readout]');
  if (readout) readout.textContent = formatPlay(rec.playMs);
  else if (UI.modal === 'accountStats') hooks.renderModal?.();
}

export function flushAccountPresence(syncNow) {
  const now = Date.now();
  if (beatAt) {
    const elapsed = Math.min(PLAY_CAP_MS, Math.max(0, now - beatAt));
    beatAt = presenceCounts() ? now : 0;
    if (elapsed >= 1000) addPlayMs(elapsed);
  } else if (presenceCounts()) {
    beatAt = now;
  }
  if (syncNow) {
    clearTimeout(playSyncTimer);
    hooks.syncCloudRegistry?.(true);
  }
}

export function startAccountPresence() {
  if (playTimer) return;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushAccountPresence(true);
      beatAt = 0;
    } else if (presenceCounts()) {
      beatAt = Date.now();
    }
  });
  playTimer = setInterval(() => {
    if (document.visibilityState === 'visible') flushAccountPresence(false);
  }, 10000);
  if (presenceCounts()) beatAt = Date.now();
}

export function formatPlay(ms) {
  const total = Math.max(0, Math.floor(toInt(ms, 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min ${s} s`;
  return `${s} s`;
}

function avg(sum, n) {
  const d = Math.max(0, toInt(n, 0));
  if (!d) return '–';
  const v = toInt(sum, 0) / d;
  return (Math.round(v * 10) / 10).toLocaleString('de-DE');
}

export function ownCharacters() {
  const me = String(CLOUD.currentUser || '').trim().toLowerCase();
  if (!me) return [];
  const list = (CLOUD.list || []).filter(ch => ch && ch.id && !isEnemySheet(ch.id) && String(getCharOwner(ch.id) || '').toLowerCase() === me);
  const order = Array.isArray(userRec()?.charOrder) ? userRec().charOrder : [];
  const idx = new Map(order.map((id, i) => [id, i]));
  return list.slice().sort((a, b) => {
    const ia = idx.has(a.id) ? idx.get(a.id) : 1e9;
    const ib = idx.has(b.id) ? idx.get(b.id) : 1e9;
    if (ia !== ib) return ia - ib;
    return String(a.name || '').localeCompare(String(b.name || ''), 'de');
  });
}

function campName(id) {
  const cid = String(id || 'default');
  const c = getCampaigns().find(x => x && x.id === cid);
  if (!c || c.id === 'default') return 'Ohne Kampagne';
  return c.name || 'Kampagne';
}

function authFormHtml() {
  return `<form id="formLobbyAuth" class="subcard p-4 sm:p-5 space-y-3 border-indigo-500/40 bg-indigo-500/10">
    <div class="text-xs font-extrabold text-indigo-300 uppercase tracking-wider">Spieler-Login</div>
    <p class="text-xs t-mut leading-relaxed">Dein Spielername bleibt dein bestehendes Profil. Schließen des Browsers beendet die Spielzeit, nicht die Anmeldung. E-Mail-Anmeldung und 2FA sind noch nicht angebunden — dafür fehlt ein Mail-Dienst, und bestehende Profile werden dafür nicht angefasst.</p>
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      <div>
        <label for="inpLobbyUser" class="block text-[10px] font-bold t-mut mb-1">SPIELERNAME</label>
        <input id="inpLobbyUser" type="text" autocomplete="username" enterkeyhint="next" placeholder="Dein Spielername..." class="inp w-full py-2 px-3 text-xs sm:text-sm font-bold"/>
      </div>
      <div>
        <label for="inpLobbyPass" class="block text-[10px] font-bold t-mut mb-1">PASSWORT</label>
        <input id="inpLobbyPass" type="password" autocomplete="current-password" enterkeyhint="go" placeholder="Passwort..." class="inp w-full py-2 px-3 text-xs sm:text-sm font-bold"/>
      </div>
      <div>
        <label for="inpLobbyPass2" class="block text-[10px] font-bold t-mut mb-1">WIEDERHOLEN</label>
        <input id="inpLobbyPass2" type="password" autocomplete="new-password" enterkeyhint="done" placeholder="Nur bei Registrierung..." class="inp w-full py-2 px-3 text-xs sm:text-sm font-bold"/>
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-end gap-2">
      <button type="submit" class="btn btn-pri py-2 px-4 text-xs sm:text-sm font-black">Anmelden</button>
      <button type="button" data-action="user-register" class="btn btn-ok py-2 px-4 text-xs sm:text-sm font-black">Registrieren</button>
      <a href="?lobby=1" data-action="open-lobby" class="btn py-2 px-4 text-xs">Zur Lobby</a>
    </div>
  </form>
  <div id="lobbyAuthErr" role="alert" class="${UI.lobbyAuthError ? '' : 'hidden '}mt-2 rounded-xl border-2 border-rose-500/80 bg-rose-950/95 text-rose-100 px-3.5 py-2.5 text-xs font-bold"><span id="lobbyAuthErrMsg">${esc(UI.lobbyAuthError || '')}</span></div>`;
}

export function renderHomeHtml() {
  if (!CLOUD.currentUser) {
    return `<section class="card p-4 sm:p-6 space-y-4">
      <div>
        <h1 class="text-xl sm:text-2xl font-black">Startseite</h1>
        <p class="text-sm t-mut mt-1">Melde dich an, um deine eigenen Charaktere zu sehen. Die Lobby bleibt der gemeinsame Hub — über einen Lobby-Link landest du nach dem Login dort.</p>
      </div>
      ${authFormHtml()}
    </section>`;
  }
  const rec = userRec();
  const chars = ownCharacters();
  const av = getUserAvatar(CLOUD.currentUser);
  const rows = chars.map((ch, i) => {
    const shared = isCharLobbyVisible(ch.id);
    const st = statOf(ch.id, false);
    const on = Boolean(st?.on);
    const isDelAsk = CLOUD.confirmDelCloudId === ch.id;
    return `<article class="subcard p-3 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 min-w-0">
      <div class="min-w-0 flex-1">
        <div class="font-black truncate">${esc(ch.name || 'Unbenannter Held')}</div>
        <div class="text-[11px] t-mut truncate">${esc(campName(getCharCampaignId(ch.id)))} · ${shared ? 'In der Lobby' : 'Privat'}${on ? ' · Stats an' : ''}</div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        <button type="button" data-action="home-char-move" data-id="${esc(ch.id)}" data-dir="-1" class="btn min-h-[34px] sm:min-h-0 py-1 px-2 text-xs" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" data-action="home-char-move" data-id="${esc(ch.id)}" data-dir="1" class="btn min-h-[34px] sm:min-h-0 py-1 px-2 text-xs" ${i === chars.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" data-action="toggle-char-lobby" data-id="${esc(ch.id)}" class="btn min-h-[34px] sm:min-h-0 py-1 px-2 text-xs ${shared ? 'btn-pri' : ''}">${shared ? 'Lobby an' : 'Für Lobby freigeben'}</button>
        <a href="?char=${encodeURIComponent(ch.id)}" class="btn min-h-[34px] sm:min-h-0 py-1 px-2.5 text-xs btn-ok">Bogen</a>
        ${isDelAsk
          ? `<button type="button" data-action="cloud-del-yes" data-id="${esc(ch.id)}" class="btn bg-rose-600 text-white border-rose-500 min-h-[34px] sm:min-h-0 py-1 px-2.5 text-xs font-black">Wirklich löschen?</button><button type="button" data-action="home-char-del-cancel" class="btn min-h-[34px] sm:min-h-0 py-1 px-2 text-xs">Abbrechen</button>`
          : `<button type="button" data-action="home-char-del-ask" data-id="${esc(ch.id)}" aria-label="${esc(`Charakter ${ch.name || 'Unbenannter Held'} löschen`)}" data-tip="Charakter in den Admin-Papierkorb verschieben" class="btn btn-err min-h-[34px] sm:min-h-0 py-1 px-2 text-xs">🗑️</button>`}
      </div>
    </article>`;
  }).join('');
  return `<section class="card p-3.5 sm:p-6 space-y-4 min-w-0">
    <div class="flex flex-wrap items-start justify-between gap-3 min-w-0">
      <div class="flex items-center gap-3 min-w-0 flex-1">
        <div class="w-12 h-12 rounded-2xl border-2 border-emerald-500/60 bg-emerald-500/15 overflow-hidden flex items-center justify-center font-black shrink-0">${av ? `<img src="${av}" alt="" class="w-full h-full object-cover"/>` : '👤'}</div>
        <div class="min-w-0 flex-1">
          <h1 class="text-lg sm:text-xl font-black truncate">${esc(CLOUD.currentUser)}</h1>
          <p class="text-xs sm:text-sm t-mut break-words">Spielzeit ${esc(formatPlay(rec?.playMs || 0))} · nur offener eigener Bogen oder Kampagnenkarte, nur solange der Tab sichtbar ist</p>
        </div>
      </div>
      <div class="flex flex-wrap gap-1.5 min-w-0">
        <button type="button" data-action="open-account-stats" class="btn btn-pri py-1.5 px-3 text-xs font-black">Statistiken</button>
        <button type="button" data-action="open-user-profile" data-user="${esc(CLOUD.currentUser)}" class="btn py-1.5 px-3 text-xs">Profil</button>
        <button type="button" data-action="open-settings" class="btn py-1.5 px-3 text-xs">Optionen</button>
        <a href="?editor=1" class="btn py-1.5 px-3 text-xs">Karten-Editor</a>
        <button type="button" data-action="export-own-account" data-tip="Lädt deine eigenen Profildaten und Charakter-Stats als JSON herunter. Ohne Passwort, ohne fremde Profile." class="btn py-1.5 px-3 text-xs">Profil exportieren</button>
        <button type="button" data-action="user-logout" class="btn btn-err py-1.5 px-3 text-xs font-extrabold">Abmelden</button>
      </div>
    </div>
    <p class="text-xs t-mut leading-relaxed break-words">Charaktere, die du hier auf der Startseite anlegst, bleiben privat, bis du sie für die Lobby freigibst. Charaktere, die du direkt in einer Kampagne erstellst, erscheinen dort sofort zugewiesen und sind ebenfalls hier sichtbar. Profile werden nicht gelöscht.</p>
    ${CLOUD.newCharOpen ? `<form class="subcard p-3 space-y-2 border-emerald-500/40 min-w-0" onsubmit="return false">
      <div class="text-xs font-extrabold text-emerald-300">Neuer privater Charakter</div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input id="inpHomeCharName" type="text" placeholder="Name" class="inp w-full min-w-0 py-2 px-3 text-sm font-bold"/>
        <input id="inpHomeCharAnc" type="text" placeholder="Volk (optional)" class="inp w-full min-w-0 py-2 px-3 text-sm"/>
        <input id="inpHomeCharCon" type="text" placeholder="Konzept (optional)" class="inp w-full min-w-0 py-2 px-3 text-sm"/>
      </div>
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" data-action="create-user-char-cancel" class="btn py-1.5 px-3 text-xs">Abbrechen</button>
        <button type="button" data-action="create-home-char" class="btn btn-ok py-1.5 px-3 text-xs font-black">Anlegen und Bogen öffnen</button>
      </div>
    </form>` : `<button type="button" data-action="lobby-new-sheet" class="btn btn-ok py-2 px-4 text-sm font-black">Neuen Charakter anlegen</button>`}
    <div class="space-y-2">${rows || '<div class="subcard p-4 text-sm t-mut">Noch keine eigenen Charaktere.</div>'}</div>
  </section>`;
}

function statLine(label, value, resetAction, resetId, resetKey) {
  const pending = confirmKey === `${resetAction}:${resetId || ''}:${resetKey || ''}`;
  return `<div class="flex items-center justify-between gap-2 text-xs py-1 border-b bdr-line min-w-0">
    <span class="t-mut min-w-0 flex-1 break-words">${esc(label)}</span>
    <span class="flex items-center gap-2 shrink-0">
      <strong class="tabular" ${resetAction === 'reset-play' ? 'data-play-readout="1"' : ''}>${esc(String(value))}</strong>
      ${resetAction ? `<button type="button" data-action="${esc(resetAction)}" ${resetId ? `data-id="${esc(resetId)}"` : ''} ${resetKey ? `data-key="${esc(resetKey)}"` : ''} data-confirm="${pending ? '1' : ''}" class="btn py-0.5 px-1.5 text-[10px]">${pending ? 'Wirklich?' : 'Reset'}</button>` : ''}
    </span>
  </div>`;
}

export function renderAccountStatsBody() {
  if (!CLOUD.currentUser) return '<p class="text-sm t-mut">Bitte zuerst anmelden.</p>';
  const rec = userRec();
  const chars = ownCharacters();
  const allPending = confirmKey === 'all';
  const blocks = chars.map(ch => {
    const st = statOf(ch.id, false) || blankStat(false);
    const on = Boolean(st.on);
    const stayOpen = openStatIds.has(ch.id);
    return `<details class="subcard p-3" data-stat-char="${esc(ch.id)}" ${stayOpen ? 'open' : ''}>
      <summary class="font-black cursor-pointer">${esc(ch.name || 'Unbenannter Held')} <span class="text-[11px] t-mut font-semibold">${on ? 'Tracking an' : 'Tracking aus'}</span></summary>
      <div class="mt-2 flex flex-wrap gap-1.5">
        <button type="button" data-action="toggle-char-stats" data-id="${esc(ch.id)}" class="btn py-1 px-2 text-xs ${on ? 'btn-pri' : ''}">${on ? 'Stats aus' : 'Stats an'}</button>
        <button type="button" data-action="reset-char-all" data-id="${esc(ch.id)}" data-confirm="${confirmKey === `char:${ch.id}` ? '1' : ''}" class="btn py-1 px-2 text-xs">${confirmKey === `char:${ch.id}` ? 'Wirklich alle löschen?' : 'Alle Stats dieses Bogens'}</button>
      </div>
      <div class="mt-2">
        ${statLine('Würfe', st.rolls || 0, 'reset-char-stat', ch.id, 'rolls')}
        ${statLine('Bestanden', st.ok || 0, 'reset-char-stat', ch.id, 'ok')}
        ${statLine('Versagt', st.fail || 0, 'reset-char-stat', ch.id, 'fail')}
        ${statLine('EG gesamt', st.egSum || 0, 'reset-char-stat', ch.id, 'egSum')}
        ${statLine('EG im Schnitt (bestandene Würfe)', avg(st.egSum, st.ok), '', '', '')}
        ${statLine('MEG gesamt', st.megSum || 0, 'reset-char-stat', ch.id, 'megSum')}
        ${statLine('MEG im Schnitt (versagte Würfe)', avg(st.megSum, st.fail), '', '', '')}
        ${statLine('Schaden verursacht', st.dmgOut || 0, 'reset-char-stat', ch.id, 'dmgOut')}
        ${statLine('Schaden verursacht im Schnitt', avg(st.dmgOut, st.dmgOutN), '', '', '')}
        ${statLine('Schaden erhalten', st.dmgIn || 0, 'reset-char-stat', ch.id, 'dmgIn')}
        ${statLine('Schaden erhalten im Schnitt', avg(st.dmgIn, st.dmgInN), '', '', '')}
        ${statLine('Erholsame Rast', st.rests || 0, 'reset-char-stat', ch.id, 'rests')}
        ${statLine('Pause', st.pauses || 0, 'reset-char-stat', ch.id, 'pauses')}
      </div>
    </details>`;
  }).join('');
  return `<div class="space-y-3">
    <div class="subcard p-3">
      <div class="text-xs font-extrabold text-acc mb-1">Spielzeit</div>
      ${statLine('Sichtbare Zeit am eigenen Bogen oder auf der Kampagnenkarte', formatPlay(rec?.playMs || 0), 'reset-play', '', '')}
    </div>
    ${blocks || '<p class="text-sm t-mut">Keine eigenen Charaktere.</p>'}
    <button type="button" data-action="reset-all-account-stats" data-confirm="${allPending ? '1' : ''}" class="btn btn-err py-2 px-3 text-xs">${allPending ? 'Wirklich Spielzeit und alle Bogen-Stats löschen?' : 'Alle eigenen Stats zurücksetzen'}</button>
    <p class="text-[11px] t-mut">Gelöschte Charaktere verschwinden hier mit. Tracking ist pro Bogen aus, bis du es einschaltest. Lobby-Neutralwürfe zählen nicht.</p>
  </div>`;
}

function resetStatKey(st, key) {
  if (!STAT_KEYS.includes(key)) return;
  st[key] = 0;
  if (key === 'dmgOut') st.dmgOutN = 0;
  if (key === 'dmgIn') st.dmgInN = 0;
  bump(st);
}

export function moveOwnChar(charId, dir) {
  const chars = ownCharacters();
  const i = chars.findIndex(ch => ch.id === charId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= chars.length) return;
  const order = chars.map(ch => ch.id);
  const tmp = order[i];
  order[i] = order[j];
  order[j] = tmp;
  const rec = userRec();
  if (!rec) return;
  rec.charOrder = order;
  saveRegistryLocal();
  hooks.syncCloudRegistry?.(true);
  hooks.renderMain?.();
}

export function toggleCharLobby(charId) {
  if (!owns(charId) && !CLOUD.isAdmin) return;
  if (!CLOUD.registry.charLobby || typeof CLOUD.registry.charLobby !== 'object') CLOUD.registry.charLobby = {};
  CLOUD.registry.charLobby[charId] = !isCharLobbyVisible(charId) ? true : false;
  saveRegistryLocal();
  hooks.syncCloudRegistry?.(true);
  hooks.renderMain?.();
  toast(CLOUD.registry.charLobby[charId] === false ? 'Charakter ist privat und nicht in der Lobby.' : 'Charakter ist in der Lobby freigegeben.');
}

export function toggleCharStats(charId) {
  if (!owns(charId) && !CLOUD.isAdmin) return;
  const st = statOf(charId, true);
  st.on = !st.on;
  bump(st);
  persistStats();
}

export function resetPlayTime() {
  const rec = userRec();
  if (!rec) return;
  rec.playMs = 0;
  rec.playGen = toInt(rec.playGen, 0) + 1;
  saveRegistryLocal();
  hooks.syncCloudRegistry?.(true);
}

export function resetCharStats(charId, key) {
  if (!owns(charId) && !CLOUD.isAdmin) return;
  const st = statOf(charId, true);
  if (key) resetStatKey(st, key);
  else {
    const on = Boolean(st.on);
    const next = blankStat(on);
    next.rev = toInt(st.rev, 0) + 1;
    CLOUD.registry.charStats[charId] = next;
  }
  persistStats();
}

export function resetAllOwnStats() {
  resetPlayTime();
  ownCharacters().forEach(ch => resetCharStats(ch.id));
  confirmKey = '';
  toast('Eigene Spielzeit und Bogen-Stats zurückgesetzt. Profile bleiben.');
}

export function takeStatConfirm(action, id, key) {
  const token = action === 'reset-all-account-stats' ? 'all' : action === 'reset-char-all' ? `char:${id}` : `${action}:${id || ''}:${key || ''}`;
  if (confirmKey !== token) {
    confirmKey = token;
    hooks.renderModal?.();
    return false;
  }
  confirmKey = '';
  return true;
}

export function exportOwnAccount() {
  const rec = userRec();
  if (!rec) return;
  const data = {
    user: CLOUD.currentUser,
    userId: rec.userId || '',
    createdAt: rec.createdAt || '',
    playMs: toInt(rec.playMs, 0),
    characters: ownCharacters().map(ch => ({
      id: ch.id,
      name: ch.name || '',
      campaignId: getCharCampaignId(ch.id),
      lobbyShared: isCharLobbyVisible(ch.id),
      stats: statOf(ch.id, false) || null
    }))
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `scherbensturm-${String(CLOUD.currentUser).replace(/[^\w\-]+/g, '_')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function applyUserAccountFields(nextU, locUser, remUser, push) {
  const hasPlay = locUser?.playMs != null || remUser?.playMs != null || locUser?.playGen != null || remUser?.playGen != null;
  if (hasPlay) {
    const locGen = toInt(locUser?.playGen, 0);
    const remGen = toInt(remUser?.playGen, 0);
    const locMs = Math.max(0, toInt(locUser?.playMs, 0));
    const remMs = Math.max(0, toInt(remUser?.playMs, 0));
    if (locGen > remGen) {
      nextU.playGen = locGen;
      nextU.playMs = locMs;
    } else if (remGen > locGen) {
      nextU.playGen = remGen;
      nextU.playMs = remMs;
    } else {
      nextU.playGen = Math.max(locGen, remGen);
      nextU.playMs = Math.max(locMs, remMs);
    }
  }
  const locOrder = Array.isArray(locUser?.charOrder) ? locUser.charOrder : null;
  const remOrder = Array.isArray(remUser?.charOrder) ? remUser.charOrder : null;
  if (push && locOrder) nextU.charOrder = locOrder.map(x => String(x || '')).filter(Boolean);
  else if (remOrder) nextU.charOrder = remOrder.map(x => String(x || '')).filter(Boolean);
  else if (locOrder) nextU.charOrder = locOrder.map(x => String(x || '')).filter(Boolean);
}

function normStat(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = { on: Boolean(raw.on), rev: Math.max(0, toInt(raw.rev, 0)) };
  STAT_KEYS.forEach(k => { out[k] = Math.max(0, toInt(raw[k], 0)); });
  return out;
}

export function mergeAccountRegistry(remRegistry, localRegistry, push, deletedIds) {
  const remLobby = remRegistry?.charLobby && typeof remRegistry.charLobby === 'object' ? remRegistry.charLobby : {};
  const locLobby = localRegistry?.charLobby && typeof localRegistry.charLobby === 'object' ? localRegistry.charLobby : {};
  const charLobby = {};
  new Set([...Object.keys(remLobby), ...Object.keys(locLobby)]).forEach(id => {
    if (!id || deletedIds.has(id)) return;
    const src = (push && Object.prototype.hasOwnProperty.call(locLobby, id)) ? locLobby : (Object.prototype.hasOwnProperty.call(remLobby, id) ? remLobby : locLobby);
    if (!Object.prototype.hasOwnProperty.call(src, id)) return;
    charLobby[id] = src[id] === false ? false : true;
  });
  const remStats = remRegistry?.charStats && typeof remRegistry.charStats === 'object' ? remRegistry.charStats : {};
  const locStats = localRegistry?.charStats && typeof localRegistry.charStats === 'object' ? localRegistry.charStats : {};
  const charStats = {};
  new Set([...Object.keys(remStats), ...Object.keys(locStats)]).forEach(id => {
    if (!id || deletedIds.has(id)) return;
    const r = normStat(remStats[id]);
    const l = normStat(locStats[id]);
    if (r && !l) charStats[id] = r;
    else if (l && !r) charStats[id] = l;
    else if (r && l) charStats[id] = l.rev > r.rev ? l : r.rev > l.rev ? r : (push ? l : r);
  });
  return { charLobby, charStats };
}

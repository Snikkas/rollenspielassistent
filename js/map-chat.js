import { esc, safeStorageSet, warnCatch } from './utils.js';
 import { CLOUD, LIVE_TAB_ID, canManageChar } from './state.js';
 import { getCloudEndpoint } from './cloud.js';
import { icon } from './icons.js';

const KEY = 'scherbensturm_map_ui_';

export function mapPref(name, value) {
  const k = KEY + String(CLOUD.currentUser || 'gast').toLowerCase() + '_' + name;
  try {
    if (value === undefined) return localStorage.getItem(k);
    safeStorageSet(k, String(value));
  } catch (e) { warnCatch('Karten-Einstellung', e); }
  return value === undefined ? null : String(value);
}
let onDiceChat = null;
export function setDiceChatListener(fn) { onDiceChat = typeof fn === 'function' ? fn : null; }

const DICE_CHAT_MAX = 240;

function fitDiceChatLine(label, summary, maxLen = DICE_CHAT_MAX) {
  const sep = ' → ';
  const cleanSum = String(summary || '').trim();
  const cleanLbl = String(label || 'Probe').trim() || 'Probe';
  if (cleanLbl.length + sep.length + cleanSum.length <= maxLen) {
    return `${cleanLbl}${sep}${cleanSum}`;
  }
  const availLbl = Math.max(12, maxLen - sep.length - cleanSum.length - 1);
  if (cleanSum.length + sep.length + 13 <= maxLen) {
    return `${cleanLbl.slice(0, availLbl).trimEnd()}…${sep}${cleanSum}`;
  }
  return `${cleanLbl.slice(0, 24).trimEnd()}…${sep}${cleanSum}`.slice(0, maxLen);
}

export function diceLine(raw) {
  if (!raw || raw.wasSecret || !Array.isArray(raw.res)) return '';
  const label = raw.label || 'Probe';
  const r0 = raw.res[0] || {};
  if (raw.isDamage) {
    const pool = raw.pool === 'mlp' ? 'mLP' : 'LP';
    const critTxt = raw.isCrit ? ' • ★ Krit' : '';
    const thrTxt = raw.thresholdLabel ? ` • ${raw.thresholdLabel}` : '';
    return fitDiceChatLine(label, `${raw.finalDmg || 0} ${pool}${critTxt}${thrTxt}`);
  }
  if (raw.isHz) {
    const rollVal = r0.r ?? '-';
    const zone = raw.hzZone ? ` • ${raw.hzZone}` : '';
    return fitDiceChatLine(label, `W100 = ${rollVal}${zone}`);
  }
  if (raw.isCustomDice) {
    const form = raw.customFormula || 'Wurf';
    const hasTot = raw.customTotal !== undefined && raw.customTotal !== null && raw.customTotal !== '';
    return fitDiceChatLine(label, hasTot ? `${form} = ${raw.customTotal}` : form);
  }
  const hasTh = raw.th !== undefined && raw.th !== null && raw.th !== '' && Number.isFinite(Number(raw.th));
  const thTxt = hasTh ? ` [≤${Math.round(Number(raw.th))}]` : '';
  if (raw.res.length === 1) {
    const rollNum = Number(r0.r);
    const modTxt = r0.rollMod && r0.rawR !== undefined
      ? ` (${r0.rawR}${Number(r0.rollMod) > 0 ? '+' : ''}${r0.rollMod})`
      : '';
    let verdict;
    if (r0.crit) {
      verdict = `★ Kritischer Erfolg (EG ${r0.eg ?? 0})`;
    } else if (r0.ok) {
      verdict = `✓ Bestanden (EG ${r0.eg ?? 0})`;
    } else if (rollNum === 100) {
      verdict = `💀 Patzer (MEG ${r0.meg ?? 1})`;
    } else {
      verdict = `✕ Versagt (MEG ${r0.meg ?? 0})`;
    }
    return fitDiceChatLine(label, `${r0.r ?? '-'}${modTxt}${thTxt} • ${verdict}`);
  }
  if (raw.res.length > 1) {
    const wins = raw.res.filter((x) => x && x.ok).length;
    const total = raw.res.length;
    const crits = raw.res.filter((x) => x && x.crit).length;
    const fumbles = raw.res.filter((x) => x && !x.ok && Number(x.r) === 100).length;
    const verdict = wins === total
      ? `✓ Alle bestanden (${wins}/${total})`
      : wins > 0
        ? `✓ ${wins}/${total} bestanden`
        : `✕ Versagt (0/${total})`;
    const extras = [];
    if (crits) extras.push(`★ ${crits} Krit`);
    if (fumbles) extras.push(`💀 ${fumbles} Patzer`);
    const head = `${total}× W100${thTxt} • ${verdict}${extras.length ? ` • ${extras.join(' • ')}` : ''}`;
    const rollsBrief = `[${raw.res.map((x) => `${x?.r ?? '-'}${x?.crit ? '★' : x?.ok ? '✓' : (Number(x?.r) === 100 ? '💀' : '✕')}`).join(', ')}]`;
    const withDetails = `${head} ${rollsBrief}`;
    if (String(label).length + 3 + withDetails.length <= DICE_CHAT_MAX) {
      return fitDiceChatLine(label, withDetails);
    }
    return fitDiceChatLine(label, head);
  }
  return fitDiceChatLine(label, 'Gewürfelt');
}

function diceOutcomeMeta(text) {
  const s = String(text || '');
  if (!s) return { cls: '', html: '' };
  let cls = '';
  if (/★\s*Kritischer Erfolg/i.test(s)) cls = 'dice-crit';
  else if (/✓\s*(?:Bestanden|Alle bestanden|\d+\/\d+\s+bestanden)/i.test(s)) cls = 'dice-ok';
  else if (/💀\s*Patzer/i.test(s)) cls = 'dice-fumble';
  else if (/✕\s*Versagt/i.test(s)) cls = 'dice-fail';
  const m = s.match(/^(.*?\s•\s)((?:★\s*Kritischer Erfolg|✓\s*(?:Bestanden|Alle bestanden|\d+\/\d+\s+bestanden)|💀\s*Patzer|✕\s*Versagt)[^•\[]*)(.*)$/);
  if (!m) return { cls, html: esc(s) };
  const badgeCls = cls || 'dice-ok';
  const tailTxt = m[3] ? m[3].trim() : '';
  const tail = tailTxt ? ` <span class="map-chat-dice-tail">${esc(tailTxt)}</span>` : '';
  return {
    cls,
    html: `${esc(m[1])}<span class="map-chat-verdict ${badgeCls}">${esc(m[2].trim())}</span>${tail}`
  };
}

export function chatLineHtml(m, c) {
  const who = m.charName || m.user || 'Spieler';
  const isGmMsg = !m.charId && /^spielleiter\b/i.test(String(who));
  const mine = Boolean(c.me) && String(m.user || '').toLowerCase() === String(c.me || '').toLowerCase();
  const isHidden = Boolean(m.hidden);
  const canHide = !isHidden && (Boolean(c.canControl) || mine);
  const menuOpen = canHide && Boolean(c.menuId) && c.menuId === m.id;
  const userLow = String(m.user || '').trim().toLowerCase();
  const rawPcol = c.playerColors && typeof c.playerColors === 'object' ? (c.playerColors[userLow] || '') : '';
  const pCol = /^#[0-9a-fA-F]{6}$/.test(String(rawPcol || '')) ? String(rawPcol).toLowerCase() : '';
  const pDot = pCol ? `<span class="map-chat-pdot" style="background:${esc(pCol)}" title="Spielerfarbe" aria-hidden="true"></span>` : '';
  const face = (c.speakers || []).find((s) => s.id && s.id === m.charId);
  const ava = face?.img
    ? `<img class="map-chat-ava" src="${esc(face.img)}" alt="">`
    : (isGmMsg ? `<span class="map-chat-gm-ico" aria-hidden="true">${icon('crown', 'w-3.5 h-3.5')}</span>` : '');
  const actHtml = canHide
    ? `<div class="map-chat-act">
        <button type="button" class="map-chat-more" data-map="chat-more" data-id="${esc(m.id)}" title="Nachrichtenoptionen" aria-label="Nachrichtenoptionen" aria-expanded="${menuOpen ? 'true' : 'false'}">${icon('moreVertical', 'w-4 h-4')}</button>
        ${menuOpen ? `<div class="map-chat-pop"><button type="button" class="btn" data-map="chat-hide" data-id="${esc(m.id)}">Verstecken</button></div>` : ''}
      </div>`
    : '';
  const isDice = m.kind === 'dice';
  const diceMeta = isDice && !isHidden ? diceOutcomeMeta(m.text || '') : { cls: '', html: '' };
  const body = isHidden
    ? `<p class="map-chat-hidden"><em>Versteckt</em></p>`
    : isDice
      ? `<p class="map-chat-dice-body">${diceMeta.html}</p>`
      : `<p>${esc(m.text || '')}</p>`;
  const pStyle = (!isDice && !isGmMsg && pCol) ? ` style="--pc:${esc(pCol)}"` : '';
  return `<article class="map-chat-line ${isDice ? 'dice' : ''} ${diceMeta.cls} ${mine ? 'mine' : ''} ${isGmMsg ? 'gm' : ''} ${isHidden ? 'hidden-msg' : ''} ${(!isDice && !isGmMsg && pCol) ? 'has-pc' : ''}" data-msg-id="${esc(m.id || '')}"${pStyle}><div class="map-chat-head"><span class="map-chat-name">${ava}${pDot}<strong>${esc(who)}</strong></span>${actHtml}</div>${body}</article>`;
}

export function chatHtml(c) {
  const speakers = c.speakers || [];
  const selectedId = speakers.some((s) => s.id === c.speaker) ? c.speaker : (speakers[0]?.id || '');
  const opts = speakers.map((s) => `<option value="${esc(s.id)}" ${s.id === selectedId ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
   const rows = (c.msgs || []).filter((m) => c.diceOn || m.kind !== 'dice').map((m) => chatLineHtml(m, c)).join('');
   const picked = speakers.find((s) => s.id === selectedId);
   const pickAva = picked?.img
     ? `<img class="map-chat-ava" src="${esc(picked.img)}" alt="">`
     : (picked?.isGm ? `<span class="map-chat-gm-ico" aria-hidden="true">${icon('crown', 'w-3.5 h-3.5')}</span>` : '');
   const footerHtml = c.readOnlyChat
     ? `<div class="map-chat-readonly"><p class="map-note">Spieleransicht (Alle Spieler) – Nachrichten im SL-Fenster senden.</p></div>`
     : `<form class="map-chat-form" data-map="chat-send">
       <label class="map-chat-pick"><span class="map-note">${c.canControl ? 'Sprechen als' : 'Charakter'}</span><span class="map-chat-name">${pickAva}<select id="mapChatWho" class="inp">${opts || '<option value="">Kein Charakter in der Kampagne</option>'}</select></span></label>
       <textarea id="mapChatText" class="inp" rows="3" maxlength="400" placeholder="Nachricht (Enter: Senden, Shift/Strg+Enter: Umbruch)"></textarea>
       <button type="submit" class="btn btn-pri">Senden</button>
     </form>`;
   return `<div class="map-chat">
     <div id="mapChatLog" class="map-chat-log">${rows || '<p class="map-note">Noch keine Nachrichten.</p>'}</div>
     ${footerHtml}
   </div>`;
}

export function optionsHtml(c) {
  const pals = (c.palettes || []).map((p) => `<button type="button" class="map-scheme ${p.id === c.scheme ? 'on' : ''}" data-map="scheme" data-id="${esc(p.id)}"><i style="background:${esc(p.acc)}"></i><span>${esc(p.name)}</span></button>`).join('');
  const pvActive = Boolean(c.playerView);
  const pvTarget = String(c.playerViewTarget || '__all__');
  const pvPlayers = Array.isArray(c.players) ? c.players : [];
  const pvOpts = [
    `<option value="__all__" ${pvTarget === '__all__' ? 'selected' : ''}>Alle Spieler (Tisch / Beamer)</option>`,
    ...pvPlayers.map((u) => {
      const val = String(u || '').trim().toLowerCase();
      return `<option value="${esc(val)}" ${pvTarget === val ? 'selected' : ''}>Spieler: ${esc(u)}</option>`;
    })
  ].join('');
  const pvSec = c.isRealController
    ? `<section class="map-pv-box${pvActive ? ' is-active' : ''}" aria-label="Spieleransicht">
      <div class="map-pv-head">
        <h3>Spieleransicht</h3>
        ${pvActive ? '<span class="map-pv-badge">Aktiv</span>' : ''}
      </div>
      <label class="map-check"><input type="checkbox" data-map="player-view-toggle" ${pvActive ? 'checked' : ''}>Als Spieler ansehen</label>
      <label class="map-pv-pick">
        <span class="map-note">Perspektive</span>
        <select class="inp" data-map="player-view-target">${pvOpts}</select>
      </label>
      <div class="map-pv-actions">
        ${c.live ? `<button type="button" class="btn" data-map="player-view-window">${icon('externalLink', 'w-3.5 h-3.5')}<span>Spieler-Fenster öffnen</span></button>` : ''}
        <button type="button" class="btn" data-map="player-view-fullscreen">${icon(c.isFullscreen ? 'minimize' : 'maximize', 'w-3.5 h-3.5')}<span>${c.isFullscreen ? 'Vollbild beenden' : 'Vollbild'}</span></button>
      </div>
      <p class="map-note">${pvActive
        ? 'Spoilerfreie Vorschau ohne GM-Ebene, Wände &amp; versteckte Inhalte. Steuerung &amp; Chat bleiben im SL-Fenster.'
        : 'Ideal für einen zweiten Bildschirm oder Beamer: zeigt nur das, was die Spieler tatsächlich sehen.'}</p>
    </section>`
    : '';
  const file = c.canExport
    ? `<h3>Karten</h3><button type="button" class="btn" data-map="export-map">${icon('download', 'w-3.5 h-3.5')}Karte exportieren</button><button type="button" class="btn" data-map="import-map">${icon('upload', 'w-3.5 h-3.5')}Karte importieren</button><p class="map-note">Nur Spielleitung und Admin.</p>`
    : '';
  const dice = c.live
    ? `<label class="map-check"><input type="checkbox" data-map="dice-feed" ${c.diceOn ? 'checked' : ''}>Würfelergebnisse im Chat zeigen</label>`
    : '<p class="map-note">Der Würfelfeed gilt in der Kampagnenkarte.</p>';
  const rtcOn = c.rtcEnabled !== false;
  const rtcPeers = Number(c.rtcStats?.openPeers || 0);
  const rtcSec = c.live
    ? `<h3>Datenschutz &amp; Direktverbindung</h3>
      <label class="map-check"><input type="checkbox" data-map="rtc-toggle" ${rtcOn ? 'checked' : ''}>Peer-to-Peer-Direktverbindung (WebRTC) nutzen</label>
      <p id="mapRtcStatusNote" class="map-note">${rtcOn
        ? `Status: Aktiv (${rtcPeers} direkte ${rtcPeers === 1 ? 'Verbindung' : 'Verbindungen'}). WebRTC beschleunigt Token-Bewegungen &amp; Zeichnen direkt zwischen Spielern. Technisch bedingt werden dabei IP-Adressen über STUN-Server (<code>stun.l.google.com</code>) ausgetauscht.`
        : 'Status: Deaktiviert. Es werden keine STUN-/WebRTC-Verbindungen aufgebaut – alle Karten-Updates laufen rein über Server-Polling.'}</p>`
    : '';
   return `<div class="map-options">
     ${pvSec}
     <details class="map-fold"><summary>Farbschema</summary>
       <p class="map-note">Dieselben Schemas wie auf dem Charakterbogen, inklusive eigener Paletten des Accounts.</p>
       <div class="map-schemes">${pals}</div>
     </details>
    <h3>Standardfarbe</h3>
    <p class="map-note">Deine Spielerfarbe für diese Kampagnenkarte (Lineal, Ping &amp; Spieleridentität). Objektfarben starten pro Sitzung mit Schwarz und merken sich deine letzte Wahl.</p>
    <label class="map-note">Farbe <input id="mapAccent" type="color" value="${esc(c.accent)}"></label>
    <h3>Chat</h3>
    ${dice}
    ${rtcSec}
    ${file}
  </div>`;
}
export async function publishDiceChat(raw) {
  if (!raw || raw.wasSecret || raw.senderTabId !== LIVE_TAB_ID || !CLOUD.currentUser) return null;
  const text = diceLine(raw);
  const campId = String(raw.campaignId || '').trim();
  if (!text || !campId) return null;
  const charId = raw.charId && canManageChar(raw.charId) ? raw.charId : '';
  const id = 'd' + String(raw.id || Date.now()).replace(/[^\w-]/g, '').slice(0, 40);
  const msg = {
    id,
    at: Date.now(),
    user: String(CLOUD.currentUser || '').trim(),
    charId,
    charName: raw.charName || CLOUD.currentUser,
    text,
    kind: 'dice'
  };
  try { onDiceChat?.(msg); } catch {}
  try {
    const res = await fetch(getCloudEndpoint().replace(/\/sheets$/, '/maps'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        action: 'chat', op: 'send', campId, id, text, kind: 'dice', charId,
        charName: raw.charName || CLOUD.currentUser
      })
    });
    const data = await res.json().catch(() => null);
    return data?.ok ? (data.msg || msg) : null;
  } catch (e) { return null; }
}

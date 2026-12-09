import { esc, safeStorageSet, warnCatch } from './utils.js';
 import { CLOUD, LIVE_TAB_ID, canManageChar } from './state.js';
 import { getCloudEndpoint } from './cloud.js';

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

export function diceLine(raw) {
  if (!raw || raw.wasSecret || !Array.isArray(raw.res)) return '';
  const r0 = raw.res[0] || {};
  const sum = raw.isDamage
    ? `${raw.finalDmg || 0} ${raw.pool === 'mlp' ? 'mLP' : 'LP'}`
    : raw.isCustomDice
      ? `${raw.customFormula || 'Wurf'} = ${raw.customTotal ?? ''}`
      : raw.res.length === 1
        ? `${r0.r}${r0.crit ? ' KRIT' : ''}`
        : `${raw.res.filter((x) => x && x.ok).length}/${raw.res.length} Erfolge`;
  return `${raw.label || 'Probe'} → ${sum}`;
}

export function chatLineHtml(m, c) {
  const who = m.charName || m.user || 'Spieler';
  const isGmMsg = !m.charId && /^spielleiter\b/i.test(String(who));
  const mine = Boolean(c.me) && String(m.user || '').toLowerCase() === String(c.me || '').toLowerCase();
  const isHidden = Boolean(m.hidden);
  const canHide = !isHidden && (Boolean(c.canControl) || mine);
  const menuOpen = canHide && Boolean(c.menuId) && c.menuId === m.id;
  const face = (c.speakers || []).find((s) => s.id && s.id === m.charId);
  const ava = face?.img
    ? `<img class="map-chat-ava" src="${esc(face.img)}" alt="">`
    : (isGmMsg ? `<span class="map-chat-gm-ico" aria-hidden="true">👑</span>` : '');
  const actHtml = canHide
    ? `<div class="map-chat-act">
        <button type="button" class="map-chat-more" data-map="chat-more" data-id="${esc(m.id)}" title="Nachrichtenoptionen" aria-label="Nachrichtenoptionen" aria-expanded="${menuOpen ? 'true' : 'false'}">⋮</button>
        ${menuOpen ? `<div class="map-chat-pop"><button type="button" class="btn" data-map="chat-hide" data-id="${esc(m.id)}">Verstecken</button></div>` : ''}
      </div>`
    : '';
  const body = isHidden
    ? `<p class="map-chat-hidden"><em>Versteckt</em></p>`
    : `<p>${esc(m.text || '')}</p>`;
  return `<article class="map-chat-line ${m.kind === 'dice' ? 'dice' : ''} ${mine ? 'mine' : ''} ${isGmMsg ? 'gm' : ''} ${isHidden ? 'hidden-msg' : ''}" data-msg-id="${esc(m.id || '')}"><div class="map-chat-head"><span class="map-chat-name">${ava}<strong>${esc(who)}</strong></span>${actHtml}</div>${body}</article>`;
}

export function chatHtml(c) {
  const speakers = c.speakers || [];
  const selectedId = speakers.some((s) => s.id === c.speaker) ? c.speaker : (speakers[0]?.id || '');
  const opts = speakers.map((s) => `<option value="${esc(s.id)}" ${s.id === selectedId ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
   const rows = (c.msgs || []).filter((m) => c.diceOn || m.kind !== 'dice').map((m) => chatLineHtml(m, c)).join('');
   const picked = speakers.find((s) => s.id === selectedId);
   const pickAva = picked?.img
     ? `<img class="map-chat-ava" src="${esc(picked.img)}" alt="">`
     : (picked?.isGm ? `<span class="map-chat-gm-ico" aria-hidden="true">👑</span>` : '');
   return `<div class="map-chat">
     <div id="mapChatLog" class="map-chat-log">${rows || '<p class="map-note">Noch keine Nachrichten.</p>'}</div>
     <form class="map-chat-form" data-map="chat-send">
       <label class="map-chat-pick"><span class="map-note">${c.canControl ? 'Sprechen als' : 'Charakter'}</span><span class="map-chat-name">${pickAva}<select id="mapChatWho" class="inp">${opts || '<option value="">Kein Charakter in der Kampagne</option>'}</select></span></label>
       <textarea id="mapChatText" class="inp" rows="3" maxlength="400" placeholder="Nachricht (Enter: Senden, Shift/Strg+Enter: Umbruch)"></textarea>
       <button type="submit" class="btn btn-pri">Senden</button>
     </form>
   </div>`;
}

export function optionsHtml(c) {
  const pals = (c.palettes || []).map((p) => `<button type="button" class="map-scheme ${p.id === c.scheme ? 'on' : ''}" data-map="scheme" data-id="${esc(p.id)}"><i style="background:${esc(p.acc)}"></i><span>${esc(p.name)}</span></button>`).join('');
  const file = c.canExport
    ? '<h3>Karten</h3><button type="button" class="btn" data-map="export-map">Karte exportieren</button><button type="button" class="btn" data-map="import-map">Karte importieren</button><p class="map-note">Nur Spielleitung und Admin.</p>'
    : '';
  const dice = c.live
    ? `<label class="map-check"><input type="checkbox" data-map="dice-feed" ${c.diceOn ? 'checked' : ''}>Würfelergebnisse im Chat zeigen</label>`
    : '<p class="map-note">Der Würfelfeed gilt in der Kampagnenkarte.</p>';
   return `<div class="map-options">
     <details class="map-fold"><summary>Farbschema</summary>
       <p class="map-note">Dieselben Schemas wie auf dem Charakterbogen, inklusive eigener Paletten des Accounts.</p>
       <div class="map-schemes">${pals}</div>
     </details>
    <h3>Standardfarbe</h3>
    <p class="map-note">Ping und Lineal starten damit. Eine Farbe im Malwerkzeug überschreibt sie.</p>
    <label class="map-note">Farbe <input id="mapAccent" type="color" value="${esc(c.accent)}"></label>
    <h3>Chat</h3>
    ${dice}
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
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        action: 'chat', op: 'send', campId, id, text, kind: 'dice', charId,
        charName: raw.charName || CLOUD.currentUser,
        actorUser: String(CLOUD.currentUser || '').trim(),
        isAdmin: Boolean(CLOUD.isAdmin),
        adminHash: CLOUD.isAdmin ? String(CLOUD.registry?.adminHash || '') : ''
      })
    });
    const data = await res.json().catch(() => null);
    return data?.ok ? (data.msg || msg) : null;
  } catch (e) { return null; }
}

import { esc } from './utils.js';
 import { CLOUD, LIVE_TAB_ID, canManageChar } from './state.js';
 import { getCloudEndpoint } from './cloud.js';

const KEY = 'scherbensturm_map_ui_';

export function mapPref(name, value) {
  const k = KEY + String(CLOUD.currentUser || 'gast').toLowerCase() + '_' + name;
  try {
    if (value === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, String(value));
  } catch (e) {}
  return value === undefined ? null : String(value);
}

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

export function chatHtml(c) {
  const speakers = c.speakers || [];
  const opts = speakers.map((s) => `<option value="${esc(s.id)}" ${s.id === c.speaker ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  const rows = (c.msgs || []).filter((m) => c.diceOn || m.kind !== 'dice').map((m) => {
    const who = m.charName || m.user || 'Spieler';
    const mine = String(m.user || '').toLowerCase() === String(c.me || '').toLowerCase();
    return `<article class="map-chat-line ${m.kind === 'dice' ? 'dice' : ''} ${mine ? 'mine' : ''}"><strong>${esc(who)}</strong><p>${esc(m.text || '')}</p></article>`;
  }).join('');
  return `<div class="map-chat">
    <div id="mapChatLog" class="map-chat-log">${rows || '<p class="map-note">Noch keine Nachrichten.</p>'}</div>
    <form class="map-chat-form" data-map="chat-send">
      <label class="map-note">Charakter<select id="mapChatWho" class="inp">${opts || '<option value="">Kein Charakter in der Kampagne</option>'}</select></label>
      <div class="map-chat-row"><input id="mapChatText" class="inp" maxlength="400" placeholder="Nachricht" autocomplete="off"><button type="submit" class="btn btn-pri">Senden</button></div>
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
    <h3>Farbschema</h3>
    <p class="map-note">Dieselben Schemas wie auf dem Charakterbogen, inklusive eigener Paletten des Accounts.</p>
    <div class="map-schemes">${pals}</div>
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
     return data?.ok ? (data.msg || null) : null;
   } catch (e) { return null; }
 }

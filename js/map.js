import { $, esc, toInt, uid } from './utils.js';
import { CLOUD, S, LIVE_TAB_ID, getCharCampaignId, getAccessibleCampaigns, isEnemySheet, getEnemyMeta, canManageChar, toast } from './state.js';
import { getCloudEndpoint, sendLiveBroadcast, onLiveMapEvent, fetchLobbyList } from './cloud.js';
import { compressImg } from './modals.js';

const CELL = 64;
const COLORS = ['#f43f5e','#fb7185','#f59e0b','#facc15','#84cc16','#22c55e','#14b8a6','#38bdf8','#2563eb','#6366f1','#a78bfa','#e879f9','#f8fafc','#94a3b8','#0f172a','#7c2d12'];
const WIDTHS = [2, 4, 8, 14];
const CORE = {
  lp: { label: 'LP', color: '#f43f5e' },
  mlp: { label: 'mLP', color: '#818cf8' },
  ap: { label: 'AP', color: '#fbbf24' },
  map: { label: 'mAP', color: '#38bdf8' }
};

const M = {
  campId: '',
  mapId: '',
  role: 'player',
  index: null,
  scene: null,
  gm: null,
  images: new Map(),
  layer: 'play',
  tool: 'select',
  color: '#f43f5e',
  width: 4,
  selectedId: '',
  place: null,
  cam: { x: 40, y: 40, s: 1 },
  fitted: false,
  sideOpen: false,
  charsOpen: true,
  folderOpen: true,
  live: false,
  banner: ''
};

let mount = null;
let offLive = null;
let pollTimer = 0;
let listTimer = 0;
let gesture = null;
let pointers = new Map();
let reloadQueued = false;
let loading = false;
let loadAgain = false;
let moveSendAt = 0;
let booted = false;

const low = (v) => String(v || '').trim().toLowerCase();
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const hexOk = (v) => /^#[0-9a-fA-F]{6}$/.test(String(v || ''));
const canControl = () => M.role === 'admin' || M.role === 'gm';
const endpoint = () => getCloudEndpoint().replace(/\/sheets$/, '/maps');

function authBody() {
  return {
    actorUser: String(CLOUD.currentUser || '').trim(),
    isAdmin: Boolean(CLOUD.isAdmin),
    adminHash: CLOUD.isAdmin ? String(CLOUD.registry?.adminHash || '') : ''
  };
}
async function post(body) {
  try {
    const res = await fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ ...body, ...authBody(), campId: M.campId })
    });
    const data = await res.json().catch(() => null);
    if (!data) return { ok: false, error: 'Karten-Server nicht erreichbar. Nach dem Deploy erneut öffnen.', status: res.status };
    data.status = res.status;
    return data;
  } catch (e) {
    return { ok: false, error: 'Karten-Server nicht erreichbar.' };
  }
}

function accessibleCamps() {
  return getAccessibleCampaigns().filter((c) => c && c.id && c.id !== 'default');
}
function blankGm() {
  return { rev: 0, tokens: [], strokes: [], images: [] };
}
function gridSpec() {
  const s = M.scene?.settings || {};
  return {
    cols: Math.max(4, toInt(s.cols, 40)),
    rows: Math.max(4, toInt(s.rows, 28)),
    bg: hexOk(s.bgColor) ? s.bgColor : '#d4d4d8',
    grid: hexOk(s.gridColor) ? s.gridColor : '#64748b',
    meters: Number(s.metersPerCell) || 1.5
  };
}
function worldSize() {
  const g = gridSpec();
  return { w: g.cols * CELL, h: g.rows * CELL };
}
function nnum(v, d = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}
function tokenBox(t) {
  if (t?.w) return { x: nnum(t.x), y: nnum(t.y), w: nnum(t.w, 64), h: nnum(t.h, 64) };
  return { x: nnum(t?.x) - 32, y: nnum(t?.y) - 32, w: 72, h: 96 };
}
function boxOf(obj, kind) {
  if (kind === 'token') return tokenBox(obj);
  if (kind === 'stroke') {
    const pts = obj?.points || [];
    if (!pts.length) return { x: 0, y: 0, w: 12, h: 12 };
    let minX = pts[0][0], maxX = pts[0][0], minY = pts[0][1], maxY = pts[0][1];
    pts.forEach((p) => { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
    return { x: minX - 8, y: minY - 8, w: Math.max(16, maxX - minX + 16), h: Math.max(16, maxY - minY + 16) };
  }
  return { x: nnum(obj?.x), y: nnum(obj?.y), w: nnum(obj?.w, 64), h: nnum(obj?.h, 64) };
}
function layerDoc(layer) {
  if (layer === 'gm') return M.gm;
  return M.scene ? M.scene[layer] : null;
}
function findObj(layer, id) {
  const bag = layerDoc(layer);
  if (!bag) return null;
  const kindOf = { tokens: 'token', strokes: 'stroke', images: 'image', shapes: 'shape', texts: 'text' };
  for (const key of Object.keys(kindOf)) {
    const obj = (bag[key] || []).find((x) => x && x.id === id);
    if (obj) return { kind: kindOf[key], obj, layer };
  }
  return null;
}
function selected() {
  if (!M.selectedId) return null;
  return findObj(M.layer, M.selectedId) || findObj('play', M.selectedId) || findObj('map', M.selectedId) || (canControl() ? findObj('gm', M.selectedId) : null);
}
function canDelete(obj) {
  if (!obj) return false;
  if (canControl()) return true;
  return low(obj.owner) === low(CLOUD.currentUser);
}
function charRow(id) {
  return (CLOUD.list || []).find((c) => c && c.id === id) || null;
}
function extraBars(id) {
  const ch = charRow(id);
  if (Array.isArray(ch?.extraBars) && ch.extraBars.length) return ch.extraBars;
  if (S.charId !== id) return [];
  const out = [];
  if (S.customRes && String(S.customRes.name || '').trim()) {
    out.push({ id: 'cres', name: S.customRes.name, current: S.customRes.current, max: S.customRes.max, color: S.customRes.color });
  }
  (S.extraSecList || []).forEach((x) => {
    if (x && x.id) out.push({ id: x.id, name: x.name, current: x.current, max: x.max, color: x.color });
  });
  return out;
}
function barInfo(charId, key) {
  const ch = charRow(charId);
  const own = S.charId === charId && S.secondary;
  if (CORE[key]) {
    const curKey = key + 'Current';
    const maxKey = key + 'Max';
    const current = own ? toInt(S.secondary[curKey], toInt(ch?.[curKey], 0)) : toInt(ch?.[curKey], 0);
    const max = Math.max(toInt(ch?.[maxKey], 0), current, 1);
    return { label: CORE[key].label, color: CORE[key].color, current, max };
  }
  const ex = extraBars(charId).find((x) => x && x.id === key);
  if (!ex) return null;
  const current = toInt(ex.current, 0);
  return { label: String(ex.name || key), color: hexOk(ex.color) ? ex.color : '#34d399', current, max: Math.max(toInt(ex.max, 0), current, 1) };
}
function barsHtml(charId, keys) {
  const list = Array.isArray(keys) && keys.length ? keys : ['lp', 'mlp'];
  return list.map((k) => {
    const b = barInfo(charId, k);
    if (!b) return '';
    const pct = Math.max(0, Math.min(100, Math.round(b.current / b.max * 100)));
    return `<i style="--w:${pct}%;--c:${b.color}"></i>`;
  }).join('');
}
function portrait(charId) {
  const ch = charRow(charId);
  const src = (S.charId === charId && S.profile?.avatar) ? S.profile.avatar : (ch?.avatar || '');
  return /^(?:data:image\/|https?:\/\/|\/|\.\/)/i.test(String(src)) ? String(src) : '';
}
function accessOf(id) {
  const raw = M.index?.charAccess?.[id];
  if (raw && typeof raw === 'object') return raw;
  const list = M.index?.access || [];
  return list.find((a) => a && a.id === id) || null;
}
function campChars() {
  const cid = M.campId;
  return (CLOUD.list || []).filter((ch) => {
    if (!ch?.id) return false;
    const enemy = isEnemySheet(ch.id);
    const inCamp = enemy
      ? Boolean(getEnemyMeta(ch.id)?.campaignIds?.includes(cid))
      : getCharCampaignId(ch.id) === cid;
    if (canControl()) return inCamp;
    if (canManageChar(ch.id) && inCamp && !enemy) return true;
    return Boolean(accessOf(ch.id)?.show);
  });
}
function collectImgIds() {
  const ids = new Set();
  const take = (bag) => {
    (bag?.images || []).forEach((im) => { if (im?.imgId) ids.add(im.imgId); });
    (bag?.tokens || []).forEach((t) => { if (t?.imgId) ids.add(t.imgId); });
  };
  if (M.scene) {
    if (M.scene.settings?.bgImageId) ids.add(M.scene.settings.bgImageId);
    take(M.scene.play);
    take(M.scene.map);
  }
  if (canControl()) take(M.gm);
  return [...ids];
}
async function ensureImages() {
  const missing = collectImgIds().filter((id) => id && !M.images.has(id));
  await Promise.all(missing.map(async (imgId) => {
    const data = await post({ action: 'image', imgId });
    if (data?.ok && data.dataUrl) M.images.set(imgId, data.dataUrl);
  }));
}

function adopt(data) {
  if (!data) return;
  if (data.role) M.role = data.role;
  if (data.index) M.index = data.index;
  if (data.mapId) M.mapId = data.mapId;
  if (!canControl()) M.layer = 'play';
  M.scene = data.scene || null;
  M.gm = canControl() ? (data.gm || blankGm()) : null;
  if (M.scene && !M.mapId) M.mapId = data.mapId || M.index?.activeMapId || '';
}
function shellKey() {
  const maps = (M.index?.maps || []).map((m) => m.id).join(',');
  return [M.campId, M.role, M.mapId, M.index?.activeMapId || '', maps, M.scene ? 1 : 0].join('|');
}

function deniedHtml(text) {
  return `<div class="map-empty"><p>${esc(text)}</p><a class="btn btn-pri" href="?lobby=1">Zur Lobby</a></div>`;
}
function pickerHtml(camps) {
  const buttons = camps.map((c) => `<a class="btn" href="?karte=1&amp;camp=${esc(c.id)}">${esc(c.name || 'Kampagne')}</a>`).join('');
  return `<div class="map-empty"><h2>Kampagne wählen</h2><p class="map-note">Jede Kampagne hat ein eigenes Karten-Set. Spieler sehen nur die aktive Szene.</p><div class="map-list">${buttons || '<p>Keine Kampagne frei.</p>'}</div><a class="btn" href="?lobby=1">Zur Lobby</a></div>`;
}

function icon(name) {
  const p = {
    select: '<path d="M5 3.2 12.8 20.2l2.1-6.2 6.2-2.1L5 3.2z"/>',
    paint: '<path d="M14.2 3.8 20.2 9.8 11 19H6v-5L14.2 3.8z"/><path d="M4.4 20.2c.9 0 1.7-.8 1.7-1.7S5.3 16.8 4.4 16.8 2.7 17.6 2.7 18.5s.8 1.7 1.7 1.7z"/>',
    measure: '<path d="M3.6 16.6 16.4 3.8l3.8 3.8L7.4 20.4H3.6V16.6z"/>',
    shape: '<rect x="4" y="4" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"/>',
    erase: '<path d="M4 16l8-8 6 6-8 8H4z" fill="currentColor"/>',
    text: '<path d="M5 5h14M12 5v14M8 19h8" fill="none" stroke="currentColor" stroke-width="2"/>',
  };
  return `<svg class="map-ico" viewBox="0 0 24 24" aria-hidden="true">${p[name] || ''}</svg>`;
}
function toolBtn(id, label, tip) {
  return `<button type="button" class="btn map-tool ${M.tool === id ? 'on' : ''}" data-map="tool" data-tool="${id}" aria-pressed="${M.tool === id ? 'true' : 'false'}" aria-label="${esc(label)}" data-tip="${esc(tip)}">${icon(id)}<span>${label}</span></button>`;
}
function headerHtml() {
  const camps = accessibleCamps();
  const campOpts = camps.map((c) => `<option value="${esc(c.id)}" ${c.id === M.campId ? 'selected' : ''}>${esc(c.name || 'Kampagne')}</option>`).join('');
  const maps = M.index?.maps || [];
  const mapCtrl = canControl()
    ? `<select id="mapPick" class="inp" aria-label="Karte">${maps.map((m) => `<option value="${esc(m.id)}" ${m.id === M.mapId ? 'selected' : ''}>${esc(m.name || 'Karte')}</option>`).join('')}</select>`
    : `<strong>${esc(maps[0]?.name || 'Keine aktive Karte')}</strong>`;
  const active = M.index?.activeMapId === M.mapId;
  const activeBtn = canControl() && M.mapId && !active
    ? `<button type="button" class="btn btn-pri" data-map="activate">Für Spieler aktiv</button>`
    : (canControl() && active ? `<span class="map-note">Aktiv</span>` : '');
  return `<a class="btn" href="?lobby=1">Lobby</a>
    <select id="mapCamp" class="inp" aria-label="Kampagne">${campOpts}</select>
    ${mapCtrl}
    ${activeBtn}
    <span class="map-live ${M.live ? 'on' : ''}" id="mapLive" data-tip="${M.live ? 'Live-Kanal verbunden' : 'Wartet auf Sync'}"></span>`;
}
function layersHtml() {
  if (!canControl()) return '';
  const tab = (id, label, cls = '') => `<button type="button" class="map-tab ${cls} ${M.layer === id ? 'on' : ''}" data-map="layer" data-layer="${id}">${label}</button>`;
  return `<div class="map-layers"><span class="map-layers-h">Layers</span>${tab('play', 'Token')}${tab('map', 'Map')}${tab('gm', 'GM', 'gm')}</div>`;
}
function footHtml() {
  const swatches = COLORS.map((c) => `<button type="button" class="map-swatch ${M.color === c ? 'on' : ''}" style="background:${c}" data-map="color" data-color="${c}" aria-label="Farbe ${c}"></button>`).join('');
  const widths = WIDTHS.map((w) => `<button type="button" class="btn ${M.width === w ? 'on' : ''}" data-map="width" data-width="${w}">${w}</button>`).join('');
  return `${swatches}<span class="map-note">Stärke</span>${widths}<button type="button" class="btn" data-map="fit">Einpassen</button>`;
}
function shellHtml() {
  if (!M.scene) {
    const create = canControl()
      ? `<label class="map-note">Neue Karte <input id="mapNewName" class="inp" maxlength="48" placeholder="Hafen"></label><button type="button" class="btn btn-pri" data-map="create">Anlegen</button>`
      : `<p>Der Spielleiter hat noch keine Karte aktiviert.</p>`;
    return `<div class="map-top">${headerHtml()}</div><div class="map-empty"><h2>Keine Szene</h2>${create}<a class="btn" href="?lobby=1">Zur Lobby</a></div>`;
  }
  const inactive = canControl() && M.mapId && M.index?.activeMapId !== M.mapId;
  const zoom = Math.round(M.cam.s * 100);
  return `<div class="map-top">${headerHtml()}</div>
    ${inactive ? '<div class="map-banner">Nicht die aktive Szene. Spieler sehen sie nicht, und nichts davon geht auf den Live-Kanal.</div>' : ''}
    ${M.banner ? `<div class="map-banner">${esc(M.banner)}</div>` : ''}
    <div class="map-body">
      <div class="map-rail">
        <div class="map-tools" role="toolbar" aria-label="Werkzeuge">
          ${toolBtn('select', 'Wahl', 'Auswählen und verschieben. Alt lässt das Raster los.')}
          ${toolBtn('paint', 'Malen', 'Pinsel. Ziehen hält den Strich.')}
          ${toolBtn('shape', 'Form', 'Rechteck in der gewählten Farbe.')}
          ${toolBtn('erase', 'Erase', 'Ziehen radiert nur gemalte Dinge.')}
          ${toolBtn('text', 'Text', 'Textfeld setzen. Nochmal klicken bearbeitet.')}
          ${toolBtn('measure', 'Lineal', 'Distanz in Metern.')}
          ${toolBtn('image', 'Bild', 'Bild importieren oder auf die Karte ziehen.')}
        </div>
        <label class="map-zoom" title="Zoom">
          <span id="mapZoomLbl">${zoom}%</span>
          <input id="mapZoom" type="range" min="20" max="300" value="${zoom}" aria-label="Zoom">
        </label>
        ${layersHtml()}
      </div>
      <div class="map-stage-wrap">
        <div id="mapStage" class="map-stage tool-${M.tool}" data-tool="${M.tool}" data-layer="${M.layer}">
          <div id="mapGrid" class="map-grid" ${M.scene.settings?.gridOn ? '' : 'hidden'}></div>
          <div id="mapWorld" class="map-world"></div>
          <div id="mapMeasure" class="map-measure" hidden></div>
        </div>
      </div>
      <aside id="mapSide" class="map-side ${M.charsOpen ? 'open' : ''}" aria-label="Charakterübersicht"></aside>
    </div>
    <div class="map-foot">${footHtml()}</div>
    <input id="mapFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>`;
}

function strokeSvg(strokes) {
  return (strokes || []).map((s) => {
    const pts = (s.points || []).map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join(' ');
    const color = hexOk(s.color) ? s.color : '#f43f5e';
    return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="${clamp(toInt(s.width, 4), 1, 48)}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"></polyline>`;
  }).join('');
}
function tokenHtml(t, layer) {
  const box = tokenBox(t);
  const face = t.imgId && M.images.get(t.imgId)
    ? `<img src="${esc(M.images.get(t.imgId))}" alt="">`
    : (portrait(t.charId) ? `<img src="${esc(portrait(t.charId))}" alt="">` : `<span>${esc((t.label || '?').slice(0, 2))}</span>`);
  return `<div class="map-hit ${M.selectedId === t.id ? 'on' : ''}" data-id="${esc(t.id)}" data-kind="token" data-layer="${layer}" style="left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px">
    <div class="map-tok-face">${face}</div>
    <div class="map-tok-bars">${barsHtml(t.charId, t.bars)}</div>
    <span class="map-tok-name">${esc(t.label || '')}</span>
  </div>`;
}
function imageHtml(im, layer) {
  const src = M.images.get(im.imgId) || '';
  const live = M.tool === 'select' && M.layer === layer ? '1' : '0';
  return `<div class="map-hit map-img ${M.selectedId === im.id ? 'on' : ''}" data-id="${esc(im.id)}" data-kind="image" data-layer="${layer}" data-live="${live}" style="left:${im.x}px;top:${im.y}px;width:${im.w}px;height:${im.h}px">${src ? `<img src="${esc(src)}" alt="">` : ''}</div>`;
}
function shapeHtml(s, layer) {
  const col = hexOk(s.color) ? s.color : '#38bdf8';
  return `<div class="map-hit map-shape ${M.selectedId === s.id ? 'on' : ''}" data-id="${esc(s.id)}" data-kind="shape" data-layer="${layer}" style="left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;background:${col}"></div>`;
}
function textHtml(t, layer) {
  const style = `left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px;color:${hexOk(t.color) ? t.color : '#0f172a'};font-size:${toInt(t.size, 18)}px;font-weight:${t.bold ? 800 : 500};font-style:${t.italic ? 'italic' : 'normal'};text-decoration:${t.underline ? 'underline' : 'none'}`;
  return `<div class="map-hit map-text ${M.selectedId === t.id ? 'on' : ''}" data-id="${esc(t.id)}" data-kind="text" data-layer="${layer}" style="${style}">${esc(t.text || 'Text')}</div>`;
}
function propsHtml(bag, layer) {
  if (!bag) return '';
  return `${(bag.images || []).map((im) => imageHtml(im, layer)).join('')}${(bag.shapes || []).map((s) => shapeHtml(s, layer)).join('')}${(bag.tokens || []).map((t) => tokenHtml(t, layer)).join('')}${(bag.texts || []).map((t) => textHtml(t, layer)).join('')}`;
}
function fillWorld() {
  const world = $('mapWorld');
  if (!world || !M.scene) return;
  const { w, h } = worldSize();
  world.style.width = w + 'px';
  world.style.height = h + 'px';
  world.style.background = gridSpec().bg;
  const bgId = M.scene.settings?.bgImageId || '';
  const bgSrc = bgId ? (M.images.get(bgId) || '') : '';
  const gm = canControl() ? M.gm : null;
  world.innerHTML = `${bgSrc ? `<img class="map-bg" alt="" src="${esc(bgSrc)}" width="${w}" height="${h}">` : ''}
    <svg class="map-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <g>${strokeSvg(M.scene.map?.strokes)}</g>
      <g>${strokeSvg(M.scene.play?.strokes)}</g>
      <g id="mapPreview"></g>
    </svg>
    <div class="map-props">${propsHtml(M.scene.map, 'map')}${propsHtml(M.scene.play, 'play')}</div>
    ${gm ? `<div class="map-gm-wrap"><svg class="map-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${strokeSvg(gm.strokes)}</svg><div class="map-props">${propsHtml(gm, 'gm')}</div></div>` : ''}`;
  applyCam();
}
function objectRows(layer) {
  const bag = layerDoc(layer);
  if (!bag) return '';
  const rows = [];
  (bag.tokens || []).forEach((t) => rows.push({ id: t.id, label: t.label || 'Token', owner: t.owner, kind: 'token' }));
  (bag.images || []).forEach((im) => rows.push({ id: im.id, label: 'Bild', owner: im.owner, kind: 'image' }));
  (bag.strokes || []).forEach((s) => rows.push({ id: s.id, label: 'Strich', owner: s.owner, kind: 'stroke' }));
  if (!rows.length) return '<p class="map-note">Nichts auf dieser Ebene.</p>';
  return `<div class="map-list">${rows.map((r) => `<div class="map-row ${M.selectedId === r.id ? 'on' : ''}"><button type="button" data-map="select-obj" data-id="${esc(r.id)}" data-layer="${layer}"><span>${esc(r.label)}</span></button><span class="map-note">${esc(r.owner || '')}</span>${canDelete(r) ? `<button type="button" class="btn" data-map="del" data-id="${esc(r.id)}" data-layer="${layer}" aria-label="Löschen">✕</button>` : ''}</div>`).join('')}</div>`;
}
function inspectorHtml() {
  const hit = selected();
  if (hit?.kind === 'text') {
    const t = hit.obj;
    return `<label class="map-note">Text <input id="mapText" class="inp" maxlength="400" value="${esc(t.text || '')}"></label>
      <label class="map-check"><input type="checkbox" id="mapTextBold" ${t.bold ? 'checked' : ''}> Fett</label>
      <label class="map-check"><input type="checkbox" id="mapTextItalic" ${t.italic ? 'checked' : ''}> Kursiv</label>
      <label class="map-check"><input type="checkbox" id="mapTextUnder" ${t.underline ? 'checked' : ''}> Unterstrichen</label>
      <label class="map-note">Größe <input id="mapTextSize" class="inp" inputmode="numeric" value="${toInt(t.size, 18)}"></label>`;
  }
  if (!hit || hit.kind !== 'token') return '';
  const t = hit.obj;
  if (!t.charId) return '';
  const keys = ['lp', 'mlp', 'ap', 'map', ...extraBars(t.charId).map((x) => x.id)];
  const on = new Set(t.bars || ['lp', 'mlp']);
  const boxes = keys.map((k) => {
    const info = barInfo(t.charId, k);
    if (!info) return '';
    return `<label class="map-check"><input type="checkbox" data-map="bar" data-id="${esc(t.id)}" data-bar="${esc(k)}" ${on.has(k) ? 'checked' : ''}> ${esc(info.label)}</label>`;
  }).join('');
  return `<div class="map-list">${boxes}</div>`;
}
function campUsers() {
  const c = getAccessibleCampaigns().find((x) => x && x.id === M.campId);
  return (c?.allowedUsers || []).map((u) => String(u || '').trim()).filter(Boolean);
}
function galleryHtml() {
  if (!canControl()) return '';
  const items = (M.index?.gallery || []).map((g) => `<button type="button" class="map-row" data-map="gallery-place" data-id="${esc(g.id)}"><span>${esc(g.name || 'Bild')}</span></button>`).join('');
  return `<section><h2>Galerie</h2><div class="map-list">${items || '<p class="map-note">Noch keine Bilder.</p>'}</div><button type="button" class="btn" data-map="gallery-add">Bild laden</button></section>`;
}
function mapFolderHtml() {
  if (!canControl()) {
    const meters = M.scene?.settings?.metersPerCell ?? 1.5;
    const gridOn = Boolean(M.scene?.settings?.gridOn);
    return `<section><h2>Karte</h2><p class="map-note">${gridOn ? 'Raster an' : 'Raster aus'} · ${String(meters).replace('.', ',')} m</p></section>`;
  }
  const maps = M.index?.maps || [];
  const rows = maps.map((m) => {
    const open = M.folderOpen && m.id === M.mapId;
    const active = m.id === M.index?.activeMapId;
    const s = M.scene?.settings || {};
    const meters = s.metersPerCell ?? 1.5;
    const gridOn = Boolean(s.gridOn);
    const users = campUsers().map((u) => {
      const on = M.index?.playerMaps?.[String(u).toLowerCase()] === m.id;
      return `<label class="map-check"><input type="checkbox" data-map="player-map" data-user="${esc(u)}" ${on ? 'checked' : ''}> ${esc(u)}</label>`;
    }).join('');
    const body = open ? `<div class="map-folder-body">
      <label class="map-note">Name <input id="mapName" class="inp" maxlength="48" value="${esc(m.name || '')}"></label>
      <button type="button" class="btn ${gridOn ? 'on' : ''}" data-map="grid">${gridOn ? 'Raster an' : 'Raster aus'}</button>
      <label class="map-note">Meter/Zelle <input id="mapMeters" class="inp" inputmode="decimal" value="${String(meters).replace('.', ',')}"></label>
      <label class="map-note">Spalten <input id="mapCols" class="inp" inputmode="numeric" value="${toInt(s.cols, 40)}"></label>
      <label class="map-note">Zeilen <input id="mapRows" class="inp" inputmode="numeric" value="${toInt(s.rows, 28)}"></label>
      <label class="map-note">Hintergrund <input id="mapBgColor" type="color" value="${hexOk(s.bgColor) ? s.bgColor : '#d4d4d8'}"></label>
      <label class="map-note">Rasterfarbe <input id="mapGridColor" type="color" value="${hexOk(s.gridColor) ? s.gridColor : '#64748b'}"></label>
      <div class="map-note">Spieler auf dieser Karte</div>
      <div class="map-list">${users || '<p class="map-note">Keine Spieler in der Kampagne.</p>'}</div>
      <button type="button" class="btn" data-map="activate" ${active ? 'disabled' : ''}>Für alle aktiv</button>
      ${M.place?.kind === 'image' ? '<button type="button" class="btn btn-pri" data-map="bg">Als Hintergrund</button>' : ''}
      ${s.bgImageId ? '<button type="button" class="btn" data-map="clear-bg">Hintergrund weg</button>' : ''}
      <button type="button" class="btn btn-err" data-map="del-map">Karte löschen</button>
    </div>` : '';
    return `<div class="map-folder"><button type="button" class="map-row ${open ? 'on' : ''}" data-map="folder" data-id="${esc(m.id)}"><span>${esc(m.name || 'Karte')}</span>${active ? '<i class="map-note">aktiv</i>' : ''}</button>${body}</div>`;
  }).join('');
  return `<section><h2>Karten</h2>${rows}<label class="map-note">Neue Karte <input id="mapNewName" class="inp" maxlength="48" placeholder="Name"></label><button type="button" class="btn" data-map="create">Anlegen</button></section>${galleryHtml()}`;
}
function fillSide() {
  const side = $('mapSide');
  if (!side) return;
  side.classList.toggle('open', M.charsOpen);
  const list = campChars().map((ch) => {
    const acc = accessOf(ch.id) || {};
    const toggles = canControl() ? `<label class="map-check"><input type="checkbox" data-map="access" data-id="${esc(ch.id)}" data-flag="show" ${acc.show ? 'checked' : ''}> sichtbar</label><label class="map-check"><input type="checkbox" data-map="access" data-id="${esc(ch.id)}" data-flag="link" ${acc.link ? 'checked' : ''}> Bogen</label>` : '';
    return `<div class="map-row"><button type="button" data-map="pick-char" data-id="${esc(ch.id)}"><span>${esc(ch.name || 'Charakter')}</span></button>${toggles}</div>`;
  }).join('');
  side.innerHTML = `<button type="button" class="map-side-toggle" data-map="toggle-chars" aria-expanded="${M.charsOpen ? 'true' : 'false'}">${M.charsOpen ? 'Charakterübersicht' : 'Charaktere'}</button>
    <div class="map-side-body" ${M.charsOpen ? '' : 'hidden'}>
      ${mapFolderHtml()}
      <h2>Charakterübersicht</h2>
      <div class="map-list">${list || '<p class="map-note">Keine freigegebenen Charaktere.</p>'}</div>
      <button type="button" class="btn" data-map="marker">Marker ohne Bogen</button>
      ${M.place ? `<p class="map-note">Tippen auf die Karte setzt ${esc(M.place.label || 'das Token')}.</p>` : ''}
      ${inspectorHtml()}
    </div>`;
}
function paint(full, fitCam = false) {
  if (!mount) return;
  mount.dataset.layer = M.layer;
  if (full || !$('mapStage')) {
    mount.innerHTML = shellHtml();
    if (fitCam || !M.fitted) requestAnimationFrame(() => { fit(); M.fitted = true; });
  }
  fillWorld();
  fillSide();
  const live = $('mapLive');
  if (live) live.classList.toggle('on', M.live);
}
function syncGrid() {
  const el = $('mapGrid');
  if (!el) return;
  const on = Boolean(M.scene?.settings?.gridOn);
  el.hidden = !on;
  if (!on) return;
  const cell = CELL * M.cam.s;
  const ox = ((M.cam.x % cell) + cell) % cell;
  const oy = ((M.cam.y % cell) + cell) % cell;
  el.style.backgroundSize = cell + 'px ' + cell + 'px';
  el.style.backgroundPosition = ox + 'px ' + oy + 'px';
  const color = gridSpec().grid;
  el.style.backgroundImage = `linear-gradient(to right, ${color} 1px, transparent 1px), linear-gradient(to bottom, ${color} 1px, transparent 1px)`;
}
function syncZoomUi() {
  const z = String(Math.round(clamp(M.cam.s, 0.2, 3) * 100));
  const el = $('mapZoom');
  if (el && document.activeElement !== el) el.value = z;
  const lbl = $('mapZoomLbl');
  if (lbl) lbl.textContent = z + '%';
}
function applyCam() {
  const world = $('mapWorld');
  if (world) world.style.transform = `translate(${M.cam.x}px, ${M.cam.y}px) scale(${M.cam.s})`;
  syncGrid();
  syncZoomUi();
}
function stageBox() {
  return $('mapStage')?.getBoundingClientRect() || null;
}
function eventToWorld(e) {
  const box = stageBox();
  if (!box) return { x: 0, y: 0 };
  return { x: (e.clientX - box.left - M.cam.x) / M.cam.s, y: (e.clientY - box.top - M.cam.y) / M.cam.s };
}
function zoomAt(clientX, clientY, factor) {
  const box = stageBox();
  if (!box) return;
  const sx = clientX - box.left;
  const sy = clientY - box.top;
  const wx = (sx - M.cam.x) / M.cam.s;
  const wy = (sy - M.cam.y) / M.cam.s;
  M.cam.s = clamp(M.cam.s * factor, 0.2, 3);
  M.cam.x = sx - wx * M.cam.s;
  M.cam.y = sy - wy * M.cam.s;
  applyCam();
}
function fit() {
  const box = stageBox();
  if (!box || box.width < 20) return;
  const { w, h } = worldSize();
  const s = clamp(Math.min(box.width / w, box.height / h), 0.2, 1);
  M.cam.s = s;
  M.cam.x = (box.width - w * s) / 2;
  M.cam.y = (box.height - h * s) / 2;
  applyCam();
}

function mayBroadcast(op) {
  if (op?.layer === 'gm' || !M.index) return false;
  const assigned = Object.values(M.index.playerMaps || {}).includes(M.mapId);
  return M.mapId === M.index.activeMapId || assigned;
}
function broadcast(op, extra = {}) {
  if (!mayBroadcast(op)) return;
  const payload = { type: 'map_op', campaignId: M.campId, mapId: M.mapId, senderTabId: LIVE_TAB_ID, op, ...extra };
  try { if (JSON.stringify(payload).length > 3500) return; } catch (e) { return; }
  sendLiveBroadcast(payload);
}
function baseRevFor(op) {
  if (op.layer === 'gm') return M.gm?.rev || 0;
  return M.scene?.rev || 0;
}
async function commit(op, retry = true) {
  const data = await post({ action: 'mutate', mapId: M.mapId, baseRev: baseRevFor(op), op });
  if (data?.conflict && retry) {
    adopt(data);
    return commit(op, false);
  }
  if (!data?.ok) {
    toast(data?.error || 'Nicht gespeichert.');
    await reload({ quiet: true });
    return null;
  }
  adopt(data);
  M.live = true;
  if (op.kind !== 'move') broadcast(op);
  else broadcast(op);
  return data;
}
async function commitIndex(op) {
  const data = await post({ action: 'mutate', mapId: M.mapId, baseRev: M.index?.rev || 0, op });
  if (!data?.ok) {
    toast(data?.error || 'Nicht gespeichert.');
    return null;
  }
  adopt(data);
  return data;
}

function localBag(layer) {
  if (layer === 'gm') {
    if (!M.gm) M.gm = blankGm();
    return M.gm;
  }
  if (!M.scene) return null;
  if (!M.scene[layer]) M.scene[layer] = { tokens: [], strokes: [], images: [] };
  return M.scene[layer];
}
function addLocal(layer, key, obj) {
  const bag = localBag(layer);
  if (!bag) return;
  const arr = bag[key] || (bag[key] = []);
  const i = arr.findIndex((x) => x && x.id === obj.id);
  if (i >= 0) arr[i] = obj;
  else arr.push(obj);
}

async function reload({ quiet = false, fitCam = false } = {}) {
  if (!M.campId) return;
  if (loading) { loadAgain = true; return; }
  loading = true;
  const prev = shellKey();
  try {
    const data = await post({ action: 'load', mapId: canControl() ? (M.mapId || '') : '' });
    if (!data?.ok) {
      if (!quiet) {
        mount.innerHTML = deniedHtml(data?.error || 'Karte nicht geladen.');
      }
      return;
    }
    adopt(data);
    await ensureImages();
    M.live = true;
    const full = shellKey() !== prev || !$('mapStage');
    paint(full, fitCam && full);
    if (!full) {
      fillWorld();
      fillSide();
    }
  } finally {
    loading = false;
    if (loadAgain) { loadAgain = false; reload({ quiet: true }); }
  }
}

function newId(prefix) {
  return prefix + uid();
}
async function createMap() {
  const name = ($('mapNewName')?.value || 'Karte').trim() || 'Karte';
  const id = newId('map_');
  const data = await commitIndex({ kind: 'createMap', id, name });
  if (!data) return;
  M.mapId = id;
  M.fitted = false;
  await reload({ fitCam: true });
}
async function activate() {
  if (!M.mapId) return;
  const data = await commitIndex({ kind: 'setActive', mapId: M.mapId });
  if (!data) return;
  sendLiveBroadcast({ type: 'map_active', campaignId: M.campId, mapId: M.mapId, senderTabId: LIVE_TAB_ID });
  paint(true, false);
  toast('Karte ist für die Spieler aktiv.');
}
async function renameMap(name) {
  const clean = String(name || '').trim();
  if (!clean || !M.mapId) return;
  await commitIndex({ kind: 'renameMap', mapId: M.mapId, name: clean });
  paint(true, false);
}
async function deleteMap() {
  if (!M.mapId) return;
  if (M.banner !== 'Löschen bestätigen') { M.banner = 'Löschen bestätigen'; paint(true, false); return; }
  M.banner = '';
  const data = await commitIndex({ kind: 'deleteMap', mapId: M.mapId });
  if (!data) return;
  M.mapId = data.mapId || '';
  M.fitted = false;
  await reload({ fitCam: true });
}
async function saveText() {
  const hit = selected();
  if (!hit || hit.kind !== 'text') return;
  const t = hit.obj;
  t.text = $('mapText')?.value ?? t.text;
  t.bold = Boolean($('mapTextBold')?.checked);
  t.italic = Boolean($('mapTextItalic')?.checked);
  t.underline = Boolean($('mapTextUnder')?.checked);
  t.size = toInt($('mapTextSize')?.value, t.size || 18);
  t.seq = (t.seq || 0) + 1;
  await commit({ kind: 'putText', layer: hit.layer, text: t });
  fillWorld();
}
async function saveSettings(partial) {
  if (!canControl() || !M.scene) return;
  const read = (id, fallback) => { const el = $(id); return el ? el.value : fallback; };
  const meters = Number(String(read('mapMeters', M.scene.settings.metersPerCell)).replace(',', '.'));
  const bgColor = partial?.bgColor || read('mapBgColor', M.scene.settings.bgColor);
  const gridColor = partial?.gridColor || read('mapGridColor', M.scene.settings.gridColor);
  const op = {
    kind: 'settings',
    gridOn: partial && partial.gridOn !== undefined ? partial.gridOn : Boolean(M.scene.settings.gridOn),
    metersPerCell: Number.isFinite(meters) ? meters : 1.5,
    cols: toInt(partial?.cols ?? read('mapCols', M.scene.settings.cols), 40),
    rows: toInt(partial?.rows ?? read('mapRows', M.scene.settings.rows), 28),
    bgColor: hexOk(bgColor) ? bgColor : '#d4d4d8',
    gridColor: hexOk(gridColor) ? gridColor : '#64748b'
  };
  M.scene.settings.gridOn = op.gridOn;
  M.scene.settings.metersPerCell = op.metersPerCell;
  M.scene.settings.cols = op.cols;
  M.scene.settings.rows = op.rows;
  M.scene.settings.bgColor = op.bgColor;
  M.scene.settings.gridColor = op.gridColor;
  await commit(op);
  paint(false);
}
function placeToken(charId, label, at) {
  const ch = charId ? charRow(charId) : null;
  const token = {
    id: newId('tok_'),
    x: at.x,
    y: at.y,
    w: 64,
    h: 64,
    charId: charId || '',
    label: label || ch?.name || 'Token',
    imgId: '',
    bars: ['lp', 'mlp'],
    seq: 1,
    owner: low(CLOUD.currentUser)
  };
  addLocal('play', 'tokens', token);
  M.place = null;
  M.tool = 'select';
  M.selectedId = token.id;
  fillWorld();
  commit({ kind: 'putToken', layer: 'play', token });
}
function placeImage(at) {
  const pending = M.place;
  if (!pending || pending.kind !== 'image') return;
  const image = {
    id: newId('imo_'),
    imgId: pending.imgId,
    x: at.x - pending.w / 2,
    y: at.y - pending.h / 2,
    w: pending.w,
    h: pending.h,
    seq: 1,
    owner: low(CLOUD.currentUser)
  };
  addLocal(M.layer, 'images', image);
  M.place = null;
  M.tool = 'select';
  fillWorld();
  commit({ kind: 'putImage', layer: M.layer, image });
}
async function setBackground() {
  const pending = M.place;
  if (!pending || !canControl()) return;
  M.scene.settings.bgImageId = pending.imgId;
  M.scene.settings.bgW = pending.natW;
  M.scene.settings.bgH = pending.natH;
  M.place = null;
  M.fitted = false;
  await commit({ kind: 'setBg', imgId: pending.imgId, w: pending.natW, h: pending.natH });
  await ensureImages();
  paint(true, true);
}
function onFile(file) {
  if (!file) return;
  compressImg(file, 1600, 0.72, async (url) => {
    let dataUrl = String(url || '');
    if (dataUrl.length > 420000) {
      compressImg(file, 1100, 0.55, (smaller) => uploadImage(String(smaller || '')));
      return;
    }
    uploadImage(dataUrl);
  });
}
async function uploadImage(dataUrl) {
  if (!/^data:image\/(?:webp|jpeg);base64,/.test(dataUrl) || dataUrl.length > 450000) {
    toast('Bild zu groß. Kleineres Bild wählen.');
    return;
  }
  const imgId = newId('im_');
  const data = await post({ action: 'upload', imgId, dataUrl });
  if (!data?.ok) { toast(data?.error || 'Upload fehlgeschlagen.'); return; }
  M.images.set(data.imgId, dataUrl);
  if (data.index) M.index = data.index;
  const dim = await measureUrl(dataUrl);
  const long = Math.max(dim.w, dim.h, 1);
  const scale = Math.min(1, (8 * CELL) / long);
  M.place = { kind: 'image', imgId: data.imgId, w: Math.max(32, Math.round(dim.w * scale)), h: Math.max(32, Math.round(dim.h * scale)), natW: dim.w, natH: dim.h };
  if (M.dropStretch) {
    M.place.w = Math.max(CELL, Math.round(dim.w / CELL) * CELL);
    M.place.h = Math.max(CELL, Math.round(dim.h / CELL) * CELL);
    M.dropStretch = false;
  }
  M.tool = 'image';
  M.banner = canControl() ? 'Tippen setzt das Bild. Als Hintergrund nur auf der Ebene Karte.' : 'Tippen setzt das Bild auf den Spielbereich.';
  paint(true, false);
}
function measureUrl(url) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve({ w: im.naturalWidth || 512, h: im.naturalHeight || 512 });
    im.onerror = () => resolve({ w: 512, h: 512 });
    im.src = url;
  });
}
async function deleteObj(id, layer) {
  const hit = findObj(layer, id);
  if (!hit || !canDelete(hit.obj)) return;
  const bag = layerDoc(layer);
  if (bag) {
    for (const key of ['tokens', 'strokes', 'images']) {
      if (!Array.isArray(bag[key])) continue;
      bag[key] = bag[key].filter((x) => x && x.id !== id);
    }
  }
  if (M.selectedId === id) M.selectedId = '';
  fillWorld();
  fillSide();
  await commit({ kind: 'del', layer, id });
}
async function toggleBar(id, key, on) {
  const hit = findObj(M.layer, id) || selected();
  if (!hit || hit.kind !== 'token') return;
  const bars = new Set(hit.obj.bars || ['lp', 'mlp']);
  if (on) bars.add(key); else bars.delete(key);
  hit.obj.bars = [...bars];
  fillWorld();
  await commit({ kind: 'putToken', layer: hit.layer, token: hit.obj });
}

function previewLine(points, color, width) {
  const g = $('mapPreview');
  if (!g) return;
  if (!points || points.length < 2) { g.innerHTML = ''; return; }
  const pts = points.map((p) => {
    const x = Array.isArray(p) ? p[0] : p.x;
    const y = Array.isArray(p) ? p[1] : p.y;
    return `${Math.round(x)},${Math.round(y)}`;
  }).join(' ');
  g.innerHTML = `<polyline points="${pts}" fill="none" stroke="${hexOk(color) ? color : '#f43f5e'}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"></polyline>`;
}
function showMeasure(a, b) {
  const el = $('mapMeasure');
  if (!el) return;
  if (!a || !b) { el.hidden = true; previewLine(null); return; }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const meters = Math.hypot(dx, dy) / CELL * (M.scene?.settings?.metersPerCell || 1.5);
  const mid = worldToScreen((a.x + b.x) / 2, (a.y + b.y) / 2);
  el.hidden = false;
  el.style.left = mid.x + 'px';
  el.style.top = mid.y + 'px';
  el.textContent = meters.toFixed(1).replace('.', ',') + ' m';
  previewLine([a, b], '#38bdf8', 2);
}
function worldToScreen(x, y) {
  return { x: M.cam.x + x * M.cam.s, y: M.cam.y + y * M.cam.s };
}
function positionHit(id, obj, kind) {
  const el = mount?.querySelector(`.map-hit[data-id="${CSS.escape(id)}"]`);
  if (!el) return;
  const b = boxOf(obj, kind);
  el.style.left = b.x + 'px';
  el.style.top = b.y + 'px';
  el.style.width = b.w + 'px';
  el.style.height = b.h + 'px';
}

function hitAt(world) {
  const slop = 14;
  const inside = (obj, kind) => {
    const b = boxOf(obj, kind);
    return world.x >= b.x - slop && world.x <= b.x + b.w + slop && world.y >= b.y - slop && world.y <= b.y + b.h + slop;
  };
  const scan = (layer) => {
    const bag = layerDoc(layer);
    if (!bag) return null;
    const order = [['texts', 'text'], ['tokens', 'token'], ['shapes', 'shape'], ['images', 'image']];
    for (const [key, kind] of order) {
      const arr = bag[key] || [];
      for (let i = arr.length - 1; i >= 0; i--) if (inside(arr[i], kind)) return { kind, obj: arr[i], layer };
    }
    return null;
  };
  const layers = M.layer === 'gm' ? ['gm', 'play'] : ['play', M.layer];
  const seen = new Set();
  for (const layer of layers) {
    if (seen.has(layer)) continue;
    seen.add(layer);
    const hit = scan(layer);
    if (hit) return hit;
  }
  return null;
}
function startSingle(e) {
  const world = eventToWorld(e);
  if (M.tool === 'select') {
    const found = hitAt(world);
    if (found) {
      gesture = { type: 'drag', id: found.obj.id, kind: found.kind, layer: found.layer, start: world, origin: { x: found.obj.x, y: found.obj.y }, moved: false, pointerId: e.pointerId };
      M.selectedId = found.obj.id;
      return;
    }
  }
  if (M.tool === 'paint' || M.tool === 'erase') {
    gesture = { type: M.tool, pointerId: e.pointerId, points: [[world.x, world.y]], moved: false, layer: M.layer };
    return;
  }
  if (M.tool === 'shape') {
    gesture = { type: 'shape', pointerId: e.pointerId, start: world, moved: false, layer: M.layer };
    return;
  }
  if (M.tool === 'text') {
    placeText(world);
    return;
  }
  if (M.tool === 'measure') {
    gesture = { type: 'measure', pointerId: e.pointerId, start: world, moved: false };
    showMeasure(world, world);
    return;
  }
  gesture = { type: M.place ? 'place' : 'pan', pointerId: e.pointerId, start: world, sx: e.clientX, sy: e.clientY, ox: M.cam.x, oy: M.cam.y, moved: false };
  $('mapStage')?.classList.add('panning');
}
function startPinch() {
  const arr = [...pointers.values()];
  if (arr.length < 2) return null;
  const dx = arr[0].x - arr[1].x;
  const dy = arr[0].y - arr[1].y;
  return {
    type: 'pinch',
    dist: Math.max(20, Math.hypot(dx, dy)),
    s: M.cam.s,
    midX: (arr[0].x + arr[1].x) / 2,
    midY: (arr[0].y + arr[1].y) / 2
  };
}
function onPointerDown(e) {
  if (!e.target.closest('#mapStage')) return;
  if (e.target.closest('button,a,input,select,textarea')) return;
  e.preventDefault();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { mount.setPointerCapture(e.pointerId); } catch (err) {}
  if (pointers.size >= 2 && !(gesture && ['paint', 'erase', 'shape', 'drag', 'resize'].includes(gesture.type))) {
    gesture = startPinch();
    return;
  }
  startSingle(e);
}
function onPointerMove(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture?.type === 'pinch' && pointers.size >= 2) {
    const arr = [...pointers.values()];
    const dist = Math.max(20, Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y));
    const midX = (arr[0].x + arr[1].x) / 2;
    const midY = (arr[0].y + arr[1].y) / 2;
    zoomAt(midX, midY, dist / gesture.dist);
    gesture.dist = dist;
    gesture.s = M.cam.s;
    return;
  }
  if (!gesture || gesture.pointerId !== e.pointerId) return;
  const world = eventToWorld(e);
  if (gesture.type === 'pan' || gesture.type === 'place') {
    const dx = e.clientX - gesture.sx;
    const dy = e.clientY - gesture.sy;
    if (Math.hypot(dx, dy) > 5) gesture.moved = true;
    M.cam.x = gesture.ox + dx;
    M.cam.y = gesture.oy + dy;
    applyCam();
    return;
  }
  if (gesture.type === 'drag') {
    const dx = world.x - gesture.start.x;
    const dy = world.y - gesture.start.y;
    if (Math.hypot(dx, dy) > 3) gesture.moved = true;
    const found = findObj(gesture.layer, gesture.id);
    if (!found) return;
    found.obj.x = gesture.origin.x + dx;
    found.obj.y = gesture.origin.y + dy;
    found.obj.seq = (found.obj.seq || 0) + (gesture.moved ? 0 : 0);
    positionHit(gesture.id, found.obj, gesture.kind);
    const now = Date.now();
    if (gesture.moved && now - moveSendAt > 400) {
      moveSendAt = now;
      found.obj.seq = (found.obj.seq || 0) + 1;
      broadcast({ kind: 'move', layer: gesture.layer, id: gesture.id, x: found.obj.x, y: found.obj.y, seq: found.obj.seq }, { ephemeral: true });
    }
    return;
  }
  if (gesture.type === 'paint' || gesture.type === 'erase') {
    const last = gesture.points[gesture.points.length - 1];
    if (Math.hypot(world.x - last[0], world.y - last[1]) >= 2) {
      gesture.points.push([world.x, world.y]);
      gesture.moved = true;
      if (gesture.type === 'paint') previewLine(gesture.points, M.color, M.width);
      if (gesture.type === 'erase') eraseAlong(gesture);
      if (gesture.type === 'paint' && gesture.points.length >= 70) commitStrokeChunk(gesture);
    }
    return;
  }
  if (gesture.type === 'shape') {
    gesture.moved = true;
    previewLine([[gesture.start.x, gesture.start.y], [world.x, world.y]], M.color, 2);
    return;
  }
  if (gesture.type === 'measure') {
    gesture.moved = true;
    showMeasure(gesture.start, world);
  }
}
function snapBox(box, free) {
  if (free) return box;
  const s = CELL;
  return {
    x: Math.round(box.x / s) * s,
    y: Math.round(box.y / s) * s,
    w: Math.max(s, Math.round(box.w / s) * s),
    h: Math.max(s, Math.round(box.h / s) * s)
  };
}
function writeBox(obj, kind, box) {
  if (kind === 'token' && !obj.w) {
    obj.w = box.w;
    obj.h = box.h;
  }
  obj.x = box.x;
  obj.y = box.y;
  if (obj.w) {
    obj.w = box.w;
    obj.h = box.h;
  }
}
function commitStrokeChunk(g) {
  if (!g || g.points.length < 2) return;
  const stroke = { id: newId('stk_'), color: M.color, width: M.width, points: g.points.slice(), owner: low(CLOUD.currentUser), seq: 1 };
  addLocal(g.layer || M.layer, 'strokes', stroke);
  commit({ kind: 'putStroke', layer: g.layer || M.layer, stroke });
  g.points = [g.points[g.points.length - 1]];
}
function pointNearStroke(stroke, p) {
  const pts = stroke.points || [];
  const r = (Number(stroke.width) || 4) + 10;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / len2));
    if (Math.hypot(p.x - (a[0] + dx * t), p.y - (a[1] + dy * t)) <= r) return true;
  }
  return false;
}
function eraseAlong(g) {
  const bag = layerDoc(g.layer);
  if (!bag) return;
  g.ids = g.ids || new Set();
  const last = g.points[g.points.length - 1];
  const p = { x: last[0], y: last[1] };
  let added = false;
  const take = (arr, kind) => {
    (arr || []).forEach((obj) => {
      if (!obj || g.ids.has(obj.id)) return;
      const hit = kind === 'stroke'
        ? pointNearStroke(obj, p)
        : p.x >= obj.x && p.x <= obj.x + (obj.w || 0) && p.y >= obj.y && p.y <= obj.y + (obj.h || 0);
      if (!hit) return;
      g.ids.add(obj.id);
      added = true;
    });
  };
  take(bag.strokes, 'stroke');
  take(bag.shapes, 'shape');
  take(bag.texts, 'text');
  if (!added) return;
  for (const key of ['strokes', 'shapes', 'texts']) bag[key] = (bag[key] || []).filter((x) => !x || !g.ids.has(x.id));
  fillWorld();
}
function placeShape(a, b) {
  const raw = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  if (raw.w < 8 || raw.h < 8) return;
  const box = snapBox(raw, false);
  const shape = { id: newId('shp_'), x: box.x, y: box.y, w: box.w, h: box.h, color: M.color, owner: low(CLOUD.currentUser), seq: 1 };
  addLocal(M.layer, 'shapes', shape);
  M.selectedId = shape.id;
  fillWorld();
  commit({ kind: 'putShape', layer: M.layer, shape });
}
function placeText(at) {
  const text = { id: newId('txt_'), x: at.x, y: at.y, w: 180, h: 48, text: 'Text', size: 18, bold: false, italic: false, underline: false, color: M.color, owner: low(CLOUD.currentUser), seq: 1 };
  addLocal(M.layer, 'texts', text);
  M.selectedId = text.id;
  M.tool = 'select';
  fillWorld();
  commit({ kind: 'putText', layer: M.layer, text });
}

function finishPointer(e) {
  pointers.delete(e.pointerId);
  if (gesture?.type === 'pinch') {
    if (pointers.size < 2) gesture = null;
    return;
  }
  if (!gesture || gesture.pointerId !== e.pointerId) return;
  const g = gesture;
  gesture = null;
  $('mapStage')?.classList.remove('panning');
  const world = eventToWorld(e);
  if (g.type === 'place' && !g.moved && M.place) {
    if (M.place.kind === 'token') placeToken(M.place.charId, M.place.label, world);
    else if (M.place.kind === 'marker') placeToken('', M.place.label || 'X', world);
    else if (M.place.kind === 'image') placeImage(world);
  } else if (g.type === 'drag') {
    const found = findObj(g.layer, g.id);
    if (found && g.moved) {
      const box = snapBox(boxOf(found.obj, found.kind), e.altKey);
      writeBox(found.obj, found.kind, box);
      found.obj.seq = (found.obj.seq || 0) + 1;
      positionHit(found.obj.id, found.obj, found.kind);
      commit({ kind: 'resize', layer: g.layer, id: g.id, x: found.obj.x, y: found.obj.y, w: found.obj.w || box.w, h: found.obj.h || box.h, seq: found.obj.seq });
    } else if (found) {
      M.selectedId = found.obj.id;
      fillSide();
    }
  } else if (g.type === 'paint' && g.points.length >= 2) {
    commitStrokeChunk(g);
    previewLine(null);
    fillWorld();
  } else if (g.type === 'erase') {
    const ids = [...(g.ids || [])];
    previewLine(null);
    if (ids.length) commit({ kind: 'erase', layer: g.layer, ids });
    fillWorld();
  } else if (g.type === 'shape' && g.moved) {
    placeShape(g.start, world);
    previewLine(null);
  } else if (g.type === 'pan' && !g.moved && M.tool === 'select') {
    M.selectedId = '';
    fillSide();
  }
  if (reloadQueued) { reloadQueued = false; reload({ quiet: true }); }
}
function onWheel(e) {
  if (!e.target.closest('#mapStage')) return;
  e.preventDefault();
  zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.08 : 0.92);
}
function onClick(e) {
  const b = e.target.closest('[data-map]');
  if (!b || !mount.contains(b)) return;
  const act = b.dataset.map;
  if (act === 'tool') {
    M.tool = b.dataset.tool;
    if (M.tool !== 'token' && M.tool !== 'image') M.place = null;
    paint(true, false);
    if (M.tool === 'image') $('mapFile')?.click();
    return;
  }
  if (act === 'layer') { M.layer = b.dataset.layer; M.selectedId = ''; paint(true, false); return; }
  if (act === 'color') { M.color = b.dataset.color; paint(true, false); return; }
  if (act === 'width') { M.width = toInt(b.dataset.width, 4); paint(true, false); return; }
  if (act === 'fit') { fit(); return; }
  if (act === 'side') { M.sideOpen = !M.sideOpen; $('mapSide')?.classList.toggle('open', M.sideOpen); return; }
  if (act === 'grid') { saveSettings({ gridOn: !M.scene?.settings?.gridOn }); return; }
  if (act === 'create') { createMap(); return; }
  if (act === 'activate') { activate(); return; }
  if (act === 'del-map') { deleteMap(); return; }
  if (act === 'marker') { M.place = { kind: 'marker', label: 'X' }; M.banner = 'Tippen setzt den Marker.'; paint(true, false); return; }
  if (act === 'pick-char') {
    const ch = charRow(b.dataset.id);
    M.place = { kind: 'token', charId: b.dataset.id, label: ch?.name || 'Token' };
    M.banner = 'Tippen setzt das Token.';
    paint(true, false);
    return;
  }
  if (act === 'select-obj') { M.selectedId = b.dataset.id; M.layer = b.dataset.layer || M.layer; fillSide(); fillWorld(); return; }
  if (act === 'del') { deleteObj(b.dataset.id, b.dataset.layer || M.layer); return; }
  if (act === 'bg') { setBackground(); return; }
  if (act === 'clear-bg') {
    if (!M.scene) return;
    M.scene.settings.bgImageId = '';
    M.scene.settings.bgW = 0;
    M.scene.settings.bgH = 0;
    commit({ kind: 'clearBg' }).then(() => paint(true, true));
    return;
  }
  if (act === 'folder') {
    const id = b.dataset.id;
    if (id === M.mapId) { M.folderOpen = !M.folderOpen; fillSide(); return; }
    M.mapId = id;
    M.folderOpen = true;
    M.fitted = false;
    M.selectedId = '';
    reload({ fitCam: true });
    return;
  }
  if (act === 'toggle-chars') { M.charsOpen = !M.charsOpen; fillSide(); return; }
  if (act === 'gallery-add') { $('mapFile')?.click(); return; }
  if (act === 'drop-cancel') { $('mapDrop')?.remove(); M.dropFile = null; return; }
  if (act === 'drop-keep' || act === 'drop-grid') {
    M.dropStretch = act === 'drop-grid';
    const file = M.dropFile;
    $('mapDrop')?.remove();
    if (file) onFile(file);
    return;
  }
  if (act === 'gallery-place') {
    M.place = { kind: 'image', imgId: b.dataset.id, w: 256, h: 256 };
    M.banner = 'Tippen setzt das Bild.';
    paint(true, false);
    return;
  }
}
function onChange(e) {
  if (e.target.id === 'mapCamp') {
    location.href = '?karte=1&camp=' + encodeURIComponent(e.target.value);
    return;
  }
  if (e.target.id === 'mapPick') {
    M.mapId = e.target.value;
    M.fitted = false;
    M.selectedId = '';
    reload({ fitCam: true });
    return;
  }
  if (e.target.id === 'mapName') renameMap(e.target.value);
  if (['mapMeters', 'mapCols', 'mapRows', 'mapBgColor', 'mapGridColor', 'mapText', 'mapTextSize'].includes(e.target.id) || ['mapTextBold', 'mapTextItalic', 'mapTextUnder'].includes(e.target.id)) {
    if (e.target.id.startsWith('mapText')) saveText();
    else saveSettings();
  }
  if (e.target.dataset.map === 'access') {
    const id = e.target.dataset.id;
    const cur = accessOf(id) || {};
    const next = { show: Boolean(cur.show), link: Boolean(cur.link), [e.target.dataset.flag]: e.target.checked };
    commitIndex({ kind: 'setCharAccess', charId: id, show: next.show, link: next.link }).then(() => fillSide());
  }
  if (e.target.dataset.map === 'player-map') {
    commitIndex({ kind: 'setPlayerMap', user: e.target.dataset.user, mapId: e.target.checked ? M.mapId : '' }).then(() => fillSide());
  }
  if (e.target.dataset.map === 'bar') toggleBar(e.target.dataset.id, e.target.dataset.bar, e.target.checked);
}
function onKey(e) {
  if (!mount || e.target.closest('input,textarea,select')) return;
  if (e.key === 'Escape') { M.place = null; M.banner = ''; M.selectedId = ''; paint(true, false); }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    const hit = selected();
    if (hit) { e.preventDefault(); deleteObj(hit.obj.id, hit.layer); }
  }
}
function onLive(msg) {
  if (!msg || msg.campaignId !== M.campId) return;
  if (msg.senderTabId === LIVE_TAB_ID) { M.live = true; return; }
  M.live = true;
  if (msg.type === 'map_active') {
    if (canControl() && M.mapId && M.mapId !== msg.mapId) {
      if (M.index) M.index.activeMapId = msg.mapId;
      paint(false);
      return;
    }
    requestReload();
    return;
  }
  if (msg.type !== 'map_op' || msg.mapId !== M.mapId) return;
  if (msg.ephemeral && msg.op?.kind === 'move') {
    const op = msg.op;
    const found = findObj(op.layer, op.id);
    if (!found || (gesture && gesture.id === op.id)) return;
    if (op.seq < (found.obj.seq || 0)) return;
    found.obj.x = op.x;
    found.obj.y = op.y;
    found.obj.seq = op.seq;
    positionHit(op.id, found.obj, found.kind);
    return;
  }
  requestReload();
}
function requestReload() {
  if (gesture) { reloadQueued = true; return; }
  reload({ quiet: true });
}
function refreshBars() {
  if (gesture || !$('mapWorld')) return;
  mount.querySelectorAll('.map-hit[data-kind="token"]').forEach((el) => {
    const found = findObj(el.dataset.layer, el.dataset.id);
    const box = el.querySelector('.map-tok-bars');
    if (found && box) box.innerHTML = barsHtml(found.obj.charId, found.obj.bars);
  });
}
function bind() {
  if (booted) return;
  booted = true;
  mount.addEventListener('pointerdown', onPointerDown);
  mount.addEventListener('pointermove', onPointerMove);
  mount.addEventListener('pointerup', finishPointer);
  mount.addEventListener('pointercancel', finishPointer);
  mount.addEventListener('wheel', onWheel, { passive: false });
  mount.addEventListener('click', onClick);
  mount.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
  mount.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file || !/^image\/(?:png|jpeg|webp|gif)/.test(file.type)) return;
    e.preventDefault();
    M.dropFile = file;
    const stage = $('mapStage');
    if (!stage) return;
    let box = $('mapDrop');
    if (!box) { box = document.createElement('div'); box.id = 'mapDrop'; box.className = 'map-drop'; stage.appendChild(box); }
    box.innerHTML = '<p>Bild ablegen</p><button type="button" data-map="drop-keep">Auflösung behalten</button><button type="button" data-map="drop-grid">Aufs Raster strecken</button><button type="button" data-map="drop-cancel">Abbrechen</button>';
  });
  mount.addEventListener('change', onChange);
  mount.addEventListener('change', (e) => { if (e.target.id === 'mapFile') { onFile(e.target.files?.[0]); e.target.value = ''; } });
  mount.addEventListener('input', (e) => {
    if (e.target.id !== 'mapZoom') return;
    const box = stageBox();
    if (!box || !M.cam.s) return;
    zoomAt(box.left + box.width / 2, box.top + box.height / 2, (toInt(e.target.value, 100) / 100) / M.cam.s);
  });
  document.addEventListener('keydown', onKey);
  offLive = onLiveMapEvent(onLive);
  pollTimer = setInterval(() => { if (!document.hidden && !gesture) reload({ quiet: true }); }, 5000);
  listTimer = setInterval(() => { if (!document.hidden) fetchLobbyList(true).then(refreshBars); }, 8000);
}

function ensureCss() {
  if ($('mapCss')) return;
  const link = document.createElement('link');
  link.id = 'mapCss';
  link.rel = 'stylesheet';
  link.href = './css/map.css';
  document.head.appendChild(link);
}

export async function bootMap(params) {
  ensureCss();
  document.body.classList.add('map-mode');
  document.title = 'Karte – Scherbensturm';
  mount = document.createElement('div');
  mount.id = 'mapApp';
  mount.className = 'map-app';
  document.body.appendChild(mount);
  mount.innerHTML = '<div class="map-empty"><p>Lade Karte…</p></div>';
  await fetchLobbyList(true);
  if (!CLOUD.currentUser && !CLOUD.isAdmin) {
    mount.innerHTML = deniedHtml('Melde dich in der Lobby an, dann öffne die Karte erneut.');
    return;
  }
  const camps = accessibleCamps();
  const asked = String(params.get('camp') || '').trim();
  if (asked && !camps.some((c) => c.id === asked)) {
    mount.innerHTML = deniedHtml('Kein Zugriff auf diese Kampagne.');
    return;
  }
  if (!asked && camps.length !== 1) {
    mount.innerHTML = pickerHtml(camps);
    return;
  }
  M.campId = asked || camps[0].id;
  bind();
  await reload({ fitCam: true });
}

import { $, esc, toInt, uid } from './utils.js';
import { CLOUD, S, LIVE_TAB_ID, getCharCampaignId, getAccessibleCampaigns, isEnemySheet, getEnemyMeta, toast } from './state.js';
import { getCloudEndpoint, sendLiveBroadcast, onLiveMapEvent, fetchLobbyList } from './cloud.js';
import { compressImg } from './modals.js';

const CELL = 64;
const COLORS = ['#f43f5e', '#f59e0b', '#22c55e', '#38bdf8', '#a78bfa', '#f8fafc', '#0f172a'];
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
function worldSize() {
  const bg = M.scene?.settings;
  if (bg?.bgW > 0 && bg?.bgH > 0) return { w: bg.bgW, h: bg.bgH };
  return { w: 40 * CELL, h: 28 * CELL };
}
function layerDoc(layer) {
  if (layer === 'gm') return M.gm;
  return M.scene ? M.scene[layer] : null;
}
function findObj(layer, id) {
  const bag = layerDoc(layer);
  if (!bag) return null;
  for (const kind of ['tokens', 'strokes', 'images']) {
    const obj = (bag[kind] || []).find((x) => x && x.id === id);
    if (obj) return { kind: kind === 'images' ? 'image' : kind === 'strokes' ? 'stroke' : 'token', obj, layer };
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
function campChars() {
  const cid = M.campId;
  return (CLOUD.list || []).filter((ch) => {
    if (!ch?.id) return false;
    if (isEnemySheet(ch.id)) {
      if (!canControl()) return false;
      const meta = getEnemyMeta(ch.id);
      return Boolean(meta?.campaignIds?.includes(cid));
    }
    return getCharCampaignId(ch.id) === cid;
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

function toolBtn(id, label, tip) {
  return `<button type="button" class="btn ${M.tool === id ? 'on' : ''}" data-map="tool" data-tool="${id}" aria-pressed="${M.tool === id ? 'true' : 'false'}" data-tip="${esc(tip)}">${label}</button>`;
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
function tabsHtml() {
  if (!canControl()) return `<div class="map-tabs"><span class="map-tab on">Spielbereich</span></div>`;
  const tab = (id, label, cls = '') => `<button type="button" class="map-tab ${cls} ${M.layer === id ? 'on' : ''}" data-map="layer" data-layer="${id}">${label}</button>`;
  return `<div class="map-tabs">${tab('play', 'Spielbereich')}${tab('map', 'Karte')}${tab('gm', 'Spielleiter', 'gm')}</div>`;
}
function footHtml() {
  const swatches = COLORS.map((c) => `<button type="button" class="map-swatch ${M.color === c ? 'on' : ''}" style="background:${c}" data-map="color" data-color="${c}" aria-label="Farbe ${c}"></button>`).join('');
  const widths = WIDTHS.map((w) => `<button type="button" class="btn ${M.width === w ? 'on' : ''}" data-map="width" data-width="${w}">${w}</button>`).join('');
  const meters = M.scene?.settings?.metersPerCell ?? 1.5;
  const gridOn = Boolean(M.scene?.settings?.gridOn);
  const grid = canControl()
    ? `<button type="button" class="btn ${gridOn ? 'on' : ''}" data-map="grid">${gridOn ? 'Raster an' : 'Raster aus'}</button><label class="map-note">Zelle <input id="mapMeters" class="inp" inputmode="decimal" value="${String(meters).replace('.', ',')}" style="width:5.2rem"> m</label>`
    : `<span class="map-note">${gridOn ? 'Raster an' : 'Raster aus'} · ${String(meters).replace('.', ',')} m</span>`;
  return `${swatches}<span class="map-note">Stärke</span>${widths}${grid}<button type="button" class="btn" data-map="fit">Einpassen</button><button type="button" class="btn" data-map="side">Szene</button>`;
}
function shellHtml() {
  if (!M.scene) {
    const create = canControl()
      ? `<label class="map-note">Neue Karte <input id="mapNewName" class="inp" maxlength="48" placeholder="Hafen"></label><button type="button" class="btn btn-pri" data-map="create">Anlegen</button>`
      : `<p>Der Spielleiter hat noch keine Karte aktiviert.</p>`;
    return `<div class="map-top">${headerHtml()}</div><div class="map-empty"><h2>Keine Szene</h2>${create}<a class="btn" href="?lobby=1">Zur Lobby</a></div>`;
  }
  const inactive = canControl() && M.mapId && M.index?.activeMapId !== M.mapId;
  return `<div class="map-top">${headerHtml()}</div>
    ${tabsHtml()}
    ${inactive ? '<div class="map-banner">Nicht die aktive Szene. Spieler sehen sie nicht, und nichts davon geht auf den Live-Kanal.</div>' : ''}
    ${M.banner ? `<div class="map-banner">${esc(M.banner)}</div>` : ''}
    <div class="map-body">
      <div class="map-tools" role="toolbar" aria-label="Werkzeuge">
        ${toolBtn('select', 'Wahl', 'Verschieben und auswählen. Ziehen auf leerer Fläche schwenkt.')}
        ${toolBtn('paint', 'Malen', 'Freihand auf der aktiven Ebene.')}
        ${toolBtn('measure', 'Maß', 'Distanz in Metern, auch bei unsichtbarem Raster.')}
        ${toolBtn('token', 'Token', 'Charaktertoken setzen.')}
        ${toolBtn('image', 'Bild', 'Bild importieren.')}
      </div>
      <div class="map-stage-wrap">
        <div id="mapStage" class="map-stage tool-${M.tool}" data-tool="${M.tool}">
          <div id="mapWorld" class="map-world"></div>
          <div id="mapMeasure" class="map-measure" hidden></div>
        </div>
      </div>
      <aside id="mapSide" class="map-side ${M.sideOpen ? 'open' : ''}" aria-label="Szene"></aside>
    </div>
    <div class="map-foot">${footHtml()}</div>
    <input id="mapFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>`;
}

function strokeSvg(strokes) {
  return (strokes || []).map((s) => {
    const pts = (s.points || []).map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join(' ');
    const color = hexOk(s.color) ? s.color : '#f43f5e';
    return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="${clamp(toInt(s.width, 4), 1, 48)}" stroke-linecap="round" stroke-linejoin="round"></polyline>`;
  }).join('');
}
function tokenHtml(t, layer) {
  const live = M.tool === 'select' && M.layer === layer ? '1' : '0';
  const face = t.imgId && M.images.get(t.imgId)
    ? `<img src="${esc(M.images.get(t.imgId))}" alt="">`
    : (portrait(t.charId) ? `<img src="${esc(portrait(t.charId))}" alt="">` : `<span>${esc((t.label || '?').slice(0, 2))}</span>`);
  return `<div class="map-hit ${M.selectedId === t.id ? 'on' : ''}" data-id="${esc(t.id)}" data-kind="token" data-layer="${layer}" data-live="${live}" data-char="${esc(t.charId || '')}" style="left:${t.x - 32}px;top:${t.y - 32}px;width:64px">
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
function propsHtml(bag, layer) {
  if (!bag) return '';
  return `${(bag.images || []).map((im) => imageHtml(im, layer)).join('')}${(bag.tokens || []).map((t) => tokenHtml(t, layer)).join('')}`;
}
function fillWorld() {
  const world = $('mapWorld');
  if (!world || !M.scene) return;
  const { w, h } = worldSize();
  world.style.width = w + 'px';
  world.style.height = h + 'px';
  const bgId = M.scene.settings?.bgImageId || '';
  const bgSrc = bgId ? (M.images.get(bgId) || '') : '';
  const gridOn = Boolean(M.scene.settings?.gridOn);
  const gm = canControl() ? M.gm : null;
  world.innerHTML = `${bgSrc ? `<img class="map-bg" alt="" src="${esc(bgSrc)}" width="${w}" height="${h}">` : ''}
    <div class="map-grid" ${gridOn ? '' : 'hidden'}></div>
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
function fillSide() {
  const side = $('mapSide');
  if (!side) return;
  const rename = canControl() && M.mapId
    ? `<label class="map-note">Name <input id="mapName" class="inp" maxlength="48" value="${esc((M.index?.maps || []).find((m) => m.id === M.mapId)?.name || '')}"></label>`
    : '';
  const create = canControl()
    ? `<label class="map-note">Neue Karte <input id="mapNewName" class="inp" maxlength="48" placeholder="Name"></label><button type="button" class="btn" data-map="create">Anlegen</button><button type="button" class="btn btn-err" data-map="del-map">Karte löschen</button>`
    : '';
  const bgBtn = canControl() && M.place?.kind === 'image'
    ? `<button type="button" class="btn btn-pri" data-map="bg">Als Kartenhintergrund</button>`
    : '';
  const picker = M.tool === 'token'
    ? `<h2>Token setzen</h2><button type="button" class="btn" data-map="marker">Marker ohne Bogen</button><div class="map-list">${campChars().map((ch) => `<button type="button" class="map-row" data-map="pick-char" data-id="${esc(ch.id)}"><span>${esc(ch.name || 'Charakter')}</span></button>`).join('') || '<p class="map-note">Keine Charaktere in dieser Kampagne.</p>'}</div>`
    : '';
  side.innerHTML = `${rename}${create}${bgBtn}${picker}<h2>${M.layer === 'gm' ? 'Spielleiter' : M.layer === 'map' ? 'Karte' : 'Spielbereich'}</h2>${objectRows(M.layer)}${inspectorHtml()}<p class="map-note">Löschen: Besitzer oder Spielleitung. Schieben: alle auf dem Spielbereich.</p>`;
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
function applyCam() {
  const world = $('mapWorld');
  if (!world) return;
  world.style.transform = `translate(${M.cam.x}px, ${M.cam.y}px) scale(${M.cam.s})`;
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
  if (!M.index || M.mapId !== M.index.activeMapId) return false;
  if (op?.layer === 'gm') return false;
  return true;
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
async function saveSettings(partial) {
  if (!canControl() || !M.scene) return;
  const metersEl = $('mapMeters');
  const meters = metersEl ? Number(String(metersEl.value || '').replace(',', '.')) : M.scene.settings.metersPerCell;
  const op = {
    kind: 'settings',
    gridOn: partial && partial.gridOn !== undefined ? partial.gridOn : Boolean(M.scene.settings.gridOn),
    metersPerCell: Number.isFinite(meters) ? meters : 1.5
  };
  M.scene.settings.gridOn = op.gridOn;
  M.scene.settings.metersPerCell = op.metersPerCell;
  await commit(op);
  paint(false);
}
function placeToken(charId, label, at) {
  const ch = charId ? charRow(charId) : null;
  const token = {
    id: newId('tok_'),
    x: at.x,
    y: at.y,
    charId: charId || '',
    label: label || ch?.name || 'Token',
    imgId: '',
    bars: ['lp', 'mlp'],
    seq: 1,
    owner: low(CLOUD.currentUser)
  };
  addLocal(M.layer, 'tokens', token);
  M.place = null;
  M.tool = 'select';
  M.selectedId = token.id;
  fillWorld();
  commit({ kind: 'putToken', layer: M.layer, token });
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
  const dim = await measureUrl(dataUrl);
  const long = Math.max(dim.w, dim.h, 1);
  const scale = Math.min(1, (8 * CELL) / long);
  M.place = { kind: 'image', imgId: data.imgId, w: Math.max(32, Math.round(dim.w * scale)), h: Math.max(32, Math.round(dim.h * scale)), natW: dim.w, natH: dim.h };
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
  const pts = points.map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join(' ');
  g.innerHTML = `<polyline points="${pts}" fill="none" stroke="${hexOk(color) ? color : '#f43f5e'}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"></polyline>`;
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
  if (kind === 'image') {
    el.style.left = obj.x + 'px';
    el.style.top = obj.y + 'px';
  } else {
    el.style.left = (obj.x - 32) + 'px';
    el.style.top = (obj.y - 32) + 'px';
  }
}

function startSingle(e) {
  const world = eventToWorld(e);
  const hit = e.target.closest?.('.map-hit');
  const layerOk = hit && hit.dataset.layer === M.layer && M.tool === 'select';
  if (layerOk) {
    const found = findObj(hit.dataset.layer, hit.dataset.id);
    if (!found) return;
    gesture = { type: 'drag', id: found.obj.id, kind: found.kind, layer: found.layer, start: world, origin: { x: found.obj.x, y: found.obj.y }, moved: false, pointerId: e.pointerId };
    M.selectedId = found.obj.id;
    return;
  }
  if (M.tool === 'paint') {
    gesture = { type: 'paint', pointerId: e.pointerId, points: [world], moved: false };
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
  if (pointers.size >= 2) {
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
  if (gesture.type === 'paint') {
    const last = gesture.points[gesture.points.length - 1];
    if (Math.hypot(world.x - last[0], world.y - last[1]) >= 3 && gesture.points.length < 100) {
      gesture.points.push([world.x, world.y]);
      previewLine(gesture.points, M.color, M.width);
    }
    return;
  }
  if (gesture.type === 'measure') {
    gesture.moved = true;
    showMeasure(gesture.start, world);
  }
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
      found.obj.seq = (found.obj.seq || 0) + 1;
      commit({ kind: 'move', layer: g.layer, id: g.id, x: found.obj.x, y: found.obj.y, seq: found.obj.seq });
    } else if (found) {
      M.selectedId = found.obj.id;
      fillSide();
    }
  } else if (g.type === 'paint' && g.points.length >= 2) {
    const stroke = { id: newId('stk_'), color: M.color, width: M.width, points: g.points, owner: low(CLOUD.currentUser) };
    addLocal(M.layer, 'strokes', stroke);
    previewLine(null);
    fillWorld();
    commit({ kind: 'putStroke', layer: M.layer, stroke });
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
  if (act === 'color') { M.color = b.dataset.color; paint(false); return; }
  if (act === 'width') { M.width = toInt(b.dataset.width, 4); paint(false); return; }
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
  if (e.target.id === 'mapMeters') saveSettings();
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
  mount.addEventListener('change', onChange);
  mount.addEventListener('change', (e) => { if (e.target.id === 'mapFile') { onFile(e.target.files?.[0]); e.target.value = ''; } });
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

import { $, esc, toInt, uid, safeStorageSet, warnCatch, setPageFavicon, syncBetaDocumentTitle } from './utils.js';
 import { CLOUD, S, LIVE_TAB_ID, CUSTOM_ICONS, TOKEN_MARKERS, getCharCampaignId, getAccessibleCampaigns, isEnemySheet, getEnemyMeta, canManageChar, toast, getCharOwner, getRollVisibleCampaignIds, saveRegistryLocal, findUserKeyByName, renderSystemIconHtml, getVisibleTokenMarkersForCampaign, getSheetActiveStatuses } from './state.js';
import { isCharLobbyVisible } from './account.js';
 import { getCloudEndpoint, sendLiveBroadcast, onLiveMapEvent, syncCloudRegistry, fetchLobbyList, applyCloudResourceDelta, fetchForeignCharacterSheet, getCachedForeignSheet, getLiveCharPatch, handleIncomingDicePayload, scheduleCloudSync, loadCustomIconsCache, fetchCustomIcons, loadTokenMarkersCache, fetchTokenMarkers, isOpenSheetMatching, getLiveStatusOverride, recordLiveStatusOverride } from './cloud.js';
 import { compressImg } from './modals.js';
import { sideMarkup, charListMarkup, journalTreeMarkup, handoutModalMarkup, mapSettingsMarkup, galleryMarkup, galleryModalMarkup, optMarkup, deckMarkup, tokenOptionsMarkup, buildPermEditorHtml, railMenuMarkup, drawFlyoutMarkup, MAP_PALETTE_GRID, resolveTextFontStack, snapMeasurePoint, hexToHsv, hsvToHex, stdColorPickerMarkup, computeRulerWaypoints, collectMapOwnImgIds, buildMapBundlePayload, parseMapImportPayload, planImportFolders, mapImportModalMarkup } from './map-face.js';
 import { chatHtml, chatLineHtml, optionsHtml, mapPref, diceLine, setDiceChatListener } from './map-chat.js';
 import { initWatch, loadWatchState, watchSideHtml, handleWatchSideAction, handleWatchSideInput, handleWatchLiveEvent, handleWatchRtcSeek, getWatchTabBadge } from './map-watch.js';
import { initMapRtc, syncMapRtcRoom, handleMapRtcSignal, sendRtcPacket, getRtcStats, destroyMapRtc, setMapRtcEnabled } from './map-rtc.js';
 import { PALETTES, LEGACY_PALETTES, STATUS_DEFS, SPECIAL_NEUTRALIZED_MARKER_ID } from './constants.js';
import { hooks } from './ui-hooks.js';
import { openInitiativePopout } from './initiative.js';
import { icon as stIcon } from './icons.js';
import { toggleDockTool } from './dock.js';
import { getLpMax, getMlpMax, getApMax, getMapMax, getCresMax, getExtraSecMax } from './calc.js';
import { normalizeVision, normalizeFowDoc, extractWallSegments, computeVisionPolygon, polygonBounds, isBoxVisibleInPolys, renderFowCanvas, simplifyPolygon } from './map-fow.js';

const CELL = 64;
const COLORS = ['#000000','#ffffff','#f43f5e','#fb7185','#f59e0b','#facc15','#84cc16','#22c55e','#14b8a6','#38bdf8','#2563eb','#6366f1','#a78bfa','#e879f9','#94a3b8','#7c2d12'];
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
  color: '#000000',
  lastObjColor: '#000000',
  playerColor: '#f43f5e',
  measureColor: '',
  playerColorDirty: false,
  width: 4,
  selectedId: '',
  place: null,
  cam: { x: 40, y: 40, s: 1 },
  fitted: false,
  sideOpen: false,
  charsOpen: true,
  sideTab: 'chars',
  railOpen: true,
  shapeKind: 'rect',
  fill: '',
  textBg: '',
  fontFamily: 'sans',
  opacity: 1,
  font: 18,
  bold: false,
  italic: false,
  underline: false,
  measureMode: 'line',
  measureSnap: 'center',
  measureFade: 'instant',
  measureTokenMove: false,
  measureBroadcast: true,
  measureAngle: 45,
  measureWidth: Math.max(1, Math.min(12, Number(localStorage.getItem('mapMeasureWidth') || 4) || 4)),
  measureTransparency: (() => {
    const raw = localStorage.getItem('mapMeasureTransparency');
    const n = raw != null && raw !== '' ? Number(raw) : 45;
    return Number.isFinite(n) ? Math.max(0, Math.min(90, Math.round(n))) : 45;
  })(),
  railMenuOpen: false,
  drawFlyoutOpen: false,
  colorPickerOpen: false,
  colorDraft: '',
  colorHsv: null,
  pillPop: '',
  clearDrawArm: false,
  lastDrawTool: 'paint',
  rulers: new Map(),
  seenPingIds: new Set(),
  seenShowIds: new Set(),
  openedAt: Date.now(),
  stickyMeasure: null,
  folderOpen: true,
  live: false,
  banner: '',
  optShut: false,
  sel: [],
  clip: [],
  pointer: { x: 0, y: 0 },
  charImgId: '',
  editText: '',
  offline: false,
  deckOpen: false,
  deckHeight: Number(localStorage.getItem('mapDeckHeight') || 0) || 0,
  deckThumbSize: Math.max(100, Math.min(260, Number(localStorage.getItem('mapDeckThumbSize') || 168) || 168)),
  deckPlayersOpen: false,
  deckGear: '',
  deckArm: '',
  secEdit: '',
  jrnQuery: '',
  secOpenLocal: new Map(),
  handoutModal: null,
  hoImgUpload: false,
  thumbFor: '',
  uploadName: '',
  objOpen: false,
  chatPinned: true,
  chatScrollTop: 0,
  chatMenuId: '',
  deckFolder: '',
  mfldEdit: '',
  mfldDelArm: '',
  deckDrag: null,
  markerDlg: null,
  tokOpt: null,
  tokOptScroll: 0,
  actorDelArm: '',
  galFolder: '__all__',
  galSort: 'date-desc',
  gfldEdit: '',
  gfldDelArm: '',
  galDlg: null,
  galUploadOnly: false,
  poly: null,
  fowAction: 'reveal',
  fowShape: 'rect',
  fowGmAlpha: 0.55,
  fowPoly: null,
  fowExplored: { mapId: '', resetSeq: 0, stamps: [] },
  fowLastStampByTok: new Map(),
  gearTab: 'general',
  wallClearArm: false,
  selectedWallId: '',
  shiftDown: false,
  altDown: false,
  suppressCtxUntil: 0,
  presenceOpen: false,
  deckSelectMode: false,
  deckSelectedIds: new Set(),
  deckBulkBusy: false,
  deckBulkStatus: '',
  mapImportOpen: false,
  mapImportItems: [],
  mapImportFolders: [],
  mapImportError: '',
  mapImportTargetFolder: '',
  mapImportBusy: false,
  mapImportStatus: '',
  playerView: false,
  playerViewTarget: '__all__'
};

let mount = null;
let offLive = null;
let pollTimer = 0;
let listTimer = 0;
let chatTimer = 0;
let presenceTimer = 0;
let presenceCleanTimer = 0;
let ephemeralTimer = 0;
let ephemeralMoveSendAt = 0;
let fowExploredTimer = 0;
let presenceBound = false;
const MAP_PRESENCE_TTL_MS = 45000;
const presenceMap = new Map();
let gesture = null;
let pointers = new Map();
let reloadQueued = false;
let barsRefreshQueued = false;
const seenStatusRelaySigs = new Map();
let loading = false;
let loadAgain = false;
let loadSeq = 0;
let loadedMapId = '';
let holdLoads = 0;
let commitQueue = Promise.resolve();
let pendingCommits = 0;
let batchCommitDepth = 0;
let styleDraft = null;
let moveSendAt = 0;
let arrowNav = null;
const remoteStrokes = new Map();
const remoteMoveTargets = new Map();
const remoteRulerTargets = new Map();
const seenCommittedOpIds = new Set();
let liveAnimRaf = 0;
let liveAnimLastMs = 0;
let dragRaf = 0;
let moveRtcSendAt = 0;
let moveBroadcastSendAt = 0;
let moveEphemeralSendAt = 0;
let ownMoveEphemeralSent = false;
let moveRtcLanded = false;
let strokeRtcLanded = false;
let rulerRtcLanded = false;
let lastDragFowAt = 0;
let strokeRtcSendAt = 0;
let strokeBroadcastSendAt = 0;
let strokeEphemeralSendAt = 0;
let ownStrokeEphemeralSent = false;
let rulerRtcSendAt = 0;
let rulerBroadcastSendAt = 0;
let ephemeralPollTick = 0;
let ephemeralInFlight = false;
const gone = new Set();
let booted = false;
let localMapBc = null;
function postLocalMapBc(msg) {
  if (!localMapBc || !msg || typeof msg !== 'object') return;
  try { localMapBc.postMessage(msg); } catch (e) {}
}

const low = (v) => String(v || '').trim().toLowerCase();
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const hexOk = (v) => /^#[0-9a-fA-F]{6}$/.test(String(v || ''));
const isRealController = () => M.role === 'admin' || M.role === 'gm';
const canControl = () => isRealController() && !M.playerView;
const isTablePlayerView = () => Boolean(M.playerView && isRealController() && M.playerViewTarget === '__all__');
const effectiveActorLow = () => {
  if (M.playerView && isRealController()) return M.playerViewTarget === '__all__' ? '' : low(M.playerViewTarget);
  return low(CLOUD.currentUser);
};
const canViewManageChar = (id) => {
  if (!M.playerView) return canControl() || canManageChar(id);
  const target = effectiveActorLow();
  return Boolean(target && low(getCharOwner(id)) === target);
};
function syncMapDocTitle() {
  if (M.offline) {
    syncBetaDocumentTitle('Karten-Editor – Scherbensturm');
  } else if (M.playerView && isRealController()) {
    syncBetaDocumentTitle('Spieleransicht – Karte – Scherbensturm');
  } else {
    syncBetaDocumentTitle('Karte – Scherbensturm');
  }
}
function isPlayerVisionSourceToken(tok) {
  if (!tok || !tok.vision?.on) return false;
  if (canControl()) return true;
  if (isTablePlayerView()) {
    if (tok.charId) {
      return !isEnemySheet(tok.charId) || Boolean(M.index?.charPerms?.[tok.charId]?.control);
    }
    if (tok.actorId) {
      if (M.index?.actorControl?.[tok.actorId]) return true;
      const a = (M.index?.actors || []).find((x) => x && x.id === tok.actorId);
      return Boolean(a?.canControl);
    }
    const users = campUsers();
    return users.length ? users.some((u) => low(u) === low(tok.owner)) : true;
  }
  const target = effectiveActorLow();
  if (!target) return false;
  if (tok.actorId) {
    if (M.index?.actorControl?.[tok.actorId]) return true;
    const a = (M.index?.actors || []).find((x) => x && x.id === tok.actorId);
    if (a?.canControl) return true;
    if (a) {
      const p = getTokenPerm('actor', tok.actorId);
      if (p.ctrlMode === 'all') return true;
      if (p.ctrlMode === 'users') return p.ctrlUsers.includes(target);
      if (p.ctrlMode === 'none') return false;
    }
    return false;
  }
  if (tok.charId) {
    const cp = M.index?.charPerms?.[tok.charId];
    if (cp && cp.control !== undefined) return Boolean(cp.control);
    if (M.index?.charAccess?.[tok.charId]) {
      const p = getTokenPerm('char', tok.charId);
      if (p.ctrlMode === 'all') return true;
      if (p.ctrlMode === 'none') return false;
      if (p.ctrlMode === 'users') return p.ctrlUsers.includes(target);
    }
    return low(getCharOwner(tok.charId)) === target;
  }
  return low(tok.owner) === target;
}
const endpoint = () => getCloudEndpoint().replace(/\/sheets$/, '/maps');

let reloadAbortCtrl = null;
async function post(body, opts = {}) {
  if (M.offline) return offlinePost(body);
  const timeoutMs = opts.timeoutMs ?? (body?.action === 'upload' ? 25000 : 15000);
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const extSignal = opts.signal || null;
  const onExtAbort = () => { try { ctrl?.abort(); } catch (e) {} };
  if (extSignal && ctrl) {
    if (extSignal.aborted) {
      return { ok: false, error: 'Abgebrochen.', aborted: true };
    }
    extSignal.addEventListener('abort', onExtAbort, { once: true });
  }
  const timer = (ctrl && timeoutMs > 0) ? setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, timeoutMs) : null;
  try {
    const res = await fetch(endpoint(), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ ...body, campId: M.campId }),
      ...(ctrl ? { signal: ctrl.signal } : {})
    });
    if (res.status === 401) {
      if (mount) {
        mount.innerHTML = deniedHtml('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.');
      }
      return { ok: false, error: 'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.', status: 401 };
    }
    const data = await res.json().catch(() => null);
    if (!data) return { ok: false, error: 'Karten-Server nicht erreichbar. Nach dem Deploy erneut öffnen.', status: res.status };
    data.status = res.status;
    return data;
  } catch (e) {
    if (e?.name === 'AbortError') {
      if (extSignal?.aborted) return { ok: false, error: 'Abgebrochen.', aborted: true };
      return { ok: false, error: 'Zeitüberschreitung beim Karten-Server. Bitte erneut versuchen.', timeout: true };
    }
    return { ok: false, error: 'Karten-Server nicht erreichbar.' };
  } finally {
    if (timer !== null) clearTimeout(timer);
    if (extSignal) { try { extSignal.removeEventListener('abort', onExtAbort); } catch (e) {} }
  }
}
let offlineDbPromise = null;
function offlineDb() {
  if (!offlineDbPromise) offlineDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open('scherbensturm-offline-maps', 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('packs')) req.result.createObjectStore('packs'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return offlineDbPromise;
}
function idbGet(key) {
  return offlineDb().then((db) => new Promise((resolve, reject) => {
    const req = db.transaction('packs').objectStore('packs').get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  }));
}
function idbPut(key, value) {
  return offlineDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction('packs', 'readwrite');
    tx.objectStore('packs').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}
function idbDel(key) {
  return offlineDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction('packs', 'readwrite');
    tx.objectStore('packs').delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}
function emptyBags() { return { tokens: [], strokes: [], images: [], shapes: [], texts: [] }; }
function emptyPack(name) {
  return { name: name || 'Karte', rev: 1, settings: { gridOn: true, metersPerCell: 1, cols: 40, rows: 28, bgColor: '#d4d4d8', outerBgColor: '#d4d4d8', gridColor: '#64748b', bgImageId: '', bgW: 0, bgH: 0, fowMode: 'off', fowDimOpacity: 0.62 }, fow: normalizeFowDoc(null), play: emptyBags(), map: emptyBags(), gm: { rev: 1, ...emptyBags() }, images: {}, gallery: [], galleryFolders: [], actors: [], handouts: [], sections: [], resColors: {}, tokenDefaults: {}, charImages: {} };
}
async function offlinePayload(mapId) {
  const indexRec = (await idbGet('index')) || { maps: [], mapFolders: [], activeMapId: '' };
  const id = mapId || indexRec.activeMapId || indexRec.maps[0]?.id || '';
  const pack = id ? await idbGet(id) : null;
  if (pack?.images) Object.entries(pack.images).forEach(([imgId, url]) => { if (url) M.images.set(imgId, url); });
  return { ok: true, role: 'gm', mapId: id, index: { rev: 1, activeMapId: indexRec.activeMapId || id, maps: indexRec.maps || [], mapFolders: indexRec.mapFolders || [], playerMaps: {}, gallery: pack?.gallery || [], galleryFolders: pack?.galleryFolders || [], actors: pack?.actors || [], handouts: pack?.handouts || [], sections: pack?.sections || [], charAccess: pack?.charAccess || {}, charImages: pack?.charImages || {}, resColors: pack?.resColors || {}, tokenDefaults: pack?.tokenDefaults || {} }, scene: pack ? { rev: pack.rev || 1, settings: pack.settings, fow: normalizeFowDoc(pack.fow), play: pack.play, map: pack.map } : null, gm: pack?.gm || blankGm() };
}
async function saveOffline(op) {
  if (!M.mapId) return;
  const pack = (await idbGet(M.mapId)) || emptyPack('Karte');
  if (M.scene) { pack.settings = M.scene.settings || pack.settings; pack.fow = normalizeFowDoc(M.scene.fow); pack.play = M.scene.play || pack.play; pack.map = M.scene.map || pack.map; pack.rev = (M.scene.rev || 0) + 1; M.scene.rev = pack.rev; }
  pack.gm = M.gm || pack.gm;
  if (op?.kind === 'setSections') pack.sections = op.sections || [];
  if (op?.kind === 'setCharAccess' && op.charId) {
    pack.charAccess = pack.charAccess || {};
    const prev = pack.charAccess[op.charId] || {};
    const next = { ...prev };
    if (op.show !== undefined) next.show = Boolean(op.show);
    if (op.link !== undefined) next.link = Boolean(op.link);
    if (op.visMode !== undefined) { next.visMode = op.visMode; next.show = op.visMode !== 'none'; }
    if (Array.isArray(op.visUsers)) next.visUsers = op.visUsers;
    if (op.ctrlMode !== undefined) next.ctrlMode = op.ctrlMode;
    if (Array.isArray(op.ctrlUsers)) next.ctrlUsers = op.ctrlUsers;
    pack.charAccess[op.charId] = next;
  }
  if (op?.kind === 'putActor') {
    pack.actors = pack.actors || [];
    const i = pack.actors.findIndex((a) => a.id === op.id);
    const prev = i >= 0 ? pack.actors[i] : { id: op.id, name: 'Token', imgId: '', bio: '', gmNotes: '', show: false, visMode: 'none', visUsers: [], ctrlMode: 'default', ctrlUsers: [] };
    const next = { ...prev, id: op.id };
    if (op.name !== undefined) next.name = op.name || 'Token';
    if (op.imgId !== undefined) next.imgId = op.imgId || '';
    if (op.bio !== undefined) next.bio = String(op.bio || '');
    if (op.gmNotes !== undefined) next.gmNotes = String(op.gmNotes || '');
    if (op.show !== undefined) next.show = Boolean(op.show);
    if (op.visMode !== undefined) { next.visMode = op.visMode; next.show = op.visMode !== 'none'; }
    if (Array.isArray(op.visUsers)) next.visUsers = op.visUsers;
    if (op.ctrlMode !== undefined) next.ctrlMode = op.ctrlMode;
    if (Array.isArray(op.ctrlUsers)) next.ctrlUsers = op.ctrlUsers;
    if (i >= 0) pack.actors[i] = next; else pack.actors.push(next);
  }
  if (op?.kind === 'delActor') {
    pack.actors = (pack.actors || []).filter((a) => a.id !== op.id);
    const key = 'actor:' + op.id;
    pack.sections = (pack.sections || []).map((s) => ({ ...s, members: (s.members || []).filter((m) => m !== key) }));
  }
  if (op?.kind === 'putHandout') {
    pack.handouts = pack.handouts || [];
    const i = pack.handouts.findIndex((h) => h.id === op.id);
    const prev = i >= 0 ? pack.handouts[i] : { id: op.id, title: 'Handout', imgId: '', bio: '', gmNotes: '', show: false, visMode: 'none', visUsers: [] };
    const next = { ...prev, id: op.id, updatedAtMs: Date.now() };
    if (op.title !== undefined) next.title = op.title || 'Handout';
    if (op.imgId !== undefined) next.imgId = op.imgId || '';
    if (op.bio !== undefined) next.bio = String(op.bio || '');
    if (op.gmNotes !== undefined) next.gmNotes = String(op.gmNotes || '');
    if (op.show !== undefined) next.show = Boolean(op.show);
    if (op.visMode !== undefined) { next.visMode = op.visMode; next.show = op.visMode !== 'none'; }
    if (Array.isArray(op.visUsers)) next.visUsers = op.visUsers;
    if (i >= 0) pack.handouts[i] = next; else pack.handouts.push(next);
  }
  if (op?.kind === 'delHandout') {
    pack.handouts = (pack.handouts || []).filter((h) => h.id !== op.id);
    const key = 'handout:' + op.id;
    pack.sections = (pack.sections || []).map((s) => ({ ...s, members: (s.members || []).filter((m) => m !== key) }));
  }
  if (op?.kind === 'setResColors') pack.resColors = { ...(pack.resColors || {}), lp: op.lp, mlp: op.mlp, ap: op.ap, map: op.map };
  if (op?.kind === 'setTokenDefault') {
    pack.tokenDefaults = pack.tokenDefaults || {};
    if (op.reset) delete pack.tokenDefaults[op.id];
    else pack.tokenDefaults[op.id] = {
      w: op.w,
      h: op.h,
      bars: op.bars,
      barPlace: ['below', 'above', 'over-top', 'over-bottom'].includes(op.barPlace) ? op.barPlace : 'below',
      namePlace: op.namePlace === 'above' ? 'above' : 'below',
      ...(op.unlinked ? { unlinked: true } : {}),
      ...(op.vision ? { vision: normalizeVision(op.vision) } : {})
    };
  }
  if (op?.kind === 'setCharImage') { pack.charImages = pack.charImages || {}; if (op.imgId) pack.charImages[op.charId] = op.imgId; else delete pack.charImages[op.charId]; }
  if (op?.kind === 'galleryRename') {
    pack.gallery = (pack.gallery || M.index?.gallery || []).map((g) => g && g.id === op.imgId ? { ...g, name: op.name || g.name || 'Bild' } : g);
  }
  if (op?.kind === 'galleryDelete') {
    pack.gallery = (pack.gallery || M.index?.gallery || []).filter((g) => g && g.id !== op.imgId);
  }
  if (op?.kind === 'setGalleryLayout') {
    if (Array.isArray(op.galleryFolders)) pack.galleryFolders = op.galleryFolders;
    const valid = new Set((pack.galleryFolders || []).map((f) => f && f.id).filter(Boolean));
    pack.gallery = (pack.gallery || M.index?.gallery || []).map((g) => {
      if (!g) return g;
      const next = { ...g };
      if (op.galleryFolderIds && Object.prototype.hasOwnProperty.call(op.galleryFolderIds, g.id)) {
        const fid = String(op.galleryFolderIds[g.id] || '');
        next.folderId = (fid && valid.has(fid)) ? fid : '';
      }
      if (next.folderId && !valid.has(next.folderId)) next.folderId = '';
      return next;
    });
  }
  pack.images = pack.images || {};
  M.images.forEach((url, imgId) => { pack.images[imgId] = url; });
  if (!['galleryRename', 'galleryDelete', 'setGalleryLayout'].includes(op?.kind)) {
    pack.gallery = M.index?.gallery || pack.gallery || [];
    pack.galleryFolders = M.index?.galleryFolders || pack.galleryFolders || [];
  }
  await idbPut(M.mapId, pack);
}
async function findOfflineImageUrl(imgId, preferredMapId = '') {
  const id = String(imgId || '').trim();
  if (!id) return '';
  const cached = M.images.get(id);
  if (cached) return cached;
  const pref = String(preferredMapId || M.mapId || '').trim();
  if (pref) {
    const prefPack = await idbGet(pref);
    const hit = prefPack?.images?.[id];
    if (typeof hit === 'string' && hit) {
      M.images.set(id, hit);
      return hit;
    }
  }
  const indexRec = await idbGet('index');
  const maps = Array.isArray(indexRec?.maps) ? indexRec.maps : [];
  for (const m of maps) {
    if (!m?.id || m.id === pref) continue;
    const pack = await idbGet(m.id);
    const hit = pack?.images?.[id];
    if (typeof hit === 'string' && hit) {
      M.images.set(id, hit);
      return hit;
    }
  }
  return '';
}
async function offlinePost(body) {
  const kind = body.op?.kind;
  if (body.action === 'load') return offlinePayload(body.mapId || M.mapId);
  if (body.action === 'fowExplored') return { ok: true };
  if (body.action === 'image') {
    const url = await findOfflineImageUrl(body.imgId, body.mapId || M.mapId);
    return url ? { ok: true, imgId: body.imgId, dataUrl: url } : { ok: false, error: 'Bild nicht gefunden.' };
  }
  if (body.action === 'upload') {
    const targetMapId = body.mapId || M.mapId;
    const pack = targetMapId ? ((await idbGet(targetMapId)) || emptyPack('Karte')) : emptyPack('Karte');
    pack.images = pack.images || {};
    pack.images[body.imgId] = body.dataUrl;
    pack.gallery = pack.gallery || [];
    if (!body.skipGallery && !pack.gallery.some((g) => g.id === body.imgId)) {
      const entry = { id: body.imgId, name: body.name || 'Bild', at: Date.now(), folderId: body.folderId || '' };
      pack.gallery.push(entry);
    }
    if (targetMapId) await idbPut(targetMapId, pack);
    M.images.set(body.imgId, body.dataUrl);
    const data = await offlinePayload(M.mapId);
    return { ok: true, imgId: body.imgId, index: data.index };
  }
  if (body.action !== 'mutate') return { ok: false, error: 'Offline nicht verfügbar.' };
  const indexRec = (await idbGet('index')) || { maps: [], mapFolders: [], activeMapId: '' };
  if (kind === 'createMap') {
    const entry = { id: body.op.id, name: body.op.name || 'Karte' };
    if (body.op.folderId) entry.folderId = body.op.folderId;
    if (body.op.thumbId) entry.thumbId = body.op.thumbId;
    if (!indexRec.maps.some((m) => m.id === body.op.id)) indexRec.maps.push(entry);
    if (!indexRec.activeMapId) indexRec.activeMapId = body.op.id;
    await idbPut('index', indexRec);
    await idbPut(body.op.id, emptyPack(body.op.name || 'Karte'));
    return offlinePayload(body.op.id);
  }
  if (kind === 'duplicateMap') {
    const srcIdx = (indexRec.maps || []).findIndex((m) => m && m.id === body.op.mapId);
    if (srcIdx < 0) return { ok: false, error: 'Karte nicht gefunden.' };
    const src = indexRec.maps[srcIdx];
    const nid = body.op.newId || newId('map_');
    const copyName = body.op.name || `${src.name || 'Karte'} (Kopie)`;
    const entry = { id: nid, name: copyName };
    if (src.thumbId) entry.thumbId = src.thumbId;
    if (src.folderId) entry.folderId = src.folderId;
    indexRec.maps.splice(srcIdx + 1, 0, entry);
    const srcPack = (await idbGet(src.id)) || emptyPack(src.name);
    const cloned = JSON.parse(JSON.stringify(srcPack));
    cloned.name = copyName;
    cloned.rev = 1;
    await idbPut(nid, cloned);
    await idbPut('index', indexRec);
    return offlinePayload(M.mapId);
  }
  if (kind === 'setMapLayout') {
    if (Array.isArray(body.op.mapFolders)) indexRec.mapFolders = body.op.mapFolders;
    const valid = new Set((indexRec.mapFolders || []).map((f) => f && f.id).filter(Boolean));
    if (body.op.mapFolderIds && typeof body.op.mapFolderIds === 'object') {
      (indexRec.maps || []).forEach((m) => {
        if (!m || !m.id) return;
        if (Object.prototype.hasOwnProperty.call(body.op.mapFolderIds, m.id)) {
          const fid = String(body.op.mapFolderIds[m.id] || '');
          if (fid && valid.has(fid)) m.folderId = fid;
          else delete m.folderId;
        }
      });
    }
    (indexRec.maps || []).forEach((m) => { if (m && m.folderId && !valid.has(m.folderId)) delete m.folderId; });
    if (Array.isArray(body.op.mapOrder) && body.op.mapOrder.length) {
      const byId = new Map((indexRec.maps || []).map((m) => [m.id, m]));
      const next = [];
      body.op.mapOrder.forEach((id) => { const h = byId.get(id); if (h) { next.push(h); byId.delete(id); } });
      byId.forEach((m) => next.push(m));
      indexRec.maps = next;
    }
    await idbPut('index', indexRec);
    return offlinePayload(M.mapId);
  }
  if (kind === 'renameMap') {
    indexRec.maps.forEach((m) => { if (m.id === body.op.mapId) m.name = body.op.name; });
    await idbPut('index', indexRec);
    return offlinePayload(M.mapId);
  }
  if (kind === 'deleteMap') {
    indexRec.maps = indexRec.maps.filter((m) => m.id !== body.op.mapId);
    if (indexRec.activeMapId === body.op.mapId) indexRec.activeMapId = indexRec.maps[0]?.id || '';
    await idbPut('index', indexRec);
    await idbDel(body.op.mapId);
    return offlinePayload(indexRec.activeMapId);
  }
  if (kind === 'setActive') { indexRec.activeMapId = body.op.mapId; await idbPut('index', indexRec); return offlinePayload(M.mapId); }
  if (kind === 'setMapThumb') {
    const hit = (indexRec.maps || []).find((m) => m && m.id === body.op.mapId);
    if (hit) { if (body.op.imgId) hit.thumbId = body.op.imgId; else delete hit.thumbId; await idbPut('index', indexRec); }
    return offlinePayload(M.mapId);
  }
  await saveOffline(body.op);
  return offlinePayload(M.mapId);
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
    outerBg: hexOk(s.outerBgColor) ? s.outerBgColor : '#d4d4d8',
    grid: hexOk(s.gridColor) ? s.gridColor : '#64748b',
    meters: Number(s.metersPerCell) || 1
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
function isPolyShape(obj, kind) {
  return kind === 'shape' && obj?.kind === 'polygon';
}
function hasPointGeom(obj, kind) {
  return kind === 'stroke' || isPolyShape(obj, kind);
}
function snapToGrid(pt) {
  return { x: Math.round(nnum(pt?.x) / CELL) * CELL, y: Math.round(nnum(pt?.y) / CELL) * CELL };
}
function useGridSnap(shiftKey, altKey) {
  return Boolean(shiftKey && !altKey && M.scene?.settings?.gridOn);
}
function useFreeStraight(shiftKey, altKey) {
  return Boolean(shiftKey && (altKey || !M.scene?.settings?.gridOn));
}
function snapStraightFrom(anchor, world) {
  const ax = nnum(anchor?.x);
  const ay = nnum(anchor?.y);
  const dx = nnum(world?.x) - ax;
  const dy = nnum(world?.y) - ay;
  if (Math.hypot(dx, dy) < 0.5) return { x: ax, y: ay };
  const step = Math.PI / 4;
  const ang = Math.round(Math.atan2(dy, dx) / step) * step;
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const proj = Math.max(0, dx * ux + dy * uy);
  return {
    x: Math.round((ax + ux * proj) * 10) / 10,
    y: Math.round((ay + uy * proj) * 10) / 10
  };
}
function pointBounds(pts) {
  if (!pts || !pts.length) return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  let minX = pts[0][0], maxX = pts[0][0], minY = pts[0][1], maxY = pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  return { minX, maxX, minY, maxY };
}
function snapPos(box, free) {
  if (free) return box;
  return {
    x: Math.round(box.x / CELL) * CELL,
    y: Math.round(box.y / CELL) * CELL,
    w: box.w,
    h: box.h
  };
}
function snapResizeBox(origBox, live, handle, free) {
  if (free || !handle) {
    return {
      x: Math.round(live.x),
      y: Math.round(live.y),
      w: Math.max(16, Math.round(live.w)),
      h: Math.max(16, Math.round(live.h))
    };
  }
  const b = origBox || live;
  const ax = handle.includes('w') ? (b.x + b.w) : b.x;
  const ay = handle.includes('n') ? (b.y + b.h) : b.y;
  if (handle.length === 1) {
    let x = live.x;
    let y = live.y;
    let w = live.w;
    let h = live.h;
    const minW = b.w < CELL ? 16 : CELL;
    const minH = b.h < CELL ? 16 : CELL;
    if (handle === 'e') {
      const right = Math.round((live.x + live.w) / CELL) * CELL;
      w = Math.max(minW, right - ax);
      x = ax;
    } else if (handle === 'w') {
      const left = Math.round(live.x / CELL) * CELL;
      w = Math.max(minW, ax - left);
      x = ax - w;
    } else if (handle === 's') {
      const bottom = Math.round((live.y + live.h) / CELL) * CELL;
      h = Math.max(minH, bottom - ay);
      y = ay;
    } else if (handle === 'n') {
      const top = Math.round(live.y / CELL) * CELL;
      h = Math.max(minH, ay - top);
      y = ay - h;
    }
    return { x: Math.round(x), y: Math.round(y), w: Math.max(16, Math.round(w)), h: Math.max(16, Math.round(h)) };
  }
  const ratio = (b.w > 0 && b.h > 0) ? (b.w / b.h) : 1;
  const mx = handle.includes('w') ? live.x : (live.x + live.w);
  const my = handle.includes('n') ? live.y : (live.y + live.h);
  const snapX = Math.round(mx / CELL) * CELL;
  let wA = handle.includes('w') ? (ax - snapX) : (snapX - ax);
  if (wA < 16) wA = CELL;
  let hA = wA / ratio;
  const yEdgeA = handle.includes('n') ? (ay - hA) : (ay + hA);
  const ySnapA = Math.round(yEdgeA / CELL) * CELL;
  const gridErrA = Math.abs(yEdgeA - ySnapA);
  const distA = Math.hypot(wA - live.w, hA - live.h);

  const snapY = Math.round(my / CELL) * CELL;
  let hB = handle.includes('n') ? (ay - snapY) : (snapY - ay);
  if (hB < 16) hB = CELL;
  let wB = hB * ratio;
  const xEdgeB = handle.includes('w') ? (ax - wB) : (ax + wB);
  const xSnapB = Math.round(xEdgeB / CELL) * CELL;
  const gridErrB = Math.abs(xEdgeB - xSnapB);
  const distB = Math.hypot(wB - live.w, hB - live.h);

  const pickA = Math.abs(distA - distB) <= 6 ? (gridErrA <= gridErrB) : (distA <= distB);
  let finalW = pickA ? wA : wB;
  let finalH = pickA ? hA : hB;
  if (pickA && gridErrA <= 4) {
    const snappedH = handle.includes('n') ? (ay - ySnapA) : (ySnapA - ay);
    if (snappedH >= 16) finalH = snappedH;
  } else if (!pickA && gridErrB <= 4) {
    const snappedW = handle.includes('w') ? (ax - xSnapB) : (xSnapB - ax);
    if (snappedW >= 16) finalW = snappedW;
  }
  const x = handle.includes('w') ? (ax - finalW) : ax;
  const y = handle.includes('n') ? (ay - finalH) : ay;
  return {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.max(16, Math.round(finalW)),
    h: Math.max(16, Math.round(finalH))
  };
}
function boxOf(obj, kind) {
  if (kind === 'token') return tokenBox(obj);
  if (hasPointGeom(obj, kind)) {
    const pts = obj?.points || [];
    if (!pts.length) return { x: 0, y: 0, w: 16, h: 16 };
    const { minX, maxX, minY, maxY } = pointBounds(pts);
    return { x: minX - 8, y: minY - 8, w: Math.max(16, maxX - minX + 16), h: Math.max(16, maxY - minY + 16) };
  }
  return { x: nnum(obj?.x), y: nnum(obj?.y), w: nnum(obj?.w, 64), h: nnum(obj?.h, 64) };
}
function copyPts(pts) {
  return (pts || []).map((p) => [Number(p[0]) || 0, Number(p[1]) || 0]);
}
function syncPolyBounds(obj) {
  if (obj?.kind !== 'polygon') return;
  const b = boxOf(obj, 'shape');
  obj.x = b.x;
  obj.y = b.y;
  obj.w = b.w;
  obj.h = b.h;
}
function shiftStroke(obj, points0, dx, dy) {
  obj.points = (points0 || []).map((p) => [p[0] + dx, p[1] + dy]);
  syncPolyBounds(obj);
}
function fitStroke(obj, points0, box) {
  if (!points0?.length) return;
  let minX = points0[0][0], maxX = points0[0][0], minY = points0[0][1], maxY = points0[0][1];
  points0.forEach((p) => { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
  const fw = Math.max(1, maxX - minX);
  const fh = Math.max(1, maxY - minY);
  const tw = Math.max(1, box.w - 16);
  const th = Math.max(1, box.h - 16);
  obj.points = points0.map((p) => [box.x + 8 + ((p[0] - minX) / fw) * tw, box.y + 8 + ((p[1] - minY) / fh) * th]);
  syncPolyBounds(obj);
}
function paintStrokeEl(obj) {
  const el = mount?.querySelector(`.map-stroke[data-id="${CSS.escape(obj.id)}"]`);
  if (!el) return;
  const b = boxOf(obj, 'stroke');
  const w = Math.max(12, b.w);
  const h = Math.max(12, b.h);
  el.style.left = b.x + 'px';
  el.style.top = b.y + 'px';
  el.style.width = w + 'px';
  el.style.height = h + 'px';
  el.style.transform = `rotate(${nnum(obj.rot)}deg)`;
  const svg = el.querySelector('svg');
  const line = el.querySelector('polyline');
  if (svg) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (line) line.setAttribute('points', (obj.points || []).map((p) => `${Math.round((p[0] - b.x) * 10) / 10},${Math.round((p[1] - b.y) * 10) / 10}`).join(' '));
}
function paintPolyEl(obj) {
  const el = mount?.querySelector(`.map-poly[data-id="${CSS.escape(obj.id)}"]`);
  if (!el) return;
  const b = boxOf(obj, 'shape');
  const w = Math.max(16, b.w);
  const h = Math.max(16, b.h);
  el.style.left = b.x + 'px';
  el.style.top = b.y + 'px';
  el.style.width = w + 'px';
  el.style.height = h + 'px';
  el.style.transform = `rotate(${nnum(obj.rot)}deg)`;
  const svg = el.querySelector('svg');
  if (svg) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const pts = (obj.points || []).map((p) => `${Math.round((p[0] - b.x) * 10) / 10},${Math.round((p[1] - b.y) * 10) / 10}`).join(' ');
  el.querySelectorAll('polygon,polyline').forEach((node) => node.setAttribute('points', pts));
}
function paintPointsEl(obj, kind) {
  if (kind === 'stroke') paintStrokeEl(obj);
  else if (isPolyShape(obj, kind)) paintPolyEl(obj);
}
function pointNearPoly(obj, p) {
  const pts = obj?.points || [];
  if (pts.length < 2) return false;
  const r = (Number(obj.width) || 3) / 2 + 12;
  const segCount = obj.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / len2));
    if (Math.hypot(p.x - (a[0] + dx * t), p.y - (a[1] + dy * t)) <= r) return true;
  }
  if (pts.length >= 3 && (obj.closed || hexOk(obj.fill))) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1];
      const xj = pts[j][0], yj = pts[j][1];
      const hit = ((yi > p.y) !== (yj > p.y)) && (p.x < (xj - xi) * (p.y - yi) / ((yj - yi) || 1e-9) + xi);
      if (hit) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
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
function nextTopZ(layer) {
  const bag = layerDoc(layer);
  if (!bag) return 1;
  const zs = ['tokens', 'shapes', 'images', 'texts', 'strokes'].flatMap((k) => (bag[k] || []).map((o) => toInt(o?.z, 0)));
  return (zs.length ? Math.max(0, ...zs) : 0) + 1;
}
function moveLocal(id, from, to) {
  if (!id || !from || !to || from === to) return false;
  const src = layerDoc(from);
  if (!src) return false;
  const keys = ['tokens', 'strokes', 'images', 'shapes', 'texts'];
  let moved = null;
  let key = '';
  for (const k of keys) {
    const i = (src[k] || []).findIndex((x) => x && x.id === id);
    if (i >= 0) { moved = src[k].splice(i, 1)[0]; key = k; break; }
  }
  if (!moved || !key) return false;
  const dest = localBag(to);
  if (!dest) return false;
  const arr = dest[key] || (dest[key] = []);
  const zs = keys.flatMap((k) => (dest[k] || []).map((o) => toInt(o?.z, 0)));
  moved.z = (zs.length ? Math.max(...zs) : 0) + 1;
  moved.seq = (moved.seq || 0) + 1;
  arr.push(moved);
  if (to !== M.layer) {
    M.sel = (M.sel || []).filter((x) => x !== id);
    if (M.selectedId === id) M.selectedId = M.sel[0] || '';
  }
  return true;
}
function moveLocalBatch(ids, from, to) {
  if (!Array.isArray(ids) || !ids.length || !from || !to || from === to) return [];
  const entries = [...new Set(ids.filter(Boolean))]
    .map((id, idx) => {
      const h = findObj(from, id);
      return h ? { id, idx, z: toInt(h.obj?.z, 0) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (a.z - b.z) || (a.idx - b.idx));
  const movedIds = [];
  entries.forEach((e) => {
    if (moveLocal(e.id, from, to)) movedIds.push(e.id);
  });
  return movedIds;
}
function allLayerHits(layer = M.layer) {
  const bag = layerDoc(layer);
  if (!bag) return [];
  const out = [];
  [['tokens', 'token'], ['shapes', 'shape'], ['texts', 'text'], ['images', 'image'], ['strokes', 'stroke']].forEach(([key, kind]) => {
    (bag[key] || []).forEach((obj) => { if (obj && obj.id) out.push({ id: obj.id, kind, key, obj, layer }); });
  });
  return out;
}
function expandGroupIds(ids, layer = M.layer) {
  const list = [...new Set((ids || []).filter(Boolean))];
  if (!list.length) return [];
  const hits = allLayerHits(layer);
  const byId = new Map(hits.map((h) => [h.id, h]));
  const groups = new Set();
  list.forEach((id) => {
    const g = byId.get(id)?.obj?.groupId;
    if (g) groups.add(g);
  });
  if (!groups.size) return list.filter((id) => byId.has(id));
  const out = new Set(list.filter((id) => byId.has(id)));
  hits.forEach((h) => { if (h.obj.groupId && groups.has(h.obj.groupId)) out.add(h.id); });
  return [...out];
}
function applyGroupLocal(layer, ids, groupId) {
  const set = new Set((ids || []).filter(Boolean));
  if (!set.size) return;
  allLayerHits(layer).forEach((h) => {
    if (!set.has(h.id)) return;
    if (groupId) h.obj.groupId = groupId;
    else delete h.obj.groupId;
    h.obj.seq = (h.obj.seq || 0) + 1;
  });
}
async function commitSequential(ops) {
  const list = Array.isArray(ops) ? ops.filter(Boolean) : [];
  if (!list.length) return null;
  if (list.length === 1) return commit(list[0]);
  batchCommitDepth += 1;
  holdLoads += 1;
  let decremented = false;
  let last = null;
  try {
    for (let i = 0; i < list.length; i++) {
      if (i === list.length - 1 && !decremented) {
        batchCommitDepth = Math.max(0, batchCommitDepth - 1);
        decremented = true;
      }
      last = await commit(list[i]);
    }
  } finally {
    if (!decremented) batchCommitDepth = Math.max(0, batchCommitDepth - 1);
    holdLoads = Math.max(0, holdLoads - 1);
    if (!pendingCommits && !holdLoads && loadAgain && !gesture && !styleDraft) {
      loadAgain = false;
      reload({ quiet: true });
    }
  }
  return last;
}
function selected() {
  if (!M.selectedId) return null;
  return findObj(M.layer, M.selectedId) || findObj('play', M.selectedId) || findObj('map', M.selectedId) || (canControl() ? findObj('gm', M.selectedId) : null);
}
function canDelete(obj) {
  if (!obj || M.playerView) return false;
  if (canControl()) return true;
  if ('charId' in obj || 'actorId' in obj) return canControlToken(obj);
  return low(obj.owner) === low(CLOUD.currentUser);
}
function charRow(id) {
  return (CLOUD.list || []).find((c) => c && c.id === id) || null;
}
function tokenBarsList(t) {
  return Array.isArray(t?.bars) ? t.bars : ['lp', 'mlp'];
}
function extraBars(id) {
  const own = isOpenSheetMatching(id) && S.secondary;
  const ch = charRow(id);
  const sheet = own ? S : getCachedForeignSheet(id);
  if (!own && Array.isArray(ch?.extraBars) && ch.extraBars.length) {
    return ch.extraBars.map((x) => ({
      id: String(x.id || ''),
      name: String(x.name || x.id || ''),
      current: toInt(x.current, 0),
      max: toInt(x.max, 0),
      color: x.color || ''
    })).filter((x) => x.id);
  }
  const out = [];
  const custom = sheet?.customRes;
  if (custom && String(custom.name || '').trim()) {
    let rawMax = toInt(custom.max, 0);
    try { if (sheet?.attributes) rawMax = getCresMax(null, sheet); } catch (e) {}
    out.push({ id: 'cres', name: custom.name, current: custom.current, max: rawMax, color: custom.color });
  }
  (sheet?.extraSecList || []).forEach((x) => {
    if (!x || !x.id) return;
    let rawMax = toInt(x.max, 0);
    try { if (sheet?.attributes) rawMax = getExtraSecMax(x, null, sheet); } catch (e) {}
    out.push({ id: x.id, name: x.name, current: x.current, max: rawMax, color: x.color });
  });
  return out;
}
function barInfo(charId, key) {
  const ch = charRow(charId);
  const own = isOpenSheetMatching(charId) && S.secondary;
  const sheet = own ? S : getCachedForeignSheet(charId);
  if (CORE[key]) {
    const curKey = key + 'Current';
    const maxKey = key + 'Max';
    const live = getLiveCharPatch(charId);
    const rowCur = ch && ch[curKey] !== undefined && ch[curKey] !== null ? toInt(ch[curKey], 0) : null;
    const liveCur = !own && rowCur === null && live?.secondary && live.secondary[curKey] !== undefined && live.secondary[curKey] !== null ? toInt(live.secondary[curKey], 0) : null;
    const current = own ? toInt(S.secondary[curKey], rowCur ?? 0) : (rowCur !== null ? rowCur : (liveCur ?? 0));
    let rawMax = toInt(ch?.[maxKey], 0);
    if ((own || rawMax <= 0) && sheet?.attributes) {
      try {
        if (key === 'lp') rawMax = getLpMax(null, sheet);
        else if (key === 'mlp') rawMax = getMlpMax(null, sheet);
        else if (key === 'ap') rawMax = getApMax(null, sheet);
        else if (key === 'map') rawMax = getMapMax(null, sheet);
      } catch (e) {}
    }
    const max = Math.max(rawMax, 1);
    const over = rawMax > 0 && current > rawMax;
    return { label: CORE[key].label, color: CORE[key].color, current, max, rawMax, over };
  }
  const ex = extraBars(charId).find((x) => x && x.id === key);
  if (!ex) return null;
  const current = toInt(ex.current, 0);
  const rawMax = toInt(ex.max, 0);
  const max = Math.max(rawMax, 1);
  const over = rawMax > 0 && current > rawMax;
  return { label: String(ex.name || key), color: hexOk(ex.color) ? ex.color : '#34d399', current, max, rawMax, over };
}
function barsHtml(charId, keys) {
  const list = Array.isArray(keys) ? keys : ['lp', 'mlp'];
  if (!list.length) return '';
  return list.map((k) => {
    const b = barInfo(charId, k);
    if (!b) return '';
    const pct = Math.max(0, Math.min(100, Math.round(b.current / b.max * 100)));
    return `<i class="${b.over ? 'over' : ''}" style="--w:${pct}%;--c:${b.color}"></i>`;
  }).join('');
}
function snapshotCharResources(charId) {
  const values = {};
  const maxValues = {};
  if (!charId) return { values, maxValues };
  const keys = ['lp', 'mlp', 'ap', 'map', ...extraBars(charId).map((x) => x.id)];
  keys.forEach((k) => {
    const b = barInfo(charId, k);
    if (!b) return;
    values[k] = toInt(b.current, 0);
    maxValues[k] = toInt(b.rawMax, 0);
  });
  return { values, maxValues };
}
function tokenBarInfo(t, key) {
  if (!t) return null;
  if (t.charId && !t.unlinked) return barInfo(t.charId, key);
  const base = t.charId ? barInfo(t.charId, key) : null;
  const hasLocalVal = t.values && Object.prototype.hasOwnProperty.call(t.values, key);
  const hasLocalMax = t.maxValues && Object.prototype.hasOwnProperty.call(t.maxValues, key);
  if (!t.charId) {
    const cur = toInt(t.values?.[key], 0);
    const rawMax = hasLocalMax ? toInt(t.maxValues?.[key], 0) : Math.max(cur, 1);
    const max = Math.max(rawMax, 1);
    const color = CORE[key]?.color || M.index?.resColors?.[key] || '#38bdf8';
    return { label: CORE[key]?.label || key, color, current: cur, max, rawMax, over: rawMax > 0 && cur > rawMax };
  }
  const current = hasLocalVal ? toInt(t.values[key], 0) : toInt(base?.current, 0);
  const rawMax = hasLocalMax ? toInt(t.maxValues[key], 0) : toInt(base?.rawMax, 0);
  const max = Math.max(rawMax, 1);
  const over = rawMax > 0 && current > rawMax;
  const color = base?.color || CORE[key]?.color || M.index?.resColors?.[key] || '#38bdf8';
  const label = base?.label || CORE[key]?.label || key;
  return { label, color, current, max, rawMax, over };
}
function tokenBarsHtml(t, keys) {
  const list = Array.isArray(keys) ? keys : ['lp', 'mlp'];
  if (!list.length) return '';
  if (!t?.charId && !t?.values) return '';
  return list.map((k) => {
    const b = tokenBarInfo(t, k);
    if (!b) return '';
    const pct = Math.max(0, Math.min(100, Math.round(b.current / b.max * 100)));
    return `<i class="${b.over ? 'over' : ''}" style="--w:${pct}%;--c:${b.color}"></i>`;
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
function getTokenPerm(kind, id) {
  if (kind === 'actor') {
    const a = (M.index?.actors || []).find((x) => x && x.id === id);
    const visMode = ['all', 'none', 'users'].includes(a?.visMode) ? a.visMode : (a?.show ? 'all' : 'none');
    const visUsers = visMode === 'users' && Array.isArray(a?.visUsers) ? a.visUsers.map((u) => low(u)).filter(Boolean) : [];
    const ctrlMode = ['default', 'none', 'all', 'users'].includes(a?.ctrlMode) ? a.ctrlMode : 'default';
    const ctrlUsers = ctrlMode === 'users' && Array.isArray(a?.ctrlUsers) ? a.ctrlUsers.map((u) => low(u)).filter(Boolean) : [];
    return { visMode, visUsers, ctrlMode, ctrlUsers };
  }
  const enemy = isEnemySheet(id);
  const raw = M.index?.charAccess?.[id];
  const defVis = enemy ? 'none' : 'all';
  const visMode = ['all', 'none', 'users'].includes(raw?.visMode)
    ? raw.visMode
    : (raw?.show === true ? 'all' : (raw?.show === false ? 'none' : defVis));
  const visUsers = visMode === 'users' && Array.isArray(raw?.visUsers) ? raw.visUsers.map((u) => low(u)).filter(Boolean) : [];
  const ctrlMode = ['default', 'none', 'all', 'users'].includes(raw?.ctrlMode) ? raw.ctrlMode : 'default';
  const ctrlUsers = ctrlMode === 'users' && Array.isArray(raw?.ctrlUsers) ? raw.ctrlUsers.map((u) => low(u)).filter(Boolean) : [];
  return { visMode, visUsers, ctrlMode, ctrlUsers };
}
function isCharVisibleInSections(id) {
  if (canControl()) return true;
  const enemy = isEnemySheet(id);
  const cp = M.index?.charPerms?.[id];
  if (cp && cp.visible !== undefined) return Boolean(cp.visible);
  // Offline / GM-index fallback
  if (M.index?.charAccess?.[id]) {
    const p = getTokenPerm('char', id);
    const me = effectiveActorLow();
    if (p.visMode === 'all') return true;
    if (p.visMode === 'users') return Boolean(me && p.visUsers.includes(me));
    return false;
  }
  // Legacy fallback: Gegner standardmäßig NICHT automatisch für Spieler in Abschnitten sichtbar!
  if (enemy) {
    return !isTablePlayerView() && Boolean((M.index?.access || []).some((a) => a && a.id === id));
  }
  return true;
}
function canUserControlChar(charId) {
  if (M.playerView) return false;
  if (canControl()) return true;
  const me = low(CLOUD.currentUser);
  if (!me || !charId) return false;
  const cp = M.index?.charPerms?.[charId];
  if (cp && cp.control !== undefined) return Boolean(cp.control);
  if (M.index?.charAccess?.[charId]) {
    const p = getTokenPerm('char', charId);
    if (p.ctrlMode === 'all') return true;
    if (p.ctrlMode === 'none') return false;
    if (p.ctrlMode === 'users') return p.ctrlUsers.includes(me);
  }
  return low(getCharOwner(charId)) === me;
}
function canUserControlActor(actorId) {
  if (M.playerView) return false;
  if (canControl()) return true;
  const me = low(CLOUD.currentUser);
  if (!me || !actorId) return false;
  if (M.index?.actorControl?.[actorId]) return true;
  const a = (M.index?.actors || []).find((x) => x && x.id === actorId);
  if (a?.canControl) return true;
  if (a) {
    const p = getTokenPerm('actor', actorId);
    if (p.ctrlMode === 'all') return true;
    if (p.ctrlMode === 'users') return p.ctrlUsers.includes(me);
    if (p.ctrlMode === 'none') return false;
  }
  return false;
}
function canControlToken(tok) {
  if (!tok || M.playerView) return false;
  if (canControl()) return true;
  const me = low(CLOUD.currentUser);
  if (!me) return false;
  if (tok.actorId) return canUserControlActor(tok.actorId);
  if (tok.charId) return canUserControlChar(tok.charId);
  return low(tok.owner) === me;
}
function campChars() {
  const cid = M.campId;
  return (CLOUD.list || []).filter((ch) => {
    if (!ch?.id) return false;
    const enemy = isEnemySheet(ch.id);
    const inCamp = enemy
      ? Boolean(getEnemyMeta(ch.id)?.campaignIds?.includes(cid))
      : getCharCampaignId(ch.id) === cid;
    if (!inCamp) return false;
    if (!enemy && !isCharLobbyVisible(ch.id)) return false;
    if (canControl()) return true;
    return isCharVisibleInSections(ch.id);
  });
}
const IMG_RETRY_COOLDOWN_MS = 30000;
const IMG_BATCH_CHUNK = 8;
const imgInFlight = new Set();
const imgFailedAt = new Map();
let batchImagesSupported = true;

function collectPriorityImgIds() {
  const ids = new Set();
  const take = (bag) => {
    (bag?.images || []).forEach((im) => { if (im?.imgId) ids.add(im.imgId); });
    (bag?.tokens || []).forEach((t) => {
      if (t?.imgId) ids.add(t.imgId);
      const charImg = t?.charId && M.index?.charImages?.[t.charId];
      if (charImg) ids.add(charImg);
    });
  };
  if (M.scene) {
    if (M.scene.settings?.bgImageId) ids.add(M.scene.settings.bgImageId);
    take(M.scene.play);
    take(M.scene.map);
  }
  if (canControl()) take(M.gm);
  return [...ids];
}
function collectSecondaryImgIds() {
  const ids = new Set();
  (M.index?.actors || []).forEach((a) => { if (a?.imgId) ids.add(a.imgId); });
  (M.index?.handouts || []).forEach((h) => { if (h?.imgId) ids.add(h.imgId); });
  (M.index?.maps || []).forEach((m) => { if (m?.thumbId) ids.add(m.thumbId); });
  Object.values(M.index?.charImages || {}).forEach((id) => { if (id) ids.add(id); });
  (M.index?.gallery || []).forEach((g) => { if (g?.id) ids.add(g.id); });
  return [...ids];
}
function collectImgIds() {
  return [...new Set([...collectPriorityImgIds(), ...collectSecondaryImgIds()])];
}
function filterNeededImgIds(list) {
  const now = Date.now();
  return [...new Set(list)].filter((id) => {
    if (!id || M.images.has(id) || imgInFlight.has(id)) return false;
    const failedAt = imgFailedAt.get(id);
    if (failedAt && now - failedAt < IMG_RETRY_COOLDOWN_MS) return false;
    return true;
  });
}
async function fetchSingleImagesLimited(ids, concurrency = 4) {
  let loadedCount = 0;
  let cursor = 0;
  const worker = async () => {
    while (cursor < ids.length) {
      const imgId = ids[cursor++];
      const data = await post({ action: 'image', mapId: M.mapId, imgId });
      if (data?.ok && data.dataUrl) {
        M.images.set(imgId, data.dataUrl);
        imgFailedAt.delete(imgId);
        loadedCount += 1;
      } else {
        imgFailedAt.set(imgId, Date.now());
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, ids.length) }, worker));
  return loadedCount;
}
async function fetchImageBatch(ids) {
  if (!ids.length) return 0;
  ids.forEach((id) => imgInFlight.add(id));
  try {
    if (M.offline || !batchImagesSupported) {
      return await fetchSingleImagesLimited(ids, 4);
    }
    let loadedCount = 0;
    const queue = [...ids];
    const now = Date.now();
    let safety = 0;
    while (queue.length && safety < 24) {
      safety += 1;
      const chunk = queue.splice(0, IMG_BATCH_CHUNK);
      const data = await post({ action: 'images', mapId: M.mapId, imgIds: chunk });
      if (!data?.ok) {
        if (data?.status === 400 && /ungültige anfrage/i.test(String(data?.error || ''))) {
          batchImagesSupported = false;
          loadedCount += await fetchSingleImagesLimited([...chunk, ...queue], 4);
          return loadedCount;
        }
        chunk.forEach((id) => imgFailedAt.set(id, now));
        continue;
      }
      const imgs = data.images && typeof data.images === 'object' ? data.images : {};
      for (const [imgId, rec] of Object.entries(imgs)) {
        if (rec && typeof rec.dataUrl === 'string') {
          M.images.set(imgId, rec.dataUrl);
          imgFailedAt.delete(imgId);
          loadedCount += 1;
        }
      }
      (Array.isArray(data.missing) ? data.missing : []).forEach((id) => {
        if (id && !M.images.has(id)) imgFailedAt.set(id, now);
      });
      const rem = Array.isArray(data.remaining) ? data.remaining.filter((id) => id && !M.images.has(id)) : [];
      if (rem.length) queue.unshift(...rem);
    }
    return loadedCount;
  } finally {
    ids.forEach((id) => imgInFlight.delete(id));
  }
}
async function ensureImages() {
  const mapAtStart = M.mapId;
  const tier1 = filterNeededImgIds(collectPriorityImgIds());
  if (tier1.length) {
    let tier1Loaded = 0;
    for (let i = 0; i < tier1.length; i += IMG_BATCH_CHUNK) {
      if (M.mapId !== mapAtStart) return;
      tier1Loaded += await fetchImageBatch(tier1.slice(i, i + IMG_BATCH_CHUNK));
    }
    if (tier1Loaded > 0 && M.scene && M.mapId === mapAtStart) {
      fillWorld();
      fillSide();
      fillPresence();
    }
  }
  if (M.mapId !== mapAtStart) return;
  const tier2 = filterNeededImgIds(collectSecondaryImgIds());
  if (tier2.length) {
    for (let i = 0; i < tier2.length; i += IMG_BATCH_CHUNK) {
      if (M.mapId !== mapAtStart) return;
      const added = await fetchImageBatch(tier2.slice(i, i + IMG_BATCH_CHUNK));
      if (added > 0 && M.mapId === mapAtStart) {
        fillDeck();
        if (M.scene) {
          fillSide();
          fillGalDlg();
          fillHandoutDlg();
        }
      }
    }
  }
}

function fowModeNow() {
  const m = M.scene?.settings?.fowMode;
  return m === 'static' ? 'static' : (m === 'dynamic' ? 'dynamic' : 'off');
}
function fowDimOpacityNow() {
  const v = Number(M.scene?.settings?.fowDimOpacity);
  return Number.isFinite(v) ? clamp(v, 0.1, 0.95) : 0.62;
}
function ensureSceneFow() {
  if (!M.scene) return normalizeFowDoc(null);
  if (!M.scene.fow || typeof M.scene.fow !== 'object') M.scene.fow = normalizeFowDoc(null);
  else {
    M.scene.fow.baseCovered = M.scene.fow.baseCovered !== false;
    M.scene.fow.resetSeq = Math.max(0, toInt(M.scene.fow.resetSeq, 0));
    if (!Array.isArray(M.scene.fow.ops)) M.scene.fow.ops = [];
    if (!Array.isArray(M.scene.fow.walls)) M.scene.fow.walls = [];
  }
  return M.scene.fow;
}
function fowLocalKey(mapId) {
  return `mapFowExp:${M.campId || 'offline'}:${mapId || ''}:${low(CLOUD.currentUser || 'anon')}`;
}
function adoptFowExplored(mapId, resetSeq, serverDoc) {
  if (!mapId) {
    M.fowExplored = { mapId: '', resetSeq: 0, stamps: [] };
    M.fowLastStampByTok.clear();
    return;
  }
  const sameMap = M.fowExplored.mapId === mapId;
  const sameSeq = M.fowExplored.resetSeq === resetSeq;
  if (!sameMap || !sameSeq) {
    M.fowLastStampByTok.clear();
  }
  let baseStamps = (!M.playerView && sameMap && sameSeq && Array.isArray(M.fowExplored.stamps)) ? M.fowExplored.stamps : [];
  if (!M.playerView && (!sameMap || !sameSeq || !baseStamps.length)) {
    try {
      const raw = localStorage.getItem(fowLocalKey(mapId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && toInt(parsed.resetSeq, -1) === resetSeq && Array.isArray(parsed.stamps)) {
          baseStamps = parsed.stamps;
        }
      }
    } catch (err) {}
  }
  const srvStamps = (serverDoc && toInt(serverDoc.resetSeq, -1) === resetSeq && Array.isArray(serverDoc.stamps))
    ? serverDoc.stamps
    : (M.playerView && sameMap && sameSeq && Array.isArray(M.fowExplored.stamps) ? M.fowExplored.stamps : []);
  const merged = [...srvStamps, ...baseStamps];
  const seen = new Set();
  const dedup = [];
  for (let i = 0; i < merged.length; i++) {
    const st = merged[i];
    if (!st || !Array.isArray(st.poly) || st.poly.length < 3) continue;
    const key = `${toInt(st.at, 0)}:${st.poly.length}:${st.poly[0]?.[0]},${st.poly[0]?.[1]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    dedup.push({ at: toInt(st.at, 0), poly: st.poly });
  }
  dedup.sort((a, b) => a.at - b.at);
  M.fowExplored = { mapId, resetSeq, stamps: dedup.slice(-160) };
}
function saveFowExploredDebounced() {
  if (M.playerView || !M.mapId || fowModeNow() !== 'dynamic') return;
  const payload = { resetSeq: M.fowExplored.resetSeq, stamps: M.fowExplored.stamps.slice(-200) };
  safeStorageSet(fowLocalKey(M.mapId), JSON.stringify(payload));
  if (M.offline) return;
  clearTimeout(fowExploredTimer);
  fowExploredTimer = setTimeout(() => {
    fowExploredTimer = 0;
    if (M.playerView || !M.mapId || fowModeNow() !== 'dynamic') return;
    post({
      action: 'fowExplored',
      mapId: M.mapId,
      resetSeq: M.fowExplored.resetSeq,
      stamps: M.fowExplored.stamps.slice(-200)
    }).catch(() => {});
  }, 900);
}
function emitFowStampLive(stamp) {
  if (M.playerView || M.offline || !M.campId || !M.mapId || !stamp || !Array.isArray(stamp.poly) || stamp.poly.length < 3) return;
  const op = { kind: 'fowStamp', resetSeq: M.fowExplored.resetSeq, stamp, actor: myActorKey() };
  broadcast(op, { ephemeral: true });
}

function adopt(data) {
  if (!data) return;
  if (data.role) M.role = data.role;
  if (M.playerView && !isRealController()) {
    M.playerView = false;
    M.playerViewTarget = '__all__';
  }
  if (data.index) M.index = data.index;
  const prevMapId = M.mapId;
  if (data.mapId) M.mapId = data.mapId;
  if (!canControl()) {
    M.layer = 'play';
    if (M.tool === 'fow') M.tool = 'select';
  }
  M.scene = data.scene || null;
  if (M.scene) M.scene.fow = normalizeFowDoc(M.scene.fow);
  M.gm = canControl() ? (data.gm || blankGm()) : null;
  if (M.scene && !M.mapId) M.mapId = data.mapId || M.index?.activeMapId || '';
  if (M.layer === 'walls' && (!canControl() || fowModeNow() !== 'dynamic')) M.layer = 'play';
  if (prevMapId && M.mapId && prevMapId !== M.mapId) {
    M.rulers.clear();
    M.stickyMeasure = null;
    M.fowPoly = null;
    M.selectedWallId = '';
    M.wallClearArm = false;
    remoteStrokes.clear();
    remoteMoveTargets.clear();
    remoteRulerTargets.clear();
    renderRemoteStrokes();
  }
  if (M.scene && M.mapId) {
    adoptFowExplored(M.mapId, M.scene.fow?.resetSeq || 0, data.fowExplored || null);
  }
  loadedMapId = M.scene ? (M.mapId || '') : '';
  if (data.index?.playerColors && !M.playerColorDirty) {
    const srv = data.index.playerColors[myActorKey()];
    if (hexOk(srv)) {
      const clean = String(srv).toLowerCase();
      M.playerColor = clean;
      writeLocalPlayerColor(clean, M.campId);
      const railSw = mount?.querySelector('#mapStdColorBtn .map-rail-swatch');
      if (railSw && !M.colorPickerOpen) railSw.style.background = clean;
      const accInp = $('mapAccent');
      if (accInp && document.activeElement !== accInp) accInp.value = clean;
    }
  }
  stripGone(M.scene);
  stripGone(M.gm);
  if (M.mapId && prevMapId !== M.mapId) syncMapRtcRoom();
  fillPresence();
}
function shellKey() {
  const maps = (M.index?.maps || []).map((m) => m.id).join(',');
  return [M.campId, M.role, M.playerView ? ('pv:' + M.playerViewTarget) : '', M.mapId, M.index?.activeMapId || '', maps, M.scene ? 1 : 0].join('|');
}

function deniedHtml(text) {
  return `<div class="map-empty"><p>${esc(text)}</p><a class="btn btn-pri" href="?lobby=1">Zur Lobby</a></div>`;
}
function mapErrorHtml(text) {
  return `<div class="map-empty"><h2>Karte konnte nicht geladen werden</h2><p class="map-note">${esc(text || 'Bitte prüfe deine Verbindung oder versuche es erneut.')}</p><div class="map-list"><button type="button" class="btn btn-pri" data-map="boot-retry" data-action="reload-page">Erneut versuchen</button><a class="btn" href="?lobby=1">Zur Lobby</a></div></div>`;
}
function pickerHtml(camps) {
  const buttons = camps.map((c) => `<a class="btn" href="?karte=1&amp;camp=${esc(c.id)}">${esc(c.name || 'Kampagne')}</a>`).join('');
  return `<div class="map-empty"><h2>Kampagne wählen</h2><p class="map-note">Jede Kampagne hat ein eigenes Karten-Set. Spieler sehen nur die aktive Szene.</p><div class="map-list">${buttons || '<p>Keine Kampagne frei.</p>'}</div><a class="btn" href="?lobby=1">Zur Lobby</a></div>`;
}

function icon(name) {
  const p = {
    nav: '<path d="M12 3v18M3 12h18" fill="none" stroke="currentColor" stroke-width="2"/><path d="m12 3-2.4 2.4M12 3l2.4 2.4M12 21l-2.4-2.4M12 21l2.4-2.4M3 12l2.4-2.4M3 12l2.4 2.4M21 12l-2.4-2.4M21 12l-2.4 2.4" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    select: '<path d="M5 3.2 12.8 20.2l2.1-6.2 6.2-2.1L5 3.2z"/>',
    paint: '<path d="M14.2 3.8 20.2 9.8 11 19H6v-5L14.2 3.8z"/><path d="M4.4 20.2c.9 0 1.7-.8 1.7-1.7S5.3 16.8 4.4 16.8 2.7 17.6 2.7 18.5s.8 1.7 1.7 1.7z"/>',
    measure: '<path d="M3.6 16.6 16.4 3.8l3.8 3.8L7.4 20.4H3.6V16.6z"/>',
    ping: '<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8" opacity=".8"/><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.5 2.5" opacity=".6"/>',
    shape: '<rect x="4" y="4" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"/>',
    erase: '<path d="M4 16l8-8 6 6-8 8H4z" fill="currentColor"/>',
    text: '<path d="M5 5h14M12 5v14M8 19h8" fill="none" stroke="currentColor" stroke-width="2"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8.5" cy="10" r="1.6" fill="currentColor"/><path d="M4 16.5 9 12l3 2.5 3-2 5 4" fill="none" stroke="currentColor" stroke-width="2"/>',
    fow: '<path d="M6.5 18.5h11a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.7 8.4a3.8 3.8 0 0 0-1.2 10.1z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>'
  };
  return `<svg class="map-ico" viewBox="0 0 24 24" aria-hidden="true">${p[name] || ''}</svg>`;
}
function toolBtn(id, label, tip) {
  const on = M.tool === id || (id === 'shape' && M.tool === 'paint');
  return `<button type="button" class="btn map-tool ${on ? 'on' : ''}" data-map="tool" data-tool="${id}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${esc(label)}" data-tip="${esc(tip)}">${icon(id)}<span>${label}</span></button>`;
}
function stripGone(doc) {
  if (!doc || !gone.size) return;
  if (doc.play || doc.map) { stripGone(doc.play); stripGone(doc.map); return; }
  ['tokens', 'strokes', 'images', 'shapes', 'texts'].forEach((key) => {
    if (Array.isArray(doc[key])) doc[key] = doc[key].filter((x) => x && !gone.has(x.id));
  });
}
function forgetGone(id) { if (id) gone.delete(id); }
function deckShell() {
  return canControl() ? `<div id="mapDeck" class="map-deck ${M.deckOpen ? 'open' : ''}"></div>` : '';
}
function currentDrawRailIcon() {
  if (M.tool === 'erase') return 'eraser';
  if (M.tool === 'paint') return 'freehand';
  if (M.tool === 'shape') {
    if (M.shapeKind === 'polygon') return 'polyline';
    if (M.shapeKind === 'circle') return 'ellipse';
    return 'rect';
  }
  if (M.lastDrawTool === 'erase') return 'eraser';
  if (M.lastDrawTool === 'shape') {
    if (M.shapeKind === 'polygon') return 'polyline';
    if (M.shapeKind === 'circle') return 'ellipse';
    return 'rect';
  }
  return 'freehand';
}
function isDrawToolActive() {
  return ['paint', 'shape', 'erase'].includes(M.tool);
}
function headerHtml() {
  const camps = accessibleCamps();
  const campOpts = camps.map((c) => `<option value="${esc(c.id)}" ${c.id === M.campId ? 'selected' : ''}>${esc(c.name || 'Kampagne')}</option>`).join('');
  const maps = M.index?.maps || [];
  const name = maps.find((m) => m.id === M.mapId)?.name || (maps[0]?.name || 'Karte');
  const zoom = Math.round(clamp(M.cam.s || 1, 0.2, 3) * 100);
  const deckBtn = canControl()
    ? `<button type="button" class="btn map-deck-btn ${M.deckOpen ? 'on' : ''}" data-map="deck-toggle" aria-expanded="${M.deckOpen ? 'true' : 'false'}" title="Karten, Ordner & Spieler-Zuweisung verwalten">${stIcon('layers', 'w-3.5 h-3.5')}<span class="map-deck-btn-full">Kartenverwaltung</span><span class="map-deck-btn-short">Karten</span></button>`
    : '';
  const zoomBtn = M.scene ? `<button type="button" class="btn map-top-zoom" data-map="fit" title="Ansicht einpassen (Klick)"><span id="mapZoomLbl">${zoom}%</span></button>` : '';
  if (!canControl()) {
    return `<div class="map-top-left">
      <a class="btn map-top-back" href="?lobby=1">${stIcon('chevronLeft', 'w-3.5 h-3.5')}<span>Lobby</span></a>
      <span class="map-top-sep" aria-hidden="true"></span>
      <span class="map-top-badge">${esc(camps.find((c) => c.id === M.campId)?.name || 'Kampagne')}</span>
      <strong class="map-now">${esc(name)}</strong>
    </div>
    <div class="map-top-right">${zoomBtn}</div>`;
  }
  if (M.offline) {
    return `<div class="map-top-left">
      <a class="btn map-top-back" href="?lobby=1">${stIcon('chevronLeft', 'w-3.5 h-3.5')}<span>Lobby</span></a>
      <span class="map-top-sep" aria-hidden="true"></span>
      <span class="map-top-badge">Karten-Editor</span>
      <strong class="map-now">${esc(name)}</strong>
    </div>
    <div class="map-top-right">
      ${zoomBtn}
      <button type="button" class="btn" data-map="export-map" title="Karte exportieren">${stIcon('download', 'w-3.5 h-3.5')}<span class="map-deck-btn-full">Export</span></button>
      <button type="button" class="btn" data-map="import-map" title="Karte importieren">${stIcon('upload', 'w-3.5 h-3.5')}<span class="map-deck-btn-full">Import</span></button>
      ${deckBtn}
    </div>`;
  }
  const roleBadge = CLOUD.isAdmin
    ? `<span class="map-role-badge is-admin" title="Admin-Modus aktiv – voller Zugriff auf alle Karten, GM-Ebene, Fog of War und SL-Notizen">${stIcon('crown', 'w-3 h-3')}<span>Admin</span></span>`
    : `<span class="map-role-badge is-gm" title="Spielleiter-Modus – Zugriff auf GM-Ebene, Fog of War, Galerie und SL-Notizen">${stIcon('shield', 'w-3 h-3')}<span>SL</span></span>`;
  return `<div class="map-top-left">
    <a class="btn map-top-back" href="?lobby=1">${stIcon('chevronLeft', 'w-3.5 h-3.5')}<span>Lobby</span></a>
    <span class="map-top-sep" aria-hidden="true"></span>
    <select id="mapCamp" class="inp" aria-label="Kampagne">${campOpts}</select>
    ${roleBadge}
    <strong class="map-now">${esc(name)}</strong>
  </div>
  <div class="map-top-right">${zoomBtn}${deckBtn}</div>`;
}
function layersHtml() {
  if (!canControl()) return '';
  const layerTips = {
    play: 'Tokens-Ebene (Für Spieler sichtbar)',
    gm: 'GM-Ebene (Nur für Spielleitung & Admin sichtbar)',
    map: 'Karten-Ebene (Hintergrund & Deko, nur SL bearbeitbar)',
    walls: 'Wände-Ebene (Sichtlinien für dynamischen Fog of War – nur SL)'
  };
  const lBtn = (id, label, icoName) => `<button type="button" class="map-layer-btn ${M.layer === id ? 'on' : ''}" data-map="layer" data-layer="${id}" aria-pressed="${M.layer === id ? 'true' : 'false'}" title="${esc(layerTips[id] || ('Ebene: ' + label))}">${stIcon(icoName, 'w-4 h-4')}<span>${label}</span></button>`;
  const wallsBtn = fowModeNow() === 'dynamic' ? lBtn('walls', 'Wände', 'walls') : '';
  return `<div class="map-layers" role="group" aria-label="Ebenen"><span class="map-rail-lbl">LAYERS</span>${lBtn('play', 'Tokens', 'users')}${lBtn('gm', 'GM', 'crown')}${lBtn('map', 'Map', 'map')}${wallsBtn}</div>`;
}
function syncLayersBar() {
  if (M.layer === 'walls' && (!canControl() || fowModeNow() !== 'dynamic')) {
    M.layer = 'play';
    M.selectedWallId = '';
  }
  const railScroll = mount?.querySelector('.map-rail-scroll') || mount?.querySelector('.map-rail');
  if (!railScroll) return;
  const old = railScroll.querySelector('.map-layers');
  const nextHtml = layersHtml();
  if (old) {
    if (nextHtml) old.outerHTML = nextHtml;
    else old.remove();
  } else if (nextHtml) {
    railScroll.insertAdjacentHTML('beforeend', nextHtml);
  }
}
function railToolBtn(id, icoName, label, tip) {
  const on = M.tool === id;
  return `<button type="button" class="map-rbtn ${on ? 'on' : ''}" data-map="tool" data-tool="${id}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${esc(label)}" data-tip="${esc(tip)}" title="${esc(tip)}">${stIcon(icoName, 'w-4 h-4')}</button>`;
}
function shellHtml() {
  if (!M.scene) {
    const create = canControl()
      ? `<label class="map-note">Neue Karte <input id="mapNewName" class="inp" maxlength="48" placeholder="Hafen"></label><div class="flex flex-wrap items-center justify-center gap-2"><button type="button" class="btn btn-pri" data-map="create">Anlegen</button><button type="button" class="btn" data-map="deck-import-open" title="Einzelne oder mehrere Karten (.json) bzw. Karten-Pakete importieren">${stIcon('upload', 'w-3.5 h-3.5')}<span>Karten importieren (.json)</span></button></div>`
      : `<p>Der Spielleiter hat noch keine Karte aktiviert.</p>`;
    return `<div class="map-top">${headerHtml()}</div>${deckShell()}<div class="map-empty"><h2>Keine Szene</h2>${create}<a class="btn" href="?lobby=1">Zur Lobby</a></div><div id="mapPresence" class="map-presence-dock map-presence-fixed" aria-live="polite"></div><div id="mapImportDlg" class="map-tok-dlg map-imp-dlg" role="dialog" aria-modal="true" aria-label="Karten importieren" hidden></div><input id="mapFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden><input id="mapImport" type="file" accept="application/json,.json" multiple hidden>`;
  }
  const inactive = isMapWithoutPlayers();
  const zoom = Math.round(M.cam.s * 100);
  const drawOn = isDrawToolActive() || M.drawFlyoutOpen;
  return `<div class="map-top">${headerHtml()}</div>
    ${deckShell()}
    ${inactive ? '<div class="map-banner map-inactive">Auf dieser Karte befinden sich derzeit keine Spieler.</div>' : ''}
    ${M.banner ? `<div class="map-banner">${esc(M.banner)}</div>` : ''}
    <div class="map-body ${M.charsOpen ? 'side-open' : ''}">
      <nav class="map-rail ${M.railOpen ? '' : 'shut'}" aria-label="Karten-Werkzeuge">
        <button type="button" class="map-rail-collapse" data-map="rail" aria-expanded="${M.railOpen ? 'true' : 'false'}" aria-label="${M.railOpen ? 'Werkzeugleiste einklappen' : 'Werkzeugleiste ausklappen'}" title="${M.railOpen ? 'Einklappen' : 'Ausklappen'}">${stIcon(M.railOpen ? 'chevronsLeft' : 'chevronsRight', 'w-3.5 h-3.5')}</button>
        <div class="map-rail-scroll">
          <button type="button" class="map-rbtn has-sub ${M.railMenuOpen ? 'on' : ''}" data-map="rail-menu" aria-expanded="${M.railMenuOpen ? 'true' : 'false'}" aria-label="Menü" title="Menü">${stIcon('menu', 'w-4 h-4')}</button>
          <span class="map-rail-sep" aria-hidden="true"></span>
          ${railToolBtn('select', 'cursor', 'Auswählen', 'Auswählen & Bereich aufziehen (C)')}
          ${railToolBtn('nav', 'hand', 'Verschieben', 'Karte verschieben (V)')}
          <span class="map-rail-lbl">TOOLS</span>
          <div class="map-tools" role="toolbar" aria-label="Werkzeuge">
            <button type="button" class="map-rbtn has-sub ${drawOn ? 'on' : ''}" data-map="rail-draw" aria-expanded="${M.drawFlyoutOpen ? 'true' : 'false'}" aria-label="Zeichnen" title="Zeichnen (Freihand, Polygon, Rechteck, Kreis, Radieren)">${stIcon(currentDrawRailIcon(), 'w-4 h-4')}</button>
            ${railToolBtn('text', 'text', 'Text', 'Textfeld platzieren (Strg+G)')}
            ${railToolBtn('measure', 'ruler', 'Messen', 'Messen (Linie, Quadrat, Kreis, Kegel, Strahl)')}
            ${canControl() ? railToolBtn('image', 'image', 'Bild', 'Bild importieren') : ''}
            <button type="button" class="map-rbtn" data-map="open-dice" aria-label="Würfelassistent" title="Würfelassistent öffnen">${stIcon('dice', 'w-4 h-4')}</button>
            <button type="button" class="map-rbtn" data-map="ini" aria-label="Initiative" title="Initiative öffnen">${stIcon('initiative', 'w-4 h-4')}</button>
            ${canControl() ? railToolBtn('fow', 'fowMask', 'Fog of War', 'Fog of War – Sichtbereich aufdecken/verdecken & Wände (Nur SL)') : ''}
            <button type="button" id="mapStdColorBtn" class="map-rbtn map-color-rail-btn ${M.colorPickerOpen ? 'on' : ''}" data-map="std-color-toggle" aria-expanded="${M.colorPickerOpen ? 'true' : 'false'}" aria-label="Standardfarbe wählen" title="Standardfarbe (Spieleridentität, Lineal &amp; Ping – pro Kampagnenkarte gespeichert)">
              <span class="map-rail-swatch" style="background:${esc(accentColor())}"></span>
            </button>
          </div>
          ${layersHtml()}
        </div>
      </nav>
      <div class="map-stage-wrap">
        <div id="mapStage" class="map-stage tool-${M.tool}" data-tool="${M.tool}" data-layer="${M.layer}">
          <div id="mapGrid" class="map-grid" hidden></div>
          <div id="mapWorld" class="map-world"></div>
          <div id="mapOverlay" class="map-overlay"></div>
          <div id="mapBand" class="map-band" hidden></div>
          <div id="mapMeasures" class="map-measures"></div>
          <div id="mapPop" class="map-pop" hidden></div>
          <div id="mapMenu" class="map-menu" hidden></div>
          <div class="map-zoom-dock"><input id="mapZoom" type="range" min="2" max="300" value="${zoom}" aria-label="Zoom"></div>
        </div>
        <div id="mapToolChrome" class="map-tool-chrome"></div>
        <div id="mapPresence" class="map-presence-dock" aria-live="polite"></div>
      </div>
      <aside id="mapSide" class="map-side ${M.charsOpen ? 'open' : ''}" aria-label="Seitenleiste"></aside>
    </div>
    <div id="mapGearDlg" class="map-gear-dlg" role="dialog" aria-modal="true" aria-label="Karteneinstellungen" hidden></div>
    <div id="mapMarkerDlg" class="map-marker-dlg" role="dialog" aria-modal="true" aria-label="Token-Markierungen" hidden></div>
    <div id="mapTokOptDlg" class="map-tok-dlg" role="dialog" aria-modal="true" aria-label="Token-Optionen" hidden></div>
    <div id="mapGalDlg" class="map-gal-dlg" role="dialog" aria-modal="true" aria-label="Galeriebild" hidden></div>
    <div id="mapHandoutDlg" class="map-tok-dlg map-ho-dlg" role="dialog" aria-modal="true" aria-label="Handout und Info" hidden></div>
    <div id="mapImportDlg" class="map-tok-dlg map-imp-dlg" role="dialog" aria-modal="true" aria-label="Karten importieren" hidden></div>
    <input id="mapFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden><input id="mapImport" type="file" accept="application/json,.json" multiple hidden>`;
}

const MARKER_BTN_SVG = `<svg class="map-marker-btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.4" stroke-dasharray="2.4 1.9"/><circle cx="12" cy="12" r="6"/><path d="M12 2.6v3M12 18.4v3M2.6 12h3M18.4 12h3"/><path d="M12 7.1l1.45 3.45L16.9 12l-3.45 1.45L12 16.9l-1.45-3.45L7.1 12l3.45-1.45Z" fill="currentColor" fill-opacity="0.28"/><circle cx="12" cy="12" r="1.45" fill="currentColor" stroke="none"/></svg>`;

function canEditTokenMarkers(t) {
  return canControlToken(t);
}
function campVisibleMarkers() {
  if (M.offline) return Array.isArray(TOKEN_MARKERS?.items) ? TOKEN_MARKERS.items : [];
  return getVisibleTokenMarkersForCampaign(M.campId);
}
function tokenActiveStatuses(charId) {
  if (!charId) return [];
  const liveOv = getLiveStatusOverride(charId);
  if (Array.isArray(liveOv)) return liveOv;
  const ch = charRow(charId);
  if (ch && Array.isArray(ch.activeStatuses)) return ch.activeStatuses;
  const live = getLiveCharPatch(charId);
  if (live && Array.isArray(live.activeStatuses)) return live.activeStatuses;
  const sheet = isOpenSheetMatching(charId) ? S : getCachedForeignSheet(charId);
  if (sheet?.statusEffects) return getSheetActiveStatuses(sheet);
  return [];
}
function tokenSelectedMarkerIds(t) {
  const raw = Array.isArray(t?.markers) ? t.markers : [];
  if (!raw.length) return [];
  const visibleIds = new Set(campVisibleMarkers().map((m) => m.id));
  return raw.filter((id) => visibleIds.has(id));
}
function tokenBadgesHtml(t) {
  if (!t) return '';
  const parts = [];
  const statuses = t.unlinked ? [] : tokenActiveStatuses(t.charId);
  const sheet = (!t.unlinked && t.charId) ? (isOpenSheetMatching(t.charId) ? S : getCachedForeignSheet(t.charId)) : null;
  const custDefs = Array.isArray(sheet?.customStatusDefs) ? sheet.customStatusDefs : [];
  statuses.forEach((st) => {
    if (!st || !st.k) return;
    const def = STATUS_DEFS.find((d) => d.k === st.k);
    if (def) {
      const stacks = def.stackable === false ? 1 : Math.max(1, toInt(st.stacks, 1));
      const cat = def.extended ? 'ext' : (def.isPos ? 'pos' : 'neg');
      const title = `${def.name}${stacks > 1 ? ` (×${stacks})` : ''}`;
      const hasCustom = Boolean(CUSTOM_ICONS?.icons && CUSTOM_ICONS.icons['status_' + def.k]);
      const ico = renderSystemIconHtml('status_' + def.k, hasCustom ? 'map-tok-badge-img' : 'map-tok-badge-svg');
      parts.push(`<span class="map-tok-badge status ${cat}${hasCustom ? ' has-img' : ''}" title="${esc(title)}">${ico}${stacks > 1 ? `<em class="map-tok-badge-stk">${stacks}</em>` : ''}</span>`);
      return;
    }
    const cust = custDefs.find((d) => d && d.k === st.k);
    const name = String(st.name || cust?.name || st.k).trim() || st.k;
    const stacks = (cust?.stackable === false) ? 1 : Math.max(1, toInt(st.stacks, 1));
    const pol = st.polarity || cust?.polarity || 'neutral';
    const cat = pol === 'pos' ? 'pos' : pol === 'neg' ? 'neg' : 'ext';
    const col = hexOk(st.color) ? st.color : (hexOk(cust?.color) ? cust.color : '');
    const styleAttr = col ? ` style="border-color:${col};color:${col}"` : '';
    const iconTxt = String(st.icon || cust?.icon || '✨').trim() || '✨';
    const title = `${name}${stacks > 1 ? ` (×${stacks})` : ''}`;
    parts.push(`<span class="map-tok-badge status ${cat}"${styleAttr} title="${esc(title)}"><span class="map-tok-badge-ico">${esc(iconTxt)}</span>${stacks > 1 ? `<em class="map-tok-badge-stk">${stacks}</em>` : ''}</span>`);
  });
  const rawIds = Array.isArray(t.markers) ? t.markers : [];
  if (rawIds.length) {
    const selSet = new Set(rawIds);
    campVisibleMarkers().forEach((mk) => {
      if (!mk || !selSet.has(mk.id) || !mk.url || mk.id === SPECIAL_NEUTRALIZED_MARKER_ID) return;
      parts.push(`<span class="map-tok-badge marker has-img" title="${esc(mk.name || 'Markierung')}"><img class="map-tok-badge-img" src="${esc(mk.url)}" alt=""></span>`);
    });
  }
  return parts.join('');
}
function tokenOverlayHtml(t) {
  const rawIds = Array.isArray(t?.markers) ? t.markers : [];
  if (!rawIds.includes(SPECIAL_NEUTRALIZED_MARKER_ID)) return '';
  return `<div class="map-tok-neutralized" title="Neutralisiert" aria-label="Neutralisiert"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="6" y1="6" x2="94" y2="94" stroke="#450a0a" stroke-width="18" stroke-linecap="round"/><line x1="94" y1="6" x2="6" y2="94" stroke="#450a0a" stroke-width="18" stroke-linecap="round"/><line x1="6" y1="6" x2="94" y2="94" stroke="#ef4444" stroke-width="11" stroke-linecap="round"/><line x1="94" y1="6" x2="6" y2="94" stroke="#ef4444" stroke-width="11" stroke-linecap="round"/><line x1="6" y1="6" x2="94" y2="94" stroke="#fca5a5" stroke-width="2.5" stroke-linecap="round" opacity="0.65"/><line x1="94" y1="6" x2="6" y2="94" stroke="#fca5a5" stroke-width="2.5" stroke-linecap="round" opacity="0.65"/></svg></div>`;
}
function fillMarkerDlg() {
  const dlg = $('mapMarkerDlg');
  if (!dlg) return;
  const ref = M.markerDlg;
  const hit = ref ? findObj(ref.layer || M.layer, ref.id) : null;
  if (!ref || !hit || hit.kind !== 'token' || !canEditTokenMarkers(hit.obj)) {
    M.markerDlg = null;
    dlg.hidden = true;
    dlg.innerHTML = '';
    return;
  }
  const markers = campVisibleMarkers();
  const selSet = new Set(Array.isArray(hit.obj.markers) ? hit.obj.markers : []);
  const activeCount = markers.filter((m) => selSet.has(m.id)).length;
  const tokLabel = hit.obj.label || charRow(hit.obj.charId)?.name || 'Token';
  dlg.hidden = false;
  dlg.innerHTML = `
    <div class="map-marker-head">
      <div class="map-marker-title">
        ${MARKER_BTN_SVG}
        <div>
          <h2>Markierungen · ${esc(tokLabel)}</h2>
          <p class="map-note">Mehrfachauswahl möglich · Erneuter Klick deaktiviert</p>
        </div>
      </div>
      <button type="button" class="btn map-marker-x" data-map="marker-close" aria-label="Schließen">${stIcon('close', 'w-4 h-4')}</button>
    </div>
    ${markers.length ? `
      <div class="map-marker-grid">
        ${markers.map((mk) => {
          const on = selSet.has(mk.id);
          const isSpecX = mk.id === SPECIAL_NEUTRALIZED_MARKER_ID;
          return `<button type="button" class="map-marker-opt${on ? ' on' : ''}${isSpecX ? ' special-x' : ''}" data-map="marker-toggle" data-tok="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" data-mid="${esc(mk.id)}" aria-pressed="${on ? 'true' : 'false'}" title="${esc(isSpecX ? `${mk.name || 'Neutralisiert'} – legt ein großes rotes X komplett über den Token` : (mk.name || 'Markierung'))}">
            <span class="map-marker-thumb"><img src="${esc(mk.url)}" alt=""></span>
            <span class="map-marker-lbl">${esc(mk.name || 'Markierung')}</span>
            ${isSpecX ? '<span class="map-marker-sub">Vollbild-X</span>' : ''}
            ${on ? `<span class="map-marker-chk" aria-hidden="true">${stIcon('check', 'w-3.5 h-3.5')}</span>` : ''}
          </button>`;
        }).join('')}
      </div>
    ` : `<div class="map-marker-empty">Noch keine Markierungen für diese Kampagne vorhanden.<br>Spielleitung oder Admin können Symbole unter <strong>Optionen → Karten-Markierungen</strong> hochladen.</div>`}
    <div class="map-marker-foot">
      <span class="map-note">${activeCount} ${activeCount === 1 ? 'Markierung aktiv' : 'Markierungen aktiv'}</span>
      <div class="map-marker-foot-acts">
        ${activeCount > 0 ? `<button type="button" class="btn btn-reset" data-map="marker-clear" data-tok="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}">Alle entfernen</button>` : ''}
        <button type="button" class="btn" data-map="marker-close">Fertig</button>
      </div>
    </div>`;
}
async function updateTokenMarkers(tokId, layer, nextMarkers) {
  const hit = findObj(layer || M.layer, tokId);
  if (!hit || hit.kind !== 'token') return;
  if (!canEditTokenMarkers(hit.obj)) { toast('Keine Berechtigung für dieses Token.'); return; }
  const clean = [...new Set((nextMarkers || []).map((x) => String(x || '').trim()).filter(Boolean))].slice(0, 16);
  if (clean.length) hit.obj.markers = clean;
  else delete hit.obj.markers;
  hit.obj.seq = (hit.obj.seq || 0) + 1;
  refreshBars();
  M.gearDirty = true;
  syncPop();
  fillMarkerDlg();
  await commit({ kind: 'setTokenMarkers', layer: hit.layer, id: hit.obj.id, markers: clean });
  refreshBars();
  fillMarkerDlg();
}

const AURA_SWATCHES = ['#38bdf8', '#22c55e', '#facc15', '#f97316', '#f43f5e', '#a78bfa', '#e879f9', '#ffffff'];
let auraCommitTimer = null;
function parseAuraRadius(raw) {
  const s = String(raw ?? '').trim().replace(',', '.');
  if (!s) return 0;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return clamp(Math.round(n * 100) / 100, 0, 500);
}
function tokenAuraHtml(t) {
  if (!t || !t.auraOn) return '';
  const radius = parseAuraRadius(t.auraRadius);
  if (!(radius > 0)) return '';
  const mpc = Math.max(0.1, Number(M.scene?.settings?.metersPerCell) || 1);
  const rPx = (radius / mpc) * CELL;
  const dia = Math.max(4, Math.round(rPx * 2));
  const color = hexOk(t.auraColor) ? t.auraColor : '#38bdf8';
  return `<div class="map-tok-aura" style="--aura-c:${color};width:${dia}px;height:${dia}px" aria-hidden="true"></div>`;
}
async function updateTokenAura(tokId, layer, patch, { commitNow = true, debounceMs = 0, syncPopover = true } = {}) {
  const hit = findObj(layer || M.layer, tokId);
  if (!hit || hit.kind !== 'token') return;
  if (!canEditTokenMarkers(hit.obj)) { toast('Keine Berechtigung für dieses Token.'); return; }
  const auraOn = patch.auraOn !== undefined ? Boolean(patch.auraOn) : Boolean(hit.obj.auraOn);
  const auraRadius = patch.auraRadius !== undefined ? parseAuraRadius(patch.auraRadius) : parseAuraRadius(hit.obj.auraRadius);
  const auraColor = patch.auraColor !== undefined ? (hexOk(patch.auraColor) ? patch.auraColor : '#38bdf8') : (hexOk(hit.obj.auraColor) ? hit.obj.auraColor : '#38bdf8');
  if (auraOn) hit.obj.auraOn = true;
  else delete hit.obj.auraOn;
  if (auraRadius > 0) hit.obj.auraRadius = auraRadius;
  else delete hit.obj.auraRadius;
  hit.obj.auraColor = auraColor;
  hit.obj.seq = (hit.obj.seq || 0) + 1;
  refreshBars();
  if (syncPopover) {
    M.gearDirty = true;
    syncPop();
  }
  const sendOp = async () => {
    await commit({ kind: 'setTokenAura', layer: hit.layer, id: hit.obj.id, auraOn, auraRadius, auraColor });
    refreshBars();
  };
  if (auraCommitTimer) { clearTimeout(auraCommitTimer); auraCommitTimer = null; }
  if (!commitNow) return;
  if (debounceMs > 0) {
    auraCommitTimer = setTimeout(() => { auraCommitTimer = null; sendOp(); }, debounceMs);
  } else {
    await sendOp();
  }
}

function objOpacity(o) {
  const n = Number(o?.opacity);
  return Number.isFinite(n) ? clamp(Math.round(n * 100) / 100, 0.05, 1) : 1;
}
function picked(id) {
  return M.selectedId === id || (M.sel || []).includes(id);
}
function tokenSrc(t) {
  if (t.imgId && M.images.get(t.imgId)) return M.images.get(t.imgId);
  const over = t.charId && M.index?.charImages?.[t.charId];
  if (over && M.images.get(over)) return M.images.get(over);
  return portrait(t.charId);
}
function tokenHtml(t, layer) {
  const box = tokenBox(t);
  const src = tokenSrc(t);
  const face = src ? `<img src="${esc(src)}" alt="">` : `<span>${esc((t.label || '?').slice(0, 2))}</span>`;
  const barPlace = ['above', 'over-top', 'over-bottom', 'below'].includes(t.barPlace) ? t.barPlace : 'below';
  const namePlace = t.namePlace === 'above' ? 'above' : 'below';
   const bars = tokenBarsList(t);
   return `<div class="map-hit map-token ${picked(t.id) ? 'on' : ''}" data-id="${esc(t.id)}" data-kind="token" data-layer="${layer}" style="left:${box.x}px;top:${box.y}px;width:${Math.max(32, box.w)}px;height:${Math.max(32, box.h)}px;z-index:${toInt(t.z, 0)};transform:rotate(${nnum(t.rot)}deg);--bars:${barPlace === namePlace ? bars.length : 0}">
     <div class="map-tok-aura-wrap">${tokenAuraHtml(t)}</div>
     <div class="map-tok-face">${face}</div>
     <div class="map-tok-overlay">${tokenOverlayHtml(t)}</div>
     <div class="map-tok-badges">${tokenBadgesHtml(t)}</div>
     <div class="map-tok-bars place-${barPlace}">${tokenBarsHtml(t, bars)}</div>
     <span class="map-tok-name place-${namePlace}">${esc(t.label || '')}</span>
  </div>`;
}
function imageHtml(im, layer) {
  const src = M.images.get(im.imgId) || '';
  const rotDeg = nnum(im.rot);
  const rotStyle = rotDeg ? `;transform:rotate(${rotDeg}deg)` : '';
  return `<div class="map-hit map-img ${picked(im.id) ? 'on' : ''}" data-id="${esc(im.id)}" data-kind="image" data-layer="${layer}" style="left:${im.x}px;top:${im.y}px;width:${im.w}px;height:${im.h}px;z-index:${toInt(im.z, 0)}${rotStyle}">${src ? `<img src="${esc(src)}" alt="" decoding="async">` : ''}</div>`;
}
function shapeHtml(s, layer) {
  if (s.kind === 'polygon' && Array.isArray(s.points) && s.points.length >= 2) {
    const b = boxOf(s, 'shape');
    const w = Math.max(16, b.w);
    const h = Math.max(16, b.h);
    const pts = s.points.map((p) => `${Math.round((p[0] - b.x) * 10) / 10},${Math.round((p[1] - b.y) * 10) / 10}`).join(' ');
    const stroke = hexOk(s.color) ? s.color : 'none';
    const fill = hexOk(s.fill) ? s.fill : 'none';
    const sw = clamp(toInt(s.width, 3), 1, 48);
    let inner = '';
    if (s.closed) {
      inner = `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
    } else {
      const fillEl = (fill !== 'none' && s.points.length >= 3) ? `<polygon points="${pts}" fill="${fill}" stroke="none"/>` : '';
      inner = `${fillEl}<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    return `<div class="map-hit map-shape map-poly ${picked(s.id) ? 'on' : ''}" data-id="${esc(s.id)}" data-kind="shape" data-layer="${layer}" style="left:${b.x}px;top:${b.y}px;width:${w}px;height:${h}px;opacity:${objOpacity(s)};z-index:${toInt(s.z, 0)};transform:rotate(${nnum(s.rot)}deg)"><svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" style="overflow:visible">${inner}</svg></div>`;
  }
  const stroke = hexOk(s.color) ? s.color : 'transparent';
  const fill = hexOk(s.fill) ? s.fill : 'transparent';
  return `<div class="map-hit map-shape ${s.kind === 'circle' ? 'circle' : ''} ${picked(s.id) ? 'on' : ''}" data-id="${esc(s.id)}" data-kind="shape" data-layer="${layer}" style="left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;background:${fill};border:${toInt(s.width, 3)}px solid ${stroke};opacity:${objOpacity(s)};z-index:${toInt(s.z, 0)};transform:rotate(${nnum(s.rot)}deg)"></div>`;
}
function measureTextBox(t, rawText) {
  const size = clamp(toInt(t?.size, M.font || 18), 10, 96);
  const text = String(rawText ?? t?.text ?? '');
  let probe = document.getElementById('mapTextMeasure');
  if (!probe) {
    probe = document.createElement('div');
    probe.id = 'mapTextMeasure';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:-99999px;top:-99999px;visibility:hidden;pointer-events:none;box-sizing:border-box;padding:4px 6px;line-height:1.2;font-family:inherit;white-space:pre;border:none;margin:0;';
    document.body.appendChild(probe);
  }
  probe.style.fontSize = size + 'px';
  probe.style.fontFamily = resolveTextFontStack(t?.fontFamily);
  probe.style.fontWeight = t?.bold ? '800' : '500';
  probe.style.fontStyle = t?.italic ? 'italic' : 'normal';
  probe.style.textDecoration = t?.underline ? 'underline' : 'none';
  probe.style.padding = hexOk(t?.bgColor) ? '4px 8px' : '4px 6px';
  probe.style.width = 'auto';
  probe.style.whiteSpace = 'pre';
  const lines = text.split('\n');
  const padded = lines.map((l) => (l || ' ') + ' ').join('\n');
  probe.textContent = padded;
  const maxAutoW = 1400;
  const rawW = Math.ceil(probe.scrollWidth) + 14;
  let w = Math.max(120, Math.min(maxAutoW, rawW));
  let h = Math.ceil(probe.scrollHeight);
  if (rawW > maxAutoW) {
    probe.style.whiteSpace = 'pre-wrap';
    probe.style.wordBreak = 'break-word';
    probe.style.width = w + 'px';
    h = Math.ceil(probe.scrollHeight);
  }
  const minH = Math.max(36, Math.ceil(size * 1.45) + 12);
  return {
    w: clamp(w, 64, 4096),
    h: clamp(Math.max(minH, h + 8), 28, 2048)
  };
}
function syncTextElLive(t) {
  if (!t || !t.id || !mount) return;
  const el = mount.querySelector(`.map-text[data-id="${CSS.escape(t.id)}"]`);
  if (!el) return;
  const hasBg = hexOk(t.bgColor);
  el.style.left = t.x + 'px';
  el.style.top = t.y + 'px';
  el.style.width = t.w + 'px';
  el.style.height = t.h + 'px';
  el.style.color = hexOk(t.color) ? t.color : '#0f172a';
  el.style.background = hasBg ? t.bgColor : 'transparent';
  el.classList.toggle('has-bg', hasBg);
  el.style.opacity = String(objOpacity(t));
  el.style.fontFamily = resolveTextFontStack(t.fontFamily);
  el.style.fontSize = toInt(t.size, 18) + 'px';
  el.style.fontWeight = t.bold ? '800' : '500';
  el.style.fontStyle = t.italic ? 'italic' : 'normal';
  el.style.textDecoration = t.underline ? 'underline' : 'none';
}
function finishTextEdit({ commitChanges = true, rechrome = true } = {}) {
  if (!M.editText) return;
  const id = M.editText;
  const ta = mount?.querySelector(`.map-text-edit[data-id="${CSS.escape(id)}"]`);
  const layer = ta?.dataset?.layer || M.layer;
  const hit = findObj(layer, id) || ['play', 'map', 'gm'].map((l) => findObj(l, id)).find(Boolean);
  M.editText = '';
  if (ta && document.activeElement === ta) { try { ta.blur(); } catch (err) {} }
  if (!hit || hit.kind !== 'text') {
    fillWorld();
    if (rechrome) syncChrome();
    return;
  }
  if (ta) {
    hit.obj.text = ta.value;
    const dim = measureTextBox(hit.obj, ta.value);
    hit.obj.w = dim.w;
    hit.obj.h = dim.h;
  }
  if (!String(hit.obj.text || '').trim()) {
    const bag = layerDoc(hit.layer);
    if (bag && Array.isArray(bag.texts)) bag.texts = bag.texts.filter((x) => x && x.id !== hit.obj.id);
    if (M.selectedId === hit.obj.id) M.selectedId = '';
    M.sel = (M.sel || []).filter((x) => x !== hit.obj.id);
    if (commitChanges) commit({ kind: 'del', layer: hit.layer, id: hit.obj.id });
    fillWorld();
    syncMask();
    if (rechrome) syncChrome();
    return;
  }
  hit.obj.seq = (hit.obj.seq || 0) + 1;
  fillWorld();
  syncMask();
  if (rechrome) syncChrome();
  if (commitChanges) commit({ kind: 'putText', layer: hit.layer, text: hit.obj });
}
function textHtml(t, layer) {
  const editing = M.editText === t.id;
  const hasBg = hexOk(t.bgColor);
  const bgStyle = hasBg ? t.bgColor : 'transparent';
  const fontFam = resolveTextFontStack(t.fontFamily);
  const style = `left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px;color:${hexOk(t.color) ? t.color : '#0f172a'};opacity:${objOpacity(t)};font-family:${fontFam};font-size:${toInt(t.size, 18)}px;font-weight:${t.bold ? 800 : 500};font-style:${t.italic ? 'italic' : 'normal'};text-decoration:${t.underline ? 'underline' : 'none'};z-index:${toInt(t.z, 0)};transform:rotate(${nnum(t.rot)}deg);border:none;background:${bgStyle}`;
  const inner = editing ? `<textarea class="map-text-edit" data-id="${esc(t.id)}" data-layer="${layer}" placeholder="Text eingeben...">${esc(t.text || '')}</textarea>` : esc(t.text || '');
  return `<div class="map-hit map-text ${hasBg ? 'has-bg' : ''} ${picked(t.id) ? 'on' : ''}" data-id="${esc(t.id)}" data-kind="text" data-layer="${layer}" style="${style}">${inner}</div>`;
}
function strokeHitHtml(s, layer) {
  const b = boxOf(s, 'stroke');
  const pts = (s.points || []).map((p) => `${Math.round((p[0] - b.x) * 10) / 10},${Math.round((p[1] - b.y) * 10) / 10}`).join(' ');
  const color = hexOk(s.color) ? s.color : '#f43f5e';
  return `<div class="map-hit map-stroke ${picked(s.id) ? 'on' : ''}" data-id="${esc(s.id)}" data-kind="stroke" data-layer="${layer}" style="left:${b.x}px;top:${b.y}px;width:${Math.max(12, b.w)}px;height:${Math.max(12, b.h)}px;opacity:${objOpacity(s)};z-index:${toInt(s.z, 0)};transform:rotate(${nnum(s.rot)}deg)"><svg viewBox="0 0 ${Math.max(12, b.w)} ${Math.max(12, b.h)}" width="100%" height="100%"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="${clamp(toInt(s.width, 4), 1, 48)}" stroke-linecap="round" stroke-linejoin="round"></polyline></svg></div>`;
}
function propsHtml(bag, layer) {
  if (!bag) return '';
  const items = [
    ...(bag.images || []).map((im) => ({ z: toInt(im.z, 0), html: imageHtml(im, layer) })),
    ...(bag.shapes || []).map((s) => ({ z: toInt(s.z, 0), html: shapeHtml(s, layer) })),
    ...(bag.strokes || []).map((s) => ({ z: toInt(s.z, 0), html: strokeHitHtml(s, layer) })),
    ...(bag.tokens || []).map((t) => ({ z: toInt(t.z, 0), html: tokenHtml(t, layer) })),
    ...(bag.texts || []).map((t) => ({ z: toInt(t.z, 0), html: textHtml(t, layer) }))
  ];
  return items.sort((a, b) => a.z - b.z).map((x) => x.html).join('');
}
function visibleBag(bag) {
  if (!bag || canControl()) return bag;
  const { w, h } = worldSize();
  const keep = (arr, kind) => (arr || []).filter((o) => {
    const b = boxOf(o, kind);
    return b.x < w && b.y < h && b.x + b.w > 0 && b.y + b.h > 0;
  });
  return {
    tokens: keep(bag.tokens, 'token'),
    strokes: keep(bag.strokes, 'stroke'),
    images: keep(bag.images, 'image'),
    shapes: keep(bag.shapes, 'shape'),
    texts: keep(bag.texts, 'text')
  };
}
function wallsLayerHtml() {
  if (!canControl() || fowModeNow() !== 'dynamic') return '';
  const { w, h } = worldSize();
  const walls = ensureSceneFow().walls;
  const inv = 1 / Math.max(0.15, M.cam.s || 1);
  const showVerts = M.layer === 'walls' || (M.tool === 'fow' && M.fowShape === 'wall');
  const dotR = Math.max(3, 4.2 * inv);
  const parts = [];
  for (let i = 0; i < walls.length; i++) {
    const wall = walls[i];
    if (!wall || !Array.isArray(wall.points) || wall.points.length < 2) continue;
    const sel = M.selectedWallId === wall.id;
    const baseCol = hexOk(wall.color) ? wall.color : '#f97316';
    const stroke = sel ? '#38bdf8' : baseCol;
    const baseW = clamp(Number(wall.width) || 4, 1, 24);
    const sw = Math.max(baseW, 3 * inv);
    const ptsStr = wall.points.map((p) => `${Math.round(p[0] * 10) / 10},${Math.round(p[1] * 10) / 10}`).join(' ');
    const tag = wall.closed && wall.points.length >= 3 ? 'polygon' : 'polyline';
    parts.push(`<${tag} points="${ptsStr}" fill="none" stroke="${stroke}" stroke-opacity="0.32" stroke-width="${sw * 2.4}" stroke-linecap="round" stroke-linejoin="round"/>`);
    parts.push(`<${tag} points="${ptsStr}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`);
    if (showVerts) {
      for (let k = 0; k < wall.points.length; k++) {
        const p = wall.points[k];
        parts.push(`<circle cx="${Math.round(p[0] * 10) / 10}" cy="${Math.round(p[1] * 10) / 10}" r="${dotR}" fill="${sel ? '#e0f2fe' : '#ffffff'}" stroke="${stroke}" stroke-width="${Math.max(1.2, 1.6 * inv)}"/>`);
      }
    }
  }
  return `<svg class="map-wall-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${parts.join('')}</svg>`;
}
function syncWallsDom() {
  const world = $('mapWorld');
  if (!world) return;
  const old = world.querySelector('.map-layer-walls');
  if (!canControl() || fowModeNow() !== 'dynamic') {
    if (old) old.remove();
    return;
  }
  if (old) {
    old.innerHTML = wallsLayerHtml();
    return;
  }
  const fowEl = $('mapFowCanvas');
  const div = document.createElement('div');
  div.className = 'map-layer map-layer-walls';
  div.innerHTML = wallsLayerHtml();
  if (fowEl && fowEl.parentElement === world) world.insertBefore(div, fowEl);
  else world.appendChild(div);
}
function hitWallAt(world) {
  if (!canControl() || fowModeNow() !== 'dynamic' || !M.scene) return null;
  const walls = ensureSceneFow().walls;
  const tol = Math.max(10, 12 / Math.max(0.15, M.cam.s || 1));
  let best = null;
  let bestDist = tol;
  const testSeg = (wall, a, b) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((world.x - a[0]) * dx + (world.y - a[1]) * dy) / len2));
    const d = Math.hypot(world.x - (a[0] + dx * t), world.y - (a[1] + dy * t));
    if (d <= bestDist) {
      bestDist = d;
      best = wall;
    }
  };
  for (let i = walls.length - 1; i >= 0; i--) {
    const wall = walls[i];
    const pts = wall?.points || [];
    if (pts.length < 2) continue;
    for (let k = 1; k < pts.length; k++) testSeg(wall, pts[k - 1], pts[k]);
    if (wall.closed && pts.length >= 3) testSeg(wall, pts[pts.length - 1], pts[0]);
  }
  return best ? { kind: 'wall', obj: best, layer: 'walls' } : null;
}
let visionSegKey = '';
let visionSegs = null;
const visionPolyCache = new Map();
let fowRaf = 0;
let fowRafStamp = false;

function wallFingerprint(walls, w, h) {
  const list = Array.isArray(walls) ? walls : [];
  let a = Math.imul((w | 0) ^ 0x9e3779b1, 0x85ebca6b) ^ (h | 0);
  let b = Math.imul(list.length ^ 0xc2b2ae35, 0x27d4eb2f);
  for (let i = 0; i < list.length; i++) {
    const wall = list[i];
    const pts = wall?.points;
    if (!pts) continue;
    a = Math.imul(a ^ pts.length ^ (wall.closed ? 0x5bd1e995 : 0), 0x9e3779b1);
    for (let k = 0; k < pts.length; k++) {
      a = Math.imul(a ^ (Math.round(Number(pts[k]?.[0]) * 10) || 0), 0x9e3779b1);
      b = Math.imul(b ^ (Math.round(Number(pts[k]?.[1]) * 10) || 0), 0x85ebca6b);
    }
  }
  return a + ':' + b + ':' + list.length + ':' + w + 'x' + h + ':' + (M.mapId || '');
}

function scheduleFow(stampExplored) {
  if (!M.scene) return;
  if (stampExplored) fowRafStamp = true;
  if (fowRaf) return;
  fowRaf = requestAnimationFrame(() => {
    fowRaf = 0;
    const stamp = fowRafStamp;
    fowRafStamp = false;
    renderFowAndVisibility({ stampExplored: stamp });
  });
}
function scheduleDragFow() {
  const now = performance.now();
  if (now - lastDragFowAt < 90) {
    if (fowRaf) fowRafStamp = true;
    return;
  }
  lastDragFowAt = now;
  scheduleFow(true);
}

function computeActiveVisionEntries() {
  if (!M.scene || fowModeNow() !== 'dynamic') return [];
  const { w, h } = worldSize();
  const fow = ensureSceneFow();
  const walls = fow.walls || [];
  const segKey = wallFingerprint(walls, w, h);
  if (segKey !== visionSegKey) {
    visionSegs = extractWallSegments(walls, w, h);
    visionSegKey = segKey;
    visionPolyCache.clear();
  }
  const segs = visionSegs || [];
  const g = gridSpec();
  const pxPerMeter = CELL / Math.max(0.1, Number(g.meters) || 1);
  const tokens = M.scene.play?.tokens || [];
  const gm = canControl();
  const sources = gm
    ? tokens.filter((t) => t && t.vision?.on)
    : tokens.filter((t) => isPlayerVisionSourceToken(t));
  const liveIds = new Set();
  const entries = [];
  for (let i = 0; i < sources.length; i++) {
    const t = sources[i];
    const vis = normalizeVision(t.vision);
    if (!vis.on || !(vis.radius > 0)) continue;
    const box = boxOf(t, 'token');
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const radiusPx = Math.max(12, vis.radius * pxPerMeter);
    const rot = Number(t.rot) || 0;
    const polyKey = segKey + '|' + t.id + '|' + cx.toFixed(2) + '|' + cy.toFixed(2) + '|' + rot + '|' + radiusPx.toFixed(2) + '|' + vis.angle + '|' + vis.facing;
    liveIds.add(t.id);
    let hit = visionPolyCache.get(t.id);
    if (!hit || hit.key !== polyKey) {
      const poly = computeVisionPolygon(cx, cy, radiusPx, vis.angle, vis.facing, rot, segs);
      hit = { key: polyKey, poly, bounds: polygonBounds(poly), cx, cy, rot, radiusPx };
      visionPolyCache.set(t.id, hit);
    }
    if (hit.poly.length >= 3) {
      entries.push({ tok: t, cx: hit.cx, cy: hit.cy, rot: hit.rot, vis, radiusPx: hit.radiusPx, poly: hit.poly, bounds: hit.bounds });
    }
  }
  if (visionPolyCache.size > liveIds.size) {
    for (const id of visionPolyCache.keys()) {
      if (!liveIds.has(id)) visionPolyCache.delete(id);
    }
  }
  return entries;
}
function renderFowAndVisibility({ stampExplored = false } = {}) {
  if (fowRaf) {
    cancelAnimationFrame(fowRaf);
    fowRaf = 0;
  }
  if (fowRafStamp) {
    stampExplored = true;
    fowRafStamp = false;
  }
  const canvas = $('mapFowCanvas');
  if (!M.scene) {
    if (canvas) canvas.hidden = true;
    return;
  }
  const mode = fowModeNow();
  const playLayer = mount?.querySelector('#mapWorld .map-layer-play');
  if (mode === 'off') {
    if (canvas) canvas.hidden = true;
    playLayer?.querySelectorAll('.map-hit.fow-hidden').forEach((el) => el.classList.remove('fow-hidden'));
    return;
  }
  const { w, h } = worldSize();
  const fowDoc = ensureSceneFow();
  const gm = canControl();
  const visionEntries = mode === 'dynamic' ? computeActiveVisionEntries() : [];

  if (mode === 'dynamic') {
    if (M.fowExplored.mapId !== M.mapId || M.fowExplored.resetSeq !== fowDoc.resetSeq) {
      adoptFowExplored(M.mapId, fowDoc.resetSeq, null);
    }
    if (stampExplored && visionEntries.length) {
      let stamped = false;
      const newStamps = [];
      for (let i = 0; i < visionEntries.length; i++) {
        const ve = visionEntries[i];
        const prev = M.fowLastStampByTok.get(ve.tok.id);
        const moved = !prev || Math.hypot(ve.cx - prev.cx, ve.cy - prev.cy) >= 18;
        const turned = !prev || Math.abs(ve.rot - prev.rot) >= 12;
        const cfgChanged = !prev || prev.r !== ve.vis.radius || prev.a !== ve.vis.angle || prev.f !== ve.vis.facing || prev.wCnt !== fowDoc.walls.length;
        if (moved || turned || cfgChanged) {
          const simp = simplifyPolygon(ve.poly, 8);
          if (simp.length >= 3) {
            const st = { at: Date.now(), poly: simp };
            M.fowExplored.stamps.push(st);
            if (M.fowExplored.stamps.length > 240) M.fowExplored.stamps = M.fowExplored.stamps.slice(-240);
            M.fowLastStampByTok.set(ve.tok.id, { cx: ve.cx, cy: ve.cy, rot: ve.rot, r: ve.vis.radius, a: ve.vis.angle, f: ve.vis.facing, wCnt: fowDoc.walls.length });
            newStamps.push(st);
            stamped = true;
          }
        }
      }
      if (stamped && !M.playerView) {
        saveFowExploredDebounced();
        if (!gm) newStamps.forEach((st) => emitFowStampLive(st));
      }
    }
    if (!gm && playLayer) {
      playLayer.querySelectorAll('.map-hit').forEach((el) => {
        const id = el.dataset.id;
        const found = id ? findObj('play', id) : null;
        if (!found) {
          el.classList.remove('fow-hidden');
          return;
        }
        if (found.kind === 'token' && (canControlToken(found.obj) || isPlayerVisionSourceToken(found.obj))) {
          el.classList.remove('fow-hidden');
          return;
        }
        const visible = isBoxVisibleInPolys(boxOf(found.obj, found.kind), visionEntries);
        el.classList.toggle('fow-hidden', !visible);
      });
    } else if (playLayer) {
      playLayer.querySelectorAll('.map-hit.fow-hidden').forEach((el) => el.classList.remove('fow-hidden'));
    }
  } else if (playLayer) {
    playLayer.querySelectorAll('.map-hit.fow-hidden').forEach((el) => el.classList.remove('fow-hidden'));
  }

  if (canvas) {
    renderFowCanvas(canvas, {
      worldW: w,
      worldH: h,
      fowMode: mode,
      fowDoc,
      dimOpacity: fowDimOpacityNow(),
      gmAlpha: M.fowGmAlpha,
      isGm: gm,
      visionEntries,
      exploredStamps: M.fowExplored.stamps || []
    });
  }
}

function fillWorld() {
  const world = $('mapWorld');
  if (!world || !M.scene) return;
  if (M.editText && document.activeElement?.classList?.contains('map-text-edit')) return;
  const { w, h } = worldSize();
  const g = gridSpec();
  world.style.width = w + 'px';
  world.style.height = h + 'px';
  world.style.background = g.bg;
  const stage = $('mapStage');
  if (stage) stage.style.background = g.outerBg;
  const bgId = M.scene.settings?.bgImageId || '';
  const bgSrc = bgId ? (M.images.get(bgId) || '') : '';
  const gm = canControl() ? M.gm : null;
  const wallsDiv = canControl() && fowModeNow() === 'dynamic'
    ? `<div class="map-layer map-layer-walls">${wallsLayerHtml()}</div>`
    : '';
  world.innerHTML = `${bgSrc ? `<img class="map-bg" alt="" src="${esc(bgSrc)}" width="${w}" height="${h}">` : ''}<div class="map-layer map-layer-map"><div class="map-props">${propsHtml(visibleBag(M.scene.map), 'map')}</div></div><div class="map-layer map-layer-play"><div class="map-props">${propsHtml(visibleBag(M.scene.play), 'play')}</div></div>${wallsDiv}<canvas id="mapFowCanvas" class="map-fow-canvas"></canvas>${gm ? `<div class="map-gm-wrap"><div class="map-props">${propsHtml(M.gm, 'gm')}</div></div>` : ''}`;
  applyCam();
  renderFowAndVisibility({ stampExplored: true });
  syncPop();
  if (M.markerDlg) fillMarkerDlg();
}
function campUsers() {
  const c = getAccessibleCampaigns().find((x) => x && x.id === M.campId);
  return (c?.allowedUsers || []).map((u) => String(u || '').trim()).filter(Boolean);
}
function syncChatScroll(forceBottom = false) {
  const log = $('mapChatLog');
  if (!log) return;
  if (forceBottom) M.chatPinned = true;
  if (M.chatPinned !== false) {
    log.scrollTop = log.scrollHeight;
    M.chatScrollTop = log.scrollTop;
    requestAnimationFrame(() => {
      const el = $('mapChatLog');
      if (el && M.chatPinned !== false) {
        el.scrollTop = el.scrollHeight;
        M.chatScrollTop = el.scrollTop;
      }
    });
  } else {
    log.scrollTop = Math.max(0, Math.min(log.scrollHeight, toInt(M.chatScrollTop, 0)));
  }
}
function journalFaceCtx() {
  return {
    gm: canControl(),
    esc,
    chars: campChars(),
    actors: M.index?.actors || [],
    handouts: M.index?.handouts || [],
    sections: sectionsState(),
    players: campUsers(),
    query: M.jrnQuery || '',
    portrait,
    image: (id) => M.images.get(id) || '',
    charImage: (id) => M.index?.charImages?.[id] || '',
    own: (id) => Boolean(effectiveActorLow() && low(getCharOwner(id)) === effectiveActorLow()),
    ownerOf: (id) => getCharOwner(id) || '',
    isEnemy: (id) => isEnemySheet(id),
    getPerm: (kind, id) => getTokenPerm(kind, id),
    canCtrlChar: (id) => canUserControlChar(id),
    canCtrlActor: (id) => canUserControlActor(id),
    canEditChar: (id) => canViewManageChar(id),
    secEdit: canControl() ? M.secEdit : '',
    activeTokOpt: M.tokOpt ? `${M.tokOpt.kind}:${M.tokOpt.id}` : ''
  };
}
function updateJournalTreeOnly() {
  const tree = $('mapJrnTree');
  if (!tree) return;
  tree.innerHTML = journalTreeMarkup(journalFaceCtx());
  const searchWrap = tree.closest('.map-jrn')?.querySelector('.map-jrn-search');
  if (searchWrap) {
    let clr = searchWrap.querySelector('.map-jrn-search-clr');
    if (M.jrnQuery) {
      if (!clr) {
        searchWrap.insertAdjacentHTML('beforeend', `<button type="button" class="map-jrn-search-clr" data-map="jrn-search-clear" aria-label="Suche leeren" title="Suche leeren">${stIcon('close', 'w-3 h-3')}</button>`);
      }
    } else if (clr) {
      clr.remove();
    }
  }
}
function fillSide() {
  const side = $('mapSide');
  if (!side) return;
  const prev = $('mapSideBody');
  const prevLog = $('mapChatLog');
  if (prevLog) {
    M.chatPinned = (prevLog.scrollHeight - prevLog.scrollTop - prevLog.clientHeight) <= 18;
    M.chatScrollTop = prevLog.scrollTop;
  }
  const top = prev ? prev.scrollTop : (M.sideScroll || 0);
  const active = document.activeElement;
  if (active && prev?.contains(active) && active.matches('input,textarea')) return;
  side.classList.toggle('open', M.charsOpen);
  mount?.querySelector('.map-body')?.classList.toggle('side-open', M.charsOpen);
  const g = gridSpec();
  const maps = M.index?.maps || [];
  const current = maps.find((m) => m.id === M.mapId);
  const objects = [];
  const take = (layer) => {
    const bag = layerDoc(layer);
    if (!bag) return;
    (bag.tokens || []).forEach((t) => objects.push({ id: t.id, layer, label: t.label || 'Token', z: toInt(t.z, 1) }));
    (bag.shapes || []).forEach((t) => objects.push({ id: t.id, layer, label: t.kind === 'circle' ? 'Kreis' : 'Quadrat', z: toInt(t.z, 0) }));
    (bag.texts || []).forEach((t) => objects.push({ id: t.id, layer, label: t.text || 'Text', z: toInt(t.z, 0) }));
    (bag.images || []).forEach((t) => objects.push({ id: t.id, layer, label: 'Bild', z: toInt(t.z, 0) }));
    (bag.strokes || []).forEach((t) => objects.push({ id: t.id, layer, label: 'Strich', z: toInt(t.z, 0) }));
  };
  take('map'); take('play'); if (canControl()) take('gm');
  const html = sideMarkup({
     gm: canControl(),
     chat: !M.offline && Boolean(CLOUD.currentUser),
     watch: !M.offline && Boolean(CLOUD.currentUser || CLOUD.isAdmin),
     watchBody: watchSideHtml(),
     watchBadge: getWatchTabBadge(),
     chatBody: chatHtml({ esc, speakers: chatSpeakers(), speaker: M.speaker || '', diceOn: diceFeedOn(), msgs: M.chat || [], me: effectiveActorLow(), canControl: canControl(), readOnlyChat: isTablePlayerView(), menuId: M.chatMenuId || '', playerColors: allPlayerColorsMap() }),
     options: optionsHtml({
       esc,
       palettes: schemeList(),
       scheme: M.scheme || '',
       accent: accentColor(),
       diceOn: diceFeedOn(),
       rtcEnabled: readMapUi('rtc', '1') !== '0',
       rtcStats: getRtcStats(),
       live: !M.offline,
       canExport: Boolean(M.offline || canControl()),
       isRealController: isRealController(),
       playerView: Boolean(M.playerView),
       playerViewTarget: M.playerViewTarget,
       players: campUsers(),
       isFullscreen: Boolean(typeof document !== 'undefined' && document.fullscreenElement)
     }),
     playerView: Boolean(M.playerView),
     opts: Boolean(M.optsOpen),
    sideTab: M.sideTab,
    open: M.charsOpen,
    esc,
    chars: charListMarkup(journalFaceCtx()),
    gallery: buildGallerySidebarHtml(),
    maps: mapSettingsMarkup({
      esc,
      mapId: M.mapId,
      activeMapId: M.index?.activeMapId || '',
      mapList: M.index?.maps || [],
      settings: { name: current?.name || '', gridOn: Boolean(M.scene?.settings?.gridOn), meters: g.meters, cols: g.cols, rows: g.rows, bg: g.bg, outerBg: g.outerBg, grid: g.grid, fowMode: fowModeNow(), fowDimOpacity: fowDimOpacityNow(), active: M.index?.activeMapId === M.mapId },
      users: campUsers(),
      playerMaps: M.index?.playerMaps || {},
      resColors: M.index?.resColors || {},
      fallback: { lp: '#f43f5e', mlp: '#818cf8', ap: '#fbbf24', map: '#38bdf8', cres: '#34d399' },
      objects: objects.sort((a, b) => b.z - a.z),
      objOpen: Boolean(M.objOpen),
      selectedId: M.selectedId
    })
  });
  if (side.dataset.sig === html) return;
  const openDetails = new Set([...side.querySelectorAll('.map-person[data-sec-item] > details.map-more[open]')].map((d) => d.parentElement?.dataset?.secItem).filter(Boolean));
  const watchPermsWasOpen = Boolean(side.querySelector('details.wt-side-perms[open]'));
  side.dataset.sig = html;
  side.innerHTML = html;
  if (openDetails.size) {
    side.querySelectorAll('.map-person[data-sec-item] > details.map-more').forEach((d) => {
      if (openDetails.has(d.parentElement?.dataset?.secItem)) d.open = true;
    });
  }
  if (watchPermsWasOpen) {
    const wp = side.querySelector('details.wt-side-perms');
    if (wp) wp.open = true;
  }
  const body = $('mapSideBody');
  if (body) body.scrollTop = top;
  M.sideScroll = top;
  if (M.sideTab === 'chat' && !M.optsOpen) syncChatScroll(false);
}
function playerFace(user) {
  const chars = campChars().filter((ch) => low(getCharOwner(ch.id)) === low(user) && !isEnemySheet(ch.id));
  const ch = chars[0];
  const name = ch?.name || user;
  const letter = String(name || '?').slice(0, 1).toUpperCase();
  if (!ch) return { user, name, img: '', letter };
  const over = M.index?.charImages?.[ch.id];
  return { user, name, img: (over && M.images.get(over)) || portrait(ch.id) || '', letter };
}
function mapOfUser(user) {
  const id = M.index?.playerMaps?.[low(user)];
  const maps = M.index?.maps || [];
  if (id && maps.some((m) => m.id === id)) return id;
  return M.index?.activeMapId || M.mapId || '';
}
function sceneObjects() {
  const objects = [];
  const take = (layer) => {
    const bag = layerDoc(layer);
    if (!bag) return;
    (bag.tokens || []).forEach((t) => objects.push({ id: t.id, layer, label: t.label || 'Token', z: toInt(t.z, 0) }));
    (bag.shapes || []).forEach((t) => objects.push({ id: t.id, layer, label: t.kind === 'circle' ? 'Kreis' : (t.kind === 'polygon' ? 'Polygon' : 'Quadrat'), z: toInt(t.z, 0) }));
    (bag.texts || []).forEach((t) => objects.push({ id: t.id, layer, label: t.text || 'Text', z: toInt(t.z, 0) }));
    (bag.images || []).forEach((t) => objects.push({ id: t.id, layer, label: 'Bild', z: toInt(t.z, 0) }));
    (bag.strokes || []).forEach((t) => objects.push({ id: t.id, layer, label: 'Strich', z: toInt(t.z, 0) }));
  };
  take('map'); take('play'); if (canControl()) take('gm');
  return objects.sort((a, b) => b.z - a.z);
}
function isMapWithoutPlayers() {
  if (!canControl() || !M.mapId || !M.scene || M.offline) return false;
  const users = campUsers();
  if (users.length) return !users.some((u) => mapOfUser(u) === M.mapId);
  return Boolean(M.index?.activeMapId && M.index.activeMapId !== M.mapId);
}
function syncInactive() {
  const show = isMapWithoutPlayers();
  const el = mount?.querySelector('.map-inactive');
  if (show && !el) {
    const anchor = $('mapDeck') || mount?.querySelector('.map-top');
    if (anchor) anchor.insertAdjacentHTML('afterend', '<div class="map-banner map-inactive">Auf dieser Karte befinden sich derzeit keine Spieler.</div>');
  } else if (!show && el) {
    el.remove();
  }
}
function mapFoldersList() {
  return Array.isArray(M.index?.mapFolders) ? M.index.mapFolders : [];
}
function isFolderDescendant(folders, candidateId, ancestorId) {
  if (!candidateId || !ancestorId) return false;
  if (candidateId === ancestorId) return true;
  const byId = new Map((folders || []).map((f) => [f.id, f]));
  let cur = byId.get(candidateId)?.parentId || '';
  const seen = new Set([candidateId]);
  while (cur && byId.has(cur) && !seen.has(cur)) {
    if (cur === ancestorId) return true;
    seen.add(cur);
    cur = byId.get(cur)?.parentId || '';
  }
  return false;
}
function buildFolderMeta(folders, maps) {
  const byId = new Map((folders || []).map((f) => [f.id, f]));
  const kidsOf = new Map();
  const rootFolders = [];
  (folders || []).forEach((f) => {
    const pid = (f.parentId && byId.has(f.parentId) && f.parentId !== f.id) ? f.parentId : '';
    if (!pid) rootFolders.push(f);
    else (kidsOf.get(pid) || (kidsOf.set(pid, []), kidsOf.get(pid))).push(f);
  });
  const directCount = new Map();
  (maps || []).forEach((m) => {
    const fid = (m?.folderId && byId.has(m.folderId)) ? m.folderId : '';
    directCount.set(fid, (directCount.get(fid) || 0) + 1);
  });
  const totalCache = new Map();
  const calcTotal = (fid) => {
    if (totalCache.has(fid)) return totalCache.get(fid);
    let sum = directCount.get(fid) || 0;
    (kidsOf.get(fid) || []).forEach((k) => { sum += calcTotal(k.id); });
    totalCache.set(fid, sum);
    return sum;
  };
  const folderTree = [];
  const folderOptions = [];
  const walk = (list, depth, visible) => {
    list.forEach((f) => {
      const kids = kidsOf.get(f.id) || [];
      const open = f.open !== false;
      const prefix = depth ? `${'↳ '.repeat(depth)}` : '';
      folderOptions.push({ id: f.id, label: `${prefix}${f.name}` });
      if (visible) {
        folderTree.push({
          id: f.id,
          name: f.name,
          parentId: f.parentId || '',
          depth,
          open,
          hasKids: kids.length > 0,
          count: directCount.get(f.id) || 0,
          totalCount: calcTotal(f.id)
        });
      }
      if (kids.length) walk(kids, depth + 1, visible && open);
    });
  };
  walk(rootFolders, 0, true);
  return { folderTree, folderOptions, rootCount: directCount.get('') || 0, totalCount: (maps || []).length, byId };
}
function buildBreadcrumbs(byId, selectedFolder) {
  if (selectedFolder === '__all__') return [{ id: '__all__', label: 'Alle Karten' }];
  const trail = [];
  let cur = selectedFolder;
  const seen = new Set();
  while (cur && byId.has(cur) && !seen.has(cur)) {
    seen.add(cur);
    const f = byId.get(cur);
    trail.unshift({ id: f.id, label: f.name });
    cur = f.parentId || '';
  }
  return [{ id: '', label: 'Hauptebene' }, ...trail];
}
function commitMapLayout({ mapOrder, mapFolders, mapFolderIds } = {}) {
  if (!canControl() || !M.index) return Promise.resolve(null);
  const folders = Array.isArray(mapFolders) ? mapFolders.map((f) => ({ id: f.id, name: f.name, parentId: f.parentId || '', open: f.open !== false })) : mapFoldersList();
  const valid = new Set(folders.map((f) => f.id));
  M.index.mapFolders = folders;
  if (mapFolderIds && typeof mapFolderIds === 'object') {
    (M.index.maps || []).forEach((m) => {
      if (!m || !m.id) return;
      if (Object.prototype.hasOwnProperty.call(mapFolderIds, m.id)) {
        const fid = String(mapFolderIds[m.id] || '');
        if (fid && valid.has(fid)) m.folderId = fid;
        else m.folderId = '';
      }
    });
  }
  (M.index.maps || []).forEach((m) => { if (m && m.folderId && !valid.has(m.folderId)) m.folderId = ''; });
  if (Array.isArray(mapOrder) && mapOrder.length) {
    const byId = new Map((M.index.maps || []).filter((m) => m && m.id).map((m) => [m.id, m]));
    const next = [];
    mapOrder.forEach((id) => { const h = byId.get(id); if (h) { next.push(h); byId.delete(id); } });
    byId.forEach((m) => next.push(m));
    M.index.maps = next;
  }
  const deck = $('mapDeck');
  if (deck) deck.dataset.sig = '';
  const dlg = $('mapGearDlg');
  if (dlg) dlg.dataset.sig = '';
  fillDeck();
  fillGear();
  const payload = { kind: 'setMapLayout', mapFolders: folders };
  if (Array.isArray(mapOrder) && mapOrder.length) payload.mapOrder = mapOrder;
  if (mapFolderIds && typeof mapFolderIds === 'object') payload.mapFolderIds = mapFolderIds;
  return commitIndex(payload).then((data) => {
    if (!data) { reload({ quiet: true }); return null; }
    fillDeck();
    fillGear();
    return data;
  });
}
function reorderMapCard(dragId, targetId, after) {
  if (!dragId || !targetId || dragId === targetId || !M.index) return;
  const maps = M.index.maps || [];
  const src = maps.find((m) => m && m.id === dragId);
  const dst = maps.find((m) => m && m.id === targetId);
  if (!src || !dst) return;
  const order = maps.map((m) => m.id).filter((id) => id !== dragId);
  const idx = order.indexOf(targetId);
  if (idx < 0) return;
  order.splice(after ? idx + 1 : idx, 0, dragId);
  const targetFolder = dst.folderId || '';
  const folderPatch = (src.folderId || '') !== targetFolder ? { [dragId]: targetFolder } : undefined;
  commitMapLayout({ mapOrder: order, mapFolderIds: folderPatch });
}
function moveMapToFolder(mapId, folderId) {
  if (!mapId || !M.index) return;
  const fid = String(folderId || '');
  const src = (M.index.maps || []).find((m) => m && m.id === mapId);
  if (!src) return;
  if ((src.folderId || '') === fid) return;
  commitMapLayout({ mapFolderIds: { [mapId]: fid } }).then((res) => {
    if (res?.ok) {
      const fName = fid ? (mapFoldersList().find((f) => f.id === fid)?.name || 'Ordner') : 'Hauptebene';
      toast(`„${src.name || 'Karte'}“ nach ${fName} verschoben.`);
    }
  });
}
function reorderOrNestFolder(dragId, targetId, mode) {
  if (!dragId || !M.index) return;
  const folders = mapFoldersList().map((f) => ({ ...f }));
  const src = folders.find((f) => f.id === dragId);
  if (!src) return;
  if (mode === 'into') {
    const destId = String(targetId || '');
    if (destId === dragId || (destId && isFolderDescendant(folders, destId, dragId))) {
      toast('Ein Ordner kann nicht in sich selbst verschoben werden.');
      return;
    }
    if ((src.parentId || '') === destId) return;
    src.parentId = destId;
    if (destId) {
      const parent = folders.find((f) => f.id === destId);
      if (parent) parent.open = true;
    }
    commitMapLayout({ mapFolders: folders });
    return;
  }
  if (!targetId || dragId === targetId) return;
  const dst = folders.find((f) => f.id === targetId);
  if (!dst) return;
  const newParent = dst.parentId || '';
  if (newParent === dragId || (newParent && isFolderDescendant(folders, newParent, dragId))) {
    toast('Ungültige Ordner-Verschachtelung.');
    return;
  }
  const without = folders.filter((f) => f.id !== dragId);
  const idx = without.findIndex((f) => f.id === targetId);
  if (idx < 0) return;
  src.parentId = newParent;
  without.splice(mode === 'after' ? idx + 1 : idx, 0, src);
  commitMapLayout({ mapFolders: without });
}
function saveMapFolderName(folderId, rawName) {
  const name = String(rawName || '').trim().slice(0, 40);
  M.mfldEdit = '';
  if (!name) { fillDeck(); return; }
  const folders = mapFoldersList().map((f) => f.id === folderId ? { ...f, name } : { ...f });
  commitMapLayout({ mapFolders: folders });
}
function deleteMapFolder(folderId) {
  if (!folderId || !M.index) return;
  const folders = mapFoldersList();
  const target = folders.find((f) => f.id === folderId);
  if (!target) return;
  const parentId = target.parentId || '';
  const nextFolders = folders
    .filter((f) => f.id !== folderId)
    .map((f) => f.parentId === folderId ? { ...f, parentId } : { ...f });
  const mapFolderIds = {};
  let movedMaps = 0;
  (M.index.maps || []).forEach((m) => {
    if (m && m.folderId === folderId) {
      mapFolderIds[m.id] = parentId;
      movedMaps += 1;
    }
  });
  M.mfldDelArm = '';
  if (M.deckFolder === folderId) M.deckFolder = parentId;
  if (!nextFolders.length && M.deckFolder === '__all__') M.deckFolder = '';
  commitMapLayout({ mapFolders: nextFolders, mapFolderIds }).then((res) => {
    if (res?.ok) {
      const destName = parentId ? (nextFolders.find((f) => f.id === parentId)?.name || 'übergeordneten Ordner') : 'die Hauptebene';
      toast(movedMaps
        ? `Ordner gelöscht – ${movedMaps} ${movedMaps === 1 ? 'Karte wurde' : 'Karten wurden'} sicher in ${destName} verschoben.`
        : 'Ordner gelöscht.');
    }
  });
}
async function duplicateMap(mapId) {
  if (!canControl() || !mapId) return;
  const src = (M.index?.maps || []).find((m) => m && m.id === mapId);
  if (!src) return;
  const nid = newId('map_');
  const data = await commitIndex({ kind: 'duplicateMap', mapId, newId: nid, name: `${src.name || 'Karte'} (Kopie)` });
  if (!data) return;
  M.deckOpen = true;
  const deck = $('mapDeck');
  if (deck) deck.dataset.sig = '';
  fillDeck();
  fillGear();
  toast(`Karte „${src.name || 'Karte'}“ dupliziert.`);
}
function mapCompactLayout() {
  try {
    return window.matchMedia('(max-width: 800px), ((max-height: 540px) and (max-width: 1023px)), ((max-height: 540px) and (pointer: coarse))').matches;
  } catch (e) {
    return window.innerWidth <= 800;
  }
}
function watchMapDialogs() {
  ['mapGearDlg', 'mapMarkerDlg', 'mapTokOptDlg', 'mapGalDlg', 'mapHandoutDlg', 'mapImportDlg'].forEach((id) => {
    const dlg = document.getElementById(id);
    if (!dlg || dlg.dataset.focusWatch) return;
    dlg.dataset.focusWatch = '1';
    let returnEl = null;
    new MutationObserver(() => {
      if (!dlg.hidden) {
        const ae = document.activeElement;
        if (!returnEl && ae && ae !== document.body && !dlg.contains(ae)) returnEl = ae;
        if (!dlg.contains(document.activeElement)) {
          const focusEl = dlg.querySelector('button,input,select,textarea,a[href]');
          if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (err) {} }
        }
      } else if (returnEl) {
        const el = returnEl;
        returnEl = null;
        if (el.isConnected) { try { el.focus({ preventScroll: true }); } catch (err) {} }
      }
    }).observe(dlg, { attributes: true, attributeFilter: ['hidden'] });
  });
}
function deckHeightBounds(deck) {
  const vh = window.innerHeight || 720;
  const top = deck ? Math.max(0, Math.round(deck.getBoundingClientRect().top)) : 56;
  const avail = Math.max(180, vh - top - 12);
  const maxH = Math.min(avail, Math.max(240, Math.round(vh * 0.88)));
  let chromeH = 0;
  if (deck) {
    const head = deck.querySelector('.map-deck-head');
    const resizer = deck.querySelector('.map-deck-resizer');
    chromeH = (head?.offsetHeight || 0) + (resizer?.offsetHeight || 0);
  }
  const compact = mapCompactLayout();
  const minSplit = compact ? 160 : 150;
  const minH = Math.min(maxH, Math.max(220, chromeH > 0 ? chromeH + minSplit : 240));
  const closeH = Math.min(120, Math.max(68, Math.round(minH * 0.45)));
  return { minH, maxH, closeH };
}
function applyDeckHeight() {
  const deck = $('mapDeck');
  if (!deck) return;
  if (!M.deckOpen) {
    deck.style.height = '';
    deck.style.maxHeight = '';
    return;
  }
  const { minH, maxH } = deckHeightBounds(deck);
  if (M.deckHeight > 0) {
    const h = clamp(Math.round(M.deckHeight), minH, maxH);
    if (M.deckHeight < minH) {
      M.deckHeight = h;
      safeStorageSet('mapDeckHeight', String(h));
    }
    deck.style.height = h + 'px';
    deck.style.maxHeight = h + 'px';
  } else {
    deck.style.height = '';
    deck.style.maxHeight = '';
  }
}
function fillDeck() {
  const deck = $('mapDeck');
  if (!deck || !canControl()) return;
  deck.classList.toggle('open', Boolean(M.deckOpen));
  applyDeckHeight();
  const active = document.activeElement;
  if (active && deck.contains(active) && active.matches('input:not([type="range"]),textarea,select')) return;
  const maps = M.index?.maps || [];
  const folders = mapFoldersList();
  const meta = buildFolderMeta(folders, maps);
  if (M.deckFolder === '__all__' && !folders.length) M.deckFolder = '';
  if (M.deckFolder && M.deckFolder !== '__all__' && !meta.byId.has(M.deckFolder)) M.deckFolder = '';
  const visibleMaps = M.deckFolder === '__all__'
    ? maps
    : maps.filter((m) => ((m?.folderId && meta.byId.has(m.folderId)) ? m.folderId : '') === (M.deckFolder || ''));
  const players = campUsers().map(playerFace);
  const badges = {};
  players.forEach((p) => {
    const id = mapOfUser(p.user);
    if (!id) return;
    (badges[id] = badges[id] || []).push(p);
  });
  const allMap = players.length ? maps.find((m) => (badges[m.id] || []).length === players.length) : null;
  const validMapIds = new Set(maps.map((m) => m && m.id).filter(Boolean));
  if (M.deckSelectedIds instanceof Set && M.deckSelectedIds.size) {
    for (const sid of [...M.deckSelectedIds]) {
      if (!validMapIds.has(sid)) M.deckSelectedIds.delete(sid);
    }
  }
  const gearOn = Boolean(M.deckGear && M.deckGear === M.mapId);
  const html = deckMarkup({
    gm: true,
    esc,
    maps: visibleMaps,
    allFolders: folders,
    folderTree: meta.folderTree,
    rootCount: meta.rootCount,
    totalCount: meta.totalCount,
    selectedFolder: M.deckFolder || '',
    editingFolderId: M.mfldEdit || '',
    delArmFolderId: M.mfldDelArm || '',
    breadcrumbs: buildBreadcrumbs(meta.byId, M.deckFolder || ''),
    mapId: M.mapId,
    activeMapId: M.index?.activeMapId || '',
    image: (id) => M.images.get(id) || '',
    players,
    badges,
    allOn: allMap?.id || '',
    arm: M.deckArm || '',
    gearId: gearOn ? M.deckGear : '',
    thumbSize: M.deckThumbSize || 168,
    playersOpen: Boolean(M.deckPlayersOpen),
    selectMode: Boolean(M.deckSelectMode),
    selectedIds: M.deckSelectedIds,
    bulkBusy: Boolean(M.deckBulkBusy),
    bulkStatus: M.deckBulkStatus || ''
  });
  if (deck.dataset.sig === html) return;
  deck.dataset.sig = html;
  deck.innerHTML = html;
  applyDeckHeight();
}
function fillMapImportDlg() {
  const dlg = $('mapImportDlg');
  if (!dlg) return;
  if (!M.mapImportOpen || (!canControl() && !M.offline)) {
    dlg.hidden = true;
    dlg.innerHTML = '';
    dlg.dataset.sig = '';
    return;
  }
  const active = document.activeElement;
  if (active && dlg.contains(active) && active.matches('input[data-map-imp-name]')) return;
  const folders = mapFoldersList();
  const meta = buildFolderMeta(folders, M.index?.maps || []);
  const hasExportFolders = Array.isArray(M.mapImportFolders) && M.mapImportFolders.length > 0;
  const html = mapImportModalMarkup({
    esc,
    items: M.mapImportItems || [],
    busy: Boolean(M.mapImportBusy),
    status: M.mapImportStatus || '',
    error: M.mapImportError || '',
    hasExportFolders,
    targetFolder: M.mapImportTargetFolder,
    folderOptions: meta.folderOptions || []
  });
  dlg.hidden = false;
  if (dlg.dataset.sig === html) return;
  dlg.dataset.sig = html;
  dlg.innerHTML = html;
}
function mapPresenceActor() {
  return String(CLOUD.currentUser || (CLOUD.isAdmin ? 'Admin' : '')).trim().slice(0, 48);
}
function applyServerPresence(list) {
  if (!Array.isArray(list)) return;
  const now = Date.now();
  const nextKeys = new Set();
  list.forEach((item) => {
    const key = low(item?.key || item?.user);
    const user = String(item?.user || key).trim();
    if (!key || !user) return;
    nextKeys.add(key);
    const prev = presenceMap.get(key);
    const tabs = prev?.tabs instanceof Map ? prev.tabs : new Map();
    const at = Math.max(toInt(item?.at, now), prev?.at || 0);
    presenceMap.set(key, { key, user, at, tabs });
  });
  // Entferne Einträge, die vom Server nicht mehr als online gemeldet wurden und lokal nicht in den letzten 8s live geupdated wurden
  for (const [k, rec] of presenceMap.entries()) {
    if (!nextKeys.has(k) && now - (rec?.at || 0) > 8000) presenceMap.delete(k);
  }
}
function applyLivePresenceEvent(msg) {
  const user = String(msg?.user || '').trim();
  const key = low(user);
  if (!key) return;
  const tabId = String(msg?.tabId || msg?.senderTabId || 'tab').trim();
  const op = String(msg?.op || 'ping');
  const now = Date.now();
  if (op === 'leave') {
    const rec = presenceMap.get(key);
    if (rec) {
      if (rec.tabs instanceof Map) {
        rec.tabs.delete(tabId);
        if (!rec.tabs.size) presenceMap.delete(key);
      } else {
        presenceMap.delete(key);
      }
    }
  } else {
    const rec = presenceMap.get(key) || { key, user, at: now, tabs: new Map() };
    rec.user = user;
    rec.at = now;
    if (!(rec.tabs instanceof Map)) rec.tabs = new Map();
    rec.tabs.set(tabId, now);
    presenceMap.set(key, rec);
    if (tabId !== LIVE_TAB_ID) syncMapRtcRoom();
  }
  fillPresence();
}
function countRemotePresenceTabs() {
  const now = Date.now();
  const meKey = low(mapPresenceActor());
  let count = 0;
  for (const [k, rec] of presenceMap.entries()) {
    if (!rec) continue;
    let tabCount = 0;
    if (rec.tabs instanceof Map) {
      for (const [tid, ts] of rec.tabs.entries()) {
        if (tid !== LIVE_TAB_ID && now - ts <= MAP_PRESENCE_TTL_MS) tabCount++;
      }
    }
    if (tabCount > 0) {
      count += tabCount;
    } else if (k !== meKey && now - (rec.at || 0) <= MAP_PRESENCE_TTL_MS) {
      count += 1;
    }
  }
  return count;
}
function activePresenceList() {
  const now = Date.now();
  const meKey = low(mapPresenceActor());
  const out = [];
  for (const [k, rec] of presenceMap.entries()) {
    if (!rec) { presenceMap.delete(k); continue; }
    let latest = 0;
    if (rec.tabs instanceof Map && rec.tabs.size) {
      for (const [tid, ts] of rec.tabs.entries()) {
        if (now - ts > MAP_PRESENCE_TTL_MS) rec.tabs.delete(tid);
        else if (ts > latest) latest = ts;
      }
    }
    const at = Math.max(latest, rec.at || 0);
    if (!at || now - at > MAP_PRESENCE_TTL_MS) { presenceMap.delete(k); continue; }
    const face = playerFace(rec.user || k);
    const isMe = Boolean(meKey && k === meKey);
    out.push({ key: k, user: rec.user || face.name || k, img: face.img, letter: face.letter, color: playerColorFor(rec.user || k, isMe), isMe, at });
  }
  out.sort((a, b) => (a.isMe === b.isMe ? String(a.user).localeCompare(String(b.user), 'de') : (a.isMe ? 1 : -1)));
  return out;
}
function fillPresence() {
  const host = $('mapPresence');
  if (!host) return;
  if (M.offline || !M.campId) { host.hidden = true; host.innerHTML = ''; return; }
  const list = activePresenceList();
  host.hidden = false;
  const avaHtml = (p) => p.img
    ? `<img class="map-pres-ava" src="${esc(p.img)}" alt="" draggable="false">`
    : `<span class="map-pres-ava map-pres-init" aria-hidden="true">${esc(p.letter)}</span>`;
  const dotHtml = (p) => p.color ? `<span class="map-pres-col-dot" style="background:${esc(p.color)}" aria-hidden="true"></span>` : '';
  const pcStyle = (p) => p.color ? ` style="--pc:${esc(p.color)}"` : '';
  const chipHtml = (p) => `<span class="map-pres-chip ${p.isMe ? 'me' : ''}"${pcStyle(p)} title="${esc(p.user)}${p.isMe ? ' (Du)' : ''} hat die Kampagnenkarte geöffnet">${avaHtml(p)}${dotHtml(p)}<span class="map-pres-name">${esc(p.user)}${p.isMe ? ' <small>(Du)</small>' : ''}</span></span>`;
  const maxInline = 4;
  const shown = list.slice(0, maxInline).map(chipHtml).join('');
  const extraCnt = Math.max(0, list.length - maxInline);
  const allRows = list.length
    ? list.map((p) => `<div class="map-pres-row ${p.isMe ? 'me' : ''}"${pcStyle(p)}>${avaHtml(p)}${dotHtml(p)}<span class="map-pres-rname">${esc(p.user)}${p.isMe ? ' <small>(Du)</small>' : ''}</span></div>`).join('')
    : '<p class="map-note">Niemand sonst aktiv.</p>';
  const popHtml = M.presenceOpen
    ? `<div class="map-pres-pop" role="dialog" aria-label="Aktive Spieler auf der Kampagnenkarte"><div class="map-pres-pop-head"><span>Auf der Kampagnenkarte (${list.length})</span><button type="button" class="map-pres-pop-x" data-map="presence-toggle" aria-label="Schließen">${stIcon('close', 'w-3.5 h-3.5')}</button></div><div class="map-pres-pop-list">${allRows}</div></div>`
    : '';
  const cntLabel = list.length === 1 ? '1 Online' : `${list.length} Online`;
  const html = `${popHtml}<div class="map-pres-bar">
    <button type="button" class="map-pres-pill" data-map="presence-toggle" aria-expanded="${M.presenceOpen ? 'true' : 'false'}" title="Spieler auf dieser Kampagnenkarte anzeigen">
      <span class="map-pres-dot" aria-hidden="true"></span>
      <span class="map-pres-cnt">${esc(cntLabel)}</span>
    </button>
    <div class="map-pres-desk-list">${shown || '<span class="map-pres-empty">Nur du online</span>'}${extraCnt > 0 ? `<button type="button" class="map-pres-more" data-map="presence-toggle" aria-expanded="${M.presenceOpen ? 'true' : 'false'}">+${extraCnt}</button>` : ''}</div>
  </div>`;
  if (host.dataset.sig === html) return;
  host.dataset.sig = html;
  host.innerHTML = html;
}
async function sendMapPresence(op = 'ping', { keepalive = false } = {}) {
  if (M.offline || !M.campId) return;
  const actor = mapPresenceActor();
  if (!actor && op !== 'get') return;
  if (actor && (op === 'ping' || op === 'leave')) {
    if (op === 'ping') {
      const key = low(actor);
      const now = Date.now();
      const rec = presenceMap.get(key) || { key, user: actor, at: now, tabs: new Map() };
      rec.user = actor;
      rec.at = now;
      rec.tabs.set(LIVE_TAB_ID, now);
      presenceMap.set(key, rec);
      fillPresence();
    }
    sendLiveBroadcast({ type: 'map_presence', campaignId: M.campId, user: actor, tabId: LIVE_TAB_ID, op, tsMs: Date.now(), senderTabId: LIVE_TAB_ID });
  }
  const payload = JSON.stringify({ action: 'presence', op, tabId: LIVE_TAB_ID, campId: M.campId });
  try {
    if (keepalive) {
      fetch(endpoint(), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {});
      return;
    }
    const res = await fetch(endpoint(), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: payload });
    const data = await res.json().catch(() => null);
    if (data?.ok && Array.isArray(data.presence)) {
      applyServerPresence(data.presence);
      fillPresence();
    }
  } catch (e) {}
}
function fillGear({ force = false } = {}) {
  const dlg = $('mapGearDlg');
  if (!dlg) return;
  const open = Boolean(canControl() && M.deckGear && M.deckGear === M.mapId && M.scene);
  if (!open) {
    dlg.hidden = true;
    dlg.innerHTML = '';
    dlg.dataset.sig = '';
    M.objOpen = false;
    M.gearScroll = 0;
    return;
  }
  const active = document.activeElement;
  if (!force && active && dlg.contains(active) && active.matches('input,textarea,select')) return;
  const maps = M.index?.maps || [];
  const folders = mapFoldersList();
  const meta = buildFolderMeta(folders, maps);
  const current = maps.find((m) => m.id === M.mapId);
  const g = gridSpec();
  const curFid = (current?.folderId && meta.byId.has(current.folderId)) ? current.folderId : '';
  const html = `<div class="map-gear-head"><h2>${esc(current?.name || 'Karte')}</h2><button type="button" class="btn map-marker-x" data-map="gear-close" aria-label="Schließen">${stIcon('close', 'w-4 h-4')}</button></div><div class="map-gear-body">${mapSettingsMarkup({
    esc,
    settings: { name: current?.name || '', gridOn: Boolean(M.scene?.settings?.gridOn), meters: g.meters, cols: g.cols, rows: g.rows, bg: g.bg, outerBg: g.outerBg, grid: g.grid, fowMode: fowModeNow(), fowDimOpacity: fowDimOpacityNow() },
    resColors: M.index?.resColors || {},
    fallback: { lp: '#f43f5e', mlp: '#818cf8', ap: '#fbbf24', map: '#38bdf8' },
    objects: sceneObjects(),
    objOpen: Boolean(M.objOpen),
    selectedId: M.selectedId,
    thumb: current?.thumbId ? (M.images.get(current.thumbId) || '') : '',
    folderOptions: meta.folderOptions,
    currentFolderId: curFid
  })}</div>`;
  if (!force && dlg.dataset.sig === html && !dlg.hidden) return;
  const prevBody = dlg.querySelector('.map-gear-body');
  const savedScroll = prevBody ? prevBody.scrollTop : (M.gearScroll || 0);
  dlg.dataset.sig = html;
  dlg.hidden = false;
  dlg.innerHTML = html;
  const nextBody = dlg.querySelector('.map-gear-body');
  if (nextBody) {
    nextBody.scrollTop = savedScroll;
    M.gearScroll = savedScroll;
  }
}
function fillTokOptDlg({ force = false } = {}) {
  const dlg = $('mapTokOptDlg');
  if (!dlg) return;
  const ref = M.tokOpt;
  if (!ref || !ref.id) {
    dlg.hidden = true;
    dlg.innerHTML = '';
    dlg.dataset.sig = '';
    M.tokOptScroll = 0;
    return;
  }
  const active = document.activeElement;
  if (!force && active && dlg.contains(active) && active.matches('input[type="text"],input:not([type]),textarea')) return;
  const kind = ref.kind === 'actor' ? 'actor' : 'char';
  let data = null;
  if (kind === 'char') {
    const ch = campChars().find((x) => x.id === ref.id);
    const mine = canControl() || (ch && Boolean(effectiveActorLow()) && low(getCharOwner(ch.id)) === effectiveActorLow());
    if (!ch || !mine) { M.tokOpt = null; fillTokOptDlg(); return; }
    const isEnemy = isEnemySheet(ch.id);
    const editable = canViewManageChar(ch.id);
    const imgId = M.index?.charImages?.[ch.id] || '';
    data = {
      esc,
      gm: canControl(),
      kind: 'char',
      id: ch.id,
      name: ch.name || 'Charakter',
      img: imgId ? (M.images.get(imgId) || '') : portrait(ch.id),
      isEnemy,
      ownerName: getCharOwner(ch.id) || '',
      editable,
      href: (!isEnemy || canControl()) ? `?char=${encodeURIComponent(ch.id)}${editable ? '' : '&view=1'}` : '',
      sections: sectionsState(),
      players: campUsers(),
      perm: getTokenPerm('char', ch.id),
      defaultUnlinked: Boolean(M.index?.tokenDefaults?.[ch.id]?.unlinked),
      delArmed: false
    };
  } else {
    const a = (M.index?.actors || []).find((x) => x && x.id === ref.id);
    if (!a || !canControl()) { M.tokOpt = null; fillTokOptDlg(); return; }
    data = {
      esc,
      gm: true,
      kind: 'actor',
      id: a.id,
      name: a.name || 'Token',
      img: a.imgId ? (M.images.get(a.imgId) || '') : '',
      isEnemy: false,
      ownerName: '',
      href: '',
      sections: sectionsState(),
      players: campUsers(),
      perm: getTokenPerm('actor', a.id),
      delArmed: M.actorDelArm === a.id
    };
  }
  const html = tokenOptionsMarkup(data);
  if (!force && dlg.dataset.sig === html && !dlg.hidden) return;
  const prevBody = dlg.querySelector('.map-tok-dlg-body');
  const savedScroll = prevBody ? prevBody.scrollTop : (M.tokOptScroll || 0);
  dlg.dataset.sig = html;
  dlg.hidden = false;
  dlg.innerHTML = html;
  const nextBody = dlg.querySelector('.map-tok-dlg-body');
  if (nextBody) {
    nextBody.scrollTop = savedScroll;
    M.tokOptScroll = savedScroll;
  }
}
function findBioItem(kind, id) {
  if (kind === 'actor') return (M.index?.actors || []).find((a) => a && a.id === id) || null;
  return (M.index?.handouts || []).find((h) => h && h.id === id) || null;
}
function openBioModal(kind, id, edit = false) {
  const k = kind === 'actor' ? 'actor' : 'handout';
  const item = findBioItem(k, id);
  if (!item) return;
  const canEdit = Boolean(canControl() && edit);
  const sections = sectionsState();
  const key = `${k}:${id}`;
  const curSecId = sections.find((s) => (s.members || []).includes(key))?.id || (sections.find((s) => s.id === 'sec_std')?.id || sections[0]?.id || 'sec_std');
  M.handoutModal = {
    kind: k,
    id,
    editMode: canEdit,
    zoomed: false,
    delArmed: false,
    curSecId,
    draft: canEdit ? {
      title: k === 'actor' ? (item.name || '') : (item.title || ''),
      bio: item.bio || '',
      gmNotes: item.gmNotes || '',
      imgId: item.imgId || '',
      visMode: ['none', 'all', 'users'].includes(item.visMode) ? item.visMode : (item.show ? 'all' : 'none'),
      visUsers: Array.isArray(item.visUsers) ? item.visUsers.slice() : [],
      secId: curSecId
    } : null
  };
  if (item.imgId && !M.images.has(item.imgId) && !M.offline) {
    post({ action: 'image', imgId: item.imgId }).then((res) => {
      if (res?.ok && res.dataUrl) {
        M.images.set(item.imgId, res.dataUrl);
        fillHandoutDlg({ force: true });
      }
    }).catch(() => {});
  }
  fillHandoutDlg({ force: true });
}
function syncHandoutDraftFromDom() {
  const hm = M.handoutModal;
  if (!hm || !hm.editMode || !hm.draft) return;
  const t = $('mapHoTitle');
  const b = $('mapHoBio');
  const g = $('mapHoGmNotes');
  const f = $('mapHoFolder');
  const vm = $('mapHoVisMode');
  if (t) hm.draft.title = t.value;
  if (b) hm.draft.bio = b.value;
  if (g) hm.draft.gmNotes = g.value;
  if (f) hm.draft.secId = f.value;
  if (vm) hm.draft.visMode = vm.value;
  const checks = [...document.querySelectorAll('#mapHandoutDlg .map-ho-vis-user')];
  if (checks.length) {
    hm.draft.visUsers = checks.filter((el) => el.checked).map((el) => String(el.value || '').toLowerCase()).filter(Boolean);
  }
}
function fillHandoutDlg({ force = false } = {}) {
  const dlg = $('mapHandoutDlg');
  if (!dlg) return;
  const hm = M.handoutModal;
  if (!hm || !hm.id) {
    dlg.hidden = true;
    dlg.innerHTML = '';
    dlg.dataset.sig = '';
    return;
  }
  const item = findBioItem(hm.kind, hm.id);
  if (!item) {
    M.handoutModal = null;
    dlg.hidden = true;
    dlg.innerHTML = '';
    dlg.dataset.sig = '';
    return;
  }
  const imgId = hm.editMode && hm.draft ? hm.draft.imgId : (item.imgId || '');
  const html = handoutModalMarkup({
    esc,
    gm: canControl(),
    kind: hm.kind,
    item,
    draft: hm.draft || {},
    img: imgId ? (M.images.get(imgId) || '') : '',
    editMode: Boolean(canControl() && hm.editMode),
    zoomed: Boolean(hm.zoomed),
    delArmed: Boolean(hm.delArmed),
    sections: sectionsState(),
    curSecId: (hm.editMode && hm.draft?.secId) ? hm.draft.secId : hm.curSecId,
    players: campUsers()
  });
  if (!force && dlg.dataset.sig === html && !dlg.hidden) return;
  dlg.dataset.sig = html;
  dlg.hidden = false;
  dlg.innerHTML = html;
}
async function applyIncomingShow(sh) {
  if (!sh || !sh.id || !sh.targetId) return;
  if (M.seenShowIds.has(sh.id)) return;
  if (sh.at && sh.at < M.openedAt - 2000) {
    M.seenShowIds.add(sh.id);
    return;
  }
  M.seenShowIds.add(sh.id);
  if (M.seenShowIds.size > 40) {
    const first = M.seenShowIds.values().next().value;
    M.seenShowIds.delete(first);
  }
  const kind = sh.kind === 'actor' ? 'actor' : 'handout';
  if (!findBioItem(kind, sh.targetId) && !M.offline) {
    try { await reload({ fitCam: false, force: true }); } catch (e) {}
  }
  if (findBioItem(kind, sh.targetId)) {
    openBioModal(kind, sh.targetId, false);
    if (sh.by) toast(`${sh.by} teilt „${kind === 'actor' ? (findBioItem(kind, sh.targetId).name || 'NPC') : (findBioItem(kind, sh.targetId).title || 'Handout')}“.`);
  }
}
function patchTokOptPermBox(kind, id, perm) {
  const dlg = $('mapTokOptDlg');
  if (!dlg || dlg.hidden || !M.tokOpt || M.tokOpt.kind !== kind || M.tokOpt.id !== id) return false;
  const box = dlg.querySelector(`.map-perm-box[data-perm-box="${CSS.escape(`${kind}:${id}`)}"]`);
  if (!box) return false;
  const body = dlg.querySelector('.map-tok-dlg-body');
  const savedScroll = body ? body.scrollTop : 0;
  const ownerName = kind === 'char' && !isEnemySheet(id) ? (getCharOwner(id) || '') : '';
  const tmp = document.createElement('div');
  tmp.innerHTML = buildPermEditorHtml({ esc, players: campUsers() }, kind, id, perm, ownerName);
  const nextBox = tmp.firstElementChild;
  if (nextBox) box.replaceWith(nextBox);
  if (body) {
    body.scrollTop = savedScroll;
    M.tokOptScroll = savedScroll;
  }
  dlg.dataset.sig = '';
  return true;
}
function galleryFoldersList() {
  return Array.isArray(M.index?.galleryFolders) ? M.index.galleryFolders : [];
}
function sortedGalleryItems(rawItems, sort) {
  const list = (rawItems || []).map((g, idx) => ({ ...g, _idx: idx }));
  const mode = sort || 'date-desc';
  list.sort((a, b) => {
    if (mode === 'name-asc') return String(a.name || '').localeCompare(String(b.name || ''), 'de', { sensitivity: 'base' });
    if (mode === 'name-desc') return String(b.name || '').localeCompare(String(a.name || ''), 'de', { sensitivity: 'base' });
    const ta = toInt(a.at, 0);
    const tb = toInt(b.at, 0);
    if (mode === 'date-asc') return (ta - tb) || (a._idx - b._idx);
    return (tb - ta) || (b._idx - a._idx);
  });
  return list;
}
function buildGalleryFolderPathMap(byId) {
  const out = new Map();
  byId.forEach((f, id) => {
    const parts = [];
    let cur = id;
    const seen = new Set();
    while (cur && byId.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      const node = byId.get(cur);
      parts.unshift(node.name || 'Ordner');
      cur = node.parentId || '';
    }
    out.set(id, parts.join(' / '));
  });
  return out;
}
function buildGalleryBreadcrumbs(byId, selectedFolder) {
  if (!selectedFolder || selectedFolder === '__all__') return [];
  const trail = [];
  let cur = selectedFolder;
  const seen = new Set();
  while (cur && byId.has(cur) && !seen.has(cur)) {
    seen.add(cur);
    const f = byId.get(cur);
    trail.unshift({ id: f.id, label: f.name });
    cur = f.parentId || '';
  }
  return trail.length ? [{ id: '', label: 'Hauptebene' }, ...trail] : [];
}
function buildGallerySidebarHtml() {
  const folders = galleryFoldersList();
  const all = (M.index?.gallery || []).filter((g) => g && g.id);
  const meta = buildFolderMeta(folders, all);
  const validIds = new Set(meta.byId.keys());
  if (M.galFolder && M.galFolder !== '__all__' && !validIds.has(M.galFolder)) M.galFolder = '__all__';
  const selFolder = M.galFolder ?? '__all__';
  const filtered = selFolder === '__all__'
    ? all
    : all.filter((g) => ((g.folderId && validIds.has(g.folderId)) ? g.folderId : '') === (selFolder || ''));
  const sorted = sortedGalleryItems(filtered, M.galSort);
  const selectedRec = (selFolder && selFolder !== '__all__') ? meta.byId.get(selFolder) : null;
  const selectedHasSubfolders = Boolean(selectedRec && folders.some((f) => f && f.parentId === selectedRec.id));
  return galleryMarkup({
    esc,
    folders,
    folderTree: meta.folderTree,
    folderPathById: buildGalleryFolderPathMap(meta.byId),
    breadcrumbs: buildGalleryBreadcrumbs(meta.byId, selFolder),
    items: sorted,
    rootCount: meta.rootCount,
    totalCount: meta.totalCount,
    selectedFolder: selFolder,
    selectedFolderName: selectedRec?.name || '',
    selectedHasSubfolders,
    sort: M.galSort || 'date-desc',
    editingFolderId: M.gfldEdit || '',
    delArmFolderId: M.gfldDelArm || '',
    activeGalId: M.galDlg?.id || '',
    image: (id) => M.images.get(id) || ''
  });
}
function commitGalleryLayout({ galleryFolders, galleryFolderIds } = {}) {
  if (!canControl() || !M.index) return Promise.resolve(null);
  const folders = Array.isArray(galleryFolders)
    ? galleryFolders.map((f) => ({ id: f.id, name: f.name, parentId: f.parentId || '', open: f.open !== false }))
    : galleryFoldersList().map((f) => ({ id: f.id, name: f.name, parentId: f.parentId || '', open: f.open !== false }));
  const valid = new Set(folders.map((f) => f.id));
  folders.forEach((f) => {
    if (!f.parentId || !valid.has(f.parentId) || f.parentId === f.id) f.parentId = '';
  });
  M.index.galleryFolders = folders;
  if (galleryFolderIds && typeof galleryFolderIds === 'object') {
    (M.index.gallery || []).forEach((g) => {
      if (!g || !g.id) return;
      if (Object.prototype.hasOwnProperty.call(galleryFolderIds, g.id)) {
        const fid = String(galleryFolderIds[g.id] || '');
        g.folderId = (fid && valid.has(fid)) ? fid : '';
      }
    });
  }
  (M.index.gallery || []).forEach((g) => { if (g && g.folderId && !valid.has(g.folderId)) g.folderId = ''; });
  const side = $('mapSide');
  if (side) side.dataset.sig = '';
  fillSide();
  fillGalDlg({ force: true });
  const payload = { kind: 'setGalleryLayout', galleryFolders: folders };
  if (galleryFolderIds && typeof galleryFolderIds === 'object') payload.galleryFolderIds = galleryFolderIds;
  return commitIndex(payload).then((data) => {
    if (!data) { reload({ quiet: true }); return null; }
    const s2 = $('mapSide');
    if (s2) s2.dataset.sig = '';
    fillSide();
    fillGalDlg({ force: true });
    return data;
  });
}
function createGalleryFolder(parentId = '') {
  if (!canControl()) return;
  const list = galleryFoldersList();
  const validParent = (parentId && list.some((f) => f && f.id === parentId)) ? parentId : '';
  const parent = validParent ? list.find((f) => f && f.id === validParent) : null;
  const title = parent ? `Unterordner in „${parent.name}“` : 'Neuer Galerie-Ordner';
  askName(title, (name) => {
    const fid = newId('gfld_');
    const folders = galleryFoldersList().map((f) => f.id === validParent ? { ...f, open: true } : { ...f });
    folders.push({ id: fid, name, parentId: validParent, open: true });
    M.galFolder = fid;
    commitGalleryLayout({ galleryFolders: folders }).then((res) => { if (res?.ok) toast(`Ordner „${name}“ erstellt.`); });
  });
}
function reorderOrNestGalleryFolder(dragId, targetId, mode) {
  if (!dragId || !M.index || !canControl()) return;
  const folders = galleryFoldersList().map((f) => ({ id: f.id, name: f.name, parentId: f.parentId || '', open: f.open !== false }));
  const src = folders.find((f) => f.id === dragId);
  if (!src) return;
  if (mode === 'into') {
    const destId = String(targetId || '');
    if (destId === dragId || (destId && isFolderDescendant(folders, destId, dragId))) {
      toast('Ein Ordner kann nicht in sich selbst verschoben werden.');
      return;
    }
    if ((src.parentId || '') === destId) return;
    src.parentId = destId;
    if (destId) {
      const parent = folders.find((f) => f.id === destId);
      if (parent) parent.open = true;
    }
    commitGalleryLayout({ galleryFolders: folders });
    return;
  }
  if (!targetId || dragId === targetId) return;
  const dst = folders.find((f) => f.id === targetId);
  if (!dst) return;
  const newParent = dst.parentId || '';
  if (newParent === dragId || (newParent && isFolderDescendant(folders, newParent, dragId))) {
    toast('Ungültige Ordner-Verschachtelung.');
    return;
  }
  const without = folders.filter((f) => f.id !== dragId);
  const idx = without.findIndex((f) => f.id === targetId);
  if (idx < 0) return;
  src.parentId = newParent;
  without.splice(mode === 'after' ? idx + 1 : idx, 0, src);
  commitGalleryLayout({ galleryFolders: without });
}
function moveGalleryToFolder(imgId, folderId) {
  if (!imgId || !M.index || !canControl()) return;
  const fid = String(folderId || '');
  const src = (M.index.gallery || []).find((g) => g && g.id === imgId);
  if (!src) return;
  if ((src.folderId || '') === fid) return;
  commitGalleryLayout({ galleryFolderIds: { [imgId]: fid } }).then((res) => {
    if (res?.ok) {
      const fName = fid ? (galleryFoldersList().find((f) => f.id === fid)?.name || 'Ordner') : 'Hauptebene';
      toast(`„${src.name || 'Bild'}“ nach ${fName} verschoben.`);
    }
  });
}
function saveGalleryFolderName(folderId, rawName) {
  const name = String(rawName || '').trim().slice(0, 40);
  M.gfldEdit = '';
  if (!name) { const side = $('mapSide'); if (side) side.dataset.sig = ''; fillSide(); return; }
  const folders = galleryFoldersList().map((f) => f.id === folderId ? { ...f, name } : { ...f });
  commitGalleryLayout({ galleryFolders: folders });
}
function deleteGalleryFolder(folderId) {
  if (!folderId || !M.index || !canControl()) return;
  const folders = galleryFoldersList();
  const target = folders.find((f) => f.id === folderId);
  if (!target) return;
  const parentId = target.parentId || '';
  const nextFolders = folders
    .filter((f) => f.id !== folderId)
    .map((f) => f.parentId === folderId ? { ...f, parentId } : { ...f });
  const galleryFolderIds = {};
  let moved = 0;
  (M.index.gallery || []).forEach((g) => {
    if (g && g.folderId === folderId) {
      galleryFolderIds[g.id] = parentId;
      moved += 1;
    }
  });
  M.gfldDelArm = '';
  if (M.galFolder === folderId) M.galFolder = parentId || '__all__';
  commitGalleryLayout({ galleryFolders: nextFolders, galleryFolderIds }).then((res) => {
    if (res?.ok) {
      const destName = parentId ? `„${nextFolders.find((f) => f.id === parentId)?.name || 'übergeordneten Ordner'}“` : 'die Hauptebene';
      toast(moved
        ? `Ordner gelöscht – ${moved} ${moved === 1 ? 'Bild wurde' : 'Bilder wurden'} in ${destName} verschoben.`
        : 'Ordner gelöscht.');
    }
  });
}
function renameGalleryImage(imgId, rawName) {
  if (!imgId || !canControl()) return;
  const clean = String(rawName || '').trim().slice(0, 48);
  if (!clean) { toast('Name darf nicht leer sein.'); return; }
  const hit = (M.index?.gallery || []).find((g) => g && g.id === imgId);
  if (!hit) return;
  hit.name = clean;
  const side = $('mapSide');
  if (side) side.dataset.sig = '';
  fillSide();
  fillGalDlg({ force: true });
  commitIndex({ kind: 'galleryRename', imgId, name: clean }).then((res) => {
    if (res?.ok) {
      const s2 = $('mapSide');
      if (s2) s2.dataset.sig = '';
      fillSide();
      fillGalDlg({ force: true });
      toast(`Umbenannt zu „${clean}“.`);
    }
  });
}
async function deleteGalleryImage(imgId) {
  if (!imgId || !canControl()) return;
  const hit = (M.index?.gallery || []).find((g) => g && g.id === imgId);
  if (!hit) return;
  const nm = hit.name || 'Bild';
  if (!window.confirm(`Bild „${nm}“ wirklich aus der Galerie löschen?`)) return;
  if (!window.confirm(`Endgültig löschen? „${nm}“ wird dauerhaft aus der Galerie entfernt.`)) return;
  if (M.galDlg?.id === imgId) {
    M.galDlg = null;
    fillGalDlg();
  }
  const data = await commitIndex({ kind: 'galleryDelete', imgId });
  if (data?.ok) {
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    toast(`„${nm}“ aus der Galerie gelöscht.`);
  }
}
function galleryDataUrlMeta(url) {
  const m = /^data:image\/([a-z0-9.+-]+);base64,/i.exec(String(url || ''));
  const rawMime = m ? m[1].toLowerCase() : '';
  const extMap = { png: 'png', jpeg: 'jpg', jpg: 'jpg', webp: 'webp', gif: 'gif' };
  const labelMap = { png: 'PNG', jpeg: 'JPEG', jpg: 'JPEG', webp: 'WebP', gif: 'GIF' };
  const ext = extMap[rawMime] || 'png';
  const formatLabel = labelMap[rawMime] || (rawMime ? rawMime.toUpperCase() : '');
  const b64 = String(url || '').split(',')[1] || '';
  const sizeKb = b64 ? Math.max(1, Math.round(b64.length * 0.75 / 1024)) : 0;
  return { mime: rawMime ? `image/${rawMime}` : 'application/octet-stream', ext, formatLabel, sizeKb };
}
async function downloadGalleryImage(imgId) {
  const hit = (M.index?.gallery || []).find((g) => g && g.id === imgId);
  if (!hit) return;
  let url = M.images.get(imgId) || '';
  if (!url) {
    const loaded = await post({ action: 'image', imgId });
    if (loaded?.ok && loaded.dataUrl) { url = loaded.dataUrl; M.images.set(imgId, url); }
  }
  if (!url) { toast('Bild konnte nicht geladen werden.'); return; }
  const { ext } = galleryDataUrlMeta(url);
  const safeName = String(hit.name || 'bild').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'bild';
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = `${safeName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
  } catch (err) {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${ext}`;
    a.click();
  }
}
async function openGalleryModal(imgId) {
  if (!imgId || !canControl()) return;
  M.galDlg = { id: imgId, natW: 0, natH: 0, fitMode: false };
  fillGalDlg({ force: true });
  const side = $('mapSide');
  if (side) side.dataset.sig = '';
  fillSide();
  let url = M.images.get(imgId) || '';
  if (!url) {
    const loaded = await post({ action: 'image', imgId });
    if (loaded?.ok && loaded.dataUrl) { url = loaded.dataUrl; M.images.set(imgId, url); }
  }
  if (!M.galDlg || M.galDlg.id !== imgId) return;
  if (url) {
    const dim = await measureUrl(url);
    if (!M.galDlg || M.galDlg.id !== imgId) return;
    M.galDlg.natW = dim.w;
    M.galDlg.natH = dim.h;
    fillGalDlg({ force: true });
  }
}
function fillGalDlg({ force = false } = {}) {
  const dlg = $('mapGalDlg');
  if (!dlg) return;
  const ref = M.galDlg;
  if (!ref || !ref.id || !canControl()) {
    dlg.hidden = true;
    dlg.innerHTML = '';
    dlg.dataset.sig = '';
    return;
  }
  const active = document.activeElement;
  if (!force && active && dlg.contains(active) && active.matches('input,textarea,select')) return;
  const item = (M.index?.gallery || []).find((g) => g && g.id === ref.id);
  if (!item) {
    M.galDlg = null;
    dlg.hidden = true;
    dlg.innerHTML = '';
    dlg.dataset.sig = '';
    return;
  }
  const url = M.images.get(item.id) || '';
  const meta = galleryDataUrlMeta(url);
  let dateStr = '';
  if (toInt(item.at, 0) > 0) {
    try { dateStr = new Date(item.at).toLocaleDateString('de-DE'); } catch (e) {}
  }
  const galMeta = buildFolderMeta(galleryFoldersList(), M.index?.gallery || []);
  const html = galleryModalMarkup({
    esc,
    item,
    folders: galleryFoldersList(),
    folderOptions: galMeta.folderOptions,
    url,
    natW: ref.natW || 0,
    natH: ref.natH || 0,
    formatLabel: meta.formatLabel,
    sizeKb: meta.sizeKb,
    dateStr,
    fitMode: Boolean(ref.fitMode)
  });
  if (!force && dlg.dataset.sig === html && !dlg.hidden) return;
  dlg.dataset.sig = html;
  dlg.hidden = false;
  dlg.innerHTML = html;
}
function assignUser(user, mapId) {
  if (!canControl() || !user || !mapId || !M.index) return;
  M.index.playerMaps = { ...(M.index.playerMaps || {}), [low(user)]: mapId };
  M.deckArm = '';
  syncInactive();
  fillDeck();
  commitIndex({ kind: 'setPlayerMap', user, mapId }).then((data) => {
    if (!data) { reload({ quiet: true }); return; }
    const msg = { type: 'map_assign', campaignId: M.campId, user, mapId, senderTabId: LIVE_TAB_ID };
    sendLiveBroadcast(msg);
    postLocalMapBc(msg);
    syncInactive();
    fillDeck();
  });
}
function assignEveryone(mapId) {
  if (!canControl() || !mapId || !M.index) return;
  M.index.playerMaps = { ...(M.index.playerMaps || {}) };
  campUsers().forEach((user) => { M.index.playerMaps[low(user)] = mapId; });
  M.index.activeMapId = mapId;
  M.deckArm = '';
  syncInactive();
  fillDeck();
  commitIndex({ kind: 'assignAll', mapId }).then((data) => {
    if (!data) { reload({ quiet: true }); return; }
    const actMsg = { type: 'map_active', campaignId: M.campId, mapId, senderTabId: LIVE_TAB_ID };
    sendLiveBroadcast(actMsg);
    postLocalMapBc(actMsg);
    campUsers().forEach((user) => {
      const aMsg = { type: 'map_assign', campaignId: M.campId, user, mapId, senderTabId: LIVE_TAB_ID };
      sendLiveBroadcast(aMsg);
      postLocalMapBc(aMsg);
    });
    fillDeck();
    paint(false);
  });
}
function openMap(id) {
  if (!canControl() || !id) return;
  if (id === M.mapId && loadedMapId === id && M.scene) { fillDeck(); return; }
  flushStyleDraft();
  flushPolygonIfOpen();
  M.mapId = id;
  M.fitted = false;
  M.selectedId = '';
  M.sel = [];
  M.editText = '';
  hideFloats();
  fillDeck();
  reload({ fitCam: true, force: true });
}
function saveSectionName(id, raw) {
  if (!canControl()) return;
  const name = String(raw || '').trim();
  if (!name) return;
  const sections = sectionsState().map((s) => s.id === id ? { ...s, name } : s);
  M.secEdit = '';
  if (M.index) M.index.sections = sections;
  const side = $('mapSide');
  if (side) side.dataset.sig = '';
  fillSide();
  commitIndex({ kind: 'setSections', sections });
}
function customColors() {
  try { return JSON.parse(localStorage.getItem('mapCustomColors') || '[]').filter((c) => hexOk(c)); } catch (e) { return []; }
}
function palette() {
  return [...COLORS, ...customColors().filter((c) => !COLORS.includes(c))];
}
function rememberColor(color) {
  M.color = color;
  if (hexOk(color)) M.lastObjColor = String(color).toLowerCase();
}

function selectedStyleHits(kinds = ['shape', 'text', 'stroke'], explicitIds = null) {
  let ids;
  if (Array.isArray(explicitIds)) {
    ids = [...new Set(explicitIds.filter(Boolean))];
  } else {
    if (M.editText && kinds.includes('text')) {
      ids = [M.editText];
    } else {
      if (M.tool !== 'select') return [];
      ids = [...new Set([M.selectedId, ...(M.sel || [])].filter(Boolean))];
    }
  }
  const out = [];
  ids.forEach((id) => {
    const h = findObj(M.layer, id) || ['play', 'map', 'gm'].map((l) => findObj(l, id)).find(Boolean);
    if (h && kinds.includes(h.kind)) out.push(h);
  });
  return out;
}
function selectedStyleHit() {
  if (M.editText) {
    const eh = findObj(M.layer, M.editText) || ['play', 'map', 'gm'].map((l) => findObj(l, M.editText)).find(Boolean);
    if (eh && eh.kind === 'text') return eh;
  }
  if (M.tool !== 'select') return null;
  const hit = selected();
  if (hit && ['shape', 'text', 'stroke'].includes(hit.kind)) return hit;
  return selectedStyleHits()[0] || null;
}
function optEditIds(el) {
  const raw = el?.closest?.('#mapOpt')?.dataset?.editIds || '';
  if (!raw) return null;
  const ids = raw.split(',').map((s) => s.trim()).filter(Boolean);
  return ids.length ? ids : null;
}
function flushStyleDraft() {
  if (!styleDraft) return;
  const draft = styleDraft;
  styleDraft = null;
  if (draft.timer) clearTimeout(draft.timer);
  const seen = new Set();
  (draft.targets || []).forEach((t) => {
    if (!t || !t.id || seen.has(t.id)) return;
    seen.add(t.id);
    const h = findObj(t.layer, t.id) || ['play', 'map', 'gm'].map((l) => findObj(l, t.id)).find(Boolean);
    if (!h) return;
    h.obj.seq = (h.obj.seq || 0) + 1;
    const key = h.kind === 'shape' ? 'shape' : h.kind === 'text' ? 'text' : 'stroke';
    const opKind = key === 'shape' ? 'putShape' : key === 'text' ? 'putText' : 'putStroke';
    commit({ kind: opKind, layer: h.layer, [key]: h.obj });
  });
  if (!pendingCommits && !holdLoads && loadAgain && !gesture) {
    loadAgain = false;
    reload({ quiet: true });
  }
}
function syncEditedTextAfterStyle(h) {
  if (h.kind !== 'text') return;
  const ta = M.editText === h.obj.id ? mount?.querySelector(`.map-text-edit[data-id="${CSS.escape(h.obj.id)}"]`) : null;
  const curText = ta ? ta.value : h.obj.text;
  if (ta) h.obj.text = curText;
  const dim = measureTextBox(h.obj, curText);
  h.obj.w = Math.max(h.obj.w || 120, dim.w);
  h.obj.h = Math.max(dim.h, Math.ceil(toInt(h.obj.size, 18) * 1.45) + 12);
  syncTextElLive(h.obj);
  if (M.editText === h.obj.id) {
    M.font = clamp(toInt(h.obj.size, M.font), 10, 96);
    if (hexOk(h.obj.color)) { M.color = h.obj.color; M.lastObjColor = String(h.obj.color).toLowerCase(); }
    M.textBg = hexOk(h.obj.bgColor) ? h.obj.bgColor : '';
    M.fontFamily = h.obj.fontFamily || 'sans';
    M.bold = Boolean(h.obj.bold);
    M.italic = Boolean(h.obj.italic);
    M.underline = Boolean(h.obj.underline);
    M.opacity = objOpacity(h.obj);
  }
}
function applyStyleToSelected(kinds, mutator, { commitNow = true, rechrome = true, explicitIds = null } = {}) {
  const targets = selectedStyleHits(kinds, explicitIds);
  if (!targets.length) return false;
  if (!commitNow) {
    targets.forEach((h) => { mutator(h); syncEditedTextAfterStyle(h); });
    if (styleDraft?.timer) clearTimeout(styleDraft.timer);
    const prev = styleDraft?.targets || [];
    const byId = new Map(prev.map((t) => [t.id, t]));
    targets.forEach((h) => byId.set(h.obj.id, { id: h.obj.id, layer: h.layer, kind: h.kind }));
    styleDraft = {
      targets: [...byId.values()],
      timer: setTimeout(() => flushStyleDraft(), 220)
    };
    fillWorld();
    syncMask();
    return true;
  }
  if (styleDraft) {
    const targetIdSet = new Set(targets.map((h) => h.obj.id));
    const remaining = (styleDraft.targets || []).filter((t) => t && !targetIdSet.has(t.id));
    if (styleDraft.timer) clearTimeout(styleDraft.timer);
    styleDraft = remaining.length ? { targets: remaining, timer: 0 } : null;
    if (styleDraft) flushStyleDraft();
  }
  const undos = [];
  targets.forEach((h) => {
    undos.push({ layer: h.layer, id: h.obj.id, kind: h.kind, obj: cloneJson(h.obj) });
    mutator(h);
    syncEditedTextAfterStyle(h);
    h.obj.seq = (h.obj.seq || 0) + 1;
  });
  if (undos.length) pushUndo(undos);
  fillWorld();
  syncMask();
  if (rechrome) syncChrome();
  targets.forEach((h) => {
    const key = h.kind === 'shape' ? 'shape' : h.kind === 'text' ? 'text' : 'stroke';
    const opKind = key === 'shape' ? 'putShape' : key === 'text' ? 'putText' : 'putStroke';
    commit({ kind: opKind, layer: h.layer, [key]: h.obj });
  });
  return true;
}

function updateStdColorDom(hex, hsv, opts = {}) {
  const cleanHex = hexOk(hex) ? String(hex).toLowerCase() : '#f43f5e';
  const curHsv = hsv && Number.isFinite(hsv.h) ? hsv : hexToHsv(cleanHex);
  const pureHue = hsvToHex(curHsv.h, 1, 1);
  const pop = $('mapStdColorPop');
  if (pop) {
    const sv = pop.querySelector('.map-cp-sv');
    if (sv) {
      sv.style.setProperty('--cp-hue', pureHue);
      const knob = sv.querySelector('.map-cp-sv-knob');
      if (knob) {
        knob.style.left = `${(Math.max(0, Math.min(1, curHsv.s)) * 100).toFixed(2)}%`;
        knob.style.top = `${((1 - Math.max(0, Math.min(1, curHsv.v))) * 100).toFixed(2)}%`;
      }
    }
    const hueKnob = pop.querySelector('.map-cp-hue-knob');
    if (hueKnob) hueKnob.style.top = `${((Math.max(0, Math.min(360, curHsv.h)) / 360) * 100).toFixed(2)}%`;
    const prev = pop.querySelector('.map-cp-preview');
    if (prev) prev.style.background = cleanHex;
    const hexInp = pop.querySelector('#mapStdColorHex');
    if (hexInp && !opts.keepHexInput) hexInp.value = cleanHex.toUpperCase();
    pop.querySelectorAll('.map-cp-preset').forEach((btn) => {
      btn.classList.toggle('on', String(btn.dataset.color || '').toLowerCase() === cleanHex);
    });
  }
  const railSwatch = mount?.querySelector('#mapStdColorBtn .map-rail-swatch');
  if (railSwatch && opts.previewRail !== false) railSwatch.style.background = cleanHex;
}

function commitStdColor(hex, opts = {}) {
  const clean = hexOk(hex) ? String(hex).toLowerCase() : '#f43f5e';
  const isReset = Boolean(opts.reset);
  M.playerColor = clean;
  M.measureColor = '';
  M.colorDraft = clean;
  M.colorHsv = hexToHsv(clean);
  writeLocalPlayerColor(isReset ? '' : clean, M.campId);
  if (M.index) {
    M.index.playerColors = M.index.playerColors && typeof M.index.playerColors === 'object' ? M.index.playerColors : {};
    const meKey = myActorKey();
    if (isReset) delete M.index.playerColors[meKey];
    else M.index.playerColors[meKey] = clean;
  }
  const ownRuler = M.rulers.get(LIVE_TAB_ID);
  if (ownRuler) {
    ownRuler.color = clean;
    renderAllRulers();
    emitOwnRulerLive(ownRuler, { immediate: true });
  }
  const accInp = $('mapAccent');
  if (accInp) accInp.value = clean;
  if (opts.close) M.colorPickerOpen = false;
  syncChrome();
  fillPresence();
  if (M.sideTab === 'chat' && !M.optsOpen) {
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
  }
  if (!M.offline && M.campId) {
    const actorKey = myActorKey();
    const liveOp = { kind: 'playerColor', user: actorKey, color: isReset ? '' : clean };
    liveRtcPacket(liveOp, { reliable: true });
    broadcast(liveOp, { ephemeral: true, skipRtc: true });
    M.playerColorDirty = true;
    const reqOp = isReset ? { kind: 'setPlayerColor', reset: true } : { kind: 'setPlayerColor', color: clean };
    post({ action: 'mutate', mapId: M.mapId, op: reqOp })
      .then((data) => {
        if (data?.ok && data.index?.playerColors && M.index) {
          M.index.playerColors = data.index.playerColors;
        }
      })
      .catch(() => {})
      .finally(() => { M.playerColorDirty = false; });
  }
}

function syncChrome() {
  if (mount) {
    mount.dataset.layer = M.layer;
    mount.dataset.wallDraw = (canControl() && fowModeNow() === 'dynamic' && M.tool === 'fow' && M.fowShape === 'wall') ? '1' : '';
  }
  const rail = mount?.querySelector('.map-rail');
  if (rail) {
    rail.classList.toggle('shut', !M.railOpen);
    const colBtn = rail.querySelector('.map-rail-collapse');
    if (colBtn) {
      colBtn.innerHTML = stIcon(M.railOpen ? 'chevronsLeft' : 'chevronsRight', 'w-3.5 h-3.5');
      colBtn.setAttribute('aria-expanded', M.railOpen ? 'true' : 'false');
      colBtn.setAttribute('title', M.railOpen ? 'Werkzeugleiste einklappen' : 'Werkzeugleiste ausklappen');
      colBtn.setAttribute('aria-label', M.railOpen ? 'Werkzeugleiste einklappen' : 'Werkzeugleiste ausklappen');
    }
  }
  mount?.querySelectorAll('[data-map="rail-menu"]').forEach((el) => {
    el.classList.toggle('on', Boolean(M.railMenuOpen));
    el.setAttribute('aria-expanded', M.railMenuOpen ? 'true' : 'false');
  });
  mount?.querySelectorAll('[data-map="rail-draw"]').forEach((el) => {
    const active = isDrawToolActive();
    el.classList.toggle('on', active);
    el.setAttribute('aria-pressed', active ? 'true' : 'false');
    el.setAttribute('aria-expanded', M.drawFlyoutOpen ? 'true' : 'false');
    el.innerHTML = stIcon(currentDrawRailIcon(), 'w-4 h-4');
  });
  mount?.querySelectorAll('[data-map="std-color-toggle"]').forEach((el) => {
    el.classList.toggle('on', Boolean(M.colorPickerOpen));
    el.setAttribute('aria-expanded', M.colorPickerOpen ? 'true' : 'false');
    const sw = el.querySelector('.map-rail-swatch');
    if (sw) sw.style.background = M.colorPickerOpen && hexOk(M.colorDraft) ? M.colorDraft : accentColor();
  });
  mount?.querySelectorAll('[data-map="tool"]').forEach((el) => {
    const on = el.dataset.tool === M.tool;
    el.classList.toggle('on', on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const diceMountEl = document.getElementById('diceMount');
  const diceOpen = Boolean(diceMountEl && !diceMountEl.classList.contains('hidden'));
  mount?.querySelectorAll('[data-map="open-dice"]').forEach((el) => {
    el.classList.toggle('on', diceOpen);
    el.setAttribute('aria-pressed', diceOpen ? 'true' : 'false');
  });
  const iniMountEl = document.getElementById('iniMount');
  const iniOpen = Boolean(iniMountEl && !iniMountEl.classList.contains('hidden'));
  mount?.querySelectorAll('[data-map="ini"]').forEach((el) => {
    el.classList.toggle('on', iniOpen);
    el.setAttribute('aria-pressed', iniOpen ? 'true' : 'false');
  });
  mount?.querySelectorAll('[data-map="layer"]').forEach((el) => {
    const on = el.dataset.layer === M.layer;
    el.classList.toggle('on', on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const stage = $('mapStage');
  if (stage) { stage.dataset.tool = M.tool; stage.dataset.layer = M.layer; stage.className = `map-stage tool-${M.tool}`; }
  const hit = selectedStyleHit();
  const editing = Boolean(hit);
  const editHits = editing ? selectedStyleHits([hit.kind]) : [];
  const editIds = editHits.map((h) => h.obj.id).join(',');
  const optTool = editing ? hit.kind : M.tool;
  const o = hit?.obj || null;
  const curColor = editing ? (o.color ?? '') : (M.tool === 'measure' ? rulerColor() : (M.tool === 'shape' ? M.color : objColor()));
  const curStrokeClear = editing ? (hit.kind === 'shape' && !hexOk(o.color)) : (M.tool === 'shape' && !hexOk(M.color));
  const curFill = editing && hit.kind === 'shape' ? (hexOk(o.fill) ? o.fill : '') : M.fill;
  const curWidth = editing && (hit.kind === 'shape' || hit.kind === 'stroke') ? toInt(o.width, M.width) : M.width;
  const curOpacity = editing ? objOpacity(o) : objOpacity({ opacity: M.opacity });
  const curShapeKind = editing && hit.kind === 'shape' ? (o.kind === 'circle' ? 'circle' : (o.kind === 'polygon' ? 'polygon' : 'rect')) : M.shapeKind;
  const curTextBg = editing && hit.kind === 'text' ? (hexOk(o.bgColor) ? o.bgColor : '') : M.textBg;
  const curFontFamily = editing && hit.kind === 'text' ? (o.fontFamily || 'sans') : M.fontFamily;
  const curFont = editing && hit.kind === 'text' ? toInt(o.size, M.font) : M.font;
  const curBold = editing && hit.kind === 'text' ? Boolean(o.bold) : M.bold;
  const curItalic = editing && hit.kind === 'text' ? Boolean(o.italic) : M.italic;
  const curUnderline = editing && hit.kind === 'text' ? Boolean(o.underline) : M.underline;
  const html = optMarkup({
    esc,
    tool: M.tool,
    optTool,
    editing,
    editIds,
    pillPop: M.pillPop,
    canControl: canControl(),
    colors: palette(),
    custom: customColors(),
    color: curColor,
    widths: WIDTHS,
    width: curWidth,
    opacity: curOpacity,
    shapeKind: curShapeKind,
    fill: curFill,
    strokeClear: curStrokeClear,
    textBg: curTextBg,
    fontFamily: curFontFamily,
    measureMode: M.measureMode,
    measureSnap: M.measureSnap,
    measureFade: M.measureFade,
    measureTokenMove: M.measureTokenMove,
    measureBroadcast: M.measureBroadcast,
    measureAngle: M.measureAngle,
    measureWidth: M.measureWidth,
    measureTransparency: M.measureTransparency,
    metersPerCell: gridSpec().meters,
    font: curFont,
    bold: curBold,
    italic: curItalic,
    underline: curUnderline,
    fowMode: fowModeNow(),
    fowAction: M.fowAction,
    fowShape: M.fowShape,
    fowGmAlpha: M.fowGmAlpha,
    fowDimOpacity: fowDimOpacityNow(),
    wallCount: (M.scene?.fow?.walls || []).length,
    wallClearArm: M.wallClearArm
  });
  const chrome = $('mapToolChrome');
  if (chrome) {
    if (M.colorPickerOpen) {
      const draftHex = hexOk(M.colorDraft) ? M.colorDraft : accentColor();
      chrome.innerHTML = stdColorPickerMarkup({ esc, hex: draftHex, hsv: M.colorHsv || hexToHsv(draftHex) });
    } else if (M.railMenuOpen) {
      chrome.innerHTML = railMenuMarkup({ esc, gm: canControl(), offline: M.offline, deckOpen: M.deckOpen, gridOn: Boolean(M.scene?.settings?.gridOn) });
    } else if (M.drawFlyoutOpen) {
      chrome.innerHTML = drawFlyoutMarkup({ esc, tool: M.tool, shapeKind: M.shapeKind, clearDrawArm: M.clearDrawArm });
    } else if (M.optShut && html) {
      chrome.innerHTML = `<div class="map-opt-anchor"><button type="button" class="map-opt-reopen" data-map="opt-toggle" aria-label="Werkzeug-Optionen öffnen">${stIcon('sliders', 'w-3.5 h-3.5')}<span>Optionen</span></button></div>`;
    } else {
      chrome.innerHTML = html;
    }
  }
  if (M.poly) previewPolygon(M.shiftDown);
  if (M.fowPoly) previewFowPoly(M.shiftDown);
}
function paint(full, fitCam = false) {
  if (!mount) return;
  mount.dataset.layer = M.layer;
  mount.dataset.gm = canControl() ? '1' : '';
  mount.dataset.wallDraw = (canControl() && fowModeNow() === 'dynamic' && M.tool === 'fow' && M.fowShape === 'wall') ? '1' : '';
  const nameEl = $('mapNewName');
  const typing = nameEl && document.activeElement === nameEl;
  const hasShell = Boolean(M.scene ? $('mapStage') : mount.querySelector('.map-empty'));
  if ((full || !hasShell) && !typing) {
    mount.innerHTML = shellHtml();
    watchMapDialogs();
    if (fitCam || !M.fitted) requestAnimationFrame(() => { fit(); M.fitted = true; });
  }
  const nowEl = mount.querySelector('.map-now');
  if (nowEl) {
    const maps = M.index?.maps || [];
    nowEl.textContent = maps.find((m) => m.id === M.mapId)?.name || (maps[0]?.name || 'Karte');
  }
  syncInactive();
  syncLayersBar();
  const stage = $('mapStage');
  if (stage) stage.dataset.layer = M.layer;
  fillWorld();
  fillSide();
  fillDeck();
  fillGear();
  fillTokOptDlg();
  fillGalDlg();
  fillMapImportDlg();
  fillPresence();
  renderRemoteStrokes();
  renderAllRulers();
  const live = $('mapLive');
  if (live) live.classList.toggle('on', M.live);
}
function syncGrid() {
  const el = $('mapGrid');
  if (!el || !M.scene) return;
  const on = Boolean(M.scene.settings?.gridOn);
  el.hidden = !on;
  if (!on) return;
  const { w, h } = worldSize();
  const tl = worldToScreen(0, 0);
  let step = 1;
  let cell = CELL * M.cam.s;
  while (cell < 14 && step < 16) { step *= 2; cell = CELL * step * M.cam.s; }
  el.style.left = tl.x + 'px';
  el.style.top = tl.y + 'px';
  el.style.width = Math.max(0, w * M.cam.s) + 'px';
  el.style.height = Math.max(0, h * M.cam.s) + 'px';
  el.style.backgroundSize = cell + 'px ' + cell + 'px';
  el.style.backgroundPosition = '0 0';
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
  const t = `translate(${M.cam.x}px, ${M.cam.y}px) scale(${M.cam.s})`;
  const world = $('mapWorld');
  const overlay = $('mapOverlay');
  if (world) world.style.transform = t;
  if (overlay) overlay.style.transform = t;
  syncGrid();
  syncZoomUi();
  syncMask();
  anchorFloats();
  if (M.poly) previewPolygon(M.shiftDown);
  if (M.fowPoly) previewFowPoly(M.shiftDown);
  if (canControl() && fowModeNow() === 'dynamic' && (M.scene?.fow?.walls || []).length) syncWallsDom();
  renderAllRulers();
}
function stageBox() {
  return $('mapStage')?.getBoundingClientRect() || null;
}
function eventToWorld(e, cachedRect = null) {
  const box = cachedRect || stageBox();
  if (!box) return { x: 0, y: 0 };
  return { x: (e.clientX - box.left - M.cam.x) / M.cam.s, y: (e.clientY - box.top - M.cam.y) / M.cam.s };
}
function minZoom() {
  const box = stageBox();
  const { w, h } = worldSize();
  if (!box || w < 1 || h < 1) return 0.02;
  return Math.max(0.02, Math.min(0.2, (box.width - 16) / w, (box.height - 16) / h));
}
function zoomAt(clientX, clientY, factor) {
  const box = stageBox();
  if (!box) return;
  const sx = clientX - box.left;
  const sy = clientY - box.top;
  const wx = (sx - M.cam.x) / M.cam.s;
  const wy = (sy - M.cam.y) / M.cam.s;
  M.cam.s = clamp(M.cam.s * factor, minZoom(), 3);
  M.cam.x = sx - wx * M.cam.s;
  M.cam.y = sy - wy * M.cam.s;
  applyCam();
}
function fit() {
  const box = stageBox();
  if (!box || box.width < 20) return;
  const { w, h } = worldSize();
  const s = clamp(Math.min((box.width - 16) / w, (box.height - 16) / h), minZoom(), 1);
  M.cam.s = s;
  M.cam.x = (box.width - w * s) / 2;
  M.cam.y = (box.height - h * s) / 2;
  applyCam();
}

function mayBroadcast(op) {
  if (M.offline || op?.layer === 'gm' || !M.campId || !M.mapId) return false;
  return true;
}
function rememberCommittedOpId(opId) {
  if (!opId) return true;
  if (seenCommittedOpIds.has(opId)) return false;
  seenCommittedOpIds.add(opId);
  if (seenCommittedOpIds.size > 120) {
    const first = seenCommittedOpIds.values().next().value;
    if (first !== undefined) seenCommittedOpIds.delete(first);
  }
  return true;
}
function slimMoveItem(it) {
  if (!it || !it.id) return null;
  const item = { id: it.id, layer: it.layer, x: it.x, y: it.y, seq: it.seq };
  if (it.kind) item.kind = it.kind;
  if (it.w) { item.w = it.w; item.h = it.h; }
  return item;
}
function chunkMoveItems(items, maxBytes = 2600) {
  const src = (Array.isArray(items) ? items : []).filter((it) => it && it.id);
  const chunks = [];
  let cur = [];
  let size = 2;
  const flush = () => {
    if (!cur.length) return;
    chunks.push(cur);
    cur = [];
    size = 2;
  };
  for (const raw of src) {
    let piece = raw;
    let encoded = '';
    try { encoded = JSON.stringify(piece); } catch (e) { continue; }
    if (encoded.length > maxBytes && Array.isArray(piece.points)) {
      piece = slimMoveItem(piece);
      if (!piece) continue;
      try { encoded = JSON.stringify(piece); } catch (e) { continue; }
    }
    if (cur.length && size + encoded.length + 1 > maxBytes) flush();
    cur.push(piece);
    size += encoded.length + 1;
  }
  flush();
  return chunks;
}
function rtcFullyLanded(rtc) {
  const open = Number(rtc?.openPeers) || 0;
  const sent = Number(rtc?.sentCount) || 0;
  return Boolean(rtc?.allCovered && open > 0 && sent === open);
}
function keepNewerSeq(localBag, incomingBag) {
  if (!localBag || !incomingBag || !remoteMoveTargets.size) return;
  const live = new Set();
  for (const t of remoteMoveTargets.values()) if (t && t.id) live.add(t.id);
  if (!live.size) return;
  for (const key of ['tokens', 'strokes', 'images', 'shapes', 'texts']) {
    const local = new Map((localBag[key] || []).filter((x) => x && x.id && live.has(x.id)).map((x) => [x.id, x]));
    if (!local.size || !Array.isArray(incomingBag[key])) continue;
    incomingBag[key] = incomingBag[key].map((obj) => {
      if (!obj || !obj.id) return obj;
      const prev = local.get(obj.id);
      if (prev && (prev.seq || 0) > (obj.seq || 0)) return prev;
      return obj;
    });
  }
}
function rebindRemoteMoves() {
  if (!remoteMoveTargets.size) return;
  for (const t of remoteMoveTargets.values()) {
    const found = findObj(t.layer, t.id);
    if (!found) continue;
    const box = t.isPointGeom ? boxOf(found.obj, found.kind) : null;
    t.baseX = box ? box.x : nnum(found.obj.x);
    t.baseY = box ? box.y : nnum(found.obj.y);
    t.curX = t.baseX;
    t.curY = t.baseY;
    t.basePoints = t.isPointGeom ? copyPts(found.obj.points) : null;
    t.el = mount?.querySelector(`.map-hit[data-id="${CSS.escape(t.id)}"]`) || null;
    if (t.el) {
      t.el.classList.add('is-remote-moving');
      t.el.style.transform = `rotate(${t.baseRot}deg)`;
    }
  }
}
function broadcast(op, extra = {}) {
  if (!mayBroadcast(op)) return;
  const base = { type: 'map_op', campaignId: M.campId, mapId: M.mapId, senderTabId: LIVE_TAB_ID, ...extra };
  postLocalMapBc({ ...base, op });
  if (!extra.ephemeral && !extra.skipRtc) {
    let rtcOp = op;
    try {
      if (op?.kind === 'moveBatch' && JSON.stringify(op).length > 48000 && Array.isArray(op.items)) {
        rtcOp = { ...op, items: op.items.map(slimMoveItem).filter(Boolean) };
      }
    } catch (e) {}
    sendRtcPacket({ ...base, op: rtcOp }, { reliable: true });
  }
  const deliver = (nextOp) => {
    const payload = { ...base, op: nextOp };
    let raw = '';
    try { raw = JSON.stringify(payload); } catch (e) { return; }
    if (raw.length <= 3500) {
      sendLiveBroadcast(payload);
      return;
    }
    if (nextOp?.kind !== 'moveBatch' || !Array.isArray(nextOp.items) || !nextOp.items.length) return;
    const slim = nextOp.items.map((it) => (Array.isArray(it?.points) ? slimMoveItem(it) : it)).filter(Boolean);
    const chunks = chunkMoveItems(slim, 2600);
    chunks.forEach((items) => {
      if (!items.length) return;
      sendLiveBroadcast({ ...payload, op: { ...nextOp, items } });
    });
  };
  deliver(op);
}
function baseRevFor(op) {
  if (op.layer === 'gm') return M.gm?.rev || 0;
  return M.scene?.rev || 0;
}
async function runCommitOp(op, attempts = 3) {
  const data = await post({ action: 'mutate', mapId: M.mapId, baseRev: baseRevFor(op), op });
  if (data?.conflict && attempts > 0) {
    if (data.scene && M.scene) M.scene.rev = data.scene.rev;
    if (data.gm && M.gm) M.gm.rev = data.gm.rev;
    if (data.index) M.index = data.index;
    return runCommitOp(op, attempts - 1);
  }
  if (!data?.ok) {
    if (op.kind === 'del') (Array.isArray(op.ids) ? op.ids : [op.id]).forEach((id) => forgetGone(id));
    toast(data?.error || 'Nicht gespeichert.');
    if (pendingCommits <= 1 && !styleDraft) loadAgain = true;
    return null;
  }
  if (pendingCommits <= 1 && !batchCommitDepth && !gesture && !styleDraft) {
    adopt(data);
  } else {
    if (data.role) M.role = data.role;
    if (data.index) M.index = data.index;
    if (data.mapId) M.mapId = data.mapId;
    if (data.scene && M.scene) M.scene.rev = data.scene.rev;
    if (data.gm && M.gm) M.gm.rev = data.gm.rev;
  }
  M.live = true;
  const opId = newId('op_');
  rememberCommittedOpId(opId);
  broadcast(op, { opId, rev: op.layer === 'gm' ? 0 : (data.scene?.rev || 0) });
  return data;
}
function commit(op) {
  const snapOp = cloneJson(op);
  pendingCommits += 1;
  holdLoads += 1;
  const task = commitQueue.then(() => runCommitOp(snapOp, 3));
  const settled = task.finally(() => {
    pendingCommits = Math.max(0, pendingCommits - 1);
    holdLoads = Math.max(0, holdLoads - 1);
    if (!pendingCommits && !holdLoads && loadAgain && !gesture && !styleDraft) {
      loadAgain = false;
      reload({ quiet: true });
    }
  });
  commitQueue = settled.catch(() => null);
  return settled;
}
 const undoStack = [];
 let undoing = false;
 function cloneJson(v) { return v == null ? null : JSON.parse(JSON.stringify(v)); }
 function pushUndo(marks) {
   if (undoing || !marks?.length) return;
   undoStack.push(marks);
   if (undoStack.length > 16) undoStack.shift();
 }
 function rememberExisting(layer, id) {
   const hit = findObj(layer, id);
   return hit ? { layer: hit.layer, id: hit.obj.id, kind: hit.kind, obj: cloneJson(hit.obj) } : null;
 }
 function rememberNew(layer, id, kind) { pushUndo([{ layer, id, kind, obj: null }]); }
 async function undoLast() {
   const marks = undoStack.pop();
   if (!marks) { toast('Nichts zum Rückgängigmachen.'); return; }
   undoing = true;
   try {
     for (const m of marks) {
       if (!m.obj) await commit({ kind: 'del', layer: m.layer, ids: [m.id] });
       else {
         const field = { token: 'token', shape: 'shape', text: 'text', image: 'image', stroke: 'stroke' }[m.kind];
         const kind = { token: 'putToken', shape: 'putShape', text: 'putText', image: 'putImage', stroke: 'putStroke' }[m.kind];
         if (!kind || !field) continue;
        forgetGone(m.id);
        addLocal(m.layer, field + 's', m.obj);
         await commit({ kind, layer: m.layer, [field]: m.obj });
       }
     }
   } finally { undoing = false; }
   fillWorld();
   fillSide();
 }
 function myActorKey() {
   return low(CLOUD.currentUser) || (CLOUD.isAdmin ? '__admin__' : 'gast');
 }
 function playerColorStorageKey(campId = M.campId) {
   return 'scherbensturm_map_pcol_' + myActorKey() + '_' + (String(campId || '').trim() || 'offline');
 }
 function readLocalPlayerColor(campId = M.campId) {
   try {
     const raw = String(localStorage.getItem(playerColorStorageKey(campId)) || '').trim().toLowerCase();
     return hexOk(raw) ? raw : '';
   } catch (e) { return ''; }
 }
 function writeLocalPlayerColor(hex, campId = M.campId) {
   try {
     const key = playerColorStorageKey(campId);
     if (hexOk(hex)) safeStorageSet(key, String(hex).toLowerCase());
     else localStorage.removeItem(key);
   } catch (e) { warnCatch('Spielerfarbe speichern', e); }
 }
 function accentColor() { return hexOk(M.playerColor) ? String(M.playerColor).toLowerCase() : '#f43f5e'; }
 function rulerColor() { return hexOk(M.measureColor) ? String(M.measureColor).toLowerCase() : accentColor(); }
 function objColor() { return hexOk(M.color) ? String(M.color).toLowerCase() : (hexOk(M.lastObjColor) ? String(M.lastObjColor).toLowerCase() : '#000000'); }
 function playerColorFor(user, isMe = false) {
   if (isMe) return accentColor();
   const k = low(user);
   const srv = k && M.index?.playerColors && typeof M.index.playerColors === 'object' ? M.index.playerColors[k] : '';
   return hexOk(srv) ? String(srv).toLowerCase() : '';
 }
 function allPlayerColorsMap() {
   const out = {};
   const src = M.index?.playerColors && typeof M.index.playerColors === 'object' ? M.index.playerColors : {};
   Object.entries(src).forEach(([k, v]) => {
     if (hexOk(v)) out[low(k)] = String(v).toLowerCase();
   });
   const meKey = myActorKey();
   if (meKey && hexOk(accentColor())) out[meKey] = accentColor();
   return out;
 }
 function writeMapUi(name, value) {
   mapPref(name, value);
   const uk = findUserKeyByName?.(CLOUD.currentUser);
   const rec = uk && CLOUD.registry?.users ? CLOUD.registry.users[uk] : null;
   if (!rec) return;
   rec.mapUi = rec.mapUi && typeof rec.mapUi === 'object' ? rec.mapUi : {};
   rec.mapUi[name] = value;
   saveRegistryLocal();
   scheduleCloudSync();
 }
 function readMapUi(name, fb) {
   const local = mapPref(name);
   if (local != null && local !== '') return local;
   const uk = findUserKeyByName?.(CLOUD.currentUser);
   const saved = uk && CLOUD.registry?.users?.[uk]?.mapUi?.[name];
   return saved == null || saved === '' ? fb : saved;
 }
 function diceFeedOn() { return readMapUi('dice', '1') !== '0'; }
 function schemeList() {
   const builtin = Object.entries(PALETTES).map(([id, p]) => ({ id, name: p[0], acc: p[2][1] }));
   return builtin.concat((S.customPalettes || []).map((p) => ({ id: p.id, name: p.name || 'Eigen', acc: p.acc || '#38bdf8' })));
 }
 function applyScheme(id) {
   const pal = PALETTES[id] || LEGACY_PALETTES[id];
   const custom = (S.customPalettes || []).find((p) => p.id === id);
   const appLight = document.documentElement.dataset.theme === 'light';
   const colors = pal
     ? (appLight && Array.isArray(pal[4]) ? pal[4] : pal[3])
     : (custom ? [custom.isLt ? 1 : 0, custom.bg, custom.acc, custom.acc2, custom.txt, custom.mut, custom.btnTxt] : null);
   const root = document.getElementById('mapApp');
   if (!colors || !root) return;
   const [isLt, bg, acc, acc2, txt, mut, btnTxt] = colors;
   root.dataset.mapTheme = isLt ? 'light' : 'dark';
   root.style.setProperty('--bg', bg);
   root.style.setProperty('--txt', txt);
   root.style.setProperty('--mut', mut);
   root.style.setProperty('--acc', acc);
   root.style.setProperty('--acc2', acc2);
   root.style.setProperty('--btnTxt', btnTxt || (isLt ? '#fbf8f1' : '#16120a'));
   root.style.setProperty('--accT', acc);
   root.style.setProperty('--accS', `color-mix(in srgb,${acc} 16%,transparent)`);
   root.style.setProperty('--accB', `color-mix(in srgb,${acc} 44%,transparent)`);
   root.style.setProperty('--surf', isLt ? `color-mix(in srgb,#fff 92%,${bg})` : `color-mix(in srgb,${bg} 88%,${txt})`);
   root.style.setProperty('--surf2', isLt ? `color-mix(in srgb,#fff 80%,${bg})` : `color-mix(in srgb,${bg} 80%,${txt})`);
   root.style.setProperty('--bdr', `color-mix(in srgb,${acc} 28%,${bg})`);
   M.scheme = id;
 }
 function gmChatLabel() {
   const u = String(CLOUD.currentUser || (CLOUD.isAdmin ? 'Admin' : '')).trim();
   return u ? `Spielleiter (${u})` : 'Spielleiter';
 }
 function chatSpeakers() {
   if (isTablePlayerView()) return [];
   const chars = campChars().filter((ch) => canViewManageChar(ch.id)).map((ch) => {
     const imgId = M.index?.charImages?.[ch.id];
     return { id: ch.id, name: ch.name || 'Charakter', img: (imgId && M.images.get(imgId)) || portrait(ch.id) || '' };
   });
   if (canControl()) {
     return [{ id: '__gm__', name: gmChatLabel(), img: '', isGm: true }, ...chars];
   }
   return chars;
 }
 function noteChat(msg) {
   if (!msg?.id) return;
   M.chat = M.chat || [];
   if (M.chat.some((m) => m.id === msg.id)) return;
   M.chat.push(msg);
   if (M.chat.length > 80) M.chat = M.chat.slice(-80);
   const typing = document.activeElement && document.activeElement.id === 'mapChatText';
   if (typing) {
     const log = $('mapChatLog');
     if (log && (diceFeedOn() || msg.kind !== 'dice')) {
       const empty = log.querySelector('.map-note');
       if (empty) empty.remove();
       log.insertAdjacentHTML('beforeend', chatLineHtml(msg, { speakers: chatSpeakers(), me: effectiveActorLow(), canControl: canControl(), menuId: '', playerColors: allPlayerColorsMap() }));
       syncChatScroll(false);
     }
     return;
   }
   const side = $('mapSide');
   if (side) side.dataset.sig = '';
   if (M.sideTab === 'chat' && !M.optsOpen) fillSide();
 }
 function applyChatHiddenLocal(id) {
   if (!id) return;
   const hit = (M.chat || []).find((m) => m && m.id === id);
   if (hit) {
     hit.hidden = true;
     hit.text = '';
   }
   if (M.chatMenuId === id) M.chatMenuId = '';
   const typing = document.activeElement && document.activeElement.id === 'mapChatText';
   if (typing) {
     const art = $('mapChatLog')?.querySelector(`article[data-msg-id="${CSS.escape(id)}"]`);
     if (art && hit) {
       art.outerHTML = chatLineHtml(hit, { speakers: chatSpeakers(), me: CLOUD.currentUser, canControl: canControl(), menuId: '', playerColors: allPlayerColorsMap() });
     }
     return;
   }
   const side = $('mapSide');
   if (side) side.dataset.sig = '';
   if (M.sideTab === 'chat' && !M.optsOpen) fillSide();
 }
async function hideChat(id) {
  if (!id || M.offline) return;
  M.chatMenuId = '';
  applyChatHiddenLocal(id);
  const op = { kind: 'chat-hide', id };
  liveRtcPacket(op, { reliable: true });
  broadcast(op, { ephemeral: true, skipRtc: true });
  const data = await post({ action: 'chat', op: 'hide', id });
  if (!data?.ok) { toast(data?.error || 'Konnte Nachricht nicht verstecken.'); return; }
  if (Array.isArray(data.msgs)) M.chat = data.msgs;
}
async function loadChat() {
  if (M.offline || !CLOUD.currentUser) return;
  const data = await post({ action: 'chat', op: 'load' });
  if (!data?.ok) return;
  const next = Array.isArray(data.msgs) ? data.msgs : [];
  const prevSig = (M.chat || []).map((m) => `${m?.id || ''}:${m?.hidden ? '1' : '0'}:${m?.text || ''}`).join('\n');
  const nextSig = next.map((m) => `${m?.id || ''}:${m?.hidden ? '1' : '0'}:${m?.text || ''}`).join('\n');
  if (prevSig === nextSig) return;
  M.chat = next;
  const side = $('mapSide');
  if (side) side.dataset.sig = '';
  if (M.sideTab === 'chat' && !M.optsOpen) fillSide();
}
function publishChatLive(msg) {
  if (!msg?.id) return;
  const live = { kind: 'chat', msg };
  liveRtcPacket(live, { reliable: true });
  broadcast(live, { ephemeral: true, skipRtc: true });
}
function dropChatLocal(id) {
  if (!id) return;
  M.chat = (M.chat || []).filter((m) => m && m.id !== id);
  const log = $('mapChatLog');
  const art = log?.querySelector(`article[data-msg-id="${CSS.escape(id)}"]`);
  if (art) {
    art.remove();
    if (log && !log.querySelector('article')) log.insertAdjacentHTML('beforeend', '<p class="map-note">Noch keine Nachrichten.</p>');
    return;
  }
  const side = $('mapSide');
  if (side) side.dataset.sig = '';
  if (M.sideTab === 'chat' && !M.optsOpen) fillSide();
}
async function sendChat(text, extra = {}) {
  const body = String(text || '').trim();
  if (!body || M.offline) return;
  const speakers = chatSpeakers();
  const pickId = extra.charId !== undefined ? extra.charId : M.speaker;
  const speaker = speakers.find((s) => s.id === pickId) || speakers[0] || null;
  const isGmSpeaker = Boolean(speaker?.isGm) || (pickId === '__gm__' && canControl());
  const charId = (extra.charId === '' || isGmSpeaker) ? '' : (speaker?.id || '');
  const charName = extra.charName || (isGmSpeaker ? gmChatLabel() : (speaker?.name || (canControl() ? gmChatLabel() : CLOUD.currentUser)));
  const id = extra.id || ('c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const msg = { id, at: Date.now(), user: CLOUD.currentUser, charId, charName, text: body, kind: extra.kind || 'say' };
  if (msg.kind !== 'dice') M.chatPinned = true;
  noteChat(msg);
  publishChatLive(msg);
  const data = await post({ action: 'chat', op: 'send', id, text: body, kind: msg.kind, charId, charName });
  if (!data?.ok) {
    dropChatLocal(id);
    const drop = { kind: 'chat-drop', id };
    liveRtcPacket(drop, { reliable: true });
    broadcast(drop, { ephemeral: true, skipRtc: true });
    toast(data?.error || 'Nicht gesendet.');
    return;
  }
  if (data.msg) noteChat(data.msg);
}
const INDEX_SYNC_KINDS = new Set(['setCharAccess', 'putActor', 'delActor', 'putHandout', 'delHandout', 'setSections', 'setResColors', 'setPlayerColor']);
async function commitIndex(op, { silent = false } = {}) {
  const sentMapId = M.mapId;
  const data = await post({ action: 'mutate', mapId: sentMapId, baseRev: M.index?.rev || 0, op });
  if (!data?.ok) {
    if (data?.conflict && data.index) M.index = data.index;
    if (!silent) toast(data?.error || 'Nicht gespeichert.');
    return null;
  }
  const mapChangedMeanwhile = Boolean(canControl() && sentMapId && M.mapId && M.mapId !== sentMapId && op?.kind !== 'assignAll' && op?.kind !== 'setActive');
  if (pendingCommits > 0 || styleDraft || gesture || mapChangedMeanwhile) {
    if (data.role) M.role = data.role;
    if (data.index) M.index = data.index;
    if (!mapChangedMeanwhile && data.mapId) M.mapId = data.mapId;
  } else {
    adopt(data);
  }
  if (!M.offline && op?.kind && INDEX_SYNC_KINDS.has(op.kind)) {
    postLocalMapBc({ type: 'map_index_dirty', campaignId: M.campId, senderTabId: LIVE_TAB_ID });
  }
  return data;
}

function setPlayerView(enabled, target = M.playerViewTarget) {
  if (!isRealController()) return;
  const nextOn = Boolean(enabled);
  const rawT = String(target || '__all__').trim();
  const nextTarget = (!rawT || rawT === '__all__' || rawT === 'all' || rawT === '1') ? '__all__' : low(rawT);
  M.playerView = nextOn;
  M.playerViewTarget = nextTarget;
  if (nextOn) {
    M.deckOpen = false;
    M.layer = 'play';
    if (M.tool === 'fow' || M.tool === 'image') M.tool = 'select';
    M.selectedId = '';
    M.sel = [];
    M.tokOpt = null;
    M.markerDlg = null;
    M.gm = null;
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    M.pillPop = '';
  }
  M.fowLastStampByTok.clear();
  visionPolyCache.clear();
  try {
    const url = new URL(window.location.href);
    if (nextOn) url.searchParams.set('playerView', nextTarget === '__all__' ? '1' : nextTarget);
    else url.searchParams.delete('playerView');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch (e) {}
  syncMapDocTitle();
  if (M.offline) {
    paint(true, false);
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    return;
  }
  reload({ fitCam: true, force: true });
}
function openPlayerViewWindow() {
  if (M.offline || !M.campId || !isRealController()) return;
  const pvParam = M.playerViewTarget === '__all__' ? '1' : M.playerViewTarget;
  const url = `${window.location.pathname}?karte=1&camp=${encodeURIComponent(M.campId)}&playerView=${encodeURIComponent(pvParam)}`;
  const win = typeof window !== 'undefined' && typeof window.open === 'function'
    ? window.open(url, '_blank', 'noopener')
    : null;
  if (!win) toast('Popup wurde vom Browser blockiert – bitte Popups erlauben.');
}
function toggleMapFullscreen() {
  if (typeof document === 'undefined') return;
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  } else {
    document.documentElement.requestFullscreen?.().catch(() => toast('Vollbild wird vom Browser blockiert.'));
  }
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

async function reload({ quiet = false, fitCam = false, force = false } = {}) {
  if (!M.campId) return;
  if (!force && (loading || holdLoads || gesture || pendingCommits > 0 || styleDraft)) { loadAgain = true; return; }
  if (force && reloadAbortCtrl) {
    try { reloadAbortCtrl.abort(); } catch (e) {}
    reloadAbortCtrl = null;
  }
  const mySeq = ++loadSeq;
  const myAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
  reloadAbortCtrl = myAbort;
  loading = true;
  const prev = shellKey();
  const prevLoadedMapId = loadedMapId;
  const sceneRev = M.scene?.rev || 0;
  const gmRev = M.gm?.rev || 0;
  const pvParam = (M.playerView && isRealController()) ? (M.playerViewTarget === '__all__' ? 'all' : M.playerViewTarget) : '';
  const reqMapId = canControl() ? (M.mapId || '') : '';
  const loadPayload = { action: 'load', mapId: reqMapId, ...(pvParam ? { playerView: pvParam } : {}) };
  if (quiet && !force && loadedMapId && M.scene && !M.offline) {
    loadPayload.knownMapId = loadedMapId;
    loadPayload.knownRev = M.scene.rev || 0;
    loadPayload.knownIndexRev = M.index?.rev || 0;
    loadPayload.knownPlayerView = pvParam;
    loadPayload.knownGmRev = canControl() ? (M.gm?.rev || 0) : 0;
  }
  try {
    const data = await post(loadPayload, myAbort ? { signal: myAbort.signal } : {});
    if (mySeq !== loadSeq || data?.aborted) return;
    if (!force && (holdLoads || gesture || pendingCommits > 0 || styleDraft)) { loadAgain = true; return; }
    if (!data?.ok) {
      if (!quiet) mount.innerHTML = mapErrorHtml(data?.error || 'Karte konnte nicht geladen werden.');
      return;
    }
    if (Array.isArray(data.presence)) {
      applyServerPresence(data.presence);
      fillPresence();
    }
    if (data.unchanged) {
      if (data.role) M.role = data.role;
      M.live = true;
      return;
    }
    const sameMap = Boolean(prevLoadedMapId && data.mapId && data.mapId === prevLoadedMapId);
    if (quiet && !force && sameMap) {
      if (data.scene && sceneRev && data.scene.rev < sceneRev) return;
      if (data.scene && M.scene && data.scene.rev < M.scene.rev) return;
      if (data.gm && gmRev && data.gm.rev < gmRev) return;
      if (data.scene && M.scene && data.scene.rev === M.scene.rev) {
        const prevIndexRev = M.index?.rev || 0;
        const prevGmRev = M.gm?.rev || 0;
        if (data.role) M.role = data.role;
        if (data.index) M.index = data.index;
        if (data.gm && canControl() && (data.gm.rev || 0) > prevGmRev) M.gm = data.gm;
        M.live = true;
        if ((M.index?.rev || 0) !== prevIndexRev) {
          fillDeck();
          const side = $('mapSide');
          if (side) side.dataset.sig = '';
          fillSide();
        }
        if (data.fowExplored) {
          adoptFowExplored(M.mapId, M.scene.fow?.resetSeq || 0, data.fowExplored);
          renderFowAndVisibility({ stampExplored: false });
        }
        if (canControl() && (M.gm?.rev || 0) > prevGmRev && !remoteMoveTargets.size) fillWorld();
        return;
      }
    }
    if (quiet && !force && !data.scene && !M.scene && (data.index?.rev || 0) === (M.index?.rev || 0)) {
      M.live = true;
      return;
    }
    const switchedMap = Boolean(data.mapId && data.mapId !== prevLoadedMapId);
    if (sameMap && M.scene && data.scene) {
      keepNewerSeq(M.scene.play, data.scene.play);
      keepNewerSeq(M.scene.map, data.scene.map);
    }
    if (sameMap && M.gm && data.gm) keepNewerSeq(M.gm, data.gm);
    adopt(data);
    if (mySeq !== loadSeq) return;
    M.live = true;
    const hasShell = Boolean(M.scene ? $('mapStage') : mount?.querySelector?.('.map-empty'));
    const full = switchedMap || shellKey() !== prev || !hasShell;
    paint(full, Boolean((fitCam || switchedMap) && full));
    rebindRemoteMoves();
    if (canControl() && !M.deckBooted) {
      M.deckBooted = true;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        M.deckOpen = true;
        $('mapDeck')?.classList.add('open');
        mount?.querySelector('[data-map="deck-toggle"]')?.classList.add('on');
        fillDeck();
      }));
    }
    ensureImages();
  } finally {
    if (reloadAbortCtrl === myAbort) reloadAbortCtrl = null;
    if (mySeq === loadSeq) {
      loading = false;
      if (loadAgain && !holdLoads && !gesture) { loadAgain = false; reload({ quiet: true }); }
    }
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
  await reload({ fitCam: true, force: true });
}
async function activate() {
  if (!M.mapId) return;
  const data = await commitIndex({ kind: 'setActive', mapId: M.mapId });
  if (!data) return;
  const msg = { type: 'map_active', campaignId: M.campId, mapId: M.mapId, senderTabId: LIVE_TAB_ID };
  sendLiveBroadcast(msg);
  postLocalMapBc(msg);
  paint(true, false);
  toast('Karte ist für die Spieler aktiv.');
}
async function assignAll() {
  if (!M.mapId) return;
  const data = await commitIndex({ kind: 'assignAll', mapId: M.mapId });
  if (!data) return;
  const msg = { type: 'map_active', campaignId: M.campId, mapId: M.mapId, senderTabId: LIVE_TAB_ID };
  sendLiveBroadcast(msg);
  postLocalMapBc(msg);
  fillSide();
  toast('Alle Spieler sind auf dieser Karte.');
}
function fadeWorld() {
  const world = $('mapWorld');
  if (!world) return;
  world.style.opacity = '0';
  requestAnimationFrame(() => { world.style.opacity = '1'; });
}
function liftFloats() {
  ['iniBackdrop', 'iniMount', 'diceBackdrop', 'diceMount', 'liveDiceBackdrop', 'liveDiceMount', 'notesBackdrop', 'notesMount', 'fbAdminBackdrop', 'fbAdminMount'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    document.body.appendChild(el);
    el.style.zIndex = '58';
  });
}
function copySel() {
  const ids = new Set([M.selectedId, ...(M.sel || [])].filter(Boolean));
  const out = [];
  ['play', 'map', 'gm'].forEach((layer) => {
    const bag = layerDoc(layer);
    if (!bag) return;
    [['tokens', 'token'], ['shapes', 'shape'], ['texts', 'text'], ['images', 'image'], ['strokes', 'stroke']].forEach(([key, kind]) => {
      (bag[key] || []).forEach((obj) => { if (obj && ids.has(obj.id)) out.push({ layer, key, kind, obj: JSON.parse(JSON.stringify(obj)) }); });
    });
  });
  if (out.length) M.clip = out;
}
function pasteAt(at) {
  if (!M.clip?.length || !at) return;
  let minX = Infinity;
  let minY = Infinity;
  M.clip.forEach((row) => { const b = boxOf(row.obj, row.kind); minX = Math.min(minX, b.x); minY = Math.min(minY, b.y); });
  const dx = at.x - minX;
  const dy = at.y - minY;
  const ids = [];
  const ops = [];
  const grpMap = new Map();
  const orderedClip = M.clip.slice().sort((a, b) => toInt(a?.obj?.z, 0) - toInt(b?.obj?.z, 0));
  const topZByLayer = {};
  orderedClip.forEach((row) => {
    const obj = JSON.parse(JSON.stringify(row.obj));
    obj.id = newId(row.key === 'tokens' ? 'tok_' : row.key === 'shapes' ? 'shp_' : row.key === 'texts' ? 'txt_' : row.key === 'images' ? 'imo_' : 'stk_');
    obj.seq = 1;
    obj.owner = low(CLOUD.currentUser);
    if (topZByLayer[row.layer] === undefined) topZByLayer[row.layer] = nextTopZ(row.layer);
    obj.z = topZByLayer[row.layer]++;
    if (obj.groupId) {
      if (!grpMap.has(obj.groupId)) grpMap.set(obj.groupId, newId('grp_'));
      obj.groupId = grpMap.get(obj.groupId);
    }
    if (row.key === 'strokes' || (row.key === 'shapes' && obj.kind === 'polygon')) {
      obj.points = (obj.points || []).map((p) => [p[0] + dx, p[1] + dy]);
      syncPolyBounds(obj);
    } else {
      obj.x = nnum(obj.x) + dx;
      obj.y = nnum(obj.y) + dy;
    }
    addLocal(row.layer, row.key, obj);
    const field = row.key === 'tokens' ? 'token' : row.key === 'shapes' ? 'shape' : row.key === 'texts' ? 'text' : row.key === 'images' ? 'image' : 'stroke';
    ops.push({ kind: 'put' + field[0].toUpperCase() + field.slice(1), layer: row.layer, [field]: obj });
    ids.push(obj.id);
  });
  M.sel = ids;
  M.selectedId = ids[0] || '';
  fillWorld();
  syncMask();
  commitSequential(ops);
}
async function renameMap(name) {
  const clean = String(name || '').trim();
  if (!clean || !M.mapId) return;
  await commitIndex({ kind: 'renameMap', mapId: M.mapId, name: clean });
  paint(true, false);
}
async function deleteMap() {
  if (!M.mapId) return;
  if (!window.confirm('Diese Karte wirklich löschen?')) return;
  if (!window.confirm('Endgültig löschen? Das kann nicht rückgängig gemacht werden.')) return;
  M.banner = '';
  const data = await commitIndex({ kind: 'deleteMap', mapId: M.mapId });
  if (!data) return;
  M.mapId = data.mapId || '';
  M.fitted = false;
  await reload({ fitCam: true, force: true });
}
function downloadJsonFile(payload, filename) {
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function safeExportSlug(raw, fallback = 'karte') {
  return String(raw || fallback).replace(/[^\wäöüÄÖÜß\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || fallback;
}
async function fetchImagesForExportMap(mapId, imgIds, outMap) {
  const needed = [...new Set((imgIds || []).filter((id) => id && !outMap.has(id)))];
  if (!needed.length) return;
  if (M.offline) {
    for (const id of needed) {
      const url = await findOfflineImageUrl(id, mapId);
      if (url) outMap.set(id, url);
    }
    return;
  }
  const missing = [];
  for (const id of needed) {
    const cached = M.images.get(id);
    if (cached) outMap.set(id, cached);
    else missing.push(id);
  }
  if (!missing.length) return;
  const queue = [...missing];
  let safety = 0;
  while (queue.length && safety < 40) {
    safety += 1;
    const chunk = queue.splice(0, IMG_BATCH_CHUNK);
    const data = await post({ action: 'images', mapId, imgIds: chunk });
    if (data?.ok && data.images && typeof data.images === 'object') {
      for (const [id, rec] of Object.entries(data.images)) {
        if (rec && typeof rec.dataUrl === 'string' && rec.dataUrl) {
          outMap.set(id, rec.dataUrl);
          M.images.set(id, rec.dataUrl);
        }
      }
      const rem = Array.isArray(data.remaining) ? data.remaining.filter((id) => id && !outMap.has(id)) : [];
      const remSet = new Set(rem);
      if (rem.length) queue.unshift(...rem);
      // Einzel-Fallback für IDs, die weder im Batch noch in remaining zurückkamen (z. B. Thumbnails)
      for (const id of chunk) {
        if (outMap.has(id) || remSet.has(id)) continue;
        const one = await post({ action: 'image', mapId, imgId: id });
        if (one?.ok && one.dataUrl) {
          outMap.set(id, one.dataUrl);
          M.images.set(id, one.dataUrl);
        }
      }
    } else {
      for (const id of chunk) {
        const one = await post({ action: 'image', mapId, imgId: id });
        if (one?.ok && one.dataUrl) {
          outMap.set(id, one.dataUrl);
          M.images.set(id, one.dataUrl);
        }
      }
    }
  }
}
async function exportMap() {
  if (!M.scene) { toast('Keine Karte offen.'); return; }
  const curMeta = (M.index?.maps || []).find((m) => m.id === M.mapId) || null;
  const ownIds = collectMapOwnImgIds(M.scene, canControl() ? M.gm : null, curMeta);
  const imgMap = new Map();
  await fetchImagesForExportMap(M.mapId, ownIds, imgMap);
  const images = {};
  ownIds.forEach((id) => { const url = imgMap.get(id) || M.images.get(id); if (url) images[id] = url; });
  const name = curMeta?.name || 'Karte';
  const thumbId = (curMeta?.thumbId && images[curMeta.thumbId]) ? curMeta.thumbId : '';
  const pack = {
    v: 1,
    name,
    thumbId,
    settings: M.scene.settings,
    fow: canControl() ? ensureSceneFow() : null,
    play: M.scene.play,
    map: M.scene.map,
    gm: canControl() ? M.gm : null,
    images
  };
  downloadJsonFile(pack, `${safeExportSlug(name, 'karte')}.karte.json`);
  toast(`⬇ „${name}“ vollständig exportiert.`);
}
async function exportSelectedMaps(selectedIds) {
  if (!canControl() && !M.offline) { toast('Nur Spielleitung kann Kampagnenkarten exportieren.'); return; }
  if (M.deckBulkBusy) return;
  const allMaps = M.index?.maps || [];
  const selSet = new Set(Array.isArray(selectedIds) ? selectedIds : [...(selectedIds || [])]);
  const targets = allMaps.filter((m) => m && selSet.has(m.id));
  if (!targets.length) { toast('Bitte zuerst mindestens eine Karte auswählen.'); return; }
  M.deckBulkBusy = true;
  M.deckBulkStatus = `Lade 0/${targets.length} Karten…`;
  fillDeck();
  try {
    const exportedMaps = [];
    const imagesById = new Map();
    for (let i = 0; i < targets.length; i++) {
      let meta = targets[i];
      M.deckBulkStatus = `Exportiere ${i + 1}/${targets.length}: ${meta.name || 'Karte'}…`;
      fillDeck();
      let scene = null;
      let gm = null;
      if (meta.id === M.mapId && M.scene) {
        scene = M.scene;
        gm = M.gm || null;
      } else if (M.offline) {
        const pack = await idbGet(meta.id);
        scene = pack ? { settings: pack.settings || {}, fow: normalizeFowDoc(pack.fow), play: pack.play || emptyBags(), map: pack.map || emptyBags() } : null;
        gm = pack?.gm || null;
      } else {
        const data = await post({ action: 'load', mapId: meta.id });
        if (data?.ok && data.scene) {
          scene = data.scene;
          gm = data.gm || null;
          const freshMeta = (data.index?.maps || []).find((m) => m && m.id === meta.id);
          if (freshMeta) meta = { ...meta, ...freshMeta };
        }
      }
      if (!scene) continue;
      const neededIds = collectMapOwnImgIds(scene, gm, meta);
      await fetchImagesForExportMap(meta.id, neededIds, imagesById);
      exportedMaps.push({
        id: meta.id,
        name: meta.name || 'Karte',
        folderId: meta.folderId || '',
        thumbId: (meta.thumbId && (imagesById.get(meta.thumbId) || M.images.get(meta.thumbId))) ? meta.thumbId : '',
        settings: scene.settings || {},
        fow: scene.fow ? normalizeFowDoc(scene.fow) : null,
        play: scene.play || emptyBags(),
        map: scene.map || emptyBags(),
        gm: gm || null
      });
    }
    if (!exportedMaps.length) {
      toast('⚠️ Keine Karten konnten geladen werden.');
      return;
    }
    const campObj = (CLOUD.registry?.campaigns || []).find((c) => c && c.id === M.campId);
    const campName = campObj?.name || (M.offline ? 'Offline-Editor' : 'Kampagne');
    const bundle = buildMapBundlePayload({
      maps: exportedMaps,
      allFolders: mapFoldersList(),
      imagesById,
      campaignName: campName
    });
    const imgCount = Object.keys(bundle.images || {}).length;
    const filename = exportedMaps.length === 1
      ? `${safeExportSlug(exportedMaps[0].name, 'karte')}.karten-paket.json`
      : `${safeExportSlug(campName, 'kampagne')}_${exportedMaps.length}_Karten.karten-paket.json`;
    downloadJsonFile(bundle, filename);
    toast(`📦 ${exportedMaps.length} ${exportedMaps.length === 1 ? 'Karte' : 'Karten'} inkl. ${imgCount} ${imgCount === 1 ? 'Bild' : 'Bildern'} vollständig exportiert!`);
  } catch (err) {
    warnCatch('Karten-Bulk-Export', err);
    toast('⚠️ Export fehlgeschlagen.');
  } finally {
    M.deckBulkBusy = false;
    M.deckBulkStatus = '';
    fillDeck();
  }
}
function rewriteBag(bag, ids) {
  const next = JSON.parse(JSON.stringify(bag || emptyBags()));
  (next.tokens || []).forEach((t) => { if (ids[t.imgId]) t.imgId = ids[t.imgId]; });
  (next.images || []).forEach((im) => { if (ids[im.imgId]) im.imgId = ids[im.imgId]; });
  return next;
}
function openMapImportModal() {
  if (!canControl() && !M.offline) {
    toast('In eine Kampagne importiert nur die Spielleitung. Im Offline-Editor kann jeder importieren.');
    return;
  }
  M.mapImportOpen = true;
  M.mapImportError = '';
  M.mapImportStatus = '';
  if (!M.mapImportItems.length) {
    M.mapImportTargetFolder = (M.deckFolder && M.deckFolder !== '__all__') ? M.deckFolder : '';
  }
  fillMapImportDlg();
}
function closeMapImportModal() {
  if (M.mapImportBusy) return;
  M.mapImportOpen = false;
  M.mapImportItems = [];
  M.mapImportFolders = [];
  M.mapImportError = '';
  M.mapImportStatus = '';
  fillMapImportDlg();
}
async function loadMapImportFiles(fileList, { append = false } = {}) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (!files.length) return;
  if (!canControl() && !M.offline) {
    toast('In eine Kampagne importiert nur die Spielleitung. Im Offline-Editor kann jeder importieren.');
    return;
  }
  const nextItems = append ? [...(M.mapImportItems || [])] : [];
  const nextFolders = append ? [...(M.mapImportFolders || [])] : [];
  const errors = [];
  let addedMaps = 0;

  for (let fi = 0; fi < files.length; fi++) {
    const file = files[fi];
    const fname = String(file.name || 'karte.json');
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt);
      const res = parseMapImportPayload(parsed, fname);
      if (!res.ok) {
        errors.push(files.length === 1 ? res.error : `${fname}: ${res.error}`);
        continue;
      }
      const ns = `impf_${Date.now().toString(36)}_${fi}_${Math.random().toString(36).slice(2, 5)}_`;
      const fMap = new Map();
      (res.folders || []).forEach((f) => {
        const nsId = ns + f.id;
        fMap.set(f.id, nsId);
      });
      (res.folders || []).forEach((f) => {
        nextFolders.push({
          id: fMap.get(f.id),
          name: f.name,
          parentId: f.parentId && fMap.has(f.parentId) ? fMap.get(f.parentId) : '',
          open: f.open !== false
        });
      });
      (res.items || []).forEach((it) => {
        const mappedFid = it.folderId && fMap.has(it.folderId) ? fMap.get(it.folderId) : '';
        nextItems.push({
          ...it,
          localId: newId('mi_'),
          folderId: mappedFid
        });
        addedMaps += 1;
      });
    } catch (e) {
      errors.push(files.length === 1 ? 'Datei nicht lesbar (ungültiges JSON).' : `${fname}: Ungültiges JSON.`);
    }
  }
  M.mapImportOpen = true;
  if (addedMaps > 0) {
    M.mapImportItems = nextItems;
    M.mapImportFolders = nextFolders;
    if (nextFolders.length > 0 && (!append || !M.mapImportTargetFolder)) {
      M.mapImportTargetFolder = '__keep__';
    } else if (!nextFolders.length && M.mapImportTargetFolder === '__keep__') {
      M.mapImportTargetFolder = (M.deckFolder && M.deckFolder !== '__all__') ? M.deckFolder : '';
    }
  } else if (!append) {
    M.mapImportItems = [];
    M.mapImportFolders = [];
  }
  M.mapImportError = errors.length ? errors.slice(0, 3).join(' · ') + (errors.length > 3 ? ` (+${errors.length - 3} weitere)` : '') : '';
  fillMapImportDlg();
  if (addedMaps > 0 && !errors.length) {
    toast(`📄 ${addedMaps} ${addedMaps === 1 ? 'Karte' : 'Karten'} bereit zum Importieren.`);
  } else if (addedMaps > 0 && errors.length) {
    toast(`⚠️ ${addedMaps} bereit, ${errors.length} Datei(en) übersprungen.`);
  } else if (errors.length) {
    toast(`⚠️ ${errors[0]}`);
  }
}
async function runMapImport({ openAfter = false } = {}) {
  if (!canControl() && !M.offline) {
    toast('In eine Kampagne importiert nur die Spielleitung.');
    return;
  }
  const items = Array.isArray(M.mapImportItems) ? M.mapImportItems.filter(Boolean) : [];
  if (!items.length || M.mapImportBusy) return;
  M.mapImportBusy = true;
  M.mapImportError = '';
  M.mapImportStatus = 'Bereite Import vor…';
  fillMapImportDlg();

  const hadNoMaps = !(M.index?.maps || []).length;
  const importedIds = [];
  const failedNames = [];
  try {
    // 1. Zielordner planen / anlegen
    const useKeepFolders = M.mapImportTargetFolder === '__keep__' && (M.mapImportFolders || []).length > 0;
    let folderIdMap = new Map();
    if (useKeepFolders) {
      const plan = planImportFolders(mapFoldersList(), M.mapImportFolders, () => newId('mfld_'));
      folderIdMap = plan.folderIdMap;
      if (plan.createdCount > 0) {
        M.mapImportStatus = `Erstelle ${plan.createdCount} ${plan.createdCount === 1 ? 'Ordner' : 'Ordner'}…`;
        fillMapImportDlg();
        if (M.offline) {
          const indexRec = (await idbGet('index')) || { maps: [], mapFolders: [], activeMapId: '' };
          indexRec.mapFolders = plan.nextFolders;
          await idbPut('index', indexRec);
        } else {
          await commitMapLayout({ mapFolders: plan.nextFolders });
        }
      }
    }
    const resolveTargetFolderId = (item) => {
      if (useKeepFolders) return item.folderId ? (folderIdMap.get(item.folderId) || '') : '';
      return (M.mapImportTargetFolder && M.mapImportTargetFolder !== '__keep__') ? M.mapImportTargetFolder : '';
    };

    if (M.offline) {
      const indexRec = (await idbGet('index')) || { maps: [], mapFolders: [], activeMapId: '' };
      if (!Array.isArray(indexRec.maps)) indexRec.maps = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        M.mapImportStatus = `Importiere Karte ${i + 1}/${items.length}: ${item.name || 'Karte'}…`;
        fillMapImportDlg();
        const id = newId('map_');
        const folderId = resolveTargetFolderId(item);
        const idMap = {};
        const remappedImages = {};
        for (const [oldId, url] of Object.entries(item.images || {})) {
          if (typeof url !== 'string' || !url) continue;
          const freshImgId = newId('im_');
          idMap[oldId] = freshImgId;
          remappedImages[freshImgId] = url;
          M.images.set(freshImgId, url);
        }
        const entry = { id, name: String(item.name || 'Import').trim() || 'Import' };
        if (folderId) entry.folderId = folderId;
        if (item.thumbId && idMap[item.thumbId]) entry.thumbId = idMap[item.thumbId];
        indexRec.maps.push(entry);
        if (!indexRec.activeMapId) indexRec.activeMapId = id;
        const settings = { ...(item.settings || {}) };
        if (settings.bgImageId && idMap[settings.bgImageId]) settings.bgImageId = idMap[settings.bgImageId];
        else if (settings.bgImageId && !idMap[settings.bgImageId]) settings.bgImageId = '';
        const pack = {
          ...emptyPack(entry.name),
          settings,
          fow: normalizeFowDoc(item.fow),
          play: rewriteBag(item.play, idMap),
          map: rewriteBag(item.map, idMap),
          gm: item.gm ? rewriteBag(item.gm, idMap) : blankGm(),
          images: remappedImages
        };
        await idbPut(id, pack);
        importedIds.push(id);
      }
      await idbPut('index', indexRec);
    } else {
      // 2. Alle Bilder über alle Karten dedupliziert hochladen (nach identischem DataURL!)
      const dataUrlToNewId = new Map();
      const uniqueUploads = [];
      for (const item of items) {
        for (const url of Object.values(item.images || {})) {
          if (typeof url !== 'string' || !url || dataUrlToNewId.has(url)) continue;
          const nid = newId('im_');
          dataUrlToNewId.set(url, nid);
          uniqueUploads.push({ imgId: nid, dataUrl: url });
        }
      }
      if (uniqueUploads.length) {
        let uploadedCount = 0;
        let cursor = 0;
        const worker = async () => {
          while (cursor < uniqueUploads.length) {
            const job = uniqueUploads[cursor++];
            let res = await post({ action: 'upload', imgId: job.imgId, dataUrl: job.dataUrl, skipGallery: true });
            if (!res?.ok) {
              res = await post({ action: 'upload', imgId: job.imgId, dataUrl: job.dataUrl, skipGallery: true });
            }
            if (res?.ok && res.imgId) {
              dataUrlToNewId.set(job.dataUrl, res.imgId);
              M.images.set(res.imgId, job.dataUrl);
            } else {
              dataUrlToNewId.delete(job.dataUrl);
            }
            uploadedCount += 1;
            M.mapImportStatus = `Lade Bilder hoch (${uploadedCount}/${uniqueUploads.length})…`;
            fillMapImportDlg();
          }
        };
        await Promise.all(Array.from({ length: Math.min(3, uniqueUploads.length) }, worker));
      }

      // 3. Karten nacheinander sauber anlegen & Szene inkl. FoW/Wände/GM-Ebene speichern
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const mapName = String(item.name || 'Import').trim() || 'Import';
        M.mapImportStatus = `Importiere Karte ${i + 1}/${items.length}: ${mapName}…`;
        fillMapImportDlg();
        const idMap = {};
        for (const [oldId, url] of Object.entries(item.images || {})) {
          const mapped = dataUrlToNewId.get(url);
          if (mapped) idMap[oldId] = mapped;
        }
        const mapId = newId('map_');
        const folderId = resolveTargetFolderId(item);
        const newThumbId = (item.thumbId && idMap[item.thumbId]) ? idMap[item.thumbId] : '';
        const createOp = { kind: 'createMap', id: mapId, name: mapName, folderId, thumbId: newThumbId };
        let created = await commitIndex(createOp, { silent: true });
        if (!created) {
          created = await commitIndex(createOp);
        }
        if (!created) {
          failedNames.push(mapName);
          continue;
        }
        if (newThumbId) {
          const createdEntry = (created.index?.maps || []).find((m) => m && m.id === mapId);
          if (!createdEntry || createdEntry.thumbId !== newThumbId) {
            const thumbSet = await commitIndex({ kind: 'setMapThumb', mapId, imgId: newThumbId }, { silent: true });
            if (!thumbSet) await commitIndex({ kind: 'setMapThumb', mapId, imgId: newThumbId });
          }
        }
        const settings = { ...(item.settings || {}) };
        if (settings.bgImageId && idMap[settings.bgImageId]) settings.bgImageId = idMap[settings.bgImageId];
        else if (settings.bgImageId && !idMap[settings.bgImageId]) settings.bgImageId = '';
        const sceneRes = await post({
          action: 'mutate',
          mapId,
          op: {
            kind: 'importScene',
            layer: 'play',
            settings,
            fow: item.fow ? normalizeFowDoc(item.fow) : null,
            play: rewriteBag(item.play, idMap),
            map: rewriteBag(item.map, idMap),
            gm: item.gm ? rewriteBag(item.gm, idMap) : null
          }
        });
        if (!sceneRes?.ok) {
          failedNames.push(mapName);
          continue;
        }
        importedIds.push(mapId);
      }
    }

    M.mapImportBusy = false;
    M.mapImportStatus = '';
    if (importedIds.length) {
      M.mapImportOpen = false;
      M.mapImportItems = [];
      M.mapImportFolders = [];
      M.mapImportError = '';
      fillMapImportDlg();
      if (openAfter || hadNoMaps || !M.mapId) {
        M.mapId = importedIds[0];
        M.fitted = false;
        await reload({ fitCam: true, force: true });
      } else {
        M.deckOpen = true;
        await reload({ quiet: false, force: true });
        const deck = $('mapDeck');
        if (deck) deck.dataset.sig = '';
        fillDeck();
      }
      if (failedNames.length) {
        toast(`⚠️ ${importedIds.length} importiert, ${failedNames.length} fehlgeschlagen.`);
      } else {
        toast(openAfter
          ? `📥 ${importedIds.length} ${importedIds.length === 1 ? 'Karte' : 'Karten'} importiert & geöffnet!`
          : `📥 ${importedIds.length} ${importedIds.length === 1 ? 'Karte' : 'Karten'} vollständig importiert!`);
      }
    } else {
      M.mapImportError = failedNames.length
        ? `Import fehlgeschlagen (${failedNames.slice(0, 3).join(', ')}).`
        : 'Keine Karte konnte importiert werden.';
      fillMapImportDlg();
      toast('⚠️ Karten-Import fehlgeschlagen.');
    }
  } catch (err) {
    warnCatch('Karten-Import', err);
    M.mapImportBusy = false;
    M.mapImportStatus = '';
    M.mapImportError = 'Unerwarteter Fehler beim Importieren.';
    fillMapImportDlg();
    toast('⚠️ Karten-Import fehlgeschlagen.');
  }
}
async function importMapFiles(fileList) {
  await loadMapImportFiles(fileList, { append: M.mapImportOpen && (M.mapImportItems || []).length > 0 });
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
  if (hexOk(t.bgColor)) t.bgColor = t.bgColor;
  else delete t.bgColor;
  if (!['sans', 'arial', 'serif', 'mono', 'cursive'].includes(t.fontFamily)) delete t.fontFamily;
  t.seq = (t.seq || 0) + 1;
  await commit({ kind: 'putText', layer: hit.layer, text: t });
  fillWorld();
}
async function saveSettings(partial) {
  if (!canControl() || !M.scene) return;
  const read = (id, fallback) => { const el = $(id); return el ? el.value : fallback; };
  const meters = Number(String(read('mapMeters', M.scene.settings.metersPerCell)).replace(',', '.'));
  const bgColor = partial?.bgColor || read('mapBgColor', M.scene.settings.bgColor);
  const outerBgColor = partial?.outerBgColor || read('mapOuterBgColor', M.scene.settings.outerBgColor || '#d4d4d8');
  const gridColor = partial?.gridColor || read('mapGridColor', M.scene.settings.gridColor);
  const rawFowMode = partial && partial.fowMode !== undefined ? partial.fowMode : fowModeNow();
  const fowMode = rawFowMode === 'static' ? 'static' : (rawFowMode === 'dynamic' ? 'dynamic' : 'off');
  const rawDim = partial && partial.fowDimOpacity !== undefined ? Number(partial.fowDimOpacity) : fowDimOpacityNow();
  const fowDimOpacity = Number.isFinite(rawDim) ? clamp(Math.round(rawDim * 100) / 100, 0.1, 0.95) : 0.62;
  const op = {
    kind: 'settings',
    gridOn: partial && partial.gridOn !== undefined ? partial.gridOn : Boolean(M.scene.settings.gridOn),
    metersPerCell: Number.isFinite(meters) ? meters : 1,
    cols: toInt(partial?.cols ?? read('mapCols', M.scene.settings.cols), 40),
    rows: toInt(partial?.rows ?? read('mapRows', M.scene.settings.rows), 28),
    bgColor: hexOk(bgColor) ? bgColor : '#d4d4d8',
    outerBgColor: hexOk(outerBgColor) ? outerBgColor : '#d4d4d8',
    gridColor: hexOk(gridColor) ? gridColor : '#64748b',
    fowMode,
    fowDimOpacity
  };
  M.scene.settings.gridOn = op.gridOn;
  M.scene.settings.metersPerCell = op.metersPerCell;
  M.scene.settings.cols = op.cols;
  M.scene.settings.rows = op.rows;
  M.scene.settings.bgColor = op.bgColor;
  M.scene.settings.outerBgColor = op.outerBgColor;
  M.scene.settings.gridColor = op.gridColor;
  M.scene.settings.fowMode = op.fowMode;
  M.scene.settings.fowDimOpacity = op.fowDimOpacity;
  if (op.fowMode !== 'dynamic' && M.fowShape === 'wall') M.fowShape = 'rect';
  if (op.fowMode === 'off') flushFowPoly({ cancel: true });
  syncLayersBar();
  syncChrome();
  fillWorld();
  const dlg = $('mapGearDlg');
  if (dlg) dlg.dataset.sig = '';
  fillGear({ force: Boolean(partial && (partial.fowMode !== undefined || partial.gridOn !== undefined)) });
  const side = $('mapSide');
  if (side) side.dataset.sig = '';
  fillSide();
  await commit(op);
  paint(false);
}
function placeToken(charId, label, at, extra = {}) {
  const key = extra.actorId || charId;
  const def = M.index?.tokenDefaults?.[key] || {};
  const w = def.w || 64;
  const h = def.h || 64;
  const raw = { x: at.x - w / 2, y: at.y - h / 2, w, h };
  const box = snapBox(raw, !M.scene?.settings?.gridOn);
  const isUnlinked = Boolean(charId && (extra.unlinked !== undefined ? extra.unlinked : def.unlinked));
  const snap = isUnlinked ? snapshotCharResources(charId) : null;
  const defVis = def.vision ? normalizeVision(def.vision) : null;
  const token = {
    id: newId('tok_'),
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    charId: charId || '',
    label: label || charRow(charId)?.name || 'Token',
    imgId: extra.imgId || (charId && M.index?.charImages?.[charId]) || '',
    actorId: extra.actorId || '',
    bars: Array.isArray(def.bars) ? def.bars.slice() : ['lp', 'mlp'],
    barPlace: ['below', 'above', 'over-top', 'over-bottom'].includes(def.barPlace) ? def.barPlace : 'below',
    namePlace: def.namePlace === 'above' ? 'above' : 'below',
    ...(isUnlinked ? { unlinked: true, values: snap.values, maxValues: snap.maxValues } : {}),
    ...(defVis ? { vision: defVis } : {}),
    z: nextTopZ('play'),
    seq: 1,
    owner: low(CLOUD.currentUser)
  };
  addLocal('play', 'tokens', token);
  M.place = null;
  M.banner = '';
  M.tool = 'select';
  M.selectedId = token.id;
  M.sel = [token.id];
  fillWorld();
   commit({ kind: 'putToken', layer: 'play', token });
   rememberNew('play', token.id, 'token');
}
function placeImage(at) {
  const pending = M.place;
  if (!pending || pending.kind !== 'image') return;
  const targetLayer = M.layer === 'walls' ? 'map' : M.layer;
  const rawX = at.x - pending.w / 2;
  const rawY = at.y - pending.h / 2;
  const gridOn = Boolean(M.scene?.settings?.gridOn);
  const image = {
    id: newId('imo_'),
    imgId: pending.imgId,
    x: gridOn ? Math.round(rawX / CELL) * CELL : Math.round(rawX),
    y: gridOn ? Math.round(rawY / CELL) * CELL : Math.round(rawY),
    w: Math.max(16, Math.round(pending.w)),
    h: Math.max(16, Math.round(pending.h)),
    z: nextTopZ(targetLayer),
    rot: 0,
    seq: 1,
    owner: low(CLOUD.currentUser)
  };
  addLocal(targetLayer, 'images', image);
  M.place = null;
  M.tool = 'select';
  fillWorld();
  commit({ kind: 'putImage', layer: targetLayer, image });
  rememberNew(targetLayer, image.id, 'image');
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
const MAX_CLIENT_IMG = 5250000;
const MAX_SERVER_IMG = 5400000;
function fileToDataUrl(file) {
  return new Promise((resolve) => {
    const rd = new FileReader();
    rd.onload = (ev) => resolve(String(ev.target?.result || ''));
    rd.onerror = () => resolve('');
    rd.readAsDataURL(file);
  });
}
function fitSquareThumb(file, size = 360) {
  return new Promise(async (resolve) => {
    const raw = await fileToDataUrl(file);
    if (!raw) { resolve(''); return; }
    const im = new Image();
    im.onload = () => {
      const iw = im.naturalWidth || im.width || 1;
      const ih = im.naturalHeight || im.height || 1;
      const cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, size, size);
      const scale = Math.min(size / iw, size / ih);
      const dw = Math.max(1, Math.round(iw * scale));
      const dh = Math.max(1, Math.round(ih * scale));
      const dx = Math.floor((size - dw) / 2);
      const dy = Math.floor((size - dh) / 2);
      ctx.drawImage(im, dx, dy, dw, dh);
      let out = '';
      try { out = cv.toDataURL('image/webp', 0.88); } catch (e) {}
      if (!out || !out.startsWith('data:image/webp')) {
        try { out = cv.toDataURL('image/png'); } catch (e) {}
      }
      if (!out || out.length > MAX_CLIENT_IMG) {
        try { out = cv.toDataURL('image/jpeg', 0.86); } catch (e) {}
      }
      resolve(out || raw);
    };
    im.onerror = () => resolve(raw);
    im.src = raw;
  });
}
function reencodeImageFromImg(im, maxDim, quality, fallbackRaw) {
  let w = im.naturalWidth || im.width || 1;
  let h = im.naturalHeight || im.height || 1;
  if (maxDim > 0 && (w > maxDim || h > maxDim)) {
    if (w > h) { h = Math.max(1, Math.round(h * maxDim / w)); w = maxDim; }
    else { w = Math.max(1, Math.round(w * maxDim / h)); h = maxDim; }
  }
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return fallbackRaw;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(im, 0, 0, w, h);
  let out = '';
  try { out = cv.toDataURL('image/webp', quality); } catch (e) {}
  if (!out || !out.startsWith('data:image/webp')) {
    try { out = cv.toDataURL('image/jpeg', quality); } catch (e) {}
  }
  return out || fallbackRaw;
}
function loadImageElement(src) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}
async function onFile(file) {
  if (!file) return;
  const baseName = String(file.name || '').replace(/\.[^.]+$/, '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 48);
  M.uploadName = baseName || '';
  if (M.thumbFor) {
    const thumbUrl = await fitSquareThumb(file, 360);
    uploadImage(thumbUrl);
    return;
  }
  const raw = await fileToDataUrl(file);
  if (/^data:image\/(?:webp|jpeg|png|gif);base64,/.test(raw) && raw.length <= MAX_CLIENT_IMG) {
    uploadImage(raw);
    return;
  }
  const im = await loadImageElement(raw);
  if (!im) { uploadImage(raw); return; }
  const steps = [
    [8192, 0.92],
    [6144, 0.88],
    [4096, 0.90],
    [4096, 0.82],
    [3200, 0.84],
    [2560, 0.82],
    [2048, 0.78],
    [1600, 0.72]
  ];
  let url = raw;
  for (const [maxDim, q] of steps) {
    url = reencodeImageFromImg(im, maxDim, q, raw);
    if (url.length <= MAX_CLIENT_IMG) break;
  }
  uploadImage(url);
}
async function uploadImage(dataUrl) {
  if (!/^data:image\/(?:webp|jpeg|png|gif);base64,/.test(dataUrl)) {
    toast('Bildformat nicht unterstützt (erlaubt: PNG, JPEG, WebP, GIF).');
    M.thumbFor = '';
    M.uploadName = '';
    return;
  }
  if (dataUrl.length > MAX_SERVER_IMG) {
    const kb = Math.round(dataUrl.length * 0.75 / 1024);
    const maxKb = Math.round(MAX_SERVER_IMG * 0.75 / 1024);
    toast(`Bild-Dateigröße zu groß (${kb} KB, maximal ${maxKb} KB).`);
    M.thumbFor = '';
    M.uploadName = '';
    return;
  }
  const imgId = newId('im_');
  const thumbFor = M.thumbFor;
  const galOnly = Boolean(M.galUploadOnly);
  M.galUploadOnly = false;
  const targetGalFolder = (!thumbFor && !M.charImgId && !M.actorImgId && !M.hoImgUpload && M.galFolder && M.galFolder !== '__all__') ? M.galFolder : '';
  const uploadName = M.uploadName || (thumbFor ? 'Thumbnail' : (M.hoImgUpload ? 'Handout-Bild' : 'Bild'));
  M.uploadName = '';
  const data = await post({
    action: 'upload',
    imgId,
    dataUrl,
    tokenFor: thumbFor ? '' : (M.charImgId || ''),
    skipGallery: Boolean(thumbFor),
    folderId: targetGalFolder,
    name: thumbFor ? 'Thumbnail' : uploadName
  });
  if (!data?.ok) { M.hoImgUpload = false; toast(data?.error || 'Upload fehlgeschlagen.'); return; }
  M.images.set(data.imgId, dataUrl);
  if (data.index) M.index = data.index;
  if (M.hoImgUpload) {
    M.hoImgUpload = false;
    if (M.handoutModal?.draft) {
      syncHandoutDraftFromDom();
      M.handoutModal.draft.imgId = data.imgId;
      fillHandoutDlg({ force: true });
    }
    return;
  }
  if (thumbFor) {
    M.thumbFor = '';
    await commitIndex({ kind: 'setMapThumb', mapId: thumbFor, imgId: data.imgId });
    const dlg = $('mapGearDlg');
    if (dlg) dlg.dataset.sig = '';
    fillDeck();
    fillGear();
    return;
  }
  if (M.charImgId) {
    if (!M.index?.charImages?.[M.charImgId]) await commitIndex({ kind: 'setCharImage', charId: M.charImgId, imgId: data.imgId });
    M.charImgId = '';
    $('mapSide').dataset.sig = '';
    fillSide();
    fillWorld();
    fillTokOptDlg({ force: true });
    return;
  }
  if (M.actorImgId) {
    await commitIndex({ kind: 'putActor', id: M.actorImgId, imgId: data.imgId });
    M.actorImgId = '';
    $('mapSide').dataset.sig = '';
    fillSide();
    fillWorld();
    fillTokOptDlg({ force: true });
    return;
  }
  if (galOnly) {
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    toast(`„${uploadName}“ in die Galerie hochgeladen.`);
    return;
  }
  const dim = await measureUrl(dataUrl);
  const long = Math.max(dim.w, dim.h, 1);
  const scale = Math.min(1, (8 * CELL) / long);
  const w = M.dropStretch ? Math.max(CELL, Math.round(dim.w / CELL) * CELL) : Math.max(32, Math.round(dim.w * scale));
  const h = M.dropStretch ? Math.max(CELL, Math.round(dim.h / CELL) * CELL) : Math.max(32, Math.round(dim.h * scale));
  M.dropStretch = false;
  const box = stageBox();
  const center = box ? { x: (box.width / 2 - M.cam.x) / M.cam.s, y: (box.height / 2 - M.cam.y) / M.cam.s } : { x: 200, y: 200 };
  M.place = { kind: 'image', imgId: data.imgId, w, h, natW: dim.w, natH: dim.h };
  placeImage(center);
  M.banner = '';
  M.tool = 'select';
}
function measureUrl(url) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve({ w: im.naturalWidth || 512, h: im.naturalHeight || 512 });
    im.onerror = () => resolve({ w: 512, h: 512 });
    im.src = url;
  });
}
async function deleteMany(pairs) {
  holdLoads += 1;
  try {
    pairs.forEach(({ id }) => gone.add(id));
    hideFloats();
    pushUndo(pairs.map(({ id, layer }) => rememberExisting(layer, id)).filter(Boolean));
    const by = {};
    pairs.forEach(({ id, layer }) => {
      const bag = layerDoc(layer);
      if (!bag) return;
      ['tokens', 'strokes', 'images', 'shapes', 'texts'].forEach((key) => {
        if (Array.isArray(bag[key])) bag[key] = bag[key].filter((x) => x && x.id !== id);
      });
      (by[layer] = by[layer] || []).push(id);
    });
    M.selectedId = '';
    M.sel = [];
    fillWorld();
    syncMask();
    fillSide();
    fillGear();
    for (const [layer, ids] of Object.entries(by)) await commit({ kind: 'del', layer, ids });
  } finally {
    holdLoads = Math.max(0, holdLoads - 1);
    if (!holdLoads && loadAgain && !gesture) { loadAgain = false; reload({ quiet: true }); }
  }
}
async function deleteObj(id, layer) {
  const hit = findObj(layer, id);
  if (!hit || !canDelete(hit.obj)) return;
  await deleteMany([{ id, layer }]);
}
async function toggleBar(id, key, on) {
  const hit = findObj(M.layer, id) || findObj('play', id) || selected();
  if (!hit || hit.kind !== 'token') return;
  const bars = new Set(tokenBarsList(hit.obj));
  if (on) bars.add(key); else bars.delete(key);
  hit.obj.bars = [...bars];
  hit.obj.seq = (hit.obj.seq || 0) + 1;
  M.gearDirty = true;
  fillWorld();
  syncPop();
  await commit({ kind: 'putToken', layer: hit.layer, token: hit.obj });
}

function ensureLiveSvg() {
  const overlay = $('mapOverlay');
  if (!overlay) return null;
  let svg = $('mapLiveSvg');
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'mapLiveSvg';
    svg.setAttribute('class', 'map-live-svg');
    overlay.appendChild(svg);
  }
  const { w, h } = worldSize();
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.style.width = w + 'px';
  svg.style.height = h + 'px';
  return svg;
}
function remoteStrokesHost() {
  const svg = ensureLiveSvg();
  if (!svg) return null;
  let g = $('mapRemoteStrokes');
  if (!g || g.parentNode !== svg) {
    if (g) g.remove();
    g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.id = 'mapRemoteStrokes';
    const preview = $('mapPreview');
    if (preview && preview.parentNode === svg) svg.insertBefore(g, preview);
    else svg.appendChild(g);
  }
  return g;
}
function previewHost() {
  const svg = ensureLiveSvg();
  if (!svg) return null;
  let g = $('mapPreview');
  if (!g || g.parentNode !== svg) {
    if (g) g.remove();
    g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.id = 'mapPreview';
    svg.appendChild(g);
  }
  return g;
}
function rulersHost() {
  const svg = ensureLiveSvg();
  if (!svg) return null;
  let g = $('mapRulers');
  if (!g || g.parentNode !== svg) {
    if (g) g.remove();
    g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.id = 'mapRulers';
    svg.appendChild(g);
  }
  return g;
}
function previewLine(points, color, width) {
  const g = previewHost();
  if (!g) return;
  if (!points || points.length < 2) { g.innerHTML = ''; return; }
  const pts = points.map((p) => {
    const x = Array.isArray(p) ? p[0] : p.x;
    const y = Array.isArray(p) ? p[1] : p.y;
    return `${Math.round(x)},${Math.round(y)}`;
  }).join(' ');
  g.innerHTML = `<polyline points="${pts}" fill="none" stroke="${hexOk(color) ? color : objColor()}" stroke-opacity="${objOpacity({ opacity: M.opacity })}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"></polyline>`;
}
function measureStrokeMetrics(distWorld, userPx = M.measureWidth) {
  const s = Math.max(0.05, Number(M.cam.s) || 1);
  const inv = 1 / s;
  const g = gridSpec();
  const gridSpan = Math.max(g.cols, g.rows, 4);
  const gridFactor = clamp(0.85 + Math.log10(gridSpan / 10 + 1) * 0.22, 0.85, 1.25);
  const px = clamp(Number(userPx) || 4, 1, 12) * gridFactor;
  const strokeW = px * inv;
  const arrowPx = clamp(px * 3.1, 8, 28);
  const maxArrowForDist = distWorld > 1 ? Math.max(strokeW * 1.4, distWorld * 0.34) : strokeW * 1.6;
  const arrowLen = Math.min(arrowPx * inv, maxArrowForDist);
  const arrowH = arrowLen * 0.72;
  return { strokeW, arrowLen, arrowH };
}
function normalizeRulerPoints(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((p) => {
    const x = Array.isArray(p) ? Number(p[0]) : Number(p?.x);
    const y = Array.isArray(p) ? Number(p[1]) : Number(p?.y);
    return (Number.isFinite(x) && Number.isFinite(y)) ? { x, y } : null;
  }).filter(Boolean).slice(0, 32);
}
function rulerAlphaFromTransparency(transp) {
  const t = Number.isFinite(Number(transp)) ? clamp(Math.round(Number(transp)), 0, 90) : 45;
  return clamp(Math.round((100 - t)) / 100, 0.1, 1);
}
function rulerUserLabel() {
  return String(CLOUD.currentUser || (CLOUD.isAdmin ? 'Admin' : '')).trim();
}
function renderSingleRuler(r, isOwn) {
  const pts = normalizeRulerPoints(r?.points);
  if (pts.length < 2) return { svg: '', label: '' };
  const color = hexOk(r.color) ? r.color : '#38bdf8';
  const mode = ['line', 'square', 'radius', 'angle', 'beam'].includes(r.mode) ? r.mode : 'line';
  const angle = clamp(toInt(r.angle, 45), 1, 179);
  const alpha = rulerAlphaFromTransparency(r.transparency ?? 45);
  const mPerCell = M.scene?.settings?.metersPerCell || 1;

  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const ldx = last.x - prev.x;
  const ldy = last.y - prev.y;
  const lastLen = Math.hypot(ldx, ldy);
  let totalDist = 0;
  for (let i = 1; i < pts.length; i++) {
    totalDist += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  const refDist = mode === 'line' ? (lastLen || totalDist) : Math.hypot(last.x - pts[0].x, last.y - pts[0].y);
  const { strokeW, arrowLen, arrowH } = measureStrokeMetrics(refDist, r.width ?? 4);
  const sw = strokeW.toFixed(2);
  let inner = '';
  let customLabel = '';

  if (mode === 'square' || mode === 'beam' || mode === 'radius' || mode === 'angle') {
    const a = pts[0];
    const b = last;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (mode === 'square') {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      const x0 = dx >= 0 ? a.x : a.x - side;
      const y0 = dy >= 0 ? a.y : a.y - side;
      inner += `<rect x="${x0}" y="${y0}" width="${side}" height="${side}" fill="${color}" fill-opacity="0.32" stroke="${color}" stroke-width="${sw}"/>`;
      const endX = x0 + (dx >= 0 ? side : 0);
      const endY = y0 + (dy >= 0 ? side : 0);
      const ddx = endX - a.x;
      const ddy = endY - a.y;
      const dLen = Math.hypot(ddx, ddy);
      if (dLen > arrowLen * 0.6) {
        const ux = ddx / dLen;
        const uy = ddy / dLen;
        const nx = -uy;
        const ny = ux;
        const bx = endX - ux * (arrowLen * 0.85);
        const by = endY - uy * (arrowLen * 0.85);
        const lx = endX - ux * arrowLen + nx * (arrowH / 2);
        const ly = endY - uy * arrowLen + ny * (arrowH / 2);
        const rx = endX - ux * arrowLen - nx * (arrowH / 2);
        const ry = endY - uy * arrowLen - ny * (arrowH / 2);
        inner += `<line x1="${a.x}" y1="${a.y}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="${(strokeW * 0.75).toFixed(2)}" stroke-dasharray="6 4"/>`;
        inner += `<polygon points="${endX},${endY} ${lx},${ly} ${rx},${ry}" fill="${color}"/>`;
      }
      const sideMeters = (side / CELL * mPerCell).toFixed(1).replace('.', ',');
      customLabel = `${sideMeters} m × ${sideMeters} m`;
      totalDist = side;
    } else if (mode === 'beam') {
      if (dist > 0.5) {
        const ux = dx / dist;
        const uy = dy / dist;
        const nx = -uy;
        const ny = ux;
        const halfW = CELL / 2;
        const p1 = `${a.x + nx * halfW},${a.y + ny * halfW}`;
        const p2 = `${b.x + nx * halfW},${b.y + ny * halfW}`;
        const p3 = `${b.x - nx * halfW},${b.y - ny * halfW}`;
        const p4 = `${a.x - nx * halfW},${a.y - ny * halfW}`;
        inner += `<polygon points="${p1} ${p2} ${p3} ${p4}" fill="${color}" fill-opacity="0.38" stroke="${color}" stroke-width="${(strokeW * 0.65).toFixed(2)}"/>`;
        if (dist > arrowLen * 0.6) {
          const bx = b.x - ux * (arrowLen * 0.85);
          const by = b.y - uy * (arrowLen * 0.85);
          const lx = b.x - ux * arrowLen + nx * (arrowH / 2);
          const ly = b.y - uy * arrowLen + ny * (arrowH / 2);
          const rx = b.x - ux * arrowLen - nx * (arrowH / 2);
          const ry = b.y - uy * arrowLen - ny * (arrowH / 2);
          inner += `<line x1="${a.x}" y1="${a.y}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="${sw}" stroke-linecap="butt"/>`;
          inner += `<polygon points="${b.x},${b.y} ${lx},${ly} ${rx},${ry}" fill="${color}"/>`;
        }
      }
      totalDist = dist;
    } else if (mode === 'radius') {
      inner += `<circle cx="${a.x}" cy="${a.y}" r="${dist}" fill="${color}" fill-opacity="0.62" stroke="${color}" stroke-width="${sw}"/>`;
    } else {
      const dir = Math.atan2(dy, dx);
      const half = angle * Math.PI / 360;
      const p1x = a.x + Math.cos(dir - half) * dist;
      const p1y = a.y + Math.sin(dir - half) * dist;
      const p2x = a.x + Math.cos(dir + half) * dist;
      const p2y = a.y + Math.sin(dir + half) * dist;
      inner += `<path d="M ${a.x} ${a.y} L ${p1x} ${p1y} A ${dist} ${dist} 0 0 1 ${p2x} ${p2y} Z" fill="${color}" fill-opacity="0.62" stroke="${color}" stroke-width="${(strokeW * 0.65).toFixed(2)}"/>`;
    }
    if (mode === 'radius' || mode === 'angle') {
      const hasArrow = dist > arrowLen * 0.6;
      if (hasArrow) {
        const ux = dx / dist;
        const uy = dy / dist;
        const nx = -uy;
        const ny = ux;
        const bx = b.x - ux * (arrowLen * 0.85);
        const by = b.y - uy * (arrowLen * 0.85);
        const lx = b.x - ux * arrowLen + nx * (arrowH / 2);
        const ly = b.y - uy * arrowLen + ny * (arrowH / 2);
        const rx = b.x - ux * arrowLen - nx * (arrowH / 2);
        const ry = b.y - uy * arrowLen - ny * (arrowH / 2);
        inner += `<line x1="${a.x}" y1="${a.y}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="${sw}" stroke-linecap="butt"/>`;
        inner += `<polygon points="${b.x},${b.y} ${lx},${ly} ${rx},${ry}" fill="${color}"/>`;
      } else {
        inner += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"/>`;
      }
      totalDist = dist;
    }
    inner += `<circle cx="${a.x}" cy="${a.y}" r="${(strokeW * 0.95).toFixed(2)}" fill="${color}"/>`;
  } else {
    const wp = computeRulerWaypoints(pts, CELL, mPerCell);
    const linePts = wp.pts;
    if (linePts.length < 2) return { svg: '', label: '' };
    if (wp.totalDist < 2) {
      const p0 = linePts[0];
      const svg = `<g data-ruler-key="${esc(r.key || '')}" opacity="${alpha.toFixed(2)}"><circle cx="${p0.x}" cy="${p0.y}" r="${(strokeW * 0.95).toFixed(2)}" fill="${color}" stroke="#0f172a" stroke-width="${(strokeW * 0.35).toFixed(2)}"/></g>`;
      return { svg, label: '' };
    }
    const lpLast = linePts[linePts.length - 1];
    const lpPrev = linePts[linePts.length - 2];
    const wdx = lpLast.x - lpPrev.x;
    const wdy = lpLast.y - lpPrev.y;
    const wLastLen = Math.hypot(wdx, wdy);
    const hasArrow = wLastLen > arrowLen * 0.6;
    let drawPts = linePts;
    let arrowPoly = '';
    if (hasArrow) {
      const ux = wdx / wLastLen;
      const uy = wdy / wLastLen;
      const nx = -uy;
      const ny = ux;
      const bx = lpLast.x - ux * (arrowLen * 0.85);
      const by = lpLast.y - uy * (arrowLen * 0.85);
      const lx = lpLast.x - ux * arrowLen + nx * (arrowH / 2);
      const ly = lpLast.y - uy * arrowLen + ny * (arrowH / 2);
      const rx = lpLast.x - ux * arrowLen - nx * (arrowH / 2);
      const ry = lpLast.y - uy * arrowLen - ny * (arrowH / 2);
      drawPts = [...linePts.slice(0, -1), { x: bx, y: by }];
      arrowPoly = `<polygon points="${lpLast.x},${lpLast.y} ${lx},${ly} ${rx},${ry}" fill="${color}"/>`;
    }
    const polyStr = drawPts.map((p) => `${p.x},${p.y}`).join(' ');
    inner += `<polyline points="${polyStr}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="butt" stroke-linejoin="round"/>`;
    inner += arrowPoly;
    // Startpunkt + alle Wegpunkt-Achsen klar markieren
    const dotR = (strokeW * 1.15).toFixed(2);
    const ringW = (strokeW * 0.35).toFixed(2);
    linePts.slice(0, -1).forEach((p, idx) => {
      inner += `<circle cx="${p.x}" cy="${p.y}" r="${idx === 0 ? (strokeW * 0.95).toFixed(2) : dotR}" fill="${color}" stroke="#0f172a" stroke-width="${ringW}"/>`;
    });
    const svg = `<g data-ruler-key="${esc(r.key || '')}" opacity="${alpha.toFixed(2)}">${inner}</g>`;
    const labels = wp.nodes.map((n) => {
      const scr = worldToScreen(n.x, n.y);
      const whoBadge = (n.isEnd && !isOwn && r.user) ? `<span class="map-measure-node-who" style="--rc:${esc(color)}">${esc(r.user)}</span>` : '';
      return `<div class="map-measure-node ${n.isEnd ? 'is-end' : 'is-cp'} ${isOwn ? 'own' : 'remote'}" style="left:${Math.round(scr.x)}px;top:${Math.round(scr.y - 6)}px;border-color:${esc(color)}">${whoBadge}<span>${esc(n.label)}</span></div>`;
    }).join('');
    return { svg, label: labels };
  }

  const svg = `<g data-ruler-key="${esc(r.key || '')}" opacity="${alpha.toFixed(2)}">${inner}</g>`;
  const meters = totalDist / CELL * mPerCell;
  const anchorA = pts[0];
  const anchorB = last;
  const mid = worldToScreen((anchorA.x + anchorB.x) / 2, (anchorA.y + anchorB.y) / 2);
  const sDx = (anchorB.x - anchorA.x) * (M.cam.s || 1);
  const sDy = (anchorB.y - anchorA.y) * (M.cam.s || 1);
  const sLen = Math.hypot(sDx, sDy) || 1;
  let offX = (-sDy / sLen) * 16;
  let offY = (sDx / sLen) * 16;
  if (offY > 4) { offX = -offX; offY = -offY; }
  const whoTag = (!isOwn && r.user) ? `<span class="map-measure-who" style="--rc:${esc(color)}">${esc(r.user)}</span>` : '';
  const textLbl = customLabel || `${meters.toFixed(1).replace('.', ',')} m`;
  const label = `<div class="map-measure ${isOwn ? 'own' : 'remote'}" style="left:${Math.round(mid.x + offX)}px;top:${Math.round(mid.y + offY - 6)}px;border-color:${esc(color)}">${whoTag}<span>${textLbl}</span></div>`;
  return { svg, label };
}
function pruneExpiredRulers() {
  const now = Date.now();
  for (const [k, r] of M.rulers.entries()) {
    if (k === LIVE_TAB_ID) continue;
    const ttl = r.sticky ? 300000 : 18000;
    if (now - (r.updatedAt || 0) > ttl) M.rulers.delete(k);
  }
}
function renderAllRulers() {
  pruneExpiredRulers();
  const g = rulersHost();
  const host = $('mapMeasures');
  if (!g && !host) return;
  let svgParts = '';
  let labelParts = '';
  for (const [k, r] of M.rulers.entries()) {
    const res = renderSingleRuler(r, k === LIVE_TAB_ID);
    svgParts += res.svg;
    labelParts += res.label;
  }
  if (g) g.innerHTML = svgParts;
  if (host) host.innerHTML = labelParts;
}
function setOwnRuler(points, { sticky = false, immediate = false, forceMode = '' } = {}) {
  const pts = normalizeRulerPoints(points);
  if (pts.length < 2) {
    clearOwnRuler({ immediate: true });
    return;
  }
  const ruler = {
    key: LIVE_TAB_ID,
    user: rulerUserLabel(),
    mode: forceMode || M.measureMode,
    angle: M.measureAngle,
    color: rulerColor(),
    width: M.measureWidth,
    transparency: M.measureTransparency,
    points: pts,
    sticky: Boolean(sticky),
    updatedAt: Date.now()
  };
  M.rulers.set(LIVE_TAB_ID, ruler);
  M.stickyMeasure = sticky ? ruler : null;
  renderAllRulers();
  emitOwnRulerLive(ruler, { immediate });
}
function liveRtcPacket(op, { reliable = false } = {}) {
  if (!mayBroadcast(op)) return { sentCount: 0, openPeers: 0, allCovered: false };
  return sendRtcPacket({
    type: 'map_op',
    campaignId: M.campId,
    mapId: M.mapId,
    senderTabId: LIVE_TAB_ID,
    ephemeral: true,
    op
  }, { reliable });
}

function isLocalDraggingId(id) {
  if (!gesture || gesture.type !== 'drag' || !id) return false;
  if (gesture.id === id) return true;
  return Boolean(gesture.items?.some((it) => it && it.id === id));
}

function finishRemoteMoveEntry(t, snapToTarget = false) {
  if (!t) return;
  const found = findObj(t.layer, t.id);
  const el = (t.el && t.el.isConnected) ? t.el : (mount?.querySelector(`.map-hit[data-id="${CSS.escape(t.id)}"]`) || null);
  if (el) el.classList.remove('is-remote-moving');
  if (!found) return;
  const finalX = snapToTarget ? t.targetX : t.curX;
  const finalY = snapToTarget ? t.targetY : t.curY;
  if (t.isPointGeom) {
    if (snapToTarget && Array.isArray(t.finalPoints)) {
      found.obj.points = t.finalPoints;
      syncPolyBounds(found.obj);
    } else if (t.basePoints) {
      shiftStroke(found.obj, t.basePoints, finalX - t.baseX, finalY - t.baseY);
    }
    paintPointsEl(found.obj, found.kind);
  } else {
    found.obj.x = finalX;
    found.obj.y = finalY;
    positionHit(t.id, found.obj, found.kind);
  }
}

function cancelRemoteMove(layer, id) {
  if (!id) return;
  const keys = layer ? [`${layer}::${id}`] : [`play::${id}`, `map::${id}`];
  for (const k of keys) {
    const t = remoteMoveTargets.get(k);
    if (!t) continue;
    remoteMoveTargets.delete(k);
    finishRemoteMoveEntry(t, false);
  }
}

function ensureLiveAnimLoop() {
  if (liveAnimRaf) return;
  liveAnimLastMs = performance.now();
  liveAnimRaf = requestAnimationFrame(stepLiveAnim);
}

function stepLiveAnim(nowMs) {
  liveAnimRaf = 0;
  const dt = Math.min(0.05, Math.max(0.001, (nowMs - (liveAnimLastMs || nowMs)) / 1000));
  liveAnimLastMs = nowMs;

  if (remoteMoveTargets.size) {
    const alpha = 1 - Math.exp(-22 * dt);
    let selTouched = false;
    const selSet = new Set([M.selectedId, ...(M.sel || [])].filter(Boolean));
    let playMoved = false;
    const groups = new Map();
    for (const [key, t] of [...remoteMoveTargets.entries()]) {
      if (isLocalDraggingId(t.id) || nowMs - t.updatedAt > 9000) {
        remoteMoveTargets.delete(key);
        if (t.el) t.el.classList.remove('is-remote-moving');
        if (!isLocalDraggingId(t.id)) finishRemoteMoveEntry(t, false);
        continue;
      }
      const found = findObj(t.layer, t.id);
      if (!found) {
        remoteMoveTargets.delete(key);
        continue;
      }
      const gk = t.groupKey || key;
      let grp = groups.get(gk);
      if (!grp) {
        grp = { maxDist: 0, entries: [] };
        groups.set(gk, grp);
      }
      const dist = Math.hypot(t.targetX - t.curX, t.targetY - t.curY);
      if (dist > grp.maxDist) grp.maxDist = dist;
      grp.entries.push({ key, t, found });
    }
    for (const grp of groups.values()) {
      const done = grp.maxDist < 0.35;
      for (const { key, t, found } of grp.entries) {
        if (done) {
          t.curX = t.targetX;
          t.curY = t.targetY;
          remoteMoveTargets.delete(key);
          finishRemoteMoveEntry(t, true);
        } else {
          t.curX += (t.targetX - t.curX) * alpha;
          t.curY += (t.targetY - t.curY) * alpha;
          const offX = t.curX - t.baseX;
          const offY = t.curY - t.baseY;
          if (t.isPointGeom && t.basePoints) {
            shiftStroke(found.obj, t.basePoints, offX, offY);
          } else {
            found.obj.x = t.curX;
            found.obj.y = t.curY;
          }
          if (!t.el || !t.el.isConnected) {
            t.el = mount?.querySelector(`.map-hit[data-id="${CSS.escape(t.id)}"]`) || null;
          }
          if (t.el) {
            t.el.classList.add('is-remote-moving');
            t.el.style.transform = `translate3d(${offX}px, ${offY}px, 0) rotate(${t.baseRot}deg)`;
          }
        }
        if (t.layer === 'play') playMoved = true;
        if (selSet.has(t.id)) selTouched = true;
      }
    }
    if (playMoved && fowModeNow() === 'dynamic') scheduleDragFow();
    if (selTouched) {
      syncMask();
      syncPop();
    }
  }

  if (remoteRulerTargets.size) {
    const rAlpha = 1 - Math.exp(-24 * dt);
    let rulersDirty = false;
    for (const [key, rt] of [...remoteRulerTargets.entries()]) {
      const ruler = M.rulers.get(key);
      if (!ruler || !rt.targetPts?.length || nowMs - rt.updatedAt > 20000) {
        remoteRulerTargets.delete(key);
        continue;
      }
      let maxErr = 0;
      const nextPts = rt.targetPts.map((tp, i) => {
        const cp = rt.curPts[i] || rt.curPts[rt.curPts.length - 1] || tp;
        const dx = tp.x - cp.x;
        const dy = tp.y - cp.y;
        const dist = Math.hypot(dx, dy);
        if (dist > maxErr) maxErr = dist;
        if (dist < 0.35) return { x: tp.x, y: tp.y };
        return { x: cp.x + dx * rAlpha, y: cp.y + dy * rAlpha };
      });
      rt.curPts = nextPts;
      ruler.points = nextPts;
      rulersDirty = true;
      if (maxErr < 0.35) remoteRulerTargets.delete(key);
    }
    if (rulersDirty) renderAllRulers();
  }

  if (remoteMoveTargets.size || remoteRulerTargets.size) {
    liveAnimRaf = requestAnimationFrame(stepLiveAnim);
  }
}

function enqueueRemoteMove(layer, id, x, y, seq = 0, { snapImmediate = false, groupKey = '', finalPoints = null } = {}) {
  if (!id || layer === 'gm') return false;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (isLocalDraggingId(id)) return false;
  const found = findObj(layer, id);
  if (!found) return false;
  const isPointGeom = hasPointGeom(found.obj, found.kind);
  const curSeq = found.obj.seq || 0;
  if (seq > 0 && seq < curSeq) return false;
  if (seq > curSeq) found.obj.seq = seq;
  const key = `${layer}::${id}`;
  const existing = remoteMoveTargets.get(key);
  const curBox = isPointGeom ? boxOf(found.obj, found.kind) : null;
  const startX = existing ? existing.curX : (isPointGeom ? curBox.x : nnum(found.obj.x));
  const startY = existing ? existing.curY : (isPointGeom ? curBox.y : nnum(found.obj.y));
  const dist = Math.hypot(x - startX, y - startY);
  if (snapImmediate || (!groupKey && (dist < 0.35 || dist > 2400))) {
    if (existing) {
      remoteMoveTargets.delete(key);
      if (existing.el) existing.el.classList.remove('is-remote-moving');
    }
    if (isPointGeom) {
      if (Array.isArray(finalPoints)) {
        found.obj.points = finalPoints;
        syncPolyBounds(found.obj);
      } else if (found.obj.points?.length) {
        const dx = x - curBox.x;
        const dy = y - curBox.y;
        shiftStroke(found.obj, found.obj.points, dx, dy);
      }
      paintPointsEl(found.obj, found.kind);
    } else {
      found.obj.x = x;
      found.obj.y = y;
      positionHit(id, found.obj, found.kind);
    }
    return true;
  }
  const el = (existing?.el && existing.el.isConnected)
    ? existing.el
    : (mount?.querySelector(`.map-hit[data-id="${CSS.escape(id)}"]`) || null);
  const baseX = existing ? existing.baseX : startX;
  const baseY = existing ? existing.baseY : startY;
  const basePoints = existing ? existing.basePoints : (isPointGeom ? copyPts(found.obj.points) : null);
  remoteMoveTargets.set(key, {
    id,
    layer,
    kind: found.kind,
    isPointGeom,
    el,
    baseRot: nnum(found.obj.rot),
    baseX,
    baseY,
    basePoints,
    finalPoints: Array.isArray(finalPoints) ? finalPoints : null,
    curX: startX,
    curY: startY,
    targetX: x,
    targetY: y,
    groupKey: String(groupKey || ''),
    seq: found.obj.seq || 0,
    updatedAt: performance.now()
  });
  ensureLiveAnimLoop();
  return true;
}

function applyIncomingMoveOp(op) {
  if (!op || typeof op !== 'object') return;
  if (op.clear) return;
  const list = Array.isArray(op.items) && op.items.length
    ? op.items
    : (op.id ? [op] : []);
  const gk = (list.length > 1 || op.batchId) ? String(op.batchId || op.ownerKey || op.key || 'grp') : '';
  for (const it of list) {
    if (!it || !it.id || it.layer === 'gm') continue;
    enqueueRemoteMove(it.layer || 'play', it.id, Number(it.x), Number(it.y), Number(it.seq) || 0, { groupKey: gk });
  }
}

function emitOwnMoveLive(items, { clear = false, immediate = false, batchId = '' } = {}) {
  if (M.offline || !M.campId || !M.mapId) return;
  if (clear) {
    moveRtcLanded = false;
    if (ownMoveEphemeralSent) {
      ownMoveEphemeralSent = false;
      post({ action: 'ephemeral', op: 'move', mapId: M.mapId, ownerKey: LIVE_TAB_ID, clear: true }).catch(() => {});
    }
    return;
  }
  const clean = (Array.isArray(items) ? items : []).filter((it) => it && it.id && it.layer !== 'gm').slice(0, 200);
  if (!clean.length) return;
  const now = Date.now();
  const batch = batchId || (clean.length > 1 ? LIVE_TAB_ID : '');
  const payloadFor = (list) => (list.length === 1 && !batch
    ? {
        kind: 'move',
        ownerKey: LIVE_TAB_ID,
        user: rulerUserLabel(),
        layer: list[0].layer,
        id: list[0].id,
        x: list[0].x,
        y: list[0].y,
        seq: list[0].seq,
        items: list
      }
    : {
        kind: 'move',
        ownerKey: LIVE_TAB_ID,
        batchId: batch || LIVE_TAB_ID,
        user: rulerUserLabel(),
        layer: list[0].layer,
        items: list
      });
  if (immediate || now - moveRtcSendAt >= 33) {
    moveRtcSendAt = now;
    moveRtcLanded = rtcFullyLanded(liveRtcPacket(payloadFor(clean), { reliable: false }));
  }
  if (!moveRtcLanded) {
    if (immediate || now - moveBroadcastSendAt >= 110) {
      moveBroadcastSendAt = now;
      const chunks = chunkMoveItems(clean, 2600);
      for (const chunk of (chunks.length ? chunks : [clean])) {
        broadcast(payloadFor(chunk), { ephemeral: true, skipRtc: true });
      }
    }
    if (immediate || now - moveEphemeralSendAt >= 450) {
      moveEphemeralSendAt = now;
      ownMoveEphemeralSent = true;
      post({ action: 'ephemeral', op: 'move', mapId: M.mapId, ownerKey: LIVE_TAB_ID, user: rulerUserLabel(), items: clean }).catch(() => {});
    }
  }
}

function compactStrokePts(raw, maxPts = 140) {
  if (!Array.isArray(raw) || raw.length < 2) return [];
  const norm = [];
  for (const p of raw) {
    const x = Array.isArray(p) ? Number(p[0]) : Number(p?.x);
    const y = Array.isArray(p) ? Number(p[1]) : Number(p?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    norm.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  }
  if (norm.length <= maxPts) return norm;
  const out = [norm[0]];
  const step = (norm.length - 1) / (maxPts - 1);
  for (let i = 1; i < maxPts - 1; i++) {
    out.push(norm[Math.round(i * step)]);
  }
  out.push(norm[norm.length - 1]);
  return out;
}

function renderRemoteStrokes() {
  const g = remoteStrokesHost();
  if (!g) return;
  if (!remoteStrokes.size) {
    if (g.innerHTML) g.innerHTML = '';
    return;
  }
  const s = Math.max(0.15, Number(M.cam.s) || 1);
  const inv = 1 / s;
  let html = '';
  for (const st of remoteStrokes.values()) {
    if (!st || !Array.isArray(st.points) || st.points.length < 2 || st.layer === 'gm') continue;
    const pts = st.points.map((p) => `${p[0]},${p[1]}`).join(' ');
    const col = hexOk(st.color) ? st.color : '#f43f5e';
    const w = clamp(Number(st.width) || 4, 1, 80);
    const op = clamp(Number(st.opacity ?? 1), 0.05, 1);
    html += `<polyline class="map-remote-stroke" points="${pts}" fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"></polyline>`;
    const tip = st.points[st.points.length - 1];
    if (tip && st.user) {
      const fs = (11 * inv).toFixed(1);
      const offY = (16 * inv).toFixed(1);
      html += `<text class="map-remote-stroke-lbl" x="${tip[0]}" y="${(tip[1] - Number(offY)).toFixed(1)}" font-size="${fs}" fill="${col}">${esc(st.user)}</text>`;
    }
  }
  g.innerHTML = html;
}

function pruneRemoteStrokes() {
  const now = Date.now();
  let changed = false;
  for (const [k, st] of remoteStrokes.entries()) {
    if (!st || now - (st.updatedAt || 0) > 12000) {
      remoteStrokes.delete(k);
      changed = true;
    }
  }
  if (changed) renderRemoteStrokes();
}

function applyIncomingStroke(ownerKey, op) {
  const key = String(ownerKey || '').trim();
  if (!key || key === LIVE_TAB_ID) return;
  if (op?.clear) {
    if (remoteStrokes.delete(key)) renderRemoteStrokes();
    return;
  }
  const layer = String(op?.layer || 'play');
  if (layer !== 'play' && layer !== 'map') return;
  const pts = compactStrokePts(op?.points, 180);
  if (pts.length < 2) return;
  remoteStrokes.set(key, {
    key,
    user: String(op.user || '').slice(0, 40),
    layer,
    color: hexOk(op.color) ? op.color : '#f43f5e',
    width: clamp(Number(op.width) || 4, 1, 80),
    opacity: clamp(Number(op.opacity ?? 1), 0.05, 1),
    points: pts,
    updatedAt: Number(op.updatedAt) || Date.now()
  });
  renderRemoteStrokes();
}

function emitOwnStrokeLive(points, layer, { clear = false, immediate = false } = {}) {
  if (M.offline || !M.campId || !M.mapId || layer === 'gm') return;
  if (clear) {
    const clr = { kind: 'stroke', ownerKey: LIVE_TAB_ID, layer: layer === 'map' ? 'map' : 'play', clear: true };
    liveRtcPacket(clr, { reliable: true });
    broadcast(clr, { ephemeral: true, skipRtc: true });
    if (ownStrokeEphemeralSent) {
      ownStrokeEphemeralSent = false;
      post({ action: 'ephemeral', op: 'stroke', mapId: M.mapId, ownerKey: LIVE_TAB_ID, clear: true }).catch(() => {});
    }
    return;
  }
  if (!Array.isArray(points) || points.length < 2) return;
  const now = Date.now();
  const base = {
    kind: 'stroke',
    ownerKey: LIVE_TAB_ID,
    user: rulerUserLabel(),
    layer: layer === 'map' ? 'map' : 'play',
    color: objColor(),
    width: M.width,
    opacity: objOpacity({ opacity: M.opacity }),
    points: compactStrokePts(points, 140)
  };
  if (immediate || now - strokeRtcSendAt >= 33) {
    strokeRtcSendAt = now;
    strokeRtcLanded = rtcFullyLanded(liveRtcPacket(base, { reliable: false }));
  }
  if (!strokeRtcLanded) {
    if (immediate || now - strokeBroadcastSendAt >= 110) {
      strokeBroadcastSendAt = now;
      const small = base.points.length > 95 ? { ...base, points: compactStrokePts(points, 95) } : base;
      broadcast(small, { ephemeral: true, skipRtc: true });
    }
    if (immediate || now - strokeEphemeralSendAt >= 450) {
      strokeEphemeralSendAt = now;
      ownStrokeEphemeralSent = true;
      post({ action: 'ephemeral', op: 'stroke', mapId: M.mapId, ...base }).catch(() => {});
    }
  }
}

function clearOwnRuler({ immediate = true } = {}) {
  const had = M.rulers.has(LIVE_TAB_ID) || Boolean(M.stickyMeasure);
  M.rulers.delete(LIVE_TAB_ID);
  M.stickyMeasure = null;
  renderAllRulers();
  if (!had && !immediate) return;
  if (!M.offline && M.campId && M.mapId) {
    const clr = { kind: 'measure', ownerKey: LIVE_TAB_ID, clear: true };
    liveRtcPacket(clr, { reliable: true });
    broadcast(clr, { ephemeral: true, skipRtc: true });
    post({ action: 'ephemeral', op: 'measure', mapId: M.mapId, ownerKey: LIVE_TAB_ID, clear: true }).catch(() => {});
  }
}
function emitOwnRulerLive(ruler, { immediate = false } = {}) {
  if (!M.measureBroadcast || M.offline || !M.campId || !M.mapId || !ruler) return;
  const now = Date.now();
  const pts = ruler.points.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
  const payload = {
    kind: 'measure',
    ownerKey: LIVE_TAB_ID,
    user: ruler.user,
    points: pts,
    a: pts[0],
    b: pts[pts.length - 1],
    mode: ruler.mode,
    angle: ruler.angle,
    color: ruler.color,
    width: ruler.width,
    transparency: ruler.transparency,
    sticky: Boolean(ruler.sticky)
  };
  if (immediate || now - rulerRtcSendAt >= 33) {
    rulerRtcSendAt = now;
    rulerRtcLanded = rtcFullyLanded(liveRtcPacket(payload, { reliable: Boolean(immediate) }));
  }
  if (immediate || (!rulerRtcLanded && now - rulerBroadcastSendAt >= 110)) {
    rulerBroadcastSendAt = now;
    broadcast(payload, { ephemeral: true, skipRtc: true });
  }
  if (immediate || (!rulerRtcLanded && now - ephemeralMoveSendAt >= 480)) {
    ephemeralMoveSendAt = now;
    post({ action: 'ephemeral', op: 'measure', mapId: M.mapId, ...payload }).catch(() => {});
  }
}
function applyIncomingRuler(ownerKey, op) {
  const key = String(ownerKey || '').trim();
  if (!key || key === LIVE_TAB_ID) return;
  if (op.clear) {
    remoteRulerTargets.delete(key);
    if (M.rulers.delete(key)) renderAllRulers();
    return;
  }
  let pts = normalizeRulerPoints(op.points);
  if (pts.length < 2 && op.a && op.b) pts = normalizeRulerPoints([op.a, op.b]);
  if (pts.length < 2) return;
  const prevRuler = M.rulers.get(key);
  const prevTarget = remoteRulerTargets.get(key);
  const existingPts = prevTarget?.curPts || prevRuler?.points || null;
  const shouldInterp = Boolean(existingPts && existingPts.length >= 2 && existingPts.length <= pts.length);
  const startPts = shouldInterp
    ? pts.map((tp, i) => existingPts[i] ? { x: existingPts[i].x, y: existingPts[i].y } : { x: existingPts[existingPts.length - 1].x, y: existingPts[existingPts.length - 1].y })
    : pts;
  M.rulers.set(key, {
    key,
    user: String(op.user || '').slice(0, 40),
    mode: ['line', 'square', 'radius', 'angle', 'beam'].includes(op.mode) ? op.mode : 'line',
    angle: clamp(toInt(op.angle, 45), 1, 179),
    color: hexOk(op.color) ? op.color : '#38bdf8',
    width: clamp(Number(op.width) || 4, 1, 12),
    transparency: Number.isFinite(Number(op.transparency)) ? clamp(Math.round(Number(op.transparency)), 0, 90) : 45,
    points: startPts,
    sticky: Boolean(op.sticky),
    updatedAt: Number(op.updatedAt) || Date.now()
  });
  if (shouldInterp) {
    remoteRulerTargets.set(key, {
      curPts: startPts,
      targetPts: pts,
      updatedAt: performance.now()
    });
    ensureLiveAnimLoop();
  } else {
    remoteRulerTargets.delete(key);
    renderAllRulers();
  }
}
function rememberPingId(id) {
  if (!id) return true;
  if (M.seenPingIds.has(id)) return false;
  M.seenPingIds.add(id);
  if (M.seenPingIds.size > 80) {
    const first = M.seenPingIds.values().next().value;
    if (first !== undefined) M.seenPingIds.delete(first);
  }
  return true;
}
async function pollMapEphemeral() {
  if (M.offline || !M.campId || !M.mapId || document.hidden || ephemeralInFlight) return;
  const mapAtReq = M.mapId;
  ephemeralInFlight = true;
  let data = null;
  try {
    data = await post({ action: 'ephemeral', op: 'poll', mapId: mapAtReq, tabId: LIVE_TAB_ID }).catch(() => null);
  } finally {
    ephemeralInFlight = false;
  }
  if (!data?.ok || M.mapId !== mapAtReq) return;
  (data.signals || []).forEach((sig) => {
    if (sig && sig.from && sig.from !== LIVE_TAB_ID) {
      handleMapRtcSignal({ ...sig, campId: M.campId, mapId: mapAtReq });
    }
  });
  const liveKeys = new Set();
  (data.rulers || []).forEach((r) => {
    if (!r || !r.key || r.key === LIVE_TAB_ID) return;
    liveKeys.add(r.key);
    const cur = M.rulers.get(r.key);
    if (!cur || (r.updatedAt || 0) >= (cur.updatedAt || 0)) {
      applyIncomingRuler(r.key, r);
    }
  });
  const rtcStats = getRtcStats();
  const nowPoll = Date.now();
  let removed = false;
  for (const [k, r] of M.rulers.entries()) {
    if (k === LIVE_TAB_ID) continue;
    const staleMs = r?.sticky ? 120000 : (rtcStats.allCovered ? 15000 : 3500);
    if (!liveKeys.has(k) && nowPoll - (r.updatedAt || 0) > staleMs) {
      M.rulers.delete(k);
      remoteRulerTargets.delete(k);
      removed = true;
    }
  }
  if (removed) renderAllRulers();
  const liveStrokeKeys = new Set();
  (data.strokes || []).forEach((st) => {
    if (!st || !st.key || st.key === LIVE_TAB_ID) return;
    liveStrokeKeys.add(st.key);
    const cur = remoteStrokes.get(st.key);
    if (!cur || (st.updatedAt || 0) >= (cur.updatedAt || 0)) {
      applyIncomingStroke(st.key, st);
    }
  });
  let strokeRemoved = false;
  const strokeStaleMs = rtcStats.allCovered ? 10000 : 3500;
  for (const [k, st] of remoteStrokes.entries()) {
    if (!liveStrokeKeys.has(k) && nowPoll - (st.updatedAt || 0) > strokeStaleMs) {
      remoteStrokes.delete(k);
      strokeRemoved = true;
    }
  }
  if (strokeRemoved) renderRemoteStrokes();
  (data.moves || []).forEach((m) => {
    if (!m || !m.key || m.key === LIVE_TAB_ID) return;
    applyIncomingMoveOp(m);
  });
  (data.pings || []).forEach((p) => applyIncomingPing(p));
  (data.shows || []).forEach((sh) => applyIncomingShow(sh));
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
  el.style.transform = `rotate(${nnum(obj?.rot)}deg)`;
}

function selectionHits() {
  const ids = new Set([M.selectedId, ...(M.sel || [])].filter(Boolean));
  const out = [];
  ['play', 'map', 'gm'].forEach((layer) => {
    const bag = layerDoc(layer);
    if (!bag) return;
    [['tokens', 'token'], ['shapes', 'shape'], ['texts', 'text'], ['images', 'image'], ['strokes', 'stroke']].forEach(([key, kind]) => {
      (bag[key] || []).forEach((obj) => { if (obj && ids.has(obj.id)) out.push({ obj, kind }); });
    });
  });
  return out;
}
function syncMask() {
  const overlay = $('mapOverlay');
  if (!overlay) return;
  let mask = $('mapMask');
  if (!mask || mask.parentElement !== overlay) {
    mask?.remove();
    mask = document.createElement('div');
    mask.id = 'mapMask';
    mask.className = 'map-mask';
    mask.innerHTML = '<i data-h="nw" style="left:0;top:0"></i><i data-h="n" style="left:50%;top:0"></i><i data-h="ne" style="left:100%;top:0"></i><i data-h="e" style="left:100%;top:50%"></i><i data-h="se" style="left:100%;top:100%"></i><i data-h="s" style="left:50%;top:100%"></i><i data-h="sw" style="left:0;top:100%"></i><i data-h="w" style="left:0;top:50%"></i><i data-h="rot"></i>';
    overlay.appendChild(mask);
  }
  let group = $('mapGroup');
  if (!group || group.parentElement !== overlay) {
    group?.remove();
    group = document.createElement('div');
    group.id = 'mapGroup';
    group.className = 'map-group';
    overlay.appendChild(group);
  }
  const inv = M.cam.s ? String(1 / M.cam.s) : '1';
  mask.style.setProperty('--inv', inv);
  group.style.setProperty('--inv', inv);
  if (gesture?.type === 'drag' && gesture.visualActive) return;
  mask.classList.remove('is-dragging');
  group.classList.remove('is-dragging');
  group.style.transform = '';
  const hits = selectionHits().filter((h) => findObj(M.layer, h.obj.id) && (h.kind !== 'token' || canControlToken(h.obj)));
  const rawHit = hits.length === 1 && findObj(M.layer, M.selectedId) ? selected() : null;
  const hit = rawHit && (rawHit.kind !== 'token' || canControlToken(rawHit.obj)) ? rawHit : null;
  mask.classList.toggle('on', Boolean(hit));
  if (hit) {
    const b = boxOf(hit.obj, hit.kind);
    mask.style.left = b.x + 'px';
    mask.style.top = b.y + 'px';
    mask.style.width = b.w + 'px';
    mask.style.height = b.h + 'px';
    mask.style.transform = `rotate(${nnum(hit.obj.rot)}deg)`;
  }
  if (hits.length < 2) { group.classList.remove('on', 'grouped'); return; }
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  hits.forEach((h) => {
    const b = boxOf(h.obj, h.kind);
    x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h);
  });
  const isGrouped = Boolean(hits[0]?.obj?.groupId) && hits.every((h) => h.obj.groupId === hits[0].obj.groupId);
  group.classList.add('on');
  group.classList.toggle('grouped', isGrouped);
  group.style.left = x1 + 'px';
  group.style.top = y1 + 'px';
  group.style.width = Math.max(1, x2 - x1) + 'px';
  group.style.height = Math.max(1, y2 - y1) + 'px';
}

function shapeBoxFromDrag(a, b, lockSquare = false) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (lockSquare) {
    const side = Math.max(Math.abs(dx), Math.abs(dy), 1);
    return {
      x: dx < 0 ? a.x - side : a.x,
      y: dy < 0 ? a.y - side : a.y,
      w: side,
      h: side
    };
  }
  const w = Math.max(Math.abs(dx), 1);
  const h = Math.max(Math.abs(dy), 1);
  return {
    x: dx < 0 ? a.x - w : a.x,
    y: dy < 0 ? a.y - h : a.y,
    w,
    h
  };
}

function previewShape(a, b, lockSquare = M.shiftDown) {
  const g = previewHost();
  if (!g) return;
  const box = shapeBoxFromDrag(a, b, Boolean(lockSquare));
  const fill = hexOk(M.fill) ? M.fill : 'none';
  const stroke = hexOk(M.color) ? M.color : 'none';
  const op = objOpacity({ opacity: M.opacity });
  g.innerHTML = M.shapeKind === 'circle'
    ? `<ellipse cx="${box.x + box.w / 2}" cy="${box.y + box.h / 2}" rx="${box.w / 2}" ry="${box.h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${M.width}" opacity="${op}"/>`
    : `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="${fill}" stroke="${stroke}" stroke-width="${M.width}" opacity="${op}"/>`;
}
function polySnapCheck(poly, world, shiftKey, altKey = M.altDown) {
  let raw;
  if (useGridSnap(shiftKey, altKey)) {
    raw = snapToGrid(world);
  } else if (useFreeStraight(shiftKey, altKey) && poly && poly.points.length) {
    const last = poly.points[poly.points.length - 1];
    raw = snapStraightFrom({ x: last[0], y: last[1] }, world);
  } else {
    raw = { x: world.x, y: world.y };
  }
  if (poly && poly.points.length >= 3) {
    const p0 = poly.points[0];
    const scale = M.cam.s || 1;
    const distRaw = Math.hypot((world.x - p0[0]) * scale, (world.y - p0[1]) * scale);
    const distSnap = Math.hypot((raw.x - p0[0]) * scale, (raw.y - p0[1]) * scale);
    if (distRaw <= 16 || distSnap <= 16) {
      return { x: p0[0], y: p0[1], snapStart: true };
    }
  }
  return { x: raw.x, y: raw.y, snapStart: false };
}
function previewPolygon(shiftKey = M.shiftDown) {
  const g = previewHost();
  if (!g) return;
  const poly = M.poly;
  if (!poly || !poly.points.length) { g.innerHTML = ''; return; }
  const pts = poly.points;
  const cur = poly.cursor;
  const snapStart = Boolean(poly.snapStart);
  const stroke = objColor();
  const fill = hexOk(M.fill) ? M.fill : 'none';
  const op = objOpacity({ opacity: M.opacity });
  const inv = 1 / (M.cam.s || 1);
  const allPts = cur && !snapStart ? [...pts, [cur.x, cur.y]] : pts;
  const polyStr = allPts.map((p) => `${Math.round(p[0] * 10) / 10},${Math.round(p[1] * 10) / 10}`).join(' ');
  const fixedStr = pts.map((p) => `${Math.round(p[0] * 10) / 10},${Math.round(p[1] * 10) / 10}`).join(' ');
  const parts = [];
  if (fill !== 'none' && allPts.length >= 3) {
    parts.push(`<polygon points="${polyStr}" fill="${fill}" fill-opacity="${Math.round(op * 65) / 100}" stroke="none"/>`);
  }
  if (pts.length >= 2) {
    parts.push(`<polyline points="${fixedStr}" fill="none" stroke="${stroke}" stroke-width="${M.width}" stroke-opacity="${op}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  if (cur) {
    const last = pts[pts.length - 1];
    const dash = snapStart ? '' : ` stroke-dasharray="${Math.round(8 * inv)} ${Math.round(6 * inv)}"`;
    parts.push(`<line x1="${Math.round(last[0] * 10) / 10}" y1="${Math.round(last[1] * 10) / 10}" x2="${Math.round(cur.x * 10) / 10}" y2="${Math.round(cur.y * 10) / 10}" stroke="${stroke}" stroke-width="${M.width}" stroke-opacity="${op}" stroke-linecap="round"${dash}/>`);
  }
  const dotR = Math.max(2.5, 3.5 * inv);
  for (let i = 1; i < pts.length; i++) {
    parts.push(`<circle cx="${Math.round(pts[i][0] * 10) / 10}" cy="${Math.round(pts[i][1] * 10) / 10}" r="${dotR}" fill="${stroke}" fill-opacity="0.7" stroke="#ffffff" stroke-width="${1.2 * inv}"/>`);
  }
  const p0 = pts[0];
  const haloR = (snapStart ? 13 : 9) * inv;
  const startR = (snapStart ? 6.5 : 4.8) * inv;
  const startRingColor = snapStart ? '#22c55e' : stroke;
  parts.push(`<circle cx="${Math.round(p0[0] * 10) / 10}" cy="${Math.round(p0[1] * 10) / 10}" r="${haloR}" fill="${startRingColor}" fill-opacity="${snapStart ? 0.28 : 0.14}" stroke="${startRingColor}" stroke-width="${(snapStart ? 2.2 : 1.4) * inv}" stroke-opacity="${snapStart ? 0.95 : 0.6}"/>`);
  parts.push(`<circle cx="${Math.round(p0[0] * 10) / 10}" cy="${Math.round(p0[1] * 10) / 10}" r="${startR}" fill="${snapStart ? '#22c55e' : '#ffffff'}" stroke="${startRingColor}" stroke-width="${1.8 * inv}"/>`);
  if (shiftKey && cur && !snapStart) {
    parts.push(`<circle cx="${Math.round(cur.x * 10) / 10}" cy="${Math.round(cur.y * 10) / 10}" r="${4 * inv}" fill="none" stroke="#38bdf8" stroke-width="${1.6 * inv}"/>`);
  }
  g.innerHTML = parts.join('');
}
function cancelPolygon() {
  if (!M.poly) return;
  M.poly = null;
  previewLine(null);
}
function addWallFromPoints(points, closed = false, { color = objColor(), width = M.width } = {}) {
  if (!canControl() || !M.scene) return null;
  const pts = copyPts(points);
  if (pts.length < 2) return null;
  const wall = {
    id: newId('wll_'),
    points: pts,
    closed: Boolean(closed && pts.length >= 3),
    color: hexOk(color) ? color : '#000000',
    width: clamp(toInt(width, 4), 1, 24),
    seq: 1
  };
  const fow = ensureSceneFow();
  fow.walls.push(wall);
  M.wallClearArm = false;
  syncWallsDom();
  renderFowAndVisibility({ stampExplored: false });
  syncChrome();
  commit({ kind: 'putWall', wall });
  return wall;
}
function finishPolygon(closed) {
  const poly = M.poly;
  if (!poly) return;
  M.poly = null;
  previewLine(null);
  const pts = copyPts(poly.points);
  if (pts.length < 2) return;
  const layer = poly.layer || M.layer;
  if (layer === 'walls') {
    addWallFromPoints(pts, Boolean(closed && pts.length >= 3), { color: objColor(), width: M.width });
    return;
  }
  const shape = {
    id: newId('shp_'),
    kind: 'polygon',
    points: pts,
    closed: Boolean(closed && pts.length >= 3),
    x: 0,
    y: 0,
    w: 16,
    h: 16,
    color: M.color,
    fill: M.fill,
    width: M.width,
    opacity: objOpacity({ opacity: M.opacity }),
    owner: low(CLOUD.currentUser),
    seq: 1,
    z: nextTopZ(layer),
    rot: 0
  };
  syncPolyBounds(shape);
  addLocal(layer, 'shapes', shape);
  fillWorld();
  commit({ kind: 'putShape', layer, shape });
  rememberNew(layer, shape.id, 'shape');
}
function previewFowShape(a, b, lockSquare = M.shiftDown) {
  const g = previewHost();
  if (!g) return;
  const box = shapeBoxFromDrag(a, b, Boolean(lockSquare));
  const reveal = M.fowAction !== 'hide';
  const stroke = reveal ? '#22c55e' : '#f43f5e';
  const fill = reveal ? 'rgba(34, 197, 94, 0.22)' : 'rgba(15, 23, 42, 0.55)';
  const inv = 1 / Math.max(0.15, M.cam.s || 1);
  const sw = Math.max(2, 2.5 * inv);
  const dash = `${Math.round(8 * inv)} ${Math.round(5 * inv)}`;
  g.innerHTML = M.fowShape === 'circle'
    ? `<ellipse cx="${box.x + box.w / 2}" cy="${box.y + box.h / 2}" rx="${box.w / 2}" ry="${box.h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-dasharray="${dash}"/>`
    : `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-dasharray="${dash}"/>`;
}
function previewFowPoly(shiftKey = M.shiftDown) {
  const g = previewHost();
  if (!g) return;
  const fp = M.fowPoly;
  if (!fp || !fp.points.length) { g.innerHTML = ''; return; }
  const pts = fp.points;
  const cur = fp.cursor;
  const snapStart = Boolean(fp.snapStart);
  const isWall = fp.kind === 'wall';
  const reveal = M.fowAction !== 'hide';
  const stroke = isWall ? objColor() : (reveal ? '#22c55e' : '#f43f5e');
  const fill = isWall ? 'none' : (reveal ? 'rgba(34, 197, 94, 0.2)' : 'rgba(15, 23, 42, 0.5)');
  const inv = 1 / Math.max(0.15, M.cam.s || 1);
  const sw = Math.max(2.2, (isWall ? 3.2 : 2.5) * inv);
  const allPts = cur && !snapStart ? [...pts, [cur.x, cur.y]] : pts;
  const polyStr = allPts.map((p) => `${Math.round(p[0] * 10) / 10},${Math.round(p[1] * 10) / 10}`).join(' ');
  const fixedStr = pts.map((p) => `${Math.round(p[0] * 10) / 10},${Math.round(p[1] * 10) / 10}`).join(' ');
  const parts = [];
  if (!isWall && allPts.length >= 3) {
    parts.push(`<polygon points="${polyStr}" fill="${fill}" stroke="none"/>`);
  }
  if (pts.length >= 2) {
    parts.push(`<polyline points="${fixedStr}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  if (cur) {
    const last = pts[pts.length - 1];
    const dash = snapStart ? '' : ` stroke-dasharray="${Math.round(8 * inv)} ${Math.round(5 * inv)}"`;
    parts.push(`<line x1="${Math.round(last[0] * 10) / 10}" y1="${Math.round(last[1] * 10) / 10}" x2="${Math.round(cur.x * 10) / 10}" y2="${Math.round(cur.y * 10) / 10}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dash}/>`);
  }
  const dotR = Math.max(2.5, 3.6 * inv);
  for (let i = 1; i < pts.length; i++) {
    parts.push(`<circle cx="${Math.round(pts[i][0] * 10) / 10}" cy="${Math.round(pts[i][1] * 10) / 10}" r="${dotR}" fill="${stroke}" stroke="#ffffff" stroke-width="${1.2 * inv}"/>`);
  }
  const p0 = pts[0];
  const haloR = (snapStart ? 13 : 9) * inv;
  const startR = (snapStart ? 6.5 : 4.8) * inv;
  const startCol = snapStart ? '#22c55e' : stroke;
  parts.push(`<circle cx="${Math.round(p0[0] * 10) / 10}" cy="${Math.round(p0[1] * 10) / 10}" r="${haloR}" fill="${startCol}" fill-opacity="${snapStart ? 0.3 : 0.14}" stroke="${startCol}" stroke-width="${(snapStart ? 2.2 : 1.4) * inv}"/>`);
  parts.push(`<circle cx="${Math.round(p0[0] * 10) / 10}" cy="${Math.round(p0[1] * 10) / 10}" r="${startR}" fill="${snapStart ? '#22c55e' : '#ffffff'}" stroke="${startCol}" stroke-width="${1.8 * inv}"/>`);
  if (shiftKey && cur && !snapStart) {
    parts.push(`<circle cx="${Math.round(cur.x * 10) / 10}" cy="${Math.round(cur.y * 10) / 10}" r="${4 * inv}" fill="none" stroke="#38bdf8" stroke-width="${1.6 * inv}"/>`);
  }
  g.innerHTML = parts.join('');
}
function flushFowPoly({ close = false, cancel = false } = {}) {
  const fp = M.fowPoly;
  if (!fp) return;
  M.fowPoly = null;
  previewLine(null);
  if (cancel || !canControl() || !M.scene) return;
  const pts = copyPts(fp.points);
  if (fp.kind === 'wall') {
    addWallFromPoints(pts, Boolean(close && pts.length >= 3), { color: objColor(), width: M.width });
    return;
  }
  if (pts.length < 3) return;
  const entry = { id: newId('fow_'), op: M.fowAction === 'hide' ? 'hide' : 'reveal', kind: 'polygon', points: pts, at: Date.now() };
  const fow = ensureSceneFow();
  fow.ops.push(entry);
  if (fow.ops.length > 320) fow.ops = fow.ops.slice(-320);
  renderFowAndVisibility({ stampExplored: false });
  commit({ kind: 'fowOp', entry });
}
function deleteWallById(id) {
  if (!canControl() || !M.scene || !id) return;
  const fow = ensureSceneFow();
  const prevLen = fow.walls.length;
  fow.walls = fow.walls.filter((w) => w && w.id !== id);
  if (fow.walls.length === prevLen) return;
  if (M.selectedWallId === id) M.selectedWallId = '';
  M.wallClearArm = false;
  syncWallsDom();
  renderFowAndVisibility({ stampExplored: false });
  syncChrome();
  commit({ kind: 'delWall', id });
}
function updateTokenVision(tokId, layer, patch, { commitNow = true, syncPopover = true } = {}) {
  if (!canControl()) return;
  const hit = findObj(layer || 'play', tokId);
  if (!hit || hit.kind !== 'token') return;
  const cur = normalizeVision(hit.obj.vision);
  const next = normalizeVision({ ...cur, ...patch });
  hit.obj.vision = next;
  hit.obj.seq = (hit.obj.seq || 0) + 1;
  renderFowAndVisibility({ stampExplored: false });
  if (syncPopover) {
    M.gearDirty = true;
    syncPop();
  }
  if (commitNow) {
    commit({ kind: 'setTokenVision', layer: hit.layer, id: hit.obj.id, vision: next });
  }
}
function flushPolygonIfOpen() {
  if (M.poly) {
    if (M.poly.points.length >= 2) finishPolygon(false);
    else cancelPolygon();
  }
  if (M.fowPoly) {
    if (M.fowPoly.kind === 'wall' && M.fowPoly.points.length >= 2) flushFowPoly({ close: false });
    else flushFowPoly({ cancel: true });
  }
}
function parkFloat(el) {
  const stage = $('mapStage');
  if (stage && el && el.parentElement !== stage) stage.appendChild(el);
  if (el) el.style.position = 'absolute';
}
function anchorPop(pop, hit) {
  if (!pop || pop.hidden || !hit) return;
  parkFloat(pop);
  const b = boxOf(hit.obj, 'token');
  const w = pop.offsetWidth || 220;
  const h = pop.offsetHeight || 44;
  if (M.gear) {
    const bottom = worldToScreen(b.x + b.w / 2, b.y + b.h);
    pop.style.left = Math.round(bottom.x - w / 2) + 'px';
    pop.style.top = Math.round(bottom.y + 8) + 'px';
    return;
  }
  const top = worldToScreen(b.x + b.w / 2, b.y);
  pop.style.left = Math.round(top.x - w / 2) + 'px';
  pop.style.top = Math.round(top.y - h - 46) + 'px';
}
function anchorMenu() {
  const menu = $('mapMenu');
  if (!menu || menu.hidden || !M.menuAt) return;
  parkFloat(menu);
  const p = worldToScreen(M.menuAt.x, M.menuAt.y);
  menu.style.left = Math.round(p.x) + 'px';
  menu.style.top = Math.round(p.y) + 'px';
}
function anchorFloats() {
  const pop = $('mapPop');
  const hit = selected();
  if (pop && !pop.hidden && hit && hit.kind === 'token') anchorPop(pop, hit);
  anchorMenu();
}
function hideFloats() {
  const pop = $('mapPop');
  const menu = $('mapMenu');
  if (pop) { pop.hidden = true; pop.innerHTML = ''; pop.dataset.id = ''; }
  if (menu) { menu.hidden = true; menu.innerHTML = ''; }
  M.menuAt = null;
}

function syncPop() {
  const pop = $('mapPop');
  if (!pop) return;
  const layerSel = selectionHits().filter((h) => findObj(M.layer, h.obj.id));
  const hit = layerSel.length === 1 ? selected() : null;
  if (!hit || hit.kind !== 'token' || !canControlToken(hit.obj)) { pop.hidden = true; pop.innerHTML = ''; pop.dataset.id = ''; M.gear = false; return; }
  parkFloat(pop);
  const same = !pop.hidden && pop.dataset.id === hit.obj.id;
  const curTab = canControl() && M.gearTab === 'fow' ? 'fow' : 'general';
  const scroll = pop.scrollTop;
  pop.hidden = false;
  if (pop.querySelector('input:focus') || (same && pop.dataset.gear === (M.gear ? '1' : '0') && pop.dataset.geartab === curTab && !M.gearDirty)) {
    anchorPop(pop, hit);
    return;
  }
   pop.dataset.id = hit.obj.id;
   pop.dataset.gear = M.gear ? '1' : '0';
   pop.dataset.geartab = curTab;
   M.gearDirty = false;
   if (M.gear) {
      const tabBar = canControl()
        ? `<div class="map-pop-tabs" role="tablist">
            <button type="button" class="btn ${curTab === 'general' ? 'on' : ''}" data-map="gear-tab" data-tab="general">${stIcon('settings', 'w-3.5 h-3.5')} Allgemein</button>
            <button type="button" class="btn ${curTab === 'fow' ? 'on' : ''}" data-map="gear-tab" data-tab="fow">${stIcon('eye', 'w-3.5 h-3.5')} Sicht / FoW</button>
          </div>`
        : '';
      if (canControl() && curTab === 'fow') {
        const vis = normalizeVision(hit.obj.vision);
        const radStr = String(vis.radius).replace('.', ',');
        const presets = [60, 90, 120, 180, 360].map((deg) => `<button type="button" class="btn ${vis.angle === deg ? 'on' : ''}" data-map="vis-angle-preset" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" data-deg="${deg}">${deg}°</button>`).join('');
        const dirs = [
          ['north', '↑ Oben (N)'],
          ['east', '→ Rechts (O)'],
          ['south', '↓ Unten (S)'],
          ['west', '← Links (W)']
        ].map(([id, lbl]) => `<button type="button" class="btn ${vis.facing === id ? 'on' : ''}" data-map="vis-facing" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" data-facing="${id}">${lbl}</button>`).join('');
        pop.innerHTML = tabBar
          + `<h3>Dynamische Sicht (nur SL)</h3>`
          + `<label class="map-check"><input type="checkbox" data-map="vis-on" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" ${vis.on ? 'checked' : ''}>Token hat Sichtfeld</label>`
          + `<div class="map-aura-row"><label class="map-aura-rad"><span>Sichtradius</span><input type="text" inputmode="decimal" class="inp" data-map="vis-radius" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" value="${esc(radStr)}" placeholder="10"><span class="map-note">m</span></label></div>`
          + `<div class="map-aura-row"><label class="map-aura-rad"><span>Sichtwinkel</span><input type="number" min="10" max="360" step="5" class="inp" data-map="vis-angle" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" value="${vis.angle}"><span class="map-note">°</span></label></div>`
          + `<div class="map-fow-presets">${presets}</div>`
          + `<h3>Standard-Ausrichtung</h3>`
          + `<div class="map-fow-dir-grid">${dirs}</div>`
          + `<p class="map-note">Der Sichtkegel dreht sich automatisch mit dem Token-Rotationsgriff mit.${fowModeNow() !== 'dynamic' ? ' (Hinweis: Auf dieser Karte ist „Dynamisches Fog of War“ derzeit nicht aktiv.)' : ''}</p>`
          + `<h3>Vorlage</h3><button type="button" class="btn" data-map="save-default" data-id="${esc(hit.obj.id)}">Default-Token inkl. Sicht speichern</button>`;
        pop.scrollTop = scroll;
        anchorPop(pop, hit);
        return;
      }
      const labels = { lp: 'LP', mlp: 'mLP', ap: 'AP', map: 'mAP' };
      const keys = ['lp', 'mlp', 'ap', 'map', ...extraBars(hit.obj.charId).map((x) => x.id)];
      const on = new Set(tokenBarsList(hit.obj));
      const barPlace = hit.obj.barPlace || 'below';
      const namePlace = hit.obj.namePlace === 'above' ? 'above' : 'below';
      const placeBtn = (act, id, label, on) => `<button type="button" class="btn ${on ? 'on' : ''}" data-map="${act}" data-place="${id}">${label}</button>`;
      const canAura = canEditTokenMarkers(hit.obj);
      const auraOn = Boolean(hit.obj.auraOn);
      const auraRadius = parseAuraRadius(hit.obj.auraRadius);
      const auraColor = hexOk(hit.obj.auraColor) ? hit.obj.auraColor : '#38bdf8';
      const auraValStr = auraRadius > 0 ? String(auraRadius).replace('.', ',') : '';
      const auraHtml = canAura
        ? `<h3>Aura</h3>
          <label class="map-check"><input type="checkbox" data-map="aura-on" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" ${auraOn ? 'checked' : ''}>Aura anzeigen</label>
          <div class="map-aura-row">
            <label class="map-aura-rad"><span>Radius</span><input type="text" inputmode="decimal" class="inp" data-map="aura-radius" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" value="${esc(auraValStr)}" placeholder="3"><span class="map-note">m</span></label>
            <input type="color" class="map-aura-col" data-map="aura-color" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" value="${esc(auraColor)}" title="Aura-Farbe wählen" aria-label="Aura-Farbe">
          </div>
          <div class="map-aura-swatches">${AURA_SWATCHES.map((c) => `<button type="button" class="map-aura-sw${auraColor.toLowerCase() === c.toLowerCase() ? ' on' : ''}" style="background:${c}" data-map="aura-swatch" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" data-color="${c}" aria-label="Aura-Farbe ${c}"></button>`).join('')}</div>`
        : '';
      const linkHtml = (canControl() && hit.obj.charId)
        ? `<h3>Charakter-Verknüpfung</h3>
          <label class="map-check"><input type="checkbox" data-map="tok-unlinked" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" ${hit.obj.unlinked ? 'checked' : ''}>Eigenständige Ressourcen (unverknüpft)</label>
          <p class="map-note">${hit.obj.unlinked ? 'Änderungen an LP/mLP/AP/mAP betreffen nur dieses Token.' : 'Änderungen werden live mit dem Charakterbogen synchronisiert.'}</p>`
        : '';
      pop.innerHTML = tabBar + linkHtml + auraHtml + `<h3>Balken zeigen</h3>` + keys.map((k) => `<label class="map-check"><input type="checkbox" data-map="bar" data-id="${esc(hit.obj.id)}" data-bar="${k}" ${on.has(k) ? 'checked' : ''}>${esc(labels[k] || extraBars(hit.obj.charId).find((x) => x.id === k)?.name || k)}</label>`).join('')
        + `<h3>Balken</h3>${placeBtn('bar-place', 'below', 'Unter dem Token', barPlace === 'below')}${placeBtn('bar-place', 'above', 'Über dem Token', barPlace === 'above')}${placeBtn('bar-place', 'over-top', 'Oben überlappend', barPlace === 'over-top')}${placeBtn('bar-place', 'over-bottom', 'Unten überlappend', barPlace === 'over-bottom')}`
        + `<h3>Name</h3>${placeBtn('name-place', 'below', 'Name unten', namePlace === 'below')}${placeBtn('name-place', 'above', 'Name oben', namePlace === 'above')}`
        + (canControl() ? `<h3>Token</h3><button type="button" class="btn" data-map="save-default" data-id="${esc(hit.obj.id)}">Default-Token aktualisieren</button><button type="button" class="btn btn-reset" data-map="reset-default" data-id="${esc(hit.obj.actorId || hit.obj.charId || hit.obj.id)}">${M.resetArm === (hit.obj.actorId || hit.obj.charId || hit.obj.id) ? 'Wirklich zurücksetzen?' : 'Reset'}</button>` : '');
    pop.scrollTop = scroll;
    anchorPop(pop, hit);
    return;
   }
   const keys = tokenBarsList(hit.obj);
   const canMark = canEditTokenMarkers(hit.obj);
   const activeMarkCnt = canMark ? tokenSelectedMarkerIds(hit.obj).length : 0;
   const markBtn = canMark
     ? `<button type="button" class="map-pip-marker-btn${activeMarkCnt ? ' on' : ''}" data-map="markers" data-id="${esc(hit.obj.id)}" data-layer="${esc(hit.layer)}" title="Token-Markierungen (${activeMarkCnt} aktiv)" aria-label="Token-Markierungen">${MARKER_BTN_SVG}${activeMarkCnt ? `<em class="map-pip-marker-cnt">${activeMarkCnt}</em>` : ''}</button>`
     : '';
   pop.innerHTML = `<div class="map-pips">${keys.map((k) => {
     const info = tokenBarInfo(hit.obj, k);
     if (!info) return '';
     return `<button type="button" class="map-pip" style="--c:${info.color}" data-map="pip" data-key="${esc(k)}" data-id="${esc(hit.obj.id)}">${info.current}</button>`;
  }).join('')}${markBtn}<button type="button" class="btn" data-map="gear" aria-label="Token-Einstellungen">${stIcon('settings', 'w-3.5 h-3.5')}</button></div>`;
  anchorPop(pop, hit);
}
async function applyPip(id, key, delta) {
  const hit = findObj('play', id) || selected();
  if (!hit || !Number.isFinite(delta) || !delta) return;
  if (hit.kind === 'token' && !canControlToken(hit.obj)) { toast('Keine Kontrolle über dieses Token.'); return; }
  if (hit.obj.charId && !hit.obj.unlinked) {
    const deltas = CORE[key] ? { [key + 'Current']: delta } : key === 'cres' ? { cres: delta } : { extra: { [key]: delta } };
    const data = await applyCloudResourceDelta(hit.obj.charId, deltas, 'Karte');
    if (!data?.ok) toast(data?.error || 'Nicht gespeichert.');
    else fillWorld();
    return;
  }
  const curInfo = tokenBarInfo(hit.obj, key);
  hit.obj.values = hit.obj.values || {};
  hit.obj.values[key] = toInt(curInfo ? curInfo.current : hit.obj.values[key], 0) + delta;
  if (hit.obj.charId && hit.obj.unlinked && curInfo && (!hit.obj.maxValues || hit.obj.maxValues[key] === undefined)) {
    hit.obj.maxValues = hit.obj.maxValues || {};
    hit.obj.maxValues[key] = toInt(curInfo.rawMax, 0);
  }
  hit.obj.seq = (hit.obj.seq || 0) + 1;
  await commit({ kind: 'putToken', layer: hit.layer, token: hit.obj });
  fillWorld();
}

function hitAt(world) {
  if (M.layer === 'walls') {
    return (canControl() && fowModeNow() === 'dynamic') ? hitWallAt(world) : null;
  }
  const slop = Math.max(14, 14 / Math.max(0.12, M.cam.s || 1));
  const nearStroke = (obj) => {
    const pts = obj.points || [];
    const r = (Number(obj.width) || 4) + 10;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((world.x - a[0]) * dx + (world.y - a[1]) * dy) / len2));
      if (Math.hypot(world.x - (a[0] + dx * t), world.y - (a[1] + dy * t)) <= r) return true;
    }
    return false;
  };
  const inside = (obj, kind) => {
    if (kind === 'stroke') return nearStroke(obj);
    if (isPolyShape(obj, kind)) return pointNearPoly(obj, world);
    const b = boxOf(obj, kind);
    const bw = kind === 'text' ? Math.max(b.w, 48) : b.w;
    const bh = kind === 'text' ? Math.max(b.h, 32) : b.h;
    return world.x >= b.x - slop && world.x <= b.x + bw + slop && world.y >= b.y - slop && world.y <= b.y + bh + slop;
  };
  const checkFowHidden = !canControl() && fowModeNow() === 'dynamic';
  const scan = (layer) => {
    const bag = layerDoc(layer);
    if (!bag) return null;
    const order = [['texts', 'text'], ['tokens', 'token'], ['shapes', 'shape'], ['strokes', 'stroke'], ['images', 'image']];
    const hits = [];
    for (const [key, kind] of order) {
      const arr = bag[key] || [];
      for (let i = arr.length - 1; i >= 0; i--) {
        const obj = arr[i];
        if (checkFowHidden && layer === 'play') {
          const domEl = mount?.querySelector(`#mapWorld .map-layer-play .map-hit[data-id="${CSS.escape(obj.id)}"]`);
          if (domEl && domEl.classList.contains('fow-hidden')) continue;
        }
        if (inside(obj, kind)) hits.push({ kind, obj, layer, z: toInt(obj.z, 0) });
      }
    }
    hits.sort((a, b) => b.z - a.z);
    return hits[0] || null;
  };
  return scan(M.layer);
}
let holdTimer = 0;
let holdStartScreen = null;
function clearHold() { clearTimeout(holdTimer); holdTimer = 0; holdStartScreen = null; }
function showPing(x, y, color, userLabel = '') {
  const overlay = $('mapOverlay');
  const stage = $('mapStage');
  const host = overlay || stage;
  if (!host) return;
  const node = document.createElement('div');
  node.className = 'map-ping-set';
  if (overlay) {
    node.style.left = x + 'px';
    node.style.top = y + 'px';
  } else {
    const p = worldToScreen(x, y);
    node.style.left = p.x + 'px';
    node.style.top = p.y + 'px';
  }
  node.style.color = hexOk(color) ? color : accentColor();
  const lbl = String(userLabel || '').trim();
  node.innerHTML = `<i class="map-ping"></i><i class="map-ping b"></i><i class="map-ping c"></i>${lbl ? `<span class="map-ping-lbl">${esc(lbl)}</span>` : ''}`;
  host.appendChild(node);
  setTimeout(() => node.remove(), 1450);
}
function applyIncomingPing(p) {
  if (!p || !p.id || p.ownerKey === LIVE_TAB_ID) return;
  if (!rememberPingId(p.id)) return;
  const x = Number(p.x);
  const y = Number(p.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  if (p.cam) centerOn(x, y);
  showPing(x, y, p.color, p.user || '');
}
function triggerPing(world, shift = false) {
  const col = accentColor();
  const user = rulerUserLabel();
  const id = newId('pg_');
  const cam = Boolean(shift && canControl());
  rememberPingId(id);
  showPing(world.x, world.y, col, user);
  if (!M.offline && M.campId && M.mapId) {
    const op = { kind: 'ping', id, ownerKey: LIVE_TAB_ID, x: Math.round(world.x * 10) / 10, y: Math.round(world.y * 10) / 10, color: col, user, cam };
    const rtcLanded = rtcFullyLanded(liveRtcPacket(op, { reliable: true }));
    broadcast(op, { ephemeral: true, skipRtc: true });
    if (!rtcLanded) {
      post({ action: 'ephemeral', op: 'ping', mapId: M.mapId, ...op }).catch(() => {});
    }
  }
}
function centerOn(x, y) {
  const box = stageBox();
  if (!box) return;
  M.cam.x = box.width / 2 - x * M.cam.s;
  M.cam.y = box.height / 2 - y * M.cam.s;
  applyCam();
}
function cancelDragFrame() {
  if (dragRaf) {
    cancelAnimationFrame(dragRaf);
    dragRaf = 0;
  }
}
function clearDragVisual(g) {
  if (!g) return;
  const list = g.items || [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (it?.el) {
      it.el.classList.remove('is-dragging');
      it.el.style.transform = `rotate(${nnum(it.baseRot)}deg)`;
    }
  }
  if (g.overlayEl) {
    g.overlayEl.classList.remove('is-dragging');
    g.overlayEl.style.transform = list.length === 1 ? `rotate(${nnum(g.overlayRot)}deg)` : '';
  }
  g.visualActive = false;
}
function applyDragVisual(g, dx, dy) {
  if (!g || g.type !== 'drag') return;
  const list = g.items || [];
  if (!list.length) return;
  if (!g.visualActive) {
    g.visualActive = true;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      cancelRemoteMove(it.layer, it.id);
      if (!it.el || !it.el.isConnected) {
        it.el = mount?.querySelector(`.map-hit[data-id="${CSS.escape(it.id)}"]`) || null;
      }
      if (it.el) it.el.classList.add('is-dragging');
    }
    if (!g.overlayEl || !g.overlayEl.isConnected) {
      g.overlayEl = list.length > 1 ? $('mapGroup') : $('mapMask');
    }
    if (g.overlayEl) g.overlayEl.classList.add('is-dragging');
  }
  g.dx = dx;
  g.dy = dy;
  const liveItems = [];
  let primaryHit = null;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it.el || !it.el.isConnected) {
      it.el = mount?.querySelector(`.map-hit[data-id="${CSS.escape(it.id)}"]`) || null;
      if (it.el) it.el.classList.add('is-dragging');
    }
    if (it.el) {
      it.el.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${it.baseRot}deg)`;
    }
    const f = findObj(it.layer, it.id);
    if (!f) continue;
    if (i === 0 || it.id === g.id) primaryHit = f;
    if (hasPointGeom(f.obj, f.kind) && it.points0) {
      shiftStroke(f.obj, it.points0, dx, dy);
      if (g.moved && it.layer !== 'gm') {
        f.obj.seq = (f.obj.seq || 0) + 1;
        liveItems.push({
          id: it.id,
          layer: it.layer,
          kind: f.kind,
          x: Math.round((it.baseBox.x + dx) * 10) / 10,
          y: Math.round((it.baseBox.y + dy) * 10) / 10,
          seq: f.obj.seq
        });
      }
    } else {
      f.obj.x = it.origin.x + dx;
      f.obj.y = it.origin.y + dy;
      if (g.moved && it.layer !== 'gm') {
        f.obj.seq = (f.obj.seq || 0) + 1;
        liveItems.push({
          id: it.id,
          layer: it.layer,
          kind: f.kind,
          x: Math.round(f.obj.x * 10) / 10,
          y: Math.round(f.obj.y * 10) / 10,
          seq: f.obj.seq
        });
      }
    }
  }
  if (g.overlayEl) {
    g.overlayEl.style.transform = list.length === 1
      ? `translate3d(${dx}px, ${dy}px, 0) rotate(${g.overlayRot}deg)`
      : `translate3d(${dx}px, ${dy}px, 0)`;
  }
  if (list.length === 1 && primaryHit && primaryHit.kind === 'token' && g.popEl && !g.popEl.hidden) {
    anchorPop(g.popEl, primaryHit);
  }
  if (fowModeNow() === 'dynamic' && g.layer === 'play' && (g.hasVisionItem || !canControl())) {
    scheduleDragFow();
  }
  if (M.measureTokenMove && g.kind === 'token' && list.length === 1 && g.moved && list[0].baseBox) {
    const bb = list[0].baseBox;
    const p0 = { x: bb.x + bb.w / 2, y: bb.y + bb.h / 2 };
    const p1 = { x: p0.x + dx, y: p0.y + dy };
    setOwnRuler([p0, p1], { sticky: false, immediate: false, forceMode: 'line' });
    g.measuredMove = true;
    g.measuredStart = p0;
  }
  if (g.moved && liveItems.length) {
    emitOwnMoveLive(liveItems, { batchId: g.batchId });
  }
}
function flushDragFrame() {
  dragRaf = 0;
  if (!gesture || gesture.type !== 'drag' || !gesture.moved) return;
  applyDragVisual(gesture, gesture.targetDx || 0, gesture.targetDy || 0);
}
function scheduleDragFrame() {
  if (dragRaf) return;
  dragRaf = requestAnimationFrame(flushDragFrame);
}
function armHold(e, world) {
  clearHold();
  M.holdPinged = false;
  if (M.tool !== 'select' && M.tool !== 'nav') return;
  const shift = e.shiftKey;
  holdStartScreen = { x: e.clientX, y: e.clientY };
  holdTimer = setTimeout(() => {
    M.holdPinged = true;
    if (gesture?.type === 'drag') {
      cancelDragFrame();
      clearDragVisual(gesture);
    }
    gesture = null;
    const band = $('mapBand');
    if (band) band.hidden = true;
    $('mapStage')?.classList.remove('panning');
    triggerPing(world, shift);
  }, 650);
}

function startSingle(e) {
  const rect = stageBox();
  const world = eventToWorld(e, rect);
  M.pointer = world;
  M.stageFocused = true;
  if (M.tool === 'ping') {
    triggerPing(world, e.shiftKey);
    return;
  }
  armHold(e, world);
  if (M.tool === 'nav') {
    gesture = { type: 'pan', pointerId: e.pointerId, start: world, sx: e.clientX, sy: e.clientY, ox: M.cam.x, oy: M.cam.y, moved: false };
    $('mapStage')?.classList.add('panning');
    return;
  }
  if (M.tool === 'fow') {
    if (!canControl()) return;
    const mode = fowModeNow();
    if (mode === 'off') {
      toast('Bitte zuerst „Statisch“ oder „Dynamisch“ beim Fog of War wählen.');
      return;
    }
    const shape = (M.fowShape === 'wall' && mode === 'dynamic') ? 'wall' : (['rect', 'circle', 'polygon'].includes(M.fowShape) ? M.fowShape : 'rect');
    if (shape === 'polygon' || shape === 'wall') {
      M.shiftDown = Boolean(e.shiftKey);
      M.altDown = Boolean(e.altKey);
      if (!M.fowPoly || M.fowPoly.kind !== shape) {
        const pt = useGridSnap(e.shiftKey, e.altKey) ? snapToGrid(world) : { x: world.x, y: world.y };
        M.fowPoly = { kind: shape, points: [[pt.x, pt.y]], cursor: { x: pt.x, y: pt.y }, snapStart: false };
        previewFowPoly(e.shiftKey);
      } else {
        const snap = polySnapCheck(M.fowPoly, world, e.shiftKey, e.altKey);
        if (snap.snapStart) {
          flushFowPoly({ close: true });
        } else {
          const last = M.fowPoly.points[M.fowPoly.points.length - 1];
          if (Math.hypot(snap.x - last[0], snap.y - last[1]) >= 2) {
            M.fowPoly.points.push([snap.x, snap.y]);
          }
          M.fowPoly.cursor = { x: snap.x, y: snap.y };
          M.fowPoly.snapStart = false;
          previewFowPoly(e.shiftKey);
        }
      }
      return;
    }
    gesture = { type: 'fow-shape', pointerId: e.pointerId, start: world, last: world, moved: false };
    return;
  }
  if (M.tool === 'select') {
    if (M.layer === 'walls' && canControl()) {
      const hitW = hitWallAt(world);
      M.selectedWallId = hitW ? hitW.obj.id : '';
      M.selectedId = '';
      M.sel = [];
      M.gear = false;
      hideFloats();
      syncWallsDom();
      syncMask();
      if (hitW) {
        gesture = {
          type: 'wall-drag',
          id: hitW.obj.id,
          start: world,
          points0: copyPts(hitW.obj.points),
          moved: false,
          pointerId: e.pointerId
        };
      }
      return;
    }
    const rawFound = hitAt(world);
    const found = rawFound && (rawFound.kind !== 'token' || canControlToken(rawFound.obj)) ? rawFound : null;
    if (found) {
      const grpIds = expandGroupIds([found.obj.id], found.layer).filter((id) => {
        const h = findObj(found.layer, id);
        return h && (h.kind !== 'token' || canControlToken(h.obj));
      });
      const alreadyInMulti = !e.shiftKey && (M.sel || []).length > 1 && (M.sel || []).includes(found.obj.id);
      if (e.shiftKey) {
        M.sel = expandGroupIds([...(M.sel || []), ...grpIds], found.layer).filter((id) => {
          const h = findObj(found.layer, id);
          return h && (h.kind !== 'token' || canControlToken(h.obj));
        });
      } else if (alreadyInMulti) {
        M.sel = expandGroupIds(M.sel, found.layer).filter((id) => {
          const h = findObj(found.layer, id);
          return h && (h.kind !== 'token' || canControlToken(h.obj));
        });
      } else {
        M.sel = grpIds;
      }
      M.selectedId = found.obj.id;
      const items = M.sel.map((id) => {
        const h = findObj(found.layer, id);
        if (!h || (h.kind === 'token' && !canControlToken(h.obj))) return null;
        cancelRemoteMove(h.layer, h.obj.id);
        return {
          id: h.obj.id,
          kind: h.kind,
          layer: h.layer,
          el: mount?.querySelector(`.map-hit[data-id="${CSS.escape(h.obj.id)}"]`) || null,
          baseRot: nnum(h.obj.rot),
          baseBox: boxOf(h.obj, h.kind),
          origin: { x: nnum(h.obj.x), y: nnum(h.obj.y) },
          points0: hasPointGeom(h.obj, h.kind) ? copyPts(h.obj.points) : null,
          hasVision: h.kind === 'token' && Boolean(h.obj.vision?.on),
          before: cloneJson(h.obj)
        };
      }).filter(Boolean);
      gesture = {
        type: 'drag',
        id: found.obj.id,
        kind: found.kind,
        layer: found.layer,
        start: world,
        stageRect: rect,
        origin: { x: nnum(found.obj.x), y: nnum(found.obj.y) },
        points0: hasPointGeom(found.obj, found.kind) ? copyPts(found.obj.points) : null,
        before: cloneJson(found.obj),
        items,
        hasVisionItem: items.some((it) => it.hasVision),
        overlayEl: null,
        overlayRot: items.length === 1 ? nnum(found.obj.rot) : 0,
        popEl: null,
        batchId: newId('mv_'),
        dx: 0,
        dy: 0,
        targetDx: 0,
        targetDy: 0,
        visualActive: false,
        clickReset: (alreadyInMulti && !found.obj.groupId) ? grpIds : null,
        moved: false,
        pointerId: e.pointerId
      };
      if (['shape', 'text', 'stroke'].includes(found.kind)) {
        M.optShut = false;
        M.railOpen = true;
      }
      syncChrome();
      syncMask();
      syncPop();
      gesture.overlayEl = items.length > 1 ? $('mapGroup') : $('mapMask');
      gesture.popEl = items.length === 1 ? $('mapPop') : null;
      if (canControl() && fowModeNow() === 'dynamic') renderFowAndVisibility({ stampExplored: false });
      return;
    }
    M.selectedId = '';
    M.sel = [];
    M.gear = false;
    hideFloats();
    syncChrome();
    syncMask();
    if (canControl() && fowModeNow() === 'dynamic') renderFowAndVisibility({ stampExplored: false });
    gesture = { type: 'marquee', pointerId: e.pointerId, start: world };
    return;
  }
  if (M.tool === 'paint') {
    M.shiftDown = Boolean(e.shiftKey);
    M.altDown = Boolean(e.altKey);
    const sp = useGridSnap(e.shiftKey, e.altKey) ? snapToGrid(world) : { x: world.x, y: world.y };
    gesture = {
      type: 'paint',
      pointerId: e.pointerId,
      points: [[sp.x, sp.y]],
      rawStartPt: [world.x, world.y],
      startPt: [sp.x, sp.y],
      straight: Boolean(e.shiftKey),
      moved: false,
      layer: M.layer
    };
    return;
  }
  if (M.tool === 'erase') {
    gesture = { type: 'erase', pointerId: e.pointerId, points: [[world.x, world.y]], moved: false, layer: M.layer };
    return;
  }
  if (M.tool === 'shape') {
    if (M.shapeKind === 'polygon') {
      M.shiftDown = Boolean(e.shiftKey);
      M.altDown = Boolean(e.altKey);
      if (!M.poly) {
        const pt = useGridSnap(e.shiftKey, e.altKey) ? snapToGrid(world) : { x: world.x, y: world.y };
        M.poly = { points: [[pt.x, pt.y]], layer: M.layer, cursor: { x: pt.x, y: pt.y }, snapStart: false };
        previewPolygon(e.shiftKey);
      } else {
        const snap = polySnapCheck(M.poly, world, e.shiftKey, e.altKey);
        if (snap.snapStart) {
          finishPolygon(true);
        } else {
          const last = M.poly.points[M.poly.points.length - 1];
          if (Math.hypot(snap.x - last[0], snap.y - last[1]) >= 2) {
            M.poly.points.push([snap.x, snap.y]);
          }
          M.poly.cursor = { x: snap.x, y: snap.y };
          M.poly.snapStart = false;
          previewPolygon(e.shiftKey);
        }
      }
      return;
    }
    gesture = { type: 'shape', pointerId: e.pointerId, start: world, moved: false, layer: M.layer };
    return;
  }
  if (M.tool === 'text') {
    if (M.layer === 'walls') {
      toast('Auf der Wände-Ebene können nur Wände (Polygon, Form, Malen) gezeichnet werden.');
      return;
    }
    const existing = hitAt(world);
    if (existing && existing.kind === 'text') {
      beginTextEdit(existing.obj.id, { keepTool: true });
      return;
    }
    placeText(world);
    return;
  }
  if (M.tool === 'measure') {
    const pt = measureSnapPt(world, e.altKey);
    gesture = { type: 'measure', pointerId: e.pointerId, start: pt, points: [pt], cursor: pt, moved: false, rightDown: false, lastAnchorAt: 0 };
    setOwnRuler([pt, pt], { sticky: false, immediate: true });
  }
}
function measureSnapPt(world, altKey = false) {
  return snapMeasurePoint(world, altKey ? 'none' : M.measureSnap, CELL, Boolean(M.scene?.settings?.gridOn));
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
function beginPan(e) {
  e.preventDefault();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { mount.setPointerCapture(e.pointerId); } catch (err) {}
  gesture = { type: 'pan', pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, ox: M.cam.x, oy: M.cam.y, moved: false, start: eventToWorld(e) };
  $('mapStage')?.classList.add('panning');
}
function anchorMeasureWaypoint(world, altKey = false) {
  if (M.measureMode !== 'line') return false;
  if (gesture?.type === 'measure') {
    const pt = measureSnapPt(world, altKey);
    const last = gesture.points[gesture.points.length - 1];
    if (gesture.points.length < 31 && (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2)) {
      gesture.points.push(pt);
    }
    gesture.cursor = pt;
    gesture.moved = true;
    gesture.lastAnchorAt = Date.now();
    M.suppressCtxUntil = Date.now() + 500;
    setOwnRuler([...gesture.points, pt], { sticky: false, immediate: true });
    return true;
  }
  const own = M.rulers.get(LIVE_TAB_ID);
  if (own && own.sticky && own.mode === 'line' && M.tool === 'measure') {
    const pt = measureSnapPt(world, altKey);
    const curPts = normalizeRulerPoints(own.points);
    const last = curPts[curPts.length - 1];
    if (curPts.length < 32 && (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2)) {
      M.suppressCtxUntil = Date.now() + 500;
      setOwnRuler([...curPts, pt], { sticky: true, immediate: true, forceMode: 'line' });
    }
    return true;
  }
  return false;
}
function applyStdColorPointer(type, rect, clientX, clientY) {
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  const cur = M.colorHsv && Number.isFinite(M.colorHsv.h) ? M.colorHsv : hexToHsv(M.colorDraft || accentColor());
  const nextHsv = { ...cur };
  if (type === 'cp-sv') {
    nextHsv.s = clamp((clientX - rect.left) / rect.width, 0, 1);
    nextHsv.v = clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
  } else {
    nextHsv.h = clamp((clientY - rect.top) / rect.height, 0, 0.9999) * 360;
  }
  const nextHex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
  M.colorHsv = nextHsv;
  M.colorDraft = nextHex;
  updateStdColorDom(nextHex, nextHsv);
}
function onPointerDown(e) {
  if (M.gearDismissedAt && Date.now() - M.gearDismissedAt < 80 && e.target.closest('#mapStage')) {
    M.gearDismissedAt = 0;
    return;
  }
  const cpSv = e.target.closest('[data-cp-sv="1"]');
  const cpHue = !cpSv ? e.target.closest('[data-cp-hue="1"]') : null;
  if ((cpSv || cpHue) && (e.button === 0 || e.pointerType !== 'mouse')) {
    e.preventDefault();
    const el = cpSv || cpHue;
    const type = cpSv ? 'cp-sv' : 'cp-hue';
    const rect = el.getBoundingClientRect();
    applyStdColorPointer(type, rect, e.clientX, e.clientY);
    gesture = { type, pointerId: e.pointerId, el, rect };
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    return;
  }
  if (M.colorPickerOpen && !e.target.closest('#mapStdColorPop, #mapStdColorBtn')) {
    M.colorPickerOpen = false;
    M.colorDraft = '';
    M.colorHsv = null;
    syncChrome();
    if (!e.target.closest('#mapStage')) return;
  }
  if (e.target.closest('#mapOpt, #mapToolChrome') && M.editText) {
    M.optTextKeepUntil = Date.now() + 600;
  }
  const deckResizer = e.target.closest('[data-map="deck-resize"]');
  if (deckResizer && canControl() && M.deckOpen && (e.button === 0 || e.pointerType !== 'mouse')) {
    e.preventDefault();
    const deck = $('mapDeck');
    const startH = deck ? deck.getBoundingClientRect().height : 320;
    deck?.classList.add('resizing');
    deckResizer.classList.add('dragging');
    gesture = { type: 'deck-resize', pointerId: e.pointerId, startY: e.clientY, startH };
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { mount.setPointerCapture(e.pointerId); } catch (err) {}
    return;
  }
  if (!e.target.closest('#mapStage')) {
    if (!e.target.closest('#mapOpt, #mapToolChrome') && M.editText) finishTextEdit();
    M.stageFocused = false;
    return;
  }
  if (M.railMenuOpen || M.drawFlyoutOpen || M.pillPop || M.clearDrawArm) {
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    M.pillPop = '';
    M.clearDrawArm = false;
    syncChrome();
  }
  if (M.editText && !e.target.closest('.map-text-edit')) {
    const wasTextTool = M.tool === 'text';
    finishTextEdit();
    if (wasTextTool) return;
  }
  flushStyleDraft();
  M.stageFocused = true;
  if (e.button === 2 && M.tool === 'measure') {
    if (gesture?.type === 'measure') {
      if (!gesture.rightDown && M.measureMode === 'line') {
        gesture.rightDown = true;
        anchorMeasureWaypoint(eventToWorld(e), e.altKey);
      }
      e.preventDefault();
      return;
    }
    const world = eventToWorld(e);
    if (anchorMeasureWaypoint(world, e.altKey)) {
      e.preventDefault();
      return;
    }
  }
  if (e.button === 1) { beginPan(e); return; }
  if (e.button === 2 && (M.tool === 'select' || M.tool === 'nav')) {
    if (e.target.closest('.map-pop,.map-menu,.map-ask,button,a,input,select,textarea')) return;
    const world = eventToWorld(e);
    const rawHit = hitAt(world);
    const hasLayerObj = Boolean(rawHit && (rawHit.kind !== 'token' || canControlToken(rawHit.obj)));
    if (!hasLayerObj) {
      const menu = $('mapMenu');
      if (menu) menu.hidden = true;
      beginPan(e);
      if (gesture) gesture.rightPan = true;
      return;
    }
  }
  if (e.button !== 0) return;
  if (e.target.closest('.map-pop,.map-menu,.map-ask')) return;
  if (e.target.closest('button,a,input,select,textarea')) return;
  const handle = e.target.closest('[data-h]');
  if (handle && selected()) {
    e.preventDefault();
    const hit = selected();
    gesture = { type: handle.dataset.h === 'rot' ? 'rotate' : 'resize', handle: handle.dataset.h, pointerId: e.pointerId, id: hit.obj.id, layer: hit.layer, kind: hit.kind, box: boxOf(hit.obj, hit.kind), points0: hasPointGeom(hit.obj, hit.kind) ? copyPts(hit.obj.points) : null, before: cloneJson(hit.obj) };
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    return;
  }
  e.preventDefault();
  if (e.pointerType === 'mouse') pointers.clear();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { mount.setPointerCapture(e.pointerId); } catch (err) {}
  if (e.pointerType !== 'mouse' && pointers.size >= 2 && !(gesture && ['paint', 'erase', 'shape', 'drag', 'resize'].includes(gesture.type))) {
    gesture = startPinch();
    return;
  }
  startSingle(e);
}
function onPointerMove(e) {
  if ((gesture?.type === 'cp-sv' || gesture?.type === 'cp-hue') && gesture.pointerId === e.pointerId) {
    applyStdColorPointer(gesture.type, gesture.rect, e.clientX, e.clientY);
    return;
  }
  if (M.poly && !gesture && e.target.closest('#mapStage')) {
    const world = eventToWorld(e);
    M.pointer = world;
    M.shiftDown = Boolean(e.shiftKey);
    M.altDown = Boolean(e.altKey);
    const snap = polySnapCheck(M.poly, world, e.shiftKey, e.altKey);
    M.poly.cursor = { x: snap.x, y: snap.y };
    M.poly.snapStart = snap.snapStart;
    previewPolygon(e.shiftKey);
  }
  if (M.fowPoly && !gesture && e.target.closest('#mapStage')) {
    const world = eventToWorld(e);
    M.pointer = world;
    M.shiftDown = Boolean(e.shiftKey);
    M.altDown = Boolean(e.altKey);
    const snap = polySnapCheck(M.fowPoly, world, e.shiftKey, e.altKey);
    M.fowPoly.cursor = { x: snap.x, y: snap.y };
    M.fowPoly.snapStart = snap.snapStart;
    previewFowPoly(e.shiftKey);
  }
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture?.type === 'deck-resize' && gesture.pointerId === e.pointerId) {
    const dy = e.clientY - gesture.startY;
    const deck = $('mapDeck');
    const { maxH, closeH } = deckHeightBounds(deck);
    const resizer = deck?.querySelector('.map-deck-resizer');
    const dragMin = Math.max(48, (resizer?.offsetHeight || 24) + 16);
    const nextH = clamp(Math.round(gesture.startH + dy), dragMin, maxH);
    if (deck) {
      deck.style.height = nextH + 'px';
      deck.style.maxHeight = nextH + 'px';
    }
    resizer?.classList.toggle('closing', nextH <= closeH);
    gesture.curH = nextH;
    return;
  }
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
  const world = eventToWorld(e, gesture.type === 'drag' ? gesture.stageRect : null);
  M.pointer = world;
  if (gesture.type !== 'drag' && holdTimer && holdStartScreen && Math.hypot(e.clientX - holdStartScreen.x, e.clientY - holdStartScreen.y) > 10) { gesture.moved = true; clearHold(); }
  if (gesture.type === 'pan') {
    const dx = e.clientX - gesture.sx;
    const dy = e.clientY - gesture.sy;
    if (Math.hypot(dx, dy) > 5) gesture.moved = true;
    M.cam.x = gesture.ox + dx;
    M.cam.y = gesture.oy + dy;
    applyCam();
    return;
  }
  if (gesture.type === 'wall-drag') {
    const dx = world.x - gesture.start.x;
    const dy = world.y - gesture.start.y;
    if (Math.hypot(dx * (M.cam.s || 1), dy * (M.cam.s || 1)) > 3) gesture.moved = true;
    const wall = ensureSceneFow().walls.find((w) => w && w.id === gesture.id);
    if (!wall || !gesture.points0) return;
    wall.points = gesture.points0.map((p) => [Math.round((p[0] + dx) * 10) / 10, Math.round((p[1] + dy) * 10) / 10]);
    syncWallsDom();
    scheduleFow(false);
    return;
  }
  if (gesture.type === 'marquee') {
    const band = $('mapBand');
    if (!band) return;
    const a = worldToScreen(gesture.start.x, gesture.start.y);
    const b = worldToScreen(world.x, world.y);
    band.hidden = false;
    band.style.left = Math.min(a.x, b.x) + 'px';
    band.style.top = Math.min(a.y, b.y) + 'px';
    band.style.width = Math.abs(a.x - b.x) + 'px';
    band.style.height = Math.abs(a.y - b.y) + 'px';
    return;
  }
  if (gesture.type === 'rotate' || gesture.type === 'resize') {
    const found = findObj(gesture.layer, gesture.id);
    if (!found) return;
    const b = gesture.box;
    if (gesture.type === 'rotate') {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      let deg = Math.round(Math.atan2(world.y - cy, world.x - cx) * 180 / Math.PI + 90);
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      found.obj.rot = deg;
      if (hasPointGeom(found.obj, found.kind)) paintPointsEl(found.obj, found.kind);
      else positionHit(found.obj.id, found.obj, found.kind);
    } else {
      const handle = gesture.handle;
      let x = b.x;
      let y = b.y;
      let w = b.w;
      let h = b.h;
      if (handle.includes('e')) w = Math.max(16, world.x - b.x);
      if (handle.includes('s')) h = Math.max(16, world.y - b.y);
      if (handle.includes('w')) { w = Math.max(16, b.x + b.w - world.x); x = b.x + b.w - w; }
      if (handle.includes('n')) { h = Math.max(16, b.y + b.h - world.y); y = b.y + b.h - h; }
      if (handle.length === 2) {
        const ax = handle.includes('w') ? (b.x + b.w) : b.x;
        const ay = handle.includes('n') ? (b.y + b.h) : b.y;
        const rawW = Math.max(16, handle.includes('w') ? (ax - world.x) : (world.x - ax));
        const rawH = Math.max(16, handle.includes('n') ? (ay - world.y) : (world.y - ay));
        const bw = Math.max(1, b.w);
        const bh = Math.max(1, b.h);
        const minScale = Math.max(16 / bw, 16 / bh);
        const projScale = (rawW * bw + rawH * bh) / (bw * bw + bh * bh);
        const scale = Math.max(minScale, projScale);
        w = bw * scale;
        h = bh * scale;
        x = handle.includes('w') ? (ax - w) : ax;
        y = handle.includes('n') ? (ay - h) : ay;
      }
      if (hasPointGeom(found.obj, found.kind) && gesture.points0) fitStroke(found.obj, gesture.points0, { x, y, w, h });
      else { found.obj.x = x; found.obj.y = y; found.obj.w = w; found.obj.h = h; }
      if (hasPointGeom(found.obj, found.kind)) paintPointsEl(found.obj, found.kind);
      else positionHit(found.obj.id, found.obj, found.kind);
    }
    gesture.moved = true;
    syncMask();
    if (fowModeNow() === 'dynamic' && gesture.layer === 'play') {
      scheduleFow(true);
    }
    return;
  }
  if (gesture.type === 'drag') {
    const dx = world.x - gesture.start.x;
    const dy = world.y - gesture.start.y;
    if (!gesture.moved) {
      if (Math.hypot(dx * (M.cam.s || 1), dy * (M.cam.s || 1)) <= 3) return;
      gesture.moved = true;
      clearHold();
    }
    gesture.targetDx = dx;
    gesture.targetDy = dy;
    scheduleDragFrame();
    return;
  }
  if (gesture.type === 'paint') {
    M.shiftDown = Boolean(e.shiftKey);
    M.altDown = Boolean(e.altKey);
    if (e.shiftKey) {
      const raw0 = gesture.rawStartPt || gesture.startPt;
      const gridSnap = useGridSnap(true, e.altKey);
      const anchor = gridSnap ? snapToGrid({ x: raw0[0], y: raw0[1] }) : { x: raw0[0], y: raw0[1] };
      const ep = gridSnap ? snapToGrid(world) : snapStraightFrom(anchor, world);
      gesture.straight = true;
      gesture.startPt = [anchor.x, anchor.y];
      gesture.points = [gesture.startPt, [ep.x, ep.y]];
      gesture.moved = Math.hypot(ep.x - anchor.x, ep.y - anchor.y) >= 2;
      previewLine(gesture.points, objColor(), M.width);
      if (gesture.moved) emitOwnStrokeLive(gesture.points, gesture.layer || M.layer);
      return;
    }
    if (gesture.straight) gesture.straight = false;
    const last = gesture.points[gesture.points.length - 1];
    if (Math.hypot(world.x - last[0], world.y - last[1]) >= 2) {
      gesture.points.push([world.x, world.y]);
      gesture.moved = true;
      previewLine(gesture.points, objColor(), M.width);
      emitOwnStrokeLive(gesture.points, gesture.layer || M.layer);
    }
    return;
  }
  if (gesture.type === 'erase') {
    const last = gesture.points[gesture.points.length - 1];
    if (Math.hypot(world.x - last[0], world.y - last[1]) >= 2) {
      gesture.points.push([world.x, world.y]);
      gesture.moved = true;
      eraseAlong(gesture);
    }
    return;
  }
  if (gesture.type === 'shape') {
    gesture.moved = true;
    gesture.last = world;
    M.shiftDown = Boolean(e.shiftKey);
    previewShape(gesture.start, world, e.shiftKey);
    return;
  }
  if (gesture.type === 'fow-shape') {
    gesture.moved = true;
    gesture.last = world;
    M.shiftDown = Boolean(e.shiftKey);
    previewFowShape(gesture.start, world, e.shiftKey);
    return;
  }
  if (gesture.type === 'measure') {
    const rNow = Boolean(e.buttons & 2);
    if (rNow && !gesture.rightDown && M.measureMode === 'line') {
      gesture.rightDown = true;
      anchorMeasureWaypoint(world, e.altKey);
      return;
    }
    if (!rNow) gesture.rightDown = false;
    const pt = measureSnapPt(world, e.altKey);
    gesture.moved = true;
    gesture.cursor = pt;
    setOwnRuler([...(gesture.points || [gesture.start]), pt], { sticky: false, immediate: false });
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
function propsContainerFor(layer) {
  if (layer === 'map') return mount?.querySelector('#mapWorld .map-layer-map > .map-props') || null;
  if (layer === 'gm') return mount?.querySelector('#mapWorld .map-gm-wrap > .map-props') || null;
  return mount?.querySelector('#mapWorld .map-layer-play > .map-props') || null;
}
function upsertStrokeDom(stroke, layer) {
  if (!stroke?.id) return false;
  const host = propsContainerFor(layer);
  if (!host) return false;
  const old = host.querySelector(`.map-hit[data-id="${CSS.escape(stroke.id)}"]`);
  if (old) old.remove();
  host.insertAdjacentHTML('beforeend', strokeHitHtml(stroke, layer));
  return true;
}
function commitPaint(points, layer) {
  if (layer === 'walls') {
    previewLine(null);
    emitOwnStrokeLive(null, layer, { clear: true, immediate: true });
    if (!canControl() || !Array.isArray(points) || points.length < 2) return;
    const simp = [points[0]];
    for (let i = 1; i < points.length - 1; i++) {
      const prev = simp[simp.length - 1];
      if (Math.hypot(points[i][0] - prev[0], points[i][1] - prev[1]) >= 8) {
        simp.push(points[i]);
      }
    }
    simp.push(points[points.length - 1]);
    addWallFromPoints(simp, false, { color: objColor(), width: M.width });
    return;
  }
  const strokes = [];
  const op = objOpacity({ opacity: M.opacity });
  let topZ = nextTopZ(layer);
  const rounded = points.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
  for (let i = 0; i < rounded.length - 1;) {
    const end = Math.min(rounded.length, i + 110);
    const slice = rounded.slice(i, end);
    if (slice.length >= 2) {
      const stroke = { id: newId('stk_'), color: objColor(), width: M.width, opacity: op, points: slice, owner: low(CLOUD.currentUser), seq: 1, z: topZ++, rot: 0 };
      addLocal(layer, 'strokes', stroke);
      strokes.push(stroke);
    }
    if (end >= rounded.length) break;
    i = end - 1;
  }
  if (strokes.length) pushUndo(strokes.map((stroke) => ({ layer, id: stroke.id, kind: 'stroke', obj: null })));
  let appendedAll = strokes.length > 0;
  strokes.forEach((stroke) => { if (!upsertStrokeDom(stroke, layer)) appendedAll = false; });
  if (!appendedAll) fillWorld();
  previewLine(null);
  emitOwnStrokeLive(null, layer, { clear: true, immediate: true });
  strokes.forEach((stroke) => commit({ kind: 'putStroke', layer, stroke }));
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
  g.ids = g.ids || new Set();
  const last = g.points[g.points.length - 1];
  const p = { x: last[0], y: last[1] };
  if (g.layer === 'walls') {
    if (!canControl() || !M.scene) return;
    const fow = ensureSceneFow();
    let hitAny = false;
    (fow.walls || []).forEach((w) => {
      if (!w || g.ids.has(w.id)) return;
      const pts = w.points || [];
      const testPts = w.closed && pts.length >= 3 ? [...pts, pts[0]] : pts;
      if (pointNearStroke({ points: testPts, width: w.width || 6 }, p)) {
        g.ids.add(w.id);
        hitAny = true;
      }
    });
    if (!hitAny) return;
    fow.walls = (fow.walls || []).filter((w) => w && !g.ids.has(w.id));
    if (g.ids.has(M.selectedWallId)) M.selectedWallId = '';
    syncWallsDom();
    renderFowAndVisibility({ stampExplored: false });
    return;
  }
  const bag = layerDoc(g.layer);
  if (!bag) return;
  let added = false;
  const take = (arr, kind) => {
    (arr || []).forEach((obj) => {
      if (!obj || g.ids.has(obj.id)) return;
      const hit = kind === 'stroke'
        ? pointNearStroke(obj, p)
        : (isPolyShape(obj, kind)
          ? pointNearPoly(obj, p)
          : p.x >= obj.x && p.x <= obj.x + (obj.w || 0) && p.y >= obj.y && p.y <= obj.y + (obj.h || 0));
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
function placeShape(a, b, alt, shift = false) {
  const raw = shapeBoxFromDrag(a, b, Boolean(shift));
  if (raw.w < 8 && raw.h < 8) return;
  const box = {
    x: Math.round(raw.x),
    y: Math.round(raw.y),
    w: Math.max(8, Math.round(raw.w)),
    h: Math.max(8, Math.round(raw.h))
  };
  if (M.layer === 'walls') {
    if (!canControl()) return;
    let pts;
    if (M.shapeKind === 'circle') {
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      const rx = box.w / 2;
      const ry = box.h / 2;
      const n = 28;
      pts = [];
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2;
        pts.push([Math.round(cx + Math.cos(ang) * rx), Math.round(cy + Math.sin(ang) * ry)]);
      }
    } else {
      pts = [
        [box.x, box.y],
        [box.x + box.w, box.y],
        [box.x + box.w, box.y + box.h],
        [box.x, box.y + box.h]
      ];
    }
    addWallFromPoints(pts, true, { color: objColor(), width: M.width });
    return;
  }
  const shape = { id: newId('shp_'), kind: M.shapeKind === 'circle' ? 'circle' : 'rect', x: box.x, y: box.y, w: box.w, h: box.h, color: M.color, fill: M.fill, width: M.width, opacity: objOpacity({ opacity: M.opacity }), owner: low(CLOUD.currentUser), seq: 1, z: nextTopZ(M.layer), rot: 0 };
  addLocal(M.layer, 'shapes', shape);
  fillWorld();
  commit({ kind: 'putShape', layer: M.layer, shape });
  rememberNew(M.layer, shape.id, 'shape');
}
function beginTextEdit(id, { keepTool = false } = {}) {
  M.editText = id;
  M.selectedId = id;
  M.sel = [id];
  if (!keepTool) M.tool = 'select';
  M.optShut = false;
  M.railOpen = true;
  syncChrome();
  fillWorld();
  syncMask();
  requestAnimationFrame(() => {
    const el = mount?.querySelector('.map-text-edit');
    if (!el) return;
    el.focus();
    const n = el.value.length;
    try { el.setSelectionRange(n, n); } catch (err) {}
  });
}
function placeText(at) {
  const size = clamp(toInt(M.font, 18), 10, 96);
  const bgColor = hexOk(M.textBg) ? M.textBg : '';
  const fontFamily = ['sans', 'arial', 'serif', 'mono', 'cursive'].includes(M.fontFamily) ? M.fontFamily : 'sans';
  const startDim = measureTextBox({ size, bold: Boolean(M.bold), italic: Boolean(M.italic), underline: Boolean(M.underline), bgColor, fontFamily }, '');
  const text = { id: newId('txt_'), x: Math.round(at.x), y: Math.round(at.y), w: Math.max(140, startDim.w), h: startDim.h, text: '', size, bold: Boolean(M.bold), italic: Boolean(M.italic), underline: Boolean(M.underline), color: objColor(), ...(bgColor ? { bgColor } : {}), ...(fontFamily !== 'sans' ? { fontFamily } : {}), opacity: objOpacity({ opacity: M.opacity }), owner: low(CLOUD.currentUser), seq: 1, z: nextTopZ(M.layer) };
  addLocal(M.layer, 'texts', text);
  commit({ kind: 'putText', layer: M.layer, text });
  rememberNew(M.layer, text.id, 'text');
  beginTextEdit(text.id, { keepTool: true });
}

function finishPointer(e) {
  if (gesture?.type === 'measure' && gesture.pointerId === e.pointerId && e.type === 'pointerup' && (e.button === 2 || Boolean(e.buttons & 1))) {
    if (e.button === 2 || !(e.buttons & 2)) gesture.rightDown = false;
    return;
  }
  pointers.delete(e.pointerId);
  clearHold();
  if ((gesture?.type === 'cp-sv' || gesture?.type === 'cp-hue') && gesture.pointerId === e.pointerId) {
    try { gesture.el?.releasePointerCapture?.(e.pointerId); } catch (err) {}
    gesture = null;
    return;
  }
  if (gesture?.type === 'deck-resize' && gesture.pointerId === e.pointerId) {
    const g = gesture;
    gesture = null;
    const deck = $('mapDeck');
    deck?.classList.remove('resizing');
    const resizer = deck?.querySelector('.map-deck-resizer');
    resizer?.classList.remove('dragging', 'closing');
    try { mount.releasePointerCapture(e.pointerId); } catch (err) {}
    if (g.curH !== undefined) {
      const { minH, maxH, closeH } = deckHeightBounds(deck);
      if (g.curH <= closeH) {
        M.deckOpen = false;
        M.deckArm = '';
        deck?.classList.remove('open');
        mount?.querySelectorAll('[data-map="deck-toggle"]').forEach((el) => {
          el.classList.remove('on');
          el.setAttribute('aria-expanded', 'false');
        });
        applyDeckHeight();
      } else {
        M.deckHeight = clamp(Math.round(g.curH), minH, maxH);
        safeStorageSet('mapDeckHeight', String(M.deckHeight));
        applyDeckHeight();
      }
    }
    return;
  }
  if (M.holdPinged) { M.holdPinged = false; gesture = null; return; }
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
    cancelDragFrame();
    clearDragVisual(g);
    const found = findObj(g.layer, g.id);
    const list = g.items?.length ? g.items : (found ? [{ id: g.id, kind: g.kind, layer: g.layer, origin: g.origin, baseBox: boxOf(found.obj, found.kind), points0: g.points0, before: g.before }] : []);
    const hasPtr = e && e.type !== 'pointercancel' && Number.isFinite(e.clientX) && Number.isFinite(e.clientY);
    const endWorld = hasPtr ? eventToWorld(e, g.stageRect) : null;
    const rawDx = endWorld ? (endWorld.x - g.start.x) : nnum(g.targetDx);
    const rawDy = endWorld ? (endWorld.y - g.start.y) : nnum(g.targetDy);
    if (found && g.moved && list.length > 1) {
      const free = Boolean(e?.altKey) || !M.scene?.settings?.gridOn;
      const pIt = list.find((it) => it.id === g.id) || list[0];
      let adjX = 0;
      let adjY = 0;
      if (!free) {
        if (hasPointGeom(found.obj, found.kind) && pIt?.points0?.length) {
          const shiftedPts = pIt.points0.map((p) => [p[0] + rawDx, p[1] + rawDy]);
          const pb = pointBounds(shiftedPts);
          adjX = Math.round(pb.minX / CELL) * CELL - pb.minX;
          adjY = Math.round(pb.minY / CELL) * CELL - pb.minY;
        } else {
          const baseB = pIt?.baseBox || boxOf(found.obj, found.kind);
          const pLive = { x: baseB.x + rawDx, y: baseB.y + rawDy, w: baseB.w, h: baseB.h };
          const pSnap = snapPos(pLive, false);
          adjX = pSnap.x - pLive.x;
          adjY = pSnap.y - pLive.y;
        }
      }
      const finalDx = rawDx + adjX;
      const finalDy = rawDy + adjY;
      const undos = [];
      const batchItems = [];
      list.forEach((it) => {
        const f = findObj(it.layer, it.id);
        if (!f) return;
        if (hasPointGeom(f.obj, f.kind) && it.points0) {
          shiftStroke(f.obj, it.points0, finalDx, finalDy);
          f.obj.seq = (f.obj.seq || 0) + 1;
          paintPointsEl(f.obj, f.kind);
          const box = boxOf(f.obj, f.kind);
          batchItems.push({ id: it.id, x: box.x, y: box.y, w: box.w, h: box.h, points: f.obj.points, seq: f.obj.seq });
        } else {
          f.obj.x = nnum(it.origin?.x, f.obj.x) + finalDx;
          f.obj.y = nnum(it.origin?.y, f.obj.y) + finalDy;
          f.obj.seq = (f.obj.seq || 0) + 1;
          positionHit(f.obj.id, f.obj, f.kind);
          const item = { id: it.id, x: f.obj.x, y: f.obj.y, seq: f.obj.seq };
          if (f.obj.w) { item.w = f.obj.w; item.h = f.obj.h; }
          batchItems.push(item);
        }
        if (it.before) undos.push({ layer: it.layer, id: it.id, kind: it.kind, obj: it.before });
      });
      syncMask();
      syncPop();
      if (fowModeNow() === 'dynamic' && g.layer === 'play') renderFowAndVisibility({ stampExplored: true });
      if (undos.length) pushUndo(undos);
      if (batchItems.length <= 200) {
        commit({ kind: 'moveBatch', layer: g.layer, items: batchItems });
      } else {
        const chunks = [];
        for (let i = 0; i < batchItems.length; i += 200) {
          chunks.push({ kind: 'moveBatch', layer: g.layer, items: batchItems.slice(i, i + 200) });
        }
        commitSequential(chunks);
      }
    } else if (found && g.moved && hasPointGeom(found.obj, found.kind) && g.points0) {
      const free = Boolean(e?.altKey) || !M.scene?.settings?.gridOn;
      shiftStroke(found.obj, g.points0, rawDx, rawDy);
      if (!free && found.obj.points?.length) {
        const pb = pointBounds(found.obj.points);
        const sx = Math.round(pb.minX / CELL) * CELL;
        const sy = Math.round(pb.minY / CELL) * CELL;
        shiftStroke(found.obj, g.points0, rawDx + (sx - pb.minX), rawDy + (sy - pb.minY));
      }
      found.obj.seq = (found.obj.seq || 0) + 1;
      paintPointsEl(found.obj, found.kind);
      syncMask();
      if (g.before) pushUndo([{ layer: g.layer, id: g.id, kind: g.kind, obj: g.before }]);
      const box = boxOf(found.obj, found.kind);
      commit({ kind: 'resize', layer: g.layer, id: g.id, x: box.x, y: box.y, w: box.w, h: box.h, points: found.obj.points, seq: found.obj.seq });
    } else if (found && g.moved) {
      const pIt = list[0];
      const baseB = pIt?.baseBox || boxOf(found.obj, found.kind);
      const free = Boolean(e?.altKey) || !M.scene?.settings?.gridOn;
      const snapped = snapPos({ x: baseB.x + rawDx, y: baseB.y + rawDy, w: baseB.w, h: baseB.h }, free);
      if (found.kind === 'token' && !found.obj.w) {
        found.obj.x = nnum(pIt?.origin?.x, found.obj.x) + (snapped.x - baseB.x);
        found.obj.y = nnum(pIt?.origin?.y, found.obj.y) + (snapped.y - baseB.y);
      } else {
        writeBox(found.obj, found.kind, snapped);
      }
      found.obj.seq = (found.obj.seq || 0) + 1;
      positionHit(found.obj.id, found.obj, found.kind);
      syncMask();
      syncPop();
      if (fowModeNow() === 'dynamic' && g.layer === 'play') renderFowAndVisibility({ stampExplored: true });
      if (g.before) pushUndo([{ layer: g.layer, id: g.id, kind: g.kind, obj: g.before }]);
      const moveOp = { kind: found.obj.w ? 'resize' : 'move', layer: g.layer, id: g.id, x: found.obj.x, y: found.obj.y, seq: found.obj.seq };
      if (found.obj.w) { moveOp.w = found.obj.w; moveOp.h = found.obj.h || snapped.h; }
      commit(moveOp);
    } else if (found) {
      const now = Date.now();
      if (g.clickReset) M.sel = g.clickReset;
      if (found.kind === 'text' && M.lastTextId === found.obj.id && now - (M.lastTextAt || 0) < 450 && (M.sel || []).length <= 1) beginTextEdit(found.obj.id);
      M.lastTextId = found.obj.id;
      M.lastTextAt = now;
      M.selectedId = found.obj.id;
      if (['shape', 'text', 'stroke'].includes(found.kind)) { M.optShut = false; M.railOpen = true; }
      syncChrome();
      syncMask();
      syncPop();
      fillSide();
    }
    if (g.measuredMove) {
      if (g.moved && M.measureFade === 'linger' && found && g.measuredStart) {
        const fb = boxOf(found.obj, found.kind);
        const pEnd = { x: fb.x + fb.w / 2, y: fb.y + fb.h / 2 };
        setOwnRuler([g.measuredStart, pEnd], { sticky: true, immediate: true, forceMode: 'line' });
      } else {
        clearOwnRuler({ immediate: true });
      }
    }
    if (g.moved) emitOwnMoveLive(null, { clear: true });
  } else if (g.type === 'marquee') {
    const band = $('mapBand');
    if (band) band.hidden = true;
    const x1 = Math.min(g.start.x, world.x);
    const y1 = Math.min(g.start.y, world.y);
    const x2 = Math.max(g.start.x, world.x);
    const y2 = Math.max(g.start.y, world.y);
    const hits = [];
    const checkFowHidden = !canControl() && fowModeNow() === 'dynamic';
    if (x2 - x1 > 6 || y2 - y1 > 6) {
      const scan = (layer) => {
        const bag = layerDoc(layer);
        if (!bag) return;
        [['tokens', 'token'], ['shapes', 'shape'], ['texts', 'text'], ['images', 'image'], ['strokes', 'stroke']].forEach(([key, kind]) => {
          (bag[key] || []).forEach((obj) => {
            if (kind === 'token' && !canControlToken(obj)) return;
            if (checkFowHidden && layer === 'play') {
              const domEl = mount?.querySelector(`#mapWorld .map-layer-play .map-hit[data-id="${CSS.escape(obj.id)}"]`);
              if (domEl && domEl.classList.contains('fow-hidden')) return;
            }
            const b = boxOf(obj, kind);
            if (b.x < x2 && b.x + b.w > x1 && b.y < y2 && b.y + b.h > y1) hits.push(obj.id);
          });
        });
      };
      scan(M.layer);
    }
    M.sel = expandGroupIds(hits, M.layer).filter((id) => {
      const h = findObj(M.layer, id);
      return h && (h.kind !== 'token' || canControlToken(h.obj));
    });
    M.selectedId = M.sel[0] || '';
    if (selectedStyleHit()) { M.optShut = false; M.railOpen = true; }
    syncChrome();
    fillWorld();
    syncMask();
    syncPop();
  } else if (g.type === 'wall-drag') {
    if (g.moved && canControl() && M.scene) {
      const wall = ensureSceneFow().walls.find((w) => w && w.id === g.id);
      if (wall) {
        wall.seq = (wall.seq || 0) + 1;
        syncWallsDom();
        renderFowAndVisibility({ stampExplored: false });
        commit({ kind: 'putWall', wall });
      }
    }
  } else if (g.type === 'paint') {
    if (g.moved && g.points.length >= 2) commitPaint(g.points, g.layer || M.layer);
    else {
      previewLine(null);
      emitOwnStrokeLive(null, g.layer || M.layer, { clear: true, immediate: true });
    }
  } else if (g.type === 'erase') {
    const ids = [...(g.ids || [])];
    previewLine(null);
    if (g.layer === 'walls') {
      if (ids.length) {
        syncWallsDom();
        renderFowAndVisibility({ stampExplored: false });
        syncChrome();
        commit({ kind: 'delWall', ids });
      }
    } else {
      if (ids.length) commit({ kind: 'erase', layer: g.layer, ids });
      fillWorld();
    }
  } else if (g.type === 'shape' && g.moved) {
    placeShape(g.start, world, e.altKey, e.shiftKey);
    previewLine(null);
  } else if (g.type === 'fow-shape') {
    previewLine(null);
    if (g.moved && canControl() && M.scene && fowModeNow() !== 'off') {
      const raw = shapeBoxFromDrag(g.start, world, Boolean(e.shiftKey));
      if (raw.w >= 8 || raw.h >= 8) {
        const entry = {
          id: newId('fow_'),
          op: M.fowAction === 'hide' ? 'hide' : 'reveal',
          kind: M.fowShape === 'circle' ? 'circle' : 'rect',
          x: Math.round(raw.x),
          y: Math.round(raw.y),
          w: Math.max(8, Math.round(raw.w)),
          h: Math.max(8, Math.round(raw.h)),
          at: Date.now()
        };
        const fow = ensureSceneFow();
        fow.ops.push(entry);
        if (fow.ops.length > 320) fow.ops = fow.ops.slice(-320);
        renderFowAndVisibility({ stampExplored: false });
        commit({ kind: 'fowOp', entry });
      }
    }
  } else if (g.type === 'rotate' || g.type === 'resize') {
    const found = findObj(g.layer, g.id);
    if (found && g.moved) {
      if (g.type === 'resize' && !hasPointGeom(found.obj, found.kind)) {
        const live = boxOf(found.obj, found.kind);
        const snapped = snapResizeBox(g.box, live, g.handle, e.altKey || !M.scene?.settings?.gridOn);
        writeBox(found.obj, found.kind, snapped);
      }
      found.obj.seq = (found.obj.seq || 0) + 1;
      if (g.before) pushUndo([{ layer: g.layer, id: g.id, kind: g.kind, obj: g.before }]);
      const box = boxOf(found.obj, found.kind);
      commit({ kind: 'resize', layer: g.layer, id: found.obj.id, x: found.obj.x ?? box.x, y: found.obj.y ?? box.y, w: found.obj.w || box.w, h: found.obj.h || box.h, rot: found.obj.rot || 0, points: hasPointGeom(found.obj, found.kind) ? found.obj.points : undefined, seq: found.obj.seq });
      fillWorld();
    }
  } else if (g.type === 'measure') {
    const pt = measureSnapPt(world, e.altKey);
    const basePts = Array.isArray(g.points) && g.points.length ? g.points : [g.start];
    const lastBase = basePts[basePts.length - 1];
    const pts = (basePts.length >= 2 && lastBase && Math.hypot(pt.x - lastBase.x, pt.y - lastBase.y) < 2)
      ? [...basePts]
      : [...basePts, pt];
    const hasSpan = pts.some((p, i) => i > 0 && Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) >= 2);
    if (!hasSpan || (M.measureFade !== 'linger' && !e.shiftKey)) {
      clearOwnRuler({ immediate: true });
    } else {
      setOwnRuler(pts, { sticky: true, immediate: true });
    }
  } else if (g.type === 'pan') {
    if (g.rightPan) M.suppressCtxUntil = Date.now() + 300;
    if (!g.rightPan && !g.moved && M.tool === 'select') {
      M.selectedId = '';
      M.sel = [];
      hideFloats();
      syncChrome();
      syncPop();
      fillSide();
    }
  }
  if (barsRefreshQueued) { barsRefreshQueued = false; refreshBars(); }
  if (reloadQueued && !holdLoads) { reloadQueued = false; reload({ quiet: true }); }
  if (barsRefreshQueued) { barsRefreshQueued = false; refreshBars(); }
  syncMask();
  anchorFloats();
}
function onWheel(e) {
  if (!e.target.closest('#mapStage') || e.target.closest('.map-pop,.map-menu,.map-ask')) return;
  e.preventDefault();
  if (e.ctrlKey || e.altKey) zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.08 : 0.92);
  else if (e.shiftKey) { M.cam.x -= e.deltaY || e.deltaX || 0; applyCam(); }
  else { M.cam.y -= e.deltaY || 0; M.cam.x -= e.deltaX || 0; applyCam(); }
}
function sectionsState() {
  const raw = Array.isArray(M.index?.sections) ? M.index.sections : [];
  const norm = raw.map((s) => ({
    ...s,
    parentId: s?.parentId ? String(s.parentId) : '',
    open: (!canControl() && M.secOpenLocal.has(s.id)) ? M.secOpenLocal.get(s.id) : (s?.open !== false),
    members: Array.isArray(s?.members) ? s.members : []
  }));
  if (norm.some((s) => s.id === 'sec_std')) return norm;
  if (!canControl()) return norm;
  return [{ id: 'sec_std', name: 'Standardordner', parentId: '', open: true, members: [] }, ...norm];
}
function askName(title, done, opts = {}) {
  const old = $('mapAsk');
  if (old) old.remove();
  const box = document.createElement('form');
  box.id = 'mapAsk';
  box.className = 'map-ask';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', title);
  const back = document.activeElement;
  const dual = Boolean(opts.dualOpen);
  box.innerHTML = dual
    ? `<p>${esc(title)}</p><input name="nm" class="inp" maxlength="40" placeholder="Kartenname…"><p class="map-note" hidden>Name fehlt.</p><div class="map-ask-acts"><button type="button" class="btn" data-stay>Erstellen</button><button type="submit" class="btn btn-pri">Erstellen &amp; öffnen</button><button type="button" class="btn" data-cancel>Abbrechen</button></div>`
    : `<p>${esc(title)}</p><input name="nm" class="inp" maxlength="40"><p class="map-note" hidden>Name fehlt.</p><button type="submit" class="btn btn-pri">Bestätigen</button><button type="button" class="btn" data-cancel>Abbrechen</button>`;
  mount.appendChild(box);
  const restore = () => { if (back && back.isConnected && back !== document.body && typeof back.focus === 'function') { try { back.focus({ preventScroll: true }); } catch (err) {} } };
  box.nm.focus();
  const submitWith = (openAfter) => {
    const name = box.nm.value.trim();
    if (!name) { box.querySelector('.map-note').hidden = false; return; }
    box.remove();
    restore();
    done(name, openAfter);
  };
  box.addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitWith(true);
  });
  box.querySelector('[data-stay]')?.addEventListener('click', () => submitWith(false));
  box.querySelector('[data-cancel]').addEventListener('click', () => { box.remove(); restore(); });
}

function onClick(e) {
  if (!e.target.closest('#mapMenu')) { const menu = $('mapMenu'); if (menu) menu.hidden = true; }
  if (M.chatMenuId && !e.target.closest('.map-chat-act')) {
    M.chatMenuId = '';
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    if (M.sideTab === 'chat' && !M.optsOpen) fillSide();
  }
  const b = e.target.closest('[data-map]');
  if (!b || !mount.contains(b)) return;
  const act = b.dataset.map;
  if (act === 'boot-retry') { window.location.reload(); return; }
  if (act === 'chat-more') {
    const id = String(b.dataset.id || '');
    M.chatMenuId = M.chatMenuId === id ? '' : id;
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    return;
  }
  if (act === 'chat-hide') {
    hideChat(String(b.dataset.id || ''));
    return;
  }
  if (act === 'toggle-chars') { M.charsOpen = !M.charsOpen; $('mapSide').dataset.sig = ''; fillSide(); paint(false); return; }
   if (act === 'side-tab') {
     M.optsOpen = false;
     M.sideTab = b.dataset.tab;
     if (b.dataset.tab === 'chat') { M.chatPinned = true; loadChat(); }
     if (b.dataset.tab === 'watch') { loadWatchState({ quiet: true }); }
     $('mapSide').dataset.sig = '';
     fillSide();
     if (b.dataset.tab === 'chat') syncChatScroll(true);
     return;
   }
   if (handleWatchSideAction(act, b)) return;
   if (act === 'map-opts') {
     M.railMenuOpen = false;
     M.drawFlyoutOpen = false;
     M.clearDrawArm = false;
     M.optsOpen = !M.optsOpen;
     M.charsOpen = true;
     $('mapSide').dataset.sig = '';
     fillSide();
     syncChrome();
     return;
   }
   if (act === 'player-view-window') { openPlayerViewWindow(); return; }
   if (act === 'player-view-fullscreen') { toggleMapFullscreen(); return; }
   if (act === 'scheme') { writeMapUi('scheme', b.dataset.id); applyScheme(b.dataset.id); $('mapSide').dataset.sig = ''; fillSide(); return; }
  if (act === 'rail') {
    M.railOpen = !M.railOpen;
    if (!M.railOpen) {
      M.railMenuOpen = false;
      M.drawFlyoutOpen = false;
      M.pillPop = '';
      M.clearDrawArm = false;
    }
    syncChrome();
    return;
  }
  if (act === 'rail-menu') {
    M.railMenuOpen = !M.railMenuOpen;
    M.drawFlyoutOpen = false;
    M.colorPickerOpen = false;
    M.pillPop = '';
    M.clearDrawArm = false;
    syncChrome();
    return;
  }
  if (act === 'rail-draw') {
    if (!isDrawToolActive()) {
      flushPolygonIfOpen();
      const target = M.lastDrawTool === 'erase' ? 'erase' : (M.lastDrawTool === 'shape' ? 'shape' : 'paint');
      M.tool = target;
      M.optShut = false;
      M.selectedId = '';
      M.sel = [];
      hideFloats();
      syncMask();
      syncPop();
      M.drawFlyoutOpen = true;
    } else {
      M.drawFlyoutOpen = !M.drawFlyoutOpen;
    }
    M.railMenuOpen = false;
    M.colorPickerOpen = false;
    M.pillPop = '';
    M.clearDrawArm = false;
    syncChrome();
    return;
  }
  if (act === 'std-color-toggle') {
    M.colorPickerOpen = !M.colorPickerOpen;
    if (M.colorPickerOpen) {
      const cur = accentColor();
      M.colorDraft = cur;
      M.colorHsv = hexToHsv(cur);
    } else {
      M.colorDraft = '';
      M.colorHsv = null;
    }
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    M.pillPop = '';
    M.clearDrawArm = false;
    syncChrome();
    return;
  }
  if (act === 'std-color-preset') {
    const col = String(b.dataset.color || '').toLowerCase();
    if (!hexOk(col)) return;
    M.colorDraft = col;
    M.colorHsv = hexToHsv(col);
    updateStdColorDom(col, M.colorHsv);
    return;
  }
  if (act === 'std-color-clear') {
    commitStdColor('#f43f5e', { close: false, reset: true });
    return;
  }
  if (act === 'std-color-cancel') {
    M.colorPickerOpen = false;
    M.colorDraft = '';
    M.colorHsv = null;
    syncChrome();
    return;
  }
  if (act === 'std-color-ok') {
    const inpHex = String($('mapStdColorHex')?.value || '').trim().toLowerCase();
    const normInp = /^#[0-9a-f]{6}$/.test(inpHex) ? inpHex : (/^[0-9a-f]{6}$/.test(inpHex) ? '#' + inpHex : '');
    const chosen = normInp || (hexOk(M.colorDraft) ? M.colorDraft : accentColor());
    commitStdColor(chosen, { close: true });
    return;
  }
  if (act === 'open-dice') {
    if (!M.offline && M.campId) CLOUD.activeCampaignId = M.campId;
    liftFloats();
    toggleDockTool('dice');
    const bd = document.getElementById('diceBackdrop');
    if (bd) bd.classList.add('hidden');
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    M.colorPickerOpen = false;
    syncChrome();
    return;
  }
  if (act === 'pill-pop') {
    const pop = String(b.dataset.pop || '');
    M.pillPop = M.pillPop === pop ? '' : pop;
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    M.colorPickerOpen = false;
    syncChrome();
    return;
  }
  if (act === 'draw-mode') {
    const mode = b.dataset.mode;
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    M.pillPop = '';
    M.clearDrawArm = false;
    if (mode === 'paint') {
      flushPolygonIfOpen();
      M.tool = 'paint';
      M.lastDrawTool = 'paint';
      M.optShut = false;
      syncChrome();
      return;
    }
    if (mode === 'erase') {
      flushPolygonIfOpen();
      M.tool = 'erase';
      M.lastDrawTool = 'erase';
      M.optShut = false;
      syncChrome();
      return;
    }
    const nextKind = mode === 'circle' ? 'circle' : (mode === 'polygon' ? 'polygon' : 'rect');
    if (nextKind !== 'polygon') flushPolygonIfOpen();
    M.tool = 'shape';
    M.lastDrawTool = 'shape';
    M.shapeKind = nextKind;
    M.optShut = false;
    syncChrome();
    return;
  }
  if (act === 'draw-clear-all') {
    if (!M.scene) return;
    if (!M.clearDrawArm) {
      M.clearDrawArm = true;
      syncChrome();
      return;
    }
    M.clearDrawArm = false;
    M.drawFlyoutOpen = false;
    if (M.layer === 'walls') {
      if (!canControl()) { syncChrome(); return; }
      flushFowPoly({ cancel: true });
      const fow = ensureSceneFow();
      fow.walls = [];
      M.selectedWallId = '';
      syncWallsDom();
      renderFowAndVisibility({ stampExplored: false });
      syncChrome();
      commit({ kind: 'clearWalls' });
      toast('Alle Wände gelöscht.');
      return;
    }
    flushPolygonIfOpen();
    const bag = layerDoc(M.layer);
    const pairs = [];
    if (bag) {
      ['strokes', 'shapes'].forEach((k) => {
        (bag[k] || []).forEach((obj) => {
          if (obj && obj.id && canDelete(obj)) pairs.push({ id: obj.id, layer: M.layer });
        });
      });
    }
    if (!pairs.length) {
      toast('Keine löschbaren Zeichnungen auf dieser Ebene.');
      syncChrome();
      return;
    }
    deleteMany(pairs).then(() => toast(`${pairs.length} Zeichnung${pairs.length === 1 ? '' : 'en'} gelöscht.`));
    syncChrome();
    return;
  }
  if (act === 'stroke-transp-btn') {
    const editIds = optEditIds(b);
    if (editIds) {
      applyStyleToSelected(['shape'], (h) => { h.obj.color = 'transparent'; }, { explicitIds: editIds });
    } else {
      M.color = 'transparent';
    }
    M.pillPop = '';
    syncChrome();
    return;
  }
  if (act === 'fill-transp-btn') {
    const editIds = optEditIds(b);
    if (editIds) {
      applyStyleToSelected(['shape'], (h) => { h.obj.fill = ''; }, { explicitIds: editIds });
    } else {
      M.fill = '';
    }
    M.pillPop = '';
    syncChrome();
    return;
  }
  if (act === 'text-bg-color') {
    const col = String(b.dataset.color || '').trim();
    if (!hexOk(col)) return;
    M.textBg = col;
    const editIds = optEditIds(b);
    if (editIds) {
      applyStyleToSelected(['text'], (h) => { h.obj.bgColor = col; }, { explicitIds: editIds });
    }
    M.pillPop = '';
    syncChrome();
    return;
  }
  if (act === 'text-bg-transp-btn') {
    const editIds = optEditIds(b);
    if (editIds) {
      applyStyleToSelected(['text'], (h) => { delete h.obj.bgColor; }, { explicitIds: editIds });
    } else {
      M.textBg = '';
    }
    M.pillPop = '';
    syncChrome();
    return;
  }
  if (act === 'font-flag-btn') {
    const flag = b.dataset.flag;
    if (!['bold', 'italic', 'underline'].includes(flag)) return;
    const editIds = optEditIds(b);
    if (editIds) {
      applyStyleToSelected(['text'], (h) => { h.obj[flag] = !h.obj[flag]; }, { explicitIds: editIds });
      return;
    }
    M[flag] = !M[flag];
    syncChrome();
    return;
  }
  if (act === 'text-size') {
    const sz = clamp(toInt(b.dataset.size, 18), 10, 96);
    const editIds = optEditIds(b);
    if (editIds) {
      applyStyleToSelected(['text'], (h) => { h.obj.size = sz; }, { explicitIds: editIds });
    } else {
      M.font = sz;
    }
    M.pillPop = '';
    syncChrome();
    return;
  }
  if (act === 'shape-kind') {
    const nextKind = b.dataset.kind === 'circle' ? 'circle' : (b.dataset.kind === 'polygon' ? 'polygon' : 'rect');
    const editIds = optEditIds(b);
    if (editIds) {
      if (nextKind !== 'polygon') {
        applyStyleToSelected(['shape'], (h) => { if (h.obj.kind !== 'polygon') h.obj.kind = nextKind; }, { explicitIds: editIds });
      }
      return;
    }
    if (nextKind !== 'polygon') flushPolygonIfOpen();
    M.shapeKind = nextKind;
    syncChrome();
    return;
  }
  if (act === 'measure-mode') {
    const nextMode = ['line', 'square', 'radius', 'angle', 'beam'].includes(b.dataset.mode) ? b.dataset.mode : 'line';
    M.measureMode = nextMode;
    M.pillPop = '';
    syncChrome();
    return;
  }
  if (act === 'measure-snap') {
    const nextSnap = ['center', 'corner', 'none'].includes(b.dataset.snap) ? b.dataset.snap : 'center';
    M.measureSnap = nextSnap;
    writeMapUi('measureSnap', M.measureSnap);
    M.pillPop = '';
    syncChrome();
    return;
  }
  if (act === 'measure-fade') {
    M.measureFade = b.dataset.val === 'linger' ? 'linger' : 'instant';
    writeMapUi('measureFade', M.measureFade);
    syncChrome();
    return;
  }
  if (act === 'measure-angle') { M.measureAngle = toInt(b.dataset.angle, 45); paint(false); return; }
  if (act === 'pip') {
    const input = document.createElement('input');
    input.className = 'inp';
    input.value = b.textContent;
    const key = b.dataset.key;
    const id = b.dataset.id;
    const prev = toInt(b.textContent, 0);
    b.replaceWith(input);
    input.focus();
    input.select();
    input.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter') return;
      const raw = input.value.trim();
      const m = raw.match(/^([+-])\s*(\d+)$/);
      const delta = m ? (m[1] === '-' ? -Number(m[2]) : Number(m[2])) : Number(raw) - prev;
      applyPip(id, key, delta);
    });
    return;
  }
  if (act === 'gear') { M.gear = !M.gear; M.gearDirty = true; const hit = selected(); if (M.gear && hit?.obj?.charId) fetchForeignCharacterSheet(hit.obj.charId).then(() => { M.gearDirty = true; syncPop(); }); syncPop(); return; }
  if (act === 'gear-tab') {
    if (!canControl()) return;
    M.gearTab = b.dataset.tab === 'fow' ? 'fow' : 'general';
    M.gearDirty = true;
    syncPop();
    return;
  }
  if (act === 'vis-angle-preset') {
    if (!canControl()) return;
    const deg = clamp(toInt(b.dataset.deg, 360), 10, 360);
    updateTokenVision(b.dataset.id || '', b.dataset.layer || M.layer, { angle: deg }, { commitNow: true, syncPopover: true });
    return;
  }
  if (act === 'vis-facing') {
    if (!canControl()) return;
    const facing = ['north', 'east', 'south', 'west'].includes(b.dataset.facing) ? b.dataset.facing : 'north';
    updateTokenVision(b.dataset.id || '', b.dataset.layer || M.layer, { facing }, { commitNow: true, syncPopover: true });
    return;
  }
  if (act === 'fow-mode') {
    if (!canControl()) return;
    const mode = b.dataset.mode === 'static' ? 'static' : (b.dataset.mode === 'dynamic' ? 'dynamic' : 'off');
    saveSettings({ fowMode: mode });
    return;
  }
  if (act === 'fow-action') {
    if (!canControl()) return;
    M.fowAction = b.dataset.val === 'hide' ? 'hide' : 'reveal';
    if (M.fowPoly) previewFowPoly(M.shiftDown);
    syncChrome();
    return;
  }
  if (act === 'fow-shape') {
    if (!canControl()) return;
    const next = ['rect', 'circle', 'polygon', 'wall'].includes(b.dataset.kind) ? b.dataset.kind : 'rect';
    if (next === 'wall' && fowModeNow() !== 'dynamic') return;
    if (M.fowPoly && M.fowPoly.kind !== next) {
      if (M.fowPoly.kind === 'wall' && M.fowPoly.points.length >= 2) flushFowPoly({ close: false });
      else flushFowPoly({ cancel: true });
    }
    M.fowShape = next;
    M.wallClearArm = false;
    syncWallsDom();
    syncChrome();
    return;
  }
  if (act === 'fow-cover-all' || act === 'fow-reveal-all') {
    if (!canControl() || !M.scene) return;
    const covered = act === 'fow-cover-all';
    flushFowPoly({ cancel: true });
    const fow = ensureSceneFow();
    fow.baseCovered = covered;
    fow.ops = [];
    fow.resetSeq = toInt(fow.resetSeq, 0) + 1;
    M.fowExplored = { mapId: M.mapId, resetSeq: fow.resetSeq, stamps: [] };
    M.fowLastStampByTok.clear();
    renderFowAndVisibility({ stampExplored: false });
    commit({ kind: 'fowReset', covered });
    toast(covered ? 'Ganze Karte verdeckt.' : 'Ganze Karte aufgedeckt.');
    return;
  }
  if (act === 'fow-clear-walls') {
    if (!canControl() || !M.scene) return;
    if (!M.wallClearArm) {
      M.wallClearArm = true;
      syncChrome();
      return;
    }
    M.wallClearArm = false;
    flushFowPoly({ cancel: true });
    const fow = ensureSceneFow();
    fow.walls = [];
    M.selectedWallId = '';
    syncWallsDom();
    renderFowAndVisibility({ stampExplored: false });
    syncChrome();
    commit({ kind: 'clearWalls' });
    toast('Alle Wände gelöscht.');
    return;
  }
  if (act === 'del-wall') {
    if (!canControl()) return;
    const menu = $('mapMenu');
    if (menu) menu.hidden = true;
    M.menuAt = null;
    deleteWallById(b.dataset.id || M.selectedWallId);
    return;
  }
  if (act === 'markers') {
    const id = b.dataset.id || selected()?.obj?.id || '';
    const layer = b.dataset.layer || selected()?.layer || M.layer;
    if (!id) return;
    if (M.markerDlg && M.markerDlg.id === id && M.markerDlg.layer === layer) {
      M.markerDlg = null;
      fillMarkerDlg();
      return;
    }
    M.markerDlg = { id, layer };
    fillMarkerDlg();
    if (!M.offline) {
      fetchTokenMarkers(false).then(() => { fillMarkerDlg(); refreshBars(); M.gearDirty = true; syncPop(); });
    }
    return;
  }
  if (act === 'marker-toggle') {
    const tokId = b.dataset.tok || '';
    const layer = b.dataset.layer || M.layer;
    const mid = b.dataset.mid || '';
    const hit = findObj(layer, tokId);
    if (!hit || hit.kind !== 'token' || !mid) return;
    const cur = new Set(Array.isArray(hit.obj.markers) ? hit.obj.markers : []);
    if (cur.has(mid)) cur.delete(mid);
    else cur.add(mid);
    const ordered = campVisibleMarkers().map((m) => m.id).filter((id) => cur.has(id));
    cur.forEach((id) => { if (!ordered.includes(id)) ordered.push(id); });
    updateTokenMarkers(tokId, layer, ordered);
    return;
  }
  if (act === 'marker-clear') {
    const tokId = b.dataset.tok || '';
    const layer = b.dataset.layer || M.layer;
    updateTokenMarkers(tokId, layer, []);
    return;
  }
  if (act === 'marker-close') {
    M.markerDlg = null;
    fillMarkerDlg();
    return;
  }
  if (act === 'aura-swatch') {
    const tokId = b.dataset.id || '';
    const layer = b.dataset.layer || M.layer;
    const color = hexOk(b.dataset.color) ? b.dataset.color : '#38bdf8';
    updateTokenAura(tokId, layer, { auraColor: color }, { commitNow: true, syncPopover: true });
    return;
  }
  if (act === 'save-default') {
    const hit = selected();
    if (!hit) return;
    const id = hit.obj.actorId || hit.obj.charId || hit.obj.id;
    const box = boxOf(hit.obj, 'token');
    const barPlace = ['below', 'above', 'over-top', 'over-bottom'].includes(hit.obj.barPlace) ? hit.obj.barPlace : 'below';
    const namePlace = hit.obj.namePlace === 'above' ? 'above' : 'below';
    commitIndex({ kind: 'setTokenDefault', id, w: Math.round(box.w), h: Math.round(box.h), bars: tokenBarsList(hit.obj), barPlace, namePlace, unlinked: Boolean(hit.obj.unlinked), ...(hit.obj.vision ? { vision: normalizeVision(hit.obj.vision) } : {}) }).then((res) => {
      if (res?.ok) toast('Default-Token aktualisiert.');
    });
    return;
  }
  if (act === 'reset-default') {
    const id = b.dataset.id;
    if (M.resetArm !== id) { M.resetArm = id; M.gearDirty = true; syncPop(); return; }
    M.resetArm = '';
    const hit = selected();
    if (hit && hit.kind === 'token') {
      hit.obj.w = 64; hit.obj.h = 64; hit.obj.bars = ['lp', 'mlp'];
      hit.obj.barPlace = 'below'; hit.obj.namePlace = 'below';
      delete hit.obj.unlinked;
      delete hit.obj.vision;
      hit.obj.seq = (hit.obj.seq || 0) + 1;
      commit({ kind: 'putToken', layer: hit.layer, token: hit.obj });
      fillWorld();
    }
    commitIndex({ kind: 'setTokenDefault', id, reset: true });
    M.gearDirty = true;
    syncPop();
    return;
  }
  if (act === 'jrn-search-clear') {
    M.jrnQuery = '';
    const inp = mount?.querySelector('[data-map="jrn-search"]');
    if (inp) { inp.value = ''; inp.focus(); }
    updateJournalTreeOnly();
    return;
  }
  if (act === 'open-cnotes') {
    if (!M.offline && M.campId) CLOUD.activeCampaignId = M.campId;
    liftFloats();
    toggleDockTool('cnotes');
    const bd = document.getElementById('notesBackdrop');
    if (bd) bd.classList.add('hidden');
    return;
  }
  if (act === 'open-bio') {
    const kind = b.dataset.bioKind === 'actor' ? 'actor' : 'handout';
    const id = String(b.dataset.id || '');
    if (!id) return;
    if (M.tokOpt && kind === 'actor' && M.tokOpt.id === id) {
      M.tokOpt = null;
      fillTokOptDlg();
    }
    openBioModal(kind, id, false);
    return;
  }
  if (act === 'ho-close') {
    M.handoutModal = null;
    fillHandoutDlg();
    return;
  }
  if (act === 'ho-zoom') {
    if (!M.handoutModal) return;
    M.handoutModal.zoomed = !M.handoutModal.zoomed;
    fillHandoutDlg({ force: true });
    return;
  }
  if (act === 'ho-edit') {
    if (!canControl() || !M.handoutModal) return;
    openBioModal(M.handoutModal.kind, M.handoutModal.id, true);
    return;
  }
  if (act === 'ho-edit-cancel') {
    if (!M.handoutModal) return;
    openBioModal(M.handoutModal.kind, M.handoutModal.id, false);
    return;
  }
  if (act === 'ho-img-upload') {
    if (!canControl() || !M.handoutModal?.draft) return;
    syncHandoutDraftFromDom();
    M.hoImgUpload = true;
    M.thumbFor = '';
    M.charImgId = '';
    M.actorImgId = '';
    M.galUploadOnly = false;
    $('mapFile')?.click();
    return;
  }
  if (act === 'ho-img-clear') {
    if (!canControl() || !M.handoutModal?.draft) return;
    syncHandoutDraftFromDom();
    M.handoutModal.draft.imgId = '';
    fillHandoutDlg({ force: true });
    return;
  }
  if (act === 'ho-save') {
    if (!canControl() || !M.handoutModal?.draft) return;
    syncHandoutDraftFromDom();
    const hm = M.handoutModal;
    const d = hm.draft;
    const cleanTitle = String(d.title || '').trim() || (hm.kind === 'actor' ? 'NPC-Token' : 'Handout');
    const visMode = ['none', 'all', 'users'].includes(d.visMode) ? d.visMode : 'none';
    const visUsers = visMode === 'users' ? (Array.isArray(d.visUsers) ? d.visUsers : []) : [];
    const targetSecId = String(d.secId || '');
    const saveOp = hm.kind === 'actor'
      ? { kind: 'putActor', id: hm.id, name: cleanTitle, imgId: d.imgId || '', bio: d.bio || '', gmNotes: d.gmNotes || '', visMode, visUsers }
      : { kind: 'putHandout', id: hm.id, title: cleanTitle, imgId: d.imgId || '', bio: d.bio || '', gmNotes: d.gmNotes || '', visMode, visUsers };
    commitIndex(saveOp).then(() => {
      if (targetSecId) moveTokenToSection(`${hm.kind}:${hm.id}`, targetSecId);
      const side = $('mapSide');
      if (side) side.dataset.sig = '';
      fillSide();
      openBioModal(hm.kind, hm.id, false);
      toast('Gespeichert.');
    });
    return;
  }
  if (act === 'ho-del') {
    if (!canControl() || !M.handoutModal || M.handoutModal.kind !== 'handout') return;
    if (!M.handoutModal.delArmed) {
      syncHandoutDraftFromDom();
      M.handoutModal.delArmed = true;
      fillHandoutDlg({ force: true });
      return;
    }
    const delId = M.handoutModal.id;
    M.handoutModal = null;
    fillHandoutDlg();
    commitIndex({ kind: 'delHandout', id: delId }).then(() => {
      const side = $('mapSide');
      if (side) side.dataset.sig = '';
      fillSide();
      toast('Handout gelöscht.');
    });
    return;
  }
  if (act === 'ho-show') {
    if (!canControl() || !M.handoutModal) return;
    const hm = M.handoutModal;
    const item = findBioItem(hm.kind, hm.id);
    if (!item) return;
    const curVis = ['none', 'all', 'users'].includes(item.visMode) ? item.visMode : (item.show ? 'all' : 'none');
    const proceed = () => {
      const sid = newId('sh_');
      M.seenShowIds.add(sid);
      const payload = { id: sid, kind: hm.kind, targetId: hm.id, user: CLOUD.currentUser || 'SL', at: Date.now() };
      if (!M.offline && M.mapId) {
        post({ action: 'ephemeral', op: 'showHandout', mapId: M.mapId, ...payload }).catch(() => {});
        broadcast({ kind: 'showHandout', show: payload }, { ephemeral: true, skipRtc: true });
      }
      toast(curVis === 'none' ? 'Für alle Spieler freigegeben und eingeblendet.' : 'Bei den berechtigten Spielern eingeblendet.');
      fillHandoutDlg({ force: true });
      const side = $('mapSide');
      if (side) side.dataset.sig = '';
      fillSide();
    };
    if (curVis === 'none') {
      const upOp = hm.kind === 'actor'
        ? { kind: 'putActor', id: hm.id, visMode: 'all', visUsers: [] }
        : { kind: 'putHandout', id: hm.id, visMode: 'all', visUsers: [] };
      commitIndex(upOp).then(proceed);
    } else {
      proceed();
    }
    return;
  }
  if (act === 'actor-add') {
    if (!canControl()) return;
    askName('NPC-Token', (name) => commitIndex({ kind: 'putActor', name, id: newId('act_') }).then(() => { const side = $('mapSide'); if (side) side.dataset.sig = ''; fillSide(); }));
    return;
  }
  if (act === 'handout-add') {
    if (!canControl()) return;
    askName('Neues Handout', (title) => {
      const id = newId('ho_');
      commitIndex({ kind: 'putHandout', id, title, visMode: 'none', bio: '', gmNotes: '' }).then(() => {
        const side = $('mapSide');
        if (side) side.dataset.sig = '';
        fillSide();
        openBioModal('handout', id, true);
      });
    });
    return;
  }
  if (act === 'sec-add') {
    if (!canControl()) return;
    askName('Neuer Ordner', (name) => {
      const sections = sectionsState().concat([{ id: newId('sec_'), name, parentId: '', open: true, members: [] }]);
      commitIndex({ kind: 'setSections', sections }).then(() => { const side = $('mapSide'); if (side) side.dataset.sig = ''; fillSide(); });
    });
    return;
  }
  if (act === 'sec-add-sub') {
    if (!canControl()) return;
    const parentId = String(b.dataset.id || '');
    askName('Unterordner', (name) => {
      const sections = sectionsState()
        .map((s) => s.id === parentId ? { ...s, open: true } : s)
        .concat([{ id: newId('sec_'), name, parentId, open: true, members: [] }]);
      commitIndex({ kind: 'setSections', sections }).then(() => { const side = $('mapSide'); if (side) side.dataset.sig = ''; fillSide(); });
    });
    return;
  }
  if (act === 'sec-toggle') {
    const sid = String(b.dataset.id || '');
    if (!canControl()) {
      const cur = sectionsState().find((s) => s.id === sid);
      M.secOpenLocal.set(sid, cur ? cur.open === false : true);
      updateJournalTreeOnly();
      return;
    }
    const sections = sectionsState().map((s) => s.id === sid ? { ...s, open: s.open === false } : s);
    if (M.index) M.index.sections = sections;
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    commitIndex({ kind: 'setSections', sections });
    return;
  }
  if (act === 'sec-order') {
    if (!canControl()) return;
    const list = sectionsState();
    const targetId = String(b.dataset.id || '');
    const dir = toInt(b.dataset.dir, 0);
    const target = list.find((s) => s.id === targetId);
    if (!target || !dir) return;
    const pid = target.parentId || '';
    const siblingIndices = [];
    list.forEach((s, idx) => { if ((s.parentId || '') === pid) siblingIndices.push(idx); });
    const pos = siblingIndices.findIndex((idx) => list[idx].id === targetId);
    const swapPos = pos + dir;
    if (pos < 0 || swapPos < 0 || swapPos >= siblingIndices.length) return;
    const next = list.slice();
    const aIdx = siblingIndices[pos];
    const bIdx = siblingIndices[swapPos];
    const tmp = next[aIdx];
    next[aIdx] = next[bIdx];
    next[bIdx] = tmp;
    commitIndex({ kind: 'setSections', sections: next }).then(() => { const side = $('mapSide'); if (side) side.dataset.sig = ''; fillSide(); });
    return;
  }
  if (act === 'sec-del') {
    if (!canControl()) return;
    const delId = String(b.dataset.id || '');
    if (M.resetArm !== 'sec:' + delId) { M.resetArm = 'sec:' + delId; b.textContent = '✓?'; b.title = 'Nochmal klicken zum Löschen'; return; }
    M.resetArm = '';
    const prev = sectionsState();
    const victim = prev.find((s) => s.id === delId);
    if (!victim) return;
    const fallbackParent = victim.parentId || '';
    const kept = prev.filter((s) => s.id !== delId).map((s) => (s.parentId === delId ? { ...s, parentId: fallbackParent } : { ...s, members: (s.members || []).slice() }));
    if (!kept.length) {
      kept.push({ id: 'sec_std', name: 'Standardordner', parentId: '', open: true, members: (victim.members || []).slice() });
    } else if ((victim.members || []).length) {
      const target = kept.find((s) => s.id === fallbackParent) || kept.find((s) => s.id === 'sec_std') || kept[0];
      const existing = new Set(target.members);
      for (const m of victim.members) if (!existing.has(m)) { target.members.push(m); existing.add(m); }
    }
    commitIndex({ kind: 'setSections', sections: kept }).then(() => { const side = $('mapSide'); if (side) side.dataset.sig = ''; fillSide(); });
    return;
  }
  if (act === 'obj-folder') {
    M.objOpen = !M.objOpen;
    const dlg = $('mapGearDlg');
    if (dlg) dlg.dataset.sig = '';
    fillGear({ force: true });
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    return;
  }
  if (act === 'actor-img') { M.actorImgId = b.dataset.id; $('mapFile')?.click(); return; }
  if (act === 'z-step') {
    const hit = findObj(b.dataset.layer, b.dataset.id);
    if (!hit) return;
    hit.obj.z = toInt(hit.obj.z, 0) + toInt(b.dataset.dir, 1);
    hit.obj.seq = (hit.obj.seq || 0) + 1;
    const bx = boxOf(hit.obj, hit.kind);
    commit({ kind: 'resize', layer: hit.layer, id: hit.obj.id, x: hit.obj.x ?? bx.x, y: hit.obj.y ?? bx.y, w: hit.obj.w || bx.w, h: hit.obj.h || bx.h, z: hit.obj.z, seq: hit.obj.seq });
    fillWorld();
    const dlg = $('mapGearDlg');
    if (dlg) dlg.dataset.sig = '';
    fillGear({ force: true });
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    return;
  }
  if (act === 'ini') {
    if (!M.offline && M.campId) CLOUD.activeCampaignId = M.campId;
    liftFloats();
    toggleDockTool('ini');
    const bd = document.getElementById('iniBackdrop');
    if (bd) bd.classList.add('hidden');
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    syncChrome();
    return;
  }
  if (act === 'layer-set') {
    const from = b.dataset.from;
    const to = b.dataset.layer;
    $('mapMenu').hidden = true;
    M.menuAt = null;
    if (!from || !to || from === to) return;
    const curSel = (M.sel || []).includes(b.dataset.id) ? expandGroupIds(M.sel, from) : expandGroupIds([b.dataset.id], from);
    const ids = curSel.length ? curSel : [b.dataset.id];
    const movedIds = moveLocalBatch(ids, from, to);
    if (!movedIds.length) return;
    hideFloats();
    syncChrome();
    syncMask();
    fillWorld();
    fillSide();
    fillGear();
    commit({ kind: 'setLayer', id: movedIds[0], ids: movedIds, from, to, layer: to }).then((data) => {
      if (data) { syncChrome(); fillWorld(); fillSide(); fillGear(); }
    });
    return;
  }
  if (act === 'group-sel') {
    $('mapMenu').hidden = true;
    M.menuAt = null;
    const layer = M.layer;
    const ids = expandGroupIds([...new Set([M.selectedId, ...(M.sel || [])].filter(Boolean))], layer);
    if (ids.length < 2) return;
    const gid = newId('grp_');
    applyGroupLocal(layer, ids, gid);
    M.sel = ids;
    M.selectedId = ids[0] || '';
    syncMask();
    syncPop();
    fillWorld();
    commit({ kind: 'setGroup', layer, ids, groupId: gid }).then((data) => {
      if (data?.ok) toast(`${ids.length} Objekte gruppiert.`);
    });
    return;
  }
  if (act === 'ungroup-sel') {
    $('mapMenu').hidden = true;
    M.menuAt = null;
    const layer = M.layer;
    const seed = [...new Set([M.selectedId, ...(M.sel || [])].filter(Boolean))];
    const ids = expandGroupIds(seed, layer).filter((id) => Boolean(findObj(layer, id)?.obj?.groupId));
    if (!ids.length) return;
    applyGroupLocal(layer, ids, '');
    const anchor = M.selectedId && findObj(layer, M.selectedId) ? M.selectedId : (ids[0] || '');
    M.sel = anchor ? [anchor] : [];
    M.selectedId = anchor;
    syncMask();
    syncPop();
    fillWorld();
    commit({ kind: 'setGroup', layer, ids, groupId: '' }).then((data) => {
      if (data?.ok) toast('Gruppe aufgelöst.');
    });
    return;
  }
  if (act === 'z-front' || act === 'z-back') {
    const layer = b.dataset.layer || M.layer;
    const hit = findObj(layer, b.dataset.id);
    if (!hit) return;
    const rawIds = (M.sel || []).includes(b.dataset.id) ? expandGroupIds(M.sel, layer) : expandGroupIds([b.dataset.id], layer);
    const targets = [...new Set(rawIds.length ? rawIds : [b.dataset.id])]
      .map((id, idx) => {
        const h = findObj(layer, id);
        return h ? { h, idx, z: toInt(h.obj?.z, 0) } : null;
      })
      .filter(Boolean)
      .sort((a, b) => (a.z - b.z) || (a.idx - b.idx));
    if (!targets.length) return;
    const targetSet = new Set(targets.map((t) => t.h.obj.id));
    const bag = layerDoc(layer);
    const otherZs = ['tokens', 'shapes', 'images', 'texts', 'strokes']
      .flatMap((k) => (bag?.[k] || []).filter((o) => o && !targetSet.has(o.id)).map((o) => toInt(o?.z, 0)));
    const items = [];
    if (act === 'z-front') {
      let baseZ = otherZs.length ? Math.max(0, ...otherZs) : 0;
      targets.forEach(({ h }) => {
        baseZ += 1;
        h.obj.z = baseZ;
        h.obj.seq = (h.obj.seq || 0) + 1;
        const bx = boxOf(h.obj, h.kind);
        items.push({ id: h.obj.id, x: h.obj.x ?? bx.x, y: h.obj.y ?? bx.y, w: h.obj.w || bx.w, h: h.obj.h || bx.h, z: h.obj.z, seq: h.obj.seq });
      });
    } else {
      const minZ = otherZs.length ? Math.min(0, ...otherZs) : 0;
      let baseZ = minZ - targets.length;
      targets.forEach(({ h }) => {
        h.obj.z = baseZ++;
        h.obj.seq = (h.obj.seq || 0) + 1;
        const bx = boxOf(h.obj, h.kind);
        items.push({ id: h.obj.id, x: h.obj.x ?? bx.x, y: h.obj.y ?? bx.y, w: h.obj.w || bx.w, h: h.obj.h || bx.h, z: h.obj.z, seq: h.obj.seq });
      });
    }
    $('mapMenu').hidden = true;
    M.menuAt = null;
    fillWorld();
    fillGear();
    if (items.length === 1) commit({ kind: 'resize', layer, ...items[0] });
    else if (items.length > 1) commit({ kind: 'moveBatch', layer, items });
    return;
  }
  if (act === 'tool') {
    finishTextEdit({ rechrome: false });
    flushStyleDraft();
    flushPolygonIfOpen();
    const picked = b.dataset.tool;
    if (picked === 'fow' && !canControl()) return;
    M.tool = picked === 'shape' ? (M.lastDrawTool === 'paint' ? 'paint' : 'shape') : picked;
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    M.pillPop = '';
    M.clearDrawArm = false;
    M.wallClearArm = false;
    if (['paint', 'shape', 'text', 'measure', 'erase', 'fow'].includes(M.tool)) M.optShut = false;
    if (M.tool !== 'select') {
      M.selectedId = '';
      M.sel = [];
      M.selectedWallId = '';
      M.gear = false;
      hideFloats();
      syncMask();
      syncPop();
    }
    syncWallsDom();
    syncChrome();
    if (M.tool === 'image') $('mapFile')?.click();
    return;
  }
  if (act === 'layer') {
    flushStyleDraft();
    flushPolygonIfOpen();
    const nextLayer = b.dataset.layer;
    if (nextLayer === 'walls' && (!canControl() || fowModeNow() !== 'dynamic')) return;
    M.layer = nextLayer;
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    M.pillPop = '';
    M.clearDrawArm = false;
    M.selectedWallId = '';
    if (!findObj(M.layer, M.selectedId)) { M.selectedId = ''; M.sel = (M.sel || []).filter((id) => findObj(M.layer, id)); hideFloats(); }
    syncWallsDom();
    syncChrome();
    syncMask();
    paint(false);
    return;
  }
  if (act === 'deck-toggle') {
    if (!canControl()) return;
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    M.clearDrawArm = false;
    M.deckOpen = !M.deckOpen;
    if (!M.deckOpen) M.deckArm = '';
    $('mapDeck')?.classList.toggle('open', M.deckOpen);
    mount.querySelectorAll('[data-map="deck-toggle"]').forEach((el) => {
      el.classList.toggle('on', M.deckOpen);
      el.setAttribute('aria-expanded', M.deckOpen ? 'true' : 'false');
    });
    fillDeck();
    syncChrome();
    return;
  }
  if (act === 'deck-players-toggle') {
    if (!canControl()) return;
    M.deckPlayersOpen = !M.deckPlayersOpen;
    if (!M.deckPlayersOpen) M.deckArm = '';
    fillDeck();
    return;
  }
  if (act === 'presence-toggle') {
    M.presenceOpen = !M.presenceOpen;
    fillPresence();
    return;
  }
  if (act === 'deck-arm') {
    if (!canControl()) return;
    M.deckArm = M.deckArm === b.dataset.id ? '' : b.dataset.id;
    fillDeck();
    return;
  }
  if (act === 'deck-select-toggle') {
    if (!canControl() && !M.offline) return;
    if (M.deckBulkBusy) return;
    M.deckSelectMode = !M.deckSelectMode;
    M.deckArm = '';
    if (!M.deckSelectMode) M.deckSelectedIds.clear();
    fillDeck();
    return;
  }
  if (act === 'deck-toggle-sel') {
    if ((!canControl() && !M.offline) || M.deckBulkBusy) return;
    const id = String(b.dataset.id || '');
    if (!id) return;
    if (M.deckSelectedIds.has(id)) M.deckSelectedIds.delete(id);
    else M.deckSelectedIds.add(id);
    fillDeck();
    return;
  }
  if (act === 'deck-select-all') {
    if ((!canControl() && !M.offline) || M.deckBulkBusy) return;
    (M.index?.maps || []).forEach((m) => { if (m?.id) M.deckSelectedIds.add(m.id); });
    fillDeck();
    return;
  }
  if (act === 'deck-select-folder') {
    if ((!canControl() && !M.offline) || M.deckBulkBusy) return;
    const maps = M.index?.maps || [];
    const meta = buildFolderMeta(mapFoldersList(), maps);
    const vis = M.deckFolder === '__all__'
      ? maps
      : maps.filter((m) => ((m?.folderId && meta.byId.has(m.folderId)) ? m.folderId : '') === (M.deckFolder || ''));
    vis.forEach((m) => { if (m?.id) M.deckSelectedIds.add(m.id); });
    fillDeck();
    return;
  }
  if (act === 'deck-select-none') {
    if ((!canControl() && !M.offline) || M.deckBulkBusy) return;
    M.deckSelectedIds.clear();
    fillDeck();
    return;
  }
  if (act === 'deck-export-selected') {
    exportSelectedMaps(M.deckSelectedIds);
    return;
  }
  if (act === 'deck-import-open') {
    openMapImportModal();
    return;
  }
  if (act === 'map-import-close') {
    closeMapImportModal();
    return;
  }
  if (act === 'map-import-pick') {
    const inp = $('mapImport');
    if (inp) { inp.dataset.append = '0'; inp.click(); }
    return;
  }
  if (act === 'map-import-add') {
    const inp = $('mapImport');
    if (inp) { inp.dataset.append = '1'; inp.click(); }
    return;
  }
  if (act === 'map-import-clear') {
    if (M.mapImportBusy) return;
    M.mapImportItems = [];
    M.mapImportFolders = [];
    M.mapImportError = '';
    fillMapImportDlg();
    return;
  }
  if (act === 'map-import-remove') {
    if (M.mapImportBusy) return;
    const rid = String(b.dataset.id || '');
    M.mapImportItems = (M.mapImportItems || []).filter((it) => it && it.localId !== rid);
    if (!M.mapImportItems.length) M.mapImportFolders = [];
    M.mapImportError = '';
    fillMapImportDlg();
    return;
  }
  if (act === 'map-import-run') {
    runMapImport({ openAfter: b.dataset.open === '1' });
    return;
  }
  if (act === 'deck-open') {
    if (!canControl() || M.deckDropped) return;
    const id = b.dataset.id;
    if (M.deckArm === 'all') { assignEveryone(id); return; }
    if (M.deckArm) { assignUser(M.deckArm, id); return; }
    openMap(id);
    return;
  }
  if (act === 'deck-gear') {
    if (!canControl()) return;
    const id = b.dataset.id;
    if (M.deckGear === id && id === M.mapId) { M.deckGear = ''; fillGear(); fillDeck(); return; }
    M.deckGear = id;
    M.objOpen = false;
    if (id !== M.mapId) { openMap(id); return; }
    fillGear();
    fillDeck();
    return;
  }
  if (act === 'gear-close') { M.deckGear = ''; fillGear(); fillDeck(); return; }
  if (act === 'deck-create') {
    if (!canControl()) return;
    const folderId = (M.deckFolder && M.deckFolder !== '__all__') ? M.deckFolder : '';
    askName('Neue Karte', (name, openAfter = true) => {
      const id = newId('map_');
      commitIndex({ kind: 'createMap', id, name, folderId }).then((data) => {
        if (!data) return;
        M.deckOpen = true;
        if (openAfter || !M.mapId) {
          M.mapId = id;
          M.fitted = false;
          reload({ fitCam: true, force: true });
        } else {
          fillDeck();
          toast(`✅ Karte „${name}“ erstellt.`);
        }
      });
    }, { dualOpen: true });
    return;
  }
  if (act === 'dup-map') { duplicateMap(M.mapId); return; }
  if (act === 'mfld-select') {
    if (!canControl()) return;
    M.deckFolder = b.dataset.id ?? '';
    M.mfldDelArm = '';
    const deck = $('mapDeck');
    if (deck) deck.dataset.sig = '';
    fillDeck();
    return;
  }
  if (act === 'mfld-toggle') {
    if (!canControl()) return;
    const fid = b.dataset.id;
    const folders = mapFoldersList().map((f) => f.id === fid ? { ...f, open: f.open === false } : { ...f });
    commitMapLayout({ mapFolders: folders });
    return;
  }
  if (act === 'mfld-add') {
    if (!canControl()) return;
    const parentId = (M.deckFolder && M.deckFolder !== '__all__') ? M.deckFolder : '';
    askName('Neuer Ordner', (name) => {
      const fid = newId('mfld_');
      const folders = mapFoldersList().map((f) => f.id === parentId ? { ...f, open: true } : { ...f });
      folders.push({ id: fid, name, parentId, open: true });
      M.deckFolder = fid;
      commitMapLayout({ mapFolders: folders }).then((res) => { if (res?.ok) toast(`Ordner „${name}“ erstellt.`); });
    });
    return;
  }
  if (act === 'mfld-edit') {
    if (!canControl()) return;
    M.mfldEdit = b.dataset.id;
    M.mfldDelArm = '';
    const deck = $('mapDeck');
    if (deck) deck.dataset.sig = '';
    fillDeck();
    requestAnimationFrame(() => {
      const inp = mount.querySelector('[data-map="mfld-name"]');
      if (inp) { inp.focus(); inp.select(); }
    });
    return;
  }
  if (act === 'mfld-save') {
    const inp = [...mount.querySelectorAll('[data-map="mfld-name"]')].find((el) => el.dataset.id === b.dataset.id);
    saveMapFolderName(b.dataset.id, inp?.value || '');
    return;
  }
  if (act === 'mfld-del') {
    if (!canControl()) return;
    const fid = b.dataset.id;
    if (M.mfldDelArm !== fid) {
      M.mfldDelArm = fid;
      const deck = $('mapDeck');
      if (deck) deck.dataset.sig = '';
      fillDeck();
      return;
    }
    deleteMapFolder(fid);
    return;
  }
  if (act === 'thumb-pick') { if (!canControl()) return; M.thumbFor = M.mapId; M.charImgId = ''; M.actorImgId = ''; $('mapFile')?.click(); return; }
  if (act === 'thumb-clear') { if (!canControl()) return; commitIndex({ kind: 'setMapThumb', mapId: M.mapId, imgId: '' }).then(() => { const dlg = $('mapGearDlg'); if (dlg) dlg.dataset.sig = ''; fillDeck(); fillGear(); }); return; }
  if (act === 'sec-edit') {
    if (!canControl()) return;
    M.secEdit = b.dataset.id;
    $('mapSide').dataset.sig = '';
    fillSide();
    requestAnimationFrame(() => mount.querySelector('[data-map="sec-name"]')?.focus());
    return;
  }
  if (act === 'sec-save') {
    const input = [...mount.querySelectorAll('[data-map="sec-name"]')].find((el) => el.dataset.id === b.dataset.id);
    saveSectionName(b.dataset.id, input?.value || '');
    return;
  }
  if (act === 'color') {
    const col = b.dataset.color;
    M.pillPop = '';
    const editIds = optEditIds(b);
    if (editIds) {
      rememberColor(col);
      applyStyleToSelected(['shape', 'text', 'stroke'], (h) => { h.obj.color = col; }, { explicitIds: editIds });
      return;
    }
    if (M.tool === 'measure') {
      if (hexOk(col)) {
        M.measureColor = String(col).toLowerCase();
        const own = M.rulers.get(LIVE_TAB_ID);
        if (own) {
          own.color = M.measureColor;
          renderAllRulers();
          emitOwnRulerLive(own, { immediate: true });
        }
      }
      syncChrome();
      return;
    }
    rememberColor(col);
    syncChrome();
    return;
  }
  if (act === 'fill-color') {
    const col = b.dataset.color;
    if (!hexOk(col)) return;
    M.fill = col;
    M.pillPop = '';
    const editIds = optEditIds(b);
    if (editIds) {
      applyStyleToSelected(['shape'], (h) => { h.obj.fill = col; }, { explicitIds: editIds });
      return;
    }
    syncChrome();
    return;
  }
  if (act === 'color-del') {
    const next = customColors().filter((c) => c !== b.dataset.color);
    safeStorageSet('mapCustomColors', JSON.stringify(next));
    syncChrome();
    return;
  }
  if (act === 'color-pick' || act === 'color-hex' || act === 'fill' || act === 'fill-hex' || act === 'text-bg-pick' || act === 'text-bg-hex') return;
  if (act === 'width') {
    const w = clamp(toInt(b.dataset.width, 4), 1, 48);
    M.pillPop = '';
    const editIds = optEditIds(b);
    if (editIds) {
      applyStyleToSelected(['shape', 'stroke'], (h) => { h.obj.width = w; }, { explicitIds: editIds });
      return;
    }
    M.width = w;
    syncChrome();
    return;
  }
  if (act === 'fit') { M.railMenuOpen = false; M.drawFlyoutOpen = false; M.clearDrawArm = false; fit(); syncChrome(); return; }
  if (act === 'side') { M.sideOpen = !M.sideOpen; $('mapSide')?.classList.toggle('open', M.sideOpen); return; }
  if (act === 'grid') { M.railMenuOpen = false; M.drawFlyoutOpen = false; M.clearDrawArm = false; saveSettings({ gridOn: !M.scene?.settings?.gridOn }); return; }
  if (act === 'create') { createMap(); return; }
  if (act === 'activate') { activate(); return; }
  if (act === 'del-map') { deleteMap(); return; }
  if (act === 'export-map') { M.railMenuOpen = false; M.drawFlyoutOpen = false; M.clearDrawArm = false; syncChrome(); exportMap(); return; }
  if (act === 'import-map') { M.railMenuOpen = false; M.drawFlyoutOpen = false; M.clearDrawArm = false; syncChrome(); openMapImportModal(); return; }
  if (act === 'bar-place' || act === 'name-place') {
    const hit = selected();
    if (!hit || hit.kind !== 'token') return;
    if (act === 'bar-place') hit.obj.barPlace = b.dataset.place;
    else hit.obj.namePlace = b.dataset.place;
    M.gearDirty = true;
    fillWorld();
    commit({ kind: 'putToken', layer: hit.layer, token: hit.obj });
    return;
  }
  if (act === 'opt-toggle') { M.optShut = !M.optShut; syncChrome(); return; }
  if (act === 'assign-all') { assignAll(); return; }
  if (act === 'tok-opts') {
    const kind = b.dataset.tokKind === 'actor' ? 'actor' : 'char';
    const id = String(b.dataset.id || '');
    if (!id) return;
    if (M.tokOpt && M.tokOpt.kind === kind && M.tokOpt.id === id) {
      M.tokOpt = null;
      M.actorDelArm = '';
    } else {
      M.tokOpt = { kind, id };
      M.tokOptScroll = 0;
      M.actorDelArm = '';
    }
    fillTokOptDlg({ force: true });
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    return;
  }
  if (act === 'tok-opts-close') {
    M.tokOpt = null;
    M.actorDelArm = '';
    fillTokOptDlg();
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    return;
  }
  if (act === 'actor-del') {
    if (!canControl()) return;
    const id = String(b.dataset.id || '');
    if (!id) return;
    if (M.actorDelArm !== id) {
      M.actorDelArm = id;
      b.textContent = 'Wirklich löschen?';
      return;
    }
    M.actorDelArm = '';
    M.tokOpt = null;
    fillTokOptDlg();
    commitIndex({ kind: 'delActor', id }).then(() => {
      const side = $('mapSide');
      if (side) side.dataset.sig = '';
      fillSide();
      toast('NPC-Token gelöscht.');
    });
    return;
  }
  if (act === 'char-sheet-img') { commitIndex({ kind: 'setCharImage', charId: b.dataset.id, imgId: '' }).then(() => { $('mapSide').dataset.sig = ''; fillSide(); fillWorld(); fillTokOptDlg({ force: true }); }); return; }
  if (act === 'char-own-img') { M.charImgId = b.dataset.id; M.actorImgId = ''; $('mapFile')?.click(); return; }
  if (act === 'side-tab') { M.sideTab = b.dataset.tab || 'chars'; $('mapSide').dataset.sig = ''; fillSide(); return; }
  if (act === 'select-obj') {
    flushStyleDraft();
    M.layer = b.dataset.layer || M.layer;
    M.tool = 'select';
    M.sel = expandGroupIds([b.dataset.id], M.layer);
    M.selectedId = b.dataset.id;
    if (selectedStyleHit()) { M.optShut = false; M.railOpen = true; }
    syncChrome();
    fillSide();
    fillGear();
    fillWorld();
    syncMask();
    syncPop();
    return;
  }
  if (act === 'del') {
    flushStyleDraft();
    const layer = b.dataset.layer || M.layer;
    const fromMenu = Boolean(b.closest('#mapMenu'));
    if (fromMenu) {
      $('mapMenu').hidden = true;
      M.menuAt = null;
      const ids = (M.sel || []).includes(b.dataset.id) ? expandGroupIds(M.sel, layer) : expandGroupIds([b.dataset.id], layer);
      if (ids.length > 1) { deleteMany(ids.map((id) => ({ id, layer }))); return; }
    }
    deleteObj(b.dataset.id, layer);
    return;
  }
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
    if (id === M.mapId && loadedMapId === id && M.scene) { M.folderOpen = !M.folderOpen; fillSide(); return; }
    flushStyleDraft();
    flushPolygonIfOpen();
    M.mapId = id;
    M.folderOpen = true;
    M.fitted = false;
    M.selectedId = '';
    M.sel = [];
    reload({ fitCam: true, force: true });
    return;
  }
  if (act === 'toggle-chars') { M.charsOpen = !M.charsOpen; fillSide(); return; }
  if (act === 'gallery-add') { M.galUploadOnly = true; M.thumbFor = ''; M.charImgId = ''; M.actorImgId = ''; $('mapFile')?.click(); return; }
  if (act === 'gal-opts') { openGalleryModal(b.dataset.id); return; }
  if (act === 'gal-close') {
    M.galDlg = null;
    fillGalDlg();
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    return;
  }
  if (act === 'gal-fit-toggle') {
    if (!M.galDlg) return;
    M.galDlg.fitMode = !M.galDlg.fitMode;
    fillGalDlg({ force: true });
    return;
  }
  if (act === 'gal-rename') {
    const inp = $('mapGalRename');
    renameGalleryImage(b.dataset.id || inp?.dataset?.id || M.galDlg?.id || '', inp?.value || '');
    return;
  }
  if (act === 'gal-download') { downloadGalleryImage(b.dataset.id || M.galDlg?.id || ''); return; }
  if (act === 'gal-del') { deleteGalleryImage(b.dataset.id || M.galDlg?.id || ''); return; }
  if (act === 'gfld-select') {
    if (!canControl()) return;
    M.galFolder = b.dataset.id ?? '__all__';
    M.gfldDelArm = '';
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    return;
  }
  if (act === 'gfld-toggle') {
    if (!canControl()) return;
    const fid = b.dataset.id;
    const folders = galleryFoldersList().map((f) => f.id === fid ? { ...f, open: f.open === false } : { ...f });
    commitGalleryLayout({ galleryFolders: folders });
    return;
  }
  if (act === 'gfld-add') {
    if (!canControl()) return;
    const parentId = (M.galFolder && M.galFolder !== '__all__') ? M.galFolder : '';
    createGalleryFolder(parentId);
    return;
  }
  if (act === 'gfld-add-sub') {
    if (!canControl()) return;
    createGalleryFolder(b.dataset.id || '');
    return;
  }
  if (act === 'gfld-edit') {
    if (!canControl()) return;
    M.gfldEdit = b.dataset.id;
    M.gfldDelArm = '';
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    requestAnimationFrame(() => {
      const inp = mount.querySelector('[data-map="gfld-name"]');
      if (inp) { inp.focus(); inp.select(); }
    });
    return;
  }
  if (act === 'gfld-save') {
    const inp = [...mount.querySelectorAll('[data-map="gfld-name"]')].find((el) => el.dataset.id === b.dataset.id);
    saveGalleryFolderName(b.dataset.id, inp?.value || '');
    return;
  }
  if (act === 'gfld-del') {
    if (!canControl()) return;
    const fid = b.dataset.id;
    if (M.gfldDelArm !== fid) {
      M.gfldDelArm = fid;
      const side = $('mapSide');
      if (side) side.dataset.sig = '';
      fillSide();
      return;
    }
    deleteGalleryFolder(fid);
    return;
  }
  if (act === 'drop-cancel') { $('mapDrop')?.remove(); M.dropFile = null; return; }
  if (act === 'drop-keep' || act === 'drop-grid') {
    M.dropStretch = act === 'drop-grid';
    const file = M.dropFile;
    $('mapDrop')?.remove();
    if (file) onFile(file);
    return;
  }
  if (act === 'gallery-place') return;
}
function onChange(e) {
   if (handleWatchSideInput(e.target)) return;
   if (e.target.id === 'mapAccent') { commitStdColor(e.target.value, { close: false }); return; }
   if (e.target.dataset.map === 'dice-feed') { writeMapUi('dice', e.target.checked ? '1' : '0'); $('mapSide').dataset.sig = ''; fillSide(); return; }
   if (e.target.dataset.map === 'rtc-toggle') {
     const on = Boolean(e.target.checked);
     writeMapUi('rtc', on ? '1' : '0');
     setMapRtcEnabled(on);
     const rtcPeers = Number(getRtcStats()?.openPeers || 0);
     const noteEl = $('mapRtcStatusNote');
     if (noteEl) {
       noteEl.innerHTML = on
         ? `Status: Aktiv (${rtcPeers} direkte ${rtcPeers === 1 ? 'Verbindung' : 'Verbindungen'}). WebRTC beschleunigt Token-Bewegungen &amp; Zeichnen direkt zwischen Spielern. Technisch bedingt werden dabei IP-Adressen über STUN-Server (<code>stun.l.google.com</code>) ausgetauscht.`
         : 'Status: Deaktiviert. Es werden keine STUN-/WebRTC-Verbindungen aufgebaut – alle Karten-Updates laufen rein über Server-Polling.';
     }
     toast(on ? 'Peer-to-Peer-Direktverbindung (WebRTC) aktiviert.' : 'WebRTC deaktiviert – Karte läuft über Server-Polling.');
     if ($('mapSide')) $('mapSide').dataset.sig = '';
     return;
   }
   if (e.target.id === 'mapChatWho') { M.speaker = e.target.value; writeMapUi('speaker', M.speaker); $('mapSide').dataset.sig = ''; fillSide(); return; }
   if (e.target.id === 'mapCamp') {
    location.href = '?karte=1&camp=' + encodeURIComponent(e.target.value);
    return;
  }
  if (e.target.id === 'mapPick') {
    flushStyleDraft();
    flushPolygonIfOpen();
    M.mapId = e.target.value;
    M.fitted = false;
    M.selectedId = '';
    M.sel = [];
    reload({ fitCam: true, force: true });
    return;
  }
  if (e.target.id === 'mapName') renameMap(e.target.value);
  if (['mapMeters', 'mapCols', 'mapRows', 'mapBgColor', 'mapOuterBgColor', 'mapGridColor', 'mapText', 'mapTextSize'].includes(e.target.id) || ['mapTextBold', 'mapTextItalic', 'mapTextUnder'].includes(e.target.id)) {
    if (e.target.id.startsWith('mapText')) saveText();
    else saveSettings();
  }
  if (e.target.dataset.map === 'access') {
    const id = e.target.dataset.id;
    const cur = accessOf(id) || {};
    const next = { show: Boolean(cur.show), link: Boolean(cur.link), [e.target.dataset.flag]: e.target.checked };
    commitIndex({ kind: 'setCharAccess', charId: id, show: next.show, link: next.link }).then(() => fillSide());
  }
  if (e.target.dataset.map === 'player-view-toggle') {
    setPlayerView(e.target.checked, M.playerViewTarget);
    return;
  }
  if (e.target.dataset.map === 'player-view-target') {
    const val = String(e.target.value || '__all__').trim();
    M.playerViewTarget = (!val || val === '__all__' || val === 'all' || val === '1') ? '__all__' : low(val);
    if (M.playerView) setPlayerView(true, M.playerViewTarget);
    return;
  }
  if (e.target.dataset.map === 'player-map') {
    const mapId = e.target.value;
    if (!mapId) return;
    commitIndex({ kind: 'setPlayerMap', user: e.target.dataset.user, mapId }).then(() => {
      const msg = { type: 'map_assign', campaignId: M.campId, user: e.target.dataset.user, mapId, senderTabId: LIVE_TAB_ID };
      sendLiveBroadcast(msg);
      postLocalMapBc(msg);
      syncInactive();
      fillDeck();
      fillSide();
    });
  }
  if (e.target.dataset.map === 'tok-unlinked') {
    if (!canControl()) return;
    const hit = findObj(e.target.dataset.layer || M.layer, e.target.dataset.id);
    if (!hit || hit.kind !== 'token' || !hit.obj.charId) return;
    const nextUnlinked = Boolean(e.target.checked);
    hit.obj.unlinked = nextUnlinked;
    if (nextUnlinked) {
      const snap = snapshotCharResources(hit.obj.charId);
      hit.obj.values = { ...snap.values, ...(hit.obj.values || {}) };
      hit.obj.maxValues = { ...snap.maxValues, ...(hit.obj.maxValues || {}) };
    } else {
      delete hit.obj.unlinked;
    }
    hit.obj.seq = (hit.obj.seq || 0) + 1;
    M.gearDirty = true;
    fillWorld();
    syncPop();
    commit({ kind: 'putToken', layer: hit.layer, token: hit.obj });
    return;
  }
  if (e.target.dataset.map === 'tok-default-unlinked') {
    if (!canControl()) return;
    const charId = String(e.target.dataset.id || '');
    if (!charId) return;
    const prev = M.index?.tokenDefaults?.[charId] || {};
    const nextUnlinked = Boolean(e.target.checked);
    commitIndex({
      kind: 'setTokenDefault',
      id: charId,
      w: prev.w || 64,
      h: prev.h || 64,
      bars: Array.isArray(prev.bars) ? prev.bars : ['lp', 'mlp'],
      barPlace: prev.barPlace || 'below',
      namePlace: prev.namePlace || 'below',
      unlinked: nextUnlinked,
      ...(prev.vision ? { vision: normalizeVision(prev.vision) } : {})
    }).then((res) => {
      if (res?.ok) {
        fillTokOptDlg({ force: true });
        toast(nextUnlinked ? 'Neue Kopien starten unverknüpft (eigenständige Werte).' : 'Neue Kopien starten wieder mit Charakterbogen verknüpft.');
      }
    });
    return;
  }
  if (e.target.dataset.map === 'fow-mode-sel') {
    if (!canControl()) return;
    const mode = e.target.value === 'static' ? 'static' : (e.target.value === 'dynamic' ? 'dynamic' : 'off');
    saveSettings({ fowMode: mode });
    return;
  }
  if (e.target.dataset.map === 'fow-gm-alpha-num') {
    if (!canControl()) return;
    const pct = clamp(Math.round(Number(e.target.value) || 55), 10, 100);
    e.target.value = String(pct);
    M.fowGmAlpha = pct / 100;
    writeMapUi('fowGmAlpha', M.fowGmAlpha);
    mount?.querySelectorAll('input[data-map="fow-gm-alpha"]').forEach((inp) => { inp.value = String(pct); });
    renderFowAndVisibility({ stampExplored: false });
    return;
  }
  if (e.target.dataset.map === 'fow-dim' || e.target.dataset.map === 'fow-dim-num') {
    if (!canControl()) return;
    const pct = clamp(Math.round(Number(e.target.value) || 62), 10, 95);
    e.target.value = String(pct);
    mount?.querySelectorAll('input[data-map="fow-dim"]').forEach((inp) => { inp.value = String(pct); });
    const l1 = $('mapFowDimVal');
    if (l1) { if (l1.tagName === 'INPUT') l1.value = String(pct); else l1.textContent = `${pct}%`; }
    const l2 = $('mapFowDimSetVal');
    if (l2) l2.textContent = `${pct}%`;
    saveSettings({ fowDimOpacity: Math.round(pct) / 100 });
    return;
  }
  if (e.target.dataset.map === 'text-font') {
    const ff = ['sans', 'arial', 'serif', 'mono', 'cursive'].includes(e.target.value) ? e.target.value : 'sans';
    const editIds = optEditIds(e.target);
    if (editIds) {
      applyStyleToSelected(['text'], (h) => { if (ff === 'sans') delete h.obj.fontFamily; else h.obj.fontFamily = ff; }, { explicitIds: editIds });
    } else {
      M.fontFamily = ff;
      syncChrome();
    }
    return;
  }
  if (e.target.dataset.map === 'text-bg-pick' || e.target.dataset.map === 'text-bg-hex') {
    const value = String(e.target.value || '').trim();
    if (!hexOk(value)) return;
    const next = customColors();
    if (!COLORS.includes(value) && !next.includes(value)) next.push(value);
    safeStorageSet('mapCustomColors', JSON.stringify(next));
    const editIds = optEditIds(e.target);
    if (editIds) {
      applyStyleToSelected(['text'], (h) => { h.obj.bgColor = value; }, { explicitIds: editIds });
    } else {
      M.textBg = value;
      syncChrome();
    }
    return;
  }
  if (e.target.dataset.map === 'measure-token-move') {
    M.measureTokenMove = Boolean(e.target.checked);
    writeMapUi('measureTokenMove', M.measureTokenMove ? '1' : '0');
    return;
  }
  if (e.target.dataset.map === 'measure-broadcast') {
    M.measureBroadcast = Boolean(e.target.checked);
    writeMapUi('measureBroadcast', M.measureBroadcast ? '1' : '0');
    if (!M.measureBroadcast && !M.offline && M.campId && M.mapId) {
      const clr = { kind: 'measure', ownerKey: LIVE_TAB_ID, clear: true };
      liveRtcPacket(clr, { reliable: true });
      broadcast(clr, { ephemeral: true, skipRtc: true });
      post({ action: 'ephemeral', op: 'measure', mapId: M.mapId, ownerKey: LIVE_TAB_ID, clear: true }).catch(() => {});
    }
    return;
  }
  if (e.target.dataset.map === 'vis-on') {
    if (!canControl()) return;
    updateTokenVision(e.target.dataset.id || '', e.target.dataset.layer || M.layer, { on: Boolean(e.target.checked) }, { commitNow: true, syncPopover: true });
    return;
  }
  if (e.target.dataset.map === 'vis-radius') {
    if (!canControl()) return;
    const raw = Number(String(e.target.value || '').replace(',', '.'));
    const rad = Number.isFinite(raw) ? clamp(Math.round(raw * 100) / 100, 0.5, 500) : 10;
    e.target.value = String(rad).replace('.', ',');
    updateTokenVision(e.target.dataset.id || '', e.target.dataset.layer || M.layer, { radius: rad }, { commitNow: true, syncPopover: false });
    return;
  }
  if (e.target.dataset.map === 'vis-angle') {
    if (!canControl()) return;
    const deg = clamp(toInt(e.target.value, 360), 10, 360);
    e.target.value = String(deg);
    updateTokenVision(e.target.dataset.id || '', e.target.dataset.layer || M.layer, { angle: deg }, { commitNow: true, syncPopover: true });
    return;
  }
  if (e.target.dataset.map === 'bar') toggleBar(e.target.dataset.id, e.target.dataset.bar, e.target.checked);
  if (e.target.dataset.map === 'aura-on') {
    const tokId = e.target.dataset.id || '';
    const layer = e.target.dataset.layer || M.layer;
    const hit = findObj(layer, tokId);
    const checked = Boolean(e.target.checked);
    const curRad = hit ? parseAuraRadius(hit.obj?.auraRadius) : 0;
    const nextRad = checked && !(curRad > 0) ? 3 : curRad;
    updateTokenAura(tokId, layer, { auraOn: checked, auraRadius: nextRad }, { commitNow: true, syncPopover: true });
  }
  if (e.target.dataset.map === 'aura-radius') {
    const tokId = e.target.dataset.id || '';
    const layer = e.target.dataset.layer || M.layer;
    const rad = parseAuraRadius(e.target.value);
    e.target.value = rad > 0 ? String(rad).replace('.', ',') : '';
    updateTokenAura(tokId, layer, { auraRadius: rad }, { commitNow: true, syncPopover: false });
  }
  if (e.target.dataset.map === 'aura-color') {
    const tokId = e.target.dataset.id || '';
    const layer = e.target.dataset.layer || M.layer;
    const color = hexOk(e.target.value) ? e.target.value : '#38bdf8';
    updateTokenAura(tokId, layer, { auraColor: color }, { commitNow: true, syncPopover: true });
  }
  if (e.target.dataset.map === 'fill' || e.target.dataset.map === 'fill-hex') {
    const value = String(e.target.value || '').trim();
    if (!hexOk(value)) return;
    const next = customColors();
    if (!COLORS.includes(value) && !next.includes(value)) next.push(value);
    safeStorageSet('mapCustomColors', JSON.stringify(next));
    const editIds = optEditIds(e.target);
    if (editIds) {
      applyStyleToSelected(['shape'], (h) => { h.obj.fill = value; }, { explicitIds: editIds });
    } else {
      M.fill = value;
      syncChrome();
    }
  }
  if (e.target.dataset.map === 'fill-clear') {
    const editIds = optEditIds(e.target);
    if (editIds) {
      const hit = selectedStyleHits(['shape'], editIds)[0] || null;
      const fallbackFill = hexOk(M.fill) ? M.fill : (hit && hexOk(hit.obj?.fill) ? hit.obj.fill : '#38bdf8');
      const nextFill = e.target.checked ? '' : fallbackFill;
      applyStyleToSelected(['shape'], (h) => { h.obj.fill = nextFill; }, { explicitIds: editIds });
    } else {
      const fallbackFill = hexOk(M.fill) ? M.fill : '#38bdf8';
      M.fill = e.target.checked ? '' : fallbackFill;
      syncChrome();
    }
  }
  if (e.target.dataset.map === 'stroke-clear') {
    const editIds = optEditIds(e.target);
    const fallbackStroke = hexOk(M.lastObjColor) ? M.lastObjColor : '#000000';
    const nextColor = e.target.checked ? 'transparent' : fallbackStroke;
    if (editIds) {
      applyStyleToSelected(['shape'], (h) => { h.obj.color = nextColor; }, { explicitIds: editIds });
    } else {
      M.color = nextColor;
      syncChrome();
    }
  }
  if (e.target.dataset.map === 'opacity') {
    const op = clamp(Math.round(toInt(e.target.value, 100)) / 100, 0.05, 1);
    const lbl = $('mapOpacityVal');
    if (lbl) lbl.textContent = `${Math.round(op * 100)}%`;
    const editIds = optEditIds(e.target);
    if (editIds) {
      applyStyleToSelected(['shape', 'text', 'stroke'], (h) => { h.obj.opacity = op; }, { commitNow: true, rechrome: false, explicitIds: editIds });
    } else {
      M.opacity = op;
    }
  }
  if (e.target.id === 'mapFont') {
    const sz = clamp(toInt(e.target.value, 18), 10, 96);
    const editIds = optEditIds(e.target);
    if (editIds) {
      applyStyleToSelected(['text'], (h) => { h.obj.size = sz; }, { commitNow: true, rechrome: false, explicitIds: editIds });
    } else {
      M.font = sz;
      syncChrome();
    }
  }
  if (e.target.dataset.map === 'font-flag') {
    const flag = e.target.dataset.flag;
    if (['bold', 'italic', 'underline'].includes(flag)) {
      const val = Boolean(e.target.checked);
      const editIds = optEditIds(e.target);
      if (editIds) {
        applyStyleToSelected(['text'], (h) => { h.obj[flag] = val; }, { explicitIds: editIds });
      } else {
        M[flag] = val;
        syncChrome();
      }
    }
  }
  if (e.target.dataset.map === 'res-color') commitIndex({ kind: 'setResColors', [e.target.dataset.key]: e.target.value }).then(() => fillWorld());
  if (e.target.dataset.map === 'actor-name') {
    const id = e.target.dataset.id;
    const val = String(e.target.value || '').trim().slice(0, 40) || 'Token';
    const a = (M.index?.actors || []).find((x) => x && x.id === id);
    if (a) a.name = val;
    const titleEl = $('mapTokOptTitle');
    if (titleEl && M.tokOpt?.kind === 'actor' && M.tokOpt?.id === id) titleEl.textContent = val;
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    commitIndex({ kind: 'putActor', id, name: val }).then(() => {
      const s2 = $('mapSide');
      if (s2) s2.dataset.sig = '';
      fillSide();
    });
  }
  if (e.target.dataset.map === 'actor-show') commitIndex({ kind: 'putActor', id: e.target.dataset.id, show: e.target.checked });
  if (e.target.dataset.map === 'color-pick' || e.target.dataset.map === 'color-hex' || e.target.id === 'mapAngle') {
    if (e.target.id === 'mapAngle') { M.measureAngle = Math.max(1, Math.min(179, toInt(e.target.value, 45))); syncChrome(); return; }
    const value = String(e.target.value || '').trim();
    if (!hexOk(value)) return;
    const next = customColors();
    if (!COLORS.includes(value) && !next.includes(value)) next.push(value);
    safeStorageSet('mapCustomColors', JSON.stringify(next));
    const editIds = optEditIds(e.target);
    if (editIds) {
      rememberColor(value);
      applyStyleToSelected(['shape', 'text', 'stroke'], (h) => { h.obj.color = value; }, { explicitIds: editIds });
    } else if (M.tool === 'measure') {
      M.measureColor = value.toLowerCase();
      const own = M.rulers.get(LIVE_TAB_ID);
      if (own) {
        own.color = M.measureColor;
        renderAllRulers();
        emitOwnRulerLive(own, { immediate: true });
      }
      syncChrome();
    } else {
      rememberColor(value);
      syncChrome();
    }
  }
  if (e.target.dataset.map === 'ho-vis-mode') {
    if (!canControl() || !M.handoutModal?.draft) return;
    syncHandoutDraftFromDom();
    M.handoutModal.draft.visMode = e.target.value;
    fillHandoutDlg({ force: true });
    return;
  }
  if (e.target.dataset.map === 'sec-move') {
    moveTokenToSection(e.target.dataset.key, e.target.value);
  }
  if (['tok-vis-mode', 'tok-vis-user', 'tok-ctrl-mode', 'tok-ctrl-user'].includes(e.target.dataset.map)) {
    const kind = e.target.dataset.tokKind === 'actor' ? 'actor' : 'char';
    const id = String(e.target.dataset.id || '');
    if (!id || !canControl()) return;
    const cur = getTokenPerm(kind, id);
    const next = { ...cur, visUsers: [...cur.visUsers], ctrlUsers: [...cur.ctrlUsers] };
    const modeChanged = e.target.dataset.map === 'tok-vis-mode' || e.target.dataset.map === 'tok-ctrl-mode';
    if (e.target.dataset.map === 'tok-vis-mode') {
      next.visMode = ['none', 'all', 'users'].includes(e.target.value) ? e.target.value : 'none';
      if (next.visMode !== 'users') next.visUsers = [];
    } else if (e.target.dataset.map === 'tok-vis-user') {
      const u = low(e.target.dataset.user);
      if (u) {
        next.visMode = 'users';
        if (e.target.checked) { if (!next.visUsers.includes(u)) next.visUsers.push(u); }
        else next.visUsers = next.visUsers.filter((x) => x !== u);
      }
    } else if (e.target.dataset.map === 'tok-ctrl-mode') {
      next.ctrlMode = ['default', 'none', 'all', 'users'].includes(e.target.value) ? e.target.value : 'default';
      if (next.ctrlMode !== 'users') next.ctrlUsers = [];
    } else if (e.target.dataset.map === 'tok-ctrl-user') {
      const u = low(e.target.dataset.user);
      if (u) {
        next.ctrlMode = 'users';
        if (e.target.checked) { if (!next.ctrlUsers.includes(u)) next.ctrlUsers.push(u); }
        else next.ctrlUsers = next.ctrlUsers.filter((x) => x !== u);
      }
    }
    if (modeChanged) patchTokOptPermBox(kind, id, next);
    updateTokenPerm(kind, id, next);
  }
  if (e.target.dataset.map === 'map-folder-pick') {
    moveMapToFolder(M.mapId, e.target.value);
  }
  if (e.target.dataset.map === 'gal-sort') {
    const val = ['date-desc', 'date-asc', 'name-asc', 'name-desc'].includes(e.target.value) ? e.target.value : 'date-desc';
    M.galSort = val;
    mapPref('galSort', val);
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
  }
  if (e.target.dataset.map === 'gal-folder-pick') {
    moveGalleryToFolder(e.target.dataset.id || M.galDlg?.id || '', e.target.value);
  }
}
function moveTokenToSection(key, targetSecId) {
  if (!key || !targetSecId || !canControl()) return;
  const base = sectionsState();
  if (!base.some((s) => s.id === targetSecId)) return;
  const sections = base.map((s) => ({
    ...s,
    members: (s.members || []).filter((m) => m !== key).concat(s.id === targetSecId ? [key] : [])
  }));
  if (M.index) M.index.sections = sections;
  const side = $('mapSide');
  if (side) side.dataset.sig = '';
  fillSide();
  commitIndex({ kind: 'setSections', sections }).then(() => {
    const s2 = $('mapSide');
    if (s2) s2.dataset.sig = '';
    fillSide();
  });
}
function nestSectionFolder(dragId, targetSecId) {
  if (!dragId || !canControl() || dragId === targetSecId) return;
  const base = sectionsState();
  const byId = new Map(base.map((s) => [s.id, s]));
  if (!byId.has(dragId)) return;
  const nextParent = (targetSecId && byId.has(targetSecId)) ? targetSecId : '';
  let cur = nextParent;
  while (cur) {
    if (cur === dragId) return;
    cur = byId.get(cur)?.parentId || '';
  }
  const sections = base.map((s) => {
    if (s.id === dragId) return { ...s, parentId: nextParent };
    if (s.id === nextParent) return { ...s, open: true };
    return s;
  });
  if (M.index) M.index.sections = sections;
  const side = $('mapSide');
  if (side) side.dataset.sig = '';
  fillSide();
  commitIndex({ kind: 'setSections', sections }).then(() => {
    const s2 = $('mapSide');
    if (s2) s2.dataset.sig = '';
    fillSide();
  });
}
function updateTokenPerm(kind, id, perm) {
  if (!id || !canControl()) return;
  const show = perm.visMode !== 'none';
  if (kind === 'actor') {
    const a = (M.index?.actors || []).find((x) => x && x.id === id);
    if (a) {
      a.show = show;
      a.visMode = perm.visMode;
      a.visUsers = perm.visUsers;
      a.ctrlMode = perm.ctrlMode;
      a.ctrlUsers = perm.ctrlUsers;
    }
    const side = $('mapSide');
    if (side) side.dataset.sig = '';
    fillSide();
    commitIndex({
      kind: 'putActor',
      id,
      show,
      visMode: perm.visMode,
      visUsers: perm.visUsers,
      ctrlMode: perm.ctrlMode,
      ctrlUsers: perm.ctrlUsers
    }).then(() => {
      const s2 = $('mapSide');
      if (s2) s2.dataset.sig = '';
      fillSide();
    });
    return;
  }
  const cur = accessOf(id) || {};
  if (M.index) {
    if (!M.index.charAccess || typeof M.index.charAccess !== 'object') M.index.charAccess = {};
    M.index.charAccess[id] = {
      ...cur,
      show,
      link: Boolean(cur.link),
      visMode: perm.visMode,
      visUsers: perm.visUsers,
      ctrlMode: perm.ctrlMode,
      ctrlUsers: perm.ctrlUsers
    };
  }
  const side = $('mapSide');
  if (side) side.dataset.sig = '';
  fillSide();
  commitIndex({
    kind: 'setCharAccess',
    charId: id,
    show,
    link: Boolean(cur.link),
    visMode: perm.visMode,
    visUsers: perm.visUsers,
    ctrlMode: perm.ctrlMode,
    ctrlUsers: perm.ctrlUsers
  }).then(() => {
    const s2 = $('mapSide');
    if (s2) s2.dataset.sig = '';
    fillSide();
  });
}
const ARROW_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const ARROW_HOLD_DELAY = 300;
const ARROW_STEP_MS = 135;

function movableSelectedHits() {
  const ids = [...new Set([M.selectedId, ...(M.sel || [])].filter(Boolean))];
  if (!ids.length) return [];
  const out = [];
  ids.forEach((id) => {
    const h = findObj(M.layer, id);
    if (!h) return;
    if (!canControl() && h.layer !== 'play') return;
    if (h.kind === 'token' && !canControlToken(h.obj)) return;
    out.push(h);
  });
  return out;
}
function arrowStep() {
  if (!arrowNav || !arrowNav.keys.size) return;
  const dx = (arrowNav.keys.has('ArrowRight') ? CELL : 0) - (arrowNav.keys.has('ArrowLeft') ? CELL : 0);
  const dy = (arrowNav.keys.has('ArrowDown') ? CELL : 0) - (arrowNav.keys.has('ArrowUp') ? CELL : 0);
  if (!dx && !dy) return;
  const liveItems = [];
  arrowNav.hits.forEach((it) => {
    const f = findObj(it.layer, it.id);
    if (!f) return;
    cancelRemoteMove(it.layer, it.id);
    if (hasPointGeom(f.obj, f.kind) && f.obj.points?.length) {
      shiftStroke(f.obj, f.obj.points, dx, dy);
      paintPointsEl(f.obj, f.kind);
      if (it.layer !== 'gm') {
        f.obj.seq = (f.obj.seq || 0) + 1;
        const b = boxOf(f.obj, f.kind);
        liveItems.push({ id: it.id, layer: it.layer, kind: f.kind, x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, seq: f.obj.seq });
      }
    } else {
      f.obj.x = nnum(f.obj.x) + dx;
      f.obj.y = nnum(f.obj.y) + dy;
      positionHit(f.obj.id, f.obj, f.kind);
      if (it.layer !== 'gm') {
        f.obj.seq = (f.obj.seq || 0) + 1;
        liveItems.push({ id: it.id, layer: it.layer, kind: f.kind, x: Math.round(f.obj.x * 10) / 10, y: Math.round(f.obj.y * 10) / 10, seq: f.obj.seq });
      }
    }
    arrowNav.moved = true;
  });
  syncMask();
  syncPop();
  if (fowModeNow() === 'dynamic' && M.layer === 'play') {
    renderFowAndVisibility({ stampExplored: true });
  }
  if (arrowNav.moved && liveItems.length) {
    if (!arrowNav.batchId) arrowNav.batchId = newId('mv_');
    emitOwnMoveLive(liveItems, { batchId: arrowNav.batchId });
  }
}
function flushArrowNav() {
  if (!arrowNav) return;
  const nav = arrowNav;
  arrowNav = null;
  if (nav.delayTimer) clearTimeout(nav.delayTimer);
  if (nav.intervalTimer) clearInterval(nav.intervalTimer);
  if (!nav.moved) return;
  const byLayer = new Map();
  nav.hits.forEach((it) => {
    const f = findObj(it.layer, it.id);
    if (!f) return;
    f.obj.seq = (f.obj.seq || 0) + 1;
    const box = boxOf(f.obj, f.kind);
    if (f.kind === 'token' && !f.obj.w) writeBox(f.obj, 'token', box);
    const list = byLayer.get(f.layer) || [];
    if (hasPointGeom(f.obj, f.kind)) {
      list.push({ id: f.obj.id, x: box.x, y: box.y, w: box.w, h: box.h, points: f.obj.points, seq: f.obj.seq });
    } else {
      list.push({ id: f.obj.id, x: f.obj.x, y: f.obj.y, w: f.obj.w || box.w, h: f.obj.h || box.h, seq: f.obj.seq });
    }
    byLayer.set(f.layer, list);
  });
  if (nav.beforeList?.length) pushUndo(nav.beforeList);
  const ops = [];
  for (const [layer, items] of byLayer.entries()) {
    if (items.length === 1) ops.push({ kind: 'resize', layer, ...items[0] });
    else if (items.length > 1) ops.push({ kind: 'moveBatch', layer, items });
  }
  if (ops.length === 1) commit(ops[0]);
  else if (ops.length > 1) commitSequential(ops);
  emitOwnMoveLive(null, { clear: true });
}
function syncShiftPreview(shiftOn, altOn = M.altDown) {
  M.shiftDown = Boolean(shiftOn);
  M.altDown = Boolean(altOn);
  if (M.poly && M.pointer) {
    const snap = polySnapCheck(M.poly, M.pointer, M.shiftDown, M.altDown);
    M.poly.cursor = { x: snap.x, y: snap.y };
    M.poly.snapStart = snap.snapStart;
    previewPolygon(M.shiftDown);
  }
  if (M.fowPoly && M.pointer) {
    const snap = polySnapCheck(M.fowPoly, M.pointer, M.shiftDown, M.altDown);
    M.fowPoly.cursor = { x: snap.x, y: snap.y };
    M.fowPoly.snapStart = snap.snapStart;
    previewFowPoly(M.shiftDown);
  }
  if (gesture?.type === 'paint' && M.pointer) {
    if (M.shiftDown) {
      const raw0 = gesture.rawStartPt || gesture.startPt;
      const gridSnap = useGridSnap(true, M.altDown);
      const anchor = gridSnap ? snapToGrid({ x: raw0[0], y: raw0[1] }) : { x: raw0[0], y: raw0[1] };
      const ep = gridSnap ? snapToGrid(M.pointer) : snapStraightFrom(anchor, M.pointer);
      gesture.straight = true;
      gesture.startPt = [anchor.x, anchor.y];
      gesture.points = [gesture.startPt, [ep.x, ep.y]];
      gesture.moved = Math.hypot(ep.x - anchor.x, ep.y - anchor.y) >= 2;
      previewLine(gesture.points, objColor(), M.width);
    } else if (gesture.straight) {
      gesture.straight = false;
    }
  }
  if (gesture?.type === 'shape' && gesture.start && gesture.last) {
    previewShape(gesture.start, gesture.last, M.shiftDown);
  }
  if (gesture?.type === 'fow-shape' && gesture.start && gesture.last) {
    previewFowShape(gesture.start, gesture.last, M.shiftDown);
  }
}
function onKeyUp(e) {
  if (e.key === 'Shift') syncShiftPreview(false, e.altKey);
  if (e.key === 'Alt') syncShiftPreview(e.shiftKey, false);
  if (ARROW_KEYS.has(e.key) && arrowNav) {
    arrowNav.keys.delete(e.key);
    if (!arrowNav.keys.size) flushArrowNav();
  }
}
function onKey(e) {
  if (e.target?.closest?.('#mapWatchRoot')) return;
  if (e.key === 'Shift') syncShiftPreview(true, e.altKey);
  if (e.key === 'Alt') {
    if (M.poly || M.fowPoly || gesture?.type === 'paint') e.preventDefault();
    syncShiftPreview(e.shiftKey, true);
  }
  if (e.target?.dataset?.map === 'mfld-name' && (e.key === 'Enter' || e.key === 'Escape')) {
    e.preventDefault();
    if (e.key === 'Enter') saveMapFolderName(e.target.dataset.id, e.target.value);
    else { M.mfldEdit = ''; const deck = $('mapDeck'); if (deck) deck.dataset.sig = ''; fillDeck(); }
    return;
  }
  if (e.target?.dataset?.map === 'gfld-name' && (e.key === 'Enter' || e.key === 'Escape')) {
    e.preventDefault();
    if (e.key === 'Enter') saveGalleryFolderName(e.target.dataset.id, e.target.value);
    else { M.gfldEdit = ''; const side = $('mapSide'); if (side) side.dataset.sig = ''; fillSide(); }
    return;
  }
  if (e.target?.id === 'mapGalRename' && e.key === 'Enter') {
    e.preventDefault();
    renameGalleryImage(e.target.dataset.id || M.galDlg?.id || '', e.target.value);
    return;
  }
  if (e.target?.dataset?.map === 'sec-name' && (e.key === 'Enter' || e.key === 'Escape')) {
    e.preventDefault();
    if (e.key === 'Enter') saveSectionName(e.target.dataset.id, e.target.value);
    else { M.secEdit = ''; $('mapSide').dataset.sig = ''; fillSide(); }
    return;
  }
  if (M.poly && (e.key === 'Enter' || e.key === 'Escape') && !e.target.closest('input,textarea,select,[contenteditable="true"]')) {
    e.preventDefault();
    if (M.poly.points.length >= 2) finishPolygon(false);
    else cancelPolygon();
    return;
  }
  if (M.fowPoly && (e.key === 'Enter' || e.key === 'Escape') && !e.target.closest('input,textarea,select,[contenteditable="true"]')) {
    e.preventDefault();
    if (M.fowPoly.kind === 'wall') {
      if (M.fowPoly.points.length >= 2) flushFowPoly({ close: false });
      else flushFowPoly({ cancel: true });
    } else if (e.key === 'Enter' && M.fowPoly.points.length >= 3) {
      flushFowPoly({ close: true });
    } else {
      flushFowPoly({ cancel: true });
    }
    return;
  }
  if (e.key === 'Escape') {
    flushArrowNav();
    flushStyleDraft();
    M.deckGear = '';
    fillGear();
    M.markerDlg = null;
    fillMarkerDlg();
    if (M.tokOpt) {
      M.tokOpt = null;
      M.actorDelArm = '';
      fillTokOptDlg();
      const side = $('mapSide');
      if (side) side.dataset.sig = '';
      fillSide();
    }
    if (M.galDlg) {
      M.galDlg = null;
      fillGalDlg();
      const side = $('mapSide');
      if (side) side.dataset.sig = '';
      fillSide();
    }
    if (M.handoutModal?.zoomed) {
      M.handoutModal.zoomed = false;
      fillHandoutDlg({ force: true });
      return;
    }
    if (M.handoutModal) {
      M.handoutModal = null;
      fillHandoutDlg();
    }
    if (M.mapImportOpen && !M.mapImportBusy) {
      closeMapImportModal();
    }
    if (M.chatMenuId) {
      M.chatMenuId = '';
      const side = $('mapSide');
      if (side) side.dataset.sig = '';
      if (M.sideTab === 'chat' && !M.optsOpen) fillSide();
    }
    M.gear = false;
    M.railMenuOpen = false;
    M.drawFlyoutOpen = false;
    M.colorPickerOpen = false;
    M.colorDraft = '';
    M.colorHsv = null;
    M.pillPop = '';
    M.clearDrawArm = false;
    hideFloats();
    if (M.rulers.has(LIVE_TAB_ID)) clearOwnRuler({ immediate: true });
    M.place = null;
    M.banner = '';
    if (M.editText) finishTextEdit({ rechrome: false });
    M.selectedId = '';
    M.sel = [];
    if (M.selectedWallId) { M.selectedWallId = ''; syncWallsDom(); }
    syncChrome();
    syncMask();
    return;
  }
   if ((e.ctrlKey || e.metaKey) && !e.shiftKey && String(e.key).toLowerCase() === 'z') { if (e.target.closest('input,textarea,select,[contenteditable="true"]')) return; e.preventDefault(); flushArrowNav(); flushStyleDraft(); undoLast(); return; }
   if (!mount || !document.body.classList.contains('map-mode') || e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
  if (ARROW_KEYS.has(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (M.deckGear || M.markerDlg || M.tokOpt || M.galDlg || M.handoutModal) return;
    const hits = movableSelectedHits();
    if (!hits.length) return;
    e.preventDefault();
    if (e.repeat) return;
    if (!arrowNav) {
      arrowNav = {
        keys: new Set(),
        delayTimer: 0,
        intervalTimer: 0,
        moved: false,
        hits: hits.map((h) => ({ id: h.obj.id, layer: h.layer, kind: h.kind })),
        beforeList: hits.map((h) => ({ layer: h.layer, id: h.obj.id, kind: h.kind, obj: cloneJson(h.obj) }))
      };
    }
    arrowNav.keys.add(e.key);
    arrowStep();
    if (!arrowNav.delayTimer && !arrowNav.intervalTimer) {
      arrowNav.delayTimer = setTimeout(() => {
        if (!arrowNav || !arrowNav.keys.size) return;
        arrowNav.delayTimer = 0;
        arrowStep();
        arrowNav.intervalTimer = setInterval(() => {
          if (!arrowNav || !arrowNav.keys.size) { flushArrowNav(); return; }
          arrowStep();
        }, ARROW_STEP_MS);
      }, ARROW_HOLD_DELAY);
    }
    return;
  }
  const key = String(e.key || '').toLowerCase();
  if (M.stageFocused && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
    if (key === 'f') {
      e.preventDefault();
      flushPolygonIfOpen();
      M.tool = 'paint';
      M.lastDrawTool = 'paint';
      M.optShut = false;
      M.railMenuOpen = false;
      M.drawFlyoutOpen = false;
      M.pillPop = '';
      syncChrome();
      return;
    }
    if (key === 'd') {
      e.preventDefault();
      flushPolygonIfOpen();
      M.tool = 'shape';
      M.shapeKind = 'rect';
      M.lastDrawTool = 'shape';
      M.optShut = false;
      M.railMenuOpen = false;
      M.drawFlyoutOpen = false;
      M.pillPop = '';
      syncChrome();
      return;
    }
    if (key === 'g') {
      e.preventDefault();
      flushPolygonIfOpen();
      M.tool = 'text';
      M.optShut = false;
      M.railMenuOpen = false;
      M.drawFlyoutOpen = false;
      M.pillPop = '';
      syncChrome();
      return;
    }
  }
  if ((e.ctrlKey || e.metaKey) && key === 'a') {
    if (!M.stageFocused) return;
    e.preventDefault();
    const ids = allLayerHits(M.layer).map((h) => h.id);
    M.tool = 'select';
    M.sel = ids;
    M.selectedId = ids[0] || '';
    M.gear = false;
    hideFloats();
    syncChrome();
    fillWorld();
    syncMask();
    syncPop();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && key === 'c') { e.preventDefault(); copySel(); return; }
  if ((e.ctrlKey || e.metaKey) && key === 'v') { e.preventDefault(); pasteAt(M.pointer); return; }
  if (!e.ctrlKey && !e.metaKey && key === 'c') { flushArrowNav(); flushStyleDraft(); flushPolygonIfOpen(); M.tool = 'select'; syncChrome(); return; }
  if (!e.ctrlKey && !e.metaKey && key === 'v') { flushArrowNav(); flushStyleDraft(); flushPolygonIfOpen(); M.tool = 'nav'; M.selectedId = ''; M.sel = []; M.gear = false; hideFloats(); syncMask(); syncPop(); syncChrome(); return; }
  if (e.key === 'Backspace' && gesture?.type === 'measure' && gesture.points && gesture.points.length > 1) {
    e.preventDefault();
    gesture.points.pop();
    setOwnRuler([...gesture.points, gesture.cursor || gesture.points[gesture.points.length - 1]], { sticky: false, immediate: true });
    return;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (M.layer === 'walls' && canControl() && M.selectedWallId) {
      e.preventDefault();
      deleteWallById(M.selectedWallId);
      return;
    }
    if (M.rulers.has(LIVE_TAB_ID) && !M.selectedId && !(M.sel || []).length) {
      e.preventDefault();
      clearOwnRuler({ immediate: true });
      return;
    }
    flushArrowNav();
    flushStyleDraft();
    const pairs = [...new Set([M.selectedId, ...(M.sel || [])].filter(Boolean))].map((id) => {
      const hit = ['play', 'map', 'gm'].map((layer) => findObj(layer, id)).find(Boolean);
      return hit ? { id: hit.obj.id, layer: hit.layer } : null;
    }).filter(Boolean);
    if (!pairs.length) return;
    e.preventDefault();
    deleteMany(pairs);
  }
}
function advanceSceneRevIfConsecutive(layer, rev) {
  const nRev = toInt(rev, 0);
  if (layer !== 'gm' && M.scene && nRev > 0 && nRev === (M.scene.rev || 0) + 1) {
    M.scene.rev = nRev;
  }
}
function applyIncrementalMapOp(op, rev, senderKey) {
  if (!op || !op.kind || op.layer === 'gm') return false;
  if (op.kind === 'fowOp' && op.entry) {
    const fow = ensureSceneFow();
    if (!fow.ops.some((x) => x && x.id === op.entry.id)) {
      fow.ops.push(op.entry);
      if (fow.ops.length > 320) fow.ops = fow.ops.slice(-320);
    }
    renderFowAndVisibility({ stampExplored: false });
    advanceSceneRevIfConsecutive('play', rev);
    return true;
  }
  if (op.kind === 'fowReset') {
    const fow = ensureSceneFow();
    fow.baseCovered = op.covered !== false;
    fow.ops = [];
    fow.resetSeq = toInt(fow.resetSeq, 0) + 1;
    M.fowExplored = { mapId: M.mapId, resetSeq: fow.resetSeq, stamps: [] };
    M.fowLastStampByTok.clear();
    renderFowAndVisibility({ stampExplored: true });
    advanceSceneRevIfConsecutive('play', rev);
    return true;
  }
  if (op.kind === 'putWall' && op.wall && op.wall.id) {
    const fow = ensureSceneFow();
    const idx = fow.walls.findIndex((w) => w && w.id === op.wall.id);
    if (idx >= 0) fow.walls[idx] = op.wall;
    else fow.walls.push(op.wall);
    syncWallsDom();
    renderFowAndVisibility({ stampExplored: false });
    if (canControl()) syncChrome();
    advanceSceneRevIfConsecutive('play', rev);
    return true;
  }
  if (op.kind === 'delWall') {
    const fow = ensureSceneFow();
    const ids = new Set([String(op.id || ''), ...(Array.isArray(op.ids) ? op.ids.map(String) : [])].filter(Boolean));
    fow.walls = fow.walls.filter((w) => w && !ids.has(w.id));
    if (ids.has(M.selectedWallId)) M.selectedWallId = '';
    syncWallsDom();
    renderFowAndVisibility({ stampExplored: false });
    if (canControl()) syncChrome();
    advanceSceneRevIfConsecutive('play', rev);
    return true;
  }
  if (op.kind === 'clearWalls') {
    const fow = ensureSceneFow();
    fow.walls = [];
    M.selectedWallId = '';
    syncWallsDom();
    renderFowAndVisibility({ stampExplored: false });
    if (canControl()) syncChrome();
    advanceSceneRevIfConsecutive('play', rev);
    return true;
  }
  if (op.kind === 'setTokenVision') {
    const found = findObj(op.layer || 'play', op.id);
    if (!found || found.kind !== 'token') return false;
    found.obj.vision = normalizeVision(op.vision);
    renderFowAndVisibility({ stampExplored: true });
    if (M.selectedId === op.id) { M.gearDirty = true; syncPop(); }
    advanceSceneRevIfConsecutive(op.layer || 'play', rev);
    return true;
  }
  if (op.kind === 'settings' && M.scene?.settings) {
    if (op.gridOn !== undefined) M.scene.settings.gridOn = Boolean(op.gridOn);
    if (op.metersPerCell !== undefined) M.scene.settings.metersPerCell = Number(op.metersPerCell) || 1;
    if (hexOk(op.bgColor)) M.scene.settings.bgColor = op.bgColor;
    if (hexOk(op.outerBgColor)) M.scene.settings.outerBgColor = op.outerBgColor;
    if (hexOk(op.gridColor)) M.scene.settings.gridColor = op.gridColor;
    if (op.cols !== undefined) M.scene.settings.cols = toInt(op.cols, 40);
    if (op.rows !== undefined) M.scene.settings.rows = toInt(op.rows, 28);
    if (op.fowMode !== undefined) M.scene.settings.fowMode = op.fowMode === 'static' ? 'static' : (op.fowMode === 'dynamic' ? 'dynamic' : 'off');
    if (op.fowDimOpacity !== undefined) M.scene.settings.fowDimOpacity = clamp(Number(op.fowDimOpacity) || 0.62, 0.1, 0.95);
    syncLayersBar();
    fillWorld();
    syncChrome();
    fillGear();
    advanceSceneRevIfConsecutive('play', rev);
    return true;
  }
  const layer = op.layer === 'map' ? 'map' : 'play';
  if (op.kind === 'putStroke' && op.stroke && op.stroke.id) {
    if (senderKey && remoteStrokes.delete(senderKey)) renderRemoteStrokes();
    addLocal(layer, 'strokes', op.stroke);
    const ok = upsertStrokeDom(op.stroke, layer);
    if (!ok) return false;
    if (layer === 'play' && fowModeNow() === 'dynamic') renderFowAndVisibility({ stampExplored: false });
    advanceSceneRevIfConsecutive(layer, rev);
    return true;
  }
  if (op.kind === 'moveBatch' && Array.isArray(op.items)) {
    const gk = String(op.batchId || `mb_${senderKey || 'net'}_${rev || 0}`);
    const selSet = new Set([M.selectedId, ...(M.sel || [])].filter(Boolean));
    let selTouched = false;
    let zChanged = false;
    let applied = 0;
    let skippedLocal = 0;
    for (const it of op.items) {
      if (!it || !it.id) continue;
      const found = findObj(layer, it.id);
      if (!found) continue;
      if (isLocalDraggingId(it.id)) { skippedLocal++; continue; }
      const seq = toInt(it.seq, 0);
      if (seq > 0 && seq < (found.obj.seq || 0)) continue;
      if (seq > 0) found.obj.seq = seq;
      const prevW = found.obj.w;
      const prevH = found.obj.h;
      const prevRot = found.obj.rot;
      if (found.obj.w && Number.isFinite(Number(it.w)) && Number(it.w) > 0) found.obj.w = Number(it.w);
      if (found.obj.h && Number.isFinite(Number(it.h)) && Number(it.h) > 0) found.obj.h = Number(it.h);
      if (it.rot !== undefined && Number.isFinite(Number(it.rot))) found.obj.rot = Number(it.rot);
      if (it.z !== undefined && Number.isFinite(Number(it.z)) && toInt(found.obj.z, 0) !== toInt(it.z, 0)) {
        found.obj.z = toInt(it.z, 0);
        zChanged = true;
      }
      const geomChanged = prevW !== found.obj.w || prevH !== found.obj.h || prevRot !== found.obj.rot;
      if (geomChanged) {
        cancelRemoteMove(layer, it.id);
        if (!hasPointGeom(found.obj, found.kind)) positionHit(it.id, found.obj, found.kind);
      }
      if (hasPointGeom(found.obj, found.kind) && Array.isArray(it.points)) {
        if (it.points.length && it.points.length === (found.obj.points?.length || 0)) {
          const pb = pointBounds(it.points);
          enqueueRemoteMove(layer, it.id, pb.minX - 8, pb.minY - 8, seq, { groupKey: gk, finalPoints: it.points });
        } else {
          cancelRemoteMove(layer, it.id);
          found.obj.points = it.points;
          syncPolyBounds(found.obj);
          paintPointsEl(found.obj, found.kind);
        }
      } else if (Number.isFinite(Number(it.x)) && Number.isFinite(Number(it.y))) {
        enqueueRemoteMove(layer, it.id, Number(it.x), Number(it.y), seq, { groupKey: gk });
      }
      if (selSet.has(it.id)) selTouched = true;
      applied++;
    }
    if (!applied && !skippedLocal) return false;
    if (zChanged) {
      op.items.forEach((it) => { if (it?.id) cancelRemoteMove(layer, it.id); });
      fillWorld();
    } else {
      if (layer === 'play' && fowModeNow() === 'dynamic') renderFowAndVisibility({ stampExplored: true });
      if (selTouched) { syncMask(); syncPop(); }
    }
    advanceSceneRevIfConsecutive(layer, rev);
    return true;
  }
  if ((op.kind === 'resize' || op.kind === 'move') && op.id) {
    const found = findObj(layer, op.id);
    if (!found) return false;
    if (isLocalDraggingId(op.id)) {
      advanceSceneRevIfConsecutive(layer, rev);
      return true;
    }
    const seq = toInt(op.seq, 0);
    if (seq > 0 && seq < (found.obj.seq || 0)) return true;
    if (seq > 0) found.obj.seq = seq;
    const prevW = found.obj.w;
    const prevH = found.obj.h;
    const prevRot = found.obj.rot;
    const prevZ = found.obj.z;
    if (Number.isFinite(Number(op.w)) && Number(op.w) > 0 && (op.kind === 'resize' || found.obj.w)) found.obj.w = Number(op.w);
    if (Number.isFinite(Number(op.h)) && Number(op.h) > 0 && (op.kind === 'resize' || found.obj.h)) found.obj.h = Number(op.h);
    if (op.rot !== undefined && Number.isFinite(Number(op.rot))) found.obj.rot = Number(op.rot);
    if (op.z !== undefined && Number.isFinite(Number(op.z))) found.obj.z = toInt(op.z, 0);
    const geomChanged = prevW !== found.obj.w || prevH !== found.obj.h || prevRot !== found.obj.rot;
    if (hasPointGeom(found.obj, found.kind) && Array.isArray(op.points)) {
      if (!geomChanged && op.points.length && op.points.length === (found.obj.points?.length || 0)) {
        const pb = pointBounds(op.points);
        enqueueRemoteMove(layer, op.id, pb.minX - 8, pb.minY - 8, seq, { finalPoints: op.points });
      } else {
        cancelRemoteMove(layer, op.id);
        found.obj.points = op.points;
        syncPolyBounds(found.obj);
        paintPointsEl(found.obj, found.kind);
      }
    } else if (Number.isFinite(Number(op.x)) && Number.isFinite(Number(op.y))) {
      if (geomChanged) {
        cancelRemoteMove(layer, op.id);
        positionHit(op.id, found.obj, found.kind);
      }
      enqueueRemoteMove(layer, op.id, Number(op.x), Number(op.y), seq);
    } else {
      cancelRemoteMove(layer, op.id);
      positionHit(op.id, found.obj, found.kind);
    }
    if (prevZ !== found.obj.z) {
      cancelRemoteMove(layer, op.id);
      fillWorld();
    } else {
      if (layer === 'play' && fowModeNow() === 'dynamic') {
        renderFowAndVisibility({ stampExplored: true });
      }
      if (M.selectedId === op.id || (M.sel || []).includes(op.id)) {
        syncMask();
        syncPop();
      }
    }
    advanceSceneRevIfConsecutive(layer, rev);
    return true;
  }
  if (op.kind === 'del' || op.kind === 'erase') {
    const ids = Array.isArray(op.ids) ? op.ids : (op.id ? [op.id] : []);
    if (!ids.length) return true;
    const idSet = new Set(ids);
    const bag = layerDoc(layer);
    if (!bag) return false;
    for (const key of ['tokens', 'strokes', 'images', 'shapes', 'texts']) {
      if (Array.isArray(bag[key])) bag[key] = bag[key].filter((x) => x && !idSet.has(x.id));
    }
    let selChanged = false;
    ids.forEach((id) => {
      cancelRemoteMove(layer, id);
      const el = mount?.querySelector(`.map-hit[data-id="${CSS.escape(id)}"]`);
      if (el) el.remove();
      if (M.selectedId === id) { M.selectedId = ''; selChanged = true; }
      if ((M.sel || []).includes(id)) { M.sel = M.sel.filter((x) => x !== id); selChanged = true; }
    });
    if (layer === 'play' && fowModeNow() === 'dynamic') {
      renderFowAndVisibility({ stampExplored: false });
    }
    if (selChanged) {
      syncChrome();
      syncMask();
      syncPop();
    }
    advanceSceneRevIfConsecutive(layer, rev);
    return true;
  }
  return false;
}
function handleLiveMapOp(msg) {
  if (!msg || msg.campaignId !== M.campId || msg.senderTabId === LIVE_TAB_ID) return;
  M.live = true;
  if (msg.ephemeral && msg.op?.kind === 'chat') { noteChat(msg.op.msg); return; }
  if (msg.ephemeral && msg.op?.kind === 'chat-hide') { applyChatHiddenLocal(msg.op.id); return; }
  if (msg.ephemeral && msg.op?.kind === 'chat-drop') { dropChatLocal(msg.op.id); return; }
  if (msg.ephemeral && msg.op?.kind === 'playerColor') {
    const uk = low(msg.op.user);
    if (uk && M.index) {
      M.index.playerColors = M.index.playerColors && typeof M.index.playerColors === 'object' ? M.index.playerColors : {};
      const col = String(msg.op.color || '').trim().toLowerCase();
      if (hexOk(col)) M.index.playerColors[uk] = col;
      else delete M.index.playerColors[uk];
      fillPresence();
      if (M.sideTab === 'chat' && !M.optsOpen) {
        const side = $('mapSide');
        if (side) side.dataset.sig = '';
        fillSide();
      }
    }
    return;
  }
  if (msg.mapId !== M.mapId) return;
  if (msg.ephemeral && msg.op?.kind === 'ping') {
    applyIncomingPing(msg.op);
    return;
  }
  if (msg.ephemeral && msg.op?.kind === 'measure') {
    applyIncomingRuler(msg.op.ownerKey || msg.senderTabId, msg.op);
    return;
  }
  if (msg.ephemeral && msg.op?.kind === 'stroke') {
    applyIncomingStroke(msg.op.ownerKey || msg.senderTabId, msg.op);
    return;
  }
  if (msg.ephemeral && msg.op?.kind === 'move') {
    applyIncomingMoveOp(msg.op);
    return;
  }
  if (msg.ephemeral && msg.op?.kind === 'showHandout' && msg.op.show) {
    applyIncomingShow(msg.op.show);
    return;
  }
  if (msg.ephemeral && msg.op?.kind === 'fowStamp') {
    const acceptStamp = canControl() || isTablePlayerView() || Boolean(M.playerView && msg.op.actor && low(msg.op.actor) === effectiveActorLow());
    if (acceptStamp && fowModeNow() === 'dynamic' && msg.op.stamp && Array.isArray(msg.op.stamp.poly) && msg.op.stamp.poly.length >= 3) {
      const curReset = ensureSceneFow().resetSeq;
      if (toInt(msg.op.resetSeq, -1) === curReset) {
        if (M.fowExplored.mapId !== M.mapId || M.fowExplored.resetSeq !== curReset) {
          adoptFowExplored(M.mapId, curReset, null);
        }
        M.fowExplored.stamps.push({ at: toInt(msg.op.stamp.at, Date.now()), poly: msg.op.stamp.poly });
        if (M.fowExplored.stamps.length > 240) M.fowExplored.stamps = M.fowExplored.stamps.slice(-240);
        renderFowAndVisibility({ stampExplored: false });
      }
    }
    return;
  }
  if (msg.opId && !rememberCommittedOpId(msg.opId)) return;
  if (msg.op?.kind === 'setTokenAura') {
    const op = msg.op;
    const found = findObj(op.layer, op.id);
    if (found && found.kind === 'token') {
      if (op.auraOn) found.obj.auraOn = true;
      else delete found.obj.auraOn;
      const rad = parseAuraRadius(op.auraRadius);
      if (rad > 0) found.obj.auraRadius = rad;
      else delete found.obj.auraRadius;
      found.obj.auraColor = hexOk(op.auraColor) ? op.auraColor : '#38bdf8';
      refreshBars();
      if (M.selectedId === op.id) { M.gearDirty = true; syncPop(); }
      advanceSceneRevIfConsecutive(op.layer, msg.rev);
      return;
    }
    requestReload();
    return;
  }
  if (msg.op?.kind === 'setTokenMarkers') {
    const op = msg.op;
    const found = findObj(op.layer, op.id);
    if (found && found.kind === 'token') {
      const mks = Array.isArray(op.markers) ? op.markers : [];
      if (mks.length) found.obj.markers = mks;
      else delete found.obj.markers;
      refreshBars();
      fillMarkerDlg();
      if (M.selectedId === op.id) { M.gearDirty = true; syncPop(); }
      advanceSceneRevIfConsecutive(op.layer, msg.rev);
      return;
    }
    requestReload();
    return;
  }
  if (applyIncrementalMapOp(msg.op, msg.rev, msg.senderTabId)) return;
  requestReload();
}
function relaySheetLiveOverRtc(msg) {
  if (M.offline || !msg || msg._fromRtc || !msg.charId) return;
  const sig = `${msg.type}:${msg.charId}:${toInt(msg.tsMs, 0)}:${JSON.stringify(msg.activeStatuses || '')}`;
  const now = Date.now();
  if (seenStatusRelaySigs.has(sig)) return;
  seenStatusRelaySigs.set(sig, now);
  if (seenStatusRelaySigs.size > 80) {
    for (const [k, ts] of seenStatusRelaySigs.entries()) {
      if (now - ts > 30000) seenStatusRelaySigs.delete(k);
    }
  }
  sendRtcPacket({ ...msg, _fromRtc: true }, { reliable: true });
}
function onLive(msg) {
  if (msg?.type === 'resource_live' && msg.charId) {
    const li = (CLOUD.list || []).find((c) => c && c.id === msg.charId);
    if (li && msg.secondary) {
      ['lpCurrent', 'lpMax', 'mlpCurrent', 'mlpMax', 'apCurrent', 'apMax', 'mapCurrent', 'mapMax'].forEach((k) => {
        if (msg.secondary[k] !== undefined && msg.secondary[k] !== null) li[k] = msg.secondary[k];
      });
    }
    if (li && Array.isArray(msg.extraBars)) {
      li.extraBars = msg.extraBars;
    } else if (li && Array.isArray(li.extraBars)) {
      if (msg.secondary && msg.secondary.cres !== undefined) {
        const crBar = li.extraBars.find((b) => b && b.id === 'cres');
        if (crBar) crBar.current = toInt(msg.secondary.cres, crBar.current);
      }
      if (msg.extra && typeof msg.extra === 'object') {
        Object.entries(msg.extra).forEach(([exId, val]) => {
          const eb = li.extraBars.find((b) => b && String(b.id) === String(exId));
          if (eb) eb.current = toInt(val, eb.current);
        });
      }
    }
    if (Array.isArray(msg.activeStatuses)) {
      if (li) li.activeStatuses = msg.activeStatuses;
      recordLiveStatusOverride(msg.charId, msg.activeStatuses, toInt(msg.tsMs, Date.now()));
    }
    refreshBars();
    relaySheetLiveOverRtc(msg);
    return;
  }
  if (msg?.type === 'status_live' && msg.charId) {
    const statuses = Array.isArray(msg.activeStatuses) ? msg.activeStatuses : [];
    recordLiveStatusOverride(msg.charId, statuses, toInt(msg.tsMs, Date.now()));
    refreshBars();
    relaySheetLiveOverRtc(msg);
    return;
  }
  if (msg?.type === 'custom_icons_live') {
    refreshBars();
    return;
  }
  if (msg?.type === 'token_markers_live') {
    refreshBars();
    fillMarkerDlg();
    M.gearDirty = true;
    syncPop();
    return;
  }
  if (!msg || msg.campaignId !== M.campId) return;
  if (msg.senderTabId === LIVE_TAB_ID) { M.live = true; return; }
  M.live = true;
  if (msg.type === 'map_rtc') {
    handleMapRtcSignal(msg);
    return;
  }
  if (msg.type === 'map_presence') {
    applyLivePresenceEvent(msg);
    return;
  }
  if (msg.type === 'map_watch') {
    handleWatchLiveEvent(msg);
    return;
  }
  if (msg.type === 'map_index_dirty') {
    if (!canControl()) reload({ quiet: true, force: true });
    return;
  }
  if (msg.type === 'map_assign') {
    const eff = effectiveActorLow();
    if (eff && eff === low(msg.user)) { fadeWorld(); requestReload(); }
    else if (canControl() && M.index) { M.index.playerMaps[low(msg.user)] = msg.mapId; syncInactive(); fillDeck(); fillSide(); }
    return;
  }
  if (msg.type === 'map_active') {
    if (canControl() && M.mapId && M.mapId !== msg.mapId) {
      if (M.index) M.index.activeMapId = msg.mapId;
      paint(false);
      return;
    }
    if (!canControl()) fadeWorld();
    requestReload();
    return;
  }
  if (msg.type !== 'map_op') return;
  handleLiveMapOp(msg);
}
function requestReload() {
  if (gesture) { reloadQueued = true; return; }
  reload({ quiet: true });
}
let barsQueued = false;
function refreshBars() {
  if (gesture) { barsRefreshQueued = true; return; }
  if (!$('mapWorld')) return;
  barsRefreshQueued = false;
  mount.querySelectorAll('.map-hit[data-kind="token"]').forEach((el) => {
    const found = findObj(el.dataset.layer, el.dataset.id);
    if (!found) return;
    const bars = tokenBarsList(found.obj);
    const barPlace = ['above', 'over-top', 'over-bottom', 'below'].includes(found.obj.barPlace) ? found.obj.barPlace : 'below';
    const namePlace = found.obj.namePlace === 'above' ? 'above' : 'below';
    el.style.setProperty('--bars', String(barPlace === namePlace ? bars.length : 0));
    const auraWrap = el.querySelector('.map-tok-aura-wrap');
    if (auraWrap) auraWrap.innerHTML = tokenAuraHtml(found.obj);
    const box = el.querySelector('.map-tok-bars');
    if (box) box.innerHTML = tokenBarsHtml(found.obj, bars);
    const badges = el.querySelector('.map-tok-badges');
    if (badges) badges.innerHTML = tokenBadgesHtml(found.obj);
    const ov = el.querySelector('.map-tok-overlay');
    if (ov) ov.innerHTML = tokenOverlayHtml(found.obj);
  });
  if (M.selectedId && !M.gear) {
    const pop = $('mapPop');
    if (pop && !pop.hidden && !pop.querySelector('input:focus')) {
      M.gearDirty = true;
      syncPop();
    }
  }
}
function bind() {
  if (booted) return;
  booted = true;
  mount.addEventListener('pointerdown', onPointerDown);
  mount.addEventListener('mousedown', (e) => {
    if (e.button === 1 && e.target.closest('#mapStage')) e.preventDefault();
    if (e.button === 2 && gesture?.type === 'measure' && M.measureMode === 'line') {
      e.preventDefault();
      if (!gesture.rightDown) {
        gesture.rightDown = true;
        anchorMeasureWaypoint(eventToWorld(e), e.altKey);
      }
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2 && gesture?.type === 'measure') gesture.rightDown = false;
  });
  window.addEventListener('contextmenu', (e) => {
    if (gesture?.type === 'measure' || Date.now() < (M.suppressCtxUntil || 0)) e.preventDefault();
  });
  mount.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', finishPointer);
  window.addEventListener('pointercancel', finishPointer);
  mount.addEventListener('wheel', onWheel, { passive: false });
   mount.addEventListener('click', onClick);
   mount.addEventListener('submit', (e) => {
     if (!e.target.closest('[data-map="chat-send"]')) return;
     e.preventDefault();
     const input = $('mapChatText');
     const who = $('mapChatWho');
     M.speaker = who?.value || '';
     writeMapUi('speaker', M.speaker);
     M.chatPinned = true;
     sendChat(input?.value || '');
     if (input) { input.value = ''; input.style.height = '72px'; }
   });
   mount.addEventListener('keydown', (e) => {
     if (e.target.id === 'mapStdColorHex') {
       if (e.key === 'Enter') {
         e.preventDefault();
         const raw = String(e.target.value || '').trim().toLowerCase();
         const norm = /^#[0-9a-f]{6}$/.test(raw) ? raw : (/^[0-9a-f]{6}$/.test(raw) ? '#' + raw : '');
         commitStdColor(norm || (hexOk(M.colorDraft) ? M.colorDraft : accentColor()), { close: true });
         return;
       }
       if (e.key === 'Escape') {
         e.preventDefault();
         M.colorPickerOpen = false;
         M.colorDraft = '';
         M.colorHsv = null;
         syncChrome();
         return;
       }
       return;
     }
     if (e.target.id !== 'mapChatText') return;
     if (e.key !== 'Enter') return;
     if (e.shiftKey || e.ctrlKey) {
       if (e.ctrlKey && !e.shiftKey) {
         e.preventDefault();
         const ta = e.target;
         const start = ta.selectionStart ?? ta.value.length;
         const end = ta.selectionEnd ?? ta.value.length;
         ta.value = ta.value.slice(0, start) + '\n' + ta.value.slice(end);
         ta.selectionStart = ta.selectionEnd = start + 1;
         ta.dispatchEvent(new Event('input', { bubbles: true }));
       }
       return;
     }
     if (e.altKey || e.metaKey || e.isComposing) return;
     e.preventDefault();
     const form = e.target.closest('form[data-map="chat-send"]');
     if (form) form.requestSubmit();
   });
   mount.addEventListener('scroll', (e) => {
     if (e.target && e.target.id === 'mapChatLog') {
       const log = e.target;
       M.chatPinned = (log.scrollHeight - log.scrollTop - log.clientHeight) <= 18;
       M.chatScrollTop = log.scrollTop;
     } else if (e.target?.classList?.contains('map-tok-dlg-body')) {
       M.tokOptScroll = e.target.scrollTop;
     }
   }, true);
   mount.addEventListener('input', (e) => {
     if (e.target?.dataset?.map === 'jrn-search') {
       M.jrnQuery = String(e.target.value || '');
       updateJournalTreeOnly();
       return;
     }
     if (e.target?.dataset?.map === 'std-color-hex') {
       const raw = String(e.target.value || '').trim().toLowerCase();
       const norm = /^#[0-9a-f]{6}$/.test(raw) ? raw : (/^[0-9a-f]{6}$/.test(raw) ? '#' + raw : '');
       if (norm) {
         M.colorDraft = norm;
         M.colorHsv = hexToHsv(norm);
         updateStdColorDom(norm, M.colorHsv, { keepHexInput: true });
       }
       return;
     }
     if (e.target?.dataset?.map === 'watch-vol') {
       handleWatchSideInput(e.target);
       return;
     }
     if (e.target?.dataset?.map === 'actor-name') {
       const titleEl = $('mapTokOptTitle');
       if (titleEl && M.tokOpt?.kind === 'actor' && M.tokOpt?.id === e.target.dataset.id) {
         titleEl.textContent = String(e.target.value || '').trim() || 'Token';
       }
       return;
     }
     if (e.target?.dataset?.map === 'aura-radius') {
       const tokId = e.target.dataset.id || '';
       const layer = e.target.dataset.layer || M.layer;
       const rad = parseAuraRadius(e.target.value);
       updateTokenAura(tokId, layer, { auraRadius: rad }, { commitNow: true, debounceMs: 260, syncPopover: false });
       return;
     }
     if (e.target?.dataset?.map === 'aura-color') {
       const tokId = e.target.dataset.id || '';
       const layer = e.target.dataset.layer || M.layer;
       const color = hexOk(e.target.value) ? e.target.value : '#38bdf8';
       updateTokenAura(tokId, layer, { auraColor: color }, { commitNow: true, debounceMs: 180, syncPopover: false });
       return;
     }
     if (e.target.id !== 'mapChatText') return;
     e.target.style.height = '72px';
     e.target.style.height = Math.min(160, e.target.scrollHeight) + 'px';
   });
   hooks.onDiceRoll = (raw) => {
     if (M.offline || !M.campId || raw?.senderTabId !== LIVE_TAB_ID || raw?.wasSecret) return;
     if (!getRollVisibleCampaignIds(raw).includes(M.campId)) return;
     const text = diceLine(raw);
     if (!text) return;
     const charId = raw.charId && canManageChar(raw.charId) ? raw.charId : '';
     sendChat(text, { kind: 'dice', id: 'd' + String(raw.id || Date.now()).replace(/[^\w-]/g, '').slice(0, 40), charId, charName: raw.charName || CLOUD.currentUser });
   };

  const clearDeckMarks = () => {
    mount.querySelectorAll('.map-deck-card.drop,.map-deck-card.drop-before,.map-deck-card.drop-after,.map-fld-row.drop-into,.map-fld-row.drop-before,.map-fld-row.drop-after,.map-sec.drop-into,.map-gal-fld.drop-into,.map-gal-fld.drop-before,.map-gal-fld.drop-after').forEach((el) => {
      el.classList.remove('drop', 'drop-before', 'drop-after', 'drop-into');
    });
  };
  mount.addEventListener('dragover', (e) => {
    const dk = M.deckDrag;
    if (dk?.kind === 'gallery' && canControl()) {
      const galFld = e.target.closest('.map-gal-fld[data-gal-folder-drop]');
      if (galFld) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        if (!galFld.classList.contains('drop-into')) { clearDeckMarks(); galFld.classList.add('drop-into'); }
        return;
      }
      if (e.target.closest('#mapStage')) {
        clearDeckMarks();
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        return;
      }
      clearDeckMarks();
      return;
    }
    if (dk?.kind === 'gal-folder' && canControl()) {
      const galFld = e.target.closest('.map-gal-fld[data-gal-folder-drop]');
      if (galFld) {
        const fid = galFld.dataset.galFolderDrop;
        if (fid === dk.id || (fid && isFolderDescendant(galleryFoldersList(), fid, dk.id))) {
          clearDeckMarks();
          return;
        }
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        let cls = 'drop-into';
        if (fid) {
          const rect = galFld.getBoundingClientRect();
          const rel = (e.clientY - rect.top) / Math.max(1, rect.height);
          if (rel < 0.25) cls = 'drop-before';
          else if (rel > 0.75) cls = 'drop-after';
        }
        if (!galFld.classList.contains(cls)) { clearDeckMarks(); galFld.classList.add(cls); }
        return;
      }
      clearDeckMarks();
      return;
    }
    if (dk?.kind === 'map-card') {
      const fldRow = e.target.closest('.map-fld-row[data-folder-drop]');
      if (fldRow) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        if (!fldRow.classList.contains('drop-into')) { clearDeckMarks(); fldRow.classList.add('drop-into'); }
        return;
      }
      const card = e.target.closest('.map-deck-card[data-id]');
      if (card && card.dataset.id !== dk.id) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        const rect = card.getBoundingClientRect();
        const cls = e.clientX >= rect.left + rect.width / 2 ? 'drop-after' : 'drop-before';
        if (!card.classList.contains(cls)) { clearDeckMarks(); card.classList.add(cls); }
        return;
      }
      clearDeckMarks();
      return;
    }
    if (dk?.kind === 'map-folder') {
      const fldRow = e.target.closest('.map-fld-row[data-folder-drop]');
      if (fldRow) {
        const fid = fldRow.dataset.folderDrop;
        if (fid === dk.id || (fid && isFolderDescendant(mapFoldersList(), fid, dk.id))) {
          clearDeckMarks();
          return;
        }
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        let cls = 'drop-into';
        if (fid) {
          const rect = fldRow.getBoundingClientRect();
          const rel = (e.clientY - rect.top) / Math.max(1, rect.height);
          if (rel < 0.25) cls = 'drop-before';
          else if (rel > 0.75) cls = 'drop-after';
        }
        if (!fldRow.classList.contains(cls)) { clearDeckMarks(); fldRow.classList.add(cls); }
        return;
      }
      clearDeckMarks();
      return;
    }
    if ((dk?.kind === 'token' || dk?.kind === 'actor' || dk?.kind === 'handout' || dk?.kind === 'sec-folder') && canControl()) {
      const sec = e.target.closest('.map-sec[data-sec-drop]');
      if (sec && (dk.kind !== 'sec-folder' || sec.dataset.secDrop !== dk.id)) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        if (!sec.classList.contains('drop-into')) { clearDeckMarks(); sec.classList.add('drop-into'); }
        return;
      }
    }
    const card = e.target.closest('.map-deck-card[data-id]');
    if (card) {
      e.preventDefault();
      if (!card.classList.contains('drop')) { clearDeckMarks(); card.classList.add('drop'); }
      return;
    }
    clearDeckMarks();
    if (e.target.closest('#mapStage') || [...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault();
  });
  mount.addEventListener('pointermove', (e) => { if (!gesture && e.target.closest('#mapStage')) M.pointer = eventToWorld(e); });
  mount.addEventListener('drop', (e) => {
    if ([...(e.dataTransfer?.types || [])].includes('application/x-map-token')) return;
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
  mount.addEventListener('dragstart', (e) => {
    if (e.target.closest('input,textarea,select,.map-tok-gear,.map-fld-act,.map-fld-exp,.map-sheet,.map-jrn-act-btn,.map-jrn-ico-btn,.map-jrn-toggle,.map-jrn-name-btn')) { e.preventDefault(); return; }
    const row = e.target.closest('[data-drag-kind]');
    if (!row || row.getAttribute('draggable') === 'false') { e.preventDefault(); return; }
    const payload = { id: row.dataset.id || row.dataset.dragId || '', label: row.dataset.label || '', kind: row.dataset.dragKind, imgId: row.dataset.img || '', secKey: row.dataset.secKey || '' };
    M.deckDrag = ['map-card', 'map-folder', 'gal-folder', 'player', 'players-all', 'token', 'actor', 'handout', 'sec-folder', 'gallery'].includes(payload.kind) ? { kind: payload.kind, id: payload.id, secKey: payload.secKey } : null;
    e.dataTransfer.setData('application/x-map-token', JSON.stringify(payload));
    try { e.dataTransfer.setData('text/plain', payload.id || payload.label || 'map'); } catch (err) {}
    e.dataTransfer.effectAllowed = ['map-card', 'map-folder', 'gal-folder', 'handout', 'sec-folder'].includes(payload.kind) ? 'move' : 'copyMove';
    if (['map-card', 'map-folder', 'gal-folder', 'token', 'actor', 'handout', 'sec-folder', 'gallery'].includes(payload.kind)) row.classList.add('dragging');
  });
  mount.addEventListener('dragend', () => {
    M.deckDrag = null;
    clearDeckMarks();
    mount.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'));
  });
  mount.addEventListener('drop', async (e) => {
    const raw = e.dataTransfer?.getData('application/x-map-token');
    const galFldDrop = e.target.closest('.map-gal-fld[data-gal-folder-drop]');
    if (galFldDrop && raw && canControl()) {
      let dropped = null;
      try { dropped = JSON.parse(raw); } catch (err) { dropped = null; }
      if (dropped && dropped.kind === 'gallery' && dropped.id) {
        e.preventDefault();
        e.stopPropagation();
        clearDeckMarks();
        M.deckDrag = null;
        moveGalleryToFolder(dropped.id, galFldDrop.dataset.galFolderDrop);
        return;
      }
      if (dropped && dropped.kind === 'gal-folder' && dropped.id) {
        const fid = galFldDrop.dataset.galFolderDrop;
        let mode = 'into';
        if (fid) {
          const rect = galFldDrop.getBoundingClientRect();
          const rel = (e.clientY - rect.top) / Math.max(1, rect.height);
          if (rel < 0.25) mode = 'before';
          else if (rel > 0.75) mode = 'after';
        }
        e.preventDefault();
        e.stopPropagation();
        clearDeckMarks();
        M.deckDrag = null;
        reorderOrNestGalleryFolder(dropped.id, fid, mode);
        return;
      }
    }
    const secDrop = e.target.closest('.map-sec[data-sec-drop]');
    if (secDrop && raw && canControl()) {
      let dropped = null;
      try { dropped = JSON.parse(raw); } catch (err) { dropped = null; }
      if (dropped && (dropped.kind === 'token' || dropped.kind === 'actor' || dropped.kind === 'handout')) {
        const key = dropped.secKey || `${dropped.kind === 'actor' ? 'actor' : (dropped.kind === 'handout' ? 'handout' : 'char')}:${dropped.id}`;
        e.preventDefault();
        e.stopPropagation();
        clearDeckMarks();
        M.deckDrag = null;
        moveTokenToSection(key, secDrop.dataset.secDrop);
        return;
      }
      if (dropped && dropped.kind === 'sec-folder' && dropped.id) {
        e.preventDefault();
        e.stopPropagation();
        clearDeckMarks();
        M.deckDrag = null;
        nestSectionFolder(dropped.id, secDrop.dataset.secDrop);
        return;
      }
    }
    const fldRow = e.target.closest('.map-fld-row[data-folder-drop]');
    const card = e.target.closest('.map-deck-card[data-id]');
    if ((fldRow || card) && raw) {
      let dropped = null;
      try { dropped = JSON.parse(raw); } catch (err) { dropped = null; }
      if (dropped && ['map-card', 'map-folder', 'player', 'players-all'].includes(dropped.kind)) {
        e.preventDefault();
        e.stopPropagation();
        M.deckDropped = true;
        setTimeout(() => { M.deckDropped = false; }, 0);
        if (dropped.kind === 'map-card') {
          if (fldRow) {
            clearDeckMarks();
            M.deckDrag = null;
            moveMapToFolder(dropped.id, fldRow.dataset.folderDrop);
          } else if (card && card.dataset.id !== dropped.id) {
            const rect = card.getBoundingClientRect();
            const after = e.clientX >= rect.left + rect.width / 2;
            clearDeckMarks();
            M.deckDrag = null;
            reorderMapCard(dropped.id, card.dataset.id, after);
          }
          return;
        }
        if (dropped.kind === 'map-folder' && fldRow) {
          const fid = fldRow.dataset.folderDrop;
          let mode = 'into';
          if (fid) {
            const rect = fldRow.getBoundingClientRect();
            const rel = (e.clientY - rect.top) / Math.max(1, rect.height);
            if (rel < 0.25) mode = 'before';
            else if (rel > 0.75) mode = 'after';
          }
          clearDeckMarks();
          M.deckDrag = null;
          reorderOrNestFolder(dropped.id, fid, mode);
          return;
        }
        if (card) {
          clearDeckMarks();
          M.deckDrag = null;
          if (dropped.kind === 'players-all') assignEveryone(card.dataset.id);
          else if (dropped.kind === 'player') assignUser(dropped.id, card.dataset.id);
          return;
        }
      }
    }
    clearDeckMarks();
    M.deckDrag = null;
    if (!raw || !e.target.closest('#mapStage')) return;
    e.preventDefault();
    e.stopPropagation();
    let data = null;
    try { data = JSON.parse(raw); } catch (err) { return; }
    const at = eventToWorld(e);
    if (data.kind === 'gallery') {
      if (data.id && !M.images.has(data.id)) {
        const loaded = await post({ action: 'image', imgId: data.id });
        if (loaded?.ok) M.images.set(data.id, loaded.dataUrl);
      }
      const url = M.images.get(data.id) || '';
      const dim = url ? await measureUrl(url) : { w: 256, h: 256 };
      const long = Math.max(dim.w, dim.h, 1);
      const scale = Math.min(1, (6 * CELL) / long);
      const w = Math.max(32, Math.round(dim.w * scale));
      const h = Math.max(32, Math.round(dim.h * scale));
      M.place = { kind: 'image', imgId: data.id, w, h, natW: dim.w, natH: dim.h };
      placeImage(at);
      return;
    }
    if (data.kind !== 'token' && data.kind !== 'actor') return;
    if (!canControl()) {
      const ok = data.kind === 'actor' ? canUserControlActor(data.id) : canUserControlChar(data.id);
      if (!ok) { toast('Keine Kontrolle über dieses Token.'); return; }
    }
    const actor = data.kind === 'actor' ? (M.index?.actors || []).find((a) => a.id === data.id) : null;
    const imgId = actor?.imgId || data.imgId || '';
    if (imgId && !M.images.has(imgId)) {
      const loaded = await post({ action: 'image', imgId });
      if (loaded?.ok) M.images.set(imgId, loaded.dataUrl);
    }
    placeToken(data.kind === 'actor' ? '' : data.id, data.label, at, { actorId: actor?.id || '', imgId });
  });
  // Mobile & Touch Drag-and-Drop für Tokens (zwischen Abschnitten und auf die Karte)
  let touchDrag = null;
  const finishTouchDrag = async (e, cancelled = false) => {
    if (!touchDrag) return;
    const td = touchDrag;
    touchDrag = null;
    td.ghost?.remove();
    td.row?.classList.remove('dragging');
    clearDeckMarks();
    if (cancelled || !td.moved) return;
    const targetEl = document.elementFromPoint(e.clientX, e.clientY);
    const secDrop = targetEl?.closest?.('.map-sec[data-sec-drop]');
    if (secDrop && canControl() && td.secKey) {
      moveTokenToSection(td.secKey, secDrop.dataset.secDrop);
      return;
    }
    if (targetEl?.closest?.('#mapStage')) {
      if (!canControl()) {
        const ok = td.kind === 'actor' ? canUserControlActor(td.id) : canUserControlChar(td.id);
        if (!ok) { toast('Keine Kontrolle über dieses Token.'); return; }
      }
      const at = eventToWorld(e);
      const actor = td.kind === 'actor' ? (M.index?.actors || []).find((a) => a.id === td.id) : null;
      const imgId = actor?.imgId || td.imgId || '';
      if (imgId && !M.images.has(imgId)) {
        const loaded = await post({ action: 'image', imgId });
        if (loaded?.ok) M.images.set(imgId, loaded.dataUrl);
      }
      placeToken(td.kind === 'actor' ? '' : td.id, td.label, at, { actorId: actor?.id || '', imgId });
    }
  };
  mount.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    const grip = e.target.closest('[data-touch-drag]');
    if (!grip) return;
    const row = grip.closest('.map-row[data-drag-kind], .map-jrn-row[data-drag-kind]');
    if (!row || row.getAttribute('draggable') === 'false') return;
    const kind = row.dataset.dragKind;
    if (kind !== 'token' && kind !== 'actor') return;
    e.preventDefault();
    try { grip.setPointerCapture(e.pointerId); } catch (err) {}
    const ghost = document.createElement('div');
    ghost.className = 'map-touch-ghost';
    ghost.textContent = row.dataset.label || 'Token';
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
    document.body.appendChild(ghost);
    row.classList.add('dragging');
    touchDrag = {
      pointerId: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      moved: false,
      row,
      ghost,
      id: row.dataset.id,
      kind,
      label: row.dataset.label || '',
      imgId: row.dataset.img || '',
      secKey: row.dataset.secKey || `${kind === 'actor' ? 'actor' : 'char'}:${row.dataset.id}`
    };
  });
  mount.addEventListener('pointermove', (e) => {
    if (!touchDrag || e.pointerId !== touchDrag.pointerId) return;
    e.preventDefault();
    if (!touchDrag.moved && Math.hypot(e.clientX - touchDrag.sx, e.clientY - touchDrag.sy) > 8) touchDrag.moved = true;
    if (touchDrag.ghost) {
      touchDrag.ghost.style.left = e.clientX + 'px';
      touchDrag.ghost.style.top = e.clientY + 'px';
    }
    const targetEl = document.elementFromPoint(e.clientX, e.clientY);
    const secDrop = canControl() ? targetEl?.closest?.('.map-sec[data-sec-drop]') : null;
    clearDeckMarks();
    if (secDrop) secDrop.classList.add('drop-into');
    // Automatisches Scrollen der Seitenleiste beim Ziehen an oberen/unteren Rand
    const body = $('mapSideBody');
    if (body) {
      const rect = body.getBoundingClientRect();
      if (e.clientY < rect.top + 36) body.scrollTop -= 12;
      else if (e.clientY > rect.bottom - 36) body.scrollTop += 12;
    }
  });
  mount.addEventListener('pointerup', (e) => { if (touchDrag && e.pointerId === touchDrag.pointerId) finishTouchDrag(e, false); });
  mount.addEventListener('pointercancel', (e) => { if (touchDrag && e.pointerId === touchDrag.pointerId) finishTouchDrag(e, true); });
  mount.addEventListener('contextmenu', (e) => {
    if (Date.now() < (M.suppressCtxUntil || 0)) { e.preventDefault(); return; }
    if (gesture?.type === 'measure') {
      e.preventDefault();
      if (M.measureMode === 'line' && !gesture.rightDown && Date.now() - (gesture.lastAnchorAt || 0) > 150) {
        anchorMeasureWaypoint(eventToWorld(e), e.altKey);
      }
      return;
    }
    if ((M.poly || M.fowPoly) && e.target.closest('#mapStage')) { e.preventDefault(); return; }
    if (M.tool === 'measure' && M.measureMode === 'line' && e.target.closest('#mapStage')) {
      e.preventDefault();
      anchorMeasureWaypoint(eventToWorld(e), e.altKey);
      return;
    }
    if (!e.target.closest('#mapStage')) return;
    e.preventDefault();
    M.stageFocused = true;
    if (M.layer === 'walls' && canControl() && fowModeNow() === 'dynamic') {
      const hitW = hitWallAt(eventToWorld(e));
      const menu = $('mapMenu');
      if (!hitW || !menu) return;
      M.selectedWallId = hitW.obj.id;
      syncWallsDom();
      M.menuAt = eventToWorld(e);
      menu.hidden = false;
      parkFloat(menu);
      menu.innerHTML = `<h3>Wand</h3><button type="button" data-map="del-wall" data-id="${esc(hitW.obj.id)}">Wand löschen</button>`;
      anchorMenu();
      return;
    }
    const hit = hitAt(eventToWorld(e));
    const menu = $('mapMenu');
    if (!hit || !menu) return;
    if (hit.kind === 'token' && !canControlToken(hit.obj)) return;
    if ((M.sel || []).includes(hit.obj.id)) {
      M.sel = expandGroupIds(M.sel, hit.layer);
    } else {
      M.sel = expandGroupIds([hit.obj.id], hit.layer);
    }
    M.selectedId = hit.obj.id;
    syncMask();
    syncPop();
    const selHits = M.sel.map((id) => findObj(hit.layer, id)).filter(Boolean);
    const sameGroup = selHits.length >= 2 && Boolean(selHits[0]?.obj?.groupId) && selHits.every((h) => h.obj.groupId === selHits[0].obj.groupId);
    const canGroup = selHits.length >= 2 && !sameGroup;
    const canUngroup = selHits.some((h) => Boolean(h.obj.groupId));
    M.menuAt = eventToWorld(e);
    menu.hidden = false;
    parkFloat(menu);
    anchorMenu();
    const layers = canControl() ? [['play', 'Token'], ['map', 'Map'], ['gm', 'GM']] : [['play', 'Token']];
    menu.innerHTML = `<h3>Layer</h3>${layers.map(([id, label]) => `<button type="button" data-map="layer-set" data-id="${esc(hit.obj.id)}" data-from="${hit.layer}" data-layer="${id}" ${id === hit.layer ? 'disabled' : ''}>${label}</button>`).join('')}<h3>Reihenfolge</h3><button type="button" data-map="z-front" data-id="${esc(hit.obj.id)}" data-layer="${hit.layer}">Nach vorne</button><button type="button" data-map="z-back" data-id="${esc(hit.obj.id)}" data-layer="${hit.layer}">Nach hinten</button><h3>Gruppe</h3><button type="button" data-map="group-sel" ${canGroup ? '' : 'disabled'}>Gruppieren</button><button type="button" data-map="ungroup-sel" ${canUngroup ? '' : 'disabled'}>Auflösen</button><h3>Objekt</h3><button type="button" data-map="del" data-id="${esc(hit.obj.id)}" data-layer="${hit.layer}">Löschen</button>`;
    anchorMenu();
  });
  mount.addEventListener('dblclick', (e) => {
    if (e.target.closest('[data-map="deck-resize"]') && canControl()) {
      M.deckHeight = 0;
      try { localStorage.removeItem('mapDeckHeight'); } catch (err) { warnCatch('Deck-Höhe löschen', err); }
      applyDeckHeight();
      return;
    }
    if (!e.target.closest('#mapStage') || (M.tool !== 'select' && M.tool !== 'text')) return;
    const hit = hitAt(eventToWorld(e));
    if (!hit || hit.kind !== 'text') return;
    beginTextEdit(hit.obj.id, { keepTool: M.tool === 'text' });
  });

  mount.addEventListener('focusout', (e) => {
    if (!e.target.classList?.contains('map-text-edit')) return;
    const hit = findObj(e.target.dataset.layer, e.target.dataset.id);
    if (!hit) { M.editText = ''; return; }
    hit.obj.text = e.target.value;
    const dim = measureTextBox(hit.obj, e.target.value);
    hit.obj.w = dim.w;
    hit.obj.h = dim.h;
    syncTextElLive(hit.obj);
    const keepForOpt = Boolean(e.relatedTarget?.closest?.('#mapOpt, #mapToolChrome') || (M.optTextKeepUntil && Date.now() < M.optTextKeepUntil));
    if (keepForOpt) return;
    finishTextEdit();
  });
  mount.addEventListener('change', onChange);
  mount.addEventListener('change', (e) => {
    if (e.target.id === 'mapFile') { onFile(e.target.files?.[0]); e.target.value = ''; return; }
    if (e.target.id === 'mapImport') {
      const files = Array.from(e.target.files || []);
      const append = e.target.dataset.append === '1';
      e.target.dataset.append = '0';
      if (files.length) loadMapImportFiles(files, { append });
      e.target.value = '';
      return;
    }
    if (e.target.dataset?.map === 'map-import-folder') {
      M.mapImportTargetFolder = String(e.target.value || '');
      return;
    }
  });
  mount.addEventListener('dragover', (e) => {
    const dz = e.target?.closest?.('[data-map-import-dropzone]');
    if (!dz) return;
    e.preventDefault();
    dz.classList.add('is-over');
  });
  mount.addEventListener('dragleave', (e) => {
    const dz = e.target?.closest?.('[data-map-import-dropzone]');
    if (!dz) return;
    if (!dz.contains(e.relatedTarget)) dz.classList.remove('is-over');
  });
  mount.addEventListener('drop', (e) => {
    const dz = e.target?.closest?.('[data-map-import-dropzone]');
    if (!dz) return;
    e.preventDefault();
    dz.classList.remove('is-over');
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length) importMapFiles(files);
  });
  mount.addEventListener('input', (e) => {
    if (e.target.dataset?.mapImpName) {
      const lid = e.target.dataset.mapImpName;
      const hit = (M.mapImportItems || []).find((it) => it && it.localId === lid);
      if (hit) hit.name = e.target.value;
      return;
    }
    if (e.target.classList?.contains('map-text-edit')) {
      const hit = findObj(e.target.dataset.layer, e.target.dataset.id);
      if (!hit || hit.kind !== 'text') return;
      hit.obj.text = e.target.value;
      const dim = measureTextBox(hit.obj, e.target.value);
      hit.obj.w = dim.w;
      hit.obj.h = dim.h;
      syncTextElLive(hit.obj);
      syncMask();
      return;
    }
    if (e.target.id === 'mapFont') {
      const raw = toInt(e.target.value, 0);
      if (raw >= 10 && raw <= 96) {
        const editIds = optEditIds(e.target);
        if (editIds) {
          applyStyleToSelected(['text'], (h) => { h.obj.size = raw; }, { commitNow: false, rechrome: false, explicitIds: editIds });
        } else {
          M.font = raw;
        }
      }
      return;
    }
    if (e.target.dataset?.map === 'fow-gm-alpha' || e.target.dataset?.map === 'fow-gm-alpha-num') {
      if (!canControl()) return;
      const raw = Number(e.target.value);
      if (!Number.isFinite(raw)) return;
      const pct = clamp(Math.round(raw), 10, 100);
      M.fowGmAlpha = pct / 100;
      writeMapUi('fowGmAlpha', M.fowGmAlpha);
      if (e.target.dataset.map === 'fow-gm-alpha-num') {
        mount?.querySelectorAll('input[data-map="fow-gm-alpha"]').forEach((inp) => { inp.value = String(pct); });
      } else {
        const lbl = $('mapFowGmVal');
        if (lbl) { if (lbl.tagName === 'INPUT') lbl.value = String(pct); else lbl.textContent = `${pct}%`; }
      }
      renderFowAndVisibility({ stampExplored: false });
      return;
    }
    if (e.target.dataset?.map === 'fow-dim' || e.target.dataset?.map === 'fow-dim-num') {
      if (!canControl() || !M.scene?.settings) return;
      const raw = Number(e.target.value);
      if (!Number.isFinite(raw)) return;
      const pct = clamp(Math.round(raw), 10, 95);
      M.scene.settings.fowDimOpacity = pct / 100;
      mount?.querySelectorAll('input[data-map="fow-dim"]').forEach((inp) => {
        if (inp !== e.target) inp.value = String(pct);
      });
      if (e.target.dataset.map === 'fow-dim') {
        const l1 = $('mapFowDimVal');
        if (l1) { if (l1.tagName === 'INPUT') l1.value = String(pct); else l1.textContent = `${pct}%`; }
      }
      const l2 = $('mapFowDimSetVal');
      if (l2) l2.textContent = `${pct}%`;
      renderFowAndVisibility({ stampExplored: false });
      return;
    }
    if (e.target.dataset?.map === 'deck-thumb-size') {
      const sz = clamp(Math.round(toInt(e.target.value, 168) / 10) * 10, 100, 260);
      M.deckThumbSize = sz;
      safeStorageSet('mapDeckThumbSize', String(sz));
      const grid = $('mapDeck')?.querySelector('.map-deck-grid');
      if (grid) {
        grid.style.setProperty('--deck-card-w', sz + 'px');
        grid.classList.toggle('compact-cards', sz <= 125);
      }
      return;
    }
    if (e.target.dataset?.map === 'measure-width') {
      const mw = clamp(Math.round((Number(e.target.value) || 4) * 2) / 2, 1, 12);
      M.measureWidth = mw;
      safeStorageSet('mapMeasureWidth', String(mw));
      writeMapUi('measureWidth', mw);
      const lbl = $('mapMeasureWVal');
      if (lbl) lbl.textContent = String(mw).replace('.', ',');
      const own = M.rulers.get(LIVE_TAB_ID);
      if (own) setOwnRuler(own.points, { sticky: own.sticky, immediate: true });
      return;
    }
    if (e.target.dataset?.map === 'measure-transparency') {
      const mt = clamp(Math.round(Number(e.target.value)), 0, 90);
      M.measureTransparency = Number.isFinite(mt) ? mt : 45;
      safeStorageSet('mapMeasureTransparency', String(M.measureTransparency));
      writeMapUi('measureTransparency', M.measureTransparency);
      const lbl = $('mapMeasureTranspVal');
      if (lbl) lbl.textContent = `${M.measureTransparency}%`;
      const own = M.rulers.get(LIVE_TAB_ID);
      if (own) setOwnRuler(own.points, { sticky: own.sticky, immediate: true });
      return;
    }
    if (e.target.dataset?.map === 'opacity') {
      const op = clamp(Math.round(toInt(e.target.value, 100)) / 100, 0.05, 1);
      const lbl = $('mapOpacityVal');
      if (lbl) lbl.textContent = `${Math.round(op * 100)}%`;
      const editIds = optEditIds(e.target);
      if (editIds) {
        applyStyleToSelected(['shape', 'text', 'stroke'], (h) => { h.obj.opacity = op; }, { commitNow: false, rechrome: false, explicitIds: editIds });
      } else {
        M.opacity = op;
      }
      return;
    }
    if (e.target.dataset?.map === 'color-pick' && hexOk(e.target.value)) {
      const val = e.target.value;
      const opt = e.target.closest('#mapOpt');
      const hexInp = opt?.querySelector('[data-map="color-hex"]');
      if (hexInp) hexInp.value = val;
      const clearChk = opt?.querySelector('[data-map="stroke-clear"]');
      if (clearChk) clearChk.checked = false;
      const editIds = optEditIds(e.target);
      if (editIds) {
        rememberColor(val);
        applyStyleToSelected(['shape', 'text', 'stroke'], (h) => { h.obj.color = val; }, { commitNow: false, rechrome: false, explicitIds: editIds });
      } else if (M.tool === 'measure') {
        M.measureColor = val.toLowerCase();
        const own = M.rulers.get(LIVE_TAB_ID);
        if (own) {
          own.color = M.measureColor;
          renderAllRulers();
          emitOwnRulerLive(own, { immediate: false });
        }
      } else {
        rememberColor(val);
      }
      return;
    }
    if (e.target.dataset?.map === 'fill' && hexOk(e.target.value)) {
      const val = e.target.value;
      M.fill = val;
      const opt = e.target.closest('#mapOpt');
      const hexInp = opt?.querySelector('[data-map="fill-hex"]');
      if (hexInp) hexInp.value = val;
      const clearChk = opt?.querySelector('[data-map="fill-clear"]');
      if (clearChk) clearChk.checked = false;
      const editIds = optEditIds(e.target);
      if (editIds) {
        applyStyleToSelected(['shape'], (h) => { h.obj.fill = val; }, { commitNow: false, rechrome: false, explicitIds: editIds });
      }
      return;
    }
    if (e.target.dataset?.map === 'text-bg-pick' && hexOk(e.target.value)) {
      const val = e.target.value;
      M.textBg = val;
      const opt = e.target.closest('#mapOpt');
      const hexInp = opt?.querySelector('[data-map="text-bg-hex"]');
      if (hexInp) hexInp.value = val;
      const editIds = optEditIds(e.target);
      if (editIds) {
        applyStyleToSelected(['text'], (h) => { h.obj.bgColor = val; }, { commitNow: false, rechrome: false, explicitIds: editIds });
      }
      return;
    }
    if (e.target.id !== 'mapZoom') return;
    const box = stageBox();
    if (!box || !M.cam.s) return;
    zoomAt(box.left + box.width / 2, box.top + box.height / 2, (toInt(e.target.value, 100) / 100) / M.cam.s);
  });
  document.addEventListener('pointerdown', (e) => {
    if (M.galDlg) {
      const gdlg = $('mapGalDlg');
      if (gdlg && !gdlg.hidden && !e.target?.closest?.('#mapGalDlg,[data-map="gal-opts"]')) {
        const active = document.activeElement;
        if (active && gdlg.contains(active) && typeof active.blur === 'function') active.blur();
        M.galDlg = null;
        M.gearDismissedAt = Date.now();
        fillGalDlg();
        const side = $('mapSide');
        if (side) side.dataset.sig = '';
        fillSide();
      }
    }
    if (M.tokOpt) {
      const tdlg = $('mapTokOptDlg');
      if (tdlg && !tdlg.hidden && !e.target?.closest?.('#mapTokOptDlg,[data-map="tok-opts"]')) {
        const active = document.activeElement;
        if (active && tdlg.contains(active) && typeof active.blur === 'function') active.blur();
        M.tokOpt = null;
        M.actorDelArm = '';
        M.gearDismissedAt = Date.now();
        fillTokOptDlg();
        const side = $('mapSide');
        if (side) side.dataset.sig = '';
        fillSide();
      }
    }
    if (M.presenceOpen && !e.target?.closest?.('#mapPresence')) {
      M.presenceOpen = false;
      fillPresence();
    }
    if (M.markerDlg) {
      const mdlg = $('mapMarkerDlg');
      if (mdlg && !mdlg.hidden && !e.target?.closest?.('#mapMarkerDlg,[data-map="markers"]')) {
        M.markerDlg = null;
        M.gearDismissedAt = Date.now();
        fillMarkerDlg();
      }
    }
    if (!M.deckGear) return;
    const dlg = $('mapGearDlg');
    if (!dlg || dlg.hidden) return;
    if (e.target?.closest?.('#mapGearDlg,[data-map="deck-gear"]')) return;
    const active = document.activeElement;
    if (active && dlg.contains(active) && typeof active.blur === 'function') active.blur();
    M.deckGear = '';
    M.gearDismissedAt = Date.now();
    fillGear();
    fillDeck();
  }, true);
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    M.shiftDown = false;
    M.altDown = false;
    flushArrowNav();
    if (gesture?.type === 'drag') finishPointer({ pointerId: gesture.pointerId, type: 'pointercancel', altKey: false });
  });
  window.addEventListener('resize', () => { if (M.deckOpen) applyDeckHeight(); });
  document.addEventListener('fullscreenchange', () => {
    if (M.optsOpen && $('mapSide')) {
      $('mapSide').dataset.sig = '';
      fillSide();
    }
  });
  if (!localMapBc && typeof BroadcastChannel === 'function') {
    try {
      localMapBc = new BroadcastChannel('scherbensturm_map_local_v1');
      localMapBc.onmessage = (ev) => { if (ev?.data) onLive(ev.data); };
    } catch (e) { localMapBc = null; }
  }
  offLive = onLiveMapEvent(onLive);
  armMapTimers();
}
function armMapTimers() {
  clearInterval(pollTimer);
  clearInterval(listTimer);
  clearInterval(chatTimer);
  clearInterval(presenceTimer);
  clearInterval(presenceCleanTimer);
  clearInterval(ephemeralTimer);
  pollTimer = 0;
  listTimer = 0;
  chatTimer = 0;
  presenceTimer = 0;
  presenceCleanTimer = 0;
  ephemeralTimer = 0;
  if (M.offline) return;
  pollTimer = setInterval(() => { if (!document.hidden && !gesture) reload({ quiet: true }); }, 6000);
  listTimer = setInterval(() => { if (!document.hidden) fetchLobbyList(true).then(refreshBars); }, 25000);
  chatTimer = setInterval(() => { if (M.sideTab === 'chat' && document.visibilityState === 'visible') loadChat(); }, 3000);
  ephemeralPollTick = 0;
  ephemeralTimer = setInterval(() => {
    if (document.hidden) return;
    ephemeralPollTick += 1;
    const rtc = getRtcStats();
    const hasActivity = countRemotePresenceTabs() > 0 || M.rulers.size > 0 || remoteStrokes.size > 0;
    if (!hasActivity && ephemeralPollTick % 4 !== 0) return;
    if (rtc.allCovered && ephemeralPollTick % 3 !== 0) return;
    pollMapEphemeral();
  }, 1500);
  sendMapPresence('ping');
  presenceTimer = setInterval(() => { if (!document.hidden) sendMapPresence('ping'); }, 15000);
  presenceCleanTimer = setInterval(() => { fillPresence(); renderAllRulers(); pruneRemoteStrokes(); }, 5000);
  if (!presenceBound) {
    presenceBound = true;
    const leaveNow = () => {
      destroyMapRtc({ sendBye: true });
      sendMapPresence('leave', { keepalive: true });
    };
    window.addEventListener('pagehide', leaveNow);
    window.addEventListener('beforeunload', leaveNow);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        sendMapPresence('ping');
        fetchLobbyList(true).then(refreshBars);
        pollMapEphemeral();
        syncMapRtcRoom();
        loadWatchState({ quiet: true });
      }
    });
  }
}

function ensureCss() {
  if ($('mapCss')) return;
  const link = document.createElement('link');
  link.id = 'mapCss';
  link.rel = 'stylesheet';
  link.href = './css/map.css';
  document.head.appendChild(link);
}

 function loadMapPrefs() {
   M.color = '#000000';
   M.lastObjColor = '#000000';
   const savedPcol = readLocalPlayerColor(M.campId);
   M.playerColor = hexOk(savedPcol) ? savedPcol : '#f43f5e';
   const scheme = readMapUi('scheme', '');
   if (scheme) applyScheme(scheme);
   const savedMw = readMapUi('measureWidth', '');
   if (savedMw !== '' && Number.isFinite(Number(savedMw))) {
     M.measureWidth = clamp(Math.round(Number(savedMw) * 2) / 2, 1, 12);
   }
   const savedMt = readMapUi('measureTransparency', '');
   if (savedMt !== '' && Number.isFinite(Number(savedMt))) {
     M.measureTransparency = clamp(Math.round(Number(savedMt)), 0, 90);
   }
   const savedSnap = readMapUi('measureSnap', '');
   if (['center', 'corner', 'none'].includes(savedSnap)) M.measureSnap = savedSnap;
   const savedFade = readMapUi('measureFade', '');
   if (['instant', 'linger'].includes(savedFade)) M.measureFade = savedFade;
   const savedTokMove = readMapUi('measureTokenMove', '');
   if (savedTokMove === '1' || savedTokMove === '0') M.measureTokenMove = savedTokMove === '1';
   const savedBroadcast = readMapUi('measureBroadcast', '');
   if (savedBroadcast === '1' || savedBroadcast === '0') M.measureBroadcast = savedBroadcast === '1';
   const savedGmAlpha = readMapUi('fowGmAlpha', '');
   if (savedGmAlpha !== '' && Number.isFinite(Number(savedGmAlpha))) {
     M.fowGmAlpha = clamp(Number(savedGmAlpha), 0.1, 1);
   }
   const galSort = mapPref('galSort');
   if (['date-desc', 'date-asc', 'name-asc', 'name-desc'].includes(galSort)) M.galSort = galSort;
   M.speaker = readMapUi('speaker', chatSpeakers()[0]?.id || '');
 }
 export async function bootMap(params) {
  if (mapCompactLayout()) {
    M.charsOpen = false;
  }
  ensureCss();
  liftFloats();
  loadCustomIconsCache();
  loadTokenMarkersCache();
  document.body.classList.add('map-mode');
  setPageFavicon('map');
  const editor = params.get('editor') === '1' || params.get('offline') === '1';
  const rawPv = !editor ? String(params.get('playerView') || '').trim() : '';
  if (rawPv && rawPv !== '0' && rawPv.toLowerCase() !== 'false') {
    M.playerView = true;
    M.playerViewTarget = (rawPv === '1' || rawPv.toLowerCase() === 'all' || rawPv === '__all__' || rawPv.toLowerCase() === 'true') ? '__all__' : low(rawPv);
    M.charsOpen = false;
  } else {
    M.playerView = false;
    M.playerViewTarget = '__all__';
  }
  syncBetaDocumentTitle(editor ? 'Karten-Editor – Scherbensturm' : (M.playerView ? 'Spieleransicht – Karte – Scherbensturm' : 'Karte – Scherbensturm'));
  mount = document.createElement('div');
  mount.id = 'mapApp';
  mount.className = editor ? 'map-app map-editor' : 'map-app';
  document.body.appendChild(mount);
  mount.innerHTML = `<div class="map-empty"><p>${editor ? 'Lade Editor…' : 'Lade Karte…'}</p></div>`;
  try {
    if (editor) {
      M.offline = true;
      M.role = 'gm';
      M.campId = 'offline';
      bind();
      loadMapPrefs();
      await reload({ fitCam: true });
      syncMapDocTitle();
      return;
    }
    if (!CLOUD.currentUser && !CLOUD.isAdmin) {
      mount.innerHTML = deniedHtml('Melde dich in der Lobby an, dann öffne die Karte erneut.');
      return;
    }
    const refreshIconsBg = () => {
      Promise.allSettled([fetchCustomIcons(false), fetchTokenMarkers(false)]).then(() => {
        if (M.scene) refreshBars();
      });
    };
    const refreshLobbyBg = () => {
      fetchLobbyList(true).then(() => {
        if (M.live) {
          fillWorld();
          fillSide();
          fillDeck();
          fillPresence();
          refreshBars();
        }
      }).catch(() => {});
    };
    const asked = String(params.get('camp') || '').trim();
    let camps = accessibleCamps();
    if (!asked || !camps.some((c) => c.id === asked)) {
      await syncCloudRegistry(false);
      camps = accessibleCamps();
    }
    if (asked && !camps.some((c) => c.id === asked)) {
      mount.innerHTML = deniedHtml('Kein Zugriff auf diese Kampagne.');
      return;
    }
    if (!asked && camps.length !== 1) {
      mount.innerHTML = pickerHtml(camps);
      refreshIconsBg();
      refreshLobbyBg();
      return;
    }
    M.campId = asked || camps[0].id;
    CLOUD.activeCampaignId = M.campId;
    loadMapPrefs();
    bind();
    refreshIconsBg();
    refreshLobbyBg();
    await reload({ fitCam: true });
    if (M.playerView && !isRealController()) {
      M.playerView = false;
      M.playerViewTarget = '__all__';
    }
    syncMapDocTitle();
    if (!M.live) return;
    initMapRtc({
      tabId: LIVE_TAB_ID,
      enabled: readMapUi('rtc', '1') !== '0',
      getCampId: () => M.campId,
      getMapId: () => M.mapId,
      getExpectedPeerCount: () => countRemotePresenceTabs(),
      sendSignal: (sig) => {
        if (M.offline || !sig?.campId || !sig?.mapId) return;
        sendLiveBroadcast({
          type: 'map_rtc',
          campaignId: sig.campId,
          mapId: sig.mapId,
          senderTabId: LIVE_TAB_ID,
          ...sig
        });
        if (sig.kind === 'hello' || sig.kind === 'offer' || sig.kind === 'answer') {
          post({
            action: 'ephemeral',
            op: 'rtc',
            mapId: sig.mapId,
            tabId: LIVE_TAB_ID,
            id: sig.id,
            to: sig.to,
            kind: sig.kind,
            sdp: sig.sdp
          }).catch(() => {});
        }
      },
      onPacket: (pkt) => {
        if (!pkt || typeof pkt !== 'object') return;
        if (pkt.type === 'map_op') handleLiveMapOp(pkt);
        else if (pkt.type === 'map_watch_seek') handleWatchRtcSeek(pkt);
        else if (pkt.type === 'map_watch_state') handleWatchLiveEvent(pkt);
        else if (pkt.type === 'status_live' || pkt.type === 'resource_live') onLive({ ...pkt, _fromRtc: true });
        else if (pkt.type === 'live_relay' && pkt.payload) handleIncomingDicePayload(pkt.payload, true);
      },
      onStatusChange: () => {
        if (M.sideTab === 'opts' && $('mapSide')) {
          $('mapSide').dataset.sig = '';
          fillSide();
        }
      }
    });
    hooks.sendRtcLive = (payload) => {
      if (!payload || M.offline || !M.campId) return;
      sendRtcPacket({ type: 'live_relay', payload }, { reliable: true });
    };
    if (typeof window !== 'undefined') {
      window.__mapSyncStats = () => ({
        rtc: getRtcStats(),
        remoteStrokes: remoteStrokes.size,
        remoteMoves: remoteMoveTargets.size,
        remoteRulers: remoteRulerTargets.size,
        rulers: M.rulers.size
      });
    }
    initWatch({
      getCampId: () => M.campId,
      post,
      canControl,
      getPlayers: () => campUsers(),
      getCurrentUser: () => CLOUD.currentUser || (CLOUD.isAdmin ? 'Admin' : ''),
      sendLive: sendLiveBroadcast,
      sendRtc: (pkt) => sendRtcPacket(pkt, { reliable: true }),
      sendRtcLive: (payload) => {
        if (!payload || M.offline || !M.campId) return;
        sendRtcPacket({ type: 'live_relay', payload }, { reliable: true });
      },
      leaveKeepalive: () => {
        try {
          fetch(endpoint(), {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'watch', op: 'leave', reason: 'unload', tabId: LIVE_TAB_ID, campId: M.campId }),
            keepalive: true
          }).catch(() => {});
        } catch {}
      },
      onSideDirty: () => {
        const side = $('mapSide');
        if (side) side.dataset.sig = '';
        fillSide();
      }
    });
    setDiceChatListener((msg) => {
      if (!M.campId || !msg?.id) return;
      noteChat(msg);
      publishChatLive(msg);
    });
  } catch (err) {
    console.error('[map] bootMap:', err);
    if (mount) {
      mount.innerHTML = mapErrorHtml('Die Karte konnte aufgrund eines Fehlers nicht gestartet werden.');
    }
  }
}

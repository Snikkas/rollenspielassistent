import { preflightResponse, applyCors, json as sharedJson, openStore, int, loadRegistry, extractOrigin, isAllowedOrigin } from "../lib/shared.mjs";
import { resolveSession, SessionStoreUnavailableError } from "../lib/session.mjs";

const MAP_METHODS = "POST, OPTIONS";
const REGISTRY_ID = "_lobby_meta_registry_";
const MAX_IMAGE = 5400000;
const MAX_OBJ_DIM = 32768;
const MAX_MAPS = 100;
const MAX_TOKENS = 80;
const MAX_STROKES = 180;
const MAX_IMAGES = 40;
const MAX_SHAPES = 80;
const MAX_TEXTS = 80;
const MAX_POINTS = 240;
const INDEX_KINDS = new Set(["createMap", "renameMap", "deleteMap", "duplicateMap", "setMapLayout", "setActive", "setPlayerMap", "assignAll", "setCharAccess", "setCharImage", "galleryRename", "galleryOrder", "galleryDelete", "setGalleryLayout", "putActor", "delActor", "putHandout", "delHandout", "setResColors", "setPlayerColor", "setTokenDefault", "setSections", "setMapThumb"]);
const HANDOUT_SHOW_TTL_MS = 12000;
const SCENE_KINDS = new Set(["settings", "setBg", "clearBg", "putToken", "setTokenMarkers", "setTokenAura", "setTokenVision", "move", "resize", "moveBatch", "del", "erase", "putStroke", "putImage", "putShape", "putText", "setLayer", "setGroup", "importScene", "fowOp", "fowReset", "putWall", "delWall", "clearWalls"]);
const BAG_KEYS = ["tokens", "strokes", "images", "shapes", "texts"];

const json = (data, status = 200) => sharedJson(data, status, MAP_METHODS);
const num = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const low = (v) => String(v || "").trim().toLowerCase();
const idOk = (v) => /^[a-z][a-z0-9_]{1,48}$/i.test(String(v || ""));
const hexOk = (v) => /^#[0-9a-fA-F]{6}$/.test(String(v || ""));
const keyOk = (v) => /^[A-Za-z0-9_-]{1,80}$/.test(String(v || ""));
const charOk = (v) => v === "" || /^[A-Za-z0-9_-]{1,80}$/.test(String(v || ""));
const cleanName = (v, fb) => String(v || fb || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 48) || fb;

async function loadReg(st) {
  return loadRegistry(st, REGISTRY_ID);
}
 function ownerFromReg(reg, charId) {
   return String(reg?.claims?.[charId] || "");
 }
 async function claimOwner(charId, reg) {
   const src = reg || await loadReg(openStore("scherbensturm-chars"));
   return ownerFromReg(src, charId);
 }
async function loadJson(st, key) {
  try {
    const v = await st.get(key, { type: "json" });
    return v && typeof v === "object" ? v : null;
  } catch (err) { console.warn("Karten-Blob lesen fehlgeschlagen:", key, err); return null; }
}

function authFor(reg, campId, session = null) {
  const verified = session?.authenticated === true;
  const actorName = verified ? String(session.user || "").trim() : "";
  const actor = verified ? low(session.userKey || session.user) : "";
  const isAdmin = verified ? Boolean(session.isAdmin) : false;
  const isSuperAdmin = verified ? Boolean(session.isSuperAdmin) : false;
  const camps = Array.isArray(reg.campaigns) ? reg.campaigns : [];
  const camp = camps.find((c) => c && c.id === campId) || null;
  const globalGms = Array.isArray(reg.gmUsers) ? reg.gmUsers.map(low).filter(Boolean) : [];
  const isGlobalGm = Boolean(actor && globalGms.includes(actor));
  const campGms = Array.isArray(camp?.gmUsers) ? camp.gmUsers.map(low).filter(Boolean) : [];
  const isCampGm = Boolean(isGlobalGm && camp && camp.id !== "default" && campGms.includes(actor));
  const allowed = Array.isArray(camp?.allowedUsers) ? camp.allowedUsers.map((u) => String(u || "").trim()).filter(Boolean) : [];
  const isMember = Boolean(actor && allowed.some((u) => low(u) === actor));
  const canControl = Boolean(isAdmin || isCampGm);
  const canEnter = Boolean(canControl || isMember);
  const archived = Boolean(camp?.archived);
  return { actor, actorName, isAdmin, isSuperAdmin, canControl, canEnter, camp, archived, allowed };
}

const blankBag = () => ({ tokens: [], strokes: [], images: [], shapes: [], texts: [] });
const blankFow = () => ({ baseCovered: true, resetSeq: 0, ops: [], walls: [] });
const blankScene = () => ({
  rev: 0,
  updatedAtMs: 0,
  settings: { gridOn: true, metersPerCell: 1, bgImageId: "", bgW: 0, bgH: 0, bgColor: "#d4d4d8", outerBgColor: "#d4d4d8", gridColor: "#64748b", cols: 40, rows: 28, fowMode: "off", fowDimOpacity: 0.62 },
  fow: blankFow(),
  play: blankBag(),
  map: blankBag()
});
const blankGm = () => ({ rev: 0, updatedAtMs: 0, ...blankBag() });
const blankIndex = () => ({ rev: 0, activeMapId: "", maps: [], playerMaps: {}, charAccess: {}, charImages: {}, gallery: [], actors: [], handouts: [], resColors: {}, playerColors: {} });
const idxKey = (campId) => `_mapidx_${campId}`;
const sceneKey = (campId, mapId) => `_mapscene_${campId}_${mapId}`;
const gmKey = (campId, mapId) => `_mapgm_${campId}_${mapId}`;
const fowExpKey = (campId, mapId, actor) => `_mapfow_${campId}_${mapId}_${String(actor || "").replace(/[^a-z0-9_-]/gi, "_").slice(0, 60)}`;
const fowActorsKey = (campId, mapId) => `_mapfow_actors_${campId}_${mapId}`;
const imgKey = (id) => `_mapimg_${id}`;

function ensureBag(doc, layer) {
  const bag = layer === "gm" ? doc : (doc[layer] && typeof doc[layer] === "object" ? doc[layer] : (doc[layer] = blankBag()));
  for (const key of BAG_KEYS) if (!Array.isArray(bag[key])) bag[key] = [];
  return bag;
}

function valueMap(raw) {
  const values = {};
  if (!raw || typeof raw !== "object") return values;
  for (const [k, v] of Object.entries(raw)) {
    if (/^(?:lp|mlp|ap|map|cres|[A-Za-z0-9_-]{1,40})$/.test(k)) values[k] = clamp(int(v, 0), -9999, 9999);
  }
  return values;
}
function colorMap(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const k of ["lp", "mlp", "ap", "map", "cres"]) if (hexOk(raw[k])) out[k] = raw[k];
  return out;

}
function publicPlayerColors(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw)) {
    const key = low(k).slice(0, 64);
    if (key && hexOk(v)) out[key] = String(v).toLowerCase();
  }
  return out;
}
function imageMap(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [id, img] of Object.entries(raw)) if (charOk(id) && idOk(img)) out[id] = img;
  return out;
}

function publicToken(t) {
  const bars = Array.isArray(t?.bars) ? t.bars.map((x) => String(x || "")).filter((x) => /^(?:lp|mlp|ap|map|cres|[A-Za-z0-9_-]{1,40})$/.test(x)).slice(0, 8) : ["lp", "mlp"];
  const out = {
    id: String(t?.id || ""),
    owner: low(t?.owner),
    x: clamp(num(t?.x, 0), -20000, 20000),
    y: clamp(num(t?.y, 0), -20000, 20000),
    charId: charOk(t?.charId) ? String(t?.charId || "") : "",
    label: String(t?.label || "").replace(/[\u0000-\u001f]/g, "").slice(0, 40),
    imgId: idOk(t?.imgId) ? t.imgId : "",
    bars,
    values: valueMap(t?.values),
    actorId: idOk(t?.actorId) ? t.actorId : "",
    z: clamp(int(t?.z, 0), -100000, 100000),
    rot: clamp(Math.round(num(t?.rot, 0)), -360, 360),
    seq: int(t?.seq, 0),
    barPlace: ["below", "above", "over-top", "over-bottom"].includes(t?.barPlace) ? t.barPlace : "below",
    namePlace: t?.namePlace === "above" ? "above" : "below"
  };
  if (t?.w) {
    out.w = clamp(int(t.w, 64), 16, 4096);
    out.h = clamp(int(t.h, out.w), 16, 4096);
  }
  if (idOk(t?.groupId)) out.groupId = t.groupId;
  const markers = Array.isArray(t?.markers)
    ? [...new Set(t.markers.map((x) => String(x || "").trim()).filter((x) => /^[A-Za-z0-9_-]{1,48}$/.test(x)))].slice(0, 16)
    : [];
  if (markers.length) out.markers = markers;
  const auraRadius = clamp(Math.round(num(t?.auraRadius, 0) * 100) / 100, 0, 500);
  if (t?.auraOn) out.auraOn = true;
  if (auraRadius > 0) out.auraRadius = auraRadius;
  if (t?.auraOn || auraRadius > 0 || hexOk(t?.auraColor)) out.auraColor = hexOk(t?.auraColor) ? t.auraColor : "#38bdf8";
  if (t?.unlinked) out.unlinked = true;
  const maxValues = valueMap(t?.maxValues);
  if (Object.keys(maxValues).length) out.maxValues = maxValues;
  const vis = publicVision(t?.vision);
  if (vis) out.vision = vis;
  return out;
}
function publicVision(v) {
  if (!v || typeof v !== "object") return null;
  const on = Boolean(v.on);
  const radius = clamp(Math.round(num(v.radius, 10) * 100) / 100, 0.5, 500);
  const angle = clamp(Math.round(num(v.angle, 360)), 10, 360);
  const facing = ["north", "east", "south", "west"].includes(v.facing) ? v.facing : "north";
  if (!on && radius === 10 && angle === 360 && facing === "north") return null;
  return { on, radius, angle, facing };
}
function publicStroke(s) {
  const pts = Array.isArray(s?.points) ? s.points.slice(0, MAX_POINTS).map((p) => [
    clamp(Math.round(num(p?.[0], 0)), -20000, 20000),
    clamp(Math.round(num(p?.[1], 0)), -20000, 20000)
  ]) : [];
  const out = {
    id: String(s?.id || ""),
    owner: low(s?.owner),
    color: hexOk(s?.color) ? s.color : "#f43f5e",
    width: clamp(int(s?.width, 4), 1, 48),
    opacity: clamp(Math.round(num(s?.opacity, 1) * 100) / 100, 0.05, 1),
    points: pts,
    z: clamp(int(s?.z, 0), -100000, 100000),
    rot: clamp(Math.round(num(s?.rot, 0)), -360, 360),
    seq: int(s?.seq, 0)
  };
  if (idOk(s?.groupId)) out.groupId = s.groupId;
  return out;
}
function publicImage(im) {
  const out = {
    id: String(im?.id || ""),
    owner: low(im?.owner),
    imgId: idOk(im?.imgId) ? im.imgId : "",
    x: clamp(num(im?.x, 0), -MAX_OBJ_DIM, MAX_OBJ_DIM),
    y: clamp(num(im?.y, 0), -MAX_OBJ_DIM, MAX_OBJ_DIM),
    w: clamp(int(im?.w, 128), 16, MAX_OBJ_DIM),
    h: clamp(int(im?.h, 128), 16, MAX_OBJ_DIM),
    seq: int(im?.seq, 0),
    z: clamp(int(im?.z, 0), -100000, 100000),
    rot: clamp(Math.round(num(im?.rot, 0)), -360, 360)
  };
  if (idOk(im?.groupId)) out.groupId = im.groupId;
  return out;
}
function publicShape(s) {
  const kind = s?.kind === "circle" ? "circle" : (s?.kind === "polygon" ? "polygon" : "rect");
  const out = {
    id: String(s?.id || ""),
    owner: low(s?.owner),
    x: clamp(num(s?.x, 0), -MAX_OBJ_DIM, MAX_OBJ_DIM),
    y: clamp(num(s?.y, 0), -MAX_OBJ_DIM, MAX_OBJ_DIM),
    w: clamp(int(s?.w, 64), 8, MAX_OBJ_DIM),
    h: clamp(int(s?.h, 64), 8, MAX_OBJ_DIM),
    color: (s?.color === "" || s?.color === "transparent") ? "transparent" : (hexOk(s?.color) ? s.color : "#38bdf8"),
    fill: hexOk(s?.fill) ? s.fill : "",
    kind,
    width: clamp(int(s?.width, 3), 1, 48),
    opacity: clamp(Math.round(num(s?.opacity, 1) * 100) / 100, 0.05, 1),
    z: clamp(int(s?.z, 0), -100000, 100000),
    rot: clamp(Math.round(num(s?.rot, 0)), -360, 360),
    seq: int(s?.seq, 0)
  };
  if (kind === "polygon") {
    const pts = Array.isArray(s?.points) ? s.points.slice(0, MAX_POINTS).map((p) => [
      clamp(Math.round(num(p?.[0], 0)), -MAX_OBJ_DIM, MAX_OBJ_DIM),
      clamp(Math.round(num(p?.[1], 0)), -MAX_OBJ_DIM, MAX_OBJ_DIM)
    ]) : [];
    out.points = pts;
    out.closed = Boolean(s?.closed);
    if (pts.length) {
      let minX = pts[0][0], maxX = pts[0][0], minY = pts[0][1], maxY = pts[0][1];
      for (const p of pts) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      }
      out.x = clamp(minX - 8, -MAX_OBJ_DIM, MAX_OBJ_DIM);
      out.y = clamp(minY - 8, -MAX_OBJ_DIM, MAX_OBJ_DIM);
      out.w = clamp(Math.round(maxX - minX + 16), 16, MAX_OBJ_DIM);
      out.h = clamp(Math.round(maxY - minY + 16), 16, MAX_OBJ_DIM);
    }
  }
  if (idOk(s?.groupId)) out.groupId = s.groupId;
  return out;
}
function publicText(t) {
  const out = {
    id: String(t?.id || ""),
    owner: low(t?.owner),
    x: clamp(num(t?.x, 0), -20000, 20000),
    y: clamp(num(t?.y, 0), -20000, 20000),
    w: clamp(int(t?.w, 180), 32, 4096),
    h: clamp(int(t?.h, 48), 24, 2048),
    text: String(t?.text || "").replace(/[\u0000-\u0008]/g, "").slice(0, 400),
    size: clamp(int(t?.size, 18), 10, 96),
    bold: Boolean(t?.bold),
    italic: Boolean(t?.italic),
    underline: Boolean(t?.underline),
    color: hexOk(t?.color) ? t.color : "#0f172a",
    opacity: clamp(Math.round(num(t?.opacity, 1) * 100) / 100, 0.05, 1),
    z: clamp(int(t?.z, 0), -100000, 100000),
    rot: clamp(Math.round(num(t?.rot, 0)), -360, 360),
    seq: int(t?.seq, 0)
  };
  if (hexOk(t?.bgColor)) out.bgColor = t.bgColor;
  const fam = String(t?.fontFamily || '').trim();
  if (['sans', 'arial', 'serif', 'mono', 'cursive'].includes(fam) && fam !== 'sans') out.fontFamily = fam;
  if (idOk(t?.groupId)) out.groupId = t.groupId;
  return out;
}
function onBoard(obj, kind, clip) {
  if (!clip) return true;
  let x = num(obj?.x, 0);
  let y = num(obj?.y, 0);
  let w = num(obj?.w, 64);
  let h = num(obj?.h, 64);
  if (kind === "stroke" || (kind === "shape" && obj?.kind === "polygon")) {
    const pts = obj?.points || [];
    if (!pts.length) return false;
    x = pts[0][0];
    y = pts[0][1];
    let maxX = x;
    let maxY = y;
    for (const p of pts) {
      x = Math.min(x, p[0]);
      y = Math.min(y, p[1]);
      maxX = Math.max(maxX, p[0]);
      maxY = Math.max(maxY, p[1]);
    }
    w = maxX - x;
    h = maxY - y;
  } else if (kind === "token" && !obj?.w) {
    x -= 32;
    y -= 32;
    w = 72;
    h = 96;
  }
  return x < clip.cols * 64 && y < clip.rows * 64 && x + w > 0 && y + h > 0;
}
function publicBag(bag, clip) {
  const b = bag && typeof bag === "object" ? bag : {};
  const keep = (arr, kind, map) => (Array.isArray(arr) ? arr : []).map(map).filter((o) => onBoard(o, kind, clip));
  return {
    tokens: keep(b.tokens, "token", publicToken),
    strokes: keep(b.strokes, "stroke", publicStroke),
    images: keep(b.images, "image", publicImage),
    shapes: keep(b.shapes, "shape", publicShape),
    texts: keep(b.texts, "text", publicText)
  };
}
function publicFowOp(o) {
  const kind = o?.kind === "circle" ? "circle" : (o?.kind === "polygon" ? "polygon" : "rect");
  const op = o?.op === "hide" ? "hide" : "reveal";
  const out = {
    id: String(o?.id || ""),
    op,
    kind,
    at: int(o?.at, 0)
  };
  if (kind === "polygon") {
    const pts = Array.isArray(o?.points) ? o.points.slice(0, MAX_POINTS).map((p) => [
      clamp(Math.round(num(p?.[0], 0)), -20000, 20000),
      clamp(Math.round(num(p?.[1], 0)), -20000, 20000)
    ]) : [];
    if (pts.length < 3) return null;
    out.points = pts;
  } else {
    out.x = clamp(Math.round(num(o?.x, 0)), -20000, 20000);
    out.y = clamp(Math.round(num(o?.y, 0)), -20000, 20000);
    out.w = clamp(int(o?.w, 16), 2, 16384);
    out.h = clamp(int(o?.h, 16), 2, 16384);
  }
  return out;
}
function publicWall(w) {
  const pts = Array.isArray(w?.points) ? w.points.slice(0, MAX_POINTS).map((p) => [
    clamp(Math.round(num(p?.[0], 0)), -20000, 20000),
    clamp(Math.round(num(p?.[1], 0)), -20000, 20000)
  ]) : [];
  if (pts.length < 2) return null;
  return {
    id: String(w?.id || ""),
    points: pts,
    closed: Boolean(w?.closed),
    color: hexOk(w?.color) ? w.color : "#f97316",
    width: clamp(int(w?.width, 4), 1, 24),
    seq: int(w?.seq, 0)
  };
}
function publicFow(raw) {
  const f = raw && typeof raw === "object" ? raw : blankFow();
  const ops = (Array.isArray(f.ops) ? f.ops : []).slice(-320).map(publicFowOp).filter(Boolean);
  const walls = (Array.isArray(f.walls) ? f.walls : []).slice(0, 240).map(publicWall).filter(Boolean);
  return {
    baseCovered: f.baseCovered !== false,
    resetSeq: clamp(int(f.resetSeq, 0), 0, 1000000),
    ops,
    walls
  };
}
function publicScene(scene, hideOffGrid) {
  const s = scene || blankScene();
  const bg = s.settings || {};
  const fowMode = bg.fowMode === "static" ? "static" : (bg.fowMode === "dynamic" ? "dynamic" : "off");
  const settings = {
    gridOn: Boolean(bg.gridOn),
    metersPerCell: clamp(num(bg.metersPerCell, 1), 0.1, 100),
    bgImageId: idOk(bg.bgImageId) ? bg.bgImageId : "",
    bgW: clamp(int(bg.bgW, 0), 0, MAX_OBJ_DIM),
    bgH: clamp(int(bg.bgH, 0), 0, MAX_OBJ_DIM),
    bgColor: hexOk(bg.bgColor) ? bg.bgColor : "#d4d4d8",
    outerBgColor: hexOk(bg.outerBgColor) ? bg.outerBgColor : "#d4d4d8",
    gridColor: hexOk(bg.gridColor) ? bg.gridColor : "#64748b",
    cols: clamp(int(bg.cols, 40), 4, 200),
    rows: clamp(int(bg.rows, 28), 4, 200),
    fowMode,
    fowDimOpacity: clamp(Math.round(num(bg.fowDimOpacity, 0.62) * 100) / 100, 0.1, 0.95)
  };
  const clip = hideOffGrid ? settings : null;
  return {
    rev: int(s.rev, 0),
    updatedAtMs: int(s.updatedAtMs, 0),
    settings,
    fow: publicFow(s.fow),
    play: publicBag(s.play, clip),
    map: publicBag(s.map, clip)
  };
}
function publicGm(gm) {
  if (!gm) return null;
  return { rev: int(gm.rev, 0), updatedAtMs: int(gm.updatedAtMs, 0), ...publicBag(gm) };
}
function assignedMapId(index, actor) {
  const id = String(index?.playerMaps?.[actor] || "");
  return (index?.maps || []).some((m) => m && m.id === id) ? id : "";
}
function cleanUserList(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((u) => low(u)).filter(Boolean))].slice(0, 60);
}
function normVisMode(raw, fallback = "none") {
  const m = String(raw || "").trim().toLowerCase();
  if (m === "all" || m === "none" || m === "users") return m;
  return fallback;
}
function normCtrlMode(raw) {
  const m = String(raw || "").trim().toLowerCase();
  if (m === "all" || m === "none" || m === "users" || m === "default") return m;
  return "default";
}
function normActorPerm(a) {
  const visMode = normVisMode(a?.visMode, a?.show ? "all" : "none");
  const visUsers = visMode === "users" ? cleanUserList(a?.visUsers) : [];
  const ctrlMode = normCtrlMode(a?.ctrlMode);
  const ctrlUsers = ctrlMode === "users" ? cleanUserList(a?.ctrlUsers) : [];
  return { visMode, visUsers, ctrlMode, ctrlUsers, show: visMode !== "none" };
}
function normCharAccessRec(v) {
  if (!v || typeof v !== "object") return null;
  const visMode = normVisMode(v.visMode, v.show === true ? "all" : (v.show === false ? "none" : ""));
  const visUsers = visMode === "users" ? cleanUserList(v.visUsers) : [];
  const ctrlMode = normCtrlMode(v.ctrlMode);
  const ctrlUsers = ctrlMode === "users" ? cleanUserList(v.ctrlUsers) : [];
  return {
    show: visMode ? visMode !== "none" : Boolean(v.show),
    link: Boolean(v.link),
    ...(visMode ? { visMode } : {}),
    ...(visUsers.length ? { visUsers } : {}),
    ctrlMode,
    ...(ctrlUsers.length ? { ctrlUsers } : {})
  };
}
function actorVisibleToUser(perm, actor, playerViewAll = false) {
  if (playerViewAll) return perm.visMode === "all";
  if (!actor) return false;
  if (perm.visMode === "all") return true;
  if (perm.visMode === "users") return perm.visUsers.includes(actor);
  return false;
}
function actorControlledByUser(perm, actor, playerViewAll = false, allowedLow = []) {
  if (playerViewAll) {
    if (perm.ctrlMode === "all") return true;
    if (perm.ctrlMode === "users") return perm.ctrlUsers.some((u) => allowedLow.includes(u));
    return false;
  }
  if (!actor) return false;
  if (perm.ctrlMode === "all") return true;
  if (perm.ctrlMode === "users") return perm.ctrlUsers.includes(actor);
  return false;
}
function cleanLongText(raw, maxLen = 8000) {
  return String(raw || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trimEnd().slice(0, maxLen);
}
function normHandoutPerm(h) {
  const visMode = normVisMode(h?.visMode, h?.show ? "all" : "none");
  const visUsers = visMode === "users" ? cleanUserList(h?.visUsers) : [];
  return { visMode, visUsers, show: visMode !== "none" };
}
function handoutVisibleToUser(perm, actor, playerViewAll = false) {
  if (playerViewAll) return perm.visMode === "all";
  const a = low(actor);
  if (!a) return false;
  if (perm.visMode === "all") return true;
  if (perm.visMode === "users") return perm.visUsers.includes(a);
  return false;
}
function publicHandouts(index, auth) {
  const gm = Boolean(auth?.canControl);
  const pvAll = Boolean(auth?.playerViewAll);
  const actor = low(auth?.actor);
  return (Array.isArray(index?.handouts) ? index.handouts : []).filter((h) => h && idOk(h.id)).map((h) => {
    const p = normHandoutPerm(h);
    if (gm) {
      return {
        id: h.id,
        title: cleanName(h.title, "Handout"),
        imgId: idOk(h.imgId) ? h.imgId : "",
        bio: cleanLongText(h.bio || "", 8000),
        gmNotes: cleanLongText(h.gmNotes || "", 8000),
        visMode: p.visMode,
        visUsers: p.visUsers,
        show: p.show,
        updatedAtMs: int(h.updatedAtMs, 0)
      };
    }
    if (!handoutVisibleToUser(p, actor, pvAll)) return null;
    return {
      id: h.id,
      title: cleanName(h.title, "Handout"),
      imgId: idOk(h.imgId) ? h.imgId : "",
      bio: cleanLongText(h.bio || "", 8000),
      visMode: p.visMode,
      show: true,
      updatedAtMs: int(h.updatedAtMs, 0)
    };
  }).filter(Boolean);
}
function publicActors(index, auth) {
  const gm = Boolean(auth?.canControl);
  const pvAll = Boolean(auth?.playerViewAll);
  const actor = low(auth?.actor);
  const allowedLow = (Array.isArray(auth?.allowed) ? auth.allowed : []).map(low).filter(Boolean);
  return (Array.isArray(index?.actors) ? index.actors : []).filter((a) => a && idOk(a.id)).map((a) => {
    const p = normActorPerm(a);
    if (gm) {
      return {
        id: a.id,
        name: cleanName(a.name, "Figur"),
        imgId: idOk(a.imgId) ? a.imgId : "",
        bio: cleanLongText(a.bio || "", 4000),
        gmNotes: cleanLongText(a.gmNotes || "", 4000),
        show: p.show,
        visMode: p.visMode,
        visUsers: p.visUsers,
        ctrlMode: p.ctrlMode,
        ctrlUsers: p.ctrlUsers,
        section: String(a.section || "").slice(0, 40)
      };
    }
    if (!actorVisibleToUser(p, actor, pvAll)) return null;
    return {
      id: a.id,
      name: cleanName(a.name, "Figur"),
      imgId: idOk(a.imgId) ? a.imgId : "",
      bio: cleanLongText(a.bio || "", 4000),
      show: true,
      visMode: p.visMode,
      canControl: actorControlledByUser(p, actor, pvAll, allowedLow),
      section: String(a.section || "").slice(0, 40)
    };
  }).filter(Boolean);
}
function publicSections(index) {
  const raw = Array.isArray(index?.sections) ? index.sections : [];
  const seen = new Set();
  const out = [];
  for (const s of raw.slice(0, 80)) {
    const id = idOk(s?.id) ? String(s.id) : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const members = [];
    const seenMem = new Set();
    for (const m of (Array.isArray(s?.members) ? s.members : [])) {
      const key = String(m || "").trim();
      if (!/^(?:char|actor|handout):[A-Za-z0-9_-]{1,80}$/.test(key) || seenMem.has(key)) continue;
      seenMem.add(key);
      members.push(key);
      if (members.length >= 120) break;
    }
    out.push({
      id,
      name: cleanName(s?.name, "Ordner"),
      parentId: idOk(s?.parentId) ? String(s.parentId) : "",
      open: s?.open !== false,
      members
    });
  }
  const byId = new Map(out.map((s) => [s.id, s]));
  out.forEach((s) => {
    if (!s.parentId || !byId.has(s.parentId) || s.parentId === s.id) { s.parentId = ""; return; }
    const trail = new Set([s.id]);
    let cur = s.parentId;
    while (cur && byId.has(cur)) {
      if (trail.has(cur)) { s.parentId = ""; break; }
      trail.add(cur);
      cur = byId.get(cur).parentId;
    }
  });
  return out;
}
export function isCharVisibleForPlayer(cid, campId, rawAccess, reg, actor, playerViewAll = false) {
  const actorLow = low(actor);
  if (!cid) return false;
  const isEnemy = Boolean(reg?.enemyMeta?.[cid]);
  const rec = normCharAccessRec(rawAccess?.[cid]);
  if (isEnemy) {
    const eCamps = Array.isArray(reg?.enemyMeta?.[cid]?.campaignIds) ? reg.enemyMeta[cid].campaignIds : [];
    if (!eCamps.includes(campId)) return false;
    if (!rec) return false;
    if (rec.visMode === "all") return true;
    if (rec.visMode === "users") return Boolean(!playerViewAll && actorLow && (rec.visUsers || []).includes(actorLow));
    if (rec.visMode === "none") return false;
    return Boolean(rec.show);
  }
  if (String(reg?.charCampaigns?.[cid] || "default") !== campId) return false;
  if (reg?.charLobby?.[cid] === false && (playerViewAll || low(reg?.claims?.[cid]) !== actorLow)) return false;
  if (!rec) return true;
  if (rec.visMode === "all") return true;
  if (rec.visMode === "users") return Boolean(!playerViewAll && actorLow && (rec.visUsers || []).includes(actorLow));
  if (rec.visMode === "none") return false;
  return Boolean(rec.show);
}
export function filterSectionsForPlayer(sections, visibleKeySet, hasLooseVisible = false) {
  const norm = publicSections({ sections });
  const visible = visibleKeySet instanceof Set ? visibleKeySet : new Set(Array.isArray(visibleKeySet) ? visibleKeySet : []);
  const byId = new Map(norm.map((s) => [s.id, s]));
  const directById = new Map();
  const childrenById = new Map();
  norm.forEach((s) => {
    directById.set(s.id, (s.members || []).filter((k) => visible.has(k)));
    if (!childrenById.has(s.id)) childrenById.set(s.id, []);
    if (s.parentId && byId.has(s.parentId)) {
      if (!childrenById.has(s.parentId)) childrenById.set(s.parentId, []);
      childrenById.get(s.parentId).push(s.id);
    }
  });
  const keepMemo = new Map();
  const keep = (id, visiting = new Set()) => {
    if (keepMemo.has(id)) return keepMemo.get(id);
    if (visiting.has(id)) return false;
    visiting.add(id);
    const hasDirect = (directById.get(id) || []).length > 0;
    const isStdLoose = Boolean(hasLooseVisible && id === "sec_std");
    const hasChild = (childrenById.get(id) || []).some((childId) => keep(childId, visiting));
    const res = hasDirect || isStdLoose || hasChild;
    keepMemo.set(id, res);
    return res;
  };
  const keptSet = new Set(norm.filter((s) => keep(s.id)).map((s) => s.id));
  return norm
    .filter((s) => keptSet.has(s.id))
    .map((s) => ({
      id: s.id,
      name: s.name,
      parentId: s.parentId && keptSet.has(s.parentId) ? s.parentId : "",
      open: s.open,
      members: directById.get(s.id) || []
    }));
}
function publicDefaults(index) {
  const raw = index?.tokenDefaults && typeof index.tokenDefaults === "object" ? index.tokenDefaults : {};
  const out = {};
  for (const [id, box] of Object.entries(raw)) {
    if (!id) continue;
    const vis = publicVision(box?.vision);
    out[id] = {
      w: clamp(int(box?.w, 64), 16, 512),
      h: clamp(int(box?.h, 64), 16, 512),
      bars: Array.isArray(box?.bars) ? box.bars.map((x) => String(x || "")).slice(0, 8) : ["lp", "mlp"],
      barPlace: ["below", "above", "over-top", "over-bottom"].includes(box?.barPlace) ? box.barPlace : "below",
      namePlace: box?.namePlace === "above" ? "above" : "below",
      ...(box?.unlinked ? { unlinked: true } : {}),
      ...(vis ? { vision: vis } : {})
    };
  }
  return out;
}

function publicMapFolders(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set();
  const out = [];
  for (const f of list.slice(0, 80)) {
    const id = idOk(f?.id) ? String(f.id) : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name: cleanName(f?.name, "Ordner"),
      parentId: idOk(f?.parentId) ? String(f.parentId) : "",
      open: f?.open !== false
    });
  }
  const byId = new Map(out.map((f) => [f.id, f]));
  out.forEach((f) => {
    if (!f.parentId || !byId.has(f.parentId) || f.parentId === f.id) { f.parentId = ""; return; }
    const trail = new Set([f.id]);
    let cur = f.parentId;
    while (cur && byId.has(cur)) {
      if (trail.has(cur)) { f.parentId = ""; break; }
      trail.add(cur);
      cur = byId.get(cur).parentId;
    }
  });
  return out;
}

function publicGalleryFolders(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set();
  const out = [];
  for (const f of list.slice(0, 80)) {
    const id = idOk(f?.id) ? String(f.id) : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name: cleanName(f?.name, "Ordner"),
      parentId: idOk(f?.parentId) ? String(f.parentId) : "",
      open: f?.open !== false
    });
  }
  const byId = new Map(out.map((f) => [f.id, f]));
  out.forEach((f) => {
    if (!f.parentId || !byId.has(f.parentId) || f.parentId === f.id) { f.parentId = ""; return; }
    const trail = new Set([f.id]);
    let cur = f.parentId;
    while (cur && byId.has(cur)) {
      if (trail.has(cur)) { f.parentId = ""; break; }
      trail.add(cur);
      cur = byId.get(cur).parentId;
    }
  });
  return out;
}

function publicIndex(index, auth, visibleMapId) {
  const active = String(index?.activeMapId || "");
  const maps = Array.isArray(index?.maps) ? index.maps : [];
  const folders = publicMapFolders(index?.mapFolders);
  const folderIds = new Set(folders.map((f) => f.id));
  const slim = (m) => ({
    id: m.id,
    name: String(m.name || "Karte").slice(0, 48),
    updatedAtMs: int(m.updatedAtMs, 0),
    thumbId: idOk(m.thumbId) ? m.thumbId : "",
    folderId: (idOk(m.folderId) && folderIds.has(m.folderId)) ? m.folderId : ""
  });
  const rawAccess = index?.charAccess && typeof index.charAccess === "object" ? index.charAccess : {};
  if (auth.canControl) {
    const cleanAccess = {};
    for (const [cid, val] of Object.entries(rawAccess)) {
      const rec = normCharAccessRec(val);
      if (rec) cleanAccess[cid] = rec;
    }
    const gFolders = publicGalleryFolders(index?.galleryFolders);
    const gFolderIds = new Set(gFolders.map((f) => f.id));
    return {
      rev: int(index?.rev, 0),
      activeMapId: active,
      maps: maps.filter((m) => m && m.id).map(slim),
      mapFolders: folders,
      playerMaps: index?.playerMaps && typeof index.playerMaps === "object" ? index.playerMaps : {},
      charAccess: cleanAccess,
      galleryFolders: gFolders,
      gallery: Array.isArray(index?.gallery) ? index.gallery.map((g) => ({
        id: String(g?.id || ""),
        name: cleanName(g?.name, "Bild"),
        folderId: (idOk(g?.folderId) && gFolderIds.has(g.folderId)) ? g.folderId : "",
        at: int(g?.at, 0)
      })).filter((g) => idOk(g.id)) : [],
      actors: publicActors(index, auth),
      handouts: publicHandouts(index, auth),
      sections: publicSections(index),
      tokenDefaults: publicDefaults(index),
      resColors: colorMap(index?.resColors),
      playerColors: publicPlayerColors(index?.playerColors),
      charImages: imageMap(index?.charImages),
      players: auth.allowed || []
    };
  }
  const pvAll = Boolean(auth?.playerViewAll);
  const allowedLow = (Array.isArray(auth?.allowed) ? auth.allowed : []).map(low).filter(Boolean);
  const actor = low(auth.actor);
  const campId = String(auth?.camp?.id || "");
  const reg = auth?.reg || {};
  const one = maps.find((m) => m && m.id === visibleMapId);
  const shown = [];
  const charPerms = {};
  for (const [cid, val] of Object.entries(rawAccess)) {
    const rec = normCharAccessRec(val);
    if (!rec) continue;
    const isEnemy = Boolean(reg?.enemyMeta?.[cid]);
    const inCamp = isEnemy
      ? Boolean(Array.isArray(reg?.enemyMeta?.[cid]?.campaignIds) && reg.enemyMeta[cid].campaignIds.includes(campId))
      : String(reg?.charCampaigns?.[cid] || "default") === campId;
    const vis = rec.visMode === "all"
      ? true
      : (rec.visMode === "users" ? (!pvAll && (rec.visUsers || []).includes(actor)) : (rec.visMode === "none" ? false : Boolean(rec.show)));
    const ctrl = rec.ctrlMode === "all"
      ? true
      : (rec.ctrlMode === "users"
        ? (pvAll ? (rec.ctrlUsers || []).some((u) => allowedLow.includes(u)) : (rec.ctrlUsers || []).includes(actor))
        : (rec.ctrlMode === "none" ? false : null));
    if (vis && inCamp) shown.push({ id: cid, link: Boolean(rec.link) });
    // Versteckte NSCs und fremde Kampagnen-Charaktere niemals im Index leaken
    if (isEnemy && !vis && !ctrl) continue;
    if (!isEnemy && !inCamp && !vis && !ctrl) continue;
    charPerms[cid] = {
      ...(rec.visMode ? { visible: vis } : {}),
      ...(ctrl !== null ? { control: ctrl } : {}),
      link: Boolean(rec.link)
    };
  }
  const actorControl = {};
  (Array.isArray(index?.actors) ? index.actors : []).forEach((a) => {
    if (!a || !idOk(a.id)) return;
    if (actorControlledByUser(normActorPerm(a), actor, pvAll, allowedLow)) actorControl[a.id] = true;
  });
  const visActors = publicActors(index, auth);
  const visHandouts = publicHandouts(index, auth);
  const allSections = publicSections(index);
  const visibleKeySet = new Set();
  visActors.forEach((a) => visibleKeySet.add("actor:" + a.id));
  visHandouts.forEach((h) => visibleKeySet.add("handout:" + h.id));
  const candidateChars = new Set([
    ...Object.keys(rawAccess),
    ...Object.keys(reg?.charCampaigns || {}),
    ...Object.keys(reg?.enemyMeta || {}),
    ...allSections.flatMap((s) => s.members || []).filter((k) => k.startsWith("char:")).map((k) => k.slice(5))
  ]);
  for (const cid of candidateChars) {
    if (isCharVisibleForPlayer(cid, campId, rawAccess, reg, actor, pvAll)) {
      visibleKeySet.add("char:" + cid);
    }
  }
  const placedSet = new Set(allSections.flatMap((s) => s.members || []));
  const hasLooseVisible = [...visibleKeySet].some((k) => !placedSet.has(k));
  const filteredSections = filterSectionsForPlayer(allSections, visibleKeySet, hasLooseVisible);
  const rawCharImages = imageMap(index?.charImages);
  const safeCharImages = {};
  for (const [cid, imgId] of Object.entries(rawCharImages)) {
    if (visibleKeySet.has("char:" + cid) || charPerms[cid]?.control === true || (!pvAll && actor && low(reg?.claims?.[cid]) === actor)) {
      safeCharImages[cid] = imgId;
    }
  }
  return {
    rev: int(index?.rev, 0),
    activeMapId: visibleMapId || "",
    maps: one ? [slim(one)] : [],
    access: shown,
    charPerms,
    actorControl,
    actors: visActors,
    handouts: visHandouts,
    sections: filteredSections,
    tokenDefaults: publicDefaults(index),
    resColors: colorMap(index?.resColors),
    playerColors: publicPlayerColors(index?.playerColors),
    charImages: safeCharImages
  };
}

function refsOf(scene, gm) {
  const ids = new Set();
  const take = (bag) => {
    (bag?.images || []).forEach((im) => { if (idOk(im.imgId)) ids.add(im.imgId); });
    (bag?.tokens || []).forEach((t) => { if (idOk(t.imgId)) ids.add(t.imgId); });
  };
  if (scene) {
    if (idOk(scene.settings?.bgImageId)) ids.add(scene.settings.bgImageId);
    take(scene.play);
    take(scene.map);
  }
  if (gm) take(gm);
  return ids;
}
function roleOf(auth) {
  if (auth.isAdmin) return "admin";
  if (auth.canControl) return "gm";
  return "player";
}
function deny(auth, campId) {
  if (!keyOk(campId) || campId === "default") return json({ error: "Keine Kampagne." }, 400);
  if (!auth.camp) return json({ error: "Kampagne nicht gefunden." }, 404);
  if (auth.archived && !auth.isAdmin) return json({ error: "Diese Kampagne ist archiviert." }, 403);
  if (!auth.canEnter) return json({ error: "Kein Zugriff auf diese Kampagne." }, 403);
  return null;
}
async function readIndex(st, campId) {
  return (await loadJson(st, idxKey(campId))) || blankIndex();
}
function payloadFor(auth, index, scene, gm, mapId) {
  return {
    ok: true,
    role: roleOf(auth),
    mapId: mapId || "",
    index: publicIndex(index, auth, mapId),
    scene: scene ? publicScene(scene, !auth.canControl) : null,
    gm: auth.canControl ? publicGm(gm) : null
  };
}
function playerVisibleMap(index, auth) {
  return assignedMapId(index, auth.actor) || String(index.activeMapId || "");
}
export function resolvePlayerViewAuth(auth, rawPlayerView) {
  if (!auth?.canControl) return null;
  const pv = String(rawPlayerView || "").trim().toLowerCase();
  if (!pv || pv === "0" || pv === "false") return null;
  if (pv === "all" || pv === "__all__" || pv === "1" || pv === "true") {
    return {
      mode: "all",
      viewAuth: {
        ...auth,
        actor: "",
        actorName: "",
        isAdmin: false,
        isSuperAdmin: false,
        canControl: false,
        playerViewAll: true
      }
    };
  }
  const allowed = Array.isArray(auth.allowed) ? auth.allowed : [];
  const matched = allowed.find((u) => low(u) === pv);
  if (!matched) {
    return {
      mode: "all",
      viewAuth: {
        ...auth,
        actor: "",
        actorName: "",
        isAdmin: false,
        isSuperAdmin: false,
        canControl: false,
        playerViewAll: true
      }
    };
  }
  return {
    mode: low(matched),
    viewAuth: {
      ...auth,
      actor: low(matched),
      actorName: String(matched).trim(),
      isAdmin: false,
      isSuperAdmin: false,
      canControl: false,
      playerViewAll: false
    }
  };
}

async function handleLoad(chars, maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const [index, presDoc] = await Promise.all([
    readIndex(maps, campId),
    loadJson(maps, presKey(campId))
  ]);
  const presence = prunePresence(presDoc, Date.now()).list;
  const pvInfo = resolvePlayerViewAuth(auth, body.playerView);
  const effAuth = pvInfo ? pvInfo.viewAuth : auth;
  const pvMode = pvInfo ? pvInfo.mode : "";
  let mapId = String(body.mapId || "");
  if (pvInfo) {
    mapId = pvInfo.mode === "all" ? String(index.activeMapId || "") : playerVisibleMap(index, effAuth);
  } else if (!auth.canControl) {
    mapId = playerVisibleMap(index, auth);
  } else if (!mapId) {
    mapId = String(index.activeMapId || "");
  }
  const known = (index.maps || []).some((m) => m && m.id === mapId);
  if (!mapId || !known) {
    return json({ ...payloadFor(effAuth, index, null, null, ""), role: roleOf(auth), playerView: pvMode, presence });
  }
  const [sceneRaw, gmRaw] = await Promise.all([
    loadJson(maps, sceneKey(campId, mapId)),
    effAuth.canControl ? loadJson(maps, gmKey(campId, mapId)) : Promise.resolve(null)
  ]);
  const scene = sceneRaw || blankScene();
  const gm = effAuth.canControl ? (gmRaw || blankGm()) : null;
  if (
    body.knownMapId &&
    String(body.knownMapId) === mapId &&
    body.knownRev !== undefined &&
    int(body.knownRev, -1) === int(scene.rev, 0) &&
    body.knownIndexRev !== undefined &&
    int(body.knownIndexRev, -1) === int(index.rev, 0) &&
    (body.knownPlayerView === undefined || String(body.knownPlayerView || "") === pvMode) &&
    (!effAuth.canControl || (body.knownGmRev !== undefined && int(body.knownGmRev, -1) === int(gm?.rev, 0)))
  ) {
    return json({ ok: true, unchanged: true, role: roleOf(auth), playerView: pvMode, mapId, presence });
  }
  let fowExplored = null;
  if (scene?.settings?.fowMode === "dynamic") {
    const curResetSeq = int(scene?.fow?.resetSeq, 0);
    const actorKey = effAuth.actor || (effAuth.isAdmin ? "__admin__" : "");
    if ((!effAuth.canControl && !effAuth.playerViewAll) && actorKey) {
      const expDoc = await loadJson(maps, fowExpKey(campId, mapId, actorKey));
      if (expDoc && int(expDoc.resetSeq, -1) === curResetSeq) {
        fowExplored = {
          resetSeq: curResetSeq,
          stamps: Array.isArray(expDoc.stamps) ? expDoc.stamps.slice(-160) : []
        };
      }
    } else if (effAuth.canControl || effAuth.playerViewAll) {
      const actorsDoc = await loadJson(maps, fowActorsKey(campId, mapId));
      const list = new Set(Array.isArray(actorsDoc?.actors) ? actorsDoc.actors.map(String).filter(Boolean) : []);
      if (!effAuth.playerViewAll && actorKey) list.add(actorKey);
      const docs = await Promise.all([...list].slice(0, 32).map((u) => loadJson(maps, fowExpKey(campId, mapId, u))));
      const merged = [];
      const seen = new Set();
      for (const d of docs) {
        if (!d || int(d.resetSeq, -1) !== curResetSeq || !Array.isArray(d.stamps)) continue;
        for (const st of d.stamps) {
          if (!st || !Array.isArray(st.poly) || st.poly.length < 3) continue;
          const sig = `${int(st.at, 0)}:${st.poly.length}:${st.poly[0]?.[0]},${st.poly[0]?.[1]}`;
          if (seen.has(sig)) continue;
          seen.add(sig);
          merged.push({ at: int(st.at, 0), poly: st.poly });
        }
      }
      merged.sort((a, b) => a.at - b.at);
      fowExplored = { resetSeq: curResetSeq, stamps: merged.slice(-240) };
    }
  }
  return json({ ...payloadFor(effAuth, index, scene, gm, mapId), role: roleOf(auth), playerView: pvMode, presence, ...(fowExplored ? { fowExplored } : {}) });
}

function collectAllowedIndexImageIds(index, auth, campId, visMapId) {
  const ids = new Set();
  if (auth.canControl) {
    (index.maps || []).forEach((m) => { if (idOk(m?.thumbId)) ids.add(m.thumbId); });
    (index.gallery || []).forEach((g) => { if (idOk(g?.id)) ids.add(g.id); });
    (index.actors || []).forEach((a) => { if (idOk(a?.imgId)) ids.add(a.imgId); });
    (index.handouts || []).forEach((h) => { if (idOk(h?.imgId)) ids.add(h.imgId); });
    Object.values(imageMap(index?.charImages)).forEach((id) => ids.add(id));
  } else {
    const actorLow = low(auth.actor);
    const visMap = (index.maps || []).find((m) => m && m.id === visMapId);
    if (idOk(visMap?.thumbId)) ids.add(visMap.thumbId);
    (index.actors || []).forEach((a) => {
      if (idOk(a?.imgId) && actorVisibleToUser(normActorPerm(a), actorLow)) ids.add(a.imgId);
    });
    (index.handouts || []).forEach((h) => {
      if (idOk(h?.imgId) && handoutVisibleToUser(normHandoutPerm(h), actorLow)) ids.add(h.imgId);
    });
    const rawAccess = index?.charAccess && typeof index.charAccess === "object" ? index.charAccess : {};
    const reg = auth?.reg || {};
    for (const [cid, cidImg] of Object.entries(imageMap(index?.charImages))) {
      const rec = normCharAccessRec(rawAccess[cid]);
      const ctrl = rec && (rec.ctrlMode === "all" || (rec.ctrlMode === "users" && (rec.ctrlUsers || []).includes(actorLow)));
      const isOwn = actorLow && low(reg?.claims?.[cid]) === actorLow;
      if (isCharVisibleForPlayer(cid, campId, rawAccess, reg, actorLow) || ctrl || isOwn) ids.add(cidImg);
    }
  }
  return ids;
}

async function scanMapsForMissingImageIds(maps, campId, index, auth, visMapId, preferredMapId, allowedIds, neededIds) {
  const missing = neededIds.filter((id) => !allowedIds.has(id));
  if (!missing.length) return;
  const mapsToScan = auth.canControl
    ? (index.maps || []).map((m) => m?.id).filter(Boolean)
    : [visMapId].filter(Boolean);
  const scanOne = async (mapId) => {
    const [scene, gm] = await Promise.all([
      loadJson(maps, sceneKey(campId, mapId)),
      auth.canControl ? loadJson(maps, gmKey(campId, mapId)) : Promise.resolve(null)
    ]);
    refsOf(scene, gm).forEach((id) => allowedIds.add(id));
  };
  const pref = String(preferredMapId || "").trim();
  const rest = [];
  let scanFirst = "";
  for (const mapId of mapsToScan) {
    if (pref && mapId === pref) scanFirst = mapId;
    else rest.push(mapId);
  }
  if (scanFirst) {
    await scanOne(scanFirst);
    if (neededIds.every((id) => allowedIds.has(id))) return;
  }
  const BATCH = 6;
  for (let i = 0; i < rest.length; i += BATCH) {
    const chunk = rest.slice(i, i + BATCH);
    await Promise.all(chunk.map(scanOne));
    if (neededIds.every((id) => allowedIds.has(id))) return;
  }
}

async function handleImage(maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const imgId = String(body.imgId || "");
  if (!idOk(imgId)) return json({ error: "Bild nicht gefunden." }, 404);
  const index = await readIndex(maps, campId);
  const visMapId = auth.canControl ? "" : playerVisibleMap(index, auth);
  const ids = collectAllowedIndexImageIds(index, auth, campId, visMapId);
  if (!ids.has(imgId)) {
    await scanMapsForMissingImageIds(maps, campId, index, auth, visMapId, body.mapId, ids, [imgId]);
  }
  if (!ids.has(imgId)) return json({ error: "Bild nicht gefunden." }, 404);
  const rec = await loadJson(maps, imgKey(imgId));
  if (!rec || typeof rec.dataUrl !== "string") return json({ error: "Bild nicht gefunden." }, 404);
  return json({ ok: true, imgId, dataUrl: rec.dataUrl, name: cleanName(rec.name, "Bild") });
}

const IMAGE_BATCH_MAX = 16;
const IMAGE_BATCH_BYTES = 3500000;
async function handleImages(maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const rawList = Array.isArray(body.imgIds) ? body.imgIds : [];
  const requested = [...new Set(rawList.map((v) => String(v || "").trim()).filter((v) => idOk(v)))].slice(0, IMAGE_BATCH_MAX);
  if (!requested.length) return json({ ok: true, images: {}, missing: [], remaining: [] });
  const index = await readIndex(maps, campId);
  const visMapId = auth.canControl ? "" : playerVisibleMap(index, auth);
  const ids = collectAllowedIndexImageIds(index, auth, campId, visMapId);
  if (requested.some((id) => !ids.has(id))) {
    await scanMapsForMissingImageIds(maps, campId, index, auth, visMapId, body.mapId, ids, requested);
  }
  const allowed = [];
  const missing = [];
  for (const id of requested) {
    if (ids.has(id)) allowed.push(id);
    else missing.push(id);
  }
  const loaded = await Promise.all(
    allowed.map(async (id) => ({ id, rec: await loadJson(maps, imgKey(id)) }))
  );
  const images = {};
  const remaining = [];
  let totalBytes = 0;
  let emittedCount = 0;
  for (const { id, rec } of loaded) {
    if (!rec || typeof rec.dataUrl !== "string") {
      missing.push(id);
      continue;
    }
    const len = rec.dataUrl.length;
    if (emittedCount > 0 && totalBytes + len > IMAGE_BATCH_BYTES) {
      remaining.push(id);
      continue;
    }
    images[id] = { dataUrl: rec.dataUrl, name: cleanName(rec.name, "Bild") };
    totalBytes += len;
    emittedCount += 1;
  }
  return json({ ok: true, images, missing, remaining });
}

async function handleUpload(maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const tokenFor = charOk(body.tokenFor) ? String(body.tokenFor || "") : "";
   if (!auth.canControl && (!tokenFor || low(await claimOwner(tokenFor, auth.reg)) !== auth.actor)) return json({ error: "Nur Spielleitung lädt Bilder in die Galerie." }, 403);
  const dataUrl = String(body.dataUrl || "");
  if (!/^data:image\/(?:webp|jpeg|png|gif);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
    return json({ error: "Bildformat nicht unterstützt (erlaubt: PNG, JPEG, WebP, GIF)." }, 400);
  }
  if (dataUrl.length > MAX_IMAGE) {
    const kb = Math.round(dataUrl.length * 0.75 / 1024);
    const maxKb = Math.round(MAX_IMAGE * 0.75 / 1024);
    return json({ error: `Dateigröße zu groß (${kb} KB, maximal ${maxKb} KB).` }, 400);
  }
  const imgId = idOk(body.imgId) ? body.imgId : ("im_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const name = cleanName(body.name, "Bild");
  const at = Date.now();
  await maps.setJSON(imgKey(imgId), { dataUrl, owner: auth.actor, at, name });
  if (body.skipGallery && !tokenFor) {
    return json({ ok: true, imgId, name });
  }
  const index = await readIndex(maps, campId);
  if (!Array.isArray(index.gallery)) index.gallery = [];
  if (!body.skipGallery && !index.gallery.some((g) => g && g.id === imgId)) {
    const gFolders = publicGalleryFolders(index.galleryFolders);
    const fid = (idOk(body.folderId) && gFolders.some((f) => f.id === body.folderId)) ? body.folderId : "";
    const entry = { id: imgId, name, at };
    if (fid) entry.folderId = fid;
    index.gallery.push(entry);
  }
  if (tokenFor) {
    if (!index.charImages || typeof index.charImages !== "object") index.charImages = {};
    index.charImages[tokenFor] = imgId;
  }
  index.rev = int(index.rev, 0) + 1;
  await maps.setJSON(idxKey(campId), index);
  return json({ ok: true, imgId, name, index: publicIndex(index, auth, "") });
}

function owns(obj, auth) {
  return Boolean(auth.canControl || (auth.actor && low(obj?.owner) === auth.actor));
}
async function canControlTokenServer(tok, index, auth) {
  if (!tok) return false;
  if (auth.canControl) return true;
  const actor = low(auth.actor);
  if (!actor) return false;
  if (tok.actorId) {
    const a = (Array.isArray(index?.actors) ? index.actors : []).find((x) => x && x.id === tok.actorId);
    if (a) {
      const p = normActorPerm(a);
      if (p.ctrlMode === "all") return true;
      if (p.ctrlMode === "users") return p.ctrlUsers.includes(actor);
      if (p.ctrlMode === "none") return false;
      // default für freie NPC-Tokens: nur Besitzer (SL/Ersteller)
      return low(tok.owner) === actor;
    }
  }
  if (tok.charId) {
    const raw = index?.charAccess?.[tok.charId];
    const rec = normCharAccessRec(raw);
    if (rec) {
      if (rec.ctrlMode === "all") return true;
      if (rec.ctrlMode === "users") return (rec.ctrlUsers || []).includes(actor);
      if (rec.ctrlMode === "none") return false;
    }
     const charOwner = low(await claimOwner(tok.charId, auth.reg));
    return Boolean(charOwner && charOwner === actor);
  }
  return low(tok.owner) === actor;
}
function canWriteLayer(layer, auth) {
  if (layer === "play") return auth.canEnter;
  return auth.canControl && (layer === "map" || layer === "gm");
}
function findHit(bag, id) {
  if (!bag) return null;
  for (const key of BAG_KEYS) {
    const i = (bag[key] || []).findIndex((x) => x && x.id === id);
    if (i >= 0) return { key, i, obj: bag[key][i] };
  }
  return null;
}
function knownMap(index, id) {
  return (index.maps || []).some((m) => m && m.id === id);
}

async function handleMutate(maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const op = body.op && typeof body.op === "object" ? body.op : null;
  const kind = String(op?.kind || "");
  if (!INDEX_KINDS.has(kind) && !SCENE_KINDS.has(kind)) return json({ error: "Unbekannte Aktion." }, 400);
  const GM_ONLY_SCENE = new Set(["settings", "setBg", "clearBg", "importScene", "fowOp", "fowReset", "putWall", "delWall", "clearWalls", "setTokenVision"]);
  const SCENE_WIDE_NO_LAYER = new Set(["settings", "setBg", "clearBg", "importScene", "fowOp", "fowReset", "putWall", "delWall", "clearWalls"]);
  if (!auth.canControl && kind !== "setCharImage" && kind !== "setPlayerColor" && (INDEX_KINDS.has(kind) || GM_ONLY_SCENE.has(kind))) {
    return json({ error: "Nur Spielleitung." }, 403);
  }
  const layer = String(op.layer || "");
  if (kind === "setLayer") {
    const from = String(op.from || "");
    const to = String(op.to || "");
    if (!auth.canControl && (from !== "play" || to !== "play")) return json({ error: "Nur Spielleitung." }, 403);
  } else if (kind === "importScene") {
    if (!auth.canControl) return json({ error: "Nur Spielleitung." }, 403);
  } else if (SCENE_KINDS.has(kind) && !SCENE_WIDE_NO_LAYER.has(kind)) {
    if (!canWriteLayer(layer, auth)) return json({ error: "Diese Ebene ist gesperrt." }, 403);
  }
  const index = await readIndex(maps, campId);
  const baseRev = body.baseRev === undefined || body.baseRev === null || body.baseRev === "" ? null : int(body.baseRev, -1);
  if (INDEX_KINDS.has(kind)) return mutateIndex(maps, campId, auth, index, op, kind, baseRev, String(body.mapId || ""));
  const mapId = String(body.mapId || (auth.canControl ? index.activeMapId : playerVisibleMap(index, auth)) || "");
  if (!keyOk(mapId) || !knownMap(index, mapId)) return json({ error: "Karte nicht gefunden." }, 404);
  if (!auth.canControl && mapId !== playerVisibleMap(index, auth)) return json({ error: "Nur die zugewiesene Karte." }, 403);
  if (kind === "setLayer") return moveLayer(maps, campId, auth, index, mapId, op);
  if (kind === "importScene") return writeImportedScene(maps, campId, auth, index, mapId, op);
  if (layer === "gm") return mutateGm(maps, campId, auth, index, mapId, op, kind, baseRev);
  return mutateScene(maps, campId, auth, index, mapId, op, kind, layer, baseRev);
}
async function writeImportedScene(maps, campId, auth, index, mapId, op) {
  const scene = (await loadJson(maps, sceneKey(campId, mapId))) || blankScene();
  const settings = op.settings && typeof op.settings === "object" ? op.settings : {};
  const fowMode = settings.fowMode === "static" ? "static" : (settings.fowMode === "dynamic" ? "dynamic" : "off");
  scene.settings = {
    ...blankScene().settings,
    ...scene.settings,
    gridOn: Boolean(settings.gridOn),
    metersPerCell: clamp(num(settings.metersPerCell, 1), 0.1, 100),
    cols: clamp(int(settings.cols, 40), 4, 200),
    rows: clamp(int(settings.rows, 28), 4, 200),
    bgColor: hexOk(settings.bgColor) ? settings.bgColor : "#d4d4d8",
    outerBgColor: hexOk(settings.outerBgColor) ? settings.outerBgColor : "#d4d4d8",
    gridColor: hexOk(settings.gridColor) ? settings.gridColor : "#64748b",
    bgImageId: idOk(settings.bgImageId) ? settings.bgImageId : "",
    bgW: clamp(int(settings.bgW, 0), 0, MAX_OBJ_DIM),
    bgH: clamp(int(settings.bgH, 0), 0, MAX_OBJ_DIM),
    fowMode,
    fowDimOpacity: clamp(Math.round(num(settings.fowDimOpacity, 0.62) * 100) / 100, 0.1, 0.95)
  };
  scene.fow = publicFow(op.fow || blankFow());
  scene.play = publicBag(op.play || {});
  scene.map = publicBag(op.map || {});
  scene.rev = int(scene.rev, 0) + 1;
  scene.updatedAtMs = Date.now();
  await maps.setJSON(sceneKey(campId, mapId), scene);
  let gm = null;
  if (op.gm && typeof op.gm === "object") {
    gm = { rev: 1, updatedAtMs: Date.now(), ...publicBag(op.gm) };
    await maps.setJSON(gmKey(campId, mapId), gm);
  } else gm = (await loadJson(maps, gmKey(campId, mapId))) || blankGm();
  return json(payloadFor(auth, index, scene, gm, mapId));
}
async function moveLayer(maps, campId, auth, index, mapId, op) {
  const from = String(op.from || "");
  const to = String(op.to || "");
  const layers = new Set(["play", "map", "gm"]);
  if (!layers.has(from) || !layers.has(to) || from === to) return json({ error: "Ebene ungültig." }, 400);
  const scene = (await loadJson(maps, sceneKey(campId, mapId))) || blankScene();
  const gm = (await loadJson(maps, gmKey(campId, mapId))) || blankGm();
  if (from !== "gm") ensureBag(scene, from);
  if (to !== "gm") ensureBag(scene, to);
  const src = from === "gm" ? gm : scene[from];
  const dest = to === "gm" ? gm : ensureBag(scene, to);
  const rawIds = Array.isArray(op.ids) && op.ids.length
    ? op.ids.map((x) => String(x || "")).filter(Boolean)
    : [String(op.id || "")].filter(Boolean);
  const uniqueIds = [...new Set(rawIds)];
  if (!uniqueIds.length) return json({ error: "Objekt nicht gefunden." }, 404);
  const hits = [];
  for (const id of uniqueIds) {
    const hit = findHit(src, id);
    if (!hit) continue;
    if (!owns(hit.obj, auth)) {
      if (uniqueIds.length === 1) return json({ error: "Nur der Besitzer oder die Spielleitung kann das verschieben." }, 403);
      continue;
    }
    hits.push(hit);
  }
  if (!hits.length) return json({ error: "Objekt nicht gefunden." }, 404);
  hits.sort((a, b) => int(a.obj?.z, 0) - int(b.obj?.z, 0));
  const zs = BAG_KEYS.flatMap((k) => (dest[k] || []).map((o) => int(o?.z, 0)));
  let nextZ = zs.length ? Math.max(...zs) : 0;
  for (const h of hits) {
    const curIdx = (src[h.key] || []).findIndex((x) => x && x.id === h.obj.id);
    if (curIdx < 0) continue;
    const [moved] = src[h.key].splice(curIdx, 1);
    if (!Array.isArray(dest[h.key])) dest[h.key] = [];
    nextZ += 1;
    moved.z = nextZ;
    moved.seq = int(moved.seq, 0) + 1;
    dest[h.key].push(moved);
  }
  scene.rev = int(scene.rev, 0) + 1;
  gm.rev = int(gm.rev, 0) + 1;
  await maps.setJSON(sceneKey(campId, mapId), scene);
  await maps.setJSON(gmKey(campId, mapId), gm);
  return json(payloadFor(auth, index, scene, gm, mapId));
}


function conflict(auth, index, scene, gm, mapId) {
  return json({ ...payloadFor(auth, index, scene, gm, mapId), conflict: true, error: "Konflikt" }, 409);
}

async function mutateIndex(maps, campId, auth, index, op, kind, baseRev, reqMapId = "") {
  if (kind !== "setPlayerColor" && baseRev !== null && int(index.rev, 0) !== baseRev) return conflict(auth, index, null, null, "");
  if (!Array.isArray(index.maps)) index.maps = [];
  if (!index.playerMaps || typeof index.playerMaps !== "object") index.playerMaps = {};
  if (!index.charAccess || typeof index.charAccess !== "object") index.charAccess = {};
  if (!Array.isArray(index.gallery)) index.gallery = [];
  if (kind === "createMap") {
    const id = idOk(op.id) ? op.id : ("map_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    if (!index.maps.some((m) => m && m.id === id)) {
      if (index.maps.length >= MAX_MAPS) return json({ error: "Zu viele Karten." }, 400);
      const folders = publicMapFolders(index.mapFolders);
      const fid = (idOk(op.folderId) && folders.some((f) => f.id === op.folderId)) ? op.folderId : "";
      const entry = { id, name: cleanName(op.name, "Karte"), updatedAtMs: Date.now() };
      if (fid) entry.folderId = fid;
      if (idOk(op.thumbId)) entry.thumbId = op.thumbId;
      index.maps.push(entry);
      if (!index.activeMapId) index.activeMapId = id;
    }
  } else if (kind === "duplicateMap") {
    const srcId = String(op.mapId || "");
    const srcIdx = index.maps.findIndex((m) => m && m.id === srcId);
    if (srcIdx < 0) return json({ error: "Karte nicht gefunden." }, 404);
    if (index.maps.length >= MAX_MAPS) return json({ error: "Zu viele Karten." }, 400);
    const src = index.maps[srcIdx];
    const newId = idOk(op.newId) && !index.maps.some((m) => m && m.id === op.newId)
      ? op.newId
      : ("map_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    const copyName = cleanName(op.name || ((src.name || "Karte") + " (Kopie)"), "Karte (Kopie)");
    const entry = { id: newId, name: copyName, updatedAtMs: Date.now() };
    if (idOk(src.thumbId)) entry.thumbId = src.thumbId;
    if (idOk(src.folderId)) entry.folderId = src.folderId;
    index.maps.splice(srcIdx + 1, 0, entry);
    const srcScene = (await loadJson(maps, sceneKey(campId, srcId))) || blankScene();
    const srcGm = (await loadJson(maps, gmKey(campId, srcId))) || blankGm();
    const clonedScene = JSON.parse(JSON.stringify(srcScene));
    clonedScene.rev = 1;
    const clonedGm = JSON.parse(JSON.stringify(srcGm));
    clonedGm.rev = 1;
    await maps.setJSON(sceneKey(campId, newId), clonedScene);
    await maps.setJSON(gmKey(campId, newId), clonedGm);
  } else if (kind === "setMapLayout") {
    if (Array.isArray(op.mapFolders)) {
      index.mapFolders = publicMapFolders(op.mapFolders);
    } else {
      index.mapFolders = publicMapFolders(index.mapFolders);
    }
    const validFolders = new Set(index.mapFolders.map((f) => f.id));
    if (op.mapFolderIds && typeof op.mapFolderIds === "object") {
      index.maps.forEach((m) => {
        if (!m || !m.id) return;
        if (Object.prototype.hasOwnProperty.call(op.mapFolderIds, m.id)) {
          const fid = String(op.mapFolderIds[m.id] || "");
          if (fid && validFolders.has(fid)) m.folderId = fid;
          else delete m.folderId;
        }
      });
    }
    // Sicherheit: Verwaiste Ordner-Referenzen niemals verlieren, sondern auf Hauptebene ("") heben
    index.maps.forEach((m) => {
      if (m && m.folderId && !validFolders.has(m.folderId)) delete m.folderId;
    });
    if (Array.isArray(op.mapOrder) && op.mapOrder.length) {
      const byId = new Map(index.maps.filter((m) => m && m.id).map((m) => [m.id, m]));
      const next = [];
      for (const id of op.mapOrder) {
        const hit = byId.get(String(id || ""));
        if (hit) { next.push(hit); byId.delete(hit.id); }
      }
      byId.forEach((m) => next.push(m));
      index.maps = next;
    }
  } else if (kind === "renameMap") {
    const hit = index.maps.find((m) => m && m.id === String(op.mapId || ""));
    if (!hit) return json({ error: "Karte nicht gefunden." }, 404);
    hit.name = cleanName(op.name, hit.name || "Karte");
    hit.updatedAtMs = Date.now();
  } else if (kind === "deleteMap") {
    const id = String(op.mapId || "");
    if (!knownMap(index, id)) return json({ error: "Karte nicht gefunden." }, 404);
    index.maps = index.maps.filter((m) => m && m.id !== id);
    if (index.activeMapId === id) index.activeMapId = index.maps[0]?.id || "";
    for (const [user, mid] of Object.entries(index.playerMaps)) if (mid === id) delete index.playerMaps[user];
    try { await maps.delete(sceneKey(campId, id)); } catch (e) {}
    try { await maps.delete(gmKey(campId, id)); } catch (e) {}
  } else if (kind === "setActive") {
    const id = String(op.mapId || "");
    if (!knownMap(index, id)) return json({ error: "Karte nicht gefunden." }, 404);
    index.activeMapId = id;
  } else if (kind === "setPlayerMap") {
    const user = low(op.user);
    const id = String(op.mapId || "");
    if (!user || !auth.allowed.some((u) => low(u) === user)) return json({ error: "Spieler nicht in der Kampagne." }, 400);
    if (id && !knownMap(index, id)) return json({ error: "Karte nicht gefunden." }, 404);
    if (!id) delete index.playerMaps[user];
    else index.playerMaps[user] = id;
  } else if (kind === "assignAll") {
    const id = String(op.mapId || "");
    if (!knownMap(index, id)) return json({ error: "Karte nicht gefunden." }, 404);
    index.activeMapId = id;
    if (!index.playerMaps || typeof index.playerMaps !== "object") index.playerMaps = {};
    (auth.allowed || []).forEach((user) => { const key = low(user); if (key) index.playerMaps[key] = id; });
  } else if (kind === "setCharImage") {
    const charId = String(op.charId || "");
    if (!charOk(charId) || !charId) return json({ error: "Kein Charakter." }, 400);
     if (!auth.canControl && low(await claimOwner(charId, auth.reg)) !== auth.actor) return json({ error: "Nur das eigene Token." }, 403);
    if (!index.charImages || typeof index.charImages !== "object") index.charImages = {};
    const imgId = String(op.imgId || "");
    if (imgId && idOk(imgId)) index.charImages[charId] = imgId;
    else delete index.charImages[charId];
  } else if (kind === "setCharAccess") {
    const charId = String(op.charId || "");
    if (!charOk(charId) || !charId) return json({ error: "Kein Charakter." }, 400);
    const prev = normCharAccessRec(index.charAccess[charId]) || { show: false, link: false, ctrlMode: "default" };
    const visMode = op.visMode !== undefined
      ? normVisMode(op.visMode, "none")
      : (op.show !== undefined ? (op.show ? "all" : "none") : (prev.visMode || (prev.show ? "all" : "none")));
    const visUsers = visMode === "users"
      ? (op.visUsers !== undefined ? cleanUserList(op.visUsers) : (prev.visUsers || []))
      : [];
    const ctrlMode = op.ctrlMode !== undefined ? normCtrlMode(op.ctrlMode) : normCtrlMode(prev.ctrlMode);
    const ctrlUsers = ctrlMode === "users"
      ? (op.ctrlUsers !== undefined ? cleanUserList(op.ctrlUsers) : (prev.ctrlUsers || []))
      : [];
    const link = op.link !== undefined ? Boolean(op.link) : Boolean(prev.link);
    index.charAccess[charId] = {
      show: visMode !== "none",
      link,
      visMode,
      ...(visUsers.length ? { visUsers } : {}),
      ctrlMode,
      ...(ctrlUsers.length ? { ctrlUsers } : {})
    };
  } else if (kind === "galleryRename") {
    const hit = index.gallery.find((g) => g && g.id === String(op.imgId || ""));
    if (!hit) return json({ error: "Bild nicht in der Galerie." }, 404);
    hit.name = cleanName(op.name, hit.name || "Bild");
  } else if (kind === "galleryOrder") {
    const ids = Array.isArray(op.ids) ? op.ids.map(String) : [];
    const byId = new Map(index.gallery.filter((g) => g && g.id).map((g) => [g.id, g]));
    const next = [];
    ids.forEach((id) => { if (byId.has(id)) { next.push(byId.get(id)); byId.delete(id); } });
    byId.forEach((g) => next.push(g));
    index.gallery = next;
  } else if (kind === "galleryDelete") {
    const imgId = String(op.imgId || "");
    const before = index.gallery.length;
    index.gallery = index.gallery.filter((g) => g && g.id !== imgId);
    if (index.gallery.length === before) return json({ error: "Bild nicht in der Galerie." }, 404);
  } else if (kind === "setGalleryLayout") {
    if (Array.isArray(op.galleryFolders)) {
      index.galleryFolders = publicGalleryFolders(op.galleryFolders);
    } else {
      index.galleryFolders = publicGalleryFolders(index.galleryFolders);
    }
    const validFolders = new Set(index.galleryFolders.map((f) => f.id));
    if (op.galleryFolderIds && typeof op.galleryFolderIds === "object") {
      index.gallery.forEach((g) => {
        if (!g || !g.id) return;
        if (Object.prototype.hasOwnProperty.call(op.galleryFolderIds, g.id)) {
          const fid = String(op.galleryFolderIds[g.id] || "");
          if (fid && validFolders.has(fid)) g.folderId = fid;
          else delete g.folderId;
        }
      });
    }
    index.gallery.forEach((g) => {
      if (g && g.folderId && !validFolders.has(g.folderId)) delete g.folderId;
    });
  } else if (kind === "putActor") {
    if (!Array.isArray(index.actors)) index.actors = [];
    const id = idOk(op.id) ? op.id : ("act_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    const hit = index.actors.find((a) => a && a.id === id);
    const prevP = hit ? normActorPerm(hit) : { visMode: "none", visUsers: [], ctrlMode: "default", ctrlUsers: [] };
    const visMode = op.visMode !== undefined
      ? normVisMode(op.visMode, "none")
      : (op.show !== undefined ? (op.show ? "all" : "none") : prevP.visMode);
    const visUsers = visMode === "users"
      ? (op.visUsers !== undefined ? cleanUserList(op.visUsers) : prevP.visUsers)
      : [];
    const ctrlMode = op.ctrlMode !== undefined ? normCtrlMode(op.ctrlMode) : prevP.ctrlMode;
    const ctrlUsers = ctrlMode === "users"
      ? (op.ctrlUsers !== undefined ? cleanUserList(op.ctrlUsers) : prevP.ctrlUsers)
      : [];
    const imgId = op.imgId !== undefined
      ? (idOk(op.imgId) ? op.imgId : "")
      : (hit?.imgId || "");
    const rec = {
      id,
      name: cleanName(op.name, hit?.name || "Figur"),
      imgId,
      bio: op.bio !== undefined ? cleanLongText(op.bio, 4000) : cleanLongText(hit?.bio || "", 4000),
      gmNotes: op.gmNotes !== undefined ? cleanLongText(op.gmNotes, 4000) : cleanLongText(hit?.gmNotes || "", 4000),
      show: visMode !== "none",
      visMode,
      visUsers,
      ctrlMode,
      ctrlUsers,
      section: String(op.section || hit?.section || "")
    };
    if (hit) Object.assign(hit, rec);
    else {
      if (index.actors.length >= 80) return json({ error: "Zu viele Figuren." }, 400);
      index.actors.push(rec);
    }
  } else if (kind === "delActor") {
    const delId = String(op.id || "");
    index.actors = (index.actors || []).filter((a) => a && a.id !== delId);
    if (delId && Array.isArray(index.sections)) {
      const key = "actor:" + delId;
      index.sections.forEach((s) => {
        if (s && Array.isArray(s.members)) s.members = s.members.filter((m) => m !== key);
      });
    }
  } else if (kind === "putHandout") {
    if (!Array.isArray(index.handouts)) index.handouts = [];
    const id = idOk(op.id) ? op.id : ("ho_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    const hit = index.handouts.find((h) => h && h.id === id);
    const prevP = hit ? normHandoutPerm(hit) : { visMode: "none", visUsers: [] };
    const visMode = op.visMode !== undefined
      ? normVisMode(op.visMode, "none")
      : (op.show !== undefined ? (op.show ? "all" : "none") : prevP.visMode);
    const visUsers = visMode === "users"
      ? (op.visUsers !== undefined ? cleanUserList(op.visUsers) : prevP.visUsers)
      : [];
    const imgId = op.imgId !== undefined
      ? (idOk(op.imgId) ? op.imgId : "")
      : (hit?.imgId || "");
    const rec = {
      id,
      title: cleanName(op.title, hit?.title || "Handout"),
      imgId,
      bio: op.bio !== undefined ? cleanLongText(op.bio, 8000) : cleanLongText(hit?.bio || "", 8000),
      gmNotes: op.gmNotes !== undefined ? cleanLongText(op.gmNotes, 8000) : cleanLongText(hit?.gmNotes || "", 8000),
      visMode,
      visUsers,
      show: visMode !== "none",
      updatedAtMs: Date.now()
    };
    if (hit) Object.assign(hit, rec);
    else {
      if (index.handouts.length >= 100) return json({ error: "Zu viele Handouts." }, 400);
      index.handouts.push(rec);
    }
  } else if (kind === "delHandout") {
    const delId = String(op.id || "");
    index.handouts = (index.handouts || []).filter((h) => h && h.id !== delId);
    if (delId && Array.isArray(index.sections)) {
      const key = "handout:" + delId;
      index.sections.forEach((s) => {
        if (s && Array.isArray(s.members)) s.members = s.members.filter((m) => m !== key);
      });
    }
  } else if (kind === "setResColors") {
    index.resColors = { ...colorMap(index.resColors), ...colorMap(op) };
  } else if (kind === "setPlayerColor") {
    const actorKey = auth.actor || (auth.isAdmin ? "__admin__" : "");
    if (!actorKey) return json({ error: "Nicht angemeldet." }, 403);
    index.playerColors = publicPlayerColors(index.playerColors);
    if (op.reset) {
      delete index.playerColors[actorKey];
    } else if (hexOk(op.color)) {
      index.playerColors[actorKey] = String(op.color).toLowerCase();
    } else {
      return json({ error: "Ungültige Farbe." }, 400);
    }
  } else if (kind === "setTokenDefault") {
    if (!index.tokenDefaults || typeof index.tokenDefaults !== "object") index.tokenDefaults = {};
    const id = String(op.id || "");
    if (!id) return json({ error: "Kein Token." }, 400);
    if (op.reset) delete index.tokenDefaults[id];
    else {
      const vis = publicVision(op.vision);
      index.tokenDefaults[id] = {
        w: clamp(int(op.w, 64), 16, 512),
        h: clamp(int(op.h, 64), 16, 512),
        bars: Array.isArray(op.bars) ? op.bars.map((x) => String(x || "")).filter(Boolean).slice(0, 8) : ["lp", "mlp"],
        barPlace: ["below", "above", "over-top", "over-bottom"].includes(op.barPlace) ? op.barPlace : "below",
        namePlace: op.namePlace === "above" ? "above" : "below",
        ...(op.unlinked ? { unlinked: true } : {}),
        ...(vis ? { vision: vis } : {})
      };
    }
  } else if (kind === "setMapThumb") {
    const hit = index.maps.find((m) => m && m.id === String(op.mapId || ""));
    if (!hit) return json({ error: "Karte nicht gefunden." }, 404);
    const imgId = String(op.imgId || "");
    if (imgId && !idOk(imgId)) return json({ error: "Kein Bild." }, 400);
    if (imgId) hit.thumbId = imgId;
    else delete hit.thumbId;
    hit.updatedAtMs = Date.now();
  } else if (kind === "setSections") {
    index.sections = publicSections({ sections: op.sections });
  }
  index.rev = int(index.rev, 0) + 1;
  await maps.setJSON(idxKey(campId), index);
  const keepReq = reqMapId && knownMap(index, reqMapId) ? reqMapId : "";
  const switchTo = (kind === "assignAll" || kind === "setActive") ? bodyMap(op) : "";
  const mapId = auth.canControl ? String(switchTo || keepReq || bodyMap(op) || index.activeMapId || "") : playerVisibleMap(index, auth);
  const scene = mapId && knownMap(index, mapId) ? ((await loadJson(maps, sceneKey(campId, mapId))) || blankScene()) : null;
  const gm = auth.canControl && mapId ? ((await loadJson(maps, gmKey(campId, mapId))) || blankGm()) : null;
  return json(payloadFor(auth, index, scene, gm, mapId && knownMap(index, mapId) ? mapId : ""));
}
function bodyMap(op) {
  return String(op?.mapId || "");
}

async function mutateScene(maps, campId, auth, index, mapId, op, kind, layer, baseRev) {
  const key = sceneKey(campId, mapId);
  const scene = (await loadJson(maps, key)) || blankScene();
  if (baseRev !== null && int(scene.rev, 0) !== baseRev) {
    const gm = auth.canControl ? ((await loadJson(maps, gmKey(campId, mapId))) || blankGm()) : null;
    return conflict(auth, index, scene, gm, mapId);
  }
  const err = await applySceneOp(scene, op, kind, layer, auth, index);
  if (err) return err;
  scene.rev = int(scene.rev, 0) + 1;
  scene.updatedAtMs = Date.now();
  await maps.setJSON(key, scene);
  const gm = auth.canControl ? ((await loadJson(maps, gmKey(campId, mapId))) || blankGm()) : null;
  return json(payloadFor(auth, index, scene, gm, mapId));
}
async function mutateGm(maps, campId, auth, index, mapId, op, kind, baseRev) {
  const key = gmKey(campId, mapId);
  const gm = (await loadJson(maps, key)) || blankGm();
  if (baseRev !== null && int(gm.rev, 0) !== baseRev) {
    const scene = (await loadJson(maps, sceneKey(campId, mapId))) || blankScene();
    return conflict(auth, index, scene, gm, mapId);
  }
  const err = await applyGmOp(gm, op, kind, auth, index);
  if (err) return err;
  gm.rev = int(gm.rev, 0) + 1;
  gm.updatedAtMs = Date.now();
  await maps.setJSON(key, gm);
  const scene = (await loadJson(maps, sceneKey(campId, mapId))) || blankScene();
  return json(payloadFor(auth, index, scene, gm, mapId));
}

async function applySceneOp(scene, op, kind, layer, auth, index) {
  if (!scene.settings) scene.settings = blankScene().settings;
  if (kind === "settings") {
    if (op.gridOn !== undefined) scene.settings.gridOn = Boolean(op.gridOn);
    if (op.metersPerCell !== undefined) scene.settings.metersPerCell = clamp(num(op.metersPerCell, 1), 0.1, 100);
    if (hexOk(op.bgColor)) scene.settings.bgColor = op.bgColor;
    if (hexOk(op.outerBgColor)) scene.settings.outerBgColor = op.outerBgColor;
    if (hexOk(op.gridColor)) scene.settings.gridColor = op.gridColor;
    if (op.cols !== undefined) scene.settings.cols = clamp(int(op.cols, 40), 4, 200);
    if (op.rows !== undefined) scene.settings.rows = clamp(int(op.rows, 28), 4, 200);
    if (op.fowMode !== undefined) {
      scene.settings.fowMode = op.fowMode === "static" ? "static" : (op.fowMode === "dynamic" ? "dynamic" : "off");
    }
    if (op.fowDimOpacity !== undefined) {
      scene.settings.fowDimOpacity = clamp(Math.round(num(op.fowDimOpacity, 0.62) * 100) / 100, 0.1, 0.95);
    }
    return null;
  }
  if (kind === "fowOp") {
    if (!scene.fow || typeof scene.fow !== "object") scene.fow = blankFow();
    if (!Array.isArray(scene.fow.ops)) scene.fow.ops = [];
    const entry = publicFowOp({ ...(op.entry || {}), at: Date.now() });
    if (!entry) return json({ error: "Ungültige Fog-of-War-Form." }, 400);
    if (!idOk(entry.id)) entry.id = "fow_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    scene.fow.ops.push(entry);
    if (scene.fow.ops.length > 320) scene.fow.ops = scene.fow.ops.slice(-320);
    return null;
  }
  if (kind === "fowReset") {
    if (!scene.fow || typeof scene.fow !== "object") scene.fow = blankFow();
    scene.fow.baseCovered = op.covered !== false;
    scene.fow.ops = [];
    scene.fow.resetSeq = int(scene.fow.resetSeq, 0) + 1;
    return null;
  }
  if (kind === "putWall") {
    if (!scene.fow || typeof scene.fow !== "object") scene.fow = blankFow();
    if (!Array.isArray(scene.fow.walls)) scene.fow.walls = [];
    const w = publicWall(op.wall || {});
    if (!w || !idOk(w.id)) return json({ error: "Ungültige Wand." }, 400);
    const i = scene.fow.walls.findIndex((x) => x && x.id === w.id);
    if (i >= 0) scene.fow.walls[i] = w;
    else {
      if (scene.fow.walls.length >= 240) return json({ error: "Zu viele Wände." }, 400);
      scene.fow.walls.push(w);
    }
    return null;
  }
  if (kind === "delWall") {
    if (!scene.fow || typeof scene.fow !== "object") scene.fow = blankFow();
    const ids = new Set([String(op.id || ""), ...(Array.isArray(op.ids) ? op.ids.map(String) : [])].filter(Boolean));
    scene.fow.walls = (scene.fow.walls || []).filter((x) => x && !ids.has(x.id));
    return null;
  }
  if (kind === "clearWalls") {
    if (!scene.fow || typeof scene.fow !== "object") scene.fow = blankFow();
    scene.fow.walls = [];
    return null;
  }
  if (kind === "setBg") {
    if (!idOk(op.imgId)) return json({ error: "Kein Bild." }, 400);
    scene.settings.bgImageId = op.imgId;
    scene.settings.bgW = clamp(int(op.w, 0), 1, MAX_OBJ_DIM);
    scene.settings.bgH = clamp(int(op.h, 0), 1, MAX_OBJ_DIM);
    return null;
  }
  if (kind === "clearBg") {
    scene.settings.bgImageId = "";
    scene.settings.bgW = 0;
    scene.settings.bgH = 0;
    return null;
  }
  return await applyBagOp(ensureBag(scene, layer), op, kind, auth, index);
}
async function applyGmOp(gm, op, kind, auth, index) {
  return await applyBagOp(ensureBag(gm, "gm"), op, kind, auth, index);
}
function putCapped(arr, item, max, auth, label) {
  const i = arr.findIndex((x) => x && x.id === item.id);
  if (i >= 0) {
    if (!owns(arr[i], auth)) return json({ error: `Dieses ${label} gehört jemand anderem.` }, 403);
    item.owner = low(arr[i].owner);
    if (int(item.seq, 0) < int(arr[i].seq, 0)) item.seq = arr[i].seq;
    arr[i] = item;
  } else {
    if (arr.length >= max) return json({ error: `Zu viele ${label}.` }, 400);
    item.owner = auth.actor;
    arr.push(item);
  }
  return null;
}
async function applyBagOp(bag, op, kind, auth, index) {
  if (kind === "move" || kind === "resize") {
    const hit = findHit(bag, String(op.id || ""));
    if (!hit) return json({ error: "Objekt nicht gefunden." }, 404);
    if (hit.key === "tokens" && !(await canControlTokenServer(hit.obj, index, auth))) {
      return json({ error: "Keine Kontrolle über dieses Token." }, 403);
    }
    const seq = int(op.seq, 0);
    if (seq < int(hit.obj.seq, 0)) return null;
    hit.obj.x = clamp(num(op.x, hit.obj.x), -MAX_OBJ_DIM, MAX_OBJ_DIM);
    hit.obj.y = clamp(num(op.y, hit.obj.y), -MAX_OBJ_DIM, MAX_OBJ_DIM);
    if (op.rot !== undefined) hit.obj.rot = clamp(Math.round(num(op.rot, 0)), -360, 360);
    if (op.z !== undefined) hit.obj.z = clamp(int(op.z, 0), -100000, 100000);
    if (kind === "resize") {
      hit.obj.w = clamp(int(op.w, hit.obj.w || 64), 8, MAX_OBJ_DIM);
      hit.obj.h = clamp(int(op.h, hit.obj.h || 64), 8, MAX_OBJ_DIM);
      if (Array.isArray(op.points) && (hit.key === "strokes" || (hit.key === "shapes" && hit.obj.kind === "polygon"))) {
        hit.obj.points = publicStroke({ points: op.points }).points;
      }
    }
    hit.obj.seq = seq;
    return null;
  }
  if (kind === "moveBatch") {
    const items = Array.isArray(op.items) ? op.items.slice(0, 200) : [];
    if (!items.length) return null;
    for (const it of items) {
      if (!it || typeof it !== "object") continue;
      const hit = findHit(bag, String(it.id || ""));
      if (!hit) continue;
      if (hit.key === "tokens" && !(await canControlTokenServer(hit.obj, index, auth))) continue;
      const seq = int(it.seq, 0);
      if (seq < int(hit.obj.seq, 0)) continue;
      if (it.x !== undefined) hit.obj.x = clamp(num(it.x, hit.obj.x), -MAX_OBJ_DIM, MAX_OBJ_DIM);
      if (it.y !== undefined) hit.obj.y = clamp(num(it.y, hit.obj.y), -MAX_OBJ_DIM, MAX_OBJ_DIM);
      if (it.rot !== undefined) hit.obj.rot = clamp(Math.round(num(it.rot, 0)), -360, 360);
      if (it.z !== undefined) hit.obj.z = clamp(int(it.z, 0), -100000, 100000);
      if (it.w !== undefined && hit.obj.w && Number.isFinite(Number(it.w)) && Number(it.w) > 0) {
        hit.obj.w = clamp(int(it.w, hit.obj.w), 8, MAX_OBJ_DIM);
      }
      if (it.h !== undefined && hit.obj.h && Number.isFinite(Number(it.h)) && Number(it.h) > 0) {
        hit.obj.h = clamp(int(it.h, hit.obj.h || hit.obj.w), 8, MAX_OBJ_DIM);
      }
      if (Array.isArray(it.points) && (hit.key === "strokes" || (hit.key === "shapes" && hit.obj.kind === "polygon"))) {
        hit.obj.points = publicStroke({ points: it.points }).points;
      }
      hit.obj.seq = seq;
    }
    return null;
  }
  if (kind === "setTokenMarkers") {
    const tok = (bag.tokens || []).find((x) => x && x.id === String(op.id || ""));
    if (!tok) return json({ error: "Token nicht gefunden." }, 404);
    if (!(await canControlTokenServer(tok, index, auth))) return json({ error: "Keine Kontrolle über dieses Token." }, 403);
    const markers = Array.isArray(op.markers)
      ? [...new Set(op.markers.map((x) => String(x || "").trim()).filter((x) => /^[A-Za-z0-9_-]{1,48}$/.test(x)))].slice(0, 16)
      : [];
    if (markers.length) tok.markers = markers;
    else delete tok.markers;
    tok.seq = int(tok.seq, 0) + 1;
    return null;
  }
  if (kind === "setTokenAura") {
    const tok = (bag.tokens || []).find((x) => x && x.id === String(op.id || ""));
    if (!tok) return json({ error: "Token nicht gefunden." }, 404);
    if (!(await canControlTokenServer(tok, index, auth))) return json({ error: "Keine Kontrolle über dieses Token." }, 403);
    const auraOn = Boolean(op.auraOn);
    const auraRadius = clamp(Math.round(num(op.auraRadius, 0) * 100) / 100, 0, 500);
    const auraColor = hexOk(op.auraColor) ? op.auraColor : "#38bdf8";
    if (auraOn) tok.auraOn = true;
    else delete tok.auraOn;
    if (auraRadius > 0) tok.auraRadius = auraRadius;
    else delete tok.auraRadius;
    tok.auraColor = auraColor;
    tok.seq = int(tok.seq, 0) + 1;
    return null;
  }
  if (kind === "setTokenVision") {
    if (!auth.canControl) return json({ error: "Nur Spielleitung." }, 403);
    const tok = (bag.tokens || []).find((x) => x && x.id === String(op.id || ""));
    if (!tok) return json({ error: "Token nicht gefunden." }, 404);
    const vis = publicVision(op.vision);
    if (vis) tok.vision = vis;
    else delete tok.vision;
    tok.seq = int(tok.seq, 0) + 1;
    return null;
  }
  if (kind === "setGroup") {
    const ids = new Set(Array.isArray(op.ids) ? op.ids.map(String).filter(Boolean) : []);
    const gid = idOk(op.groupId) ? String(op.groupId) : "";
    for (const key of BAG_KEYS) {
      for (const obj of (bag[key] || [])) {
        if (!obj || !ids.has(obj.id)) continue;
        if (key === "tokens" && !(await canControlTokenServer(obj, index, auth))) continue;
        if (gid) obj.groupId = gid;
        else delete obj.groupId;
        obj.seq = int(obj.seq, 0) + 1;
      }
    }
    return null;
  }
  if (kind === "del") {
    const ids = new Set([String(op.id || ""), ...(Array.isArray(op.ids) ? op.ids.map(String) : [])].filter(Boolean));
    for (const key of BAG_KEYS) {
      const next = [];
      for (const x of (bag[key] || [])) {
        if (!x) continue;
        if (!ids.has(x.id)) { next.push(x); continue; }
        const ok = key === "tokens" ? await canControlTokenServer(x, index, auth) : owns(x, auth);
        if (!ok) next.push(x);
      }
      bag[key] = next;
    }
    return null;
  }
  if (kind === "erase") {
    const ids = new Set(Array.isArray(op.ids) ? op.ids.map(String) : []);
    for (const key of ["strokes", "shapes", "texts"]) {
      bag[key] = (bag[key] || []).filter((x) => !x || !ids.has(x.id) || !owns(x, auth));
    }
    return null;
  }
  if (kind === "putToken") {
    const t = publicToken(op.token || {});
    if (!idOk(t.id)) return json({ error: "Ungültiges Token." }, 400);
    const i = bag.tokens.findIndex((x) => x && x.id === t.id);
    if (i >= 0) {
      if (!(await canControlTokenServer(bag.tokens[i], index, auth))) return json({ error: "Keine Kontrolle über dieses Token." }, 403);
      t.owner = low(bag.tokens[i].owner);
      if (!auth.canControl) {
        if (bag.tokens[i].vision) t.vision = bag.tokens[i].vision;
        else delete t.vision;
      }
      if (int(t.seq, 0) < int(bag.tokens[i].seq, 0)) t.seq = bag.tokens[i].seq;
      bag.tokens[i] = t;
      return null;
    }
    if (!auth.canControl) {
      if (!(await canControlTokenServer({ ...t, owner: "" }, index, auth))) {
        return json({ error: "Keine Kontrolle über dieses Token." }, 403);
      }
      const defKey = t.actorId || t.charId;
      const defVis = defKey ? publicVision(index?.tokenDefaults?.[defKey]?.vision) : null;
      if (defVis) t.vision = defVis;
      else delete t.vision;
    }
    if (bag.tokens.length >= MAX_TOKENS) return json({ error: "Zu viele Token." }, 400);
    t.owner = auth.actor;
    bag.tokens.push(t);
    return null;
  }
  if (kind === "putStroke") {
    const s = publicStroke(op.stroke || {});
    if (!idOk(s.id) || s.points.length < 2) return json({ error: "Strich zu kurz." }, 400);
    return putCapped(bag.strokes, s, MAX_STROKES, auth, "Striche");
  }
  if (kind === "putImage") {
    const im = publicImage(op.image || {});
    if (!idOk(im.id) || !idOk(im.imgId)) return json({ error: "Ungültiges Bild." }, 400);
    return putCapped(bag.images, im, MAX_IMAGES, auth, "Bilder");
  }
  if (kind === "putShape") {
    const s = publicShape(op.shape || {});
    if (!idOk(s.id)) return json({ error: "Ungültige Form." }, 400);
    if (s.kind === "polygon" && (!Array.isArray(s.points) || s.points.length < 2)) return json({ error: "Polygon braucht mindestens 2 Punkte." }, 400);
    return putCapped(bag.shapes, s, MAX_SHAPES, auth, "Formen");
  }
  if (kind === "putText") {
    const t = publicText(op.text || {});
    if (!idOk(t.id)) return json({ error: "Ungültiger Text." }, 400);
    return putCapped(bag.texts, t, MAX_TEXTS, auth, "Texte");
  }
  return json({ error: "Unbekannte Aktion." }, 400);
}

const CHAT_MAX = 80;
function chatKey(campId) { return "chat:" + campId; }
async function handleChat(maps, chars, body, auth) {
  if (!auth.actor) return json({ error: "Nicht angemeldet." }, 403);
  if (!auth.canEnter || auth.archived) return json({ error: "Kein Zugriff." }, 403);
  const cur = await loadJson(maps, chatKey(body.campId)) || { msgs: [] };
  const msgs = Array.isArray(cur.msgs) ? cur.msgs : [];
  const op = String(body.op || "load");
  if (op === "load") return json({ ok: true, msgs: msgs.slice(-CHAT_MAX) });
  if (op === "hide") {
    const id = String(body.id || "").replace(/[^\w-]/g, "").slice(0, 48);
    if (!id) return json({ error: "Ungültig." }, 400);
    const hit = msgs.find((m) => m && m.id === id);
    if (!hit) return json({ error: "Nachricht nicht gefunden." }, 404);
    const isOwner = Boolean(auth.actor && low(hit.user) === auth.actor);
    if (!auth.canControl && !isOwner) return json({ error: "Du kannst nur eigene Nachrichten verstecken." }, 403);
    hit.hidden = true;
    hit.hiddenBy = auth.actor;
    hit.hiddenAt = Date.now();
    hit.text = "";
    const next = msgs.slice(-CHAT_MAX);
    await maps.setJSON(chatKey(body.campId), { msgs: next });
    return json({ ok: true, msg: hit, msgs: next });
  }
  if (op !== "send") return json({ error: "Ungültig." }, 400);
  const kind = body.kind === "dice" ? "dice" : "say";
  const text = String(body.text || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, kind === "dice" ? 240 : 400);
  if (!text) return json({ error: "Leer." }, 400);
  const charId = String(body.charId || "").trim();
   if (charId) {
     const reg = auth.reg || {};
     const enemyCamps = reg.enemyMeta?.[charId]?.campaignIds;
     const inCamp = String(reg.charCampaigns?.[charId] || "") === String(body.campId) || (Array.isArray(enemyCamps) && enemyCamps.includes(body.campId));
     if (!inCamp) return json({ error: "Charakter nicht in der Kampagne." }, 403);
     const owner = low(ownerFromReg(reg, charId));
     if (!auth.canControl && owner && owner !== auth.actor) return json({ error: "Kein Recht auf diesen Charakter." }, 403);
   }
  const id = String(body.id || "").replace(/[^\w-]/g, "").slice(0, 48);
  if (!id) return json({ error: "Ungültig." }, 400);
  if (msgs.some((m) => m && m.id === id)) return json({ ok: true, msgs: msgs.slice(-CHAT_MAX) });
  const msg = { id, at: Date.now(), user: auth.actor, charId, charName: cleanName(body.charName, auth.actor).slice(0, 64), text, kind };
  const next = msgs.concat(msg).slice(-CHAT_MAX);
  await maps.setJSON(chatKey(body.campId), { msgs: next });
  return json({ ok: true, msg, msgs: next });
}

const PRESENCE_TTL_MS = 45000;
function presKey(campId) { return `_mappres_${campId}`; }
function prunePresence(doc, now) {
  const src = doc && typeof doc.users === "object" && doc.users ? doc.users : {};
  const users = {};
  const list = [];
  for (const [k, rec] of Object.entries(src)) {
    const key = low(k);
    if (!key || !rec || typeof rec !== "object") continue;
    const rawTabs = rec.tabs && typeof rec.tabs === "object" ? rec.tabs : {};
    const tabs = {};
    let latest = 0;
    for (const [tid, ts] of Object.entries(rawTabs)) {
      const t = int(ts, 0);
      if (t > 0 && now - t <= PRESENCE_TTL_MS) {
        tabs[tid] = t;
        if (t > latest) latest = t;
      }
    }
    if (!latest) continue;
    const name = cleanName(rec.name, key);
    users[key] = { name, tabs, at: latest };
    list.push({ key, user: name, at: latest });
  }
  list.sort((a, b) => String(a.user).localeCompare(String(b.user), "de"));
  return { users, list };
}
async function handlePresence(maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const now = Date.now();
  const rawName = String(auth.actorName || auth.actor || "").trim();
  const actorName = cleanName(rawName, "");
  const actorKey = low(actorName);
  const tabId = String(body.tabId || "").replace(/[^\w-]/g, "").slice(0, 64) || "tab";
  const op = String(body.op || "ping");
  const cur = await loadJson(maps, presKey(campId));
  const { users } = prunePresence(cur, now);
  let dirty = false;
  if (op === "ping" && actorKey) {
    const rec = users[actorKey] || { name: actorName, tabs: {}, at: now };
    rec.name = actorName;
    rec.tabs[tabId] = now;
    rec.at = now;
    users[actorKey] = rec;
    dirty = true;
  } else if (op === "leave" && actorKey) {
    if (users[actorKey]?.tabs) {
      delete users[actorKey].tabs[tabId];
      if (!Object.keys(users[actorKey].tabs).length) delete users[actorKey];
      dirty = true;
    }
  }
  const final = prunePresence({ users }, now);
  if (dirty) await maps.setJSON(presKey(campId), { users: final.users, updatedAtMs: now });
  return json({ ok: true, presence: final.list });
}

const RULER_DRAG_TTL_MS = 20000;
const RULER_STICKY_TTL_MS = 300000;
const PING_TTL_MS = 6000;
const STROKE_LIVE_TTL_MS = 12000;
const MOVE_LIVE_TTL_MS = 8000;
const RTC_SIG_TTL_MS = 25000;
function liveKey(campId, mapId) { return `_maplive_${campId}_${mapId}`; }
function cleanLivePts(raw, maxPts = 32) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, maxPts).map((p) => {
    const x = Array.isArray(p) ? num(p[0], NaN) : num(p?.x, NaN);
    const y = Array.isArray(p) ? num(p[1], NaN) : num(p?.y, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x: clamp(Math.round(x * 10) / 10, -20000, 20000), y: clamp(Math.round(y * 10) / 10, -20000, 20000) };
  }).filter(Boolean);
}
function cleanLiveStrokePts(raw) {
  if (!Array.isArray(raw)) return [];
  const src = raw.length > 180 ? raw.slice(-180) : raw;
  const out = [];
  for (const p of src) {
    const x = Array.isArray(p) ? num(p[0], NaN) : num(p?.x, NaN);
    const y = Array.isArray(p) ? num(p[1], NaN) : num(p?.y, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    out.push([clamp(Math.round(x * 10) / 10, -20000, 20000), clamp(Math.round(y * 10) / 10, -20000, 20000)]);
  }
  return out;
}
function cleanLiveMoveItems(raw, canControl = false) {
  const arr = Array.isArray(raw) ? raw.slice(0, 200) : [];
  const out = [];
  for (const it of arr) {
    if (!it || typeof it !== "object") continue;
    const id = String(it.id || "").trim();
    const layer = String(it.layer || "play");
    if (!idOk(id) || (layer !== "play" && (!canControl || layer !== "map"))) continue;
    const x = num(it.x, NaN);
    const y = num(it.y, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const item = {
      id,
      layer,
      x: clamp(Math.round(x * 10) / 10, -20000, 20000),
      y: clamp(Math.round(y * 10) / 10, -20000, 20000),
      seq: int(it.seq, 0)
    };
    if (["stroke", "token", "shape", "text", "image", "prop"].includes(it.kind)) item.kind = it.kind;
    out.push(item);
  }
  return out;
}
function pruneLiveDoc(doc, now) {
  const srcR = doc && typeof doc.rulers === "object" && doc.rulers ? doc.rulers : {};
  const rulers = {};
  for (const [k, r] of Object.entries(srcR)) {
    if (!r || typeof r !== "object") continue;
    const ttl = r.sticky ? RULER_STICKY_TTL_MS : RULER_DRAG_TTL_MS;
    if (now - int(r.updatedAt, 0) <= ttl && Array.isArray(r.points) && r.points.length >= 2) {
      rulers[k] = r;
    }
  }
  const srcP = Array.isArray(doc?.pings) ? doc.pings : [];
  const pings = srcP.filter((p) => p && p.id && now - int(p.at, 0) <= PING_TTL_MS).slice(-16);
  const srcS = doc && typeof doc.strokes === "object" && doc.strokes ? doc.strokes : {};
  const strokes = {};
  for (const [k, s] of Object.entries(srcS)) {
    if (!s || typeof s !== "object" || (s.layer !== "play" && s.layer !== "map")) continue;
    if (now - int(s.updatedAt, 0) <= STROKE_LIVE_TTL_MS && Array.isArray(s.points) && s.points.length >= 2) {
      strokes[k] = s;
    }
  }
  const srcM = doc && typeof doc.moves === "object" && doc.moves ? doc.moves : {};
  const moves = {};
  for (const [k, m] of Object.entries(srcM)) {
    if (!m || typeof m !== "object") continue;
    if (now - int(m.updatedAt, 0) <= MOVE_LIVE_TTL_MS && Array.isArray(m.items) && m.items.length >= 1) {
      moves[k] = m;
    }
  }
  const srcSig = Array.isArray(doc?.signals) ? doc.signals : [];
  const signals = srcSig.filter((s) => s && s.id && s.from && now - int(s.at, 0) <= RTC_SIG_TTL_MS).slice(-48);
  const srcShows = Array.isArray(doc?.shows) ? doc.shows : [];
  const shows = srcShows.filter((s) => s && s.id && idOk(s.targetId) && now - int(s.at, 0) <= HANDOUT_SHOW_TTL_MS).slice(-8);
  return { rulers, pings, strokes, moves, signals, shows };
}
async function handleEphemeral(maps, body, auth) {
  const campId = String(body.campId || "").trim();
  const mapId = String(body.mapId || "").trim();
  const denied = deny(auth, campId);
  if (denied) return denied;
  if (!idOk(mapId)) return json({ error: "Ungültige Karte." }, 400);
  const now = Date.now();
  const key = liveKey(campId, mapId);
  const cur = await loadJson(maps, key);
  const state = pruneLiveDoc(cur, now);
  const op = String(body.op || "poll");
  const tabId = String(body.tabId || "").replace(/[^\w:-]/g, "").slice(0, 80);
  const ownerKey = String(body.ownerKey || tabId || auth.actor || "tab").replace(/[^\w:-]/g, "").slice(0, 80);
  let dirty = false;
  if (op === "measure" && ownerKey) {
    if (body.clear) {
      if (state.rulers[ownerKey]) { delete state.rulers[ownerKey]; dirty = true; }
    } else {
      const pts = cleanLivePts(body.points, 32);
      if (pts.length >= 2) {
        const mode = ["line", "square", "radius", "angle", "beam"].includes(body.mode) ? body.mode : "line";
        state.rulers[ownerKey] = {
          key: ownerKey,
          user: cleanName(auth.actorName || auth.actor, "").slice(0, 40),
          mode,
          angle: clamp(int(body.angle, 45), 1, 179),
          color: hexOk(body.color) ? body.color : "#38bdf8",
          width: clamp(num(body.width, 4), 1, 12),
          transparency: clamp(int(body.transparency, 45), 0, 90),
          points: pts,
          sticky: Boolean(body.sticky),
          updatedAt: now
        };
        dirty = true;
      }
    }
  } else if (op === "ping") {
    const pid = String(body.id || "").replace(/[^\w-]/g, "").slice(0, 48);
    const x = num(body.x, NaN);
    const y = num(body.y, NaN);
    if (pid && Number.isFinite(x) && Number.isFinite(y) && !state.pings.some((p) => p.id === pid)) {
      state.pings.push({
        id: pid,
        ownerKey,
        x: clamp(Math.round(x * 10) / 10, -20000, 20000),
        y: clamp(Math.round(y * 10) / 10, -20000, 20000),
        color: hexOk(body.color) ? body.color : "#f43f5e",
        user: cleanName(auth.actorName || auth.actor, "").slice(0, 40),
        cam: Boolean(body.cam && auth.canControl),
        at: now
      });
      if (state.pings.length > 16) state.pings = state.pings.slice(-16);
      dirty = true;
    }
  } else if (op === "stroke" && ownerKey) {
    if (body.clear) {
      if (state.strokes[ownerKey]) { delete state.strokes[ownerKey]; dirty = true; }
    } else {
      const layer = String(body.layer || "play");
      if (layer === "play" || (auth.canControl && layer === "map")) {
        const pts = cleanLiveStrokePts(body.points);
        if (pts.length >= 2) {
          state.strokes[ownerKey] = {
            key: ownerKey,
            user: cleanName(auth.actorName || auth.actor, "").slice(0, 40),
            layer,
            color: hexOk(body.color) ? body.color : "#e8d5a8",
            width: clamp(num(body.width, 5), 1, 80),
            opacity: clamp(num(body.opacity, 1), 0.05, 1),
            points: pts,
            updatedAt: now
          };
          dirty = true;
        }
      }
    }
  } else if (op === "move" && ownerKey) {
    if (body.clear) {
      if (state.moves[ownerKey]) { delete state.moves[ownerKey]; dirty = true; }
    } else {
      const rawItems = Array.isArray(body.items) ? body.items : (body.id ? [body] : []);
      const items = cleanLiveMoveItems(rawItems, Boolean(auth.canControl));
      if (items.length) {
        state.moves[ownerKey] = {
          key: ownerKey,
          user: cleanName(auth.actorName || auth.actor, "").slice(0, 40),
          items,
          updatedAt: now
        };
        dirty = true;
      }
    }
  } else if (op === "showHandout") {
    if (!auth.canControl) return json({ error: "Nur Spielleitung darf Handouts zeigen." }, 403);
    const kind = body.kind === "actor" ? "actor" : "handout";
    const targetId = String(body.targetId || "").trim();
    const sid = String(body.id || ("sh_" + now.toString(36) + Math.random().toString(36).slice(2, 6))).replace(/[^\w-]/g, "").slice(0, 48);
    if (idOk(targetId) && sid && !state.shows.some((s) => s.id === sid)) {
      state.shows.push({
        id: sid,
        kind,
        targetId,
        by: cleanName(auth.actorName || auth.actor, "SL").slice(0, 40),
        at: now
      });
      if (state.shows.length > 8) state.shows = state.shows.slice(-8);
      dirty = true;
    }
  } else if (op === "rtc" && tabId) {
    const kind = String(body.kind || "");
    const sid = String(body.id || "").replace(/[^\w-]/g, "").slice(0, 48);
    const to = String(body.to || "").replace(/[^\w:-]/g, "").slice(0, 80);
    if (sid && ["hello", "offer", "answer", "bye"].includes(kind) && !state.signals.some((s) => s.id === sid)) {
      const sdp = typeof body.sdp === "string" ? body.sdp.slice(0, 6000) : "";
      state.signals.push({ id: sid, from: tabId, to, kind, sdp, at: now });
      if (state.signals.length > 48) state.signals = state.signals.slice(-48);
      dirty = true;
    }
  }
  if (dirty) {
    const latest = pruneLiveDoc(await loadJson(maps, key), now);
    const ownMove = op === "move" ? ownerKey : "";
    const ownStroke = op === "stroke" ? ownerKey : "";
    const ownRuler = op === "measure" ? ownerKey : "";
    const takeNewer = (dst, src, skip) => {
      if (!src || typeof src !== "object") return;
      for (const [k, v] of Object.entries(src)) {
        if (!v || typeof v !== "object" || k === skip) continue;
        const cur = dst[k];
        if (!cur || int(v.updatedAt, 0) >= int(cur.updatedAt, 0)) dst[k] = v;
      }
    };
    takeNewer(state.moves, latest.moves, ownMove);
    takeNewer(state.strokes, latest.strokes, ownStroke);
    takeNewer(state.rulers, latest.rulers, ownRuler);
    const pingIds = new Set(state.pings.map((p) => p && p.id).filter(Boolean));
    for (const p of latest.pings) if (p && p.id && !pingIds.has(p.id)) state.pings.push(p);
    state.pings = state.pings.slice(-16);
    const sigIds = new Set(state.signals.map((s) => s && s.id).filter(Boolean));
    for (const s of latest.signals) if (s && s.id && !sigIds.has(s.id)) state.signals.push(s);
    state.signals = state.signals.slice(-48);
    const showIds = new Set(state.shows.map((s) => s && s.id).filter(Boolean));
    for (const s of latest.shows) if (s && s.id && !showIds.has(s.id)) state.shows.push(s);
    state.shows = state.shows.slice(-8);
    await maps.setJSON(key, state);
  }
  const signals = tabId
    ? state.signals.filter((s) => s.from !== tabId && (!s.to || s.to === tabId))
    : [];
  return json({
    ok: true,
    rulers: Object.values(state.rulers),
    pings: state.pings,
    strokes: Object.values(state.strokes),
    moves: Object.values(state.moves),
    signals,
    shows: state.shows
  });
}

const WATCH_QUEUE_MAX = 80;
const WATCH_HISTORY_MAX = 100;
const WATCH_LISTENER_TTL_MS = 180000;
const WATCH_EMPTY_GRACE_MS = 5 * 60 * 1000;
const WATCH_IDLE_WINDOW_MS = 2 * 60 * 60 * 1000;
const WATCH_MAX_CONTINUOUS_MS = 3 * 60 * 60 * 1000;
const WATCH_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
function watchKey(campId) { return `_mapwatch_${campId}`; }
function blankWatch() {
  return {
    rev: 0,
    updatedAtMs: 0,
    current: null,
    playing: false,
    baseTimeSec: 0,
    anchorServerMs: 0,
    playSessionStartMs: 0,
    emptySinceMs: 0,
    autoPausedReason: "",
    playbackRate: 1,
    repeatMode: "off",
    autoplayQueue: true,
    allowedUsers: [],
    allowAllPlayers: false,
    queue: [],
    history: [],
    listeners: {}
  };
}
function cleanWatchText(v, maxLen = 140, fb = "") {
  return String(v ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen) || fb;
}
function parseYoutubeStartSec(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return 0;
  if (/^\d+$/.test(s)) return clamp(int(s, 0), 0, 86400);
  const m = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (!m) return 0;
  return clamp(int(m[1], 0) * 3600 + int(m[2], 0) * 60 + int(m[3], 0), 0, 86400);
}
function parseYoutubeInput(raw) {
  const input = String(raw || "").trim();
  if (!input) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) {
    return { videoId: input, startSec: 0, url: `https://www.youtube.com/watch?v=${input}` };
  }
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    return null;
  }
  const host = low(u.hostname).replace(/^www\./, "");
  let videoId = "";
  if (host === "youtu.be") {
    videoId = (u.pathname.split("/").filter(Boolean)[0] || "").trim();
  } else if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
    const segs = u.pathname.split("/").filter(Boolean);
    if (segs[0] === "watch") videoId = String(u.searchParams.get("v") || "").trim();
    else if (["embed", "shorts", "live", "v"].includes(segs[0])) videoId = String(segs[1] || "").trim();
    else if (u.searchParams.get("v")) videoId = String(u.searchParams.get("v") || "").trim();
  }
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  const startSec = parseYoutubeStartSec(u.searchParams.get("t") || u.searchParams.get("start") || "");
  return { videoId, startSec, url: `https://www.youtube.com/watch?v=${videoId}` };
}
async function resolveYoutubeTitle(videoId, preferredTitle = "") {
  const manual = cleanWatchText(preferredTitle, 140, "");
  if (manual) return manual;
  const fallback = `YouTube (${videoId})`;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2200);
    try {
      const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`, {
        headers: { "Accept": "application/json" },
        signal: ctrl.signal
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const t = cleanWatchText(data?.title, 140, "");
        if (t) return t;
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fallback wenn oEmbed nicht erreichbar ist
  }
  return fallback;
}
function normalizeWatchRate(v) {
  const n = num(v, 1);
  let best = 1;
  let bestDiff = Infinity;
  for (const r of WATCH_RATES) {
    const d = Math.abs(r - n);
    if (d < bestDiff) { bestDiff = d; best = r; }
  }
  return best;
}
function normalizeWatchDoc(raw) {
  const base = blankWatch();
  if (!raw || typeof raw !== "object") return base;
  base.rev = Math.max(0, int(raw.rev, 0));
  base.updatedAtMs = Math.max(0, int(raw.updatedAtMs, 0));
  if (raw.current && typeof raw.current === "object" && /^[A-Za-z0-9_-]{11}$/.test(String(raw.current.videoId || ""))) {
    const vid = String(raw.current.videoId);
    base.current = {
      videoId: vid,
      title: cleanWatchText(raw.current.title, 140, `YouTube (${vid})`),
      url: `https://www.youtube.com/watch?v=${vid}`,
      note: cleanWatchText(raw.current.note, 180, ""),
      addedBy: cleanName(raw.current.addedBy, "Spieler"),
      startedAt: Math.max(0, int(raw.current.startedAt, 0)),
      duration: Math.max(0, Math.round(num(raw.current.duration, 0)))
    };
  }
  base.playing = Boolean(base.current && raw.playing);
  base.baseTimeSec = clamp(num(raw.baseTimeSec, 0), 0, 86400);
  base.anchorServerMs = Math.max(0, int(raw.anchorServerMs, 0));
  base.playSessionStartMs = base.playing ? Math.max(0, int(raw.playSessionStartMs, base.anchorServerMs)) : 0;
  base.emptySinceMs = base.playing ? Math.max(0, int(raw.emptySinceMs, 0)) : 0;
  base.autoPausedReason = ["", "empty", "inactive_2h", "limit_3h"].includes(raw.autoPausedReason) ? raw.autoPausedReason : "";
  base.playbackRate = normalizeWatchRate(raw.playbackRate);
  base.repeatMode = ["off", "one", "queue"].includes(raw.repeatMode) ? raw.repeatMode : "off";
  base.autoplayQueue = raw.autoplayQueue !== false;
  base.allowAllPlayers = Boolean(raw.allowAllPlayers);
  base.allowedUsers = Array.isArray(raw.allowedUsers)
    ? [...new Set(raw.allowedUsers.map(low).filter(Boolean))].slice(0, 100)
    : [];
  const cleanItem = (it, isHist) => {
    if (!it || typeof it !== "object") return null;
    const vid = String(it.videoId || "");
    if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) return null;
    const id = String(it.id || "").replace(/[^\w-]/g, "").slice(0, 48) || ((isHist ? "h_" : "q_") + Math.random().toString(36).slice(2, 10));
    const entry = {
      id,
      videoId: vid,
      title: cleanWatchText(it.title, 140, `YouTube (${vid})`),
      url: `https://www.youtube.com/watch?v=${vid}`,
      note: cleanWatchText(it.note, 180, "")
    };
    if (isHist) {
      entry.playedBy = cleanName(it.playedBy, "Spieler");
      entry.playedAt = Math.max(0, int(it.playedAt, 0));
    } else {
      entry.addedBy = cleanName(it.addedBy, "Spieler");
      entry.addedAt = Math.max(0, int(it.addedAt, 0));
    }
    return entry;
  };
  base.queue = (Array.isArray(raw.queue) ? raw.queue : []).map((x) => cleanItem(x, false)).filter(Boolean).slice(0, WATCH_QUEUE_MAX);
  base.history = (Array.isArray(raw.history) ? raw.history : []).map((x) => cleanItem(x, true)).filter(Boolean).slice(0, WATCH_HISTORY_MAX);
  base.listeners = raw.listeners && typeof raw.listeners === "object" ? raw.listeners : {};
  return base;
}
function pruneWatchListeners(src, now) {
  const users = {};
  const list = [];
  let latestWinAt = 0;
  let lastRawAt = 0;
  for (const [k, rec] of Object.entries(src || {})) {
    const key = low(k);
    if (!key || !rec || typeof rec !== "object") continue;
    const recAt = int(rec.at, 0);
    if (recAt > lastRawAt) lastRawAt = recAt;
    const rawTabs = rec.tabs && typeof rec.tabs === "object" ? rec.tabs : {};
    const tabs = {};
    let latest = 0;
    let userWinAt = 0;
    for (const [tid, entry] of Object.entries(rawTabs)) {
      const t = typeof entry === "object" && entry ? int(entry.at, 0) : int(entry, 0);
      const w = typeof entry === "object" && entry ? int(entry.winAt, t) : t;
      if (t > lastRawAt) lastRawAt = t;
      if (t > 0 && now - t <= WATCH_LISTENER_TTL_MS) {
        const cleanWinAt = w > 0 ? w : t;
        tabs[tid] = { at: t, winAt: cleanWinAt };
        if (t > latest) latest = t;
        if (cleanWinAt > userWinAt) userWinAt = cleanWinAt;
      }
    }
    if (!latest) continue;
    if (userWinAt > latestWinAt) latestWinAt = userWinAt;
    const name = cleanName(rec.name, key);
    users[key] = { name, tabs, at: latest, winAt: userWinAt };
    list.push({ key, user: name, at: latest, winAt: userWinAt });
  }
  list.sort((a, b) => String(a.user).localeCompare(String(b.user), "de"));
  return { users, list, latestWinAt, lastRawAt };
}
function computeWatchPosSec(doc, now) {
  if (!doc.current) return 0;
  const base = clamp(num(doc.baseTimeSec, 0), 0, 86400);
  if (!doc.playing) return base;
  const anchor = int(doc.anchorServerMs, now) || now;
  const elapsed = Math.max(0, (now - anchor) / 1000) * normalizeWatchRate(doc.playbackRate);
  const pos = base + elapsed;
  const dur = num(doc.current.duration, 0);
  return dur > 0 ? clamp(pos, 0, dur) : clamp(pos, 0, 86400);
}
function pushWatchHistory(doc, item, actorName, now) {
  const top = doc.history[0];
  if (top && top.videoId === item.videoId && Math.abs(now - int(top.playedAt, 0)) < 10000) {
    top.title = item.title || top.title;
    top.playedAt = now;
    top.playedBy = actorName;
    if (item.note) top.note = item.note;
    return;
  }
  const entry = {
    id: `h_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    videoId: item.videoId,
    title: cleanWatchText(item.title, 140, `YouTube (${item.videoId})`),
    url: `https://www.youtube.com/watch?v=${item.videoId}`,
    note: cleanWatchText(item.note, 180, ""),
    playedBy: actorName,
    playedAt: now
  };
  doc.history = [entry, ...doc.history].slice(0, WATCH_HISTORY_MAX);
}
function publicWatch(doc, listenersInfo) {
  const list = Array.isArray(listenersInfo) ? listenersInfo : (listenersInfo?.list || []);
  return {
    rev: doc.rev,
    updatedAtMs: doc.updatedAtMs,
    current: doc.current,
    playing: doc.playing,
    baseTimeSec: doc.baseTimeSec,
    anchorServerMs: doc.anchorServerMs,
    playSessionStartMs: doc.playSessionStartMs,
    emptySinceMs: int(doc.emptySinceMs, 0),
    autoPausedReason: doc.autoPausedReason,
    latestWinAt: Number(listenersInfo?.latestWinAt || 0),
    playbackRate: doc.playbackRate,
    repeatMode: doc.repeatMode,
    autoplayQueue: doc.autoplayQueue,
    allowedUsers: doc.allowedUsers,
    allowAllPlayers: doc.allowAllPlayers,
    queue: doc.queue,
    history: doc.history,
    listeners: list
  };
}
function enforceWatchAutoPause(doc, listenersInfo, now, lastRawAt = 0) {
  if (!doc.current || !doc.playing) {
    if (doc.emptySinceMs) {
      doc.emptySinceMs = 0;
      return { paused: false, changed: true };
    }
    return { paused: false, changed: false };
  }
  const sessionStart = int(doc.playSessionStartMs, 0) || int(doc.anchorServerMs, 0) || now;
  let changed = false;
  let reason = "";
  if (!listenersInfo.list.length) {
    if (!doc.emptySinceMs) {
      const inferredEmptyAt = lastRawAt > 0 ? Math.min(now, lastRawAt + WATCH_LISTENER_TTL_MS) : now;
      doc.emptySinceMs = inferredEmptyAt;
      changed = true;
    }
    if (now - doc.emptySinceMs >= WATCH_EMPTY_GRACE_MS) {
      reason = "empty";
    }
  } else {
    if (doc.emptySinceMs) {
      doc.emptySinceMs = 0;
      changed = true;
    }
    if (now - sessionStart >= WATCH_MAX_CONTINUOUS_MS) {
      reason = "limit_3h";
    } else if (listenersInfo.latestWinAt > 0 && (now - listenersInfo.latestWinAt) >= WATCH_IDLE_WINDOW_MS && (now - sessionStart) >= WATCH_IDLE_WINDOW_MS) {
      reason = "inactive_2h";
    }
  }
  if (!reason) return { paused: false, changed };
  doc.baseTimeSec = computeWatchPosSec(doc, now);
  doc.anchorServerMs = now;
  doc.playing = false;
  doc.playSessionStartMs = 0;
  doc.emptySinceMs = 0;
  doc.autoPausedReason = reason;
  return { paused: true, changed: true };
}
async function handleWatch(maps, body, auth) {
  const campId = String(body.campId || "").trim();
  const denied = deny(auth, campId);
  if (denied) return denied;
  const rawName = String(auth.actorName || auth.actor || (auth.isAdmin ? "Admin" : "")).trim();
  const actorName = cleanName(rawName, "");
  const actorKey = low(actorName);
  if (!actorKey) return json({ error: "Nicht angemeldet." }, 403);
  const now = Date.now();
  const key = watchKey(campId);
  const doc = normalizeWatchDoc(await loadJson(maps, key));
  const pruned = pruneWatchListeners(doc.listeners, now);
  const lastRawListenerAt = pruned.lastRawAt || 0;
  doc.listeners = pruned.users;
  const canControlWatch = Boolean(auth.canControl || doc.allowAllPlayers || (auth.actor && doc.allowedUsers.includes(auth.actor)));
  const op = String(body.op || "load");
  const tabId = String(body.tabId || "").replace(/[^\w-]/g, "").slice(0, 64) || "tab";
  let dirty = false;
  let revBump = false;

  const touchListener = (winOpen = true) => {
    const rec = doc.listeners[actorKey] || { name: actorName, tabs: {}, at: now, winAt: now };
    const prevTab = rec.tabs?.[tabId];
    const prevWinAt = typeof prevTab === "object" && prevTab ? int(prevTab.winAt, now) : (int(prevTab, 0) || now);
    const nextWinAt = winOpen ? now : prevWinAt;
    rec.name = actorName;
    rec.tabs[tabId] = { at: now, winAt: nextWinAt };
    rec.at = now;
    rec.winAt = Math.max(int(rec.winAt, 0), nextWinAt);
    doc.listeners[actorKey] = rec;
    if (doc.emptySinceMs) doc.emptySinceMs = 0;
    dirty = true;
  };
  const startTrack = (track, startSec = 0, { resetSession = true } = {}) => {
    doc.current = {
      videoId: track.videoId,
      title: cleanWatchText(track.title, 140, `YouTube (${track.videoId})`),
      url: `https://www.youtube.com/watch?v=${track.videoId}`,
      note: cleanWatchText(track.note, 180, ""),
      addedBy: actorName,
      startedAt: now,
      duration: Math.max(0, Math.round(num(track.duration, 0)))
    };
    doc.playing = true;
    doc.baseTimeSec = clamp(num(startSec, 0), 0, 86400);
    doc.anchorServerMs = now;
    if (resetSession || !doc.playSessionStartMs) doc.playSessionStartMs = now;
    doc.emptySinceMs = 0;
    doc.autoPausedReason = "";
    pushWatchHistory(doc, doc.current, actorName, now);
    revBump = true;
  };

  if (op === "load") {
    // Nur lesen
  } else if (op === "join") {
    touchListener(body.winOpen !== false);
  } else if (op === "ping") {
    touchListener(body.winOpen !== false);
  } else if (op === "leave") {
    if (doc.listeners[actorKey]?.tabs) {
      delete doc.listeners[actorKey].tabs[tabId];
      if (!Object.keys(doc.listeners[actorKey].tabs).length) delete doc.listeners[actorKey];
      dirty = true;
    }
  } else if (op === "playUrl") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung zum Abspielen von Videos." }, 403);
    const parsed = parseYoutubeInput(body.url || body.videoId);
    if (!parsed) return json({ error: "Bitte einen gültigen YouTube-Link oder eine 11-stellige Video-ID eingeben." }, 400);
    const title = await resolveYoutubeTitle(parsed.videoId, body.title);
    const startSec = body.startSec !== undefined ? clamp(num(body.startSec, parsed.startSec), 0, 86400) : parsed.startSec;
    if (doc.listeners[actorKey] || body.joined) touchListener(body.winOpen !== false);
    startTrack({ videoId: parsed.videoId, title, note: body.note || "" }, startSec, { resetSession: true });
  } else if (op === "control") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung zum Steuern des Streams." }, 403);
    const cmd = String(body.cmd || "");
    if (cmd === "play") {
      if (!doc.current) return json({ error: "Kein Video geladen." }, 400);
      const pos = body.timeSec !== undefined ? clamp(num(body.timeSec, computeWatchPosSec(doc, now)), 0, 86400) : computeWatchPosSec(doc, now);
      doc.baseTimeSec = pos;
      doc.anchorServerMs = now;
      doc.playing = true;
      doc.playSessionStartMs = now;
      doc.autoPausedReason = "";
      if (doc.listeners[actorKey] || body.joined) touchListener(body.winOpen !== false);
      revBump = true;
    } else if (cmd === "pause") {
      if (!doc.current) return json({ error: "Kein Video geladen." }, 400);
      const pos = body.timeSec !== undefined ? clamp(num(body.timeSec, computeWatchPosSec(doc, now)), 0, 86400) : computeWatchPosSec(doc, now);
      doc.baseTimeSec = pos;
      doc.anchorServerMs = now;
      doc.playing = false;
      doc.playSessionStartMs = 0;
      doc.autoPausedReason = "";
      revBump = true;
    } else if (cmd === "seek") {
      if (!doc.current) return json({ error: "Kein Video geladen." }, 400);
      doc.baseTimeSec = clamp(num(body.timeSec, 0), 0, 86400);
      doc.anchorServerMs = now;
      if (typeof body.playing === "boolean") {
        doc.playing = body.playing;
        if (doc.playing) { doc.playSessionStartMs = now; doc.autoPausedReason = ""; }
        else doc.playSessionStartMs = 0;
      }
      revBump = true;
    } else if (cmd === "rate") {
      doc.baseTimeSec = computeWatchPosSec(doc, now);
      doc.anchorServerMs = now;
      doc.playbackRate = normalizeWatchRate(body.playbackRate);
      revBump = true;
    } else if (cmd === "repeat") {
      const mode = String(body.repeatMode || "off");
      if (!["off", "one", "queue"].includes(mode)) return json({ error: "Ungültiger Wiederholmodus." }, 400);
      doc.repeatMode = mode;
      revBump = true;
    } else if (cmd === "autoplay") {
      doc.autoplayQueue = Boolean(body.autoplayQueue);
      revBump = true;
    } else if (cmd === "meta") {
      if (doc.current && (!body.videoId || body.videoId === doc.current.videoId)) {
        const nextDur = Math.max(0, Math.round(num(body.duration, doc.current.duration)));
        const nextTitle = cleanWatchText(body.title, 140, "");
        let changed = false;
        if (nextDur > 0 && nextDur !== doc.current.duration) { doc.current.duration = nextDur; changed = true; }
        if (nextTitle && /^YouTube \([A-Za-z0-9_-]{11}\)$/.test(doc.current.title)) {
          doc.current.title = nextTitle;
          if (doc.history[0]?.videoId === doc.current.videoId && /^YouTube \([A-Za-z0-9_-]{11}\)$/.test(doc.history[0].title)) {
            doc.history[0].title = nextTitle;
          }
          changed = true;
        }
        if (changed) dirty = true;
      }
    } else if (cmd === "stop") {
      doc.current = null;
      doc.playing = false;
      doc.baseTimeSec = 0;
      doc.anchorServerMs = now;
      doc.playSessionStartMs = 0;
      doc.autoPausedReason = "";
      revBump = true;
    } else {
      return json({ error: "Unbekannter Steuerbefehl." }, 400);
    }
  } else if (op === "next") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung." }, 403);
    if (!doc.queue.length) return json({ error: "Merkliste ist leer." }, 400);
    const nextItem = doc.queue.shift();
    if (doc.repeatMode === "queue" && doc.current) {
      doc.queue.push({
        id: `q_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        videoId: doc.current.videoId,
        title: doc.current.title,
        url: doc.current.url,
        note: doc.current.note || "",
        addedBy: doc.current.addedBy || actorName,
        addedAt: now
      });
      doc.queue = doc.queue.slice(0, WATCH_QUEUE_MAX);
    }
    if (doc.listeners[actorKey] || body.joined) touchListener(body.winOpen !== false);
    startTrack(nextItem, 0, { resetSession: true });
  } else if (op === "prev") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung." }, 403);
    const curPos = computeWatchPosSec(doc, now);
    if (doc.listeners[actorKey] || body.joined) touchListener(body.winOpen !== false);
    if (doc.current && curPos > 4) {
      doc.baseTimeSec = 0;
      doc.anchorServerMs = now;
      doc.playing = true;
      doc.playSessionStartMs = now;
      doc.autoPausedReason = "";
      revBump = true;
    } else if (doc.history.length > 1) {
      startTrack(doc.history[1], 0, { resetSession: true });
    } else if (doc.current) {
      doc.baseTimeSec = 0;
      doc.anchorServerMs = now;
      doc.playing = true;
      doc.playSessionStartMs = now;
      doc.autoPausedReason = "";
      revBump = true;
    }
  } else if (op === "ended") {
    const expectedRev = int(body.expectedRev, -1);
    if (expectedRev !== doc.rev) {
      // Bereits von einem anderen Client weitergeschaltet
    } else if (doc.current && doc.playing) {
      const dur = num(doc.current.duration, 0);
      const curPos = computeWatchPosSec(doc, now);
      const nearEnd = dur <= 0 || curPos >= Math.max(0, dur - 3);
      if (canControlWatch || nearEnd) {
        if (doc.repeatMode === "one") {
          doc.baseTimeSec = 0;
          doc.anchorServerMs = now;
          doc.playing = true;
          revBump = true;
        } else if (doc.autoplayQueue && doc.queue.length > 0) {
          const nextItem = doc.queue.shift();
          if (doc.repeatMode === "queue") {
            doc.queue.push({
              id: `q_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
              videoId: doc.current.videoId,
              title: doc.current.title,
              url: doc.current.url,
              note: doc.current.note || "",
              addedBy: doc.current.addedBy || actorName,
              addedAt: now
            });
            doc.queue = doc.queue.slice(0, WATCH_QUEUE_MAX);
          }
          startTrack(nextItem, 0, { resetSession: false });
        } else {
          doc.playing = false;
          doc.baseTimeSec = dur > 0 ? dur : curPos;
          doc.anchorServerMs = now;
          doc.playSessionStartMs = 0;
          revBump = true;
        }
      }
    }
  } else if (op === "queueAdd") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung zum Bearbeiten der Merkliste." }, 403);
    const parsed = parseYoutubeInput(body.url || body.videoId);
    if (!parsed) return json({ error: "Bitte einen gültigen YouTube-Link oder eine 11-stellige Video-ID eingeben." }, 400);
    if (doc.queue.length >= WATCH_QUEUE_MAX) return json({ error: `Maximal ${WATCH_QUEUE_MAX} vorgemerkte Videos erlaubt.` }, 400);
    const title = await resolveYoutubeTitle(parsed.videoId, body.title);
    doc.queue.push({
      id: `q_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      videoId: parsed.videoId,
      title,
      url: parsed.url,
      note: cleanWatchText(body.note, 180, ""),
      addedBy: actorName,
      addedAt: now
    });
    revBump = true;
  } else if (op === "queueUpdate") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung zum Bearbeiten der Merkliste." }, 403);
    const id = String(body.id || "").trim();
    const hit = doc.queue.find((x) => x.id === id);
    if (!hit) return json({ error: "Eintrag nicht gefunden." }, 404);
    if (body.url !== undefined && String(body.url).trim()) {
      const parsed = parseYoutubeInput(body.url);
      if (!parsed) return json({ error: "Ungültiger YouTube-Link." }, 400);
      hit.videoId = parsed.videoId;
      hit.url = parsed.url;
    }
    if (body.title !== undefined) hit.title = cleanWatchText(body.title, 140, hit.title || `YouTube (${hit.videoId})`);
    if (body.note !== undefined) hit.note = cleanWatchText(body.note, 180, "");
    revBump = true;
  } else if (op === "queueRemove") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung zum Bearbeiten der Merkliste." }, 403);
    const id = String(body.id || "").trim();
    const before = doc.queue.length;
    doc.queue = doc.queue.filter((x) => x.id !== id);
    if (doc.queue.length !== before) revBump = true;
  } else if (op === "queueMove") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung zum Bearbeiten der Merkliste." }, 403);
    const id = String(body.id || "").trim();
    const dir = int(body.dir, 0);
    const idx = doc.queue.findIndex((x) => x.id === id);
    if (idx >= 0 && (dir === -1 || dir === 1)) {
      const target = idx + dir;
      if (target >= 0 && target < doc.queue.length) {
        const [item] = doc.queue.splice(idx, 1);
        doc.queue.splice(target, 0, item);
        revBump = true;
      }
    }
  } else if (op === "queuePlay") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung." }, 403);
    const id = String(body.id || "").trim();
    const idx = doc.queue.findIndex((x) => x.id === id);
    if (idx < 0) return json({ error: "Eintrag nicht gefunden." }, 404);
    const [item] = doc.queue.splice(idx, 1);
    if (doc.repeatMode === "queue" && doc.current) {
      doc.queue.push({
        id: `q_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        videoId: doc.current.videoId,
        title: doc.current.title,
        url: doc.current.url,
        note: doc.current.note || "",
        addedBy: doc.current.addedBy || actorName,
        addedAt: now
      });
      doc.queue = doc.queue.slice(0, WATCH_QUEUE_MAX);
    }
    if (doc.listeners[actorKey] || body.joined) touchListener(body.winOpen !== false);
    startTrack(item, 0, { resetSession: true });
  } else if (op === "queueClear") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung." }, 403);
    doc.queue = [];
    revBump = true;
  } else if (op === "historyPlay") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung." }, 403);
    const id = String(body.id || "").trim();
    const hit = doc.history.find((x) => x.id === id);
    if (!hit) return json({ error: "Eintrag nicht gefunden." }, 404);
    if (doc.listeners[actorKey] || body.joined) touchListener(body.winOpen !== false);
    startTrack(hit, 0, { resetSession: true });
  } else if (op === "historyToQueue") {
    if (!canControlWatch) return json({ error: "Keine Berechtigung." }, 403);
    const id = String(body.id || "").trim();
    const hit = doc.history.find((x) => x.id === id);
    if (!hit) return json({ error: "Eintrag nicht gefunden." }, 404);
    if (doc.queue.length >= WATCH_QUEUE_MAX) return json({ error: `Maximal ${WATCH_QUEUE_MAX} vorgemerkte Videos erlaubt.` }, 400);
    doc.queue.push({
      id: `q_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      videoId: hit.videoId,
      title: hit.title,
      url: hit.url,
      note: hit.note || "",
      addedBy: actorName,
      addedAt: now
    });
    revBump = true;
  } else if (op === "historyAdd") {
    if (!auth.canControl) return json({ error: "Nur Spielleitung und Admin können die Historie bearbeiten." }, 403);
    const parsed = parseYoutubeInput(body.url || body.videoId);
    if (!parsed) return json({ error: "Bitte einen gültigen YouTube-Link oder eine 11-stellige Video-ID eingeben." }, 400);
    const title = await resolveYoutubeTitle(parsed.videoId, body.title);
    doc.history = [{
      id: `h_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      videoId: parsed.videoId,
      title,
      url: parsed.url,
      note: cleanWatchText(body.note, 180, ""),
      playedBy: actorName,
      playedAt: now
    }, ...doc.history].slice(0, WATCH_HISTORY_MAX);
    revBump = true;
  } else if (op === "historyUpdate") {
    if (!auth.canControl) return json({ error: "Nur Spielleitung und Admin können die Historie bearbeiten." }, 403);
    const id = String(body.id || "").trim();
    const hit = doc.history.find((x) => x.id === id);
    if (!hit) return json({ error: "Eintrag nicht gefunden." }, 404);
    if (body.url !== undefined && String(body.url).trim()) {
      const parsed = parseYoutubeInput(body.url);
      if (!parsed) return json({ error: "Ungültiger YouTube-Link." }, 400);
      hit.videoId = parsed.videoId;
      hit.url = parsed.url;
    }
    if (body.title !== undefined) hit.title = cleanWatchText(body.title, 140, hit.title || `YouTube (${hit.videoId})`);
    if (body.note !== undefined) hit.note = cleanWatchText(body.note, 180, "");
    revBump = true;
  } else if (op === "historyRemove") {
    if (!auth.canControl) return json({ error: "Nur Spielleitung und Admin können die Historie bearbeiten." }, 403);
    const id = String(body.id || "").trim();
    const before = doc.history.length;
    doc.history = doc.history.filter((x) => x.id !== id);
    if (doc.history.length !== before) revBump = true;
  } else if (op === "historyMove") {
    if (!auth.canControl) return json({ error: "Nur Spielleitung und Admin können die Historie bearbeiten." }, 403);
    const id = String(body.id || "").trim();
    const dir = int(body.dir, 0);
    const idx = doc.history.findIndex((x) => x.id === id);
    if (idx >= 0 && (dir === -1 || dir === 1)) {
      const target = idx + dir;
      if (target >= 0 && target < doc.history.length) {
        const [item] = doc.history.splice(idx, 1);
        doc.history.splice(target, 0, item);
        revBump = true;
      }
    }
  } else if (op === "historyClear") {
    if (!auth.canControl) return json({ error: "Nur Spielleitung und Admin können die Historie leeren." }, 403);
    doc.history = [];
    revBump = true;
  } else if (op === "setPermissions") {
    if (!auth.canControl) return json({ error: "Nur Spielleitung und Admin können Berechtigungen ändern." }, 403);
    if (Array.isArray(body.allowedUsers)) {
      doc.allowedUsers = [...new Set(body.allowedUsers.map(low).filter(Boolean))].slice(0, 100);
    }
    if (typeof body.allowAllPlayers === "boolean") {
      doc.allowAllPlayers = body.allowAllPlayers;
    }
    revBump = true;
  } else {
    return json({ error: "Ungültige Stream-Aktion." }, 400);
  }

  const finalListeners = pruneWatchListeners(doc.listeners, now);
  doc.listeners = finalListeners.users;
  const autoRes = enforceWatchAutoPause(doc, finalListeners, now, lastRawListenerAt);
  if (autoRes.paused) {
    revBump = true;
  } else if (autoRes.changed) {
    dirty = true;
  }
  if (revBump) {
    doc.rev = (doc.rev || 0) + 1;
    doc.updatedAtMs = now;
    dirty = true;
  }
  if (dirty) await maps.setJSON(key, doc);
  const finalCanControl = Boolean(auth.canControl || doc.allowAllPlayers || (auth.actor && doc.allowedUsers.includes(auth.actor)));
  return json({
    ok: true,
    watch: publicWatch(doc, finalListeners),
    serverNowMs: now,
    canControlWatch: finalCanControl,
    isGm: auth.canControl
  });
}

async function handleFowExplored(maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const actorKey = auth.actor || (auth.isAdmin ? "__admin__" : "");
  if (!actorKey) return json({ error: "Nicht angemeldet." }, 403);
  const index = await readIndex(maps, campId);
  const mapId = String(body.mapId || playerVisibleMap(index, auth) || "");
  if (!keyOk(mapId) || !knownMap(index, mapId)) return json({ error: "Karte nicht gefunden." }, 404);
  if (!auth.canControl && mapId !== playerVisibleMap(index, auth)) return json({ error: "Nur die zugewiesene Karte." }, 403);
  const resetSeq = clamp(int(body.resetSeq, 0), 0, 1000000);
  const rawStamps = Array.isArray(body.stamps) ? body.stamps.slice(-200) : [];
  const stamps = rawStamps.map((st) => {
    const pts = Array.isArray(st?.poly) ? st.poly.slice(0, 120).map((p) => [
      clamp(Math.round(num(p?.[0], 0)), -20000, 20000),
      clamp(Math.round(num(p?.[1], 0)), -20000, 20000)
    ]) : [];
    if (pts.length < 3) return null;
    return { at: int(st?.at, 0), poly: pts };
  }).filter(Boolean);
  await maps.setJSON(fowExpKey(campId, mapId, actorKey), { resetSeq, stamps, updatedAtMs: Date.now() });
  const actorsDoc = (await loadJson(maps, fowActorsKey(campId, mapId))) || { actors: [] };
  const actors = new Set(Array.isArray(actorsDoc.actors) ? actorsDoc.actors.map(String).filter(Boolean) : []);
  if (!actors.has(actorKey)) {
    actors.add(actorKey);
    await maps.setJSON(fowActorsKey(campId, mapId), { actors: [...actors].slice(-40) });
  }
  return json({ ok: true });
}

async function handleMapsRequest(req) {
  if (req.method === "OPTIONS") return preflightResponse(MAP_METHODS, req);
  if (req.method !== "POST") return json({ error: "Nur POST." }, 405);
  const origin = extractOrigin(req);
  if (origin && !isAllowedOrigin(origin)) {
    return json({ error: "Origin nicht erlaubt." }, 403);
  }
  try {
    const session = await resolveSession(req);
    if (!session?.authenticated) {
      return json({ error: "Anmeldung erforderlich." }, 401);
    }
    if (session.mustChangePassword) {
      return json({ error: "Bitte zuerst das Einmal-Passwort ändern.", mustChangePassword: true }, 403);
    }
    const body = await req.json();
    const campId = String(body?.campId || "").trim();
    const chars = openStore("scherbensturm-chars");
    const maps = openStore("scherbensturm-maps");
    const reg = await loadReg(chars);
    const auth = authFor(reg, campId, session);
    auth.reg = reg;
    const action = String(body?.action || "");
    if (action === "load") return await handleLoad(chars, maps, body, auth);
    if (action === "image") return await handleImage(maps, body, auth);
    if (action === "images") return await handleImages(maps, body, auth);
    if (action === "upload") return await handleUpload(maps, body, auth);
    if (action === "mutate") return await handleMutate(maps, body, auth);
    if (action === "chat") return await handleChat(maps, chars, body, auth);
    if (action === "presence") return await handlePresence(maps, body, auth);
    if (action === "ephemeral") return await handleEphemeral(maps, body, auth);
    if (action === "watch") return await handleWatch(maps, body, auth);
    if (action === "fowExplored") return await handleFowExplored(maps, body, auth);
    return json({ error: "Ungültige Anfrage." }, 400);
  } catch (err) {
    if (err instanceof SessionStoreUnavailableError || err?.status === 503) {
      console.warn("[maps] Sitzungsprüfung vorübergehend nicht erreichbar:", err?.message || err);
      return json({ error: "Server vorübergehend nicht erreichbar.", transient: true }, 503);
    }
    console.error("[maps] Unerwarteter Fehler:", err);
    return json({ error: "Interner Serverfehler." }, 500);
  }
}

export default async (req) => {
  if (req.method === "OPTIONS") return preflightResponse(MAP_METHODS, req);
  const res = await handleMapsRequest(req);
  return applyCors(res, MAP_METHODS, req);
};

import { getStore } from "@netlify/blobs";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept"
};
const REGISTRY_ID = "_lobby_meta_registry_";
const MAX_IMAGE = 450000;
const MAX_MAPS = 24;
const MAX_TOKENS = 80;
const MAX_STROKES = 180;
const MAX_IMAGES = 24;
const MAX_POINTS = 100;
const INDEX_KINDS = new Set(["createMap", "renameMap", "deleteMap", "setActive"]);
const SCENE_KINDS = new Set(["settings", "setBg", "clearBg", "putToken", "move", "del", "putStroke", "putImage"]);

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json", ...CORS }
});

function openStore(name) {
  try { return getStore({ name, consistency: "strong" }); }
  catch (e) { return getStore(name); }
}
const int = (v, d = 0) => {
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? d : n;
};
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

async function loadReg(st) {
  try {
    const blob = await st.get(REGISTRY_ID, { type: "json" });
    if (blob && typeof blob === "object" && blob.registry) return blob.registry;
  } catch (e) {}
  return {};
}
async function loadJson(st, key) {
  try {
    const v = await st.get(key, { type: "json" });
    return v && typeof v === "object" ? v : null;
  } catch (e) { return null; }
}

function authFor(reg, body, campId) {
  const actor = low(body?.actorUser);
  const reqHash = String(body?.adminHash || "").trim();
  const regHash = String(reg.adminHash || "").trim();
  const isAdmin = Boolean((regHash && reqHash && reqHash === regHash) || (!regHash && body?.isAdmin === true));
  const camps = Array.isArray(reg.campaigns) ? reg.campaigns : [];
  const camp = camps.find((c) => c && c.id === campId) || null;
  const globalGms = Array.isArray(reg.gmUsers) ? reg.gmUsers.map(low).filter(Boolean) : [];
  const isGlobalGm = Boolean(actor && globalGms.includes(actor));
  const campGms = Array.isArray(camp?.gmUsers) ? camp.gmUsers.map(low).filter(Boolean) : [];
  const isCampGm = Boolean(isGlobalGm && camp && camp.id !== "default" && campGms.includes(actor));
  const allowed = Array.isArray(camp?.allowedUsers) ? camp.allowedUsers.map(low).filter(Boolean) : [];
  const isMember = Boolean(actor && allowed.includes(actor));
  const canControl = Boolean(isAdmin || isCampGm);
  const canEnter = Boolean(canControl || isMember);
  const archived = Boolean(camp?.archived);
  return { actor, isAdmin, canControl, canEnter, camp, archived };
}

const blankScene = () => ({
  rev: 0,
  updatedAtMs: 0,
  settings: { gridOn: false, metersPerCell: 1.5, bgImageId: "", bgW: 0, bgH: 0 },
  play: { tokens: [], strokes: [], images: [] },
  map: { tokens: [], strokes: [], images: [] }
});
const blankGm = () => ({ rev: 0, updatedAtMs: 0, tokens: [], strokes: [], images: [] });
const blankIndex = () => ({ rev: 0, activeMapId: "", maps: [] });
const idxKey = (campId) => `_mapidx_${campId}`;
const sceneKey = (campId, mapId) => `_mapscene_${campId}_${mapId}`;
const gmKey = (campId, mapId) => `_mapgm_${campId}_${mapId}`;
const imgKey = (id) => `_mapimg_${id}`;

function bagOf(doc, layer) {
  if (!doc) return null;
  if (layer === "gm") return doc;
  if (layer === "play" || layer === "map") return doc[layer];
  return null;
}
function ensureBag(doc, layer) {
  if (layer === "gm") {
    if (!Array.isArray(doc.tokens)) doc.tokens = [];
    if (!Array.isArray(doc.strokes)) doc.strokes = [];
    if (!Array.isArray(doc.images)) doc.images = [];
    return doc;
  }
  if (!doc[layer] || typeof doc[layer] !== "object") doc[layer] = { tokens: [], strokes: [], images: [] };
  const bag = doc[layer];
  if (!Array.isArray(bag.tokens)) bag.tokens = [];
  if (!Array.isArray(bag.strokes)) bag.strokes = [];
  if (!Array.isArray(bag.images)) bag.images = [];
  return bag;
}

function publicToken(t) {
  const bars = Array.isArray(t?.bars) ? t.bars.map((x) => String(x || "")).filter((x) => /^(?:lp|mlp|ap|map|cres|[A-Za-z0-9_-]{1,40})$/.test(x)).slice(0, 8) : ["lp", "mlp"];
  return {
    id: String(t?.id || ""),
    owner: low(t?.owner),
    x: clamp(num(t?.x, 0), -20000, 20000),
    y: clamp(num(t?.y, 0), -20000, 20000),
    charId: charOk(t?.charId) ? String(t?.charId || "") : "",
    label: String(t?.label || "").replace(/[\u0000-\u001f]/g, "").slice(0, 40),
    imgId: idOk(t?.imgId) ? t.imgId : "",
    bars: bars.length ? bars : ["lp", "mlp"],
    seq: int(t?.seq, 0)
  };
}
function publicStroke(s) {
  const pts = Array.isArray(s?.points) ? s.points.slice(0, MAX_POINTS).map((p) => [
    clamp(Math.round(num(p?.[0], 0)), -20000, 20000),
    clamp(Math.round(num(p?.[1], 0)), -20000, 20000)
  ]) : [];
  return {
    id: String(s?.id || ""),
    owner: low(s?.owner),
    color: hexOk(s?.color) ? s.color : "#f43f5e",
    width: clamp(int(s?.width, 4), 1, 48),
    points: pts
  };
}
function publicImage(im) {
  return {
    id: String(im?.id || ""),
    owner: low(im?.owner),
    imgId: idOk(im?.imgId) ? im.imgId : "",
    x: clamp(num(im?.x, 0), -20000, 20000),
    y: clamp(num(im?.y, 0), -20000, 20000),
    w: clamp(int(im?.w, 128), 16, 4096),
    h: clamp(int(im?.h, 128), 16, 4096),
    seq: int(im?.seq, 0)
  };
}
function publicBag(bag) {
  const b = bag && typeof bag === "object" ? bag : {};
  return {
    tokens: (Array.isArray(b.tokens) ? b.tokens : []).map(publicToken),
    strokes: (Array.isArray(b.strokes) ? b.strokes : []).map(publicStroke),
    images: (Array.isArray(b.images) ? b.images : []).map(publicImage)
  };
}
function publicScene(scene) {
  const s = scene || blankScene();
  const bg = s.settings || {};
  return {
    rev: int(s.rev, 0),
    updatedAtMs: int(s.updatedAtMs, 0),
    settings: {
      gridOn: Boolean(bg.gridOn),
      metersPerCell: clamp(num(bg.metersPerCell, 1.5), 0.1, 100),
      bgImageId: idOk(bg.bgImageId) ? bg.bgImageId : "",
      bgW: clamp(int(bg.bgW, 0), 0, 8192),
      bgH: clamp(int(bg.bgH, 0), 0, 8192)
    },
    play: publicBag(s.play),
    map: publicBag(s.map)
  };
}
function publicGm(gm) {
  if (!gm) return null;
  const bag = publicBag(gm);
  return { rev: int(gm.rev, 0), updatedAtMs: int(gm.updatedAtMs, 0), ...bag };
}
function publicIndex(index, canControl) {
  const active = String(index?.activeMapId || "");
  const maps = Array.isArray(index?.maps) ? index.maps : [];
  const slim = (m) => ({ id: m.id, name: String(m.name || "Karte").slice(0, 48), updatedAtMs: int(m.updatedAtMs, 0) });
  if (canControl) return { rev: int(index?.rev, 0), activeMapId: active, maps: maps.filter((m) => m && m.id).map(slim) };
  const one = maps.find((m) => m && m.id === active);
  return { rev: int(index?.rev, 0), activeMapId: active, maps: one ? [slim(one)] : [] };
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
    index: publicIndex(index, auth.canControl),
    scene: scene ? publicScene(scene) : null,
    gm: auth.canControl ? publicGm(gm) : null
  };
}

async function handleLoad(chars, maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const index = await readIndex(maps, campId);
  let mapId = String(body.mapId || "");
  if (!auth.canControl) mapId = String(index.activeMapId || "");
  else if (!mapId) mapId = String(index.activeMapId || "");
  const known = (index.maps || []).some((m) => m && m.id === mapId);
  if (!mapId || !known) {
    return json(payloadFor(auth, index, null, null, ""));
  }
  const scene = (await loadJson(maps, sceneKey(campId, mapId))) || blankScene();
  const gm = auth.canControl ? ((await loadJson(maps, gmKey(campId, mapId))) || blankGm()) : null;
  return json(payloadFor(auth, index, scene, gm, mapId));
}

async function handleImage(maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const imgId = String(body.imgId || "");
  if (!idOk(imgId)) return json({ error: "Bild nicht gefunden." }, 404);
  const index = await readIndex(maps, campId);
  const ids = new Set();
  const mapsToScan = auth.canControl
    ? (index.maps || []).map((m) => m.id)
    : [String(index.activeMapId || "")].filter(Boolean);
  for (const mapId of mapsToScan) {
    const scene = await loadJson(maps, sceneKey(campId, mapId));
    const gm = auth.canControl ? await loadJson(maps, gmKey(campId, mapId)) : null;
    refsOf(scene, gm).forEach((id) => ids.add(id));
  }
  if (!ids.has(imgId)) return json({ error: "Bild nicht gefunden." }, 404);
  const rec = await loadJson(maps, imgKey(imgId));
  if (!rec || typeof rec.dataUrl !== "string") return json({ error: "Bild nicht gefunden." }, 404);
  return json({ ok: true, imgId, dataUrl: rec.dataUrl });
}

async function handleUpload(maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const dataUrl = String(body.dataUrl || "");
  if (!/^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > MAX_IMAGE) {
    return json({ error: "Bild zu groß oder kein JPEG/WebP. Vor dem Upload verkleinern." }, 400);
  }
  const imgId = idOk(body.imgId) ? body.imgId : ("im_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  await maps.setJSON(imgKey(imgId), { dataUrl, owner: auth.actor, at: Date.now() });
  return json({ ok: true, imgId });
}

function owns(obj, auth) {
  return Boolean(auth.canControl || (auth.actor && low(obj?.owner) === auth.actor));
}
function canWriteLayer(layer, auth) {
  if (layer === "play") return auth.canEnter;
  return auth.canControl && (layer === "map" || layer === "gm");
}

function findHit(bag, id) {
  if (!bag) return null;
  for (const key of ["tokens", "strokes", "images"]) {
    const i = (bag[key] || []).findIndex((x) => x && x.id === id);
    if (i >= 0) return { key, i, obj: bag[key][i] };
  }
  return null;
}

async function handleMutate(maps, body, auth) {
  const campId = String(body.campId || "");
  const denied = deny(auth, campId);
  if (denied) return denied;
  const op = body.op && typeof body.op === "object" ? body.op : null;
  const kind = String(op?.kind || "");
  if (!INDEX_KINDS.has(kind) && !SCENE_KINDS.has(kind)) return json({ error: "Unbekannte Aktion." }, 400);
  if (!auth.canControl && (INDEX_KINDS.has(kind) || kind === "settings" || kind === "setBg" || kind === "clearBg")) {
    return json({ error: "Nur Spielleitung." }, 403);
  }
  const layer = String(op.layer || "");
  if (SCENE_KINDS.has(kind) && kind !== "settings" && kind !== "setBg" && kind !== "clearBg") {
    if (!canWriteLayer(layer, auth)) return json({ error: "Diese Ebene ist gesperrt." }, 403);
  }
  const index = await readIndex(maps, campId);
  const baseRev = body.baseRev === undefined || body.baseRev === null || body.baseRev === "" ? null : int(body.baseRev, -1);
  if (INDEX_KINDS.has(kind)) return mutateIndex(maps, campId, auth, index, op, kind, baseRev);
  const mapId = String(body.mapId || index.activeMapId || "");
  if (!keyOk(mapId) || !(index.maps || []).some((m) => m && m.id === mapId)) {
    return json({ error: "Karte nicht gefunden." }, 404);
  }
  if (!auth.canControl && mapId !== index.activeMapId) return json({ error: "Nur die aktive Karte." }, 403);
  if (layer === "gm") return mutateGm(maps, campId, auth, index, mapId, op, kind, baseRev);
  return mutateScene(maps, campId, auth, index, mapId, op, kind, layer, baseRev);
}

function conflict(auth, index, scene, gm, mapId) {
  return json({ ...payloadFor(auth, index, scene, gm, mapId), conflict: true, error: "Konflikt" }, 409);
}

async function mutateIndex(maps, campId, auth, index, op, kind, baseRev) {
  if (baseRev !== null && int(index.rev, 0) !== baseRev) return conflict(auth, index, null, null, "");
  const mapsArr = Array.isArray(index.maps) ? index.maps : [];
  index.maps = mapsArr;
  if (kind === "createMap") {
    const id = idOk(op.id) ? op.id : ("map_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    if (!index.maps.some((m) => m && m.id === id)) {
      if (index.maps.length >= MAX_MAPS) return json({ error: "Zu viele Karten." }, 400);
      const name = String(op.name || "Karte").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 48) || "Karte";
      index.maps.push({ id, name, updatedAtMs: Date.now() });
      if (!index.activeMapId) index.activeMapId = id;
    }
  } else if (kind === "renameMap") {
    const id = String(op.mapId || "");
    const hit = index.maps.find((m) => m && m.id === id);
    if (!hit) return json({ error: "Karte nicht gefunden." }, 404);
    hit.name = String(op.name || hit.name || "Karte").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 48) || "Karte";
    hit.updatedAtMs = Date.now();
  } else if (kind === "deleteMap") {
    const id = String(op.mapId || "");
    if (!index.maps.some((m) => m && m.id === id)) return json({ error: "Karte nicht gefunden." }, 404);
    index.maps = index.maps.filter((m) => m && m.id !== id);
    if (index.activeMapId === id) index.activeMapId = index.maps[0]?.id || "";
    try { await maps.delete(sceneKey(campId, id)); } catch (e) {}
    try { await maps.delete(gmKey(campId, id)); } catch (e) {}
  } else if (kind === "setActive") {
    const id = String(op.mapId || "");
    if (!index.maps.some((m) => m && m.id === id)) return json({ error: "Karte nicht gefunden." }, 404);
    index.activeMapId = id;
  }
  index.rev = int(index.rev, 0) + 1;
  await maps.setJSON(idxKey(campId), index);
  const mapId = String(index.activeMapId || "");
  const scene = mapId ? ((await loadJson(maps, sceneKey(campId, mapId))) || blankScene()) : null;
  const gm = auth.canControl && mapId ? ((await loadJson(maps, gmKey(campId, mapId))) || blankGm()) : null;
  return json(payloadFor(auth, index, scene, gm, mapId));
}

async function mutateScene(maps, campId, auth, index, mapId, op, kind, layer, baseRev) {
  const key = sceneKey(campId, mapId);
  const scene = (await loadJson(maps, key)) || blankScene();
  if (baseRev !== null && int(scene.rev, 0) !== baseRev) {
    const gm = auth.canControl ? ((await loadJson(maps, gmKey(campId, mapId))) || blankGm()) : null;
    return conflict(auth, index, scene, gm, mapId);
  }
  const err = applySceneOp(scene, op, kind, layer, auth);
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
  const err = applyGmOp(gm, op, kind, auth);
  if (err) return err;
  gm.rev = int(gm.rev, 0) + 1;
  gm.updatedAtMs = Date.now();
  await maps.setJSON(key, gm);
  const scene = (await loadJson(maps, sceneKey(campId, mapId))) || blankScene();
  return json(payloadFor(auth, index, scene, gm, mapId));
}

function applySceneOp(scene, op, kind, layer, auth) {
  if (!scene.settings) scene.settings = blankScene().settings;
  if (kind === "settings") {
    if (op.gridOn !== undefined) scene.settings.gridOn = Boolean(op.gridOn);
    if (op.metersPerCell !== undefined) scene.settings.metersPerCell = clamp(num(op.metersPerCell, 1.5), 0.1, 100);
    return null;
  }
  if (kind === "setBg") {
    if (!idOk(op.imgId)) return json({ error: "Kein Bild." }, 400);
    scene.settings.bgImageId = op.imgId;
    scene.settings.bgW = clamp(int(op.w, 0), 1, 8192);
    scene.settings.bgH = clamp(int(op.h, 0), 1, 8192);
    return null;
  }
  if (kind === "clearBg") {
    scene.settings.bgImageId = "";
    scene.settings.bgW = 0;
    scene.settings.bgH = 0;
    return null;
  }
  const bag = ensureBag(scene, layer);
  return applyBagOp(bag, op, kind, auth);
}

function applyGmOp(gm, op, kind, auth) {
  ensureBag(gm, "gm");
  return applyBagOp(gm, op, kind, auth);
}

function applyBagOp(bag, op, kind, auth) {
  if (kind === "move") {
    const hit = findHit(bag, String(op.id || ""));
    if (!hit || (hit.key !== "tokens" && hit.key !== "images")) return json({ error: "Objekt nicht gefunden." }, 404);
    const seq = int(op.seq, 0);
    if (seq < int(hit.obj.seq, 0)) return null;
    hit.obj.x = clamp(num(op.x, hit.obj.x), -20000, 20000);
    hit.obj.y = clamp(num(op.y, hit.obj.y), -20000, 20000);
    hit.obj.seq = seq;
    return null;
  }
  if (kind === "del") {
    const hit = findHit(bag, String(op.id || ""));
    if (!hit) return null;
    if (!owns(hit.obj, auth)) return json({ error: "Nur der Besitzer oder die Spielleitung kann das löschen." }, 403);
    bag[hit.key].splice(hit.i, 1);
    return null;
  }
  if (kind === "putToken") {
    const t = publicToken(op.token || {});
    if (!idOk(t.id)) return json({ error: "Ungültiges Token." }, 400);
    const i = bag.tokens.findIndex((x) => x && x.id === t.id);
    if (i >= 0) {
      if (!owns(bag.tokens[i], auth)) return json({ error: "Dieses Token gehört jemand anderem." }, 403);
      t.owner = low(bag.tokens[i].owner);
      if (int(t.seq, 0) < int(bag.tokens[i].seq, 0)) t.seq = bag.tokens[i].seq;
      bag.tokens[i] = t;
    } else {
      if (bag.tokens.length >= MAX_TOKENS) return json({ error: "Zu viele Tokens." }, 400);
      t.owner = auth.actor;
      bag.tokens.push(t);
    }
    return null;
  }
  if (kind === "putStroke") {
    const s = publicStroke(op.stroke || {});
    if (!idOk(s.id) || s.points.length < 2) return json({ error: "Strich zu kurz." }, 400);
    const i = bag.strokes.findIndex((x) => x && x.id === s.id);
    if (i >= 0) {
      if (!owns(bag.strokes[i], auth)) return json({ error: "Dieser Strich gehört jemand anderem." }, 403);
      s.owner = low(bag.strokes[i].owner);
      bag.strokes[i] = s;
    } else {
      if (bag.strokes.length >= MAX_STROKES) return json({ error: "Zu viele Striche." }, 400);
      s.owner = auth.actor;
      bag.strokes.push(s);
    }
    return null;
  }
  if (kind === "putImage") {
    const im = publicImage(op.image || {});
    if (!idOk(im.id) || !idOk(im.imgId)) return json({ error: "Ungültiges Bild." }, 400);
    const i = bag.images.findIndex((x) => x && x.id === im.id);
    if (i >= 0) {
      if (!owns(bag.images[i], auth)) return json({ error: "Dieses Bild gehört jemand anderem." }, 403);
      im.owner = low(bag.images[i].owner);
      if (int(im.seq, 0) < int(bag.images[i].seq, 0)) im.seq = bag.images[i].seq;
      bag.images[i] = im;
    } else {
      if (bag.images.length >= MAX_IMAGES) return json({ error: "Zu viele Bilder." }, 400);
      im.owner = auth.actor;
      bag.images.push(im);
    }
    return null;
  }
  return json({ error: "Unbekannte Aktion." }, 400);
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Nur POST." }, 405);
  try {
    const body = await req.json();
    const campId = String(body?.campId || "").trim();
    const chars = openStore("scherbensturm-chars");
    const maps = openStore("scherbensturm-maps");
    const reg = await loadReg(chars);
    const auth = authFor(reg, body, campId);
    const action = String(body?.action || "");
    if (action === "load") return await handleLoad(chars, maps, body, auth);
    if (action === "image") return await handleImage(maps, body, auth);
    if (action === "upload") return await handleUpload(maps, body, auth);
    if (action === "mutate") return await handleMutate(maps, body, auth);
    return json({ error: "Ungültige Anfrage." }, 400);
  } catch (err) {
    return json({ error: "Serverfehler: " + (err?.message || String(err)) }, 500);
  }
};

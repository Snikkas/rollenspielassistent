// Raum eines Charakterbogens: unveränderliche Yjs-Updates plus Snapshot.
// Zwei Schreibvorgänge treffen nie denselben Schlüssel. Der Snapshot ist nur ein Cache.

import * as Y from "yjs";
import { openStore, json, loadRegistry, int } from "./shared.mjs";
import { resolveSession, SessionStoreUnavailableError } from "./session.mjs";
import { projectSheet } from "../../js/sheet-proj.js";
import { writeTree, readTree } from "../../js/sheet-bind.js";

const REGISTRY_ID = "_lobby_meta_registry_";
const ROOM_STORE = "scherbensturm-sheet-room";
const MAX_B64 = 900000;
const COMPACT_AT = 40;
const OP_GRACE_MS = 120000;
const METHODS = "GET, POST, PATCH, DELETE, OPTIONS";

const roomStore = () => openStore(ROOM_STORE);

function snapKey(charId) { return `snap:${charId}`; }
function opKey(charId, id) { return `op:${charId}:${id}`; }

function bytesToB64(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 1) s += String.fromCharCode(u8[i]);
  return btoa(s);
}

function b64ToBytes(b64) {
  const bin = atob(String(b64 || ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function makeId(at) {
  return `t${at.toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function validCharId(charId) {
  return Boolean(charId && !charId.startsWith("_") && /^[A-Za-z0-9_-]{1,80}$/.test(charId));
}

function isUsableSheetObj(obj, refSheet = null) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  if (!obj.profile || typeof obj.profile !== "object") return false;
  if (refSheet?.attributes && typeof refSheet.attributes === "object" && (!obj.attributes || typeof obj.attributes !== "object")) return false;
  if (refSheet?.secondary && typeof refSheet.secondary === "object" && (!obj.secondary || typeof obj.secondary !== "object")) return false;
  return true;
}

function isSnapUsable(snap, ops = [], refSheet = null) {
  if (!snap?.stateB64 || !snap.gen) return false;
  try {
    const doc = new Y.Doc();
    applySafe(doc, snap.stateB64);
    for (const op of ops || []) {
      if (!op?.updateB64) continue;
      try { applySafe(doc, op.updateB64); } catch (e) {}
    }
    const treeObj = readTree(doc.getMap("tree"));
    return isUsableSheetObj(treeObj, refSheet);
  } catch (e) {
    return false;
  }
}

export function actorMayWrite(reg, sheet, charId, auth) {
  if (auth?.sessionVerified !== true) return false;
  if (sheet?._trashed === true) return false;
  if (auth.isAdmin === true) return true;
  if (sheet?._archived === true) return false;
  const actor = String(auth.userKey || auth.actorUser || "").trim().toLowerCase();
  if (!actor) return false;
  const isEnemy = Boolean(sheet?.sheetType === "enemy" || sheet?._summary?.sheetType === "enemy" || reg?.enemyMeta?.[charId]);
  const owner = String(reg?.claims?.[charId] || sheet?.owner || sheet?._summary?.owner || "").trim().toLowerCase();
  const gmUsers = Array.isArray(reg?.gmUsers) ? reg.gmUsers.map((u) => String(u || "").trim().toLowerCase()).filter(Boolean) : [];
  const isGlobalGm = gmUsers.includes(actor);
  const campId = String(reg?.charCampaigns?.[charId] || sheet?.campaignId || sheet?._summary?.campaignId || "default").trim() || "default";
  const camps = Array.isArray(reg?.campaigns) ? reg.campaigns : [];
  const checkCampGm = (cid) => {
    if (!cid || cid === "default") return false;
    const cObj = camps.find((c) => c && c.id === cid);
    const cGms = Array.isArray(cObj?.gmUsers) ? cObj.gmUsers.map((u) => String(u || "").trim().toLowerCase()) : [];
    return Boolean(isGlobalGm && cGms.includes(actor));
  };
  if (isEnemy) {
    const enemyCamps = [
      ...(Array.isArray(reg?.enemyMeta?.[charId]?.campaignIds) ? reg.enemyMeta[charId].campaignIds : []),
      ...(Array.isArray(sheet?.enemyMeta?.campaignIds) ? sheet.enemyMeta.campaignIds : []),
      ...(Array.isArray(sheet?._summary?.enemyMeta?.campaignIds) ? sheet._summary.enemyMeta.campaignIds : [])
    ].map((c) => String(c || "").trim()).filter(Boolean);
    if (enemyCamps.some((cid) => checkCampGm(cid))) return true;
    if (isGlobalGm && enemyCamps.length === 0) return true;
    return Boolean(isGlobalGm && owner && actor === owner);
  }
  if (!owner || actor === owner) return true;
  return Boolean(campId !== "default" && checkCampGm(campId));
}

function actorMayReadSheet(reg, sheet, charId, auth) {
  if (auth?.sessionVerified !== true) return false;
  if ((sheet?._trashed === true || sheet?._archived === true) && auth.isAdmin !== true) return false;
  const isEnemy = Boolean(sheet?.sheetType === "enemy" || sheet?._summary?.sheetType === "enemy" || reg?.enemyMeta?.[charId]);
  if (!isEnemy) return true;
  if (actorMayWrite(reg, sheet, charId, auth)) return true;
  const actor = String(auth.userKey || auth.actorUser || "").trim().toLowerCase();
  if (!actor) return false;
  const em = reg?.enemyMeta?.[charId] || sheet?.enemyMeta || sheet?._summary?.enemyMeta || {};
  const visByCamp = em?.diceVisibleByCamp && typeof em.diceVisibleByCamp === "object" ? em.diceVisibleByCamp : {};
  const camps = Array.isArray(reg?.campaigns) ? reg.campaigns : [];
  for (const [cid, vis] of Object.entries(visByCamp)) {
    if (vis !== true) continue;
    const cObj = camps.find((c) => c && c.id === cid);
    if (!cObj) continue;
    const allowed = Array.isArray(cObj.allowedUsers) ? cObj.allowedUsers.map((u) => String(u || "").trim().toLowerCase()) : [];
    const gms = Array.isArray(cObj.gmUsers) ? cObj.gmUsers.map((u) => String(u || "").trim().toLowerCase()) : [];
    if (allowed.includes(actor) || gms.includes(actor)) return true;
  }
  return false;
}

async function listOps(store, charId) {
  const prefix = `op:${charId}:`;
  const { blobs } = await store.list({ prefix });
  const keys = (blobs || []).map((blob) => blob?.key).filter((k) => k && k.startsWith(prefix));
  const out = [];
  const BATCH = 16;
  for (let i = 0; i < keys.length; i += BATCH) {
    const chunk = keys.slice(i, i + BATCH);
    const loaded = await Promise.all(
      chunk.map(async (key) => {
        try {
          const rec = await store.get(key, { type: "json" });
          return (rec && rec.updateB64 && rec.id) ? rec : null;
        } catch (e) { /* einzelner beschädigter Eintrag blockiert den Raum nicht */ return null; }
      })
    );
    for (const rec of loaded) if (rec) out.push(rec);
  }
  out.sort((a, b) => (int(a.at, 0) - int(b.at, 0)) || String(a.id).localeCompare(String(b.id)));
  return out;
}

function applySafe(doc, b64) {
  Y.applyUpdate(doc, b64ToBytes(b64));
}

async function buildAndStoreSnap(room, charId, sheet, { overwrite = false } = {}) {
  if (!isUsableSheetObj(sheet)) return null;
  const doc = new Y.Doc();
  writeTree(Y, doc.getMap("tree"), projectSheet(sheet));
  const snap = {
    gen: makeId(Date.now()),
    stateB64: bytesToB64(Y.encodeStateAsUpdate(doc)),
    coveredAt: 0,
    at: Date.now()
  };
  if (!overwrite) {
    const again = await room.get(snapKey(charId), { type: "json" }).catch(() => null);
    if (again?.stateB64 && again.gen && isSnapUsable(again, [], sheet)) return again;
  }
  await room.setJSON(snapKey(charId), snap);
  return (await room.get(snapKey(charId), { type: "json" }).catch(() => null)) || snap;
}

async function ensureSnap(room, chars, charId, preloadedSheet = undefined) {
  let sheet = preloadedSheet;
  if (sheet === undefined) {
    try { sheet = await chars.get(charId, { type: "json" }); } catch (e) { sheet = null; }
  }
  const existing = await room.get(snapKey(charId), { type: "json" }).catch(() => null);
  if (existing?.stateB64 && existing.gen && isSnapUsable(existing, [], sheet)) return existing;
  if (!isUsableSheetObj(sheet)) return null;
  return await buildAndStoreSnap(room, charId, sheet, { overwrite: Boolean(existing) });
}

async function compact(room, charId, snap, ops) {
  const started = Date.now();
  const doc = new Y.Doc();
  if (snap?.stateB64) {
    try { applySafe(doc, snap.stateB64); } catch (e) { /* Snapshot neu aufbauen */ }
  }
  const included = [];
  for (const op of ops) {
    if (int(op.at, 0) > started) continue;
    try {
      applySafe(doc, op.updateB64);
      included.push(op);
    } catch (e) { /* ungültiges Update bleibt liegen und wird nicht gelöscht */ }
  }
  const coveredAt = included.reduce((m, op) => Math.max(m, int(op.at, 0)), int(snap?.coveredAt, 0));
  const next = {
    gen: snap?.gen || makeId(started),
    stateB64: bytesToB64(Y.encodeStateAsUpdate(doc)),
    coveredAt,
    at: started
  };
  await room.setJSON(snapKey(charId), next);
  const now = Date.now();
  for (const op of included) {
    if (now - int(op.at, 0) < OP_GRACE_MS) continue;
    if (int(op.at, 0) > coveredAt) continue;
    try { await room.delete(opKey(charId, op.id)); } catch (e) {}
  }
  return next;
}

export async function handleSheetRoom(chars, body, req = null, preResolvedAuth = null) {
  const respond = (data, status = 200) => json(data, status, METHODS, req);
  let effAuth = preResolvedAuth?.sessionVerified === true ? preResolvedAuth : null;
  if (!effAuth) {
    let session = null;
    try {
      session = req ? await resolveSession(req) : null;
    } catch (err) {
      if (err instanceof SessionStoreUnavailableError || err?.status === 503) {
        return respond({ error: "Server vorübergehend nicht erreichbar.", transient: true }, 503);
      }
      throw err;
    }
    if (!session?.authenticated) {
      return respond({ error: "Anmeldung erforderlich." }, 401);
    }
    if (session.mustChangePassword) {
      return respond({ error: "Bitte zuerst das Einmal-Passwort ändern.", mustChangePassword: true }, 403);
    }
    effAuth = {
      actorUser: session.user,
      userKey: session.userKey,
      isAdmin: Boolean(session.isAdmin),
      isSuperAdmin: Boolean(session.isSuperAdmin),
      sessionVerified: true
    };
  }
  const charId = String(body?.charId || "").trim();
  if (!validCharId(charId)) return respond({ error: "Ungültige Charakter-ID." }, 400);
  const action = String(body?.action || "");
  const room = roomStore();
  if (action === "sheetRoomPull") {
    const [reg, sheet, existingSnap, initialOps] = await Promise.all([
      loadRegistry(chars, REGISTRY_ID).catch(() => ({})),
      chars.get(charId, { type: "json" }).catch(() => null),
      room.get(snapKey(charId), { type: "json" }).catch(() => null),
      listOps(room, charId)
    ]);
    if ((sheet?._trashed === true || sheet?._archived === true) && !effAuth.isAdmin) {
      return respond({ error: "Charakterbogen nicht gefunden." }, 404);
    }
    if (sheet && !actorMayReadSheet(reg, sheet, charId, effAuth)) {
      return respond({ error: "Dieser NSC-Bogen ist nur für Spielleitung und Admin einsehbar." }, 403);
    }
    let snap = null;
    let ops = initialOps;
    if (existingSnap?.stateB64 && existingSnap.gen && isSnapUsable(existingSnap, initialOps, sheet)) {
      snap = existingSnap;
    } else if (isUsableSheetObj(sheet)) {
      // Selbstheilung: fehlenden oder zuvor leer/teilweise vergiftet angelegten Raum-Snapshot sauber aus dem gespeicherten Bogen aufbauen
      snap = await buildAndStoreSnap(room, charId, sheet, { overwrite: Boolean(existingSnap) });
      if (existingSnap && initialOps.length) {
        for (const op of initialOps) {
          try { await room.delete(opKey(charId, op.id)); } catch (e) {}
        }
        ops = [];
      }
    } else {
      return respond({ ok: true, charId, pending: true, snap: null, ops: [] });
    }
    if (!snap?.stateB64 || !snap.gen) {
      return respond({ ok: true, charId, pending: true, snap: null, ops: [] });
    }
    if (ops.length >= COMPACT_AT) {
      snap = await compact(room, charId, snap, ops);
      ops = await listOps(room, charId);
    }
    const knownGen = String(body?.knownGen || "").trim();
    if (knownGen && knownGen === String(snap?.gen || "")) {
      const knownSet = new Set(Array.isArray(body?.knownOpIds) ? body.knownOpIds.map(String) : []);
      const newOps = ops.filter((op) => !knownSet.has(String(op.id || "")));
      if (!newOps.length) {
        return respond({ ok: true, charId, unchanged: true, snap: { gen: snap.gen }, ops: [] });
      }
      return respond({ ok: true, charId, delta: true, snap: { gen: snap.gen }, ops: newOps });
    }
    return respond({ ok: true, charId, snap, ops });
  }
  if (action === "sheetRoomPush") {
    const updateB64 = String(body?.updateB64 || "");
    if (!updateB64 || updateB64.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(updateB64)) {
      return respond({ error: "Ungültiges Update." }, 400);
    }
    const [reg, sheet] = await Promise.all([
      loadRegistry(chars, REGISTRY_ID).catch(() => ({})),
      chars.get(charId, { type: "json" }).catch(() => null)
    ]);
    if (sheet?._trashed === true) {
      return respond({ error: "Gelöschter Charakterbogen kann nicht bearbeitet werden." }, 403);
    }
    if (sheet?._archived === true && !effAuth.isAdmin) {
      return respond({ error: "Charakterbogen nicht gefunden." }, 404);
    }
    if (sheet && !actorMayWrite(reg, sheet, charId, effAuth)) return respond({ error: "Keine Schreibrechte für diesen Bogen." }, 403);
    try {
      const probe = new Y.Doc();
      applySafe(probe, updateB64);
    } catch (e) {
      return respond({ error: "Update konnte nicht gelesen werden." }, 400);
    }
    const at = Date.now();
    const id = makeId(at);
    const rec = {
      id,
      at,
      updateB64,
      actor: String(effAuth.actorUser || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 48),
      tabId: String(body?.tabId || "").replace(/[^\w-]/g, "").slice(0, 64)
    };
    await room.setJSON(opKey(charId, id), rec);
    const { blobs } = await room.list({ prefix: `op:${charId}:` });
    if ((blobs || []).length >= COMPACT_AT) {
      const [snap, ops] = await Promise.all([
        room.get(snapKey(charId), { type: "json" }).catch(() => null),
        listOps(room, charId)
      ]);
      if (ops.length >= COMPACT_AT && snap && isSnapUsable(snap, ops, sheet)) await compact(room, charId, snap, ops);
    }
    return respond({ ok: true, id, at });
  }
  return respond({ error: "Unbekannte Raum-Aktion." }, 400);
}

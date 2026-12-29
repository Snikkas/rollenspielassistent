// Raum eines Charakterbogens: unveränderliche Yjs-Updates plus Snapshot.
// Zwei Schreibvorgänge treffen nie denselben Schlüssel. Der Snapshot ist nur ein Cache.

import * as Y from "yjs";
import { openStore, json, loadRegistry, int } from "./shared.mjs";
import { projectSheet } from "../../js/sheet-proj.js";
import { writeTree, readTree } from "../../js/sheet-bind.js";

const REGISTRY_ID = "_lobby_meta_registry_";
const ROOM_STORE = "scherbensturm-sheet-room";
const MAX_B64 = 900000;
const COMPACT_AT = 40;
const OP_GRACE_MS = 120000;
const METHODS = "GET, POST, PATCH, DELETE, OPTIONS";

const ok = (data, status = 200) => json(data, status, METHODS);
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

function actorMayWrite(reg, sheet, charId, body) {
  const actor = String(body?.actorUser || "").trim().toLowerCase();
  if (!actor) return false;
  const reqHash = String(body?.adminHash || "").trim();
  const regHash = String(reg?.adminHash || "").trim();
  if (regHash && reqHash && reqHash === regHash) return true;
  if (!regHash && body?.isAdmin === true) return true;
  const owner = String(reg?.claims?.[charId] || sheet?.owner || sheet?._summary?.owner || "").trim().toLowerCase();
  if (!owner || actor === owner) return true;
  const gmUsers = Array.isArray(reg?.gmUsers) ? reg.gmUsers.map((u) => String(u || "").trim().toLowerCase()).filter(Boolean) : [];
  if (!gmUsers.includes(actor)) return false;
  const campId = String(reg?.charCampaigns?.[charId] || sheet?.campaignId || sheet?._summary?.campaignId || "default").trim() || "default";
  const camps = Array.isArray(reg?.campaigns) ? reg.campaigns : [];
  const check = (cid) => {
    if (!cid || cid === "default") return campId === "default";
    const cObj = camps.find((c) => c && c.id === cid);
    const cGms = Array.isArray(cObj?.gmUsers) ? cObj.gmUsers.map((u) => String(u || "").trim().toLowerCase()) : [];
    return cGms.includes(actor);
  };
  if (check(campId)) return true;
  const enemyCamps = [
    ...(Array.isArray(reg?.enemyMeta?.[charId]?.campaignIds) ? reg.enemyMeta[charId].campaignIds : []),
    ...(Array.isArray(sheet?.enemyMeta?.campaignIds) ? sheet.enemyMeta.campaignIds : [])
  ];
  return enemyCamps.some((cid) => check(String(cid || "").trim()));
}

async function listOps(store, charId) {
  const prefix = `op:${charId}:`;
  const { blobs } = await store.list({ prefix });
  const out = [];
  for (const blob of blobs || []) {
    if (!blob?.key || !blob.key.startsWith(prefix)) continue;
    try {
      const rec = await store.get(blob.key, { type: "json" });
      if (rec && rec.updateB64 && rec.id) out.push(rec);
    } catch (e) { /* einzelner beschädigter Eintrag blockiert den Raum nicht */ }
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

export async function handleSheetRoom(chars, body) {
  const charId = String(body?.charId || "").trim();
  if (!validCharId(charId)) return ok({ error: "Ungültige Charakter-ID." }, 400);
  const action = String(body?.action || "");
  const room = roomStore();
  if (action === "sheetRoomPull") {
    const [sheet, existingSnap, initialOps] = await Promise.all([
      chars.get(charId, { type: "json" }).catch(() => null),
      room.get(snapKey(charId), { type: "json" }).catch(() => null),
      listOps(room, charId)
    ]);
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
      return ok({ ok: true, charId, pending: true, snap: null, ops: [] });
    }
    if (!snap?.stateB64 || !snap.gen) {
      return ok({ ok: true, charId, pending: true, snap: null, ops: [] });
    }
    if (ops.length >= COMPACT_AT) {
      snap = await compact(room, charId, snap, ops);
      ops = await listOps(room, charId);
    }
    return ok({ ok: true, charId, snap, ops });
  }
  if (action === "sheetRoomPush") {
    const updateB64 = String(body?.updateB64 || "");
    if (!updateB64 || updateB64.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(updateB64)) {
      return ok({ error: "Ungültiges Update." }, 400);
    }
    let sheet = null;
    let reg = {};
    try { reg = await loadRegistry(chars, REGISTRY_ID); } catch (e) { reg = {}; }
    try { sheet = await chars.get(charId, { type: "json" }); } catch (e) { sheet = null; }
    if (sheet && !actorMayWrite(reg, sheet, charId, body)) return ok({ error: "Keine Schreibrechte für diesen Bogen." }, 403);
    try {
      const probe = new Y.Doc();
      applySafe(probe, updateB64);
    } catch (e) {
      return ok({ error: "Update konnte nicht gelesen werden." }, 400);
    }
    const at = Date.now();
    const id = makeId(at);
    const rec = {
      id,
      at,
      updateB64,
      actor: String(body?.actorUser || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 48),
      tabId: String(body?.tabId || "").replace(/[^\w-]/g, "").slice(0, 64)
    };
    await room.setJSON(opKey(charId, id), rec);
    const snap = await room.get(snapKey(charId), { type: "json" }).catch(() => null);
    const ops = await listOps(room, charId);
    if (ops.length >= COMPACT_AT && snap && isSnapUsable(snap, ops, sheet)) await compact(room, charId, snap, ops);
    return ok({ ok: true, id, at });
  }
  return ok({ error: "Unbekannte Raum-Aktion." }, 400);
}

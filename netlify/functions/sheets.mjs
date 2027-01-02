import crypto from "node:crypto";
import { preflightResponse, applyCors, json, openStore, int, loadRegistry, extractOrigin, isAllowedOrigin } from "../lib/shared.mjs";
import { handleSheetRoom } from "../lib/sheet-room.mjs";
import { resolveSession, getSuperAdminKey, SessionStoreUnavailableError } from "../lib/session.mjs";
import { WIKI_STORE_ID, createEmptyWikiDoc, sanitizeWikiDocForRole, applyWikiMutation } from "../lib/wiki-store.mjs";

const REGISTRY_ID = "_lobby_meta_registry_";
const LOBBY_INDEX_ID = "_lobby_sheets_index_";
const REGISTRY_SNAPSHOTS_ID = "_registry_snapshots_";
const MAX_REGISTRY_SNAPSHOTS = 10;
const ALLOWED_SYSTEM_STORE_IDS = new Set([
  REGISTRY_ID,
  "_power_library_",
  "_patchnotes_",
  "_feedback_store_",
  "_custom_icons_",
  "_token_markers_",
  WIKI_STORE_ID,
]);
const ALLOWED_DELTA_KEYS = ["lpCurrent", "mlpCurrent", "apCurrent", "mapCurrent"];
const SHEET_METHODS = "GET, POST, PATCH, DELETE, OPTIONS";

const jsonResp = (data, status = 200) => json(data, status, SHEET_METHODS);
const toIntSafe = int;

function getCharStore() {
  return openStore("scherbensturm-chars");
}

function getMapStore() {
  return openStore("scherbensturm-maps");
}

const makeDeStamp = () => {
  try {
    return new Date().toLocaleString("de-DE", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  } catch (e) {
    return new Date().toISOString();
  }
};

async function loadRegistryObj(store) {
  return loadRegistry(store, REGISTRY_ID);
}

export function stripRegistrySecrets(reg) {
  if (!reg || typeof reg !== "object") return reg;
  const out = { ...reg };
  delete out.adminHash;
  if (out.users && typeof out.users === "object") {
    const cleanUsers = {};
    for (const [k, v] of Object.entries(out.users)) {
      if (v && typeof v === "object") {
        const u = { ...v };
        delete u.passHash;
        cleanUsers[k] = u;
      } else {
        cleanUsers[k] = v;
      }
    }
    out.users = cleanUsers;
  }
  return out;
}

export function preserveLegacyHashesOnWrite(prevReg, nextReg, { protectSuperAdmin = false } = {}) {
  const prev = prevReg && typeof prevReg === "object" ? prevReg : {};
  const next = nextReg && typeof nextReg === "object" ? { ...nextReg } : {};
  if (prev.adminHash) next.adminHash = prev.adminHash;

  const prevUsers = prev.users && typeof prev.users === "object" ? prev.users : {};
  const nextUsers = next.users && typeof next.users === "object" ? { ...next.users } : {};
  const prevPassByLow = new Map();
  let prevSuperKey = "";
  let prevSuperEntry = null;
  const superKey = getSuperAdminKey();

  for (const [pk, pv] of Object.entries(prevUsers)) {
    const pkLow = String(pk || "").trim().toLowerCase();
    if (!pkLow || !pv || typeof pv !== "object") continue;
    if (!pv._deleted && pv.passHash) {
      prevPassByLow.set(pkLow, String(pv.passHash));
    }
    if (!pv._deleted && pkLow === superKey) {
      prevSuperKey = pk;
      prevSuperEntry = pv;
    }
  }

  for (const [nk, nv] of Object.entries(nextUsers)) {
    if (!nv || typeof nv !== "object" || nv._deleted) continue;
    const nkLow = String(nk || "").trim().toLowerCase();
    if (!nv.passHash && prevPassByLow.has(nkLow)) {
      nextUsers[nk] = { ...nv, passHash: prevPassByLow.get(nkLow) };
    }
  }

  if (protectSuperAdmin && prevSuperKey && prevSuperEntry) {
    for (const nk of Object.keys(nextUsers)) {
      if (String(nk || "").trim().toLowerCase() === superKey && nk !== prevSuperKey) {
        delete nextUsers[nk];
      }
    }
    nextUsers[prevSuperKey] = { ...prevSuperEntry };
  }

  next.users = nextUsers;
  return next;
}

export function preserveCampaignsOnAdminWrite(prevReg, nextReg, { allowCampaignDelete = false } = {}) {
  const prev = prevReg && typeof prevReg === "object" ? prevReg : {};
  const next = nextReg && typeof nextReg === "object" ? { ...nextReg } : {};
  const prevCamps = Array.isArray(prev.campaigns) ? prev.campaigns.filter((c) => c && typeof c === "object" && String(c.id || "").trim()) : [];
  const nextCamps = Array.isArray(next.campaigns) ? next.campaigns.filter((c) => c && typeof c === "object" && String(c.id || "").trim()) : [];
  const prevNonDefault = prevCamps.filter((c) => String(c.id).trim() !== "default");
  const nextNonDefault = nextCamps.filter((c) => String(c.id).trim() !== "default");

  // Schutz gegen Massen-Verlust (z. B. durch veralteten/leeren Browser-Cache):
  // - Ohne explizites allowCampaignDelete darf kein Registry-Write bestehende Kampagnen entfernen.
  // - Selbst mit allowCampaignDelete wird ein Komplett-Wipe von >= 2 Kampagnen auf 0 blockiert (UI löscht stets einzeln).
  const isSuspiciousMassWipe = prevNonDefault.length >= 2 && nextNonDefault.length === 0;
  if (prevNonDefault.length > 0 && (!allowCampaignDelete || isSuspiciousMassWipe)) {
    const nextIds = new Set(nextCamps.map((c) => String(c.id).trim()));
    const restoredCamps = prevNonDefault.filter((c) => !nextIds.has(String(c.id).trim()));
    if (restoredCamps.length > 0) {
      const mergedCamps = [...nextCamps, ...restoredCamps];
      next.campaigns = mergedCamps;
      const restoredIds = new Set(restoredCamps.map((c) => String(c.id).trim()));

      // Charakter-Kampagnen-Zuordnungen für bewahrte Kampagnen nicht auf "default" zurücksetzen
      if (prev.charCampaigns && typeof prev.charCampaigns === "object") {
        const nextCharCamps = (next.charCampaigns && typeof next.charCampaigns === "object") ? { ...next.charCampaigns } : {};
        for (const [cid, prevCid] of Object.entries(prev.charCampaigns)) {
          const pCid = String(prevCid || "").trim();
          const nCid = String(nextCharCamps[cid] || "").trim();
          if (restoredIds.has(pCid) && (!nCid || nCid === "default")) {
            nextCharCamps[cid] = pCid;
          }
        }
        next.charCampaigns = nextCharCamps;
      }

      // Gegner-Kampagnen-Zuordnungen für bewahrte Kampagnen erhalten
      if (prev.enemyMeta && typeof prev.enemyMeta === "object") {
        const nextEnemyMeta = (next.enemyMeta && typeof next.enemyMeta === "object") ? { ...next.enemyMeta } : {};
        for (const [eid, prevEm] of Object.entries(prev.enemyMeta)) {
          if (!prevEm || typeof prevEm !== "object") continue;
          const prevECamps = Array.isArray(prevEm.campaignIds) ? prevEm.campaignIds.map((x) => String(x || "").trim()).filter((x) => restoredIds.has(x)) : [];
          if (!prevECamps.length) continue;
          const curEm = nextEnemyMeta[eid];
          if (!curEm || typeof curEm !== "object") {
            nextEnemyMeta[eid] = prevEm;
          } else {
            const curIds = Array.isArray(curEm.campaignIds) ? curEm.campaignIds.map((x) => String(x || "").trim()).filter(Boolean) : [];
            const mergedIds = [...new Set([...curIds, ...prevECamps])];
            nextEnemyMeta[eid] = { ...curEm, campaignIds: mergedIds };
          }
        }
        next.enemyMeta = nextEnemyMeta;
      }

      // Initiative-Zustände bewahrter Kampagnen erhalten
      if (prev.initiatives && typeof prev.initiatives === "object") {
        const nextInis = (next.initiatives && typeof next.initiatives === "object") ? { ...next.initiatives } : {};
        for (const cid of restoredIds) {
          if (prev.initiatives[cid] && !nextInis[cid]) {
            nextInis[cid] = prev.initiatives[cid];
          }
        }
        next.initiatives = nextInis;
      }

      // Bei offensichtlich leerem Snapshot auch gmUsers/lobbyLogo vom Server erhalten
      if (nextNonDefault.length === 0) {
        if (Array.isArray(prev.gmUsers) && prev.gmUsers.length && (!Array.isArray(next.gmUsers) || next.gmUsers.length === 0)) {
          next.gmUsers = [...prev.gmUsers];
        }
        if (prev.lobbyLogo && !next.lobbyLogo) {
          next.lobbyLogo = prev.lobbyLogo;
        }
      }
    }
  }

  return next;
}


async function readSheet(store, charId) {
  try {
    if (typeof store.getWithMetadata === "function") {
      const loaded = await store.getWithMetadata(charId, { type: "json" });
      if (!loaded || !loaded.data || typeof loaded.data !== "object") return { missing: true };
      return { sheet: loaded.data, etag: String(loaded.etag || "") };
    }
  } catch (err) {
    console.warn("Blatt-Metadaten lesen fehlgeschlagen:", charId, err);
  }
  try {
    const sheet = await store.get(charId, { type: "json" });
    if (!sheet || typeof sheet !== "object") return { missing: true };
    return { sheet, etag: "" };
  } catch (err) {
    console.warn("Blatt lesen fehlgeschlagen:", charId, err);
    return { missing: true };
  }
}

async function etagChanged(store, charId, etag) {
  if (!etag || typeof store.getMetadata !== "function") return false;
  try {
    const fresh = await store.getMetadata(charId);
    return Boolean(fresh?.etag && fresh.etag !== etag);
  } catch (err) {
    console.warn("ETag-Prüfung fehlgeschlagen:", charId, err);
    return false;
  }
}

// Blobs v8 ignoriert onlyIfMatch. Der ETag-Vergleich davor ist nur Best-Effort, kein atomares CAS.
async function writeSheet(store, charId, sheet) {
  await store.setJSON(charId, sheet);
}

async function commitBestEffort(store, charId, mutate, attempt = 0) {
  const loaded = await readSheet(store, charId);
  if (loaded.missing) return { missing: true };
  const sheet = loaded.sheet;
  const etag = loaded.etag;
  const early = mutate(sheet);
  if (early && early.stop) return early;
  if (etag && (await etagChanged(store, charId, etag)) && attempt < 2) {
    return commitBestEffort(store, charId, mutate, attempt + 1);
  }
  await writeSheet(store, charId, sheet);
  return { sheet };
}

const CONFLICT = () => jsonResp({ error: "Gleichzeitige Änderung am Charakterbogen. Bitte erneut versuchen." }, 409);

async function resolveSessionAuth(req) {
  const session = await resolveSession(req);
  if (!session?.authenticated) return null;
  return {
    actorUser: session.user,
    userKey: session.userKey,
    isAdmin: Boolean(session.isAdmin),
    isSuperAdmin: Boolean(session.isSuperAdmin),
    mustChangePassword: Boolean(session.mustChangePassword),
    sessionVerified: true
  };
}

export function resolveAuthContext(reg, sheet, charId, sessionAuth) {
  const verified = sessionAuth?.sessionVerified === true;
  const actorLow = verified ? String(sessionAuth?.userKey || sessionAuth?.actorUser || "").trim().toLowerCase() : "";
  const isAdmin = verified ? Boolean(sessionAuth?.isAdmin) : false;
  const isSuperAdmin = verified ? Boolean(sessionAuth?.isSuperAdmin) : false;
  const isEnemy = Boolean(
    sheet?.sheetType === "enemy" ||
    sheet?._summary?.sheetType === "enemy" ||
    reg?.enemyMeta?.[charId]
  );
  const sheetOwner = String(reg?.claims?.[charId] || sheet?.owner || sheet?._summary?.owner || "").trim().toLowerCase();
  const isOwner = Boolean(actorLow && sheetOwner && actorLow === sheetOwner);
  const campId = String(reg?.charCampaigns?.[charId] || sheet?.campaignId || sheet?._summary?.campaignId || "default").trim() || "default";
  const globalGms = Array.isArray(reg?.gmUsers)
    ? reg.gmUsers.map((u) => String(u || "").trim().toLowerCase()).filter(Boolean)
    : [];
  const isGlobalGm = Boolean(actorLow && globalGms.includes(actorLow));
  const camps = Array.isArray(reg?.campaigns) ? reg.campaigns : [];
  const checkCampGm = (cid) => {
    if (!cid || cid === "default") return false;
    const cObj = camps.find((c) => c && c.id === cid);
    const cGms = Array.isArray(cObj?.gmUsers)
      ? cObj.gmUsers.map((u) => String(u || "").trim().toLowerCase()).filter(Boolean)
      : [];
    return Boolean(isGlobalGm && cGms.includes(actorLow));
  };
  const isAnyGm = Boolean(
    isGlobalGm ||
    (actorLow && camps.some((c) => Array.isArray(c?.gmUsers) && c.gmUsers.some((u) => String(u || "").trim().toLowerCase() === actorLow)))
  );
  const enemyCampIds = [
    ...(Array.isArray(reg?.enemyMeta?.[charId]?.campaignIds) ? reg.enemyMeta[charId].campaignIds : []),
    ...(Array.isArray(sheet?.enemyMeta?.campaignIds) ? sheet.enemyMeta.campaignIds : []),
    ...(Array.isArray(sheet?._summary?.enemyMeta?.campaignIds) ? sheet._summary.enemyMeta.campaignIds : [])
  ].map((c) => String(c || "").trim()).filter(Boolean);
  const isCampaignGm = isEnemy
    ? Boolean(
        enemyCampIds.some((cid) => checkCampGm(cid)) ||
        (isGlobalGm && enemyCampIds.length === 0)
      )
    : Boolean(campId !== "default" && checkCampGm(campId));
  const canEditSheet = isEnemy
    ? Boolean(isAdmin || isCampaignGm || (isOwner && isAnyGm))
    : Boolean(isAdmin || isOwner || isCampaignGm || (!sheetOwner && Boolean(actorLow)));
  return { actorLow, isAdmin, isSuperAdmin, isEnemy, sheetOwner, isOwner, campId, isGlobalGm, isAnyGm, isCampaignGm, canEditSheet };
}

function canViewerReadEnemy(reg, sheet, charId, ctx) {
  if (!ctx.isEnemy) return true;
  if (ctx.canEditSheet) return true;
  if (!ctx.actorLow) return false;
  const em = reg?.enemyMeta?.[charId] || sheet?.enemyMeta || sheet?._summary?.enemyMeta || {};
  const visByCamp = em?.diceVisibleByCamp && typeof em.diceVisibleByCamp === "object" ? em.diceVisibleByCamp : {};
  const camps = Array.isArray(reg?.campaigns) ? reg.campaigns : [];
  const inits = reg?.initiatives && typeof reg.initiatives === "object" ? reg.initiatives : {};
  for (const cObj of camps) {
    if (!cObj || !cObj.id || cObj.id === "default") continue;
    const cid = String(cObj.id);
    const allowed = Array.isArray(cObj.allowedUsers) ? cObj.allowedUsers.map((u) => String(u || "").trim().toLowerCase()) : [];
    const gms = Array.isArray(cObj.gmUsers) ? cObj.gmUsers.map((u) => String(u || "").trim().toLowerCase()) : [];
    if (!allowed.includes(ctx.actorLow) && !gms.includes(ctx.actorLow)) continue;
    if (visByCamp[cid] === true) return true;
    const ini = inits[cid];
    if (ini?.active && Array.isArray(ini.entries) && ini.entries.some((e) => e && e.charId === charId && !e.hidden && e.visible !== false)) {
      return true;
    }
  }
  return false;
}

export function filterPrivateNotesForViewer(data) {
  if (!data || typeof data !== "object") return data;
  const out = { ...data };
  if (Array.isArray(out.campaignNotes)) {
    out.campaignNotes = out.campaignNotes.filter((n) => n && n.isPublic === true);
  }
  if (Array.isArray(out.campNoteFolders)) {
    out.campNoteFolders = out.campNoteFolders.filter((f) => f && f.isPublic === true);
  }
  if (out.activeCampNoteId && Array.isArray(out.campaignNotes) && !out.campaignNotes.some((n) => n.id === out.activeCampNoteId)) {
    out.activeCampNoteId = out.campaignNotes[0]?.id || "";
  }
  return out;
}

function sanitizeRegistryForNonAdmin(prevReg, nextReg, ctx) {
  const prev = prevReg && typeof prevReg === "object" ? prevReg : {};
  const next = nextReg && typeof nextReg === "object" ? { ...nextReg } : {};
  // Privilegierte Admin-/GM-/System-Felder für Nicht-Admins immer vom Server bewahren
  delete next.coAdmins;
  if (prev.adminHash) next.adminHash = prev.adminHash;
  else delete next.adminHash;
  next.gmUsers = Array.isArray(prev.gmUsers) ? prev.gmUsers : [];
  next.lobbyLogo = prev.lobbyLogo !== undefined ? prev.lobbyLogo : "";
  next.deletedCharIds = Array.isArray(prev.deletedCharIds) ? prev.deletedCharIds : [];

  // Benutzerkonten: nur eigener bestehender Eintrag änderbar (keine Neuanlagen, keine fremden Änderungen/Löschungen)
  const prevUsers = prev.users && typeof prev.users === "object" ? prev.users : {};
  const incomingUsers = next.users && typeof next.users === "object" ? next.users : {};
  const outUsers = { ...prevUsers };
  if (ctx.actorLow) {
    let ownPrevKey = "";
    for (const [k, v] of Object.entries(prevUsers)) {
      if (k.toLowerCase() === ctx.actorLow && v && typeof v === "object" && !v._deleted) {
        ownPrevKey = k;
        break;
      }
    }
    if (ownPrevKey) {
      for (const [nk, nv] of Object.entries(incomingUsers)) {
        if (nk.toLowerCase() === ctx.actorLow && nv && typeof nv === "object" && !nv._deleted) {
          outUsers[ownPrevKey] = {
            ...nv,
            ...(prevUsers[ownPrevKey].userId ? { userId: prevUsers[ownPrevKey].userId } : {}),
            ...(prevUsers[ownPrevKey].createdAt ? { createdAt: prevUsers[ownPrevKey].createdAt } : {}),
            ...(Array.isArray(prevUsers[ownPrevKey].nameHistory) ? { nameHistory: prevUsers[ownPrevKey].nameHistory } : {})
          };
          break;
        }
      }
    }
  }
  next.users = outUsers;

  // Kampagnen: Nicht-Admins können keine Kampagnen anlegen/löschen/archivieren oder GM-Listen ändern
  const prevCamps = Array.isArray(prev.campaigns) ? prev.campaigns : [];
  const nextCamps = Array.isArray(next.campaigns) ? next.campaigns : [];
  const nextCampById = new Map(nextCamps.filter((c) => c && c.id).map((c) => [c.id, c]));
  next.campaigns = prevCamps.map((pc) => {
    if (!pc || !pc.id) return pc;
    const nc = nextCampById.get(pc.id);
    if (!nc) return pc;
    const pcGms = Array.isArray(pc.gmUsers) ? pc.gmUsers.map((u) => String(u || "").trim().toLowerCase()) : [];
    const isThisCampGm = Boolean(ctx.isGlobalGm && ctx.actorLow && pcGms.includes(ctx.actorLow));
    if (!isThisCampGm) return pc;
    return {
      ...pc,
      ...(nc.allowedUsers !== undefined ? { allowedUsers: nc.allowedUsers } : {}),
      ...(nc.name !== undefined ? { name: nc.name } : {}),
      ...(nc.img !== undefined ? { img: nc.img } : {}),
      ...(nc.color !== undefined ? { color: nc.color } : {}),
      ...(nc.bgColor !== undefined ? { bgColor: nc.bgColor } : {}),
      gmUsers: pc.gmUsers
    };
  });

  // NSC-Metadaten & -Ordner nur für GMs/Admins änderbar
  if (!ctx.isAnyGm) {
    next.enemyMeta = (prev.enemyMeta && typeof prev.enemyMeta === "object") ? prev.enemyMeta : {};
    next.enemyFolders = Array.isArray(prev.enemyFolders) ? prev.enemyFolders : [];
  }

  // Claims & Kampagnen-Zuordnungen fremder Charaktere (inkl. neuer Claims auf fremde Namen) schützen
  const prevClaims = prev.claims && typeof prev.claims === "object" ? prev.claims : {};
  const incomingClaims = next.claims && typeof next.claims === "object" ? next.claims : {};
  const prevCharCamps = prev.charCampaigns && typeof prev.charCampaigns === "object" ? prev.charCampaigns : {};
  const incomingCharCamps = next.charCampaigns && typeof next.charCampaigns === "object" ? next.charCampaigns : {};
  const campGmSet = new Set(
    prevCamps
      .filter((c) => c && c.id && c.id !== "default" && ctx.isGlobalGm && ctx.actorLow && Array.isArray(c.gmUsers) && c.gmUsers.some((u) => String(u || "").trim().toLowerCase() === ctx.actorLow))
      .map((c) => c.id)
  );
  const outClaims = { ...prevClaims };
  const outCharCamps = { ...prevCharCamps };
  for (const [cid, val] of Object.entries(incomingClaims)) {
    const prevOwnerRaw = prevClaims[cid];
    const prevOwnLow = String(prevOwnerRaw || "").trim().toLowerCase();
    const prevCamp = String(prevCharCamps[cid] || "default");
    const nextOwnLow = String(val || "").trim().toLowerCase();
    const nextCamp = String(incomingCharCamps[cid] || prevCamp || "default");
    if (prevOwnLow) {
      if (prevOwnLow === ctx.actorLow || campGmSet.has(prevCamp)) {
        outClaims[cid] = val;
      }
    } else if (ctx.actorLow && (nextOwnLow === ctx.actorLow || campGmSet.has(nextCamp))) {
      outClaims[cid] = val;
    }
  }
  for (const [cid, val] of Object.entries(incomingCharCamps)) {
    const prevOwnLow = String(prevClaims[cid] || "").trim().toLowerCase();
    const prevCamp = String(prevCharCamps[cid] || "default");
    const nextCamp = String(val || "default");
    if (prevOwnLow) {
      if (prevOwnLow === ctx.actorLow || campGmSet.has(prevCamp)) {
        outCharCamps[cid] = val;
      }
    } else if (ctx.actorLow && (String(outClaims[cid] || "").trim().toLowerCase() === ctx.actorLow || campGmSet.has(nextCamp))) {
      outCharCamps[cid] = val;
    }
  }
  next.claims = outClaims;
  next.charCampaigns = outCharCamps;

  // charLobby (Lobby-Sichtbarkeit / Zur Startseite schicken): Nicht-Admins dürfen nur eigene Bögen umschalten
  const prevCharLobby = prev.charLobby && typeof prev.charLobby === "object" ? prev.charLobby : {};
  const incomingCharLobby = next.charLobby && typeof next.charLobby === "object" ? next.charLobby : {};
  const outCharLobby = { ...prevCharLobby };
  for (const [cid, val] of Object.entries(incomingCharLobby)) {
    const prevOwnLow = String(prevClaims[cid] || "").trim().toLowerCase();
    const canToggleOwn = prevOwnLow
      ? prevOwnLow === ctx.actorLow
      : Boolean(ctx.actorLow && String(outClaims[cid] || "").trim().toLowerCase() === ctx.actorLow);
    if (canToggleOwn) {
      outCharLobby[cid] = val === false ? false : true;
    }
  }
  next.charLobby = outCharLobby;
  return next;
}

export function filterFeedbackForNonAdmin(doc, actorLow) {
  const lowKey = String(actorLow || "").trim().toLowerCase();
  const base = doc && typeof doc === "object" ? doc : {};
  const fb = base.feedback && typeof base.feedback === "object" ? base.feedback : base;
  const items = Array.isArray(fb.items)
    ? fb.items.filter((it) => it && lowKey && String(it.author || it.user || "").trim().toLowerCase() === lowKey)
    : [];
  const backlog = Array.isArray(fb.backlog)
    ? fb.backlog.filter((b) => b && lowKey && String(b.author || b.user || "").trim().toLowerCase() === lowKey)
    : [];
  const filteredFb = {
    folders: [{ id: "fb_inbox", name: "📥 Posteingang", isSystem: true }],
    items,
    backlog
  };
  return base.feedback && typeof base.feedback === "object"
    ? { ...base, feedback: filteredFb }
    : { charId: "_feedback_store_", feedback: filteredFb };
}

function mergeFeedbackForNonAdmin(prevDoc, nextDoc, actorLow, actorName = "") {
  const cleanActorName = String(actorName || actorLow || "").trim();
  const prevFb = prevDoc?.feedback && typeof prevDoc.feedback === "object" ? prevDoc.feedback : (prevDoc || {});
  const nextFb = nextDoc?.feedback && typeof nextDoc.feedback === "object" ? nextDoc.feedback : (nextDoc || {});
  const prevItems = Array.isArray(prevFb.items) ? prevFb.items : [];
  const nextItems = Array.isArray(nextFb.items) ? nextFb.items : [];
  const byId = new Map(prevItems.filter((it) => it && it.id).map((it) => [String(it.id), it]));
  if (actorLow) {
    for (const it of nextItems) {
      if (!it || !it.id) continue;
      const id = String(it.id);
      const prev = byId.get(id);
      if (!prev) {
        const msgs = Array.isArray(it.messages)
          ? it.messages.map((m) => (m && typeof m === "object" ? { ...m, author: cleanActorName, isAdmin: false } : m))
          : [];
        byId.set(id, {
          ...it,
          author: cleanActorName,
          folderId: "fb_inbox",
          lastAdminReplyMs: 0,
          messages: msgs
        });
      } else {
        const prevAuthorLow = String(prev.author || prev.user || "").trim().toLowerCase();
        if (!prevAuthorLow || prevAuthorLow !== actorLow) continue;
        const prevMsgs = Array.isArray(prev.messages) ? prev.messages : [];
        const prevMsgIds = new Set(prevMsgs.map((m) => String(m?.id || "")));
        const added = Array.isArray(it.messages)
          ? it.messages
              .filter((m) => m && m.id && !prevMsgIds.has(String(m.id)))
              .map((m) => ({ ...m, author: cleanActorName, isAdmin: false }))
          : [];
        byId.set(id, { ...prev, messages: [...prevMsgs, ...added] });
      }
    }
  }
  const mergedFb = {
    ...prevFb,
    items: [...byId.values()],
    folders: Array.isArray(prevFb.folders) ? prevFb.folders : [],
    backlog: Array.isArray(prevFb.backlog) ? prevFb.backlog : []
  };
  return { ...nextDoc, feedback: mergedFb };
}

function buildExtraBars(d) {
  const out = [];
  const cr = d && d.customRes;
  if (cr && typeof cr === "object" && String(cr.name || "").trim()) {
    out.push({
      id: "cres",
      name: String(cr.name).slice(0, 40),
      current: toIntSafe(cr.current, 0),
      max: toIntSafe(cr.max, 0),
      color: /^#[0-9a-fA-F]{6}$/.test(String(cr.color || "")) ? String(cr.color) : "#c084fc"
    });
  }
  const list = Array.isArray(d?.extraSecList) ? d.extraSecList : [];
  for (const x of list.slice(0, 8)) {
    if (!x || typeof x !== "object" || !x.id) continue;
    out.push({
      id: String(x.id).slice(0, 40),
      name: String(x.name || "Ressource").slice(0, 40),
      current: toIntSafe(x.current, 0),
      max: toIntSafe(x.max, 0),
      color: /^#[0-9a-fA-F]{6}$/.test(String(x.color || "")) ? String(x.color) : "#34d399"
    });
  }
  return out;
}

const NON_STACKABLE_STD_STATUSES = new Set(["nass", "schock", "schmerz", "wehrlos"]);

function buildActiveStatuses(d) {
  const se = d && d.statusEffects && typeof d.statusEffects === "object" ? d.statusEffects : null;
  if (!se) return Array.isArray(d?._summary?.activeStatuses) ? d._summary.activeStatuses : [];
  const custList = Array.isArray(d?.customStatusDefs) ? d.customStatusDefs : [];
  const custByKey = new Map();
  for (const c of custList) {
    if (c && c.k) custByKey.set(String(c.k), c);
  }
  const out = [];
  for (const [k, v] of Object.entries(se)) {
    if (v && v.active) {
      const key = String(k).slice(0, 64);
      const cust = custByKey.get(key);
      const nonStack = cust ? (cust.stackable === false) : NON_STACKABLE_STD_STATUSES.has(key);
      const stacks = nonStack ? 1 : Math.max(1, toIntSafe(v.stacks, 1));
      if (cust) {
        out.push({
          k: key,
          stacks,
          isCustom: true,
          name: String(cust.name || key).slice(0, 48),
          icon: String(cust.icon || "✨").slice(0, 8),
          color: /^#[0-9a-fA-F]{6}$/.test(String(cust.color || "")) ? String(cust.color) : "",
          polarity: cust.polarity === "pos" ? "pos" : cust.polarity === "neg" ? "neg" : "neutral"
        });
      } else {
        out.push({ k: key, stacks });
      }
    }
  }
  return out;
}

function buildSheetSummaryItem(key, d) {
  const isEnemy = d.sheetType === "enemy" || d._summary?.sheetType === "enemy";
  return {
    id: key,
    name: d.profile?.name || "Unbenannter Charakter",
    ancestry: d.profile?.ancestry || "",
    concept: d.profile?.concept || "",
    avatar: d.profile?.avatar || "",
    owner: d.owner || d._summary?.owner || "",
    campaignId: d.campaignId || d._summary?.campaignId || "default",
    sheetType: isEnemy ? "enemy" : "character",
    enemyMeta: isEnemy ? (d.enemyMeta || d._summary?.enemyMeta || null) : null,
    level: d.progression?.level || 1,
    lpCurrent: d.secondary?.lpCurrent ?? 8,
    lpMax: d._summary?.lpMax ?? 8,
    mlpCurrent: d.secondary?.mlpCurrent ?? 8,
    mlpMax: d._summary?.mlpMax ?? 8,
    lpRegen: d._summary?.lpRegen ?? (String(d.secondary?.lpRegenOvr ?? "").trim() !== "" ? toIntSafe(d.secondary.lpRegenOvr, 5) : 5),
    mlpRegen: d._summary?.mlpRegen ?? (String(d.secondary?.mlpRegenOvr ?? "").trim() !== "" ? toIntSafe(d.secondary.mlpRegenOvr, 5) : 5),
    apCurrent: d.secondary?.apCurrent ?? 3,
    apMax: d._summary?.apMax ?? 3,
    mapCurrent: d.secondary?.mapCurrent ?? 3,
    mapMax: d._summary?.mapMax ?? 3,
    extraBars: buildExtraBars(d),
    activeStatuses: buildActiveStatuses(d),
    ini: d._summary?.ini ?? 0,
    hasPin: false,
    updatedAt: d._summary?.updatedAt || "",
    ...(d._trashed ? {
      trashedAt: String(d._trashedAt || ""),
      trashedAtMs: toIntSafe(d._trashedAtMs, 0),
      trashedBy: String(d._trashedBy || "")
    } : {}),
    ...(d._archived ? {
      archived: true,
      archivedAt: String(d._archivedAt || ""),
      archivedAtMs: toIntSafe(d._archivedAtMs, 0),
      archivedBy: String(d._archivedBy || ""),
      archivedPrevLobby: d._archivedPrevLobby !== false
    } : {})
  };
}

async function handleDeltaResource(store, body, attempt = 0) {
  const charId = String(body?.charId || "").trim();
  if (!charId || charId.startsWith("_")) {
    return jsonResp({ error: "Ungültige oder geschützte Charakter-ID." }, 403);
  }
  const [loaded, reg] = await Promise.all([readSheet(store, charId), loadRegistryObj(store)]);
  if (loaded.missing) {
    return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
  }
  const sheet = loaded.sheet;
  const etag = loaded.etag;

  const { actorLow, isAdmin, isOwner, campId, isCampaignGm } = resolveAuthContext(reg, sheet, charId, body);
  if ((sheet._trashed === true || sheet._archived === true) && !isAdmin) {
    return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
  }

  const rawDeltas = (body?.deltas && typeof body.deltas === "object") ? body.deltas : {};
  const extraIn = rawDeltas.extra && typeof rawDeltas.extra === "object" ? rawDeltas.extra : {};
  const lpRegenMult = Math.max(0, toIntSafe(rawDeltas.lpRegenMult, 0));
  const mlpRegenMult = Math.max(0, toIntSafe(rawDeltas.mlpRegenMult, 0));
  const allDeltaVals = [
    ...ALLOWED_DELTA_KEYS.map((k) => toIntSafe(rawDeltas[k], 0)),
    toIntSafe(rawDeltas.cres, 0),
    lpRegenMult,
    mlpRegenMult,
    ...Object.values(extraIn).map((v) => toIntSafe(v, 0))
  ].filter((v) => v !== 0);
  const isPositiveOnly = allDeltaVals.length > 0 && allDeltaVals.every((v) => v > 0);

  let isSameCampMember = false;
  if (isPositiveOnly && actorLow) {
    if (campId === "default") {
      isSameCampMember = true;
    } else {
      const cObj = Array.isArray(reg.campaigns) ? reg.campaigns.find((c) => c && c.id === campId) : null;
      const allowed = Array.isArray(cObj?.allowedUsers) ? cObj.allowedUsers.map((u) => String(u || "").trim().toLowerCase()) : [];
      if (allowed.includes(actorLow)) {
        isSameCampMember = true;
      } else {
        const claims = reg.claims && typeof reg.claims === "object" ? reg.claims : {};
        const charCamps = reg.charCampaigns && typeof reg.charCampaigns === "object" ? reg.charCampaigns : {};
        for (const [cid, ownerName] of Object.entries(claims)) {
          if (String(ownerName || "").trim().toLowerCase() === actorLow && String(charCamps[cid] || "") === campId) {
            isSameCampMember = true;
            break;
          }
        }
      }
    }
  }

  if (!isAdmin && !isOwner && !isCampaignGm && !(isPositiveOnly && isSameCampMember)) {
    return jsonResp({ error: "Keine Berechtigung für direkte Ressourcenänderung (nur Besitzer, Kampagnen-SL, Admin oder positive Heilung in derselben Kampagne)." }, 403);
  }

  const clampMax = Boolean(body?.clampMax);
  const clampVal = (prev, d, maxVal) => {
    const rawNext = prev + d;
    if (clampMax && d > 0 && Number.isFinite(maxVal) && maxVal > 0) {
      return prev < maxVal ? Math.min(maxVal, rawNext) : prev;
    }
    return rawNext;
  };
  const resolveSheetRegen = (key) => {
    const ovrField = key === "mlp" ? "mlpRegenOvr" : "lpRegenOvr";
    const rawOvr = String(sheet.secondary?.[ovrField] ?? "").trim();
    if (rawOvr !== "" && Number.isFinite(Number(rawOvr))) return Math.max(0, toIntSafe(rawOvr, 5));
    const sumField = key === "mlp" ? "mlpRegen" : "lpRegen";
    if (sheet._summary && sheet._summary[sumField] !== undefined && Number.isFinite(Number(sheet._summary[sumField]))) {
      return Math.max(0, toIntSafe(sheet._summary[sumField], 5));
    }
    return 5;
  };
  const appliedDeltas = {};
  const before = {};
  const after = {};
  for (const k of ALLOWED_DELTA_KEYS) {
    if (rawDeltas[k] !== undefined && rawDeltas[k] !== null && rawDeltas[k] !== "") {
      const d = toIntSafe(rawDeltas[k], 0);
      if (d !== 0) appliedDeltas[k] = d;
    }
  }
  if (lpRegenMult > 0) {
    const regAmt = resolveSheetRegen("lp") * lpRegenMult;
    if (regAmt > 0) appliedDeltas.lpCurrent = (appliedDeltas.lpCurrent || 0) + regAmt;
  }
  if (mlpRegenMult > 0) {
    const regAmt = resolveSheetRegen("mlp") * mlpRegenMult;
    if (regAmt > 0) appliedDeltas.mlpCurrent = (appliedDeltas.mlpCurrent || 0) + regAmt;
  }
  if (rawDeltas.cres !== undefined && rawDeltas.cres !== null && rawDeltas.cres !== "") {
    const d = toIntSafe(rawDeltas.cres, 0);
    if (d) {
      if (!sheet.customRes || typeof sheet.customRes !== "object") sheet.customRes = { name: "Ressource", current: 0, max: 0 };
      const prev = toIntSafe(sheet.customRes.current, 0);
      const maxV = toIntSafe(sheet.customRes.max, 0);
      sheet.customRes.current = clampVal(prev, d, maxV);
      before.cres = prev;
      after.cres = sheet.customRes.current;
    }
  }
  const extraOut = {};
  if (Array.isArray(sheet.extraSecList)) {
    for (const [id, raw] of Object.entries(extraIn)) {
      const d = toIntSafe(raw, 0);
      if (!d) continue;
      const row = sheet.extraSecList.find((x) => x && (String(x.id) === id || String(x.name || "").trim().toLowerCase() === String(id).trim().toLowerCase()));
      if (!row) continue;
      const prev = toIntSafe(row.current, 0);
      const maxV = toIntSafe(row.max, 0);
      row.current = clampVal(prev, d, maxV);
      extraOut[row.id] = row.current;
    }
  }
  if (!Object.keys(appliedDeltas).length && !Object.keys(before).length && !Object.keys(extraOut).length) {
    if (lpRegenMult > 0 || mlpRegenMult > 0) {
      return jsonResp({ ok: true, id: charId, before, after, appliedDeltas, note: "Regeneration des Ziels ist 0." });
    }
    return jsonResp({ error: "Keine gültigen Ressourcen-Änderungen angegeben." }, 400);
  }

  if (!sheet.secondary || typeof sheet.secondary !== "object") {
    sheet.secondary = { lpCurrent: 8, mlpCurrent: 8, apCurrent: 3, mapCurrent: 3 };
  }
  const maxByKey = {
    lpCurrent: toIntSafe(sheet._summary?.lpMax, 0),
    mlpCurrent: toIntSafe(sheet._summary?.mlpMax, 0),
    apCurrent: toIntSafe(sheet._summary?.apMax ?? sheet.secondary?.apMax, 3),
    mapCurrent: toIntSafe(sheet._summary?.mapMax ?? sheet.secondary?.mapMax, 3)
  };
  const apOverflowToLp = Boolean(body?.apOverflowToLp);
  const overflow = { apExcess: 0, lpLoss: 0, mapExcess: 0, mlpLoss: 0 };
  for (const [k, d] of Object.entries(appliedDeltas)) {
    const defVal = (k === "apCurrent" || k === "mapCurrent") ? 3 : 8;
    const prev = toIntSafe(sheet.secondary[k], defVal);
    let next = clampVal(prev, d, maxByKey[k]);
    if (k === "apCurrent" || k === "mapCurrent") {
      if (apOverflowToLp && d < 0 && next < 0) {
        const excess = Math.abs(next);
        if (k === "apCurrent") {
          overflow.apExcess += excess;
          overflow.lpLoss += excess * 2;
        } else {
          overflow.mapExcess += excess;
          overflow.mlpLoss += excess * 2;
        }
      }
      next = Math.max(0, next);
    }
    before[k] = prev;
    after[k] = next;
    sheet.secondary[k] = next;
  }
  if (overflow.lpLoss > 0) {
    const prevLp = before.lpCurrent !== undefined ? before.lpCurrent : toIntSafe(sheet.secondary.lpCurrent, 8);
    const curLp = toIntSafe(sheet.secondary.lpCurrent, 8);
    const nextLp = curLp - overflow.lpLoss;
    before.lpCurrent = prevLp;
    after.lpCurrent = nextLp;
    sheet.secondary.lpCurrent = nextLp;
  }
  if (overflow.mlpLoss > 0) {
    const prevMlp = before.mlpCurrent !== undefined ? before.mlpCurrent : toIntSafe(sheet.secondary.mlpCurrent, 8);
    const curMlp = toIntSafe(sheet.secondary.mlpCurrent, 8);
    const nextMlp = curMlp - overflow.mlpLoss;
    before.mlpCurrent = prevMlp;
    after.mlpCurrent = nextMlp;
    sheet.secondary.mlpCurrent = nextMlp;
  }

  const ts = String(body?.ts || "").trim() || makeDeStamp();
  let logText = String(body?.logText || "").trim();
  const ovParts = [];
  if (overflow.lpLoss > 0) ovParts.push(`AP-Überlauf (${overflow.apExcess}×2) → −${overflow.lpLoss} LP`);
  if (overflow.mlpLoss > 0) ovParts.push(`mAP-Überlauf (${overflow.mapExcess}×2) → −${overflow.mlpLoss} mLP`);
  if (logText && ovParts.length && !/überlauf/i.test(logText)) {
    logText = `${logText} • ⚠️ ${ovParts.join(" | ")}`;
  }
  if (logText) {
    if (!Array.isArray(sheet.chronicleLog)) sheet.chronicleLog = [];
    sheet.chronicleLog.unshift({
      id: "chg_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      ts,
      text: logText
    });
    if (sheet.chronicleLog.length > 300) sheet.chronicleLog.length = 300;
  }

  const rawAppendWounds = Array.isArray(body?.appendWounds) ? body.appendWounds : [];
  if (rawAppendWounds.length && (isAdmin || isOwner || isCampaignGm)) {
    if (!Array.isArray(sheet.wounds)) sheet.wounds = [];
    const existingIds = new Set(sheet.wounds.map((w) => String(w?.id || "")));
    const toAdd = [];
    for (const rawW of rawAppendWounds.slice(0, 20)) {
      if (!rawW || typeof rawW !== "object") continue;
      const wid = String(rawW.id || "").trim() || ("wnd_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
      if (existingIds.has(wid)) continue;
      existingIds.add(wid);
      toAdd.push({
        id: wid,
        kind: rawW.kind === "trauma" ? "trauma" : "wound",
        severity: ["light", "medium", "heavy"].includes(String(rawW.severity || "")) ? String(rawW.severity) : "light",
        dmgType: String(rawW.dmgType || "").trim().slice(0, 60),
        location: String(rawW.location || "").trim().slice(0, 80),
        source: String(rawW.source || "").trim().slice(0, 110),
        dmgAmount: Math.max(0, toIntSafe(rawW.dmgAmount, 0)),
        note: String(rawW.note || "").slice(0, 600),
        auto: Boolean(rawW.auto),
        ts: String(rawW.ts || "").trim() || ts
      });
    }
    if (toAdd.length) {
      sheet.wounds = [...toAdd, ...sheet.wounds].slice(0, 100);
    }
  }

  if (!sheet._summary || typeof sheet._summary !== "object") sheet._summary = {};
  const liveRev = Math.max(Date.now(), toIntSafe(sheet._liveRev, 0) + 1);
  sheet._liveRev = liveRev;
  sheet._summary.liveRev = liveRev;
  sheet._summary.updatedAt = ts;
  delete sheet.cloudPin;
  delete sheet._pinProtected;
  delete sheet._pinVerified;

  if (await etagChanged(store, charId, etag)) {
    if (attempt < 2) return handleDeltaResource(store, body, attempt + 1);
    return CONFLICT();
  }
  await writeSheet(store, charId, sheet);
  return jsonResp({
    ok: true,
    id: charId,
    name: sheet.profile?.name || "Charakter",
    before,
    after,
    overflow,
    logText,
    secondary: {
      lpCurrent: toIntSafe(sheet.secondary.lpCurrent, 8),
      mlpCurrent: toIntSafe(sheet.secondary.mlpCurrent, 8),
      apCurrent: toIntSafe(sheet.secondary.apCurrent, 3),
      mapCurrent: toIntSafe(sheet.secondary.mapCurrent, 3),
      cres: sheet.customRes ? toIntSafe(sheet.customRes.current, 0) : undefined
    },
    extra: extraOut,
    extraBars: buildExtraBars(sheet),
    wounds: Array.isArray(sheet.wounds) ? sheet.wounds : [],
    liveRev,
    updatedAt: ts
  });
}

const VALID_STATUS_DURS = new Set(["default", "manual", "turnEnd", "turnStart", "phaseEnd", "phases", "phaseStart", "turns", "nextOwnTurn", "until_pause", "until_rest", "pauseStart", "pauseEnd", "restStart", "restEnd"]);

function calcStdStatusPoolMods(se) {
  // Gestärkt/Geschwächt & Entschlossen/Verunsichert modifizieren eintreffenden physischen bzw. mentalen Schaden (±1), nicht mehr LP/mLP-Pools.
  return { lp: 0, mlp: 0 };
}

function isSameCampMemberServer(reg, campId, actorLow) {
  if (!actorLow) return false;
  if (!campId || campId === "default") return true;
  const cObj = Array.isArray(reg?.campaigns) ? reg.campaigns.find((c) => c && c.id === campId) : null;
  const allowed = Array.isArray(cObj?.allowedUsers) ? cObj.allowedUsers.map((u) => String(u || "").trim().toLowerCase()) : [];
  if (allowed.includes(actorLow)) return true;
  const claims = reg?.claims && typeof reg.claims === "object" ? reg.claims : {};
  const charCamps = reg?.charCampaigns && typeof reg.charCampaigns === "object" ? reg.charCampaigns : {};
  for (const [cid, ownerName] of Object.entries(claims)) {
    if (String(ownerName || "").trim().toLowerCase() === actorLow && String(charCamps[cid] || "") === campId) {
      return true;
    }
  }
  return false;
}

async function handleApplyStatus(store, body, attempt = 0) {
  const charId = String(body?.charId || "").trim();
  if (!charId || charId.startsWith("_")) {
    return jsonResp({ error: "Ungültige oder geschützte Charakter-ID." }, 403);
  }
  const rawOps = Array.isArray(body?.ops) ? body.ops.filter((o) => o && typeof o === "object" && String(o.k || "").trim()) : [];
  const applyKeys = new Set();
  const removeKeys = new Set();
  rawOps.forEach((o) => {
    const k = String(o.k || "").trim();
    if (o.op === "remove") removeKeys.add(k);
    else applyKeys.add(k);
  });
  const ops = rawOps.filter((o) => {
    const k = String(o.k || "").trim();
    return !(applyKeys.has(k) && removeKeys.has(k));
  });
  if (!ops.length) {
    return jsonResp({ error: rawOps.length ? "Konflikt: Ein Statuseffekt kann nicht gleichzeitig hinzugefügt und entfernt werden." : "Keine Statuseffekt-Aktionen angegeben." }, 400);
  }
  const [loaded, reg] = await Promise.all([readSheet(store, charId), loadRegistryObj(store)]);
  if (loaded.missing) {
    return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
  }
  const sheet = loaded.sheet;
  const etag = loaded.etag;

  const { actorLow, isAdmin, isOwner, campId, isCampaignGm } = resolveAuthContext(reg, sheet, charId, body);
  if ((sheet._trashed === true || sheet._archived === true) && !isAdmin) {
    return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
  }
  const inSameCamp = isSameCampMemberServer(reg, campId, actorLow);
  // Also allow if target is an enemy assigned to a campaign where the actor is a member
  let enemyInActorCamp = false;
  if (!inSameCamp && actorLow) {
    const meta = reg?.enemyMeta?.[charId] || sheet?.enemyMeta || {};
    const cids = Array.isArray(meta?.campaignIds) ? meta.campaignIds : [];
    if (cids.some((c) => isSameCampMemberServer(reg, c, actorLow))) enemyInActorCamp = true;
  }
  if (!isAdmin && !isOwner && !isCampaignGm && !inSameCamp && !enemyInActorCamp) {
    return jsonResp({ error: "Keine Berechtigung für Statuseffekt-Änderung (nur Kampagnen-Mitglieder, Besitzer, SL oder Admin)." }, 403);
  }

  if (!sheet.statusEffects || typeof sheet.statusEffects !== "object") sheet.statusEffects = {};
  if (!Array.isArray(sheet.customStatusDefs)) sheet.customStatusDefs = [];
  if (!Array.isArray(sheet.activeFx)) sheet.activeFx = [];

  const beforePoolMods = calcStdStatusPoolMods(sheet.statusEffects);
  const srcKind = String(body?.srcKind || "power").slice(0, 32);
  const srcId = String(body?.srcId || ("st_" + Date.now().toString(36))).slice(0, 80);
  const srcName = String(body?.srcName || "Effekt").trim().slice(0, 80) || "Effekt";
  const casterCharId = String(body?.casterCharId || "").trim().slice(0, 80);
  const appliedLabels = [];
  const changedKeys = new Set();

  for (const rawOp of ops) {
    const k = String(rawOp.k || "").trim().slice(0, 64);
    if (!k) continue;
    changedKeys.add(k);
    const op = rawOp.op === "remove" ? "remove" : "apply";
    // Import custom status definition onto target sheet if missing
    if (rawOp.customDef && typeof rawOp.customDef === "object" && String(rawOp.customDef.k || "").trim() === k) {
      if (!sheet.customStatusDefs.some((d) => d && d.k === k)) {
        sheet.customStatusDefs.push(rawOp.customDef);
      }
    }
    const custDef = sheet.customStatusDefs.find((d) => d && d.k === k) || (rawOp.customDef && rawOp.customDef.k === k ? rawOp.customDef : null);
    const dispName = String(rawOp.name || custDef?.name || k).trim() || k;

    if (op === "remove") {
      const cur = sheet.statusEffects[k];
      if (cur && cur.active) {
        const rmMode = rawOp.removeMode === "stacks" ? "stacks" : "all";
        const rmN = Math.max(1, toIntSafe(rawOp.stacks, 1));
        if (rmMode === "stacks") {
          const prevSt = Math.max(1, toIntSafe(cur.stacks, 1));
          const nextSt = prevSt - rmN;
          if (nextSt <= 0) {
            cur.active = false;
            cur.stacks = 1;
            cur.failCount = 0;
            sheet.activeFx = sheet.activeFx.filter((fx) => !(Array.isArray(fx?.statusEffects) && fx.statusEffects.some((se) => se && se.k === k)));
            appliedLabels.push(`−${dispName} (entfernt)`);
          } else {
            cur.stacks = nextSt;
            appliedLabels.push(`−${rmN}× ${dispName} (→ ${nextSt})`);
          }
        } else {
          cur.active = false;
          cur.stacks = 1;
          cur.failCount = 0;
          sheet.activeFx = sheet.activeFx.filter((fx) => !(Array.isArray(fx?.statusEffects) && fx.statusEffects.some((se) => se && se.k === k)));
          appliedLabels.push(`−${dispName} (entfernt)`);
        }
      }
      continue;
    }

    // Apply status effect
    const stackable = custDef ? (custDef.stackable !== false) : !NON_STACKABLE_STD_STATUSES.has(k);
    const reqStacks = stackable ? Math.max(1, toIntSafe(rawOp.stacks, 1)) : 1;
    const cap = (custDef && custDef.maxStacksExpr && /^\d+$/.test(String(custDef.maxStacksExpr).trim()))
      ? Math.max(1, toIntSafe(custDef.maxStacksExpr, 999))
      : 0;
    const rawIni = rawOp.iniDir;
    const defIni = k === "abgelenkt" ? -1 : 1;
    const parsedIni = (rawIni === undefined || rawIni === null || String(rawIni).trim() === "") ? defIni : toIntSafe(rawIni, defIni);
    const iniDir = parsedIni < 0 ? -1 : parsedIni === 0 ? 0 : 1;
    if (!sheet.statusEffects[k] || typeof sheet.statusEffects[k] !== "object") {
      sheet.statusEffects[k] = { active: false, stacks: 1, iniDir, statOvr: "", advOvr: "", source: "deploy", failCount: 0, rulesPaused: false };
    }
    const stObj = sheet.statusEffects[k];
    const stackMode = rawOp.stackMode === "add" ? "add" : (rawOp.stackMode === "set" ? "set" : (custDef && stackable ? "add" : "max"));
    const prevStacks = Math.max(1, toIntSafe(stObj.stacks, 1));
    const combinedStacks = stObj.active
      ? (stackMode === "add" ? prevStacks + reqStacks : stackMode === "max" ? Math.max(prevStacks, reqStacks) : reqStacks)
      : reqStacks;
    const finalStacks = stackable ? (cap ? Math.min(cap, Math.max(1, combinedStacks)) : Math.max(1, combinedStacks)) : 1;
    stObj.active = true;
    stObj.stacks = finalStacks;
    stObj.source = "deploy";
    stObj.rulesPaused = false;
    if (k === "konzentriert" || k === "abgelenkt" || custDef?.hasIniChoice) {
      stObj.iniDir = iniDir;
    }

    // Determine duration while protecting internal status counters/triggers unless explicitly overridden
    const hasInternal = Boolean(custDef && Array.isArray(custDef.modules) && custDef.modules.some((m) => m && (m.type === "trigger" || m.type === "save_test")));
    const rawDur = VALID_STATUS_DURS.has(rawOp.durType) ? rawOp.durType : "default";
    const overrideInternal = Boolean(rawOp.overrideInternal);
    let effDur = rawDur;
    let effN = Math.max(1, toIntSafe(rawOp.durN, 1));
    let effOwner = rawOp.durOwner === "caster" ? "caster" : "target";

    if (effDur === "default" || (hasInternal && !overrideInternal)) {
      if (k === "schock") {
        effDur = "nextOwnTurn";
        effN = 1;
      } else if (custDef && custDef.defaultDurType && VALID_STATUS_DURS.has(custDef.defaultDurType) && custDef.defaultDurType !== "default") {
        effDur = custDef.defaultDurType;
        effN = Math.max(1, toIntSafe(custDef.defaultDurN, 1));
        effOwner = custDef.defaultDurOwner === "caster" ? "caster" : "target";
      } else {
        effDur = "manual";
      }
    }
    if (effDur === "turns") effDur = "turnEnd";

    if (effDur !== "manual") {
      const fxPowerId = `st:${srcKind}:${srcId}:${k}`;
      const leftVal = (effDur === "phases" || effDur === "turnEnd" || effDur === "turnStart") ? effN : 1;
      const fxEntry = {
        id: "fx_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        powerId: fxPowerId,
        kind: "status",
        name: `${dispName}${finalStacks > 1 ? ` ×${finalStacks}` : ""} (${srcName})`,
        mode: effDur,
        left: leftVal,
        durOwner: effOwner,
        casterCharId,
        dmg: 0,
        fromIni: true,
        createdAtMs: Date.now(),
        adv: null,
        statusEffects: [{ k, stacks: finalStacks, addedStacks: reqStacks, stackMode, iniDir }]
      };
      const exIdx = sheet.activeFx.findIndex((x) => x && x.powerId === fxPowerId && x.kind === "status");
      if (exIdx >= 0) sheet.activeFx[exIdx] = fxEntry;
      else sheet.activeFx.push(fxEntry);
    }
    appliedLabels.push(`${dispName}${finalStacks > 1 ? ` ×${finalStacks}` : ""}`);
  }

  const afterPoolMods = calcStdStatusPoolMods(sheet.statusEffects);
  const dLp = afterPoolMods.lp - beforePoolMods.lp;
  const dMlp = afterPoolMods.mlp - beforePoolMods.mlp;
  let secondaryOut = null;
  if (dLp !== 0 || dMlp !== 0) {
    if (!sheet.secondary || typeof sheet.secondary !== "object") {
      sheet.secondary = { lpCurrent: 8, mlpCurrent: 8, apCurrent: 3, mapCurrent: 3 };
    }
    if (!sheet._summary || typeof sheet._summary !== "object") sheet._summary = {};
    if (dLp !== 0) {
      sheet.secondary.lpCurrent = toIntSafe(sheet.secondary.lpCurrent, 8) + dLp;
      if (sheet._summary.lpMax !== undefined) {
        sheet._summary.lpMax = Math.max(0, toIntSafe(sheet._summary.lpMax, 8) + dLp);
      }
    }
    if (dMlp !== 0) {
      sheet.secondary.mlpCurrent = toIntSafe(sheet.secondary.mlpCurrent, 8) + dMlp;
      if (sheet._summary.mlpMax !== undefined) {
        sheet._summary.mlpMax = Math.max(0, toIntSafe(sheet._summary.mlpMax, 8) + dMlp);
      }
    }
    secondaryOut = {
      lpCurrent: toIntSafe(sheet.secondary.lpCurrent, 8),
      ...(sheet._summary.lpMax !== undefined ? { lpMax: toIntSafe(sheet._summary.lpMax, 8) } : {}),
      mlpCurrent: toIntSafe(sheet.secondary.mlpCurrent, 8),
      ...(sheet._summary.mlpMax !== undefined ? { mlpMax: toIntSafe(sheet._summary.mlpMax, 8) } : {})
    };
  }

  const ts = String(body?.ts || "").trim() || makeDeStamp();
  const logText = String(body?.logText || "").trim()
    || (appliedLabels.length ? `✨ Statuseffekte (${srcName}): ${appliedLabels.join(", ")}.` : "");
  if (logText) {
    if (!Array.isArray(sheet.chronicleLog)) sheet.chronicleLog = [];
    sheet.chronicleLog.unshift({
      id: "st_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      ts,
      text: logText
    });
    if (sheet.chronicleLog.length > 300) sheet.chronicleLog.length = 300;
  }

  const activeStatuses = buildActiveStatuses(sheet);
  if (!sheet._summary || typeof sheet._summary !== "object") sheet._summary = {};
  const liveRev = Math.max(Date.now(), toIntSafe(sheet._liveRev, 0) + 1);
  sheet._liveRev = liveRev;
  sheet._summary.liveRev = liveRev;
  sheet._summary.activeStatuses = activeStatuses;
  sheet._summary.updatedAt = ts;
  delete sheet.cloudPin;
  delete sheet._pinProtected;
  delete sheet._pinVerified;

  if (await etagChanged(store, charId, etag)) {
    if (attempt < 2) return handleApplyStatus(store, body, attempt + 1);
    return CONFLICT();
  }
  await writeSheet(store, charId, sheet);
  return jsonResp({
    ok: true,
    id: charId,
    name: sheet.profile?.name || "Charakter",
    statusEffects: sheet.statusEffects,
    customStatusDefs: sheet.customStatusDefs,
    activeFx: sheet.activeFx,
    activeStatuses,
    changedKeys: [...changedKeys],
    ...(secondaryOut ? { secondary: secondaryOut } : {}),
    appliedLabels,
    logText,
    liveRev,
    updatedAt: ts
  });
}

async function handleTrashSheet(store, body) {
  const charId = String(body?.charId || "").trim();
  if (!charId || charId.startsWith("_")) {
    return jsonResp({ error: "Ungültige oder geschützte Charakter-ID." }, 403);
  }
  const reg = await loadRegistryObj(store);
  const result = await commitBestEffort(store, charId, (sheet) => {
    const ctx = resolveAuthContext(reg, sheet, charId, body);
    if ((sheet?._trashed === true || sheet?._archived === true) && !ctx.isAdmin) {
      return { stop: true, response: jsonResp({ error: "Charakterbogen nicht gefunden." }, 404) };
    }
    const canDelete = ctx.isEnemy
      ? Boolean(ctx.isAdmin || ctx.isCampaignGm || (ctx.isOwner && ctx.isAnyGm))
      : Boolean(ctx.isAdmin || ctx.isOwner || ctx.isCampaignGm);
    if (!canDelete) {
      return { stop: true, response: jsonResp({ error: "Keine Berechtigung zum Löschen dieses Charakterbogens." }, 403) };
    }
    const isEnemy = sheet.sheetType === "enemy" || sheet._summary?.sheetType === "enemy" || Boolean(reg.enemyMeta?.[charId]);
    if (!sheet.owner && reg.claims?.[charId]) sheet.owner = String(reg.claims[charId]);
    if ((!sheet.campaignId || sheet.campaignId === "default") && reg.charCampaigns?.[charId]) {
      sheet.campaignId = String(reg.charCampaigns[charId]);
    }
    if (isEnemy && reg.enemyMeta?.[charId]) {
      sheet.sheetType = "enemy";
      sheet.enemyMeta = reg.enemyMeta[charId];
    }
    delete sheet._archived;
    delete sheet._archivedAt;
    delete sheet._archivedAtMs;
    delete sheet._archivedBy;
    delete sheet._archivedPrevLobby;
    sheet._trashed = true;
    sheet._trashedAt = makeDeStamp();
    sheet._trashedAtMs = Date.now();
    sheet._trashedBy = String(body?.actorUser || (ctx.isAdmin ? "Admin" : "")).trim();
  });
  if (result.missing) return jsonResp({ ok: true, id: charId, missing: true });
  if (result.response) return result.response;
  const sheet = result.sheet;
  return jsonResp({ ok: true, id: charId, trashed: true, item: buildSheetSummaryItem(charId, sheet) });
}

async function handleListTrash(store, body) {
  const reg = await loadRegistryObj(store);
  const { isAdmin } = resolveAuthContext(reg, null, "", body);
  if (!isAdmin) {
    return jsonResp({ error: "Nur der Admin kann den Papierkorb einsehen." }, 403);
  }
  const { blobs } = await store.list();
  const items = await Promise.all(
    (blobs || []).map(async (b) => {
      if (!b?.key || b.key.startsWith("_")) return null;
      try {
        const d = await store.get(b.key, { type: "json" });
        if (!d || d._trashed !== true) return null;
        return buildSheetSummaryItem(b.key, d);
      } catch (e) {
        return null;
      }
    })
  );
  const cleanTrash = items
    .filter(Boolean)
    .sort((a, b) => (toIntSafe(b.trashedAtMs, 0) - toIntSafe(a.trashedAtMs, 0)) || String(a.name).localeCompare(String(b.name), "de"));
  return jsonResp(cleanTrash);
}

async function handleRestoreSheet(store, body) {
  const charId = String(body?.charId || "").trim();
  if (!charId || charId.startsWith("_")) {
    return jsonResp({ error: "Ungültige oder geschützte Charakter-ID." }, 403);
  }
  const reg = await loadRegistryObj(store);
  const { isAdmin } = resolveAuthContext(reg, null, charId, body);
  if (!isAdmin) {
    return jsonResp({ error: "Nur der Admin kann Charakterbögen aus dem Papierkorb wiederherstellen." }, 403);
  }
  const result = await commitBestEffort(store, charId, (sheet) => {
    delete sheet._trashed;
    delete sheet._trashedAt;
    delete sheet._trashedAtMs;
    delete sheet._trashedBy;
  });
  if (result.missing) {
    return jsonResp({ error: "Charakterbogen im Papierkorb nicht gefunden." }, 404);
  }
  const sheet = result.sheet;
  return jsonResp({ ok: true, id: charId, restored: true, item: buildSheetSummaryItem(charId, sheet) });
}

async function handlePermanentDeleteSheet(store, body) {
  const charId = String(body?.charId || "").trim();
  if (!charId || charId.startsWith("_")) {
    return jsonResp({ error: "Ungültige oder geschützte Charakter-ID." }, 403);
  }
  const reg = await loadRegistryObj(store);
  const { isAdmin } = resolveAuthContext(reg, null, charId, body);
  if (!isAdmin) {
    return jsonResp({ error: "Nur der Admin kann Charakterbögen permanent löschen." }, 403);
  }
  await store.delete(charId);
  return jsonResp({ ok: true, id: charId, permanent: true });
}

async function handleEmptyTrash(store, body) {
  const reg = await loadRegistryObj(store);
  const { isAdmin } = resolveAuthContext(reg, null, "", body);
  if (!isAdmin) {
    return jsonResp({ error: "Nur der Admin kann den Papierkorb leeren." }, 403);
  }
  const { blobs } = await store.list();
  const deletedIds = [];
  for (const b of (blobs || [])) {
    if (!b?.key || b.key.startsWith("_")) continue;
    try {
      const d = await store.get(b.key, { type: "json" });
      if (d && d._trashed === true) {
        await store.delete(b.key);
        deletedIds.push(b.key);
      }
    } catch (e) { console.warn('Papierkorb-Eintrag lesen fehlgeschlagen:', b?.key, e); }
  }
  return jsonResp({ ok: true, deletedIds });
}

async function updateRegistryBlob(store, mutateFn) {
  const prevBlob = await store.get(REGISTRY_ID, { type: "json" }).catch(() => null);
  const prevReg = (prevBlob && typeof prevBlob === "object" && prevBlob.registry && typeof prevBlob.registry === "object")
    ? prevBlob.registry
    : {};
  const draftReg = deepCloneJsonSafe(prevReg, {});
  const changed = mutateFn(draftReg);
  if (changed === false) return prevReg;
  const nextReg = preserveLegacyHashesOnWrite(prevReg, draftReg, { protectSuperAdmin: false });
  const nextBlob = {
    ...(prevBlob && typeof prevBlob === "object" ? prevBlob : {}),
    charId: REGISTRY_ID,
    profile: { name: "__REGISTRY__" },
    registry: nextReg,
    _summary: { ...(prevBlob?._summary || {}), updatedAt: makeDeStamp() }
  };
  await store.setJSON(REGISTRY_ID, nextBlob);
  return nextReg;
}

async function handleArchiveSheet(store, body) {
  const charId = String(body?.charId || "").trim();
  if (!charId || charId.startsWith("_")) {
    return jsonResp({ error: "Ungültige oder geschützte Charakter-ID." }, 403);
  }
  const reg = await loadRegistryObj(store);
  const { isAdmin } = resolveAuthContext(reg, null, charId, body);
  if (!isAdmin) {
    return jsonResp({ error: "Nur der Admin kann Charakterbögen archivieren." }, 403);
  }
  const result = await commitBestEffort(store, charId, (sheet) => {
    const isEnemy = sheet.sheetType === "enemy" || sheet._summary?.sheetType === "enemy" || Boolean(reg.enemyMeta?.[charId]);
    if (!sheet.owner && reg.claims?.[charId]) sheet.owner = String(reg.claims[charId]);
    if ((!sheet.campaignId || sheet.campaignId === "default") && reg.charCampaigns?.[charId]) {
      sheet.campaignId = String(reg.charCampaigns[charId]);
    }
    if (isEnemy && reg.enemyMeta?.[charId]) {
      sheet.sheetType = "enemy";
      sheet.enemyMeta = deepCloneJsonSafe(reg.enemyMeta[charId], {});
    }
    if (sheet._archived !== true) {
      sheet._archivedPrevLobby = reg.charLobby?.[charId] !== false;
    }
    delete sheet._trashed;
    delete sheet._trashedAt;
    delete sheet._trashedAtMs;
    delete sheet._trashedBy;
    sheet._archived = true;
    sheet._archivedAt = makeDeStamp();
    sheet._archivedAtMs = Date.now();
    sheet._archivedBy = String(body?.actorUser || "Admin").trim();
    if (sheet._summary && typeof sheet._summary === "object") {
      sheet._summary.owner = sheet.owner || "";
      sheet._summary.campaignId = sheet.campaignId || "default";
    }
  });
  if (result.missing) {
    return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
  }
  await updateRegistryBlob(store, (draft) => {
    if (draft.claims && typeof draft.claims === "object") delete draft.claims[charId];
    if (draft.charCampaigns && typeof draft.charCampaigns === "object") delete draft.charCampaigns[charId];
    if (draft.charLobby && typeof draft.charLobby === "object") delete draft.charLobby[charId];
    if (draft.publicNotes && typeof draft.publicNotes === "object") delete draft.publicNotes[charId];
    if (draft.enemyMeta && typeof draft.enemyMeta === "object") delete draft.enemyMeta[charId];
    if (draft.users && typeof draft.users === "object") {
      for (const rec of Object.values(draft.users)) {
        if (rec && Array.isArray(rec.charOrder)) {
          rec.charOrder = rec.charOrder.filter((id) => id !== charId);
        }
      }
    }
  });
  return jsonResp({ ok: true, id: charId, archived: true, item: buildSheetSummaryItem(charId, result.sheet) });
}

async function handleListArchived(store, body) {
  const reg = await loadRegistryObj(store);
  const { isAdmin } = resolveAuthContext(reg, null, "", body);
  if (!isAdmin) {
    return jsonResp({ error: "Nur der Admin kann das Charakter-Archiv einsehen." }, 403);
  }
  const { blobs } = await store.list();
  const items = await Promise.all(
    (blobs || []).map(async (b) => {
      if (!b?.key || b.key.startsWith("_")) return null;
      try {
        const d = await store.get(b.key, { type: "json" });
        if (!d || d._trashed === true || d._archived !== true) return null;
        return buildSheetSummaryItem(b.key, d);
      } catch (e) {
        return null;
      }
    })
  );
  const cleanArchived = items
    .filter(Boolean)
    .sort((a, b) => (toIntSafe(b.archivedAtMs, 0) - toIntSafe(a.archivedAtMs, 0)) || String(a.name).localeCompare(String(b.name), "de"));
  return jsonResp(cleanArchived);
}

async function handleUnarchiveSheet(store, body) {
  const charId = String(body?.charId || "").trim();
  if (!charId || charId.startsWith("_")) {
    return jsonResp({ error: "Ungültige oder geschützte Charakter-ID." }, 403);
  }
  const reg = await loadRegistryObj(store);
  const { isAdmin } = resolveAuthContext(reg, null, charId, body);
  if (!isAdmin) {
    return jsonResp({ error: "Nur der Admin kann Charakterbögen aus dem Archiv wiederherstellen." }, 403);
  }
  const toHome = body?.toHome === true;
  let prevLobby = true;
  const result = await commitBestEffort(store, charId, (sheet) => {
    prevLobby = toHome ? false : (sheet._archivedPrevLobby !== false);
    delete sheet._archived;
    delete sheet._archivedAt;
    delete sheet._archivedAtMs;
    delete sheet._archivedBy;
    delete sheet._archivedPrevLobby;
  });
  if (result.missing) {
    return jsonResp({ error: "Charakterbogen im Archiv nicht gefunden." }, 404);
  }
  const sheet = result.sheet;
  const isEnemy = sheet.sheetType === "enemy" || sheet._summary?.sheetType === "enemy";
  await updateRegistryBlob(store, (draft) => {
    const camps = Array.isArray(draft.campaigns) ? draft.campaigns : [];
    const activeCampIds = new Set(["default", ...camps.filter((c) => c && c.id && c.id !== "default" && !c.archived).map((c) => String(c.id).trim())]);
    const rawCamp = String(sheet.campaignId || sheet._summary?.campaignId || "default").trim() || "default";
    const effCamp = activeCampIds.has(rawCamp) ? rawCamp : "default";
    if (Array.isArray(draft.deletedCharIds)) {
      draft.deletedCharIds = draft.deletedCharIds.filter((x) => x !== charId);
    }
    if (!draft.claims || typeof draft.claims !== "object") draft.claims = {};
    if (sheet.owner) draft.claims[charId] = String(sheet.owner).trim();
    if (!draft.charCampaigns || typeof draft.charCampaigns !== "object") draft.charCampaigns = {};
    draft.charCampaigns[charId] = effCamp;
    if (isEnemy) {
      if (!draft.enemyMeta || typeof draft.enemyMeta !== "object") draft.enemyMeta = {};
      if (sheet.enemyMeta && typeof sheet.enemyMeta === "object") {
        draft.enemyMeta[charId] = deepCloneJsonSafe(sheet.enemyMeta, {});
      }
    } else {
      if (!draft.charLobby || typeof draft.charLobby !== "object") draft.charLobby = {};
      draft.charLobby[charId] = Boolean(prevLobby);
    }
  });
  return jsonResp({ ok: true, id: charId, archived: false, lobbyVisible: Boolean(prevLobby), item: buildSheetSummaryItem(charId, sheet) });
}

const SHEET_PRESENCE_TTL_MS = 45000;
function sheetPresKey(charId) { return `_sheetpres_${charId}`; }
function pruneSheetPresence(doc, now) {
  const src = doc && typeof doc.users === "object" && doc.users ? doc.users : {};
  const users = {};
  const list = [];
  for (const [k, rec] of Object.entries(src)) {
    const key = String(k || "").trim().toLowerCase();
    if (!key || !rec || typeof rec !== "object") continue;
    const rawTabs = rec.tabs && typeof rec.tabs === "object" ? rec.tabs : {};
    const tabs = {};
    let latest = 0;
    for (const [tid, ts] of Object.entries(rawTabs)) {
      const t = toIntSafe(ts, 0);
      if (t > 0 && now - t <= SHEET_PRESENCE_TTL_MS) {
        tabs[tid] = t;
        if (t > latest) latest = t;
      }
    }
    if (!latest) continue;
    const name = String(rec.name || key).replace(/[\u0000-\u001f]/g, "").trim().slice(0, 48) || key;
    users[key] = { name, tabs, at: latest };
    list.push({ key, user: name, at: latest });
  }
  list.sort((a, b) => String(a.user).localeCompare(String(b.user), "de"));
  return { users, list };
}
async function handleSheetPresence(store, body) {
  const charId = String(body?.charId || "").trim();
  if (!charId || charId.startsWith("_") || !/^[A-Za-z0-9_-]{1,80}$/.test(charId)) {
    return jsonResp({ error: "Ungültige Charakter-ID." }, 400);
  }
  const [reg, sheet] = await Promise.all([
    loadRegistryObj(store),
    store.get(charId, { type: "json" }).catch(() => null)
  ]);
  if ((sheet?._trashed === true || sheet?._archived === true) && !body?.isAdmin) {
    return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
  }
  if (sheet) {
    const ctx = resolveAuthContext(reg, sheet, charId, body);
    if (ctx.isEnemy && !canViewerReadEnemy(reg, sheet, charId, ctx)) {
      return jsonResp({ error: "Dieser NSC-Bogen ist nur für Spielleitung und Admin einsehbar." }, 403);
    }
  }
  const now = Date.now();
  const actorName = String(body?.actorUser || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 48);
  const actorKey = actorName.toLowerCase();
  const tabId = String(body?.tabId || "").replace(/[^\w-]/g, "").slice(0, 64) || "tab";
  const op = String(body?.op || "ping");
  let cur = null;
  try { cur = await store.get(sheetPresKey(charId), { type: "json" }); } catch (e) {}
  const { users } = pruneSheetPresence(cur, now);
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
  const final = pruneSheetPresence({ users }, now);
  if (dirty) {
    try { await store.setJSON(sheetPresKey(charId), { users: final.users, updatedAtMs: now }); } catch (e) {}
  }
  return jsonResp({ ok: true, charId, presence: final.list });
}

function keepServerLiveFields(server, body) {
  if (!server || !body) return;
  if (server.secondary && body.secondary && typeof body.secondary === "object") {
    for (const k of ["lpCurrent", "mlpCurrent", "apCurrent", "mapCurrent"]) {
      if (server.secondary[k] !== undefined) body.secondary[k] = server.secondary[k];
    }
  }
  if (server.customRes && body.customRes && server.customRes.current !== undefined) {
    body.customRes.current = server.customRes.current;
  }
  if (Array.isArray(server.extraSecList) && Array.isArray(body.extraSecList)) {
    const byId = new Map(server.extraSecList.filter((x) => x && x.id).map((x) => [String(x.id), x]));
    body.extraSecList.forEach((row) => {
      const prev = row && byId.get(String(row.id));
      if (prev && prev.current !== undefined) row.current = prev.current;
    });
  }
  if (Array.isArray(server.wounds)) body.wounds = server.wounds;
  if (server.statusEffects && typeof server.statusEffects === "object") body.statusEffects = server.statusEffects;
  if (Array.isArray(server.activeFx)) body.activeFx = server.activeFx;
  if (Array.isArray(server._summary?.activeStatuses)) {
    if (!body._summary || typeof body._summary !== "object") body._summary = {};
    body._summary.activeStatuses = server._summary.activeStatuses;
  }
  body._liveRev = server._liveRev;
  if (body._summary && typeof body._summary === "object") body._summary.liveRev = server._liveRev;
}
async function saveSheetSnapshot(store, charId, body, attempt = 0, preloaded = null) {
  const loaded = (attempt === 0 && preloaded) ? preloaded : await readSheet(store, charId);
  if (!loaded.missing && loaded.sheet) {
    const serverRev = toIntSafe(loaded.sheet._liveRev, 0);
    const clientRev = toIntSafe(body._liveRev, 0);
    if (serverRev > clientRev) keepServerLiveFields(loaded.sheet, body);
    if (loaded.etag && (await etagChanged(store, charId, loaded.etag)) && attempt < 2) {
      return saveSheetSnapshot(store, charId, body, attempt + 1);
    }
  }
  await writeSheet(store, charId, body);
  return jsonResp({ ok: true, id: charId });
}

async function listLobbySheetsCached(store) {
  const [listRes, rawIdx] = await Promise.all([
    store.list(),
    store.get(LOBBY_INDEX_ID, { type: "json" }).catch(() => null)
  ]);
  const blobs = Array.isArray(listRes?.blobs) ? listRes.blobs : [];
  const prevItems = (rawIdx && typeof rawIdx === "object" && rawIdx.v === 1 && rawIdx.items && typeof rawIdx.items === "object")
    ? rawIdx.items
    : {};
  const nextItems = {};
  const toFetch = [];
  let hasAnyEtag = false;
  let dirty = false;
  const activeKeys = new Set();

  for (const b of blobs) {
    if (!b?.key || b.key.startsWith("_")) continue;
    activeKeys.add(b.key);
    const etag = typeof b.etag === "string" ? b.etag : "";
    if (etag) hasAnyEtag = true;
    const cached = prevItems[b.key];
    if (etag && cached && typeof cached === "object" && cached.etag === etag) {
      nextItems[b.key] = cached;
    } else {
      toFetch.push({ key: b.key, etag });
    }
  }

  for (const prevKey of Object.keys(prevItems)) {
    if (!activeKeys.has(prevKey)) dirty = true;
  }

  const BATCH = 16;
  const liveItems = [];
  for (let i = 0; i < toFetch.length; i += BATCH) {
    const chunk = toFetch.slice(i, i + BATCH);
    const fetched = await Promise.all(
      chunk.map(async ({ key, etag }) => {
        try {
          const d = await store.get(key, { type: "json" });
          if (!d || typeof d !== "object") return { key, etag, missing: true };
          if (d._trashed === true) return { key, etag, trashed: true };
          if (d._archived === true) return { key, etag, trashed: false, archived: true };
          return { key, etag, summary: buildSheetSummaryItem(key, d) };
        } catch (e) {
          return { key, etag, error: true };
        }
      })
    );
    for (const res of fetched) {
      if (res.error) continue;
      if (res.missing) {
        if (prevItems[res.key]) dirty = true;
        continue;
      }
      if (res.etag) {
        nextItems[res.key] = res.trashed
          ? { etag: res.etag, trashed: true }
          : (res.archived
            ? { etag: res.etag, trashed: false, archived: true }
            : { etag: res.etag, trashed: false, archived: false, summary: res.summary });
        dirty = true;
      } else if (!res.trashed && !res.archived && res.summary) {
        liveItems.push(res.summary);
      }
    }
  }

  if (dirty && hasAnyEtag) {
    const idxDoc = { v: 1, items: nextItems, updatedAtMs: Date.now() };
    try {
      if (JSON.stringify(idxDoc).length <= 4_000_000) {
        await store.setJSON(LOBBY_INDEX_ID, idxDoc);
      }
    } catch (e) {}
  }

  for (const entry of Object.values(nextItems)) {
    if (entry && entry.trashed !== true && entry.archived !== true && entry.summary) {
      liveItems.push(entry.summary);
    }
  }
  liveItems.sort((a, b) => String(a.name).localeCompare(String(b.name), "de"));
  return liveItems;
}

function stripTransientFields(doc) {
  if (!doc || typeof doc !== "object") return doc;
  const out = { ...doc };
  delete out.cloudPin;
  delete out._pinProtected;
  delete out._pinVerified;
  delete out._reqAuth;
  delete out._AdminOverride;
  delete out.adminHash;
  return out;
}

async function handleExportBackup(store, reqAuth) {
  if (!reqAuth?.isAdmin) {
    return jsonResp({ error: "Nur Admins können ein vollständiges Cloud-Backup erstellen." }, 403);
  }
  const listRes = await store.list();
  const blobs = Array.isArray(listRes?.blobs) ? listRes.blobs : [];
  const skippedKeys = [];
  const keysToLoad = [];
  for (const b of blobs) {
    const key = String(b?.key || "").trim();
    if (!key) continue;
    if (key === LOBBY_INDEX_ID || key.startsWith("_sheetpres_")) {
      skippedKeys.push(key);
      continue;
    }
    if (key.startsWith("_") && !ALLOWED_SYSTEM_STORE_IDS.has(key)) {
      skippedKeys.push(key);
      continue;
    }
    keysToLoad.push(key);
  }

  let registry = {};
  const sheets = {};
  const archivedSheets = {};
  const trashedSheets = {};
  const systemStores = {};

  const BATCH = 16;
  for (let i = 0; i < keysToLoad.length; i += BATCH) {
    const chunk = keysToLoad.slice(i, i + BATCH);
    const loaded = await Promise.all(
      chunk.map(async (key) => {
        try {
          const doc = await store.get(key, { type: "json" });
          return { key, doc };
        } catch (err) {
          console.warn("[sheets] Backup-Eintrag konnte nicht gelesen werden:", key, err);
          return { key, doc: null, failed: true };
        }
      })
    );
    for (const item of loaded) {
      if (item.failed) {
        skippedKeys.push(item.key);
        continue;
      }
      if (!item.doc || typeof item.doc !== "object") continue;
      const cleanDoc = stripTransientFields(item.doc);
      if (item.key === REGISTRY_ID) {
        registry = stripRegistrySecrets(cleanDoc.registry || {});
      } else if (ALLOWED_SYSTEM_STORE_IDS.has(item.key)) {
        systemStores[item.key] = cleanDoc;
      } else if (cleanDoc._trashed === true) {
        trashedSheets[item.key] = cleanDoc;
      } else if (cleanDoc._archived === true) {
        archivedSheets[item.key] = cleanDoc;
      } else {
        sheets[item.key] = cleanDoc;
      }
    }
  }

  const counts = {
    sheets: Object.keys(sheets).length,
    archivedSheets: Object.keys(archivedSheets).length,
    trashedSheets: Object.keys(trashedSheets).length,
    users: Object.values(registry?.users || {}).filter((u) => u && typeof u === "object" && !u._deleted).length,
    campaigns: Array.isArray(registry?.campaigns) ? registry.campaigns.length : 0
  };

  return jsonResp({
    ok: true,
    backup: {
      schema: "scherbensturm-cloud-backup-v1",
      exportedAt: new Date().toISOString(),
      exportedAtDe: makeDeStamp(),
      exportedBy: String(reqAuth.actorUser || "").trim(),
      counts,
      registry,
      sheets,
      archivedSheets,
      trashedSheets,
      systemStores,
      skippedKeys
    }
  });
}

const VALID_CAMP_ID_RE = /^[A-Za-z0-9_-]{2,80}$/;

function isRecoverableCampId(raw) {
  const cid = String(raw || "").trim();
  return Boolean(cid && cid !== "default" && cid !== "__templates__" && VALID_CAMP_ID_RE.test(cid));
}

async function scanOrphanedCampaignsData(store, mapsStore, reg) {
  const existingCamps = Array.isArray(reg?.campaigns) ? reg.campaigns.filter((c) => c && typeof c === "object" && String(c.id || "").trim()) : [];
  const existingCampIds = new Set(existingCamps.map((c) => String(c.id).trim()));
  const foundMap = new Map();
  const ensureOrphan = (cid) => {
    if (!isRecoverableCampId(cid) || existingCampIds.has(cid)) return null;
    if (!foundMap.has(cid)) {
      foundMap.set(cid, {
        id: cid,
        maps: [],
        characters: [],
        trashedCharacters: [],
        enemies: [],
        owners: new Set(),
        sharedNoteCount: 0,
        sharedNoteTitles: [],
        hasDiceHistory: false,
        enemyFolderCount: 0
      });
    }
    return foundMap.get(cid);
  };

  // 1. Karten-Store (scherbensturm-maps) nach _mapidx_<campId> durchsuchen
  if (mapsStore && typeof mapsStore.list === "function") {
    try {
      const mapListRes = await mapsStore.list({ prefix: "_mapidx_" });
      const mapBlobs = Array.isArray(mapListRes?.blobs) ? mapListRes.blobs : [];
      const idxKeys = mapBlobs
        .map((b) => String(b?.key || "").trim())
        .filter((k) => k.startsWith("_mapidx_"));
      const BATCH_M = 12;
      for (let i = 0; i < idxKeys.length; i += BATCH_M) {
        const chunk = idxKeys.slice(i, i + BATCH_M);
        const loaded = await Promise.all(
          chunk.map(async (k) => {
            const cid = k.slice("_mapidx_".length).trim();
            if (!isRecoverableCampId(cid) || existingCampIds.has(cid)) return null;
            try {
              const doc = await mapsStore.get(k, { type: "json" });
              return { cid, doc };
            } catch (e) {
              return { cid, doc: null };
            }
          })
        );
        for (const item of loaded) {
          if (!item) continue;
          const entry = ensureOrphan(item.cid);
          if (!entry) continue;
          const rawMaps = Array.isArray(item.doc?.maps) ? item.doc.maps : [];
          for (const m of rawMaps) {
            if (!m || typeof m !== "object") continue;
            entry.maps.push({
              id: String(m.id || "").trim(),
              name: String(m.name || "Unbenannte Karte").trim().slice(0, 64)
            });
          }
        }
      }
    } catch (err) {
      console.warn("[sheets] Karten-Store-Scan für Datenrettung fehlgeschlagen:", err);
    }
  }

  // 2. Alle Charakter- & NSC-Bögen in scherbensturm-chars nach originaler campaignId / enemyMeta durchsuchen
  const { blobs } = await store.list();
  const sheetKeys = (Array.isArray(blobs) ? blobs : [])
    .map((b) => String(b?.key || "").trim())
    .filter((k) => k && !k.startsWith("_"));

  const sheetLinks = [];
  const BATCH_S = 16;
  for (let i = 0; i < sheetKeys.length; i += BATCH_S) {
    const chunk = sheetKeys.slice(i, i + BATCH_S);
    const loaded = await Promise.all(
      chunk.map(async (key) => {
        try {
          const doc = await store.get(key, { type: "json" });
          return { key, doc };
        } catch (e) {
          return { key, doc: null };
        }
      })
    );
    for (const { key, doc } of loaded) {
      if (!doc || typeof doc !== "object") continue;
      const isTrashed = doc._trashed === true;
      const isArchived = !isTrashed && doc._archived === true;
      const isEnemy = Boolean(doc.sheetType === "enemy" || doc._summary?.sheetType === "enemy");
      const name = String(doc.profile?.name || "Unbenannt").trim().slice(0, 64);
      const owner = String(doc.owner || doc._summary?.owner || reg?.claims?.[key] || "").trim();
      const rawCamp = String(doc.campaignId || doc._summary?.campaignId || "default").trim() || "default";
      const enemyMetaRaw = (doc.enemyMeta && typeof doc.enemyMeta === "object")
        ? doc.enemyMeta
        : (doc._summary?.enemyMeta && typeof doc._summary.enemyMeta === "object" ? doc._summary.enemyMeta : null);
      const enemyCampIds = [...new Set([
        ...(Array.isArray(doc.enemyMeta?.campaignIds) ? doc.enemyMeta.campaignIds : []),
        ...(Array.isArray(doc._summary?.enemyMeta?.campaignIds) ? doc._summary.enemyMeta.campaignIds : [])
      ].map((c) => String(c || "").trim()).filter(isRecoverableCampId))];

      if (!isTrashed && !isArchived) {
        sheetLinks.push({ id: key, name, owner, isEnemy, campId: rawCamp, enemyCampIds, enemyMetaRaw });
      }

      if (isRecoverableCampId(rawCamp) && !existingCampIds.has(rawCamp)) {
        const entry = ensureOrphan(rawCamp);
        if (entry) {
          if (isTrashed || isArchived) {
            entry.trashedCharacters.push({ id: key, name, owner });
          } else if (isEnemy) {
            if (!entry.enemies.some((x) => x.id === key)) entry.enemies.push({ id: key, name, owner });
          } else {
            if (!entry.characters.some((x) => x.id === key)) entry.characters.push({ id: key, name, owner });
            if (owner) entry.owners.add(owner);
          }
        }
      }

      for (const ec of enemyCampIds) {
        if (!existingCampIds.has(ec)) {
          const entry = ensureOrphan(ec);
          if (entry && !isTrashed && !isArchived && !entry.enemies.some((x) => x.id === key)) {
            entry.enemies.push({ id: key, name, owner });
          }
        }
      }
    }
  }

  // 3. Gemeinsame Kampagnen-Notizen, Würfel-Verlauf & NSC-Ordner in der Registry prüfen
  if (reg?.campaignSharedNotes && typeof reg.campaignSharedNotes === "object") {
    for (const [cid, pages] of Object.entries(reg.campaignSharedNotes)) {
      const entry = ensureOrphan(cid);
      if (!entry) continue;
      const arr = Array.isArray(pages) ? pages : [];
      entry.sharedNoteCount = arr.length;
      entry.sharedNoteTitles = arr.map((p) => String(p?.title || "Notiz").trim().slice(0, 48)).filter(Boolean).slice(0, 6);
    }
  }
  if (reg?.diceClearedByCamp && typeof reg.diceClearedByCamp === "object") {
    for (const cid of Object.keys(reg.diceClearedByCamp)) {
      const entry = ensureOrphan(cid);
      if (entry) entry.hasDiceHistory = true;
    }
  }
  if (Array.isArray(reg?.diceFeed)) {
    for (const d of reg.diceFeed) {
      const entry = ensureOrphan(d?.campaignId);
      if (entry) entry.hasDiceHistory = true;
    }
  }
  if (Array.isArray(reg?.enemyFolders)) {
    for (const f of reg.enemyFolders) {
      const entry = ensureOrphan(f?.campId);
      if (entry) entry.enemyFolderCount += 1;
    }
  }

  const allPotentialCampIds = new Set([...existingCampIds, ...foundMap.keys()]);
  let mismatchedCharCount = 0;
  let mismatchedEnemyCount = 0;
  const regCharCamps = reg?.charCampaigns && typeof reg.charCampaigns === "object" ? reg.charCampaigns : {};
  const regEnemyMeta = reg?.enemyMeta && typeof reg.enemyMeta === "object" ? reg.enemyMeta : {};
  for (const sl of sheetLinks) {
    if (!sl.isEnemy && isRecoverableCampId(sl.campId) && allPotentialCampIds.has(sl.campId)) {
      const curRegCamp = String(regCharCamps[sl.id] || "default").trim() || "default";
      if (curRegCamp !== sl.campId) mismatchedCharCount += 1;
    }
    if (sl.isEnemy && sl.enemyCampIds.length) {
      const curIds = new Set(Array.isArray(regEnemyMeta[sl.id]?.campaignIds) ? regEnemyMeta[sl.id].campaignIds.map((x) => String(x || "").trim()) : []);
      if (sl.enemyCampIds.some((ec) => allPotentialCampIds.has(ec) && !curIds.has(ec))) {
        mismatchedEnemyCount += 1;
      }
    }
  }

  const orphans = [...foundMap.values()]
    .map((o) => {
      const owners = [...o.owners].sort((a, b) => a.localeCompare(b, "de"));
      let suggestedName = "";
      if (o.characters.length) {
        const sample = o.characters.slice(0, 3).map((c) => c.name).join(", ");
        suggestedName = `Kampagne (${sample}${o.characters.length > 3 ? " …" : ""})`;
      } else if (o.maps.length) {
        suggestedName = `Kampagne (${o.maps[0].name})`;
      } else if (o.enemies.length) {
        suggestedName = `Kampagne (${o.enemies[0].name})`;
      } else {
        suggestedName = `Wiederhergestellt (${o.id.slice(0, 14)})`;
      }
      return {
        id: o.id,
        suggestedName: suggestedName.slice(0, 64),
        maps: o.maps,
        mapCount: o.maps.length,
        characters: o.characters,
        trashedCharacters: o.trashedCharacters,
        enemies: o.enemies,
        owners,
        sharedNoteCount: o.sharedNoteCount,
        sharedNoteTitles: o.sharedNoteTitles,
        hasDiceHistory: o.hasDiceHistory,
        enemyFolderCount: o.enemyFolderCount
      };
    })
    .sort((a, b) => (b.characters.length + b.mapCount) - (a.characters.length + a.mapCount) || a.id.localeCompare(b.id));

  const emptyGmUsers = !(Array.isArray(reg?.gmUsers) && reg.gmUsers.length > 0);
  return { orphans, sheetLinks, mismatchedCharCount, mismatchedEnemyCount, emptyGmUsers };
}

async function handleScanOrphanedCampaigns(store, mapsStore, reqAuth) {
  if (!reqAuth?.isAdmin) {
    return jsonResp({ error: "Nur Admins können fehlende Kampagnen scannen." }, 403);
  }
  const reg = await loadRegistryObj(store);
  const scan = await scanOrphanedCampaignsData(store, mapsStore, reg);
  return jsonResp({
    ok: true,
    orphans: scan.orphans,
    mismatchedCharCount: scan.mismatchedCharCount,
    mismatchedEnemyCount: scan.mismatchedEnemyCount,
    emptyGmUsers: scan.emptyGmUsers
  });
}

async function handleRecoverOrphanedCampaigns(store, mapsStore, body, reqAuth) {
  if (!reqAuth?.isAdmin) {
    return jsonResp({ error: "Nur Admins können Kampagnen wiederherstellen." }, 403);
  }
  const prevBlob = await store.get(REGISTRY_ID, { type: "json" }).catch(() => null);
  const prevReg = (prevBlob && typeof prevBlob === "object" && prevBlob.registry && typeof prevBlob.registry === "object")
    ? prevBlob.registry
    : {};
  const scan = await scanOrphanedCampaignsData(store, mapsStore, prevReg);

  const customNames = (body?.names && typeof body.names === "object") ? body.names : {};
  const archivedSet = new Set(Array.isArray(body?.archivedIds) ? body.archivedIds.map((x) => String(x || "").trim()) : []);
  const restoreGmUser = body?.restoreGmUser !== false;

  const userKeyByLow = new Map();
  for (const [uk, uv] of Object.entries(prevReg.users || {})) {
    if (uk && uv && typeof uv === "object" && !uv._deleted) {
      userKeyByLow.set(String(uk).trim().toLowerCase(), String(uk).trim());
    }
  }
  const canonicalUser = (raw) => {
    const clean = String(raw || "").trim();
    if (!clean) return "";
    return userKeyByLow.get(clean.toLowerCase()) || clean;
  };

  const actorCanonical = canonicalUser(reqAuth.actorUser || "");
  const nextGmUsers = Array.isArray(prevReg.gmUsers)
    ? [...new Set(prevReg.gmUsers.map(canonicalUser).filter(Boolean))]
    : [];
  let restoredGmUser = false;
  if (restoreGmUser && actorCanonical && !nextGmUsers.some((u) => u.toLowerCase() === actorCanonical.toLowerCase())) {
    if (nextGmUsers.length === 0) {
      nextGmUsers.push(actorCanonical);
      restoredGmUser = true;
    }
  }

  const existingCamps = Array.isArray(prevReg.campaigns)
    ? prevReg.campaigns.filter((c) => c && typeof c === "object" && String(c.id || "").trim())
    : [];
  const nextCamps = existingCamps.map((c) => ({ ...c }));
  if (!nextCamps.some((c) => String(c.id).trim() === "default")) {
    nextCamps.unshift({
      id: "default",
      name: "Ohne Kampagne / Allgemein",
      allowedUsers: [],
      gmUsers: [],
      img: "",
      color: "",
      bgColor: "",
      archived: false,
      archivedAt: "",
      archivedAtMs: 0
    });
  }

  const restoredCampaigns = [];
  for (const o of scan.orphans) {
    const rawCustomName = String(customNames[o.id] || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 64);
    const campName = rawCustomName || o.suggestedName || `Kampagne (${o.id.slice(0, 12)})`;
    const allowedUsers = [...new Set(o.owners.map(canonicalUser).filter(Boolean))];
    const campGms = (restoreGmUser && actorCanonical) ? [actorCanonical] : [];
    const isArch = archivedSet.has(o.id);
    const campObj = {
      id: o.id,
      name: campName,
      allowedUsers,
      gmUsers: campGms,
      img: "",
      color: "",
      bgColor: "",
      archived: isArch,
      archivedAt: isArch ? makeDeStamp() : "",
      archivedAtMs: isArch ? Date.now() : 0
    };
    nextCamps.push(campObj);
    restoredCampaigns.push({ id: o.id, name: campName, mapCount: o.mapCount, charCount: o.characters.length, enemyCount: o.enemies.length });
  }

  const activeCampIds = new Set(nextCamps.filter((c) => c && (c.id === "default" || !c.archived)).map((c) => String(c.id).trim()));
  const validCampIds = new Set(nextCamps.map((c) => String(c.id).trim()));

  const nextCharCampaigns = (prevReg.charCampaigns && typeof prevReg.charCampaigns === "object")
    ? { ...prevReg.charCampaigns }
    : {};
  const nextEnemyMeta = (prevReg.enemyMeta && typeof prevReg.enemyMeta === "object")
    ? { ...prevReg.enemyMeta }
    : {};
  const nextPublicNotes = (prevReg.publicNotes && typeof prevReg.publicNotes === "object")
    ? { ...prevReg.publicNotes }
    : {};

  let restoredCharLinks = 0;
  let restoredEnemyLinks = 0;
  const nowMs = Date.now();
  for (const sl of scan.sheetLinks) {
    if (!sl.isEnemy && isRecoverableCampId(sl.campId) && activeCampIds.has(sl.campId)) {
      const curCamp = String(nextCharCampaigns[sl.id] || "default").trim() || "default";
      if (curCamp !== sl.campId) {
        nextCharCampaigns[sl.id] = sl.campId;
        if (nextPublicNotes[sl.id] && typeof nextPublicNotes[sl.id] === "object") {
          nextPublicNotes[sl.id] = { ...nextPublicNotes[sl.id], campaignId: sl.campId };
        }
        restoredCharLinks += 1;
      }
    }
    if (sl.isEnemy) {
      const validECamps = sl.enemyCampIds.filter((ec) => validCampIds.has(ec));
      if (validECamps.length) {
        const curEm = (nextEnemyMeta[sl.id] && typeof nextEnemyMeta[sl.id] === "object") ? nextEnemyMeta[sl.id] : {};
        const curIds = Array.isArray(curEm.campaignIds) ? curEm.campaignIds.map((x) => String(x || "").trim()).filter((x) => validCampIds.has(x)) : [];
        const mergedIds = [...new Set([...curIds, ...validECamps])];
        if (mergedIds.length > curIds.length || !nextEnemyMeta[sl.id]) {
          const srcMeta = sl.enemyMetaRaw && typeof sl.enemyMetaRaw === "object" ? sl.enemyMetaRaw : {};
          nextEnemyMeta[sl.id] = {
            isEnemy: true,
            campaignIds: mergedIds,
            diceVisibleByCamp: (curEm.diceVisibleByCamp && typeof curEm.diceVisibleByCamp === "object" && Object.keys(curEm.diceVisibleByCamp).length)
              ? curEm.diceVisibleByCamp
              : (srcMeta.diceVisibleByCamp && typeof srcMeta.diceVisibleByCamp === "object" ? srcMeta.diceVisibleByCamp : {}),
            folderByCamp: (curEm.folderByCamp && typeof curEm.folderByCamp === "object" && Object.keys(curEm.folderByCamp).length)
              ? curEm.folderByCamp
              : (srcMeta.folderByCamp && typeof srcMeta.folderByCamp === "object" ? srcMeta.folderByCamp : {}),
            archived: Boolean(curEm.archived ?? srcMeta.archived ?? false),
            category: String(curEm.category ?? srcMeta.category ?? "").trim().slice(0, 60),
            ...(curEm.stance || srcMeta.stance ? { stance: String(curEm.stance || srcMeta.stance) } : {}),
            updatedAtMs: Math.max(nowMs, toIntSafe(curEm.updatedAtMs, 0) + 1)
          };
          if (isRecoverableCampId(sl.campId) && activeCampIds.has(sl.campId)) {
            nextCharCampaigns[sl.id] = sl.campId;
          }
          restoredEnemyLinks += 1;
        }
      }
    }
  }

  const updatedReg = preserveLegacyHashesOnWrite(
    prevReg,
    {
      ...prevReg,
      campaigns: nextCamps,
      gmUsers: nextGmUsers,
      charCampaigns: nextCharCampaigns,
      enemyMeta: nextEnemyMeta,
      publicNotes: nextPublicNotes
    },
    { protectSuperAdmin: !reqAuth.isSuperAdmin }
  );

  const nextBlob = {
    ...(prevBlob && typeof prevBlob === "object" ? prevBlob : {}),
    charId: REGISTRY_ID,
    profile: { name: "__REGISTRY__" },
    registry: updatedReg,
    _summary: { ...(prevBlob?._summary || {}), updatedAt: makeDeStamp() }
  };
  await recordRegistrySnapshot(store, prevReg, {
    actor: reqAuth.actorUser,
    reason: "pre-recovery",
    force: true
  });
  await store.setJSON(REGISTRY_ID, nextBlob);
  try { await store.delete(LOBBY_INDEX_ID); } catch (e) {}

  return jsonResp({
    ok: true,
    restoredCampaigns,
    restoredCharLinks,
    restoredEnemyLinks,
    restoredGmUser,
    registry: stripRegistrySecrets(updatedReg)
  });
}

function deepCloneJsonSafe(val, fallback) {
  try {
    if (val === undefined || val === null) return fallback;
    return JSON.parse(JSON.stringify(val));
  } catch (e) {
    return fallback;
  }
}

export function extractRegistrySnapshotData(reg) {
  const src = reg && typeof reg === "object" ? reg : {};
  return {
    campaigns: Array.isArray(src.campaigns) ? deepCloneJsonSafe(src.campaigns, []) : [],
    charCampaigns: (src.charCampaigns && typeof src.charCampaigns === "object") ? deepCloneJsonSafe(src.charCampaigns, {}) : {},
    enemyMeta: (src.enemyMeta && typeof src.enemyMeta === "object") ? deepCloneJsonSafe(src.enemyMeta, {}) : {},
    enemyFolders: Array.isArray(src.enemyFolders) ? deepCloneJsonSafe(src.enemyFolders, []) : [],
    gmUsers: Array.isArray(src.gmUsers) ? deepCloneJsonSafe(src.gmUsers, []) : [],
    lobbyLogo: String(src.lobbyLogo || ""),
    claims: (src.claims && typeof src.claims === "object") ? deepCloneJsonSafe(src.claims, {}) : {},
    campaignSharedNotes: (src.campaignSharedNotes && typeof src.campaignSharedNotes === "object") ? deepCloneJsonSafe(src.campaignSharedNotes, {}) : {},
    initiatives: (src.initiatives && typeof src.initiatives === "object") ? deepCloneJsonSafe(src.initiatives, {}) : {},
    publicNotes: (src.publicNotes && typeof src.publicNotes === "object") ? deepCloneJsonSafe(src.publicNotes, {}) : {},
    deletedCharIds: Array.isArray(src.deletedCharIds) ? deepCloneJsonSafe(src.deletedCharIds, []) : [],
    charLobby: (src.charLobby && typeof src.charLobby === "object") ? deepCloneJsonSafe(src.charLobby, {}) : {}
  };
}

function canonicalizeForSig(val) {
  if (val === null || val === undefined) return null;
  if (Array.isArray(val)) return val.map(canonicalizeForSig);
  if (typeof val === "object") {
    const out = {};
    for (const k of Object.keys(val).sort()) {
      if (k === "updatedAtMs") continue;
      out[k] = canonicalizeForSig(val[k]);
    }
    return out;
  }
  return val;
}

export function buildRegistrySnapshotSig(reg) {
  const data = extractRegistrySnapshotData(reg);
  // Nur strukturell relevante Daten hashen (keine flüchtigen Initiatives/Dice-Ticks)
  const core = {
    campaigns: data.campaigns,
    charCampaigns: data.charCampaigns,
    enemyMeta: data.enemyMeta,
    enemyFolders: data.enemyFolders,
    gmUsers: data.gmUsers,
    lobbyLogo: data.lobbyLogo,
    claims: data.claims,
    campaignSharedNotes: data.campaignSharedNotes,
    deletedCharIds: data.deletedCharIds,
    charLobby: data.charLobby
  };
  return crypto.createHash("sha256").update(JSON.stringify(canonicalizeForSig(core))).digest("hex");
}

function hasMeaningfulRegistryData(snapData) {
  if (!snapData || typeof snapData !== "object") return false;
  const nonDefaultCamps = Array.isArray(snapData.campaigns)
    ? snapData.campaigns.filter((c) => c && typeof c === "object" && String(c.id || "").trim() && String(c.id).trim() !== "default")
    : [];
  if (nonDefaultCamps.length > 0) return true;
  if (Object.keys(snapData.charCampaigns || {}).length > 0) return true;
  if (Object.keys(snapData.enemyMeta || {}).length > 0) return true;
  if (Array.isArray(snapData.gmUsers) && snapData.gmUsers.length > 0) return true;
  if (Object.keys(snapData.claims || {}).length > 0) return true;
  if (String(snapData.lobbyLogo || "").trim()) return true;
  return false;
}

export function summarizeRegistrySnapshot(snapData) {
  const d = snapData && typeof snapData === "object" ? snapData : {};
  const nonDefaultCamps = Array.isArray(d.campaigns)
    ? d.campaigns.filter((c) => c && typeof c === "object" && String(c.id || "").trim() && String(c.id).trim() !== "default")
    : [];
  const campaignNames = nonDefaultCamps
    .map((c) => String(c.name || c.id || "Kampagne").trim().slice(0, 48))
    .filter(Boolean);
  const archivedCount = nonDefaultCamps.filter((c) => c.archived === true).length;
  const charLinkCount = Object.values(d.charCampaigns || {}).filter((cid) => {
    const clean = String(cid || "").trim();
    return Boolean(clean && clean !== "default");
  }).length;
  const enemyCount = Object.keys(d.enemyMeta || {}).length;
  const gmCount = Array.isArray(d.gmUsers) ? d.gmUsers.filter(Boolean).length : 0;
  const sharedNoteCampCount = Object.keys(d.campaignSharedNotes || {}).filter((k) => Array.isArray(d.campaignSharedNotes[k]) && d.campaignSharedNotes[k].length > 0).length;
  return {
    campaignCount: nonDefaultCamps.length,
    archivedCount,
    campaignNames: campaignNames.slice(0, 8),
    charLinkCount,
    enemyCount,
    gmCount,
    sharedNoteCampCount,
    hasLobbyLogo: Boolean(String(d.lobbyLogo || "").trim())
  };
}

function toPublicSnapshotMeta(snap) {
  if (!snap || typeof snap !== "object") return null;
  return {
    id: String(snap.id || ""),
    createdAt: String(snap.createdAt || ""),
    createdAtMs: toIntSafe(snap.createdAtMs, 0),
    actor: String(snap.actor || ""),
    reason: String(snap.reason || "auto"),
    summary: snap.summary && typeof snap.summary === "object" ? snap.summary : summarizeRegistrySnapshot(snap.registry)
  };
}

async function readRegistrySnapshotsDoc(store) {
  try {
    const doc = await store.get(REGISTRY_SNAPSHOTS_ID, { type: "json" });
    if (doc && typeof doc === "object" && Array.isArray(doc.snapshots)) {
      return doc.snapshots.filter((s) => s && typeof s === "object" && String(s.id || "").trim() && s.registry && typeof s.registry === "object");
    }
  } catch (e) {}
  return [];
}

async function recordRegistrySnapshot(store, regToSave, { actor = "", reason = "auto", force = false, compareWithNextReg = null } = {}) {
  try {
    const snapData = extractRegistrySnapshotData(regToSave);
    if (!force && !hasMeaningfulRegistryData(snapData)) {
      return { saved: false, skipped: "empty" };
    }
    const sig = buildRegistrySnapshotSig(snapData);
    if (!force && compareWithNextReg && buildRegistrySnapshotSig(compareWithNextReg) === sig) {
      return { saved: false, skipped: "unchanged" };
    }
    const existing = await readRegistrySnapshotsDoc(store);
    if (!force && existing.length > 0 && existing[0]?.sig === sig) {
      return { saved: false, skipped: "duplicate" };
    }
    const nowMs = Date.now();
    const id = `snap_${nowMs.toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
    const snap = {
      id,
      createdAt: makeDeStamp(),
      createdAtMs: nowMs,
      actor: String(actor || "").trim().slice(0, 48),
      reason: ["auto", "manual", "pre-restore", "pre-recovery"].includes(String(reason)) ? String(reason) : "auto",
      sig,
      summary: summarizeRegistrySnapshot(snapData),
      registry: snapData
    };
    const nextList = [snap, ...existing].slice(0, MAX_REGISTRY_SNAPSHOTS);
    await store.setJSON(REGISTRY_SNAPSHOTS_ID, {
      version: 1,
      updatedAt: snap.createdAt,
      updatedAtMs: nowMs,
      snapshots: nextList
    });
    return { saved: true, snapshot: toPublicSnapshotMeta(snap), count: nextList.length };
  } catch (err) {
    console.warn("[sheets] Registry-Snapshot speichern fehlgeschlagen:", err);
    return { saved: false, error: err?.message || String(err) };
  }
}

async function handleListRegistrySnapshots(store, reqAuth) {
  if (!reqAuth?.isAdmin) {
    return jsonResp({ error: "Nur Admins können Registry-Snapshots einsehen." }, 403);
  }
  const snapshots = await readRegistrySnapshotsDoc(store);
  return jsonResp({
    ok: true,
    maxSnapshots: MAX_REGISTRY_SNAPSHOTS,
    snapshots: snapshots.map(toPublicSnapshotMeta).filter(Boolean)
  });
}

async function handleCreateRegistrySnapshot(store, reqAuth) {
  if (!reqAuth?.isAdmin) {
    return jsonResp({ error: "Nur Admins können Registry-Snapshots erstellen." }, 403);
  }
  const reg = await loadRegistryObj(store);
  const res = await recordRegistrySnapshot(store, reg, {
    actor: reqAuth.actorUser,
    reason: "manual",
    force: true
  });
  if (!res.saved) {
    return jsonResp({ error: "Registry-Snapshot konnte nicht erstellt werden." }, 500);
  }
  const snapshots = await readRegistrySnapshotsDoc(store);
  return jsonResp({
    ok: true,
    snapshot: res.snapshot,
    maxSnapshots: MAX_REGISTRY_SNAPSHOTS,
    snapshots: snapshots.map(toPublicSnapshotMeta).filter(Boolean)
  });
}

async function syncSheetsAfterRegistryRestore(store, snapReg) {
  const validCampIds = new Set(
    (Array.isArray(snapReg.campaigns) ? snapReg.campaigns : [])
      .filter((c) => c && typeof c === "object" && String(c.id || "").trim())
      .map((c) => String(c.id).trim())
  );
  const charCamps = snapReg.charCampaigns && typeof snapReg.charCampaigns === "object" ? snapReg.charCampaigns : {};
  const enemyMeta = snapReg.enemyMeta && typeof snapReg.enemyMeta === "object" ? snapReg.enemyMeta : {};
  const targetIds = [...new Set([...Object.keys(charCamps), ...Object.keys(enemyMeta)])]
    .map((id) => String(id || "").trim())
    .filter((id) => id && !id.startsWith("_"));

  let syncedCount = 0;
  const BATCH = 12;
  for (let i = 0; i < targetIds.length; i += BATCH) {
    const chunk = targetIds.slice(i, i + BATCH);
    const results = await Promise.all(
      chunk.map(async (cid) => {
        try {
          const doc = await store.get(cid, { type: "json" });
          if (!doc || typeof doc !== "object" || doc._trashed === true) return 0;
          let dirty = false;
          const targetCamp = String(charCamps[cid] || "").trim();
          if (targetCamp && targetCamp !== "default" && validCampIds.has(targetCamp)) {
            if (String(doc.campaignId || "default").trim() !== targetCamp) {
              doc.campaignId = targetCamp;
              dirty = true;
            }
            if (doc._summary && typeof doc._summary === "object" && String(doc._summary.campaignId || "default").trim() !== targetCamp) {
              doc._summary.campaignId = targetCamp;
              dirty = true;
            }
          }
          const targetEm = enemyMeta[cid];
          if (targetEm && typeof targetEm === "object") {
            const targetEmCamps = Array.isArray(targetEm.campaignIds)
              ? targetEm.campaignIds.map((x) => String(x || "").trim()).filter((x) => validCampIds.has(x))
              : [];
            const curEmCamps = Array.isArray(doc.enemyMeta?.campaignIds)
              ? doc.enemyMeta.campaignIds.map((x) => String(x || "").trim()).filter(Boolean)
              : [];
            const missingInSheet = targetEmCamps.some((x) => !curEmCamps.includes(x));
            if (missingInSheet || !doc.enemyMeta || doc.sheetType !== "enemy") {
              doc.sheetType = "enemy";
              doc.enemyMeta = {
                ...(doc.enemyMeta && typeof doc.enemyMeta === "object" ? doc.enemyMeta : {}),
                ...deepCloneJsonSafe(targetEm, {}),
                campaignIds: [...new Set([...curEmCamps.filter((x) => validCampIds.has(x)), ...targetEmCamps])]
              };
              if (doc._summary && typeof doc._summary === "object") {
                doc._summary.sheetType = "enemy";
                doc._summary.enemyMeta = deepCloneJsonSafe(doc.enemyMeta, {});
              }
              dirty = true;
            }
          }
          if (!dirty) return 0;
          await store.setJSON(cid, doc);
          return 1;
        } catch (e) {
          return 0;
        }
      })
    );
    syncedCount += results.reduce((sum, n) => sum + n, 0);
  }
  return syncedCount;
}

async function handleRestoreRegistrySnapshot(store, body, reqAuth) {
  if (!reqAuth?.isAdmin) {
    return jsonResp({ error: "Nur Admins können Registry-Snapshots wiederherstellen." }, 403);
  }
  const snapshotId = String(body?.snapshotId || "").trim();
  if (!snapshotId) {
    return jsonResp({ error: "Keine Snapshot-ID angegeben." }, 400);
  }
  const snapshots = await readRegistrySnapshotsDoc(store);
  const targetSnap = snapshots.find((s) => String(s.id || "") === snapshotId);
  if (!targetSnap || !targetSnap.registry || typeof targetSnap.registry !== "object") {
    return jsonResp({ error: "Gewählter Registry-Snapshot wurde nicht gefunden." }, 404);
  }

  const prevBlob = await store.get(REGISTRY_ID, { type: "json" }).catch(() => null);
  const prevReg = (prevBlob && typeof prevBlob === "object" && prevBlob.registry && typeof prevBlob.registry === "object")
    ? prevBlob.registry
    : {};

  // Vor dem Zurücksetzen den aktuellen Stand als Sicherheits-Snapshot bewahren
  await recordRegistrySnapshot(store, prevReg, {
    actor: reqAuth.actorUser,
    reason: "pre-restore",
    force: true
  });

  const snapReg = extractRegistrySnapshotData(targetSnap.registry);
  const mergedReg = {
    ...prevReg,
    campaigns: snapReg.campaigns,
    charCampaigns: snapReg.charCampaigns,
    enemyMeta: snapReg.enemyMeta,
    enemyFolders: snapReg.enemyFolders,
    gmUsers: snapReg.gmUsers,
    lobbyLogo: snapReg.lobbyLogo,
    claims: snapReg.claims,
    campaignSharedNotes: snapReg.campaignSharedNotes,
    initiatives: snapReg.initiatives,
    publicNotes: snapReg.publicNotes,
    deletedCharIds: snapReg.deletedCharIds,
    charLobby: snapReg.charLobby
  };
  const updatedReg = preserveLegacyHashesOnWrite(prevReg, mergedReg, {
    protectSuperAdmin: !reqAuth.isSuperAdmin
  });

  const nextBlob = {
    ...(prevBlob && typeof prevBlob === "object" ? prevBlob : {}),
    charId: REGISTRY_ID,
    profile: { name: "__REGISTRY__" },
    registry: updatedReg,
    _summary: { ...(prevBlob?._summary || {}), updatedAt: makeDeStamp() }
  };
  await store.setJSON(REGISTRY_ID, nextBlob);

  const syncedSheets = body?.syncSheets === false
    ? 0
    : await syncSheetsAfterRegistryRestore(store, snapReg);
  try { await store.delete(LOBBY_INDEX_ID); } catch (e) {}

  const updatedSnapshots = await readRegistrySnapshotsDoc(store);
  return jsonResp({
    ok: true,
    restoredSnapshotId: snapshotId,
    restoredFrom: toPublicSnapshotMeta(targetSnap),
    syncedSheets,
    registry: stripRegistrySecrets(updatedReg),
    maxSnapshots: MAX_REGISTRY_SNAPSHOTS,
    snapshots: updatedSnapshots.map(toPublicSnapshotMeta).filter(Boolean)
  });
}

async function handleSheetsRequest(req) {
  if (req.method === "OPTIONS") {
    return preflightResponse(SHEET_METHODS, req);
  }

  if (req.method === "POST" || req.method === "PATCH" || req.method === "DELETE") {
    const origin = extractOrigin(req);
    if (origin && !isAllowedOrigin(origin)) {
      return jsonResp({ error: "Origin nicht erlaubt." }, 403);
    }
  }

  try {
    const reqAuth = await resolveSessionAuth(req);
    if (!reqAuth) {
      return jsonResp({ error: "Anmeldung erforderlich." }, 401);
    }
    if (reqAuth.mustChangePassword) {
      return jsonResp({ error: "Bitte zuerst das Einmal-Passwort ändern.", mustChangePassword: true }, 403);
    }

    const store = getCharStore();
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    const wantTrashed = url.searchParams.get("trashed") === "1";
    const wantArchived = url.searchParams.get("archived") === "1";

    // 1. Einzelnen Charakterbogen oder erlaubten System-Store abrufen
    if (req.method === "GET" && id) {
      const isSystemId = id.startsWith("_");
      if (isSystemId && !ALLOWED_SYSTEM_STORE_IDS.has(id)) {
        return jsonResp({ error: "Geschützte System-ID." }, 403);
      }
      const [data, reg] = (!isSystemId || id === WIKI_STORE_ID)
        ? await Promise.all([store.get(id, { type: "json" }), loadRegistryObj(store)])
        : [await store.get(id, { type: "json" }), null];
      if (id === WIKI_STORE_ID) {
        const ctx = resolveAuthContext(reg, null, id, reqAuth);
        return jsonResp(sanitizeWikiDocForRole(data || createEmptyWikiDoc(), ctx.isAdmin));
      }
      if (!data) return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
      if (!isSystemId && (data._trashed === true || data._archived === true) && !reqAuth.isAdmin) {
        return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
      }
      let safeData = stripTransientFields(data);
      if (id === REGISTRY_ID && safeData.registry && typeof safeData.registry === "object") {
        safeData.registry = stripRegistrySecrets(safeData.registry);
      }
      if (id === "_feedback_store_" && !reqAuth.isAdmin) {
        safeData = filterFeedbackForNonAdmin(safeData, reqAuth.userKey);
      }
      if (!isSystemId) {
        const ctx = resolveAuthContext(reg, safeData, id, reqAuth);
        if (ctx.isEnemy && !canViewerReadEnemy(reg, safeData, id, ctx)) {
          return jsonResp({ error: "Dieser NSC-Bogen ist nur für Spielleitung und Admin einsehbar." }, 403);
        }
        if (!ctx.isEnemy && !ctx.isAdmin && !ctx.isOwner && !ctx.isCampaignGm) {
          safeData = filterPrivateNotesForViewer(safeData);
        }
      }
      return jsonResp(safeData);
    }

    // 2. Papierkorb- oder Archiv-Liste für den Admin abrufen
    if (req.method === "GET" && wantTrashed) {
      return await handleListTrash(store, reqAuth);
    }
    if (req.method === "GET" && wantArchived) {
      return await handleListArchived(store, reqAuth);
    }

    // 3. Übersicht aller aktiven Charakterbögen in der Gruppen-Lobby abrufen
    if (req.method === "GET") {
      let cleanList = await listLobbySheetsCached(store);
      if (!reqAuth.isAdmin && cleanList.some((x) => x?.sheetType === "enemy")) {
        const reg = await loadRegistryObj(store);
        cleanList = cleanList.filter((item) => {
          if (item?.sheetType !== "enemy") return true;
          const ctx = resolveAuthContext(reg, item, item.id, reqAuth);
          return canViewerReadEnemy(reg, item, item.id, ctx);
        });
      }
      return jsonResp(cleanList);
    }

    // 4. Atomarer Ressourcen-Delta-Endpunkt (PATCH oder POST mit action: 'deltaResource')
    if (req.method === "PATCH") {
      const body = await req.json();
      const authBody = {
        ...body,
        actorUser: reqAuth.actorUser,
        userKey: reqAuth.userKey,
        isAdmin: reqAuth.isAdmin,
        isSuperAdmin: reqAuth.isSuperAdmin,
        adminHash: "",
        sessionVerified: true
      };
      return await handleDeltaResource(store, authBody);
    }

    // 5. Charakterbogen speichern, aktualisieren oder Spezial-Aktionen ausführen
    if (req.method === "POST") {
      const body = await req.json();
      if (body && (body.action === "sheetRoomPull" || body.action === "sheetRoomPush")) {
        return await handleSheetRoom(store, body, req, reqAuth);
      }
      if (body && body.action === "exportBackup") {
        return await handleExportBackup(store, reqAuth);
      }
      if (body && body.action === "scanOrphanedCampaigns") {
        return await handleScanOrphanedCampaigns(store, getMapStore(), reqAuth);
      }
      if (body && body.action === "recoverOrphanedCampaigns") {
        return await handleRecoverOrphanedCampaigns(store, getMapStore(), body, reqAuth);
      }
      if (body && body.action === "listRegistrySnapshots") {
        return await handleListRegistrySnapshots(store, reqAuth);
      }
      if (body && body.action === "createRegistrySnapshot") {
        return await handleCreateRegistrySnapshot(store, reqAuth);
      }
      if (body && body.action === "restoreRegistrySnapshot") {
        return await handleRestoreRegistrySnapshot(store, body, reqAuth);
      }
      const authBody = {
        ...body,
        actorUser: reqAuth.actorUser,
        userKey: reqAuth.userKey,
        isAdmin: reqAuth.isAdmin,
        isSuperAdmin: reqAuth.isSuperAdmin,
        adminHash: "",
        sessionVerified: true
      };
      if (body && body.action === "deltaResource") {
        return await handleDeltaResource(store, authBody);
      }
      if (body && body.action === "applyStatus") {
        return await handleApplyStatus(store, authBody);
      }
      if (body && body.action === "listTrash") {
        return await handleListTrash(store, authBody);
      }
      if (body && body.action === "trashSheet") {
        return await handleTrashSheet(store, authBody);
      }
      if (body && body.action === "restoreSheet") {
        return await handleRestoreSheet(store, authBody);
      }
      if (body && body.action === "permanentDeleteSheet") {
        return await handlePermanentDeleteSheet(store, authBody);
      }
      if (body && body.action === "emptyTrash") {
        return await handleEmptyTrash(store, authBody);
      }
      if (body && body.action === "listArchived") {
        return await handleListArchived(store, authBody);
      }
      if (body && body.action === "archiveSheet") {
        return await handleArchiveSheet(store, authBody);
      }
      if (body && body.action === "unarchiveSheet") {
        return await handleUnarchiveSheet(store, authBody);
      }
      if (body && body.action === "sheetPresence") {
        return await handleSheetPresence(store, authBody);
      }
      if (body && body.action === "wikiMutate") {
        const reg = await loadRegistryObj(store);
        const ctx = resolveAuthContext(reg, null, WIKI_STORE_ID, reqAuth);
        if (!ctx.isAdmin) {
          return jsonResp({ error: "Nur Admins dürfen das Regelsystem bearbeiten." }, 403);
        }
        const curDoc = (await store.get(WIKI_STORE_ID, { type: "json" })) || createEmptyWikiDoc();
        const mutRes = applyWikiMutation(
          curDoc,
          body.mutation,
          reqAuth.actorUser || "Admin",
          makeDeStamp(),
          new Date().toISOString()
        );
        if (!mutRes.ok) {
          return jsonResp({ error: mutRes.error || "Wiki-Änderung fehlgeschlagen." }, mutRes.status || 400);
        }
        await store.setJSON(WIKI_STORE_ID, mutRes.doc);
        return jsonResp({ ok: true, id: WIKI_STORE_ID, doc: mutRes.doc, auditEntry: mutRes.auditEntry });
      }
      const charId = String(body.charId || "").trim() || "char_" + Date.now();
      const isAllowedSystemStore = ALLOWED_SYSTEM_STORE_IDS.has(charId);
      if (charId.startsWith("_") && !isAllowedSystemStore) {
        return jsonResp({ error: "Geschützte System-ID." }, 403);
      }
      delete body.cloudPin;
      delete body._pinProtected;
      delete body._pinVerified;
      delete body._reqAuth;
      delete body.adminHash;
      delete body._AdminOverride;
      body.charId = charId;

      if (isAllowedSystemStore) {
        const reg = await loadRegistryObj(store);
        const ctx = resolveAuthContext(reg, null, charId, reqAuth);
        if (charId === WIKI_STORE_ID) {
          if (!ctx.isAdmin) {
            return jsonResp({ error: "Nur Admins dürfen das Regelsystem bearbeiten." }, 403);
          }
          return jsonResp({ error: "Bitte wikiMutate verwenden, damit das Audit-Log lückenlos protokolliert wird." }, 400);
        }
        if (charId === "_power_library_" || charId === "_patchnotes_") {
          if (!ctx.isAdmin) {
            return jsonResp({ error: "Nur der Admin darf diesen Bereich bearbeiten." }, 403);
          }
          await store.setJSON(charId, body);
          return jsonResp({ ok: true, id: charId });
        }
        if (charId === "_custom_icons_" || charId === "_token_markers_") {
          if (!ctx.isAdmin && !ctx.isAnyGm) {
            return jsonResp({ error: "Nur Spielleitung und Admin dürfen Icons/Markierungen verwalten." }, 403);
          }
          const isSafeMediaUrl = (raw) => {
            const s = String(raw || "").trim();
            if (!s) return true;
            if (/[\u0000-\u001f\u007f]/.test(s)) return false;
            if (/^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) return true;
            if (/^(?:\/(?!\/)|\.\/)[^\s"'<>]+$/.test(s)) return true;
            if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return true;
            const m = s.match(/^data:image\/svg\+xml([^,]*),([\s\S]*)$/i);
            if (!m) return false;
            const meta = String(m[1] || "").toLowerCase();
            const rawBody = String(m[2] || "");
            let svgText = "";
            if (/;base64\b/.test(meta)) {
              try { svgText = Buffer.from(rawBody.replace(/\s+/g, ""), "base64").toString("utf8"); } catch { return false; }
            } else {
              try { svgText = decodeURIComponent(rawBody); } catch { svgText = rawBody; }
            }
            if (!svgText || svgText.length > 512 * 1024 || !/<svg\b/i.test(svgText)) return false;
            if (/<!(?:ENTITY|DOCTYPE)\b/i.test(svgText)) return false;
            if (/<(?:script|foreignobject|iframe|object|embed|style|animate|set|animatemotion|animatetransform|audio|video|applet|base|link|meta)\b/i.test(svgText)) return false;
            if (/\bon[a-z]+\s*=/i.test(svgText)) return false;
            if (/(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i.test(svgText)) return false;
            if (/\b(?:xlink:)?href\s*=\s*["']\s*(?!#)/i.test(svgText)) return false;
            if (/url\s*\(\s*['"]?\s*(?!#)/i.test(svgText)) return false;
            return true;
          };
          if (charId === "_custom_icons_") {
            const iconsObj = body?.icons && typeof body.icons === "object" ? body.icons : {};
            for (const val of Object.values(iconsObj)) {
              if (!isSafeMediaUrl(val)) {
                return jsonResp({ error: "Ungültige oder unsichere Bild-/SVG-URL in Custom-Icons." }, 400);
              }
            }
          } else if (charId === "_token_markers_") {
            const items = Array.isArray(body?.items) ? body.items : (Array.isArray(body?.markers) ? body.markers : []);
            for (const it of items) {
              if (it && typeof it === "object" && !isSafeMediaUrl(it.url)) {
                return jsonResp({ error: "Ungültige oder unsichere Bild-/SVG-URL in Karten-Markierungen." }, 400);
              }
            }
          }
          await store.setJSON(charId, body);
          return jsonResp({ ok: true, id: charId });
        }
        if (charId === "_feedback_store_") {
          if (!ctx.isAdmin) {
            const prevDoc = await store.get(charId, { type: "json" }).catch(() => null);
            const merged = mergeFeedbackForNonAdmin(prevDoc, body, ctx.actorLow, reqAuth.actorUser);
            await store.setJSON(charId, merged);
            return jsonResp({ ok: true, id: charId });
          }
          await store.setJSON(charId, body);
          return jsonResp({ ok: true, id: charId });
        }
        if (charId === REGISTRY_ID) {
          const prevBlob = await store.get(REGISTRY_ID, { type: "json" }).catch(() => null);
          const prevReg = (prevBlob && typeof prevBlob === "object" && prevBlob.registry) ? prevBlob.registry : {};
          if (!ctx.isAdmin) {
            const sanitized = sanitizeRegistryForNonAdmin(prevReg, body.registry || {}, ctx);
            const prevClaims = prevReg?.claims && typeof prevReg.claims === "object" ? prevReg.claims : {};
            const prevCharCamps = prevReg?.charCampaigns && typeof prevReg.charCampaigns === "object" ? prevReg.charCampaigns : {};
            const prevCharLobby = prevReg?.charLobby && typeof prevReg.charLobby === "object" ? prevReg.charLobby : {};
            const prevCamps = Array.isArray(prevReg?.campaigns) ? prevReg.campaigns : [];
            const campGmSet = new Set(
              prevCamps
                .filter((c) => c && c.id && c.id !== "default" && ctx.isGlobalGm && ctx.actorLow && Array.isArray(c.gmUsers) && c.gmUsers.some((u) => String(u || "").trim().toLowerCase() === ctx.actorLow))
                .map((c) => c.id)
            );
            const newClaimIds = Object.keys(sanitized.claims || {}).filter((cid) => !String(prevClaims[cid] || "").trim() && String(sanitized.claims[cid] || "").trim());
            const rejectNewClaim = (cid) => {
              delete sanitized.claims[cid];
              if (!prevCharCamps[cid] && sanitized.charCampaigns) delete sanitized.charCampaigns[cid];
              if (!Object.prototype.hasOwnProperty.call(prevCharLobby, cid) && sanitized.charLobby) delete sanitized.charLobby[cid];
            };
            if (newClaimIds.length) {
              await Promise.all(
                newClaimIds.map(async (cid) => {
                  if (!cid || cid.startsWith("_")) {
                    rejectNewClaim(cid);
                    return;
                  }
                  const existing = await store.get(cid, { type: "json" }).catch(() => null);
                  if (!existing || typeof existing !== "object" || existing._trashed === true || existing._archived === true) {
                    rejectNewClaim(cid);
                    return;
                  }
                  const isEnemyBlob = Boolean(existing.sheetType === "enemy" || existing._summary?.sheetType === "enemy" || prevReg?.enemyMeta?.[cid]);
                  const existingOwnerLow = String(existing.owner || existing._summary?.owner || "").trim().toLowerCase();
                  const existingCampId = String(prevCharCamps[cid] || existing.campaignId || existing._summary?.campaignId || "default").trim() || "default";
                  const isCampGmForSheet = Boolean(existingCampId !== "default" && campGmSet.has(existingCampId));
                  const canClaimOwnOrUnowned = Boolean(!isEnemyBlob && (!existingOwnerLow || existingOwnerLow === ctx.actorLow));
                  if (!canClaimOwnOrUnowned && !isCampGmForSheet) {
                    rejectNewClaim(cid);
                  }
                })
              );
            }
            delete body._allowCampaignDelete;
            const nextReg = preserveLegacyHashesOnWrite(prevReg, sanitized, { protectSuperAdmin: true });
            await recordRegistrySnapshot(store, prevReg, {
              actor: reqAuth.actorUser,
              reason: "auto",
              compareWithNextReg: nextReg
            });
            await store.setJSON(REGISTRY_ID, { ...body, registry: nextReg });
            return jsonResp({ ok: true, id: charId });
          }
          if (!reqAuth.isSuperAdmin) {
            const superKey = getSuperAdminKey();
            const incomingUsers = body.registry?.users && typeof body.registry.users === "object" ? body.registry.users : {};
            for (const [nk, nv] of Object.entries(incomingUsers)) {
              if (String(nk || "").trim().toLowerCase() === superKey && nv && typeof nv === "object" && nv._deleted === true) {
                return jsonResp({ error: "Der Inhaber-Account kann nicht gelöscht oder umbenannt werden." }, 403);
              }
            }
          }
          const allowCampaignDelete = body._allowCampaignDelete === true;
          delete body._allowCampaignDelete;
          const guardedReg = preserveCampaignsOnAdminWrite(prevReg, body.registry || {}, { allowCampaignDelete });
          const nextReg = preserveLegacyHashesOnWrite(prevReg, guardedReg, {
            protectSuperAdmin: !reqAuth.isSuperAdmin
          });
          await recordRegistrySnapshot(store, prevReg, {
            actor: reqAuth.actorUser,
            reason: "auto",
            compareWithNextReg: nextReg
          });
          await store.setJSON(REGISTRY_ID, { ...body, registry: nextReg });
          return jsonResp({ ok: true, id: charId });
        }
        await store.setJSON(charId, body);
        return jsonResp({ ok: true, id: charId });
      }

      delete body._trashed;
      delete body._trashedAt;
      delete body._trashedAtMs;
      delete body._trashedBy;
      delete body._archived;
      delete body._archivedAt;
      delete body._archivedAtMs;
      delete body._archivedBy;
      delete body._archivedPrevLobby;

      const [reg, loaded] = await Promise.all([loadRegistryObj(store), readSheet(store, charId)]);
      if (!loaded.missing && loaded.sheet) {
        if (loaded.sheet._trashed === true) {
          if (!reqAuth.isAdmin) {
            return jsonResp({ error: "Gelöschter Charakterbogen kann nur vom Admin wiederhergestellt werden." }, 403);
          }
          return jsonResp({ error: "Gelöschter Charakterbogen im Papierkorb bitte erst wiederherstellen, bevor er bearbeitet wird." }, 409);
        }
        if (loaded.sheet._archived === true) {
          if (!reqAuth.isAdmin) {
            return jsonResp({ error: "Archivierter Charakterbogen kann nur vom Admin bearbeitet oder wiederhergestellt werden." }, 403);
          }
          body._archived = true;
          body._archivedAt = String(loaded.sheet._archivedAt || "");
          body._archivedAtMs = toIntSafe(loaded.sheet._archivedAtMs, 0);
          body._archivedBy = String(loaded.sheet._archivedBy || "");
          body._archivedPrevLobby = loaded.sheet._archivedPrevLobby !== false;
        }
        const ctx = resolveAuthContext(reg, loaded.sheet, charId, reqAuth);
        if (!ctx.canEditSheet) {
          return jsonResp({ error: "Keine Schreibberechtigung für diesen Charakterbogen (nur Besitzer, Kampagnen-Spielleiter oder Admin)." }, 403);
        }
        if (!ctx.isAdmin) {
          if (loaded.sheet.sheetType === "enemy" && body.sheetType !== "enemy") body.sheetType = "enemy";
          if (loaded.sheet.sheetType !== "enemy" && body.sheetType === "enemy" && !ctx.isAnyGm) body.sheetType = "character";
          if (ctx.sheetOwner && String(body.owner || "").trim().toLowerCase() !== ctx.sheetOwner) {
            body.owner = loaded.sheet.owner || reg.claims?.[charId] || "";
            if (body._summary && typeof body._summary === "object") body._summary.owner = body.owner;
          }
        }
      } else {
        const ctx = resolveAuthContext(reg, body, charId, reqAuth);
        if (body.sheetType === "enemy" && !ctx.isAdmin && !ctx.isAnyGm) {
          return jsonResp({ error: "Nur Spielleitung und Admin dürfen NSC-Bögen anlegen." }, 403);
        }
        const wantedOwnerLow = String(body.owner || "").trim().toLowerCase();
        if (!ctx.isAdmin && wantedOwnerLow && wantedOwnerLow !== ctx.actorLow) {
          return jsonResp({ error: "Ein neuer Bogen darf nur auf den eigenen Account angelegt werden." }, 403);
        }
        if (!ctx.isAdmin && !wantedOwnerLow) {
          body.owner = reqAuth.actorUser;
          if (body._summary && typeof body._summary === "object") body._summary.owner = reqAuth.actorUser;
        }
      }
      return await saveSheetSnapshot(store, charId, body, 0, loaded);
    }

    // 6. Charakterbogen in den Papierkorb verschieben (Soft-Delete mit Berechtigungsprüfung)
    if (req.method === "DELETE" && id) {
      if (id.startsWith("_")) {
        return jsonResp({ error: "Geschützte System-ID kann nicht gelöscht werden." }, 403);
      }
      return await handleTrashSheet(store, { charId: id, ...reqAuth });
    }

    return jsonResp({ error: "Ungültige Anfrage." }, 400);
  } catch (err) {
    if (err instanceof SessionStoreUnavailableError || err?.status === 503) {
      console.warn("[sheets] Sitzungsprüfung vorübergehend nicht erreichbar:", err?.message || err);
      return jsonResp({ error: "Server vorübergehend nicht erreichbar.", transient: true }, 503);
    }
    console.error("[sheets] Unerwarteter Fehler:", err);
    return jsonResp({ error: "Interner Serverfehler." }, 500);
  }
}

export default async (req) => {
  if (req.method === "OPTIONS") {
    return preflightResponse(SHEET_METHODS, req);
  }
  const res = await handleSheetsRequest(req);
  return applyCors(res, SHEET_METHODS, req);
};

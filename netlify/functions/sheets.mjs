import { json, openStore, int, loadRegistry } from "../lib/shared.mjs";
import { handleSheetRoom } from "../lib/sheet-room.mjs";

const REGISTRY_ID = "_lobby_meta_registry_";
const ALLOWED_SYSTEM_STORE_IDS = new Set([
  REGISTRY_ID,
  "_power_library_",
  "_patchnotes_",
  "_feedback_store_",
  "_custom_icons_",
  "_token_markers_",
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

function resolveAuthContext(reg, sheet, charId, body) {
  const actorLow = String(body?.actorUser || "").trim().toLowerCase();
  const reqAdminHash = String(body?.adminHash || "").trim();
  const regAdminHash = String(reg.adminHash || "").trim();
  const isAdmin = Boolean(
    (regAdminHash && reqAdminHash && reqAdminHash === regAdminHash) ||
    (!regAdminHash && body?.isAdmin === true)
  );
  const sheetOwner = String(reg.claims?.[charId] || sheet?.owner || sheet?._summary?.owner || "").trim().toLowerCase();
  const isOwner = Boolean(actorLow && sheetOwner && actorLow === sheetOwner);
  const campId = String(reg.charCampaigns?.[charId] || sheet?.campaignId || sheet?._summary?.campaignId || "default").trim() || "default";
  const globalGms = Array.isArray(reg.gmUsers)
    ? reg.gmUsers.map((u) => String(u || "").trim().toLowerCase()).filter(Boolean)
    : [];
  const isGlobalGm = Boolean(actorLow && globalGms.includes(actorLow));
  const checkCampGm = (cid) => {
    if (!cid || cid === "default") return false;
    const cObj = Array.isArray(reg.campaigns) ? reg.campaigns.find((c) => c && c.id === cid) : null;
    const cGms = Array.isArray(cObj?.gmUsers)
      ? cObj.gmUsers.map((u) => String(u || "").trim().toLowerCase()).filter(Boolean)
      : [];
    return Boolean(isGlobalGm && cGms.includes(actorLow));
  };
  const enemyCampIds = [
    ...(Array.isArray(reg.enemyMeta?.[charId]?.campaignIds) ? reg.enemyMeta[charId].campaignIds : []),
    ...(Array.isArray(sheet?.enemyMeta?.campaignIds) ? sheet.enemyMeta.campaignIds : []),
    ...(Array.isArray(sheet?._summary?.enemyMeta?.campaignIds) ? sheet._summary.enemyMeta.campaignIds : [])
  ].map((c) => String(c || "").trim()).filter(Boolean);
  const isCampaignGm = Boolean(
    (isGlobalGm && campId === "default") ||
    checkCampGm(campId) ||
    enemyCampIds.some((cid) => checkCampGm(cid))
  );
  return { actorLow, isAdmin, sheetOwner, isOwner, campId, isGlobalGm, isCampaignGm };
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

const NON_STACKABLE_STD_STATUSES = new Set(["nass", "schock", "schmerz"]);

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
    } : {})
  };
}

async function handleDeltaResource(store, body, attempt = 0) {
  const charId = String(body?.charId || "").trim();
  if (!charId || charId.startsWith("_")) {
    return jsonResp({ error: "Ungültige oder geschützte Charakter-ID." }, 403);
  }
  const loaded = await readSheet(store, charId);
  if (loaded.missing) {
    return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
  }
  const sheet = loaded.sheet;
  const etag = loaded.etag;

  const reg = await loadRegistryObj(store);
  const { actorLow, isAdmin, isOwner, campId, isCampaignGm } = resolveAuthContext(reg, sheet, charId, body);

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
  if (rawAppendWounds.length) {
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
  const loaded = await readSheet(store, charId);
  if (loaded.missing) {
    return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
  }
  const sheet = loaded.sheet;
  const etag = loaded.etag;

  const reg = await loadRegistryObj(store);
  const { actorLow, isAdmin, isOwner, campId, isCampaignGm } = resolveAuthContext(reg, sheet, charId, body);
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
    const iniDir = toIntSafe(rawOp.iniDir, k === "abgelenkt" ? -1 : 1) < 0 ? -1 : 1;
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
    const { isAdmin, sheetOwner, isOwner, isCampaignGm } = resolveAuthContext(reg, sheet, charId, body);
    const isEnemy = sheet.sheetType === "enemy" || sheet._summary?.sheetType === "enemy" || Boolean(reg.enemyMeta?.[charId]);
    const allowed = isAdmin || isOwner || isCampaignGm || (!sheetOwner && !isEnemy);
    if (!allowed) {
      return { stop: true, response: jsonResp({ error: "Keine Berechtigung zum Löschen dieses Charakterbogens." }, 403) };
    }
    if (!sheet.owner && reg.claims?.[charId]) sheet.owner = String(reg.claims[charId]);
    if ((!sheet.campaignId || sheet.campaignId === "default") && reg.charCampaigns?.[charId]) {
      sheet.campaignId = String(reg.charCampaigns[charId]);
    }
    if (isEnemy && reg.enemyMeta?.[charId]) {
      sheet.sheetType = "enemy";
      sheet.enemyMeta = reg.enemyMeta[charId];
    }
    sheet._trashed = true;
    sheet._trashedAt = makeDeStamp();
    sheet._trashedAtMs = Date.now();
    sheet._trashedBy = String(body?.actorUser || (isAdmin ? "Admin" : "")).trim();
  });
  if (result.missing) return jsonResp({ ok: true, id: charId, missing: true });
  if (result.response) return result.response;
  const sheet = result.sheet;
  return jsonResp({ ok: true, id: charId, trashed: true, item: buildSheetSummaryItem(charId, sheet) });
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
  const now = Date.now();
  const actorName = String(body?.actorUser || (body?.isAdmin ? "Admin" : "")).replace(/[\u0000-\u001f]/g, "").trim().slice(0, 48);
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
async function saveSheetSnapshot(store, charId, body, attempt = 0) {
  const loaded = await readSheet(store, charId);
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
      const isEnemy = Boolean(doc.sheetType === "enemy" || doc._summary?.sheetType === "enemy" || doc.enemyMeta?.isEnemy || doc._summary?.enemyMeta?.isEnemy);
      const name = String(doc.profile?.name || "Unbenannt").trim().slice(0, 64);
      const owner = String(doc.owner || doc._summary?.owner || reg?.claims?.[key] || "").trim();
      const rawCamp = String(doc.campaignId || doc._summary?.campaignId || "default").trim() || "default";
      const enemyMetaRaw = (doc.enemyMeta && typeof doc.enemyMeta === "object")
        ? doc.enemyMeta
        : (doc._summary?.enemyMeta && typeof doc._summary.enemyMeta === "object" ? doc._summary.enemyMeta : null);
      const enemyCampIds = [...new Set([
        ...(Array.isArray(doc.enemyMeta?.campaignIds) ? doc.enemyMeta.campaignIds : []),
        ...(Array.isArray(doc._summary?.enemyMeta?.campaignIds) ? doc._summary.enemyMeta.campaignIds : []),
        ...(isEnemy && isRecoverableCampId(rawCamp) ? [rawCamp] : [])
      ].map((c) => String(c || "").trim()).filter(isRecoverableCampId))];

      if (!isTrashed) {
        sheetLinks.push({ id: key, name, owner, isEnemy, campId: rawCamp, enemyCampIds, enemyMetaRaw });
      }

      if (isRecoverableCampId(rawCamp) && !existingCampIds.has(rawCamp)) {
        const entry = ensureOrphan(rawCamp);
        if (entry) {
          if (isTrashed) {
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
          if (entry && !isTrashed && !entry.enemies.some((x) => x.id === key)) {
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

async function handleScanOrphanedCampaigns(store, mapsStore, body) {
  const reg = await loadRegistryObj(store);
  const { isAdmin } = resolveAuthContext(reg, null, "", body);
  if (!isAdmin) {
    return jsonResp({ error: "Nur Admins können fehlende Kampagnen scannen." }, 403);
  }
  const scan = await scanOrphanedCampaignsData(store, mapsStore, reg);
  return jsonResp({
    ok: true,
    orphans: scan.orphans,
    mismatchedCharCount: scan.mismatchedCharCount,
    mismatchedEnemyCount: scan.mismatchedEnemyCount,
    emptyGmUsers: scan.emptyGmUsers
  });
}

async function handleRecoverOrphanedCampaigns(store, mapsStore, body) {
  const prevBlob = await store.get(REGISTRY_ID, { type: "json" }).catch(() => null);
  const prevReg = (prevBlob && typeof prevBlob === "object" && prevBlob.registry && typeof prevBlob.registry === "object")
    ? prevBlob.registry
    : {};
  const { isAdmin } = resolveAuthContext(prevReg, null, "", body);
  if (!isAdmin) {
    return jsonResp({ error: "Nur Admins können Kampagnen wiederherstellen." }, 403);
  }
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

  const actorCanonical = canonicalUser(body?.actorUser || "");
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

  const updatedReg = {
    ...prevReg,
    campaigns: nextCamps,
    gmUsers: nextGmUsers,
    charCampaigns: nextCharCampaigns,
    enemyMeta: nextEnemyMeta,
    publicNotes: nextPublicNotes
  };

  const nextBlob = {
    ...(prevBlob && typeof prevBlob === "object" ? prevBlob : {}),
    charId: REGISTRY_ID,
    profile: { name: "__REGISTRY__" },
    registry: updatedReg,
    _summary: { ...(prevBlob?._summary || {}), updatedAt: makeDeStamp() }
  };
  await store.setJSON(REGISTRY_ID, nextBlob);

  return jsonResp({
    ok: true,
    restoredCampaigns,
    restoredCharLinks,
    restoredEnemyLinks,
    restoredGmUser,
    registry: updatedReg
  });
}

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    const store = getCharStore();
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    const wantTrashed = url.searchParams.get("trashed") === "1";

    // 1. Einzelnen Charakterbogen abrufen
    if (req.method === "GET" && id) {
      const data = await store.get(id, { type: "json" });
      if (!data) return jsonResp({ error: "Charakterbogen nicht gefunden." }, 404);
      const safeData = { ...data };
      delete safeData.cloudPin;
      delete safeData._pinProtected;
      delete safeData._pinVerified;
      return jsonResp(safeData);
    }

    // 2. Papierkorb-Liste für den Admin abrufen
    if (req.method === "GET" && wantTrashed) {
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

    // 3. Übersicht aller aktiven Charakterbögen in der Gruppen-Lobby abrufen
    if (req.method === "GET") {
      const { blobs } = await store.list();
      const items = await Promise.all(
        (blobs || []).map(async (b) => {
          if (!b?.key || b.key.startsWith("_")) return null;
          try {
            const d = await store.get(b.key, { type: "json" });
            if (!d || d._trashed === true) return null;
            return buildSheetSummaryItem(b.key, d);
          } catch (e) {
            return null;
          }
        })
      );
      const cleanList = items
        .filter(Boolean)
        .sort((a, b) => String(a.name).localeCompare(String(b.name), "de"));
      return jsonResp(cleanList);
    }

    // 4. Atomarer Ressourcen-Delta-Endpunkt (PATCH oder POST mit action: 'deltaResource')
    if (req.method === "PATCH") {
      const body = await req.json();
      return await handleDeltaResource(store, body);
    }

    // 5. Charakterbogen speichern, aktualisieren oder Spezial-Aktionen ausführen
    if (req.method === "POST") {
      const body = await req.json();
      if (body && body.action === "deltaResource") {
        return await handleDeltaResource(store, body);
      }
      if (body && body.action === "applyStatus") {
        return await handleApplyStatus(store, body);
      }
      if (body && body.action === "trashSheet") {
        return await handleTrashSheet(store, body);
      }
      if (body && body.action === "restoreSheet") {
        return await handleRestoreSheet(store, body);
      }
      if (body && body.action === "permanentDeleteSheet") {
        return await handlePermanentDeleteSheet(store, body);
      }
      if (body && body.action === "emptyTrash") {
        return await handleEmptyTrash(store, body);
      }
      if (body && body.action === "scanOrphanedCampaigns") {
        return await handleScanOrphanedCampaigns(store, getMapStore(), body);
      }
      if (body && body.action === "recoverOrphanedCampaigns") {
        return await handleRecoverOrphanedCampaigns(store, getMapStore(), body);
      }
      if (body && body.action === "sheetPresence") {
        return await handleSheetPresence(store, body);
      }
      if (body && (body.action === "sheetRoomPull" || body.action === "sheetRoomPush")) {
        return await handleSheetRoom(store, body);
      }
      const charId = String(body.charId || "").trim() || "char_" + Date.now();
      const isAllowedSystemStore = ALLOWED_SYSTEM_STORE_IDS.has(charId);
      if (charId.startsWith("_") && !isAllowedSystemStore) {
        return jsonResp({ error: "Geschützte System-ID." }, 403);
      }
      delete body.cloudPin;
      delete body._pinProtected;
      delete body._pinVerified;
      body.charId = charId;
      if (isAllowedSystemStore) {
        if (charId === REGISTRY_ID) {
          const prevReg = await loadRegistryObj(store);
          const allowCampaignDelete = body._allowCampaignDelete === true;
          delete body._allowCampaignDelete;
          const guardedReg = preserveCampaignsOnAdminWrite(prevReg, body.registry || {}, { allowCampaignDelete });
          await store.setJSON(REGISTRY_ID, { ...body, registry: guardedReg });
          return jsonResp({ ok: true, id: charId });
        }
        delete body._allowCampaignDelete;
        await store.setJSON(charId, body);
        return jsonResp({ ok: true, id: charId });
      }
      return await saveSheetSnapshot(store, charId, body);
    }

    // 6. Charakterbogen in den Papierkorb verschieben (Soft-Delete als sicherer Standard)
    if (req.method === "DELETE" && id) {
      if (id.startsWith("_")) {
        return jsonResp({ error: "Geschützte System-ID kann nicht gelöscht werden." }, 403);
      }
      const actorName = String(url.searchParams.get("actor") || "").trim();
      await commitBestEffort(store, id, (sheet) => {
        sheet._trashed = true;
        sheet._trashedAt = makeDeStamp();
        sheet._trashedAtMs = Date.now();
        sheet._trashedBy = actorName;
      });
      return jsonResp({ ok: true, trashed: true });
    }

    return jsonResp({ error: "Ungültige Anfrage." }, 400);
  } catch (err) {
    return jsonResp({ error: "Serverfehler: " + (err.message || String(err)) }, 500);
  }
};

import crypto from "node:crypto";

export const WIKI_STORE_ID = "_wiki_rules_";
export const MAX_WIKI_AUDIT_LOG = 500;
const MAX_CONTENT_LEN = 120000;
const MAX_SUMMARY_LEN = 400;
const MAX_TITLE_LEN = 140;
const MAX_CAT_LEN = 64;
const MAX_ID_LEN = 96;
const MAX_TAGS = 20;
const MAX_ALIASES = 40;
const MAX_DETAIL_EXCERPT = 180;

export function createEmptyWikiDoc() {
  return {
    charId: WIKI_STORE_ID,
    schemaVersion: 1,
    updatedAt: "",
    updatedAtIso: "",
    articleOverrides: {},
    deletedArticleIds: [],
    glossaryOverrides: {},
    deletedGlossaryIds: [],
    auditLog: []
  };
}

function normalizeWikiDoc(raw) {
  const base = createEmptyWikiDoc();
  if (!raw || typeof raw !== "object") return base;
  return {
    charId: WIKI_STORE_ID,
    schemaVersion: 1,
    updatedAt: String(raw.updatedAt || ""),
    updatedAtIso: String(raw.updatedAtIso || ""),
    articleOverrides: raw.articleOverrides && typeof raw.articleOverrides === "object" && !Array.isArray(raw.articleOverrides)
      ? { ...raw.articleOverrides }
      : {},
    deletedArticleIds: Array.isArray(raw.deletedArticleIds)
      ? [...new Set(raw.deletedArticleIds.map((x) => cleanId(x)).filter(Boolean))]
      : [],
    glossaryOverrides: raw.glossaryOverrides && typeof raw.glossaryOverrides === "object" && !Array.isArray(raw.glossaryOverrides)
      ? { ...raw.glossaryOverrides }
      : {},
    deletedGlossaryIds: Array.isArray(raw.deletedGlossaryIds)
      ? [...new Set(raw.deletedGlossaryIds.map((x) => cleanId(x)).filter(Boolean))]
      : [],
    auditLog: Array.isArray(raw.auditLog) ? [...raw.auditLog] : []
  };
}

function cleanId(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_ID_LEN);
}

function cleanStr(raw, maxLen) {
  return String(raw ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, maxLen);
}

function cleanBody(raw) {
  return String(raw ?? "")
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .slice(0, MAX_CONTENT_LEN);
}

function cleanStringArray(arr, maxItems, maxItemLen, lower = false) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of arr) {
    let val = cleanStr(raw, maxItemLen);
    if (lower) val = val.toLowerCase();
    if (!val || seen.has(val)) continue;
    seen.add(val);
    out.push(val);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeArticle(raw, fallbackId = "", ts = "") {
  if (!raw || typeof raw !== "object") return null;
  const id = cleanId(raw.id || fallbackId);
  if (!id) return null;
  const title = cleanStr(raw.title, MAX_TITLE_LEN);
  if (!title) return null;
  const category = cleanStr(raw.category, MAX_CAT_LEN) || "Grundlagen";
  const orderNum = Number(raw.order);
  const order = Number.isFinite(orderNum) ? Math.max(0, Math.min(9999, Math.round(orderNum))) : 100;
  const status = raw.status === "draft" ? "draft" : "published";
  const tags = cleanStringArray(raw.tags, MAX_TAGS, 36, true);
  const aliases = cleanStringArray(raw.aliases, MAX_ALIASES, 64, false);
  const summary = cleanStr(raw.summary, MAX_SUMMARY_LEN);
  const body = cleanBody(raw.body ?? raw.content ?? "");
  const betaVerified = raw.betaVerified !== false;
  return {
    id,
    title,
    category,
    order,
    status,
    tags,
    aliases,
    summary,
    body,
    betaVerified,
    updatedAt: ts || cleanStr(raw.updatedAt, 48)
  };
}

function sanitizeGlossaryEntry(raw, fallbackId = "", ts = "") {
  if (!raw || typeof raw !== "object") return null;
  const id = cleanId(raw.id || fallbackId);
  if (!id) return null;
  const abbr = cleanStr(raw.abbr, 48);
  const name = cleanStr(raw.name, 120);
  if (!abbr || !name) return null;
  const cat = cleanStr(raw.cat, 64) || "Würfel & Kampf";
  const desc = cleanStr(raw.desc, 1200);
  return {
    id,
    abbr,
    name,
    cat,
    desc,
    updatedAt: ts || cleanStr(raw.updatedAt, 48)
  };
}

function excerpt(val) {
  const s = String(val ?? "").replace(/\s+/g, " ").trim();
  if (s.length <= MAX_DETAIL_EXCERPT) return s;
  return s.slice(0, MAX_DETAIL_EXCERPT) + "…";
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function makeAuditId() {
  try {
    return "wa_" + crypto.randomBytes(6).toString("hex");
  } catch {
    return "wa_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
}

function pushAudit(doc, entry) {
  const nextLog = [entry, ...(Array.isArray(doc.auditLog) ? doc.auditLog : [])];
  doc.auditLog = nextLog.slice(0, MAX_WIKI_AUDIT_LOG);
  return entry;
}

function diffArticleFields(prev, next) {
  const fields = ["title", "category", "order", "status", "summary", "tags", "aliases", "betaVerified", "body"];
  const changed = [];
  const details = [];
  for (const f of fields) {
    const pv = prev ? prev[f] : undefined;
    const nv = next ? next[f] : undefined;
    if (sameJson(pv, nv)) continue;
    changed.push(f);
    if (f === "body") {
      const pLen = String(pv || "").length;
      const nLen = String(nv || "").length;
      const delta = nLen - pLen;
      details.push({
        field: "Inhalt",
        before: `${pLen} Zeichen`,
        after: `${nLen} Zeichen (${delta >= 0 ? "+" : ""}${delta})`
      });
    } else {
      details.push({
        field: f,
        before: Array.isArray(pv) ? pv.join(", ") : excerpt(pv ?? "—"),
        after: Array.isArray(nv) ? nv.join(", ") : excerpt(nv ?? "—")
      });
    }
  }
  return { changed, details };
}

function diffGlossaryFields(prev, next) {
  const fields = ["abbr", "name", "cat", "desc"];
  const changed = [];
  const details = [];
  for (const f of fields) {
    const pv = prev ? prev[f] : undefined;
    const nv = next ? next[f] : undefined;
    if (sameJson(pv, nv)) continue;
    changed.push(f);
    details.push({
      field: f,
      before: excerpt(pv ?? "—"),
      after: excerpt(nv ?? "—")
    });
  }
  return { changed, details };
}

export function sanitizeWikiDocForRole(rawDoc, isAdmin) {
  const doc = normalizeWikiDoc(rawDoc);
  if (isAdmin) return doc;
  const pubOverrides = {};
  for (const [k, art] of Object.entries(doc.articleOverrides)) {
    if (art && typeof art === "object" && art.status !== "draft") {
      pubOverrides[k] = art;
    }
  }
  return {
    charId: WIKI_STORE_ID,
    schemaVersion: 1,
    updatedAt: doc.updatedAt,
    updatedAtIso: doc.updatedAtIso,
    articleOverrides: pubOverrides,
    deletedArticleIds: doc.deletedArticleIds,
    glossaryOverrides: doc.glossaryOverrides,
    deletedGlossaryIds: doc.deletedGlossaryIds,
    auditLog: []
  };
}

export function applyWikiMutation(rawDoc, mutation, actorUser, ts, tsIso) {
  const doc = normalizeWikiDoc(rawDoc);
  const mut = mutation && typeof mutation === "object" ? mutation : null;
  if (!mut || !mut.op) {
    return { ok: false, status: 400, error: "Ungültige Wiki-Aktion." };
  }
  const admin = cleanStr(actorUser, 64) || "Admin";
  const stamp = cleanStr(ts, 48) || new Date().toISOString();
  const iso = cleanStr(tsIso, 48) || new Date().toISOString();
  const op = String(mut.op);

  let auditEntry = null;

  if (op === "upsertArticle") {
    const clean = sanitizeArticle(mut.article, "", stamp);
    if (!clean) {
      return { ok: false, status: 400, error: "Artikel benötigt eine gültige ID und einen Titel." };
    }
    const existingOverride = doc.articleOverrides[clean.id] || null;
    const baseSnap = (!existingOverride && mut.baseSnapshot && typeof mut.baseSnapshot === "object")
      ? sanitizeArticle(mut.baseSnapshot, clean.id, "")
      : null;
    const prev = existingOverride || baseSnap;
    const isCreate = !prev && !mut.isGitBase;
    const { changed, details } = diffArticleFields(prev, clean);
    doc.articleOverrides[clean.id] = clean;
    doc.deletedArticleIds = doc.deletedArticleIds.filter((x) => x !== clean.id);
    const bodyDelta = clean.body.length - String(prev?.body || "").length;
    const summaryTxt = isCreate
      ? `Neuer Artikel angelegt (${clean.status === "draft" ? "Entwurf" : "Veröffentlicht"}, ${clean.body.length} Zeichen)`
      : `Artikel geändert: ${changed.length ? changed.join(", ") : "Gespeichert"} (${bodyDelta >= 0 ? "+" : ""}${bodyDelta} Zeichen)`;
    auditEntry = pushAudit(doc, {
      id: makeAuditId(),
      ts: stamp,
      tsIso: iso,
      admin,
      entityType: "article",
      action: isCreate ? "create" : "update",
      targetId: clean.id,
      targetTitle: clean.title,
      location: `${clean.category} › ${clean.title}`,
      changedFields: changed,
      summary: summaryTxt,
      details
    });
  } else if (op === "deleteArticle") {
    const id = cleanId(mut.id);
    if (!id) return { ok: false, status: 400, error: "Fehlende Artikel-ID." };
    const existing = doc.articleOverrides[id] || null;
    const title = cleanStr(existing?.title || mut.targetTitle || id, MAX_TITLE_LEN);
    const cat = cleanStr(existing?.category || mut.targetCategory || "Wiki", MAX_CAT_LEN);
    const markDeleted = mut.isGitBase === true;
    delete doc.articleOverrides[id];
    if (markDeleted) {
      doc.deletedArticleIds = [...new Set([...doc.deletedArticleIds, id])];
    } else {
      doc.deletedArticleIds = doc.deletedArticleIds.filter((x) => x !== id);
    }
    auditEntry = pushAudit(doc, {
      id: makeAuditId(),
      ts: stamp,
      tsIso: iso,
      admin,
      entityType: "article",
      action: "delete",
      targetId: id,
      targetTitle: title,
      location: `${cat} › ${title}`,
      changedFields: ["deleted"],
      summary: markDeleted ? "Git-Artikel live ausgeblendet / gelöscht" : "Live-Artikel gelöscht",
      details: [{ field: "Status", before: title, after: "Gelöscht" }]
    });
  } else if (op === "resetArticleOverride") {
    const id = cleanId(mut.id);
    if (!id) return { ok: false, status: 400, error: "Fehlende Artikel-ID." };
    const existing = doc.articleOverrides[id] || null;
    const title = cleanStr(existing?.title || mut.targetTitle || id, MAX_TITLE_LEN);
    const cat = cleanStr(existing?.category || mut.targetCategory || "Wiki", MAX_CAT_LEN);
    delete doc.articleOverrides[id];
    doc.deletedArticleIds = doc.deletedArticleIds.filter((x) => x !== id);
    auditEntry = pushAudit(doc, {
      id: makeAuditId(),
      ts: stamp,
      tsIso: iso,
      admin,
      entityType: "article",
      action: "reset",
      targetId: id,
      targetTitle: title,
      location: `${cat} › ${title}`,
      changedFields: ["override"],
      summary: "Live-Änderung verworfen, zurück auf Git-Stand",
      details: [{ field: "Quelle", before: "Live-Override", after: "Git-Basis" }]
    });
  } else if (op === "upsertGlossary") {
    const clean = sanitizeGlossaryEntry(mut.entry, "", stamp);
    if (!clean) {
      return { ok: false, status: 400, error: "Glossar-Eintrag benötigt ID, Kürzel und Namen." };
    }
    const existingOverride = doc.glossaryOverrides[clean.id] || null;
    const baseSnap = (!existingOverride && mut.baseSnapshot && typeof mut.baseSnapshot === "object")
      ? sanitizeGlossaryEntry(mut.baseSnapshot, clean.id, "")
      : null;
    const prev = existingOverride || baseSnap;
    const isCreate = !prev && !mut.isGitBase;
    const { changed, details } = diffGlossaryFields(prev, clean);
    doc.glossaryOverrides[clean.id] = clean;
    doc.deletedGlossaryIds = doc.deletedGlossaryIds.filter((x) => x !== clean.id);
    auditEntry = pushAudit(doc, {
      id: makeAuditId(),
      ts: stamp,
      tsIso: iso,
      admin,
      entityType: "glossary",
      action: isCreate ? "create" : "update",
      targetId: clean.id,
      targetTitle: `${clean.abbr} · ${clean.name}`,
      location: `Glossar › ${clean.cat} › ${clean.abbr}`,
      changedFields: changed,
      summary: isCreate
        ? `Neuer Glossar-Begriff angelegt (${clean.abbr})`
        : `Glossar-Begriff geändert: ${changed.length ? changed.join(", ") : "Gespeichert"}`,
      details
    });
  } else if (op === "deleteGlossary") {
    const id = cleanId(mut.id);
    if (!id) return { ok: false, status: 400, error: "Fehlende Glossar-ID." };
    const existing = doc.glossaryOverrides[id] || null;
    const label = cleanStr(existing ? `${existing.abbr} · ${existing.name}` : (mut.targetTitle || id), MAX_TITLE_LEN);
    const markDeleted = mut.isGitBase === true;
    delete doc.glossaryOverrides[id];
    if (markDeleted) {
      doc.deletedGlossaryIds = [...new Set([...doc.deletedGlossaryIds, id])];
    } else {
      doc.deletedGlossaryIds = doc.deletedGlossaryIds.filter((x) => x !== id);
    }
    auditEntry = pushAudit(doc, {
      id: makeAuditId(),
      ts: stamp,
      tsIso: iso,
      admin,
      entityType: "glossary",
      action: "delete",
      targetId: id,
      targetTitle: label,
      location: `Glossar › ${label}`,
      changedFields: ["deleted"],
      summary: markDeleted ? "Git-Glossarbegriff live ausgeblendet / gelöscht" : "Live-Glossarbegriff gelöscht",
      details: [{ field: "Eintrag", before: label, after: "Gelöscht" }]
    });
  } else if (op === "resetGlossaryOverride") {
    const id = cleanId(mut.id);
    if (!id) return { ok: false, status: 400, error: "Fehlende Glossar-ID." };
    const existing = doc.glossaryOverrides[id] || null;
    const label = cleanStr(existing ? `${existing.abbr} · ${existing.name}` : (mut.targetTitle || id), MAX_TITLE_LEN);
    delete doc.glossaryOverrides[id];
    doc.deletedGlossaryIds = doc.deletedGlossaryIds.filter((x) => x !== id);
    auditEntry = pushAudit(doc, {
      id: makeAuditId(),
      ts: stamp,
      tsIso: iso,
      admin,
      entityType: "glossary",
      action: "reset",
      targetId: id,
      targetTitle: label,
      location: `Glossar › ${label}`,
      changedFields: ["override"],
      summary: "Glossar-Begriff auf Git-Stand zurückgesetzt",
      details: [{ field: "Quelle", before: "Live-Override", after: "Git-Basis" }]
    });
  } else if (op === "importBundle") {
    const bundle = mut.bundle && typeof mut.bundle === "object" ? mut.bundle : null;
    if (!bundle || (!Array.isArray(bundle.articles) && !Array.isArray(bundle.glossary))) {
      return { ok: false, status: 400, error: "Import benötigt ein JSON-Objekt mit articles und/oder glossary." };
    }
    let artCount = 0;
    let glossCount = 0;
    if (Array.isArray(bundle.articles)) {
      for (const rawArt of bundle.articles) {
        const clean = sanitizeArticle(rawArt, "", stamp);
        if (!clean) continue;
        doc.articleOverrides[clean.id] = clean;
        doc.deletedArticleIds = doc.deletedArticleIds.filter((x) => x !== clean.id);
        artCount++;
      }
    }
    if (Array.isArray(bundle.glossary)) {
      for (const rawGloss of bundle.glossary) {
        const clean = sanitizeGlossaryEntry(rawGloss, "", stamp);
        if (!clean) continue;
        doc.glossaryOverrides[clean.id] = clean;
        doc.deletedGlossaryIds = doc.deletedGlossaryIds.filter((x) => x !== clean.id);
        glossCount++;
      }
    }
    auditEntry = pushAudit(doc, {
      id: makeAuditId(),
      ts: stamp,
      tsIso: iso,
      admin,
      entityType: "system",
      action: "import",
      targetId: WIKI_STORE_ID,
      targetTitle: "JSON-Import",
      location: "Regelwerk (Wiki) › Import",
      changedFields: ["articles", "glossary"],
      summary: `JSON-Import übernommen: ${artCount} Artikel, ${glossCount} Glossar-Einträge`,
      details: [
        { field: "Artikel", before: "—", after: String(artCount) },
        { field: "Glossar", before: "—", after: String(glossCount) }
      ]
    });
  } else {
    return { ok: false, status: 400, error: `Unbekannte Wiki-Aktion: ${op}` };
  }

  doc.updatedAt = stamp;
  doc.updatedAtIso = iso;
  return { ok: true, doc, auditEntry };
}

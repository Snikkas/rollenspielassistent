import crypto from "node:crypto";
import { openStore } from "./shared.mjs";
import { hasAuthSecret, readSessionCookie, verifySessionToken } from "./auth-crypto.mjs";

export const AUTH_STORE_NAME = "scherbensturm-auth";
export const AUTH_CONFIG_KEY = "_config_";
const LIVE_TOPIC_RE = /^st_live_[A-Za-z0-9_-]{43}$/;

export function isValidLiveDiceTopic(topic) {
  return LIVE_TOPIC_RE.test(String(topic || "").trim());
}

export function generateLiveDiceTopic() {
  return `st_live_${crypto.randomBytes(32).toString("base64url")}`;
}

export function getAuthStore() {
  return openStore(AUTH_STORE_NAME);
}

export function normalizeUserKey(username) {
  return String(username || "").trim().toLowerCase();
}

export function authUserBlobKey(username) {
  return `user:${normalizeUserKey(username)}`;
}

export function getSuperAdminKey() {
  return normalizeUserKey(process.env.SUPER_ADMIN_USER || "snikkas") || "snikkas";
}

export function isSuperAdmin(username) {
  const key = normalizeUserKey(username);
  return Boolean(key && key === getSuperAdminKey());
}

export function normalizeCoAdmins(list) {
  const superKey = getSuperAdminKey();
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const k = normalizeUserKey(raw);
    if (!k || k === superKey || seen.has(k)) continue;
    seen.add(k);
    out.push(k);
  }
  return out;
}

export function normalizeUsersWith2fa(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const k = normalizeUserKey(raw);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(k);
  }
  return out;
}

export function isEffectiveAdmin(username, authConfig) {
  const key = normalizeUserKey(username);
  if (!key) return false;
  if (key === getSuperAdminKey()) return true;
  const coAdmins = normalizeCoAdmins(authConfig?.coAdmins);
  return coAdmins.includes(key);
}

export function defaultAuthConfig() {
  return {
    v: 1,
    coAdmins: [],
    usersWith2fa: [],
    inviteCodeHash: "",
    inviteCodeEnc: "",
    inviteRequired: true,
    liveDiceTopic: "",
    liveRelayEnabled: true,
    legacyAdminMigrated: false,
    updatedAtMs: 0
  };
}

export class SessionStoreUnavailableError extends Error {
  constructor(message = "Auth-Speicher vorübergehend nicht erreichbar.", cause = null) {
    super(message);
    this.name = "SessionStoreUnavailableError";
    this.status = 503;
    this.transient = true;
    if (cause) this.cause = cause;
  }
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getJsonWithRetry(store, key, retries = 1) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await store.get(key, { type: "json" });
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await sleepMs(80);
      }
    }
  }
  throw lastErr;
}

export async function loadAuthConfig(authStore, { throwOnError = false } = {}) {
  const store = authStore || getAuthStore();
  try {
    const raw = await getJsonWithRetry(store, AUTH_CONFIG_KEY, 1);
    if (raw && typeof raw === "object") {
      return {
        ...defaultAuthConfig(),
        ...raw,
        coAdmins: normalizeCoAdmins(raw.coAdmins),
        usersWith2fa: normalizeUsersWith2fa(raw.usersWith2fa),
        inviteRequired: raw.inviteRequired !== false,
        liveDiceTopic: String(raw.liveDiceTopic || "").trim(),
        liveRelayEnabled: raw.liveRelayEnabled !== false
      };
    }
  } catch (err) {
    console.warn("Auth-Konfiguration lesen fehlgeschlagen:", err);
    if (throwOnError) {
      throw new SessionStoreUnavailableError("Auth-Konfiguration vorübergehend nicht erreichbar.", err);
    }
  }
  return defaultAuthConfig();
}

export async function saveAuthConfig(authStore, cfg) {
  const store = authStore || getAuthStore();
  const next = {
    ...defaultAuthConfig(),
    ...(cfg && typeof cfg === "object" ? cfg : {}),
    coAdmins: normalizeCoAdmins(cfg?.coAdmins),
    usersWith2fa: normalizeUsersWith2fa(cfg?.usersWith2fa),
    inviteRequired: cfg?.inviteRequired !== false,
    liveDiceTopic: String(cfg?.liveDiceTopic || "").trim(),
    liveRelayEnabled: cfg?.liveRelayEnabled !== false,
    updatedAtMs: Date.now()
  };
  await store.setJSON(AUTH_CONFIG_KEY, next);
  return next;
}

export async function ensureLiveDiceTopic(authStore, authConfig = null) {
  const cfg = authConfig || (await loadAuthConfig(authStore));
  if (cfg.liveRelayEnabled === false) return cfg;
  if (isValidLiveDiceTopic(cfg.liveDiceTopic)) return cfg;
  return await saveAuthConfig(authStore, {
    ...cfg,
    liveDiceTopic: generateLiveDiceTopic()
  });
}

export async function loadAuthUser(authStore, username, { throwOnError = false } = {}) {
  const key = normalizeUserKey(username);
  if (!key) return null;
  const store = authStore || getAuthStore();
  try {
    const doc = await getJsonWithRetry(store, authUserBlobKey(key), 1);
    if (!doc || typeof doc !== "object") return null;
    return doc;
  } catch (err) {
    console.warn("Auth-User lesen fehlgeschlagen:", key, err);
    if (throwOnError) {
      throw new SessionStoreUnavailableError("Auth-Speicher vorübergehend nicht erreichbar.", err);
    }
    return null;
  }
}

export async function saveAuthUser(authStore, userDoc) {
  const key = normalizeUserKey(userDoc?.userKey || userDoc?.username);
  if (!key) throw new Error("Ungültiger Benutzername.");
  const store = authStore || getAuthStore();
  const next = {
    ...userDoc,
    userKey: key,
    username: String(userDoc?.username || key).trim()
  };
  await store.setJSON(authUserBlobKey(key), next);
  return next;
}

export async function deleteAuthUser(authStore, username) {
  const key = normalizeUserKey(username);
  if (!key) return false;
  if (isSuperAdmin(key)) {
    throw new Error("Der Super-Admin-Account kann nicht gelöscht werden.");
  }
  const store = authStore || getAuthStore();
  await store.delete(authUserBlobKey(key));
  return true;
}

export async function resolveSession(req, authStore = null) {
  if (!req || !hasAuthSecret()) return null;
  const token = readSessionCookie(req);
  if (!token) return null;
  const payload = verifySessionToken(token, { purpose: "session-hmac" });
  if (!payload) return null;
  const store = authStore || getAuthStore();
  const [userDoc, authConfig] = await Promise.all([
    loadAuthUser(store, payload.userKey, { throwOnError: true }),
    loadAuthConfig(store, { throwOnError: true })
  ]);
  if (!userDoc) return null;
  if (Number(userDoc.sessionVersion || 1) !== Number(payload.sv || 0)) return null;
  if (userDoc.totp?.enabled === true && payload.mfaPassed !== true) return null;
  const userKey = normalizeUserKey(userDoc.userKey || payload.userKey);
  return {
    authenticated: true,
    user: String(userDoc.username || payload.user || userKey).trim(),
    userKey,
    isSuperAdmin: isSuperAdmin(userKey),
    isAdmin: isEffectiveAdmin(userKey, authConfig),
    mfaPassed: Boolean(payload.mfaPassed),
    has2fa: Boolean(userDoc.totp?.enabled),
    backupCodesRemaining: Array.isArray(userDoc.backupCodes) ? userDoc.backupCodes.filter(Boolean).length : 0,
    totpEnabledAtMs: Number(userDoc.totp?.enabledAtMs || 0),
    mustChangePassword: Boolean(userDoc.mustChangePassword),
    sessionVersion: Number(userDoc.sessionVersion || 1),
    persistent: payload.persistent !== false,
    tokenIat: Number(payload.iat || 0),
    tokenExp: Number(payload.exp || 0)
  };
}

import crypto from "node:crypto";
import {
  preflightResponse,
  applyCors,
  json,
  openStore,
  extractOrigin,
  isAllowedOrigin,
  isBetaEnvironment
} from "../lib/shared.mjs";
import {
  hasAuthSecret,
  constantTimeStringEqual,
  legacySimpleHash,
  hashPassword,
  verifyPassword,
  encryptJson,
  decryptJson,
  signSessionToken,
  verifySessionToken,
  DEFAULT_SESSION_TTL_SEC,
  SHORT_SESSION_TTL_SEC,
  SESSION_RENEW_THRESHOLD_SEC,
  DEFAULT_MFA_TRUST_TTL_SEC,
  buildSessionCookie,
  buildClearSessionCookie,
  buildMfaCookie,
  buildClearMfaCookie,
  readMfaCookie,
  buildMfaTrustCookie,
  buildClearMfaTrustCookie,
  readMfaTrustCookie,
  withCookies,
  generateTotpSecret,
  verifyTotp,
  buildOtpAuthUri,
  generateBackupCodes,
  hashBackupCode,
  verifyBackupCode,
  generateTempPassword,
  generateInviteCode,
  hashInviteCode,
  verifyInviteCode,
  hashClientIp,
  computeAccountLockMs,
  checkIpRateLimit,
  recordIpRateLimitFailure
} from "../lib/auth-crypto.mjs";
import {
  getAuthStore,
  normalizeUserKey,
  authUserBlobKey,
  getSuperAdminKey,
  isSuperAdmin,
  normalizeCoAdmins,
  normalizeUsersWith2fa,
  isEffectiveAdmin,
  SessionStoreUnavailableError,
  loadAuthConfig,
  saveAuthConfig,
  loadAuthUser,
  saveAuthUser,
  deleteAuthUser,
  resolveSession,
  isValidLiveDiceTopic,
  generateLiveDiceTopic,
  ensureLiveDiceTopic
} from "../lib/session.mjs";

const REGISTRY_ID = "_lobby_meta_registry_";
const CHARS_STORE_NAME = "scherbensturm-chars";
const AUTH_METHODS = "GET, POST, OPTIONS";
const TOTP_PENDING_TTL_MS = 15 * 60 * 1000;
const RESERVED_USERNAMES = new Set(["__admin__", "admin", "gast", "guest", "system", "root"]);

const jsonResp = (data, status = 200, req = null) => json(data, status, AUTH_METHODS, req);

function getCharStore() {
  return openStore(CHARS_STORE_NAME);
}

function makeDeStamp() {
  try {
    return new Date().toLocaleString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return new Date().toISOString();
  }
}

function validateUsername(raw) {
  const name = String(raw || "").trim();
  if (name.length < 2 || name.length > 40) {
    return { ok: false, error: "Benutzername muss zwischen 2 und 40 Zeichen lang sein." };
  }
  if (/[\x00-\x1F\x7F]/.test(name) || !/[\p{L}\p{N}]/u.test(name)) {
    return { ok: false, error: "Ungültiger Benutzername (keine Steuerzeichen oder reinen Sonderzeichen)." };
  }
  if (name.startsWith("_")) {
    return { ok: false, error: "Benutzername darf nicht mit „_“ beginnen." };
  }
  if (RESERVED_USERNAMES.has(name.toLowerCase())) {
    return { ok: false, error: `Der Benutzername „${name}“ ist reserviert.` };
  }
  return { ok: true, name, userKey: normalizeUserKey(name) };
}

function validatePasswordLength(password) {
  const pw = String(password ?? "");
  if (pw.length < 8) {
    return { ok: false, error: "Das Passwort muss mindestens 8 Zeichen lang sein." };
  }
  if (pw.length > 128) {
    return { ok: false, error: "Das Passwort darf maximal 128 Zeichen lang sein." };
  }
  return { ok: true, password: pw };
}

async function readRegistryBlob(charsStore) {
  try {
    const blob = await charsStore.get(REGISTRY_ID, { type: "json" });
    if (blob && typeof blob === "object") return blob;
  } catch (err) {
    console.warn("[auth] Registry lesen fehlgeschlagen:", err);
  }
  return null;
}

function findRegUserKey(reg, username) {
  const target = normalizeUserKey(username);
  if (!target || !reg?.users || typeof reg.users !== "object") return "";
  for (const key of Object.keys(reg.users)) {
    if (normalizeUserKey(key) === target) return key;
  }
  return "";
}

async function ensureRegistryUserEntry(charsStore, username, { stripLegacyPassHash = false } = {}) {
  const cleanName = String(username || "").trim();
  if (!cleanName) return;
  const blob = (await readRegistryBlob(charsStore)) || {
    charId: REGISTRY_ID,
    profile: { name: "__REGISTRY__" },
    registry: {}
  };
  const reg = blob.registry && typeof blob.registry === "object" ? { ...blob.registry } : {};
  const users = reg.users && typeof reg.users === "object" ? { ...reg.users } : {};
  const existingKey = findRegUserKey(reg, cleanName);
  let dirty = false;

  if (existingKey && users[existingKey] && typeof users[existingKey] === "object" && !users[existingKey]._deleted) {
    if (stripLegacyPassHash && "passHash" in users[existingKey]) {
      const nextRec = { ...users[existingKey] };
      delete nextRec.passHash;
      users[existingKey] = nextRec;
      dirty = true;
    }
  } else {
    users[cleanName] = {
      userId: `usr_${Date.now().toString(36)}${crypto.randomBytes(3).toString("hex")}`,
      createdAt: makeDeStamp(),
      avatar: "",
      nameHistory: []
    };
    dirty = true;
  }

  if (!dirty) return;
  reg.users = users;
  await charsStore.setJSON(REGISTRY_ID, {
    ...blob,
    charId: REGISTRY_ID,
    profile: blob.profile || { name: "__REGISTRY__" },
    registry: reg
  });
}

async function hasAnyAccounts(authStore, charsStore, preloadedRegBlob = undefined) {
  try {
    const listed = await authStore.list({ prefix: "user:" });
    if (Array.isArray(listed?.blobs) && listed.blobs.length > 0) {
      return true;
    }
  } catch (err) {
    console.warn("[auth] Auth-Store list fehlgeschlagen:", err);
  }
  const blob = preloadedRegBlob !== undefined ? preloadedRegBlob : await readRegistryBlob(charsStore);
  const reg = blob?.registry && typeof blob.registry === "object" ? blob.registry : {};
  if (String(reg.adminHash || "").trim()) return true;
  const users = reg.users && typeof reg.users === "object" ? reg.users : {};
  return Object.values(users).some((u) => u && typeof u === "object" && !u._deleted);
}

function decryptInviteCodeSafe(authConfig) {
  if (!authConfig?.inviteCodeEnc) return "";
  try {
    const dec = decryptJson(authConfig.inviteCodeEnc, "invite-enc");
    return typeof dec?.code === "string" ? dec.code : "";
  } catch {
    return "";
  }
}

async function syncUser2faIndex(authStore, userKey, enabled, preloadedConfig = null) {
  const key = normalizeUserKey(userKey);
  const authConfig = preloadedConfig || (await loadAuthConfig(authStore));
  if (!key) return authConfig;
  const current = normalizeUsersWith2fa(authConfig?.usersWith2fa);
  const nextSet = new Set(current);
  const had = nextSet.has(key);
  if (enabled && !had) nextSet.add(key);
  else if (!enabled && had) nextSet.delete(key);
  else return authConfig;
  return await saveAuthConfig(authStore, { ...authConfig, usersWith2fa: [...nextSet] });
}

function buildSessionResponseData(session, authConfig, hasAnyUsers, extra = {}) {
  const base = {
    ok: true,
    configured: true,
    authenticated: Boolean(session?.authenticated),
    user: session?.authenticated ? String(session.user || "") : "",
    userKey: session?.authenticated ? String(session.userKey || "") : "",
    isSuperAdmin: Boolean(session?.authenticated && session.isSuperAdmin),
    isAdmin: Boolean(session?.authenticated && session.isAdmin),
    has2fa: Boolean(session?.authenticated && session.has2fa),
    backupCodesRemaining: session?.authenticated ? Number(session.backupCodesRemaining || 0) : 0,
    totpEnabledAtMs: session?.authenticated ? Number(session.totpEnabledAtMs || 0) : 0,
    mustChangePassword: Boolean(session?.authenticated && session.mustChangePassword),
    superAdminKey: getSuperAdminKey(),
    inviteRequired: authConfig?.inviteRequired !== false,
    hasAnyUsers: Boolean(hasAnyUsers)
  };
  if (session?.authenticated) {
    base.rememberMe = Boolean(session.persistent !== false);
    base.sessionExpiresAtMs = Number(session.tokenExp || 0) * 1000;
    base.deviceTrusted = Boolean(extra.deviceTrusted);
  }
  if (session?.authenticated && !session.mustChangePassword) {
    const relayOn = authConfig?.liveRelayEnabled !== false;
    base.liveRelayEnabled = relayOn;
    base.liveDiceTopic = relayOn && isValidLiveDiceTopic(authConfig?.liveDiceTopic)
      ? String(authConfig.liveDiceTopic)
      : "";
  }
  if (session?.authenticated && session.isAdmin && !session.mustChangePassword) {
    base.coAdmins = normalizeCoAdmins(authConfig?.coAdmins);
    base.usersWith2fa = normalizeUsersWith2fa(authConfig?.usersWith2fa);
    base.hasInviteCode = Boolean(authConfig?.inviteCodeHash);
    base.inviteCode = decryptInviteCodeSafe(authConfig);
  }
  return base;
}

function requirePasswordChangedResponse(session, req) {
  if (session?.mustChangePassword) {
    return jsonResp({
      ok: false,
      error: "Bitte ändere zuerst dein Einmal-Passwort.",
      mustChangePassword: true
    }, 403, req);
  }
  return null;
}

function makeSessionCookie(req, userDoc, { mfaPassed = false, rememberMe = true, nowMs = Date.now() } = {}) {
  const persistent = rememberMe !== false;
  const ttlSec = persistent ? DEFAULT_SESSION_TTL_SEC : SHORT_SESSION_TTL_SEC;
  const token = signSessionToken({
    user: userDoc.username,
    userKey: userDoc.userKey,
    sv: Number(userDoc.sessionVersion || 1),
    mfaPassed: Boolean(mfaPassed),
    persistent,
    purpose: "session-hmac",
    ttlSec,
    nowMs
  });
  return buildSessionCookie(req, token, ttlSec, { sessionOnly: !persistent, nowMs });
}

function makeMfaTrustCookie(req, userDoc, { nowMs = Date.now() } = {}) {
  const token = signSessionToken({
    user: userDoc.username,
    userKey: userDoc.userKey,
    sv: Number(userDoc.sessionVersion || 1),
    mfaPassed: true,
    totpAt: Number(userDoc.totp?.enabledAtMs || 0),
    purpose: "mfa-trust-hmac",
    ttlSec: DEFAULT_MFA_TRUST_TTL_SEC,
    nowMs
  });
  return buildMfaTrustCookie(req, token, DEFAULT_MFA_TRUST_TTL_SEC, { nowMs });
}

function readValidMfaTrust(req, userDoc, nowMs = Date.now()) {
  if (userDoc?.totp?.enabled !== true) return null;
  const enabledAtMs = Number(userDoc.totp?.enabledAtMs || 0);
  if (!enabledAtMs) return null;
  const token = readMfaTrustCookie(req);
  if (!token) return null;
  const payload = verifySessionToken(token, { purpose: "mfa-trust-hmac", nowMs });
  if (!payload) return null;
  const userKey = normalizeUserKey(userDoc.userKey || userDoc.username);
  if (payload.userKey !== userKey) return null;
  if (Number(payload.sv || 0) !== Number(userDoc.sessionVersion || 1)) return null;
  if (Number(payload.totpAt || 0) !== enabledAtMs) return null;
  return payload;
}

function defaultAuthUserDoc(username, passwordHash, extra = {}) {
  const now = Date.now();
  return {
    v: 1,
    username: String(username || "").trim(),
    userKey: normalizeUserKey(username),
    passwordHash,
    role: "user",
    mustChangePassword: false,
    sessionVersion: 1,
    totp: null,
    backupCodes: [],
    failedLogins: 0,
    lockedUntil: 0,
    migratedFromLegacyAt: 0,
    createdAtMs: now,
    updatedAtMs: now,
    ...extra
  };
}

async function handleMe(req, authStore, charsStore) {
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  let [session, authConfig, regBlob] = await Promise.all([
    resolveSession(req, authStore),
    loadAuthConfig(authStore),
    readRegistryBlob(charsStore)
  ]);
  if (session?.authenticated && !session.mustChangePassword) {
    authConfig = await ensureLiveDiceTopic(authStore, authConfig);
  }
  const anyUsers = await hasAnyAccounts(authStore, charsStore, regBlob);
  let trustPayload = null;
  const cookiesToSet = [];
  if (session?.authenticated) {
    if (session.has2fa) {
      const trustUserDoc = {
        username: session.user,
        userKey: session.userKey,
        sessionVersion: session.sessionVersion,
        totp: { enabled: true, enabledAtMs: session.totpEnabledAtMs }
      };
      trustPayload = readValidMfaTrust(req, trustUserDoc, nowMs);
      if (trustPayload && (!trustPayload.iat || nowSec - trustPayload.iat >= SESSION_RENEW_THRESHOLD_SEC)) {
        cookiesToSet.push(makeMfaTrustCookie(req, trustUserDoc, { nowMs }));
      }
    }
    if (session.persistent !== false && (!session.tokenIat || nowSec - session.tokenIat >= SESSION_RENEW_THRESHOLD_SEC)) {
      cookiesToSet.push(makeSessionCookie(req, {
        username: session.user,
        userKey: session.userKey,
        sessionVersion: session.sessionVersion
      }, { mfaPassed: Boolean(session.mfaPassed), rememberMe: true, nowMs }));
    }
  }
  const res = jsonResp(buildSessionResponseData(session, authConfig, anyUsers, { deviceTrusted: Boolean(trustPayload) }), 200, req);
  return cookiesToSet.length ? withCookies(res, cookiesToSet) : res;
}

async function handleLogin(req, body, authStore, charsStore) {
  const usernameRaw = String(body?.username || "").trim();
  const password = String(body?.password ?? "");
  const userKey = normalizeUserKey(usernameRaw);
  if (!userKey || !password) {
    return jsonResp({ ok: false, error: "Bitte Benutzername und Passwort eingeben." }, 400, req);
  }

  const ipHash = hashClientIp(req);
  const ipCheck = await checkIpRateLimit(authStore, "login", ipHash, { max: 20, windowMs: 15 * 60 * 1000 });
  if (!ipCheck.allowed) {
    return jsonResp({
      ok: false,
      error: `Zu viele Anmeldeversuche. Bitte warte ${ipCheck.retryAfterSec} Sekunden.`,
      retryAfterSec: ipCheck.retryAfterSec
    }, 429, req);
  }

  const nowMs = Date.now();
  let [userDoc, authConfig, regBlob] = await Promise.all([
    loadAuthUser(authStore, userKey),
    loadAuthConfig(authStore),
    readRegistryBlob(charsStore)
  ]);
  const reg = regBlob?.registry && typeof regBlob.registry === "object" ? regBlob.registry : {};

  if (userDoc) {
    if (Number(userDoc.lockedUntil || 0) > nowMs) {
      const retryAfterSec = Math.max(1, Math.ceil((Number(userDoc.lockedUntil) - nowMs) / 1000));
      return jsonResp({
        ok: false,
        error: `Account vorübergehend gesperrt. Bitte warte ${retryAfterSec} Sekunden.`,
        retryAfterSec
      }, 429, req);
    }
    const ok = await verifyPassword(password, userDoc.passwordHash);
    if (!ok) {
      const failedLogins = (Number(userDoc.failedLogins) || 0) + 1;
      const lockMs = computeAccountLockMs(failedLogins);
      userDoc = {
        ...userDoc,
        failedLogins,
        lockedUntil: lockMs > 0 ? nowMs + lockMs : 0,
        updatedAtMs: nowMs
      };
      await Promise.all([
        saveAuthUser(authStore, userDoc),
        recordIpRateLimitFailure(authStore, "login", ipHash, { windowMs: 15 * 60 * 1000, nowMs })
      ]);
      if (lockMs > 0) {
        return jsonResp({
          ok: false,
          error: `Zu viele Fehlversuche. Account für ${Math.ceil(lockMs / 1000)} Sekunden gesperrt.`,
          retryAfterSec: Math.ceil(lockMs / 1000)
        }, 429, req);
      }
      return jsonResp({ ok: false, error: "Benutzername oder Passwort ist falsch." }, 401, req);
    }
    if (userDoc.failedLogins || userDoc.lockedUntil) {
      userDoc = { ...userDoc, failedLogins: 0, lockedUntil: 0, updatedAtMs: nowMs };
      await saveAuthUser(authStore, userDoc);
    }
  } else {
    // Zero-Lockout-Auto-Migration für bestehende Legacy-Accounts (und einmalige PIN-Migration nur für Snikkas)
    const regKey = findRegUserKey(reg, userKey);
    const regUser = regKey ? reg.users?.[regKey] : null;
    const activeRegUser = regUser && typeof regUser === "object" && !regUser._deleted ? regUser : null;
    const legacyHash = legacySimpleHash(password);
    const matchesLegacyUserPw = Boolean(
      activeRegUser && activeRegUser.passHash && constantTimeStringEqual(legacyHash, activeRegUser.passHash)
    );
    const matchesLegacyOwnerPin = Boolean(
      isSuperAdmin(userKey) &&
      !authConfig.legacyAdminMigrated &&
      reg.adminHash &&
      constantTimeStringEqual(legacyHash, reg.adminHash)
    );

    if (!matchesLegacyUserPw && !matchesLegacyOwnerPin) {
      await recordIpRateLimitFailure(authStore, "login", ipHash, { windowMs: 15 * 60 * 1000, nowMs });
      return jsonResp({ ok: false, error: "Benutzername oder Passwort ist falsch." }, 401, req);
    }

    const displayName = regKey || (isSuperAdmin(userKey) ? "Snikkas" : usernameRaw);
    const passwordHash = await hashPassword(password);
    userDoc = defaultAuthUserDoc(displayName, passwordHash, {
      migratedFromLegacyAt: nowMs
    });
    await saveAuthUser(authStore, userDoc);
    await ensureRegistryUserEntry(charsStore, displayName, { stripLegacyPassHash: true });
    if (matchesLegacyOwnerPin) {
      authConfig = await saveAuthConfig(authStore, { ...authConfig, legacyAdminMigrated: true });
    }
  }

  const rememberMe = body?.rememberMe !== false;

  if (userDoc.totp?.enabled === true) {
    const validTrust = readValidMfaTrust(req, userDoc, nowMs);
    if (validTrust) {
      const session = {
        authenticated: true,
        user: userDoc.username,
        userKey: userDoc.userKey,
        isSuperAdmin: isSuperAdmin(userDoc.userKey),
        isAdmin: isEffectiveAdmin(userDoc.userKey, authConfig),
        mfaPassed: true,
        has2fa: true,
        backupCodesRemaining: Array.isArray(userDoc.backupCodes) ? userDoc.backupCodes.filter(Boolean).length : 0,
        totpEnabledAtMs: Number(userDoc.totp?.enabledAtMs || 0),
        mustChangePassword: Boolean(userDoc.mustChangePassword),
        sessionVersion: Number(userDoc.sessionVersion || 1),
        persistent: rememberMe,
        tokenExp: Math.floor(nowMs / 1000) + (rememberMe ? DEFAULT_SESSION_TTL_SEC : SHORT_SESSION_TTL_SEC)
      };
      if (!session.mustChangePassword) {
        authConfig = await ensureLiveDiceTopic(authStore, authConfig);
      }
      const res = jsonResp({
        ...buildSessionResponseData(session, authConfig, true, { deviceTrusted: true }),
        trustedDeviceUsed: true
      }, 200, req);
      return withCookies(res, [
        makeSessionCookie(req, userDoc, { mfaPassed: true, rememberMe, nowMs }),
        makeMfaTrustCookie(req, userDoc, { nowMs }),
        buildClearMfaCookie(req)
      ]);
    }
    const mfaToken = signSessionToken({
      user: userDoc.username,
      userKey: userDoc.userKey,
      sv: Number(userDoc.sessionVersion || 1),
      mfaPassed: false,
      persistent: rememberMe,
      purpose: "mfa-hmac",
      ttlSec: 300,
      nowMs
    });
    const res = jsonResp({
      ok: true,
      needs2fa: true,
      user: userDoc.username
    }, 200, req);
    return withCookies(res, [buildMfaCookie(req, mfaToken, 300, { nowMs }), buildClearSessionCookie(req)]);
  }

  const session = {
    authenticated: true,
    user: userDoc.username,
    userKey: userDoc.userKey,
    isSuperAdmin: isSuperAdmin(userDoc.userKey),
    isAdmin: isEffectiveAdmin(userDoc.userKey, authConfig),
    mfaPassed: true,
    has2fa: Boolean(userDoc.totp?.enabled),
    mustChangePassword: Boolean(userDoc.mustChangePassword),
    sessionVersion: Number(userDoc.sessionVersion || 1),
    persistent: rememberMe,
    tokenExp: Math.floor(nowMs / 1000) + (rememberMe ? DEFAULT_SESSION_TTL_SEC : SHORT_SESSION_TTL_SEC)
  };
  if (!session.mustChangePassword) {
    authConfig = await ensureLiveDiceTopic(authStore, authConfig);
  }
  const anyUsers = true;
  const res = jsonResp(buildSessionResponseData(session, authConfig, anyUsers), 200, req);
  return withCookies(res, [makeSessionCookie(req, userDoc, { rememberMe, nowMs }), buildClearMfaCookie(req)]);
}

async function handleRegister(req, body, authStore, charsStore) {
  const ipHash = hashClientIp(req);
  const ipCheck = await checkIpRateLimit(authStore, "register", ipHash, { max: 10, windowMs: 15 * 60 * 1000 });
  if (!ipCheck.allowed) {
    return jsonResp({
      ok: false,
      error: `Zu viele Registrierungsversuche. Bitte warte ${ipCheck.retryAfterSec} Sekunden.`,
      retryAfterSec: ipCheck.retryAfterSec
    }, 429, req);
  }

  const nameCheck = validateUsername(body?.username);
  if (!nameCheck.ok) return jsonResp({ ok: false, error: nameCheck.error }, 400, req);
  const pwCheck = validatePasswordLength(body?.password);
  if (!pwCheck.ok) return jsonResp({ ok: false, error: pwCheck.error }, 400, req);

  let [authConfig, regBlob, existingAuthUser] = await Promise.all([
    loadAuthConfig(authStore),
    readRegistryBlob(charsStore),
    loadAuthUser(authStore, nameCheck.userKey)
  ]);
  const reg = regBlob?.registry && typeof regBlob.registry === "object" ? regBlob.registry : {};
  const anyUsers = await hasAnyAccounts(authStore, charsStore, regBlob);

  if (isSuperAdmin(nameCheck.userKey) && anyUsers) {
    return jsonResp({ ok: false, error: `Der Benutzername „${nameCheck.name}“ ist für den Inhaber reserviert.` }, 403, req);
  }

  if (anyUsers && authConfig.inviteRequired !== false) {
    if (!authConfig.inviteCodeHash) {
      return jsonResp({
        ok: false,
        error: "Registrierung erfordert einen Gruppen-Einladungscode. Bitte zuerst im Admin-Panel einen Code festlegen."
      }, 403, req);
    }
    const inviteOk = verifyInviteCode(body?.inviteCode, authConfig.inviteCodeHash);
    if (!inviteOk) {
      await recordIpRateLimitFailure(authStore, "register", ipHash, { windowMs: 15 * 60 * 1000 });
      return jsonResp({ ok: false, error: "Ungültiger Gruppen-Einladungscode." }, 403, req);
    }
  }

  const regKey = findRegUserKey(reg, nameCheck.userKey);
  const activeRegUser = regKey && reg.users?.[regKey] && !reg.users[regKey]._deleted;
  if (existingAuthUser || activeRegUser) {
    return jsonResp({
      ok: false,
      error: `Der Benutzername „${existingAuthUser?.username || regKey || nameCheck.name}“ ist bereits vergeben.`
    }, 409, req);
  }

  const passwordHash = await hashPassword(pwCheck.password);
  const userDoc = defaultAuthUserDoc(nameCheck.name, passwordHash);
  await saveAuthUser(authStore, userDoc);
  await ensureRegistryUserEntry(charsStore, nameCheck.name, { stripLegacyPassHash: true });
  authConfig = await ensureLiveDiceTopic(authStore, authConfig);

  const session = {
    authenticated: true,
    user: userDoc.username,
    userKey: userDoc.userKey,
    isSuperAdmin: isSuperAdmin(userDoc.userKey),
    isAdmin: isEffectiveAdmin(userDoc.userKey, authConfig),
    mfaPassed: true,
    has2fa: false,
    mustChangePassword: false,
    sessionVersion: 1
  };
  const res = jsonResp(buildSessionResponseData(session, authConfig, true), 201, req);
  return withCookies(res, [makeSessionCookie(req, userDoc), buildClearMfaCookie(req)]);
}

async function handleLogout(req) {
  const res = jsonResp({ ok: true, authenticated: false }, 200, req);
  return withCookies(res, [buildClearSessionCookie(req), buildClearMfaCookie(req)]);
}

async function handleLogoutAll(req, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) {
    return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  }
  const userDoc = await loadAuthUser(authStore, session.userKey);
  if (userDoc) {
    await saveAuthUser(authStore, {
      ...userDoc,
      sessionVersion: (Number(userDoc.sessionVersion) || 1) + 1,
      updatedAtMs: Date.now()
    });
  }
  const res = jsonResp({ ok: true, authenticated: false }, 200, req);
  return withCookies(res, [buildClearSessionCookie(req), buildClearMfaCookie(req), buildClearMfaTrustCookie(req)]);
}

async function handleChangePassword(req, body, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) {
    return jsonResp({ ok: false, error: "Bitte zuerst anmelden." }, 401, req);
  }
  const pwCheck = validatePasswordLength(body?.newPassword);
  if (!pwCheck.ok) return jsonResp({ ok: false, error: pwCheck.error }, 400, req);

  const userDoc = await loadAuthUser(authStore, session.userKey);
  if (!userDoc) {
    return jsonResp({ ok: false, error: "Account nicht gefunden." }, 404, req);
  }
  if (!userDoc.mustChangePassword) {
    const curPw = String(body?.currentPassword ?? "");
    if (!curPw) {
      return jsonResp({ ok: false, error: "Bitte gib dein aktuelles Passwort ein." }, 400, req);
    }
    const ok = await verifyPassword(curPw, userDoc.passwordHash);
    if (!ok) {
      return jsonResp({ ok: false, error: "Das aktuelle Passwort ist falsch." }, 401, req);
    }
  }

  const nextHash = await hashPassword(pwCheck.password);
  const nextDoc = await saveAuthUser(authStore, {
    ...userDoc,
    passwordHash: nextHash,
    mustChangePassword: false,
    sessionVersion: (Number(userDoc.sessionVersion) || 1) + 1,
    failedLogins: 0,
    lockedUntil: 0,
    updatedAtMs: Date.now()
  });

  const authConfig = await ensureLiveDiceTopic(authStore, await loadAuthConfig(authStore));
  const relayOn = authConfig.liveRelayEnabled !== false;
  const res = jsonResp({
    ok: true,
    user: nextDoc.username,
    mustChangePassword: false,
    liveRelayEnabled: relayOn,
    liveDiceTopic: relayOn && isValidLiveDiceTopic(authConfig.liveDiceTopic) ? authConfig.liveDiceTopic : ""
  }, 200, req);
  return withCookies(res, [
    makeSessionCookie(req, nextDoc, { mfaPassed: Boolean(session.mfaPassed), rememberMe: session.persistent !== false }),
    buildClearMfaTrustCookie(req)
  ]);
}

async function handleAdminResetPassword(req, body, authStore, charsStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;
  if (!session.isAdmin) return jsonResp({ ok: false, error: "Nur Admins dürfen Passwörter zurücksetzen." }, 403, req);

  const targetRaw = String(body?.targetUser || "").trim();
  const targetKey = normalizeUserKey(targetRaw);
  if (!targetKey) return jsonResp({ ok: false, error: "Kein Ziel-Account angegeben." }, 400, req);

  if (isSuperAdmin(targetKey)) {
    return jsonResp({ ok: false, error: "Das Passwort des Inhabers kann nicht über die Benutzerverwaltung zurückgesetzt werden." }, 403, req);
  }

  const [authConfig, existingDoc, regBlob] = await Promise.all([
    loadAuthConfig(authStore),
    loadAuthUser(authStore, targetKey),
    readRegistryBlob(charsStore)
  ]);

  if (authConfig.coAdmins.includes(targetKey) && !session.isSuperAdmin) {
    return jsonResp({ ok: false, error: "Nur der Inhaber darf das Passwort eines Co-Admins zurücksetzen." }, 403, req);
  }

  const reg = regBlob?.registry && typeof regBlob.registry === "object" ? regBlob.registry : {};
  const regKey = findRegUserKey(reg, targetKey);
  const activeRegUser = regKey && reg.users?.[regKey] && !reg.users[regKey]._deleted;

  if (!existingDoc && !activeRegUser) {
    return jsonResp({ ok: false, error: `Account „${targetRaw}“ nicht gefunden.` }, 404, req);
  }

  const tempPassword = generateTempPassword(12);
  const passwordHash = await hashPassword(tempPassword);
  const nowMs = Date.now();
  const displayName = existingDoc?.username || regKey || targetRaw;
  const nextDoc = existingDoc
    ? {
        ...existingDoc,
        passwordHash,
        mustChangePassword: true,
        failedLogins: 0,
        lockedUntil: 0,
        sessionVersion: (Number(existingDoc.sessionVersion) || 1) + 1,
        updatedAtMs: nowMs
      }
    : defaultAuthUserDoc(displayName, passwordHash, {
        mustChangePassword: true,
        migratedFromLegacyAt: nowMs
      });

  await saveAuthUser(authStore, nextDoc);
  await ensureRegistryUserEntry(charsStore, displayName, { stripLegacyPassHash: true });

  return jsonResp({
    ok: true,
    targetUser: nextDoc.username,
    tempPassword
  }, 200, req);
}

async function handleSetCoAdmin(req, body, authStore, charsStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;
  if (!session.isSuperAdmin) {
    return jsonResp({ ok: false, error: "Nur der Inhaber (Super-Admin) darf Co-Admins verwalten." }, 403, req);
  }

  const targetRaw = String(body?.targetUser || "").trim();
  const targetKey = normalizeUserKey(targetRaw);
  const enabled = Boolean(body?.enabled);
  if (!targetKey) return jsonResp({ ok: false, error: "Kein Ziel-Account angegeben." }, 400, req);
  if (isSuperAdmin(targetKey)) {
    return jsonResp({ ok: false, error: "Der Inhaber ist immer Super-Admin und kann nicht geändert werden." }, 400, req);
  }

  const [authConfig, existingDoc, regBlob] = await Promise.all([
    loadAuthConfig(authStore),
    loadAuthUser(authStore, targetKey),
    readRegistryBlob(charsStore)
  ]);

  if (enabled) {
    const reg = regBlob?.registry && typeof regBlob.registry === "object" ? regBlob.registry : {};
    const regKey = findRegUserKey(reg, targetKey);
    const activeRegUser = regKey && reg.users?.[regKey] && !reg.users[regKey]._deleted;
    if (!existingDoc && !activeRegUser) {
      return jsonResp({ ok: false, error: `Account „${targetRaw}“ nicht gefunden.` }, 404, req);
    }
  }

  const nextSet = new Set(normalizeCoAdmins(authConfig.coAdmins));
  if (enabled) nextSet.add(targetKey);
  else nextSet.delete(targetKey);
  const saved = await saveAuthConfig(authStore, { ...authConfig, coAdmins: [...nextSet] });
  return jsonResp({ ok: true, coAdmins: saved.coAdmins }, 200, req);
}

async function handleSetInviteCode(req, body, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;
  if (!session.isAdmin) return jsonResp({ ok: false, error: "Nur Admins dürfen den Einladungscode verwalten." }, 403, req);

  const authConfig = await loadAuthConfig(authStore);
  let code = "";
  if (body?.generate === true) {
    code = generateInviteCode();
  } else {
    code = String(body?.inviteCode || "").trim();
    if (code.length < 6 || code.length > 64) {
      return jsonResp({ ok: false, error: "Einladungscode muss zwischen 6 und 64 Zeichen lang sein." }, 400, req);
    }
  }

  await saveAuthConfig(authStore, {
    ...authConfig,
    inviteCodeHash: hashInviteCode(code),
    inviteCodeEnc: encryptJson({ code }, "invite-enc"),
    inviteRequired: true
  });

  return jsonResp({
    ok: true,
    inviteCode: code,
    hasInviteCode: true,
    inviteRequired: true
  }, 200, req);
}

async function handleEmergencyRecovery(req, body, authStore, charsStore) {
  const ipHash = hashClientIp(req);
  const ipCheck = await checkIpRateLimit(authStore, "recovery", ipHash, { max: 5, windowMs: 15 * 60 * 1000 });
  if (!ipCheck.allowed) {
    return jsonResp({
      ok: false,
      error: `Zu viele Wiederherstellungsversuche. Bitte warte ${ipCheck.retryAfterSec} Sekunden.`,
      retryAfterSec: ipCheck.retryAfterSec
    }, 429, req);
  }

  const envCode = String(process.env.ADMIN_RECOVERY_CODE || "").trim();
  if (envCode.length < 20) {
    return jsonResp({
      ok: false,
      error: "Notfall-Wiederherstellung ist nicht aktiviert (ADMIN_RECOVERY_CODE in Netlify nicht gesetzt)."
    }, 403, req);
  }

  const submittedCode = String(body?.recoveryCode || "").trim();
  if (!submittedCode || !constantTimeStringEqual(submittedCode, envCode)) {
    await recordIpRateLimitFailure(authStore, "recovery", ipHash, { windowMs: 15 * 60 * 1000 });
    return jsonResp({ ok: false, error: "Ungültiger Wiederherstellungscode." }, 403, req);
  }

  const pwCheck = validatePasswordLength(body?.newPassword);
  if (!pwCheck.ok) return jsonResp({ ok: false, error: pwCheck.error }, 400, req);

  const superKey = getSuperAdminKey();
  const [existingDoc, authConfig, regBlob] = await Promise.all([
    loadAuthUser(authStore, superKey),
    loadAuthConfig(authStore),
    readRegistryBlob(charsStore)
  ]);
  const reg = regBlob?.registry && typeof regBlob.registry === "object" ? regBlob.registry : {};
  const regKey = findRegUserKey(reg, superKey);
  const displayName = existingDoc?.username || regKey || "Snikkas";
  const passwordHash = await hashPassword(pwCheck.password);
  const nowMs = Date.now();
  const reset2fa = Boolean(body?.reset2fa);

  const nextDoc = existingDoc
    ? {
        ...existingDoc,
        username: displayName,
        userKey: superKey,
        passwordHash,
        mustChangePassword: false,
        failedLogins: 0,
        lockedUntil: 0,
        sessionVersion: (Number(existingDoc.sessionVersion) || 1) + 1,
        ...(reset2fa ? { totp: null, backupCodes: [] } : {}),
        updatedAtMs: nowMs
      }
    : defaultAuthUserDoc(displayName, passwordHash, {
        migratedFromLegacyAt: nowMs
      });

  await saveAuthUser(authStore, nextDoc);
  await ensureRegistryUserEntry(charsStore, displayName, { stripLegacyPassHash: true });
  const nextUsersWith2fa = reset2fa
    ? normalizeUsersWith2fa(authConfig.usersWith2fa).filter((k) => k !== superKey)
    : normalizeUsersWith2fa(authConfig.usersWith2fa);
  const nextCfg = await ensureLiveDiceTopic(authStore, await saveAuthConfig(authStore, {
    ...authConfig,
    legacyAdminMigrated: true,
    usersWith2fa: nextUsersWith2fa
  }));

  const session = {
    authenticated: true,
    user: nextDoc.username,
    userKey: superKey,
    isSuperAdmin: true,
    isAdmin: true,
    mfaPassed: true,
    has2fa: Boolean(nextDoc.totp?.enabled),
    backupCodesRemaining: Array.isArray(nextDoc.backupCodes) ? nextDoc.backupCodes.filter(Boolean).length : 0,
    totpEnabledAtMs: Number(nextDoc.totp?.enabledAtMs || 0),
    mustChangePassword: false,
    sessionVersion: Number(nextDoc.sessionVersion || 1)
  };
  const data = {
    ...buildSessionResponseData(session, nextCfg, true),
    warning: "WICHTIG: Entferne jetzt sofort ADMIN_RECOVERY_CODE in Netlify und löse ein kurzes Redeploy aus!"
  };
  const res = jsonResp(data, 200, req);
  return withCookies(res, [makeSessionCookie(req, nextDoc, { mfaPassed: true }), buildClearMfaCookie(req), buildClearMfaTrustCookie(req)]);
}

async function renameUserInRegistryAndFeedback(charsStore, oldKey, oldDisplayName, newName) {
  if (!charsStore) return;
  const oldLow = normalizeUserKey(oldKey);
  const newLow = normalizeUserKey(newName);
  if (!oldLow || !newLow) return;
  const isOldUser = (v) => normalizeUserKey(v) === oldLow;
  const replaceArr = (arr) => {
    if (!Array.isArray(arr)) return arr;
    const out = [];
    const seen = new Set();
    let changed = false;
    for (const item of arr) {
      const s = String(item || "").trim();
      if (!s) continue;
      const next = isOldUser(s) ? newName : s;
      if (next !== s) changed = true;
      const k = normalizeUserKey(next);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(next);
      }
    }
    return changed ? out : arr;
  };

  try {
    const regBlob = await readRegistryBlob(charsStore);
    if (regBlob && typeof regBlob.registry === "object" && regBlob.registry) {
      const reg = { ...regBlob.registry };
      let dirty = false;
      const users = reg.users && typeof reg.users === "object" ? { ...reg.users } : {};
      const oldRegKey = findRegUserKey(reg, oldLow);
      if (oldRegKey && users[oldRegKey] && typeof users[oldRegKey] === "object" && !users[oldRegKey]._deleted) {
        const prevRec = users[oldRegKey];
        const nextHistory = Array.isArray(prevRec.nameHistory) ? [...prevRec.nameHistory] : [];
        if (oldRegKey !== newName) {
          nextHistory.push({ from: oldRegKey || oldDisplayName, to: newName, at: makeDeStamp(), atMs: Date.now() });
          const nextRec = { ...prevRec, nameHistory: nextHistory };
          if (oldLow === newLow) {
            delete users[oldRegKey];
          } else {
            users[oldRegKey] = { _deleted: true };
          }
          users[newName] = nextRec;
          reg.users = users;
          dirty = true;
        }
      }
      if (reg.claims && typeof reg.claims === "object") {
        const nextClaims = { ...reg.claims };
        let cDirty = false;
        for (const [cid, owner] of Object.entries(nextClaims)) {
          if (isOldUser(owner) && owner !== newName) {
            nextClaims[cid] = newName;
            cDirty = true;
          }
        }
        if (cDirty) {
          reg.claims = nextClaims;
          dirty = true;
        }
      }
      if (Array.isArray(reg.gmUsers)) {
        const nextGms = replaceArr(reg.gmUsers);
        if (nextGms !== reg.gmUsers) {
          reg.gmUsers = nextGms;
          dirty = true;
        }
      }
      if (Array.isArray(reg.campaigns)) {
        let campDirty = false;
        const nextCamps = reg.campaigns.map((c) => {
          if (!c || typeof c !== "object") return c;
          const nextAllowed = replaceArr(c.allowedUsers);
          const nextCampGms = replaceArr(c.gmUsers);
          if (nextAllowed !== c.allowedUsers || nextCampGms !== c.gmUsers) {
            campDirty = true;
            return {
              ...c,
              ...(Array.isArray(c.allowedUsers) ? { allowedUsers: nextAllowed } : {}),
              ...(Array.isArray(c.gmUsers) ? { gmUsers: nextCampGms } : {})
            };
          }
          return c;
        });
        if (campDirty) {
          reg.campaigns = nextCamps;
          dirty = true;
        }
      }
      if (reg.publicNotes && typeof reg.publicNotes === "object") {
        const nextPn = { ...reg.publicNotes };
        let pnDirty = false;
        for (const [cid, pn] of Object.entries(nextPn)) {
          if (pn && typeof pn === "object" && isOldUser(pn.owner) && pn.owner !== newName) {
            nextPn[cid] = { ...pn, owner: newName };
            pnDirty = true;
          }
        }
        if (pnDirty) {
          reg.publicNotes = nextPn;
          dirty = true;
        }
      }
      if (reg.campaignSharedNotes && typeof reg.campaignSharedNotes === "object") {
        const nextCsn = { ...reg.campaignSharedNotes };
        let csnDirty = false;
        for (const [campId, pages] of Object.entries(nextCsn)) {
          if (!Array.isArray(pages)) continue;
          let pDirty = false;
          const nextPages = pages.map((pg) => {
            if (!pg || typeof pg !== "object") return pg;
            const chLast = isOldUser(pg.lastEditor) && pg.lastEditor !== newName;
            const chOrig = isOldUser(pg.originOwner) && pg.originOwner !== newName;
            if (!chLast && !chOrig) return pg;
            pDirty = true;
            return {
              ...pg,
              ...(chLast ? { lastEditor: newName } : {}),
              ...(chOrig ? { originOwner: newName } : {})
            };
          });
          if (pDirty) {
            nextCsn[campId] = nextPages;
            csnDirty = true;
          }
        }
        if (csnDirty) {
          reg.campaignSharedNotes = nextCsn;
          dirty = true;
        }
      }
      if (Array.isArray(reg.diceFeed)) {
        let dfDirty = false;
        const nextFeed = reg.diceFeed.map((r) => {
          if (r && typeof r === "object" && isOldUser(r.playerName) && r.playerName !== newName) {
            dfDirty = true;
            return { ...r, playerName: newName };
          }
          return r;
        });
        if (dfDirty) {
          reg.diceFeed = nextFeed;
          dirty = true;
        }
      }
      if (dirty) {
        await charsStore.setJSON(REGISTRY_ID, {
          ...regBlob,
          charId: REGISTRY_ID,
          profile: regBlob.profile || { name: "__REGISTRY__" },
          registry: reg
        });
      }
    }
  } catch (err) {
    console.warn("[auth] Registry-Rename fehlgeschlagen:", err);
  }

  try {
    const fbDoc = await charsStore.get("_feedback_store_", { type: "json" }).catch(() => null);
    if (fbDoc && typeof fbDoc === "object") {
      const fb = fbDoc.feedback && typeof fbDoc.feedback === "object" ? fbDoc.feedback : fbDoc;
      let fbDirty = false;
      const nextItems = Array.isArray(fb.items)
        ? fb.items.map((it) => {
            if (!it || typeof it !== "object") return it;
            let itDirty = false;
            const nextIt = { ...it };
            if (isOldUser(it.author) && it.author !== newName) {
              nextIt.author = newName;
              itDirty = true;
            }
            if (Array.isArray(it.messages)) {
              let msgDirty = false;
              const nextMsgs = it.messages.map((m) => {
                if (m && typeof m === "object" && !m.isAdmin && isOldUser(m.author) && m.author !== newName) {
                  msgDirty = true;
                  return { ...m, author: newName };
                }
                return m;
              });
              if (msgDirty) {
                nextIt.messages = nextMsgs;
                itDirty = true;
              }
            }
            if (itDirty) {
              fbDirty = true;
              return nextIt;
            }
            return it;
          })
        : fb.items;
      const nextBacklog = Array.isArray(fb.backlog)
        ? fb.backlog.map((b) => {
            if (b && typeof b === "object" && isOldUser(b.author) && b.author !== newName) {
              fbDirty = true;
              return { ...b, author: newName };
            }
            return b;
          })
        : fb.backlog;
      if (fbDirty) {
        const nextFb = { ...fb, items: nextItems, backlog: nextBacklog };
        await charsStore.setJSON("_feedback_store_", fbDoc.feedback ? { ...fbDoc, feedback: nextFb } : nextFb);
      }
    }
  } catch (err) {
    console.warn("[auth] Feedback-Rename fehlgeschlagen:", err);
  }
}

async function handleRenameUser(req, body, authStore, charsStore = null) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;

  const oldRaw = String(body?.oldName || "").trim();
  const oldKey = normalizeUserKey(oldRaw);
  const nameCheck = validateUsername(body?.newName);
  if (!oldKey) return jsonResp({ ok: false, error: "Kein bisheriger Benutzername angegeben." }, 400, req);
  if (!nameCheck.ok) return jsonResp({ ok: false, error: nameCheck.error }, 400, req);

  const isSelf = session.userKey === oldKey;
  if (!isSelf && !session.isAdmin) {
    return jsonResp({ ok: false, error: "Keine Berechtigung zum Umbenennen dieses Accounts." }, 403, req);
  }
  if (isSuperAdmin(oldKey)) {
    if (!session.isSuperAdmin) {
      return jsonResp({ ok: false, error: "Der Inhaber-Account kann nicht von Co-Admins umbenannt werden." }, 403, req);
    }
    if (nameCheck.userKey !== getSuperAdminKey()) {
      return jsonResp({ ok: false, error: "Der Inhaber kann nur die Groß-/Kleinschreibung seines Namens ändern." }, 400, req);
    }
  } else if (isSuperAdmin(nameCheck.userKey)) {
    return jsonResp({ ok: false, error: `Der Benutzername „${nameCheck.name}“ ist reserviert.` }, 403, req);
  }

  const [authConfig, oldDoc, conflictDoc] = await Promise.all([
    loadAuthConfig(authStore),
    loadAuthUser(authStore, oldKey),
    nameCheck.userKey !== oldKey ? loadAuthUser(authStore, nameCheck.userKey) : Promise.resolve(null)
  ]);

  if (authConfig.coAdmins.includes(oldKey) && !isSelf && !session.isSuperAdmin) {
    return jsonResp({ ok: false, error: "Nur der Inhaber darf Co-Admin-Accounts umbenennen." }, 403, req);
  }
  if (conflictDoc) {
    return jsonResp({ ok: false, error: `Der Benutzername „${conflictDoc.username}“ ist bereits vergeben.` }, 409, req);
  }

  if (!oldDoc) {
    return jsonResp({ ok: true, oldName: oldRaw, newName: nameCheck.name, notMigrated: true }, 200, req);
  }

  const nextDoc = {
    ...oldDoc,
    username: nameCheck.name,
    userKey: nameCheck.userKey,
    updatedAtMs: Date.now()
  };
  await saveAuthUser(authStore, nextDoc);
  if (nameCheck.userKey !== oldKey) {
    await authStore.delete(authUserBlobKey(oldKey));
    const hasCo = authConfig.coAdmins.includes(oldKey);
    const has2faIdx = normalizeUsersWith2fa(authConfig.usersWith2fa).includes(oldKey);
    if (hasCo || has2faIdx) {
      const nextCo = hasCo
        ? authConfig.coAdmins.map((k) => (k === oldKey ? nameCheck.userKey : k))
        : authConfig.coAdmins;
      const next2fa = has2faIdx
        ? normalizeUsersWith2fa(authConfig.usersWith2fa).map((k) => (k === oldKey ? nameCheck.userKey : k))
        : authConfig.usersWith2fa;
      await saveAuthConfig(authStore, { ...authConfig, coAdmins: nextCo, usersWith2fa: next2fa });
    }
  }
  await renameUserInRegistryAndFeedback(charsStore, oldKey, oldDoc.username, nameCheck.name);

  const res = jsonResp({ ok: true, oldName: oldDoc.username, newName: nextDoc.username }, 200, req);
  if (isSelf) {
    const cookies = [
      makeSessionCookie(req, nextDoc, { mfaPassed: Boolean(session.mfaPassed), rememberMe: session.persistent !== false })
    ];
    if (readValidMfaTrust(req, oldDoc)) {
      cookies.push(makeMfaTrustCookie(req, nextDoc));
    }
    return withCookies(res, cookies);
  }
  return res;
}

async function handleAdminDeleteUser(req, body, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;
  if (!session.isAdmin) return jsonResp({ ok: false, error: "Nur Admins dürfen Accounts entfernen." }, 403, req);

  const targetRaw = String(body?.targetUser || "").trim();
  const targetKey = normalizeUserKey(targetRaw);
  if (!targetKey) return jsonResp({ ok: false, error: "Kein Ziel-Account angegeben." }, 400, req);

  if (isSuperAdmin(targetKey)) {
    return jsonResp({ ok: false, error: "Der Inhaber-Account kann nicht gelöscht werden." }, 403, req);
  }

  const authConfig = await loadAuthConfig(authStore);
  if (authConfig.coAdmins.includes(targetKey) && !session.isSuperAdmin) {
    return jsonResp({ ok: false, error: "Nur der Inhaber darf Co-Admins entfernen." }, 403, req);
  }

  await deleteAuthUser(authStore, targetKey);
  let nextCo = authConfig.coAdmins;
  const cur2fa = normalizeUsersWith2fa(authConfig.usersWith2fa);
  const hadCo = authConfig.coAdmins.includes(targetKey);
  const had2fa = cur2fa.includes(targetKey);
  let next2fa = cur2fa;
  if (hadCo || had2fa) {
    const saved = await saveAuthConfig(authStore, {
      ...authConfig,
      coAdmins: hadCo ? authConfig.coAdmins.filter((k) => k !== targetKey) : authConfig.coAdmins,
      usersWith2fa: had2fa ? cur2fa.filter((k) => k !== targetKey) : cur2fa
    });
    nextCo = saved.coAdmins;
    next2fa = saved.usersWith2fa;
  }

  const res = jsonResp({ ok: true, deleted: targetKey, coAdmins: nextCo, usersWith2fa: next2fa }, 200, req);
  if (session.userKey === targetKey) {
    return withCookies(res, [buildClearSessionCookie(req), buildClearMfaCookie(req), buildClearMfaTrustCookie(req)]);
  }
  return res;
}

async function handleTotpSetupStart(req, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;

  const userDoc = await loadAuthUser(authStore, session.userKey);
  if (!userDoc) return jsonResp({ ok: false, error: "Account nicht gefunden." }, 404, req);
  if (userDoc.mustChangePassword) {
    return jsonResp({ ok: false, error: "Bitte ändere zuerst dein Einmal-Passwort." }, 403, req);
  }
  if (userDoc.totp?.enabled === true) {
    return jsonResp({ ok: false, error: "2FA ist für diesen Account bereits aktiviert." }, 409, req);
  }

  const secret = generateTotpSecret(20);
  const nowMs = Date.now();
  const pendingSecretEnc = encryptJson({ secret, createdAtMs: nowMs }, "totp-pending-enc");

  await saveAuthUser(authStore, {
    ...userDoc,
    totp: {
      enabled: false,
      secretEnc: "",
      pendingSecretEnc,
      pendingCreatedAtMs: nowMs,
      lastTotpStep: -1,
      enabledAtMs: 0
    },
    updatedAtMs: nowMs
  });

  const issuer = isBetaEnvironment(req) ? "Scherbensturm Beta" : "Scherbensturm";
  const otpauthUri = buildOtpAuthUri(userDoc.username, secret, issuer);
  return jsonResp({
    ok: true,
    secret,
    otpauthUri,
    issuer,
    account: userDoc.username,
    expiresInSec: Math.floor(TOTP_PENDING_TTL_MS / 1000)
  }, 200, req);
}

async function handleTotpSetupConfirm(req, body, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;

  const ipHash = hashClientIp(req);
  const ipCheck = await checkIpRateLimit(authStore, "totp_setup", ipHash, { max: 10, windowMs: 15 * 60 * 1000 });
  if (!ipCheck.allowed) {
    return jsonResp({
      ok: false,
      error: `Zu viele Versuche. Bitte warte ${ipCheck.retryAfterSec} Sekunden.`,
      retryAfterSec: ipCheck.retryAfterSec
    }, 429, req);
  }

  const userDoc = await loadAuthUser(authStore, session.userKey);
  if (!userDoc) return jsonResp({ ok: false, error: "Account nicht gefunden." }, 404, req);
  if (userDoc.totp?.enabled === true) {
    return jsonResp({ ok: false, error: "2FA ist für diesen Account bereits aktiviert." }, 409, req);
  }
  if (!userDoc.totp?.pendingSecretEnc) {
    return jsonResp({ ok: false, error: "Keine laufende 2FA-Einrichtung gefunden. Bitte starte sie erneut." }, 400, req);
  }

  const nowMs = Date.now();
  const createdAtMs = Number(userDoc.totp.pendingCreatedAtMs || 0);
  if (!createdAtMs || nowMs - createdAtMs > TOTP_PENDING_TTL_MS) {
    return jsonResp({ ok: false, error: "Die 2FA-Einrichtung ist abgelaufen. Bitte starte sie erneut." }, 400, req);
  }

  let pending;
  try {
    pending = decryptJson(userDoc.totp.pendingSecretEnc, "totp-pending-enc");
  } catch {
    return jsonResp({ ok: false, error: "Die 2FA-Einrichtung ist ungültig. Bitte starte sie erneut." }, 400, req);
  }
  if (!pending?.secret) {
    return jsonResp({ ok: false, error: "Die 2FA-Einrichtung ist unvollständig. Bitte starte sie erneut." }, 400, req);
  }

  const cleanCode = String(body?.code || "").replace(/[\s-]+/g, "");
  const v = verifyTotp(pending.secret, cleanCode, { nowMs, window: 1, lastUsedStep: -1 });
  if (!v.ok) {
    await recordIpRateLimitFailure(authStore, "totp_setup", ipHash, { windowMs: 15 * 60 * 1000, nowMs });
    return jsonResp({
      ok: false,
      error: "Der 6-stellige Code ist ungültig. Prüfe die Uhrzeit deines Geräts und versuche es erneut."
    }, 400, req);
  }

  const backupCodes = generateBackupCodes(8);
  const backupHashes = backupCodes.map((c) => hashBackupCode(c));
  const secretEnc = encryptJson({ secret: pending.secret }, "totp-enc");
  const nextSessionVersion = (Number(userDoc.sessionVersion) || 1) + 1;

  const nextDoc = await saveAuthUser(authStore, {
    ...userDoc,
    totp: {
      enabled: true,
      secretEnc,
      pendingSecretEnc: "",
      pendingCreatedAtMs: 0,
      lastTotpStep: v.step,
      enabledAtMs: nowMs
    },
    backupCodes: backupHashes,
    sessionVersion: nextSessionVersion,
    updatedAtMs: nowMs
  });

  const nextCfg = await syncUser2faIndex(authStore, nextDoc.userKey, true);
  const payload = {
    ok: true,
    has2fa: true,
    backupCodes,
    backupCodesRemaining: backupHashes.length,
    totpEnabledAtMs: nowMs,
    ...(session.isAdmin ? { usersWith2fa: nextCfg.usersWith2fa } : {})
  };
  const res = jsonResp(payload, 200, req);
  return withCookies(res, [
    makeSessionCookie(req, nextDoc, { mfaPassed: true, rememberMe: session.persistent !== false, nowMs }),
    buildClearMfaCookie(req)
  ]);
}

async function handleVerify2fa(req, body, authStore) {
  const ipHash = hashClientIp(req);
  const nowMs = Date.now();
  const ipCheck = await checkIpRateLimit(authStore, "mfa", ipHash, { max: 10, windowMs: 15 * 60 * 1000, nowMs });
  if (!ipCheck.allowed) {
    return jsonResp({
      ok: false,
      error: `Zu viele 2FA-Versuche. Bitte warte ${ipCheck.retryAfterSec} Sekunden.`,
      retryAfterSec: ipCheck.retryAfterSec
    }, 429, req);
  }

  const mfaToken = readMfaCookie(req);
  if (!mfaToken) {
    return jsonResp({
      ok: false,
      mfaExpired: true,
      error: "Keine offene 2FA-Anmeldung vorhanden oder abgelaufen. Bitte melde dich erneut an."
    }, 401, req);
  }

  const payload = verifySessionToken(mfaToken, { purpose: "mfa-hmac", nowMs });
  if (!payload) {
    const res = jsonResp({
      ok: false,
      mfaExpired: true,
      error: "Die 2FA-Anmeldung ist abgelaufen. Bitte melde dich erneut an."
    }, 401, req);
    return withCookies(res, [buildClearMfaCookie(req)]);
  }

  const [userDoc, authConfig] = await Promise.all([
    loadAuthUser(authStore, payload.userKey),
    loadAuthConfig(authStore)
  ]);

  if (!userDoc || Number(userDoc.sessionVersion || 1) !== Number(payload.sv || 0)) {
    const res = jsonResp({
      ok: false,
      mfaExpired: true,
      error: "Die 2FA-Anmeldung ist nicht mehr gültig. Bitte melde dich erneut an."
    }, 401, req);
    return withCookies(res, [buildClearMfaCookie(req)]);
  }

  if (Number(userDoc.lockedUntil || 0) > nowMs) {
    const retryAfterSec = Math.max(1, Math.ceil((Number(userDoc.lockedUntil) - nowMs) / 1000));
    const res = jsonResp({
      ok: false,
      mfaExpired: true,
      error: `Account vorübergehend gesperrt. Bitte warte ${retryAfterSec} Sekunden.`,
      retryAfterSec
    }, 429, req);
    return withCookies(res, [buildClearMfaCookie(req)]);
  }

  if (userDoc.totp?.enabled !== true || !userDoc.totp?.secretEnc) {
    const res = jsonResp({
      ok: false,
      mfaExpired: true,
      error: "2FA ist für diesen Account nicht mehr aktiv. Bitte melde dich erneut an."
    }, 400, req);
    return withCookies(res, [buildClearMfaCookie(req)]);
  }

  const rawCode = String(body?.code || "").trim();
  if (!rawCode) {
    return jsonResp({
      ok: false,
      error: "Bitte gib den 6-stelligen Authenticator-Code oder einen Backup-Code ein."
    }, 400, req);
  }

  const digitsOnly = rawCode.replace(/[\s-]+/g, "");
  let totpRes = { ok: false };
  if (/^\d{6}$/.test(digitsOnly)) {
    try {
      const dec = decryptJson(userDoc.totp.secretEnc, "totp-enc");
      if (dec?.secret) {
        totpRes = verifyTotp(dec.secret, digitsOnly, {
          nowMs,
          window: 1,
          lastUsedStep: Number(userDoc.totp.lastTotpStep ?? -1)
        });
      }
    } catch {
      totpRes = { ok: false };
    }
  }

  let backupIdx = -1;
  if (!totpRes.ok) {
    backupIdx = verifyBackupCode(rawCode, userDoc.backupCodes);
  }

  if (!totpRes.ok && backupIdx < 0) {
    const failedLogins = (Number(userDoc.failedLogins) || 0) + 1;
    const lockMs = computeAccountLockMs(failedLogins);
    await Promise.all([
      saveAuthUser(authStore, {
        ...userDoc,
        failedLogins,
        lockedUntil: lockMs > 0 ? nowMs + lockMs : 0,
        updatedAtMs: nowMs
      }),
      recordIpRateLimitFailure(authStore, "mfa", ipHash, { windowMs: 15 * 60 * 1000, nowMs })
    ]);
    if (lockMs > 0) {
      const retryAfterSec = Math.ceil(lockMs / 1000);
      const res = jsonResp({
        ok: false,
        mfaExpired: true,
        error: `Zu viele Fehlversuche. Account für ${retryAfterSec} Sekunden gesperrt.`,
        retryAfterSec
      }, 429, req);
      return withCookies(res, [buildClearMfaCookie(req)]);
    }
    return jsonResp({
      ok: false,
      error: "Ungültiger 2FA- oder Backup-Code. Ein Code kann nur einmal verwendet werden."
    }, 401, req);
  }

  let nextTotp = userDoc.totp;
  let nextBackups = Array.isArray(userDoc.backupCodes) ? userDoc.backupCodes.filter(Boolean) : [];
  let usedBackupCode = false;
  if (totpRes.ok) {
    nextTotp = { ...userDoc.totp, lastTotpStep: totpRes.step };
  } else {
    nextBackups = [...userDoc.backupCodes];
    nextBackups.splice(backupIdx, 1);
    nextBackups = nextBackups.filter(Boolean);
    usedBackupCode = true;
  }

  const nextDoc = await saveAuthUser(authStore, {
    ...userDoc,
    totp: nextTotp,
    backupCodes: nextBackups,
    failedLogins: 0,
    lockedUntil: 0,
    updatedAtMs: nowMs
  });

  const rememberMe = payload.persistent !== false;
  const trustDevice = body?.trustDevice === true && !nextDoc.mustChangePassword;
  const session = {
    authenticated: true,
    user: nextDoc.username,
    userKey: nextDoc.userKey,
    isSuperAdmin: isSuperAdmin(nextDoc.userKey),
    isAdmin: isEffectiveAdmin(nextDoc.userKey, authConfig),
    mfaPassed: true,
    has2fa: true,
    backupCodesRemaining: nextBackups.length,
    totpEnabledAtMs: Number(nextTotp.enabledAtMs || 0),
    mustChangePassword: Boolean(nextDoc.mustChangePassword),
    sessionVersion: Number(nextDoc.sessionVersion || 1),
    persistent: rememberMe,
    tokenExp: Math.floor(nowMs / 1000) + (rememberMe ? DEFAULT_SESSION_TTL_SEC : SHORT_SESSION_TTL_SEC)
  };
  const effCfg = !session.mustChangePassword
    ? await ensureLiveDiceTopic(authStore, authConfig)
    : authConfig;
  const res = jsonResp({
    ...buildSessionResponseData(session, effCfg, true, { deviceTrusted: trustDevice }),
    usedBackupCode
  }, 200, req);
  const cookies = [
    makeSessionCookie(req, nextDoc, { mfaPassed: true, rememberMe, nowMs }),
    buildClearMfaCookie(req)
  ];
  if (trustDevice) {
    cookies.push(makeMfaTrustCookie(req, nextDoc, { nowMs }));
  }
  return withCookies(res, cookies);
}

async function handleTotpDisable(req, body, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;

  const ipHash = hashClientIp(req);
  const nowMs = Date.now();
  const ipCheck = await checkIpRateLimit(authStore, "mfa_manage", ipHash, { max: 10, windowMs: 15 * 60 * 1000, nowMs });
  if (!ipCheck.allowed) {
    return jsonResp({
      ok: false,
      error: `Zu viele Versuche. Bitte warte ${ipCheck.retryAfterSec} Sekunden.`,
      retryAfterSec: ipCheck.retryAfterSec
    }, 429, req);
  }

  const userDoc = await loadAuthUser(authStore, session.userKey);
  if (!userDoc) return jsonResp({ ok: false, error: "Account nicht gefunden." }, 404, req);
  if (userDoc.totp?.enabled !== true) {
    return jsonResp({ ok: false, error: "2FA ist für diesen Account nicht aktiviert." }, 400, req);
  }

  const password = String(body?.password ?? "");
  const rawCode = String(body?.code || "").trim();
  if (!password || !rawCode) {
    return jsonResp({ ok: false, error: "Bitte Passwort und einen gültigen 2FA- oder Backup-Code eingeben." }, 400, req);
  }

  const pwOk = await verifyPassword(password, userDoc.passwordHash);
  if (!pwOk) {
    await recordIpRateLimitFailure(authStore, "mfa_manage", ipHash, { windowMs: 15 * 60 * 1000, nowMs });
    return jsonResp({ ok: false, error: "Das Passwort ist falsch." }, 401, req);
  }

  const digitsOnly = rawCode.replace(/[\s-]+/g, "");
  let totpRes = { ok: false };
  if (/^\d{6}$/.test(digitsOnly) && userDoc.totp.secretEnc) {
    try {
      const dec = decryptJson(userDoc.totp.secretEnc, "totp-enc");
      if (dec?.secret) {
        totpRes = verifyTotp(dec.secret, digitsOnly, {
          nowMs,
          window: 1,
          lastUsedStep: Number(userDoc.totp.lastTotpStep ?? -1)
        });
      }
    } catch {
      totpRes = { ok: false };
    }
  }
  const backupIdx = totpRes.ok ? -1 : verifyBackupCode(rawCode, userDoc.backupCodes);
  if (!totpRes.ok && backupIdx < 0) {
    await recordIpRateLimitFailure(authStore, "mfa_manage", ipHash, { windowMs: 15 * 60 * 1000, nowMs });
    return jsonResp({ ok: false, error: "Ungültiger 2FA- oder Backup-Code." }, 401, req);
  }

  const nextDoc = await saveAuthUser(authStore, {
    ...userDoc,
    totp: null,
    backupCodes: [],
    sessionVersion: (Number(userDoc.sessionVersion) || 1) + 1,
    updatedAtMs: nowMs
  });
  const nextCfg = await syncUser2faIndex(authStore, nextDoc.userKey, false);

  const res = jsonResp({
    ok: true,
    has2fa: false,
    backupCodesRemaining: 0,
    totpEnabledAtMs: 0,
    ...(session.isAdmin ? { usersWith2fa: nextCfg.usersWith2fa } : {})
  }, 200, req);
  return withCookies(res, [
    makeSessionCookie(req, nextDoc, { mfaPassed: false, rememberMe: session.persistent !== false, nowMs }),
    buildClearMfaCookie(req),
    buildClearMfaTrustCookie(req)
  ]);
}

async function handleRegenerateBackupCodes(req, body, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;

  const ipHash = hashClientIp(req);
  const nowMs = Date.now();
  const ipCheck = await checkIpRateLimit(authStore, "mfa_manage", ipHash, { max: 10, windowMs: 15 * 60 * 1000, nowMs });
  if (!ipCheck.allowed) {
    return jsonResp({
      ok: false,
      error: `Zu viele Versuche. Bitte warte ${ipCheck.retryAfterSec} Sekunden.`,
      retryAfterSec: ipCheck.retryAfterSec
    }, 429, req);
  }

  const userDoc = await loadAuthUser(authStore, session.userKey);
  if (!userDoc) return jsonResp({ ok: false, error: "Account nicht gefunden." }, 404, req);
  if (userDoc.totp?.enabled !== true || !userDoc.totp?.secretEnc) {
    return jsonResp({ ok: false, error: "2FA ist für diesen Account nicht aktiviert." }, 400, req);
  }

  const password = String(body?.password ?? "");
  const digitsOnly = String(body?.code || "").replace(/[\s-]+/g, "");
  if (!password || !digitsOnly) {
    return jsonResp({ ok: false, error: "Bitte Passwort und den 6-stelligen Authenticator-Code eingeben." }, 400, req);
  }

  const pwOk = await verifyPassword(password, userDoc.passwordHash);
  if (!pwOk) {
    await recordIpRateLimitFailure(authStore, "mfa_manage", ipHash, { windowMs: 15 * 60 * 1000, nowMs });
    return jsonResp({ ok: false, error: "Das Passwort ist falsch." }, 401, req);
  }

  let totpRes = { ok: false };
  if (/^\d{6}$/.test(digitsOnly)) {
    try {
      const dec = decryptJson(userDoc.totp.secretEnc, "totp-enc");
      if (dec?.secret) {
        totpRes = verifyTotp(dec.secret, digitsOnly, {
          nowMs,
          window: 1,
          lastUsedStep: Number(userDoc.totp.lastTotpStep ?? -1)
        });
      }
    } catch {
      totpRes = { ok: false };
    }
  }
  if (!totpRes.ok) {
    await recordIpRateLimitFailure(authStore, "mfa_manage", ipHash, { windowMs: 15 * 60 * 1000, nowMs });
    return jsonResp({ ok: false, error: "Ungültiger 6-stelliger Authenticator-Code." }, 401, req);
  }

  const backupCodes = generateBackupCodes(8);
  const backupHashes = backupCodes.map((c) => hashBackupCode(c));
  await saveAuthUser(authStore, {
    ...userDoc,
    totp: { ...userDoc.totp, lastTotpStep: totpRes.step },
    backupCodes: backupHashes,
    updatedAtMs: nowMs
  });

  return jsonResp({
    ok: true,
    backupCodes,
    backupCodesRemaining: backupHashes.length
  }, 200, req);
}

async function handleAdminReset2fa(req, body, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;
  if (!session.isAdmin) return jsonResp({ ok: false, error: "Nur Admins dürfen 2FA zurücksetzen." }, 403, req);

  const targetRaw = String(body?.targetUser || "").trim();
  const targetKey = normalizeUserKey(targetRaw);
  if (!targetKey) return jsonResp({ ok: false, error: "Kein Ziel-Account angegeben." }, 400, req);

  if (isSuperAdmin(targetKey)) {
    return jsonResp({ ok: false, error: "Die 2FA des Inhabers kann nicht über die Benutzerverwaltung zurückgesetzt werden." }, 403, req);
  }

  const [authConfig, existingDoc] = await Promise.all([
    loadAuthConfig(authStore),
    loadAuthUser(authStore, targetKey)
  ]);

  if (authConfig.coAdmins.includes(targetKey) && !session.isSuperAdmin) {
    return jsonResp({ ok: false, error: "Nur der Inhaber darf die 2FA eines Co-Admins zurücksetzen." }, 403, req);
  }
  if (!existingDoc) {
    return jsonResp({ ok: false, error: `Account „${targetRaw}“ nicht gefunden.` }, 404, req);
  }
  if (existingDoc.totp?.enabled !== true) {
    return jsonResp({ ok: false, error: `Für „${existingDoc.username}“ ist derzeit keine 2FA aktiviert.` }, 400, req);
  }

  await saveAuthUser(authStore, {
    ...existingDoc,
    totp: null,
    backupCodes: [],
    sessionVersion: (Number(existingDoc.sessionVersion) || 1) + 1,
    updatedAtMs: Date.now()
  });
  const nextCfg = await syncUser2faIndex(authStore, targetKey, false, authConfig);

  return jsonResp({
    ok: true,
    targetUser: existingDoc.username,
    has2fa: false,
    usersWith2fa: nextCfg.usersWith2fa
  }, 200, req);
}

async function handleSetLiveRelay(req, body, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
  const pwBlocked = requirePasswordChangedResponse(session, req);
  if (pwBlocked) return pwBlocked;
  if (!session.isAdmin) {
    return jsonResp({ ok: false, error: "Nur Admins dürfen das Echtzeit-Relay verwalten." }, 403, req);
  }

  const authConfig = await loadAuthConfig(authStore);
  const wantRotate = body?.rotate === true;
  const hasEnabledFlag = typeof body?.enabled === "boolean";
  if (!wantRotate && !hasEnabledFlag) {
    return jsonResp({ ok: false, error: "Keine Änderung für das Echtzeit-Relay angegeben." }, 400, req);
  }

  const nextEnabled = hasEnabledFlag ? body.enabled : authConfig.liveRelayEnabled !== false;
  let nextTopic = String(authConfig.liveDiceTopic || "").trim();
  if (wantRotate || (nextEnabled && !isValidLiveDiceTopic(nextTopic))) {
    nextTopic = generateLiveDiceTopic();
  }

  const nextCfg = await saveAuthConfig(authStore, {
    ...authConfig,
    liveRelayEnabled: nextEnabled,
    liveDiceTopic: nextTopic
  });

  return jsonResp({
    ok: true,
    liveRelayEnabled: nextCfg.liveRelayEnabled !== false,
    liveDiceTopic: nextCfg.liveRelayEnabled !== false ? nextCfg.liveDiceTopic : "",
    rotated: wantRotate
  }, 200, req);
}

async function handleAuthRequest(req) {
  if (req.method === "OPTIONS") {
    return preflightResponse(AUTH_METHODS, req);
  }

  if (req.method === "POST") {
    const origin = extractOrigin(req);
    if (origin && !isAllowedOrigin(origin)) {
      return jsonResp({ ok: false, error: "Origin nicht erlaubt." }, 403, req);
    }
  }

  if (!hasAuthSecret()) {
    return jsonResp({
      ok: false,
      configured: false,
      error: "Server-Konfiguration unvollständig: AUTH_SECRET fehlt in den Netlify-Umgebungsvariablen."
    }, 503, req);
  }

  try {
    const authStore = getAuthStore();
    const charsStore = getCharStore();

    if (req.method === "GET") {
      return await handleMe(req, authStore, charsStore);
    }

    if (req.method !== "POST") {
      return jsonResp({ ok: false, error: "Methode nicht erlaubt." }, 405, req);
    }

    let body = null;
    try {
      body = await req.json();
    } catch {
      return jsonResp({ ok: false, error: "Ungültiges JSON in der Anfrage." }, 400, req);
    }

    const action = String(body?.action || "").trim();
    if (action === "me") return await handleMe(req, authStore, charsStore);
    if (action === "login") return await handleLogin(req, body, authStore, charsStore);
    if (action === "register") return await handleRegister(req, body, authStore, charsStore);
    if (action === "logout") return await handleLogout(req);
    if (action === "logoutAll") return await handleLogoutAll(req, authStore);
    if (action === "changePassword") return await handleChangePassword(req, body, authStore);
    if (action === "adminResetPassword") return await handleAdminResetPassword(req, body, authStore, charsStore);
    if (action === "setCoAdmin") return await handleSetCoAdmin(req, body, authStore, charsStore);
    if (action === "setInviteCode") return await handleSetInviteCode(req, body, authStore);
    if (action === "setLiveRelay") return await handleSetLiveRelay(req, body, authStore);
    if (action === "emergencyRecovery") return await handleEmergencyRecovery(req, body, authStore, charsStore);
    if (action === "renameUser") return await handleRenameUser(req, body, authStore, charsStore);
    if (action === "adminDeleteUser") return await handleAdminDeleteUser(req, body, authStore);
    if (action === "totpSetupStart") return await handleTotpSetupStart(req, authStore);
    if (action === "totpSetupConfirm") return await handleTotpSetupConfirm(req, body, authStore);
    if (action === "verify2fa") return await handleVerify2fa(req, body, authStore);
    if (action === "totpDisable") return await handleTotpDisable(req, body, authStore);
    if (action === "regenerateBackupCodes") return await handleRegenerateBackupCodes(req, body, authStore);
    if (action === "adminReset2fa") return await handleAdminReset2fa(req, body, authStore);

    return jsonResp({ ok: false, error: "Unbekannte Auth-Aktion." }, 400, req);
  } catch (err) {
    if (err instanceof SessionStoreUnavailableError || err?.status === 503) {
      console.warn("[auth] Sitzungsprüfung vorübergehend nicht erreichbar:", err?.message || err);
      return jsonResp({
        ok: false,
        transient: true,
        error: "Sitzungsprüfung vorübergehend nicht erreichbar. Bitte kurz erneut versuchen."
      }, 503, req);
    }
    console.error("[auth] Unerwarteter Fehler:", err);
    return jsonResp({ ok: false, error: "Interner Serverfehler." }, 500, req);
  }
}

export default async (req) => {
  if (req.method === "OPTIONS") {
    return preflightResponse(AUTH_METHODS, req);
  }
  const res = await handleAuthRequest(req);
  return applyCors(res, AUTH_METHODS, req);
};

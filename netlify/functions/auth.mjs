import crypto from "node:crypto";
import {
  preflightResponse,
  applyCors,
  json,
  openStore,
  extractOrigin,
  isAllowedOrigin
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
  buildSessionCookie,
  buildClearSessionCookie,
  buildMfaCookie,
  buildClearMfaCookie,
  withCookies,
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
  isEffectiveAdmin,
  loadAuthConfig,
  saveAuthConfig,
  loadAuthUser,
  saveAuthUser,
  deleteAuthUser,
  resolveSession
} from "../lib/session.mjs";

const REGISTRY_ID = "_lobby_meta_registry_";
const CHARS_STORE_NAME = "scherbensturm-chars";
const AUTH_METHODS = "GET, POST, OPTIONS";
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

function buildSessionResponseData(session, authConfig, hasAnyUsers) {
  const base = {
    ok: true,
    configured: true,
    authenticated: Boolean(session?.authenticated),
    user: session?.authenticated ? String(session.user || "") : "",
    userKey: session?.authenticated ? String(session.userKey || "") : "",
    isSuperAdmin: Boolean(session?.authenticated && session.isSuperAdmin),
    isAdmin: Boolean(session?.authenticated && session.isAdmin),
    has2fa: Boolean(session?.authenticated && session.has2fa),
    mustChangePassword: Boolean(session?.authenticated && session.mustChangePassword),
    superAdminKey: getSuperAdminKey(),
    inviteRequired: authConfig?.inviteRequired !== false,
    hasAnyUsers: Boolean(hasAnyUsers)
  };
  if (session?.authenticated && session.isAdmin) {
    base.coAdmins = normalizeCoAdmins(authConfig?.coAdmins);
    base.hasInviteCode = Boolean(authConfig?.inviteCodeHash);
    base.inviteCode = decryptInviteCodeSafe(authConfig);
  }
  return base;
}

function makeSessionCookie(req, userDoc, { mfaPassed = false } = {}) {
  const token = signSessionToken({
    user: userDoc.username,
    userKey: userDoc.userKey,
    sv: Number(userDoc.sessionVersion || 1),
    mfaPassed: Boolean(mfaPassed),
    purpose: "session-hmac"
  });
  return buildSessionCookie(req, token);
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
  const [session, authConfig, regBlob] = await Promise.all([
    resolveSession(req, authStore),
    loadAuthConfig(authStore),
    readRegistryBlob(charsStore)
  ]);
  const anyUsers = await hasAnyAccounts(authStore, charsStore, regBlob);
  return jsonResp(buildSessionResponseData(session, authConfig, anyUsers), 200, req);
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

  if (userDoc.totp?.enabled === true) {
    const mfaToken = signSessionToken({
      user: userDoc.username,
      userKey: userDoc.userKey,
      sv: Number(userDoc.sessionVersion || 1),
      mfaPassed: false,
      purpose: "mfa-hmac",
      ttlSec: 300,
      nowMs
    });
    const res = jsonResp({
      ok: true,
      needs2fa: true,
      user: userDoc.username
    }, 200, req);
    return withCookies(res, [buildMfaCookie(req, mfaToken, 300), buildClearSessionCookie(req)]);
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
    sessionVersion: Number(userDoc.sessionVersion || 1)
  };
  const anyUsers = true;
  const res = jsonResp(buildSessionResponseData(session, authConfig, anyUsers), 200, req);
  return withCookies(res, [makeSessionCookie(req, userDoc), buildClearMfaCookie(req)]);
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

  const [authConfig, regBlob, existingAuthUser] = await Promise.all([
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
  return withCookies(res, [buildClearSessionCookie(req), buildClearMfaCookie(req)]);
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

  const res = jsonResp({
    ok: true,
    user: nextDoc.username,
    mustChangePassword: false
  }, 200, req);
  return withCookies(res, [makeSessionCookie(req, nextDoc)]);
}

async function handleAdminResetPassword(req, body, authStore, charsStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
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
  const nextCfg = await saveAuthConfig(authStore, { ...authConfig, legacyAdminMigrated: true });

  const session = {
    authenticated: true,
    user: nextDoc.username,
    userKey: superKey,
    isSuperAdmin: true,
    isAdmin: true,
    mfaPassed: true,
    has2fa: Boolean(nextDoc.totp?.enabled),
    mustChangePassword: false,
    sessionVersion: Number(nextDoc.sessionVersion || 1)
  };
  const data = {
    ...buildSessionResponseData(session, nextCfg, true),
    warning: "WICHTIG: Entferne jetzt sofort ADMIN_RECOVERY_CODE in Netlify und löse ein kurzes Redeploy aus!"
  };
  const res = jsonResp(data, 200, req);
  return withCookies(res, [makeSessionCookie(req, nextDoc), buildClearMfaCookie(req)]);
}

async function handleRenameUser(req, body, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);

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
    if (authConfig.coAdmins.includes(oldKey)) {
      const nextCo = authConfig.coAdmins.map((k) => (k === oldKey ? nameCheck.userKey : k));
      await saveAuthConfig(authStore, { ...authConfig, coAdmins: nextCo });
    }
  }

  const res = jsonResp({ ok: true, oldName: oldDoc.username, newName: nextDoc.username }, 200, req);
  if (isSelf) {
    return withCookies(res, [makeSessionCookie(req, nextDoc)]);
  }
  return res;
}

async function handleAdminDeleteUser(req, body, authStore) {
  const session = await resolveSession(req, authStore);
  if (!session) return jsonResp({ ok: false, error: "Nicht angemeldet." }, 401, req);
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
  if (authConfig.coAdmins.includes(targetKey)) {
    const saved = await saveAuthConfig(authStore, {
      ...authConfig,
      coAdmins: authConfig.coAdmins.filter((k) => k !== targetKey)
    });
    nextCo = saved.coAdmins;
  }

  const res = jsonResp({ ok: true, deleted: targetKey, coAdmins: nextCo }, 200, req);
  if (session.userKey === targetKey) {
    return withCookies(res, [buildClearSessionCookie(req), buildClearMfaCookie(req)]);
  }
  return res;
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
    if (action === "emergencyRecovery") return await handleEmergencyRecovery(req, body, authStore, charsStore);
    if (action === "renameUser") return await handleRenameUser(req, body, authStore);
    if (action === "adminDeleteUser") return await handleAdminDeleteUser(req, body, authStore);

    return jsonResp({ ok: false, error: "Unbekannte Auth-Aktion." }, 400, req);
  } catch (err) {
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

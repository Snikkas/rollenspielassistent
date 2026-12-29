import crypto from "node:crypto";

const HKDF_SALT = Buffer.from("scherbensturm-v1", "utf8");
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 32 * 1024 * 1024;
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const TEMP_PW_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const TEMP_PW_LOWER = "abcdefghijkmnopqrstuvwxyz";
const TEMP_PW_DIGIT = "23456789";
const TEMP_PW_ALL = TEMP_PW_UPPER + TEMP_PW_LOWER + TEMP_PW_DIGIT;
export const DEFAULT_SESSION_TTL_SEC = 30 * 24 * 60 * 60;
export const SHORT_SESSION_TTL_SEC = 24 * 60 * 60;
export const SESSION_RENEW_THRESHOLD_SEC = 24 * 60 * 60;
export const DEFAULT_MFA_TTL_SEC = 300;
export const DEFAULT_MFA_TRUST_TTL_SEC = 30 * 24 * 60 * 60;

export class AuthConfigError extends Error {
  constructor(message = "AUTH_SECRET fehlt oder ist zu kurz (mind. 32 Zeichen).") {
    super(message);
    this.name = "AuthConfigError";
  }
}

export function getAuthSecret() {
  const val = String(process.env.AUTH_SECRET || "").trim();
  return val.length >= 32 ? val : "";
}

export function hasAuthSecret() {
  return Boolean(getAuthSecret());
}

export function requireAuthSecret() {
  const secret = getAuthSecret();
  if (!secret) throw new AuthConfigError();
  return secret;
}

export function deriveKey(purpose, len = 32) {
  const secret = Buffer.from(requireAuthSecret(), "utf8");
  const info = Buffer.from(String(purpose || "default"), "utf8");
  return Buffer.from(crypto.hkdfSync("sha256", secret, HKDF_SALT, info, len));
}

export function constantTimeStringEqual(a, b) {
  const hashA = crypto.createHash("sha256").update(String(a ?? ""), "utf8").digest();
  const hashB = crypto.createHash("sha256").update(String(b ?? ""), "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function legacySimpleHash(str) {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function scryptAsync(password, salt, keylen, options) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

function toB64Url(buf) {
  return Buffer.from(buf).toString("base64url");
}

function fromB64Url(str) {
  return Buffer.from(String(str || ""), "base64url");
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scryptAsync(String(password ?? ""), salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${toB64Url(salt)}$${toB64Url(derived)}`;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== "string" || !stored.startsWith("scrypt$")) return false;
  const parts = stored.split("$");
  if (parts.length !== 6) return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (
    !Number.isInteger(n) || n < 1024 || n > 131072 || (n & (n - 1)) !== 0 ||
    !Number.isInteger(r) || r < 1 || r > 32 ||
    !Number.isInteger(p) || p < 1 || p > 8
  ) {
    return false;
  }
  let salt;
  let expected;
  try {
    salt = fromB64Url(parts[4]);
    expected = fromB64Url(parts[5]);
  } catch {
    return false;
  }
  if (!salt.length || expected.length < 16 || expected.length > 128) return false;
  try {
    const derived = await scryptAsync(String(password ?? ""), salt, expected.length, {
      N: n,
      r,
      p,
      maxmem: SCRYPT_MAXMEM
    });
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function encryptJson(obj, purpose = "totp-enc") {
  const key = deriveKey(purpose, 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(String(purpose), "utf8"));
  const plaintext = Buffer.from(JSON.stringify(obj), "utf8");
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${toB64Url(iv)}.${toB64Url(tag)}.${toB64Url(ct)}`;
}

export function decryptJson(token, purpose = "totp-enc") {
  if (typeof token !== "string") throw new Error("Ungültiges verschlüsseltes Format.");
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Ungültiges verschlüsseltes Format.");
  }
  const iv = fromB64Url(parts[1]);
  const tag = fromB64Url(parts[2]);
  const ct = fromB64Url(parts[3]);
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Ungültige Verschlüsselungs-Parameter.");
  }
  const key = deriveKey(purpose, 32);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from(String(purpose), "utf8"));
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ct), decipher.final()]);
  return JSON.parse(plain.toString("utf8"));
}

export function signSessionToken({
  user,
  userKey,
  sv = 1,
  mfaPassed = false,
  persistent = undefined,
  totpAt = 0,
  purpose = "session-hmac",
  ttlSec = DEFAULT_SESSION_TTL_SEC,
  nowMs = Date.now()
}) {
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + Math.max(1, Math.floor(Number(ttlSec) || DEFAULT_SESSION_TTL_SEC));
  const resolvedPurpose = String(purpose || "session-hmac");
  const payload = {
    v: 1,
    user: String(user || ""),
    userKey: String(userKey || "").trim().toLowerCase(),
    sv: Number(sv) || 1,
    mfaPassed: Boolean(mfaPassed),
    purpose: resolvedPurpose,
    iat,
    exp
  };
  if (resolvedPurpose === "session-hmac" || persistent !== undefined) {
    payload.persistent = persistent !== false;
  }
  const cleanTotpAt = Number(totpAt) || 0;
  if (cleanTotpAt > 0 || resolvedPurpose === "mfa-trust-hmac") {
    payload.totpAt = cleanTotpAt;
  }
  const payloadB64 = toB64Url(Buffer.from(JSON.stringify(payload), "utf8"));
  const sig = crypto
    .createHmac("sha256", deriveKey(payload.purpose, 32))
    .update(payloadB64, "utf8")
    .digest();
  return `${payloadB64}.${toB64Url(sig)}`;
}

export function verifySessionToken(token, { purpose = "session-hmac", nowMs = Date.now() } = {}) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [payloadB64, sigB64] = parts;
  let key;
  try {
    key = deriveKey(purpose, 32);
  } catch {
    return null;
  }
  const expectedSig = crypto
    .createHmac("sha256", key)
    .update(payloadB64, "utf8")
    .digest();
  const actualSig = fromB64Url(sigB64);
  if (actualSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(actualSig, expectedSig)) return null;
  let payload;
  try {
    payload = JSON.parse(fromB64Url(payloadB64).toString("utf8"));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;
  if (payload.v !== 1) return null;
  if (payload.purpose !== purpose) return null;
  if (!payload.userKey || typeof payload.userKey !== "string") return null;
  if (typeof payload.exp !== "number" || payload.exp * 1000 <= nowMs) return null;
  return payload;
}

export function isSecureRequest(req) {
  const fwd = String(req?.headers?.get?.("x-forwarded-proto") || "").trim().toLowerCase();
  if (fwd) {
    const first = fwd.split(",")[0].trim();
    if (first === "https") return true;
    if (first === "http") return false;
  }
  try {
    const u = new URL(req?.url || "");
    if (u.protocol === "https:") return true;
    if (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) {
      return false;
    }
    return u.protocol === "https:";
  } catch {
    return true;
  }
}

export function sessionCookieName(req) {
  return isSecureRequest(req) ? "__Host-st_session" : "st_session";
}

export function mfaCookieName(req) {
  return isSecureRequest(req) ? "__Host-st_mfa" : "st_mfa";
}

export function mfaTrustCookieName(req) {
  return isSecureRequest(req) ? "__Host-st_mfa_trust" : "st_mfa_trust";
}

export function parseCookies(req) {
  const raw = String(req?.headers?.get?.("cookie") || "");
  const out = {};
  if (!raw) return out;
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    let val = part.slice(idx + 1).trim();
    if (!name) continue;
    if (val.startsWith('"') && val.endsWith('"') && val.length >= 2) {
      val = val.slice(1, -1);
    }
    try {
      out[name] = decodeURIComponent(val);
    } catch {
      out[name] = val;
    }
  }
  return out;
}

export function readSessionCookie(req) {
  const cookies = parseCookies(req);
  const name = sessionCookieName(req);
  return String(cookies[name] || "").trim();
}

export function readMfaCookie(req) {
  const cookies = parseCookies(req);
  const name = mfaCookieName(req);
  return String(cookies[name] || "").trim();
}

export function readMfaTrustCookie(req) {
  const cookies = parseCookies(req);
  const name = mfaTrustCookieName(req);
  return String(cookies[name] || "").trim();
}

function formatCookieExpires(maxAgeSec, nowMs = Date.now()) {
  const age = Math.max(0, Math.floor(Number(maxAgeSec) || 0));
  if (age <= 0) return "Expires=Thu, 01 Jan 1970 00:00:00 GMT";
  return `Expires=${new Date(nowMs + age * 1000).toUTCString()}`;
}

export function buildSessionCookie(
  req,
  token,
  maxAgeSec = DEFAULT_SESSION_TTL_SEC,
  { sessionOnly = false, nowMs = Date.now() } = {}
) {
  const secure = isSecureRequest(req);
  const name = secure ? "__Host-st_session" : "st_session";
  const encodedVal = encodeURIComponent(String(token || ""));
  const parts = [
    `${name}=${encodedVal}`,
    "Path=/",
    "HttpOnly",
    ...(secure ? ["Secure"] : []),
    "SameSite=Lax"
  ];
  if (!(sessionOnly && encodedVal)) {
    const age = Math.max(0, Math.floor(Number(maxAgeSec) || 0));
    parts.push(`Max-Age=${age}`);
    parts.push(formatCookieExpires(age, nowMs));
  }
  return parts.join("; ");
}

export function buildClearSessionCookie(req) {
  return buildSessionCookie(req, "", 0);
}

export function buildMfaCookie(req, token, maxAgeSec = DEFAULT_MFA_TTL_SEC, { nowMs = Date.now() } = {}) {
  const secure = isSecureRequest(req);
  const name = secure ? "__Host-st_mfa" : "st_mfa";
  const age = Math.max(0, Math.floor(Number(maxAgeSec) || 0));
  const parts = [
    `${name}=${encodeURIComponent(String(token || ""))}`,
    "Path=/",
    "HttpOnly",
    ...(secure ? ["Secure"] : []),
    "SameSite=Lax",
    `Max-Age=${age}`,
    formatCookieExpires(age, nowMs)
  ];
  return parts.join("; ");
}

export function buildClearMfaCookie(req) {
  return buildMfaCookie(req, "", 0);
}

export function buildMfaTrustCookie(req, token, maxAgeSec = DEFAULT_MFA_TRUST_TTL_SEC, { nowMs = Date.now() } = {}) {
  const secure = isSecureRequest(req);
  const name = secure ? "__Host-st_mfa_trust" : "st_mfa_trust";
  const age = Math.max(0, Math.floor(Number(maxAgeSec) || 0));
  const parts = [
    `${name}=${encodeURIComponent(String(token || ""))}`,
    "Path=/",
    "HttpOnly",
    ...(secure ? ["Secure"] : []),
    "SameSite=Lax",
    `Max-Age=${age}`,
    formatCookieExpires(age, nowMs)
  ];
  return parts.join("; ");
}

export function buildClearMfaTrustCookie(req) {
  return buildMfaTrustCookie(req, "", 0);
}

export function withCookies(res, cookies = []) {
  const headers = new Headers(res.headers);
  for (const c of cookies) {
    if (c) headers.append("Set-Cookie", c);
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers
  });
}

export function base32Encode(buf) {
  const bytes = Buffer.from(buf);
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32Decode(str) {
  const clean = String(str || "").toUpperCase().replace(/[\s\-=]+/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx < 0) throw new Error("Ungültiges Base32-Zeichen.");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(bytes = 20) {
  return base32Encode(crypto.randomBytes(bytes));
}

export function totpAt(secretBase32, counter, digits = 6) {
  const key = base32Decode(secretBase32);
  const ctrBuf = Buffer.alloc(8);
  ctrBuf.writeBigUInt64BE(BigInt(Math.floor(counter)));
  const digest = crypto.createHmac("sha1", key).update(ctrBuf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binCode =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  const mod = 10 ** digits;
  return String(binCode % mod).padStart(digits, "0");
}

export function verifyTotp(
  secretBase32,
  code,
  { nowMs = Date.now(), stepSec = 30, window = 1, lastUsedStep = -1 } = {}
) {
  const cleanCode = String(code || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleanCode)) return { ok: false };
  const currentStep = Math.floor(nowMs / 1000 / stepSec);
  for (let delta = -window; delta <= window; delta += 1) {
    const step = currentStep + delta;
    if (step < 0 || step <= lastUsedStep) continue;
    let expected;
    try {
      expected = totpAt(secretBase32, step, 6);
    } catch {
      return { ok: false };
    }
    if (constantTimeStringEqual(cleanCode, expected)) {
      return { ok: true, step };
    }
  }
  return { ok: false };
}

export function buildOtpAuthUri(username, secretBase32, issuer = "Scherbensturm") {
  const cleanIssuer = String(issuer || "Scherbensturm").trim();
  const label = encodeURIComponent(`${cleanIssuer}:${String(username || "").trim()}`);
  const params = new URLSearchParams({
    secret: String(secretBase32 || "").trim(),
    issuer: cleanIssuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30"
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

function randomChar(alphabet) {
  const max = alphabet.length;
  const limit = 256 - (256 % max);
  while (true) {
    const b = crypto.randomBytes(1)[0];
    if (b < limit) return alphabet[b % max];
  }
}

function randomInt(max) {
  const limit = Math.floor(256 / max) * max;
  while (true) {
    const b = crypto.randomBytes(1)[0];
    if (b < limit) return b % max;
  }
}

function randomCodeChunk(len) {
  let out = "";
  for (let i = 0; i < len; i += 1) out += randomChar(CODE_ALPHABET);
  return out;
}

export function generateBackupCodes(count = 8) {
  const codes = [];
  const seen = new Set();
  while (codes.length < count) {
    const code = `${randomCodeChunk(4)}-${randomCodeChunk(4)}`;
    if (!seen.has(code)) {
      seen.add(code);
      codes.push(code);
    }
  }
  return codes;
}

export function hashBackupCode(code) {
  const normalized = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return crypto
    .createHmac("sha256", deriveKey("backup-hash", 32))
    .update(normalized, "utf8")
    .digest("hex");
}

export function verifyBackupCode(code, hashedList) {
  if (!Array.isArray(hashedList) || !hashedList.length) return -1;
  const normalized = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (normalized.length < 6) return -1;
  const candidate = hashBackupCode(normalized);
  for (let i = 0; i < hashedList.length; i += 1) {
    const stored = String(hashedList[i] || "");
    if (stored && constantTimeStringEqual(candidate, stored)) {
      return i;
    }
  }
  return -1;
}

export function generateTempPassword(length = 12) {
  const len = Math.max(8, Math.floor(Number(length) || 12));
  const chars = [
    randomChar(TEMP_PW_UPPER),
    randomChar(TEMP_PW_LOWER),
    randomChar(TEMP_PW_DIGIT)
  ];
  while (chars.length < len) {
    chars.push(randomChar(TEMP_PW_ALL));
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export function generateInviteCode() {
  return `STURM-${randomCodeChunk(4)}-${randomCodeChunk(4)}`;
}

export function hashInviteCode(code) {
  const normalized = String(code || "").trim().toLowerCase();
  return crypto
    .createHmac("sha256", deriveKey("invite-hash", 32))
    .update(normalized, "utf8")
    .digest("hex");
}

export function verifyInviteCode(code, storedHash) {
  const clean = String(code || "").trim();
  if (!clean || !storedHash) return false;
  return constantTimeStringEqual(hashInviteCode(clean), String(storedHash));
}

export function extractClientIp(req) {
  const nfIp = String(req?.headers?.get?.("x-nf-client-connection-ip") || "").trim();
  if (nfIp) return nfIp;
  const xff = String(req?.headers?.get?.("x-forwarded-for") || "").trim();
  if (xff) {
    const first = xff.split(",")[0].trim();
    if (first) return first;
  }
  return "local";
}

export function hashClientIp(req) {
  const ip = extractClientIp(req);
  return crypto
    .createHmac("sha256", deriveKey("ip-hash", 32))
    .update(ip, "utf8")
    .digest("hex")
    .slice(0, 24);
}

export function computeAccountLockMs(failedLogins) {
  const n = Math.max(0, Number(failedLogins) || 0);
  if (n < 5) return 0;
  if (n <= 7) return 60_000;
  if (n <= 9) return 300_000;
  return 900_000;
}

function rlKey(scope, ipHash) {
  const safeScope = String(scope || "gen").replace(/[^a-z0-9_-]/gi, "").slice(0, 24) || "gen";
  const safeHash = String(ipHash || "").replace(/[^a-f0-9]/gi, "").slice(0, 24);
  return `_rl_${safeScope}_${safeHash}`;
}

export async function checkIpRateLimit(
  store,
  scope,
  ipHash,
  { max = 20, windowMs = 15 * 60 * 1000, nowMs = Date.now() } = {}
) {
  const key = rlKey(scope, ipHash);
  try {
    const doc = await store.get(key, { type: "json" });
    if (!doc || typeof doc !== "object") {
      return { allowed: true, count: 0, retryAfterSec: 0 };
    }
    const start = Number(doc.windowStartMs) || 0;
    if (!start || nowMs - start >= windowMs) {
      return { allowed: true, count: 0, retryAfterSec: 0 };
    }
    const count = Number(doc.count) || 0;
    if (count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((start + windowMs - nowMs) / 1000));
      return { allowed: false, count, retryAfterSec };
    }
    return { allowed: true, count, retryAfterSec: 0 };
  } catch {
    return { allowed: true, count: 0, retryAfterSec: 0 };
  }
}

export async function recordIpRateLimitFailure(
  store,
  scope,
  ipHash,
  { windowMs = 15 * 60 * 1000, nowMs = Date.now() } = {}
) {
  const key = rlKey(scope, ipHash);
  let doc = null;
  try {
    doc = await store.get(key, { type: "json" });
  } catch {
    doc = null;
  }
  const start = Number(doc?.windowStartMs) || 0;
  const fresh = !start || nowMs - start >= windowMs;
  const next = {
    count: fresh ? 1 : (Number(doc.count) || 0) + 1,
    windowStartMs: fresh ? nowMs : start,
    resetAtMs: (fresh ? nowMs : start) + windowMs
  };
  await store.setJSON(key, next);
  return next;
}

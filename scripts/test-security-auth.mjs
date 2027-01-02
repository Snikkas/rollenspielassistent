import assert from "node:assert/strict";
import crypto from "node:crypto";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

// Node 22 ESM mock hook for @netlify/blobs & yjs
const yjsUrl = pathToFileURL(new URL("../js/vendor/yjs.js", import.meta.url).pathname).href;
const mockLoaderCode = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@netlify/blobs') {
    return {
      shortCircuit: true,
      url: 'data:text/javascript,' + encodeURIComponent(\`
        export function getStore(name) {
          const storeKey = typeof name === 'string' ? name : String(name?.name || '');
          globalThis.__MOCK_STORES__ = globalThis.__MOCK_STORES__ || new Map();
          if (!globalThis.__MOCK_STORES__.has(storeKey)) globalThis.__MOCK_STORES__.set(storeKey, new Map());
          const map = globalThis.__MOCK_STORES__.get(storeKey);
          return {
            async get(k, opts) {
              const v = map.get(k);
              if (v === undefined) return null;
              return opts?.type === 'json' ? JSON.parse(JSON.stringify(v)) : v;
            },
            async setJSON(k, v) {
              map.set(k, JSON.parse(JSON.stringify(v)));
            },
            async set(k, v) {
              map.set(k, v);
            },
            async delete(k) {
              map.delete(k);
            },
            async list(opts) {
              const p = opts?.prefix || '';
              return { blobs: [...map.keys()].filter(k => k.startsWith(p)).map(key => ({ key })) };
            }
          };
        }
      \`)
    };
  }
  if (specifier === 'yjs') return { shortCircuit: true, url: ${JSON.stringify(yjsUrl)} };
  return nextResolve(specifier, context);
}`;
register("data:text/javascript," + encodeURIComponent(mockLoaderCode));

const TEST_SECRET = crypto.randomBytes(32).toString("hex");
process.env.AUTH_SECRET = TEST_SECRET;
process.env.SUPER_ADMIN_USER = "snikkas";
delete process.env.ADMIN_RECOVERY_CODE;

const authCrypto = await import("../netlify/lib/auth-crypto.mjs");
const shared = await import("../netlify/lib/shared.mjs");
const sessionMod = await import("../netlify/lib/session.mjs");
const authMod = await import("../netlify/functions/auth.mjs");
const sheetsMod = await import("../netlify/functions/sheets.mjs");
const mapsMod = await import("../netlify/functions/maps.mjs");
const sheetRoomMod = await import("../netlify/lib/sheet-room.mjs");
const qrMod = await import("../js/vendor/qrcode-mini.js");

const AUTH_URL = "https://rollenspielassistent.de/.netlify/functions/auth";
const SHEETS_URL = "https://rollenspielassistent.de/.netlify/functions/sheets";
const MAPS_URL = "https://rollenspielassistent.de/.netlify/functions/maps";

function resetStores() {
  globalThis.__MOCK_STORES__ = new Map();
  globalThis.__MOCK_STORES__.set("scherbensturm-auth", new Map());
  globalThis.__MOCK_STORES__.set("scherbensturm-chars", new Map());
  globalThis.__MOCK_STORES__.set("scherbensturm-maps", new Map());
  globalThis.__MOCK_STORES__.set("scherbensturm-sheet-room", new Map());
}

function makeReq(method, url, body = null, headers = {}) {
  return new Request(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-nf-client-connection-ip": "198.51.100.77",
      ...headers
    },
    ...(body !== null ? { body: JSON.stringify(body) } : {})
  });
}

function cookiePairFromRes(res, name) {
  const list = res.headers.getSetCookie?.() || [];
  for (const c of list) {
    const first = c.split(";")[0];
    if (first.startsWith(`${name}=`)) return first;
  }
  return "";
}

async function callAuth(body, { cookie = "", url = AUTH_URL, ip = "198.51.100.77" } = {}) {
  const headers = { "x-nf-client-connection-ip": ip };
  if (cookie) headers.Cookie = cookie;
  const res = await authMod.default(makeReq("POST", url, body, headers));
  const data = await res.json();
  return { res, status: res.status, data };
}

let passed = 0;

// 1. Krypto-Primitive: scrypt, AES-256-GCM, HMAC-Session-Token, Cookies, TOTP, Backup-Codes, Temp-PW
await (async () => {
  const h1 = await authCrypto.hashPassword("StarkesPasswort!2026");
  const h2 = await authCrypto.hashPassword("StarkesPasswort!2026");
  assert.ok(h1.startsWith("scrypt$16384$8$1$"));
  assert.notEqual(h1, h2, "scrypt muss zufälliges Salt pro Hash verwenden");
  assert.equal(await authCrypto.verifyPassword("StarkesPasswort!2026", h1), true);
  assert.equal(await authCrypto.verifyPassword("FalschesPasswort", h1), false);
  assert.equal(await authCrypto.verifyPassword("StarkesPasswort!2026", "invalid"), false);

  const enc = authCrypto.encryptJson({ secret: "BASE32TEST", note: "äöü" }, "totp-enc");
  assert.deepEqual(authCrypto.decryptJson(enc, "totp-enc"), { secret: "BASE32TEST", note: "äöü" });
  assert.throws(() => authCrypto.decryptJson(enc, "other-purpose"), "Falscher Purpose muss fehlschlagen");
  const tampered = enc.slice(0, -2) + (enc.endsWith("AA") ? "BB" : "AA");
  assert.throws(() => authCrypto.decryptJson(tampered, "totp-enc"), "Manipulation muss fehlschlagen");

  const nowMs = Date.now();
  const tok = authCrypto.signSessionToken({ user: "Snikkas", userKey: "snikkas", sv: 2, nowMs });
  const dec = authCrypto.verifySessionToken(tok, { purpose: "session-hmac", nowMs });
  assert.equal(dec?.userKey, "snikkas");
  assert.equal(dec?.sv, 2);
  assert.equal(authCrypto.verifySessionToken(tok + "x", { purpose: "session-hmac", nowMs }), null);
  assert.equal(authCrypto.verifySessionToken(tok, { purpose: "mfa-hmac", nowMs }), null);
  const expired = authCrypto.signSessionToken({ user: "Snikkas", userKey: "snikkas", sv: 1, ttlSec: 5, nowMs: nowMs - 10_000 });
  assert.equal(authCrypto.verifySessionToken(expired, { purpose: "session-hmac", nowMs }), null);

  const httpsReq = makeReq("POST", AUTH_URL);
  const httpLocalReq = makeReq("POST", "http://localhost:8080/.netlify/functions/auth");
  const secCookie = authCrypto.buildSessionCookie(httpsReq, tok);
  assert.ok(secCookie.startsWith("__Host-st_session="));
  assert.ok(secCookie.includes("HttpOnly") && secCookie.includes("Secure") && secCookie.includes("SameSite=Lax") && secCookie.includes("Path=/"));
  assert.ok(!/;\s*Domain=/i.test(secCookie), "__Host- Cookie darf kein Domain-Attribut enthalten");
  const locCookie = authCrypto.buildSessionCookie(httpLocalReq, tok);
  assert.ok(locCookie.startsWith("st_session="));
  assert.ok(!locCookie.includes("; Secure;"), "http://localhost Cookie ohne Secure");

  const httpsWithWrongCookie = makeReq("GET", AUTH_URL, null, { Cookie: `st_session=${encodeURIComponent(tok)}` });
  assert.equal(authCrypto.readSessionCookie(httpsWithWrongCookie), "", "HTTPS ignoriert ungeschütztes st_session");

  // applyCors bewahrt mehrere Set-Cookie-Header
  const corsBase = new Response(JSON.stringify({ ok: true }), { status: 200 });
  const withTwo = authCrypto.withCookies(corsBase, [secCookie, authCrypto.buildClearMfaCookie(httpsReq)]);
  const afterCors = shared.applyCors(withTwo, "GET, POST, OPTIONS", makeReq("POST", AUTH_URL, null, { Origin: "https://rollenspielassistent.de" }));
  assert.equal(afterCors.headers.getSetCookie().length, 2, "applyCors muss alle Set-Cookie-Header erhalten");
  assert.equal(afterCors.headers.get("access-control-allow-origin"), "https://rollenspielassistent.de");

  // RFC-6238 TOTP-Testvektor (Secret "12345678901234567890", T=59s -> 287082)
  const rfcSecret = authCrypto.base32Encode(Buffer.from("12345678901234567890", "ascii"));
  assert.equal(authCrypto.totpAt(rfcSecret, 1, 6), "287082");
  const vOk = authCrypto.verifyTotp(rfcSecret, "287082", { nowMs: 59_000, window: 1, lastUsedStep: -1 });
  assert.deepEqual(vOk, { ok: true, step: 1 });
  const vReplay = authCrypto.verifyTotp(rfcSecret, "287082", { nowMs: 59_000, window: 1, lastUsedStep: 1 });
  assert.equal(vReplay.ok, false, "TOTP Replay auf demselben Step muss blockiert werden");

  const backups = authCrypto.generateBackupCodes(8);
  assert.equal(backups.length, 8);
  assert.equal(new Set(backups).size, 8);
  assert.ok(backups.every((c) => /^[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(c)));
  const hashedBackups = backups.map((c) => authCrypto.hashBackupCode(c));
  assert.equal(authCrypto.verifyBackupCode(backups[3].toLowerCase().replace("-", " "), hashedBackups), 3);
  assert.equal(authCrypto.verifyBackupCode("ZZZZ-ZZZZ", hashedBackups), -1);

  const tmpPw = authCrypto.generateTempPassword(12);
  assert.equal(tmpPw.length, 12);
  assert.ok(/[A-Z]/.test(tmpPw) && /[a-z]/.test(tmpPw) && /[2-9]/.test(tmpPw));

  assert.equal(authCrypto.computeAccountLockMs(4), 0);
  assert.equal(authCrypto.computeAccountLockMs(5), 60_000);
  assert.equal(authCrypto.computeAccountLockMs(8), 300_000);
  assert.equal(authCrypto.computeAccountLockMs(10), 900_000);

  passed++;
  console.log("✓ Security #1: Krypto-Primitive (scrypt, AES-GCM, HMAC-Token, __Host-Cookie, CORS, TOTP RFC 6238, Backup-Codes)");
})();

// 2. Fehlendes AUTH_SECRET -> HTTP 503
await (async () => {
  resetStores();
  const prev = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "";
  const { status, data } = await callAuth({ action: "me" });
  assert.equal(status, 503);
  assert.equal(data.configured, false);
  process.env.AUTH_SECRET = prev;
  passed++;
  console.log("✓ Security #2: Fehlendes AUTH_SECRET liefert sicher HTTP 503");
})();

// 3. Bootstrap-Registrierung (0 Accounts) ohne Einladungscode
await (async () => {
  resetStores();
  const reg = await callAuth({ action: "register", username: "Snikkas", password: "OwnerStartPassword1" });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.isSuperAdmin, true);
  assert.equal(reg.data.isAdmin, true);
  const ck = cookiePairFromRes(reg.res, "__Host-st_session");
  assert.ok(ck.startsWith("__Host-st_session="));

  const me = await callAuth({ action: "me" }, { cookie: ck });
  assert.equal(me.status, 200);
  assert.equal(me.data.authenticated, true);
  assert.equal(me.data.user, "Snikkas");

  // Nach Bootstrap ist ein weiterer Account ohne Einladungscode gesperrt
  const denied = await callAuth({ action: "register", username: "Neuling", password: "Password1234" });
  assert.equal(denied.status, 403);
  passed++;
  console.log("✓ Security #3: Bootstrap-Registrierung erlaubt (0 Accounts), danach Einladungscode erzwungen");
})();

// 4. Legacy-Auto-Migration, Snikkas Super-Admin, Co-Admin-Grenzen, Einladungscode, Reset & logoutAll
await (async () => {
  resetStores();
  const chars = globalThis.__MOCK_STORES__.get("scherbensturm-chars");
  const authMap = globalThis.__MOCK_STORES__.get("scherbensturm-auth");
  const legacyPin = "LegacyPin99";
  const alicePw = "AliceLegacyPw1";
  const bobPw = "BobLegacyPw1";
  const charliePw = "CharlieLegacyPw1";

  chars.set("_lobby_meta_registry_", {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: {
      adminHash: authCrypto.legacySimpleHash(legacyPin),
      gmUsers: [],
      campaigns: [{ id: "camp_nord", name: "Nord", gmUsers: [], allowedUsers: ["Alice", "Bob"] }],
      claims: { ch_bob: "Bob" },
      charCampaigns: { ch_bob: "camp_nord" },
      users: {
        Alice: { userId: "usr_a", passHash: authCrypto.legacySimpleHash(alicePw), createdAt: "01.01.2026", avatar: "", nameHistory: [] },
        Bob: { userId: "usr_b", passHash: authCrypto.legacySimpleHash(bobPw), createdAt: "01.01.2026", avatar: "", nameHistory: [] },
        Charlie: { userId: "usr_c", passHash: authCrypto.legacySimpleHash(charliePw), createdAt: "01.01.2026", avatar: "", nameHistory: [] }
      }
    }
  });
  chars.set("ch_bob", { charId: "ch_bob", owner: "Bob", campaignId: "camp_nord", profile: { name: "Bobs Held" } });
  chars.set("_power_library_", { charId: "_power_library_", packs: [] });

  // Alice kann sich NICHT mit der alten Admin-Master-PIN anmelden
  const alicePinTry = await callAuth({ action: "login", username: "Alice", password: legacyPin });
  assert.equal(alicePinTry.status, 401, "Normale User dürfen sich nicht mit alter Admin-PIN einloggen");

  // Snikkas migriert einmalig über die alte Admin-PIN
  const snkLogin = await callAuth({ action: "login", username: "Snikkas", password: legacyPin });
  assert.equal(snkLogin.status, 200);
  assert.equal(snkLogin.data.isSuperAdmin, true);
  assert.equal(snkLogin.data.isAdmin, true);
  const snkCookie = cookiePairFromRes(snkLogin.res, "__Host-st_session");
  assert.ok(authMap.get("user:snikkas")?.passwordHash?.startsWith("scrypt$"), "Snikkas auf scrypt migriert");

  // Alice migriert über ihr altes simpleHash-Passwort
  const aliceLogin = await callAuth({ action: "login", username: "Alice", password: alicePw });
  assert.equal(aliceLogin.status, 200);
  assert.equal(aliceLogin.data.isAdmin, false);
  const aliceCookie = cookiePairFromRes(aliceLogin.res, "__Host-st_session");
  assert.ok(authMap.get("user:alice")?.passwordHash?.startsWith("scrypt$"), "Alice auf scrypt migriert");
  assert.equal(chars.get("_lobby_meta_registry_").registry.users.Alice.passHash, undefined, "Migrierter passHash aus Registry entfernt");

  // GET _lobby_meta_registry_ erfordert Login (401) und strippt ALLE Hashes (auch für unmigrierten Charlie!)
  const regGetUnauth = await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=_lobby_meta_registry_`));
  assert.equal(regGetUnauth.status, 401, "Registry-Abruf ohne Login muss 401 liefern");
  const regGet = await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=_lobby_meta_registry_`, null, { Cookie: aliceCookie }));
  assert.equal(regGet.status, 200);
  const regGetJson = await regGet.json();
  assert.equal(regGetJson.registry.adminHash, undefined, "adminHash darf niemals ausgeliefert werden");
  assert.equal(regGetJson.registry.users.Charlie.passHash, undefined, "Unmigrierter passHash darf niemals ausgeliefert werden");

  // POST _lobby_meta_registry_ ohne Hashes bewahrt unmigrierten passHash von Charlie
  const regPost = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: regGetJson.registry
  }, { Cookie: snkCookie }));
  assert.equal(regPost.status, 200);
  assert.equal(
    chars.get("_lobby_meta_registry_").registry.users.Charlie.passHash,
    authCrypto.legacySimpleHash(charliePw),
    "Unmigrierter passHash muss beim Registry-Speichern bewahrt bleiben"
  );

  // Fremde Registrierung als Snikkas wird blockiert
  const spoofSnk = await callAuth({ action: "register", username: "snikkas", password: "EvilPassword99" });
  assert.equal(spoofSnk.status, 403);

  // Einladungscode setzen & Registrierung prüfen
  const invRes = await callAuth({ action: "setInviteCode", generate: true }, { cookie: snkCookie });
  assert.equal(invRes.status, 200);
  const inviteCode = invRes.data.inviteCode;
  assert.ok(inviteCode.startsWith("STURM-"));
  const badShort = await callAuth({ action: "register", username: "Dana", password: "123", inviteCode });
  assert.equal(badShort.status, 400);
  const badInv = await callAuth({ action: "register", username: "Dana", password: "DanaPassword1", inviteCode: "FALSCH-0000" });
  assert.equal(badInv.status, 403);
  const goodReg = await callAuth({ action: "register", username: "Dana", password: "DanaPassword1", inviteCode });
  assert.equal(goodReg.status, 201);
  assert.equal(goodReg.data.user, "Dana");

  // Snikkas ernennt Alice zum Co-Admin
  const prom = await callAuth({ action: "setCoAdmin", targetUser: "Alice", enabled: true }, { cookie: snkCookie });
  assert.equal(prom.status, 200);
  assert.deepEqual(prom.data.coAdmins, ["alice"]);

  const aliceMe = await callAuth({ action: "me" }, { cookie: aliceCookie });
  assert.equal(aliceMe.data.isAdmin, true);
  assert.equal(aliceMe.data.isSuperAdmin, false);

  // Co-Admin Grenzen: Alice darf weder weitere Co-Admins ernennen noch Snikkas antasten
  assert.equal((await callAuth({ action: "setCoAdmin", targetUser: "Bob", enabled: true }, { cookie: aliceCookie })).status, 403);
  assert.equal((await callAuth({ action: "setCoAdmin", targetUser: "Snikkas", enabled: false }, { cookie: aliceCookie })).status, 403);
  assert.equal((await callAuth({ action: "adminResetPassword", targetUser: "Snikkas" }, { cookie: aliceCookie })).status, 403);
  assert.equal((await callAuth({ action: "renameUser", oldName: "Snikkas", newName: "Hacker" }, { cookie: aliceCookie })).status, 403);
  assert.equal((await callAuth({ action: "adminDeleteUser", targetUser: "Snikkas" }, { cookie: aliceCookie })).status, 403);
  assert.equal((await callAuth({ action: "adminDeleteUser", targetUser: "Snikkas" }, { cookie: snkCookie })).status, 403);

  // Co-Admin Alice darf in sheets.mjs & maps.mjs Admin-Aktionen ohne adminHash ausführen
  const trashOk = await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?trashed=1`, null, { Cookie: aliceCookie }));
  assert.equal(trashOk.status, 200);
  const libOk = await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_power_library_", packs: [] }, { Cookie: aliceCookie }));
  assert.equal(libOk.status, 200);
  const mapCreateOk = await mapsMod.default(makeReq("POST", MAPS_URL, { action: "mutate", campId: "camp_nord", op: { kind: "createMap", name: "Burg" } }, { Cookie: aliceCookie }));
  assert.equal(mapCreateOk.status, 200);

  // Co-Admin Alice kann Snikkas über POST _lobby_meta_registry_ nicht entfernen
  const regAttempt = JSON.parse(JSON.stringify(chars.get("_lobby_meta_registry_").registry));
  delete regAttempt.users.Snikkas;
  const regSaveByCo = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: regAttempt
  }, { Cookie: aliceCookie }));
  assert.equal(regSaveByCo.status, 200);
  assert.ok(chars.get("_lobby_meta_registry_").registry.users.Snikkas && !chars.get("_lobby_meta_registry_").registry.users.Snikkas._deleted, "Snikkas bleibt in Registry geschützt");

  // Bob loggt ein, wird von Snikkas per Einmal-PW zurückgesetzt -> alte Session tot, mustChangePassword aktiv
  const bobLogin1 = await callAuth({ action: "login", username: "Bob", password: bobPw });
  assert.equal(bobLogin1.status, 200);
  const bobCookieOld = cookiePairFromRes(bobLogin1.res, "__Host-st_session");

  // Bob mit Session-Cookie kann sich nicht über gefälschtes _reqAuth.isAdmin als Admin ausgeben
  const bobSpoofLib = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_power_library_",
    packs: [{ hack: true }],
    _reqAuth: { isAdmin: true, actorUser: "Snikkas" }
  }, { Cookie: bobCookieOld }));
  assert.equal(bobSpoofLib.status, 403);
  const bobSpoofRoom = sheetRoomMod.actorMayWrite(
    { adminHash: "should_ignore", claims: { ch_other: "Alice" } },
    { owner: "Alice", campaignId: "default" },
    "ch_other",
    { actorUser: "Bob", isAdmin: false, adminHash: "should_ignore", sessionVerified: true }
  );
  assert.equal(bobSpoofRoom, false);

  const resetRes = await callAuth({ action: "adminResetPassword", targetUser: "Bob" }, { cookie: snkCookie });
  assert.equal(resetRes.status, 200);
  assert.equal(resetRes.data.tempPassword.length, 12);

  const bobOldMe = await callAuth({ action: "me" }, { cookie: bobCookieOld });
  assert.equal(bobOldMe.data.authenticated, false, "Alte Session von Bob muss nach Reset ungültig sein");

  const bobTempLogin = await callAuth({ action: "login", username: "Bob", password: resetRes.data.tempPassword });
  assert.equal(bobTempLogin.status, 200);
  assert.equal(bobTempLogin.data.mustChangePassword, true);
  const bobTempCookie = cookiePairFromRes(bobTempLogin.res, "__Host-st_session");

  const bobPwChange = await callAuth({ action: "changePassword", newPassword: "BobNewStrongPassword2" }, { cookie: bobTempCookie });
  assert.equal(bobPwChange.status, 200);
  assert.equal(bobPwChange.data.mustChangePassword, false);
  const bobCookieNew = cookiePairFromRes(bobPwChange.res, "__Host-st_session");

  // logoutAll invalidiert aktuelle Session sofort
  const loAll = await callAuth({ action: "logoutAll" }, { cookie: bobCookieNew });
  assert.equal(loAll.status, 200);
  const bobAfterLoAll = await callAuth({ action: "me" }, { cookie: bobCookieNew });
  assert.equal(bobAfterLoAll.data.authenticated, false, "logoutAll muss sessionVersion erhöhen");

  passed++;
  console.log("✓ Security #4: Auto-Migration, Hash-Stripping, Snikkas Super-Admin, Co-Admin-Grenzen, Einladungscode, Einmal-PW & logoutAll");
})();

// 5. Brute-Force-Lockout & Datenschutz (keine Klartext-IP im Blob)
await (async () => {
  resetStores();
  const authMap = globalThis.__MOCK_STORES__.get("scherbensturm-auth");
  await callAuth({ action: "register", username: "Snikkas", password: "ValidPassword1" });
  const testIp = "203.0.113.42";
  for (let i = 0; i < 4; i += 1) {
    const fail = await callAuth({ action: "login", username: "Snikkas", password: "WrongPassword!" }, { ip: testIp });
    assert.equal(fail.status, 401);
  }
  const fifth = await callAuth({ action: "login", username: "Snikkas", password: "WrongPassword!" }, { ip: testIp });
  assert.equal(fifth.status, 429, "5. Fehlversuch muss Account temporär sperren");

  const locked = await callAuth({ action: "login", username: "Snikkas", password: "ValidPassword1" }, { ip: testIp });
  assert.equal(locked.status, 429, "Während Sperre wird auch richtiges Passwort geblockt");

  for (const [k, v] of authMap.entries()) {
    assert.ok(!k.includes(testIp), "Blob-Key darf keine Klartext-IP enthalten");
    assert.ok(!JSON.stringify(v).includes(testIp), "Blob-Inhalt darf keine Klartext-IP enthalten");
  }
  passed++;
  console.log("✓ Security #5: Brute-Force-Sperre aktiv & keine Klartext-IP gespeichert");
})();

// 6. emergencyRecovery nur mit ADMIN_RECOVERY_CODE (>= 20 Zeichen)
await (async () => {
  resetStores();
  await callAuth({ action: "register", username: "Snikkas", password: "OldOwnerPassword1" });

  // Nicht gesetzt -> 403
  delete process.env.ADMIN_RECOVERY_CODE;
  assert.equal((await callAuth({ action: "emergencyRecovery", recoveryCode: "any-code-12345678901234", newPassword: "NewOwnerPassword1" })).status, 403);

  // Zu kurz -> 403
  process.env.ADMIN_RECOVERY_CODE = "zu-kurz";
  assert.equal((await callAuth({ action: "emergencyRecovery", recoveryCode: "zu-kurz", newPassword: "NewOwnerPassword1" })).status, 403);

  // Gültiger Code, falsche Eingabe -> 403
  const recCode = "Notfall-" + crypto.randomBytes(16).toString("hex");
  process.env.ADMIN_RECOVERY_CODE = recCode;
  assert.equal((await callAuth({ action: "emergencyRecovery", recoveryCode: "falsch-" + recCode, newPassword: "NewOwnerPassword1" })).status, 403);

  // Gültiger Code -> setzt Snikkas-Passwort neu + liefert Warnhinweis & Cookie
  const okRec = await callAuth({ action: "emergencyRecovery", recoveryCode: recCode, newPassword: "NewOwnerPassword1", reset2fa: true });
  assert.equal(okRec.status, 200);
  assert.equal(okRec.data.isSuperAdmin, true);
  assert.ok(String(okRec.data.warning || "").includes("ADMIN_RECOVERY_CODE"));
  assert.ok(cookiePairFromRes(okRec.res, "__Host-st_session").startsWith("__Host-st_session="));

  const loginNew = await callAuth({ action: "login", username: "Snikkas", password: "NewOwnerPassword1" });
  assert.equal(loginNew.status, 200);
  delete process.env.ADMIN_RECOVERY_CODE;

  passed++;
  console.log("✓ Security #6: emergencyRecovery funktioniert exklusiv mit temporärem ADMIN_RECOVERY_CODE (>= 20 Zeichen)");
})();

// 7. Lokaler ISO/IEC-18004 QR-Code-Generator (unabhängiger Verifier & Decoder)
await (async () => {
  const ECC_PER_BLOCK_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
  const NUM_BLOCKS_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];

  const gfMul = (a, b) => {
    let p = 0;
    for (let i = 0; i < 8; i += 1) {
      if (b & 1) p ^= a;
      const hi = a & 0x80;
      a = (a << 1) & 0xff;
      if (hi) a ^= 0x1d;
      b >>>= 1;
    }
    return p;
  };

  const bchRemainder = (val, poly, deg) => {
    let r = val;
    for (let bit = 31; bit >= deg; bit -= 1) {
      if ((r >>> bit) & 1) r ^= poly << (bit - deg);
    }
    return r;
  };

  const alignPositions = (ver, size) => {
    if (ver === 1) return [];
    const n = Math.floor(ver / 7) + 2;
    const step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    const out = [6];
    for (let p = size - 7; out.length < n; p -= step) out.splice(1, 0, p);
    return out;
  };

  const maskFn = (mask, x, y) => {
    if (mask === 0) return (x + y) % 2 === 0;
    if (mask === 1) return y % 2 === 0;
    if (mask === 2) return x % 3 === 0;
    if (mask === 3) return (x + y) % 3 === 0;
    if (mask === 4) return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    if (mask === 5) return ((x * y) % 2) + ((x * y) % 3) === 0;
    if (mask === 6) return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  };

  const verifyAndDecodeQr = (input) => {
    const { version, size, modules } = qrMod.encodeQrMatrix(input);
    assert.equal(size, version * 4 + 17);
    assert.equal(modules.length, size);
    assert.ok(modules.every((row) => row.length === size));

    // Finder-Patterns & Separatoren prüfen
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy += 1) {
        for (let dx = -4; dx <= 4; dx += 1) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || x >= size || y < 0 || y >= size) continue;
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          assert.equal(modules[y][x], dist !== 2 && dist !== 4, `Finder/Separator-Fehler bei (${x},${y})`);
        }
      }
    }
    // Timing-Patterns
    for (let i = 8; i < size - 8; i += 1) {
      assert.equal(modules[i][6], i % 2 === 0, `Timing-Spalte-Fehler bei ${i}`);
      assert.equal(modules[6][i], i % 2 === 0, `Timing-Zeile-Fehler bei ${i}`);
    }
    // Dark Module
    assert.equal(modules[size - 8][8], true, "Dark Module muss dunkel sein");

    // Beide Format-Info-Kopien lesen & BCH(15,5)-Syndrom prüfen
    let fmt1 = 0;
    for (let i = 0; i <= 5; i += 1) if (modules[i][8]) fmt1 |= 1 << i;
    if (modules[7][8]) fmt1 |= 1 << 6;
    if (modules[8][8]) fmt1 |= 1 << 7;
    if (modules[8][7]) fmt1 |= 1 << 8;
    for (let i = 9; i < 15; i += 1) if (modules[8][14 - i]) fmt1 |= 1 << i;

    let fmt2 = 0;
    for (let i = 0; i < 8; i += 1) if (modules[8][size - 1 - i]) fmt2 |= 1 << i;
    for (let i = 8; i < 15; i += 1) if (modules[size - 15 + i][8]) fmt2 |= 1 << i;

    assert.equal(fmt1, fmt2, "Beide Format-Info-Kopien müssen identisch sein");
    const fmtRaw = fmt1 ^ 0x5412;
    assert.equal(bchRemainder(fmtRaw, 0x537, 10), 0, "Format-Info BCH(15,5)-Syndrom muss 0 sein");
    const fmtData = fmtRaw >>> 10;
    assert.equal((fmtData >>> 3) & 3, 0, "ECC-Level muss M (00) sein");
    const mask = fmtData & 7;

    // Version-Info ab Version 7 prüfen
    if (version >= 7) {
      let v1 = 0;
      let v2 = 0;
      for (let i = 0; i < 18; i += 1) {
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        if (modules[b][a]) v1 |= 1 << i;
        if (modules[a][b]) v2 |= 1 << i;
      }
      assert.equal(v1, v2, "Beide Version-Info-Kopien müssen identisch sein");
      assert.equal(bchRemainder(v1, 0x1f25, 12), 0, "Version-Info BCH(18,6)-Syndrom muss 0 sein");
      assert.equal(v1 >>> 12, version, "Dekodierte Version muss übereinstimmen");
    }

    // Funktionsmaske unabhängig aufbauen
    const isFunc = Array.from({ length: size }, () => Array(size).fill(false));
    const mark = (x, y) => { if (x >= 0 && x < size && y >= 0 && y < size) isFunc[y][x] = true; };
    for (let i = 0; i < size; i += 1) { mark(6, i); mark(i, 6); }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) mark(cx + dx, cy + dy);
    }
    const ap = alignPositions(version, size);
    for (let i = 0; i < ap.length; i += 1) {
      for (let j = 0; j < ap.length; j += 1) {
        if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue;
        for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) mark(ap[i] + dx, ap[j] + dy);
      }
    }
    for (let i = 0; i <= 8; i += 1) { mark(8, i); mark(i, 8); }
    for (let i = 0; i < 8; i += 1) { mark(size - 1 - i, 8); mark(8, size - 1 - i); }
    if (version >= 7) {
      for (let i = 0; i < 18; i += 1) {
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        mark(a, b);
        mark(b, a);
      }
    }

    // Zickzack-Bits auslesen & demaskieren
    const bits = [];
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert += 1) {
        for (let j = 0; j < 2; j += 1) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!isFunc[y][x]) {
            const dark = modules[y][x] !== maskFn(mask, x, y);
            bits.push(dark ? 1 : 0);
          }
        }
      }
    }

    const rawCwLen = Math.floor(bits.length / 8);
    const allCw = new Uint8Array(rawCwLen);
    for (let i = 0; i < rawCwLen * 8; i += 1) {
      allCw[i >>> 3] |= bits[i] << (7 - (i & 7));
    }

    // Deinterleaving & Reed-Solomon-Syndromcheck pro Block
    const numBlocks = NUM_BLOCKS_M[version];
    const eccLen = ECC_PER_BLOCK_M[version];
    const numShort = numBlocks - (rawCwLen % numBlocks);
    const shortLen = Math.floor(rawCwLen / numBlocks);
    const blocks = Array.from({ length: numBlocks }, (_, i) => ({
      datLen: shortLen - eccLen + (i < numShort ? 0 : 1),
      dat: [],
      ecc: []
    }));
    let p = 0;
    const maxDat = shortLen - eccLen + (numShort < numBlocks ? 1 : 0);
    for (let i = 0; i < maxDat; i += 1) {
      for (let b = 0; b < numBlocks; b += 1) {
        if (i !== shortLen - eccLen || b >= numShort) {
          blocks[b].dat.push(allCw[p++]);
        }
      }
    }
    for (let i = 0; i < eccLen; i += 1) {
      for (let b = 0; b < numBlocks; b += 1) {
        blocks[b].ecc.push(allCw[p++]);
      }
    }
    for (let b = 0; b < numBlocks; b += 1) {
      const fullBlock = [...blocks[b].dat, ...blocks[b].ecc];
      let root = 1;
      for (let r = 0; r < eccLen; r += 1) {
        let synd = 0;
        for (let i = 0; i < fullBlock.length; i += 1) {
          synd = gfMul(synd, root) ^ fullBlock[i];
        }
        assert.equal(synd, 0, `RS-Syndromfehler in Block ${b}, Wurzel ${r} (V${version})`);
        root = gfMul(root, 2);
      }
    }

    // Byte-Mode UTF-8 zurückdekodieren
    const dataBytes = blocks.flatMap((b) => b.dat);
    const dataBits = [];
    for (const byte of dataBytes) {
      for (let i = 7; i >= 0; i -= 1) dataBits.push((byte >>> i) & 1);
    }
    const readInt = (offset, len) => {
      let v = 0;
      for (let i = 0; i < len; i += 1) v = (v << 1) | dataBits[offset + i];
      return v;
    };
    assert.equal(readInt(0, 4), 0b0100, "Modus muss Byte-Mode (0100) sein");
    const countBits = version <= 9 ? 8 : 16;
    const len = readInt(4, countBits);
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) out[i] = readInt(4 + countBits + i * 8, 8);
    assert.equal(new TextDecoder().decode(out), input, `Dekodierter Text muss exakt übereinstimmen (V${version})`);
    return version;
  };

  const v1 = verifyAndDecodeQr("Hello, world!");
  assert.equal(v1, 1);

  const typUri = authCrypto.buildOtpAuthUri("Snikkas", authCrypto.generateTotpSecret(20), "Scherbensturm");
  const vTyp = verifyAndDecodeQr(typUri);
  assert.ok(vTyp >= 5 && vTyp <= 8, `Typischer TOTP-URI sollte Version 5–8 sein (ist V${vTyp})`);

  const v8Uri = authCrypto.buildOtpAuthUri(
    "Snikkas_Mit_Sehr_Langem_Spielernamen_Für_Version_Test",
    authCrypto.generateTotpSecret(20),
    "Scherbensturm"
  );
  const v8 = verifyAndDecodeQr(v8Uri);
  assert.ok(v8 >= 7, `Langer URI sollte Version >= 7 sein (ist V${v8})`);

  const longUtf8 = "Übungsheld ÄÖÜß – Sehr langer Spielername für Version 10+ ".repeat(4) + "Ende!";
  const v10 = verifyAndDecodeQr(longUtf8);
  assert.ok(v10 >= 10, `Langer UTF-8-Text sollte Version >= 10 (16-Bit-Länge) sein (ist V${v10})`);

  const svg = qrMod.renderQrSvg(typUri);
  assert.ok(svg.includes("<svg") && svg.includes("<rect") && svg.includes("<path") && svg.includes('role="img"'));
  assert.ok(!/<script/i.test(svg), "QR-SVG darf kein <script> enthalten");
  const svgNoNs = svg.replace('xmlns="http://www.w3.org/2000/svg"', "");
  assert.ok(!/https?:\/\//i.test(svgNoNs), "QR-SVG darf keine externen HTTP(S)-Links enthalten");

  passed++;
  console.log(`✓ Security #7: Lokaler QR-Code-Generator (V${v1}/V${vTyp}/V${v8}/V${v10}, BCH & RS-Syndrom=0, Byte-Decode ok)`);
})();

// 8. TOTP-Setup, Aussperrschutz, Confirm, 2FA-Login, Replay-Blockade, Backup-Einmaligkeit, Session-Erhalt & Brute-Force
await (async () => {
  resetStores();
  const authMap = globalThis.__MOCK_STORES__.get("scherbensturm-auth");
  const reg = await callAuth({ action: "register", username: "Snikkas", password: "OwnerPassword1" });
  assert.equal(reg.status, 201);
  const snkCookieOld = cookiePairFromRes(reg.res, "__Host-st_session");

  // Setup starten -> aktiviert 2FA noch NICHT (Aussperrschutz!)
  const start = await callAuth({ action: "totpSetupStart" }, { cookie: snkCookieOld });
  assert.equal(start.status, 200);
  assert.ok(start.data.secret && start.data.otpauthUri.startsWith("otpauth://totp/"));
  const secret = start.data.secret;
  assert.equal(authMap.get("user:snikkas").totp.enabled, false);
  const loginWithoutConfirm = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword1" });
  assert.equal(loginWithoutConfirm.status, 200);
  assert.equal(loginWithoutConfirm.data.needs2fa, undefined, "Vor Confirm darf 2FA nicht erzwungen werden");

  // Falscher Setup-Code -> 400
  const badConfirm = await callAuth({ action: "totpSetupConfirm", code: "000000" }, { cookie: snkCookieOld });
  assert.equal(badConfirm.status, 400);

  // Abgelaufenes Pending (>15 Min.) -> 400
  const docExp = authMap.get("user:snikkas");
  const origCreated = docExp.totp.pendingCreatedAtMs;
  docExp.totp.pendingCreatedAtMs = Date.now() - 16 * 60 * 1000;
  const nowStep = Math.floor(Date.now() / 1000 / 30);
  const validCode1 = authCrypto.totpAt(secret, nowStep, 6);
  const expiredConfirm = await callAuth({ action: "totpSetupConfirm", code: validCode1 }, { cookie: snkCookieOld });
  assert.equal(expiredConfirm.status, 400);
  docExp.totp.pendingCreatedAtMs = origCreated;

  // Gültiger Setup-Code -> aktiviert 2FA, 8 Backup-Codes, sessionVersion++
  const okConfirm = await callAuth({ action: "totpSetupConfirm", code: validCode1 }, { cookie: snkCookieOld });
  assert.equal(okConfirm.status, 200);
  assert.equal(okConfirm.data.has2fa, true);
  assert.equal(okConfirm.data.backupCodes.length, 8);
  assert.equal(okConfirm.data.backupCodesRemaining, 8);
  assert.ok(okConfirm.data.usersWith2fa.includes("snikkas"));
  const backupCodes = okConfirm.data.backupCodes;
  const snkCookie2fa = cookiePairFromRes(okConfirm.res, "__Host-st_session");
  assert.ok(snkCookie2fa.startsWith("__Host-st_session="));

  // Alte Session vor 2FA ist ungültig
  const oldMe = await callAuth({ action: "me" }, { cookie: snkCookieOld });
  assert.equal(oldMe.data.authenticated, false);

  // changePassword & renameUser behalten mfaPassed=true
  const pwCh = await callAuth({ action: "changePassword", currentPassword: "OwnerPassword1", newPassword: "OwnerPassword2" }, { cookie: snkCookie2fa });
  assert.equal(pwCh.status, 200);
  const snkCookieAfterPw = cookiePairFromRes(pwCh.res, "__Host-st_session");
  assert.equal((await callAuth({ action: "me" }, { cookie: snkCookieAfterPw })).data.authenticated, true);

  const rn1 = await callAuth({ action: "renameUser", oldName: "Snikkas", newName: "snikkas" }, { cookie: snkCookieAfterPw });
  assert.equal(rn1.status, 200);
  const snkCookieAfterRn = cookiePairFromRes(rn1.res, "__Host-st_session");
  assert.equal((await callAuth({ action: "me" }, { cookie: snkCookieAfterRn })).data.authenticated, true);
  await callAuth({ action: "renameUser", oldName: "snikkas", newName: "Snikkas" }, { cookie: snkCookieAfterRn });

  // Login verlangt 2FA -> setzt __Host-st_mfa, löscht Session-Cookie
  const loginStep1 = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword2" });
  assert.equal(loginStep1.status, 200);
  assert.equal(loginStep1.data.needs2fa, true);
  const mfaCookie = cookiePairFromRes(loginStep1.res, "__Host-st_mfa");
  assert.ok(mfaCookie.startsWith("__Host-st_mfa="));
  const clearedSess = cookiePairFromRes(loginStep1.res, "__Host-st_session");
  assert.equal(clearedSess, "__Host-st_session=");

  // verify2fa ohne Cookie / mit abgelaufenem Cookie -> 401 mfaExpired
  const noCk = await callAuth({ action: "verify2fa", code: validCode1 });
  assert.equal(noCk.status, 401);
  assert.equal(noCk.data.mfaExpired, true);

  const expMfaTok = authCrypto.signSessionToken({
    user: "Snikkas",
    userKey: "snikkas",
    sv: authMap.get("user:snikkas").sessionVersion,
    mfaPassed: false,
    purpose: "mfa-hmac",
    ttlSec: 5,
    nowMs: Date.now() - 10_000
  });
  const expMfaRes = await callAuth({ action: "verify2fa", code: validCode1 }, { cookie: `__Host-st_mfa=${encodeURIComponent(expMfaTok)}` });
  assert.equal(expMfaRes.status, 401);
  assert.equal(expMfaRes.data.mfaExpired, true);

  // Replay-Blockade: derselbe Bestätigungscode auf demselben Step -> 401
  const replay1 = await callAuth({ action: "verify2fa", code: validCode1 }, { cookie: mfaCookie });
  assert.equal(replay1.status, 401);

  // Deterministischer Step-Wechsel: lastTotpStep um 1 verringern
  authMap.get("user:snikkas").totp.lastTotpStep = nowStep - 1;
  const okStep2 = await callAuth({ action: "verify2fa", code: validCode1 }, { cookie: mfaCookie });
  assert.equal(okStep2.status, 200);
  assert.equal(okStep2.data.authenticated, true);
  assert.equal(okStep2.data.usedBackupCode, false);
  assert.equal(cookiePairFromRes(okStep2.res, "__Host-st_mfa"), "__Host-st_mfa=");

  // Sofortiger Replay desselben Codes bei neuem Login -> 401
  const loginStep1b = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword2" });
  const mfaCookieB = cookiePairFromRes(loginStep1b.res, "__Host-st_mfa");
  const replay2 = await callAuth({ action: "verify2fa", code: validCode1 }, { cookie: mfaCookieB });
  assert.equal(replay2.status, 401);

  // Backup-Code beim Login -> 200, usedBackupCode=true, remaining=7; zweites Mal -> 401
  const okBackup = await callAuth({ action: "verify2fa", code: backupCodes[0].toLowerCase().replace("-", " ") }, { cookie: mfaCookieB });
  assert.equal(okBackup.status, 200);
  assert.equal(okBackup.data.usedBackupCode, true);
  assert.equal(okBackup.data.backupCodesRemaining, 7);

  const loginStep1c = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword2" });
  const mfaCookieC = cookiePairFromRes(loginStep1c.res, "__Host-st_mfa");
  const reuseBackup = await callAuth({ action: "verify2fa", code: backupCodes[0] }, { cookie: mfaCookieC });
  assert.equal(reuseBackup.status, 401);

  // Brute-Force auf verify2fa (eigene IP): 5 Fehlversuche sperren Account (429 + mfaExpired)
  const bfIp = "203.0.113.99";
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await callAuth({ action: "verify2fa", code: "111111" }, { cookie: mfaCookieC, ip: bfIp })).status, 401);
  }
  const bfLock = await callAuth({ action: "verify2fa", code: "111111" }, { cookie: mfaCookieC, ip: bfIp });
  assert.equal(bfLock.status, 429);
  assert.equal(bfLock.data.mfaExpired, true);

  passed++;
  console.log("✓ Security #8: TOTP-Setup, Aussperrschutz, Replay-Blockade, Backup-Einmaligkeit, mfaPassed-Erhalt & Brute-Force");
})();

// 9. Backup-Codes neu erzeugen, 2FA deaktivieren, adminReset2fa, Snikkas-/Co-Admin-Grenzen & emergencyRecovery
await (async () => {
  resetStores();
  const authMap = globalThis.__MOCK_STORES__.get("scherbensturm-auth");

  const enable2faFor = async (cookie, userKey) => {
    const st = await callAuth({ action: "totpSetupStart" }, { cookie });
    assert.equal(st.status, 200);
    const step = Math.floor(Date.now() / 1000 / 30);
    const code = authCrypto.totpAt(st.data.secret, step, 6);
    const cf = await callAuth({ action: "totpSetupConfirm", code }, { cookie });
    assert.equal(cf.status, 200);
    return {
      cookie: cookiePairFromRes(cf.res, "__Host-st_session"),
      secret: st.data.secret,
      backupCodes: cf.data.backupCodes,
      step
    };
  };

  const snkReg = await callAuth({ action: "register", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.10" });
  let snkCookie = cookiePairFromRes(snkReg.res, "__Host-st_session");
  const inv = await callAuth({ action: "setInviteCode", generate: true }, { cookie: snkCookie });
  const inviteCode = inv.data.inviteCode;

  const aliceReg = await callAuth({ action: "register", username: "Alice", password: "AlicePassword1", inviteCode }, { ip: "198.51.100.11" });
  const bobReg = await callAuth({ action: "register", username: "Bob", password: "BobPassword12", inviteCode }, { ip: "198.51.100.12" });
  const charlieReg = await callAuth({ action: "register", username: "Charlie", password: "CharliePassword1", inviteCode }, { ip: "198.51.100.13" });

  await callAuth({ action: "setCoAdmin", targetUser: "Alice", enabled: true }, { cookie: snkCookie });
  await callAuth({ action: "setCoAdmin", targetUser: "Charlie", enabled: true }, { cookie: snkCookie });

  const snk2fa = await enable2faFor(snkCookie, "snikkas");
  snkCookie = snk2fa.cookie;
  const alice2fa = await enable2faFor(cookiePairFromRes(aliceReg.res, "__Host-st_session"), "alice");
  const bob2fa = await enable2faFor(cookiePairFromRes(bobReg.res, "__Host-st_session"), "bob");
  await enable2faFor(cookiePairFromRes(charlieReg.res, "__Host-st_session"), "charlie");

  // regenerateBackupCodes: falsches Passwort -> 401; Backup-Code statt TOTP -> 401; gültig -> 8 neue Codes
  assert.equal((await callAuth({ action: "regenerateBackupCodes", password: "Wrong", code: "123456" }, { cookie: bob2fa.cookie, ip: "198.51.100.20" })).status, 401);
  assert.equal((await callAuth({ action: "regenerateBackupCodes", password: "BobPassword12", code: bob2fa.backupCodes[0] }, { cookie: bob2fa.cookie, ip: "198.51.100.20" })).status, 401);

  authMap.get("user:bob").totp.lastTotpStep = bob2fa.step - 1;
  const regen = await callAuth({
    action: "regenerateBackupCodes",
    password: "BobPassword12",
    code: authCrypto.totpAt(bob2fa.secret, bob2fa.step, 6)
  }, { cookie: bob2fa.cookie, ip: "198.51.100.20" });
  assert.equal(regen.status, 200);
  assert.equal(regen.data.backupCodes.length, 8);
  const bobNewBackups = regen.data.backupCodes;

  // Alter Backup-Code von Bob abgelehnt, neuer akzeptiert
  const bobLogin1 = await callAuth({ action: "login", username: "Bob", password: "BobPassword12" }, { ip: "198.51.100.21" });
  const bobMfaCk = cookiePairFromRes(bobLogin1.res, "__Host-st_mfa");
  assert.equal((await callAuth({ action: "verify2fa", code: bob2fa.backupCodes[0] }, { cookie: bobMfaCk, ip: "198.51.100.21" })).status, 401);
  assert.equal((await callAuth({ action: "verify2fa", code: bobNewBackups[0] }, { cookie: bobMfaCk, ip: "198.51.100.21" })).status, 200);

  // adminReset2fa Berechtigungsgrenzen
  assert.equal((await callAuth({ action: "adminReset2fa", targetUser: "Alice" }, { cookie: bob2fa.cookie })).status, 403);
  assert.equal((await callAuth({ action: "adminReset2fa", targetUser: "Snikkas" }, { cookie: alice2fa.cookie })).status, 403);
  assert.equal((await callAuth({ action: "adminReset2fa", targetUser: "Snikkas" }, { cookie: snkCookie })).status, 403);
  assert.equal((await callAuth({ action: "adminReset2fa", targetUser: "Charlie" }, { cookie: alice2fa.cookie })).status, 403);

  // Co-Admin Alice darf Bob zurücksetzen -> Bobs alte Session ungültig, usersWith2fa ohne bob, Login ohne 2FA
  const resetBob = await callAuth({ action: "adminReset2fa", targetUser: "Bob" }, { cookie: alice2fa.cookie });
  assert.equal(resetBob.status, 200);
  assert.equal(resetBob.data.usersWith2fa.includes("bob"), false);
  assert.equal((await callAuth({ action: "me" }, { cookie: bob2fa.cookie })).data.authenticated, false);
  const bobLoginAfter = await callAuth({ action: "login", username: "Bob", password: "BobPassword12" });
  assert.equal(bobLoginAfter.status, 200);
  assert.equal(bobLoginAfter.data.needs2fa, undefined);

  // Snikkas darf Co-Admin Alice zurücksetzen
  const resetAlice = await callAuth({ action: "adminReset2fa", targetUser: "Alice" }, { cookie: snkCookie });
  assert.equal(resetAlice.status, 200);
  assert.equal(resetAlice.data.usersWith2fa.includes("alice"), false);

  // Charlies 2FA blieb durch den blockierten Co-Admin-Versuch unberührt aktiv
  assert.equal(authMap.get("user:charlie").totp?.enabled, true);

  // totpDisable: falsches Passwort -> 401, falscher Code -> 401, richtiges PW + gültiger Backup-Code -> 200
  const bobFresh2fa = await enable2faFor(cookiePairFromRes(bobLoginAfter.res, "__Host-st_session"), "bob");
  assert.equal((await callAuth({ action: "totpDisable", password: "Wrong", code: bobFresh2fa.backupCodes[0] }, { cookie: bobFresh2fa.cookie, ip: "198.51.100.30" })).status, 401);
  assert.equal((await callAuth({ action: "totpDisable", password: "BobPassword12", code: "ZZZZ-ZZZZ" }, { cookie: bobFresh2fa.cookie, ip: "198.51.100.30" })).status, 401);
  const disOk = await callAuth({ action: "totpDisable", password: "BobPassword12", code: bobFresh2fa.backupCodes[0] }, { cookie: bobFresh2fa.cookie, ip: "198.51.100.30" });
  assert.equal(disOk.status, 200);
  assert.equal(disOk.data.has2fa, false);
  const bobLoginNo2fa = await callAuth({ action: "login", username: "Bob", password: "BobPassword12" });
  assert.equal(bobLoginNo2fa.data.needs2fa, undefined);

  // emergencyRecovery bei aktivem 2FA von Snikkas
  const recCode = "Notfall2FA-" + crypto.randomBytes(16).toString("hex");
  process.env.ADMIN_RECOVERY_CODE = recCode;
  const recKeep = await callAuth({ action: "emergencyRecovery", recoveryCode: recCode, newPassword: "OwnerPassword3", reset2fa: false }, { ip: "198.51.100.40" });
  assert.equal(recKeep.status, 200);
  assert.equal(recKeep.data.has2fa, true);
  const recKeepCk = cookiePairFromRes(recKeep.res, "__Host-st_session");
  assert.equal((await callAuth({ action: "me" }, { cookie: recKeepCk })).data.authenticated, true);

  const recReset = await callAuth({ action: "emergencyRecovery", recoveryCode: recCode, newPassword: "OwnerPassword4", reset2fa: true }, { ip: "198.51.100.40" });
  assert.equal(recReset.status, 200);
  assert.equal(recReset.data.has2fa, false);
  assert.equal(recReset.data.usersWith2fa.includes("snikkas"), false);
  delete process.env.ADMIN_RECOVERY_CODE;

  passed++;
  console.log("✓ Security #9: Backup-Regen, totpDisable, adminReset2fa (Snikkas-/Co-Admin-Grenzen) & emergencyRecovery mit 2FA");
})();

// 10. Zero-Trust Session-Gate (401/403) & Anti-Spoofing auf sheets.mjs, maps.mjs & sheet-room.mjs
await (async () => {
  resetStores();
  const authMap = globalThis.__MOCK_STORES__.get("scherbensturm-auth");
  const chars = globalThis.__MOCK_STORES__.get("scherbensturm-chars");

  const snkReg = await callAuth({ action: "register", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.50" });
  const snkCookie = cookiePairFromRes(snkReg.res, "__Host-st_session");
  const invCode = (await callAuth({ action: "setInviteCode", generate: true }, { cookie: snkCookie })).data.inviteCode;
  const bobReg = await callAuth({ action: "register", username: "Bob", password: "BobPassword12", inviteCode: invCode }, { ip: "198.51.100.51" });
  const bobCookie = cookiePairFromRes(bobReg.res, "__Host-st_session");

  // Bob bekommt temp-Passwort -> mustChangePassword === true
  const pwReset = await callAuth({ action: "adminResetPassword", targetUser: "Bob" }, { cookie: snkCookie });
  assert.equal(pwReset.status, 200);
  const bobTempLogin = await callAuth({ action: "login", username: "Bob", password: pwReset.data.tempPassword }, { ip: "198.51.100.52" });
  assert.equal(bobTempLogin.status, 200);
  const bobMustPwCookie = cookiePairFromRes(bobTempLogin.res, "__Host-st_session");
  assert.equal(bobTempLogin.data.mustChangePassword, true);

  chars.set("_lobby_meta_registry_", {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: {
      adminHash: "legacy_real_admin_hash",
      gmUsers: ["gm_tom"],
      campaigns: [{ id: "camp1", name: "Nord", gmUsers: ["gm_tom"], allowedUsers: ["alice", "bob"] }],
      charCampaigns: { ch_1: "camp1" },
      claims: { ch_1: "Snikkas" },
      enemyMeta: {}
    }
  });
  chars.set("ch_1", { charId: "ch_1", owner: "Snikkas", campaignId: "camp1", profile: { name: "Kael" }, secondary: { lpCurrent: 10 } });

  const spoofHeaders = {
    "X-Actor-User": "Snikkas",
    "X-Actor-User-Enc": "1",
    "X-Admin-Hash": "legacy_real_admin_hash"
  };
  const spoofBody = {
    actorUser: "Snikkas",
    adminHash: "legacy_real_admin_hash",
    isAdmin: true,
    _AdminOverride: true,
    _reqAuth: { actorUser: "Snikkas", isAdmin: true, adminHash: "legacy_real_admin_hash" }
  };

  // Unauthentifizierte Zugriffe auf sheets.mjs -> überall 401
  const sheetChecks = [
    makeReq("GET", `${SHEETS_URL}?actor=Snikkas`, null, spoofHeaders),
    makeReq("GET", `${SHEETS_URL}?id=ch_1&actor=Snikkas`, null, spoofHeaders),
    makeReq("GET", `${SHEETS_URL}?id=_lobby_meta_registry_`, null, spoofHeaders),
    makeReq("GET", `${SHEETS_URL}?trashed=1`, null, spoofHeaders),
    makeReq("POST", SHEETS_URL, { charId: "ch_1", profile: { name: "Hack" }, ...spoofBody }, spoofHeaders),
    makeReq("PATCH", SHEETS_URL, { charId: "ch_1", ...spoofBody }, spoofHeaders),
    makeReq("DELETE", `${SHEETS_URL}?id=ch_1&actor=Snikkas`, null, spoofHeaders),
    makeReq("POST", SHEETS_URL, { action: "sheetRoomPull", charId: "ch_1", ...spoofBody }, spoofHeaders),
    makeReq("POST", SHEETS_URL, { action: "deltaResource", charId: "ch_1", deltas: { lpCurrent: -5 }, ...spoofBody }, spoofHeaders),
    makeReq("POST", SHEETS_URL, { action: "applyStatus", charId: "ch_1", ops: [{ op: "apply", k: "nass" }], ...spoofBody }, spoofHeaders),
    makeReq("POST", SHEETS_URL, { action: "exportBackup", ...spoofBody }, spoofHeaders)
  ];
  for (const r of sheetChecks) {
    assert.equal((await sheetsMod.default(r)).status, 401, `Unauth sheets ${r.method} ${r.url} muss 401 liefern`);
  }

  // Unauthentifizierte Zugriffe auf maps.mjs -> überall 401
  for (const action of ["load", "mutate", "presence", "ephemeral", "watch", "image", "images"]) {
    const r = await mapsMod.default(makeReq("POST", MAPS_URL, { action, campId: "camp1", ...spoofBody }, spoofHeaders));
    assert.equal(r.status, 401, `Unauth maps ${action} muss 401 liefern`);
  }

  // Unauthentifizierte Zugriffe auf sheet-room.mjs -> 401
  const charsStore = {
    async get(k, o) { const v = chars.get(k); return v === undefined ? null : (o?.type === "json" ? JSON.parse(JSON.stringify(v)) : v); },
    async setJSON(k, v) { chars.set(k, JSON.parse(JSON.stringify(v))); },
    async delete(k) { chars.delete(k); },
    async list(o) { const p = o?.prefix || ""; return { blobs: [...chars.keys()].filter((k) => k.startsWith(p)).map((key) => ({ key })) }; }
  };
  for (const action of ["sheetRoomPull", "sheetRoomPush"]) {
    const r = await sheetRoomMod.handleSheetRoom(charsStore, { action, charId: "ch_1", ...spoofBody }, makeReq("POST", SHEETS_URL, null, spoofHeaders));
    assert.equal(r.status, 401, `Unauth sheet-room ${action} muss 401 liefern`);
  }

  // mustChangePassword === true -> 403 auf allen 3 Backends
  assert.equal((await sheetsMod.default(makeReq("GET", SHEETS_URL, null, { Cookie: bobMustPwCookie }))).status, 403);
  assert.equal((await mapsMod.default(makeReq("POST", MAPS_URL, { action: "load", campId: "camp1" }, { Cookie: bobMustPwCookie }))).status, 403);
  assert.equal((await sheetRoomMod.handleSheetRoom(charsStore, { action: "sheetRoomPull", charId: "ch_1" }, makeReq("POST", SHEETS_URL, null, { Cookie: bobMustPwCookie }))).status, 403);

  // Regulär eingeloggter Nicht-Admin Bob mit gespoofter Admin-Identität -> ignoriert / 403
  assert.equal((await callAuth({ action: "changePassword", currentPassword: pwReset.data.tempPassword, newPassword: "BobNewPassword9" }, { cookie: bobMustPwCookie, ip: "198.51.100.53" })).status, 200);
  const bobCleanCk = cookiePairFromRes((await callAuth({ action: "login", username: "Bob", password: "BobNewPassword9" }, { ip: "198.51.100.54" })).res, "__Host-st_session");
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "exportBackup", ...spoofBody }, { Cookie: bobCleanCk, ...spoofHeaders }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?trashed=1`, null, { Cookie: bobCleanCk, ...spoofHeaders }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "ch_1", profile: { name: "BobSpoof" }, ...spoofBody }, { Cookie: bobCleanCk, ...spoofHeaders }))).status, 403);
  assert.ok(authMap.has("user:snikkas"));
  assert.equal(bobCookie.length > 0, true);

  passed++;
  console.log("✓ Security #10: Zero-Trust 401/403 Session-Gate & Anti-Spoofing auf allen 3 Backends");
})();

// 11. Verschärfte ACLs, Feedback-Isolation, Registry-Sanitizer, Co-Admin-Schutz, Self-Rename & maps.mjs Session-Bindung
await (async () => {
  resetStores();
  const chars = globalThis.__MOCK_STORES__.get("scherbensturm-chars");

  const snkCookie = cookiePairFromRes((await callAuth({ action: "register", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.60" })).res, "__Host-st_session");
  const invCode = (await callAuth({ action: "setInviteCode", generate: true }, { cookie: snkCookie })).data.inviteCode;
  const aliceCookie = cookiePairFromRes((await callAuth({ action: "register", username: "Alice", password: "AlicePassword1", inviteCode: invCode }, { ip: "198.51.100.61" })).res, "__Host-st_session");
  const bobCookie = cookiePairFromRes((await callAuth({ action: "register", username: "Bob", password: "BobPassword12", inviteCode: invCode }, { ip: "198.51.100.62" })).res, "__Host-st_session");
  const gmCookie = cookiePairFromRes((await callAuth({ action: "register", username: "gm_tom", password: "GmTomPassword1", inviteCode: invCode }, { ip: "198.51.100.63" })).res, "__Host-st_session");

  // 11a. Registry-Sanitizer auch bei leerer DB (prevBlob === null)
  chars.delete("_lobby_meta_registry_");
  const bobEmptyReg = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: {
      adminHash: "evil_hash",
      coAdmins: ["bob"],
      gmUsers: ["bob"],
      lobbyLogo: "https://evil.example/logo.png",
      deletedCharIds: ["ch_bob"],
      users: { Bob: { id: "u_bob" }, Snikkas: { id: "u_evil" } },
      campaigns: [{ id: "camp_evil", name: "Fake", gmUsers: ["bob"] }],
      claims: { ch_foreign: "Bob" },
      enemyMeta: { npc_1: { isEnemy: true } }
    }
  }, { Cookie: bobCookie }));
  assert.equal(bobEmptyReg.status, 200);
  const seededAfterBob = chars.get("_lobby_meta_registry_").registry;
  assert.equal(seededAfterBob.adminHash, undefined);
  assert.equal(seededAfterBob.coAdmins, undefined);
  assert.deepEqual(seededAfterBob.gmUsers, []);
  assert.equal(seededAfterBob.lobbyLogo, "");
  assert.deepEqual(seededAfterBob.deletedCharIds, []);
  assert.equal(seededAfterBob.users.Snikkas, undefined, "Nicht-Admin darf fremden User auf leerer DB nicht anlegen");
  assert.equal(seededAfterBob.users.Bob, undefined, "Nicht-Admin darf nicht einmal unexistierende Keys frei injizieren");
  assert.deepEqual(seededAfterBob.campaigns, []);
  assert.deepEqual(seededAfterBob.claims, {});
  assert.deepEqual(seededAfterBob.enemyMeta, {});

  // Alice als Co-Admin ernennen & realistische Daten anlegen (Bob ist normaler Spieler!)
  assert.equal((await callAuth({ action: "setCoAdmin", targetUser: "Alice", enabled: true }, { cookie: snkCookie })).status, 200);
  const fullReg = {
    adminHash: "legacy_secret_hash",
    gmUsers: ["gm_tom"],
    lobbyLogo: "data:image/png;base64,abc",
    deletedCharIds: ["ch_old"],
    users: {
      Snikkas: { id: "u_snk", avatar: "snk.png" },
      Alice: { id: "u_alice" },
      Bob: { id: "u_bob", nameHistory: [] }
    },
    campaigns: [
      { id: "camp_1", name: "Nord", gmUsers: ["gm_tom"], allowedUsers: ["bob", "alice"] }
    ],
    charCampaigns: { ch_bob: "camp_1", ch_unowned: "default", npc_hid: "camp_1", ch_trash: "default" },
    claims: { ch_bob: "Bob", ch_snk: "Snikkas" },
    enemyMeta: { npc_hid: { isEnemy: true, campaignIds: ["camp_1"], diceVisible: false } },
    publicNotes: { ch_bob: { owner: "Bob", content: "Notiz" } },
    diceFeed: [{ id: "df1", playerName: "Bob", text: "Wurf" }]
  };
  chars.set("_lobby_meta_registry_", { charId: "_lobby_meta_registry_", profile: { name: "__REGISTRY__" }, registry: fullReg });
  chars.set("ch_bob", {
    charId: "ch_bob", owner: "Bob", campaignId: "camp_1", profile: { name: "Bobs Held" },
    campNoteFolders: [{ id: "f1", name: "Privat", isPublic: false }, { id: "f2", name: "Offen", isPublic: true }],
    campaignNotes: [{ id: "n1", folderId: "f1", isPublic: false, title: "Geheim" }, { id: "n2", folderId: "f2", isPublic: true, title: "Offen" }]
  });
  chars.set("ch_snk", {
    charId: "ch_snk", owner: "Snikkas", campaignId: "default", profile: { name: "Snikkas Held" },
    campNoteFolders: [{ id: "f_priv", name: "Privat", isPublic: false }, { id: "f_pub", name: "Offen", isPublic: true }],
    campaignNotes: [{ id: "n_priv", folderId: "f_priv", isPublic: false, title: "Geheim" }, { id: "n_pub", folderId: "f_pub", isPublic: true, title: "Offen" }]
  });
  chars.set("ch_unowned", { charId: "ch_unowned", owner: "", campaignId: "default", profile: { name: "Herrenlos" } });
  chars.set("npc_hid", { charId: "npc_hid", sheetType: "enemy", profile: { name: "Geheimer Boss" }, enemyMeta: { isEnemy: true, campaignIds: ["camp_1"], diceVisible: false } });
  chars.set("ch_trash", { charId: "ch_trash", owner: "Bob", campaignId: "default", _trashed: true, profile: { name: "Gelöschter Held" } });
  chars.set("_feedback_store_", {
    charId: "_feedback_store_",
    feedback: {
      folders: [{ id: "fb_inbox", name: "Posteingang", isSystem: true }, { id: "fb_priv", name: "Admin-Ordner" }],
      items: [
        { id: "fb_bob", author: "Bob", folderId: "fb_inbox", title: "Bobs Wunsch", messages: [] },
        { id: "fb_snk", author: "Snikkas", folderId: "fb_priv", title: "Geheim-Admin-Feedback", messages: [] }
      ],
      backlog: [
        { id: "bl_bob", author: "Bob", text: "Bob Backlog" },
        { id: "bl_snk", author: "Snikkas", text: "Admin Backlog" }
      ]
    }
  });

  // 11b. Papierkorb, Power-Library & Patchnotes nur Admin
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?trashed=1`, null, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?trashed=1`, null, { Cookie: gmCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "listTrash" }, { Cookie: gmCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "restoreSheet", charId: "ch_trash" }, { Cookie: gmCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "permanentDeleteSheet", charId: "ch_trash" }, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "emptyTrash" }, { Cookie: gmCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_power_library_", packs: [] }, { Cookie: gmCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_patchnotes_", notes: [] }, { Cookie: gmCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?trashed=1`, null, { Cookie: aliceCookie }))).status, 200);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_power_library_", packs: [] }, { Cookie: snkCookie }))).status, 200);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_patchnotes_", notes: [] }, { Cookie: aliceCookie }))).status, 200);

  // 11c. Icons & Token-Marker nur Admin oder GM
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_custom_icons_", icons: {} }, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_token_markers_", items: [] }, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_custom_icons_", icons: {} }, { Cookie: gmCookie }))).status, 200);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_token_markers_", items: [] }, { Cookie: gmCookie }))).status, 200);

  // 11d. Feedback-Isolation (GET & POST)
  const bobFbGet = await (await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=_feedback_store_`, null, { Cookie: bobCookie }))).json();
  assert.deepEqual(bobFbGet.feedback.items.map((x) => x.id), ["fb_bob"], "Nicht-Admin liest nur eigenes Feedback");
  assert.deepEqual(bobFbGet.feedback.backlog.map((x) => x.id), ["bl_bob"], "Nicht-Admin liest nur eigenes Backlog");
  const bobFbPost = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_feedback_store_",
    feedback: {
      folders: [{ id: "hack", name: "Hack" }],
      items: [{
        id: "fb_new_bob",
        author: "Snikkas",
        folderId: "fb_priv",
        title: "Spoof",
        messages: [{ id: "m1", author: "Snikkas", isAdmin: true, text: "Fake Admin" }]
      }],
      backlog: []
    }
  }, { Cookie: bobCookie }));
  assert.equal(bobFbPost.status, 200);
  const storedFb = chars.get("_feedback_store_").feedback;
  assert.ok(storedFb.items.some((x) => x.id === "fb_snk"), "Fremdes Feedback bleibt erhalten");
  const newBobFb = storedFb.items.find((x) => x.id === "fb_new_bob");
  assert.equal(newBobFb.author, "Bob", "Autor wird serverseitig erzwungen");
  assert.equal(newBobFb.folderId, "fb_inbox", "Ordner wird auf fb_inbox erzwungen");
  assert.equal(newBobFb.messages[0].isAdmin, false, "isAdmin auf Nachricht wird auf false erzwungen");
  assert.equal(storedFb.folders.some((f) => f.id === "fb_priv"), true, "Admin-Ordner bleiben erhalten");

  // 11e. Co-Admin explizites _deleted: true auf Snikkas -> 403
  const coDelReg = JSON.parse(JSON.stringify(chars.get("_lobby_meta_registry_").registry));
  coDelReg.users.Snikkas = { _deleted: true };
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: coDelReg
  }, { Cookie: aliceCookie }))).status, 403, "Co-Admin darf Snikkas nicht explizit löschen");

  // 11e2. Nicht-Admin Bob darf fremden Claim (ch_snk) und NSC (npc_hid) nicht übernehmen, eigenen neuen Bogen aber claimen
  chars.set("ch_bob_new", { charId: "ch_bob_new", owner: "Bob", campaignId: "default", profile: { name: "Bobs Neuer" } });
  const claimAttemptReg = JSON.parse(JSON.stringify(chars.get("_lobby_meta_registry_").registry));
  claimAttemptReg.claims.ch_snk = "Bob";
  claimAttemptReg.claims.npc_hid = "Bob";
  claimAttemptReg.claims.ch_bob_new = "Bob";
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: claimAttemptReg
  }, { Cookie: bobCookie }))).status, 200);
  const claimsAfterAttempt = chars.get("_lobby_meta_registry_").registry.claims;
  assert.equal(claimsAfterAttempt.ch_snk, "Snikkas", "Fremder Claim bleibt geschützt");
  assert.equal(claimsAfterAttempt.npc_hid, undefined, "NSC darf nicht von Spieler geclaimt werden");
  assert.equal(claimsAfterAttempt.ch_bob_new, "Bob", "Eigener neu gespeicherter Bogen darf geclaimt werden");

  // 11f. Lobby-Liste & GET ?id= Sichtbarkeit, Soft-Delete & Papierkorb-Schutz
  const bobLobby = await (await sheetsMod.default(makeReq("GET", SHEETS_URL, null, { Cookie: bobCookie }))).json();
  assert.ok(!bobLobby.some((x) => x.id === "npc_hid"), "Versteckter NSC taucht nicht in Lobby-Liste für Spieler auf");
  const snkLobby = await (await sheetsMod.default(makeReq("GET", SHEETS_URL, null, { Cookie: snkCookie }))).json();
  assert.ok(snkLobby.some((x) => x.id === "npc_hid"), "Admin sieht versteckten NSC in Lobby-Liste");
  const bobGetSnk = await (await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=ch_snk`, null, { Cookie: bobCookie }))).json();
  assert.deepEqual(bobGetSnk.campaignNotes.map((n) => n.id), ["n_pub"], "Private Notizen für fremden Spieler immer gefiltert");
  const gmGetSnk = await (await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=ch_snk`, null, { Cookie: gmCookie }))).json();
  assert.deepEqual(gmGetSnk.campaignNotes.map((n) => n.id), ["n_pub"], "Private Notizen auf default-Bogen auch für globalen GM gefiltert");
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=npc_hid`, null, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=ch_trash`, null, { Cookie: bobCookie }))).status, 404);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "ch_trash", owner: "Bob", profile: { name: "Revive" } }, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "deltaResource", charId: "ch_trash", deltas: { lpCurrent: 1 } }, { Cookie: bobCookie }))).status, 404);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "applyStatus", charId: "ch_trash", ops: [{ op: "apply", k: "nass" }] }, { Cookie: bobCookie }))).status, 404);

  // Interne Keys gesperrt
  for (const internalKey of ["_lobby_sheets_index_", "_sheetpres_ch_bob", "_unknown_secret_"]) {
    assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=${internalKey}`, null, { Cookie: snkCookie }))).status, 403);
    assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: internalKey, hack: true }, { Cookie: snkCookie }))).status, 403);
    assert.equal((await sheetsMod.default(makeReq("DELETE", `${SHEETS_URL}?id=${internalKey}`, null, { Cookie: snkCookie }))).status, 403);
  }

  // Soft-Delete Berechtigungen
  assert.equal((await sheetsMod.default(makeReq("DELETE", `${SHEETS_URL}?id=ch_snk`, null, { Cookie: bobCookie }))).status, 403, "Fremder Spieler darf keinen fremden Bogen löschen");
  assert.equal((await sheetsMod.default(makeReq("DELETE", `${SHEETS_URL}?id=ch_unowned`, null, { Cookie: bobCookie }))).status, 403, "Spieler darf herrenlosen Bogen nicht löschen");
  assert.equal((await sheetsMod.default(makeReq("DELETE", `${SHEETS_URL}?id=ch_bob`, null, { Cookie: gmCookie }))).status, 200, "Kampagnen-GM darf Kampagnenbogen soft-deleten");
  assert.equal(chars.get("ch_bob")._trashed, true);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "restoreSheet", charId: "ch_bob" }, { Cookie: aliceCookie }))).status, 200);

  // 11g. Self-Rename migriert Registry (inkl. GM-Listen) & Feedback serverseitig und bewahrt Ownership
  const regPreRen = chars.get("_lobby_meta_registry_").registry;
  regPreRen.gmUsers.push("Bob");
  regPreRen.campaigns[0].gmUsers.push("Bob");
  const renRes = await callAuth({ action: "renameUser", oldName: "Bob", newName: "Bobby" }, { cookie: bobCookie, ip: "198.51.100.64" });
  assert.equal(renRes.status, 200);
  const bobbyCookie = cookiePairFromRes(renRes.res, "__Host-st_session");
  const regAfterRen = chars.get("_lobby_meta_registry_").registry;
  assert.equal(regAfterRen.users.Bobby?.id, "u_bob");
  assert.equal(regAfterRen.claims.ch_bob, "Bobby");
  assert.ok(regAfterRen.gmUsers.includes("Bobby"));
  assert.ok(regAfterRen.campaigns[0].gmUsers.includes("Bobby"));
  assert.ok(regAfterRen.campaigns[0].allowedUsers.includes("Bobby"));
  assert.equal(regAfterRen.publicNotes.ch_bob.owner, "Bobby");
  assert.equal(regAfterRen.diceFeed[0].playerName, "Bobby");
  const fbAfterRen = chars.get("_feedback_store_").feedback;
  assert.equal(fbAfterRen.items.find((x) => x.id === "fb_bob").author, "Bobby");
  assert.equal(fbAfterRen.backlog.find((x) => x.id === "bl_bob").author, "Bobby");
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { ...chars.get("ch_bob"), owner: "Bobby", profile: { name: "Bobbys Held" } }, { Cookie: bobbyCookie }))).status, 200);

  // 11h. maps.mjs presence / ephemeral / watch nutzen Session-User statt body.actorUser/body.user
  const presRes = await mapsMod.default(makeReq("POST", MAPS_URL, {
    action: "presence", campId: "camp_1", mapId: "map_1", actorUser: "Snikkas", user: "Snikkas", cursor: { x: 10, y: 20 }
  }, { Cookie: bobbyCookie }));
  assert.equal(presRes.status, 200);
  const presData = await presRes.json();
  assert.ok(presData.presence.every((p) => String(p.user || "").toLowerCase() === "bobby"), "maps presence ignoriert gespooften user");

  const ephRes = await mapsMod.default(makeReq("POST", MAPS_URL, {
    action: "ephemeral", campId: "camp_1", mapId: "map_1", op: "ping", x: 1, y: 2, actorUser: "Snikkas", user: "Snikkas"
  }, { Cookie: bobbyCookie }));
  assert.equal(ephRes.status, 200);
  const ephData = await ephRes.json();
  const pings = Array.isArray(ephData.pings) ? ephData.pings : [];
  assert.ok(pings.length === 0 || pings.every((p) => String(p.user || "").toLowerCase() === "bobby"), "maps ephemeral ignoriert gespooften user");

  const watchRes = await mapsMod.default(makeReq("POST", MAPS_URL, {
    action: "watch", campId: "camp_1", op: "join", actorUser: "Snikkas", user: "Snikkas"
  }, { Cookie: bobbyCookie }));
  assert.equal(watchRes.status, 200);
  const watchData = await watchRes.json();
  const listeners = Array.isArray(watchData.watch?.listeners) ? watchData.watch.listeners : [];
  assert.ok(listeners.every((l) => String(l.name || l.user || "").toLowerCase() === "bobby"), "maps watch ignoriert gespooften user");

  passed++;
  console.log("✓ Security #11: Verschärfte ACLs, Feedback-Isolation, Registry-Sanitizer, Self-Rename & maps.mjs Session-Bindung");
})();

// 12. 1-Klick-Admin-JSON-Backup (exportBackup) ohne Auth-Secrets
await (async () => {
  resetStores();
  const authMap = globalThis.__MOCK_STORES__.get("scherbensturm-auth");
  const chars = globalThis.__MOCK_STORES__.get("scherbensturm-chars");

  const snkCookie = cookiePairFromRes((await callAuth({ action: "register", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.80" })).res, "__Host-st_session");
  const invCode = (await callAuth({ action: "setInviteCode", generate: true }, { cookie: snkCookie })).data.inviteCode;
  const aliceCookie = cookiePairFromRes((await callAuth({ action: "register", username: "Alice", password: "AlicePassword1", inviteCode: invCode }, { ip: "198.51.100.81" })).res, "__Host-st_session");
  const bobCookie = cookiePairFromRes((await callAuth({ action: "register", username: "Bob", password: "BobPassword12", inviteCode: invCode }, { ip: "198.51.100.82" })).res, "__Host-st_session");
  const gmCookie = cookiePairFromRes((await callAuth({ action: "register", username: "gm_tom", password: "GmTomPassword1", inviteCode: invCode }, { ip: "198.51.100.83" })).res, "__Host-st_session");
  assert.equal((await callAuth({ action: "setCoAdmin", targetUser: "Alice", enabled: true }, { cookie: snkCookie })).status, 200);

  // Snikkas aktiviert zusätzlich 2FA -> prüfe, dass keine TOTP-/Backup-Secrets im Backup landen
  const st = await callAuth({ action: "totpSetupStart" }, { cookie: snkCookie });
  const cf = await callAuth({ action: "totpSetupConfirm", code: authCrypto.totpAt(st.data.secret, Math.floor(Date.now() / 1000 / 30), 6) }, { cookie: snkCookie });
  const snk2faCookie = cookiePairFromRes(cf.res, "__Host-st_session");
  assert.ok(authMap.get("user:snikkas")?.totp?.enabled);

  chars.set("_lobby_meta_registry_", {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: {
      adminHash: "SECRET_ADMIN_HASH_999",
      gmUsers: ["gm_tom"],
      campaigns: [{ id: "camp_bkp", name: "Backup-Welt", gmUsers: ["gm_tom"], allowedUsers: ["bob"] }],
      users: {
        Snikkas: { id: "u_snk", passHash: "LEGACY_SNK_HASH" },
        Bob: { id: "u_bob", passHash: "LEGACY_BOB_HASH" }
      }
    }
  });
  chars.set("ch_active", { charId: "ch_active", owner: "Bob", profile: { name: "Aktiver Held" } });
  chars.set("ch_trash", { charId: "ch_trash", owner: "Bob", _trashed: true, profile: { name: "Alter Held" } });
  chars.set("_power_library_", { charId: "_power_library_", packs: [{ id: "p1" }] });
  chars.set("_lobby_sheets_index_", { entries: {} });
  chars.set("_sheetpres_ch_active", { users: [] });

  // ACLs
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "exportBackup" }))).status, 401);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "exportBackup" }, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "exportBackup" }, { Cookie: gmCookie }))).status, 403);

  const coRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "exportBackup" }, { Cookie: aliceCookie }));
  assert.equal(coRes.status, 200);
  const snkRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "exportBackup" }, { Cookie: snk2faCookie }));
  assert.equal(snkRes.status, 200);
  const data = await snkRes.json();
  assert.equal(data.ok, true);
  const bkp = data.backup;
  assert.equal(bkp.schema, "scherbensturm-cloud-backup-v1");
  assert.deepEqual(bkp.counts, { sheets: 1, archivedSheets: 0, trashedSheets: 1, users: 2, campaigns: 1 });
  assert.ok(bkp.sheets.ch_active && !bkp.sheets.ch_trash);
  assert.ok(bkp.trashedSheets.ch_trash);
  assert.ok(bkp.systemStores._power_library_);
  assert.equal(bkp.sheets._lobby_sheets_index_, undefined);
  assert.equal(bkp.systemStores._lobby_sheets_index_, undefined);
  assert.equal(bkp.sheets._sheetpres_ch_active, undefined);
  assert.ok(bkp.skippedKeys.includes("_lobby_sheets_index_") && bkp.skippedKeys.includes("_sheetpres_ch_active"));

  const serialized = JSON.stringify(bkp);
  for (const forbidden of ["adminHash", "passHash", "SECRET_ADMIN_HASH_999", "LEGACY_SNK_HASH", "LEGACY_BOB_HASH", "scrypt$", "passwordHash", "totp", "backupCodes", "inviteCodeHash", st.data.secret]) {
    assert.ok(!serialized.includes(forbidden), `Backup darf kein Geheimfeld '${forbidden}' enthalten`);
  }

  passed++;
  console.log("✓ Security #12: 1-Klick-Admin-JSON-Backup (ACL, Inhalt, Ausschlüsse & 0 Secrets)");
})();

// 13. ntfy.sh Live-Relay 256-Bit-Topic, Rotation & Deaktivierung
await (async () => {
  resetStores();

  // Ungemeldet darf niemals ein Live-Topic geliefert werden
  const unauthMe = await callAuth({ action: "me" }, { ip: "198.51.100.90" });
  assert.equal(unauthMe.status, 200);
  assert.equal(unauthMe.data.authenticated, false);
  assert.equal(unauthMe.data.liveDiceTopic, undefined, "Ungemeldet erhält kein Live-Topic");

  // Nach Registrierung/Login wird automatisch ein 256-Bit-Topic erzeugt
  const snkReg = await callAuth({ action: "register", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.90" });
  assert.equal(snkReg.status, 201);
  const snkCookie = cookiePairFromRes(snkReg.res, "__Host-st_session");
  assert.equal(snkReg.data.liveRelayEnabled, true);
  assert.match(snkReg.data.liveDiceTopic, /^st_live_[A-Za-z0-9_-]{43}$/, "256-Bit Live-Topic (Base64url) wird automatisch erzeugt");
  assert.ok(snkReg.data.liveDiceTopic.length <= 64, "Live-Topic bleibt unter dem 64-Zeichen-Limit von ntfy.sh");
  const topic1 = snkReg.data.liveDiceTopic;

  // Normaler Spieler erhält dasselbe Gruppen-Topic, darf aber setLiveRelay nicht aufrufen
  const invCode = (await callAuth({ action: "setInviteCode", generate: true }, { cookie: snkCookie })).data.inviteCode;
  const bobReg = await callAuth({ action: "register", username: "Bob", password: "BobPassword12", inviteCode: invCode }, { ip: "198.51.100.91" });
  assert.equal(bobReg.status, 201);
  assert.equal(bobReg.data.liveDiceTopic, topic1, "Gruppenmitglieder teilen dasselbe 256-Bit-Topic");
  const bobCookie = cookiePairFromRes(bobReg.res, "__Host-st_session");

  assert.equal((await callAuth({ action: "setLiveRelay", rotate: true }, { cookie: bobCookie })).status, 403, "Spieler darf Topic nicht rotieren");
  assert.equal((await callAuth({ action: "setLiveRelay", enabled: false }, { cookie: bobCookie })).status, 403, "Spieler darf Live-Relay nicht deaktivieren");
  assert.equal((await callAuth({ action: "setLiveRelay", rotate: true })).status, 401, "Ungemeldet darf Live-Relay nicht ändern");

  // Admin rotiert Topic -> neues, anderes 256-Bit-Topic
  const rotRes = await callAuth({ action: "setLiveRelay", rotate: true }, { cookie: snkCookie });
  assert.equal(rotRes.status, 200);
  assert.equal(rotRes.data.rotated, true);
  assert.match(rotRes.data.liveDiceTopic, /^st_live_[A-Za-z0-9_-]{43}$/);
  assert.notEqual(rotRes.data.liveDiceTopic, topic1, "Rotiertes Topic unterscheidet sich vom alten Topic");
  const topic2 = rotRes.data.liveDiceTopic;

  // Admin deaktiviert externes Live-Relay -> me liefert enabled=false & leeres Topic
  const offRes = await callAuth({ action: "setLiveRelay", enabled: false }, { cookie: snkCookie });
  assert.equal(offRes.status, 200);
  assert.equal(offRes.data.liveRelayEnabled, false);
  assert.equal(offRes.data.liveDiceTopic, "");

  const bobMeOff = await callAuth({ action: "me" }, { cookie: bobCookie });
  assert.equal(bobMeOff.data.liveRelayEnabled, false);
  assert.equal(bobMeOff.data.liveDiceTopic, "", "Deaktiviertes Live-Relay liefert kein Topic mehr aus");

  // Wieder aktivieren -> gültiges 256-Bit-Topic zurück
  const onRes = await callAuth({ action: "setLiveRelay", enabled: true }, { cookie: snkCookie });
  assert.equal(onRes.status, 200);
  assert.equal(onRes.data.liveRelayEnabled, true);
  assert.equal(onRes.data.liveDiceTopic, topic2);

  passed++;
  console.log("✓ Security #13: 256-Bit Live-Relay-Topic, Rotation, ACL & komplette ntfy.sh-Abschaltung");
})();

// 14. SVG-Upload-Sanitizer, safeImgUrl/safeCssUrl & Server-Medien-Validierung in sheets.mjs
await (async () => {
  resetStores();
  const utilsMod = await import("../js/utils.js");
  const { sanitizeSvgMarkup, sanitizeSvgDataUrl, safeImgUrl, safeCssUrl } = utilsMod;

  const cleanSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#38bdf8"/></svg>`;
  assert.ok(sanitizeSvgMarkup(cleanSvg).includes("<svg"), "Sauberes SVG wird akzeptiert");
  const cleanB64 = `data:image/svg+xml;base64,${Buffer.from(cleanSvg, "utf8").toString("base64")}`;
  const cleanedDataUrl = sanitizeSvgDataUrl(cleanB64);
  assert.ok(cleanedDataUrl.startsWith("data:image/svg+xml;charset=utf-8,"), "Sauberes Base64-SVG wird sicher re-enkodiert");

  const badSvgs = [
    `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`,
    `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><circle r="5"/></svg>`,
    `<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><body><img src=x onerror=alert(1)></body></foreignObject></svg>`,
    `<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><rect width="10" height="10"/></a></svg>`,
    `<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/track.png"/></svg>`,
    `<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg>&xxe;</svg>`
  ];
  for (const evil of badSvgs) {
    assert.equal(sanitizeSvgMarkup(evil), "", `Bösartiges SVG wird blockiert: ${evil.slice(0, 48)}`);
    const evilB64 = `data:image/svg+xml;base64,${Buffer.from(evil, "utf8").toString("base64")}`;
    assert.equal(safeImgUrl(evilB64), "", "Bösartige SVG-Data-URL wird durch safeImgUrl blockiert");
  }

  assert.equal(safeImgUrl("javascript:alert(1)"), "");
  assert.equal(safeImgUrl("data:text/html;base64,PHNjcmlwdD4="), "");
  assert.equal(safeImgUrl("data:image/png;base64,iVBORw0KGgo="), "data:image/png;base64,iVBORw0KGgo=");
  assert.equal(safeCssUrl(`https://example.com/a.png") ; background:red`), "");
  assert.equal(safeCssUrl("data:image/png;base64,iVBORw0KGgo="), "data:image/png;base64,iVBORw0KGgo=");

  // Serverseitige Prüfung in sheets.mjs für _custom_icons_ und _token_markers_
  const snkCookie = cookiePairFromRes((await callAuth({ action: "register", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.92" })).res, "__Host-st_session");
  const evilIconUrl = `data:image/svg+xml;base64,${Buffer.from(badSvgs[0], "utf8").toString("base64")}`;
  assert.equal(
    (await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_custom_icons_", icons: { status_nass: evilIconUrl } }, { Cookie: snkCookie }))).status,
    400,
    "Server blockt bösartiges SVG in _custom_icons_"
  );
  assert.equal(
    (await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_token_markers_", items: [{ id: "m1", url: "javascript:alert(1)" }] }, { Cookie: snkCookie }))).status,
    400,
    "Server blockt javascript:-URL in _token_markers_"
  );
  assert.equal(
    (await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_custom_icons_", icons: { status_nass: cleanedDataUrl } }, { Cookie: snkCookie }))).status,
    200,
    "Server akzeptiert sauberes SVG in _custom_icons_"
  );
  assert.equal(
    (await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_token_markers_", items: [{ id: "m1", url: "data:image/png;base64,iVBORw0KGgo=" }] }, { Cookie: snkCookie }))).status,
    200,
    "Server akzeptiert sauberes PNG in _token_markers_"
  );

  passed++;
  console.log("✓ Security #14: SVG-Sanitizer, safeImgUrl/safeCssUrl & Server-Medien-Validierung (400/200)");
})();

// 15. YouTube 2-Klick-Schutz, WebRTC Opt-out & CSP-/Datenschutz-Header
await (async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");

  // 15a. WebRTC Opt-out: Bei enabled=false darf RTCPeerConnection niemals instanziiert werden
  const rtcMod = await import("../js/map-rtc.js");
  let rtcConstructed = 0;
  const prevWin = globalThis.window;
  globalThis.window = {
    RTCPeerConnection: class FakeRtc {
      constructor() { rtcConstructed++; }
    }
  };
  try {
    rtcMod.initMapRtc({
      tabId: "tab_a",
      enabled: false,
      getCampId: () => "camp_1",
      getMapId: () => "map_1",
      getExpectedPeerCount: () => 2,
      sendSignal: () => {},
      onPacket: () => {}
    });
    assert.equal(rtcMod.isMapRtcEnabled(), false);
    assert.equal(rtcMod.getRtcStats().enabled, false);
    rtcMod.handleMapRtcSignal({ id: "s1", campId: "camp_1", mapId: "map_1", from: "tab_z", kind: "hello" });
    rtcMod.handleMapRtcSignal({ id: "s2", campId: "camp_1", mapId: "map_1", from: "tab_z", kind: "offer", sdp: "v=0" });
    assert.equal(rtcConstructed, 0, "Deaktiviertes WebRTC darf keine RTCPeerConnection/STUN-Anfrage öffnen");
    rtcMod.destroyMapRtc({ sendBye: false });
  } finally {
    globalThis.window = prevWin;
  }

  // 15b. YouTube 2-Klick-Schutz: Vor Freigabe keine i.ytimg.com-Thumbnails
  if (typeof globalThis.localStorage === "undefined") {
    globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
  const watchMod = await import("../js/map-watch.js");
  assert.equal(watchMod.hasYoutubeConsent(), false, "YouTube 2-Klick-Freigabe ist standardmäßig aus");
  const sideHtml = watchMod.watchSideHtml();
  assert.ok(!sideHtml.includes("i.ytimg.com"), "Sidebar enthält vor Freigabe keine externen YouTube-Thumbnails");
  assert.ok(sideHtml.includes("2-Klick-Datenschutz"), "Sidebar weist auf 2-Klick-Datenschutz hin");

  // 15c. netlify.toml Security-Header & CSP-Direktiven prüfen
  const toml = fs.readFileSync(path.resolve(process.cwd(), "netlify.toml"), "utf8");
  for (const directive of [
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "X-Robots-Tag",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "worker-src 'self'",
    "manifest-src 'self'"
  ]) {
    assert.ok(toml.includes(directive), `netlify.toml enthält Sicherheitsdirektive: ${directive}`);
  }

  passed++;
  console.log("✓ Security #15: YouTube 2-Klick-Schutz, WebRTC Opt-out & CSP-/Header-Verifikation");
})();

// 16. Abschluss-Audit: mustChangePassword-Vollsperre, exklusive Snikkas-Admin-Matrix, CSRF-Origin & 404-Schutz
await (async () => {
  resetStores();

  // Bootstrap Snikkas + Einladungscode + Accounts (CoAdmin, CampGM, Player)
  const rSnikkas = await callAuth({ action: "register", username: "Snikkas", password: "SnikkasStrong!2026" });
  assert.equal(rSnikkas.status, 201);
  const snikkasCookie = cookiePairFromRes(rSnikkas.res, "__Host-st_session");

  const rInv = await callAuth({ action: "setInviteCode", inviteCode: "AUDIT-CODE-2026" }, { cookie: snikkasCookie });
  assert.equal(rInv.status, 200);

  const rCo = await callAuth({ action: "register", username: "CoAdmin", password: "CoAdminStrong!2026", inviteCode: "AUDIT-CODE-2026" });
  assert.equal(rCo.status, 201);
  const rGm = await callAuth({ action: "register", username: "CampGM", password: "CampGmStrong!2026", inviteCode: "AUDIT-CODE-2026" });
  assert.equal(rGm.status, 201);
  const gmCookie = cookiePairFromRes(rGm.res, "__Host-st_session");
  const rPlayer = await callAuth({ action: "register", username: "Player", password: "PlayerStrong!2026", inviteCode: "AUDIT-CODE-2026" });
  assert.equal(rPlayer.status, 201);
  const playerCookie = cookiePairFromRes(rPlayer.res, "__Host-st_session");

  // CampGM als globaler & Kampagnen-GM in der Registry eintragen (aber KEIN Admin!)
  const charsStore = globalThis.__MOCK_STORES__.get("scherbensturm-chars");
  const regBlob = charsStore.get("_lobby_meta_registry_") || { charId: "_lobby_meta_registry_", registry: {} };
  regBlob.registry = {
    ...(regBlob.registry || {}),
    gmUsers: ["CampGM"],
    campaigns: [
      { id: "default", name: "Allgemein", allowedUsers: [], gmUsers: [] },
      { id: "camp_1", name: "Testkampagne", allowedUsers: ["Player", "CampGM"], gmUsers: ["CampGM"] }
    ]
  };
  charsStore.set("_lobby_meta_registry_", regBlob);

  // Snikkas ernennt CoAdmin, setzt danach dessen Passwort zurück -> mustChangePassword: true
  const rPromote = await callAuth({ action: "setCoAdmin", targetUser: "CoAdmin", enabled: true }, { cookie: snikkasCookie });
  assert.equal(rPromote.status, 200);
  const rResetCo = await callAuth({ action: "adminResetPassword", targetUser: "CoAdmin" }, { cookie: snikkasCookie });
  assert.equal(rResetCo.status, 200);
  const tempPw = rResetCo.data.tempPassword;
  assert.ok(tempPw && tempPw.length >= 10);

  const rCoTempLogin = await callAuth({ action: "login", username: "CoAdmin", password: tempPw });
  assert.equal(rCoTempLogin.status, 200);
  assert.equal(rCoTempLogin.data.mustChangePassword, true);
  assert.equal(rCoTempLogin.data.inviteCode, undefined, "mustChangePassword-Session darf keinen inviteCode leaken");
  assert.equal(rCoTempLogin.data.coAdmins, undefined, "mustChangePassword-Session darf keine coAdmins leaken");
  assert.equal(rCoTempLogin.data.usersWith2fa, undefined, "mustChangePassword-Session darf keine usersWith2fa leaken");
  assert.equal(rCoTempLogin.data.liveDiceTopic, undefined, "mustChangePassword-Session darf kein liveDiceTopic leaken");
  const coTempCookie = cookiePairFromRes(rCoTempLogin.res, "__Host-st_session");

  // Alle 11 geschützten Auth-Aktionen müssen bei mustChangePassword=true mit HTTP 403 blockiert werden
  const blockedActions = [
    { action: "adminResetPassword", targetUser: "Player" },
    { action: "setCoAdmin", targetUser: "Player", enabled: true },
    { action: "setInviteCode", inviteCode: "HACKED-2026" },
    { action: "setLiveRelay", enabled: false },
    { action: "renameUser", oldName: "CoAdmin", newName: "CoAdmin2" },
    { action: "adminDeleteUser", targetUser: "Player" },
    { action: "totpSetupStart" },
    { action: "totpSetupConfirm", code: "123456" },
    { action: "totpDisable", password: tempPw, code: "123456" },
    { action: "regenerateBackupCodes", password: tempPw, code: "123456" },
    { action: "adminReset2fa", targetUser: "Player" }
  ];
  for (const payload of blockedActions) {
    const res = await callAuth(payload, { cookie: coTempCookie });
    assert.equal(res.status, 403, `mustChangePassword muss ${payload.action} mit 403 blockieren (war ${res.status})`);
    assert.equal(res.data.mustChangePassword, true, `${payload.action} meldet mustChangePassword: true`);
  }

  // Nach Passwortänderung ist CoAdmin regulär aktiv, darf aber weiterhin weder Co-Admins verwalten noch Snikkas antasten
  const rCoChangePw = await callAuth(
    { action: "changePassword", currentPassword: tempPw, newPassword: "CoAdminFresh!2026" },
    { cookie: coTempCookie }
  );
  assert.equal(rCoChangePw.status, 200);
  const coCookie = cookiePairFromRes(rCoChangePw.res, "__Host-st_session");

  assert.equal((await callAuth({ action: "setCoAdmin", targetUser: "Player", enabled: true }, { cookie: coCookie })).status, 403);
  assert.equal((await callAuth({ action: "adminResetPassword", targetUser: "Snikkas" }, { cookie: coCookie })).status, 403);
  assert.equal((await callAuth({ action: "adminDeleteUser", targetUser: "Snikkas" }, { cookie: coCookie })).status, 403);
  assert.equal((await callAuth({ action: "adminReset2fa", targetUser: "Snikkas" }, { cookie: coCookie })).status, 403);
  assert.equal((await callAuth({ action: "renameUser", oldName: "Snikkas", newName: "Snikkas" }, { cookie: coCookie })).status, 403);

  // CoAdmin wieder entfernen -> ab jetzt ist ausschließlich Snikkas Admin!
  const rDemote = await callAuth({ action: "setCoAdmin", targetUser: "CoAdmin", enabled: false }, { cookie: snikkasCookie });
  assert.equal(rDemote.status, 200);
  assert.deepEqual(rDemote.data.coAdmins, []);

  // Exklusive Admin-Matrix: Player, CampGM und entzogener Ex-CoAdmin erhalten 403 auf JEDE Admin-Funktion
  for (const [label, cookie] of [["Player", playerCookie], ["CampGM", gmCookie], ["Ex-CoAdmin", coCookie]]) {
    const meRes = await callAuth({ action: "me" }, { cookie });
    assert.equal(meRes.data.isAdmin, false, `${label} darf kein Admin sein`);
    assert.equal(meRes.data.isSuperAdmin, false, `${label} darf kein Super-Admin sein`);
    assert.equal(meRes.data.inviteCode, undefined, `${label} darf keinen inviteCode sehen`);

    for (const payload of [
      { action: "setCoAdmin", targetUser: "Player", enabled: true },
      { action: "setInviteCode", inviteCode: "NOPE-123456" },
      { action: "setLiveRelay", enabled: false },
      { action: "adminResetPassword", targetUser: "Player" },
      { action: "adminDeleteUser", targetUser: "Player" },
      { action: "adminReset2fa", targetUser: "Player" }
    ]) {
      const aRes = await callAuth(payload, { cookie });
      assert.equal(aRes.status, 403, `${label} muss bei auth.${payload.action} HTTP 403 erhalten`);
    }

    for (const sheetBody of [
      { action: "listTrash" },
      { action: "restoreSheet", charId: "char_dummy" },
      { action: "permanentDeleteSheet", charId: "char_dummy" },
      { action: "emptyTrash" },
      { action: "exportBackup" },
      { charId: "_power_library_", powers: [] },
      { charId: "_patchnotes_", notes: [] }
    ]) {
      const sRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, sheetBody, { Cookie: cookie }));
      assert.equal(sRes.status, 403, `${label} muss bei sheets(${sheetBody.action || sheetBody.charId}) HTTP 403 erhalten`);
    }
    const trashGet = await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?trashed=1`, null, { Cookie: cookie }));
    assert.equal(trashGet.status, 403, `${label} muss bei GET ?trashed=1 HTTP 403 erhalten`);
  }

  // Cross-Origin CSRF-Guard auf allen drei Backends (selbst mit gültiger Snikkas-Session!)
  const evilHeaders = { Cookie: snikkasCookie, Origin: "https://evil.example" };
  assert.equal((await authMod.default(makeReq("POST", AUTH_URL, { action: "setLiveRelay", enabled: false }, evilHeaders))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "listTrash" }, evilHeaders))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("PATCH", SHEETS_URL, { charId: "char_x", key: "lpCurrent", delta: -1 }, evilHeaders))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("DELETE", `${SHEETS_URL}?id=char_x`, null, evilHeaders))).status, 403);
  assert.equal((await mapsMod.default(makeReq("POST", MAPS_URL, { action: "load", campId: "camp_1" }, evilHeaders))).status, 403);

  // Erlaubte Origin funktioniert weiterhin normal
  const okOriginRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "listTrash" }, {
    Cookie: snikkasCookie,
    Origin: "https://rollenspielassistent.de"
  }));
  assert.equal(okOriginRes.status, 200);
  assert.equal(okOriginRes.headers.get("access-control-allow-origin"), "https://rollenspielassistent.de");

  // netlify.toml 404-Schutz für interne Dateien & Verzeichnisse (bei publish = ".")
  const fs = await import("node:fs");
  const toml = fs.readFileSync(new URL("../netlify.toml", import.meta.url), "utf8");
  for (const shieldedPath of [
    "/scripts/*",
    "/docs/*",
    "/netlify/*",
    "/node_modules/*",
    "/.git/*",
    "/GEMINI.md",
    "/ANLEITUNG_NETLIFY.txt",
    "/package.json",
    "/package-lock.json",
    "/netlify.toml",
    "/.gitignore"
  ]) {
    const escaped = shieldedPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const blockRe = new RegExp(`\\[\\[redirects\\]\\][\\s\\S]{0,180}from\\s*=\\s*"${escaped}"[\\s\\S]{0,120}status\\s*=\\s*404[\\s\\S]{0,60}force\\s*=\\s*true`);
    assert.ok(blockRe.test(toml), `netlify.toml muss ${shieldedPath} per status = 404 & force = true schützen`);
  }
  assert.ok(!toml.includes('from = "/.netlify/*"'), "netlify.toml darf /.netlify/* (Functions) nicht blockieren");

  passed++;
  console.log("✓ Security #16: mustChangePassword-Vollsperre, exklusive Snikkas-Admin-Matrix, CSRF-Origin & 404-Schutz");
})();

// =====================================================================
// TEST 17: Beta-Umgebung (CORS, EXTRA_ALLOWED_ORIGINS, 2FA-Issuer, CSP & UI-Helper)
// =====================================================================
await (async () => {
  const prevExtra = process.env.EXTRA_ALLOWED_ORIGINS;
  const prevAppEnv = process.env.APP_ENV;
  const prevBranch = process.env.BRANCH;
  try {
    // 1. Beta-Domains erlaubt, fremde Subdomains/HTTP geblockt
    assert.equal(shared.isAllowedOrigin("https://beta.rollenspielassistent.de"), true);
    assert.equal(shared.isAllowedOrigin("https://rollenspielassistent-beta.netlify.app"), true);
    assert.equal(shared.isAllowedOrigin("https://deploy-preview-12--rollenspielassistent-beta.netlify.app"), true);
    assert.equal(shared.isAllowedOrigin("https://evil.rollenspielassistent.de"), false);
    assert.equal(shared.isAllowedOrigin("http://beta.rollenspielassistent.de"), false);

    // 2. EXTRA_ALLOWED_ORIGINS akzeptiert nur valide HTTPS-Origins (nie '*' oder http://)
    process.env.EXTRA_ALLOWED_ORIGINS = "https://custom-beta.netlify.app/, *, http://insecure.example, invalid";
    assert.equal(shared.isAllowedOrigin("https://custom-beta.netlify.app"), true);
    assert.equal(shared.isAllowedOrigin("*"), false);
    assert.equal(shared.isAllowedOrigin("http://insecure.example"), false);
    delete process.env.EXTRA_ALLOWED_ORIGINS;
    assert.equal(shared.isAllowedOrigin("https://custom-beta.netlify.app"), false);

    // 3. Beta-Erkennung und dynamischer 2FA-Issuer
    delete process.env.APP_ENV;
    delete process.env.BRANCH;
    assert.equal(shared.isBetaEnvironment(makeReq("POST", AUTH_URL, null, { Host: "rollenspielassistent.de" })), false);
    assert.equal(shared.isBetaEnvironment(makeReq("POST", AUTH_URL, null, { Origin: "https://beta.evil.example" })), false);
    assert.equal(shared.isBetaEnvironment(makeReq("POST", "https://beta.rollenspielassistent.de/.netlify/functions/auth", null, { Host: "beta.rollenspielassistent.de" })), true);

    resetStores();
    const regRes = await authMod.default(makeReq("POST", AUTH_URL, {
      action: "register",
      username: "Snikkas",
      password: "BetaIssuerPass!2026"
    }));
    assert.equal(regRes.status, 201);
    const cookie = cookiePairFromRes(regRes, "__Host-st_session");

    // Live-Request -> Issuer "Scherbensturm"
    const liveTotpRes = await authMod.default(makeReq("POST", AUTH_URL, { action: "totpSetupStart" }, {
      Cookie: cookie,
      Host: "rollenspielassistent.de",
      Origin: "https://rollenspielassistent.de"
    }));
    assert.equal(liveTotpRes.status, 200);
    const liveTotpBody = await liveTotpRes.json();
    assert.equal(liveTotpBody.issuer, "Scherbensturm");
    assert.ok(String(liveTotpBody.otpauthUri || "").includes("issuer=Scherbensturm"));

    // Beta-Request -> Issuer "Scherbensturm Beta"
    const betaTotpRes = await authMod.default(makeReq("POST", "https://beta.rollenspielassistent.de/.netlify/functions/auth", { action: "totpSetupStart" }, {
      Cookie: cookie,
      Host: "beta.rollenspielassistent.de",
      Origin: "https://beta.rollenspielassistent.de"
    }));
    assert.equal(betaTotpRes.status, 200);
    const betaTotpBody = await betaTotpRes.json();
    assert.equal(betaTotpBody.issuer, "Scherbensturm Beta");
    assert.ok(String(betaTotpBody.otpauthUri || "").includes("issuer=Scherbensturm%20Beta") || String(betaTotpBody.otpauthUri || "").includes("issuer=Scherbensturm+Beta"));

    // 4. Frontend-Beta-Helper (js/utils.js)
    const utilsMod = await import("../js/utils.js");
    assert.equal(utilsMod.isBetaHost("rollenspielassistent.de"), false);
    assert.equal(utilsMod.isBetaHost("www.rollenspielassistent.de"), false);
    assert.equal(utilsMod.isBetaHost("rollenspielassistent.netlify.app"), false);
    assert.equal(utilsMod.isBetaHost("beta.rollenspielassistent.de"), true);
    assert.equal(utilsMod.isBetaHost("rollenspielassistent-beta.netlify.app"), true);
    assert.equal(utilsMod.isBetaHost("beta--rollenspielassistent.netlify.app"), true);
    assert.equal(utilsMod.formatBetaTitle("Scherbensturm", false), "Scherbensturm");
    assert.equal(utilsMod.formatBetaTitle("Scherbensturm", true), "[BETA] Scherbensturm");
    assert.equal(utilsMod.formatBetaTitle("[BETA] Scherbensturm", true), "[BETA] Scherbensturm");

    // 5. CSP in netlify.toml enthält Beta-Domains
    const fs = await import("node:fs");
    const toml = fs.readFileSync(new URL("../netlify.toml", import.meta.url), "utf8");
    assert.ok(toml.includes("https://beta.rollenspielassistent.de"), "netlify.toml CSP connect-src muss https://beta.rollenspielassistent.de enthalten");
    assert.ok(toml.includes("https://rollenspielassistent-beta.netlify.app"), "netlify.toml CSP connect-src muss https://rollenspielassistent-beta.netlify.app enthalten");
  } finally {
    if (prevExtra === undefined) delete process.env.EXTRA_ALLOWED_ORIGINS; else process.env.EXTRA_ALLOWED_ORIGINS = prevExtra;
    if (prevAppEnv === undefined) delete process.env.APP_ENV; else process.env.APP_ENV = prevAppEnv;
    if (prevBranch === undefined) delete process.env.BRANCH; else process.env.BRANCH = prevBranch;
  }

  passed++;
  console.log("✓ Security #17: Beta-Umgebung (CORS, EXTRA_ALLOWED_ORIGINS, 2FA-Issuer, CSP & UI-Helper)");
})();

// =====================================================================
// TEST 18: Kampagnen-Wipe-Schutz & 1-Klick-Datenrettung (Karten + Bögen)
// =====================================================================
await (async () => {
  resetStores();
  const charStore = shared.openStore("scherbensturm-chars");
  const mapStore = shared.openStore("scherbensturm-maps");

  // 1. Snikkas (Super-Admin) & Hannah (Spielerin) registrieren
  const sReg = await authMod.default(makeReq("POST", AUTH_URL, {
    action: "register",
    username: "Snikkas",
    password: "SuperAdminPass!2026"
  }));
  assert.equal(sReg.status, 201);
  const snikkasCookie = cookiePairFromRes(sReg, "__Host-st_session");

  const invRes = await authMod.default(makeReq("POST", AUTH_URL, {
    action: "setInviteCode",
    inviteCode: "RECOVER-2026"
  }, { Cookie: snikkasCookie }));
  assert.equal(invRes.status, 200);

  const hReg = await authMod.default(makeReq("POST", AUTH_URL, {
    action: "register",
    username: "Hannah",
    password: "HannahPass!2026",
    inviteCode: "RECOVER-2026"
  }));
  assert.equal(hReg.status, 201);
  const hannahCookie = cookiePairFromRes(hReg, "__Host-st_session");

  // 2. Ausgangs-Registry mit 2 echten Kampagnen & GM-Liste anlegen
  const initialReg = {
    users: {
      Snikkas: { userId: "usr_snikkas", passHash: "legacy_snikkas_hash" },
      Hannah: { userId: "usr_hannah", passHash: "legacy_hannah_hash" }
    },
    campaigns: [
      { id: "default", name: "Ohne Kampagne / Allgemein", allowedUsers: [], gmUsers: [] },
      { id: "camp_alpha", name: "Nordland", allowedUsers: ["Hannah"], gmUsers: ["Snikkas"] },
      { id: "camp_beta", name: "Schattenwelt", allowedUsers: ["Hannah"], gmUsers: ["Snikkas"] }
    ],
    gmUsers: ["Snikkas"],
    lobbyLogo: "https://rollenspielassistent.de/logo.png",
    charCampaigns: { ch_akara: "camp_alpha" },
    enemyMeta: { npc_wolf: { isEnemy: true, campaignIds: ["camp_alpha"] } },
    initiatives: { camp_alpha: { active: true, round: 2, entries: [] } },
    adminHash: "legacy_admin_hash"
  };
  await charStore.setJSON("_lobby_meta_registry_", {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: initialReg
  });

  // 3. Versehentlicher Admin-Push ohne _allowCampaignDelete mit leerem Cache darf KEINE Kampagnen/GMs löschen
  const stalePushRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: {
      users: { Snikkas: { userId: "usr_snikkas" }, Hannah: { userId: "usr_hannah" } },
      campaigns: [{ id: "default", name: "Ohne Kampagne / Allgemein", allowedUsers: [], gmUsers: [] }],
      gmUsers: [],
      lobbyLogo: "",
      charCampaigns: { ch_akara: "default" },
      enemyMeta: { npc_wolf: { isEnemy: true, campaignIds: [] } },
      initiatives: {}
    }
  }, { Cookie: snikkasCookie }));
  assert.equal(stalePushRes.status, 200);
  const afterStale = await charStore.get("_lobby_meta_registry_", { type: "json" });
  assert.equal(afterStale.registry.campaigns.length, 3, "Versehentlicher Push darf Kampagnen nicht löschen");
  assert.deepEqual(afterStale.registry.gmUsers, ["Snikkas"], "gmUsers müssen beim leeren Snapshot erhalten bleiben");
  assert.equal(afterStale.registry.lobbyLogo, "https://rollenspielassistent.de/logo.png");
  assert.equal(afterStale.registry.charCampaigns.ch_akara, "camp_alpha");
  assert.deepEqual(afterStale.registry.enemyMeta.npc_wolf.campaignIds, ["camp_alpha"]);
  assert.equal(afterStale.registry.initiatives.camp_alpha.round, 2);

  // 4. Selbst mit _allowCampaignDelete:true wird ein Massen-Wipe (2 -> 0) blockiert, aber Einzellöschen (2 -> 1) erlaubt
  const massWipeRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    _allowCampaignDelete: true,
    registry: {
      ...afterStale.registry,
      campaigns: [{ id: "default", name: "Ohne Kampagne / Allgemein", allowedUsers: [], gmUsers: [] }]
    }
  }, { Cookie: snikkasCookie }));
  assert.equal(massWipeRes.status, 200);
  const afterMassWipe = await charStore.get("_lobby_meta_registry_", { type: "json" });
  assert.equal(afterMassWipe.registry.campaigns.length, 3, "Massen-Wipe von >= 2 Kampagnen auf 0 muss blockiert werden");
  assert.equal(afterMassWipe._allowCampaignDelete, undefined, "_allowCampaignDelete darf nicht im Blob gespeichert werden");

  const singleDelRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    _allowCampaignDelete: true,
    registry: {
      ...afterMassWipe.registry,
      campaigns: afterMassWipe.registry.campaigns.filter((c) => c.id !== "camp_beta")
    }
  }, { Cookie: snikkasCookie }));
  assert.equal(singleDelRes.status, 200);
  const afterSingleDel = await charStore.get("_lobby_meta_registry_", { type: "json" });
  assert.deepEqual(afterSingleDel.registry.campaigns.map((c) => c.id), ["default", "camp_alpha"]);

  // 5. Katastrophen-Szenario simulieren: Registry hat nur noch "default" & gmUsers=[], aber Bögen + Karten + Notizen existieren noch
  await charStore.setJSON("_lobby_meta_registry_", {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: {
      users: initialReg.users,
      adminHash: "legacy_admin_hash",
      campaigns: [{ id: "default", name: "Ohne Kampagne / Allgemein", allowedUsers: [], gmUsers: [] }],
      gmUsers: [],
      charCampaigns: { ch_akara: "default" },
      enemyMeta: { npc_wolf: { isEnemy: true, campaignIds: [] } },
      campaignSharedNotes: {
        camp_alpha: [{ id: "camp_main", title: "Nordland-Notizen", content: "Text" }],
        camp_maponly: [{ id: "camp_main", title: "Karten-Notiz", content: "" }]
      }
    }
  });
  await charStore.setJSON("ch_akara", {
    charId: "ch_akara",
    owner: "Hannah",
    campaignId: "camp_alpha",
    sheetType: "character",
    profile: { name: "Akara" }
  });
  await charStore.setJSON("npc_wolf", {
    charId: "npc_wolf",
    owner: "Snikkas",
    campaignId: "camp_alpha",
    sheetType: "enemy",
    enemyMeta: { isEnemy: true, campaignIds: ["camp_alpha"], stance: "hostile" },
    profile: { name: "Schattenwolf" }
  });
  await mapStore.setJSON("_mapidx_camp_alpha", {
    rev: 4,
    activeMapId: "map_1",
    maps: [{ id: "map_1", name: "Taverne zum Eber" }, { id: "map_2", name: "Eisgipfel" }]
  });
  await mapStore.setJSON("_mapidx_camp_maponly", {
    rev: 2,
    activeMapId: "map_9",
    maps: [{ id: "map_9", name: "Verlassene Ruine" }]
  });

  // Nicht-Admin darf weder scannen noch wiederherstellen (403)
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "scanOrphanedCampaigns" }, { Cookie: hannahCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "recoverOrphanedCampaigns" }, { Cookie: hannahCookie }))).status, 403);

  // Admin-Scan findet beide verwaisten Kampagnen inkl. exakter Kartennamen, Charakter & NSC
  const scanRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "scanOrphanedCampaigns" }, { Cookie: snikkasCookie }));
  assert.equal(scanRes.status, 200);
  const scanData = await scanRes.json();
  assert.equal(scanData.ok, true);
  assert.equal(scanData.orphans.length, 2);
  assert.equal(scanData.mismatchedCharCount, 1);
  assert.equal(scanData.mismatchedEnemyCount, 1);
  assert.equal(scanData.emptyGmUsers, true);
  const alphaOrphan = scanData.orphans.find((o) => o.id === "camp_alpha");
  const mapOnlyOrphan = scanData.orphans.find((o) => o.id === "camp_maponly");
  assert.ok(alphaOrphan, "camp_alpha muss gefunden werden");
  assert.deepEqual(alphaOrphan.maps.map((m) => m.name), ["Taverne zum Eber", "Eisgipfel"]);
  assert.deepEqual(alphaOrphan.characters.map((c) => c.name), ["Akara"]);
  assert.deepEqual(alphaOrphan.enemies.map((e) => e.name), ["Schattenwolf"]);
  assert.deepEqual(alphaOrphan.owners, ["Hannah"]);
  assert.ok(mapOnlyOrphan, "camp_maponly (nur über Karten-Store & Notizen) muss gefunden werden");
  assert.deepEqual(mapOnlyOrphan.maps.map((m) => m.name), ["Verlassene Ruine"]);

  // 1-Klick-Wiederherstellung mit Wunschnamen
  const recRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    action: "recoverOrphanedCampaigns",
    names: { camp_alpha: "Nordland", camp_maponly: "Ruinen-Kampagne" },
    restoreGmUser: true
  }, { Cookie: snikkasCookie }));
  assert.equal(recRes.status, 200);
  const recData = await recRes.json();
  assert.equal(recData.ok, true);
  assert.equal(recData.restoredCampaigns.length, 2);
  assert.equal(recData.restoredCharLinks, 1);
  assert.equal(recData.restoredEnemyLinks, 1);
  assert.equal(recData.restoredGmUser, true);
  assert.equal(recData.registry.adminHash, undefined, "Response darf keine Secrets leaken");

  // Persistierten Zustand im Blob-Store prüfen
  const savedReg = (await charStore.get("_lobby_meta_registry_", { type: "json" })).registry;
  assert.equal(savedReg.adminHash, "legacy_admin_hash", "Legacy adminHash muss erhalten bleiben");
  assert.equal(savedReg.users.Snikkas.passHash, "legacy_snikkas_hash", "Legacy passHash muss erhalten bleiben");
  assert.deepEqual(savedReg.gmUsers, ["Snikkas"]);
  const restoredAlpha = savedReg.campaigns.find((c) => c.id === "camp_alpha");
  const restoredMapOnly = savedReg.campaigns.find((c) => c.id === "camp_maponly");
  assert.equal(restoredAlpha.name, "Nordland");
  assert.deepEqual(restoredAlpha.allowedUsers, ["Hannah"]);
  assert.deepEqual(restoredAlpha.gmUsers, ["Snikkas"]);
  assert.equal(restoredMapOnly.name, "Ruinen-Kampagne");
  assert.equal(savedReg.charCampaigns.ch_akara, "camp_alpha");
  assert.deepEqual(savedReg.enemyMeta.npc_wolf.campaignIds, ["camp_alpha"]);
  assert.equal(savedReg.enemyMeta.npc_wolf.stance, "hostile");

  // Zweiter Scan zeigt sofort 0 verwaiste Kampagnen & 0 Abweichungen
  const scan2Res = await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "scanOrphanedCampaigns" }, { Cookie: snikkasCookie }));
  const scan2Data = await scan2Res.json();
  assert.equal(scan2Data.orphans.length, 0);
  assert.equal(scan2Data.mismatchedCharCount, 0);
  assert.equal(scan2Data.mismatchedEnemyCount, 0);
  assert.equal(scan2Data.emptyGmUsers, false);

  passed++;
  console.log("✓ Security #18: Kampagnen-Wipe-Schutz & 1-Klick-Kampagnen-/Karten-Datenrettung");
})();

// =========================================================================
// Security #19: Automatische Registry-Snapshots, Ringpuffer & Restore inkl. Bogen-Abgleich
// =========================================================================
await (async () => {
  resetStores();
  const sReg = await authMod.default(makeReq("POST", AUTH_URL, {
    action: "register",
    username: "Snikkas",
    password: "SuperAdminPass!19"
  }));
  assert.equal(sReg.status, 201);
  const snikkasCookie = cookiePairFromRes(sReg, "__Host-st_session");
  assert.equal((await authMod.default(makeReq("POST", AUTH_URL, {
    action: "setInviteCode",
    inviteCode: "SNAP-2026"
  }, { Cookie: snikkasCookie }))).status, 200);
  const hReg = await authMod.default(makeReq("POST", AUTH_URL, {
    action: "register",
    username: "Hannah",
    password: "SpielerPass!19",
    inviteCode: "SNAP-2026"
  }));
  assert.equal(hReg.status, 201);
  const hannahCookie = cookiePairFromRes(hReg, "__Host-st_session");
  const charStore = shared.openStore("scherbensturm-chars");

  // Ausgangs-Registry mit 2 benannten Kampagnen (inkl. Farben/Bild), 4 Charakter-Zuordnungen & 1 NSC
  const initialReg = {
    adminHash: "legacy_admin_secret",
    users: {
      Snikkas: { userId: "u_s", passHash: "hash_s", role: "admin" },
      Hannah: { userId: "u_h", passHash: "hash_h" }
    },
    claims: { ch_1: "Hannah", ch_2: "Hannah", ch_3: "Snikkas", ch_4: "Snikkas" },
    campaigns: [
      { id: "default", name: "Ohne Kampagne / Allgemein", allowedUsers: [], gmUsers: [], archived: false },
      { id: "camp_nord", name: "Nordland-Chronik", color: "#38bdf8", img: "nord.png", allowedUsers: ["Hannah"], gmUsers: ["Snikkas"], archived: false },
      { id: "camp_sued", name: "Südmeer", color: "#f59e0b", img: "", allowedUsers: ["Hannah"], gmUsers: ["Snikkas"], archived: false }
    ],
    charCampaigns: { ch_1: "camp_nord", ch_2: "camp_nord", ch_3: "camp_nord", ch_4: "camp_sued" },
    enemyMeta: { npc_boss: { isEnemy: true, campaignIds: ["camp_nord"], category: "Boss", stance: "hostile" } },
    enemyFolders: [{ id: "f1", campId: "camp_nord", name: "Gegner" }],
    gmUsers: ["Snikkas"],
    lobbyLogo: "custom-logo.png",
    campaignSharedNotes: { camp_nord: [{ id: "p1", title: "Prolog" }] },
    diceFeed: [{ id: "d1", total: 42 }]
  };
  await charStore.setJSON("_lobby_meta_registry_", {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: initialReg
  });
  await charStore.setJSON("ch_1", { charId: "ch_1", owner: "Hannah", campaignId: "default", _summary: { campaignId: "default" }, profile: { name: "Held 1" } });
  await charStore.setJSON("ch_2", { charId: "ch_2", owner: "Hannah", campaignId: "default", _summary: { campaignId: "default" }, profile: { name: "Held 2" } });
  await charStore.setJSON("npc_boss", { charId: "npc_boss", owner: "Snikkas", campaignId: "default", sheetType: "enemy", enemyMeta: { isEnemy: true, campaignIds: [] }, profile: { name: "Eisdrache" } });

  // 1. Direkter Zugriff auf _registry_snapshots_ und Nicht-Admin-Aktionen müssen 403 liefern
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=_registry_snapshots_`, null, { Cookie: snikkasCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { charId: "_registry_snapshots_", snapshots: [] }, { Cookie: snikkasCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "listRegistrySnapshots" }, { Cookie: hannahCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "createRegistrySnapshot" }, { Cookie: hannahCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "restoreRegistrySnapshot", snapshotId: "snap_x" }, { Cookie: hannahCookie }))).status, 403);

  // 2. Reines diceFeed-Update darf KEINEN unnötigen Snapshot erzeugen
  const diceOnlyRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    registry: { ...initialReg, diceFeed: [{ id: "d1", total: 42 }, { id: "d2", total: 99 }] }
  }, { Cookie: snikkasCookie }));
  assert.equal(diceOnlyRes.status, 200);
  const listAfterDice = await (await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "listRegistrySnapshots" }, { Cookie: snikkasCookie }))).json();
  assert.equal(listAfterDice.snapshots.length, 0, "Reines Würfel-Update darf keine Snapshots fluten");

  // 3. Strukturelle Änderung (z. B. Kampagne umbenennen & Zuordnung ändern) legt automatisch Snapshot des Vorstands an
  const mutatedReg = {
    ...initialReg,
    campaigns: [
      initialReg.campaigns[0],
      { ...initialReg.campaigns[1], name: "Versehentlich umbenannt", color: "#000000" }
    ],
    charCampaigns: { ch_1: "default", ch_2: "default", ch_3: "camp_nord", ch_4: "default" },
    enemyMeta: {},
    lobbyLogo: ""
  };
  const mutRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    _allowCampaignDelete: true,
    registry: mutatedReg
  }, { Cookie: snikkasCookie }));
  assert.equal(mutRes.status, 200);

  const listAfterMut = await (await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "listRegistrySnapshots" }, { Cookie: snikkasCookie }))).json();
  assert.equal(listAfterMut.ok, true);
  assert.equal(listAfterMut.snapshots.length, 1);
  const goodSnap = listAfterMut.snapshots[0];
  assert.equal(goodSnap.reason, "auto");
  assert.equal(goodSnap.actor, "Snikkas");
  assert.equal(goodSnap.summary.campaignCount, 2);
  assert.deepEqual(goodSnap.summary.campaignNames, ["Nordland-Chronik", "Südmeer"]);
  assert.equal(goodSnap.summary.charLinkCount, 4);
  assert.equal(goodSnap.summary.enemyCount, 1);

  // 4. Snapshot-Wiederherstellung stellt alle Kampagnennamen/-farben/-bilder, Zuordnungen & Bögen 1:1 wieder her
  //    und legt vorher automatisch einen pre-restore-Sicherheits-Snapshot an
  const restoreRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    action: "restoreRegistrySnapshot",
    snapshotId: goodSnap.id,
    syncSheets: true
  }, { Cookie: snikkasCookie }));
  assert.equal(restoreRes.status, 200);
  const restoreData = await restoreRes.json();
  assert.equal(restoreData.ok, true);
  assert.equal(restoreData.syncedSheets, 3, "ch_1, ch_2 und npc_boss müssen auf ihre Kampagne zurücksynchronisiert werden");
  assert.equal(restoreData.registry.adminHash, undefined, "Restore-Antwort darf keine Secrets leaken");
  assert.equal(restoreData.snapshots[0].reason, "pre-restore", "Vorheriger Stand muss als pre-restore gesichert werden");

  const restoredReg = (await charStore.get("_lobby_meta_registry_", { type: "json" })).registry;
  assert.equal(restoredReg.adminHash, "legacy_admin_secret", "Legacy adminHash bleibt beim Snapshot-Restore erhalten");
  assert.equal(restoredReg.users.Snikkas.passHash, "hash_s", "User-Passwort-Hashes bleiben beim Snapshot-Restore erhalten");
  assert.equal(restoredReg.campaigns.find((c) => c.id === "camp_nord").name, "Nordland-Chronik");
  assert.equal(restoredReg.campaigns.find((c) => c.id === "camp_nord").color, "#38bdf8");
  assert.equal(restoredReg.campaigns.find((c) => c.id === "camp_nord").img, "nord.png");
  assert.equal(restoredReg.campaigns.find((c) => c.id === "camp_sued").name, "Südmeer");
  assert.equal(restoredReg.charCampaigns.ch_1, "camp_nord");
  assert.equal(restoredReg.charCampaigns.ch_2, "camp_nord");
  assert.equal(restoredReg.charCampaigns.ch_4, "camp_sued");
  assert.deepEqual(restoredReg.enemyMeta.npc_boss.campaignIds, ["camp_nord"]);
  assert.equal(restoredReg.lobbyLogo, "custom-logo.png");

  // Auch die einzelnen Charakter-/NSC-Bögen wurden auf ihre ursprüngliche Kampagne zurücksynchronisiert
  assert.equal((await charStore.get("ch_1", { type: "json" })).campaignId, "camp_nord");
  assert.equal((await charStore.get("ch_2", { type: "json" })).campaignId, "camp_nord");
  assert.deepEqual((await charStore.get("npc_boss", { type: "json" })).enemyMeta.campaignIds, ["camp_nord"]);

  // 5. Manueller Snapshot & Ringpuffer-Limit (max. 10 Snapshots)
  for (let i = 0; i < 12; i++) {
    const manRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "createRegistrySnapshot" }, { Cookie: snikkasCookie }));
    assert.equal(manRes.status, 200);
  }
  const finalList = await (await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "listRegistrySnapshots" }, { Cookie: snikkasCookie }))).json();
  assert.equal(finalList.snapshots.length, 10, "Ringpuffer darf maximal 10 Snapshots speichern");
  assert.equal(finalList.snapshots[0].reason, "manual");

  passed++;
  console.log("✓ Security #19: Automatische Registry-Snapshots, Ringpuffer, Zugriffsrechte & 1:1-Restore inkl. Bogen-Abgleich");
})();

// 20. 30-Tage-Session-Cookie (Max-Age + Expires), rememberMe: false & Sliding Renewal
await (async () => {
  resetStores();
  const findSetCookie = (res, name) => (res.headers.getSetCookie?.() || []).find((c) => c.startsWith(`${name}=`)) || "";
  const parseTokenFromCookiePair = (pair) => decodeURIComponent(String(pair || "").split("=").slice(1).join("="));

  const regRes = await callAuth({ action: "register", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.120" });
  assert.equal(regRes.status, 201);
  const regHeader = findSetCookie(regRes.res, "__Host-st_session");
  assert.ok(regHeader.includes("Max-Age=2592000"), "Standard-Session muss Max-Age=2592000 (30 Tage) haben");
  assert.ok(/;\s*Expires=/.test(regHeader), "Persistentes Session-Cookie muss Expires-Attribut enthalten");

  // Login mit rememberMe (Standard = true)
  const loginPersist = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.120" });
  assert.equal(loginPersist.status, 200);
  const persistHdr = findSetCookie(loginPersist.res, "__Host-st_session");
  assert.ok(persistHdr.includes("Max-Age=2592000"), "Login ohne rememberMe=false muss 30-Tage-Cookie setzen");
  assert.ok(/;\s*Expires=/.test(persistHdr), "Persistentes Login-Cookie muss Expires enthalten");
  const persistPair = cookiePairFromRes(loginPersist.res, "__Host-st_session");
  const persistPayload = authCrypto.verifySessionToken(parseTokenFromCookiePair(persistPair), { purpose: "session-hmac" });
  assert.equal(persistPayload?.persistent, true);

  // Frisches persistentes Token -> me setzt kein unnötiges neues Set-Cookie
  const freshMe = await callAuth({ action: "me" }, { cookie: persistPair, ip: "198.51.100.120" });
  assert.equal(freshMe.status, 200);
  assert.equal(freshMe.data.authenticated, true);
  assert.equal(freshMe.data.rememberMe, true);
  assert.equal(findSetCookie(freshMe.res, "__Host-st_session"), "", "Frisches Token darf bei me nicht unnötig neu gesetzt werden");

  // Sliding Renewal: Persistentes Token mit iat vor 48 h -> me erneuert es automatisch auf 30 Tage
  const nowMs = Date.now();
  const oldPersistTok = authCrypto.signSessionToken({
    user: "Snikkas",
    userKey: "snikkas",
    sv: 1,
    mfaPassed: true,
    persistent: true,
    ttlSec: authCrypto.DEFAULT_SESSION_TTL_SEC,
    nowMs: nowMs - 48 * 60 * 60 * 1000
  });
  const renewedMe = await callAuth({ action: "me" }, { cookie: `__Host-st_session=${encodeURIComponent(oldPersistTok)}`, ip: "198.51.100.120" });
  assert.equal(renewedMe.status, 200);
  assert.equal(renewedMe.data.authenticated, true);
  const renewedHdr = findSetCookie(renewedMe.res, "__Host-st_session");
  assert.ok(renewedHdr.includes("Max-Age=2592000") && /;\s*Expires=/.test(renewedHdr), "Altes persistentes Token muss auf 30 Tage erneuert werden");
  const renewedPayload = authCrypto.verifySessionToken(parseTokenFromCookiePair(cookiePairFromRes(renewedMe.res, "__Host-st_session")), { purpose: "session-hmac" });
  const oldPayload = authCrypto.verifySessionToken(oldPersistTok, { purpose: "session-hmac" });
  assert.ok(renewedPayload.iat > oldPayload.iat && renewedPayload.exp > oldPayload.exp, "Erneuertes Token muss neueres iat/exp haben");

  // Login mit rememberMe: false -> Browser-Session-Cookie ohne Max-Age/Expires, serverseitig <= 24 h
  const loginShort = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword1", rememberMe: false }, { ip: "198.51.100.120" });
  assert.equal(loginShort.status, 200);
  const shortHdr = findSetCookie(loginShort.res, "__Host-st_session");
  assert.ok(!/;\s*Max-Age=/i.test(shortHdr), "rememberMe=false darf kein Max-Age setzen");
  assert.ok(!/;\s*Expires=/i.test(shortHdr), "rememberMe=false darf kein Expires setzen");
  const shortPair = cookiePairFromRes(loginShort.res, "__Host-st_session");
  const shortPayload = authCrypto.verifySessionToken(parseTokenFromCookiePair(shortPair), { purpose: "session-hmac" });
  assert.equal(shortPayload?.persistent, false);
  assert.ok(shortPayload.exp - shortPayload.iat <= authCrypto.SHORT_SESSION_TTL_SEC);

  // Nicht-persistentes Token (iat vor 20 h) darf bei me nicht auf persistent hochgestuft werden
  const oldShortTok = authCrypto.signSessionToken({
    user: "Snikkas",
    userKey: "snikkas",
    sv: 1,
    mfaPassed: true,
    persistent: false,
    ttlSec: authCrypto.SHORT_SESSION_TTL_SEC,
    nowMs: nowMs - 20 * 60 * 60 * 1000
  });
  const shortMe = await callAuth({ action: "me" }, { cookie: `__Host-st_session=${encodeURIComponent(oldShortTok)}`, ip: "198.51.100.120" });
  assert.equal(shortMe.status, 200);
  assert.equal(shortMe.data.authenticated, true);
  assert.equal(shortMe.data.rememberMe, false);
  assert.equal(findSetCookie(shortMe.res, "__Host-st_session"), "", "Nicht-persistentes Token darf nicht auf 30 Tage hochgestuft werden");

  passed++;
  console.log("✓ Security #20: 30-Tage-Session (Max-Age + Expires), rememberMe=false & Sliding Renewal");
})();

// 21. 2FA-Gerätevertrauen (__Host-st_mfa_trust) & transiente Blobs-Fehler -> 503 statt 401
await (async () => {
  resetStores();
  const findSetCookie = (res, name) => (res.headers.getSetCookie?.() || []).find((c) => c.startsWith(`${name}=`)) || "";
  const parseTokenFromCookiePair = (pair) => decodeURIComponent(String(pair || "").split("=").slice(1).join("="));
  const authMap = globalThis.__MOCK_STORES__.get("scherbensturm-auth");

  const enable2faFor = async (cookie, userKey) => {
    const st = await callAuth({ action: "totpSetupStart" }, { cookie, ip: "198.51.100.130" });
    assert.equal(st.status, 200);
    const step = Math.floor(Date.now() / 1000 / 30);
    const code = authCrypto.totpAt(st.data.secret, step, 6);
    const cf = await callAuth({ action: "totpSetupConfirm", code }, { cookie, ip: "198.51.100.130" });
    assert.equal(cf.status, 200);
    // deterministisch nächsten Code ermöglichen
    authMap.get(`user:${userKey}`).totp.lastTotpStep = step - 1;
    return {
      cookie: cookiePairFromRes(cf.res, "__Host-st_session"),
      secret: st.data.secret,
      backupCodes: cf.data.backupCodes,
      step
    };
  };

  const snkReg = await callAuth({ action: "register", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.130" });
  const snkBaseCk = cookiePairFromRes(snkReg.res, "__Host-st_session");
  const inv = await callAuth({ action: "setInviteCode", generate: true }, { cookie: snkBaseCk, ip: "198.51.100.130" });
  const aliceReg = await callAuth({ action: "register", username: "Alice", password: "AlicePassword1", inviteCode: inv.data.inviteCode }, { ip: "198.51.100.131" });
  const snk2fa = await enable2faFor(snkBaseCk, "snikkas");
  const alice2fa = await enable2faFor(cookiePairFromRes(aliceReg.res, "__Host-st_session"), "alice");

  // verify2fa ohne trustDevice setzt kein __Host-st_mfa_trust
  const l1 = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.130" });
  assert.equal(l1.data.needs2fa, true);
  const vNoTrust = await callAuth({ action: "verify2fa", code: authCrypto.totpAt(snk2fa.secret, snk2fa.step, 6) }, { cookie: cookiePairFromRes(l1.res, "__Host-st_mfa"), ip: "198.51.100.130" });
  assert.equal(vNoTrust.status, 200);
  assert.equal(vNoTrust.data.deviceTrusted, false);
  assert.equal(findSetCookie(vNoTrust.res, "__Host-st_mfa_trust"), "", "Ohne trustDevice darf kein Trust-Cookie gesetzt werden");

  // Nächster Login verlangt erneut 2FA
  const l2 = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword1" }, { ip: "198.51.100.130" });
  assert.equal(l2.data.needs2fa, true);
  authMap.get("user:snikkas").totp.lastTotpStep = snk2fa.step - 1;

  // verify2fa mit trustDevice: true setzt __Host-st_mfa_trust
  const vTrust = await callAuth({
    action: "verify2fa",
    code: authCrypto.totpAt(snk2fa.secret, snk2fa.step, 6),
    trustDevice: true
  }, { cookie: cookiePairFromRes(l2.res, "__Host-st_mfa"), ip: "198.51.100.130" });
  assert.equal(vTrust.status, 200);
  assert.equal(vTrust.data.deviceTrusted, true);
  const trustHdr = findSetCookie(vTrust.res, "__Host-st_mfa_trust");
  assert.ok(trustHdr.startsWith("__Host-st_mfa_trust="));
  assert.ok(trustHdr.includes("HttpOnly") && trustHdr.includes("Secure") && trustHdr.includes("SameSite=Lax"));
  assert.ok(trustHdr.includes("Max-Age=2592000") && /;\s*Expires=/.test(trustHdr));
  const snkTrustCookie = cookiePairFromRes(vTrust.res, "__Host-st_mfa_trust");
  const snkSessAfterTrust = cookiePairFromRes(vTrust.res, "__Host-st_session");

  // Normales Logout löscht Session, behält aber __Host-st_mfa_trust
  const loRes = await callAuth({ action: "logout" }, { cookie: `${snkSessAfterTrust}; ${snkTrustCookie}`, ip: "198.51.100.130" });
  assert.equal(loRes.status, 200);
  assert.equal(cookiePairFromRes(loRes.res, "__Host-st_session"), "__Host-st_session=");
  assert.equal(findSetCookie(loRes.res, "__Host-st_mfa_trust"), "", "Normales Logout darf das Trust-Cookie nicht löschen");

  // Re-Login mit richtigem Passwort + gültigem Trust-Cookie umgeht 2FA
  const reloginOk = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword1" }, { cookie: snkTrustCookie, ip: "198.51.100.130" });
  assert.equal(reloginOk.status, 200);
  assert.equal(reloginOk.data.needs2fa, undefined);
  assert.equal(reloginOk.data.authenticated, true);
  assert.equal(reloginOk.data.trustedDeviceUsed, true);
  assert.equal(reloginOk.data.deviceTrusted, true);
  const reloginSess = cookiePairFromRes(reloginOk.res, "__Host-st_session");
  assert.equal(authCrypto.verifySessionToken(parseTokenFromCookiePair(reloginSess), { purpose: "session-hmac" })?.mfaPassed, true);

  // Falsches Passwort + gültiges Trust-Cookie -> weiterhin 401
  const wrongPw = await callAuth({ action: "login", username: "Snikkas", password: "WrongPassword!" }, { cookie: snkTrustCookie, ip: "198.51.100.130" });
  assert.equal(wrongPw.status, 401);

  // Trust-Cookie von Snikkas darf Alices 2FA nicht umgehen
  const aliceWithSnkTrust = await callAuth({ action: "login", username: "Alice", password: "AlicePassword1" }, { cookie: snkTrustCookie, ip: "198.51.100.131" });
  assert.equal(aliceWithSnkTrust.status, 200);
  assert.equal(aliceWithSnkTrust.data.needs2fa, true, "Fremdes Trust-Cookie darf niemals 2FA umgehen");

  // me mit gültigem Trust-Cookie meldet deviceTrusted=true; > 24 h altes Trust-Cookie wird erneuert
  const meTrusted = await callAuth({ action: "me" }, { cookie: `${reloginSess}; ${snkTrustCookie}`, ip: "198.51.100.130" });
  assert.equal(meTrusted.status, 200);
  assert.equal(meTrusted.data.deviceTrusted, true);

  const snkDoc = authMap.get("user:snikkas");
  const oldTrustTok = authCrypto.signSessionToken({
    user: snkDoc.username,
    userKey: "snikkas",
    sv: snkDoc.sessionVersion,
    mfaPassed: true,
    totpAt: snkDoc.totp.enabledAtMs,
    purpose: "mfa-trust-hmac",
    ttlSec: authCrypto.DEFAULT_MFA_TRUST_TTL_SEC,
    nowMs: Date.now() - 48 * 60 * 60 * 1000
  });
  const meRenewTrust = await callAuth({ action: "me" }, { cookie: `${reloginSess}; __Host-st_mfa_trust=${encodeURIComponent(oldTrustTok)}`, ip: "198.51.100.130" });
  assert.equal(meRenewTrust.status, 200);
  assert.equal(meRenewTrust.data.deviceTrusted, true);
  assert.ok(findSetCookie(meRenewTrust.res, "__Host-st_mfa_trust").includes("Max-Age=2592000"), "Altes Trust-Cookie muss still erneuert werden");

  // logoutAll löscht Trust-Cookie & erhöht sessionVersion -> altes Trust-Cookie ungültig
  const loAll = await callAuth({ action: "logoutAll" }, { cookie: `${reloginSess}; ${snkTrustCookie}`, ip: "198.51.100.130" });
  assert.equal(loAll.status, 200);
  assert.equal(cookiePairFromRes(loAll.res, "__Host-st_mfa_trust"), "__Host-st_mfa_trust=");
  const afterLoAll = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword1" }, { cookie: snkTrustCookie, ip: "198.51.100.130" });
  assert.equal(afterLoAll.data.needs2fa, true, "Nach logoutAll muss ein altes Trust-Cookie ungültig sein");

  // changePassword invalidiert Trust-Cookie ebenfalls
  authMap.get("user:snikkas").totp.lastTotpStep = snk2fa.step - 1;
  const vTrust2 = await callAuth({
    action: "verify2fa",
    code: authCrypto.totpAt(snk2fa.secret, snk2fa.step, 6),
    trustDevice: true
  }, { cookie: cookiePairFromRes(afterLoAll.res, "__Host-st_mfa"), ip: "198.51.100.130" });
  const trustCk2 = cookiePairFromRes(vTrust2.res, "__Host-st_mfa_trust");
  const sessCk2 = cookiePairFromRes(vTrust2.res, "__Host-st_session");
  const pwChRes = await callAuth({ action: "changePassword", currentPassword: "OwnerPassword1", newPassword: "OwnerPassword2" }, { cookie: `${sessCk2}; ${trustCk2}`, ip: "198.51.100.130" });
  assert.equal(pwChRes.status, 200);
  assert.equal(cookiePairFromRes(pwChRes.res, "__Host-st_mfa_trust"), "__Host-st_mfa_trust=");
  const afterPwCh = await callAuth({ action: "login", username: "Snikkas", password: "OwnerPassword2" }, { cookie: trustCk2, ip: "198.51.100.130" });
  assert.equal(afterPwCh.data.needs2fa, true, "Nach Passwortwechsel muss altes Trust-Cookie ungültig sein");

  // totpDisable löscht __Host-st_mfa_trust
  const sessAfterPw = cookiePairFromRes(pwChRes.res, "__Host-st_session");
  const disRes = await callAuth({ action: "totpDisable", password: "OwnerPassword2", code: snk2fa.backupCodes[0] }, { cookie: sessAfterPw, ip: "198.51.100.130" });
  assert.equal(disRes.status, 200);
  assert.equal(cookiePairFromRes(disRes.res, "__Host-st_mfa_trust"), "__Host-st_mfa_trust=");

  // Transiente Blobs-Fehler -> 503 (niemals 401 oder 200 authenticated:false) in auth, sheets, maps & sheet-room
  const origGet = Map.prototype.get;
  let injected = true;
  Map.prototype.get = function (k) {
    if (injected && k === "user:alice") {
      throw new Error("Simulated transient Blobs timeout");
    }
    return origGet.call(this, k);
  };
  try {
    const authErr = await callAuth({ action: "me" }, { cookie: alice2fa.cookie, ip: "198.51.100.131" });
    assert.equal(authErr.status, 503, "auth.mjs muss bei Blobs-Ausfall 503 liefern");
    assert.equal(authErr.data.transient, true);

    const sheetsErr = await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=_lobby_meta_registry_`, null, { Cookie: alice2fa.cookie }));
    assert.equal(sheetsErr.status, 503, "sheets.mjs muss bei Blobs-Ausfall 503 liefern");

    const mapsErr = await mapsMod.default(makeReq("POST", MAPS_URL, { action: "load", campId: "default" }, { Cookie: alice2fa.cookie }));
    assert.equal(mapsErr.status, 503, "maps.mjs muss bei Blobs-Ausfall 503 liefern");

    const roomErr = await sheetRoomMod.handleSheetRoom(
      { get: async () => null },
      { action: "sheetRoomPull", charId: "ch_test" },
      makeReq("POST", SHEETS_URL, { action: "sheetRoomPull", charId: "ch_test" }, { Cookie: alice2fa.cookie })
    );
    assert.equal(roomErr.status, 503, "sheet-room.mjs muss bei Blobs-Ausfall 503 liefern");
  } finally {
    injected = false;
    Map.prototype.get = origGet;
  }

  passed++;
  console.log("✓ Security #21: 2FA-Gerätevertrauen (__Host-st_mfa_trust), Widerruf & 503-Schutz bei Blobs-Aussetzern");
})();

// =====================================================================
// Security #22: Karten-Spieleransicht (all, Einzelspieler & Anti-Spoof)
// =====================================================================
await (async () => {
  resetStores();
  const authMap = globalThis.__MOCK_STORES__.get("scherbensturm-auth");
  const chars = globalThis.__MOCK_STORES__.get("scherbensturm-chars");
  const maps = globalThis.__MOCK_STORES__.get("scherbensturm-maps");

  authMap.set("_config_", { coAdmins: [] });
  for (const u of ["Snikkas", "Alice", "Bob", "GmTom"]) {
    authMap.set(`user:${u.toLowerCase()}`, { username: u, userKey: u.toLowerCase(), sessionVersion: 1, mustChangePassword: false });
  }
  const cookieFor = (user) => `__Host-st_session=${encodeURIComponent(authCrypto.signSessionToken({ user, userKey: user.toLowerCase(), sv: 1, mfaPassed: true }))}`;

  chars.set("_lobby_meta_registry_", {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: {
      gmUsers: ["GmTom"],
      campaigns: [{ id: "camp_pv", name: "PV Kampagne", gmUsers: ["GmTom"], allowedUsers: ["Alice", "Bob"] }],
      claims: { ch_alice: "Alice", ch_bob: "Bob" },
      charCampaigns: { ch_alice: "camp_pv", ch_bob: "camp_pv" },
      enemyMeta: { e_secret: { campaignIds: ["camp_pv"], isEnemy: true } }
    }
  });

  maps.set("_mapidx_camp_pv", {
    rev: 5,
    activeMapId: "map_main",
    maps: [
      { id: "map_main", name: "Hauptkarte", updatedAtMs: 1 },
      { id: "map_alice", name: "Alice Karte", updatedAtMs: 2 },
      { id: "map_gm_secret", name: "SL Geheime Karte", updatedAtMs: 3 }
    ],
    playerMaps: { alice: "map_alice" },
    charAccess: {
      ch_alice: { visMode: "all", ctrlMode: "default", show: true },
      e_secret: { visMode: "none", ctrlMode: "none", show: false }
    },
    actors: [
      { id: "act_pub", name: "Wirt", visMode: "all", bio: "Nett", gmNotes: "Geheim-Wirt" },
      { id: "act_alice", name: "Kontakt Alice", visMode: "users", visUsers: ["alice"], bio: "Nur Alice", gmNotes: "Geheim-A" },
      { id: "act_hid", name: "Attentäter", visMode: "none", bio: "Versteckt", gmNotes: "Geheim-H" }
    ],
    handouts: [
      { id: "ho_all", title: "Stadtkarte", visMode: "all", bio: "Öffentlich", gmNotes: "SL-Notiz-All" },
      { id: "ho_alice", title: "Brief an Alice", visMode: "users", visUsers: ["alice"], bio: "Für Alice", gmNotes: "SL-Notiz-A" },
      { id: "ho_bob", title: "Brief an Bob", visMode: "users", visUsers: ["bob"], bio: "Für Bob", gmNotes: "SL-Notiz-B" },
      { id: "ho_none", title: "Geheimakte", visMode: "none", bio: "Streng geheim", gmNotes: "SL-Notiz-N" }
    ]
  });

  const baseScene = (cols = 10, rows = 10) => ({
    rev: 2,
    updatedAtMs: 100,
    settings: { gridOn: true, metersPerCell: 1, cols, rows, bgColor: "#d4d4d8", outerBgColor: "#d4d4d8", gridColor: "#64748b", fowMode: "dynamic", fowDimOpacity: 0.6 },
    fow: { baseCovered: true, resetSeq: 3, ops: [], walls: [] },
    play: {
      tokens: [
        { id: "t_on", x: 64, y: 64, w: 64, h: 64, label: "Held", owner: "alice" },
        { id: "t_off", x: 9000, y: 9000, w: 64, h: 64, label: "OffGridSL", owner: "snikkas" }
      ],
      strokes: [], images: [], shapes: [], texts: []
    },
    map: { tokens: [], strokes: [], images: [], shapes: [], texts: [] }
  });
  maps.set("_mapscene_camp_pv_map_main", baseScene());
  maps.set("_mapscene_camp_pv_map_alice", baseScene());
  maps.set("_mapscene_camp_pv_map_gm_secret", baseScene());
  maps.set("_mapgm_camp_pv_map_main", { rev: 1, tokens: [{ id: "t_gm", x: 64, y: 64, label: "GM-Falle" }], strokes: [], images: [], shapes: [], texts: [] });
  maps.set("_mapgm_camp_pv_map_alice", { rev: 1, tokens: [{ id: "t_gm_a", x: 64, y: 64, label: "GM-Alice" }], strokes: [], images: [], shapes: [], texts: [] });

  const stampA = { at: 100, poly: [[0, 0], [100, 0], [100, 100]] };
  const stampB = { at: 200, poly: [[200, 200], [300, 200], [300, 300]] };
  maps.set("_mapfow_actors_camp_pv_map_main", { actors: ["alice", "bob"] });
  maps.set("_mapfow_camp_pv_map_main_alice", { resetSeq: 3, stamps: [stampA] });
  maps.set("_mapfow_camp_pv_map_main_bob", { resetSeq: 3, stamps: [stampB] });
  maps.set("_mapfow_camp_pv_map_alice_alice", { resetSeq: 3, stamps: [stampA] });
  maps.set("_mapfow_camp_pv_map_alice_bob", { resetSeq: 3, stamps: [stampB] });

  // 1. Admin mit playerView: "all" -> echte Rolle bleibt 'admin', gm=null, activeMapId erzwungen, Off-Grid geclippt, keine geheimen Handouts/Actors/gmNotes, FoW gemergt
  const pvAllRes = await mapsMod.default(makeReq("POST", MAPS_URL, {
    action: "load",
    campId: "camp_pv",
    mapId: "map_gm_secret",
    playerView: "all"
  }, { Cookie: cookieFor("Snikkas") }));
  assert.equal(pvAllRes.status, 200);
  const pvAll = await pvAllRes.json();
  assert.equal(pvAll.role, "admin", "Echte Admin-Rolle bleibt für Rückkehr erhalten");
  assert.equal(pvAll.playerView, "all");
  assert.equal(pvAll.gm, null, "GM-Ebene darf in Spieleransicht nicht ausgeliefert werden");
  assert.equal(pvAll.mapId, "map_main", "Tisch-Spieleransicht folgt immer activeMapId");
  assert.deepEqual(pvAll.scene.play.tokens.map((t) => t.id), ["t_on"], "Off-Grid-Token wird geclippt");
  assert.deepEqual(pvAll.index.handouts.map((h) => h.id), ["ho_all"], "Nur visMode=all Handouts in Tisch-Ansicht");
  assert.equal(pvAll.index.handouts[0].gmNotes, undefined, "gmNotes müssen gestrippt sein");
  assert.deepEqual(pvAll.index.actors.map((a) => a.id), ["act_pub"], "Nur visMode=all Actors in Tisch-Ansicht");
  assert.equal(pvAll.index.actors[0].gmNotes, undefined, "Actor gmNotes müssen gestrippt sein");
  assert.equal(pvAll.fowExplored?.stamps?.length, 2, "Tisch-Ansicht führt Spieler-FoW zusammen");

  // 2. GM mit playerView: "alice" -> folgt playerMaps.alice, Alice-Handouts ohne gmNotes, nur Alice-FoW
  const pvAliceRes = await mapsMod.default(makeReq("POST", MAPS_URL, {
    action: "load",
    campId: "camp_pv",
    mapId: "map_gm_secret",
    playerView: "alice"
  }, { Cookie: cookieFor("GmTom") }));
  assert.equal(pvAliceRes.status, 200);
  const pvAlice = await pvAliceRes.json();
  assert.equal(pvAlice.role, "gm", "Echte GM-Rolle bleibt erhalten");
  assert.equal(pvAlice.playerView, "alice");
  assert.equal(pvAlice.gm, null);
  assert.equal(pvAlice.mapId, "map_alice", "Einzelspieler-Vorschau folgt playerMaps.alice");
  assert.deepEqual(pvAlice.index.handouts.map((h) => h.id).sort(), ["ho_alice", "ho_all"]);
  assert.ok(pvAlice.index.handouts.every((h) => h.gmNotes === undefined));
  assert.deepEqual(pvAlice.index.actors.map((a) => a.id).sort(), ["act_alice", "act_pub"]);
  assert.equal(pvAlice.fowExplored?.stamps?.length, 1, "Einzelspieler-FoW enthält nur Alice's Stamps");
  assert.deepEqual(pvAlice.fowExplored.stamps[0].poly, stampA.poly);

  // 3. Security: Normaler Spieler Alice darf playerView NICHT zum Spoofen von Bob/All nutzen
  for (const spoof of ["bob", "all"]) {
    const spRes = await mapsMod.default(makeReq("POST", MAPS_URL, {
      action: "load",
      campId: "camp_pv",
      playerView: spoof
    }, { Cookie: cookieFor("Alice") }));
    assert.equal(spRes.status, 200);
    const spData = await spRes.json();
    assert.equal(spData.role, "player");
    assert.equal(spData.playerView, "", `playerView='${spoof}' muss für normale Spieler ignoriert werden`);
    assert.equal(spData.mapId, "map_alice", "Alice bleibt strikt auf ihrer eigenen Karte");
    assert.deepEqual(spData.index.handouts.map((h) => h.id).sort(), ["ho_alice", "ho_all"], "Bob-Handouts dürfen nicht geleakt werden");
    assert.equal(spData.fowExplored?.stamps?.length, 1, "Bob-FoW darf nicht geleakt werden");
  }

  passed++;
  console.log("✓ Security #22: Karten-Spieleransicht (all, Einzelspieler & Anti-Spoofing für Spieler)");
})();

// 23. Admin-Charakter-Archiv, Sichtbarkeits-Schutz & charLobby-Isolation
await (async () => {
  resetStores();
  const authMap = globalThis.__MOCK_STORES__.get("scherbensturm-auth");
  const chars = globalThis.__MOCK_STORES__.get("scherbensturm-chars");

  authMap.set("_config_", { coAdmins: ["alice"] });
  for (const u of ["Snikkas", "Alice", "Bob", "GmTom"]) {
    authMap.set(`user:${u.toLowerCase()}`, { username: u, userKey: u.toLowerCase(), sessionVersion: 1, mustChangePassword: false });
  }
  const cookieFor = (user) => `__Host-st_session=${encodeURIComponent(authCrypto.signSessionToken({ user, userKey: user.toLowerCase(), sv: 1, mfaPassed: true }))}`;
  const snkCookie = cookieFor("Snikkas");
  const aliceCookie = cookieFor("Alice");
  const bobCookie = cookieFor("Bob");
  const gmCookie = cookieFor("GmTom");

  chars.set("_lobby_meta_registry_", {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: {
      users: {
        Snikkas: { userId: "u_snk", charOrder: [] },
        Alice: { userId: "u_ali", charOrder: [] },
        Bob: { userId: "u_bob", charOrder: ["ch_bob", "ch_bob_def"] },
        GmTom: { userId: "u_gm", charOrder: [] }
      },
      gmUsers: ["GmTom"],
      campaigns: [
        { id: "default", name: "Ohne Kampagne / Allgemein", allowedUsers: [], gmUsers: [] },
        { id: "camp_1", name: "Test-Kampagne", allowedUsers: ["Bob"], gmUsers: ["GmTom"] }
      ],
      claims: { ch_snk: "Snikkas", ch_bob: "Bob", ch_bob_def: "Bob" },
      charCampaigns: { ch_snk: "default", ch_bob: "camp_1", ch_bob_def: "default" },
      charLobby: { ch_snk: true, ch_bob: true, ch_bob_def: true }
    }
  });
  chars.set("ch_snk", { charId: "ch_snk", owner: "Snikkas", campaignId: "default", profile: { name: "Snikkas Held" }, attributes: {}, secondary: { lpCurrent: 8, mlpCurrent: 8, apCurrent: 3, mapCurrent: 3 } });
  chars.set("ch_bob", { charId: "ch_bob", owner: "Bob", campaignId: "camp_1", profile: { name: "Bobs Kampagnenheld" }, attributes: {}, secondary: { lpCurrent: 8, mlpCurrent: 8, apCurrent: 3, mapCurrent: 3 }, _summary: { owner: "Bob", campaignId: "camp_1" } });
  chars.set("ch_bob_def", { charId: "ch_bob_def", owner: "Bob", campaignId: "default", profile: { name: "Bobs Default-Held" }, attributes: {}, secondary: { lpCurrent: 8, mlpCurrent: 8, apCurrent: 3, mapCurrent: 3 } });

  // 23a. ACLs für Archiv-Endpunkte (nur Admin / Co-Admin)
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?archived=1`, null, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?archived=1`, null, { Cookie: gmCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "listArchived" }, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "listArchived" }, { Cookie: gmCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "archiveSheet", charId: "ch_bob" }, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "archiveSheet", charId: "ch_bob" }, { Cookie: gmCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "unarchiveSheet", charId: "ch_bob" }, { Cookie: bobCookie }))).status, 403);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "unarchiveSheet", charId: "ch_bob" }, { Cookie: gmCookie }))).status, 403);

  // 23b. Co-Admin kann fremden Bogen archivieren -> aus aktiver Lobby & Registry entfernt
  const archRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "archiveSheet", charId: "ch_bob" }, { Cookie: aliceCookie }));
  assert.equal(archRes.status, 200);
  const archData = await archRes.json();
  assert.equal(archData.archived, true);
  assert.equal(chars.get("ch_bob")._archived, true);
  assert.equal(chars.get("ch_bob")._archivedPrevLobby, true);
  const regAfterArch = chars.get("_lobby_meta_registry_").registry;
  assert.equal(regAfterArch.claims.ch_bob, undefined, "claims.ch_bob nach Archivierung entfernt");
  assert.equal(regAfterArch.charCampaigns.ch_bob, undefined, "charCampaigns.ch_bob nach Archivierung entfernt");
  assert.equal(regAfterArch.charLobby.ch_bob, undefined, "charLobby.ch_bob nach Archivierung entfernt");
  assert.ok(!regAfterArch.users.Bob.charOrder.includes("ch_bob"), "charOrder bereinigt");

  // 23c. Aus Lobby-Liste für Spieler & Admin raus; im Archiv nur für Admins sichtbar
  const bobLobby = await (await sheetsMod.default(makeReq("GET", SHEETS_URL, null, { Cookie: bobCookie }))).json();
  const snkLobby = await (await sheetsMod.default(makeReq("GET", SHEETS_URL, null, { Cookie: snkCookie }))).json();
  assert.ok(!bobLobby.some((x) => x.id === "ch_bob"), "Archivierter Bogen nicht in Spieler-Lobby");
  assert.ok(!snkLobby.some((x) => x.id === "ch_bob"), "Archivierter Bogen nicht in Admin-Lobby-Liste (getrennt im Archiv)");
  const snkArchList = await (await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?archived=1`, null, { Cookie: snkCookie }))).json();
  assert.ok(snkArchList.some((x) => x.id === "ch_bob" && x.archived === true), "GET ?archived=1 liefert archivierten Bogen für Admin");
  const coArchList = await (await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "listArchived" }, { Cookie: aliceCookie }))).json();
  assert.ok(coArchList.some((x) => x.id === "ch_bob"), "listArchived liefert archivierten Bogen für Co-Admin");

  // 23d. Alle Direktzugriffe für Besitzer & GM gesperrt (404 / 403), Admin darf einsehen & bearbeiten
  for (const ck of [bobCookie, gmCookie]) {
    assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=ch_bob`, null, { Cookie: ck }))).status, 404);
    assert.equal((await sheetsMod.default(makeReq("PATCH", SHEETS_URL, { charId: "ch_bob", deltas: { lpCurrent: -1 } }, { Cookie: ck }))).status, 404);
    assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "deltaResource", charId: "ch_bob", deltas: { lpCurrent: 1 } }, { Cookie: ck }))).status, 404);
    assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "applyStatus", charId: "ch_bob", ops: [{ op: "apply", k: "nass" }] }, { Cookie: ck }))).status, 404);
    assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "sheetPresence", charId: "ch_bob", op: "ping" }, { Cookie: ck }))).status, 404);
    assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "sheetRoomPull", charId: "ch_bob" }, { Cookie: ck }))).status, 404);
    assert.equal((await sheetsMod.default(makeReq("DELETE", `${SHEETS_URL}?id=ch_bob`, null, { Cookie: ck }))).status, 404);
  }
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { ...chars.get("ch_bob"), profile: { name: "Bypass" } }, { Cookie: bobCookie }))).status, 403);

  // Admin kann archivierten Bogen einsehen & bearbeiten -> _archived*-Metadaten bleiben erhalten
  const snkArchGet = await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=ch_bob`, null, { Cookie: snkCookie }));
  assert.equal(snkArchGet.status, 200);
  const savedArchAt = chars.get("ch_bob")._archivedAt;
  const savedArchBy = chars.get("ch_bob")._archivedBy;
  const snkArchSave = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    ...chars.get("ch_bob"),
    _archived: false,
    profile: { name: "Bobs Kampagnenheld (Admin-Edit)" }
  }, { Cookie: snkCookie }));
  assert.equal(snkArchSave.status, 200);
  assert.equal(chars.get("ch_bob")._archived, true, "_archived bleibt bei Admin-Edit erhalten");
  assert.equal(chars.get("ch_bob")._archivedAt, savedArchAt);
  assert.equal(chars.get("ch_bob")._archivedBy, savedArchBy);
  assert.equal(chars.get("ch_bob")._archivedPrevLobby, true);

  // 23e. Backup enthält archivedSheets
  const bkpRes = await (await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "exportBackup" }, { Cookie: snkCookie }))).json();
  assert.equal(bkpRes.backup.counts.archivedSheets, 1);
  assert.ok(bkpRes.backup.archivedSheets.ch_bob);

  // 23f. Wiederherstellung aus Archiv mit toHome: true -> charLobby.ch_bob === false, Besitzer liest wieder
  const unarchRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "unarchiveSheet", charId: "ch_bob", toHome: true }, { Cookie: snkCookie }));
  assert.equal(unarchRes.status, 200);
  const unarchData = await unarchRes.json();
  assert.equal(unarchData.archived, false);
  assert.equal(unarchData.lobbyVisible, false);
  assert.equal(chars.get("ch_bob")._archived, undefined);
  const regAfterUnarch = chars.get("_lobby_meta_registry_").registry;
  assert.equal(regAfterUnarch.claims.ch_bob, "Bob");
  assert.equal(regAfterUnarch.charCampaigns.ch_bob, "camp_1");
  assert.equal(regAfterUnarch.charLobby.ch_bob, false);
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=ch_bob`, null, { Cookie: bobCookie }))).status, 200);

  // 23g. charLobby-Isolation in sanitizeRegistryForNonAdmin
  const bobLobbySpoof = JSON.parse(JSON.stringify(regAfterUnarch));
  bobLobbySpoof.charLobby.ch_snk = false;
  bobLobbySpoof.charLobby.ch_bob_def = false;
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: bobLobbySpoof
  }, { Cookie: bobCookie }))).status, 200);
  const regAfterBob = chars.get("_lobby_meta_registry_").registry;
  assert.equal(regAfterBob.charLobby.ch_snk, true, "Nicht-Admin darf fremden charLobby-Status nicht ändern");
  assert.equal(regAfterBob.charLobby.ch_bob_def, false, "Spieler darf eigenen charLobby-Status ändern");

  // Admin darf charLobby auch auf default- & Kampagnen-Bögen umschalten
  const snkLobbySet = JSON.parse(JSON.stringify(regAfterBob));
  snkLobbySet.charLobby.ch_bob_def = true;
  snkLobbySet.charLobby.ch_bob = false;
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: snkLobbySet
  }, { Cookie: snkCookie }))).status, 200);
  const regAfterSnk = chars.get("_lobby_meta_registry_").registry;
  assert.equal(regAfterSnk.charLobby.ch_bob_def, true);
  assert.equal(regAfterSnk.charLobby.ch_bob, false);

  // 23h. Archivierten Bogen direkt in Papierkorb verschieben -> _archived entfernt, _trashed gesetzt, Admin-GET=200, Admin-Save=409
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "archiveSheet", charId: "ch_bob" }, { Cookie: snkCookie }))).status, 200);
  assert.equal(chars.get("ch_bob")._archived, true);
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "trashSheet", charId: "ch_bob" }, { Cookie: snkCookie }))).status, 200);
  assert.equal(chars.get("ch_bob")._trashed, true);
  assert.equal(chars.get("ch_bob")._archived, undefined, "Nach Trash darf _archived nicht stehen bleiben");
  assert.equal((await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=ch_bob`, null, { Cookie: snkCookie }))).status, 200, "Admin darf Papierkorb-Bogen einsehen");
  assert.equal((await sheetsMod.default(makeReq("POST", SHEETS_URL, { ...chars.get("ch_bob"), profile: { name: "Fail" } }, { Cookie: snkCookie }))).status, 409, "Papierkorb-Bogen darf vor Wiederherstellung nicht überschrieben werden");

  passed++;
  console.log("✓ Security #23: Admin-Charakter-Archiv, Sichtbarkeits-Schutz, Backup & charLobby-Isolation");
})();

console.log(`\nAlle ${passed} Security-Tests erfolgreich bestanden!`);




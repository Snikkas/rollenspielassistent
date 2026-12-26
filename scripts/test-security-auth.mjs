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

  // GET _lobby_meta_registry_ strippt ALLE Hashes (auch für unmigrierten Charlie!)
  const regGet = await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=_lobby_meta_registry_`));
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

console.log(`\nAlle ${passed} Security-Tests erfolgreich bestanden!`);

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

console.log(`\nAlle ${passed} Security-Tests erfolgreich bestanden!`);

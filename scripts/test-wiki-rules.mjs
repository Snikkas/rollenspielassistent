import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

// Lightweight DOM & browser-globals mock for headless ES module testing
const storageMap = new Map();
globalThis.localStorage = {
  getItem: (k) => (storageMap.has(String(k)) ? storageMap.get(String(k)) : null),
  setItem: (k, v) => { storageMap.set(String(k), String(v)); },
  removeItem: (k) => { storageMap.delete(String(k)); },
  clear: () => { storageMap.clear(); }
};
const makeEl = () => ({
  style: { setProperty: () => {} },
  classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false }
});
globalThis.document = {
  documentElement: makeEl(),
  body: makeEl(),
  getElementById: () => null,
  querySelectorAll: () => [],
  querySelector: () => null,
  visibilityState: "visible",
  addEventListener: () => {}
};
globalThis.window = {
  location: { origin: "https://rollenspielassistent.de", pathname: "/", search: "" },
  history: { replaceState: () => {} },
  innerWidth: 1280,
  matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  addEventListener: () => {}
};

// Mock @netlify/blobs & yjs for backend tests
const yjsUrl = pathToFileURL(path.join(repoRoot, "js", "vendor", "yjs.js")).href;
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
            async setJSON(k, v) { map.set(k, JSON.parse(JSON.stringify(v))); },
            async set(k, v) { map.set(k, v); },
            async delete(k) { map.delete(k); },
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

process.env.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
process.env.SUPER_ADMIN_USER = "snikkas";
delete process.env.ADMIN_RECOVERY_CODE;

const authCrypto = await import("../netlify/lib/auth-crypto.mjs");
const sessionMod = await import("../netlify/lib/session.mjs");
const wikiStore = await import("../netlify/lib/wiki-store.mjs");
const authMod = await import("../netlify/functions/auth.mjs");
const sheetsMod = await import("../netlify/functions/sheets.mjs");
const wikiClient = await import("../js/wiki.js");

const AUTH_URL = "https://rollenspielassistent.de/.netlify/functions/auth";
const SHEETS_URL = "https://rollenspielassistent.de/.netlify/functions/sheets";

function makeReq(method, url, body = null, headers = {}) {
  return new Request(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-nf-client-connection-ip": "198.51.100.88",
      ...headers
    },
    body: body === null ? undefined : JSON.stringify(body)
  });
}

function extractSessionCookie(res) {
  const raw = res.headers.get("set-cookie") || "";
  const m = raw.match(/__Host-st_session=[^;]+/);
  return m ? m[0] : "";
}

async function runTests() {
  // === 1. Graph- & Beta-Wahrheits-Tests ===
  const graphRaw = readFileSync(path.join(repoRoot, "data", "wiki", "graph.json"), "utf8");
  const graphBytes = Buffer.byteLength(graphRaw, "utf8");
  assert.ok(graphBytes < 50 * 1024, `graph.json muss < 50 KB sein (ist ${graphBytes} Bytes)`);
  const graph = JSON.parse(graphRaw);
  const bundle = JSON.parse(readFileSync(path.join(repoRoot, "data", "wiki", "search-bundle.json"), "utf8"));
  const glossaryJson = JSON.parse(readFileSync(path.join(repoRoot, "data", "wiki", "glossary.json"), "utf8"));

  assert.equal(Object.keys(graph.nodes).length, bundle.articles.length, "graph.json & search-bundle.json Artikelanzahl stimmt überein");
  assert.equal(graph.stats.articles, bundle.articles.length);
  assert.equal(graph.stats.glossaryEntries, glossaryJson.entries.length);

  for (const [id, node] of Object.entries(graph.nodes)) {
    assert.equal(node.body, undefined, `Token-Schutz: graph.json Node "${id}" darf keinen Volltext (body) enthalten`);
    assert.equal(node.content, undefined, `Token-Schutz: graph.json Node "${id}" darf kein content-Feld enthalten`);
    for (const target of node.linksOut) {
      assert.ok(graph.nodes[target], `linksOut-Ziel "${target}" aus "${id}" fehlt im Graph`);
      assert.ok(graph.nodes[target].linksIn.includes(id), `Backlink-Symmetrie verletzt: "${id}" fehlt in ${target}.linksIn`);
    }
    for (const src of node.linksIn) {
      assert.ok(graph.nodes[src], `linksIn-Quelle "${src}" in "${id}" fehlt im Graph`);
      assert.ok(graph.nodes[src].linksOut.includes(id), `Backlink-Symmetrie verletzt: "${id}" fehlt in ${src}.linksOut`);
    }
  }

  // Verify zero broken wikilinks across bundle articles & glossary
  const aliasMap = new Map();
  for (const a of bundle.articles) {
    aliasMap.set(a.id.toLowerCase(), a.id);
    aliasMap.set(a.title.toLowerCase(), a.id);
    for (const al of (a.aliases || [])) aliasMap.set(al.toLowerCase(), a.id);
  }
  for (const a of bundle.articles) {
    for (const lnk of wikiClient.extractWikiLinks(a.body)) {
      assert.ok(wikiClient.resolveWikiTarget(lnk.target, bundle.articles, aliasMap), `Defekter Wikilink in ${a.id}: ${lnk.raw}`);
    }
  }
  for (const g of glossaryJson.entries) {
    for (const lnk of wikiClient.extractWikiLinks(g.desc)) {
      assert.ok(wikiClient.resolveWikiTarget(lnk.target, bundle.articles, aliasMap), `Defekter Wikilink im Glossar (${g.id}): ${lnk.raw}`);
    }
  }

  // Beta-Wahrheit Spot-Checks
  const byId = Object.fromEntries(bundle.articles.map((a) => [a.id, a]));
  assert.ok(byId["abwehr-und-blocken"].body.includes("1-Wurf-System"), "Blocken muss 1-Wurf-System dokumentieren");
  assert.ok(byId["abwehr-und-blocken"].body.includes("3 EG"), "Blocken muss statisch 3 EG dokumentieren");
  assert.ok(byId["erfolgsgrade-und-krits"].body.includes("101 − Wurf"), "MEG-Formel 101 − Wurf muss dokumentiert sein");
  assert.ok(byId["erfolgsgrade-und-krits"].body.includes("Über-100-Regel"), "Über-100-Regel muss dokumentiert sein");
  assert.ok(byId["waffen-eigenschaften-tags"].body.includes("Erweitert die kritische Endziffer"), "Tödlich (X) muss kritische Endziffer erweitern");
  assert.ok(byId["fertigkeiten-und-raenge"].body.includes("Marginal") && byId["fertigkeiten-und-raenge"].body.includes("Fundamental") && byId["fertigkeiten-und-raenge"].body.includes("Grandios"));
  assert.ok(byId["sekundaerwerte-und-ressourcen"].body.includes("max(1, ⌊Defizit / 2⌋)"), "AP/mAP-Überzugsformel muss Beta-Stand (PR #101) entsprechen");
  assert.equal(byId["obsidian-abgleich-protokoll"].status, "draft", "Abgleichprotokoll muss Admin-Entwurf sein");

  for (const a of bundle.articles) {
    if (a.id === "obsidian-abgleich-protokoll") continue;
    for (const line of a.body.split("\n")) {
      if (/Flutphase|Ebbephase|Fokuspunkte/i.test(line)) {
        assert.ok(/überholt|ersetzt|frühere/i.test(line), `Veraltete Regelbegriffe in veröffentlichtem Artikel "${a.id}": ${line}`);
      }
    }
  }
  console.log("OK 1/3 Graph, Token-Schutz & Beta-Wahrheits-Checks");

  // === 2. Frontend-Parser & Hybrid-Merge-Tests ===
  const mdOut = wikiClient.parseWikiMarkdown(
    "## Überschrift\n\nHallo [[Blocken|zum Block]] und <script>alert(1)</script>!\n\n:::warnung Achtung\nText\n:::\n\n| A | B |\n| --- | --- |\n| 1 | 2 |",
    bundle.articles,
    aliasMap,
    false
  );
  assert.ok(mdOut.html.includes('data-wiki-link="abwehr-und-blocken"'), "Alias [[Blocken]] muss auf abwehr-und-blocken auflösen");
  assert.ok(mdOut.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"), "XSS-Tags müssen escaped werden");
  assert.ok(!mdOut.html.includes("<script>"), "Keine rohen script-Tags im HTML");
  assert.ok(mdOut.html.includes("st-wiki-note is-warnung"), ":::warnung muss is-warnung Klasse erhalten");
  assert.ok(mdOut.html.includes("st-wiki-tbl"), "Tabellen müssen als st-wiki-tbl gerendert werden");
  assert.equal(mdOut.toc.length, 1);

  const cloudSample = {
    articleOverrides: {
      "abwehr-und-blocken": {
        id: "abwehr-und-blocken",
        title: "Abwehr & Blocken",
        category: "Kampf & Aktionen",
        order: 20,
        status: "published",
        tags: ["kampf"],
        aliases: ["Blocken"],
        summary: "Live-Update",
        body: "Live-Test [[Würfelsystem (W100)]]"
      },
      "admin-secret-draft": {
        id: "admin-secret-draft",
        title: "Geheimer Entwurf",
        category: "Grundlagen",
        order: 99,
        status: "draft",
        tags: [],
        aliases: [],
        summary: "Nur Admin",
        body: "Geheim"
      }
    },
    deletedArticleIds: [],
    glossaryOverrides: {},
    deletedGlossaryIds: []
  };
  const userMerged = wikiClient.mergeWikiState(bundle, cloudSample, false);
  const adminMerged = wikiClient.mergeWikiState(bundle, cloudSample, true);
  assert.ok(!userMerged.articles.some((a) => a.status === "draft"), "Nicht-Admin darf keine Entwürfe sehen");
  assert.ok(adminMerged.articles.some((a) => a.id === "admin-secret-draft"), "Admin muss Live-Entwürfe sehen");
  assert.equal(userMerged.articles.find((a) => a.id === "abwehr-und-blocken").sourceState, "override");
  assert.ok(userMerged.backlinks.get("wuerfelsystem-w100").has("abwehr-und-blocken"), "Live-Backlinks müssen aktualisiert werden");

  const exportedMd = wikiClient.formatWikiArticleAsMarkdown(userMerged.articles.find((a) => a.id === "vorwort"));
  assert.ok(exportedMd.startsWith("---\nid: vorwort\n"), "Markdown-Export muss gültiges YAML-Frontmatter haben");
  console.log("OK 2/3 Frontend-Parser, XSS-Schutz, Hybrid-Merge & Export");

  // === 3. Backend-Security & Audit-Log-Tests ===
  globalThis.__MOCK_STORES__ = new Map();
  globalThis.__MOCK_STORES__.set("scherbensturm-auth", new Map());
  globalThis.__MOCK_STORES__.set("scherbensturm-chars", new Map());
  globalThis.__MOCK_STORES__.set("scherbensturm-maps", new Map());
  globalThis.__MOCK_STORES__.set("scherbensturm-sheet-room", new Map());

  const chars = globalThis.__MOCK_STORES__.get("scherbensturm-chars");
  const authMap = globalThis.__MOCK_STORES__.get("scherbensturm-auth");
  const pwSnk = "SuperAdminPass!123";
  const pwAlice = "CoAdminAlicePass!123";
  const pwGm = "GameMasterPass!123";
  const pwBob = "RegularBobPass!123";
  const seedAuthUser = async (key, displayName, pw, extra = {}) => {
    authMap.set(`user:${key}`, {
      userKey: key,
      username: displayName,
      passwordHash: await authCrypto.hashPassword(pw),
      sessionVersion: 1,
      mustChangePassword: false,
      isAdmin: false,
      ...extra
    });
  };
  authMap.set("_config_", { v: 1, coAdmins: ["alice"] });
  await seedAuthUser("snikkas", "Snikkas", pwSnk, { isAdmin: true, isSuperAdmin: true });
  await seedAuthUser("alice", "Alice", pwAlice, { isAdmin: true });
  await seedAuthUser("gm", "GM", pwGm, { isAdmin: false });
  await seedAuthUser("bob", "Bob", pwBob, { isAdmin: false });
  chars.set("_lobby_meta_registry_", {
    charId: "_lobby_meta_registry_",
    profile: { name: "__REGISTRY__" },
    registry: {
      gmUsers: ["GM"],
      campaigns: [{ id: "camp_1", name: "Test", owner: "Snikkas", allowedUsers: ["Bob", "GM"], gmUsers: ["GM"] }],
      users: {
        Snikkas: { userId: "usr_snk", createdAt: "01.01.2026", avatar: "", nameHistory: [] },
        Alice: { userId: "usr_a", createdAt: "01.01.2026", avatar: "", nameHistory: [] },
        GM: { userId: "usr_gm", createdAt: "01.01.2026", avatar: "", nameHistory: [] },
        Bob: { userId: "usr_b", createdAt: "01.01.2026", avatar: "", nameHistory: [] }
      }
    }
  });
  // Keep session secret initialized
  assert.ok(sessionMod);

  const login = async (username, password) => {
    const r = await authMod.default(makeReq("POST", AUTH_URL, { action: "login", username, password }));
    assert.equal(r.status, 200, `Login für ${username} fehlgeschlagen`);
    return extractSessionCookie(r);
  };
  const snkCookie = await login("Snikkas", pwSnk);
  const aliceCookie = await login("Alice", pwAlice);
  const gmCookie = await login("GM", pwGm);
  const bobCookie = await login("Bob", pwBob);

  // Leerer Store liefert 200 mit leerem Wiki-Dokument
  const emptyGet = await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=${wikiStore.WIKI_STORE_ID}`, null, { Cookie: bobCookie }));
  assert.equal(emptyGet.status, 200);
  const emptyDoc = await emptyGet.json();
  assert.deepEqual(emptyDoc.auditLog, []);

  // Nicht-Admin & Global-GM dürfen weder wikiMutate noch rohes POST auf _wiki_rules_ ausführen
  for (const [label, cookie] of [["Bob", bobCookie], ["GM", gmCookie]]) {
    const rMut = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
      action: "wikiMutate",
      mutation: { op: "upsertArticle", article: { id: "hack", title: "Hack", category: "Grundlagen", body: "Nope" } }
    }, { Cookie: cookie }));
    assert.equal(rMut.status, 403, `${label} muss 403 bei wikiMutate erhalten`);

    const rRaw = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
      charId: wikiStore.WIKI_STORE_ID,
      articleOverrides: { hack: { id: "hack", title: "Hack" } },
      _reqAuth: { isAdmin: true, actorUser: "Snikkas" }
    }, { Cookie: cookie }));
    assert.equal(rRaw.status, 403, `${label} muss 403 bei rohem POST auf _wiki_rules_ erhalten`);
  }

  // Auch Admin darf rohes POST nicht am Audit-Log vorbeischleusen
  const admRaw = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    charId: wikiStore.WIKI_STORE_ID,
    articleOverrides: {}
  }, { Cookie: snkCookie }));
  assert.equal(admRaw.status, 400, "Roher Admin-POST auf _wiki_rules_ muss 400 liefern");

  // Co-Admin Alice erstellt geheimen Entwurf + veröffentlichten Artikel (fälschungssicherer Server-Actor!)
  const createDraft = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    action: "wikiMutate",
    admin: "SPOOFED_USER",
    mutation: {
      op: "upsertArticle",
      admin: "SPOOFED_USER",
      article: {
        id: "live-entwurf",
        title: "Live Entwurf",
        category: "Grundlagen",
        status: "draft",
        tags: ["test"],
        summary: "Nur Admin",
        body: "Geheimtext"
      }
    }
  }, { Cookie: aliceCookie }));
  assert.equal(createDraft.status, 200);
  const draftRes = await createDraft.json();
  assert.equal(draftRes.auditEntry.admin, "Alice", "Audit-Log muss verifizierten Session-Namen statt Client-Spoof speichern");
  assert.equal(draftRes.auditEntry.action, "create");

  // Super-Admin Snikkas ändert einen Git-Artikel (mit baseSnapshot für sauberes Feld-Diff)
  const updRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    action: "wikiMutate",
    mutation: {
      op: "upsertArticle",
      isGitBase: true,
      baseSnapshot: { id: "abwehr-und-blocken", title: "Abwehr & Blocken", category: "Kampf & Aktionen", order: 20, status: "published", summary: "Alt", tags: ["kampf"], aliases: ["Blocken"], betaVerified: true, body: "Alt" },
      article: { id: "abwehr-und-blocken", title: "Abwehr & Blocken", category: "Kampf & Aktionen", order: 20, status: "published", summary: "Neu", tags: ["kampf", "beta-referenz"], aliases: ["Blocken"], betaVerified: true, body: "Neu Text" }
    }
  }, { Cookie: snkCookie }));
  assert.equal(updRes.status, 200);
  const updJson = await updRes.json();
  assert.equal(updJson.auditEntry.admin, "Snikkas");
  assert.equal(updJson.auditEntry.action, "update");
  assert.ok(updJson.auditEntry.changedFields.includes("summary") && updJson.auditEntry.changedFields.includes("body"));

  // Glossar-Mutationen & Reset
  const glRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    action: "wikiMutate",
    mutation: { op: "upsertGlossary", entry: { id: "g-live", abbr: "TST", name: "Testbegriff", cat: "Würfel & Kampf", desc: "Kurztext" } }
  }, { Cookie: aliceCookie }));
  assert.equal(glRes.status, 200);

  // Rollenfilterung bei GET
  const bobGet = await (await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=${wikiStore.WIKI_STORE_ID}`, null, { Cookie: bobCookie }))).json();
  assert.equal(bobGet.articleOverrides["live-entwurf"], undefined, "Nicht-Admin darf keinen Draft-Override empfangen");
  assert.ok(bobGet.articleOverrides["abwehr-und-blocken"], "Nicht-Admin muss veröffentlichten Override empfangen");
  assert.deepEqual(bobGet.auditLog, [], "Nicht-Admin darf kein Audit-Log empfangen");

  const snkGet = await (await sheetsMod.default(makeReq("GET", `${SHEETS_URL}?id=${wikiStore.WIKI_STORE_ID}`, null, { Cookie: snkCookie }))).json();
  assert.ok(snkGet.articleOverrides["live-entwurf"], "Admin muss Draft-Override empfangen");
  assert.equal(snkGet.auditLog.length, 3, "Audit-Log muss alle 3 Admin-Aktionen enthalten");

  // Reset auf Git-Stand
  const rstRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, {
    action: "wikiMutate",
    mutation: { op: "resetArticleOverride", id: "abwehr-und-blocken", targetTitle: "Abwehr & Blocken", targetCategory: "Kampf & Aktionen" }
  }, { Cookie: snkCookie }));
  assert.equal(rstRes.status, 200);
  const rstJson = await rstRes.json();
  assert.equal(rstJson.doc.articleOverrides["abwehr-und-blocken"], undefined);
  assert.equal(rstJson.auditEntry.action, "reset");

  // Backup enthält _wiki_rules_
  const bkpRes = await sheetsMod.default(makeReq("POST", SHEETS_URL, { action: "exportBackup" }, { Cookie: snkCookie }));
  assert.equal(bkpRes.status, 200);
  const bkpJson = await bkpRes.json();
  assert.ok(bkpJson.backup?.systemStores && bkpJson.backup.systemStores[wikiStore.WIKI_STORE_ID], "Admin-Backup muss _wiki_rules_ enthalten");
  console.log("OK 3/4 Backend Admin-Rechte, Draft-Isolation, Audit-Log & Backup");

  // === 4. Umbenennung „Regelwerk (Wiki)“ & Scroll-Erhalt in Sidebars ===
  const stateMod = await import("../js/state.js");
  const shellMod = await import("../js/shell.js");
  const wikiHtml = wikiClient.renderWikiModalHtml();
  assert.ok(wikiHtml.includes("Regelwerk (Wiki)"), "Wiki-Modal muss 'Regelwerk (Wiki)' enthalten");
  assert.ok(!/Regelsystem[- ]Wiki/i.test(wikiHtml), "Wiki-Modal darf kein altes 'Regelsystem Wiki' enthalten");

  for (const rel of ["index.html", "js/shell.js", "js/modals.js", "js/wiki.js", "netlify/lib/wiki-store.mjs"]) {
    const content = readFileSync(path.join(repoRoot, rel), "utf8");
    assert.ok(!/Regelsystem Wiki/.test(content), `${rel} darf kein 'Regelsystem Wiki' mehr enthalten`);
  }

  // Mock DOM für in-place Scroll-Erhalt in refreshWikiIfOpen()
  const makeClassList = () => {
    const set = new Set();
    return {
      toggle: (cls, force) => {
        if (force === undefined) { if (set.has(cls)) set.delete(cls); else set.add(cls); }
        else if (force) set.add(cls);
        else set.delete(cls);
      },
      add: (cls) => set.add(cls),
      remove: (cls) => set.delete(cls),
      contains: (cls) => set.has(cls)
    };
  };
  const makeScrollNode = (scrollTop = 0) => ({
    scrollTop,
    scrollLeft: 0,
    isConnected: true,
    innerHTML: "",
    disabled: false,
    title: "",
    dataset: {},
    classList: makeClassList(),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  });
  const fakeMeta = makeScrollNode(95);
  const fakeSb = makeScrollNode(240);
  const fakeMain = makeScrollNode(180);
  fakeMain.querySelector = (sel) => (sel === ".st-wiki-meta-col" ? fakeMeta : null);
  const fakeBackdrop = makeScrollNode(0);
  const fakeShell = {
    classList: makeClassList(),
    querySelector: (sel) => {
      if (sel === "#wikiSidebar, .st-wiki-sidebar") return fakeSb;
      if (sel === "#wikiMainScroll") return fakeMain;
      if (sel === ".st-wiki-sb-backdrop") return fakeBackdrop;
      return null;
    },
    querySelectorAll: () => []
  };
  const fakeModalMount = {
    innerHTML: "",
    querySelector: (sel) => {
      if (sel === "#wikiShell") return fakeShell;
      if (sel === ".st-wiki-backdrop") return fakeBackdrop;
      if (sel === "#wikiSidebar, .st-wiki-sidebar") return fakeSb;
      if (sel === "#wikiMainScroll") return fakeMain;
      return null;
    },
    querySelectorAll: () => []
  };

  // Mock für Haupt-Sidebar (.sb-scroll) in renderSidebar()
  const fakeAppSb = makeScrollNode(165);
  const fakeSidebarMount = {
    hidden: false,
    dataset: { sig: "" },
    innerHTML: "",
    classList: makeClassList(),
    querySelector: (sel) => (sel === ".sb-scroll" ? fakeAppSb : null),
    querySelectorAll: () => []
  };

  const prevGetById = globalThis.document.getElementById;
  const prevModal = stateMod.UI.modal;
  const prevInHome = stateMod.UI.inHome;
  const prevInLobby = stateMod.UI.inLobby;
  const prevUser = stateMod.CLOUD.currentUser;
  const prevRaf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (fn) => { fn(); return 0; };
  globalThis.document.getElementById = (id) => {
    if (id === "modalMount") return fakeModalMount;
    if (id === "sidebarMount") return fakeSidebarMount;
    return null;
  };

  try {
    stateMod.UI.modal = "info";
    wikiClient.refreshWikiIfOpen(true);
    assert.equal(fakeSb.scrollTop, 240, "Wiki-Sidebar darf bei Artikelwechsel (resetScroll=true) nicht nach oben springen");
    assert.equal(fakeMain.scrollTop, 0, "Wiki-Artikelbereich soll bei Artikelwechsel nach oben zurückgesetzt werden");

    fakeMain.scrollTop = 180;
    fakeMeta.scrollTop = 95;
    wikiClient.refreshWikiIfOpen(false);
    assert.equal(fakeSb.scrollTop, 240, "Wiki-Sidebar darf bei Kategorie-Toggle (resetScroll=false) nicht nach oben springen");
    assert.equal(fakeMain.scrollTop, 180, "Wiki-Artikelbereich soll bei resetScroll=false seine Scroll-Position behalten");
    assert.equal(fakeMeta.scrollTop, 95, "Wiki-Metaspalte soll bei resetScroll=false ihre Scroll-Position behalten");

    stateMod.CLOUD.currentUser = "snikkas";
    stateMod.UI.inHome = true;
    stateMod.UI.inLobby = false;
    fakeAppSb.scrollTop = 165;
    shellMod.renderSidebar();
    assert.equal(fakeAppSb.scrollTop, 165, "Haupt-Sidebar (.sb-scroll) muss Scroll-Position beim ersten Render behalten");
    assert.ok(fakeSidebarMount.innerHTML.includes("Regelwerk (Wiki)"), "Haupt-Sidebar muss 'Regelwerk (Wiki)' anzeigen");
    assert.ok(fakeSidebarMount.innerHTML.includes('data-scroll-key="appSidebar"'), "Haupt-Sidebar muss data-scroll-key='appSidebar' tragen");

    fakeAppSb.scrollTop = 165;
    stateMod.UI.inHome = false;
    stateMod.UI.inLobby = true;
    shellMod.renderSidebar();
    assert.equal(fakeAppSb.scrollTop, 165, "Haupt-Sidebar (.sb-scroll) muss Scroll-Position beim Ansichts-Wechsel behalten");
  } finally {
    globalThis.document.getElementById = prevGetById;
    globalThis.requestAnimationFrame = prevRaf;
    stateMod.UI.modal = prevModal;
    stateMod.UI.inHome = prevInHome;
    stateMod.UI.inLobby = prevInLobby;
    stateMod.CLOUD.currentUser = prevUser;
  }
  console.log("OK 4/4 Umbenennung 'Regelwerk (Wiki)' & Scroll-Erhalt in Wiki-/Haupt-Sidebar");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});

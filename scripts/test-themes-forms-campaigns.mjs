import assert from 'node:assert/strict';

// Lightweight DOM & browser-globals mock for headless ES module testing
const storageMap = new Map();
globalThis.localStorage = {
  getItem: (k) => (storageMap.has(String(k)) ? storageMap.get(String(k)) : null),
  setItem: (k, v) => { storageMap.set(String(k), String(v)); },
  removeItem: (k) => { storageMap.delete(String(k)); },
  clear: () => { storageMap.clear(); }
};
const cssVars = new Map();
const docClasses = new Set();
const makeEl = () => ({
  style: {
    setProperty: (k, v) => cssVars.set(k, v),
    backgroundImage: '', backgroundSize: '', backgroundPosition: '', filter: '', transform: '', opacity: ''
  },
  classList: {
    toggle: (cls, force) => {
      if (force === undefined) { if (docClasses.has(cls)) docClasses.delete(cls); else docClasses.add(cls); }
      else if (force) docClasses.add(cls);
      else docClasses.delete(cls);
    }
  }
});
const bgLayerEl = makeEl();
const bgScrimEl = makeEl();
globalThis.document = {
  documentElement: makeEl(),
  body: { classList: { contains: () => false, toggle: () => {}, add: () => {}, remove: () => {} } },
  getElementById: (id) => (id === 'bgLayer' ? bgLayerEl : id === 'bgScrim' ? bgScrimEl : null),
  querySelectorAll: () => [],
  querySelector: () => null,
  visibilityState: 'visible',
  addEventListener: () => {}
};
globalThis.window = {
  location: { origin: 'https://test.local', pathname: '/', search: '' },
  history: { replaceState: () => {} },
  matchMedia: () => ({ matches: false }),
  addEventListener: () => {}
};

const { DEFAULT_PALETTE_ID, PALETTES, LEGACY_PALETTES, TABS } = await import('../js/constants.js');
const stateMod = await import('../js/state.js');
const {
  UI, CLOUD, defaultState, setS, mergeLoaded, normalizeForeignSheet,
  normalizeThemePrefs, createDefaultThemePrefs, mergeThemePrefs,
  applySessionTheme, persistCurrentThemeChange, resolvePaletteColors, applyTheme,
  getBaseForm, getActiveForm, makeLegacyCustomPaletteEntry, getCharCampaignId
} = stateMod;
const {
  toggleFormsEnabled, createCharacterForm, switchCharacterForm,
  setFormUseOwnTheme, setFormPalette, setFormDarkMode
} = await import('../js/forms.js');
const {
  isCharLobbyVisible, markCharPrivate, markCharLobbyVisible,
  ownCharacters, renderHomeHtml, dropCharAccountMeta
} = await import('../js/account.js');

let passed = 0;
function test(name, fn) {
  storageMap.clear();
  CLOUD.currentUser = '';
  CLOUD.isAdmin = false;
  CLOUD.viewingRemote = false;
  CLOUD.list = [];
  CLOUD.confirmDelCloudId = null;
  CLOUD.registry = {
    claims: {},
    users: {},
    charCampaigns: {},
    charLobby: {},
    charStats: {},
    campaigns: [
      { id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false },
      { id: 'camp_sturm', name: 'Scherbensturm', allowedUsers: ['Snikkas'], gmUsers: [], archived: false }
    ]
  };
  UI.inLobby = false;
  UI.inHome = false;
  UI.sheetLoaded = true;
  UI.modal = null;
  setS(defaultState());
  fn();
  passed++;
  console.log(`✓ ${name}`);
}

function lum(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrastRatio(a, b) {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// 1. Sanzo Wada Palettes & WCAG Contrast
test('Sanzo Wada palettes: 16 presets, valid hex, high WCAG contrast (Dark & Light)', () => {
  const entries = Object.entries(PALETTES);
  assert.equal(entries.length, 16);
  assert.ok(PALETTES[DEFAULT_PALETTE_ID], 'DEFAULT_PALETTE_ID must exist in PALETTES');
  for (const [key, pal] of entries) {
    assert.ok(!LEGACY_PALETTES[key], `No key collision with LEGACY_PALETTES for ${key}`);
    assert.equal(pal[2].length, 3, `3 swatch dots for ${key}`);
    for (const [modeName, arr] of [['dark', pal[3]], ['light', pal[4]]]) {
      const [, bg, acc, acc2, txt, mut, btnTxt] = arr;
      for (const hex of [bg, acc, acc2, txt, mut, btnTxt]) {
        assert.match(hex, /^#[0-9a-fA-F]{6}$/, `${key} ${modeName} valid 6-digit hex: ${hex}`);
      }
      assert.ok(contrastRatio(txt, bg) >= 7.0, `${key} ${modeName} txt/bg >= 7`);
      assert.ok(contrastRatio(mut, bg) >= 4.5, `${key} ${modeName} mut/bg >= 4.5`);
      assert.ok(contrastRatio(btnTxt, acc) >= 4.5, `${key} ${modeName} btnTxt/acc >= 4.5`);
      assert.ok(contrastRatio(acc, bg) >= 4.5, `${key} ${modeName} acc/bg >= 4.5`);
    }
  }
});

test('Brand-new defaults use Wada default palette with zero legacy custom palettes', () => {
  const ds = defaultState();
  assert.equal(ds.appearance.global.palette, DEFAULT_PALETTE_ID);
  assert.equal(ds.appearance.lobby.palette, DEFAULT_PALETTE_ID);
  assert.deepEqual(ds.customPalettes, []);

  const tp = createDefaultThemePrefs();
  assert.equal(tp.lobby.palette, DEFAULT_PALETTE_ID);
  assert.equal(tp.sheet.global.palette, DEFAULT_PALETTE_ID);
  assert.deepEqual(tp.customPalettes, []);
});

// 2. Legacy Color Scheme Migration
test('Legacy migration: all 16 old palettes convert cleanly in dark & light mode with 6-digit hex', () => {
  for (const key of Object.keys(LEGACY_PALETTES)) {
    for (const isDark of [true, false]) {
      const entry = makeLegacyCustomPaletteEntry(key, isDark);
      assert.ok(entry, `Migrated entry for ${key} dark=${isDark}`);
      assert.match(entry.id, new RegExp(`^legacy_${key}_(dk|lt)$`));
      for (const f of ['bg', 'acc', 'acc2', 'txt', 'mut', 'btnTxt']) {
        assert.match(entry[f], /^#[0-9a-f]{6}$/, `${key} ${f} expanded to 6-digit hex`);
      }
    }
  }
});

test('Legacy migration in themePrefs: preserves active lobby/char/perTab schemes, skips unused tabs, is idempotent', () => {
  const rawLegacyPrefs = {
    dark: true,
    lobby: { palette: 'seastorm', bg: '', overlay: 75, blur: 0, fit: 'cover', pos: 'center' },
    sheet: { mode: 'global', global: { palette: 'azur' }, tabs: { attributes: { palette: 'azur' } } },
    sheetCustomized: false,
    sheetByChar: {
      char_a: {
        dark: true,
        mode: 'global',
        global: { palette: 'bloodfire' },
        tabs: { attributes: { palette: 'azur' }, skills: { palette: 'azur' } },
        updatedAtMs: 100
      },
      char_b: {
        dark: false,
        mode: 'global',
        global: { palette: 'orokin' },
        tabs: { attributes: { palette: 'azur' } },
        updatedAtMs: 100
      },
      char_c: {
        dark: true,
        mode: 'perTab',
        global: { palette: 'necro' },
        tabs: { attributes: { palette: 'fae' }, skills: { palette: 'azur' } },
        updatedAtMs: 100
      }
    },
    customPalettes: [],
    updatedAtMs: 200
  };

  const norm1 = normalizeThemePrefs(rawLegacyPrefs);
  assert.equal(norm1.lobby.palette, 'legacy_seastorm_dk');
  assert.equal(norm1.sheetByChar.char_a.global.palette, 'legacy_bloodfire_dk');
  // Unused global-mode tab with default 'azur' should upgrade to new Wada default without creating spurious custom palette
  assert.equal(norm1.sheetByChar.char_a.tabs.attributes.palette, DEFAULT_PALETTE_ID);
  assert.equal(norm1.sheetByChar.char_b.global.palette, 'legacy_orokin_lt');
  assert.equal(norm1.sheetByChar.char_c.global.palette, 'legacy_necro_dk');
  assert.equal(norm1.sheetByChar.char_c.tabs.attributes.palette, 'legacy_fae_dk');
  assert.equal(norm1.sheetByChar.char_c.tabs.skills.palette, 'legacy_azur_dk');

  const ids = norm1.customPalettes.map(p => p.id).sort();
  assert.deepEqual(ids, [
    'legacy_azur_dk',
    'legacy_bloodfire_dk',
    'legacy_fae_dk',
    'legacy_necro_dk',
    'legacy_orokin_lt',
    'legacy_seastorm_dk'
  ]);

  // Verify exact colors match LEGACY_PALETTES.bloodfire dark
  const bfCustom = norm1.customPalettes.find(p => p.id === 'legacy_bloodfire_dk');
  assert.equal(bfCustom.bg, '#140608');
  assert.equal(bfCustom.acc, '#ef4444');
  assert.equal(bfCustom.acc2, '#f97316');
  assert.equal(bfCustom.btnTxt, '#ffffff');

  // Verify idempotency
  const norm2 = normalizeThemePrefs(norm1);
  assert.deepEqual(norm2.customPalettes, norm1.customPalettes);
  assert.equal(norm2.lobby.palette, norm1.lobby.palette);
  assert.equal(norm2.sheetByChar.char_a.global.palette, norm1.sheetByChar.char_a.global.palette);
});

test('Legacy migration: mergeThemePrefs retains referenced custom palettes from losing side', () => {
  const local = {
    dark: true,
    lobby: { palette: 'wada_indigo' },
    sheetByChar: {
      char_old: { dark: true, mode: 'global', global: { palette: 'cyberneon' }, updatedAtMs: 500 }
    },
    customPalettes: [],
    updatedAtMs: 300
  };
  const remote = {
    dark: true,
    lobby: { palette: 'wada_bremen' },
    sheetByChar: {},
    customPalettes: [],
    updatedAtMs: 400
  };
  const merged = mergeThemePrefs(local, remote);
  assert.equal(merged.sheetByChar.char_old.global.palette, 'legacy_cyberneon_dk');
  assert.ok(merged.customPalettes.some(p => p.id === 'legacy_cyberneon_dk'));
});

test('Legacy migration on loaded sheet + forms preserves exact colors on Grundform and alternate forms', () => {
  const rawSheet = defaultState();
  rawSheet.charId = 'hero_legacy_1';
  rawSheet.appearance.dark = true;
  rawSheet.appearance.global.palette = 'crimson';
  rawSheet.forms = {
    enabled: true,
    activeFormId: 'f_wolf',
    secTransferMode: 'ratio',
    potTrSyncMigrated: true,
    items: [
      {
        id: 'base',
        isBase: true,
        name: 'Mensch',
        useOwnTheme: true,
        theme: { dark: true, mode: 'global', global: { palette: 'emerald' }, tabs: {} }
      },
      {
        id: 'f_wolf',
        isBase: false,
        name: 'Wolf',
        useOwnTheme: true,
        theme: { dark: false, mode: 'global', global: { palette: 'crimson' }, tabs: {} }
      }
    ]
  };

  mergeLoaded(rawSheet);
  const bf = getBaseForm(stateMod.S);
  const af = getActiveForm(stateMod.S);
  assert.equal(af.id, 'f_wolf');
  assert.equal(bf.theme.global.palette, 'legacy_emerald_dk');
  assert.equal(af.theme.global.palette, 'legacy_crimson_lt');
  assert.equal(stateMod.S.appearance.global.palette, 'legacy_crimson_lt');
  assert.ok(stateMod.S.customPalettes.some(p => p.id === 'legacy_emerald_dk'));
  assert.ok(stateMod.S.customPalettes.some(p => p.id === 'legacy_crimson_lt'));

  // Resolved colors on Wolf must match LEGACY_PALETTES.crimson light
  const wolfColors = resolvePaletteColors(stateMod.S.appearance.global, false);
  assert.equal(wolfColors[0], 1); // isLt
  assert.equal(wolfColors[1], '#fff1f2');
  assert.equal(wolfColors[2], '#e11d48');

  // Switch back to Grundform -> must restore legacy emerald dark!
  switchCharacterForm('base', { silent: true });
  const baseColors = resolvePaletteColors(stateMod.S.appearance.global, false);
  assert.equal(baseColors[0], 0); // dark
  assert.equal(baseColors[1], '#04130e');
  assert.equal(baseColors[2], '#10b981');
});

// 3. Alternate Forms Independent Designs
test('Alternate forms: editing design while on alternate form auto-isolates from Grundform', () => {
  CLOUD.currentUser = 'Snikkas';
  CLOUD.registry.users.Snikkas = { userId: 'usr_1', themePrefs: createDefaultThemePrefs() };
  stateMod.S.charId = 'char_forms_1';
  stateMod.S.appearance.global.palette = 'wada_indigo';
  persistCurrentThemeChange({ scope: 'sheet' });

  toggleFormsEnabled(true);
  const wolf = createCharacterForm({ name: 'Wolf', switchNow: true });
  assert.equal(wolf.useOwnTheme, false);

  // User changes palette directly in Settings while Wolf is active
  stateMod.S.appearance.global.palette = 'wada_cinnabar';
  stateMod.S.appearance.dark = false;
  persistCurrentThemeChange({ scope: 'auto' });

  assert.equal(wolf.useOwnTheme, true, 'useOwnTheme should auto-activate');
  assert.equal(wolf.theme.global.palette, 'wada_cinnabar');
  assert.equal(wolf.theme.dark, false);

  // Grundform and user sheetByChar MUST remain untouched!
  const bf = getBaseForm(stateMod.S);
  assert.equal(bf.theme.global.palette, 'wada_indigo');
  assert.equal(bf.theme.dark, true);
  assert.equal(CLOUD.registry.users.Snikkas.themePrefs.sheetByChar.char_forms_1.global.palette, 'wada_indigo');

  // Switch back to Grundform and then back to Wolf
  switchCharacterForm('base', { silent: true });
  assert.equal(stateMod.S.appearance.global.palette, 'wada_indigo');
  assert.equal(stateMod.S.appearance.dark, true);

  switchCharacterForm(wolf.id, { silent: true });
  assert.equal(stateMod.S.appearance.global.palette, 'wada_cinnabar');
  assert.equal(stateMod.S.appearance.dark, false);

  // Revert Wolf to inherit Grundform design
  setFormUseOwnTheme(wolf.id, false);
  assert.equal(stateMod.S.appearance.global.palette, 'wada_indigo');
  assert.equal(stateMod.S.appearance.dark, true);
});

test('Alternate forms: multiple forms + perTab palette + custom palette survive reload without clobbering Grundform', () => {
  CLOUD.currentUser = 'Snikkas';
  const myCp = {
    id: 'cp_nightgold',
    name: 'Nachtgold',
    isLt: false,
    bg: '#100e14',
    acc: '#e2b94c',
    acc2: '#7a8ec4',
    txt: '#f4efe6',
    mut: '#a8a2b2',
    btnTxt: '#141008'
  };
  const tp = createDefaultThemePrefs();
  tp.customPalettes = [myCp];
  CLOUD.registry.users.Snikkas = { userId: 'usr_1', themePrefs: tp };

  stateMod.S.charId = 'char_forms_2';
  stateMod.S.customPalettes = [myCp];
  stateMod.S.appearance.global.palette = 'wada_bremen';
  toggleFormsEnabled(true);

  const f2 = createCharacterForm({ name: 'Schatten', switchNow: false });
  setFormUseOwnTheme(f2.id, true);
  setFormPalette(f2.id, myCp.id);

  const f3 = createCharacterForm({ name: 'Licht', switchNow: true });
  setFormUseOwnTheme(f3.id, true);
  stateMod.S.appearance.mode = 'perTab';
  TABS.forEach(t => { stateMod.S.appearance.tabs[t.id].palette = 'wada_celadon'; });
  persistCurrentThemeChange({ scope: 'sheet' });

  // setFormPalette on perTab form updates all tabs too
  setFormPalette(f3.id, 'wada_garnet');
  assert.equal(f3.theme.global.palette, 'wada_garnet');
  TABS.forEach(t => assert.equal(f3.theme.tabs[t.id].palette, 'wada_garnet'));

  // Simulate cloud save & reload on a device WITHOUT sheetByChar[char_forms_2] and WITHOUT raw.customPalettes!
  switchCharacterForm(f2.id, { silent: true });
  const savedBlob = JSON.parse(JSON.stringify(stateMod.S));
  savedBlob.customPalettes = []; // custom palette only lives in user themePrefs!
  delete CLOUD.registry.users.Snikkas.themePrefs.sheetByChar.char_forms_2;

  mergeLoaded(savedBlob);
  // Active form f2 keeps custom palette, Grundform STILL has wada_bremen (NOT overwritten by f2!)
  assert.equal(getActiveForm(stateMod.S).id, f2.id);
  assert.equal(getActiveForm(stateMod.S).theme.global.palette, myCp.id);
  assert.equal(stateMod.S.appearance.global.palette, myCp.id);
  assert.equal(getBaseForm(stateMod.S).theme.global.palette, 'wada_bremen');

  switchCharacterForm('base', { silent: true });
  assert.equal(stateMod.S.appearance.global.palette, 'wada_bremen');

  switchCharacterForm(f3.id, { silent: true });
  assert.equal(stateMod.S.appearance.global.palette, 'wada_garnet');
  assert.equal(stateMod.S.appearance.tabs.attributes.palette, 'wada_garnet');
});

// 4. Campaign Creation Visibility & Startseite Deletion
test('Campaign creation sets charLobby=true & assigns campaign; Startseite creation keeps private', () => {
  CLOUD.currentUser = 'Snikkas';
  const campCharId = 'char_in_camp';
  const privCharId = 'char_priv';

  CLOUD.registry.claims[campCharId] = 'Snikkas';
  CLOUD.registry.charCampaigns[campCharId] = 'camp_sturm';
  markCharLobbyVisible(campCharId);

  CLOUD.registry.claims[privCharId] = 'Snikkas';
  CLOUD.registry.charCampaigns[privCharId] = 'default';
  markCharPrivate(privCharId);

  CLOUD.list = [
    { id: campCharId, name: 'Kaelen', owner: 'Snikkas', campaignId: 'camp_sturm', sheetType: 'character' },
    { id: privCharId, name: 'Geheim', owner: 'Snikkas', campaignId: 'default', sheetType: 'character' }
  ];

  // Campaign character is immediately assigned AND visible in campaign AND on Startseite
  assert.equal(getCharCampaignId(campCharId), 'camp_sturm');
  assert.equal(isCharLobbyVisible(campCharId), true);
  // Private character is NOT in lobby, IS on Startseite
  assert.equal(isCharLobbyVisible(privCharId), false);
  const mine = ownCharacters().map(c => c.id);
  assert.ok(mine.includes(campCharId));
  assert.ok(mine.includes(privCharId));
});

test('Startseite renders 2-step delete button for both private and lobby characters and cleans metadata on delete', () => {
  CLOUD.currentUser = 'Snikkas';
  CLOUD.registry.users.Snikkas = { userId: 'usr_1', charOrder: ['c1', 'c2'] };
  CLOUD.registry.claims.c1 = 'Snikkas';
  CLOUD.registry.claims.c2 = 'Snikkas';
  CLOUD.registry.charCampaigns.c1 = 'camp_sturm';
  CLOUD.registry.charCampaigns.c2 = 'default';
  markCharLobbyVisible('c1');
  markCharPrivate('c2');
  CLOUD.list = [
    { id: 'c1', name: 'Ayla', owner: 'Snikkas', campaignId: 'camp_sturm', sheetType: 'character' },
    { id: 'c2', name: 'Bram', owner: 'Snikkas', campaignId: 'default', sheetType: 'character' }
  ];

  const htmlNormal = renderHomeHtml();
  assert.ok(htmlNormal.includes('data-action="home-char-del-ask" data-id="c1"'));
  assert.ok(htmlNormal.includes('data-action="home-char-del-ask" data-id="c2"'));

  // Step 2 confirmation state
  CLOUD.confirmDelCloudId = 'c2';
  const htmlConfirm = renderHomeHtml();
  assert.ok(htmlConfirm.includes('data-action="cloud-del-yes" data-id="c2"'));
  assert.ok(htmlConfirm.includes('data-action="home-char-del-cancel"'));

  // Metadata cleanup
  dropCharAccountMeta('c2');
  assert.equal(CLOUD.registry.charLobby.c2, undefined);
  assert.deepEqual(CLOUD.registry.users.Snikkas.charOrder, ['c1']);
});

// 5. End-to-end test for createNewUserCharacter (campaign vs private Startseite)
{
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  const { createNewUserCharacter } = await import('../js/cloud.js');

  storageMap.clear();
  CLOUD.currentUser = 'Snikkas';
  CLOUD.isAdmin = false;
  CLOUD.viewingRemote = false;
  CLOUD.list = [];
  CLOUD.registry = {
    claims: {},
    users: { Snikkas: { userId: 'usr_1', themePrefs: createDefaultThemePrefs() } },
    charCampaigns: {},
    charLobby: {},
    charStats: {},
    campaigns: [
      { id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false },
      { id: 'camp_sturm', name: 'Scherbensturm', allowedUsers: ['Snikkas'], gmUsers: [], archived: false }
    ]
  };

  await createNewUserCharacter({ name: 'Kampagnenheld', campaignId: 'camp_sturm', private: false });
  const campCharId = stateMod.S.charId;
  assert.equal(stateMod.S.campaignId, 'camp_sturm');
  assert.equal(getCharCampaignId(campCharId), 'camp_sturm');
  assert.equal(isCharLobbyVisible(campCharId), true, 'Campaign-created char must be immediately visible in Lobby/Campaign');
  assert.ok(ownCharacters().some(c => c.id === campCharId), 'Campaign-created char must also appear on Startseite');

  await createNewUserCharacter({ name: 'Privatheld', campaignId: 'default', private: true });
  const privCharId = stateMod.S.charId;
  assert.equal(stateMod.S.campaignId, 'default');
  assert.equal(isCharLobbyVisible(privCharId), false, 'Startseite-created char must stay private');
  assert.ok(ownCharacters().some(c => c.id === privCharId), 'Startseite-created char must appear on Startseite');

  passed++;
  console.log('✓ End-to-end createNewUserCharacter: campaign char directly assigned & visible, Startseite char private');
}

// 6. Kampagnen-Wipe-Schutz (Server + Client)
{
  const { register } = await import('node:module');
  const { pathToFileURL } = await import('node:url');
  const yjsUrl = pathToFileURL(new URL('../js/vendor/yjs.js', import.meta.url).pathname).href;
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
  register('data:text/javascript,' + encodeURIComponent(mockLoaderCode));

  const sheetsMod = await import('../netlify/functions/sheets.mjs');
  const { preserveCampaignsOnAdminWrite } = sheetsMod;

  const prevReg = {
    campaigns: [
      { id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false },
      { id: 'camp_a', name: 'Alpha', allowedUsers: ['Snikkas'], gmUsers: [], archived: false },
      { id: 'camp_b', name: 'Beta', allowedUsers: ['Snikkas'], gmUsers: [], archived: false }
    ],
    charCampaigns: { c1: 'camp_a', c2: 'camp_b' },
    enemyMeta: { e1: { campaignIds: ['camp_a'], diceVisibleByCamp: {} } },
    initiatives: { camp_a: { rev: 2, entries: [{ id: 'c1', ini: 12 }] } },
    gmUsers: ['Snikkas'],
    lobbyLogo: 'logo.png'
  };

  // 6a. Stale/empty write without allowCampaignDelete must preserve campaigns, assignments, initiatives, gmUsers & lobbyLogo
  const guardedStale = preserveCampaignsOnAdminWrite(prevReg, {
    campaigns: [{ id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false }],
    charCampaigns: { c1: 'default', c2: 'default' },
    enemyMeta: {},
    initiatives: {},
    gmUsers: [],
    lobbyLogo: ''
  }, { allowCampaignDelete: false });
  assert.deepEqual(guardedStale.campaigns.map(c => c.id).sort(), ['camp_a', 'camp_b', 'default']);
  assert.equal(guardedStale.charCampaigns.c1, 'camp_a');
  assert.equal(guardedStale.charCampaigns.c2, 'camp_b');
  assert.deepEqual(guardedStale.enemyMeta.e1.campaignIds, ['camp_a']);
  assert.ok(guardedStale.initiatives.camp_a);
  assert.deepEqual(guardedStale.gmUsers, ['Snikkas']);
  assert.equal(guardedStale.lobbyLogo, 'logo.png');

  // 6b. Explicit single delete with allowCampaignDelete=true is allowed
  const guardedSingleDel = preserveCampaignsOnAdminWrite(prevReg, {
    campaigns: [
      { id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false },
      { id: 'camp_a', name: 'Alpha', allowedUsers: ['Snikkas'], gmUsers: [], archived: false }
    ],
    charCampaigns: { c1: 'camp_a', c2: 'default' }
  }, { allowCampaignDelete: true });
  assert.deepEqual(guardedSingleDel.campaigns.map(c => c.id).sort(), ['camp_a', 'default']);

  // 6c. Suspicious mass wipe (>= 2 non-default campaigns -> 0) is blocked even if allowCampaignDelete=true
  const guardedMassWipe = preserveCampaignsOnAdminWrite(prevReg, {
    campaigns: [{ id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false }],
    charCampaigns: { c1: 'default', c2: 'default' }
  }, { allowCampaignDelete: true });
  assert.deepEqual(guardedMassWipe.campaigns.map(c => c.id).sort(), ['camp_a', 'camp_b', 'default']);
  assert.equal(guardedMassWipe.charCampaigns.c1, 'camp_a');

  // 6d. End-to-end POST to sheets handler protects stored registry & strips _allowCampaignDelete
  globalThis.__MOCK_STORES__ = new Map([['scherbensturm-chars', new Map([
    ['_lobby_meta_registry_', { charId: '_lobby_meta_registry_', registry: structuredClone(prevReg) }]
  ])]]);
  const staleRes = await sheetsMod.default(new Request('https://rollenspielassistent.de/.netlify/functions/sheets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      charId: '_lobby_meta_registry_',
      registry: {
        campaigns: [{ id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false }],
        charCampaigns: { c1: 'default', c2: 'default' }
      }
    })
  }));
  assert.equal(staleRes.status, 200);
  const storedAfterStale = globalThis.__MOCK_STORES__.get('scherbensturm-chars').get('_lobby_meta_registry_');
  assert.deepEqual(storedAfterStale.registry.campaigns.map(c => c.id).sort(), ['camp_a', 'camp_b', 'default']);
  assert.equal(storedAfterStale.registry.charCampaigns.c1, 'camp_a');
  assert.equal(storedAfterStale._allowCampaignDelete, undefined);

  // 6e. Client-side syncCloudRegistry(true) without loaded registry must not wipe server campaigns
  const postedPayloads = [];
  globalThis.fetch = async (_url, opts) => {
    if (opts?.method === 'POST') {
      postedPayloads.push(JSON.parse(opts.body));
      return { ok: true, json: async () => ({ ok: true }) };
    }
    return {
      ok: true,
      json: async () => ({
        charId: '_lobby_meta_registry_',
        registry: structuredClone(prevReg)
      })
    };
  };
  const { syncCloudRegistry } = await import('../js/cloud.js');
  CLOUD.registryLoaded = false;
  CLOUD.registry = {
    claims: {},
    users: {},
    charCampaigns: {},
    charLobby: {},
    charStats: {},
    campaigns: [{ id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false }],
    gmUsers: [],
    lobbyLogo: ''
  };
  await syncCloudRegistry(true);
  assert.equal(postedPayloads.length, 1);
  assert.deepEqual(postedPayloads[0].registry.campaigns.map(c => c.id).sort(), ['camp_a', 'camp_b', 'default']);
  assert.deepEqual(postedPayloads[0].registry.gmUsers, ['Snikkas']);
  assert.equal(postedPayloads[0].registry.lobbyLogo, 'logo.png');
  assert.equal(postedPayloads[0]._allowCampaignDelete, undefined);

  passed++;
  console.log('✓ Kampagnen-Wipe-Schutz: Server & Client schützen Kampagnen, Zuordnungen und GM-Liste vor Überschreiben');

  // 7. 1-Klick-Datenrettung für verwaiste Kampagnen, NPCs & Kampagnenkarten
  {
    const adminHash = 'hash_admin_123';
    const wipedReg = {
      adminHash,
      users: { Snikkas: { userId: 'usr_1' }, Lena: { userId: 'usr_2' } },
      claims: { hero_1: 'Lena' },
      campaigns: [
        { id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false }
      ],
      charCampaigns: { hero_1: 'default' },
      enemyMeta: {},
      gmUsers: [],
      campaignSharedNotes: { camp_lost_2: [{ id: 'n1', title: 'Sitzung 1' }] }
    };
    const charStore = new Map([
      ['_lobby_meta_registry_', { charId: '_lobby_meta_registry_', registry: structuredClone(wipedReg) }],
      ['hero_1', { charId: 'hero_1', owner: 'Lena', campaignId: 'camp_lost_1', profile: { name: 'Ayla' } }],
      ['npc_1', {
        charId: 'npc_1',
        sheetType: 'enemy',
        campaignId: 'camp_lost_1',
        profile: { name: 'Wachhauptmann' },
        enemyMeta: { isEnemy: true, campaignIds: ['camp_lost_1', 'camp_lost_2'], category: 'Wache' }
      }]
    ]);
    const mapStore = new Map([
      ['_mapidx_camp_lost_1', { rev: 3, maps: [{ id: 'm1', name: 'Hafenstadt' }, { id: 'm2', name: 'Taverne' }] }],
      ['_mapidx_camp_lost_2', { rev: 1, maps: [{ id: 'm3', name: 'Ruinen' }] }]
    ]);
    globalThis.__MOCK_STORES__ = new Map([
      ['scherbensturm-chars', charStore],
      ['scherbensturm-maps', mapStore]
    ]);

    // 7a. Non-admin scan must be rejected with 403
    const unauthRes = await sheetsMod.default(new Request('https://rollenspielassistent.de/.netlify/functions/sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'scanOrphanedCampaigns', adminHash: 'wrong' })
    }));
    assert.equal(unauthRes.status, 403);

    // 7b. Admin scan discovers both orphaned campaigns with maps, heroes & NPCs
    const scanRes = await sheetsMod.default(new Request('https://rollenspielassistent.de/.netlify/functions/sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'scanOrphanedCampaigns', adminHash, isAdmin: true, actorUser: 'Snikkas' })
    }));
    assert.equal(scanRes.status, 200);
    const scanData = await scanRes.json();
    assert.equal(scanData.ok, true);
    assert.deepEqual(scanData.orphans.map(o => o.id).sort(), ['camp_lost_1', 'camp_lost_2']);
    const o1 = scanData.orphans.find(o => o.id === 'camp_lost_1');
    const o2 = scanData.orphans.find(o => o.id === 'camp_lost_2');
    assert.equal(o1.mapCount, 2);
    assert.equal(o1.characters.length, 1);
    assert.equal(o1.enemies.length, 1);
    assert.equal(o2.mapCount, 1);
    assert.equal(o2.enemies.length, 1);
    assert.equal(o2.sharedNoteCount, 1);
    assert.equal(scanData.mismatchedCharCount, 1);
    assert.equal(scanData.mismatchedEnemyCount, 1);
    assert.equal(scanData.emptyGmUsers, true);

    // 7c. Admin 1-click recovery restores campaigns, hero & NPC links, GM user & preserves adminHash
    const recRes = await sheetsMod.default(new Request('https://rollenspielassistent.de/.netlify/functions/sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'recoverOrphanedCampaigns',
        adminHash,
        isAdmin: true,
        actorUser: 'Snikkas',
        names: { camp_lost_1: 'Hauptkampagne', camp_lost_2: 'Nebenrunde' },
        restoreGmUser: true
      })
    }));
    assert.equal(recRes.status, 200);
    const recData = await recRes.json();
    assert.equal(recData.ok, true);
    assert.equal(recData.restoredCampaigns.length, 2);
    assert.equal(recData.restoredCharLinks, 1);
    assert.equal(recData.restoredEnemyLinks, 1);
    assert.equal(recData.restoredGmUser, true);

    const savedReg = charStore.get('_lobby_meta_registry_').registry;
    assert.equal(savedReg.adminHash, adminHash);
    assert.deepEqual(savedReg.campaigns.map(c => c.id).sort(), ['camp_lost_1', 'camp_lost_2', 'default']);
    assert.equal(savedReg.campaigns.find(c => c.id === 'camp_lost_1').name, 'Hauptkampagne');
    assert.equal(savedReg.campaigns.find(c => c.id === 'camp_lost_2').name, 'Nebenrunde');
    assert.equal(savedReg.charCampaigns.hero_1, 'camp_lost_1');
    assert.deepEqual(savedReg.enemyMeta.npc_1.campaignIds.sort(), ['camp_lost_1', 'camp_lost_2']);
    assert.equal(savedReg.enemyMeta.npc_1.isEnemy, true);
    assert.deepEqual(savedReg.gmUsers, ['Snikkas']);

    // 7d. Follow-up scan reports 0 orphans and 0 mismatches
    const scanAfter = await (await sheetsMod.default(new Request('https://rollenspielassistent.de/.netlify/functions/sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'scanOrphanedCampaigns', adminHash, isAdmin: true, actorUser: 'Snikkas' })
    }))).json();
    assert.equal(scanAfter.orphans.length, 0);
    assert.equal(scanAfter.mismatchedCharCount, 0);
    assert.equal(scanAfter.mismatchedEnemyCount, 0);

    // 7e. Admin-Panel UI renders recovery section cleanly with old-design markup
    const { renderAdminPanelModalHtml } = await import('../js/modals.js');
    CLOUD.isAdmin = true;
    UI.adminRecoveryOrphans = scanData.orphans;
    UI.adminRecoveryScanned = true;
    const modalHtml = renderAdminPanelModalHtml();
    assert.ok(modalHtml.includes('data-action="admin-recover-orphans"'));
    assert.ok(modalHtml.includes('data-recovery-camp-name="camp_lost_1"'));
    assert.ok(modalHtml.includes('Hafenstadt'));

    passed++;
    console.log('✓ 1-Klick-Datenrettung: Scan & Wiederherstellung von Kampagnen, Charakteren, NPCs & Kampagnenkarten inkl. Admin-Panel');
  }
  // 8. Kräfte-Tab (Tab 3) rendert ohne TDZ-Fehler (leer, bestückt, Ansicht/Bearbeiten & Formen)
  {
    const { tplPowers } = await import('../js/tabs/powers.js');
    const { getTabLayout } = await import('../js/widgets.js');
    const { makePower, makeAugment, makeSection } = stateMod;
    globalThis.window.innerWidth = 1280;
    CLOUD.viewingRemote = false;
    UI.pwShowAllForms = false;
    UI.pwFilterTypes = [];
    UI.pwFilterArts = [];
    UI.pwFilterActionSubs = [];
    UI.pwFilterTiers = [];
    UI.pwFilterTags = [];

    // Fall A: Leerer Bogen
    setS(defaultState());
    UI.pwMode = 'view';
    const emptyHtml = tplPowers();
    assert.ok(emptyHtml.includes('Noch keine Sektionen, Kräfte oder Augmente vorhanden.'));

    // Fall B: Bestückter Bogen (Ansicht & Bearbeiten)
    const sheet = defaultState();
    const sec = makeSection('');
    sec.name = 'Kampf';
    sheet.powerSections.push(sec);
    const pwUnsec = makePower('');
    pwUnsec.name = 'Feuerball';
    const pwSec = makePower(sec.id);
    pwSec.name = 'Schutzschild';
    sheet.powers.push(pwUnsec, pwSec);
    const augLinked = makeAugment(pwSec.id, '');
    augLinked.name = 'Dauer+';
    const augFree = makeAugment('', '');
    augFree.name = 'Fokus';
    sheet.augments.push(augLinked, augFree);
    setS(sheet);

    UI.pwMode = 'view';
    getTabLayout('powers', sheet).items.forEach(it => { it.mode = 'view'; });
    const viewHtml = tplPowers();
    assert.ok(viewHtml.includes('Feuerball'));
    assert.ok(viewHtml.includes('Schutzschild'));
    assert.ok(viewHtml.includes('Kampf'));
    assert.ok(viewHtml.includes('Dauer+'));
    assert.ok(viewHtml.includes('Fokus'));

    UI.pwMode = 'edit';
    getTabLayout('powers', sheet).items.forEach(it => { it.mode = 'edit'; });
    const editHtml = tplPowers();
    assert.ok(editHtml.includes('data-pwf='));
    assert.ok(editHtml.includes('Feuerball'));
    assert.ok(editHtml.includes('Schutzschild'));

    // Fall C: Formen-Filterung (allHiddenByForm === true)
    toggleFormsEnabled(true);
    const wolf = createCharacterForm({ name: 'Wolf', switchNow: true });
    assert.ok(wolf && wolf.id);
    stateMod.S.powers.forEach(p => { p.formIds = ['base']; });
    stateMod.S.augments.forEach(a => { if (!a.parentPowerId) a.formIds = ['base']; });
    UI.pwMode = 'view';
    getTabLayout('powers', stateMod.S).items.forEach(it => { it.mode = 'view'; });
    const formHiddenHtml = tplPowers();
    assert.ok(formHiddenHtml.includes('Keine Kräfte für Form'));
    assert.ok(!formHiddenHtml.includes('Feuerball'));

    passed++;
    console.log('✓ Kräfte-Tab (Tab 3): Rendert ohne TDZ-Fehler (leer, Ansicht/Bearbeiten & Formen-Filterung)');
  }
}

console.log(`\nAlle ${passed} Tests erfolgreich bestanden!`);

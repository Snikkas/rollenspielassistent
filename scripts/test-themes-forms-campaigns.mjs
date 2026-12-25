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
  addEventListener: () => {}
};

const { DEFAULT_PALETTE_ID, PALETTES, LEGACY_PALETTES, TABS, DOCK_TOOLS, STUDIO_DOCK_DEFAULT_W, STUDIO_DOCK_MIN_W, STUDIO_DOCK_MAX_W, PW_TIER_BADGE_CLS } = await import('../js/constants.js');
const { ICONS, icon } = await import('../js/icons.js');
const {
  MAP_PALETTE_GRID,
  MAP_STROKE_WIDTHS,
  strokeWidthPreset,
  MAP_TEXT_FONTS,
  resolveTextFontStack,
  MAP_MEASURE_SHAPES,
  MAP_MEASURE_SNAPS,
  snapMeasurePoint,
  railMenuMarkup,
  drawFlyoutMarkup,
  optMarkup
} = await import('../js/map-face.js');
const stateMod = await import('../js/state.js');
const {
  UI, CLOUD, defaultState, setS, mergeLoaded, normalizeForeignSheet,
  normalizeThemePrefs, createDefaultThemePrefs, mergeThemePrefs,
  applySessionTheme, persistCurrentThemeChange, resolvePaletteColors, applyTheme,
  getBaseForm, getActiveForm, makeLegacyCustomPaletteEntry, getCharCampaignId,
  normalizeEnemyMeta, getNpcStanceMeta, clampDockWidth, normalizeDockPrefs,
  stepInvQtyValue, filterInventoryItems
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

// 6. NSC stance backwards compatibility
test('NSC stance normalization: legacy meta defaults to neutral standard, valid stances preserved, invalid cleared', () => {
  const legacy = normalizeEnemyMeta({ isEnemy: true, campaignIds: ['camp_sturm'], category: 'Wache' });
  assert.equal(legacy.stance, '');
  assert.equal(getNpcStanceMeta(legacy).cls, 'st-npc-default');
  assert.equal(getNpcStanceMeta(legacy).dotVar, 'var(--st-npc)');

  for (const [st, cls, dotVar] of [
    ['ally', 'st-npc-ally', 'var(--st-ok)'],
    ['neutral', 'st-npc-neutral', 'var(--st-warn)'],
    ['hostile', 'st-npc-hostile', 'var(--st-danger)']
  ]) {
    const m = normalizeEnemyMeta({ isEnemy: true, stance: st.toUpperCase() });
    assert.equal(m.stance, st);
    assert.equal(getNpcStanceMeta(m).cls, cls);
    assert.equal(getNpcStanceMeta(m).dotVar, dotVar);
  }

  const invalid = normalizeEnemyMeta({ isEnemy: true, stance: 'unknown_value' });
  assert.equal(invalid.stance, '');
  assert.equal(getNpcStanceMeta(invalid).cls, 'st-npc-default');
});

// 7. Studio Dock prefs & width clamping (Etappe 3)
test('Studio Dock: DOCK_TOOLS order, width clamping and tab fallback', () => {
  assert.deepEqual(DOCK_TOOLS, ['dice', 'livedice', 'ini', 'cnotes']);
  assert.equal(clampDockWidth(0), STUDIO_DOCK_DEFAULT_W);
  assert.equal(clampDockWidth(-50), STUDIO_DOCK_DEFAULT_W);
  assert.equal(clampDockWidth(100), STUDIO_DOCK_MIN_W);
  assert.equal(clampDockWidth(9999), STUDIO_DOCK_MAX_W);
  assert.equal(clampDockWidth(520, 480), 480);
  assert.equal(clampDockWidth(460), 460);

  assert.deepEqual(normalizeDockPrefs(null), { activeTab: 'dice', width: STUDIO_DOCK_DEFAULT_W });
  assert.deepEqual(normalizeDockPrefs({ activeTab: 'unknown', width: 200 }), { activeTab: 'dice', width: STUDIO_DOCK_MIN_W });
  for (const t of DOCK_TOOLS) {
    assert.deepEqual(normalizeDockPrefs({ activeTab: t, width: 500 }), { activeTab: t, width: 500 });
  }
});

// 8. Inventory quantity stepper (Etappe 4)
test('Inventar-Mengenstepper: Ganzzahlen, Untergrenze 0, Leerstring, Suffix-Erhalt und Freitext', () => {
  assert.equal(stepInvQtyValue('5', 1), '6');
  assert.equal(stepInvQtyValue('5', -1), '4');
  assert.equal(stepInvQtyValue('0', -1), '0');
  assert.equal(stepInvQtyValue('', 1), '2');
  assert.equal(stepInvQtyValue('', -1), '0');
  assert.equal(stepInvQtyValue('3x', 1), '4x');
  assert.equal(stepInvQtyValue('2 Pakete', -1), '1 Pakete');
  assert.equal(stepInvQtyValue('0 Stk', -1), '0 Stk');
  assert.equal(stepInvQtyValue('viel', 1), '2');
  assert.equal(stepInvQtyValue('viel', -1), '0');
});

// 9. Inventory explorer filtering (Etappe 4)
test('Inventar-Explorer-Filter: Beutel-Hierarchie, Ohne Beutel, Typ-Chips und Live-Suche', () => {
  const secs = [
    { id: 'bag_root', name: 'Rucksack', parentSectionId: '' },
    { id: 'bag_sub', name: 'Seitenfach', parentSectionId: 'bag_root' },
    { id: 'bag_deep', name: 'Phiole-Etui', parentSectionId: 'bag_sub' },
    { id: 'bag_belt', name: 'Gürtel', parentSectionId: '' }
  ];
  const items = [
    { id: 'i_rope', name: 'Hanfseil', category: 'Werkzeug', notes: '15 Meter', sectionId: 'bag_root', equipped: false },
    { id: 'i_salve', name: 'Heilsalbe', category: 'Trank', notes: 'stellt LP her', sectionId: 'bag_sub', consumable: true, equipped: false },
    { id: 'i_vial', name: 'Manaphiole', category: 'Alchemie', notes: 'kühl lagern', sectionId: 'bag_deep', consumable: true, eqMods: [{ id: 'm1', kind: 'stat', target: 'apMax', val: '2' }] },
    { id: 'i_ring', name: 'Schutzring', category: 'Schmuck', notes: 'leuchtet blau', sectionId: 'bag_belt', equipped: true, eqMods: [{ id: 'm2', kind: 'adv', target: 'will', val: '1' }] },
    { id: 'i_sword', name: 'Eisenschwert', category: 'Waffe', notes: 'scharf', sectionId: 'bag_belt', linkedEq: { kind: 'weapon', id: 'w1' } },
    { id: 'i_ammo', name: 'Pfeile', category: 'Munition', notes: 'Esche', sectionId: 'bag_belt', linkedEq: { kind: 'ammo', id: 'a1' } },
    { id: 'i_loose', name: 'Proviant', category: 'Nahrung', notes: 'Trockenfleisch', sectionId: '' },
    { id: 'i_orphan', name: 'Münzbeutel', category: 'Wert', notes: '42 Kupfer', sectionId: 'deleted_bag' }
  ];
  const isLinkedEquippedFn = (it) => it?.linkedEq?.id === 'w1';
  const ids = (opts) => filterInventoryItems(items, secs, { ...opts, isLinkedEquippedFn }).map((x) => x.id);

  assert.deepEqual(ids({ bagFilter: 'all' }), items.map((x) => x.id));
  assert.deepEqual(ids({ bagFilter: '__none__' }), ['i_loose', 'i_orphan']);
  assert.deepEqual(ids({ bagFilter: 'bag_root' }), ['i_rope', 'i_salve', 'i_vial']);
  assert.deepEqual(ids({ bagFilter: 'bag_sub' }), ['i_salve', 'i_vial']);
  assert.deepEqual(ids({ bagFilter: 'bag_belt' }), ['i_ring', 'i_sword', 'i_ammo']);

  assert.deepEqual(ids({ typeFilter: 'consumable' }), ['i_salve', 'i_vial']);
  assert.deepEqual(ids({ typeFilter: 'equipped' }), ['i_ring', 'i_sword']);
  assert.deepEqual(ids({ typeFilter: 'linked' }), ['i_sword', 'i_ammo']);
  assert.deepEqual(ids({ typeFilter: 'mods' }), ['i_vial', 'i_ring']);

  assert.deepEqual(ids({ query: 'HANF' }), ['i_rope']);
  assert.deepEqual(ids({ query: 'alchemie' }), ['i_vial']);
  assert.deepEqual(ids({ query: 'kupfer' }), ['i_orphan']);
  assert.deepEqual(ids({ query: 'phiole-etui' }), ['i_vial']);
  assert.deepEqual(ids({ bagFilter: 'bag_root', typeFilter: 'consumable', query: 'LP' }), ['i_salve']);
});

// 10. Etappe 5: semantic power tier classes & SVG icon inventory
test('Etappe 5: Semantische PW_TIER_BADGE_CLS und 14 neue Line-SVG-Icons vorhanden', () => {
  const expectedTiers = [
    ['basisaktion', 'st-tier-basis'],
    ['marginal', 'st-tier-marginal'],
    ['fundamental', 'st-tier-fundamental'],
    ['exzeptionell', 'st-tier-exzeptionell'],
    ['grandios', 'st-tier-grandios']
  ];
  for (const [k, cls] of expectedTiers) {
    assert.ok(Object.hasOwn(PW_TIER_BADGE_CLS, k), `Stufe fehlt: ${k}`);
    const val = PW_TIER_BADGE_CLS[k];
    assert.ok(val.includes(cls), `${k} sollte ${cls} enthalten, bekam: ${val}`);
    assert.ok(!/bg-black|border-white|text-[a-z]+-(100|200|300)\b/.test(val), `${k} enthält Dark-only-Klasse: ${val}`);
  }
  const expectedIcons = [
    'gift', 'puzzle', 'tent', 'pin', 'upload', 'fileText', 'globe',
    'heartPulse', 'footprints', 'crown', 'star', 'arrowUpDown', 'undo', 'eraser'
  ];
  for (const name of expectedIcons) {
    assert.ok(Object.hasOwn(ICONS, name), `Icon fehlt in ICONS: ${name}`);
    const svg = icon(name, 'w-4 h-4');
    assert.ok(svg.includes('<svg') && svg.includes('w-4 h-4'), `icon('${name}') liefert kein gültiges SVG`);
  }
});

// 11. Etappe 6: Kampagnenkarte & Roll20-Werkzeugleiste
test('Etappe 6: 20 Karten-Icons, Paletten/Strich/Schrift/Mess-Helfer und Roll20-Popovers ohne Emojis', () => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const mapIcons = [
    'freehand', 'polyline', 'rect', 'ellipse', 'measureLine', 'measureCone', 'measureBeam',
    'snapCenter', 'snapCorner', 'snapNone', 'fowMask', 'walls', 'bold', 'italic', 'underline',
    'volumeOn', 'volumeLow', 'volumeMute', 'tv', 'headphones'
  ];
  for (const name of mapIcons) {
    assert.ok(Object.hasOwn(ICONS, name), `Etappe-6-Icon fehlt in ICONS: ${name}`);
    const svg = icon(name, 'w-4 h-4');
    assert.ok(svg.includes('<svg') && svg.includes('w-4 h-4'), `icon('${name}') liefert kein gültiges SVG`);
  }

  assert.equal(MAP_PALETTE_GRID.length, 64);
  assert.equal(MAP_STROKE_WIDTHS.length, 5);
  assert.equal(strokeWidthPreset(2).id, 'thin');
  assert.equal(strokeWidthPreset(3).id, 'small');
  assert.equal(strokeWidthPreset(4).id, 'regular');
  assert.equal(strokeWidthPreset(8).id, 'large');
  assert.equal(strokeWidthPreset(14).id, 'xlarge');

  assert.ok(MAP_TEXT_FONTS.length >= 5);
  assert.ok(resolveTextFontStack('serif').includes('Georgia'));
  assert.ok(resolveTextFontStack('unknown').includes('Inter'));

  assert.deepEqual(MAP_MEASURE_SHAPES.map((s) => s.id), ['line', 'square', 'radius', 'angle', 'beam']);
  assert.deepEqual(MAP_MEASURE_SNAPS.map((s) => s.id), ['center', 'corner', 'none']);
  assert.deepEqual(snapMeasurePoint({ x: 70, y: 120 }, 'center', 64, true), { x: 96, y: 96 });
  assert.deepEqual(snapMeasurePoint({ x: 70, y: 120 }, 'corner', 64, true), { x: 64, y: 128 });
  assert.deepEqual(snapMeasurePoint({ x: 70, y: 120 }, 'none', 64, true), { x: 70, y: 120 });
  assert.deepEqual(snapMeasurePoint({ x: 70, y: 120 }, 'center', 64, false), { x: 70, y: 120 });

  const baseCtx = {
    esc,
    canControl: true,
    colors: ['#000000', '#ffffff'],
    custom: [],
    color: '#f43f5e',
    widths: [2, 4, 8, 14],
    width: 4,
    opacity: 0.85,
    shapeKind: 'rect',
    fill: '#38bdf8',
    strokeClear: false,
    textBg: '#ffffff',
    fontFamily: 'serif',
    measureMode: 'square',
    measureSnap: 'center',
    measureFade: 'linger',
    measureTokenMove: true,
    measureBroadcast: true,
    measureAngle: 45,
    measureWidth: 4,
    measureTransparency: 45,
    metersPerCell: 1.5,
    font: 22,
    bold: true,
    italic: false,
    underline: true,
    fowAction: 'reveal',
    fowShape: 'rect',
    fowGmAlpha: 0.55,
    fowDimOpacity: 0.62,
    wallCount: 2,
    wallClearArm: false
  };

  const outputs = [
    railMenuMarkup({ esc, gm: true, offline: false, deckOpen: false, gridOn: true }),
    drawFlyoutMarkup({ esc, tool: 'paint', shapeKind: 'rect', clearDrawArm: false }),
    optMarkup({ ...baseCtx, tool: 'paint', pillPop: 'stroke-color' }),
    optMarkup({ ...baseCtx, tool: 'shape', pillPop: 'stroke-width' }),
    optMarkup({ ...baseCtx, tool: 'text', pillPop: 'text-bg' }),
    optMarkup({ ...baseCtx, tool: 'measure', pillPop: 'measure-shape' }),
    optMarkup({ ...baseCtx, tool: 'fow', fowMode: 'static' }),
    optMarkup({ ...baseCtx, tool: 'fow', fowMode: 'dynamic', fowShape: 'wall' })
  ];

  assert.ok(outputs[1].includes('Freihand') && outputs[1].includes('Linie / Polygon') && outputs[1].includes('Radieren') && outputs[1].includes('Alle löschen'));
  assert.ok(outputs[2].includes('map-color-grid') && outputs[2].includes('map-ctx-pill'));
  assert.ok(outputs[3].includes('Dünn') && outputs[3].includes('Sehr groß') && outputs[3].includes('data-pop="fill-color"'));
  assert.ok(outputs[4].includes('data-map="text-font"') && outputs[4].includes('data-map="font-flag-btn"') && outputs[4].includes('data-map="text-bg-transp-btn"'));
  assert.ok(outputs[5].includes('Quadrat') && outputs[5].includes('Strahl') && outputs[5].includes('data-map="measure-token-move"') && outputs[5].includes('1 Feld = 1,5 m'));
  assert.ok(outputs[6].includes('Ganze Karte verdecken') && outputs[6].includes('Ganze Karte aufdecken') && outputs[6].includes('data-map="fow-gm-alpha-num"'));
  assert.ok(outputs[7].includes('Ausgrauen (erkundet)') && outputs[7].includes('data-map="fow-dim-num"') && outputs[7].includes('Alle Wände löschen (2)'));

  const forbiddenEmojiRe = /[👑🎨✏️📐🗺️📁🏠🔒⚠️⬛☀️🧱📺🎧🔇🔉🔊]/u;
  const forbiddenRoll20Re = /\b(?:Place Pin|Roll-100|GM-Roll|Fate-Check|FORE|LIGHT)\b/;
  for (const html of outputs) {
    assert.ok(!forbiddenEmojiRe.test(html), `Verbotenes Emoji im Markup gefunden: ${html.slice(0, 120)}`);
    assert.ok(!forbiddenRoll20Re.test(html), `Ausgeschlossenes Roll20-Feature im Markup gefunden: ${html.slice(0, 120)}`);
  }
});

console.log(`\nAlle ${passed} Tests erfolgreich bestanden!`);

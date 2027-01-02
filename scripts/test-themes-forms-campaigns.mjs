import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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

// Test #18: Roll20 Standardfarbe-Picker (HSV roundtrip + Markup + 0 Emojis)
await (async () => {
  const { hexToHsv, hsvToHex, stdColorPickerMarkup } = await import('../js/map-face.js');
  const samples = ['#f43f5e', '#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#ffffff', '#000000', '#808080'];
  for (const hex of samples) {
    const hsv = hexToHsv(hex);
    assert.ok(hsv.h >= 0 && hsv.h < 360, `Hue out of range for ${hex}`);
    assert.ok(hsv.s >= 0 && hsv.s <= 1 && hsv.v >= 0 && hsv.v <= 1, `SV out of range for ${hex}`);
    const back = hsvToHex(hsv.h, hsv.s, hsv.v);
    assert.equal(back, hex, `HSV roundtrip mismatch for ${hex}: got ${back}`);
  }
  const html = stdColorPickerMarkup({ esc: (v) => String(v ?? ''), hex: '#38bdf8', hsv: hexToHsv('#38bdf8') });
  assert.ok(html.includes('id="mapStdColorPop"'));
  assert.ok(html.includes('data-cp-sv="1"'));
  assert.ok(html.includes('data-cp-hue="1"'));
  assert.ok(html.includes('id="mapStdColorHex"'));
  assert.ok(html.includes('data-map="std-color-clear"') && html.includes('Zurücksetzen'));
  assert.ok(html.includes('data-map="std-color-ok"') && html.includes('>OK<'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'Keine Emojis im Standardfarbe-Picker');
  passed++;
  console.log('✓ Test #18: Standardfarbe-Picker HSV-Roundtrip, Markup und Emoji-Freiheit');
})();

// Node 22 ESM mock hook for @netlify/blobs & yjs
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
          globalThis.__MOCK_ETAG_SEQ__ = globalThis.__MOCK_ETAG_SEQ__ || 0;
          if (!globalThis.__MOCK_STORES__.has(storeKey)) globalThis.__MOCK_STORES__.set(storeKey, new Map());
          const map = globalThis.__MOCK_STORES__.get(storeKey);
          return {
            async get(k, opts) {
              if (Array.isArray(globalThis.__MOCK_STORE_GET_LOG__)) globalThis.__MOCK_STORE_GET_LOG__.push({ store: storeKey, key: k });
              const v = map.get(k);
              if (v === undefined) return null;
              return opts?.type === 'json' ? JSON.parse(JSON.stringify(v)) : v;
            },
            async setJSON(k, v) {
              map.set(k, JSON.parse(JSON.stringify(v)));
              const em = globalThis.__MOCK_STORE_ETAGS__?.get(storeKey);
              if (em) em.set(k, 'e_' + Date.now() + '_' + (++globalThis.__MOCK_ETAG_SEQ__));
            },
            async set(k, v) {
              map.set(k, v);
              const em = globalThis.__MOCK_STORE_ETAGS__?.get(storeKey);
              if (em) em.set(k, 'e_' + Date.now() + '_' + (++globalThis.__MOCK_ETAG_SEQ__));
            },
            async delete(k) {
              map.delete(k);
              const em = globalThis.__MOCK_STORE_ETAGS__?.get(storeKey);
              if (em) em.delete(k);
            },
            async list(opts) {
              const p = opts?.prefix || '';
              const em = globalThis.__MOCK_STORE_ETAGS__?.get(storeKey);
              return { blobs: [...map.keys()].filter(k => k.startsWith(p)).map(key => { const et = em?.get(key); return et ? { key, etag: et } : { key }; }) };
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

const makeReq = (method, url, body = null, headers = {}) => new Request(url, {
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  ...(body !== null ? { body: JSON.stringify(body) } : {})
});

process.env.AUTH_SECRET = process.env.AUTH_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const { signSessionToken } = await import('../netlify/lib/auth-crypto.mjs');
function seedAuthAndCookies(usernames, coAdmins = []) {
  globalThis.__MOCK_STORES__ = globalThis.__MOCK_STORES__ || new Map();
  const authMap = new Map();
  authMap.set('_config_', { coAdmins: coAdmins.map((u) => String(u).toLowerCase()) });
  for (const name of usernames) {
    authMap.set(`user:${String(name).toLowerCase()}`, {
      username: String(name),
      sessionVersion: 1,
      mustChangePassword: false
    });
  }
  globalThis.__MOCK_STORES__.set('scherbensturm-auth', authMap);
  return (name) => {
    const tok = signSessionToken({ user: String(name), userKey: String(name).toLowerCase(), sv: 1, mfaPassed: true });
    return `__Host-st_session=${encodeURIComponent(tok)}`;
  };
}

// Test #19: Roll20-Journal, Handouts & STRIKTE Ordner-Sichtbarkeit (Server + Client)
await (async () => {
  const mapsMod = await import('../netlify/functions/maps.mjs');
  const { buildJournalTree, charListMarkup, handoutModalMarkup } = await import('../js/map-face.js');

  globalThis.__MOCK_STORES__ = new Map();
  const cookieFor = seedAuthAndCookies(['Mona', 'Aileen', 'Gast', 'sl_user', 'Snikkas']);
  const chars = new Map();
  const mapsStore = new Map();
  globalThis.__MOCK_STORES__.set('scherbensturm-chars', chars);
  globalThis.__MOCK_STORES__.set('scherbensturm-maps', mapsStore);

  const reg = {
    adminHash: 'adm_hash_123',
    gmUsers: ['sl_user'],
    campaigns: [{ id: 'camp1', name: 'Nordland', gmUsers: ['sl_user'], allowedUsers: ['Mona', 'Aileen', 'Gast'] }],
    charCampaigns: { char_mona: 'camp1', char_aileen: 'camp1', char_hidden_hero: 'camp1' },
    claims: { char_mona: 'Mona', char_aileen: 'Aileen', char_hidden_hero: 'Aileen' },
    enemyMeta: { npc_secret: { campaignIds: ['camp1'], isEnemy: true } }
  };
  chars.set('_lobby_meta_registry_', { charId: '_lobby_meta_registry_', profile: { name: '__REGISTRY__' }, registry: reg });
  mapsStore.set('_mapidx_camp1', {
    rev: 1,
    activeMapId: 'map_1',
    maps: [{ id: 'map_1', name: 'Hafen', updatedAtMs: 1 }],
    charAccess: {
      char_mona: { visMode: 'users', visUsers: ['mona'], show: true, link: true },
      char_aileen: { visMode: 'users', visUsers: ['aileen'], show: true, link: true },
      char_hidden_hero: { visMode: 'none', show: false, link: false },
      npc_secret: { visMode: 'none', show: false, link: false }
    },
    actors: [
      { id: 'act_mona', name: 'Mona Begleiter', bio: 'Öffentliche Info', gmNotes: 'GEHEIM_ACTOR', visMode: 'users', visUsers: ['mona'], show: true },
      { id: 'act_secret', name: 'Geheimer Boss', bio: 'Geheim', gmNotes: 'NUR_SL', visMode: 'none', show: false }
    ],
    handouts: [
      { id: 'ho_mona', title: 'Brief an Mona', bio: 'Geheimtext für Mona', gmNotes: 'GEHEIM_HO', visMode: 'users', visUsers: ['mona'], show: true },
      { id: 'ho_secret', title: 'SL Plot', bio: 'Nur SL', gmNotes: 'TOP_SECRET', visMode: 'none', show: false }
    ],
    sections: [
      { id: 'sec_camp', name: 'Kampagne', parentId: '', open: true, members: [] },
      { id: 'sec_mona', name: 'Mona', parentId: 'sec_camp', open: true, members: ['char:char_mona', 'actor:act_mona', 'handout:ho_mona'] },
      { id: 'sec_aileen', name: 'Aileen', parentId: 'sec_camp', open: true, members: ['char:char_aileen', 'char:char_hidden_hero'] },
      { id: 'sec_gm', name: 'Geheime NSCs', parentId: 'sec_camp', open: true, members: ['char:npc_secret', 'actor:act_secret', 'handout:ho_secret'] }
    ],
    resColors: {},
    charImages: { npc_secret: 'im_secret', char_mona: 'im_mona' },
    gallery: [],
    playerMaps: {}
  });
  mapsStore.set('_mapscene_camp1_map_1', { rev: 1, settings: { gridOn: true, cols: 20, rows: 15 }, fow: { baseCovered: true, resetSeq: 0, ops: [], walls: [] }, play: { tokens: [], strokes: [], images: [], shapes: [], texts: [] }, map: { tokens: [], strokes: [], images: [], shapes: [], texts: [] } });

  // Direkte Unit-Checks der exportierten Server-Helfer
  assert.equal(mapsMod.isCharVisibleForPlayer('npc_secret', 'camp1', { npc_secret: { visMode: 'none', show: false } }, reg, 'mona'), false);
  assert.equal(mapsMod.isCharVisibleForPlayer('char_mona', 'camp1', { char_mona: { visMode: 'users', visUsers: ['mona'], show: true } }, reg, 'mona'), true);
  assert.equal(mapsMod.isCharVisibleForPlayer('char_mona', 'camp1', { char_mona: { visMode: 'users', visUsers: ['mona'], show: true } }, reg, 'aileen'), false);
  const pruned = mapsMod.filterSectionsForPlayer(mapsStore.get('_mapidx_camp1').sections, new Set(['char:char_mona']), false);
  assert.deepEqual(pruned.map((s) => s.id).sort(), ['sec_camp', 'sec_mona']);

  // Unauthentifizierter Karten-Load wird blockiert (401)
  const unauthMap = await mapsMod.default(makeReq('POST', 'https://test.local/.netlify/functions/maps', { action: 'load', campId: 'camp1', actorUser: 'Mona' }));
  assert.equal(unauthMap.status, 401);

  // End-to-End Server-Load pro Spieler
  const loadAs = async (actorUser) => {
    const res = await mapsMod.default(makeReq('POST', 'https://test.local/.netlify/functions/maps', { action: 'load', campId: 'camp1' }, { Cookie: cookieFor(actorUser) }));
    assert.equal(res.status, 200);
    return res.json();
  };
  const monaData = await loadAs('Mona');
  assert.deepEqual(monaData.index.sections.map((s) => s.id).sort(), ['sec_camp', 'sec_mona']);
  assert.equal(monaData.index.handouts.length, 1);
  assert.equal(monaData.index.handouts[0].gmNotes, undefined, 'gmNotes darf nicht an Spieler gehen');
  assert.equal(monaData.index.handouts[0].visUsers, undefined, 'visUsers darf nicht an Spieler gehen');
  assert.equal(monaData.index.actors.length, 1);
  assert.equal(monaData.index.actors[0].gmNotes, undefined, 'Actor-gmNotes darf nicht an Spieler gehen');
  assert.equal(monaData.index.charPerms.npc_secret, undefined, 'Versteckter NSC darf nicht in charPerms leaken');
  assert.equal(monaData.index.charImages.im_secret, undefined);
  assert.equal(monaData.index.charImages.npc_secret, undefined, 'Verstecktes NSC-Bild darf nicht leaken');

  const aileenData = await loadAs('Aileen');
  assert.deepEqual(aileenData.index.sections.map((s) => s.id).sort(), ['sec_aileen', 'sec_camp']);
  assert.equal(aileenData.index.handouts.length, 0);
  assert.equal(aileenData.index.actors.length, 0);

  const gastData = await loadAs('Gast');
  assert.deepEqual(gastData.index.sections, [], 'Spieler ohne sichtbare Einträge sieht 0 Ordner');

  // Schreibschutz auf Handouts & showHandout für Spieler
  const mutRes = await mapsMod.default(makeReq('POST', 'https://test.local/.netlify/functions/maps', { action: 'mutate', campId: 'camp1', op: { kind: 'putHandout', id: 'ho_hack', title: 'Hack' } }, { Cookie: cookieFor('Mona') }));
  assert.equal(mutRes.status, 403);
  const showRes = await mapsMod.default(makeReq('POST', 'https://test.local/.netlify/functions/maps', { action: 'ephemeral', campId: 'camp1', mapId: 'map_1', op: 'showHandout', kind: 'handout', targetId: 'ho_secret' }, { Cookie: cookieFor('Mona') }));
  assert.equal(showRes.status, 403);

  // Client-Spiegel buildJournalTree + Suche + Handout-Modal + 0 Emojis
  const treeMona = buildJournalTree({
    gm: false,
    sections: mapsStore.get('_mapidx_camp1').sections,
    chars: [{ id: 'char_mona', name: 'Sadbh' }],
    actors: [{ id: 'act_mona', name: 'Mona Begleiter', visMode: 'users', show: true }],
    handouts: [{ id: 'ho_mona', title: 'Brief an Mona', visMode: 'users', show: true }],
    query: 'Brief'
  });
  assert.deepEqual(treeMona.flat.map((s) => s.id), ['sec_camp', 'sec_mona']);
  assert.equal(treeMona.roots[0].open, true, 'Suche klappt Elternordner automatisch auf');

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const jrnHtmlGm = charListMarkup({ gm: true, esc, sections: mapsStore.get('_mapidx_camp1').sections, chars: [{ id: 'char_mona', name: 'Sadbh' }], actors: [{ id: 'act_secret', name: 'Geheim', visMode: 'none', show: false }], handouts: [{ id: 'ho_secret', title: 'SL Plot', visMode: 'none', show: false }], own: () => false, canEditChar: () => false, getPerm: () => ({ visMode: 'none', visUsers: [], ctrlMode: 'none', ctrlUsers: [] }) });
  assert.ok(jrnHtmlGm.includes('Kampagnennotizen') && jrnHtmlGm.includes('Nur SL') && jrnHtmlGm.includes('data-map="handout-add"') && jrnHtmlGm.includes('data-map="jrn-search"'));
  const jrnHtmlPlayer = charListMarkup({ gm: false, esc, sections: mapsStore.get('_mapidx_camp1').sections, chars: [{ id: 'char_mona', name: 'Sadbh' }], actors: [], handouts: [], own: () => false, canEditChar: () => false });
  assert.ok((jrnHtmlPlayer.includes('&amp;view=1') || jrnHtmlPlayer.includes('view=1')) && jrnHtmlPlayer.includes('>Ansicht<'), 'Fremder Bogen-Link enthält view=1 für Spieler');
  const hoPlayer = handoutModalMarkup({ esc, gm: false, kind: 'handout', item: { id: 'ho_1', title: 'Notiz', bio: 'Hallo\nWelt', gmNotes: 'GEHEIM_DARF_NICHT_ERSCHEINEN' }, editMode: false, sections: [] });
  assert.ok(hoPlayer.includes('Hallo<br>Welt') && !hoPlayer.includes('GEHEIM_DARF_NICHT_ERSCHEINEN') && !hoPlayer.includes('SL-Notizen') && !hoPlayer.includes('Spielern zeigen') && !hoPlayer.includes('Bearbeiten'));
  const hoGm = handoutModalMarkup({ esc, gm: true, kind: 'handout', item: { id: 'ho_1', title: 'Notiz', bio: 'Hallo', gmNotes: 'GEHEIM_SL' }, editMode: false, sections: [] });
  assert.ok(hoGm.includes('map-gm-box') && hoGm.includes('map-gm-tag') && hoGm.includes('GEHEIM_SL') && hoGm.includes('Spielern zeigen') && hoGm.includes('Bearbeiten'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(jrnHtmlGm) && !/\p{Extended_Pictographic}/u.test(hoPlayer) && !/\p{Extended_Pictographic}/u.test(hoGm), 'Keine Emojis im Journal oder Handout-Modal');
  passed++;
  console.log('✓ Test #19: Roll20-Journal, Handouts & strikte Ordner-Sichtbarkeit (Server + Client)');
})();

// Test #20: Backend-Sicherheit sheets.mjs (Auth, Ansicht-Schutz, GM-Grenzen, Notiz-Filter)
await (async () => {
  const sheetsMod = await import('../netlify/functions/sheets.mjs');
  const cookieFor = seedAuthAndCookies(['Alice', 'Bob', 'gm_tom', 'Snikkas']);
  const chars = new Map();
  globalThis.__MOCK_STORES__.set('scherbensturm-chars', chars);

  const reg = {
    adminHash: 'real_admin_hash',
    gmUsers: ['gm_tom'],
    campaigns: [{ id: 'camp_nord', name: 'Nord', gmUsers: ['gm_tom'], allowedUsers: ['alice', 'bob'] }],
    charCampaigns: { ch_def_alice: 'default', ch_camp_alice: 'camp_nord' },
    claims: { ch_def_alice: 'Alice', ch_camp_alice: 'Alice' },
    enemyMeta: { npc_boss: { campaignIds: ['camp_nord'], isEnemy: true } }
  };
  chars.set('_lobby_meta_registry_', { charId: '_lobby_meta_registry_', profile: { name: '__REGISTRY__' }, registry: reg });
  const baseAliceDef = {
    charId: 'ch_def_alice',
    owner: 'Alice',
    campaignId: 'default',
    sheetType: 'character',
    profile: { name: 'Alice Default' },
    secondary: { lpCurrent: 10 },
    wounds: [],
    campNoteFolders: [{ id: 'f_priv', name: 'Privat', isPublic: false }, { id: 'f_pub', name: 'Öffentlich', isPublic: true }],
    campaignNotes: [{ id: 'n_priv', folderId: 'f_priv', isPublic: false, title: 'Geheim' }, { id: 'n_pub', folderId: 'f_pub', isPublic: true, title: 'Offen' }]
  };
  const baseAliceCamp = { ...baseAliceDef, charId: 'ch_camp_alice', campaignId: 'camp_nord' };
  const secretNpc = { charId: 'npc_boss', sheetType: 'enemy', profile: { name: 'Boss' }, enemyMeta: { campaignIds: ['camp_nord'], isEnemy: true } };
  chars.set('ch_def_alice', baseAliceDef);
  chars.set('ch_camp_alice', baseAliceCamp);
  chars.set('npc_boss', secretNpc);

  // resolveAuthContext (Zero-Trust: erfordert sessionVerified: true)
  assert.equal(sheetsMod.resolveAuthContext(reg, baseAliceDef, 'ch_def_alice', { actorUser: 'Bob', sessionVerified: true }).canEditSheet, false);
  assert.equal(sheetsMod.resolveAuthContext(reg, baseAliceDef, 'ch_def_alice', { actorUser: 'gm_tom', sessionVerified: true }).canEditSheet, false, 'Globaler GM darf fremden default-Bogen nicht bearbeiten');
  assert.equal(sheetsMod.resolveAuthContext(reg, baseAliceCamp, 'ch_camp_alice', { actorUser: 'gm_tom', sessionVerified: true }).canEditSheet, true, 'Zugewiesener Kampagnen-GM darf Kampagnenbogen bearbeiten');
  assert.equal(sheetsMod.resolveAuthContext(reg, baseAliceDef, 'ch_def_alice', { actorUser: 'Alice', sessionVerified: true }).canEditSheet, true);
  assert.equal(sheetsMod.resolveAuthContext(reg, baseAliceDef, 'ch_def_alice', { actorUser: 'Alice' }).canEditSheet, false, 'Unverifizierter actorUser wird abgelehnt');
  assert.equal(sheetsMod.resolveAuthContext(reg, baseAliceDef, 'ch_def_alice', { adminHash: 'real_admin_hash', isAdmin: true }).isAdmin, false, 'Unverifizierter adminHash wird abgelehnt');
  assert.equal(sheetsMod.resolveAuthContext(reg, baseAliceDef, 'ch_def_alice', { actorUser: 'Bob', isAdmin: true, adminHash: 'wrong' }).isAdmin, false, 'Spoofed isAdmin ohne verifizierte Session wird blockiert');
  assert.equal(sheetsMod.resolveAuthContext(reg, baseAliceDef, 'ch_def_alice', { actorUser: 'Snikkas', isAdmin: true, sessionVerified: true }).canEditSheet, true);

  // filterPrivateNotesForViewer
  const filtered = sheetsMod.filterPrivateNotesForViewer(baseAliceDef);
  assert.deepEqual(filtered.campaignNotes.map((n) => n.id), ['n_pub']);
  assert.deepEqual(filtered.campNoteFolders.map((f) => f.id), ['f_pub']);

  // End-to-End HTTP-Handler Checks
  const url = 'https://test.local/.netlify/functions/sheets';
  assert.equal((await sheetsMod.default(makeReq('GET', `${url}?id=ch_def_alice`, null, { 'X-Actor-User': 'Snikkas' }))).status, 401, 'Unauth GET trotz Header → 401');
  assert.equal((await sheetsMod.default(makeReq('POST', url, { ...baseAliceDef, _reqAuth: { actorUser: 'Snikkas', isAdmin: true } }))).status, 401, 'Unauth POST trotz _reqAuth → 401');
  assert.equal((await sheetsMod.default(makeReq('DELETE', `${url}?id=ch_def_alice`, null, { 'X-Actor-User': 'Snikkas' }))).status, 401, 'Unauth DELETE trotz Header → 401');

  const bobPost = await sheetsMod.default(makeReq('POST', url, { ...baseAliceDef, _reqAuth: { actorUser: 'Snikkas', isAdmin: true, adminHash: 'fake' } }, { Cookie: cookieFor('Bob') }));
  assert.equal(bobPost.status, 403, 'Fremder Spieler + gefälschtes Admin-Flag → 403');
  const bobDel = await sheetsMod.default(makeReq('DELETE', `${url}?id=ch_def_alice`, null, { Cookie: cookieFor('Bob'), 'X-Actor-User': 'Snikkas' }));
  assert.equal(bobDel.status, 403, 'Fremder Spieler darf nicht löschen');
  const gmDefPost = await sheetsMod.default(makeReq('POST', url, baseAliceDef, { Cookie: cookieFor('gm_tom') }));
  assert.equal(gmDefPost.status, 403, 'Globaler GM darf fremden default-Bogen per POST nicht speichern');
  const gmCampPost = await sheetsMod.default(makeReq('POST', url, baseAliceCamp, { Cookie: cookieFor('gm_tom') }));
  assert.equal(gmCampPost.status, 200, 'Kampagnen-GM darf Kampagnenbogen speichern');
  const bobWound = await sheetsMod.default(makeReq('POST', url, { action: 'deltaResource', charId: 'ch_def_alice', appendWounds: [{ id: 'w1', note: 'Hack' }] }, { Cookie: cookieFor('Bob') }));
  assert.equal(bobWound.status, 403, 'Fremder Spieler darf keine Wunden anhängen');
  const trashedDenied = await sheetsMod.default(makeReq('GET', `${url}?trashed=1`, null, { Cookie: cookieFor('Bob') }));
  assert.equal(trashedDenied.status, 403, 'Papierkorb nur für Admin');
  const bobGet = await sheetsMod.default(makeReq('GET', `${url}?id=ch_def_alice`, null, { Cookie: cookieFor('Bob') }));
  assert.equal(bobGet.status, 200);
  const bobGetData = await bobGet.json();
  assert.deepEqual(bobGetData.campaignNotes.map((n) => n.id), ['n_pub'], 'Private Notizen beim fremden GET herausgefiltert');
  const bobGetNpc = await sheetsMod.default(makeReq('GET', `${url}?id=npc_boss`, null, { Cookie: cookieFor('Bob') }));
  assert.equal(bobGetNpc.status, 403, 'Versteckter NSC-Bogen für Spieler gesperrt');
  passed++;
  console.log('✓ Test #20: Backend-Sicherheit sheets.mjs (Auth, Ansicht-Schutz, GM-Grenzen, Notiz-Filter)');
})();

// Test #21: Spielerfarbe pro Kampagnenkarte (Server), Lineal-Checkpoints & Objekt-Startfarbe Schwarz
await (async () => {
  const mapsMod = await import('../netlify/functions/maps.mjs');
  const { computeRulerWaypoints } = await import('../js/map-face.js');
  const cookieFor = seedAuthAndCookies(['Alice', 'Bob', 'Eve', 'gm_lukas', 'Snikkas']);
  const chars = new Map();
  const mapsStore = new Map();
  globalThis.__MOCK_STORES__.set('scherbensturm-chars', chars);
  globalThis.__MOCK_STORES__.set('scherbensturm-maps', mapsStore);

  const reg = {
    adminHash: 'adm_hash_21',
    gmUsers: ['gm_lukas'],
    campaigns: [
      { id: 'camp_a', name: 'A', gmUsers: ['gm_lukas'], allowedUsers: ['alice', 'bob'] },
      { id: 'camp_b', name: 'B', gmUsers: ['gm_lukas'], allowedUsers: ['alice'] }
    ],
    charCampaigns: {},
    claims: {},
    enemyMeta: {}
  };
  chars.set('_lobby_meta_registry_', { charId: '_lobby_meta_registry_', profile: { name: '__REGISTRY__' }, registry: reg });

  const url = 'https://test.local/.netlify/functions/maps';
  const call = (body, actor) => mapsMod.default(makeReq('POST', url, body, { Cookie: cookieFor(actor) }));

  // Alice und Bob setzen ihre eigene Spielerfarbe auf camp_a
  const rAlice = await call({ action: 'mutate', campId: 'camp_a', op: { kind: 'setPlayerColor', color: '#38BDF8', user: 'bob' } }, 'Alice');
  assert.equal(rAlice.status, 200, 'Spieler darf eigene Farbe speichern');
  const dAlice = await rAlice.json();
  assert.equal(dAlice.index.playerColors.alice, '#38bdf8');
  assert.equal(dAlice.index.playerColors.bob, undefined, 'Spoofing von op.user wird ignoriert');

  const rBob = await call({ action: 'mutate', campId: 'camp_a', baseRev: 0, op: { kind: 'setPlayerColor', color: '#22c55e' } }, 'Bob');
  assert.equal(rBob.status, 200, 'Veraltete baseRev blockiert setPlayerColor nicht');
  const dBob = await rBob.json();
  assert.deepEqual(dBob.index.playerColors, { alice: '#38bdf8', bob: '#22c55e' });

  // GM sieht alle Spielerfarben in camp_a; camp_b bleibt unabhängig leer
  const rGm = await call({ action: 'load', campId: 'camp_a' }, 'gm_lukas');
  assert.deepEqual((await rGm.json()).index.playerColors, { alice: '#38bdf8', bob: '#22c55e' });
  const rCampB = await call({ action: 'load', campId: 'camp_b' }, 'Alice');
  assert.deepEqual((await rCampB.json()).index.playerColors, {}, 'Farbe gilt pro Kampagnenkarte');

  // Sicherheit & Validierung
  const rEve = await call({ action: 'mutate', campId: 'camp_a', op: { kind: 'setPlayerColor', color: '#112233' } }, 'Eve');
  assert.equal(rEve.status, 403, 'Nicht-Mitglied darf Farbe nicht setzen');
  const rBad = await call({ action: 'mutate', campId: 'camp_a', op: { kind: 'setPlayerColor', color: 'rot' } }, 'Alice');
  assert.equal(rBad.status, 400, 'Ungültiger Farbwert wird abgelehnt');

  // Reset entfernt nur die eigene Farbe
  const rReset = await call({ action: 'mutate', campId: 'camp_a', op: { kind: 'setPlayerColor', reset: true } }, 'Alice');
  assert.equal(rReset.status, 200);
  assert.deepEqual((await rReset.json()).index.playerColors, { bob: '#22c55e' });

  // Lineal-Checkpoints (kumulative Distanzen, Deduplizierung & Formatierung)
  const wpMulti = computeRulerWaypoints([{ x: 0, y: 0 }, { x: 64, y: 0 }, { x: 64, y: 128 }, { x: 128, y: 128 }], 64, 1);
  assert.equal(wpMulti.nodes.length, 3);
  assert.deepEqual(wpMulti.nodes.map((n) => n.label), ['1', '3', '4 m']);
  assert.equal(wpMulti.nodes[2].isEnd, true);
  assert.equal(wpMulti.nodes[0].isEnd, false);

  const wpFrac = computeRulerWaypoints([{ x: 0, y: 0 }, { x: 108.8, y: 0 }], 64, 1);
  assert.equal(wpFrac.nodes[0].label, '1,7 m');

  const wpDedup = computeRulerWaypoints([{ x: 0, y: 0 }, { x: 64, y: 0 }, { x: 64.5, y: 0 }], 64, 1);
  assert.equal(wpDedup.pts.length, 2, 'Doppelter Endpunkt am Checkpoint wird eingeklappt');
  assert.deepEqual(wpDedup.nodes.map((n) => n.label), ['1 m']);

  const wpInt = computeRulerWaypoints([{ x: 0, y: 0 }, { x: 512, y: 0 }], 64, 1);
  assert.equal(wpInt.nodes[0].label, '8 m');

  // Statische Prüfung auf Trennung in js/map.js
  const mapSrc = readFileSync(new URL('../js/map.js', import.meta.url), 'utf8');
  assert.ok(mapSrc.includes("color: '#000000'") && mapSrc.includes("lastObjColor: '#000000'") && mapSrc.includes("playerColor: '#f43f5e'"), 'Objekt-Startfarbe Schwarz und Trennung von playerColor vorhanden');
  assert.ok(!mapSrc.includes("writeMapUi('accent'"), 'Objektfarben überschreiben nicht mehr mapUi.accent');

  passed++;
  console.log('✓ Test #21: Spielerfarbe pro Kampagnenkarte, Lineal-Checkpoints & Startfarbe Schwarz');
})();

// Test #22: Performance-, CORS-, Cache-, Bild-Batch- & Stale-Load-Abbruchtests
await (async () => {
  const sheetsMod = await import('../netlify/functions/sheets.mjs');
  const mapsMod = await import('../netlify/functions/maps.mjs');
  const cloudMod = await import('../js/cloud.js');
  const cookieFor = seedAuthAndCookies(['Alice', 'Bob', 'Jörg', 'gm_perf', 'Snikkas']);

  const sheetsUrl = 'https://test.local/.netlify/functions/sheets';
  const mapsUrl = 'https://test.local/.netlify/functions/maps';

  // 1. CORS-Origin-Whitelist (OPTIONS + reguläre Requests + Negativtests) ohne veraltete Auth-Header
  const allowedOrigins = [
    'https://rollenspielassistent.de',
    'https://www.rollenspielassistent.de',
    'https://beta.rollenspielassistent.de',
    'https://rollenspielassistent.netlify.app',
    'https://rollenspielassistent-beta.netlify.app',
    'https://deploy-preview-75--rollenspielassistent.netlify.app',
    'https://deploy-preview-99--rollenspielassistent-beta.netlify.app',
    'https://security-etappe-1-headers-cors-dsgvo--rollenspielassistent.netlify.app',
    'https://feature-x--rollenspielassistent-beta.netlify.app',
    'http://localhost:8888',
    'http://127.0.0.1:4173'
  ];
  const deniedOrigins = [
    'https://evil.example',
    'https://evil.rollenspielassistent.de',
    'https://evil.com--rollenspielassistent.netlify.app',
    'https://rollenspielassistent.de.evil.example',
    'https://beta.rollenspielassistent.de.evil.example',
    'http://rollenspielassistent.de',
    'http://beta.rollenspielassistent.de'
  ];

  for (const [label, fn, url] of [
    ['sheets', sheetsMod.default, sheetsUrl],
    ['maps', mapsMod.default, mapsUrl]
  ]) {
    // Ohne Origin-Header (Same-Origin/Server): 204, kein Wildcard '*'
    const noOriginRes = await fn(makeReq('OPTIONS', url));
    assert.equal(noOriginRes.status, 204, `${label} OPTIONS ohne Origin liefert 204`);
    assert.equal(noOriginRes.headers.get('Access-Control-Allow-Origin'), null, `${label} ohne Origin setzt keinen Wildcard-Header`);
    assert.equal(noOriginRes.headers.get('Vary'), 'Origin', `${label} setzt Vary: Origin`);
    const noOrigHdrs = String(noOriginRes.headers.get('Access-Control-Allow-Headers') || '');
    for (const reqHdr of ['Content-Type', 'Accept']) {
      assert.ok(noOrigHdrs.includes(reqHdr), `${label} Allow-Headers enthält ${reqHdr}`);
    }
    for (const oldHdr of ['X-Actor-User', 'X-Actor-User-Enc', 'X-Admin-Hash']) {
      assert.ok(!noOrigHdrs.includes(oldHdr), `${label} Allow-Headers darf veralteten Header ${oldHdr} nicht enthalten`);
    }

    // Erlaubte Origins werden exakt gespiegelt
    for (const origin of allowedOrigins) {
      const res = await fn(makeReq('OPTIONS', url, null, { Origin: origin }));
      assert.equal(res.status, 204, `${label} OPTIONS erlaubt ${origin}`);
      assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin, `${label} spiegelt ${origin}`);
      assert.equal(res.headers.get('Access-Control-Allow-Credentials'), 'true', `${label} Credentials true für ${origin}`);
      assert.equal(res.headers.get('Vary'), 'Origin', `${label} Vary: Origin für ${origin}`);
      const hdrs = String(res.headers.get('Access-Control-Allow-Headers') || '');
      for (const reqHdr of ['Content-Type', 'Accept']) {
        assert.ok(hdrs.includes(reqHdr), `${label} Allow-Headers enthält ${reqHdr}`);
      }
      for (const oldHdr of ['X-Actor-User', 'X-Actor-User-Enc', 'X-Admin-Hash']) {
        assert.ok(!hdrs.includes(oldHdr), `${label} Allow-Headers darf veralteten Header ${oldHdr} nicht enthalten`);
      }
    }

    // Fremde/täuschende Origins werden abgewiesen
    for (const origin of deniedOrigins) {
      const res = await fn(makeReq('OPTIONS', url, null, { Origin: origin }));
      assert.equal(res.status, 403, `${label} OPTIONS blockt ${origin}`);
      assert.equal(res.headers.get('Access-Control-Allow-Origin'), null, `${label} kein Allow-Origin für ${origin}`);
      assert.equal(res.headers.get('Access-Control-Allow-Credentials'), null, `${label} keine Credentials für ${origin}`);
      assert.equal(res.headers.get('Vary'), 'Origin', `${label} Vary: Origin bei Ablehnung von ${origin}`);
    }
  }

  // Unauthentifizierte Requests liefern 401, behalten aber korrekte CORS-Whitelist-Header
  const okSheetGet = await sheetsMod.default(makeReq('GET', sheetsUrl, null, { Origin: 'https://rollenspielassistent.de' }));
  assert.equal(okSheetGet.status, 401);
  assert.equal(okSheetGet.headers.get('Access-Control-Allow-Origin'), 'https://rollenspielassistent.de');
  assert.equal(okSheetGet.headers.get('Access-Control-Allow-Credentials'), 'true');
  assert.equal(okSheetGet.headers.get('Vary'), 'Origin');
  assert.equal(okSheetGet.headers.get('X-Content-Type-Options'), 'nosniff');

  const badSheetGet = await sheetsMod.default(makeReq('GET', sheetsUrl, null, { Origin: 'https://evil.example' }));
  assert.equal(badSheetGet.status, 401);
  assert.equal(badSheetGet.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(badSheetGet.headers.get('Access-Control-Allow-Credentials'), null);
  assert.equal(badSheetGet.headers.get('Vary'), 'Origin');

  const okMapPost = await mapsMod.default(makeReq('POST', mapsUrl, { action: 'unknown' }, { Origin: 'https://rollenspielassistent.de' }));
  assert.equal(okMapPost.status, 401);
  assert.equal(okMapPost.headers.get('Access-Control-Allow-Origin'), 'https://rollenspielassistent.de');
  assert.equal(okMapPost.headers.get('Access-Control-Allow-Credentials'), 'true');
  assert.equal(okMapPost.headers.get('Vary'), 'Origin');
  assert.equal(okMapPost.headers.get('X-Content-Type-Options'), 'nosniff');

  // Fremde Origin auf mutierendem POST wird direkt am CSRF-Origin-Guard mit 403 abgelehnt
  const badMapPost = await mapsMod.default(makeReq('POST', mapsUrl, { action: 'unknown' }, { Origin: 'https://evil.example' }));
  assert.equal(badMapPost.status, 403);
  assert.equal(badMapPost.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(badMapPost.headers.get('Access-Control-Allow-Credentials'), null);
  assert.equal(badMapPost.headers.get('Vary'), 'Origin');

  // Fehler-Leak-Test (HTTP 500 gibt keine internen Details zurück)
  const origConsoleErr = console.error;
  console.error = () => {};
  try {
    const makeBoomReq = (url, origin) => ({
      method: 'POST',
      url,
      headers: new Headers({ Origin: origin, Cookie: cookieFor('Alice') }),
      async json() { throw new Error('SECRET_INTERNAL_DETAIL_XYZ'); }
    });
    for (const [label, fn, url] of [
      ['sheets', sheetsMod.default, sheetsUrl],
      ['maps', mapsMod.default, mapsUrl]
    ]) {
      const rOk = await fn(makeBoomReq(url, 'https://rollenspielassistent.de'));
      assert.equal(rOk.status, 500, `${label} liefert 500 bei unerwartetem Fehler`);
      const dOk = await rOk.json();
      assert.equal(dOk.error, 'Interner Serverfehler.', `${label} liefert generische 500-Meldung`);
      assert.ok(!JSON.stringify(dOk).includes('SECRET_INTERNAL_DETAIL_XYZ'), `${label} leakt keine Fehlerdetails`);
      assert.equal(rOk.headers.get('Access-Control-Allow-Origin'), 'https://rollenspielassistent.de');
      assert.equal(rOk.headers.get('Vary'), 'Origin');

      const rBad = await fn(makeBoomReq(url, 'https://evil.example'));
      assert.equal(rBad.status, 403, `${label} blockiert fremde Origin auf POST per CSRF-Guard vor req.json()`);
      const dBad = await rBad.json();
      assert.ok(!JSON.stringify(dBad).includes('SECRET_INTERNAL_DETAIL_XYZ'));
      assert.equal(rBad.headers.get('Access-Control-Allow-Origin'), null);
      assert.equal(rBad.headers.get('Vary'), 'Origin');
    }
  } finally {
    console.error = origConsoleErr;
  }

  // 2. sheets.mjs ETag-Summary-Cache (_lobby_sheets_index_)
  const chars = new Map();
  const mapsStore = new Map();
  const charEtags = new Map();
  globalThis.__MOCK_STORES__.set('scherbensturm-chars', chars);
  globalThis.__MOCK_STORES__.set('scherbensturm-maps', mapsStore);
  globalThis.__MOCK_STORE_ETAGS__ = new Map([['scherbensturm-chars', charEtags]]);

  const reg = {
    adminHash: 'adm_hash_22',
    gmUsers: ['gm_perf'],
    campaigns: [{ id: 'camp_perf', name: 'Perf', gmUsers: ['gm_perf'], allowedUsers: ['alice', 'bob', 'jörg'] }],
    charCampaigns: { ch_1: 'default', ch_2: 'default', ch_3: 'default', ch_joerg: 'default' },
    claims: { ch_1: 'Alice', ch_2: 'Bob', ch_3: 'Alice', ch_joerg: 'Jörg' },
    enemyMeta: {}
  };
  const ch1 = { charId: 'ch_1', owner: 'Alice', campaignId: 'default', profile: { name: 'Alpha' } };
  const ch2 = { charId: 'ch_2', owner: 'Bob', campaignId: 'default', profile: { name: 'Beta' } };
  const ch3 = { charId: 'ch_3', owner: 'Alice', campaignId: 'default', profile: { name: 'Gamma' } };
  const chJoerg = {
    charId: 'ch_joerg',
    owner: 'Jörg',
    campaignId: 'default',
    profile: { name: 'Jörgs Held' },
    campNoteFolders: [{ id: 'f_priv', name: 'Privat', isPublic: false }, { id: 'f_pub', name: 'Offen', isPublic: true }],
    campaignNotes: [{ id: 'n_priv', folderId: 'f_priv', isPublic: false, title: 'Geheim' }, { id: 'n_pub', folderId: 'f_pub', isPublic: true, title: 'Sichtbar' }]
  };
  chars.set('_lobby_meta_registry_', { charId: '_lobby_meta_registry_', profile: { name: '__REGISTRY__' }, registry: reg });
  chars.set('ch_1', ch1); charEtags.set('ch_1', 'et_1_a');
  chars.set('ch_2', ch2); charEtags.set('ch_2', 'et_2_a');
  chars.set('ch_3', ch3); charEtags.set('ch_3', 'et_3_a');
  chars.set('ch_joerg', chJoerg); charEtags.set('ch_joerg', 'et_j_a');

  const list1 = await (await sheetsMod.default(makeReq('GET', sheetsUrl, null, { Cookie: cookieFor('Alice') }))).json();
  assert.equal(list1.length, 4, 'Erste Lobby-Liste liefert alle 4 Bögen');
  assert.ok(chars.has('_lobby_sheets_index_'), 'ETag-Summary-Index wird angelegt');

  const getLog = [];
  globalThis.__MOCK_STORE_GET_LOG__ = getLog;
  const list2 = await (await sheetsMod.default(makeReq('GET', sheetsUrl, null, { Cookie: cookieFor('Alice') }))).json();
  assert.equal(list2.length, 4);
  const charGets2 = getLog.filter((e) => e.store === 'scherbensturm-chars' && ['ch_1', 'ch_2', 'ch_3', 'ch_joerg'].includes(e.key));
  assert.equal(charGets2.length, 0, 'Zweite GET-Liste macht 0 Char-Blob-Reads bei unveränderten ETags');

  chars.set('ch_2', { ...ch2, profile: { name: 'Beta Neu' } });
  charEtags.set('ch_2', 'et_2_b');
  getLog.length = 0;
  const list3 = await (await sheetsMod.default(makeReq('GET', sheetsUrl, null, { Cookie: cookieFor('Alice') }))).json();
  const charGets3 = getLog.filter((e) => e.store === 'scherbensturm-chars' && ['ch_1', 'ch_2', 'ch_3', 'ch_joerg'].includes(e.key));
  assert.deepEqual(charGets3.map((e) => e.key), ['ch_2'], 'Bei ETag-Änderung wird nur ch_2 neu geladen');
  assert.equal(list3.find((x) => x.id === 'ch_2')?.name, 'Beta Neu');

  // 3. Zero-Trust Client-Header & Umlaut-User über signiertes Session-Cookie
  const prevUser = CLOUD.currentUser;
  const prevAdmin = CLOUD.isAdmin;
  CLOUD.currentUser = 'Jörg';
  CLOUD.isAdmin = false;
  const authHdrs = cloudMod.getSheetAuthHeaders();
  assert.deepEqual(authHdrs, { Accept: 'application/json' }, 'getSheetAuthHeaders sendet keine veralteten Auth-Header');
  CLOUD.currentUser = prevUser;
  CLOUD.isAdmin = prevAdmin;

  const joergOwn = await (await sheetsMod.default(makeReq('GET', `${sheetsUrl}?id=ch_joerg`, null, { Cookie: cookieFor('Jörg') }))).json();
  assert.deepEqual(joergOwn.campaignNotes.map((n) => n.id), ['n_priv', 'n_pub'], 'Owner mit Umlaut behält private Notizen über Session-Cookie');
  const joergOther = await (await sheetsMod.default(makeReq('GET', `${sheetsUrl}?id=ch_joerg`, null, { Cookie: cookieFor('Bob'), 'X-Actor-User': 'Jörg' }))).json();
  assert.deepEqual(joergOther.campaignNotes.map((n) => n.id), ['n_pub'], 'Fremder Spieler bekommt trotz gespooftem Header nur öffentliche Notizen');

  // 4. POST Save liest bestehenden Bogen nur einmal (kein doppeltes readSheet)
  getLog.length = 0;
  const saveRes = await sheetsMod.default(makeReq('POST', sheetsUrl, { ...ch1, profile: { name: 'Alpha 2' } }, { Cookie: cookieFor('Alice') }));
  assert.equal(saveRes.status, 200);
  const ch1Gets = getLog.filter((e) => e.store === 'scherbensturm-chars' && e.key === 'ch_1');
  assert.equal(ch1Gets.length, 1, 'POST liest Zielbogen nur genau einmal');

  // 5. maps.mjs handleImage Fast-Path (0 Szenen-Reads bei Index-Treffer, nur preferredMapId bei Szenenbild)
  const mapEntries = Array.from({ length: 8 }, (_, idx) => ({ id: `map_${idx + 1}`, name: `Szene ${idx + 1}`, updatedAtMs: 1 }));
  mapsStore.set('_mapidx_camp_perf', {
    rev: 2,
    activeMapId: 'map_5',
    maps: mapEntries,
    gallery: [{ id: 'img_gal_1', name: 'Galeriebild' }],
    actors: [
      { id: 'act_vis', name: 'Sichtbar', imgId: 'img_act_vis', show: true, visMode: 'all', visUsers: [] },
      { id: 'act_sec', name: 'Geheim', imgId: 'img_act_sec', show: false, visMode: 'none', visUsers: [] }
    ],
    handouts: [
      { id: 'ho_sec', title: 'SL-Notiz', imgId: 'img_ho_sec', show: false, visMode: 'none', visUsers: [] }
    ],
    sections: [],
    charAccess: {},
    charImages: {},
    playerColors: {}
  });
  for (let i = 1; i <= 8; i++) {
    mapsStore.set(`_mapscene_camp_perf_map_${i}`, {
      rev: i === 5 ? 3 : 1,
      settings: { gridOn: true, fowMode: i === 5 ? 'dynamic' : 'off', bgImageId: i === 5 ? 'img_bg_5' : '' },
      fow: { resetSeq: 1, walls: [], reveal: [], hide: [] },
      play: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
      map: { tokens: [], strokes: [], images: [], shapes: [], texts: [] }
    });
    mapsStore.set(`_mapgm_camp_perf_map_${i}`, { rev: i === 5 ? 4 : 1, tokens: [], strokes: [], images: [], shapes: [], texts: [] });
  }
  const tinyPng = 'data:image/png;base64,iVBORw0KGgo=';
  mapsStore.set('_mapimg_img_gal_1', { dataUrl: tinyPng, name: 'Gal' });
  mapsStore.set('_mapimg_img_bg_5', { dataUrl: tinyPng, name: 'BG5' });
  mapsStore.set('_mapimg_img_act_vis', { dataUrl: tinyPng, name: 'Vis' });
  mapsStore.set('_mapimg_img_act_sec', { dataUrl: tinyPng, name: 'Sec' });
  mapsStore.set('_mapimg_img_ho_sec', { dataUrl: tinyPng, name: 'HoSec' });
  const bigPng = 'data:image/png;base64,' + 'A'.repeat(2100000);
  mapsStore.set('_mapimg_img_big_1', { dataUrl: bigPng, name: 'Big1' });
  mapsStore.set('_mapimg_img_big_2', { dataUrl: bigPng, name: 'Big2' });
  const idxPerf = mapsStore.get('_mapidx_camp_perf');
  idxPerf.gallery.push({ id: 'img_big_1', name: 'Big1' }, { id: 'img_big_2', name: 'Big2' });
  mapsStore.set('_mapidx_camp_perf', idxPerf);

  getLog.length = 0;
  const rGal = await mapsMod.default(makeReq('POST', mapsUrl, { action: 'image', campId: 'camp_perf', imgId: 'img_gal_1' }, { Cookie: cookieFor('gm_perf') }));
  assert.equal(rGal.status, 200);
  const sceneReadsGal = getLog.filter((e) => e.store === 'scherbensturm-maps' && (e.key.startsWith('_mapscene_') || e.key.startsWith('_mapgm_')));
  assert.equal(sceneReadsGal.length, 0, 'Index-Treffer in handleImage liest 0 Szenen-/GM-Blobs');

  getLog.length = 0;
  const rBg5 = await mapsMod.default(makeReq('POST', mapsUrl, { action: 'image', campId: 'camp_perf', mapId: 'map_5', imgId: 'img_bg_5' }, { Cookie: cookieFor('gm_perf') }));
  assert.equal(rBg5.status, 200);
  const otherSceneReads = getLog.filter((e) => e.store === 'scherbensturm-maps' && (e.key.startsWith('_mapscene_') || e.key.startsWith('_mapgm_')) && !e.key.endsWith('_map_5'));
  assert.equal(otherSceneReads.length, 0, 'Szenenbild-Scan liest bei mapId-Hinweis nur map_5');

  // 6. maps.mjs handleImages Batching, Payload-Budget & strikte Spielersichtbarkeit
  const rBig = await mapsMod.default(makeReq('POST', mapsUrl, { action: 'images', campId: 'camp_perf', imgIds: ['img_big_1', 'img_big_2'] }, { Cookie: cookieFor('gm_perf') }));
  assert.equal(rBig.status, 200);
  const dBig = await rBig.json();
  assert.equal(Object.keys(dBig.images).length, 1, '3,5-MB-Budget begrenzt große Batch-Antwort');
  assert.equal(dBig.remaining.length, 1, 'Überschüssiges Bild wird in remaining gemeldet');

  const rVis = await mapsMod.default(makeReq('POST', mapsUrl, { action: 'images', campId: 'camp_perf', imgIds: ['img_act_vis', 'img_act_sec', 'img_ho_sec'] }, { Cookie: cookieFor('Alice') }));
  assert.equal(rVis.status, 200);
  const dVis = await rVis.json();
  assert.deepEqual(Object.keys(dVis.images), ['img_act_vis'], 'Spieler erhält nur sichtbare Actor-Bilder');
  assert.ok(dVis.missing.includes('img_act_sec') && dVis.missing.includes('img_ho_sec'), 'Geheime Bilder landen in missing');

  // 7. maps.mjs handleLoad unchanged-Fast-Path überspringt _mapfow_-Reads
  getLog.length = 0;
  const rLoadUnch = await mapsMod.default(makeReq('POST', mapsUrl, {
    action: 'load',
    campId: 'camp_perf',
    mapId: 'map_5',
    knownMapId: 'map_5',
    knownRev: 3,
    knownIndexRev: 2,
    knownGmRev: 4
  }, { Cookie: cookieFor('gm_perf') }));
  assert.equal(rLoadUnch.status, 200);
  const dLoadUnch = await rLoadUnch.json();
  assert.equal(dLoadUnch.unchanged, true);
  assert.equal(getLog.filter((e) => e.key.startsWith('_mapfow_')).length, 0, 'unchanged-Fast-Path liest kein _mapfow_-Blob');

  // 8. Client loadCloudCharacter + cancelPendingSheetLoad Race-Schutz
  const origFetch = globalThis.fetch;
  globalThis.fetch = (url, opts = {}) => new Promise((resolve, reject) => {
    const isSlow = String(url).includes('char_slow');
    const delay = isSlow ? 120 : 10;
    const t = setTimeout(() => {
      resolve(new Response(JSON.stringify({
        charId: isSlow ? 'char_slow' : 'char_fast',
        owner: 'Alice',
        campaignId: 'default',
        profile: { name: isSlow ? 'Slow' : 'Fast' }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }, delay);
    if (opts?.signal) {
      const onAbort = () => {
        clearTimeout(t);
        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
      };
      if (opts.signal.aborted) onAbort();
      else opts.signal.addEventListener('abort', onAbort, { once: true });
    }
  });
  try {
    CLOUD.currentUser = 'Alice';
    CLOUD.isAdmin = false;
    UI.inHome = true;
    UI.inLobby = false;
    UI.sheetLoaded = false;
    const pSlow = cloudMod.loadCloudCharacter('char_slow', true);
    const pFast = cloudMod.loadCloudCharacter('char_fast', true);
    const [rSlow, rFast] = await Promise.all([pSlow, pFast]);
    assert.equal(rSlow, false, 'Veralteter langsamer Load wird verworfen');
    assert.equal(rFast, true, 'Aktueller schneller Load gewinnt');
    assert.equal(stateMod.S.charId, 'char_fast');
    assert.equal(UI.inHome, false, 'UI.inHome wird auch im View-Branch zurückgesetzt');
    assert.equal(CLOUD.loadingCharId, '');

    UI.inLobby = true;
    const pSlow2 = cloudMod.loadCloudCharacter('char_slow', true);
    cloudMod.cancelPendingSheetLoad();
    const rSlow2 = await pSlow2;
    assert.equal(rSlow2, false, 'Abgebrochener Load liefert false');
    assert.equal(UI.inLobby, true, 'Lobby bleibt nach Abbruch aktiv');
    assert.equal(stateMod.S.charId, 'char_fast', 'Späte Antwort überschreibt aktiven Bogen nicht');
    assert.equal(CLOUD.loadingCharId, '');
  } finally {
    globalThis.fetch = origFetch;
    globalThis.__MOCK_STORE_ETAGS__ = null;
    globalThis.__MOCK_STORE_GET_LOG__ = null;
  }

  passed++;
  console.log('✓ Test #22: CORS-OPTIONS, Zero-Trust-Header, ETag-Cache, Bild-Fast-Path, Batch-Budget & Stale-Load-Abbruch');
})();

await (async () => {
  const {
    PW_TIERS, DEF_MAIN_ARTS, DEF_ACTION_SUBS, ACTION_WEIGHTS,
    PW_ACTION_WEIGHT_LABELS, PW_ACTION_TIPS, GLOSSARY, GLOSSARY_CATS
  } = await import('../js/constants.js');
  const { getPwTierTip, getPwTermTip } = stateMod;
  const {
    renderInfoCrashcourseWikiHtml,
    renderInfoDiceWikiHtml,
    renderInfoProgWikiHtml,
    buildInfoGlossaryGridState,
    renderInfoGlossaryHtml
  } = await import('../js/modals.js');

  // 1. Kräfte-Tiers (Kräfte-Tiers.docx + Abwärtskompatibilität)
  const expectedTierKeys = ['basisaktion', 'marginal', 'fundamental', 'exzeptionell', 'grandios'];
  assert.deepEqual(Object.keys(PW_TIERS), expectedTierKeys, 'PW_TIERS behält exakt alle abwärtskompatiblen Keys');
  for (const k of expectedTierKeys) {
    const tip = getPwTierTip(k);
    assert.ok(tip && tip.length > 15, `getPwTierTip('${k}') liefert gehaltvollen Tooltip`);
  }
  for (const [k, tierTag, labelPart] of [['marginal', 'Tier 1', 'Options'], ['fundamental', 'Tier 2', 'Core'], ['exzeptionell', 'Tier 3', 'Ace']]) {
    const t = PW_TIERS[k];
    assert.equal(t?.tierTag, tierTag, `${k} trägt tierTag ${tierTag}`);
    assert.equal(t?.l, labelPart, `${k} trägt Label ${labelPart}`);
    assert.ok(typeof t.shortDesc === 'string' && t.shortDesc.length > 20, `${k} hat shortDesc`);
    assert.ok(Array.isArray(t.traits) && t.traits.length >= 1, `${k} hat traits`);
    assert.ok(Array.isArray(t.examples) && t.examples.length >= 3, `${k} hat Beispiele`);
    assert.ok(typeof t.balancing === 'string' && t.balancing.length > 20, `${k} hat Balancing-Richtlinie`);
  }

  // 2. Hauptaktionsarten & Aktionsunterarten (ohne entfernte Ruheaktion)
  const expectedMainArts = ['Vollaktion', 'Hauptaktion', 'Schnellaktion', 'Freiaktion', 'Übergreifende Aktion', 'Einsatz'];
  for (const a of expectedMainArts) {
    assert.ok(DEF_MAIN_ARTS.includes(a), `DEF_MAIN_ARTS enthält ${a}`);
    assert.ok(typeof PW_ACTION_WEIGHT_LABELS[a] === 'string' && PW_ACTION_WEIGHT_LABELS[a].length > 0, `Gewichts-Label für ${a}`);
    assert.ok(typeof PW_ACTION_TIPS[a] === 'string' && PW_ACTION_TIPS[a].length > 15, `Tooltip für ${a}`);
    assert.ok(getPwTermTip(a).length > 15, `getPwTermTip('${a}') liefert Beschreibung`);
  }
  assert.equal(DEF_MAIN_ARTS.includes('Ruheaktion'), false, 'DEF_MAIN_ARTS enthält keine Ruheaktion mehr');
  assert.equal(Object.prototype.hasOwnProperty.call(ACTION_WEIGHTS, 'Ruheaktion'), false, 'ACTION_WEIGHTS enthält keine Ruheaktion mehr');
  assert.equal(Object.prototype.hasOwnProperty.call(PW_ACTION_WEIGHT_LABELS, 'Ruheaktion'), false, 'PW_ACTION_WEIGHT_LABELS enthält keine Ruheaktion mehr');
  assert.equal(Object.prototype.hasOwnProperty.call(PW_ACTION_TIPS, 'Ruheaktion'), false, 'PW_ACTION_TIPS enthält keine Ruheaktion mehr');
  assert.equal(ACTION_WEIGHTS['Hauptaktion'], 0.6);
  assert.equal(ACTION_WEIGHTS['Schnellaktion'], 0.4);
  assert.equal(ACTION_WEIGHTS['Vollaktion'], 1.0);
  assert.equal(ACTION_WEIGHTS['Freiaktion'], 0);
  for (const sub of ['Reaktion', 'Sofortaktion', 'Fokusaktion']) {
    assert.ok(DEF_ACTION_SUBS.includes(sub), `DEF_ACTION_SUBS enthält ${sub}`);
    assert.ok(getPwTermTip(sub).length > 15, `getPwTermTip('${sub}') liefert Beschreibung`);
  }

  // 3. Glossar-Vollständigkeit & Hygiene (keine Emojis, keine veralteten Texte)
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const [abbr, title, desc, cat] of GLOSSARY) {
    assert.equal(emojiRe.test(abbr), false, `Glossar-Kürzel ohne Emoji: ${abbr}`);
    assert.equal(emojiRe.test(title), false, `Glossar-Titel ohne Emoji: ${title}`);
    assert.equal(emojiRe.test(desc), false, `Glossar-Text ohne Emoji: ${title}`);
    assert.equal(desc.includes('4. Steigerungschronik'), false, `Kein veralteter Tab-Verweis in ${title}`);
    assert.equal(desc.includes('2. Wurf'), false, `Kein veralteter Block-Text in ${title}`);
    assert.equal(/ruheaktion/i.test(`${abbr} ${title} ${desc}`), false, `Kein veralteter Ruheaktion-Hinweis in ${title}`);
    assert.ok(GLOSSARY_CATS.includes(cat), `Glossar-Kategorie gültig: ${cat}`);
  }
  for (const requiredTerm of ['Kräfte-Tiers', 'Unterarten', 'Beschleunigt', 'Ausbrennen', 'Erw. Status', 'Augmente']) {
    assert.ok(
      GLOSSARY.some(([abbr, title]) => abbr.includes(requiredTerm) || title.includes(requiredTerm)),
      `Glossar enthält Eintrag für ${requiredTerm}`
    );
  }

  // 4. Studio-Wiki-Renderer & Glossar-Filter
  const crashHtml = renderInfoCrashcourseWikiHtml();
  assert.ok(crashHtml.includes('st-wiki-hdr') && crashHtml.includes('st-wiki-card'), 'Crashcourse nutzt Studio-Wiki-Layout');
  for (const kw of ['Hauptaktion', 'Schnellaktion', 'Vollaktion', 'Freiaktion', 'Übergreifende Aktion', 'Einsatz']) {
    assert.ok(crashHtml.includes(kw), `Crashcourse beschreibt ${kw}`);
  }
  assert.equal(/ruheaktion/i.test(crashHtml), false, 'Crashcourse erwähnt keine Ruheaktion mehr');

  const diceHtml = renderInfoDiceWikiHtml();
  assert.ok(diceHtml.includes('st-wiki-hdr') && diceHtml.includes('3 EG'), 'Würfelsystem-Wiki nutzt Studio-Layout und 1-Wurf-Blocken (3 EG)');

  const progHtml = renderInfoProgWikiHtml();
  assert.ok(progHtml.includes('st-wiki-tier-card'), 'Steigerung-Wiki rendert Studio-Tier-Karten');
  assert.ok(progHtml.includes('Options') && progHtml.includes('Core') && progHtml.includes('Ace'), 'Steigerung-Wiki enthält Tier 1–3 Konzepte');
  assert.ok(progHtml.includes('5. Steigerungschronik'), 'Steigerung-Wiki verweist korrekt auf Tab 5');
  assert.equal(progHtml.includes('4. Steigerungschronik'), false, 'Steigerung-Wiki enthält keinen veralteten Tab-4-Verweis');

  // Glossar-State: 1-Arg Abwärtskompatibilität + 2-Arg Kategoriefilter
  UI.glossSearch = '';
  UI.glossCat = 'all';
  const allState = buildInfoGlossaryGridState('');
  assert.equal(allState.count, GLOSSARY.length, '1-Arg-Aufruf liefert alle Glossar-Einträge');
  const progCat = 'Fortschritt & Kräfte';
  const expectedProgCount = GLOSSARY.filter(([, , , cat]) => cat === progCat).length;
  const catState = buildInfoGlossaryGridState('', progCat);
  assert.equal(catState.count, expectedProgCount, 'Kategoriefilter filtert exakt auf Fortschritt & Kräfte');
  const searchState = buildInfoGlossaryGridState('Reaktion', 'all');
  assert.ok(searchState.count >= 1, 'Glossar-Suche findet Reaktion');
  const glossFullHtml = renderInfoGlossaryHtml();
  assert.ok(glossFullHtml.includes('st-gloss-toolbar') && glossFullHtml.includes('st-gloss-card'), 'Glossar nutzt Studio-Toolbar & Karten');

  passed++;
  console.log('✓ Test #23: Kräfte-Tiers, Aktionsarten-/Unterarten-Tooltips, Studio-Regel-Wiki & Glossar-Kategoriefilter');
})();

// 24. Charakterbogen beim Erstellen aus .json importieren (inkl. Konfliktschutz bei doppeltem Namen)
await (async () => {
  const {
    validateImportedCharacterJson,
    generateUniqueCharId,
    prepareImportedCharacterData,
    findDuplicateCharacterName,
    resetNewCharDraft
  } = stateMod;
  const { createNewUserCharacter } = await import('../js/cloud.js');
  const { renderNewCharModeTabsHtml, renderNewCharImportBodyHtml } = await import('../js/account.js');

  // 1. Validierung: gültige Exporte akzeptieren, fremde JSON-Typen ablehnen
  const baseExport = defaultState();
  baseExport.charId = 'orig_kaelen_1';
  baseExport.owner = 'FremderAccount';
  baseExport.campaignId = 'camp_alt';
  baseExport.profile = { name: 'Kaelen', ancestry: 'Mensch', concept: 'Sturmklinge', avatar: '' };
  baseExport.progression = { level: 4, ep: 120, bonusSp: 2, bonusMsp: 0, bonusNote: '' };
  baseExport.attributes.ST.vw = 32;
  baseExport.skills = [{ id: 'sk_1', name: 'Schwertkampf', linkedAttr: 'ST', category: 'combat', rank: 3 }];
  baseExport.powers = [{ id: 'pw_1', name: 'Windhieb', mainArt: 'Hauptaktion', tier: 1 }];
  baseExport._liveRev = 42;
  baseExport._trashed = true;
  baseExport._summary = { owner: 'FremderAccount', campaignId: 'camp_alt', updatedAt: '01.01.2026' };

  const okCheck = validateImportedCharacterJson(baseExport);
  assert.equal(okCheck.ok, true, 'Gültiger Charakterbogen-Export wird akzeptiert');
  assert.equal(okCheck.preview.name, 'Kaelen');
  assert.equal(okCheck.preview.level, 4);
  assert.equal(okCheck.preview.skillsCount, 1);
  assert.equal(okCheck.preview.powersCount, 1);
  assert.equal(okCheck.preview.wasEnemy, false);

  const enemyExport = { ...JSON.parse(JSON.stringify(baseExport)), sheetType: 'enemy', enemyMeta: { isEnemy: true, campaignIds: ['camp_alt'] } };
  const enemyCheck = validateImportedCharacterJson(enemyExport);
  assert.equal(enemyCheck.ok, true, 'NSC-Export wird ebenfalls als Charakter-Vorlage akzeptiert');
  assert.equal(enemyCheck.preview.wasEnemy, true);

  for (const bad of [
    null,
    [],
    {},
    { schema: 'scherbensturm-power-pack-v1', powers: [] },
    { schema: 'scherbensturm-status-effects-v1', customStatusDefs: [] },
    { sheets: { a: {} }, registry: {} },
    { account: { name: 'Snikkas' }, characters: [] },
    { layers: [], tokens: [] }
  ]) {
    assert.equal(validateImportedCharacterJson(bad).ok, false, `Ungültiges JSON muss abgelehnt werden: ${JSON.stringify(bad)}`);
  }

  // 2. End-to-End: bestehenden Charakter + 2x denselben Export mit exakt demselben Namen importieren
  const postedSheetIds = [];
  globalThis.fetch = async (url, opts) => {
    try {
      const body = opts?.body ? JSON.parse(opts.body) : null;
      if (body?.charId && !String(body.charId).startsWith('_')) postedSheetIds.push(body.charId);
    } catch {}
    return { ok: true, json: async () => ({ ok: true }) };
  };

  storageMap.clear();
  CLOUD.currentUser = 'Snikkas';
  CLOUD.isAdmin = false;
  CLOUD.viewingRemote = false;
  CLOUD.list = [{
    id: 'orig_kaelen_1',
    name: 'Kaelen',
    ancestry: 'Mensch',
    concept: 'Original',
    owner: 'Snikkas',
    campaignId: 'camp_sturm',
    sheetType: 'character'
  }];
  CLOUD.registry = {
    claims: { orig_kaelen_1: 'Snikkas' },
    users: { Snikkas: { userId: 'usr_1', themePrefs: createDefaultThemePrefs() } },
    charCampaigns: { orig_kaelen_1: 'camp_sturm' },
    charLobby: { orig_kaelen_1: true },
    charStats: { orig_kaelen_1: { on: true, rolls: 15, rev: 3 } },
    publicNotes: { orig_kaelen_1: { charId: 'orig_kaelen_1', charName: 'Kaelen', content: 'Original-Notiz' } },
    campaigns: [
      { id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false },
      { id: 'camp_sturm', name: 'Scherbensturm', allowedUsers: ['Snikkas'], gmUsers: [], archived: false }
    ]
  };

  // prepareImportedCharacterData verändert die Eingabe nicht & vergibt frische ID
  const preparedCheck = prepareImportedCharacterData(enemyExport, { owner: 'Snikkas', campaignId: 'camp_sturm' });
  assert.notEqual(preparedCheck.charId, 'orig_kaelen_1', 'Neue ID darf nicht mit Export-ID kollidieren');
  assert.equal(preparedCheck.sheetType, 'character', 'Importierter NSC-Export wird sauber zu Charakter');
  assert.equal(preparedCheck._summary, undefined);
  assert.equal(preparedCheck._liveRev, undefined);
  assert.equal(preparedCheck._trashed, undefined);
  assert.equal(enemyExport.charId, 'orig_kaelen_1', 'Quellobjekt bleibt unverändert');

  // 1. Import: gleicher Name „Kaelen“ direkt in Kampagne
  const ok1 = await createNewUserCharacter({
    name: 'Kaelen',
    campaignId: 'camp_sturm',
    private: false,
    importJson: baseExport
  });
  assert.equal(ok1, true, '1. JSON-Import erfolgreich');
  const imp1Id = stateMod.S.charId;
  assert.notEqual(imp1Id, 'orig_kaelen_1', '1. Import hat eigene charId');
  assert.equal(stateMod.S.profile.name, 'Kaelen');
  assert.equal(stateMod.S.profile.ancestry, 'Mensch');
  assert.equal(stateMod.S.profile.concept, 'Sturmklinge');
  assert.equal(stateMod.S.progression.level, 4);
  assert.equal(stateMod.S.attributes.ST.vw, 32);
  assert.equal(stateMod.S.skills.length, 1);
  assert.equal(stateMod.S.powers.length, 1);
  assert.equal(stateMod.S.owner, 'Snikkas');
  assert.equal(stateMod.S.campaignId, 'camp_sturm');
  assert.equal(isCharLobbyVisible(imp1Id), true);

  // 2. Import: exakt derselbe Export noch einmal privat auf der Startseite
  const ok2 = await createNewUserCharacter({
    name: 'Kaelen',
    campaignId: 'default',
    private: true,
    importJson: baseExport
  });
  assert.equal(ok2, true, '2. JSON-Import erfolgreich');
  const imp2Id = stateMod.S.charId;
  assert.notEqual(imp2Id, 'orig_kaelen_1', '2. Import kollidiert nicht mit Original');
  assert.notEqual(imp2Id, imp1Id, '2. Import kollidiert nicht mit 1. Import');
  assert.equal(isCharLobbyVisible(imp2Id), false, 'Startseiten-Import bleibt privat');
  assert.equal(stateMod.S.campaignId, 'default');

  // Original & beide Importe koexistieren konflikt- und überschreibungsfrei
  assert.equal(CLOUD.list.filter(c => c.name === 'Kaelen').length, 3, 'Alle 3 gleichnamigen Charaktere existieren parallel in CLOUD.list');
  assert.equal(ownCharacters().filter(c => c.name === 'Kaelen').length, 3, 'Alle 3 erscheinen auf der Startseite');
  assert.equal(CLOUD.registry.charCampaigns.orig_kaelen_1, 'camp_sturm', 'Original-Kampagne unverändert');
  assert.equal(CLOUD.registry.charStats.orig_kaelen_1.rolls, 15, 'Original-Stats unverändert');
  assert.equal(CLOUD.registry.publicNotes.orig_kaelen_1.content, 'Original-Notiz', 'Original-Notiz unverändert');
  assert.equal(postedSheetIds.includes('orig_kaelen_1'), false, 'POST überschreibt niemals das Original');
  assert.ok(postedSheetIds.includes(imp1Id) && postedSheetIds.includes(imp2Id), 'Beide Importe wurden unter eigenen IDs gespeichert');

  // Ungültiges JSON bricht ab ohne aktuellen Bogen zu verändern
  const badRes = await createNewUserCharacter({ importJson: { schema: 'scherbensturm-power-pack-v1', powers: [] } });
  assert.equal(badRes, false, 'Ungültiges importJson bricht sicher ab');
  assert.equal(stateMod.S.charId, imp2Id, 'Aktueller Bogen bleibt bei fehlgeschlagenem Import unberührt');

  // 3. UI-Renderer: Modus-Tabs, Dropzone, Vorschau & Duplikat-Hinweis
  assert.ok(findDuplicateCharacterName('kaelen'), 'Duplikat-Erkennung arbeitet case-insensitiv');
  CLOUD.newCharOpen = true;
  CLOUD.newCharMode = 'import';
  CLOUD.newCharImportData = null;
  CLOUD.newCharImportPreview = null;
  CLOUD.newCharImportError = '';
  const homeDropHtml = renderHomeHtml();
  assert.ok(homeDropHtml.includes('data-action="new-char-mode"') && homeDropHtml.includes('Aus .json importieren'), 'Startseite zeigt Modus-Schalter für .json-Import');
  assert.ok(homeDropHtml.includes('data-new-char-dropzone="1"') && homeDropHtml.includes('data-action="new-char-pick-json"'), 'Startseite rendert Dropzone & Datei-Auswahl');

  CLOUD.newCharImportData = baseExport;
  CLOUD.newCharImportFileName = 'Kaelen_Stufe4.json';
  CLOUD.newCharImportPreview = okCheck.preview;
  CLOUD.newCharName = 'Kaelen';
  const tabsHtml = renderNewCharModeTabsHtml();
  assert.ok(tabsHtml.includes('aria-selected="true" data-action="new-char-mode" data-mode="import"'));
  const impBodyHtml = renderNewCharImportBodyHtml({ nameInputId: 'inpNewCharName', confirmAction: 'create-user-char-confirm', hintText: 'Test' });
  assert.ok(impBodyHtml.includes('Kaelen_Stufe4.json') && impBodyHtml.includes('Stufe 4'), 'Vorschau zeigt Dateiname & Stufe');
  assert.ok(impBodyHtml.includes('newCharDupHint') && !impBodyHtml.includes('id="newCharDupHint" class="hidden '), 'Duplikat-Hinweis sichtbar bei Namensgleichheit');

  const uniqTestId = generateUniqueCharId(['orig_kaelen_1', imp1Id, imp2Id]);
  assert.ok(uniqTestId && !['orig_kaelen_1', imp1Id, imp2Id].includes(uniqTestId), 'generateUniqueCharId schließt bestehende IDs aus');
  resetNewCharDraft();
  CLOUD.newCharOpen = false;
  assert.equal(CLOUD.newCharMode, 'blank');
  assert.equal(CLOUD.newCharImportData, null);

  passed++;
  console.log('✓ Test #24: Charakterbogen beim Erstellen aus .json importieren (Validierung, Duplikat-Konfliktschutz & UI)');
})();

// ============================================================
// TEST #25: Charakterbogen „Erstellen“ ohne Öffnen & Multi-JSON-Bulk-Import
// ============================================================
await (async () => {
  const {
    defaultState,
    CLOUD,
    UI,
    resetNewCharDraft,
    getNewCharImportItems,
    syncNewCharImportLegacyFields
  } = stateMod;
  const { createNewUserCharacter, importMultipleUserCharacters } = await import('../js/cloud.js');
  const { renderNewCharImportBodyHtml, renderHomeHtml } = await import('../js/account.js');
  const { tplLobbyScreen } = await import('../js/lobby.js');

  const postedSheets = new Map();
  globalThis.fetch = async (url, opts) => {
    try {
      const body = opts?.body ? JSON.parse(opts.body) : null;
      if (body?.charId && !String(body.charId).startsWith('_')) postedSheets.set(body.charId, body);
    } catch {}
    return { ok: true, json: async () => ({ ok: true }) };
  };

  CLOUD.currentUser = 'Snikkas';
  CLOUD.isAdmin = false;
  CLOUD.viewingRemote = false;
  CLOUD.list = [];
  CLOUD.registry = {
    claims: {},
    users: { Snikkas: { userId: 'usr_25', themePrefs: createDefaultThemePrefs() } },
    charCampaigns: {},
    charLobby: {},
    charStats: {},
    publicNotes: {},
    campaigns: [
      { id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false },
      { id: 'camp_bulk', name: 'Bulk-Test', allowedUsers: ['Snikkas'], gmUsers: [], archived: false }
    ]
  };
  UI.inLobby = true;
  UI.inHome = false;
  UI.sheetLoaded = false;
  const beforeCharId = stateMod.S.charId;

  // 1. Blanko-Bogen erstellen OHNE zu öffnen (openAfter: false)
  const stayOk = await createNewUserCharacter({
    name: 'Bulk-Held 1',
    ancestry: 'Elf',
    concept: 'Kundschafter',
    campaignId: 'camp_bulk',
    private: false,
    openAfter: false
  });
  assert.equal(stayOk, true, 'Erstellen ohne Öffnen erfolgreich');
  assert.equal(UI.inLobby, true, 'Bleibt nach Erstellen ohne Öffnen in der Lobby');
  assert.equal(stateMod.S.charId, beforeCharId, 'Globaler Bogen S bleibt bei openAfter:false unberührt');
  assert.equal(CLOUD.list.some((c) => c.name === 'Bulk-Held 1' && c.campaignId === 'camp_bulk'), true, 'Neuer Bogen erscheint direkt in CLOUD.list');
  assert.equal(postedSheets.size, 1, 'Genau 1 Bogen gespeichert');

  // 2. Multi-JSON-Bulk-Import (3 Dateien gleichzeitig, ohne Öffnen)
  const makeExp = (nm, lvl) => {
    const s = defaultState();
    s.charId = 'shared_old_id';
    s.profile = { name: nm, ancestry: 'Mensch', concept: 'Krieger', avatar: '' };
    s.progression = { level: lvl, ep: 0, bonusSp: 0, bonusMsp: 0, bonusNote: '' };
    return s;
  };
  const items = [
    { id: 'i1', fileName: 'a.json', data: makeExp('Alpha', 2), preview: { name: 'Alpha', level: 2, skillsCount: 0, powersCount: 0, itemsCount: 0, formsCount: 0, wasEnemy: false }, name: 'Alpha' },
    { id: 'i2', fileName: 'b.json', data: makeExp('Beta', 3), preview: { name: 'Beta', level: 3, skillsCount: 0, powersCount: 0, itemsCount: 0, formsCount: 0, wasEnemy: false }, name: 'Beta' },
    { id: 'i3', fileName: 'c.json', data: makeExp('Gamma', 5), preview: { name: 'Gamma', level: 5, skillsCount: 0, powersCount: 0, itemsCount: 0, formsCount: 0, wasEnemy: false }, name: 'Gamma' }
  ];
  const bulkRes = await importMultipleUserCharacters(items, { campaignId: 'camp_bulk', private: false, openAfter: false });
  assert.equal(bulkRes.ok, true, 'Multi-JSON-Bulk-Import erfolgreich');
  assert.equal(bulkRes.importedIds.length, 3, 'Alle 3 JSON-Dateien importiert');
  assert.equal(new Set(bulkRes.importedIds).size, 3, 'Alle 3 importierten Bögen erhalten unterschiedliche IDs');
  assert.equal(bulkRes.importedIds.includes('shared_old_id'), false, 'Keine Kollision mit alter Export-ID');
  assert.equal(UI.inLobby, true, 'Bleibt nach Multi-Import mit openAfter:false in der Lobby');
  assert.equal(stateMod.S.charId, beforeCharId, 'Globaler Bogen S bleibt beim Bulk-Import unberührt');

  // 3. UI-Checks: Beide Optionen („Erstellen“ & „Erstellen & öffnen“) + Multi-Liste + multiple auf index.html
  CLOUD.newCharOpen = true;
  CLOUD.newCharMode = 'blank';
  const lobbyBlankHtml = tplLobbyScreen();
  assert.ok(lobbyBlankHtml.includes('data-action="create-user-char-confirm" data-open="0"'), 'Lobby bietet „Erstellen“ ohne Öffnen');
  assert.ok(lobbyBlankHtml.includes('data-action="create-user-char-confirm" data-open="1"'), 'Lobby bietet „Erstellen & öffnen“');
  const homeBlankHtml = renderHomeHtml();
  assert.ok(homeBlankHtml.includes('data-action="create-home-char" data-open="0"'), 'Startseite bietet „Erstellen“ ohne Öffnen');
  assert.ok(homeBlankHtml.includes('data-action="create-home-char" data-open="1"'), 'Startseite bietet „Erstellen & öffnen“');

  CLOUD.newCharMode = 'import';
  CLOUD.newCharImportItems = items;
  syncNewCharImportLegacyFields();
  assert.equal(getNewCharImportItems().length, 3);
  const multiHtml = renderNewCharImportBodyHtml({ nameInputId: 'inpNewCharName', confirmAction: 'create-user-char-confirm', hintText: 'Bulk' });
  assert.ok(multiHtml.includes('3 Dateien bereit') && multiHtml.includes('Alle 3 erstellen') && multiHtml.includes('Erstellen &amp; 1. öffnen'), 'Multi-JSON-Vorschau zeigt Anzahl & beide Aktionsbuttons');

  const idxHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(/id="fileNewCharImport"[^>]*\bmultiple\b/.test(idxHtml), 'index.html erlaubt Mehrfachauswahl auf #fileNewCharImport');

  resetNewCharDraft();
  CLOUD.newCharOpen = false;
  passed++;
  console.log('✓ Test #25: Charakterbogen „Erstellen“ ohne Öffnen & Multi-JSON-Bulk-Import');
})();

// ============================================================
// TEST #26: Kampagnenkarten Multiselect, Bulk-Export & Bulk-Import (mit allem drum und dran)
// ============================================================
await (async () => {
  const {
    collectMapOwnImgIds,
    buildMapBundlePayload,
    parseMapImportPayload,
    planImportFolders,
    deckMarkup,
    mapImportModalMarkup
  } = await import('../js/map-face.js');
  const mapsMod = await import('../netlify/functions/maps.mjs');

  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const tinyGif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  // 1. Bundle-Erstellung mit deduplizierten Bildern, verschachtelten Ordnern, FoW+Wänden & GM-Ebene
  const allFolders = [
    { id: 'fld_root', name: 'Akt 1', parentId: '', open: true },
    { id: 'fld_sub', name: 'Dungeons', parentId: 'fld_root', open: true },
    { id: 'fld_unused', name: 'Unbenutzt', parentId: '', open: true }
  ];
  const srcMaps = [
    {
      id: 'map_a',
      name: 'Taverne',
      folderId: 'fld_root',
      thumbId: 'im_thumb1',
      settings: { gridOn: true, cols: 30, rows: 20, bgImageId: 'im_bg1', fowMode: 'dynamic', fowDimOpacity: 0.65 },
      fow: { baseCovered: true, resetSeq: 2, ops: [{ id: 'f1', op: 'reveal', kind: 'rect', x: 10, y: 10, w: 200, h: 200, at: 1 }], walls: [{ id: 'w1', points: [[0, 0], [320, 0]], closed: false, color: '#f97316' }] },
      play: { tokens: [{ id: 't1', x: 64, y: 64, label: 'Wirt', imgId: 'im_shared_tok', auraOn: true, auraRadius: 3, auraColor: '#38bdf8' }], strokes: [], images: [], shapes: [], texts: [] },
      map: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
      gm: { tokens: [{ id: 'tgm1', x: 128, y: 128, label: 'Geheimtür', imgId: 'im_shared_tok' }], strokes: [], images: [], shapes: [], texts: [] }
    },
    {
      id: 'map_b',
      name: 'Krypta',
      folderId: 'fld_sub',
      thumbId: 'im_shared_tok',
      settings: { gridOn: true, cols: 40, rows: 32, bgImageId: '', fowMode: 'static', fowDimOpacity: 0.7 },
      fow: { baseCovered: true, resetSeq: 0, ops: [], walls: [] },
      play: { tokens: [{ id: 't2', x: 100, y: 100, label: 'Skelett', imgId: 'im_shared_tok' }], strokes: [], images: [], shapes: [], texts: [] },
      map: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
      gm: { tokens: [], strokes: [], images: [], shapes: [], texts: [] }
    }
  ];
  const imagesById = new Map([
    ['im_thumb1', tinyPng],
    ['im_bg1', tinyGif],
    ['im_shared_tok', tinyPng],
    ['im_unrelated_gallery', tinyGif]
  ]);
  assert.deepEqual(collectMapOwnImgIds(srcMaps[0], srcMaps[0].gm, srcMaps[0]).sort(), ['im_bg1', 'im_shared_tok', 'im_thumb1']);

  const bundle = buildMapBundlePayload({ maps: srcMaps, allFolders, imagesById, campaignName: 'Scherbensturm' });
  assert.equal(bundle.v, 2);
  assert.equal(bundle.kind, 'scherbensturm-map-bundle');
  assert.equal(bundle.maps.length, 2);
  assert.equal(bundle.mapFolders.length, 2, 'Nur referenzierte Ordner inkl. Elternordner exportiert');
  assert.equal(bundle.images.im_unrelated_gallery, undefined, 'Unbenutzte Galeriebilder werden nicht mitgeschleppt');
  assert.ok(bundle.images.im_thumb1 && bundle.images.im_bg1 && bundle.images.im_shared_tok, 'Alle Kartenbilder inkl. Thumbnails im Bundle');

  // 2. Parsing von Bundle, Einzelkarte & Ablehnung fremder JSONs
  const parsedBundle = parseMapImportPayload(bundle, 'Scherbensturm_2_Karten.karten-paket.json');
  assert.equal(parsedBundle.ok, true);
  assert.equal(parsedBundle.isBundle, true);
  assert.equal(parsedBundle.items.length, 2);
  assert.equal(parsedBundle.items[1].folderPath, 'Akt 1 › Dungeons');
  assert.equal(parsedBundle.items[0].stats.walls, 1);
  assert.equal(parsedBundle.items[0].stats.tokens, 2);

  const parsedSingle = parseMapImportPayload({ v: 1, name: 'Einzelkarte', thumbId: 'im_thumb1', settings: srcMaps[0].settings, fow: srcMaps[0].fow, play: srcMaps[0].play, map: srcMaps[0].map, gm: srcMaps[0].gm, images: { im_thumb1: tinyPng, im_bg1: tinyGif, im_shared_tok: tinyPng } }, 'einzel.karte.json');
  assert.equal(parsedSingle.ok, true);
  assert.equal(parsedSingle.items.length, 1);
  assert.equal(parsedSingle.items[0].thumbId, 'im_thumb1');
  assert.equal(parseMapImportPayload({ profile: { name: 'Held' }, attributes: {} }).ok, false, 'Charakterbogen wird im Karten-Import abgewiesen');

  // 3. Ordner-Merge beim Re-Import ohne Duplikate
  let fSeq = 1;
  const plan1 = planImportFolders([{ id: 'ex_1', name: 'Akt 1', parentId: '', open: true }], parsedBundle.folders, () => `mfld_new_${fSeq++}`);
  assert.equal(plan1.folderIdMap.get('fld_root'), 'ex_1', 'Bestehender Ordner „Akt 1“ wird wiederverwendet');
  assert.equal(plan1.createdCount, 1, 'Nur fehlender Unterordner „Dungeons“ wird angelegt');
  const newSubId = plan1.folderIdMap.get('fld_sub');
  assert.equal(plan1.nextFolders.find((f) => f.id === newSubId)?.parentId, 'ex_1', 'Unterordner hängt korrekt unter bestehendem Elternordner');

  // 4. UI-Renderer: Multiselect im Deck & Import-Modal mit „Importieren“ + „Importieren & öffnen“
  const deckHtml = deckMarkup({
    gm: true,
    esc: (s) => String(s ?? ''),
    maps: srcMaps,
    allFolders,
    folderTree: [],
    rootCount: 0,
    totalCount: 2,
    selectedFolder: '__all__',
    breadcrumbs: [{ id: '__all__', label: 'Alle Karten' }],
    mapId: 'map_a',
    activeMapId: 'map_a',
    image: () => '',
    players: [],
    badges: {},
    selectMode: true,
    selectedIds: new Set(['map_a', 'map_b'])
  });
  assert.ok(deckHtml.includes('data-map="deck-select-all"') && deckHtml.includes('data-map="deck-export-selected"') && deckHtml.includes('2 / 2 ausgewählt'), 'Deck rendert Multiselect-Leiste & Export-Button');
  assert.ok(deckHtml.includes('data-map="deck-toggle-sel"') && deckHtml.includes('map-deck-chk on'), 'Karten zeigen Checkboxen im Multiselect-Modus');

  const impModalHtml = mapImportModalMarkup({
    esc: (s) => String(s ?? ''),
    items: parsedBundle.items.map((it, i) => ({ ...it, localId: `mi_${i}` })),
    hasExportFolders: true,
    targetFolder: '__keep__',
    folderOptions: []
  });
  assert.ok(impModalHtml.includes('data-map="map-import-run" data-open="0"') && impModalHtml.includes('data-map="map-import-run" data-open="1"'), 'Karten-Import-Modal bietet Importieren und Importieren & öffnen');
  assert.ok(impModalHtml.includes('Ordnerstruktur aus Export beibehalten'), 'Ordnerstruktur-Option sichtbar');

  // 5. Echter Backend-Roundtrip gegen maps.mjs (skipGallery upload + createMap mit thumbId + importScene mit FoW/Wänden/GM)
  globalThis.__MOCK_STORES__ = new Map();
  const cookieFor26 = seedAuthAndCookies(['gm_bulk', 'player1']);
  const charsStore = new Map();
  const mapsStore = new Map();
  globalThis.__MOCK_STORES__.set('scherbensturm-chars', charsStore);
  globalThis.__MOCK_STORES__.set('scherbensturm-maps', mapsStore);
  charsStore.set('_lobby_meta_registry_', {
    charId: '_lobby_meta_registry_',
    profile: { name: '__REGISTRY__' },
    registry: {
      adminHash: 'adm_26',
      gmUsers: ['gm_bulk'],
      campaigns: [{ id: 'camp_m26', name: 'Map26', gmUsers: ['gm_bulk'], allowedUsers: ['player1'] }],
      charCampaigns: {},
      claims: {},
      enemyMeta: {}
    }
  });
  const gmCookie = cookieFor26('gm_bulk');
  const callMaps = async (body) => {
    const res = await mapsMod.default({
      method: 'POST',
      url: 'https://beta.rollenspielassistent.de/.netlify/functions/maps',
      headers: new Headers({ Origin: 'https://beta.rollenspielassistent.de', Cookie: gmCookie, 'Content-Type': 'application/json' }),
      async json() { return { campId: 'camp_m26', ...body }; }
    });
    return { status: res.status, data: await res.json() };
  };

  const up1 = await callMaps({ action: 'upload', imgId: 'im_reimp1', dataUrl: tinyPng, skipGallery: true });
  assert.equal(up1.status, 200);
  assert.equal(up1.data.ok, true);
  assert.equal(up1.data.imgId, 'im_reimp1');
  const cr1 = await callMaps({ action: 'mutate', op: { kind: 'createMap', id: 'map_reimp1', name: 'Taverne Reimport', thumbId: 'im_reimp1' } });
  assert.equal(cr1.status, 200);
  assert.equal(cr1.data.index.maps[0].thumbId, 'im_reimp1', 'createMap übernimmt thumbId atomar');
  const imp1 = await callMaps({ action: 'mutate', mapId: 'map_reimp1', op: { kind: 'importScene', layer: 'play', settings: { ...srcMaps[0].settings, bgImageId: 'im_reimp1' }, fow: srcMaps[0].fow, play: srcMaps[0].play, map: srcMaps[0].map, gm: srcMaps[0].gm } });
  assert.equal(imp1.status, 200);
  assert.equal(imp1.data.scene.settings.bgImageId, 'im_reimp1');
  assert.equal(imp1.data.scene.fow.walls.length, 1, 'FoW-Wände nach Re-Import vorhanden');
  assert.equal(imp1.data.gm.tokens.length, 1, 'GM-Ebene nach Re-Import vollständig vorhanden');

  passed++;
  console.log('✓ Test #26: Kampagnenkarten Multiselect, Bulk-Export & Bulk-Import inkl. Ordner, Bilder, FoW & GM-Ebene');
})();

// ============================================================
// TEST #27: Watch-Stream Crash- & Rejoin-Stabilität (Server + Client)
// ============================================================
await (async () => {
  const mapsMod = await import('../netlify/functions/maps.mjs');
  globalThis.__MOCK_STORES__ = new Map();
  const cookieOf = seedAuthAndCookies(['sl_user', 'spieler1']);
  const charsStore = new Map();
  const mapsStore = new Map();
  globalThis.__MOCK_STORES__.set('scherbensturm-chars', charsStore);
  globalThis.__MOCK_STORES__.set('scherbensturm-maps', mapsStore);
  charsStore.set('_lobby_meta_registry_', {
    charId: '_lobby_meta_registry_',
    profile: { name: '__REGISTRY__' },
    registry: {
      adminHash: 'adm_27',
      gmUsers: ['sl_user'],
      campaigns: [{ id: 'camp_w27', name: 'Watch27', gmUsers: ['sl_user'], allowedUsers: ['spieler1'] }],
      charCampaigns: {},
      claims: {},
      enemyMeta: {}
    }
  });
  const callWatch = async (user, body) => {
    const res = await mapsMod.default({
      method: 'POST',
      url: 'https://beta.rollenspielassistent.de/.netlify/functions/maps',
      headers: new Headers({ Origin: 'https://beta.rollenspielassistent.de', Cookie: cookieOf(user), 'Content-Type': 'application/json' }),
      async json() { return { action: 'watch', campId: 'camp_w27', ...body }; }
    });
    return { status: res.status, data: await res.json() };
  };

  // 1. SL startet Video & Spieler tritt bei
  await callWatch('sl_user', { op: 'join', tabId: 'tab_sl_1', winOpen: true });
  await callWatch('spieler1', { op: 'join', tabId: 'tab_p1_1', winOpen: true });
  const started = await callWatch('sl_user', { op: 'playUrl', tabId: 'tab_sl_1', videoId: 'dQw4w9WgXcQ', title: 'Tavernenmusik', joined: true });
  assert.equal(started.status, 200);
  assert.equal(started.data.watch.playing, true);
  const startAnchor = started.data.watch.anchorServerMs;
  const startBase = started.data.watch.baseTimeSec;

  // 2. SL crasht (unload leave) während Spieler noch da ist -> Stream läuft weiter!
  const slUnload = await callWatch('sl_user', { op: 'leave', reason: 'unload', tabId: 'tab_sl_1' });
  assert.equal(slUnload.data.watch.playing, true, 'Stream läuft weiter wenn SL crasht und Spieler noch zuhört');
  assert.equal(slUnload.data.watch.listeners.length, 1);

  // 3. SL joined mit neuem Tab wieder -> Stream wird NICHT gestoppt/pausiert/zurückgesetzt!
  const slRejoin = await callWatch('sl_user', { op: 'join', tabId: 'tab_sl_2', winOpen: true });
  assert.equal(slRejoin.data.watch.playing, true, 'SL-Rejoin hält Stream am Laufen');
  assert.equal(slRejoin.data.watch.anchorServerMs, startAnchor, 'SL-Rejoin setzt Video-Zeitanker nicht zurück');
  assert.equal(slRejoin.data.watch.baseTimeSec, startBase, 'SL-Rejoin setzt Video-Startposition nicht zurück');

  // 4. Beide crashen (unload) -> Stream läuft in 5-Min.-Karenzzeit weiter!
  await callWatch('spieler1', { op: 'leave', reason: 'unload', tabId: 'tab_p1_1' });
  const emptyJustNow = await callWatch('sl_user', { op: 'leave', reason: 'unload', tabId: 'tab_sl_2' });
  assert.equal(emptyJustNow.data.watch.playing, true, 'Sofort nach Crash des letzten Teilnehmers bleibt Stream in Karenzzeit aktiv');
  assert.ok(emptyJustNow.data.watch.emptySinceMs > 0, 'emptySinceMs wird für Karenzzeit gespeichert');

  // 5. SL lädt Seite neu (op: load) + joint 2 Min. später -> Stream läuft immer noch nahtlos weiter!
  const rawDoc = mapsStore.get('_mapwatch_camp_w27');
  rawDoc.emptySinceMs = Date.now() - (2 * 60 * 1000);
  mapsStore.set('_mapwatch_camp_w27', rawDoc);
  const after2mLoad = await callWatch('sl_user', { op: 'load', tabId: 'tab_sl_3' });
  assert.equal(after2mLoad.data.watch.playing, true, 'Nach 2 Min. Crash-Neustart läuft Stream bei op:load noch weiter');
  const after2mJoin = await callWatch('sl_user', { op: 'join', tabId: 'tab_sl_3', winOpen: true });
  assert.equal(after2mJoin.data.watch.playing, true, 'Nach Rejoin läuft Stream weiter');
  assert.equal(after2mJoin.data.watch.emptySinceMs, 0, 'emptySinceMs wird nach Rejoin zurückgesetzt');

  // 6. Hintergrund-Tab-Throttling (90s ohne Ping) -> Listener bleibt innerhalb 180s TTL aktiv!
  const docBg = mapsStore.get('_mapwatch_camp_w27');
  docBg.listeners.sl_user.at = Date.now() - 90000;
  docBg.listeners.sl_user.tabs.tab_sl_3.at = Date.now() - 90000;
  mapsStore.set('_mapwatch_camp_w27', docBg);
  const bgCheck = await callWatch('spieler1', { op: 'load', tabId: 'tab_p1_2' });
  assert.equal(bgCheck.data.watch.listeners.length, 1, 'Listener überlebt 90s Hintergrund-Tab-Throttling');
  assert.equal(bgCheck.data.watch.playing, true);

  // 7. Dauerhaft leer (> 5 Min.) -> automatische Abschaltfunktion greift weiterhin zuverlässig!
  await callWatch('sl_user', { op: 'leave', reason: 'explicit', tabId: 'tab_sl_3' });
  const docEmptyLong = mapsStore.get('_mapwatch_camp_w27');
  docEmptyLong.emptySinceMs = Date.now() - (6 * 60 * 1000);
  mapsStore.set('_mapwatch_camp_w27', docEmptyLong);
  const autoPaused = await callWatch('sl_user', { op: 'load', tabId: 'tab_sl_4' });
  assert.equal(autoPaused.data.watch.playing, false, 'Nach >5 Min. ohne Teilnehmer greift Auto-Pause');
  assert.equal(autoPaused.data.watch.autoPausedReason, 'empty');

  // 8. Client-Source-Guard: handleYtStateChange darf niemals automatisch cmd:'pause' an den Server senden
  const watchSrc = readFileSync(new URL('../js/map-watch.js', import.meta.url), 'utf8');
  const stateFnMatch = watchSrc.match(/function handleYtStateChange\([\s\S]*?\n\}/);
  assert.ok(stateFnMatch, 'handleYtStateChange existiert in map-watch.js');
  assert.equal(stateFnMatch[0].includes("cmd: 'pause'"), false, 'handleYtStateChange darf bei iFrame-PAUSED niemals Server-Pause auslösen');
  assert.equal(stateFnMatch[0].includes("cmd: 'play'"), false, 'handleYtStateChange darf bei iFrame-PLAYING niemals Server-Play auslösen');

  passed++;
  console.log('✓ Test #27: Watch-Stream Crash- & Rejoin-Stabilität (Grace-Period, Background-TTL & Client-Pause-Schutz)');
})();

// 28. Direkt-Export für Charaktere & NSCs im ⋮-Menü (ohne Bogen öffnen)
await (async () => {
  const { buildCharacterExportFilename, exportCloudCharacterJson } = await import('../js/cloud.js');
  const { openLobbyCharMenu, openLobbyEnemyMenu } = await import('../js/lobby.js');

  // 1. Dateinamen-Bildung
  assert.equal(
    buildCharacterExportFilename({ profile: { name: 'Arin der Große' }, progression: { level: 5 } }),
    'Arin_der_Große_Stufe5.json'
  );
  assert.equal(
    buildCharacterExportFilename({ sheetType: 'enemy', profile: { name: 'Stadtwache #1!' }, progression: { level: 2 } }),
    'Stadtwache__1_Stufe2.json'
  );
  assert.equal(
    buildCharacterExportFilename({ sheetType: 'enemy', profile: { name: '' }, progression: {} }),
    'Scherbensturm_NSC_Stufe1.json'
  );
  assert.equal(
    buildCharacterExportFilename({ profile: { name: '   ' } }, { name: 'Fallback Held', level: 3 }),
    'Fallback_Held_Stufe3.json'
  );

  // 2. ⋮-Menü für Charaktere & NSCs enthält direkte Export-Option
  let capturedCtxHtml = '';
  const origGetById = globalThis.document.getElementById;
  const origWinScrollX = globalThis.window.scrollX;
  const origWinScrollY = globalThis.window.scrollY;
  const origInnerW = globalThis.window.innerWidth;
  const origMatchMedia = globalThis.window.matchMedia;
  const origScrollTo = globalThis.window.scrollTo;
  const origBodyStyle = globalThis.document.body.style;
  globalThis.window.scrollX = 0;
  globalThis.window.scrollY = 0;
  globalThis.window.innerWidth = 1280;
  globalThis.window.matchMedia = () => ({ matches: false });
  globalThis.window.scrollTo = () => {};
  globalThis.document.body.style = { overflow: '' };
  const ctxMount = {
    set innerHTML(v) { capturedCtxHtml = String(v || ''); },
    get innerHTML() { return capturedCtxHtml; }
  };
  globalThis.document.getElementById = (id) => (id === 'ctxMenuMount' ? ctxMount : origGetById(id));

  CLOUD.currentUser = 'sl_user';
  CLOUD.isAdmin = false;
  CLOUD.viewingRemote = false;
  CLOUD.registry = {
    claims: { char_exp_1: 'spieler1', npc_exp_1: 'sl_user' },
    users: { sl_user: {}, spieler1: {} },
    gmUsers: ['sl_user'],
    charCampaigns: { char_exp_1: 'camp_exp' },
    charLobby: {},
    charStats: {},
    enemyMeta: {
      npc_exp_1: normalizeEnemyMeta({ isEnemy: true, campaignIds: ['camp_exp'], category: 'Wache' })
    },
    campaigns: [
      { id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false },
      { id: 'camp_exp', name: 'Export-Test', allowedUsers: ['spieler1'], gmUsers: ['sl_user'], archived: false }
    ]
  };
  CLOUD.list = [
    { id: 'char_exp_1', name: 'Lyra', level: 4, owner: 'spieler1', campaignId: 'camp_exp', sheetType: 'character' },
    { id: 'npc_exp_1', name: 'Torwache', level: 2, owner: 'sl_user', sheetType: 'enemy' }
  ];

  openLobbyCharMenu(null, 'char_exp_1', true);
  assert.ok(capturedCtxHtml.includes('data-action="export-cloud-char"'), 'Charakter-⋮-Menü enthält export-cloud-char');
  assert.ok(capturedCtxHtml.includes('data-id="char_exp_1"'), 'Charakter-⋮-Menü übergibt Charakter-ID');
  assert.ok(capturedCtxHtml.includes('>Export<'), 'Charakter-⋮-Menü zeigt Label „Export“');

  capturedCtxHtml = '';
  openLobbyEnemyMenu(null, 'npc_exp_1', 'camp_exp', true);
  assert.ok(capturedCtxHtml.includes('data-action="export-cloud-char"'), 'NSC-⋮-Menü enthält export-cloud-char');
  assert.ok(capturedCtxHtml.includes('data-id="npc_exp_1"'), 'NSC-⋮-Menü übergibt NSC-ID');
  assert.ok(capturedCtxHtml.includes('>Export<'), 'NSC-⋮-Menü zeigt Label „Export“');

  // 3. exportCloudCharacterJson lädt Bogen aus Cloud & löst JSON-Download aus
  const downloads = [];
  const origFetch = globalThis.fetch;
  const origCreateEl = globalThis.document.createElement;
  const origBodyAppend = globalThis.document.body.appendChild;
  const origCreateObjUrl = URL.createObjectURL;
  const origRevokeObjUrl = URL.revokeObjectURL;
  const blobPayloads = new Map();
  let blobSeq = 0;

  URL.createObjectURL = (blob) => {
    const key = `blob:test-${++blobSeq}`;
    blobPayloads.set(key, blob);
    return key;
  };
  URL.revokeObjectURL = () => {};
  globalThis.document.body.appendChild = () => {};
  globalThis.document.createElement = (tag) => {
    if (tag === 'a') {
      const a = {
        href: '',
        download: '',
        click() { downloads.push({ href: this.href, download: this.download }); },
        remove() {}
      };
      return a;
    }
    return makeEl();
  };

  const remoteChar = {
    ...defaultState(),
    charId: 'char_exp_1',
    owner: 'spieler1',
    campaignId: 'camp_exp',
    sheetType: 'character',
    profile: { ...defaultState().profile, name: 'Lyra Mondschein' },
    progression: { ...defaultState().progression, level: 4 },
    _trashed: false,
    _trashedBy: 'cleanup'
  };
  const remoteNpc = {
    ...defaultState(),
    charId: 'npc_exp_1',
    owner: 'sl_user',
    sheetType: 'enemy',
    enemyMeta: normalizeEnemyMeta({ isEnemy: true, campaignIds: ['camp_exp'] }),
    profile: { ...defaultState().profile, name: 'Torwache Nord' },
    progression: { ...defaultState().progression, level: 2 }
  };
  globalThis.fetch = async (url) => {
    const u = String(url || '');
    if (u.includes('id=char_exp_1')) {
      return { ok: true, status: 200, async json() { return structuredClone(remoteChar); } };
    }
    if (u.includes('id=npc_exp_1')) {
      return { ok: true, status: 200, async json() { return structuredClone(remoteNpc); } };
    }
    return { ok: false, status: 404, async json() { return { error: 'Not found' }; } };
  };

  try {
    UI.sheetLoaded = false;
    const okChar = await exportCloudCharacterJson('char_exp_1');
    assert.equal(okChar, true, 'Charakter-Direktexport aus Lobby erfolgreich');
    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].download, 'Lyra_Mondschein_Stufe4.json');
    const charJson = JSON.parse(await blobPayloads.get(downloads[0].href).text());
    assert.equal(charJson._trashed, undefined, 'Transientes _trashed-Feld wird nicht exportiert');
    assert.equal(stateMod.validateImportedCharacterJson(charJson).ok, true, 'Exportierte Charakter-JSON ist gültig für Import');

    const okNpcGm = await exportCloudCharacterJson('npc_exp_1');
    assert.equal(okNpcGm, true, 'Spielleitung darf NSC direkt exportieren');
    assert.equal(downloads.length, 2);
    assert.equal(downloads[1].download, 'Torwache_Nord_Stufe2.json');
    const npcJson = JSON.parse(await blobPayloads.get(downloads[1].href).text());
    assert.equal(stateMod.validateImportedCharacterJson(npcJson).preview.wasEnemy, true, 'NSC-Export behält sheetType enemy');

    // Unberechtigter Spieler darf NSC nicht exportieren
    CLOUD.currentUser = 'spieler1';
    const deniedNpc = await exportCloudCharacterJson('npc_exp_1');
    assert.equal(deniedNpc, false, 'Spieler ohne SL-Recht darf NSC nicht exportieren');
    assert.equal(downloads.length, 2, 'Kein Download bei verweigertem NSC-Export');

    // Offener Bogen nutzt direkt den aktuellen lokalen Zustand S ohne Cloud-Fetch
    CLOUD.currentUser = 'spieler1';
    UI.sheetLoaded = true;
    const liveSheet = { ...defaultState(), charId: 'char_exp_1', profile: { ...defaultState().profile, name: 'Lyra Live' }, progression: { ...defaultState().progression, level: 6 } };
    setS(liveSheet);
    let fetchedDuringLive = false;
    globalThis.fetch = async () => { fetchedDuringLive = true; throw new Error('Should not fetch'); };
    const okLive = await exportCloudCharacterJson('char_exp_1');
    assert.equal(okLive, true, 'Geöffneter Bogen wird direkt aus S exportiert');
    assert.equal(fetchedDuringLive, false, 'Kein unnötiger Cloud-Abruf für bereits geöffneten Bogen');
    assert.equal(downloads[2].download, 'Lyra_Live_Stufe6.json');
  } finally {
    globalThis.fetch = origFetch;
    globalThis.document.createElement = origCreateEl;
    globalThis.document.body.appendChild = origBodyAppend;
    globalThis.document.getElementById = origGetById;
    globalThis.window.scrollX = origWinScrollX;
    globalThis.window.scrollY = origWinScrollY;
    globalThis.window.innerWidth = origInnerW;
    globalThis.window.matchMedia = origMatchMedia;
    globalThis.window.scrollTo = origScrollTo;
    globalThis.document.body.style = origBodyStyle;
    URL.createObjectURL = origCreateObjUrl;
    URL.revokeObjectURL = origRevokeObjUrl;
  }

  // 4. Verdrahtung in js/app.js prüfen
  const appSrc = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.ok(appSrc.includes("case 'export-cloud-char': exportCloudCharacterJson(el.dataset.id);"), 'app.js verdrahtet export-cloud-char');
  assert.ok(appSrc.includes("'export-cloud-char'"), 'app.js erlaubt export-cloud-char auch in READONLY_SHEET_ACTIONS');

  passed++;
  console.log('✓ Test #28: Direkt-Export für Charaktere & NSCs im ⋮-Menü (Dateiname, Cloud-Abruf, Rechte & Import-Kompatibilität)');
})();

// 29. Karten-Import bei leerer Kampagne & Thumbnail-Erhalt bei Export/Import (v1, v2, Legacy-Live & Backend-Roundtrip)
await (async () => {
  const { parseMapImportPayload, buildMapBundlePayload } = await import('../js/map-face.js');
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const tinyGif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  // 1. Legacy v1-Export ohne thumbId (z. B. alte Live-Version) mit genau einem unreferenzierten Thumbnail-Bild
  const legacyLive = parseMapImportPayload({
    v: 1,
    name: 'Hafenstadt',
    settings: { gridOn: true, cols: 30, rows: 20, bgImageId: 'im_bg' },
    play: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
    map: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
    gm: null,
    images: { im_bg: tinyGif, im_old_thumb: tinyPng }
  }, 'hafenstadt.karte.json');
  assert.equal(legacyLive.ok, true);
  assert.equal(legacyLive.items[0].thumbId, 'im_old_thumb', 'Legacy-v1 ohne thumbId erkennt eindeutiges Thumbnail-Bild automatisch');
  assert.equal(legacyLive.items[0].images.im_old_thumb, tinyPng);

  // 2. Legacy v1-Export mit mehreren unreferenzierten Bildern (z. B. Galerie) darf nicht blind raten
  const legacyAmbiguous = parseMapImportPayload({
    v: 1,
    name: 'Galerie-Karte',
    settings: { gridOn: true, cols: 20, rows: 20, bgImageId: 'im_bg' },
    play: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
    map: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
    images: { im_bg: tinyGif, im_extra1: tinyPng, im_extra2: tinyPng }
  }, 'galerie.karte.json');
  assert.equal(legacyAmbiguous.ok, true);
  assert.equal(legacyAmbiguous.items[0].thumbId, '', 'Bei mehreren unreferenzierten Bildern wird kein zufälliges Galeriebild als Thumbnail geraten');

  // 3. Explizites leeres thumbId ('') bleibt leer; inline thumbDataUrl funktioniert in v1 & v2
  const explicitEmpty = parseMapImportPayload({
    v: 1,
    name: 'Ohne Thumb',
    thumbId: '',
    settings: { gridOn: true, cols: 20, rows: 20, bgImageId: 'im_bg' },
    play: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
    map: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
    images: { im_bg: tinyGif, im_unused: tinyPng }
  }, 'ohne_thumb.karte.json');
  assert.equal(explicitEmpty.items[0].thumbId, '', 'Explizit leeres thumbId bleibt leer');

  const withInlineThumb = parseMapImportPayload({
    v: 2,
    kind: 'scherbensturm-map-bundle',
    maps: [{
      id: 'm1',
      name: 'Inline Thumb',
      thumbDataUrl: tinyPng,
      settings: { cols: 20, rows: 20 },
      play: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
      map: { tokens: [], strokes: [], images: [], shapes: [], texts: [] }
    }],
    images: {}
  }, 'inline.karten-paket.json');
  assert.equal(withInlineThumb.ok, true);
  assert.ok(withInlineThumb.items[0].thumbId, 'Inline thumbDataUrl wird übernommen');
  assert.equal(withInlineThumb.items[0].images[withInlineThumb.items[0].thumbId], tinyPng);

  // 4. Vollständiger Backend-Roundtrip: Export mit Thumbnail -> Import in komplett LEERE Kampagne -> Reload + Thumbnail-Abruf
  const bundle = buildMapBundlePayload({
    maps: [{
      id: 'map_src_1',
      name: 'Burgruine',
      thumbId: 'im_src_thumb',
      settings: { gridOn: true, cols: 24, rows: 18, bgImageId: 'im_src_bg' },
      play: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
      map: { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
      gm: { tokens: [], strokes: [], images: [], shapes: [], texts: [] }
    }],
    allFolders: [],
    imagesById: new Map([['im_src_thumb', tinyPng], ['im_src_bg', tinyGif]]),
    campaignName: 'Quell-Kampagne'
  });
  const parsed = parseMapImportPayload(bundle, 'burgruine.karten-paket.json');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.items[0].thumbId, 'im_src_thumb');
  assert.equal(parsed.items[0].images.im_src_thumb, tinyPng);

  const mapsMod = await import('../netlify/functions/maps.mjs');
  globalThis.__MOCK_STORES__ = new Map();
  const cookieFor29 = seedAuthAndCookies(['sl_empty', 'spieler29']);
  const charsStore = new Map();
  const mapsStore = new Map();
  globalThis.__MOCK_STORES__.set('scherbensturm-chars', charsStore);
  globalThis.__MOCK_STORES__.set('scherbensturm-maps', mapsStore);
  charsStore.set('_lobby_meta_registry_', {
    charId: '_lobby_meta_registry_',
    profile: { name: '__REGISTRY__' },
    registry: {
      adminHash: 'adm_29',
      gmUsers: ['sl_empty'],
      campaigns: [{ id: 'camp_empty_29', name: 'Leere Kampagne', gmUsers: ['sl_empty'], allowedUsers: ['spieler29'] }],
      charCampaigns: {},
      claims: {},
      enemyMeta: {}
    }
  });
  const callEmptyCamp = async (body) => {
    const res = await mapsMod.default({
      method: 'POST',
      url: 'https://beta.rollenspielassistent.de/.netlify/functions/maps',
      headers: new Headers({
        Origin: 'https://beta.rollenspielassistent.de',
        Cookie: cookieFor29('sl_empty'),
        'Content-Type': 'application/json'
      }),
      async json() { return { campId: 'camp_empty_29', ...body }; }
    });
    return { status: res.status, data: await res.json() };
  };

  // Ausgangszustand: komplett leere Kampagne (0 Karten)
  const initialLoad = await callEmptyCamp({ action: 'load', mapId: '' });
  assert.equal(initialLoad.status, 200);
  assert.equal(initialLoad.data.scene, null);
  assert.equal(initialLoad.data.index.maps.length, 0);

  // Import: Thumbnail + BG hochladen, Karte anlegen, Szene importieren
  const upThumb = await callEmptyCamp({ action: 'upload', imgId: 'im_new_thumb_29', dataUrl: tinyPng, skipGallery: true });
  const upBg = await callEmptyCamp({ action: 'upload', imgId: 'im_new_bg_29', dataUrl: tinyGif, skipGallery: true });
  assert.equal(upThumb.data.ok, true);
  assert.equal(upBg.data.ok, true);
  const created = await callEmptyCamp({
    action: 'mutate',
    mapId: '',
    baseRev: initialLoad.data.index.rev,
    op: { kind: 'createMap', id: 'map_imp_29', name: 'Burgruine', folderId: '', thumbId: upThumb.data.imgId }
  });
  assert.equal(created.status, 200);
  assert.equal(created.data.index.maps[0].thumbId, 'im_new_thumb_29', 'Thumbnail-ID nach Import in leere Kampagne gespeichert');

  const importedScene = await callEmptyCamp({
    action: 'mutate',
    mapId: 'map_imp_29',
    op: {
      kind: 'importScene',
      layer: 'play',
      settings: { ...parsed.items[0].settings, bgImageId: upBg.data.imgId },
      fow: null,
      play: parsed.items[0].play,
      map: parsed.items[0].map,
      gm: parsed.items[0].gm
    }
  });
  assert.equal(importedScene.status, 200);
  assert.equal(importedScene.data.index.maps[0].thumbId, 'im_new_thumb_29', 'importScene erhält thumbId unverändert');

  // Simulierter Seiten-Reload: load + images-Batch laden das Thumbnail zuverlässig nach
  const reloaded = await callEmptyCamp({ action: 'load', mapId: 'map_imp_29' });
  assert.equal(reloaded.data.index.maps[0].thumbId, 'im_new_thumb_29');
  const thumbFetch = await callEmptyCamp({ action: 'images', mapId: 'map_imp_29', imgIds: ['im_new_thumb_29', 'im_new_bg_29'] });
  assert.equal(thumbFetch.status, 200);
  assert.equal(thumbFetch.data.images.im_new_thumb_29?.dataUrl, tinyPng, 'Thumbnail-Bilddaten sind nach Reload über images-Batch abrufbar');
  assert.equal(thumbFetch.data.images.im_new_bg_29?.dataUrl, tinyGif);

  // 5. Client-Source-Guards: Leere Kampagne rendert Import-Dialog, File-Input & Import-Button; paint() erhält offenes Modal
  const mapSrc = readFileSync(new URL('../js/map.js', import.meta.url), 'utf8');
  const emptyBranchMatch = mapSrc.match(/function shellHtml\(\)\s*\{\s*if \(!M\.scene\)\s*\{[\s\S]*?\n  \}/);
  assert.ok(emptyBranchMatch, 'shellHtml !M.scene Zweig existiert');
  assert.ok(emptyBranchMatch[0].includes('id="mapImportDlg"'), 'Leere Kampagne rendert #mapImportDlg');
  assert.ok(emptyBranchMatch[0].includes('id="mapImport"'), 'Leere Kampagne rendert #mapImport File-Input');
  assert.ok(emptyBranchMatch[0].includes('data-map="deck-import-open"'), 'Leere Kampagne bietet direkten Import-Button');
  assert.ok(mapSrc.includes("const hasShell = Boolean(M.scene ? $('mapStage') : mount.querySelector('.map-empty'))"), 'paint() zerstört Leerzustand nicht mehr bei jedem Refresh');
  assert.ok(mapSrc.includes("if (!createdEntry || createdEntry.thumbId !== newThumbId)"), 'runMapImport sichert thumbId per setMapThumb-Fallback ab');
  assert.ok(mapSrc.includes('async function findOfflineImageUrl('), 'Offline-Editor sucht Thumbnails über alle Kartenpakete hinweg');

  passed++;
  console.log('✓ Test #29: Karten-Import bei leerer Kampagne & Thumbnail-Erhalt bei Export/Import (Legacy-v1, v2, Offline & Reload)');
})();

await (async () => {
  const calcMod = await import('../js/calc.js');
  const modalsMod = await import('../js/modals.js');
  const { performSimpleRest, performFullRest } = calcMod;
  const { renderRestAssistModalHtml } = modalsMod;
  const { getPwMainArts, isReservedPwTerm } = stateMod;

  // 1. Keine Ruheaktionen-Exporte mehr in calc.js oder state.js
  for (const removedFn of ['ensureRestActions', 'isRestActionItem', 'isPureRestActionItem', 'getRestActionItems', 'resetRestActionsFor', 'consumeRestAction']) {
    assert.equal(removedFn in calcMod, false, `calc.js exportiert ${removedFn} nicht mehr`);
  }
  for (const removedFn of ['makeDefaultRestActions', 'normRestActions']) {
    assert.equal(removedFn in stateMod, false, `state.js exportiert ${removedFn} nicht mehr`);
  }
  assert.equal('restActions' in defaultState(), false, 'defaultState() enthält kein restActions-Feld mehr');
  assert.equal(isReservedPwTerm('Ruheaktion'), true, 'Ruheaktion bleibt reserviert, damit es nicht als Custom-Tag migriert wird');

  // 2. Abwärtskompatibilität: Alte Bögen mit restActions & Ruheaktion-Kräften laden fehlerfrei und bereinigen still
  const legacyRaw = {
    ...defaultState(),
    charId: 'ch_legacy_ra_30',
    profile: { name: 'Altcharakter', ancestry: '', concept: '', avatar: '' },
    restActions: { remaining: 1, max: 1, mode: 'rest', pauseLimit: 0, restLimit: 1, usedLog: [{ name: 'Lagerfeuer' }] },
    powers: [
      { id: 'pw_1', name: 'Nur Ruheaktion', arts: ['Ruheaktion'], actionSubs: ['Ruheaktion'], tags: ['Ruheaktion', 'Zauber'] },
      { id: 'pw_2', name: 'Hybrid', arts: ['Ruheaktion', 'Hauptaktion'], actionSubs: ['Reaktion', 'Ruheaktion'], tags: ['Unterstützung'] },
      { id: 'pw_3', name: 'Legacy-Art', art: 'Ruheaktion', subcats: ['Ruheaktion', 'Zauber'] }
    ],
    augments: [
      { id: 'aug_1', name: 'Alt-Augment', art: 'Ruheaktion', actionSubs: ['Ruheaktion'], tags: ['Ruheaktion'] }
    ]
  };
  mergeLoaded(legacyRaw);
  const loaded = stateMod.S;
  const loadedForeign = normalizeForeignSheet(legacyRaw);
  assert.equal('restActions' in loaded, false, 'Altes restActions-Feld wird beim Laden sauber entfernt');
  assert.equal('restActions' in loadedForeign, false, 'Altes restActions-Feld wird auch bei normalizeForeignSheet sauber entfernt');
  const pw1 = loaded.powers.find((p) => p.id === 'pw_1');
  const pw2 = loaded.powers.find((p) => p.id === 'pw_2');
  const pw3 = loaded.powers.find((p) => p.id === 'pw_3');
  const aug1 = loaded.augments.find((a) => a.id === 'aug_1');
  assert.deepEqual(pw1.arts, [], 'Reine Ruheaktion-Kraft hat leeres arts-Array');
  assert.equal(pw1.art, '', 'Reine Ruheaktion-Kraft hat leeres art-Feld');
  assert.deepEqual(pw1.actionSubs, [], 'Ruheaktion wird aus actionSubs entfernt');
  assert.deepEqual(pw1.tags, ['Zauber'], 'Ruheaktion wird nicht als Tag übernommen, reguläre Tags bleiben erhalten');
  assert.deepEqual(pw2.arts, ['Hauptaktion'], 'Hybrid-Kraft behält Hauptaktion und entfernt Ruheaktion');
  assert.deepEqual(pw2.actionSubs, ['Reaktion'], 'Hybrid-Kraft behält Reaktion');
  assert.deepEqual(pw3.arts, [], 'Legacy art: Ruheaktion wird bereinigt');
  assert.equal(pw3.art, '', 'Legacy art: Ruheaktion bleibt nicht als custom art stehen');
  assert.deepEqual(pw3.tags, ['Zauber'], 'Legacy subcats behalten reguläre Tags');
  assert.deepEqual(aug1.arts, [], 'Legacy Augment mit Ruheaktion wird bereinigt');
  assert.deepEqual(getPwMainArts({ art: 'Ruheaktion' }), [], 'getPwMainArts filtert direkt übergebene Legacy-Ruheaktion');

  // 3. Pause & Erholsame Rast funktionieren sauber ohne Ruheaktionen-Texte oder -State
  stateMod.S.secondary.apCurrent = 0;
  stateMod.S.secondary.mapCurrent = 0;
  stateMod.S.secondary.lpCurrent = 2;
  stateMod.S.secondary.mlpCurrent = 2;
  stateMod.S.burned = { ap: 1 };

  performSimpleRest({ silent: true });
  assert.equal(stateMod.S.secondary.apCurrent > 0, true, 'Pause stellt AP wieder her');
  assert.equal(stateMod.S.secondary.mapCurrent > 0, true, 'Pause stellt mAP wieder her');
  assert.equal('restActions' in stateMod.S, false, 'Pause legt kein restActions-Feld an');
  assert.equal(/ruheaktion/i.test(stateMod.S.chronicleLog[0]?.text || ''), false, 'Pause-Log erwähnt keine Ruheaktion');

  performFullRest({ silent: true });
  assert.equal(stateMod.S.secondary.lpCurrent > 2, true, 'Erholsame Rast heilt LP');
  assert.equal(stateMod.S.secondary.mlpCurrent > 2, true, 'Erholsame Rast heilt mLP');
  assert.deepEqual(stateMod.S.burned, {}, 'Erholsame Rast entfernt ausgebrannte Ressourcen');
  assert.equal('restActions' in stateMod.S, false, 'Erholsame Rast legt kein restActions-Feld an');
  assert.equal(/ruheaktion/i.test(stateMod.S.chronicleLog[0]?.text || ''), false, 'Rast-Log erwähnt keine Ruheaktion');

  // 4. Pause-/Rast-Modal enthält keinerlei Ruheaktionen-UI mehr
  UI.restAssist = { kind: 'pause' };
  const pauseHtml = renderRestAssistModalHtml();
  assert.equal(/ruheaktion|rest-assist-step-limit|rest-assist-pick-step|Pause \(1\)|Rast \(3\)/i.test(pauseHtml), false, 'Pause-Modal frei von Ruheaktionen');
  UI.restAssist = { kind: 'rest' };
  const restHtml = renderRestAssistModalHtml();
  assert.equal(/ruheaktion|rest-assist-step-limit|rest-assist-pick-step|Pause \(1\)|Rast \(3\)/i.test(restHtml), false, 'Rast-Modal frei von Ruheaktionen');
  UI.restAssist = null;

  passed++;
  console.log('✓ Test #30: Vollständige Entfernung von Ruheaktionen & Abwärtskompatibilität alter Charakterbögen');
})();

await (async () => {
  const { D, COMBAT } = stateMod;
  const { DICE_DEF } = await import('../js/constants.js');
  const { registerHooks } = await import('../js/ui-hooks.js');
  const cloudMod = await import('../js/cloud.js');
  const diceMod = await import('../js/dice.js');
  const combatMod = await import('../js/combat.js');
  const modalsMod = await import('../js/modals.js');
  const { canUseSecretRolls, isSecretRollActive, publishLiveRoll, revealSecretRoll, fetchForeignCharacterSheet } = cloudMod;
  const { getActiveDiceCampaignId, renderDice, calcThreshold, setDualHandOppField } = diceMod;
  const { initCombatFromDualWieldRoll, calculateCombatDamage, renderCombatDamageBox, resetCombatState } = combatMod;
  const { renderAdminPanelModalHtml } = modalsMod;

  const makeMockMount = () => ({
    innerHTML: '',
    className: '',
    dataset: {},
    childElementCount: 0,
    style: { cssText: '', setProperty: () => {} },
    classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
    querySelector: () => null,
    querySelectorAll: () => []
  });
  const diceMountEl = makeMockMount();
  const diceBackdropEl = makeMockMount();
  const origGetById = globalThis.document.getElementById;
  globalThis.document.getElementById = (id) => {
    if (id === 'diceMount') return diceMountEl;
    if (id === 'diceBackdrop') return diceBackdropEl;
    return origGetById(id);
  };
  registerHooks({
    getActiveDiceCampaignId,
    renderCombatDamageBox,
    initCombatFromDualWieldRoll,
    renderDice,
    renderHeader: () => {},
    renderMain: () => {}
  });
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
  const origMatchMedia = globalThis.window.matchMedia;
  const origInnerW = globalThis.window.innerWidth;
  const origInnerH = globalThis.window.innerHeight;
  const origBodyStyle = globalThis.document.body.style;
  globalThis.document.body.style = origBodyStyle || {};
  globalThis.window.matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} });
  globalThis.window.innerWidth = 1280;
  globalThis.window.innerHeight = 800;

  const resetDiceState = (patch = {}) => {
    Object.keys(D).forEach(k => delete D[k]);
    Object.assign(D, JSON.parse(JSON.stringify(DICE_DEF)), patch);
  };
  const baseCampaigns = () => ([
    { id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false },
    { id: 'campA', name: 'Kampagne A', allowedUsers: ['sl_alice', 'bob'], gmUsers: ['sl_alice'], archived: false },
    { id: 'campB', name: 'Kampagne B', allowedUsers: ['sl_alice', 'bob'], gmUsers: ['sl_carol'], archived: false }
  ]);

  try {
    // ── Test #31: Kampagnen-SL-Geheimwurf & Entfernung aus Admin-Panel ──
    {
      setS(defaultState());
      stateMod.S.charId = 'ch_alice_a';
      CLOUD.registry = {
        claims: {}, users: {}, gmUsers: ['sl_alice', 'sl_carol'],
        charCampaigns: { ch_alice_a: 'campA', ch_alice_b: 'campB', ch_bob_a: 'campA' },
        charLobby: {}, charStats: {}, enemyMeta: {},
        campaigns: baseCampaigns()
      };
      CLOUD.secretRolls = [];
      CLOUD.diceFeed = [];
      UI.inLobby = false;
      UI.inHome = false;
      UI.sheetLoaded = true;
      UI.lastSecretRollId = '';
      UI.activeCampaignId = 'campA';

      // Admin-Panel enthält keinerlei Geheimwurf-Einstellung mehr
      CLOUD.isAdmin = true;
      CLOUD.currentUser = 'admin_root';
      const adminHtml = renderAdminPanelModalHtml();
      assert.equal(/Geheimwurf-Modus/i.test(adminHtml), false, 'Admin-Panel enthält keinen Geheimwurf-Modus mehr');
      assert.equal(adminHtml.includes('toggle-dice-secret'), false, 'Admin-Panel enthält keinen toggle-dice-secret Button mehr');
      assert.equal(canUseSecretRolls('campB'), true, 'Admin hat überall SL-Geheimwurf-Recht');
      assert.equal(canUseSecretRolls('default'), true, 'Admin hat auch in default SL-Geheimwurf-Recht');

      // Normaler Spieler: kein Toggle, canUseSecretRolls false
      CLOUD.isAdmin = false;
      CLOUD.currentUser = 'bob';
      stateMod.S.charId = 'ch_bob_a';
      resetDiceState({ open: true, secretMode: true });
      assert.equal(canUseSecretRolls('campA'), false, 'Spieler darf keinen Geheimwurf in campA nutzen');
      assert.equal(isSecretRollActive('campA'), false, 'isSecretRollActive für Spieler false trotz D.secretMode=true');
      renderDice();
      assert.equal(diceMountEl.innerHTML.includes('Geheimer SL-Wurf'), false, 'Spieler sieht keinen SL-Geheimwurf-Toggle');
      assert.equal(diceMountEl.innerHTML.includes('data-action="toggle-dice-secret"'), false, 'Spieler sieht keinen toggle-dice-secret Switch');

      // Kampagnen-SL (sl_alice: SL in campA, Spieler in campB)
      CLOUD.currentUser = 'sl_alice';
      stateMod.S.charId = 'ch_alice_a';
      UI.activeCampaignId = 'campA';
      resetDiceState({ open: true, secretMode: true });
      assert.equal(canUseSecretRolls('campA'), true, 'SL darf Geheimwurf in eigener Kampagne campA nutzen');
      assert.equal(isSecretRollActive('campA'), true, 'isSecretRollActive in campA ist aktiv');
      renderDice();
      assert.ok(diceMountEl.innerHTML.includes('Geheimer SL-Wurf'), 'SL sieht Toggle „Geheimer SL-Wurf“ in campA');
      assert.ok(diceMountEl.innerHTML.includes('role="switch"') && diceMountEl.innerHTML.includes('data-action="toggle-dice-secret"'), 'Switch im Würfelassistenten gerendert');

      const secEntry = { id: 'sr_31_1', tsMs: Date.now(), ts: '12:00:00', campaignId: 'campA', charName: 'NSC', label: 'Geheimtest', th: 50, cnt: 1, res: [{ r: 22, ok: true, crit: false, eg: 3, meg: 0 }] };
      publishLiveRoll(secEntry);
      assert.equal(CLOUD.secretRolls.some(r => r && r.id === 'sr_31_1'), true, 'Geheimer SL-Wurf landet in CLOUD.secretRolls');
      assert.equal(CLOUD.diceFeed.some(r => r && r.id === 'sr_31_1'), false, 'Geheimer SL-Wurf landet NICHT in CLOUD.diceFeed');

      revealSecretRoll('sr_31_1');
      assert.equal(CLOUD.diceFeed.some(r => r && r.id === 'sr_31_1' && r.revealed === true), true, 'revealSecretRoll veröffentlicht Geheimwurf in CLOUD.diceFeed');

      // Wechsel in campB (wo sl_alice nur Spieler ist)
      stateMod.S.charId = 'ch_alice_b';
      UI.activeCampaignId = 'campB';
      assert.equal(canUseSecretRolls('campB'), false, 'sl_alice ist in campB kein SL');
      assert.equal(isSecretRollActive('campB'), false, 'isSecretRollActive in campB ist false trotz D.secretMode=true');
      renderDice();
      assert.equal(diceMountEl.innerHTML.includes('Geheimer SL-Wurf'), false, 'Kein Geheimwurf-Toggle in fremder Kampagne campB');
      const pubEntry = { id: 'pub_31_2', tsMs: Date.now(), ts: '12:01:00', campaignId: 'campB', charName: 'Alice', label: 'Öffentlich', th: 50, cnt: 1, res: [{ r: 30, ok: true, crit: false, eg: 3, meg: 0 }] };
      publishLiveRoll(pubEntry);
      assert.equal(CLOUD.diceFeed.some(r => r && r.id === 'pub_31_2'), true, 'Wurf in campB landet öffentlich im Live-Feed');
      assert.equal(CLOUD.secretRolls.some(r => r && r.id === 'pub_31_2'), false, 'Wurf in campB landet NICHT in secretRolls');

      passed++;
      console.log('✓ Test #31: Kampagnen-SL-Geheimwurf im Würfelassistenten & Entfernung aus Admin-Panel');
    }

    // ── Test #32: Modus-Namen (Gesamt / Aufgeteilt / Ziel) & Select-Kontrast ──
    {
      setS(defaultState());
      stateMod.S.charId = 'ch_32';
      stateMod.S.weapons = [
        { id: 'wp_32_main', name: 'Langschwert', wType: 'melee', wAttr: 'GW', hand: 'main', equipped: true, dmgCut: '2', dmgPool: 'lp' },
        { id: 'wp_32_off', name: 'Dolch', wType: 'melee', wAttr: 'PR', hand: 'off', equipped: true, dmgPierce: '1', dmgPool: 'lp' }
      ];
      resetDiceState({ open: true, wRollCat: 'Trefferwurf', weaponId: 'wp_32_main', dualWieldOvr: 'auto' });
      renderDice();
      const html32 = diceMountEl.innerHTML;
      assert.equal((html32.match(/>Gesamt</g) || []).length, 2, 'Beide Seiten nutzen „Gesamt“');
      assert.equal((html32.match(/>Aufgeteilt</g) || []).length, 2, 'Beide Seiten nutzen „Aufgeteilt“');
      assert.ok(html32.includes('Ziel</button>') || html32.includes('>Ziel</span>'), 'Rechte Seite bietet „Ziel“');
      assert.equal(html32.includes('Aufgeschl.'), false, 'Kein altes „Aufgeschl.“ mehr');
      assert.equal(/>Split</.test(html32), false, 'Kein altes „Split“ mehr');
      assert.equal(/>Direkt</.test(html32), false, 'Kein altes „Direkt“ mehr');
      assert.equal(html32.includes('data-action="dice-roll-dual-wield"'), false, 'Doppelter Beidhändig-Button wurde entfernt');

      const cssSrc = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
      assert.ok(cssSrc.includes('color-scheme:dark'), 'styles.css setzt color-scheme:dark');
      assert.ok(cssSrc.includes('html:not(.dark){color-scheme:light}'), 'styles.css setzt color-scheme:light für Light-Mode');
      assert.ok(/select option,select optgroup\{[^}]*background-color:var\(--surf-solid\)!important/.test(cssSrc), 'styles.css setzt opaken Hintergrund auf select option');
      assert.ok(cssSrc.includes('select.st-tone-teal'), 'styles.css formatiert select.st-tone-teal explizit opak');

      stateMod.S.appearance.dark = true;
      applyTheme();
      assert.equal(globalThis.document.documentElement.style.colorScheme, 'dark', 'applyTheme setzt colorScheme=dark');
      stateMod.S.appearance.dark = false;
      applyTheme();
      assert.equal(globalThis.document.documentElement.style.colorScheme, 'light', 'applyTheme setzt colorScheme=light');

      passed++;
      console.log('✓ Test #32: Einheitliche Modus-Namen (Gesamt/Aufgeteilt/Ziel) & Dark-/Light-Select-Kontrast');
    }

    // ── Test #33: Komplexe Kampfkette inkl. Beidhändig mit getrennter Abwehr (HH Block + NH Ausweichen) ──
    {
      resetCombatState();
      const atkSheet = defaultState();
      atkSheet.charId = 'atk_33';
      atkSheet.profile.name = 'Valeria';
      atkSheet.attributes.GW.vw = 40;
      atkSheet.attributes.PR.vw = 35;
      atkSheet.attributes.ST.vw = 30;
      atkSheet.skills = [
        { id: 'sk_sword', name: 'Schwertkampf', linkedAttr: 'GW', bonusOvr: 10 },
        { id: 'sk_dagger', name: 'Dolchkampf', linkedAttr: 'PR', bonusOvr: 10 }
      ];
      atkSheet.weapons = [
        { id: 'wp_hh', name: 'Langschwert', wType: 'melee', wAttr: 'GW', skillId: 'sk_sword', hand: 'main', equipped: true, dmgCut: '2', dmgPierce: '0', dmgImpact: '0', dmgPool: 'lp' },
        { id: 'wp_nh', name: 'Dolch', wType: 'melee', wAttr: 'PR', skillId: 'sk_dagger', hand: 'off', equipped: true, dmgCut: '0', dmgPierce: '1', dmgImpact: '0', dmgPool: 'lp' }
      ];
      atkSheet.powers = [
        {
          id: 'pw_emb_33',
          name: 'Flammenschlag',
          arts: ['Hauptaktion'],
          actionRoll: {
            enabled: true,
            rollCat: 'Trefferwurf',
            useWeapon: true,
            dealsEgDmg: true,
            dmgMode: 'eg',
            dmgPool: 'lp',
            dmgBonus: '2',
            hasSelfMod: true,
            selfModKind: 'adv',
            selfModVal: 1
          }
        }
      ];
      atkSheet.activeFx = [
        {
          id: 'fx_buff_33',
          powerId: 'pw_buff_33',
          kind: 'buff',
          name: 'Schlachtsegen',
          mode: 'rounds',
          left: 3,
          dmg: 1,
          dmgName: 'Schlachtsegen',
          adv: { kind: 'adv', n: 1, scope: 'hit', situativ: false }
        }
      ];
      setS(atkSheet);

      const defSheet = defaultState();
      defSheet.charId = 'def_33';
      defSheet.profile.name = 'Garde-Hauptmann';
      defSheet.attributes.ST.vw = 28;
      defSheet.attributes.GW.vw = 32;
      defSheet.skills = [
        { id: 'sk_def_block', name: 'Blocken', linkedAttr: 'ST', bonusOvr: 10 },
        { id: 'sk_def_dodge', name: 'Ausweichen', linkedAttr: 'GW', bonusOvr: 15 }
      ];
      defSheet.armors = [
        { id: 'sh_tower', name: 'Turmschild', arType: 'shield', equipped: true, grp: '3', blockMod: '1', blockZone: 'Arm links', skillId: 'sk_def_block' },
        { id: 'ar_helm', name: 'Helm', arType: 'armor', equipped: true, grp: '2', zones: ['Kopf'] },
        { id: 'ar_arm', name: 'Armschiene', arType: 'armor', equipped: true, grp: '1', zones: ['Arm links'] }
      ];

      CLOUD.registry = {
        claims: {}, users: {}, gmUsers: ['sl_alice', 'sl_carol'],
        charCampaigns: { atk_33: 'campA', def_33: 'campA' },
        charLobby: {}, charStats: {}, enemyMeta: {},
        campaigns: baseCampaigns()
      };
      UI.activeCampaignId = 'campA';
      CLOUD.currentUser = 'sl_alice';
      CLOUD.list = [{ id: 'def_33', name: 'Garde-Hauptmann', campaignId: 'campA', isEnemy: false }];

      globalThis.fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => defSheet
      });
      await fetchForeignCharacterSheet('def_33', { force: true, silent: true });

      resetDiceState({
        open: true,
        wRollCat: 'Trefferwurf',
        weaponId: 'wp_hh',
        powerKind: 'power',
        powerId: 'pw_emb_33',
        powerRollIdx: 0,
        atkPool: 'lp',
        dualWieldOvr: 'auto',
        aimActive: true,
        aimZone: 'Kopf',
        dMode: 'character',
        oppCharId: 'def_33',
        oppDualSplit: true
      });
      setDualHandOppField('main', { oppKind: 'preset', oppPreset: 'block', oppWeaponId: 'shield:sh_tower', oppSkillId: 'sk_def_block' });
      setDualHandOppField('off', { oppKind: 'preset', oppPreset: 'dodge', oppWeaponId: '', oppSkillId: 'sk_def_dodge' });

      const T33 = calcThreshold();
      assert.ok(T33.dualWield?.active, 'Beidhändiger Kontext ist aktiv');
      const mHand = T33.dualWield.main;
      const oHand = T33.dualWield.off;
      assert.equal(mHand.T.opp.oppRollCat, 'Blocken', 'HH trifft auf Blocken');
      assert.equal(oHand.T.opp.oppRollCat, 'Ausweichen', 'NH trifft auf Ausweichen');
      assert.notEqual(mHand.T.opp.oppVal, oHand.T.opp.oppVal, 'Unterschiedliche Gegnerwerte für HH vs. NH');
      assert.notEqual(mHand.T.th, oHand.T.th, 'Unterschiedliche Schwellen für HH vs. NH');
      // HH: 2V (Kraft +1V, Buff +1V) vs 3N (Beidh. HH +1N, Zielen Kopf klein +1N, Schild blockMod +1 → +1N)
      assert.equal(mHand.T.effAdv, 2, 'HH hat 2 Vorteile (Kraft +1V, Buff +1V)');
      assert.equal(mHand.T.effDis, 3, 'HH hat 3 Nachteile (Beidh. +1N, Zielen Kopf +1N, Schild blockMod +1 → +1N)');
      // NH: 2V vs 3N (Beidh. NH +2N, Zielen Kopf +1N)
      assert.equal(oHand.T.effAdv, 2, 'NH hat 2 Vorteile (Kraft +1V, Buff +1V)');
      assert.equal(oHand.T.effDis, 3, 'NH hat 3 Nachteile (Beidh. NH +2N, Zielen Kopf +1N)');

      // Fall A: HH verfehlt gegen Blocken (Wurf 85 -> geblockter Treffer 3 EG) & NH trifft Kopf (Wurf 44 -> 5 EG ohne Kopf-Krit)
      initCombatFromDualWieldRoll({
        hands: [
          {
            role: 'main', handLabel: 'HH', weapon: mHand.weapon, attrKey: mHand.attrKey, atkPool: 'lp', T: mHand.T,
            res: [{ r: 85, rawR: 85, ok: false, crit: false, baseEg: 0, eg: 0, meg: 2 }]
          },
          {
            role: 'off', handLabel: 'NH', weapon: oHand.weapon, attrKey: oHand.attrKey, atkPool: 'lp', T: oHand.T,
            res: [{ r: 44, rawR: 44, ok: true, crit: false, baseEg: 5, eg: 5, meg: 0 }]
          }
        ],
        attackerName: 'Valeria',
        skipAutoStatusSync: true
      });
      assert.equal(COMBAT.powerId, 'pw_emb_33', 'COMBAT.powerId bleibt im beidhändigen Kampf aktiv');
      assert.equal(COMBAT.hits.length, 2, 'HH (geblockt) + NH (Treffer) erzeugen 2 Schadenseinträge');

      const cMain = calculateCombatDamage(COMBAT.hits[0]);
      assert.equal(COMBAT.hits[0].oppDefCat, 'Blocken', 'HH-Treffer speichert oppDefCat=Blocken');
      assert.equal(cMain.hit.isBlocked, true, 'HH-Fehlwurf gegen Blocken wird als geblockt gewertet');
      assert.equal(cMain.eg, 3, 'Geblockter Treffer zählt statisch 3 EG');
      assert.equal(cMain.isCrit, false, 'Geblockter Treffer ist kein Krit');
      assert.equal(cMain.zoneName, 'Arm links', 'Blockzone wird vom Turmschild übernommen');
      assert.equal(cMain.armor.total, 4, 'Schild gRP 3 + Armschiene gRP 1 = 4 Rüstung');
      assert.equal(cMain.finalDmg, 4, 'HH Endschaden: 3 EG + 2 Waffe + 2 Kraft + 1 Buff - 4 Rüstung = 4 LP');

      const cOff = calculateCombatDamage(COMBAT.hits[1]);
      assert.equal(COMBAT.hits[1].oppDefCat, 'Ausweichen', 'NH-Treffer speichert oppDefCat=Ausweichen');
      assert.equal(cOff.hit.isBlocked, false, 'NH gegen Ausweichen ist nicht geblockt');
      assert.equal(cOff.isCrit, false, 'Wurf 44 auf Kopf ist kein Kopf-Krit (Endziffer != 1..3)');
      assert.equal(cOff.eg, 5, 'NH Wurf 44 -> 5 EG');
      assert.equal(cOff.zoneName, 'Kopf', 'NH trifft gezielte Zone Kopf');
      assert.equal(cOff.armor.total, 2, 'Helm gRP 2 (ohne Schild)');
      assert.equal(cOff.finalDmg, 7, 'NH Endschaden: 5 EG + 1 Waffe + 2 Kraft + 1 Buff - 2 Rüstung = 7 LP');

      // Fall A2: NH-Kopftreffer mit Endziffer 2 (Wurf 42) löst automatisch Kopf-Krit (+2) aus
      initCombatFromDualWieldRoll({
        hands: [
          {
            role: 'off', handLabel: 'NH', weapon: oHand.weapon, attrKey: oHand.attrKey, atkPool: 'lp', T: oHand.T,
            res: [{ r: 42, rawR: 42, ok: true, crit: false, baseEg: 5, eg: 5, meg: 0 }]
          }
        ],
        attackerName: 'Valeria',
        skipAutoStatusSync: true
      });
      const cOffHeadCrit = calculateCombatDamage(COMBAT.hits[0]);
      assert.equal(cOffHeadCrit.isCrit, true, 'Kopf-Krit bei Endziffer 2 aktiv');
      assert.equal(cOffHeadCrit.critBonus, 2, 'Kopf-Krit gibt +2 Extraschaden');
      assert.equal(cOffHeadCrit.finalDmg, 9, 'NH Kopf-Krit Endschaden: 5 EG + 2 Krit + 1 Waffe + 2 Kraft + 1 Buff - 2 Rüstung = 9 LP');

      // Fall A wiederherstellen für Schadensrechner-UI-Check
      initCombatFromDualWieldRoll({
        hands: [
          {
            role: 'main', handLabel: 'HH', weapon: mHand.weapon, attrKey: mHand.attrKey, atkPool: 'lp', T: mHand.T,
            res: [{ r: 85, rawR: 85, ok: false, crit: false, baseEg: 0, eg: 0, meg: 2 }]
          },
          {
            role: 'off', handLabel: 'NH', weapon: oHand.weapon, attrKey: oHand.attrKey, atkPool: 'lp', T: oHand.T,
            res: [{ r: 44, rawR: 44, ok: true, crit: false, baseEg: 5, eg: 5, meg: 0 }]
          }
        ],
        attackerName: 'Valeria',
        skipAutoStatusSync: true
      });
      const dmgBoxHtml = renderCombatDamageBox();
      assert.ok(dmgBoxHtml.includes('vs. Blocken'), 'Schadensrechner zeigt vs. Blocken');
      assert.ok(dmgBoxHtml.includes('vs. Ausweichen'), 'Schadensrechner zeigt vs. Ausweichen');

      // Fall B: NH verfehlt gegen Ausweichen (Wurf 95) -> kein NH-Treffer erzeugt
      initCombatFromDualWieldRoll({
        hands: [
          {
            role: 'main', handLabel: 'HH', weapon: mHand.weapon, attrKey: mHand.attrKey, atkPool: 'lp', T: mHand.T,
            res: [{ r: 85, rawR: 85, ok: false, crit: false, baseEg: 0, eg: 0, meg: 2 }]
          },
          {
            role: 'off', handLabel: 'NH', weapon: oHand.weapon, attrKey: oHand.attrKey, atkPool: 'lp', T: oHand.T,
            res: [{ r: 95, rawR: 95, ok: false, crit: false, baseEg: 0, eg: 0, meg: 1 }]
          }
        ],
        attackerName: 'Valeria',
        skipAutoStatusSync: true
      });
      assert.equal(COMBAT.hits.length, 1, 'Verfehltes Ausweichen der NH erzeugt keinen NH-Treffer');
      assert.equal(COMBAT.hits[0].handRole, 'main', 'Nur geblockter HH-Treffer vorhanden');

      resetCombatState();
      passed++;
      console.log('✓ Test #33: Komplexe Kampfkette (Beidhändig + Kraft + Buff + Zielen + getrennte Abwehr Block/Ausweichen)');
    }

    // 34. Kräfte-Tab (Tab 3) rendert ohne TDZ-Fehler (leer, bestückt, Ansicht/Bearbeiten & Formen)
    {
      const { tplPowers } = await import('../js/tabs/powers.js');
      const { getTabLayout, setAllTabWidgetsMode, setWidgetMode } = await import('../js/widgets.js');
      const { makePower, makeAugment, makeSection, pwQuickKey } = stateMod;
      globalThis.window.innerWidth = 1280;
      CLOUD.viewingRemote = false;
      UI.pwShowAllForms = false;
      UI.pwFilterTypes = [];
      UI.pwFilterArts = [];
      UI.pwFilterActionSubs = [];
      UI.pwFilterTiers = [];
      UI.pwFilterTags = [];
      if (UI.pwQuickEditIds instanceof Set) UI.pwQuickEditIds.clear();
      else UI.pwQuickEditIds = new Set();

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

      // B1: Alle Ansicht
      setAllTabWidgetsMode('powers', 'view');
      assert.equal(UI.pwMode, 'view');
      assert.equal(UI.pwQuickEditIds.size, 0);
      assert.ok(getTabLayout('powers', sheet).items.every(it => it.mode === 'view'));
      const viewHtml = tplPowers();
      assert.ok(viewHtml.includes('Feuerball'));
      assert.ok(viewHtml.includes('Schutzschild'));
      assert.ok(viewHtml.includes('Kampf'));
      assert.ok(viewHtml.includes('Dauer+'));
      assert.ok(viewHtml.includes('Fokus'));
      assert.ok(viewHtml.includes('Alle Ansicht'));
      assert.ok(viewHtml.includes('Alle Bearbeiten'));
      assert.ok(viewHtml.includes('data-action="wg-tab-mode" data-tab="powers" data-mode="view" aria-pressed="true"'));
      assert.ok(viewHtml.includes('data-action="wg-tab-mode" data-tab="powers" data-mode="edit" aria-pressed="false"'));
      assert.ok(!viewHtml.includes('data-pwf='));

      // B2: Einzelbearbeitung (Quick-Edit) + Rückkehr über "Alle Ansicht"
      UI.pwQuickEditIds.add(pwQuickKey('power', pwSec.id));
      const quickHtml = tplPowers();
      assert.ok(quickHtml.includes('data-action="wg-tab-mode" data-tab="powers" data-mode="view" aria-pressed="false"'));
      assert.ok(quickHtml.includes('data-action="wg-tab-mode" data-tab="powers" data-mode="edit" aria-pressed="false"'));
      assert.ok(quickHtml.includes(`data-pwf="power:${pwSec.id}:`));
      setAllTabWidgetsMode('powers', 'view');
      assert.equal(UI.pwQuickEditIds.size, 0);
      const afterQuickResetHtml = tplPowers();
      assert.ok(afterQuickResetHtml.includes('data-action="wg-tab-mode" data-tab="powers" data-mode="view" aria-pressed="true"'));
      assert.ok(!afterQuickResetHtml.includes('data-pwf='));

      // B3: Alle Bearbeiten
      setAllTabWidgetsMode('powers', 'edit');
      assert.equal(UI.pwMode, 'edit');
      assert.ok(getTabLayout('powers', sheet).items.every(it => it.mode === 'edit'));
      const editHtml = tplPowers();
      assert.ok(editHtml.includes('data-action="wg-tab-mode" data-tab="powers" data-mode="edit" aria-pressed="true"'));
      assert.ok(editHtml.includes('data-action="wg-tab-mode" data-tab="powers" data-mode="view" aria-pressed="false"'));
      assert.ok(editHtml.includes('data-pwf='));
      assert.ok(editHtml.includes('Feuerball'));
      assert.ok(editHtml.includes('Schutzschild'));

      // B4: Gemischter Sektions-Zustand
      setWidgetMode('powers', 'pw_sec:' + sec.id, 'view');
      setWidgetMode('powers', 'pw_unsec', 'edit');
      const mixedHtml = tplPowers();
      assert.ok(mixedHtml.includes('data-action="wg-tab-mode" data-tab="powers" data-mode="view" aria-pressed="false"'));
      assert.ok(mixedHtml.includes('data-action="wg-tab-mode" data-tab="powers" data-mode="edit" aria-pressed="false"'));

      // B5: Alle Kräfte in Sektionen (pw_unsec nicht gerendert, darf Sync nicht blockieren)
      pwUnsec.sectionId = sec.id;
      const unsecItem = getTabLayout('powers', sheet).items.find(it => it.id === 'pw_unsec');
      assert.ok(unsecItem);
      unsecItem.mode = 'edit';
      setWidgetMode('powers', 'pw_sec:' + sec.id, 'view');
      setWidgetMode('powers', 'pw_free_augs', 'view');
      assert.equal(UI.pwMode, 'view');
      const allSecViewHtml = tplPowers();
      assert.ok(allSecViewHtml.includes('data-action="wg-tab-mode" data-tab="powers" data-mode="view" aria-pressed="true"'));
      pwUnsec.sectionId = '';

      // B6: Read-Only-Ansicht (kein Alle-Bearbeiten-Button)
      CLOUD.viewingRemote = true;
      const roHtml = tplPowers();
      assert.ok(!roHtml.includes('Alle Bearbeiten'));
      CLOUD.viewingRemote = false;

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

      if (UI.pwQuickEditIds instanceof Set) UI.pwQuickEditIds.clear();
      CLOUD.viewingRemote = false;

      passed++;
      console.log('✓ Test #34: Kräfte-Tab (Tab 3) rendert ohne TDZ-Fehler (leer, Alle Ansicht/Alle Bearbeiten, Quick-Edit, Read-Only & Formen-Filterung)');
    }

    // 35. Karten-Spieleransicht-UI & Live/Beta-Labels (shell.js / wiki.js)
    {
      const { optionsHtml, chatHtml } = await import('../js/map-chat.js');
      const { sideMarkup } = await import('../js/map-face.js');
      const { renderSidebar } = await import('../js/shell.js');
      const { renderWikiModalHtml } = await import('../js/wiki.js');

      const baseOpts = {
        esc: s => String(s ?? ''),
        palettes: [],
        scheme: '',
        accent: '#38bdf8',
        diceOn: true,
        rtcEnabled: true,
        rtcStats: { openPeers: 0 },
        live: true,
        canExport: false,
        players: ['Alice', 'Bob'],
        isFullscreen: false
      };

      const gmOpts = optionsHtml({ ...baseOpts, isRealController: true, playerView: true, playerViewTarget: 'alice' });
      assert.ok(gmOpts.includes('data-map="player-view-toggle"'), 'SL/Admin sieht Spieleransicht-Toggle');
      assert.ok(gmOpts.includes('data-map="player-view-target"'), 'SL/Admin sieht Perspektiv-Dropdown');
      assert.ok(gmOpts.includes('data-map="player-view-window"'), 'SL/Admin sieht Spieler-Fenster-Button');
      assert.ok(gmOpts.includes('data-map="player-view-fullscreen"'), 'SL/Admin sieht Vollbild-Button');
      assert.ok(gmOpts.includes('Spieler: Alice'), 'Dropdown listet Kampagnenspieler');
      assert.ok(gmOpts.includes('map-pv-badge'), 'Aktiv-Badge erscheint bei aktiver Spieleransicht');

      const playerOpts = optionsHtml({ ...baseOpts, isRealController: false, playerView: false });
      assert.ok(!playerOpts.includes('player-view-toggle'), 'Normale Spieler sehen keinen Spieleransicht-Toggle');
      assert.ok(!playerOpts.includes('player-view-window'), 'Normale Spieler sehen keinen Spieler-Fenster-Button');

      const sidePvOn = sideMarkup({ gm: false, chat: true, watch: false, open: true, opts: false, sideTab: 'chars', playerView: true, chars: '', options: '', chatBody: '' });
      assert.ok(sidePvOn.includes('map-tab-dot is-pv'), 'Gear-Tab zeigt dezenten Punkt bei aktiver Spieleransicht');
      const sidePvOff = sideMarkup({ gm: false, chat: true, watch: false, open: true, opts: false, sideTab: 'chars', playerView: false, chars: '', options: '', chatBody: '' });
      assert.ok(!sidePvOff.includes('map-tab-dot is-pv'), 'Kein Spieleransicht-Punkt wenn inaktiv');

      const roChat = chatHtml({ esc: s => String(s ?? ''), speakers: [], msgs: [], diceOn: true, readOnlyChat: true });
      assert.ok(roChat.includes('map-chat-readonly'), 'Read-only Chat-Hinweis erscheint in Tisch-Spieleransicht');
      assert.ok(!roChat.includes('<form'), 'Kein Sende-Formular in Tisch-Spieleransicht');

      // Live vs. Beta UI-Texte in shell.js & wiki.js
      const prevHost = globalThis.window.location?.hostname;
      const fakeLoc = globalThis.window.location || { hostname: '' };
      if (!globalThis.window.location) globalThis.window.location = fakeLoc;
      const prevCls = globalThis.document.documentElement.classList;
      globalThis.document.documentElement.classList = {
        contains: (c) => c === 'dark',
        add() {}, remove() {}, toggle() {}
      };
      const fakeSidebar = { dataset: {}, innerHTML: '', classList: { toggle() {} }, querySelector() { return null; } };
      const prevGet = globalThis.document.getElementById;
      globalThis.document.getElementById = (id) => (id === 'sidebarMount' ? fakeSidebar : prevGet.call(globalThis.document, id));
      try {
        UI.modal = 'info';
        globalThis.window.location.hostname = 'rollenspielassistent.de';
        renderSidebar();
        assert.ok(!fakeSidebar.innerHTML.includes('>Beta<'), 'Live-Sidebar zeigt kein hardcodiertes Beta-Label');
        const liveWikiHtml = renderWikiModalHtml();
        assert.ok(!liveWikiHtml.includes('Verbindlicher Beta-Stand'), 'Live-Wiki zeigt keinen Beta-Stand-Text');
        assert.ok(!liveWikiHtml.includes('Beta-Rollenspielassistenten'), 'Live-Wiki referenziert keinen Beta-Assistenten');

        globalThis.window.location.hostname = 'beta.rollenspielassistent.de';
        fakeSidebar.dataset = {};
        renderSidebar();
        assert.ok(fakeSidebar.innerHTML.includes('>Beta<'), 'Beta-Sidebar zeigt weiterhin Beta-Label');
      } finally {
        globalThis.document.getElementById = prevGet;
        globalThis.document.documentElement.classList = prevCls;
        if (prevHost !== undefined) globalThis.window.location.hostname = prevHost;
      }

      passed++;
      console.log('✓ Test #35: Karten-Spieleransicht-UI (Toggle/Perspektive/Read-only-Chat) & Live/Beta-Labels');
    }

    // Test #36: Admin Lobby an/aus (inkl. default), Lobby-⋮-Menü, Admin-Charakterverwaltung & Spielerprofil
    {
      const { setCharLobbyVisibility } = await import('../js/account.js');
      const { openLobbyCharMenu, renderLobbyCharsGridInnerHtml } = await import('../js/lobby.js');
      const { renderAdminPanelModalHtml, renderModal } = await import('../js/modals.js');
      const { CTX_MENU } = stateMod;

      const prevIsAdmin = CLOUD.isAdmin;
      const prevUser = CLOUD.currentUser;
      const prevList = CLOUD.list;
      const prevArch = CLOUD.archivedList;
      const prevTrash = CLOUD.trashedList;
      const prevReg = CLOUD.registry;
      const prevModal = UI.modal;
      const prevProfile = UI.profileUser;
      const prevGetById = globalThis.document.getElementById;
      const fakeModalMount = { innerHTML: '', dataset: {}, querySelector: () => null, querySelectorAll: () => [] };
      const fakeCtxMount = { innerHTML: '', dataset: {}, style: {}, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ width: 240, height: 220 }) };
      globalThis.document.getElementById = (id) => {
        if (id === 'modalMount') return fakeModalMount;
        if (id === 'ctxMenuMount') return fakeCtxMount;
        return prevGetById.call(globalThis.document, id);
      };

      try {
        CLOUD.registry = {
          users: {
            Snikkas: { userId: 'u_snk', createdAt: '01.01.2026' },
            Bob: { userId: 'u_bob', createdAt: '02.01.2026' }
          },
          campaigns: [
            { id: 'default', name: 'Ohne Kampagne / Allgemein', allowedUsers: [], gmUsers: [], archived: false },
            { id: 'camp_a', name: 'Schattenpakt', allowedUsers: ['Bob'], gmUsers: [], archived: false }
          ],
          claims: { c_camp: 'Bob', c_def: 'Bob', c_priv: 'Bob' },
          charCampaigns: { c_camp: 'camp_a', c_def: 'default', c_priv: 'camp_a' },
          charLobby: { c_camp: true, c_def: true, c_priv: false },
          enemyMeta: {},
          enemyFolders: [],
          initiatives: {},
          publicNotes: {},
          campaignSharedNotes: {},
          deletedCharIds: [],
          gmUsers: [],
          lobbyLogo: '',
          diceFeed: [],
          diceClearedAt: 0,
          diceClearedByCamp: {},
          charStats: {}
        };
        CLOUD.list = [
          { id: 'c_camp', name: 'Kampagnenheld', owner: 'Bob', campaignId: 'camp_a', sheetType: 'character', level: 3 },
          { id: 'c_def', name: 'Defaultheld', owner: 'Bob', campaignId: 'default', sheetType: 'character', level: 1 },
          { id: 'c_priv', name: 'Privatheld', owner: 'Bob', campaignId: 'camp_a', sheetType: 'character', level: 2 }
        ];
        CLOUD.archivedList = [
          { id: 'c_arch', name: 'Archivheld', owner: 'Bob', campaignId: 'camp_a', sheetType: 'character', level: 4, archived: true, archivedAt: '02.01.2027', archivedBy: 'Snikkas' }
        ];
        CLOUD.trashedList = [
          { id: 'c_trash', name: 'Papierkorbheld', owner: 'Bob', campaignId: 'default', sheetType: 'character', level: 5, trashedAt: '02.01.2027', trashedBy: 'Bob' }
        ];
        CLOUD.adminCharSearch = '';
        CLOUD.adminCharStatus = 'all';
        CLOUD.adminCharOwner = '';
        CLOUD.adminCharCamp = '';
        CLOUD.adminCharType = 'heroes';
        CLOUD.loading = false;
        CLOUD.archivedLoading = false;
        CLOUD.trashedLoading = false;

        // 1. Admin schickt Kampagnen- & Default-Charakter zurück zur Startseite (Lobby aus)
        CLOUD.isAdmin = true;
        CLOUD.currentUser = 'Snikkas';
        assert.equal(setCharLobbyVisibility('c_camp', false, { silentToast: true }), true);
        assert.equal(isCharLobbyVisible('c_camp'), false);
        assert.equal(setCharLobbyVisibility('c_def', false, { silentToast: true }), true);
        assert.equal(isCharLobbyVisible('c_def'), false);

        const campGridAfterHide = renderLobbyCharsGridInnerHtml({ id: 'camp_a', name: 'Schattenpakt' });
        const defGridAfterHide = renderLobbyCharsGridInnerHtml({ id: 'default', name: 'Ohne Kampagne / Allgemein' });
        assert.ok(!campGridAfterHide.includes('Kampagnenheld'), 'Versteckter Kampagnenheld verschwindet aus Lobby');
        assert.ok(!defGridAfterHide.includes('Defaultheld'), 'Versteckter Defaultheld verschwindet aus Lobby');

        // Besitzer sieht sie weiterhin auf eigener Startseite
        CLOUD.isAdmin = false;
        CLOUD.currentUser = 'Bob';
        const bobOwnIds = ownCharacters().map(x => x.id);
        assert.ok(bobOwnIds.includes('c_camp') && bobOwnIds.includes('c_def'), 'Besitzer behält beide auf eigener Startseite');

        // Admin gibt sie wieder frei
        CLOUD.isAdmin = true;
        CLOUD.currentUser = 'Snikkas';
        assert.equal(setCharLobbyVisibility('c_camp', true, { silentToast: true }), true);
        assert.equal(setCharLobbyVisibility('c_def', true, { silentToast: true }), true);
        assert.ok(renderLobbyCharsGridInnerHtml({ id: 'camp_a', name: 'Schattenpakt' }).includes('Kampagnenheld'));
        assert.ok(renderLobbyCharsGridInnerHtml({ id: 'default', name: 'Ohne Kampagne / Allgemein' }).includes('Defaultheld'));

        // 2. openLobbyCharMenu: Admin sieht Lobby-aus & Archiv in Kampagne UND default; Spieler nicht
        const dummyAnchor = { getBoundingClientRect: () => ({ left: 10, right: 40, top: 10, bottom: 30, width: 30, height: 20 }), closest: () => null };
        openLobbyCharMenu(dummyAnchor, 'c_def', true);
        const admDefLabels = (CTX_MENU.opts?.items || []).map(it => it.label || '');
        assert.ok(admDefLabels.includes('Zur Startseite schicken (Lobby aus)'), 'Admin-Menü in default enthält Lobby-aus');
        assert.ok(admDefLabels.includes('Ins Charakter-Archiv verschieben'), 'Admin-Menü in default enthält Archivieren');

        openLobbyCharMenu(dummyAnchor, 'c_camp', true);
        const admCampLabels = (CTX_MENU.opts?.items || []).map(it => it.label || '');
        assert.ok(admCampLabels.includes('Zur Startseite schicken (Lobby aus)'), 'Admin-Menü in Kampagne enthält Lobby-aus');
        assert.ok(admCampLabels.includes('Ins Charakter-Archiv verschieben'), 'Admin-Menü in Kampagne enthält Archivieren');

        CLOUD.isAdmin = false;
        CLOUD.currentUser = 'Bob';
        openLobbyCharMenu(dummyAnchor, 'c_camp', true);
        const bobLabels = (CTX_MENU.opts?.items || []).map(it => it.label || '');
        assert.ok(!bobLabels.includes('Zur Startseite schicken (Lobby aus)'), 'Normaler Spieler sieht keinen Admin-Lobby-Eintrag');
        assert.ok(!bobLabels.includes('Ins Charakter-Archiv verschieben'), 'Normaler Spieler sieht keinen Archiv-Eintrag');

        // 3. Admin-Panel zeigt aktive, private, archivierte & Papierkorb-Bögen + Filter + scroll-key
        CLOUD.isAdmin = true;
        CLOUD.currentUser = 'Snikkas';
        const admHtmlAll = renderAdminPanelModalHtml();
        assert.ok(admHtmlAll.includes('data-scroll-key="adminAllCharsList"'), 'Admin-Liste besitzt stabilen data-scroll-key');
        for (const nm of ['Kampagnenheld', 'Defaultheld', 'Privatheld', 'Archivheld', 'Papierkorbheld']) {
          assert.ok(admHtmlAll.includes(nm), `Admin-Panel zeigt ${nm}`);
        }
        CLOUD.adminCharStatus = 'home';
        const admHtmlHome = renderAdminPanelModalHtml();
        assert.ok(admHtmlHome.includes('Privatheld') && !admHtmlHome.includes('Kampagnenheld') && !admHtmlHome.includes('Archivheld'), 'Filter home zeigt nur private Startseiten-Bögen');
        CLOUD.adminCharStatus = 'archived';
        const admHtmlArch = renderAdminPanelModalHtml();
        assert.ok(admHtmlArch.includes('Archivheld') && !admHtmlArch.includes('Privatheld'), 'Filter archived zeigt nur archivierte Bögen');
        CLOUD.adminCharStatus = 'all';
        CLOUD.adminCharCamp = 'default';
        const admHtmlDef = renderAdminPanelModalHtml();
        assert.ok(admHtmlDef.includes('Defaultheld') && !admHtmlDef.includes('Kampagnenheld'), 'Kampagnenfilter default funktioniert');
        CLOUD.adminCharCamp = '';
        CLOUD.adminCharSearch = 'archiv';
        const admHtmlSearch = renderAdminPanelModalHtml();
        assert.ok(admHtmlSearch.includes('Archivheld') && !admHtmlSearch.includes('Defaultheld'), 'Suchfilter funktioniert');
        CLOUD.adminCharSearch = '';

        // 4. Benutzerprofil zeigt für Admin interaktive Spieler-Charakterliste inkl. Archiv & Privat
        UI.modal = 'userProfile';
        UI.profileUser = 'Bob';
        renderModal(true, true);
        assert.ok(fakeModalMount.innerHTML.includes('data-scroll-key="profileAdminCharsList"'), 'Profil-Admin-Liste besitzt data-scroll-key');
        assert.ok(fakeModalMount.innerHTML.includes('Privatheld'), 'Admin sieht privaten Bogen im Spielerprofil');
        assert.ok(fakeModalMount.innerHTML.includes('Archivheld'), 'Admin sieht archivierten Bogen im Spielerprofil');
        assert.ok(fakeModalMount.innerHTML.includes('data-action="admin-toggle-char-lobby"'), 'Admin kann Lobby an/aus im Profil schalten');
        assert.ok(fakeModalMount.innerHTML.includes('data-action="admin-archive-char"'), 'Admin kann im Profil archivieren');
      } finally {
        CLOUD.isAdmin = prevIsAdmin;
        CLOUD.currentUser = prevUser;
        CLOUD.list = prevList;
        CLOUD.archivedList = prevArch;
        CLOUD.trashedList = prevTrash;
        CLOUD.registry = prevReg;
        UI.modal = prevModal;
        UI.profileUser = prevProfile;
        globalThis.document.getElementById = prevGetById;
      }

      passed++;
      console.log('✓ Test #36: Admin Lobby an/aus (inkl. default), Lobby-Menü, Admin-Charakterverwaltung & Spielerprofil');
    }
  } finally {
    globalThis.document.getElementById = origGetById;
    globalThis.fetch = origFetch;
    globalThis.window.matchMedia = origMatchMedia;
    globalThis.window.innerWidth = origInnerW;
    globalThis.window.innerHeight = origInnerH;
    globalThis.document.body.style = origBodyStyle;
  }
})();

console.log(`\nAlle ${passed} Tests erfolgreich bestanden!`);



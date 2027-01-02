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
const elementsById = new Map();
const makeEl = (id = '') => {
  const el = {
    id,
    dataset: {},
    style: {
      setProperty: (k, v) => cssVars.set(k, v),
      backgroundImage: '', backgroundSize: '', backgroundPosition: '', filter: '', transform: '', opacity: ''
    },
    classList: {
      toggle: (cls, force) => {
        if (force === undefined) { if (docClasses.has(cls)) docClasses.delete(cls); else docClasses.add(cls); }
        else if (force) docClasses.add(cls);
        else docClasses.delete(cls);
      },
      contains: (cls) => docClasses.has(cls),
      add: (cls) => docClasses.add(cls),
      remove: (cls) => docClasses.delete(cls)
    },
    innerHTML: '',
    textContent: '',
    querySelectorAll: () => [],
    querySelector: () => null,
    appendChild: () => {},
    addEventListener: () => {}
  };
  if (id) elementsById.set(id, el);
  return el;
};
makeEl('bgLayer');
makeEl('bgScrim');
const mainMountEl = makeEl('mainMount');

globalThis.document = {
  documentElement: makeEl(),
  body: makeEl(),
  getElementById: (id) => elementsById.get(id) || null,
  querySelectorAll: () => [],
  querySelector: () => null,
  createElement: () => makeEl(),
  visibilityState: 'visible',
  addEventListener: () => {}
};
globalThis.window = {
  location: { origin: 'https://test.local', pathname: '/', search: '?lobby=1' },
  history: { replaceState: () => {}, pushState: () => {} },
  addEventListener: () => {},
  innerWidth: 1280,
  innerHeight: 800
};

globalThis.requestAnimationFrame = (fn) => { fn(); return 0; };
if (typeof globalThis.fetch !== 'function') {
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
}

const { STATUS_DEFS } = await import('../js/constants.js');
const { registerHooks } = await import('../js/ui-hooks.js');
const stateMod = await import('../js/state.js');
const {
  defaultState,
  setS,
  mergeLoaded,
  D,
  UI,
  CLOUD,
  getAccessibleCampaigns,
  setUserCampaignOrder,
  resetUserCampaignOrder
} = stateMod;
const calcMod = await import('../js/calc.js');
const {
  isApScaling,
  isMapScaling,
  resolveSecFormula,
  previewSecFormula,
  parseSecFormulaTokens,
  getPwBuilderToken,
  getAllParsedEffectChips,
  calcActiveMods,
  invalidateModsCache,
  getLpBase,
  getLpMax,
  getMlpMax,
  getIniTot,
  getApMax,
  getMapMax,
  getCresMax,
  getExtraSecMax,
  buildSecTip,
  withPoolSync,
  performFullRest,
  resolveStatusDefByName
} = calcMod;
const {
  calcPowerOverdraftPlan,
  needsDeployPrompt,
  renderFxPromptHtml,
  finishDeploy
} = await import('../js/fx.js');
const { loadCloudCharacter } = await import('../js/cloud.js');
const { applyUserAccountFields } = await import('../js/account.js');
const { tplLobbyScreen, renderCampaignDrawerMountHtml } = await import('../js/lobby.js');
const {
  openPowerRoll,
  activateVsCharMode,
  selectDiceOpponent,
  getDefaultMultiOppConfig
} = await import('../js/dice.js');

const tests = [];
const t = (name, fn) => tests.push({ name, fn });
const mkSheet = (mut) => {
  const sh = defaultState();
  sh.charId = 'char_test_1';
  sh.profile.name = 'Testheld';
  sh.attributes.ST.vw = 20;
  sh.attributes.KO.vw = 20;
  sh.attributes.AU.vw = 20;
  sh.attributes.WK.vw = 20;
  sh.attributes.WA.vw = 20;
  sh.attributes.IN.vw = 20;
  if (mut) mut(sh);
  setS(sh);
  invalidateModsCache(sh);
  return sh;
};

let renderMainImpl = () => { mainMountEl.dataset.lastViewKey = UI.inLobby ? 'lobby' : 'sheet'; };
let renderHeaderImpl = () => {};
const toasts = [];
registerHooks({
  renderAll: () => renderMainImpl(),
  renderMain: () => renderMainImpl(),
  renderHeader: () => renderHeaderImpl(),
  renderDice: () => {},
  renderFxPrompt: () => {},
  afterDeploy: () => {},
  toast: (msg) => toasts.push(String(msg || '')),
  save: () => {}
});

t('loadCloudCharacter retries transient 503 and preserves lobby on persistent failure', async () => {
  const origFetch = globalThis.fetch;
  try {
    mkSheet();
    UI.inLobby = true;
    UI.inHome = false;
    UI.sheetLoaded = false;
    CLOUD.currentUser = 'alice';
    CLOUD.list = [{ id: 'char_ok', name: 'Held OK', owner: 'alice' }];
    mainMountEl.dataset.lastViewKey = 'lobby';

    // 1. Transient 503 then 200 OK succeeds
    let calls = 0;
    const remoteSheet = defaultState();
    remoteSheet.charId = 'char_ok';
    remoteSheet.profile.name = 'Held OK';
    globalThis.fetch = async () => {
      calls++;
      if (calls === 1) return { ok: false, status: 503, text: async () => 'Service Unavailable' };
      return { ok: true, status: 200, text: async () => JSON.stringify(remoteSheet) };
    };
    renderMainImpl = () => { mainMountEl.dataset.lastViewKey = UI.inLobby ? 'lobby' : 'sheet'; };
    const ok = await loadCloudCharacter('char_ok', false, false);
    assert.equal(ok, true);
    assert.equal(calls, 2);
    assert.equal(UI.inLobby, false);
    assert.equal(UI.sheetLoaded, true);
    assert.equal(stateMod.S.charId, 'char_ok');

    // 2. Persistent network error leaves view untouched in lobby
    UI.inLobby = true;
    UI.inHome = false;
    UI.sheetLoaded = false;
    mainMountEl.dataset.lastViewKey = 'lobby';
    let failCalls = 0;
    globalThis.fetch = async () => {
      failCalls++;
      throw new TypeError('Failed to fetch');
    };
    const failed = await loadCloudCharacter('char_fail', false, false);
    assert.equal(failed, false);
    assert.equal(failCalls, 3);
    assert.equal(UI.inLobby, true);
    assert.equal(UI.sheetLoaded, false);

    // 3. Render leaving stale lobby view rolls back prevView
    UI.inLobby = true;
    UI.inHome = false;
    UI.sheetLoaded = false;
    mainMountEl.dataset.lastViewKey = 'lobby';
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(remoteSheet)
    });
    renderMainImpl = () => {
      mainMountEl.dataset.lastViewKey = 'lobby';
      throw new Error('Simulated render error');
    };
    const rolledBack = await loadCloudCharacter('char_ok', false, false);
    assert.equal(rolledBack, false);
    assert.equal(UI.inLobby, true);
    assert.equal(UI.sheetLoaded, false);
  } finally {
    globalThis.fetch = origFetch;
    renderMainImpl = () => { mainMountEl.dataset.lastViewKey = UI.inLobby ? 'lobby' : 'sheet'; };
  }
});

t('Password toggle markup and #campDrawerMount placement outside #appMainCol', () => {
  const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const drawerIdx = indexHtml.indexOf('id="campDrawerMount"');
  const mainColIdx = indexHtml.indexOf('id="appMainCol"');
  assert.ok(drawerIdx > -1, '#campDrawerMount missing in index.html');
  assert.ok(mainColIdx > -1, '#appMainCol missing in index.html');
  assert.ok(drawerIdx > mainColIdx, '#campDrawerMount should be outside #appMainCol');
  const appShellEnd = indexHtml.indexOf('</div><!-- #appShell -->');
  const betweenMainAndDrawer = indexHtml.slice(mainColIdx, drawerIdx);
  assert.ok(betweenMainAndDrawer.includes('id="appShell"') || indexHtml.lastIndexOf('</div>', drawerIdx) > mainColIdx);

  const accountSrc = readFileSync(new URL('../js/account.js', import.meta.url), 'utf8');
  const lobbySrc = readFileSync(new URL('../js/lobby.js', import.meta.url), 'utf8');
  const modalsSrc = readFileSync(new URL('../js/modals.js', import.meta.url), 'utf8');
  assert.ok(accountSrc.includes('data-action="toggle-pass-vis"'), 'account.js missing toggle-pass-vis');
  assert.ok(lobbySrc.includes('data-action="toggle-pass-vis"'), 'lobby.js missing toggle-pass-vis');
  assert.ok(modalsSrc.includes('data-action="toggle-pass-vis"'), 'modals.js missing toggle-pass-vis');

  UI.inLobby = true;
  UI.sheetLoaded = false;
  UI.campDrawerOpen = true;
  CLOUD.currentUser = 'alice';
  CLOUD.isAdmin = true;
  CLOUD.activeCampaignId = 'c1';
  CLOUD.registry = {
    campaigns: [
      { id: 'c1', name: 'Erste Kampagne', owner: 'alice', allowedUsers: ['alice'], archived: false }
    ],
    users: { alice: { userId: 'u_alice', name: 'alice' } }
  };
  const lobbyHtml = tplLobbyScreen();
  assert.ok(!lobbyHtml.includes('st-drawer'), 'tplLobbyScreen must not embed .st-drawer inside #appMainCol');
  const drawerHtml = renderCampaignDrawerMountHtml();
  assert.ok(drawerHtml.includes('st-drawer'), 'renderCampaignDrawerMountHtml must render .st-drawer when open');
  UI.campDrawerOpen = false;
  CLOUD.isAdmin = false;
  assert.equal(renderCampaignDrawerMountHtml(), '');
});

t('Per-user campaign sorting orders view without mutating global CLOUD.registry.campaigns', () => {
  CLOUD.registry = {
    campaigns: [
      { id: 'c_a', name: 'Alpha', owner: 'gm', allowedUsers: ['alice', 'bob'], archived: false },
      { id: 'c_b', name: 'Beta', owner: 'gm', allowedUsers: ['alice', 'bob'], archived: false },
      { id: 'c_c', name: 'Gamma', owner: 'gm', allowedUsers: ['alice', 'bob'], archived: false }
    ],
    users: {
      alice: { userId: 'u_alice', name: 'alice', campOrder: [], campOrderUpdatedAtMs: 0 },
      bob: { userId: 'u_bob', name: 'bob', campOrder: [], campOrderUpdatedAtMs: 0 }
    }
  };
  CLOUD.currentUser = 'alice';
  setUserCampaignOrder(['c_c', 'c_a', 'c_b'], 'alice');
  const aliceIds = getAccessibleCampaigns('alice').map((c) => c.id);
  assert.ok(aliceIds.includes('default'), 'default campaign remains accessible');
  assert.deepEqual(aliceIds.filter((id) => id !== 'default'), ['c_c', 'c_a', 'c_b']);
  // Global array untouched
  assert.deepEqual(CLOUD.registry.campaigns.filter((c) => c.id !== 'default').map((c) => c.id), ['c_a', 'c_b', 'c_c']);
  // Bob sees default order
  assert.deepEqual(getAccessibleCampaigns('bob').filter((c) => c.id !== 'default').map((c) => c.id), ['c_a', 'c_b', 'c_c']);
  // applyUserAccountFields merges newer remote campOrder
  const nextU = { userId: 'u_alice', name: 'alice' };
  applyUserAccountFields(
    nextU,
    { campOrder: ['c_c', 'c_a', 'c_b'], campOrderUpdatedAtMs: 100 },
    { campOrder: ['c_b', 'c_c', 'c_a'], campOrderUpdatedAtMs: 250 },
    () => {}
  );
  assert.deepEqual(nextU.campOrder, ['c_b', 'c_c', 'c_a']);
  assert.equal(nextU.campOrderUpdatedAtMs, 250);
  resetUserCampaignOrder('alice');
  assert.deepEqual(getAccessibleCampaigns('alice').filter((c) => c.id !== 'default').map((c) => c.id), ['c_a', 'c_b', 'c_c']);
});

t('AP/mAP modes, custom/power secondary formulas, rounding, recursion guard & legacy compat', () => {
  const sh = mkSheet((s) => {
    s.attributes.ST.vw = 17;
    s.attributes.KO.vw = 20;
    s.attributes.AU.vw = 15;
    s.attributes.WK.vw = 10;
    s.attributes.WA.vw = 12;
    s.attributes.IN.vw = 20;
  });
  // Static defaults
  assert.equal(isApScaling(sh), false);
  assert.equal(isMapScaling(sh), false);
  assert.equal(getApMax(null, sh), 3);
  assert.equal(getMapMax(null, sh), 3);
  assert.equal(getIniTot(null, sh), -8); // Negative Ini allowed!

  // Scaling AP / mAP
  sh.secondary.apMode = 'scaling';
  sh.secondary.mapMode = 'scaling';
  invalidateModsCache(sh);
  assert.equal(isApScaling(sh), true);
  assert.equal(isMapScaling(sh), true);
  assert.equal(getApMax(null, sh), Math.floor((17 + 20) / 2)); // 18
  assert.equal(getMapMax(null, sh), Math.floor((15 + 10) / 2)); // 12
  assert.ok(buildSecTip('ap', null, sh).includes('Skalierend'));

  // Scaling advantages / Vorbereitung MUST NOT leak into secondary formulas
  sh.powers = [{
    id: 'p_sc',
    name: 'Skalierungs-Buff',
    applyMods: true,
    effects: '[+3 Skalierungs-Vorteil (Alle Attribute)]'
  }];
  invalidateModsCache(sh);
  assert.equal(getApMax(null, sh), 18);
  assert.equal(getLpMax(null, sh), Math.floor((17 + 20) / 5)); // 7

  // Power formula building block [Formel LP-Max: (ST+KO)/4]
  sh.powers = [{
    id: 'p_form',
    name: 'Zähigkeit',
    applyMods: true,
    bldMode: 'formula',
    bldFormTarget: 'lp',
    bldFormExpr: '(ST + KO) / 4',
    bldFormRound: 'floor',
    effects: '[Formel LP-Max: (ST + KO) / 4]'
  }];
  invalidateModsCache(sh);
  assert.equal(getPwBuilderToken(sh.powers[0], null, null, sh), '[Formel LP-Max: (ST + KO) / 4]');
  assert.equal(parseSecFormulaTokens(sh.powers[0].effects, sh).length, 1);
  assert.equal(getAllParsedEffectChips(sh.powers[0].effects, sh)[0].chipType, 'formula');
  assert.equal(getLpMax(null, sh), Math.floor((17 + 20) / 4)); // 9
  assert.equal(getLpBase(sh), Math.floor((17 + 20) / 5)); // 7 (power formula excluded from base)
  assert.equal(resolveSecFormula('lp', null, sh).source, 'power');

  // Manual formula overrides power formula, test rounding modes
  sh.secFormulas.lp = { expr: '(ST + KO) / 4', round: 'ceil' };
  invalidateModsCache(sh);
  assert.equal(resolveSecFormula('lp', null, sh).source, 'manual');
  assert.equal(getLpMax(null, sh), Math.ceil(37 / 4)); // 10
  assert.equal(previewSecFormula('lp', '(ST + KO) / 4', 'round', null, sh).value, Math.round(37 / 4)); // 9

  // Custom & extra secondary resource formulas
  sh.secFormulas.cres = { expr: '(AU + WK) / 5', round: 'floor' };
  sh.extraSecList = [{ id: 'ex1', name: 'Fokus', current: 3, max: 3, mod: 1, color: '#34d399' }];
  sh.secFormulas.ex_ex1 = { expr: 'ST / 5', round: 'floor' };
  invalidateModsCache(sh);
  assert.equal(getCresMax(null, sh), 5);
  assert.equal(getExtraSecMax(sh.extraSecList[0], null, sh), Math.floor(17 / 5) + 1); // 4

  // Recursion guard: self-reference & mutual cycle
  sh.secFormulas.lp = { expr: 'LP + 5', round: 'floor' };
  invalidateModsCache(sh);
  const selfRec = resolveSecFormula('lp', null, sh);
  assert.equal(selfRec.ok, false);
  assert.equal(selfRec.value, Math.floor((17 + 20) / 5));

  // Valid DAG dependency: lp = (ST + KO) / 4 (= 9), mlp = LP * 2 (= 18)
  sh.secFormulas.lp = { expr: '(ST + KO) / 4', round: 'floor' };
  sh.secFormulas.mlp = { expr: 'LP * 2', round: 'floor' };
  invalidateModsCache(sh);
  assert.equal(resolveSecFormula('lp', null, sh).ok, true);
  assert.equal(resolveSecFormula('mlp', null, sh).ok, true);
  assert.equal(getLpMax(null, sh), 9);
  assert.equal(getMlpMax(null, sh), 18);

  sh.secFormulas.lp = { expr: 'mLP + 1', round: 'floor' };
  sh.secFormulas.mlp = { expr: 'LP + 1', round: 'floor' };
  invalidateModsCache(sh);
  const cyc = resolveSecFormula('lp', null, sh);
  assert.equal(cyc.ok, false);

  // Legacy sheet backward compatibility via mergeLoaded
  const legacy = defaultState();
  delete legacy.secondary.apMode;
  delete legacy.secondary.mapMode;
  delete legacy.secondary.apMod;
  delete legacy.secondary.mapMod;
  delete legacy.secFormulas;
  delete legacy.customRes.mod;
  mergeLoaded(legacy);
  const merged = stateMod.S;
  assert.equal(merged.secondary.apMode, 'static');
  assert.equal(merged.secondary.mapMode, 'static');
  assert.equal(merged.secondary.apMod, 0);
  assert.deepEqual(merged.secFormulas, {});
  assert.equal(merged.customRes.mod, 0);
});

t('Overdraft A2 rounding, static blocking, scaling warning, Erschöpfung/Ermüdung & full rest', () => {
  assert.ok(STATUS_DEFS.some((d) => d.k === 'erschoepfung' && d.extended && d.statKey === 'lpMaxCap'));
  assert.ok(STATUS_DEFS.some((d) => d.k === 'ermuedung' && d.extended && d.statKey === 'mlpMaxCap'));
  assert.equal(resolveStatusDefByName('Erschöpfung')?.k, 'erschoepfung');
  assert.equal(resolveStatusDefByName('Erschoepfung')?.k, 'erschoepfung');
  assert.equal(resolveStatusDefByName('Ermüdung')?.k, 'ermuedung');
  assert.equal(resolveStatusDefByName('Ermuedung')?.k, 'ermuedung');

  // Static mode blocks insufficient AP/mAP
  const shStatic = mkSheet((s) => {
    s.secondary.apMode = 'static';
    s.secondary.apCurrent = 0;
    s.powers = [{ id: 'pw1', name: 'Schlag', useCosts: [{ res: 'ap', amt: 2 }] }];
  });
  const staticPlan = calcPowerOverdraftPlan(shStatic.powers[0], null, null, shStatic);
  assert.equal(staticPlan.ok, false);
  assert.equal(staticPlan.hasOverdraft, false);

  // Scaling mode A2 rounding table: 1→1, 2→1, 3→1, 4→2, 5→2, 6→3
  const expectedPenalties = [[1, 1], [2, 1], [3, 1], [4, 2], [5, 2], [6, 3]];
  for (const [deficit, expected] of expectedPenalties) {
    const sh = mkSheet((s) => {
      s.attributes.ST.vw = 30; s.attributes.KO.vw = 30; // LP max = 12
      s.secondary.apMode = 'scaling';
      s.secondary.apCurrent = 0;
      s.secondary.lpCurrent = 10;
      s.powers = [{ id: 'pw_od', name: 'Überlast', useCosts: [{ res: 'ap', amt: deficit }] }];
    });
    const plan = calcPowerOverdraftPlan(sh.powers[0], null, null, sh);
    assert.equal(plan.ok, true);
    assert.equal(plan.hasOverdraft, true);
    assert.equal(plan.entries[0].deficit, deficit);
    assert.equal(plan.entries[0].penalty, expected, `deficit ${deficit} should cost ${expected}`);
  }

  // Full overdraft prompt, dangerZero, execution, no auto-heal on manual remove, full rest clearing
  const sh = mkSheet((s) => {
    s.attributes.AU.vw = 30; s.attributes.WK.vw = 30; // mLP max = 12, mAP max = 30
    s.attributes.ST.vw = 30; s.attributes.KO.vw = 30; // LP max = 12
    s.secondary.mapMode = 'scaling';
    s.secondary.mapCurrent = 0;
    s.secondary.mlpCurrent = 3;
    s.secondary.lpCurrent = 5;
    s.powers = [{ id: 'pw_m', name: 'Zauberstoß', useCosts: [{ res: 'map', amt: 6 }] }];
  });
  assert.equal(needsDeployPrompt(sh.powers[0]), true);
  const od = calcPowerOverdraftPlan(sh.powers[0], null, null, sh);
  assert.equal(od.entries[0].penalty, 3);
  assert.equal(od.entries[0].dangerZero, true);
  UI.fxPrompt = { kind: 'power', id: 'pw_m', res: { map: '6' }, autoRollAfter: 'single', rollIdx: 0 };
  const promptHtml = renderFxPromptHtml();
  assert.ok(promptHtml.includes('extrem anstrengend'));
  assert.ok(promptHtml.includes('Kampfunfähigkeit / Bewusstlosigkeit'));
  assert.ok(promptHtml.includes('Trotzdem überziehen'));
  assert.ok(promptHtml.includes('3 / 12'));
  assert.ok(promptHtml.includes('0 / 9'));
  UI.fxPrompt = null;

  const depRes = finishDeploy('power', 'pw_m');
  assert.equal(depRes.ok, true);
  assert.equal(sh.secondary.mapCurrent, 0);
  assert.equal(sh.secondary.mlpCurrent, 0);
  assert.equal(sh.statusEffects.ermuedung.active, true);
  assert.equal(sh.statusEffects.ermuedung.stacks, 3);
  assert.equal(getMlpMax(null, sh), 9);

  // Manual removal via withPoolSync frees max mLP WITHOUT auto-healing mlpCurrent!
  withPoolSync(() => {
    sh.statusEffects.ermuedung.active = false;
    sh.statusEffects.ermuedung.stacks = 1;
  });
  assert.equal(getMlpMax(null, sh), 12);
  assert.equal(sh.secondary.mlpCurrent, 0);

  // Re-apply Ermüdung(3) and Erschöpfung(2), then performFullRest clears both before normal healing!
  withPoolSync(() => {
    sh.statusEffects.ermuedung.active = true;
    sh.statusEffects.ermuedung.stacks = 3;
    sh.statusEffects.erschoepfung.active = true;
    sh.statusEffects.erschoepfung.stacks = 2;
  });
  assert.equal(getMlpMax(null, sh), 9);
  assert.equal(getLpMax(null, sh), 10);
  const restRes = performFullRest({ silent: true });
  assert.equal(restRes.fatCleared, 3);
  assert.equal(restRes.exhCleared, 2);
  assert.equal(sh.statusEffects.ermuedung.active, false);
  assert.equal(sh.statusEffects.erschoepfung.active, false);
  assert.equal(getMlpMax(null, sh), 12);
  assert.equal(getLpMax(null, sh), 12);
  assert.equal(sh.secondary.mlpCurrent, 5); // healed from 0 by default regen 5
  assert.equal(sh.secondary.lpCurrent, 10); // healed from 5 by default regen 5
});

t('power roll target defense auto-preset (Incite Regret: AU + Gesang vs WK, plus preset/manual/auto)', () => {
  const prevInLobby = UI.inLobby;
  const prevList = CLOUD.list;
  const prevActiveCamp = CLOUD.activeCampaignId;
  const prevSheet = stateMod.S;
  const prevD = JSON.parse(JSON.stringify(D));
  try {
    UI.inLobby = false;
    CLOUD.activeCampaignId = 'default';
    CLOUD.list = [
      { id: 'npc_1', name: 'Gegner Eins', campaignId: 'default', enemy: true },
      { id: 'npc_2', name: 'Gegner Zwei', campaignId: 'default', enemy: true }
    ];
    const sh = mkSheet((s) => {
      s.charId = 'char_liora';
      s.profile.name = 'Liora Mayfield';
      s.campaignId = 'default';
      s.attributes.AU.vw = 32;
      s.skills = [{ id: 'sk_gesang', name: 'Gesang', linkedAttr: 'AU', rank: 'gekonnt', bonus: 15 }];
      s.powers = [
        {
          id: 'pw_incite',
          name: 'Incite Regret',
          actionRoll: {
            enabled: true,
            rollCat: 'Trefferwurf',
            dealsEgDmg: true,
            dmgPool: 'mlp',
            attrKey: 'AU',
            skillId: 'sk_gesang',
            oppDefMode: 'attr',
            oppDefAttr: 'WK'
          }
        },
        {
          id: 'pw_block',
          name: 'Schildstoß',
          actionRoll: {
            enabled: true,
            rollCat: 'Trefferwurf',
            dealsEgDmg: true,
            dmgPool: 'lp',
            attrKey: 'ST',
            oppDefMode: 'preset',
            oppDefPreset: 'block'
          }
        },
        {
          id: 'pw_attack_preset',
          name: 'Gegenschlag',
          actionRoll: {
            enabled: true,
            rollCat: 'Trefferwurf',
            dealsEgDmg: true,
            dmgPool: 'lp',
            attrKey: 'PR',
            oppDefMode: 'preset',
            oppDefPreset: 'attack'
          }
        },
        {
          id: 'pw_manual',
          name: 'Ritual',
          actionRoll: {
            enabled: true,
            rollCat: 'Trefferwurf',
            dealsEgDmg: true,
            dmgPool: 'mlp',
            attrKey: 'AU',
            oppDefMode: 'manual',
            oppDefManualDiff: 55
          }
        },
        {
          id: 'pw_auto',
          name: 'Hieb',
          actionRoll: {
            enabled: true,
            rollCat: 'Trefferwurf',
            dealsEgDmg: true,
            dmgPool: 'lp',
            attrKey: 'PR',
            oppDefMode: 'auto'
          }
        }
      ];
    });
    setS(sh);

    // 1. Ausgangszustand: direkt + Ausweichen
    Object.assign(D, {
      dMode: 'direct',
      oppCharId: '',
      oppCharIds: [],
      oppKind: 'preset',
      oppPreset: 'dodge',
      oppAttrKey: 'GW',
      oppSkillId: '',
      oppManualDiff: 40,
      oppMultiMode: false,
      oppSitActive: {}
    });

    openPowerRoll('power', 'pw_incite');
    assert.equal(D.wRollCat, 'Trefferwurf');
    assert.equal(D.oppKind, 'attr');
    assert.equal(D.oppAttrKey, 'WK');

    // 2. Umschalten auf "Ziel" -> muss Attribut + WK bleiben (NICHT Ausweichen!)
    activateVsCharMode();
    assert.equal(D.dMode, 'character');
    assert.equal(D.oppKind, 'attr');
    assert.equal(D.oppAttrKey, 'WK');
    assert.equal(D.oppCharId, 'npc_1');

    // 3. Multi-Ziel Default behält Attribut + WK
    const multiDef = getDefaultMultiOppConfig();
    assert.equal(multiDef.oppKind, 'attr');
    assert.equal(multiDef.oppAttrKey, 'WK');

    // 4. Manuelles Umschalten auf "Fertigkeit" & Zielwechsel bleibt erhalten
    D.oppKind = 'skill';
    selectDiceOpponent('npc_2');
    assert.equal(D.oppCharId, 'npc_2');
    assert.equal(D.oppKind, 'skill');

    // 5. Explizites Preset 'block' bleibt beim Ziel-Wechsel erhalten
    D.dMode = 'direct';
    D.oppCharId = '';
    D.oppPreset = 'dodge';
    openPowerRoll('power', 'pw_block');
    activateVsCharMode();
    assert.equal(D.oppKind, 'preset');
    assert.equal(D.oppPreset, 'block');

    // 6. Explizites Preset 'attack' bleibt auch im Multi-Ziel-Default erhalten
    openPowerRoll('power', 'pw_attack_preset');
    activateVsCharMode();
    assert.equal(D.oppKind, 'preset');
    assert.equal(D.oppPreset, 'attack');
    assert.equal(getDefaultMultiOppConfig().oppPreset, 'attack');

    // 7. Feste Schwierigkeit ('manual') bleibt beim Ziel-Wechsel erhalten
    openPowerRoll('power', 'pw_manual');
    activateVsCharMode();
    assert.equal(D.oppKind, 'manual');
    assert.equal(D.oppManualDiff, 55);

    // 8. 'auto' bei Trefferwurf nutzt weiterhin Standard 'dodge' (Abwärtskompatibilität)
    D.oppKind = 'attr';
    D.oppAttrKey = 'WK';
    openPowerRoll('power', 'pw_auto');
    activateVsCharMode();
    assert.equal(D.oppKind, 'preset');
    assert.equal(D.oppPreset, 'dodge');
  } finally {
    UI.inLobby = prevInLobby;
    CLOUD.list = prevList;
    CLOUD.activeCampaignId = prevActiveCamp;
    setS(prevSheet);
    Object.assign(D, prevD);
  }
});

t('normPwEntry preserves formula/dmg/regen bldMode and bldForm fields', () => {
  const { normPwEntry } = stateMod;
  const pForm = normPwEntry({
    id: 'pw_formula_1',
    name: 'Skalierende Formel',
    bldMode: 'formula',
    bldFormTarget: 'ap',
    bldFormExpr: '(ST + KO) / 2',
    bldFormRound: 'ceil'
  }, false);
  assert.equal(pForm.bldMode, 'formula');
  assert.equal(pForm.bldFormTarget, 'ap');
  assert.equal(pForm.bldFormExpr, '(ST + KO) / 2');
  assert.equal(pForm.bldFormRound, 'ceil');

  const pDmg = normPwEntry({ id: 'pw_dmg_1', bldMode: 'dmg' }, false);
  assert.equal(pDmg.bldMode, 'dmg');
  const pRegen = normPwEntry({ id: 'pw_regen_1', bldMode: 'regen' }, false);
  assert.equal(pRegen.bldMode, 'regen');
  const pBad = normPwEntry({ id: 'pw_bad_1', bldMode: 'unknown_xyz' }, false);
  assert.equal(pBad.bldMode, 'stat');
});

let failed = 0;
console.log('Running formulas, overdraft, exhaustion/fatigue & lobby UX tests...');
for (const { name, fn } of tests) {
  try {
    await fn();
    console.log(`  PASS ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL ${name}`);
    console.error(err);
  }
}
if (failed > 0) process.exit(1);
console.log(`ALL ${tests.length} formula/overdraft/UX tests passed.`);

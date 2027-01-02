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
});
const bgLayerEl = makeEl();
const bgScrimEl = makeEl();
globalThis.document = {
  documentElement: makeEl(),
  body: makeEl(),
  getElementById: (id) => (id === 'bgLayer' ? bgLayerEl : id === 'bgScrim' ? bgScrimEl : null),
  querySelectorAll: () => [],
  querySelector: () => null,
  createElement: () => makeEl(),
  visibilityState: 'visible',
  addEventListener: () => {}
};
globalThis.window = {
  location: { origin: 'https://test.local', pathname: '/', search: '' },
  history: { replaceState: () => {} },
  addEventListener: () => {},
  innerWidth: 1280,
  innerHeight: 800
};

const {
  STATUS_DEFS,
  DEF_ACTION_SUBS,
  PW_TIERS,
  PW_ACTION_TIPS,
  GLOSSARY
} = await import('../js/constants.js');
const stateMod = await import('../js/state.js');
const {
  UI,
  PWLIB,
  defaultState,
  normIniDir,
  cycleIniDir,
  fmtIniDirLabel,
  normStatusSpec,
  normPwEntry,
  setS
} = stateMod;
let S = stateMod.S;
const calcMod = await import('../js/calc.js');
const {
  calcAdvNetBonus,
  getScalingAdvForAttr,
  buildPowerScalingCtx,
  evalDynamicFormula,
  renderDynamicRtfHtml,
  parseScalingAdvDisTokens,
  calcActiveMods,
  invalidateModsCache,
  getAdvDisForContext,
  findMatchingPreparation,
  getPowerActionRollMeta,
  evalPowerDmgBonus,
  performFullRest,
  getFlinkHitDisadvantage,
  getAttrTot,
  getLpMax,
  getMlpMax,
  getIniTot,
  findDuplicatePwEntry,
  enforceUniquePwName,
  collectPowerPackExistingMatches,
  importPowerPackIntoSheet
} = calcMod;
const { getAllLibraryPacks } = await import('../js/cloud.js');
const {
  renderPwLibImportOptsHtml,
  renderPwLibPackListHtml,
  renderPwLibFooterInnerHtml,
  renderInfoDiceWikiHtml,
  renderInfoCrashcourseWikiHtml
} = await import('../js/modals.js');

const sumDmgInPool = (M, pool) =>
  (M.statusDmgIn || []).filter(e => e.pool === pool).reduce((acc, e) => acc + (Number(e.val) || 0), 0);

const resetFresh = () => {
  S = setS(defaultState());
  const vals = { ST: 40, KO: 30, PR: 20, GW: 20, WA: 40, IN: 20, AU: 30, WK: 30 };
  for (const [k, v] of Object.entries(vals)) {
    S.attributes[k].vw = v;
    S.attributes[k].pot = 0;
    S.attributes[k].mod = 0;
    S.attributes[k].tr = S.attributes[k].tr.map(() => false);
  }
  S.secondary.lpRegenOvr = '';
  S.secondary.mlpRegenOvr = '';
  S.secondary.lpCurrent = getLpMax(null, S);
  S.secondary.mlpCurrent = getMlpMax(null, S);
  S.statusEffects = {};
  S.customStatusDefs = [];
  S.preparations = [];
  S.powers = [];
  S.augments = [];
  S.skills = [];
  S.inventory = [];
  S.weapons = [];
  S.armors = [];
  S.ammos = [];
  invalidateModsCache(S);
  return S;
};

let passed = 0;
const test = (name, fn) => {
  fn();
  passed++;
  console.log(`  PASS ${name}`);
};

console.log('Running scaling, evergreen, library & crashcourse tests...');

test('calcAdvNetBonus matches ±5 cap table', () => {
  assert.equal(calcAdvNetBonus(0), 0);
  assert.equal(calcAdvNetBonus(1), 10);
  assert.equal(calcAdvNetBonus(2), 15);
  assert.equal(calcAdvNetBonus(3), 20);
  assert.equal(calcAdvNetBonus(4), 25);
  assert.equal(calcAdvNetBonus(5), 30);
  assert.equal(calcAdvNetBonus(6), 30);
  assert.equal(calcAdvNetBonus(-1), -10);
  assert.equal(calcAdvNetBonus(-2), -15);
  assert.equal(calcAdvNetBonus(-3), -20);
  assert.equal(calcAdvNetBonus(-4), -25);
  assert.equal(calcAdvNetBonus(-5), -30);
  assert.equal(calcAdvNetBonus(-7), -30);
});

test('3-way iniDir helpers preserve +1, 0 and -1', () => {
  assert.equal(normIniDir(1), 1);
  assert.equal(normIniDir(0), 0);
  assert.equal(normIniDir(-1), -1);
  assert.equal(normIniDir(undefined, 1), 1);
  assert.equal(cycleIniDir(1), 0);
  assert.equal(cycleIniDir(0), -1);
  assert.equal(cycleIniDir(-1), 1);
  assert.match(fmtIniDirLabel(1, 2), /\+20/);
  assert.match(fmtIniDirLabel(0, 2), /±0|0/);
  assert.match(fmtIniDirLabel(-1, 2), /[−-]20/);
});

test('All 8 Evergreen STATUS_DEFS support scaling and 3-way Initiative on konzentriert/abgelenkt', () => {
  const evergreenKeys = [
    'gestaerkt', 'geschwaecht',
    'beweglich', 'eingeschraenkt',
    'konzentriert', 'abgelenkt',
    'entschlossen', 'verunsichert'
  ];
  for (const k of evergreenKeys) {
    const def = STATUS_DEFS.find(d => d.k === k);
    assert.ok(def, `Missing STATUS_DEF ${k}`);
    assert.equal(Boolean(def.extended), false, `${k} must be Evergreen (extended != true)`);
    assert.equal(def.appliesToScaling, true, `${k} must have appliesToScaling: true`);
  }
  const konz = STATUS_DEFS.find(d => d.k === 'konzentriert');
  const abg = STATUS_DEFS.find(d => d.k === 'abgelenkt');
  assert.equal(konz.hasIniChoice, true);
  assert.equal(abg.hasIniChoice, true);
  for (const extKey of ['gepflegt', 'getroestet', 'wehrlos', 'flink']) {
    const def = STATUS_DEFS.find(d => d.k === extKey);
    assert.ok(def, `Missing optional STATUS_DEF ${extKey}`);
    assert.equal(def.extended, true, `${extKey} must stay extended: true`);
  }

  // Positive Evergreen runtime effects
  resetFresh();
  S.statusEffects.gestaerkt = { active: true, stacks: 2 };
  S.statusEffects.beweglich = { active: true, stacks: 1 };
  S.statusEffects.konzentriert = { active: true, stacks: 1, iniDir: 0 };
  S.statusEffects.entschlossen = { active: true, stacks: 1 };
  invalidateModsCache(S);
  let M = calcActiveMods(S);
  assert.equal(sumDmgInPool(M, 'lp'), -2);
  assert.equal(M.bst, 1);
  assert.equal(M.ini, 0, 'konzentriert iniDir=0 must give 0 Initiative');
  assert.equal(sumDmgInPool(M, 'mlp'), -1);
  assert.equal(getScalingAdvForAttr('ST', M, S).net, 2);
  assert.equal(getScalingAdvForAttr('KO', M, S).net, 2);
  assert.equal(getScalingAdvForAttr('PR', M, S).net, 1);
  assert.equal(getScalingAdvForAttr('GW', M, S).net, 1);
  assert.equal(getScalingAdvForAttr('WA', M, S).net, 1);
  assert.equal(getScalingAdvForAttr('IN', M, S).net, 1);
  assert.equal(getScalingAdvForAttr('AU', M, S).net, 1);
  assert.equal(getScalingAdvForAttr('WK', M, S).net, 1);
  assert.equal(getAdvDisForContext({ attrKey: 'ST' }, M, S).autoAdv, 2);
  assert.equal(getAdvDisForContext({ attrKey: 'WA' }, M, S).autoAdv, 1);

  // Negative counterparts + abgelenkt +10 / -10 / 0
  resetFresh();
  S.statusEffects.geschwaecht = { active: true, stacks: 1 };
  S.statusEffects.eingeschraenkt = { active: true, stacks: 2 };
  S.statusEffects.abgelenkt = { active: true, stacks: 1, iniDir: 1 };
  S.statusEffects.verunsichert = { active: true, stacks: 2 };
  invalidateModsCache(S);
  M = calcActiveMods(S);
  assert.equal(sumDmgInPool(M, 'lp'), 1);
  assert.equal(M.bst, -2);
  assert.equal(M.ini, 10, 'abgelenkt iniDir=1 must give +10 Initiative');
  assert.equal(sumDmgInPool(M, 'mlp'), 2);
  assert.equal(getScalingAdvForAttr('ST', M, S).net, -1);
  assert.equal(getScalingAdvForAttr('GW', M, S).net, -2);
  assert.equal(getScalingAdvForAttr('WA', M, S).net, -1);
  assert.equal(getScalingAdvForAttr('AU', M, S).net, -2);
  assert.equal(getAdvDisForContext({ attrKey: 'AU' }, M, S).autoDis, 2);

  S.statusEffects.abgelenkt.iniDir = -1;
  invalidateModsCache(S);
  assert.equal(calcActiveMods(S).ini, -10);
  S.statusEffects.abgelenkt.iniDir = 0;
  invalidateModsCache(S);
  assert.equal(calcActiveMods(S).ini, 0);
});

test('Scaling formulas apply bonus, clamp >= 0, do not stack with Test advantages, preserve legacy tokens, and keep base/LP/mLP/Ini untouched', () => {
  resetFresh();
  const baseWA = getAttrTot('WA', null, S);
  const baseST = getAttrTot('ST', null, S);
  const baseLp = getLpMax(null, S);
  const baseMlp = getMlpMax(null, S);
  const baseIni = getIniTot(null, S);

  S.statusEffects.konzentriert = { active: true, stacks: 1, iniDir: 0 };
  invalidateModsCache(S);
  const M = calcActiveMods(S);
  assert.equal(getAttrTot('WA', M, S), baseWA);
  assert.equal(getAttrTot('ST', M, S), baseST);
  assert.equal(getLpMax(M, S), baseLp);
  assert.equal(getMlpMax(M, S), baseMlp);
  assert.equal(getIniTot(M, S), baseIni);

  const f = evalDynamicFormula('WA/10', M, S);
  assert.equal(f.ok, true);
  assert.equal(f.value, 5, 'WA=40 + 1 scaling adv (+10) => 50 / 10 = 5');
  assert.equal(f.hasScalingMod, true);

  const rtf = renderDynamicRtfHtml('Reichweite {{WA/10}} m', M, S);
  assert.match(rtf, /is-scaled/);
  assert.match(rtf, />5</);

  // Clamp >= 0 when scaling disadvantages push attribute below 0
  S.attributes.WA.vw = 10;
  S.statusEffects.konzentriert = { active: false, stacks: 1 };
  S.statusEffects.abgelenkt = { active: true, stacks: 2, iniDir: 0 };
  invalidateModsCache(S);
  const fClamp = evalDynamicFormula('WA/10', calcActiveMods(S), S);
  assert.equal(fClamp.ok, true);
  assert.equal(fClamp.value, 0, 'WA=10 - 15 => clamped to 0');

  // Non-stacking between Test-Vorteil and Skalierungs-Vorteil tokens (field is `effects`)
  resetFresh();
  S.powers.push({
    id: 'pw_tok',
    name: 'Token-Testkraft',
    tier: 'marginal',
    sp: 1,
    applyMods: true,
    effects: '[+2 Test-Vorteil (WA)] [+2 Skalierungs-Vorteil (WA)]'
  });
  invalidateModsCache(S);
  const scaleToks = parseScalingAdvDisTokens('[+2 Test-Vorteil (WA)] [+2 Skalierungs-Vorteil (WA)]', S);
  assert.equal(scaleToks.length, 1);
  assert.equal(scaleToks[0].val, 2);
  const M2 = calcActiveMods(S);
  assert.equal(getScalingAdvForAttr('WA', M2, S).net, 2, 'Test token must NOT stack onto scaling');
  const testCtx = getAdvDisForContext({ attrKey: 'WA' }, M2, S);
  assert.equal(testCtx.autoAdv, 2, 'Scaling token must NOT stack onto Test advantages');
  assert.equal(testCtx.autoDis, 0);
  assert.equal(getAttrTot('WA', M2, S), 40);
  assert.equal(getIniTot(M2, S), baseIni);

  // Legacy `[+1 Vorteil (WA)]` stays 100% backward-compatible as Test-Vorteil only
  resetFresh();
  S.powers.push({
    id: 'pw_legacy',
    name: 'Legacy-Kraft',
    tier: 'marginal',
    sp: 1,
    applyMods: true,
    effects: '[+1 Vorteil (WA)]'
  });
  invalidateModsCache(S);
  const M3 = calcActiveMods(S);
  assert.equal(getAdvDisForContext({ attrKey: 'WA' }, M3, S).autoAdv, 1, 'Legacy token must act as Test-Vorteil');
  assert.equal(getScalingAdvForAttr('WA', M3, S).net, 0, 'Legacy token must NOT act as Skalierungs-Vorteil');
});

test('Vorbereitung applies 1V/2V to both tests and scaling (incl. ST/10 power damage), picks highest n, and pauses with prepPaused', () => {
  resetFresh();
  const sk = { id: 'sk_schwert', name: 'Schwertkampf', linkedAttr: 'ST', rank: 10 };
  S.skills.push(sk);
  const pwBasis = {
    id: 'pw_b1',
    name: 'Basis-Hieb',
    tier: 'basisaktion',
    sp: 0,
    actionRoll: { enabled: true, dealsEgDmg: true, mode: 'skill', skillId: sk.id, attrKey: 'ST', dmgBonus: 'ST/10' },
    notes: 'Reichweite {{ST/10}} m'
  };
  const pwLearned = {
    id: 'pw_l1',
    name: 'Klingensturm',
    tier: 'fundamental',
    sp: 2,
    actionRoll: { enabled: true, dealsEgDmg: true, mode: 'skill', skillId: sk.id, attrKey: 'ST', dmgBonus: 'ST/10' },
    notes: 'Reichweite {{ST/10}} m'
  };
  S.powers.push(pwBasis, pwLearned);

  // Attribute prep = 1V
  S.preparations = [{ id: 'p1', kind: 'attr', attrKey: 'ST', n: 1 }];
  invalidateModsCache(S);
  const m1 = calcActiveMods(S);
  assert.equal(findMatchingPreparation({ attrKey: 'ST' }, S)?.prep?.n, 1);
  assert.equal(getAdvDisForContext({ attrKey: 'ST' }, m1, S).autoAdv, 1);
  assert.equal(getScalingAdvForAttr('ST', m1, S).net, 1);
  assert.equal(evalDynamicFormula('ST/10', m1, S).value, 5);

  // Multi-match: Attr (1V) + Basisaktion (1V) + Learned Action (2V) => highest n (2) wins
  S.preparations.push(
    { id: 'p2', kind: 'action', actionName: 'Klingensturm', powerId: pwLearned.id, actionTier: 'erlernt', n: 2 },
    { id: 'p3', kind: 'action', actionName: 'Basis-Hieb', powerId: pwBasis.id, actionTier: 'basisaktion', n: 1 }
  );
  const best = findMatchingPreparation({ attrKey: 'ST', sk, powerItem: pwLearned, powerId: pwLearned.id, includeActionPreparation: true }, S);
  assert.equal(best?.prep?.n, 2, 'Highest matching preparation n must win');

  const meta = getPowerActionRollMeta(pwLearned, m1, S, 0, { prepPaused: false });
  assert.equal(meta.dmgBonusVal, 6, 'ST=40 + 2V (+15) => 55 / 10 = 5.5 => Math.round 6');
  const dmgEval = evalPowerDmgBonus('ST/10', m1, S, buildPowerScalingCtx(pwLearned, m1, S));
  assert.equal(dmgEval.hasScalingMod, true);
  assert.equal(meta.dmgBonusVal, dmgEval.val);

  // prepPaused pauses both Test and Scaling
  const metaPaused = getPowerActionRollMeta(pwLearned, m1, S, 0, { prepPaused: true });
  assert.equal(metaPaused.dmgBonusVal, 4, 'ST=40 with prepPaused => 4');
  assert.equal(getScalingAdvForAttr('ST', m1, S, { powerItem: pwLearned, prepPaused: true }).net, 0);
});

test('Custom status roll_mod (scale_adv/dis, both_adv/dis) and alias to Evergreen (incl. 3-way iniDir) work', () => {
  resetFresh();
  S.customStatusDefs = [
    {
      k: 'cs_scale_up',
      name: 'Fokus-Aura',
      stackable: true,
      modules: [{ type: 'roll_mod', scope: 'attr', attrKeys: ['WA'], kind: 'scale_adv', val: 2 }]
    },
    {
      k: 'cs_both_dn',
      name: 'Bleiern',
      stackable: true,
      modules: [{ type: 'roll_mod', scope: 'attr', attrKeys: ['WA'], kind: 'both_dis', val: 1 }]
    },
    {
      k: 'cs_alias_str',
      name: 'Kraftsegen',
      stackable: true,
      modules: [{ type: 'alias', keys: ['gestaerkt'] }]
    },
    {
      k: 'cs_alias_konz',
      name: 'Geistesklar',
      stackable: true,
      modules: [{ type: 'alias', keys: ['konzentriert'] }]
    }
  ];
  S.statusEffects = {
    cs_scale_up: { active: true, stacks: 1 },
    cs_both_dn: { active: true, stacks: 1 },
    cs_alias_str: { active: true, stacks: 1 },
    cs_alias_konz: { active: true, stacks: 1, iniDir: 0 }
  };
  invalidateModsCache(S);
  const M = calcActiveMods(S);
  // WA scaling: +2 (Fokus-Aura) - 1 (Bleiern) + 1 (alias konzentriert) = +2
  assert.equal(getScalingAdvForAttr('WA', M, S).net, 2);
  // WA test: -1 (Bleiern) + 1 (alias konzentriert) => adv=1, dis=1
  const waTest = getAdvDisForContext({ attrKey: 'WA' }, M, S);
  assert.equal(waTest.autoAdv, 1);
  assert.equal(waTest.autoDis, 1);
  // Alias to konzentriert with iniDir: 0 must NOT add +10 Ini or +0 source entry
  assert.equal(M.ini, 0, 'Alias to konzentriert with iniDir=0 must give 0 Initiative');
  assert.equal(M.src.ini.length, 0, 'Alias with iniDir=0 must not push +0 Ini source');
  // Alias to gestaerkt: incoming physical dmg -1, ST scaling +1, ST test +1
  assert.equal(sumDmgInPool(M, 'lp'), -1);
  assert.equal(getScalingAdvForAttr('ST', M, S).net, 1);
  assert.equal(getAdvDisForContext({ attrKey: 'ST' }, M, S).autoAdv, 1);
});

test('performFullRest handles gepflegt, getroestet and getroestet + unruhe', () => {
  resetFresh();
  S.secondary.lpCurrent = 0;
  S.secondary.mlpCurrent = 0;
  S.secondary.lpRegenOvr = '';
  S.secondary.mlpRegenOvr = '';
  S.statusEffects.gepflegt = { active: true, stacks: 2 };
  S.statusEffects.getroestet = { active: true, stacks: 1 };
  invalidateModsCache(S);
  performFullRest();
  assert.equal(S.secondary.lpCurrent, 10, 'gepflegt must double LP regen (5 -> 10)');
  assert.equal(S.statusEffects.gepflegt.active, true);
  assert.equal(S.statusEffects.gepflegt.stacks, 1, 'gepflegt must consume 1 stack');
  assert.equal(S.secondary.mlpCurrent, 10, 'getroestet must double mLP regen (5 -> 10)');
  assert.equal(S.statusEffects.getroestet.active, false, 'getroestet stack 1 -> inactive');

  // With unruhe: mLP -2, getroestet NOT consumed
  resetFresh();
  S.secondary.mlpCurrent = 10;
  S.secondary.mlpRegenOvr = '';
  S.statusEffects.unruhe = { active: true, stacks: 1 };
  S.statusEffects.getroestet = { active: true, stacks: 2 };
  invalidateModsCache(S);
  performFullRest();
  assert.equal(S.secondary.mlpCurrent, 8, 'unruhe reduces mLP by 2');
  assert.equal(S.statusEffects.unruhe.active, false);
  assert.equal(S.statusEffects.getroestet.active, true);
  assert.equal(S.statusEffects.getroestet.stacks, 2, 'getroestet stack must be preserved during unruhe');
});

test('getFlinkHitDisadvantage returns stacks for active flink status', () => {
  resetFresh();
  assert.equal(getFlinkHitDisadvantage(S).dis, 0);
  S.statusEffects.flink = { active: true, stacks: 2 };
  assert.equal(getFlinkHitDisadvantage(S).dis, 2);
});

test('data/powers-library.json contains only the 14 Basisaktionen and 3 Generische Augmente with valid schema', () => {
  const rawJson = readFileSync(new URL('../data/powers-library.json', import.meta.url), 'utf8');
  assert.doesNotMatch(rawJson, /Gegener|Vorbeitung|Heilungfortschritt|Traumas\b/);
  const data = JSON.parse(rawJson);
  assert.equal(Array.isArray(data.packs), true);
  assert.equal(data.packs.length, 2, 'Must contain exactly 2 packs');

  const basis = data.packs.find(p => p.id === 'basisaktionen');
  const generic = data.packs.find(p => p.id === 'generische_augmente');
  assert.ok(basis, 'Missing basisaktionen pack');
  assert.ok(generic, 'Missing generische_augmente pack');
  assert.equal(basis.powers.length, 14, 'basisaktionen must have 14 powers');
  assert.equal(basis.augments.length, 0, 'basisaktionen must have 0 augments');
  assert.equal(generic.powers.length, 0, 'generische_augmente must have 0 powers');
  assert.equal(generic.augments.length, 3, 'generische_augmente must have 3 augments');

  const expectedIds = [
    'umwf0mjhyrjyv', 'umwf0xashy34p', 'umwf10seb41yk', 'umwf12rovzeoq',
    'umwf122m2xa2r', 'umwf144s7p1fg', 'umwf14v9u21j7', 'umwf15fxv0562',
    'umwf16wejjxwa', 'umwf1dkamg8t6', 'basis_risiko', 'basis_bewegung',
    'basis_pflege', 'basis_trost'
  ];
  for (const id of expectedIds) {
    assert.ok(basis.powers.some(p => p.id === id), `Missing preserved/new basis ID ${id}`);
  }

  for (const p of basis.powers) {
    assert.ok(PW_TIERS[p.tier], `Invalid tier on ${p.name}: ${p.tier}`);
    const n = normPwEntry(p, false);
    assert.equal(n.tier, p.tier);
    for (const sub of p.actionSubs || []) {
      assert.ok(DEF_ACTION_SUBS.includes(sub), `Invalid actionSub ${sub} on ${p.name}`);
    }
    if (Array.isArray(p.fxStatusSpecs) && p.fxStatusSpecs.length) {
      assert.ok(p.fxStatusSpecs[0].statusKey || (p.fxStatusSpecs[0].statusKeys || []).length, `Missing statusKey on ${p.name}`);
    }
  }

  const byName = new Map(basis.powers.map(p => [p.name, p]));
  assert.equal(byName.get('Schub').fxStatusSpecs[0].mode, 'choice');
  assert.equal(byName.get('Schub').fxStatusSpecs[0].choices?.length, 4);
  assert.equal(byName.get('Risiko').fxStatusSpecs[0].statusKey, 'wehrlos');
  assert.equal(byName.get('Pflege').fxStatusSpecs[0].statusKey, 'gepflegt');
  assert.equal(byName.get('Trost').fxStatusSpecs[0].statusKey, 'getroestet');

  const gByName = new Map(generic.augments.map(a => [a.name, a]));
  const sorg = normPwEntry(gByName.get('Sorgfältige Vorbereitung'), true);
  assert.equal(sorg.tier, 'fundamental');
  assert.equal(sorg.sp, 2, 'Sorgfältige Vorbereitung must cost 2 SP');
  const flinkAug = normPwEntry(gByName.get('Flink'), true);
  assert.equal(flinkAug.tier, 'marginal');
  assert.equal(flinkAug.sp, 1);
  assert.equal(flinkAug.fxStatusSpecs[0].statusKey, 'flink');
  assert.equal(flinkAug.fxStatusSpecs[0].stacks, '2');

  // Also test normStatusSpec legacy key fallback
  const legacySpec = normStatusSpec({ key: 'wehrlos', durType: 'turnStart', durN: 1 });
  assert.equal(legacySpec.statusKey, 'wehrlos');
});

test('getAllLibraryPacks cloud guard skips deprecated basics/expertise/aug_basis_* packs', () => {
  const rawData = JSON.parse(readFileSync(new URL('../data/powers-library.json', import.meta.url), 'utf8'));
  PWLIB.repoPacks = rawData.packs;
  PWLIB.cloudPacks = [
    { id: 'basics', name: 'Basics', updatedAt: '01.01.2026, 10:00', powers: [{ id: 'old1', name: 'Alt' }], augments: [] },
    { id: 'expertise', name: 'Expertise', updatedAt: '01.01.2026, 10:00', powers: [{ id: 'old2', name: 'Alt2' }], augments: [] },
    { id: 'aug_basis_old', name: 'Alt Aug', updatedAt: '31.12.2026, 23:59', powers: [], augments: [{ id: 'old_a', name: 'AltAug' }] },
    { id: 'custom_campaign_pack', name: 'Kampagnenpaket', updatedAt: '01.01.2026, 10:00', powers: [{ id: 'cp1', name: 'Kampagnenkraft' }], augments: [] }
  ];
  const merged = getAllLibraryPacks();
  const ids = merged.map(p => p.id);
  assert.ok(ids.includes('basisaktionen'));
  assert.ok(ids.includes('generische_augmente'));
  assert.ok(ids.includes('custom_campaign_pack'));
  assert.ok(!ids.includes('basics'), 'Deprecated basics cloud pack must be skipped');
  assert.ok(!ids.includes('expertise'), 'Deprecated expertise cloud pack must be skipped');
  assert.ok(!ids.includes('aug_basis_old'), 'Deprecated aug_basis_* cloud pack must be skipped');
});

test('Studio library & Wiki/Glossary/Tips smoke renders and rules alignment', () => {
  const rawData = JSON.parse(readFileSync(new URL('../data/powers-library.json', import.meta.url), 'utf8'));
  PWLIB.repoPacks = rawData.packs;
  PWLIB.cloudPacks = [];
  PWLIB.tab = 'basis';
  PWLIB.search = '';
  PWLIB.filterArt = '';
  PWLIB.filterGroup = '';
  PWLIB.filterTier = '';

  const basisHtml = renderPwLibPackListHtml();
  assert.match(basisHtml, /Schub/);
  assert.match(basisHtml, /Wendung/);
  assert.match(basisHtml, /Pflege/);
  assert.match(basisHtml, /Trost/);
  assert.match(basisHtml, /st-pwlib-/);
  assert.doesNotMatch(basisHtml, /[\u{1F300}-\u{1FAFF}]/u, 'Power library list must not render emojis');

  PWLIB.tab = 'generic';
  const genHtml = renderPwLibPackListHtml();
  assert.match(genHtml, /Bewegungsstufe/);
  assert.match(genHtml, /Flink/);
  assert.match(genHtml, /Sorgfältige Vorbereitung/);
  assert.doesNotMatch(genHtml, /[\u{1F300}-\u{1FAFF}]/u, 'Generic augments list must not render emojis');

  const diceWiki = renderInfoDiceWikiHtml();
  assert.match(diceWiki, /Skalierungs-Vor-\/Nachteile/);
  assert.match(diceWiki, /\{\{WA\/10\}\} = 5 m/);
  assert.match(diceWiki, /Hauptattribut \/ Basisaktion/);

  const crashHtml = renderInfoCrashcourseWikiHtml();
  assert.match(crashHtml, /üblicherweise nicht für Kampfsituationen geeignet/);
  assert.match(crashHtml, /Evergreen-Statuseffekte/);
  assert.match(crashHtml, /Abwehrreaktion/);
  assert.match(crashHtml, /Überbrückung/);
  assert.match(crashHtml, /1×\/Spielrunde/);

  assert.match(PW_ACTION_TIPS.Einsatz, /üblicherweise nicht für Kampfsituationen geeignet/);
  for (const k of ['Abwehrreaktion', 'Wurfmanipulation', 'Limitiert', 'Überbrückung']) {
    assert.ok(PW_ACTION_TIPS[k], `Missing PW_ACTION_TIPS.${k}`);
  }
  assert.ok(GLOSSARY.some(([t]) => t === 'Test-Vorteile'));
  assert.ok(GLOSSARY.some(([t]) => t === 'Skal.-Vorteile'));
  assert.ok(GLOSSARY.some(([t]) => t === 'Abwehrreaktion'));
  assert.ok(GLOSSARY.some(([t]) => t === 'Wendung'));
});

test('Power library enforces strict name uniqueness & supports A (replaceInPlace), B (renameOld), and C (renameNew) import modes', () => {
  resetFresh();
  const secAlt = { id: 'sec_alt', name: 'Alte Sektion', color: '', bgColor: '', collapsed: true, filterArt: '', parentSectionId: '' };
  const secKampf = { id: 'sec_kampf', name: 'Kampf', color: '', bgColor: '', collapsed: true, filterArt: '', parentSectionId: '' };
  const secMagie = { id: 'sec_magie', name: 'Magie', color: '', bgColor: '', collapsed: true, filterArt: '', parentSectionId: '' };
  S.powerSections = [secAlt, secKampf, secMagie];
  S.powers = [
    normPwEntry({ id: 'existing_p1', templateId: 'tpl_schub', name: 'Schub', desc: 'Alt-Text', sectionId: 'sec_alt' }, false),
    normPwEntry({ id: 'existing_p2', templateId: 'tpl_other', name: 'Anker', desc: 'Bleibt', sectionId: 'sec_alt' }, false)
  ];
  S.augments = [
    normPwEntry({ id: 'existing_a_link', templateId: 'tpl_link', name: 'Verknüpft', parentPowerId: 'existing_p1', sectionId: '' }, true),
    normPwEntry({ id: 'existing_a1', templateId: 'tpl_flink', name: 'Flink', isGeneric: true, allowDuplicate: false, sectionId: '' }, true),
    normPwEntry({ id: 'existing_a_dup', templateId: 'tpl_bew', name: 'Bewegungsstufe', isGeneric: true, allowDuplicate: true, sectionId: 'sec_alt' }, true)
  ];

  // 1. Strict global uniqueness across powers & augments (incl. allowDuplicate & cross-type)
  assert.ok(findDuplicatePwEntry('Bewegungsstufe'), 'allowDuplicate must NOT bypass strict uniqueness');
  assert.ok(findDuplicatePwEntry('Schub', 'existing_a1'), 'Cross-type power<->augment name collision must be detected');
  assert.ok(findDuplicatePwEntry('Flink', 'existing_p2'), 'Cross-type augment<->power name collision must be detected');

  const fakeInp = {
    value: 'Schub',
    dataset: { pwf: 'power:existing_p2:name', prevName: 'Anker' },
    classList: { remove: () => {} },
    parentElement: { querySelector: () => null }
  };
  UI.modal = null;
  UI.dupPwWarn = null;
  assert.equal(enforceUniquePwName(fakeInp), false, 'enforceUniquePwName must block duplicate names');
  assert.equal(fakeInp.value, 'Anker', 'Input value must be reverted to prevName');
  assert.equal(S.powers[1].name, 'Anker', 'Sheet item name must stay reverted');
  assert.equal(UI.modal, 'dupPwName', 'enforceUniquePwName must open dupPwName modal');
  UI.modal = null;
  UI.dupPwWarn = null;

  // 2. collectPowerPackExistingMatches detects conflicts strictly (incl. allowDuplicate & cross-type)
  const testPack = {
    id: 'test_pack',
    name: 'Testpaket',
    sections: [{ id: 'pk_sec_1', name: 'Paket-Ordner', parentSectionId: '' }],
    powers: [
      { id: 'p_dup_name', name: 'Schub', desc: 'Neu-Text', sectionId: 'pk_sec_1' },
      { id: 'p_cross', name: 'Flink', desc: 'Cross-Type-Test', sectionId: 'pk_sec_1' },
      { id: 'p_new', templateId: 'tpl_neu', name: 'Sturmstoß', sectionId: 'pk_sec_1' },
      { id: 'p_root', templateId: 'tpl_root', name: 'Wacht', sectionId: 'pk_sec_1' }
    ],
    augments: [
      { id: 'a_dup_tid', templateId: 'tpl_flink', name: 'Anderer Name', isGeneric: true, allowDuplicate: false },
      { id: 'a_allow_dup', templateId: 'tpl_bew', name: 'Bewegungsstufe', desc: 'Neu-Bew', isGeneric: true, allowDuplicate: true }
    ]
  };
  const matchRes = collectPowerPackExistingMatches(testPack);
  assert.equal(matchRes.duplicates.length, 4, 'Should detect Schub, cross-type Flink, templateId tpl_flink, and Bewegungsstufe');
  assert.equal(matchRes.newCount, 2, 'Only Sturmstoß and Wacht are truly new');
  assert.equal(matchRes.totalCount, 6);

  // 3. Option A: replaceInPlace replaces existing entries at exact index & section while importing new items into target sections
  const resReplace = importPowerPackIntoSheet(
    {
      id: 'rep_pack',
      name: 'Replace',
      sections: [{ id: 'pk_sec_1', name: 'Paket-Ordner', parentSectionId: '' }],
      powers: [
        { id: 'p_dup_name', name: 'Schub', desc: 'Ersetzt-Text', sectionId: 'pk_sec_1' },
        { id: 'p_new', templateId: 'tpl_neu', name: 'Sturmstoß', sectionId: 'pk_sec_1' },
        { id: 'p_root', templateId: 'tpl_root', name: 'Wacht', sectionId: 'pk_sec_1' }
      ],
      augments: [
        { id: 'a_allow_dup', templateId: 'tpl_bew', name: 'Bewegungsstufe', desc: 'Ersetzt-Bew', isGeneric: true, allowDuplicate: true }
      ]
    },
    {
      dedupeMode: 'replaceInPlace',
      targetSectionId: 'sec_kampf',
      itemSectionMap: {
        'power:p_new': 'sec_magie',
        'power:p_root': '__root__'
      },
      silent: true
    }
  );
  assert.equal(resReplace.addedSec, 0, 'Flattened direct section import must not create extra pack subsections');
  assert.equal(resReplace.updatedPw, 2, 'Existing Schub and Bewegungsstufe must be replaced in place');
  assert.equal(resReplace.addedPw, 2, 'New Sturmstoß and Wacht must be added');
  assert.equal(S.powers[0].id, 'existing_p1', 'Array index 0 and id must stay unchanged');
  assert.equal(S.powers[0].name, 'Schub');
  assert.equal(S.powers[0].desc, 'Ersetzt-Text');
  assert.equal(S.powers[0].sectionId, 'sec_alt', 'Existing power must stay in its original section');
  assert.equal(S.augments.find(a => a.id === 'existing_a_link')?.parentPowerId, 'existing_p1', 'Linked augment must remain attached');
  assert.equal(secAlt.collapsed, true, 'Untouched replaced section keeps collapsed state');
  assert.equal(secMagie.collapsed, false, 'Target section of new item must expand');
  assert.equal(S.powers.find(p => p.name === 'Sturmstoß')?.sectionId, 'sec_magie');
  assert.equal(S.powers.find(p => p.name === 'Wacht')?.sectionId, '');
  const bewAfterRep = S.augments.find(a => a.id === 'existing_a_dup');
  assert.equal(bewAfterRep?.desc, 'Ersetzt-Bew');
  assert.equal(bewAfterRep?.sectionId, 'sec_alt', 'Replaced augment must stay in original section');

  // 4. Option B: renameOld renames existing to (Alt) / (Alt 2) and imports new with clean original name into targetSectionId
  const singleSchub = { id: 'p_single', name: 'Schub', desc: 'Version 2', powers: [{ id: 's1', name: 'Schub', desc: 'Version 2' }], augments: [] };
  const resAlt1 = importPowerPackIntoSheet(singleSchub, { dedupeMode: 'renameOld', targetSectionId: 'sec_kampf', silent: true });
  assert.equal(resAlt1.renamedOld, 1);
  assert.equal(resAlt1.addedPw, 1);
  assert.equal(S.powers[0].name, 'Schub (Alt)');
  assert.equal(S.powers[0].templateId, '', 'Renamed (Alt) power must clear templateId');
  assert.equal(S.powers[0].sectionId, 'sec_alt');
  const schubV2 = S.powers.find(p => p.name === 'Schub');
  assert.equal(schubV2?.desc, 'Version 2');
  assert.equal(schubV2?.sectionId, 'sec_kampf');
  assert.equal(secKampf.collapsed, false);

  const resAlt2 = importPowerPackIntoSheet(
    { id: 'p_single2', name: 'Schub V3', powers: [{ id: 's2', name: 'Schub', desc: 'Version 3' }], augments: [] },
    { dedupeMode: 'renameOld', targetSectionId: 'sec_magie', silent: true }
  );
  assert.equal(resAlt2.renamedOld, 1);
  assert.ok(S.powers.some(p => p.name === 'Schub (Alt)'));
  assert.ok(S.powers.some(p => p.name === 'Schub (Alt 2)'));
  assert.equal(S.powers.find(p => p.name === 'Schub')?.desc, 'Version 3');

  // 5. Option C: renameNew keeps existing untouched and appends (Neu) / (Neu 2) to imported items (incl. Bewegungsstufe)
  const resNeu1 = importPowerPackIntoSheet(
    {
      id: 'neu_pack',
      name: 'Neu',
      powers: [{ id: 'n1', templateId: 'tpl_neu_p', name: 'Schub', desc: 'Fresh 1' }],
      augments: [{ id: 'na1', templateId: 'tpl_bew', name: 'Bewegungsstufe', desc: 'Fresh Bew', isGeneric: true, allowDuplicate: true }]
    },
    { dedupeMode: 'renameNew', targetSectionId: 'sec_kampf', silent: true }
  );
  assert.equal(resNeu1.renamedNew, 2);
  assert.equal(S.powers.find(p => p.name === 'Schub')?.desc, 'Version 3', 'Existing Schub must remain untouched');
  const schubNeu = S.powers.find(p => p.name === 'Schub (Neu)');
  assert.equal(schubNeu?.desc, 'Fresh 1');
  assert.equal(schubNeu?.templateId, '');
  assert.equal(schubNeu?.sectionId, 'sec_kampf');
  const bewNeu = S.augments.find(a => a.name === 'Bewegungsstufe (Neu)');
  assert.ok(bewNeu, 'Generic augment Bewegungsstufe must receive (Neu) suffix');
  assert.equal(bewNeu?.sectionId, 'sec_kampf');

  const resNeu2 = importPowerPackIntoSheet(
    { id: 'neu_pack2', name: 'Neu 2', powers: [{ id: 'n2', name: 'Schub', desc: 'Fresh 2' }], augments: [] },
    { dedupeMode: 'renameNew', targetSectionId: 'sec_kampf', silent: true }
  );
  assert.equal(resNeu2.renamedNew, 1);
  assert.equal(S.powers.find(p => p.name === 'Schub (Neu 2)')?.desc, 'Fresh 2');

  // Verify zero duplicate names exist across ALL powers and augments combined
  const allNames = [...S.powers, ...S.augments].map(x => String(x.name || '').trim().toLowerCase().replace(/\s+/g, ' '));
  assert.equal(new Set(allNames).size, allNames.length, 'Every power and augment name must stay globally unique');

  // 6. UI render tests: footer target section, per-item select on selected row, options dropdown & calm A/B/C prompt
  PWLIB.repoPacks = [testPack];
  PWLIB.cloudPacks = [];
  PWLIB.tab = 'packs';
  PWLIB.search = '';
  PWLIB.filterTier = '';
  PWLIB.filterArt = '';
  PWLIB.filterGroup = '';
  PWLIB.dedupeMode = 'ask';
  PWLIB.openPacks = { test_pack: true };
  PWLIB.selPwIds = { p_new: true };
  PWLIB.selAugIds = {};
  PWLIB.selSecIds = {};
  PWLIB.targetSecId = 'sec_kampf';
  PWLIB.itemTargetSecs = { 'power:p_new': 'sec_magie' };
  PWLIB.pendingImport = {
    label: 'Testpaket',
    jobs: [],
    duplicates: matchRes.duplicates,
    newCount: matchRes.newCount,
    totalCount: matchRes.totalCount,
    clearSelAfter: true
  };
  PWLIB.newSecOpen = true;
  PWLIB.newSecName = 'Favoriten';

  const optsHtml = renderPwLibImportOptsHtml({ includeTarget: true });
  assert.match(optsHtml, /value="ask"/);
  assert.match(optsHtml, /value="replaceInPlace"/);
  assert.match(optsHtml, /value="renameOld"/);
  assert.match(optsHtml, /value="renameNew"/);
  assert.match(optsHtml, /value="skipExisting"/);
  assert.doesNotMatch(optsHtml, /[\u{1F300}-\u{1FAFF}]/u, 'Options HTML must not render emojis');

  const listHtml = renderPwLibPackListHtml();
  assert.match(listHtml, /data-pwlib-item-sec="power:p_new"/, 'Selected row must render per-item section selector');
  assert.doesNotMatch(listHtml, /[\u{1F300}-\u{1FAFF}]/u, 'Pack list must not render emojis');

  const footHtml = renderPwLibFooterInnerHtml('packs');
  assert.match(footHtml, /data-pwlib-sel="targetSecId"/, 'Footer must include visible target section selector');
  assert.match(footHtml, /data-action="pwlib-open-new-sec"/, 'Footer must include + Neue Sektion button');
  assert.match(footHtml, /data-action="pwlib-confirm-import" data-mode="replaceInPlace"/);
  assert.match(footHtml, /An ihrer Stelle ersetzen/);
  assert.match(footHtml, /data-action="pwlib-confirm-import" data-mode="renameOld"/);
  assert.match(footHtml, /Alte als „\(Alt\)“ \+ neu importieren/);
  assert.match(footHtml, /data-action="pwlib-confirm-import" data-mode="renameNew"/);
  assert.match(footHtml, /Neue als „\(Neu\)“ importieren/);
  assert.match(footHtml, /data-action="pwlib-confirm-import" data-mode="skipExisting"/);
  assert.match(footHtml, /Nur neue importieren \(2\)/);
  assert.match(footHtml, /data-action="pwlib-cancel-import"/);
  assert.match(footHtml, /id="pwlibNewSecNameInp"/);
  assert.match(footHtml, /data-action="pwlib-create-sec"/);
  assert.doesNotMatch(footHtml, /st-tone-warn/, 'Duplicate prompt must be calm, not a warning tone');
  assert.doesNotMatch(footHtml, /alertTriangle/, 'Duplicate prompt must not use warning triangle');
  assert.doesNotMatch(footHtml, /[\u{1F300}-\u{1FAFF}]/u, 'Footer must not render emojis');

  // Cleanup transient PWLIB & UI fields
  PWLIB.pendingImport = null;
  PWLIB.newSecOpen = false;
  PWLIB.newSecName = '';
  PWLIB.selPwIds = {};
  PWLIB.itemTargetSecs = {};
  PWLIB.targetSecId = '';
  PWLIB.openPacks = {};
  UI.modal = null;
  UI.dupPwWarn = null;
});

console.log(`ALL ${passed} scaling/evergreen/library tests passed.`);

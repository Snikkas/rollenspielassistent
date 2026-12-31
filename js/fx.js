import { ATTRS, PW_TIERS, SK_RANKS, STATUS_DEFS, STATUS_DUR_TYPES, ACTION_WEIGHTS, DEF_ACTION_SUBS, PW_ACTION_WEIGHT_LABELS } from './constants.js';
import { uid, esc, toInt, clone } from './utils.js';
import { icon } from './icons.js';
import { hooks } from './ui-hooks.js';
import {
  S, UI, CLOUD, DUEL, LIVE_TAB_ID, normIniDir, fmtIniDirLabel, getPwMainArts, getPwTermTip, findStatusDef, getAllStatusDefs, normCustomStatusDef, normXferEntry, normXferList, getStatusSpecKeys, getStatusSpecStacksForKey, getPowerRollSummaryList, getConflictingStatusKeysForSpec, guardStatusOpsNoConflict, isEnemySheet, getEnemyMeta, getCharOwner, canManageCampaign, canSeeEnemyInDice, resolveSheetCampaignId, canUserViewCampaignTarget, toast, logChron, save
} from './state.js';
import {
  findPwItem, getActivePwUseCosts, getResLabel, getEffectivePoolCap, invalidateModsCache, withPoolSync, parseStatusTokens, getReservablePwCosts, getAvailableUseResources, getSecCol, evalDynamicFormula, calcActiveMods, getAttrTot, getAdvDisForContext, getLpRegen, getMlpRegen, getStatusDamageMods, isApScaling, isMapScaling, getLpMax, getMlpMax
} from './calc.js';
import { applyCloudResourceDelta, applyCloudStatusOps, broadcastSheetStatuses, broadcastSheetResources, flushCloudSyncNow, sendLiveBroadcast, getCachedForeignSheet, publishLiveRoll, isOpenSheetMatching, isEditableOpenSheet } from './cloud.js';

export const DUR_MODES = [
  { k:'phaseEnd', l:'Bis Rundenende' },
  { k:'phases', l:'X Runden (Rundenende)' },
  { k:'phaseStart', l:'Bis Anfang von X Runden' },
  { k:'turns', l:'X eigene Züge (Zugende)' },
  { k:'turnEnd', l:'Bis Ende von X Zügen' },
  { k:'turnStart', l:'Bis Anfang von X Zügen' },
  { k:'nextOwnTurn', l:'Bis Ende des nächsten eigenen Zuges' },
  { k:'pauseStart', l:'Bis Anfang der nächsten Pause' },
  { k:'pauseEnd', l:'Bis Ende der nächsten Pause' },
  { k:'restStart', l:'Bis Anfang der nächsten Erholsamen Rast' },
  { k:'restEnd', l:'Bis Ende der nächsten Erholsamen Rast' },
  { k:'manual', l:'Ohne Timer (∞ / manuell)' }
];

export function normDurMode(raw){
  const m = String(raw || '').trim();
  if(m === 'until_pause') return 'pauseStart';
  if(m === 'until_rest') return 'restStart';
  return DUR_MODES.some(d => d.k === m) ? m : 'phases';
}

export function normStatusDurType(raw){
  const m = String(raw || '').trim();
  if(m === 'until_pause') return 'pauseStart';
  if(m === 'until_rest') return 'restStart';
  return m;
}

export function getActiveXferList(it){
  if(!it || !it.fxXferOn) return [];
  if(Array.isArray(it.fxXferList) && it.fxXferList.length){
    return normXferList(it.fxXferList);
  }
  const legacy = normXferEntry({
    id: 'legacy_xfer',
    kind: it.fxXferKind === 'dis' ? 'dis' : 'adv',
    scope: it.fxXferScope || 'all',
    attrKey: it.fxXferAttr || '',
    skillId: it.fxXferSkillId || '',
    n: Math.max(1, toInt(it.fxXferN, 1)),
    situativ: Boolean(it.fxXferSituativ),
    sitLabel: String(it.fxXferSitLabel || ''),
    durMode: '',
    durN: 1
  });
  return legacy ? [legacy] : [];
}

export function ensureFxState(sheet = S){
  if(!sheet || typeof sheet !== 'object') return sheet;
  if(!Array.isArray(sheet.activeFx)) sheet.activeFx = [];
  if(!sheet.burned || typeof sheet.burned !== 'object') sheet.burned = {};
  return sheet;
}

export function getBurned(res, sheet = S){
  ensureFxState(sheet);
  return Math.max(0, toInt(sheet.burned[res], 0));
}


function poolCurrent(res, sheet = S){
  if(res === 'ap') return toInt(sheet.secondary?.apCurrent, 0);
  if(res === 'map') return toInt(sheet.secondary?.mapCurrent, 0);
  if(res === 'lp') return toInt(sheet.secondary?.lpCurrent, 0);
  if(res === 'mlp') return toInt(sheet.secondary?.mlpCurrent, 0);
  if(res === 'cres') return toInt(sheet.customRes?.current, 0);
  if(res === 'bst') return toInt(sheet.bst, 0);
  if(String(res).startsWith('ex_')){
    const ex = (sheet.extraSecList || []).find(x => 'ex_' + x.id === res);
    return ex ? toInt(ex.current, 0) : 0;
  }
  if(String(res).startsWith('stres_')){
    const sk = String(res).slice(6);
    const st = sheet.statusEffects?.[sk];
    return (st && st.active) ? Math.max(0, toInt(st.stacks, 0)) : 0;
  }
  return null;
}

function setPool(res, val, sheet = S){
  const n = Math.max(0, toInt(val, 0));
  if(res === 'ap') sheet.secondary.apCurrent = n;
  else if(res === 'map') sheet.secondary.mapCurrent = n;
  else if(res === 'lp') sheet.secondary.lpCurrent = n;
  else if(res === 'mlp') sheet.secondary.mlpCurrent = n;
  else if(res === 'cres') sheet.customRes.current = n;
  else if(res === 'bst'){ sheet.bst = n; sheet.bstOvr = String(n); }
  else if(String(res).startsWith('ex_')){
    const ex = (sheet.extraSecList || []).find(x => 'ex_' + x.id === res);
    if(ex) ex.current = n;
  }else if(String(res).startsWith('stres_')){
    const sk = String(res).slice(6);
    if(!sheet.statusEffects) sheet.statusEffects = {};
    if(!sheet.statusEffects[sk]) sheet.statusEffects[sk] = { active:false, stacks:1, iniDir:1, statOvr:'', advOvr:'', source:'deploy', failCount:0, rulesPaused:false };
    if(n <= 0){
      sheet.statusEffects[sk].active = false;
      sheet.statusEffects[sk].stacks = 1;
    }else{
      sheet.statusEffects[sk].active = true;
      sheet.statusEffects[sk].stacks = n;
    }
    invalidateModsCache(sheet);
  }
}

export function addBurn(res, amt, sheet = S, why = ''){
  ensureFxState(sheet);
  const add = Math.max(0, toInt(amt, 0));
  if(!add) return;
  sheet.burned[res] = getBurned(res, sheet) + add;
  if(!sheet.burnedWhy || typeof sheet.burnedWhy !== 'object') sheet.burnedWhy = {};
  const src = String(why || '').trim();
  if(src){
    const list = Array.isArray(sheet.burnedWhy[res]) ? sheet.burnedWhy[res] : [];
    if(!list.includes(src)) list.push(src);
    sheet.burnedWhy[res] = list.slice(-6);
  }
}
export function clearBurn(res = '', sheet = S){
  ensureFxState(sheet);
  if(!sheet.burnedWhy || typeof sheet.burnedWhy !== 'object') sheet.burnedWhy = {};
  if(!res){ sheet.burned = {}; sheet.burnedWhy = {}; return; }
  delete sheet.burned[res];
  delete sheet.burnedWhy[res];
}

export function restoreBurned(res, sheet = S){
  const burned = getBurned(res, sheet);
  if(!burned) return 0;
  clearBurn(res, sheet);
  const cap = getEffectivePoolCap(res, null, sheet);
  const cur = poolCurrent(res, sheet);
  if(cur !== null) setPool(res, Math.min(cap.effMax, cur + burned), sheet);
  return burned;
}

export function durLabel(mode, n){
  const c = Math.max(1, toInt(n, 1));
  if(mode === 'manual') return '∞ (manuell)';
  if(mode === 'phaseEnd') return 'bis Rundenende';
  if(mode === 'phaseStart') return c === 1 ? 'bis Rundenanfang' : `bis Anfang in ${c} Runden`;
  if(mode === 'nextOwnTurn') return 'bis Ende des nächsten eigenen Zuges';
  if(mode === 'turnStart') return c === 1 ? 'bis Zuganfang' : `bis Anfang in ${c} Zügen`;
  if(mode === 'turnEnd' || mode === 'turns') return c === 1 ? 'bis Zugende' : `${c} Züge (Zugende)`;
  if(mode === 'pauseStart' || mode === 'until_pause') return 'bis Anfang Pause';
  if(mode === 'pauseEnd') return 'bis Ende Pause';
  if(mode === 'restStart' || mode === 'until_rest') return 'bis Anfang Erholsame Rast';
  if(mode === 'restEnd') return 'bis Ende Erholsame Rast';
  return c === 1 ? '1 Runde' : `${c} Runden`;
}

export function fxLeftLabel(fx){
  if(!fx) return '';
  if(fx.mode === 'manual') return '∞';
  if(fx.mode === 'phaseEnd') return fx.left > 0 ? 'bis Rundenende' : 'beendet';
  if(fx.mode === 'phaseStart') return fx.left <= 1 ? 'bis Rundenanfang' : `${fx.left} R. (Anfang)`;
  if(fx.mode === 'nextOwnTurn') return fx.left > 1 ? 'nächster Zug' : 'dieser Zug';
  if(fx.mode === 'turnStart') return fx.left <= 1 ? 'bis Zuganfang' : `${fx.left} Züge (Anfang)`;
  if(fx.mode === 'turnEnd' || fx.mode === 'turns') return `${Math.max(0, toInt(fx.left, 0))} Zug/Züge`;
  if(fx.mode === 'pauseStart' || fx.mode === 'until_pause') return 'Anfang Pause';
  if(fx.mode === 'pauseEnd') return 'Ende Pause';
  if(fx.mode === 'restStart' || fx.mode === 'until_rest') return 'Anfang Rast';
  if(fx.mode === 'restEnd') return 'Ende Rast';
  return `${Math.max(0, toInt(fx.left, 0))} Runde(n)`;
}

export function startLeft(mode, n){
  const c = Math.max(1, toInt(n, 1));
  if(mode === 'manual') return 0;
  if(mode === 'phaseEnd' || mode === 'pauseStart' || mode === 'pauseEnd' || mode === 'restStart' || mode === 'restEnd' || mode === 'until_pause' || mode === 'until_rest') return 1;
  if(mode === 'nextOwnTurn') return 2;
  return c;
}

export function listActiveFx(sheet = S){
  ensureFxState(sheet);
  return sheet.activeFx.filter(fx => fx && toInt(fx.left, 0) > 0);
}

export function getStatusActiveTimer(statusKey, sheet = S){
  const list = listActiveFx(sheet);
  let best = null;
  for(const fx of list){
    if(!Array.isArray(fx.statusEffects)) continue;
    if(fx.statusEffects.some(st => st && st.k === statusKey)){
      if(!best || toInt(fx.left, 0) > toInt(best.left, 0)) best = fx;
    }
  }
  return best;
}

export function detachStatusTimer(statusKey, sheet = S){
  ensureFxState(sheet);
  if(sheet.statusEffects?.[statusKey]){
    sheet.statusEffects[statusKey].source = 'manual';
  }
  let changed = false;
  sheet.activeFx = sheet.activeFx.map(fx => {
    if(!fx || !Array.isArray(fx.statusEffects)) return fx;
    const nextSt = fx.statusEffects.filter(st => st && st.k !== statusKey);
    if(nextSt.length !== fx.statusEffects.length){
      changed = true;
      if(!nextSt.length && !toInt(fx.dmg, 0) && !fx.adv) return null;
      return { ...fx, statusEffects: nextSt };
    }
    return fx;
  }).filter(Boolean);
  if(changed && sheet === S) pushFxToIni(sheet);
  invalidateModsCache(sheet);
  return changed;
}

export function setManualStatusTimer(statusKey, durMode, durN = 1, sheet = S){
  const def = findStatusDef(statusKey, sheet);
  if(!def) return false;
  ensureFxState(sheet);
  const st = sheet.statusEffects?.[statusKey];
  if(!st || !st.active) return false;
  const mode = normStatusDurType(durMode);
  detachStatusTimer(statusKey, sheet);
  if(!mode || mode === 'manual' || mode === 'default'){
    st.source = 'manual';
    return true;
  }
  const left = startLeft(mode, durN);
  if(left <= 0) return false;
  const stacks = def.stackable === false ? 1 : Math.max(1, toInt(st.stacks, 1));
  const iniDir = normIniDir(st.iniDir, def.k === 'abgelenkt' ? -1 : 1);
  st.source = 'deploy';
  upsertActiveFx({
    id: uid(),
    powerId: `manual_timer:${def.k}`,
    kind: 'status',
    name: `${def.name}${stacks > 1 ? ` ×${stacks}` : ''}`,
    mode,
    left,
    durOwner: 'target',
    casterCharId: sheet === S ? (S.charId || '') : '',
    dmg: 0,
    fromIni: true,
    createdAtMs: Date.now(),
    adv: null,
    statusEffects: [{ k: def.k, stacks, addedStacks: stacks, stackMode: 'set', iniDir }]
  }, sheet);
  if(sheet === S) pushFxToIni(sheet);
  invalidateModsCache(sheet);
  return true;
}

export function evalCustomStatusMaxStacks(def, M = null, sheet = S){
  if(!def) return null;
  if(def.stackable === false) return 1;
  const raw = String(def.maxStacksExpr || '').trim();
  if(!raw) return null;
  if(/^\d+$/.test(raw)) return Math.max(1, parseInt(raw, 10));
  const ev = evalDynamicFormula(raw, M, sheet);
  if(ev && ev.ok && Number.isFinite(ev.value)) return Math.max(1, Math.floor(ev.value));
  return null;
}

export function deactivateExpiredStatusEffects(removedFxList, sheet = S, { force = false, isRest = false } = {}){
  const list = Array.isArray(removedFxList) ? removedFxList : [];
  const expiredInfoByKey = new Map();
  list.forEach(fx => {
    if(Array.isArray(fx?.statusEffects)){
      fx.statusEffects.forEach(st => {
        if(!st || !st.k) return;
        const prev = expiredInfoByKey.get(st.k) || { addedSum: 0, anySet: false };
        const addAmt = Math.max(1, toInt(st.addedStacks ?? st.stacks, 1));
        prev.addedSum += addAmt;
        if(st.stackMode === 'set' || st.addedStacks === undefined) prev.anySet = true;
        expiredInfoByKey.set(st.k, prev);
      });
    }
  });
  if(!expiredInfoByKey.size) return [];
  const stillHeldStacks = new Map();
  listActiveFx(sheet).forEach(fx => {
    if(Array.isArray(fx?.statusEffects)){
      fx.statusEffects.forEach(st => {
        if(!st || !st.k) return;
        const amt = Math.max(1, toInt(st.addedStacks ?? st.stacks, 1));
        stillHeldStacks.set(st.k, (stillHeldStacks.get(st.k) || 0) + amt);
      });
    }
  });
  const toProcess = [...expiredInfoByKey.entries()].filter(([k]) => {
    const st = sheet.statusEffects?.[k];
    if(!st || !st.active) return false;
    if(!force && !isRest && st.source !== 'deploy') return false;
    return true;
  });
  if(!toProcess.length) return [];
  const names = [];
  const doDrop = () => {
    toProcess.forEach(([k, info]) => {
      const def = findStatusDef(k, sheet);
      const st = sheet.statusEffects?.[k];
      if(!st || !st.active) return;
      const curStacks = def?.stackable === false ? 1 : Math.max(1, toInt(st.stacks, 1));
      const heldAmt = stillHeldStacks.get(k) || 0;
      if(heldAmt > 0){
        if(def?.stackable !== false && curStacks > heldAmt){
          const next = Math.max(heldAmt, curStacks - info.addedSum);
          if(next < curStacks){
            st.stacks = next;
            names.push(`${def?.name || k} (−${curStacks - next} → ${next}×)`);
          }
        }
        return;
      }
      if(!force && def?.isCustom && def.stackDecayMode === 'decay_one' && curStacks > 1){
        st.stacks = Math.max(1, curStacks - 1);
        names.push(`${def.name} (−1 → ${st.stacks}×)`);
      }else if(def?.stackable !== false && !info.anySet && curStacks > info.addedSum){
        st.stacks = curStacks - info.addedSum;
        names.push(`${def?.name || k} (−${info.addedSum} → ${st.stacks}×)`);
      }else{
        st.active = false;
        st.stacks = 1;
        st.failCount = 0;
        names.push(def?.name || k);
      }
    });
  };
  if(sheet === S) withPoolSync(doDrop);
  else doDrop();
  invalidateModsCache(sheet);
  if(sheet === S && names.length){
    broadcastSheetStatuses(sheet);
    hooks.syncOwnCharToInitiative?.(sheet);
  }
  return names;
}

export function applyStatusFromDeployOrOffer(entries, { srcKind = 'power', srcId = '', srcName = 'Effekt', casterCharId = '' } = {}, sheet = S){
  const rawList = Array.isArray(entries) ? entries : [];
  const valid = [];
  rawList.forEach(se => {
    if(!se || !se.k) return;
    const op = se.op === 'remove' ? 'remove' : 'apply';
    let def = findStatusDef(se.k, sheet);
    if(!def && se.customDef && typeof se.customDef === 'object'){
      const imported = normCustomStatusDef({ ...se.customDef, k: se.k });
      if(imported){
        if(!Array.isArray(sheet.customStatusDefs)) sheet.customStatusDefs = [];
        if(!sheet.customStatusDefs.some(d => d.k === imported.k)) sheet.customStatusDefs.push(imported);
        def = imported;
      }
    }
    if(op === 'remove'){
      valid.push({
        op: 'remove',
        k: String(se.k),
        def,
        name: String(se.name || def?.name || se.k),
        removeMode: se.removeMode === 'stacks' ? 'stacks' : 'all',
        reqStacks: Math.max(1, toInt(se.stacks, 1))
      });
      return;
    }
    if(!def) return;
    const maxCap = evalCustomStatusMaxStacks(def, null, sheet);
    const reqStacks = def.stackable === false ? 1 : Math.max(1, toInt(se.stacks, 1));
    const hasInternal = Boolean(hasInternalStatusRules(def)?.hasInternal);
    const rawDur = se.durType || se.mode || (toInt(se.phases, 0) > 0 ? 'phases' : 'default');
    let durMode = rawDur === 'default' ? 'default' : normDurMode(rawDur);
    let durN = Math.max(1, toInt(se.durN !== undefined ? se.durN : se.phases, 1));
    let durOwner = se.durOwner === 'caster' ? 'caster' : 'target';
    if(durMode === 'default' || (hasInternal && !se.overrideInternal)){
      const defD = getDefaultStatusDuration(def);
      durMode = defD.durType === 'default' ? 'manual' : normDurMode(defD.durType || 'manual');
      durN = Math.max(1, toInt(defD.durN, 1));
      durOwner = defD.durOwner === 'caster' ? 'caster' : 'target';
    }
    const iniDir = def.hasIniChoice ? normIniDir(se.iniDir, def.k === 'abgelenkt' ? -1 : 1) : 1;
    const stackMode = se.stackMode === 'add' ? 'add' : (se.stackMode === 'set' ? 'set' : (def.isCustom && def.stackable !== false ? 'add' : 'max'));
    valid.push({ op: 'apply', def, reqStacks, maxCap, durMode, durN, durOwner, iniDir, stackMode });
  });
  if(!valid.length) return { appliedParts: [], timedCount: 0 };

  const appliedParts = [];
  const applyAll = () => {
    if(!sheet.statusEffects || typeof sheet.statusEffects !== 'object') sheet.statusEffects = {};
    valid.forEach(item => {
      if(item.op === 'remove'){
        const st = sheet.statusEffects[item.k];
        if(st && st.active){
          if(item.removeMode === 'stacks'){
            const prevSt = Math.max(1, toInt(st.stacks, 1));
            const nextSt = prevSt - item.reqStacks;
            if(nextSt <= 0){
              st.active = false;
              st.stacks = 1;
              st.failCount = 0;
              if(Array.isArray(sheet.activeFx)){
                sheet.activeFx = sheet.activeFx.filter(fx => !(Array.isArray(fx?.statusEffects) && fx.statusEffects.some(x => x && x.k === item.k)));
              }
              appliedParts.push(`−${item.name} (entfernt)`);
            }else{
              st.stacks = nextSt;
              appliedParts.push(`−${item.reqStacks}× ${item.name} (→ ${nextSt})`);
            }
          }else{
            st.active = false;
            st.stacks = 1;
            st.failCount = 0;
            if(Array.isArray(sheet.activeFx)){
              sheet.activeFx = sheet.activeFx.filter(fx => !(Array.isArray(fx?.statusEffects) && fx.statusEffects.some(x => x && x.k === item.k)));
            }
            appliedParts.push(`−${item.name} (entfernt)`);
          }
        }
        return;
      }
      const { def, reqStacks, maxCap, iniDir, stackMode } = item;
      const prev = sheet.statusEffects[def.k];
      if(!prev){
        sheet.statusEffects[def.k] = { active: false, stacks: 1, iniDir: def.k === 'abgelenkt' ? -1 : 1, statOvr: '', advOvr: '', source: 'deploy', failCount: 0, rulesPaused: false };
      }
      const st = sheet.statusEffects[def.k];
      const baseStacks = st.active
        ? (stackMode === 'add' ? toInt(st.stacks, 1) + reqStacks : stackMode === 'max' ? Math.max(toInt(st.stacks, 1), reqStacks) : reqStacks)
        : reqStacks;
      const finalStacks = def.stackable === false ? 1 : (maxCap ? Math.min(maxCap, Math.max(1, baseStacks)) : Math.max(1, baseStacks));
      st.active = true;
      st.stacks = finalStacks;
      st.source = 'deploy';
      st.rulesPaused = false;
      if(def.hasIniChoice) st.iniDir = iniDir;
      item.finalStacks = finalStacks;
    });
  };
  if(sheet === S) withPoolSync(applyAll);
  else applyAll();

  let timedCount = 0;
  valid.forEach(item => {
    if(item.op === 'remove') return;
    const { def, reqStacks, stackMode, finalStacks, durMode: rawDurMode, durN, durOwner, iniDir } = item;
    const durMode = normStatusDurType(rawDurMode);
    const stkTxt = finalStacks > 1 ? ` ×${finalStacks}` : '';
    const iniTxt = def.hasIniChoice ? ` (${fmtIniDirLabel(iniDir, finalStacks)})` : '';
    const left = startLeft(durMode, durN);
    if(durMode !== 'manual' && left > 0){
      const fxPid = (def.stackDecayMode === 'independent' || stackMode === 'add') ? `${srcKind}:${srcId}:${def.k}:${uid()}` : `${srcKind}:${srcId}:${def.k}`;
      upsertActiveFx({
        id: uid(),
        powerId: fxPid,
        kind: srcKind,
        name: `${def.name}${stkTxt} (${srcName})`,
        mode: durMode,
        left,
        durOwner,
        casterCharId: casterCharId || (sheet === S ? S.charId : ''),
        dmg: 0,
        fromIni: true,
        createdAtMs: Date.now(),
        adv: null,
        statusEffects: [{ k: def.k, stacks: finalStacks, addedStacks: def.stackable === false ? 1 : Math.max(1, toInt(reqStacks, 1)), stackMode: stackMode || 'set', iniDir }]
      }, sheet);
      timedCount++;
      appliedParts.push(`${def.name}${stkTxt}${iniTxt} (${durLabel(durMode, left)})`);
    }else{
      appliedParts.push(`${def.name}${stkTxt}${iniTxt}`);
    }
  });

  invalidateModsCache(sheet);
  if(sheet === S){
    broadcastSheetStatuses(sheet);
    if(timedCount > 0) pushFxToIni(sheet);
    hooks.syncOwnCharToInitiative?.(sheet);
  }
  return { appliedParts, timedCount };
}

export function applyTimedSelfStatuses(statusEntries, { srcKind = 'consumable', srcId = '', srcName = 'Effekt', defaultMode = 'phases', defaultPhases = 0 } = {}, sheet = S){
  const mapped = (Array.isArray(statusEntries) ? statusEntries : []).map(se => {
    if(!se || !se.k) return null;
    const rawPhases = se.phases !== undefined && se.phases !== null ? toInt(se.phases, 0) : toInt(defaultPhases, 0);
    const durType = se.durType || (rawPhases > 0 ? normDurMode(defaultMode || 'phases') : 'manual');
    return {
      k: se.k,
      stacks: se.stacks ?? 1,
      durType,
      durN: se.durN ?? Math.max(1, rawPhases),
      durOwner: se.durOwner || 'target',
      iniDir: se.iniDir
    };
  }).filter(Boolean);
  return applyStatusFromDeployOrOffer(mapped, { srcKind, srcId, srcName, casterCharId: sheet?.charId || '' }, sheet);
}

export function activeDmgParts(sheet = S){
  return listActiveFx(sheet).filter(fx => toInt(fx.dmg, 0)).map(fx => ({
    val: toInt(fx.dmg, 0),
    name: String(fx.dmgName || '').trim() || fx.name || 'Effekt'
  }));
}
export function activeDmgBonus(sheet = S){
  return activeDmgParts(sheet).reduce((s, p) => s + p.val, 0);
}

export function upsertActiveFx(entry, sheet = S){
  ensureFxState(sheet);
  const idx = sheet.activeFx.findIndex(fx => fx && fx.powerId === entry.powerId && fx.kind === entry.kind);
  if(idx >= 0) sheet.activeFx[idx] = { ...sheet.activeFx[idx], ...entry, id: sheet.activeFx[idx].id || entry.id };
  else sheet.activeFx.unshift(entry);
  sheet.activeFx = sheet.activeFx.filter(fx => fx && toInt(fx.left, 0) > 0).slice(0, 40);
  invalidateModsCache(sheet);
}

function matchesRestMode(mode, kind){
  const m = String(mode || '').trim();
  if(kind === 'pauseStart') return m === 'pauseStart' || m === 'until_pause';
  if(kind === 'pauseEnd') return m === 'pauseEnd';
  if(kind === 'pause') return m === 'pauseStart' || m === 'pauseEnd' || m === 'until_pause';
  if(kind === 'restStart') return m === 'restStart' || m === 'until_rest' || m === 'pauseStart' || m === 'until_pause';
  if(kind === 'restEnd') return m === 'restEnd' || m === 'pauseEnd';
  if(kind === 'rest') return m === 'pauseStart' || m === 'pauseEnd' || m === 'restStart' || m === 'restEnd' || m === 'until_pause' || m === 'until_rest';
  return false;
}

function tickList(list, kind, { ownerCharId = '', actorCharId = '' } = {}){
  const ended = [];
  (list || []).forEach(fx => {
    if(!fx || toInt(fx.left, 0) <= 0 || fx.mode === 'manual') return;
    const phaseEndLike = fx.mode === 'phases' || fx.mode === 'phaseEnd';
    const phaseStartLike = fx.mode === 'phaseStart';
    const turnEndLike = fx.mode === 'turns' || fx.mode === 'turnEnd' || fx.mode === 'nextOwnTurn';
    const turnStartLike = fx.mode === 'turnStart';
    const matchesOwner = () => {
      if(fx.durOwner === 'caster' && fx.casterCharId){
        return !actorCharId || fx.casterCharId === actorCharId;
      }
      return !actorCharId || !ownerCharId || ownerCharId === actorCharId;
    };
    if((kind === 'phase' || kind === 'phaseEnd') && phaseEndLike) fx.left = toInt(fx.left, 0) - 1;
    else if(kind === 'phaseStart' && phaseStartLike) fx.left = toInt(fx.left, 0) - 1;
    else if((kind === 'turn' || kind === 'turnEnd') && turnEndLike && matchesOwner()) fx.left = toInt(fx.left, 0) - 1;
    else if(kind === 'turnStart' && turnStartLike && matchesOwner()) fx.left = toInt(fx.left, 0) - 1;
    else if(matchesRestMode(fx.mode, kind)) fx.left = 0;
    if(toInt(fx.left, 0) <= 0) ended.push(fx.name || 'Effekt');
  });
  return ended;
}

export function previewRestExpiringEffects(restKind, sheet = S){
  ensureFxState(sheet);
  const startKind = restKind === 'rest' ? 'restStart' : 'pauseStart';
  const endKind = restKind === 'rest' ? 'restEnd' : 'pauseEnd';
  const before = [];
  const after = [];
  listActiveFx(sheet).forEach(fx => {
    if(!fx || fx.mode === 'manual') return;
    const lbl = fx.name || 'Effekt';
    if(matchesRestMode(fx.mode, startKind)) before.push(lbl);
    else if(matchesRestMode(fx.mode, endKind)) after.push(lbl);
  });
  const defs = Array.isArray(sheet.customStatusDefs) ? sheet.customStatusDefs : [];
  defs.forEach(def => {
    if(!def || !def.k) return;
    const st = sheet.statusEffects?.[def.k];
    if(!st || !st.active || st.rulesPaused) return;
    (Array.isArray(def.modules) ? def.modules : []).forEach(mod => {
      if(!mod || mod.type !== 'trigger') return;
      const ev = String(mod.event || '');
      const hitStart = (startKind === 'pauseStart' && ev === 'pauseStart') || (startKind === 'restStart' && (ev === 'restStart' || ev === 'pauseStart'));
      const hitEnd = (endKind === 'pauseEnd' && (ev === 'pauseEnd' || ev === 'pause')) || (endKind === 'restEnd' && (ev === 'restEnd' || ev === 'rest' || ev === 'pauseEnd' || ev === 'pause'));
      const txt = `${def.name}: ${mod.note || (mod.action === 'remove' ? 'entfernt Status' : mod.action === 'mod_stacks' ? `${mod.expr || mod.delta} Stapel` : mod.action)}`;
      if(hitStart) before.push(txt);
      else if(hitEnd) after.push(txt);
    });
  });
  return { before, after };
}

export function hasInternalStatusRules(def){
  if(!def) return { hasInternal: false, summary: '' };
  if(def.k === 'schock') return { hasInternal: true, summary: 'Eigene Dauer: bis Ende des nächsten eigenen Zuges' };
  if(def.k === 'unruhe') return { hasInternal: true, summary: 'Eigener Zähler: baut pro erholsamer Rast 1 Stapel ab' };
  const mods = Array.isArray(def.modules) ? def.modules : [];
  const parts = [];
  if(def.defaultDurType && def.defaultDurType !== 'manual'){
    parts.push(`Standard-Dauer: ${durLabel(def.defaultDurType, def.defaultDurN || 1)}`);
  }
  mods.forEach(m => {
    if(!m) return;
    if(m.type === 'trigger' && (m.action === 'mod_stacks' || m.action === 'remove')){
      const evMap = { turnStart:'Zugbeginn', turnEnd:'Zugende', phaseStart:'Rundenbeginn', phaseEnd:'Rundenende', pause:'Pause', pauseStart:'Anfang Pause', pauseEnd:'Ende Pause', rest:'Rast', restStart:'Anfang Rast', restEnd:'Ende Rast', expire:'Ablauf' };
      const ev = evMap[m.event] || m.event;
      parts.push(m.action === 'remove' ? `entfernt sich bei ${ev}` : `${m.expr || m.delta} Stapel bei ${ev}`);
    }else if(m.type === 'shake_off'){
      parts.push(`Abschüttel-Test (${m.attrKey || 'WK'} vs. ${toInt(m.diff, 50)})`);
    }
  });
  return { hasInternal: parts.length > 0, summary: parts.join(' • ') };
}

export function getDefaultStatusDuration(def){
  if(!def) return { durType: 'manual', durN: 1, durOwner: 'target' };
  if(def.k === 'schock') return { durType: 'nextOwnTurn', durN: 1, durOwner: 'target' };
  if(def.defaultDurType && def.defaultDurType !== 'default'){
    return {
      durType: normStatusDurType(def.defaultDurType),
      durN: Math.max(1, toInt(def.defaultDurN, 1)),
      durOwner: def.defaultDurOwner === 'caster' ? 'caster' : 'target'
    };
  }
  return { durType: 'manual', durN: 1, durOwner: 'target' };
}

export function evalCustomStatusTriggerVal(mod, stacks = 1, M = null, sheet = S){
  const rawExpr = String(mod?.expr ?? mod?.delta ?? '0').trim();
  if(!rawExpr) return { ok: true, val: toInt(mod?.delta, 0), breakdown: String(toInt(mod?.delta, 0)) };
  if(/^[+-]?\d+$/.test(rawExpr)){
    const n = parseInt(rawExpr, 10);
    return { ok: true, val: n, breakdown: String(n) };
  }
  const mods = M || calcActiveMods(sheet);
  const ev = evalDynamicFormula(rawExpr, mods, sheet, { extraVars: { X: stacks, Stapel: stacks } });
  if(ev && ev.ok && Number.isFinite(ev.value)){
    const v = Math.trunc(ev.value);
    return { ok: true, val: v, breakdown: ev.breakdown || `${rawExpr} = ${v}` };
  }
  return { ok: false, val: toInt(mod?.delta, 0), breakdown: ev?.error || 'Formel ungültig' };
}

function matchesTriggerEvent(modEvent, eventName){
  if(!eventName) return true;
  if(modEvent === eventName) return true;
  if(eventName === 'pauseEnd' && modEvent === 'pause') return true;
  if(eventName === 'restStart' && modEvent === 'pauseStart') return true;
  if(eventName === 'restEnd' && (modEvent === 'rest' || modEvent === 'pauseEnd' || modEvent === 'pause')) return true;
  return false;
}

export function runCustomStatusTriggers(eventName, sheet = S, { forceManual = false, forceRest = false, onlyStatusKey = '' } = {}){
  if(!sheet) return { notes: [], reminders: [], changed: false };
  if(!forceManual && !forceRest && sheet.iniAutoMode === 'manual') return { notes: [], reminders: [], changed: false };
  const defs = Array.isArray(sheet.customStatusDefs) ? sheet.customStatusDefs : [];
  if(!defs.length) return { notes: [], reminders: [], changed: false };
  const notes = [];
  const reminders = [];
  let changed = false;
  defs.forEach(def => {
    if(!def || !def.k) return;
    if(onlyStatusKey && def.k !== onlyStatusKey) return;
    const st = sheet.statusEffects?.[def.k];
    if(!st || !st.active || st.rulesPaused) return;
    const mods = Array.isArray(def.modules) ? def.modules : [];
    mods.forEach(mod => {
      if(!mod) return;
      if(eventName && mod.type === 'shake_off' && mod.event === eventName){
        reminders.push(`🎲 ${def.name}: Abschüttel-Test möglich (${mod.attrKey} vs. ${mod.diff})`);
      }
      if(mod.type !== 'trigger') return;
      if(eventName && !matchesTriggerEvent(mod.event, eventName)) return;
      if(mod.action === 'reminder'){
        reminders.push(`🔔 ${def.name}: ${mod.note || eventName || 'Hinweis'}`);
        return;
      }
      // STRICT INI AUTO-PROTECTION: Automatic mutations ONLY for deploy/roll-triggered statuses (unless explicitly triggered manually or via Pause/Rast)!
      if(!forceManual && !forceRest && st.source !== 'deploy'){
        const descHint = mod.note || (mod.action === 'mod_stacks' ? `${mod.expr || mod.delta} Stapel` : mod.action === 'heal' ? `Heilung (${mod.res === 'lp_mlp_regen' ? 'LP & mLP Regen' : (mod.expr || '')})` : mod.action === 'damage' ? `Schaden (${mod.expr || ''}${mod.dmgType ? ' ' + mod.dmgType : ''})` : 'Effekt auslösen');
        reminders.push(`🔔 ${def.name} (manuell): ${descHint}`);
        return;
      }
      const curStacks = def.stackable === false ? 1 : Math.max(1, toInt(st.stacks, 1));
      const M = calcActiveMods(sheet);
      if(mod.action === 'remove'){
        st.active = false;
        st.failCount = 0;
        changed = true;
        notes.push(`${def.name} entfernt`);
      }else if(mod.action === 'mod_stacks'){
        const ev = evalCustomStatusTriggerVal(mod, curStacks, M, sheet);
        const delta = ev.ok ? ev.val : toInt(mod.delta, -1);
        const next = toInt(st.stacks, 1) + delta;
        if(next <= 0){
          st.active = false;
          st.stacks = 1;
          st.failCount = 0;
          notes.push(`${def.name} abgelaufen`);
        }else{
          const cap = evalCustomStatusMaxStacks(def, M, sheet);
          st.stacks = cap ? Math.min(cap, next) : next;
          notes.push(`${def.name} → ${st.stacks}×`);
        }
        changed = true;
      }else if(mod.action === 'heal'){
        const healList = [];
        if(mod.res === 'lp_mlp_regen'){
          const lpR = Math.max(0, getLpRegen(M, sheet));
          const mlpR = Math.max(0, getMlpRegen(M, sheet));
          if(lpR > 0) healList.push({ res: 'lp', amt: lpR });
          if(mlpR > 0) healList.push({ res: 'mlp', amt: mlpR });
        }else{
          const ev = evalCustomStatusTriggerVal(mod, curStacks, M, sheet);
          const amt = Math.max(0, ev.val);
          if(amt > 0 && mod.res) healList.push({ res: mod.res, amt });
        }
        if(healList.length){
          const applied = applyResourceRestoreLocal(healList, { overMax: Boolean(mod.overMax) }, sheet);
          if(applied.parts.length){
            if(applied.changed) changed = true;
            notes.push(`💚 ${def.name}: ${applied.parts.join(', ')}`);
          }
        }
      }else if(mod.action === 'damage'){
        const ev = evalCustomStatusTriggerVal(mod, curStacks, M, sheet);
        let amt = Math.max(0, ev.val);
        const resKey = String(mod.res || 'lp').trim() || 'lp';
        if(amt > 0 && mod.useProtection !== false && ['lp','mlp','ap','map'].includes(resKey)){
          const protInfo = getStatusDamageMods('incoming', resKey, mod.dmgType || '', sheet, M);
          if(protInfo && protInfo.total){
            amt = Math.max(0, amt + protInfo.total);
          }
        }
        const cur = poolCurrent(resKey, sheet);
        if(cur !== null && amt > 0){
          const typeSfx = mod.dmgType ? ` ${mod.dmgType}` : '';
          if(resKey === 'ap' || resKey === 'map'){
            const rawNext = cur - amt;
            const next = Math.max(0, rawNext);
            setPool(resKey, next, sheet);
            let ovTxt = '';
            if(rawNext < 0){
              const excess = Math.abs(rawNext);
              const lifeLoss = excess * 2;
              const lifePool = resKey === 'ap' ? 'lp' : 'mlp';
              const curLife = poolCurrent(lifePool, sheet);
              if(curLife !== null){
                setPool(lifePool, curLife - lifeLoss, sheet);
                ovTxt = ` • ⚠️ Überlauf → −${lifeLoss} ${getResLabel(lifePool, sheet)}`;
              }
            }
            changed = true;
            notes.push(`💥 ${def.name}: −${amt} ${getResLabel(resKey, sheet)}${typeSfx} (→ ${next})${ovTxt}`);
          }else{
            const next = cur - amt;
            if(resKey === 'lp') sheet.secondary.lpCurrent = next;
            else if(resKey === 'mlp') sheet.secondary.mlpCurrent = next;
            else setPool(resKey, Math.max(0, next), sheet);
            changed = true;
            notes.push(`💥 ${def.name}: −${amt} ${getResLabel(resKey, sheet)}${typeSfx} (→ ${resKey === 'lp' || resKey === 'mlp' ? next : Math.max(0, next)})`);
          }
        }
      }else if(mod.action === 'mod_res' && mod.res){
        const ev = evalCustomStatusTriggerVal(mod, curStacks, M, sheet);
        const delta = ev.val;
        const cur = poolCurrent(mod.res, sheet);
        if(cur !== null && delta !== 0){
          if(delta > 0){
            const applied = applyResourceRestoreLocal([{ res: mod.res, amt: delta }], { overMax: Boolean(mod.overMax) }, sheet);
            if(applied.changed) changed = true;
            if(applied.parts.length) notes.push(`${def.name}: ${applied.parts.join(', ')}`);
          }else{
            const next = (mod.res === 'lp' || mod.res === 'mlp') ? (cur + delta) : Math.max(0, cur + delta);
            if(mod.res === 'lp') sheet.secondary.lpCurrent = next;
            else if(mod.res === 'mlp') sheet.secondary.mlpCurrent = next;
            else setPool(mod.res, next, sheet);
            changed = true;
            notes.push(`${def.name}: ${delta} ${getResLabel(mod.res, sheet)} (→ ${next})`);
          }
        }
      }
    });
  });
  if(changed){
    invalidateModsCache(sheet);
    if(sheet === S){
      broadcastSheetStatuses(sheet);
      hooks.syncOwnCharToInitiative?.(sheet);
    }
  }
  return { notes, reminders, changed };
}

export function runCustomStatusTriggersManual(statusKey, eventName = '', sheet = S){
  const def = findStatusDef(statusKey, sheet);
  if(!def || !def.isCustom) return { notes: [], reminders: [], changed: false };
  const res = runCustomStatusTriggers(eventName, sheet, { forceManual: true, onlyStatusKey: statusKey });
  if(res.notes.length && sheet === S){
    logChron(`⚡ Status-Trigger „${def.name}“: ${res.notes.join(' | ')}.`, { kind: 'status', refId: def.k, name: def.name });
  }
  return res;
}

export function tickSheet(kind, sheet = S, { forceRest = false } = {}){
  if(!sheet || (!forceRest && sheet.iniAutoMode === 'manual')) return [];
  ensureFxState(sheet);
  const before = sheet.activeFx.slice();
  const ended = tickList(sheet.activeFx, kind, { ownerCharId: sheet.charId, actorCharId: sheet.charId });
  const removed = before.filter(fx => fx && toInt(fx.left, 0) <= 0);
  sheet.activeFx = sheet.activeFx.filter(fx => fx && toInt(fx.left, 0) > 0);
  const droppedStatuses = removed.length ? deactivateExpiredStatusEffects(removed, sheet, { isRest: forceRest }) : [];
  const trig = runCustomStatusTriggers(kind, sheet, { forceRest });
  if(ended.length || droppedStatuses.length || trig.changed){
    invalidateModsCache(sheet);
    if(sheet === S && forceRest) pushFxToIni(sheet);
  }
  return [...new Set([...ended, ...droppedStatuses, ...trig.notes].filter(Boolean))];
}

export function tickEntryFx(entry, kind, actorCharId = ''){
  if(!entry) return [];
  if(!Array.isArray(entry.fx)) entry.fx = [];
  const ended = tickList(entry.fx, kind, { ownerCharId: entry.charId || '', actorCharId: actorCharId || entry.charId || '' });
  entry.fx = entry.fx.filter(fx => fx && toInt(fx.left, 0) > 0);
  return ended;
}

export function mirrorEntryFx(entry, sheet = S, { fromTick = false, tickEvents = [] } = {}){
  if(!entry || entry.charId !== sheet.charId) return { expiredStatuses: [], triggerNotes: [], reminders: [], changed: false };
  ensureFxState(sheet);
  const remote = Array.isArray(entry.fx) ? entry.fx : [];
  // STRICT INI AUTO-PROTECTION: In manual mode, Initiative NEVER mutates anything on the character sheet
  // (no activeFx changes, no status expiry, no triggers). Full manual control!
  if(sheet.iniAutoMode === 'manual'){
    return { expiredStatuses: [], triggerNotes: [], reminders: [], changed: false };
  }
  const prevLen = sheet.activeFx.length;
  let changed = false;
  remote.forEach(fx => {
    if(!fx) return;
    const hit = sheet.activeFx.find(x => x && x.powerId === fx.powerId && x.kind === fx.kind && Boolean(x.xfer) === Boolean(fx.xfer));
    if(hit){
      if(toInt(hit.left, 0) !== toInt(fx.left, 0)) changed = true;
      hit.left = toInt(fx.left, 0);
      if(fx.adv) hit.adv = { ...fx.adv, ...(hit.adv?.situativ && fx.adv?.situativ && hit.adv.sitEnabled !== undefined ? { sitEnabled: hit.adv.sitEnabled } : {}) };
      if(Array.isArray(fx.statusEffects) && fx.statusEffects.length) hit.statusEffects = fx.statusEffects;
    }else if(fx.xfer && fx.adv){
      sheet.activeFx.unshift({ ...fx, fromIni: true });
      changed = true;
    }
  });
  const ids = new Set(remote.map(fx => `${fx.xfer ? 1 : 0}:${fx.kind}:${fx.powerId}`));
  const now = Date.now();
  const removed = [];
  sheet.activeFx = sheet.activeFx.filter(fx => {
    if(!fx) return false;
    const key = `${fx.xfer ? 1 : 0}:${fx.kind}:${fx.powerId}`;
    if(ids.has(key) || !fx.fromIni) return true;
    if(!fromTick && fx.createdAtMs && (now - fx.createdAtMs) < 1800) return true;
    removed.push(fx);
    return false;
  });
  if(sheet.activeFx.length !== prevLen) changed = true;
  const expiredStatuses = removed.length ? deactivateExpiredStatusEffects(removed, sheet) : [];
  const triggerNotes = [];
  const reminders = [];
  if(fromTick && Array.isArray(tickEvents) && tickEvents.length){
    tickEvents.forEach(ev => {
      const tr = runCustomStatusTriggers(ev, sheet);
      if(tr.changed) changed = true;
      if(tr.notes.length) triggerNotes.push(...tr.notes);
      if(tr.reminders.length) reminders.push(...tr.reminders);
    });
  }
  if(changed || expiredStatuses.length) invalidateModsCache(sheet);
  return { expiredStatuses, triggerNotes, reminders, changed };
}

function sheetFxPayload(sheet = S){
  return listActiveFx(sheet).map(fx => ({
    id: fx.id, powerId: fx.powerId, kind: fx.kind, name: fx.name, mode: fx.mode, left: fx.left,
    durOwner: fx.durOwner || 'target', casterCharId: fx.casterCharId || '',
    dmg: toInt(fx.dmg, 0), dmgName: String(fx.dmgName || ''), xfer: Boolean(fx.xfer), adv: fx.adv || null,
    ...(Array.isArray(fx.statusEffects) && fx.statusEffects.length ? { statusEffects: fx.statusEffects } : {})
  }));
}

export function pushFxToIni(sheet = S){
  hooks.syncFxToIni?.(sheet.charId, sheetFxPayload(sheet));
}

function groupPowerCosts(it, overrides){
  const costs = getActivePwUseCosts(it);
  const grouped = new Map();
  const hasOvr = Boolean(overrides && typeof overrides === 'object' && Object.keys(overrides).length > 0);
  const costsMatchOvr = hasOvr && costs.some(c => Object.prototype.hasOwnProperty.call(overrides, c.res));
  if(it?.fxAskRes && hasOvr && (!costs.length || !costsMatchOvr)){
    Object.entries(overrides).forEach(([res, rawAmt]) => {
      const amt = Math.max(0, toInt(rawAmt, 0));
      grouped.set(res, (grouped.get(res) || 0) + amt);
    });
  }else{
    costs.forEach(c => {
      const amt = overrides && overrides[c.res] !== undefined ? Math.max(0, toInt(overrides[c.res], c.amt)) : c.amt;
      grouped.set(c.res, (grouped.get(c.res) || 0) + amt);
    });
  }
  return { costs, grouped };
}

export function calcPowerOverdraftPlan(it, overrides = null, skip = null, sheet = S){
  const target = sheet || S;
  const { grouped } = groupPowerCosts(it, overrides);
  const M = calcActiveMods(target);
  const entries = [];
  for(const [res, amt] of grouped){
    if(amt <= 0 || (skip && skip.has(res))) continue;
    const cur = poolCurrent(res, target);
    if(cur === null) continue;
    const canOverdraft = (res === 'ap' && isApScaling(target)) || (res === 'map' && isMapScaling(target));
    if(!canOverdraft && cur < amt){
      return {
        ok: false,
        blockMsg: `Nicht genügend ${getResLabel(res, target)} (braucht ${amt}, hat ${cur}).`,
        hasOverdraft: false,
        entries: []
      };
    }
    if(canOverdraft && cur < amt){
      const avail = Math.max(0, cur);
      const deficit = amt - avail;
      const curAfter = Math.min(cur, 0);
      const penalty = Math.max(1, Math.floor(deficit / 2));
      const isAp = res === 'ap';
      const hpKey = isAp ? 'lp' : 'mlp';
      const hpField = isAp ? 'lpCurrent' : 'mlpCurrent';
      const hpLbl = isAp ? 'LP' : 'mLP';
      const exhKey = isAp ? 'erschoepfung' : 'ermuedung';
      const exhName = isAp ? 'Erschöpfung' : 'Ermüdung';
      const directHp = (skip && skip.has(hpKey)) ? 0 : (grouped.get(hpKey) || 0);
      const hpBefore = Math.max(0, toInt(target.secondary?.[hpField], 0) - directHp);
      const hpAfter = Math.max(0, hpBefore - penalty);
      const hpMaxBefore = isAp ? getLpMax(M, target) : getMlpMax(M, target);
      const hpMaxAfter = Math.max(0, hpMaxBefore - penalty);
      const exhSt = target.statusEffects?.[exhKey];
      const exhBefore = exhSt?.active ? Math.max(1, toInt(exhSt.stacks, 1)) : 0;
      const exhAfter = exhBefore + penalty;
      entries.push({
        res,
        resLbl: getResLabel(res, target),
        cost: amt,
        curBefore: cur,
        curAfter,
        deficit,
        penalty,
        hpKey,
        hpField,
        hpLbl,
        hpBefore,
        hpAfter,
        hpMaxBefore,
        hpMaxAfter,
        exhKey,
        exhName,
        exhBefore,
        exhAfter,
        dangerZero: (hpBefore - penalty) <= 0
      });
    }
  }
  return { ok: true, blockMsg: '', hasOverdraft: entries.length > 0, entries };
}

export function renderOverdraftBannerHtml(plan){
  if(!plan) return '';
  if(!plan.ok){
    return `<div class="p-2.5 rounded-xl border st-tone-danger text-xs font-bold st-txt-danger">${esc(plan.blockMsg || 'Ressourcen reichen nicht aus.')}</div>`;
  }
  if(!plan.hasOverdraft) return '';
  const rows = plan.entries.map(e => {
    const zeroAlarm = e.dangerZero
      ? `<div class="mt-1 px-2 py-1 rounded-lg border st-tone-danger bg-rose-500/20 font-black st-txt-danger">🚨 Achtung: Deine ${esc(e.hpLbl)} fallen auf 0 – unmittelbare Gefahr der Kampfunfähigkeit / Bewusstlosigkeit!</div>`
      : '';
    return `<div class="p-2 rounded-lg bg-[var(--surf)]/75 border bdr-line space-y-1 text-[11px] tabular">
      <div class="flex flex-wrap items-center justify-between gap-1">
        <span class="font-black">${esc(e.resLbl)}: ${e.curBefore} → ${e.curAfter} <span class="t-mut font-bold">(Kosten ${e.cost} · Überzug ${e.deficit})</span></span>
        <span class="font-black st-txt-danger">−${e.penalty} ${esc(e.hpLbl)} &amp; +${e.penalty} ${esc(e.exhName)}</span>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-1 t-mut">
        <span>${esc(e.hpLbl)}: <strong class="text-[var(--txt)]">${e.hpBefore} / ${e.hpMaxBefore}</strong> → <strong class="st-txt-danger">${e.hpAfter} / ${e.hpMaxAfter}</strong></span>
        <span>${esc(e.exhName)}: ${e.exhBefore}× → <strong class="st-txt-danger">${e.exhAfter}×</strong></span>
      </div>
      ${zeroAlarm}
    </div>`;
  }).join('');
  const recoveryLbls = [...new Set(plan.entries.map(e => e.hpLbl))].join(' / ');
  return `<div class="p-2.5 rounded-xl border st-tone-danger space-y-2 text-xs">
    <div class="font-black st-txt-danger inline-flex items-center gap-1.5">${icon('alertTriangle','w-4 h-4 shrink-0')}<span>Kraft überzieht ${esc(plan.entries.map(e => e.resLbl).join(' & '))} – Extreme Belastung!</span></div>
    <p class="text-[11px] leading-snug">Dieser Einsatz wäre für deinen Charakter <strong>extrem anstrengend</strong> und treibt ihn selbst verschuldet in Richtung <strong>Kampfunfähigkeit / Bewusstlosigkeit</strong>.</p>
    <div class="space-y-1.5">${rows}</div>
    <p class="text-[10px] t-mut leading-snug">Hinweis: Die so reduzierten maximalen ${esc(recoveryLbls)} können üblicherweise erst durch eine <strong>erholsame Rast</strong> wieder freigegeben werden, damit sie ausheilbar sind.</p>
  </div>`;
}

export function getFxPromptConfirmMeta(overdraftPlan, actOverflow = false, autoRollAfter = ''){
  if(overdraftPlan && !overdraftPlan.ok){
    return {
      label: 'Nicht genügend Ressourcen',
      style: '',
      cls: 'btn opacity-50 cursor-not-allowed',
      disabled: true,
      isDanger: true
    };
  }
  if(overdraftPlan?.hasOverdraft){
    return {
      label: autoRollAfter ? '⚠️ Trotzdem überziehen & würfeln' : '⚠️ Trotzdem überziehen & einsetzen',
      style: 'background:var(--st-danger);border-color:color-mix(in srgb,var(--st-danger) 80%,#000);color:#fff',
      cls: 'btn',
      disabled: false,
      isDanger: true
    };
  }
  if(actOverflow){
    return {
      label: 'Trotzdem einsetzen (Override)',
      style: 'background:var(--st-warn);border-color:color-mix(in srgb,var(--st-warn) 80%,#000);color:#0b0d12',
      cls: 'btn',
      disabled: false,
      isDanger: false
    };
  }
  return {
    label: 'Einsetzen',
    style: '',
    cls: 'btn btn-pri',
    disabled: false,
    isDanger: false
  };
}

function spendCosts(it, overrides, skip){
  const { costs, grouped } = groupPowerCosts(it, overrides);
  const plan = calcPowerOverdraftPlan(it, overrides, skip, S);
  if(!plan.ok) return { ok:false, msg:plan.blockMsg };
  const odByRes = new Map(plan.entries.map(e => [e.res, e]));
  const parts = [];
  for(const [res, amt] of grouped){
    if(!amt || (skip && skip.has(res)) || odByRes.has(res)) continue;
    const cur = poolCurrent(res);
    if(cur !== null) setPool(res, cur - amt);
    const burned = Boolean(it.fxBurn) || costs.some(c => c.res === res && c.burn);
    if(burned) addBurn(res, amt, S, it.name || 'Kraft');
    parts.push(`−${amt} ${getResLabel(res)}${burned ? ' ausgebrannt' : ''}`);
  }
  if(plan.hasOverdraft){
    const nm = String(it?.name || '').trim() || 'Kraft';
    plan.entries.forEach(e => {
      setPool(e.res, e.curAfter, S);
      const burned = Boolean(it.fxBurn) || costs.some(c => c.res === e.res && c.burn);
      const spentFromPool = Math.max(0, e.curBefore - e.curAfter);
      if(burned && spentFromPool > 0) addBurn(e.res, spentFromPool, S, nm);
      S.secondary[e.hpField] = Math.max(0, toInt(S.secondary[e.hpField], 0) - e.penalty);
      if(!S.statusEffects) S.statusEffects = {};
      if(!S.statusEffects[e.exhKey]){
        S.statusEffects[e.exhKey] = { active:false, stacks:1, iniDir:1, statOvr:'', advOvr:'', source:'deploy', failCount:0, rulesPaused:false };
      }
      S.statusEffects[e.exhKey].active = true;
      S.statusEffects[e.exhKey].stacks = e.exhAfter;
      S.statusEffects[e.exhKey].source = 'deploy';
      const txt = `−${e.cost} ${e.resLbl} (Überzug ${e.deficit} → −${e.penalty} ${e.hpLbl} & ${e.exhName} ${e.exhAfter}×)`;
      parts.push(txt);
      logChron(`⚠️ Überzug bei „${nm}“: ${e.resLbl} ${e.curBefore} → ${e.curAfter} (Defizit ${e.deficit}) → −${e.penalty} ${e.hpLbl} (${S.secondary[e.hpField]}/${e.hpMaxAfter}) & ${e.exhName} ${e.exhAfter}×.${e.dangerZero ? ` Achtung: ${e.hpLbl} auf 0!` : ''}`);
    });
    invalidateModsCache(S);
    broadcastSheetStatuses(S);
    broadcastSheetResources(S, { force: true });
  }
  return { ok:true, parts, overdraft: plan.hasOverdraft };
}

export function maybeReserveOnUse(it){
  if(!it || !it.reserveOnUse || it.reserved) return null;
  const costs = getReservablePwCosts(it);
  if(!costs.length) return null;
  for(const c of costs){
    const cur = poolCurrent(c.res);
    if(cur !== null && cur < c.amt){ toast(`⚠️ Nicht genügend ${getResLabel(c.res)} zum Reservieren.`); return null; }
  }
  costs.forEach(c => { const cur = poolCurrent(c.res); if(cur !== null) setPool(c.res, cur - c.amt); });
  it.reserved = true;
  it.reservedCosts = costs.map(c => ({ res:c.res, amt:c.amt }));
  return new Set(costs.map(c => c.res));
}

export function isRegenHealRes(res){
  return res === 'lp_regen' || res === 'mlp_regen' || res === 'lp_mlp_regen';
}

export function getHealResLabel(res, sheet = S){
  if(res === 'lp_regen') return 'LP-Regen (Ziel)';
  if(res === 'mlp_regen') return 'mLP-Regen (Ziel)';
  if(res === 'lp_mlp_regen') return 'LP- & mLP-Regen (Ziel)';
  return getResLabel(res, sheet);
}

export function getHealResColor(res){
  if(res === 'lp_regen') return getSecCol('lp') || '#34d399';
  if(res === 'mlp_regen') return getSecCol('mlp') || '#818cf8';
  if(res === 'lp_mlp_regen') return '#2dd4bf';
  return getSecCol(res) || '#34d399';
}

export function formatHealEntryShort(e, sheet = S){
  const res = String(e?.res || '').trim();
  const amt = Math.max(0, toInt(e?.amt, 0));
  if(isRegenHealRes(res)) return `${amt}× ${getHealResLabel(res, sheet)}`;
  return `+${amt} ${getResLabel(res, sheet)}`;
}

export function resolveLocalHealEffects(effects, sheet = S){
  const out = [];
  const M = calcActiveMods(sheet);
  const lpR = Math.max(0, getLpRegen(M, sheet));
  const mlpR = Math.max(0, getMlpRegen(M, sheet));
  (Array.isArray(effects) ? effects : []).forEach(e => {
    const res = String(e?.res || '').trim();
    const amt = Math.max(0, toInt(e?.amt, 0));
    if(!res || !amt) return;
    if(res === 'lp_regen'){
      if(lpR > 0) out.push({ res: 'lp', amt: lpR * amt });
    }else if(res === 'mlp_regen'){
      if(mlpR > 0) out.push({ res: 'mlp', amt: mlpR * amt });
    }else if(res === 'lp_mlp_regen'){
      if(lpR > 0) out.push({ res: 'lp', amt: lpR * amt });
      if(mlpR > 0) out.push({ res: 'mlp', amt: mlpR * amt });
    }else{
      out.push({ res, amt });
    }
  });
  return out;
}

export function getActiveHealEffects(it){
  const raw = Array.isArray(it?.fxHealEffects) ? it.fxHealEffects : [];
  return raw.filter(e => e && String(e.res || '').trim() && toInt(e.amt, 0) > 0)
    .map(e => ({ res: String(e.res).trim(), amt: Math.max(0, toInt(e.amt, 0)) }));
}

export function applyResourceRestoreLocal(effects, { overMax = false } = {}, sheet = S){
  const list = resolveLocalHealEffects(effects, sheet);
  const grouped = new Map();
  list.forEach(e => {
    const r = String(e?.res || '').trim();
    const a = Math.max(0, toInt(e?.amt, 0));
    if(!r || !a) return;
    grouped.set(r, (grouped.get(r) || 0) + a);
  });
  const parts = [];
  let changed = false;
  for(const [res, amt] of grouped.entries()){
    const cur = poolCurrent(res, sheet);
    if(cur === null) continue;
    let next = cur + amt;
    if(!overMax && res !== 'bst'){
      const cap = getEffectivePoolCap(res, null, sheet);
      const effMax = toInt(cap?.effMax, 0);
      if(effMax > 0) next = cur < effMax ? Math.min(effMax, next) : cur;
    }
    const gained = next - cur;
    if(next !== cur){
      setPool(res, next, sheet);
      changed = true;
    }
    const lbl = getResLabel(res, sheet);
    parts.push(gained === amt ? `+${amt} ${lbl} (→ ${next})` : `+${gained} ${lbl} (von +${amt}, → ${next})`);
  }
  return { parts, changed };
}

export function buildCloudHealDeltas(effects, sheet = S){
  const deltas = {};
  const extra = {};
  const labels = [];
  (Array.isArray(effects) ? effects : []).forEach(e => {
    const res = String(e?.res || '').trim();
    const amt = Math.max(0, toInt(e?.amt, 0));
    if(!res || !amt) return;
    if(res === 'lp_regen'){
      deltas.lpRegenMult = (deltas.lpRegenMult || 0) + amt;
      labels.push(`${amt}× LP-Regen`);
      return;
    }
    if(res === 'mlp_regen'){
      deltas.mlpRegenMult = (deltas.mlpRegenMult || 0) + amt;
      labels.push(`${amt}× mLP-Regen`);
      return;
    }
    if(res === 'lp_mlp_regen'){
      deltas.lpRegenMult = (deltas.lpRegenMult || 0) + amt;
      deltas.mlpRegenMult = (deltas.mlpRegenMult || 0) + amt;
      labels.push(`${amt}× LP- & mLP-Regen`);
      return;
    }
    if(res === 'lp') deltas.lpCurrent = (deltas.lpCurrent || 0) + amt;
    else if(res === 'mlp') deltas.mlpCurrent = (deltas.mlpCurrent || 0) + amt;
    else if(res === 'ap') deltas.apCurrent = (deltas.apCurrent || 0) + amt;
    else if(res === 'map') deltas.mapCurrent = (deltas.mapCurrent || 0) + amt;
    else if(res === 'cres') deltas.cres = (deltas.cres || 0) + amt;
    else if(res.startsWith('ex_')){
      const exObj = (sheet.extraSecList || []).find(x => 'ex_' + x.id === res);
      const key = exObj ? (String(exObj.name || '').trim() || exObj.id) : res.slice(3);
      extra[key] = (extra[key] || 0) + amt;
    }
    labels.push(`+${amt} ${getResLabel(res, sheet)}`);
  });
  if(Object.keys(extra).length) deltas.extra = extra;
  return { deltas, labels };
}

export function getActiveStatusSpecs(it){
  return Array.isArray(it?.fxStatusSpecs) ? it.fxStatusSpecs.filter(Boolean) : [];
}

export function needsDeployPrompt(it, overrides = null){
  if(!it) return false;
  const specs = getActiveStatusSpecs(it);
  const hasInteractiveStatus = specs.some(sp => sp.mode === 'choice' || sp.mode === 'any' || sp.target !== 'self' || sp.askStacks || sp.askDur);
  const od = calcPowerOverdraftPlan(it, overrides, null, S);
  return Boolean(od.hasOverdraft || it.fxAskDmg || it.fxAskRes || it.fxXferOn || (it.fxHealOn && getActiveHealEffects(it).length > 0) || hasInteractiveStatus);
}

export function campaignTargets(){
  const camp = resolveSheetCampaignId(S);
  const out = [];
  const seen = new Set();
  (CLOUD.list || []).forEach(ch => {
    if(!ch || !ch.id || ch.id === S.charId || seen.has(ch.id)) return;
    if(!canUserViewCampaignTarget(ch, camp, { includeInitiative: true })) return;
    seen.add(ch.id);
    const enemy = isEnemySheet(ch.id);
    out.push({
      id: ch.id,
      name: String(ch.name || ch.profile?.name || ch._summary?.name || (enemy ? 'NPC' : 'Charakter')),
      enemy,
      activeStatuses: Array.isArray(ch.activeStatuses) ? ch.activeStatuses : []
    });
  });
  out.sort((a, b) => {
    if(a.enemy !== b.enemy) return a.enemy ? 1 : -1;
    return a.name.localeCompare(b.name, 'de');
  });
  return out;
}

export function isStatusOfferTargetForMe(offer){
  if(!offer || !offer.targetCharId) return false;
  const tid = String(offer.targetCharId).trim();
  if(isOpenSheetMatching(tid)) return true;
  if(isEnemySheet(tid)){
    if(CLOUD.isAdmin) return true;
    const ofCamp = String(offer.campaignId || '').trim();
    if(ofCamp && ofCamp !== 'default' && canManageCampaign(ofCamp)) return true;
    const meta = getEnemyMeta(tid);
    return meta.campaignIds.some(cid => canManageCampaign(cid));
  }
  const curUser = String(CLOUD.currentUser || '').trim().toLowerCase();
  if(curUser){
    const own = String(getCharOwner(tid) || '').trim().toLowerCase();
    if(own && own === curUser) return true;
  }
  const ofCamp = String(offer.campaignId || '').trim();
  if(ofCamp && ofCamp !== 'default' && canManageCampaign(ofCamp)) return true;
  return false;
}

export function formatStatusSaveTestShort(saveTest){
  if(!saveTest || !saveTest.enabled) return '';
  const mode = ['target_attr', 'caster_vs_target', 'caster_sg'].includes(saveTest.mode) ? saveTest.mode : 'target_attr';
  const attr = ATTRS.some(a => a.k === saveTest.attr) ? saveTest.attr : 'KO';
  const cAttr = ATTRS.some(a => a.k === saveTest.casterAttr) ? saveTest.casterAttr : 'WK';
  const diff = Math.max(0, Math.min(200, toInt(saveTest.diff, 40)));
  if(mode === 'caster_vs_target') return `${cAttr} vs. Ziel-${attr}`;
  if(mode === 'caster_sg') return `${cAttr} vs. Schwierigkeit ${diff}`;
  return `Ziel-${attr} vs. Schwierigkeit ${diff}`;
}

export function rollTargetSaveTest(saveTest, targetSheet = null, { casterSheet = S, rollFn = null } = {}){
  const mode = ['target_attr', 'caster_vs_target', 'caster_sg'].includes(saveTest?.mode) ? saveTest.mode : 'target_attr';
  const attr = ATTRS.some(a => a.k === saveTest?.attr) ? saveTest.attr : 'KO';
  const casterAttr = ATTRS.some(a => a.k === saveTest?.casterAttr) ? saveTest.casterAttr : 'WK';
  const diff = Math.max(0, Math.min(200, toInt(saveTest?.diff, 40)));
  const defTrig = mode === 'target_attr' ? 'fail' : 'success';
  const triggerOn = ['fail', 'success'].includes(saveTest?.triggerOn) ? saveTest.triggerOn : defTrig;

  const hasTgtSheet = Boolean(targetSheet && typeof targetSheet === 'object' && targetSheet.attributes);
  const tgtM = hasTgtSheet ? calcActiveMods(targetSheet) : null;
  const attrVal = hasTgtSheet ? getAttrTot(attr, tgtM, targetSheet) : 30;
  const tgtAd = hasTgtSheet
    ? getAdvDisForContext({ wRollCat: 'Normaler Test', attrKey: attr, includeInspiration: false, includePreparation: false, includeActionPreparation: false }, tgtM, targetSheet)
    : { autoAdv: 0, autoDis: 0, autoRollMod: 0, rollTwice: null };

  const cSheet = (casterSheet && typeof casterSheet === 'object' && casterSheet.attributes) ? casterSheet : S;
  const hasCasterSheet = Boolean(cSheet && cSheet.attributes);
  const cM = hasCasterSheet ? calcActiveMods(cSheet) : null;
  const casterVal = hasCasterSheet ? getAttrTot(casterAttr, cM, cSheet) : 30;
  const cAd = hasCasterSheet
    ? getAdvDisForContext({ wRollCat: 'Normaler Test', attrKey: casterAttr, includeInspiration: false, includePreparation: false, includeActionPreparation: false }, cM, cSheet)
    : { autoAdv: 0, autoDis: 0, autoRollMod: 0, rollTwice: null };

  let adv = 0, dis = 0, effTh = 0, baseCv = 30, baseDv = diff, rtPick = null, rollMod = 0;
  if(mode === 'caster_vs_target'){
    baseCv = casterVal;
    baseDv = attrVal;
    adv = Math.max(0, toInt(cAd.autoAdv, 0)) + Math.max(0, toInt(tgtAd.autoDis, 0));
    dis = Math.max(0, toInt(cAd.autoDis, 0)) + Math.max(0, toInt(tgtAd.autoAdv, 0));
    effTh = cM?.testTh || 0;
    rtPick = cAd.rollTwice?.pick || null;
    rollMod = toInt(cAd.autoRollMod, 0);
  }else if(mode === 'caster_sg'){
    baseCv = casterVal;
    baseDv = diff;
    adv = Math.max(0, toInt(cAd.autoAdv, 0));
    dis = Math.max(0, toInt(cAd.autoDis, 0));
    effTh = cM?.testTh || 0;
    rtPick = cAd.rollTwice?.pick || null;
    rollMod = toInt(cAd.autoRollMod, 0);
  }else{
    baseCv = attrVal;
    baseDv = diff;
    adv = Math.max(0, toInt(tgtAd.autoAdv, 0));
    dis = Math.max(0, toInt(tgtAd.autoDis, 0));
    effTh = tgtM?.testTh || 0;
    rtPick = tgtAd.rollTwice?.pick || null;
    rollMod = toInt(tgtAd.autoRollMod, 0);
  }

  const rawNet = adv - dis;
  const net = Math.max(-5, Math.min(5, rawNet));
  const bonus = (net === 0 ? 0 : Math.sign(net) * (10 + (Math.abs(net) - 1) * 5)) + effTh;
  const th = baseCv + 50 - baseDv + bonus;
  const doRoll = typeof rollFn === 'function' ? rollFn : (() => Math.floor(Math.random() * 100) + 1);
  let rawR = doRoll(), altR = null;
  if(rtPick === 'lowest' || rtPick === 'highest'){
    const rawR2 = doRoll();
    if(rtPick === 'lowest'){ altR = Math.max(rawR, rawR2); rawR = Math.min(rawR, rawR2); }
    else { altR = Math.min(rawR, rawR2); rawR = Math.max(rawR, rawR2); }
  }
  const r = rollMod ? Math.max(1, Math.min(100, rawR + rollMod)) : rawR;
  const passed = r !== 100 && (r === 1 || r <= th);
  const failed = !passed;
  const triggered = triggerOn === 'success' ? passed : failed;
  const eg = passed ? Math.ceil(r / 10) : 0;
  const meg = failed ? Math.ceil((101 - r) / 10) : 0;
  return {
    mode, attr, casterAttr, attrVal, casterVal, attrKnown: hasTgtSheet, diff, triggerOn,
    rollerIsCaster: mode !== 'target_attr',
    shortLabel: formatStatusSaveTestShort({ enabled: true, mode, attr, casterAttr, diff }),
    adv, dis, rawNet, net, bonus, effTh,
    th, chance: Math.max(1, Math.min(99, th)),
    r, rawR, altR, rollMod, rollTwicePick: rtPick,
    passed, failed, triggered, eg, meg
  };
}

export function buildStatusOfferPayloadEntry(entry, sheet = S){
  if(!entry || !entry.k) return null;
  const op = entry.op === 'remove' ? 'remove' : 'apply';
  const def = findStatusDef(entry.k, sheet);
  const name = String(entry.name || def?.name || entry.k);
  const rawDur = entry.durType || 'default';
  const durType = rawDur === 'default' ? 'default' : normDurMode(rawDur);
  const out = {
    op,
    removeMode: entry.removeMode === 'stacks' ? 'stacks' : 'all',
    k: String(entry.k),
    name,
    stacks: Math.max(1, toInt(entry.stacks, 1)),
    durType,
    durN: Math.max(1, toInt(entry.durN, 1)),
    durOwner: entry.durOwner === 'caster' ? 'caster' : 'target',
    overrideInternal: Boolean(entry.overrideInternal),
    iniDir: normIniDir(entry.iniDir, entry.k === 'abgelenkt' ? -1 : 1),
    checked: entry.checked !== false,
    icon: op === 'remove' ? '🧹' : (def?.icon || (def?.isPos ? '🟢' : '🔴')),
    polarity: def?.polarity || (def?.isPos ? 'pos' : 'neg')
  };
  if(entry.saveTest && entry.saveTest.enabled){
    const mode = ['target_attr', 'caster_vs_target', 'caster_sg'].includes(entry.saveTest.mode) ? entry.saveTest.mode : 'target_attr';
    const defTrig = mode === 'target_attr' ? 'fail' : 'success';
    out.saveTest = {
      enabled: true,
      mode,
      attr: ATTRS.some(a => a.k === entry.saveTest.attr) ? entry.saveTest.attr : 'KO',
      casterAttr: ATTRS.some(a => a.k === entry.saveTest.casterAttr) ? entry.saveTest.casterAttr : 'WK',
      diff: Math.max(0, Math.min(200, toInt(entry.saveTest.diff, 40))),
      triggerOn: ['fail', 'success'].includes(entry.saveTest.triggerOn) ? entry.saveTest.triggerOn : defTrig
    };
    if(entry.saveSpecId) out.saveSpecId = String(entry.saveSpecId);
  }
  if(def?.isCustom) out.customDef = clone(def);
  return out;
}

function resolveLiveActionCampaignId(){
  if((UI.inLobby || UI.mapOpen || UI.inHome) && CLOUD.activeCampaignId) return String(CLOUD.activeCampaignId);
  return resolveSheetCampaignId(S);
}

export async function syncStatusOpsToTarget(targetCharId, targetName, entries, { srcKind = 'power', srcId = '', srcName = 'Effekt', casterCharId = '', logText = '', fallbackToOffer = true } = {}){
  const tid = String(targetCharId || '').trim();
  const cleanEntries = (Array.isArray(entries) ? entries : []).map(e => buildStatusOfferPayloadEntry(e, S)).filter(Boolean);
  if(!tid || !cleanEntries.length) return { ok:false, appliedLabels:[] };
  if(isEditableOpenSheet(tid)){
    const res = applyStatusFromDeployOrOffer(cleanEntries, { srcKind, srcId, srcName, casterCharId: casterCharId || S.charId || '' }, S);
    if(res.appliedParts.length){
      save();
      hooks.syncLiveCalculations?.(false);
      hooks.renderHeader?.();
      hooks.renderMain?.();
      hooks.renderDice?.();
      broadcastSheetStatuses(S);
      broadcastSheetResources(S, { force: true });
      flushCloudSyncNow({ silent: true });
    }
    return { ok:true, local:true, appliedLabels: res.appliedParts };
  }
  const actorName = (isOpenSheetMatching(S?.charId) ? String(S.profile?.name || '').trim() : '') || CLOUD.currentUser || 'Charakter';
  const effCampId = resolveLiveActionCampaignId();
  const res = await applyCloudStatusOps(tid, cleanEntries, {
    srcKind, srcId, srcName,
    casterCharId: casterCharId || (isOpenSheetMatching(S?.charId) ? S.charId : ''),
    targetName, actorName,
    campaignId: effCampId,
    logText: logText || `✨ Statuseffekte durch ${actorName} („${srcName}“): ${cleanEntries.map(e => e.op === 'remove' ? `−${e.name}` : `${e.name}${e.stacks > 1 ? ` ×${e.stacks}` : ''}`).join(', ')}.`
  });
  if(res && res.ok){
    return { ok:true, cloud:true, appliedLabels: Array.isArray(res.appliedLabels) ? res.appliedLabels : [] };
  }
  if(fallbackToOffer){
    sendStatusOffer({ targetCharId: tid, targetName, sourceName: srcName, entries: cleanEntries, srcKind, srcId });
  }
  return { ok:false, fallbackSent: Boolean(fallbackToOffer), error: res?.error || 'Sync fehlgeschlagen', appliedLabels:[] };
}

export function sendStatusOffer({ targetCharId, targetName = '', sourceName = 'Effekt', entries = [], srcKind = 'power', srcId = '' }){
  const tid = String(targetCharId || '').trim();
  const cleanEntries = (Array.isArray(entries) ? entries : []).map(e => buildStatusOfferPayloadEntry(e, S)).filter(Boolean);
  if(!tid || !cleanEntries.length) return false;
  const offerId = uid();
  const actorName = (isOpenSheetMatching(S?.charId) ? String(S.profile?.name || '').trim() : '') || CLOUD.currentUser || 'Charakter';
  const payload = {
    type: 'status_offer',
    offerId,
    campaignId: resolveLiveActionCampaignId(),
    senderTabId: LIVE_TAB_ID,
    tsMs: Date.now(),
    fromCharId: isOpenSheetMatching(S?.charId) ? (S.charId || '') : '',
    fromName: actorName,
    targetCharId: tid,
    targetName: String(targetName || '').trim(),
    sourceName: String(sourceName || 'Effekt').trim(),
    srcKind,
    srcId,
    entries: cleanEntries
  };
  if(JSON.stringify(payload).length > 3400){
    payload.entries = cleanEntries.map(e => {
      if(!e.customDef) return e;
      const copy = { ...e };
      copy.customDef = { k: e.customDef.k, name: e.customDef.name, icon: e.customDef.icon, color: e.customDef.color, polarity: e.customDef.polarity, stackable: e.customDef.stackable, maxStacksExpr: e.customDef.maxStacksExpr || '' };
      return copy;
    });
  }
  sendLiveBroadcast(payload);
  return true;
}

const handledStatusOfferIds = new Set();

export function handleStatusOfferLiveEvent(msg){
  if(!msg || msg.type !== 'status_offer' || !msg.offerId) return;
  if(handledStatusOfferIds.has(msg.offerId)) return;
  if(!isStatusOfferTargetForMe(msg)) return;
  if(!Array.isArray(DUEL.statusOffers)) DUEL.statusOffers = [];
  if(DUEL.statusOffers.some(x => x && x.offerId === msg.offerId)) return;
  DUEL.statusOffers.unshift({
    ...msg,
    entries: (Array.isArray(msg.entries) ? msg.entries : []).map(e => ({ ...e, checked: e.checked !== false }))
  });
  if(DUEL.statusOffers.length > 8) DUEL.statusOffers.length = 8;
  hooks.renderDuelBanner?.();
}

export async function acceptStatusOffer(offerId){
  if(!Array.isArray(DUEL.statusOffers)) return;
  const idx = DUEL.statusOffers.findIndex(x => x && x.offerId === offerId);
  if(idx < 0) return;
  const of = DUEL.statusOffers[idx];
  handledStatusOfferIds.add(offerId);
  DUEL.statusOffers.splice(idx, 1);
  const picked = (of.entries || []).filter(e => e && e.checked !== false);
  hooks.renderDuelBanner?.();
  if(!picked.length) return;
  if(isEditableOpenSheet(of.targetCharId)){
    const res = applyStatusFromDeployOrOffer(picked, {
      srcKind: of.srcKind || 'power',
      srcId: of.srcId || of.offerId,
      srcName: of.sourceName || of.fromName || 'Effekt',
      casterCharId: of.fromCharId || ''
    }, S);
    if(res.appliedParts.length){
      logChron(`✨ Statuseffekt übernommen (von ${of.fromName || 'Aktion'} • „${of.sourceName || 'Effekt'}“): ${res.appliedParts.join(', ')}.`, { kind:'status', refId:of.offerId, name:of.sourceName || '' });
      toast(`✨ Statuseffekt übernommen: ${res.appliedParts.join(', ')}`);
      save();
      hooks.syncLiveCalculations?.(false);
      hooks.renderHeader?.();
      hooks.renderMain?.();
      hooks.renderDice?.();
      broadcastSheetStatuses(S);
      broadcastSheetResources(S, { force: true });
      flushCloudSyncNow({ silent: true });
    }
  }else{
    const res = await applyCloudStatusOps(of.targetCharId, picked, {
      srcKind: of.srcKind || 'power',
      srcId: of.srcId || of.offerId,
      srcName: of.sourceName || of.fromName || 'Effekt',
      casterCharId: of.fromCharId || '',
      targetName: of.targetName || 'Ziel',
      actorName: of.fromName || 'Aktion',
      campaignId: of.campaignId || resolveLiveActionCampaignId()
    });
    if(res?.ok){
      toast(`✨ Statuseffekte direkt auf „${of.targetName || 'Ziel'}“ synchronisiert: ${(res.appliedLabels || []).join(', ') || 'OK'}`);
    }else{
      toast(`⚠️ Konnte Statuseffekte nicht an „${of.targetName || 'Ziel'}“ senden: ${res?.error || 'Fehler'}`);
    }
  }
}

export function declineStatusOffer(offerId){
  if(!Array.isArray(DUEL.statusOffers)) return;
  handledStatusOfferIds.add(offerId);
  DUEL.statusOffers = DUEL.statusOffers.filter(x => x && x.offerId !== offerId);
  hooks.renderDuelBanner?.();
  toast('Statuseffekt-Vorschlag verworfen.');
}

export function getPrimaryCombatActionArt(it){
  if(!it) return '';
  const arts = getPwMainArts(it);
  const combat = arts.find(a => (ACTION_WEIGHTS[a] || 0) > 0);
  if(combat) return combat;
  return arts[0] || '';
}

export function beginDeploy(kind, id, deployOpts = {}){
  const it = findPwItem(kind, id);
  if(!it) return { ok:false };
  const rollIdx = toInt(deployOpts?.rollIdx, 0);
  const autoRollAfter = String(deployOpts?.autoRollAfter || '');
  const combatArts = getPwMainArts(it).filter(a => (ACTION_WEIGHTS[a] || 0) > 0);
  const actionArt = getPrimaryCombatActionArt(it);
  const actCheck = (!deployOpts?.skipActionSpend && actionArt && (ACTION_WEIGHTS[actionArt] || 0) > 0)
    ? hooks.checkInitiativeActionBudget?.(S.charId, actionArt)
    : null;
  const actionBlocked = Boolean(actCheck?.tracked && !actCheck.fits);
  const multiActionChoice = Boolean(!deployOpts?.skipActionSpend && actCheck?.tracked && combatArts.length > 1);
  if(actionBlocked || multiActionChoice || needsDeployPrompt(it)){
    const healEffects = it.fxHealOn ? getActiveHealEffects(it) : [];
    const statusSpecs = getActiveStatusSpecs(it);
    const isAoE = Boolean(it.fxAoE);
    UI.fxPrompt = {
      kind, id,
      rollIdx,
      autoRollAfter,
      actionArt,
      actionAccel: false,
      actionSkip: Boolean(deployOpts?.skipActionSpend),
      actionBlocked,
      dmg: String(it.fxDmg || '0'),
      res: {},
      targetId: '',
      targetIds: [],
      healTargetId: S.charId || '',
      healTargetIds: isAoE && S.charId ? [S.charId] : [],
      healAmts: healEffects.map(e => String(e.amt)),
      statusPicks: statusSpecs.map(sp => {
        const isMulti = sp.target === 'multi' || (isAoE && sp.target !== 'self');
        const fixedKeys = getStatusSpecKeys(sp);
        const defKey = sp.mode === 'choice'
          ? (sp.choices?.[0] || sp.statusKey || 'gestaerkt')
          : (sp.op === 'remove' && sp.mode === 'any' ? '' : (fixedKeys[0] || sp.statusKey || 'gestaerkt'));
        return {
          specId: sp.id,
          enabled: true,
          op: sp.op === 'remove' ? 'remove' : 'apply',
          removeMode: sp.removeMode === 'stacks' ? 'stacks' : 'all',
          statusKey: defKey,
          statusKeys: sp.mode === 'fixed' ? fixedKeys : (defKey ? [defKey] : []),
          stacks: String(sp.stacks || '1'),
          stacksByKey: clone(sp.stacksByKey || {}),
          durType: sp.durType || 'default',
          durN: Math.max(1, toInt(sp.durN, 1)),
          durOwner: sp.durOwner === 'caster' ? 'caster' : 'target',
          overrideInternal: Boolean(sp.overrideInternal),
          iniDir: normIniDir(sp.iniDir, defKey === 'abgelenkt' ? -1 : 1),
          targetId: sp.target === 'self' ? (S.charId || '') : (S.charId || ''),
          targetIds: isMulti ? [] : []
        };
      })
    };
    getActivePwUseCosts(it).forEach(c => { UI.fxPrompt.res[c.res] = String(c.amt); });
    if(!Object.keys(UI.fxPrompt.res).length && it.fxAskRes && it.fxAskResKey){
      UI.fxPrompt.res[it.fxAskResKey] = '1';
    }
    hooks.renderFxPrompt?.();
    return { ok:true, prompted:true };
  }
  return finishDeploy(kind, id, {
    rollIdx,
    autoRollAfter,
    skipActionSpend: Boolean(deployOpts?.skipActionSpend)
  });
}

export function finishDeploy(kind, id, opts = {}){
  const it = findPwItem(kind, id);
  if(!it) return { ok:false };
  UI.fxPrompt = null;
  const nm = String(it.name || '').trim() || (kind === 'augment' ? 'Augment' : 'Kraft');
  const reservedNow = maybeReserveOnUse(it);
  const spent = spendCosts(it, opts.res || null, reservedNow);
  if(!spent.ok){ toast(`⚠️ ${spent.msg}`); hooks.renderFxPrompt?.(); return { ok:false }; }
  const mode = it.fxDurOn ? normDurMode(it.fxDurMode) : '';
  const dmg = Math.max(0, toInt(opts.dmg !== undefined ? opts.dmg : it.fxDmg, 0));
  const dmgName = String(it.fxDmgName || '').trim();
  const parts = [...spent.parts];
  if(!opts.skipActionSpend && !opts.actionSkip){
    const actArt = opts.actionArt || getPrimaryCombatActionArt(it);
    if(actArt && (ACTION_WEIGHTS[actArt] || 0) > 0){
      const actRes = hooks.spendInitiativeAction?.(S.charId, actArt, {
        label: nm,
        accelerated: Boolean(opts.actionAccel),
        force: Boolean(opts.forceAction)
      });
      if(actRes?.tracked && (actRes.spent || opts.actionAccel)){
        parts.push(
          actRes.forced
            ? `⏱ ${actRes.effArt} (Override)`
            : opts.actionAccel
              ? `⚡ ${actRes.effArt} (beschl.)`
              : `⏱ ${actRes.effArt}${actRes.usesQuickAsMain ? ' (als Haupt)' : ''}`
        );
      }
    }
  }
  const stToks = parseStatusTokens(it.effects) || [];
  const tokStatusEntries = stToks.map(tk => {
    const def = findStatusDef(tk.statusKey, S);
    if(!def) return null;
    return { k: def.k, stacks: def.stackable === false ? 1 : Math.max(1, toInt(tk.stacks, 1)), iniDir: def.k === 'abgelenkt' ? -1 : 1 };
  }).filter(Boolean);
  if(mode && mode !== 'manual'){
    const left = startLeft(mode, it.fxDurN);
    upsertActiveFx({
      id: uid(), powerId: it.id, kind, name: nm, mode, left, dmg, dmgName, fromIni: true, createdAtMs: Date.now(),
      adv: null,
      ...(tokStatusEntries.length ? { statusEffects: tokStatusEntries } : {})
    }, S);
    parts.push(durLabel(mode, left));
    if(dmg) parts.push(`+${dmg} Schaden`);
  }else if(dmg){
    upsertActiveFx({ id: uid(), powerId: it.id, kind, name: nm, mode:'phases', left: 1, dmg, dmgName, fromIni: true, createdAtMs: Date.now(), adv: null }, S);
    parts.push(`+${dmg} Schaden diese Runde`);
  }
  const xferList = it.fxXferOn ? getActiveXferList(it) : [];
  const xferTargets = (it.fxAoE && Array.isArray(opts.targetIds) && opts.targetIds.length)
    ? [...new Set(opts.targetIds.map(x => String(x || '').trim()).filter(Boolean))]
    : (String(opts.targetId || '').trim() ? [String(opts.targetId || '').trim()] : []);
  if(xferList.length > 0 && xferTargets.length > 0){
    const allT = campaignTargets();
    const selfName = String(S.profile?.name || '').trim() || 'Charakter';
    xferTargets.forEach(tgtId => {
      const isSelf = tgtId === S.charId;
      const tgt = isSelf ? { id: S.charId, name: selfName } : allT.find(t => t.id === tgtId);
      if(!tgt) return;
      const tgtName = tgt.name || 'Ziel';
      let missingIniNoted = false;
      let anyPlaced = false;
      xferList.forEach((xe, xIdx) => {
        const scope = ['all','hit','attr','skill','vsHit'].includes(xe.scope) ? xe.scope : 'all';
        const skillName = String((S.skills||[]).find(s => s.id === xe.skillId)?.name || '');
        const isSit = Boolean(xe.situativ);
        const sitLabel = String(xe.sitLabel || '').trim() || nm;
        const adv = {
          kind: xe.kind === 'dis' ? 'dis' : 'adv',
          n: Math.max(1, toInt(xe.n, 1)),
          scope,
          attrKey: String(xe.attrKey || ''),
          skillId: String(xe.skillId || ''),
          skillName,
          label: scope === 'vsHit' ? 'Treffer gegen das Ziel' : scope === 'hit' ? 'Trefferwürfe' : scope === 'attr' ? (xe.attrKey || 'Attribut') : scope === 'skill' ? (skillName || 'Fertigkeit') : 'Alle Tests',
          situativ: isSit,
          sitLabel,
          sitEnabled: isSit ? false : true
        };
        const effMode = xe.durMode
          ? normDurMode(xe.durMode)
          : (mode ? mode : (isSit ? 'manual' : 'phases'));
        const effDurN = xe.durMode ? Math.max(1, toInt(xe.durN, 1)) : Math.max(1, toInt(it.fxDurN, 1));
        const effLeft = effMode === 'manual' ? 1 : startLeft(effMode, effDurN);
        const fxPowerId = (xferList.length > 1 || xe.id !== 'legacy_xfer') ? `${it.id}:x:${xe.id || xIdx}` : it.id;
        const placed = {
          id: uid(),
          powerId: fxPowerId,
          kind,
          name: isSit ? sitLabel : nm,
          mode: effMode,
          left: effLeft,
          dmg: 0,
          fromIni: true,
          createdAtMs: Date.now(),
          xfer: true,
          adv
        };
        if(isSelf) upsertActiveFx(placed, S);
        const placedOk = hooks.placeFxOnChar?.(tgtId, placed);
        if(!placedOk && !isSelf){
          hooks.pushFxRequest?.({
            id: placed.id, fromCharId: S.charId, fromName: selfName,
            toCharId: tgtId, toName: tgtName, kind: adv.kind, n: adv.n, scope, attrKey: adv.attrKey,
            skillId: adv.skillId, skillName, situativ: isSit, sitLabel,
            mode: placed.mode, left: placed.left, powerName: nm, powerId: fxPowerId
          });
          missingIniNoted = true;
        }else{
          anyPlaced = true;
        }
      });
      if(missingIniNoted && !anyPlaced) parts.push(`${tgtName} fehlt in der Initiative (Anfrage gesendet)`);
      else parts.push(`${xferList.length > 1 ? `${xferList.length}× ` : ''}Auf ${tgtName}`);
    });
  }
  const baseHealEffects = it.fxHealOn ? getActiveHealEffects(it) : [];
  if(baseHealEffects.length > 0){
    const effHealList = baseHealEffects.map((e, idx) => ({
      res: e.res,
      amt: (Array.isArray(opts.healAmts) && opts.healAmts[idx] !== undefined)
        ? Math.max(0, toInt(opts.healAmts[idx], e.amt))
        : e.amt
    })).filter(e => e.amt > 0);
    const healTargets = (it.fxAoE && Array.isArray(opts.healTargetIds) && opts.healTargetIds.length)
      ? [...new Set(opts.healTargetIds.map(x => String(x || '').trim()).filter(Boolean))]
      : (String(opts.healTargetId || '').trim() ? [String(opts.healTargetId || '').trim()] : []);
    if(effHealList.length > 0 && healTargets.length > 0){
      const actorName = String(S.profile?.name || '').trim() || 'Charakter';
      const allT = campaignTargets();
      healTargets.forEach(healTargetId => {
        if(healTargetId === S.charId){
          const applied = applyResourceRestoreLocal(effHealList, { overMax: Boolean(it.fxHealOverMax) }, S);
          if(applied.parts.length){
            parts.push(`💚 Selbst: ${applied.parts.join(', ')}`);
            logChron(`💚 „${nm}“ eingesetzt (Selbst): ${applied.parts.join(', ')}.`, { kind, refId: it.id, name: nm });
          }
        }else{
          const tgt = allT.find(t => t.id === healTargetId);
          if(!tgt) return;
          const tgtName = tgt.name || 'Ziel';
          const { deltas, labels } = buildCloudHealDeltas(effHealList, S);
          if(Object.keys(deltas).length){
            parts.push(`💚 → ${tgtName}: ${labels.join(', ')}`);
            const logForTarget = `💚 Heilung/Wiederherstellung durch ${actorName} („${nm}“): ${labels.join(', ')}.`;
            logChron(`💚 „${nm}“ auf ${tgtName}: ${labels.join(', ')}.`, { kind, refId: it.id, name: nm });
            applyCloudResourceDelta(healTargetId, deltas, logForTarget, { clampMax: !it.fxHealOverMax }).then(res => {
              if(!res?.ok){
                toast(`⚠️ Heilung auf „${tgtName}“ fehlgeschlagen: ${res?.error || 'Unbekannter Fehler'}`, 4800);
              }else{
                toast(`💚 „${tgtName}“ wiederhergestellt (${labels.join(', ')})!`);
              }
            });
          }
        }
      });
    }
  }
  if(tokStatusEntries.length){
    withPoolSync(() => {
      tokStatusEntries.forEach(se => {
        if(!S.statusEffects[se.k]) S.statusEffects[se.k] = { active:false, stacks:1, iniDir:se.k === 'abgelenkt' ? -1 : 1, statOvr:'', advOvr:'', source:'deploy', failCount:0, rulesPaused:false };
        S.statusEffects[se.k].active = true;
        S.statusEffects[se.k].stacks = se.stacks;
        S.statusEffects[se.k].source = 'deploy';
      });
    });
    broadcastSheetStatuses(S);
    hooks.syncOwnCharToInitiative?.(S);
  }
  const selfStatuses = Array.isArray(it.fxSelfStatuses) ? it.fxSelfStatuses : [];
  if(selfStatuses.length){
    const stRes = applyTimedSelfStatuses(selfStatuses, {
      srcKind: kind,
      srcId: it.id,
      srcName: nm,
      defaultMode: 'phases',
      defaultPhases: it.fxDurOn ? toInt(it.fxDurN, 1) : 0
    }, S);
    if(stRes.appliedParts.length) parts.push(`✨ ${stRes.appliedParts.join(', ')}`);
  }
  const statusSpecs = getActiveStatusSpecs(it);
  if(statusSpecs.length){
    const picks = Array.isArray(opts.statusPicks) ? opts.statusPicks : statusSpecs.map(sp => {
      const fKeys = getStatusSpecKeys(sp);
      return {
        specId: sp.id,
        enabled: true,
        op: sp.op === 'remove' ? 'remove' : 'apply',
        removeMode: sp.removeMode === 'stacks' ? 'stacks' : 'all',
        statusKey: sp.mode === 'choice' ? (sp.choices?.[0] || sp.statusKey) : (fKeys[0] || sp.statusKey),
        statusKeys: sp.mode === 'fixed' ? fKeys : [],
        stacks: sp.stacks || '1',
        stacksByKey: clone(sp.stacksByKey || {}),
        durType: sp.durType || 'default',
        durN: sp.durN || 1,
        durOwner: sp.durOwner || 'target',
        overrideInternal: Boolean(sp.overrideInternal),
        iniDir: normIniDir(sp.iniDir, sp.statusKey === 'abgelenkt' ? -1 : 1),
        targetId: sp.target === 'self' ? (S.charId || '') : '',
        targetIds: []
      };
    });
    const selfSpecEntries = [];
    const byRemoteTarget = new Map();
    const allTargets = campaignTargets();
    const saveNotes = [];
    const casterName = String(S.profile?.name || '').trim() || CLOUD.currentUser || 'Charakter';
    const effCampId = resolveSheetCampaignId(S);
    picks.forEach((pk, idx) => {
      if(!pk || pk.enabled === false) return;
      const sp = statusSpecs[idx] || {};
      const keysToApply = sp.mode === 'fixed'
        ? (Array.isArray(pk.statusKeys) && pk.statusKeys.length ? pk.statusKeys : getStatusSpecKeys(sp))
        : (pk.statusKey ? [pk.statusKey] : []);
      if(!keysToApply.length) return;
      const rawDur = pk.durType || sp.durType || 'default';
      const isMulti = sp.target === 'multi' || (Boolean(it.fxAoE) && sp.target !== 'self');
      const targetIdList = sp.target === 'self'
        ? [S.charId || '']
        : (isMulti && Array.isArray(pk.targetIds) && pk.targetIds.length)
        ? [...new Set(pk.targetIds.map(x => String(x || '').trim()).filter(Boolean))]
        : (String(pk.targetId || '').trim() ? [String(pk.targetId || '').trim()] : []);
      const hasSave = Boolean(sp.saveTest?.enabled);
      const specEntries = keysToApply.map(stKey => {
        const fbStk = getStatusSpecStacksForKey(sp, stKey, pk.stacks ?? sp.stacks ?? '1');
        const stkStr = getStatusSpecStacksForKey(pk, stKey, fbStk);
        const evStk = /^\d+$/.test(stkStr) ? parseInt(stkStr, 10) : Math.max(1, Math.floor(evalDynamicFormula(stkStr, null, S)?.value || 1));
        return {
          op: pk.op === 'remove' || sp.op === 'remove' ? 'remove' : 'apply',
          removeMode: (pk.removeMode || sp.removeMode) === 'stacks' ? 'stacks' : 'all',
          k: stKey,
          stacks: Math.max(1, evStk),
          durType: rawDur === 'default' ? 'default' : normDurMode(rawDur),
          durN: Math.max(1, toInt(pk.durN ?? sp.durN, 1)),
          durOwner: (pk.durOwner || sp.durOwner) === 'caster' ? 'caster' : 'target',
          overrideInternal: Boolean(pk.overrideInternal ?? sp.overrideInternal),
          iniDir: normIniDir(pk.iniDir, stKey === 'abgelenkt' ? -1 : 1)
        };
      });
      targetIdList.forEach(tid => {
        const isSelfTgt = !tid || tid === S.charId;
        const tObj = isSelfTgt ? null : allTargets.find(t => t.id === tid);
        if(!isSelfTgt && !tObj) return;
        const tName = isSelfTgt ? casterName : (tObj.name || 'Ziel');
        if(hasSave){
          const tSheet = isSelfTgt ? S : getCachedForeignSheet(tid);
          const sv = rollTargetSaveTest(sp.saveTest, tSheet, { casterSheet: S, rollFn: opts.rollFn || null });
          const rollObj = { r: sv.r, rawR: sv.rawR, altR: sv.altR, rollTwicePick: sv.rollTwicePick, rollMod: sv.rollMod, ok: sv.passed, crit: false, baseEg: sv.eg, eg: sv.eg, egMult: 1, meg: sv.meg };
          const tgtIsEnemy = !isSelfTgt && Boolean(tObj?.enemy || isEnemySheet(tid));
          const rollerIsEnemy = Boolean(isEnemySheet(S));
          publishLiveRoll({
            id: uid(), tsMs: Date.now(), ts: new Date().toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit', second:'2-digit' }),
            senderTabId: LIVE_TAB_ID,
            charId: sv.rollerIsCaster ? (S.charId || '') : (isSelfTgt ? (S.charId || '') : tid),
            charName: sv.rollerIsCaster ? casterName : tName,
            playerName: (sv.rollerIsCaster ? rollerIsEnemy : tgtIsEnemy) ? 'SL' : String(CLOUD.currentUser || S.owner || '').trim(),
            campaignId: effCampId,
            label: `🎲 „${nm}“ (${sv.shortLabel})${sv.rollerIsCaster && !isSelfTgt ? ` → ${tName}` : ''}`,
            vsCharId: sv.rollerIsCaster && !isSelfTgt ? tid : '',
            vsCharName: sv.rollerIsCaster && !isSelfTgt ? tName : '',
            th: sv.th, egMult: 1, chance: sv.chance,
            cv: (sv.rollerIsCaster ? rollerIsEnemy : tgtIsEnemy) ? '?' : (sv.rollerIsCaster ? sv.casterVal : sv.attrVal),
            dv: sv.mode === 'caster_vs_target' ? (tgtIsEnemy ? '?' : sv.attrVal) : sv.diff,
            adv: sv.adv, dis: sv.dis, net: sv.rawNet, bonus: sv.bonus, effTh: sv.effTh,
            formula: `🎲 ${sv.rollerIsCaster ? casterName : tName}: ${sv.shortLabel} → Schwelle ${sv.th} (${sv.triggered ? 'Effekt greift' : 'kein Effekt'})`,
            cnt: 1, res: [rollObj]
          });
          if(!sv.triggered){
            saveNotes.push(`🛡️ ${tName}: ${sv.shortLabel} (${sv.r}/${sv.th}) → kein Effekt`);
            logChron(`🎲 „${nm}“ → ${tName} (${sv.shortLabel}: ${sv.r} vs. Schwelle ${sv.th}) – Effekt nicht ausgelöst.`, { kind, refId: it.id, name: nm });
            return;
          }
          saveNotes.push(`✨ ${tName}: ${sv.shortLabel} (${sv.r}/${sv.th}) → ausgelöst`);
        }
        specEntries.forEach(entry => {
          if(isSelfTgt){
            selfSpecEntries.push(entry);
          }else{
            if(!byRemoteTarget.has(tid)) byRemoteTarget.set(tid, []);
            byRemoteTarget.get(tid).push(entry);
          }
        });
      });
    });
    if(saveNotes.length) parts.push(saveNotes.join(' · '));
    if(selfSpecEntries.length){
      const guardedSelf = guardStatusOpsNoConflict(selfSpecEntries);
      if(guardedSelf.conflictKeys.length){
        const cNames = guardedSelf.conflictKeys.map(ck => findStatusDef(ck, S)?.name || ck).join(', ');
        toast(`⚠️ Konflikt verhindert: ${cNames} wird nicht gleichzeitig hinzugefügt und entfernt.`, 4500);
      }
      if(guardedSelf.entries.length){
        const stRes = applyStatusFromDeployOrOffer(guardedSelf.entries, { srcKind: kind, srcId: it.id, srcName: nm, casterCharId: S.charId || '' }, S);
        if(stRes.appliedParts.length){
          parts.push(`✨ ${stRes.appliedParts.join(', ')}`);
          logChron(`✨ „${nm}“ eingesetzt: ${stRes.appliedParts.join(', ')}.`, { kind, refId: it.id, name: nm });
        }
      }
    }
    if(byRemoteTarget.size){
      for(const [tid, rawList] of byRemoteTarget.entries()){
        const tObj = allTargets.find(t => t.id === tid);
        if(!tObj) continue;
        const tName = tObj.name || 'Ziel';
        const guarded = guardStatusOpsNoConflict(rawList);
        if(guarded.conflictKeys.length){
          const cNames = guarded.conflictKeys.map(ck => findStatusDef(ck, S)?.name || ck).join(', ');
          toast(`⚠️ Konflikt auf „${tName}“ verhindert: ${cNames} wird nicht gleichzeitig hinzugefügt und entfernt.`, 4500);
        }
        const list = guarded.entries;
        if(!list.length) continue;
        const lbls = list.map(e => `${e.op === 'remove' ? '−' : ''}${findStatusDef(e.k, S)?.name || e.k}${e.stacks > 1 && (e.op !== 'remove' || e.removeMode === 'stacks') ? ` ×${e.stacks}` : ''}`).join(', ');
        parts.push(`✨ → ${tName}: ${lbls}`);
        logChron(`✨ Statuseffekt durch „${nm}“ auf ${tName}: ${lbls}.`, { kind, refId: it.id, name: nm });
        syncStatusOpsToTarget(tid, tName, list, { srcKind: kind, srcId: it.id, srcName: nm, casterCharId: S.charId || '' }).then(res => {
          if(res?.ok){
            toast(`✨ Auf „${tName}“ synchronisiert: ${(res.appliedLabels || []).join(', ') || lbls}`);
          }else if(res?.fallbackSent){
            toast(`📨 Offline-Fallback: Statuseffekt-Vorschlag an „${tName}“ gesendet.`);
          }
        });
      }
    }
  }
  pushFxToIni(S);

  save();
  toast(`⚡ „${nm}“ eingesetzt${parts.length ? ` (${parts.join(', ')})` : ''}.`);
  const openDice = Boolean(it.actionRoll?.enabled);
  const autoRollAfter = String(opts.autoRollAfter || '');
  hooks.afterDeploy?.((openDice || autoRollAfter) ? { kind, id, rollIdx: toInt(opts.rollIdx, 0), autoRollAfter } : null);
  return { ok:true, openDice };
}

export function applyPowerRollDeployment(kind, id, { spendResources = true } = {}){
  const it = findPwItem(kind, id);
  if(!it) return { ok:true, parts:[] };
  const nm = String(it.name || '').trim() || (kind === 'augment' ? 'Augment' : 'Kraft');
  const parts = [];
  if(spendResources){
    const reservedNow = maybeReserveOnUse(it);
    const spent = spendCosts(it, null, reservedNow);
    if(!spent.ok) return { ok:false, msg:spent.msg, parts:[] };
    parts.push(...spent.parts);
    const mode = it.fxDurOn ? normDurMode(it.fxDurMode) : '';
    const dmg = Math.max(0, toInt(it.fxDmg, 0));
    const dmgName = String(it.fxDmgName || '').trim();
    const stToks = parseStatusTokens(it.effects) || [];
    const tokStatusEntries = stToks.map(tk => {
      const def = findStatusDef(tk.statusKey, S);
      if(!def) return null;
      return { k: def.k, stacks: def.stackable === false ? 1 : Math.max(1, toInt(tk.stacks, 1)), iniDir: def.k === 'abgelenkt' ? -1 : 1 };
    }).filter(Boolean);
    if(mode && mode !== 'manual'){
      const left = startLeft(mode, it.fxDurN);
      upsertActiveFx({
        id: uid(), powerId: it.id, kind, name: nm, mode, left, dmg, dmgName, fromIni: true, createdAtMs: Date.now(), adv: null,
        ...(tokStatusEntries.length ? { statusEffects: tokStatusEntries } : {})
      }, S);
      parts.push(durLabel(mode, left));
      if(dmg) parts.push(`+${dmg} Schaden`);
    }else if(dmg){
      upsertActiveFx({ id: uid(), powerId: it.id, kind, name: nm, mode:'phases', left: 1, dmg, dmgName, fromIni: true, createdAtMs: Date.now(), adv: null }, S);
      parts.push(`+${dmg} Schaden diese Runde`);
    }
    if(tokStatusEntries.length){
      withPoolSync(() => {
        tokStatusEntries.forEach(se => {
          if(!S.statusEffects[se.k]) S.statusEffects[se.k] = { active:false, stacks:1, iniDir:se.k === 'abgelenkt' ? -1 : 1, statOvr:'', advOvr:'', source:'deploy', failCount:0, rulesPaused:false };
          S.statusEffects[se.k].active = true;
          S.statusEffects[se.k].stacks = se.stacks;
          S.statusEffects[se.k].source = 'deploy';
        });
      });
      broadcastSheetStatuses(S);
      hooks.syncOwnCharToInitiative?.(S);
    }
    const selfStatuses = Array.isArray(it.fxSelfStatuses) ? it.fxSelfStatuses : [];
    if(selfStatuses.length){
      const stRes = applyTimedSelfStatuses(selfStatuses, {
        srcKind: kind,
        srcId: it.id,
        srcName: nm,
        defaultMode: 'phases',
        defaultPhases: it.fxDurOn ? toInt(it.fxDurN, 1) : 0
      }, S);
      if(stRes.appliedParts.length) parts.push(`✨ ${stRes.appliedParts.join(', ')}`);
    }
    const selfFixedSpecs = getActiveStatusSpecs(it).filter(sp => sp.mode === 'fixed' && sp.target === 'self' && sp.triggerWhen === 'always');
    if(selfFixedSpecs.length){
      const rawEntries = selfFixedSpecs.flatMap(sp => {
        return getStatusSpecKeys(sp).map(k => {
          const stkStr = getStatusSpecStacksForKey(sp, k);
          const evStk = /^\d+$/.test(stkStr) ? parseInt(stkStr, 10) : Math.max(1, Math.floor(evalDynamicFormula(stkStr, null, S)?.value || 1));
          return {
            op: sp.op === 'remove' ? 'remove' : 'apply',
            removeMode: sp.removeMode === 'stacks' ? 'stacks' : 'all',
            k, stacks: evStk, durType: sp.durType || 'default', durN: sp.durN, durOwner: sp.durOwner,
            overrideInternal: Boolean(sp.overrideInternal), iniDir: sp.iniDir
          };
        });
      });
      const guarded = guardStatusOpsNoConflict(rawEntries);
      if(guarded.entries.length){
        const stRes = applyStatusFromDeployOrOffer(guarded.entries, { srcKind: kind, srcId: it.id, srcName: nm, casterCharId: S.charId || '' }, S);
        if(stRes.appliedParts.length) parts.push(`✨ ${stRes.appliedParts.join(', ')}`);
      }
    }
    pushFxToIni(S);
    if(parts.length || tokStatusEntries.length || selfStatuses.length || selfFixedSpecs.length) save();
  }
  return { ok:true, parts, name:nm };
}

export function acceptFxRequest(req){
  if(!req || req.toCharId !== S.charId) return;
  const n = Math.max(1, toInt(req.n, 1));
  const word = req.kind === 'dis' ? (n === 1 ? 'Nachteil' : 'Nachteile') : (n === 1 ? 'Vorteil' : 'Vorteile');
  const isSit = Boolean(req.situativ);
  const sitLabel = String(req.sitLabel || req.powerName || '').trim() || `${n} ${word}`;
  const ziel = req.scope === 'attr' ? (req.attrKey || 'Attribut') : req.scope === 'skill' ? (req.skillName || 'Fertigkeit') : req.scope === 'hit' ? 'Trefferwürfe' : req.scope === 'vsHit' ? 'Treffer gegen dich' : 'Alle Tests';
  upsertActiveFx({
    id: req.id || uid(),
    powerId: `xfer:${req.id}`,
    kind: 'xfer',
    name: isSit ? sitLabel : `${n} ${word} von ${req.fromName || 'jemand'}`,
    mode: normDurMode(req.mode),
    left: Math.max(1, toInt(req.left, 1)),
    dmg: 0,
    fromIni: true,
    xfer: true,
    createdAtMs: Date.now(),
    adv: {
      kind: req.kind === 'dis' ? 'dis' : 'adv',
      n,
      scope: req.scope || 'all',
      attrKey: req.attrKey || '',
      skillId: req.skillId || '',
      skillName: req.skillName || '',
      label: ziel,
      situativ: isSit,
      sitLabel,
      sitEnabled: isSit ? false : true
    }
  }, S);
  pushFxToIni(S);
  hooks.dropFxRequest?.(req.id);
  logChron(`Effekt angenommen: ${isSit ? '[Situativ] ' : ''}${n} ${word} auf ${ziel} (${durLabel(req.mode, req.left)}).`, { kind:'xfer', refId:req.id, name:req.fromName || '' });
  save();
  toast(`✓ ${isSit ? 'Situativ: ' : ''}${n} ${word} auf ${ziel} aktiv.`);
  hooks.renderHeader?.();
  hooks.renderMain?.();
  hooks.renderDice?.();
}

export function declineFxRequest(id){
  hooks.dropFxRequest?.(id);
  toast('Anfrage abgelehnt.');
  hooks.renderMain?.();
}

export function renderFxPromptHtml(){
  const p = UI.fxPrompt;
  if(!p) return '';
  const it = findPwItem(p.kind, p.id);
  if(!it) return '';
  const costs = getActivePwUseCosts(it);
  const healEffects = it.fxHealOn ? getActiveHealEffects(it) : [];
  const statusSpecs = getActiveStatusSpecs(it);
  const isAoE = Boolean(it.fxAoE);
  const needTargets = Boolean(it.fxXferOn || healEffects.length > 0 || statusSpecs.some(sp => sp.target !== 'self'));
  const targets = needTargets ? campaignTargets() : [];
  const hasEnemyTargets = targets.some(t => t.enemy);
  const selfName = String(S.profile?.name || '').trim() || 'Eigener Charakter';
  const curHealTarget = p.healTargetId !== undefined ? p.healTargetId : (S.charId || '');
  const curHealTargets = Array.isArray(p.healTargetIds) ? p.healTargetIds : [];
  const picks = Array.isArray(p.statusPicks) ? p.statusPicks : [];
  const allDefs = getAllStatusDefs(S);

  const renderMultiTargetChips = (selectedIds, toggleAction, extraAttrs) => {
    const selSet = new Set(Array.isArray(selectedIds) ? selectedIds : []);
    const allOpts = [{ id: S.charId || '', name: `Selbst (${selfName})`, enemy: false, isSelf: true }, ...targets];
    return `<div class="space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-1">
        <span class="text-[11px] font-bold">🌐 Ziele wählen (${selSet.size} gewählt):</span>
        <div class="flex flex-wrap gap-1">
          ${hasEnemyTargets ? `<button type="button" data-action="${toggleAction}-preset" ${extraAttrs} data-preset="enemies" class="st-badge-npc cursor-pointer hover:brightness-110">Alle NSCs</button>` : ''}
          <button type="button" data-action="${toggleAction}-preset" ${extraAttrs} data-preset="allies" class="st-chip is-ok cursor-pointer hover:brightness-110">Alle Verbündeten</button>
          <button type="button" data-action="${toggleAction}-preset" ${extraAttrs} data-preset="clear" class="st-chip cursor-pointer hover:brightness-110">Leeren</button>
        </div>
      </div>
      <div class="flex flex-wrap gap-1.5">${allOpts.map(t => {
        const on = selSet.has(t.id);
        const cls = on
          ? (t.enemy ? 'is-npc st-npc-default' : '')
          : '';
        const styleAttr = on
          ? (t.enemy ? 'border-color:var(--st-npc-b);background:var(--st-npc-s);color:var(--st-npc)' : 'border-color:var(--accB);background:var(--accS);color:var(--accT)')
          : 'border-color:var(--bdr);background:var(--st-subtle);color:var(--mut)';
        return `<button type="button" data-action="${toggleAction}" ${extraAttrs} data-tid="${esc(t.id)}" class="btn py-1 px-2 text-xs font-bold border ${cls}" style="${styleAttr}">${on ? '☑ ' : '☐ '}${t.isSelf ? 'Selbst: ' : (t.enemy ? '[NSC] ' : '')}${esc(t.name)}</button>`;
      }).join('')}</div>
    </div>`;
  };

  const statusBlocksHtml = statusSpecs.map((sp, sIdx) => {
    const isRemove = sp.op === 'remove';
    const isChoice = sp.mode === 'choice';
    const isAny = isRemove && sp.mode === 'any';
    const isMulti = sp.target === 'multi' || (isAoE && sp.target !== 'self');
    const fixedKeys = getStatusSpecKeys(sp);
    const pk = picks[sIdx] || { enabled:true, op:sp.op||'apply', removeMode:sp.removeMode||'all', statusKey:fixedKeys[0]||sp.statusKey, statusKeys:fixedKeys, stacks:sp.stacks||'1', stacksByKey:clone(sp.stacksByKey||{}), durType:sp.durType||'default', durN:sp.durN||1, durOwner:sp.durOwner||'target', overrideInternal:Boolean(sp.overrideInternal), iniDir:normIniDir(sp.iniDir,sp.statusKey==='abgelenkt'?-1:1), targetId:sp.target==='self'?(S.charId||''):'', targetIds:[] };
    const activeKeys = (!isChoice && !isAny) ? (Array.isArray(pk.statusKeys) && pk.statusKeys.length ? pk.statusKeys : fixedKeys) : (pk.statusKey ? [pk.statusKey] : []);
    const activeDefs = activeKeys.map(k => findStatusDef(k, S)).filter(Boolean);
    const anyStackable = isChoice || !activeDefs.length || activeDefs.some(d => d.stackable !== false);
    const hasIniChoice = !isRemove && activeDefs.some(d => d.hasIniChoice);
    const conflictPromptKeys = getConflictingStatusKeysForSpec(statusSpecs, sIdx);
    const durMeta = STATUS_DUR_TYPES.find(d => d.k === pk.durType);
    const hasN = Boolean(durMeta?.hasN || pk.durType === 'turns');
    const unitLbl = (pk.durType === 'phases' || pk.durType === 'phaseStart') ? (toInt(pk.durN, 1) === 1 ? 'Runde' : 'Runden') : (toInt(pk.durN, 1) === 1 ? 'Zug' : 'Züge');
    const choiceList = isChoice
      ? (Array.isArray(sp.choices) && sp.choices.length ? sp.choices : ['gestaerkt','beweglich','konzentriert','entschlossen'])
      : [];
    const showStacksInput = isRemove
      ? (sp.removeMode === 'stacks' && sp.askStacks)
      : (anyStackable && Boolean(sp.askStacks));
    const showDurInput = !isRemove && Boolean(sp.askDur);
    const borderCls = isRemove ? 'st-tone-danger' : 'st-tone-info';
    const titleColor = isRemove ? 'st-txt-danger' : 'st-txt-info';
    const showPerKeyTitleStacks = (!isRemove || sp.removeMode === 'stacks') && activeKeys.length > 1;
    const fixedNamesTxt = activeKeys.map(k => {
      const def = findStatusDef(k, S);
      const nm = def?.name || k;
      if(!showPerKeyTitleStacks || (!isRemove && def?.stackable === false)) return nm;
      const sv = getStatusSpecStacksForKey(pk, k, getStatusSpecStacksForKey(sp, k, pk.stacks || '1'));
      return `${sv}× ${nm}`;
    }).join(', ');
    const titleIcon = icon(isRemove ? 'eraser' : 'sparkles', 'w-3.5 h-3.5 shrink-0');
    const titleTxt = isRemove
      ? (isAny ? 'Statuseffekt entfernen (wählen)' : (isChoice ? 'Statuseffekt entfernen (Auswahl)' : `Entfernen: ${fixedNamesTxt || pk.statusKey}`))
      : (isChoice ? 'Statuseffekt wählen' : `${fixedNamesTxt || pk.statusKey}`);
    const multiKeyStackRows = (showStacksInput && !isChoice && !isAny && activeKeys.length > 1)
      ? activeKeys.filter(fk => isRemove || findStatusDef(fk, S)?.stackable !== false).map(fk => {
          const fd = findStatusDef(fk, S);
          const sv = getStatusSpecStacksForKey(pk, fk, getStatusSpecStacksForKey(sp, fk, pk.stacks || '1'));
          return `<label class="flex items-center justify-between gap-2 text-xs"><span class="t-mut font-bold truncate">${esc(fd?.name || fk)}:</span><span class="inline-flex items-center gap-1 tabular"><button type="button" data-action="fx-prompt-kst-step" data-sidx="${sIdx}" data-key="${esc(fk)}" data-d="-1" class="btn w-7 h-7 p-0 font-black">−</button><input data-fx-sp-kstacks="${sIdx}:${esc(fk)}" type="number" min="1" value="${esc(sv)}" class="inp w-14 text-center font-black py-1 text-xs"/><button type="button" data-action="fx-prompt-kst-step" data-sidx="${sIdx}" data-key="${esc(fk)}" data-d="1" class="btn w-7 h-7 p-0 font-black">+</button></span></label>`;
        }).join('')
      : '';
    const saveBadgeHtml = sp.saveTest?.enabled
      ? `<span class="px-1.5 py-0.5 rounded border st-tone-warn text-[10px] font-black tabular inline-flex items-center gap-1">${icon('dice','w-3 h-3')}${esc(formatStatusSaveTestShort(sp.saveTest))}</span>`
      : '';
    return `<div class="p-2.5 rounded-xl border ${borderCls} space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="text-xs font-black ${titleColor} inline-flex flex-wrap items-center gap-1.5">${titleIcon}<span>${esc(titleTxt)}</span>${saveBadgeHtml}</span>
        <label class="inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer"><input type="checkbox" data-fx-sp-en="${sIdx}" ${pk.enabled !== false ? 'checked' : ''}> ${isRemove ? 'Entfernen' : 'Anwenden'}</label>
      </div>
      ${pk.enabled !== false ? `
        ${isAny ? `<label class="block text-xs font-bold">Welchen Statuseffekt entfernen?
          <select data-fx-sp-key="${sIdx}" class="inp w-full mt-1 text-xs font-bold">
            <option value="">— Statuseffekt wählen —</option>
            ${allDefs.map(d => {
              const blocked = conflictPromptKeys.has(d.k);
              return `<option value="${esc(d.k)}" ${pk.statusKey === d.k ? 'selected' : ''} ${blocked ? 'disabled' : ''}>${esc(d.name)}${blocked ? ' (wird bereits ausgelöst)' : ''}</option>`;
            }).join('')}
          </select>
        </label>` : ''}
        ${isChoice ? `<div class="flex flex-wrap gap-1.5">${choiceList.map(ck => {
          const cd = findStatusDef(ck, S);
          const blocked = conflictPromptKeys.has(ck);
          const on = !blocked && pk.statusKey === ck;
          const badgeCls = blocked ? 'opacity-40 cursor-not-allowed st-subtle-box' : (on ? 'btn-pri' : (cd?.isPos ? 'st-tone-ok' : 'st-tone-danger'));
          return `<button type="button" ${blocked ? 'disabled' : `data-action="fx-prompt-pick-status" data-sidx="${sIdx}" data-key="${esc(ck)}"`} data-tip="${blocked ? (isRemove ? 'Wird bereits ausgelöst – kann nicht gleichzeitig entfernt werden' : 'Wird bereits entfernt – kann nicht gleichzeitig ausgelöst werden') : ''}" class="btn py-1 px-2 text-xs font-extrabold inline-flex items-center gap-1 ${badgeCls}">${on ? icon('check','w-3 h-3') : (blocked ? icon('close','w-3 h-3') : '')}<span>${esc(cd?.name || ck)}</span></button>`;
        }).join('')}</div>` : ''}
        ${multiKeyStackRows ? `<div class="space-y-1.5">${multiKeyStackRows}</div>` : ''}
        ${((showStacksInput && !multiKeyStackRows) || hasIniChoice) ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          ${(showStacksInput && !multiKeyStackRows) ? `<label class="flex items-center justify-between gap-2"><span class="t-mut font-bold">Stapel:</span><span class="inline-flex items-center gap-1 tabular"><button type="button" data-action="fx-prompt-st-step" data-sidx="${sIdx}" data-d="-1" class="btn w-7 h-7 p-0 font-black">−</button><input data-fx-sp-stacks="${sIdx}" type="number" min="1" value="${esc(pk.stacks || '1')}" class="inp w-14 text-center font-black py-1 text-xs"/><button type="button" data-action="fx-prompt-st-step" data-sidx="${sIdx}" data-d="1" class="btn w-7 h-7 p-0 font-black">+</button></span></label>` : ''}
          ${hasIniChoice ? `<div class="flex items-center justify-between gap-2"><span class="t-mut font-bold">Initiative:</span><div class="inline-flex rounded-lg p-0.5 st-subtle-box text-[11px] shrink-0">${(()=>{const curD=normIniDir(pk.iniDir,pk.statusKey==='abgelenkt'?-1:1);return `<button type="button" data-action="fx-prompt-st-inidir" data-sidx="${sIdx}" data-dir="1" class="px-2 py-0.5 rounded font-bold ${curD>0?'st-tone-warn border':'t-mut hover:text-[var(--txt)]'}">+10</button><button type="button" data-action="fx-prompt-st-inidir" data-sidx="${sIdx}" data-dir="0" class="px-2 py-0.5 rounded font-bold ${curD===0?'st-tone-warn border':'t-mut hover:text-[var(--txt)]'}">±0</button><button type="button" data-action="fx-prompt-st-inidir" data-sidx="${sIdx}" data-dir="-1" class="px-2 py-0.5 rounded font-bold ${curD<0?'st-tone-warn border':'t-mut hover:text-[var(--txt)]'}">−10</button>`;})()}</div></div>` : ''}
        </div>` : (!multiKeyStackRows ? `<div class="text-[11px] t-mut">${esc(describeStatusSpecHuman({ ...sp, statusKey: pk.statusKey || sp.statusKey, statusKeys: activeKeys, stacks: pk.stacks, stacksByKey: pk.stacksByKey || sp.stacksByKey, durType: pk.durType, durN: pk.durN }, { hasRoll: false, sheet: S }))}</div>` : '')}
        ${showDurInput ? `<div class="flex flex-wrap items-center gap-1.5 text-xs">
          <span class="t-mut font-bold inline-flex items-center gap-1">${icon('clock','w-3 h-3')}Dauer:</span>
          <select data-fx-sp-dur="${sIdx}" class="inp flex-1 min-w-[140px] py-1 px-2 text-xs font-bold">
            ${STATUS_DUR_TYPES.map(dt => `<option value="${dt.k}" ${normStatusDurType(pk.durType) === dt.k ? 'selected' : ''}>${dt.l}</option>`).join('')}
          </select>
          ${hasN ? `<label class="inline-flex items-center gap-1"><input data-fx-sp-durn="${sIdx}" type="number" min="1" max="999" value="${Math.max(1, toInt(pk.durN, 1))}" class="inp w-14 text-center font-black py-1 text-xs tabular"/><span class="text-[11px] t-mut">${unitLbl}</span></label>` : ''}
          ${(pk.durType === 'turnEnd' || pk.durType === 'turnStart' || pk.durType === 'turns') ? `<select data-fx-sp-durowner="${sIdx}" class="inp py-1 px-1.5 text-[11px] font-bold">
            <option value="target" ${pk.durOwner !== 'caster' ? 'selected' : ''}>des Ziels</option>
            <option value="caster" ${pk.durOwner === 'caster' ? 'selected' : ''}>des Wirkers</option>
          </select>` : ''}
        </div>` : ''}
        ${sp.target !== 'self' ? (isMulti
          ? renderMultiTargetChips(pk.targetIds, 'fx-prompt-sp-mtoggle', `data-sidx="${sIdx}"`)
          : `<label class="block text-xs font-bold">Ziel
              <select data-fx-sp-target="${sIdx}" class="inp w-full mt-1 text-xs font-bold">
                <option value="${esc(S.charId || '')}" ${pk.targetId === (S.charId || '') ? 'selected' : ''}>Selbst (${esc(selfName)})</option>
                ${targets.map(t => `<option value="${esc(t.id)}" ${pk.targetId === t.id ? 'selected' : ''}>${esc(t.name)}${t.enemy ? ' (NSC)' : ''}</option>`).join('')}
              </select>
            </label>`) : ''}
      ` : ''}
    </div>`;
  }).join('');
  const combatArts = getPwMainArts(it).filter(a => (ACTION_WEIGHTS[a] || 0) > 0);
  const itemActionSubs = DEF_ACTION_SUBS.filter(s => Array.isArray(it.actionSubs) && it.actionSubs.includes(s));
  const hasOutOfTurnSub = itemActionSubs.includes('Reaktion') || itemActionSubs.includes('Sofortaktion');
  const promptActArt = p.actionArt || getPrimaryCombatActionArt(it);
  const baseActCheck = (promptActArt && (ACTION_WEIGHTS[promptActArt] || 0) > 0)
    ? hooks.checkInitiativeActionBudget?.(S.charId, promptActArt, { accelerated: false })
    : null;
  const effActCheck = (promptActArt && (ACTION_WEIGHTS[promptActArt] || 0) > 0)
    ? hooks.checkInitiativeActionBudget?.(S.charId, promptActArt, { accelerated: Boolean(p.actionAccel) })
    : null;
  const actOverflow = Boolean(effActCheck?.tracked && !p.actionSkip && !effActCheck.fits);
  const fmtEffActLabel = (art, cost) => art === 'Übergreifende Aktion'
    ? `Übergreifende Aktion (>1 · Teilaktion ${cost.toFixed(1)})`
    : `${art} (${cost.toFixed(1)})`;
  const multiArtSwitchHtml = (effActCheck?.tracked && combatArts.length > 1)
    ? `<div class="flex flex-wrap items-center gap-1 pt-0.5">
        <span class="text-[10px] font-bold t-mut">Aktionsart:</span>
        ${combatArts.map(a => {
          const wLbl = PW_ACTION_WEIGHT_LABELS[a] ? ` (${PW_ACTION_WEIGHT_LABELS[a]})` : '';
          const active = a === promptActArt;
          return `<button type="button" data-action="fx-prompt-set-action-art" data-val="${esc(a)}" data-tip="${esc(getPwTermTip(a))}" class="btn py-0.5 px-1.5 text-[10px] font-bold ${active ? 'btn-pri' : ''}">${esc(a)}${esc(wLbl)}</button>`;
        }).join('')}
      </div>`
    : '';
  const outOfTurnHintHtml = hasOutOfTurnSub && !p.actionSkip
    ? `<div class="text-[10px] t-mut leading-snug">Hinweis (${esc(itemActionSubs.filter(s => s === 'Reaktion' || s === 'Sofortaktion').join(' / '))}): Außerhalb des eigenen Zuges kann <strong>Ohne Abzug</strong> gewählt werden.</div>`
    : '';
  const actionBannerHtml = (effActCheck?.tracked && promptActArt)
    ? (actOverflow
      ? `<div class="p-2.5 rounded-xl border st-tone-warn space-y-2 text-xs">
          <div class="font-black st-txt-warn inline-flex items-center gap-1.5">${icon('alertTriangle','w-3.5 h-3.5')}<span>Runden-Aktionsbudget überschritten</span></div>
          <p class="text-[11px] t-mut leading-snug">Benötigt <strong>${esc(fmtEffActLabel(effActCheck.effArt, effActCheck.cost))}</strong>, aber in Runde ${effActCheck.round} sind nur noch <strong>${effActCheck.usage.remaining.toFixed(1)} / 1.0</strong> frei.</p>
          ${multiArtSwitchHtml}
          ${outOfTurnHintHtml}
          <div class="flex flex-wrap gap-1.5">
            ${baseActCheck?.canAccelerate ? `<button type="button" data-action="fx-prompt-toggle-accel" class="btn py-1 px-2 text-[11px] font-black inline-flex items-center gap-1 ${baseActCheck.accelFits ? 'btn-ok' : 'st-tone-info'}">${icon('zap','w-3 h-3')}<span>Beschleunigt (${esc(baseActCheck.baseArt)} → ${esc(baseActCheck.accelArt)})</span></button>` : ''}
            <button type="button" data-action="fx-prompt-toggle-skip-action" class="btn py-1 px-2 text-[11px] font-bold">Ohne Aktionsabzug</button>
          </div>
        </div>`
      : `<div class="px-2.5 py-1.5 rounded-xl border ${p.actionSkip ? 'st-subtle-box t-mut' : (p.actionAccel ? 'st-tone-info' : 'st-tone-ok')} space-y-1.5 text-[11px] tabular">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <span class="font-extrabold inline-flex items-center gap-1">${icon(p.actionAccel ? 'zap' : 'clock','w-3 h-3 shrink-0')}<span>${p.actionSkip ? 'Ohne Aktionsabzug in Initiative' : `${p.actionAccel ? 'Beschleunigt: ' : 'Aktion: '}${esc(fmtEffActLabel(effActCheck.effArt, effActCheck.cost))} · Rest ${Math.max(0, effActCheck.usage.remaining - effActCheck.cost).toFixed(1)}`}</span></span>
            <div class="inline-flex items-center gap-1">
              ${baseActCheck?.canAccelerate && !p.actionSkip ? `<button type="button" data-action="fx-prompt-toggle-accel" class="btn py-0.5 px-1.5 text-[10px] font-black inline-flex items-center gap-1 ${p.actionAccel ? 'btn-pri' : ''}">${icon(p.actionAccel ? 'check' : 'zap','w-3 h-3')}<span>Beschl.</span></button>` : ''}
              <button type="button" data-action="fx-prompt-toggle-skip-action" class="btn py-0.5 px-1.5 text-[10px] font-bold">${p.actionSkip ? 'Abzug AN' : 'Ohne Abzug'}</button>
            </div>
          </div>
          ${multiArtSwitchHtml}
          ${outOfTurnHintHtml}
        </div>`)
    : '';
  const needOverrideBtn = actOverflow;
  const overdraftPlan = calcPowerOverdraftPlan(it, it.fxAskRes ? p.res : null, null, S);
  const confirmMeta = getFxPromptConfirmMeta(overdraftPlan, needOverrideBtn, p.autoRollAfter);
  const wehrlosBannerHtml = S.statusEffects?.wehrlos?.active
    ? `<div class="p-2.5 rounded-xl border st-tone-danger flex items-start gap-2 text-xs"><span class="st-txt-danger shrink-0 mt-0.5">${icon('alertTriangle','w-4 h-4')}</span><div class="min-w-0 leading-snug"><strong class="st-txt-danger">Wehrlos aktiv:</strong> Du kannst aktuell keine Aktionen einsetzen (Hinweis – Einsatz bleibt manuell möglich).</div></div>`
    : '';
  const promptCostRows = it.fxAskRes ? (Object.keys(p.res || {}).length ? Object.entries(p.res).map(([res, amt]) => ({ res, amt })) : costs) : [];
  return `<div class="modal-backdrop z-[80]" data-fx-prompt="1">
    <form class="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl border bdr-line bg-[var(--surf)] p-3 space-y-3 shadow-2xl" data-action="noop">
      <div class="font-black text-sm flex flex-wrap items-center gap-1.5">${icon('zap','w-4 h-4 text-acc shrink-0')}<span>Einsetzen: ${esc(it.name || 'Kraft')}</span>${isAoE ? `<span class="text-[10px] px-1.5 py-0.5 rounded border st-tone-teal inline-flex items-center gap-1">${icon('globe','w-3 h-3')}Fläche</span>` : ''}${itemActionSubs.map(sub => `<span class="text-[10px] px-1.5 py-0.5 rounded border st-tone-mlp font-bold cursor-help" data-tip="${esc(getPwTermTip(sub))}">${esc(sub)}</span>`).join('')}</div>
      ${wehrlosBannerHtml}
      ${actionBannerHtml}
      ${promptCostRows.length ? `<div class="space-y-1">${promptCostRows.map(c => `<label class="flex items-center justify-between gap-2 text-xs"><span>${esc(getResLabel(c.res))}</span><input data-fx-res="${esc(c.res)}" type="number" min="0" value="${esc(p.res[c.res] ?? c.amt)}" class="inp w-20 text-center font-black py-1 text-xs"></label>`).join('')}</div>` : ''}
      <div id="fxOverdraftBox">${renderOverdraftBannerHtml(overdraftPlan)}</div>
      ${it.fxAskDmg ? `<label class="flex items-center justify-between gap-2 text-xs"><span>Schadensbonus</span><input data-fx-dmg="1" type="number" value="${esc(p.dmg || '0')}" class="inp w-20 text-center font-black py-1 text-xs"></label>` : ''}
      ${statusBlocksHtml}
      ${it.fxXferOn ? (() => {
        const xList = getActiveXferList(it);
        const curXferTargets = Array.isArray(p.targetIds) ? p.targetIds : [];
        const xChips = xList.map(xe => {
          const isDis = xe.kind === 'dis';
          const scTxt = xe.scope === 'vsHit' ? 'Treffer geg. Ziel' : xe.scope === 'hit' ? 'Trefferwürfe' : xe.scope === 'attr' ? (xe.attrKey || 'Attr.') : xe.scope === 'skill' ? (String((S.skills||[]).find(s=>s.id===xe.skillId)?.name||'Fertigkeit')) : 'Alle Tests';
          const dMode = xe.durMode ? normDurMode(xe.durMode) : (it.fxDurOn ? normDurMode(it.fxDurMode) : (xe.situativ ? 'manual' : 'phases'));
          const dN = xe.durMode ? Math.max(1, toInt(xe.durN, 1)) : Math.max(1, toInt(it.fxDurN, 1));
          const durTxt = dMode === 'manual' ? '∞' : durLabel(dMode, dN);
          return `<span class="inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold ${isDis ? 'st-tone-danger' : 'st-tone-info'}">${xe.situativ ? `${icon('check','w-3 h-3')} Situativ: ` : ''}+${xe.n} ${isDis ? 'Nachteil' : 'Vorteil'}${xe.situativ && xe.sitLabel ? ` „${esc(xe.sitLabel)}“` : ''} (${esc(scTxt)} • ${esc(durTxt)})</span>`;
        }).join('');
        return `<div class="p-2.5 rounded-xl border st-tone-info space-y-2">
          <div class="text-xs font-black st-txt-info inline-flex items-center gap-1.5">${icon('sliders','w-3.5 h-3.5')}<span>Vorteile / Nachteile übergeben (${xList.length})</span></div>
          <div class="flex flex-wrap gap-1">${xChips}</div>
          ${isAoE
            ? renderMultiTargetChips(curXferTargets, 'fx-prompt-xfer-mtoggle', '')
            : `<label class="block text-xs font-bold">Ziel wählen
                <select data-fx-target="1" class="inp w-full mt-1 text-xs font-bold">
                  <option value="">— Ziel wählen —</option>
                  <option value="${esc(S.charId || '')}" ${p.targetId === (S.charId || '') ? 'selected' : ''}>Selbst (${esc(selfName)})</option>
                  ${targets.map(t => `<option value="${esc(t.id)}" ${p.targetId === t.id ? 'selected' : ''}>${esc(t.name)}${t.enemy ? ' (NSC)' : ''}</option>`).join('')}
                </select>
              </label>`}
        </div>`;
      })() : ''}
      ${healEffects.length ? `<div class="p-2.5 rounded-xl border st-tone-ok space-y-2">
        <div class="text-xs font-black st-txt-ok inline-flex items-center gap-1.5">${icon('heartPulse','w-3.5 h-3.5')}<span>Ziel${isAoE ? 'e' : ''} heilen / Ressource wiederherstellen</span></div>
        ${isAoE
          ? renderMultiTargetChips(curHealTargets, 'fx-prompt-heal-mtoggle', '')
          : `<label class="block text-xs font-bold">Ziel wählen
              <select data-fx-heal-target="1" class="inp w-full mt-1 text-xs font-bold">
                <option value="${esc(S.charId || '')}" ${curHealTarget === (S.charId || '') ? 'selected' : ''}>Selbst (${esc(selfName)})</option>
                ${targets.map(t => `<option value="${esc(t.id)}" ${curHealTarget === t.id ? 'selected' : ''}>${esc(t.name)}${t.enemy ? ' (NSC)' : ''}</option>`).join('')}
                <option value="" ${curHealTarget === '' ? 'selected' : ''}>— Kein Ziel (nicht heilen) —</option>
              </select>
            </label>`}
        <div class="space-y-1">
          ${it.fxHealAskAmt
            ? healEffects.map((e, idx) => `<label class="flex items-center justify-between gap-2 text-xs"><span class="font-bold" style="color:${esc(getHealResColor(e.res))}">${isRegenHealRes(e.res) ? '×' : '+'} ${esc(getHealResLabel(e.res))}</span><input data-fx-heal-idx="${idx}" type="number" min="0" value="${esc(p.healAmts?.[idx] ?? e.amt)}" class="inp w-20 text-center font-black py-1 text-xs"></label>`).join('')
            : `<div class="flex flex-wrap gap-1.5">${healEffects.map(e => `<span class="px-2 py-0.5 rounded-lg st-subtle-box text-xs font-black tabular" style="color:${esc(getHealResColor(e.res))}">${esc(formatHealEntryShort(e))}</span>`).join('')}</div>`}
        </div>
        <div class="text-[10px] t-mut">${it.fxHealOverMax ? 'Über Maximum hinaus erlaubt.' : 'Wird bis zum Maximum des Ziels aufgefüllt.'}</div>
      </div>` : ''}
      <div class="flex justify-end gap-2">
        <button type="button" data-action="fx-prompt-cancel" class="btn py-1.5 px-3 text-xs">Abbrechen</button>
        <button type="button" id="fxPromptOkBtn" data-action="fx-prompt-ok" ${confirmMeta.disabled ? 'disabled' : ''} class="${confirmMeta.cls} py-1.5 px-3 text-xs font-black inline-flex items-center gap-1" ${confirmMeta.style ? `style="${confirmMeta.style}"` : ''}>${esc(confirmMeta.label)}</button>
      </div>
    </form>
  </div>`;
}

export function endActiveFx(kind, id){
  ensureFxState(S);
  const removed = S.activeFx.filter(fx => String(fx.powerId) === String(id) && (!kind || fx.kind === kind));
  S.activeFx = S.activeFx.filter(fx => !(String(fx.powerId) === String(id) && (!kind || fx.kind === kind)));
  const droppedNames = deactivateExpiredStatusEffects(removed, S);
  hooks.clearPlacedFx?.(id, kind);
  pushFxToIni(S);
  invalidateModsCache(S);
  save();
  toast(droppedNames.length ? `Effekt beendet (${droppedNames.join(', ')} deaktiviert).` : 'Aktion beendet.');
  hooks.renderHeader?.();
  hooks.renderMain?.();
  hooks.renderDice?.();
}
export function renderActiveFxStrip(){
  ensureFxState(S);
  const fx = listActiveFx(S);
  const burned = Object.entries(S.burned || {}).filter(([, n]) => toInt(n, 0) > 0);
  const reqs = hooks.listFxRequests?.() || [];
  if(!fx.length && !burned.length && !reqs.length) return '';
  return `<section class="card space-y-2 border st-tone-warn">
    <div class="text-xs font-extrabold st-txt-warn flex items-center gap-1.5">${icon('zap','w-3.5 h-3.5')}<span>Aktive Effekte</span></div>
    ${fx.length ? `<div class="flex flex-wrap gap-1.5">${fx.map(f => {
      const hasSt = Array.isArray(f.statusEffects) && f.statusEffects.length > 0;
      const isSit = Boolean(f.adv?.situativ);
      const cls = hasSt ? 'st-tone-info' : (isSit ? 'st-tone-teal' : 'st-tone-warn');
      return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${cls} text-[11px] font-bold">${hasSt ? icon('sparkles','w-3 h-3') : (isSit ? icon('check','w-3 h-3') : '')}<span>${esc(f.name)} · ${esc(fxLeftLabel(f))}</span><button type="button" data-action="fx-end" data-kind="${esc(f.kind)}" data-id="${esc(f.powerId)}" data-tip="Effekt beenden${hasSt ? ' (deaktiviert verknüpfte Statuseffekte)' : ''}" class="inline-flex items-center justify-center ml-0.5 hover:opacity-75">${icon('close','w-3 h-3')}</button></span>`;
    }).join('')}</div>` : ''}
    ${burned.length ? `<div class="flex flex-wrap gap-1.5">${burned.map(([res, n]) => `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border st-tone-danger text-[11px] font-bold">${icon('flame','w-3 h-3')}<span>${esc(getResLabel(res))} ausgebrannt: ${toInt(n, 0)}</span><button type="button" data-action="clear-burn" data-res="${esc(res)}" class="btn py-0 px-1.5 text-[10px]">zurück</button></span>`).join('')}</div>` : ''}
    ${reqs.map(r => {
      const scTxt = r.scope === 'attr' ? (r.attrKey || 'Attribut') : r.scope === 'skill' ? (r.skillName || 'Fertigkeit') : r.scope === 'hit' ? 'Trefferwürfe' : r.scope === 'vsHit' ? 'Treffer gegen dich' : 'Alle Tests';
      return `<div class="flex flex-wrap items-center justify-between gap-2 text-xs"><span>${esc(r.fromName || 'Jemand')} gibt dir ${r.situativ ? '<strong>[Situativ]</strong> ' : ''}${toInt(r.n, 1)} ${r.kind === 'dis' ? 'Nachteil' : 'Vorteil'}${r.situativ && r.sitLabel ? ` („${esc(r.sitLabel)}“)` : ''} auf ${esc(scTxt)} (${esc(durLabel(r.mode, r.left))}).</span><span class="inline-flex gap-1"><button type="button" data-action="fx-accept" data-id="${esc(r.id)}" class="btn btn-ok py-0.5 px-2 text-[11px]">Annehmen</button><button type="button" data-action="fx-decline" data-id="${esc(r.id)}" class="btn py-0.5 px-2 text-[11px]">Ablehnen</button></span></div>`;
    }).join('')}
  </section>`;
}

export function renderTimedStatusOptionsHtml(sheet = S){
  const pos = STATUS_DEFS.filter(d => !d.extended && d.isPos);
  const neg = STATUS_DEFS.filter(d => !d.extended && !d.isPos);
  const ext = STATUS_DEFS.filter(d => d.extended);
  const cust = Array.isArray(sheet?.customStatusDefs) ? sheet.customStatusDefs : [];
  return `<optgroup label="🟢 Positive Statuseffekte (Buffs)">${pos.map(d => `<option value="${esc(d.k)}">🟢 ${esc(d.name)}</option>`).join('')}</optgroup>`
    + `<optgroup label="🔴 Negative Statuseffekte (Debuffs)">${neg.map(d => `<option value="${esc(d.k)}">🔴 ${esc(d.name)}</option>`).join('')}</optgroup>`
    + `<optgroup label="⚡ Erweiterte Zustände">${ext.map(d => `<option value="${esc(d.k)}">⚡ ${esc(d.name)}</option>`).join('')}</optgroup>`
    + (cust.length ? `<optgroup label="🎨 Benutzerdefiniert (Beta)">${cust.map(d => `<option value="${esc(d.k)}">${esc(d.icon || '✨')} ${esc(d.name)}</option>`).join('')}</optgroup>` : '');
}

export function renderTimedStatusChipRowHtml(list, { prefix, itemKey, rmAction, rmDataAttrs }){
  const arr = Array.isArray(list) ? list : [];
  if(!arr.length) return '';
  const dtOpts = [
    ['phases', 'Runden'],
    ['pauseStart', 'Anfang Pause'],
    ['pauseEnd', 'Ende Pause'],
    ['restStart', 'Anfang Rast'],
    ['restEnd', 'Ende Rast'],
    ['manual', '∞ Manuell']
  ];
  return arr.map((se, sIdx) => {
    const def = findStatusDef(se?.k, S);
    if(!def) return '';
    const isPos = Boolean(def.isPos);
    const isExt = Boolean(def.extended);
    const cls = def.isCustom ? 'st-tone-mlp' : (isExt ? 'st-tone-warn' : (isPos ? 'st-tone-ok' : 'st-tone-danger'));
    const stacks = def.stackable === false ? 1 : Math.max(1, toInt(se.stacks, 1));
    const phases = Math.max(0, toInt(se.phases, 1));
    const rawDt = se.durType ? normStatusDurType(se.durType) : (phases === 0 ? 'manual' : 'phases');
    const curDt = dtOpts.some(([k]) => k === rawDt) ? rawDt : 'phases';
    const iniDir = def.hasIniChoice ? normIniDir(se.iniDir, def.k === 'abgelenkt' ? -1 : 1) : 1;
    const statusIconHtml = def.isCustom ? esc(def.icon || '◆') : icon(isExt ? 'zap' : (isPos ? 'sparkles' : 'alertTriangle'), 'w-3 h-3 shrink-0');
    return `<span class="inline-flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg border text-xs tabular ${cls}">
      <span class="font-extrabold inline-flex items-center gap-1">${statusIconHtml}<span>${esc(def.name)}</span></span>
      ${def.stackable !== false ? `<label class="inline-flex items-center gap-0.5" data-tip="Stapel-Stufe"><input data-${prefix}-st-stacks="${esc(itemKey)}:${sIdx}" type="text" inputmode="numeric" value="${stacks}" class="inp !py-0 !px-1 w-9 h-6 text-center font-black text-xs tabular"/><span class="text-[10px] opacity-80">×</span></label>` : ''}
      ${def.hasIniChoice ? `<button type="button" data-action="${prefix}-st-inidir" ${rmDataAttrs} data-sidx="${sIdx}" data-tip="Initiative-Wahl umschalten (+10, ±0 oder −10 pro Stapel)" class="px-1.5 py-0.5 rounded st-subtle-box text-[10px] font-black cursor-pointer hover:brightness-110">${fmtIniDirLabel(iniDir, stacks)}</button>` : ''}
      <label class="inline-flex items-center gap-0.5" data-tip="Laufzeit festlegen (Runden, Anfang/Ende Pause, Anfang/Ende Erholsame Rast oder manuell)">
        <span class="inline-flex items-center opacity-80">${icon('clock','w-3 h-3')}</span>
        <select data-${prefix}-st-durtype="${esc(itemKey)}:${sIdx}" class="inp !py-0 !px-1 h-6 text-[10px] font-bold">
          ${dtOpts.map(([k, l]) => `<option value="${k}" ${curDt === k ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
        ${curDt === 'phases' ? `<input data-${prefix}-st-phases="${esc(itemKey)}:${sIdx}" type="text" inputmode="numeric" value="${Math.max(1, phases)}" class="inp !py-0 !px-1 w-10 h-6 text-center font-black text-xs tabular"/><span class="text-[10px] opacity-80">R.</span>` : ''}
      </label>
      <button type="button" data-action="${rmAction}" ${rmDataAttrs} data-sidx="${sIdx}" aria-label="Statuseffekt entfernen" data-tip="Statuseffekt entfernen" class="t-mut hover:st-txt-danger inline-flex items-center justify-center px-0.5">${icon('close','w-3 h-3')}</button>
    </span>`;
  }).join('');
}

export function describeStatusSpecHuman(sp, { hasRoll = false, sheet = S, powerRolls = [] } = {}){
  if(!sp || typeof sp !== 'object') return '';
  const isRemove = sp.op === 'remove';
  const isChoice = sp.mode === 'choice';
  const isAny = isRemove && sp.mode === 'any';
  const fixedKeys = (!isChoice && !isAny) ? getStatusSpecKeys(sp) : [];
  const fixedDefs = fixedKeys.map(k => findStatusDef(k, sheet)).filter(Boolean);
  const selDef = fixedDefs[0] || (!isChoice && !isAny ? findStatusDef(sp.statusKey, sheet) : null);
  const fmtList = (arr) => {
    if(arr.length <= 1) return arr[0] || '„Statuseffekt“';
    return `${arr.slice(0, -1).join(', ')} und ${arr[arr.length - 1]}`;
  };
  const fmtQuotedList = (arr) => fmtList(arr.map(n => `„${n}“`));
  const fmtStacksWord = (raw) => {
    const s = String(raw || '1').trim() || '1';
    return s === '1' ? '1 Stapel' : `${s} Stapel`;
  };
  const fixedNames = fixedKeys.map(k => findStatusDef(k, sheet)?.name || k);
  const stName = fixedNames.length > 1 ? fmtQuotedList(fixedNames) : `„${selDef?.name || sp.statusKey || 'Statuseffekt'}“`;
  const multiFixed = fixedKeys.length > 1;
  const anyStackable = !fixedDefs.length || fixedDefs.some(d => d.stackable !== false);
  const choiceNames = (Array.isArray(sp.choices) ? sp.choices : []).map(ck => findStatusDef(ck, sheet)?.name || ck);
  const stacksTxt = (!isChoice && !isAny && fixedKeys.length === 1)
    ? getStatusSpecStacksForKey(sp, fixedKeys[0])
    : (String(sp.stacks || '1').trim() || '1');

  const multiRemoveStacksTxt = multiFixed
    ? fmtList(fixedKeys.map(k => {
        const nm = findStatusDef(k, sheet)?.name || k;
        return `${fmtStacksWord(getStatusSpecStacksForKey(sp, k))} von „${nm}“`;
      }))
    : '';
  const multiApplyStacksTxt = multiFixed
    ? fmtList(fixedKeys.map(k => {
        const d = findStatusDef(k, sheet);
        const nm = d?.name || k;
        if(d && d.stackable === false) return `„${nm}“`;
        return `„${nm}“ (${fmtStacksWord(getStatusSpecStacksForKey(sp, k))})`;
      }))
    : '';

  const whatTxt = isRemove
    ? (isAny
        ? (sp.removeMode === 'stacks'
            ? `${fmtStacksWord(stacksTxt)} eines beim Einsatz gewählten aktiven Statuseffekts`
            : 'alle Stapel eines beim Einsatz gewählten aktiven Statuseffekts')
        : isChoice
        ? (sp.removeMode === 'stacks'
            ? `${fmtStacksWord(stacksTxt)} eines beim Einsatz gewählten Effekts (${choiceNames.join(', ') || 'Auswahl leer'})`
            : `alle Stapel eines beim Einsatz gewählten Effekts (${choiceNames.join(', ') || 'Auswahl leer'})`)
        : (sp.removeMode === 'stacks'
            ? (multiFixed ? multiRemoveStacksTxt : `${fmtStacksWord(stacksTxt)} von ${stName}`)
            : `${stName} vollständig (alle Stapel)`))
    : (isChoice
        ? `einen beim Einsatz gewählten Statuseffekt (${choiceNames.join(', ') || 'Auswahl leer'})${stacksTxt !== '1' ? ` mit ${stacksTxt} Stapeln` : ''}`
        : (multiFixed
            ? multiApplyStacksTxt
            : `${stName}${!anyStackable ? '' : ` (${fmtStacksWord(stacksTxt)})`}`));

  const targetTxt = sp.target === 'self'
    ? (isRemove ? 'von dir selbst' : 'auf dich selbst')
    : sp.target === 'multi'
    ? (isRemove ? 'von mehreren wählbaren Zielen gleichzeitig (Flächeneffekt)' : 'auf mehrere wählbare Ziele gleichzeitig (Flächeneffekt)')
    : (isRemove ? 'von einem beim Einsatz gewählten Ziel (auch du selbst)' : 'auf ein beim Einsatz gewähltes Ziel (auch du selbst)');

  const boundRollIdx = (sp.rollIdx !== undefined && sp.rollIdx !== null && sp.rollIdx !== '') ? toInt(sp.rollIdx, -1) : -1;
  const boundRoll = (boundRollIdx >= 0 && Array.isArray(powerRolls)) ? powerRolls.find(r => r.idx === boundRollIdx) : null;
  const rollBindTxt = boundRoll
    ? ` bei Test #${boundRoll.idx + 1} (${boundRoll.label}${boundRoll.oppTag ? ` · ${boundRoll.oppTag}` : ''})`
    : (boundRollIdx >= 0 && hasRoll ? ` bei Test #${boundRollIdx + 1}` : '');

  let trigTxt = '';
  if(hasRoll){
    if(sp.triggerWhen === 'on_hit') trigTxt = `${rollBindTxt}, sobald dein Test gelingt`;
    else if(sp.triggerWhen === 'on_crit') trigTxt = `${rollBindTxt}, aber nur bei einem kritischen Erfolg`;
    else if(sp.triggerWhen === 'always') trigTxt = `${rollBindTxt} – immer beim Einsetzen (auch ohne bestandenen Test)`;
  }else{
    trigTxt = ' direkt beim Einsetzen';
  }
  let saveTxt = '';
  if(sp.saveTest?.enabled){
    const svMode = ['target_attr', 'caster_vs_target', 'caster_sg'].includes(sp.saveTest.mode) ? sp.saveTest.mode : 'target_attr';
    const svTrig = ['fail', 'success'].includes(sp.saveTest.triggerOn) ? sp.saveTest.triggerOn : (svMode === 'target_attr' ? 'fail' : 'success');
    const svDiff = toInt(sp.saveTest.diff, 40);
    if(svMode === 'caster_vs_target'){
      saveTxt = ` – über einen separaten Test (dein ${sp.saveTest.casterAttr || 'WK'} gegen ${sp.saveTest.attr || 'KO'} des Ziels; greift ${svTrig === 'fail' ? 'bei Fehlschlag' : 'bei Erfolg'})`;
    }else if(svMode === 'caster_sg'){
      saveTxt = ` – über einen separaten Test (dein ${sp.saveTest.casterAttr || 'WK'} gegen Schwierigkeit ${svDiff}; greift ${svTrig === 'fail' ? 'bei Fehlschlag' : 'bei Erfolg'})`;
    }else{
      saveTxt = ` – über einen separaten Test (Ziel prüft ${sp.saveTest.attr || 'KO'} gegen Schwierigkeit ${svDiff}; greift, wenn das Ziel ${svTrig === 'success' ? 'besteht' : 'scheitert'})`;
    }
  }

  const head = `${isRemove ? 'Entfernt' : 'Wendet'} ${whatTxt} ${targetTxt}${isRemove ? '' : ' an'}${trigTxt}${saveTxt}.`;
  if(isRemove){
    const askBits = [];
    if(sp.removeMode === 'stacks' && sp.askStacks) askBits.push('wie viele Stapel entfernt werden');
    return askBits.length ? `${head} Beim Einsetzen kannst du wählen, ${askBits.join(' und ')}.` : head;
  }

  const internalDefs = !isChoice ? fixedDefs.filter(d => hasInternalStatusRules(d)?.hasInternal) : [];
  const internal = internalDefs.length > 0;
  const effDurType = (internal && !sp.overrideInternal) ? 'default' : (sp.durType || 'default');
  const durN = Math.max(1, toInt(sp.durN, 1));
  const ownerTxt = sp.durOwner === 'caster' ? 'des Wirkers' : 'des Ziels';
  let durSentence = '';
  if(effDurType === 'default'){
    if(internal){
      const trigNotes = internalDefs.flatMap(d => (d.modules || []).filter(m => m && m.type === 'trigger').map(m => m.note).filter(Boolean));
      const intNames = fmtQuotedList(internalDefs.map(d => d.name));
      durSentence = `Eigener Regel-Zähler von ${intNames} bleibt unverändert aktiv${trigNotes.length ? ` (${trigNotes.join('; ')})` : ''}.`;
    }else{
      const defD = !multiFixed ? getDefaultStatusDuration(selDef) : { durType: 'manual', durN: 1 };
      if(defD.durType === 'nextOwnTurn') durSentence = `Nutzt die Standard-Dauer von ${stName} (bis Beginn des nächsten eigenen Zugs).`;
      else if(defD.durType && defD.durType !== 'manual'){
        const dObj = STATUS_DUR_TYPES.find(x => x.k === defD.durType);
        durSentence = `Nutzt die Standard-Dauer von ${stName} (${dObj ? dObj.l : defD.durType}${dObj?.hasN ? ` · ${defD.durN}` : ''}).`;
      }else{
        durSentence = 'Kein automatischer Ablauf-Timer (bleibt aktiv, bis er manuell oder durch eigene Effekt-Regeln endet).';
      }
    }
  }else if(effDurType === 'manual'){
    durSentence = 'Kein zusätzlicher Ablauf-Timer (interne Effekt-Zähler bleiben unberührt).';
  }else if(effDurType === 'turnEnd' || effDurType === 'turns'){
    durSentence = `Läuft ab am Ende von ${durN} ${durN === 1 ? 'Zug' : 'Zügen'} ${ownerTxt}.`;
  }else if(effDurType === 'turnStart'){
    durSentence = `Läuft ab am Beginn von ${durN} ${durN === 1 ? 'Zug' : 'Zügen'} ${ownerTxt}.`;
  }else if(effDurType === 'phaseEnd'){
    durSentence = 'Läuft am Ende der aktuellen Runde ab.';
  }else if(effDurType === 'phases'){
    durSentence = `Hält ${durN} ${durN === 1 ? 'Runde' : 'Runden'} lang.`;
  }else if(effDurType === 'phaseStart'){
    durSentence = durN === 1 ? 'Läuft zu Beginn der nächsten Runde ab.' : `Läuft zu Beginn in ${durN} Runden ab.`;
  }else if(effDurType === 'nextOwnTurn'){
    durSentence = 'Läuft zu Beginn des nächsten eigenen Zugs ab.';
  }else if(effDurType === 'pauseStart' || effDurType === 'until_pause'){
    durSentence = 'Endet zu Beginn der nächsten Pause (beeinflusst die Pause nicht).';
  }else if(effDurType === 'pauseEnd'){
    durSentence = 'Hält bis zum Ende der nächsten Pause.';
  }else if(effDurType === 'restStart' || effDurType === 'until_rest'){
    durSentence = 'Endet zu Beginn der nächsten Erholsamen Rast (beeinflusst die Rast nicht).';
  }else if(effDurType === 'restEnd'){
    durSentence = 'Hält bis zum Ende der nächsten Erholsamen Rast.';
  }
  if(internal && sp.overrideInternal && effDurType !== 'default' && effDurType !== 'manual'){
    durSentence += ' (⚠️ Überschreibt zusätzlich mit eigenem Ablauf-Timer.)';
  }

  const askParts = [];
  if(sp.askStacks) askParts.push('die Stapelzahl');
  if(sp.askDur) askParts.push('die Dauer');
  const askSentence = askParts.length ? ` Beim Einsetzen kannst du ${askParts.join(' und ')} anpassen.` : '';

  return `${head} ${durSentence}${askSentence}`;
}

export function renderStatusSpecEditorHtml(specs, { ownerKind, ownerId, allowChoice = true, showTarget = true, showTrigger = false, powerRolls = [], activeRollIdx = null }){
  const list = Array.isArray(specs) ? specs : [];
  const allDefs = getAllStatusDefs(S);
  const rolls = Array.isArray(powerRolls) ? powerRolls : [];
  const useRollFilter = activeRollIdx !== null && activeRollIdx !== undefined && rolls.length > 1;
  const visibleEntries = list.map((sp, sIdx) => ({ sp, sIdx })).filter(({ sp }) => {
    if(!useRollFilter) return true;
    const spR = (sp.rollIdx !== undefined && sp.rollIdx !== null && sp.rollIdx !== '') ? toInt(sp.rollIdx, -1) : -1;
    if(activeRollIdx < 0) return spR < 0;
    return spR === activeRollIdx;
  });
  const activeRollObj = (useRollFilter && activeRollIdx >= 0) ? rolls.find(r => r.idx === activeRollIdx) : null;
  const addRollAttr = useRollFilter ? ` data-ridx="${activeRollIdx}"` : (rolls.length === 1 ? ' data-ridx="0"' : '');
  const specCards = visibleEntries.map(({ sp, sIdx }) => {
    const isRemove = sp.op === 'remove';
    const isChoice = sp.mode === 'choice';
    const isAny = isRemove && sp.mode === 'any';
    const durMeta = STATUS_DUR_TYPES.find(d => d.k === sp.durType);
    const hasN = Boolean(durMeta?.hasN || sp.durType === 'turns');
    const unitLbl = (sp.durType === 'phases' || sp.durType === 'phaseStart') ? (toInt(sp.durN, 1) === 1 ? 'Runde' : 'Runden') : (toInt(sp.durN, 1) === 1 ? 'Zug' : 'Züge');
    const choices = Array.isArray(sp.choices) ? sp.choices : [];
    const fixedKeys = (!isChoice && !isAny) ? getStatusSpecKeys(sp) : [];
    const multiFixed = !isChoice && !isAny && fixedKeys.length > 1;
    const fixedDefs = fixedKeys.map(k => findStatusDef(k, S)).filter(Boolean);
    const anyStackable = isChoice || !fixedDefs.length || fixedDefs.some(d => d.stackable !== false);
    const internal = Boolean(!isRemove && !isChoice && fixedDefs.some(d => hasInternalStatusRules(d)?.hasInternal));
    const conflictSet = getConflictingStatusKeysForSpec(list, sIdx);
    const conflictLbl = isRemove ? '(wird bereits ausgelöst)' : '(wird bereits entfernt)';
    const keyBase = `${ownerKind}:${ownerId}:${sIdx}`;
    const cardCls = isRemove ? 'fx-status-card is-remove' : 'fx-status-card';
    const humanDesc = describeStatusSpecHuman(sp, { hasRoll: showTrigger, sheet: S, powerRolls: rolls });
    const renderStatusOption = (d, selectedKey = '', skipKeys = null) => {
      if(skipKeys && skipKeys.has(d.k)) return '';
      const blocked = conflictSet.has(d.k);
      return `<option value="${esc(d.k)}" ${selectedKey === d.k ? 'selected' : ''} ${blocked ? 'disabled' : ''}>${esc(d.name)}${blocked ? ' ' + conflictLbl : ''}</option>`;
    };
    const fixedKeySet = new Set(fixedKeys);
    const fixedChipCls = isRemove
      ? 'st-tone-danger'
      : 'bdr-acc bg-acc-soft text-acc';
    return `<div class="${cardCls} text-xs">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
          <div class="inline-flex rounded-lg p-0.5 border bdr-line bg-[var(--surf2)] text-[10px]" data-tip="Entscheide, ob diese Regel Statuseffekte anwendet oder entfernt">
            <button type="button" data-action="stspec-set" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-field="op" data-val="apply" class="px-2 py-0.5 rounded-md font-black cursor-pointer inline-flex items-center gap-1 ${!isRemove ? 'bg-acc-soft text-acc' : 't-mut'}">${icon('sparkles','w-3 h-3')}<span>Auslösen</span></button>
            <button type="button" data-action="stspec-set" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-field="op" data-val="remove" class="px-2 py-0.5 rounded-md font-black cursor-pointer inline-flex items-center gap-1 ${isRemove ? 'st-tone-danger' : 't-mut'}">${icon('eraser','w-3 h-3')}<span>Entfernen</span></button>
          </div>
          ${allowChoice ? `<div class="inline-flex rounded-lg p-0.5 border bdr-line bg-[var(--surf2)] text-[10px]" data-tip="${isRemove ? 'Feste Statuseffekte, aus einer Liste oder beliebigen aktiven Status entfernen' : 'Fest = festgelegte Statuseffekte · Auswahl = beim Einsetzen aus Liste wählen'}">
            <button type="button" data-action="stspec-set" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-field="mode" data-val="fixed" class="px-2 py-0.5 rounded-md font-black cursor-pointer ${!isChoice && !isAny ? 'bg-[var(--surf)] text-[var(--txt)] shadow-sm' : 't-mut'}">Fest</button>
            <button type="button" data-action="stspec-set" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-field="mode" data-val="choice" class="px-2 py-0.5 rounded-md font-black cursor-pointer ${isChoice ? 'bg-[var(--surf)] text-acc shadow-sm' : 't-mut'}">Auswahl</button>
            ${isRemove ? `<button type="button" data-action="stspec-set" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-field="mode" data-val="any" class="px-2 py-0.5 rounded-md font-black cursor-pointer ${isAny ? 'st-tone-danger' : 't-mut'}">Beliebig</button>` : ''}
          </div>` : ''}
          ${!isChoice && !isAny && !multiFixed ? `<select data-stspec-sel="${esc(keyBase)}:statusKey" class="inp py-0.5 px-2 text-xs font-bold max-w-[200px]">
            ${allDefs.map(d => renderStatusOption(d, fixedKeys[0] || sp.statusKey)).join('')}
          </select>` : (isAny ? `<span class="text-[11px] font-black st-txt-danger inline-flex items-center gap-1">${icon('eraser','w-3 h-3')}Beliebiger aktiver Status</span>` : (isChoice ? `<span class="text-[11px] font-black text-acc inline-flex items-center gap-1">${icon('list','w-3 h-3')}Auswahl beim Einsetzen:</span>` : `<span class="text-[11px] font-black inline-flex items-center gap-1 ${isRemove ? 'st-txt-danger' : 'text-acc'}">${icon(isRemove ? 'eraser' : 'sparkles','w-3 h-3')}${isRemove ? 'Mehrere entfernen' : 'Mehrere auslösen'} (${fixedKeys.length}):</span>`))}
          ${showTarget ? `<select data-stspec-sel="${esc(keyBase)}:target" class="inp py-0.5 px-1.5 text-[11px] font-bold" data-tip="Selbst = nur dein Charakter · Einzelziel = 1 Ziel wählen · Mehrere Ziele = Flächeneffekt">
            <option value="self" ${sp.target === 'self' ? 'selected' : ''}>Selbst</option>
            <option value="target" ${sp.target === 'target' ? 'selected' : ''}>Einzelziel</option>
            <option value="multi" ${sp.target === 'multi' ? 'selected' : ''}>Mehrere Ziele</option>
          </select>` : ''}
          ${showTrigger ? `<select data-stspec-sel="${esc(keyBase)}:triggerWhen" class="inp py-0.5 px-1.5 text-[11px] font-bold" data-tip="Wann diese Status-Regel bei der Würfel-Aktion ausgelöst wird">
            <option value="on_hit" ${sp.triggerWhen === 'on_hit' ? 'selected' : ''}>Bei Erfolg/Treffer</option>
            <option value="on_crit" ${sp.triggerWhen === 'on_crit' ? 'selected' : ''}>Nur bei Krit</option>
            <option value="always" ${sp.triggerWhen === 'always' ? 'selected' : ''}>Immer beim Einsetzen</option>
          </select>` : ''}
        </div>
        <button type="button" data-action="stspec-rm" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" aria-label="Statuseffekt-Regel entfernen" data-tip="Statuseffekt-Regel entfernen" class="btn py-0.5 px-1.5 hover:st-txt-danger shrink-0 inline-flex items-center justify-center">${icon('close','w-3 h-3')}</button>
      </div>
      ${!isChoice && !isAny ? `<div class="flex flex-wrap items-center gap-1.5 pt-0.5">
        ${multiFixed ? fixedKeys.map(fk => {
          const fd = findStatusDef(fk, S);
          const ico = fd?.isCustom ? esc(fd.icon || '◆') : icon(fd?.extended ? 'zap' : (fd?.isPos ? 'sparkles' : 'alertTriangle'), 'w-3 h-3 shrink-0');
          const showChipStacks = isRemove ? (sp.removeMode === 'stacks') : (fd?.stackable !== false);
          const chipStacks = getStatusSpecStacksForKey(sp, fk);
          return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border ${fixedChipCls} text-[11px] font-extrabold">
            <span class="inline-flex items-center gap-1">${ico}<span>${esc(fd?.name || fk)}</span></span>
            ${showChipStacks ? `<label class="inline-flex items-center gap-0.5 ml-0.5" data-tip="Individuelle Stapelzahl für „${esc(fd?.name || fk)}“"><input data-stspec-key-stacks="${esc(keyBase)}:${esc(fk)}" type="text" value="${esc(chipStacks)}" class="inp !py-0 !px-1 w-10 h-6 text-center font-black text-xs tabular"/><span class="text-[10px] opacity-80">×</span></label>` : ''}
            <button type="button" data-action="stspec-rm-key" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-key="${esc(fk)}" aria-label="Entfernen" data-tip="Diesen Statuseffekt aus der Regel entfernen" class="hover:st-txt-danger cursor-pointer px-0.5 inline-flex items-center">${icon('close','w-3 h-3')}</button>
          </span>`;
        }).join('') : ''}
        <select data-stspec-add-key="${esc(keyBase)}" data-tip="Weiteren Statuseffekt hinzufügen" class="inp py-0.5 px-1.5 text-[11px] font-bold max-w-[205px]">
          <option value="">+ Weiteren Status ${isRemove ? 'entfernen' : 'auslösen'}…</option>
          ${allDefs.map(d => renderStatusOption(d, '', fixedKeySet)).join('')}
        </select>
      </div>` : ''}
      ${isChoice ? `<div class="flex flex-wrap items-center gap-1 pt-0.5">
        ${choices.map(ck => {
          const cd = findStatusDef(ck, S);
          return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border bdr-acc bg-acc-soft text-acc text-[10px] font-extrabold">${esc(cd?.name || ck)}<button type="button" data-action="stspec-rm-choice" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-key="${esc(ck)}" aria-label="Entfernen" class="hover:st-txt-danger inline-flex items-center">${icon('close','w-2.5 h-2.5')}</button></span>`;
        }).join('')}
        <select data-stspec-add-choice="${esc(keyBase)}" class="inp py-0.5 px-1.5 text-[11px] font-bold max-w-[175px]">
          <option value="">+ Auswahloption…</option>
          ${allDefs.map(d => renderStatusOption(d, '', new Set(choices))).join('')}
        </select>
      </div>` : ''}
      ${isRemove ? `<div class="flex flex-wrap items-center gap-2 text-[11px]">
        <label class="inline-flex items-center gap-1">
          <span class="t-mut font-bold">Umfang:</span>
          <select data-stspec-sel="${esc(keyBase)}:removeMode" class="inp py-0.5 px-1.5 text-[11px] font-bold">
            <option value="all" ${sp.removeMode !== 'stacks' ? 'selected' : ''}>Alle Stapel entfernen</option>
            <option value="stacks" ${sp.removeMode === 'stacks' ? 'selected' : ''}>Bestimmte Stapelzahl entfernen</option>
          </select>
        </label>
        ${sp.removeMode === 'stacks' ? `${!multiFixed ? `<label class="inline-flex items-center gap-1" data-tip="Wie viele Stapel entfernt werden sollen (Zahl oder Formel)">
          <span class="t-mut font-bold">Stapel:</span>
          <input data-stspec-inp="${esc(keyBase)}:stacks" type="text" value="${esc(sp.stacks || '1')}" class="inp !py-0 !px-1 w-12 text-center font-black text-xs tabular"/>
        </label>` : ''}
        ${allowChoice ? `<label class="inline-flex items-center gap-1 cursor-pointer text-[10px] t-mut"><input type="checkbox" data-action="stspec-toggle" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-field="askStacks" ${sp.askStacks ? 'checked' : ''}> Stapel beim Einsatz fragen</label>` : ''}` : ''}
      </div>` : `<div class="space-y-1.5">
        <div class="flex flex-wrap items-center gap-2 text-[11px]">
          ${anyStackable && !multiFixed ? `<label class="inline-flex items-center gap-1" data-tip="Anzahl der Stapel (Zahl oder Formel)">
            <span class="t-mut font-bold">Stapel:</span>
            <input data-stspec-inp="${esc(keyBase)}:stacks" type="text" value="${esc(sp.stacks || '1')}" class="inp !py-0.5 !px-1 w-12 text-center font-black text-xs tabular"/>
          </label>` : ''}
          ${internal ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border st-tone-ok text-[10px] font-bold" data-tip="Interne Effekt-Zähler bleiben automatisch aktiv">${icon('settings','w-3 h-3')}<span>Eigener Effekt-Zähler</span></span>
          <label class="inline-flex items-center gap-1 cursor-pointer text-[10px] ${sp.overrideInternal ? 'text-acc font-bold' : 't-mut'}" data-tip="Zusätzlichen Ablauf-Timer erzwingen (Overwrite)">
            <input type="checkbox" data-action="stspec-toggle" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-field="overrideInternal" ${sp.overrideInternal ? 'checked' : ''}> Kraft-Timer erzwingen
          </label>` : ''}
          ${(!internal || sp.overrideInternal) ? `<label class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full flex-1 sm:flex-initial">
            <span class="t-mut font-bold shrink-0 whitespace-nowrap inline-flex items-center gap-1">${icon('clock','w-3 h-3')}Dauer:</span>
            <select data-stspec-sel="${esc(keyBase)}:durType" class="inp py-0.5 px-1.5 text-[11px] font-bold min-w-0 max-w-full w-full sm:w-auto sm:max-w-[235px]">
              ${STATUS_DUR_TYPES.map(dt => `<option value="${dt.k}" ${normStatusDurType(sp.durType) === dt.k ? 'selected' : ''}>${dt.l}</option>`).join('')}
            </select>
          </label>
          ${hasN ? `<label class="inline-flex items-center gap-1">
            <span class="t-mut font-bold">Anzahl:</span>
            <input data-stspec-inp="${esc(keyBase)}:durN" type="number" min="1" max="999" value="${Math.max(1, toInt(sp.durN, 1))}" class="inp !py-0.5 !px-1 w-14 text-center font-black text-xs tabular"/>
            <span class="t-mut font-bold">${unitLbl}</span>
          </label>` : ''}
          ${(sp.durType === 'turnEnd' || sp.durType === 'turnStart' || sp.durType === 'turns') ? `<select data-stspec-sel="${esc(keyBase)}:durOwner" class="inp py-0.5 px-1.5 text-[10px] font-bold">
            <option value="target" ${sp.durOwner !== 'caster' ? 'selected' : ''}>des Ziels</option>
            <option value="caster" ${sp.durOwner === 'caster' ? 'selected' : ''}>des Wirkers</option>
          </select>` : ''}` : ''}
        </div>
        ${allowChoice ? `<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] t-mut">
          <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" data-action="stspec-toggle" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-field="askStacks" ${sp.askStacks ? 'checked' : ''}> Stapel beim Einsatz fragen</label>
          <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" data-action="stspec-toggle" data-owner="${ownerKind}" data-id="${esc(ownerId)}" data-sidx="${sIdx}" data-field="askDur" ${sp.askDur ? 'checked' : ''}> Dauer beim Einsatz fragen</label>
        </div>` : ''}
      </div>`}
      <div class="fx-human-box">
        <span class="font-extrabold text-acc">In Worten:</span> ${esc(humanDesc)}
      </div>
    </div>`;
  }).join('');
  const emptyTabHint = (useRollFilter && !visibleEntries.length)
    ? `<div class="px-3 py-2.5 rounded-lg border border-dashed bdr-line text-[11px] t-mut">Noch keine Statuseffekte für <strong>${esc(activeRollObj ? activeRollObj.display : (activeRollIdx < 0 ? 'Alle Tests' : `Test #${activeRollIdx + 1}`))}</strong> hinterlegt.</div>`
    : '';
  return `<div class="space-y-2">
    ${specCards || emptyTabHint}
    <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
      <button type="button" data-action="stspec-add" data-owner="${ownerKind}" data-id="${esc(ownerId)}"${addRollAttr} data-preset="fixed" class="btn py-1 px-2.5 text-[11px] font-bold bg-acc-soft bdr-acc text-acc inline-flex items-center gap-1">${icon('plus','w-3 h-3')}${icon('sparkles','w-3 h-3')}<span>Status auslösen</span></button>
      <button type="button" data-action="stspec-add" data-owner="${ownerKind}" data-id="${esc(ownerId)}"${addRollAttr} data-preset="remove" data-tip="Entfernt beim Einsetzen oder Treffen einen oder mehrere Statuseffekte" class="btn py-1 px-2.5 text-[11px] font-bold inline-flex items-center gap-1">${icon('plus','w-3 h-3')}${icon('eraser','w-3 h-3')}<span>Status entfernen</span></button>
      ${allowChoice ? `<button type="button" data-action="stspec-add" data-owner="${ownerKind}" data-id="${esc(ownerId)}"${addRollAttr} data-preset="choice" class="btn py-1 px-2.5 text-[11px] font-bold inline-flex items-center gap-1">${icon('plus','w-3 h-3')}${icon('list','w-3 h-3')}<span>Auswahl</span></button>` : ''}
      ${allowChoice ? `<button type="button" data-action="stspec-add" data-owner="${ownerKind}" data-id="${esc(ownerId)}"${addRollAttr} data-preset="schub" data-tip="Fügt die 4 Evergreen-Statuseffekte (Gestärkt, Beweglich, Konzentriert, Entschlossen) als Auswahl hinzu" class="btn py-1 px-2.5 text-[11px] font-bold inline-flex items-center gap-1">${icon('plus','w-3 h-3')}${icon('zap','w-3 h-3')}<span>Schub-Auswahl</span></button>` : ''}
    </div>
  </div>`;
}

export function renderPwFxEditor(kind, it){
  const mode = normDurMode(it.fxDurMode);
  const on = Boolean(it.fxDurOn);
  const healList = Array.isArray(it.fxHealEffects) ? it.fxHealEffects : [];
  const selfStatusList = Array.isArray(it.fxSelfStatuses) ? it.fxSelfStatuses : [];
  const statusSpecs = getActiveStatusSpecs(it);
  const powerRolls = getPowerRollSummaryList(it);
  const availRes = getAvailableUseResources();
  const hasUnassignedLegacy = powerRolls.length > 1 && statusSpecs.some(sp => toInt(sp.rollIdx, -1) < 0);
  const rawEditIdx = UI.pwEditRollIdx && UI.pwEditRollIdx[it.id] !== undefined ? toInt(UI.pwEditRollIdx[it.id], 0) : 0;
  const activeRollIdx = powerRolls.length > 1
    ? (rawEditIdx < 0 && hasUnassignedLegacy ? -1 : Math.max(0, Math.min(powerRolls.length - 1, rawEditIdx)))
    : null;
  const countSpecsForRoll = (rIdx) => statusSpecs
    .filter(sp => (rIdx < 0 ? toInt(sp.rollIdx, -1) < 0 : toInt(sp.rollIdx, -1) === rIdx))
    .reduce((sum, sp) => sum + Math.max(1, getStatusSpecKeys(sp).length), 0);
  const statusRollTabsHtml = powerRolls.length > 1
    ? `<div class="flex flex-wrap items-center gap-1.5 pb-2 border-b bdr-line">
        <span class="text-[10px] font-extrabold t-mut uppercase mr-0.5">Statuseffekte für:</span>
        ${hasUnassignedLegacy ? `<button type="button" data-action="pw-ar-select-roll" data-kind="${kind}" data-id="${esc(it.id)}" data-ridx="-1" class="btn py-0.5 px-2 text-[11px] font-extrabold ${activeRollIdx === -1 ? 'btn-pri' : ''}">Alle Tests (${countSpecsForRoll(-1)})</button>` : ''}
        ${powerRolls.map(r => {
          const cnt = countSpecsForRoll(r.idx);
          const act = activeRollIdx === r.idx;
          return `<button type="button" data-action="pw-ar-select-roll" data-kind="${kind}" data-id="${esc(it.id)}" data-ridx="${r.idx}" class="btn py-0.5 px-2 text-[11px] font-extrabold inline-flex items-center gap-1 ${act ? 'btn-pri' : ''}">${icon('dice','w-3 h-3')}<span>${esc(r.display)}</span>${cnt ? ` <span class="opacity-80">(${cnt})</span>` : ''}</button>`;
        }).join('')}
        ${powerRolls.length < 6 ? `<button type="button" data-action="pw-ar-add-roll" data-kind="${kind}" data-id="${esc(it.id)}" class="btn py-0.5 px-2 text-[11px] font-bold inline-flex items-center gap-1">${icon('plus','w-3 h-3')}<span>Test</span></button>` : ''}
      </div>`
    : (powerRolls.length === 1
      ? `<div class="flex flex-wrap items-center justify-between gap-1.5 pb-2 border-b bdr-line text-[11px]">
          <span class="font-extrabold text-acc inline-flex items-center gap-1">${icon('dice','w-3.5 h-3.5')}<span>${esc(powerRolls[0].display)}</span></span>
          <button type="button" data-action="pw-ar-add-roll" data-kind="${kind}" data-id="${esc(it.id)}" class="btn py-0.5 px-2 text-[11px] font-bold inline-flex items-center gap-1">${icon('plus','w-3 h-3')}<span>2. Test hinzufügen</span></button>
        </div>`
      : '');
  const hasBonusDmg = toInt(it.fxDmg, 0) !== 0 || Boolean(String(it.fxDmgName || '').trim()) || Boolean(it.fxAskDmg) || Boolean(it.fxAskRes);

  return `<div class="space-y-3 text-xs">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <section class="fx-mod-card ${on ? 'is-on' : ''}">
        <div class="fx-mod-hdr">
          <label class="inline-flex items-center gap-2 font-extrabold cursor-pointer select-none">
            <input type="checkbox" data-action="toggle-fx-dur" data-kind="${kind}" data-id="${it.id}" ${on ? 'checked' : ''} class="w-4 h-4 accent-[var(--acc)]"/>
            <span class="inline-flex items-center gap-1.5">${icon('clock','w-3.5 h-3.5 t-mut')}<span>Runden-Timer</span></span>
          </label>
          <span class="text-[10px] font-bold t-mut">${on ? esc(durLabel(mode, it.fxDurN)) : 'Aus'}</span>
        </div>
        <div class="fx-mod-body ${on ? '' : 'opacity-55'}">
          <div class="flex flex-wrap items-center gap-2">
            <select data-pw-sel="${kind}:${it.id}:fxDurMode" class="inp flex-1 min-w-[140px] text-xs font-bold py-1">${DUR_MODES.map(d => `<option value="${d.k}" ${mode === d.k ? 'selected' : ''}>${d.l}</option>`).join('')}</select>
            <label class="inline-flex items-center gap-1.5 text-xs font-bold shrink-0"><span class="t-mut">Anzahl</span><input data-pwf="${kind}:${it.id}:fxDurN" type="number" min="1" value="${esc(it.fxDurN || 1)}" class="inp w-16 text-center font-black py-1 text-xs tabular"/></label>
          </div>
          <p class="text-[10px] t-mut leading-snug">Erneutes Einsetzen erneuert den Timer (addiert ihn nicht). Die Initiative zählt Runden und Züge automatisch herunter.</p>
        </div>
      </section>

      <section class="fx-mod-card ${(it.fxAoE || hasBonusDmg) ? 'is-on' : ''}">
        <div class="fx-mod-hdr">
          <span class="font-extrabold inline-flex items-center gap-1.5">${icon('target','w-3.5 h-3.5 t-mut')}<span>Fläche, Schadensbonus &amp; Abfragen</span></span>
          <label class="fx-toggle-pill ${it.fxAoE ? 'is-on' : ''}" data-tip="Ermöglicht beim Einsetzen &amp; im Würfelassistenten die Mehrfachauswahl mehrerer Ziele gleichzeitig">
            <input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxAoE" ${it.fxAoE ? 'checked' : ''} class="sr-only"/>
            <span class="inline-flex items-center gap-1">${icon('globe','w-3 h-3')}<span>${it.fxAoE ? 'Fläche AN' : 'Fläche'}</span></span>
          </label>
        </div>
        <div class="fx-mod-body">
          <div class="grid grid-cols-12 gap-2 items-center">
            <label class="col-span-5 flex items-center gap-1.5 text-xs font-bold">
              <span class="t-mut shrink-0">Schaden +</span>
              <input data-pwf="${kind}:${it.id}:fxDmg" type="number" value="${esc(it.fxDmg || 0)}" class="inp w-full text-center font-black py-1 text-xs tabular"/>
            </label>
            <input data-pwf="${kind}:${it.id}:fxDmgName" type="text" value="${esc(it.fxDmgName || '')}" placeholder="Bonusname (sonst Kraftname)" class="inp col-span-7 text-xs py-1"/>
          </div>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
            <label class="inline-flex items-center gap-1.5 cursor-pointer select-none"><input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxAskDmg" ${it.fxAskDmg ? 'checked' : ''}/> Schadensbonus vor Einsatz fragen</label>
            <label class="inline-flex items-center gap-1.5 cursor-pointer select-none"><input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxAskRes" ${it.fxAskRes ? 'checked' : ''}/> Ressourcenmenge fragen</label>
          </div>
        </div>
      </section>
    </div>

    <section class="fx-mod-card ${statusSpecs.length ? 'is-on' : ''}">
      <div class="fx-mod-hdr">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="font-extrabold inline-flex items-center gap-1.5">${icon('sparkles','w-3.5 h-3.5 t-mut')}<span>Statuseffekte auslösen oder entfernen</span></span>
          ${statusSpecs.length ? `<span class="pw-cfg-dot tabular">${statusSpecs.length}</span>` : ''}
        </div>
        ${!powerRolls.length ? `<button type="button" data-action="toggle-pw-ar" data-kind="${kind}" data-id="${esc(it.id)}" data-tip="Aktiviert die Würfel-Aktion, um Statuseffekte an Treffer, Krits oder mehrere Tests zu knüpfen" class="btn py-0.5 px-2 text-[11px] font-bold inline-flex items-center gap-1">${icon('plus','w-3 h-3')}${icon('dice','w-3 h-3')}<span>Mit Test verknüpfen</span></button>` : ''}
      </div>
      <div class="fx-mod-body">
        ${statusRollTabsHtml}
        ${renderStatusSpecEditorHtml(statusSpecs, { ownerKind: kind, ownerId: it.id, allowChoice: true, showTarget: true, showTrigger: Boolean(it.actionRoll?.enabled), powerRolls, activeRollIdx })}
        ${selfStatusList.length ? `<div class="pt-2 border-t bdr-line space-y-1"><div class="text-[10px] font-bold t-mut">Klassische Selbst-Statuseffekte:</div><div class="flex flex-wrap items-center gap-1.5">${renderTimedStatusChipRowHtml(selfStatusList, { prefix: 'pw', itemKey: `${kind}:${it.id}`, rmAction: 'rm-pw-status', rmDataAttrs: `data-kind="${kind}" data-id="${esc(it.id)}"` })}</div></div>` : ''}
        <p class="text-[10px] t-mut">Werden beim Einsetzen oder bei erfolgreichem Test direkt auf dem Empfänger-Bogen synchronisiert. Interne Effekt-Zähler bleiben automatisch geschützt.</p>
      </div>
    </section>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <section class="fx-mod-card ${it.fxHealOn ? 'is-on' : ''}">
        <div class="fx-mod-hdr">
          <label class="inline-flex items-center gap-2 font-extrabold cursor-pointer select-none">
            <input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxHealOn" ${it.fxHealOn ? 'checked' : ''} class="w-4 h-4 accent-[var(--acc)]"/>
            <span class="inline-flex items-center gap-1.5">${icon('heartPulse','w-3.5 h-3.5 st-txt-ok')}<span>Heilung / Wiederherstellung</span></span>
          </label>
          ${it.fxHealOn && healList.length ? `<span class="pw-cfg-dot tabular">${healList.length}</span>` : `<span class="text-[10px] t-mut font-bold">${it.fxHealOn ? 'Aktiv' : 'Aus'}</span>`}
        </div>
        ${it.fxHealOn ? `<div class="fx-mod-body">
          <div class="flex flex-wrap items-center gap-1.5">
            ${healList.map((he, hIdx) => {
              const isReg = isRegenHealRes(he.res);
              const rCol = getHealResColor(he.res);
              return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border bg-[var(--surf)] tabular" style="border-color:color-mix(in srgb,${esc(rCol)} 55%,var(--bdr))">
                <span class="text-xs font-black st-txt-ok inline-flex items-center">${isReg ? icon('refresh','w-3 h-3') : '+'}</span>
                <input data-pw-heal-amt="${kind}:${it.id}:${hIdx}" type="text" inputmode="numeric" value="${esc(he.amt)}" class="inp !py-0 !px-1 w-11 h-6 text-center font-black text-xs tabular"/>
                <span class="text-xs font-extrabold px-0.5" style="color:${esc(rCol)}">${isReg ? '× ' : ''}${esc(getHealResLabel(he.res))}</span>
                <button type="button" data-action="rm-pw-heal" data-kind="${kind}" data-id="${it.id}" data-hidx="${hIdx}" aria-label="Heileffekt entfernen" data-tip="Heileffekt entfernen" class="t-mut hover:st-txt-danger inline-flex items-center px-0.5">${icon('close','w-3 h-3')}</button>
              </span>`;
            }).join('')}
            <select data-add-pw-heal="${kind}:${it.id}" class="inp py-1 px-2 text-xs font-bold ${healList.length ? 'w-auto max-w-full' : 'flex-1 min-w-[150px] max-w-full'}">
              <option value="">+ Ressource wiederherstellen…</option>
              <optgroup label="Regeneration des Ziels">
                <option value="lp_regen">LP-Regeneration (Ziel)</option>
                <option value="mlp_regen">mLP-Regeneration (Ziel)</option>
                <option value="lp_mlp_regen">LP- &amp; mLP-Regeneration (Ziel)</option>
              </optgroup>
              <optgroup label="Fester Betrag (Ressourcen)">
                ${availRes.map(r => `<option value="${esc(r.res)}">${esc(r.label)}</option>`).join('')}
              </optgroup>
            </select>
          </div>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
            <label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxHealAskAmt" ${it.fxHealAskAmt ? 'checked' : ''}/> Betrag anpassbar</label>
            <label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxHealOverMax" ${it.fxHealOverMax ? 'checked' : ''}/> Über Maximum erlauben</label>
          </div>
        </div>` : ''}
      </section>

      <section class="fx-mod-card ${it.fxXferOn ? 'is-on' : ''}">
        <div class="fx-mod-hdr">
          <label class="inline-flex items-center gap-2 font-extrabold cursor-pointer select-none">
            <input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxXferOn" ${it.fxXferOn ? 'checked' : ''} class="w-4 h-4 accent-[var(--acc)]"/>
            <span class="inline-flex items-center gap-1.5">${icon('sliders','w-3.5 h-3.5 t-mut')}<span>Vor-/Nachteile übergeben</span></span>
          </label>
          ${it.fxXferOn ? `<span class="pw-cfg-dot tabular">${getActiveXferList(it).length}</span>` : `<span class="text-[10px] t-mut font-bold">Aus</span>`}
        </div>
        ${it.fxXferOn ? (() => {
          const xList = getActiveXferList(it);
          const durNeedsN = dm => ['phases','phaseStart','turns','turnEnd','turnStart'].includes(dm);
          return `<div class="fx-mod-body">
            ${xList.map((xe, xIdx) => {
              const isDis = xe.kind === 'dis';
              const dm = String(xe.durMode || '');
              return `<div class="fx-status-card ${isDis ? 'is-remove' : ''}">
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                  <span class="text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 ${isDis ? 'st-txt-danger' : 'text-acc'}">${xList.length > 1 ? `#${xIdx + 1} ` : ''}${isDis ? 'Nachteil' : 'Vorteil'}${xe.situativ ? ` · ${icon('check','w-3 h-3')} Situativ` : ''}</span>
                  ${xList.length > 1 ? `<button type="button" data-action="fx-xfer-del" data-kind="${kind}" data-id="${esc(it.id)}" data-xidx="${xIdx}" aria-label="Entfernen" data-tip="Entfernen" class="t-mut hover:st-txt-danger inline-flex items-center px-1">${icon('close','w-3 h-3')}</button>` : ''}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <select data-fx-xfer="${kind}:${esc(it.id)}:${xIdx}:kind" class="inp text-xs font-bold py-1"><option value="adv" ${!isDis ? 'selected' : ''}>Vorteil</option><option value="dis" ${isDis ? 'selected' : ''}>Nachteil</option></select>
                  <select data-fx-xfer="${kind}:${esc(it.id)}:${xIdx}:scope" class="inp text-xs font-bold py-1"><option value="all" ${!xe.scope||xe.scope==='all'?'selected':''}>Alle Tests</option><option value="hit" ${xe.scope==='hit'?'selected':''}>Trefferwürfe</option><option value="attr" ${xe.scope==='attr'?'selected':''}>Attribut</option><option value="skill" ${xe.scope==='skill'?'selected':''}>Fertigkeit</option><option value="vsHit" ${xe.scope==='vsHit'?'selected':''}>Treffer geg. Ziel</option></select>
                  ${xe.scope==='attr'?`<select data-fx-xfer="${kind}:${esc(it.id)}:${xIdx}:attrKey" class="inp text-xs font-bold py-1">${ATTRS.map(a=>`<option value="${a.k}" ${xe.attrKey===a.k?'selected':''}>${a.k}</option>`).join('')}</select>`:''}
                  ${xe.scope==='skill'?`<select data-fx-xfer="${kind}:${esc(it.id)}:${xIdx}:skillId" class="inp text-xs font-bold py-1"><option value="">— Fertigkeit —</option>${(S.skills||[]).filter(s=>s&&s.name).map(s=>`<option value="${esc(s.id)}" ${xe.skillId===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select>`:''}
                  <label class="flex items-center gap-1.5 text-xs"><span class="t-mut font-bold">Anzahl</span><input data-fx-xfer="${kind}:${esc(it.id)}:${xIdx}:n" type="number" min="1" value="${esc(xe.n || 1)}" class="inp w-16 text-center font-black py-1 text-xs tabular"/></label>
                  <label class="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" data-action="fx-xfer-toggle-sit" data-kind="${kind}" data-id="${esc(it.id)}" data-xidx="${xIdx}" ${xe.situativ ? 'checked' : ''}/> Situativ</label>
                </div>
                ${xe.situativ ? `<input data-fx-xfer="${kind}:${esc(it.id)}:${xIdx}:sitLabel" type="text" value="${esc(xe.sitLabel || '')}" placeholder="Bezeichnung / Bedingung…" class="inp w-full text-xs py-1 px-2"/>` : ''}
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[10px] font-bold t-mut inline-flex items-center gap-1">${icon('clock','w-3 h-3')}Timer:</span>
                  <select data-fx-xfer="${kind}:${esc(it.id)}:${xIdx}:durMode" class="inp py-0.5 px-1.5 text-[11px] font-bold flex-1 min-w-[130px]">
                    <option value="" ${!dm ? 'selected' : ''}>${it.fxDurOn ? `Wie Kraft-Timer (${durLabel(mode, it.fxDurN)})` : (xe.situativ ? 'Ohne Timer (∞)' : 'Standard (1 Runde)')}</option>
                    ${DUR_MODES.map(d => `<option value="${d.k}" ${dm === d.k ? 'selected' : ''}>${d.l}</option>`).join('')}
                  </select>
                  ${durNeedsN(dm) ? `<input data-fx-xfer="${kind}:${esc(it.id)}:${xIdx}:durN" type="number" min="1" value="${esc(xe.durN || 1)}" class="inp w-14 text-center font-black py-0.5 text-xs tabular"/>` : ''}
                </div>
              </div>`;
            }).join('')}
            <button type="button" data-action="fx-xfer-add" data-kind="${kind}" data-id="${esc(it.id)}" class="btn py-1 px-2.5 text-[11px] font-bold self-start inline-flex items-center gap-1">${icon('plus','w-3 h-3')}<span>Weiteren Vor-/Nachteil</span></button>
          </div>`;
        })() : ''}
      </section>
    </div>
  </div>`;
}

export function renderPwFxBadge(it){
  const parts = [];
  const activeAll = listActiveFx();
  const fx = activeAll.find(f => f.powerId === it.id && !f.xfer);
  if(fx){
    parts.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border st-tone-warn text-[10px] font-black shrink-0">aktiv · ${esc(fxLeftLabel(fx))}<button type="button" data-action="fx-end" data-kind="${esc(fx.kind)}" data-id="${esc(fx.powerId)}" class="btn py-0 px-1.5 text-[10px] font-black st-tone-danger">Aktion abbrechen</button></span>`);
  }else if(it.fxDurOn){
    parts.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border st-tone-warn text-[10px] font-black shrink-0">${icon('clock','w-3 h-3')}Timer: ${esc(durLabel(normDurMode(it.fxDurMode), it.fxDurN))}</span>`);
  }
  if(it.fxAoE){
    parts.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border st-tone-teal text-[10px] font-black shrink-0" data-tip="Flächeneffekt: mehrere Ziele gleichzeitig wählbar">${icon('globe','w-3 h-3')}Fläche</span>`);
  }
  const activeStFx = activeAll.filter(f => String(f.powerId || '').includes(`:${it.id}:`) && Array.isArray(f.statusEffects) && f.statusEffects.length);
  activeStFx.forEach(sf => {
    parts.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border st-tone-info text-[10px] font-black shrink-0">${icon('sparkles','w-3 h-3')}<span>${esc(sf.name)} · ${esc(fxLeftLabel(sf))}</span><button type="button" data-action="fx-end" data-kind="${esc(sf.kind)}" data-id="${esc(sf.powerId)}" aria-label="Beenden" class="hover:st-txt-danger inline-flex items-center">${icon('close','w-2.5 h-2.5')}</button></span>`);
  });
  const selfSt = Array.isArray(it.fxSelfStatuses) ? it.fxSelfStatuses : [];
  if(selfSt.length && !activeStFx.length){
    const txt = selfSt.map(s => {
      const d = findStatusDef(s.k, S);
      if(!d) return '';
      const st = d.stackable !== false && toInt(s.stacks, 1) > 1 ? ` ×${toInt(s.stacks, 1)}` : '';
      const ph = toInt(s.phases, 0) > 0 ? ` (${toInt(s.phases, 0)} R.)` : '';
      return `${d.name}${st}${ph}`;
    }).filter(Boolean).join(', ');
    if(txt){
      parts.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border st-tone-info text-[10px] font-black shrink-0" data-tip="Aktiviert beim Einsetzen auf dir selbst: ${esc(txt)}">${icon('sparkles','w-3 h-3')}<span>${esc(txt)}</span></span>`);
    }
  }
  const specs = getActiveStatusSpecs(it);
  if(specs.length){
    const specTxt = specs.map(sp => {
      const pfx = sp.op === 'remove' ? '−' : '';
      if(sp.op === 'remove' && sp.mode === 'any') return '−Status (beliebig)';
      if(sp.mode === 'choice'){
        const names = (sp.choices || []).map(c => findStatusDef(c, S)?.name || c);
        return `${pfx}Auswahl (${names.slice(0, 3).join('/')}${names.length > 3 ? '…' : ''})`;
      }
      const d = findStatusDef(sp.statusKey, S);
      const stk = (sp.op === 'remove' && sp.removeMode !== 'stacks') ? '' : (String(sp.stacks || '1') !== '1' ? ` ×${sp.stacks}` : '');
      return `${pfx}${d?.name || sp.statusKey}${stk}`;
    }).join(', ');
    const hasRem = specs.some(sp => sp.op === 'remove');
    const hasApp = specs.some(sp => sp.op !== 'remove');
    const ic = hasApp && hasRem ? `${icon('sparkles','w-3 h-3')}${icon('eraser','w-3 h-3')}` : icon(hasRem ? 'eraser' : 'sparkles', 'w-3 h-3');
    const tipTxt = specs.map(sp => describeStatusSpecHuman(sp, { hasRoll: Boolean(it.actionRoll?.enabled), sheet: S })).join(' ');
    parts.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border ${hasRem && !hasApp ? 'st-tone-danger' : 'st-tone-info'} text-[10px] font-black shrink-0" data-tip="${esc(tipTxt)}">${ic}<span>${esc(specTxt)}</span></span>`);
  }
  const heals = it.fxHealOn ? getActiveHealEffects(it) : [];
  if(heals.length){
    const txt = heals.map(h => formatHealEntryShort(h)).join(', ');
    parts.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border st-tone-ok text-[10px] font-black shrink-0" data-tip="Heilt/stellt beim Einsetzen auf gewähltem Ziel wieder her: ${esc(txt)}">${icon('heartPulse','w-3 h-3')}<span>${esc(txt)}</span></span>`);
  }
  return parts.join('');
}

let pwSnap = null;
function pwSig(it){
  const tier = PW_TIERS[it?.tier] ? it.tier : 'marginal';
  return `${String(it?.name || '').trim()}|${tier}`;
}
export function notePwBaseline(){
  pwSnap = new Map();
  [...(S.powers || []), ...(S.augments || [])].forEach(it => { if(it?.id) pwSnap.set(it.id, pwSig(it)); });
}
export function flushPwEditLog(){
  if(!pwSnap) return;
  const cur = [...(S.powers || []), ...(S.augments || [])];
  cur.forEach(it => {
    const prev = pwSnap.get(it.id);
    const now = pwSig(it);
    const name = String(it.name || '').trim() || 'Unbenannt';
    const kind = it.parentPowerId !== undefined && S.augments?.some(a => a.id === it.id) ? 'augment' : 'power';
    const isAug = (S.augments || []).some(a => a.id === it.id);
    if(prev === undefined){
      logChron(`${isAug ? 'Augment' : 'Kraft'} angelegt: „${name}“.`, { kind: isAug ? 'augment' : 'power', refId: it.id, name });
    }else if(prev !== now){
      const [oldName, oldTier] = prev.split('|');
      const tier = PW_TIERS[it.tier];
      const bits = [];
      if(oldName !== String(it.name || '').trim()) bits.push(`Name „${name}“`);
      if(oldTier !== it.tier) bits.push(`Rang ${tier ? tier.l : it.tier}`);
      if(bits.length) logChron(`${isAug ? 'Augment' : 'Kraft'} gespeichert: ${bits.join(', ')}.`, { kind: isAug ? 'augment' : 'power', refId: it.id, name });
    }
    pwSnap.delete(it.id);
  });
  pwSnap.forEach((sig, id) => {
    const name = sig.split('|')[0] || 'Eintrag';
    logChron(`Kraft/Augment entfernt: „${name}“.`, { kind:'power', refId:id, name });
  });
  pwSnap = null;
}




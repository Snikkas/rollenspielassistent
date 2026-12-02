import { ATTRS, PW_TIERS, SK_RANKS, STATUS_DEFS } from './constants.js';
import { uid, esc, toInt } from './utils.js';
import { hooks } from './ui-hooks.js';
import {
  S, UI, CLOUD, toast, logChron, save
} from './state.js';
import {
  findPwItem, getActivePwUseCosts, getResLabel, getEffectivePoolCap, invalidateModsCache, withPoolSync, parseStatusTokens, getReservablePwCosts, getAvailableUseResources, getSecCol
} from './calc.js';
import { applyCloudResourceDelta, broadcastSheetStatuses } from './cloud.js';

export const DUR_MODES = [
  { k:'phaseEnd', l:'Bis Phasenende' },
  { k:'phases', l:'X Phasen' },
  { k:'turns', l:'X eigene Züge' },
  { k:'nextOwnTurn', l:'Bis Ende des nächsten eigenen Zuges' }
];

export function normDurMode(raw){
  const m = String(raw || '').trim();
  return DUR_MODES.some(d => d.k === m) ? m : 'phases';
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

export function burnedCap(res, fullMax, sheet = S){
  return Math.max(0, toInt(fullMax, 0) - getBurned(res, sheet));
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
  if(mode === 'phaseEnd') return 'bis Phasenende';
  if(mode === 'nextOwnTurn') return 'bis Ende des nächsten eigenen Zuges';
  if(mode === 'turns') return c === 1 ? '1 eigener Zug' : `${c} eigene Züge`;
  return c === 1 ? '1 Phase' : `${c} Phasen`;
}

export function fxLeftLabel(fx){
  if(!fx) return '';
  if(fx.mode === 'phaseEnd') return fx.left > 0 ? 'bis Phasenende' : 'beendet';
  if(fx.mode === 'nextOwnTurn') return fx.left > 1 ? 'nächster Zug' : 'dieser Zug';
  if(fx.mode === 'turns') return `${Math.max(0, toInt(fx.left, 0))} Zug/Züge`;
  return `${Math.max(0, toInt(fx.left, 0))} Phase(n)`;
}

function startLeft(mode, n){
  const c = Math.max(1, toInt(n, 1));
  if(mode === 'phaseEnd') return 1;
  if(mode === 'nextOwnTurn') return 2;
  return c;
}

export function listActiveFx(sheet = S){
  ensureFxState(sheet);
  return sheet.activeFx.filter(fx => fx && toInt(fx.left, 0) > 0);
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

function tickList(list, kind){
  const ended = [];
  (list || []).forEach(fx => {
    if(!fx || toInt(fx.left, 0) <= 0) return;
    const phaseLike = fx.mode === 'phases' || fx.mode === 'phaseEnd';
    const turnLike = fx.mode === 'turns' || fx.mode === 'nextOwnTurn';
    if(kind === 'phase' && phaseLike) fx.left = toInt(fx.left, 0) - 1;
    if(kind === 'turn' && turnLike) fx.left = toInt(fx.left, 0) - 1;
    if(toInt(fx.left, 0) <= 0) ended.push(fx.name || 'Effekt');
  });
  return ended;
}

export function tickSheet(kind, sheet = S){
  ensureFxState(sheet);
  const ended = tickList(sheet.activeFx, kind);
  sheet.activeFx = sheet.activeFx.filter(fx => fx && toInt(fx.left, 0) > 0);
  if(ended.length) invalidateModsCache(sheet);
  return ended;
}

export function tickEntryFx(entry, kind){
  if(!entry) return [];
  if(!Array.isArray(entry.fx)) entry.fx = [];
  const ended = tickList(entry.fx, kind);
  entry.fx = entry.fx.filter(fx => fx && toInt(fx.left, 0) > 0);
  return ended;
}

export function cycleEntryTide(entry){
  if(!entry) return;
  const tide = entry.tide === 'ebbe' ? 'ebbe' : 'flut';
  if(tide === 'ebbe') entry.tide = 'flut';
  else if(entry.usedKraft) entry.tide = 'ebbe';
  entry.usedKraft = false;
}

export function mirrorEntryFx(entry, sheet = S){
  if(!entry || entry.charId !== sheet.charId) return;
  ensureFxState(sheet);
  const remote = Array.isArray(entry.fx) ? entry.fx : [];
  remote.forEach(fx => {
    if(!fx) return;
    const hit = sheet.activeFx.find(x => x && x.powerId === fx.powerId && x.kind === fx.kind && Boolean(x.xfer) === Boolean(fx.xfer));
    if(hit){
      hit.left = toInt(fx.left, 0);
      if(fx.adv) hit.adv = fx.adv;
    }else if(fx.xfer && fx.adv){
      sheet.activeFx.unshift({ ...fx, fromIni: true });
    }
  });
  const ids = new Set(remote.map(fx => `${fx.xfer ? 1 : 0}:${fx.kind}:${fx.powerId}`));
  sheet.activeFx = sheet.activeFx.filter(fx => !ids.size || ids.has(`${fx.xfer ? 1 : 0}:${fx.kind}:${fx.powerId}`) || !fx.fromIni);
  if(entry.tide === 'ebbe' || entry.tide === 'flut') sheet.phase = entry.tide;
  invalidateModsCache(sheet);
}

function sheetFxPayload(sheet = S){
  return listActiveFx(sheet).map(fx => ({
    id: fx.id, powerId: fx.powerId, kind: fx.kind, name: fx.name, mode: fx.mode, left: fx.left,
    dmg: toInt(fx.dmg, 0), dmgName: String(fx.dmgName || ''), xfer: Boolean(fx.xfer), adv: fx.adv || null
  }));
}

export function pushFxToIni(sheet = S){
  hooks.syncFxToIni?.(sheet.charId, sheetFxPayload(sheet), sheet.phase);
}

function isKraft(it){
  return Array.isArray(it?.actionSubs) && it.actionSubs.includes('Kraftaktion');
}

function spendCosts(it, overrides, skip){
  const costs = getActivePwUseCosts(it);
  const grouped = new Map();
  costs.forEach(c => {
    const amt = overrides && overrides[c.res] !== undefined ? Math.max(0, toInt(overrides[c.res], c.amt)) : c.amt;
    grouped.set(c.res, (grouped.get(c.res) || 0) + amt);
  });
  for(const [res, amt] of grouped){
    if(skip && skip.has(res)) continue;
    const cur = poolCurrent(res);
    if(cur !== null && cur < amt) return { ok:false, msg:`Nicht genügend ${getResLabel(res)} (braucht ${amt}, hat ${cur}).` };
  }
  const parts = [];
  for(const [res, amt] of grouped){
    if(!amt || (skip && skip.has(res))) continue;
    const cur = poolCurrent(res);
    if(cur !== null) setPool(res, cur - amt);
    const burned = Boolean(it.fxBurn) || costs.some(c => c.res === res && c.burn);
    if(burned) addBurn(res, amt, S, it.name || 'Kraft');
    parts.push(`−${amt} ${getResLabel(res)}${burned ? ' ausgebrannt' : ''}`);
  }
  return { ok:true, parts };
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

export function getActiveHealEffects(it){
  const raw = Array.isArray(it?.fxHealEffects) ? it.fxHealEffects : [];
  return raw.filter(e => e && String(e.res || '').trim() && toInt(e.amt, 0) > 0)
    .map(e => ({ res: String(e.res).trim(), amt: Math.max(0, toInt(e.amt, 0)) }));
}

export function applyResourceRestoreLocal(effects, { overMax = false } = {}, sheet = S){
  const list = Array.isArray(effects) ? effects : [];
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

export function needsDeployPrompt(it){
  if(!it) return false;
  return Boolean(it.fxAskDmg || it.fxAskRes || it.fxXferOn || (it.fxHealOn && getActiveHealEffects(it).length > 0));
}

export function campaignTargets(){
  const camp = String(S.campaignId || 'default');
  const out = [];
  (CLOUD.list || []).forEach(ch => {
    if(!ch || ch.id === S.charId) return;
    const cid = String(ch.campaignId || ch._summary?.campaignId || CLOUD.registry?.charCampaigns?.[ch.id] || '');
    const enemy = ch.sheetType === 'enemy' || ch._summary?.sheetType === 'enemy' || Boolean(CLOUD.registry?.enemyMeta?.[ch.id]);
    const meta = CLOUD.registry?.enemyMeta?.[ch.id] || {};
    const inCamp = cid === camp || (Array.isArray(meta.campaignIds) && meta.campaignIds.includes(camp));
    if(!inCamp && camp !== 'default') return;
    if(enemy && meta.diceVisibleByCamp && meta.diceVisibleByCamp[camp] === false) return;
    out.push({ id:ch.id, name:String(ch.name || ch.profile?.name || ch._summary?.name || 'Charakter'), enemy });
  });
  return out;
}

export function beginDeploy(kind, id){
  const it = findPwItem(kind, id);
  if(!it) return { ok:false };
  if(needsDeployPrompt(it)){
    const healEffects = it.fxHealOn ? getActiveHealEffects(it) : [];
    UI.fxPrompt = {
      kind, id,
      dmg: String(it.fxDmg || '0'),
      res: {},
      targetId: '',
      healTargetId: S.charId || '',
      healAmts: healEffects.map(e => String(e.amt))
    };
    getActivePwUseCosts(it).forEach(c => { UI.fxPrompt.res[c.res] = String(c.amt); });
    hooks.renderFxPrompt?.();
    return { ok:true, prompted:true };
  }
  return finishDeploy(kind, id, {});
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
  if(mode){
    const left = startLeft(mode, it.fxDurN);
    upsertActiveFx({
      id: uid(), powerId: it.id, kind, name: nm, mode, left, dmg, dmgName, fromIni: true,
      adv: null
    }, S);
    parts.push(durLabel(mode, left));
    if(dmg) parts.push(`+${dmg} Schaden`);
  }else if(dmg){
    upsertActiveFx({ id: uid(), powerId: it.id, kind, name: nm, mode:'phases', left: 1, dmg, dmgName, fromIni: true, adv: null }, S);
    parts.push(`+${dmg} Schaden diese Phase`);
  }
  if(it.fxXferOn && opts.targetId){
    const tgt = campaignTargets().find(t => t.id === opts.targetId);
    const scope = ['all','hit','attr','skill','vsHit'].includes(it.fxXferScope) ? it.fxXferScope : 'all';
    const skillName = String((S.skills||[]).find(s => s.id === it.fxXferSkillId)?.name || '');
    const adv = {
      kind: it.fxXferKind === 'dis' ? 'dis' : 'adv',
      n: Math.max(1, toInt(it.fxXferN, 1)),
      scope,
      attrKey: String(it.fxXferAttr || ''),
      skillId: String(it.fxXferSkillId || ''),
      skillName,
      label: scope === 'vsHit' ? 'Treffer gegen das Ziel' : scope === 'hit' ? 'Trefferwürfe' : scope === 'attr' ? (it.fxXferAttr || 'Attribut') : scope === 'skill' ? (skillName || 'Fertigkeit') : 'Alle Tests'
    };
    const placed = {
      id: uid(), powerId: it.id, kind, name: nm, mode: mode || 'phases',
      left: startLeft(mode || 'phases', it.fxDurN || it.fxXferN || 1),
      dmg: 0, fromIni: true, xfer: true, adv
    };
    if(opts.targetId === S.charId) upsertActiveFx(placed, S);
    const placedOk = hooks.placeFxOnChar?.(opts.targetId, placed);
    if(!placedOk){
      hooks.pushFxRequest?.({
        id: placed.id, fromCharId: S.charId, fromName: String(S.profile?.name || '').trim() || 'Charakter',
        toCharId: opts.targetId, toName: tgt?.name || 'Ziel', kind: adv.kind, n: adv.n, scope, attrKey: adv.attrKey,
        skillId: adv.skillId, skillName, mode: placed.mode, left: placed.left, powerName: nm, powerId: it.id
      });
      parts.push(`${tgt?.name || 'Ziel'} fehlt in der Initiative`);
    }else parts.push(scope === 'vsHit' ? `Gegen ${tgt?.name || 'Ziel'}` : `Auf ${tgt?.name || 'Ziel'}`);
  }
  const baseHealEffects = it.fxHealOn ? getActiveHealEffects(it) : [];
  if(baseHealEffects.length > 0){
    const effHealList = baseHealEffects.map((e, idx) => ({
      res: e.res,
      amt: (Array.isArray(opts.healAmts) && opts.healAmts[idx] !== undefined)
        ? Math.max(0, toInt(opts.healAmts[idx], e.amt))
        : e.amt
    })).filter(e => e.amt > 0);
    const healTargetId = String(opts.healTargetId || '').trim();
    if(effHealList.length > 0 && healTargetId){
      const actorName = String(S.profile?.name || '').trim() || 'Charakter';
      if(healTargetId === S.charId){
        const applied = applyResourceRestoreLocal(effHealList, { overMax: Boolean(it.fxHealOverMax) }, S);
        if(applied.parts.length){
          parts.push(`💚 Selbst: ${applied.parts.join(', ')}`);
          logChron(`💚 „${nm}“ eingesetzt (Selbst): ${applied.parts.join(', ')}.`, { kind, refId: it.id, name: nm });
        }
      }else{
        const tgt = campaignTargets().find(t => t.id === healTargetId);
        const tgtName = tgt?.name || 'Ziel';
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
    }
  }
  if(isKraft(it)) hooks.markKraftaktion?.(S.charId);
  pushFxToIni(S);
  const stToks = parseStatusTokens(it.effects) || [];
  if(stToks.length){
    withPoolSync(() => {
      stToks.forEach(tk => {
        const def = STATUS_DEFS.find(d => d.k === tk.statusKey);
        if(!def) return;
        if(!S.statusEffects[def.k]) S.statusEffects[def.k] = { active:false, stacks:1, iniDir:def.k === 'abgelenkt' ? -1 : 1, statOvr:'', advOvr:'' };
        S.statusEffects[def.k].active = true;
        S.statusEffects[def.k].stacks = Math.max(1, toInt(tk.stacks, 1));
      });
    });
    broadcastSheetStatuses(S);
  }

  save();
  toast(`⚡ „${nm}“ eingesetzt${parts.length ? ` (${parts.join(', ')})` : ''}.`);
  const openDice = Boolean(it.actionRoll?.enabled);
  hooks.afterDeploy?.(openDice ? { kind, id } : null);
  return { ok:true, openDice };
}

export function applyPowerRollDeployment(kind, id, { spendResources = true } = {}){
  const it = findPwItem(kind, id);
  if(!it) return { ok:true, parts:[], isKraftaktion:false };
  const nm = String(it.name || '').trim() || (kind === 'augment' ? 'Augment' : 'Kraft');
  const kraft = isKraft(it);
  const parts = [];
  if(spendResources){
    const reservedNow = maybeReserveOnUse(it);
    const spent = spendCosts(it, null, reservedNow);
    if(!spent.ok) return { ok:false, msg:spent.msg, parts:[], isKraftaktion:kraft };
    parts.push(...spent.parts);
    const mode = it.fxDurOn ? normDurMode(it.fxDurMode) : '';
    const dmg = Math.max(0, toInt(it.fxDmg, 0));
    const dmgName = String(it.fxDmgName || '').trim();
    if(mode){
      const left = startLeft(mode, it.fxDurN);
      upsertActiveFx({ id: uid(), powerId: it.id, kind, name: nm, mode, left, dmg, dmgName, fromIni: true, adv: null }, S);
      parts.push(durLabel(mode, left));
      if(dmg) parts.push(`+${dmg} Schaden`);
    }else if(dmg){
      upsertActiveFx({ id: uid(), powerId: it.id, kind, name: nm, mode:'phases', left: 1, dmg, dmgName, fromIni: true, adv: null }, S);
      parts.push(`+${dmg} Schaden diese Phase`);
    }
    const stToks = parseStatusTokens(it.effects) || [];
    if(stToks.length){
      withPoolSync(() => {
        stToks.forEach(tk => {
          const def = STATUS_DEFS.find(d => d.k === tk.statusKey);
          if(!def) return;
          if(!S.statusEffects[def.k]) S.statusEffects[def.k] = { active:false, stacks:1, iniDir:def.k === 'abgelenkt' ? -1 : 1, statOvr:'', advOvr:'' };
          S.statusEffects[def.k].active = true;
          S.statusEffects[def.k].stacks = Math.max(1, toInt(tk.stacks, 1));
        });
      });
      broadcastSheetStatuses(S);
    }
    if(kraft) hooks.markKraftaktion?.(S.charId);
    pushFxToIni(S);
    if(parts.length || stToks.length || kraft) save();
  }else if(kraft){
    hooks.markKraftaktion?.(S.charId);
  }
  return { ok:true, parts, isKraftaktion:kraft, name:nm };
}

export function acceptFxRequest(req){
  if(!req || req.toCharId !== S.charId) return;
  const n = Math.max(1, toInt(req.n, 1));
  const word = req.kind === 'dis' ? (n === 1 ? 'Nachteil' : 'Nachteile') : (n === 1 ? 'Vorteil' : 'Vorteile');
  upsertActiveFx({
    id: req.id || uid(),
    powerId: `xfer:${req.id}`,
    kind: 'xfer',
    name: `${n} ${word} von ${req.fromName || 'jemand'}`,
    mode: normDurMode(req.mode),
    left: Math.max(1, toInt(req.left, 1)),
    dmg: 0,
    fromIni: true,
    adv: { kind: req.kind === 'dis' ? 'dis' : 'adv', n, scope: req.scope || 'all', attrKey: req.attrKey || '', skillId: req.skillId || '', skillName: req.skillName || '', label: req.scope === 'vsHit' ? 'Treffer gegen dich' : (req.scope === 'attr' ? req.attrKey : req.scope === 'skill' ? (req.skillName || 'Fertigkeit') : 'Alle Tests') }
  }, S);
  pushFxToIni(S);
  hooks.dropFxRequest?.(req.id);
  const ziel=req.scope==='attr'?req.attrKey:req.scope==='skill'?(req.skillName||'Fertigkeit'):req.scope==='vsHit'?'Treffer gegen dich':'Alle Tests';
  logChron(`Effekt angenommen: ${n} ${word} auf ${ziel} (${durLabel(req.mode, req.left)}).`, { kind:'xfer', refId:req.id, name:req.fromName || '' });
  save();
  toast(`✓ ${n} ${word} auf ${ziel} aktiv.`);
  hooks.renderHeader?.();
  hooks.renderMain?.();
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
  const needTargets = Boolean(it.fxXferOn || healEffects.length > 0);
  const targets = needTargets ? campaignTargets() : [];
  const selfName = String(S.profile?.name || '').trim() || 'Eigener Charakter';
  const curHealTarget = p.healTargetId !== undefined ? p.healTargetId : (S.charId || '');
  return `<div class="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-3 bg-black/55" data-fx-prompt="1">
    <form class="w-full max-w-md rounded-2xl border bdr-line bg-[var(--surf)] p-3 space-y-3 shadow-2xl" data-action="noop">
      <div class="font-black text-sm">Einsetzen: ${esc(it.name || 'Kraft')}</div>
      ${it.fxAskRes && costs.length ? `<div class="space-y-1">${costs.map(c => `<label class="flex items-center justify-between gap-2 text-xs"><span>${esc(getResLabel(c.res))}</span><input data-fx-res="${esc(c.res)}" type="number" min="0" value="${esc(p.res[c.res] ?? c.amt)}" class="inp w-20 text-center font-black py-1 text-xs"></label>`).join('')}</div>` : ''}
      ${it.fxAskDmg ? `<label class="flex items-center justify-between gap-2 text-xs"><span>Schadensbonus</span><input data-fx-dmg="1" type="number" value="${esc(p.dmg || '0')}" class="inp w-20 text-center font-black py-1 text-xs"></label>` : ''}
      ${it.fxXferOn ? `<label class="block text-xs font-bold">Ziel (Vorteil/Nachteil)<select data-fx-target="1" class="inp w-full mt-1 text-xs font-bold"><option value="">— Ziel wählen —</option>${targets.map(t => `<option value="${esc(t.id)}" ${p.targetId === t.id ? 'selected' : ''}>${esc(t.name)}${t.enemy ? ' (Gegner)' : ''}</option>`).join('')}</select></label>` : ''}
      ${healEffects.length ? `<div class="p-2.5 rounded-xl border border-emerald-400/50 bg-emerald-500/10 space-y-2">
        <div class="text-xs font-black text-emerald-300">💚 Ziel heilen / Ressource wiederherstellen</div>
        <label class="block text-xs font-bold">Ziel wählen
          <select data-fx-heal-target="1" class="inp w-full mt-1 text-xs font-bold">
            <option value="${esc(S.charId || '')}" ${curHealTarget === (S.charId || '') ? 'selected' : ''}>🙋 Selbst (${esc(selfName)})</option>
            ${targets.map(t => `<option value="${esc(t.id)}" ${curHealTarget === t.id ? 'selected' : ''}>${t.enemy ? '👹 ' : '🎭 '}${esc(t.name)}${t.enemy ? ' (Gegner)' : ''}</option>`).join('')}
            <option value="" ${curHealTarget === '' ? 'selected' : ''}>— Kein Ziel (nicht heilen) —</option>
          </select>
        </label>
        <div class="space-y-1">
          ${it.fxHealAskAmt
            ? healEffects.map((e, idx) => `<label class="flex items-center justify-between gap-2 text-xs"><span class="font-bold" style="color:${esc(getSecCol(e.res) || '#34d399')}">+ ${esc(getResLabel(e.res))}</span><input data-fx-heal-idx="${idx}" type="number" min="0" value="${esc(p.healAmts?.[idx] ?? e.amt)}" class="inp w-20 text-center font-black py-1 text-xs"></label>`).join('')
            : `<div class="flex flex-wrap gap-1.5">${healEffects.map(e => `<span class="px-2 py-0.5 rounded-lg border border-emerald-400/50 bg-black/25 text-xs font-black tabular" style="color:${esc(getSecCol(e.res) || '#34d399')}">+${e.amt} ${esc(getResLabel(e.res))}</span>`).join('')}</div>`}
        </div>
        <div class="text-[10px] t-mut">${it.fxHealOverMax ? 'Über Maximum hinaus erlaubt.' : 'Wird bis zum Maximum des Ziels aufgefüllt.'}</div>
      </div>` : ''}
      <div class="flex justify-end gap-2">
        <button type="button" data-action="fx-prompt-cancel" class="btn py-1.5 px-3 text-xs">Abbrechen</button>
        <button type="button" data-action="fx-prompt-ok" class="btn btn-pri py-1.5 px-3 text-xs font-black">Einsetzen</button>
      </div>
    </form>
  </div>`;
}

export function endActiveFx(kind, id){
  ensureFxState(S);
  S.activeFx = S.activeFx.filter(fx => !(String(fx.powerId) === String(id) && (!kind || fx.kind === kind)));
  hooks.clearPlacedFx?.(id, kind);
  pushFxToIni(S);
  invalidateModsCache(S);
  save();
  toast('Aktion beendet.');
  hooks.renderHeader?.();
  hooks.renderMain?.();
}
export function renderActiveFxStrip(){
  ensureFxState(S);
  const fx = listActiveFx(S);
  const burned = Object.entries(S.burned || {}).filter(([, n]) => toInt(n, 0) > 0);
  const reqs = hooks.listFxRequests?.() || [];
  if(!fx.length && !burned.length && !reqs.length) return '';
  return `<section class="card space-y-2 border border-amber-400/50 bg-amber-500/10">
    <div class="text-xs font-black text-amber-300">Aktive Effekte</div>
    ${fx.length ? `<div class="flex flex-wrap gap-1.5">${fx.map(f => `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-400/50 bg-black/25 text-[11px] font-bold">${esc(f.name)} · ${esc(fxLeftLabel(f))}<button type="button" data-action="fx-end" data-kind="${esc(f.kind)}" data-id="${esc(f.powerId)}" data-tip="Aktion beenden" class="text-[10px] font-black">✕</button></span>`).join('')}</div>` : ''}
    ${burned.length ? `<div class="flex flex-wrap gap-1.5">${burned.map(([res, n]) => `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-400/50 text-[11px] font-bold text-rose-200">${esc(getResLabel(res))} ausgebrannt: ${toInt(n, 0)} <button type="button" data-action="clear-burn" data-res="${esc(res)}" class="btn py-0 px-1.5 text-[10px]">zurück</button></span>`).join('')}</div>` : ''}
    ${reqs.map(r => `<div class="flex flex-wrap items-center justify-between gap-2 text-xs"><span>${esc(r.fromName || 'Jemand')} gibt dir ${toInt(r.n, 1)} ${r.kind === 'dis' ? 'Nachteil' : 'Vorteil'} auf Trefferwürfe (${esc(durLabel(r.mode, r.left))}).</span><span class="inline-flex gap-1"><button type="button" data-action="fx-accept" data-id="${esc(r.id)}" class="btn btn-ok py-0.5 px-2 text-[11px]">Annehmen</button><button type="button" data-action="fx-decline" data-id="${esc(r.id)}" class="btn py-0.5 px-2 text-[11px]">Ablehnen</button></span></div>`).join('')}
  </section>`;
}

export function renderPwFxEditor(kind, it){
  const mode = normDurMode(it.fxDurMode);
  const on = Boolean(it.fxDurOn);
  const open = Boolean(it.fxOpen);
  const healList = Array.isArray(it.fxHealEffects) ? it.fxHealEffects : [];
  const availRes = getAvailableUseResources();
  return `<div class="rounded-xl border border-amber-400/40 bg-amber-500/5 p-2 space-y-2">
    <button type="button" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxOpen" class="w-full flex items-center justify-between text-[11px] font-black uppercase tracking-wide text-amber-300">${open?'▾':'▸'} Dauer, Schaden, Heilung &amp; Übergabe</button>
    <div class="${open?'':'hidden'} space-y-2">
    <label class="flex items-center gap-2 text-xs font-bold"><input type="checkbox" data-action="toggle-fx-dur" data-kind="${kind}" data-id="${it.id}" ${on ? 'checked' : ''}> Timer beim Einsetzen</label>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 ${on ? '' : 'opacity-60'}">
      <select data-pw-sel="${kind}:${it.id}:fxDurMode" class="inp text-xs font-bold py-1">${DUR_MODES.map(d => `<option value="${d.k}" ${mode === d.k ? 'selected' : ''}>${d.l}</option>`).join('')}</select>
      <label class="flex items-center gap-1 text-xs">Anzahl <input data-pwf="${kind}:${it.id}:fxDurN" type="number" min="1" value="${esc(it.fxDurN || 1)}" class="inp w-16 text-center font-black py-1 text-xs"></label>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
      <label class="flex items-center gap-1 text-xs">Schaden +<input data-pwf="${kind}:${it.id}:fxDmg" type="number" value="${esc(it.fxDmg || 0)}" class="inp w-16 text-center font-black py-1 text-xs"></label>
      <input data-pwf="${kind}:${it.id}:fxDmgName" type="text" value="${esc(it.fxDmgName || '')}" placeholder="Name, sonst Kraftname" class="inp text-xs py-1">
      <label class="flex items-center gap-2 text-xs"><input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxAskDmg" ${it.fxAskDmg ? 'checked' : ''}> Schadensbonus vor dem Wurf fragen</label>
      <label class="flex items-center gap-2 text-xs"><input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxAskRes" ${it.fxAskRes ? 'checked' : ''}> Ressourcenmenge vor dem Einsatz fragen</label>
    </div>
    <div class="pt-1.5 border-t border-white/10 space-y-1.5">
      <label class="flex items-center gap-2 text-xs font-bold text-emerald-300"><input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxHealOn" ${it.fxHealOn ? 'checked' : ''}> 💚 Ziel heilen / Sekundärressource wiederherstellen</label>
      ${it.fxHealOn ? `<div class="p-2 rounded-lg border border-emerald-400/35 bg-emerald-500/8 space-y-2">
        <div class="flex flex-wrap items-center gap-1.5">
          ${healList.map((he, hIdx) => {
            const rCol = getSecCol(he.res) || '#34d399';
            return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border bg-black/25 tabular" style="border-color:color-mix(in srgb,${esc(rCol)} 55%,var(--bdr))">
              <span class="text-xs font-black text-emerald-300">+</span>
              <input data-pw-heal-amt="${kind}:${it.id}:${hIdx}" type="text" inputmode="numeric" value="${esc(he.amt)}" class="inp !py-0 !px-1 w-11 h-6 text-center font-black text-xs tabular"/>
              <span class="text-xs font-extrabold px-0.5" style="color:${esc(rCol)}">${esc(getResLabel(he.res))}</span>
              <button type="button" data-action="rm-pw-heal" data-kind="${kind}" data-id="${it.id}" data-hidx="${hIdx}" data-tip="Heileffekt entfernen" class="t-mut hover:text-rose-400 font-black text-xs px-0.5">✕</button>
            </span>`;
          }).join('')}
          <select data-add-pw-heal="${kind}:${it.id}" class="inp py-1 px-2 text-xs font-bold ${healList.length ? 'w-auto max-w-full' : 'flex-1 min-w-[150px] max-w-full'}">
            <option value="">+ Ressource wiederherstellen...</option>
            ${availRes.map(r => `<option value="${esc(r.res)}">${esc(r.label)}</option>`).join('')}
          </select>
        </div>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          <label class="flex items-center gap-1.5"><input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxHealAskAmt" ${it.fxHealAskAmt ? 'checked' : ''}> Betrag beim Einsetzen anpassbar</label>
          <label class="flex items-center gap-1.5"><input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxHealOverMax" ${it.fxHealOverMax ? 'checked' : ''}> Über Maximum hinaus erlauben</label>
        </div>
      </div>` : ''}
    </div>
    <label class="flex items-center gap-2 text-xs font-bold"><input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxXferOn" ${it.fxXferOn ? 'checked' : ''}> Vorteil/Nachteil an ein Ziel übergeben</label>
    ${it.fxXferOn ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
      <select data-pw-sel="${kind}:${it.id}:fxXferKind" class="inp text-xs font-bold py-1"><option value="adv" ${it.fxXferKind !== 'dis' ? 'selected' : ''}>Vorteil</option><option value="dis" ${it.fxXferKind === 'dis' ? 'selected' : ''}>Nachteil</option></select>
      <select data-pw-sel="${kind}:${it.id}:fxXferScope" class="inp text-xs font-bold py-1"><option value="all" ${!it.fxXferScope||it.fxXferScope==='all'?'selected':''}>Alle Tests</option><option value="hit" ${it.fxXferScope==='hit'?'selected':''}>Trefferwürfe des Ziels</option><option value="attr" ${it.fxXferScope==='attr'?'selected':''}>Attribut</option><option value="skill" ${it.fxXferScope==='skill'?'selected':''}>Fertigkeit</option><option value="vsHit" ${it.fxXferScope==='vsHit'?'selected':''}>Treffer gegen das Ziel</option></select>
      ${it.fxXferScope==='attr'?`<select data-pw-sel="${kind}:${it.id}:fxXferAttr" class="inp text-xs font-bold py-1">${ATTRS.map(a=>`<option value="${a.k}" ${it.fxXferAttr===a.k?'selected':''}>${a.k}</option>`).join('')}</select>`:''}
      ${it.fxXferScope==='skill'?`<select data-pw-sel="${kind}:${it.id}:fxXferSkillId" class="inp text-xs font-bold py-1">${(S.skills||[]).filter(s=>s&&s.name).map(s=>`<option value="${esc(s.id)}" ${it.fxXferSkillId===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select>`:''}
      <label class="flex items-center gap-1 text-xs">Anzahl <input data-pwf="${kind}:${it.id}:fxXferN" type="number" min="1" value="${esc(it.fxXferN || 1)}" class="inp w-16 text-center font-black py-1 text-xs"></label>
    </div>` : ''}
    <p class="text-[10px] t-mut">Erneutes Einsetzen erneuert den Timer, addiert ihn nicht. Phasen- und Zugende zählt die Initiative herunter.</p>
    </div>
  </div>`;
}

export function renderPwFxBadge(it){
  const parts = [];
  const fx = listActiveFx().find(f => f.powerId === it.id && !f.xfer);
  if(fx){
    parts.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-amber-400/60 bg-amber-500/15 text-amber-200 text-[10px] font-black shrink-0">aktiv · ${esc(fxLeftLabel(fx))}<button type="button" data-action="fx-end" data-kind="${esc(fx.kind)}" data-id="${esc(fx.powerId)}" class="btn py-0 px-1.5 text-[10px] font-black border-rose-400/70 text-rose-100">Aktion abbrechen</button></span>`);
  }else if(it.fxDurOn){
    parts.push(`<span class="inline-flex items-center px-1.5 py-0.5 rounded-md border border-amber-400/60 bg-amber-500/15 text-amber-200 text-[10px] font-black shrink-0">Timer: ${esc(durLabel(normDurMode(it.fxDurMode), it.fxDurN))}</span>`);
  }
  const heals = it.fxHealOn ? getActiveHealEffects(it) : [];
  if(heals.length){
    const txt = heals.map(h => `+${h.amt} ${getResLabel(h.res)}`).join(', ');
    parts.push(`<span class="inline-flex items-center px-1.5 py-0.5 rounded-md border border-emerald-400/60 bg-emerald-500/15 text-emerald-200 text-[10px] font-black shrink-0" data-tip="Heilt/stellt beim Einsetzen auf gewähltem Ziel wieder her: ${esc(txt)}">💚 ${esc(txt)}</span>`);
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

export function skillLogName(sk){
  if(!sk) return 'Fertigkeit';
  const grade = SK_RANKS[sk.rank]?.n || '';
  return `„${String(sk.name || '').trim() || 'Unbenannt'}“${grade ? ` → ${grade}` : ''}`;
}



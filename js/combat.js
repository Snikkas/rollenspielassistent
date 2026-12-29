import {
  DEF_HZ
} from './constants.js';
import {
  uid, stamp, esc, toInt, fmtSign
} from './utils.js';
import {
  hooks
} from './ui-hooks.js';
import {
  S, D, UI, CLOUD, DUEL, COMBAT, LIVE_TAB_ID, diceLogs, getWeaponSubtype, isArmorShield, isWeaponBlockable, hasNoPrimaryBlockZone, getShieldBlockZones, normDmgType, getMeleeAttrDmgType, getDmgTypeLabel, dmgTypeLabelToOpt, getSheetMlpDmgTypeList, normDmgPool, expandDmgPools, findStatusDef, getStatusSpecKeys, getStatusSpecStacksForKey, statusSpecMatchesRollIdx, guardStatusOpsNoConflict, getCharCampaignId, getCharOwner, getActiveLiveCampaignId, canManageCampaign, isGlobalGM, isEnemySheet, getEnemyMeta, shouldHideOpponentDetails, toast, triggerNiceEasterEgg, logChron, save, makeWoundEntry, normWoundsList
} from './state.js';
import {
  calcActiveMods, getSheetShields, getWeaponRollMeta, getShieldRollMeta, findPwItem, getPowerActionRollMeta, getZoneArmorModEntries, evalEqStatVal, evalDynamicFormula, getStatusDamageMods, getPowerDamageBonusMods, getArmorTagProtBonus
} from './calc.js';
import {
  getCachedForeignSheet, publishLiveRoll, sendLiveBroadcast, applyCloudResourceDelta, applyCloudStatusOps, isSecretRollActive, isOpenSheetMatching, isEditableOpenSheet, broadcastSheetResources, broadcastSheetStatuses, flushCloudSyncNow
} from './cloud.js';
import {
  getActiveDiceCampaignId, isLobbyNeutralDice, rollW100, renderDice, getEffectiveDiceWeaponId, getEffectiveDiceShieldId, getEffectiveDicePower, doesWeaponApplyToPool
} from './dice.js';
import {
  hasActiveMagazines, getEffectiveWeaponAmmo, getWeaponNextShotInfo, fireWeaponMagazineShot
} from './magazines.js';
import {
  activeDmgParts, buildStatusOfferPayloadEntry, applyStatusFromDeployOrOffer, syncStatusOpsToTarget, sendStatusOffer, handleStatusOfferLiveEvent, renderTimedStatusOptionsHtml, getActiveStatusSpecs, durLabel, rollTargetSaveTest, formatStatusSaveTestShort
} from './fx.js';

function noteOwnDealt(hit, amount) {
  if (!hit || hit.statsNoted) return;
  const n = Math.max(0, toInt(amount, 0));
  if (n <= 0) return;
  hit.statsNoted = true;
  if (isLobbyNeutralDice() || !S.charId) return;
  hooks.noteDamageDealt?.(S.charId, n);
}
function noteTaken(charId, amount) {
  const n = Math.max(0, toInt(amount, 0));
  if (!charId || n <= 0) return;
  hooks.noteDamageTaken?.(charId, n);
}
export const SINGLE_COMBAT_POOLS = ['lp', 'mlp', 'ap', 'map'];
export function normCombatPool(raw){
  const s = String(raw || '').trim().toLowerCase();
  return SINGLE_COMBAT_POOLS.includes(s) ? s : 'lp';
}
export function getCombatPoolMeta(rawPool){
  const k = normCombatPool(rawPool);
  if(k === 'mlp') return { key:'mlp', label:'mLP', icon:'🧠', resKey:'mlpCurrent', isPhysical:false, isMental:true, isStamina:false, noZone:true, zoneFallback:'Geist (mLP)', badgeCls:'bg-indigo-500/25 text-indigo-200 border border-indigo-400/50', pillCls:'bg-indigo-600/85' };
  if(k === 'ap') return { key:'ap', label:'AP', icon:'⚡', resKey:'apCurrent', isPhysical:false, isMental:false, isStamina:true, noZone:true, zoneFallback:'Ausdauer (AP)', overflowPool:'lp', overflowLabel:'LP', overflowResKey:'lpCurrent', badgeCls:'bg-amber-500/25 text-amber-200 border border-amber-400/55', pillCls:'bg-amber-600/85' };
  if(k === 'map') return { key:'map', label:'mAP', icon:'🔷', resKey:'mapCurrent', isPhysical:false, isMental:false, isStamina:true, noZone:true, zoneFallback:'Mentale Ausdauer (mAP)', overflowPool:'mlp', overflowLabel:'mLP', overflowResKey:'mlpCurrent', badgeCls:'bg-sky-500/25 text-sky-200 border border-sky-400/55', pillCls:'bg-sky-600/85' };
  return { key:'lp', label:'LP', icon:'❤️', resKey:'lpCurrent', isPhysical:true, isMental:false, isStamina:false, noZone:false, zoneFallback:'Rumpf', badgeCls:'bg-rose-500/20 text-rose-200 border border-rose-400/45', pillCls:'bg-rose-600/85' };
}
export function calcApMapOverflowPreview(pool, amount, targetSheet){
  const meta = getCombatPoolMeta(pool);
  const amt = Math.max(0, toInt(amount, 0));
  if(!meta.isStamina || amt <= 0) return { active:false, known:false, excess:0, loss:0, cur:null, next:null, overflowPool:meta.overflowPool||'', overflowLabel:meta.overflowLabel||'', curLife:null, nextLife:null };
  if(!targetSheet || !targetSheet.secondary) return { active:true, known:false, excess:0, loss:0, cur:null, next:null, overflowPool:meta.overflowPool, overflowLabel:meta.overflowLabel, curLife:null, nextLife:null };
  const cur = toInt(targetSheet.secondary[meta.resKey], 3);
  const next = Math.max(0, cur - amt);
  const excess = Math.max(0, amt - cur);
  const loss = excess * 2;
  const curLife = toInt(targetSheet.secondary[meta.overflowResKey], 8);
  const nextLife = curLife - loss;
  return { active:true, known:true, excess, loss, cur, next, overflowPool:meta.overflowPool, overflowLabel:meta.overflowLabel, curLife, nextLife };
}
export function formatOverflowSummaryText(overflow){
  if(!overflow) return '';
  const parts = [];
  if(toInt(overflow.lpLoss, 0) > 0) parts.push(`AP-Überlauf (${toInt(overflow.apExcess, 0)}×2): −${toInt(overflow.lpLoss, 0)} LP`);
  if(toInt(overflow.mlpLoss, 0) > 0) parts.push(`mAP-Überlauf (${toInt(overflow.mapExcess, 0)}×2): −${toInt(overflow.mlpLoss, 0)} mLP`);
  return parts.join(' • ');
}

export function getWeaponAllTags(weapon, ammo = null){
  return [
    ...(Array.isArray(weapon?.tags) ? weapon.tags : []),
    ...(Array.isArray(ammo?.tags) ? ammo.tags : [])
  ].filter(t => t && String(t.name || '').trim());
}

export function findTagNumericVal(tags, regex){
  let best = 0;
  (tags || []).forEach(tg => {
    const nm = String(tg?.name || '').trim();
    if(!regex.test(nm)) return;
    let v = 0;
    if(tg.x !== undefined && tg.x !== '' && tg.x !== null){
      v = toInt(tg.x, 0);
    }
    if(!v){
      const m = nm.match(/\(\s*(\d+)\s*\)/);
      if(m) v = toInt(m[1], 0);
    }
    if(!v) v = 1;
    best = Math.max(best, v);
  });
  return best;
}

export function hasTagMatch(tags, regex){
  return (tags || []).some(tg => regex.test(String(tg?.name || '').trim()));
}

export function getWeaponDamageOptions(weapon, ammo = null, M = null, sheet = S){
  const ev = v => evalEqStatVal(v, M, sheet).val;
  const tags = getWeaponAllTags(weapon, ammo);
  const twoHand = weapon?.grip === '2h' || weapon?.hand === 'both';
  const vielseitig = twoHand ? findTagNumericVal(tags, /^vielseitig\b/i) : 0;
  const ammoType = normDmgType(ammo?.dmgType);
  const fromAmmo = Boolean(weapon?.dmgFromAmmo);
  let cut = ev(weapon?.dmgCut) + ev(ammo?.dmgCut);
  let pierce = ev(weapon?.dmgPierce) + ev(ammo?.dmgPierce);
  let impact = ev(weapon?.dmgImpact) + ev(ammo?.dmgImpact);
  if(fromAmmo){
    const base = Math.max(0, ev(weapon?.baseDmg));
    cut = ammoType === 'cut' ? base + ev(ammo?.dmgCut) : ev(ammo?.dmgCut);
    pierce = ammoType === 'pierce' ? base + ev(ammo?.dmgPierce) : ev(ammo?.dmgPierce);
    impact = ammoType === 'impact' ? base + ev(ammo?.dmgImpact) : ev(ammo?.dmgImpact);
  }else if(ammoType === 'cut' || ammoType === 'pierce' || ammoType === 'impact'){
    const moved = ev(weapon?.dmgCut) + ev(weapon?.dmgPierce) + ev(weapon?.dmgImpact);
    cut = ammoType === 'cut' ? moved + ev(ammo?.dmgCut) : ev(ammo?.dmgCut);
    pierce = ammoType === 'pierce' ? moved + ev(ammo?.dmgPierce) : ev(ammo?.dmgPierce);
    impact = ammoType === 'impact' ? moved + ev(ammo?.dmgImpact) : ev(ammo?.dmgImpact);
  }
  pierce += vielseitig;

  const hasWuchtklinge = hasTagMatch(tags, /^wuchtklinge\b/i);
  const hasWuchtpieke = hasTagMatch(tags, /^wuchtpieke\b/i);

  const opts = [
    { key: 'cut', label: 'Schnitt', val: cut, isCombo: false, isCustom: false },
    { key: 'pierce', label: 'Durchstoß', val: pierce, isCombo: false, isCustom: false },
    { key: 'impact', label: 'Einschlag', val: impact, isCombo: false, isCustom: false }
  ];
  if(hasWuchtklinge || (cut > 0 && impact > 0)){
    opts.push({
      key: 'impact_cut',
      label: hasWuchtklinge ? 'Einschlag-Schnitt (Wuchtklinge)' : 'Einschlag-Schnitt',
      shortLabel: 'Einschlag-Schnitt',
      val: Math.max(cut, impact),
      isCombo: true,
      comboKeys: ['impact', 'cut'],
      isCustom: false
    });
  }
  if(hasWuchtpieke || (pierce > 0 && impact > 0)){
    opts.push({
      key: 'impact_pierce',
      label: hasWuchtpieke ? 'Einschlag-Durchstoß (Wuchtpieke)' : 'Einschlag-Durchstoß',
      shortLabel: 'Einschlag-Durchstoß',
      val: Math.max(pierce, impact),
      isCombo: true,
      comboKeys: ['impact', 'pierce'],
      isCustom: false
    });
  }
  const customMap = new Map();
  const addCustom = arr => {
    (Array.isArray(arr) ? arr : []).forEach(c => {
      const lbl = String(c?.label || '').trim();
      if(!lbl) return;
      const low = lbl.toLowerCase();
      const prev = customMap.get(low);
      if(prev){
        prev.val += ev(c?.val);
      }else{
        customMap.set(low, {
          key: `custom:${low}`,
          label: lbl,
          shortLabel: lbl,
          val: ev(c?.val),
          isCombo: false,
          isCustom: true,
          customLabel: lbl
        });
      }
    });
  };
  addCustom(weapon?.customDmg);
  addCustom(ammo?.customDmg);
  customMap.forEach(v => opts.push(v));
  return opts;
}

export function pickDefaultDamageType(opts, tags){
  if(hasTagMatch(tags, /^wuchtklinge\b/i) && opts.some(o => o.key === 'impact_cut')) return 'impact_cut';
  if(hasTagMatch(tags, /^wuchtpieke\b/i) && opts.some(o => o.key === 'impact_pierce')) return 'impact_pierce';
  const stdPos = opts.filter(o => !o.isCombo && !o.isCustom && o.val > 0).sort((a, b) => b.val - a.val);
  if(stdPos.length) return stdPos[0].key;
  const custPos = opts.find(o => o.isCustom && o.val > 0);
  if(custPos) return custPos.key;
  return 'cut';
}

export function resolveDefaultDamageType({ weapon = null, atkShield = null, ammo = null, attrKey = '', opts = [], tags = [] } = {}){
  const isRanged = Boolean(weapon && weapon.wType === 'ranged');
  if(isRanged){
    const ammoType = normDmgType(ammo?.dmgType);
    if(ammoType && opts.some(o => o.key === ammoType)){
      const amNm = String(ammo?.name || '').trim() || 'Munition';
      return { key: ammoType, reason: `🎯 ${amNm} → ${getDmgTypeLabel(ammoType, ammo?.customDmg)}` };
    }
    const wpType = normDmgType(weapon?.dmgType);
    if(wpType && opts.some(o => o.key === wpType)){
      const wpNm = String(weapon?.name || '').trim() || 'Fernkampfwaffe';
      return { key: wpType, reason: `🏹 ${wpNm} → ${getDmgTypeLabel(wpType, weapon?.customDmg)}` };
    }
    const fb = pickDefaultDamageType(opts, tags);
    const fbLbl = opts.find(o => o.key === fb)?.shortLabel || opts.find(o => o.key === fb)?.label || getDmgTypeLabel(fb);
    return { key: fb, reason: `🏹 Auto → ${fbLbl}` };
  }
  if(hasTagMatch(tags, /^wuchtklinge\b/i) && opts.some(o => o.key === 'impact_cut')){
    return { key: 'impact_cut', reason: '⚔️ Wuchtklinge → Einschlag-Schnitt' };
  }
  if(hasTagMatch(tags, /^wuchtpieke\b/i) && opts.some(o => o.key === 'impact_pierce')){
    return { key: 'impact_pierce', reason: '⚔️ Wuchtpieke → Einschlag-Durchstoß' };
  }
  const effAttr = String(attrKey || (atkShield ? getShieldRollMeta(atkShield).attrKey : (weapon ? getWeaponRollMeta(weapon).attrKey : '')) || '').trim().toUpperCase();
  const attrDmg = getMeleeAttrDmgType(effAttr);
  if(attrDmg && opts.some(o => o.key === attrDmg)){
    const icon = atkShield ? '🛡️' : '⚔️';
    return { key: attrDmg, reason: `${icon} Attribut ${effAttr} → ${getDmgTypeLabel(attrDmg)}` };
  }
  const fb = pickDefaultDamageType(opts, tags);
  const fbLbl = opts.find(o => o.key === fb)?.shortLabel || opts.find(o => o.key === fb)?.label || getDmgTypeLabel(fb);
  return { key: fb, reason: fbLbl };
}

export function resolveCombatTargetSheet(charId = COMBAT.targetCharId){
  const id = String(charId || '').trim();
  if(!id) return null;
  if(isOpenSheetMatching(id)) return S;
  return getCachedForeignSheet(id);
}

export function getTargetHitZones(targetSheet){
  if(targetSheet && Array.isArray(targetSheet.hitZones) && targetSheet.hitZones.length){
    return targetSheet.hitZones;
  }
  return DEF_HZ;
}

export function matchHitZoneByRoll(hitZones, roll){
  const r = toInt(roll, 0);
  return (hitZones || []).find(z => {
    const m = String(z?.range || '').match(/\d+/g);
    if(!m) return false;
    const lo = Math.min(+m[0], +(m[1] ?? m[0]));
    const hi = Math.max(+m[0], +(m[1] ?? m[0]));
    return r >= lo && r <= hi;
  }) || null;
}

export function getHitZoneSubZones(zoneObj){
  if(!zoneObj) return [];
  if(Array.isArray(zoneObj.subZones)) return zoneObj.subZones.filter(sz => sz && String(sz.zone || '').trim());
  const znLow = String(zoneObj.zone || '').trim().toLowerCase();
  const defMatch = DEF_HZ.find(d => d.zone.toLowerCase() === znLow);
  return defMatch && Array.isArray(defMatch.subZones) ? defMatch.subZones : [];
}

export function resolveBlockZoneForTarget(blockItem, targetSheet){
  const multiList = (blockItem && isArmorShield(blockItem)) ? getShieldBlockZones(blockItem) : [];
  let raw = String(blockItem?.blockZone || '').trim();
  let blockZoneRoll = null;
  if(multiList.length > 1){
    const idx = Math.floor(Math.random() * multiList.length);
    raw = multiList[idx];
    blockZoneRoll = { roll: idx + 1, total: multiList.length, candidates: [...multiList], picked: raw };
  }else if(multiList.length === 1){
    raw = multiList[0];
  }
  const eff = raw || 'Arm / Hand';
  const hitZones = getTargetHitZones(targetSheet);
  const findZoneCI = name => hitZones.find(z => String(z?.zone || '').trim().toLowerCase() === String(name || '').trim().toLowerCase()) || null;
  const isGenericArmHand = !raw || /^(arm\s*\/\s*hand|arm|hand|schildarm)$/i.test(raw);
  if(isGenericArmHand){
    const preferRight = blockItem && !isArmorShield(blockItem) && blockItem.hand === 'main';
    const armObj = (preferRight ? findZoneCI('Arm rechts') : findZoneCI('Arm links'))
      || (preferRight ? findZoneCI('Arm links') : findZoneCI('Arm rechts'))
      || hitZones.find(z => /\barm\b/i.test(String(z?.zone || '')))
      || null;
    if(armObj){
      const zoneName = String(armObj.zone || '').trim();
      const subZones = getHitZoneSubZones(armObj);
      let subZoneName = '';
      if(/hand/i.test(eff)){
        const handSub = subZones.find(sz => String(sz?.zone || '').trim().toLowerCase() === 'hand');
        if(handSub) subZoneName = String(handSub.zone || '').trim();
      }
      return {
        zoneName,
        subZoneName,
        rawBlockZone: raw,
        blockZoneRoll,
        displayLabel: subZoneName ? `${zoneName} → ${subZoneName}` : zoneName
      };
    }
    return { zoneName: eff, subZoneName: '', rawBlockZone: raw, blockZoneRoll, displayLabel: eff };
  }
  const sepMatch = raw.match(/^([^:→]+?)\s*[:→]\s*(.+)$/);
  if(sepMatch){
    const mainPart = sepMatch[1].trim();
    const subPart = sepMatch[2].trim();
    const mainObj = findZoneCI(mainPart);
    if(mainObj){
      const zoneName = String(mainObj.zone || '').trim();
      const subZones = getHitZoneSubZones(mainObj);
      const subObj = subZones.find(sz => String(sz?.zone || '').trim().toLowerCase() === subPart.toLowerCase());
      const subZoneName = subObj ? String(subObj.zone || '').trim() : subPart;
      return {
        zoneName,
        subZoneName,
        rawBlockZone: raw,
        blockZoneRoll,
        displayLabel: subZoneName ? `${zoneName} → ${subZoneName}` : zoneName
      };
    }
  }
  const exactObj = findZoneCI(raw);
  if(exactObj){
    const zoneName = String(exactObj.zone || '').trim();
    return { zoneName, subZoneName: '', rawBlockZone: raw, blockZoneRoll, displayLabel: zoneName };
  }
  return { zoneName: raw, subZoneName: '', rawBlockZone: raw, blockZoneRoll, displayLabel: raw };
}

export function applyBlockItemZoneToHit(hit, blockItem, targetSheet){
  if(!hit) return;
  if(hasNoPrimaryBlockZone(blockItem)){
    hit.blockZoneUsed = false;
    hit.blockZoneRoll = null;
    hit.blockZoneSource = blockItem
      ? (String(blockItem.name || '').trim() || 'Schild')
      : 'Block';
    if(!hit.zoneName){
      const hitZones = (targetSheet && Array.isArray(targetSheet.hitZones) && targetSheet.hitZones.length)
        ? targetSheet.hitZones
        : DEF_HZ;
      const hzRoll = rollW100();
      if(hzRoll === 69) triggerNiceEasterEgg();
      const hzMatch = matchHitZoneByRoll(hitZones, hzRoll) || hitZones[0];
      hit.zoneName = hzMatch ? String(hzMatch.zone || '').trim() : 'Rumpf';
      hit.lastHzRoll = hzRoll;
      hit.subZoneName = '';
      hit.lastSubHzRoll = null;
      const subZones = getHitZoneSubZones(hzMatch);
      const partialArmors = targetSheet ? getPartialArmorsForMainZone(targetSheet, hit.zoneName, subZones) : [];
      if(partialArmors.length > 0 && subZones.length > 0){
        const subRoll = rollW100();
        if(subRoll === 69) triggerNiceEasterEgg();
        const subHit = matchHitZoneByRoll(subZones, subRoll) || subZones[0];
        hit.lastSubHzRoll = subRoll;
        hit.subZoneName = subHit ? String(subHit.zone || '').trim() : '';
      }
    }
    return;
  }
  const resolved = resolveBlockZoneForTarget(blockItem, targetSheet);
  hit.zoneName = resolved.zoneName;
  hit.subZoneName = resolved.subZoneName;
  hit.lastHzRoll = null;
  hit.lastSubHzRoll = null;
  hit.blockZoneUsed = true;
  hit.blockZoneRoll = resolved.blockZoneRoll || null;
  hit.blockZoneSource = blockItem
    ? (String(blockItem.name || '').trim() || (isArmorShield(blockItem) ? 'Schild' : 'Blockfähige Waffe'))
    : 'Block';
}

export function getPartialArmorsForMainZone(targetSheet, mainZoneName, subZones = []){
  const znLow = String(mainZoneName || '').trim().toLowerCase();
  if(!targetSheet || !znLow) return [];
  const subNamesLow = new Set((subZones || []).map(sz => String(sz?.zone || '').trim().toLowerCase()).filter(Boolean));
  const out = [];
  (targetSheet.armors || []).forEach(ar => {
    if(!ar || ar.equipped === false || isArmorShield(ar)) return;
    const zList = (Array.isArray(ar.zones) ? ar.zones : []).map(z => String(z || '').trim().toLowerCase()).filter(Boolean);
    if(zList.includes(znLow)) return;
    const matchedSubs = [];
    zList.forEach(z => {
      if(z.startsWith(`${znLow}:`)){
        const part = z.slice(znLow.length + 1).trim();
        if(part) matchedSubs.push(part);
      }else if(subNamesLow.has(z)){
        matchedSubs.push(z);
      }
    });
    if(matchedSubs.length){
      out.push({ id: ar.id, name: String(ar.name || '').trim() || 'Rüstung', matchedSubs });
    }
  });
  return out;
}

export function calcArmorPieceProtection(ar, dmgOpt, pool = 'lp', M = null, sheet = S){
  if(!ar) return { grp: 0, spec: 0, specDesc: '', total: 0 };
  const ev = v => evalEqStatVal(v, M, sheet).val;
  if(dmgOpt?.isMulti && Array.isArray(dmgOpt.multiOpts) && dmgOpt.multiOpts.length > 1){
    const subResults = dmgOpt.multiOpts.map(so => calcArmorPieceProtection(ar, so, pool, M, sheet));
    if(pool === 'mlp'){
      const tagB = getArmorTagProtBonus(ar, dmgOpt, 'mlp', sheet);
      const mProt = ev(ar.mentalProt) + tagB.spec;
      return { grp: 0, spec: mProt, specDesc: `mRP ${mProt}${tagB.notes.length ? ` (${tagB.notes.join(', ')})` : ''}`, total: mProt };
    }
    const tagGrp = getArmorTagProtBonus(ar, dmgOpt, 'lp', sheet).grp;
    const grp = ev(ar.grp) + tagGrp;
    const minSpec = Math.min(...subResults.map(r => r.spec));
    const specDesc = `min(${subResults.map(r => r.specDesc).join(', ')})`;
    return { grp, spec: minSpec, specDesc, total: grp + minSpec };
  }
  const tagB = getArmorTagProtBonus(ar, dmgOpt, pool, sheet);
  if(pool === 'mlp'){
    const mProt = ev(ar.mentalProt) + tagB.spec;
    return { grp: 0, spec: mProt, specDesc: `mRP ${mProt}${tagB.notes.length ? ` (${tagB.notes.join(', ')})` : ''}`, total: mProt };
  }
  const grp = ev(ar.grp) + tagB.grp;
  let spec = 0;
  let specDesc = '';
  if(dmgOpt?.key === 'cut'){
    spec = ev(ar.protCut);
    specDesc = `Schnitt ${spec}`;
  }else if(dmgOpt?.key === 'pierce'){
    spec = ev(ar.protPierce);
    specDesc = `Durchstoß ${spec}`;
  }else if(dmgOpt?.key === 'impact'){
    spec = ev(ar.protImpact);
    specDesc = `Einschlag ${spec}`;
  }else if(dmgOpt?.key === 'impact_cut'){
    const pC = ev(ar.protCut), pI = ev(ar.protImpact);
    spec = Math.min(pC, pI);
    specDesc = `min(Einschlag ${pI}, Schnitt ${pC})`;
  }else if(dmgOpt?.key === 'impact_pierce'){
    const pP = ev(ar.protPierce), pI = ev(ar.protImpact);
    spec = Math.min(pP, pI);
    specDesc = `min(Einschlag ${pI}, Durchstoß ${pP})`;
  }else if(dmgOpt?.isCustom){
    const cLow = String(dmgOpt.customLabel || '').trim().toLowerCase();
    spec = (Array.isArray(ar.customProt) ? ar.customProt : [])
      .filter(cp => String(cp?.label || '').trim().toLowerCase() === cLow)
      .reduce((acc, cp) => acc + ev(cp?.val), 0);
    specDesc = `${dmgOpt.customLabel} ${spec}`;
  }
  spec += tagB.spec;
  if(tagB.notes.length){
    specDesc = `${specDesc ? specDesc + ' ' : ''}[${tagB.notes.join(', ')}]`;
  }
  const total = grp + spec;
  return { grp, spec, specDesc, total };
}

export function getTargetZoneArmor(targetSheet, targetM, zoneName, dmgOpt, pool = 'lp', subZoneName = '', subZones = [], blockShield = null, manualArmorMod = COMBAT.armorMod){
  const isMlp = pool === 'mlp';
  const znLow = String(zoneName || '').trim().toLowerCase();
  const subClean = String(subZoneName || '').trim();
  const subLow = subClean.toLowerCase();
  const pieces = [];
  let pieceSum = 0;
  let shieldBlockTotal = 0;
  let shieldBlockName = '';
  if(targetSheet){
    const equipped = (targetSheet.armors || []).filter(ar => ar && ar.equipped !== false && !isArmorShield(ar));
    if(isMlp){
      equipped.forEach(ar => {
        const arName = String(ar.name || '').trim() || 'Rüstung';
        const p = calcArmorPieceProtection(ar, dmgOpt, 'mlp', targetM, targetSheet);
        if(!p.total) return;
        pieceSum += p.total;
        pieces.push({
          id: ar.id,
          name: arName,
          grp: 0,
          spec: p.total,
          specDesc: p.specDesc,
          total: p.total,
          detail: `${arName} (${p.specDesc} = ${p.total})`
        });
      });
    }else if(znLow){
      equipped.forEach(ar => {
        const zList = (Array.isArray(ar.zones) ? ar.zones : [])
          .map(z => String(z || '').trim().toLowerCase())
          .filter(Boolean);
        const coversFull = zList.includes(znLow);
        const coversSub = Boolean(subLow && zList.some(z => z === `${znLow}: ${subLow}` || z === `${znLow}:${subLow}` || z === subLow));
        if(!coversFull && !coversSub) return;
        const arName = String(ar.name || '').trim() || 'Rüstung';
        const matchTag = (!coversFull && coversSub && subClean) ? ` [${subClean}]` : '';
        const p = calcArmorPieceProtection(ar, dmgOpt, 'lp', targetM, targetSheet);
        pieceSum += p.total;
        pieces.push({
          id: ar.id,
          name: `${arName}${matchTag}`,
          grp: p.grp,
          spec: p.spec,
          specDesc: p.specDesc,
          total: p.total,
          matchType: coversFull ? 'full' : 'sub',
          detail: p.grp > 0 ? `${arName}${matchTag} (gRP ${p.grp} + ${p.specDesc} = ${p.total})` : `${arName}${matchTag} (${p.specDesc} = ${p.total})`
        });
      });
      const zMod = getZoneArmorModEntries(targetM, zoneName, subZoneName);
      zMod.entries.forEach((ze, idx) => {
        pieceSum += ze.val;
        pieces.push({
          id: `zm_${idx}`,
          name: `✨ ${ze.srcName} (${ze.srcKind})`,
          grp: 0,
          spec: ze.val,
          specDesc: `gRP (${ze.zones.join(', ')})`,
          total: ze.val,
          isPowerMod: true,
          detail: `${ze.srcName} (${fmtSign(ze.val)} gRP auf ${ze.zones.join(', ')})`
        });
      });
    }
  }
  if(!isMlp && blockShield && isArmorShield(blockShield)){
    const sp = calcArmorPieceProtection(blockShield, dmgOpt, 'lp', targetM, targetSheet);
    shieldBlockName = String(blockShield.name || '').trim() || 'Schild';
    shieldBlockTotal = sp.total;
    pieceSum += sp.total;
    pieces.push({
      id: blockShield.id,
      name: `🛡️ Schild (Block): ${shieldBlockName}`,
      grp: sp.grp,
      spec: sp.spec,
      specDesc: sp.specDesc,
      total: sp.total,
      isShieldBlock: true,
      detail: sp.grp > 0
        ? `Schild ${shieldBlockName} (gRP ${sp.grp} + ${sp.specDesc} = ${sp.total})`
        : `Schild ${shieldBlockName} (${sp.specDesc} = ${sp.total})`
    });
  }
  const globalMod = isMlp ? toInt(targetM?.mentalArmor, 0) : toInt(targetM?.armor, 0);
  const manualMod = toInt(manualArmorMod, 0);
  const total = Math.max(0, pieceSum + globalMod + manualMod);
  const detailParts = pieces.map(p => p.detail);
  if(globalMod) detailParts.push(`${isMlp ? 'Effekte (mRP)' : 'Effekte (gRP Überall)'} ${fmtSign(globalMod)}`);
  if(manualMod) detailParts.push(`Mod ${fmtSign(manualMod)}`);
  const fullZoneLbl = isMlp ? 'Geist (mLP)' : (subClean ? `${zoneName} → ${subClean}` : zoneName);
  return {
    isMental: isMlp,
    pieces,
    pieceSum,
    shieldBlockTotal,
    shieldBlockName,
    globalMod,
    manualMod,
    total,
    detailText: detailParts.length ? detailParts.join(' • ') : (targetSheet ? (isMlp ? 'Keine mentale Rüstung (0)' : `Keine Rüstung auf ${fullZoneLbl || 'dieser Zone'} (0)`) : 'Kein Zielbogen (0)')
  };
}

export function evaluateThresholds(targetSheet, targetM, finalDmg, pool = 'lp'){
  const thObj = targetSheet?.thresholds || { woundLight: 4, woundMedium: 7, woundHeavy: 10, traumaLight: 4, traumaMedium: 7, traumaHeavy: 10 };
  const isMlp = pool === 'mlp';
  const light = Math.max(1, toInt(isMlp ? thObj.traumaLight : thObj.woundLight, 4) + toInt(isMlp ? targetM?.traumaLight : targetM?.woundLight, 0));
  const medium = Math.max(1, toInt(isMlp ? thObj.traumaMedium : thObj.woundMedium, 7) + toInt(isMlp ? targetM?.traumaMedium : targetM?.woundMedium, 0));
  const heavy = Math.max(1, toInt(isMlp ? thObj.traumaHeavy : thObj.woundHeavy, 10) + toInt(isMlp ? targetM?.traumaHeavy : targetM?.woundHeavy, 0));
  const kindWord = isMlp ? 'Trauma' : 'Verwundung';
  let level = 'none', label = '', thresholdVal = 0;
  if(finalDmg >= heavy){
    level = 'heavy';
    label = isMlp ? `🔴 Schweres ${kindWord} (≥ ${heavy})` : `🔴 Schwere ${kindWord} (≥ ${heavy})`;
    thresholdVal = heavy;
  }else if(finalDmg >= medium){
    level = 'medium';
    label = isMlp ? `🟠 Mittleres ${kindWord} (≥ ${medium})` : `🟠 Mittlere ${kindWord} (≥ ${medium})`;
    thresholdVal = medium;
  }else if(finalDmg >= light){
    level = 'light';
    label = isMlp ? `🟡 Leichtes ${kindWord} (≥ ${light})` : `🟡 Leichte ${kindWord} (≥ ${light})`;
    thresholdVal = light;
  }
  return { level, label, thresholdVal, light, medium, heavy, kindWord };
}

export function buildWoundEntryFromDamage({ pool = 'lp', thresholdLevel = 'none', dmgType = '', location = '', source = '', dmgAmount = 0 } = {}){
  if(pool !== 'lp' && pool !== 'mlp') return null;
  if(!['light', 'medium', 'heavy'].includes(thresholdLevel)) return null;
  const cleanDmgType = String(dmgType || '').replace(/\s*★\s*Krit\b/gi, '').trim();
  const rawLoc = String(location || '').trim();
  const loc = (pool === 'mlp' && (/^Mentale?\b/i.test(rawLoc) || /Keine Trefferzone/i.test(rawLoc) || rawLoc === '—')) ? '' : rawLoc;
  return makeWoundEntry({
    kind: pool === 'mlp' ? 'trauma' : 'wound',
    severity: thresholdLevel,
    dmgType: cleanDmgType,
    location: loc,
    source: String(source || '').trim(),
    dmgAmount: Math.max(0, toInt(dmgAmount, 0)),
    note: '',
    auto: true,
    ts: stamp()
  });
}

function buildWoundSummaryLabel(w){
  if(!w) return '';
  const isT = w.kind === 'trauma';
  const sevMap = isT
    ? { light: 'Leichtes Trauma', medium: 'Mittleres Trauma', heavy: 'Schweres Trauma' }
    : { light: 'Leichte Verwundung', medium: 'Mittlere Verwundung', heavy: 'Schwere Verwundung' };
  const base = sevMap[w.severity] || (isT ? 'Trauma' : 'Verwundung');
  const details = [w.dmgType, w.location].filter(Boolean).join(' • ');
  return `${isT ? '🧠' : '🩸'} ${base}${details ? ` (${details})` : ''}`;
}

export function getCombatHits(){
  if(Array.isArray(COMBAT.hits) && COMBAT.hits.length) return COMBAT.hits;
  return [];
}

export function getCombatHit(hitIdx = 0){
  const hits = getCombatHits();
  if(!hits.length) return COMBAT;
  const idx = Math.max(0, Math.min(hits.length - 1, toInt(hitIdx, 0)));
  return hits[idx];
}

export function syncLegacyCombatFields(){
  const h0 = (Array.isArray(COMBAT.hits) && COMBAT.hits.length) ? COMBAT.hits[0] : null;
  if(!h0) return;
  COMBAT.isCrit = Boolean(h0.isCrit);
  COMBAT.eg = toInt(h0.eg, 0);
  COMBAT.egMult = toInt(h0.egMult, 1);
  COMBAT.baseEg = toInt(h0.baseEg, 0);
  COMBAT.isBlocked = Boolean(h0.isBlocked);
  COMBAT.blockItemRed = Boolean(h0.blockItemRed);
  COMBAT.blockShieldId = String(h0.blockShieldId || '');
  COMBAT.blockShieldName = String(h0.blockShieldName || '');
  COMBAT.dmgType = h0.dmgType || 'cut';
  COMBAT.dmgTypeReason = h0.dmgTypeReason || '';
  COMBAT.pool = normCombatPool(h0.pool);
  COMBAT.zoneName = h0.zoneName || '';
  COMBAT.subZoneName = h0.subZoneName || '';
  COMBAT.lastHzRoll = h0.lastHzRoll ?? null;
  COMBAT.lastSubHzRoll = h0.lastSubHzRoll ?? null;
  COMBAT.dmgMod = toInt(h0.dmgMod, 0);
  COMBAT.armorMod = toInt(h0.armorMod, 0);
  COMBAT.posted = Boolean(h0.posted);
  COMBAT.offerId = String(h0.offerId || '');
  COMBAT.offerStatus = String(h0.offerStatus || '');
  COMBAT.offerNote = String(h0.offerNote || '');
  COMBAT.directApplying = Boolean(h0.directApplying);
  COMBAT.directAppliedNote = String(h0.directAppliedNote || '');
  COMBAT.ammoSpent = Boolean(h0.ammoSpent);
}

export function mutateCombatHit(hitIdx, mutatorFn, { resetCombined = true } = {}){
  const hit = getCombatHit(hitIdx);
  if(!hit || typeof mutatorFn !== 'function') return;
  mutatorFn(hit);
  if(resetCombined){
    COMBAT.combinedPosted = false;
    COMBAT.combinedOfferStatus = '';
    COMBAT.combinedOfferNote = '';
    COMBAT.combinedDirectAppliedNote = '';
  }
  syncLegacyCombatFields();
}

export function getCombatDamageOptions({ powerMeta = null, weapon = null, atkShield = null, ammo = null, attrKey = '', tags = [], pool = 'lp', extraSelectedKey = '', extraSelectedKeys = [] } = {}){
  const atkItem = weapon || atkShield;
  const pNorm = normCombatPool(pool);
  let opts = [];
  if(pNorm === 'ap' || pNorm === 'map'){
    opts = [
      pNorm === 'ap'
        ? { key: 'stamina_ap', label: 'AP-Entzug / Ausdauer', shortLabel: 'AP-Entzug', val: 0, isCombo: false, isCustom: false }
        : { key: 'stamina_map', label: 'mAP-Entzug / Mentale Ausdauer', shortLabel: 'mAP-Entzug', val: 0, isCombo: false, isCustom: false }
    ];
  }else if(pNorm === 'mlp'){
    const mlpBase = getSheetMlpDmgTypeList(S);
    const addOpt = (rawLbl, val = 0, fromPower = false) => {
      const opt = dmgTypeLabelToOpt(rawLbl, val);
      const idx = opts.findIndex(o => o.key === opt.key);
      if(idx >= 0){
        if(fromPower) opts[idx] = { ...opts[idx], fromPower: true };
        if(val && !opts[idx].val) opts[idx] = { ...opts[idx], val };
      }else{
        opts.push({ ...opt, fromPower });
      }
    };
    if(powerMeta && powerMeta.dealsEgDmg && powerMeta.replaceDmgTypeMlp && Array.isArray(powerMeta.dmgTypesMlp)){
      powerMeta.dmgTypesMlp.forEach(dt => addOpt(dt, 0, true));
    }
    if(weapon && Array.isArray(weapon.dmgTypesMlp)){
      weapon.dmgTypesMlp.forEach(dt => addOpt(dt, 0, false));
    }
    mlpBase.forEach(dt => addOpt(dt, 0, false));
    if(atkItem && Array.isArray(atkItem.customDmg)){
      const atkM = calcActiveMods(S);
      atkItem.customDmg.forEach(cv => {
        const lbl = String(cv?.label || '').trim();
        if(lbl) addOpt(lbl, evalEqStatVal(cv?.val, atkM, S).val, false);
      });
    }
  }else{
    opts = getWeaponDamageOptions(atkItem, ammo, calcActiveMods(S), S);
    const pwLpTypes = (powerMeta && powerMeta.dealsEgDmg && powerMeta.replaceDmgType)
      ? (Array.isArray(powerMeta.dmgTypes) && powerMeta.dmgTypes.length ? powerMeta.dmgTypes : (powerMeta.dmgType ? [powerMeta.dmgType] : []))
      : [];
    if(pwLpTypes.length){
      let carryVal = 0;
      if(atkItem){
        const baseRes = resolveDefaultDamageType({ weapon, atkShield, ammo, attrKey, opts, tags });
        const baseOpt = opts.find(o => o.key === baseRes.key);
        carryVal = baseOpt ? toInt(baseOpt.val, 0) : 0;
      }
      [...pwLpTypes].reverse().forEach(dt => {
        const repOpt = dmgTypeLabelToOpt(dt, 0);
        const existingIdx = opts.findIndex(o => o.key === repOpt.key);
        if(existingIdx >= 0){
          opts[existingIdx] = { ...opts[existingIdx], fromPower: true };
        }else{
          opts.unshift({ ...repOpt, val: carryVal, fromPower: true });
        }
      });
    }
  }
  const allExtra = [
    ...(Array.isArray(extraSelectedKeys) ? extraSelectedKeys : []),
    ...(extraSelectedKey ? [extraSelectedKey] : [])
  ].map(k => String(k || '').trim()).filter(Boolean);
  allExtra.forEach(cleanExtra => {
    if(!opts.some(o => o.key === cleanExtra)){
      const dynOpt = dmgTypeLabelToOpt(cleanExtra, 0);
      if(dynOpt && dynOpt.key === cleanExtra){
        opts.push(dynOpt);
      }
    }
  });
  return opts;
}

export function buildEffectiveCombatDmgOpt(hit, opts){
  const rawList = Array.isArray(hit?.dmgTypes) && hit.dmgTypes.length
    ? hit.dmgTypes
    : (hit?.dmgType ? [hit.dmgType] : []);
  const matched = [];
  const seen = new Set();
  rawList.forEach(k => {
    const clean = String(k || '').trim();
    if(!clean || seen.has(clean)) return;
    const found = opts.find(o => o.key === clean);
    if(found){
      seen.add(clean);
      matched.push(found);
    }
  });
  if(!matched.length){
    const fallback = opts[0] || { key: 'cut', label: 'Schnitt', shortLabel: 'Schnitt', val: 0 };
    return { selOpt: fallback, selectedKeys: [fallback.key] };
  }
  if(matched.length === 1){
    return { selOpt: matched[0], selectedKeys: [matched[0].key] };
  }
  const combinedLabel = matched.map(m => m.shortLabel || m.label).join(' + ');
  const combinedVal = Math.max(...matched.map(m => toInt(m.val, 0)));
  return {
    selOpt: {
      key: matched.map(m => m.key).join('+'),
      label: combinedLabel,
      shortLabel: combinedLabel,
      val: combinedVal,
      isMulti: true,
      multiOpts: matched,
      isCombo: true,
      isCustom: matched.some(m => m.isCustom)
    },
    selectedKeys: matched.map(m => m.key)
  };
}

export function calculateCombatDamage(hitOrIdx = 0){
  const hit = (hitOrIdx && typeof hitOrIdx === 'object') ? hitOrIdx : getCombatHit(hitOrIdx);
  const isLob = isLobbyNeutralDice();
  const pool = normCombatPool(hit.pool);
  const poolMeta = getCombatPoolMeta(pool);
  const isMlp = poolMeta.isMental;
  const isStamina = poolMeta.isStamina;
  const noZone = poolMeta.noZone;
  const activePower = (!isLob && COMBAT.powerId) ? findPwItem(COMBAT.powerKind || 'power', COMBAT.powerId) : null;
  const pwRollIdx = Math.max(0, toInt(COMBAT.powerRollIdx, 0));
  const rawPowerMeta = activePower ? getPowerActionRollMeta(activePower, null, S, pwRollIdx) : null;
  const powerMeta = (rawPowerMeta && rawPowerMeta.enabled && rawPowerMeta.dealsEgDmg) ? rawPowerMeta : null;
  const allowWeapon = !powerMeta || powerMeta.useWeapon;
  const hitWeaponId = (hit.weaponId !== undefined && hit.weaponId !== null) ? hit.weaponId : COMBAT.weaponId;
  const hitShieldId = (hit.shieldId !== undefined && hit.shieldId !== null) ? hit.shieldId : COMBAT.shieldId;
  const hitAmmoId = (hit.ammoId !== undefined && hit.ammoId !== null) ? hit.ammoId : COMBAT.ammoId;
  const hitAttrKey = (hit.attrKey !== undefined && hit.attrKey !== null && hit.attrKey !== '') ? hit.attrKey : COMBAT.attrKey;
  const rawWeapon = (!isLob && allowWeapon && hitWeaponId) ? (S.weapons || []).find(w => w.id === hitWeaponId) : null;
  const rawShield = (!isLob && allowWeapon && !rawWeapon && hitShieldId) ? (S.armors || []).find(a => a.id === hitShieldId && isArmorShield(a)) : null;
  const rawAtkItem = rawWeapon || rawShield;
  const weaponApplies = rawAtkItem ? doesWeaponApplyToPool(rawAtkItem, pool, 'Trefferwurf') : false;
  const weapon = (rawWeapon && weaponApplies) ? rawWeapon : null;
  const atkShield = (rawShield && weaponApplies) ? rawShield : null;
  const atkItem = weapon || atkShield;
  const ammo = (!isLob && weapon && weapon.wType === 'ranged')
    ? (hitAmmoId ? (S.ammos || []).find(a => a.id === hitAmmoId) : getEffectiveWeaponAmmo(weapon, S))
    : null;
  const tags = getWeaponAllTags(atkItem, ammo);
  const opts = getCombatDamageOptions({ powerMeta, weapon, atkShield, ammo, attrKey: hitAttrKey, tags, pool, extraSelectedKey: hit.dmgType, extraSelectedKeys: hit.dmgTypes });
  const { selOpt, selectedKeys } = buildEffectiveCombatDmgOpt(hit, opts);

  const targetSheet = resolveCombatTargetSheet(COMBAT.targetCharId);
  const targetM = targetSheet ? calcActiveMods(targetSheet) : null;
  const hitZones = getTargetHitZones(targetSheet);
  const rawZone = noZone ? '' : String(hit.zoneName || '').trim();
  const matchedZoneObj = (!noZone && rawZone)
    ? hitZones.find(z => String(z.zone || '').trim().toLowerCase() === rawZone.toLowerCase()) || null
    : null;
  const zoneObj = noZone ? null : (matchedZoneObj || (!rawZone ? (hitZones[1] || hitZones[0] || null) : null));
  const zoneName = noZone ? '' : (zoneObj ? String(zoneObj.zone || '').trim() : (rawZone || 'Rumpf'));
  const subZones = noZone ? [] : getHitZoneSubZones(zoneObj);
  const rawSub = noZone ? '' : String(hit.subZoneName || '').trim();
  const subZoneMatch = rawSub ? subZones.find(sz => String(sz.zone || '').trim().toLowerCase() === rawSub.toLowerCase()) : null;
  const subZoneName = noZone ? '' : (subZoneMatch ? String(subZoneMatch.zone || '').trim() : (zoneObj ? '' : rawSub));
  const fullZoneName = noZone ? poolMeta.zoneFallback : (subZoneName ? `${zoneName} → ${subZoneName}` : zoneName);
  const partialArmors = (!noZone && targetSheet) ? getPartialArmorsForMainZone(targetSheet, zoneName, subZones) : [];
  const targetShields = targetSheet ? getSheetShields(targetSheet) : [];
  const blockShield = (!noZone && hit.isBlocked && hit.blockShieldId && targetSheet)
    ? (targetSheet.armors || []).find(a => a && a.id === hit.blockShieldId && isArmorShield(a)) || null
    : null;

  const eg = Math.max(0, toInt(hit.eg, 0));
  const isFixedDmg = Boolean(powerMeta && powerMeta.dmgMode === 'fixed');
  const isCrit = !isFixedDmg && (Boolean(hit.isCrit) || (!noZone && !hit.isBlocked && /^kopf\b/i.test(zoneName) && (()=>{ const r=toInt(hit.rollVal,0); if(r===100||r<1) return false; const ed=r%10; return ed===1||ed===2||ed===3; })()));
  const headCrit = !noZone && isCrit && !hit.isCrit && !hit.isBlocked;
  const critBonus = (isCrit && !isStamina) ? 2 : 0;
  const atkMods = isLob ? null : calcActiveMods(S);
  const weaponExtraBonus = atkItem
    ? (isMlp ? evalEqStatVal(atkItem.dmgMlpBonus, atkMods, S).val
      : pool === 'ap' ? evalEqStatVal(atkItem.dmgApBonus, atkMods, S).val
      : pool === 'map' ? evalEqStatVal(atkItem.dmgMapBonus, atkMods, S).val
      : 0)
    : 0;
  const weaponDmg = toInt(selOpt.val, 0) + weaponExtraBonus;
  const powerDmgBonus = powerMeta
    ? toInt(isMlp ? powerMeta.dmgBonusMlpVal : pool === 'ap' ? powerMeta.dmgBonusApVal : pool === 'map' ? powerMeta.dmgBonusMapVal : powerMeta.dmgBonusVal, 0)
    : 0;
  const fxParts = isLob ? [] : activeDmgParts(S);
  const fxDmgBonus = isStamina ? 0 : fxParts.reduce((s, p) => s + p.val, 0);
  const verheerendX = isStamina ? 0 : findTagNumericVal(tags, /^verheerend\b/i);
  const verheerendBonus = (verheerendX > 0 && eg >= 5) ? verheerendX : 0;
  const mehrfachschussX = isStamina ? 0 : findTagNumericVal(tags, /^mehrfachschuss\b/i);
  const mehrfachschussBonus = (mehrfachschussX > 0 && eg >= mehrfachschussX) ? Math.floor(eg / mehrfachschussX) : 0;
  const durchschlagX = isStamina ? 0 : findTagNumericVal(tags, /^durchschlag\b/i);
  const nichtParierbar = hasTagMatch(tags, /^nicht\s+parierbar\b/i);
  const dmgMod = toInt(hit.dmgMod, 0);
  const dmgTypeLblFull = String(selOpt.customLabel || selOpt.label || '').trim();
  const atkSub = isMlp ? 'all' : (() => {
    if(weapon) return weapon.wType === 'ranged' ? 'ranged' : 'melee';
    if(atkShield) return 'melee';
    const ctxTxt = `${String(COMBAT.skillName || '')} ${String(powerMeta?.skillName || '')} ${(activePower?.tags || []).join(' ')} ${String(activePower?.name || '')}`.toLowerCase();
    if(/\b(?:fernkampf|bogen|armbrust|schuss|werfen|wurf|projektil|pistole|gewehr)\b/i.test(ctxTxt)) return 'ranged';
    if(/\b(?:nahkampf|waffenlos|faust|tritt|klinge|hieb|stich|schlag)\b/i.test(ctxTxt)) return 'melee';
    return 'all';
  })();
  const pwDmgOut = (isLob || isStamina) ? { total: 0, items: [] } : getPowerDamageBonusMods(pool, atkSub, dmgTypeLblFull, S, atkMods);
  const statusDmgOut = isLob ? { total: 0, items: [] } : getStatusDamageMods('outgoing', pool, dmgTypeLblFull, S, atkMods);
  const statusDmgIn = targetSheet ? getStatusDamageMods('incoming', pool, dmgTypeLblFull, targetSheet, targetM) : { total: 0, items: [] };
  const hasLightningDmg = (!noZone) && (/\bblitz\b/i.test(String(selOpt.label || '')) || /\bblitz\b/i.test(String(selOpt.customLabel || '')));
  const nassLightningBonus = (hasLightningDmg && Boolean(targetSheet?.statusEffects?.nass?.active)) ? 1 : 0;
  const baseEgPart = isFixedDmg ? 0 : eg;
  const rawDmg = Math.max(0, baseEgPart + critBonus + weaponDmg + powerDmgBonus + pwDmgOut.total + fxDmgBonus + statusDmgOut.total + verheerendBonus + mehrfachschussBonus + nassLightningBonus + dmgMod);

  const blockRed = (!noZone && hit.isBlocked && !blockShield && hit.blockItemRed) ? 2 : 0;
  const afterBlock = Math.max(0, rawDmg - blockRed);
  const itemBlocks = Boolean(!noZone && hit.isBlocked && (blockShield || blockRed));
  let armor;
  if(isStamina){
    const manMod = toInt(hit.armorMod, 0);
    armor = {
      isMental: false,
      isStamina: true,
      pieces: [],
      pieceSum: 0,
      shieldBlockTotal: 0,
      shieldBlockName: '',
      globalMod: 0,
      manualMod: manMod,
      total: Math.max(0, manMod),
      detailText: manMod ? `Manuelle Reduktion ${fmtSign(manMod)}` : `Keine Rüstung gegen ${poolMeta.label}-Verlust (0)`
    };
  }else{
    armor = getTargetZoneArmor(targetSheet, targetM, zoneName, selOpt, pool, subZoneName, subZones, blockShield, hit.armorMod);
    if(itemBlocks && armor.globalMod){
      armor.total = Math.max(0, armor.total - armor.globalMod);
      armor.globalMod = 0;
      armor.standardSkipped = true;
    }else if(!noZone && hit.isBlocked && armor.globalMod){
      armor.standardBlock = true;
    }
  }
  const afterArmor = Math.max(0, afterBlock - armor.total);
  const afterStatusIn = rawDmg > 0 ? Math.max(0, afterArmor + statusDmgIn.total) : 0;

  const durchschlagApplied = Boolean(!noZone && hit.isBlocked && durchschlagX > 0 && afterStatusIn === 0);
  const uncappedDmg = durchschlagApplied ? durchschlagX : afterStatusIn;
  const threshold = isStamina
    ? { level: 'none', label: '', thresholdVal: 0, light: 4, medium: 7, heavy: 10, kindWord: '' }
    : evaluateThresholds(targetSheet, targetM, uncappedDmg, pool);
  const maxDmgCap = isStamina ? 9999 : Math.max(1, toInt(threshold.heavy, 10));
  const dmgCapped = !isStamina && uncappedDmg > maxDmgCap;
  const finalDmg = dmgCapped ? maxDmgCap : uncappedDmg;
  const applyApOverflow = isStamina && hit.applyApOverflow !== false;
  const overflow = applyApOverflow ? calcApMapOverflowPreview(pool, finalDmg, targetSheet) : { active: false, known: false, excess: 0, loss: 0, cur: null, next: null, overflowPool: poolMeta.overflowPool || '', overflowLabel: poolMeta.overflowLabel || '', curLife: null, nextLife: null };

  const parts = [];
  if(!isFixedDmg) parts.push(`${eg} EG`);
  if(critBonus) parts.push(headCrit ? `+ ${critBonus} Krit (Kopf)` : `+ ${critBonus} Krit`);
  if(weaponDmg) parts.push(`${parts.length ? '+ ' : ''}${weaponDmg} ${atkShield ? 'Schild' : `Waffe${ammo ? '/Mun.' : ''}`}`);
  if(powerDmgBonus) parts.push(`${parts.length ? (powerDmgBonus > 0 ? '+ ' : '− ') : (powerDmgBonus < 0 ? '−' : '')}${Math.abs(powerDmgBonus)} ${String(activePower?.name || '').trim() || (COMBAT.powerKind === 'augment' ? 'Augment' : 'Kraft')}`);
  if(!isStamina) fxParts.forEach(p => { if(!isLob && p.val) parts.push(`${parts.length ? '+ ' : ''}${p.val} ${p.name}`); });
  pwDmgOut.items.forEach(pd => { if(pd.val) parts.push(`${pd.val > 0 ? (parts.length ? '+ ' : '') : '− '}${Math.abs(pd.val)} ${pd.srcName}`); });
  statusDmgOut.items.forEach(st => { if(st.val) parts.push(`${st.val > 0 ? (parts.length ? '+ ' : '') : '− '}${Math.abs(st.val)} ${st.srcName}`); });

  if(verheerendBonus) parts.push(`+ ${verheerendBonus} Verheerend`);
  if(mehrfachschussBonus) parts.push(`+ ${mehrfachschussBonus} Mehrfachschuss (${mehrfachschussX})`);
  if(nassLightningBonus) parts.push(`+ ${nassLightningBonus} Nass (Blitz)`);
  if(dmgMod) parts.push(`${dmgMod > 0 ? (parts.length ? '+ ' : '') : '− '}${Math.abs(dmgMod)} Mod`);
  if(!parts.length) parts.push('0');
  if(blockRed) parts.push(`− ${blockRed} Block`);
  if(armor.total){
    const armorBaseLbl = isStamina ? 'Reduktion' : (pool === 'mlp' ? 'Ment. Rüstung' : 'Rüstung');
    if(armor.shieldBlockTotal > 0){
      const baseArmor = Math.max(0, armor.total - armor.shieldBlockTotal);
      parts.push(baseArmor > 0
        ? `− ${armor.total} ${armorBaseLbl} (${baseArmor} + ${armor.shieldBlockTotal} Schild)`
        : `− ${armor.total} Schild-Rüstung`);
    }else{
      parts.push(`− ${armor.total} ${armor.standardBlock ? 'Standard-Blockreduktion' : armorBaseLbl}`);
    }
  }
  statusDmgIn.items.forEach(st => {
    if(st.val) parts.push(`${st.val < 0 ? '− ' : '+ '}${Math.abs(st.val)} ${st.srcName}`);
  });
  const poolLbl = poolMeta.label;
  let formula = `${parts.join(' ')} = ${afterStatusIn} ${poolLbl}`;
  if(durchschlagApplied){
    formula += ` → Durchschlag (${durchschlagX}) = ${uncappedDmg} ${poolLbl}`;
  }
  if(dmgCapped){
    formula += ` → max. ${maxDmgCap} ${poolLbl} (Schwelle)`;
  }
  if(overflow.active && overflow.known && overflow.loss > 0){
    formula += ` • ⚠️ Überlauf (${overflow.excess}×2) → −${overflow.loss} ${overflow.overflowLabel}`;
  }

  const baseWeaponName = atkShield
    ? `🛡️ ${String(atkShield.name || '').trim() || 'Schild'}`
    : (weapon
      ? (String(weapon.name || '').trim() || getWeaponSubtype(weapon.wType).label)
      : '');
  const powerDisplayName = activePower
    ? `✨ ${String(activePower.name || '').trim() || (COMBAT.powerKind === 'augment' ? 'Augment' : 'Kraft')}`
    : '';
  const weaponName = powerDisplayName
    ? (baseWeaponName ? `${powerDisplayName} + ${baseWeaponName}` : powerDisplayName)
    : (baseWeaponName || (isStamina ? `${poolMeta.icon} ${poolMeta.label}-Effekt / Angriff` : (pool === 'mlp' ? 'Mentaler Angriff / ohne Waffe' : 'Waffenlos / Angriff')));
  const ammoName = ammo ? (String(ammo.name || '').trim() || 'Munition') : '';
  const targetName = targetSheet ? (String(targetSheet.profile?.name || '').trim() || COMBAT.targetName || 'Ziel') : (COMBAT.targetName || '');

  return {
    hit,
    activePower,
    powerMeta,
    powerDmgBonus,
    pwDmgOut,
    isFixedDmg,
    fxDmgBonus,
    fxParts,
    rawWeapon,
    rawShield,
    weaponApplies,
    weapon,
    atkShield,
    ammo,
    weaponName,
    ammoName,
    tags,
    opts,
    selOpt,
    selectedKeys,
    targetSheet,
    targetM,
    targetName,
    targetShields,
    blockShield,
    hitZones,
    zoneObj,
    zoneName,
    subZones,
    subZoneName,
    fullZoneName,
    partialArmors,
    eg,
    isCrit,
    headCrit,
    critBonus,
    weaponDmg,
    verheerendX,
    verheerendBonus,
    mehrfachschussX,
    mehrfachschussBonus,
    durchschlagX,
    nichtParierbar,
    dmgMod,
    rawDmg,
    blockRed,
    afterBlock,
    armor,
    afterArmor,
    durchschlagApplied,
    uncappedDmg,
    maxDmgCap,
    dmgCapped,
    finalDmg,
    pool,
    poolMeta,
    poolLbl,
    applyApOverflow,
    overflow,
    threshold,
    formula
  };
}

export function resetCombatState(){
  COMBAT.active = false;
  COMBAT.collapsed = false;
  COMBAT.hitOk = false;
  COMBAT.blockPrompt = false;
  COMBAT.blockPromptReason = '';
  COMBAT.isCrit = false;
  COMBAT.eg = 0;
  COMBAT.egMult = 1;
  COMBAT.baseEg = 0;
  COMBAT.isBlocked = false;
  COMBAT.blockItemRed = false;
  COMBAT.blockShieldId = '';
  COMBAT.blockShieldName = '';
  COMBAT.weaponId = null;
  COMBAT.shieldId = null;
  COMBAT.ammoId = null;
  COMBAT.powerKind = null;
  COMBAT.powerId = null;
  COMBAT.attrKey = '';
  COMBAT.attackerName = '';
  COMBAT.targetCharId = '';
  COMBAT.targetName = '';
  COMBAT.dmgType = 'cut';
  COMBAT.dmgTypeReason = '';
  COMBAT.pool = 'lp';
  COMBAT.zoneName = '';
  COMBAT.subZoneName = '';
  COMBAT.lastHzRoll = null;
  COMBAT.lastSubHzRoll = null;
  COMBAT.dmgMod = 0;
  COMBAT.armorMod = 0;
  COMBAT.posted = false;
  COMBAT.offerId = '';
  COMBAT.offerStatus = '';
  COMBAT.offerNote = '';
  COMBAT.directApplying = false;
  COMBAT.directAppliedNote = '';
  COMBAT.ammoSpent = false;
  COMBAT.hits = [];
  COMBAT.combinedPosted = false;
  COMBAT.combinedOfferId = '';
  COMBAT.combinedOfferStatus = '';
  COMBAT.combinedOfferNote = '';
  COMBAT.combinedDirectApplying = false;
  COMBAT.combinedDirectAppliedNote = '';
}

export function initCombatFromRoll({ T, res, isManualBlocked = false, isAtkBlk20 = false, attackerName = '', skipAutoStatusSync = false }){
  const manualBlk = Boolean(isManualBlocked || isAtkBlk20);
  const isLob = isLobbyNeutralDice();
  const effPw = isLob ? null : getEffectiveDicePower();
  const powerDealsDmg = Boolean(effPw?.meta?.dealsEgDmg);
  const curPwRollIdx = effPw ? effPw.rollIdx : -1;
  const pwSpecs = effPw ? getActiveStatusSpecs(effPw.item).filter(sp => statusSpecMatchesRollIdx(sp, curPwRollIdx)) : [];
  const powerHasTargetStatus = pwSpecs.some(sp => sp && sp.target !== 'self' && sp.triggerWhen !== 'manual');
  const isWeaponHit = Boolean(manualBlk || D.wRollCat === 'Trefferwurf' || powerDealsDmg);
  const isStatusOnlyHit = Boolean(!isWeaponHit && powerHasTargetStatus);

  // Always apply self on_hit / on_crit status specs when the test succeeds!
  const anyHitOk = Boolean(manualBlk || (Array.isArray(res) && res.some(x => x && x.ok)));
  const anyHitCrit = Boolean(Array.isArray(res) && res.some(x => x && x.ok && x.crit));
  if(!isLob && effPw && anyHitOk && (D.autoSpendPwCost !== false || D.pwCostAlreadySpent)){
    const selfTrigSpecs = pwSpecs.filter(sp => sp && sp.target === 'self' && sp.mode === 'fixed' && (sp.triggerWhen === 'on_hit' || (sp.triggerWhen === 'on_crit' && anyHitCrit)));
    if(selfTrigSpecs.length){
      const rawEntries = selfTrigSpecs.flatMap(sp => {
        return getStatusSpecKeys(sp).map(k => {
          const stkStr = getStatusSpecStacksForKey(sp, k);
          const evStk = /^\d+$/.test(stkStr) ? parseInt(stkStr, 10) : Math.max(1, Math.floor(evalDynamicFormula(stkStr, null, S)?.value || 1));
          return {
            op: sp.op === 'remove' ? 'remove' : 'apply',
            removeMode: sp.removeMode === 'stacks' ? 'stacks' : 'all',
            k, stacks: evStk, durType: sp.durType || 'default', durN: sp.durN || 1, durOwner: sp.durOwner || 'target',
            overrideInternal: Boolean(sp.overrideInternal), iniDir: sp.iniDir || 1
          };
        });
      });
      const guarded = guardStatusOpsNoConflict(rawEntries);
      if(guarded.entries.length){
        const nm = String(effPw.item?.name || '').trim() || 'Kraft';
        const stRes = applyStatusFromDeployOrOffer(guarded.entries, { srcKind: effPw.kind, srcId: effPw.item.id, srcName: nm, casterCharId: S.charId || '' }, S);
        if(stRes.appliedParts.length){
          logChron(`✨ „${nm}“ (Erfolg): ${stRes.appliedParts.join(', ')}.`, { kind: effPw.kind, refId: effPw.item.id, name: nm });
          toast(`✨ Statuseffekt aktiv: ${stRes.appliedParts.join(', ')}`);
          save();
          hooks.syncLiveCalculations?.(false);
          hooks.renderHeader?.();
          hooks.renderMain?.();
        }
      }
    }
  }

  if(!isWeaponHit && !isStatusOnlyHit){
    resetCombatState();
    return [];
  }
  const initPool = normDmgPool(D.atkPool);
  const allowWeapon = !effPw || effPw.meta.useWeapon;
  const effWpId = (isLob || !allowWeapon) ? null : getEffectiveDiceWeaponId();
  const effShId = (isLob || !allowWeapon) ? null : getEffectiveDiceShieldId();
  const weapon = effWpId ? (S.weapons || []).find(w => w.id === effWpId) : null;
  const atkShield = (!weapon && effShId) ? (S.armors || []).find(a => a.id === effShId && isArmorShield(a)) : null;
  const atkItem = weapon || atkShield;
  const ammo = (!isLob && weapon && weapon.wType === 'ranged')
    ? getEffectiveWeaponAmmo(weapon, S)
    : null;
  const effAttrKey = String(D.attrKey || (effPw?.meta?.attrKey) || (atkShield ? getShieldRollMeta(atkShield).attrKey : (weapon ? getWeaponRollMeta(weapon).attrKey : '')) || '').trim().toUpperCase();
  const tags = getWeaponAllTags(atkItem, ammo);
  const nichtParierbar = hasTagMatch(tags, /^nicht\s+parierbar\b/i);

  const opp = T?.opp?.ready ? T.opp : null;
  const targetCharId = opp?.charId || (manualBlk ? (COMBAT.targetCharId || '') : '');
  const targetName = opp?.oppName || (manualBlk ? (COMBAT.targetName || '') : '');

  const oppCat = opp?.oppRollCat || '';
  const isDefBlock = Boolean(opp && oppCat === 'Blocken');
  const isDefParryUnparryable = Boolean(opp && oppCat === 'Parieren' && nichtParierbar);
  const canResolveBlock = Boolean(isDefBlock || isDefParryUnparryable);

  const defShield = (!isDefParryUnparryable && opp?.oppShield) ? opp.oppShield : null;
  const defShieldId = !isDefParryUnparryable ? (defShield?.id || opp?.oppShieldId || '') : '';
  const defShieldName = !isDefParryUnparryable
    ? (defShield ? (String(defShield.name || '').trim() || 'Schild') : (opp?.oppShieldName || ''))
    : '';
  const defBlockWeapon = (!defShield && opp?.oppWeapon && (isDefParryUnparryable || isWeaponBlockable(opp.oppWeapon)))
    ? opp.oppWeapon
    : null;
  const defBlockItem = defShield || defBlockWeapon || null;
  const oppHasBlockItem = isDefParryUnparryable
    || (!defShieldId && (Boolean(opp?.oppWeapon && isWeaponBlockable(opp.oppWeapon)) || opp?.oppBlockKind === 'item'));

  const resolvedHits = [];
  if(manualBlk){
    resolvedHits.push({
      rollIdx: 1,
      rollVal: 0,
      isCrit: false,
      eg: 3,
      isBlocked: true,
      blockReason: 'blocked',
      blockShieldId: defShieldId,
      blockShieldName: defShieldName,
      blockItemRed: defShieldId ? false : (oppHasBlockItem || !targetCharId)
    });
  }else{
    (res || []).forEach((x, idx) => {
      if(!x) return;
      if(x.ok){
        resolvedHits.push({
          rollIdx: idx + 1,
          rollVal: toInt(x.r, 0),
          isCrit: Boolean(x.crit),
          eg: toInt(x.eg, 0),
          isBlocked: false,
          blockReason: '',
          blockShieldId: '',
          blockShieldName: '',
          blockItemRed: false
        });
      }else if(canResolveBlock && toInt(x.r, 0) !== 100){
        resolvedHits.push({
          rollIdx: idx + 1,
          rollVal: toInt(x.r, 0),
          isCrit: false,
          eg: 3,
          isBlocked: true,
          blockReason: isDefParryUnparryable ? 'nicht_parierbar' : 'blocked',
          blockShieldId: defShieldId,
          blockShieldName: defShieldName,
          blockItemRed: oppHasBlockItem
        });
      }
    });
  }

  if(!resolvedHits.length){
    resetCombatState();
    return [];
  }

  const powerMeta = powerDealsDmg ? effPw.meta : null;
  const resolvePoolDefaults = (poolKey) => {
    const pNorm = normCombatPool(poolKey);
    const pOpts = getCombatDamageOptions({ powerMeta, weapon, atkShield, ammo, attrKey: effAttrKey, tags, pool: pNorm });
    const pwNm = effPw ? (String(effPw.item.name || '').trim() || (effPw.kind === 'augment' ? 'Augment' : 'Kraft')) : '';
    if(pNorm === 'ap' || pNorm === 'map'){
      const opt = pOpts[0] || { key: pNorm === 'ap' ? 'stamina_ap' : 'stamina_map' };
      const lbl = pNorm === 'ap' ? 'AP' : 'mAP';
      return { dmgType: opt.key, dmgTypes: [opt.key], multiDmgTypes: false, dmgTypeReason: pwNm ? `✨ ${pwNm} (${lbl}-Entzug)` : `${lbl}-Entzug` };
    }
    if(pNorm === 'mlp'){
      const pwMlp = (powerMeta && powerMeta.replaceDmgTypeMlp && Array.isArray(powerMeta.dmgTypesMlp) && powerMeta.dmgTypesMlp.length)
        ? powerMeta.dmgTypesMlp
        : [];
      const wpMlp = (weapon && Array.isArray(weapon.dmgTypesMlp) && weapon.dmgTypesMlp.length)
        ? weapon.dmgTypesMlp
        : [];
      const chosenLbls = pwMlp.length ? pwMlp : wpMlp;
      if(chosenLbls.length){
        const keys = chosenLbls.map(l => dmgTypeLabelToOpt(l, 0).key);
        const srcNm = pwMlp.length ? `✨ ${pwNm}` : (String(weapon?.name || '').trim() || 'Waffe');
        return { dmgType: keys[0], dmgTypes: keys, multiDmgTypes: keys.length > 1, dmgTypeReason: `${srcNm} → ${chosenLbls.join(' + ')}` };
      }
      const firstOpt = pOpts[0] || dmgTypeLabelToOpt('Stress', 0);
      return { dmgType: firstOpt.key, dmgTypes: [firstOpt.key], multiDmgTypes: false, dmgTypeReason: pwNm ? `✨ ${pwNm} (mLP)` : 'mLP-Schaden' };
    }
    const pwLp = (powerMeta && powerMeta.replaceDmgType)
      ? (Array.isArray(powerMeta.dmgTypes) && powerMeta.dmgTypes.length ? powerMeta.dmgTypes : (powerMeta.dmgType ? [powerMeta.dmgType] : []))
      : [];
    if(pwLp.length){
      const keys = pwLp.map(l => dmgTypeLabelToOpt(l, 0).key);
      return { dmgType: keys[0], dmgTypes: keys, multiDmgTypes: keys.length > 1, dmgTypeReason: `✨ ${pwNm} → ${pwLp.join(' + ')}` };
    }
    if(powerMeta && !atkItem){
      const attrDmg = getMeleeAttrDmgType(effAttrKey);
      const dk = attrDmg || 'impact';
      return { dmgType: dk, dmgTypes: [dk], multiDmgTypes: false, dmgTypeReason: `✨ ${pwNm} (EG-Grundschaden → ${getDmgTypeLabel(dk) || 'Einschlag'})` };
    }
    const resolvedDmg = resolveDefaultDamageType({ weapon, atkShield, ammo, attrKey: effAttrKey, opts: pOpts, tags });
    return { dmgType: resolvedDmg.key, dmgTypes: [resolvedDmg.key], multiDmgTypes: false, dmgTypeReason: resolvedDmg.reason };
  };
  const poolsToSpawn = expandDmgPools(initPool);
  const defsByPool = {};
  poolsToSpawn.forEach(pk => { defsByPool[pk] = resolvePoolDefaults(pk); });
  const firstDef = defsByPool[poolsToSpawn[0]] || resolvePoolDefaults('lp');
  const targetSheet = resolveCombatTargetSheet(targetCharId);
  const hitZones = getTargetHitZones(targetSheet);
  const rawAimZone = (D.aimActive && T?.aimInfo?.zoneName) ? String(T.aimInfo.zoneName).trim() : '';
  const aimedZoneMatch = rawAimZone
    ? (hitZones.find(z => String(z?.zone || '').trim().toLowerCase() === rawAimZone.toLowerCase())?.zone || rawAimZone)
    : '';

  COMBAT.active = true;
  COMBAT.collapsed = false;
  COMBAT.hitOk = true;
  COMBAT.blockPrompt = false;
  COMBAT.blockPromptReason = '';
  COMBAT.weaponId = weapon?.id || null;
  COMBAT.shieldId = atkShield?.id || null;
  COMBAT.ammoId = ammo?.id || null;
  COMBAT.powerKind = powerDealsDmg ? effPw.kind : null;
  COMBAT.powerId = powerDealsDmg ? effPw.item.id : null;
  COMBAT.powerRollIdx = powerDealsDmg ? Math.max(0, toInt(D.powerRollIdx, 0)) : 0;
  COMBAT.attrKey = effAttrKey;
  COMBAT.dmgTypeReason = firstDef.dmgTypeReason;
  COMBAT.attackerName = attackerName;
  COMBAT.targetCharId = targetCharId;
  COMBAT.targetName = targetName;
  COMBAT.combinedPosted = false;
  COMBAT.combinedOfferId = '';
  COMBAT.combinedOfferStatus = '';
  COMBAT.combinedOfferNote = '';
  COMBAT.combinedDirectApplying = false;
  COMBAT.combinedDirectAppliedNote = '';
  const needsPhysicalZone = poolsToSpawn.includes('lp');
  const builtHits = [];
  resolvedHits.forEach(rh => {
    let zoneName = '';
    let subZoneName = '';
    let lastHzRoll = null;
    let lastSubHzRoll = null;
    let blockZoneUsed = false;
    let blockZoneSource = '';
    let blockZoneRoll = null;
    if(needsPhysicalZone){
      if(rh.isBlocked && !hasNoPrimaryBlockZone(defBlockItem)){
        const bz = resolveBlockZoneForTarget(defBlockItem, targetSheet);
        zoneName = bz.zoneName;
        subZoneName = bz.subZoneName;
        blockZoneUsed = true;
        blockZoneRoll = bz.blockZoneRoll || null;
        blockZoneSource = defShield
          ? (String(defShield.name || '').trim() || 'Schild')
          : (defBlockWeapon ? (String(defBlockWeapon.name || '').trim() || 'Blockfähige Waffe') : 'Block');
      }else if(aimedZoneMatch){
        zoneName = aimedZoneMatch;
      }else{
        const hzRoll = rollW100();
        if(hzRoll === 69) triggerNiceEasterEgg();
        const hzMatch = matchHitZoneByRoll(hitZones, hzRoll) || hitZones[0];
        zoneName = hzMatch ? String(hzMatch.zone || '').trim() : 'Rumpf';
        lastHzRoll = hzRoll;
        const subZones = getHitZoneSubZones(hzMatch);
        const partialArmors = targetSheet ? getPartialArmorsForMainZone(targetSheet, zoneName, subZones) : [];
        if(partialArmors.length > 0 && subZones.length > 0){
          const subRoll = rollW100();
          if(subRoll === 69) triggerNiceEasterEgg();
          const subHit = matchHitZoneByRoll(subZones, subRoll) || subZones[0];
          lastSubHzRoll = subRoll;
          subZoneName = subHit ? String(subHit.zone || '').trim() : '';
        }
      }
      if(!rh.isBlocked && /^kopf\b/i.test(zoneName)){
        const rv=toInt(rh.rollVal,0), ed=rv%10;
        if(rv!==100 && rv>=1 && (ed===1||ed===2||ed===3)){
          const src=(res||[])[rh.rollIdx-1];
          if(src&&src.ok) src.crit=true;
        }
      }
    }
    const collectHitStatusOffers = (isCritHit) => {
      const specs = [
        ...(Array.isArray(weapon?.inflictStatuses) ? weapon.inflictStatuses : []),
        ...(Array.isArray(atkShield?.inflictStatuses) ? atkShield.inflictStatuses : []),
        ...(Array.isArray(ammo?.inflictStatuses) ? ammo.inflictStatuses : []),
        ...(Array.isArray(effPw?.item?.fxStatusSpecs) ? effPw.item.fxStatusSpecs.filter(sp => sp && sp.target !== 'self' && statusSpecMatchesRollIdx(sp, curPwRollIdx)) : [])
      ];
      const rawOffers = specs.flatMap((sp, spIdx) => {
        if(!sp || typeof sp !== 'object') return [];
        const keys = sp.mode === 'choice'
          ? [sp.choices?.[0] || sp.statusKey]
          : (sp.mode === 'any' ? [sp.statusKey] : getStatusSpecKeys(sp));
        const trig = sp.triggerWhen || 'on_hit';
        const trigOk = trig === 'always' || trig === 'on_hit' || (trig === 'on_crit' && Boolean(isCritHit));
        const hasSave = Boolean(sp.saveTest?.enabled);
        const checked = hasSave ? false : trigOk;
        const saveSpecId = hasSave ? String(sp.id || `sv_${spIdx}`) : '';
        return keys.map(k => {
          if(!k) return null;
          const def = findStatusDef(k, S);
          if(!def && sp.op !== 'remove') return null;
          const stkRaw = getStatusSpecStacksForKey(sp, k);
          const stk = /^\d+$/.test(stkRaw) ? parseInt(stkRaw, 10) : Math.max(1, Math.floor(evalDynamicFormula(stkRaw, null, S)?.value || 1));
          const payload = buildStatusOfferPayloadEntry({
            op: sp.op === 'remove' ? 'remove' : 'apply',
            removeMode: sp.removeMode === 'stacks' ? 'stacks' : 'all',
            k: def ? def.k : k,
            name: def ? def.name : k,
            stacks: stk,
            durType: sp.durType || 'default',
            durN: sp.durN || 1,
            durOwner: sp.durOwner || 'target',
            overrideInternal: Boolean(sp.overrideInternal),
            iniDir: sp.iniDir || 1,
            checked,
            saveTest: hasSave ? sp.saveTest : null,
            saveSpecId
          }, S);
          if(payload) payload.autoSyncEligible = Boolean(!hasSave && trigOk && sp.mode !== 'choice' && sp.mode !== 'any');
          return payload;
        }).filter(Boolean);
      });
      return guardStatusOpsNoConflict(rawOffers).entries;
    };
    const hitPools = isStatusOnlyHit ? ['lp'] : poolsToSpawn;
    hitPools.forEach((pKey, pIdx) => {
      const pDef = defsByPool[pKey] || firstDef;
      const noZoneP = isStatusOnlyHit || pKey !== 'lp';
      builtHits.push({
        id: 'hit_' + uid(),
        rollIdx: rh.rollIdx,
        rollVal: rh.rollVal,
        isCrit: rh.isCrit,
        eg: rh.eg,
        egMult: 1,
        baseEg: rh.eg,
        statusOnly: isStatusOnlyHit,
        isBlocked: rh.isBlocked,
        blockReason: rh.blockReason || '',
        blockShieldId: noZoneP ? '' : (rh.blockShieldId || ''),
        blockShieldName: noZoneP ? '' : (rh.blockShieldName || ''),
        blockItemRed: noZoneP ? false : Boolean(rh.blockItemRed),
        blockZoneUsed: noZoneP ? false : blockZoneUsed,
        blockZoneSource: noZoneP ? '' : blockZoneSource,
        blockZoneRoll: noZoneP ? null : blockZoneRoll,
        aimedZone: (!noZoneP && (!rh.isBlocked || !blockZoneUsed) && aimedZoneMatch) ? aimedZoneMatch : '',
        dmgType: pDef.dmgType,
        dmgTypes: [...pDef.dmgTypes],
        multiDmgTypes: Boolean(pDef.multiDmgTypes),
        dmgTypeReason: pDef.dmgTypeReason,
        pool: pKey,
        applyApOverflow: true,
        statusOffers: pIdx === 0 ? collectHitStatusOffers(rh.isCrit) : [],
        statusAppliedNote: '',
        statusApplying: false,
        zoneName: noZoneP ? '' : zoneName,
        subZoneName: noZoneP ? '' : subZoneName,
        lastHzRoll: noZoneP ? null : lastHzRoll,
        lastSubHzRoll: noZoneP ? null : lastSubHzRoll,
        dmgMod: 0,
        armorMod: 0,
        posted: false,
        offerId: '',
        offerStatus: '',
        offerNote: '',
        directApplying: false,
        directAppliedNote: '',
        ammoSpent: false,
        collapsed: false
      });
    });
  });
  COMBAT.hits = builtHits;
  if(effPw && !COMBAT.powerId){
    COMBAT.powerKind = effPw.kind;
    COMBAT.powerId = effPw.item.id;
    COMBAT.powerRollIdx = Math.max(0, toInt(D.powerRollIdx, 0));
  }
  syncLegacyCombatFields();

  // Automatically sync eligible fixed target status effects onto the hit target!
  if(!isLob && !skipAutoStatusSync && targetCharId && (D.autoSpendPwCost !== false || D.pwCostAlreadySpent) && builtHits.length){
    const autoOps = [];
    const seenAuto = new Set();
    builtHits.forEach(h => {
      (h.statusOffers || []).forEach(st => {
        if(!st || !st.autoSyncEligible || st.checked === false || st.autoApplied) return;
        const sig = `${st.op}:${st.k}`;
        if(seenAuto.has(sig)) return;
        seenAuto.add(sig);
        st.autoApplied = true;
        autoOps.push(st);
      });
    });
    if(autoOps.length){
      const srcNm = String(effPw?.item?.name || weapon?.name || atkShield?.name || 'Angriff').trim() || 'Effekt';
      const srcKind = effPw ? effPw.kind : (weapon ? 'weapon' : 'combat');
      const srcId = effPw ? effPw.item.id : (weapon?.id || uid());
      builtHits[0].statusApplying = true;
      syncStatusOpsToTarget(targetCharId, targetName || 'Ziel', autoOps, {
        srcKind, srcId, srcName: srcNm, casterCharId: S.charId || ''
      }).then(syncRes => {
        builtHits[0].statusApplying = false;
        const lbls = (syncRes?.appliedLabels && syncRes.appliedLabels.length)
          ? syncRes.appliedLabels.join(', ')
          : autoOps.map(e => `${e.op === 'remove' ? '−' : ''}${e.name}${e.stacks > 1 ? ` ×${e.stacks}` : ''}`).join(', ');
        if(syncRes?.ok){
          builtHits[0].statusAppliedNote = `✅ Direkt auf „${targetName || 'Ziel'}“ aktiviert: ${lbls}`;
          toast(`✨ Status auf „${targetName || 'Ziel'}“ synchronisiert: ${lbls}`, 4200);
        }else if(syncRes?.fallbackSent){
          autoOps.forEach(st => { st.autoApplied = false; });
          builtHits[0].statusAppliedNote = `📨 Status-Vorschlag an „${targetName || 'Ziel'}“ gesendet (${lbls})`;
        }else{
          autoOps.forEach(st => { st.autoApplied = false; });
        }
        renderDice();
      });
    }
  }

  return COMBAT.hits;
}

export function initCombatFromDualWieldRoll({ hands = [], attackerName = '', skipAutoStatusSync = false } = {}){
  const isLob = isLobbyNeutralDice();
  const validHands = Array.isArray(hands) ? hands.filter(h => h && Array.isArray(h.res) && h.res.length) : [];
  if(!validHands.length){
    resetCombatState();
    return [];
  }
  const effPw = isLob ? null : getEffectiveDicePower();
  const powerDealsDmg = Boolean(effPw?.meta?.dealsEgDmg);
  const curPwRollIdx = effPw ? effPw.rollIdx : -1;
  const pwSpecs = effPw ? getActiveStatusSpecs(effPw.item).filter(sp => statusSpecMatchesRollIdx(sp, curPwRollIdx)) : [];
  const allRes = validHands.flatMap(h => h.res || []);
  const anyHitOk = allRes.some(x => x && x.ok);
  const anyHitCrit = allRes.some(x => x && x.ok && x.crit);
  if(!isLob && effPw && anyHitOk && (D.autoSpendPwCost !== false || D.pwCostAlreadySpent)){
    const selfTrigSpecs = pwSpecs.filter(sp => sp && sp.target === 'self' && sp.mode === 'fixed' && (sp.triggerWhen === 'on_hit' || (sp.triggerWhen === 'on_crit' && anyHitCrit)));
    if(selfTrigSpecs.length){
      const rawEntries = selfTrigSpecs.flatMap(sp => getStatusSpecKeys(sp).map(k => {
        const stkStr = getStatusSpecStacksForKey(sp, k);
        const evStk = /^\d+$/.test(stkStr) ? parseInt(stkStr, 10) : Math.max(1, Math.floor(evalDynamicFormula(stkStr, null, S)?.value || 1));
        return {
          op: sp.op === 'remove' ? 'remove' : 'apply',
          removeMode: sp.removeMode === 'stacks' ? 'stacks' : 'all',
          k, stacks: evStk, durType: sp.durType || 'default', durN: sp.durN || 1, durOwner: sp.durOwner || 'target',
          overrideInternal: Boolean(sp.overrideInternal), iniDir: sp.iniDir || 1
        };
      }));
      const guarded = guardStatusOpsNoConflict(rawEntries);
      if(guarded.entries.length){
        const nm = String(effPw.item?.name || '').trim() || 'Kraft';
        const stRes = applyStatusFromDeployOrOffer(guarded.entries, { srcKind: effPw.kind, srcId: effPw.item.id, srcName: nm, casterCharId: S.charId || '' }, S);
        if(stRes.appliedParts.length){
          logChron(`✨ „${nm}“ (Erfolg): ${stRes.appliedParts.join(', ')}.`, { kind: effPw.kind, refId: effPw.item.id, name: nm });
          toast(`✨ Statuseffekt aktiv: ${stRes.appliedParts.join(', ')}`);
          save();
          hooks.syncLiveCalculations?.(false);
          hooks.renderHeader?.();
          hooks.renderMain?.();
        }
      }
    }
  }

  const firstT = validHands[0]?.T || null;
  const opp = firstT?.opp?.ready ? firstT.opp : null;
  const targetCharId = opp?.charId || '';
  const targetName = opp?.oppName || '';
  const targetSheet = resolveCombatTargetSheet(targetCharId);
  const hitZones = getTargetHitZones(targetSheet);
  const powerMeta = powerDealsDmg ? effPw.meta : null;

  const builtHits = [];
  let globalRollIdx = 0;

  validHands.forEach(hand => {
    const weapon = hand.weapon || null;
    const ammo = (!isLob && weapon && weapon.wType === 'ranged')
      ? getEffectiveWeaponAmmo(weapon, S)
      : null;
    const effAttrKey = String(hand.attrKey || (weapon ? getWeaponRollMeta(weapon).attrKey : '') || '').trim().toUpperCase();
    const tags = getWeaponAllTags(weapon, ammo);
    const nichtParierbar = hasTagMatch(tags, /^nicht\s+parierbar\b/i);
    const handOpp = hand.T?.opp ? (hand.T.opp.ready ? hand.T.opp : null) : opp;
    const oppCat = handOpp?.oppRollCat || '';
    const oppDefLabel = String(handOpp?.oppShortLabel || oppCat || '').trim();
    const isDefBlock = Boolean(handOpp && oppCat === 'Blocken');
    const isDefParryUnparryable = Boolean(handOpp && oppCat === 'Parieren' && nichtParierbar);
    const canResolveBlock = Boolean(isDefBlock || isDefParryUnparryable);
    const defShield = (!isDefParryUnparryable && handOpp?.oppShield) ? handOpp.oppShield : null;
    const defShieldId = !isDefParryUnparryable ? (defShield?.id || handOpp?.oppShieldId || '') : '';
    const defShieldName = !isDefParryUnparryable
      ? (defShield ? (String(defShield.name || '').trim() || 'Schild') : (handOpp?.oppShieldName || ''))
      : '';
    const defBlockWeapon = (!defShield && handOpp?.oppWeapon && (isDefParryUnparryable || isWeaponBlockable(handOpp.oppWeapon)))
      ? handOpp.oppWeapon
      : null;
    const defBlockItem = defShield || defBlockWeapon || null;
    const oppHasBlockItem = isDefParryUnparryable
      || (!defShieldId && (Boolean(handOpp?.oppWeapon && isWeaponBlockable(handOpp.oppWeapon)) || handOpp?.oppBlockKind === 'item'));

    const initPool = normDmgPool(hand.atkPool || weapon?.dmgPool || D.atkPool);
    const poolsToSpawn = expandDmgPools(initPool);
    const needsPhysicalZone = poolsToSpawn.includes('lp');
    const rawAimZone = (D.aimActive && hand.T?.aimInfo?.zoneName) ? String(hand.T.aimInfo.zoneName).trim() : '';
    const aimedZoneMatch = rawAimZone
      ? (hitZones.find(z => String(z?.zone || '').trim().toLowerCase() === rawAimZone.toLowerCase())?.zone || rawAimZone)
      : '';

    const resolveHandPoolDefaults = (poolKey) => {
      const pNorm = normCombatPool(poolKey);
      const pOpts = getCombatDamageOptions({ powerMeta, weapon, atkShield: null, ammo, attrKey: effAttrKey, tags, pool: pNorm });
      const pwNm = effPw ? (String(effPw.item.name || '').trim() || (effPw.kind === 'augment' ? 'Augment' : 'Kraft')) : '';
      if(pNorm === 'ap' || pNorm === 'map'){
        const opt = pOpts[0] || { key: pNorm === 'ap' ? 'stamina_ap' : 'stamina_map' };
        const lbl = pNorm === 'ap' ? 'AP' : 'mAP';
        return { dmgType: opt.key, dmgTypes: [opt.key], multiDmgTypes: false, dmgTypeReason: pwNm ? `✨ ${pwNm} (${lbl}-Entzug)` : `${lbl}-Entzug` };
      }
      if(pNorm === 'mlp'){
        const pwMlp = (powerMeta && powerMeta.replaceDmgTypeMlp && Array.isArray(powerMeta.dmgTypesMlp) && powerMeta.dmgTypesMlp.length)
          ? powerMeta.dmgTypesMlp : [];
        const wpMlp = (weapon && Array.isArray(weapon.dmgTypesMlp) && weapon.dmgTypesMlp.length)
          ? weapon.dmgTypesMlp : [];
        const chosenLbls = pwMlp.length ? pwMlp : wpMlp;
        if(chosenLbls.length){
          const keys = chosenLbls.map(l => dmgTypeLabelToOpt(l, 0).key);
          const srcNm = pwMlp.length ? `✨ ${pwNm}` : (String(weapon?.name || '').trim() || 'Waffe');
          return { dmgType: keys[0], dmgTypes: keys, multiDmgTypes: keys.length > 1, dmgTypeReason: `${srcNm} → ${chosenLbls.join(' + ')}` };
        }
        const firstOpt = pOpts[0] || dmgTypeLabelToOpt('Stress', 0);
        return { dmgType: firstOpt.key, dmgTypes: [firstOpt.key], multiDmgTypes: false, dmgTypeReason: pwNm ? `✨ ${pwNm} (mLP)` : 'mLP-Schaden' };
      }
      const pwLp = (powerMeta && powerMeta.replaceDmgType)
        ? (Array.isArray(powerMeta.dmgTypes) && powerMeta.dmgTypes.length ? powerMeta.dmgTypes : (powerMeta.dmgType ? [powerMeta.dmgType] : []))
        : [];
      if(pwLp.length){
        const keys = pwLp.map(l => dmgTypeLabelToOpt(l, 0).key);
        return { dmgType: keys[0], dmgTypes: keys, multiDmgTypes: keys.length > 1, dmgTypeReason: `✨ ${pwNm} → ${pwLp.join(' + ')}` };
      }
      const resolvedDmg = resolveDefaultDamageType({ weapon, atkShield: null, ammo, attrKey: effAttrKey, opts: pOpts, tags });
      return { dmgType: resolvedDmg.key, dmgTypes: [resolvedDmg.key], multiDmgTypes: false, dmgTypeReason: resolvedDmg.reason };
    };
    const defsByPool = {};
    poolsToSpawn.forEach(pk => { defsByPool[pk] = resolveHandPoolDefaults(pk); });
    const firstDef = defsByPool[poolsToSpawn[0]] || resolveHandPoolDefaults('lp');

    const collectHandStatusOffers = (isCritHit) => {
      const specs = [
        ...(Array.isArray(weapon?.inflictStatuses) ? weapon.inflictStatuses : []),
        ...(Array.isArray(ammo?.inflictStatuses) ? ammo.inflictStatuses : []),
        ...(Array.isArray(effPw?.item?.fxStatusSpecs) ? effPw.item.fxStatusSpecs.filter(sp => sp && sp.target !== 'self' && statusSpecMatchesRollIdx(sp, curPwRollIdx)) : [])
      ];
      const rawOffers = specs.flatMap((sp, spIdx) => {
        if(!sp || typeof sp !== 'object') return [];
        const keys = sp.mode === 'choice'
          ? [sp.choices?.[0] || sp.statusKey]
          : (sp.mode === 'any' ? [sp.statusKey] : getStatusSpecKeys(sp));
        const trig = sp.triggerWhen || 'on_hit';
        const trigOk = trig === 'always' || trig === 'on_hit' || (trig === 'on_crit' && Boolean(isCritHit));
        const hasSave = Boolean(sp.saveTest?.enabled);
        const checked = hasSave ? false : trigOk;
        const saveSpecId = hasSave ? String(sp.id || `sv_${spIdx}`) : '';
        return keys.map(k => {
          if(!k) return null;
          const def = findStatusDef(k, S);
          if(!def && sp.op !== 'remove') return null;
          const stkRaw = getStatusSpecStacksForKey(sp, k);
          const stk = /^\d+$/.test(stkRaw) ? parseInt(stkRaw, 10) : Math.max(1, Math.floor(evalDynamicFormula(stkRaw, null, S)?.value || 1));
          const payload = buildStatusOfferPayloadEntry({
            op: sp.op === 'remove' ? 'remove' : 'apply',
            removeMode: sp.removeMode === 'stacks' ? 'stacks' : 'all',
            k: def ? def.k : k,
            name: def ? def.name : k,
            stacks: stk,
            durType: sp.durType || 'default',
            durN: sp.durN || 1,
            durOwner: sp.durOwner || 'target',
            overrideInternal: Boolean(sp.overrideInternal),
            iniDir: sp.iniDir || 1,
            checked,
            saveTest: hasSave ? sp.saveTest : null,
            saveSpecId
          }, S);
          if(payload) payload.autoSyncEligible = Boolean(!hasSave && trigOk && sp.mode !== 'choice' && sp.mode !== 'any');
          return payload;
        }).filter(Boolean);
      });
      return guardStatusOpsNoConflict(rawOffers).entries;
    };

    (hand.res || []).forEach((x, idx) => {
      globalRollIdx += 1;
      if(!x) return;
      let rh = null;
      if(x.ok){
        rh = {
          rollIdx: globalRollIdx,
          handRollIdx: idx + 1,
          rollVal: toInt(x.r, 0),
          isCrit: Boolean(x.crit),
          eg: toInt(x.eg, 0),
          isBlocked: false,
          blockReason: '',
          blockShieldId: '',
          blockShieldName: '',
          blockItemRed: false
        };
      }else if(canResolveBlock && toInt(x.r, 0) !== 100){
        rh = {
          rollIdx: globalRollIdx,
          handRollIdx: idx + 1,
          rollVal: toInt(x.r, 0),
          isCrit: false,
          eg: 3,
          isBlocked: true,
          blockReason: isDefParryUnparryable ? 'nicht_parierbar' : 'blocked',
          blockShieldId: defShieldId,
          blockShieldName: defShieldName,
          blockItemRed: oppHasBlockItem
        };
      }
      if(!rh) return;

      let zoneName = '';
      let subZoneName = '';
      let lastHzRoll = null;
      let lastSubHzRoll = null;
      let blockZoneUsed = false;
      let blockZoneSource = '';
      let blockZoneRoll = null;
      if(needsPhysicalZone){
        if(rh.isBlocked && !hasNoPrimaryBlockZone(defBlockItem)){
          const bz = resolveBlockZoneForTarget(defBlockItem, targetSheet);
          zoneName = bz.zoneName;
          subZoneName = bz.subZoneName;
          blockZoneUsed = true;
          blockZoneRoll = bz.blockZoneRoll || null;
          blockZoneSource = defShield
            ? (String(defShield.name || '').trim() || 'Schild')
            : (defBlockWeapon ? (String(defBlockWeapon.name || '').trim() || 'Blockfähige Waffe') : 'Block');
        }else if(aimedZoneMatch){
          zoneName = aimedZoneMatch;
        }else{
          const hzRoll = rollW100();
          if(hzRoll === 69) triggerNiceEasterEgg();
          const hzMatch = matchHitZoneByRoll(hitZones, hzRoll) || hitZones[0];
          zoneName = hzMatch ? String(hzMatch.zone || '').trim() : 'Rumpf';
          lastHzRoll = hzRoll;
          const subZones = getHitZoneSubZones(hzMatch);
          const partialArmors = targetSheet ? getPartialArmorsForMainZone(targetSheet, zoneName, subZones) : [];
          if(partialArmors.length > 0 && subZones.length > 0){
            const subRoll = rollW100();
            if(subRoll === 69) triggerNiceEasterEgg();
            const subHit = matchHitZoneByRoll(subZones, subRoll) || subZones[0];
            lastSubHzRoll = subRoll;
            subZoneName = subHit ? String(subHit.zone || '').trim() : '';
          }
        }
        if(!rh.isBlocked && /^kopf\b/i.test(zoneName)){
          const rv = toInt(rh.rollVal, 0), ed = rv % 10;
          if(rv !== 100 && rv >= 1 && (ed === 1 || ed === 2 || ed === 3)){
            x.crit = true;
            rh.isCrit = true;
          }
        }
      }

      poolsToSpawn.forEach((pKey, pIdx) => {
        const pDef = defsByPool[pKey] || firstDef;
        const noZoneP = pKey !== 'lp';
        builtHits.push({
          id: 'hit_' + uid(),
          rollIdx: rh.rollIdx,
          handRole: hand.role === 'off' ? 'off' : 'main',
          handLabel: hand.handLabel || (hand.role === 'off' ? '🤚 NH' : '🖐️ HH'),
          oppDefCat: oppCat,
          oppDefLabel,
          weaponId: weapon?.id || null,
          shieldId: null,
          ammoId: ammo?.id || null,
          attrKey: effAttrKey,
          rollVal: rh.rollVal,
          isCrit: rh.isCrit,
          eg: rh.eg,
          egMult: 1,
          baseEg: rh.eg,
          statusOnly: false,
          isBlocked: rh.isBlocked,
          blockReason: rh.blockReason || '',
          blockShieldId: noZoneP ? '' : (rh.blockShieldId || ''),
          blockShieldName: noZoneP ? '' : (rh.blockShieldName || ''),
          blockItemRed: noZoneP ? false : Boolean(rh.blockItemRed),
          blockZoneUsed: noZoneP ? false : blockZoneUsed,
          blockZoneSource: noZoneP ? '' : blockZoneSource,
          blockZoneRoll: noZoneP ? null : blockZoneRoll,
          aimedZone: (!noZoneP && (!rh.isBlocked || !blockZoneUsed) && aimedZoneMatch) ? aimedZoneMatch : '',
          dmgType: pDef.dmgType,
          dmgTypes: [...pDef.dmgTypes],
          multiDmgTypes: Boolean(pDef.multiDmgTypes),
          dmgTypeReason: pDef.dmgTypeReason,
          pool: pKey,
          applyApOverflow: true,
          statusOffers: pIdx === 0 ? collectHandStatusOffers(rh.isCrit) : [],
          statusAppliedNote: '',
          statusApplying: false,
          zoneName: noZoneP ? '' : zoneName,
          subZoneName: noZoneP ? '' : subZoneName,
          lastHzRoll: noZoneP ? null : lastHzRoll,
          lastSubHzRoll: noZoneP ? null : lastSubHzRoll,
          dmgMod: 0,
          armorMod: 0,
          posted: false,
          offerId: '',
          offerStatus: '',
          offerNote: '',
          directApplying: false,
          directAppliedNote: '',
          ammoSpent: false,
          collapsed: false
        });
      });
    });
  });

  if(!builtHits.length){
    resetCombatState();
    return [];
  }

  const h0 = builtHits[0];
  COMBAT.active = true;
  COMBAT.collapsed = false;
  COMBAT.hitOk = true;
  COMBAT.blockPrompt = false;
  COMBAT.blockPromptReason = '';
  COMBAT.weaponId = h0.weaponId || null;
  COMBAT.shieldId = null;
  COMBAT.ammoId = h0.ammoId || null;
  COMBAT.powerKind = powerDealsDmg ? effPw.kind : null;
  COMBAT.powerId = powerDealsDmg ? effPw.item.id : null;
  COMBAT.powerRollIdx = powerDealsDmg ? Math.max(0, toInt(D.powerRollIdx, 0)) : 0;
  COMBAT.attrKey = h0.attrKey || '';
  COMBAT.dmgTypeReason = h0.dmgTypeReason || '';
  COMBAT.attackerName = attackerName;
  COMBAT.targetCharId = targetCharId;
  COMBAT.targetName = targetName;
  COMBAT.combinedPosted = false;
  COMBAT.combinedOfferId = '';
  COMBAT.combinedOfferStatus = '';
  COMBAT.combinedOfferNote = '';
  COMBAT.combinedDirectApplying = false;
  COMBAT.combinedDirectAppliedNote = '';
  COMBAT.hits = builtHits;
  if(effPw && !COMBAT.powerId){
    COMBAT.powerKind = effPw.kind;
    COMBAT.powerId = effPw.item.id;
    COMBAT.powerRollIdx = Math.max(0, toInt(D.powerRollIdx, 0));
  }
  syncLegacyCombatFields();

  if(!isLob && !skipAutoStatusSync && targetCharId && (D.autoSpendPwCost !== false || D.pwCostAlreadySpent) && builtHits.length){
    const autoOps = [];
    const seenAuto = new Set();
    builtHits.forEach(h => {
      (h.statusOffers || []).forEach(st => {
        if(!st || !st.autoSyncEligible || st.checked === false || st.autoApplied) return;
        const sig = `${st.op}:${st.k}`;
        if(seenAuto.has(sig)) return;
        seenAuto.add(sig);
        st.autoApplied = true;
        autoOps.push(st);
      });
    });
    if(autoOps.length){
      const srcNm = String(effPw?.item?.name || 'Beidhändiger Angriff').trim();
      const srcKind = effPw ? effPw.kind : 'weapon';
      const srcId = effPw ? effPw.item.id : (h0.weaponId || uid());
      builtHits[0].statusApplying = true;
      syncStatusOpsToTarget(targetCharId, targetName || 'Ziel', autoOps, {
        srcKind, srcId, srcName: srcNm, casterCharId: S.charId || ''
      }).then(syncRes => {
        builtHits[0].statusApplying = false;
        const lbls = (syncRes?.appliedLabels && syncRes.appliedLabels.length)
          ? syncRes.appliedLabels.join(', ')
          : autoOps.map(e => `${e.op === 'remove' ? '−' : ''}${e.name}${e.stacks > 1 ? ` ×${e.stacks}` : ''}`).join(', ');
        if(syncRes?.ok){
          builtHits[0].statusAppliedNote = `✅ Direkt auf „${targetName || 'Ziel'}“ aktiviert: ${lbls}`;
          toast(`✨ Status auf „${targetName || 'Ziel'}“ synchronisiert: ${lbls}`, 4200);
        }else if(syncRes?.fallbackSent){
          autoOps.forEach(st => { st.autoApplied = false; });
          builtHits[0].statusAppliedNote = `📨 Status-Vorschlag an „${targetName || 'Ziel'}“ gesendet (${lbls})`;
        }else{
          autoOps.forEach(st => { st.autoApplied = false; });
        }
        renderDice();
      });
    }
  }

  return COMBAT.hits;
}

export function rollCombatHitZone(hitIdx = 0, { silentRender = false } = {}){
  if(!COMBAT.active) return null;
  const hitEntry = getCombatHit(hitIdx);
  if(hitEntry?.pool === 'mlp') return null;
  const hits = getCombatHits();
  const isMulti = hits.length > 1;
  const targetSheet = resolveCombatTargetSheet(COMBAT.targetCharId);
  const hitZones = getTargetHitZones(targetSheet);
  const r = rollW100();
  if(r === 69) triggerNiceEasterEgg();
  const hzMatch = matchHitZoneByRoll(hitZones, r) || hitZones[0];
  hitEntry.lastHzRoll = r;
  hitEntry.zoneName = hzMatch ? String(hzMatch.zone || '').trim() : 'Rumpf';
  hitEntry.lastSubHzRoll = null;
  hitEntry.subZoneName = '';
  hitEntry.posted = false;
  hitEntry.offerStatus = '';
  hitEntry.offerNote = '';
  hitEntry.directAppliedNote = '';
  COMBAT.combinedPosted = false;
  COMBAT.combinedOfferStatus = '';
  COMBAT.combinedOfferNote = '';
  COMBAT.combinedDirectAppliedNote = '';

  const subZones = getHitZoneSubZones(hzMatch);
  const partialArmors = (hitEntry.pool !== 'mlp' && targetSheet) ? getPartialArmorsForMainZone(targetSheet, hitEntry.zoneName, subZones) : [];
  let subRoll = null, subHit = null;
  if(partialArmors.length > 0 && subZones.length > 0){
    subRoll = rollW100();
    if(subRoll === 69) triggerNiceEasterEgg();
    subHit = matchHitZoneByRoll(subZones, subRoll) || subZones[0];
    hitEntry.lastSubHzRoll = subRoll;
    hitEntry.subZoneName = subHit ? String(subHit.zone || '').trim() : '';
  }
  syncLegacyCombatFields();

  const isLob = isLobbyNeutralDice();
  const targetLbl = targetSheet ? (String(targetSheet.profile?.name || '').trim() || COMBAT.targetName) : COMBAT.targetName;
  const baseHzLabel = hzMatch ? `${hzMatch.zone}${hzMatch.size ? ` (${hzMatch.size})` : ''}` : 'Unbekannt';
  const hzLabel = (subHit && subRoll !== null)
    ? `${hzMatch?.zone || 'Zone'} → ${subHit.zone} (Detail-W100 = ${subRoll})`
    : baseHzLabel;
  const hitTag = isMulti ? ` #${hitEntry.rollIdx || (toInt(hitIdx, 0) + 1)}` : '';
  publishLiveRoll({
    id: uid(),
    tsMs: Date.now(),
    ts: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    senderTabId: LIVE_TAB_ID,
    charId: isLob ? '' : (S.charId || ''),
    charName: COMBAT.attackerName || (isLob ? (CLOUD.currentUser || 'Gast') : (String(S.profile?.name || '').trim() || 'Unbenannter Held')),
    playerName: isLob ? '' : String(CLOUD.currentUser || S.owner || '').trim(),
    campaignId: getActiveDiceCampaignId(),
    label: targetLbl ? `🎯 Trefferzone${hitTag} (${targetLbl})` : `🎯 Trefferzonen-Wurf${hitTag}`,
    vsCharId: COMBAT.targetCharId || undefined,
    vsCharName: targetLbl || undefined,
    isHz: true,
    hzZone: hzLabel,
    th: 100,
    chance: 100,
    res: [{ r, ok: true, crit: false, eg: 0, meg: 0 }]
  });
  if(!silentRender){
    if(!isSecretRollActive()){
      toast(`🎯 Trefferzone${hitTag}${targetLbl ? ` (${targetLbl})` : ''}: W100 = ${r} → ${hzLabel}`);
    }
    renderDice();
  }
  return { r, hzLabel };
}

export function rollAllCombatHitZones(){
  const hits = getCombatHits();
  if(!COMBAT.active || !hits.length) return;
  const summaries = [];
  hits.forEach((h, i) => {
    if(h.pool === 'mlp') return;
    const out = rollCombatHitZone(i, { silentRender: true });
    summaries.push(`#${h.rollIdx || (i + 1)}: ${out?.hzLabel || h.zoneName}`);
  });
  if(summaries.length && !isSecretRollActive()){
    toast(`🎯 ${summaries.length} Trefferzone${summaries.length === 1 ? '' : 'n'} gewürfelt: ${summaries.join(' • ')}`);
  }
  renderDice();
}

export function rollCombatSubHitZone(hitIdx = 0){
  if(!COMBAT.active) return;
  const hitEntry = getCombatHit(hitIdx);
  const hits = getCombatHits();
  const isMulti = hits.length > 1;
  const targetSheet = resolveCombatTargetSheet(COMBAT.targetCharId);
  const hitZones = getTargetHitZones(targetSheet);
  const zoneObj = hitZones.find(z => String(z.zone || '').trim().toLowerCase() === String(hitEntry.zoneName || '').trim().toLowerCase()) || hitZones[0];
  const subZones = getHitZoneSubZones(zoneObj);
  if(!subZones.length){
    toast('Für diese Trefferzone sind keine Detailzonen hinterlegt.');
    return;
  }
  const r2 = rollW100();
  if(r2 === 69) triggerNiceEasterEgg();
  const subHit = matchHitZoneByRoll(subZones, r2) || subZones[0];
  hitEntry.lastSubHzRoll = r2;
  hitEntry.subZoneName = subHit ? String(subHit.zone || '').trim() : '';
  hitEntry.posted = false;
  hitEntry.offerStatus = '';
  hitEntry.offerNote = '';
  hitEntry.directAppliedNote = '';
  COMBAT.combinedPosted = false;
  COMBAT.combinedOfferStatus = '';
  COMBAT.combinedOfferNote = '';
  COMBAT.combinedDirectAppliedNote = '';
  syncLegacyCombatFields();

  const isLob = isLobbyNeutralDice();
  const targetLbl = targetSheet ? (String(targetSheet.profile?.name || '').trim() || COMBAT.targetName) : COMBAT.targetName;
  const mainName = zoneObj ? String(zoneObj.zone || '').trim() : (hitEntry.zoneName || 'Zone');
  const hzLabel = `${mainName} → ${hitEntry.subZoneName || 'Detailzone'}`;
  const hitTag = isMulti ? ` #${hitEntry.rollIdx || (toInt(hitIdx, 0) + 1)}` : '';
  publishLiveRoll({
    id: uid(),
    tsMs: Date.now(),
    ts: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    senderTabId: LIVE_TAB_ID,
    charId: isLob ? '' : (S.charId || ''),
    charName: COMBAT.attackerName || (isLob ? (CLOUD.currentUser || 'Gast') : (String(S.profile?.name || '').trim() || 'Unbenannter Held')),
    playerName: isLob ? '' : String(CLOUD.currentUser || S.owner || '').trim(),
    campaignId: getActiveDiceCampaignId(),
    label: targetLbl ? `🔍 Detail-Trefferzone${hitTag} (${targetLbl})` : `🔍 Detail-Trefferzone${hitTag}`,
    vsCharId: COMBAT.targetCharId || undefined,
    vsCharName: targetLbl || undefined,
    isHz: true,
    hzZone: hzLabel,
    th: 100,
    chance: 100,
    res: [{ r: r2, ok: true, crit: false, eg: 0, meg: 0 }]
  });
  if(!isSecretRollActive()){
    toast(`🔍 Detailzone${hitTag} (${mainName}): W100 = ${r2} → ${hitEntry.subZoneName}`);
  }
  renderDice();
}

function buildHiddenEnemyDmgFormula(calc){
  const parts = [`${calc.eg} EG`];
  if(calc.critBonus) parts.push(`+ ${calc.critBonus} Krit`);
  if(calc.weaponDmg) parts.push(`+ ${calc.weaponDmg} ${calc.atkShield ? 'Schild' : `Waffe${calc.ammo ? '/Mun.' : ''}`}`);
  if(calc.powerDmgBonus) parts.push(`+ ${calc.powerDmgBonus} ${String(calc.activePower?.name || '').trim() || (COMBAT.powerKind === 'augment' ? 'Augment' : 'Kraft')}`);
  (calc.pwDmgOut?.items || []).forEach(pd => { if(pd.val) parts.push(`${pd.val > 0 ? '+ ' : '− '}${Math.abs(pd.val)} ${pd.srcName}`); });
  (calc.fxParts || []).forEach(p => { if(p.val) parts.push(`+ ${p.val} ${p.name}`); });
  if(calc.verheerendBonus) parts.push(`+ ${calc.verheerendBonus} Verheerend`);
  if(calc.mehrfachschussBonus) parts.push(`+ ${calc.mehrfachschussBonus} Mehrfachschuss (${calc.mehrfachschussX})`);
  if(calc.dmgMod) parts.push(`${calc.dmgMod > 0 ? '+' : '−'} ${Math.abs(calc.dmgMod)} Mod`);
  if(calc.blockRed) parts.push(`− ${calc.blockRed} Block`);
  return `${parts.join(' ')} → ${calc.finalDmg} ${calc.poolLbl} (nach Ziel-Rüstung)`;
}

export function publishCombatDamageToFeed(hitIdx = 0){
  if(!COMBAT.active || !COMBAT.hitOk) return;
  const hitEntry = getCombatHit(hitIdx);
  const hits = getCombatHits();
  const isMulti = hits.length > 1;
  const calc = calculateCombatDamage(hitEntry);
  const isLob = isLobbyNeutralDice();
  const atkName = COMBAT.attackerName || (isLob ? (CLOUD.currentUser || 'Gast') : (String(S.profile?.name || '').trim() || 'Unbenannter Held'));
  const dmgTypeLabel = calc.selOpt.shortLabel || calc.selOpt.label || 'Schaden';
  const targetIsEnemy = Boolean(COMBAT.targetCharId && isEnemySheet(COMBAT.targetCharId));
  const hitTag = isMulti ? ` #${hitEntry.rollIdx || (toInt(hitIdx, 0) + 1)}` : '';
  const title = calc.targetName
    ? `💥 Schaden${hitTag}: ${calc.weaponName} → ${calc.targetName} (${calc.fullZoneName})`
    : `💥 Schaden${hitTag}: ${calc.weaponName} (${calc.fullZoneName})`;

  const payload = {
    id: uid(),
    tsMs: Date.now(),
    ts: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    senderTabId: LIVE_TAB_ID,
    charId: isLob ? '' : (S.charId || ''),
    charName: atkName,
    playerName: isLob ? '' : (isEnemySheet(S) ? 'SL' : String(CLOUD.currentUser || S.owner || '').trim()),
    campaignId: getActiveDiceCampaignId(),
    label: title,
    isDamage: true,
    isCrit: calc.isCrit,
    critBonus: calc.critBonus,
    finalDmg: calc.finalDmg,
    rawDmg: calc.rawDmg,
    armorTotal: targetIsEnemy ? 0 : calc.armor.total,
    armorDetail: targetIsEnemy ? '' : calc.armor.detailText,
    blockRed: calc.blockRed,
    isBlocked: Boolean(hitEntry.isBlocked),
    durchschlagApplied: calc.durchschlagApplied,
    dmgTypeLabel,
    pool: calc.pool,
    hzZone: calc.fullZoneName,
    thresholdLevel: targetIsEnemy ? 'none' : calc.threshold.level,
    thresholdLabel: targetIsEnemy ? '' : calc.threshold.label,
    formula: targetIsEnemy ? buildHiddenEnemyDmgFormula(calc) : calc.formula,
    th: 100,
    chance: 100,
    res: [{ r: calc.finalDmg, ok: calc.finalDmg > 0, crit: calc.isCrit, eg: calc.eg, meg: 0 }]
  };
  if(COMBAT.targetCharId && calc.targetName){
    payload.vsCharId = COMBAT.targetCharId;
    payload.vsCharName = calc.targetName;
  }
  noteOwnDealt(hitEntry, calc.finalDmg);
  publishLiveRoll(payload);
  diceLogs.unshift({
    t: new Date().toLocaleTimeString('de-DE'),
    lbl: title,
    isCustomDice: true,
    sum: `💥 ${calc.finalDmg} ${calc.poolLbl}${calc.isCrit ? ' (★ Krit +2)' : ''}${(!targetIsEnemy && calc.threshold.label) ? ` (${calc.threshold.label})` : ''}`
  });
  if(diceLogs.length > 40) diceLogs.length = 40;
  hitEntry.posted = true;
  syncLegacyCombatFields();
  if(!isSecretRollActive()){
    toast(`📡 Schaden${hitTag} gepostet: ${calc.finalDmg} ${calc.poolLbl}${calc.targetName ? ` an ${calc.targetName}` : ''}`);
  }
  renderDice();
}

export function publishAllCombatDamageToFeed(){
  const hits = getCombatHits();
  if(!COMBAT.active || !COMBAT.hitOk || !hits.length) return;
  if(hits.length === 1){
    publishCombatDamageToFeed(0);
    return;
  }
  const calcs = hits.map(h => calculateCombatDamage(h));
  const isLob = isLobbyNeutralDice();
  const atkName = COMBAT.attackerName || (isLob ? (CLOUD.currentUser || 'Gast') : (String(S.profile?.name || '').trim() || 'Unbenannter Held'));
  const targetIsEnemy = Boolean(COMBAT.targetCharId && isEnemySheet(COMBAT.targetCharId));
  const c0 = calcs[0];
  const anyCrit = calcs.some(c => c.isCrit);
  const pools = [...new Set(calcs.map(c => c.pool))];
  const primaryPool = pools.length === 1 ? pools[0] : 'lp';
  const totalDmg = calcs.reduce((sum, c) => sum + c.finalDmg, 0);
  const poolLbl = pools.length === 1 ? getCombatPoolMeta(primaryPool).label : pools.map(p => getCombatPoolMeta(p).label).join('/');
  const zonesSummary = calcs.map((c, i) => `#${c.hit.rollIdx || (i + 1)}: ${c.fullZoneName}`).join(' • ');
  const formulaLines = calcs.map((c, i) => {
    const f = targetIsEnemy ? buildHiddenEnemyDmgFormula(c) : c.formula;
    return `#${c.hit.rollIdx || (i + 1)} (${c.fullZoneName}): ${f}`;
  }).join(' | ');
  const combinedWpName = [...new Set(calcs.map(c => c.weaponName).filter(Boolean))].join(' & ') || c0.weaponName;
  const title = c0.targetName
    ? `💥 Gesamtschaden (${hits.length} Treffer): ${combinedWpName} → ${c0.targetName}`
    : `💥 Gesamtschaden (${hits.length} Treffer): ${combinedWpName}`;

  const payload = {
    id: uid(),
    tsMs: Date.now(),
    ts: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    senderTabId: LIVE_TAB_ID,
    charId: isLob ? '' : (S.charId || ''),
    charName: atkName,
    playerName: isLob ? '' : (isEnemySheet(S) ? 'SL' : String(CLOUD.currentUser || S.owner || '').trim()),
    campaignId: getActiveDiceCampaignId(),
    label: title,
    isDamage: true,
    isCrit: anyCrit,
    finalDmg: totalDmg,
    rawDmg: calcs.reduce((sum, c) => sum + c.rawDmg, 0),
    armorTotal: 0,
    armorDetail: '',
    isBlocked: calcs.some(c => c.hit.isBlocked),
    durchschlagApplied: calcs.some(c => c.durchschlagApplied),
    dmgTypeLabel: `${hits.length} Treffer (${calcs.map(c => `${c.finalDmg} ${c.poolLbl}`).join(' + ')})`,
    pool: primaryPool,
    hzZone: zonesSummary,
    thresholdLevel: 'none',
    thresholdLabel: '',
    formula: formulaLines,
    th: 100,
    chance: 100,
    res: calcs.map(c => ({ r: c.finalDmg, ok: c.finalDmg > 0, crit: c.isCrit, eg: c.eg, meg: 0 }))
  };
  if(COMBAT.targetCharId && c0.targetName){
    payload.vsCharId = COMBAT.targetCharId;
    payload.vsCharName = c0.targetName;
  }
  calcs.forEach(c => noteOwnDealt(c.hit, c.finalDmg));
  publishLiveRoll(payload);
  diceLogs.unshift({
    t: new Date().toLocaleTimeString('de-DE'),
    lbl: title,
    isCustomDice: true,
    sum: `💥 ${totalDmg} ${poolLbl} (${calcs.map(c => `${c.finalDmg}${c.isCrit ? '★' : ''}`).join(' + ')})`
  });
  if(diceLogs.length > 40) diceLogs.length = 40;
  COMBAT.combinedPosted = true;
  hits.forEach(h => { h.posted = true; });
  syncLegacyCombatFields();
  if(!isSecretRollActive()){
    toast(`📡 Gesamtschaden (${hits.length} Treffer) gepostet: ${totalDmg} ${poolLbl}`);
  }
  renderDice();
}

const handledOfferIds = new Set();

function compactDamageOfferPayload(offer){
  if(!offer || typeof offer !== 'object') return offer;
  if(JSON.stringify(offer).length <= 3400) return offer;
  const copy = { ...offer };
  if(Array.isArray(copy.statusOffers)){
    copy.statusOffers = copy.statusOffers.map(st => {
      if(!st || !st.customDef) return st;
      return {
        ...st,
        customDef: {
          k: st.customDef.k,
          name: st.customDef.name,
          icon: st.customDef.icon,
          color: st.customDef.color,
          polarity: st.customDef.polarity,
          stackable: st.customDef.stackable,
          maxStacksExpr: st.customDef.maxStacksExpr || ''
        }
      };
    });
  }
  if(JSON.stringify(copy).length > 3400){
    copy.formula = String(copy.formula || '').slice(0, 180);
    copy.armorDetail = String(copy.armorDetail || '').slice(0, 120);
  }
  return copy;
}

export function isDamageOfferTargetForMe(offer){
  if(!offer || !offer.targetCharId) return false;
  const tid = String(offer.targetCharId).trim();
  if(isEnemySheet(tid)){
    if(CLOUD.isAdmin) return true;
    const ofCamp = String(offer.campaignId || '').trim();
    if(ofCamp && ofCamp !== 'default' && canManageCampaign(ofCamp)) return true;
    const meta = getEnemyMeta(tid);
    return meta.campaignIds.some(cid => canManageCampaign(cid));
  }
  if(isOpenSheetMatching(tid)) return true;
  const curUser = String(CLOUD.currentUser || '').trim().toLowerCase();
  if(curUser){
    const own = String(getCharOwner(tid) || '').trim().toLowerCase();
    if(own && own === curUser) return true;
  }
  const campId = String(offer.campaignId || getCharCampaignId(tid) || 'default');
  if(canManageCampaign(campId)) return true;
  return false;
}

export function canDirectApplyCombatDamage(targetCharId = COMBAT.targetCharId){
  const tid = String(targetCharId || '').trim();
  if(!tid) return false;
  if(CLOUD.isAdmin) return true;
  if(isEnemySheet(tid)){
    const activeCamp = getActiveDiceCampaignId();
    if(activeCamp && activeCamp !== 'default' && canManageCampaign(activeCamp)) return true;
    const meta = getEnemyMeta(tid);
    return meta.campaignIds.some(cid => canManageCampaign(cid));
  }
  if(isEditableOpenSheet(tid)) return true;
  const curUser = String(CLOUD.currentUser || '').trim().toLowerCase();
  if(curUser){
    const own = String(getCharOwner(tid) || '').trim().toLowerCase();
    if(own && own === curUser) return true;
  }
  const campId = getCharCampaignId(tid);
  if(canManageCampaign(campId)) return true;
  if(campId === 'default' && isGlobalGM()) return true;
  return false;
}

export function sendCombatDamageOffer(hitIdx = 0){
  if(!COMBAT.active || !COMBAT.hitOk) return;
  const hitEntry = getCombatHit(hitIdx);
  const hits = getCombatHits();
  const isMulti = hits.length > 1;
  const tid = String(COMBAT.targetCharId || '').trim();
  if(!tid){
    toast('Kein Ziel-Charakter ausgewählt.');
    return;
  }
  const calc = calculateCombatDamage(hitEntry);
  const checkedStatuses = (Array.isArray(hitEntry.statusOffers) ? hitEntry.statusOffers : [])
    .filter(st => st && st.checked !== false && !st.autoApplied)
    .map(st => buildStatusOfferPayloadEntry(st, S))
    .filter(Boolean);
  if(calc.finalDmg <= 0 && !checkedStatuses.length){
    toast('Endschaden ist 0 – kein Abzug nötig.');
    return;
  }
  if(calc.finalDmg <= 0 && checkedStatuses.length){
    sendStatusOffer({
      targetCharId: tid,
      targetName: calc.targetName || 'Ziel',
      sourceName: calc.weaponName || 'Treffer',
      entries: checkedStatuses,
      srcKind: COMBAT.powerId ? (COMBAT.powerKind || 'power') : 'weapon',
      srcId: COMBAT.powerId || hitEntry.weaponId || COMBAT.weaponId || ''
    });
    const stTxt = checkedStatuses.map(s => `${s.name}${s.stacks > 1 ? ` ×${s.stacks}` : ''}`).join(', ');
    hitEntry.offerStatus = 'sent';
    hitEntry.offerNote = `📨 Statuseffekt-Vorschlag (${stTxt}) an ${calc.targetName || 'Ziel'} gesendet.`;
    syncLegacyCombatFields();
    toast(`✨ Statuseffekt-Vorschlag an ${calc.targetName || 'Ziel'} gesendet: ${stTxt}`);
    renderDice();
    return;
  }
  const isLob = isLobbyNeutralDice();
  const atkName = COMBAT.attackerName || (isLob ? (CLOUD.currentUser || 'Gast') : (String(S.profile?.name || '').trim() || 'Unbenannter Held'));
  const campId = getActiveDiceCampaignId();
  const offerId = `dmg_${uid()}`;
  const hitTag = isMulti ? ` #${hitEntry.rollIdx || (toInt(hitIdx, 0) + 1)}` : '';
  const offer = compactDamageOfferPayload({
    type: 'combat_damage_offer',
    offerId,
    campaignId: campId,
    tsMs: Date.now(),
    senderTabId: LIVE_TAB_ID,
    attackerCharId: isLob ? '' : (S.charId || ''),
    attackerName: atkName,
    attackerPlayer: String(CLOUD.currentUser || S.owner || '').trim(),
    targetCharId: tid,
    targetName: calc.targetName || 'Ziel',
    weaponName: `${calc.weaponName}${hitTag}`,
    pool: calc.pool,
    amount: calc.finalDmg,
    apOverflowToLp: Boolean(calc.applyApOverflow),
    statusOffers: checkedStatuses,
    zoneName: calc.fullZoneName,
    rawDmgType: calc.selOpt.shortLabel || calc.selOpt.label || '',
    dmgTypeLabel: `${calc.selOpt.shortLabel || calc.selOpt.label || 'Schaden'}${calc.isCrit ? ' ★ Krit' : ''}`,
    thresholdLevel: calc.threshold.level,
    thresholdLabel: calc.threshold.label,
    formula: calc.formula,
    armorDetail: calc.armor.detailText,
    isBlocked: Boolean(hitEntry.isBlocked),
    durchschlagApplied: calc.durchschlagApplied
  });
  hitEntry.offerId = offerId;
  hitEntry.offerStatus = 'sent';
  const targetIsEnemy = isEnemySheet(tid);
  const stSfx = checkedStatuses.length ? ` + ✨ ${checkedStatuses.map(s => s.name).join(', ')}` : '';
  hitEntry.offerNote = targetIsEnemy
    ? `📨 Schadensangebot${hitTag} (−${calc.finalDmg} ${calc.poolLbl}${stSfx}) für ${offer.targetName} an die Spielleitung gesendet...`
    : `📨 Schadensangebot${hitTag} (−${calc.finalDmg} ${calc.poolLbl}${stSfx}) an ${offer.targetName} gesendet...`;
  syncLegacyCombatFields();
  noteOwnDealt(hitEntry, calc.finalDmg);
  sendLiveBroadcast(offer);
  toast(targetIsEnemy
    ? `💥 Schaden${hitTag} für ${offer.targetName} an die Spielleitung gesendet (−${calc.finalDmg} ${calc.poolLbl}${stSfx})!`
    : `💥 Schaden${hitTag} an ${offer.targetName} gesendet (−${calc.finalDmg} ${calc.poolLbl}${stSfx})!`);
  renderDice();
}

export function sendCombinedCombatDamageOffer(){
  const hits = getCombatHits();
  if(!COMBAT.active || !COMBAT.hitOk || !hits.length) return;
  if(hits.length === 1){
    sendCombatDamageOffer(0);
    return;
  }
  const tid = String(COMBAT.targetCharId || '').trim();
  if(!tid){
    toast('Kein Ziel-Charakter ausgewählt.');
    return;
  }
  const calcs = hits.map(h => calculateCombatDamage(h));
  const byPool = { lp: [], mlp: [], ap: [], map: [] };
  calcs.forEach(c => {
    if(c.finalDmg > 0 && byPool[c.pool]) byPool[c.pool].push(c);
  });
  const activePools = SINGLE_COMBAT_POOLS.filter(p => byPool[p].length > 0);
  const allCheckedStatuses = [];
  const seenSt = new Set();
  hits.forEach(h => {
    (Array.isArray(h.statusOffers) ? h.statusOffers : []).forEach(st => {
      if(!st || st.checked === false || st.autoApplied) return;
      const sig = `${st.op || 'apply'}:${st.k}`;
      if(seenSt.has(sig)) return;
      seenSt.add(sig);
      const entry = buildStatusOfferPayloadEntry(st, S);
      if(entry) allCheckedStatuses.push(entry);
    });
  });
  if(!activePools.length && !allCheckedStatuses.length){
    toast('Gesamtschaden ist 0 – kein Abzug nötig.');
    return;
  }
  if(!activePools.length && allCheckedStatuses.length){
    const c0 = calcs[0];
    sendStatusOffer({
      targetCharId: tid,
      targetName: c0?.targetName || COMBAT.targetName || 'Ziel',
      sourceName: c0?.weaponName || 'Treffer',
      entries: allCheckedStatuses,
      srcKind: COMBAT.powerId ? (COMBAT.powerKind || 'power') : 'weapon',
      srcId: COMBAT.powerId || COMBAT.weaponId || ''
    });
    const stTxt = allCheckedStatuses.map(s => `${s.name}${s.stacks > 1 ? ` ×${s.stacks}` : ''}`).join(', ');
    COMBAT.combinedOfferStatus = 'sent';
    COMBAT.combinedOfferNote = `📨 Statuseffekt-Vorschlag (${stTxt}) an ${c0?.targetName || COMBAT.targetName || 'Ziel'} gesendet.`;
    toast(`✨ Statuseffekt-Vorschlag gesendet: ${stTxt}`);
    renderDice();
    return;
  }
  const isLob = isLobbyNeutralDice();
  const atkName = COMBAT.attackerName || (isLob ? (CLOUD.currentUser || 'Gast') : (String(S.profile?.name || '').trim() || 'Unbenannter Held'));
  const campId = getActiveDiceCampaignId();
  const targetIsEnemy = isEnemySheet(tid);
  const notes = [];
  activePools.forEach((pool, pIdx) => {
    const group = byPool[pool];
    const sumAmt = group.reduce((s, c) => s + c.finalDmg, 0);
    const pMeta = getCombatPoolMeta(pool);
    const poolLbl = pMeta.label;
    const offerId = `dmg_${uid()}`;
    const c0 = group[0];
    const zonesTxt = group.map(c => `#${c.hit.rollIdx}: ${c.fullZoneName}`).join(', ');
    const formulaTxt = group.map(c => `#${c.hit.rollIdx}: ${c.formula}`).join(' | ');
    const maxTh = group.reduce((best, c) => {
      const rank = l => l === 'heavy' ? 3 : l === 'medium' ? 2 : l === 'light' ? 1 : 0;
      return rank(c.threshold.level) > rank(best.level) ? c.threshold : best;
    }, { level: 'none', label: '' });
    const woundCandidates = (pool === 'lp' || pool === 'mlp')
      ? group.filter(c => c.threshold.level !== 'none').map(c => ({
          pool: c.pool,
          thresholdLevel: c.threshold.level,
          dmgType: c.selOpt.shortLabel || c.selOpt.label || '',
          location: c.fullZoneName || '',
          source: `${atkName} – ${c.weaponName}${c.isCrit ? ' ★ Krit' : ''}`,
          dmgAmount: c.finalDmg
        }))
      : [];
    const offer = compactDamageOfferPayload({
      type: 'combat_damage_offer',
      offerId,
      campaignId: campId,
      tsMs: Date.now(),
      senderTabId: LIVE_TAB_ID,
      attackerCharId: isLob ? '' : (S.charId || ''),
      attackerName: atkName,
      attackerPlayer: String(CLOUD.currentUser || S.owner || '').trim(),
      targetCharId: tid,
      targetName: c0.targetName || 'Ziel',
      weaponName: `${[...new Set(group.map(c => c.weaponName).filter(Boolean))].join(' & ') || c0.weaponName} (${group.length} Treffer)`,
      pool,
      amount: sumAmt,
      apOverflowToLp: pMeta.isStamina && group.some(c => c.applyApOverflow),
      zoneName: zonesTxt,
      dmgTypeLabel: `${group.length} Treffer (${group.map(c => `${c.finalDmg}${c.isCrit ? '★' : ''}`).join(' + ')})`,
      thresholdLevel: maxTh.level,
      thresholdLabel: maxTh.label,
      woundCandidates,
      formula: formulaTxt,
      armorDetail: '',
      isBlocked: group.some(c => c.hit.isBlocked),
      durchschlagApplied: group.some(c => c.durchschlagApplied),
      statusOffers: pIdx === 0 ? allCheckedStatuses : []
    });
    COMBAT.combinedOfferId = offerId;
    COMBAT.combinedOfferStatus = 'sent';
    group.forEach(c => noteOwnDealt(c.hit, c.finalDmg));
    sendLiveBroadcast(offer);
    notes.push(`−${sumAmt} ${poolLbl}`);
  });
  const targetName = calcs[0].targetName || COMBAT.targetName || 'Ziel';
  COMBAT.combinedOfferNote = targetIsEnemy
    ? `📨 Gesamtschaden (${notes.join(' / ')}) für ${targetName} an die Spielleitung gesendet...`
    : `📨 Gesamtschaden (${notes.join(' / ')}) an ${targetName} gesendet...`;
  toast(COMBAT.combinedOfferNote);
  renderDice();
}

export async function acceptCombatDamageOffer(offerId){
  const list = DUEL.damageOffers || [];
  const idx = list.findIndex(o => o && o.offerId === offerId);
  if(idx < 0){
    toast('Dieses Schadensangebot ist nicht mehr aktiv.');
    hooks.renderDuelBanner?.();
    return;
  }
  const offer = list[idx];
  const amt = Math.max(0, toInt(offer.editOpen ? offer.editAmount : offer.amount, 0));
  noteTaken(offer.targetCharId, amt);
  const pool = normCombatPool(offer.pool);
  const pMeta = getCombatPoolMeta(pool);
  const poolLbl = pMeta.label;
  const resKey = pMeta.resKey;
  const useOverflow = Boolean(pMeta.isStamina && offer.apOverflowToLp !== false);
  const targetIsEnemy = isEnemySheet(offer.targetCharId);
  let logText = `💥 Schaden erhalten (${offer.attackerName || 'Angreifer'}, ${offer.weaponName || 'Angriff'}, ${offer.zoneName || 'Zone'}): −${amt} ${poolLbl}${offer.thresholdLabel ? ` [${offer.thresholdLabel}]` : ''}`;
  const isOwnOpen = isEditableOpenSheet(offer.targetCharId);
  let prevVal = null, newVal = null;
  let overflow = { apExcess: 0, lpLoss: 0, mapExcess: 0, mlpLoss: 0 };
  let ovPrevLife = null, ovNewLife = null;
  let statusAppliedTxt = '';
  const checkedStatuses = (Array.isArray(offer.statusOffers) ? offer.statusOffers : []).filter(st => st && st.checked !== false);
  const autoWounds = [];
  if(amt > 0){
    if(Array.isArray(offer.woundCandidates) && offer.woundCandidates.length && !offer.editOpen){
      offer.woundCandidates.forEach(wc => {
        const entry = buildWoundEntryFromDamage(wc);
        if(entry) autoWounds.push(entry);
      });
    }else if(pool === 'lp' || pool === 'mlp'){
      let effThLevel = offer.thresholdLevel || 'none';
      if(offer.editOpen){
        const refSheet = isOwnOpen ? S : getCachedForeignSheet(offer.targetCharId);
        if(refSheet){
          const refM = isOwnOpen ? calcActiveMods(S) : calcActiveMods(refSheet);
          effThLevel = evaluateThresholds(refSheet, refM, amt, pool).level;
        }
      }
      const entry = buildWoundEntryFromDamage({
        pool,
        thresholdLevel: effThLevel,
        dmgType: offer.rawDmgType || offer.dmgTypeLabel || '',
        location: offer.zoneName || '',
        source: [offer.attackerName, offer.weaponName].filter(Boolean).join(' – '),
        dmgAmount: amt
      });
      if(entry) autoWounds.push(entry);
    }
  }

  if(isOwnOpen){
    if(amt > 0){
      prevVal = toInt(S.secondary?.[resKey], pMeta.isStamina ? 3 : 8);
      if(pMeta.isStamina){
        const rawNext = prevVal - amt;
        newVal = Math.max(0, rawNext);
        S.secondary[resKey] = newVal;
        if(useOverflow && rawNext < 0){
          const excess = Math.abs(rawNext);
          const loss = excess * 2;
          if(pool === 'ap'){ overflow.apExcess = excess; overflow.lpLoss = loss; }
          else { overflow.mapExcess = excess; overflow.mlpLoss = loss; }
          ovPrevLife = toInt(S.secondary?.[pMeta.overflowResKey], 8);
          ovNewLife = ovPrevLife - loss;
          S.secondary[pMeta.overflowResKey] = ovNewLife;
          const ovPool = pool === 'ap' ? 'lp' : 'mlp';
          const ovTh = evaluateThresholds(S, calcActiveMods(S), loss, ovPool);
          const ovWound = buildWoundEntryFromDamage({
            pool: ovPool,
            thresholdLevel: ovTh.level,
            dmgType: offer.rawDmgType || offer.dmgTypeLabel || (pool === 'ap' ? 'Überlauf' : 'Mentaler Überlauf'),
            location: offer.zoneName || '',
            source: `${[offer.attackerName, offer.weaponName].filter(Boolean).join(' – ')} (${poolLbl}-Überlauf)`.trim(),
            dmgAmount: loss
          });
          if(ovWound) autoWounds.push(ovWound);
        }
      }else{
        newVal = prevVal - amt;
        S.secondary[resKey] = newVal;
      }
      const ovTxt = formatOverflowSummaryText(overflow);
      if(ovTxt) logText += ` • ⚠️ ${ovTxt}`;
    }
    if(autoWounds.length){
      if(!Array.isArray(S.wounds)) S.wounds = [];
      S.wounds = [...autoWounds, ...S.wounds].slice(0, 100);
      logText += ` • ${autoWounds.map(buildWoundSummaryLabel).join(', ')}`;
    }
    if(checkedStatuses.length){
      const stApplied = applyStatusFromDeployOrOffer(checkedStatuses, {
        srcKind: 'combat',
        srcId: offer.offerId,
        srcName: offer.weaponName || offer.attackerName || 'Treffer',
        casterCharId: offer.attackerCharId || ''
      }, S);
      if(stApplied.appliedParts.length){
        logText += ` • ✨ ${stApplied.appliedParts.join(', ')}`;
        statusAppliedTxt = ` • ✨ ${stApplied.appliedParts.join(', ')}`;
      }
    }
    logChron(logText);
    save();
    hooks.syncLiveCalculations?.(false);
    hooks.renderHeader?.();
    hooks.renderMain?.();
    if(D.open) hooks.renderDice?.();
    hooks.syncOwnCharToInitiative?.(S);
    broadcastSheetResources(S, { force: true, appendedWounds: autoWounds });
    broadcastSheetStatuses(S);
    flushCloudSyncNow({ silent: true });
  }else{
    if(amt > 0){
      const res = await applyCloudResourceDelta(offer.targetCharId, { [resKey]: -amt }, logText, {
        apOverflowToLp: useOverflow,
        appendWounds: autoWounds,
        actorName: offer.attackerName || CLOUD.currentUser || ''
      });
      if(!res.ok){
        toast(`⚠️ ${res.error || 'Schaden konnte nicht übernommen werden.'}`);
        return;
      }
      prevVal = res.before?.[resKey] ?? null;
      newVal = res.after?.[resKey] ?? res.secondary?.[resKey] ?? null;
      if(res.overflow){
        overflow = res.overflow;
        if(pMeta.isStamina && (overflow.lpLoss > 0 || overflow.mlpLoss > 0)){
          ovPrevLife = res.before?.[pMeta.overflowResKey] ?? null;
          ovNewLife = res.after?.[pMeta.overflowResKey] ?? res.secondary?.[pMeta.overflowResKey] ?? null;
        }
      }
    }
    if(checkedStatuses.length){
      const stRes = await applyCloudStatusOps(offer.targetCharId, checkedStatuses, {
        srcKind: 'combat',
        srcId: offer.offerId,
        srcName: offer.weaponName || offer.attackerName || 'Treffer',
        casterCharId: offer.attackerCharId || '',
        targetName: offer.targetName || 'Ziel',
        actorName: offer.attackerName || 'Angreifer',
        campaignId: offer.campaignId || getActiveDiceCampaignId()
      });
      if(stRes?.ok){
        const lbls = (Array.isArray(stRes.appliedLabels) && stRes.appliedLabels.length)
          ? stRes.appliedLabels.join(', ')
          : checkedStatuses.map(e => `${e.op === 'remove' ? '−' : ''}${e.name || e.k}`).join(', ');
        statusAppliedTxt = ` • ✨ ${lbls}`;
      }else{
        toast(`⚠️ Statuseffekte konnten nicht übernommen werden: ${stRes?.error || 'Fehler'}`);
      }
    }
  }

  handledOfferIds.add(offer.offerId);
  DUEL.damageOffers = list.filter(o => o && o.offerId !== offerId);
  hooks.renderDuelBanner?.();

  const valSuffix = (prevVal !== null && newVal !== null) ? ` (${poolLbl} ${prevVal} → ${newVal})` : '';
  const ovSummary = formatOverflowSummaryText(overflow);
  const ovLifeSuffix = (ovSummary && ovPrevLife !== null && ovNewLife !== null) ? ` (${pMeta.overflowLabel} ${ovPrevLife} → ${ovNewLife})` : '';
  const ovFullSuffix = ovSummary ? ` • ⚠️ ${ovSummary}${ovLifeSuffix}` : '';
  const ovPublicSuffix = ovSummary ? ` • ⚠️ ${ovSummary}${targetIsEnemy ? '' : ovLifeSuffix}` : '';
  const publicSuffix = (targetIsEnemy ? '' : valSuffix) + ovPublicSuffix + statusAppliedTxt;
  sendLiveBroadcast({
    type: 'combat_damage_applied',
    status: 'applied',
    offerId: offer.offerId,
    campaignId: offer.campaignId,
    targetCharId: offer.targetCharId,
    targetName: offer.targetName,
    pool,
    appliedAmount: amt,
    prevVal: targetIsEnemy ? null : prevVal,
    newVal: targetIsEnemy ? null : newVal,
    overflow,
    responderName: String(CLOUD.currentUser || offer.targetName || 'Spieler').trim(),
    senderTabId: LIVE_TAB_ID,
    tsMs: Date.now()
  });

  publishLiveRoll({
    id: uid(),
    tsMs: Date.now(),
    ts: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    senderTabId: LIVE_TAB_ID,
    charId: offer.targetCharId || '',
    charName: offer.targetName || 'Ziel',
    playerName: targetIsEnemy ? 'SL' : String(CLOUD.currentUser || '').trim(),
    campaignId: offer.campaignId || getActiveLiveCampaignId(),
    label: `✅ Schaden übernommen (${offer.attackerName || 'Angreifer'} • ${offer.zoneName || 'Zone'})${publicSuffix}`,
    isDamage: true,
    finalDmg: amt,
    pool,
    overflow,
    hzZone: offer.zoneName || '',
    dmgTypeLabel: offer.dmgTypeLabel || 'Schaden',
    thresholdLevel: (!targetIsEnemy && amt > 0) ? (offer.thresholdLevel || 'none') : 'none',
    thresholdLabel: (!targetIsEnemy && amt > 0) ? (offer.thresholdLabel || '') : '',
    formula: `−${amt} ${poolLbl}${publicSuffix}`,
    th: 100,
    chance: 100,
    res: [{ r: amt, ok: amt > 0, crit: false, eg: 0, meg: 0 }]
  });
  if(ovSummary){
    diceLogs.unshift({
      t: new Date().toLocaleTimeString('de-DE'),
      lbl: `⚠️ ${ovSummary} (${offer.targetName || 'Ziel'})`,
      isCustomDice: true,
      sum: `−${amt} ${poolLbl}${valSuffix}${ovFullSuffix}`
    });
    if(diceLogs.length > 40) diceLogs.length = 40;
  }
  const woundToastSuffix = autoWounds.length ? ` • ${autoWounds.map(buildWoundSummaryLabel).join(', ')} eingetragen` : '';
  toast(`✅ Schaden übernommen: −${amt} ${poolLbl}${valSuffix}${ovFullSuffix}${woundToastSuffix}${statusAppliedTxt}`);
}

export function declineCombatDamageOffer(offerId){
  const list = DUEL.damageOffers || [];
  const offer = list.find(o => o && o.offerId === offerId);
  handledOfferIds.add(offerId);
  DUEL.damageOffers = list.filter(o => o && o.offerId !== offerId);
  hooks.renderDuelBanner?.();
  if(offer){
    sendLiveBroadcast({
      type: 'combat_damage_applied',
      status: 'declined',
      offerId: offer.offerId,
      campaignId: offer.campaignId,
      targetCharId: offer.targetCharId,
      targetName: offer.targetName,
      pool: offer.pool || 'lp',
      appliedAmount: 0,
      responderName: String(CLOUD.currentUser || offer.targetName || 'Spieler').trim(),
      senderTabId: LIVE_TAB_ID,
      tsMs: Date.now()
    });
  }
  toast('Schadensangebot abgelehnt.');
}

export function handleCombatLiveEvent(rawObj, isRealtimePush = false){
  if(!rawObj || typeof rawObj !== 'object') return;
  if(rawObj.senderTabId === LIVE_TAB_ID) return;
  if(rawObj.type === 'status_offer'){
    handleStatusOfferLiveEvent(rawObj);
    if(isRealtimePush && DUEL.statusOffers?.some(x => x && x.offerId === rawObj.offerId)){
      toast(`✨ Statuseffekt-Vorschlag von ${rawObj.fromName || 'Aktion'} erhalten`);
    }
    return;
  }
  const oid = String(rawObj.offerId || '').trim();
  if(!oid) return;

  if(rawObj.type === 'combat_damage_offer'){
    if(handledOfferIds.has(oid)) return;
    if(!isDamageOfferTargetForMe(rawObj)) return;
    if(!Array.isArray(DUEL.damageOffers)) DUEL.damageOffers = [];
    if(DUEL.damageOffers.some(o => o && o.offerId === oid)) return;
    DUEL.damageOffers.unshift({
      ...rawObj,
      editOpen: false,
      editAmount: Math.max(0, toInt(rawObj.amount, 0)),
      apOverflowToLp: rawObj.apOverflowToLp !== false,
      statusOffers: Array.isArray(rawObj.statusOffers) ? rawObj.statusOffers.map(s => ({ ...s, checked: s.checked !== false })) : []
    });
    if(DUEL.damageOffers.length > 5) DUEL.damageOffers.length = 5;
    hooks.renderDuelBanner?.();
    if(isRealtimePush){
      const pl = getCombatPoolMeta(rawObj.pool).label;
      toast(`💥 ${rawObj.attackerName || 'Angreifer'} trifft ${rawObj.targetName || 'dich'} (${rawObj.zoneName || 'Zone'}): −${toInt(rawObj.amount, 0)} ${pl}`);
    }
    return;
  }

  if(rawObj.type === 'combat_damage_applied'){
    handledOfferIds.add(oid);
    if(Array.isArray(DUEL.damageOffers) && DUEL.damageOffers.some(o => o && o.offerId === oid)){
      DUEL.damageOffers = DUEL.damageOffers.filter(o => o && o.offerId !== oid);
      hooks.renderDuelBanner?.();
    }
    const pl = getCombatPoolMeta(rawObj.pool).label;
    const buildMsg = () => {
      if(rawObj.status === 'declined'){
        return { status: 'declined', note: `ℹ️ ${rawObj.targetName || COMBAT.targetName || 'Ziel'} hat das Schadensangebot abgelehnt.` };
      }
      const valTxt = (rawObj.prevVal !== null && rawObj.prevVal !== undefined && rawObj.newVal !== null && rawObj.newVal !== undefined)
        ? ` (${pl} ${rawObj.prevVal} → ${rawObj.newVal})`
        : '';
      const ovTxt = formatOverflowSummaryText(rawObj.overflow);
      return { status: 'applied', note: `✅ ${rawObj.targetName || COMBAT.targetName || 'Ziel'} hat −${toInt(rawObj.appliedAmount, 0)} ${pl} übernommen${valTxt}${ovTxt ? ` • ⚠️ ${ovTxt}` : ''}` };
    };
    let updated = false;
    const hitMatch = getCombatHits().find(h => h && h.offerId === oid);
    if(hitMatch){
      const { status, note } = buildMsg();
      hitMatch.offerStatus = status;
      hitMatch.offerNote = note;
      syncLegacyCombatFields();
      toast(note);
      updated = true;
    }
    if(COMBAT.combinedOfferId && COMBAT.combinedOfferId === oid){
      const { status, note } = buildMsg();
      COMBAT.combinedOfferStatus = status;
      COMBAT.combinedOfferNote = note;
      if(!updated) toast(note);
      updated = true;
    }
    if(updated && D.open) renderDice();
  }
}

export async function applyCombatStatusesDirectly(hitIdx = 0){
  if(!COMBAT.active || !COMBAT.hitOk) return;
  const hitEntry = getCombatHit(hitIdx);
  if(!hitEntry || hitEntry.statusApplying) return;
  const tid = String(COMBAT.targetCharId || '').trim();
  if(!tid){
    toast('Kein Ziel-Charakter ausgewählt.');
    return;
  }
  const checkedStatuses = (Array.isArray(hitEntry.statusOffers) ? hitEntry.statusOffers : []).filter(st => st && st.checked !== false);
  if(!checkedStatuses.length){
    toast('Keine Statuseffekte ausgewählt.');
    return;
  }
  const calc = calculateCombatDamage(hitEntry);
  const srcName = String(calc.weaponName || 'Effekt').trim() || 'Effekt';
  hitEntry.statusApplying = true;
  renderDice();
  const res = await syncStatusOpsToTarget(tid, calc.targetName || COMBAT.targetName || 'Ziel', checkedStatuses, {
    srcKind: COMBAT.powerId ? (COMBAT.powerKind || 'power') : 'combat',
    srcId: COMBAT.powerId || hitEntry.id || uid(),
    srcName,
    casterCharId: S.charId || ''
  });
  hitEntry.statusApplying = false;
  const lbls = (res?.appliedLabels && res.appliedLabels.length)
    ? res.appliedLabels.join(', ')
    : checkedStatuses.map(e => `${e.op === 'remove' ? '−' : ''}${e.name}${e.stacks > 1 ? ` ×${e.stacks}` : ''}`).join(', ');
  if(res?.ok){
    checkedStatuses.forEach(st => { st.autoApplied = true; });
    hitEntry.statusAppliedNote = `✅ Direkt auf „${calc.targetName || 'Ziel'}“ synchronisiert: ${lbls}`;
    toast(`✨ Statuseffekt auf „${calc.targetName || 'Ziel'}“ synchronisiert: ${lbls}`);
  }else if(res?.fallbackSent){
    hitEntry.statusAppliedNote = `📨 Status-Vorschlag an „${calc.targetName || 'Ziel'}“ gesendet (${lbls})`;
    toast(hitEntry.statusAppliedNote);
  }else{
    toast(`⚠️ ${res?.error || 'Statuseffekt konnte nicht synchronisiert werden.'}`);
  }
  renderDice();
}

export async function rollCombatHitSaveTest(hitIdx = 0, saveSpecId = '__all__', { rollFn = null } = {}){
  if(!COMBAT.active || !COMBAT.hitOk) return;
  const hitEntry = getCombatHit(hitIdx);
  const offers = Array.isArray(hitEntry?.statusOffers) ? hitEntry.statusOffers : [];
  const groups = new Map();
  offers.forEach(st => {
    if(!st || !st.saveTest?.enabled) return;
    const gid = String(st.saveSpecId || `${st.saveTest.attr}:${st.saveTest.diff}`);
    if(saveSpecId !== '__all__' && gid !== saveSpecId) return;
    if(saveSpecId === '__all__' && st.saveRollResult) return;
    if(!groups.has(gid)) groups.set(gid, { saveTest: st.saveTest, items: [] });
    groups.get(gid).items.push(st);
  });
  if(!groups.size) return;
  const calc = calculateCombatDamage(hitEntry);
  const tid = String(COMBAT.targetCharId || '').trim();
  const targetName = calc.targetName || COMBAT.targetName || 'Ziel';
  const targetSheet = tid ? resolveCombatTargetSheet(tid) : null;
  const srcName = String(calc.weaponName || 'Effekt').trim() || 'Effekt';
  const tgtIsEnemy = Boolean(tid && isEnemySheet(tid));
  const toSync = [];
  const summaryNotes = [];
  const casterName = String(S.profile?.name || '').trim() || CLOUD.currentUser || 'Charakter';
  const rollerIsEnemy = Boolean(isEnemySheet(S));
  for(const [, grp] of groups.entries()){
    const sv = rollTargetSaveTest(grp.saveTest, targetSheet, { casterSheet: S, rollFn });
    const rollObj = { r: sv.r, rawR: sv.rawR, altR: sv.altR, rollTwicePick: sv.rollTwicePick, rollMod: sv.rollMod, ok: sv.passed, crit: false, baseEg: sv.eg, eg: sv.eg, egMult: 1, meg: sv.meg };
    publishLiveRoll({
      id: uid(), tsMs: Date.now(), ts: new Date().toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit', second:'2-digit' }),
      senderTabId: LIVE_TAB_ID,
      charId: sv.rollerIsCaster ? (S.charId || '') : (tid || ''),
      charName: sv.rollerIsCaster ? casterName : targetName,
      playerName: (sv.rollerIsCaster ? rollerIsEnemy : tgtIsEnemy) ? 'SL' : String(CLOUD.currentUser || S.owner || '').trim(),
      campaignId: getActiveDiceCampaignId(),
      label: `🎲 „${srcName}“ (${sv.shortLabel})${sv.rollerIsCaster ? ` → ${targetName}` : ''}`,
      vsCharId: sv.rollerIsCaster ? (tid || '') : '',
      vsCharName: sv.rollerIsCaster ? targetName : '',
      th: sv.th, egMult: 1, chance: sv.chance,
      cv: (sv.rollerIsCaster ? rollerIsEnemy : tgtIsEnemy) ? '?' : (sv.rollerIsCaster ? sv.casterVal : sv.attrVal),
      dv: sv.mode === 'caster_vs_target' ? (tgtIsEnemy ? '?' : sv.attrVal) : sv.diff,
      adv: sv.adv, dis: sv.dis, net: sv.rawNet, bonus: sv.bonus, effTh: sv.effTh,
      formula: `🎲 ${sv.rollerIsCaster ? casterName : targetName}: ${sv.shortLabel} → Schwelle ${sv.th} (${sv.triggered ? 'Effekt greift' : 'kein Effekt'})`,
      cnt: 1, res: [rollObj]
    });
    grp.items.forEach(st => {
      st.saveRollResult = { r: sv.r, th: sv.th, passed: sv.passed, failed: sv.failed, triggered: sv.triggered, attr: sv.attr, diff: sv.diff };
      st.checked = sv.triggered;
      if(sv.triggered) toSync.push(st);
    });
    const stNames = grp.items.map(e => `${e.op === 'remove' ? '−' : ''}${e.name}${e.stacks > 1 ? ` ×${e.stacks}` : ''}`).join(', ');
    if(sv.triggered){
      summaryNotes.push(`✨ ${sv.shortLabel} (${sv.r}/${sv.th}) → ${stNames}`);
    }else{
      summaryNotes.push(`🛡️ ${sv.shortLabel} (${sv.r}/${sv.th}) → kein Effekt`);
    }
  }
  const guardedSync = guardStatusOpsNoConflict(toSync).entries;
  if(tid && guardedSync.length){
    hitEntry.statusApplying = true;
    renderDice();
    const res = await syncStatusOpsToTarget(tid, targetName, guardedSync, {
      srcKind: COMBAT.powerId ? (COMBAT.powerKind || 'power') : 'combat',
      srcId: COMBAT.powerId || hitEntry.id || uid(),
      srcName,
      casterCharId: S.charId || ''
    });
    hitEntry.statusApplying = false;
    if(res?.ok){
      guardedSync.forEach(st => { st.autoApplied = true; });
      const lbls = (res.appliedLabels && res.appliedLabels.length) ? res.appliedLabels.join(', ') : guardedSync.map(e => e.name).join(', ');
      hitEntry.statusAppliedNote = `✅ Separater Test ausgelöst → synchronisiert auf „${targetName}“: ${lbls}`;
    }else if(res?.fallbackSent){
      hitEntry.statusAppliedNote = `📨 Separater Test ausgelöst → Status-Vorschlag an „${targetName}“ gesendet`;
    }
  }
  if(summaryNotes.length) toast(`${targetName}: ${summaryNotes.join(' · ')}`);
  renderDice();
}

export async function applyCombatDamageDirectly(hitIdx = 0){
  if(!COMBAT.active || !COMBAT.hitOk) return;
  const hitEntry = getCombatHit(hitIdx);
  if(hitEntry.directApplying) return;
  const hits = getCombatHits();
  const isMulti = hits.length > 1;
  const hitTag = isMulti ? ` #${hitEntry.rollIdx || (toInt(hitIdx, 0) + 1)}` : '';
  const tid = String(COMBAT.targetCharId || '').trim();
  if(!tid){
    toast('Kein Ziel-Charakter ausgewählt.');
    return;
  }
  const pendingStatuses = (Array.isArray(hitEntry.statusOffers) ? hitEntry.statusOffers : []).filter(st => st && st.checked !== false && !st.autoApplied);
  const calc = calculateCombatDamage(hitEntry);
  if(calc.finalDmg <= 0 && pendingStatuses.length > 0){
    await applyCombatStatusesDirectly(hitIdx);
    return;
  }
  if(!canDirectApplyCombatDamage(tid)){
    toast('🔒 Nur Spielleitung, Admin oder Besitzer dürfen direkt am Bogen abziehen.');
    return;
  }
  if(calc.finalDmg <= 0){
    toast('Endschaden ist 0 – kein Abzug nötig.');
    return;
  }
  const pMeta = calc.poolMeta;
  const resKey = pMeta.resKey;
  const isLob = isLobbyNeutralDice();
  const atkName = COMBAT.attackerName || (isLob ? (CLOUD.currentUser || 'Gast') : (String(S.profile?.name || '').trim() || 'Unbenannter Held'));
  const logText = `💥 Schaden${hitTag} (SL-Direktabzug • ${atkName}, ${calc.weaponName}, ${calc.fullZoneName}): −${calc.finalDmg} ${calc.poolLbl}${calc.isCrit ? ' [★ Krit +2]' : ''}${calc.threshold.label ? ` [${calc.threshold.label}]` : ''}`;

  const autoWound = buildWoundEntryFromDamage({
    pool: calc.pool,
    thresholdLevel: calc.threshold.level,
    dmgType: calc.selOpt.shortLabel || calc.selOpt.label || '',
    location: calc.fullZoneName,
    source: `${atkName} – ${calc.weaponName}${hitTag}${calc.isCrit ? ' ★ Krit' : ''}`,
    dmgAmount: calc.finalDmg
  });
  const autoWounds = autoWound ? [autoWound] : [];

  hitEntry.directApplying = true;
  syncLegacyCombatFields();
  renderDice();
  const res = await applyCloudResourceDelta(tid, { [resKey]: -calc.finalDmg }, logText, {
    apOverflowToLp: calc.applyApOverflow,
    appendWounds: autoWounds,
    actorName: atkName
  });
  if(res.ok){ noteOwnDealt(hitEntry, calc.finalDmg); noteTaken(tid, calc.finalDmg); }
  let statusAppliedTxt = '';
  if(res.ok && pendingStatuses.length){
    const stRes = await syncStatusOpsToTarget(tid, calc.targetName || 'Ziel', pendingStatuses, {
      srcKind: COMBAT.powerId ? (COMBAT.powerKind || 'power') : 'combat',
      srcId: COMBAT.powerId || hitEntry.id || uid(),
      srcName: calc.weaponName || 'Treffer',
      casterCharId: S.charId || ''
    });
    const stFallbackLbls = pendingStatuses.map(e => `${e.op === 'remove' ? '−' : ''}${e.name}${e.stacks > 1 ? ` ×${e.stacks}` : ''}`).join(', ');
    if(stRes?.ok){
      pendingStatuses.forEach(st => { st.autoApplied = true; });
      const lbls = (stRes.appliedLabels && stRes.appliedLabels.length) ? stRes.appliedLabels.join(', ') : stFallbackLbls;
      statusAppliedTxt = ` • ✨ ${lbls}`;
      hitEntry.statusAppliedNote = `✅ Direkt auf „${calc.targetName || 'Ziel'}“ synchronisiert: ${lbls}`;
    }else if(stRes?.fallbackSent){
      hitEntry.statusAppliedNote = `📨 Status-Vorschlag an „${calc.targetName || 'Ziel'}“ gesendet (${stFallbackLbls})`;
      toast(hitEntry.statusAppliedNote);
    }else{
      hitEntry.statusAppliedNote = `⚠️ Status-Sync fehlgeschlagen: ${stRes?.error || 'Fehler'}`;
      toast(hitEntry.statusAppliedNote);
    }
  }
  hitEntry.directApplying = false;

  if(!res.ok){
    syncLegacyCombatFields();
    toast(`⚠️ ${res.error || 'Direkt-Abzug fehlgeschlagen.'}`);
    renderDice();
    return;
  }
  const prevVal = res.before?.[resKey];
  const newVal = res.after?.[resKey] ?? res.secondary?.[resKey];
  const overflow = res.overflow || { apExcess: 0, lpLoss: 0, mapExcess: 0, mlpLoss: 0 };
  const ovSummary = formatOverflowSummaryText(overflow);
  const ovLifeTxt = (ovSummary && pMeta.overflowResKey && res.before?.[pMeta.overflowResKey] !== undefined && res.after?.[pMeta.overflowResKey] !== undefined)
    ? ` (${pMeta.overflowLabel} ${res.before[pMeta.overflowResKey]} → ${res.after[pMeta.overflowResKey]})`
    : '';
  const targetIsEnemy = isEnemySheet(tid);
  const woundTxt = autoWound ? ` • ${buildWoundSummaryLabel(autoWound)}` : '';
  const valTxt = ((prevVal !== undefined && newVal !== undefined) ? `${calc.poolLbl} ${prevVal} → ${newVal}` : `−${calc.finalDmg} ${calc.poolLbl}`) + (ovSummary ? ` • ⚠️ ${ovSummary}${ovLifeTxt}` : '') + woundTxt + statusAppliedTxt;
  const publicValTxt = (targetIsEnemy ? `−${calc.finalDmg} ${calc.poolLbl}` : ((prevVal !== undefined && newVal !== undefined) ? `${calc.poolLbl} ${prevVal} → ${newVal}` : `−${calc.finalDmg} ${calc.poolLbl}`)) + (ovSummary ? ` • ⚠️ ${ovSummary}${targetIsEnemy ? '' : ovLifeTxt}` : '') + (targetIsEnemy ? '' : woundTxt) + statusAppliedTxt;
  hitEntry.directAppliedNote = `✅ ${calc.targetName || 'Ziel'}: ${valTxt}`;
  if(hitEntry.offerId){
    sendLiveBroadcast({
      type: 'combat_damage_applied',
      status: 'applied',
      offerId: hitEntry.offerId,
      campaignId: getActiveDiceCampaignId(),
      targetCharId: tid,
      targetName: calc.targetName || 'Ziel',
      pool: calc.pool,
      appliedAmount: calc.finalDmg,
      prevVal: targetIsEnemy ? null : prevVal,
      newVal: targetIsEnemy ? null : newVal,
      overflow,
      responderName: String(CLOUD.currentUser || 'SL').trim(),
      senderTabId: LIVE_TAB_ID,
      tsMs: Date.now()
    });
    hitEntry.offerStatus = 'applied';
    hitEntry.offerNote = hitEntry.directAppliedNote;
  }
  syncLegacyCombatFields();
  publishLiveRoll({
    id: uid(),
    tsMs: Date.now(),
    ts: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    senderTabId: LIVE_TAB_ID,
    charId: isLob ? '' : (S.charId || ''),
    charName: atkName,
    playerName: isLob ? '' : (isEnemySheet(S) ? 'SL' : String(CLOUD.currentUser || S.owner || '').trim()),
    campaignId: getActiveDiceCampaignId(),
    vsCharId: tid,
    vsCharName: calc.targetName || 'Ziel',
    label: `⚡ Schaden${hitTag} angewendet: ${calc.targetName || 'Ziel'} (${calc.fullZoneName}) • ${publicValTxt}`,
    isDamage: true,
    isCrit: calc.isCrit,
    critBonus: calc.critBonus,
    finalDmg: calc.finalDmg,
    pool: calc.pool,
    overflow,
    hzZone: calc.fullZoneName,
    dmgTypeLabel: calc.selOpt.shortLabel || calc.selOpt.label || 'Schaden',
    thresholdLevel: targetIsEnemy ? 'none' : calc.threshold.level,
    thresholdLabel: targetIsEnemy ? '' : calc.threshold.label,
    formula: targetIsEnemy ? `${buildHiddenEnemyDmgFormula(calc)}${ovSummary ? ` • ⚠️ ${ovSummary}` : ''}` : `${calc.formula} • ${valTxt}`,
    armorDetail: targetIsEnemy ? '' : calc.armor.detailText,
    th: 100,
    chance: 100,
    res: [{ r: calc.finalDmg, ok: true, crit: calc.isCrit, eg: calc.eg, meg: 0 }]
  });
  if(ovSummary){
    diceLogs.unshift({
      t: new Date().toLocaleTimeString('de-DE'),
      lbl: `⚠️ ${ovSummary} (${calc.targetName || 'Ziel'})`,
      isCustomDice: true,
      sum: valTxt
    });
    if(diceLogs.length > 40) diceLogs.length = 40;
  }
  toast(`⚡ Direkt abgezogen${hitTag} – ${calc.targetName || 'Ziel'}: ${valTxt}`);
  renderDice();
}

export async function applyCombinedCombatDamageDirectly(){
  const hits = getCombatHits();
  if(!COMBAT.active || !COMBAT.hitOk || !hits.length || COMBAT.combinedDirectApplying) return;
  if(hits.length === 1){
    await applyCombatDamageDirectly(0);
    return;
  }
  const tid = String(COMBAT.targetCharId || '').trim();
  if(!tid){
    toast('Kein Ziel-Charakter ausgewählt.');
    return;
  }
  if(!canDirectApplyCombatDamage(tid)){
    toast('🔒 Nur Spielleitung, Admin oder Besitzer dürfen direkt am Bogen abziehen.');
    return;
  }
  const calcs = hits.map(h => calculateCombatDamage(h));
  const sums = { lp: 0, mlp: 0, ap: 0, map: 0 };
  calcs.forEach(c => { if(sums[c.pool] !== undefined) sums[c.pool] += c.finalDmg; });
  const totalAny = sums.lp + sums.mlp + sums.ap + sums.map;
  const allPendingStatuses = [];
  const seenSt = new Set();
  hits.forEach(h => {
    (Array.isArray(h.statusOffers) ? h.statusOffers : []).forEach(st => {
      if(!st || st.checked === false || st.autoApplied) return;
      const sig = `${st.op || 'apply'}:${st.k}`;
      if(seenSt.has(sig)) return;
      seenSt.add(sig);
      allPendingStatuses.push(st);
    });
  });
  if(totalAny <= 0 && !allPendingStatuses.length){
    toast('Gesamtschaden ist 0 – kein Abzug nötig.');
    return;
  }
  const deltas = {};
  if(sums.lp > 0) deltas.lpCurrent = -sums.lp;
  if(sums.mlp > 0) deltas.mlpCurrent = -sums.mlp;
  if(sums.ap > 0) deltas.apCurrent = -sums.ap;
  if(sums.map > 0) deltas.mapCurrent = -sums.map;
  const anyOverflowOn = calcs.some(c => c.applyApOverflow);
  const isLob = isLobbyNeutralDice();
  const atkName = COMBAT.attackerName || (isLob ? (CLOUD.currentUser || 'Gast') : (String(S.profile?.name || '').trim() || 'Unbenannter Held'));
  const c0 = calcs[0];
  const dmgParts = [];
  SINGLE_COMBAT_POOLS.forEach(pk => { if(sums[pk] > 0) dmgParts.push(`−${sums[pk]} ${getCombatPoolMeta(pk).label}`); });
  const zonesTxt = calcs.map(c => `#${c.hit.rollIdx}: ${c.fullZoneName} (${c.finalDmg} ${c.poolLbl}${c.isCrit ? ' ★' : ''})`).join(', ');
  const combinedWpName = [...new Set(calcs.map(c => c.weaponName).filter(Boolean))].join(' & ') || c0.weaponName;
  const logText = `💥 Gesamtschaden (${hits.length} Treffer, SL-Direktabzug • ${atkName}, ${combinedWpName}): ${dmgParts.join(' / ')} [${zonesTxt}]`;

  const autoWounds = [];
  calcs.forEach(c => {
    const w = buildWoundEntryFromDamage({
      pool: c.pool,
      thresholdLevel: c.threshold.level,
      dmgType: c.selOpt.shortLabel || c.selOpt.label || '',
      location: c.fullZoneName,
      source: `${atkName} – ${c.weaponName} #${c.hit.rollIdx}${c.isCrit ? ' ★ Krit' : ''}`,
      dmgAmount: c.finalDmg
    });
    if(w) autoWounds.push(w);
  });

  COMBAT.combinedDirectApplying = true;
  renderDice();
  const res = totalAny > 0
    ? await applyCloudResourceDelta(tid, deltas, logText, { apOverflowToLp: anyOverflowOn, appendWounds: autoWounds, actorName: atkName })
    : { ok: true, before: {}, after: {}, secondary: {}, overflow: null };
  if(res.ok){ calcs.forEach(c => noteOwnDealt(c.hit, c.finalDmg)); noteTaken(tid, calcs.reduce((s,c)=>s+Math.max(0, toInt(c.finalDmg, 0)), 0)); }
  let combinedStatusTxt = '';
  if(res.ok && allPendingStatuses.length){
    const stRes = await syncStatusOpsToTarget(tid, c0.targetName || 'Ziel', allPendingStatuses, {
      srcKind: COMBAT.powerId ? (COMBAT.powerKind || 'power') : 'combat',
      srcId: COMBAT.powerId || uid(),
      srcName: c0.weaponName || 'Treffer',
      casterCharId: S.charId || ''
    });
    const stFallbackLbls = allPendingStatuses.map(e => `${e.op === 'remove' ? '−' : ''}${e.name}${e.stacks > 1 ? ` ×${e.stacks}` : ''}`).join(', ');
    if(stRes?.ok){
      allPendingStatuses.forEach(st => { st.autoApplied = true; });
      const lbls = (stRes.appliedLabels && stRes.appliedLabels.length) ? stRes.appliedLabels.join(', ') : stFallbackLbls;
      combinedStatusTxt = `✨ ${lbls}`;
    }else if(stRes?.fallbackSent){
      toast(`📨 Status-Vorschlag an „${c0.targetName || 'Ziel'}“ gesendet (${stFallbackLbls})`);
    }else{
      toast(`⚠️ Status-Sync fehlgeschlagen: ${stRes?.error || 'Fehler'}`);
    }
  }
  COMBAT.combinedDirectApplying = false;

  if(!res.ok){
    toast(`⚠️ ${res.error || 'Direkt-Abzug fehlgeschlagen.'}`);
    renderDice();
    return;
  }
  const targetIsEnemy = isEnemySheet(tid);
  const overflow = res.overflow || { apExcess: 0, lpLoss: 0, mapExcess: 0, mlpLoss: 0 };
  const ovSummary = formatOverflowSummaryText(overflow);
  const valParts = [];
  SINGLE_COMBAT_POOLS.forEach(pk => {
    if(sums[pk] <= 0) return;
    const pm = getCombatPoolMeta(pk);
    const prev = res.before?.[pm.resKey], nxt = res.after?.[pm.resKey] ?? res.secondary?.[pm.resKey];
    valParts.push((prev !== undefined && nxt !== undefined) ? `${pm.label} ${prev} → ${nxt}` : `−${sums[pk]} ${pm.label}`);
  });
  if(ovSummary) valParts.push(`⚠️ ${ovSummary}`);
  if(autoWounds.length) valParts.push(autoWounds.map(buildWoundSummaryLabel).join(', '));
  if(combinedStatusTxt) valParts.push(combinedStatusTxt);
  const valTxt = valParts.join(' • ');
  const publicValTxt = targetIsEnemy ? `${dmgParts.join(' / ')}${ovSummary ? ` • ⚠️ ${ovSummary}` : ''}${combinedStatusTxt ? ` • ${combinedStatusTxt}` : ''}` : valTxt;
  COMBAT.combinedDirectAppliedNote = `✅ ${c0.targetName || 'Ziel'}: ${valTxt}`;
  publishLiveRoll({
    id: uid(),
    tsMs: Date.now(),
    ts: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    senderTabId: LIVE_TAB_ID,
    charId: isLob ? '' : (S.charId || ''),
    charName: atkName,
    playerName: isLob ? '' : (isEnemySheet(S) ? 'SL' : String(CLOUD.currentUser || S.owner || '').trim()),
    campaignId: getActiveDiceCampaignId(),
    vsCharId: tid,
    vsCharName: c0.targetName || 'Ziel',
    label: `⚡ Gesamtschaden (${hits.length} Treffer) angewendet: ${c0.targetName || 'Ziel'} • ${publicValTxt}`,
    isDamage: true,
    isCrit: calcs.some(c => c.isCrit),
    finalDmg: totalAny,
    pool: sums.lp > 0 ? 'lp' : sums.mlp > 0 ? 'mlp' : sums.ap > 0 ? 'ap' : 'map',
    overflow,
    hzZone: calcs.map(c => `#${c.hit.rollIdx}: ${c.fullZoneName}`).join(' • '),
    dmgTypeLabel: `${hits.length} Treffer`,
    thresholdLevel: 'none',
    thresholdLabel: '',
    formula: calcs.map(c => `#${c.hit.rollIdx}: ${targetIsEnemy ? buildHiddenEnemyDmgFormula(c) : c.formula}`).join(' | ') + (ovSummary ? ` • ⚠️ ${ovSummary}` : ''),
    armorDetail: '',
    th: 100,
    chance: 100,
    res: calcs.map(c => ({ r: c.finalDmg, ok: c.finalDmg > 0, crit: c.isCrit, eg: c.eg, meg: 0 }))
  });
  toast(`⚡ Gesamtschaden direkt abgezogen – ${c0.targetName || 'Ziel'}: ${valTxt}`);
  renderDice();
}

export function spendCombatAmmo(hitIdx = 0){
  if(isLobbyNeutralDice()) return;
  const hitEntry = getCombatHit(hitIdx);
  const hitWpId = (hitEntry.weaponId !== undefined && hitEntry.weaponId !== null) ? hitEntry.weaponId : COMBAT.weaponId;
  const weapon = hitWpId ? (S.weapons || []).find(w => w.id === hitWpId) : null;
  if(weapon && hasActiveMagazines(weapon)){
    fireWeaponMagazineShot(weapon.id, { fromCombat: true });
    hitEntry.ammoSpent = true;
    syncLegacyCombatFields();
    return;
  }
  const hitAmmoId = (hitEntry.ammoId !== undefined && hitEntry.ammoId !== null) ? hitEntry.ammoId : COMBAT.ammoId;
  const ammoId = hitAmmoId || weapon?.ammoId || '';
  if(!ammoId) return;
  const am = (S.ammos || []).find(a => a.id === ammoId);
  if(!am) return;
  const cur = Math.max(0, toInt(am.qty, 0));
  if(cur <= 0){
    toast(`⚠️ Keine Munition (${am.name || 'Munition'}) mehr im Vorrat!`);
    return;
  }
  am.qty = cur - 1;
  hitEntry.ammoSpent = true;
  syncLegacyCombatFields();
  logChron(`🏹 Munition verbraucht: −1 ${am.name || 'Munition'} (Rest: ${am.qty}).`);
  hooks.syncLinkedAmmoDOM?.(am.id, null);
  save();
  toast(`🏹 −1 ${am.name || 'Munition'} verbraucht (Vorrat: ${am.qty})`);
  renderDice();
}

function renderSingleCombatHitBodyHtml(hitEntry, hitIdx, isMulti){
  const calc = calculateCombatDamage(hitEntry);
  const hideTarget = Boolean(COMBAT.targetCharId && shouldHideOpponentDetails(COMBAT.targetCharId, getActiveDiceCampaignId()));
  const targetIsEnemy = Boolean(COMBAT.targetCharId && isEnemySheet(COMBAT.targetCharId));
  const th = calc.threshold;
  const thCls = th.level === 'heavy'
    ? 'border-rose-500 bg-rose-500/20 text-rose-200'
    : th.level === 'medium'
      ? 'border-orange-400 bg-orange-500/20 text-orange-200'
      : th.level === 'light'
        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
        : 'bdr-line bg-black/20 t-mut';
  const hiAttr = `data-hit-idx="${hitIdx}"`;

  const isCustomZone = Boolean(calc.zoneName && !calc.hitZones.some(z => String(z.zone || '').trim().toLowerCase() === calc.zoneName.toLowerCase()));
  const zoneBtnsHtml = (isCustomZone
    ? `<button type="button" data-action="combat-set-zone" ${hiAttr} data-zone="${esc(calc.zoneName)}" data-tip="Individuelle Block-/Trefferzone: ${esc(calc.zoneName)}" class="btn py-1 px-2 text-[11px] font-extrabold btn-pri">🛡️ ${esc(calc.zoneName)}</button>`
    : '') + calc.hitZones.map(z => {
    const zn = String(z.zone || '').trim();
    const act = zn.toLowerCase() === calc.zoneName.toLowerCase();
    return `<button type="button" data-action="combat-set-zone" ${hiAttr} data-zone="${esc(zn)}" data-tip="Trefferzone ${esc(zn)} (${esc(z.range || '')}${z.size ? ', ' + esc(z.size) : ''})" class="btn py-1 px-2 text-[11px] font-extrabold ${act ? 'btn-pri' : 'opacity-85 hover:opacity-100'}">${esc(zn)}${z.range ? ` <span class="text-[9px] opacity-75 tabular">(${esc(z.range)})</span>` : ''}</button>`;
  }).join('');

  const showOptVal = Boolean(calc.weapon || calc.atkShield);
  const selKeySet = new Set(calc.selectedKeys || [calc.selOpt.key]);
  const isMultiTypeMode = Boolean(hitEntry.multiDmgTypes) || selKeySet.size > 1;
  const dmgTypeBtnsHtml = calc.opts.map(o => {
    const act = selKeySet.has(o.key);
    const valSpan = (showOptVal || o.val) ? ` <span class="opacity-80">+${o.val}</span>` : '';
    return `<button type="button" data-action="combat-set-dmgtype" ${hiAttr} data-dmgtype="${esc(o.key)}" class="btn py-1 px-2 text-[11px] font-extrabold tabular ${act ? 'btn-pri' : 'opacity-85 hover:opacity-100'}">${isMultiTypeMode ? (act ? '☑ ' : '☐ ') : ''}${o.fromPower ? '✨ ' : ''}${esc(o.shortLabel || o.label)}${valSpan}</button>`;
  }).join('');

  const shieldBlockBtnsHtml = (!hideTarget && calc.targetShields && calc.targetShields.length)
    ? calc.targetShields.map(sh => {
        const act = hitEntry.blockShieldId === sh.id;
        const shName = String(sh.name || '').trim() || 'Schild';
        const sp = calcArmorPieceProtection(sh, calc.selOpt, calc.pool, calc.targetM, calc.targetSheet);
        return `<button type="button" data-action="combat-set-block-shield" ${hiAttr} data-id="${esc(sh.id)}" data-tip="Addiert den Schild-Rüstungswert (+${sp.total} ${calc.pool === 'mlp' ? 'mRP' : 'gRP'}) zur normalen Zonenrüstung" class="btn py-1 px-2.5 text-[11px] font-extrabold tabular ${act ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100' : 'opacity-80 hover:opacity-100'}">${act ? '☑' : '☐'} 🛡️ ${esc(shName)} (+${sp.total} ${calc.pool === 'mlp' ? 'mRP' : 'gRP'})</button>`;
      }).join('')
    : '';

  const blockToggleHtml = hitEntry.isBlocked
    ? `<div class="flex flex-wrap items-center gap-1.5">
        ${shieldBlockBtnsHtml}
        <button type="button" data-action="combat-toggle-block-red" ${hiAttr} data-tip="Schadensreduktion der blockfähigen Waffe. Ersetzt die Standard-Blockreduktion und wird nicht zusätzlich addiert." class="btn py-1 px-2.5 text-[11px] font-extrabold ${(hitEntry.blockItemRed && !calc.blockShield) ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'opacity-80'}">${(hitEntry.blockItemRed && !calc.blockShield) ? '☑' : '☐'} ⚔️ Blockfähige Waffe (−2 Schaden)</button>
        ${calc.durchschlagX ? `<span class="px-2 py-1 rounded-lg border text-[10px] font-black tabular ${calc.durchschlagApplied ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200' : 'border-cyan-400/35 bg-cyan-500/10 text-cyan-300/80'}">⚡ Durchschlag (${calc.durchschlagX})${calc.durchschlagApplied ? ' AKTIV!' : ''}</span>` : ''}
      </div>`
    : '';

  const critBannerHtml = calc.isCrit
    ? `<div class="text-[11px] font-black px-2.5 py-1 rounded-lg border border-amber-400/75 bg-amber-500/20 text-amber-200 tabular">★ ${calc.headCrit?'Kopf: kritische Ziffer 3 (Endziffer 1–3). ':'Kritischer Erfolg beim Trefferwurf: '}+${calc.critBonus} Extraschaden aktiv!</div>`
    : '';

  const blockedBannerHtml = hitEntry.isBlocked
    ? `<div class="text-[11px] font-extrabold px-2.5 py-1.5 rounded-lg border border-amber-400/65 bg-amber-500/15 text-amber-200 leading-snug">
        🛡️ ${hitEntry.blockReason === 'nicht_parierbar'
          ? '„Nicht parierbar“ – Parade zählt als Blocken'
          : 'Erfolgreich geblockt'}: statisch <strong class="text-white">3 EG</strong> (kein kritischer Treffer) • Verteidiger bestimmt die geblockte Trefferzone${calc.blockShield && !hideTarget ? ` (inkl. 🛡️ ${esc(calc.blockShield.name || 'Schild')} + Zonenrüstung)` : (hitEntry.blockItemRed ? ' (inkl. −2 Schaden durch blockfähige Waffe + Zonenrüstung)' : ' (+ dahinterliegende Rüstung)')}.
      </div>`
    : '';

  const verheerendHtml = calc.verheerendX
    ? `<div class="text-[10px] font-extrabold px-2 py-1 rounded-lg border tabular ${calc.verheerendBonus ? 'border-orange-400/60 bg-orange-500/20 text-orange-200' : 'bdr-line bg-black/20 t-mut'}">🔥 Verheerend (${calc.verheerendX}): ${calc.verheerendBonus ? `+${calc.verheerendBonus} Schaden aktiv (${calc.eg} ≥ 5 EG)` : `inaktiv (${calc.eg} < 5 EG)`}</div>`
    : '';

  const mehrfachschussHtml = calc.mehrfachschussX
    ? `<div class="text-[10px] font-extrabold px-2 py-1 rounded-lg border tabular ${calc.mehrfachschussBonus ? 'border-amber-400/60 bg-amber-500/20 text-amber-200' : 'bdr-line bg-black/20 t-mut'}">🏹 Mehrfachschuss (${calc.mehrfachschussX}): ${calc.mehrfachschussBonus ? `+${calc.mehrfachschussBonus} Schaden aktiv (⌊${calc.eg} / ${calc.mehrfachschussX}⌋)` : `inaktiv (${calc.eg} < ${calc.mehrfachschussX} EG)`}</div>`
    : '';

  const pMeta = calc.poolMeta;
  const isMlpPool = pMeta.isMental;
  const isStaminaPool = pMeta.isStamina;
  const noZonePool = pMeta.noZone;
  const armorRowsHtml = calc.armor.pieces.length
    ? calc.armor.pieces.map(p => {
        if(p.isShieldBlock){
          return `<div class="flex items-center justify-between gap-2 text-[11px] tabular min-w-0 px-1.5 py-0.5 -mx-1.5 rounded bg-cyan-500/15 border border-cyan-400/35"><span class="truncate font-extrabold text-cyan-200">${esc(p.name)}</span><span class="text-cyan-200/90 shrink-0">${p.grp ? `gRP ${p.grp} + ` : ''}${esc(p.specDesc)} = <strong class="text-cyan-200">+${p.total}</strong></span></div>`;
        }
        return `<div class="flex items-center justify-between gap-2 text-[11px] tabular min-w-0"><span class="truncate font-bold">${esc(p.name)}</span><span class="t-mut shrink-0">${p.grp ? `gRP ${p.grp} + ` : ''}${esc(p.specDesc)} = <strong class="${isMlpPool ? 'text-indigo-300' : 'text-emerald-300'}">${p.total}</strong></span></div>`;
      }).join('')
    : `<div class="text-[11px] t-mut">${calc.targetSheet ? (isMlpPool ? 'Keine angelegte Rüstung bietet mentale Rüstungspunkte (mRP).' : `Keine angelegte Rüstung deckt „${esc(calc.zoneName)}“ ab.`) : 'Kein Ziel-Charakterbogen gewählt (Rüstung über ± manuell anpassbar).'}</div>`;

  const armorSectionHtml = isStaminaPool
    ? ''
    : (hideTarget
      ? `<div class="p-2 rounded-lg bg-black/25 border bdr-line flex items-center justify-between gap-2 text-[11px] t-mut min-w-0">
          <span class="font-bold ${isMlpPool ? 'text-indigo-300/90' : 'text-emerald-300/90'}">${isMlpPool ? '🧠 Mentale Rüstung' : `🛡️ Rüstung (${esc(calc.fullZoneName)})`}</span>
          <span class="text-[10px] font-semibold">🔒 Automatisch verrechnet (Details verborgen)</span>
        </div>`
      : `<div class="p-2 rounded-lg bg-black/25 border ${calc.blockShield ? 'border-cyan-400/45' : (isMlpPool ? 'border-indigo-400/35' : 'bdr-line')} space-y-1 min-w-0">
          <div class="flex items-center justify-between gap-2 text-[10px] font-extrabold">
            <span class="${isMlpPool ? 'text-indigo-300' : 'text-emerald-300'} uppercase tracking-wider">${isMlpPool ? '🧠 Mentale Rüstung (global)' : `🛡️ Rüstung (${esc(calc.fullZoneName)} • ${esc(calc.selOpt.shortLabel || calc.selOpt.label)})`}${calc.blockShield ? ' <span class="text-cyan-300">+ Schild</span>' : ''}</span>
            <span class="${isMlpPool ? 'text-indigo-300' : 'text-emerald-300'} tabular">Gesamt: ${calc.armor.total}</span>
          </div>
          ${armorRowsHtml}
          ${calc.armor.globalMod ? `<div class="flex items-center justify-between gap-2 text-[11px] tabular"><span class="t-mut" data-tip="${(!noZonePool && hitEntry.isBlocked) ? 'Standardwert für Schadensreduktion durch blockfähige Gegenstände. Gilt nur, wenn keine blockfähige Waffe und kein Schild mit Rüstungswert verrechnet wird.' : (isMlpPool ? 'Mentale Rüstungspunkte (mRP) aus aktiven Kräften & Augmenten' : 'Generelle Rüstungspunkte (gRP Überall) aus aktiven Kräften & Augmenten')}">${(!noZonePool && hitEntry.isBlocked) ? 'Standard-Blockreduktion' : `Aktive Effekte (${isMlpPool ? 'mRP' : 'gRP Überall'})`}</span><span class="font-bold ${isMlpPool ? 'text-indigo-300' : 'text-emerald-300'}">${fmtSign(calc.armor.globalMod)}</span></div>` : ''}
          ${calc.armor.standardSkipped ? `<div class="text-[10px] t-mut">Standard-Blockreduktion entfällt, weil bereits ein blockfähiger Gegenstand verrechnet wird.</div>` : ''}
          ${calc.armor.manualMod ? `<div class="flex items-center justify-between gap-2 text-[11px] tabular"><span class="t-mut">Manueller Rüstungs-Mod</span><span class="font-bold">${fmtSign(calc.armor.manualMod)}</span></div>` : ''}
        </div>`);

  const subZoneSectionHtml = (!noZonePool && calc.subZones && calc.subZones.length)
    ? (() => {
        const hasPart = calc.partialArmors && calc.partialArmors.length > 0;
        const partNames = hasPart ? calc.partialArmors.map(p => `${p.name} (${p.matchedSubs.join(', ')})`).join(' • ') : '';
        const warnHtml = (hasPart && !calc.subZoneName)
          ? `<div class="p-1.5 px-2 rounded-lg border border-amber-400/60 bg-amber-500/15 text-[10px] font-extrabold text-amber-200 flex flex-wrap items-center justify-between gap-1.5">
              <span>🛡️ Teilrüstung aktiv${hideTarget ? '' : `: ${esc(partNames)}`} – Detailzone bestimmen!</span>
              <button type="button" data-action="combat-roll-subhz" ${hiAttr} class="btn py-0.5 px-2 text-[10px] font-black bg-amber-500 text-slate-950 border-amber-300">🔍 Detail-W100</button>
            </div>`
          : '';
        const subBtns = [
          `<button type="button" data-action="combat-set-subzone" ${hiAttr} data-subzone="" class="btn py-0.5 px-2 text-[10px] font-extrabold ${!calc.subZoneName ? 'btn-pri' : 'opacity-80 hover:opacity-100'}">Allgemein</button>`,
          ...calc.subZones.map(sz => {
            const sn = String(sz.zone || '').trim();
            const act = sn.toLowerCase() === calc.subZoneName.toLowerCase();
            return `<button type="button" data-action="combat-set-subzone" ${hiAttr} data-subzone="${esc(sn)}" data-tip="Detailzone ${esc(calc.zoneName)} → ${esc(sn)} (${esc(sz.range || '')})" class="btn py-0.5 px-2 text-[10px] font-extrabold ${act ? 'btn-pri' : 'opacity-80 hover:opacity-100'}">${esc(sn)}${sz.range ? ` <span class="text-[9px] opacity-75 tabular">(${esc(sz.range)})</span>` : ''}</button>`;
          })
        ].join('');
        return `<div class="pt-1.5 border-t border-white/10 space-y-1.5 min-w-0">
          ${warnHtml}
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <span class="text-[10px] font-extrabold t-mut uppercase tracking-wider">🔍 Detailzone (${esc(calc.zoneName)})${hitEntry.lastSubHzRoll !== null ? ` • W100 = <strong class="text-cyan-300">${hitEntry.lastSubHzRoll}</strong>` : ''}</span>
            <button type="button" data-action="combat-roll-subhz" ${hiAttr} data-tip="Würfelt per W100 genau aus, welcher Bereich von „${esc(calc.zoneName)}“ getroffen wird" class="btn py-0.5 px-2 text-[10px] font-extrabold border-cyan-400/55 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25">🔍 Genau würfeln</button>
          </div>
          <div class="flex flex-wrap gap-1 min-w-0">${subBtns}</div>
        </div>`;
      })()
    : '';

  const ovBoxHtml = isStaminaPool
    ? `<div class="pt-1.5 space-y-1 text-left">
        <div class="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded-lg border ${calc.applyApOverflow ? 'border-amber-400/55 bg-amber-500/12' : 'bdr-line bg-black/20'} text-[11px]">
          <button type="button" data-action="combat-toggle-ap-overflow" ${hiAttr} class="inline-flex items-center gap-1.5 font-extrabold ${calc.applyApOverflow ? 'text-amber-200' : 't-mut'}">
            <span>${calc.applyApOverflow ? '☑' : '☐'}</span>
            <span>⚠️ ${pMeta.label}-Überlauf-Regel (Überschuss unter 0 → ×2 ${pMeta.overflowLabel}-Verlust)</span>
          </button>
        </div>
        ${(calc.applyApOverflow && calc.overflow.known && !hideTarget && calc.overflow.loss > 0)
          ? `<div class="px-2.5 py-1.5 rounded-lg border border-rose-400/70 bg-rose-500/20 text-rose-100 text-[11px] font-extrabold tabular">⚠️ Überlauf aktiv: ${pMeta.label} ${calc.overflow.cur} → 0 (Überschuss ${calc.overflow.excess} × 2) ⇒ <strong class="text-rose-200">−${calc.overflow.loss} ${calc.overflow.overflowLabel}</strong> (${calc.overflow.curLife} → ${calc.overflow.nextLife})</div>`
          : (calc.applyApOverflow && calc.overflow.known && !hideTarget
            ? `<div class="px-2 py-0.5 text-[10px] t-mut tabular">Ziel hat aktuell ${calc.overflow.cur} ${pMeta.label} → kein Überlauf nötig (Rest: ${calc.overflow.next} ${pMeta.label}).</div>`
            : '')}
      </div>`
    : '';

  const thresholdSectionHtml = isStaminaPool
    ? ovBoxHtml
    : (hideTarget
      ? `<div class="inline-flex flex-wrap items-center justify-center gap-1 px-2.5 py-1 rounded-lg border bdr-line bg-black/20 t-mut text-[10px] font-bold max-w-full">🔒 Verwundungsschwellen des Ziels verborgen (SL sieht Details im Schadensangebot)</div>`
      : `<div class="inline-flex flex-wrap items-center justify-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold max-w-full ${thCls}">
          ${th.label ? `<span>${esc(th.label)}</span>` : `<span>✓ Keine ${th.kindWord}sschwelle erreicht</span>`}
          <span class="opacity-75 text-[10px]">(Schwelle: ≥ ${th.light} / ≥ ${th.medium} / ≥ ${th.heavy})</span>
        </div>${calc.dmgCapped ? `<div class="text-[10px] font-extrabold text-amber-300 tabular">🛡️ Max. ${calc.poolLbl}-Verlust gedeckelt: ${calc.uncappedDmg} → <strong>${calc.maxDmgCap} ${calc.poolLbl}</strong> (${calc.pool === 'mlp' ? 'Schwere Traumaschwelle' : 'Schwere Verwundungsschwelle'})</div>` : ''}`);

  const canDirect = canDirectApplyCombatDamage(COMBAT.targetCharId);
  const magInfo = (calc.weapon && hasActiveMagazines(calc.weapon)) ? getWeaponNextShotInfo(calc.weapon, S) : null;
  const ammoBtnHtml = magInfo
    ? `<div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="combat-spend-ammo" ${hiAttr} ${magInfo.count <= 0 ? 'disabled' : ''} class="btn flex-1 min-w-[160px] py-1.5 px-3 text-xs font-extrabold ${hitEntry.ammoSpent ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200' : 'border-amber-400/50 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'}">${hitEntry.ammoSpent ? `✓ Abgefeuert • ${esc(magInfo.mag?.name || 'Magazin')}: ${magInfo.count}/${magInfo.cap}` : `🏹 −1 Schuss (${esc(magInfo.mag?.name || 'Magazin')}: ${magInfo.count}/${magInfo.cap}${magInfo.isOverride ? ` • ★ ${esc(calc.ammoName)}` : ''})`}</button>
        <button type="button" data-action="wp-mag-reload" data-wid="${esc(calc.weapon.id)}" ${!magInfo.nextReloadMag ? 'disabled' : ''} class="btn py-1.5 px-2.5 text-xs font-black shrink-0 ${magInfo.count === 0 && magInfo.nextReloadMag ? 'btn-ok' : 'bdr-acc bg-acc-soft text-acc'}">🔄 Nachladen</button>
      </div>`
    : (calc.ammo
      ? `<button type="button" data-action="combat-spend-ammo" ${hiAttr} ${toInt(calc.ammo.qty, 0) <= 0 ? 'disabled' : ''} class="btn w-full py-1.5 px-3 text-xs font-extrabold ${hitEntry.ammoSpent ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200' : 'border-amber-400/50 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'}">${hitEntry.ammoSpent ? `✓ −1 ${esc(calc.ammoName)} verbraucht (Vorrat: ${toInt(calc.ammo.qty, 0)})` : `🏹 −1 ${esc(calc.ammoName)} verbrauchen (Vorrat: ${toInt(calc.ammo.qty, 0)})`}</button>`
      : '');

  const allCheckedSt = (Array.isArray(hitEntry.statusOffers) ? hitEntry.statusOffers : []).filter(st => st && st.checked !== false);
  const pendingCheckedSt = allCheckedSt.filter(st => !st.autoApplied);
  const canSendSomething = calc.finalDmg > 0 || pendingCheckedSt.length > 0;
  const applyActionsHtml = COMBAT.targetCharId
    ? `<div class="space-y-1.5 pt-1 border-t border-white/10">
        <div class="grid grid-cols-1 ${canDirect ? 'sm:grid-cols-2' : ''} gap-1.5">
          <button type="button" data-action="combat-send-offer" ${hiAttr} ${!canSendSomething ? 'disabled' : ''} data-tip="Sendet ein Live-Aktionsbanner an ${targetIsEnemy ? 'die Spielleitung' : 'den Spieler von ' + esc(calc.targetName || 'Ziel')}, um Schaden &amp; Statuseffekte zu übernehmen" class="btn py-1.5 px-2.5 text-xs font-black border-rose-400/60 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30">${calc.finalDmg > 0 ? (targetIsEnemy ? `💥 −${calc.finalDmg} ${calc.poolLbl} an SL senden` : `💥 −${calc.finalDmg} ${calc.poolLbl} an Ziel senden`) : `✨ Status-Vorschlag senden`}</button>
          ${canDirect ? `<button type="button" data-action="combat-apply-direct" ${hiAttr} ${(!canSendSomething || hitEntry.directApplying) ? 'disabled' : ''} data-tip="Zieht den Betrag über den atomaren Server-Endpunkt direkt am Bogen ab (inkl. AP/mAP-Überlauf &amp; Statuseffekte)" class="btn py-1.5 px-2.5 text-xs font-black border-amber-400/65 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30">${hitEntry.directApplying ? '⏳ Wende an...' : (calc.finalDmg > 0 ? '⚡ Direkt abziehen (SL)' : '⚡ Status anwenden')}</button>` : ''}
        </div>
        ${hitEntry.offerNote ? `<div class="text-[11px] font-extrabold px-2.5 py-1.5 rounded-lg border break-words ${hitEntry.offerStatus === 'applied' ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200' : hitEntry.offerStatus === 'declined' ? 'border-amber-400/50 bg-amber-500/10 text-amber-200' : 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'}">${esc(hitEntry.offerNote)}</div>` : ''}
        ${(hitEntry.directAppliedNote && hitEntry.directAppliedNote !== hitEntry.offerNote) ? `<div class="text-[11px] font-extrabold px-2.5 py-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/15 text-emerald-200 break-words">${esc(hitEntry.directAppliedNote)}</div>` : ''}
      </div>`
    : '';

  const saveGroupsMap = new Map();
  (Array.isArray(hitEntry.statusOffers) ? hitEntry.statusOffers : []).forEach(st => {
    if(!st || !st.saveTest?.enabled) return;
    const gid = String(st.saveSpecId || `${st.saveTest.attr}:${st.saveTest.diff}`);
    if(!saveGroupsMap.has(gid)) saveGroupsMap.set(gid, { gid, saveTest: st.saveTest, items: [], result: st.saveRollResult || null });
    const g = saveGroupsMap.get(gid);
    g.items.push(st);
    if(st.saveRollResult) g.result = st.saveRollResult;
  });
  const saveGroups = [...saveGroupsMap.values()];
  const pendingSaveGroups = saveGroups.filter(g => !g.result);
  const saveTestsStripHtml = saveGroups.length
    ? `<div class="p-2 rounded-lg border border-amber-400/45 bg-amber-500/10 space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="text-[10px] font-black text-amber-200 uppercase tracking-wider">🎲 Separate Status-Tests</span>
          ${pendingSaveGroups.length > 1 ? `<button type="button" data-action="combat-roll-save-test" ${hiAttr} data-specid="__all__" class="btn py-0.5 px-2 text-[10px] font-black bg-amber-500 text-slate-950 border-amber-300">⚡ Alle ${pendingSaveGroups.length} Tests würfeln</button>` : ''}
        </div>
        ${saveGroups.map(g => {
          const names = g.items.map(e => `${e.op === 'remove' ? '−' : ''}${e.name}${e.stacks > 1 ? ` ×${e.stacks}` : ''}`).join(', ');
          const r = g.result;
          const lbl = formatStatusSaveTestShort(g.saveTest);
          const trig = r ? Boolean(r.triggered ?? r.failed) : false;
          return `<div class="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded-md border ${r ? (trig ? 'border-sky-400/55 bg-sky-500/15' : 'border-emerald-400/55 bg-emerald-500/15') : 'border-amber-400/40 bg-black/25'} text-[11px]">
            <div class="min-w-0 flex-1">
              <span class="font-black text-amber-100">${esc(lbl)}</span>
              <span class="t-mut"> → ${esc(names)}</span>
            </div>
            ${r
              ? `<span class="text-[10px] font-black tabular ${trig ? 'text-sky-200' : 'text-emerald-200'}">${trig ? `✨ ${r.r}/${r.th} (ausgelöst)` : `🛡️ ${r.r}/${r.th} (kein Effekt)`}</span>`
              : `<button type="button" data-action="combat-roll-save-test" ${hiAttr} data-specid="${esc(g.gid)}" class="btn py-0.5 px-2 text-[10px] font-black border-amber-400/60 bg-amber-500/20 text-amber-100 shrink-0">🎲 Test würfeln</button>`}
          </div>`;
        }).join('')}
      </div>`
    : '';

  const statusBoxHtml = `<div class="p-2 rounded-xl border border-sky-400/35 bg-sky-500/8 space-y-1.5 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="text-[10px] font-extrabold text-sky-300 uppercase tracking-wider">✨ Statuseffekte am Ziel</span>
        <select data-combat-add-status="${hitIdx}" class="inp py-0.5 px-2 text-[11px] font-bold max-w-[185px]">
          <option value="">+ Status anhängen…</option>
          ${renderTimedStatusOptionsHtml(S)}
        </select>
      </div>
      ${saveTestsStripHtml}
      ${(Array.isArray(hitEntry.statusOffers) && hitEntry.statusOffers.length) ? `<div class="space-y-1">${hitEntry.statusOffers.map((st, sIdx) => {
        const on = st.checked !== false;
        const isRem = st.op === 'remove';
        const dTxt = isRem ? (st.removeMode === 'stacks' ? `−${Math.max(1, toInt(st.stacks, 1))} Stapel` : 'alle Stapel') : (st.durType === 'default' ? 'Effekt-Standard' : durLabel(st.durType || 'manual', st.durN || 1));
        return `<div class="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded-lg border text-xs ${on ? (isRem ? 'border-rose-400/55 bg-rose-500/15 text-rose-100' : 'border-sky-400/55 bg-sky-500/15 text-sky-100') : 'bdr-line bg-black/20 t-mut opacity-75'}">
          <button type="button" data-action="combat-st-toggle" ${hiAttr} data-sidx="${sIdx}" class="inline-flex items-center gap-1.5 font-extrabold text-left min-w-0 flex-1 cursor-pointer">
            <span>${on ? '☑' : '☐'}</span>
            <span class="truncate">${isRem ? '🧹 −' : `${esc(st.icon || '✨')} `}${esc(st.name || st.k)}</span>
            <span class="text-[10px] opacity-80 font-bold">(${esc(dTxt)})</span>
            ${st.saveTest?.enabled ? `<span class="px-1 py-0.2 rounded bg-amber-500/20 border border-amber-400/45 text-amber-200 text-[9px] font-black shrink-0">🎲 ${esc(formatStatusSaveTestShort(st.saveTest))}</span>` : ''}
            ${st.autoApplied ? `<span class="px-1 py-0.2 rounded bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[9px] font-black shrink-0">✓ aktiv</span>` : ''}
          </button>
          <div class="inline-flex items-center gap-1 shrink-0 tabular">
            ${(!isRem || st.removeMode === 'stacks') ? `<button type="button" data-action="combat-st-step" ${hiAttr} data-sidx="${sIdx}" data-d="-1" class="btn w-6 h-6 p-0 text-[10px] font-black">−</button>
            <span class="min-w-[1.5rem] text-center text-[11px] font-black">${Math.max(1, toInt(st.stacks, 1))}×</span>
            <button type="button" data-action="combat-st-step" ${hiAttr} data-sidx="${sIdx}" data-d="1" class="btn w-6 h-6 p-0 text-[10px] font-black">+</button>` : ''}
            <button type="button" data-action="combat-st-rm" ${hiAttr} data-sidx="${sIdx}" class="btn w-6 h-6 p-0 text-[10px] hover:text-rose-400">✕</button>
          </div>
        </div>`;
      }).join('')}</div>` : '<div class="text-[10px] t-mut">Optional: Statuseffekte anhängen, die direkt am Ziel synchronisiert werden.</div>'}
      ${hitEntry.statusAppliedNote ? `<div class="text-[11px] font-extrabold px-2 py-1 rounded-lg border border-emerald-400/55 bg-emerald-500/15 text-emerald-200 break-words">${esc(hitEntry.statusAppliedNote)}</div>` : ''}
      ${(COMBAT.targetCharId && allCheckedSt.length) ? `<button type="button" data-action="combat-apply-status-direct" ${hiAttr} ${hitEntry.statusApplying ? 'disabled' : ''} class="btn w-full py-1 px-2.5 text-xs font-black border-sky-400/60 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30">${hitEntry.statusApplying ? '⏳ Synchronisiere Statuseffekte…' : (pendingCheckedSt.length ? `✨ Statuseffekte direkt auf „${esc(calc.targetName || 'Ziel')}“ anwenden` : `↻ Statuseffekte erneut auf „${esc(calc.targetName || 'Ziel')}“ synchronisieren`)}</button>` : (!COMBAT.targetCharId && allCheckedSt.length ? '<div class="text-[10px] text-amber-300 font-bold">ℹ️ Wähle oben unter „Ziel“ einen Charakter, um die Statuseffekte direkt synchron anzuwenden.</div>' : '')}
    </div>`;

  if(hitEntry.statusOnly){
    const stOnlyBody = `
      <div class="text-[11px] t-mut flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular">
        <span>✨ <strong>${esc(calc.weaponName)}</strong></span>
        <span>•</span>
        <span class="text-emerald-300 font-bold">Test erfolgreich (${calc.eg} EG${calc.isCrit ? ' • ★ Krit' : ''})</span>
      </div>
      ${statusBoxHtml}
    `;
    return { calc, html: stOnlyBody };
  }

  const rawMismatchItem = (!calc.weaponApplies) ? (calc.rawWeapon || calc.rawShield) : null;
  const wpMismatchBanner = rawMismatchItem
    ? `<div class="p-2 rounded-lg border border-amber-400/55 bg-amber-500/12 text-[11px] flex flex-wrap items-center justify-between gap-1.5">
        <span class="font-bold text-amber-200 min-w-0">⚠️ <strong>${esc(String(rawMismatchItem.name || '').trim() || (calc.rawShield ? 'Schild' : getWeaponSubtype(rawMismatchItem.wType).label))}</strong> gilt nicht für ${pMeta.icon} ${pMeta.label} – Waffenschaden &amp; Tags pausiert.</span>
        <button type="button" data-action="${calc.rawShield ? 'set-ar-dmgpool' : 'dice-wp-set-pool'}" data-id="${esc(rawMismatchItem.id)}" data-pool="${isStaminaPool ? calc.pool : 'both'}" class="btn py-0.5 px-2 text-[10px] font-black border-purple-400/60 bg-purple-500/20 text-purple-200 shrink-0">${isStaminaPool ? `Für ${pMeta.label} freigeben` : 'Für LP+mLP freigeben'}</button>
      </div>`
    : '';

  const missingPools = SINGLE_COMBAT_POOLS.filter(pk => !getCombatHits().some(h => h && h.rollIdx === hitEntry.rollIdx && normCombatPool(h.pool) === pk));
  const nextParallelPool = missingPools.includes(calc.pool === 'ap' ? 'map' : calc.pool === 'map' ? 'ap' : calc.pool === 'mlp' ? 'lp' : 'mlp')
    ? (calc.pool === 'ap' ? 'map' : calc.pool === 'map' ? 'ap' : calc.pool === 'mlp' ? 'lp' : 'mlp')
    : (missingPools[0] || '');
  const nextParallelMeta = nextParallelPool ? getCombatPoolMeta(nextParallelPool) : null;

  const bodyInner = `
    <div class="text-[11px] t-mut flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular">
      <span>${calc.activePower ? '' : (isStaminaPool ? `${pMeta.icon} ` : (isMlpPool ? '🧠 ' : (calc.atkShield ? '🛡️ ' : '🗡️ ')))}<strong>${esc(calc.weaponName)}</strong>${calc.ammoName ? ` + 🎯 ${esc(calc.ammoName)}` : ''}</span>
      <span>•</span>
      <span>${calc.isFixedDmg ? 'Fester Wert:' : 'Grundschaden:'} ${calc.isFixedDmg ? '' : `<strong class="text-emerald-300">${calc.eg} EG</strong>`}${calc.powerDmgBonus ? ` <strong class="text-acc">${calc.isFixedDmg ? calc.powerDmgBonus : (calc.powerDmgBonus > 0 ? `+ ${calc.powerDmgBonus}` : `− ${Math.abs(calc.powerDmgBonus)}`)} ${esc(String(calc.activePower?.name || '').trim() || (COMBAT.powerKind === 'augment' ? 'Augment' : 'Kraft'))}</strong>` : ''}${(calc.pwDmgOut?.items||[]).map(pd=>` <strong class="text-rose-300">${pd.val > 0 ? `+ ${pd.val}` : `− ${Math.abs(pd.val)}`} ${esc(pd.srcName)}</strong>`).join('')}${(!isStaminaPool ? (calc.fxParts||[]) : []).map(p=>` <strong class="text-amber-200">+ ${p.val} ${esc(p.name)}</strong>`).join('')}${calc.critBonus ? ' <strong class="text-amber-300">+ 2 Krit</strong>' : ''}${hitEntry.isBlocked ? ' <span class="text-amber-300">(Geblockt • kein Krit)</span>' : ''}</span>
    </div>
    ${critBannerHtml}
    ${blockedBannerHtml}
    ${wpMismatchBanner}

    ${isStaminaPool ? `<div class="pt-1.5 border-t border-white/10 min-w-0">
      <div class="text-[11px] font-bold ${calc.pool === 'ap' ? 'text-amber-300/90' : 'text-sky-300/90'} flex items-center gap-1.5"><span>${pMeta.icon}</span><span>${pMeta.label}-Abzug – keine Trefferzone, keine Rüstung (manuell anpassbar). Überschuss unter 0 verursacht ×2 ${pMeta.overflowLabel}-Verlust.</span></div>
    </div>` : (isMlpPool ? `<div class="pt-1.5 border-t border-white/10 min-w-0">
      <div class="text-[11px] font-bold text-indigo-300/90 flex items-center gap-1.5"><span>🧠</span><span>Mentalschaden (mLP) – keine Trefferzone; es wirkt ausschließlich mentale Rüstung (mRP).</span></div>
    </div>` : `<div class="space-y-1.5 pt-1.5 border-t border-white/10 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="text-[10px] font-extrabold t-mut uppercase tracking-wider">🎯 Trefferzone${hitEntry.isBlocked&&hitEntry.blockZoneUsed?` <span class="normal-case px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-black">🛡️ Blockzone: ${esc(calc.fullZoneName)}${hitEntry.blockZoneRoll&&hitEntry.blockZoneRoll.total>1?` • 🎲 ${hitEntry.blockZoneRoll.roll}/${hitEntry.blockZoneRoll.total}`:''}${hitEntry.blockZoneSource?` (${esc(hitEntry.blockZoneSource)})`:''}</span>`:(hitEntry.isBlocked?` <span class="normal-case px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-black">🛡️ Geblockt (alle Zonen)</span>${hitEntry.aimedZone?` <span class="normal-case px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-black">Gezielt: ${esc(hitEntry.aimedZone)}</span>`:''}`:(hitEntry.aimedZone?` <span class="normal-case px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-black">Gezielt: ${esc(hitEntry.aimedZone)}</span>`:''))}${hitEntry.lastHzRoll !== null ? ` • W100 = <strong class="text-amber-300">${hitEntry.lastHzRoll}</strong>` : ''}</span>
        <div class="flex flex-wrap items-center gap-1">
          ${hitEntry.isBlocked&&hitEntry.blockZoneUsed&&hitEntry.blockZoneRoll&&hitEntry.blockZoneRoll.total>1?`<button type="button" data-action="combat-reroll-blockzone" ${hiAttr} data-tip="Würfelt erneut zufällig unter den ${hitEntry.blockZoneRoll.total} Blockzonen (${esc((hitEntry.blockZoneRoll.candidates||[]).join(', '))})" class="btn py-0.5 px-2 text-[11px] font-extrabold border-cyan-400/60 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25">🎲 Blockzone neu</button>`:''}
          <button type="button" data-action="combat-roll-hz" ${hiAttr} class="btn py-0.5 px-2 text-[11px] font-extrabold border-amber-400/55 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25">${hitEntry.lastHzRoll !== null ? '🎲 Neu würfeln' : '🎯 Trefferzone auswürfeln'}</button>
        </div>
      </div>
      <div class="flex flex-wrap gap-1 min-w-0">${zoneBtnsHtml}</div>
      ${subZoneSectionHtml}
    </div>`)}

    <div class="space-y-1.5 pt-1.5 border-t border-white/10 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="text-[10px] font-extrabold t-mut uppercase tracking-wider">${isStaminaPool ? `${pMeta.icon} Ziel-Ressource` : (calc.activePower && !calc.weapon && !calc.atkShield ? '✨ Schadenstyp' : '⚔️ Schadensart &amp; Waffenschaden')}</span>
          ${hitEntry.dmgTypeReason?`<span class="px-1.5 py-0.5 rounded bg-acc-soft border bdr-acc text-acc text-[10px] font-extrabold">${esc(hitEntry.dmgTypeReason)}</span>`:''}
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          ${!isStaminaPool ? `<button type="button" data-action="combat-toggle-multi-dmgtype" ${hiAttr} data-tip="Mehrfachauswahl für Schadenstypen umschalten (z. B. Energie + Schnitt gleichzeitig)" class="btn py-0.5 px-1.5 text-[10px] font-extrabold ${isMultiTypeMode ? 'border-amber-400/70 bg-amber-500/20 text-amber-200' : 'opacity-75 hover:opacity-100'}">${isMultiTypeMode ? '☑' : '☐'} Mehrfach</button>` : ''}
          <div class="inline-flex flex-wrap rounded-lg p-0.5 bg-black/25 border bdr-line text-[10px]">
            <button type="button" data-action="combat-set-pool" ${hiAttr} data-pool="lp" class="px-1.5 py-0.5 rounded font-black ${calc.pool === 'lp' ? 'bg-rose-500/30 text-rose-200' : 't-mut'}">❤️ LP</button>
            <button type="button" data-action="combat-set-pool" ${hiAttr} data-pool="mlp" class="px-1.5 py-0.5 rounded font-black ${calc.pool === 'mlp' ? 'bg-purple-500/30 text-purple-200' : 't-mut'}">🧠 mLP</button>
            <button type="button" data-action="combat-set-pool" ${hiAttr} data-pool="ap" class="px-1.5 py-0.5 rounded font-black ${calc.pool === 'ap' ? 'bg-amber-500/30 text-amber-200' : 't-mut'}">⚡ AP</button>
            <button type="button" data-action="combat-set-pool" ${hiAttr} data-pool="map" class="px-1.5 py-0.5 rounded font-black ${calc.pool === 'map' ? 'bg-sky-500/30 text-sky-200' : 't-mut'}">🔷 mAP</button>
          </div>
          ${nextParallelMeta ? `<button type="button" data-action="combat-add-parallel-pool" ${hiAttr} data-pool="${nextParallelMeta.key}" data-tip="Fügt zusätzlich parallelen ${nextParallelMeta.icon} ${nextParallelMeta.label}-Abzug für diesen Treffer hinzu" class="btn py-0.5 px-1.5 text-[10px] font-black border-purple-400/55 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25">+ ${nextParallelMeta.icon} ${nextParallelMeta.label}</button>` : ''}
        </div>
      </div>
      ${!isStaminaPool ? `<div class="flex flex-wrap gap-1 min-w-0">${dmgTypeBtnsHtml}</div>` : ''}
      ${verheerendHtml}
      ${mehrfachschussHtml}
      ${noZonePool ? '' : blockToggleHtml}
    </div>

    <div class="grid ${hideTarget ? 'grid-cols-1' : 'grid-cols-2'} gap-2 pt-1.5 border-t border-white/10 tabular">
      <div class="subcard p-1.5 flex items-center justify-between gap-1 min-w-0">
        <span class="text-[10px] font-extrabold t-mut truncate">${isStaminaPool ? `${pMeta.label}-Abzug ±` : 'Schaden ±'}</span>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" data-action="combat-dmg-step" ${hiAttr} data-d="-1" class="btn w-6 h-6 p-0 text-xs font-black">−</button>
          <span class="text-xs font-black min-w-[24px] text-center ${calc.dmgMod > 0 ? 'text-rose-300' : calc.dmgMod < 0 ? 'text-emerald-300' : ''}">${fmtSign(calc.dmgMod)}</span>
          <button type="button" data-action="combat-dmg-step" ${hiAttr} data-d="1" class="btn w-6 h-6 p-0 text-xs font-black">+</button>
        </div>
      </div>
      ${hideTarget ? '' : `<div class="subcard p-1.5 flex items-center justify-between gap-1 min-w-0">
        <span class="text-[10px] font-extrabold t-mut truncate">${isStaminaPool ? 'Reduktion ±' : 'Rüstung ±'}</span>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" data-action="combat-armor-step" ${hiAttr} data-d="-1" class="btn w-6 h-6 p-0 text-xs font-black">−</button>
          <span class="text-xs font-black min-w-[24px] text-center ${calc.armor.manualMod > 0 ? 'text-emerald-300' : calc.armor.manualMod < 0 ? 'text-rose-300' : ''}">${fmtSign(calc.armor.manualMod)}</span>
          <button type="button" data-action="combat-armor-step" ${hiAttr} data-d="1" class="btn w-6 h-6 p-0 text-xs font-black">+</button>
        </div>
      </div>`}
    </div>

    ${armorSectionHtml}

    <div class="p-2.5 rounded-xl border-2 ${calc.isCrit ? 'border-amber-400/80 bg-amber-500/12' : calc.finalDmg > 0 ? (isStaminaPool ? 'border-amber-400/70 bg-amber-500/12' : 'border-rose-500/70 bg-rose-500/15') : 'border-emerald-500/50 bg-emerald-500/10'} text-center space-y-1.5 tabular">
      <div class="text-[11px] t-mut break-words">${esc(hideTarget ? buildHiddenEnemyDmgFormula(calc) : calc.formula)}</div>
      <div class="text-2xl sm:text-3xl font-black ${calc.finalDmg > 0 ? (isStaminaPool ? (calc.pool === 'ap' ? 'text-amber-300' : 'text-sky-300') : 'text-rose-300') : 'text-emerald-300'}">${isStaminaPool ? pMeta.icon : '💥'} ${calc.finalDmg} ${calc.poolLbl} ${isStaminaPool ? 'Verlust' : 'Endschaden'}</div>
      ${thresholdSectionHtml}
    </div>

    ${statusBoxHtml}

    ${ammoBtnHtml}
    ${applyActionsHtml}
    <button type="button" data-action="combat-post-feed" ${hiAttr} class="btn ${hitEntry.posted ? 'btn-ok' : 'btn-pri'} w-full py-1.5 px-3 text-xs font-black">${hitEntry.posted ? '✓ Im Live-Feed gepostet (erneut senden)' : (isMulti ? `📡 Treffer #${hitEntry.rollIdx || (hitIdx + 1)} in Live-Feed posten` : '📡 Schaden in Live-Feed posten')}</button>
  `;

  if(!isMulti) return { calc, html: bodyInner };

  const rollLbl = hitEntry.rollVal ? `Wurf ${hitEntry.rollVal}` : '';
  const handBadgeHtml = hitEntry.handRole
    ? `<span class="px-1.5 py-0.2 rounded text-[10px] font-black shrink-0 ${hitEntry.handRole === 'off' ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50' : 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'}">${hitEntry.handRole === 'off' ? '🤚 NH' : '🖐️ HH'}</span>`
    : '';
  const hitWpShortHtml = hitEntry.handRole
    ? `<span class="text-xs font-black text-rose-100 truncate max-w-[140px]">${esc(calc.weaponName)}</span>`
    : `<span class="text-xs font-black text-rose-200">Treffer #${hitEntry.rollIdx || (hitIdx + 1)}</span>`;
  const hitHdr = `<div class="flex items-center justify-between gap-2 min-w-0">
    <button type="button" data-action="combat-hit-toggle-collapse" ${hiAttr} class="flex flex-wrap items-center gap-1.5 text-left min-w-0 flex-1 cursor-pointer">
      <span class="text-xs font-black text-rose-400 w-3 shrink-0">${hitEntry.collapsed ? '▸' : '▾'}</span>
      ${handBadgeHtml}
      ${hitWpShortHtml}
      <span class="px-1.5 py-0.2 rounded text-[10px] font-black shrink-0 ${pMeta.badgeCls}">${pMeta.icon} ${pMeta.label}</span>
      ${rollLbl ? `<span class="text-[10px] font-bold t-mut tabular">(${rollLbl} • ${calc.eg} EG)</span>` : ''}
      ${!noZonePool && hitEntry.isBlocked ? `<span class="px-1.5 py-0.2 rounded text-[10px] font-black bg-amber-500/25 text-amber-200 border border-amber-400/50 shrink-0">🛡️ GEBLOCKT (3 EG)</span>` : ''}
      ${calc.isCrit ? `<span class="px-1.5 py-0.2 rounded text-[10px] font-black bg-amber-500 text-slate-950 shrink-0">★ KRIT +2</span>` : ''}
      <span class="text-[10px] font-bold ${isMlpPool ? 'text-indigo-300' : isStaminaPool ? 'text-amber-300' : 'text-acc'} truncate">${noZonePool ? pMeta.icon : '🎯'} ${esc(calc.fullZoneName)}</span>
    </button>
    <span class="px-2 py-0.5 rounded-md ${pMeta.pillCls} text-white text-[11px] font-black tabular shrink-0">${calc.finalDmg} ${calc.poolLbl}</span>
  </div>`;

  return {
    calc,
    html: `<div class="rounded-xl p-2.5 border ${calc.isCrit ? 'border-amber-400/65 bg-amber-500/5' : 'bdr-line bg-black/20'} space-y-2 min-w-0">
      ${hitHdr}
      ${hitEntry.collapsed ? '' : `<div class="space-y-2.5 pt-1.5 border-t border-white/10 min-w-0">${bodyInner}</div>`}
    </div>`
  };
}

export function renderCombatDamageBox(){
  if(!COMBAT.active || !COMBAT.hitOk) return '';
  const hits = getCombatHits();
  const effHits = hits.length ? hits : [COMBAT];
  const isMulti = effHits.length > 1;
  const rendered = effHits.map((h, idx) => renderSingleCombatHitBodyHtml(h, idx, isMulti));
  const calcs = rendered.map(r => r.calc);
  const c0 = calcs[0];
  const targetIsEnemy = Boolean(COMBAT.targetCharId && isEnemySheet(COMBAT.targetCharId));
  const totalsByPool = { lp: 0, mlp: 0, ap: 0, map: 0 };
  calcs.forEach(c => { if(totalsByPool[c.pool] !== undefined) totalsByPool[c.pool] += c.finalDmg; });
  const totalParts = SINGLE_COMBAT_POOLS.filter(pk => totalsByPool[pk] > 0).map(pk => `${totalsByPool[pk]} ${getCombatPoolMeta(pk).label}`);
  const totalBadgeTxt = totalParts.length ? totalParts.join(' / ') : `0 ${c0.poolLbl}`;

  const hdr = `<div class="flex items-center justify-between gap-2 min-w-0">
    <button type="button" data-action="combat-toggle-collapse" class="flex items-center gap-1.5 text-left min-w-0 flex-1 cursor-pointer">
      <span class="text-xs font-black text-rose-400 w-3.5 shrink-0">${COMBAT.collapsed ? '▸' : '▾'}</span>
      <span class="text-xs font-black text-rose-300 truncate">💥 Schadens- &amp; Rüstungsrechner${isMulti ? ` (${effHits.length} Treffer)` : ''}</span>
      ${c0.targetName ? `<span class="st-chip ${targetIsEnemy ? 'is-npc' : 'is-acc'} truncate max-w-[160px]">→ ${esc(c0.targetName)}${targetIsEnemy ? ' (NSC)' : ''}</span>` : ''}
    </button>
    <div class="flex items-center gap-1.5 shrink-0">
      <span class="px-2 py-0.5 rounded-md bg-rose-600/85 text-white text-[11px] font-black tabular">${isMulti ? `Σ ${totalBadgeTxt}` : `${c0.finalDmg} ${c0.poolLbl}`}</span>
      <button type="button" data-action="combat-close" aria-label="Rechner ausblenden" class="btn w-6 h-6 p-0 text-[10px] font-black">✕</button>
    </div>
  </div>`;

  if(COMBAT.collapsed){
    return `<div id="combatDamageBox" class="subcard p-2.5 border-2 border-rose-500/50 bg-rose-500/5 min-w-0">${hdr}</div>`;
  }

  if(!isMulti){
    return `<div id="combatDamageBox" class="subcard p-3 border-2 border-rose-500/50 bg-rose-500/5 space-y-2.5 min-w-0">
      ${hdr}
      ${rendered[0].html}
    </div>`;
  }

  const canDirect = canDirectApplyCombatDamage(COMBAT.targetCharId);
  const sumDmg = totalsByPool.lp + totalsByPool.mlp + totalsByPool.ap + totalsByPool.map;
  const hasPendingCombinedStatuses = effHits.some(h => Array.isArray(h?.statusOffers) && h.statusOffers.some(st => st && st.checked !== false && !st.autoApplied));
  const canSendCombined = sumDmg > 0 || hasPendingCombinedStatuses;
  const lpHitCnt = effHits.filter(h => normCombatPool(h.pool) === 'lp').length;
  const multiSummaryBar = `<div class="p-2.5 rounded-xl border border-rose-400/55 bg-rose-500/12 space-y-2 tabular min-w-0">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="text-xs font-black text-rose-200">💥 Gesamtschaden (${effHits.length} Treffer): <span class="text-base text-rose-300">${totalBadgeTxt}</span></div>
      ${lpHitCnt > 0 ? `<button type="button" data-action="combat-roll-all-hz" class="btn py-1 px-2.5 text-[11px] font-extrabold border-amber-400/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25">🎯 ${lpHitCnt === 1 ? 'LP-Zone würfeln' : `Alle ${lpHitCnt} LP-Zonen würfeln`}</button>` : ''}
    </div>
    <div class="flex flex-wrap gap-1 text-[10px] font-bold">
      ${calcs.map((c, i) => {
        const tag = c.hit.handRole ? `${c.hit.handRole === 'off' ? '🤚 NH' : '🖐️ HH'} ${c.weaponName}` : `#${c.hit.rollIdx || (i + 1)}`;
        return `<span class="px-1.5 py-0.5 rounded border ${c.isCrit ? 'border-amber-400/70 bg-amber-500/20 text-amber-200' : 'bdr-line bg-black/30'}">${esc(tag)}: ${esc(c.fullZoneName)} → <strong class="text-rose-300">${c.finalDmg} ${c.poolLbl}</strong>${c.isCrit ? ' ★' : ''}</span>`;
      }).join('')}
    </div>
    <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
      ${COMBAT.targetCharId ? `<button type="button" data-action="combat-send-combined-offer" ${!canSendCombined ? 'disabled' : ''} class="btn flex-1 py-1.5 px-2.5 text-xs font-black border-rose-400/60 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30">${sumDmg > 0 ? (targetIsEnemy ? '💥 Gesamt an SL senden' : '💥 Gesamt an Ziel senden') : '✨ Status-Vorschlag senden'}</button>` : ''}
      ${(COMBAT.targetCharId && canDirect) ? `<button type="button" data-action="combat-apply-combined-direct" ${(!canSendCombined || COMBAT.combinedDirectApplying) ? 'disabled' : ''} class="btn flex-1 py-1.5 px-2.5 text-xs font-black border-amber-400/65 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30">${COMBAT.combinedDirectApplying ? '⏳ Wende an...' : (sumDmg > 0 ? '⚡ Gesamt direkt abziehen (SL)' : '⚡ Status anwenden (SL)')}</button>` : ''}
      <button type="button" data-action="combat-post-all-feed" class="btn ${COMBAT.combinedPosted ? 'btn-ok' : 'btn-pri'} flex-1 py-1.5 px-2.5 text-xs font-black">${COMBAT.combinedPosted ? '✓ Gesamt gepostet' : '📡 Gesamt in Live-Feed'}</button>
    </div>
    ${COMBAT.combinedOfferNote ? `<div class="text-[11px] font-extrabold px-2.5 py-1.5 rounded-lg border break-words ${COMBAT.combinedOfferStatus === 'applied' ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200' : COMBAT.combinedOfferStatus === 'declined' ? 'border-amber-400/50 bg-amber-500/10 text-amber-200' : 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'}">${esc(COMBAT.combinedOfferNote)}</div>` : ''}
    ${(COMBAT.combinedDirectAppliedNote && COMBAT.combinedDirectAppliedNote !== COMBAT.combinedOfferNote) ? `<div class="text-[11px] font-extrabold px-2.5 py-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/15 text-emerald-200 break-words">${esc(COMBAT.combinedDirectAppliedNote)}</div>` : ''}
  </div>`;

  return `<div id="combatDamageBox" class="subcard p-3 border-2 border-rose-500/50 bg-rose-500/5 space-y-2.5 min-w-0">
    ${hdr}
    ${multiSummaryBar}
    <div class="space-y-2 min-w-0">
      ${rendered.map(r => r.html).join('')}
    </div>
  </div>`;
}

export function addParallelPoolToCombatHit(hitIdx = 0, requestedPool = ''){
  const hits = getCombatHits();
  const base = hits[hitIdx];
  if(!base) return false;
  const fallbackPool = base.pool === 'mlp' ? 'lp' : base.pool === 'ap' ? 'map' : base.pool === 'map' ? 'ap' : 'mlp';
  const otherPool = SINGLE_COMBAT_POOLS.includes(requestedPool) ? requestedPool : fallbackPool;
  if(hits.some(h => h && h.rollIdx === base.rollIdx && normCombatPool(h.pool) === otherPool)) return false;
  const isLob = isLobbyNeutralDice();
  const activePower = (!isLob && COMBAT.powerId) ? findPwItem(COMBAT.powerKind || 'power', COMBAT.powerId) : null;
  const pwRollIdx = Math.max(0, toInt(COMBAT.powerRollIdx, 0));
  const rawPowerMeta = activePower ? getPowerActionRollMeta(activePower, null, S, pwRollIdx) : null;
  const powerMeta = (rawPowerMeta && rawPowerMeta.enabled && rawPowerMeta.dealsEgDmg) ? rawPowerMeta : null;
  const baseWpId = (base.weaponId !== undefined && base.weaponId !== null) ? base.weaponId : COMBAT.weaponId;
  const baseShId = (base.shieldId !== undefined && base.shieldId !== null) ? base.shieldId : COMBAT.shieldId;
  const baseAmmoId = (base.ammoId !== undefined && base.ammoId !== null) ? base.ammoId : COMBAT.ammoId;
  const baseAttrKey = (base.attrKey !== undefined && base.attrKey !== null && base.attrKey !== '') ? base.attrKey : COMBAT.attrKey;
  const weapon = (!isLob && baseWpId) ? (S.weapons || []).find(w => w.id === baseWpId) : null;
  const atkShield = (!isLob && !weapon && baseShId) ? (S.armors || []).find(a => a.id === baseShId && isArmorShield(a)) : null;
  const ammo = (!isLob && weapon && weapon.wType === 'ranged')
    ? (baseAmmoId ? (S.ammos || []).find(a => a.id === baseAmmoId) : getEffectiveWeaponAmmo(weapon, S))
    : null;
  const tags = getWeaponAllTags(weapon || atkShield, ammo);
  const opts = getCombatDamageOptions({ powerMeta, weapon, atkShield, ammo, attrKey: baseAttrKey, tags, pool: otherPool });
  const otherMeta = getCombatPoolMeta(otherPool);
  let defKeys = [];
  if(otherMeta.isStamina){
    defKeys = [opts[0]?.key || (otherPool === 'ap' ? 'stamina_ap' : 'stamina_map')];
  }else if(otherPool === 'mlp'){
    const pref = (powerMeta?.replaceDmgTypeMlp && powerMeta.dmgTypesMlp?.length)
      ? powerMeta.dmgTypesMlp
      : (Array.isArray(weapon?.dmgTypesMlp) && weapon.dmgTypesMlp.length ? weapon.dmgTypesMlp : []);
    defKeys = pref.length ? pref.map(l => dmgTypeLabelToOpt(l, 0).key) : [opts[0]?.key || dmgTypeLabelToOpt('Stress', 0).key];
  }else{
    const pref = (powerMeta?.replaceDmgType && powerMeta.dmgTypes?.length) ? powerMeta.dmgTypes : [];
    defKeys = pref.length ? pref.map(l => dmgTypeLabelToOpt(l, 0).key) : [opts[0]?.key || 'cut'];
  }
  const noZoneOther = otherMeta.noZone;
  const cloneHit = {
    ...base,
    id: 'hit_' + uid(),
    pool: otherPool,
    applyApOverflow: true,
    zoneName: noZoneOther ? '' : (base.zoneName || ''),
    subZoneName: noZoneOther ? '' : (base.subZoneName || ''),
    lastHzRoll: noZoneOther ? null : base.lastHzRoll,
    lastSubHzRoll: noZoneOther ? null : base.lastSubHzRoll,
    aimedZone: noZoneOther ? '' : (base.aimedZone || ''),
    blockShieldId: noZoneOther ? '' : (base.blockShieldId || ''),
    blockShieldName: noZoneOther ? '' : (base.blockShieldName || ''),
    blockItemRed: noZoneOther ? false : Boolean(base.blockItemRed),
    blockZoneUsed: noZoneOther ? false : Boolean(base.blockZoneUsed),
    blockZoneSource: noZoneOther ? '' : (base.blockZoneSource || ''),
    dmgType: defKeys[0],
    dmgTypes: [...defKeys],
    multiDmgTypes: defKeys.length > 1,
    dmgTypeReason: `Parallel: ${otherMeta.label}-${otherMeta.isStamina ? 'Abzug' : 'Schaden'}`,
    dmgMod: 0,
    armorMod: 0,
    posted: false,
    offerId: '',
    offerStatus: '',
    offerNote: '',
    directApplying: false,
    directAppliedNote: '',
    collapsed: false
  };
  COMBAT.hits.splice(hitIdx + 1, 0, cloneHit);
  COMBAT.combinedPosted = false;
  COMBAT.combinedOfferId = '';
  COMBAT.combinedOfferStatus = '';
  COMBAT.combinedOfferNote = '';
  COMBAT.combinedDirectAppliedNote = '';
  syncLegacyCombatFields();
  return true;
}

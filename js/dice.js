import {
  ATTRS, CRIT_SEQ, WIN_DEFAULTS, DEF_HZ, HZ_SIZE_OPTS
} from './constants.js';
import {
  $, uid, esc, toInt, fmtSign
} from './utils.js';
import {
  hooks
} from './ui-hooks.js';
import {
  applyWinFrame, renderWinCtrlBtns, renderWinResizeHandles, getCampaigns, isUserInCampaign, canManageCampaign, getActiveLiveCampaignId, getCampaignFilteredDiceFeed, getInitiativeCampaignsForChar, isCharInCampaignInitiative, captureScrollState, restoreScrollState, toast, logChron, save, getWeaponSubtype, isWeaponMassiv, isWeaponBlockable, isArmorShield, hasNoPrimaryBlockZone, getEffectiveBlockZoneLabel, getShieldBlockZones, normDmgType, normDmgPool, expandDmgPools, getPowerRollCount, findStatusDef, getStatusSpecKeys, getStatusSpecStacksForKey, statusSpecMatchesRollIdx, guardStatusOpsNoConflict, getMeleeAttrDmgType, getDmgTypeLabel, isPowerAvailableInActiveForm, S, D, COMBAT, LD, diceLogs, isMobileLayout, UI, LIVE_TAB_ID, CLOUD, getCharCampaignId, isEnemySheet, getEnemyMeta, isEnemyDiceVisibleInCampaign, canSeeEnemyInDice, canUserViewCampaignTarget, shouldHideOpponentDetails
} from './state.js';
import {
  calcActiveMods, getAdvDisForContext, getWeaponRollMeta, getShieldRollMeta, getPowerActionRollMeta, getRollablePowersList, findPwItem, formatPwUseCosts, parseStatusTokens, getSheetShields, getSheetBlockOptions, resolveCombatItemByRef, formatBlockModShort, formatBlockModLong, getWeaponDualWieldInfo, getHandAllocationInfo, fmtAdvSrcLines, getAttrTot, getSkBonus, getCharSizeInfo, getRelativeSizeHitMod, normHitZoneSize, getHitZoneSizeMeta, evalEqStatVal, evalDynamicFormula
} from './calc.js';
import {
  renderLobbyLiveDiceHtml, publishLiveRoll, broadcastSheetStatuses, formatSecretRollSummary, isSecretRollActive, getCachedForeignSheet, getForeignSheetLoadedAt, isForeignSheetLoading, getForeignSheetError, fetchForeignCharacterSheet, fetchLobbyList
} from './cloud.js';
import {
  renderDiceMagazineStripHtml, getEffectiveWeaponAmmo
} from './magazines.js';
import { getCampaignInitiative, getActiveInitiativeCampaignId } from './initiative.js';
import { mirrorEntryFx, fxLeftLabel, applyPowerRollDeployment, getActiveStatusSpecs, buildStatusOfferPayloadEntry, syncStatusOpsToTarget, rollTargetSaveTest, applyStatusFromDeployOrOffer, beginDeploy, needsDeployPrompt, detachStatusTimer } from './fx.js';
export const getCSkVal=()=>D.cSkill==='custom'?toInt(D.cCustom):toInt(D.cSkill);
export const getDSkVal=()=>D.dSkill==='custom'?toInt(D.dCustom):toInt(D.dSkill);
export const getEffC=()=>D.cMode==='direct'?toInt(D.cDirect):toInt(D.cAttr)+getCSkVal();
export function getActiveDiceCampaignId(){
  if(isLobbyNeutralDice()) return getActiveLiveCampaignId();
  const charId=String(S?.charId||'').trim();
  if(isEnemySheet(S)){
    const meta=getEnemyMeta(S);
    const activeIniCamps=charId?getInitiativeCampaignsForChar(charId,{activeOnly:true,visibleOnly:false}):[];
    const anyIniCamps=charId?getInitiativeCampaignsForChar(charId,{activeOnly:false,visibleOnly:false}):[];
    if(CLOUD.activeCampaignId&&(activeIniCamps.includes(CLOUD.activeCampaignId)||meta.campaignIds.includes(CLOUD.activeCampaignId))){
      return CLOUD.activeCampaignId;
    }
    if(activeIniCamps.length) return activeIniCamps[0];
    if(CLOUD.activeCampaignId&&anyIniCamps.includes(CLOUD.activeCampaignId)) return CLOUD.activeCampaignId;
    if(meta.campaignIds.length) return meta.campaignIds[0];
    if(anyIniCamps.length) return anyIniCamps[0];
    return getActiveLiveCampaignId();
  }
  const ownCamp=getCharCampaignId(charId);
  if(CLOUD.registry?.initiatives?.[ownCamp]?.active) return ownCamp;
  if(charId){
    const activeIniCamps=getInitiativeCampaignsForChar(charId,{activeOnly:true,visibleOnly:false});
    if(activeIniCamps.length){
      if(CLOUD.activeCampaignId&&activeIniCamps.includes(CLOUD.activeCampaignId)) return CLOUD.activeCampaignId;
      return activeIniCamps[0];
    }
  }
  return ownCamp;
}
export function getCampaignOpponents(){
  const activeCamp=getActiveDiceCampaignId();
  const isGm=canManageCampaign(activeCamp);
  const seen=new Set();
  const list=[];
  const pushItem=(id,name,isEnemy,diceVisible)=>{
    const cid=String(id||'').trim();
    if(!cid||seen.has(cid)) return;
    seen.add(cid);
    list.push({
      id:cid,
      name:String(name||(isEnemy?'Unbenannter Gegner':'Unbenannter Held')).trim()||(isEnemy?'Unbenannter Gegner':'Unbenannter Held'),
      isSelf:Boolean(!UI.inLobby&&S?.charId&&cid===S.charId),
      isEnemy:Boolean(isEnemy),
      diceVisible:Boolean(diceVisible)
    });
  };
  (CLOUD.list||[]).forEach(c=>{
    if(!c||!c.id||seen.has(c.id)) return;
    if(isEnemySheet(c.id)){
      if(!canSeeEnemyInDice(c.id,activeCamp)) return;
      const inIni=isCharInCampaignInitiative(c.id,activeCamp,{activeOnly:!isGm,visibleOnly:!isGm});
      pushItem(c.id,c.name,true,isEnemyDiceVisibleInCampaign(c.id,activeCamp)||inIni);
      return;
    }
    const inIni=isCharInCampaignInitiative(c.id,activeCamp,{activeOnly:!isGm,visibleOnly:!isGm});
    if(!inIni&&!canUserViewCampaignTarget(c,activeCamp,{includeInitiative:false})) return;
    pushItem(c.id,c.name,false,true);
  });
  // Falls ein Initiative-Teilnehmer noch nicht in CLOUD.list steht, direkt aus der Initiative übernehmen
  const iniSt=CLOUD.registry?.initiatives?.[activeCamp];
  if(iniSt&&Array.isArray(iniSt.entries)&&(isGm||iniSt.active)){
    iniSt.entries.forEach(e=>{
      if(!e||!e.charId||seen.has(e.charId)) return;
      if(!isGm&&e.hidden) return;
      const isEn=Boolean(e.isEnemy||isEnemySheet(e.charId));
      pushItem(e.charId,e.name,isEn,true);
    });
  }
  if(!UI.inLobby&&S?.charId&&!seen.has(S.charId)){
    if(!isEnemySheet(S)||canSeeEnemyInDice(S.charId,activeCamp)){
      pushItem(
        S.charId,
        String(S.profile?.name||'').trim()||(isEnemySheet(S)?'Aktiver Gegner':'Aktiver Charakter'),
        isEnemySheet(S),
        isEnemySheet(S)?isEnemyDiceVisibleInCampaign(S.charId,activeCamp):true
      );
    }
  }
  return list.sort((a,b)=>{
    if(a.isEnemy!==b.isEnemy) return a.isEnemy?-1:1;
    if(a.isSelf!==b.isSelf) return a.isSelf?1:-1;
    return a.name.localeCompare(b.name,'de');
  });
}
function findOppSkillByKeywords(oppSheet,keywords){
  const skills=(oppSheet?.skills||[]).filter(s=>s&&String(s.name||'').trim());
  if(!skills.length) return null;
  for(const kw of keywords){
    const exact=skills.find(s=>{
      const low=String(s.name||'').trim().toLowerCase();
      const base=low.replace(/\s*\([^)]*\)\s*$/,'').trim();
      return low===kw||base===kw;
    });
    if(exact) return exact;
  }
  for(const kw of keywords){
    const partial=skills.find(s=>String(s.name||'').trim().toLowerCase().includes(kw));
    if(partial) return partial;
  }
  return null;
}
function findDefaultOppCombatItem(oppSheet,preset){
  if(preset==='block'){
    const {shields,blockWeapons}=getSheetBlockOptions(oppSheet);
    if(shields.length) return {kind:'shield',item:shields[0],ref:`shield:${shields[0].id}`};
    if(blockWeapons.length) return {kind:'weapon',item:blockWeapons[0],ref:blockWeapons[0].id};
    return null;
  }
  const weapons=(oppSheet?.weapons||[]).filter(Boolean);
  if(weapons.length){
    const melee=weapons.find(w=>w.wType!=='ranged');
    const pick=melee||weapons[0];
    return {kind:'weapon',item:pick,ref:pick.id};
  }
  if(preset==='attack'){
    const shields=getSheetShields(oppSheet);
    if(shields.length) return {kind:'shield',item:shields[0],ref:`shield:${shields[0].id}`};
  }
  return null;
}
export function selectDiceOpponent(charId,{force=false,silent=true}={}){
  const id=String(charId||'').trim();
  const changed=D.oppCharId!==id;
  D.oppCharId=id;
  if(changed){
    D.oppWeaponId='';
    D.oppSkillId='';
    D.oppSitActive={};
    D.aimSizeOvr='auto';
  }
  if(id) fetchForeignCharacterSheet(id,{force,silent});
  renderDice();
}
export function activateVsCharMode(){
  D.dMode='character';
  const normCat=D.wRollCat==='Parade'?'Parieren':D.wRollCat;
  if(normCat==='Trefferwurf'){
    D.oppKind='preset';
    if(!['dodge','parry','block'].includes(D.oppPreset)) D.oppPreset='dodge';
  }else if(normCat==='Parieren'||normCat==='Blocken'||normCat==='Ausweichen'){
    D.oppKind='preset';
    D.oppPreset='attack';
  }else if(!['preset','attr','skill'].includes(D.oppKind)){
    D.oppKind='attr';
  }
  const opps=getCampaignOpponents();
  if(!opps.length&&!(CLOUD.list||[]).length){
    fetchLobbyList(true).then(()=>{
      if(D.dMode==='character'&&!D.oppCharId){
        const nextOpps=getCampaignOpponents();
        const pick=nextOpps.find(o=>!o.isSelf)||nextOpps[0];
        if(pick) selectDiceOpponent(pick.id,{force:false,silent:true});
        else if(D.open) renderDice();
      }
    });
  }else if(!D.oppCharId||!opps.some(o=>o.id===D.oppCharId)){
    const pick=opps.find(o=>!o.isSelf)||opps[0];
    if(pick){
      D.oppCharId=pick.id;
      D.oppWeaponId='';
      D.oppSkillId='';
      D.oppSitActive={};
      fetchForeignCharacterSheet(pick.id,{force:false,silent:true});
    }
  }else if(D.oppCharId){
    fetchForeignCharacterSheet(D.oppCharId,{force:false,silent:true});
  }
  applyDiceAutoAdvDis(false);
  renderDice();
}
export function getDefaultOppConfig(){
  return {
    kind:['preset','attr','skill','manual'].includes(D.oppKind)?D.oppKind:'preset',
    preset:['dodge','parry','block','attack'].includes(D.oppPreset)?D.oppPreset:'dodge',
    attrKey:ATTRS.some(a=>a.k===D.oppAttrKey)?D.oppAttrKey:'GW',
    skillId:'',
    weaponId:'',
    manualDiff:toInt(D.oppManualDiff,40),
    sitActive:{},
    advAdj:0,
    disAdj:0
  };
}
export function ensureOppConfig(charId){
  const id=String(charId||'').trim();
  if(!id) return getDefaultOppConfig();
  if(!D.oppConfigs||typeof D.oppConfigs!=='object') D.oppConfigs={};
  if(!D.oppConfigs[id]||typeof D.oppConfigs[id]!=='object'){
    D.oppConfigs[id]=getDefaultOppConfig();
  }
  const c=D.oppConfigs[id];
  if(!c.sitActive||typeof c.sitActive!=='object') c.sitActive={};
  return c;
}
export function getActiveMultiFocusId(){
  const ids=Array.isArray(D.oppCharIds)?D.oppCharIds.filter(Boolean):[];
  if(!ids.length) return '';
  if(D.oppFocusId&&ids.includes(D.oppFocusId)) return D.oppFocusId;
  if(D.oppCharId&&ids.includes(D.oppCharId)){ D.oppFocusId=D.oppCharId; return D.oppFocusId; }
  D.oppFocusId=ids[0];
  return D.oppFocusId;
}
export function syncDFromOppConfig(charId){
  const c=ensureOppConfig(charId);
  D.oppKind=c.kind||'preset';
  D.oppPreset=c.preset||'dodge';
  D.oppAttrKey=c.attrKey||'GW';
  D.oppSkillId=c.skillId||'';
  D.oppWeaponId=c.weaponId||'';
  D.oppManualDiff=toInt(c.manualDiff,40);
  D.oppSitActive={...(c.sitActive||{})};
}
export function syncFocusedOppConfigFromD(){
  if(!D.oppMultiMode) return;
  const fid=getActiveMultiFocusId();
  if(!fid) return;
  const c=ensureOppConfig(fid);
  c.kind=['preset','attr','skill','manual'].includes(D.oppKind)?D.oppKind:'preset';
  c.preset=['dodge','parry','block','attack'].includes(D.oppPreset)?D.oppPreset:'dodge';
  c.attrKey=ATTRS.some(a=>a.k===D.oppAttrKey)?D.oppAttrKey:'GW';
  c.skillId=String(D.oppSkillId||'');
  c.weaponId=String(D.oppWeaponId||'');
  c.manualDiff=toInt(D.oppManualDiff,40);
  c.sitActive={...(D.oppSitActive||{})};
}
export function setOppConfig(charId,patch={}){
  const id=String(charId||'').trim();
  if(!id) return;
  const c=ensureOppConfig(id);
  Object.assign(c,patch);
  if(patch.sitActive&&typeof patch.sitActive==='object') c.sitActive={...patch.sitActive};
  if(D.oppMultiMode&&id===getActiveMultiFocusId()){
    syncDFromOppConfig(id);
  }
}
export function focusMultiOpp(charId,{fetchIfMissing=true}={}){
  const id=String(charId||'').trim();
  if(!id) return;
  if(!Array.isArray(D.oppCharIds)) D.oppCharIds=[];
  if(!D.oppCharIds.includes(id)) D.oppCharIds.push(id);
  D.oppFocusId=id;
  D.oppCharId=id;
  syncDFromOppConfig(id);
  if(fetchIfMissing&&!getCachedForeignSheet(id)&&id!==S?.charId){
    fetchForeignCharacterSheet(id,{force:false,silent:true});
  }
  applyDiceAutoAdvDis(false);
  renderDice();
}
export function applyOppConfigToAllTargets(sourceCharId=''){
  const ids=Array.isArray(D.oppCharIds)?D.oppCharIds.filter(Boolean):[];
  if(!ids.length) return;
  const srcId=String(sourceCharId||getActiveMultiFocusId()||ids[0]).trim();
  const src=ensureOppConfig(srcId);
  ids.forEach(tid=>{
    if(tid===srcId) return;
    const c=ensureOppConfig(tid);
    c.kind=src.kind;
    c.preset=src.preset;
    c.attrKey=src.attrKey;
    c.manualDiff=toInt(src.manualDiff,40);
    // Reset char-specific weapon/skill/sit so each target auto-picks its own matching gear/skill!
    c.weaponId='';
    c.skillId='';
    c.sitActive={};
  });
  applyDiceAutoAdvDis(false);
  renderDice();
}
export function resolveOpponentComparison(c1Cat='Normaler Test', targetCharIdOverride=null){
  if(D.dMode!=='character') return null;
  const useMulti=Boolean(D.oppMultiMode);
  const charId=String(targetCharIdOverride!==null&&targetCharIdOverride!==undefined
    ?targetCharIdOverride
    :(useMulti?getActiveMultiFocusId():D.oppCharId)||'').trim();
  const listMatch=(CLOUD.list||[]).find(c=>c&&c.id===charId);
  const fallbackName=String(listMatch?.name||'').trim()||(charId&&charId===S?.charId?(String(S.profile?.name||'').trim()||'Aktiver Charakter'):'');
  if(!charId) return {ready:false,charId:'',oppName:'',loading:false,error:''};
  const activeCamp=getActiveDiceCampaignId();
  const isEnemy=isEnemySheet(charId);
  if(isEnemy&&!canSeeEnemyInDice(charId,activeCamp)){
    return {ready:false,charId,oppName:fallbackName||'Gegner',isEnemy:true,hideDetails:true,loading:false,error:'Dieser Gegner ist aktuell nicht für den Würfelassistenten freigeschaltet.'};
  }
  const hideDetails=shouldHideOpponentDetails(charId,activeCamp);
  const oppSheet=getCachedForeignSheet(charId);
  const loading=isForeignSheetLoading(charId);
  const error=getForeignSheetError(charId);
  if(!oppSheet){
    return {ready:false,charId,oppName:fallbackName||'Gegner',isEnemy,hideDetails,loading,error};
  }
  const cfg=useMulti?ensureOppConfig(charId):{
    kind:D.oppKind,
    preset:D.oppPreset,
    attrKey:D.oppAttrKey,
    skillId:D.oppSkillId,
    weaponId:D.oppWeaponId,
    manualDiff:D.oppManualDiff,
    sitActive:D.oppSitActive||{},
    advAdj:0,
    disAdj:0
  };
  const oppM=calcActiveMods(oppSheet);
  const oppName=String(oppSheet?.profile?.name||'').trim()||fallbackName||'Unbenannter Gegner';
  const rawKind=['preset','attr','skill','manual'].includes(cfg.kind)?cfg.kind:'preset';
  const oppKind=(hideDetails&&rawKind==='skill')?'preset':rawKind;
  const oppPreset=['dodge','parry','block','attack'].includes(cfg.preset)?cfg.preset:'dodge';
  const oppSkills=(oppSheet?.skills||[]).filter(Boolean);
  const oppWeapons=(oppSheet?.weapons||[]).filter(Boolean);

  let attrKey='GW', attrVal=0, sk=null, skBonus=0, oppWeapon=null, oppShield=null, oppVal=0, oppRollCat='Normaler Test', oppShortLabel='', oppBreak='';
  const effOppWeaponId=hideDetails?'':String(cfg.weaponId||'');
  const effOppSkillId=hideDetails?'':String(cfg.skillId||'');

  if(oppKind==='manual'){
    oppVal=toInt(cfg.manualDiff,40);
    oppRollCat='Manuell';
    oppShortLabel=`Schw. ${oppVal} (Manuell)`;
    oppBreak=`${oppName} • Manuelle Schwierigkeit = ${oppVal}`;
  }else if(oppKind==='preset'){
    if(oppPreset==='dodge'){
      attrKey='GW';
      attrVal=getAttrTot('GW',oppM,oppSheet);
      sk=effOppSkillId==='__none__'?null:(effOppSkillId?oppSkills.find(s=>s.id===effOppSkillId):null)||findOppSkillByKeywords(oppSheet,['ausweichen','abwehr']);
      if(effOppSkillId==='__none__') sk=null;
      skBonus=sk?getSkBonus(sk):0;
      oppVal=attrVal+skBonus;
      oppRollCat='Ausweichen';
      oppShortLabel=`Ausweichen ${oppVal}`;
      oppBreak=sk?`${oppName} • Ausweichen: GW ${attrVal} ${fmtSign(skBonus)} ${sk.name} = ${oppVal}`:`${oppName} • Ausweichen: GW ${attrVal} = ${oppVal}`;
    }else if(oppPreset==='parry'){
      const picked=(effOppWeaponId==='__none__')?null:(resolveCombatItemByRef(effOppWeaponId,oppSheet)||findDefaultOppCombatItem(oppSheet,'parry'));
      oppWeapon=picked?.kind==='weapon'?picked.item:null;
      attrKey='PR';
      attrVal=getAttrTot('PR',oppM,oppSheet);
      if(effOppSkillId==='__none__'){
        sk=null;
      }else{
        sk=(effOppSkillId?oppSkills.find(s=>s.id===effOppSkillId):null)||findOppSkillByKeywords(oppSheet,['parieren','parade'])||(oppWeapon?.skillId?skillsFind(oppSkills,oppWeapon.skillId):null);
      }
      skBonus=sk?getSkBonus(sk):0;
      oppVal=attrVal+skBonus;
      oppRollCat='Parieren';
      const wNm=oppWeapon?(String(oppWeapon.name||'').trim()||getWeaponSubtype(oppWeapon.wType).label):'';
      oppShortLabel=`Parieren ${oppVal}`;
      oppBreak=`${oppName} • Parieren${wNm?` (${wNm})`:''}: PR ${attrVal}${sk?` ${fmtSign(skBonus)} ${sk.name}`:''} = ${oppVal}`;
    }else if(oppPreset==='block'){
      let picked=(effOppWeaponId==='__none__')?null:resolveCombatItemByRef(effOppWeaponId,oppSheet);
      if(picked&&picked.kind==='weapon'&&!isWeaponBlockable(picked.item)) picked=null;
      if(!picked&&effOppWeaponId!=='__none__') picked=findDefaultOppCombatItem(oppSheet,'block');
      if(picked?.kind==='shield') oppShield=picked.item;
      else if(picked?.kind==='weapon') oppWeapon=picked.item;
      attrKey=oppShield?(ATTRS.some(a=>a.k===oppShield.wAttr)?oppShield.wAttr:'ST'):'ST';
      attrVal=getAttrTot(attrKey,oppM,oppSheet);
      if(effOppSkillId==='__none__'){
        sk=null;
      }else{
        sk=(effOppSkillId?oppSkills.find(s=>s.id===effOppSkillId):null)
          ||(oppShield?.skillId?skillsFind(oppSkills,oppShield.skillId):null)
          ||findOppSkillByKeywords(oppSheet,['blocken','schildblock'])
          ||(oppWeapon?.skillId?skillsFind(oppSkills,oppWeapon.skillId):null);
      }
      skBonus=sk?getSkBonus(sk):0;
      oppVal=attrVal+skBonus;
      oppRollCat='Blocken';
      const itNm=oppShield
        ?`🛡️ ${String(oppShield.name||'').trim()||'Schild'}`
        :(oppWeapon?(String(oppWeapon.name||'').trim()||getWeaponSubtype(oppWeapon.wType).label):'');
      oppShortLabel=`Blocken ${oppVal}`;
      oppBreak=`${oppName} • Blocken${itNm?` (${itNm})`:''}: ${attrKey} ${attrVal}${sk?` ${fmtSign(skBonus)} ${sk.name}`:''} = ${oppVal}`;
    }else{
      const picked=(effOppWeaponId==='__none__')?null:(resolveCombatItemByRef(effOppWeaponId,oppSheet)||findDefaultOppCombatItem(oppSheet,'attack'));
      if(picked?.kind==='shield') oppShield=picked.item;
      else if(picked?.kind==='weapon') oppWeapon=picked.item;
      const meta=oppShield?getShieldRollMeta(oppShield,oppM,oppSheet):(oppWeapon?getWeaponRollMeta(oppWeapon,oppM,oppSheet):null);
      attrKey=meta?meta.attrKey:'PR';
      attrVal=getAttrTot(attrKey,oppM,oppSheet);
      if(effOppSkillId==='__none__'){
        sk=null;
      }else{
        sk=(effOppSkillId?oppSkills.find(s=>s.id===effOppSkillId):null)||(meta?.sk||null);
      }
      skBonus=sk?getSkBonus(sk):0;
      oppVal=attrVal+skBonus;
      oppRollCat='Trefferwurf';
      const wNm=oppShield
        ?`🛡️ ${String(oppShield.name||'').trim()||'Schild'}`
        :(oppWeapon?(String(oppWeapon.name||'').trim()||getWeaponSubtype(oppWeapon.wType).label):'Angriff');
      oppShortLabel=`${wNm} ${oppVal}`;
      oppBreak=`${oppName} • ${wNm}: ${attrKey} ${attrVal}${sk?` ${fmtSign(skBonus)} ${sk.name}`:''} = ${oppVal}`;
    }
  }else if(oppKind==='skill'){
    sk=(effOppSkillId?oppSkills.find(s=>s.id===effOppSkillId):null)||oppSkills[0]||null;
    attrKey=sk?(ATTRS.some(a=>a.k===sk.linkedAttr)?sk.linkedAttr:'PR'):(ATTRS.some(a=>a.k===cfg.attrKey)?cfg.attrKey:'PR');
    attrVal=getAttrTot(attrKey,oppM,oppSheet);
    skBonus=sk?getSkBonus(sk):0;
    oppVal=attrVal+skBonus;
    oppRollCat='Normaler Test';
    oppShortLabel=sk?`${sk.name} ${oppVal}`:`${attrKey} ${oppVal}`;
    oppBreak=sk?`${oppName} • ${sk.name}: ${attrKey} ${attrVal} ${fmtSign(skBonus)} = ${oppVal}`:`${oppName} • ${attrKey} = ${oppVal}`;
  }else{
    attrKey=ATTRS.some(a=>a.k===cfg.attrKey)?cfg.attrKey:'GW';
    attrVal=getAttrTot(attrKey,oppM,oppSheet);
    oppVal=attrVal;
    oppRollCat='Normaler Test';
    oppShortLabel=`${attrKey} ${oppVal}`;
    oppBreak=`${oppName} • ${attrKey} = ${oppVal}`;
  }

  const oppDefForOpp=oppRollCat==='Trefferwurf'?(c1Cat==='Parade'?'Parieren':c1Cat):'';
  const ad=oppKind==='manual'
    ?{autoAdv:0,autoDis:0,rawAutoAdv:0,rawAutoDis:0,ignoreDisRemaining:0,src:[],autoCrit:0,critSrc:[],autoRollMod:0,rollModSrc:[],sitOptions:[],matchedPrep:null,pausedPrep:null,powerTargetMod:null,rollTwice:{pick:null,canceled:false,lowestSrc:[],highestSrc:[]}}
    :getAdvDisForContext({
    weaponId:oppWeapon?.id||null,
    shieldId:oppShield?.id||null,
    wRollCat:oppRollCat,
    skillId:sk?.id||null,
    attrKey,
    sitActive:hideDetails?{}:(cfg.sitActive||{}),
    includeInspiration:false,
    includePreparation:true,
    includeActionPreparation:true,
    oppDefenseCat:oppDefForOpp
  },oppM,oppSheet);

  return {
    ready:true,
    charId,
    oppName,
    isEnemy,
    hideDetails,
    oppSheet,
    oppM,
    oppKind,
    oppPreset,
    oppCfg:cfg,
    attrKey,
    attrVal,
    sk,
    skBonus,
    oppWeapon,
    oppShield,
    oppCombatRef:oppShield?`shield:${oppShield.id}`:(oppWeapon?oppWeapon.id:''),
    oppShieldId:oppShield?.id||'',
    oppShieldName:oppShield?(String(oppShield.name||'').trim()||'Schild'):'',
    oppBlockKind:oppShield?'shield':(oppWeapon&&isWeaponBlockable(oppWeapon)?'item':'none'),
    oppVal,
    oppRollCat,
    oppShortLabel,
    oppBreak,
    ad,
    fromLiveResponse:false,
    loading,
    error,
    loadedAt:getForeignSheetLoadedAt(charId),
    isSelf:Boolean(!UI.inLobby&&S?.charId&&charId===S.charId)
  };
}
function skillsFind(list,id){return list.find(s=>s.id===id)||null;}
export const getEffD=()=>{
  if(D.dMode==='character'){
    const opp=resolveOpponentComparison(D.wRollCat||'Normaler Test');
    if(opp&&opp.ready) return opp.oppVal;
  }
  return D.dMode==='breakdown'?toInt(D.dAttr)+getDSkVal():toInt(D.dDirect);
};
export function formatSrcOriginLabel(s){
  if(!s) return 'Quelle';
  if(s.srcKind==='Kraft'||s.srcKind==='Augment') return s.srcName?`${s.srcKind}: ${s.srcName}`:s.srcKind;
  if(s.srcKind==='Rüstung'||s.srcKind==='Schild'||s.srcKind==='Waffe'||s.srcKind==='Ausrüstung') return s.srcName?`${s.srcKind}: ${s.srcName}`:s.srcKind;
  if(s.srcKind==='Statuseffekt') return `Status: ${s.srcName||s.label||'Effekt'}`;
  if(s.srcKind==='Waffen-Tag'||s.srcKind==='Munitions-Tag'||s.srcKind==='Rüstungs-Tag'){
    const tg=s.tagLbl?String(s.tagLbl).replace(/\(\s*(\d+)\s*\)/g,' $1').trim():(s.srcName||'Tag');
    return `${s.srcKind}: ${tg}`;
  }
  if(s.srcKind==='Inspiration') return '✨ Inspiration';
  if(s.srcKind==='Vorbereitung') return `🎯 ${s.srcName||'Vorbereitung'}`;
  if(s.srcKind==='Zielen') return `🎯 ${s.srcName||'Zielen'}`;
  if(s.srcKind==='Größe') return `📏 ${s.srcName||'Größenunterschied'}`;
  if(s.srcKind==='Beidhändig'||s.srcKind==='Mehrhändig') return s.srcName||'Beidhändiger Kampf';
  if(s.srcKind==='Waffenwurf') return `Waffenwurf: ${s.srcName||'Waffe'}`;
  if(s.tagLbl) return String(s.tagLbl).replace(/\(\s*(\d+)\s*\)/g,' $1').trim();
  if(s.isSit) return s.srcName||s.label||'Situativ';
  return s.srcName||s.srcKind||'Effekt';
}
export function formatAdvSrcScope(s){
  if(!s) return '';
  if(s.srcKind==='Vorbereitung'||s.srcKind==='Zielen') return '';
  if(s.scope==='attr'&&s.attrKey) return s.attrKey;
  if(s.scope==='skill') return s.skillName||s.label||'';
  if(s.scope==='dodge') return 'Ausweichen';
  if(s.scope==='parry') return 'Parieren';
  if(s.scope==='block') return 'Blocken';
  if(s.scope==='defense') return 'Abwehr';
  if(s.scope==='parry_block') return 'Parieren/Blocken';
  if(s.scope==='hit') return 'Trefferwurf';
  if(s.scope==='hit_melee') return 'Nahkampf-Treffer';
  if(s.scope==='hit_ranged') return 'Fernkampf-Treffer';
  if(s.scope==='all') return s.srcKind==='Inspiration'?'Nächster Wurf':'Alle Proben';
  const lbl=String(s.label||'').trim(), orig=String(formatSrcOriginLabel(s)||'').trim();
  if(lbl&&lbl.toLowerCase()!==orig.toLowerCase()) return lbl;
  return '';
}
export function buildAdvSrcShortList(T){
  const parts=[];
  (T?.advSrc||[]).forEach(s=>{
    if(!s||!s.val) return;
    if(s.fromOpponent){
      const oppDir=s.oppOrigKind==='dis'?'N':'V';
      const effDir=s.kind==='dis'?'N':'V';
      parts.push(`${fmtSign(s.val)}${effDir} (${s.oppName||'Gegner'} ${fmtSign(s.val)}${oppDir}: ${formatSrcOriginLabel(s)})`);
      return;
    }
    const dir=s.kind==='dis'?'N':'V';
    parts.push(`${fmtSign(s.val)}${dir} (${formatSrcOriginLabel(s)})`);
  });
  if(T?.advAdj) parts.push(`${fmtSign(T.advAdj)}V (Manuell)`);
  if(T?.disAdj) parts.push(`${fmtSign(T.disAdj)}N (Manuell)`);
  return parts;
}
export const isLobbyNeutralDice=()=>Boolean(UI.inLobby);
export function fmtAtkPoolSfx(poolRaw){
  const p = normDmgPool(poolRaw);
  if(p==='mlp') return ' [mLP]';
  if(p==='both') return ' [LP+mLP]';
  if(p==='ap') return ' [AP]';
  if(p==='map') return ' [mAP]';
  if(p==='ap_map') return ' [AP+mAP]';
  return '';
}
export function doesWeaponApplyToPool(weapon, atkPool = D.atkPool, wRollCat = D.wRollCat){
  if(!weapon) return false;
  if(wRollCat !== 'Trefferwurf') return true;
  const targetPools = expandDmgPools(atkPool);
  const wpPools = expandDmgPools(weapon.dmgPool);
  return targetPools.some(tp => wpPools.includes(tp));
}
export function getEffectiveDiceWeaponId(){
  if(isLobbyNeutralDice() || !D.weaponId) return null;
  const w = (S.weapons || []).find(x => x.id === D.weaponId);
  if(!w) return null;
  if(!doesWeaponApplyToPool(w, D.atkPool, D.wRollCat)) return null;
  return w.id;
}
export function getEffectiveDiceShieldId(){
  if(isLobbyNeutralDice() || !D.shieldId) return null;
  const sh = (S.armors || []).find(x => x && x.id === D.shieldId && isArmorShield(x));
  if(!sh) return null;
  if(!doesWeaponApplyToPool(sh, D.atkPool, D.wRollCat)) return null;
  return sh.id;
}
export function getEffectiveDicePower(M=null){
  if(isLobbyNeutralDice() || !D.powerId) return null;
  const kind = D.powerKind === 'augment' ? 'augment' : 'power';
  const item = findPwItem(kind, D.powerId);
  if(!item || !item.actionRoll?.enabled || !isPowerAvailableInActiveForm(item, S, kind === 'augment')) return null;
  const rollCount = getPowerRollCount(item);
  const rollIdx = Math.max(0, Math.min(rollCount - 1, toInt(D.powerRollIdx, 0)));
  const meta = getPowerActionRollMeta(item, M, S, rollIdx);
  return { kind, item, meta, rollIdx, rollCount };
}
export function resetDiceToLobbyNeutral(){
  hooks.resetCombatState?.();
  D.weaponId=null; D.shieldId=null; D.powerKind=null; D.powerId=null; D.powerRollIdx=0; D.skillId=null; D.attrKey=null; D.wRollCat='Normaler Test'; D.atkPool='lp'; D.dualWieldOvr='off'; D.dwOffWeaponId=''; D.dwMainSit={}; D.dwOffSit={}; D.dwMainAdvAdj=0; D.dwMainDisAdj=0; D.dwOffAdvAdj=0; D.dwOffDisAdj=0; D.aimActive=false; D.aimZone=''; D.aimSizeOvr='auto'; D.wpEditOpen=false; D.sitActive={}; D.oppSitActive={}; D.prepPaused=false; D.critOff=0; D.advAdj=0; D.disAdj=0; D.adv=0; D.dis=0;
  D.label='Freie Probe (Lobby)';
  D.cMode='direct'; D.cDirect=50; D.cAttr=50; D.cSkill='0';
  D.dMode='direct'; D.dDirect=40; D.oppCharId=''; D.oppMultiMode=false; D.oppCharIds=[]; D.oppConfigs={}; D.oppFocusId=''; D.lastMultiOutcomes=[]; D.multiCombatByTid={};
  D._lobbyNeutral=true;
}
export function exitLobbyNeutralDice(){
  D._lobbyNeutral=false;
  if(D.label==='Freie Probe (Lobby)') D.label='Freie Probe';
}
export function ensureLobbyNeutralDiceOnOpen(){
  if(isLobbyNeutralDice()&&(!D._lobbyNeutral||D.weaponId||D.shieldId||D.powerId||D.skillId||D.attrKey)){
    resetDiceToLobbyNeutral();
  }
}
export function resolveDiceAimInfo(opp=null){
  const targetZones=(opp?.ready&&Array.isArray(opp.oppSheet?.hitZones)&&opp.oppSheet.hitZones.length)?opp.oppSheet.hitZones:DEF_HZ;
  const rawZone=String(D.aimZone||'').trim();
  const matchedZone=rawZone
    ?targetZones.find(z=>String(z?.zone||'').trim().toLowerCase()===rawZone.toLowerCase())
    :null;
  const zoneObj=matchedZone||targetZones.find(z=>normHitZoneSize(z?.size,z?.zone)==='groß')||targetZones[0]||DEF_HZ[1];
  const zoneName=String(zoneObj?.zone||'Rumpf').trim()||'Rumpf';
  const baseMeta=getHitZoneSizeMeta(zoneObj?.size,zoneName);
  const ovr=['groß','normal','klein'].includes(D.aimSizeOvr)?D.aimSizeOvr:'auto';
  const effMeta=ovr!=='auto'?getHitZoneSizeMeta(ovr,zoneName):baseMeta;
  const isOvr=Boolean(ovr!=='auto'&&effMeta.key!==baseMeta.key);
  return {
    active:Boolean(D.aimActive),
    zones:targetZones,
    zoneObj,
    zoneName,
    baseMeta,
    ovr,
    effMeta,
    isOvr,
    mod:effMeta.mod
  };
}
export function applyDiceAutoAdvDis(resetManual=false,M=isLobbyNeutralDice()?{testTh:0}:calcActiveMods(),opts={}){
  const previewOnly=Boolean(opts&&opts.previewOnly);
  const targetCharIdOverride=(opts&&opts.targetCharId!==undefined)?opts.targetCharId:null;
  if(resetManual&&!previewOnly){D.advAdj=0;D.disAdj=0;}
  const normCat=D.wRollCat==='Parade'?'Parieren':D.wRollCat;
  const effCat=['Normaler Test','Trefferwurf','Parieren','Blocken','Ausweichen'].includes(normCat)?normCat:(D.weaponId?'Trefferwurf':D.shieldId?'Blocken':'Normaler Test');
  if(!previewOnly) D.wRollCat=effCat;
  const effPw=getEffectiveDicePower(M);
  const effWeaponId=(opts&&opts.weaponId!==undefined)?opts.weaponId:((effPw&&!effPw.meta.useWeapon)?null:getEffectiveDiceWeaponId());
  const effShieldId=(opts&&opts.shieldId!==undefined)?opts.shieldId:((effPw&&!effPw.meta.useWeapon)?null:getEffectiveDiceShieldId());
  const effSkillId=(opts&&opts.skillId!==undefined)?opts.skillId:(D.skillId||null);
  const effAttrKey=(opts&&opts.attrKey!==undefined)?opts.attrKey:(D.attrKey||null);
  const effSitActive=(opts&&opts.sitActive!==undefined)?opts.sitActive:(D.sitActive||{});
  const effDwOvr=(opts&&opts.dualWieldOvr!==undefined)?opts.dualWieldOvr:(D.dualWieldOvr||'off');
  const opp=D.dMode==='character'?resolveOpponentComparison(effCat,targetCharIdOverride):null;
  const oppDefCat=(opp&&opp.ready)?opp.oppRollCat:'';
  if(!isLobbyNeutralDice()){
    const iniNow=getCampaignInitiative(getActiveInitiativeCampaignId());
    (iniNow.entries||[]).forEach(e=>{ if(e&&e.charId===S.charId) mirrorEntryFx(e,S); });
  }
  const r1=isLobbyNeutralDice()
    ?{autoAdv:0,autoDis:0,rawAutoAdv:0,rawAutoDis:0,ignoreDisRemaining:0,src:[],autoCrit:0,critSrc:[],autoRollMod:0,rollModSrc:[],sitOptions:[],matchedPrep:null,pausedPrep:null,powerTargetMod:null,rollTwice:{pick:null,canceled:false,lowestSrc:[],highestSrc:[]}}
    :getAdvDisForContext({weaponId:effWeaponId,shieldId:effShieldId,powerKind:effPw?effPw.kind:null,powerId:effPw?effPw.item.id:null,powerRollIdx:effPw?effPw.rollIdx:toInt(D.powerRollIdx,0),wRollCat:effCat,skillId:effSkillId,attrKey:effAttrKey,sitActive:effSitActive,dualWieldOvr:effDwOvr,includeInspiration:opts.includeInspiration!==undefined?Boolean(opts.includeInspiration):true,includePreparation:opts.includePreparation!==undefined?Boolean(opts.includePreparation):true,includeActionPreparation:opts.includeActionPreparation!==undefined?Boolean(opts.includeActionPreparation):true,prepPaused:Boolean(D.prepPaused),oppDefenseCat:oppDefCat},M);
  const isDmgOrHit=effCat==='Trefferwurf'||Boolean(effPw?.meta?.dealsEgDmg);
  if(isDmgOrHit){
    const vsId=(opp&&opp.charId)?opp.charId:((D.dMode==='character'&&D.oppCharId)?D.oppCharId:(COMBAT.targetCharId||''));
    if(vsId){
      const seen=new Set();
      const add=fx=>{
        if(!fx?.adv||fx.adv.scope!=='vsHit'||toInt(fx.left,0)<=0) return;
        const key=String(fx.id||`${fx.kind}:${fx.powerId}`);
        if(seen.has(key)) return;
        seen.add(key);
        const n=Math.max(1,toInt(fx.adv.n,1));
        const dis=fx.adv.kind!=='adv';
        if(fx.adv.situativ){
          const sitKey=`vshitsit_${key.replace(/[^a-z0-9_-]+/gi,'')}`;
          const sitLabel=String(fx.adv.sitLabel||fx.name||'Treffer gegen Ziel').trim();
          const on=Boolean((effSitActive||{})[sitKey]);
          (r1.sitOptions||(r1.sitOptions=[])).push({
            sitKey,
            sitLabel:`🎯 ${sitLabel}`,
            adv:dis?0:n,
            dis:dis?n:0,
            rawDis:dis?n:0,
            reduceDis:0,
            counterNote:'',
            active:on,
            items:[{srcName:fx.name||'Ziel-Effekt',label:`Treffer gegen Ziel (${fx.mode&&fx.mode!=='manual'?fxLeftLabel(fx):'∞'})`}]
          });
          if(on){
            if(dis){ r1.autoDis=(r1.autoDis||0)+n; r1.rawAutoDis=(r1.rawAutoDis||0)+n; }
            else { r1.autoAdv=(r1.autoAdv||0)+n; r1.rawAutoAdv=(r1.rawAutoAdv||0)+n; }
            (r1.src||(r1.src=[])).push({val:n,kind:dis?'dis':'adv',scope:'hit',isSit:true,label:`${sitLabel} (Treffer gegen Ziel)`,srcName:fx.name||'Effekt',srcKind:'Ziel'});
          }
          return;
        }
        if(dis){ r1.autoDis=(r1.autoDis||0)+n; r1.rawAutoDis=(r1.rawAutoDis||0)+n; }
        else { r1.autoAdv=(r1.autoAdv||0)+n; r1.rawAutoAdv=(r1.rawAutoAdv||0)+n; }
        (r1.src||(r1.src=[])).push({val:n,kind:dis?'dis':'adv',scope:'hit',label:'Treffer gegen Ziel',srcName:fx.name||'Effekt',srcKind:'Ziel'});
      };
      const cur=getCampaignInitiative(getActiveInitiativeCampaignId());
      (cur.entries||[]).forEach(e=>{ if(e&&e.charId===vsId) (e.fx||[]).forEach(add); });
      const tgt=vsId===S.charId?S:getCachedForeignSheet(vsId);
      (tgt?.activeFx||[]).forEach(add);
    }
  }
  let c1AutoAdv=r1.autoAdv||0;
  let c1AutoDis=r1.autoDis||0;
  let c1RawAutoAdv=r1.rawAutoAdv||0;
  let c1RawAutoDis=r1.rawAutoDis||0;
  const c1AdvSrc=[...(r1.src||[])];
  const isAimCapable=isDmgOrHit&&expandDmgPools(D.atkPool).includes('lp');
  const aimInfo=isAimCapable?resolveDiceAimInfo(opp):null;
  if(isAimCapable&&aimInfo&&aimInfo.active){
    const ovrSfx=aimInfo.isOvr?' • Overwrite':'';
    if(aimInfo.mod>0){
      c1AutoAdv+=aimInfo.mod;
      c1RawAutoAdv+=aimInfo.mod;
      c1AdvSrc.push({val:aimInfo.mod,kind:'adv',scope:'hit',label:`${aimInfo.zoneName} (${aimInfo.effMeta.label}${ovrSfx})`,srcName:`Zielen: ${aimInfo.zoneName} (${aimInfo.effMeta.label}${ovrSfx})`,srcKind:'Zielen'});
    }else if(aimInfo.mod<0){
      const dAbs=Math.abs(aimInfo.mod);
      c1AutoDis+=dAbs;
      c1RawAutoDis+=dAbs;
      c1AdvSrc.push({val:dAbs,kind:'dis',scope:'hit',label:`${aimInfo.zoneName} (${aimInfo.effMeta.label}${ovrSfx})`,srcName:`Zielen: ${aimInfo.zoneName} (${aimInfo.effMeta.label}${ovrSfx})`,srcKind:'Zielen'});
    }
  }
  let oppAutoAdv=(opp&&opp.ready)?(opp.ad.autoAdv||0):0;
  let oppAutoDis=(opp&&opp.ready)?(opp.ad.autoDis||0):0;
  let oppRawAutoAdv=(opp&&opp.ready)?(opp.ad.rawAutoAdv||opp.ad.autoAdv||0):0;
  let oppRawAutoDis=(opp&&opp.ready)?(opp.ad.rawAutoDis||opp.ad.autoDis||0):0;
  const oppAdvSrc=(opp&&opp.ready)?(opp.ad.src||[]).map(s=>({...s,fromOpponent:true,oppName:opp.oppName,oppOrigKind:s.kind,kind:s.kind==='dis'?'adv':'dis'})):[];
  if(r1.powerTargetMod&&r1.powerTargetMod.val>0){
    const ptm=r1.powerTargetMod;
    if(opp&&opp.ready){
      if(ptm.kind==='dis'){
        oppAutoDis+=ptm.val;
        oppRawAutoDis+=ptm.val;
        oppAdvSrc.push({val:ptm.val,kind:'adv',oppOrigKind:'dis',fromOpponent:true,oppName:opp.oppName,scope:'action',label:`gegen ${ptm.srcName}`,srcName:`${ptm.srcName} (Ziel)`,srcKind:ptm.srcKind});
      }else{
        oppAutoAdv+=ptm.val;
        oppRawAutoAdv+=ptm.val;
        oppAdvSrc.push({val:ptm.val,kind:'dis',oppOrigKind:'adv',fromOpponent:true,oppName:opp.oppName,scope:'action',label:`gegen ${ptm.srcName}`,srcName:`${ptm.srcName} (Ziel)`,srcKind:ptm.srcKind});
      }
    }else{
      if(ptm.kind==='dis'){
        c1AutoAdv+=ptm.val;
        c1RawAutoAdv+=ptm.val;
        c1AdvSrc.push({val:ptm.val,kind:'adv',scope:'action',label:`Ziel +${ptm.val}N`,srcName:ptm.srcName,srcKind:ptm.srcKind});
      }else{
        c1AutoDis+=ptm.val;
        c1RawAutoDis+=ptm.val;
        c1AdvSrc.push({val:ptm.val,kind:'dis',scope:'action',label:`Ziel +${ptm.val}V`,srcName:ptm.srcName,srcKind:ptm.srcKind});
      }
    }
  }
  if(opp&&opp.ready&&opp.oppSheet&&opp.oppKind!=='manual'){
    const selfSheet=isLobbyNeutralDice()?null:S;
    if(isDmgOrHit){
      const sz=getRelativeSizeHitMod(selfSheet,opp.oppSheet);
      if(sz.diff>0){
        c1AutoAdv+=sz.diff;
        c1RawAutoAdv+=sz.diff;
        c1AdvSrc.push({val:sz.diff,kind:'adv',scope:'hit',label:`${sz.atkInfo.formatted} vs. ${sz.targetInfo.formatted}`,srcName:`Größe (${sz.atkInfo.lvlStr} vs. ${sz.targetInfo.lvlStr})`,srcKind:'Größe'});
      }else if(sz.diff<0){
        const dAbs=Math.abs(sz.diff);
        c1AutoDis+=dAbs;
        c1RawAutoDis+=dAbs;
        c1AdvSrc.push({val:dAbs,kind:'dis',scope:'hit',label:`${sz.atkInfo.formatted} vs. ${sz.targetInfo.formatted}`,srcName:`Größe (${sz.atkInfo.lvlStr} vs. ${sz.targetInfo.lvlStr})`,srcKind:'Größe'});
      }
    }else if(opp.oppRollCat==='Trefferwurf'){
      const oppSz=getRelativeSizeHitMod(opp.oppSheet,selfSheet);
      if(oppSz.diff>0){
        oppAutoAdv+=oppSz.diff;
        oppRawAutoAdv+=oppSz.diff;
        oppAdvSrc.push({val:oppSz.diff,kind:'dis',oppOrigKind:'adv',fromOpponent:true,oppName:opp.oppName,scope:'hit',label:`${oppSz.atkInfo.formatted} vs. ${oppSz.targetInfo.formatted}`,srcName:`Größe (${oppSz.atkInfo.lvlStr} vs. ${oppSz.targetInfo.lvlStr})`,srcKind:'Größe'});
      }else if(oppSz.diff<0){
        const dAbs=Math.abs(oppSz.diff);
        oppAutoDis+=dAbs;
        oppRawAutoDis+=dAbs;
        oppAdvSrc.push({val:dAbs,kind:'adv',oppOrigKind:'dis',fromOpponent:true,oppName:opp.oppName,scope:'hit',label:`${oppSz.atkInfo.formatted} vs. ${oppSz.targetInfo.formatted}`,srcName:`Größe (${oppSz.atkInfo.lvlStr} vs. ${oppSz.targetInfo.lvlStr})`,srcKind:'Größe'});
      }
    }
  }
  const ignoreRem=Math.max(0,toInt(r1.ignoreDisRemaining,0));
  const totalAutoAdv=c1AutoAdv+oppAutoDis;
  const totalAutoDis=Math.max(0,(c1AutoDis+oppAutoAdv)-ignoreRem);
  const perTgtAdvAdj=(D.oppMultiMode&&opp?.ready&&opp.oppCfg)?toInt(opp.oppCfg.advAdj,0):0;
  const perTgtDisAdj=(D.oppMultiMode&&opp?.ready&&opp.oppCfg)?toInt(opp.oppCfg.disAdj,0):0;
  const baseAdvAdj=(opts&&opts.advAdj!==undefined)?toInt(opts.advAdj,0):toInt(D.advAdj,0);
  const baseDisAdj=(opts&&opts.disAdj!==undefined)?toInt(opts.disAdj,0):toInt(D.disAdj,0);
  const effAdv=Math.max(0,totalAutoAdv+baseAdvAdj+perTgtAdvAdj);
  const effDis=Math.max(0,totalAutoDis+baseDisAdj+perTgtDisAdj);
  if(!previewOnly){
    D.adv=effAdv;
    D.dis=effDis;
  }
  // Combine attacker rollTwice with inverted opponent rollTwice (opp highest -> attacker lowest, opp lowest -> attacker highest)
  const selfRt=r1.rollTwice||{pick:null,canceled:false,lowestSrc:[],highestSrc:[]};
  const oppRt=(opp&&opp.ready&&opp.oppKind!=='manual'&&opp.ad?.rollTwice)?opp.ad.rollTwice:{pick:null,canceled:false,lowestSrc:[],highestSrc:[]};
  const combinedLow=[...(selfRt.lowestSrc||[]),...(oppRt.highestSrc||[]).map(x=>({...x,srcName:`${opp.oppName}: ${x.srcName}`,fromOpponent:true}))];
  const combinedHigh=[...(selfRt.highestSrc||[]),...(oppRt.lowestSrc||[]).map(x=>({...x,srcName:`${opp.oppName}: ${x.srcName}`,fromOpponent:true}))];
  const combRtCanceled=Boolean(combinedLow.length&&combinedHigh.length);
  const combinedRollTwice={
    pick:combRtCanceled?null:(combinedLow.length?'lowest':(combinedHigh.length?'highest':null)),
    canceled:combRtCanceled,
    lowestSrc:combinedLow,
    highestSrc:combinedHigh
  };
  const oppRollMod=(opp&&opp.ready&&opp.oppKind!=='manual')?toInt(opp.ad?.autoRollMod,0):0;
  const oppRollModSrc=(opp&&opp.ready&&opp.oppKind!=='manual'&&Array.isArray(opp.ad?.rollModSrc))
    ?opp.ad.rollModSrc.map(rm=>({...rm,val:-toInt(rm.val,0),srcName:`${opp.oppName}: ${rm.srcName}`,fromOpponent:true}))
    :[];
  const combinedRollMod=toInt(r1.autoRollMod,0)-oppRollMod;
  const combinedRollModSrc=[...(r1.rollModSrc||[]),...oppRollModSrc];
  return {
    ...r1,
    aimInfo,
    c1AutoAdv,
    c1AutoDis,
    c1AdvSrc,
    opp,
    oppAutoAdv,
    oppAutoDis,
    oppAdvSrc,
    oppSitOptions:(opp&&opp.ready)?(opp.ad.sitOptions||[]):[],
    autoAdv:totalAutoAdv,
    autoDis:totalAutoDis,
    rawAutoAdv:c1RawAutoAdv+oppRawAutoDis,
    rawAutoDis:c1RawAutoDis+oppRawAutoAdv,
    effAdv,
    effDis,
    perTgtAdvAdj,
    perTgtDisAdj,
    autoRollMod:combinedRollMod,
    rollModSrc:combinedRollModSrc,
    rollTwice:combinedRollTwice,
    src:[...c1AdvSrc,...oppAdvSrc]
  };
}
export function calcRollAdvDis(M=isLobbyNeutralDice()?{testTh:0}:calcActiveMods(),opts={}){
  const r=applyDiceAutoAdvDis(false,M,opts);
  return {...r,effAdv:r.effAdv,effDis:r.effDis};
}
export const calcEgMultiplier = () => 1;
export function calcThreshold(opts={}){
  const previewOnly=Boolean(opts&&opts.previewOnly);
  const isNeutral=isLobbyNeutralDice();
  const M=isNeutral?{testTh:0}:calcActiveMods();
  const ad=calcRollAdvDis(M,opts);
  const cv=(opts&&opts.cv!==undefined)?toInt(opts.cv,0):getEffC();
  const dv=(ad.opp&&ad.opp.ready)?ad.opp.oppVal:getEffD();
  const rawNet=ad.effAdv-ad.effDis, net=Math.max(-5,Math.min(5,rawNet));
  const oppTestTh=(ad.opp&&ad.opp.ready&&ad.opp.oppKind!=='manual')?toInt(ad.opp.oppM?.testTh,0):0;
  const effTh=(M.testTh||0)-oppTestTh;
  const bonus=(net===0?0:Math.sign(net)*(10+(Math.abs(net)-1)*5))+effTh, th=cv+50-dv+bonus;
  const effCritIdx=Math.max(0,Math.min(CRIT_SEQ.length-1,(ad.autoCrit||0)+toInt(D.critOff,0))), effCrit=CRIT_SEQ[effCritIdx];
  const rollTwice=ad.rollTwice||{pick:null,canceled:false,lowestSrc:[],highestSrc:[]};
  const rtOvr=String(D.rollTwiceOvr||'auto');
  const effRollTwice=rtOvr==='off'?null:(rtOvr==='lowest'||rtOvr==='highest'?rtOvr:(rollTwice.pick||null));
  if(!previewOnly) D.crit=effCrit;
  const effAdvAdj=((opts&&opts.advAdj!==undefined)?toInt(opts.advAdj,0):toInt(D.advAdj,0))+toInt(ad.perTgtAdvAdj,0);
  const effDisAdj=((opts&&opts.disAdj!==undefined)?toInt(opts.disAdj,0):toInt(D.disAdj,0))+toInt(ad.perTgtDisAdj,0);
  return {cv,dv,effAdv:ad.effAdv,effDis:ad.effDis,autoAdv:ad.autoAdv,autoDis:ad.autoDis,c1AutoAdv:ad.c1AutoAdv||0,c1AutoDis:ad.c1AutoDis||0,c1AdvSrc:ad.c1AdvSrc||[],opp:ad.opp||null,oppAutoAdv:ad.oppAutoAdv||0,oppAutoDis:ad.oppAutoDis||0,oppAdvSrc:ad.oppAdvSrc||[],oppSitOptions:ad.oppSitOptions||[],advAdj:effAdvAdj,disAdj:effDisAdj,perTgtAdvAdj:toInt(ad.perTgtAdvAdj,0),perTgtDisAdj:toInt(ad.perTgtDisAdj,0),advSrc:ad.src,sitOptions:ad.sitOptions||[],matchedPrep:ad.matchedPrep||null,pausedPrep:ad.pausedPrep||null,aimInfo:ad.aimInfo||null,autoCrit:ad.autoCrit||0,critSrc:ad.critSrc||[],rollMod:ad.autoRollMod||0,rollModSrc:ad.rollModSrc||[],rollTwice,effRollTwice,effCrit,effCritIdx,rawNet,net,bonus,th,egMult:1,effTh,oppTestTh,chance:Math.max(1,Math.min(99,th))};
}
export function resolveDualWieldPair(aw, sheet = S){
  if(!aw) return { canDual:false, isSplitDouble:false, singleOffhand:false, mainWp:null, offWp:null, offCandidates:[], dwInfo:null };
  const dwInfo=getWeaponDualWieldInfo(aw, sheet);
  if(!dwInfo.isDualWield){
    return { canDual:false, isSplitDouble:false, singleOffhand:Boolean(dwInfo.singleOffhand), mainWp:aw, offWp:null, offCandidates:[], dwInfo };
  }
  if(dwInfo.isSplitDouble){
    return { canDual:true, isSplitDouble:true, singleOffhand:false, mainWp:aw, offWp:aw, offCandidates:[aw], dwInfo };
  }
  const all1h=Array.isArray(dwInfo.all1h)&&dwInfo.all1h.length?dwInfo.all1h:[aw,...(dwInfo.peers||[])];
  const prefOffId=String(D.dwOffWeaponId||'').trim();
  let mainWp=aw, offWp=null;
  if(prefOffId&&prefOffId!==aw.id){
    const matchOff=all1h.find(x=>x&&x.id===prefOffId);
    if(matchOff){ mainWp=aw; offWp=matchOff; }
  }
  if(!offWp){
    const peers=all1h.filter(x=>x&&x.id!==aw.id);
    if(aw.hand==='off'&&peers.some(p=>p.hand==='main')){
      mainWp=peers.find(p=>p.hand==='main')||peers[0];
      offWp=aw;
    }else{
      mainWp=aw;
      offWp=peers.find(p=>p.hand==='off')||peers[0]||null;
    }
  }
  const offCandidates=all1h.filter(x=>x&&x.id!==mainWp.id);
  return { canDual:Boolean(mainWp&&offWp), isSplitDouble:false, singleOffhand:Boolean(dwInfo.singleOffhand), mainWp, offWp, offCandidates, dwInfo };
}
export function swapDualWieldHands(){
  if(isLobbyNeutralDice()) return;
  const aw=D.weaponId?(S.weapons||[]).find(x=>x.id===D.weaponId):null;
  const pair=resolveDualWieldPair(aw, S);
  if(!pair.canDual||pair.isSplitDouble||!pair.mainWp||!pair.offWp) return;
  const nextMain=pair.offWp, nextOff=pair.mainWp;
  const tmpSit={...(D.dwMainSit||{})};
  D.dwMainSit={...(D.dwOffSit||{})};
  D.dwOffSit=tmpSit;
  const tmpAdv=toInt(D.dwMainAdvAdj,0), tmpDis=toInt(D.dwMainDisAdj,0);
  D.dwMainAdvAdj=toInt(D.dwOffAdvAdj,0);
  D.dwMainDisAdj=toInt(D.dwOffDisAdj,0);
  D.dwOffAdvAdj=tmpAdv;
  D.dwOffDisAdj=tmpDis;
  D.dwOffWeaponId=nextOff.id;
  selectDiceWeapon(nextMain.id,{preserveDualWield:true});
}
export function selectDiceWeapon(itemRef,{preserveDualWield=false}={}){
  if(isLobbyNeutralDice()) return;
  const ref=String(itemRef||'').trim();
  const curPw=getEffectiveDicePower();
  if(!ref||ref==='__none__'){
    D.weaponId=null;
    D.shieldId=null;
    D.dualWieldOvr='off';
    D.dwOffWeaponId='';
    D.wpEditOpen=false;
    D.sitActive={};
    D.critOff=0;
    syncDiceFromSheet();
    applyDiceAutoAdvDis(false);
    renderDice();
    return;
  }
  if(curPw&&!curPw.meta.useWeapon){
    D.powerKind=null;
    D.powerId=null;
  }
  if(ref.startsWith('shield:')){
    const sid=ref.slice(7);
    const sh=(S.armors||[]).find(x=>x&&x.id===sid&&isArmorShield(x));
    if(!sh) return;
    if(D.wRollCat==='Normaler Test') D.wRollCat='Blocken';
    const sm=getShieldRollMeta(sh);
    D.weaponId=null;
    D.shieldId=sh.id;
    D.dualWieldOvr='off';
    D.dwOffWeaponId='';
    D.critOff=0;
    D.sitActive={};
    if(!curPw||!curPw.meta.useWeapon){
      D.attrKey=sm.attrKey;
      D.skillId=sm.sk?sm.sk.id:null;
      if(D.wRollCat==='Trefferwurf'){
        D.atkPool=normDmgPool(sh.dmgPool);
      }
      D.cMode='breakdown';
      D.cAttr=sm.attrVal;
      if(sm.sk){
        if(['0','10','15','20','30'].includes(String(sm.skBonus))){D.cSkill=String(sm.skBonus);}
        else{D.cSkill='custom';D.cCustom=sm.skBonus;}
      }else{D.cSkill='0';}
      D.cDirect=sm.pool;
    }
    syncDiceFromSheet();
    applyDiceAutoAdvDis(false);
    renderDice();
    return;
  }
  const w=(S.weapons||[]).find(x=>x.id===ref);
  if(!w) return;
  if(D.wRollCat==='Normaler Test') D.wRollCat='Trefferwurf';
  const wm=getWeaponRollMeta(w);
  D.weaponId=w.id;
  D.shieldId=null;
  if(!preserveDualWield){
    D.dualWieldOvr=(D.wRollCat==='Trefferwurf'&&w.hand==='off')?'single_offhand':'off';
    if(D.dwOffWeaponId===w.id) D.dwOffWeaponId='';
  }else if(D.dwOffWeaponId===w.id){
    D.dwOffWeaponId='';
  }
  D.critOff=0;
  D.sitActive={};
  if(!curPw||!curPw.meta.useWeapon){
    D.attrKey=wm.attrKey;
    D.skillId=wm.sk?wm.sk.id:null;
    if(D.wRollCat==='Trefferwurf'){
      D.atkPool=normDmgPool(w.dmgPool);
    }
    D.cMode='breakdown';
    D.cAttr=wm.attrVal;
    if(wm.sk){
      if(['0','10','15','20','30'].includes(String(wm.skBonus))){D.cSkill=String(wm.skBonus);}
      else{D.cSkill='custom';D.cCustom=wm.skBonus;}
    }else{D.cSkill='0';}
    D.cDirect=wm.pool;
  }
  syncDiceFromSheet();
  applyDiceAutoAdvDis(false);
  renderDice();
}
export function openWeaponRoll(weaponId,wRollCat='Trefferwurf'){
  const w=S.weapons.find(x=>x.id===weaponId); if(!w) return;
  const normCat=wRollCat==='Parade'?'Parieren':wRollCat;
  const cat=['Normaler Test','Trefferwurf','Parieren','Blocken','Ausweichen'].includes(normCat)?normCat:'Trefferwurf';
  const wm=getWeaponRollMeta(w);
  D.powerKind=null; D.powerId=null;
  D.oppMultiMode=false; D.lastMultiOutcomes=[]; D.multiCombatByTid={};
  D.weaponId=w.id; D.shieldId=null; D.wRollCat=cat;
  D.dualWieldOvr=(cat==='Trefferwurf'&&w.hand==='off')?'single_offhand':'off';
  D.dwOffWeaponId=''; D.dwMainSit={}; D.dwOffSit={}; D.dwMainAdvAdj=0; D.dwMainDisAdj=0; D.dwOffAdvAdj=0; D.dwOffDisAdj=0;
  D.prepPaused=false; D.critOff=0; D.sitActive={};
  D.atkPool=normDmgPool(w.dmgPool);
  D.attrKey=wm.attrKey; D.skillId=wm.sk?wm.sk.id:null;
  if(D.dMode==='character'){
    D.oppKind='preset';
    if(cat==='Trefferwurf'&&!['dodge','parry','block'].includes(D.oppPreset)) D.oppPreset='dodge';
    else if(cat==='Parieren'||cat==='Blocken'||cat==='Ausweichen') D.oppPreset='attack';
  }
  applyDiceAutoAdvDis(true);
  D.cMode='breakdown'; D.cAttr=wm.attrVal;
  if(wm.sk){
    if(['0','10','15','20','30'].includes(String(wm.skBonus))){D.cSkill=String(wm.skBonus);}
    else{D.cSkill='custom';D.cCustom=wm.skBonus;}
  }else{D.cSkill='0';}
  D.cDirect=wm.pool;
  const wName=String(w.name||'').trim()||getWeaponSubtype(w.wType).label;
  const poolSfx=(cat==='Trefferwurf'?fmtAtkPoolSfx(D.atkPool):'');
  D.label=wm.sk?`${cat}${poolSfx}: ${wName} • ${wm.sk.name} (${fmtSign(wm.skBonus)}) + ${wm.attrKey} (${wm.attrVal})`:`${cat}${poolSfx}: ${wName} • ${wm.attrKey} (${wm.attrVal})`;
  D.open=true;
  hooks.renderHeader?.(); renderDice();
}
export function openShieldRoll(armorId,wRollCat='Blocken'){
  const sh=(S.armors||[]).find(x=>x&&x.id===armorId&&isArmorShield(x)); if(!sh) return;
  const normCat=wRollCat==='Parade'?'Parieren':wRollCat;
  const cat=['Normaler Test','Trefferwurf','Parieren','Blocken','Ausweichen'].includes(normCat)?normCat:'Blocken';
  const sm=getShieldRollMeta(sh);
  D.powerKind=null; D.powerId=null;
  D.oppMultiMode=false; D.lastMultiOutcomes=[]; D.multiCombatByTid={};
  D.weaponId=null; D.shieldId=sh.id; D.wRollCat=cat; D.dualWieldOvr='off'; D.prepPaused=false; D.critOff=0; D.sitActive={};
  D.atkPool=normDmgPool(sh.dmgPool);
  D.attrKey=sm.attrKey; D.skillId=sm.sk?sm.sk.id:null;
  if(D.dMode==='character'){
    D.oppKind='preset';
    if(cat==='Trefferwurf'&&!['dodge','parry','block'].includes(D.oppPreset)) D.oppPreset='dodge';
    else if(cat==='Parieren'||cat==='Blocken'||cat==='Ausweichen') D.oppPreset='attack';
  }
  applyDiceAutoAdvDis(true);
  D.cMode='breakdown'; D.cAttr=sm.attrVal;
  if(sm.sk){
    if(['0','10','15','20','30'].includes(String(sm.skBonus))){D.cSkill=String(sm.skBonus);}
    else{D.cSkill='custom';D.cCustom=sm.skBonus;}
  }else{D.cSkill='0';}
  D.cDirect=sm.pool;
  const shName=String(sh.name||'').trim()||'Schild';
  const poolSfx=(cat==='Trefferwurf'?fmtAtkPoolSfx(D.atkPool):'');
  D.label=sm.sk?`${cat}${poolSfx}: 🛡️ ${shName} • ${sm.sk.name} (${fmtSign(sm.skBonus)}) + ${sm.attrKey} (${sm.attrVal})`:`${cat}${poolSfx}: 🛡️ ${shName} • ${sm.attrKey} (${sm.attrVal})`;
  D.open=true;
  hooks.renderHeader?.(); renderDice();
}
export function openPowerRoll(kind,powerId,opts={}){
  if(isLobbyNeutralDice()) return;
  const k=kind==='augment'?'augment':'power';
  const it=findPwItem(k,powerId);
  if(!it||!it.actionRoll?.enabled) return;
  const rollCount=getPowerRollCount(it);
  const rIdx=Math.max(0,Math.min(rollCount-1,toInt(opts.rollIdx,0)));
  const pm=getPowerActionRollMeta(it,null,S,rIdx);
  const samePower=(D.powerKind===k&&D.powerId===it.id);
  D.powerKind=k;
  D.powerId=it.id;
  D.powerRollIdx=rIdx;
  if(!(opts.keepCostState&&samePower)){
    D.autoSpendPwCost=!opts.skipAutoSpend;
    D.pwCostAlreadySpent=Boolean(opts.skipAutoSpend);
  }
  D.wRollCat=pm.rollCat||'Normaler Test';
  D.atkPool=pm.dealsEgDmg?pm.dmgPool:'lp';
  D.dualWieldOvr='off';
  D.prepPaused=false;
  D.critOff=0;
  D.sitActive={};
  if(pm.useWeapon){
    const picked=pm.ar?.weaponId?(S.weapons||[]).find(x=>x.id===pm.ar.weaponId):null;
    if(picked){ D.weaponId=picked.id; D.shieldId=null; }
    else {
    const curW=D.weaponId?(S.weapons||[]).find(x=>x.id===D.weaponId):null;
    const curSh=D.shieldId?(S.armors||[]).find(a=>a&&a.id===D.shieldId&&isArmorShield(a)):null;
    if(!curW&&!curSh){
      const allW=S.weapons||[];
      const skMatchW=pm.sk?(allW.find(x=>x&&x.equipped!==false&&x.skillId===pm.sk.id)||allW.find(x=>x&&x.skillId===pm.sk.id)):null;
      const eqW=skMatchW||allW.find(x=>x&&x.equipped!==false)||allW[0]||null;
      D.weaponId=eqW?eqW.id:null;
      D.shieldId=null;
    }
    }
  }else{
    D.weaponId=null;
    D.shieldId=null;
    D.wpEditOpen=false;
  }
  const wp=pm.useWeapon&&D.weaponId?(S.weapons||[]).find(x=>x.id===D.weaponId):null;
  const sh=pm.useWeapon&&!wp&&D.shieldId?(S.armors||[]).find(a=>a&&a.id===D.shieldId&&isArmorShield(a)):null;
  const wpMeta=wp?getWeaponRollMeta(wp):(sh?getShieldRollMeta(sh):null);
  const effSk=pm.sk||(pm.useWeapon&&!pm.ar.skillId&&!pm.ar.skillName?wpMeta?.sk||null:null);
  const effAttr=pm.attrKey||(effSk?.linkedAttr)||(pm.useWeapon?wpMeta?.attrKey||'':'');
  D.attrKey=effAttr||null;
  D.skillId=effSk?effSk.id:null;
  D.cMode='breakdown';
  if(pm.oppDefMode==='attr'){
    D.oppKind='attr';
    D.oppAttrKey=ATTRS.some(a=>a.k===pm.oppDefAttr)?pm.oppDefAttr:'KO';
    D.oppSkillId='';
    D.oppSitActive={};
    if(D.oppCharId) D.dMode='character';
  }else if(pm.oppDefMode==='preset'){
    D.oppKind='preset';
    D.oppPreset=['dodge','parry','block','attack'].includes(pm.oppDefPreset)?pm.oppDefPreset:'dodge';
    D.oppSitActive={};
    if(D.oppCharId) D.dMode='character';
  }else if(pm.oppDefMode==='manual'){
    const sg=Math.max(0,Math.min(200,toInt(pm.oppDefManualDiff,40)));
    D.oppKind='manual';
    D.oppManualDiff=sg;
    D.dDirect=sg;
    if(!D.oppCharId) D.dMode='direct';
    D.oppSitActive={};
  }else if(D.dMode==='character'&&D.oppKind!=='manual'){
    if(D.wRollCat==='Trefferwurf'||pm.dealsEgDmg){
      D.oppKind='preset';
      if(!['dodge','parry','block'].includes(D.oppPreset)) D.oppPreset='dodge';
    }else if(D.wRollCat==='Parieren'||D.wRollCat==='Blocken'||D.wRollCat==='Ausweichen'){
      D.oppKind='preset';
      D.oppPreset='attack';
    }
  }
  const forwardedIds=Array.isArray(opts.targetIds)?[...new Set(opts.targetIds.map(x=>String(x||'').trim()).filter(Boolean))]:[];
  const isAoEPw=Boolean(it.fxAoE||getActiveStatusSpecs(it).some(sp=>sp&&sp.target==='multi')||forwardedIds.length>1);
  if(!samePower){
    D.oppMultiMode=isAoEPw;
    D.lastMultiOutcomes=[];
    D.multiCombatByTid={};
  }else if(isAoEPw){
    D.oppMultiMode=true;
  }
  if(D.oppMultiMode){
    D.dMode='character';
    if(!Array.isArray(D.oppCharIds)) D.oppCharIds=[];
    if(forwardedIds.length){
      D.oppCharIds=forwardedIds;
    }else if(!D.oppCharIds.length&&D.oppCharId){
      D.oppCharIds=[D.oppCharId];
    }
    if(!samePower||pm.oppDefMode==='attr'||pm.oppDefMode==='preset'||pm.oppDefMode==='manual'){
      if(!D.oppConfigs||typeof D.oppConfigs!=='object') D.oppConfigs={};
      D.oppCharIds.forEach(cid=>{
        if(!samePower||!D.oppConfigs[cid]) D.oppConfigs[cid]=getDefaultOppConfig();
        else if(pm.oppDefMode==='attr'||pm.oppDefMode==='preset'||pm.oppDefMode==='manual'){
          D.oppConfigs[cid].kind=D.oppKind;
          D.oppConfigs[cid].preset=D.oppPreset;
          D.oppConfigs[cid].attrKey=D.oppAttrKey;
          D.oppConfigs[cid].manualDiff=toInt(D.oppManualDiff,40);
          D.oppConfigs[cid].weaponId='';
          D.oppConfigs[cid].skillId='';
          D.oppConfigs[cid].sitActive={};
        }
      });
    }
    const fid=getActiveMultiFocusId();
    if(fid){ D.oppCharId=fid; syncDFromOppConfig(fid); }
    D.oppCharIds.forEach(cid=>{ if(cid&&cid!==S?.charId) fetchForeignCharacterSheet(cid,{force:false,silent:true}); });
  }else if(forwardedIds.length===1){
    D.dMode='character';
    D.oppCharId=forwardedIds[0];
    if(D.oppCharId!==S?.charId) fetchForeignCharacterSheet(D.oppCharId,{force:false,silent:true});
  }
  D.advAdj=0; D.disAdj=0;
  syncDiceFromSheet();
  D.open=true;
  hooks.renderHeader?.(); renderDice();
}
export function selectDicePower(ref){
  if(isLobbyNeutralDice()) return;
  const raw=String(ref||'').trim();
  if(!raw||raw==='__none__'){
    D.powerKind=null;
    D.powerId=null;
    D.powerRollIdx=0;
    D.oppMultiMode=false;
    D.lastMultiOutcomes=[];
    D.multiCombatByTid={};
    D.sitActive={};
    D.critOff=0;
    syncDiceFromSheet();
    applyDiceAutoAdvDis(false);
    renderDice();
    return;
  }
  const sep=raw.indexOf(':');
  if(sep>0){
    const kind=raw.slice(0,sep), id=raw.slice(sep+1);
    openPowerRoll(kind,id);
  }
}
export function syncDiceFromSheet(){
  if(isLobbyNeutralDice()){applyDiceAutoAdvDis(false);return;}
  if(D.wRollCat==='Parade') D.wRollCat='Parieren';
  if(!['Normaler Test','Trefferwurf','Parieren','Blocken','Ausweichen'].includes(D.wRollCat)){
    D.wRollCat=D.weaponId?'Trefferwurf':D.shieldId?'Blocken':'Normaler Test';
  }
  if(D.powerId){
    const k=D.powerKind==='augment'?'augment':'power';
    const pw=findPwItem(k,D.powerId);
    if(pw&&pw.actionRoll?.enabled&&isPowerAvailableInActiveForm(pw,S,k==='augment')){
      const rollCount=getPowerRollCount(pw);
      const rIdx=Math.max(0,Math.min(rollCount-1,toInt(D.powerRollIdx,0)));
      D.powerRollIdx=rIdx;
      const pm=getPowerActionRollMeta(pw,null,S,rIdx);
      if(!pm.useWeapon){D.weaponId=null;D.shieldId=null;D.wpEditOpen=false;}
      const wp=pm.useWeapon&&D.weaponId?(S.weapons||[]).find(x=>x.id===D.weaponId):null;
      const sh=pm.useWeapon&&!wp&&D.shieldId?(S.armors||[]).find(a=>a&&a.id===D.shieldId&&isArmorShield(a)):null;
      const wpMeta=wp?getWeaponRollMeta(wp):(sh?getShieldRollMeta(sh):null);
      const sk=pm.sk||(pm.useWeapon&&!pm.ar.skillId&&!pm.ar.skillName?wpMeta?.sk||null:null);
      const prevSkId=D.skillId||null;
      D.skillId=sk?sk.id:null;
      if(!sk&&prevSkId) D.cSkill='0';
      const ak=D.attrKey||pm.attrKey||(sk?.linkedAttr)||(pm.useWeapon?wpMeta?.attrKey||'':'');
      D.attrKey=ak||null;
      const av=ak?getAttrTot(ak):0;
      const b=sk?getSkBonus(sk):0;
      D.cAttr=av;
      if(sk){
        if(['0','10','15','20','30'].includes(String(b))){D.cSkill=String(b);}
        else{D.cSkill='custom';D.cCustom=b;}
      }else{
        D.cSkill='0';
      }
      const effSk=sk?b:(D.cMode==='breakdown'?getCSkVal():0);
      D.cDirect=av+effSk;
      const pwName=String(pw.name||'').trim()||(k==='augment'?'Augment':'Kraft');
      const rollTag=rollCount>1?` [${rIdx+1}/${rollCount}${pm.rollLabel?` ${pm.rollLabel}`:''}]`:'';
      const wpSfx=wp?` + ${String(wp.name||'').trim()||getWeaponSubtype(wp.wType).label}`:(sh?` + 🛡️ ${String(sh.name||'').trim()||'Schild'}`:'');
      const poolSfx=(D.wRollCat==='Trefferwurf'||pm.dealsEgDmg)?fmtAtkPoolSfx(D.atkPool):'';
      const parts=[];
      if(sk) parts.push(`${sk.name} (${fmtSign(b)})`);
      if(ak) parts.push(`${ak} (${av})`);
      D.label=`✨ ${pwName}${rollTag}${wpSfx}${poolSfx}${parts.length?` • ${parts.join(' + ')}`:''}`;
      applyDiceAutoAdvDis(false);
      return;
    }else{
      D.powerKind=null;
      D.powerId=null;
      D.powerRollIdx=0;
    }
  }
  const poolSfx=(D.wRollCat==='Trefferwurf'?fmtAtkPoolSfx(D.atkPool):'');
  if(D.weaponId){
    const w=S.weapons.find(x=>x.id===D.weaponId);
    if(w){
      const wm=getWeaponRollMeta(w), cat=D.wRollCat||'Trefferwurf';
      const applies=doesWeaponApplyToPool(w,D.atkPool,cat);
      const ak=wm.hasMassiv?'ST':(D.attrKey||wm.attrKey), av=getAttrTot(ak);
      const prevSkId=D.skillId||null;
      const sk=wm.sk||null, b=sk?getSkBonus(sk):0;
      D.skillId=sk?sk.id:null;
      if(!sk&&prevSkId) D.cSkill='0';
      D.attrKey=ak; D.cAttr=av;
      if(sk){if(['0','10','15','20','30'].includes(String(b))){D.cSkill=String(b);}else{D.cSkill='custom';D.cCustom=b;}}
      const effSk=sk?b:(D.cMode==='breakdown'?getCSkVal():0);
      D.cDirect=av+effSk;
      const wName=applies?(String(w.name||'').trim()||getWeaponSubtype(w.wType).label):'Ohne Waffe';
      D.label=sk?`${cat}${poolSfx}: ${wName} • ${sk.name} (${fmtSign(b)}) + ${ak} (${av})`:`${cat}${poolSfx}: ${wName} • ${ak} (${av})`;
      applyDiceAutoAdvDis(false);
      return;
    }else{D.weaponId=null;D.wpEditOpen=false;D.wRollCat='Normaler Test';D.sitActive={};}
  }
  if(D.shieldId){
    const sh=(S.armors||[]).find(x=>x&&x.id===D.shieldId&&isArmorShield(x));
    if(sh){
      const sm=getShieldRollMeta(sh), cat=D.wRollCat||'Blocken';
      const applies=doesWeaponApplyToPool(sh,D.atkPool,cat);
      const ak=D.attrKey||sm.attrKey, av=getAttrTot(ak);
      const prevSkId=D.skillId||null;
      const sk=sm.sk||null, b=sk?getSkBonus(sk):0;
      D.skillId=sk?sk.id:null;
      if(!sk&&prevSkId) D.cSkill='0';
      D.attrKey=ak; D.cAttr=av;
      if(sk){if(['0','10','15','20','30'].includes(String(b))){D.cSkill=String(b);}else{D.cSkill='custom';D.cCustom=b;}}
      const effSk=sk?b:(D.cMode==='breakdown'?getCSkVal():0);
      D.cDirect=av+effSk;
      const shName=applies?`🛡️ ${String(sh.name||'').trim()||'Schild'}`:'Ohne Schild';
      D.label=sk?`${cat}${poolSfx}: ${shName} • ${sk.name} (${fmtSign(b)}) + ${ak} (${av})`:`${cat}${poolSfx}: ${shName} • ${ak} (${av})`;
      applyDiceAutoAdvDis(false);
      return;
    }else{D.shieldId=null;D.wpEditOpen=false;D.wRollCat='Normaler Test';D.sitActive={};}
  }
  const isNorm=D.wRollCat==='Normaler Test';
  const catPfx=D.wRollCat?`${D.wRollCat}${poolSfx}: `:'';
  if(D.skillId){const sk=S.skills.find(x=>x.id===D.skillId);if(sk){const ak=D.attrKey||sk.linkedAttr,av=getAttrTot(ak),b=getSkBonus(sk);D.cAttr=av;if(['0','10','15','20','30'].includes(String(b))){D.cSkill=String(b);}else{D.cSkill='custom';D.cCustom=b;}D.cDirect=av+b;D.label=`${catPfx}${sk.name} (${fmtSign(b)}) + ${ak} (${av})`;}else{D.skillId=null;}}
  else if(D.attrKey){const av=getAttrTot(D.attrKey);D.cAttr=av;if(D.cMode==='direct')D.cDirect=av;D.label=isNorm?`Normaler Test: ${D.attrKey} (${av})`:`${catPfx}${D.attrKey} (${av})`;}
  else if(!isNorm&&D.wRollCat){D.label=D.wRollCat==='Trefferwurf'?`Trefferwurf${poolSfx} (Freie Probe)`:`Abwehrprobe: ${D.wRollCat}`;}
  else if(/^(?:Abwehrprobe:|Trefferwurf|✨\s)/.test(D.label)){D.label='Freie Probe';}
  applyDiceAutoAdvDis(false);
}

export function buildAdvDisInnerHtml(T){
  const hideOpp=Boolean(T.opp?.ready&&T.opp?.hideDetails);
  const visSrc=hideOpp?(T.c1AdvSrc||[]):(T.advSrc||[]);
  const aSrc=visSrc.filter(s=>s.kind!=='dis'), dSrc=visSrc.filter(s=>s.kind==='dis');
  const aTip=aSrc.length?`data-tip="${esc('Aktive Vorteils-Quellen:\n'+fmtAdvSrcLines(aSrc))}"`:'';
  const dTip=dSrc.length?`data-tip="${esc('Aktive Nachteils-Quellen:\n'+fmtAdvSrcLines(dSrc))}"`:'';
  const netBonus=T.bonus-T.effTh;
  const fmtSrcChip=s=>{
    const absV=Math.abs(s.val), isDis=s.kind==='dis', isGreen=!isDis||s.val<0;
    const unit=isDis?(absV===1?'Nachteil':'Nachteile'):(absV===1?'Vorteil':'Vorteile');
    const orig=formatSrcOriginLabel(s);
    const scopeTxt=formatAdvSrcScope(s);
    const cls=isGreen?'bg-emerald-500/15 text-emerald-200 border-emerald-500/35':'bg-rose-500/15 text-rose-200 border-rose-500/35';
    const badgeCls=isGreen?'bg-emerald-500/25 text-emerald-300':'bg-rose-500/25 text-rose-300';
    if(s.fromOpponent){
      const oppDir=s.oppOrigKind==='dis'?'N':'V';
      const effDir=isDis?'N':'V';
      const badge=`${fmtSign(s.val)}${oppDir}→${fmtSign(s.val)}${effDir}`;
      const tip=esc(`${s.oppName||'Gegner'} • ${orig}: ${fmtSign(s.val)} ${s.oppOrigKind==='dis'?'Nachteil(e)':'Vorteil(e)'} des Gegners → zählt als ${fmtSign(s.val)} ${unit} für dich${scopeTxt?` [${scopeTxt}]`:''}`);
      return `<span data-tip="${tip}" class="inline-flex flex-wrap items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] leading-snug max-w-full min-w-0 break-words cursor-help ${cls}"><span class="px-1 rounded font-black tabular shrink-0 ${badgeCls}">${badge}</span><span class="font-bold min-w-0 break-words">${esc(orig)}</span>${scopeTxt?`<span class="opacity-80 min-w-0 break-words">• ${esc(scopeTxt)}</span>`:''}</span>`;
    }
    const badge=`${fmtSign(s.val)}${isDis?'N':'V'}`;
    const tip=esc(`${orig}: ${fmtSign(s.val)} ${unit}${scopeTxt?` [${scopeTxt}]`:''}`);
    return `<span data-tip="${tip}" class="inline-flex flex-wrap items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] leading-snug max-w-full min-w-0 break-words cursor-help ${cls}"><span class="px-1 rounded font-black tabular shrink-0 ${badgeCls}">${badge}</span><span class="font-bold min-w-0 break-words">${esc(orig)}</span>${scopeTxt?`<span class="opacity-80 min-w-0 break-words">• ${esc(scopeTxt)}</span>`:''}</span>`;
  };
  const c1Src=T.c1AdvSrc||[];
  const oppSrc=hideOpp?[]:(T.oppAdvSrc||[]);
  const hasC1Auto=Boolean(c1Src.length||(T.critSrc&&T.critSrc.length)||(T.rollModSrc&&T.rollModSrc.length));
  const hasOppAuto=Boolean(!hideOpp&&T.opp?.ready&&oppSrc.length);
  const hasHiddenOppModNote=Boolean(hideOpp&&(T.oppAutoAdv||T.oppAutoDis));
  const hasAdvDisAdj=(T.advAdj!==0||T.disAdj!==0);
  const c1Name=isLobbyNeutralDice()?(CLOUD.currentUser||'Gast'):(String(S.profile?.name||'').trim()||'Eigener Charakter');
  const manChips=[];
  if(T.advAdj){
    const isPos=T.advAdj>0;
    manChips.push(`<span class="inline-flex flex-wrap items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] leading-snug max-w-full min-w-0 break-words ${isPos?'bg-emerald-500/15 text-emerald-200 border-emerald-500/35':'bg-amber-500/15 text-amber-200 border-amber-400/45'}"><span class="px-1 rounded font-black tabular shrink-0 ${isPos?'bg-emerald-500/25 text-emerald-300':'bg-amber-500/25 text-amber-300'}">${fmtSign(T.advAdj)}V</span><span class="font-bold">Manuell</span></span>`);
  }
  if(T.disAdj){
    const isPos=T.disAdj>0;
    manChips.push(`<span class="inline-flex flex-wrap items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] leading-snug max-w-full min-w-0 break-words ${isPos?'bg-rose-500/15 text-rose-200 border-rose-500/35':'bg-amber-500/15 text-amber-200 border-amber-400/45'}"><span class="px-1 rounded font-black tabular shrink-0 ${isPos?'bg-rose-500/25 text-rose-300':'bg-amber-500/25 text-amber-300'}">${fmtSign(T.disAdj)}N</span><span class="font-bold">Manuell</span></span>`);
  }
  const srcCount=c1Src.length+oppSrc.length+(T.critSrc?.length||0)+(T.rollModSrc?.length||0)+(T.advAdj?1:0)+(T.disAdj?1:0)+(hasHiddenOppModNote?1:0);
  const netCls=T.net>0?'bg-emerald-500/20 text-emerald-300 border-emerald-500/40':T.net<0?'bg-rose-500/20 text-rose-300 border-rose-500/40':'bg-black/25 t-mut bdr-line';
  const netShort=T.net>0?`${fmtSign(netBonus)} (${Math.abs(T.rawNet)}V)`:T.net<0?`${netBonus} (${Math.abs(T.rawNet)}N)`:'±0';
  return `<div class="grid grid-cols-[1fr_auto_1fr] gap-1.5 items-center min-w-0 tabular">
    <div ${aTip} class="min-w-0 flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 ${aTip?'cursor-help':''}">
      <div class="min-w-0">
        <div class="text-[9px] font-extrabold text-emerald-400 uppercase tracking-wider leading-none">Vorteile</div>
        <div class="font-black text-sm leading-tight mt-0.5 flex items-baseline gap-1"><span>${D.adv}</span>${(T.autoAdv||T.advAdj)?`<span class="text-[10px] font-bold text-emerald-400/90">(${T.autoAdv}${T.advAdj?fmtSign(T.advAdj):''})</span>`:''}</div>
      </div>
      <div class="flex gap-1 shrink-0"><button type="button" data-action="adv-step" data-d="-1" ${D.adv<=0?'disabled':''} aria-label="Vorteile minus 1" class="btn w-7 h-7 p-0">−</button><button type="button" data-action="adv-step" data-d="1" aria-label="Vorteile plus 1" class="btn btn-ok w-7 h-7 p-0">+</button></div>
    </div>
    <div class="flex flex-col items-center gap-0.5 shrink-0">
      <span class="px-2 py-0.5 rounded-md border text-[11px] font-black leading-tight ${netCls}" data-tip="${T.net>0?`${Math.abs(T.rawNet)} Netto-Vorteil (${fmtSign(netBonus)})`:T.net<0?`${Math.abs(T.rawNet)} Netto-Nachteil (${netBonus})`:'Ausgeglichen (±0)'}">${netShort}</span>
      ${hasAdvDisAdj?`<button type="button" data-action="reset-dice-advdis" data-tip="Auf automatisch berechnete Vor-/Nachteile zurücksetzen" class="text-[10px] font-black text-amber-300 hover:underline leading-none cursor-pointer">↺ Auto</button>`:''}
    </div>
    <div ${dTip} class="min-w-0 flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 ${dTip?'cursor-help':''}">
      <div class="min-w-0">
        <div class="text-[9px] font-extrabold text-rose-400 uppercase tracking-wider leading-none">Nachteile</div>
        <div class="font-black text-sm leading-tight mt-0.5 flex items-baseline gap-1"><span>${D.dis}</span>${(T.autoDis||T.disAdj)?`<span class="text-[10px] font-bold text-rose-400/90">(${T.autoDis}${T.disAdj?fmtSign(T.disAdj):''})</span>`:''}</div>
      </div>
      <div class="flex gap-1 shrink-0"><button type="button" data-action="dis-step" data-d="-1" ${D.dis<=0?'disabled':''} aria-label="Nachteile minus 1" class="btn w-7 h-7 p-0">−</button><button type="button" data-action="dis-step" data-d="1" aria-label="Nachteile plus 1" class="btn bg-rose-600 text-white border-rose-600 w-7 h-7 p-0">+</button></div>
    </div>
  </div>
  ${srcCount>0?`<div class="rounded-lg bg-black/20 border bdr-line px-2 py-1.5 space-y-1.5 min-w-0">
    <button type="button" data-action="toggle-dice-advsrc" aria-expanded="${D.advSrcOpen?'true':'false'}" class="w-full flex items-center justify-between gap-2 text-left cursor-pointer min-w-0">
      <span class="text-[10px] font-extrabold text-acc truncate">${D.advSrcOpen?'▾':'▸'} ⚡ ${srcCount} aktive ${srcCount===1?'Quelle':'Quellen'}${T.opp?.ready?(hideOpp?` • 👹 ${esc(T.opp.oppName)} (verborgen)`:` • vs. ${esc(T.opp.oppName)}`):''}</span>
      <span class="text-[10px] t-mut shrink-0">${D.advSrcOpen?'Ausblenden':'Details'}</span>
    </button>
    ${D.advSrcOpen?`<div class="space-y-1.5 pt-1 border-t border-white/10 min-w-0">
      ${hasC1Auto?`<div class="flex flex-wrap items-center gap-1 min-w-0">${c1Src.map(fmtSrcChip).join('')}${(T.critSrc||[]).map(c=>`<span data-tip="${esc(`${c.srcName} (${c.srcKind}): Kritische Ziffer ${fmtSign(c.val)}`)}" class="inline-flex flex-wrap items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] leading-snug max-w-full min-w-0 break-words font-bold tabular cursor-help bg-amber-500/15 text-amber-300 border-amber-400/45">${fmtSign(c.val)} Krit. (${esc(c.tagLbl||c.srcName)})</span>`).join('')}${(T.rollModSrc||[]).map(rm=>`<span data-tip="${esc(`${rm.srcName} (${rm.srcKind}): ${fmtSign(rm.val)} auf das geworfene W100-Ergebnis`)}" class="inline-flex flex-wrap items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] leading-snug max-w-full min-w-0 break-words font-bold tabular cursor-help bg-cyan-500/15 text-cyan-300 border-cyan-400/45">🎲 ${fmtSign(rm.val)} Wurf (${esc(rm.tagLbl||rm.srcName)})</span>`).join('')}</div>`:''}
      ${hasOppAuto?`<div class="${hasC1Auto?'pt-1 border-t border-white/10 ':''}space-y-1 min-w-0"><div class="text-[10px] font-extrabold text-indigo-300 leading-tight">⚔️ ${esc(T.opp.oppName)} (${esc(T.opp.oppRollCat||'Test')} • invertiert):</div><div class="flex flex-wrap items-center gap-1 min-w-0">${oppSrc.map(fmtSrcChip).join('')}</div></div>`:''}
      ${hasHiddenOppModNote?`<div class="${hasC1Auto?'pt-1 border-t border-white/10 ':''}text-[10px] font-bold text-indigo-300/90">🔒 Gegner-Modifikatoren von ${esc(T.opp.oppName)} werden im Hintergrund verrechnet.</div>`:''}
      ${hasAdvDisAdj?`<div class="${(hasC1Auto||hasOppAuto||hasHiddenOppModNote)?'pt-1 border-t border-white/10 ':''}flex flex-wrap items-center gap-1 min-w-0">${manChips.join('')}</div>`:''}
    </div>`:''}
  </div>`:''}
  ${(()=>{
    const shownFxIds=new Set();
    const sitRowHtml=(T.sitOptions&&T.sitOptions.length)?`<div class="flex flex-wrap items-center gap-1 pt-0.5 min-w-0"><span class="text-[10px] font-extrabold t-mut uppercase mr-0.5">Situativ:</span>${T.sitOptions.map(so=>{
      const badge=so.reduceDis?`−${so.reduceDis}N`:so.adv?`+${so.adv}V`:so.dis?`+${so.dis}N`:'±0';
      const tipTxt=so.items.map(i=>`${i.srcName}: ${i.label}`).join('\n')+(so.counterNote?`\nVerrechnung: ${so.counterNote}`:'');
      if(so.isTransferredSit&&so.fxId){
        shownFxIds.add(so.fxId);
        const timerTxt=(so.fxMode&&so.fxMode!=='manual')?` ⏱ ${fxLeftLabel({mode:so.fxMode,left:so.fxLeft})}`:'';
        const isEditing=D.editXferSitId===so.fxId;
        return `<span class="inline-flex items-center rounded-lg border overflow-hidden max-w-full ${so.active?(so.dis>0&&!so.adv?'border-rose-500 bg-rose-600/90 text-white':'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'):'border-cyan-400/45 bg-cyan-500/10 text-cyan-100'}">
          <button type="button" data-action="toggle-dice-sit" data-sit="${esc(so.sitKey)}" data-fxid="${esc(so.fxId)}" data-tip="${esc(tipTxt+(timerTxt?`\nTimer:${timerTxt} (verschwindet automatisch bei Ablauf)`:'\nOhne Timer (manuell)'))}" class="px-2 py-0.5 text-[11px] font-bold tabular inline-flex items-center gap-1 cursor-pointer hover:brightness-110"><span>${so.active?'☑':'☐'}</span><span class="break-words">${esc(so.sitLabel)} (${badge})</span>${timerTxt?`<span class="text-[9px] opacity-85 font-extrabold">${esc(timerTxt)}</span>`:''}</button>
          <button type="button" data-action="dice-edit-xfer-sit" data-fxid="${esc(so.fxId)}" data-tip="Übergebenen situativen Effekt bearbeiten" class="px-1.5 py-0.5 text-[10px] font-black border-l border-white/15 cursor-pointer hover:bg-white/15 ${isEditing?'bg-amber-500/30 text-amber-200':''}">✎</button>
          <button type="button" data-action="dice-del-xfer-sit" data-fxid="${esc(so.fxId)}" data-tip="Übergebenen situativen Effekt entfernen" class="px-1.5 py-0.5 text-[10px] font-black border-l border-white/15 cursor-pointer hover:bg-rose-500/40">✕</button>
        </span>`;
      }
      return `<button type="button" data-action="toggle-dice-sit" data-sit="${esc(so.sitKey)}" data-tip="${esc(tipTxt)}" class="btn py-0.5 px-2 text-[11px] font-bold tabular max-w-full ${so.active?(so.dis>0&&!so.adv?'bg-rose-600 text-white border-rose-500':'btn-ok'):'opacity-85 hover:opacity-100'}"><span>${so.active?'☑':'☐'}</span><span class="break-words">${esc(so.sitLabel)} (${badge})</span></button>`;
    }).join('')}</div>`:'';
    const otherXferSits=(!isLobbyNeutralDice()&&Array.isArray(S?.activeFx))
      ? S.activeFx.filter(fx=>fx&&fx.adv?.situativ&&toInt(fx.left,0)>0&&!shownFxIds.has(String(fx.id||'')))
      : [];
    const otherSitHtml=otherXferSits.length?`<div class="flex flex-wrap items-center gap-1 pt-0.5 min-w-0"><span class="text-[10px] font-extrabold text-cyan-300/80 uppercase mr-0.5" data-tip="Weitere übergebene situative Effekte mit anderem Geltungsbereich">Situativ (andere Proben):</span>${otherXferSits.map(fx=>{
      const fid=String(fx.id||'');
      const isDis=fx.adv.kind==='dis';
      const n=Math.max(1,toInt(fx.adv.n,1));
      const badge=isDis?`+${n}N`:`+${n}V`;
      const sLbl=String(fx.adv.sitLabel||fx.name||'Situativ').trim();
      const scLbl=fx.adv.scope==='attr'?(fx.adv.attrKey||'Attribut'):fx.adv.scope==='skill'?(fx.adv.skillName||'Fertigkeit'):fx.adv.scope==='hit'?'Trefferwürfe':fx.adv.scope==='vsHit'?'Treffer geg. dich':'Alle Tests';
      const timerTxt=(fx.mode&&fx.mode!=='manual')?` ⏱ ${fxLeftLabel(fx)}`:'';
      const en=fx.adv.sitEnabled!==false;
      const isEditing=D.editXferSitId===fid;
      return `<span class="inline-flex items-center rounded-lg border overflow-hidden max-w-full opacity-80 border-cyan-400/35 bg-black/25 text-cyan-100">
        <button type="button" data-action="dice-toggle-xfer-sit-stored" data-fxid="${esc(fid)}" data-tip="Gilt für: ${esc(scLbl)} (Klick zum Vorab-Aktivieren/Deaktivieren)" class="px-2 py-0.5 text-[10px] font-bold tabular inline-flex items-center gap-1 cursor-pointer hover:brightness-110"><span>${en?'☑':'☐'}</span><span class="break-words">${esc(sLbl)} (${badge} • ${esc(scLbl)})</span>${timerTxt?`<span class="text-[9px] opacity-80">${esc(timerTxt)}</span>`:''}</button>
        <button type="button" data-action="dice-edit-xfer-sit" data-fxid="${esc(fid)}" data-tip="Bearbeiten" class="px-1.5 py-0.5 text-[10px] font-black border-l border-white/15 cursor-pointer hover:bg-white/15 ${isEditing?'bg-amber-500/30 text-amber-200':''}">✎</button>
        <button type="button" data-action="dice-del-xfer-sit" data-fxid="${esc(fid)}" data-tip="Entfernen" class="px-1.5 py-0.5 text-[10px] font-black border-l border-white/15 cursor-pointer hover:bg-rose-500/40">✕</button>
      </span>`;
    }).join('')}</div>`:'';
    const editFx=(!isLobbyNeutralDice()&&D.editXferSitId&&Array.isArray(S?.activeFx))
      ? S.activeFx.find(fx=>fx&&String(fx.id||'')===String(D.editXferSitId)&&fx.adv?.situativ)
      : null;
    const editDraft=editFx?(D.editXferSitDraft||{
      sitLabel:String(editFx.adv.sitLabel||editFx.name||''),
      kind:editFx.adv.kind==='dis'?'dis':'adv',
      n:Math.max(1,toInt(editFx.adv.n,1)),
      scope:editFx.adv.scope||'all',
      attrKey:editFx.adv.attrKey||'',
      skillId:editFx.adv.skillId||''
    }):null;
    const editBoxHtml=(editFx&&editDraft)?`<div class="p-2 rounded-lg border border-cyan-400/55 bg-cyan-500/10 space-y-1.5 text-xs">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-black text-cyan-200">✎ Situativen Effekt bearbeiten</span>
        ${(editFx.mode&&editFx.mode!=='manual')?`<span class="text-[10px] font-bold text-amber-300">⏱ ${esc(fxLeftLabel(editFx))}</span>`:'<span class="text-[10px] t-mut">∞ Manuell</span>'}
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        <input data-dice-edit-xs="sitLabel" type="text" value="${esc(editDraft.sitLabel)}" placeholder="Bezeichnung / Bedingung..." class="inp py-1 px-2 text-xs font-bold sm:col-span-2"/>
        <select data-dice-edit-xs="kind" class="inp py-1 px-2 text-xs font-bold">
          <option value="adv" ${editDraft.kind!=='dis'?'selected':''}>Vorteil</option>
          <option value="dis" ${editDraft.kind==='dis'?'selected':''}>Nachteil</option>
        </select>
        <label class="flex items-center gap-1.5 text-xs font-bold"><span>Anzahl</span><input data-dice-edit-xs="n" type="number" min="1" value="${esc(editDraft.n)}" class="inp w-16 text-center font-black py-1 text-xs"/></label>
        <select data-dice-edit-xs="scope" class="inp py-1 px-2 text-xs font-bold sm:col-span-2">
          <option value="all" ${editDraft.scope==='all'?'selected':''}>Alle Tests</option>
          <option value="hit" ${editDraft.scope==='hit'?'selected':''}>Trefferwürfe</option>
          <option value="attr" ${editDraft.scope==='attr'?'selected':''}>Attribut</option>
          <option value="skill" ${editDraft.scope==='skill'?'selected':''}>Fertigkeit</option>
          <option value="vsHit" ${editDraft.scope==='vsHit'?'selected':''}>Treffer gegen dich</option>
        </select>
        ${editDraft.scope==='attr'?`<select data-dice-edit-xs="attrKey" class="inp py-1 px-2 text-xs font-bold sm:col-span-2">${ATTRS.map(a=>`<option value="${a.k}" ${editDraft.attrKey===a.k?'selected':''}>${a.k} – ${esc(a.n)}</option>`).join('')}</select>`:''}
        ${editDraft.scope==='skill'?`<select data-dice-edit-xs="skillId" class="inp py-1 px-2 text-xs font-bold sm:col-span-2"><option value="">— Fertigkeit wählen —</option>${(S.skills||[]).filter(s=>s&&s.name).map(s=>`<option value="${esc(s.id)}" ${editDraft.skillId===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select>`:''}
      </div>
      <div class="flex items-center justify-end gap-1.5">
        <button type="button" data-action="dice-cancel-xfer-sit" class="btn py-0.5 px-2.5 text-[11px]">Abbrechen</button>
        <button type="button" data-action="dice-save-xfer-sit" data-fxid="${esc(editFx.id)}" class="btn btn-ok py-0.5 px-2.5 text-[11px] font-black">✓ Speichern</button>
      </div>
    </div>`:'';
    return sitRowHtml+otherSitHtml+editBoxHtml;
  })()}
  ${(!hideOpp&&T.opp?.ready&&T.oppSitOptions&&T.oppSitOptions.length)?`<div class="flex flex-wrap items-center gap-1 pt-0.5 min-w-0"><span class="text-[10px] font-extrabold text-indigo-300 uppercase mr-0.5">⚔️ ${esc(T.opp.oppName)}:</span>${T.oppSitOptions.map(so=>{const badge=so.reduceDis?`−${so.reduceDis}N`:so.adv?`+${so.adv}V→N`:so.dis?`+${so.dis}N→V`:'±0';const tipTxt=so.items.map(i=>`${i.srcName}: ${i.label}`).join('\n');return `<button type="button" data-action="toggle-dice-opp-sit" data-sit="${esc(so.sitKey)}" data-tip="${esc(tipTxt)}" class="btn py-0.5 px-2 text-[11px] font-bold tabular max-w-full ${so.active?(so.adv>0&&!so.dis?'bg-rose-600 text-white border-rose-500':'btn-ok'):'opacity-85 hover:opacity-100'}"><span>${so.active?'☑':'☐'}</span><span class="break-words">${esc(so.sitLabel)} (${badge})</span></button>`;}).join('')}</div>`:''}
  ${(()=>{
    const rt=T.rollTwice||{pick:null,canceled:false,lowestSrc:[],highestSrc:[]};
    const rtOvr=String(D.rollTwiceOvr||'auto');
    const showRt=Boolean(rt.pick||rt.canceled||rtOvr!=='auto');
    if(!showRt) return '';
    const srcNames=[...(rt.lowestSrc||[]),...(rt.highestSrc||[])].map(x=>x.srcName).join(' + ');
    const statusTxt=rt.canceled&&rtOvr==='auto'
      ?`⚖️ 2× W100 aufgehoben (${srcNames})`
      :T.effRollTwice==='lowest'
        ?`⚖️ 2× W100: Niedrigerer Wurf zählt${srcNames&&rtOvr==='auto'?` (${srcNames})`:''}`
        :T.effRollTwice==='highest'
          ?`👑 2× W100: Höherer Wurf zählt${srcNames&&rtOvr==='auto'?` (${srcNames})`:''}`
          :`⚖️ 2× W100 manuell deaktiviert${srcNames?` (${srcNames})`:''}`;
    const bCls=T.effRollTwice==='lowest'?'border-sky-400/65 bg-sky-500/15 text-sky-200':T.effRollTwice==='highest'?'border-rose-400/65 bg-rose-500/15 text-rose-200':'bdr-line bg-black/20 t-mut';
    return `<div class="rounded-lg border px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] ${bCls}">
      <span class="font-extrabold min-w-0 break-words">${esc(statusTxt)}</span>
      <div class="inline-flex rounded-md p-0.5 bg-black/30 border bdr-line text-[10px] shrink-0">
        <button type="button" data-action="set-dice-rolltwice-ovr" data-val="auto" class="px-1.5 py-0.5 rounded font-black ${rtOvr==='auto'?'bg-acc-soft text-acc':'t-mut'}">Auto</button>
        <button type="button" data-action="set-dice-rolltwice-ovr" data-val="off" class="px-1.5 py-0.5 rounded font-black ${rtOvr==='off'?'bg-slate-600 text-white':'t-mut'}">Aus</button>
        <button type="button" data-action="set-dice-rolltwice-ovr" data-val="lowest" class="px-1.5 py-0.5 rounded font-black ${rtOvr==='lowest'?'bg-sky-500 text-slate-950':'t-mut'}">Niedr.</button>
        <button type="button" data-action="set-dice-rolltwice-ovr" data-val="highest" class="px-1.5 py-0.5 rounded font-black ${rtOvr==='highest'?'bg-rose-500 text-white':'t-mut'}">Höher</button>
      </div>
    </div>`;
  })()}
  ${(()=>{
    if(!D.shakeOffKey) return '';
    const sDef=findStatusDef(D.shakeOffKey,S);
    if(!sDef) return '';
    const fCnt=Math.max(0,toInt(S.statusEffects?.[D.shakeOffKey]?.failCount,0));
    const soMod=(Array.isArray(sDef.modules)?sDef.modules:[]).find(m=>m&&m.type==='shake_off');
    return `<div class="rounded-lg border border-amber-400/65 bg-amber-500/15 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
      <span class="font-extrabold text-amber-200 min-w-0 break-words">🔓 Abschüttel-Test: ${esc(sDef.icon||'✨')} ${esc(sDef.name)}${soMod?` (${esc(soMod.attrKey)} vs. ${toInt(soMod.diff,50)})`:''}${fCnt>0?` • ${fCnt} Fehlversuch(e)`:''}</span>
      <button type="button" data-action="clear-dice-shakeoff" class="btn py-0.5 px-1.5 text-[10px] font-bold">✕</button>
    </div>`;
  })()}`;
}
export const buildThresholdInnerHtml=T=>{
  const c1Lbl=T.opp?.ready?(isLobbyNeutralDice()?(CLOUD.currentUser||'Gast'):(String(S.profile?.name||'').trim()||'Wert')):'Wert';
  const dLbl=T.opp?.ready?T.opp.oppName:'Schw.';
  const hideOpp=Boolean(T.opp?.ready&&T.opp?.hideDetails);
  const formulaLine=hideOpp
    ?`${T.cv} (${esc(c1Lbl)}) vs. 👹 ${esc(dLbl)} (verborgen)`
    :`${T.cv} + 50 − ${T.dv} ${T.bonus>=0?'+ '+T.bonus:'− '+Math.abs(T.bonus)}${T.effTh?` (inkl. ${fmtSign(T.effTh)})`:''}`;
  return `<div class="flex items-baseline gap-2 flex-wrap min-w-0">
    <span class="text-3xl sm:text-4xl font-black tabular leading-none">${T.th}</span>
    <span class="px-1.5 py-0.5 rounded-md bg-acc-soft border bdr-acc text-acc text-[11px] font-black tabular">${T.chance}%</span>
  </div>
  <div class="text-[10px] t-mut tabular truncate mt-0.5" data-tip="${esc(formulaLine+' = '+T.th)}">Schwelle ≤ ${T.th} • ${formulaLine}</div>
  ${T.rollMod?`<div class="text-[10px] font-extrabold text-cyan-300 mt-0.5">⚡ Wurf ${fmtSign(T.rollMod)} (${esc((T.rollModSrc||[]).map(x=>x.tagLbl||x.srcName).join(', '))})</div>`:''}`;
};

export function renderDice(){
  const mount=$('diceMount'), p=mount, bd=$('diceBackdrop'), xl=window.innerWidth>=1280;
  if(!mount||!bd) return;
  const snap = mount.childElementCount>0 ? captureScrollState(mount) : null;
  applyWinFrame('dice', mount, bd, WIN_DEFAULTS.dice.dockClass); if(!D.open){mount.innerHTML='';return;}
  const isNeutral=isLobbyNeutralDice(), secAct=isSecretRollActive();
  const T=calcThreshold(), ci=CRIT_SEQ.indexOf(D.crit), cs=getCSkVal(), ds=getDSkVal();

  let secretBannerHtml='';
  if(CLOUD.isAdmin && UI.lastSecretRollId){
    const sr=(CLOUD.secretRolls||[]).find(x=>x&&x.id===UI.lastSecretRollId);
    if(sr){
      secretBannerHtml=!sr.revealed
        ?`<div class="subcard p-2 border-2 border-amber-400 bg-gradient-to-r from-amber-500/20 via-purple-500/20 to-amber-500/20 flex flex-wrap items-center justify-between gap-2 shadow">
          <span class="text-xs font-black text-amber-200">🕵️ Geheimwurf (${esc(sr.originalTs||sr.ts||'')})</span>
          <button type="button" data-action="reveal-secret-roll" data-id="${esc(sr.id)}" class="btn py-1 px-2.5 text-xs font-black bg-amber-500 text-slate-950 border-amber-300 hover:brightness-110">👁️ Im Live-Feed enthüllen</button>
        </div>`
        :`<div class="subcard py-1.5 px-2.5 border border-emerald-500/60 bg-emerald-500/15 text-emerald-300 text-xs font-extrabold">✓ Geheimwurf enthüllt (${esc(sr.revealedAt||'')})</div>`;
    }
  }
  const secretListArr=CLOUD.isAdmin?(CLOUD.secretRolls||[]):[];
  const secretListHtml=secretListArr.length?`<div class="subcard py-2 px-2.5 border border-purple-400/40 bg-purple-500/5 space-y-2">
    <div class="flex items-center justify-between gap-2">
      <button type="button" data-action="toggle-secret-list" class="flex items-center gap-1.5 text-left min-w-0 flex-1 cursor-pointer">
        <span class="text-xs font-black text-amber-300 w-3.5 shrink-0">${UI.secretRollsCollapsed?'▸':'▾'}</span>
        <span class="text-xs font-extrabold text-amber-200 truncate">🕵️ Geheimwürfe (${secretListArr.length})</span>
      </button>
      <button type="button" data-action="clear-secret-rolls" class="text-[10px] font-bold t-mut hover:text-rose-400 cursor-pointer shrink-0">Leeren</button>
    </div>
    ${!UI.secretRollsCollapsed?`<div data-scroll-key="diceSecretLog" class="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">${secretListArr.map(r=>`<div class="p-1.5 px-2 rounded-lg space-y-0.5 border ${r.revealed?'border-emerald-500/40 bg-emerald-500/10':'border-amber-400/40 bg-black/25'} min-w-0">
      <div class="flex items-center justify-between gap-2 min-w-0"><span class="text-[11px] font-extrabold truncate text-acc">${esc(r.label||'Freie Probe')}</span><span class="text-[10px] t-mut tabular shrink-0">${esc(r.originalTs||r.ts||'')}</span></div>
      <div class="flex flex-wrap items-center justify-between gap-1.5 min-w-0"><span class="text-[11px] font-bold tabular break-words min-w-0">${esc(formatSecretRollSummary(r))}</span>${!r.revealed?`<button type="button" data-action="reveal-secret-roll" data-id="${esc(r.id)}" class="btn py-0.5 px-2 text-[10px] font-black bg-amber-500 text-slate-950 border-amber-300 shrink-0">👁️ Enthüllen</button>`:`<span class="text-[10px] font-extrabold text-emerald-300 tabular shrink-0">✓ Enthüllt</span>`}</div>
    </div>`).join('')}</div>`:''}
  </div>`:'';

  const skOpts=cur=>['0','10','15','20','30','custom'].map(v=>`<option value="${v}" ${cur===v?'selected':''}>${v==='custom'?'Eigener...':'+'+v}</option>`).join('');
  const DIFF_PRESETS=[20,30,40,50,60,70,80];

  const opps=D.dMode==='character'?getCampaignOpponents():[];
  const renderOppTopCompact=()=>{
    const activeCamp=getActiveDiceCampaignId();
    const isGmHere=canManageCampaign(activeCamp);
    const enemyOpps=opps.filter(o=>o.isEnemy);
    const charOpps=opps.filter(o=>!o.isEnemy);
    const fmtOppOpt=o=>{
      const pfx=o.isEnemy?(isGmHere?(o.diceVisible?'👹 👁️ ':'👹 🙈 '):'👹 '):'';
      const sfx=o.isSelf?' (Aktiv)':(o.isEnemy&&isGmHere&&!o.diceVisible?' (SL)':'');
      return `<option value="${esc(o.id)}" ${D.oppCharId===o.id?'selected':''}>${pfx}${esc(o.name)}${sfx}</option>`;
    };
    const pickerOptsHtml=opps.length
      ?(enemyOpps.length&&charOpps.length
        ?`<optgroup label="🎭 NPCs (${enemyOpps.length})">${enemyOpps.map(fmtOppOpt).join('')}</optgroup><optgroup label="👥 Charaktere (${charOpps.length})">${charOpps.map(fmtOppOpt).join('')}</optgroup>`
        :opps.map(fmtOppOpt).join(''))
      :'<option value="">Keine Ziele in Kampagne</option>';
    const opp=T.opp;
    const loading=Boolean(opp?.loading||isForeignSheetLoading(D.oppCharId));
    const hideOpp=Boolean(opp?.hideDetails);
    const summaryChip=opp?.ready
      ?(opp.oppKind==='manual'
        ?`<div class="text-xs font-extrabold text-amber-300 truncate tabular">✎ ${esc(opp.oppShortLabel)}</div>`
        :(hideOpp?`<div class="text-[11px] font-bold text-indigo-300 truncate">🔒 ${esc(opp.oppKind==='attr'?opp.attrKey:opp.oppRollCat)} (verborgen)</div>`
          :`<div class="text-xs font-extrabold text-indigo-300 truncate tabular">${esc(opp.oppShortLabel)}</div>`))
      :(loading?`<div class="text-[11px] text-acc font-bold">⏳ Lade Ziel...</div>`:`<div class="text-[11px] t-mut">Ziel auswählen</div>`);
    const multiOn=Boolean(D.oppMultiMode);
    const selMultiIds=Array.isArray(D.oppCharIds)?D.oppCharIds.filter(Boolean):[];
    const anyMultiLoading=multiOn&&selMultiIds.some(cid=>isForeignSheetLoading(cid));
    if(multiOn){
      const selSet=new Set(selMultiIds);
      return `<div class="space-y-1.5 min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <button type="button" data-action="dice-toggle-opp-multi" data-tip="Zurück zur Einzelziel-Auswahl wechseln" class="btn py-0.5 px-2 text-[11px] font-black border-cyan-400/70 bg-cyan-500/20 text-cyan-100">🌐 Fläche (${selSet.size} ${selSet.size===1?'Ziel':'Ziele'})</button>
          <div class="inline-flex items-center gap-1">
            <button type="button" data-action="dice-opp-multi-preset" data-preset="enemies" data-tip="Alle sichtbaren NPCs auswählen" class="px-1.5 py-0.5 rounded border border-rose-400/45 bg-rose-500/12 text-rose-200 text-[10px] font-bold cursor-pointer">🎭 NPCs</button>
            <button type="button" data-action="dice-opp-multi-preset" data-preset="allies" data-tip="Alle Spieler-Charaktere auswählen" class="px-1.5 py-0.5 rounded border border-cyan-400/45 bg-cyan-500/12 text-cyan-200 text-[10px] font-bold cursor-pointer">👥 Helden</button>
            <button type="button" data-action="dice-opp-multi-preset" data-preset="clear" data-tip="Auswahl leeren" class="px-1.5 py-0.5 rounded border bdr-line bg-black/25 t-mut text-[10px] font-bold cursor-pointer">✕</button>
            <button type="button" data-action="refresh-dice-opp" data-tip="Alle ausgewählten Ziele aus der Cloud nachladen" class="btn w-6 h-6 p-0 text-[11px] shrink-0 ${(loading||anyMultiLoading)?'animate-spin':''}" ${(loading||anyMultiLoading)?'disabled':''}>🔄</button>
          </div>
        </div>
        <div class="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-0.5">${opps.length?opps.map(o=>{
          const on=selSet.has(o.id);
          const cls=on?(o.isEnemy?'border-rose-400 bg-rose-500/25 text-rose-100':'border-cyan-400 bg-cyan-500/25 text-cyan-100'):'bdr-line bg-black/25 t-mut hover:text-[var(--txt)]';
          return `<button type="button" data-action="dice-opp-multi-toggle" data-id="${esc(o.id)}" class="px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${cls}">${on?'☑ ':'☐ '}${o.isEnemy?'🎭 ':'👤 '}${esc(o.name)}</button>`;
        }).join(''):'<span class="text-[10px] t-mut">Keine Ziele in Kampagne</span>'}</div>
      </div>`;
    }
    return `<div class="flex items-center gap-1.5 min-w-0">
      <select data-dice-opp="charId" aria-label="Ziel-Charakter oder NPC wählen" class="inp flex-1 min-w-0 font-bold text-xs py-1">${pickerOptsHtml}</select>
      <button type="button" data-action="dice-toggle-opp-multi" data-tip="Flächeneffekt: mehrere Ziele gleichzeitig auswählen &amp; jedes Ziel einzeln abwehr-konfigurieren" class="btn h-7 px-1.5 text-[11px] font-black shrink-0 border-cyan-400/45 bg-cyan-500/10 text-cyan-200">🌐</button>
      <button type="button" data-action="refresh-dice-opp" data-tip="Aktuellen Stand des Ziels aus der Cloud nachladen" class="btn w-7 h-7 p-0 text-xs shrink-0 ${loading?'animate-spin':''}" ${loading?'disabled':''}>🔄</button>
    </div>
    <div class="flex items-center justify-between gap-1.5 pt-0.5 min-w-0">${summaryChip}</div>`;
  };

  const renderOppDetailTray=()=>{
    if(D.dMode!=='character') return '';
    const multiOn=Boolean(D.oppMultiMode);
    const selMultiIds=multiOn&&Array.isArray(D.oppCharIds)?D.oppCharIds.filter(Boolean):[];
    if(!opps.length){
      return `<div class="subcard py-2 px-2.5 border border-indigo-400/40 bg-indigo-500/5 text-[11px] t-mut">Noch keine Charaktere oder freigeschalteten NPCs in dieser Kampagne geladen. Klicke oben auf <strong>🔄</strong>.</div>`;
    }
    if(multiOn&&!selMultiIds.length){
      return `<div class="subcard py-2.5 px-3 border border-cyan-400/50 bg-cyan-500/8 text-xs font-bold text-cyan-200">🌐 Wähle oben mindestens ein Ziel für den Flächeneffekt aus, um pro Ziel die Abwehr (Ausweichen, Parieren, Blocken, Attribut, Fertigkeit) festzulegen.</div>`;
    }

    // Build per-target interactive overview cards when AoE multi-target mode is active
    let multiListHtml='';
    const activeFocusId=multiOn?getActiveMultiFocusId():'';
    if(multiOn&&selMultiIds.length){
      const quickDefs=[
        {m:'dodge',icon:'💨',tip:'Ausweichen'},
        {m:'parry',icon:'🛡️',tip:'Parieren'},
        {m:'block',icon:'🧱',tip:'Blocken'},
        {m:'attr',icon:'⚡',tip:'Attribut'},
        {m:'manual',icon:'✎',tip:'Manuell'}
      ];
      const rowsHtml=selMultiIds.map(tid=>{
        const isFocused=tid===activeFocusId;
        const Tm=calcThreshold({targetCharId:tid,previewOnly:true});
        const o=Tm.opp;
        const cfg=ensureOppConfig(tid);
        const isLoad=Boolean(o?.loading||isForeignSheetLoading(tid));
        const oHide=Boolean(o?.hideDetails);
        const listHit=opps.find(x=>x.id===tid);
        const nm=o?.oppName||listHit?.name||'Ziel';
        const isEn=Boolean(o?.isEnemy||listHit?.isEnemy);
        const activeQuick=cfg.kind==='manual'?'manual':(cfg.kind==='attr'?'attr':(cfg.kind==='skill'?'skill':(cfg.preset||'dodge')));
        let defSummary='';
        if(!o?.ready){
          defSummary=isLoad?'<span class="text-acc">⏳ Lädt…</span>':`<span class="text-rose-300">⚠️ ${esc(o?.error||'Nicht geladen')}</span>`;
        }else if(oHide){
          const kLbl=o.oppKind==='manual'?`✎ ${o.oppVal}`:(o.oppKind==='attr'?`⚡ ${o.attrKey}`:`🛡️ ${o.oppRollCat}`);
          defSummary=`<span class="text-indigo-200">🔒 ${esc(kLbl)}</span>`;
        }else{
          const gearNm=o.oppShield?` (${String(o.oppShield.name||'Schild').trim()})`:(o.oppWeapon?` (${String(o.oppWeapon.name||'Waffe').trim()})`:'');
          defSummary=`<span class="text-indigo-200">${esc(o.oppShortLabel)}${gearNm?`<span class="opacity-80">${esc(gearNm)}</span>`:''}</span>`;
        }
        const netTxt=Tm.rawNet>0?`+${Tm.rawNet}V`:(Tm.rawNet<0?`${Math.abs(Tm.rawNet)}N`:'±0');
        const netCls=Tm.rawNet>0?'text-emerald-300':(Tm.rawNet<0?'text-rose-300':'t-mut');
        const vnManualBadge=(cfg.advAdj||cfg.disAdj)?`<span class="px-1 py-0.2 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[9px] font-black tabular">${cfg.advAdj?`${fmtSign(cfg.advAdj)}V`:''}${cfg.advAdj&&cfg.disAdj?' ':''}${cfg.disAdj?`${fmtSign(cfg.disAdj)}N`:''}</span>`:'';
        return `<div class="rounded-lg border p-1.5 sm:p-2 transition-colors ${isFocused?'border-cyan-400 bg-cyan-500/14 ring-1 ring-cyan-400/50':'bdr-line bg-black/25 hover:border-indigo-400/50'}">
          <div class="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
            <button type="button" data-action="dice-opp-multi-focus" data-id="${esc(tid)}" class="flex-1 min-w-0 text-left cursor-pointer">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-[11px] font-black truncate ${isFocused?'text-cyan-100':''}">${isFocused?'▸ ':''}${isEn?'👹 ':'👤 '}${esc(nm)}</span>
                ${vnManualBadge}
              </div>
              <div class="text-[10px] font-bold tabular flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                ${defSummary}
                ${o?.ready?`<span class="text-acc font-black">Schw. ${Tm.th} (${Tm.chance}%)</span><span class="${netCls} font-extrabold">${Tm.effAdv}V/${Tm.effDis}N (${netTxt})</span>`:''}
              </div>
            </button>
            <div class="inline-flex items-center gap-0.5 shrink-0">
              ${quickDefs.map(qd=>`<button type="button" data-action="dice-opp-multi-quick-def" data-id="${esc(tid)}" data-mode="${qd.m}" data-tip="${esc(nm)}: ${qd.tip}" class="w-7 h-7 sm:w-6 sm:h-6 rounded border text-[11px] flex items-center justify-center cursor-pointer ${activeQuick===qd.m?'border-cyan-300 bg-cyan-500/35 text-white shadow':'bdr-line bg-black/30 opacity-75 hover:opacity-100'}">${qd.icon}</button>`).join('')}
            </div>
          </div>
        </div>`;
      }).join('');
      multiListHtml=`<div class="subcard p-2 border border-cyan-400/50 bg-cyan-500/6 space-y-1.5 min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="text-[10px] font-black text-cyan-200 uppercase tracking-wider">🌐 Einzelabwehr je Ziel (${selMultiIds.length}) — antippen zum Bearbeiten</span>
          ${selMultiIds.length>1?`<button type="button" data-action="dice-opp-multi-apply-all" data-tip="Aktuellen Abwehr-Typ (Ausweichen/Parieren/Blocken/Attribut/Manuell) auf alle gewählten Ziele anwenden" class="px-1.5 py-0.5 rounded border border-cyan-400/55 bg-cyan-500/15 text-cyan-100 text-[10px] font-extrabold cursor-pointer">📋 Modus für alle</button>`:''}
        </div>
        <div class="space-y-1 max-h-52 overflow-y-auto pr-0.5">${rowsHtml}</div>
      </div>`;
    }

    const opp=T.opp;
    const hideOpp=Boolean(opp?.hideDetails);
    const loading=Boolean(opp?.loading||isForeignSheetLoading(opp?.charId||D.oppCharId));
    const errMsg=opp?.error||getForeignSheetError(opp?.charId||D.oppCharId);
    if(loading&&!opp?.ready){
      return `${multiListHtml}<div class="subcard py-2 px-2.5 border border-indigo-400/40 bg-indigo-500/5 text-[11px] text-acc font-bold">⏳ Lade Ziel-Daten aus der Cloud...</div>`;
    }
    if(!opp?.ready){
      return `${multiListHtml}${errMsg?`<div class="subcard py-2 px-2.5 border border-rose-500/40 bg-rose-500/10 text-[11px] text-rose-300 font-bold">⚠️ ${esc(errMsg)}</div>`:''}`;
    }
    const oppSheet=opp.oppSheet, oppM=opp.oppM;
    const oppCfg=opp.oppCfg||{kind:D.oppKind,preset:D.oppPreset,attrKey:D.oppAttrKey,skillId:D.oppSkillId,weaponId:D.oppWeaponId,manualDiff:D.oppManualDiff,advAdj:0,disAdj:0};
    const oppSkills=[...(oppSheet.skills||[])].filter(s=>s&&String(s.name||'').trim()).sort((a,b)=>String(a.name).localeCompare(String(b.name),'de'));
    const oppWeapons=[...(oppSheet.weapons||[])].filter(Boolean);
    const kindBar=hideOpp
      ?`<div class="inline-flex rounded-lg p-0.5 bg-black/25 border bdr-line text-[11px] shrink-0">
          <button type="button" data-action="dice-opp-kind" data-kind="preset" class="px-2 py-0.5 rounded font-extrabold ${opp.oppKind==='preset'?'bg-indigo-500/35 text-indigo-100':'t-mut'}">🛡️ Abwehr</button>
          <button type="button" data-action="dice-opp-kind" data-kind="attr" class="px-2 py-0.5 rounded font-extrabold ${opp.oppKind==='attr'?'bg-indigo-500/35 text-indigo-100':'t-mut'}">⚡ Attribut</button>
          <button type="button" data-action="dice-opp-kind" data-kind="manual" data-tip="Manuelle Schwierigkeit (z. B. 40) als Overwrite – Ziel bleibt für Trefferzonen, Rüstung &amp; Schaden aktiv" class="px-2 py-0.5 rounded font-extrabold ${opp.oppKind==='manual'?'bg-amber-500/35 text-amber-100':'t-mut'}">✎ Manuell</button>
        </div>`
      :`<div class="inline-flex rounded-lg p-0.5 bg-black/25 border bdr-line text-[11px] shrink-0">
          <button type="button" data-action="dice-opp-kind" data-kind="preset" class="px-2 py-0.5 rounded font-extrabold ${opp.oppKind==='preset'?'bg-indigo-500/35 text-indigo-100':'t-mut'}">🛡️ Abwehr</button>
          <button type="button" data-action="dice-opp-kind" data-kind="attr" class="px-2 py-0.5 rounded font-extrabold ${opp.oppKind==='attr'?'bg-indigo-500/35 text-indigo-100':'t-mut'}">⚡ Attr.</button>
          <button type="button" data-action="dice-opp-kind" data-kind="skill" class="px-2 py-0.5 rounded font-extrabold ${opp.oppKind==='skill'?'bg-indigo-500/35 text-indigo-100':'t-mut'}">🎯 Fert.</button>
          <button type="button" data-action="dice-opp-kind" data-kind="manual" data-tip="Manuelle Schwierigkeit (z. B. 40) als Overwrite – Ziel bleibt für Trefferzonen, Rüstung &amp; Schaden aktiv" class="px-2 py-0.5 rounded font-extrabold ${opp.oppKind==='manual'?'bg-amber-500/35 text-amber-100':'t-mut'}">✎ Manuell</button>
        </div>`;

    let detailHtml='';
    if(opp.oppKind==='manual'){
      const curManDiff=toInt(oppCfg.manualDiff,40);
      detailHtml=`<div class="space-y-1.5">
        <div class="flex items-center gap-2">
          <label class="text-[11px] font-bold text-amber-200 shrink-0">Schwierigkeit (Overwrite):</label>
          <input data-dice="oppManualDiff" data-tip="Mausrad drehen für ±1" type="text" inputmode="numeric" value="${curManDiff}" class="inp w-24 text-center text-base font-black tabular py-1 border-amber-400/60"/>
          <span class="text-[10px] t-mut leading-snug">Unabhängig von Gegner-Werten – Ziel bleibt für Schaden &amp; Rüstung aktiv.</span>
        </div>
        <div class="grid grid-cols-7 gap-0.5">${DIFF_PRESETS.map(v=>`<button type="button" data-action="dice-set-opp-manual-diff" data-val="${v}" class="btn py-0.5 px-0 text-[10px] tabular ${curManDiff===v?'btn-pri font-black':'opacity-80 hover:opacity-100'}">${v}</button>`).join('')}</div>
      </div>`;
    }else if(opp.oppKind==='preset'){
      const showAtkPreset=Boolean(D.wRollCat==='Parieren'||D.wRollCat==='Blocken'||D.wRollCat==='Ausweichen'||opp.oppPreset==='attack');
      const presetBtns=[
        {k:'dodge',l:'💨 Ausw.',tip:'Ausweichen (GW + Fertigkeit)'},
        {k:'parry',l:'🛡️ Par.',tip:'Parieren (PR + Waffe + Fertigkeit)'},
        {k:'block',l:'🧱 Block.',tip:'Blocken (ST + Waffe/Schild + Fertigkeit)'}
      ];
      if(showAtkPreset) presetBtns.push({k:'attack',l:'⚔️ Angr.',tip:'Waffenangriff des Gegners'});
      if(hideOpp){
        detailHtml=`<div class="grid ${presetBtns.length===4?'grid-cols-2 sm:grid-cols-4':'grid-cols-3'} gap-1">${presetBtns.map(pb=>`<button type="button" data-action="dice-opp-preset" data-preset="${pb.k}" data-tip="${esc(pb.tip)}" class="btn py-1 px-1 text-[11px] font-extrabold ${opp.oppPreset===pb.k?'btn-pri':''}">${pb.l}</button>`).join('')}</div>`;
      }else{
        const needsWeapon=opp.oppPreset==='parry'||opp.oppPreset==='block'||opp.oppPreset==='attack';
        const curWpVal=oppCfg.weaponId==='__none__'?'__none__':(opp.oppCombatRef||'__none__');
        const curSkVal=oppCfg.skillId==='__none__'?'__none__':(opp.sk?.id||'__none__');
        let oppItemOptsHtml='';
        if(needsWeapon){
          const fmtOppShieldOpt=sh=>{
            const nm=String(sh.name||'').trim()||'Schild';
            const bmS=formatBlockModShort(evalEqStatVal(sh.blockMod,oppM,oppSheet,{clampMin:-10,clampMax:10}).val);
            const grpV=evalEqStatVal(sh.grp,oppM,oppSheet).formatted;
            const eqTag=sh.equipped===false?' (Abgel.)':'';
            return `<option value="shield:${esc(sh.id)}" ${curWpVal===`shield:${sh.id}`?'selected':''}>🛡️ ${esc(nm)} (${bmS} • gRP ${esc(grpV)})${eqTag}</option>`;
          };
          const fmtOppWeaponOpt=w=>{
            const wn=String(w.name||'').trim()||getWeaponSubtype(w.wType).label;
            const eqTag=w.equipped===false?' (Abgel.)':'';
            return `<option value="${esc(w.id)}" ${curWpVal===w.id?'selected':''}>🗡️ ${esc(wn)}${eqTag}</option>`;
          };
          if(opp.oppPreset==='block'){
            const {shields:oppShields,blockWeapons:oppBlkWps}=getSheetBlockOptions(oppSheet);
            const shGrp=oppShields.length?`<optgroup label="🛡️ Schilde">${oppShields.map(fmtOppShieldOpt).join('')}</optgroup>`:'';
            const wpGrp=oppBlkWps.length?`<optgroup label="⚔️ Blockfähige Waffen">${oppBlkWps.map(fmtOppWeaponOpt).join('')}</optgroup>`:'';
            oppItemOptsHtml=`<option value="__none__" ${curWpVal==='__none__'?'selected':''}>Ohne Schild / Block-Waffe</option>${shGrp}${wpGrp}`;
          }else if(opp.oppPreset==='attack'){
            const oppShields=getSheetShields(oppSheet);
            const shGrp=oppShields.length?`<optgroup label="🛡️ Schilde (Schildangriff)">${oppShields.map(fmtOppShieldOpt).join('')}</optgroup>`:'';
            oppItemOptsHtml=`<option value="__none__" ${curWpVal==='__none__'?'selected':''}>Ohne Waffe</option>${oppWeapons.map(fmtOppWeaponOpt).join('')}${shGrp}`;
          }else{
            oppItemOptsHtml=`<option value="__none__" ${curWpVal==='__none__'?'selected':''}>Ohne Waffe</option>${oppWeapons.map(fmtOppWeaponOpt).join('')}`;
          }
        }
        detailHtml=`<div class="grid ${presetBtns.length===4?'grid-cols-2 sm:grid-cols-4':'grid-cols-3'} gap-1">${presetBtns.map(pb=>`<button type="button" data-action="dice-opp-preset" data-preset="${pb.k}" data-tip="${esc(pb.tip)}" class="btn py-1 px-1 text-[11px] font-extrabold ${opp.oppPreset===pb.k?'btn-pri':''}">${pb.l}</button>`).join('')}</div>
        <div class="grid grid-cols-1 ${needsWeapon?'sm:grid-cols-2':''} gap-1.5">
          ${needsWeapon?`<select data-dice-opp="weaponId" aria-label="Waffe oder Schild des Gegners" class="inp w-full text-xs font-bold py-1">${oppItemOptsHtml}</select>`:''}
          <select data-dice-opp="skillId" aria-label="Fertigkeit des Gegners" class="inp w-full text-xs font-bold py-1"><option value="__none__" ${curSkVal==='__none__'?'selected':''}>${opp.attrKey} ${opp.attrVal} (Ohne Fert.)</option>${oppSkills.map(sk=>{const b=getSkBonus(sk);return `<option value="${esc(sk.id)}" ${curSkVal===sk.id?'selected':''}>🎯 ${esc(sk.name)} (${fmtSign(b)})</option>`;}).join('')}</select>
        </div>`;
      }
    }else if(opp.oppKind==='attr'){
      detailHtml=`<div class="grid grid-cols-4 sm:grid-cols-8 gap-1">${ATTRS.map(a=>{const v=getAttrTot(a.k,oppM,oppSheet);return `<button type="button" data-action="dice-opp-attr" data-attr="${a.k}" class="btn py-1 px-0.5 flex-col gap-0 ${opp.attrKey===a.k?'btn-pri':''}"><span class="text-[9px]">${a.k}</span><span class="text-xs font-black tabular">${hideOpp?'??':v}</span></button>`;}).join('')}</div>`;
    }else{
      if(oppSkills.length){
        const curSkId=opp.sk?.id||oppSkills[0].id;
        detailHtml=`<select data-dice-opp="skillId" aria-label="Fertigkeit des Gegners" class="inp w-full text-xs font-bold py-1">${oppSkills.map(sk=>{const av=getAttrTot(sk.linkedAttr||'PR',oppM,oppSheet),b=getSkBonus(sk);return `<option value="${esc(sk.id)}" ${curSkId===sk.id?'selected':''}>${esc(sk.name)} • ${sk.linkedAttr||'PR'} ${av} ${fmtSign(b)} = ${av+b}</option>`;}).join('')}</select>`;
      }else{
        detailHtml=`<div class="text-[11px] t-mut">Dieser Charakter hat keine Fertigkeiten eingetragen.</div>`;
      }
    }
    const perTargetVnBar=multiOn?`<div class="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-white/10 text-[11px] tabular">
      <span class="text-[10px] font-extrabold text-cyan-200">🎯 Zusatz-Mod nur für ${esc(opp.oppName)}:</span>
      <div class="inline-flex items-center gap-2">
        <div class="inline-flex items-center gap-1">
          <span class="text-[10px] font-bold text-emerald-300">V</span>
          <button type="button" data-action="dice-opp-multi-vn" data-id="${esc(opp.charId)}" data-kind="adv" data-d="-1" class="btn w-6 h-6 p-0 text-xs">−</button>
          <span class="min-w-[20px] text-center font-black text-emerald-300">${toInt(oppCfg.advAdj,0)?fmtSign(toInt(oppCfg.advAdj,0)):'0'}</span>
          <button type="button" data-action="dice-opp-multi-vn" data-id="${esc(opp.charId)}" data-kind="adv" data-d="1" class="btn w-6 h-6 p-0 text-xs">+</button>
        </div>
        <div class="inline-flex items-center gap-1">
          <span class="text-[10px] font-bold text-rose-300">N</span>
          <button type="button" data-action="dice-opp-multi-vn" data-id="${esc(opp.charId)}" data-kind="dis" data-d="-1" class="btn w-6 h-6 p-0 text-xs">−</button>
          <span class="min-w-[20px] text-center font-black text-rose-300">${toInt(oppCfg.disAdj,0)?fmtSign(toInt(oppCfg.disAdj,0)):'0'}</span>
          <button type="button" data-action="dice-opp-multi-vn" data-id="${esc(opp.charId)}" data-kind="dis" data-d="1" class="btn w-6 h-6 p-0 text-xs">+</button>
        </div>
      </div>
    </div>`:'';
    const oppSizeInfo=getCharSizeInfo(oppSheet);
    const selfSizeInfo=isLobbyNeutralDice()?{level:0,lvlStr:'0',formatted:'Normal (0)'}:getCharSizeInfo(S);
    const hitSizeDiff=oppSizeInfo.level-selfSizeInfo.level;
    const isHitRoll=D.wRollCat==='Trefferwurf'||Boolean(getEffectiveDicePower()?.meta?.dealsEgDmg);
    const sizeBadgeCls=(isHitRoll&&hitSizeDiff!==0)
      ?(hitSizeDiff>0?'border-emerald-400/55 bg-emerald-500/15 text-emerald-200':'border-rose-400/55 bg-rose-500/15 text-rose-200')
      :(oppSizeInfo.level!==0?'border-amber-400/45 bg-amber-500/10 text-amber-200':'bdr-line bg-black/25 t-mut');
    const sizeTip=`Ziel-Größe: ${oppSizeInfo.formatted} • Eigene Größe: ${selfSizeInfo.formatted}${hitSizeDiff!==0?`\nAuf Trefferwürfe: ${hitSizeDiff>0?`+${hitSizeDiff} Vorteil${hitSizeDiff===1?'':'e'}`:`+${Math.abs(hitSizeDiff)} Nachteil${Math.abs(hitSizeDiff)===1?'':'e'}`}`:'\nKein Größenunterschied (±0)'}`;
    return `${multiListHtml}<div class="subcard p-2.5 border ${multiOn?'border-cyan-400/55 bg-cyan-500/6':'border-indigo-400/45 bg-indigo-500/8'} space-y-2 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="text-[10px] font-black ${multiOn?'text-cyan-200':'text-indigo-300'} uppercase tracking-wider shrink-0">${multiOn?`⚙️ Abwehr: ${esc(opp.oppName)}`:'⚔️ Ziel'}</span>
          ${kindBar}
          <span data-tip="${esc(sizeTip)}" class="px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold tabular cursor-help shrink-0 ${sizeBadgeCls}">📏 ${esc(oppSizeInfo.formatted)}${(isHitRoll&&hitSizeDiff!==0)?` (${hitSizeDiff>0?`+${hitSizeDiff}V`:`+${Math.abs(hitSizeDiff)}N`})`:''}</span>
        </div>
      </div>
      ${errMsg?`<div class="text-[10px] text-amber-300 font-bold">⚠️ ${esc(errMsg)}</div>`:''}
      ${detailHtml}
      ${perTargetVnBar}
      <div class="text-[10px] font-bold text-indigo-300/90 text-right tabular truncate">${esc(hideOpp?`🔒 ${opp.oppName} • Details verborgen`:opp.oppBreak)}</div>
    </div>`;
  };

  const vbox=(ttl,mAct,mode,dirF,aF,sF,cF,mId,mCol,sVal,aL,sL)=>{
    const wKey=dirF==='cDirect'?'c':'d';
    const isDiffChanged=wKey==='d'&&(getEffD()!==40||D.dMode!=='direct');
    const diffResetBtn=wKey==='d'?`<button type="button" id="btnResetDiceDiff" data-action="reset-dice-diff" data-tip="Schwierigkeit auf 40 zurücksetzen" class="btn py-0 px-1.5 h-5 text-[10px] font-extrabold tabular ${isDiffChanged?'!border-amber-400 !bg-amber-500/25 text-amber-300':'opacity-65 hover:opacity-100'}">↺40</button>`:'';
    const diffPresetBar=(wKey==='d'&&mode!=='character')?`<div class="grid grid-cols-7 gap-0.5 pt-0.5" data-diff-presets="1">${DIFF_PRESETS.map(v=>{const active=D.dMode==='direct'&&toInt(D.dDirect)===v;return `<button type="button" data-action="dice-set-diff" data-val="${v}" class="btn py-0.5 px-0 text-[10px] tabular ${active?'btn-pri font-black':'opacity-80 hover:opacity-100'}">${v}</button>`;}).join('')}</div>`:'';
    const modeBtns=wKey==='d'
      ?`<div class="inline-flex rounded-lg p-0.5 bg-black/25 border bdr-line text-[10px] shrink-0"><button type="button" data-action="${mAct}" data-mode="direct" class="px-1.5 py-0.5 rounded font-bold ${mode==='direct'?'bg-acc-soft text-acc':'t-mut'}">Direkt</button><button type="button" data-action="${mAct}" data-mode="breakdown" class="px-1.5 py-0.5 rounded font-bold ${mode==='breakdown'?'bg-acc-soft text-acc':'t-mut'}">Split</button><button type="button" data-action="${mAct}" data-mode="character" data-tip="Gegen Charakterbogen oder Gegner würfeln" class="px-1.5 py-0.5 rounded font-bold ${mode==='character'?'bg-indigo-500/35 text-indigo-200':'t-mut'}">⚔️ Ziel</button></div>`
      :`<div class="inline-flex rounded-lg p-0.5 bg-black/25 border bdr-line text-[10px] shrink-0"><button type="button" data-action="${mAct}" data-mode="direct" class="px-1.5 py-0.5 rounded font-bold ${mode==='direct'?'bg-acc-soft text-acc':'t-mut'}">Direkt</button><button type="button" data-action="${mAct}" data-mode="breakdown" class="px-1.5 py-0.5 rounded font-bold ${mode==='breakdown'?'bg-acc-soft text-acc':'t-mut'}">Aufgeschl.</button></div>`;
    const bodyContent=(wKey==='d'&&mode==='character')
      ?renderOppTopCompact()
      :(mode==='direct'
        ?`<input data-dice="${dirF}" data-tip="Mausrad drehen für ±1" type="text" inputmode="numeric" value="${D[dirF]}" class="inp w-full text-lg font-black tabular py-1"/>`
        :`<div class="grid grid-cols-2 gap-1.5"><div><label class="block text-[9px] font-bold t-mut uppercase">${aL}</label><input data-dice="${aF}" data-tip="Mausrad drehen für ±1" type="text" inputmode="numeric" value="${D[aF]}" class="inp w-full font-bold tabular py-1"/></div><div><label class="block text-[9px] font-bold t-mut uppercase">${sL}</label><select data-dice-sel="${sF}" class="inp w-full font-bold py-1">${skOpts(D[sF])}</select></div></div>${D[sF]==='custom'?`<input data-dice="${cF}" type="text" inputmode="numeric" value="${D[cF]}" class="inp w-full text-xs font-bold py-1"/>`:''}<div id="${mId}" class="text-[11px] font-extrabold ${mCol} text-right tabular">${D[aF]} + ${sVal} = ${toInt(D[aF])+sVal}</div>`);
    return `<div class="subcard p-2.5 space-y-1.5 min-w-0 ${wKey==='d'&&mode==='character'?'border-indigo-400/55 bg-indigo-500/5':''}"><div class="flex items-center justify-between gap-1 min-w-0"><div class="flex items-center gap-1 min-w-0"><span class="text-[11px] font-extrabold uppercase tracking-wider truncate">${ttl}</span>${diffResetBtn}</div>${modeBtns}</div>${bodyContent}${diffPresetBar}</div>`;
  };

  const renderContextCard=()=>{
    const rawCat=D.wRollCat==='Parade'?'Parieren':D.wRollCat;
    const curCat=['Normaler Test','Trefferwurf','Parieren','Blocken','Ausweichen'].includes(rawCat)?rawCat:(D.weaponId?'Trefferwurf':D.shieldId?'Blocken':'Normaler Test');
    const modeBtns=[
      {c:'Normaler Test',l:'📋 Test'},
      {c:'Trefferwurf',l:'⚔️ Treffer'},
      {c:'Parieren',l:'🛡️ Par.'},
      {c:'Blocken',l:'🧱 Block'},
      {c:'Ausweichen',l:'💨 Ausw.'}
    ];
    const activePw=isNeutral?null:getEffectiveDicePower();
    const rollablePowers=isNeutral?[]:getRollablePowersList(S);
    const aw=(!isNeutral&&D.weaponId&&(!activePw||activePw.meta.useWeapon))?(S.weapons||[]).find(x=>x.id===D.weaponId):null;
    const ash=(!isNeutral&&D.shieldId&&(!activePw||activePw.meta.useWeapon))?(S.armors||[]).find(x=>x&&x.id===D.shieldId&&isArmorShield(x)):null;
    const activeItem=aw||ash;
    const wpApplies=activeItem?doesWeaponApplyToPool(activeItem,D.atkPool,curCat):true;
    const isHitMode=curCat==='Trefferwurf';
    const isDmgCapable=isHitMode||Boolean(activePw?.meta?.dealsEgDmg);
    const isBlockMode=curCat==='Blocken';
    const atkPool=normDmgPool(D.atkPool);
    const showWeaponBar=!isNeutral&&(isHitMode||curCat==='Parieren'||isBlockMode||Boolean(activeItem))&&(!activePw||activePw.meta.useWeapon);

    let powerRowHtml='';
    if(!isNeutral&&rollablePowers.length){
      const curPwRef=activePw?`${activePw.kind}:${activePw.item.id}`:'__none__';
      const pwOpts=rollablePowers.filter(x=>x.kind==='power');
      const augOpts=rollablePowers.filter(x=>x.kind==='augment');
      const fmtPwOpt=entry=>{
        const pm=getPowerActionRollMeta(entry.item);
        const pBits=[];
        if(pm.sk) pBits.push(pm.sk.name);
        if(pm.attrKey) pBits.push(pm.attrKey);
        const dmgSfx=pm.dealsEgDmg
          ?(pm.dmgPool==='both'?' • LP+mLP'
            :pm.dmgPool==='ap_map'?' • AP+mAP'
            :pm.dmgPool==='ap'?' • AP'
            :pm.dmgPool==='map'?' • mAP'
            :(pm.dmgPool==='mlp'?(pm.replaceDmgTypeMlp&&pm.dmgTypeMlp?` • ${pm.dmgTypeMlp} (mLP)`:' • EG mLP'):(pm.replaceDmgType&&pm.dmgType?` • ${pm.dmgType}`:' • EG')))
          :'';
        const parSfx=entry.parentName?` [↳ ${entry.parentName}]`:'';
        return `<option value="${esc(entry.ref)}" ${curPwRef===entry.ref?'selected':''}>${entry.kind==='augment'?'🧩':'✨'} ${esc(entry.name)}${parSfx}${pBits.length?` (${pBits.join('+')} = ${pm.pool})`:''}${dmgSfx}</option>`;
      };
      const selPwOptsHtml=(pwOpts.length&&augOpts.length)
        ?`<optgroup label="✨ Kräfte">${pwOpts.map(fmtPwOpt).join('')}</optgroup><optgroup label="🧩 Augmente">${augOpts.map(fmtPwOpt).join('')}</optgroup>`
        :rollablePowers.map(fmtPwOpt).join('');
      let activePwBannerHtml='';
      if(activePw){
        const pm=activePw.meta, it=activePw.item;
        const pills=[];
        if(pm.hasSelfMod){
          const isDis=pm.selfModKind==='dis';
          pills.push(`<span class="px-1.5 py-0.5 rounded border text-[10px] font-black tabular ${isDis?'border-rose-400/50 bg-rose-500/15 text-rose-200':'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'}">${fmtSign(pm.selfModVal)}${isDis?'N':'V'}</span>`);
        }
        if(pm.dealsEgDmg){
          const isFix=pm.dmgMode==='fixed';
          const fmtAmt=(v)=>isFix?`${v}`:`EG${v?` ${fmtSign(v)}`:''}`;
          if(atkPool==='both'){
            const lpDt=pm.replaceDmgType&&pm.dmgType?pm.dmgType:'Grundschaden';
            const mlpDt=pm.replaceDmgTypeMlp&&pm.dmgTypeMlp?pm.dmgTypeMlp:'mLP';
            pills.push(`<span class="px-1.5 py-0.5 rounded border border-rose-400/55 bg-rose-500/15 text-rose-200 text-[10px] font-black tabular">❤️ ${esc(fmtAmt(pm.dmgBonusVal))} → ${esc(lpDt)}</span>`);
            pills.push(`<span class="px-1.5 py-0.5 rounded border border-indigo-400/55 bg-indigo-500/15 text-indigo-200 text-[10px] font-black tabular">🧠 ${esc(fmtAmt(pm.dmgBonusMlpVal))} → ${esc(mlpDt)}</span>`);
          }else if(atkPool==='ap_map'){
            pills.push(`<span class="px-1.5 py-0.5 rounded border border-amber-400/55 bg-amber-500/15 text-amber-200 text-[10px] font-black tabular">⚡ ${esc(fmtAmt(pm.dmgBonusApVal))} AP</span>`);
            pills.push(`<span class="px-1.5 py-0.5 rounded border border-sky-400/55 bg-sky-500/15 text-sky-200 text-[10px] font-black tabular">🔷 ${esc(fmtAmt(pm.dmgBonusMapVal))} mAP</span>`);
          }else if(atkPool==='ap'){
            pills.push(`<span class="px-1.5 py-0.5 rounded border border-amber-400/55 bg-amber-500/15 text-amber-200 text-[10px] font-black tabular">⚡ ${esc(fmtAmt(pm.dmgBonusApVal))} AP</span>`);
          }else if(atkPool==='map'){
            pills.push(`<span class="px-1.5 py-0.5 rounded border border-sky-400/55 bg-sky-500/15 text-sky-200 text-[10px] font-black tabular">🔷 ${esc(fmtAmt(pm.dmgBonusMapVal))} mAP</span>`);
          }else if(atkPool==='mlp'){
            const mlpDt=pm.replaceDmgTypeMlp&&pm.dmgTypeMlp?pm.dmgTypeMlp:'Grundschaden';
            pills.push(`<span class="px-1.5 py-0.5 rounded border border-indigo-400/55 bg-indigo-500/15 text-indigo-200 text-[10px] font-black tabular">🧠 ${esc(fmtAmt(pm.dmgBonusMlpVal))} → ${esc(mlpDt)} (mLP)</span>`);
          }else{
            const dtTxt=pm.replaceDmgType&&pm.dmgType?pm.dmgType:'Grundschaden';
            pills.push(`<span class="px-1.5 py-0.5 rounded border border-amber-400/55 bg-amber-500/15 text-amber-200 text-[10px] font-black tabular">💥 ${esc(fmtAmt(pm.dmgBonusVal))} → ${esc(dtTxt)} (LP)</span>`);
          }
        }
        if(pm.hasTargetMod){
          const tIsDis=pm.targetModKind==='dis';
          pills.push(`<span class="px-1.5 py-0.5 rounded border border-indigo-400/55 bg-indigo-500/15 text-indigo-200 text-[10px] font-black tabular">🎯 Ziel ${fmtSign(pm.targetModVal)}${tIsDis?'N':'V'}</span>`);
        }
        if(pm.oppDefMode==='attr'){
          pills.push(`<span class="px-1.5 py-0.5 rounded border border-cyan-400/50 bg-cyan-500/15 text-cyan-200 text-[10px] font-black">🛡️ Ziel: ${esc(pm.oppDefAttr)}</span>`);
        }else if(pm.oppDefMode==='manual'){
          pills.push(`<span class="px-1.5 py-0.5 rounded border border-white/20 bg-black/25 t-mut text-[10px] font-black tabular">🛡️ Schwierigkeit ${pm.oppDefManualDiff}</span>`);
        }
        if(pm.useWeapon){
          pills.push(`<span class="px-1.5 py-0.5 rounded border border-cyan-400/50 bg-cyan-500/15 text-cyan-200 text-[10px] font-black">⚔️ +Waffe</span>`);
        }
        const stToks=parseStatusTokens(it.effects);
        const costSum=formatPwUseCosts(it);
        const isKraftPw=Array.isArray(it.actionSubs)&&it.actionSubs.includes('Kraftaktion');
        const hasFx=Boolean(it.fxDurOn||toInt(it.fxDmg,0)>0);
        if(isKraftPw){
          pills.push(`<span class="px-1.5 py-0.5 rounded border border-sky-400/50 bg-sky-500/15 text-sky-200 text-[10px] font-black" data-tip="Kraftaktion: wechselt den Charakter am Phasenende automatisch in die Ebbephase">🌊 Kraftaktion</span>`);
        }
        const hasAutoWork=Boolean(costSum)||stToks.length>0||hasFx;
        const autoOn=D.autoSpendPwCost!==false;
        const spendToggleBtn=hasAutoWork
          ?`<button type="button" data-action="toggle-dice-pw-autospend" aria-pressed="${autoOn?'true':'false'}" data-tip="${autoOn?'Standardmäßig aktiv: Beim Würfeln werden die Einsatzkosten &amp; Kraft-Effekte automatisch abgezogen/ausgelöst. Anklicken, um Kosten für diesen Wurf NICHT abzuziehen.':'Kostenabzug deaktiviert: Beim Würfeln werden aktuell keine Ressourcen abgezogen. Anklicken zum Aktivieren.'}" class="btn py-0.5 px-2 text-[10px] font-black shrink-0 ${autoOn?'btn-ok':'border-amber-400/60 bg-amber-500/15 text-amber-200'}">${autoOn?`☑ ⚡ Auto-Abzug${costSum?` (${esc(costSum)})`:''}`:(D.pwCostAlreadySpent?'✓ Bereits eingesetzt (kein Abzug)':'☐ ⚡ Kosten NICHT abziehen')}</button>`
          :'';
        const multiRollSwitchHtml=activePw.rollCount>1?`<div class="w-full flex flex-wrap items-center gap-1 pb-1 mb-0.5 border-b border-white/10">
          <span class="text-[10px] font-extrabold t-mut uppercase mr-0.5">Tests:</span>
          ${Array.from({length:activePw.rollCount},(_,i)=>{
            const rm=getPowerActionRollMeta(it,null,S,i);
            const rLbl=String(rm.rollLabel||'').trim()||`Test ${i+1}`;
            const oppSfx=rm.oppDefMode==='attr'?` vs.${rm.oppDefAttr}`:(rm.oppDefMode==='manual'?` Schwierigkeit ${rm.oppDefManualDiff}`:(rm.oppDefMode==='preset'?` vs.${({dodge:'Ausw.',parry:'Par.',block:'Block',attack:'Angr.'})[rm.oppDefPreset]||'Abw.'}`:''));
            const pSfx=rm.dealsEgDmg?` (${rm.dmgPool==='ap'?'AP':rm.dmgPool==='map'?'mAP':rm.dmgPool==='ap_map'?'AP+mAP':rm.dmgPool==='mlp'?'mLP':rm.dmgPool==='both'?'LP+mLP':'LP'})`:'';
            const rSpecs=getActiveStatusSpecs(it).filter(sp=>sp&&toInt(sp.rollIdx,-1)===i);
            const stHint=rSpecs.flatMap(sp=>sp.mode==='fixed'?getStatusSpecKeys(sp).map(k=>{
              const d=findStatusDef(k,S);
              return `${sp.op==='remove'?'−':''}${getStatusSpecStacksForKey(sp,k)}× ${d?.name||k}`;
            }):[]).join(', ');
            return `<button type="button" data-action="dice-switch-power-roll" data-ridx="${i}" ${stHint?`data-tip="Zugeordnete Statuseffekte: ${esc(stHint)}"`:''} class="btn py-0.5 px-2 text-[10px] font-black ${i===activePw.rollIdx?'btn-pri':'opacity-80 hover:opacity-100'}">${i+1}. ${esc(rLbl)}${esc(oppSfx)}${esc(pSfx)}${stHint?' ✨':''}</button>`;
          }).join('')}
          <button type="button" data-action="dice-roll-all-power-tests" data-tip="Würfelt alle ${activePw.rollCount} Tests dieser Kraft in einem Rutsch für das gewählte Ziel (oder alle ausgewählten Flächen-Ziele) und synchronisiert jeweils nur die zugeordneten Statuseffekte" class="btn py-0.5 px-2 text-[10px] font-black border-cyan-400/70 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30 ml-auto">⚡ Alle ${activePw.rollCount} Tests würfeln</button>
        </div>`:'';
        if(pills.length||spendToggleBtn||multiRollSwitchHtml){
          activePwBannerHtml=`<div class="px-2 py-1.5 rounded-lg border bdr-acc bg-acc-soft/20 flex flex-wrap items-center justify-between gap-1.5 min-w-0">
            ${multiRollSwitchHtml}
            <div class="flex flex-wrap items-center gap-1 min-w-0">${pills.join('')}</div>
            ${spendToggleBtn}
          </div>`;
        }
      }
      powerRowHtml=`<div class="space-y-1.5 pt-1.5 border-t border-white/10 min-w-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <select data-dice-power-sel="1" aria-label="Kraft oder Augment für Aktionswurf wählen" class="inp flex-1 min-w-0 text-xs font-bold py-1 ${activePw?'bdr-acc':''}">
            <option value="__none__" ${!activePw?'selected':''}>✨ Keine Kraft / Aktion</option>
            ${selPwOptsHtml}
          </select>
          ${activePw?`<button type="button" data-action="dice-clear-power" data-tip="Aktive Kraft aus Würfelassistent lösen" class="btn py-1 px-2 text-xs font-black shrink-0">✕</button>`:''}
        </div>
        ${activePwBannerHtml}
      </div>`;
    }

    let weaponRowHtml='';
    if(showWeaponBar){
      const weapons=S.weapons||[];
      const {shields:allShields,blockWeapons}=getSheetBlockOptions(S);
      const curSelVal=ash?`shield:${ash.id}`:(aw?aw.id:'__none__');
      const fmtSelfWeaponOpt=(w,sfx='')=>{
        const wSub=getWeaponSubtype(w.wType);
        const wNm=String(w.name||'').trim()||wSub.label;
        const wpPool=normDmgPool(w.dmgPool);
        const pTag=fmtAtkPoolSfx(wpPool);
        const isEq=w.equipped!==false;
        const hTag=w.hand==='main'?' [HH]':w.hand==='off'?' [NH]':(w.hand==='both'||w.grip==='2h')?' [2H]':w.hand==='none'?' [0H]':'';
        const eqTag=isEq?'':' (Abgelegt)';
        const wm=getWeaponRollMeta(w);
        return `<option value="${esc(w.id)}" ${curSelVal===w.id?'selected':''}>${wSub.icon} ${esc(wNm)}${hTag}${pTag}${sfx}${eqTag} (${wm.pool})</option>`;
      };
      const fmtSelfShieldOpt=sh=>{
        const shNm=String(sh.name||'').trim()||'Schild';
        const shPool=normDmgPool(sh.dmgPool);
        const pTag=isHitMode?fmtAtkPoolSfx(shPool):'';
        const isEq=sh.equipped!==false;
        const eqTag=isEq?'':' (Abgelegt)';
        const sm=getShieldRollMeta(sh);
        const grpV=evalEqStatVal(sh.grp).formatted;
        const bmTag=isBlockMode?` [${formatBlockModShort(sm.blockMod)} • gRP ${grpV}]`:` [gRP ${grpV}]`;
        return `<option value="shield:${esc(sh.id)}" ${curSelVal===`shield:${sh.id}`?'selected':''}>🛡️ ${esc(shNm)}${bmTag}${pTag}${eqTag} (${sm.pool})</option>`;
      };

      let selOptsHtml='';
      if(isBlockMode){
        const shGrp=allShields.length?`<optgroup label="🛡️ Schilde">${allShields.map(fmtSelfShieldOpt).join('')}</optgroup>`:'';
        const blkGrp=blockWeapons.length?`<optgroup label="⚔️ Blockfähige Waffen">${blockWeapons.map(w=>fmtSelfWeaponOpt(w,' [Blockfähig]')).join('')}</optgroup>`:'';
        const nonBlkFallback=(aw&&!isWeaponBlockable(aw))?`<optgroup label="Sonstige Waffe">${fmtSelfWeaponOpt(aw,' (nicht blockfähig)')}</optgroup>`:'';
        selOptsHtml=`<option value="__none__" ${curSelVal==='__none__'?'selected':''}>✊ Ohne Schild / Block-Waffe</option>${shGrp}${blkGrp}${nonBlkFallback}`;
      }else if(isHitMode){
        const wpGrp=weapons.length?(allShields.length?`<optgroup label="⚔️ Waffen">${weapons.map(w=>fmtSelfWeaponOpt(w)).join('')}</optgroup>`:weapons.map(w=>fmtSelfWeaponOpt(w)).join('')):'';
        const shGrp=allShields.length?`<optgroup label="🛡️ Schilde (Schildangriff)">${allShields.map(fmtSelfShieldOpt).join('')}</optgroup>`:'';
        selOptsHtml=`<option value="__none__" ${curSelVal==='__none__'?'selected':''}>✊ Ohne Waffe / Waffenlos</option>${wpGrp}${shGrp}`;
      }else{
        selOptsHtml=`<option value="__none__" ${curSelVal==='__none__'?'selected':''}>✊ Ohne Waffe / Waffenlos</option>${weapons.map(w=>fmtSelfWeaponOpt(w)).join('')}`;
      }

      let blockInfoStripHtml='';
      if(isBlockMode){
        if(ash){
          const curM=calcActiveMods();
          const bmVal=evalEqStatVal(ash.blockMod,curM,S,{clampMin:-10,clampMax:10}).val;
          const bmCls=bmVal>0?'text-emerald-300':bmVal<0?'text-rose-300':'t-mut';
          const shGrpEv=evalEqStatVal(ash.grp,curM,S), shCutEv=evalEqStatVal(ash.protCut,curM,S), shPrcEv=evalEqStatVal(ash.protPierce,curM,S), shImpEv=evalEqStatVal(ash.protImpact,curM,S), shMrsEv=evalEqStatVal(ash.mentalProt,curM,S);
          blockInfoStripHtml=`<div class="px-2 py-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/10 text-[11px] flex flex-wrap items-center justify-between gap-1.5 tabular">
            <span class="font-bold text-cyan-200">🛡️ Schild-Block: <strong class="text-emerald-300">gRP ${esc(shGrpEv.formatted)}</strong> (Sn ${esc(shCutEv.formatted)} / Dß ${esc(shPrcEv.formatted)} / Es ${esc(shImpEv.formatted)}${shMrsEv.val?` / mRP ${esc(shMrsEv.formatted)}`:''}) + Zonenrüstung</span>
            <span class="font-black ${bmCls} shrink-0">Block-Mod ${esc(formatBlockModLong(bmVal))}</span>
          </div>`;
        }else if(aw&&isWeaponBlockable(aw)){
          blockInfoStripHtml=`<div class="px-2 py-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/10 text-[11px] font-bold text-emerald-200">🧱 Blockfähige Waffe aktiv → reduziert Schaden bei erfolgreichem Block um <strong>−2</strong> (Angreifer zählt statisch als 3 EG, kein Krit)</div>`;
        }else if(!allShields.length&&!blockWeapons.length){
          blockInfoStripHtml=`<div class="px-2 py-1.5 rounded-lg border bdr-line bg-black/20 text-[10px] t-mut">ℹ️ Keine Schilde (unter Rüstungen) oder Waffen mit Tag „Blockfähig“ eingetragen.</div>`;
        }
      }

      const poolLabelMap={lp:'❤️ LP',mlp:'🧠 mLP',both:'❤️+🧠 LP/mLP',ap:'⚡ AP',map:'🔷 mAP',ap_map:'⚡+🔷 AP/mAP'};
      const mismatchHtml=(activeItem&&!wpApplies)?`<div class="p-2 rounded-lg border border-amber-400/55 bg-amber-500/12 text-[11px] flex flex-wrap items-center justify-between gap-1.5">
        <span class="font-bold text-amber-200 min-w-0">⚠️ <strong>${esc(String(activeItem.name||'').trim()||(ash?'Schild':getWeaponSubtype(activeItem.wType).label))}</strong> gilt für ${poolLabelMap[normDmgPool(activeItem.dmgPool)]||'❤️ LP'} – pausiert für diesen ${poolLabelMap[normDmgPool(atkPool)]||'❤️ LP'}-Trefferwurf.</span>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" data-action="${ash?'set-ar-dmgpool':'dice-wp-set-pool'}" data-id="${esc(activeItem.id)}" data-pool="${esc(normDmgPool(atkPool))}" class="btn py-0.5 px-2 text-[10px] font-black border-purple-400/60 bg-purple-500/20 text-purple-200">Auf ${poolLabelMap[normDmgPool(atkPool)]||'LP'} umstellen</button>
          <button type="button" data-action="dice-clear-weapon-only" class="btn py-0.5 px-2 text-[10px] font-bold">Ohne</button>
        </div>
      </div>`:'';

      const dwPair=(aw&&isHitMode&&wpApplies)?resolveDualWieldPair(aw,S):null;
      const dwOvr=String(D.dualWieldOvr||'off');
      const isDwDualMode=Boolean(dwPair?.canDual&&(dwOvr==='both'||dwOvr==='main'||dwOvr==='offhand'||dwOvr==='auto'));
      const showDwBar=Boolean(dwPair&&(dwPair.canDual||dwPair.singleOffhand||dwOvr!=='off'));
      let dwBarHtml='';
      if(showDwBar){
        const curM=calcActiveMods();
        const renderHandCard=(handKey, wp, isOff)=>{
          const wm=getWeaponRollMeta(wp,curM,S);
          const wName=String(wp.name||'').trim()||getWeaponSubtype(wp.wType).label;
          const handSit=isOff?(D.dwOffSit||{}):(D.dwMainSit||{});
          const handAdvAdj=isOff?toInt(D.dwOffAdvAdj,0):toInt(D.dwMainAdvAdj,0);
          const handDisAdj=isOff?toInt(D.dwOffDisAdj,0):toInt(D.dwMainDisAdj,0);
          const Th=calcThreshold({
            previewOnly:true,
            weaponId:wp.id,
            shieldId:null,
            skillId:wm.sk?wm.sk.id:null,
            attrKey:wm.attrKey,
            cv:wm.pool,
            dualWieldOvr:isOff?'offhand':'main',
            sitActive:{...(D.sitActive||{}),...handSit},
            advAdj:toInt(D.advAdj,0)+handAdvAdj,
            disAdj:toInt(D.disAdj,0)+handDisAdj,
            includeInspiration:!isOff
          });
          const rawNet=Th.rawNet;
          const netCls=rawNet>0?'text-emerald-300':(rawNet<0?'text-rose-300':'t-mut');
          const netTxt=rawNet>0?`+${rawNet}V`:(rawNet<0?`${Math.abs(rawNet)}N`:'±0');
          const srcParts=buildAdvSrcShortList(Th).slice(0,5);
          const srcChips=srcParts.map(pt=>{
            const isN=/^[+-]\d+N\b/.test(pt), isRed=/^-\d+N\b/.test(pt), isMan=/\(Manuell\)$/.test(pt);
            const cls=isMan?'bg-amber-500/15 text-amber-200 border-amber-400/40':(isN&&!isRed)?'bg-rose-500/15 text-rose-200 border-rose-500/35':'bg-emerald-500/15 text-emerald-200 border-emerald-500/35';
            return `<span class="px-1.5 py-0.5 rounded border text-[10px] font-bold tabular ${cls}">${esc(pt)}</span>`;
          }).join('');
          const handSitHtml=(Th.sitOptions||[]).length
            ?`<div class="flex flex-wrap gap-1 pt-1 border-t border-white/10">${Th.sitOptions.map(so=>{
                const badge=so.reduceDis?`−${so.reduceDis}N`:so.adv?`+${so.adv}V`:so.dis?`+${so.dis}N`:'±0';
                const on=Boolean(handSit[so.sitKey]||(D.sitActive||{})[so.sitKey]);
                return `<button type="button" data-action="dice-dw-hand-sit" data-hand="${handKey}" data-sit="${esc(so.sitKey)}" class="px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${on?(so.dis>0&&!so.adv?'bg-rose-600 text-white border-rose-400':'bg-emerald-600 text-white border-emerald-400'):'bdr-line bg-black/25 opacity-85 hover:opacity-100'}">${on?'☑':'☐'} ${esc(so.sitLabel)} (${badge})</button>`;
              }).join('')}</div>`
            :'';
          const offSelectHtml=(isOff&&!dwPair.isSplitDouble&&dwPair.offCandidates.length>1)
            ?`<select data-dice-dw="offWeaponId" aria-label="Nebenhand-Waffe wählen" class="inp w-full text-base sm:text-xs font-extrabold py-1 mt-1">${dwPair.offCandidates.map(cw=>{
                const cNm=String(cw.name||'').trim()||getWeaponSubtype(cw.wType).label;
                const cWm=getWeaponRollMeta(cw,curM,S);
                return `<option value="${esc(cw.id)}" ${cw.id===wp.id?'selected':''}>🗡️ ${esc(cNm)} (${cWm.attrKey}${cWm.sk?`+${cWm.sk.name}`:''} = ${cWm.pool})</option>`;
              }).join('')}</select>`
            :`<div class="text-xs font-black truncate mt-0.5">🗡️ ${esc(wName)}${dwPair.isSplitDouble?(isOff?' (2. Ende)':' (1. Ende)'):''}</div>`;
          const inspBadge=(!isOff&&S.inspirationActive)?`<span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[9px] font-black">✨ Inspiration (+1V)</span>`:'';
          return `<div class="rounded-xl border p-2.5 space-y-1.5 min-w-0 ${isOff?'border-rose-400/55 bg-rose-500/8':'border-amber-400/55 bg-amber-500/8'}">
            <div class="flex items-center justify-between gap-1.5">
              <span class="text-[11px] font-black ${isOff?'text-rose-200':'text-amber-200'}">${isOff?'🤚 Nebenhand':'🖐️ Haupthand'}</span>
              <span class="px-1.5 py-0.5 rounded-md text-[10px] font-black tabular ${isOff?'bg-rose-500/30 text-rose-100 border border-rose-400/60':'bg-amber-500/25 text-amber-100 border border-amber-400/60'}">${isOff?'+2 Nachteile':'+1 Nachteil'}</span>
            </div>
            ${offSelectHtml}
            <div class="flex flex-wrap items-center justify-between gap-1 text-[11px] tabular">
              <span class="t-mut font-bold">${wm.attrKey} ${wm.attrVal}${wm.sk?` ${fmtSign(wm.skBonus)} ${esc(wm.sk.name)}`:''} = <strong class="text-[var(--txt)]">${wm.pool}</strong></span>
              ${inspBadge}
            </div>
            <div class="flex items-center justify-between gap-2 rounded-lg bg-black/30 border border-white/10 px-2 py-1.5 tabular">
              <div>
                <div class="text-[10px] t-mut font-bold uppercase leading-none">Schwelle</div>
                <div class="text-base font-black text-acc leading-tight">≤ ${Th.th} <span class="text-xs font-extrabold opacity-80">(${Th.chance}%)</span></div>
              </div>
              <div class="text-right">
                <div class="text-[10px] t-mut font-bold uppercase leading-none">Vor- / Nachteile</div>
                <div class="text-xs font-black ${netCls} leading-tight">${Th.effAdv}V / ${Th.effDis}N (${netTxt})</div>
              </div>
            </div>
            ${srcChips?`<div class="flex flex-wrap gap-1">${srcChips}</div>`:''}
            ${handSitHtml}
            <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-white/10 text-[10px] tabular">
              <div class="inline-flex items-center gap-1.5">
                <span class="inline-flex items-center gap-0.5">
                  <span class="font-bold text-emerald-300">V</span>
                  <button type="button" data-action="dice-dw-hand-vn" data-hand="${handKey}" data-kind="adv" data-d="-1" class="btn w-6 h-6 p-0 text-xs">−</button>
                  <span class="min-w-[16px] text-center font-black text-emerald-300">${handAdvAdj?fmtSign(handAdvAdj):'0'}</span>
                  <button type="button" data-action="dice-dw-hand-vn" data-hand="${handKey}" data-kind="adv" data-d="1" class="btn w-6 h-6 p-0 text-xs">+</button>
                </span>
                <span class="inline-flex items-center gap-0.5">
                  <span class="font-bold text-rose-300">N</span>
                  <button type="button" data-action="dice-dw-hand-vn" data-hand="${handKey}" data-kind="dis" data-d="-1" class="btn w-6 h-6 p-0 text-xs">−</button>
                  <span class="min-w-[16px] text-center font-black text-rose-300">${handDisAdj?fmtSign(handDisAdj):'0'}</span>
                  <button type="button" data-action="dice-dw-hand-vn" data-hand="${handKey}" data-kind="dis" data-d="1" class="btn w-6 h-6 p-0 text-xs">+</button>
                </span>
              </div>
              <button type="button" data-action="dice-roll-dw-single" data-hand="${handKey}" data-tip="Nur diese eine Hand einzeln würfeln (${isOff?'+2N':'+1N'})" class="btn py-1 px-2 text-[10px] font-black border-white/20 hover:border-acc">🎲 Nur ${isOff?'NH':'HH'}</button>
            </div>
          </div>`;
        };

        const otherSwitchWp=(dwPair.canDual&&!dwPair.isSplitDouble)?(dwPair.mainWp?.id===aw.id?dwPair.offWp:dwPair.mainWp):null;
        const otherSwitchNm=otherSwitchWp?(String(otherSwitchWp.name||'').trim()||getWeaponSubtype(otherSwitchWp.wType).label):'';
        const singleBodyHtml=`<div class="space-y-1.5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <button type="button" data-action="set-dice-dw-ovr" data-ovr="off" class="btn min-h-[38px] py-1.5 px-2.5 text-xs font-extrabold justify-between ${dwOvr==='off'?'btn-ok ring-1 ring-emerald-400/70':'opacity-80 hover:opacity-100'}">
              <span>🖐️ Haupthand</span>
              <span class="px-1.5 py-0.5 rounded bg-black/25 text-[10px] font-black tabular">0 Nachteile</span>
            </button>
            <button type="button" data-action="set-dice-dw-ovr" data-ovr="single_offhand" class="btn min-h-[38px] py-1.5 px-2.5 text-xs font-extrabold justify-between ${dwOvr==='single_offhand'?'border-amber-400 bg-amber-500/25 text-amber-100 ring-1 ring-amber-400/70':'opacity-80 hover:opacity-100'}">
              <span>🤚 Nebenhand</span>
              <span class="px-1.5 py-0.5 rounded bg-black/25 text-[10px] font-black tabular">+1 Nachteil</span>
            </button>
          </div>
          ${otherSwitchWp?`<div class="flex items-center justify-between gap-2 text-[11px] pt-0.5">
            <span class="t-mut font-semibold">Zweite angelegte Waffe bereit: <strong class="text-[var(--txt)]">${esc(otherSwitchNm)}</strong></span>
            <button type="button" data-action="dice-switch-dw-weapon" data-id="${esc(otherSwitchWp.id)}" class="btn py-1 px-2 text-[11px] font-black bdr-acc bg-acc-soft text-acc shrink-0">⇄ Waffe wechseln</button>
          </div>`:''}
        </div>`;

        const dualBodyHtml=(dwPair.canDual&&dwPair.mainWp&&dwPair.offWp)?`<div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
            <span class="font-bold text-amber-200/95">⚔️ <strong>2 Angriffe:</strong> Haupthand <span class="text-amber-300 font-black">+1 Nachteil</span> · Nebenhand <span class="text-rose-300 font-black">+2 Nachteile</span></span>
            ${!dwPair.isSplitDouble?`<button type="button" data-action="dice-dw-swap-hands" data-tip="Haupthand- und Nebenhand-Waffe tauschen" class="btn py-1 px-2 text-[11px] font-black border-amber-400/55 bg-amber-500/15 text-amber-200 shrink-0">⇄ Hände tauschen</button>`:''}
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${renderHandCard('main', dwPair.mainWp, false)}
            ${renderHandCard('off', dwPair.offWp, true)}
          </div>
        </div>`:'';

        dwBarHtml=`<div class="p-2.5 rounded-xl border ${isDwDualMode?'border-amber-400/65 bg-amber-500/8':'border-emerald-400/45 bg-emerald-500/6'} space-y-2 min-w-0">
          <div class="grid ${dwPair.canDual?'grid-cols-2':'grid-cols-1'} gap-1 p-0.5 rounded-lg bg-black/30 border bdr-line">
            <button type="button" data-action="set-dice-dw-ovr" data-ovr="${aw.hand==='off'&&!isDwDualMode?dwOvr:'off'}" class="min-h-[36px] px-2.5 py-1.5 rounded-md text-xs font-black transition-colors cursor-pointer ${!isDwDualMode?'bg-emerald-600 text-white shadow':'t-mut hover:text-[var(--txt)]'}">🗡️ Einzelangriff</button>
            ${dwPair.canDual?`<button type="button" data-action="set-dice-dw-ovr" data-ovr="both" class="min-h-[36px] px-2.5 py-1.5 rounded-md text-xs font-black transition-colors cursor-pointer ${isDwDualMode?'bg-amber-500 text-slate-950 shadow':'t-mut hover:text-[var(--txt)]'}">⚔️ Beidhändig (2 Angriffe)</button>`:''}
          </div>
          ${isDwDualMode?dualBodyHtml:singleBodyHtml}
        </div>`;
      }

      let quickEditHtml='';
      if(aw&&D.wpEditOpen){
        const wPool=normDmgPool(aw.dmgPool);
        const hasMas=isWeaponMassiv(aw);
        const isRng=aw.wType==='ranged';
        const isEq=aw.equipped!==false;
        quickEditHtml=`<div class="p-2.5 rounded-lg border bdr-acc bg-black/25 space-y-2 text-xs min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 pb-1.5">
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] font-black text-acc uppercase tracking-wider">⚙️ Waffe anpassen</span>
              <button type="button" data-action="toggle-wp-eq" data-id="${esc(aw.id)}" class="btn py-0.5 px-1.5 text-[10px] font-extrabold ${isEq?'btn-ok':'opacity-70'}">${isEq?'✓ Angelegt':'○ Abgelegt'}</button>
            </div>
            <div class="inline-flex flex-wrap rounded-lg p-0.5 bg-black/30 border bdr-line text-[10px]">
              <button type="button" data-action="dice-wp-set-pool" data-id="${esc(aw.id)}" data-pool="lp" class="px-1.5 py-0.5 rounded font-black ${wPool==='lp'?'bg-rose-500/35 text-rose-200':'t-mut'}">❤️ LP</button>
              <button type="button" data-action="dice-wp-set-pool" data-id="${esc(aw.id)}" data-pool="mlp" class="px-1.5 py-0.5 rounded font-black ${wPool==='mlp'?'bg-indigo-500/35 text-indigo-200':'t-mut'}">🧠 mLP</button>
              <button type="button" data-action="dice-wp-set-pool" data-id="${esc(aw.id)}" data-pool="both" class="px-1.5 py-0.5 rounded font-black ${wPool==='both'?'bg-purple-500/35 text-purple-200':'t-mut'}">Beide</button>
              <button type="button" data-action="dice-wp-set-pool" data-id="${esc(aw.id)}" data-pool="ap" class="px-1.5 py-0.5 rounded font-black ${wPool==='ap'?'bg-amber-500/35 text-amber-200':'t-mut'}">⚡ AP</button>
              <button type="button" data-action="dice-wp-set-pool" data-id="${esc(aw.id)}" data-pool="map" class="px-1.5 py-0.5 rounded font-black ${wPool==='map'?'bg-sky-500/35 text-sky-200':'t-mut'}">🔷 mAP</button>
              <button type="button" data-action="dice-wp-set-pool" data-id="${esc(aw.id)}" data-pool="ap_map" class="px-1.5 py-0.5 rounded font-black ${wPool==='ap_map'?'bg-cyan-500/35 text-cyan-200':'t-mut'}">⚡+🔷</button>
            </div>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            <div class="min-w-0">
              <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Attribut${hasMas?' (Massiv→ST)':''}</label>
              <select data-dice-wp-edit="wAttr" data-wid="${esc(aw.id)}" ${hasMas?'disabled':''} class="inp w-full text-xs font-bold py-1">${ATTRS.map(a=>`<option value="${a.k}" ${(hasMas?'ST':aw.wAttr)===a.k?'selected':''}>${a.k} (${getAttrTot(a.k)})</option>`).join('')}</select>
            </div>
            <div class="min-w-0">
              <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Fertigkeit</label>
              <select data-dice-wp-edit="skillId" data-wid="${esc(aw.id)}" class="inp w-full text-xs font-bold py-1"><option value="" ${!aw.skillId?'selected':''}>Keine (+0)</option>${(S.skills||[]).map(sk=>`<option value="${esc(sk.id)}" ${aw.skillId===sk.id?'selected':''}>${esc(sk.name||'Fert.')} (${fmtSign(getSkBonus(sk))})</option>`).join('')}</select>
            </div>
            <div class="min-w-0 col-span-2 sm:col-span-1">
              <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Hand / Führung</label>
              <div class="grid grid-cols-4 gap-1">
                <button type="button" data-action="set-wp-hand" data-id="${esc(aw.id)}" data-hand="main" class="btn py-1 px-1 text-[10px] ${aw.hand==='main'?'btn-ok':''}">HH</button>
                <button type="button" data-action="set-wp-hand" data-id="${esc(aw.id)}" data-hand="off" class="btn py-1 px-1 text-[10px] ${aw.hand==='off'?'btn-ok':''}">NH</button>
                <button type="button" data-action="set-wp-hand" data-id="${esc(aw.id)}" data-hand="both" class="btn py-1 px-1 text-[10px] ${(aw.hand==='both'||aw.grip==='2h')?'btn-ok':''}">2H</button>
                <button type="button" data-action="set-wp-hand" data-id="${esc(aw.id)}" data-hand="none" data-tip="Keine Hand (0H)" class="btn py-1 px-1 text-[10px] ${aw.hand==='none'?'btn-ok':''}">0H</button>
              </div>
            </div>
          </div>
          ${isRng?`<div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <div class="min-w-0">
              <label class="block text-[9px] font-bold text-amber-400 uppercase mb-0.5">🎯 Munition</label>
              <select data-dice-wp-edit="ammoId" data-wid="${esc(aw.id)}" class="inp w-full text-xs font-bold py-1"><option value="" ${!aw.ammoId?'selected':''}>— Keine Munition —</option>${(S.ammos||[]).map(am=>`<option value="${esc(am.id)}" ${aw.ammoId===am.id?'selected':''}>${esc(am.name||'Munition')} (${am.qty} Stk.)</option>`).join('')}</select>
            </div>
            <div class="min-w-0">
              <label class="block text-[9px] font-bold text-amber-400 uppercase mb-0.5">💥 Schadenstyp (Waffe)</label>
              <select data-dice-wp-edit="dmgType" data-wid="${esc(aw.id)}" class="inp w-full text-xs font-bold py-1">
                <option value="" ${!normDmgType(aw.dmgType)?'selected':''}>Auto (nach Werten)</option>
                <option value="cut" ${normDmgType(aw.dmgType)==='cut'?'selected':''}>Schnitt</option>
                <option value="pierce" ${normDmgType(aw.dmgType)==='pierce'?'selected':''}>Durchstoß</option>
                <option value="impact" ${normDmgType(aw.dmgType)==='impact'?'selected':''}>Einschlag</option>
                ${(Array.isArray(aw.customDmg)?aw.customDmg:[]).filter(c=>c&&String(c.label||'').trim()).map(c=>{
                  const ck=`custom:${String(c.label).trim().toLowerCase()}`;
                  return `<option value="${esc(ck)}" ${normDmgType(aw.dmgType)===ck?'selected':''}>${esc(String(c.label).trim())}</option>`;
                }).join('')}
              </select>
            </div>
          </div>`:''}
          <div class="grid grid-cols-3 gap-1.5 tabular">
            <div><label class="block text-[9px] font-bold t-mut text-center mb-0.5">Schnitt</label><input data-dice-wp-inp="${esc(aw.id)}:dmgCut" type="text" value="${esc(aw.dmgCut)}" class="inp w-full text-center font-black py-1 text-xs"/></div>
            <div><label class="block text-[9px] font-bold t-mut text-center mb-0.5">Durchstoß</label><input data-dice-wp-inp="${esc(aw.id)}:dmgPierce" type="text" value="${esc(aw.dmgPierce)}" class="inp w-full text-center font-black py-1 text-xs"/></div>
            <div><label class="block text-[9px] font-bold t-mut text-center mb-0.5">Einschlag</label><input data-dice-wp-inp="${esc(aw.id)}:dmgImpact" type="text" value="${esc(aw.dmgImpact)}" class="inp w-full text-center font-black py-1 text-xs"/></div>
          </div>
          ${isWeaponBlockable(aw)?`<div class="min-w-0">
            <label class="block text-[9px] font-bold text-cyan-300 uppercase mb-0.5">🛡️ Blockzone (Std: Arm / Hand)</label>
            <input data-dice-wp-inp="${esc(aw.id)}:blockZone" type="text" value="${esc(aw.blockZone||'')}" placeholder="Arm / Hand" class="inp w-full text-xs font-bold py-1"/>
          </div>`:''}
        </div>`;
      }else if(ash&&D.wpEditOpen){
        const shPool=normDmgPool(ash.dmgPool);
        const isEq=ash.equipped!==false;
        const bm=evalEqStatVal(ash.blockMod,null,S,{clampMin:-10,clampMax:10}).val;
        quickEditHtml=`<div class="p-2.5 rounded-lg border border-cyan-400/50 bg-black/25 space-y-2 text-xs min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 pb-1.5">
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] font-black text-cyan-300 uppercase tracking-wider">⚙️ Schild anpassen</span>
              <button type="button" data-action="toggle-ar-eq" data-id="${esc(ash.id)}" class="btn py-0.5 px-1.5 text-[10px] font-extrabold ${isEq?'btn-ok':'opacity-70'}">${isEq?'✓ Angelegt':'○ Abgelegt'}</button>
            </div>
            <div class="inline-flex flex-wrap rounded-lg p-0.5 bg-black/30 border bdr-line text-[10px]">
              <button type="button" data-action="set-ar-dmgpool" data-id="${esc(ash.id)}" data-pool="lp" class="px-1.5 py-0.5 rounded font-black ${shPool==='lp'?'bg-rose-500/35 text-rose-200':'t-mut'}">❤️ LP</button>
              <button type="button" data-action="set-ar-dmgpool" data-id="${esc(ash.id)}" data-pool="mlp" class="px-1.5 py-0.5 rounded font-black ${shPool==='mlp'?'bg-indigo-500/35 text-indigo-200':'t-mut'}">🧠 mLP</button>
              <button type="button" data-action="set-ar-dmgpool" data-id="${esc(ash.id)}" data-pool="both" class="px-1.5 py-0.5 rounded font-black ${shPool==='both'?'bg-purple-500/35 text-purple-200':'t-mut'}">Beide</button>
              <button type="button" data-action="set-ar-dmgpool" data-id="${esc(ash.id)}" data-pool="ap" class="px-1.5 py-0.5 rounded font-black ${shPool==='ap'?'bg-amber-500/35 text-amber-200':'t-mut'}">⚡ AP</button>
              <button type="button" data-action="set-ar-dmgpool" data-id="${esc(ash.id)}" data-pool="map" class="px-1.5 py-0.5 rounded font-black ${shPool==='map'?'bg-sky-500/35 text-sky-200':'t-mut'}">🔷 mAP</button>
              <button type="button" data-action="set-ar-dmgpool" data-id="${esc(ash.id)}" data-pool="ap_map" class="px-1.5 py-0.5 rounded font-black ${shPool==='ap_map'?'bg-cyan-500/35 text-cyan-200':'t-mut'}">⚡+🔷</button>
            </div>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <div class="min-w-0">
              <label class="block text-[9px] font-bold text-cyan-300 uppercase mb-0.5">Block-Mod (${esc(formatBlockModShort(bm))})</label>
              <div class="flex items-center gap-1 tabular">
                <button type="button" data-action="shield-blockmod-step" data-id="${esc(ash.id)}" data-d="-1" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">−</button>
                <span class="flex-1 text-center font-black text-xs ${bm>0?'text-emerald-300':bm<0?'text-rose-300':''}">${bm>0?'+'+bm:bm}</span>
                <button type="button" data-action="shield-blockmod-step" data-id="${esc(ash.id)}" data-d="1" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">+</button>
              </div>
            </div>
            <div class="min-w-0">
              <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Hand / Führung</label>
              <div class="grid grid-cols-4 gap-1">
                <button type="button" data-action="set-sh-hand" data-id="${esc(ash.id)}" data-hand="main" class="btn py-1 px-1 text-[10px] ${ash.hand==='main'?'btn-ok':''}">HH</button>
                <button type="button" data-action="set-sh-hand" data-id="${esc(ash.id)}" data-hand="off" class="btn py-1 px-1 text-[10px] ${ash.hand==='off'?'btn-ok':''}">NH</button>
                <button type="button" data-action="set-sh-hand" data-id="${esc(ash.id)}" data-hand="both" class="btn py-1 px-1 text-[10px] ${ash.hand==='both'?'btn-ok':''}">2H</button>
                <button type="button" data-action="set-sh-hand" data-id="${esc(ash.id)}" data-hand="none" data-tip="Keine Hand (0H)" class="btn py-1 px-1 text-[10px] ${ash.hand==='none'?'btn-ok':''}">0H</button>
              </div>
            </div>
            <div class="min-w-0">
              <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Attribut</label>
              <select data-dice-sh-edit="wAttr" data-sid="${esc(ash.id)}" class="inp w-full text-xs font-bold py-1">${ATTRS.map(a=>`<option value="${a.k}" ${(ash.wAttr||'ST')===a.k?'selected':''}>${a.k} (${getAttrTot(a.k)})</option>`).join('')}</select>
            </div>
            <div class="min-w-0">
              <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Fertigkeit</label>
              <select data-dice-sh-edit="skillId" data-sid="${esc(ash.id)}" class="inp w-full text-xs font-bold py-1"><option value="" ${!ash.skillId?'selected':''}>Keine (+0)</option>${(S.skills||[]).map(sk=>`<option value="${esc(sk.id)}" ${ash.skillId===sk.id?'selected':''}>${esc(sk.name||'Fert.')} (${fmtSign(getSkBonus(sk))})</option>`).join('')}</select>
            </div>
          </div>
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center justify-between gap-1">
              <label class="block text-[9px] font-bold text-cyan-300 uppercase">🛡️ Blockzone (${esc(getEffectiveBlockZoneLabel(ash))})</label>
              <button type="button" data-action="toggle-shield-no-blockzone" data-id="${esc(ash.id)}" aria-pressed="${hasNoPrimaryBlockZone(ash)?'true':'false'}" class="btn py-0.5 px-1.5 text-[10px] font-extrabold ${hasNoPrimaryBlockZone(ash)?'btn-pri':'opacity-80'}">${hasNoPrimaryBlockZone(ash)?'✓ ':''}🎲 Alle Zonen (W100)</button>
            </div>
            <input data-dice-sh-inp="${esc(ash.id)}:blockZone" type="text" value="${esc(ash.blockZone||'')}" placeholder="${hasNoPrimaryBlockZone(ash)?'Keine primäre Blockzone aktiv (normaler W100)...':'Arm / Hand'}" class="inp w-full text-xs font-bold py-1 ${hasNoPrimaryBlockZone(ash)?'opacity-65':''}"/>
          </div>
          <div class="grid grid-cols-3 gap-1.5 tabular">
            <div><label class="block text-[9px] font-bold t-mut text-center mb-0.5">Schnitt (Angr.)</label><input data-dice-sh-inp="${esc(ash.id)}:dmgCut" type="text" value="${esc(ash.dmgCut)}" class="inp w-full text-center font-black py-1 text-xs"/></div>
            <div><label class="block text-[9px] font-bold t-mut text-center mb-0.5">Durchstoß</label><input data-dice-sh-inp="${esc(ash.id)}:dmgPierce" type="text" value="${esc(ash.dmgPierce)}" class="inp w-full text-center font-black py-1 text-xs"/></div>
            <div><label class="block text-[9px] font-bold t-mut text-center mb-0.5">Einschlag</label><input data-dice-sh-inp="${esc(ash.id)}:dmgImpact" type="text" value="${esc(ash.dmgImpact)}" class="inp w-full text-center font-black py-1 text-xs"/></div>
          </div>
        </div>`;
      }

      let dmgTypePreviewHtml='';
      if(isHitMode&&activeItem&&wpApplies){
        if(aw&&aw.wType==='ranged'){
          const effAm=getEffectiveWeaponAmmo(aw,S);
          const customAll=[...(Array.isArray(aw.customDmg)?aw.customDmg:[]),...(Array.isArray(effAm?.customDmg)?effAm.customDmg:[])];
          const amDt=normDmgType(effAm?.dmgType);
          const wpDt=normDmgType(aw?.dmgType);
          if(amDt){
            dmgTypePreviewHtml=`<div class="px-2 py-1 rounded-lg border border-amber-400/45 bg-amber-500/10 text-[10px] font-bold text-amber-200 flex flex-wrap items-center justify-between gap-1"><span>💥 Schadenstyp: <strong>${esc(getDmgTypeLabel(amDt,customAll))}</strong></span><span class="t-mut">via Munition (${esc(effAm?.name||'Munition')})</span></div>`;
          }else if(wpDt){
            dmgTypePreviewHtml=`<div class="px-2 py-1 rounded-lg border border-amber-400/45 bg-amber-500/10 text-[10px] font-bold text-amber-200 flex flex-wrap items-center justify-between gap-1"><span>💥 Schadenstyp: <strong>${esc(getDmgTypeLabel(wpDt,customAll))}</strong></span><span class="t-mut">via Fernkampfwaffe</span></div>`;
          }else{
            dmgTypePreviewHtml=`<div class="px-2 py-1 rounded-lg border bdr-line bg-black/20 text-[10px] t-mut flex flex-wrap items-center justify-between gap-1"><span>💥 Schadenstyp: <strong>Auto</strong></span><span>in ⚙️ Anpassen oder Munition wählbar</span></div>`;
          }
        }else{
          const effAttr=aw?(isWeaponMassiv(aw)?'ST':(D.attrKey||aw.wAttr||'ST')):(D.attrKey||ash?.wAttr||'ST');
          const tags=Array.isArray(activeItem.tags)?activeItem.tags:[];
          const hasWk=tags.some(t=>/^wuchtklinge\b/i.test(String(t?.name||'').trim()));
          const hasWp=tags.some(t=>/^wuchtpieke\b/i.test(String(t?.name||'').trim()));
          const mappedDt=getMeleeAttrDmgType(effAttr);
          if(hasWk){
            dmgTypePreviewHtml=`<div class="px-2 py-1 rounded-lg border border-amber-400/45 bg-amber-500/10 text-[10px] font-bold text-amber-200 flex flex-wrap items-center justify-between gap-1"><span>💥 Schadenstyp: <strong>Einschlag-Schnitt</strong></span><span class="t-mut">Tag Wuchtklinge (${esc(effAttr)})</span></div>`;
          }else if(hasWp){
            dmgTypePreviewHtml=`<div class="px-2 py-1 rounded-lg border border-amber-400/45 bg-amber-500/10 text-[10px] font-bold text-amber-200 flex flex-wrap items-center justify-between gap-1"><span>💥 Schadenstyp: <strong>Einschlag-Durchstoß</strong></span><span class="t-mut">Tag Wuchtpieke (${esc(effAttr)})</span></div>`;
          }else if(mappedDt){
            dmgTypePreviewHtml=`<div class="px-2 py-1 rounded-lg border border-amber-400/45 bg-amber-500/10 text-[10px] font-bold text-amber-200 flex flex-wrap items-center justify-between gap-1"><span>💥 Schadenstyp: <strong>${esc(getDmgTypeLabel(mappedDt))}</strong></span><span class="t-mut">Attribut ${esc(effAttr)} (ST=Einschlag • PR=Durchstoß • GW=Schnitt)</span></div>`;
          }
        }
      }

      const handInfo=getHandAllocationInfo(S);
      const handWarnHtml=handInfo.hasConflict?`<div class="px-2 py-1.5 rounded-lg border border-amber-400/55 bg-amber-500/12 text-[10px] space-y-0.5 min-w-0" data-tip="${esc(handInfo.hint)}">
        <div class="font-extrabold text-amber-300">✋ ${esc(handInfo.headline)}</div>
        <div class="text-amber-100/90 break-words">${esc(handInfo.itemsSummary)} <span class="t-mut">(erlaubt, z. B. bei &gt;2 Armen)</span></div>
      </div>`:'';

      weaponRowHtml=`<div class="space-y-1.5 pt-1.5 border-t border-white/10 min-w-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <select data-dice-weapon-sel="1" aria-label="Waffe oder Schild aus Charakterbogen wählen" class="inp flex-1 min-w-0 text-xs font-bold py-1 ${activeItem&&!wpApplies?'border-amber-400/60 text-amber-200':ash?'border-cyan-400/55':''}">
            ${selOptsHtml}
          </select>
          ${activeItem?`<button type="button" data-action="toggle-dice-wp-edit" data-tip="${ash?'Schild direkt im Würfelassistenten anpassen':'Waffe direkt im Würfelassistenten anpassen (LP/mLP, Attribut, Fertigkeit, Munition, Schaden)'}" class="btn py-1 px-2 text-xs font-extrabold shrink-0 ${D.wpEditOpen?'btn-pri':''}">⚙️ <span class="hidden sm:inline">Anpassen</span></button>`:''}
        </div>
        ${blockInfoStripHtml}
        ${dmgTypePreviewHtml}
        ${handWarnHtml}
        ${aw?renderDiceMagazineStripHtml(aw):''}
        ${mismatchHtml}
        ${dwBarHtml}
        ${quickEditHtml}
      </div>`;
    }

    let aimBarHtml='';
    if(isDmgCapable&&expandDmgPools(atkPool).includes('lp')){
      const aim=T.aimInfo||resolveDiceAimInfo(T.opp);
      const aimOn=Boolean(aim&&aim.active);
      const modBadge=aim.mod>0?'+1V':aim.mod<0?'+1N':'±0';
      const modBadgeCls=aim.mod>0?'bg-emerald-500/25 text-emerald-300 border-emerald-400/50':aim.mod<0?'bg-rose-500/25 text-rose-300 border-rose-400/50':'bg-black/30 t-mut bdr-line';
      aimBarHtml=`<div class="pt-1.5 border-t border-white/10 space-y-1.5 min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
          <button type="button" data-action="toggle-dice-aim" aria-pressed="${aimOn?'true':'false'}" data-tip="Zielen auf eine bestimmte Körperzone: Groß = +1 Vorteil, Normal = ±0, Klein = +1 Nachteil (mit Größen-Overwrite)." class="btn py-0.5 px-2.5 text-[11px] font-extrabold ${aimOn?'border-cyan-400 bg-cyan-500/25 text-cyan-100':'opacity-85 hover:opacity-100'}">${aimOn?'☑':'☐'} 🎯 Zielen${aimOn?`: ${esc(aim.zoneName)}`:''}</button>
          ${aimOn?`<span class="px-1.5 py-0.5 rounded-md border text-[10px] font-black tabular ${modBadgeCls}">${esc(aim.effMeta.label)} (${modBadge})${aim.isOvr?' • Overwrite':''}</span>`:`<span class="text-[10px] t-mut">Groß +1V • Normal ±0 • Klein +1N</span>`}
        </div>
        ${aimOn?`<div class="p-2 rounded-lg border border-cyan-400/40 bg-cyan-500/8 space-y-1.5 min-w-0">
          <div class="flex flex-wrap items-center gap-1 min-w-0">
            ${(aim.zones||[]).map(z=>{
              const zn=String(z?.zone||'').trim();
              if(!zn) return '';
              const zm=getHitZoneSizeMeta(z?.size,zn);
              const isSel=zn.toLowerCase()===aim.zoneName.toLowerCase();
              const szCol=zm.key==='groß'?'text-emerald-300':zm.key==='klein'?'text-rose-300':'t-mut';
              return `<button type="button" data-action="dice-aim-zone" data-zone="${esc(zn)}" data-tip="Anvisieren: ${esc(zn)} (${esc(zm.short)})" class="btn py-0.5 px-2 text-[11px] font-extrabold ${isSel?'btn-pri':'opacity-85 hover:opacity-100'}">${esc(zn)} <span class="text-[9px] font-black ${isSel?'opacity-90':szCol}">(${zm.tag})</span></button>`;
            }).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-1 pt-1 border-t border-white/10 text-[10px]">
            <span class="t-mut font-bold mr-0.5">Größe:</span>
            <button type="button" data-action="dice-aim-ovr" data-ovr="auto" class="btn py-0.5 px-1.5 text-[10px] font-extrabold ${aim.ovr==='auto'?'btn-pri':''}">Auto (${esc(aim.baseMeta.label)})</button>
            ${HZ_SIZE_OPTS.map(o=>`<button type="button" data-action="dice-aim-ovr" data-ovr="${o.k}" class="btn py-0.5 px-1.5 text-[10px] font-extrabold ${aim.ovr===o.k?(o.mod>0?'btn-ok':o.mod<0?'bg-rose-600 text-white border-rose-500':'btn-pri'):''}">${esc(o.short)}</button>`).join('')}
          </div>
        </div>`:''}
      </div>`;
    }

    const attrStripHtml=`<div class="grid grid-cols-4 sm:grid-cols-8 gap-1 pt-1.5 border-t border-white/10">${ATTRS.map(a=>isNeutral
      ?`<button type="button" data-action="dice-pick-lobby-attr" data-attr="${a.k}" class="btn py-1 px-0.5 flex-col gap-0 ${D.label===`Freie Probe: ${a.k} (50)`?'btn-pri':''}"><span class="text-[9px] leading-none">${a.k}</span><span class="text-xs font-black tabular leading-tight">50</span></button>`
      :`<button type="button" data-action="dice-pick-attr" data-attr="${a.k}" class="btn py-1 px-0.5 flex-col gap-0 ${D.attrKey===a.k?'btn-pri':''}"><span class="text-[9px] leading-none">${a.k}</span><span class="text-xs font-black tabular leading-tight">${getAttrTot(a.k)}</span></button>`).join('')}</div>`;

    return `<div class="subcard p-2.5 space-y-2 min-w-0">
      ${isNeutral
        ?`<div class="flex items-center justify-between gap-2 text-[11px] font-extrabold text-acc"><span>🏰 Lobby-Modus (Neutral)</span><span class="t-mut font-semibold">${esc(CLOUD.currentUser||'Gast')}</span></div>`
        :`<div class="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
          <div class="flex flex-wrap items-center gap-1 min-w-0">${modeBtns.map(m=>`<button type="button" data-action="set-dice-wcat" data-wcat="${m.c}" class="btn py-0.5 px-2 text-[11px] font-extrabold ${curCat===m.c?'btn-pri':'opacity-85 hover:opacity-100'}">${m.l}</button>`).join('')}</div>
          ${isDmgCapable?`<div class="inline-flex flex-wrap rounded-lg p-0.5 bg-black/30 border bdr-line text-[10px] shrink-0" data-tip="Ziel-Pool für Trefferwurf &amp; Effekt-Schaden: LP, mLP, AP oder mAP (manuell überschreibbar)">
            <button type="button" data-action="set-dice-atkpool" data-pool="lp" class="px-1.5 py-0.5 rounded font-black transition-colors ${atkPool==='lp'?'bg-rose-500/35 text-rose-200':'t-mut hover:text-white'}">❤️ LP</button>
            <button type="button" data-action="set-dice-atkpool" data-pool="mlp" class="px-1.5 py-0.5 rounded font-black transition-colors ${atkPool==='mlp'?'bg-indigo-500/40 text-indigo-200':'t-mut hover:text-white'}">🧠 mLP</button>
            <button type="button" data-action="set-dice-atkpool" data-pool="both" class="px-1.5 py-0.5 rounded font-black transition-colors ${atkPool==='both'?'bg-purple-500/40 text-purple-100':'t-mut hover:text-white'}">❤️+🧠</button>
            <button type="button" data-action="set-dice-atkpool" data-pool="ap" class="px-1.5 py-0.5 rounded font-black transition-colors ${atkPool==='ap'?'bg-amber-500/40 text-amber-200':'t-mut hover:text-white'}">⚡ AP</button>
            <button type="button" data-action="set-dice-atkpool" data-pool="map" class="px-1.5 py-0.5 rounded font-black transition-colors ${atkPool==='map'?'bg-sky-500/40 text-sky-200':'t-mut hover:text-white'}">🔷 mAP</button>
            <button type="button" data-action="set-dice-atkpool" data-pool="ap_map" class="px-1.5 py-0.5 rounded font-black transition-colors ${atkPool==='ap_map'?'bg-cyan-500/40 text-cyan-100':'t-mut hover:text-white'}">⚡+🔷</button>
          </div>`:''}
        </div>`}
      ${powerRowHtml}
      ${weaponRowHtml}
      ${aimBarHtml}
      ${attrStripHtml}
    </div>`;
  };

  const mob=isMobileLayout();
  const activePwForBar=isNeutral?null:getEffectiveDicePower();
  const hdrOppSub=T.opp?.ready?(T.opp.hideDetails?` ⚔️ vs. 👹 ${esc(T.opp.oppName)}`:` ⚔️ vs. ${esc(T.opp.oppName)} (${esc(T.opp.oppShortLabel)})`):'';
  const adminSecretHdrBtn=CLOUD.isAdmin
    ?`<button type="button" data-action="toggle-dice-secret" data-tip="${secAct?'Geheimwurf aktiv – geht nicht in den Live-Feed (klicken für Öffentlich)':'Öffentlicher Live-Feed (klicken für geheimen Admin-Wurf)'}" class="btn py-1 px-2 text-xs font-black shrink-0 ${secAct?'bg-amber-500 text-slate-950 border-amber-300 shadow':'opacity-80'}">${secAct?'🕵️ Geheim':'👁️'}</button>`
    :'';
  const cCnt=Math.max(1,Math.min(100,toInt(D.customCnt,1))), cSides=Math.max(1,Math.min(1000,toInt(D.customSides,20))), cForm=`${cCnt}W${cSides}`;

  p.innerHTML=`<div class="card p-0 ${mob?'rounded-none border-0':'rounded-2xl'} ${secAct?'ring-2 ring-amber-400/70':''} flex-1 h-full flex flex-col min-h-0 overflow-hidden shadow-2xl relative">
    <div data-win-drag="dice" class="shrink-0 z-10 flex flex-wrap items-center justify-between gap-1.5 px-3 sm:px-3.5 py-2 border-b bdr-line win-drag-hdr" style="background:var(--surf2)">
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5 min-w-0">
          <h2 class="text-sm font-black truncate">🎲 Würfelassistent</h2>
          ${secAct?'<span class="px-1.5 py-0.2 rounded text-[9px] font-black bg-amber-500/25 text-amber-300 border border-amber-400/50 shrink-0">PRIVAT</span>':''}
        </div>
        <p class="text-[11px] text-acc font-bold truncate">${esc(D.label)}${hdrOppSub}</p>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        ${adminSecretHdrBtn}
        <button type="button" data-action="toggle-livedice" aria-label="Live-Würfel umschalten" data-tip="Live-Würfel-Fenster daneben ein-/ausblenden" class="btn py-1 px-2 text-xs ${LD.open?'btn-pri':''}">📡</button>
        ${renderWinCtrlBtns('dice')}
        ${xl&&!UI.inLobby?`<button type="button" data-action="toggle-dock" data-tip="${D.docked?'Als Overlay lösen':'Rechts andocken'}" class="hidden xl:inline-flex btn py-1 px-2 text-xs">${D.docked?'🗗':'📌'}</button>`:''}
        <button type="button" data-action="reset-dice" data-tip="Würfelassistent zurücksetzen" class="btn btn-err py-1 px-2 text-xs">↺</button>
        <button type="button" data-action="close-dice" aria-label="Schließen" class="btn btn-err ${mob?'w-9 h-9 p-0 text-sm':'py-1 px-2 text-xs'} font-black shrink-0">✕</button>
      </div>
    </div>

    <div data-dice-scroll-body="1" class="p-3 space-y-2.5 min-w-0 flex-1 min-h-0 overflow-y-auto overscroll-contain${mob?' safe-pb':''}">
      ${(!isNeutral&&T.matchedPrep)?`<div class="subcard py-1.5 px-2.5 border border-cyan-400/75 bg-cyan-500/15 flex flex-wrap items-center justify-between gap-2 min-w-0"><span class="text-xs font-black text-cyan-200 min-w-0 break-words">🎯 Vorbereitung aktiv (+${Math.max(0,toInt(T.matchedPrep.prep?.n,2))}V • ${esc(T.matchedPrep.label)})</span><div class="flex items-center gap-1 shrink-0"><button type="button" data-action="dice-toggle-prep-pause" data-tip="Vorbereitung nur für diesen Wurf pausieren (z. B. bei anderer Handlung)" class="btn py-0.5 px-2 text-[10px] border-cyan-400/50 text-cyan-200">⏸️ Pausieren</button><button type="button" data-action="dice-consume-prep" data-id="${esc(T.matchedPrep.prep.id)}" data-tip="Diese Vorbereitung vom Charakterbogen verbrauchen / entfernen" class="btn btn-ok py-0.5 px-2 text-[10px] font-black">✓ Verbrauchen</button></div></div>`:''}
      ${(!isNeutral&&!T.matchedPrep&&T.pausedPrep)?`<div class="subcard py-1.5 px-2.5 border bdr-line bg-black/25 flex flex-wrap items-center justify-between gap-2 min-w-0"><span class="text-xs font-bold t-mut min-w-0 break-words">🎯 Vorbereitung pausiert (${esc(T.pausedPrep.label)})</span><button type="button" data-action="dice-toggle-prep-pause" class="btn py-0.5 px-2 text-[10px] border-cyan-400/60 bg-cyan-500/15 text-cyan-200 font-extrabold shrink-0">▶ Aktivieren (+${Math.max(0,toInt(T.pausedPrep.prep?.n,2))}V)</button></div>`:''}
      ${(!isNeutral&&S.inspirationActive)?`<div class="subcard py-1.5 px-2.5 border border-amber-400 bg-amber-500/15 flex items-center justify-between gap-2"><span class="text-xs font-black text-amber-300">✨ Inspiration aktiv (+1 Vorteil für diesen Wurf)</span><button type="button" data-action="cancel-inspiration" class="btn py-0.5 px-2 text-[10px] border-amber-400/60 text-amber-200 shrink-0">↺ Zurück</button></div>`:''}

      ${renderContextCard()}

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        ${vbox('Eigener Wert','c-mode',D.cMode,'cDirect','cAttr','cSkill','cCustom','diceCMath','text-acc',cs,'Attribut','Fertigkeit')}
        ${vbox('Schwierigkeit','d-mode',D.dMode,'dDirect','dAttr','dSkill','dCustom','diceDMath','text-indigo-400',ds,'Gegner-Attr.','Gegner-Fert.')}
      </div>

      ${renderOppDetailTray()}

      <div id="diceAdvDisBox" class="subcard p-2.5 space-y-1.5">${buildAdvDisInnerHtml(T)}</div>

      ${(()=>{
        const isMultiBtn=Boolean(D.dMode==='character'&&D.oppMultiMode);
        const mCnt=isMultiBtn&&Array.isArray(D.oppCharIds)?D.oppCharIds.filter(Boolean).length:0;
        const awCur=(!isNeutral&&D.wRollCat==='Trefferwurf'&&D.weaponId)?(S.weapons||[]).find(w=>w&&w.id===D.weaponId):null;
        const dwCurPair=(awCur&&doesWeaponApplyToPool(awCur,D.atkPool,D.wRollCat))?resolveDualWieldPair(awCur,S):null;
        const isDualBothBtn=Boolean(!isMultiBtn&&dwCurPair?.canDual&&['both','main','offhand','auto'].includes(String(D.dualWieldOvr||'off')));
        let thBoxHtml=buildThresholdInnerHtml(T);
        if(isDualBothBtn&&dwCurPair.mainWp&&dwCurPair.offWp){
          const curM=calcActiveMods();
          const mMeta=getWeaponRollMeta(dwCurPair.mainWp,curM,S);
          const oMeta=getWeaponRollMeta(dwCurPair.offWp,curM,S);
          const Tm=calcThreshold({previewOnly:true,weaponId:dwCurPair.mainWp.id,shieldId:null,skillId:mMeta.sk?mMeta.sk.id:null,attrKey:mMeta.attrKey,cv:mMeta.pool,dualWieldOvr:'main',sitActive:{...(D.sitActive||{}),...(D.dwMainSit||{})},advAdj:toInt(D.advAdj,0)+toInt(D.dwMainAdvAdj,0),disAdj:toInt(D.disAdj,0)+toInt(D.dwMainDisAdj,0),includeInspiration:true});
          const To=calcThreshold({previewOnly:true,weaponId:dwCurPair.offWp.id,shieldId:null,skillId:oMeta.sk?oMeta.sk.id:null,attrKey:oMeta.attrKey,cv:oMeta.pool,dualWieldOvr:'offhand',sitActive:{...(D.sitActive||{}),...(D.dwOffSit||{})},advAdj:toInt(D.advAdj,0)+toInt(D.dwOffAdvAdj,0),disAdj:toInt(D.disAdj,0)+toInt(D.dwOffDisAdj,0),includeInspiration:false});
          thBoxHtml=`<div class="space-y-1 tabular">
            <div class="text-[10px] font-black text-amber-300 uppercase tracking-wider">⚔️ Beidhändiger Angriff (2 Würfe)</div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span>🖐️ <strong>HH (+1N):</strong> <strong class="text-lg text-acc">≤ ${Tm.th}</strong> <span class="t-mut font-bold">(${Tm.chance}%)</span></span>
              <span>🤚 <strong>NH (+2N):</strong> <strong class="text-lg text-rose-300">≤ ${To.th}</strong> <span class="t-mut font-bold">(${To.chance}%)</span></span>
            </div>
          </div>`;
        }
        const rollAction=isDualBothBtn?'dice-roll-dual-wield':'roll-d100';
        const btnLbl=isMultiBtn
          ?(secAct?`🕵️ 🌐 Gegen ${mCnt} ${mCnt===1?'Ziel':'Ziele'}!`:`🌐 Gegen ${mCnt} ${mCnt===1?'Ziel':'Ziele'} würfeln!`)
          :(isDualBothBtn
            ?(secAct?'🕵️ ⚔️ Beidhändig geheim!':'⚔️ Beidhändig würfeln (HH & NH)')
            :`${secAct?'🕵️ ':'🎲 '}${D.cnt===1?(secAct?'Geheim würfeln!':'Würfeln!'):D.cnt+(secAct?'× Geheim!':'× Würfeln!')}`);
        const btnCls=secAct
          ?'bg-gradient-to-r from-amber-500 to-purple-600 text-white border-amber-300 ring-2 ring-amber-400/50 shadow-lg'
          :(isMultiBtn?'border-cyan-400 bg-cyan-500/25 text-cyan-100 hover:bg-cyan-500/35':(isDualBothBtn?'border-amber-400 bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-lg':'btn-pri'));
        return `<div class="subcard p-3 border-2 ${secAct?'border-amber-400/70 bg-amber-500/5':(isDualBothBtn?'border-amber-400/70 bg-amber-500/10':'bdr-acc bg-acc-soft/15')} space-y-2.5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
          <div id="diceThBox" class="min-w-0 flex-1">${thBoxHtml}</div>
          <button type="button" data-action="${rollAction}" class="btn ${btnCls} w-full sm:w-auto sm:min-w-[172px] min-h-[44px] text-sm font-black px-5 shrink-0">${btnLbl}</button>
        </div>`;
      })()}
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 tabular">
          <div class="inline-flex items-center gap-1">
            <span class="text-[10px] font-extrabold t-mut uppercase mr-0.5">Würfe</span>
            <button type="button" data-action="cnt-step" data-d="-1" ${D.cnt<=1?'disabled':''} class="btn w-6 h-6 p-0">−</button>
            <select data-dice-sel="cnt" aria-label="Anzahl Würfe" class="inp py-0.5 px-1 text-xs font-extrabold tabular">${[1,2,3,4,5,6,7,8,9,10].map(n=>`<option value="${n}" ${D.cnt===n?'selected':''}>${n}</option>`).join('')}</select>
            <button type="button" data-action="cnt-step" data-d="1" ${D.cnt>=10?'disabled':''} class="btn w-6 h-6 p-0">+</button>
          </div>
          <div class="inline-flex flex-wrap items-center gap-1.5">
            <div ${T.critSrc?.length?`data-tip="${esc('Automatischer Krit-Bonus:\n'+T.critSrc.map(c=>`• ${c.srcName}: +${c.val}`).join('\n'))}"`:''} class="inline-flex items-center gap-1 ${T.autoCrit?'cursor-help':''}">
              <span class="text-[10px] font-extrabold text-amber-400 uppercase">Krit${T.autoCrit?` (+${T.autoCrit})`:''}</span>
              <button type="button" data-action="crit-step" data-d="-1" ${ci<=0?'disabled':''} class="btn w-6 h-6 p-0">−</button>
              <select data-dice-sel="crit" aria-label="Kritische Endziffer" class="inp py-0.5 px-1 text-xs font-extrabold tabular text-amber-400">${CRIT_SEQ.map(c=>`<option value="${c}" ${D.crit===c?'selected':''}>${c}</option>`).join('')}</select>
              <button type="button" data-action="crit-step" data-d="1" ${ci>=CRIT_SEQ.length-1?'disabled':''} class="btn w-6 h-6 p-0">+</button>
            </div>
            ${D.crit!=='1'?`<button type="button" data-action="crit-mode" class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 cursor-pointer">${D.critMode==='range'?`1–${D.crit} ↻`:`nur ${D.crit} ↻`}</button>`:''}
          </div>
        </div>
        ${(D.wRollCat==='Trefferwurf'||Boolean(activePwForBar?.meta?.dealsEgDmg))?`<button type="button" data-action="combat-open-blocked-3eg" data-tip="Öffnet direkt den Schadensrechner für einen erfolgreich geblockten Treffer (statisch 3 EG, kein kritischer Treffer; Verteidiger bestimmt die Trefferzone)." class="btn w-full py-1 px-2.5 text-[11px] font-extrabold border-amber-400/50 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20">🛡️ Geblockter Treffer (statisch 3 EG, kein Krit)</button>`:''}
      </div>

      ${secretBannerHtml}
      ${UI.lastRollHtml?`<div>${UI.lastRollHtml}</div>`:''}
      ${renderLeidenschaftFollowUpBox()}
      ${hooks.renderCombatDamageBox?.()||''}

      <div class="space-y-1.5 pt-1 border-t border-white/10">
        <div class="subcard py-2 px-2.5 space-y-2 border border-sky-400/30 bg-sky-500/5">
          <div class="flex items-center justify-between gap-2">
            <button type="button" data-action="toggle-dice-custom" class="flex items-center gap-1.5 text-left min-w-0 flex-1 cursor-pointer">
              <span class="text-xs font-black text-sky-400 w-3.5 shrink-0">${D.customOpen?'▾':'▸'}</span>
              <span class="text-xs font-extrabold text-sky-300 truncate">🎲 Freie Würfel</span>
            </button>
            <span id="lblCustomFormulaPill" class="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[11px] font-black tabular shrink-0">${esc(cForm)}</span>
          </div>
          ${D.customOpen?`<div class="space-y-2 pt-1.5 border-t bdr-line">
            <div class="grid grid-cols-7 gap-1">${[4,6,8,10,12,20,100].map(sd=>`<button type="button" data-action="dice-custom-preset" data-sides="${sd}" class="btn py-1 px-0 text-[11px] tabular ${cSides===sd?'btn-pri font-black':'opacity-85 hover:opacity-100'}">W${sd}</button>`).join('')}</div>
            <div class="grid grid-cols-12 gap-2 items-end tabular">
              <div class="col-span-5"><label class="block text-[10px] font-bold t-mut mb-0.5">Anzahl</label><input data-dice-custom="cnt" type="text" inputmode="numeric" value="${esc(D.customCnt)}" placeholder="1" class="inp w-full text-center font-black py-1 px-1"/></div>
              <div class="col-span-7"><label class="block text-[10px] font-bold t-mut mb-0.5">Seitenzahl</label><div class="flex items-center gap-1.5"><span class="text-sm font-black text-sky-400 shrink-0">W</span><input data-dice-custom="sides" type="text" inputmode="numeric" value="${esc(D.customSides)}" placeholder="20" class="inp w-full text-center font-black py-1 px-1"/></div></div>
            </div>
            <button type="button" id="btnRollCustomDice" data-action="roll-custom-dice" class="btn w-full py-1.5 px-3 text-xs font-black ${secAct?'border-amber-400 bg-amber-500/20 text-amber-200':'border-sky-400/60 bg-sky-500/20 text-sky-200'}">${secAct?'🕵️ 🎲 ':'🎲 '}${esc(cForm)}${secAct?' geheim würfeln':' würfeln'}</button>
          </div>`:''}
        </div>

        ${secretListHtml}

        <div class="subcard py-2 px-2.5 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <button type="button" data-action="toggle-dice-log" class="flex items-center gap-1.5 text-left min-w-0 flex-1 cursor-pointer">
              <span class="text-xs font-black t-mut w-3.5 shrink-0">${D.logOpen?'▾':'▸'}</span>
              <span class="text-xs font-extrabold t-mut truncate">📜 Würfel-Log (${diceLogs.length})</span>
            </button>
            ${diceLogs.length?`<button type="button" data-action="clear-dice-log" class="text-[10px] font-bold t-mut hover:text-rose-400 cursor-pointer shrink-0">Leeren</button>`:''}
          </div>
          ${D.logOpen?(diceLogs.length?`<div data-scroll-key="diceLog" class="space-y-1 max-h-40 overflow-y-auto text-xs pt-1 border-t border-white/10">${diceLogs.map(l=>`<div class="p-1.5 px-2 rounded-lg bg-black/25 border bdr-line space-y-0.5 min-w-0"><div class="flex justify-between gap-2 min-w-0"><span class="truncate"><strong>${esc(l.lbl)}</strong>${l.isCustomDice?`: ${esc(l.sum)}`:` [≤${l.th}]: ${l.sum}`}</span><span class="text-[10px] t-mut tabular shrink-0">${l.t}</span></div>${l.advSrc?`<div class="text-[10px] t-mut break-words">↳ ${esc(l.advSrc)}</div>`:''}</div>`).join('')}</div>`:`<div class="text-[11px] t-mut pt-1 border-t border-white/10">Noch keine Würfe im Verlauf.</div>`):''}
        </div>
      </div>
    </div>${renderWinResizeHandles('dice')}</div>`;
  if(snap) restoreScrollState(mount, snap);
  if(LD.open) renderLiveDice();
}

export function renderLiveDice(){
  const mount=$('liveDiceMount'), p=mount, bd=$('liveDiceBackdrop'), xl=window.innerWidth>=1280;
  if(!mount||!bd) return;
  const hadContent=mount.childElementCount>0;
  const snap=hadContent?captureScrollState(mount):null;
  applyWinFrame('livedice', mount, bd, WIN_DEFAULTS.livedice.dockClass); if(!LD.open){mount.innerHTML='';mount.dataset.lastCampId='';return;}
  const allCamps=getCampaigns().filter(c=>c&&(c.id==='default'||!c.archived));
  const visCamps=CLOUD.isAdmin?allCamps:(CLOUD.currentUser?allCamps.filter(c=>c.id==='default'||isUserInCampaign(c,CLOUD.currentUser)||canManageCampaign(c)):allCamps);
  const activeCampId=getActiveLiveCampaignId();
  const sameCamp=hadContent&&mount.dataset.lastCampId===activeCampId;
  const activeCampObj=allCamps.find(c=>c.id===activeCampId)||allCamps[0];
  const mob=isMobileLayout();
  p.innerHTML=`<div class="card p-0 ${mob?'rounded-none border-0':'rounded-2xl'} flex-1 h-full flex flex-col min-h-0 overflow-hidden shadow-2xl relative"><div data-win-drag="livedice" class="shrink-0 z-10 flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 border-b bdr-line win-drag-hdr" style="background:var(--surf2)">
    <div class="min-w-0 flex-1">
      <h2 class="text-sm font-extrabold truncate">📡 Live-Würfel der Gruppe</h2>
      <p class="text-[11px] text-acc font-bold truncate">📁 ${esc(activeCampObj?.name||'Hauptkampagne')}</p>
    </div>
    <div class="flex items-center gap-1.5 shrink-0">
      ${renderWinCtrlBtns('livedice')}${xl&&!UI.inLobby?`<button type="button" data-action="toggle-dock-livedice" class="hidden xl:inline-flex btn py-1 px-2 text-xs">${LD.docked?'🗗 Overlay':'📌 Andocken'}</button>`:''}
      <button type="button" data-action="toggle-dice" aria-label="Würfelassistent öffnen oder schließen" data-tip="Würfelassistent öffnen/schließen" class="btn ${D.open?'btn-pri':''} py-1 px-2 text-xs font-extrabold whitespace-nowrap">🎲 <span class="hidden sm:inline">Würfelassistent</span><span class="sm:hidden">Würfel</span></button>
      <button type="button" data-action="close-livedice" aria-label="Schließen" class="btn btn-err ${mob?'w-9 h-9 p-0 text-sm':'py-1 px-2 text-xs'} font-black shrink-0">✕</button>
    </div>
  </div>
  <div data-scroll-key="livediceBody" class="p-3 sm:p-3.5 flex-1 min-h-0 flex flex-col gap-3 ${mob?'overflow-y-auto overscroll-contain safe-pb':'overflow-hidden'}">
    <div data-scroll-key="livediceCamps" class="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0">
      ${visCamps.map(c=>{
        const isAct=c.id===activeCampId;
        const cCnt=getCampaignFilteredDiceFeed(c.id).length;
        return `<button type="button" data-action="select-campaign-tab" data-id="${esc(c.id)}" class="btn shrink-0 py-1 px-2.5 text-xs font-extrabold ${isAct?'btn-pri':'opacity-80 hover:opacity-100'}"><span>📁 ${esc(c.name||'Kampagne')}</span><span class="px-1.5 py-0.2 rounded-full text-[10px] bg-black/25 tabular">${cCnt}</span></button>`;
      }).join('')}
    </div>
    ${renderLobbyLiveDiceHtml(true)}
  </div>${renderWinResizeHandles('livedice')}</div>`;
  mount.dataset.lastCampId=activeCampId;
  if(snap) restoreScrollState(mount,snap,{preserveY:sameCamp});
}

export function rollW100(){
  try{if(window.crypto?.getRandomValues){const u=new Uint32Array(1);let r;do{window.crypto.getRandomValues(u);r=u[0];}while(r>=4294967200);return(r%100)+1;}}catch(e){}
  return Math.floor(Math.random()*100)+1;
}
export function rollShieldBlockZone(shield){
  if(hasNoPrimaryBlockZone(shield)) return null;
  const zones=shield&&isArmorShield(shield)?getShieldBlockZones(shield):[];
  if(zones.length<=1) return null;
  const idx=Math.floor(Math.random()*zones.length);
  return {shieldId:shield.id,roll:idx+1,total:zones.length,candidates:[...zones],picked:zones[idx]};
}
export function renderBlockFollowUpBox(){
  const activeSh=(!isLobbyNeutralDice()&&D.shieldId)?(S.armors||[]).find(a=>a&&a.id===D.shieldId&&isArmorShield(a)):null;
  const activeBlkWp=(!isLobbyNeutralDice()&&!activeSh&&D.weaponId)?(S.weapons||[]).find(w=>w&&w.id===D.weaponId&&isWeaponBlockable(w)):null;
  const noPrimaryBz=hasNoPrimaryBlockZone(activeSh);
  const bzLbl=getEffectiveBlockZoneLabel(activeSh||activeBlkWp);
  const shZones=(activeSh&&!noPrimaryBz)?getShieldBlockZones(activeSh):[];
  const bzRoll=(activeSh&&!noPrimaryBz&&shZones.length>1&&UI.lastBlockZoneRoll&&UI.lastBlockZoneRoll.shieldId===activeSh.id)?UI.lastBlockZoneRoll:null;
  const effHitZoneTxt=bzRoll?bzRoll.picked:bzLbl;
  const rolledZoneHtml=bzRoll
    ?`<div class="px-2.5 py-2 rounded-lg border-2 border-amber-400/65 bg-amber-500/15 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="min-w-0">
          <div class="font-black text-amber-200">🎲 Ausgewürfelte Blockzone (bei Durchschlag): <span class="text-white">${esc(bzRoll.picked)}</span></div>
          <div class="text-[10px] text-amber-200/80 tabular">Wurf ${bzRoll.roll}/${bzRoll.total} aus: ${esc(bzRoll.candidates.join(', '))}</div>
        </div>
        <button type="button" data-action="reroll-block-zone" class="btn py-1 px-2 text-[11px] font-extrabold border-amber-400/60 bg-black/25 text-amber-200 shrink-0">🎲 Neu würfeln</button>
      </div>`
    :'';
  const blkMitHtml=activeSh
    ?(()=>{
      const curM=calcActiveMods();
      const sGrp=evalEqStatVal(activeSh.grp,curM,S), sCut=evalEqStatVal(activeSh.protCut,curM,S), sPrc=evalEqStatVal(activeSh.protPierce,curM,S), sImp=evalEqStatVal(activeSh.protImpact,curM,S), sMrs=evalEqStatVal(activeSh.mentalProt,curM,S);
      return `<div class="px-2.5 py-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/12 text-[11px] font-bold text-cyan-200 tabular">🛡️ Schild-Block (<strong>${esc(String(activeSh.name||'').trim()||'Schild')}</strong> • Blockzone${shZones.length>1?'n':''}: <strong>${esc(bzLbl)}</strong>): gRP <strong>${esc(sGrp.formatted)}</strong> • Schnitt ${esc(sCut.formatted)} / Durchstoß ${esc(sPrc.formatted)} / Einschlag ${esc(sImp.formatted)}${sMrs.val?` / mRP ${esc(sMrs.formatted)}`:''} — <em>wird zu deiner normalen Zonenrüstung addiert!</em></div>`;
    })()
    :(activeBlkWp
      ?`<div class="px-2.5 py-1.5 rounded-lg border border-amber-400/45 bg-amber-500/10 text-[11px] font-bold text-amber-200">🧱 Blockfähige Waffe (<strong>${esc(String(activeBlkWp.name||'').trim()||'Waffe')}</strong> • Blockzone: <strong>${esc(bzLbl)}</strong>): reduziert den erlittenen Schaden um <strong>−2</strong> (+ normale Zonenrüstung).</div>`
      :`<div class="px-2.5 py-1.5 rounded-lg border bdr-line bg-black/20 text-[11px] font-bold t-mut">🛡️ Standard-Blockzone: <strong>${esc(bzLbl)}</strong></div>`);
  return `<div class="subcard mt-2 p-3 border-2 border-emerald-500/50 bg-emerald-500/10 space-y-2 text-left">
    <div class="text-xs font-extrabold text-emerald-300 flex flex-wrap items-center justify-between gap-2">
      <span>🛡️ Erfolgreich geblockt!</span>
      <span class="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[11px] font-black tabular">Angreifer: statisch 3 EG • kein Krit</span>
    </div>
    ${noPrimaryBz
      ?`<p class="text-[11px] t-mut leading-relaxed">Der Angriff gilt als mit <strong class="text-amber-200">3 EG</strong> (ohne kritischen Treffer) getroffen — da <strong class="text-cyan-200">keine primäre Blockzone</strong> aktiv ist, wird bei Durchschlag ein normaler <strong class="text-emerald-200">W100-Trefferwurf auf alle Zonen gleichzeitig</strong> gewürfelt.</p>`
      :`<p class="text-[11px] t-mut leading-relaxed">Der Angriff gilt als mit <strong class="text-amber-200">3 EG</strong> (ohne kritischen Treffer) getroffen — falls Schaden durchkommt, trifft er die Zone <strong class="text-emerald-200">${esc(effHitZoneTxt)}</strong>.</p>`}
    ${rolledZoneHtml}
    ${blkMitHtml}
  </div>`;
}
export function executeBlockFollowUpRoll(){
  // Veralteter 2. Block-Folgewurf wurde durch das 1-Wurf-Blocksystem (statisch 3 EG, kein Krit) ersetzt.
  renderDice();
}
export function renderDualWieldResultCardHtml(outcomes = [], combatHits = []){
  const list = Array.isArray(outcomes) ? outcomes : [];
  if(!list.length) return '';
  const hitsCnt = list.filter(o => o?.roll?.ok).length;
  const blkCnt = list.filter(o => o?.roll?.isBlocked && !o?.roll?.ok).length;
  const cardsHtml = list.map((o, idx) => {
    const x = o.roll || {};
    const isHit = Boolean(x.ok);
    const isBlk = Boolean(x.isBlocked && !isHit);
    const cardCls = isHit
      ? (x.crit ? 'crit-glow border-amber-400 bg-amber-500/15' : 'border-emerald-500/65 bg-emerald-500/10')
      : (isBlk ? 'border-amber-400/75 bg-amber-500/10' : 'border-rose-500/55 bg-rose-500/8 opacity-90');
    const hi = (combatHits || []).find(h => h && toInt(h.rollIdx, 0) === o.handIdx) || null;
    const zFull = hi && hi.zoneName ? (hi.subZoneName ? `${hi.zoneName} → ${hi.subZoneName}` : hi.zoneName) : '';
    const hzPill = zFull
      ? `<div class="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-extrabold tabular ${hi.isBlocked ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200' : 'border-amber-400/55 bg-amber-500/15 text-amber-200'}">${hi.isBlocked ? '🛡️ Blockzone' : '🎯 Zone'}: ${esc(zFull)}${hi.lastHzRoll !== null && hi.lastHzRoll !== undefined ? ` (${hi.lastHzRoll})` : ''}</div>`
      : '';
    const rtBadge = (x.altR !== null && x.altR !== undefined)
      ? `<div class="text-[10px] font-bold ${x.rollTwicePick === 'lowest' ? 'text-sky-300' : 'text-rose-300'} tabular">${x.rollTwicePick === 'lowest' ? '⚖️ 2× Niedr.' : '👑 2× Höher'}: ${x.rawR} vs. <span class="line-through opacity-60">${x.altR}</span></div>`
      : '';
    const hideOppLocal = Boolean(o.T?.opp?.ready && o.T.opp.hideDetails);
    const srcT = hideOppLocal ? { ...o.T, advSrc: (o.T.advSrc || []).filter(s => !s?.fromOpponent) } : o.T;
    const srcParts = buildAdvSrcShortList(srcT);
    const srcRow = srcParts.length
      ? `<div class="mt-1.5 pt-1 border-t border-white/10 flex flex-wrap justify-center gap-1 text-[9px]">${srcParts.map(pt => {
          const isN = /^[+-]\d+N\b/.test(pt), isRed = /^-\d+N\b/.test(pt);
          const cls = (isN && !isRed) ? 'bg-rose-500/15 text-rose-200 border-rose-500/35' : 'bg-emerald-500/15 text-emerald-200 border-emerald-500/35';
          return `<span class="px-1 py-0.2 rounded border font-bold tabular ${cls}">${esc(pt)}</span>`;
        }).join('')}</div>`
      : '';
    return `<div class="rounded-xl border-2 p-3 text-center space-y-1 min-w-0 ${cardCls}">
      <div class="flex items-center justify-between gap-1 text-[10px] font-black">
        <span class="${idx === 0 ? 'text-amber-200' : 'text-rose-200'}">${esc(o.handLabel)}</span>
        <span class="px-1.5 py-0.2 rounded bg-black/30 tabular">${idx === 0 ? '+1N' : '+2N'}</span>
      </div>
      <div class="text-xs font-extrabold truncate">${esc(o.wpName)} <span class="t-mut font-bold">(≤ ${o.T.th})</span></div>
      <div class="text-4xl font-black tabular my-0.5">🎲 ${x.r}${x.rollMod && x.rawR !== undefined ? `<span class="text-[11px] font-bold text-cyan-300 ml-1">(${x.rawR}${fmtSign(x.rollMod)})</span>` : ''}</div>
      ${rtBadge}
      <div class="text-[11px] font-black uppercase ${x.crit ? 'text-amber-400' : isHit ? 'text-emerald-400' : isBlk ? 'text-amber-300' : 'text-rose-400'}">${x.crit ? '★ Kritischer Treffer! ★' : isHit ? 'Treffer' : (x.r === 100 ? '💀 Patzer (100)' : (isBlk ? '🛡️ Geblockt' : 'Verfehlt'))}</div>
      <div><span class="inline-block px-2.5 py-0.5 rounded-md text-white font-extrabold text-xs tabular ${isHit ? 'bg-emerald-600' : isBlk ? 'bg-amber-600' : 'bg-rose-600'}">${isHit ? `EG: ${x.eg}${x.leidenschaftBonus ? ' (+1 🔥)' : ''}` : (isBlk ? `Geblockt → 3 EG` : `MEG: ${x.meg}`)}</span></div>
      ${hzPill}
      ${srcRow}
    </div>`;
  }).join('');
  const oppHdr = list[0]?.T?.opp?.ready
    ? ` <span class="text-[11px] text-indigo-300 font-bold">vs. ${esc(list[0].T.opp.oppName)}${list[0].T.opp.hideDetails ? '' : ` (${esc(list[0].T.opp.oppShortLabel)})`}</span>`
    : '';
  return `<div class="subcard p-3 border-2 border-amber-400/65 bg-amber-500/8 space-y-2">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-xs font-black text-amber-200">⚔️ Beidhändiger Angriff${oppHdr}</span>
      <span class="text-[11px] font-black tabular ${(hitsCnt || blkCnt) ? 'text-emerald-300' : 'text-rose-300'}">${hitsCnt}/${list.length} Treffer${blkCnt ? ` • 🛡️ ${blkCnt} geblockt` : ''}</span>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${cardsHtml}</div>
  </div>`;
}

export function executeDualWieldSingleHand(handKey = 'main', opts = {}){
  if(isLobbyNeutralDice()) return;
  const aw = D.weaponId ? (S.weapons || []).find(w => w && w.id === D.weaponId) : null;
  const pair = resolveDualWieldPair(aw, S);
  if(!pair.canDual){ executeDiceRoll(opts); return; }
  const isOff = handKey === 'off';
  const wp = isOff ? pair.offWp : pair.mainWp;
  if(!wp){ executeDiceRoll(opts); return; }
  const prevWinY = window.scrollY, prevWinX = window.scrollX;
  const saved = {
    weaponId: D.weaponId, shieldId: D.shieldId, attrKey: D.attrKey, skillId: D.skillId,
    label: D.label, atkPool: D.atkPool, dualWieldOvr: D.dualWieldOvr, wRollCat: D.wRollCat,
    cMode: D.cMode, cAttr: D.cAttr, cSkill: D.cSkill, cCustom: D.cCustom, cDirect: D.cDirect,
    sitActive: { ...(D.sitActive || {}) }, advAdj: D.advAdj, disAdj: D.disAdj
  };
  try{
    const wm = getWeaponRollMeta(wp);
    const handSit = isOff ? (D.dwOffSit || {}) : (D.dwMainSit || {});
    D.weaponId = wp.id;
    D.shieldId = null;
    D.wRollCat = 'Trefferwurf';
    D.atkPool = normDmgPool(wp.dmgPool);
    D.attrKey = wm.attrKey;
    D.skillId = wm.sk ? wm.sk.id : null;
    D.dualWieldOvr = isOff ? 'offhand' : 'main';
    D.sitActive = { ...(saved.sitActive || {}), ...handSit };
    D.advAdj = toInt(saved.advAdj, 0) + (isOff ? toInt(D.dwOffAdvAdj, 0) : toInt(D.dwMainAdvAdj, 0));
    D.disAdj = toInt(saved.disAdj, 0) + (isOff ? toInt(D.dwOffDisAdj, 0) : toInt(D.dwMainDisAdj, 0));
    D.cMode = 'breakdown';
    D.cAttr = wm.attrVal;
    if(wm.sk){
      if(['0','10','15','20','30'].includes(String(wm.skBonus))) D.cSkill = String(wm.skBonus);
      else { D.cSkill = 'custom'; D.cCustom = wm.skBonus; }
    }else{ D.cSkill = '0'; }
    D.cDirect = wm.pool;
    syncDiceFromSheet();
    const wName = String(wp.name || '').trim() || getWeaponSubtype(wp.wType).label;
    const tagLbl = isOff ? 'Beidhändig · Nebenhand +2N' : 'Beidhändig · Haupthand +1N';
    D.label = `Trefferwurf${fmtAtkPoolSfx(D.atkPool)} [${tagLbl}]: ${wName}`;
    applyDiceAutoAdvDis(false);
    executeDiceRoll(opts);
  }finally{
    Object.assign(D, saved);
    syncDiceFromSheet();
    applyDiceAutoAdvDis(false);
    renderDice();
    try{ window.scrollTo(prevWinX, prevWinY); }catch(e){}
  }
}

export function executeDualWieldBothRolls(opts = {}){
  const prevWinY = window.scrollY, prevWinX = window.scrollX;
  const isLobRoll = Boolean(UI.inLobby);
  const aw = (!isLobRoll && D.weaponId) ? (S.weapons || []).find(w => w && w.id === D.weaponId) : null;
  const pair = aw ? resolveDualWieldPair(aw, S) : null;
  if(!aw || !pair || !pair.canDual || !pair.mainWp || !pair.offWp){
    executeDiceRoll(opts);
    return;
  }
  const effPw = isLobRoll ? null : getEffectiveDicePower();
  if(effPw){
    if(D.autoSpendPwCost !== false && !D.pwCostAlreadySpent && needsDeployPrompt(effPw.item)){
      beginDeploy(effPw.kind, effPw.item.id, { rollIdx: effPw.rollIdx || 0, autoRollAfter: 'single' });
      return;
    }
    const dep = applyPowerRollDeployment(effPw.kind, effPw.item.id, { spendResources: D.autoSpendPwCost !== false });
    if(!dep.ok){
      toast(`⚠️ ${dep.msg} (Oder „Auto-Abzug“ im Würfelassistenten ausschalten)`);
      return;
    }
    if(D.autoSpendPwCost !== false){
      D.pwCostAlreadySpent = true;
      D.autoSpendPwCost = false;
    }
    if(dep.parts?.length || dep.isKraftaktion){
      const msgParts = [...(dep.parts || [])];
      if(dep.isKraftaktion) msgParts.push('Kraftaktion → Ebbe am Phasenende');
      toast(`⚡ „${dep.name}“: ${msgParts.join(' • ')}`);
      hooks.renderHeader?.();
      hooks.renderMain?.();
    }
  }

  const doRoll = typeof opts.rollFn === 'function' ? opts.rollFn : rollW100;
  const curM = calcActiveMods();
  const rollerIsEnemy = Boolean(!isLobRoll && isEnemySheet(S));
  const c1Name = String(S.profile?.name || '').trim() || (rollerIsEnemy ? 'Gegner' : 'Unbenannter Held');

  const handSpecs = [
    { handIdx: 1, handKey: 'main', handLabel: '🖐️ Haupthand', shortTag: 'HH +1N', ovr: 'main', wp: pair.mainWp, sit: D.dwMainSit || {}, advAdj: toInt(D.dwMainAdvAdj, 0), disAdj: toInt(D.dwMainDisAdj, 0), useInsp: true },
    { handIdx: 2, handKey: 'off', handLabel: '🤚 Nebenhand', shortTag: 'NH +2N', ovr: 'offhand', wp: pair.offWp, sit: D.dwOffSit || {}, advAdj: toInt(D.dwOffAdvAdj, 0), disAdj: toInt(D.dwOffDisAdj, 0), useInsp: false }
  ];

  const outcomes = [];
  handSpecs.forEach(hs => {
    const wm = getWeaponRollMeta(hs.wp, curM, S);
    const wpName = String(hs.wp.name || '').trim() || getWeaponSubtype(hs.wp.wType).label;
    const pool = normDmgPool(hs.wp.dmgPool);
    const Th = calcThreshold({
      previewOnly: true,
      weaponId: hs.wp.id,
      shieldId: null,
      skillId: wm.sk ? wm.sk.id : null,
      attrKey: wm.attrKey,
      cv: wm.pool,
      dualWieldOvr: hs.ovr,
      sitActive: { ...(D.sitActive || {}), ...(hs.sit || {}) },
      advAdj: toInt(D.advAdj, 0) + hs.advAdj,
      disAdj: toInt(D.disAdj, 0) + hs.disAdj,
      includeInspiration: hs.useInsp
    });
    const rtPick = Th.effRollTwice || null;
    const rollMod = toInt(Th.rollMod, 0);
    let rawR = doRoll(), altR = null;
    if(rtPick === 'lowest' || rtPick === 'highest'){
      const rawR2 = doRoll();
      if(rtPick === 'lowest'){ altR = Math.max(rawR, rawR2); rawR = Math.min(rawR, rawR2); }
      else { altR = Math.min(rawR, rawR2); rawR = Math.max(rawR, rawR2); }
    }
    const r = rollMod ? Math.max(1, Math.min(100, rawR + rollMod)) : rawR;
    const ok = r !== 100 && (r === 1 || r <= Th.th);
    let crit = false;
    const effCritVal = Th.effCrit || D.crit || '1';
    if(ok){
      const ed = r % 10, td = parseInt(effCritVal, 10), rk = x => x === 0 ? 10 : x;
      crit = (effCritVal === '1' || D.critMode === 'range') ? rk(ed) <= rk(td) : ed === td;
    }
    const hasNichtParierbar = Boolean((hs.wp.tags || []).some(tg => /^nicht\s+parierbar\b/i.test(String(tg?.name || '').trim())));
    const isHitVsBlock = Boolean(Th.opp?.ready && (Th.opp.oppRollCat === 'Blocken' || (Th.opp.oppRollCat === 'Parieren' && hasNichtParierbar)));
    const isBlockedMiss = Boolean(isHitVsBlock && !ok && r !== 100);
    const eg = ok ? Math.ceil(r / 10) : (isBlockedMiss ? 3 : 0);
    const meg = !ok ? Math.ceil((101 - r) / 10) : 0;
    const rollObj = { r, rawR, altR, rollTwicePick: rtPick, rollMod, ok, crit, isBlocked: isBlockedMiss, baseEg: eg, eg, egMult: 1, meg };
    outcomes.push({
      handIdx: hs.handIdx,
      handKey: hs.handKey,
      handLabel: hs.handLabel,
      shortTag: hs.shortTag,
      weapon: hs.wp,
      wpName,
      attrKey: wm.attrKey,
      atkPool: pool,
      T: Th,
      roll: rollObj
    });
  });

  const combatHits = hooks.initCombatFromDualWieldRolls?.({ hands: outcomes, attackerName: c1Name }) || [];

  // Publish live-feed entries for both hands with clear HH/NH tags and hit zones
  outcomes.forEach(o => {
    const isVsOpp = Boolean(o.T.opp && o.T.opp.ready);
    const hideOppInFeed = Boolean(isVsOpp && o.T.opp.isEnemy);
    const hi = combatHits.find(h => h && toInt(h.rollIdx, 0) === o.handIdx) || null;
    const zFull = hi && hi.zoneName ? (hi.subZoneName ? `${hi.zoneName} → ${hi.subZoneName}` : hi.zoneName) : '';
    const hzSummary = zFull ? `${hi.isBlocked ? '🛡️ Blockzone' : '🎯 Trefferzone'}: ${zFull}${hi.lastHzRoll !== null && hi.lastHzRoll !== undefined ? ` (W100 = ${hi.lastHzRoll})` : ''}` : '';
    const vsPart = isVsOpp ? ` vs. ${o.T.opp.oppName}${hideOppInFeed ? '' : ` (${o.T.opp.oppShortLabel})`}` : '';
    publishLiveRoll({
      id: uid(),
      tsMs: Date.now(),
      ts: new Date().toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit', second:'2-digit' }),
      senderTabId: LIVE_TAB_ID,
      charId: S.charId || '',
      charName: c1Name,
      playerName: rollerIsEnemy ? 'SL' : String(CLOUD.currentUser || S.owner || '').trim(),
      campaignId: getActiveDiceCampaignId(),
      label: `⚔️ [${o.shortTag}] ${o.wpName}${vsPart}`,
      weaponId: o.weapon.id,
      wRollCat: 'Trefferwurf',
      th: o.T.th,
      egMult: 1,
      chance: o.T.chance,
      cv: rollerIsEnemy ? '?' : o.T.cv,
      dv: hideOppInFeed ? '?' : o.T.dv,
      adv: o.T.effAdv,
      dis: o.T.effDis,
      net: o.T.rawNet,
      bonus: o.T.bonus,
      effTh: o.T.effTh,
      formula: `⚔️ ${c1Name} [${o.handLabel}: ${o.wpName}]${vsPart} → Schwelle ${o.T.th} (${o.T.chance}%)`,
      ...(hzSummary ? { hzSummary } : {}),
      ...(isVsOpp ? { vsCharId: o.T.opp.charId, vsCharName: o.T.opp.oppName } : {}),
      cnt: 1,
      res: [o.roll]
    });
  });

  const rerenderDwCard = () => {
    UI.lastRollHtml = renderDualWieldResultCardHtml(outcomes, COMBAT.active ? (COMBAT.hits || combatHits) : combatHits);
  };
  rerenderDwCard();
  UI.lastBlockBaseHtml = UI.lastRollHtml;
  UI.lastBlockFollowRes = null;
  UI.lastBlockZoneRoll = null;

  const dwTitle = `⚔️ Beidhändig: ${outcomes[0].wpName} & ${outcomes[1].wpName}`;
  UI.lastRollPassion = !isLobRoll ? {
    rollId: uid(),
    title: dwTitle,
    feedTitle: dwTitle,
    isMultiTarget: false,
    rerender: rerenderDwCard,
    items: outcomes.map((o, idx) => ({
      idx,
      label: `${o.handLabel} (${o.wpName})`,
      ok: Boolean(o.roll?.ok),
      eg: toInt(o.roll?.eg, 0),
      r: toInt(o.roll?.r, 0),
      crit: Boolean(o.roll?.crit),
      used: false,
      rollRef: o.roll
    }))
  } : null;

  diceLogs.unshift({
    t: new Date().toLocaleTimeString('de-DE'),
    lbl: dwTitle,
    th: `${outcomes[0].T.th} / ${outcomes[1].T.th}`,
    sum: outcomes.map(o => `${o.shortTag} ${o.wpName}: ${o.roll.r}(${o.roll.ok ? `EG${o.roll.eg}${o.roll.crit ? '★' : ''}` : (o.roll.isBlocked ? '🛡️3EG' : `MEG${o.roll.meg}`)})`).join(' | ')
  });
  if(diceLogs.length > 40) diceLogs.length = 40;

  if(!isLobbyNeutralDice() && S.inspirationActive){
    S.inspirationActive = false;
    applyDiceAutoAdvDis(false);
    if(S.activeTab === 'attributes') hooks.renderMain?.();
    save();
  }
  hooks.noteRollStats?.(S.charId || '', outcomes.map(o => o.roll));
  if(window.scrollY !== prevWinY) window.scrollTo(prevWinX, prevWinY);
  renderDice();
  toast(`⚔️ Beidhändig gewürfelt: ${outcomes[0].wpName} (${outcomes[0].roll.ok ? `${outcomes[0].roll.eg} EG` : (outcomes[0].roll.isBlocked ? '🛡️ 3 EG' : '✕')}) & ${outcomes[1].wpName} (${outcomes[1].roll.ok ? `${outcomes[1].roll.eg} EG` : (outcomes[1].roll.isBlocked ? '🛡️ 3 EG' : '✕')})`);
}
function configureDiceStateForPowerRoll(it, rIdx, { hasTargetChar = false } = {}){
  const pm = getPowerActionRollMeta(it, null, S, rIdx);
  D.powerRollIdx = rIdx;
  D.wRollCat = pm.rollCat || 'Normaler Test';
  D.atkPool = pm.dealsEgDmg ? pm.dmgPool : 'lp';
  D.dualWieldOvr = 'off';
  D.critOff = 0;
  D.sitActive = {};
  if(pm.useWeapon){
    const picked = pm.ar?.weaponId ? (S.weapons || []).find(x => x.id === pm.ar.weaponId) : null;
    if(picked){ D.weaponId = picked.id; D.shieldId = null; }
  }else{
    D.weaponId = null;
    D.shieldId = null;
  }
  const wp = pm.useWeapon && D.weaponId ? (S.weapons || []).find(x => x.id === D.weaponId) : null;
  const sh = pm.useWeapon && !wp && D.shieldId ? (S.armors || []).find(a => a && a.id === D.shieldId && isArmorShield(a)) : null;
  const wpMeta = wp ? getWeaponRollMeta(wp) : (sh ? getShieldRollMeta(sh) : null);
  const effSk = pm.sk || (pm.useWeapon && !pm.ar.skillId && !pm.ar.skillName ? wpMeta?.sk || null : null);
  const effAttr = pm.attrKey || (effSk?.linkedAttr) || (pm.useWeapon ? wpMeta?.attrKey || '' : '');
  D.attrKey = effAttr || null;
  D.skillId = effSk ? effSk.id : null;
  D.cMode = 'breakdown';
  if(pm.oppDefMode === 'attr'){
    D.oppKind = 'attr';
    D.oppAttrKey = ATTRS.some(a => a.k === pm.oppDefAttr) ? pm.oppDefAttr : 'KO';
    D.oppSkillId = '';
    D.oppSitActive = {};
    if(hasTargetChar) D.dMode = 'character';
  }else if(pm.oppDefMode === 'preset'){
    D.oppKind = 'preset';
    D.oppPreset = ['dodge','parry','block','attack'].includes(pm.oppDefPreset) ? pm.oppDefPreset : 'dodge';
    D.oppSitActive = {};
    if(hasTargetChar) D.dMode = 'character';
  }else if(pm.oppDefMode === 'manual'){
    const sg = Math.max(0, Math.min(200, toInt(pm.oppDefManualDiff, 40)));
    D.oppKind = 'manual';
    D.oppManualDiff = sg;
    D.dDirect = sg;
    if(!hasTargetChar) D.dMode = 'direct';
    D.oppSitActive = {};
  }else if(hasTargetChar){
    // Auto defense mode: reset to standard defense preset instead of leaking previous test's attr/manual mode
    D.dMode = 'character';
    D.oppKind = 'preset';
    D.oppPreset = (D.wRollCat === 'Trefferwurf' || pm.dealsEgDmg) ? 'dodge' : ((D.wRollCat === 'Parieren' || D.wRollCat === 'Blocken' || D.wRollCat === 'Ausweichen') ? 'attack' : 'dodge');
    D.oppSkillId = '';
    D.oppSitActive = {};
  }
  syncDiceFromSheet();
  return pm;
}

export function renderMultiRollCardHtml(outcomes = D.lastMultiOutcomes, rollTitle = ''){
  const list = Array.isArray(outcomes) ? outcomes : [];
  if(!list.length) return '';
  const title = rollTitle || UI.lastMultiRollTitle || 'Flächeneffekt';
  const hitsCnt = list.filter(o => o?.roll?.ok).length;
  const blkCnt = list.filter(o => o?.roll?.isBlocked && !o?.roll?.ok).length;
  const activeCombatTid = COMBAT.active ? String(COMBAT.targetCharId || '') : '';
  const rowsHtml = list.map((o, idx) => {
    const x = o.roll || {};
    const isHit = Boolean(x.ok);
    const isBlk = Boolean(x.isBlocked && !isHit);
    const hitOrBlk = isHit || isBlk;
    const isFocused = Boolean(hitOrBlk && activeCombatTid && activeCombatTid === o.tid);
    const rowCls = isHit
      ? (x.crit ? 'border-amber-400/75 bg-amber-500/15' : 'border-emerald-400/55 bg-emerald-500/12')
      : (isBlk ? 'border-amber-400/65 bg-amber-500/12' : 'border-rose-500/40 bg-rose-500/8 opacity-85');
    const defBadge = o.defSummary ? `<span class="text-[10px] text-indigo-200/90 font-bold">• ${esc(o.defSummary)}</span>` : '';
    const rtBadge = (x.altR !== null && x.altR !== undefined)
      ? ` <span class="text-[10px] opacity-75">(${x.rawR}/${x.altR})</span>`
      : '';
    const rollText = isHit
      ? `✓ ${x.r}${rtBadge} • ${x.eg} EG${x.crit ? ' ★ KRIT' : ''}${x.leidenschaftBonus ? ' 🔥' : ''}`
      : (isBlk ? `🛡️ Geblockt (${x.r}) → 3 EG (kein Krit)` : `✕ ${x.r}${rtBadge} • ${x.meg} MEG${x.r === 100 ? ' 💀 Patzer' : ''}`);
    const snap = D.multiCombatByTid?.[o.tid];
    const snapHit = snap?.hits?.[0];
    const doneBadge = snapHit?.directAppliedNote
      ? `<span class="text-[10px] text-emerald-300 font-black">• ✅ Abgezogen</span>`
      : (snapHit?.offerStatus === 'sent' ? `<span class="text-[10px] text-sky-300 font-black">• 📨 Gesendet</span>` : '');
    const vnMini = `${o.T?.effAdv || 0}V/${o.T?.effDis || 0}N`;
    return `<div class="p-2 rounded-lg border ${rowCls} ${isFocused ? 'ring-2 ring-amber-400/75' : ''} flex flex-wrap items-center justify-between gap-2 text-xs tabular">
      <div class="min-w-0 flex-1">
        <div class="font-extrabold flex flex-wrap items-center gap-1 min-w-0">
          <span class="truncate">${o.isEnemy ? '👹 ' : '👤 '}${esc(o.oppName)}</span>
          ${defBadge}
          <span class="text-[10px] t-mut font-bold">(Schw. ${o.T?.th ?? '?'} • ${vnMini})</span>
          ${o.missingSheetWarn ? '<span class="text-[10px] text-amber-300 font-black">⚠️ Bogen ungeladen</span>' : ''}
        </div>
        <div class="text-[11px] font-black ${isHit ? 'text-emerald-300' : (isBlk ? 'text-amber-200' : 'text-rose-300')}">${rollText}${o.statusNote ? ` <span class="text-sky-200 font-bold">• ${esc(o.statusNote)}</span>` : ''}${doneBadge}</div>
      </div>
      ${hitOrBlk ? `<button type="button" data-action="dice-multi-focus-hit" data-idx="${idx}" class="btn py-0.5 px-2 text-[10px] font-black ${isFocused ? 'bg-amber-500 text-slate-950 border-amber-300' : 'border-amber-400/55 bg-amber-500/15 text-amber-200'} shrink-0">${isFocused ? '🎯 Aktiv' : '🎯 Fokus / Schaden'}</button>` : ''}
    </div>`;
  }).join('');
  const hitOrBlkList = list.filter(o => o?.roll && (o.roll.ok || o.roll.isBlocked) && o.tid);
  const canDirectAny = hitOrBlkList.some(o => hooks.canDirectApplyCombatDamage?.(o.tid));
  const isDmgAction = D.wRollCat === 'Trefferwurf' || Boolean(getEffectiveDicePower()?.meta?.dealsEgDmg);
  const batchBar = (isDmgAction && hitOrBlkList.length > 1)
    ? `<div class="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-white/10">
        <button type="button" data-action="dice-multi-send-all-offers" class="btn py-1 px-2.5 text-[11px] font-black border-sky-400/60 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30">📨 Alle Schäden senden (${hitOrBlkList.length})</button>
        ${canDirectAny ? `<button type="button" data-action="dice-multi-apply-all-direct" class="btn py-1 px-2.5 text-[11px] font-black border-rose-400/60 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30">⚡ Alle Schäden direkt abziehen</button>` : ''}
      </div>`
    : '';
  const summaryTxt = `${hitsCnt}/${list.length} getroffen${blkCnt ? ` • 🛡️ ${blkCnt} geblockt` : ''}`;
  return `<div class="subcard p-3 border-2 border-cyan-400/60 bg-cyan-500/10 space-y-2">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-xs font-black text-cyan-200">🌐 Flächeneffekt: ${esc(title)}</span>
      <span class="text-[11px] font-black tabular ${(hitsCnt || blkCnt) ? 'text-emerald-300' : 'text-rose-300'}">${summaryTxt}</span>
    </div>
    <div class="space-y-1.5">${rowsHtml}</div>
    ${batchBar}
  </div>`;
}

export function focusMultiRollOutcome(idx){
  const list = Array.isArray(D.lastMultiOutcomes) ? D.lastMultiOutcomes : [];
  const o = list[toInt(idx, -1)];
  if(!o || !o.roll || (!o.roll.ok && !o.roll.isBlocked)) return false;
  if(!D.multiCombatByTid || typeof D.multiCombatByTid !== 'object') D.multiCombatByTid = {};
  if(COMBAT.active && COMBAT.targetCharId && hooks.snapshotCombatState){
    D.multiCombatByTid[COMBAT.targetCharId] = hooks.snapshotCombatState();
  }
  D.oppCharId = o.tid;
  if(D.oppMultiMode) D.oppFocusId = o.tid;
  const atkName = Boolean(UI.inLobby) ? (CLOUD.currentUser || 'Gast') : (String(S.profile?.name || '').trim() || 'Held');
  if(D.multiCombatByTid[o.tid] && hooks.restoreCombatSnapshot){
    hooks.restoreCombatSnapshot(D.multiCombatByTid[o.tid]);
    // Keep EG synced in case Leidenschaft was spent while another target was focused
    if(COMBAT.hits?.[0] && !COMBAT.hits[0].isBlocked && o.roll.ok){
      COMBAT.hits[0].eg = toInt(o.roll.eg, COMBAT.hits[0].eg);
      COMBAT.hits[0].baseEg = toInt(o.roll.baseEg, COMBAT.hits[0].baseEg);
      COMBAT.eg = COMBAT.hits[0].eg;
      COMBAT.baseEg = COMBAT.hits[0].baseEg;
    }
  }else{
    hooks.initCombatFromRoll?.({
      T: o.T,
      res: [o.roll],
      attackerName: atkName,
      skipAutoStatusSync: true,
      skipSelfStatusSync: true,
      alreadySyncedStatusSigs: o.syncedStatusSigs || null
    });
    if(COMBAT.active && hooks.snapshotCombatState){
      D.multiCombatByTid[o.tid] = hooks.snapshotCombatState();
    }
  }
  UI.lastRollHtml = renderMultiRollCardHtml(list, UI.lastMultiRollTitle || '');
  renderDice();
  return true;
}

export function executeAllPowerTests(opts = {}){
  const prevWinY = window.scrollY, prevWinX = window.scrollX;
  const isLobRoll = Boolean(UI.inLobby);
  const effPw = isLobRoll ? null : getEffectiveDicePower();
  if(!effPw || effPw.rollCount <= 1){
    executeDiceRoll(opts);
    return;
  }
  // Ensure all target sheets are cached BEFORE spending resources or rolling!
  let preTargetIds = [];
  if(D.dMode === 'character' && D.oppMultiMode){
    preTargetIds = [...new Set((Array.isArray(D.oppCharIds) ? D.oppCharIds : []).map(x => String(x || '').trim()).filter(Boolean))];
    if(!preTargetIds.length){
      toast('⚠️ Bitte wähle mindestens ein Ziel für den Flächeneffekt aus.');
      return;
    }
  }else if(D.dMode === 'character' && String(D.oppCharId || '').trim()){
    preTargetIds = [String(D.oppCharId).trim()];
  }
  if(!opts._sheetsPreloaded && preTargetIds.length){
    const missingIds = preTargetIds.filter(id => id && id !== S?.charId && !getCachedForeignSheet(id));
    if(missingIds.length){
      toast(`⏳ Lade ${missingIds.length} Zielbogen${missingIds.length === 1 ? '' : 'bögen'} vor dem Würfeln…`, 2200);
      Promise.all(missingIds.map(id => fetchForeignCharacterSheet(id, { force: false, silent: true }).catch(() => null)))
        .then(() => executeAllPowerTests({ ...opts, _sheetsPreloaded: true }));
      return;
    }
  }

  const doRoll = typeof opts.rollFn === 'function' ? opts.rollFn : rollW100;
  const shouldSpend = D.autoSpendPwCost !== false;
  if(shouldSpend && !D.pwCostAlreadySpent && needsDeployPrompt(effPw.item)){
    beginDeploy(effPw.kind, effPw.item.id, { rollIdx: effPw.rollIdx || 0, autoRollAfter: 'all' });
    return;
  }
  const dep = applyPowerRollDeployment(effPw.kind, effPw.item.id, { spendResources: shouldSpend });
  if(!dep.ok){
    toast(`⚠️ ${dep.msg} (Oder „Auto-Abzug“ im Würfelassistenten ausschalten)`);
    return;
  }
  if(shouldSpend){
    D.pwCostAlreadySpent = true;
    D.autoSpendPwCost = false;
  }
  if(dep.parts?.length || dep.isKraftaktion){
    const msgParts = [...(dep.parts || [])];
    if(dep.isKraftaktion) msgParts.push('Kraftaktion → Ebbe am Phasenende');
    toast(`⚡ „${dep.name}“: ${msgParts.join(' • ')}`);
    hooks.renderHeader?.();
    hooks.renderMain?.();
  }

  const it = effPw.item;
  const rollCount = effPw.rollCount;
  const pwName = String(it.name || '').trim() || 'Kraft';
  const rollerIsEnemy = Boolean(!isLobRoll && isEnemySheet(S));
  const c1Name = String(S.profile?.name || '').trim() || (rollerIsEnemy ? 'Gegner' : 'Unbenannter Held');
  const targetIds = preTargetIds.length ? preTargetIds : [''];

  const saved = {
    powerRollIdx: D.powerRollIdx, oppCharId: D.oppCharId, oppFocusId: D.oppFocusId, dMode: D.dMode, dDirect: D.dDirect,
    oppKind: D.oppKind, oppAttrKey: D.oppAttrKey, oppPreset: D.oppPreset, oppSkillId: D.oppSkillId, oppWeaponId: D.oppWeaponId, oppManualDiff: D.oppManualDiff,
    wRollCat: D.wRollCat, atkPool: D.atkPool, attrKey: D.attrKey, skillId: D.skillId, weaponId: D.weaponId, shieldId: D.shieldId,
    cMode: D.cMode, cAttr: D.cAttr, cSkill: D.cSkill, cCustom: D.cCustom, cDirect: D.cDirect, label: D.label, advAdj: D.advAdj, disAdj: D.disAdj
  };

  const allSpecs = getActiveStatusSpecs(it);
  const perTargetResults = [];
  const selfRollOutcome = Array.from({ length: rollCount }, () => ({ anyOk: false, anyCrit: false }));
  const passionItems = [];
  let firstDmgHit = null;

  const renderAllTestsCard = () => {
    const blocksHtml = perTargetResults.map(tr => {
      const rowsHtml = tr.tests.map(t => {
        const x = t.roll;
        const rowCls = x.ok ? (x.crit ? 'border-amber-400/70 bg-amber-500/15' : 'border-emerald-400/55 bg-emerald-500/12') : 'border-rose-500/40 bg-rose-500/8 opacity-85';
        return `<div class="p-1.5 rounded-lg border ${rowCls} flex flex-wrap items-center justify-between gap-1.5 text-xs tabular">
          <div class="min-w-0 flex-1">
            <div class="font-extrabold truncate">${t.rIdx + 1}. ${esc(t.testLbl)} <span class="text-[10px] t-mut font-bold">(Schwelle ${t.T.th})</span></div>
            <div class="text-[11px] font-black ${x.ok ? 'text-emerald-300' : 'text-rose-300'}">${x.ok ? `✓ ${x.r} • ${x.eg} EG${x.crit ? ' ★ KRIT' : ''}${x.leidenschaftBonus ? ' 🔥' : ''}` : `✕ ${x.r} • ${x.meg} MEG`}${t.statusNote ? ` <span class="text-sky-200 font-bold">• ${esc(t.statusNote)}</span>` : ''}</div>
          </div>
        </div>`;
      }).join('');
      const hitCnt = tr.tests.filter(t => t.roll.ok).length;
      return `<div class="p-2 rounded-lg border border-white/12 bg-black/20 space-y-1.5">
        <div class="flex items-center justify-between gap-2 text-xs">
          <span class="font-black truncate">${tr.tid ? (tr.isEnemy ? '👹 ' : '👤 ') : '🎯 '}${esc(tr.oppName)}</span>
          <span class="text-[10px] font-black tabular ${hitCnt ? 'text-emerald-300' : 'text-rose-300'}">${hitCnt}/${tr.tests.length} Tests erfolgreich</span>
        </div>
        <div class="space-y-1">${rowsHtml}</div>
      </div>`;
    }).join('');
    UI.lastRollHtml = `<div class="subcard p-3 border-2 border-cyan-400/60 bg-cyan-500/10 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-black text-cyan-200">⚡ ${esc(pwName)} — Alle ${rollCount} Tests${targetIds.length > 1 ? ` (${targetIds.length} Ziele)` : ''}</span>
      </div>
      <div class="space-y-2">${blocksHtml}</div>
    </div>`;
  };

  targetIds.forEach(tid => {
    const hasTgt = Boolean(tid);
    if(hasTgt){
      D.dMode = 'character';
      D.oppCharId = tid;
      if(D.oppMultiMode) D.oppFocusId = tid;
    }
    const tgtEntry = { tid, oppName: hasTgt ? (((CLOUD.list || []).find(c => c && c.id === tid)?.name) || 'Ziel') : 'Direkter Wurf', isEnemy: Boolean(hasTgt && isEnemySheet(tid)), tests: [] };
    perTargetResults.push(tgtEntry);

    for(let rIdx = 0; rIdx < rollCount; rIdx++){
      const pm = configureDiceStateForPowerRoll(it, rIdx, { hasTargetChar: hasTgt });
      // When in multi-target mode and test has an explicit oppDefMode override, compute against that target cleanly
      const Tm = (hasTgt && D.oppMultiMode && pm.oppDefMode === 'auto')
        ? calcThreshold({ targetCharId: tid, previewOnly: true })
        : calcThreshold({ targetCharId: hasTgt ? tid : null, previewOnly: true });
      if(hasTgt && Tm.opp?.oppName) tgtEntry.oppName = Tm.opp.oppName;
      if(hasTgt && Tm.opp?.isEnemy) tgtEntry.isEnemy = true;
      const rtPickM = Tm.effRollTwice || null;
      const rollModM = toInt(Tm.rollMod, 0);
      let rawR = doRoll(), altR = null;
      if(rtPickM === 'lowest' || rtPickM === 'highest'){
        const rawR2 = doRoll();
        if(rtPickM === 'lowest'){ altR = Math.max(rawR, rawR2); rawR = Math.min(rawR, rawR2); }
        else { altR = Math.min(rawR, rawR2); rawR = Math.max(rawR, rawR2); }
      }
      const r = rollModM ? Math.max(1, Math.min(100, rawR + rollModM)) : rawR;
      const ok = r !== 100 && (r === 1 || r <= Tm.th);
      let crit = false;
      if(ok){
        const ed = r % 10, td = parseInt(Tm.effCrit || D.crit, 10), rk = x => x === 0 ? 10 : x;
        crit = (Tm.effCrit === '1' || D.critMode === 'range') ? rk(ed) <= rk(td) : ed === td;
      }
      const eg = ok ? Math.ceil(r / 10) : 0, meg = !ok ? Math.ceil((101 - r) / 10) : 0;
      const rollObj = { r, rawR, altR, rollTwicePick: rtPickM, rollMod: rollModM, ok, crit, baseEg: eg, eg, egMult: 1, meg };
      if(ok) selfRollOutcome[rIdx].anyOk = true;
      if(crit) selfRollOutcome[rIdx].anyCrit = true;

      const baseLbl = String(pm.rollLabel || '').trim() || `Test ${rIdx + 1}`;
      const oppTag = pm.oppDefMode === 'attr' ? `vs. ${pm.oppDefAttr}` : (pm.oppDefMode === 'manual' ? `Schwierigkeit ${pm.oppDefManualDiff}` : '');
      const testLbl = oppTag ? `${baseLbl} (${oppTag})` : baseLbl;
      const tOutcome = { rIdx, testLbl, T: Tm, roll: rollObj, statusNote: '', pm };
      tgtEntry.tests.push(tOutcome);
      passionItems.push({
        idx: passionItems.length,
        tid,
        label: targetIds.length > 1 ? `${tgtEntry.oppName} · ${baseLbl}` : baseLbl,
        ok: Boolean(ok),
        eg,
        r,
        crit,
        used: false,
        rollRef: rollObj,
        outcomeRef: tOutcome
      });
      if(!firstDmgHit && ok && (pm.dealsEgDmg || D.wRollCat === 'Trefferwurf')){
        firstDmgHit = { tid, rIdx, T: Tm, roll: rollObj };
      }

      publishLiveRoll({
        id: uid(), tsMs: Date.now(), ts: new Date().toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit', second:'2-digit' }),
        senderTabId: LIVE_TAB_ID, charId: S.charId || '', charName: c1Name,
        playerName: rollerIsEnemy ? 'SL' : String(CLOUD.currentUser || S.owner || '').trim(),
        campaignId: getActiveDiceCampaignId(),
        label: `⚡ ${pwName} [${rIdx + 1}/${rollCount} ${testLbl}]${hasTgt ? ` → ${tgtEntry.oppName}` : ''}`,
        vsCharId: tid, vsCharName: hasTgt ? tgtEntry.oppName : '',
        th: Tm.th, egMult: 1, chance: Tm.chance,
        cv: rollerIsEnemy ? '?' : Tm.cv, dv: tgtEntry.isEnemy ? '?' : Tm.dv,
        adv: Tm.effAdv, dis: Tm.effDis, net: Tm.rawNet, bonus: Tm.bonus, effTh: Tm.effTh,
        formula: `⚡ ${c1Name} [${testLbl}]${hasTgt ? ` vs. ${tgtEntry.oppName}` : ''} → Schwelle ${Tm.th} (${Tm.chance}%)`,
        cnt: 1, res: [rollObj]
      });

      if(hasTgt){
        const rollTargetSpecs = allSpecs.filter(sp => sp && sp.target !== 'self' && sp.mode !== 'choice' && sp.mode !== 'any' && statusSpecMatchesRollIdx(sp, rIdx));
        const saveNoteBits = [];
        const rawMatchedOps = rollTargetSpecs
          .filter(sp => sp.triggerWhen === 'always' || (sp.triggerWhen === 'on_hit' && ok) || (sp.triggerWhen === 'on_crit' && crit))
          .flatMap(sp => {
            if(sp.saveTest?.enabled){
              const tSheet = tid === S.charId ? S : getCachedForeignSheet(tid);
              const sv = rollTargetSaveTest(sp.saveTest, tSheet, { casterSheet: S, rollFn: doRoll });
              if(!sv.triggered){
                saveNoteBits.push(`🛡️ ${sv.shortLabel} (${sv.r}/${sv.th}) —`);
                return [];
              }
              saveNoteBits.push(`🎲 ${sv.shortLabel} (${sv.r}/${sv.th}) ✓`);
            }
            return getStatusSpecKeys(sp).map(k => {
              const stkRaw = getStatusSpecStacksForKey(sp, k);
              const stk = /^\d+$/.test(stkRaw) ? parseInt(stkRaw, 10) : Math.max(1, Math.floor(evalDynamicFormula(stkRaw, null, S)?.value || 1));
              return buildStatusOfferPayloadEntry({
                op: sp.op === 'remove' ? 'remove' : 'apply',
                removeMode: sp.removeMode === 'stacks' ? 'stacks' : 'all',
                k, stacks: stk, durType: sp.durType || 'default', durN: sp.durN || 1, durOwner: sp.durOwner || 'target',
                overrideInternal: Boolean(sp.overrideInternal), iniDir: sp.iniDir || 1, checked: true
              }, S);
            }).filter(Boolean);
          });
        const matchedOps = guardStatusOpsNoConflict(rawMatchedOps).entries;
        if(matchedOps.length){
          const savePfx = saveNoteBits.length ? `${saveNoteBits.join(', ')} → ` : '';
          tOutcome.statusNote = `${savePfx}⏳ Status-Sync…`;
          syncStatusOpsToTarget(tid, tgtEntry.oppName, matchedOps, { srcKind: effPw.kind, srcId: it.id, srcName: `${pwName} (${testLbl})`, casterCharId: S.charId || '' }).then(sr => {
            tOutcome.statusNote = sr?.ok
              ? `${savePfx}✨ ${(sr.appliedLabels || []).join(', ') || 'aktiv'}`
              : (sr?.fallbackSent ? `${savePfx}📨 Status gesendet` : `${savePfx}⚠️ Status-Sync Fehler`);
            renderAllTestsCard();
            renderDice();
          });
        }else if(saveNoteBits.length){
          tOutcome.statusNote = saveNoteBits.join(', ');
        }
      }
    }
  });

  // Self status specs triggered on_hit / on_crit per rollIdx
  const selfRawEntries = [];
  for(let rIdx = 0; rIdx < rollCount; rIdx++){
    const oc = selfRollOutcome[rIdx];
    if(!oc.anyOk) continue;
    allSpecs.filter(sp => sp && sp.target === 'self' && sp.mode === 'fixed' && statusSpecMatchesRollIdx(sp, rIdx) && (sp.triggerWhen === 'on_hit' || (sp.triggerWhen === 'on_crit' && oc.anyCrit))).forEach(sp => {
      getStatusSpecKeys(sp).forEach(k => {
        const stkRaw = getStatusSpecStacksForKey(sp, k);
        const evStk = /^\d+$/.test(stkRaw) ? parseInt(stkRaw, 10) : Math.max(1, Math.floor(evalDynamicFormula(stkRaw, null, S)?.value || 1));
        selfRawEntries.push({
          op: sp.op === 'remove' ? 'remove' : 'apply',
          removeMode: sp.removeMode === 'stacks' ? 'stacks' : 'all',
          k, stacks: evStk, durType: sp.durType || 'default', durN: sp.durN || 1, durOwner: sp.durOwner || 'target',
          overrideInternal: Boolean(sp.overrideInternal), iniDir: sp.iniDir || 1
        });
      });
    });
  }
  const guardedSelf = guardStatusOpsNoConflict(selfRawEntries).entries;
  if(guardedSelf.length){
    const stRes = applyStatusFromDeployOrOffer(guardedSelf, { srcKind: effPw.kind, srcId: it.id, srcName: pwName, casterCharId: S.charId || '' }, S);
    if(stRes.appliedParts.length){
      toast(`✨ Statuseffekt aktiv: ${stRes.appliedParts.join(', ')}`);
      save();
      hooks.syncLiveCalculations?.(false);
      hooks.renderHeader?.();
      hooks.renderMain?.();
    }
  }

  if(!isLobbyNeutralDice() && S.inspirationActive){
    S.inspirationActive = false;
    if(S.activeTab === 'attributes') hooks.renderMain?.();
    save();
  }

  Object.assign(D, saved);
  syncDiceFromSheet();
  if(firstDmgHit){
    const prevIdx = D.powerRollIdx;
    D.powerRollIdx = firstDmgHit.rIdx;
    hooks.initCombatFromRoll?.({ T: firstDmgHit.T, res: [firstDmgHit.roll], attackerName: c1Name, skipAutoStatusSync: true, skipSelfStatusSync: true });
    D.powerRollIdx = prevIdx;
  }else{
    hooks.resetCombatState?.();
  }
  renderAllTestsCard();
  UI.lastRollPassion = !isLobRoll ? {
    rollId: uid(),
    title: pwName,
    feedTitle: pwName,
    isMultiTarget: true,
    rerender: renderAllTestsCard,
    items: passionItems
  } : null;
  diceLogs.unshift({
    t: new Date().toLocaleTimeString('de-DE'),
    lbl: `⚡ ${pwName} (${rollCount} Tests${targetIds.length > 1 ? ` × ${targetIds.length} Ziele` : ''})`,
    th: 'var.',
    sum: perTargetResults.map(tr => `${tr.oppName}: ${tr.tests.map(t => `${t.rIdx + 1}:${t.roll.r}(${t.roll.ok ? `EG${t.roll.eg}` : `MEG${t.roll.meg}`})`).join(', ')}`).join(' | ')
  });
  if(diceLogs.length > 40) diceLogs.length = 40;
  if(window.scrollY !== prevWinY) window.scrollTo(prevWinX, prevWinY);
  renderDice();
  return perTargetResults;
}

export function executeDiceRoll(opts={}){
  const prevWinY=window.scrollY, prevWinX=window.scrollX;
  const isLobRoll=Boolean(UI.inLobby);
  const effPw=isLobRoll?null:getEffectiveDicePower();
  const statusSyncAllowed=Boolean(D.autoSpendPwCost!==false || D.pwCostAlreadySpent);

  // Guard & preload target sheets BEFORE spending power costs in AoE multi-target mode!
  if(D.dMode==='character'&&D.oppMultiMode){
    const preIds=[...new Set((Array.isArray(D.oppCharIds)?D.oppCharIds:[]).map(x=>String(x||'').trim()).filter(Boolean))];
    if(!preIds.length){
      toast('⚠️ Bitte wähle mindestens ein Ziel für den Flächeneffekt aus.');
      return;
    }
    if(!opts._sheetsPreloaded){
      const missingIds=preIds.filter(id=>id&&id!==S?.charId&&!getCachedForeignSheet(id));
      if(missingIds.length){
        toast(`⏳ Lade ${missingIds.length} fehlende${missingIds.length===1?'n Zielbogen':' Zielbögen'} vor dem Würfeln…`,2200);
        Promise.all(missingIds.map(id=>fetchForeignCharacterSheet(id,{force:false,silent:true}).catch(()=>null)))
          .then(()=>executeDiceRoll({...opts,_sheetsPreloaded:true}));
        return;
      }
    }
  }

  if(effPw){
    if(D.autoSpendPwCost!==false && !D.pwCostAlreadySpent && needsDeployPrompt(effPw.item)){
      beginDeploy(effPw.kind, effPw.item.id, { rollIdx: effPw.rollIdx || 0, autoRollAfter: 'single' });
      return;
    }
    const dep=applyPowerRollDeployment(effPw.kind,effPw.item.id,{spendResources:D.autoSpendPwCost!==false});
    if(!dep.ok){
      toast(`⚠️ ${dep.msg} (Oder „Auto-Abzug“ im Würfelassistenten ausschalten)`);
      return;
    }
    if(effPw.rollCount>1 && D.autoSpendPwCost!==false){
      D.pwCostAlreadySpent=true;
      D.autoSpendPwCost=false;
    }
    if(dep.parts?.length||dep.isKraftaktion){
      const msgParts=[...(dep.parts||[])];
      if(dep.isKraftaktion) msgParts.push('Kraftaktion → Ebbe am Phasenende');
      toast(`⚡ „${dep.name}“: ${msgParts.join(' • ')}`);
      hooks.renderHeader?.();
      hooks.renderMain?.();
    }
  }
  if(D.dMode==='character'&&D.oppMultiMode&&Array.isArray(D.oppCharIds)&&D.oppCharIds.length>0){
    const targetIds=[...new Set(D.oppCharIds.map(x=>String(x||'').trim()).filter(Boolean))];
    const prevOppId=D.oppCharId;
    const rollerIsEnemy=Boolean(!isLobRoll&&isEnemySheet(S));
    const c1Name=isLobRoll?(CLOUD.currentUser?CLOUD.currentUser:'Gast'):(String(S.profile.name||'').trim()||(rollerIsEnemy?'Gegner':'Unbenannter Held'));
    const rollTitle=(D.label||(effPw?String(effPw.item?.name||'Kraft'):'Flächeneffekt')).trim();
    const effWeaponId=(isLobRoll||(effPw&&!effPw.meta.useWeapon))?null:getEffectiveDiceWeaponId();
    const c1WpObj=effWeaponId?(S.weapons||[]).find(x=>x.id===effWeaponId):null;
    const c1HasNichtParierbar=Boolean((c1WpObj?.tags||[]).some(tg=>/^nicht\s+parierbar\b/i.test(String(tg?.name||'').trim())));
    const isDmgRoll=D.wRollCat==='Trefferwurf'||Boolean(effPw?.meta?.dealsEgDmg);
    const multiOutcomes=[];
    const pwTargetSpecs=effPw?getActiveStatusSpecs(effPw.item).filter(sp=>sp&&sp.target!=='self'&&sp.mode!=='choice'&&sp.mode!=='any'&&statusSpecMatchesRollIdx(sp,effPw.rollIdx)):[];
    const doRoll=typeof opts.rollFn==='function'?opts.rollFn:rollW100;
    let anyTargetOk=false, anyTargetCrit=false;

    targetIds.forEach(tid=>{
      const Tm=calcThreshold({targetCharId:tid,previewOnly:true});
      const rtPickM=Tm.effRollTwice||null;
      const rollModM=toInt(Tm.rollMod,0);
      let rawR=doRoll(), altR=null;
      if(rtPickM==='lowest'||rtPickM==='highest'){
        const rawR2=doRoll();
        if(rtPickM==='lowest'){ altR=Math.max(rawR,rawR2); rawR=Math.min(rawR,rawR2); }
        else { altR=Math.min(rawR,rawR2); rawR=Math.max(rawR,rawR2); }
      }
      const r=rollModM?Math.max(1,Math.min(100,rawR+rollModM)):rawR;
      const ok=r!==100&&(r===1||r<=Tm.th);
      let crit=false;
      const effCritVal=Tm.effCrit||D.crit||'1';
      if(ok){ const ed=r%10, td=parseInt(effCritVal,10), rk=x=>x===0?10:x; crit=(effCritVal==='1'||D.critMode==='range')?rk(ed)<=rk(td):ed===td; }
      const isHitVsBlock=Boolean(isDmgRoll&&Tm.opp?.ready&&(Tm.opp.oppRollCat==='Blocken'||(Tm.opp.oppRollCat==='Parieren'&&c1HasNichtParierbar)));
      const isBlockedMiss=Boolean(isHitVsBlock&&!ok&&r!==100);
      const eg=ok?Math.ceil(r/10):(isBlockedMiss?3:0);
      const meg=!ok?Math.ceil((101-r)/10):0;
      const rollObj={ r, rawR, altR, rollTwicePick:rtPickM, rollMod:rollModM, ok, crit, isBlocked:isBlockedMiss, baseEg:eg, eg, egMult:1, meg };
      if(ok) anyTargetOk=true;
      if(crit) anyTargetCrit=true;
      const oppName=Tm.opp?.oppName||((CLOUD.list||[]).find(c=>c&&c.id===tid)?.name)||'Ziel';
      const isEnemy=Boolean(Tm.opp?.isEnemy||isEnemySheet(tid));
      const hideOpp=Boolean(Tm.opp?.hideDetails);
      const defSummary=Tm.opp?.ready
        ?(hideOpp?(Tm.opp.oppKind==='attr'?Tm.opp.attrKey:Tm.opp.oppRollCat):(Tm.opp.oppShortLabel+(Tm.opp.oppShield?` (${Tm.opp.oppShieldName})`:(Tm.opp.oppWeapon?` (${String(Tm.opp.oppWeapon.name||'').trim()})`:''))))
        :'';
      const outcome={
        tid, oppName, isEnemy, T:Tm, roll:rollObj, defSummary,
        missingSheetWarn:!Tm.opp?.ready,
        statusNote:'', syncedStatusSigs:[]
      };
      multiOutcomes.push(outcome);
      const defFeedSfx=Tm.opp?.ready?` [${hideOpp?(Tm.opp.oppKind==='attr'?Tm.opp.attrKey:Tm.opp.oppRollCat):Tm.opp.oppShortLabel}]`:'';
      publishLiveRoll({
        id:uid(), tsMs:Date.now(), ts:new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',second:'2-digit'}),
        senderTabId:LIVE_TAB_ID, charId:isLobRoll?'':(S.charId||''), charName:c1Name,
        playerName:isLobRoll?'':(rollerIsEnemy?'SL':String(CLOUD.currentUser||S.owner||'').trim()),
        campaignId:getActiveDiceCampaignId(), label:`🌐 ${rollTitle} → ${oppName}${defFeedSfx}`,
        vsCharId:tid, vsCharName:oppName, th:Tm.th, egMult:1, chance:Tm.chance,
        cv:rollerIsEnemy?'?':Tm.cv, dv:isEnemy?'?':Tm.dv, adv:Tm.effAdv, dis:Tm.effDis, net:Tm.rawNet, bonus:Tm.bonus, effTh:Tm.effTh,
        formula:`🌐 ${c1Name} vs. ${oppName}${defFeedSfx} → Schwelle ${Tm.th} (${Tm.chance}%)`, cnt:1, res:[rollObj]
      });
      if(!isLobRoll&&effPw&&statusSyncAllowed&&pwTargetSpecs.length){
        const saveNoteBits=[];
        const rawMatchedOps=pwTargetSpecs.filter(sp=>sp.triggerWhen==='always'||(sp.triggerWhen==='on_hit'&&ok)||(sp.triggerWhen==='on_crit'&&crit)).flatMap(sp=>{
          if(sp.saveTest?.enabled){
            const tSheet=tid===S.charId?S:getCachedForeignSheet(tid);
            const sv=rollTargetSaveTest(sp.saveTest,tSheet,{casterSheet:S,rollFn:doRoll});
            if(!sv.triggered){ saveNoteBits.push(`🛡️ ${sv.shortLabel} (${sv.r}/${sv.th}) —`); return []; }
            saveNoteBits.push(`🎲 ${sv.shortLabel} (${sv.r}/${sv.th}) ✓`);
          }
          return getStatusSpecKeys(sp).map(k=>{
            const stkRaw=getStatusSpecStacksForKey(sp,k);
            const stk=/^\d+$/.test(stkRaw)?parseInt(stkRaw,10):Math.max(1,Math.floor(evalDynamicFormula(stkRaw,null,S)?.value||1));
            return buildStatusOfferPayloadEntry({
              op:sp.op==='remove'?'remove':'apply', removeMode:sp.removeMode==='stacks'?'stacks':'all',
              k, stacks:stk, durType:sp.durType||'default', durN:sp.durN||1, durOwner:sp.durOwner||'target',
              overrideInternal:Boolean(sp.overrideInternal), iniDir:sp.iniDir||1, checked:true
            },S);
          }).filter(Boolean);
        });
        const matchedOps=guardStatusOpsNoConflict(rawMatchedOps).entries;
        if(matchedOps.length){
          outcome.syncedStatusSigs=matchedOps.map(e=>`${e.op}:${e.k}`);
          const srcNm=String(effPw.item?.name||'Kraft').trim()||'Kraft';
          const savePfx=saveNoteBits.length?`${saveNoteBits.join(', ')} → `:'';
          outcome.statusNote=`${savePfx}⏳ Status-Sync…`;
          syncStatusOpsToTarget(tid,oppName,matchedOps,{ srcKind:effPw.kind, srcId:effPw.item.id, srcName:srcNm, casterCharId:S.charId||'' }).then(sr=>{
            outcome.statusNote=sr?.ok?`${savePfx}✨ ${(sr.appliedLabels||[]).join(', ')||'aktiv'}`:(sr?.fallbackSent?`${savePfx}📨 Status gesendet`:`${savePfx}⚠️ Status-Sync Fehler`);
            UI.lastRollHtml=renderMultiRollCardHtml(multiOutcomes,rollTitle);
            renderDice();
          });
        }else if(saveNoteBits.length){
          outcome.statusNote=saveNoteBits.join(', ');
        }
      }
    });

    // Apply self on_hit / on_crit status specs ONCE across all AoE targets
    if(!isLobRoll&&effPw&&anyTargetOk&&statusSyncAllowed){
      const selfTrigSpecs=getActiveStatusSpecs(effPw.item).filter(sp=>sp&&sp.target==='self'&&sp.mode==='fixed'&&statusSpecMatchesRollIdx(sp,effPw.rollIdx)&&(sp.triggerWhen==='on_hit'||(sp.triggerWhen==='on_crit'&&anyTargetCrit)));
      if(selfTrigSpecs.length){
        const selfRaw=selfTrigSpecs.flatMap(sp=>getStatusSpecKeys(sp).map(k=>{
          const stkRaw=getStatusSpecStacksForKey(sp,k);
          const evStk=/^\d+$/.test(stkRaw)?parseInt(stkRaw,10):Math.max(1,Math.floor(evalDynamicFormula(stkRaw,null,S)?.value||1));
          return {
            op:sp.op==='remove'?'remove':'apply',
            removeMode:sp.removeMode==='stacks'?'stacks':'all',
            k, stacks:evStk, durType:sp.durType||'default', durN:sp.durN||1, durOwner:sp.durOwner||'target',
            overrideInternal:Boolean(sp.overrideInternal), iniDir:sp.iniDir||1
          };
        }));
        const guardedSelf=guardStatusOpsNoConflict(selfRaw).entries;
        if(guardedSelf.length){
          const nm=String(effPw.item?.name||'Kraft').trim()||'Kraft';
          const stRes=applyStatusFromDeployOrOffer(guardedSelf,{ srcKind:effPw.kind, srcId:effPw.item.id, srcName:nm, casterCharId:S.charId||'' },S);
          if(stRes.appliedParts.length){
            logChron(`✨ „${nm}“ (Flächentreffer): ${stRes.appliedParts.join(', ')}.`,{ kind:effPw.kind, refId:effPw.item.id, name:nm });
            toast(`✨ Statuseffekt aktiv: ${stRes.appliedParts.join(', ')}`);
            save();
            hooks.syncLiveCalculations?.(false);
            hooks.renderHeader?.();
            hooks.renderMain?.();
          }
        }
      }
    }

    const firstHit=multiOutcomes.find(o=>o.roll.ok||o.roll.isBlocked)||null;
    D.oppCharId=firstHit?.tid||prevOppId;
    if(firstHit?.tid) D.oppFocusId=firstHit.tid;
    D.lastMultiOutcomes=multiOutcomes;
    D.multiCombatByTid={};
    UI.lastMultiRollTitle=rollTitle;
    if(firstHit){
      hooks.initCombatFromRoll?.({
        T:firstHit.T,
        res:[firstHit.roll],
        attackerName:c1Name,
        skipAutoStatusSync:true,
        skipSelfStatusSync:true,
        alreadySyncedStatusSigs:firstHit.syncedStatusSigs
      });
      if(COMBAT.active&&hooks.snapshotCombatState){
        D.multiCombatByTid[firstHit.tid]=hooks.snapshotCombatState();
      }
    }else{
      hooks.resetCombatState?.();
    }
    UI.lastRollHtml=renderMultiRollCardHtml(multiOutcomes,rollTitle);
    UI.lastRollPassion = !isLobRoll ? {
      rollId: uid(),
      title: rollTitle,
      feedTitle: rollTitle,
      isMultiTarget: true,
      rerender: () => { UI.lastRollHtml = renderMultiRollCardHtml(multiOutcomes, rollTitle); },
      items: multiOutcomes.map((o, idx) => ({
        idx,
        tid: o.tid,
        label: o.oppName || `Ziel #${idx + 1}`,
        ok: Boolean(o.roll?.ok),
        eg: toInt(o.roll?.eg, 0),
        r: toInt(o.roll?.r, 0),
        crit: Boolean(o.roll?.crit),
        used: false,
        rollRef: o.roll,
        outcomeRef: o
      }))
    } : null;
    diceLogs.unshift({
      t:new Date().toLocaleTimeString('de-DE'),
      lbl:`🌐 ${rollTitle} (${multiOutcomes.length} Ziele)`,
      th:'var.',
      sum:multiOutcomes.map(o=>`${o.oppName}: ${o.roll.r}(${o.roll.ok?`EG${o.roll.eg}${o.roll.crit?'★':''}`:(o.roll.isBlocked?'🛡️3EG':`MEG${o.roll.meg}`)})`).join(' | ')
    });
    if(diceLogs.length>40) diceLogs.length=40;
    if(!isLobbyNeutralDice()&&S.inspirationActive){
      S.inspirationActive=false;
      applyDiceAutoAdvDis(false);
      if(S.activeTab==='attributes') hooks.renderMain?.();
      save();
    }
    if(window.scrollY!==prevWinY) window.scrollTo(prevWinX, prevWinY);
    renderDice();
    hooks.noteRollStats?.(isLobRoll?'':(S.charId||''), multiOutcomes.map(o=>o.roll));
    return;
  }
  const T=calcThreshold(), {th}=T, res=[];
  const rtPick=T.effRollTwice||null;
  for(let i=0;i<D.cnt;i++){
    const rollMod=toInt(T.rollMod,0);
    let rawR=rollW100(), altR=null;
    if(rtPick==='lowest'||rtPick==='highest'){
      const rawR2=rollW100();
      if(rtPick==='lowest'){
        altR=Math.max(rawR,rawR2);
        rawR=Math.min(rawR,rawR2);
      }else{
        altR=Math.min(rawR,rawR2);
        rawR=Math.max(rawR,rawR2);
      }
    }
    const r=rollMod?Math.max(1,Math.min(100,rawR+rollMod)):rawR, ok=r!==100&&(r===1||r<=T.th);
    let crit=false; if(ok){const ed=r%10,td=parseInt(D.crit,10),rk=x=>x===0?10:x;crit=(D.crit==='1'||D.critMode==='range')?rk(ed)<=rk(td):ed===td;}
    const eg=ok?Math.ceil(r/10):0, meg=!ok?Math.ceil((101-r)/10):0;
    res.push({r,rawR,altR,rollTwicePick:rtPick,rollMod,ok,crit,baseEg:eg,eg,egMult:1,meg});
  }
  const effWeaponId=(isLobRoll||(effPw&&!effPw.meta.useWeapon))?null:getEffectiveDiceWeaponId();
  const effShieldId=(isLobRoll||(effPw&&!effPw.meta.useWeapon))?null:getEffectiveDiceShieldId();
  const rollerIsEnemy=Boolean(!isLobRoll&&isEnemySheet(S));
  const c1Name=isLobRoll?(CLOUD.currentUser?CLOUD.currentUser:'Gast'):(String(S.profile.name||'').trim()||(rollerIsEnemy?'Gegner':'Unbenannter Held'));
  const combatHits=hooks.initCombatFromRoll?.({T,res,attackerName:c1Name})||[];
  const fmtHitZoneSummary=h=>{
    if(!h||!h.zoneName) return '';
    const zFull=h.subZoneName?`${h.zoneName} → ${h.subZoneName}`:h.zoneName;
    if(h.isBlocked&&h.blockZoneUsed){
      const rollTxt=(h.blockZoneRoll&&h.blockZoneRoll.total>1)?` • 🎲 ${h.blockZoneRoll.roll}/${h.blockZoneRoll.total}`:'';
      return `🛡️ Blockzone: ${zFull}${rollTxt}${h.blockZoneSource?` (${h.blockZoneSource})`:''}`;
    }
    if(h.isBlocked){
      if(h.aimedZone) return `🛡️ Geblockt • 🎯 Gezielte Zone: ${zFull}`;
      if(h.lastHzRoll!==null) return `🛡️ Geblockt • 🎯 Trefferzone: ${zFull} (W100 = ${h.lastHzRoll}${h.lastSubHzRoll!==null?`, Detail = ${h.lastSubHzRoll}`:''})`;
      return `🛡️ Geblockt • 🎯 Trefferzone: ${zFull}`;
    }
    if(h.aimedZone) return `🎯 Gezielte Zone: ${zFull}`;
    if(h.lastHzRoll!==null) return `🎯 Trefferzone: ${zFull} (W100 = ${h.lastHzRoll}${h.lastSubHzRoll!==null?`, Detail = ${h.lastSubHzRoll}`:''})`;
    return `🎯 Trefferzone: ${zFull}`;
  };
  const isVsOpp=Boolean(T.opp&&T.opp.ready);
  const hideOppLocal=Boolean(isVsOpp&&T.opp.hideDetails);
  const hideOppInFeed=Boolean(isVsOpp&&T.opp.isEnemy);
  const c1WpObj=effWeaponId?(S.weapons||[]).find(x=>x.id===effWeaponId):null;
  const c1ShObj=effShieldId?(S.armors||[]).find(x=>x&&x.id===effShieldId&&isArmorShield(x)):null;
  const c1HasNichtParierbar=Boolean((c1WpObj?.tags||[]).some(tg=>/^nicht\s+parierbar\b/i.test(String(tg?.name||'').trim())));
  const isDmgRoll=D.wRollCat==='Trefferwurf'||Boolean(effPw?.meta?.dealsEgDmg);
  const isHitVsBlock=Boolean(isDmgRoll&&isVsOpp&&(T.opp.oppRollCat==='Blocken'||(T.opp.oppRollCat==='Parieren'&&c1HasNichtParierbar)));
  let vsSummary='', vsSummaryFeed='';
  if(isVsOpp){
    const c1Sk=(!isLobRoll&&D.skillId)?(S.skills||[]).find(x=>x.id===D.skillId):null;
    const c1Wp=c1WpObj;
    const c1Sh=c1ShObj;
    const c1PwName=effPw?`✨ ${String(effPw.item.name||'').trim()||(effPw.kind==='augment'?'Augment':'Kraft')}`:'';
    const c1WpName=c1Sh?`🛡️ ${String(c1Sh.name||'').trim()||'Schild'}`:(c1Wp?(String(c1Wp.name||'').trim()||getWeaponSubtype(c1Wp.wType).label):'');
    let c1Short=`Wert ${T.cv}`;
    if(c1PwName) c1Short=`${c1PwName} ${T.cv}`;
    else if(c1Sk) c1Short=`${c1Sk.name} ${T.cv}`;
    else if(c1WpName) c1Short=`${c1WpName} ${T.cv}`;
    else if(!isLobRoll&&D.attrKey) c1Short=`${D.attrKey} ${T.cv}`;
    else if(D.wRollCat&&D.wRollCat!=='Normaler Test') c1Short=`${D.wRollCat} ${T.cv}`;
    const c1FeedShort=rollerIsEnemy?(D.wRollCat&&D.wRollCat!=='Normaler Test'?D.wRollCat:'Aktion'):c1Short;
    vsSummary=hideOppLocal
      ?`${c1Name} (${c1Short}) vs. ${T.opp.oppName}`
      :`${c1Name} (${c1Short}) vs. ${T.opp.oppName} (${T.opp.oppShortLabel})`;
    vsSummaryFeed=hideOppInFeed
      ?`${c1Name} (${c1FeedShort}) vs. ${T.opp.oppName}`
      :`${c1Name} (${c1FeedShort}) vs. ${T.opp.oppName} (${T.opp.oppShortLabel})`;
  }
  const aimTitleSfx=(isDmgRoll&&T.aimInfo&&T.aimInfo.active)?` • 🎯 ${T.aimInfo.zoneName}`:'';
  const rollTitle=(isVsOpp?vsSummary:D.label)+aimTitleSfx;
  const feedTitle=(isVsOpp?vsSummaryFeed:(rollerIsEnemy?(D.wRollCat&&D.wRollCat!=='Normaler Test'?`${D.wRollCat}`:'Probe'):D.label))+aimTitleSfx;
  const rawAdvSrcParts=buildAdvSrcShortList(T);
  const noOppAdvT=hideOppLocal||hideOppInFeed?{...T,advSrc:(T.advSrc||[]).filter(s=>!s?.fromOpponent)}:T;
  const advSrcParts=hideOppLocal?buildAdvSrcShortList(noOppAdvT):rawAdvSrcParts;
  const advSrcPartsFeed=rollerIsEnemy?[]:(hideOppInFeed?buildAdvSrcShortList(noOppAdvT):rawAdvSrcParts);
  const advSrcChipsHtml=advSrcParts.map(pt=>{
    const isN=/^[+-]\d+N\b/.test(pt), isRed=/^-\d+N\b/.test(pt), isMan=/\(Manuell\)$/.test(pt);
    const cls=isMan?'bg-amber-500/15 text-amber-200 border-amber-400/40':(isN&&!isRed)?'bg-rose-500/15 text-rose-200 border-rose-500/35':'bg-emerald-500/15 text-emerald-200 border-emerald-500/35';
    return `<span class="px-1.5 py-0.5 rounded border font-bold tabular max-w-full break-words ${cls}">${esc(pt)}</span>`;
  }).join('');
  const vsSideRowHtml=isVsOpp
    ?(hideOppLocal
      ?`<div class="mt-1.5 text-[10px] font-bold text-indigo-300 tabular break-words">⚔️ ${esc(c1Name)} vs. 👹 ${esc(T.opp.oppName)} (Gegnerwerte verborgen)</div>`
      :`<div class="mt-1.5 text-[10px] font-bold text-indigo-300 tabular break-words">⚔️ ${esc(c1Name)}: ${T.c1AutoAdv}V/${T.c1AutoDis}N • ${esc(T.opp.oppName)}: ${T.oppAutoAdv}V→N / ${T.oppAutoDis}N→V</div>`)
    :'';
  const advSrcRowHtml=advSrcParts.length?`<div class="mt-2 pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-center gap-1 text-[10px] min-w-0 break-words"><span class="font-extrabold t-mut mr-0.5">Vor./Nacht.:</span>${advSrcChipsHtml}</div>`:'';
  let hzFeedSummary='';
  let baseHtml='';
  if(res.length===1){
    const x=res[0], isBlockedMiss=Boolean(isHitVsBlock&&!x.ok&&x.r!==100);
    const h0=combatHits.find(h=>h.rollIdx===1)||null;
    const hzTxt=fmtHitZoneSummary(h0);
    if(hzTxt) hzFeedSummary=hzTxt;
    const hzRowHtml=hzTxt
      ?`<div class="mt-2 inline-flex flex-wrap items-center justify-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-extrabold tabular ${h0?.isBlocked?'border-cyan-400/60 bg-cyan-500/15 text-cyan-200':'border-amber-400/55 bg-amber-500/15 text-amber-200'}">${esc(hzTxt)}</div>`
      :'';
    const cls=x.crit?'crit-glow border-amber-400 bg-amber-500/15':x.ok?'border-emerald-500/60 bg-emerald-500/10':isBlockedMiss?'border-amber-400/75 bg-amber-500/10':'border-rose-500/60 bg-rose-500/10';
    const blkBanner=isBlockedMiss
      ?`<div class="mt-2.5 pt-2 border-t border-white/10 text-xs font-extrabold text-amber-200">🛡️ Erfolgreich geblockt! → Zählt statisch als <span class="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-black">3 EG (kein Krit)</span> • ${h0?.blockZoneUsed===false?'Trefferzone wird normal per W100 auf alle Zonen ausgewürfelt.':'Blockzone wird direkt übernommen.'}</div>`
      :'';
    const rtBadge=x.altR!==null&&x.altR!==undefined
      ?`<div class="text-[11px] font-extrabold ${x.rollTwicePick==='lowest'?'text-sky-300':'text-rose-300'} mt-0.5 tabular">${x.rollTwicePick==='lowest'?'⚖️ 2× W100 (Niedrigerer zählt)':'👑 2× W100 (Höherer zählt)'}: <span class="underline">${x.rawR}</span> vs. <span class="line-through opacity-60">${x.altR}</span></div>`
      :'';
    baseHtml=`<div class="subcard text-center p-4 border-2 ${cls}"><div class="text-[11px] font-bold t-mut break-words">${esc(rollTitle)} • Schwelle ${th}</div>${vsSideRowHtml}<div class="text-5xl font-black tabular my-1">🎲 ${x.r}${x.rollMod&&x.rawR!==undefined?`<span class="text-xs font-bold text-cyan-300 ml-1">(Wurf ${x.rawR}${fmtSign(x.rollMod)})</span>`:''}</div>${rtBadge}<div class="text-xs font-black uppercase ${x.crit?'text-amber-500':x.ok?'text-emerald-500':isBlockedMiss?'text-amber-300':'text-rose-500'}">${x.crit?'★ Kritischer Erfolg! ★':x.ok?'Erfolg':(x.r===100?'💀 Patzer (100)':(isBlockedMiss?'🛡️ Geblockt (Misserfolg)':'Misserfolg'))}</div><div class="mt-2"><span class="px-3.5 py-1 rounded-lg text-white font-extrabold text-sm tabular ${x.ok?'bg-emerald-600':isBlockedMiss?'bg-amber-600':'bg-rose-600'}">${x.ok?('EG: '+x.eg):(isBlockedMiss?'Geblockt → 3 EG (MEG: '+x.meg+')':'MEG: '+x.meg)}</span></div>${hzRowHtml}${advSrcRowHtml}${blkBanner}</div>`;
  }else{
    const w=res.filter(x=>x.ok).length, c=res.filter(x=>x.crit).length, blkCnt=isHitVsBlock?res.filter(x=>!x.ok&&x.r!==100).length:0;
    if(combatHits.length){
      hzFeedSummary=combatHits.map(h=>{
        const zFull=h.subZoneName?`${h.zoneName} → ${h.subZoneName}`:h.zoneName;
        return `#${h.rollIdx}: ${h.isBlocked?`🛡️ ${zFull}`:`🎯 ${zFull}${h.lastHzRoll!==null?` (${h.lastHzRoll})`:''}`}`;
      }).join(' • ');
    }
    const multiSrcBox=(advSrcParts.length||isVsOpp)?`<div class="subcard py-1.5 px-2.5 space-y-1 text-[10px] min-w-0 break-words">${isVsOpp?`<div class="font-bold text-indigo-300 tabular break-words">${hideOppLocal?`⚔️ ${esc(rollTitle)} (Gegnerwerte verborgen)`:`⚔️ ${esc(rollTitle)} • ${esc(c1Name)} (${T.c1AutoAdv}V/${T.c1AutoDis}N) vs. ${esc(T.opp.oppName)} (${T.oppAutoAdv}V→N / ${T.oppAutoDis}N→V)`}</div>`:''}${advSrcParts.length?`<div class="flex flex-wrap items-center gap-1 min-w-0"><span class="font-extrabold t-mut mr-0.5">Vor./Nacht.:</span>${advSrcChipsHtml}</div>`:''}</div>`:'';
    baseHtml=`<div class="space-y-1.5"><div class="subcard py-1.5 px-3 flex justify-between text-xs font-extrabold"><span>${D.cnt}× W100 (≤${th})${rtPick?` • ${rtPick==='lowest'?'⚖️ Niedr.':'👑 Höher'}`:''}</span><span>${w}/${D.cnt} Erfolge${blkCnt?` • 🛡️ ${blkCnt} geblockt`:''}${c?` • ★ ${c}`:''}</span></div><div class="grid grid-cols-2 gap-1.5">${res.map((x,i)=>{const isBlkM=Boolean(isHitVsBlock&&!x.ok&&x.r!==100);const hi=combatHits.find(h=>h.rollIdx===i+1)||null;const zFull=hi?(hi.subZoneName?`${hi.zoneName} → ${hi.subZoneName}`:hi.zoneName):'';const zPill=hi?`<div class="text-[10px] font-extrabold truncate ${hi.isBlocked?'text-cyan-300':'text-amber-300'}">${hi.isBlocked?'🛡️ ':'🎯 '}${esc(zFull)}${hi.lastHzRoll!==null?` (${hi.lastHzRoll})`:''}</div>`:'';const altTxt=(x.altR!==null&&x.altR!==undefined)?` <span class="text-[10px] line-through opacity-60">${x.altR}</span>`:'';return `<div class="subcard p-2 space-y-0.5 ${x.crit?'border-amber-400 bg-amber-500/15':x.ok?'border-emerald-500/50 bg-emerald-500/10':isBlkM?'border-amber-400/60 bg-amber-500/10':'border-rose-500/50 bg-rose-500/10'}"><div class="flex justify-between items-center gap-1"><span class="font-black tabular">#${i+1}: ${x.r}${altTxt}${x.rollMod&&x.rawR!==undefined?` (${x.rawR}${fmtSign(x.rollMod)})`:""}</span><span class="text-xs font-extrabold">${x.crit?'★ ':''}${x.ok?('EG '+x.eg):(isBlkM?'🛡️ 3 EG':'MEG '+x.meg)}</span></div>${zPill}</div>`;}).join('')}</div>${multiSrcBox}</div>`;
  }
  let shakeOffFollowHtml='';
  if(!isLobRoll&&D.shakeOffKey){
    const sDef=findStatusDef(D.shakeOffKey,S);
    if(sDef){
      const soMod=(Array.isArray(sDef.modules)?sDef.modules:[]).find(m=>m&&m.type==='shake_off')||{advPerFail:1,removeMode:'all'};
      const anyOk=res.some(x=>x.ok);
      shakeOffFollowHtml=`<div class="subcard p-2.5 border-2 ${anyOk?'border-emerald-400/75 bg-emerald-500/12':'border-amber-400/75 bg-amber-500/12'} flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="font-extrabold ${anyOk?'text-emerald-200':'text-amber-200'}">${anyOk?`✓ Abschütteln gelungen (${esc(sDef.name)})!`:`✗ Abschütteln misslungen (${esc(sDef.name)}).`}</span>
        <div class="flex flex-wrap gap-1.5">
          ${anyOk
            ?`<button type="button" data-action="apply-shakeoff-result" data-key="${esc(D.shakeOffKey)}" data-outcome="success" class="btn btn-ok py-1 px-2.5 text-xs font-black">${soMod.removeMode==='one'?'✓ −1 Stapel entfernen':'✓ Status entfernen'}</button>`
            :`<button type="button" data-action="apply-shakeoff-result" data-key="${esc(D.shakeOffKey)}" data-outcome="fail" class="btn py-1 px-2.5 text-xs font-black border-amber-400/70 bg-amber-500/20 text-amber-200">+1 Fehlversuch (nächster Test +${Math.max(0,toInt(soMod.advPerFail,1))}V)</button>`}
        </div>
      </div>`;
    }
  }
  if(D.wRollCat==='Blocken'&&res.some(x=>x.ok)){
    UI.lastBlockBaseHtml=baseHtml;
    UI.lastBlockFollowRes=null;
    UI.lastBlockZoneRoll=c1ShObj?rollShieldBlockZone(c1ShObj):null;
    UI.lastRollHtml=baseHtml+renderBlockFollowUpBox()+shakeOffFollowHtml;
  }else{
    UI.lastBlockBaseHtml=baseHtml;
    UI.lastBlockFollowRes=null;
    UI.lastBlockZoneRoll=null;
    UI.lastRollHtml=baseHtml+shakeOffFollowHtml;
  }
  UI.lastRollPassion = !isLobRoll ? {
    rollId: uid(),
    title: rollTitle,
    feedTitle: feedTitle || 'Freie Probe',
    isMultiTarget: false,
    th,
    items: res.map((x, idx) => ({
      idx,
      label: res.length > 1 ? `Wurf #${idx + 1}` : (rollTitle || 'Test'),
      ok: Boolean(x.ok),
      eg: toInt(x.eg, 0),
      r: toInt(x.r, 0),
      crit: Boolean(x.crit),
      used: false,
      rollRef: x
    }))
  } : null;
  const cs=getCSkVal(), ds=getDSkVal();
  const cBreak=rollerIsEnemy?'Gegnerwert (verborgen)':(D.cMode==='breakdown'?`${D.attrKey||'Attr.'} ${D.cAttr} ${fmtSign(cs)} Fert. = ${T.cv}`:`Direkt ${T.cv}`);
  const dBreak=isVsOpp
    ?(hideOppInFeed?`${T.opp.oppName} (Werte verborgen)`:T.opp.oppBreak)
    :(D.dMode==='breakdown'?`${D.dAttr} ${fmtSign(ds)} = ${T.dv}`:`${T.dv}`);
  const advBreak=(rollerIsEnemy||hideOppInFeed)
    ?(advSrcPartsFeed.length?`Verrechnet • ${advSrcPartsFeed.join(', ')}`:'Verrechnet (Gegnerdetails verborgen)')
    :((T.effAdv||T.effDis||advSrcPartsFeed.length)?`${T.effAdv}V/${T.effDis}N (Netto ${fmtSign(T.rawNet)} → ${fmtSign(T.bonus-T.effTh)})${advSrcPartsFeed.length?` • ${advSrcPartsFeed.join(', ')}`:''}`:'±0');
  const critLbl=(D.crit==='1'?'Endziffer 1':(D.critMode==='range'?`Endziffer 1–${D.crit}`:`nur Endziffer ${D.crit}`))+(T.autoCrit&&!rollerIsEnemy?` [inkl. +${T.autoCrit} Krit-Bonus]`:'');
  const formula=(rollerIsEnemy||hideOppInFeed)
    ?(isVsOpp?`${rollerIsEnemy?c1Name:`${T.cv} (${c1Name})`} vs. ${T.opp.oppName} (Gegnerwerte verborgen) → Schwelle ${T.th} (${T.chance}%)`:`${c1Name} (Gegnerwerte verborgen) → Schwelle ${T.th} (${T.chance}%)`)
    :(isVsOpp
      ?`${T.cv} (${c1Name}) + 50 − ${T.dv} (${T.opp.oppName}) ${T.bonus>=0?'+ '+T.bonus:'− '+Math.abs(T.bonus)}${T.effTh?` [inkl. ${fmtSign(T.effTh)} Effekt]`:''} = ${T.th} (${T.chance}%)`
      :`${T.cv} (Wert) + 50 − ${T.dv} (Schw.) ${T.bonus>=0?'+ '+T.bonus:'− '+Math.abs(T.bonus)}${T.effTh?` [inkl. ${fmtSign(T.effTh)} Effekt]`:''} = ${T.th} (${T.chance}%)`);
  const livePayload={
    id:uid(),
    tsMs:Date.now(),
    ts:new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',second:'2-digit'}),
    senderTabId:LIVE_TAB_ID,
    charId:isLobRoll?'':(S.charId||''),
    charName:c1Name,
    playerName:isLobRoll?'':(rollerIsEnemy?'SL':String(CLOUD.currentUser||S.owner||'').trim()),
    campaignId:getActiveDiceCampaignId(),
    label:feedTitle||'Freie Probe',
    weaponId:effWeaponId||null,
    wRollCat:D.wRollCat||null,
    th:T.th,
    egMult:1,
    chance:T.chance,
    cv:rollerIsEnemy?'?':T.cv,
    dv:hideOppInFeed?'?':T.dv,
    adv:T.effAdv,
    dis:T.effDis,
    net:T.rawNet,
    bonus:T.bonus,
    effTh:T.effTh,
    cBreak,
    dBreak,
    advBreak,
    critLbl,
    formula,
    cnt:D.cnt,
    res
  };
  if(hzFeedSummary) livePayload.hzSummary=hzFeedSummary;
  if(isVsOpp){
    livePayload.vsCharId=T.opp.charId;
    livePayload.vsCharName=T.opp.oppName;
    livePayload.vsSummary=vsSummaryFeed;
  }
  hooks.noteRollStats?.(isLobRoll?'':(S.charId||''), res);
  publishLiveRoll(livePayload);
  const logSum=res.map((x,i)=>{
    const hi=combatHits.find(h=>h.rollIdx===i+1)||null;
    const zSfx=hi?` [${hi.isBlocked?'🛡️':'🎯'}${hi.subZoneName?`${hi.zoneName}→${hi.subZoneName}`:hi.zoneName}${hi.lastHzRoll!==null?`/${hi.lastHzRoll}`:''}]`:'';
    const rtSfx=(x.altR!==null&&x.altR!==undefined)?`[${x.rawR}/${x.altR}]`:'';
    return `${x.r}${rtSfx}(${x.crit?'★':''}${x.ok?('EG'+x.eg):((isHitVsBlock&&x.r!==100)?'🛡️3EG':'MEG'+x.meg)})${zSfx}`;
  }).join(', ');
  diceLogs.unshift({t:new Date().toLocaleTimeString('de-DE'),lbl:rollTitle,th,sum:logSum,advSrc:advSrcParts.join(', ')});
  if(diceLogs.length>40) diceLogs.length=40;
  if(!isLobbyNeutralDice()&&S.inspirationActive){
    S.inspirationActive=false;
    applyDiceAutoAdvDis(false);
    if(S.activeTab==='attributes') hooks.renderMain?.();
    save();
  }
  if(window.scrollY!==prevWinY) window.scrollTo(prevWinX, prevWinY);
  renderDice();
  if(window.scrollY!==prevWinY) requestAnimationFrame(()=>{ if(window.scrollY!==prevWinY) window.scrollTo(prevWinX, prevWinY); });
}
export function openStatusShakeOffRoll(statusKey){
  if(isLobbyNeutralDice()) return;
  const def=findStatusDef(statusKey,S);
  if(!def) return;
  const soMod=(Array.isArray(def.modules)?def.modules:[]).find(m=>m&&m.type==='shake_off')||{attrKey:'WK',diff:50,advPerFail:1,removeMode:'all'};
  const ak=ATTRS.some(a=>a.k===soMod.attrKey)?soMod.attrKey:'WK';
  const failCnt=Math.max(0,toInt(S.statusEffects?.[statusKey]?.failCount,0));
  const failAdv=failCnt*Math.max(0,toInt(soMod.advPerFail,1));
  const M=calcActiveMods(S);
  const attrVal=getAttrTot(ak,M,S);
  D.open=true;
  D.label=`🔓 Abschütteln: ${def.name}`;
  D.weaponId=null; D.shieldId=null; D.powerKind=null; D.powerId=null; D.powerRollIdx=0;
  D.wRollCat='Normaler Test';
  D.skillId=null;
  D.attrKey=ak;
  D.cMode='breakdown';
  D.cAttr=attrVal;
  D.cSkill='0';
  D.oppCharId='';
  D.oppMultiMode=false;
  D.lastMultiOutcomes=[];
  D.multiCombatByTid={};
  D.dMode='direct';
  D.dDirect=Math.max(0,toInt(soMod.diff,50));
  D.sitActive={};
  D.oppSitActive={};
  D.advAdj=failAdv;
  D.disAdj=0;
  D.cnt=1;
  D.shakeOffKey=statusKey;
  UI.lastRollHtml='';
  UI.lastRollPassion=null;
  applyDiceAutoAdvDis(false,M);
  renderDice();
  toast(`🔓 Abschüttel-Test für „${def.name}“ geladen (${ak} vs. ${D.dDirect}${failAdv?`, +${failAdv}V durch ${failCnt} Fehlversuch(e)`:''}).`);
}
export function rollCustomDice(){
  const cnt=Math.max(1,Math.min(100,toInt(D.customCnt,1)));
  const sides=Math.max(1,Math.min(1000,toInt(D.customSides,20)));
  const mod=0;
  D.customCnt=cnt; D.customSides=sides; D.customMod=0;
  const rolls=[];
  let sum=0;
  for(let i=0;i<cnt;i++){
    const r=Math.floor(Math.random()*sides)+1;
    rolls.push(r);
    sum+=r;
  }
  const total=sum+mod;
  const formula=`${cnt}W${sides}`;
  const chipsHtml=rolls.map((rv,i)=>`<span class="px-2 py-0.5 rounded-md border border-sky-400/40 bg-sky-500/15 text-sky-200 text-xs font-extrabold tabular">${cnt>1?`<span class="opacity-65 mr-0.5">#${i+1}:</span>`:''}${rv}</span>`).join('');
  const customHtml=`<div class="subcard text-center p-4 border-2 border-sky-400/60 bg-sky-500/10 space-y-2 tabular">
    <div class="text-[11px] font-bold text-sky-300">🎲 Benutzerdefinierte Würfel • ${esc(formula)}</div>
    <div class="text-5xl font-black text-sky-300 my-1">= ${total}</div>
    ${cnt>1?`<div class="text-xs font-bold t-mut">Summe: <strong class="text-sky-300">${sum}</strong></div>`:''}
    <div class="flex flex-wrap items-center justify-center gap-1 pt-1.5 border-t border-white/10">${chipsHtml}</div>
  </div>`;
  UI.lastBlockBaseHtml=customHtml;
  UI.lastBlockFollowRes=null;
  UI.lastRollHtml=customHtml;
  UI.lastRollPassion=null;
  diceLogs.unshift({
    t:new Date().toLocaleTimeString('de-DE'),
    isCustomDice:true,
    lbl:`🎲 ${formula}`,
    sum:`${total}${cnt>1?` (${rolls.join(' + ')})`:''}`
  });
  if(diceLogs.length>40) diceLogs.length=40;
  const isLobRoll=Boolean(UI.inLobby);
  const entry={
    id:uid(),
    tsMs:Date.now(),
    ts:new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',second:'2-digit'}),
    senderTabId:LIVE_TAB_ID,
    charId:isLobRoll?'':(S.charId||''),
    charName:isLobRoll?(CLOUD.currentUser||'Gast'):(String(S.profile.name||'').trim()||'Unbenannter Held'),
    playerName:isLobRoll?'':String(CLOUD.currentUser||S.owner||'').trim(),
    campaignId:getActiveDiceCampaignId(),
    label:`Benutzerdefinierte Würfel (${formula})`,
    isCustomDice:true,
    customFormula:formula,
    customSides:sides,
    customMod:mod,
    customRolls:rolls,
    customSum:sum,
    customTotal:total,
    cnt,
    res:rolls.map(r=>({r,ok:true,crit:false,eg:0,meg:0}))
  };
  publishLiveRoll(entry);
  renderDice();
}

export function renderLeidenschaftFollowUpBox(){
  if(isLobbyNeutralDice()) return '';
  const lp=UI.lastRollPassion;
  if(!lp||!Array.isArray(lp.items)||!lp.items.length) return '';
  const okItems=lp.items.filter(it=>it&&it.ok);
  if(!okItems.length) return '';
  const st=S.statusEffects?.leidenschaft;
  const hasStacks=Boolean(st&&st.active&&!st.rulesPaused&&Math.max(1,toInt(st.stacks,1))>=1);
  const stacks=hasStacks?Math.max(1,toInt(st.stacks,1)):0;
  const anyUsed=okItems.some(it=>it.used);
  if(!hasStacks&&!anyUsed) return '';
  const single=lp.items.length===1;
  if(single){
    const it=okItems[0];
    if(it.used){
      return `<div class="subcard p-2.5 border-2 border-orange-400/75 bg-orange-500/15 flex flex-wrap items-center justify-between gap-2 text-xs tabular">
        <span class="font-extrabold text-orange-200">🔥 Leidenschaft eingesetzt (−1 Stapel) → <strong class="text-white">${it.eg} EG</strong> <span class="text-[11px] opacity-80">(+1 EG • max. 1×/Test)</span></span>
        ${stacks>0?`<span class="px-1.5 py-0.5 rounded bg-black/30 text-[10px] font-black text-orange-200">Rest: ${stacks}×</span>`:`<span class="px-1.5 py-0.5 rounded bg-black/30 text-[10px] font-bold t-mut">0× übrig</span>`}
      </div>`;
    }
    return `<div class="subcard p-2.5 border-2 border-orange-400/70 bg-orange-500/12 flex flex-wrap items-center justify-between gap-2 text-xs tabular">
      <div class="min-w-0 flex-1">
        <div class="font-black text-orange-200">🔥 Leidenschaft aktiv (${stacks}× Stapel)</div>
        <div class="text-[11px] text-orange-100/85">Bestandener Test (${it.eg} EG): 1 Stapel verbrauchen für <strong>+1 EG</strong> (→ ${it.eg + 1} EG, nur 1× pro Test).</div>
      </div>
      <button type="button" data-action="spend-leidenschaft-roll" data-idx="${it.idx}" class="btn py-1.5 px-3 text-xs font-black border-orange-400 bg-orange-500 text-slate-950 hover:bg-orange-400 shrink-0">🔥 +1 EG (−1 Stapel)</button>
    </div>`;
  }
  return `<div class="subcard p-2.5 border-2 border-orange-400/70 bg-orange-500/12 space-y-1.5 text-xs tabular">
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <span class="font-black text-orange-200">🔥 Leidenschaft ${hasStacks?`(${stacks}× verfügbar)`:'(aufgebraucht)'}</span>
      <span class="text-[10px] text-orange-100/80">Max. 1 Stapel pro bestandenem Test (+1 EG)</span>
    </div>
    <div class="flex flex-wrap gap-1.5">
      ${okItems.map(it=>it.used
        ?`<span class="px-2 py-1 rounded-lg border border-orange-400/60 bg-orange-500/20 text-orange-100 text-[11px] font-black">✓ ${esc(it.label)}: ${it.eg} EG (+1)</span>`
        :(hasStacks
          ?`<button type="button" data-action="spend-leidenschaft-roll" data-idx="${it.idx}" class="btn py-1 px-2 text-[11px] font-black border-orange-400/70 bg-orange-500/25 text-orange-100 hover:bg-orange-500 hover:text-slate-950">🔥 ${esc(it.label)}: ${it.eg}→${it.eg + 1} EG</button>`
          :'')).join('')}
    </div>
  </div>`;
}

export function spendLeidenschaftOnRoll(rollIdx = 0){
  if(isLobbyNeutralDice()) return;
  const lp=UI.lastRollPassion;
  if(!lp||!Array.isArray(lp.items)) return;
  const item=lp.items.find(it=>it&&it.idx===toInt(rollIdx,0));
  if(!item||!item.ok){ toast('Leidenschaft kann nur nach einem bestandenen Test eingesetzt werden.'); return; }
  if(item.used){ toast('Leidenschaft wurde für diesen Test bereits eingesetzt (max. 1× pro Test).'); return; }
  const st=S.statusEffects?.leidenschaft;
  if(!st||!st.active||st.rulesPaused){ toast('Kein aktiver Leidenschafts-Stapel vorhanden.'); return; }
  const prevStacks=Math.max(1,toInt(st.stacks,1));
  if(prevStacks>1){
    st.stacks=prevStacks-1;
  }else{
    st.active=false;
    st.stacks=1;
    st.failCount=0;
    detachStatusTimer('leidenschaft',S);
  }
  const prevEg=toInt(item.eg,0);
  const nextEg=prevEg+1;
  item.eg=nextEg;
  item.used=true;
  if(item.rollRef){
    item.rollRef.eg=nextEg;
    item.rollRef.baseEg=toInt(item.rollRef.baseEg,prevEg)+1;
    item.rollRef.leidenschaftBonus=true;
  }
  if(lp.isMultiTarget){
    const itemTid=String(item.tid||item.outcomeRef?.tid||'');
    if(COMBAT.active&&Array.isArray(COMBAT.hits)&&COMBAT.hits.length&&(!itemTid||COMBAT.targetCharId===itemTid)){
      const hit=COMBAT.hits[0];
      if(hit&&!hit.isBlocked){
        hit.eg=nextEg;
        hit.baseEg=toInt(item.rollRef?.baseEg,nextEg);
        COMBAT.eg=hit.eg;
        COMBAT.baseEg=hit.baseEg;
      }
      if(itemTid&&D.multiCombatByTid&&hooks.snapshotCombatState){
        D.multiCombatByTid[itemTid]=hooks.snapshotCombatState();
      }
    }else if(itemTid&&D.multiCombatByTid?.[itemTid]?.hits?.[0]){
      const snap=D.multiCombatByTid[itemTid];
      const sh=snap.hits[0];
      if(!sh.isBlocked){
        sh.eg=nextEg;
        sh.baseEg=toInt(item.rollRef?.baseEg,nextEg);
        snap.eg=sh.eg;
        snap.baseEg=sh.baseEg;
      }
    }
  }else if(COMBAT.active&&Array.isArray(COMBAT.hits)&&COMBAT.hits.length){
    const hit=COMBAT.hits.find(h=>h&&toInt(h.rollIdx,1)===item.idx+1);
    if(hit&&!hit.isBlocked){
      hit.eg=toInt(hit.eg,prevEg)+1;
      hit.baseEg=toInt(hit.baseEg,prevEg)+1;
      if(COMBAT.hits[0]===hit){
        COMBAT.eg=hit.eg;
        COMBAT.baseEg=hit.baseEg;
      }
    }
  }
  if(typeof lp.rerender==='function'){
    lp.rerender();
  }else if(lp.items.length===1&&UI.lastRollHtml){
    UI.lastRollHtml=UI.lastRollHtml.replace(new RegExp(`EG: ${prevEg}(?=<)`),`EG: ${nextEg} (+1 🔥)`);
  }
  const restTxt=prevStacks>1?`${prevStacks-1}× übrig`:'verbraucht';
  const charName=String(S.profile?.name||'').trim()||'Unbenannter Held';
  diceLogs.unshift({
    t:new Date().toLocaleTimeString('de-DE'),
    lbl:`🔥 Leidenschaft (${lp.title||item.label})`,
    th:lp.th||'—',
    sum:`EG ${prevEg} → ${nextEg} (+1 EG, ${restTxt})`
  });
  if(diceLogs.length>40) diceLogs.length=40;
  logChron(`🔥 Leidenschaft eingesetzt (${lp.title||item.label}): +1 EG (${prevEg} → ${nextEg} EG, ${restTxt}).`);
  publishLiveRoll({
    id:uid(),
    tsMs:Date.now(),
    ts:new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',second:'2-digit'}),
    senderTabId:LIVE_TAB_ID,
    charId:S.charId||'',
    charName,
    playerName:isEnemySheet(S)?'SL':String(CLOUD.currentUser||S.owner||'').trim(),
    campaignId:getActiveDiceCampaignId(),
    label:`🔥 Leidenschaft (+1 EG): ${lp.feedTitle||lp.title||item.label}`,
    isCustomDice:true,
    customFormula:`EG ${prevEg} → ${nextEg} (+1 EG)`,
    customTotal:nextEg,
    cnt:1,
    res:[{r:item.r||1,ok:true,crit:Boolean(item.crit),eg:nextEg,meg:0}]
  });
  broadcastSheetStatuses(S);
  save();
  hooks.renderMain?.();
  hooks.renderHeader?.();
  renderDice();
  toast(`🔥 Leidenschaft eingesetzt: EG ${prevEg} → ${nextEg} (${restTxt})!`);
}


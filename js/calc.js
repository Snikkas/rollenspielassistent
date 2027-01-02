import {
  ATTRS, STATUS_DEFS, DEF_SEC_COLS, DEF_MAIN_ARTS, DEF_ACTION_SUBS, DEF_PW_TAGS, TR_DEFS, SK_CATS, SK_RANKS, PW_TIERS, COL_PRESETS, DYN_FACTOR_PRESETS, DYN_FUNCS, DYN_FUNC_NAMES, POWER_PACK_SCHEMA, LP_REGEN_BASE, MLP_REGEN_BASE, DEF_SIZE_CATS
} from './constants.js';
import {
  $, uid, stamp, esc, clone, toInt, toFlt, fmtN, fmtSign, isHex, sortAlpha, stripHtml, toRtfHtml, hasTagX, fmtTagLabel, sanitizeSecHierarchy, isDynWordChar
} from './utils.js';
import {
  hooks
} from './ui-hooks.js';
import {
  syncPwUseCostsLegacy, normIniDir, toast, logChron, normPwEntry, normActionRoll, normDmgPool, dmgTypeLabelToOpt, save, findMainArt, getPwMainArts, isReservedPwTerm, getWeaponSubtype, isWeaponMassiv, isWeaponBlockable, isArmorShield, findStatusDef, describeArmorTagModsShort, getBaseFormAttributes, getBaseFormSkills, getBaseFormPowers, isPowerAvailableInActiveForm, S, D, UI
} from './state.js';
import {
  getEffectiveWeaponAmmo
} from './magazines.js';

export function calcAdvNetBonus(net){
  const clamped=Math.max(-5,Math.min(5,toInt(net,0)));
  if(clamped===0) return 0;
  return Math.sign(clamped)*(10+(Math.abs(clamped)-1)*5);
}

export const getTagDesc=(list,name,x,sheet=S)=>{
  const found=findEqTagDef(name,list,sheet);
  const raw=found?.desc||'Keine Beschreibung hinterlegt.';
  const prev=formatTagW3Preview(list,name,x,sheet);
  const modLines=describeArmorTagModsShort(found,hasTagX(name)&&x!==undefined&&x!==''?toInt(x,1):null);
  const modSuffix=modLines.length?`\nBausteine: ${modLines.join(' · ')}`:'';
  if(hasTagX(name)&&x!==undefined&&x!=='') return `${fmtTagLabel(name,x)}\n${raw.replace(/\bX\b/g,String(x))}${modSuffix}${prev}`;
  return `${name}\n${raw}${modSuffix}${prev}`;
};
export function getStatusEffValues(k,sheet=S){
  const def=STATUS_DEFS.find(d=>d.k===k)||findStatusDef(k,sheet);
  if(!def) return {active:false,stacks:1,iniDir:1,autoStat:0,effStat:0,hasStatOvr:false,autoAdv:0,effAdv:0,hasAdvOvr:false,rulesPaused:false,failCount:0,source:'manual'};
  const st=sheet.statusEffects?.[k]||{active:false,stacks:1,iniDir:def.k==='abgelenkt'?-1:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
  const stacks=def.stackable===false?1:Math.max(1,toInt(st.stacks,1));
  const iniDir=normIniDir(st.iniDir,def.k==='abgelenkt'?-1:1);
  const hasStat=Boolean(def.statKey);
  const autoStat=hasStat?((def.hasIniChoice?(Math.abs(def.baseStat)*iniDir):def.baseStat)*stacks):0;
  const hasStatOvr=hasStat&&st.statOvr!==undefined&&st.statOvr!==null&&String(st.statOvr).trim()!=='';
  const effStat=hasStat?(hasStatOvr?toInt(st.statOvr,autoStat):autoStat):0;
  const hasAdv=(Boolean(def.allTestsAdv)||(Array.isArray(def.attrs)&&def.attrs.length>0))&&toInt(def.baseAdv,0)>0;
  const autoAdv=hasAdv?(def.baseAdv*stacks):0;
  const hasAdvOvr=hasAdv&&st.advOvr!==undefined&&st.advOvr!==null&&String(st.advOvr).trim()!=='';
  const effAdv=hasAdv?Math.max(0,hasAdvOvr?toInt(st.advOvr,autoAdv):autoAdv):0;
  return {def,st,active:Boolean(st.active),stacks,iniDir,autoStat,effStat,hasStatOvr,autoAdv,effAdv,hasAdvOvr,rulesPaused:Boolean(st.rulesPaused),failCount:Math.max(0,toInt(st.failCount,0)),source:st.source==='deploy'?'deploy':'manual'};
}

export const cresName=(sheet=S)=>String(sheet.customRes?.name||'').trim()||'Benutzerdefiniert';
export const DEFAULT_SEC_FORMULAS={lp:'(KO + ST) / 5',mlp:'(AU + WK) / 5',ini:'WA - IN',apScaling:'(ST + KO) / 2',mapScaling:'(AU + WK) / 2'};
export const isApScaling=(sheet=S)=>sheet?.secondary?.apMode==='scaling';
export const isMapScaling=(sheet=S)=>sheet?.secondary?.mapMode==='scaling';
export const applySecRound=(val,round='floor')=>round==='ceil'?Math.ceil(val):round==='round'?Math.round(val):Math.floor(val);
export const makeExtraSec=(idx=1)=>({id:uid(),name:`Ressource ${idx}`,current:3,max:3,mod:0,color:COL_PRESETS[(idx+5)%COL_PRESETS.length]||'#34d399'});
export const getExtraSecName=ex=>String(ex?.name||'').trim()||'Ressource';
export const getResLabel=(k,sheet=S)=>{
  const ks=String(k||'');
  if(ks.startsWith('ex_')){const ex=(sheet.extraSecList||[]).find(x=>'ex_'+x.id===ks);return ex?getExtraSecName(ex):ks;}
  if(ks.startsWith('stres_')){const def=findStatusDef(ks.slice(6),sheet);return def?`${def.icon?def.icon+' ':''}${def.name}`:ks.slice(6);}
  return ({ap:'AP',map:'mAP',lp:'LP',mlp:'mLP',cres:cresName(sheet),bst:'BSt'})[ks]||ks;
};
export function getAvailableUseResources(sheet=S){
  const statusRes=(Array.isArray(sheet.customStatusDefs)?sheet.customStatusDefs:[]).filter(d=>d&&d.isResource).map(d=>'stres_'+d.k);
  const base=['ap','map','lp','mlp','cres',...(sheet.extraSecList||[]).map(ex=>'ex_'+ex.id),...statusRes];
  const extra=(sheet.useResList||[]).map(r=>String(r||'').trim()).filter(Boolean);
  const keys=[...new Set([...base,...extra])];
  return keys.map(k=>({res:k,label:getResLabel(k,sheet),color:getSecCol(k,sheet)||'var(--acc)'}));
}
export function getActivePwUseCosts(it){
  const raw=Array.isArray(it?.useCosts)?it.useCosts:(it?.useRes&&toInt(it?.useAmt,0)>0?[{res:it.useRes,amt:toInt(it.useAmt,0)}]:[]);
  return raw.filter(c=>c&&String(c.res||'').trim()&&toInt(c.amt,0)>0).map(c=>({res:String(c.res).trim(),amt:Math.max(0,toInt(c.amt,0)),burn:Boolean(c.burn)}));
}
export function formatPwUseCosts(it,sheet=S){
  const act=getActivePwUseCosts(it);
  return act.map(c=>`${c.amt} ${getResLabel(c.res,sheet)}${c.burn?' ausgebrannt':''}`).join(' + ');
}
export function isReservableResKey(k){
  const key=String(k||'').trim();
  return ['ap','map','lp','mlp','cres'].includes(key)||key.startsWith('ex_');
}
export function getReservablePwCosts(it){
  return getActivePwUseCosts(it).filter(c=>isReservableResKey(c.res));
}
export function getReservedTotals(sheet=S){
  const tot={ap:0,map:0,lp:0,mlp:0,cres:0,extra:{},byRes:{},entries:[]};
  const addList=(arr,kind)=>{
    (arr||[]).forEach(it=>{
      if(!it||it.reserved!==true) return;
      const src=(Array.isArray(it.reservedCosts)&&it.reservedCosts.length)?it.reservedCosts:getReservablePwCosts(it);
      const costs=src.filter(c=>c&&isReservableResKey(c.res)&&toInt(c.amt,0)>0).map(c=>({res:String(c.res).trim(),amt:Math.max(0,toInt(c.amt,0))}));
      costs.forEach(c=>{
        tot.byRes[c.res]=(tot.byRes[c.res]||0)+c.amt;
        if(c.res==='ap'||c.res==='map'||c.res==='lp'||c.res==='mlp'||c.res==='cres') tot[c.res]+=c.amt;
        else if(c.res.startsWith('ex_')){const exId=c.res.slice(3);tot.extra[exId]=(tot.extra[exId]||0)+c.amt;}
      });
      tot.entries.push({kind,id:it.id,name:String(it.name||'').trim()||(kind==='augment'?'Unbenanntes Augment':'Unbenannte Kraft'),color:it.color||'',costs});
    });
  };
  addList(sheet.powers,'power');
  addList(sheet.augments,'augment');
  return tot;
}
export function getEffectivePoolCap(resKey,M=null,sheet=S){
  const mods=M||calcActiveMods(sheet);
  const key=String(resKey||'').trim();
  let fullMax=0;
  if(key==='ap') fullMax=getApMax(mods,sheet);
  else if(key==='map') fullMax=getMapMax(mods,sheet);
  else if(key==='lp') fullMax=getLpMax(mods,sheet);
  else if(key==='mlp') fullMax=getMlpMax(mods,sheet);
  else if(key==='cres') fullMax=getCresMax(mods,sheet);
  else if(key.startsWith('ex_')){
    const ex=(sheet.extraSecList||[]).find(x=>'ex_'+x.id===key);
    fullMax=ex?getExtraSecMax(ex,mods,sheet):0;
  }else if(key.startsWith('stres_')){
    const def=findStatusDef(key.slice(6),sheet);
    const expr=String(def?.maxStacksExpr||'').trim();
    if(expr){
      const ev=evalDynamicFormula(expr,mods,sheet);
      fullMax=ev&&ev.ok&&Number.isFinite(ev.value)?Math.max(0,Math.floor(ev.value)):Math.max(0,toInt(expr,99));
    }else fullMax=def?.stackable===false?1:99;
  }
  const R=getReservedTotals(sheet);
  const reserved=R.byRes[key]||0;
  const burned=Math.max(0,toInt(sheet.burned?.[key],0));
  return {fullMax,reserved,burned,effMax:Math.max(0,fullMax-reserved-burned)};
}
export function getReservedSrcList(resKey,sheet=S){
  const R=getReservedTotals(sheet), out=[];
  R.entries.forEach(e=>{
    const sum=e.costs.filter(c=>c.res===resKey).reduce((s,c)=>s+c.amt,0);
    if(sum>0) out.push(`${e.name} −${sum}`);
  });
  return out;
}
export function fmtReservedTipLine(resKey,M=null,sheet=S){
  const mods=M||calcActiveMods(sheet);
  const cap=getEffectivePoolCap(resKey,mods,sheet);
  if(cap.reserved<=0) return '';
  const srcs=getReservedSrcList(resKey,sheet);
  return `\n• Reserviert: −${cap.reserved}${srcs.length?` (${srcs.join(', ')})`:''} → Frei max: ${cap.effMax}`;
}

export function getStatGroups(sheet=S){
  const cn=cresName(sheet), exMax=(sheet.extraSecList||[]).map(x=>`${getExtraSecName(x)}-Max`), g=[
    ['Attribute',['ST','KO','PR','GW','WA','IN','AU','WK','Alle Attribute']],
    ['Sekundärwerte',['LP-Max','mLP-Max','LP-Regeneration','mLP-Regeneration','Regeneration (LP & mLP)','Ini','AP-Max','mAP-Max',`${cn}-Max`,...exMax,'SP-Mod']],
    ['Schwellenwerte',['Verwundungsschwellen','Alle Verwundungsstufen','Verwundung (leicht)','Verwundung (mittel)','Verwundung (schwer)','Traumaschwellen','Alle Traumastufen','Trauma (leicht)','Trauma (mittel)','Trauma (schwer)']],
    ['Kampf & Bewegung',['BSt','Basis-Bewegung','gRP','mRP','Rüstungsschutz','Mentale Rüstung','Testschwelle','Kritische Ziffer (Trefferwürfe)','Kritische Ziffer (Alle Tests)']],
    ['Test-Vor- & Nachteile',['Test-Vorteile (Trefferwürfe)','Test-Nachteile (Trefferwürfe)','Test-Vorteile (Abwehr/Parieren/Blocken)','Test-Nachteile (Abwehr/Parieren/Blocken)','Test-Vorteile (Parieren)','Test-Nachteile (Parieren)','Test-Vorteile (Blocken)','Test-Nachteile (Blocken)','Test-Vorteile (Ausweichen)','Test-Nachteile (Ausweichen)','Test-Vorteile (Alle Proben)','Test-Nachteile (Alle Proben)']],
    ['Skalierungs-Vor- & Nachteile',['Skalierungs-Vorteile (Alle Attribute)','Skalierungs-Nachteile (Alle Attribute)',...ATTRS.flatMap(a=>[`Skalierungs-Vorteile (${a.k})`,`Skalierungs-Nachteile (${a.k})`])]],
    ['Statuseffekte (nur bei ⚡ Einsetzen)',STATUS_DEFS.map(d=>`Status: ${d.name}`)]
  ];
  if((sheet.customStats||[]).length) g.push(['Eigene Variablen',sheet.customStats]);
  return g;
}

export function formatBldToken(amtRaw,statRaw){
  const st=String(statRaw||'LP-Max').trim();
  if(/^status\s*:/i.test(st)){
    const stName=st.replace(/^status\s*:\s*/i,'').trim();
    const n=Math.max(1,Math.abs(toInt(amtRaw,1)));
    return n>1?`[Status: ${stName} (${n}×)]`:`[Status: ${stName}]`;
  }
  const skM=st.match(/^(Skalierungs-(?:Vorteil|Nachteil))e?\s*\(([^)]+)\)$/i);
  if(skM){
    const n=Math.max(1,Math.abs(toInt(amtRaw,1)));
    const baseW=skM[1].replace(/e$/i,'');
    const wort=n===1?baseW:`${baseW}e`;
    return `[+${n} ${wort} (${skM[2].trim()})]`;
  }
  const tvM=st.match(/^(Test-(?:Vorteil|Nachteil))e?\s*\(([^)]+)\)$/i);
  if(tvM){
    const n=Math.max(1,Math.abs(toInt(amtRaw,1)));
    const baseW=tvM[1].replace(/e$/i,'');
    const wort=n===1?baseW:`${baseW}e`;
    return `[+${n} ${wort} (${tvM[2].trim()})]`;
  }
  return `[${String(amtRaw||'+1').trim().replace(/^(\d)/,'+$1')} ${st}]`;
}
export function getDynVarGroups(sheet=S){
  const cn=cresName(sheet);
  const ownRes=[`${cn}-Max`,...(sheet.extraSecList||[]).map(x=>`${getExtraSecName(x)}-Max`)];
  return [
    ['Attribute',ATTRS.map(a=>a.k)],
    ['Sekundärwerte',['LP-Max','mLP-Max','LP-Regeneration','mLP-Regeneration','AP-Max','mAP-Max','Ini','BSt','Stufe','Bew']],
    ['Eigene Ressourcen',ownRes]
  ];
}
export function buildDynFormulaSpec(it,M=null,sheet=S,scalingCtx=null){
  const mods=M||calcActiveMods(sheet);
  const v=String(it?.bldDynVar||'WA').trim()||'WA';
  const facRaw=it?.bldDynFactor!==undefined&&it?.bldDynFactor!==null?String(it.bldDynFactor):'/2';
  const fac=facRaw.trim();
  let core=v;
  if(fac){
    if(/^[+\-*/×÷·:]/.test(fac)) core=`${v}${fac}`;
    else if(/^[xX]\s*[0-9.(]/.test(fac)) core=/^[xX]\s+/.test(fac)?`${v} ${fac}`:`${v}${fac}`;
    else if(/^[0-9.]/.test(fac)) core=`${v}*${fac}`;
    else core=`${v} ${fac}`;
  }
  const rnd=['floor','ceil','round'].includes(it?.bldDynRound)?it.bldDynRound:'';
  const expr=rnd?`${rnd}(${core})`:core;
  const token=`{{${expr}}}`;
  const effCtx=scalingCtx!==null?scalingCtx:(it?buildPowerScalingCtx(it,mods,sheet):null);
  const evalRes=evalDynamicFormula(expr,mods,sheet,effCtx?{scalingCtx:effCtx}:{});
  return {varName:v,factor:facRaw,round:rnd,expr,token,evalRes};
}
export function getDynPresetSelectVal(factorRaw){
  const f=String(factorRaw??'').trim();
  return DYN_FACTOR_PRESETS.some(p=>p.v===f)?f:'__custom__';
}
export const SIT_SCOPE_LABELS={
  all:'Alle Proben',
  hit:'Trefferwürfe',
  hit_melee:'Nahkampf-Treffer',
  hit_ranged:'Fernkampf-Treffer',
  defense:'Abwehr/Parieren/Blocken',
  parry:'Parieren',
  block:'Blocken',
  dodge:'Ausweichen'
};
export function getPwBuilderToken(it,sortedSkillsOpt=null,M=null,sheet=S){
  if(!it) return formatBldToken('+1','LP-Max');
  if(it.bldMode==='dyn'){
    const spec=buildDynFormulaSpec(it,M||calcActiveMods(sheet),sheet);
    return spec.evalRes.ok?spec.token:'';
  }
  if(it.bldMode==='formula'){
    const tgt=String(it.bldFormTarget||'lp').trim()||'lp';
    const lbl=getSecFormulaTargetLabel(tgt,sheet);
    const expr=String(it.bldFormExpr||'').replace(/[\[\]]/g,'').trim();
    if(!lbl||!expr) return '';
    const round=['floor','round','ceil'].includes(it.bldFormRound)?it.bldFormRound:'floor';
    const rSuf=round==='ceil'?' (aufrunden)':round==='round'?' (runden)':'';
    return `[Formel ${lbl}${rSuf}: ${expr}]`;
  }
  if(it.bldMode==='armor'){
    const rawAmt=String(it.bldArmorAmt??'+1').trim().replace(/−/g,'-');
    const numVal=parseInt(rawAmt,10);
    if(!Number.isFinite(numVal)||numVal===0) return '';
    const amtStr=numVal>0?`+${numVal}`:`${numVal}`;
    if(it.bldArmorKind==='gmrp') return `[${amtStr} mRP]`;
    if(it.bldArmorAll!==false) return `[${amtStr} gRP]`;
    const zones=(Array.isArray(it.bldArmorZones)?it.bldArmorZones:[]).map(z=>String(z||'').replace(/[\[\]()]/g,'').trim()).filter(Boolean);
    if(!zones.length) return '';
    return `[${amtStr} gRP (${zones.join(', ')})]`;
  }
  if(it.bldMode==='dmg'){
    const rawAmt=String(it.bldDmgAmt??'+1').trim().replace(/−/g,'-');
    const numVal=parseInt(rawAmt,10);
    if(!Number.isFinite(numVal)||numVal===0) return '';
    const amtStr=numVal>0?`+${numVal}`:`${numVal}`;
    const isMent=it.bldDmgPool==='ment';
    const baseLbl=isMent?'Ment. Schaden':'Phys. Schaden';
    const sub=(!isMent&&(it.bldDmgSub==='melee'||it.bldDmgSub==='ranged'))?it.bldDmgSub:'all';
    const subLbl=sub==='melee'?'Nahkampf':sub==='ranged'?'Fernkampf':'';
    const allTypes=it.bldDmgAllTypes!==false;
    const types=allTypes?[]:(Array.isArray(it.bldDmgTypes)?it.bldDmgTypes:[]).map(t=>String(t||'').replace(/[\[\]()]/g,'').trim()).filter(Boolean);
    if(!allTypes&&!types.length) return '';
    const metaParts=[];
    if(subLbl) metaParts.push(subLbl);
    if(types.length) metaParts.push(types.join(', '));
    return metaParts.length?`[${amtStr} ${baseLbl} (${metaParts.join('; ')})]`:`[${amtStr} ${baseLbl}]`;
  }
  if(it.bldMode==='regen'){
    const op=['add','mult','set'].includes(it.bldRegenOp)?it.bldRegenOp:'add';
    const pool=it.bldRegenPool==='mlp'?'mLP-Regeneration':(it.bldRegenPool==='both'?'Regeneration (LP & mLP)':'LP-Regeneration');
    const raw=String(it.bldRegenVal??(op==='mult'?'2':op==='set'?'0':'+1')).trim().replace(/−/g,'-').replace(/,/g,'.');
    if(op==='mult'){
      const f=parseFloat(raw.replace(/^[×x*]\s*/i,''));
      if(!Number.isFinite(f)||f<=0) return '';
      const fStr=String(Math.round(f*100)/100);
      return `[×${fStr} ${pool}]`;
    }
    if(op==='set'){
      const n=parseInt(raw.replace(/^=\s*/,''),10);
      if(!Number.isFinite(n)||n<0) return '';
      return `[=${n} ${pool}]`;
    }
    const n=parseInt(raw,10);
    if(!Number.isFinite(n)||n===0) return '';
    return `[${n>0?`+${n}`:n} ${pool}]`;
  }
  if(it.bldMode==='sit'){
    const lbl=String(it.bldSitLabel||'').replace(/[\[\]()]/g,'').trim();
    if(!lbl) return '';
    const digits=String(it.bldSitCnt??'').replace(/\D/g,'');
    const parsed=digits?parseInt(digits,10):0;
    const n=parsed>=1?parsed:1;
    const wort=it.bldSitKind==='dis'?(n===1?'Nachteil':'Nachteile'):(n===1?'Vorteil':'Vorteile');
    const rawSc=String(it.bldSitScope||'all').trim()||'all';
    if(rawSc==='all') return `[Situativ: +${n} ${wort} (${lbl})]`;
    if(rawSc.startsWith('attr:')){
      const ak=rawSc.slice(5);
      const attr=ATTRS.find(a=>a.k===ak);
      return attr?`[Situativ: +${n} ${wort} (${lbl}) auf ${attr.k}]`:`[Situativ: +${n} ${wort} (${lbl})]`;
    }
    if(rawSc.startsWith('skill:')){
      const sid=rawSc.slice(6);
      const namedSkills=Array.isArray(sortedSkillsOpt)?sortedSkillsOpt:(sheet.skills||[]);
      const sk=namedSkills.find(s=>s&&s.id===sid);
      const skName=sk?String(sk.name||'').trim():'';
      return skName?`[Situativ: +${n} ${wort} (${lbl}) auf ${skName}]`:`[Situativ: +${n} ${wort} (${lbl})]`;
    }
    const scLbl=SIT_SCOPE_LABELS[rawSc];
    return scLbl?`[Situativ: +${n} ${wort} (${lbl}) auf ${scLbl}]`:`[Situativ: +${n} ${wort} (${lbl})]`;
  }
  if(it.bldMode!=='skill') return formatBldToken(it?.bldAmt,it?.bldStat);
  const digits=String(it.bldSkCnt??'').replace(/\D/g,'');
  const parsed=digits?parseInt(digits,10):0;
  const n=parsed>=1?parsed:1;
  const isScale=it.bldSkApplyTo==='scale';
  const baseW=it.bldSkKind==='dis'?(n===1?'Nachteil':'Nachteile'):(n===1?'Vorteil':'Vorteile');
  const wort=isScale?`Skalierungs-${baseW}`:`Test-${baseW}`;
  if(isScale&&String(it.bldSkId||'')==='all_attrs'){
    return `[+${n} ${wort} (Alle Attribute)]`;
  }
  if(String(it.bldSkId||'').startsWith('attr:')){
    const ak=String(it.bldSkId).slice(5);
    const attr=ATTRS.find(a=>a.k===ak);
    return attr?`[+${n} ${wort} (${attr.k})]`: '';
  }
  if(isScale){
    const attr=ATTRS[0];
    return attr?`[+${n} ${wort} (${attr.k})]`: '';
  }
  const hasPreSorted=Array.isArray(sortedSkillsOpt);
  const namedSkills=hasPreSorted?sortedSkillsOpt:(sheet.skills||[]).filter(s=>s&&String(s.name||'').trim());
  if(!namedSkills.length){
    const attr=ATTRS[0];
    return attr?`[+${n} ${wort} (${attr.k})]`: '';
  }
  let sk=it.bldSkId?namedSkills.find(s=>s.id===it.bldSkId):null;
  if(!sk){
    sk=hasPreSorted?namedSkills[0]:[...namedSkills].sort((a,b)=>String(a.name).trim().localeCompare(String(b.name).trim(),'de'))[0];
  }
  if(!sk) return '';
  const skName=String(sk.name).trim();
  return `[+${n} ${wort} (${skName})]`;
}
export function resolveStatusDefByName(rawName){
  const cl=String(rawName||'').trim().toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue');
  return STATUS_DEFS.find(d=>d.k===cl||d.name.toLowerCase()===String(rawName||'').trim().toLowerCase()||d.name.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue')===cl)||null;
}
export const RE_DYN_FORMULA=/\{\{([^{}]*)\}\}/g;
export const maskDynFormulas=s=>String(s??'').replace(RE_DYN_FORMULA,m=>' '.repeat(m.length));
export function decodeDynEntities(s){
  return String(s??'')
    .replace(/&nbsp;|&#160;/gi,' ')
    .replace(/&times;|&#215;/gi,'×')
    .replace(/&divide;|&#247;/gi,'/')
    .replace(/&minus;|&#8722;|[−–]/g,'-')
    .replace(/&amp;/gi,'&')
    .replace(/&lt;/gi,'<')
    .replace(/&gt;/gi,'>')
    .replace(/&quot;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'");
}
export function getPrimaryMoveBew(M=null,sheet=S){
  const mods=M||calcActiveMods(sheet);
  const mv0=sheet.movements?.[0];
  const bstDelta=getEffBst(mods,sheet)-getBstAuto(sheet);
  const autoBew=Math.max(0,toFlt(mv0?.base,5)+(mods.moveBase||0)+bstDelta);
  const hasOvr=mv0&&mv0.ovr!==undefined&&mv0.ovr!==null&&String(mv0.ovr).trim()!=='';
  return hasOvr?Math.max(0,toFlt(mv0.ovr,autoBew)):autoBew;
}
export function formatScalingSummary(scalingUsed){
  const list=(Array.isArray(scalingUsed)?scalingUsed:[]).filter(s=>s&&(s.bonus!==0||s.adv>0||s.dis>0));
  if(!list.length) return '';
  return list.map(s=>{
    const parts=[];
    if(s.adv>0) parts.push(`+${s.adv} Skal.-Vort.`);
    if(s.dis>0) parts.push(`+${s.dis} Skal.-Nacht.`);
    const clampTxt=s.clamped?` (gedeckelt auf ${fmtSign(s.net)})`:'';
    const srcTxt=(s.src||[]).map(x=>`${x.srcName} (${x.kind==='dis'?`+${x.val}N`:`+${x.val}V`})`).join(', ');
    return `${s.attrKey}: Basis ${s.baseVal} ${s.bonus?`${fmtSign(s.bonus)} → `:''}eff. ${s.effVal} [${parts.join(', ')}${clampTxt}${srcTxt?`: ${srcTxt}`:''}]`;
  }).join('\n');
}
export function getScalingAdvForAttr(attrKey,M=null,sheet=S,ctx={}){
  const target=sheet||S;
  const mods=M||calcActiveMods(target);
  const ak=String(attrKey||'').trim().toUpperCase();
  const baseVal=getAttrTot(ak,mods,target);
  const list=Array.isArray(mods.scaleAdvDis)?mods.scaleAdvDis:[];
  let adv=0, dis=0;
  const src=[];
  list.forEach(e=>{
    if(!e||!e.val) return;
    const match=e.scope==='all'||(Array.isArray(e.attrKeys)?e.attrKeys.includes(ak):e.attrKey===ak);
    if(!match) return;
    if(e.kind==='dis') dis+=e.val;
    else adv+=e.val;
    src.push(e);
  });
  if(!ctx?.prepPaused&&ctx?.includePreparation!==false){
    const prepHit=findMatchingPreparation({
      attrKey:ak,
      sk:ctx?.sk||null,
      powerItem:ctx?.powerItem||null,
      powerId:ctx?.powerId||'',
      powerName:ctx?.powerName||'',
      includeActionPreparation:Boolean(ctx?.includeActionPreparation)
    },target);
    if(prepHit){
      const defN=prepHit.prep?.kind==='skill'?2:(prepHit.prep?.kind==='attr'?1:(prepHit.prep?.actionTier==='basisaktion'?1:2));
      const prepN=Math.max(0,Math.min(10,toInt(prepHit.prep?.n,defN)));
      if(prepN>0){
        adv+=prepN;
        src.push({
          val:prepN,
          kind:'adv',
          scope:'prep',
          attrKey:ak,
          label:prepHit.label,
          srcName:`Vorbereitet (${prepHit.label})`,
          srcKind:'Vorbereitung',
          prepId:prepHit.prep?.id||''
        });
      }
    }
  }
  const rawNet=adv-dis;
  const net=Math.max(-5,Math.min(5,rawNet));
  const bonus=calcAdvNetBonus(net);
  const effVal=Math.max(0,baseVal+bonus);
  return {attrKey:ak,baseVal,effVal,adv,dis,rawNet,net,bonus,src,clamped:Math.abs(rawNet)>5};
}
export function buildPowerScalingCtx(it,M=null,sheet=S,opts={}){
  if(!it) return null;
  const mods=M||calcActiveMods(sheet);
  const ar=it?.actionRoll?.enabled?normActionRoll(it.actionRoll):null;
  const sk=ar?resolvePowerActionSkill(ar,sheet):null;
  const attrKey=ar?(ATTRS.some(a=>a.k===ar.attrKey)?ar.attrKey:(sk&&ATTRS.some(a=>a.k===sk.linkedAttr)?sk.linkedAttr:'')):'';
  return {
    powerItem:it,
    powerId:String(it.id||''),
    powerName:String(it.name||'').trim(),
    sk,
    attrKey,
    includeActionPreparation:false,
    prepPaused:Boolean(opts?.prepPaused)
  };
}
let _eqFormulaEvalDepth=0;
const _secFormulaEvalStack=new Set();
export function getDynamicVarEntries(M=null,sheet=S,opts={}){
  const mods=M||calcActiveMods(sheet);
  const skipArmor=Boolean(opts?.skipArmorVars)||_eqFormulaEvalDepth>0;
  const ignoreScaling=Boolean(opts?.ignoreScaling);
  const useBaseAttrs=Boolean(opts?.useBaseAttrs);
  const scalingCtx=opts?.scalingCtx||null;
  const skipSec=new Set(_secFormulaEvalStack);
  if(opts?.skipSecKeys){
    if(opts.skipSecKeys instanceof Set) opts.skipSecKeys.forEach(k=>skipSec.add(k));
    else if(Array.isArray(opts.skipSecKeys)) opts.skipSecKeys.forEach(k=>skipSec.add(k));
  }
  const entries=[], seen=new Set();
  const addVar=(name,val,scaling=null)=>{
    const k=String(name||'').trim();
    if(!k) return;
    const low=k.toLowerCase();
    if(seen.has(low)) return;
    seen.add(low);
    entries.push({name:k,low,val:Number.isFinite(val)?val:0,scaling});
  };
  ATTRS.forEach(a=>{
    if(useBaseAttrs){
      addVar(a.k,getAttrBase(a.k,sheet),null);
    }else if(ignoreScaling){
      addVar(a.k,getAttrTot(a.k,mods,sheet),null);
    }else{
      const sc=getScalingAdvForAttr(a.k,mods,sheet,scalingCtx||{});
      addVar(a.k,sc.effVal,sc);
    }
  });
  const secOk=(sk)=>{
    if(skipSec.has(sk)) return false;
    if(skipSec.size>0){
      const chk=resolveSecFormula(sk,useBaseAttrs?null:mods,sheet,{useBaseAttrs});
      if(chk&&!chk.ok) return false;
    }
    return true;
  };
  if(secOk('lp')){
    const lpV=useBaseAttrs?getLpBase(sheet):getLpMax(mods,sheet);
    addVar('LP-Max',lpV);
    addVar('LP',lpV);
  }
  if(secOk('mlp')){
    const mlpV=useBaseAttrs?getMlpBase(sheet):getMlpMax(mods,sheet);
    addVar('mLP-Max',mlpV);
    addVar('mLP',mlpV);
  }
  if(secOk('ap')){
    const apV=useBaseAttrs?getApBase(sheet):getApMax(mods,sheet);
    addVar('AP-Max',apV);
    addVar('AP',apV);
  }
  if(secOk('map')){
    const mapV=useBaseAttrs?getMapBase(sheet):getMapMax(mods,sheet);
    addVar('mAP-Max',mapV);
    addVar('mAP',mapV);
  }
  if(secOk('ini')){
    const iniV=useBaseAttrs?getIniBase(sheet):getIniTot(mods,sheet);
    addVar('Ini',iniV);
    addVar('Initiative',iniV);
  }
  addVar('BSt',getEffBst(mods,sheet));
  addVar('Stufe',toInt(sheet.progression?.level,1));
  addVar('Level',toInt(sheet.progression?.level,1));
  addVar('Basis-Bewegung',getPrimaryMoveBew(mods,sheet));
  addVar('Bewegung',getPrimaryMoveBew(mods,sheet));
  addVar('Bew',getPrimaryMoveBew(mods,sheet));
  addVar('LP-Regeneration',getLpRegen(mods,sheet));
  addVar('LP-Regen',getLpRegen(mods,sheet));
  addVar('LP-Reg',getLpRegen(mods,sheet));
  addVar('Regeneration',getLpRegen(mods,sheet));
  addVar('Regen',getLpRegen(mods,sheet));
  addVar('mLP-Regeneration',getMlpRegen(mods,sheet));
  addVar('mLP-Regen',getMlpRegen(mods,sheet));
  addVar('mLP-Reg',getMlpRegen(mods,sheet));
  addVar('mRegeneration',getMlpRegen(mods,sheet));
  addVar('mRegen',getMlpRegen(mods,sheet));
  addVar('LP-Akt',toInt(sheet.secondary?.lpCurrent,0));
  addVar('mLP-Akt',toInt(sheet.secondary?.mlpCurrent,0));
  addVar('AP-Akt',toInt(sheet.secondary?.apCurrent,0));
  addVar('mAP-Akt',toInt(sheet.secondary?.mapCurrent,0));
  addVar('Rüstungsschutz',mods.armor||0);
  if(!skipArmor){
    const mRsTot=getMentalArmorSummary(mods,sheet).total;
    addVar('Mentale Rüstungspunkte',mRsTot);
    addVar('Mentaler Rüstungsschutz',mRsTot);
    addVar('Mentale Rüstung',mRsTot);
    addVar('mRP',mRsTot);
    addVar('mRS',mRsTot);
  }
  if(secOk('cres')){
    const cn=cresName(sheet), cnMax=useBaseAttrs?getCresBase(sheet):getCresMax(mods,sheet);
    addVar(`${cn}-Max`,cnMax);
    addVar(cn,cnMax);
  }
  (sheet.extraSecList||[]).forEach(ex=>{
    if(!secOk('ex_'+ex.id)) return;
    const nm=getExtraSecName(ex), mx=useBaseAttrs?getExtraSecBase(ex,sheet):getExtraSecMax(ex,mods,sheet);
    addVar(`${nm}-Max`,mx);
    addVar(nm,mx);
  });
  if(opts?.extraVars&&typeof opts.extraVars==='object'){
    Object.entries(opts.extraVars).forEach(([vk,vv])=>{
      const numV=Number(vv);
      if(Number.isFinite(numV)) addVar(vk,numV);
    });
  }
  entries.sort((a,b)=>b.low.length-a.low.length);
  return entries;
}
export function evalDynamicFormula(expr,M=null,sheet=S,opts={}){
  const mods=M||calcActiveMods(sheet);
  const rawExpr=decodeDynEntities(expr).replace(/\s+/g,' ').trim();
  const fail=err=>({ok:false,value:null,formatted:'',breakdown:'',rawExpr,error:err||'Ungültige Formel',scalingUsed:[],hasScalingMod:false,scalingSummary:''});
  if(!rawExpr) return fail('Leere Formel');
  if(rawExpr.length>240) return fail('Formel zu lang');
  const vars=getDynamicVarEntries(mods,sheet,opts);
  const usedScalingMap=new Map();
  const hasXVar=vars.some(v=>v.low==='x');
  const lowSrc=rawExpr.toLowerCase();
  const tokens=[];
  let i=0;
  const prevType=()=>tokens.length?tokens[tokens.length-1].t:'';
  const prevIsVal=()=>['num','var','rparen'].includes(prevType());
  const startsWithKnownTerm=pos=>{
    const rest=lowSrc.slice(pos);
    if(!rest) return false;
    for(const fn of DYN_FUNC_NAMES){
      if(rest.startsWith(fn)){
        const after=rest.slice(fn.length);
        if(/^\s*\(/.test(after)) return true;
      }
    }
    for(const v of vars){
      if(rest.startsWith(v.low)){
        const ch=rest[v.low.length]||'';
        if(!isDynWordChar(ch)||((ch==='x'||ch==='X')&&/^[0-9(]/.test(rest.slice(v.low.length+1)))) return true;
      }
    }
    return false;
  };
  while(i<rawExpr.length){
    const ch=rawExpr[i];
    if(/\s/.test(ch)){i++;continue;}
    if(ch==='('){tokens.push({t:'lparen'});i++;continue;}
    if(ch===')'){tokens.push({t:'rparen'});i++;continue;}
    if(ch===';'){tokens.push({t:'sep'});i++;continue;}
    if(ch===','){tokens.push({t:'comma'});i++;continue;}
    if(ch==='+'){tokens.push({t:'op',op:'+'});i++;continue;}
    if(ch==='-'){tokens.push({t:'op',op:'-'});i++;continue;}
    if(ch==='*'||ch==='×'||ch==='·'){tokens.push({t:'op',op:'*'});i++;continue;}
    if(ch==='/'||ch===':'||ch==='÷'){tokens.push({t:'op',op:'/'});i++;continue;}
    if(/[0-9]/.test(ch)||(ch==='.'&&/[0-9]/.test(rawExpr[i+1]||''))){
      const start=i;
      while(i<rawExpr.length&&/[0-9]/.test(rawExpr[i])) i++;
      let splitPair=null;
      if(rawExpr[i]==='.'&&/[0-9]/.test(rawExpr[i+1]||'')){
        i++;
        while(i<rawExpr.length&&/[0-9]/.test(rawExpr[i])) i++;
      }else if(rawExpr[i]===','&&/[0-9]/.test(rawExpr[i+1]||'')){
        const leftPart=rawExpr.slice(start,i);
        const cPos=i;
        i++;
        while(i<rawExpr.length&&/[0-9]/.test(rawExpr[i])) i++;
        const rightPart=rawExpr.slice(cPos+1,i);
        splitPair=[Number(leftPart),Number(rightPart)];
      }
      const rawNum=rawExpr.slice(start,i);
      const numVal=Number(rawNum.replace(',','.'));
      if(!Number.isFinite(numVal)) return fail(`Ungültige Zahl „${rawNum}“`);
      tokens.push({t:'num',val:numVal,raw:rawNum,splitPair});
      continue;
    }
    if((ch==='x'||ch==='X')&&prevIsVal()){
      const nxt=rawExpr[i+1]||'';
      const afterSkip=rawExpr.slice(i+1).trimStart();
      const followedByOperand=/^[0-9(]/.test(afterSkip)||startsWithKnownTerm(rawExpr.length-afterSkip.length);
      if(followedByOperand&&(!isDynWordChar(nxt)||/[0-9(]/.test(nxt)||((prevType()==='num'||prevType()==='rparen')&&startsWithKnownTerm(i+1)))){
        tokens.push({t:'op',op:'*'});
        i++;
        continue;
      }else if(hasXVar&&!isDynWordChar(nxt)){
        tokens.push({t:'op',op:'*'});
        const xv=vars.find(v=>v.low==='x');
        if(xv.scaling&&!usedScalingMap.has(xv.scaling.attrKey)) usedScalingMap.set(xv.scaling.attrKey,xv.scaling);
        tokens.push({t:'var',name:xv.name,val:xv.val,raw:ch});
        i++;
        continue;
      }
    }
    let matchedFn='';
    for(const fn of DYN_FUNC_NAMES){
      if(lowSrc.startsWith(fn,i)){
        const afterPos=i+fn.length;
        const afterCh=rawExpr[afterPos]||'';
        if(!isDynWordChar(afterCh)&&/^\s*\(/.test(rawExpr.slice(afterPos))){
          matchedFn=fn;
          break;
        }
      }
    }
    if(matchedFn){
      tokens.push({t:'func',name:matchedFn,raw:rawExpr.slice(i,i+matchedFn.length)});
      i+=matchedFn.length;
      continue;
    }
    let matchedVar=null;
    for(const v of vars){
      if(lowSrc.startsWith(v.low,i)){
        const afterPos=i+v.low.length;
        const afterCh=rawExpr[afterPos]||'';
        const okBoundary=!isDynWordChar(afterCh)||((afterCh==='x'||afterCh==='X')&&/^[0-9(]/.test(rawExpr.slice(afterPos+1)));
        if(okBoundary){
          matchedVar=v;
          break;
        }
      }
    }
    if(matchedVar){
      if(matchedVar.scaling&&!usedScalingMap.has(matchedVar.scaling.attrKey)){
        usedScalingMap.set(matchedVar.scaling.attrKey,matchedVar.scaling);
      }
      tokens.push({t:'var',name:matchedVar.name,val:matchedVar.val,raw:rawExpr.slice(i,i+matchedVar.low.length)});
      i+=matchedVar.low.length;
      continue;
    }
    const unkM=rawExpr.slice(i).match(/^[a-zA-ZäöüÄÖÜß_][a-zA-Z0-9äöüÄÖÜß_-]*/);
    if(unkM) return fail(`Unbekannte Variable „${unkM[0]}“`);
    return fail(`Unerwartetes Zeichen „${ch}“`);
  }
  if(!tokens.length) return fail('Leere Formel');
  let pos=0, depth=0, hasOpOrFn=false;
  const peek=()=>tokens[pos]||null;
  const next=()=>tokens[pos++]||null;
  const parseExpr=()=>{
    let left=parseTerm();
    if(!left.ok) return left;
    while(peek()&&peek().t==='op'&&(peek().op==='+'||peek().op==='-')){
      const op=next().op;
      hasOpOrFn=true;
      const right=parseTerm();
      if(!right.ok) return right;
      left={ok:true,val:op==='+'?(left.val+right.val):(left.val-right.val),txt:`${left.txt} ${op} ${right.txt}`};
    }
    return left;
  };
  const parseTerm=()=>{
    let left=parseUnary();
    if(!left.ok) return left;
    while(peek()&&peek().t==='op'&&(peek().op==='*'||peek().op==='/')){
      const op=next().op;
      hasOpOrFn=true;
      const right=parseUnary();
      if(!right.ok) return right;
      if(op==='/'&&right.val===0) return fail('Division durch 0');
      left={ok:true,val:op==='*'?(left.val*right.val):(left.val/right.val),txt:`${left.txt} ${op} ${right.txt}`};
    }
    return left;
  };
  const parseUnary=()=>{
    if(peek()&&peek().t==='op'&&(peek().op==='+'||peek().op==='-')){
      const op=next().op;
      hasOpOrFn=true;
      const inner=parseUnary();
      if(!inner.ok) return inner;
      return {ok:true,val:op==='-'?-inner.val:inner.val,txt:op==='-'?`-${inner.txt}`:inner.txt};
    }
    return parsePrimary();
  };
  const parsePrimary=()=>{
    if(++depth>64) return fail('Zu tief verschachtelt');
    try{
      const tk=peek();
      if(!tk) return fail('Unerwartetes Formelende');
      if(tk.t==='num'){
        next();
        return {ok:true,val:tk.val,txt:fmtN(tk.val),singleNumTok:tk};
      }
      if(tk.t==='var'){
        next();
        return {ok:true,val:tk.val,txt:fmtN(tk.val),singleVarName:tk.name};
      }
      if(tk.t==='lparen'){
        next();
        const inner=parseExpr();
        if(!inner.ok) return inner;
        if(!peek()||peek().t!=='rparen') return fail('Schließende Klammer „)“ fehlt');
        next();
        return {ok:true,val:inner.val,txt:`(${inner.txt})`};
      }
      if(tk.t==='func'){
        const fnTok=next();
        const def=DYN_FUNCS[fnTok.name];
        if(!peek()||peek().t!=='lparen') return fail(`„(“ nach ${fnTok.raw} erwartet`);
        next();
        hasOpOrFn=true;
        const args=[];
        if(peek()&&peek().t!=='rparen'){
          while(true){
            const a=parseExpr();
            if(!a.ok) return a;
            args.push(a);
            if(peek()&&(peek().t==='comma'||peek().t==='sep')){
              next();
              continue;
            }
            break;
          }
        }
        if(!peek()||peek().t!=='rparen') return fail(`Schließende Klammer „)“ für ${fnTok.raw}(...) fehlt`);
        next();
        let effArgs=args;
        if(def.arity<0&&effArgs.length===1&&effArgs[0].singleNumTok&&Array.isArray(effArgs[0].singleNumTok.splitPair)){
          const [aVal,bVal]=effArgs[0].singleNumTok.splitPair;
          effArgs=[{ok:true,val:aVal,txt:fmtN(aVal)},{ok:true,val:bVal,txt:fmtN(bVal)}];
        }
        if(def.arity>0&&effArgs.length!==def.arity) return fail(`${fnTok.raw}(...) erwartet ${def.arity} Argument`);
        if(def.arity<0&&effArgs.length<Math.abs(def.arity)) return fail(`${fnTok.raw}(...) erwartet mindestens ${Math.abs(def.arity)} Argumente`);
        const v=def.fn(effArgs.map(a=>a.val));
        return {ok:true,val:v,txt:`${fnTok.raw}(${effArgs.map(a=>a.txt).join(', ')})`};
      }
      return fail('Ungültige Formelsyntax');
    }finally{depth--;}
  };
  const res=parseExpr();
  if(!res.ok) return res;
  if(pos<tokens.length) return fail('Unerwarteter Rest in Formel');
  if(!Number.isFinite(res.val)) return fail('Ungültiges Rechenergebnis');
  const cleanVal=(Object.is(res.val,-0)||Math.abs(res.val)<1e-12)?0:res.val;
  const formatted=fmtN(cleanVal);
  const scalingUsed=Array.from(usedScalingMap.values()).filter(s=>s&&(s.bonus!==0||s.adv>0||s.dis>0));
  const hasScalingMod=scalingUsed.some(s=>s.bonus!==0);
  const scalingSummary=formatScalingSummary(scalingUsed);
  const breakdown=(!hasOpOrFn&&res.singleVarName)?`${res.singleVarName} = ${formatted}`:`${res.txt} = ${formatted}`;
  return {ok:true,value:cleanVal,formatted,breakdown,rawExpr,scalingUsed,hasScalingMod,scalingSummary};
}
export function evalEqStatVal(rawVal,M=null,sheet=S,opts={}){
  const raw=String(rawVal??'').trim();
  const clampVal=v=>{
    let out=v;
    if(opts.clampMin!==undefined&&out<opts.clampMin) out=opts.clampMin;
    if(opts.clampMax!==undefined&&out>opts.clampMax) out=opts.clampMax;
    return out;
  };
  if(!raw||raw==='-'||raw==='−'){
    return {val:0,ok:true,isFormula:false,isDash:raw==='-'||raw==='−',raw,expr:'',formatted:raw==='-'?'-':'0',breakdown:'',error:'',hasScalingMod:false,scalingSummary:'',scalingUsed:[]};
  }
  if(/^[+-]?\d+$/.test(raw)){
    const v=clampVal(parseInt(raw,10));
    return {val:v,ok:true,isFormula:false,isDash:false,raw,expr:'',formatted:String(v),breakdown:'',error:'',hasScalingMod:false,scalingSummary:'',scalingUsed:[]};
  }
  const inner=raw.startsWith('{{')&&raw.endsWith('}}')?raw.slice(2,-2).trim():raw;
  _eqFormulaEvalDepth++;
  let res;
  try{
    res=evalDynamicFormula(inner,M,sheet,{skipArmorVars:true,scalingCtx:opts.scalingCtx||null,ignoreScaling:Boolean(opts.ignoreScaling)});
  }finally{
    _eqFormulaEvalDepth=Math.max(0,_eqFormulaEvalDepth-1);
  }
  if(res.ok){
    const rounded=clampVal(Math.round(res.value));
    return {val:rounded,ok:true,isFormula:true,isDash:false,raw,expr:res.rawExpr,formatted:String(rounded),rawFormatted:res.formatted,breakdown:res.breakdown,error:'',hasScalingMod:Boolean(res.hasScalingMod),scalingSummary:res.scalingSummary||'',scalingUsed:res.scalingUsed||[]};
  }
  return {val:0,ok:false,isFormula:true,isDash:false,raw,expr:inner,formatted:'0',breakdown:res.error||'Ungültige Formel',error:res.error||'Ungültige Formel',hasScalingMod:false,scalingSummary:'',scalingUsed:[]};
}
export function buildEqDynFormulaSpec(varName,factorRaw,roundMode,M=null,sheet=S){
  const v=String(varName||'WK').trim()||'WK';
  const fac=String(factorRaw??'/10').trim();
  let core=v;
  if(fac){
    if(/^[+\-*/×÷·:]/.test(fac)) core=`${v}${fac}`;
    else if(/^[xX]\s*[0-9.(]/.test(fac)) core=/^[xX]\s+/.test(fac)?`${v} ${fac}`:`${v}${fac}`;
    else if(/^[0-9.]/.test(fac)) core=`${v}*${fac}`;
    else core=`${v} ${fac}`;
  }
  const rnd=['floor','ceil','round'].includes(roundMode)?roundMode:'';
  const expr=rnd?`${rnd}(${core})`:core;
  const evalRes=evalEqStatVal(expr,M,sheet);
  return {varName:v,factor:factorRaw??'',round:rnd,expr,evalRes};
}
export function fmtEvalCustomValSummarySuffix(arr,M=null,sheet=S){
  return (Array.isArray(arr)?arr:[]).map(cv=>{
    if(!cv||typeof cv!=='object') return '';
    const lbl=String(cv.label||'').trim();
    if(!lbl) return '';
    const ev=evalEqStatVal(cv.val,M,sheet);
    if(!ev.isFormula&&(!ev.val||ev.isDash)) return '';
    if(ev.isFormula&&ev.ok) return ` • ${esc(lbl)} ${esc(ev.formatted)} 🧮`;
    if(ev.isFormula&&!ev.ok) return ` • ${esc(lbl)} ⚠`;
    return ` • ${esc(lbl)} ${esc(ev.formatted)}`;
  }).join('');
}
export function extractDynamicFormulas(text){
  const plain=stripHtml(text), out=[];
  RE_DYN_FORMULA.lastIndex=0;
  let m;
  while((m=RE_DYN_FORMULA.exec(plain))!==null){
    out.push({raw:m[0],expr:m[1]});
  }
  return out;
}
export const RE_HTML_OR_DYN=/(<[^>]*>)|(\{\{[^{}]*\}\})/g;
export function renderDynamicRtfHtml(rawHtml,M=null,sheet=S,scalingCtx=null){
  const mods=M||calcActiveMods(sheet);
  const html=toRtfHtml(rawHtml);
  if(!html||!html.includes('{{')) return html;
  return html.replace(RE_HTML_OR_DYN,(match,tag,formulaTok)=>{
    if(tag) return tag;
    const inner=formulaTok.slice(2,-2);
    const res=evalDynamicFormula(inner,mods,sheet,{scalingCtx});
    if(res.ok){
      const tip=`Formel: ${res.rawExpr}\nRechnung: ${res.breakdown}${res.scalingSummary?`\nSkalierung:\n${res.scalingSummary}`:''}`;
      const cls=res.hasScalingMod?'dyn-val-pill is-scaled tabular font-extrabold':'dyn-val-pill tabular font-extrabold';
      const dot=res.hasScalingMod?'<span class="dyn-scale-dot" aria-hidden="true">*</span>':'';
      return `<span class="${cls}" data-tip="${esc(tip).replace(/\n/g,'&#10;')}">${esc(res.formatted)}${dot}</span>`;
    }
    const tip=`Ungültige Formel: ${res.rawExpr||formulaTok}\nFehler: ${res.error||'Syntaxfehler'}`;
    return `<span class="dyn-val-pill dyn-val-err" data-tip="${esc(tip).replace(/\n/g,'&#10;')}">⚠ ${esc(formulaTok)}</span>`;
  });
}
export const RE_STATUS_TOK=/\[(?:([+-]?\d+)\s*(?:x|×)?\s+)?status\s*:\s*([a-zA-ZäöüÄÖÜß]+)(?:\s*(?:\(\s*(\d+)\s*(?:x|×)?\s*\)|(\d+)\s*(?:x|×)?))?\s*\]/gi;
export function parseStatusTokens(text){
  const plain=maskDynFormulas(stripHtml(text)), out=[];
  RE_STATUS_TOK.lastIndex=0;
  let m;
  while((m=RE_STATUS_TOK.exec(plain))!==null){
    const def=resolveStatusDefByName(m[2]);
    if(!def) continue;
    const stCnt=Math.max(1,Math.abs(toInt(m[3]||m[4]||m[1],1)));
    out.push({raw:m[0],statusKey:def.k,statusName:def.name,stacks:stCnt,idx:m.index,len:m[0].length,chipType:'status'});
  }
  return out;
}
export const RE_EFF_BRACKET=/\[([+-]?\d+)\s+([^\]]+)\]/g;
export const RE_CRIT_NAT=/kritische[n]?\s+ziffer(?:\s*\(([^)]+)\)|\s+(?:bei|für|auf|mit)\s+(trefferw(?:ü|ue)rfe?n?|trefferwurf|angriffe?n?|alle[n]?\s+tests?|alle[n]?\s+proben?))?[^.!;\n\]]*?(?:um\s+([+-]?\d+|\bein\w*\b|\bzwei\b|\bdrei\b|\bvier\b|\bfünf\b)\s*(?:erh[öo]ht|gesteigert|verbessert)|([+-]\d+))/gi;
export function parseEffectTokens(text,sheet=S){
  const plain=maskDynFormulas(stripHtml(text)), out=[], used=[];
  RE_EFF_BRACKET.lastIndex=0; let m;
  while((m=RE_EFF_BRACKET.exec(plain))!==null){
    used.push([m.index,m.index+m[0].length]);
    if(/^(?:(?:test|skalierungs?|skal\.?)[-\s]*)?(?:vorteil|nachteil)|status\s*:/i.test(m[2].trim())) continue;
    out.push({raw:m[0],val:parseInt(m[1],10),name:m[2].trim(),idx:m.index,len:m[0].length});
  }
  const cn=cresName(sheet), exKnown=(sheet.extraSecList||[]).flatMap(x=>[`${getExtraSecName(x)}-Max`,getExtraSecName(x)]), known=['Alle Attribute','LP-Max','mLP-Max','LP-Regeneration','mLP-Regeneration','Regeneration (LP & mLP)','Alle Regenerationsraten','Regenerationsrate','LP-Reg','mLP-Reg','AP-Max','mAP-Max',`${cn}-Max`,cn,...exKnown,'SP-Mod','SP','Alle Verwundungsstufen','Verwundungsstufen','Alle Verwundungsschwellen','Verwundungsschwellen','Verwundung (leicht)','Verwundung (mittel)','Verwundung (schwer)','Alle Traumastufen','Traumastufen','Alle Traumaschwellen','Traumaschwellen','Trauma (leicht)','Trauma (mittel)','Trauma (schwer)','Basis-Bewegung','Mentale Rüstungspunkte','Mentaler Rüstungsschutz','Mentale Rüstung','Generelle Rüstungspunkte','Rüstungsschutz','gmRP','mRP','mRS','gRP','Testschwelle','Kritische Ziffer (Trefferwürfe)','Kritische Ziffer (Alle Tests)','Kritische Ziffer (Alle Proben)','Kritische Ziffer','Initiative','Ini','BSt','mLP','mAP','LP','AP','ST','KO','PR','GW','WA','IN','AU','WK',...(sheet.customStats||[])].filter(Boolean).sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const reP=new RegExp(`([+-]\\d+)\\s+(${known.join('|')})(?![a-zA-ZäöüÄÖÜß])`,'gi');
  while((m=reP.exec(plain))!==null){
    const s=m.index, e=s+m[0].length;
    if(!used.some(([u1,u2])=>s<u2&&e>u1)){
      used.push([s,e]);
      out.push({raw:m[0],val:parseInt(m[1],10),name:m[2].trim(),idx:s,len:m[0].length});
    }
  }
  RE_CRIT_NAT.lastIndex=0;
  while((m=RE_CRIT_NAT.exec(plain))!==null){
    const s=m.index, e=s+m[0].length;
    if(used.some(([u1,u2])=>s<u2&&e>u1)) continue;
    const rawScope=String(m[1]||m[2]||'').toLowerCase();
    const isHit=/treffer|angriff|attacke/.test(rawScope);
    const cv=parseAdvNumVal(m[3]||m[4]);
    if(cv){
      used.push([s,e]);
      out.push({raw:m[0].trim(),val:cv,name:isHit?'Kritische Ziffer (Trefferwürfe)':'Kritische Ziffer (Alle Tests)',idx:s,len:m[0].length});
    }
  }
  return out.sort((a,b)=>a.idx-b.idx);
}
export const escReStr=s=>String(s||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export const ADV_STOP_WORDS=new Set(['ziel','ziele','zielen','gegner','gegnern','feind','feinde','feinden','treffer','schaden','nacht','tag','dunkelheit','dunkeln','licht','kampf','distanz','reichweite','deckung','boden','wasser','feuer','sturm','runde','zug','aktion','aktionen','effekt','effekte']);
export function parseAdvNumVal(s){
  const t=String(s||'').trim().toLowerCase();
  if(t==='ein'||t==='einen'||t==='einem'||t==='einer') return 1;
  if(t==='zwei') return 2;
  if(t==='drei') return 3;
  if(t==='vier') return 4;
  if(t==='fünf'||t==='fuenf') return 5;
  const n=parseInt(t,10);
  return Number.isNaN(n)?0:n;
}
export const RE_SCOPE={
  allParen:/^alle(?:\s+(?:proben?|w(?:ü|ue)rfe?n?|tests?|aktionen?))?$/i,
  all:/^(?:(?:alle[nrsm]?|jede[nrsm]?|sämtliche[nrsm]?)\s+(?:proben?|w(?:ü|ue)rfe?n?|wurf|tests?)|proben?\s+aller\s+art)(?![a-zA-ZäöüÄÖÜß])/i,
  pfx:/^(?:(?:alle[nrsm]?|deine[nrsm]?|eigene[nrsm]?|jede[nrsm]?|einen|einem|einer|eine|ein|der|die|das|dem|den)\s+)?(?:(?:proben?|tests?|w(?:ü|ue)rfe?n?|wurf|versuche?n?)\s+(?:auf|mit|in|im|für|bei|beim)\s+)?/i,
  defense:/^(?:abwehr\s*(?:\/|,|\s+und\s+|\s+oder\s+)\s*(?:parade|parieren)\s*(?:\/|,|\s+und\s+|\s+oder\s+)\s*block(?:en)?(?:\s*(?:\/|,|\s+und\s+|\s+oder\s+)\s*ausweichen)?|abwehr(?:versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?)?|verteidigungs?(?:versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?)?)(?![a-zA-ZäöüÄÖÜß])/i,
  parryBlock:/^(?:(?:parade|parieren)(?:-?\s*(?:\/|,|\s+und\s+|\s+oder\s+)\s*block(?:en)?(?:tests?|versuche?n?|proben?|w(?:ü|ue)rfe?n?)?))(?![a-zA-ZäöüÄÖÜß])/i,
  parry:/^(?:parade(?:n|versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?)?|parieren(?:s|versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?)?)(?![a-zA-ZäöüÄÖÜß])/i,
  block:/^(?:block(?:en)?(?:versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?)?|schildblock)(?![a-zA-ZäöüÄÖÜß])/i,
  dodge:/^(?:ausweichen(?:s)?|ausweich(?:versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?|manöver|manoever)?)(?![a-zA-ZäöüÄÖÜß])/i,
  hitMelee:/^(?:nahkampf[-\s]*trefferw(?:ü|ue)rfe?n?|nahkampf[-\s]*angriffe?n?|trefferw(?:ü|ue)rfe?n?\s+im\s+nahkampf)(?![a-zA-ZäöüÄÖÜß])/i,
  hitRanged:/^(?:fernkampf[-\s]*trefferw(?:ü|ue)rfe?n?|fernkampf[-\s]*angriffe?n?|trefferw(?:ü|ue)rfe?n?\s+im\s+fernkampf)(?![a-zA-ZäöüÄÖÜß])/i,
  hit:/^(?:trefferw(?:ü|ue)rfe?n?|trefferwurf|trefferproben?|treffertests?|angriffsw(?:ü|ue)rfe?n?|angriffswurf|angriffsproben?|angrifftests?|angriffe?n?|attacken?)(?![a-zA-ZäöüÄÖÜß])/i,
  hop:/^[^.,;!\n\r()\]]{1,26}?\s+(auf|mit|beim)\s+/i,
  dyn:/^([A-ZÄÖÜ][a-zäöüßA-ZÄÖÜ0-9_-]{1,28}(?:\s+(?:[A-ZÄÖÜ][a-zäöüßA-ZÄÖÜ0-9_-]{1,28}|knacken|reiten|lesen|schreiben|spielen|führen|werfen|wirken|brauen|schmieden|heilen|lenken|steuern|zähmen|suchen|finden))?(?:\s*\([^)\n]{1,25}\))?)(?:[-\s]*(?:proben?|tests?|w(?:ü|ue)rfe?n?|wurf))?(?![a-zA-ZäöüÄÖÜß])/
};
export function resolveAdvDisScope(rawTail,prep='',isParen=false,sheet=S){
  const tail=String(rawTail||'');
  if(!tail.trim()) return isParen?{scope:'all',label:'Alle Proben',consumedLen:tail.length}:null;
  let m;
  if(isParen&&RE_SCOPE.allParen.test(tail.trim())){
    return {scope:'all',label:'Alle Proben',consumedLen:tail.length};
  }
  if((m=tail.match(RE_SCOPE.all))){
    return {scope:'all',label:'Alle Proben',consumedLen:m[0].length};
  }
  const pfxM=tail.match(RE_SCOPE.pfx);
  const pfxLen=pfxM?pfxM[0].length:0, rem=tail.slice(pfxLen);
  if(isParen&&rem.includes('(')){
    const remLow=rem.trim().toLowerCase();
    const exactSk=(sheet.skills||[]).find(s=>s&&String(s.name||'').trim().toLowerCase()===remLow);
    if(exactSk){
      const sn=exactSk.name.trim();
      return {scope:'skill',skillId:exactSk.id,skillName:sn,label:sn,consumedLen:tail.length};
    }
  }
  if((m=rem.match(RE_SCOPE.defense))){
    return {scope:'defense',label:'Abwehr/Parieren/Blocken',consumedLen:pfxLen+m[0].length};
  }
  if((m=rem.match(RE_SCOPE.parryBlock))){
    return {scope:'parry_block',label:'Parieren/Blocken',consumedLen:pfxLen+m[0].length};
  }
  if((m=rem.match(RE_SCOPE.parry))){
    return {scope:'parry',label:'Parieren',consumedLen:pfxLen+m[0].length};
  }
  if((m=rem.match(RE_SCOPE.block))){
    return {scope:'block',label:'Blocken',consumedLen:pfxLen+m[0].length};
  }
  if((m=rem.match(RE_SCOPE.dodge))){
    return {scope:'dodge',label:'Ausweichen',consumedLen:pfxLen+m[0].length};
  }
  if((m=rem.match(RE_SCOPE.hitMelee))){
    return {scope:'hit_melee',label:'Trefferwürfe (Nahkampf)',consumedLen:pfxLen+m[0].length};
  }
  if((m=rem.match(RE_SCOPE.hitRanged))){
    return {scope:'hit_ranged',label:'Trefferwürfe (Fernkampf)',consumedLen:pfxLen+m[0].length};
  }
  if((m=rem.match(RE_SCOPE.hit))){
    return {scope:'hit',label:'Trefferwürfe',consumedLen:pfxLen+m[0].length};
  }
  const skSorted=[...(sheet.skills||[])].filter(s=>s&&String(s.name||'').trim()).sort((a,b)=>b.name.trim().length-a.name.trim().length);
  for(const sk of skSorted){
    const sn=sk.name.trim(), reSk=new RegExp('^'+escReStr(sn)+'(?:[-\\s]*(?:proben?|tests?|w(?:ü|ue)rfe?n?|wurf))?(?![a-zA-ZäöüÄÖÜß])','i');
    if((m=rem.match(reSk))){
      return {scope:'skill',skillId:sk.id,skillName:sn,label:sn,consumedLen:pfxLen+m[0].length};
    }
  }
  for(const a of ATTRS){
    const nAlt=a.n.replace(/ä/g,'(?:ä|ae)').replace(/ö/g,'(?:ö|oe)').replace(/ü/g,'(?:ü|ue)');
    const reFull=new RegExp('^(?:'+nAlt+')(?:s)?(?:\\s*\\('+a.k+'\\))?(?:[-\\s]*(?:proben?|tests?|w(?:ü|ue)rfe?n?|wurf))?(?![a-zA-ZäöüÄÖÜß])','i');
    if((m=rem.match(reFull))) return {scope:'attr',attrKey:a.k,label:`${a.k} (${a.n})`,consumedLen:pfxLen+m[0].length};
    const reCode=isParen
      ?new RegExp('^\\[?'+a.k+'\\]?(?:[-\\s]*(?:proben?|tests?|w(?:ü|ue)rfe?n?|wurf))?(?![a-zA-ZäöüÄÖÜß])','i')
      :new RegExp('^(?:\\['+a.k+'\\]|'+a.k+'(?:[-\\s]*(?:proben?|tests?|w(?:ü|ue)rfe?n?|wurf))?|'+a.k.toLowerCase()+'[-\\s]+(?:proben?|tests?|w(?:ü|ue)rfe?n?|wurf))(?![a-zA-ZäöüÄÖÜß])');
    if((m=rem.match(reCode))) return {scope:'attr',attrKey:a.k,label:`${a.k} (${a.n})`,consumedLen:pfxLen+m[0].length};
  }
  if(!isParen){
    const hop=rem.match(RE_SCOPE.hop);
    if(hop){
      const sub=resolveAdvDisScope(rem.slice(hop[0].length),hop[1].toLowerCase(),false,sheet);
      if(sub) return {...sub,consumedLen:pfxLen+hop[0].length+sub.consumedLen};
    }
  }
  if(isParen){
    const cl=rem.trim();
    if(cl.length>=2&&cl.length<=80&&!ADV_STOP_WORDS.has(cl.toLowerCase())){
      return {scope:'skill',skillName:cl,label:cl,consumedLen:tail.length};
    }
  }else if(['auf','beim','für','mit'].includes(prep)||/proben?|tests?|w(?:ü|ue)rfe?n?|wurf/i.test(pfxM?.[0]||'')){
    if((m=rem.match(RE_SCOPE.dyn))){
      const cand=m[1].trim(), firstW=cand.split(/[\s(]+/)[0].toLowerCase();
      if(!ADV_STOP_WORDS.has(cand.toLowerCase())&&!ADV_STOP_WORDS.has(firstW)){
        return {scope:'skill',skillName:cand,label:cand,consumedLen:pfxLen+m[0].length};
      }
    }
  }
  return null;
}
export const RE_SIT_BR=/\[Situativ:\s*([+-]?\d+)\s+(?:Test[-\s]*)?(Vorteil(?:e|en)?|Nachteil(?:e|en)?)\s*\(([^)\]]+)\)(?:\s+(?:auf|bei|beim|für|gegen|in|im|mit)\s+([^\]]+))?\]/gi;
export function parseSitTokens(text,sheet=S){
  const plain=maskDynFormulas(stripHtml(text)), out=[];
  RE_SIT_BR.lastIndex=0;
  let m;
  while((m=RE_SIT_BR.exec(plain))!==null){
    const val=Math.abs(parseInt(m[1],10));
    if(!val) continue;
    const kind=/^nachteil/i.test(m[2])?'dis':'adv';
    const sitLabel=String(m[3]||'').trim();
    if(!sitLabel) continue;
    const scopeTail=String(m[4]||'').trim();
    const sc=scopeTail?(resolveAdvDisScope(scopeTail,'auf',false,sheet)||resolveAdvDisScope(scopeTail,'',true,sheet)||{scope:'all',label:'Alle Proben'}):{scope:'all',label:'Alle Proben'};
    out.push({
      raw:m[0],
      val,
      kind,
      sitLabel,
      scope:sc.scope,
      label:sc.label,
      skillId:sc.skillId||null,
      skillName:sc.skillName||'',
      attrKey:sc.attrKey||'',
      idx:m.index,
      len:m[0].length,
      isBracket:true,
      isSitToken:true
    });
  }
  return out;
}
export const RE_SCALE_ADV_BR=/\[([+-]?\d+)\s+(?:Skalierungs?|Skal\.?)[-\s]*(Vorteil(?:e|en)?|Nachteil(?:e|en)?)(?:\s+([^\]]+))?\]/gi;
export function parseScalingAdvDisTokens(text,sheet=S){
  const plain=maskDynFormulas(stripHtml(text)), out=[];
  RE_SCALE_ADV_BR.lastIndex=0;
  let m;
  while((m=RE_SCALE_ADV_BR.exec(plain))!==null){
    const val=Math.abs(parseInt(m[1],10));
    if(!val) continue;
    const kind=/^nachteil/i.test(m[2])?'dis':'adv';
    let rest=String(m[3]||'').trim();
    if(rest.startsWith('(')&&rest.endsWith(')')) rest=rest.slice(1,-1).trim();
    const sc=resolveAdvDisScope(rest,'',true,sheet);
    const isAttr=sc&&sc.scope==='attr'&&sc.attrKey;
    const scope=isAttr?'attr':'all';
    const attrKey=isAttr?sc.attrKey:'';
    const label=isAttr?`${sc.attrKey} (${ATTRS.find(a=>a.k===sc.attrKey)?.n||sc.attrKey})`:'Alle Attribute';
    out.push({
      raw:m[0],
      val,
      kind,
      scope,
      attrKey,
      label,
      idx:m.index,
      len:m[0].length,
      isBracket:true,
      isScaling:true,
      chipType:kind==='dis'?'scale_dis':'scale_adv'
    });
  }
  return out.sort((a,b)=>a.idx-b.idx);
}
export const RE_ADV_BR=/\[([+-]?\d+)\s+(?:Test[-\s]*)?(Vorteil(?:e|en)?|Nachteil(?:e|en)?)(?:\s+([^\]]+))?\]/gi;
export const RE_NAT=/([+-]?\d+|\bein(?:en|em)?\b|\bzwei\b|\bdrei\b|\bvier\b|\bfünf\b)\s+(?:Test[-\s]*)?(Vorteil(?:e|en)?|Nachteil(?:e|en)?)(?:(\s*\()((?:[^()\n]|\([^()\n]*\))+)(\))|(\s+(?:auf|mit|bei|beim|für|gegen|in|im|zu)\s+)([^.,;!\n\r\]]+))?/gi;
export const RE_ADV_REV=/(?:(?:auf|bei|beim|für|mit)\s+)?([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß0-9()/ -]{1,34}?)\s+(?:haben|hat|erhalten|erhält|erhaelt|erhältst|bekommen|bekommt|bekommst|gewähren|gewährt)\s+(?:du\s+)?([+-]?\d+|\bein(?:en)?\b|\bzwei\b|\bdrei\b|\bvier\b|\bfünf\b)\s+(?:Test[-\s]*)?(Vorteil(?:e|en)?|Nachteil(?:e|en)?)\b/gi;
export function parseAdvDisTokens(text,sheet=S){
  const plain=maskDynFormulas(stripHtml(text)), out=[], used=[];
  parseSitTokens(text,sheet).forEach(st=>{used.push([st.idx,st.idx+st.len]);});
  parseScalingAdvDisTokens(text,sheet).forEach(sc=>{used.push([sc.idx,sc.idx+sc.len]);});
  const overlaps=(s,e)=>used.some(([u1,u2])=>s<u2&&e>u1);
  RE_ADV_BR.lastIndex=0;
  let m;
  while((m=RE_ADV_BR.exec(plain))!==null){
    if(overlaps(m.index,m.index+m[0].length)) continue;
    const val=parseInt(m[1],10), kind=/^nachteil/i.test(m[2])?'dis':'adv';
    let rest=String(m[3]||'').trim(), isP=true, prep='';
    if(rest.startsWith('(')&&rest.endsWith(')')) rest=rest.slice(1,-1).trim();
    else{
      const pm=rest.match(/^(auf|mit|bei|beim|für|gegen|in|im|zu)\s+([\s\S]+)$/i);
      if(pm){prep=pm[1].toLowerCase();rest=pm[2].trim();isP=false;}
    }
    const sc=resolveAdvDisScope(rest,prep,isP,sheet)||{scope:'all',label:rest||'Alle Proben'};
    out.push({raw:m[0],val,kind,scope:sc.scope,label:sc.label,skillId:sc.skillId||null,skillName:sc.skillName||'',attrKey:sc.attrKey||'',idx:m.index,len:m[0].length,isBracket:true});
    used.push([m.index,m.index+m[0].length]);
  }
  const reNat=new RegExp(RE_NAT.source,'gi');
  while((m=reNat.exec(plain))!==null){
    const s=m.index;
    if(s>0&&/[a-zA-ZäöüÄÖÜß\d]/.test(plain[s-1])){reNat.lastIndex=s+1;continue;}
    const baseLen=m[1].length+(m[0].indexOf(m[2])-m[1].length)+m[2].length;
    if(overlaps(s,s+baseLen)){reNat.lastIndex=s+baseLen;continue;}
    const ctxBefore=plain.slice(Math.max(0,s-42),s);
    if(/\b(?:gegner\w*|feind\w*|das\s+ziel|dem\s+ziel)\s+(?:erh[äa]lt\w*|haben|hat|bekomm\w*|leidet)\s*$/i.test(ctxBefore)){
      reNat.lastIndex=s+baseLen;continue;
    }
    const val=parseAdvNumVal(m[1]), kind=/^nachteil/i.test(m[2])?'dis':'adv';
    let sc=null, totLen=0;
    if(m[4]!==undefined){
      sc=resolveAdvDisScope(m[4].trim(),'',true,sheet);
      totLen=baseLen+m[3].length+m[4].length+m[5].length;
    }else if(m[7]!==undefined){
      const prep=m[6].trim().toLowerCase();
      sc=resolveAdvDisScope(m[7],prep,false,sheet);
      if(sc) totLen=baseLen+m[6].length+sc.consumedLen;
    }
    if(sc&&val&&!overlaps(s,s+totLen)){
      const raw=plain.slice(s,s+totLen);
      out.push({raw,val,kind,scope:sc.scope,label:sc.label,skillId:sc.skillId||null,skillName:sc.skillName||'',attrKey:sc.attrKey||'',idx:s,len:totLen,isBracket:false});
      used.push([s,s+totLen]);
      reNat.lastIndex=s+totLen;
    }else{
      reNat.lastIndex=s+baseLen;
    }
  }
  RE_ADV_REV.lastIndex=0;
  while((m=RE_ADV_REV.exec(plain))!==null){
    const s=m.index, e=s+m[0].length;
    if(overlaps(s,e)) continue;
    if(/\b(?:gegner\w*|feind\w*|ziel\w*)\b/i.test(m[1])) continue;
    const sc=resolveAdvDisScope(m[1].trim(),'auf',false,sheet);
    const val=parseAdvNumVal(m[2]), kind=/^nachteil/i.test(m[3])?'dis':'adv';
    if(sc&&val&&sc.consumedLen>=m[1].trim().length-2){
      out.push({raw:m[0].trim(),val,kind,scope:sc.scope,label:sc.label,skillId:sc.skillId||null,skillName:sc.skillName||'',attrKey:sc.attrKey||'',idx:s,len:m[0].length,isBracket:false});
      used.push([s,e]);
    }
  }
  return out.sort((a,b)=>a.idx-b.idx);
}
export const RE_ZONE_ARMOR_BR=/\[([+-]?\d+)\s+(gmRP|mRP|gRP)(?:\s*\(([^)\]]+)\))?\]/gi;
export function parseZoneArmorTokens(text){
  const plain=maskDynFormulas(stripHtml(text)), out=[];
  RE_ZONE_ARMOR_BR.lastIndex=0;
  let m;
  while((m=RE_ZONE_ARMOR_BR.exec(plain))!==null){
    const val=parseInt(m[1],10);
    if(!Number.isFinite(val)||val===0) continue;
    const rawK=String(m[2]||'').toLowerCase();
    const kind=(rawK==='gmrp'||rawK==='mrp')?'gmrp':'grp';
    const rawZones=String(m[3]||'').trim();
    const zones=kind==='gmrp'
      ?[]
      :rawZones.split(/[,;]+/).map(s=>s.trim()).filter(Boolean).filter(z=>!/^(?:überall|ueberall|alle|alle\s+körperteile|alle\s+koerperteile|gesamt|körper|koerper|global)$/i.test(z));
    const isAll=kind==='gmrp'||zones.length===0;
    out.push({
      raw:m[0],
      val,
      kind,
      isAll,
      zones,
      idx:m.index,
      len:m[0].length,
      isBracket:true,
      isArmorToken:true
    });
  }
  return out;
}
export function getZoneArmorModEntries(mods,zoneName,subZoneName=''){
  const list=Array.isArray(mods?.zoneArmor)?mods.zoneArmor:[];
  const znLow=String(zoneName||'').trim().toLowerCase();
  const subClean=String(subZoneName||'').trim();
  const subLow=subClean.toLowerCase();
  if(!znLow||!list.length) return {entries:[],total:0};
  const entries=[];
  let total=0;
  list.forEach(entry=>{
    if(!entry||!entry.val||!Array.isArray(entry.zones)||!entry.zones.length) return;
    const zList=entry.zones.map(z=>String(z||'').trim().toLowerCase()).filter(Boolean);
    const coversFull=zList.includes(znLow);
    const coversSub=Boolean(subLow&&zList.some(z=>z===`${znLow}: ${subLow}`||z===`${znLow}:${subLow}`||z===subLow));
    if(!coversFull&&!coversSub) return;
    total+=toInt(entry.val,0);
    entries.push({
      val:toInt(entry.val,0),
      srcName:entry.srcName||'Effekt',
      srcKind:entry.srcKind||'Kraft',
      zones:entry.zones,
      matchType:coversFull?'full':'sub'
    });
  });
  return {entries,total};
}
export const RE_DMG_BONUS_BR=/\[([+-]?\d+)\s+(Phys\.?\s*Schaden|Physische[rn]?\s*Schaden|LP-Schaden|Ment\.?\s*Schaden|Mentale[rn]?\s*Schaden|mLP-Schaden)(?:\s*\(([^)\]]+)\))?\]/gi;
export function parseDamageBonusTokens(text){
  const plain=maskDynFormulas(stripHtml(text)), out=[];
  RE_DMG_BONUS_BR.lastIndex=0;
  let m;
  while((m=RE_DMG_BONUS_BR.exec(plain))!==null){
    const val=parseInt(m[1],10);
    if(!Number.isFinite(val)||val===0) continue;
    const kindRaw=String(m[2]||'').toLowerCase();
    const isMent=/^ment|^mlp/.test(kindRaw);
    const pool=isMent?'mlp':'lp';
    const rawMeta=String(m[3]||'').trim();
    let sub='all';
    const dmgTypes=[];
    if(rawMeta){
      const segs=rawMeta.split(/;+/).map(s=>s.trim()).filter(Boolean);
      segs.forEach(seg=>{
        const parts=seg.split(/,+/).map(s=>s.trim()).filter(Boolean);
        parts.forEach(p=>{
          const pl=p.toLowerCase();
          if(!isMent&&(pl==='nahkampf'||pl==='melee')){ sub='melee'; return; }
          if(!isMent&&(pl==='fernkampf'||pl==='ranged')){ sub='ranged'; return; }
          if(/^(?:alle|alle\s+schadensarten|allgemein|gesamt|nah-\s*(?:&|und)\s*fernkampf)$/i.test(pl)) return;
          dmgTypes.push(p);
        });
      });
    }
    out.push({
      raw:m[0],
      val,
      pool,
      sub:isMent?'all':sub,
      dmgTypes,
      idx:m.index,
      len:m[0].length,
      isBracket:true,
      chipType:'dmg'
    });
  }
  return out;
}
export const RE_REGEN_OP_BR=/\[([×x*]\s*\d+(?:[.,]\d+)?|=\s*\d+)\s+(LP-Regeneration|LP-Regen|LP-Reg|mLP-Regeneration|mLP-Regen|mLP-Reg|Regeneration\s*\(LP\s*(?:&|und)\s*mLP\)|Alle\s+Regenerationsraten|Regenerationsrate|Regeneration)\]/gi;
export function parseRegenModTokens(text){
  const plain=maskDynFormulas(stripHtml(text)), out=[];
  RE_REGEN_OP_BR.lastIndex=0;
  let m;
  while((m=RE_REGEN_OP_BR.exec(plain))!==null){
    const opRaw=String(m[1]||'').trim().replace(/,/g,'.');
    const isSet=opRaw.startsWith('=');
    const val=isSet?parseInt(opRaw.slice(1).trim(),10):parseFloat(opRaw.replace(/^[×x*]\s*/i,''));
    if(!Number.isFinite(val)||(isSet?val<0:val<=0)) continue;
    const tgtLow=String(m[2]||'').trim().toLowerCase();
    const target=tgtLow.startsWith('mlp')?'mlp':(tgtLow.startsWith('lp')?'lp':'both');
    out.push({
      raw:m[0],
      op:isSet?'set':'mult',
      val:isSet?Math.max(0,val):Math.round(val*100)/100,
      target,
      idx:m.index,
      len:m[0].length,
      isBracket:true,
      chipType:'regen'
    });
  }
  return out;
}
export const RE_SEC_FORMULA_BR=/\[Formel\s+([^\]:]+?)\s*:\s*([^\]]+?)\s*\]/gi;
export function getSecFormulaTargetLabel(key,sheet=S){
  const k=String(key||'').trim();
  if(k==='lp') return 'LP-Max';
  if(k==='mlp') return 'mLP-Max';
  if(k==='ini') return 'Initiative';
  if(k==='ap') return 'AP-Max';
  if(k==='map') return 'mAP-Max';
  if(k==='cres') return `${cresName(sheet)}-Max`;
  if(k.startsWith('ex_')){
    const ex=(sheet.extraSecList||[]).find(x=>'ex_'+x.id===k);
    return ex?`${getExtraSecName(ex)}-Max`:'';
  }
  return '';
}
export function resolveSecFormulaTargetKey(rawTarget,sheet=S){
  let s=String(rawTarget||'').trim();
  if(!s) return null;
  let round='floor';
  const rm=s.match(/\(([^)]+)\)\s*$/);
  if(rm){
    const rl=rm[1].trim().toLowerCase();
    if(rl==='aufrunden'||rl==='ceil') round='ceil';
    else if(rl==='kaufmännisch'||rl==='kaufmaennisch'||rl==='runden'||rl==='round') round='round';
    else if(rl==='abrunden'||rl==='floor') round='floor';
    s=s.slice(0,rm.index).trim();
  }
  const low=s.toLowerCase();
  if(low==='lp-max'||low==='lp'||low==='lebenspunkte') return {key:'lp',label:'LP-Max',round};
  if(low==='mlp-max'||low==='mlp'||low==='mentale lebenspunkte') return {key:'mlp',label:'mLP-Max',round};
  if(low==='ini'||low==='initiative') return {key:'ini',label:'Initiative',round};
  if(low==='ap-max'||low==='ap'||low==='aktionspunkte') return {key:'ap',label:'AP-Max',round};
  if(low==='map-max'||low==='map'||low==='mentale aktionspunkte') return {key:'map',label:'mAP-Max',round};
  const cnLow=cresName(sheet).toLowerCase();
  if(low===`${cnLow}-max`||low===cnLow||low==='cres') return {key:'cres',label:`${cresName(sheet)}-Max`,round};
  const ex=(sheet.extraSecList||[]).find(x=>{const xn=getExtraSecName(x).toLowerCase();return low===`${xn}-max`||low===xn||s==='ex_'+x.id;});
  if(ex) return {key:'ex_'+ex.id,label:`${getExtraSecName(ex)}-Max`,round};
  return null;
}
export function parseSecFormulaTokens(text,sheet=S){
  const src=maskDynFormulas(stripHtml(text));
  const out=[];
  let m;
  RE_SEC_FORMULA_BR.lastIndex=0;
  while((m=RE_SEC_FORMULA_BR.exec(src))!==null){
    const tgt=resolveSecFormulaTargetKey(m[1],sheet);
    const expr=String(m[2]||'').trim();
    if(!tgt||!expr) continue;
    out.push({
      raw:m[0],
      targetKey:tgt.key,
      targetLabel:tgt.label,
      expr,
      round:tgt.round,
      idx:m.index,
      len:m[0].length,
      isBracket:true,
      chipType:'formula'
    });
  }
  return out;
}
function getSecFormulaFallbackVal(key,mods,sheet,useBaseAttrs){
  const attr=ak=>useBaseAttrs?getAttrBase(ak,sheet):getAttrTot(ak,mods,sheet);
  if(key==='lp') return Math.floor((attr('KO')+attr('ST'))/5);
  if(key==='mlp') return Math.floor((attr('AU')+attr('WK'))/5);
  if(key==='ini') return attr('WA')-attr('IN');
  if(key==='ap') return isApScaling(sheet)?Math.floor((attr('ST')+attr('KO'))/2):toInt(sheet?.secondary?.apMax,3);
  if(key==='map') return isMapScaling(sheet)?Math.floor((attr('AU')+attr('WK'))/2):toInt(sheet?.secondary?.mapMax,3);
  if(key==='cres') return toInt(sheet?.customRes?.max,3);
  if(String(key).startsWith('ex_')){
    const ex=(sheet?.extraSecList||[]).find(x=>'ex_'+x.id===key);
    return toInt(ex?.max,3);
  }
  return 0;
}
export function resolveSecFormula(key,M=null,sheet=S,opts={}){
  const target=sheet||S;
  const k=String(key||'').trim();
  const useBaseAttrs=Boolean(opts?.useBaseAttrs);
  const manEntry=target.secFormulas?.[k];
  const hasMan=Boolean(manEntry&&typeof manEntry==='object'&&String(manEntry.expr||'').trim());
  const mods=M||(hasMan?null:calcActiveMods(target));
  const pwEntry=(!useBaseAttrs&&!hasMan&&mods?.secFormulas?.[k])?mods.secFormulas[k]:null;
  let expr='', round='floor', source='default', srcName='';
  if(hasMan){
    expr=String(manEntry.expr).trim();
    round=['floor','round','ceil'].includes(manEntry.round)?manEntry.round:'floor';
    source='manual';
  }else if(pwEntry){
    expr=String(pwEntry.expr||'').trim();
    round=['floor','round','ceil'].includes(pwEntry.round)?pwEntry.round:'floor';
    source='power';
    srcName=String(pwEntry.srcName||'').trim();
  }else if(k==='lp'){
    expr=DEFAULT_SEC_FORMULAS.lp;
  }else if(k==='mlp'){
    expr=DEFAULT_SEC_FORMULAS.mlp;
  }else if(k==='ini'){
    expr=DEFAULT_SEC_FORMULAS.ini;
  }else if(k==='ap'&&isApScaling(target)){
    expr=DEFAULT_SEC_FORMULAS.apScaling;
  }else if(k==='map'&&isMapScaling(target)){
    expr=DEFAULT_SEC_FORMULAS.mapScaling;
  }else{
    return null;
  }
  const evalMods=mods||calcActiveMods(target);
  if(_secFormulaEvalStack.has(k)){
    const fb=getSecFormulaFallbackVal(k,evalMods,target,useBaseAttrs);
    return {ok:false,error:'Rekursive Formel (Zyklus erkannt)',value:fb,rawValue:fb,expr,round,source,srcName,breakdown:''};
  }
  const nextSkip=new Set(_secFormulaEvalStack);
  nextSkip.add(k);
  let ev;
  _secFormulaEvalStack.add(k);
  try{
    ev=evalDynamicFormula(expr,evalMods,target,{ignoreScaling:true,useBaseAttrs,skipSecKeys:nextSkip});
  }finally{
    _secFormulaEvalStack.delete(k);
  }
  if(!ev||!ev.ok||!Number.isFinite(ev.value)){
    const fb=getSecFormulaFallbackVal(k,evalMods,target,useBaseAttrs);
    return {ok:false,error:ev?.error||'Ungültige Formel',value:fb,rawValue:fb,expr,round,source,srcName,breakdown:''};
  }
  return {ok:true,error:'',value:applySecRound(ev.value,round),rawValue:ev.value,expr,round,source,srcName,breakdown:ev.breakdown||''};
}
export function previewSecFormula(key,expr,round='floor',M=null,sheet=S){
  const target=sheet||S;
  const k=String(key||'').trim();
  const cleanExpr=String(expr||'').trim();
  const r=['floor','round','ceil'].includes(round)?round:'floor';
  if(!cleanExpr) return {ok:false,error:'Bitte eine Formel eingeben',value:null,rawValue:null,expr:'',round:r,breakdown:''};
  const mods=M||calcActiveMods(target);
  const nextSkip=new Set(_secFormulaEvalStack);
  if(k) nextSkip.add(k);
  let ev;
  if(k) _secFormulaEvalStack.add(k);
  try{
    ev=evalDynamicFormula(cleanExpr,mods,target,{ignoreScaling:true,useBaseAttrs:false,skipSecKeys:nextSkip});
  }finally{
    if(k) _secFormulaEvalStack.delete(k);
  }
  if(!ev||!ev.ok||!Number.isFinite(ev.value)){
    return {ok:false,error:ev?.error||'Ungültige Formel',value:null,rawValue:null,expr:cleanExpr,round:r,breakdown:''};
  }
  return {ok:true,error:'',value:applySecRound(ev.value,r),rawValue:ev.value,expr:cleanExpr,round:r,breakdown:ev.breakdown||''};
}
export function getAllParsedEffectChips(text,sheet=S){
  const stToks=parseStatusTokens(text);
  const sitToks=parseSitTokens(text,sheet).map(t=>({...t,chipType:'sit'}));
  const scaleToks=parseScalingAdvDisTokens(text,sheet);
  const arToks=parseZoneArmorTokens(text).map(t=>({...t,chipType:'armor'}));
  const dmgToks=parseDamageBonusTokens(text);
  const regToks=parseRegenModTokens(text);
  const formToks=parseSecFormulaTokens(text,sheet);
  const overlapsSpecial=(s,e)=>stToks.some(k=>s<k.idx+k.len&&e>k.idx)||sitToks.some(k=>s<k.idx+k.len&&e>k.idx)||scaleToks.some(k=>s<k.idx+k.len&&e>k.idx)||arToks.some(k=>s<k.idx+k.len&&e>k.idx)||dmgToks.some(k=>s<k.idx+k.len&&e>k.idx)||regToks.some(k=>s<k.idx+k.len&&e>k.idx)||formToks.some(k=>s<k.idx+k.len&&e>k.idx);
  const ad=parseAdvDisTokens(text,sheet).filter(t=>!overlapsSpecial(t.idx,t.idx+t.len)).map(t=>({...t,chipType:t.kind==='dis'?'dis':'adv'}));
  const st=parseEffectTokens(text,sheet).filter(t=>!overlapsSpecial(t.idx,t.idx+t.len)&&!ad.some(a=>t.idx<a.idx+a.len&&t.idx+t.len>a.idx)).map(t=>({...t,chipType:'stat'}));
  return [...st,...ad,...scaleToks,...sitToks,...arToks,...dmgToks,...regToks,...formToks,...stToks].sort((a,b)=>a.idx-b.idx);
}
let _modsCacheMap=new WeakMap(), _modsCacheQueued=false;
export function invalidateModsCache(sheet=null){
  if(sheet&&typeof sheet==='object') _modsCacheMap.delete(sheet);
  else _modsCacheMap=new WeakMap();
}
export function calcActiveMods(sheet=S){
  const target=sheet||S;
  const cached=_modsCacheMap.get(target);
  if(cached) return cached;
  const keys=['ST','KO','PR','GW','WA','IN','AU','WK','lpMax','mlpMax','lpRegen','mlpRegen','ini','apMax','mapMax','cresMax','spMod','woundLight','woundMedium','woundHeavy','traumaLight','traumaMedium','traumaHeavy','bst','moveBase','armor','mentalArmor','testTh','critHit','critAll'];
  const M={src:{},extraSec:{},secFormulas:{},advDis:[],scaleAdvDis:[],crits:[],customSit:[],zoneArmor:[],rollTwice:[],statusDmgOut:[],statusDmgIn:[],powerDmgOut:[],lpRegenMult:1,mlpRegenMult:1,lpRegenSet:null,mlpRegenSet:null,lpRegenOps:[],mlpRegenOps:[],statusRollMod:[],blockRestLp:[],blockRestMlp:[]}; keys.forEach(k=>{M[k]=0;M.src[k]=[];});
  (target.extraSecList||[]).forEach(x=>{M.extraSec[x.id]=0;M.src['ex_'+x.id]=[];});
  const add=(k,v,it,isAug)=>{if(!v)return;M[k]+=v;const nm=String(it.name||'').trim()||(isAug?'Unbenanntes Augment':'Unbenannte Kraft');M.src[k].push({val:v,name:nm,kind:isAug?'Augment':'Kraft'});};
  const cnLow=cresName(target).toLowerCase();
  const proc=(it,isAug)=>{
    if(it.applyMods===false) return;
    if(!isPowerAvailableInActiveForm(it,target,isAug)) return;
    const srcNm=String(it.name||'').trim()||(isAug?'Unbenanntes Augment':'Unbenannte Kraft'),srcKd=isAug?'Augment':'Kraft';
    parseSitTokens(it.effects,target).forEach(st=>{if(st.val)M.customSit.push({...st,srcName:srcNm,srcKind:srcKd,srcId:it.id||''});});
    const scaleToks=parseScalingAdvDisTokens(it.effects,target);
    scaleToks.forEach(sc=>{if(sc.val)M.scaleAdvDis.push({...sc,srcName:srcNm,srcKind:srcKd});});
    const arToks=parseZoneArmorTokens(it.effects);
    arToks.forEach(at=>{
      if(!at.val) return;
      if(at.kind==='gmrp'){
        add('mentalArmor',at.val,it,isAug);
      }else if(at.isAll){
        add('armor',at.val,it,isAug);
      }else{
        M.zoneArmor.push({val:at.val,zones:at.zones,srcName:srcNm,srcKind:srcKd,raw:at.raw});
      }
    });
    const dmgToks=parseDamageBonusTokens(it.effects);
    dmgToks.forEach(dt=>{
      if(!dt.val) return;
      M.powerDmgOut.push({val:dt.val,pool:dt.pool,sub:dt.sub,dmgTypes:dt.dmgTypes,srcName:srcNm,srcKind:srcKd,raw:dt.raw});
    });
    const regToks=parseRegenModTokens(it.effects);
    regToks.forEach(rt=>{
      const applyTo=(key)=>{
        if(rt.op==='mult'){
          M[key+'Mult']*=rt.val;
          M[key+'Ops'].push({op:'mult',val:rt.val,name:srcNm,kind:srcKd});
        }else if(rt.op==='set'){
          M[key+'Set']=M[key+'Set']===null?rt.val:Math.min(M[key+'Set'],rt.val);
          M[key+'Ops'].push({op:'set',val:rt.val,name:srcNm,kind:srcKd});
        }
      };
      if(rt.target==='lp'||rt.target==='both') applyTo('lpRegen');
      if(rt.target==='mlp'||rt.target==='both') applyTo('mlpRegen');
    });
    const formToks=parseSecFormulaTokens(it.effects,target);
    formToks.forEach(ft=>{
      M.secFormulas[ft.targetKey]={expr:ft.expr,round:ft.round,srcName:srcNm,srcKind:srcKd,raw:ft.raw};
    });
    parseAdvDisTokens(it.effects,target).forEach(ad=>{if(ad.val)M.advDis.push({...ad,srcName:srcNm,srcKind:srcKd});});
    const specialSpans=[...scaleToks,...arToks,...dmgToks,...regToks,...formToks];
    parseEffectTokens(it.effects,target).filter(tk=>!specialSpans.some(a=>tk.idx<a.idx+a.len&&tk.idx+tk.len>a.idx)).forEach(({val,name})=>{
      const nl=name.toLowerCase(), nu=name.toUpperCase();
      if(M[nu]!==undefined&&nu.length===2) add(nu,val,it,isAug);
      else if(nl==='alle attribute') ATTRS.forEach(a=>add(a.k,val,it,isAug));
      else if(nl==='lp-max'||nl==='lp') add('lpMax',val,it,isAug);
      else if(nl==='mlp-max'||nl==='mlp') add('mlpMax',val,it,isAug);
      else if(nl==='lp-regeneration'||nl==='lp-regen'||nl==='lp-reg'||nl==='lp regeneration'||nl==='regenerationsrate lp') add('lpRegen',val,it,isAug);
      else if(nl==='mlp-regeneration'||nl==='mlp-regen'||nl==='mlp-reg'||nl==='mlp regeneration'||nl==='regenerationsrate mlp') add('mlpRegen',val,it,isAug);
      else if(nl==='regeneration (lp & mlp)'||nl==='alle regenerationsraten'||nl==='regenerationsrate'||nl==='regeneration'){add('lpRegen',val,it,isAug);add('mlpRegen',val,it,isAug);}
      else if(nl==='ini'||nl==='initiative') add('ini',val,it,isAug);
      else if(nl==='ap-max'||nl==='ap') add('apMax',val,it,isAug);
      else if(nl==='map-max'||nl==='map') add('mapMax',val,it,isAug);
      else if(nl===`${cnLow}-max`||nl===cnLow) add('cresMax',val,it,isAug);
      else if(nl==='verwundungsschwellen'||nl==='alle verwundungsstufen'||nl==='verwundungsstufen'||nl==='alle verwundungsschwellen'){add('woundLight',val,it,isAug);add('woundMedium',val,it,isAug);add('woundHeavy',val,it,isAug);}
      else if(nl==='verwundung (leicht)') add('woundLight',val,it,isAug);
      else if(nl==='verwundung (mittel)') add('woundMedium',val,it,isAug);
      else if(nl==='verwundung (schwer)') add('woundHeavy',val,it,isAug);
      else if(nl==='traumaschwellen'||nl==='alle traumastufen'||nl==='traumastufen'||nl==='alle traumaschwellen'){add('traumaLight',val,it,isAug);add('traumaMedium',val,it,isAug);add('traumaHeavy',val,it,isAug);}
      else if(nl==='trauma (leicht)') add('traumaLight',val,it,isAug);
      else if(nl==='trauma (mittel)') add('traumaMedium',val,it,isAug);
      else if(nl==='trauma (schwer)') add('traumaHeavy',val,it,isAug);
      else if(nl==='bst') add('bst',val,it,isAug);
      else if(nl==='basis-bewegung') add('moveBase',val,it,isAug);
      else if(nl==='rüstungsschutz'||nl==='ruestungsschutz'||nl==='grp'||nl==='generelle rüstungspunkte'||nl==='generelle ruestungspunkte') add('armor',val,it,isAug);
      else if(nl==='mentale rüstung'||nl==='mentaler rüstungsschutz'||nl==='mentale ruestung'||nl==='mentaler ruestungsschutz'||nl==='mentale rüstungspunkte'||nl==='mentale ruestungspunkte'||nl==='mrp'||nl==='mrs'||nl==='gmrp'||nl==='generelle mentale rüstungspunkte'||nl==='generelle mentale ruestungspunkte') add('mentalArmor',val,it,isAug);
      else if(nl==='testschwelle') add('testTh',val,it,isAug);
      else if(nl==='kritische ziffer (trefferwürfe)'||nl==='kritische ziffer (trefferwuerfe)'||nl==='kritische ziffer (trefferwurf)'){
        add('critHit',val,it,isAug);
        if(val) M.crits.push({val,scope:'hit',tagLbl:'Krit. Ziffer (Trefferwürfe)',srcName:`${srcNm} • Kritische Ziffer (Trefferwürfe)`,srcKind:srcKd});
      }
      else if(nl==='kritische ziffer (alle tests)'||nl==='kritische ziffer (alle proben)'||nl==='kritische ziffer'){
        add('critAll',val,it,isAug);
        if(val) M.crits.push({val,scope:'all',tagLbl:'Krit. Ziffer (Alle Tests)',srcName:`${srcNm} • Kritische Ziffer (Alle Tests)`,srcKind:srcKd});
      }
      else if(nl==='sp-mod'||nl==='sp') add('spMod',val,it,isAug);
      else{
        const exMatches=(target.extraSecList||[]).filter(x=>{const xn=getExtraSecName(x).toLowerCase();return nl===`${xn}-max`||nl===xn;});
        if(exMatches.length&&val){const nm=String(it.name||'').trim()||(isAug?'Unbenanntes Augment':'Unbenannte Kraft');exMatches.forEach(ex=>{M.extraSec[ex.id]=(M.extraSec[ex.id]||0)+val;M.src['ex_'+ex.id].push({val,name:nm,kind:isAug?'Augment':'Kraft'});});}
      }
    });
  };
  (target.powers||[]).forEach(p=>proc(p,false));
  (target.augments||[]).forEach(a=>proc(a,true));
  (target.activeFx||[]).forEach(fx=>{
    if(!fx?.adv||toInt(fx.left,0)<=0) return;
    const n=Math.max(1,toInt(fx.adv.n,1));
    if(fx.adv.scope==='vsHit') return;
    const scope=fx.adv.scope==='attr'?'attr':fx.adv.scope==='skill'?'skill':fx.adv.scope==='all'?'all':'hit';
    const label=scope==='attr'?(fx.adv.attrKey||'Attribut'):scope==='skill'?(fx.adv.skillName||'Fertigkeit'):scope==='all'?'Alle Tests':'Trefferwürfe';
    if(fx.adv.situativ){
      const sLbl=String(fx.adv.sitLabel||'').trim()||String(fx.name||'Situativ').trim();
      M.customSit.push({
        raw:`[Situativ: +${n} ${fx.adv.kind==='dis'?'Nachteil':'Vorteil'} (${sLbl})]`,
        val:n,
        kind:fx.adv.kind==='dis'?'dis':'adv',
        scope,
        attrKey:fx.adv.attrKey||'',
        skillId:fx.adv.skillId||'',
        skillName:fx.adv.skillName||'',
        label,
        sitLabel:sLbl,
        srcName:fx.name||'Übergebener Effekt',
        srcKind:'Übergebener Effekt',
        srcId:`fx_${fx.id||fx.powerId}`,
        isTransferredSit:true,
        fxId:String(fx.id||''),
        fxPowerId:String(fx.powerId||''),
        fxMode:String(fx.mode||'manual'),
        fxLeft:toInt(fx.left,0),
        sitEnabled:fx.adv.sitEnabled!==false
      });
      return;
    }
    M.advDis.push({raw:`+${n} ${fx.adv.kind==='dis'?'Nachteil':'Vorteil'} (${label})`,val:n,kind:fx.adv.kind==='dis'?'dis':'adv',scope,attrKey:fx.adv.attrKey||'',skillId:fx.adv.skillId||'',skillName:fx.adv.skillName||'',label,srcName:fx.name||'Effekt',srcKind:'Aktiver Effekt'});
  });
  M.statusLp=0; M.statusMlp=0; M.exhaustionLp=0; M.fatigueMlp=0;
  STATUS_DEFS.forEach(def=>{
    const v=getStatusEffValues(def.k,target);
    if(!v.active) return;
    const srcNm=`${def.name}${v.stacks>1?` (${v.stacks}×)`:''}${(v.hasStatOvr||v.hasAdvOvr)?' [Overwrite]':''}`;
    if(v.effStat){
      if(def.statKey==='lp'){
        M.lpMax+=v.effStat;
        M.statusLp+=v.effStat;
        M.src.lpMax.push({val:v.effStat,name:srcNm,kind:'Statuseffekt'});
      }else if(def.statKey==='mlp'){
        M.mlpMax+=v.effStat;
        M.statusMlp+=v.effStat;
        M.src.mlpMax.push({val:v.effStat,name:srcNm,kind:'Statuseffekt'});
      }else if(def.statKey==='lpMaxCap'){
        M.lpMax+=v.effStat;
        if(v.effStat<0) M.exhaustionLp+=Math.abs(v.effStat);
        M.src.lpMax.push({val:v.effStat,name:srcNm,kind:'Statuseffekt'});
      }else if(def.statKey==='mlpMaxCap'){
        M.mlpMax+=v.effStat;
        if(v.effStat<0) M.fatigueMlp+=Math.abs(v.effStat);
        M.src.mlpMax.push({val:v.effStat,name:srcNm,kind:'Statuseffekt'});
      }else if(def.statKey==='dmgInPhys'){
        M.statusDmgIn.push({val:v.effStat,pool:'lp',dmgTypes:'',srcName:srcNm,icon:v.effStat<0?'🛡️':'💥',statusKey:def.k});
      }else if(def.statKey==='dmgInMent'){
        M.statusDmgIn.push({val:v.effStat,pool:'mlp',dmgTypes:'',srcName:srcNm,icon:v.effStat<0?'🛡️':'💥',statusKey:def.k});
      }else if(def.statKey==='bst'){
        M.bst+=v.effStat;
        M.src.bst.push({val:v.effStat,name:srcNm,kind:'Statuseffekt'});
      }else if(def.statKey==='ini'){
        M.ini+=v.effStat;
        M.src.ini.push({val:v.effStat,name:srcNm,kind:'Statuseffekt'});
      }
    }
    if(v.effAdv>0&&def.allTestsAdv){
      M.advDis.push({
        raw:`${fmtSign(v.effAdv)} ${def.isPos?'Vorteil':'Nachteil'} (alle Tests)`,
        val:v.effAdv,
        kind:def.isPos?'adv':'dis',
        scope:'all',
        attrKey:'',
        label:'alle Tests',
        srcName:srcNm,
        srcKind:'Statuseffekt'
      });
    }else if(v.effAdv>0&&Array.isArray(def.attrs)&&def.attrs.length){
      def.attrs.forEach(ak=>{
        M.advDis.push({
          raw:`${fmtSign(v.effAdv)} Test-${def.isPos?'Vorteil':'Nachteil'} (${ak})`,
          val:v.effAdv,
          kind:def.isPos?'adv':'dis',
          scope:'attr',
          attrKey:ak,
          label:`alle ${ak}-Tests`,
          srcName:srcNm,
          srcKind:'Statuseffekt'
        });
        if(def.appliesToScaling){
          M.scaleAdvDis.push({
            raw:`${fmtSign(v.effAdv)} Skalierungs-${def.isPos?'Vorteil':'Nachteil'} (${ak})`,
            val:v.effAdv,
            kind:def.isPos?'adv':'dis',
            scope:'attr',
            attrKey:ak,
            label:`${ak}-Skalierungen`,
            srcName:srcNm,
            srcKind:'Statuseffekt',
            isScaling:true
          });
        }
      });
    }
    if(def.k==='nass'){
      M.customSit.push({
        raw:'[Status: Nass]',
        val:1,
        kind:'dis',
        sitLabel:'Nass (direkter Blitzeffekt)',
        scope:'all',
        label:'Direkter Test durch Blitzeffekt',
        skillId:null,
        skillName:'',
        attrKey:'',
        srcName:'Nass',
        srcKind:'Statuseffekt',
        srcId:'status_nass'
      });
    }
  });
  const applyNamedStatusStat=(targetName,val,srcNm)=>{
    if(!val) return;
    const raw=String(targetName||'').trim(), nl=raw.toLowerCase(), nu=raw.toUpperCase();
    const pushStat=(k,v)=>{ M[k]+=v; M.src[k].push({val:v,name:srcNm,kind:'Statuseffekt'}); };
    if(M[nu]!==undefined&&nu.length===2) pushStat(nu,val);
    else if(nl==='alle attribute') ATTRS.forEach(a=>pushStat(a.k,val));
    else if(nl==='lp (akt. & max.)'||nl==='lp-max'||nl==='lp'){ pushStat('lpMax',val); M.statusLp+=val; }
    else if(nl==='lp-max (nur max)') pushStat('lpMax',val);
    else if(nl==='mlp (akt. & max.)'||nl==='mlp-max'||nl==='mlp'){ pushStat('mlpMax',val); M.statusMlp+=val; }
    else if(nl==='mlp-max (nur max)') pushStat('mlpMax',val);
    else if(nl==='ap-max'||nl==='ap') pushStat('apMax',val);
    else if(nl==='map-max'||nl==='map') pushStat('mapMax',val);
    else if(nl==='ini'||nl==='initiative') pushStat('ini',val);
    else if(nl==='bst') pushStat('bst',val);
    else if(nl==='lp-regen'||nl==='lp-regeneration') pushStat('lpRegen',val);
    else if(nl==='mlp-regen'||nl==='mlp-regeneration') pushStat('mlpRegen',val);
    else if(nl==='basis-bewegung'||nl==='bewegung') pushStat('moveBase',val);
    else if(nl==='grp'||nl==='rüstungsschutz'||nl==='ruestungsschutz') pushStat('armor',val);
    else if(nl==='mrp'||nl==='mrs'||nl==='gmrp'||nl==='mentale rüstung'||nl==='mentale ruestung'||nl==='mentale rüstungspunkte'||nl==='mentale ruestungspunkte') pushStat('mentalArmor',val);
    else if(nl==='testschwelle') pushStat('testTh',val);
    else if(nl==='verwundungsschwellen'){ pushStat('woundLight',val); pushStat('woundMedium',val); pushStat('woundHeavy',val); }
    else if(nl==='verwundung (leicht)') pushStat('woundLight',val);
    else if(nl==='verwundung (mittel)') pushStat('woundMedium',val);
    else if(nl==='verwundung (schwer)') pushStat('woundHeavy',val);
    else if(nl==='traumaschwellen'){ pushStat('traumaLight',val); pushStat('traumaMedium',val); pushStat('traumaHeavy',val); }
    else if(nl==='trauma (leicht)') pushStat('traumaLight',val);
    else if(nl==='trauma (mittel)') pushStat('traumaMedium',val);
    else if(nl==='trauma (schwer)') pushStat('traumaHeavy',val);
    else if(nl==='kritische ziffer (trefferwürfe)'){ pushStat('critHit',val); M.crits.push({val,scope:'hit',tagLbl:'Krit. Ziffer (Trefferwürfe)',srcName:srcNm,srcKind:'Statuseffekt'}); }
    else if(nl==='kritische ziffer (alle tests)'){ pushStat('critAll',val); M.crits.push({val,scope:'all',tagLbl:'Krit. Ziffer (Alle Tests)',srcName:srcNm,srcKind:'Statuseffekt'}); }
    else if(nl===`${cnLow}-max`||nl===cnLow) pushStat('cresMax',val);
    else{
      const exMatches=(target.extraSecList||[]).filter(x=>{const xn=getExtraSecName(x).toLowerCase();return nl===`${xn}-max`||nl===xn||raw==='ex_'+x.id;});
      exMatches.forEach(ex=>{ M.extraSec[ex.id]=(M.extraSec[ex.id]||0)+val; M.src['ex_'+ex.id].push({val,name:srcNm,kind:'Statuseffekt'}); });
    }
  };
  const customStatusList=Array.isArray(target.customStatusDefs)?target.customStatusDefs:[];
  const evalCustomStatusDef=(def,stacks,srcPrefix,visited,iniDirOpt=1)=>{
    if(!def||!def.k||visited.has(def.k)) return;
    visited.add(def.k);
    const srcNm=srcPrefix||`${def.name}${def.stackable!==false&&stacks>1?` (${stacks}×)`:''}`;
    const stObj=target.statusEffects?.[def.k];
    const dirSign=normIniDir(stObj?.iniDir,iniDirOpt);
    const fOpts={extraVars:{X:stacks,Stapel:stacks}};
    (Array.isArray(def.modules)?def.modules:[]).forEach(mod=>{
      if(!mod||!mod.type) return;
      if(mod.type==='stat'){
        const rawExpr=String(mod.val??'0').trim();
        let baseV=0;
        if(/^[+-]?\d+$/.test(rawExpr)) baseV=toInt(rawExpr,0);
        else{
          const ev=evalDynamicFormula(rawExpr,M,target,fOpts);
          baseV=ev&&ev.ok&&Number.isFinite(ev.value)?Math.trunc(ev.value):toInt(rawExpr,0);
        }
        const signedBase=mod.signChoice?(Math.abs(baseV)*dirSign):baseV;
        const totalV=signedBase*(mod.perStack?stacks:1);
        applyNamedStatusStat(mod.target,totalV,srcNm);
      }else if(mod.type==='roll_mod'){
        const amt=toInt(mod.val,1)*(mod.perStack?stacks:1);
        if(!amt) return;
        const scope=['all','hit','defense','attr','skill'].includes(mod.scope)?mod.scope:'all';
        const attrKeyList=scope==='attr'
          ?(Array.isArray(mod.attrKeys)&&mod.attrKeys.length?mod.attrKeys:(mod.attrKey?[mod.attrKey]:[]))
          :[''];
        const scopeLbl=scope==='hit'?'Trefferwürfe':scope==='defense'?'Abwehr':scope==='attr'?`alle ${attrKeyList.join('/')||'?'}‑Tests`:scope==='skill'?(mod.skillName||'Fertigkeit'):'Alle Tests';
        if(mod.kind==='th'){
          M.testTh+=amt;
          M.src.testTh.push({val:amt,name:srcNm,kind:'Statuseffekt'});
        }else if(mod.kind==='rollmod'){
          attrKeyList.forEach(ak=>{
            M.statusRollMod.push({val:amt,scope,attrKey:ak||'',skillName:mod.skillName||'',label:mod.sitLabel||scopeLbl,srcName:srcNm,srcKind:'Statuseffekt'});
          });
        }else if(mod.kind==='scale_adv'||mod.kind==='scale_dis'){
          const absVal=Math.abs(amt);
          const sKind=mod.kind==='scale_dis'?'dis':'adv';
          if(scope==='attr'&&attrKeyList.some(Boolean)){
            attrKeyList.filter(Boolean).forEach(ak=>{
              M.scaleAdvDis.push({raw:`${fmtSign(absVal)} Skalierungs-${sKind==='dis'?'Nachteil':'Vorteil'} (${ak})`,val:absVal,kind:sKind,scope:'attr',attrKey:ak,label:`${ak}-Skalierungen`,srcName:srcNm,srcKind:'Statuseffekt',isScaling:true});
            });
          }else{
            M.scaleAdvDis.push({raw:`${fmtSign(absVal)} Skalierungs-${sKind==='dis'?'Nachteil':'Vorteil'} (Alle Attribute)`,val:absVal,kind:sKind,scope:'all',attrKey:'',label:'Alle Attribute',srcName:srcNm,srcKind:'Statuseffekt',isScaling:true});
          }
        }else{
          const absVal=Math.abs(amt);
          const isBoth=mod.kind==='both_adv'||mod.kind==='both_dis';
          const effKind=mod.kind==='ignore_dis'?'ignore_dis':((mod.kind==='adv'||mod.kind==='both_adv')?'adv':'dis');
          if(isBoth){
            if(scope==='attr'&&attrKeyList.some(Boolean)){
              attrKeyList.filter(Boolean).forEach(ak=>{
                M.scaleAdvDis.push({raw:`${fmtSign(absVal)} Skalierungs-${effKind==='dis'?'Nachteil':'Vorteil'} (${ak})`,val:absVal,kind:effKind,scope:'attr',attrKey:ak,label:`${ak}-Skalierungen`,srcName:srcNm,srcKind:'Statuseffekt',isScaling:true});
              });
            }else{
              M.scaleAdvDis.push({raw:`${fmtSign(absVal)} Skalierungs-${effKind==='dis'?'Nachteil':'Vorteil'} (Alle Attribute)`,val:absVal,kind:effKind,scope:'all',attrKey:'',label:'Alle Attribute',srcName:srcNm,srcKind:'Statuseffekt',isScaling:true});
            }
          }
          if(mod.situational){
            const sLbl=String(mod.sitLabel||'').trim()||`${def.name}${scope!=='all'?` (${scopeLbl})`:''}`;
            if(scope==='attr'&&attrKeyList.length>1){
              attrKeyList.forEach(ak=>{
                M.customSit.push({
                  raw:`[Status: ${def.name}]`,
                  val:absVal,
                  kind:effKind==='ignore_dis'?'reduce_dis':effKind,
                  sitLabel:sLbl,
                  scope:'attr',
                  label:sLbl,
                  attrKey:ak,
                  skillId:'',
                  skillName:'',
                  srcName:srcNm,
                  srcKind:'Statuseffekt',
                  srcId:`cst_${def.k}_${mod.id||''}_${ak}`
                });
              });
            }else{
              M.customSit.push({
                raw:`[Status: ${def.name}]`,
                val:absVal,
                kind:effKind==='ignore_dis'?'reduce_dis':effKind,
                sitLabel:sLbl,
                scope,
                label:sLbl,
                attrKey:attrKeyList[0]||'',
                skillId:'',
                skillName:mod.skillName||'',
                srcName:srcNm,
                srcKind:'Statuseffekt',
                srcId:`cst_${def.k}_${mod.id||''}`
              });
            }
          }else{
            attrKeyList.forEach(ak=>{
              const oneLbl=scope==='attr'&&ak?`alle ${ak}-Tests`:(mod.sitLabel||scopeLbl);
              M.advDis.push({
                raw:`${fmtSign(absVal)} Test-${effKind==='dis'?'Nachteil':effKind==='ignore_dis'?'Nachteil ignorieren':'Vorteil'} (${oneLbl})`,
                val:absVal,
                kind:effKind,
                scope,
                attrKey:ak||'',
                skillId:'',
                skillName:mod.skillName||'',
                label:oneLbl,
                srcName:srcNm,
                srcKind:'Statuseffekt'
              });
            });
          }
        }
      }else if(mod.type==='roll_twice'){
        M.rollTwice.push({
          pick:mod.pick==='highest'?'highest':'lowest',
          scope:['all','hit','defense'].includes(mod.scope)?mod.scope:'all',
          srcName:srcNm,
          icon:def.icon||'⚖️',
          statusKey:def.k
        });
      }else if(mod.type==='damage_mod'){
        const amt=toInt(mod.val,0)*(mod.perStack!==false?stacks:1);
        if(!amt) return;
        const entry={
          val:amt,
          pool:['all','lp','mlp','ap','map'].includes(mod.pool)?mod.pool:'all',
          dmgTypes:String(mod.dmgTypes||'').trim(),
          srcName:srcNm,
          icon:def.icon||'💥',
          statusKey:def.k
        };
        if(mod.dir==='incoming') M.statusDmgIn.push(entry);
        else M.statusDmgOut.push(entry);
      }else if(mod.type==='rest_rule'){
        if(mod.blockLpRegen&&!M.blockRestLp.includes(srcNm)) M.blockRestLp.push(srcNm);
        if(mod.blockMlpRegen&&!M.blockRestMlp.includes(srcNm)) M.blockRestMlp.push(srcNm);
      }else if(mod.type==='alias'&&Array.isArray(mod.keys)){
        mod.keys.forEach(refK=>{
          const rk=String(refK||'').trim();
          if(!rk) return;
          const stdDef=STATUS_DEFS.find(d=>d.k===rk);
          if(stdDef){
            if(target.statusEffects?.[rk]?.active) return;
            const refStacks=stdDef.stackable===false?1:stacks;
            const refSrc=`${srcNm} (zählt als ${stdDef.name})`;
            if(stdDef.statKey&&stdDef.baseStat){
              const sv=stdDef.hasIniChoice?(Math.abs(stdDef.baseStat)*dirSign*refStacks):(stdDef.baseStat*refStacks);
              if(sv!==0){
                if(stdDef.statKey==='lp'){ M.lpMax+=sv; M.statusLp+=sv; M.src.lpMax.push({val:sv,name:refSrc,kind:'Statuseffekt'}); }
                else if(stdDef.statKey==='mlp'){ M.mlpMax+=sv; M.statusMlp+=sv; M.src.mlpMax.push({val:sv,name:refSrc,kind:'Statuseffekt'}); }
                else if(stdDef.statKey==='dmgInPhys'){ M.statusDmgIn.push({val:sv,pool:'lp',dmgTypes:'',srcName:refSrc,icon:sv<0?'🛡️':'💥',statusKey:stdDef.k}); }
                else if(stdDef.statKey==='dmgInMent'){ M.statusDmgIn.push({val:sv,pool:'mlp',dmgTypes:'',srcName:refSrc,icon:sv<0?'🛡️':'💥',statusKey:stdDef.k}); }
                else if(stdDef.statKey==='bst'){ M.bst+=sv; M.src.bst.push({val:sv,name:refSrc,kind:'Statuseffekt'}); }
                else if(stdDef.statKey==='ini'){ M.ini+=sv; M.src.ini.push({val:sv,name:refSrc,kind:'Statuseffekt'}); }
              }
            }
            if(Array.isArray(stdDef.attrs)&&stdDef.attrs.length&&toInt(stdDef.baseAdv,0)>0){
              const av=toInt(stdDef.baseAdv,0)*refStacks;
              stdDef.attrs.forEach(ak=>{
                M.advDis.push({raw:`+${av} Test-${stdDef.isPos?'Vorteil':'Nachteil'} (${ak})`,val:av,kind:stdDef.isPos?'adv':'dis',scope:'attr',attrKey:ak,label:`alle ${ak}-Tests`,srcName:refSrc,srcKind:'Statuseffekt'});
                if(stdDef.appliesToScaling){
                  M.scaleAdvDis.push({raw:`+${av} Skalierungs-${stdDef.isPos?'Vorteil':'Nachteil'} (${ak})`,val:av,kind:stdDef.isPos?'adv':'dis',scope:'attr',attrKey:ak,label:`${ak}-Skalierungen`,srcName:refSrc,srcKind:'Statuseffekt',isScaling:true});
                }
              });
            }
          }else{
            const custDef=customStatusList.find(d=>d&&d.k===rk);
            if(custDef&&!target.statusEffects?.[rk]?.active){
              evalCustomStatusDef(custDef,custDef.stackable===false?1:stacks,`${srcNm} (zählt als ${custDef.name})`,visited,dirSign);
            }
          }
        });
      }
    });
  };
  customStatusList.forEach(def=>{
    if(!def||!def.k) return;
    const st=target.statusEffects?.[def.k];
    if(!st?.active||st.rulesPaused) return;
    const stacks=def.stackable===false?1:Math.max(1,toInt(st.stacks,1));
    evalCustomStatusDef(def,stacks,'',new Set(),normIniDir(st.iniDir,1));
  });
  M._sheetCounters=getSheetCounterTotals(target);
  M._armorEqSources=[];
  (target.armors||[]).forEach(ar=>{
    if(ar&&ar.equipped!==false&&Array.isArray(ar.tags)&&ar.tags.length){
      const arName=String(ar.name||'').trim()||'Rüstung';
      ar.tags.forEach(tg=>{
        M._armorEqSources.push(analyzeEqTagTooltip(tg,target.armorTagList,'armor',ar,target));
        const def=findEqTagDef(tg?.name,target.armorTagList,target);
        if(!Array.isArray(def?.mods)||!def.mods.length) return;
        const xVal=toInt(tg?.x,1);
        const tagLbl=fmtTagLabel(tg?.name||'',hasTagX(tg?.name||'')?xVal:tg?.x);
        const srcNm=`${arName} • ${tagLbl}`;
        def.mods.forEach(m=>{
          if(!m||m.type!=='stat'||!m.target) return;
          const t=String(m.target).trim();
          const rawV=t==='moveBase'?toFlt(m.val,0):toInt(m.val,0);
          const v=m.perX?rawV*xVal:rawV;
          if(!v) return;
          if(t==='ALL_ATTR'){
            ATTRS.forEach(a=>{M[a.k]+=v;M.src[a.k].push({val:v,name:srcNm,kind:'Rüstungs-Tag'});});
          }else if(t.startsWith('ex_')){
            const exId=t.slice(3);
            if(M.extraSec[exId]!==undefined){
              M.extraSec[exId]+=v;
              if(!M.src[t]) M.src[t]=[];
              M.src[t].push({val:v,name:srcNm,kind:'Rüstungs-Tag'});
            }
          }else if(M[t]!==undefined){
            M[t]+=v;
            if(!M.src[t]) M.src[t]=[];
            M.src[t].push({val:v,name:srcNm,kind:'Rüstungs-Tag'});
          }
        });
      });
    }
  });
  const procEqMods=(list,srcKind,fallbackName,isInv=false)=>{
    (list||[]).forEach(it=>{
      if(!it) return;
      if(isInv){
        if(it.linkedEq||it.equipped!==true) return;
      }else if(it.equipped===false){
        return;
      }
      if(!Array.isArray(it.eqMods)||!it.eqMods.length) return;
      const srcNm=String(it.name||'').trim()||fallbackName;
      it.eqMods.forEach(em=>{
        if(!em||!em.target) return;
        const t=String(em.target).trim();
        if(em.kind==='stat'){
          const v=t==='moveBase'?toFlt(em.val,0):toInt(em.val,0);
          if(!v) return;
          if(t==='ALL_ATTR'){
            ATTRS.forEach(a=>{M[a.k]+=v;M.src[a.k].push({val:v,name:srcNm,kind:srcKind});});
          }else if(t.startsWith('ex_')){
            const exId=t.slice(3);
            if(M.extraSec[exId]!==undefined){
              M.extraSec[exId]+=v;
              if(!M.src[t]) M.src[t]=[];
              M.src[t].push({val:v,name:srcNm,kind:srcKind});
            }
          }else if(M[t]!==undefined){
            M[t]+=v;
            if(!M.src[t]) M.src[t]=[];
            M.src[t].push({val:v,name:srcNm,kind:srcKind});
          }
        }else if(em.kind==='adv'||em.kind==='dis'){
          const v=Math.max(0,Math.abs(toInt(em.val,0)));
          if(!v) return;
          const isSit=Boolean(em.situational);
          const itemKindTag=isInv?'inv':(srcKind==='Waffe'?'weapon':'armor');
          const pushTarget=(entry)=>{
            if(isSit){
              const sLbl=String(em.sitLabel||'').trim()||`${srcNm}: ${entry.label}`;
              M.customSit.push({...entry,sitLabel:sLbl,itemKind:itemKindTag,itemId:it.id||'',srcId:`eq_${it.id||''}_${em.id||''}`});
            }else{
              M.advDis.push(entry);
            }
          };
          if(t.startsWith('attr:')){
            const ak=t.slice(5);
            if(ATTRS.some(a=>a.k===ak)){
              pushTarget({raw:`${fmtSign(v)} ${em.kind==='dis'?'Nachteil':'Vorteil'} (${ak})`,val:v,kind:em.kind,scope:'attr',attrKey:ak,label:`${ak}-Tests`,srcName:srcNm,srcKind});
            }
          }else if(t.startsWith('skill:')){
            const sid=t.slice(6);
            const sk=(target.skills||[]).find(s=>s&&s.id===sid);
            const sn=sk?String(sk.name||'').trim():String(em.targetLabel||'Fertigkeit').trim();
            pushTarget({raw:`${fmtSign(v)} ${em.kind==='dis'?'Nachteil':'Vorteil'} (${sn})`,val:v,kind:em.kind,scope:'skill',skillId:sk?sk.id:sid,skillName:sn,label:sn,srcName:srcNm,srcKind});
          }else if(t.startsWith('scope:')){
            const sc=t.slice(6);
            const scLbl=({all:'Alle Proben',hit:'Trefferwürfe',hit_melee:'Nahkampf-Treffer',hit_ranged:'Fernkampf-Treffer',defense:'Abwehr/Parieren/Blocken',parry:'Parieren',block:'Blocken',dodge:'Ausweichen'})[sc]||sc;
            pushTarget({raw:`${fmtSign(v)} ${em.kind==='dis'?'Nachteil':'Vorteil'} (${scLbl})`,val:v,kind:em.kind,scope:sc,label:scLbl,srcName:srcNm,srcKind});
          }
        }
      });
    });
  };
  procEqMods(target.armors,'Rüstung','Rüstung',false);
  procEqMods(target.weapons,'Waffe','Waffe',false);
  procEqMods(target.inventory,'Ausrüstung','Gegenstand',true);
  _modsCacheMap.set(target,M);
  if(!_modsCacheQueued){_modsCacheQueued=true;queueMicrotask(()=>{_modsCacheMap=new WeakMap();_modsCacheQueued=false;});}
  return M;
}
export const fmtSrcLines=(M,k)=>(M.src?.[k]||[]).map(s=>`• ${s.name} (${s.kind}): ${fmtSign(s.val)}`).join('\n');

export function findEqTagDef(name,primaryList,sheet=S){
  const low=String(name||'').trim().toLowerCase();
  for(const lst of [primaryList,sheet.weaponTagList,sheet.ammoTagList,sheet.armorTagList]){
    const f=(lst||[]).find(t=>t&&t.name.toLowerCase()===low);
    if(f&&(f.desc||(Array.isArray(f.mods)&&f.mods.length))) return f;
  }
  return (primaryList||[]).find(t=>t&&t.name.toLowerCase()===low)||null;
}
export function getArmorTagProtBonus(ar,dmgOpt,pool='lp',sheet=S){
  const out={grp:0,spec:0,notes:[]};
  if(!ar||!Array.isArray(ar.tags)||!ar.tags.length) return out;
  const targetList=Array.isArray(sheet?.armorTagList)?sheet.armorTagList:S.armorTagList;
  ar.tags.forEach(tg=>{
    if(!tg||!tg.name) return;
    const def=findEqTagDef(tg.name,targetList,sheet);
    if(!Array.isArray(def?.mods)||!def.mods.length) return;
    const xVal=toInt(tg.x,1);
    const tagLbl=fmtTagLabel(tg.name,hasTagX(tg.name)?xVal:tg.x);
    def.mods.forEach(m=>{
      if(!m||m.type!=='prot_mod') return;
      const v=m.perX?toInt(m.val,0)*xVal:toInt(m.val,0);
      if(!v) return;
      if(pool==='mlp'){
        if(m.target==='mental'){out.spec+=v;out.notes.push(`${tagLbl} ${fmtSign(v)}`);}
        return;
      }
      if(m.target==='grp'){
        out.grp+=v;out.notes.push(`${tagLbl} ${fmtSign(v)} gRP`);
      }else if(m.target==='all_phys'&&(dmgOpt?.key==='cut'||dmgOpt?.key==='pierce'||dmgOpt?.key==='impact'||dmgOpt?.key==='impact_cut'||dmgOpt?.key==='impact_pierce')){
        out.spec+=v;out.notes.push(`${tagLbl} ${fmtSign(v)}`);
      }else if(m.target==='cut'&&(dmgOpt?.key==='cut'||dmgOpt?.key==='impact_cut')){
        out.spec+=v;out.notes.push(`${tagLbl} ${fmtSign(v)}`);
      }else if(m.target==='pierce'&&(dmgOpt?.key==='pierce'||dmgOpt?.key==='impact_pierce')){
        out.spec+=v;out.notes.push(`${tagLbl} ${fmtSign(v)}`);
      }else if(m.target==='impact'&&(dmgOpt?.key==='impact'||dmgOpt?.key==='impact_cut'||dmgOpt?.key==='impact_pierce')){
        out.spec+=v;out.notes.push(`${tagLbl} ${fmtSign(v)}`);
      }else if(m.target==='custom'&&dmgOpt?.isCustom){
        const cLow=String(dmgOpt.customLabel||'').trim().toLowerCase();
        const mLow=String(m.dmgType||'').trim().toLowerCase();
        if(cLow&&mLow&&cLow===mLow){out.spec+=v;out.notes.push(`${tagLbl} ${fmtSign(v)}`);}
      }
    });
  });
  return out;
}
export const RE_OPP_DEF=/\b(?:gegnerisch\w*\s+(?:abwehr|parade|parieren|block|ausweich|verteidigung)\w*|(?:abwehr|parade|parieren|block(?:en)?|ausweich|verteidigung)(?:[-\s]*(?:und|oder|\/|,)[-\s]*(?:abwehr|parade|parieren|block(?:en)?|ausweich)\w*)?(?:versuche?n?|tests?|proben?|w(?:ü|ue)rfe?n?)?\s+(?:des\s+(?:gegners|ziels|feindes)|(?:haben\s+|sind\s+|erhalten\s+|bekommen\s+)?gegen\s+(?:diese[n]?|die|den)\s+(?:waffe|angriff|schuss|treffer|munition|bolzen|pfeil|attacke)))/i;
export const RE_OPP_ATK=/\b(?:gegnerisch\w*\s+(?:angriff\w*|trefferw(?:ü|ue)rf\w*|attacke\w*|sch(?:ü|ue)ss\w*)|(?:angriff\w*|trefferw(?:ü|ue)rf\w*|attacke\w*)\s+(?:des\s+gegners|(?:haben\s+|sind\s+)?gegen\s+(?:dich|den\s+tr[äa]ger|diese\s+r[üu]stung)))/i;
export const RE_OPP_DETECT=/\btests?,?\s+um\s+(?:dich|den\s+sch[üu]tzen|den\s+angreifer|den\s+tr[äa]ger|sie)\s+zu\s+(?:entdecken|bemerken|h[öo]ren|finden|orten)/i;
export const RE_EQ_ROLL_MOD=/([+-]?\d+)\s+auf\s+das\s+w(?:ü|ue)rfelergebnis/i;
export const RE_EQ_NEG_THROW=/(?:keine[n]?|ohne)\s+nachteil\w*[\s\S]*?(?:waffenwerfen|werfen\s+dieser\s+waffe|beim\s+werfen)|(?:beim\s+werfen|waffenwerfen)[\s\S]*?(?:keine[n]?|ohne)\s+nachteil/i;
export const RE_EQ_RED_MM1=/nachteil\w*[\s\S]*?(?:nahkampf|reiten|raumverh[äa]ltnis\w*|beengt\w*)[\s\S]*?(?:um\s+(\d+|\bein\w*\b|\bzwei\b|\bdrei\b|\bvier\b|\bfünf\b)\s+)?(?:verringert|reduziert|ignoriert|aufgehoben)/i;
export const RE_EQ_RED_MM2=/(?:verringert|reduziert)\s+nachteil\w*[\s\S]*?(?:nahkampf|reiten)[\s\S]*?um\s+(\d+|\bein\w*\b|\bzwei\b|\bdrei\b)/i;
export const RE_EQ_THRUST_GRIP=/sto(?:ß|ss)ende\s+attacken[\s\S]*?ignorieren[\s\S]*?langsam\s*\(\s*(\d+)\s*\)/i;
export const RE_EQ_CRIT1=/kritische[n]?\s+(?:ziffer|wert|bereich)[^.!;\n]*?(?:um\s+([+-]?\d+|\bein\w*\b|\bzwei\b|\bdrei\b|\bvier\b|\bfünf\b)\s*(?:erh[öo]ht|gesteigert|verbessert)|([+-]\d+))/i;
export const RE_EQ_CRIT2=/(?:erh[öo]ht|steigert|verbessert)\s+die\s+kritische[n]?\s+(?:ziffer|wert)[^.!;\n]*?um\s+([+-]?\d+|\bein\w*\b|\bzwei\b|\bdrei\b)/i;
export const RE_SIT_MM=/(?:sch(?:ü|ue)ssen?\s+im\s+(?:verwickelten\s+)?nahkampf|angreifen\s+im\s+nahkampf|im\s+verwickelten\s+nahkampf|beim\s+reiten|eingeschr[äa]nkten\s+raumverh[äa]ltnis\w*|beengten\s+r[äa]um\w*)/i;
export const RE_SIT_COVER=/\b(?:aus\s+(?:der\s+|schwerer\s+)?deckung(?:\s+heraus)?|in\s+deckung|hinter\s+deckung)\b/i;
export const RE_SIT_COLD=/\b(?:gegen|bei)\s+k[äa]lte\b/i;
export const RE_SIT_THROW=/\b(?:beim\s+werfen|waffenwerfen|waffenwurf|geworfen\w*)\b/i;
export const RE_SIT_1H=/\b(?:einh[äa]ndig\w*\s+f[üu]hr\w*|beim\s+einh[äa]ndigen)\b/i;
export const RE_SIT_2H=/\b(?:zweih[äa]ndig\w*\s+f[üu]hr\w*|beim\s+zweih[äa]ndigen)\b/i;
export const RE_SIT_GENERIC=/\b(?:wenn|falls|solange|sofern|sobald|bei\s+(?:dunkelheit|nacht|regen|sturm|hitze|k[äa]lte|[üu]berraschung|ersch[öo]pfung|schlechter\s+sicht)|im\s+wasser|unter\s+wasser|im\s+liegen|liegend|kniend|aus\s+dem\s+hinterhalt|gegen\s+(?:gepanzerte|ungepanzerte|gro(?:ß|ss)e|kleine|berittene|fliegende|[üu]berraschte)|auf\s+(?:kurze|weite|gro(?:ß|ss)e|maximale|extreme)\s+(?:distanz|reichweite|entfernung))\b/i;
export const RE_VN=/(?:um\s+)?([+-]?\d+|\bein(?:en|em|er)?\b|\bzwei\b|\bdrei\b|\bvier\b|\bfünf\b)\s+(Vorteil(?:e|en)?|Nachteil(?:e|en)?)\b/gi;
export function analyzeEqTagTooltip(tg,tagList,itemKind='weapon',itemObj=null,sheet=S){
  const res={mods:[],crits:[],counters:[],rollMods:[]};
  if(!tg||!tg.name) return res;
  const rawName=String(tg.name||'').trim(), baseName=rawName.replace(/\(\s*X\s*\)/i,'').trim(), baseLow=baseName.toLowerCase();
  const xVal=toInt(tg.x,1), tagLbl=fmtTagLabel(rawName,hasTagX(rawName)?xVal:tg.x);
  const def=findEqTagDef(rawName,tagList,sheet), rawDesc=String(def?.desc||'').trim();
  const srcLabel=itemObj?String(itemObj.name||'').trim()||({weapon:'Waffe',ammo:'Munition',armor:'Rüstung'}[itemKind]||'Gegenstand'):tagLbl;
  const srcKind={weapon:'Waffen-Tag',ammo:'Munitions-Tag',armor:'Rüstungs-Tag'}[itemKind]||'Tag';
  const structRollMods=Array.isArray(def?.mods)?def.mods.filter(m=>m&&m.type==='roll_mod'):[];
  if(structRollMods.length){
    const scLblMap={all:'Alle Proben',hit:'Trefferwürfe',defense:'Abwehr',dodge:'Ausweichen',parry:'Parieren',block:'Blocken'};
    structRollMods.forEach((m,mi)=>{
      const rawV=toInt(m.val,0);
      const effV=m.perX?rawV*xVal:rawV;
      if(!effV) return;
      const scope=m.scope||'all';
      const baseEntry={scope,tagLbl,tagBaseLow:baseLow,srcName:`${srcLabel} • ${tagLbl}`,srcKind};
      if(scope==='attr') baseEntry.attrKey=m.attrKey||'GW';
      else if(scope==='skill') baseEntry.skillName=m.skillName||'';
      if(m.kind==='rollmod'){
        res.rollMods.push({...baseEntry,val:effV});
      }else if(m.kind==='crit'){
        res.crits.push({...baseEntry,val:effV});
      }else{
        const absV=Math.abs(effV);
        const kind=m.kind==='dis'?'dis':'adv';
        const lbl=scope==='attr'?`${baseEntry.attrKey}-Tests`:(scope==='skill'?(baseEntry.skillName||'Fertigkeit'):(scLblMap[scope]||scope));
        const modObj={...baseEntry,val:absV,kind,label:lbl};
        if(m.situational){
          modObj.sitKey=`artag_${m.id||mi}_${baseLow}`;
          modObj.sitLabel=m.sitLabel||`🛡️ ${tagLbl} (${lbl})`;
        }
        res.mods.push(modObj);
      }
    });
    return res;
  }
  if(!rawDesc) return res;
  let txt=rawDesc.replace(/(?:1\s+(?:Vorteil|Nachteil)\s*)?\(\s*bzw\.\s*X\s+(Vorteil(?:e|en)?|Nachteil(?:e|en)?)\s*\)/gi,(_,w)=>`${xVal} ${w}`);
  txt=txt.replace(/\(\s*X\s*\)/gi,`(${xVal})`).replace(/\bX\b/g,String(xVal));
  const sents=txt.split(/(?<=[.!])\s+|\n+/).map(s=>s.trim()).filter(Boolean);
  sents.forEach(sent=>{
    if(baseLow==='schwungvoll'||RE_EQ_ROLL_MOD.test(sent)){
      const rmM=sent.match(RE_EQ_ROLL_MOD);
      const rv=rmM?toInt(rmM[1],xVal):xVal;
      if(rv) res.rollMods.push({val:rv,scope:itemKind==='armor'?'all':'hit',tagLbl,srcName:`${srcLabel} • ${tagLbl}`,srcKind});
      return;
    }
    if(RE_EQ_NEG_THROW.test(sent)){
      res.counters.push({counterKey:'negate_throw_dis',val:99,tagLbl,srcLabel,srcKind});
      return;
    }
    let cm;
    if((cm=sent.match(RE_EQ_RED_MM1))||(cm=sent.match(RE_EQ_RED_MM2))){
      res.counters.push({counterKey:'reduce_melee_mount',val:cm[1]?Math.max(1,parseAdvNumVal(cm[1])):xVal,tagLbl,srcLabel,srcKind});
      return;
    }
    if((cm=sent.match(RE_EQ_THRUST_GRIP))){
      res.counters.push({counterKey:'thrust_grip',val:Math.max(1,toInt(cm[1],1)),tagLbl,srcLabel,srcKind});
      return;
    }
    let crM=sent.match(RE_EQ_CRIT1)||sent.match(RE_EQ_CRIT2);
    if(crM){
      const cv=parseAdvNumVal(crM[1]||crM[2]);
      if(cv){
        let cScope=(itemKind==='armor'&&baseLow!=='tödlich'&&!/trefferw|angriff|attacke/i.test(sent))?'all':'hit';
        if(/\bparade\w*|\bparieren\b/i.test(sent)) cScope='parry';
        else if(/\bblock\w*/i.test(sent)) cScope='block';
        else if(/\bausweich\w*/i.test(sent)) cScope='dodge';
        else if(/\babwehr\w*/i.test(sent)) cScope='defense';
        res.crits.push({val:cv,scope:cScope,tagLbl,srcName:`${srcLabel} • ${tagLbl}`,srcKind});
      }
    }
    if(/\b(?:keine[n]?|ohne)\s+(?:vorteil|nachteil)/i.test(sent)) return;
    if(/nachteil\w*[^.!;\n]*?\b(?:verringert|reduziert|ignoriert|entfallen|entf[äa]llt|aufgehoben)\b/i.test(sent)) return;
    const isOppDef=RE_OPP_DEF.test(sent), isOppAtk=!isOppDef&&RE_OPP_ATK.test(sent), isOppDetect=!isOppDef&&!isOppAtk&&RE_OPP_DETECT.test(sent);
    let sitKey='', sitLabel='', autoGrip='';
    if(RE_SIT_MM.test(sent)){
      sitKey='melee_mount'; sitLabel='Im Nahkampf/Reiten';
    }else if(RE_SIT_COVER.test(sent)){
      sitKey='cover'; sitLabel='Aus Deckung';
    }else if(RE_SIT_COLD.test(sent)){sitKey='cold';sitLabel='❄️ Gegen Kälte';
    }else if(RE_SIT_THROW.test(sent)){
      sitKey='throw'; sitLabel=`Waffenwurf (${baseName})`;
    }else if(RE_SIT_1H.test(sent)){
      if(itemObj?.grip==='1h') autoGrip='active';
      else if(itemObj?.grip==='2h') autoGrip='inactive';
      else{sitKey='grip_1h';sitLabel=`Einhändig (${baseName})`;}
    }else if(RE_SIT_2H.test(sent)){
      if(itemObj?.grip==='2h') autoGrip='active';
      else if(itemObj?.grip==='1h') autoGrip='inactive';
      else{sitKey='grip_2h';sitLabel=`Zweihändig (${baseName})`;}
    }else if(!isOppDef&&!isOppAtk&&RE_SIT_GENERIC.test(sent)){
      sitKey='sit_'+baseLow.replace(/[^a-z0-9äöüß]+/g,'_'); sitLabel=`${tagLbl} (situativ)`;
    }
    if(autoGrip==='inactive') return;
    let scope=itemKind==='armor'?'all':'hit', label=itemKind==='armor'?'Rüstungs-Effekt':'Trefferwurf', skillName='', attrKey='', skillCandidates=null, oppDefSubScope='';
    if(isOppDef){
      scope='hit'; label='Gegner-Abwehr → Trefferwurf';
      if(/\b(?:parade|parieren)\w*[\s,/-]+(?:und|oder)\s+block\w*/i.test(sent)) oppDefSubScope='parry_block';
      else if(/\bparade\w*|\bparieren\b/i.test(sent)) oppDefSubScope='parry';
      else if(/\bblock\w*/i.test(sent)) oppDefSubScope='block';
      else if(/\bausweich\w*/i.test(sent)) oppDefSubScope='dodge';
      else oppDefSubScope='defense';
    }else if(isOppAtk){
      scope='defense'; label='Gegner-Angriff → Abwehr';
    }else if(isOppDetect){
      scope='stealth_detect'; label='Entdecken / Heimlichkeit'; skillCandidates=['heimlichkeit','schleichen','verbergen','verstecken'];
    }else if(/\b(?:parade|parieren)\w*[\s,/-]+(?:und|oder)\s+block\w*/i.test(sent)){
      scope='parry_block'; label='Parieren/Blocken';
    }else if(/\b(?:parade(?:versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?)?|parieren(?:s|versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?)?)\b/i.test(sent)){
      scope='parry'; label='Parieren';
    }else if(/\b(?:block(?:en|versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?|f[äa]hig)?|schildblock)\b/i.test(sent)){
      scope='block'; label='Blocken';
    }else if(/\b(?:ausweichen(?:s)?|ausweich(?:versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?|manöver|manoever)?)\b/i.test(sent)){
      scope='dodge'; label='Ausweichen';
    }else if(/\b(?:abwehr(?:versuche?n?|proben?|tests?|w(?:ü|ue)rfe?n?)?|verteidigungs?\w*)\b/i.test(sent)){
      scope='defense'; label='Abwehr/Parieren/Blocken';
    }else if(/\b(?:verstecken|verbergen)\b/i.test(sent)){
      scope='skill_multi'; label='Verstecken/Verbergen'; skillCandidates=['verstecken','verbergen','heimlichkeit','fingerfertigkeit'];
    }else{
      let matchedCustom=false;
      const skSorted=[...(sheet.skills||[])].filter(s=>s&&String(s.name||'').trim()).sort((a,b)=>b.name.trim().length-a.name.trim().length);
      for(const sk of skSorted){
        const sn=sk.name.trim(), reSk=new RegExp('(?:^|[^a-zA-ZäöüÄÖÜß])'+escReStr(sn)+'(?:[-\\s]*(?:proben?|tests?|w(?:ü|ue)rfe?n?|wurf))?(?![a-zA-ZäöüÄÖÜß])','i');
        if(reSk.test(sent)){scope='skill';skillName=sn;label=sn;matchedCustom=true;break;}
      }
      if(!matchedCustom){
        for(const a of ATTRS){
          const nAlt=a.n.replace(/ä/g,'(?:ä|ae)').replace(/ö/g,'(?:ö|oe)').replace(/ü/g,'(?:ü|ue)');
          const reAt=new RegExp('(?:\\['+a.k+'\\]|\\b'+nAlt+'(?:s)?(?:[-\\s]*(?:proben?|tests?|w(?:ü|ue)rfe?n?))?|\\b'+a.k+'[-\\s]+(?:proben?|tests?|w(?:ü|ue)rfe?n?))(?![a-zA-ZäöüÄÖÜß])','i');
          if(reAt.test(sent)){scope='attr';attrKey=a.k;label=`${a.k} (${a.n})`;matchedCustom=true;break;}
        }
      }
      if(!matchedCustom){
        if(itemKind==='armor'){
          if(/\bfernkampf\w*|\bsch(?:ü|ue)ss\w*/i.test(sent)){scope='hit_ranged';label='Fernkampf-Trefferwürfe';}
          else if(/\bnahkampf\w*/i.test(sent)&&!sitKey){scope='hit_melee';label='Nahkampf-Trefferwürfe';}
          else if(/\btrefferw(?:ü|ue)rf\w*|\bangriff\w*/i.test(sent)){scope='hit';label='Trefferwürfe';}
          else{scope='all';label='Alle Proben';}
        }else{
          scope='hit'; label='Trefferwurf';
        }
      }
    }
    RE_VN.lastIndex=0;
    let vm;
    while((vm=RE_VN.exec(sent))!==null){
      const pre=sent.slice(Math.max(0,vm.index-12),vm.index);
      if(/\b(?:kein|keine|keinen|keinem|ohne)\s*$/i.test(pre)) continue;
      const v=Math.abs(parseAdvNumVal(vm[1]));
      if(!v) continue;
      const rawKind=/^nachteil/i.test(vm[2])?'dis':'adv';
      const effKind=(isOppDef||isOppAtk||isOppDetect)?(rawKind==='dis'?'adv':'dis'):rawKind;
      res.mods.push({
        val:v,
        kind:effKind,
        scope,
        isOppDef,
        oppDefSubScope,
        label:sitKey?`${sitLabel}`:label,
        skillName,
        skillCandidates,
        attrKey,
        sitKey,
        sitLabel,
        tagBaseLow:baseLow,
        tagLbl,
        srcName:`${srcLabel} • ${tagLbl}`,
        srcKind
      });
    }
  });
  return res;
}
export function formatTagW3Preview(tagList,name,x,sheet=S){
  const r=analyzeEqTagTooltip({name,x:x??'1'},tagList,'weapon',null,sheet);
  const parts=[];
  r.mods.forEach(m=>{parts.push(`${fmtSign(m.val)} ${m.kind==='dis'?'Nachteil(e)':'Vorteil(e)'} (${m.sitKey?'Situativ: '+m.sitLabel:m.label})`);});
  r.crits.forEach(c=>{parts.push(`Kritische Ziffer ${fmtSign(c.val)} (${c.scope==='all'?'Alle Proben':c.scope==='parry'?'Parieren':c.scope==='block'?'Blocken':c.scope==='dodge'?'Ausweichen':'Trefferwurf'})`);});
  (r.rollMods||[]).forEach(rm=>{parts.push(`Würfelergebnis ${fmtSign(rm.val)} (${rm.scope==='all'?'Alle Proben':'Trefferwurf'})`);});
  r.counters.forEach(c=>{
    if(c.counterKey==='reduce_melee_mount') parts.push(`Reduziert Nahkampf-/Reiten-Nachteile um ${c.val}`);
    else if(c.counterKey==='negate_throw_dis') parts.push(`Kein Nachteil beim Waffenwurf`);
    else if(c.counterKey==='thrust_grip') parts.push(`Situativ: Ignoriert Langsam (${c.val}) bei Stoßattacken`);
  });
  if(/^mehrfachschuss\b/i.test(String(name||'').trim())){
    const mx=Math.max(1,toInt(x,1));
    parts.push(`Schadensrechner: +1 Schaden alle ${mx} EG (⌊EG / ${mx}⌋)`);
  }
  return parts.length?`\n⚡ Würfelassistent: ${parts.join(' • ')}`:'';
}
export const RE_CNT_MOB_NM=/mobiler\s+sch[üu]tze/i;
export const RE_CNT_MOB_NUM=/\((\d+)\)|\b(\d+)\b/;
export const RE_CNT_RED_MM=/nachteil\w*[\s\S]{0,80}?(?:nahkampf|reiten)[\s\S]{0,60}?(?:um\s+(\d+|\bein\w*\b|\bzwei\b|\bdrei\b)\s+)?(?:verringert|reduziert|ignoriert)/i;
export const RE_CNT_AERO_NM=/\baerodynamisch\b/i;
export const RE_CNT_AERO_TXT=/(?:keine[n]?|ohne)\s+nachteil\w*[\s\S]{0,60}?(?:waffenwerfen|beim\s+werfen)/i;
export function getSheetCounterTotals(sheet=S){
  let redMeleeMount=0, negThrow=false;
  const scanText=(nm,tx)=>{
    const combined=`${nm||''}\n${stripHtml(tx||'')}`;
    let m;
    if(RE_CNT_MOB_NM.test(nm||'')){
      const nmM=String(nm||'').match(RE_CNT_MOB_NUM);
      redMeleeMount+=nmM?Math.max(1,toInt(nmM[1]||nmM[2],1)):1;
    }else if((m=combined.match(RE_CNT_RED_MM))){
      redMeleeMount+=m[1]?Math.max(1,parseAdvNumVal(m[1])):1;
    }
    if(RE_CNT_AERO_NM.test(nm||'')||RE_CNT_AERO_TXT.test(combined)) negThrow=true;
  };
  [...(sheet.powers||[]),...(sheet.augments||[])].forEach(it=>{if(it&&it.applyMods!==false)scanText(it.name,`${it.effects||''}\n${it.rules||''}`);});
  return {redMeleeMount,negThrow};
}

export function getAdvDisForContext(ctx={},M=null,sheet=S){
  const target=sheet||S;
  const mods=M||calcActiveMods(target);
  const list=mods.advDis||[];
  const w=ctx.weaponId?(target.weapons||[]).find(x=>x.id===ctx.weaponId):null;
  const sh=ctx.shieldId?(target.armors||[]).find(x=>x&&x.id===ctx.shieldId&&isArmorShield(x)):null;
  const rawCat=ctx.wRollCat||(w?'Trefferwurf':sh?'Blocken':'Normaler Test');
  const cat=rawCat==='Parade'?'Parieren':rawCat;
  const oppDefCat=ctx.oppDefenseCat?(ctx.oppDefenseCat==='Parade'?'Parieren':ctx.oppDefenseCat):'';
  const effSkillId=ctx.skillId||(w?.skillId)||(sh?.skillId)||null;
  const sk=effSkillId?(target.skills||[]).find(x=>x.id===effSkillId):null;
  const skNameLow=sk?String(sk.name||'').trim().toLowerCase():'';
  const skBaseLow=skNameLow.replace(/\s*\([^)]*\)\s*$/,'').trim();
  const ak=ctx.attrKey||(sk?sk.linkedAttr:null)||(w?getWeaponRollMeta(w,mods,target).attrKey:null)||(sh?getShieldRollMeta(sh,mods,target).attrKey:null);
  const isNormTest=cat==='Normaler Test';
  const isSkDodge=Boolean(skNameLow==='ausweichen'||skBaseLow==='ausweichen');
  const isSkParry=Boolean(skNameLow==='parieren'||skBaseLow==='parieren'||skNameLow==='parade'||skBaseLow==='parade');
  const isSkBlock=Boolean(skNameLow==='blocken'||skBaseLow==='blocken'||skNameLow==='schildblock'||skBaseLow==='schildblock');
  const isSkDefense=Boolean(isSkDodge||isSkParry||isSkBlock||skNameLow==='abwehr'||skBaseLow==='abwehr');
  const matchesScope=e=>{
    if(e.isOppDef&&oppDefCat){
      if(cat!=='Trefferwurf') return false;
      const sub=e.oppDefSubScope||'defense';
      if(sub==='parry') return oppDefCat==='Parieren';
      if(sub==='parry_block') return oppDefCat==='Parieren'||oppDefCat==='Blocken';
      if(sub==='block') return oppDefCat==='Blocken';
      if(sub==='dodge') return oppDefCat==='Ausweichen';
      return oppDefCat==='Parieren'||oppDefCat==='Blocken'||oppDefCat==='Ausweichen'||oppDefCat==='Abwehr';
    }
    if(e.scope==='all') return true;
    if(e.scope==='hit') return cat==='Trefferwurf';
    if(e.scope==='hit_melee') return cat==='Trefferwurf'&&(w?w.wType!=='ranged':sh?true:(skNameLow!=='fernkampf'&&skBaseLow!=='fernkampf'));
    if(e.scope==='hit_ranged') return cat==='Trefferwurf'&&(w?w.wType==='ranged':sh?false:(skNameLow==='fernkampf'||skBaseLow==='fernkampf'));
    if(e.scope==='defense') return cat==='Parieren'||cat==='Blocken'||cat==='Ausweichen'||cat==='Abwehr'||(isNormTest&&isSkDefense);
    if(e.scope==='parry_block') return cat==='Parieren'||cat==='Blocken'||(isNormTest&&(isSkParry||isSkBlock));
    if(e.scope==='parry') return cat==='Parieren'||(isNormTest&&isSkParry);
    if(e.scope==='block') return cat==='Blocken'||(isNormTest&&isSkBlock);
    if(e.scope==='dodge') return cat==='Ausweichen'||(isNormTest&&isSkDodge);
    if(e.scope==='attr') return Boolean(ak&&e.attrKey===ak);
    if(e.scope==='skill'){
      if(e.skillId&&sk&&e.skillId===sk.id) return true;
      const tLow=String(e.skillName||'').trim().toLowerCase();
      return Boolean(tLow&&skNameLow&&(skNameLow===tLow||(!tLow.includes('(')&&skBaseLow===tLow)));
    }
    if((e.scope==='skill_multi'||e.scope==='stealth_detect')&&Array.isArray(e.skillCandidates)){
      return Boolean(skNameLow&&e.skillCandidates.some(c=>skNameLow.includes(c)||skBaseLow===c));
    }
    return false;
  };
  let autoAdv=0,autoDis=0,ignoreDisTotal=0;
  const src=[];
  list.forEach(e=>{
    if(matchesScope(e)&&e.val){
      if(e.kind==='dis'){ autoDis+=e.val; src.push(e); }
      else if(e.kind==='ignore_dis'){ ignoreDisTotal+=e.val; src.push({...e,kind:'dis',val:-e.val}); }
      else { autoAdv+=e.val; src.push(e); }
    }
  });
  const sitActive=ctx.sitActive||{};
  const eqSources=[];
  if(w){
    (w.tags||[]).forEach(tg=>eqSources.push(analyzeEqTagTooltip(tg,target.weaponTagList,'weapon',w,target)));
    const linkedAmmo=w.wType==='ranged'?getEffectiveWeaponAmmo(w,target):null;
    if(linkedAmmo){
      (linkedAmmo.tags||[]).forEach(tg=>eqSources.push(analyzeEqTagTooltip(tg,target.ammoTagList,'ammo',linkedAmmo,target)));
    }
  }
  if(Array.isArray(mods._armorEqSources)){
    mods._armorEqSources.forEach(es=>eqSources.push(es));
  }else{
    (target.armors||[]).filter(ar=>ar&&ar.equipped!==false&&Array.isArray(ar.tags)&&ar.tags.length).forEach(ar=>{
      ar.tags.forEach(tg=>eqSources.push(analyzeEqTagTooltip(tg,target.armorTagList,'armor',ar,target)));
    });
  }
  if(sh&&sh.equipped===false&&Array.isArray(sh.tags)&&sh.tags.length){
    sh.tags.forEach(tg=>eqSources.push(analyzeEqTagTooltip(tg,target.armorTagList,'armor',sh,target)));
  }
  const sheetCnt=mods._sheetCounters||getSheetCounterTotals(target);
  let redMeleeMount=sheetCnt.redMeleeMount, negThrow=sheetCnt.negThrow, thrustGripVal=0;
  eqSources.forEach(es=>{
    es.counters.forEach(c=>{
      if(c.counterKey==='reduce_melee_mount') redMeleeMount+=c.val;
      else if(c.counterKey==='negate_throw_dis') negThrow=true;
      else if(c.counterKey==='thrust_grip') thrustGripVal=Math.max(thrustGripVal,c.val);
    });
  });
  let autoCrit=0, langsamDisTotal=0, autoRollMod=0;
  const critSrc=[], rollModSrc=[], sitMap=new Map();
  (mods.crits||[]).forEach(cr=>{
    if(matchesScope(cr)&&cr.val){autoCrit+=cr.val;critSrc.push(cr);}
  });
  const addSitOpt=(key,opt)=>{
    if(!sitMap.has(key)) sitMap.set(key,{sitKey:key,sitLabel:opt.sitLabel,adv:0,dis:0,rawDis:0,reduceDis:0,counterNote:'',items:[]});
    const g=sitMap.get(key);
    if(opt.kind==='reduce_dis') g.reduceDis+=opt.val;
    else if(opt.kind==='dis'){g.dis+=opt.val;g.rawDis+=opt.val;}
    else g.adv+=opt.val;
    if(opt.counterNote) g.counterNote=opt.counterNote;
    g.items.push(opt);
  };
  eqSources.forEach(es=>{
    es.crits.forEach(cr=>{
      if(matchesScope(cr)&&cr.val){autoCrit+=cr.val;critSrc.push(cr);}
    });
    (es.rollMods||[]).forEach(rm=>{if(matchesScope(rm)&&rm.val){autoRollMod+=rm.val;rollModSrc.push(rm);}});
    es.mods.forEach(m=>{
      if(!matchesScope(m)||!m.val) return;
      if(m.sitKey){
        addSitOpt(m.sitKey,m);
      }else{
        if(m.kind==='dis'){
          autoDis+=m.val;
          if(m.tagBaseLow==='langsam') langsamDisTotal+=m.val;
        }else autoAdv+=m.val;
        src.push(m);
      }
    });
  });
  if(sitMap.has('melee_mount')&&redMeleeMount>0){
    const g=sitMap.get('melee_mount');
    const oldDis=g.dis;
    g.dis=Math.max(0,oldDis-redMeleeMount);
    g.counterNote=`${oldDis} − ${redMeleeMount} Mobiler Schütze`;
  }
  if(w&&cat==='Trefferwurf'&&w.wType!=='ranged'){
    const wNm=String(w.name||'').trim()||getWeaponSubtype(w.wType).label;
    if(!sitMap.has('throw')){
      addSitOpt('throw',{
        val:negThrow?0:1,
        kind:'dis',
        scope:'hit',
        label:negThrow?'Waffenwurf (Aerodynamisch)':'Waffenwurf (ohne Aerodynamisch)',
        sitKey:'throw',
        sitLabel:negThrow?'🎯 Waffenwurf (Aerodynamisch)':'🎯 Waffenwurf',
        counterNote:negThrow?'Aerodynamisch: kein Nachteil':'ohne Aerodynamisch',
        srcName:wNm,
        srcKind:negThrow?'Waffen-Tag':'Waffenwurf'
      });
    }else if(negThrow){
      const g=sitMap.get('throw');
      g.dis=0; g.counterNote='Aerodynamisch: kein Nachteil';
    }
  }else if(sitMap.has('throw')&&negThrow){
    const g=sitMap.get('throw');
    g.dis=0; g.counterNote='Aerodynamisch: kein Nachteil';
  }
  if(w&&cat==='Trefferwurf'&&thrustGripVal>0&&langsamDisTotal>0){
    const red=Math.min(langsamDisTotal,thrustGripVal);
    addSitOpt('thrust_grip',{
      val:red,
      kind:'reduce_dis',
      scope:'hit',
      label:'Stoßattacke (Langsam ignoriert)',
      sitKey:'thrust_grip',
      sitLabel:'🗡️ Stoßattacke (Zweiter Griff)',
      srcName:`${String(w.name||'').trim()||'Waffe'} • Zweiter Griff`,
      srcKind:'Waffen-Tag'
    });
  }
  (mods.customSit||[]).forEach(cs=>{
    if(!cs||!cs.val) return;
    if(cs.itemKind==='weapon'&&ctx.weaponId&&cs.itemId&&cs.itemId!==ctx.weaponId&&!['all','attr','skill'].includes(cs.scope)) return;
    if(!matchesScope(cs)) return;
    const slug=String(cs.sitLabel||'sit').toLowerCase().replace(/[^a-z0-9äöüß]+/g,'_').replace(/^_+|_+$/g,'')||'sit';
    const sitKey=cs.isTransferredSit
      ? `xfersit_${String(cs.fxId||cs.srcId||slug).replace(/[^a-z0-9_-]+/gi,'')}`
      : `csit_${cs.kind}_${slug}_${String(cs.srcId||cs.srcName||'').replace(/[^a-z0-9_]+/gi,'').slice(0,18)}`;
    addSitOpt(sitKey,{
      val:cs.val,
      kind:cs.kind,
      scope:cs.scope,
      label:`${cs.sitLabel}${cs.scope&&cs.scope!=='all'&&cs.label?` (${cs.label})`:''}`,
      sitKey,
      sitLabel:cs.sitLabel,
      srcName:cs.srcName||cs.sitLabel,
      srcKind:cs.srcKind||'Situativ',
      ...(cs.isTransferredSit?{isTransferredSit:true,fxId:cs.fxId||'',fxPowerId:cs.fxPowerId||'',fxMode:cs.fxMode||'manual',fxLeft:toInt(cs.fxLeft,0),sitEnabled:Boolean(cs.sitEnabled)}:{})
    });
    if(cs.isTransferredSit&&sitMap.has(sitKey)){
      const g=sitMap.get(sitKey);
      g.isTransferredSit=true;
      g.fxId=cs.fxId||'';
      g.fxPowerId=cs.fxPowerId||'';
      g.fxMode=cs.fxMode||'manual';
      g.fxLeft=toInt(cs.fxLeft,0);
      g.sitEnabled=Boolean(cs.sitEnabled);
    }
  });
  const sitOptions=[];
  sitMap.forEach(g=>{
    const on=g.isTransferredSit
      ? (sitActive[g.sitKey]!==undefined ? Boolean(sitActive[g.sitKey]) : Boolean(g.sitEnabled))
      : Boolean(sitActive[g.sitKey]);
    sitOptions.push({...g,active:on});
    if(on){
      const tg0=g.items[0]?.tagLbl||'';
      if(g.adv>0){autoAdv+=g.adv;src.push({val:g.adv,kind:'adv',tagLbl:tg0,isSit:true,label:g.sitLabel+(g.counterNote?`: ${g.counterNote}`:''),srcName:g.items[0]?.srcName||g.sitLabel,srcKind:g.items[0]?.srcKind||'Situativ'});}
      if(g.dis>0){autoDis+=g.dis;src.push({val:g.dis,kind:'dis',tagLbl:tg0,isSit:true,label:g.sitLabel+(g.counterNote?`: ${g.counterNote}`:''),srcName:g.items[0]?.srcName||g.sitLabel,srcKind:g.items[0]?.srcKind||'Situativ'});}
      if(g.reduceDis>0){autoDis=Math.max(0,autoDis-g.reduceDis);src.push({val:-g.reduceDis,kind:'dis',tagLbl:tg0,isSit:true,label:`${g.sitLabel}: Langsam reduziert`,srcName:g.items[0]?.srcName||g.sitLabel,srcKind:g.items[0]?.srcKind||'Situativ'});}
    }
  });
  if(w&&cat==='Trefferwurf'){
    const rawOvr=String(ctx.dualWieldOvr||'off');
    const mappedOvr=rawOvr==='dw_main'?'main':rawOvr==='dw_offhand'?'offhand':rawOvr;
    const dwPen=resolveDualWieldPenalty(w,mappedOvr,target);
    if(dwPen.dis>0){
      autoDis+=dwPen.dis;
      src.push({
        val:dwPen.dis,
        kind:'dis',
        scope:'hit',
        label:dwPen.detail,
        tagLbl:`⚔️ ${dwPen.label}`,
        srcName:dwPen.srcName,
        srcKind:'Mehrhändig'
      });
    }
  }
  if(sh&&(cat==='Blocken'||(isNormTest&&isSkBlock))){
    const bm=evalEqStatVal(sh.blockMod,mods,target,{clampMin:-10,clampMax:10}).val;
    const shName=String(sh.name||'').trim()||'Schild';
    if(bm>0){
      autoAdv+=bm;
      src.push({val:bm,kind:'adv',scope:'block',label:'Blocken',tagLbl:`Block-Mod ${fmtSign(bm)}`,srcName:`${shName} • Block-Mod`,srcKind:'Schild'});
    }else if(bm<0){
      const absBm=Math.abs(bm);
      autoDis+=absBm;
      src.push({val:absBm,kind:'dis',scope:'block',label:'Blocken',tagLbl:`Block-Mod ${fmtSign(bm)}`,srcName:`${shName} • Block-Mod`,srcKind:'Schild'});
    }
  }
  let powerTargetMod=null;
  if(ctx.powerId){
    const isAugPw=ctx.powerKind==='augment';
    const pwList=isAugPw?(target.augments||[]):(target.powers||[]);
    const pwItem=pwList.find(x=>x&&x.id===ctx.powerId)||null;
    const ar=pwItem?.actionRoll?.enabled?normActionRoll(pwItem.actionRoll):null;
    if(ar){
      const pwNm=String(pwItem.name||'').trim()||(isAugPw?'Unbenanntes Augment':'Unbenannte Kraft');
      const pwKindLbl=isAugPw?'Augment':'Kraft';
      if(ar.hasSelfMod&&ar.selfModVal>0){
        if(ar.selfModKind==='dis') autoDis+=ar.selfModVal;
        else autoAdv+=ar.selfModVal;
        src.push({
          val:ar.selfModVal,
          kind:ar.selfModKind,
          scope:'action',
          label:'Aktion',
          tagLbl:`✨ ${pwNm}`,
          srcName:pwNm,
          srcKind:pwKindLbl
        });
      }
      if(ar.hasTargetMod&&ar.targetModVal>0){
        powerTargetMod={
          val:ar.targetModVal,
          kind:ar.targetModKind,
          srcName:pwNm,
          srcKind:pwKindLbl
        };
      }
    }
  }
  if(ctx.includeInspiration&&target.inspirationActive){
    autoAdv+=1;
    src.push({val:1,kind:'adv',scope:'all',label:'Inspiration (Nächster Wurf)',tagLbl:'✨ Inspiration',srcName:'✨ Inspiration',srcKind:'Inspiration'});
  }
  const prepCandidate=(ctx.includePreparation!==false)?findMatchingPreparation({
    attrKey:ak,
    sk,
    powerId:ctx.powerId||'',
    powerKind:ctx.powerKind||'',
    includeActionPreparation:Boolean(ctx.includeActionPreparation)
  },target):null;
  let matchedPrep=null, pausedPrep=null;
  if(prepCandidate){
    if(ctx.prepPaused){
      pausedPrep=prepCandidate;
    }else{
      matchedPrep=prepCandidate;
      const defPrepN=prepCandidate.prep?.kind==='skill'?2:(prepCandidate.prep?.kind==='attr'?1:(prepCandidate.prep?.actionTier==='basisaktion'?1:2));
      const prepN=Math.max(0,Math.min(10,toInt(prepCandidate.prep?.n,defPrepN)));
      autoAdv+=prepN;
      src.push({
        val:prepN,
        kind:'adv',
        scope:prepCandidate.scope,
        attrKey:prepCandidate.prep.kind==='attr'?prepCandidate.prep.attrKey:'',
        skillName:prepCandidate.prep.kind==='skill'?prepCandidate.skillName:'',
        label:prepCandidate.label,
        tagLbl:`🎯 Vorbereitung: ${prepCandidate.label}`,
        srcName:`Vorbereitung (${prepCandidate.label})`,
        srcKind:'Vorbereitung',
        prepId:prepCandidate.prep.id
      });
    }
  }
  if(ignoreDisTotal>0) autoDis=Math.max(0,autoDis-ignoreDisTotal);
  (mods.statusRollMod||[]).forEach(rm=>{
    if(!rm||!rm.val) return;
    if(matchesScope(rm)){
      autoRollMod+=rm.val;
      rollModSrc.push({val:rm.val,srcName:rm.srcName,srcKind:rm.srcKind||'Statuseffekt',label:rm.label||''});
    }
  });
  const rtLow=[], rtHigh=[];
  (mods.rollTwice||[]).forEach(rt=>{
    if(!rt||!matchesScope({scope:rt.scope||'all'})) return;
    if(rt.pick==='highest') rtHigh.push(rt);
    else rtLow.push(rt);
  });
  const rtCanceled=Boolean(rtLow.length&&rtHigh.length);
  const rollTwice={
    pick:rtCanceled?null:(rtLow.length?'lowest':(rtHigh.length?'highest':null)),
    canceled:rtCanceled,
    lowestSrc:rtLow,
    highestSrc:rtHigh
  };
  return {autoAdv:Math.max(0,autoAdv),autoDis:Math.max(0,autoDis),rawAutoAdv:autoAdv,rawAutoDis:autoDis,src,autoCrit,critSrc,autoRollMod,rollModSrc,sitOptions,matchedPrep,pausedPrep,powerTargetMod,rollTwice};
}
export function getStatusDamageMods(dir='outgoing',pool='lp',dmgTypeLabel='',sheet=S,M=null){
  const mods=M||calcActiveMods(sheet);
  const list=dir==='incoming'?(mods.statusDmgIn||[]):(mods.statusDmgOut||[]);
  const pLow=String(pool||'lp').trim().toLowerCase();
  const dtLow=String(dmgTypeLabel||'').trim().toLowerCase();
  const items=[];
  let total=0;
  list.forEach(entry=>{
    if(!entry||!entry.val) return;
    if(entry.pool&&entry.pool!=='all'&&entry.pool!==pLow) return;
    if(entry.dmgTypes){
      const allowed=entry.dmgTypes.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
      if(allowed.length&&(!dtLow||!allowed.some(t=>dtLow.includes(t)))) return;
    }
    total+=entry.val;
    items.push(entry);
  });
  return {total,items};
}
export function getPowerDamageBonusMods(pool='lp',atkSub='all',dmgTypeLabel='',sheet=S,M=null){
  const mods=M||calcActiveMods(sheet);
  const list=Array.isArray(mods?.powerDmgOut)?mods.powerDmgOut:[];
  const pLow=String(pool||'lp').trim().toLowerCase();
  if(pLow!=='lp'&&pLow!=='mlp') return {total:0,items:[]};
  const subLow=String(atkSub||'all').trim().toLowerCase();
  const dtLow=String(dmgTypeLabel||'').trim().toLowerCase();
  const items=[];
  let total=0;
  list.forEach(entry=>{
    if(!entry||!entry.val) return;
    if(entry.pool!==pLow) return;
    if(pLow==='lp'&&entry.sub&&entry.sub!=='all'){
      if(subLow!==entry.sub) return;
    }
    if(Array.isArray(entry.dmgTypes)&&entry.dmgTypes.length){
      const allowed=entry.dmgTypes.map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
      if(allowed.length&&(!dtLow||!allowed.some(t=>dtLow.includes(t)))) return;
    }
    total+=entry.val;
    items.push(entry);
  });
  return {total,items};
}
export function formatPreparationLabel(p,sheet=S){
  if(!p||typeof p!=='object') return 'Aktion';
  if(p.kind==='attr') return `Attribut (${String(p.attrKey||'?').trim()})`;
  if(p.kind==='skill'){
    const sk=(p.skillId&&(sheet?.skills||[]).find(s=>s&&s.id===p.skillId))||null;
    const nm=String(sk?.name||p.skillName||'Fertigkeit').trim()||'Fertigkeit';
    return `Fertigkeit (${nm})`;
  }
  const linkedPw=(p.powerId&&((sheet?.powers||[]).find(x=>x&&x.id===p.powerId)||(sheet?.augments||[]).find(x=>x&&x.id===p.powerId)))||null;
  const txt=String(linkedPw?.name||p.actionText||'').trim();
  const tierSuffix=p.actionTier==='basisaktion'?' · Basisaktion':p.actionTier==='learned'?' · Erlernt':'';
  return txt?`Aktion: ${txt}${tierSuffix}`:'Aktion';
}
export function findMatchingPreparation({attrKey='',sk=null,powerItem=null,powerId='',powerName='',powerKind='',includeActionPreparation=false}={},sheet=S){
  const list=Array.isArray(sheet?.preparations)?sheet.preparations:[];
  if(!list.length) return null;
  const ak=String(attrKey||'').trim().toUpperCase();
  const skId=String(sk?.id||'').trim();
  const skNameLow=String(sk?.name||'').trim().toLowerCase();
  const skBaseLow=skNameLow.replace(/\s*\([^)]*\)\s*$/,'').trim();
  const resolvedPwId=String(powerItem?.id||powerId||'').trim();
  const resolvedPwNameLow=String(powerItem?.name||powerName||'').trim().toLowerCase();
  const getPrepN=p=>{
    const defN=p?.kind==='skill'?2:(p?.kind==='attr'?1:(p?.actionTier==='basisaktion'?1:2));
    return Math.max(0,Math.min(10,toInt(p?.n,defN)));
  };
  const candidates=[];
  list.forEach(p=>{
    if(!p) return;
    if(p.kind==='action'&&(resolvedPwId||resolvedPwNameLow)){
      const pPwId=String(p.powerId||'').trim();
      const pTxtLow=String(p.actionText||'').trim().toLowerCase();
      if((pPwId&&resolvedPwId&&pPwId===resolvedPwId)||(!pPwId&&pTxtLow&&resolvedPwNameLow&&pTxtLow===resolvedPwNameLow)){
        candidates.push({prep:p,n:getPrepN(p),prio:4,scope:'action',skillName:'',label:formatPreparationLabel(p,sheet)});
        return;
      }
    }
    if(p.kind==='skill'&&sk&&(skId||skNameLow)){
      const isIdMatch=Boolean(skId&&p.skillId===skId);
      const livePrepSk=p.skillId?(sheet?.skills||[]).find(s=>s&&s.id===p.skillId):null;
      const pNameLow=String(livePrepSk?.name||p.skillName||'').trim().toLowerCase();
      const isNameMatch=Boolean(pNameLow&&skNameLow&&(pNameLow===skNameLow||(!pNameLow.includes('(')&&skBaseLow&&skBaseLow===pNameLow)));
      if(isIdMatch||isNameMatch){
        const resolvedName=String(sk?.name||livePrepSk?.name||p.skillName||'Fertigkeit').trim()||'Fertigkeit';
        candidates.push({prep:p,n:getPrepN(p),prio:3,scope:'skill',skillName:resolvedName,label:`Fertigkeit (${resolvedName})`});
        return;
      }
    }
    if(p.kind==='attr'&&ak&&String(p.attrKey||'').trim().toUpperCase()===ak){
      candidates.push({prep:p,n:getPrepN(p),prio:2,scope:'attr',skillName:'',label:`Attribut (${ak})`});
      return;
    }
    if(includeActionPreparation&&p.kind==='action'){
      candidates.push({prep:p,n:getPrepN(p),prio:1,scope:'all',skillName:'',label:formatPreparationLabel(p,sheet)});
    }
  });
  if(!candidates.length) return null;
  candidates.sort((a,b)=>(b.n-a.n)||(b.prio-a.prio));
  const best=candidates[0];
  return {prep:best.prep,scope:best.scope,skillName:best.skillName,label:best.label};
}
export const fmtAdvSrcLines=src=>(src||[]).map(s=>`• ${s.srcName} (${s.srcKind}): ${fmtSign(s.val)} ${s.kind==='dis'?'Test-Nachteil(e)':'Test-Vorteil(e)'} [${s.label}]`).join('\n');
export function buildAttrTip(k,M=null,sheet=S){
  const mods=M||calcActiveMods(sheet);
  const a=sheet.attributes[k], meta=ATTRS.find(x=>x.k===k), vw=toInt(a.vw), pot=toInt(a.pot), tr=getTrBonus(k,sheet), mod=toInt(a.mod), tot=getAttrTot(k,mods,sheet), sl=fmtSrcLines(mods,k), adl=fmtAdvSrcLines(getAdvDisForContext({attrKey:k},mods,sheet).src);
  const sc=getScalingAdvForAttr(k,mods,sheet);
  const scLine=(sc.adv>0||sc.dis>0)?`\n• Skalierungs-Vor-/Nachteile (nur dynamische Formeln): Netto ${fmtSign(sc.net)}${sc.bonus?` (${fmtSign(sc.bonus)} → eff. ${sc.effVal})`:' (±0)'}${sc.src.length?` [${sc.src.map(x=>`${x.srcName}: ${x.kind==='dis'?`+${x.val}N`:`+${x.val}V`}`).join(', ')}]`:''}`:'';
  return `${meta?meta.n:k} (${k}) Gesamt: ${tot}\n• Volkswert (Vw): ${vw}${pot?`\n• Potenzial (Pot): ${fmtSign(pot)}`:''}${tr?`\n• Training (Tr): ${fmtSign(tr)}`:''}${mod?`\n• Modifikator (Mod): ${fmtSign(mod)}`:''}${sl?`\n${sl}`:''}${adl?`\n${adl}`:''}${scLine}`;
}
export function buildSecTip(key,M=null,sheet=S){
  const mods=M||calcActiveMods(sheet);
  const fmtRoundSym=(expr,r)=>r==='ceil'?`⌈${expr}⌉`:r==='round'?`round(${expr})`:`⌊${expr}⌋`;
  const fmtFormulaLine=(rf,signIt=false)=>{
    const srcLbl=rf.source==='manual'?'Eigene Formel':rf.source==='power'?`Formel (${rf.srcName||'Kraft/Augment'})`:'Basis';
    const valTxt=signIt?fmtSign(rf.value):String(rf.value);
    const errLine=!rf.ok?`\n• ⚠️ Formel-Fehler: ${rf.error} (Fallback aktiv)`:'';
    const brLine=rf.ok&&rf.breakdown?` [${rf.breakdown}]`:'';
    return `• ${srcLbl} ${fmtRoundSym(rf.expr,rf.round)}: ${valTxt}${brLine}${errLine}`;
  };
  if(key==='lp'){
    const rf=resolveSecFormula('lp',mods,sheet),mod=toInt(sheet.secondary.lpMod),tot=getLpMax(mods,sheet),sl=fmtSrcLines(mods,'lpMax');
    return `LP-Max Gesamt: ${tot}\n${fmtFormulaLine(rf)}${mod?`\n• Manuelles Mod: ${fmtSign(mod)}`:''}${sl?`\n${sl}`:''}${fmtReservedTipLine('lp',mods,sheet)}`;
  }
  if(key==='mlp'){
    const rf=resolveSecFormula('mlp',mods,sheet),mod=toInt(sheet.secondary.mlpMod),tot=getMlpMax(mods,sheet),sl=fmtSrcLines(mods,'mlpMax');
    return `mLP-Max Gesamt: ${tot}\n${fmtFormulaLine(rf)}${mod?`\n• Manuelles Mod: ${fmtSign(mod)}`:''}${sl?`\n${sl}`:''}${fmtReservedTipLine('mlp',mods,sheet)}`;
  }
  if(key==='lpRegen'){
    const auto=getLpRegenAuto(mods,sheet),tot=getLpRegen(mods,sheet),ovr=hasLpRegenOvr(sheet),sl=fmtSrcLines(mods,'lpRegen');
    const ops=(mods.lpRegenOps||[]).map(o=>`• ${o.op==='set'?`=${o.val}`:`×${o.val}`} (${o.name} · ${o.kind})`).join('\n');
    return `LP-Regenerationsrate: ${tot} (Erholsame Rast: +${tot} LP)\n• Basiswert: ${LP_REGEN_BASE}${sl?`\n${sl}`:''}${ops?`\n${ops}`:''}${ovr?`\n• Manueller Overwrite aktiv (Automatisch: ${auto})`:''}`;
  }
  if(key==='mlpRegen'){
    const auto=getMlpRegenAuto(mods,sheet),tot=getMlpRegen(mods,sheet),ovr=hasMlpRegenOvr(sheet),sl=fmtSrcLines(mods,'mlpRegen');
    const ops=(mods.mlpRegenOps||[]).map(o=>`• ${o.op==='set'?`=${o.val}`:`×${o.val}`} (${o.name} · ${o.kind})`).join('\n');
    return `mLP-Regenerationsrate: ${tot} (Erholsame Rast: +${tot} mLP)\n• Basiswert: ${MLP_REGEN_BASE}${sl?`\n${sl}`:''}${ops?`\n${ops}`:''}${ovr?`\n• Manueller Overwrite aktiv (Automatisch: ${auto})`:''}`;
  }
  if(key==='ini'){
    const rf=resolveSecFormula('ini',mods,sheet),mod=toInt(sheet.secondary.iniMod),tot=getIniTot(mods,sheet),sl=fmtSrcLines(mods,'ini');
    return `Initiative Gesamt: ${fmtSign(tot)}\n${fmtFormulaLine(rf,true)}${mod?`\n• Manuelles Mod: ${fmtSign(mod)}`:''}${sl?`\n${sl}`:''}`;
  }
  if(key==='ap'){
    const scaling=isApScaling(sheet),rf=resolveSecFormula('ap',mods,sheet),tot=getApMax(mods,sheet),sl=fmtSrcLines(mods,'apMax');
    const modeLine=`• Modus: ${scaling?'Attributsabhängig / Skalierend (Überzug auf LP möglich)':'Statisch'}`;
    if(rf){
      const mod=toInt(sheet.secondary.apMod,0);
      return `AP-Max Gesamt: ${tot}\n${modeLine}\n${fmtFormulaLine(rf)}${mod?`\n• Manuelles Mod: ${fmtSign(mod)}`:''}${sl?`\n${sl}`:''}${fmtReservedTipLine('ap',mods,sheet)}`;
    }
    const base=toInt(sheet.secondary.apMax,3);
    return `AP-Max Gesamt: ${tot}\n${modeLine}\n• Basis-Maximum: ${base}${sl?`\n${sl}`:''}${fmtReservedTipLine('ap',mods,sheet)}`;
  }
  if(key==='map'){
    const scaling=isMapScaling(sheet),rf=resolveSecFormula('map',mods,sheet),tot=getMapMax(mods,sheet),sl=fmtSrcLines(mods,'mapMax');
    const modeLine=`• Modus: ${scaling?'Attributsabhängig / Skalierend (Überzug auf mLP möglich)':'Statisch'}`;
    if(rf){
      const mod=toInt(sheet.secondary.mapMod,0);
      return `mAP-Max Gesamt: ${tot}\n${modeLine}\n${fmtFormulaLine(rf)}${mod?`\n• Manuelles Mod: ${fmtSign(mod)}`:''}${sl?`\n${sl}`:''}${fmtReservedTipLine('map',mods,sheet)}`;
    }
    const base=toInt(sheet.secondary.mapMax,3);
    return `mAP-Max Gesamt: ${tot}\n${modeLine}\n• Basis-Maximum: ${base}${sl?`\n${sl}`:''}${fmtReservedTipLine('map',mods,sheet)}`;
  }
  if(key==='cres'){
    const cn=cresName(sheet),rf=resolveSecFormula('cres',mods,sheet),tot=getCresMax(mods,sheet),sl=fmtSrcLines(mods,'cresMax');
    if(rf){
      const mod=toInt(sheet.customRes?.mod,0);
      return `${cn}-Max Gesamt: ${tot}\n${fmtFormulaLine(rf)}${mod?`\n• Manuelles Mod: ${fmtSign(mod)}`:''}${sl?`\n${sl}`:''}${fmtReservedTipLine('cres',mods,sheet)}`;
    }
    const base=toInt(sheet.customRes.max,3);
    return `${cn}-Max Gesamt: ${tot}\n• Basis-Maximum: ${base}${sl?`\n${sl}`:''}${fmtReservedTipLine('cres',mods,sheet)}`;
  }
  if(String(key||'').startsWith('ex_')){
    const ex=(sheet.extraSecList||[]).find(x=>'ex_'+x.id===key);
    if(ex){
      const nm=getExtraSecName(ex),rf=resolveSecFormula(key,mods,sheet),tot=getExtraSecMax(ex,mods,sheet),sl=fmtSrcLines(mods,key);
      if(rf){
        const mod=toInt(ex.mod,0);
        return `${nm}-Max Gesamt: ${tot}\n${fmtFormulaLine(rf)}${mod?`\n• Manuelles Mod: ${fmtSign(mod)}`:''}${sl?`\n${sl}`:''}${fmtReservedTipLine(key,mods,sheet)}`;
      }
      const base=getExtraSecBase(ex,sheet);
      return `${nm}-Max Gesamt: ${tot}\n• Basis-Maximum: ${base}${sl?`\n${sl}`:''}${fmtReservedTipLine(key,mods,sheet)}`;
    }
  }
  if(key==='bst'){
    const auto=getBstAuto(sheet),base=getBstBase(sheet),tot=getEffBst(mods,sheet),ovr=hasBstOvr(sheet),sl=fmtSrcLines(mods,'bst');
    return `Bewegungsstufe (BSt) Gesamt: ${tot}\n• Basis-BSt: ${base} (Automatik ⌊Bew/5⌋: ${auto})${ovr?`\n• Manueller Overwrite aktiv (Automatisch: ${auto})`:''}${sl?`\n${sl}`:''}`;
  }
  const thNames={woundLight:'Verwundung (leicht)',woundMedium:'Verwundung (mittel)',woundHeavy:'Verwundung (schwer)',traumaLight:'Trauma (leicht)',traumaMedium:'Trauma (mittel)',traumaHeavy:'Trauma (schwer)'};
  if(thNames[key]){
    const base=toInt(sheet.thresholds[key],0),tot=base+(mods[key]||0),sl=fmtSrcLines(mods,key);
    const capLine=(key==='woundHeavy'||key==='traumaHeavy')?`\n• Max. ${key==='woundHeavy'?'LP':'mLP'}-Verlust pro Treffer: ${Math.max(1,tot)}`:'';
    return `${thNames[key]} Gesamt: ${tot} (tritt ab ${tot} Schaden ein)${capLine}\n• Basiswert: ${base}${sl?`\n${sl}`:''}`;
  }
  return '';
}

export function getMentalArmorSummary(M=null,sheet=S){
  const target=sheet||S;
  const mods=M||calcActiveMods(target);
  const equipPieces=[];
  let equipSum=0;
  (target.armors||[]).forEach(ar=>{
    if(!ar||ar.equipped===false||isArmorShield(ar)) return;
    const baseV=evalEqStatVal(ar.mentalProt,mods,target).val;
    const tagB=getArmorTagProtBonus(ar,null,'mlp',target);
    const v=baseV+tagB.spec;
    if(!v) return;
    equipSum+=v;
    equipPieces.push({id:ar.id,name:String(ar.name||'').trim()||'Rüstung',val:v,tagNotes:tagB.notes});
  });
  const modSum=toInt(mods?.mentalArmor,0);
  const modSources=Array.isArray(mods?.src?.mentalArmor)?mods.src.mentalArmor:[];
  const total=Math.max(0,equipSum+modSum);
  const lines=[`Mentale Rüstungspunkte (mRP) Gesamt: ${total} (immer global für Geist/Seele – ohne Trefferzonen)`];
  equipPieces.forEach(p=>lines.push(`• Rüstung: ${p.name} (${fmtSign(p.val)} mRP${p.tagNotes?.length?` • ${p.tagNotes.join(', ')}`:''})`));
  modSources.forEach(s=>lines.push(`• ${s.kind}: ${s.name} (${fmtSign(s.val)} mRP)`));
  if(!equipPieces.length&&!modSources.length){
    lines.push('• Keine mentalen Rüstungspunkte aktiv (über Rüstungen in Tab 4 oder Kräfte/Augmente [+X mRP] konfigurierbar)');
  }
  return {total,equipSum,modSum,equipPieces,modSources,tip:lines.join('\n')};
}

export function getArmorPieceEffectiveGrp(ar,M=null,sheet=S){
  const target=sheet||S;
  const mods=M||calcActiveMods(target);
  if(!ar) return {base:0,tag:0,total:0,notes:[]};
  const base=evalEqStatVal(ar.grp,mods,target).val;
  const tagB=getArmorTagProtBonus(ar,null,'lp',target);
  return {base,tag:tagB.grp,total:base+tagB.grp,notes:tagB.notes};
}

export function getZoneGrpSummary(zoneName,subZoneName='',M=null,sheet=S){
  const target=sheet||S;
  const mods=M||calcActiveMods(target);
  const znClean=String(zoneName||'').trim();
  const znLow=znClean.toLowerCase();
  const subClean=String(subZoneName||'').trim();
  const subLow=subClean.toLowerCase();
  const entries=[];
  const subOnlyEntries=[];
  let equipGrp=0, modGrp=0;

  if(znLow){
    (target.armors||[]).forEach(ar=>{
      if(!ar||ar.equipped===false||isArmorShield(ar)) return;
      const gInfo=getArmorPieceEffectiveGrp(ar,mods,target);
      if(!gInfo.total) return;
      const rawZones=(Array.isArray(ar.zones)?ar.zones:[]).map(z=>String(z||'').trim()).filter(Boolean);
      const zLowList=rawZones.map(z=>z.toLowerCase());
      const arName=String(ar.name||'').trim()||'Rüstung';
      const coversFull=zLowList.includes(znLow);
      if(subLow){
        const coversSub=zLowList.some(z=>z===`${znLow}: ${subLow}`||z===`${znLow}:${subLow}`||z===subLow);
        if(!coversFull&&!coversSub) return;
        equipGrp+=gInfo.total;
        entries.push({srcKind:'Rüstung',srcName:arName,val:gInfo.total,matchType:coversFull?'full':'sub',notes:gInfo.notes});
      }else{
        if(coversFull){
          equipGrp+=gInfo.total;
          entries.push({srcKind:'Rüstung',srcName:arName,val:gInfo.total,matchType:'full',notes:gInfo.notes});
        }else{
          const matchedSubs=rawZones.filter(z=>{
            const zl=z.toLowerCase();
            return zl.startsWith(`${znLow}:`)&&zl.slice(znLow.length+1).trim().length>0;
          }).map(z=>z.slice(znClean.length+1).trim());
          if(matchedSubs.length){
            subOnlyEntries.push({srcKind:'Rüstung',srcName:arName,val:gInfo.total,subs:matchedSubs,notes:gInfo.notes});
          }
        }
      }
    });

    const zMod=getZoneArmorModEntries(mods,znClean,subClean);
    zMod.entries.forEach(ze=>{
      modGrp+=ze.val;
      entries.push({srcKind:ze.srcKind||'Kraft',srcName:ze.srcName||'Effekt',val:ze.val,matchType:ze.matchType||'full',notes:[]});
    });

    if(!subLow){
      const rawZoneMods=Array.isArray(mods?.zoneArmor)?mods.zoneArmor:[];
      rawZoneMods.forEach(entry=>{
        if(!entry||!entry.val||!Array.isArray(entry.zones)) return;
        const zLowList=entry.zones.map(z=>String(z||'').trim().toLowerCase());
        if(zLowList.includes(znLow)) return;
        const matchedSubs=entry.zones.filter(z=>{
          const zl=String(z||'').trim().toLowerCase();
          return zl.startsWith(`${znLow}:`)&&zl.slice(znLow.length+1).trim().length>0;
        }).map(z=>String(z||'').trim().slice(znClean.length+1).trim());
        if(matchedSubs.length){
          subOnlyEntries.push({srcKind:entry.srcKind||'Kraft',srcName:entry.srcName||'Effekt',val:toInt(entry.val,0),subs:matchedSubs,notes:[]});
        }
      });
    }
  }

  const globalGrp=toInt(mods?.armor,0);
  const globalSources=Array.isArray(mods?.src?.armor)?mods.src.armor:[];
  const rawTotal=equipGrp+modGrp+globalGrp;
  const total=rawTotal<0?rawTotal:Math.max(0,rawTotal);
  const label=subClean?`${znClean} → ${subClean}`:(znClean||'Zone');
  const tipLines=[`gRP an ${label}: ${total}`];
  entries.forEach(e=>tipLines.push(`• ${e.srcKind}: ${e.srcName} (${fmtSign(e.val)} gRP${e.matchType==='sub'&&subClean?` • Detailzone`:''}${e.notes?.length?` • ${e.notes.join(', ')}`:''})`));
  globalSources.forEach(s=>tipLines.push(`• ${s.kind}: ${s.name} (${fmtSign(s.val)} gRP überall)`));
  if(!entries.length&&!globalSources.length){
    tipLines.push('• Keine gRP an dieser Trefferzone aktiv');
  }
  const subOnlyTip=subOnlyEntries.length
    ?`Teilzonen-gRP an ${znClean}:\n`+subOnlyEntries.map(e=>`• ${e.subs.join(', ')}: ${e.srcName} (${fmtSign(e.val)} gRP)`).join('\n')
    :'';
  return {total,rawTotal,equipGrp,modGrp,globalGrp,entries,globalSources,subOnlyEntries,tip:tipLines.join('\n'),subOnlyTip};
}

export function getSheetArmorGrpOverview(M=null,sheet=S){
  const target=sheet||S;
  const mods=M||calcActiveMods(target);
  const hzList=Array.isArray(target.hitZones)?target.hitZones:[];
  const hzLowSet=new Set();
  const zones=hzList.map(z=>{
    const zn=String(z?.zone||'').trim();
    if(zn) hzLowSet.add(zn.toLowerCase());
    const info=getZoneGrpSummary(zn,'',mods,target);
    return {id:z.id,zone:zn,info};
  }).filter(x=>x.zone);

  const extraZonesMap=new Map();
  const unassignedArmors=[];
  (target.armors||[]).forEach(ar=>{
    if(!ar||ar.equipped===false||isArmorShield(ar)) return;
    const gInfo=getArmorPieceEffectiveGrp(ar,mods,target);
    if(!gInfo.total) return;
    const arName=String(ar.name||'').trim()||'Rüstung';
    const rawZones=(Array.isArray(ar.zones)?ar.zones:[]).map(z=>String(z||'').trim()).filter(Boolean);
    if(!rawZones.length){
      unassignedArmors.push({id:ar.id,name:arName,val:gInfo.total});
      return;
    }
    rawZones.forEach(rz=>{
      const rLow=rz.toLowerCase();
      const basePart=rLow.includes(':')?rLow.split(':')[0].trim():rLow;
      if(hzLowSet.has(rLow)||hzLowSet.has(basePart)) return;
      const cur=extraZonesMap.get(rLow)||{zone:rz,total:0,pieces:[]};
      cur.total+=gInfo.total;
      cur.pieces.push({name:arName,val:gInfo.total});
      extraZonesMap.set(rLow,cur);
    });
  });

  const extraZones=[...extraZonesMap.values()];
  const hasAnyActiveGrp=zones.some(z=>z.info.total!==0||z.info.subOnlyEntries.length>0)||extraZones.length>0||unassignedArmors.length>0;
  return {zones,extraZones,unassignedArmors,hasAnyActiveGrp};
}

export function syncCresRenameInTokens(oldN,newN){
  const o=String(oldN||'').trim(), n=String(newN||'').trim();
  if(!o||!n||o===n) return;
  const e=o.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const r1=new RegExp(`\\[([+-]?\\d+)\\s+${e}-Max\\]`,'gi'), r2=new RegExp(`\\[([+-]?\\d+)\\s+${e}\\]`,'gi');
  const oLow=o.toLowerCase();
  [...S.powers,...S.augments].forEach(it=>{
    if(it.effects) it.effects=it.effects.replace(r1,`[$1 ${n}-Max]`).replace(r2,`[$1 ${n}]`);
    const bs=String(it.bldStat||'').trim().toLowerCase();
    if(bs===`${oLow}-max`) it.bldStat=`${n}-Max`;
    else if(bs===oLow) it.bldStat=n;
    const dv=String(it.bldDynVar||'').trim().toLowerCase();
    if(dv===`${oLow}-max`) it.bldDynVar=`${n}-Max`;
    else if(dv===oLow) it.bldDynVar=n;
  });
}
export function syncSkillRenameInTokens(oldName,newName){
  const o=String(oldName||'').trim(), n=String(newName||'').trim();
  if(!o||!n||o===n) return;
  const e=escReStr(o).replace(/ /g,'(?: |&nbsp;)');
  const r=new RegExp(`(\\[[+-]?\\d+(?:\\s|&nbsp;)+(?:Vorteil(?:e|en)?|Nachteil(?:e|en)?)(?:\\s|&nbsp;)*\\((?:\\s|&nbsp;)*)${e}((?:\\s|&nbsp;)*\\)\\])`,'gi');
  [...S.powers,...S.augments].forEach(it=>{
    if(it.effects) it.effects=it.effects.replace(r,(_,pre,post)=>pre+n+post);
  });
  invalidateModsCache();
}
export function purgeExtraSecFromPowers(secName,exId){
  const o=String(secName||'').trim();
  const e=o?o.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'):'';
  const r=o?new RegExp(`\\[([+-]?\\d+)\\s+${e}(?:-Max)?\\]`,'gi'):null;
  const oLow=o.toLowerCase();
  [...S.powers,...S.augments].forEach(it=>{
    if(r&&it.effects) it.effects=it.effects.replace(r,'').replace(/[ \t\u00a0]{2,}/g,' ').trim();
    if(o){
      const bs=String(it.bldStat||'').trim().toLowerCase();
      if(bs===`${oLow}-max`||bs===oLow) it.bldStat='LP-Max';
      const dv=String(it.bldDynVar||'').trim().toLowerCase();
      if(dv===`${oLow}-max`||dv===oLow) it.bldDynVar='WA';
    }
    if(exId){
      if(Array.isArray(it.useCosts)) it.useCosts=it.useCosts.filter(c=>c&&c.res!=='ex_'+exId);
      if(it.useRes==='ex_'+exId){it.useRes='';it.useAmt=0;}
      syncPwUseCostsLegacy(it);
    }
  });
}

export function calcAutoSkCost(catKey,rank){
  const cat=SK_CATS[catKey]||SK_CATS.fundamental, r=Math.max(0,Math.min(4,toInt(rank,0)));
  let sp=0; for(let i=1;i<=r;i++) sp+=cat.s[i];
  return {sp,msp:r===4?1:0};
}

export const normPackMatchName=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
export function findDuplicatePwEntry(name,excludeId=''){
  const key=normPackMatchName(name);
  if(!key) return null;
  return [...(S.powers||[]),...(S.augments||[])].find(x=>x&&x.id!==excludeId&&normPackMatchName(x.name)===key)||null;
}
export function makeUniquePwName(baseName,excludeId=''){
  const clean=String(baseName||'').trim();
  if(!clean) return '';
  if(!findDuplicatePwEntry(clean,excludeId)) return clean;
  const base=clean.replace(/\s*\(Kopie(?:\s+\d+)?\)\s*$/i,'').trim()||clean;
  let cand=`${base} (Kopie)`, n=2;
  while(findDuplicatePwEntry(cand,excludeId)){
    cand=`${base} (Kopie ${n})`;
    n++;
  }
  return cand;
}
export function makeSuffixedUniquePwName(baseName,suffixLabel='Neu',excludeId=''){
  const clean=String(baseName||'').trim();
  if(!clean) return '';
  const tag=String(suffixLabel||'Neu').trim()||'Neu';
  let cand=`${clean} (${tag})`, n=2;
  while(findDuplicatePwEntry(cand,excludeId)){
    cand=`${clean} (${tag} ${n})`;
    n++;
  }
  return cand;
}
export function updatePwNameDupHint(el,dup){
  const wrap=el?.parentElement;
  if(!wrap) return;
  let hint=wrap.querySelector('[data-pw-dup-hint]');
  if(!dup){
    if(hint) hint.remove();
    return;
  }
  const dupKind=S.augments.some(a=>a&&a.id===dup.id)?'Augment':'Kraft';
  if(!hint){
    hint=document.createElement('span');
    hint.setAttribute('data-pw-dup-hint','1');
    hint.className='px-2 py-0.5 rounded-md border border-rose-500/60 bg-rose-500/20 text-rose-300 text-[11px] font-extrabold shrink-0';
    el.insertAdjacentElement('afterend',hint);
  }
  hint.textContent=`⚠️ Bereits als ${dupKind} vorhanden`;
}
export function enforceUniquePwName(el){
  if(!el||!el.dataset?.pwf?.endsWith(':name')) return true;
  const [kind,id]=el.dataset.pwf.split(':'), it=findPwItem(kind,id);
  if(!it) return true;
  const dup=findDuplicatePwEntry(el.value,id);
  if(!dup){
    el.classList?.remove('!border-rose-500');
    updatePwNameDupHint(el,null);
    return true;
  }
  const badName=String(el.value||'').trim();
  const prev=el.dataset.prevName!==undefined?el.dataset.prevName:String(it.name||'');
  const safePrev=findDuplicatePwEntry(prev,id)?'':prev;
  const dupKind=S.augments.some(a=>a&&a.id===dup.id)?'Augment':'Kraft';
  it.name=safePrev;
  el.value=safePrev;
  el.dataset.prevName=safePrev;
  el.classList?.remove('!border-rose-500');
  updatePwNameDupHint(el,null);
  save();
  const warnMsg=`⚠️ Der Name „${badName}“ existiert bereits (als ${dupKind}). Bitte wähle einen eindeutigen Namen!`;
  toast(warnMsg,5500);
  UI.dupPwWarn={name:badName,dupKind,targetKind:kind,targetId:id,revertedTo:safePrev};
  UI.modal='dupPwName';
  hooks.renderModal?.();
  return false;
}
export function cleanSecForPowerExport(sec,forceRoot=false){
  return {
    id:String(sec?.id||uid()),
    name:String(sec?.name||'Sektion'),
    color:isHex(sec?.color)?sec.color:'',
    bgColor:isHex(sec?.bgColor)?sec.bgColor:'',
    collapsed:Boolean(sec?.collapsed),
    filterArt:findMainArt(sec?.filterArt),
    parentSectionId:forceRoot?'':String(sec?.parentSectionId||'')
  };
}
export function cleanPwForPowerExport(rawIt,isAug=false){
  const n=normPwEntry(clone(rawIt||{}),isAug);
  const out={
    id:String(n.id||uid()),
    templateId:String(n.templateId||''),
    name:String(n.name||''),
    color:isHex(n.color)?n.color:'',
    bgColor:isHex(n.bgColor)?n.bgColor:'',
    sectionId:isAug?(!n.parentPowerId?String(n.sectionId||''):''):String(n.sectionId||''),
    collapsed:Boolean(n.collapsed),
    req:String(n.req||''),
    tier:n.tier,
    manualCost:Boolean(n.manualCost),
    sp:toInt(n.sp,0),
    msp:toInt(n.msp,0),
    showManual:false,
    art:String(n.art||''),
    arts:Array.isArray(n.arts)?[...n.arts]:getPwMainArts(n),
    artManual:Boolean(n.artManual),
    actionSubs:Array.isArray(n.actionSubs)?[...n.actionSubs]:[],
    tags:Array.isArray(n.tags)?[...n.tags]:[],
    useCosts:Array.isArray(n.useCosts)?clone(n.useCosts):[],
    useAmt:toInt(n.useAmt,0),
    useRes:String(n.useRes||''),
    reserved:false,
    reservedCosts:[],
    desc:String(n.desc||''),
    effects:String(n.effects||''),
    rules:String(n.rules||''),
    applyMods:Boolean(n.applyMods),
    bldAmt:String(n.bldAmt||'+1'),
    bldStat:String(n.bldStat||'LP-Max'),
    bldMode:n.bldMode==='skill'?'skill':(n.bldMode==='dyn'?'dyn':(n.bldMode==='sit'?'sit':'stat')),
    bldSkCnt:String(n.bldSkCnt||'1'),
    bldSkKind:n.bldSkKind==='dis'?'dis':'adv',
    bldSkId:String(n.bldSkId||''),
    bldSitCnt:String(n.bldSitCnt||'1'),
    bldSitKind:n.bldSitKind==='dis'?'dis':'adv',
    bldSitLabel:String(n.bldSitLabel||''),
    bldSitScope:String(n.bldSitScope||'all'),
    bldDynVar:String(n.bldDynVar||'WA'),
    bldDynFactor:n.bldDynFactor!==undefined&&n.bldDynFactor!==null?String(n.bldDynFactor):'/2',
    bldDynRound:['floor','ceil','round'].includes(n.bldDynRound)?n.bldDynRound:'',
    bldDynTarget:['desc','effects','rules'].includes(n.bldDynTarget)?n.bldDynTarget:'desc',
    actionRoll:(()=>{
      const ar=normActionRoll(n.actionRoll);
      if(ar.skillId&&!ar.skillName){
        const sk=(S.skills||[]).find(s=>s&&s.id===ar.skillId);
        if(sk&&String(sk.name||'').trim()) ar.skillName=String(sk.name).trim();
      }
      return ar;
    })(),
    extraRolls:(Array.isArray(n.extraRolls)?n.extraRolls:[]).map(r=>{
      const ar=normActionRoll(r);
      if(ar.skillId&&!ar.skillName){
        const sk=(S.skills||[]).find(s=>s&&s.id===ar.skillId);
        if(sk&&String(sk.name||'').trim()) ar.skillName=String(sk.name).trim();
      }
      return {...ar,enabled:true};
    }),
    fxDurOn:Boolean(n.fxDurOn),
    fxDurMode:String(n.fxDurMode||'phases'),
    fxDurN:Math.max(1,toInt(n.fxDurN,1)),
    fxDmg:String(n.fxDmg||'0'),
    fxDmgName:String(n.fxDmgName||''),
    fxAskDmg:Boolean(n.fxAskDmg),
    fxAskRes:Boolean(n.fxAskRes),
    fxAoE:Boolean(n.fxAoE),
    fxXferOn:Boolean(n.fxXferOn),
    fxXferKind:n.fxXferKind==='dis'?'dis':'adv',
    fxXferScope:String(n.fxXferScope||'all'),
    fxXferAttr:String(n.fxXferAttr||''),
    fxXferSkillId:String(n.fxXferSkillId||''),
    fxXferN:Math.max(1,toInt(n.fxXferN,1)),
    fxXferList:Array.isArray(n.fxXferList)?clone(n.fxXferList):[],
    fxHealOn:Boolean(n.fxHealOn),
    fxHealEffects:Array.isArray(n.fxHealEffects)?clone(n.fxHealEffects):[],
    fxHealAskAmt:Boolean(n.fxHealAskAmt),
    fxHealOverMax:Boolean(n.fxHealOverMax),
    fxSelfStatuses:Array.isArray(n.fxSelfStatuses)?clone(n.fxSelfStatuses):[],
    fxStatusSpecs:Array.isArray(n.fxStatusSpecs)?clone(n.fxStatusSpecs):[],
    boxH:{desc:toInt(n.boxH?.desc,0),effects:toInt(n.boxH?.effects,0),rules:toInt(n.boxH?.rules,0)}
  };
  if(isAug) out.parentPowerId=String(n.parentPowerId||'');
  return out;
}
export function buildPowerExportPack(opts={}){
  const mode=opts.mode||'all';
  let sections=[], powers=[], augments=[], defaultName='Scherbensturm Kräfte-Paket';
  if(mode==='section'){
    const rootId=String(opts.sectionId||'').trim();
    const rootSec=(S.powerSections||[]).find(s=>s&&s.id===rootId);
    if(rootSec){
      defaultName=String(rootSec.name||'Sektions-Paket').trim()||'Sektions-Paket';
      const secIdSet=new Set([rootSec.id]);
      const queue=[rootSec.id];
      while(queue.length){
        const cur=queue.shift();
        (S.powerSections||[]).forEach(s=>{
          if(s&&s.parentSectionId===cur&&!secIdSet.has(s.id)){
            secIdSet.add(s.id);
            queue.push(s.id);
          }
        });
      }
      sections=(S.powerSections||[]).filter(s=>s&&secIdSet.has(s.id)).map(s=>cleanSecForPowerExport(s,s.id===rootSec.id));
      const matchedPowers=(S.powers||[]).filter(p=>p&&secIdSet.has(p.sectionId));
      const pwIdSet=new Set(matchedPowers.map(p=>p.id));
      powers=matchedPowers.map(p=>cleanPwForPowerExport(p,false));
      augments=(S.augments||[]).filter(a=>a&&((a.parentPowerId&&pwIdSet.has(a.parentPowerId))||(!a.parentPowerId&&a.sectionId&&secIdSet.has(a.sectionId)))).map(a=>cleanPwForPowerExport(a,true));
    }
  }else if(mode==='item'){
    const kind=opts.kind==='augment'?'augment':'power';
    const itemId=String(opts.id||'').trim();
    if(kind==='augment'){
      const aug=(S.augments||[]).find(a=>a&&a.id===itemId);
      if(aug){
        defaultName=String(aug.name||'Augment-Paket').trim()||'Augment-Paket';
        augments=[cleanPwForPowerExport(aug,true)];
      }
    }else{
      const pw=(S.powers||[]).find(p=>p&&p.id===itemId);
      if(pw){
        defaultName=String(pw.name||'Kraft-Paket').trim()||'Kraft-Paket';
        powers=[cleanPwForPowerExport(pw,false)];
        augments=(S.augments||[]).filter(a=>a&&a.parentPowerId===pw.id).map(a=>cleanPwForPowerExport(a,true));
      }
    }
  }else{
    defaultName=String(S.profile?.name||'').trim()?`${String(S.profile.name).trim()} – Kräfte & Augmente`:'Scherbensturm Kräfte-Paket';
    sections=(S.powerSections||[]).map(s=>cleanSecForPowerExport(s,false));
    powers=(S.powers||[]).map(p=>cleanPwForPowerExport(p,false));
    augments=(S.augments||[]).map(a=>cleanPwForPowerExport(a,true));
  }
  return {
    schema:POWER_PACK_SCHEMA,
    id:String(opts.packId||uid()),
    name:String(opts.name||'').trim()||defaultName,
    category:String(opts.category||'Allgemein').trim()||'Allgemein',
    description:String(opts.description||''),
    isBasisPack:Boolean(opts.isBasisPack),
    updatedAt:stamp(),
    sections,
    powers,
    augments
  };
}
export function downloadPowerPackJson(pack,filenameBase){
  if(!pack||typeof pack!=='object') return false;
  const rawBase=String(filenameBase||pack.name||'Scherbensturm_Kraeftepaket').trim()||'Scherbensturm_Kraeftepaket';
  const safeBase=rawBase.replace(/\.json$/i,'').replace(/[^a-zA-Z0-9äöüÄÖÜß_-]+/g,'_').replace(/^_+|_+$/g,'')||'Scherbensturm_Kraeftepaket';
  const url=URL.createObjectURL(new Blob([JSON.stringify(pack,null,2)],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url;
  a.download=`${safeBase}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  return true;
}
export function resolveLibraryAugmentParentName(rawAug,currentPack,allPacks){
  if(!rawAug||typeof rawAug!=='object') return '';
  if(rawAug.isGeneric||currentPack?.isGenericPack) return '';
  const ppid=String(rawAug.parentPowerId||'').trim();
  if(ppid){
    const findInPack=pk=>{
      if(!pk||!Array.isArray(pk.powers)) return null;
      return pk.powers.find(p=>p&&(String(p.id||'').trim()===ppid||String(p.templateId||'').trim()===ppid))||null;
    };
    let found=findInPack(currentPack);
    if(!found&&Array.isArray(allPacks)){
      for(const pk of allPacks){
        found=findInPack(pk);
        if(found) break;
      }
    }
    if(found&&String(found.name||'').trim()) return String(found.name).trim();
  }
  const explicitParent=String(rawAug.parentPower||rawAug.parentPowerName||'').trim();
  if(explicitParent) return explicitParent;
  const augName=String(rawAug.name||'').trim();
  const parenMatch=augName.match(/\(([^()]+)\)\s*$/);
  if(parenMatch&&String(parenMatch[1]||'').trim()) return String(parenMatch[1]).trim();
  const pkName=String(currentPack?.name||'').trim();
  const augPackMatch=pkName.match(/^Augmente\s*:\s*(.+)$/i);
  if(augPackMatch&&String(augPackMatch[1]||'').trim()) return String(augPackMatch[1]).trim();
  return '';
}
export function getSuggestedAugmentsForPower(power,currentPack,allPacks){
  if(!power||typeof power!=='object') return [];
  const pid=String(power.id||'').trim();
  const ptid=String(power.templateId||'').trim();
  const pNameNorm=normPackMatchName(power.name);
  const out=[], seen=new Set();
  const addAug=(a,srcPk)=>{
    if(!a||typeof a!=='object') return;
    if(a.isGeneric||srcPk?.isGenericPack) return;
    const aid=String(a.id||'').trim();
    const key=aid||(`${srcPk?.id||''}::${normPackMatchName(a.name)}`);
    if(!key||seen.has(key)) return;
    seen.add(key);
    out.push({aug:a,sourcePack:srcPk,sourcePackId:String(srcPk?.id||''),isCrossPack:String(srcPk?.id||'')!==String(currentPack?.id||'')});
  };
  const matchesPower=(a,srcPk)=>{
    if(a?.isGeneric||srcPk?.isGenericPack) return false;
    const ppid=String(a?.parentPowerId||'').trim();
    if(ppid&&((pid&&ppid===pid)||(ptid&&ppid===ptid))) return true;
    if(pNameNorm){
      const resolved=resolveLibraryAugmentParentName(a,srcPk,allPacks);
      if(resolved&&normPackMatchName(resolved)===pNameNorm) return true;
    }
    return false;
  };
  (Array.isArray(currentPack?.augments)?currentPack.augments:[]).forEach(a=>{
    if(matchesPower(a,currentPack)) addAug(a,currentPack);
  });
  (Array.isArray(allPacks)?allPacks:[]).forEach(otherPk=>{
    if(!otherPk||otherPk.id===currentPack?.id||otherPk.isGenericPack) return;
    (Array.isArray(otherPk.augments)?otherPk.augments:[]).forEach(a=>{
      if(matchesPower(a,otherPk)) addAug(a,otherPk);
    });
  });
  return out;
}
function normalizePowerPackSources(rawPack){
  let src=rawPack;
  if(typeof src==='string'){
    try{src=JSON.parse(src);}catch(e){return [];}
  }
  if(!src||typeof src!=='object') return [];
  const sourcePacks=[];
  if(Array.isArray(src.packs)){
    src.packs.forEach(p=>{
      if(!p||typeof p!=='object') return;
      sourcePacks.push({
        id:String(p.id||''),
        name:String(p.name||src.name||'Kräfte-Paket').trim()||'Kräfte-Paket',
        isGenericPack:Boolean(p.isGenericPack||String(p.id||'').toLowerCase()==='generische_augmente'),
        sections:Array.isArray(p.sections)?p.sections:(Array.isArray(p.powerSections)?p.powerSections:[]),
        powers:Array.isArray(p.powers)?p.powers:[],
        augments:Array.isArray(p.augments)?p.augments:[]
      });
    });
  }else if(src.schema===POWER_PACK_SCHEMA||Array.isArray(src.sections)||Array.isArray(src.powerSections)||Array.isArray(src.powers)||Array.isArray(src.augments)){
    sourcePacks.push({
      id:String(src.id||''),
      name:String(src.name||src.profile?.name||'Kräfte-Paket').trim()||'Kräfte-Paket',
      isGenericPack:Boolean(src.isGenericPack||String(src.id||'').toLowerCase()==='generische_augmente'),
      sections:Array.isArray(src.sections)?src.sections:(Array.isArray(src.powerSections)?src.powerSections:[]),
      powers:Array.isArray(src.powers)?src.powers:[],
      augments:Array.isArray(src.augments)?src.augments:[]
    });
  }
  return sourcePacks;
}
function filterPowerPackEntries(pk,opts={}){
  const hasOnlySec=opts.onlySectionIds!==undefined&&opts.onlySectionIds!==null;
  const hasOnlyPw=opts.onlyPowerIds!==undefined&&opts.onlyPowerIds!==null;
  const hasOnlyAug=opts.onlyAugmentIds!==undefined&&opts.onlyAugmentIds!==null;
  const hasPartialFilter=hasOnlySec||hasOnlyPw||hasOnlyAug;
  let incSecs=(pk.sections||[]).filter(s=>s&&typeof s==='object');
  let incPws=(pk.powers||[]).filter(p=>p&&typeof p==='object');
  let incAugs=(pk.augments||[]).filter(a=>a&&typeof a==='object');
  if(hasPartialFilter){
    const secSet=new Set(hasOnlySec?Array.from(opts.onlySectionIds).map(String):[]);
    const pwSet=new Set(hasOnlyPw?Array.from(opts.onlyPowerIds).map(String):[]);
    const augSet=new Set(hasOnlyAug?Array.from(opts.onlyAugmentIds).map(String):[]);
    if(hasOnlySec&&!hasOnlyPw){
      let grew=true;
      while(grew){
        grew=false;
        incSecs.forEach(s=>{
          const sid=String(s.id||''), pid=String(s.parentSectionId||'');
          if(pid&&secSet.has(pid)&&sid&&!secSet.has(sid)){secSet.add(sid);grew=true;}
        });
      }
      incPws.forEach(p=>{
        const pid=String(p.id||''), sid=String(p.sectionId||'');
        if(sid&&secSet.has(sid)&&pid) pwSet.add(pid);
      });
      if(!hasOnlyAug){
        incAugs.forEach(a=>{
          const aid=String(a.id||''), ppid=String(a.parentPowerId||''), sid=String(a.sectionId||'');
          if(aid&&((ppid&&pwSet.has(ppid))||(!ppid&&sid&&secSet.has(sid)))) augSet.add(aid);
        });
      }
    }
    incSecs=incSecs.filter(s=>secSet.has(String(s.id||'')));
    incPws=incPws.filter(p=>pwSet.has(String(p.id||'')));
    incAugs=incAugs.filter(a=>augSet.has(String(a.id||'')));
  }
  return {incSecs,incPws,incAugs};
}
export function collectPowerPackExistingMatches(rawPack,opts={}){
  const sourcePacks=normalizePowerPackSources(rawPack);
  const duplicates=[];
  let newCount=0;
  const sheetPowers=Array.isArray(S.powers)?S.powers:[];
  const sheetAugs=Array.isArray(S.augments)?S.augments:[];
  const allSheetEntries=[...sheetPowers,...sheetAugs];
  const matchesConflict=(rawIt,sameKindList)=>{
    const tid=String(rawIt?.templateId||rawIt?.id||'').trim();
    const nm=normPackMatchName(rawIt?.name);
    if(tid&&sameKindList.some(x=>x&&String(x.templateId||x.id||'').trim()===tid)) return true;
    if(nm&&allSheetEntries.some(x=>x&&normPackMatchName(x.name)===nm)) return true;
    return false;
  };
  sourcePacks.forEach(pk=>{
    const {incPws,incAugs}=filterPowerPackEntries(pk,opts);
    incPws.forEach(rawPw=>{
      if(matchesConflict(rawPw,sheetPowers)){
        duplicates.push({kind:'power',id:String(rawPw.id||''),name:String(rawPw.name||'Unbenannte Kraft').trim()||'Unbenannte Kraft',packId:pk.id,packName:pk.name});
      }else{
        newCount++;
      }
    });
    incAugs.forEach(rawAug=>{
      if(matchesConflict(rawAug,sheetAugs)){
        duplicates.push({kind:'augment',id:String(rawAug.id||''),name:String(rawAug.name||'Unbenanntes Augment').trim()||'Unbenanntes Augment',packId:pk.id,packName:pk.name});
      }else{
        newCount++;
      }
    });
  });
  return {duplicates,newCount,totalCount:duplicates.length+newCount};
}
export function importPowerPackIntoSheet(rawPack,opts={}){
  const summary={addedSec:0,addedPw:0,addedAug:0,addedGenericAug:0,autoLinkedAugs:0,updatedPw:0,renamedOld:0,renamedNew:0,skipped:0,duplicateNames:[],fullSlotNotices:[],targetSectionNames:[]};
  const recordFullSlot=(augName,powerName)=>{
    const aClean=String(augName||'').trim()||'Augment', pClean=String(powerName||'').trim();
    if(pClean&&!summary.fullSlotNotices.some(x=>x.augName===aClean&&x.powerName===pClean)){
      summary.fullSlotNotices.push({augName:aClean,powerName:pClean});
    }
  };
  const sourcePacks=normalizePowerPackSources(rawPack);
  if(!sourcePacks.length) return summary;
  const allRefPacks=[...sourcePacks,...(Array.isArray(opts.allPacks)?opts.allPacks:(hooks.getAllLibraryPacks?.()||[]))];
  const targetSectionId=(opts.targetSectionId&&S.powerSections.some(s=>s.id===opts.targetSectionId))?String(opts.targetSectionId):'';
  const flattenIntoTargetSection=opts.flattenIntoTargetSection!==undefined?Boolean(opts.flattenIntoTargetSection):Boolean(targetSectionId);
  const itemSectionMap=(opts.itemSectionMap&&typeof opts.itemSectionMap==='object')?opts.itemSectionMap:null;
  const resolveItemOverrideSec=(kind,rawId)=>{
    const key=`${kind}:${String(rawId||'')}`;
    if(!itemSectionMap||!Object.prototype.hasOwnProperty.call(itemSectionMap,key)) return {explicit:false,secId:''};
    const raw=String(itemSectionMap[key]||'');
    if(raw==='__root__') return {explicit:true,secId:''};
    if(raw&&S.powerSections.some(s=>s&&s.id===raw)) return {explicit:true,secId:raw};
    return {explicit:false,secId:''};
  };
  const usedSecIds=new Set();
  const dedupeMode=['skipExisting','replaceInPlace','updateExisting','renameOld','renameNew'].includes(opts.dedupeMode)?opts.dedupeMode:'renameNew';
  const isReplace=(dedupeMode==='replaceInPlace'||dedupeMode==='updateExisting');
  const renameExistingConflictsAsOld=(rawName,sameKindExisting)=>{
    const renamedIds=new Set();
    const renameOne=item=>{
      if(!item||renamedIds.has(item.id)) return;
      renamedIds.add(item.id);
      item.name=makeSuffixedUniquePwName(item.name||rawName,'Alt',item.id);
      item.templateId='';
      summary.renamedOld++;
    };
    if(sameKindExisting) renameOne(sameKindExisting);
    let conflict=findDuplicatePwEntry(rawName,'');
    while(conflict){
      if(renamedIds.has(conflict.id)) break;
      renameOne(conflict);
      conflict=findDuplicatePwEntry(rawName,'');
    }
  };
  const collectedTags=[], packNames=[];
  const trackMeta=it=>{
    if(Array.isArray(it?.tags)) it.tags.forEach(tg=>{const c=String(tg||'').trim();if(c&&!isReservedPwTerm(c))collectedTags.push(c);});
  };
  const findExistingPower=rawPw=>{
    const tid=String(rawPw?.templateId||'').trim();
    if(tid){
      const byTid=S.powers.find(p=>p&&String(p.templateId||'').trim()===tid);
      if(byTid) return byTid;
    }
    const nm=normPackMatchName(rawPw?.name);
    if(nm){
      const byNm=S.powers.find(p=>p&&normPackMatchName(p.name)===nm);
      if(byNm) return byNm;
    }
    return null;
  };
  const findExistingAugment=(rawAug,mappedParentId)=>{
    const tid=String(rawAug?.templateId||'').trim();
    if(tid){
      const byTid=S.augments.find(a=>a&&String(a.templateId||'').trim()===tid);
      if(byTid) return byTid;
    }
    const nm=normPackMatchName(rawAug?.name);
    if(nm){
      if(mappedParentId){
        const samePar=S.augments.find(a=>a&&a.parentPowerId===mappedParentId&&normPackMatchName(a.name)===nm);
        if(samePar) return samePar;
      }
      const byNm=S.augments.find(a=>a&&normPackMatchName(a.name)===nm);
      if(byNm) return byNm;
    }
    return null;
  };

  sourcePacks.forEach(pk=>{
    if(pk.name) packNames.push(pk.name);
    let {incSecs,incPws,incAugs}=filterPowerPackEntries(pk,opts);
    if(targetSectionId&&flattenIntoTargetSection) incSecs=[];

    const secIdMap=new Map();
    const pwIdMap=new Map();
    const newSecEntries=[];
    const importedSecOldIds=new Set(incSecs.map(s=>String(s.id||'')).filter(Boolean));

    incSecs.forEach(rawSec=>{
      const oldId=String(rawSec.id||'');
      const oldParentId=String(rawSec.parentSectionId||'');
      const resolvedParent=(oldParentId&&secIdMap.has(oldParentId))?secIdMap.get(oldParentId):((oldParentId&&importedSecOldIds.has(oldParentId))?'':targetSectionId);
      const nm=normPackMatchName(rawSec.name);
      let reused=null;
      if((dedupeMode==='skipExisting'||isReplace)&&nm){
        reused=S.powerSections.find(s=>s&&normPackMatchName(s.name)===nm&&String(s.parentSectionId||'')===resolvedParent)
          ||S.powerSections.find(s=>s&&normPackMatchName(s.name)===nm)
          ||null;
      }
      if(reused){
        if(oldId) secIdMap.set(oldId,reused.id);
      }else{
        const newId=uid();
        const secObj={
          id:newId,
          name:String(rawSec.name||'Sektion'),
          color:isHex(rawSec.color)?rawSec.color:'',
          bgColor:isHex(rawSec.bgColor)?rawSec.bgColor:'',
          collapsed:Boolean(rawSec.collapsed),
          filterArt:findMainArt(rawSec.filterArt),
          parentSectionId:resolvedParent
        };
        S.powerSections.push(secObj);
        if(oldId) secIdMap.set(oldId,newId);
        newSecEntries.push({secObj,oldParentId});
        summary.addedSec++;
      }
    });

    newSecEntries.forEach(({secObj,oldParentId})=>{
      if(oldParentId&&secIdMap.has(oldParentId)){
        secObj.parentSectionId=secIdMap.get(oldParentId);
      }else{
        secObj.parentSectionId=targetSectionId;
      }
    });

    incPws.forEach(rawPw=>{
      const oldId=String(rawPw.id||'');
      const oldSecId=String(rawPw.sectionId||'');
      const ov=resolveItemOverrideSec('power',oldId);
      const mappedSecId=ov.explicit?ov.secId:((oldSecId&&secIdMap.has(oldSecId))?secIdMap.get(oldSecId):targetSectionId);
      const existingSameKind=findExistingPower(rawPw);
      const existingByNameAny=findDuplicatePwEntry(rawPw.name,'');
      const hasConflict=Boolean(existingSameKind||existingByNameAny);
      if(dedupeMode==='skipExisting'&&hasConflict){
        if(existingSameKind&&oldId) pwIdMap.set(oldId,existingSameKind.id);
        summary.skipped++;
        return;
      }
      if(isReplace&&existingSameKind){
        if(oldId) pwIdMap.set(oldId,existingSameKind.id);
        const keptSecId=(existingSameKind.sectionId&&S.powerSections.some(s=>s&&s.id===existingSameKind.sectionId))?existingSameKind.sectionId:'';
        const safeName=findDuplicatePwEntry(rawPw.name,existingSameKind.id)?makeSuffixedUniquePwName(rawPw.name,'Neu',existingSameKind.id):rawPw.name;
        const norm=normPwEntry({...clone(rawPw),name:safeName,id:existingSameKind.id,sectionId:keptSecId,showManual:false},false);
        norm.templateId=norm.templateId||existingSameKind.templateId||'';
        norm.collapsed=existingSameKind.collapsed;
        Object.assign(existingSameKind,norm);
        trackMeta(existingSameKind);
        summary.updatedPw++;
        return;
      }
      let finalName=rawPw.name;
      let clearTemplateId=false;
      if(dedupeMode==='renameOld'&&hasConflict){
        renameExistingConflictsAsOld(rawPw.name,existingSameKind);
        if(findDuplicatePwEntry(rawPw.name,'')){
          finalName=makeSuffixedUniquePwName(rawPw.name,'Neu');
        }
      }else if((dedupeMode==='renameNew'||(isReplace&&!existingSameKind))&&hasConflict){
        finalName=makeSuffixedUniquePwName(rawPw.name,'Neu');
        clearTemplateId=true;
        summary.renamedNew++;
      }
      const newId=uid();
      if(oldId) pwIdMap.set(oldId,newId);
      const norm=normPwEntry({...clone(rawPw),name:finalName,id:newId,sectionId:mappedSecId,showManual:false},false);
      if(clearTemplateId) norm.templateId='';
      S.powers.push(norm);
      if(mappedSecId) usedSecIds.add(mappedSecId);
      trackMeta(norm);
      summary.addedPw++;
    });

    incAugs.forEach(rawAug=>{
      const isGeneric=Boolean(rawAug.isGeneric||pk.isGenericPack);
      const allowDup=Boolean(rawAug.allowDuplicate);
      const oldParentId=isGeneric?'':String(rawAug.parentPowerId||'');
      const ov=resolveItemOverrideSec('augment',String(rawAug.id||''));
      let mappedParentId=(!isGeneric&&oldParentId&&pwIdMap.has(oldParentId))?pwIdMap.get(oldParentId):'';
      let autoLinkedByName=false;
      let fullSlotParentName='';
      if(!isGeneric&&!mappedParentId){
        const parentNameCand=resolveLibraryAugmentParentName(rawAug,pk,allRefPacks);
        const normParentName=normPackMatchName(parentNameCand);
        if(normParentName){
          const matchingPowers=S.powers.filter(p=>p&&normPackMatchName(p.name)===normParentName);
          const foundPower=matchingPowers.find(p=>getLinkedAugs(p.id).length<3)||matchingPowers[0]||null;
          if(foundPower){
            if(getLinkedAugs(foundPower.id).length<3){
              mappedParentId=foundPower.id;
              autoLinkedByName=true;
            }else{
              fullSlotParentName=String(foundPower.name||parentNameCand).trim();
            }
          }
        }
      }else if(mappedParentId&&getLinkedAugs(mappedParentId).length>=3){
        const fullPw=S.powers.find(p=>p&&p.id===mappedParentId);
        fullSlotParentName=String(fullPw?.name||'').trim();
        mappedParentId='';
      }
      const oldAugSecId=String(rawAug.sectionId||'');
      const mappedAugSecId=ov.explicit?ov.secId:((!isGeneric&&oldAugSecId&&secIdMap.has(oldAugSecId))?secIdMap.get(oldAugSecId):targetSectionId);
      const existingSameKind=findExistingAugment(rawAug,mappedParentId);
      const existingByNameAny=findDuplicatePwEntry(rawAug.name,'');
      const hasConflict=Boolean(existingSameKind||existingByNameAny);
      if(dedupeMode==='skipExisting'&&hasConflict){
        summary.skipped++;
        return;
      }
      if(isReplace&&existingSameKind){
        const keptParentId=(existingSameKind.parentPowerId&&S.powers.some(p=>p&&p.id===existingSameKind.parentPowerId))?existingSameKind.parentPowerId:'';
        const keptFreeSecId=(!keptParentId&&existingSameKind.sectionId&&S.powerSections.some(s=>s&&s.id===existingSameKind.sectionId))?existingSameKind.sectionId:'';
        const safeName=findDuplicatePwEntry(rawAug.name,existingSameKind.id)?makeSuffixedUniquePwName(rawAug.name,'Neu',existingSameKind.id):rawAug.name;
        const norm=normPwEntry({...clone(rawAug),name:safeName,id:existingSameKind.id,parentPowerId:keptParentId,sectionId:keptParentId?'':keptFreeSecId,isGeneric,allowDuplicate:allowDup,showManual:false},true);
        norm.templateId=norm.templateId||existingSameKind.templateId||'';
        norm.collapsed=existingSameKind.collapsed;
        Object.assign(existingSameKind,norm);
        trackMeta(existingSameKind);
        summary.updatedPw++;
        return;
      }
      let finalName=rawAug.name;
      let clearTemplateId=false;
      if(dedupeMode==='renameOld'&&hasConflict){
        renameExistingConflictsAsOld(rawAug.name,existingSameKind);
        if(findDuplicatePwEntry(rawAug.name,'')){
          finalName=makeSuffixedUniquePwName(rawAug.name,'Neu');
        }
      }else if((dedupeMode==='renameNew'||(isReplace&&!existingSameKind))&&hasConflict){
        finalName=makeSuffixedUniquePwName(rawAug.name,'Neu');
        clearTemplateId=true;
        summary.renamedNew++;
      }
      if(mappedParentId&&getLinkedAugs(mappedParentId).length>=3){
        const fullPw=S.powers.find(p=>p&&p.id===mappedParentId);
        fullSlotParentName=String(fullPw?.name||fullSlotParentName||'').trim();
        mappedParentId='';
      }
      if(!mappedParentId&&fullSlotParentName) recordFullSlot(finalName,fullSlotParentName);
      if(mappedParentId&&autoLinkedByName) summary.autoLinkedAugs++;
      const finalAugSecId=mappedParentId?'':mappedAugSecId;
      const newId=uid();
      const norm=normPwEntry({...clone(rawAug),name:finalName,id:newId,parentPowerId:mappedParentId,sectionId:finalAugSecId,isGeneric,allowDuplicate:allowDup,showManual:false},true);
      if(clearTemplateId) norm.templateId='';
      S.augments.push(norm);
      if(!mappedParentId&&finalAugSecId) usedSecIds.add(finalAugSecId);
      trackMeta(norm);
      summary.addedAug++;
      if(isGeneric) summary.addedGenericAug++;
    });
  });

  usedSecIds.forEach(sid=>{
    const sec=S.powerSections.find(s=>s&&s.id===sid);
    if(!sec) return;
    sec.collapsed=false;
    const sn=String(sec.name||'Sektion').trim();
    if(sn&&!summary.targetSectionNames.includes(sn)) summary.targetSectionNames.push(sn);
  });

  sanitizeSecHierarchy(S.powerSections);
  S.artList=[...DEF_MAIN_ARTS];
  S.actionSubList=[...DEF_ACTION_SUBS];
  if(collectedTags.length){S.pwTagList=sortAlpha([...(S.pwTagList||DEF_PW_TAGS),...collectedTags].filter(t=>!isReservedPwTerm(t)));}
  invalidateModsCache();
  if(summary.addedSec||summary.addedPw||summary.addedAug||summary.updatedPw||summary.renamedOld||summary.renamedNew){
    const lbl=packNames.length===1?packNames[0]:`${packNames.length} Pakete`;
    const parts=[];
    if(summary.addedSec) parts.push(`+${summary.addedSec} ${summary.addedSec===1?'Sektion':'Sektionen'}`);
    if(summary.addedPw) parts.push(`+${summary.addedPw} ${summary.addedPw===1?'Kraft':'Kräfte'}`);
    if(summary.addedAug) parts.push(`+${summary.addedAug} ${summary.addedAug===1?'Augment':'Augmente'}${summary.autoLinkedAugs?` (${summary.autoLinkedAugs} automatisch zugeordnet)`:''}`);
    if(summary.updatedPw) parts.push(`${summary.updatedPw} ersetzt`);
    if(summary.renamedOld) parts.push(`${summary.renamedOld} als „(Alt)“`);
    if(summary.renamedNew) parts.push(`${summary.renamedNew} als „(Neu)“`);
    if(summary.skipped) parts.push(`${summary.skipped} übersprungen`);
    logChron(`Kräfte-Paket importiert ("${lbl}"): ${parts.join(', ')}.`);
  }
  save();
  hooks.renderHeader?.();
  hooks.renderMain?.();
  hooks.syncDiceFromSheet?.();
  if(D.open) hooks.renderDice?.();
  if(!opts.silent&&summary.fullSlotNotices.length){
    const fullList=summary.fullSlotNotices.slice(0,3).map(x=>`„${x.augName}“ (Kraft „${x.powerName}“ hat bereits 3/3 Augmente)`).join(', ')+(summary.fullSlotNotices.length>3?` (+${summary.fullSlotNotices.length-3} weitere)`:'');
    toast(`⚠️ Als freies Augment importiert: ${fullList}`,5500);
  }
  return summary;
}

export const getAttrCol=(k,sheet=S)=>{const a=ATTRS.find(x=>x.k===k);return(a&&sheet.attrColors?.[a.g])||'#6aa3d8';};
export const getSecCol=(k,sheet=S)=>{
  const ks=String(k||'');
  if(ks.startsWith('ex_')){const ex=(sheet.extraSecList||[]).find(x=>'ex_'+x.id===ks);return ex?.color||'#34d399';}
  if(ks.startsWith('stres_')){const def=findStatusDef(ks.slice(6),sheet);return def?.color||'#38bdf8';}
  return ks==='cres'?(sheet.customRes?.color||'#c084fc'):(sheet.secColors?.[ks]||DEF_SEC_COLS[ks]);
};
export const getTrBonus=(k,sheet=S)=>TR_DEFS.reduce((s,b)=>s+(sheet.attributes[k].tr[b.i]?b.b:0),0);
export function getTrCost(k,i,sheet=S,attrsObj=null){
  const def=TR_DEFS[i], src=attrsObj||sheet.attributes, a=src?.[k]||{}, ms=a.trSp?.[i], mm=a.trMsp?.[i];
  const sp=(ms!==null&&ms!==undefined)?toInt(ms,def.sp):def.sp;
  const msp=(mm!==null&&mm!==undefined)?toInt(mm,def.msp):def.msp;
  return {sp,msp,defSp:def.sp,defMsp:def.msp,manual:(ms!==null&&ms!==undefined&&sp!==def.sp)||(mm!==null&&mm!==undefined&&msp!==def.msp)};
}
export const getAttrBase=(k,sheet=S)=>{const a=sheet.attributes[k];return toInt(a.vw)+toInt(a.pot)+getTrBonus(k,sheet)+toInt(a.mod);};
export const getAttrTot=(k,M=null,sheet=S)=>{const mods=M||calcActiveMods(sheet);return getAttrBase(k,sheet)+(mods[k]||0);};
export const getLpBase=(sheet=S)=>Math.max(0,resolveSecFormula('lp',null,sheet,{useBaseAttrs:true}).value+toInt(sheet.secondary.lpMod));
export const getLpMax=(M=null,sheet=S)=>{const mods=M||calcActiveMods(sheet);return Math.max(0,resolveSecFormula('lp',mods,sheet).value+toInt(sheet.secondary.lpMod)+mods.lpMax);};
export const getMlpBase=(sheet=S)=>Math.max(0,resolveSecFormula('mlp',null,sheet,{useBaseAttrs:true}).value+toInt(sheet.secondary.mlpMod));
export const getMlpMax=(M=null,sheet=S)=>{const mods=M||calcActiveMods(sheet);return Math.max(0,resolveSecFormula('mlp',mods,sheet).value+toInt(sheet.secondary.mlpMod)+mods.mlpMax);};
export const getLpRegenAuto=(M=null,sheet=S)=>{
  const mods=M||calcActiveMods(sheet);
  if(mods.lpRegenSet!==null&&mods.lpRegenSet!==undefined) return Math.max(0,toInt(mods.lpRegenSet,0));
  const base=Math.max(0,LP_REGEN_BASE+(mods.lpRegen||0));
  const mult=Number.isFinite(mods.lpRegenMult)?mods.lpRegenMult:1;
  return Math.max(0,Math.floor(base*mult));
};
export const getMlpRegenAuto=(M=null,sheet=S)=>{
  const mods=M||calcActiveMods(sheet);
  if(mods.mlpRegenSet!==null&&mods.mlpRegenSet!==undefined) return Math.max(0,toInt(mods.mlpRegenSet,0));
  const base=Math.max(0,MLP_REGEN_BASE+(mods.mlpRegen||0));
  const mult=Number.isFinite(mods.mlpRegenMult)?mods.mlpRegenMult:1;
  return Math.max(0,Math.floor(base*mult));
};
export const hasLpRegenOvr=(sheet=S)=>sheet.secondary.lpRegenOvr!==undefined&&sheet.secondary.lpRegenOvr!==null&&String(sheet.secondary.lpRegenOvr).trim()!=='';
export const hasMlpRegenOvr=(sheet=S)=>sheet.secondary.mlpRegenOvr!==undefined&&sheet.secondary.mlpRegenOvr!==null&&String(sheet.secondary.mlpRegenOvr).trim()!=='';
export const getLpRegen=(M=null,sheet=S)=>{const mods=M||calcActiveMods(sheet);return hasLpRegenOvr(sheet)?Math.max(0,toInt(sheet.secondary.lpRegenOvr,getLpRegenAuto(mods,sheet))):getLpRegenAuto(mods,sheet);};
export const getMlpRegen=(M=null,sheet=S)=>{const mods=M||calcActiveMods(sheet);return hasMlpRegenOvr(sheet)?Math.max(0,toInt(sheet.secondary.mlpRegenOvr,getMlpRegenAuto(mods,sheet))):getMlpRegenAuto(mods,sheet);};
export function performSimpleRest(opts = {}){
  const endedBefore=hooks.tickRestEvents?.('pauseStart')||[];
  invalidateModsCache(S);
  const M=calcActiveMods(), apInfo=getEffectivePoolCap('ap',M), mapInfo=getEffectivePoolCap('map',M);
  const apCap=apInfo.effMax, mapCap=mapInfo.effMax;
  if(toInt(S.secondary.apCurrent,apCap)<apCap) S.secondary.apCurrent=apCap;
  if(toInt(S.secondary.mapCurrent,mapCap)<mapCap) S.secondary.mapCurrent=mapCap;
  const endedAfter=hooks.tickRestEvents?.('pauseEnd')||[];
  invalidateModsCache(S);
  const resNotes=[];
  if(apInfo.reserved>0) resNotes.push(`−${apInfo.reserved} AP`);
  if(mapInfo.reserved>0) resNotes.push(`−${mapInfo.reserved} mAP`);
  const resTxt=resNotes.length?` (🔒 reserviert: ${resNotes.join(', ')})`:'';
  const fxParts=[];
  if(endedBefore.length) fxParts.push(`vor Pause beendet: ${endedBefore.join(', ')}`);
  if(endedAfter.length) fxParts.push(`nach Pause beendet: ${endedAfter.join(', ')}`);
  const fxTxt=fxParts.length?` • ⏱ ${fxParts.join(' | ')}`:'';
  logChron(`🔥 Pause: AP (${S.secondary.apCurrent}/${apCap}${apInfo.reserved?` von ${apInfo.fullMax}`:''}) und mAP (${S.secondary.mapCurrent}/${mapCap}${mapInfo.reserved?` von ${mapInfo.fullMax}`:''}) wiederhergestellt${resTxt}${fxTxt}.`);
  hooks.noteCharRest?.('pause');
  if(!opts?.silent){
    save(); hooks.renderHeader?.(); hooks.renderMain?.();
    toast(`🔥 Pause: AP (${S.secondary.apCurrent}) & mAP (${S.secondary.mapCurrent}) wiederhergestellt${resTxt}${fxTxt}!`);
  }
  return { endedBefore, endedAfter };
}
export function performFullRest(opts = {}){
  const endedBefore=hooks.tickRestEvents?.('restStart')||[];
  invalidateModsCache(S);
  const preM=calcActiveMods();
  const blockLpByStatus=Array.isArray(preM.blockRestLp)&&preM.blockRestLp.length>0?preM.blockRestLp:[];
  const blockMlpByStatus=Array.isArray(preM.blockRestMlp)&&preM.blockRestMlp.length>0?preM.blockRestMlp:[];
  if(S.burned&&typeof S.burned==='object') S.burned={};
  if(S.burnedWhy&&typeof S.burnedWhy==='object') S.burnedWhy={};
  let exhCleared=0, fatCleared=0;
  if(S.statusEffects?.erschoepfung?.active){
    exhCleared=Math.max(1,toInt(S.statusEffects.erschoepfung.stacks,1));
    S.statusEffects.erschoepfung.active=false;
    S.statusEffects.erschoepfung.stacks=1;
    S.statusEffects.erschoepfung.statOvr='';
  }
  if(S.statusEffects?.ermuedung?.active){
    fatCleared=Math.max(1,toInt(S.statusEffects.ermuedung.stacks,1));
    S.statusEffects.ermuedung.active=false;
    S.statusEffects.ermuedung.stacks=1;
    S.statusEffects.ermuedung.statOvr='';
  }
  invalidateModsCache(S);
  const M=calcActiveMods(), lpRegBase=getLpRegen(M), mlpRegBase=getMlpRegen(M);
  const hasUnruhe=Boolean(S.statusEffects?.unruhe?.active);
  const unruheStacksBefore=hasUnruhe?Math.max(1,toInt(S.statusEffects?.unruhe?.stacks,1)):0;
  let unruheStacksAfter=0;
  const hasGepflegt=Boolean(S.statusEffects?.gepflegt?.active);
  const gepflegtStacksBefore=hasGepflegt?Math.max(1,toInt(S.statusEffects?.gepflegt?.stacks,1)):0;
  let gepflegtApplied=false, gepflegtStacksAfter=gepflegtStacksBefore;
  const hasGetroestet=Boolean(S.statusEffects?.getroestet?.active);
  const getroestetStacksBefore=hasGetroestet?Math.max(1,toInt(S.statusEffects?.getroestet?.stacks,1)):0;
  let getroestetApplied=false, getroestetStacksAfter=getroestetStacksBefore;
  const lpReg=hasGepflegt?lpRegBase*2:lpRegBase;
  const mlpReg=hasGetroestet?mlpRegBase*2:mlpRegBase;
  const lpHeal=blockLpByStatus.length?0:lpReg, mlpHeal=(hasUnruhe||blockMlpByStatus.length)?0:mlpReg;
  const lpInfo=getEffectivePoolCap('lp',M), mlpInfo=getEffectivePoolCap('mlp',M), apInfo=getEffectivePoolCap('ap',M), mapInfo=getEffectivePoolCap('map',M);
  const lpCap=lpInfo.effMax, mlpCap=mlpInfo.effMax, apCap=apInfo.effMax, mapCap=mapInfo.effMax;
  const oldLp=toInt(S.secondary.lpCurrent,lpCap), oldMlp=toInt(S.secondary.mlpCurrent,mlpCap);
  if(!blockLpByStatus.length){
    S.secondary.lpCurrent=oldLp<lpCap?Math.min(lpCap,oldLp+lpHeal):oldLp;
    if(hasGepflegt){
      gepflegtApplied=true;
      if(gepflegtStacksBefore>1){
        gepflegtStacksAfter=gepflegtStacksBefore-1;
        S.statusEffects.gepflegt.stacks=gepflegtStacksAfter;
        S.statusEffects.gepflegt.active=true;
      }else{
        gepflegtStacksAfter=0;
        S.statusEffects.gepflegt.stacks=1;
        S.statusEffects.gepflegt.active=false;
      }
    }
  }
  if(hasUnruhe){
    S.secondary.mlpCurrent=Math.max(0,oldMlp-2);
    if(unruheStacksBefore>1){
      unruheStacksAfter=unruheStacksBefore-1;
      S.statusEffects.unruhe.stacks=unruheStacksAfter;
      S.statusEffects.unruhe.active=true;
    }else{
      unruheStacksAfter=0;
      S.statusEffects.unruhe.stacks=1;
      S.statusEffects.unruhe.active=false;
    }
  }else if(!blockMlpByStatus.length){
    S.secondary.mlpCurrent=oldMlp<mlpCap?Math.min(mlpCap,oldMlp+mlpHeal):oldMlp;
    if(hasGetroestet){
      getroestetApplied=true;
      if(getroestetStacksBefore>1){
        getroestetStacksAfter=getroestetStacksBefore-1;
        S.statusEffects.getroestet.stacks=getroestetStacksAfter;
        S.statusEffects.getroestet.active=true;
      }else{
        getroestetStacksAfter=0;
        S.statusEffects.getroestet.stacks=1;
        S.statusEffects.getroestet.active=false;
      }
    }
  }
  if(toInt(S.secondary.apCurrent,apCap)<apCap) S.secondary.apCurrent=apCap;
  if(toInt(S.secondary.mapCurrent,mapCap)<mapCap) S.secondary.mapCurrent=mapCap;
  const endedAfter=hooks.tickRestEvents?.('restEnd')||[];
  invalidateModsCache(S);
  hooks.noteCharRest?.('rest');
  const resNotes=[];
  if(lpInfo.reserved>0) resNotes.push(`−${lpInfo.reserved} LP`);
  if(mlpInfo.reserved>0) resNotes.push(`−${mlpInfo.reserved} mLP`);
  if(apInfo.reserved>0) resNotes.push(`−${apInfo.reserved} AP`);
  if(mapInfo.reserved>0) resNotes.push(`−${mapInfo.reserved} mAP`);
  const resTxt=resNotes.length?` (🔒 blockiert: ${resNotes.join(', ')})`:'';
  const fxParts=[];
  if(endedBefore.length) fxParts.push(`vor Rast beendet: ${endedBefore.join(', ')}`);
  if(endedAfter.length) fxParts.push(`nach Rast beendet: ${endedAfter.join(', ')}`);
  const fxTxt=fxParts.length?` • ⏱ ${fxParts.join(' | ')}`:'';
  const exhParts=[];
  if(exhCleared>0) exhParts.push(`Erschöpfung (${exhCleared}×)`);
  if(fatCleared>0) exhParts.push(`Ermüdung (${fatCleared}×)`);
  const exhTxt=exhParts.length?` • ${exhParts.join(' & ')} freigegeben`:'';
  const unruheStatusTxt=unruheStacksAfter>0
    ?`Unruhe ${unruheStacksBefore}× → ${unruheStacksAfter}×`
    :`Unruhe (${unruheStacksBefore}×) vollständig abgebaut`;
  const gepflegtTxt=gepflegtApplied
    ?` [Gepflegt: 2× LP-Reg. & doppelter Wundheilungs-Fortschritt, ${gepflegtStacksAfter>0?`${gepflegtStacksBefore}× → ${gepflegtStacksAfter}×`:'abgebaut'}]`
    :(hasGepflegt?' [Gepflegt erhalten, da LP-Reg. blockiert]':'');
  const getroestetTxt=getroestetApplied
    ?` [Getröstet: 2× mLP-Reg. & doppelter Traumaheilungs-Fortschritt, ${getroestetStacksAfter>0?`${getroestetStacksBefore}× → ${getroestetStacksAfter}×`:'abgebaut'}]`
    :(hasGetroestet?' [Getröstet erhalten, da mLP-Reg. blockiert]':'');
  const lpLogPart=blockLpByStatus.length
    ?`keine LP-Regeneration (${blockLpByStatus.join(', ')}; ${S.secondary.lpCurrent}/${lpCap})${gepflegtTxt}`
    :`+${lpHeal} LP (${lpReg}${gepflegtApplied?' · 2× Gepflegt':''} → ${S.secondary.lpCurrent}/${lpCap}${lpInfo.reserved?` von ${lpInfo.fullMax}`:''})${gepflegtTxt}`;
  const mlpLogPart=hasUnruhe
    ?`${unruheStatusTxt}: keine mLP-Regeneration, −2 mLP (→ ${S.secondary.mlpCurrent}/${mlpCap})${getroestetTxt}`
    :(blockMlpByStatus.length
      ?`keine mLP-Regeneration (${blockMlpByStatus.join(', ')}; ${S.secondary.mlpCurrent}/${mlpCap})${getroestetTxt}`
      :`+${mlpHeal} mLP (${mlpReg}${getroestetApplied?' · 2× Getröstet':''} → ${S.secondary.mlpCurrent}/${mlpCap}${mlpInfo.reserved?` von ${mlpInfo.fullMax}`:''})${getroestetTxt}`);
  logChron(`🌙 Erholsame Rast: ${lpLogPart}, ${mlpLogPart} sowie AP/mAP und ausgebrannte Ressourcen wiederhergestellt${exhTxt}${resTxt}${fxTxt}.`);
  if(!opts?.silent){
    save(); hooks.renderHeader?.(); hooks.renderMain?.();
    toast(hasUnruhe
      ?`🌙 Erholsame Rast (${unruheStatusTxt}): LP (${S.secondary.lpCurrent}/${lpCap}), −2 mLP (${S.secondary.mlpCurrent}/${mlpCap}) & AP/mAP wiederhergestellt${exhTxt}${resTxt}${fxTxt}!`
      :`🌙 Erholsame Rast: LP (${S.secondary.lpCurrent}/${lpCap}), mLP (${S.secondary.mlpCurrent}/${mlpCap}) & AP/mAP wiederhergestellt${exhTxt}${resTxt}${fxTxt}!`);
  }
  return { endedBefore, endedAfter, gepflegtApplied, getroestetApplied, lpHeal, mlpHeal, exhCleared, fatCleared };
}
export const getIniBase=(sheet=S)=>resolveSecFormula('ini',null,sheet,{useBaseAttrs:true}).value+toInt(sheet.secondary.iniMod);
export const getIniTot=(M=null,sheet=S)=>{const mods=M||calcActiveMods(sheet);return resolveSecFormula('ini',mods,sheet).value+toInt(sheet.secondary.iniMod)+mods.ini;};
export const getApBase=(sheet=S)=>{const rf=resolveSecFormula('ap',null,sheet,{useBaseAttrs:true});return rf?Math.max(0,rf.value+toInt(sheet.secondary.apMod,0)):toInt(sheet.secondary.apMax,3);};
export const getApMax=(M=null,sheet=S)=>{const mods=M||calcActiveMods(sheet);const rf=resolveSecFormula('ap',mods,sheet);return rf?Math.max(0,rf.value+toInt(sheet.secondary.apMod,0)+mods.apMax):Math.max(0,toInt(sheet.secondary.apMax,3)+mods.apMax);};
export const getMapBase=(sheet=S)=>{const rf=resolveSecFormula('map',null,sheet,{useBaseAttrs:true});return rf?Math.max(0,rf.value+toInt(sheet.secondary.mapMod,0)):toInt(sheet.secondary.mapMax,3);};
export const getMapMax=(M=null,sheet=S)=>{const mods=M||calcActiveMods(sheet);const rf=resolveSecFormula('map',mods,sheet);return rf?Math.max(0,rf.value+toInt(sheet.secondary.mapMod,0)+mods.mapMax):Math.max(0,toInt(sheet.secondary.mapMax,3)+mods.mapMax);};
export const getCresBase=(sheet=S)=>{const rf=resolveSecFormula('cres',null,sheet,{useBaseAttrs:true});return rf?Math.max(0,rf.value+toInt(sheet.customRes?.mod,0)):toInt(sheet.customRes.max,3);};
export const getCresMax=(M=null,sheet=S)=>{const mods=M||calcActiveMods(sheet);const rf=resolveSecFormula('cres',mods,sheet);return rf?Math.max(0,rf.value+toInt(sheet.customRes?.mod,0)+mods.cresMax):Math.max(0,toInt(sheet.customRes.max,3)+mods.cresMax);};
export const getExtraSecBase=(ex,sheet=S)=>{const rf=ex?resolveSecFormula('ex_'+ex.id,null,sheet,{useBaseAttrs:true}):null;return rf?Math.max(0,rf.value+toInt(ex?.mod,0)):toInt(ex?.max,3);};
export const getExtraSecMax=(ex,M=null,sheet=S)=>{if(!ex)return 0;const mods=M||calcActiveMods(sheet);const rf=resolveSecFormula('ex_'+ex.id,mods,sheet);return rf?Math.max(0,rf.value+toInt(ex?.mod,0)+(mods.extraSec?.[ex?.id]||0)):Math.max(0,toInt(ex?.max,3)+(mods.extraSec?.[ex?.id]||0));};
export const getBstAuto=(sheet=S)=>Math.max(0,Math.floor(toFlt(sheet.movements?.[0]?.base,5)/5));
export const hasBstOvr=(sheet=S)=>sheet.bstOvr!==undefined&&sheet.bstOvr!==null&&String(sheet.bstOvr).trim()!=='';
export const getBstBase=(sheet=S)=>hasBstOvr(sheet)?toInt(sheet.bstOvr,getBstAuto(sheet)):getBstAuto(sheet);
export const getEffBst=(M=null,sheet=S)=>{const mods=M||calcActiveMods(sheet);return getBstBase(sheet)+(mods.bst||0);};
export function withPoolSync(fn){
  const M1=calcActiveMods(),oL=getLpMax(M1),oM=getMlpMax(M1),oA=getApMax(M1),oMA=getMapMax(M1),oC=getCresMax(M1);
  const oLc=getEffectivePoolCap('lp',M1).effMax,oMc=getEffectivePoolCap('mlp',M1).effMax,oAc=getEffectivePoolCap('ap',M1).effMax,oMAc=getEffectivePoolCap('map',M1).effMax,oCc=getEffectivePoolCap('cres',M1).effMax;
  const oStLp=M1.statusLp||0,oStMlp=M1.statusMlp||0;
  const oExhLp=M1.exhaustionLp||0,oFatMlp=M1.fatigueMlp||0;
  const oEx={}, oExc={}; (S.extraSecList||[]).forEach(x=>{oEx[x.id]=getExtraSecMax(x,M1);oExc[x.id]=getEffectivePoolCap('ex_'+x.id,M1).effMax;});
  fn();
  invalidateModsCache(S);
  const M2=calcActiveMods();
  const capLp=getEffectivePoolCap('lp',M2), capMlp=getEffectivePoolCap('mlp',M2), capAp=getEffectivePoolCap('ap',M2), capMap=getEffectivePoolCap('map',M2), capCres=getEffectivePoolCap('cres',M2);
  const dStLp=(M2.statusLp||0)-oStLp, dStMlp=(M2.statusMlp||0)-oStMlp;
  const dExhLp=(M2.exhaustionLp||0)-oExhLp, dFatMlp=(M2.fatigueMlp||0)-oFatMlp;
  if(dStLp!==0){
    const nxt=toInt(S.secondary.lpCurrent)+dStLp;
    S.secondary.lpCurrent=capLp.reserved>0?Math.min(nxt,capLp.effMax):nxt;
  }else if(dExhLp!==0){
    if(dExhLp>0 && toInt(S.secondary.lpCurrent,0)>capLp.effMax) S.secondary.lpCurrent=capLp.effMax;
  }else if(S.secondary.lpCurrent===oL||S.secondary.lpCurrent===oLc){
    S.secondary.lpCurrent=capLp.reserved>0?capLp.effMax:getLpMax(M2);
  }
  if(dStMlp!==0){
    const nxt=toInt(S.secondary.mlpCurrent)+dStMlp;
    S.secondary.mlpCurrent=capMlp.reserved>0?Math.min(nxt,capMlp.effMax):nxt;
  }else if(dFatMlp!==0){
    if(dFatMlp>0 && toInt(S.secondary.mlpCurrent,0)>capMlp.effMax) S.secondary.mlpCurrent=capMlp.effMax;
  }else if(S.secondary.mlpCurrent===oM||S.secondary.mlpCurrent===oMc){
    S.secondary.mlpCurrent=capMlp.reserved>0?capMlp.effMax:getMlpMax(M2);
  }
  if(S.secondary.apCurrent===oA||S.secondary.apCurrent===oAc) S.secondary.apCurrent=capAp.reserved>0?capAp.effMax:getApMax(M2);
  if(S.secondary.mapCurrent===oMA||S.secondary.mapCurrent===oMAc) S.secondary.mapCurrent=capMap.reserved>0?capMap.effMax:getMapMax(M2);
  if(S.customRes.current===oC||S.customRes.current===oCc) S.customRes.current=capCres.reserved>0?capCres.effMax:getCresMax(M2);
  (S.extraSecList||[]).forEach(x=>{
    const capEx=getEffectivePoolCap('ex_'+x.id,M2);
    if(x.current===oEx[x.id]||x.current===oExc[x.id]) x.current=capEx.reserved>0?capEx.effMax:getExtraSecMax(x,M2);
  });
}
export const getSkAutoBonus=r=>SK_RANKS[r]?SK_RANKS[r].b:0;
export const hasSkBonusOvr=sk=>Boolean(sk&&sk.bonusOvr!==undefined&&sk.bonusOvr!==null&&String(sk.bonusOvr).trim()!=='');
export const getSkBonus=skOrRank=>{
  if(skOrRank&&typeof skOrRank==='object'){
    const auto=getSkAutoBonus(skOrRank.rank);
    return hasSkBonusOvr(skOrRank)?toInt(skOrRank.bonusOvr,auto):auto;
  }
  return getSkAutoBonus(skOrRank);
};
export const findPwItem=(kind,id,sheet=S)=>(kind==='augment'?(sheet.augments||[]):(sheet.powers||[])).find(x=>x.id===id);
export const findEqItem=(kind,id,sheet=S)=>{const m={weapon:sheet.weapons,ammo:sheet.ammos,armor:sheet.armors,inv:sheet.inventory}[kind];return (m||[]).find(x=>x.id===id);};
export const getLinkedAugs=(pid,sheet=S)=>(sheet.augments||[]).filter(a=>a.parentPowerId===pid);
export const getUnlinkedAugs=(sheet=S)=>(sheet.augments||[]).filter(a=>!a.parentPowerId||!(sheet.powers||[]).some(p=>p.id===a.parentPowerId));
export const getValidPwSecId=(secId,sheet=S)=>(secId&&(sheet.powerSections||[]).some(s=>s.id===secId))?String(secId):'';
export const getUnlinkedAugsInSec=(secId,sheet=S)=>getUnlinkedAugs(sheet).filter(a=>getValidPwSecId(a.sectionId,sheet)===secId);
export const getRootUnlinkedAugs=(sheet=S)=>getUnlinkedAugs(sheet).filter(a=>!getValidPwSecId(a.sectionId,sheet));
export function linkAugToPower(ag,powerId){
  if(!ag) return;
  ag.parentPowerId=String(powerId||'');
  ag.sectionId='';
}
export function unlinkAugFromPower(ag,sheet=S){
  if(!ag) return;
  if(ag.parentPowerId){
    const prevPar=(sheet.powers||[]).find(p=>p.id===ag.parentPowerId);
    ag.sectionId=getValidPwSecId(prevPar?.sectionId,sheet);
    ag.parentPowerId='';
  }
}

export function calcPwCost(it){const t=PW_TIERS[it.tier]||PW_TIERS.marginal;if(it.tier==='basisaktion'&&!it.manualCost)return {sp:0,msp:0};return it.manualCost?{sp:toInt(it.sp,t.sp),msp:toInt(it.msp,t.msp)}:{sp:t.sp,msp:t.msp};}
export function getGroupMspInfo(kind,it,sheet=S){
  const grp=kind==='power'?[it,...getLinkedAugs(it.id,sheet)]:(it.parentPowerId&&(sheet.powers||[]).find(p=>p.id===it.parentPowerId)?[(sheet.powers||[]).find(p=>p.id===it.parentPowerId),...getLinkedAugs(it.parentPowerId,sheet)]:[it]);
  const otherHasMsp=grp.some(m=>m.id!==it.id&&(m.tier==='grandios'||calcPwCost(m).msp>=1));
  const totalMsp=grp.reduce((s,m)=>s+calcPwCost(m).msp,0);
  return {otherHasMsp,totalMsp,overLimit:totalMsp>1};
}
export function calcSkCost(sk){
  const auto=calcAutoSkCost(sk.category,sk.rank);
  if(sk.manualCost) return {sp:toInt(sk.customSp,0),msp:toInt(sk.customMsp,0),autoSp:auto.sp,autoMsp:auto.msp,manual:true};
  return {sp:auto.sp,msp:auto.msp,autoSp:auto.sp,autoMsp:auto.msp,manual:false};
}
export function calcProg(M=null,sheet=S){
  const mods=M||calcActiveMods(sheet);
  const spMod=mods.spMod||0,spModSrc=fmtSrcLines(mods,'spMod');
  const lvl=Math.max(1,toInt(sheet.progression.level,1)),baseSp=lvl*5,baseMsp=Math.floor(lvl/10),bonusSp=toInt(sheet.progression.bonusSp),totSp=baseSp+bonusSp+spMod,totMsp=baseMsp+toInt(sheet.progression.bonusMsp);
  let trSp=0,trMsp=0,skSp=0,skMsp=0,pwSp=0,pwMsp=0;
  const baseAttrs=getBaseFormAttributes(sheet);
  const baseSkills=getBaseFormSkills(sheet);
  const basePw=getBaseFormPowers(sheet);
  ATTRS.forEach(a=>TR_DEFS.forEach(b=>{if(baseAttrs?.[a.k]?.tr?.[b.i]){const tc=getTrCost(a.k,b.i,sheet,baseAttrs);trSp+=tc.sp;trMsp+=tc.msp;}}));
  baseSkills.forEach(sk=>{const c=calcSkCost(sk);skSp+=c.sp;skMsp+=c.msp;});
  [...basePw.powers,...basePw.augments].forEach(it=>{const c=calcPwCost(it);pwSp+=c.sp;pwMsp+=c.msp;});
  const spSpent=trSp+skSp+pwSp,mspSpent=trMsp+skMsp+pwMsp;
  return {lvl,baseSp,baseMsp,bonusSp,spMod,spModSrc,totSp,totMsp,trSp,trMsp,skSp,skMsp,pwSp,pwMsp,spSpent,mspSpent,spRem:totSp-spSpent,mspRem:totMsp-mspSpent};
}

export function isWeaponOneHanded(w){
  if(!w) return false;
  if(w.hand==='none') return false;
  if(w.grip==='2h'||w.hand==='both') return false;
  if(w.grip==='1h'||w.hand==='main'||w.hand==='off') return true;
  return Array.isArray(w.tags)&&w.tags.some(t=>/^(?:einh[äa]ndig|beidh[äa]ndig)\b/i.test(String(t?.name||'').trim()));
}

export function getEquippedWeaponsForSkill(skillId,sheet=S){
  const sid=String(skillId||'').trim();
  if(!sid) return [];
  return (sheet?.weapons||[]).filter(w=>w&&w.equipped!==false&&w.skillId===sid);
}

export function getWeaponDualWieldInfo(weapon,sheet=S){
  const target=sheet||S;
  const handRole=weapon?.hand||(weapon?.grip==='2h'?'both':'');
  const baseLabel=handRole==='main'?'Haupthand':handRole==='off'?'Nebenhand':handRole==='both'?'Zweihändig':handRole==='none'?'Keine Hand':'';
  const isExplicitOffHand=Boolean(weapon&&weapon.equipped!==false&&weapon.hand==='off');
  if(!weapon||weapon.equipped===false||!isWeaponOneHanded(weapon)){
    return {
      isDualWield:false,
      isOffHand:isExplicitOffHand,
      role:handRole,
      label:baseLabel,
      dis:0,
      singleDis:isExplicitOffHand?1:0,
      dualDis:isExplicitOffHand?2:1,
      peer:null,
      mainWp:handRole==='main'?weapon:null,
      offWp:isExplicitOffHand?weapon:null,
      sameHandConflict:'',
      peers:[]
    };
  }
  const eq1h=(target?.weapons||[]).filter(x=>x&&x.equipped!==false&&isWeaponOneHanded(x));
  if(eq1h.length<2){
    return {
      isDualWield:false,
      isOffHand:isExplicitOffHand,
      role:handRole,
      label:baseLabel,
      dis:0,
      singleDis:isExplicitOffHand?1:0,
      dualDis:isExplicitOffHand?2:1,
      peer:null,
      mainWp:handRole==='main'?weapon:null,
      offWp:isExplicitOffHand?weapon:null,
      sameHandConflict:'',
      peers:[]
    };
  }
  const peers=eq1h.filter(x=>x.id!==weapon.id);
  let role='main';
  if(weapon.hand==='off') role='off';
  else if(weapon.hand==='main') role='main';
  else if(peers.some(x=>x.hand==='main')) role='off';
  else if(peers.some(x=>x.hand==='off')) role='main';
  else role=eq1h[0]?.id===weapon.id?'main':'off';
  const prefPeer=role==='main'
    ?(peers.find(x=>x.hand==='off')||peers.find(x=>x.hand!=='main')||peers[0]||null)
    :(peers.find(x=>x.hand==='main')||peers.find(x=>x.hand!=='off')||peers[0]||null);
  const mainWp=role==='main'?weapon:(peers.find(x=>x.hand==='main')||prefPeer);
  const offWp=role==='off'?weapon:(peers.find(x=>x.hand==='off')||prefPeer);
  let sameHandConflict='';
  if(weapon.hand==='main'&&peers.length&&!peers.some(x=>x.hand==='off')&&peers.every(x=>x.hand==='main')){
    sameHandConflict='main';
  }else if(weapon.hand==='off'&&peers.length&&!peers.some(x=>x.hand==='main')&&peers.every(x=>x.hand==='off')){
    sameHandConflict='off';
  }
  return {
    isDualWield:true,
    isOffHand:isExplicitOffHand,
    role,
    label:role==='off'?'Nebenhand':'Haupthand',
    dis:role==='off'?2:1,
    singleDis:isExplicitOffHand?1:0,
    dualDis:role==='off'?2:1,
    peer:prefPeer,
    mainWp,
    offWp,
    sameHandConflict,
    peers
  };
}

export function getDualWieldPair(weapon,sheet=S){
  const target=sheet||S;
  const info=weapon?getWeaponDualWieldInfo(weapon,target):null;
  if(!weapon||!info||!info.isDualWield||!info.peers.length){
    return {active:false,mainWeapon:null,offWeapon:null,selectedRole:info?.role||'',info};
  }
  const mainWeapon=info.role==='main'
    ?weapon
    :(info.peers.find(p=>p.hand==='main')||info.peers[0]);
  const offWeapon=info.role==='off'
    ?weapon
    :(info.peers.find(p=>p.hand==='off'&&p.id!==mainWeapon?.id)||info.peers.find(p=>p.id!==mainWeapon?.id)||info.peers[0]);
  if(!mainWeapon||!offWeapon||mainWeapon.id===offWeapon.id){
    return {active:false,mainWeapon:null,offWeapon:null,selectedRole:info.role||'',info};
  }
  return {
    active:true,
    mainWeapon,
    offWeapon,
    selectedRole:weapon.id===offWeapon.id?'off':'main',
    info
  };
}

export function resolveDualWieldPenalty(weapon,dualWieldOvr='off',sheet=S){
  const dw=getWeaponDualWieldInfo(weapon,sheet);
  const rawOvr=String(dualWieldOvr||'').trim();
  const ovr=['off','auto','main','offhand','none'].includes(rawOvr)?rawOvr:'off';
  const isExplicitOffHand=Boolean(dw.isOffHand);
  if(!weapon){
    return {mode:ovr,dis:0,isDualAttack:false,isOffHand:false,label:'',detail:'',srcName:'',dw};
  }
  if(ovr==='none'){
    return {
      mode:'none',
      dis:0,
      isDualAttack:false,
      isOffHand:isExplicitOffHand,
      label:'Kein Hand-Malus',
      detail:'0N (ignoriert)',
      srcName:'',
      dw
    };
  }
  if(ovr==='off'){
    if(isExplicitOffHand){
      return {
        mode:'off',
        dis:1,
        isDualAttack:false,
        isOffHand:true,
        label:'Einzelangriff · Nebenhand',
        detail:'+1N Nebenhand',
        srcName:'Nebenhand (Einzelangriff)',
        dw
      };
    }
    return {
      mode:'off',
      dis:0,
      isDualAttack:false,
      isOffHand:false,
      label:dw.role==='main'?'Einzelangriff · Haupthand':'Nur diese Waffe',
      detail:'0N',
      srcName:'',
      dw
    };
  }
  if(ovr==='main'){
    return {
      mode:'main',
      dis:1,
      isDualAttack:true,
      isOffHand:false,
      label:'Beidhändig · Haupthand',
      detail:'+1N Beidhändig',
      srcName:'Beidhändiger Angriff • Haupthand',
      dw
    };
  }
  if(ovr==='offhand'){
    return {
      mode:'offhand',
      dis:2,
      isDualAttack:true,
      isOffHand:true,
      label:'Beidhändig · Nebenhand',
      detail:'+1N Beidhändig + 1N Nebenhand',
      srcName:'Beidhändiger Angriff • Nebenhand',
      dw
    };
  }
  if(dw.isDualWield){
    const isOff=dw.role==='off';
    return {
      mode:'auto',
      dis:isOff?2:1,
      isDualAttack:true,
      isOffHand:isOff,
      label:isOff?'Beidhändig · Nebenhand':'Beidhändig · Haupthand',
      detail:isOff?'+1N Beidhändig + 1N Nebenhand':'+1N Beidhändig',
      srcName:isOff?'Beidhändiger Angriff • Nebenhand':'Beidhändiger Angriff • Haupthand',
      dw
    };
  }
  if(isExplicitOffHand){
    return {
      mode:'auto',
      dis:1,
      isDualAttack:false,
      isOffHand:true,
      label:'Einzelangriff · Nebenhand',
      detail:'+1N Nebenhand',
      srcName:'Nebenhand (Einzelangriff)',
      dw
    };
  }
  return {
    mode:'auto',
    dis:0,
    isDualAttack:false,
    isOffHand:false,
    label:'Nur diese Waffe',
    detail:'0N',
    srcName:'',
    dw
  };
}

export function getWeaponHandCount(weapon){
  if(!weapon) return 1;
  if(weapon.hand==='none') return 0;
  return (weapon.hand==='both'||weapon.grip==='2h')?2:1;
}

export function getShieldHandCount(ar){
  if(!ar) return 1;
  if(ar.hand==='none') return 0;
  if(ar.hand==='both') return 2;
  return 1;
}

export function getHandAllocationInfo(sheet=S){
  const target=sheet||S;
  const items=[];
  (target?.weapons||[]).forEach(w=>{
    if(!w||w.equipped===false) return;
    const hands=getWeaponHandCount(w);
    if(hands<=0) return;
    const name=String(w.name||'').trim()||getWeaponSubtype(w.wType).label;
    items.push({id:w.id,name,kind:'weapon',hands});
  });
  (target?.armors||[]).forEach(ar=>{
    if(!ar||!isArmorShield(ar)||ar.equipped===false) return;
    const hands=getShieldHandCount(ar);
    if(hands<=0) return;
    const name=String(ar.name||'').trim()||'Schild';
    items.push({id:ar.id,name,kind:'shield',hands});
  });
  const totalHands=items.reduce((sum,it)=>sum+it.hands,0);
  const has2H=items.some(it=>it.hands>=2);
  const hasShield=items.some(it=>it.kind==='shield');
  const hasConflict=totalHands>2;
  const itemsSummary=items.map(it=>`${it.name} (${it.hands}H)`).join(' + ');
  const headline=has2H
    ?`Ungewöhnliche Handverteilung: ${totalHands} Hände belegt (2H-Waffe + weitere Ausrüstung)`
    :`Ungewöhnliche Handverteilung: ${totalHands} Hände gleichzeitig belegt`;
  const hint='Als regulärer 2-händiger Charakter kannst du nicht alle angelegten Waffen/Schilde gleichzeitig führen. Das Anlegen bleibt erlaubt (z. B. für Charaktere mit mehr als 2 Armen).';
  return {hasConflict,totalHands,has2H,hasShield,items,itemsSummary,headline,hint};
}

export function getWeaponRollMeta(w,M=null,sheet=S){
  const mods=M||calcActiveMods(sheet);
  const hasMassiv=isWeaponMassiv(w);
  const attrKey=hasMassiv?'ST':(ATTRS.some(a=>a.k===w?.wAttr)?w.wAttr:'PR');
  const attrVal=getAttrTot(attrKey,mods,sheet);
  const sk=w?.skillId?(sheet.skills||[]).find(s=>s.id===w.skillId):null;
  const skBonus=sk?getSkBonus(sk):0;
  const pool=attrVal+skBonus;
  const hasBlock=isWeaponBlockable(w);
  return {attrKey,attrVal,sk,skBonus,pool,hasMassiv,hasBlock};
}

export function getShieldRollMeta(ar,M=null,sheet=S){
  const mods=M||calcActiveMods(sheet);
  const attrKey=ATTRS.some(a=>a.k===ar?.wAttr)?ar.wAttr:'ST';
  const attrVal=getAttrTot(attrKey,mods,sheet);
  const sk=ar?.skillId?(sheet.skills||[]).find(s=>s.id===ar.skillId):null;
  const skBonus=sk?getSkBonus(sk):0;
  const pool=attrVal+skBonus;
  const blockModEv=evalEqStatVal(ar?.blockMod,mods,sheet,{clampMin:-10,clampMax:10});
  const blockMod=blockModEv.val;
  return {attrKey,attrVal,sk,skBonus,pool,blockMod,blockModEv,hasBlock:true};
}

export function resolvePowerActionSkill(ar,sheet=S){
  if(!ar) return null;
  const skills=(sheet?.skills||[]).filter(Boolean);
  if(ar.skillId){
    const byId=skills.find(s=>s.id===ar.skillId);
    if(byId) return byId;
  }
  const nm=String(ar.skillName||'').trim().toLowerCase();
  if(nm){
    const exact=skills.find(s=>String(s.name||'').trim().toLowerCase()===nm);
    if(exact) return exact;
  }
  return null;
}

export function evalPowerDmgBonus(rawBonus,M=null,sheet=S,scalingCtx=null){
  const raw=String(rawBonus??'0').trim();
  if(!raw||raw==='0'||raw==='+0'||raw==='-0'){
    return {val:0,ok:true,isFormula:false,raw:'0',breakdown:'',hasScalingMod:false,scalingSummary:'',scalingUsed:[]};
  }
  if(/^[+-]?\d+$/.test(raw)){
    return {val:toInt(raw,0),ok:true,isFormula:false,raw,breakdown:'',hasScalingMod:false,scalingSummary:'',scalingUsed:[]};
  }
  const inner=raw.startsWith('{{')&&raw.endsWith('}}')?raw.slice(2,-2).trim():raw;
  const res=evalDynamicFormula(inner,M||calcActiveMods(sheet),sheet,{scalingCtx});
  if(res.ok){
    const rounded=Math.round(res.value);
    return {val:rounded,ok:true,isFormula:true,raw,breakdown:res.breakdown,hasScalingMod:Boolean(res.hasScalingMod),scalingSummary:res.scalingSummary||'',scalingUsed:res.scalingUsed||[]};
  }
  return {val:0,ok:false,isFormula:true,raw,breakdown:res.error||'Ungültige Formel',hasScalingMod:false,scalingSummary:'',scalingUsed:[]};
}

export function getFlinkHitDisadvantage(targetSheet=null){
  if(!targetSheet||!targetSheet.statusEffects) return {dis:0,stacks:0,label:''};
  const st=targetSheet.statusEffects.flink;
  if(!st||!st.active) return {dis:0,stacks:0,label:''};
  const stacks=Math.max(1,toInt(st.stacks,1));
  return {dis:stacks,stacks,label:`Flink (${stacks})`};
}

export function getPowerActionRollMeta(it,M=null,sheet=S,rollIdx=0,opts={}){
  const mods=M||calcActiveMods(sheet);
  const rawAr=(rollIdx>0&&Array.isArray(it?.extraRolls)&&it.extraRolls[rollIdx-1])?it.extraRolls[rollIdx-1]:it?.actionRoll;
  const ar=normActionRoll(rawAr);
  if(rollIdx>0&&rawAr&&rawAr.enabled===undefined) ar.enabled=true;
  const sk=resolvePowerActionSkill(ar,sheet);
  const skBonus=sk?getSkBonus(sk):0;
  const attrKey=ATTRS.some(a=>a.k===ar.attrKey)?ar.attrKey:(sk&&ATTRS.some(a=>a.k===sk.linkedAttr)?sk.linkedAttr:'');
  const attrVal=attrKey?getAttrTot(attrKey,mods,sheet):0;
  const pool=attrVal+skBonus;
  const rollCat=ar.rollCat||'Normaler Test';
  const dmgPool=normDmgPool(ar.dmgPool);
  const dmgMode=ar.dmgMode==='fixed'?'fixed':'eg';
  const scalingCtx=opts?.scalingCtx||{
    powerItem:it,
    powerId:String(it?.id||''),
    powerName:String(it?.name||'').trim(),
    sk,
    attrKey,
    includeActionPreparation:false,
    prepPaused:Boolean(opts?.prepPaused)
  };
  const bonusEval=ar.dealsEgDmg?evalPowerDmgBonus(ar.dmgBonus,mods,sheet,scalingCtx):{val:0,ok:true,isFormula:false,raw:'0',breakdown:'',hasScalingMod:false,scalingSummary:'',scalingUsed:[]};
  const bonusMlpEval=ar.dealsEgDmg?evalPowerDmgBonus(ar.dmgBonusMlp,mods,sheet,scalingCtx):{val:0,ok:true,isFormula:false,raw:'0',breakdown:'',hasScalingMod:false,scalingSummary:'',scalingUsed:[]};
  const bonusApEval=ar.dealsEgDmg?evalPowerDmgBonus(ar.dmgBonusAp,mods,sheet,scalingCtx):{val:0,ok:true,isFormula:false,raw:'0',breakdown:'',hasScalingMod:false,scalingSummary:'',scalingUsed:[]};
  const bonusMapEval=ar.dealsEgDmg?evalPowerDmgBonus(ar.dmgBonusMap,mods,sheet,scalingCtx):{val:0,ok:true,isFormula:false,raw:'0',breakdown:'',hasScalingMod:false,scalingSummary:'',scalingUsed:[]};
  const dmgTypes=Array.isArray(ar.dmgTypes)&&ar.dmgTypes.length?ar.dmgTypes:(ar.replaceDmgType&&ar.dmgType?[ar.dmgType]:[]);
  const dmgTypesMlp=Array.isArray(ar.dmgTypesMlp)?ar.dmgTypesMlp:[];
  const replaceDmgType=Boolean(ar.dealsEgDmg&&ar.replaceDmgType&&dmgTypes.length);
  const replaceDmgTypeMlp=Boolean(ar.dealsEgDmg&&ar.replaceDmgTypeMlp&&dmgTypesMlp.length);
  const dmgTypeStr=dmgTypes.join(' + ')||(ar.dmgType||'');
  const dmgTypeMlpStr=dmgTypesMlp.join(' + ');
  const dmgOpt=(replaceDmgType&&dmgTypes[0])?dmgTypeLabelToOpt(dmgTypes[0],bonusEval.val):null;
  const missingSkillName=(!sk&&ar.skillName)?ar.skillName:'';
  return {
    enabled:Boolean(ar.enabled),
    rollIdx:Math.max(0,toInt(rollIdx,0)),
    rollLabel:ar.rollLabel||'',
    ar,
    sk,
    skBonus,
    missingSkillName,
    attrKey,
    attrVal,
    pool,
    rollCat,
    dealsEgDmg:Boolean(ar.dealsEgDmg),
    dmgMode,
    dmgPool,
    dmgBonusVal:bonusEval.val,
    dmgBonusEval:bonusEval,
    dmgBonusMlpVal:bonusMlpEval.val,
    dmgBonusMlpEval:bonusMlpEval,
    dmgBonusApVal:bonusApEval.val,
    dmgBonusApEval:bonusApEval,
    dmgBonusMapVal:bonusMapEval.val,
    dmgBonusMapEval:bonusMapEval,
    replaceDmgType,
    dmgType:dmgTypeStr,
    dmgTypes,
    replaceDmgTypeMlp,
    dmgTypeMlp:dmgTypeMlpStr,
    dmgTypesMlp,
    dmgOpt,
    hasSelfMod:Boolean(ar.hasSelfMod&&ar.selfModVal>0),
    selfModKind:ar.selfModKind,
    selfModVal:ar.selfModVal,
    hasTargetMod:Boolean(ar.hasTargetMod&&ar.targetModVal>0),
    targetModKind:ar.targetModKind,
    targetModVal:ar.targetModVal,
    useWeapon:Boolean(ar.useWeapon),
    oppDefMode:ar.oppDefMode||'auto',
    oppDefAttr:ar.oppDefAttr||'KO',
    oppDefPreset:ar.oppDefPreset||'dodge',
    oppDefManualDiff:ar.oppDefManualDiff??40
  };
}

export function getRollablePowersList(sheet=S){
  const out=[];
  (sheet?.powers||[]).forEach(p=>{
    if(!p||!p.actionRoll?.enabled) return;
    if(!isPowerAvailableInActiveForm(p,sheet,false)) return;
    out.push({
      kind:'power',
      item:p,
      ref:`power:${p.id}`,
      name:String(p.name||'').trim()||'Unbenannte Kraft',
      parentName:''
    });
  });
  (sheet?.augments||[]).forEach(ag=>{
    if(!ag||!ag.actionRoll?.enabled) return;
    if(!isPowerAvailableInActiveForm(ag,sheet,true)) return;
    const par=ag.parentPowerId?(sheet?.powers||[]).find(p=>p&&p.id===ag.parentPowerId):null;
    out.push({
      kind:'augment',
      item:ag,
      ref:`augment:${ag.id}`,
      name:String(ag.name||'').trim()||'Unbenanntes Augment',
      parentName:par?(String(par.name||'').trim()||'Kraft'):''
    });
  });
  return out;
}

export function getSheetShields(sheet=S,{onlyEquipped=false}={}){
  const list=(sheet?.armors||[]).filter(ar=>ar&&isArmorShield(ar)&&(!onlyEquipped||ar.equipped!==false));
  return [...list].sort((a,b)=>Number(b.equipped!==false)-Number(a.equipped!==false));
}

export function getSheetBlockOptions(sheet=S){
  const shields=getSheetShields(sheet);
  const blockWeapons=[...(sheet?.weapons||[]).filter(w=>w&&isWeaponBlockable(w))]
    .sort((a,b)=>Number(b.equipped!==false)-Number(a.equipped!==false));
  return {shields,blockWeapons};
}

export function getEquippedShieldsForSkill(skillId,sheet=S){
  const sid=String(skillId||'').trim();
  if(!sid) return [];
  return (sheet?.armors||[]).filter(ar=>ar&&isArmorShield(ar)&&ar.equipped!==false&&ar.skillId===sid);
}

export function resolveCombatItemByRef(ref,sheet=S){
  const raw=String(ref||'').trim();
  if(!raw||raw==='__none__') return null;
  if(raw.startsWith('shield:')){
    const sid=raw.slice(7);
    const sh=(sheet?.armors||[]).find(ar=>ar&&ar.id===sid&&isArmorShield(ar));
    return sh?{kind:'shield',item:sh,ref:`shield:${sh.id}`}:null;
  }
  const w=(sheet?.weapons||[]).find(x=>x&&x.id===raw);
  if(w) return {kind:'weapon',item:w,ref:w.id};
  return null;
}

export function formatBlockModShort(val){
  const n=toInt(val,0);
  if(n>0) return `+${n}V`;
  if(n<0) return `−${Math.abs(n)}N`;
  return '±0';
}

export function formatBlockModLong(val){
  const n=toInt(val,0);
  if(n>0) return `+${n} ${n===1?'Vorteil':'Vorteile'}`;
  if(n<0) return `+${Math.abs(n)} ${Math.abs(n)===1?'Nachteil':'Nachteile'}`;
  return '±0 (Neutral)';
}

export function getEqModStatOptions(sheet=S){
  const cn=cresName(sheet);
  const exList=(sheet.extraSecList||[]).map(x=>({target:`ex_${x.id}`,label:`${getExtraSecName(x)}-Max`,group:'Sekundärattribute'}));
  return [
    {target:'moveBase',label:'BEW (Basis-Bewegung)',group:'Bewegung & Sekundärattribute'},
    {target:'bst',label:'BSt (Bewegungsstufe)',group:'Bewegung & Sekundärattribute'},
    {target:'ini',label:'Initiative (Ini)',group:'Bewegung & Sekundärattribute'},
    {target:'lpMax',label:'LP-Max',group:'Bewegung & Sekundärattribute'},
    {target:'mlpMax',label:'mLP-Max',group:'Bewegung & Sekundärattribute'},
    {target:'apMax',label:'AP-Max',group:'Bewegung & Sekundärattribute'},
    {target:'mapMax',label:'mAP-Max',group:'Bewegung & Sekundärattribute'},
    {target:'lpRegen',label:'LP-Regeneration',group:'Bewegung & Sekundärattribute'},
    {target:'mlpRegen',label:'mLP-Regeneration',group:'Bewegung & Sekundärattribute'},
    {target:'armor',label:'Generelle Rüstungspunkte (gRP)',group:'Bewegung & Sekundärattribute'},
    {target:'mentalArmor',label:'Mentale Rüstungspunkte (mRP)',group:'Bewegung & Sekundärattribute'},
    {target:'testTh',label:'Testschwelle (Alle Proben)',group:'Bewegung & Sekundärattribute'},
    {target:'woundLight',label:'Verwundung (leicht)',group:'Schwellenwerte'},
    {target:'woundMedium',label:'Verwundung (mittel)',group:'Schwellenwerte'},
    {target:'woundHeavy',label:'Verwundung (schwer)',group:'Schwellenwerte'},
    {target:'traumaLight',label:'Trauma (leicht)',group:'Schwellenwerte'},
    {target:'traumaMedium',label:'Trauma (mittel)',group:'Schwellenwerte'},
    {target:'traumaHeavy',label:'Trauma (schwer)',group:'Schwellenwerte'},
    {target:'cresMax',label:`${cn}-Max`,group:'Sekundärattribute'},
    ...exList,
    ...ATTRS.map(a=>({target:a.k,label:`${a.k} (${a.n})`,group:'Attribute'})),
    {target:'ALL_ATTR',label:'Alle Attribute',group:'Attribute'}
  ];
}

export function getEqModAdvDisOptions(sheet=S){
  const skills=[...(sheet.skills||[])].filter(s=>s&&String(s.name||'').trim()).sort((a,b)=>String(a.name).localeCompare(String(b.name),'de'));
  return [
    ...ATTRS.map(a=>({target:`attr:${a.k}`,label:`${a.k} (${a.n})`,group:'Attribute'})),
    ...skills.map(sk=>({target:`skill:${sk.id}`,label:String(sk.name).trim(),group:'Fertigkeiten'})),
    {target:'scope:all',label:'Alle Proben',group:'Kampf & Allgemein'},
    {target:'scope:hit',label:'Trefferwürfe',group:'Kampf & Allgemein'},
    {target:'scope:hit_melee',label:'Nahkampf-Treffer',group:'Kampf & Allgemein'},
    {target:'scope:hit_ranged',label:'Fernkampf-Treffer',group:'Kampf & Allgemein'},
    {target:'scope:defense',label:'Abwehr / Parieren / Blocken',group:'Kampf & Allgemein'},
    {target:'scope:parry',label:'Parieren',group:'Kampf & Allgemein'},
    {target:'scope:block',label:'Blocken',group:'Kampf & Allgemein'},
    {target:'scope:dodge',label:'Ausweichen',group:'Kampf & Allgemein'}
  ];
}

export function formatEqModTargetLabel(mod,sheet=S){
  if(!mod) return '';
  const t=String(mod.target||'').trim();
  if(mod.kind==='stat'){
    const hit=getEqModStatOptions(sheet).find(o=>o.target===t);
    return hit?hit.label:(mod.targetLabel||t);
  }
  if(t.startsWith('skill:')){
    const sid=t.slice(6);
    const sk=(sheet.skills||[]).find(s=>s&&s.id===sid);
    return sk?String(sk.name||'').trim():(mod.targetLabel||'Fertigkeit');
  }
  const hit=getEqModAdvDisOptions(sheet).find(o=>o.target===t);
  return hit?hit.label:(mod.targetLabel||t);
}

export function formatEqModShort(mod,sheet=S){
  if(!mod) return '';
  const lbl=formatEqModTargetLabel(mod,sheet);
  if(mod.kind==='stat'){
    const v=mod.target==='moveBase'?toFlt(mod.val,0):toInt(mod.val,0);
    const vTxt=v>0?`+${fmtN(v)}`:`${fmtN(v)}`;
    return `${vTxt} ${lbl}`;
  }
  const v=Math.max(1,Math.abs(toInt(mod.val,1)));
  if(mod.situational){
    const sLbl=String(mod.sitLabel||'').trim()||lbl;
    return `☑️ ${sLbl} (+${v}${mod.kind==='dis'?'N':'V'})`;
  }
  return `+${v}${mod.kind==='dis'?'N':'V'} ${lbl}`;
}

export function getPwSecOptionsFlat(sheet=S){
  const out=[], visited=new Set();
  const walk=(parentId,depth)=>{
    (sheet.powerSections||[]).filter(s=>s&&(s.parentSectionId||'')===parentId).forEach(s=>{
      if(visited.has(s.id)) return;
      visited.add(s.id);
      out.push({id:s.id,name:String(s.name||'Sektion'),depth});
      walk(s.id,depth+1);
    });
  };
  walk('',0);
  (sheet.powerSections||[]).forEach(s=>{if(s&&!visited.has(s.id))out.push({id:s.id,name:String(s.name||'Sektion'),depth:0});});
  return out;
}

export function getCharSizeList(sheet=S){
  const byLvl=new Map();
  DEF_SIZE_CATS.forEach(c=>{
    byLvl.set(c.level,{level:c.level,label:c.label,isDefault:true,isCustom:false});
  });
  const cust=Array.isArray(sheet?.charSize?.customLevels)?sheet.charSize.customLevels:[];
  cust.forEach(c=>{
    if(!c||typeof c!=='object') return;
    const lvl=toInt(c.level,NaN);
    const lbl=String(c.label||'').trim();
    if(!Number.isFinite(lvl)||!lbl) return;
    const isDef=DEF_SIZE_CATS.some(d=>d.level===lvl);
    byLvl.set(lvl,{level:lvl,label:lbl,isDefault:isDef,isCustom:true});
  });
  return [...byLvl.values()].sort((a,b)=>a.level-b.level);
}

export function getCharSizeInfo(sheet=S){
  const cs=(sheet&&sheet.charSize&&typeof sheet.charSize==='object')?sheet.charSize:{level:0,ovr:'',customLevels:[]};
  const baseLevel=toInt(cs.level,0);
  const hasOvr=cs.ovr!==undefined&&cs.ovr!==null&&String(cs.ovr).trim()!=='';
  const level=hasOvr?toInt(cs.ovr,baseLevel):baseLevel;
  const list=getCharSizeList(sheet);
  const match=list.find(x=>x.level===level);
  const lvlStr=level>0?`+${level}`:String(level);
  const label=match?match.label:(level===0?'Normal':`Größe ${lvlStr}`);
  return {
    level,
    baseLevel,
    hasOvr,
    label,
    lvlStr,
    formatted:`${label} (${lvlStr})`
  };
}

export function getRelativeSizeHitMod(attackerSheet,targetSheet){
  const atkInfo=attackerSheet?getCharSizeInfo(attackerSheet):{level:0,baseLevel:0,hasOvr:false,label:'Normal',lvlStr:'0',formatted:'Normal (0)'};
  const targetInfo=targetSheet?getCharSizeInfo(targetSheet):{level:0,baseLevel:0,hasOvr:false,label:'Normal',lvlStr:'0',formatted:'Normal (0)'};
  const diff=targetInfo.level-atkInfo.level;
  return {diff,atkInfo,targetInfo};
}

export function getDefaultHitZoneSize(zoneName=''){
  const low=String(zoneName||'').trim().toLowerCase();
  if(/kopf|head|schädel|schaedel/.test(low)) return 'klein';
  if(/rumpf|torso|körper|koerper|brust/.test(low)) return 'groß';
  return 'normal';
}

export function normHitZoneSize(rawSize,zoneName=''){
  const s=String(rawSize||'').trim().toLowerCase();
  if(/gro(?:ß|ss)|large|big/.test(s)) return 'groß';
  if(/klein|small|tiny/.test(s)) return 'klein';
  if(/normal|mittel|medium/.test(s)) return 'normal';
  return getDefaultHitZoneSize(zoneName);
}

export function getHitZoneSizeMeta(rawSize,zoneName=''){
  const k=normHitZoneSize(rawSize,zoneName);
  if(k==='groß') return {key:'groß',label:'Groß',short:'Groß (+1V)',tag:'Gr',mod:1};
  if(k==='klein') return {key:'klein',label:'Klein',short:'Klein (+1N)',tag:'Kl',mod:-1};
  return {key:'normal',label:'Normal',short:'Normal (±0)',tag:'N',mod:0};
}



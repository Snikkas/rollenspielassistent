import {
  STORE_KEY, OLD_KEYS, DEF_WEAPON_TAGS, DEF_ARMOR_TAGS, ATTRS, DEF_ATTR_COLS, STATUS_DEFS, DEFAULT_SYSTEM_ICON_SVGS, DEF_SEC_COLS, DEF_MAIN_ARTS, DEF_ACTION_SUBS, DEF_PW_TAGS, PW_ACTION_TIPS, DEF_USERES, DEF_DMG_TYPES, DEF_MLP_DMG_TYPES, TR_DEFS, SK_CATS, PW_TIERS, DEF_HZ, TABS, COL_PRESETS, DEFAULT_PALETTE_ID, PALETTES, LEGACY_PALETTES, WEAPON_SUBTYPES, ARMOR_SUBTYPES, DEF_EQ_SEC_ORDER, DEF_CHR_SEC_ORDER, DICE_DEF, CNOTES_DEF, LIVEDICE_DEF, INI_DEF, FBW_DEF, WIN_PREFS_KEY, WIN_KEYS, WIN_DEFAULTS, STUDIO_DOCK_KEY, DOCK_TOOLS, STUDIO_DOCK_DEFAULT_W, STUDIO_DOCK_MIN_W, STUDIO_DOCK_MAX_W, PW_MODE_KEY, PW_READ_WIDTH_KEY, PW_READ_WIDTH_PRESETS, DEF_FB_FOLDERS, GUEST_THEME_KEY, USER_BG_LOCAL_PREFIX, THEME_BG_SYNC_LIMIT, THEME_SYNC_DEBOUNCE_MS, SCROLL_KEY_SEL, SCROLL_Y_SEL, SCROLL_X_SEL
} from './constants.js';
import {
  $, uid, stamp, esc, clone, toInt, toFlt, isHex, sortAlpha, simpleHash, sortTagDefs, sanitizeSecHierarchy, safeStorageSet, setStorageToast, warnCatch, safeImgUrl, safeCssUrl
} from './utils.js';
import {
  icon
} from './icons.js';
import {
  hooks
} from './ui-hooks.js';

export let CUSTOM_ICONS = { loaded:false, loading:false, saving:false, error:'', lastLoadedTs:'', icons:{} };
export let TOKEN_MARKERS = { loaded:false, loading:false, saving:false, error:'', lastLoadedTs:'', defaultsSeeded:false, items:[] };
export function getSheetActiveStatuses(sheet=S){
  const se=sheet&&sheet.statusEffects&&typeof sheet.statusEffects==='object'?sheet.statusEffects:null;
  if(!se) return [];
  const out=[];
  const seen=new Set();
  STATUS_DEFS.forEach(def=>{
    const st=se[def.k];
    if(st&&st.active){
      seen.add(def.k);
      const stacks=def.stackable===false?1:Math.max(1,toInt(st.stacks,1));
      out.push({k:def.k,stacks});
      seen.add(def.k);
    }
  });
  const custList=Array.isArray(sheet?.customStatusDefs)?sheet.customStatusDefs:[];
  custList.forEach(def=>{
    if(!def||!def.k||seen.has(def.k)) return;
    const st=se[def.k];
    if(st&&st.active){
      const stacks=def.stackable===false?1:Math.max(1,toInt(st.stacks,1));
      out.push({
        k:String(def.k).slice(0,64),
        stacks,
        isCustom:true,
        name:String(def.name||def.k).slice(0,48),
        icon:String(def.icon||'✨').slice(0,8),
        color:/^#[0-9a-fA-F]{6}$/.test(String(def.color||''))?String(def.color):'',
        polarity:def.polarity==='pos'?'pos':def.polarity==='neg'?'neg':'neutral'
      });
      seen.add(def.k);
    }
  });
  return out;
}
export function renderSystemIconHtml(iconKey, sizeCls = 'w-4 h-4'){
  const url=safeImgUrl(CUSTOM_ICONS?.icons?.[iconKey]);
  if(url){
    return `<img src="${esc(url)}" alt="" class="${sizeCls} object-contain shrink-0 rounded-sm pointer-events-none"/>`;
  }
  const fn=DEFAULT_SYSTEM_ICON_SVGS[iconKey];
  if(fn) return fn(sizeCls);
  return `<span aria-hidden="true" class="${sizeCls} inline-flex items-center justify-center shrink-0 pointer-events-none">✦</span>`;
}
export const findMainArt=name=>{
  const low=String(name||'').trim().toLowerCase();
  if(low==='grundaktion') return 'Hauptaktion';
  return DEF_MAIN_ARTS.find(a=>a.toLowerCase()===low)||'';
};
export const getPwMainArts=it=>{
  if(!it||typeof it!=='object') return [];
  if(Array.isArray(it.arts)){
    const set=new Set();
    it.arts.forEach(v=>{const m=findMainArt(v);if(m)set.add(m);});
    const out=DEF_MAIN_ARTS.filter(a=>set.has(a));
    if(out.length) return out;
    const rawArt=String(it.art||'').trim();
    if(!rawArt||rawArt.toLowerCase()==='ruheaktion') return [];
    const mapped=findMainArt(rawArt);
    return mapped?[mapped]:[rawArt];
  }
  const rawArt=String(it.art||'').trim();
  if(!rawArt||rawArt.toLowerCase()==='ruheaktion') return [];
  const m=findMainArt(rawArt);
  return [m||rawArt];
};
export const findActionSub=name=>{const low=String(name||'').trim().toLowerCase();return DEF_ACTION_SUBS.find(a=>a.toLowerCase()===low)||'';};
export const getPwTermTip=term=>{const low=String(term||'').trim().toLowerCase();if(!low)return '';const hit=Object.entries(PW_ACTION_TIPS).find(([k])=>k.toLowerCase()===low);return hit?`${hit[0]}\n${hit[1]}`:'';};
export const isReservedPwTerm=name=>{const low=String(name||'').trim().toLowerCase();return Boolean(low&&(low==='grundaktion'||low==='kraftaktion'||low==='ruheaktion'||DEF_MAIN_ARTS.some(a=>a.toLowerCase()===low)||DEF_ACTION_SUBS.some(a=>a.toLowerCase()===low)));};
export const getPwTierKey=(it,isAug=false)=>{const isLeg=!isAug&&!it?.parentPowerId&&it?.tier==='marginal'&&it?.manualCost&&toInt(it?.sp,0)===0&&toInt(it?.msp,0)===0;return isLeg?'basisaktion':(PW_TIERS[it?.tier]?it.tier:'marginal');};
export const getPwTierTip=tierKey=>{
  const t=PW_TIERS[tierKey]||PW_TIERS.marginal;
  if(!t) return '';
  const lines=[t.full||t.l];
  if(t.shortDesc) lines.push(t.shortDesc);
  if(Array.isArray(t.traits)&&t.traits.length) lines.push(`Eigenschaften: ${t.traits.join(' · ')}`);
  if(t.balancing) lines.push(`Balancing: ${t.balancing}`);
  return lines.join('\n');
};

export const makeStyleSlot=()=>({palette:DEFAULT_PALETTE_ID,bg:'',overlay:75,blur:0,fit:'cover',pos:'center'});
export const normWeaponType=t=>{const s=String(t||'').trim();return s||WEAPON_SUBTYPES[0].key;};
export const getWeaponSubtype=k=>{
  const key=normWeaponType(k);
  return WEAPON_SUBTYPES.find(s=>s.key===key)||{key,label:key.charAt(0).toUpperCase()+key.slice(1),icon:'⚔️'};
};
export const normArmorType=t=>String(t||'').trim().toLowerCase()==='shield'?'shield':'armor';
export const isArmorShield=ar=>normArmorType(ar?.arType)==='shield';
export const getArmorSubtype=k=>{
  const key=normArmorType(k);
  return ARMOR_SUBTYPES.find(s=>s.key===key)||ARMOR_SUBTYPES[0];
};
export const normEqCustomVals=arr=>Array.isArray(arr)?arr.filter(x=>x&&typeof x==='object').map(x=>({id:String(x.id||'').trim()||uid(),label:String(x.label??''),val:String(x.val??'0')})):[];
export const getSummaryEqCustomVals=arr=>(Array.isArray(arr)?arr:[]).filter(cv=>{
  if(!cv||typeof cv!=='object') return false;
  const lbl=String(cv.label||'').trim(), v=String(cv.val??'').trim();
  const nonZero=Boolean(v&&v!=='0'&&v!=='-0'&&v!=='+0'&&v!=='-');
  return Boolean(lbl&&nonZero);
}).map(cv=>({label:String(cv.label||'').trim(),val:String(cv.val??'').trim()}));
export const fmtCustomValSummarySuffix=arr=>getSummaryEqCustomVals(arr).map(c=>` • ${esc(c.label)} ${esc(c.val)}`).join('');
export const renderLinkedAmmoCustomDmgHtml=arr=>getSummaryEqCustomVals(arr).map(c=>`<span class="px-2 py-0.5 rounded-md bg-black/25 border bdr-line text-[11px] font-semibold">${esc(c.label)}: <strong class="text-amber-300 font-black">${esc(c.val)}</strong></span>`).join('');
export const normEqMods=arr=>Array.isArray(arr)?arr.filter(x=>x&&typeof x==='object'&&String(x.target||'').trim()).map(x=>{
  const kind=['stat','adv','dis'].includes(x.kind)?x.kind:'stat';
  const target=String(x.target).trim();
  const rawVal=x.val!==undefined&&x.val!==null?String(x.val):'';
  const val=kind==='stat'?(target==='moveBase'?rawVal:(rawVal!==''?String(toInt(rawVal,-1)):'-1')):String(Math.max(1,Math.abs(toInt(rawVal,1))));
  const situational=kind!=='stat'&&Boolean(x.situational);
  const sitLabel=situational?String(x.sitLabel||'').trim():'';
  return {id:String(x.id||'').trim()||uid(),kind,target,targetLabel:String(x.targetLabel||'').trim(),val,situational,sitLabel};
}):[];
export const MELEE_ATTR_DMG_TYPE={ST:'impact',PR:'pierce',GW:'cut'};
export const DMG_TYPE_LABELS={cut:'Schnitt',pierce:'Durchstoß',impact:'Einschlag',impact_cut:'Einschlag-Schnitt',impact_pierce:'Einschlag-Durchstoß'};
export const normDmgType=raw=>{
  const s=String(raw||'').trim();
  if(!s) return '';
  const low=s.toLowerCase();
  if(['cut','pierce','impact','impact_cut','impact_pierce'].includes(low)) return low;
  if(low.startsWith('custom:')&&low.slice(7).trim()) return `custom:${low.slice(7).trim()}`;
  return '';
};
export const getMeleeAttrDmgType=attrKey=>MELEE_ATTR_DMG_TYPE[String(attrKey||'').trim().toUpperCase()]||'';
export const getDmgTypeLabel=(key,customArr=[])=>{
  const k=normDmgType(key);
  if(!k) return '';
  if(DMG_TYPE_LABELS[k]) return DMG_TYPE_LABELS[k];
  if(k.startsWith('custom:')){
    const low=k.slice(7);
    const hit=(Array.isArray(customArr)?customArr:[]).find(c=>String(c?.label||'').trim().toLowerCase()===low);
    return hit?String(hit.label).trim():(low.charAt(0).toUpperCase()+low.slice(1));
  }
  return '';
};
export const resolveDmgTypeKeyFromLabel=label=>{
  const clean=String(label||'').trim();
  if(!clean) return '';
  const low=clean.toLowerCase();
  if(low==='cut'||low==='schnitt'||low==='schnittschaden') return 'cut';
  if(low==='pierce'||low==='durchstoß'||low==='durchstoss'||low==='stich'||low==='stichschaden') return 'pierce';
  if(low==='impact'||low==='einschlag'||low==='einschlagschaden'||low==='wucht') return 'impact';
  if(low==='impact_cut'||low==='einschlag-schnitt'||low==='einschlag/schnitt') return 'impact_cut';
  if(low==='impact_pierce'||low==='einschlag-durchstoß'||low==='einschlag-durchstoss'||low==='einschlag-stich') return 'impact_pierce';
  if(low.startsWith('custom:')&&low.slice(7).trim()) return `custom:${low.slice(7).trim()}`;
  return `custom:${low}`;
};
export const dmgTypeLabelToOpt=(label,val=0)=>{
  const clean=String(label||'').trim();
  const key=resolveDmgTypeKeyFromLabel(clean);
  if(key==='cut') return {key:'cut',label:'Schnitt',shortLabel:'Schnitt',val:toInt(val,0),isCombo:false,isCustom:false};
  if(key==='pierce') return {key:'pierce',label:'Durchstoß',shortLabel:'Durchstoß',val:toInt(val,0),isCombo:false,isCustom:false};
  if(key==='impact') return {key:'impact',label:'Einschlag',shortLabel:'Einschlag',val:toInt(val,0),isCombo:false,isCustom:false};
  if(key==='impact_cut') return {key:'impact_cut',label:'Einschlag-Schnitt',shortLabel:'Einschlag-Schnitt',val:toInt(val,0),isCombo:true,comboKeys:['impact','cut'],isCustom:false};
  if(key==='impact_pierce') return {key:'impact_pierce',label:'Einschlag-Durchstoß',shortLabel:'Einschlag-Durchstoß',val:toInt(val,0),isCombo:true,comboKeys:['impact','pierce'],isCustom:false};
  if(key.startsWith('custom:')){
    const disp=clean.replace(/^custom:/i,'').trim()||key.slice(7);
    return {key,label:disp,shortLabel:disp,val:toInt(val,0),isCombo:false,isCustom:true,customLabel:disp};
  }
  return {key:'impact',label:'Einschlag',shortLabel:'Einschlag',val:toInt(val,0),isCombo:false,isCustom:false};
};
export const getSheetDmgTypeList=(sheet=S)=>{
  const src=Array.isArray(sheet?.dmgTypeList)&&sheet.dmgTypeList.length?sheet.dmgTypeList:DEF_DMG_TYPES;
  const out=[], seen=new Set();
  src.forEach(item=>{
    const clean=String(item||'').trim();
    if(!clean) return;
    const low=clean.toLowerCase();
    if(seen.has(low)) return;
    seen.add(low);
    out.push(clean);
  });
  return out.length?out:[...DEF_DMG_TYPES];
};
export const getSheetMlpDmgTypeList=(sheet=S)=>{
  const src=Array.isArray(sheet?.mlpDmgTypeList)&&sheet.mlpDmgTypeList.length?sheet.mlpDmgTypeList:DEF_MLP_DMG_TYPES;
  const out=[], seen=new Set();
  src.forEach(item=>{
    const clean=String(item||'').trim();
    if(!clean) return;
    const low=clean.toLowerCase();
    if(seen.has(low)) return;
    seen.add(low);
    out.push(clean);
  });
  return out.length?out:[...DEF_MLP_DMG_TYPES];
};
export const normDmgTypeNameList=arr=>{
  const out=[], seen=new Set();
  (Array.isArray(arr)?arr:[]).forEach(item=>{
    const clean=String(item||'').trim();
    if(!clean) return;
    const low=clean.toLowerCase();
    if(seen.has(low)) return;
    seen.add(low);
    out.push(clean);
  });
  return out;
};
export const VALID_DMG_POOLS=['lp','mlp','both','ap','map','ap_map'];
export const normDmgPool=raw=>{
  const s=String(raw||'').trim().toLowerCase();
  return VALID_DMG_POOLS.includes(s)?s:'lp';
};
export const expandDmgPools=raw=>{
  const p=normDmgPool(raw);
  if(p==='both') return ['lp','mlp'];
  if(p==='ap_map') return ['ap','map'];
  return [p];
};
export const makeDefaultActionRoll=()=>({
  enabled:false,
  rollLabel:'',
  rollCat:'Normaler Test',
  skillId:'',
  skillName:'',
  attrKey:'',
  hasSelfMod:false,
  selfModKind:'adv',
  selfModVal:1,
  dealsEgDmg:false,
  dmgMode:'eg',
  dmgPool:'lp',
  dmgBonus:'0',
  dmgBonusMlp:'0',
  dmgBonusAp:'0',
  dmgBonusMap:'0',
  replaceDmgType:false,
  dmgType:'Feuer',
  dmgTypes:[],
  replaceDmgTypeMlp:false,
  dmgTypesMlp:[],
  hasTargetMod:false,
  targetModKind:'dis',
  targetModVal:1,
  useWeapon:false,
  weaponId:'',
  oppDefMode:'auto',
  oppDefAttr:'KO',
  oppDefPreset:'dodge',
  oppDefManualDiff:40
});
export const normActionRoll=raw=>{
  const def=makeDefaultActionRoll();
  if(!raw||typeof raw!=='object') return def;
  const validCats=['Normaler Test','Trefferwurf','Parieren','Blocken','Ausweichen'];
  const rawCat=raw.rollCat==='Parade'?'Parieren':String(raw.rollCat||'').trim();
  const rollCat=validCats.includes(rawCat)?rawCat:def.rollCat;
  const attrKey=ATTRS.some(a=>a.k===raw.attrKey)?raw.attrKey:'';
  const dmgPool=normDmgPool(raw.dmgPool);
  const dmgMode=raw.dmgMode==='fixed'?'fixed':'eg';
  const rawBonus=raw.dmgBonus!==undefined&&raw.dmgBonus!==null?String(raw.dmgBonus).trim():'0';
  const hasExplicitMlpBonus=raw.dmgBonusMlp!==undefined&&raw.dmgBonusMlp!==null;
  const rawBonusMlp=hasExplicitMlpBonus?String(raw.dmgBonusMlp).trim():(dmgPool==='mlp'?rawBonus:'0');
  const hasExplicitApBonus=raw.dmgBonusAp!==undefined&&raw.dmgBonusAp!==null;
  const rawBonusAp=hasExplicitApBonus?String(raw.dmgBonusAp).trim():(dmgPool==='ap'?rawBonus:'0');
  const hasExplicitMapBonus=raw.dmgBonusMap!==undefined&&raw.dmgBonusMap!==null;
  const rawBonusMap=hasExplicitMapBonus?String(raw.dmgBonusMap).trim():(dmgPool==='map'?rawBonus:'0');
  const legacyDmgType=String(raw.dmgType||'').trim();
  const legacyReplace=Boolean(raw.replaceDmgType);
  const hasExplicitLpArr=Array.isArray(raw.dmgTypes);
  const hasExplicitMlpArr=Array.isArray(raw.dmgTypesMlp);
  let dmgTypes=hasExplicitLpArr?normDmgTypeNameList(raw.dmgTypes):[];
  let dmgTypesMlp=hasExplicitMlpArr?normDmgTypeNameList(raw.dmgTypesMlp):[];
  let replaceDmgType=legacyReplace;
  let replaceDmgTypeMlp=raw.replaceDmgTypeMlp!==undefined?Boolean(raw.replaceDmgTypeMlp):(legacyReplace&&dmgPool==='mlp');
  if(!hasExplicitLpArr&&replaceDmgType&&dmgPool!=='mlp'&&legacyDmgType) dmgTypes=[legacyDmgType];
  if(!hasExplicitMlpArr&&replaceDmgTypeMlp&&legacyDmgType) dmgTypesMlp=[legacyDmgType];
  if(dmgPool==='mlp'&&raw.replaceDmgTypeMlp===undefined&&legacyReplace){
    replaceDmgType=false;
    replaceDmgTypeMlp=true;
  }
  const dmgType=dmgTypes[0]||legacyDmgType||def.dmgType;
  const rawOppMode=raw.oppDefMode==='fixed'?'manual':raw.oppDefMode;
  const oppDefMode=['auto','attr','preset','manual'].includes(rawOppMode)?rawOppMode:'auto';
  const oppDefAttr=ATTRS.some(a=>a.k===raw.oppDefAttr)?raw.oppDefAttr:'KO';
  const oppDefPreset=['dodge','parry','block','attack'].includes(raw.oppDefPreset)?raw.oppDefPreset:'dodge';
  const oppDefManualDiff=Math.max(0,Math.min(200,toInt(raw.oppDefManualDiff,40)));
  return {
    enabled:Boolean(raw.enabled),
    rollLabel:String(raw.rollLabel||'').trim(),
    rollCat,
    skillId:String(raw.skillId||'').trim(),
    skillName:String(raw.skillName||'').trim(),
    attrKey,
    hasSelfMod:Boolean(raw.hasSelfMod),
    selfModKind:raw.selfModKind==='dis'?'dis':'adv',
    selfModVal:Math.max(1,Math.min(10,Math.abs(toInt(raw.selfModVal,1))||1)),
    dealsEgDmg:Boolean(raw.dealsEgDmg),
    dmgMode,
    dmgPool,
    dmgBonus:rawBonus===''?'0':rawBonus,
    dmgBonusMlp:rawBonusMlp===''?'0':rawBonusMlp,
    dmgBonusAp:rawBonusAp===''?'0':rawBonusAp,
    dmgBonusMap:rawBonusMap===''?'0':rawBonusMap,
    replaceDmgType,
    dmgType,
    dmgTypes,
    replaceDmgTypeMlp,
    dmgTypesMlp,
    hasTargetMod:Boolean(raw.hasTargetMod),
    targetModKind:raw.targetModKind==='adv'?'adv':'dis',
    targetModVal:Math.max(1,Math.min(10,Math.abs(toInt(raw.targetModVal,1))||1)),
    useWeapon:Boolean(raw.useWeapon),
    weaponId:String(raw.weaponId||''),
    oppDefMode,
    oppDefAttr,
    oppDefPreset,
    oppDefManualDiff
  };
};
export const isWeaponMassiv=w=>Array.isArray(w?.tags)&&w.tags.some(t=>String(t?.name??t??'').trim().toLowerCase()==='massiv');
export const isWeaponBlockable=w=>Array.isArray(w?.tags)&&w.tags.some(t=>/^blockf[äa]hig\b/i.test(String(t?.name??t??'').trim()));
export function parseBlockZonesList(raw){
  const list=Array.isArray(raw)
    ?raw
    :String(raw||'').split(/[,;]+/);
  const out=[], seen=new Set();
  list.forEach(v=>{
    const s=String(v||'').trim();
    if(!s) return;
    const low=s.toLowerCase();
    if(seen.has(low)) return;
    seen.add(low);
    out.push(s);
  });
  return out;
}
export function getShieldBlockZones(item){
  if(!item) return [];
  if(Array.isArray(item.blockZones)&&item.blockZones.length) return parseBlockZonesList(item.blockZones);
  return parseBlockZonesList(item.blockZone);
}
export function syncItemBlockZones(item,zones){
  if(!item) return;
  const clean=parseBlockZonesList(zones);
  item.blockZones=clean;
  item.blockZone=clean.join(', ');
}
export const hasNoPrimaryBlockZone=item=>Boolean(item&&isArmorShield(item)&&item.noPrimaryBlockZone===true);
export const getEffectiveBlockZoneLabel=item=>{
  if(hasNoPrimaryBlockZone(item)) return 'Keine (alle Zonen)';
  const zones=isArmorShield(item)?getShieldBlockZones(item):parseBlockZonesList(item?.blockZone);
  if(!zones.length) return 'Arm / Hand';
  if(zones.length===1) return zones[0];
  return `${zones.join(', ')} (🎲 ${zones.length} Zonen)`;
};
export const makeWeapon=(wType='melee')=>({id:uid(),name:'',color:'',bgColor:'',collapsed:false,equipped:true,hand:'',img:'',wType:normWeaponType(wType),wAttr:'PR',skillId:'',grip:'',ammoId:'',dmgPool:'lp',dmgType:'',dmgMlpBonus:'0',dmgApBonus:'0',dmgMapBonus:'0',dmgTypesMlp:[],blockZone:'',dmgCut:'0',dmgPierce:'0',dmgImpact:'0',customDmg:[],tags:[],eqMods:[],inflictStatuses:[],notes:''});
export const makeAmmo=(name='',qty=20)=>({id:uid(),name,color:'',bgColor:'',collapsed:false,img:'',qty:toInt(qty,20),dmgType:'',dmgCut:'0',dmgPierce:'0',dmgImpact:'0',customDmg:[],tags:[],inflictStatuses:[],notes:''});
export const makeArmor=(arType='armor')=>({id:uid(),arType:normArmorType(arType),name:'',color:'',bgColor:'',collapsed:false,equipped:true,hand:'',noPrimaryBlockZone:false,img:'',grp:'0',protCut:'0',protPierce:'0',protImpact:'0',mentalProt:'0',customProt:[],zones:[],extraZones:[],blockMod:'0',blockZone:'',blockZones:[],wAttr:'ST',skillId:'',dmgPool:'lp',dmgMlpBonus:'0',dmgApBonus:'0',dmgMapBonus:'0',dmgCut:'0',dmgPierce:'0',dmgImpact:'0',customDmg:[],tags:[],eqMods:[],inflictStatuses:[],notes:''});
export function normIniDir(raw,fallback=1){
  if(raw===undefined||raw===null||String(raw).trim()===''){
    const fb=toInt(fallback,1);
    return fb<0?-1:fb===0?0:1;
  }
  const n=toInt(raw,fallback);
  return n<0?-1:n===0?0:1;
}
export function cycleIniDir(cur){
  const d=normIniDir(cur,1);
  return d>0?0:d===0?-1:1;
}
export function fmtIniDirLabel(dir,stacks=1,unit='Ini'){
  const d=normIniDir(dir,1);
  if(d===0) return `±0 ${unit}`;
  return `${d>0?'+':'−'}${10*Math.max(1,toInt(stacks,1))} ${unit}`;
}
export const normTimedStatusList=arr=>Array.isArray(arr)?arr.filter(x=>x&&typeof x==='object'&&STATUS_DEFS.some(d=>d.k===x.k)).map(x=>{
  const def=STATUS_DEFS.find(d=>d.k===x.k);
  const stacks=def?.stackable===false?1:Math.max(1,Math.min(20,toInt(x.stacks,1)));
  const phases=Math.max(0,Math.min(999,toInt(x.phases,1)));
  const iniDir=def?.hasIniChoice?normIniDir(x.iniDir,def.k==='abgelenkt'?-1:1):1;
  const rawDt=String(x.durType||'').trim();
  const durType=VALID_FX_MODES.includes(rawDt)?rawDt:'';
  return durType?{k:def.k,stacks,phases,iniDir,durType}:{k:def.k,stacks,phases,iniDir};
}):[];
export const makeInvItem=(secId='')=>({id:uid(),name:'',color:'',bgColor:'',collapsed:false,equipped:false,img:'',category:'Inventar',qty:'1',notes:'',sectionId:String(secId||''),linkedEq:null,eqMods:[],consumable:false,charges:1,maxCharges:1,unlimitedCharges:false,consumeOverMax:false,consumeEffects:[],consumeStatuses:[]});
export const makeEqSecMeta=()=>({weapons:{collapsed:false,color:'',bgColor:''},ammos:{collapsed:false,color:'',bgColor:''},armors:{collapsed:false,color:'',bgColor:''},inventory:{collapsed:false,color:'',bgColor:''}});
export const makeChrSecMeta=()=>({training:{collapsed:false,color:'',bgColor:''},skills:{collapsed:false,color:'',bgColor:''},powers:{collapsed:false,color:'',bgColor:''}});
export const makeBaseSection=(parentSectionId='',extra={})=>({id:uid(),name:'Neue Sektion',color:'',bgColor:'',collapsed:false,...extra,parentSectionId:String(parentSectionId||'')});
export const makeSection=(parentSectionId='')=>makeBaseSection(parentSectionId,{filterArt:''});
export const makeSkSection=(parentSectionId='')=>makeBaseSection(parentSectionId,{filterAttr:''});
export const makeInvSection=(parentSectionId='')=>makeBaseSection(parentSectionId,{name:'Neuer Beutel'});
export const VALID_FX_MODES=['manual','phaseEnd','phases','phaseStart','turns','turnEnd','turnStart','nextOwnTurn','pauseStart','pauseEnd','restStart','restEnd','until_pause','until_rest'];
export function normXferEntry(raw){
  if(!raw||typeof raw!=='object') return null;
  const scope=['all','hit','attr','skill','vsHit'].includes(raw.scope)?raw.scope:'all';
  const dm=String(raw.durMode||'').trim();
  return {
    id:String(raw.id||uid()),
    kind:raw.kind==='dis'?'dis':'adv',
    scope,
    attrKey:String(raw.attrKey||''),
    skillId:String(raw.skillId||''),
    n:Math.max(1,toInt(raw.n,1)),
    situativ:Boolean(raw.situativ),
    sitLabel:String(raw.sitLabel||''),
    durMode:VALID_FX_MODES.includes(dm)?dm:'',
    durN:Math.max(1,toInt(raw.durN,1))
  };
}
export function normXferList(raw){
  if(!Array.isArray(raw)) return [];
  return raw.map(normXferEntry).filter(Boolean);
}
export function normFxAdv(raw){
  if(!raw||typeof raw!=='object') return null;
  return {
    kind:raw.kind==='dis'?'dis':'adv',
    n:Math.max(1,toInt(raw.n,1)),
    scope:['all','attr','skill','hit','vsHit'].includes(raw.scope)?raw.scope:'hit',
    attrKey:String(raw.attrKey||''),
    skillId:String(raw.skillId||''),
    skillName:String(raw.skillName||''),
    label:String(raw.label||''),
    situativ:Boolean(raw.situativ),
    sitLabel:String(raw.sitLabel||''),
    sitEnabled:raw.sitEnabled!==false
  };
}
export const makePower=(secId='')=>({id:uid(),templateId:'',name:'',color:'',bgColor:'',sectionId:secId,collapsed:false,req:'',tier:'marginal',manualCost:false,sp:1,msp:0,showManual:false,art:'Hauptaktion',arts:['Hauptaktion'],artManual:false,actionSubs:[],tags:[],formIds:[],useCosts:[],useAmt:0,useRes:'',reserved:false,reservedCosts:[],desc:'',effects:'',rules:'',applyMods:true,bldAmt:'+1',bldStat:'LP-Max',bldMode:'stat',bldSkCnt:'1',bldSkKind:'adv',bldSkApplyTo:'test',bldSkId:'',bldSitCnt:'1',bldSitKind:'adv',bldSitLabel:'',bldSitScope:'all',bldArmorKind:'grp',bldArmorAmt:'+1',bldArmorAll:true,bldArmorZones:[],bldDynVar:'WA',bldDynFactor:'/2',bldDynRound:'',bldDynTarget:'desc',actionRoll:makeDefaultActionRoll(),extraRolls:[],boxH:{desc:0,effects:0,rules:0},fxDurOn:false,fxDurMode:'phases',fxDurN:1,fxDmg:'0',fxAskDmg:false,fxAskRes:false,fxAoE:false,fxXferOn:false,fxXferKind:'adv',fxXferN:1,fxXferList:[],fxHealOn:false,fxHealEffects:[],fxHealAskAmt:false,fxHealOverMax:false,fxSelfStatuses:[],fxStatusSpecs:[],isGeneric:false,genericGroup:'',genericCond:'',allowDuplicate:false,hideSpendBtn:false});
export const makeAugment=(pid='',secId='')=>({...makePower(pid?'':String(secId||'')),id:uid(),parentPowerId:String(pid||''),art:'',arts:[],actionSubs:[],tags:['Eigenschaft'],useCosts:[],useAmt:0,useRes:'',actionRoll:makeDefaultActionRoll(),extraRolls:[]});
export function getPowerRollCount(it){
  if(!it||!it.actionRoll?.enabled) return 0;
  return 1 + (Array.isArray(it.extraRolls) ? it.extraRolls.length : 0);
}
export function getPowerRollAt(it, rollIdx = 0){
  const idx = Math.max(0, toInt(rollIdx, 0));
  if(idx > 0 && Array.isArray(it?.extraRolls) && it.extraRolls[idx - 1]){
    const ar = normActionRoll(it.extraRolls[idx - 1]);
    ar.enabled = true;
    return ar;
  }
  return normActionRoll(it?.actionRoll);
}
export function setPowerRollAt(it, rollIdx, ar){
  if(!it) return;
  const idx = Math.max(0, toInt(rollIdx, 0));
  const clean = normActionRoll(ar);
  if(idx === 0){
    it.actionRoll = clean;
  }else{
    if(!Array.isArray(it.extraRolls)) it.extraRolls = [];
    clean.enabled = true;
    it.extraRolls[idx - 1] = clean;
  }
}
export function syncPwUseCostsLegacy(it){
  if(!it) return;
  if(!Array.isArray(it.useCosts)) it.useCosts=[];
  it.useCosts=it.useCosts.filter(c=>c&&String(c.res||'').trim()).map(c=>({res:String(c.res).trim(),amt:Math.max(0,toInt(c.amt,0)),burn:Boolean(c.burn)}));
  const first=it.useCosts[0];
  it.useRes=first?first.res:'';
  it.useAmt=first?first.amt:0;
}

export function normCustomStatusModule(raw){
  if(!raw||typeof raw!=='object') return null;
  const t=String(raw.type||'').trim();
  const id=String(raw.id||uid());
  if(t==='stat'){
    return {
      id, type:'stat',
      target:String(raw.target||'LP-Max').trim()||'LP-Max',
      val:String(raw.val??'0').trim()||'0',
      perStack:Boolean(raw.perStack),
      signChoice:Boolean(raw.signChoice)
    };
  }
  if(t==='roll_mod'){
    const kind=['adv','dis','scale_adv','scale_dis','both_adv','both_dis','ignore_dis','th','rollmod'].includes(raw.kind)?raw.kind:'dis';
    const scope=['all','hit','defense','attr','skill'].includes(raw.scope)?raw.scope:'all';
    const validAttrSet=new Set(ATTRS.map(a=>a.k));
    const rawKeys=Array.isArray(raw.attrKeys)
      ?raw.attrKeys.map(k=>String(k||'').trim().toUpperCase()).filter(k=>validAttrSet.has(k))
      :[];
    const singleKey=validAttrSet.has(String(raw.attrKey||'').trim().toUpperCase())?String(raw.attrKey).trim().toUpperCase():'';
    const attrKeys=rawKeys.length?[...new Set(rawKeys)]:(singleKey?[singleKey]:(scope==='attr'?['KO']:[]));
    return {
      id, type:'roll_mod', kind,
      val:Math.max(-100,Math.min(100,toInt(raw.val,1))),
      perStack:Boolean(raw.perStack),
      scope,
      attrKey:attrKeys[0]||'',
      attrKeys,
      skillName:String(raw.skillName||'').trim(),
      situational:Boolean(raw.situational),
      sitLabel:String(raw.sitLabel||'').trim()
    };
  }
  if(t==='roll_twice'){
    return {
      id, type:'roll_twice',
      pick:raw.pick==='highest'?'highest':'lowest',
      scope:['all','hit','defense'].includes(raw.scope)?raw.scope:'all'
    };
  }
  if(t==='damage_mod'){
    return {
      id, type:'damage_mod',
      dir:raw.dir==='incoming'?'incoming':'outgoing',
      pool:['all','lp','mlp','ap','map'].includes(raw.pool)?raw.pool:'all',
      val:Math.max(-99,Math.min(99,toInt(raw.val,1))),
      perStack:raw.perStack!==false,
      dmgTypes:String(raw.dmgTypes||'').trim()
    };
  }
  if(t==='trigger'){
    const event=['turnStart','turnEnd','phaseStart','phaseEnd','pause','pauseStart','pauseEnd','rest','restStart','restEnd','attack','damaged','expire'].includes(raw.event)?raw.event:'turnEnd';
    const action=['mod_stacks','remove','heal','damage','mod_res','reminder'].includes(raw.action)?raw.action:'mod_stacks';
    const fallbackDelta=action==='heal'||action==='damage'?1:-1;
    const delta=toInt(raw.delta,fallbackDelta);
    const exprRaw=raw.expr!==undefined&&raw.expr!==null&&String(raw.expr).trim()!==''
      ?String(raw.expr).trim()
      :(action==='heal'?'LP-Regen':action==='damage'?'X':String(delta));
    return {
      id, type:'trigger', event, action,
      delta,
      expr:exprRaw,
      res:String(raw.res||'lp').trim()||'lp',
      dmgType:String(raw.dmgType||'').trim(),
      overMax:Boolean(raw.overMax),
      useProtection:raw.useProtection!==false,
      note:String(raw.note||'').trim()
    };
  }
  if(t==='shake_off'){
    return {
      id, type:'shake_off',
      event:['turnEnd','turnStart','phaseEnd','manual'].includes(raw.event)?raw.event:'turnEnd',
      attrKey:ATTRS.some(a=>a.k===raw.attrKey)?raw.attrKey:'WK',
      diff:Math.max(0,Math.min(200,toInt(raw.diff,50))),
      advPerFail:Math.max(0,Math.min(5,toInt(raw.advPerFail,1))),
      removeMode:raw.removeMode==='one'?'one':'all'
    };
  }
  if(t==='rest_rule'){
    return {
      id, type:'rest_rule',
      blockLpRegen:Boolean(raw.blockLpRegen),
      blockMlpRegen:Boolean(raw.blockMlpRegen)
    };
  }
  if(t==='alias'){
    const keys=Array.isArray(raw.keys)?raw.keys.map(k=>String(k||'').trim()).filter(Boolean):[];
    return { id, type:'alias', keys };
  }
  return null;
}

export function normCustomStatusDef(raw){
  if(!raw||typeof raw!=='object') return null;
  const rawId=String(raw.id||uid()).replace(/[^a-zA-Z0-9_-]/g,'')||uid();
  const k=String(raw.k||`cust_${rawId}`).trim();
  const polarity=['pos','neg','neutral'].includes(raw.polarity)?raw.polarity:'neg';
  const stackable=raw.stackable!==false;
  const stackDecayMode=['refresh_all','decay_one','independent'].includes(raw.stackDecayMode)?raw.stackDecayMode:'refresh_all';
  const modules=Array.isArray(raw.modules)?raw.modules.map(normCustomStatusModule).filter(Boolean):[];
  const validDefDurs=['','manual','turnEnd','turnStart','phaseEnd','phases','phaseStart','turns','nextOwnTurn','pauseStart','pauseEnd','restStart','restEnd','until_pause','until_rest'];
  const defaultDurType=validDefDurs.includes(String(raw.defaultDurType||''))?String(raw.defaultDurType||''):'';
  const defaultDurN=Math.max(1,Math.min(999,toInt(raw.defaultDurN,1)));
  const defaultDurOwner=raw.defaultDurOwner==='caster'?'caster':'target';
  const hasSignChoice=modules.some(m=>m&&m.type==='stat'&&m.signChoice);
  return {
    id:rawId,
    k,
    name:String(raw.name||'Neuer Statuseffekt').trim()||'Neuer Statuseffekt',
    polarity,
    isPos:polarity==='pos',
    extended:true,
    isCustom:true,
    hasIniChoice:hasSignChoice,
    icon:String(raw.icon||(polarity==='pos'?'✨':polarity==='neutral'?'🌀':'💀')).trim().slice(0,8)||'✨',
    color:isHex(raw.color)?raw.color:(polarity==='pos'?'#34d399':polarity==='neutral'?'#38bdf8':'#fb7185'),
    desc:String(raw.desc||'').trim(),
    stackable,
    maxStacksExpr:String(raw.maxStacksExpr??'').trim(),
    stackDecayMode,
    defaultDurType,
    defaultDurN,
    defaultDurOwner,
    isResource:Boolean(raw.isResource),
    modules
  };
}
export function normCustomStatusDefs(rawArr){
  if(!Array.isArray(rawArr)) return [];
  const seen=new Set();
  const out=[];
  rawArr.forEach(item=>{
    const d=normCustomStatusDef(item);
    if(!d||seen.has(d.k)) return;
    seen.add(d.k);
    out.push(d);
  });
  return out;
}
export function getAllStatusDefs(sheet=S){
  const custom=Array.isArray(sheet?.customStatusDefs)?sheet.customStatusDefs:[];
  return [...STATUS_DEFS,...custom];
}
export function findStatusDef(k,sheet=S){
  const key=String(k||'').trim();
  if(!key) return null;
  return STATUS_DEFS.find(d=>d.k===key)||(Array.isArray(sheet?.customStatusDefs)?sheet.customStatusDefs.find(d=>d&&d.k===key):null)||null;
}
export function getOrderedCompactStatusDefs(baseList, visibleExtList, customList, sheet=S){
  const defList=[...(baseList||[]),...(visibleExtList||[]),...(customList||[])];
  const ord=Array.isArray(sheet?.statusOrder)?sheet.statusOrder:[];
  if(!ord.length) return defList;
  const byKey=new Map(defList.map(d=>[d.k,d]));
  const out=[], seen=new Set();
  ord.forEach(k=>{
    const item=byKey.get(k);
    if(item&&!seen.has(k)){ out.push(item); seen.add(k); }
  });
  defList.forEach(d=>{
    if(!seen.has(d.k)){ out.push(d); seen.add(d.k); }
  });
  return out;
}

export function normArmorTagMod(raw){
  if(!raw||typeof raw!=='object') return null;
  const type=['prot_mod','stat','roll_mod'].includes(raw.type)?raw.type:'prot_mod';
  const id=String(raw.id||'').trim()||uid();
  const perX=Boolean(raw.perX);
  if(type==='prot_mod'){
    const validTargets=['grp','cut','pierce','impact','all_phys','mental','custom'];
    const target=validTargets.includes(raw.target)?raw.target:'grp';
    return {
      id, type:'prot_mod',
      target,
      dmgType:target==='custom'?String(raw.dmgType||'').trim():'',
      val:toInt(raw.val,0),
      perX
    };
  }
  if(type==='stat'){
    const target=String(raw.target||'ini').trim()||'ini';
    const val=target==='moveBase'?toFlt(raw.val,0):toInt(raw.val,0);
    return { id, type:'stat', target, val, perX };
  }
  const kind=['adv','dis','rollmod','crit'].includes(raw.kind)?raw.kind:'adv';
  const validScopes=['all','attr','skill','hit','defense','dodge','parry','block'];
  const scope=validScopes.includes(raw.scope)?raw.scope:'all';
  const attrKey=ATTRS.some(a=>a.k===raw.attrKey)?raw.attrKey:'GW';
  return {
    id, type:'roll_mod',
    kind,
    val:kind==='rollmod'||kind==='crit'?toInt(raw.val,1):Math.max(1,Math.abs(toInt(raw.val,1))),
    perX,
    scope,
    attrKey,
    skillName:scope==='skill'?String(raw.skillName||'').trim():'',
    situational:Boolean(raw.situational),
    sitLabel:String(raw.sitLabel||'').trim()
  };
}
export function normArmorTagDef(raw){
  if(!raw||typeof raw!=='object') return null;
  const name=String(raw.name||'').trim();
  if(!name) return null;
  const desc=String(raw.desc||'').trim();
  const mods=Array.isArray(raw.mods)?raw.mods.map(normArmorTagMod).filter(Boolean):[];
  return mods.length?{name,desc,mods}:{name,desc};
}
export function describeArmorTagModsShort(tagDef, xVal=null){
  const mods=Array.isArray(tagDef?.mods)?tagDef.mods:[];
  if(!mods.length) return [];
  const hasX=xVal!==null&&xVal!==undefined&&Number.isFinite(Number(xVal));
  const xN=hasX?Number(xVal):1;
  const fmtVal=(v,perX)=>{
    if(perX&&!hasX){
      if(v===1) return '+X';
      if(v===-1) return '−X';
      return `${v>=0?'+':''}${v}×X`;
    }
    const eff=perX?v*xN:v;
    return `${eff>=0?'+':''}${eff}`;
  };
  const protLbl={grp:'gRP',cut:'Schnitt-RS',pierce:'Durchstoß-RS',impact:'Einschlag-RS',all_phys:'Schnitt/Durchstoß/Einschlag-RS',mental:'mRP'};
  const statLbl={ini:'Initiative',moveBase:'Bewegung',lpMax:'LP-Max',mlpMax:'mLP-Max',apMax:'AP-Max',mapMax:'mAP-Max',ALL_ATTR:'Alle Attribute',ST:'ST',KO:'KO',GW:'GW',PR:'PR',IN:'IN',AU:'AU',WK:'WK',WA:'WA'};
  const scLbl={all:'Alle Proben',hit:'Trefferwürfe',defense:'Abwehr',dodge:'Ausweichen',parry:'Parieren',block:'Blocken'};
  return mods.map(m=>{
    if(m.type==='prot_mod'){
      const t=m.target==='custom'?(m.dmgType||'Spezial-RS'):(protLbl[m.target]||m.target);
      return `🛡️ ${fmtVal(m.val,m.perX)} ${t}`;
    }
    if(m.type==='stat'){
      const t=statLbl[m.target]||m.target;
      return `📊 ${fmtVal(m.val,m.perX)} ${t}`;
    }
    const sc=m.scope==='attr'?`${m.attrKey}-Tests`:(m.scope==='skill'?(m.skillName||'Fertigkeit'):(scLbl[m.scope]||m.scope));
    const sit=m.situational?` [${m.sitLabel||'Situativ'}]`:'';
    if(m.kind==='rollmod') return `🎲 ${fmtVal(m.val,m.perX)} Wurf (${sc})${sit}`;
    if(m.kind==='crit') return `🎯 ${fmtVal(m.val,m.perX)} Krit-Bereich (${sc})${sit}`;
    const kTxt=m.kind==='dis'?'Nachteil':'Vorteil';
    return `🎲 ${fmtVal(m.val,m.perX)} ${kTxt} (${sc})${sit}`;
  });
}

export function getStatusSpecKeys(sp){
  if(!sp||typeof sp!=='object') return [];
  if(Array.isArray(sp.statusKeys)&&sp.statusKeys.length){
    return [...new Set(sp.statusKeys.map(k=>String(k||'').trim()).filter(Boolean))];
  }
  const single=String(sp.statusKey||'').trim();
  return single?[single]:[];
}
export function statusSpecMatchesRollIdx(sp, rollIdx){
  if(!sp||typeof sp!=='object') return true;
  const r=(sp.rollIdx!==undefined&&sp.rollIdx!==null&&sp.rollIdx!=='')?toInt(sp.rollIdx,-1):-1;
  if(r<0) return true;
  return r===toInt(rollIdx,0);
}
export function statusSpecsShareRollIdx(spA, spB){
  const a=(spA&&spA.rollIdx!==undefined&&spA.rollIdx!==null&&spA.rollIdx!=='')?toInt(spA.rollIdx,-1):-1;
  const b=(spB&&spB.rollIdx!==undefined&&spB.rollIdx!==null&&spB.rollIdx!=='')?toInt(spB.rollIdx,-1):-1;
  if(a<0||b<0) return true;
  return a===b;
}
export function normStatusSaveTest(raw){
  if(!raw||typeof raw!=='object') return { enabled:false, mode:'target_attr', attr:'KO', casterAttr:'WK', diff:40, triggerOn:'fail' };
  const mode=['target_attr','caster_vs_target','caster_sg'].includes(raw.mode)?raw.mode:'target_attr';
  const attr=ATTRS.some(a=>a.k===raw.attr)?raw.attr:'KO';
  const casterAttr=ATTRS.some(a=>a.k===raw.casterAttr)?raw.casterAttr:'WK';
  const diff=Math.max(0,Math.min(200,toInt(raw.diff,40)));
  const defTrig=mode==='target_attr'?'fail':'success';
  const triggerOn=['fail','success'].includes(raw.triggerOn)?raw.triggerOn:defTrig;
  return { enabled:Boolean(raw.enabled), mode, attr, casterAttr, diff, triggerOn };
}
export function getPowerRollSummaryList(it){
  if(!it||!it.actionRoll?.enabled) return [];
  const cnt=getPowerRollCount(it);
  const out=[];
  for(let i=0;i<cnt;i++){
    const ar=getPowerRollAt(it,i);
    const lbl=String(ar.rollLabel||'').trim()||`Test ${i+1}`;
    const oppTag=ar.oppDefMode==='attr'
      ?`vs. ${ar.oppDefAttr||'KO'}`
      :(ar.oppDefMode==='manual'
        ?`Schwierigkeit ${toInt(ar.oppDefManualDiff,40)}`
        :(ar.oppDefMode==='preset'
          ?`vs. ${({dodge:'Ausweichen',parry:'Parieren',block:'Blocken',attack:'Angriff'})[ar.oppDefPreset]||'Abwehr'}`
          :''));
    out.push({ idx:i, label:lbl, oppTag, display:`${i+1}. ${lbl}${oppTag?` (${oppTag})`:''}` });
  }
  return out;
}
export function statusSpecsShareTarget(spA, spB){
  if(!spA||!spB) return false;
  const aSelf=spA.target==='self';
  const bSelf=spB.target==='self';
  return aSelf===bSelf;
}
export function getConflictingStatusKeysForSpec(list, sIdx, overrideOp=null, overrideTarget=null, overrideRollIdx=null){
  const out=new Set();
  if(!Array.isArray(list)||!list.length) return out;
  const cur=list[sIdx]||{};
  const myOp=overrideOp||(cur.op==='remove'?'remove':'apply');
  const myTarget=overrideTarget||cur.target||'target';
  const myRollIdx=overrideRollIdx!==null&&overrideRollIdx!==undefined?toInt(overrideRollIdx,-1):toInt(cur.rollIdx,-1);
  const oppOp=myOp==='remove'?'apply':'remove';
  list.forEach((other, idx)=>{
    if(idx===sIdx||!other||typeof other!=='object') return;
    const oOp=other.op==='remove'?'remove':'apply';
    if(oOp!==oppOp) return;
    if(!statusSpecsShareTarget({target:myTarget}, other)) return;
    if(!statusSpecsShareRollIdx({rollIdx:myRollIdx}, other)) return;
    if(other.mode==='choice'||other.mode==='any') return;
    getStatusSpecKeys(other).forEach(k=>out.add(k));
  });
  return out;
}
export function pickFirstNonConflictingStatusKey(list, op, target, preferredKeys=[], allDefs=STATUS_DEFS, rollIdx=-1){
  const blocked=new Set();
  const oppOp=op==='remove'?'apply':'remove';
  (Array.isArray(list)?list:[]).forEach(other=>{
    if(!other||typeof other!=='object') return;
    const oOp=other.op==='remove'?'remove':'apply';
    if(oOp!==oppOp) return;
    if(!statusSpecsShareTarget({target}, other)) return;
    if(!statusSpecsShareRollIdx({rollIdx}, other)) return;
    if(other.mode==='choice'||other.mode==='any') return;
    getStatusSpecKeys(other).forEach(k=>blocked.add(k));
  });
  const defs = Array.isArray(allDefs) && allDefs.length ? allDefs : STATUS_DEFS;
  const validKeys = new Set(defs.map(d => d && d.k).filter(Boolean));
  for(const pk of preferredKeys){
    const k=String(pk||'').trim();
    if(k && validKeys.has(k) && !blocked.has(k)) return k;
  }
  for(const d of defs){
    if(d&&d.k&&!blocked.has(d.k)) return d.k;
  }
  return defs[0]?.k||'gestaerkt';
}
export function guardStatusOpsNoConflict(entries){
  const list=Array.isArray(entries)?entries.filter(Boolean):[];
  const applyKeys=new Set();
  const removeKeys=new Set();
  list.forEach(e=>{
    const k=String(e.k||e.statusKey||'').trim();
    if(!k) return;
    if(e.op==='remove') removeKeys.add(k);
    else applyKeys.add(k);
  });
  const conflictKeys=new Set();
  applyKeys.forEach(k=>{ if(removeKeys.has(k)) conflictKeys.add(k); });
  if(!conflictKeys.size) return { entries: list, conflictKeys: [] };
  return {
    entries: list.filter(e=>!conflictKeys.has(String(e.k||e.statusKey||'').trim())),
    conflictKeys: [...conflictKeys]
  };
}

export function getStatusSpecStacksForKey(sp, key, fallbackStacks=null){
  const k=String(key||'').trim();
  const byKey=(sp&&sp.stacksByKey&&typeof sp.stacksByKey==='object')?sp.stacksByKey:null;
  if(k&&byKey&&byKey[k]!==undefined&&byKey[k]!==null&&String(byKey[k]).trim()!==''){
    return String(byKey[k]).trim();
  }
  const fb=fallbackStacks!==null&&fallbackStacks!==undefined?String(fallbackStacks).trim():String(sp?.stacks??'1').trim();
  return fb||'1';
}

export function normStatusSpec(raw){
  if(!raw||typeof raw!=='object') return null;
  const op=raw.op==='remove'?'remove':'apply';
  const removeMode=raw.removeMode==='stacks'?'stacks':'all';
  const mode=raw.mode==='choice'?'choice':(raw.mode==='any'&&op==='remove'?'any':'fixed');
  const validDurs=['default','manual','turnEnd','turnStart','phaseEnd','phases','phaseStart','turns','nextOwnTurn','pauseStart','pauseEnd','restStart','restEnd','until_pause','until_rest'];
  const durType=validDurs.includes(raw.durType)?raw.durType:'default';
  const choices=Array.isArray(raw.choices)?[...new Set(raw.choices.map(c=>String(c||'').trim()).filter(Boolean))]:[];
  const rawKeys=Array.isArray(raw.statusKeys)?[...new Set(raw.statusKeys.map(c=>String(c||'').trim()).filter(Boolean))]:[];
  const singleKey=String(raw.statusKey||raw.key||'').trim();
  const statusKeys=rawKeys.length?rawKeys:(singleKey?[singleKey]:[(choices[0]||'gestaerkt')]);
  const statusKey=statusKeys[0]||'gestaerkt';
  const rawTarget=raw.target==='choose'?'target':raw.target;
  const target=['self','target','multi'].includes(rawTarget)?rawTarget:'target';
  const stacks=String(raw.stacks??'1').trim()||'1';
  const stacksByKey={};
  if(raw.stacksByKey&&typeof raw.stacksByKey==='object'){
    statusKeys.forEach(k=>{
      const v=raw.stacksByKey[k];
      if(v!==undefined&&v!==null&&String(v).trim()!=='') stacksByKey[k]=String(v).trim();
    });
  }
  const rawRollIdx=(raw.rollIdx!==undefined&&raw.rollIdx!==null&&raw.rollIdx!=='')?toInt(raw.rollIdx,-1):-1;
  const rollIdx=rawRollIdx>=0?Math.min(10,rawRollIdx):-1;
  const saveTest=normStatusSaveTest(raw.saveTest);
  return {
    id:String(raw.id||uid()),
    op,
    removeMode,
    mode,
    statusKey,
    statusKeys,
    choices:mode==='choice'?(choices.length?choices:['gestaerkt','beweglich','konzentriert','entschlossen']):choices,
    target,
    stacks,
    stacksByKey,
    askStacks:Boolean(raw.askStacks),
    durType,
    durN:Math.max(1,Math.min(999,toInt(raw.durN,1))),
    durOwner:raw.durOwner==='caster'?'caster':'target',
    askDur:Boolean(raw.askDur),
    overrideInternal:Boolean(raw.overrideInternal),
    iniDir:normIniDir(raw.iniDir,statusKey==='abgelenkt'?-1:1),
    triggerWhen:['always','on_hit','on_crit','manual'].includes(raw.triggerWhen)?raw.triggerWhen:'on_hit',
    rollIdx,
    saveTest
  };
}
export function normStatusSpecList(arr){
  return Array.isArray(arr)?arr.map(normStatusSpec).filter(Boolean):[];
}

export function makeDefaultStatusEffects(){
  const out={};
  STATUS_DEFS.forEach(d=>{out[d.k]={active:false,stacks:1,iniDir:d.k==='abgelenkt'?-1:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};});
  return out;
}
export function normStatusEffects(raw,customDefs=[]){
  const def=makeDefaultStatusEffects();
  if(!raw||typeof raw!=='object') return def;
  const normOne=(inc,k)=>{
    def[k]={
      active:Boolean(inc.active),
      stacks:Math.max(1,toInt(inc.stacks,1)),
      iniDir:normIniDir(inc.iniDir,k==='abgelenkt'?-1:1),
      statOvr:inc.statOvr!==undefined&&inc.statOvr!==null&&String(inc.statOvr).trim()!==''?String(toInt(inc.statOvr,0)):'',
      advOvr:inc.advOvr!==undefined&&inc.advOvr!==null&&String(inc.advOvr).trim()!==''?String(Math.max(0,toInt(inc.advOvr,0))):'',
      source:inc.source==='deploy'?'deploy':'manual',
      failCount:Math.max(0,toInt(inc.failCount,0)),
      rulesPaused:Boolean(inc.rulesPaused)
    };
  };
  STATUS_DEFS.forEach(d=>{
    const inc=raw[d.k];
    if(inc&&typeof inc==='object') normOne(inc,d.k);
  });
  const extraKeys=new Set([
    ...(Array.isArray(customDefs)?customDefs.map(d=>d?.k).filter(Boolean):[]),
    ...Object.keys(raw).filter(k=>String(k).startsWith('cust_'))
  ]);
  extraKeys.forEach(k=>{
    const inc=raw[k];
    if(inc&&typeof inc==='object') normOne(inc,k);
    else if(!def[k]) def[k]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
  });
  return def;
}
export const NPC_STANCES = [
  { key: '', label: 'Standard (NSC)', shortLabel: 'NSC', cls: 'st-npc-default', dotVar: 'var(--st-npc)' },
  { key: 'ally', label: 'Verbündet', shortLabel: 'Verbündet', cls: 'st-npc-ally', dotVar: 'var(--st-ok)' },
  { key: 'neutral', label: 'Neutral / Händler', shortLabel: 'Neutral', cls: 'st-npc-neutral', dotVar: 'var(--st-warn)' },
  { key: 'hostile', label: 'Gegner / Gefahr', shortLabel: 'Gegner', cls: 'st-npc-hostile', dotVar: 'var(--st-danger)' }
];
export function getNpcStanceMeta(metaOrStance){
  const raw=typeof metaOrStance==='string'?metaOrStance:String(metaOrStance?.stance||'');
  const k=['ally','neutral','hostile'].includes(raw)?raw:'';
  return NPC_STANCES.find(s=>s.key===k)||NPC_STANCES[0];
}
export function makeDefaultEnemyMeta(){
  return {isEnemy:false,campaignIds:[],diceVisibleByCamp:{},folderByCamp:{},archived:false,category:'',stance:'',updatedAtMs:0};
}
export function normalizeEnemyMeta(raw,validCampIds=null){
  const src=(raw&&typeof raw==='object')?raw:{};
  const validSet=(validCampIds instanceof Set)?validCampIds:null;
  const rawCamps=Array.isArray(src.campaignIds)?src.campaignIds:(Array.isArray(src.enemyCampaignIds)?src.enemyCampaignIds:[]);
  const campaignIds=[...new Set(rawCamps.map(c=>String(c||'').trim()).filter(c=>c&&(!validSet||validSet.has(c))))];
  const rawVis=(src.diceVisibleByCamp&&typeof src.diceVisibleByCamp==='object')?src.diceVisibleByCamp:{};
  const diceVisibleByCamp={};
  Object.entries(rawVis).forEach(([cid,val])=>{
    const clean=String(cid||'').trim();
    if(clean&&val===true&&(!validSet||validSet.has(clean))) diceVisibleByCamp[clean]=true;
  });
  const rawFolders=(src.folderByCamp&&typeof src.folderByCamp==='object')?src.folderByCamp:{};
  const folderByCamp={};
  Object.entries(rawFolders).forEach(([scope,fid])=>{
    const sc=String(scope||'').trim(), f=String(fid||'').trim();
    if(sc&&f&&(sc==='__templates__'||!validSet||validSet.has(sc))) folderByCamp[sc]=f;
  });
  const isEnemy=Boolean(src.isEnemy);
  const archived=Boolean(src.archived);
  if(archived||!isEnemy){
    Object.keys(diceVisibleByCamp).forEach(k=>{delete diceVisibleByCamp[k];});
  }
  const rawStance=String(src.stance||'').trim().toLowerCase();
  const stance=['ally','neutral','hostile'].includes(rawStance)?rawStance:'';
  return {
    isEnemy,
    campaignIds,
    diceVisibleByCamp,
    folderByCamp,
    archived,
    category:String(src.category||'').trim(),
    stance,
    updatedAtMs:Math.max(0,toInt(src.updatedAtMs,0))
  };
}
export function normalizeEnemyFolders(rawArr){
  if(!Array.isArray(rawArr)) return [];
  const seen=new Set();
  const out=[];
  rawArr.forEach(item=>{
    if(!item||typeof item!=='object') return;
    const id=String(item.id||'').trim();
    const name=String(item.name||'').trim().slice(0,60);
    const campId=String(item.campId||'__templates__').trim()||'__templates__';
    if(!id||!name||seen.has(id)) return;
    seen.add(id);
    out.push({ id, name, campId, updatedAtMs:Math.max(0,toInt(item.updatedAtMs,0)) });
  });
  return out;
}
export function makeDefaultFormsState(){
  return { enabled:false, activeFormId:'base', secTransferMode:'ratio', potTrSyncMigrated:true, items:[] };
}
export function copyAttrPot(srcAttrs,dstAttrs){
  if(!srcAttrs||!dstAttrs) return;
  ATTRS.forEach(a=>{
    if(!dstAttrs[a.k]) dstAttrs[a.k]={vw:20,pot:0,mod:0,tr:TR_DEFS.map(()=>false),trNotes:TR_DEFS.map(()=>''),trSp:TR_DEFS.map(()=>null),trMsp:TR_DEFS.map(()=>null)};
    if(srcAttrs[a.k]) dstAttrs[a.k].pot=toInt(srcAttrs[a.k].pot,0);
  });
}
export function copyAttrTr(srcAttrs,dstAttrs){
  if(!srcAttrs||!dstAttrs) return;
  ATTRS.forEach(a=>{
    if(!dstAttrs[a.k]) dstAttrs[a.k]={vw:20,pot:0,mod:0,tr:TR_DEFS.map(()=>false),trNotes:TR_DEFS.map(()=>''),trSp:TR_DEFS.map(()=>null),trMsp:TR_DEFS.map(()=>null)};
    const s=srcAttrs[a.k];
    if(!s) return;
    dstAttrs[a.k].tr=TR_DEFS.map((_,i)=>Boolean(s.tr?.[i]));
    dstAttrs[a.k].trNotes=TR_DEFS.map((_,i)=>String(s.trNotes?.[i]||''));
    dstAttrs[a.k].trSp=TR_DEFS.map((_,i)=>(s.trSp?.[i]!==null&&s.trSp?.[i]!==undefined&&s.trSp?.[i]!=='')?toInt(s.trSp[i],0):null);
    dstAttrs[a.k].trMsp=TR_DEFS.map((_,i)=>(s.trMsp?.[i]!==null&&s.trMsp?.[i]!==undefined&&s.trMsp?.[i]!=='')?toInt(s.trMsp[i],0):null);
  });
}
export function extractFormAppearance(ap,customPals=[]){
  const raw=(ap&&typeof ap==='object')?ap:{};
  const normSh=normalizeThemeSheet({mode:raw.mode,global:raw.global,tabs:raw.tabs},customPals);
  return { dark:raw.dark!==undefined?Boolean(raw.dark):true, mode:normSh.mode, global:clone(normSh.global), tabs:clone(normSh.tabs) };
}
export function applyFormAppearanceToSheet(sheet,formTheme){
  if(!sheet||!formTheme||typeof formTheme!=='object') return;
  const pals=Array.isArray(sheet.customPalettes)?sheet.customPalettes:[];
  const norm=extractFormAppearance(formTheme,pals);
  const cur=sheet.appearance||{};
  sheet.appearance={
    dark:norm.dark,
    lobbyDark:cur.lobbyDark!==undefined?Boolean(cur.lobbyDark):true,
    mode:norm.mode,
    editScope:cur.editScope||sheet.activeTab||'attributes',
    global:clone(norm.global),
    lobby:cur.lobby?clone(cur.lobby):makeStyleSlot(),
    tabs:clone(norm.tabs)
  };
}
export function normSecFormulas(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)) return {};
  const out={};
  Object.entries(raw).forEach(([k,v])=>{
    const key=String(k||'').trim();
    if(!key||!v||typeof v!=='object') return;
    const expr=String(v.expr||'').trim().slice(0,240);
    if(!expr) return;
    const round=['floor','round','ceil'].includes(v.round)?v.round:'floor';
    out[key]={expr,round};
  });
  return out;
}
export function normSecondaryObj(rawSec,fbSec={}){
  const rs=(rawSec&&typeof rawSec==='object')?rawSec:{};
  const fb=(fbSec&&typeof fbSec==='object')?fbSec:{};
  return {
    lpCurrent:toInt(rs.lpCurrent,toInt(fb.lpCurrent,8)),
    lpMod:toInt(rs.lpMod,0),
    lpRegenOvr:rs.lpRegenOvr!==undefined&&rs.lpRegenOvr!==null&&String(rs.lpRegenOvr).trim()!==''?String(Math.max(0,toInt(rs.lpRegenOvr,5))):'',
    iniMod:toInt(rs.iniMod,0),
    mlpCurrent:toInt(rs.mlpCurrent,toInt(fb.mlpCurrent,8)),
    mlpMod:toInt(rs.mlpMod,0),
    mlpRegenOvr:rs.mlpRegenOvr!==undefined&&rs.mlpRegenOvr!==null&&String(rs.mlpRegenOvr).trim()!==''?String(Math.max(0,toInt(rs.mlpRegenOvr,5))):'',
    apCurrent:toInt(rs.apCurrent,3),
    apMax:toInt(rs.apMax,3),
    apMode:rs.apMode==='scaling'?'scaling':'static',
    apMod:toInt(rs.apMod,0),
    mapCurrent:toInt(rs.mapCurrent,3),
    mapMax:toInt(rs.mapMax,3),
    mapMode:rs.mapMode==='scaling'?'scaling':'static',
    mapMod:toInt(rs.mapMod,0)
  };
}
export function captureSheetFormFields(sheet=S){
  const t=sheet||S;
  return {
    ancestry:String(t.profile?.ancestry||''),
    concept:String(t.profile?.concept||''),
    avatar:String(t.profile?.avatar||''),
    attributes:clone(t.attributes||{}),
    secondary:clone(t.secondary||{}),
    secFormulas:normSecFormulas(t.secFormulas),
    charSize:clone(t.charSize||{level:0,ovr:'',customLevels:[]}),
    thresholds:clone(t.thresholds||{woundLight:4,woundMedium:7,woundHeavy:10,traumaLight:4,traumaMedium:7,traumaHeavy:10}),
    bst:toInt(t.bst,1),
    bstOvr:t.bstOvr!==undefined&&t.bstOvr!==null&&String(t.bstOvr).trim()!==''?String(toInt(t.bstOvr,toInt(t.bst,1))):'',
    movements:clone(Array.isArray(t.movements)&&t.movements.length?t.movements:[{id:'mv1',type:'Laufen',base:5,ovr:''}]),
    hitZones:clone(Array.isArray(t.hitZones)&&t.hitZones.length?t.hitZones:DEF_HZ),
    lastHzRoll:t.lastHzRoll??null,
    lastSubHzRoll:t.lastSubHzRoll??null,
    lastSubHzZone:String(t.lastSubHzZone||'')
  };
}
export function normFormAttributes(rawAttrs,fallbackAttrs){
  const out={};
  ATTRS.forEach(a=>{
    const src=rawAttrs?.[a.k]||fallbackAttrs?.[a.k]||{};
    out[a.k]={
      vw:toInt(src.vw,20),
      pot:toInt(src.pot,0),
      mod:toInt(src.mod,0),
      tr:TR_DEFS.map((_,i)=>Boolean(src.tr?.[i])),
      trNotes:TR_DEFS.map((_,i)=>String(src.trNotes?.[i]||'')),
      trSp:TR_DEFS.map((_,i)=>(src.trSp?.[i]!==null&&src.trSp?.[i]!==undefined&&src.trSp?.[i]!=='')?toInt(src.trSp[i],0):null),
      trMsp:TR_DEFS.map((_,i)=>(src.trMsp?.[i]!==null&&src.trMsp?.[i]!==undefined&&src.trMsp?.[i]!=='')?toInt(src.trMsp[i],0):null)
    };
  });
  return out;
}
export function normFormEntry(raw,fallbackSheet,customPals=[]){
  const fb=captureSheetFormFields(fallbackSheet);
  const r=(raw&&typeof raw==='object')?raw:{};
  const isBase=Boolean(r.isBase||r.id==='base');
  const id=isBase?'base':(String(r.id||'').trim()||uid());
  const rawSec=(r.secondary&&typeof r.secondary==='object')?r.secondary:fb.secondary;
  const secondary=normSecondaryObj(rawSec,fb.secondary);
  const secFormulas=r.secFormulas!==undefined?normSecFormulas(r.secFormulas):normSecFormulas(fb.secFormulas);
  const rawSz=(r.charSize&&typeof r.charSize==='object')?r.charSize:fb.charSize;
  const szLvl=toInt(rawSz.level,0);
  const szOvr=rawSz.ovr!==undefined&&rawSz.ovr!==null&&String(rawSz.ovr).trim()!==''?String(toInt(rawSz.ovr,szLvl)):'';
  const seenSz=new Map();
  if(Array.isArray(rawSz.customLevels)){
    rawSz.customLevels.forEach(x=>{
      if(!x||typeof x!=='object') return;
      const lv=toInt(x.level,NaN), lb=String(x.label||'').trim();
      if(Number.isFinite(lv)&&lb) seenSz.set(lv,{level:lv,label:lb});
    });
  }
  const charSize={level:szLvl,ovr:szOvr,customLevels:[...seenSz.values()].sort((a,b)=>a.level-b.level)};
  const rawTh=(r.thresholds&&typeof r.thresholds==='object')?r.thresholds:fb.thresholds;
  const thresholds={
    woundLight:toInt(rawTh.woundLight,4),woundMedium:toInt(rawTh.woundMedium,7),woundHeavy:toInt(rawTh.woundHeavy,10),
    traumaLight:toInt(rawTh.traumaLight,4),traumaMedium:toInt(rawTh.traumaMedium,7),traumaHeavy:toInt(rawTh.traumaHeavy,10)
  };
  const movements=Array.isArray(r.movements)&&r.movements.length
    ?r.movements.map(m=>({id:m?.id||uid(),type:String(m?.type||'Laufen'),base:m?.base??5,ovr:m?.ovr!==undefined&&m?.ovr!==null&&String(m.ovr).trim()!==''?String(m.ovr).trim():''}))
    :clone(fb.movements);
  const hitZones=Array.isArray(r.hitZones)&&r.hitZones.length
    ?r.hitZones.map(z=>({
      id:z?.id||uid(),
      range:String(z?.range||''),
      zone:String(z?.zone||'Zone'),
      size:['groß','normal','klein'].includes(String(z?.size||'').toLowerCase())?String(z.size).toLowerCase():'',
      armor:String(z?.armor||''),
      subZones:Array.isArray(z?.subZones)?z.subZones.filter(sz=>sz&&typeof sz==='object').map(sz=>({id:sz.id||uid(),range:String(sz.range||''),zone:String(sz.zone||'')})):[]
    }))
    :clone(fb.hitZones);
  const useOwnTheme=isBase?true:Boolean(r.useOwnTheme);
  const theme=(r.theme&&typeof r.theme==='object')?extractFormAppearance(r.theme,customPals):(isBase?extractFormAppearance(fallbackSheet?.appearance,customPals):null);
  const avatar=String(r.avatar??(isBase?fb.avatar:''));
  const useOwnAvatar=isBase?true:(r.useOwnAvatar!==undefined?Boolean(r.useOwnAvatar):Boolean(avatar));
  const separatePot=isBase?false:Boolean(r.separatePot);
  const separateTr=isBase?false:Boolean(r.separateTr);
  const separateSkills=isBase?false:Boolean(r.separateSkills);
  const separatePowers=isBase?false:Boolean(r.separatePowers);
  return {
    id,
    isBase,
    name:String(r.name||(isBase?'Grundform':'Neue Form')).trim()||(isBase?'Grundform':'Neue Form'),
    icon:String(r.icon||(isBase?'🧑':'🐺')).trim().slice(0,8)||(isBase?'🧑':'🐺'),
    color:isHex(r.color)?r.color:'',
    notes:String(r.notes||'').trim(),
    useOwnAvatar,
    avatar,
    useOwnTheme,
    theme,
    separatePot,
    separateTr,
    separateSkills,
    separatePowers,
    skills:Array.isArray(r.skills)?clone(r.skills):null,
    skillSections:Array.isArray(r.skillSections)?clone(r.skillSections):null,
    powers:Array.isArray(r.powers)?clone(r.powers):null,
    augments:Array.isArray(r.augments)?clone(r.augments):null,
    powerSections:Array.isArray(r.powerSections)?clone(r.powerSections):null,
    ancestry:String(r.ancestry??fb.ancestry),
    concept:String(r.concept??fb.concept),
    attributes:normFormAttributes(r.attributes,fb.attributes),
    secondary,
    secFormulas,
    charSize,
    thresholds,
    bst:toInt(r.bst,fb.bst),
    bstOvr:r.bstOvr!==undefined&&r.bstOvr!==null&&String(r.bstOvr).trim()!==''?String(toInt(r.bstOvr,toInt(r.bst,1))):'',
    movements,
    hitZones,
    lastHzRoll:r.lastHzRoll!==undefined?r.lastHzRoll:null,
    lastSubHzRoll:r.lastSubHzRoll!==undefined?r.lastSubHzRoll:null,
    lastSubHzZone:String(r.lastSubHzZone||'')
  };
}
export function sanitizePowerFormIdsOnList(list,validFormIdSet){
  if(!Array.isArray(list)||!(validFormIdSet instanceof Set)||!validFormIdSet.size) return;
  const fallbackId=validFormIdSet.has('base')?'base':[...validFormIdSet][0];
  list.forEach(it=>{
    if(!it||typeof it!=='object') return;
    if(!Array.isArray(it.formIds)||!it.formIds.length){
      it.formIds=[];
      return;
    }
    const clean=[...new Set(it.formIds.map(x=>String(x||'').trim()).filter(id=>validFormIdSet.has(id)))];
    if(!clean.length){
      it.formIds=[fallbackId];
    }else if(clean.length>=validFormIdSet.size){
      it.formIds=[];
    }else{
      it.formIds=clean;
    }
  });
}
export function normFormsState(raw,sheet,customPals=[]){
  const def=makeDefaultFormsState();
  if(!raw||typeof raw!=='object') return def;
  const enabled=Boolean(raw.enabled);
  const secTransferMode=['ratio','absolute','none'].includes(raw.secTransferMode)?raw.secTransferMode:'ratio';
  const rawItems=Array.isArray(raw.items)?raw.items.filter(x=>x&&typeof x==='object'):[];
  const seen=new Set(), items=[];
  rawItems.forEach(it=>{
    const nf=normFormEntry(it,sheet,customPals);
    if(seen.has(nf.id)) return;
    seen.add(nf.id);
    items.push(nf);
  });
  if(items.length&&!items.some(f=>f.isBase||f.id==='base')){
    items.unshift(normFormEntry({id:'base',isBase:true,name:'Grundform',icon:'🧑'},sheet,customPals));
  }
  let activeFormId=String(raw.activeFormId||'base').trim()||'base';
  if(items.length&&!items.some(f=>f.id===activeFormId)) activeFormId=items[0].id;
  const baseForm=items.find(f=>f&&(f.isBase||f.id==='base'))||items[0]||null;
  // Einmalige Migration (Force Overwrite) beim Ausrollen des Patches:
  // Bestehende Bögen mit mehreren Formen übernehmen bereits vergebenes Potenzial & Training der Grundform auf alle anderen Formen.
  const alreadyMigrated=raw.potTrSyncMigrated===true;
  if(items.length>1&&baseForm&&!alreadyMigrated){
    const srcAttrs=(activeFormId===baseForm.id&&sheet?.attributes)?normFormAttributes(sheet.attributes,baseForm.attributes):baseForm.attributes;
    copyAttrPot(srcAttrs,baseForm.attributes);
    copyAttrTr(srcAttrs,baseForm.attributes);
    items.forEach(f=>{
      if(!f||f.id===baseForm.id) return;
      copyAttrPot(srcAttrs,f.attributes);
      copyAttrTr(srcAttrs,f.attributes);
    });
    if(activeFormId!==baseForm.id&&sheet?.attributes){
      copyAttrPot(srcAttrs,sheet.attributes);
      copyAttrTr(srcAttrs,sheet.attributes);
    }
  }
  // Reguläre Konsistenz für nicht-getrennte Formen sicherstellen
  if(items.length>1&&baseForm){
    const activeForm=items.find(f=>f.id===activeFormId)||baseForm;
    const potSrc=(activeForm.isBase||!activeForm.separatePot)?(sheet?.attributes||activeForm.attributes):baseForm.attributes;
    const trSrc=(activeForm.isBase||!activeForm.separateTr)?(sheet?.attributes||activeForm.attributes):baseForm.attributes;
    copyAttrPot(potSrc,baseForm.attributes);
    copyAttrTr(trSrc,baseForm.attributes);
    items.forEach(f=>{
      if(!f||f.isBase) return;
      if(!f.separatePot) copyAttrPot(baseForm.attributes,f.attributes);
      if(!f.separateTr) copyAttrTr(baseForm.attributes,f.attributes);
    });
  }
  if(items.length){
    const validIds=new Set(items.map(f=>f.id));
    sanitizePowerFormIdsOnList(sheet?.powers,validIds);
    sanitizePowerFormIdsOnList(sheet?.augments,validIds);
    if(baseForm?.powers) sanitizePowerFormIdsOnList(baseForm.powers,validIds);
    if(baseForm?.augments) sanitizePowerFormIdsOnList(baseForm.augments,validIds);
  }
  if(!enabled&&!items.length) return {enabled:false,activeFormId:'base',secTransferMode,potTrSyncMigrated:true,items:[]};
  return {enabled,activeFormId,secTransferMode,potTrSyncMigrated:true,items};
}
export function getBaseForm(sheet=S){
  const items=sheet?.forms?.items;
  if(!Array.isArray(items)||!items.length) return null;
  return items.find(f=>f&&(f.isBase||f.id==='base'))||items[0]||null;
}
export function getActiveForm(sheet=S){
  const fs=sheet?.forms;
  if(!fs||!Array.isArray(fs.items)||!fs.items.length) return null;
  return fs.items.find(f=>f&&f.id===fs.activeFormId)||getBaseForm(sheet);
}
export function isAlternateFormActive(sheet=S){
  if(!sheet?.forms?.enabled) return false;
  const af=getActiveForm(sheet);
  return Boolean(af&&!af.isBase&&af.id!=='base');
}
export function isActiveFormSeparate(field,sheet=S){
  const t=sheet||S;
  if(!t?.forms?.enabled) return false;
  const af=getActiveForm(t);
  return Boolean(af&&!af.isBase&&af[field]);
}
export function hasMultipleForms(sheet=S){
  const t=sheet||S;
  return Boolean(t?.forms?.enabled&&Array.isArray(t.forms.items)&&t.forms.items.length>1);
}
export function isPowerFormSelectionActive(sheet=S){
  const t=sheet||S;
  return Boolean(hasMultipleForms(t)&&!isActiveFormSeparate('separatePowers',t));
}
export function getSharedFormPowerTargets(sheet=S){
  const t=sheet||S;
  if(!t?.forms?.enabled||!Array.isArray(t.forms.items)) return [];
  return t.forms.items.filter(f=>f&&(f.isBase||!f.separatePowers));
}
export function getEffectivePowerFormIds(item,sheet=S){
  const t=sheet||S;
  if(!item||!hasMultipleForms(t)) return null;
  const items=Array.isArray(t.forms.items)?t.forms.items:[];
  if(!items.length) return null;
  if(!Array.isArray(item.formIds)||!item.formIds.length) return null; // null = Alle Formen
  const validSet=new Set(items.map(f=>f.id));
  const clean=[...new Set(item.formIds.map(x=>String(x||'').trim()).filter(id=>validSet.has(id)))];
  if(!clean.length) return [getBaseForm(t)?.id||'base'];
  if(clean.length>=items.length) return null;
  return clean;
}
export function isPowerAvailableInActiveForm(item,sheet=S,isAug=false){
  const t=sheet||S;
  if(!item) return true;
  if(!hasMultipleForms(t)) return true;
  const af=getActiveForm(t);
  if(!af||af.separatePowers) return true;
  if(isAug&&item.parentPowerId){
    const par=(t.powers||[]).find(p=>p&&p.id===item.parentPowerId);
    if(par&&!isPowerAvailableInActiveForm(par,t,false)) return false;
  }
  const eff=getEffectivePowerFormIds(item,t);
  if(!eff) return true;
  return eff.includes(af.id);
}
export function getBaseFormAttributes(sheet=S){
  const t=sheet||S;
  if(t?.forms?.enabled){
    const af=getActiveForm(t);
    const bf=getBaseForm(t);
    if(af&&!af.isBase&&bf&&bf.attributes){
      if(!af.separateTr&&t.attributes) copyAttrTr(t.attributes,bf.attributes);
      if(!af.separatePot&&t.attributes) copyAttrPot(t.attributes,bf.attributes);
      return bf.attributes;
    }
  }
  return t.attributes;
}
export function getBaseFormSkills(sheet=S){
  const t=sheet||S;
  if(t?.forms?.enabled){
    const af=getActiveForm(t);
    const bf=getBaseForm(t);
    if(af&&!af.isBase&&af.separateSkills&&bf&&Array.isArray(bf.skills)) return bf.skills;
  }
  return Array.isArray(t.skills)?t.skills:[];
}
export function getBaseFormPowers(sheet=S){
  const t=sheet||S;
  if(t?.forms?.enabled){
    const af=getActiveForm(t);
    const bf=getBaseForm(t);
    if(af&&!af.isBase&&af.separatePowers&&bf&&Array.isArray(bf.powers)){
      return {
        powers:bf.powers,
        augments:Array.isArray(bf.augments)?bf.augments:[],
        powerSections:Array.isArray(bf.powerSections)?bf.powerSections:[]
      };
    }
  }
  return {
    powers:Array.isArray(t.powers)?t.powers:[],
    augments:Array.isArray(t.augments)?t.augments:[],
    powerSections:Array.isArray(t.powerSections)?t.powerSections:[]
  };
}
export function syncActiveFormSnapshot(sheet=S){
  const t=sheet||S;
  if(!t?.forms?.enabled) return;
  if(!Array.isArray(t.forms.items)||!t.forms.items.length){
    t.forms.items=[normFormEntry({id:'base',isBase:true,name:'Grundform',icon:'🧑'},t,t.customPalettes||[])];
    t.forms.activeFormId='base';
  }
  const af=getActiveForm(t);
  const bf=getBaseForm(t);
  if(!af) return;
  const snap=captureSheetFormFields(t);
  af.ancestry=snap.ancestry;
  af.concept=snap.concept;
  af.attributes=snap.attributes;
  af.secondary=snap.secondary;
  af.secFormulas=snap.secFormulas;
  af.charSize=snap.charSize;
  af.thresholds=snap.thresholds;
  af.bst=snap.bst;
  af.bstOvr=snap.bstOvr;
  af.movements=snap.movements;
  af.hitZones=snap.hitZones;
  af.lastHzRoll=snap.lastHzRoll;
  af.lastSubHzRoll=snap.lastSubHzRoll;
  af.lastSubHzZone=snap.lastSubHzZone;
  if(af.isBase){
    af.avatar=snap.avatar;
    af.useOwnAvatar=true;
    af.theme=extractFormAppearance(t.appearance,t.customPalettes||[]);
  }else{
    if(af.useOwnAvatar) af.avatar=snap.avatar;
    if(af.useOwnTheme) af.theme=extractFormAppearance(t.appearance,t.customPalettes||[]);
  }
  // Live-Synchronisation für Potenzial & Training in Grundform + alle nicht-getrennten Formen
  const sharePot=af.isBase||!af.separatePot;
  const shareTr=af.isBase||!af.separateTr;
  if(sharePot||shareTr){
    t.forms.items.forEach(f=>{
      if(!f||f.id===af.id) return;
      if(sharePot&&(f.isBase||!f.separatePot)) copyAttrPot(t.attributes,f.attributes);
      if(shareTr&&(f.isBase||!f.separateTr)) copyAttrTr(t.attributes,f.attributes);
    });
  }
  // Fertigkeiten & Kräfte synchron halten, falls mindestens eine Form getrennte Listen nutzt
  const anySepSkills=t.forms.items.some(f=>f&&!f.isBase&&f.separateSkills);
  if(af.separateSkills){
    af.skills=clone(t.skills||[]);
    af.skillSections=clone(t.skillSections||[]);
  }else if(anySepSkills&&bf){
    bf.skills=clone(t.skills||[]);
    bf.skillSections=clone(t.skillSections||[]);
  }
  const anySepPowers=t.forms.items.some(f=>f&&!f.isBase&&f.separatePowers);
  if(af.separatePowers){
    af.powers=clone(t.powers||[]);
    af.augments=clone(t.augments||[]);
    af.powerSections=clone(t.powerSections||[]);
  }else if(anySepPowers&&bf){
    bf.powers=clone(t.powers||[]);
    bf.augments=clone(t.augments||[]);
    bf.powerSections=clone(t.powerSections||[]);
  }
}

export function makeWoundEntry(raw = {}){
  const r = (raw && typeof raw === 'object') ? raw : {};
  const kind = r.kind === 'trauma' ? 'trauma' : 'wound';
  const sev = ['light', 'medium', 'heavy'].includes(String(r.severity || '')) ? String(r.severity) : 'light';
  return {
    id: String(r.id || '').trim() || `wnd_${uid()}`,
    kind,
    severity: sev,
    dmgType: String(r.dmgType || '').trim().slice(0, 60),
    location: String(r.location || '').trim().slice(0, 80),
    source: String(r.source || '').trim().slice(0, 110),
    dmgAmount: Math.max(0, toInt(r.dmgAmount, 0)),
    note: String(r.note || '').slice(0, 600),
    auto: Boolean(r.auto),
    ts: String(r.ts || '').trim() || stamp()
  };
}
export function normWoundsList(arr){
  if(!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for(const raw of arr){
    if(!raw || typeof raw !== 'object') continue;
    const e = makeWoundEntry(raw);
    if(seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
    if(out.length >= 100) break;
  }
  return out;
}

export function defaultState(){
  const attributes={},tabStyles={};
  ATTRS.forEach(a=>{attributes[a.k]={vw:20,pot:0,mod:0,tr:TR_DEFS.map(()=>false),trNotes:TR_DEFS.map(()=>''),trSp:TR_DEFS.map(()=>null),trMsp:TR_DEFS.map(()=>null)};});
  TABS.forEach(t=>{tabStyles[t.id]=makeStyleSlot();});
  return {
    version:11,charId:uid(),owner:'',campaignId:'default',sheetType:'character',enemyMeta:makeDefaultEnemyMeta(),cloudAutoSync:true,activeTab:'attributes',quickTab:'bestehen',iniAutoMode:'deploy_only',
    profile:{name:'',ancestry:'',concept:'',avatar:''},
    appearance:{dark:true,lobbyDark:true,mode:'global',editScope:'attributes',global:makeStyleSlot(),lobby:makeStyleSlot(),tabs:tabStyles},
    attrColors:{...DEF_ATTR_COLS},secColors:{...DEF_SEC_COLS},
    artList:[...DEF_MAIN_ARTS],actionSubList:[...DEF_ACTION_SUBS],pwTagList:[...DEF_PW_TAGS],useResList:[...DEF_USERES],dmgTypeList:[...DEF_DMG_TYPES],mlpDmgTypeList:[...DEF_MLP_DMG_TYPES],customStats:[],
    weaponTagList:clone(DEF_WEAPON_TAGS),armorTagList:clone(DEF_ARMOR_TAGS),ammoTagList:[],
    attributes,secondary:{lpCurrent:8,lpMod:0,lpRegenOvr:'',iniMod:0,mlpCurrent:8,mlpMod:0,mlpRegenOvr:'',apCurrent:3,apMax:3,apMode:'static',apMod:0,mapCurrent:3,mapMax:3,mapMode:'static',mapMod:0},
    secFormulas:{},
    customRes:{name:'Benutzerdefiniert',current:3,max:3,mod:0,color:'#c084fc'},extraSecList:[],
    statusCollapsed:false,statusEffects:makeDefaultStatusEffects(),enabledOptionalStatuses:[],customStatusDefs:[],statusOrder:[],preparations:[],inspiration:0,inspirationActive:false,
    thresholds:{woundLight:4,woundMedium:7,woundHeavy:10,traumaLight:4,traumaMedium:7,traumaHeavy:10},thresholdsV2:true,
    wounds:[],
    charSize:{level:0,ovr:'',customLevels:[]},
    bst:1,bstOvr:'',movements:[{id:'mv1',type:'Laufen',base:5,ovr:''}],hitZones:clone(DEF_HZ),lastHzRoll:null,lastSubHzRoll:null,lastSubHzZone:'',
    combatNotes:{bestehen:'',schaden:'',ruestung:''},skillSections:[],skills:[],powerSections:[],powers:[],augments:[],
    progression:{level:1,ep:0,bonusSp:0,bonusMsp:0,bonusNote:''},
    chrSecOrder:[...DEF_CHR_SEC_ORDER],chrSecMeta:makeChrSecMeta(),chrTrExpanded:{},
    chronicleLog:[{id:uid(),ts:stamp(),text:'Neuer Scherbensturm-Charakterbogen bereit (Stufe 1, 5 SP).'}],
    equipSecOrder:[...DEF_EQ_SEC_ORDER],equipSecMeta:makeEqSecMeta(),
    weapons:[makeWeapon('melee')],armors:[makeArmor()],ammos:[],
    invSections:[],inventory:[makeInvItem()],equipNotes:'',
    bio:{aussehen:'',persoenlichkeit:'',faehigkeiten:'',persoenlicheDaten:'',geschichte:'',notizen:''},
    bioImages:[],bioBoxH:{equipNotes:0,aussehen:0,persoenlichkeit:0,faehigkeiten:0,persoenlicheDaten:0,geschichte:0,notizen:0},
    campNoteFolders:[{id:'cf_private',name:'🔒 Private Notizen',isPublic:false,collapsed:false,isSystem:true},{id:'cf_public',name:'🌐 Öffentliche Notizen',isPublic:true,collapsed:false,isSystem:true}],campaignNotes:[{id:'cn_main',title:'Allgemein',content:'',isPublic:false,folderId:'cf_private',updatedAt:''},{id:'cn_public',title:'Öffentliche Notiz',content:'',isPublic:true,folderId:'cf_public',updatedAt:''}],activeCampNoteId:'cn_main',
    customPalettes:[],
    sheetLayout:{version:2,tabs:{}},
    forms:makeDefaultFormsState()
  };
}
export const OPTIONAL_STATUS_KEYS=STATUS_DEFS.filter(d=>d.extended).map(d=>d.k);
export function getEnabledOptionalStatusKeys(sheet=S){
  const raw=Array.isArray(sheet?.enabledOptionalStatuses)?sheet.enabledOptionalStatuses:[];
  return OPTIONAL_STATUS_KEYS.filter(k=>raw.includes(k));
}
export function setOptionalStatusEnabled(k,enabled,sheet=S){
  if(!sheet||!OPTIONAL_STATUS_KEYS.includes(k)) return false;
  if(!Array.isArray(sheet.enabledOptionalStatuses)) sheet.enabledOptionalStatuses=[];
  const has=sheet.enabledOptionalStatuses.includes(k);
  if(enabled&&!has) sheet.enabledOptionalStatuses.push(k);
  else if(!enabled&&has) sheet.enabledOptionalStatuses=sheet.enabledOptionalStatuses.filter(x=>x!==k);
  return true;
}

export let S=defaultState();
export function setS(next){ S=next; return S; }
export let D={...DICE_DEF,sitActive:{},oppSitActive:{},oppCharIds:[],oppMultiConfigs:{},oppMultiExpanded:{}};
export function setD(next){ D=next; return D; }
export const CN={...CNOTES_DEF};
export const LD={...LIVEDICE_DEF};
export const INI={...INI_DEF};
export const FBW={...FBW_DEF};
export function clampDockWidth(w, maxW = STUDIO_DOCK_MAX_W){
  const hi=Math.max(STUDIO_DOCK_MIN_W,Math.round(Number(maxW)||STUDIO_DOCK_MAX_W));
  const num=Number(w);
  if(!Number.isFinite(num)||num<=0) return Math.max(STUDIO_DOCK_MIN_W,Math.min(hi,STUDIO_DOCK_DEFAULT_W));
  return Math.max(STUDIO_DOCK_MIN_W,Math.min(hi,Math.round(num)));
}
export function normalizeDockPrefs(raw){
  const src=raw&&typeof raw==='object'?raw:{};
  const activeTab=DOCK_TOOLS.includes(src.activeTab)?src.activeTab:'dice';
  return {activeTab,width:clampDockWidth(src.width)};
}
function loadDockPrefs(){
  try{
    if(typeof localStorage==='undefined') return normalizeDockPrefs({});
    const raw=localStorage.getItem(STUDIO_DOCK_KEY);
    return normalizeDockPrefs(raw?JSON.parse(raw):{});
  }catch(_){
    return normalizeDockPrefs({});
  }
}
export const DOCK={open:false,...loadDockPrefs()};
export function saveDockPrefs(){
  try{
    if(typeof localStorage==='undefined') return;
    safeStorageSet(STUDIO_DOCK_KEY,JSON.stringify({activeTab:DOCK.activeTab,width:clampDockWidth(DOCK.width)}));
  }catch(e){warnCatch('Dock-Einstellungen',e);}
}
export const isDockTool=k=>DOCK_TOOLS.includes(k);
export function isToolDockedInStudio(k){
  if(UI.mapOpen||!isDockTool(k)) return false;
  const st=getWinState(k);
  if(!st||!st.open) return false;
  return Boolean(isMobileLayout()||!st.floating);
}
export const diceLogs=[];
export function clearDiceLogs(){ diceLogs.length=0; }
let toastTimer=null;
export const isMobileLayout=()=>window.matchMedia('(max-width: 767px), ((max-height: 540px) and (pointer: coarse))').matches;
export const CTX_MENU={open:false,id:0,key:'',anchorEl:null,opts:null,callbacks:[],cleanupSwipe:null};
export const DUEL={damageOffers:[],statusOffers:[]};
export const COMBAT={active:false,collapsed:false,hitOk:false,blockPrompt:false,blockPromptReason:'',isCrit:false,eg:0,egMult:1,baseEg:0,isBlocked:false,blockItemRed:false,blockShieldId:'',blockShieldName:'',weaponId:null,shieldId:null,ammoId:null,powerKind:null,powerId:null,attrKey:'',attackerName:'',targetCharId:'',targetName:'',dmgType:'cut',dmgTypeReason:'',pool:'lp',zoneName:'',subZoneName:'',lastHzRoll:null,lastSubHzRoll:null,dmgMod:0,armorMod:0,posted:false,offerId:'',offerStatus:'',offerNote:'',directApplying:false,directAppliedNote:'',ammoSpent:false,hits:[],combinedPosted:false,combinedOfferId:'',combinedOfferStatus:'',combinedOfferNote:'',combinedDirectApplying:false,combinedDirectAppliedNote:''};
export function syncBodyScrollLock(){
  const vw=typeof window!=='undefined'?window.innerWidth:1280;
  const isNavLock=vw<1024&&Boolean(UI.mobileNavOpen||UI.campDrawerOpen);
  const isDockOverlayLock=vw<1280&&Boolean(DOCK.open&&!UI.mapOpen);
  document.body.style.overflow=(isNavLock||isDockOverlayLock||(isMobileLayout()&&Boolean(D.open||CN.open||LD.open||INI.open||FBW.open||DOCK.open||UI.modal||CTX_MENU.open)))?'hidden':'';
}
export function positionFloatingMenu(menuEl,anchorEl,opts={}){
  if(!menuEl) return;
  const vw=window.innerWidth, vh=window.innerHeight;
  const pad=Math.max(4,toInt(opts.pad,8));
  const gap=Math.max(0,toInt(opts.gap,6));
  menuEl.style.maxHeight='';
  menuEl.style.maxWidth=`${Math.max(160,vw-pad*2)}px`;
  const mr=menuEl.getBoundingClientRect();
  const mw=Math.min(mr.width||220,vw-pad*2);
  const mh=mr.height||200;
  let left=Math.round((vw-mw)/2), top=Math.round(Math.max(pad,(vh-mh)/2)), availH=Math.max(120,vh-pad*2);
  if(anchorEl&&anchorEl.isConnected){
    const ar=anchorEl.getBoundingClientRect();
    const preferRight=opts.align==='right';
    left=preferRight?(ar.right-mw):ar.left;
    if(left+mw>vw-pad){
      const altLeft=ar.right-mw;
      left=(altLeft>=pad)?altLeft:(vw-pad-mw);
    }
    if(left<pad) left=pad;
    const spaceBelow=vh-ar.bottom-gap-pad;
    const spaceAbove=ar.top-gap-pad;
    if(mh<=spaceBelow||spaceBelow>=spaceAbove){
      top=ar.bottom+gap;
      availH=Math.max(120,vh-top-pad);
    }else{
      availH=Math.max(120,spaceAbove);
      top=Math.max(pad,ar.top-gap-Math.min(mh,availH));
    }
  }
  menuEl.style.left=`${Math.round(left)}px`;
  menuEl.style.top=`${Math.round(top)}px`;
  menuEl.style.maxHeight=`${Math.round(Math.min(vh-pad*2,availH))}px`;
}
export function renderCtxMenuItemsHtml(items){
  const arr=Array.isArray(items)?items:[];
  return arr.map(item=>{
    if(!item) return '';
    if(item.sep||item.type==='sep') return '<div class="ctx-sep" role="separator"></div>';
    if(item.type==='label'||item.groupLabel) return `<div class="ctx-group-lbl">${esc(item.label||item.groupLabel)}</div>`;
    const cls=['ctx-item',item.active?'on':'',item.danger?'danger':'',item.cls||''].filter(Boolean).join(' ');
    const attrs=[];
    if(item.action) attrs.push(`data-action="${esc(item.action)}"`);
    if(item.keepOpen) attrs.push('data-ctx-keep-open="1"');
    if(item.tip) attrs.push(`data-tip="${esc(item.tip)}"`);
    if(item.disabled) attrs.push('disabled');
    if(item.active!==undefined) attrs.push(`aria-pressed="${item.active?'true':'false'}"`);
    if(item.dataset&&typeof item.dataset==='object'){
      Object.entries(item.dataset).forEach(([dk,dv])=>{
        if(dv===undefined||dv===null) return;
        const attrName=String(dk).replace(/[A-Z]/g,m=>'-'+m.toLowerCase());
        attrs.push(`data-${attrName}="${esc(dv)}"`);
      });
    }
    if(typeof item.onClick==='function'){
      const cbIdx=CTX_MENU.callbacks.length;
      CTX_MENU.callbacks.push(item.onClick);
      attrs.push(`data-ctx-cb="${cbIdx}"`);
    }
    const iconHtml=item.icon!==undefined&&item.icon!==''?`<span class="ctx-item-icon" aria-hidden="true">${item.iconHtml?item.icon:esc(item.icon)}</span>`:'';
    const subHtml=item.sub?`<span class="ctx-item-sub">${esc(item.sub)}</span>`:'';
    const badgeTxt=item.badge!==undefined&&item.badge!==''?String(item.badge):(item.active?'✓':'');
    const badgeHtml=badgeTxt?`<span class="ctx-item-badge">${esc(badgeTxt)}</span>`:'';
    if(item.href&&!item.disabled){
      return `<a href="${esc(item.href)}" role="menuitem" class="${cls}" ${attrs.join(' ')}><span class="ctx-item-main">${iconHtml}<span class="ctx-item-txt"><span class="ctx-item-lbl">${esc(item.label||'')}</span>${subHtml}</span></span>${badgeHtml}</a>`;
    }
    return `<button type="button" role="menuitem" class="${cls}" ${attrs.join(' ')}><span class="ctx-item-main">${iconHtml}<span class="ctx-item-txt"><span class="ctx-item-lbl">${esc(item.label||'')}</span>${subHtml}</span></span>${badgeHtml}</button>`;
  }).join('');
}
export function bindSwipeDownClose(panelEl, handleElOrSelector, onClose){
  if(!panelEl || typeof onClose!=='function') return ()=>{};
  const INTERACTIVE_SEL='button,a,input,select,textarea,label,[role="button"],[data-ctx-close],[contenteditable="true"]';
  const resolveHandles=()=>{
    if(!handleElOrSelector) return [panelEl];
    if(typeof handleElOrSelector==='string') return Array.from(panelEl.querySelectorAll(handleElOrSelector));
    if(Array.isArray(handleElOrSelector)) return handleElOrSelector.filter(Boolean);
    return [handleElOrSelector];
  };
  const handles=resolveHandles().filter(Boolean);
  if(!handles.length) return ()=>{};
  handles.forEach(h=>{if(h&&h.style) h.style.touchAction='none';});
  const backdropEl=panelEl.previousElementSibling?.classList?.contains('ctx-backdrop')?panelEl.previousElementSibling:null;
  let active=false, dragging=false, startX=0, startY=0, lastY=0, startTs=0, lastTs=0, velY=0, curDy=0, closed=false, animTimer=null;
  const resetPanel=(animate=true)=>{
    clearTimeout(animTimer);
    panelEl.style.transition=animate?'transform 200ms cubic-bezier(.22,1,.36,1)':'';
    panelEl.style.transform='';
    if(backdropEl){
      backdropEl.style.transition=animate?'opacity 180ms ease':'';
      backdropEl.style.opacity='';
    }
    if(animate){
      animTimer=setTimeout(()=>{
        if(panelEl.isConnected) panelEl.style.transition='';
        if(backdropEl&&backdropEl.isConnected) backdropEl.style.transition='';
      },210);
    }
  };
  const onTouchStart=e=>{
    if(closed||!e.touches||e.touches.length!==1) return;
    const target=e.target;
    if(target&&target.closest&&target.closest(INTERACTIVE_SEL)) return;
    const inHandle=handles.some(h=>h===target||(h.contains&&h.contains(target)));
    if(!inHandle) return;
    const t=e.touches[0];
    clearTimeout(animTimer);
    active=true; dragging=false;
    startX=t.clientX; startY=t.clientY; lastY=t.clientY;
    startTs=Date.now(); lastTs=startTs; velY=0; curDy=0;
    panelEl.style.transition='none';
    if(backdropEl) backdropEl.style.transition='none';
  };
  const onTouchMove=e=>{
    if(!active||closed||!e.touches||e.touches.length!==1) return;
    const t=e.touches[0];
    const dx=t.clientX-startX;
    const dy=t.clientY-startY;
    if(!dragging){
      if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>8){
        active=false;
        resetPanel(false);
        return;
      }
      if(dy<6) return;
      dragging=true;
    }
    if(e.cancelable) e.preventDefault();
    const now=Date.now();
    const dt=now-lastTs;
    if(dt>0) velY=(t.clientY-lastY)/dt;
    curDy=Math.max(0,dy);
    lastY=t.clientY;
    lastTs=now;
    panelEl.style.transform=`translateY(${Math.round(curDy)}px)`;
    if(backdropEl){
      const h=Math.max(120,panelEl.getBoundingClientRect().height||300);
      backdropEl.style.opacity=String(Math.max(0.15,1-(curDy/h)*0.75));
    }
  };
  const onTouchEnd=()=>{
    if(!active) return;
    active=false;
    if(!dragging){
      panelEl.style.transition='';
      if(backdropEl) backdropEl.style.transition='';
      return;
    }
    dragging=false;
    const panelHeight=panelEl.getBoundingClientRect().height||window.innerHeight||300;
    const threshold=Math.min(72,Math.max(44,Math.round(panelHeight*0.2)));
    const elapsed=Math.max(1,(lastTs||Date.now())-startTs);
    const avgVel=curDy/elapsed;
    const fastFlick=curDy>=24&&(velY>=0.45||(avgVel>=0.5&&velY>=0));
    if(curDy>=threshold||fastFlick){
      closed=true;
      panelEl.style.transition='transform 160ms ease-out';
      panelEl.style.transform=`translateY(${Math.ceil(panelHeight)}px)`;
      if(backdropEl){
        backdropEl.style.transition='opacity 150ms ease-out';
        backdropEl.style.opacity='0';
      }
      animTimer=setTimeout(()=>{try{onClose();}catch(err){console.error(err);}},150);
    }else{
      resetPanel(true);
    }
  };
  const onTouchCancel=()=>{
    if(!active) return;
    active=false; dragging=false;
    resetPanel(true);
  };
  panelEl.addEventListener('touchstart',onTouchStart,{passive:true});
  panelEl.addEventListener('touchmove',onTouchMove,{passive:false});
  panelEl.addEventListener('touchend',onTouchEnd,{passive:true});
  panelEl.addEventListener('touchcancel',onTouchCancel,{passive:true});
  return ()=>{
    clearTimeout(animTimer);
    panelEl.removeEventListener('touchstart',onTouchStart);
    panelEl.removeEventListener('touchmove',onTouchMove);
    panelEl.removeEventListener('touchend',onTouchEnd);
    panelEl.removeEventListener('touchcancel',onTouchCancel);
  };
}
export function closeCtxMenu(opts={}){
  const mount=$('ctxMenuMount');
  if(!CTX_MENU.open&&(!mount||!mount.childElementCount)) return false;
  const prevAnchor=CTX_MENU.anchorEl;
  const onClose=CTX_MENU.opts?.onClose;
  if(typeof CTX_MENU.cleanupSwipe==='function'){
    try{CTX_MENU.cleanupSwipe();}catch(_){}
  }
  CTX_MENU.cleanupSwipe=null;
  CTX_MENU.open=false;
  CTX_MENU.key='';
  CTX_MENU.anchorEl=null;
  CTX_MENU.opts=null;
  CTX_MENU.callbacks=[];
  if(mount) mount.innerHTML='';
  if(prevAnchor&&prevAnchor.isConnected) prevAnchor.setAttribute('aria-expanded','false');
  syncBodyScrollLock();
  hooks.hideTooltip?.();
  if(!opts.silent&&typeof onClose==='function'){
    try{onClose();}catch(err){console.error(err);}
  }
  return true;
}
export function openCtxMenu(opts={}){
  const key=String(opts.key||'');
  const prevWinX=window.scrollX, prevWinY=window.scrollY;
  const sameMenuReopen=Boolean(key&&CTX_MENU.open&&CTX_MENU.key===key&&opts.forceOpen);
  let prevBodyTop=0, prevNearBottom=false;
  if(sameMenuReopen){
    const prevBody=document.querySelector('#ctxMenuPanel .ctx-body');
    if(prevBody){
      prevBodyTop=prevBody.scrollTop;
      prevNearBottom=(prevBody.scrollHeight - prevBody.clientHeight - prevBody.scrollTop) <= 24;
    }
  }
  if(key&&CTX_MENU.open&&CTX_MENU.key===key&&!opts.forceOpen){
    closeCtxMenu();
    return false;
  }
  if(CTX_MENU.open) closeCtxMenu({silent:true});
  closePwDropdown();
  const mount=$('ctxMenuMount');
  if(!mount) return false;
  const id=++CTX_MENU.id;
  const sheet=isMobileLayout();
  CTX_MENU.open=true;
  CTX_MENU.key=key;
  CTX_MENU.anchorEl=opts.anchorEl||null;
  CTX_MENU.opts=opts;
  CTX_MENU.callbacks=[];
  const bodyHtml=typeof opts.html==='string'?opts.html:renderCtxMenuItemsHtml(opts.items||[]);
  const titleTxt=String(opts.title||'').trim();
  if(sheet){
    mount.innerHTML=`<div class="ctx-backdrop fixed inset-0 z-[79]" data-ctx-backdrop="1"></div><div id="ctxMenuPanel" class="ctx-menu ctx-sheet fixed inset-x-0 bottom-0 z-[80]" role="menu" data-ctx-id="${id}" data-ctx-mode="sheet"><div class="ctx-sheet-handle" aria-hidden="true"></div><div class="ctx-hdr"><span class="ctx-hdr-title">${esc(titleTxt||'Aktionen')}</span><button type="button" data-ctx-close="1" aria-label="Menü schließen" class="btn btn-ghost w-8 h-8 p-0 shrink-0">${icon('close','w-3.5 h-3.5')}</button></div><div class="ctx-body max-h-[75dvh] overflow-y-auto">${bodyHtml}</div></div>`;
    const panel=$('ctxMenuPanel');
    if(panel) CTX_MENU.cleanupSwipe=bindSwipeDownClose(panel,'.ctx-sheet-handle, .ctx-hdr',()=>closeCtxMenu());
  }else{
    const minWStyle=opts.minWidth?` style="min-width:${Math.max(140,toInt(opts.minWidth,210))}px"`:'';
    const hdrHtml=titleTxt?`<div class="ctx-hdr"><span class="ctx-hdr-title">${esc(titleTxt)}</span>${opts.showClose?`<button type="button" data-ctx-close="1" aria-label="Menü schließen" class="btn btn-ghost w-6 h-6 p-0 shrink-0">${icon('close','w-3.5 h-3.5')}</button>`:''}</div>`:'';
    mount.innerHTML=`<div id="ctxMenuPanel" class="ctx-menu ctx-popover fixed z-[80]" role="menu" data-ctx-id="${id}" data-ctx-mode="popover"${minWStyle}>${hdrHtml}<div class="ctx-body">${bodyHtml}</div></div>`;
    const panel=$('ctxMenuPanel');
    if(panel) positionFloatingMenu(panel,opts.anchorEl||null,opts);
  }
  if(sameMenuReopen){
    const nextBody=document.querySelector('#ctxMenuPanel .ctx-body');
    if(nextBody){
      nextBody.scrollTop=prevNearBottom?nextBody.scrollHeight:prevBodyTop;
    }
  }
  if(opts.anchorEl&&opts.anchorEl.isConnected) opts.anchorEl.setAttribute('aria-expanded','true');
  hooks.hideTooltip?.();
  syncBodyScrollLock();
  if(window.scrollY!==prevWinY||window.scrollX!==prevWinX) window.scrollTo(prevWinX,prevWinY);
  return true;
}
export function closePwDropdown(){
  if(!UI.openPwMenu&&!document.querySelector('.pw-dd-menu')) return false;
  UI.openPwMenu='';
  document.querySelectorAll('.pw-dd-menu').forEach(m=>m.remove());
  document.querySelectorAll('[data-action="toggle-pw-dd"][aria-expanded="true"]').forEach(b=>{b.setAttribute('aria-expanded','false');b.classList.remove('bdr-acc');});
  document.querySelectorAll('.card,.subcard').forEach(c=>{if(c.classList.contains('z-[25]'))c.classList.remove('z-[25]','!overflow-visible','relative');});
  hooks.hideTooltip?.();
  return true;
}
export function positionPwDropdown(menuEl){
  if(!menuEl||!menuEl.isConnected) return;
  const wrap=menuEl.closest('.pw-dd-wrap')||menuEl.parentElement;
  if(!wrap) return;
  const vw=window.innerWidth, vh=window.innerHeight, pad=12, gap=4;
  const maxW=Math.max(160,vw-pad*2);
  menuEl.style.left='';
  menuEl.style.right='';
  menuEl.style.top='';
  menuEl.style.bottom='';
  menuEl.style.maxHeight='';
  menuEl.style.minWidth='';
  menuEl.style.maxWidth=`${maxW}px`;
  const wr=wrap.getBoundingClientRect();
  const mr=menuEl.getBoundingClientRect();
  if(mr.left<pad||mr.right>vw-pad){
    const mw=Math.min(Math.max(mr.width||190,wr.width||0),maxW);
    menuEl.style.minWidth=`${Math.round(mw)}px`;
    let targetLeft=mr.left;
    if(targetLeft+mw>vw-pad) targetLeft=vw-pad-mw;
    if(targetLeft<pad) targetLeft=pad;
    menuEl.style.left=`${Math.round(targetLeft-wr.left)}px`;
    menuEl.style.right='auto';
  }
  const spaceBelow=vh-wr.bottom-gap-pad;
  const spaceAbove=wr.top-gap-pad;
  const natH=menuEl.scrollHeight||mr.height||160;
  if(natH>spaceBelow&&spaceAbove>spaceBelow){
    menuEl.style.top='auto';
    menuEl.style.bottom=`calc(100% + ${gap}px)`;
    menuEl.style.maxHeight=`${Math.max(120,Math.floor(Math.min(vh*0.65,spaceAbove)))}px`;
  }else{
    menuEl.style.top=`calc(100% + ${gap}px)`;
    menuEl.style.bottom='auto';
    menuEl.style.maxHeight=`${Math.max(120,Math.floor(Math.min(vh*0.65,Math.max(120,spaceBelow))))}px`;
  }
}
export function repositionOpenPwMenus(){
  if(!UI.openPwMenu) return;
  document.querySelectorAll('.pw-dd-menu').forEach(m=>positionPwDropdown(m));
}
let WIN_PREFS_CACHE={};
export const getWinState=k=>k==='cnotes'?CN:k==='livedice'?LD:k==='ini'?INI:k==='fbadmin'?FBW:D;
export function loadAllWinPrefs(){
  try{
    const raw=localStorage.getItem(WIN_PREFS_KEY);
    if(!raw) return {};
    const parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object') return {};
    const out={};
    WIN_KEYS.forEach(k=>{
      const p=parsed[k];
      if(!p||typeof p!=='object') return;
      const w=Number.isFinite(Number(p.w))?Math.max(0,Math.round(Number(p.w))):0;
      const h=Number.isFinite(Number(p.h))?Math.max(0,Math.round(Number(p.h))):0;
      const x=(p.x!==null&&p.x!==undefined&&p.x!==''&&Number.isFinite(Number(p.x)))?Math.round(Number(p.x)):null;
      const y=(p.y!==null&&p.y!==undefined&&p.y!==''&&Number.isFinite(Number(p.y)))?Math.round(Number(p.y)):null;
      const floating=Boolean(p.floating);
      const compact=Boolean(p.compact);
      out[k]={w,h,x,y,floating,compact};
    });
    return out;
  }catch(e){return {};}
}
export function writeAllWinPrefs(map){
  WIN_PREFS_CACHE=map&&typeof map==='object'?{...map}:{};
  try{
    if(!Object.keys(WIN_PREFS_CACHE).length) localStorage.removeItem(WIN_PREFS_KEY);
    else safeStorageSet(WIN_PREFS_KEY,JSON.stringify(WIN_PREFS_CACHE));
  }catch(e){warnCatch('Fensterpositionen',e);}
}
export function hydrateWinPrefs(){
  WIN_PREFS_CACHE=loadAllWinPrefs();
  WIN_KEYS.forEach(k=>{
    const p=WIN_PREFS_CACHE[k];
    if(!p) return;
    const st=getWinState(k);
    if(!st) return;
    st.w=p.w; st.h=p.h; st.x=p.x; st.y=p.y; st.floating=Boolean(p.floating);
    if(k==='ini'&&'compact' in st) st.compact=Boolean(p.compact);
    if(st.floating) st.docked=false;
  });
}
export function saveWinPref(k){
  if(!WIN_KEYS.includes(k)||isMobileLayout()) return;
  const st=getWinState(k);
  if(!st) return;
  const all=loadAllWinPrefs();
  all[k]={
    w:st.w>0?Math.round(st.w):0,
    h:st.h>0?Math.round(st.h):0,
    x:(st.x!==null&&st.x!==undefined&&Number.isFinite(Number(st.x)))?Math.round(Number(st.x)):null,
    y:(st.y!==null&&st.y!==undefined&&Number.isFinite(Number(st.y)))?Math.round(Number(st.y)):null,
    floating:Boolean(st.floating),
    ...(k==='ini'?{compact:Boolean(st.compact)}:{})
  };
  writeAllWinPrefs(all);
}
export function clearWinPref(k){
  if(!WIN_KEYS.includes(k)) return;
  const all=loadAllWinPrefs();
  delete all[k];
  writeAllWinPrefs(all);
}
export const hasSavedWinPref=k=>Boolean(WIN_PREFS_CACHE&&WIN_PREFS_CACHE[k]);
const WIN_MOUNT_ID_BY_KEY={dice:'diceMount',livedice:'liveDiceMount',cnotes:'notesMount',ini:'iniMount',fbadmin:'fbAdminMount'};
const WIN_WAS_OPEN={};
export function bringWinToFront(k){
  const list=WIN_KEYS.map(key=>({key,st:getWinState(key)})).filter(x=>x.st);
  const others=list.filter(x=>x.key!==k).sort((a,b)=>(toInt(a.st.z,50)-toInt(b.st.z,50)));
  let z=50;
  others.forEach(x=>{x.st.z=z++;});
  const target=getWinState(k);
  if(target) target.z=z;
  WIN_KEYS.forEach(key=>{
    const st=getWinState(key);
    const m=$(WIN_MOUNT_ID_BY_KEY[key]);
    if(st&&st.open&&m&&!m.classList.contains('hidden')&&(m.classList.contains('win-mobile-frame')||m.classList.contains('fixed'))){
      m.style.zIndex=String(Math.max(50,Math.min(58,toInt(st.z,50))));
    }
  });
  return target?target.z:50;
}
const WIN_ANIM={};
export function cancelWinAnim(k){
  const anim=WIN_ANIM[k];
  if(!anim) return;
  delete WIN_ANIM[k];
  try{anim.cancel();}catch(_){}
}
export function animateWinTransition(k,mount,fromRect,opts={}){
  if(!mount||!fromRect||!fromRect.width||!fromRect.height) return;
  if(typeof mount.animate!=='function') return;
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  const toRect=mount.getBoundingClientRect();
  if(!toRect.width||!toRect.height) return;
  if(Math.abs(toRect.left-fromRect.left)<1&&Math.abs(toRect.top-fromRect.top)<1&&Math.abs(toRect.width-fromRect.width)<1&&Math.abs(toRect.height-fromRect.height)<1) return;
  cancelWinAnim(k);
  const st=getWinState(k);
  const finalClassName=mount.className;
  const finalCssText=mount.style.cssText;
  const startVw=window.innerWidth, startVh=window.innerHeight;
  const z=Math.max(50,Math.min(58,toInt(st?.z,50)));
  let ghost=null;
  if(!mount.classList.contains('fixed')&&mount.parentNode){
    ghost=document.createElement('div');
    ghost.setAttribute('aria-hidden','true');
    ghost.className='shrink-0 pointer-events-none';
    ghost.style.cssText=`width:${Math.round(toRect.width)}px;height:${Math.round(toRect.height)}px;opacity:0`;
    mount.parentNode.insertBefore(ghost,mount);
  }
  let finished=false, timer=null, wa=null;
  const cleanup=restoreFinal=>{
    if(finished) return;
    finished=true;
    if(timer){clearTimeout(timer);timer=null;}
    if(wa){
      try{wa.onfinish=null;wa.oncancel=null;wa.cancel();}catch(_){}
      wa=null;
    }
    if(ghost&&ghost.parentNode) ghost.parentNode.removeChild(ghost);
    ghost=null;
    mount.classList.remove('win-animating');
    if(WIN_ANIM[k]&&WIN_ANIM[k].cleanup===cleanup) delete WIN_ANIM[k];
    if(restoreFinal&&st&&st.open&&mount.isConnected){
      if(window.innerWidth!==startVw||window.innerHeight!==startVh||isMobileLayout()){
        opts.onViewportChanged?.();
      }else{
        mount.className=finalClassName;
        mount.style.cssText=finalCssText;
        if(mount.classList.contains('fixed')||mount.classList.contains('win-mobile-frame')){
          mount.style.zIndex=String(Math.max(50,Math.min(58,toInt(st.z,50))));
        }
      }
    }
  };
  WIN_ANIM[k]={cancel:()=>cleanup(false),cleanup};
  mount.classList.add('win-animating');
  mount.style.cssText=`position:fixed!important;left:${toRect.left}px;top:${toRect.top}px;width:${toRect.width}px;height:${toRect.height}px;max-width:none;max-height:none;right:auto;bottom:auto;margin:0;z-index:${z}`;
  try{
    wa=mount.animate([
      {left:`${fromRect.left}px`,top:`${fromRect.top}px`,width:`${fromRect.width}px`,height:`${fromRect.height}px`},
      {left:`${toRect.left}px`,top:`${toRect.top}px`,width:`${toRect.width}px`,height:`${toRect.height}px`}
    ],{
      duration:260,
      easing:'cubic-bezier(0.22, 1, 0.36, 1)'
    });
    wa.onfinish=()=>cleanup(true);
    wa.oncancel=()=>cleanup(false);
    timer=setTimeout(()=>cleanup(true),900);
  }catch(_){
    cleanup(true);
  }
}
export function isWinOccluded(k){
  const st=getWinState(k);
  if(!st||!st.open) return false;
  if(isToolDockedInStudio(k)) return false;
  const mob=isMobileLayout();
  const isOverlay=w=>Boolean(w&&w.open&&(mob||UI.mapOpen||w.floating||w.maximized||w===FBW));
  if(!isOverlay(st)) return false;
  const myZ=toInt(st.z,50);
  return WIN_KEYS.some(otherKey=>{
    if(otherKey===k) return false;
    const o=getWinState(otherKey);
    if(!isOverlay(o)) return false;
    return toInt(o.z,50)>=myZ;
  });
}
function ensureMountOutOfDock(mount,bd){
  if(!mount||mount.parentElement?.id!=='studioDockBody') return;
  const host=UI.mapOpen?document.body:($('floatWinHost')||document.body);
  if(bd&&bd.parentElement!==host) host.appendChild(bd);
  host.appendChild(mount);
}
export function applyWinFrame(k,mount,bd,defWClass){
  if(!mount) return;
  cancelWinAnim(k);
  const st=getWinState(k);
  if(!st.open){
    WIN_WAS_OPEN[k]=false;
    mount.className='hidden';
    mount.style.cssText='';
    if(bd) bd.classList.add('hidden');
    ensureMountOutOfDock(mount,bd);
    if(isDockTool(k)) hooks.syncDockOnToolClose?.(k);
    syncBodyScrollLock();
    return;
  }
  if(!WIN_WAS_OPEN[k]){WIN_WAS_OPEN[k]=true;bringWinToFront(k);}
  const clampedZ=Math.max(50,Math.min(58,toInt(st.z,50)));
  // Fall A: Docked im rechten Studio-Dock
  if(!UI.mapOpen&&isDockTool(k)&&(isMobileLayout()||!st.floating)){
    st.maximized=false;
    st.docked=false;
    hooks.syncDockOnToolOpen?.(k,mount,bd);
    syncBodyScrollLock();
    return;
  }
  // Fall B: Schwebendes Studio-Fenster / Mobile-Frame
  ensureMountOutOfDock(mount,bd);
  if(isMobileLayout()){
    if(bd) bd.classList.add('hidden');
    mount.className='win-mobile-frame';
    mount.style.cssText=`z-index:${clampedZ}`;
    hooks.renderStudioDock?.();
    syncBodyScrollLock();
    return;
  }
  const vw=window.innerWidth, vh=window.innerHeight;
  const defCfg=WIN_DEFAULTS[k]||WIN_DEFAULTS.dice;
  if(st.maximized){
    const pad=12;
    const maxW=Math.max(240,vw-pad*2);
    const maxH=Math.max(120,vh-pad*2);
    if(bd) bd.classList.add('hidden');
    mount.className=`fixed z-50 overflow-hidden flex flex-col rounded-xl win-maximized st-float-win${k==='ini'?' ini-floating-overlay':''}`;
    mount.style.cssText=`position:fixed!important;left:${pad}px;top:${pad}px;width:${maxW}px;max-width:${maxW}px;height:${maxH}px;max-height:${maxH}px;z-index:${clampedZ};margin:0;right:auto;bottom:auto`;
    hooks.renderStudioDock?.();
    syncBodyScrollLock();
    return;
  }
  if(bd) bd.classList.add('hidden');
  const pad=12;
  const maxW=Math.max(240,vw-pad*2);
  const maxH=Math.max(120,vh-pad*2);
  const isIniCompact=Boolean(k==='ini'&&st.compact);
  const isIniCollapsed=Boolean(k==='ini'&&st.collapsed);
  const minW=Math.min(isIniCompact?260:320,maxW);
  const minH=Math.min(isIniCollapsed?56:(isIniCompact?200:280),maxH);
  const defFloatW=Math.min(isIniCompact?340:defCfg.w,Math.max(minW,vw-48));
  const customW=(st.w>=(isIniCompact?240:280))?st.w:0;
  const w=Math.max(minW,Math.min(maxW,isIniCompact&&!customW?defFloatW:(customW||defFloatW)));
  const defFloatH=isIniCompact?Math.min(460,Math.max(minH,vh-120)):Math.min(720,Math.max(minH,vh-80));
  const h=Math.max(minH,Math.min(maxH,st.h>0?st.h:defFloatH));
  const maxX=Math.max(pad,vw-w-pad);
  const maxY=Math.max(pad,vh-(isIniCollapsed?64:h)-pad);
  const defX=k==='fbadmin'?Math.max(pad,Math.round((vw-w)/2)):Math.max(pad,vw-w-64);
  const x=st.x!==null?Math.max(pad,Math.min(maxX,st.x)):defX;
  const y=st.y!==null?Math.max(pad,Math.min(maxY,st.y)):Math.max(pad,Math.min(maxY,68));
  const availH=Math.max(minH,Math.min(maxH,vh-y-pad));
  const effH=Math.min(h,availH);
  mount.className=`fixed z-50 overflow-hidden flex flex-col rounded-xl st-float-win${k==='ini'?' ini-floating-overlay':''}`;
  if(isIniCollapsed){
    mount.style.cssText=`position:fixed!important;left:${x}px;top:${y}px;width:${w}px;max-width:${maxW}px;height:auto;max-height:${availH}px;z-index:${clampedZ};margin:0;right:auto;bottom:auto`;
  }else{
    mount.style.cssText=`position:fixed!important;left:${x}px;top:${y}px;width:${w}px;max-width:${maxW}px;height:${effH}px;max-height:${availH}px;z-index:${clampedZ};margin:0;right:auto;bottom:auto`;
  }
  hooks.renderStudioDock?.();
  syncBodyScrollLock();
}
export function renderWinCtrlBtns(k){
  if(isMobileLayout()||isToolDockedInStudio(k)) return '';
  const st=getWinState(k), hasCustom=Boolean(st.w||st.h||st.x!==null||st.y!==null||st.maximized||hasSavedWinPref(k));
  const redockBtn=(isDockTool(k)&&!UI.mapOpen)
    ?`<button type="button" data-action="dock-redock" data-win="${k}" aria-label="Im Studio-Dock andocken" data-tip="Im rechten Studio-Dock andocken" class="st-win-btn">${icon('dockRight','w-3.5 h-3.5')}</button>`
    :'';
  const maxBtn=`<button type="button" data-action="win-maximize" data-win="${k}" aria-label="${st.maximized?'Fenster wiederherstellen':'Fenster maximieren'}" data-tip="${st.maximized?'Wiederherstellen':'Maximieren'}" class="st-win-btn">${icon(st.maximized?'minimize':'maximize','w-3.5 h-3.5')}</button>`;
  const resetBtn=hasCustom
    ?`<button type="button" data-action="win-reset" data-win="${k}" aria-label="Fenstergröße und Position zurücksetzen" data-tip="Größe &amp; Position zurücksetzen" class="st-win-btn">${icon('rotateCcw','w-3.5 h-3.5')}</button>`
    :'';
  return redockBtn+maxBtn+resetBtn;
}
export function renderWinResizeHandles(k){
  const st=getWinState(k);
  if(st?.maximized||isMobileLayout()||isToolDockedInStudio(k)) return '';
  return `<div data-win-resize-w="${k}" title="Breite ziehen" class="win-resize-w"></div><div data-win-resize="${k}" title="Größe ziehen" class="win-resize-h" aria-hidden="true"></div>`;
}
export const savedEffRanges={}, savedPwRanges={}, lastPwFieldById={};
let modalSwipeCleanup=null;
export function setModalSwipeCleanup(fn){ modalSwipeCleanup=fn; }
export function cleanupModalSwipe(){if(typeof modalSwipeCleanup==='function'){try{modalSwipeCleanup();}catch(_){}}modalSwipeCleanup=null;}
export const loadPwMode=()=>{try{return localStorage.getItem(PW_MODE_KEY)==='edit'?'edit':'view';}catch(e){return 'view';}};
export const loadPwReadWidth=()=>{try{const v=String(localStorage.getItem(PW_READ_WIDTH_KEY)||'').trim();return PW_READ_WIDTH_PRESETS.some(p=>p.k===v)?v:'normal';}catch(e){return 'normal';}};
export function applyPwReadWidthCss(key=UI?.pwReadWidth||'normal'){
  const p=PW_READ_WIDTH_PRESETS.find(x=>x.k===key)||PW_READ_WIDTH_PRESETS[1];
  try{document.documentElement.style.setProperty('--pw-view-max-w',p.css);}catch(_){}
}
export const pwQuickKey=(kind,id)=>`${kind==='augment'?'augment':'power'}:${id}`;
export let UI={inLobby:true,inHome:false,sheetLoaded:false,mapOpen:false,modal:null,restAssist:null,woundDraft:{open:false,kind:'wound',severity:'light',dmgType:'',location:'',source:'',note:''},woundEditId:null,profileUser:'',adminReturnModal:'',authMode:'login',authRememberMe:true,mfaPendingUser:'',mfaUseBackup:false,mfaTrustDevice:true,confirmReset2faUser:'',totpUi:{step:'idle',busy:false,error:'',secret:'',otpauthUri:'',backupCodes:[],backupSavedAck:false,backupDownloaded:false,fromRegen:false},adminResetPwResult:null,adminSecurityError:'',adminSecurityBusy:false,adminBackupBusy:false,adminBackupInfo:'',adminBackupError:'',adminRecoveryBusy:false,adminRecoveryScanned:false,adminRecoveryOrphans:[],adminRecoveryNames:{},adminRecoveryMismatchedChars:0,adminRecoveryMismatchedEnemies:0,adminRecoveryEmptyGm:false,adminRecoveryInfo:'',adminRecoveryError:'',adminSnapshotsBusy:false,adminSnapshotsLoaded:false,adminSnapshots:[],adminSnapshotsMax:10,adminConfirmRestoreSnapId:'',adminSnapshotsInfo:'',adminSnapshotsError:'',forcePwError:'',recoveryError:'',recoveryWarning:'',adminIconTargetKey:'',confirmResetAllIcons:false,mobileHdrOpen:false,mobileLobbyMenuOpen:false,sidebarCollapsed:(()=>{try{return localStorage.getItem('scherbensturm_sidebar_collapsed')==='1';}catch{return false;}})(),mobileNavOpen:false,layoutEditMode:false,lobbyTab:'chars',lobbyViewMode:(()=>{try{return localStorage.getItem('scherbensturm_lobby_view_mode')==='table'?'table':'cards';}catch{return 'cards';}})(),campDrawerOpen:false,npcSubScope:'camp',editEnemyStance:'',infoTab:'crashcourse',notifsTab:'inbox',glossSearch:'',glossCat:'all',listType:'art',ammoModalWeaponId:'',arZoneDrafts:{},arSubZonesOpen:{},hzSubExp:{},skSort:{col:'',asc:true},editSkNameId:null,skMobExp:{},invEditExp:{},invBagFilter:'all',invTypeFilter:'all',invSearch:'',invInspectId:'',invBagMgrOpen:false,eqCardEdit:new Set(),imgTargetKind:'',imgTargetId:'',imgZoomOpen:false,imgReturnModal:'',confirmNew:false,confirmLog:false,confirmDelId:null,confirmDelFormId:null,confirmDelSecId:null,confirmDelSecPowersId:null,confirmSecPullId:null,confirmDelSkId:null,confirmDelSkSecId:null,confirmSkSecPullId:null,confirmDelInvSecId:null,confirmDelExSecId:null,confirmResetTabLayout:'',confirmHzStep:1,openPwMenu:'',dupPwWarn:null,pwMode:loadPwMode(),pwReadWidth:loadPwReadWidth(),pwShowAllForms:false,pwQuickEditIds:new Set(),pwFilterOpen:false,pwFilterMode:'or',pwFilterTypes:[],pwFilterIncludeLinkedAugs:true,pwFilterArts:[],pwFilterActionSubs:[],pwFilterTags:[],pwFilterTiers:[],confirmDelEqKey:'',tab1:{attrs:null,size:true,attrPairs:{},sec:null,status:null,prep:null,insp:null,res:null,thresholds:null,move:null,hz:null,quick:null},prepDraftKind:'attr',prepDraftAttr:'PR',prepDraftSkillId:'',prepDraftAction:'',prepDraftActionPowerId:'',prepDraftN:1,tab5:{equipNotes:null,bioSec:false,bioGallery:null,bioFields:{}},statusIniPromptKey:'',statusExtOpen:false,lastRollHtml:'',lastRollPassion:null,lastBlockBaseHtml:'',lastBlockFollowRes:null,lastSecretRollId:'',secretRollsCollapsed:false,colTarget:'cres',colMode:'text',colPwKind:'power',colPwId:'',colDraft:'#c084fc',attrGroupSel:'ST_KO',palBuilderOpen:false,palDraft:{name:'',isLt:false,bg:'#020617',acc:'#0ea5e9',acc2:'#6366f1',txt:'#f1f5f9',mut:'#94a3b8',btnTxt:'#ffffff'}};
applyPwReadWidthCss(UI.pwReadWidth);
export function setPwReadWidth(key){
  const p=PW_READ_WIDTH_PRESETS.find(x=>x.k===key)||PW_READ_WIDTH_PRESETS[1];
  UI.pwReadWidth=p.k;
  applyPwReadWidthCss(p.k);
  safeStorageSet(PW_READ_WIDTH_KEY,p.k);
  hooks.renderMain?.();
}
export function setPwMode(mode, { skipRender = false } = {}){
  const prev=UI.pwMode==='edit'?'edit':'view';
  const m=mode==='edit'?'edit':'view';
  UI.pwMode=m;
  if(UI.pwQuickEditIds instanceof Set) UI.pwQuickEditIds.clear();
  else UI.pwQuickEditIds=new Set();
  safeStorageSet(PW_MODE_KEY,m);
  closePwDropdown();
  closeCtxMenu();
  hooks.onPwMode?.(prev, m);
  if(!skipRender) hooks.renderMain?.();
}
export const LIVE_TAB_ID=uid();
export let PATCHNOTES = { loaded:false, loading:false, saving:false, error:'', entries:[], lastLoadedTs:'', editingId:null, draft:null, confirmDelId:null, sortOrder:'desc', collapsedIds:{}, boxState:{} };
export let FEEDBACK = { loaded:false, loading:false, saving:false, error:'', lastLoadedTs:'', folders: clone(DEF_FB_FOLDERS), items:[], backlog:[], activeTab:'write', activeFolderId:'all', sortBy:'newest', selectedId:'', selectedExportIds:[], backlogUser:'all', draftTitle:'', draftHtml:'', replyDrafts:{}, confirmDelId:null, confirmDelFolderId:null, newFolderName:'' };
export function normalizeCampaigns(rawCamps){
  const list=Array.isArray(rawCamps)?rawCamps.filter(c=>c&&typeof c==='object'&&String(c.id||'').trim()).map(c=>{
    const id=String(c.id).trim();
    const rawName=c.name!==undefined&&c.name!==null?String(c.name).trim():'';
    const hasName=rawName!==''&&!(id==='default'&&rawName==='Hauptkampagne');
    return {
      id,
      name:hasName?rawName:(id==='default'?'Ohne Kampagne / Allgemein':'Kampagne'),
      allowedUsers:Array.isArray(c.allowedUsers)?[...new Set(c.allowedUsers.map(u=>String(u||'').trim()).filter(Boolean))]:[],
      gmUsers: id==='default'?[]:(Array.isArray(c.gmUsers)?[...new Set(c.gmUsers.map(u=>String(u||'').trim()).filter(Boolean))]:[]),
      img: String(c.img||''),
      color: isHex(c.color)?c.color:'',
      bgColor: isHex(c.bgColor)?c.bgColor:'',
      archived: id==='default'?false:Boolean(c.archived),
      archivedAt: id==='default'?'':String(c.archivedAt||''),
      archivedAtMs: id==='default'?0:Math.max(0,toInt(c.archivedAtMs,0))
    };
  }):[];
  if(!list.length){
    list.push({id:'default',name:'Ohne Kampagne / Allgemein',allowedUsers:[],gmUsers:[],img:'',color:'',bgColor:'',archived:false,archivedAt:'',archivedAtMs:0});
  }else if(!list.some(c=>c.id==='default')){
    list.unshift({id:'default',name:'Ohne Kampagne / Allgemein',allowedUsers:[],gmUsers:[],img:'',color:'',bgColor:'',archived:false,archivedAt:'',archivedAtMs:0});
  }
  return list;
}
let themeSyncTimer=null, themeSyncPending=false, lastThemeBgWarnMs=0;

function expandHex6(raw, fb = '#ffffff'){
  const s=String(raw||'').trim();
  if(/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if(/^#[0-9a-fA-F]{3}$/.test(s)) return ('#'+s[1]+s[1]+s[2]+s[2]+s[3]+s[3]).toLowerCase();
  return fb;
}
export function makeLegacyCustomPaletteEntry(legKey, isDark = true){
  const key=String(legKey||'').trim();
  const leg=LEGACY_PALETTES[key];
  if(!leg) return null;
  const variant=isDark?leg[3]:leg[4];
  const [isLt,bg,acc,acc2,txt,mut,btnTxt]=variant;
  const lt=Boolean(isLt);
  const modeTag=lt?'lt':'dk';
  return {
    id:`legacy_${key}_${modeTag}`,
    name:`${leg[0]} (Bisherig${lt?' · Hell':''})`,
    isLt:lt,
    bg:expandHex6(bg,lt?'#f5f1e6':'#111827'),
    acc:expandHex6(acc,'#d89c4a'),
    acc2:expandHex6(acc2,'#6d96bf'),
    txt:expandHex6(txt,lt?'#161f30':'#f3eee3'),
    mut:expandHex6(mut,lt?'#4c576b':'#a9b0bc'),
    btnTxt:expandHex6(btnTxt,'#ffffff')
  };
}
export function migrateLegacyPaletteSlot(rawSlot, isDark, customPalsMap, { allowDefaultAzMigration = true } = {}){
  if(!rawSlot||typeof rawSlot!=='object') return rawSlot;
  const palId=String(rawSlot.palette||'').trim();
  if(!palId||!LEGACY_PALETTES[palId]) return rawSlot;
  if(rawSlot.customColors&&isHex(rawSlot.customColors.bg)){
    return {...rawSlot,palette:DEFAULT_PALETTE_ID};
  }
  if(!allowDefaultAzMigration&&palId==='azur'){
    return {...rawSlot,palette:DEFAULT_PALETTE_ID};
  }
  const entry=makeLegacyCustomPaletteEntry(palId,isDark);
  if(!entry) return {...rawSlot,palette:DEFAULT_PALETTE_ID};
  if(customPalsMap instanceof Map&&!customPalsMap.has(entry.id)){
    customPalsMap.set(entry.id,entry);
  }
  return {...rawSlot,palette:entry.id,customColors:null};
}
export function migrateLegacyThemeSheet(rawSheet, isDark, customPalsMap, { allowDefaultAzMigration = true } = {}){
  if(!rawSheet||typeof rawSheet!=='object') return rawSheet;
  const mode=rawSheet.mode==='perTab'?'perTab':'global';
  const nextGlobal=migrateLegacyPaletteSlot(rawSheet.global,isDark,customPalsMap,{allowDefaultAzMigration});
  const nextTabs={};
  if(rawSheet.tabs&&typeof rawSheet.tabs==='object'){
    TABS.forEach(t=>{
      if(rawSheet.tabs[t.id]){
        nextTabs[t.id]=migrateLegacyPaletteSlot(rawSheet.tabs[t.id],isDark,customPalsMap,{
          allowDefaultAzMigration:allowDefaultAzMigration&&mode==='perTab'
        });
      }
    });
  }
  return {...rawSheet,mode,global:nextGlobal,tabs:nextTabs};
}

export function normalizeCustomPalettesList(rawList){
  const map=new Map();
  (Array.isArray(rawList)?rawList:[]).forEach(cp=>{
    if(cp&&typeof cp==='object'&&cp.id&&isHex(cp.bg)&&isHex(cp.acc)&&isHex(cp.acc2)){
      const id=String(cp.id).trim();
      if(!id) return;
      const isLt=Boolean(cp.isLt);
      map.set(id,{
        id,
        name:String(cp.name||'Eigene Palette').trim()||'Eigene Palette',
        isLt,
        bg:String(cp.bg).trim(),
        acc:String(cp.acc).trim(),
        acc2:String(cp.acc2).trim(),
        txt:isHex(cp.txt)?String(cp.txt).trim():(isLt?'#0f172a':'#f1f5f9'),
        mut:isHex(cp.mut)?String(cp.mut).trim():(isLt?'#64748b':'#94a3b8'),
        btnTxt:isHex(cp.btnTxt)?String(cp.btnTxt).trim():'#ffffff'
      });
    }
  });
  return [...map.values()];
}
export function normalizeThemeSlot(rawSlot,customPals=[]){
  const s=(rawSlot&&typeof rawSlot==='object')?rawSlot:{};
  const palId=String(s.palette||DEFAULT_PALETTE_ID);
  const isValidPal=Boolean(PALETTES[palId]||(Array.isArray(customPals)&&customPals.some(cp=>cp&&cp.id===palId)));
  let cc=null;
  if(s.customColors&&typeof s.customColors==='object'&&isHex(s.customColors.bg)){
    const isLt=Boolean(s.customColors.isLt);
    cc={
      name:String(s.customColors.name||''),
      isLt,
      bg:String(s.customColors.bg).trim(),
      acc:isHex(s.customColors.acc)?String(s.customColors.acc).trim():'#d89c4a',
      acc2:isHex(s.customColors.acc2)?String(s.customColors.acc2).trim():'#6d96bf',
      txt:isHex(s.customColors.txt)?String(s.customColors.txt).trim():(isLt?'#161f30':'#f3eee3'),
      mut:isHex(s.customColors.mut)?String(s.customColors.mut).trim():(isLt?'#4c576b':'#a9b0bc'),
      btnTxt:isHex(s.customColors.btnTxt)?String(s.customColors.btnTxt).trim():'#ffffff'
    };
  }
  return {
    palette:isValidPal?palId:DEFAULT_PALETTE_ID,
    bg:typeof s.bg==='string'?s.bg:'',
    overlay:Math.max(0,Math.min(95,toInt(s.overlay,75))),
    blur:Math.max(0,Math.min(20,toInt(s.blur,0))),
    fit:['cover','contain'].includes(s.fit)?s.fit:'cover',
    pos:['top','center','bottom'].includes(s.pos)?s.pos:'center',
    customColors:cc
  };
}
export function normalizeThemeSheet(rawSheet,customPals=[]){
  const sh=(rawSheet&&typeof rawSheet==='object')?rawSheet:{};
  const tabs={};
  TABS.forEach(t=>{tabs[t.id]=normalizeThemeSlot(sh.tabs?.[t.id],customPals);});
  return {
    mode:sh.mode==='perTab'?'perTab':'global',
    global:normalizeThemeSlot(sh.global,customPals),
    tabs
  };
}
export function normalizeThemePrefs(raw){
  if(!raw||typeof raw!=='object') return null;
  const palMap=new Map(normalizeCustomPalettesList(raw.customPalettes).map(p=>[p.id,p]));
  const dark=raw.dark!==undefined?Boolean(raw.dark):true;
  const migLobby=migrateLegacyPaletteSlot(raw.lobby,dark,palMap,{allowDefaultAzMigration:true});
  const migSheet=migrateLegacyThemeSheet(raw.sheet,dark,palMap,{allowDefaultAzMigration:Boolean(raw.sheetCustomized)});
  const migByChar={};
  if(raw.sheetByChar&&typeof raw.sheetByChar==='object'){
    Object.entries(raw.sheetByChar).forEach(([cid,entry])=>{
      const id=String(cid||'').trim();
      if(!id||!entry||typeof entry!=='object') return;
      const entryDark=entry.dark!==undefined?Boolean(entry.dark):dark;
      migByChar[id]={entry,entryDark,mig:migrateLegacyThemeSheet(entry,entryDark,palMap,{allowDefaultAzMigration:true})};
    });
  }
  const customPalettes=[...palMap.values()];
  const lobby=normalizeThemeSlot(migLobby,customPalettes);
  const sheet=normalizeThemeSheet(migSheet,customPalettes);
  const sheetByChar={};
  Object.entries(migByChar).forEach(([id,{entry,entryDark,mig}])=>{
    const normSh=normalizeThemeSheet(mig,customPalettes);
    sheetByChar[id]={
      dark:entryDark,
      mode:normSh.mode,
      global:normSh.global,
      tabs:normSh.tabs,
      updatedAtMs:Math.max(0,toInt(entry.updatedAtMs,0))
    };
  });
  const isSlotNonDefault=sl=>Boolean(sl&&(sl.palette!==DEFAULT_PALETTE_ID||sl.bg||sl.customColors||sl.overlay!==75||sl.blur!==0||sl.fit!=='cover'||sl.pos!=='center'));
  const inferredSheetCustomized=Boolean(
    sheet.mode==='perTab'||
    isSlotNonDefault(sheet.global)||
    TABS.some(t=>isSlotNonDefault(sheet.tabs[t.id]))||
    Object.keys(sheetByChar).length>0
  );
  return {
    dark,
    lobby,
    sheet,
    sheetByChar,
    customPalettes,
    sheetCustomized:raw.sheetCustomized!==undefined?Boolean(raw.sheetCustomized):inferredSheetCustomized,
    updatedAtMs:Math.max(0,toInt(raw.updatedAtMs,0))
  };
}
export function createDefaultThemePrefs(){
  return normalizeThemePrefs({dark:true,lobby:makeStyleSlot(),sheet:{mode:'global',global:makeStyleSlot(),tabs:{}},sheetByChar:{},customPalettes:[],sheetCustomized:false,updatedAtMs:0});
}
export function mergeThemePrefs(localRaw,remoteRaw,preferLocalOnTie=false){
  const loc=normalizeThemePrefs(localRaw), rem=normalizeThemePrefs(remoteRaw);
  if(!loc&&!rem) return null;
  if(!loc) return rem;
  if(!rem) return loc;
  const locTs=toInt(loc.updatedAtMs,0), remTs=toInt(rem.updatedAtMs,0);
  const locWins=(locTs>remTs)||(locTs===remTs&&preferLocalOnTie);
  const win=locWins?loc:rem, lose=locWins?rem:loc;
  const mergedByChar={};
  const allCids=new Set([...Object.keys(lose.sheetByChar||{}),...Object.keys(win.sheetByChar||{})]);
  allCids.forEach(cid=>{
    const eW=win.sheetByChar?.[cid], eL=lose.sheetByChar?.[cid];
    if(eW&&!eL) mergedByChar[cid]=clone(eW);
    else if(eL&&!eW) mergedByChar[cid]=clone(eL);
    else if(eW&&eL){
      const wTs=toInt(eW.updatedAtMs,win.updatedAtMs), lTs=toInt(eL.updatedAtMs,lose.updatedAtMs);
      mergedByChar[cid]=clone(lTs>wTs?eL:eW);
    }
  });
  const referencedPals=new Set();
  Object.values(mergedByChar).forEach(entry=>{
    if(entry?.global?.palette) referencedPals.add(entry.global.palette);
    TABS.forEach(t=>{if(entry?.tabs?.[t.id]?.palette) referencedPals.add(entry.tabs[t.id].palette);});
  });
  const winPalIds=new Set((win.customPalettes||[]).map(p=>p.id));
  const extraFromLose=(lose.customPalettes||[]).filter(p=>p&&!winPalIds.has(p.id)&&referencedPals.has(p.id));
  return normalizeThemePrefs({
    dark:win.dark,
    lobby:clone(win.lobby),
    sheet:clone(win.sheet),
    sheetByChar:mergedByChar,
    customPalettes:clone([...(win.customPalettes||[]),...extraFromLose]),
    sheetCustomized:Boolean(win.sheetCustomized||Object.keys(mergedByChar).length>0),
    updatedAtMs:Math.max(locTs,remTs)
  });
}
export function isOversizedBgDataUrl(bg){
  return typeof bg==='string'&&bg.startsWith('data:')&&bg.length>THEME_BG_SYNC_LIMIT;
}
export function getUserBgLocalKey(userKey){
  const low=String(userKey||'').trim().toLowerCase();
  return low?(USER_BG_LOCAL_PREFIX+low):'';
}
export function loadUserLocalBgMap(userKey){
  const k=getUserBgLocalKey(userKey);
  if(!k) return {};
  try{
    const raw=localStorage.getItem(k);
    if(!raw) return {};
    const parsed=JSON.parse(raw);
    return (parsed&&typeof parsed==='object')?parsed:{};
  }catch(e){return {};}
}
export function saveUserLocalBgMap(userKey,map){
  const k=getUserBgLocalKey(userKey);
  if(!k) return;
  try{
    const clean={};
    Object.entries(map||{}).forEach(([sk,val])=>{
      if(sk&&typeof val==='string'&&val) clean[sk]=val;
    });
    if(!Object.keys(clean).length) localStorage.removeItem(k);
    else safeStorageSet(k,JSON.stringify(clean));
  }catch(e){console.warn('Lokales Hintergrundbild speichern fehlgeschlagen:', e);}
}
export function migrateUserLocalBgMap(oldUserKey,newUserKey){
  const oldK=getUserBgLocalKey(oldUserKey), newK=getUserBgLocalKey(newUserKey);
  if(!oldK||!newK||oldK===newK) return;
  try{
    const val=localStorage.getItem(oldK);
    if(val!==null){
      safeStorageSet(newK,val);
      localStorage.removeItem(oldK);
    }
  }catch(e){warnCatch('Hintergrund migrieren',e);}
}
export function sanitizeThemePrefsForRegistry(rawTp,userKey){
  const tp=normalizeThemePrefs(rawTp);
  if(!tp) return {cleanPrefs:null,hadOversized:false};
  let hadOversized=false;
  const canStoreLocal=Boolean(userKey);
  const localMap=canStoreLocal?loadUserLocalBgMap(userKey):{};
  let localMapChanged=false;
  const cleanSlot=(sl,slotPath)=>{
    if(!sl||typeof sl!=='object') return sl;
    if(isOversizedBgDataUrl(sl.bg)){
      hadOversized=true;
      if(canStoreLocal&&localMap[slotPath]!==sl.bg){
        localMap[slotPath]=sl.bg;
        localMapChanged=true;
      }
      sl.bg='';
    }else if(sl.bg&&canStoreLocal&&localMap[slotPath]){
      delete localMap[slotPath];
      localMapChanged=true;
    }
    return sl;
  };
  cleanSlot(tp.lobby,'lobby');
  cleanSlot(tp.sheet.global,'sheet:global');
  TABS.forEach(t=>cleanSlot(tp.sheet.tabs[t.id],`sheet:tab:${t.id}`));
  Object.entries(tp.sheetByChar||{}).forEach(([cid,entry])=>{
    cleanSlot(entry.global,`char:${cid}:global`);
    TABS.forEach(t=>cleanSlot(entry.tabs[t.id],`char:${cid}:tab:${t.id}`));
  });
  if(localMapChanged&&canStoreLocal) saveUserLocalBgMap(userKey,localMap);
  return {cleanPrefs:tp,hadOversized};
}
export function hydrateThemeSlotBg(slot,localBgMap,slotPath){
  const out=clone(slot||makeStyleSlot());
  if(!out.bg&&localBgMap&&typeof localBgMap[slotPath]==='string'&&localBgMap[slotPath]){
    out.bg=localBgMap[slotPath];
  }
  return out;
}
export function compressBgDataUrlForProfile(dataUrl,maxChars,cb){
  const lim=maxChars||THEME_BG_SYNC_LIMIT;
  if(!isOversizedBgDataUrl(dataUrl)){cb(String(dataUrl||''),false);return;}
  const im=new Image();
  im.onload=()=>{
    const steps=[[1200,0.72],[1024,0.64],[880,0.56],[740,0.48],[620,0.42],[500,0.35]];
    const ow=im.width||1, oh=im.height||1;
    for(const [maxD,q] of steps){
      let w=ow, h=oh;
      if(w>maxD||h>maxD){
        if(w>h){h=Math.max(1,Math.round(h*maxD/w));w=maxD;}
        else{w=Math.max(1,Math.round(w*maxD/h));h=maxD;}
      }
      const cv=document.createElement('canvas');
      cv.width=w; cv.height=h;
      cv.getContext('2d').drawImage(im,0,0,w,h);
      let out=cv.toDataURL('image/webp',q);
      if(!out.startsWith('data:image/webp')) out=cv.toDataURL('image/jpeg',q);
      if(out.length<=lim){cb(out,true);return;}
      const outJpg=cv.toDataURL('image/jpeg',Math.max(0.3,q-0.06));
      if(outJpg.length<=lim){cb(outJpg,true);return;}
    }
    cb(dataUrl,false);
  };
  im.onerror=()=>cb(dataUrl,false);
  im.src=dataUrl;
}

export function makeDefaultEntryActions(){
  return { mainUsed:false, quickUsed:false, fullUsed:false, quickAsMain:false, overdrawn:0, updatedAt:0, history:[] };
}
export function normalizeEntryActions(raw){
  if(!raw||typeof raw!=='object') return makeDefaultEntryActions();
  const fullUsed=Boolean(raw.fullUsed);
  const mainUsed=fullUsed||Boolean(raw.mainUsed);
  const quickUsed=fullUsed||Boolean(raw.quickUsed);
  const quickAsMain=!fullUsed&&mainUsed&&Boolean(raw.quickAsMain);
  const overdrawn=Math.max(0,Math.min(20,toInt(raw.overdrawn,0)));
  const updatedAt=Math.max(0,toInt(raw.updatedAt,0));
  const history=Array.isArray(raw.history)?raw.history.filter(h=>h&&typeof h==='object').slice(-12).map(h=>({
    art:String(h.art||'').trim(),
    label:String(h.label||'').trim().slice(0,48),
    weight:Number(h.weight)||0,
    ...(h.accelerated?{accelerated:true}:{}),
    ...((h.overdrawn||h.override)?{overdrawn:true}:{}),
    ...(toInt(h.ts,0)?{ts:toInt(h.ts,0)}:{})
  })):[];
  return { mainUsed, quickUsed, fullUsed, quickAsMain, overdrawn, updatedAt, history };
}
export function normalizeInitiativeEntry(raw){
  if(!raw||typeof raw!=='object') return null;
  const id=String(raw.id||'').trim()||('ini_'+uid());
  const charId=String(raw.charId||'').trim();
  const name=String(raw.name||'Teilnehmer').trim()||'Teilnehmer';
  return {
    id,
    charId,
    name,
    isEnemy:Boolean(raw.isEnemy),
    hidden:Boolean(raw.hidden),
    baseIni:toInt(raw.baseIni,0),
    statusIni:toInt(raw.statusIni,0),
    statusNote:String(raw.statusNote||'').trim(),
    manualMod:toInt(raw.manualMod,0),
    avatar:String(raw.avatar||''),
    note:String(raw.note||'').trim(),
    actions:normalizeEntryActions(raw.actions),
    fx:Array.isArray(raw.fx)?raw.fx.filter(f=>f&&f.powerId).map(f=>({id:String(f.id||uid()),powerId:String(f.powerId),kind:String(f.kind||'power'),name:String(f.name||'Effekt'),mode:VALID_FX_MODES.includes(f.mode)?f.mode:'phases',left:Math.max(0,toInt(f.left,0)),durOwner:f.durOwner==='caster'?'caster':'target',casterCharId:String(f.casterCharId||''),dmg:toInt(f.dmg,0),xfer:Boolean(f.xfer),adv:normFxAdv(f.adv),...(Array.isArray(f.statusEffects)&&f.statusEffects.length?{statusEffects:f.statusEffects.filter(s=>s&&String(s.k||'').trim()).map(s=>({k:String(s.k),stacks:Math.max(1,toInt(s.stacks,1)),...(s.addedStacks!==undefined?{addedStacks:Math.max(1,toInt(s.addedStacks,1))}:{}),...(s.stackMode?{stackMode:String(s.stackMode)}:{}),iniDir:normIniDir(s.iniDir,s.k==='abgelenkt'?-1:1)}))}:{}) })):[],
    vitals:(raw.vitals&&typeof raw.vitals==='object')?{lp:toInt(raw.vitals.lp,0),mlp:toInt(raw.vitals.mlp,0),ap:toInt(raw.vitals.ap,0),map:toInt(raw.vitals.map,0),status:Array.isArray(raw.vitals.status)?raw.vitals.status.map(s=>String(s||'').trim()).filter(Boolean).slice(0,12):[]}:null
  };
}
export function normalizeInitiativeState(raw){
  const src=(raw&&typeof raw==='object')?raw:{};
  const entries=Array.isArray(src.entries)?src.entries.map(normalizeInitiativeEntry).filter(Boolean):[];
  const activeEntryId=String(src.activeEntryId||'').trim();
  return {
    active:Boolean(src.active),
    round:Math.max(1,toInt(src.round,1)),
    activeEntryId:entries.some(e=>e.id===activeEntryId)?activeEntryId:'',
    atPhaseEnd:Boolean(src.atPhaseEnd),
    rev:Math.max(0,toInt(src.rev,0)),
    wipedAt:Math.max(0,toInt(src.wipedAt,0)),
    updatedAtMs:Math.max(0,toInt(src.updatedAtMs,0)),
    entries,
    requests:Array.isArray(src.requests)?src.requests.filter(r=>r&&r.id&&r.toCharId).map(r=>({id:String(r.id),fromCharId:String(r.fromCharId||''),fromName:String(r.fromName||''),toCharId:String(r.toCharId),toName:String(r.toName||''),kind:r.kind==='dis'?'dis':'adv',n:Math.max(1,toInt(r.n,1)),scope:['all','hit','attr','skill','vsHit'].includes(r.scope)?r.scope:'all',attrKey:String(r.attrKey||''),skillId:String(r.skillId||''),skillName:String(r.skillName||''),situativ:Boolean(r.situativ),sitLabel:String(r.sitLabel||''),mode:VALID_FX_MODES.includes(r.mode)?r.mode:'phases',left:Math.max(1,toInt(r.left,1)),powerName:String(r.powerName||''),powerId:String(r.powerId||'')})) :[]
  };
}
export function createEmptyRegistry(){
  return {users:{},claims:{},charCampaigns:{},enemyMeta:{},enemyFolders:[],initiatives:{},publicNotes:{},campaignSharedNotes:{},deletedCharIds:[],campaigns:[{id:'default',name:'Ohne Kampagne / Allgemein',allowedUsers:[],gmUsers:[],img:'',archived:false,archivedAt:'',archivedAtMs:0}],gmUsers:[],lobbyLogo:'',adminHash:'',diceFeed:[],diceClearedAt:0,diceClearedByCamp:{},charLobby:{},charStats:{}};
}
export const CLOUD={serverUrl:'',list:[],archivedList:[],archivedLoading:false,archivedError:'',trashedList:[],trashedLoading:false,trashedError:'',openSheetArchiveState:null,adminCharSearch:'',adminCharStatus:'all',adminCharOwner:'',adminCharCamp:'',adminCharType:'heroes',confirmAdminTrashCharId:null,confirmPermDelTrashId:null,confirmEmptyTrash:false,confirmArchCampId:null,confirmDelCampId:null,loading:false,loadingCharId:'',syncing:false,error:'',lastSyncTs:'',viewingRemote:false,remoteCharId:'',confirmDelCloudId:null,confirmDelCampPageId:null,filterMine:false,lobbyCharSearch:'',currentUser:'',isAdmin:false,isSuperAdmin:false,has2fa:false,deviceTrusted:false,backupCodesRemaining:0,totpEnabledAtMs:0,usersWith2fa:[],mustChangePassword:false,superAdminKey:'snikkas',coAdmins:[],hasInviteCode:false,inviteCode:'',inviteRequired:true,hasAnyUsers:true,liveRelayEnabled:true,liveDiceTopic:'',authChecked:false,authConfigured:true,authServerAvailable:true,userMgmtOpen:false,activeCampaignId:'default',campAction:'',newCharOpen:false,newCharMode:'blank',newCharName:'',newCharAncestry:'',newCharConcept:'',newCharCampId:'default',newCharImportData:null,newCharImportFileName:'',newCharImportPreview:null,newCharImportItems:[],newCharImportBusy:false,newCharImportError:'',gmEnemiesOpen:true,gmEnemyTab:'active',gmEnemySearch:'',gmEnemyStanceFilter:'',templatesOpen:false,templateFilter:'all',templateSearch:'',newTemplateOpen:false,newTemplateName:'',newTemplateAncestry:'',newTemplateConcept:'',newTemplateCategory:'',newTemplateStance:'',newTemplateAsEnemyCampId:'',publicNotesOpen:false,activePublicPageKey:'',registryLoaded:false,diceFeed:[],secretRolls:[],diceConnected:false,diceToast:true,diceCollapsed:false,lobbyDiceH:340,galleryCollapsed:false,confirmClearDice:false,registry:createEmptyRegistry()};
export function syncNewCharImportLegacyFields(){
  const items=Array.isArray(CLOUD.newCharImportItems)?CLOUD.newCharImportItems.filter(Boolean):[];
  if(!items.length){
    CLOUD.newCharImportData=null;
    CLOUD.newCharImportFileName='';
    CLOUD.newCharImportPreview=null;
    return;
  }
  const first=items[0];
  CLOUD.newCharImportData=first.data||null;
  CLOUD.newCharImportFileName=items.length===1?String(first.fileName||'charakter.json'):`${items.length} Dateien`;
  CLOUD.newCharImportPreview=first.preview||null;
  if(items.length===1&&first.name!==undefined) CLOUD.newCharName=String(first.name||'');
}
export function getNewCharImportItems(){
  if(Array.isArray(CLOUD.newCharImportItems)&&CLOUD.newCharImportItems.length){
    return CLOUD.newCharImportItems.filter(Boolean);
  }
  if(CLOUD.newCharImportData&&CLOUD.newCharImportPreview){
    return [{
      id:'legacy_single',
      fileName:String(CLOUD.newCharImportFileName||'charakter.json'),
      data:CLOUD.newCharImportData,
      preview:CLOUD.newCharImportPreview,
      name:String(CLOUD.newCharName||CLOUD.newCharImportPreview.name||'')
    }];
  }
  return [];
}
export function resetNewCharDraft(){
  CLOUD.newCharMode='blank';
  CLOUD.newCharName='';
  CLOUD.newCharAncestry='';
  CLOUD.newCharConcept='';
  CLOUD.newCharImportData=null;
  CLOUD.newCharImportFileName='';
  CLOUD.newCharImportPreview=null;
  CLOUD.newCharImportItems=[];
  CLOUD.newCharImportBusy=false;
  CLOUD.newCharImportError='';
}
export function resetCloudRuntimeState(){
  CLOUD.list=[];
  CLOUD.archivedList=[];
  CLOUD.archivedLoading=false;
  CLOUD.archivedError='';
  CLOUD.trashedList=[];
  CLOUD.trashedLoading=false;
  CLOUD.trashedError='';
  CLOUD.openSheetArchiveState=null;
  CLOUD.adminCharSearch='';
  CLOUD.adminCharStatus='all';
  CLOUD.adminCharOwner='';
  CLOUD.adminCharCamp='';
  CLOUD.adminCharType='heroes';
  CLOUD.confirmAdminTrashCharId=null;
  CLOUD.confirmPermDelTrashId=null;
  CLOUD.confirmEmptyTrash=false;
  CLOUD.confirmArchCampId=null;
  CLOUD.confirmDelCampId=null;
  CLOUD.confirmDelCloudId=null;
  CLOUD.confirmDelCampPageId=null;
  CLOUD.loading=false;
  CLOUD.loadingCharId='';
  CLOUD.syncing=false;
  CLOUD.error='';
  CLOUD.lastSyncTs='';
  CLOUD.viewingRemote=false;
  CLOUD.remoteCharId='';
  CLOUD.newCharOpen=false;
  resetNewCharDraft();
  CLOUD.registryLoaded=false;
  CLOUD.diceFeed=[];
  CLOUD.secretRolls=[];
  CLOUD.diceConnected=false;
  CLOUD.liveDiceTopic='';
  CLOUD.confirmClearDice=false;
  CLOUD.registry=createEmptyRegistry();
  FEEDBACK.loaded=false;
  FEEDBACK.loading=false;
  FEEDBACK.saving=false;
  FEEDBACK.error='';
  FEEDBACK.folders=clone(DEF_FB_FOLDERS);
  FEEDBACK.items=[];
  FEEDBACK.backlog=[];
  FEEDBACK.selectedId='';
  FEEDBACK.selectedExportIds=[];
  FEEDBACK.confirmDelId=null;
  FEEDBACK.confirmDelFolderId=null;
}
export const CLOUD_SYNC={inFlight:false,inFlightPromise:null,dirty:false,seq:0,syncedSeq:0,status:'saved',debounceTimer:null,retryTimer:null,retryStep:0,lastMetaSig:'',lastMetaCharId:'',pendingSilent:true,pendingForceRegistry:false,lastError:''};
export const PWLIB={loaded:false,loading:false,saving:false,error:'',repoPacks:[],cloudPacks:[],tab:'basis',search:'',filterCat:'',filterTier:'',filterArt:'',filterGroup:'',selectedPackId:'',inspectKey:'',previewId:'',optsOpen:false,openCats:{},openPacks:{},openAugFolders:{},selSecIds:{},selPwIds:{},selAugIds:{},targetSecId:'',itemTargetSecs:{},keepPackSubsections:false,newSecOpen:false,newSecName:'',newSecParentId:'',newSecForKey:'',pendingImport:null,dedupeMode:'ask',lastLoadedTs:'',adminSrc:'all',adminName:'',adminCat:'Allgemein',adminDesc:'',adminIsBasis:false,confirmDelPackId:'',adminPackId:'generische_augmente',adminEdit:null,adminNewPackOpen:false,adminNewPackName:'',adminNewPackCat:'Allgemein',adminNewPackDesc:'',adminPublishOpen:false};
export function getCampaigns(){
  CLOUD.registry.campaigns=normalizeCampaigns(CLOUD.registry?.campaigns);
  return CLOUD.registry.campaigns;
}
export function getActiveCampaigns(){
  return getCampaigns().filter(c=>c&&(c.id==='default'||!c.archived));
}
export function getArchivedCampaigns(){
  return getCampaigns().filter(c=>c&&c.id!=='default'&&Boolean(c.archived));
}
export function setActiveCampaign(campId){
  const id=String(campId||'default').trim()||'default';
  CLOUD.activeCampaignId=id;
  safeStorageSet('scherbensturm_active_campaign',id);
  CLOUD.confirmClearDice=false;
  hooks.updateLobbyLiveDiceDOM?.();
}
export function isUserInCampaign(camp,username){
  const u=String(username||'').trim().toLowerCase();
  if(!u) return false;
  return Array.isArray(camp?.allowedUsers)&&camp.allowedUsers.some(x=>String(x||'').trim().toLowerCase()===u);
}
export function isGlobalGM(username=CLOUD.currentUser){const u=String(username||'').trim().toLowerCase();return Boolean(u&&Array.isArray(CLOUD.registry?.gmUsers)&&CLOUD.registry.gmUsers.some(x=>String(x||'').trim().toLowerCase()===u));}
export function isCampaignMainGM(campOrId,username=CLOUD.currentUser){const u=String(username||'').trim().toLowerCase();if(!u||!isGlobalGM(u))return false;const c=typeof campOrId==='string'?getCampaigns().find(x=>x.id===campOrId):campOrId;if(!c||c.id==='default')return false;return Array.isArray(c.gmUsers)&&c.gmUsers.some(x=>String(x||'').trim().toLowerCase()===u);}
export function canManageCampaign(campOrId,username=CLOUD.currentUser){if(CLOUD.isAdmin) return true; return isCampaignMainGM(campOrId, username);}
export function getGmManageableCampaigns(username=CLOUD.currentUser){
  const all=getActiveCampaigns().filter(c=>c&&c.id!=='default');
  if(CLOUD.isAdmin) return all;
  return all.filter(c=>isCampaignMainGM(c,username));
}
export function isAnyGM(username=CLOUD.currentUser){
  if(CLOUD.isAdmin) return true;
  return Boolean(isGlobalGM(username)||getGmManageableCampaigns(username).length>0);
}
export function canManageIconsOrMarkers(username=CLOUD.currentUser){
  return isAnyGM(username);
}
export function canDeleteTokenMarker(marker,username=CLOUD.currentUser){
  if(!marker) return false;
  if(CLOUD.isAdmin) return true;
  if(!isAnyGM(username)) return false;
  if(marker.isDefault) return true;
  const u=String(username||'').trim().toLowerCase();
  const o=String(marker.owner||'').trim().toLowerCase();
  return Boolean(u&&o&&u===o);
}
export function getVisibleTokenMarkersForCampaign(campId){
  const list=Array.isArray(TOKEN_MARKERS?.items)?TOKEN_MARKERS.items:[];
  if(!list.length) return [];
  const cid=String(campId||'').trim()||'default';
  const camp=getCampaigns().find(c=>c&&c.id===cid)||null;
  const campGms=new Set((camp?.gmUsers||[]).map(x=>String(x||'').trim().toLowerCase()).filter(Boolean));
  const campAllowed=new Set((camp?.allowedUsers||[]).map(x=>String(x||'').trim().toLowerCase()).filter(Boolean));
  return list.filter(m=>{
    if(!m||!m.id||!m.url) return false;
    const ownerLow=String(m.owner||'').trim().toLowerCase();
    if(m.scope==='global'||!ownerLow) return true;
    if(cid==='default') return isGlobalGM(ownerLow);
    if(campGms.has(ownerLow)) return true;
    if(isGlobalGM(ownerLow)&&campAllowed.has(ownerLow)) return true;
    return false;
  });
}
export function canToggleEnemyStatus(username=CLOUD.currentUser){
  return isAnyGM(username);
}
export function canClearLiveDice(campOrId=getActiveLiveCampaignId(),username=CLOUD.currentUser){
  if(CLOUD.isAdmin) return true;
  const u=String(username||'').trim().toLowerCase();
  if(!u) return false;
  const c=typeof campOrId==='string'?getCampaigns().find(x=>x.id===campOrId):campOrId;
  if(!c||c.id==='default') return false;
  const inCampGmList=Array.isArray(c.gmUsers)&&c.gmUsers.some(x=>String(x||'').trim().toLowerCase()===u);
  const isGmInCamp=isGlobalGM(u)&&(inCampGmList||isUserInCampaign(c,u));
  return Boolean(inCampGmList||isGmInCamp);
}
const CAMP_ORDER_LS_PREFIX='scherbensturm_camp_order_';
function campOrderLsKey(username=CLOUD.currentUser){
  const u=String(username||'').trim().toLowerCase();
  return u?`${CAMP_ORDER_LS_PREFIX}${u}`:'';
}
function normCampOrderList(raw){
  if(!Array.isArray(raw)) return [];
  const out=[], seen=new Set();
  raw.forEach(x=>{
    const id=String(x||'').trim();
    if(!id||seen.has(id)) return;
    seen.add(id);
    out.push(id);
  });
  return out;
}
function readLocalCampOrder(username=CLOUD.currentUser){
  const key=campOrderLsKey(username);
  if(!key||typeof localStorage==='undefined') return null;
  try{
    const raw=localStorage.getItem(key);
    if(!raw) return null;
    const parsed=JSON.parse(raw);
    if(Array.isArray(parsed)) return { order: normCampOrderList(parsed), updatedAtMs: 0 };
    if(parsed&&typeof parsed==='object'){
      return { order: normCampOrderList(parsed.order), updatedAtMs: Math.max(0,toInt(parsed.updatedAtMs,0)) };
    }
  }catch(_){}
  return null;
}
function writeLocalCampOrder(orderIds,updatedAtMs,username=CLOUD.currentUser){
  const key=campOrderLsKey(username);
  if(!key) return;
  try{
    safeStorageSet(key,JSON.stringify({order:normCampOrderList(orderIds),updatedAtMs:Math.max(0,toInt(updatedAtMs,0))}));
  }catch(_){}
}
export function getUserCampaignOrder(username=CLOUD.currentUser){
  const u=String(username||'').trim();
  if(!u) return [];
  const uk=findUserKeyByName(u);
  const rec=uk?CLOUD.registry?.users?.[uk]:null;
  const recOrder=Array.isArray(rec?.campOrder)?normCampOrderList(rec.campOrder):null;
  const recTs=Math.max(0,toInt(rec?.campOrderUpdatedAtMs,0));
  const loc=readLocalCampOrder(u);
  if(recOrder!==null&&(!loc||recTs>=loc.updatedAtMs)) return recOrder;
  if(loc) return loc.order;
  return [];
}
export function setUserCampaignOrder(orderIds,username=CLOUD.currentUser){
  const u=String(username||'').trim();
  if(!u) return [];
  const clean=normCampOrderList(orderIds);
  const now=Date.now();
  writeLocalCampOrder(clean,now,u);
  const uk=findUserKeyByName(u);
  if(uk&&CLOUD.registry?.users?.[uk]&&!CLOUD.registry.users[uk]._deleted){
    CLOUD.registry.users[uk].campOrder=clean;
    CLOUD.registry.users[uk].campOrderUpdatedAtMs=now;
    saveRegistryLocal();
    hooks.syncCloudRegistry?.(true);
  }
  return clean;
}
export function resetUserCampaignOrder(username=CLOUD.currentUser){
  return setUserCampaignOrder([],username);
}
export function sortCampaignsForUser(camps,username=CLOUD.currentUser){
  const arr=Array.isArray(camps)?camps.slice():[];
  const order=getUserCampaignOrder(username);
  if(!order.length) return arr;
  const idxMap=new Map(order.map((id,i)=>[id,i]));
  return arr
    .map((c,origIdx)=>({c,origIdx,rank:idxMap.has(c?.id)?idxMap.get(c.id):1e9}))
    .sort((a,b)=>(a.rank!==b.rank)?(a.rank-b.rank):(a.origIdx-b.origIdx))
    .map(x=>x.c);
}
export function getAccessibleCampaigns(username=CLOUD.currentUser){
  const all=getActiveCampaigns();
  const filtered=CLOUD.isAdmin
    ?all
    :all.filter(c=>c.id==='default'||(username&&(isUserInCampaign(c,username)||isCampaignMainGM(c,username))));
  return sortCampaignsForUser(filtered,username);
}
export function getCreatableCampaigns(username=CLOUD.currentUser){
  if(!username&&!CLOUD.isAdmin) return [];
  return getAccessibleCampaigns(username);
}
export function makeLegacyUserId(username,createdAt,usedIds){
  const base='usr_'+simpleHash('legacy:'+String(username||'').trim().toLowerCase()+':'+String(createdAt||''));
  let taken=usedIds instanceof Set?usedIds:null;
  if(!taken){
    taken=new Set();
    Object.values(CLOUD.registry?.users||{}).forEach(u=>{
      if(u&&typeof u==='object'&&!u._deleted){
        const eid=String(u.userId||'').trim();
        if(eid) taken.add(eid);
      }
    });
  }
  if(!taken.has(base)) return base;
  let suffix=2;
  while(taken.has(`${base}_${suffix}`)) suffix++;
  return `${base}_${suffix}`;
}
export function ensureUserRecord(username,rawObj,usedIds){
  if(rawObj&&typeof rawObj==='object'&&rawObj._deleted) return rawObj;
  const src=(rawObj&&typeof rawObj==='object')?rawObj:{};
  const passHash=String(src.passHash||'');
  const createdAt=String(src.createdAt||'');
  const avatar=String(src.avatar||'');
  const nameHistory=Array.isArray(src.nameHistory)
    ?src.nameHistory
      .filter(h=>h&&typeof h==='object')
      .map(h=>({
        from:String(h.from||'').trim(),
        to:String(h.to||'').trim(),
        at:String(h.at||''),
        atMs:toInt(h.atMs,0)
      }))
      .filter(h=>h.from||h.to)
    :[];
  let userId=String(src.userId||'').trim();
  if(!userId||(usedIds instanceof Set&&usedIds.has(userId))){
    userId=makeLegacyUserId(username,createdAt,usedIds);
  }
  if(usedIds instanceof Set) usedIds.add(userId);
  const normThemePrefs=(src.themePrefs&&typeof src.themePrefs==='object')?normalizeThemePrefs(src.themePrefs):null;
  const out={...src,userId,passHash,createdAt,avatar,nameHistory};
  if(Array.isArray(src.campOrder)){
    out.campOrder=normCampOrderList(src.campOrder);
    out.campOrderUpdatedAtMs=Math.max(0,toInt(src.campOrderUpdatedAtMs,0));
  }else{
    delete out.campOrder;
    delete out.campOrderUpdatedAtMs;
  }
  if(normThemePrefs) out.themePrefs=normThemePrefs;
  else delete out.themePrefs;
  delete out._deleted;
  return out;
}
export function ensureAllRegistryUsers(){
  if(!CLOUD.registry||typeof CLOUD.registry!=='object') return false;
  if(!CLOUD.registry.users||typeof CLOUD.registry.users!=='object') CLOUD.registry.users={};
  const users=CLOUD.registry.users;
  const keys=Object.keys(users).sort((a,b)=>a.localeCompare(b,'de'));
  const usedIds=new Set();
  let changed=false;
  keys.forEach(k=>{
    const raw=users[k];
    if(!raw||typeof raw!=='object'||raw._deleted) return;
    const eid=String(raw.userId||'').trim();
    if(eid&&!usedIds.has(eid)) usedIds.add(eid);
  });
  const assignedIds=new Set();
  keys.forEach(k=>{
    const raw=users[k];
    if(!raw||typeof raw!=='object'){
      delete users[k];
      changed=true;
      return;
    }
    if(raw._deleted) return;
    const existingId=String(raw.userId||'').trim();
    if(existingId&&!assignedIds.has(existingId)){
      assignedIds.add(existingId);
      const norm=ensureUserRecord(k,raw,null);
      if(norm.userId!==raw.userId||norm.passHash!==raw.passHash||norm.createdAt!==raw.createdAt||norm.avatar!==raw.avatar||!Array.isArray(raw.nameHistory)||norm.nameHistory.length!==raw.nameHistory.length){
        changed=true;
      }
      users[k]=norm;
    }else{
      const combinedUsed=new Set([...usedIds,...assignedIds]);
      const norm=ensureUserRecord(k,{...raw,userId:''},combinedUsed);
      usedIds.add(norm.userId);
      assignedIds.add(norm.userId);
      users[k]=norm;
      changed=true;
    }
  });
  return changed;
}
export function findUserKeyByName(name){
  const low=String(name||'').trim().toLowerCase();
  if(!low) return '';
  const users=CLOUD.registry?.users;
  if(!users||typeof users!=='object') return '';
  return Object.keys(users).find(k=>{
    const u=users[k];
    return u&&typeof u==='object'&&!u._deleted&&k.toLowerCase()===low;
  })||'';
}
export function findUserKeyById(userId){
  const target=String(userId||'').trim();
  if(!target) return '';
  const users=CLOUD.registry?.users;
  if(!users||typeof users!=='object') return '';
  return Object.keys(users).find(k=>{
    const u=users[k];
    return u&&typeof u==='object'&&!u._deleted&&String(u.userId||'').trim()===target;
  })||'';
}
export function getUserAvatar(username){
  const key=findUserKeyByName(username);
  if(!key) return '';
  return String(CLOUD.registry?.users?.[key]?.avatar||'');
}
export function canViewUserProfile(targetUser){
  const raw=String(targetUser||'').trim();
  if(!raw) return false;
  if(CLOUD.isAdmin===true) return true;
  const cur=String(CLOUD.currentUser||'').trim();
  if(!cur) return false;
  if(cur.toLowerCase()===raw.toLowerCase()) return true;
  const resolved=findUserKeyById(raw)||findUserKeyByName(raw);
  return Boolean(resolved&&cur.toLowerCase()===resolved.toLowerCase());
}
export function renderUserNamePill(username, opts={}){
  const raw=String(username||'').trim();
  if(!raw) return '';
  const cls=String(opts.cls||'px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/40');
  const avUrl=opts.showAvatar?safeImgUrl(getUserAvatar(raw)):'';
  const icon=avUrl?`<img src="${esc(avUrl)}" class="w-5 h-5 rounded-full object-cover shrink-0 border border-white/20" alt=""/>`:(opts.icon!==undefined?opts.icon:'👤 ');
  const key=findUserKeyByName(raw)||findUserKeyById(raw);
  const isSelf=Boolean(CLOUD.currentUser&&CLOUD.currentUser.trim().toLowerCase()===raw.toLowerCase());
  const canOpen=Boolean(canViewUserProfile(raw)&&(key||isSelf));
  const label=`${icon}<span class="truncate min-w-0">${esc(raw)}</span>`;
  if(!canOpen){
    return `<span class="inline-flex items-center gap-1 min-w-0 ${cls}">${label}</span>`;
  }
  const target=key||raw;
  const tip=opts.tip||(isSelf?'Eigenes Profil öffnen (Name, Passwort, User-ID, Profilbild)':`Benutzerprofil von „${target}“ öffnen`);
  return `<a href="?lobby=1&amp;modal=profile&amp;user=${encodeURIComponent(target)}" data-action="open-user-profile" data-user="${esc(target)}" data-tip="${esc(tip)}" aria-label="${esc(tip)}" class="inline-flex items-center gap-1 min-w-0 cursor-pointer hover:brightness-110 hover:underline transition-all ${cls}">${label}</a>`;
}
export function saveRegistryLocal(){try{if(!Array.isArray(CLOUD.registry.deletedCharIds))CLOUD.registry.deletedCharIds=[];safeStorageSet('scherbensturm_lobby_registry',JSON.stringify(CLOUD.registry));}catch(e){warnCatch('Registry lokal',e);}}
export function saveDiceFeedLocal(){try{safeStorageSet('scherbensturm_live_dice_feed',JSON.stringify((CLOUD.diceFeed||[]).slice(0,40)));}catch(e){warnCatch('Würfellog lokal',e);}}
export function saveSecretRollsLocal(){try{safeStorageSet('scherbensturm_admin_secret_rolls',JSON.stringify((CLOUD.secretRolls||[]).slice(0,30)));}catch(e){warnCatch('Geheime Würfe lokal',e);}}
export function getActiveLiveCampaignId(){
  const allowed=getAccessibleCampaigns(CLOUD.currentUser);
  if(allowed.some(c=>c.id===CLOUD.activeCampaignId)) return CLOUD.activeCampaignId;
  const ownCamp=S.charId?getCharCampaignId(S.charId):'';
  if(ownCamp&&allowed.some(c=>c.id===ownCamp)) return ownCamp;
  if(allowed.length) return allowed[0].id;
  return CLOUD.isAdmin?'default':(CLOUD.activeCampaignId||'default');
}
export function isCharInCampaignInitiative(charId,campId,{activeOnly=false,visibleOnly=false}={}){
  const id=String(charId||'').trim();
  const cid=String(campId||'').trim();
  if(!id||!cid) return false;
  const st=CLOUD.registry?.initiatives?.[cid];
  if(!st||!Array.isArray(st.entries)||!st.entries.length) return false;
  if(activeOnly&&!st.active) return false;
  return st.entries.some(e=>e&&e.charId===id&&(!visibleOnly||!e.hidden));
}
export function getInitiativeCampaignsForChar(charId,{activeOnly=false,visibleOnly=false}={}){
  const id=String(charId||'').trim();
  if(!id) return [];
  const initMap=CLOUD.registry?.initiatives;
  if(!initMap||typeof initMap!=='object') return [];
  const validIds=new Set(getCampaigns().filter(c=>c&&(c.id==='default'||!c.archived)).map(c=>c.id));
  const out=[];
  Object.entries(initMap).forEach(([cid,st])=>{
    if(!cid||!validIds.has(cid)||!st||!Array.isArray(st.entries)||!st.entries.length) return;
    if(activeOnly&&!st.active) return;
    if(st.entries.some(e=>e&&e.charId===id&&(!visibleOnly||!e.hidden))){
      out.push(cid);
    }
  });
  return out;
}
export function getRollCampaignId(entry){
  if(!entry) return 'default';
  const validIds=new Set(getCampaigns().map(c=>c.id));
  const raw=String(entry.campaignId||'').trim();
  if(entry.charId){
    if(isEnemySheet(entry.charId)){
      if(raw&&validIds.has(raw)&&raw!=='default') return raw;
      const meta=getEnemyMeta(entry.charId);
      const firstCamp=meta.campaignIds.find(c=>validIds.has(c));
      if(firstCamp) return firstCamp;
      if(raw&&validIds.has(raw)) return raw;
      return getCharCampaignId(entry.charId);
    }
    if(raw&&validIds.has(raw)&&raw!=='default') return raw;
    if(CLOUD.registry?.charCampaigns?.[entry.charId]!==undefined||(CLOUD.list||[]).some(c=>c.id===entry.charId)||entry.charId===S.charId){
      return getCharCampaignId(entry.charId);
    }
  }
  return (raw&&validIds.has(raw))?raw:'default';
}
export function getRollVisibleCampaignIds(entry){
  if(!entry) return ['default'];
  const validIds=new Set(getCampaigns().map(c=>c.id));
  const camps=new Set();
  const primary=getRollCampaignId(entry);
  if(primary&&validIds.has(primary)) camps.add(primary);
  if(Array.isArray(entry.extraCampaignIds)){
    entry.extraCampaignIds.forEach(c=>{
      const clean=String(c||'').trim();
      if(clean&&validIds.has(clean)) camps.add(clean);
    });
  }
  if(entry.charId){
    getInitiativeCampaignsForChar(entry.charId,{activeOnly:false,visibleOnly:false}).forEach(cid=>{
      if(validIds.has(cid)) camps.add(cid);
    });
  }
  if(entry.vsCharId){
    if(!isEnemySheet(entry.vsCharId)){
      const vsCamp=getCharCampaignId(entry.vsCharId);
      if(vsCamp&&validIds.has(vsCamp)) camps.add(vsCamp);
    }
    getInitiativeCampaignsForChar(entry.vsCharId,{activeOnly:false,visibleOnly:false}).forEach(cid=>{
      if(validIds.has(cid)) camps.add(cid);
    });
  }
  if(!camps.size) camps.add('default');
  return [...camps];
}
export function getCampaignFilteredDiceFeed(campId=getActiveLiveCampaignId()){
  const cid=String(campId||'default').trim()||'default';
  const globClr=toInt(CLOUD.registry?.diceClearedAt,0);
  const campClr=toInt(CLOUD.registry?.diceClearedByCamp?.[cid],0);
  const cutoff=Math.max(globClr,campClr);
  return (CLOUD.diceFeed||[]).filter(entry=>{
    if(!entry) return false;
    if(toInt(entry.tsMs,0)<=cutoff) return false;
    return getRollVisibleCampaignIds(entry).includes(cid);
  });
}
export function getScrollElementKey(el){
  if(!el) return '';
  if(el.dataset?.scrollKey) return el.dataset.scrollKey;
  if(el.dataset?.pwlibScroll) return 'pwlib:'+el.dataset.pwlibScroll;
  if(el.dataset?.fbMinichat) return 'fbchat:'+el.dataset.fbMinichat;
  if(el.dataset?.lobbyDiceBody) return 'lobbyDiceBody';
  if(el.dataset?.lobbyCampTabs) return 'lobbyCampTabs';
  if(el.dataset?.diceScrollBody) return 'diceScrollBody';
  if(el.classList?.contains('modal-body')) return '__modalBody__';
  if(el.classList?.contains('ctx-body')) return '__ctxBody__';
  if(el.classList?.contains('st-drawer-body')) return '__drawerBody__';
  if(el.classList?.contains('st-wiki-sidebar')) return 'wikiSidebar';
  if(el.classList?.contains('sb-scroll')) return 'appSidebar';
  return '';
}
export function getDomChildPath(root,el){
  const path=[];
  let cur=el;
  while(cur&&cur!==root&&cur.parentElement){
    const parent=cur.parentElement;
    let idx=0, sib=parent.firstElementChild;
    while(sib&&sib!==cur){idx++;sib=sib.nextElementSibling;}
    path.push(idx);
    cur=parent;
  }
  return cur===root?path.reverse():null;
}
export function resolveDomChildPath(root,path){
  let cur=root;
  for(let i=0;i<path.length;i++){
    if(!cur||!cur.children||path[i]>=cur.children.length) return null;
    cur=cur.children[path[i]];
  }
  return cur;
}
export function captureScrollState(root){
  const snap={winX:window.scrollX,winY:window.scrollY,rootTop:root?root.scrollTop:0,rootLeft:root?root.scrollLeft:0,byKey:new Map(),yList:[],xList:[],anyScrolled:[]};
  if(!root) return snap;
  const seen=new Set();
  root.querySelectorAll(SCROLL_KEY_SEL).forEach(el=>{
    const key=getScrollElementKey(el);
    if(!key) return;
    const scroller=el.dataset?.fbMinichat?(el.querySelector('.overflow-y-auto')||el):el;
    snap.byKey.set(key,{top:scroller.scrollTop,left:scroller.scrollLeft});
    seen.add(scroller);
  });
  root.querySelectorAll(SCROLL_Y_SEL).forEach(el=>{snap.yList.push(el.scrollTop);seen.add(el);});
  root.querySelectorAll(SCROLL_X_SEL).forEach(el=>{snap.xList.push(el.scrollLeft);seen.add(el);});
  const allEls=root.getElementsByTagName('*');
  for(let i=0;i<allEls.length;i++){
    const el=allEls[i];
    if(seen.has(el)) continue;
    if((el.scrollTop>0||el.scrollLeft>0)&&el.getClientRects().length>0){
      const path=getDomChildPath(root,el);
      if(path||el.id){
        snap.anyScrolled.push({id:el.id||'',tag:el.tagName,path,top:el.scrollTop,left:el.scrollLeft});
      }
    }
  }
  return snap;
}
export function restoreScrollState(root,snap,opts={}){
  if(!snap) return;
  const keepY=opts.preserveY!==false, keepX=opts.preserveX!==false, keepWin=opts.preserveWindow!==false;
  const applyOnce=()=>{
    if(root){
      if(keepY) root.scrollTop=snap.rootTop;
      if(keepX) root.scrollLeft=snap.rootLeft;
      if(keepY){
        const yEls=root.querySelectorAll(SCROLL_Y_SEL);
        for(let i=0;i<Math.min(snap.yList.length,yEls.length);i++){
          if(snap.yList[i]>0) yEls[i].scrollTop=snap.yList[i];
        }
      }
      if(keepX){
        const xEls=root.querySelectorAll(SCROLL_X_SEL);
        for(let i=0;i<Math.min(snap.xList.length,xEls.length);i++){
          if(snap.xList[i]>0) xEls[i].scrollLeft=snap.xList[i];
        }
      }
      if(snap.byKey&&snap.byKey.size){
        root.querySelectorAll(SCROLL_KEY_SEL).forEach(el=>{
          const key=getScrollElementKey(el);
          const saved=key?snap.byKey.get(key):null;
          if(!saved) return;
          const scroller=el.dataset?.fbMinichat?(el.querySelector('.overflow-y-auto')||el):el;
          if(keepY) scroller.scrollTop=saved.top;
          if(keepX) scroller.scrollLeft=saved.left;
        });
      }
      if(Array.isArray(snap.anyScrolled)&&snap.anyScrolled.length){
        snap.anyScrolled.forEach(item=>{
          let target=null;
          if(item.id){
            const byId=$(item.id);
            if(byId&&root.contains(byId)) target=byId;
          }
          if(!target&&item.path) target=resolveDomChildPath(root,item.path);
          if(!target||target.tagName!==item.tag) return;
          if(keepY&&item.top>0) target.scrollTop=item.top;
          if(keepX&&item.left>0) target.scrollLeft=item.left;
        });
      }
    }
    if(keepWin&&(window.scrollY!==snap.winY||window.scrollX!==snap.winX)){
      window.scrollTo(snap.winX,snap.winY);
    }
  };
  applyOnce();
  requestAnimationFrame(applyOnce);
}
export function toast(msg,dur){const el=$('toast');if(!el)return;clearTimeout(toastTimer);el.textContent=msg;el.classList.remove('opacity-0');const ms=dur!==undefined?dur:(String(msg||'').includes('⚠️')?4800:2500);toastTimer=setTimeout(()=>el.classList.add('opacity-0'),ms);}
setStorageToast(toast);
export function hasNiceRoll(entry){
  if(!entry||typeof entry!=='object') return false;
  if(Array.isArray(entry.res)&&entry.res.some(x=>x&&(toInt(x.r,-1)===69||toInt(x.rawR,-1)===69))) return true;
  if(Array.isArray(entry.customRolls)&&entry.customRolls.some(v=>toInt(v,-1)===69)) return true;
  if(entry.isCustomDice&&toInt(entry.customTotal,-1)===69) return true;
  return false;
}
export function triggerNiceEasterEgg(){
  const el=document.createElement('div');
  el.className='nice-easter-egg';
  el.textContent='Nice';
  el.style.left=(8+Math.random()*74).toFixed(1)+'%';
  el.style.top=(10+Math.random()*74).toFixed(1)+'%';
  el.style.setProperty('--nr',((Math.random()*26)-13).toFixed(1)+'deg');
  document.body.appendChild(el);
  setTimeout(()=>el.remove(),2050);
}
export function logChron(text, meta){const e={id:uid(),ts:stamp(),text:String(text||'')};if(meta&&typeof meta==='object'){if(meta.kind)e.kind=String(meta.kind);if(meta.refId)e.refId=String(meta.refId);if(meta.name)e.name=String(meta.name);}S.chronicleLog.unshift(e);if(S.chronicleLog.length>300)S.chronicleLog.length=300;}
export function normPwEntry(raw,isAug){
  const isLegacyBasis=!isAug&&raw?.sectionId==='umwf0mc44chn1'&&raw?.tier==='marginal'&&raw?.manualCost&&toInt(raw?.sp,0)===0&&toInt(raw?.msp,0)===0; const base=isAug?makeAugment():makePower(), tier=isLegacyBasis?'basisaktion':(PW_TIERS[raw?.tier]?raw.tier:'marginal'), def=PW_TIERS[tier], manual=isLegacyBasis?false:Boolean(raw?.manualCost);
  let useAmt=raw?.useAmt!==undefined?toInt(raw.useAmt,0):0, useRes=raw?.useRes!==undefined?String(raw.useRes):'';
  if(raw?.useAmt===undefined&&typeof raw?.useCost==='string'&&raw.useCost.trim()){const m=raw.useCost.match(/(\d+)\s*(mAP|AP|mLP|LP|BSt)/i);if(m){useAmt=+m[1];useRes=m[2].toLowerCase();}}
  if(!useRes) useAmt=0;
  let useCosts=[];
  if(Array.isArray(raw?.useCosts)){
    useCosts=raw.useCosts.filter(c=>c&&String(c.res||'').trim()).map(c=>({res:String(c.res).trim(),amt:Math.max(0,toInt(c.amt,0)),burn:Boolean(c.burn)}));
  }else if(useRes&&toInt(useAmt,0)>0){
    useCosts=[{res:String(useRes).trim(),amt:Math.max(0,toInt(useAmt,1))}];
  }
  useRes=useCosts[0]?useCosts[0].res:'';
  useAmt=useCosts[0]?useCosts[0].amt:0;
  const bh=raw?.boxH&&typeof raw.boxH==='object'?{desc:toInt(raw.boxH.desc,0),effects:toInt(raw.boxH.effects,0),rules:toInt(raw.boxH.rules,0)}:{desc:0,effects:0,rules:0};
  const col=isHex(raw?.color)?raw.color:'', bgCol=isHex(raw?.bgColor)?raw.bgColor:'', badgeCol=isHex(raw?.badgeColor)?raw.badgeColor:'', badgeIco=String(raw?.badgeIcon||'').trim().slice(0,4);
  const applyMods=raw?.applyMods!==undefined?Boolean(raw.applyMods):true;
  const VALID_BLD_MODES=['stat','skill','dyn','formula','sit','armor','dmg','regen'];
  const bldMode=VALID_BLD_MODES.includes(raw?.bldMode)?raw.bldMode:'stat';
  const bldFormTarget=raw?.bldFormTarget!==undefined&&raw?.bldFormTarget!==null?String(raw.bldFormTarget).trim():undefined;
  const bldFormExpr=raw?.bldFormExpr!==undefined&&raw?.bldFormExpr!==null?String(raw.bldFormExpr):undefined;
  const bldFormRound=raw?.bldFormRound!==undefined&&['floor','round','ceil'].includes(raw.bldFormRound)?raw.bldFormRound:undefined;
  const rawSkCntDigits=String(raw?.bldSkCnt??'').replace(/\D/g,'');
  const rawSkCntNum=rawSkCntDigits?parseInt(rawSkCntDigits,10):0;
  const bldSkCnt=String(rawSkCntNum>=1?rawSkCntNum:1);
  const bldSkKind=raw?.bldSkKind==='dis'?'dis':'adv';
  const bldSkId=String(raw?.bldSkId||'');
  const rawSitCntDigits=String(raw?.bldSitCnt??'').replace(/\D/g,'');
  const rawSitCntNum=rawSitCntDigits?parseInt(rawSitCntDigits,10):0;
  const bldSitCnt=String(rawSitCntNum>=1?rawSitCntNum:1);
  const bldSitKind=raw?.bldSitKind==='dis'?'dis':'adv';
  const bldSitLabel=String(raw?.bldSitLabel||'');
  const bldSitScope=String(raw?.bldSitScope||'all').trim()||'all';
  const bldArmorKind=raw?.bldArmorKind==='gmrp'?'gmrp':'grp';
  const bldArmorAmt=raw?.bldArmorAmt!==undefined&&raw?.bldArmorAmt!==null&&String(raw.bldArmorAmt).trim()!==''?String(raw.bldArmorAmt):'+1';
  const bldArmorAll=raw?.bldArmorAll!==undefined?Boolean(raw.bldArmorAll):true;
  const bldArmorZones=Array.isArray(raw?.bldArmorZones)?[...new Set(raw.bldArmorZones.map(z=>String(z||'').trim()).filter(Boolean))]:[];
  const bldDynVar=String(raw?.bldDynVar||'WA').trim()||'WA';
  const bldDynFactor=raw?.bldDynFactor!==undefined&&raw?.bldDynFactor!==null?String(raw.bldDynFactor):'/2';
  const bldDynRound=['floor','ceil','round'].includes(raw?.bldDynRound)?raw.bldDynRound:'';
  const bldDynTarget=['desc','effects','rules'].includes(raw?.bldDynTarget)?raw.bldDynTarget:'desc';
  const isLegacyFormat=raw?.actionSubs===undefined&&raw?.tags===undefined;
  const hasNewArrays=Array.isArray(raw?.actionSubs)||Array.isArray(raw?.tags);
  const actionSubSet=new Set();
  const tags=[], tagSeen=new Set();
  const pushActionSub=val=>{const m=findActionSub(val);if(m)actionSubSet.add(m);};
  const pushTag=val=>{
    const clean=String(val||'').trim();
    if(!clean||isReservedPwTerm(clean)) return;
    const low=clean.toLowerCase();
    if(tagSeen.has(low)) return;
    tagSeen.add(low);
    const canon=DEF_PW_TAGS.find(t=>t.toLowerCase()===low)||clean;
    tags.push(canon);
  };
  const hasArtsArr=Array.isArray(raw?.arts);
  const mainArtSet=new Set();
  const pushMainArt=val=>{const m=findMainArt(val);if(m)mainArtSet.add(m);};
  let legacyCustomArt='';
  if(hasArtsArr){
    raw.arts.forEach(pushMainArt);
  }else{
    let rawArt=String(raw?.art??raw?.kind??base.art).trim();
    if(rawArt.toLowerCase()==='ruheaktion') rawArt='';
    const mainArtMatch=findMainArt(rawArt);
    if(mainArtMatch){
      mainArtSet.add(mainArtMatch);
    }else if(isLegacyFormat){
      const artLow=rawArt.toLowerCase();
      const subFromArt=findActionSub(rawArt);
      if(artLow==='eigenschaft'){
        rawArt='';
        pushTag('Eigenschaft');
      }else if(subFromArt){
        rawArt='';
        pushActionSub(subFromArt);
      }else if(rawArt){
        legacyCustomArt=rawArt;
      }
    }else if(rawArt){
      legacyCustomArt=rawArt;
    }
  }
  let legacyKraftaktion=false;
  if(hasNewArrays){
    if(Array.isArray(raw?.actionSubs)) raw.actionSubs.forEach(v=>{
      const low=String(v||'').trim().toLowerCase();
      if(low==='ruheaktion') return;
      if(low==='kraftaktion'){ legacyKraftaktion=true; return; }
      pushActionSub(v);
    });
    if(Array.isArray(raw?.tags)) raw.tags.forEach(pushTag);
  }else if(Array.isArray(raw?.subcats)){
    raw.subcats.forEach(sc=>{
      const low=String(sc||'').trim().toLowerCase();
      if(low==='ruheaktion') return;
      if(low==='kraftaktion'){ legacyKraftaktion=true; return; }
      const subM=findActionSub(sc);
      if(subM) actionSubSet.add(subM);
      else pushTag(sc);
    });
  }else if(isAug&&!hasArtsArr&&raw?.art===undefined&&raw?.kind===undefined){
    base.tags.forEach(pushTag);
  }
  if(legacyKraftaktion&&!mainArtSet.has('Vollaktion')) mainArtSet.add('Hauptaktion');
  const arts=DEF_MAIN_ARTS.filter(a=>mainArtSet.has(a));
  const art=arts.length?arts[0]:legacyCustomArt;
  const actionSubs=DEF_ACTION_SUBS.filter(s=>actionSubSet.has(s));
  const reserved=Boolean(raw?.reserved);
  const reservedCosts=Array.isArray(raw?.reservedCosts)?raw.reservedCosts.filter(c=>c&&String(c.res||'').trim()&&toInt(c.amt,0)>0).map(c=>({res:String(c.res).trim(),amt:Math.max(0,toInt(c.amt,0))})):[];
  const normParentId=isAug?String(raw?.parentPowerId||''):'';
  const normSecId=(isAug&&normParentId)?'':String(raw?.sectionId||'');
  const actionRoll=normActionRoll(raw?.actionRoll);
  const extraRolls=Array.isArray(raw?.extraRolls)?raw.extraRolls.filter(Boolean).map(r=>({...normActionRoll(r),enabled:true})):[];
  const fxHealOn=Boolean(raw?.fxHealOn);
  const fxHealEffects=Array.isArray(raw?.fxHealEffects)?raw.fxHealEffects.filter(e=>e&&String(e.res||'').trim()).map(e=>({res:String(e.res).trim(),amt:Math.max(0,toInt(e.amt,0))})):[];
  const fxHealAskAmt=Boolean(raw?.fxHealAskAmt);
  const fxHealOverMax=Boolean(raw?.fxHealOverMax);
  const fxAoE=Boolean(raw?.fxAoE);
  const fxSelfStatuses=normTimedStatusList(raw?.fxSelfStatuses);
  const fxStatusSpecs=normStatusSpecList(raw?.fxStatusSpecs);
  const fxXferList=Array.isArray(raw?.fxXferList)&&raw.fxXferList.length
    ? normXferList(raw.fxXferList)
    : (raw?.fxXferOn ? [normXferEntry({id:'legacy_xfer',kind:raw.fxXferKind==='dis'?'dis':'adv',scope:raw.fxXferScope||'all',attrKey:raw.fxXferAttr||'',skillId:raw.fxXferSkillId||'',n:Math.max(1,toInt(raw.fxXferN,1)),situativ:Boolean(raw.fxXferSituativ),sitLabel:String(raw.fxXferSitLabel||''),durMode:'',durN:1})].filter(Boolean) : []);
  const formIds=Array.isArray(raw?.formIds)?[...new Set(raw.formIds.map(x=>String(x||'').trim()).filter(Boolean))]:[];
  const bldSkApplyTo=raw?.bldSkApplyTo==='scale'?'scale':'test';
  const isGeneric=Boolean(raw?.isGeneric);
  const genericGroup=String(raw?.genericGroup||'').trim();
  const genericCond=String(raw?.genericCond||'').trim();
  const allowDuplicate=Boolean(raw?.allowDuplicate);
  const hideSpendBtn=Boolean(raw?.hideSpendBtn);
  return {...base,...(raw||{}),id:raw?.id||uid(),templateId:String(raw?.templateId||''),color:col,bgColor:bgCol,badgeColor:badgeCol,badgeIcon:badgeIco,sectionId:normSecId,...(isAug?{parentPowerId:normParentId}:{}),collapsed:Boolean(raw?.collapsed),tier,manualCost:manual,sp:manual?toInt(raw.sp,def.sp):def.sp,msp:manual?toInt(raw.msp,def.msp):def.msp,showManual:Boolean(raw?.showManual),art,arts,artManual:Boolean(raw?.artManual),actionSubs,tags,formIds,useCosts,useAmt,useRes,reserved,reservedCosts,desc:String(raw?.desc||''),effects:String(raw?.effects??raw?.extraEffects??''),rules:String(raw?.rules||''),applyMods,bldAmt:String(raw?.bldAmt||'+1'),bldStat:String(raw?.bldStat||'LP-Max'),bldMode,...(bldFormTarget!==undefined?{bldFormTarget}:{}),...(bldFormExpr!==undefined?{bldFormExpr}:{}),...(bldFormRound!==undefined?{bldFormRound}:{}),bldSkCnt,bldSkKind,bldSkApplyTo,bldSkId,bldSitCnt,bldSitKind,bldSitLabel,bldSitScope,bldArmorKind,bldArmorAmt,bldArmorAll,bldArmorZones,bldDynVar,bldDynFactor,bldDynRound,bldDynTarget,actionRoll,extraRolls,boxH:bh,fxAoE,fxHealOn,fxHealEffects,fxHealAskAmt,fxHealOverMax,fxSelfStatuses,fxStatusSpecs,fxXferList,isGeneric,genericGroup,genericCond,allowDuplicate,hideSpendBtn};
}

function normalizeSheetObject(raw, { isForeign = false } = {}){
  const def=defaultState();
  if(!raw||typeof raw!=='object') return { sheet: def, sheetFallbackAppearance: def.appearance, sheetFallbackPalettes: [] };
  const cid=String(raw.charId||def.charId);
  const restoredTab=isForeign?(isValidTab(raw.activeTab)?raw.activeTab:def.activeTab):getSavedTabForChar(cid,raw.activeTab);
  const rawCampId=String(raw.campaignId||raw._summary?.campaignId||CLOUD.registry?.charCampaigns?.[cid]||'default').trim()||'default';
  const rawSheetType=(raw.sheetType==='enemy'||raw._summary?.sheetType==='enemy'||Boolean(CLOUD.registry?.enemyMeta?.[cid]))?'enemy':'character';
  const regEnemyMeta=CLOUD.registry?.enemyMeta?.[cid];
  const rawEnemyMeta=(raw.enemyMeta&&typeof raw.enemyMeta==='object')?raw.enemyMeta:(raw._summary?.enemyMeta&&typeof raw._summary.enemyMeta==='object'?raw._summary.enemyMeta:null);
  const chosenEnemyMeta=(regEnemyMeta&&(!rawEnemyMeta||toInt(regEnemyMeta.updatedAtMs,0)>=toInt(rawEnemyMeta.updatedAtMs,0)))?regEnemyMeta:(rawEnemyMeta||regEnemyMeta);
  const rawTh=(raw.thresholds&&typeof raw.thresholds==='object')?raw.thresholds:null;
  const normTh=rawTh?(raw.thresholdsV2===true?{
    woundLight:toInt(rawTh.woundLight,4),woundMedium:toInt(rawTh.woundMedium,7),woundHeavy:toInt(rawTh.woundHeavy,10),
    traumaLight:toInt(rawTh.traumaLight,4),traumaMedium:toInt(rawTh.traumaMedium,7),traumaHeavy:toInt(rawTh.traumaHeavy,10)
  }:{
    woundLight:toInt(rawTh.woundLight,3)+1,woundMedium:toInt(rawTh.woundMedium,6)+1,woundHeavy:toInt(rawTh.woundHeavy,9)+1,
    traumaLight:toInt(rawTh.traumaLight,3)+1,traumaMedium:toInt(rawTh.traumaMedium,6)+1,traumaHeavy:toInt(rawTh.traumaHeavy,9)+1
  }):{...def.thresholds};
  const customStatusDefs=normCustomStatusDefs(raw.customStatusDefs);
  const iniAutoMode=raw.iniAutoMode==='manual'?'manual':'deploy_only';
  const { phase: _legacyPhase, restActions: _legacyRestActions, ...rawClean } = raw;
  const sheet={...def,...rawClean,version:11,charId:cid,activeTab:restoredTab,iniAutoMode,owner:String(raw.owner||''),campaignId:rawCampId,sheetType:rawSheetType,enemyMeta:normalizeEnemyMeta(chosenEnemyMeta),cloudAutoSync:Boolean(raw.cloudAutoSync),profile:{...def.profile,...(raw.profile||{})},secondary:normSecondaryObj(raw.secondary,def.secondary),secFormulas:normSecFormulas(raw.secFormulas),customRes:{...def.customRes,...(raw.customRes||{}),mod:toInt(raw.customRes?.mod,0)},statusCollapsed:Boolean(raw.statusCollapsed),customStatusDefs,statusEffects:normStatusEffects(raw.statusEffects,customStatusDefs),inspiration:Math.max(0,toInt(raw.inspiration,0)),inspirationActive:Boolean(raw.inspirationActive),thresholds:normTh,thresholdsV2:true,wounds:normWoundsList(raw.wounds),combatNotes:{...def.combatNotes,...(raw.combatNotes||{})},progression:{...def.progression,...(raw.progression||{})},bio:{...def.bio,...(raw.bio||{})},equipNotes:raw.equipNotes??raw.equipFreeNotes??''};
  sheet.preparations=Array.isArray(raw.preparations)
    ?raw.preparations.filter(p=>p&&typeof p==='object').map(p=>{
        const kind=['attr','skill','action'].includes(p.kind)?p.kind:'action';
        const attrKey=(kind==='attr'&&ATTRS.some(a=>a.k===p.attrKey))?p.attrKey:'';
        const skillId=kind==='skill'?String(p.skillId||'').trim():'';
        const skillName=kind==='skill'?String(p.skillName||'').trim():'';
        const actionText=kind==='action'?String(p.actionText||'').trim().slice(0,120):'';
        const powerId=kind==='action'?String(p.powerId||'').trim():'';
        const actionTier=kind==='action'?(p.actionTier==='basisaktion'?'basisaktion':(p.actionTier==='learned'?'learned':'')):'';
        const defN=kind==='attr'?1:(kind==='skill'?2:(actionTier==='basisaktion'?1:2));
        return {id:String(p.id||'').trim()||uid(),kind,attrKey,skillId,skillName,actionText,powerId,actionTier,n:Math.max(0,Math.min(10,toInt(p.n,defN)))};
      }).filter(p=>p.kind==='action'||(p.kind==='attr'&&p.attrKey)||(p.kind==='skill'&&(p.skillId||p.skillName)))
    :[];
  if(!isHex(sheet.customRes.color)) sheet.customRes.color='#c084fc';
  sheet.secondary.lpRegenOvr=sheet.secondary.lpRegenOvr!==undefined&&sheet.secondary.lpRegenOvr!==null&&String(sheet.secondary.lpRegenOvr).trim()!==''?String(Math.max(0,toInt(sheet.secondary.lpRegenOvr,5))):'';
  sheet.secondary.mlpRegenOvr=sheet.secondary.mlpRegenOvr!==undefined&&sheet.secondary.mlpRegenOvr!==null&&String(sheet.secondary.mlpRegenOvr).trim()!==''?String(Math.max(0,toInt(sheet.secondary.mlpRegenOvr,5))):'';
  {
    const rawSz=(raw.charSize&&typeof raw.charSize==='object')?raw.charSize:{};
    const szLvl=toInt(rawSz.level,0);
    const szOvr=rawSz.ovr!==undefined&&rawSz.ovr!==null&&String(rawSz.ovr).trim()!==''?String(toInt(rawSz.ovr,szLvl)):'';
    const seenSz=new Map();
    if(Array.isArray(rawSz.customLevels)){
      rawSz.customLevels.forEach(x=>{
        if(!x||typeof x!=='object') return;
        const lv=toInt(x.level,NaN), lb=String(x.label||'').trim();
        if(Number.isFinite(lv)&&lb) seenSz.set(lv,{level:lv,label:lb});
      });
    }
    sheet.charSize={level:szLvl,ovr:szOvr,customLevels:[...seenSz.values()].sort((a,b)=>a.level-b.level)};
  }
  sheet.extraSecList=Array.isArray(raw.extraSecList)?raw.extraSecList.filter(x=>x&&typeof x==='object').map((x,i)=>({id:x.id||uid(),name:String(x.name||`Ressource ${i+1}`),current:toInt(x.current,3),max:toInt(x.max,3),mod:toInt(x.mod,0),color:isHex(x.color)?x.color:(COL_PRESETS[(i+6)%COL_PRESETS.length]||'#34d399')})):[];
  sheet.attrColors={...DEF_ATTR_COLS}; if(raw.attrColors) Object.keys(DEF_ATTR_COLS).forEach(k=>{if(isHex(raw.attrColors[k]))sheet.attrColors[k]=raw.attrColors[k];});
  sheet.secColors={...DEF_SEC_COLS}; if(raw.secColors) Object.keys(DEF_SEC_COLS).forEach(k=>{if(isHex(raw.secColors[k]))sheet.secColors[k]=raw.secColors[k];});
  sheet.artList=[...DEF_MAIN_ARTS];
  sheet.actionSubList=[...DEF_ACTION_SUBS];
  const rawTagSrc=Array.isArray(raw.pwTagList)?raw.pwTagList:(Array.isArray(raw.subcatList)?raw.subcatList:[]);
  sheet.pwTagList=sortAlpha([...DEF_PW_TAGS,...rawTagSrc].filter(t=>!isReservedPwTerm(t)));
  sheet.useResList=Array.isArray(raw.useResList)&&raw.useResList.length?[...new Set(raw.useResList.map(x=>String(x).trim()).filter(Boolean))]:[...DEF_USERES];
  {
    const rawDt=Array.isArray(raw.dmgTypeList)&&raw.dmgTypeList.length?raw.dmgTypeList:DEF_DMG_TYPES;
    const seenDt=new Set(), mergedDt=[];
    rawDt.forEach(t=>{const c=String(t||'').trim();if(!c)return;const l=c.toLowerCase();if(!seenDt.has(l)){seenDt.add(l);mergedDt.push(c);}});
    sheet.dmgTypeList=mergedDt.length?mergedDt:[...DEF_DMG_TYPES];
  }
  {
    const rawMlpDt=Array.isArray(raw.mlpDmgTypeList)&&raw.mlpDmgTypeList.length?raw.mlpDmgTypeList:DEF_MLP_DMG_TYPES;
    const seenMlpDt=new Set(), mergedMlpDt=[];
    rawMlpDt.forEach(t=>{const c=String(t||'').trim();if(!c)return;const l=c.toLowerCase();if(!seenMlpDt.has(l)){seenMlpDt.add(l);mergedMlpDt.push(c);}});
    sheet.mlpDmgTypeList=mergedMlpDt.length?mergedMlpDt:[...DEF_MLP_DMG_TYPES];
  }
  sheet.customStats=Array.isArray(raw.customStats)?sortAlpha(raw.customStats):[];
  const mergeDefTags=(rawArr,defArr)=>{const b=Array.isArray(rawArr)?rawArr.filter(t=>t&&String(t.name||'').trim()):[];(defArr||[]).forEach(d=>{if(!b.some(t=>String(t.name).trim().toLowerCase()===d.name.toLowerCase()))b.push({...d});});return sortTagDefs(b);};
  sheet.weaponTagList=mergeDefTags(raw.weaponTagList,DEF_WEAPON_TAGS);
  sheet.armorTagList=sortTagDefs(mergeDefTags(raw.armorTagList,DEF_ARMOR_TAGS).map(normArmorTagDef).filter(Boolean));
  sheet.ammoTagList=Array.isArray(raw.ammoTagList)?sortTagDefs(raw.ammoTagList):[];
  const sheetPalMap=new Map(normalizeCustomPalettesList(Array.isArray(raw.customPalettes)?raw.customPalettes:[]).map(p=>[p.id,p]));
  const ap=(raw.appearance&&typeof raw.appearance==='object')?raw.appearance:{};
  const apDark=ap.dark!==undefined?Boolean(ap.dark):true;
  const migAp=migrateLegacyThemeSheet(ap,apDark,sheetPalMap,{allowDefaultAzMigration:Boolean(ap.global&&typeof ap.global==='object'&&ap.global.palette)});
  const migApLobby=migrateLegacyPaletteSlot(ap.lobby,apDark,sheetPalMap,{allowDefaultAzMigration:false});
  const initSheetPals=[...sheetPalMap.values()];
  const sheetFallbackAppearance={
    dark:apDark,
    mode:migAp.mode==='perTab'?'perTab':'global',
    editScope:(ap.editScope==='lobby'||TABS.some(t=>t.id===ap.editScope))?ap.editScope:'attributes',
    global:normalizeThemeSlot(migAp.global,initSheetPals),
    lobby:normalizeThemeSlot(migApLobby,initSheetPals),
    tabs:{}
  };
  TABS.forEach(t=>{sheetFallbackAppearance.tabs[t.id]=normalizeThemeSlot(migAp.tabs?.[t.id],initSheetPals);});
  sheet.appearance=clone(sheetFallbackAppearance);
  sheet.attributes={};
  ATTRS.forEach(a=>{
    const inc=raw.attributes?.[a.k]||{}, rawHi=Array.isArray(inc.tr)?inc.tr.lastIndexOf(true):-1, hi=Math.min(TR_DEFS.length-1,rawHi);
    const trSp=TR_DEFS.map((_,i)=>{const x=Array.isArray(inc.trSp)&&i<inc.trSp.length?inc.trSp[i]:null;return x===null||x===undefined||x===''?null:toInt(x,0);});
    const trMsp=TR_DEFS.map((_,i)=>{const x=Array.isArray(inc.trMsp)&&i<inc.trMsp.length?inc.trMsp[i]:null;return x===null||x===undefined||x===''?null:toInt(x,0);});
    const trNotes=TR_DEFS.map((_,i)=>(Array.isArray(inc.trNotes)&&i<inc.trNotes.length)?String(inc.trNotes[i]??''):'');
    sheet.attributes[a.k]={vw:toInt(inc.vw,20),pot:toInt(inc.pot,0),mod:toInt(inc.mod,0),tr:TR_DEFS.map(b=>b.i<=hi),trNotes,trSp,trMsp};
  });
  sheet.skillSections=Array.isArray(raw.skillSections)?raw.skillSections.map(sec=>({id:sec?.id||uid(),name:String(sec?.name||'Sektion'),color:isHex(sec?.color)?sec.color:'',bgColor:isHex(sec?.bgColor)?sec.bgColor:'',badgeColor:isHex(sec?.badgeColor)?sec.badgeColor:'',badgeIcon:String(sec?.badgeIcon||'').trim().slice(0,4),collapsed:Boolean(sec?.collapsed),filterAttr:String(sec?.filterAttr||''),parentSectionId:String(sec?.parentSectionId||'')})):[];
  sanitizeSecHierarchy(sheet.skillSections);
  const calcAutoSk=(cat,r)=>{
    if(typeof hooks.calcAutoSkCost==='function') return hooks.calcAutoSkCost(cat,r);
    const c=SK_CATS[cat]||SK_CATS.fundamental;
    let sp=0;
    for(let i=1;i<=r;i++) sp+=(c.s[i]||0);
    return {sp,msp:(cat==='grandios'&&r>=4)?1:0};
  };
  sheet.skills=Array.isArray(raw.skills)?raw.skills.map(sk=>{
    const category=SK_CATS[sk.category]?sk.category:'fundamental', rank=Math.max(0,Math.min(4,toInt(sk.rank,1))), auto=calcAutoSk(category,rank);
    let manualCost=Boolean(sk.manualCost), customSp=sk.customSp!==undefined&&sk.customSp!==null?toInt(sk.customSp,auto.sp):auto.sp, customMsp=sk.customMsp!==undefined&&sk.customMsp!==null?toInt(sk.customMsp,auto.msp):auto.msp;
    if(sk.manualCost===undefined&&toInt(sk.spAdjust,0)!==0){manualCost=true;customSp=Math.max(0,auto.sp+toInt(sk.spAdjust,0));}
    const hasBonOvr=sk.bonusOvr!==undefined&&sk.bonusOvr!==null&&String(sk.bonusOvr).trim()!=='';
    const bonusOvr=hasBonOvr?String(toInt(sk.bonusOvr,0)):'';
    const sectionId=sk.sectionId&&sheet.skillSections.some(s=>s.id===sk.sectionId)?String(sk.sectionId):'';
    return {id:sk.id||uid(),name:String(sk.name||'Fertigkeit'),color:isHex(sk.color)?sk.color:'',bgColor:isHex(sk.bgColor)?sk.bgColor:'',badgeColor:isHex(sk.badgeColor)?sk.badgeColor:'',badgeIcon:String(sk.badgeIcon||'').trim().slice(0,4),linkedAttr:ATTRS.some(a=>a.k===sk.linkedAttr)?sk.linkedAttr:'PR',category,rank,bonusOvr,sectionId,manualCost,customSp,customMsp,notes:String(sk.notes||'')};
  }):[];
  sheet.powerSections=Array.isArray(raw.powerSections)?raw.powerSections.map(sec=>({id:sec?.id||uid(),name:String(sec?.name||'Sektion'),color:isHex(sec?.color)?sec.color:'',bgColor:isHex(sec?.bgColor)?sec.bgColor:'',badgeColor:isHex(sec?.badgeColor)?sec.badgeColor:'',badgeIcon:String(sec?.badgeIcon||'').trim().slice(0,4),collapsed:Boolean(sec?.collapsed),filterArt:findMainArt(sec?.filterArt),parentSectionId:String(sec?.parentSectionId||'')})):[];
  sanitizeSecHierarchy(sheet.powerSections);
  const parseChips=(txt)=>typeof hooks.getAllParsedEffectChips==='function'?hooks.getAllParsedEffectChips(txt,sheet):[];
  sheet.powers=Array.isArray(raw.powers)?raw.powers.map(p=>normPwEntry(p,false)):[];
  sheet.powers.forEach(p=>{if(p.sectionId&&!sheet.powerSections.some(s=>s.id===p.sectionId))p.sectionId='';if(raw.version<11&&parseChips(p.effects).length)p.applyMods=true;});
  sheet.augments=Array.isArray(raw.augments)?raw.augments.map(a=>normPwEntry(a,true)):[];
  sheet.augments.forEach(a=>{if(raw.version<11&&parseChips(a.effects).length)a.applyMods=true;});
  const usedPwTags=[...sheet.powers,...sheet.augments].flatMap(it=>Array.isArray(it.tags)?it.tags:[]).filter(t=>!isReservedPwTerm(t));
  if(usedPwTags.length){sheet.pwTagList=sortAlpha([...sheet.pwTagList,...usedPwTags]);}
  const usedPwDmgTypes=[...sheet.powers,...sheet.augments].flatMap(it=>{
    const ar=it?.actionRoll;
    if(!ar?.replaceDmgType) return [];
    const arr=Array.isArray(ar.dmgTypes)&&ar.dmgTypes.length?ar.dmgTypes:(ar.dmgType?[ar.dmgType]:[]);
    return arr.map(t=>String(t||'').trim()).filter(Boolean);
  });
  if(usedPwDmgTypes.length){
    const seenDt2=new Set(sheet.dmgTypeList.map(x=>x.toLowerCase()));
    usedPwDmgTypes.forEach(dt=>{if(!seenDt2.has(dt.toLowerCase())){seenDt2.add(dt.toLowerCase());sheet.dmgTypeList.push(dt);}});
  }
  const usedMlpDmgTypes=[...sheet.powers,...sheet.augments].flatMap(it=>{
    const ar=it?.actionRoll;
    if(!ar?.replaceDmgTypeMlp) return [];
    return (Array.isArray(ar.dmgTypesMlp)?ar.dmgTypesMlp:[]).map(t=>String(t||'').trim()).filter(Boolean);
  });
  if(usedMlpDmgTypes.length){
    const seenMdt2=new Set(sheet.mlpDmgTypeList.map(x=>x.toLowerCase()));
    usedMlpDmgTypes.forEach(dt=>{if(!seenMdt2.has(dt.toLowerCase())){seenMdt2.add(dt.toLowerCase());sheet.mlpDmgTypeList.push(dt);}});
  }
  const slotCnt={};
  sheet.augments.forEach(ag=>{
    if(!ag.parentPowerId&&ag.parentPower){const m=sheet.powers.find(p=>p.name&&p.name.toLowerCase()===String(ag.parentPower).toLowerCase());if(m)ag.parentPowerId=m.id;}
    if(ag.parentPowerId&&!sheet.powers.some(p=>p.id===ag.parentPowerId)) ag.parentPowerId='';
    if(ag.parentPowerId){slotCnt[ag.parentPowerId]=(slotCnt[ag.parentPowerId]||0)+1;if(slotCnt[ag.parentPowerId]>3)ag.parentPowerId='';}
    if(ag.parentPowerId){ag.sectionId='';}
    else{ag.sectionId=(ag.sectionId&&sheet.powerSections.some(s=>s.id===ag.sectionId))?String(ag.sectionId):'';}
  });
  if(!Array.isArray(sheet.movements)||!sheet.movements.length) sheet.movements=def.movements;
  sheet.movements=sheet.movements.map(mv=>({id:mv?.id||uid(),type:String(mv?.type||'Bewegung'),base:mv?.base??5,ovr:mv?.ovr!==undefined&&mv?.ovr!==null?String(mv.ovr):''}));
  sheet.bst=raw.bst!==undefined?toInt(raw.bst,1):1;
  const autoBst=typeof hooks.getBstAuto==='function'?hooks.getBstAuto(sheet):Math.max(0,Math.floor(toFlt(sheet.movements?.[0]?.base,5)/5));
  if(raw.bstOvr===undefined){
    const oldBst=toInt(raw.bst,0);
    sheet.bstOvr=(oldBst!==0&&oldBst!==1)?String(toInt(raw.bst,1)):'';
  }else{
    sheet.bstOvr=raw.bstOvr!==null&&String(raw.bstOvr).trim()!==''?String(toInt(raw.bstOvr,autoBst)):'';
  }
  if(!Array.isArray(sheet.hitZones)||!sheet.hitZones.length) sheet.hitZones=def.hitZones;
  sheet.hitZones=sheet.hitZones.map(hz=>{
    const zName=String(hz?.zone||'').trim();
    const defMatch=DEF_HZ.find(d=>d.zone.toLowerCase()===zName.toLowerCase());
    const rawSubs=Array.isArray(hz?.subZones)
      ?hz.subZones.filter(sz=>sz&&typeof sz==='object').map(sz=>({id:String(sz.id||'').trim()||uid(),range:String(sz.range??'01 - 50'),zone:String(sz.zone??'')}))
      :(defMatch?clone(defMatch.subZones):[]);
    const rawSz=String(hz?.size??'').trim().toLowerCase();
    const defSz=defMatch?defMatch.size:(/(rumpf|torso|körper|brust|bauch|oberkörper)/.test(zName.toLowerCase())?'groß':/(kopf|gesicht|hals|hand|hände|fuß|füße|auge)/.test(zName.toLowerCase())?'klein':'normal');
    const normSz=(rawSz==='groß'||rawSz==='gross'||rawSz==='large'||rawSz==='g')?'groß':(rawSz==='klein'||rawSz==='small'||rawSz==='k')?'klein':(rawSz==='normal'||rawSz==='mittel'||rawSz==='medium'||rawSz==='m'||rawSz==='n')?'normal':defSz;
    return {id:String(hz?.id||'').trim()||uid(),range:String(hz?.range??'01 - 10'),zone:zName||'Zone',size:normSz,armor:String(hz?.armor??''),subZones:rawSubs};
  });
  sheet.lastSubHzRoll=raw.lastSubHzRoll!==undefined&&raw.lastSubHzRoll!==null?toInt(raw.lastSubHzRoll,null):null;
  sheet.lastSubHzZone=String(raw.lastSubHzZone||'');
  if(!Array.isArray(sheet.chronicleLog)) sheet.chronicleLog=def.chronicleLog;
  const rawChrOrd=Array.isArray(raw.chrSecOrder)?raw.chrSecOrder.filter(k=>DEF_CHR_SEC_ORDER.includes(k)):[];
  sheet.chrSecOrder=[...new Set([...rawChrOrd,...DEF_CHR_SEC_ORDER])];
  sheet.chrSecMeta={};
  DEF_CHR_SEC_ORDER.forEach(k=>{const cm=raw.chrSecMeta?.[k]||{};sheet.chrSecMeta[k]={collapsed:Boolean(cm.collapsed),color:isHex(cm.color)?cm.color:'',bgColor:isHex(cm.bgColor)?cm.bgColor:'',badgeColor:isHex(cm.badgeColor)?cm.badgeColor:'',badgeIcon:String(cm.badgeIcon||'').trim().slice(0,4)};});
  sheet.chrTrExpanded=raw.chrTrExpanded&&typeof raw.chrTrExpanded==='object'?{...raw.chrTrExpanded}:{};
  const rawOrd=Array.isArray(raw.equipSecOrder)?raw.equipSecOrder.filter(k=>DEF_EQ_SEC_ORDER.includes(k)):[];
  sheet.equipSecOrder=[...new Set([...rawOrd,...DEF_EQ_SEC_ORDER])];
  sheet.equipSecMeta={};
  DEF_EQ_SEC_ORDER.forEach(k=>{const im=raw.equipSecMeta?.[k]||{};sheet.equipSecMeta[k]={collapsed:Boolean(im.collapsed),color:isHex(im.color)?im.color:'',bgColor:isHex(im.bgColor)?im.bgColor:'',badgeColor:isHex(im.badgeColor)?im.badgeColor:'',badgeIcon:String(im.badgeIcon||'').trim().slice(0,4)};});
  const normTags=arr=>Array.isArray(arr)?arr.filter(t=>t&&(t.name||typeof t==='string')).map(t=>typeof t==='string'?{name:t,x:'1'}:{name:String(t.name),x:String(t.x??'1')}):[];
  sheet.weapons=Array.isArray(raw.weapons)?raw.weapons.map(w=>{const {flutToEbbe:_legacyFlut,...wRest}=(w&&typeof w==='object'?w:{});const wTags=normTags(w?.tags),hasMas=isWeaponMassiv({tags:wTags}),wType=normWeaponType(w?.wType),wAttr=hasMas?'ST':(ATTRS.some(a=>a.k===w?.wAttr)?w.wAttr:'PR'),skillId=(w?.skillId&&sheet.skills.some(s=>s.id===w.skillId))?String(w.skillId):'',dmgPool=normDmgPool(w?.dmgPool),dmgType=normDmgType(w?.dmgType),dmgMlpBonus=w?.dmgMlpBonus!==undefined&&w?.dmgMlpBonus!==null?String(w.dmgMlpBonus):'0',dmgApBonus=w?.dmgApBonus!==undefined&&w?.dmgApBonus!==null?String(w.dmgApBonus):'0',dmgMapBonus=w?.dmgMapBonus!==undefined&&w?.dmgMapBonus!==null?String(w.dmgMapBonus):'0',dmgTypesMlp=normDmgTypeNameList(w?.dmgTypesMlp),blockZone=String(w?.blockZone||'').trim(),hand=['main','off','both','none'].includes(w?.hand)?w.hand:(w?.grip==='2h'?'both':''),grip=hand==='none'?'':(w?.grip==='1h'||w?.grip==='2h'?w.grip:''),equipped=w?.equipped!==undefined?Boolean(w.equipped):true;return {...makeWeapon(wType),...wRest,id:w?.id||uid(),color:isHex(w?.color)?w.color:'',bgColor:isHex(w?.bgColor)?w.bgColor:'',collapsed:Boolean(w?.collapsed),equipped,hand,img:String(w?.img||''),wType,wAttr,skillId,grip,ammoId:String(w?.ammoId||''),dmgPool,dmgType,dmgMlpBonus,dmgApBonus,dmgMapBonus,dmgTypesMlp,blockZone,dmgCut:String(w?.dmgCut??'0'),dmgPierce:String(w?.dmgPierce??'0'),dmgImpact:String(w?.dmgImpact??'0'),customDmg:normEqCustomVals(w?.customDmg),tags:wTags,eqMods:normEqMods(w?.eqMods),inflictStatuses:normStatusSpecList(w?.inflictStatuses),notes:String(w?.notes||'')};}):def.weapons;
  const hzCanon=sheet.hitZones.map(z=>String(z?.zone||'').trim()).filter(Boolean);
  const hzSubCanon=sheet.hitZones.flatMap(z=>(Array.isArray(z?.subZones)?z.subZones:[]).map(sz=>{const zn=String(z?.zone||'').trim(), sn=String(sz?.zone||'').trim();return (zn&&sn)?`${zn}: ${sn}`:'';}).filter(Boolean));
  const canonZone=z=>{const cl=String(z||'').trim();if(!cl)return '';const hit=hzCanon.find(h=>h.toLowerCase()===cl.toLowerCase())||hzSubCanon.find(h=>h.toLowerCase()===cl.toLowerCase());return hit||cl;};
  const isStdOrSubZone=c=>hzCanon.some(h=>h.toLowerCase()===c.toLowerCase())||hzSubCanon.some(h=>h.toLowerCase()===c.toLowerCase());
  sheet.armors=Array.isArray(raw.armors)?raw.armors.map(ar=>{const {customZones:_legacyCz,flutToEbbe:_legacyArFlut,...arRest}=(ar&&typeof ar==='object'?ar:{});const zns=[],exZ=[];const addU=(arr,val)=>{const c=canonZone(val);if(c&&!arr.some(x=>x.toLowerCase()===c.toLowerCase()))arr.push(c);return c;};(Array.isArray(ar?.zones)?ar.zones:[]).forEach(z=>addU(zns,z));(Array.isArray(ar?.extraZones)?ar.extraZones:[]).forEach(z=>{const c=canonZone(z);if(c&&!isStdOrSubZone(c))addU(exZ,c);});String(_legacyCz||'').split(/[,;]+/).map(s=>s.trim()).filter(Boolean).forEach(cz=>{const c=addU(zns,cz);if(c&&!isStdOrSubZone(c))addU(exZ,c);});const arType=normArmorType(ar?.arType),hand=['main','off','both','none'].includes(ar?.hand)?ar.hand:'',noPrimaryBlockZone=Boolean(ar?.noPrimaryBlockZone),wAttr=ATTRS.some(a=>a.k===ar?.wAttr)?ar.wAttr:'ST',skillId=(ar?.skillId&&sheet.skills.some(s=>s.id===ar.skillId))?String(ar.skillId):'',dmgPool=normDmgPool(ar?.dmgPool),dmgMlpBonus=ar?.dmgMlpBonus!==undefined&&ar?.dmgMlpBonus!==null?String(ar.dmgMlpBonus):'0',dmgApBonus=ar?.dmgApBonus!==undefined&&ar?.dmgApBonus!==null?String(ar.dmgApBonus):'0',dmgMapBonus=ar?.dmgMapBonus!==undefined&&ar?.dmgMapBonus!==null?String(ar.dmgMapBonus):'0',rawBm=ar?.blockMod!==undefined&&ar?.blockMod!==null?String(ar.blockMod).trim():'',blockMod=!rawBm?'0':(/^[+-]?\d+$/.test(rawBm)?String(Math.max(-10,Math.min(10,parseInt(rawBm,10)))):rawBm),blockZones=parseBlockZonesList(Array.isArray(ar?.blockZones)&&ar.blockZones.length?ar.blockZones:ar?.blockZone),blockZone=blockZones.join(', ');return {...makeArmor(arType),...arRest,id:ar?.id||uid(),arType,hand,noPrimaryBlockZone,color:isHex(ar?.color)?ar.color:'',bgColor:isHex(ar?.bgColor)?ar.bgColor:'',collapsed:Boolean(ar?.collapsed),equipped:ar?.equipped!==undefined?Boolean(ar.equipped):true,img:String(ar?.img||''),grp:String(ar?.grp??'0'),protCut:String(ar?.protCut??'0'),protPierce:String(ar?.protPierce??'0'),protImpact:String(ar?.protImpact??'0'),mentalProt:String(ar?.mentalProt??'0'),customProt:normEqCustomVals(ar?.customProt),zones:zns,extraZones:exZ,blockMod,blockZone,blockZones,wAttr,skillId,dmgPool,dmgMlpBonus,dmgApBonus,dmgMapBonus,dmgCut:String(ar?.dmgCut??'0'),dmgPierce:String(ar?.dmgPierce??'0'),dmgImpact:String(ar?.dmgImpact??'0'),customDmg:normEqCustomVals(ar?.customDmg),tags:normTags(ar?.tags),eqMods:normEqMods(ar?.eqMods),inflictStatuses:normStatusSpecList(ar?.inflictStatuses),notes:String(ar?.notes||'')};}):def.armors;
  sheet.ammos=Array.isArray(raw.ammos)?raw.ammos.map(am=>({...makeAmmo(),...(am||{}),id:am?.id||uid(),color:isHex(am?.color)?am.color:'',bgColor:isHex(am?.bgColor)?am.bgColor:'',collapsed:Boolean(am?.collapsed),img:String(am?.img||''),qty:Math.max(0,toInt(am?.qty,20)),dmgType:normDmgType(am?.dmgType),dmgCut:String(am?.dmgCut??'0'),dmgPierce:String(am?.dmgPierce??'0'),dmgImpact:String(am?.dmgImpact??'0'),customDmg:normEqCustomVals(am?.customDmg),tags:normTags(am?.tags),inflictStatuses:normStatusSpecList(am?.inflictStatuses),notes:String(am?.notes||'')})):[];
  sheet.ammoPanel=raw.ammoPanel===true?true:raw.ammoPanel===false?false:sheet.ammos.length>0;
  const validAmmoIds=new Set(sheet.ammos.map(a=>a.id));
  sheet.weapons.forEach(w=>{
    if(w.ammoId&&!validAmmoIds.has(w.ammoId)) w.ammoId='';
    if(w.magCfg&&typeof w.magCfg==='object'){
      const defCap=Math.max(1,Math.min(999,toInt(w.magCfg.cap,6)));
      const mags=Array.isArray(w.magCfg.mags)?w.magCfg.mags.filter(m=>m&&typeof m==='object').slice(0,50).map((m,idx)=>{
        const cap=Math.max(1,Math.min(999,toInt(m.cap,defCap)));
        const count=Math.max(0,Math.min(cap,toInt(m.count,cap)));
        const dId=String(m.defaultAmmoId||'').trim();
        const ovr={};
        if(m.slotOverrides&&typeof m.slotOverrides==='object'){
          Object.entries(m.slotOverrides).forEach(([sk,sv])=>{
            const sn=toInt(sk,0), aid=String(sv||'').trim();
            if(sn>=1&&sn<=cap&&aid&&validAmmoIds.has(aid)) ovr[String(sn)]=aid;
          });
        }
        return {
          id:String(m.id||'').trim()||uid(),
          name:String(m.name||'').trim()||`Magazin #${idx+1}`,
          cap,count,
          defaultAmmoId:dId&&validAmmoIds.has(dId)?dId:'',
          slotOverrides:ovr,
          slotsOpen:Boolean(m.slotsOpen)
        };
      }):[];
      let actId=String(w.magCfg.activeMagId||'').trim();
      if(actId&&!mags.some(m=>m.id===actId)) actId='';
      if(!actId&&mags.length) actId=mags[0].id;
      w.magCfg={
        enabled:Boolean(w.magCfg.enabled),
        cap:defCap,
        autoSyncAmmo:w.magCfg.autoSyncAmmo!==undefined?Boolean(w.magCfg.autoSyncAmmo):true,
        activeMagId:actId,
        expanded:w.magCfg.expanded!==undefined?Boolean(w.magCfg.expanded):true,
        mags
      };
    }
  });
  sheet.invSections=Array.isArray(raw.invSections)?raw.invSections.map(sec=>({id:sec?.id||uid(),name:String(sec?.name||'Neuer Beutel'),color:isHex(sec?.color)?sec.color:'',bgColor:isHex(sec?.bgColor)?sec.bgColor:'',badgeColor:isHex(sec?.badgeColor)?sec.badgeColor:'',badgeIcon:String(sec?.badgeIcon||'').trim().slice(0,4),collapsed:Boolean(sec?.collapsed),parentSectionId:String(sec?.parentSectionId||'')})):[];
  sanitizeSecHierarchy(sheet.invSections);
  sheet.inventory=Array.isArray(raw.inventory)?raw.inventory.map(it=>{
    const sid=(it?.sectionId&&sheet.invSections.some(s=>s.id===it.sectionId))?String(it.sectionId):'';
    const rawLnk=(it?.linkedEq&&typeof it.linkedEq==='object'&&['weapon','armor','ammo'].includes(it.linkedEq.kind)&&String(it.linkedEq.id||'').trim())
      ?{kind:it.linkedEq.kind,id:String(it.linkedEq.id).trim()}
      :null;
    const consumeEffects=Array.isArray(it?.consumeEffects)?it.consumeEffects.filter(e=>e&&String(e.res||'').trim()).map(e=>({res:String(e.res).trim(),amt:Math.max(0,toInt(e.amt,0))})):[];
    const consumeStatuses=normTimedStatusList(it?.consumeStatuses);
    const maxCharges=Math.max(1,toInt(it?.maxCharges,Math.max(1,toInt(it?.charges,1))));
    const charges=Math.max(0,toInt(it?.charges,maxCharges));
    return {...makeInvItem(sid),...(it||{}),id:it?.id||uid(),color:isHex(it?.color)?it.color:'',bgColor:isHex(it?.bgColor)?it.bgColor:'',collapsed:Boolean(it?.collapsed),equipped:Boolean(it?.equipped),img:String(it?.img||''),name:String(it?.name||''),category:String(it?.category||'Inventar'),qty:String(it?.qty??'1'),notes:String(it?.notes||''),sectionId:sid,linkedEq:rawLnk,eqMods:normEqMods(it?.eqMods),consumable:Boolean(it?.consumable),charges,maxCharges,unlimitedCharges:Boolean(it?.unlimitedCharges),consumeOverMax:Boolean(it?.consumeOverMax),consumeEffects,consumeStatuses};
  }):def.inventory;
  syncEquipmentToInventory(sheet);
  sheet.bioImages=Array.isArray(raw.bioImages)?raw.bioImages.filter(im=>im&&im.url).map(im=>({id:im.id||uid(),url:String(im.url),caption:String(im.caption||'')})):[];
  sheet.bioBoxH={...def.bioBoxH,...(raw.bioBoxH&&typeof raw.bioBoxH==='object'?raw.bioBoxH:{})};
  const rawFolders=Array.isArray(raw.campNoteFolders)?raw.campNoteFolders:[];
  const sysPriv=rawFolders.find(f=>f&&f.id==='cf_private');
  const sysPub=rawFolders.find(f=>f&&f.id==='cf_public');
  const customFolders=rawFolders.filter(f=>f&&f.id&&f.id!=='cf_private'&&f.id!=='cf_public').map(f=>({
    id:String(f.id),
    name:String(f.name||'Kapitel').trim()||'Kapitel',
    isPublic:Boolean(f.isPublic),
    collapsed:Boolean(f.collapsed),
    isSystem:false
  }));
  sheet.campNoteFolders=[
    {id:'cf_private',name:String(sysPriv?.name||'🔒 Private Notizen'),isPublic:false,collapsed:Boolean(sysPriv?.collapsed),isSystem:true},
    {id:'cf_public',name:String(sysPub?.name||'🌐 Öffentliche Notizen'),isPublic:true,collapsed:Boolean(sysPub?.collapsed),isSystem:true},
    ...customFolders
  ];
  const validFolderIds=new Set(sheet.campNoteFolders.map(f=>f.id));
  if(Array.isArray(raw.campaignNotes)&&raw.campaignNotes.length){
    sheet.campaignNotes=raw.campaignNotes.map(n=>{
      const isPub=Boolean(n?.isPublic||n?.id==='cn_public');
      let fid=String(n?.folderId||'').trim();
      if(!validFolderIds.has(fid)){
        fid=isPub?'cf_public':'cf_private';
      }else{
        const fObj=sheet.campNoteFolders.find(f=>f.id===fid);
        if(fObj&&fObj.isSystem) fid=isPub?'cf_public':'cf_private';
      }
      return {
        id:n?.id||uid(),
        title:String(n?.title||(isPub?'Öffentliche Notiz':'Notiz')),
        content:String(n?.content||''),
        isPublic:isPub,
        folderId:fid,
        updatedAt:String(n?.updatedAt||'')
      };
    });
  }else if(typeof raw.campaignNotes==='string'&&raw.campaignNotes.trim()){
    sheet.campaignNotes=[{id:'cn_main',title:'Allgemein',content:raw.campaignNotes,isPublic:false,folderId:'cf_private',updatedAt:''}];
  }else{
    sheet.campaignNotes=[
      {id:'cn_main',title:'Allgemein',content:'',isPublic:false,folderId:'cf_private',updatedAt:''},
      {id:'cn_public',title:'Öffentliche Notiz',content:'',isPublic:true,folderId:'cf_public',updatedAt:''}
    ];
  }
  if(!sheet.campaignNotes.some(n=>n.id===sheet.activeCampNoteId)) sheet.activeCampNoteId=sheet.campaignNotes[0].id;
  sheet.activeFx=Array.isArray(raw.activeFx)?raw.activeFx.filter(f=>f&&f.powerId).map(f=>({id:String(f.id||uid()),powerId:String(f.powerId),kind:String(f.kind||'power'),name:String(f.name||'Effekt'),mode:VALID_FX_MODES.includes(f.mode)?f.mode:'phases',left:Math.max(0,toInt(f.left,0)),durOwner:f.durOwner==='caster'?'caster':'target',casterCharId:String(f.casterCharId||''),dmg:toInt(f.dmg,0),dmgName:String(f.dmgName||''),fromIni:Boolean(f.fromIni),xfer:Boolean(f.xfer),adv:normFxAdv(f.adv),...(Array.isArray(f.statusEffects)&&f.statusEffects.length?{statusEffects:f.statusEffects.filter(s=>s&&String(s.k||'').trim()).map(s=>({k:String(s.k),stacks:Math.max(1,toInt(s.stacks,1)),...(s.addedStacks!==undefined?{addedStacks:Math.max(1,toInt(s.addedStacks,1))}:{}),...(s.stackMode?{stackMode:String(s.stackMode)}:{}),iniDir:normIniDir(s.iniDir,s.k==='abgelenkt'?-1:1)}))}:{}) })).filter(f=>f.left>0):[];
  sheet.burned=(raw.burned&&typeof raw.burned==='object')?Object.fromEntries(Object.entries(raw.burned).filter(([,n])=>toInt(n,0)>0).map(([k,n])=>[String(k),toInt(n,0)])):{};
  sheet.burnedWhy=(raw.burnedWhy&&typeof raw.burnedWhy==='object')?Object.fromEntries(Object.entries(raw.burnedWhy).map(([k,v])=>[String(k),Array.isArray(v)?v.map(x=>String(x||'').trim()).filter(Boolean).slice(-6):[]]).filter(([,v])=>v.length)):{};
  if(Array.isArray(raw.enabledOptionalStatuses)){
    sheet.enabledOptionalStatuses=[...new Set(raw.enabledOptionalStatuses.map(k=>String(k||'').trim()).filter(k=>OPTIONAL_STATUS_KEYS.includes(k)))];
  }else{
    sheet.enabledOptionalStatuses=OPTIONAL_STATUS_KEYS.filter(k=>Boolean(sheet.statusEffects?.[k]?.active));
  }
  sheet.statusOrder=Array.isArray(raw.statusOrder)?[...new Set(raw.statusOrder.map(k=>String(k||'').trim()).filter(Boolean))]:[];
  if(raw.sheetLayout&&typeof raw.sheetLayout==='object'&&raw.sheetLayout.tabs&&typeof raw.sheetLayout.tabs==='object'){
    const rawVer=toInt(raw.sheetLayout.version,1);
    const isV1=rawVer<2;
    const cleanTabs={};
    ['attributes','skills','powers','equipment'].forEach(tk=>{
      const tRaw=raw.sheetLayout.tabs[tk];
      if(!tRaw||!Array.isArray(tRaw.items)) return;
      cleanTabs[tk]={
        trackRows:Boolean(tRaw.trackRows),
        freeGrid:Boolean(tRaw.freeGrid),
        allowOverlap:Boolean(tRaw.allowOverlap),
        items:tRaw.items.filter(x=>x&&typeof x==='object'&&String(x.id||'').trim()).map(x=>{
          const rawSp=toInt(x.span,isV1?12:24);
          const span=Math.max(4,Math.min(24,isV1&&rawSp<=12?rawSp*2:rawSp));
          const rawStart=toInt(x.colStart,0);
          const colStart=(rawStart>=1&&rawStart<=25-span)?rawStart:0;
          const rawRow=toInt(x.rowStart,0);
          const rowStart=rawRow>0?Math.max(1,Math.min(400,rawRow)):0;
          const rawRSpan=toInt(x.rowSpan,0);
          const rowSpan=rawRSpan>0?Math.max(1,Math.min(120,rawRSpan)):0;
          const rawH=toInt(x.height,0);
          const height=rawH>0?Math.max(120,Math.min(1400,rawH)):0;
          const baseItem={
            id:String(x.id).trim(),
            span,
            colStart,
            rowStart,
            rowSpan,
            height,
            mode:x.mode==='view'?'view':'edit',
            visible:x.visible!==false,
            collapsed:Boolean(x.collapsed)
          };
          if(baseItem.id.startsWith('pin_grp:')){
            baseItem.title=String(x.title||'').trim();
            baseItem.entries=Array.isArray(x.entries)
              ?x.entries.filter(e=>e&&typeof e==='object'&&['power','augment','skill'].includes(e.kind)&&String(e.id||'').trim())
                .map(e=>({kind:e.kind,id:String(e.id).trim(),expanded:Boolean(e.expanded)}))
              :[];
          }
          return baseItem;
        })
      };
    });
    sheet.sheetLayout={
      version:2,
      gridLevel:Math.max(1,Math.min(5,toInt(raw.sheetLayout.gridLevel,3))),
      showGrid:Boolean(raw.sheetLayout.showGrid),
      allowOverlap:Boolean(raw.sheetLayout.allowOverlap),
      tabs:cleanTabs
    };
  }else{
    sheet.sheetLayout={version:2,tabs:{}};
  }
  let formsInput=raw.forms;
  if(raw.forms&&typeof raw.forms==='object'&&Array.isArray(raw.forms.items)){
    formsInput={
      ...raw.forms,
      items:raw.forms.items.map(it=>{
        if(!it||typeof it!=='object'||!it.theme||typeof it.theme!=='object') return it;
        const fDark=it.theme.dark!==undefined?Boolean(it.theme.dark):true;
        const allowAz=Boolean(it.isBase||it.id==='base'||it.useOwnTheme);
        return {...it,theme:migrateLegacyThemeSheet(it.theme,fDark,sheetPalMap,{allowDefaultAzMigration:allowAz})};
      })
    };
  }
  const sheetFallbackPalettes=[...sheetPalMap.values()];
  if(isForeign){
    sheet.customPalettes=sheetFallbackPalettes;
  }
  const formKnownPalettes=isForeign
    ?sheetFallbackPalettes
    :normalizeCustomPalettesList([...sheetFallbackPalettes,...getKnownSessionCustomPalettes()]);
  sheet.forms=normFormsState(formsInput,sheet,formKnownPalettes);
  return { sheet, sheetFallbackAppearance, sheetFallbackPalettes };
}

const AUTO_INV_CATS=new Set(['','inventar','waffe','nahkampfwaffe','fernkampfwaffe','rüstung','schild','munition']);
export function hasEquipmentContent(kind,src){
  if(!src||typeof src!=='object') return false;
  if(String(src.name||'').trim()||String(src.notes||'').trim()||String(src.img||'').trim()) return true;
  if(Array.isArray(src.tags)&&src.tags.length) return true;
  if(Array.isArray(src.eqMods)&&src.eqMods.length) return true;
  if(kind==='ammo') return true;
  if(kind==='weapon'){
    const nonZero=v=>{const s=String(v??'').trim();return Boolean(s&&s!=='0'&&s!=='-');};
    return Boolean(src.grip||src.ammoId||src.skillId||nonZero(src.dmgCut)||nonZero(src.dmgPierce)||nonZero(src.dmgImpact)||(Array.isArray(src.customDmg)&&src.customDmg.length));
  }
  if(kind==='armor'){
    const nonZero=v=>{const s=String(v??'').trim();return Boolean(s&&s!=='0'&&s!=='-');};
    return Boolean(isArmorShield(src)||nonZero(src.grp)||nonZero(src.protCut)||nonZero(src.protPierce)||nonZero(src.protImpact)||nonZero(src.mentalProt)||nonZero(src.blockMod)||src.skillId||nonZero(src.dmgCut)||nonZero(src.dmgPierce)||nonZero(src.dmgImpact)||(Array.isArray(src.zones)&&src.zones.length)||(Array.isArray(src.customProt)&&src.customProt.length)||(Array.isArray(src.customDmg)&&src.customDmg.length));
  }
  return false;
}
export function syncEquipmentToInventory(sheet=S,{forceKeys=null}={}){
  if(!sheet||typeof sheet!=='object') return false;
  if(!Array.isArray(sheet.inventory)) sheet.inventory=[];
  const forceSet=forceKeys instanceof Set?forceKeys:(Array.isArray(forceKeys)?new Set(forceKeys):null);
  const sources=[];
  const validKeys=new Set();
  (sheet.weapons||[]).forEach(w=>{
    if(!w||!w.id) return;
    const key=`weapon:${w.id}`;
    validKeys.add(key);
    sources.push({
      kind:'weapon',id:w.id,key,src:w,
      cat:w.wType==='ranged'?'Fernkampfwaffe':'Nahkampfwaffe',
      qty:'1',syncQty:false
    });
  });
  (sheet.armors||[]).forEach(ar=>{
    if(!ar||!ar.id) return;
    const key=`armor:${ar.id}`;
    validKeys.add(key);
    sources.push({
      kind:'armor',id:ar.id,key,src:ar,
      cat:isArmorShield(ar)?'Schild':'Rüstung',
      qty:'1',syncQty:false
    });
  });
  (sheet.ammos||[]).forEach(am=>{
    if(!am||!am.id) return;
    const key=`ammo:${am.id}`;
    validKeys.add(key);
    sources.push({
      kind:'ammo',id:am.id,key,src:am,
      cat:'Munition',
      qty:String(Math.max(0,toInt(am.qty,0))),syncQty:true
    });
  });

  let changed=false;
  const seenLinked=new Set();
  const nextInv=[];
  sheet.inventory.forEach(it=>{
    if(!it||typeof it!=='object') return;
    if(it.linkedEq&&typeof it.linkedEq==='object'){
      const k=`${it.linkedEq.kind}:${it.linkedEq.id}`;
      if(!validKeys.has(k)||seenLinked.has(k)){
        changed=true;
        return;
      }
      seenLinked.add(k);
    }
    nextInv.push(it);
  });
  if(nextInv.length!==sheet.inventory.length){
    sheet.inventory=nextInv;
  }

  sources.forEach(entry=>{
    const {kind,id,key,src,cat,qty,syncQty}=entry;
    let inv=sheet.inventory.find(it=>it?.linkedEq&&it.linkedEq.kind===kind&&it.linkedEq.id===id)||null;
    const shouldExist=Boolean(inv||(forceSet&&forceSet.has(key))||hasEquipmentContent(kind,src));
    if(!shouldExist) return;
    const srcName=String(src.name||'');
    const srcNameLow=srcName.trim().toLowerCase();
    if(!inv&&srcNameLow){
      const matchUnlinked=sheet.inventory.find(it=>it&&!it.linkedEq&&String(it.name||'').trim().toLowerCase()===srcNameLow);
      if(matchUnlinked){
        matchUnlinked.linkedEq={kind,id};
        inv=matchUnlinked;
        changed=true;
      }
    }
    if(!inv){
      inv={
        ...makeInvItem(''),
        name:srcName,
        category:cat,
        qty,
        notes:String(src.notes||''),
        img:String(src.img||''),
        color:isHex(src.color)?src.color:'',
        bgColor:isHex(src.bgColor)?src.bgColor:'',
        badgeColor:isHex(src.badgeColor)?src.badgeColor:'',
        badgeIcon:String(src.badgeIcon||'').trim().slice(0,4),
        collapsed:true,
        linkedEq:{kind,id}
      };
      sheet.inventory.push(inv);
      changed=true;
      return;
    }
    if(inv.name!==srcName){inv.name=srcName;changed=true;}
    const curCatLow=String(inv.category||'').trim().toLowerCase();
    if(AUTO_INV_CATS.has(curCatLow)&&inv.category!==cat){inv.category=cat;changed=true;}
    if(syncQty){
      if(String(inv.qty??'')!==qty){inv.qty=qty;changed=true;}
    }else if(!String(inv.qty??'').trim()){
      inv.qty=qty;changed=true;
    }
    const srcNotes=String(src.notes||'');
    if(inv.notes!==srcNotes){inv.notes=srcNotes;changed=true;}
    const srcImg=String(src.img||'');
    if(inv.img!==srcImg){inv.img=srcImg;changed=true;}
    const srcCol=isHex(src.color)?src.color:'';
    if(inv.color!==srcCol){inv.color=srcCol;changed=true;}
    const srcBg=isHex(src.bgColor)?src.bgColor:'';
    if(inv.bgColor!==srcBg){inv.bgColor=srcBg;changed=true;}
    const srcBadgeCol=isHex(src.badgeColor)?src.badgeColor:'';
    if(inv.badgeColor!==srcBadgeCol){inv.badgeColor=srcBadgeCol;changed=true;}
    const srcBadgeIco=String(src.badgeIcon||'').trim().slice(0,4);
    if(inv.badgeIcon!==srcBadgeIco){inv.badgeIcon=srcBadgeIco;changed=true;}
  });
  return changed;
}

export function normalizeForeignSheet(raw){
  return normalizeSheetObject(raw, { isForeign: true }).sheet;
}

export function mergeLoaded(raw){
  if(!raw||typeof raw!=='object') return;
  const { sheet, sheetFallbackAppearance, sheetFallbackPalettes } = normalizeSheetObject(raw, { isForeign: false });
  S = sheet;
  applySessionTheme({allowSheetFallback:true,sheetFallbackAppearance,sheetFallbackPalettes,forSheet:true});
  if(Array.isArray(UI.pwFilterArts))UI.pwFilterArts=UI.pwFilterArts.map(a=>findMainArt(a)).filter(Boolean);
}

export function validateImportedCharacterJson(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)){
    return {ok:false,error:'Ungültige Datei: Erwartet wird ein Charakterbogen-Export (.json).'};
  }
  const schema=String(raw.schema||'').trim().toLowerCase();
  const hasAttributes=Boolean(raw.attributes&&typeof raw.attributes==='object'&&!Array.isArray(raw.attributes));
  const hasProfile=Boolean(raw.profile&&typeof raw.profile==='object'&&!Array.isArray(raw.profile));
  if((schema.includes('power-pack')||Array.isArray(raw.packs))&&!hasAttributes){
    return {ok:false,error:'Das ist ein Kräfte-Paket (.json), kein Charakterbogen-Export.'};
  }
  if(schema.includes('status')&&!hasAttributes){
    return {ok:false,error:'Das ist ein Statuseffekte-Export, kein Charakterbogen.'};
  }
  if(raw.sheets&&typeof raw.sheets==='object'&&raw.registry&&!hasAttributes){
    return {ok:false,error:'Das ist ein Admin-Backup, kein einzelner Charakterbogen.'};
  }
  if((raw.account||raw.user)&&Array.isArray(raw.characters)&&!hasAttributes){
    return {ok:false,error:'Das ist ein Account-Export, kein einzelner Charakterbogen.'};
  }
  if((raw.layers||raw.tokens||raw.fog||raw.kind==='scherbensturm-map-bundle'||Array.isArray(raw.maps))&&!hasAttributes&&!hasProfile){
    return {ok:false,error:'Das ist ein Karten-Export, kein Charakterbogen.'};
  }
  const hasSheetFields=Boolean(
    (raw.secondary&&typeof raw.secondary==='object')||
    (raw.progression&&typeof raw.progression==='object')||
    Array.isArray(raw.skills)||
    Array.isArray(raw.powers)||
    Array.isArray(raw.weapons)||
    raw.version!==undefined
  );
  if(!hasAttributes&&!(hasProfile&&hasSheetFields)){
    return {ok:false,error:'Die Datei enthält keinen gültigen Scherbensturm-Charakterbogen.'};
  }
  const formsCount=(raw.forms&&raw.forms.enabled&&Array.isArray(raw.forms.items))?raw.forms.items.length:0;
  const preview={
    name:String(raw.profile?.name||'').trim(),
    ancestry:String(raw.profile?.ancestry||'').trim(),
    concept:String(raw.profile?.concept||'').trim(),
    avatar:safeImgUrl(raw.profile?.avatar||''),
    level:Math.max(1,toInt(raw.progression?.level,1)),
    skillsCount:Array.isArray(raw.skills)?raw.skills.length:0,
    powersCount:(Array.isArray(raw.powers)?raw.powers.length:0)+(Array.isArray(raw.augments)?raw.augments.length:0),
    itemsCount:(Array.isArray(raw.weapons)?raw.weapons.length:0)+(Array.isArray(raw.armors)?raw.armors.length:0)+(Array.isArray(raw.inventory)?raw.inventory.length:0),
    formsCount,
    wasEnemy:Boolean(raw.sheetType==='enemy'||raw._summary?.sheetType==='enemy')
  };
  return {ok:true,preview};
}

export function generateUniqueCharId(excludeIds=[]){
  const used=new Set();
  const add=id=>{const s=String(id||'').trim();if(s)used.add(s);};
  if(Array.isArray(excludeIds)) excludeIds.forEach(add);
  add(S?.charId);
  (CLOUD.list||[]).forEach(c=>add(c?.id||c?.charId));
  (CLOUD.archivedList||[]).forEach(c=>add(c?.id||c?.charId));
  (CLOUD.trashedList||[]).forEach(c=>add(c?.id||c?.charId));
  const reg=CLOUD.registry||{};
  [reg.claims,reg.charCampaigns,reg.charLobby,reg.enemyMeta,reg.publicNotes,reg.charStats].forEach(obj=>{
    if(obj&&typeof obj==='object') Object.keys(obj).forEach(add);
  });
  if(Array.isArray(reg.deletedCharIds)) reg.deletedCharIds.forEach(add);
  for(let i=0;i<64;i++){
    const cand=uid();
    if(cand&&!cand.startsWith('_')&&!used.has(cand)) return cand;
  }
  return `${uid()}_${Math.random().toString(36).slice(2,7)}`;
}

export function findDuplicateCharacterName(name){
  const target=String(name||'').trim().toLowerCase();
  if(!target) return null;
  return (CLOUD.list||[]).find(ch=>ch&&!isEnemySheet(ch)&&String(ch.name||'').trim().toLowerCase()===target)||null;
}

export function prepareImportedCharacterData(raw,opts={}){
  const src=clone(raw);
  const oldCharId=String(src.charId||src.id||'').trim();
  const newCharId=String(opts.charId||'').trim()||generateUniqueCharId([oldCharId]);
  delete src._summary;
  delete src._liveRev;
  delete src._trashed;
  delete src._trashedAt;
  delete src._trashedAtMs;
  delete src._trashedBy;
  delete src._archived;
  delete src._archivedAt;
  delete src._archivedAtMs;
  delete src._archivedBy;
  delete src._archivedPrevLobby;
  delete src.id;
  src.charId=newCharId;
  src.owner=String(opts.owner??CLOUD.currentUser??'').trim();
  src.campaignId=String(opts.campaignId||'default').trim()||'default';
  src.sheetType='character';
  src.enemyMeta=makeDefaultEnemyMeta();
  src.cloudAutoSync=true;
  src.activeTab='attributes';
  if(!src.profile||typeof src.profile!=='object'||Array.isArray(src.profile)) src.profile={};
  if(opts.name!==undefined){
    const nm=String(opts.name).trim();
    if(nm) src.profile.name=nm;
  }
  if(typeof opts.ancestry==='string') src.profile.ancestry=opts.ancestry.trim();
  if(typeof opts.concept==='string') src.profile.concept=opts.concept.trim();
  return src;
}

export const getCharOwner=id=>{
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===id)||(CLOUD.archivedList||[]).find(x=>x&&x.id===id)||(CLOUD.trashedList||[]).find(x=>x&&x.id===id);
  const cl=CLOUD.registry.claims?.[id];
  return String(cl!==undefined?cl:(ch?.owner||'')).trim();
};
export const getCharCampaignId=id=>{
  const camps=getActiveCampaigns();
  const validIds=new Set(camps.map(c=>c.id));
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===id)||(CLOUD.archivedList||[]).find(x=>x&&x.id===id)||(CLOUD.trashedList||[]).find(x=>x&&x.id===id);
  const regC=CLOUD.registry.charCampaigns?.[id];
  const raw=String(regC!==undefined&&regC!==''?regC:(ch?.campaignId||(S.charId===id?S.campaignId:'')||'default')).trim()||'default';
  return validIds.has(raw)?raw:'default';
};
export function isEnemySheet(charOrId){
  if(!charOrId) return false;
  if(typeof charOrId==='object'){
    if(charOrId.sheetType==='enemy'||charOrId._summary?.sheetType==='enemy') return true;
    const oid=String(charOrId.charId||charOrId.id||'').trim();
    if(!oid) return false;
    return isEnemySheet(oid);
  }
  const id=String(charOrId||'').trim();
  if(!id) return false;
  if(CLOUD.registry?.enemyMeta&&Object.prototype.hasOwnProperty.call(CLOUD.registry.enemyMeta,id)&&CLOUD.registry.enemyMeta[id]) return true;
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===id);
  if(ch&&(ch.sheetType==='enemy'||ch._summary?.sheetType==='enemy')) return true;
  if(S?.charId===id&&S.sheetType==='enemy') return true;
  return false;
}
export function getEnemyMeta(charOrId){
  const validIds=new Set(getCampaigns().map(c=>c.id));
  const id=(typeof charOrId==='object'&&charOrId)?String(charOrId.charId||charOrId.id||'').trim():String(charOrId||'').trim();
  const cands=[];
  if(id&&CLOUD.registry?.enemyMeta?.[id]) cands.push(CLOUD.registry.enemyMeta[id]);
  if(typeof charOrId==='object'&&charOrId){
    if(charOrId.enemyMeta) cands.push(charOrId.enemyMeta);
    if(charOrId._summary?.enemyMeta) cands.push(charOrId._summary.enemyMeta);
  }
  if(id){
    const ch=(CLOUD.list||[]).find(x=>x&&x.id===id);
    if(ch?.enemyMeta) cands.push(ch.enemyMeta);
    if(S?.charId===id&&S.enemyMeta) cands.push(S.enemyMeta);
  }
  if(!cands.length) return makeDefaultEnemyMeta();
  let best=cands[0];
  for(let i=1;i<cands.length;i++){
    if(toInt(cands[i]?.updatedAtMs,0)>toInt(best?.updatedAtMs,0)) best=cands[i];
  }
  return normalizeEnemyMeta(best,validIds);
}
export function canManageEnemySheet(charOrId,username=CLOUD.currentUser){
  if(CLOUD.isAdmin) return true;
  const id=(typeof charOrId==='object'&&charOrId)?String(charOrId.charId||charOrId.id||'').trim():String(charOrId||'').trim();
  const meta=getEnemyMeta(charOrId);
  const u=String(username||'').trim().toLowerCase();
  if(meta.isEnemy){
    if(!isAnyGM(username)) return false;
    if(!meta.campaignIds.length) return true;
    if(meta.campaignIds.some(cid=>canManageCampaign(cid,username))) return true;
    const own=String((id?getCharOwner(id):'')||(typeof charOrId==='object'?charOrId?.owner:'')||'').trim().toLowerCase();
    return Boolean(u&&own&&u===own);
  }
  if(isAnyGM(username)) return true;
  const own=String((id?getCharOwner(id):'')||(typeof charOrId==='object'?charOrId?.owner:'')||'').trim().toLowerCase();
  if(!own) return Boolean(u);
  return Boolean(u&&u===own);
}
export function canViewEnemySheet(charOrId,username=CLOUD.currentUser){
  return canManageEnemySheet(charOrId,username);
}
export function isEnemyDiceVisibleInCampaign(charId,campId){
  const cid=String(campId||'').trim();
  if(!cid||!isEnemySheet(charId)) return false;
  const meta=getEnemyMeta(charId);
  if(!meta.isEnemy||meta.archived) return false;
  if(!meta.campaignIds.includes(cid)) return false;
  return Boolean(meta.diceVisibleByCamp?.[cid]);
}
export function canSeeEnemyInDice(charId,campId,username=CLOUD.currentUser){
  const cid=String(campId||'').trim();
  if(!cid||!isEnemySheet(charId)) return false;
  const isGm=canManageCampaign(cid,username);
  if(isCharInCampaignInitiative(charId,cid,{activeOnly:!isGm,visibleOnly:!isGm})) return true;
  const meta=getEnemyMeta(charId);
  if(!meta.isEnemy||meta.archived) return false;
  if(!meta.campaignIds.includes(cid)) return false;
  if(isGm) return true;
  return Boolean(meta.diceVisibleByCamp?.[cid]);
}
export function resolveSheetCampaignId(sheetOrId=S,username=CLOUD.currentUser){
  const id=typeof sheetOrId==='string'?String(sheetOrId||'').trim():String(sheetOrId?.charId||sheetOrId?.id||'').trim();
  if(!id) return 'default';
  if(isEnemySheet(id)){
    const meta=getEnemyMeta(id);
    const allowedIds=new Set(getAccessibleCampaigns(username).map(c=>c.id));
    const activeCamp=String(CLOUD.activeCampaignId||'').trim();
    if(activeCamp&&activeCamp!=='default'&&meta.campaignIds.includes(activeCamp)&&(CLOUD.isAdmin||allowedIds.has(activeCamp))) return activeCamp;
    const accessibleMetaCamp=meta.campaignIds.find(cid=>cid&&cid!=='default'&&(CLOUD.isAdmin||allowedIds.has(cid)));
    if(accessibleMetaCamp) return accessibleMetaCamp;
    if(meta.campaignIds.length) return meta.campaignIds[0];
    return 'default';
  }
  return getCharCampaignId(id);
}
export function canUserViewCampaignTarget(targetCharOrId,campId,{username=CLOUD.currentUser,includeInitiative=true}={}){
  const tid=typeof targetCharOrId==='string'?String(targetCharOrId||'').trim():String(targetCharOrId?.id||targetCharOrId?.charId||'').trim();
  if(!tid) return false;
  const chObj=typeof targetCharOrId==='object'&&targetCharOrId?targetCharOrId:(CLOUD.list||[]).find(c=>c&&c.id===tid);
  if(chObj&&chObj._trashed) return false;
  const cid=String(campId||'').trim()||'default';
  if(cid!=='default'&&!CLOUD.isAdmin){
    const hasCampAccess=getAccessibleCampaigns(username).some(c=>c&&c.id===cid);
    if(!hasCampAccess) return false;
  }
  const isGm=canManageCampaign(cid,username);
  if(isEnemySheet(tid)){
    if(cid==='default') return false;
    if(includeInitiative&&isCharInCampaignInitiative(tid,cid,{activeOnly:!isGm,visibleOnly:!isGm})) return true;
    const meta=getEnemyMeta(tid);
    if(!meta.isEnemy||meta.archived) return false;
    if(!meta.campaignIds.includes(cid)) return false;
    if(isGm) return true;
    return Boolean(meta.diceVisibleByCamp?.[cid]);
  }
  if(getCharCampaignId(tid)!==cid) return false;
  const isPublicInLobby=CLOUD.registry?.charLobby?.[tid]!==false;
  if(isPublicInLobby) return true;
  if(CLOUD.isAdmin||isGm) return true;
  const userLow=String(username||'').trim().toLowerCase();
  const ownLow=String(getCharOwner(tid)||'').trim().toLowerCase();
  return Boolean(userLow&&ownLow&&ownLow===userLow);
}
export function shouldHideOpponentDetails(charOrId,campId=''){
  if(!isEnemySheet(charOrId)) return false;
  if(CLOUD.isAdmin) return false;
  const cid=String(campId||'').trim()||getActiveLiveCampaignId();
  if(cid&&cid!=='default'&&canManageCampaign(cid,CLOUD.currentUser)) return false;
  const meta=getEnemyMeta(charOrId);
  if(meta.campaignIds.some(c=>canManageCampaign(c,CLOUD.currentUser))) return false;
  return true;
}
export const canManageChar=id=>{
  if(isEnemySheet(id)) return canManageEnemySheet(id);
  if(CLOUD.isAdmin) return true;
  const own=getCharOwner(id);
  if(!own) return !CLOUD.viewingRemote;
  if(CLOUD.currentUser&&own.toLowerCase()===CLOUD.currentUser.toLowerCase()) return true;
  const charCampId=getCharCampaignId(id);
  return Boolean(charCampId&&charCampId!=='default'&&canManageCampaign(charCampId,CLOUD.currentUser));
};
let _charTabsCache=null;
export function isValidTab(t){return Boolean(t&&TABS.some(x=>x.id===t));}
export function getCharTabsMap(){
  if(!_charTabsCache){
    try{_charTabsCache=JSON.parse(localStorage.getItem('scherbensturm_char_tabs')||'{}')||{};}
    catch(e){_charTabsCache={};}
  }
  return _charTabsCache;
}
export function saveLastActiveTab(charId=S.charId,tab=S.activeTab){
  if(!isValidTab(tab)) return;
  try{
    safeStorageSet('scherbensturm_last_active_tab',tab,{toast:false});
    if(charId){
      safeStorageSet('scherbensturm_last_tab_'+charId,tab,{toast:false});
      const map=getCharTabsMap();
      if(map[charId]!==tab){
        map[charId]=tab;
        safeStorageSet('scherbensturm_char_tabs',JSON.stringify(map));
      }
    }
  }catch(e){console.warn('Letzten Tab speichern fehlgeschlagen:', e);}
}
export function getSavedTabForChar(charId,fallbackTab=''){
  try{
    if(charId){
      const direct=localStorage.getItem('scherbensturm_last_tab_'+charId);
      if(isValidTab(direct)) return direct;
      const mapped=getCharTabsMap()[charId];
      if(isValidTab(mapped)) return mapped;
    }
    if(isValidTab(fallbackTab)) return fallbackTab;
    const glob=localStorage.getItem('scherbensturm_last_active_tab');
    if(isValidTab(glob)) return glob;
  }catch(e){warnCatch('Letzten Tab lesen',e);}
  return isValidTab(fallbackTab)?fallbackTab:'attributes';
}
let saveDebounceTimer=null, lastPersistedSheet=null;
export function save(fromUser=true){
  clearTimeout(saveDebounceTimer);
  saveDebounceTimer=null;
  if(CLOUD.viewingRemote) return;
  try{
    syncActiveFormSnapshot(S);
    saveLastActiveTab(S.charId,S.activeTab);
    const raw=JSON.stringify(S);
    if(raw!==lastPersistedSheet){
      if(!safeStorageSet(STORE_KEY,raw,{toast:false})) toast('Speicherlimit erreicht – bitte kleinere Bilder nutzen oder JSON exportieren.');
      else lastPersistedSheet=raw;
    }
    if(fromUser) hooks.onSheetEdited?.();
    if(fromUser&&UI.sheetLoaded&&!UI.inLobby&&hooks.canWriteCurrentSheetToCloud?.()){
      hooks.scheduleCloudSync?.();
    }
  }catch(e){toast('Speicherlimit erreicht – bitte kleinere Bilder nutzen oder JSON exportieren.');}
}
export function flushPendingSave(scheduleCloud=true){
  if(saveDebounceTimer!==null){
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer=null;
    if(scheduleCloud){
      save(true);
    }else{
      save(false);
      if(!CLOUD.viewingRemote&&UI.sheetLoaded&&!UI.inLobby&&hooks.canWriteCurrentSheetToCloud?.()){
        CLOUD_SYNC.seq++;
        CLOUD_SYNC.dirty=true;
      }
    }
  }
}
export function saveSoon(delay=250){
  if(CLOUD.viewingRemote) return;
  clearTimeout(saveDebounceTimer);
  saveDebounceTimer=setTimeout(()=>{
    saveDebounceTimer=null;
    save(true);
  },delay);
}
export function load(){try{let r=localStorage.getItem(STORE_KEY);if(!r){for(const k of OLD_KEYS){r=localStorage.getItem(k);if(r)break;}}if(r){const parsed=JSON.parse(r);mergeLoaded(parsed);S.activeTab=getSavedTabForChar(S.charId,parsed.activeTab);return true;}else{S=defaultState();applySessionTheme({allowSheetFallback:false});S.activeTab=getSavedTabForChar(S.charId,S.activeTab);return false;}}catch(e){S=defaultState();applySessionTheme({allowSheetFallback:false});return false;}}

export function getKnownSessionCustomPalettes(){
  try{
    if(CLOUD.currentUser){
      const uk=findUserKeyByName(CLOUD.currentUser);
      const rawTp=uk?CLOUD.registry?.users?.[uk]?.themePrefs:null;
      return normalizeCustomPalettesList(rawTp?.customPalettes);
    }
    const raw=localStorage.getItem(GUEST_THEME_KEY);
    if(raw){
      const parsed=JSON.parse(raw);
      return normalizeCustomPalettesList(parsed?.customPalettes);
    }
  }catch(e){}
  return [];
}
export const getLobbyStyleSlot=()=>(S.appearance.lobby||(S.appearance.lobby=makeStyleSlot()));
export const isEditingLobbyStyle=()=>Boolean(UI.modal==='settings'&&(UI.inLobby||UI.inHome||S.appearance.editScope==='lobby'));
export const getEditStyleSlot=()=>(UI.inLobby||UI.inHome||S.appearance.editScope==='lobby')?getLobbyStyleSlot():(S.appearance.mode==='perTab'?(S.appearance.tabs[S.appearance.editScope]||(S.appearance.tabs[S.appearance.editScope]=makeStyleSlot())):S.appearance.global);
export const getDisplayStyleSlot=()=>{if(isEditingLobbyStyle()||UI.inLobby||UI.inHome||UI.mapOpen)return getLobbyStyleSlot();return S.appearance.mode==='perTab'?(S.appearance.tabs[UI.modal==='settings'?S.appearance.editScope:S.activeTab]||S.appearance.global):S.appearance.global;};

export function loadGuestThemePrefs(){
  try{
    const raw=localStorage.getItem(GUEST_THEME_KEY);
    if(raw){
      const norm=normalizeThemePrefs(JSON.parse(raw));
      if(norm) return norm;
    }
    // Einmalige Migration alter lokaler Gast-Keys (ohne eingeloggte Profile zu berühren)
    let legLobby=null, legPals=[];
    try{legLobby=JSON.parse(localStorage.getItem('scherbensturm_lobby_style')||'null');}catch(e){warnCatch('Altes Lobby-Theme',e);}
    try{legPals=JSON.parse(localStorage.getItem('scherbensturm_custom_palettes')||'[]')||[];}catch(e){warnCatch('Alte Paletten',e);}
    const hasLegacy=Boolean((legLobby&&typeof legLobby==='object')||(Array.isArray(legPals)&&legPals.length));
    const init=normalizeThemePrefs({
      dark:true,
      lobby:legLobby||makeStyleSlot(),
      sheet:{mode:'global',global:makeStyleSlot(),tabs:{}},
      sheetByChar:{},
      customPalettes:legPals,
      sheetCustomized:false,
      updatedAtMs:hasLegacy?Date.now():0
    })||createDefaultThemePrefs();
    if(hasLegacy) saveGuestThemePrefs(init);
    return init;
  }catch(e){
    return createDefaultThemePrefs();
  }
}
export function saveGuestThemePrefs(tp){
  const norm=normalizeThemePrefs(tp)||createDefaultThemePrefs();
  safeStorageSet(GUEST_THEME_KEY,JSON.stringify(norm));
  return norm;
}
export function getLegacyUserLobbySlot(userKey){
  const low=String(userKey||'').trim().toLowerCase();
  if(!low) return null;
  try{
    const raw=localStorage.getItem(`scherbensturm_lobby_style_${low}`);
    if(!raw) return null;
    const parsed=JSON.parse(raw);
    return (parsed&&typeof parsed==='object')?parsed:null;
  }catch(e){return null;}
}
export function scheduleThemePrefsSync(immediate=false){
  if(!CLOUD.currentUser) return;
  themeSyncPending=true;
  clearTimeout(themeSyncTimer);
  themeSyncTimer=null;
  if(immediate){
    themeSyncPending=false;
    hooks.syncCloudRegistry?.(true);
    return;
  }
  themeSyncTimer=setTimeout(()=>{
    themeSyncTimer=null;
    if(!themeSyncPending||!CLOUD.currentUser) return;
    themeSyncPending=false;
    hooks.syncCloudRegistry?.(true);
  },THEME_SYNC_DEBOUNCE_MS);
}
export function flushThemePrefsSync(){
  if(themeSyncTimer!==null){
    clearTimeout(themeSyncTimer);
    themeSyncTimer=null;
  }
  if(themeSyncPending&&CLOUD.currentUser){
    themeSyncPending=false;
    hooks.syncCloudRegistry?.(true);
  }
}
export function cancelThemePrefsSync(){
  clearTimeout(themeSyncTimer);
  themeSyncTimer=null;
  themeSyncPending=false;
}
export function applySessionTheme(opts={}){
  const allowSheetFallback=Boolean(opts.allowSheetFallback);
  const forSheet=opts.forSheet!==undefined?Boolean(opts.forSheet):(!UI.inLobby&&!UI.inHome);
  const fbAp=(opts.sheetFallbackAppearance&&typeof opts.sheetFallbackAppearance==='object')?opts.sheetFallbackAppearance:null;
  const fbPals=Array.isArray(opts.sheetFallbackPalettes)?normalizeCustomPalettesList(opts.sheetFallbackPalettes):[];
  const prevScope=S.appearance?.editScope;
  const defaultScope=forSheet?(S.activeTab||'attributes'):'lobby';
  const nextScope=(opts.preserveEditScope&&(prevScope==='lobby'||TABS.some(t=>t.id===prevScope)))?prevScope:defaultScope;
  const isLoggedIn=Boolean(CLOUD.currentUser);
  const cid=String(S.charId||'').trim();
  const formsActive=Boolean(forSheet&&S.forms?.enabled);
  const bfPre=formsActive?getBaseForm(S):null;
  const afPre=formsActive?getActiveForm(S):null;
  const altOwnThemeActive=Boolean(afPre&&!afPre.isBase&&afPre.useOwnTheme&&afPre.theme);
  const effFbAp=(altOwnThemeActive&&bfPre?.theme)?bfPre.theme:fbAp;

  const buildDefaultTabs=()=>{
    const tabsObj={};
    TABS.forEach(t=>{tabsObj[t.id]=makeStyleSlot();});
    return tabsObj;
  };
  const resolveCharTheme=(charEntry,localBgMap,customPals)=>{
    if(charEntry){
      const tabsObj={};
      TABS.forEach(t=>{
        tabsObj[t.id]=localBgMap
          ?hydrateThemeSlotBg(charEntry.tabs?.[t.id],localBgMap,`char:${cid}:tab:${t.id}`)
          :normalizeThemeSlot(charEntry.tabs?.[t.id],customPals);
      });
      return {
        darkVal:Boolean(charEntry.dark),
        modeVal:charEntry.mode==='perTab'?'perTab':'global',
        globalSlot:localBgMap
          ?hydrateThemeSlotBg(charEntry.global,localBgMap,`char:${cid}:global`)
          :normalizeThemeSlot(charEntry.global,customPals),
        tabsObj
      };
    }
    if(allowSheetFallback&&effFbAp){
      const tabsObj={};
      TABS.forEach(t=>{tabsObj[t.id]=normalizeThemeSlot(effFbAp.tabs?.[t.id],customPals);});
      return {
        darkVal:effFbAp.dark!==undefined?Boolean(effFbAp.dark):true,
        modeVal:effFbAp.mode==='perTab'?'perTab':'global',
        globalSlot:normalizeThemeSlot(effFbAp.global,customPals),
        tabsObj
      };
    }
    return {
      darkVal:true,
      modeVal:'global',
      globalSlot:makeStyleSlot(),
      tabsObj:buildDefaultTabs()
    };
  };
  const syncFormsAfterBaseTheme=()=>{
    if(!formsActive) return;
    const bf=getBaseForm(S), af=getActiveForm(S);
    if(bf) bf.theme=extractFormAppearance(S.appearance,S.customPalettes||[]);
    if(af&&!af.isBase&&af.useOwnTheme&&af.theme) applyFormAppearanceToSheet(S,af.theme);
  };

  if(isLoggedIn){
    const uk=findUserKeyByName(CLOUD.currentUser);
    const userKey=uk||String(CLOUD.currentUser).trim();
    const tp=uk?normalizeThemePrefs(CLOUD.registry?.users?.[uk]?.themePrefs):null;
    const localBgMap=loadUserLocalBgMap(userKey);
    if(tp){
      const customPals=normalizeCustomPalettesList([...(tp.customPalettes||[]),...(allowSheetFallback?fbPals:[])]);
      S.customPalettes=clone(customPals);
      const lobbyDark=Boolean(tp.dark);
      const lobbySlot=hydrateThemeSlotBg(tp.lobby,localBgMap,'lobby');
      const charEntry=(cid&&tp.sheetByChar?.[cid])?tp.sheetByChar[cid]:null;
      const {darkVal,modeVal,globalSlot,tabsObj}=resolveCharTheme(charEntry,localBgMap,customPals);
      S.appearance={dark:darkVal,lobbyDark,mode:modeVal,editScope:nextScope,global:globalSlot,lobby:lobbySlot,tabs:tabsObj};
    }else{
      const legLobby=getLegacyUserLobbySlot(userKey);
      const palMap=new Map((allowSheetFallback?fbPals:[]).map(p=>[p.id,p]));
      const lobbyDark=true;
      const migLegLobby=legLobby?migrateLegacyPaletteSlot(legLobby,lobbyDark,palMap,{allowDefaultAzMigration:true}):null;
      const customPals=[...palMap.values()];
      S.customPalettes=clone(customPals);
      const lobbySlot=hydrateThemeSlotBg(normalizeThemeSlot(migLegLobby||makeStyleSlot(),customPals),localBgMap,'lobby');
      const {darkVal,modeVal,globalSlot,tabsObj}=resolveCharTheme(null,null,customPals);
      S.appearance={dark:darkVal,lobbyDark,mode:modeVal,editScope:nextScope,global:globalSlot,lobby:lobbySlot,tabs:tabsObj};
    }
    syncFormsAfterBaseTheme();
    return;
  }

  // Gast-Modus (nicht eingeloggt): strikt über separaten lokalen Key, ebenfalls pro Charakterbogen getrennt
  const gp=loadGuestThemePrefs();
  const guestPals=normalizeCustomPalettesList([...(gp.customPalettes||[]),...(allowSheetFallback?fbPals:[])]);
  S.customPalettes=clone(guestPals);
  const lobbyDark=Boolean(gp.dark);
  const lobbySlot=normalizeThemeSlot(gp.lobby,guestPals);
  const charEntry=(cid&&gp.sheetByChar?.[cid])?gp.sheetByChar[cid]:null;
  const {darkVal,modeVal,globalSlot,tabsObj}=resolveCharTheme(charEntry,null,guestPals);
  S.appearance={dark:darkVal,lobbyDark,mode:modeVal,editScope:nextScope,global:globalSlot,lobby:lobbySlot,tabs:tabsObj};
  syncFormsAfterBaseTheme();
}
export function persistCurrentThemeChange(opts={}){
  const rawScope=opts.scope||'auto';
  const inLobbyView=Boolean(UI.inLobby||UI.inHome);
  const inLobbyScope=Boolean(inLobbyView||S.appearance.editScope==='lobby');
  const isLobbyTarget=rawScope==='lobby'||(rawScope==='auto'&&inLobbyScope)||(rawScope==='dark'&&inLobbyScope);
  const isSheetTarget=rawScope==='sheet'||(rawScope==='auto'&&!isLobbyTarget)||(rawScope==='dark'&&!isLobbyTarget&&!inLobbyView)||(!inLobbyScope&&rawScope==='palettes');
  const nowMs=Date.now();
  const curPals=normalizeCustomPalettesList(S.customPalettes||[]);
  S.customPalettes=curPals;
  const curLobby=normalizeThemeSlot(getLobbyStyleSlot(),curPals);
  const curLobbyDark=S.appearance.lobbyDark!==undefined?Boolean(S.appearance.lobbyDark):Boolean(S.appearance.dark);
  const curSheet=normalizeThemeSheet({mode:S.appearance.mode,global:S.appearance.global,tabs:S.appearance.tabs},curPals);
  const cid=String(S.charId||'').trim();
  const af=isSheetTarget&&!inLobbyView&&S.forms?.enabled?getActiveForm(S):null;
  let activeAltFormTheme=Boolean(af&&!af.isBase&&af.useOwnTheme);
  if(af&&!af.isBase&&!af.useOwnTheme&&!opts.keepFormInheritance){
    af.useOwnTheme=true;
    activeAltFormTheme=true;
    toast(`🎨 Eigenes Design für „${af.name}“ aktiviert (Grundform bleibt unverändert).`);
  }
  if(activeAltFormTheme){
    if(af) af.theme=extractFormAppearance(S.appearance,curPals);
    if(rawScope!=='palettes'){
      save(true);
      return;
    }
  }else if(isSheetTarget&&!inLobbyView&&S.forms?.enabled&&(!af||af.isBase)){
    const bf=getBaseForm(S);
    if(bf) bf.theme=extractFormAppearance(S.appearance,curPals);
  }

  if(CLOUD.currentUser){
    let uk=findUserKeyByName(CLOUD.currentUser);
    if(!uk){
      uk=String(CLOUD.currentUser).trim();
      if(!CLOUD.registry.users||typeof CLOUD.registry.users!=='object') CLOUD.registry.users={};
      CLOUD.registry.users[uk]=ensureUserRecord(uk,{userId:'usr_'+uid(),passHash:'',createdAt:stamp(),avatar:'',nameHistory:[]},null);
    }
    const curRec=CLOUD.registry.users[uk];
    const baseTp=normalizeThemePrefs(curRec?.themePrefs)||createDefaultThemePrefs();
    const localBgMap=loadUserLocalBgMap(uk);
    baseTp.customPalettes=clone(curPals);
    if(isLobbyTarget){
      if(rawScope==='dark') baseTp.dark=curLobbyDark;
      baseTp.lobby=clone(curLobby);
    }else if(rawScope==='palettes'){
      baseTp.lobby=clone(curLobby);
    }
    if(isSheetTarget&&!activeAltFormTheme&&cid&&(!inLobbyView||UI.sheetLoaded)){
      baseTp.sheetByChar[cid]={
        dark:Boolean(S.appearance.dark),
        mode:curSheet.mode,
        global:clone(curSheet.global),
        tabs:clone(curSheet.tabs),
        updatedAtMs:nowMs
      };
    }
    if(opts.clearBgSlot&&!activeAltFormTheme){
      if(isLobbyTarget){
        delete localBgMap.lobby;
      }else if(S.appearance.mode==='perTab'){
        const tid=S.appearance.editScope||S.activeTab||'attributes';
        if(cid) delete localBgMap[`char:${cid}:tab:${tid}`];
      }else{
        if(cid) delete localBgMap[`char:${cid}:global`];
      }
      saveUserLocalBgMap(uk,localBgMap);
    }
    baseTp.updatedAtMs=nowMs;
    const {cleanPrefs,hadOversized}=sanitizeThemePrefsForRegistry(baseTp,uk);
    curRec.themePrefs=cleanPrefs;
    saveRegistryLocal();
    scheduleThemePrefsSync(Boolean(opts.immediateSync));
    if(hadOversized&&(Date.now()-lastThemeBgWarnMs>4000)){
      lastThemeBgWarnMs=Date.now();
      toast('ℹ️ Hintergrundbild zu groß für Cloud-Sync – Farben & Einstellungen werden synchronisiert, Bild bleibt lokal gespeichert.',4500);
    }
    return;
  }

  // Gast-Modus: ausschließlich lokal unter GUEST_THEME_KEY speichern (pro Charakterbogen getrennt)
  const gp=loadGuestThemePrefs();
  gp.customPalettes=clone(curPals);
  if(isLobbyTarget){
    if(rawScope==='dark') gp.dark=curLobbyDark;
    gp.lobby=clone(curLobby);
  }else if(rawScope==='palettes'){
    gp.lobby=clone(curLobby);
  }
  if(isSheetTarget&&!activeAltFormTheme&&cid&&(!inLobbyView||UI.sheetLoaded)){
    gp.sheetByChar[cid]={
      dark:Boolean(S.appearance.dark),
      mode:curSheet.mode,
      global:clone(curSheet.global),
      tabs:clone(curSheet.tabs),
      updatedAtMs:nowMs
    };
  }
  gp.updatedAtMs=nowMs;
  saveGuestThemePrefs(gp);
}

export function resolvePaletteColors(sc,isLobbyCtx=false){
  if(sc?.customColors&&isHex(sc.customColors.bg)){
    const cc=sc.customColors;
    return [cc.isLt?1:0,cc.bg,cc.acc||'#d89c4a',cc.acc2||'#6d96bf',cc.txt||'#f3eee3',cc.mut||'#a9b0bc',cc.btnTxt||'#16120a'];
  }
  const cp=(S.customPalettes||[]).find(p=>p.id===sc?.palette);
  if(cp) return [cp.isLt?1:0,cp.bg,cp.acc,cp.acc2,cp.txt,cp.mut,cp.btnTxt];
  const pal=PALETTES[sc?.palette]||LEGACY_PALETTES[sc?.palette]||PALETTES[DEFAULT_PALETTE_ID];
  const useDark=isLobbyCtx
    ?(S.appearance.lobbyDark!==undefined?Boolean(S.appearance.lobbyDark):Boolean(S.appearance.dark))
    :Boolean(S.appearance.dark);
  return useDark?pal[3]:pal[4];
}

export function syncPalDraftFromSlot(sc=getEditStyleSlot()){
  const isLobbyEdit=Boolean(UI.inLobby||UI.inHome||S.appearance.editScope==='lobby');
  const [isLt,bg,acc,acc2,txt,mut,btnTxt]=resolvePaletteColors(sc,isLobbyEdit);
  const cp=(S.customPalettes||[]).find(p=>p.id===sc?.palette);
  UI.palDraft={
    name:cp?cp.name:'',
    isLt:Boolean(isLt),
    bg:bg||'#111827',
    acc:acc||'#d89c4a',
    acc2:acc2||'#6d96bf',
    txt:txt||'#f3eee3',
    mut:mut||'#a9b0bc',
    btnTxt:btnTxt||'#16120a'
  };
}

export function applyTheme(){
  const isLobbyDisplay=Boolean(isEditingLobbyStyle()||UI.inLobby||UI.inHome||UI.mapOpen);
  const sc=getDisplayStyleSlot(), [isLt,bg,acc,acc2,txt,mut,btnTxt]=resolvePaletteColors(sc,isLobbyDisplay);
  const isCustomBg=Boolean((sc?.customColors&&isHex(sc.customColors.bg))||(S.customPalettes||[]).some(p=>p.id===sc?.palette));
  document.documentElement.classList.toggle('dark',!isLt);
  if(document.documentElement.dataset) document.documentElement.dataset.theme=isLt?'light':'dark';
  const st=document.documentElement.style;
  if(st) st.colorScheme=isLt?'light':'dark';
  if(isCustomBg){
    st.setProperty('--bg',bg);
    st.setProperty('--txt',txt);
    st.setProperty('--mut',mut);
    st.setProperty('--surf',isLt?`color-mix(in srgb,color-mix(in srgb,#fff 88%,${bg}) 94%,transparent)`:`color-mix(in srgb,color-mix(in srgb,${bg} 88%,${txt}) 92%,transparent)`);
    st.setProperty('--surf-solid',isLt?`color-mix(in srgb,#fff 88%,${bg})`:`color-mix(in srgb,${bg} 88%,${txt})`);
    st.setProperty('--surf2',isLt?`color-mix(in srgb,color-mix(in srgb,#fff 68%,${bg}) 97%,transparent)`:`color-mix(in srgb,color-mix(in srgb,${bg} 94%,${txt}) 96%,transparent)`);
    st.setProperty('--st-elev',isLt?'#ffffff':`color-mix(in srgb,${bg} 80%,${txt})`);
    st.setProperty('--bdr',isLt?`color-mix(in srgb,${txt} 14%,${bg})`:`color-mix(in srgb,${acc} 16%,color-mix(in srgb,${bg} 84%,${txt}))`);
    st.setProperty('--st-bdr-strong',isLt?`color-mix(in srgb,${txt} 22%,${bg})`:`color-mix(in srgb,${txt} 20%,${bg})`);
    st.setProperty('--st-hover',isLt?'rgba(15,23,42,.05)':'rgba(255,255,255,.06)');
    st.setProperty('--st-subtle',isLt?'rgba(15,23,42,.03)':'rgba(255,255,255,.035)');
  }else if(isLt){
    st.setProperty('--bg',`color-mix(in srgb,#f5f5f3 88%,${bg})`);
    st.setProperty('--txt','#14171f');
    st.setProperty('--mut','#525a6a');
    st.setProperty('--surf',`color-mix(in srgb,#ffffff 96%,${bg})`);
    st.setProperty('--surf-solid','#ffffff');
    st.setProperty('--surf2',`color-mix(in srgb,#eff0ee 90%,${bg})`);
    st.setProperty('--st-elev','#ffffff');
    st.setProperty('--bdr','rgba(15,23,42,.10)');
    st.setProperty('--st-bdr-strong','rgba(15,23,42,.18)');
    st.setProperty('--st-hover','rgba(15,23,42,.045)');
    st.setProperty('--st-subtle','rgba(15,23,42,.028)');
  }else{
    st.setProperty('--bg',`color-mix(in srgb,#0b0d12 84%,${bg})`);
    st.setProperty('--txt','#edf0f5');
    st.setProperty('--mut','#939bad');
    st.setProperty('--surf',`color-mix(in srgb,color-mix(in srgb,#12151e 86%,${bg}) 94%,transparent)`);
    st.setProperty('--surf-solid',`color-mix(in srgb,#12151e 86%,${bg})`);
    st.setProperty('--surf2',`color-mix(in srgb,#181c27 88%,${bg})`);
    st.setProperty('--st-elev',`color-mix(in srgb,#1e2331 88%,${bg})`);
    st.setProperty('--bdr','rgba(255,255,255,.09)');
    st.setProperty('--st-bdr-strong','rgba(255,255,255,.16)');
    st.setProperty('--st-hover','rgba(255,255,255,.055)');
    st.setProperty('--st-subtle','rgba(255,255,255,.035)');
  }
  st.setProperty('--acc',acc);
  st.setProperty('--acc2',acc2);
  st.setProperty('--btnTxt',btnTxt);
  st.setProperty('--accT',isLt?`color-mix(in srgb,${acc} 84%,#000)`:`color-mix(in srgb,${acc} 78%,#fff)`);
  st.setProperty('--accS',`color-mix(in srgb,${acc} ${isLt?'12%':'15%'},transparent)`);
  st.setProperty('--accB',`color-mix(in srgb,${acc} ${isLt?'36%':'44%'},transparent)`);
  st.setProperty('--t1',`color-mix(in srgb,${acc} ${isLt?'7%':'8%'},transparent)`);
  st.setProperty('--t2',`color-mix(in srgb,${acc2} ${isLt?'5%':'6%'},transparent)`);
  // Semantische Status- & NSC-Tokens (abgestimmt für Dark & Light Mode)
  st.setProperty('--st-ok',isLt?'#047857':'#34d399');
  st.setProperty('--st-ok-s',isLt?'rgba(4,120,87,.10)':'rgba(52,211,153,.13)');
  st.setProperty('--st-ok-b',isLt?'rgba(4,120,87,.30)':'rgba(52,211,153,.32)');
  st.setProperty('--st-warn',isLt?'#b45309':'#fbbf24');
  st.setProperty('--st-warn-s',isLt?'rgba(180,83,9,.10)':'rgba(251,191,36,.12)');
  st.setProperty('--st-warn-b',isLt?'rgba(180,83,9,.28)':'rgba(251,191,36,.32)');
  st.setProperty('--st-danger',isLt?'#be123c':'#fb7185');
  st.setProperty('--st-danger-s',isLt?'rgba(190,18,60,.09)':'rgba(251,113,133,.12)');
  st.setProperty('--st-danger-b',isLt?'rgba(190,18,60,.28)':'rgba(251,113,133,.32)');
  st.setProperty('--st-info',isLt?'#0369a1':'#38bdf8');
  st.setProperty('--st-info-s',isLt?'rgba(3,105,161,.10)':'rgba(56,189,248,.13)');
  st.setProperty('--st-info-b',isLt?'rgba(3,105,161,.28)':'rgba(56,189,248,.32)');
  st.setProperty('--st-npc',isLt?'#4338ca':'#a5b4fc');
  st.setProperty('--st-npc-s',isLt?'rgba(67,56,202,.09)':'rgba(165,180,252,.12)');
  st.setProperty('--st-npc-b',isLt?'rgba(67,56,202,.28)':'rgba(165,180,252,.30)');
  st.setProperty('--st-shadow',isLt?'0 1px 2px rgba(15,23,42,.05), 0 6px 18px rgba(15,23,42,.04)':'0 1px 2px rgba(0,0,0,.22), 0 8px 24px rgba(0,0,0,.14)');
  const bgL=$('bgLayer'), bgS=$('bgScrim');
  const safeBg=safeCssUrl(sc.bg);
  if(safeBg){
    const bl=Math.max(0,Math.min(20,toInt(sc.blur,0)));
    bgL.style.backgroundImage=`url("${safeBg}")`; bgL.style.backgroundSize=sc.fit||'cover';
    bgL.style.backgroundPosition=sc.pos==='top'?'center top':sc.pos==='bottom'?'center bottom':'center center';
    bgL.style.filter=bl>0?`blur(${bl}px)`:'none'; bgL.style.transform=bl>0?'scale(1.04)':'none';
    bgS.style.opacity=String(Math.max(0,Math.min(95,toInt(sc.overlay,75)))/100);
  }else{
    bgL.style.backgroundImage='radial-gradient(circle at 14% 6%,var(--t1),transparent 42%),radial-gradient(circle at 86% 10%,var(--t2),transparent 42%)';
    bgL.style.backgroundSize='cover'; bgL.style.backgroundPosition='center center'; bgL.style.filter='none'; bgL.style.transform='none'; bgS.style.opacity='0';
  }
}


try{
  CLOUD.serverUrl=localStorage.getItem('scherbensturm_cloud_url')||'';
  CLOUD.currentUser='';
  CLOUD.isAdmin=false;
  try{localStorage.removeItem('scherbensturm_cloud_admin');}catch(e){}
  CLOUD.diceToast=localStorage.getItem('scherbensturm_dice_toast')!=='0';
  CLOUD.lobbyDiceH=Math.max(180,Math.min(1200,toInt(localStorage.getItem('scherbensturm_lobby_dice_h'),340)));
  CLOUD.galleryCollapsed=localStorage.getItem('scherbensturm_lobby_gallery_collapsed')==='1';
  CLOUD.gmEnemiesOpen=localStorage.getItem('scherbensturm_lobby_gm_enemies_open')!=='0';
  CLOUD.templatesOpen=localStorage.getItem('scherbensturm_lobby_templates_open')==='1';
  CLOUD.activeCampaignId=localStorage.getItem('scherbensturm_active_campaign')||'default';
  CLOUD.registry=createEmptyRegistry();
  CLOUD.diceFeed=[];
  CLOUD.secretRolls=[];
}catch(e){warnCatch('Lokalen Startstand lesen',e);}

export function stepInvQtyValue(rawQty, delta = 0) {
  const d = toInt(delta, 0);
  const str = String(rawQty ?? '').trim();
  if (!str) return String(Math.max(0, 1 + d));
  if (/^\d+$/.test(str)) {
    return String(Math.max(0, toInt(str, 0) + d));
  }
  const m = str.match(/^(\d+)([\s\S]*)$/);
  if (m) {
    const next = Math.max(0, toInt(m[1], 0) + d);
    return `${next}${m[2]}`;
  }
  return String(Math.max(0, 1 + d));
}

export function filterInventoryItems(items, invSections = [], opts = {}) {
  const list = Array.isArray(items) ? items : [];
  const secs = Array.isArray(invSections) ? invSections : [];
  const bagFilter = String(opts.bagFilter || 'all');
  const typeFilter = String(opts.typeFilter || 'all');
  const q = String(opts.query || '').trim().toLowerCase();
  const isLinkedEquippedFn = typeof opts.isLinkedEquippedFn === 'function'
    ? opts.isLinkedEquippedFn
    : (it) => Boolean(it?.equipped);

  const secById = new Map();
  secs.forEach((s) => { if (s && s.id) secById.set(s.id, s); });

  let allowedSecIds = null;
  if (bagFilter && bagFilter !== 'all' && bagFilter !== '__none__' && secById.has(bagFilter)) {
    allowedSecIds = new Set([bagFilter]);
    const queue = [bagFilter];
    while (queue.length) {
      const curId = queue.shift();
      for (const s of secs) {
        if (s && s.id && s.parentSectionId === curId && !allowedSecIds.has(s.id)) {
          allowedSecIds.add(s.id);
          queue.push(s.id);
        }
      }
    }
  }

  return list.filter((it) => {
    if (!it) return false;
    const sid = (it.sectionId && secById.has(it.sectionId)) ? it.sectionId : '';
    if (bagFilter === '__none__') {
      if (sid) return false;
    } else if (allowedSecIds) {
      if (!allowedSecIds.has(sid)) return false;
    }

    const lnk = it.linkedEq && typeof it.linkedEq === 'object' ? it.linkedEq : null;
    if (typeFilter === 'consumable') {
      if (lnk || !it.consumable) return false;
    } else if (typeFilter === 'equipped') {
      const eqOn = lnk ? Boolean(isLinkedEquippedFn(it)) : (it.equipped === true);
      if (!eqOn) return false;
    } else if (typeFilter === 'linked') {
      if (!lnk) return false;
    } else if (typeFilter === 'mods') {
      if (!Array.isArray(it.eqMods) || !it.eqMods.length) return false;
    }

    if (q) {
      const secName = sid ? String(secById.get(sid)?.name || '') : '';
      const hay = `${it.name || ''}\n${it.category || ''}\n${it.notes || ''}\n${secName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}


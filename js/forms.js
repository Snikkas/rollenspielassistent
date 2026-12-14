import {
  PALETTES, COL_PRESETS, ATTRS, DEF_SIZE_CATS
} from './constants.js';
import {
  esc, clone, uid, toInt, isHex, fmtSign
} from './utils.js';
import {
  hooks
} from './ui-hooks.js';
import {
  S, D, UI, CLOUD, openCtxMenu, closeCtxMenu, toast, save, applyTheme,
  makeDefaultFormsState, normFormEntry, getBaseForm, getActiveForm, isAlternateFormActive,
  syncActiveFormSnapshot, extractFormAppearance, applyFormAppearanceToSheet,
  normalizeThemeSlot, makeStyleSlot
} from './state.js';
import {
  invalidateModsCache, calcActiveMods, getLpMax, getMlpMax, getApMax, getMapMax, getCharSizeInfo
} from './calc.js';
import {
  syncDiceFromSheet, renderDice
} from './dice.js';

export const FORM_ICON_PRESETS=['🧑','🐺','🐻','🦅','🐍','🐉','🦊','🐈','🦌','🦋','👻','🔥','❄️','⚡','🌙','⚔️','🛡️','✨'];

export const FORM_TRANSFER_MODES=[
  {
    k:'ratio',
    icon:'⚖️',
    label:'Verhältnis (Standard)',
    short:'Verhältnis',
    desc:'Überträgt den prozentualen Füllstand von LP, mLP, AP & mAP (z. B. 40/60 LP → 20/30 LP bei halbem Maximum).'
  },
  {
    k:'absolute',
    icon:'🔢',
    label:'Absolut',
    short:'Absolut',
    desc:'Übernimmt die aktuellen Zahlenwerte direkt (maximal bis zum neuen Maximum der Zielform).'
  },
  {
    k:'none',
    icon:'🔀',
    label:'Gar nicht (getrennt)',
    short:'Getrennt',
    desc:'Keine Übertragung: Jede Form behält ihre eigenen gespeicherten aktuellen LP, mLP, AP & mAP.'
  }
];

export function ensureSheetFormsReady(sheet=S){
  const t=sheet||S;
  if(!t.forms||typeof t.forms!=='object') t.forms=makeDefaultFormsState();
  if(!Array.isArray(t.forms.items)) t.forms.items=[];
  if(!t.forms.items.length){
    const base=normFormEntry({
      id:'base',
      isBase:true,
      name:'Grundform',
      icon:'🧑',
      useOwnAvatar:true,
      avatar:String(t.profile?.avatar||''),
      useOwnTheme:true,
      theme:extractFormAppearance(t.appearance,t.customPalettes||[])
    },t,t.customPalettes||[]);
    t.forms.items=[base];
    t.forms.activeFormId='base';
  }
  if(!t.forms.items.some(f=>f&&(f.isBase||f.id==='base'))){
    t.forms.items.unshift(normFormEntry({
      id:'base',
      isBase:true,
      name:'Grundform',
      icon:'🧑',
      useOwnAvatar:true,
      avatar:String(t.profile?.avatar||''),
      useOwnTheme:true,
      theme:extractFormAppearance(t.appearance,t.customPalettes||[])
    },t,t.customPalettes||[]));
  }
  if(!t.forms.items.some(f=>f&&f.id===t.forms.activeFormId)){
    t.forms.activeFormId=getBaseForm(t)?.id||'base';
  }
  if(!['ratio','absolute','none'].includes(t.forms.secTransferMode)){
    t.forms.secTransferMode='ratio';
  }
  return t.forms;
}

export function getFormEffectiveAvatar(form,sheet=S){
  const t=sheet||S;
  if(!form) return String(t.profile?.avatar||'');
  if(form.isBase||form.useOwnAvatar) return String(form.avatar||'');
  const bf=getBaseForm(t);
  return String(bf?.avatar||t.profile?.avatar||'');
}

function calcTransferredCurrent(oldCur,oldMax,newMax,mode){
  if(mode==='none') return null;
  if(mode==='absolute'){
    return Math.min(oldCur,newMax);
  }
  // mode === 'ratio'
  if(oldMax>0){
    return Math.round((oldCur/oldMax)*newMax);
  }
  return Math.min(oldCur,newMax);
}

export function switchCharacterForm(targetFormId,opts={}){
  const fs=ensureSheetFormsReady(S);
  if(!fs.enabled&&!opts.force) return false;
  const target=fs.items.find(f=>f&&f.id===targetFormId);
  if(!target) return false;
  const current=getActiveForm(S);
  if(current&&current.id===target.id&&!opts.force) return false;

  const mode=['ratio','absolute','none'].includes(opts.transferMode)?opts.transferMode:(fs.secTransferMode||'ratio');
  const M1=calcActiveMods(S);
  const oldPools={
    lp:{cur:toInt(S.secondary.lpCurrent,0),max:Math.max(0,getLpMax(M1,S))},
    mlp:{cur:toInt(S.secondary.mlpCurrent,0),max:Math.max(0,getMlpMax(M1,S))},
    ap:{cur:toInt(S.secondary.apCurrent,0),max:Math.max(0,getApMax(M1,S))},
    map:{cur:toInt(S.secondary.mapCurrent,0),max:Math.max(0,getMapMax(M1,S))}
  };

  // Save current live sheet fields into the form we are leaving
  syncActiveFormSnapshot(S);

  const baseForm=getBaseForm(S);
  fs.activeFormId=target.id;

  // Apply target form's fields onto S
  S.profile.ancestry=String(target.ancestry??'');
  S.profile.concept=String(target.concept??'');
  S.profile.avatar=target.isBase
    ?String(target.avatar||'')
    :(target.useOwnAvatar?String(target.avatar||''):String(baseForm?.avatar||''));
  S.attributes=clone(target.attributes);
  S.secondary=clone(target.secondary);
  S.charSize=clone(target.charSize);
  S.thresholds=clone(target.thresholds);
  S.bst=toInt(target.bst,1);
  S.bstOvr=String(target.bstOvr??'');
  S.movements=clone(target.movements);
  S.hitZones=clone(target.hitZones);
  S.lastHzRoll=target.lastHzRoll??null;
  S.lastSubHzRoll=target.lastSubHzRoll??null;
  S.lastSubHzZone=String(target.lastSubHzZone||'');

  // Apply target form's theme (or restore base theme)
  if(target.isBase||!target.useOwnTheme){
    if(baseForm?.theme) applyFormAppearanceToSheet(S,baseForm.theme);
  }else if(target.theme){
    applyFormAppearanceToSheet(S,target.theme);
  }

  invalidateModsCache(S);
  const M2=calcActiveMods(S);
  const newMaxes={
    lp:Math.max(0,getLpMax(M2,S)),
    mlp:Math.max(0,getMlpMax(M2,S)),
    ap:Math.max(0,getApMax(M2,S)),
    map:Math.max(0,getMapMax(M2,S))
  };

  if(mode!=='none'){
    const nLp=calcTransferredCurrent(oldPools.lp.cur,oldPools.lp.max,newMaxes.lp,mode);
    const nMlp=calcTransferredCurrent(oldPools.mlp.cur,oldPools.mlp.max,newMaxes.mlp,mode);
    const nAp=calcTransferredCurrent(oldPools.ap.cur,oldPools.ap.max,newMaxes.ap,mode);
    const nMap=calcTransferredCurrent(oldPools.map.cur,oldPools.map.max,newMaxes.map,mode);
    if(nLp!==null) S.secondary.lpCurrent=nLp;
    if(nMlp!==null) S.secondary.mlpCurrent=nMlp;
    if(nAp!==null) S.secondary.apCurrent=nAp;
    if(nMap!==null) S.secondary.mapCurrent=nMap;
  }

  syncActiveFormSnapshot(S);
  applyTheme();
  syncDiceFromSheet();
  hooks.renderHeader?.();
  hooks.renderMain?.();
  if(D.open) renderDice();
  if(UI.modal==='forms'||UI.modal==='imgMenu'||UI.modal==='settings') hooks.renderModal?.();
  if(!CLOUD.viewingRemote){
    hooks.syncOwnCharToInitiative?.();
    hooks.broadcastSheetResources?.();
    save(true);
  }

  if(!opts.silent){
    const lpChanged=oldPools.lp.max!==newMaxes.lp||oldPools.lp.cur!==S.secondary.lpCurrent;
    const lpNote=lpChanged?` • LP ${S.secondary.lpCurrent}/${newMaxes.lp}`:'';
    toast(`${target.icon||'🦋'} Form aktiv: ${target.name}${lpNote}`);
  }
  return true;
}

export function toggleFormsEnabled(nextEnabled){
  const enable=Boolean(nextEnabled);
  const fs=ensureSheetFormsReady(S);
  if(enable){
    syncActiveFormSnapshot(S);
    fs.enabled=true;
    if(fs.items.length===1){
      // Keep base form ready; user can add forms immediately
      const bf=getBaseForm(S);
      if(bf) bf.theme=extractFormAppearance(S.appearance,S.customPalettes||[]);
    }
    hooks.renderHeader?.();
    hooks.renderMain?.();
    if(UI.modal==='forms'||UI.modal==='settings') hooks.renderModal?.();
    save(true);
    toast('🦋 Charakter-Formen aktiviert – lege jetzt zusätzliche Formen oder Extrabilder an.');
    return true;
  }
  // Disabling: safely switch back to base form first so base character stats are restored
  if(isAlternateFormActive(S)){
    switchCharacterForm('base',{force:true,silent:true});
  }else{
    syncActiveFormSnapshot(S);
  }
  fs.enabled=false;
  hooks.renderHeader?.();
  hooks.renderMain?.();
  if(UI.modal==='forms'||UI.modal==='settings') hooks.renderModal?.();
  save(true);
  toast('Charakter-Formen deaktiviert (Grundform wieder aktiv, angelegte Formen bleiben gespeichert).');
  return true;
}

export function setFormSecTransferMode(mode){
  const fs=ensureSheetFormsReady(S);
  fs.secTransferMode=['ratio','absolute','none'].includes(mode)?mode:'ratio';
  save(true);
  if(UI.modal==='forms') hooks.renderModal?.();
}

export function createCharacterForm(opts={}){
  const fs=ensureSheetFormsReady(S);
  syncActiveFormSnapshot(S);
  const srcForm=(opts.cloneFromId?fs.items.find(f=>f.id===opts.cloneFromId):null)||getBaseForm(S);
  const usedIcons=new Set(fs.items.map(f=>f.icon));
  const pickIcon=opts.icon||FORM_ICON_PRESETS.find(ic=>!usedIcons.has(ic)&&ic!=='🧑')||'🐺';
  const defaultName=opts.name||`Form ${fs.items.length}`;
  const rawCopy=srcForm?clone(srcForm):{};
  const newForm=normFormEntry({
    ...rawCopy,
    id:uid(),
    isBase:false,
    name:defaultName,
    icon:pickIcon,
    color:opts.color||'',
    notes:opts.notes||'',
    useOwnAvatar:Boolean(opts.useOwnAvatar),
    avatar:opts.useOwnAvatar?String(opts.avatar||''):'',
    useOwnTheme:Boolean(opts.useOwnTheme),
    theme:opts.useOwnTheme?extractFormAppearance(S.appearance,S.customPalettes||[]):null
  },S,S.customPalettes||[]);
  fs.enabled=true;
  fs.items.push(newForm);
  save(true);
  if(opts.switchNow){
    switchCharacterForm(newForm.id,{silent:true});
    toast(`${newForm.icon} Neue Form „${newForm.name}“ erstellt & aktiviert!`);
  }else{
    hooks.renderHeader?.();
    if(UI.modal==='forms') hooks.renderModal?.();
    toast(`${newForm.icon} Neue Form „${newForm.name}“ angelegt.`);
  }
  return newForm;
}

export function duplicateCharacterForm(formId){
  const fs=ensureSheetFormsReady(S);
  syncActiveFormSnapshot(S);
  const src=fs.items.find(f=>f&&f.id===formId);
  if(!src) return null;
  const copy=normFormEntry({
    ...clone(src),
    id:uid(),
    isBase:false,
    name:`${src.name} (Kopie)`,
    useOwnAvatar:src.isBase?false:Boolean(src.useOwnAvatar),
    avatar:src.isBase?'':String(src.avatar||''),
    useOwnTheme:src.isBase?false:Boolean(src.useOwnTheme),
    theme:src.isBase?null:(src.theme?clone(src.theme):null)
  },S,S.customPalettes||[]);
  const idx=fs.items.indexOf(src);
  fs.items.splice(idx+1,0,copy);
  save(true);
  hooks.renderHeader?.();
  if(UI.modal==='forms') hooks.renderModal?.();
  toast(`📋 Form „${copy.name}“ dupliziert.`);
  return copy;
}

export function deleteCharacterForm(formId){
  const fs=ensureSheetFormsReady(S);
  const target=fs.items.find(f=>f&&f.id===formId);
  if(!target||target.isBase||target.id==='base') return false;
  if(fs.activeFormId===target.id){
    switchCharacterForm('base',{force:true,silent:true});
  }
  fs.items=fs.items.filter(f=>f&&f.id!==target.id);
  if(UI.confirmDelFormId===target.id) UI.confirmDelFormId=null;
  save(true);
  hooks.renderHeader?.();
  hooks.renderMain?.();
  if(UI.modal==='forms') hooks.renderModal?.();
  toast(`🗑️ Form „${target.name}“ entfernt.`);
  return true;
}

export function moveCharacterForm(formId,dir){
  const fs=ensureSheetFormsReady(S);
  const idx=fs.items.findIndex(f=>f&&f.id===formId);
  if(idx<=0) return false; // index 0 is always base form
  const ni=idx+Number(dir);
  if(ni<=0||ni>=fs.items.length) return false;
  const [item]=fs.items.splice(idx,1);
  fs.items.splice(ni,0,item);
  save(true);
  hooks.renderHeader?.();
  if(UI.modal==='forms') hooks.renderModal?.();
  return true;
}

export function setFormUseOwnTheme(formId,enabled){
  const fs=ensureSheetFormsReady(S);
  syncActiveFormSnapshot(S);
  const form=fs.items.find(f=>f&&f.id===formId);
  if(!form||form.isBase) return;
  form.useOwnTheme=Boolean(enabled);
  if(form.useOwnTheme&&!form.theme){
    const bf=getBaseForm(S);
    form.theme=extractFormAppearance(bf?.theme||S.appearance,S.customPalettes||[]);
  }
  if(fs.activeFormId===form.id){
    const bf=getBaseForm(S);
    if(form.useOwnTheme&&form.theme) applyFormAppearanceToSheet(S,form.theme);
    else if(bf?.theme) applyFormAppearanceToSheet(S,bf.theme);
    applyTheme();
  }
  save(true);
  if(UI.modal==='forms') hooks.renderModal?.();
}

export function setFormPalette(formId,palId){
  const fs=ensureSheetFormsReady(S);
  syncActiveFormSnapshot(S);
  const form=fs.items.find(f=>f&&f.id===formId);
  if(!form) return;
  if(!form.isBase) form.useOwnTheme=true;
  if(!form.theme) form.theme=extractFormAppearance(S.appearance,S.customPalettes||[]);
  const cp=(S.customPalettes||[]).find(p=>p.id===palId);
  if(cp){
    form.theme.global=normalizeThemeSlot({...form.theme.global,palette:cp.id,customColors:{...cp}},S.customPalettes||[]);
    form.theme.dark=!cp.isLt;
  }else if(PALETTES[palId]){
    form.theme.global=normalizeThemeSlot({...form.theme.global,palette:palId,customColors:null},S.customPalettes||[]);
  }
  if(fs.activeFormId===form.id){
    applyFormAppearanceToSheet(S,form.theme);
    applyTheme();
  }
  save(true);
  if(UI.modal==='forms') hooks.renderModal?.();
}

export function setFormDarkMode(formId,isDark){
  const fs=ensureSheetFormsReady(S);
  syncActiveFormSnapshot(S);
  const form=fs.items.find(f=>f&&f.id===formId);
  if(!form) return;
  if(!form.isBase) form.useOwnTheme=true;
  if(!form.theme) form.theme=extractFormAppearance(S.appearance,S.customPalettes||[]);
  form.theme.dark=Boolean(isDark);
  if(fs.activeFormId===form.id){
    applyFormAppearanceToSheet(S,form.theme);
    applyTheme();
  }
  save(true);
  if(UI.modal==='forms') hooks.renderModal?.();
}

export function setFormUseOwnAvatar(formId,enabled){
  const fs=ensureSheetFormsReady(S);
  syncActiveFormSnapshot(S);
  const form=fs.items.find(f=>f&&f.id===formId);
  if(!form||form.isBase) return;
  form.useOwnAvatar=Boolean(enabled);
  if(fs.activeFormId===form.id){
    const bf=getBaseForm(S);
    S.profile.avatar=form.useOwnAvatar?String(form.avatar||''):String(bf?.avatar||'');
    hooks.renderHeader?.();
  }
  save(true);
  if(UI.modal==='forms') hooks.renderModal?.();
}

export function openFormSwitcherMenu(anchorEl){
  if(!S.forms?.enabled) return;
  const fs=ensureSheetFormsReady(S);
  syncActiveFormSnapshot(S);
  const activeId=fs.activeFormId;
  const items=[
    {type:'label',label:`Form wechseln (${FORM_TRANSFER_MODES.find(m=>m.k===fs.secTransferMode)?.short||'Verhältnis'})`},
    ...fs.items.map(f=>{
      const isAct=f.id===activeId;
      const lpBase=Math.floor((toInt(f.attributes?.KO?.vw,20)+toInt(f.attributes?.KO?.pot,0)+toInt(f.attributes?.KO?.mod,0)+toInt(f.attributes?.ST?.vw,20)+toInt(f.attributes?.ST?.pot,0)+toInt(f.attributes?.ST?.mod,0))/5)+toInt(f.secondary?.lpMod,0);
      const subBits=[f.ancestry||'',`Basis-LP ~${Math.max(0,lpBase)}`].filter(Boolean);
      if(!f.isBase&&f.useOwnTheme) subBits.push('🎨 eigenes Theme');
      return {
        icon:f.icon||(f.isBase?'🧑':'🐺'),
        label:f.name||(f.isBase?'Grundform':'Form'),
        sub:subBits.join(' • '),
        active:isAct,
        badge:isAct?'Aktiv':'',
        onClick:()=>{switchCharacterForm(f.id);}
      };
    }),
    {sep:true},
    {icon:'⚙️',label:'Formen & Extrabilder verwalten…',sub:'Formen anlegen, Bilder, Farblayouts & Übertragung',action:'open-forms-modal'}
  ];
  openCtxMenu({
    key:'hdr-form-switcher',
    title:'🦋 Charakter-Formen',
    anchorEl,
    align:'left',
    minWidth:250,
    items
  });
}

export function renderHeaderFormBarHtml(sheet=S){
  const t=sheet||S;
  if(!t?.forms?.enabled) return '';
  const items=Array.isArray(t.forms.items)&&t.forms.items.length?t.forms.items:[];
  if(!items.length) return '';
  const active=getActiveForm(t)||items[0];
  const canEdit=!CLOUD.viewingRemote;
  return `<div class="pt-1 border-t bdr-line flex items-center gap-1.5 min-w-0">
    <span class="text-[10px] font-extrabold t-mut uppercase tracking-wider shrink-0 hidden sm:inline" data-tip="Aktive Charakter-Form (SP bleiben immer bei der Grundform)">🦋 Form:</span>
    <div class="flex items-center gap-1 overflow-x-auto min-w-0 flex-1 py-0.5 no-scrollbar">
      ${items.map(f=>{
        const isAct=f.id===active.id;
        const av=getFormEffectiveAvatar(f,t);
        const colBdr=isHex(f.color)?(isAct?`border-color:${esc(f.color)};background:color-mix(in srgb,${esc(f.color)} 24%,var(--surf2));color:var(--txt)`:`border-color:color-mix(in srgb,${esc(f.color)} 45%,var(--bdr))`):'';
        const thumb=av
          ?`<span class="w-4 h-4 rounded-full overflow-hidden border border-white/25 shrink-0 inline-block"><img src="${av}" alt="" class="w-full h-full object-cover"/></span>`
          :`<span class="text-xs leading-none shrink-0">${esc(f.icon||(f.isBase?'🧑':'🐺'))}</span>`;
        return `<button type="button" data-action="form-switch" data-id="${esc(f.id)}" aria-pressed="${isAct?'true':'false'}" data-tip="${esc(`${f.name}${f.isBase?' (Grundform)':''}${f.ancestry?` • ${f.ancestry}`:''}${!f.isBase&&f.useOwnTheme?' • eigenes Farblayout':''}\nKlicken zum Wechseln`)}" class="btn py-0.5 px-2 text-[11px] font-extrabold whitespace-nowrap shrink-0 gap-1.5 ${isAct&&!isHex(f.color)?'btn-pri':(!isAct?'opacity-80 hover:opacity-100':'')}" ${colBdr?`style="${colBdr}"`:''}>${thumb}<span>${esc(f.name)}</span>${isAct?`<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>`:''}</button>`;
      }).join('')}
    </div>
    ${canEdit?`<button type="button" data-action="open-forms-modal" data-tip="Formen, Extrabilder, Farblayouts &amp; Sekundärwert-Übertragung verwalten" class="btn py-0.5 px-2 text-[11px] font-bold shrink-0">⚙️<span class="hidden sm:inline"> Formen</span></button>`:''}
  </div>`;
}

export function renderFormsModalHtml(){
  const fs=ensureSheetFormsReady(S);
  if(fs.enabled) syncActiveFormSnapshot(S);
  const enabled=Boolean(fs.enabled);
  const activeId=fs.activeFormId;
  const curMode=fs.secTransferMode||'ratio';
  const palsList=[
    ...Object.entries(PALETTES).map(([k,v])=>({id:k,name:v[0],sub:v[1],dots:v[2],isCustom:false})),
    ...(S.customPalettes||[]).map(cp=>({id:cp.id,name:`★ ${cp.name}`,sub:cp.isLt?'Eigene (Hell)':'Eigene (Dunkel)',dots:[cp.bg,cp.acc,cp.acc2],isCustom:true}))
  ];

  const formCardsHtml=fs.items.map((f,idx)=>{
    const isBase=Boolean(f.isBase||f.id==='base');
    const isAct=f.id===activeId;
    const effAv=getFormEffectiveAvatar(f,S);
    const hasOwnAv=isBase?Boolean(f.avatar):Boolean(f.useOwnAvatar&&f.avatar);
    const szLabel=(()=>{
      const lv=toInt(f.charSize?.level,0);
      const custom=(Array.isArray(f.charSize?.customLevels)?f.charSize.customLevels:[]).find(x=>toInt(x.level,NaN)===lv);
      const def=DEF_SIZE_CATS.find(x=>x.level===lv);
      return custom?.label||def?.label||`Stufe ${fmtSign(lv)}`;
    })();
    const koTot=toInt(f.attributes?.KO?.vw,20)+toInt(f.attributes?.KO?.pot,0)+toInt(f.attributes?.KO?.mod,0)+(Array.isArray(f.attributes?.KO?.tr)?f.attributes.KO.tr.filter(Boolean).length*5:0);
    const stTot=toInt(f.attributes?.ST?.vw,20)+toInt(f.attributes?.ST?.pot,0)+toInt(f.attributes?.ST?.mod,0)+(Array.isArray(f.attributes?.ST?.tr)?f.attributes.ST.tr.filter(Boolean).length*5:0);
    const auTot=toInt(f.attributes?.AU?.vw,20)+toInt(f.attributes?.AU?.pot,0)+toInt(f.attributes?.AU?.mod,0)+(Array.isArray(f.attributes?.AU?.tr)?f.attributes.AU.tr.filter(Boolean).length*5:0);
    const wkTot=toInt(f.attributes?.WK?.vw,20)+toInt(f.attributes?.WK?.pot,0)+toInt(f.attributes?.WK?.mod,0)+(Array.isArray(f.attributes?.WK?.tr)?f.attributes.WK.tr.filter(Boolean).length*5:0);
    const lpBase=Math.max(0,Math.floor((koTot+stTot)/5)+toInt(f.secondary?.lpMod,0));
    const mlpBase=Math.max(0,Math.floor((auTot+wkTot)/5)+toInt(f.secondary?.mlpMod,0));
    const mv0=Array.isArray(f.movements)&&f.movements[0]?`${f.movements[0].type} ${f.movements[0].base}m`:'—';
    const curPalId=f.theme?.global?.palette||'azur';
    const curDark=f.theme?.dark!==undefined?Boolean(f.theme.dark):true;
    const isDelConfirm=UI.confirmDelFormId===f.id;

    return `<div class="subcard p-3 space-y-2.5 border ${isAct?'border-2 bdr-acc ring-1 ring-sky-400/25':'bdr-line'}" ${isHex(f.color)?`style="border-left:4px solid ${esc(f.color)}"`:''}>
      <div class="flex flex-col sm:flex-row sm:items-start gap-3 min-w-0">
        <div class="flex items-start gap-2.5 shrink-0">
          <button type="button" data-action="pick-form-avatar" data-id="${esc(f.id)}" data-tip="${esc(`Bild für „${f.name}“ hochladen, ansehen oder entfernen`)}" class="w-16 h-16 rounded-xl overflow-hidden border-2 ${hasOwnAv?'bdr-acc':'border-dashed bdr-line'} bg-black/25 flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90 relative group">
            ${effAv?`<img src="${effAv}" alt="${esc(f.name)}" class="w-full h-full object-cover ${!isBase&&!f.useOwnAvatar?'opacity-60':''}"/>`:`<span class="text-2xl">${esc(f.icon||(isBase?'🧑':'🐺'))}</span>`}
            <span class="absolute inset-x-0 bottom-0 bg-black/70 text-[9px] font-black text-white py-0.5 text-center">${hasOwnAv?'Bild ✎':'+ Bild'}</span>
          </button>
          <div class="sm:hidden flex-1 min-w-0 space-y-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${isBase?`<span class="px-1.5 py-0.5 rounded bg-acc-soft border bdr-acc text-acc text-[10px] font-black">Grundform</span>`:`<span class="px-1.5 py-0.5 rounded bg-black/25 border bdr-line t-mut text-[10px] font-bold">Alternativform</span>`}
              ${isAct?`<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 text-[10px] font-black">✓ Aktiv</span>`:''}
            </div>
            <div class="text-[11px] t-mut tabular">LP ~${lpBase} • mLP ~${mlpBase} • ${esc(szLabel)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0 space-y-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <input data-form-field="${esc(f.id)}:icon" type="text" value="${esc(f.icon||(isBase?'🧑':'🐺'))}" maxlength="8" aria-label="Symbol" data-tip="Emoji / Symbol für diese Form" class="inp w-12 text-center text-sm py-1 px-1 shrink-0"/>
            <input data-form-field="${esc(f.id)}:name" type="text" value="${esc(f.name)}" placeholder="Formname (z. B. Wolf, Bär, Schattengestalt)..." class="inp flex-1 min-w-[130px] font-extrabold text-sm py-1 px-2"/>
            ${isBase?`<span class="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-acc-soft border bdr-acc text-acc text-[10px] font-black shrink-0">Grundform (SP-Basis)</span>`:''}
            ${isAct
              ?`<span class="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 text-[11px] font-black shrink-0">✓ Aktiv</span>`
              :`<button type="button" data-action="form-switch" data-id="${esc(f.id)}" class="btn btn-pri py-1 px-2.5 text-xs font-black shrink-0">▶ Aktivieren</button>`}
          </div>
          <div class="flex flex-wrap items-center gap-1.5 text-[11px] t-mut tabular">
            <span class="px-1.5 py-0.5 rounded bg-black/20 border bdr-line">❤️ Basis-LP ~<strong class="text-inherit">${lpBase}</strong></span>
            <span class="px-1.5 py-0.5 rounded bg-black/20 border bdr-line">🧠 Basis-mLP ~<strong class="text-inherit">${mlpBase}</strong></span>
            <span class="px-1.5 py-0.5 rounded bg-black/20 border bdr-line">📏 ${esc(szLabel)}</span>
            <span class="px-1.5 py-0.5 rounded bg-black/20 border bdr-line">🏃 ${esc(mv0)}</span>
            ${f.ancestry?`<span class="px-1.5 py-0.5 rounded bg-black/20 border bdr-line">🧬 ${esc(f.ancestry)}</span>`:''}
          </div>
          <div class="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <div class="flex items-center gap-1 flex-wrap" data-tip="Schnellauswahl Symbol">
              ${FORM_ICON_PRESETS.slice(0,10).map(ic=>`<button type="button" data-action="form-set-icon" data-id="${esc(f.id)}" data-val="${esc(ic)}" class="w-6 h-6 rounded border text-xs inline-flex items-center justify-center cursor-pointer ${f.icon===ic?'bdr-acc bg-acc-soft':'bdr-line bg-black/20 opacity-75 hover:opacity-100'}">${ic}</button>`).join('')}
            </div>
            <div class="flex items-center gap-1 ml-auto" data-tip="Akzentfarbe für den Form-Button im Header">
              <span class="text-[10px] t-mut font-bold">Farbe:</span>
              <input data-form-field="${esc(f.id)}:color" type="color" value="${isHex(f.color)?esc(f.color):'#0ea5e9'}" class="w-7 h-7 rounded cursor-pointer border bdr-line bg-transparent p-0.5"/>
              ${isHex(f.color)?`<button type="button" data-action="form-clear-color" data-id="${esc(f.id)}" data-tip="Farbe zurücksetzen" class="btn py-0.5 px-1.5 text-[10px]">✕</button>`:''}
            </div>
          </div>
          ${!isBase?`<div class="pt-2 border-t bdr-line space-y-2 text-xs">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <label class="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                <input type="checkbox" data-action="form-toggle-own-avatar" data-id="${esc(f.id)}" ${f.useOwnAvatar?'checked':''}/>
                <span>🖼️ Eigenes Bild nutzen</span>
                <span class="text-[10px] t-mut font-normal">${f.useOwnAvatar?'(dieses Formbild)':'(erbt Grundform-Bild)'}</span>
              </label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                <input type="checkbox" data-action="form-toggle-own-theme" data-id="${esc(f.id)}" ${f.useOwnTheme?'checked':''}/>
                <span>🎨 Eigenes Farblayout</span>
              </label>
            </div>
            ${f.useOwnTheme?`<div class="p-2 rounded-lg bg-black/20 border bdr-line flex flex-wrap items-center gap-2">
              <select data-form-palette="${esc(f.id)}" aria-label="Farbpalette für ${esc(f.name)}" class="inp py-1 px-2 text-xs font-bold flex-1 min-w-[150px]">
                ${palsList.map(p=>`<option value="${esc(p.id)}" ${curPalId===p.id?'selected':''}>${esc(p.name)} (${esc(p.sub)})</option>`).join('')}
              </select>
              <button type="button" data-action="form-toggle-dark" data-id="${esc(f.id)}" data-tip="Zwischen Dunkel- und Hellmodus für diese Form wechseln" class="btn py-1 px-2 text-xs font-bold shrink-0">${curDark?'🌙 Dunkel':'☀️ Hell'}</button>
              <button type="button" data-action="form-open-theme-settings" data-id="${esc(f.id)}" data-tip="Aktiviert diese Form und öffnet Optionen &amp; Design (z. B. für eigenes Hintergrundbild oder Tab-Farben)" class="btn py-1 px-2 text-xs bdr-acc bg-acc-soft text-acc font-bold shrink-0">⚙️ Design &amp; Hintergrund…</button>
            </div>`:''}
          </div>`:''}
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t bdr-line">
            <span class="text-[10px] t-mut">${isAct?'Änderungen in Tab 1 (Attribute, Größe, Schwellen, Bewegung, Trefferzonen) &amp; Header speichern direkt in dieser Form.':'Aktiviere diese Form, um ihre Attribute, Größe, Schwellen, Bewegung, Trefferzonen &amp; Volk/Konzept direkt im Bogen zu bearbeiten.'}</span>
            <div class="flex items-center gap-1 shrink-0">
              ${!isBase&&idx>1?`<button type="button" data-action="form-move" data-id="${esc(f.id)}" data-dir="-1" data-tip="Nach oben" class="btn py-0.5 px-1.5 text-[11px]">▲</button>`:''}
              ${!isBase&&idx<fs.items.length-1?`<button type="button" data-action="form-move" data-id="${esc(f.id)}" data-dir="1" data-tip="Nach unten" class="btn py-0.5 px-1.5 text-[11px]">▼</button>`:''}
              <button type="button" data-action="form-dup" data-id="${esc(f.id)}" data-tip="Form duplizieren (übernimmt alle Werte als Vorlage)" class="btn py-0.5 px-2 text-[11px]">📋 Kopieren</button>
              ${!isBase?(isDelConfirm
                ?`<button type="button" data-action="form-del-confirm" data-id="${esc(f.id)}" class="btn btn-err py-0.5 px-2 text-[11px] font-black">⚠️ Wirklich löschen?</button><button type="button" data-action="form-del-cancel" class="btn py-0.5 px-2 text-[11px]">Abbrechen</button>`
                :`<button type="button" data-action="form-del-ask" data-id="${esc(f.id)}" data-tip="Diese Form löschen" class="btn py-0.5 px-2 text-[11px] hover:text-rose-400">🗑️</button>`):''}
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }).join('');

  return `<div class="card w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden p-0">
    <div class="p-3.5 sm:p-4 border-b bdr-line flex items-center justify-between gap-2 shrink-0">
      <div class="min-w-0">
        <h3 class="text-base sm:text-lg font-black truncate">🦋 Charakter-Formen &amp; Extrabilder</h3>
        <p class="text-[11px] t-mut">Alternative Formen (z. B. Tiergestalt, Verwandlung) mit eigenen Attributen, Größe, Schwellen, Bewegung, Trefferzonen, Bildern &amp; Farblayouts.</p>
      </div>
      <button type="button" data-action="close-modal" aria-label="Schließen" class="btn w-8 h-8 p-0 text-sm font-black shrink-0">✕</button>
    </div>
    <div class="modal-body p-3.5 sm:p-4 overflow-y-auto space-y-4">
      <div class="subcard p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border ${enabled?'bdr-acc bg-acc-soft/20':'bdr-line'}">
        <div class="space-y-0.5 min-w-0">
          <div class="font-extrabold text-sm flex items-center gap-2">
            <span>Form-Umschalter für diesen Charakter</span>
            <span class="px-1.5 py-0.5 rounded text-[10px] font-black ${enabled?'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300':'bg-black/25 border bdr-line t-mut'}">${enabled?'AKTIV':'AUS'}</span>
          </div>
          <p class="text-[11px] t-mut leading-snug">Wenn aktiviert, erscheint im Header ein Schnell-Umschalter. <strong>SP-Kosten &amp; Steigerungschronik bleiben immer an der Grundform</strong>; Kräfte, Fertigkeiten &amp; Ausrüstung bleiben geteilt.</p>
        </div>
        <button type="button" role="switch" aria-checked="${enabled?'true':'false'}" data-action="form-toggle-enabled" class="btn py-1.5 px-3 text-xs font-black shrink-0 ${enabled?'btn-ok':'btn-pri'}">${enabled?'✓ Formen aktiv (Ausschalten)':'🦋 Formen aktivieren'}</button>
      </div>

      ${enabled?`<div class="subcard p-3 space-y-2">
        <div class="text-xs font-extrabold text-acc">🔄 Übertragung aktueller Sekundärwerte (LP, mLP, AP, mAP) beim Formwechsel</div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          ${FORM_TRANSFER_MODES.map(m=>{
            const on=curMode===m.k;
            return `<button type="button" data-action="form-set-transfer" data-val="${m.k}" aria-pressed="${on?'true':'false'}" class="text-left p-2.5 rounded-xl border transition-all cursor-pointer space-y-1 ${on?'bdr-acc bg-acc-soft/30 ring-1 ring-sky-400/30':'bdr-line bg-black/15 hover:border-sky-400/50'}">
              <div class="text-xs font-black flex items-center justify-between gap-1"><span>${m.icon} ${esc(m.label)}</span>${on?'<span class="text-acc">✓</span>':''}</div>
              <p class="text-[11px] t-mut leading-snug">${esc(m.desc)}</p>
            </button>`;
          }).join('')}
        </div>
      </div>

      <div class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="text-xs font-extrabold uppercase tracking-wider t-mut">Angelegte Formen (${fs.items.length})</h4>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-action="form-add" data-switch="0" class="btn btn-pri py-1 px-2.5 text-xs font-black">+ Neue Form</button>
            <button type="button" data-action="form-add" data-switch="1" data-tip="Legt eine neue Form als Kopie der Grundform an und wechselt direkt hinein" class="btn py-1 px-2.5 text-xs bdr-acc bg-acc-soft text-acc font-bold">+ Neue Form &amp; aktivieren</button>
          </div>
        </div>
        ${formCardsHtml}
      </div>

      <div class="text-[11px] t-mut leading-relaxed px-1">
        💡 <strong>Tipp für Extrabilder:</strong> Du kannst auch einfach eine Form mit denselben Werten anlegen und nur ein anderes <strong>Bild</strong> (und optional ein eigenes <strong>Farblayout</strong>) hinterlegen – schon kannst du per 1 Klick im Header oder im Portrait-Menü dazwischen wechseln!
      </div>`:`<div class="subcard p-4 text-center space-y-2 border-dashed">
        <div class="text-sm font-extrabold">Formen sind für diesen Charakter derzeit ausgeschaltet.</div>
        <p class="text-xs t-mut max-w-md mx-auto">Aktiviere oben den Umschalter, um z. B. Tiergestalten, Kampfhaltungen, Verwandlungen oder zusätzliche Charakterbilder &amp; Farblayouts anzulegen.</p>
      </div>`}
    </div>
  </div>`;
}

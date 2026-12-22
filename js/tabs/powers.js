import {
  ATTRS, STATUS_DEFS, DEF_MAIN_ARTS, DEF_ACTION_SUBS, DEF_PW_TAGS, PW_TIERS, PW_TIER_BADGE_CLS, DYN_FACTOR_PRESETS, DYN_ROUND_OPTS, DYN_TARGET_OPTS, PW_READ_WIDTH_PRESETS
} from '../constants.js';
import {
  findVisibleBtn, $, esc, toInt, fmtSign, sortAlpha, stripHtml, toRtfHtml, cardColorStyle, renderItemBadgeHtml, canSetSecParent, sanitizeSecHierarchy
} from '../utils.js';
import {
  hooks
} from '../ui-hooks.js';
import {
  openCtxMenu, toast, save, getPwMainArts, getPwTermTip, isReservedPwTerm, getPwTierKey, getSheetDmgTypeList, getSheetMlpDmgTypeList, getPowerRollCount, getPowerRollAt, setPowerRollAt, findStatusDef, getStatusSpecKeys, getStatusSpecStacksForKey, statusSpecMatchesRollIdx, isPowerFormSelectionActive, isPowerAvailableInActiveForm, isActiveFormSeparate, getActiveForm, getEffectivePowerFormIds, S, D, CLOUD, isMobileLayout, pwQuickKey, UI
} from '../state.js';
import {
  getStatusEffValues, getAvailableUseResources, getActivePwUseCosts, formatPwUseCosts, getReservablePwCosts, getStatGroups, getDynVarGroups, buildDynFormulaSpec, getDynPresetSelectVal, getPwBuilderToken, SIT_SCOPE_LABELS, evalDynamicFormula, extractDynamicFormulas, renderDynamicRtfHtml, parseStatusTokens, getAllParsedEffectChips, calcActiveMods, withPoolSync, linkAugToPower, unlinkAugFromPower, calcPwCost, getGroupMspInfo, calcProg, getPwSecOptionsFlat, getResLabel, getSecCol, getBstBase, getEffBst, findPwItem, getLinkedAugs, getUnlinkedAugs, getValidPwSecId, getUnlinkedAugsInSec, getRootUnlinkedAugs, getPowerActionRollMeta, getAttrTot, getSkBonus, ensureRestActions, isRestActionItem, isPureRestActionItem, getRestActionItems
} from '../calc.js';
import {
  syncDiceFromSheet, renderDice
} from '../dice.js';
import {
  renderRtfToolbarHtml
} from '../notes.js';
import {
  renderPwFxEditor, renderPwFxBadge
} from '../fx.js';
import {
  getTabLayout, renderTabWidgetBar, renderWidgetCtrlGroup, renderWidgetGrid, syncSectionOrderToLayout, isPinnedOnDashboard, toggleDashboardPin
} from '../widgets.js';
import {
  renderPowerFormsBadgeHtml, openPowerFormsMenu
} from '../forms.js';

export function renderPwCostSelect(kind,it){
  const c=calcPwCost(it), gi=getGroupMspInfo(kind,it);
  return `<select data-pw-tier="${kind}:${it.id}" class="inp w-full font-semibold tabular ${gi.overLimit?'!border-rose-500 !text-rose-300':''}">${Object.entries(PW_TIERS).map(([k,t])=>{
    const sel=it.tier===k, warn=k==='grandios'&&gi.otherHasMsp;
    const txt=sel&&it.manualCost?`${t.full} (Manuell: ${c.sp} SP${c.msp?` + ${c.msp} MsP`:''})`:t.full;
    return `<option id="pwOpt_${it.id}_${k}" value="${k}" ${sel?'selected':''} ${warn?'style="background:#4c0519;color:#fda4af;font-weight:800"':''}>${warn?`⚠ ${txt} (1 MsP belegt)`:txt}</option>`;
  }).join('')}</select>`;
}

export function buildTokBarInnerHtml(kind,it){
  const tokens=getAllParsedEffectChips(it.effects);
  return `<div class="flex flex-wrap items-center gap-1">${tokens.length?tokens.map((tk,ti)=>{
    const isAdv=tk.chipType==='adv', isDis=tk.chipType==='dis', isSt=tk.chipType==='status', isSit=tk.chipType==='sit', isAr=tk.chipType==='armor', isDmg=tk.chipType==='dmg', isReg=tk.chipType==='regen';
    const cls=isSt?'!border-amber-400/60 !bg-amber-500/15 !text-amber-300':isAr?(tk.kind==='gmrp'?'!border-indigo-400/60 !bg-indigo-500/15 !text-indigo-200':'!border-emerald-400/60 !bg-emerald-500/15 !text-emerald-200'):isDmg?(tk.pool==='mlp'?'!border-violet-400/60 !bg-violet-500/15 !text-violet-200':'!border-orange-400/60 !bg-orange-500/15 !text-orange-200'):isReg?'!border-teal-400/60 !bg-teal-500/15 !text-teal-200':isSit?(tk.kind==='dis'?'!border-fuchsia-400/60 !bg-fuchsia-500/15 !text-fuchsia-200':'!border-cyan-400/60 !bg-cyan-500/15 !text-cyan-200'):isDis?'!border-rose-500/45 !bg-rose-500/15 !text-rose-300':isAdv?'!border-sky-400/50 !bg-sky-500/15 !text-sky-300':'!border-emerald-500/40 !bg-emerald-500/10 !text-emerald-300';
    const arTip=isAr?(tk.kind==='gmrp'?`Mentale Rüstungspunkte: ${fmtSign(tk.val)} mRP (wirkt immer für den ganzen Geist gegen mLP-Schaden).`:`Generelle Rüstungspunkte: ${fmtSign(tk.val)} gRP (${tk.isAll?'alle Körperteile / Überall':`nur an: ${tk.zones.join(', ')}`}, wirkt nur gegen physischen LP-Schaden).`):'';
    const dmgTip=isDmg?`Verursachter ${tk.pool==='mlp'?'mentaler (mLP)':'physischer (LP)'} Schaden: ${fmtSign(tk.val)}${tk.pool==='lp'&&tk.sub&&tk.sub!=='all'?` • ${tk.sub==='ranged'?'Fernkampf':'Nahkampf'}`:''}${tk.dmgTypes?.length?` • Schadensarten: ${tk.dmgTypes.join(', ')}`:' • alle Schadensarten'}`:'';
    const regTip=isReg?`Regenerations-Manipulation (${tk.target==='mlp'?'mLP':tk.target==='lp'?'LP':'LP & mLP'}): ${tk.op==='set'?`Festwert =${tk.val}`:`Faktor ×${tk.val}`}`:'';
    const tip=isSt?`data-tip="${esc(`Statuseffekt-Baustein: Aktiviert „${tk.statusName}“ (${tk.stacks}× Stapel) erst beim Klick auf „⚡ Einsetzen“ (nicht passiv dauerhaft).`)}"`:isAr?`data-tip="${esc(arTip)}"`:isDmg?`data-tip="${esc(dmgTip)}"`:isReg?`data-tip="${esc(regTip)}"`:isSit?`data-tip="${esc(`Situative Checkbox im Würfelassistenten: „${tk.sitLabel}“ (${fmtSign(tk.val)} ${tk.kind==='dis'?'Nachteil(e)':'Vorteil(e)'} • ${tk.label||'Alle Proben'}). Aktiv solange „Auf Bogen aktiv“ eingeschaltet ist.`)}"`:(isAdv||isDis)?`data-tip="${esc(`Erkannter Proben-Effekt: ${fmtSign(tk.val)} ${isDis?'Nachteil(e)':'Vorteil(e)'} → ${tk.label}`)}"`:'';
    const sub=isSt?`<span class="opacity-85 text-[10px]">⚡ bei Einsetzen</span>`:isAr?`<span class="opacity-85 text-[10px]">${tk.kind==='gmrp'?'🧠 Geist':(tk.isAll?'🛡️ Überall':`🛡️ ${esc(tk.zones.join(', '))}`)}</span>`:isDmg?`<span class="opacity-85 text-[10px]">${tk.pool==='mlp'?'🧠 Mental':(tk.sub==='melee'?'⚔️ Nahkampf':tk.sub==='ranged'?'🏹 Fernkampf':'💥 Physisch')}${tk.dmgTypes?.length?` · ${esc(tk.dmgTypes.join(', '))}`:''}</span>`:isReg?`<span class="opacity-85 text-[10px]">♻️ ${tk.op==='set'?`=${tk.val}`:`×${tk.val}`}</span>`:isSit?`<span class="opacity-85 text-[10px]">☑️ Würfel-Option</span>`:(isAdv||isDis)&&!tk.isBracket?`<span class="opacity-75 text-[10px]">→ ${esc(tk.label)}</span>`:'';
    return `<span ${tip} class="tag ${cls} tabular ${tip?'cursor-help':''}"><span>${esc(tk.raw)}</span>${sub}<button type="button" data-action="rm-token" data-kind="${kind}" data-id="${it.id}" data-tidx="${ti}" class="hover:text-rose-400 font-black ml-0.5">✕</button></span>`;
  }).join(''):`<span class="text-[11px] t-mut">Keine Werte-/Proben-Bausteine erkannt (z.B. [+5 LP-Max], [+2 Phys. Schaden (Nahkampf)], [×2 LP-Regeneration], [+2 gRP (Kopf)], [Status: Gestärkt]).</span>`}</div>
  <button type="button" data-action="toggle-apply-mods" data-kind="${kind}" data-id="${it.id}" data-tip="Verrechnet alle Werte-, Schadens-, Regenerations-, Rüstungs-, Vor-/Nachteils- &amp; Situativ-Bausteine dieser Karte live mit Bogen und Würfelassistent" class="btn py-1 px-2.5 text-[11px] ${it.applyMods?'btn-ok':'opacity-80'}">${it.applyMods?'✓ Auf Bogen aktiv':'⚡ Auf Bogen anwenden'}</button>`;
}

export function buildDynPreviewBarInnerHtml(it,M=calcActiveMods()){
  const found=[
    ...extractDynamicFormulas(it?.desc),
    ...extractDynamicFormulas(it?.effects),
    ...extractDynamicFormulas(it?.rules)
  ];
  if(!found.length) return '';
  const seen=new Set(), chips=[];
  found.forEach(f=>{
    const res=evalDynamicFormula(f.expr,M);
    const key=(res.rawExpr||f.raw).toLowerCase();
    if(seen.has(key)) return;
    seen.add(key);
    if(res.ok){
      const tip=`Formel: ${res.rawExpr}\nRechnung: ${res.breakdown}`;
      chips.push(`<span class="dyn-val-pill dyn-prev-chip tabular" data-tip="${esc(tip).replace(/\n/g,'&#10;')}">🧮 ${esc(res.rawExpr)} = <strong>${esc(res.formatted)}</strong></span>`);
    }else{
      const tip=`Ungültige Formel: ${res.rawExpr||f.raw}\nFehler: ${res.error||'Syntaxfehler'}`;
      chips.push(`<span class="dyn-val-pill dyn-val-err dyn-prev-chip" data-tip="${esc(tip).replace(/\n/g,'&#10;')}">⚠ ${esc(res.rawExpr||f.raw)}</span>`);
    }
  });
  return chips.length?`<span class="font-extrabold text-acc shrink-0">Live-Werte:</span>${chips.join('')}`:'';
}
export function updatePwDynPreviewDOM(kind,id,M=calcActiveMods()){
  const el=$(`dynPrev_${id}`);
  if(!el) return;
  const it=findPwItem(kind,id);
  const inner=it?buildDynPreviewBarInnerHtml(it,M):'';
  el.innerHTML=inner;
  el.classList.toggle('hidden',!inner);
}
export function refreshTab3DynamicDOM(M=calcActiveMods()){
  document.querySelectorAll('[data-dyn-prev]').forEach(el=>{
    const [kind,id]=String(el.dataset.dynPrev||'').split(':');
    if(!kind||!id) return;
    const it=findPwItem(kind,id);
    const inner=it?buildDynPreviewBarInnerHtml(it,M):'';
    el.innerHTML=inner;
    el.classList.toggle('hidden',!inner);
  });
  document.querySelectorAll('[data-pw-view-rtf]').forEach(el=>{
    const [kind,id,field]=String(el.dataset.pwViewRtf||'').split(':');
    if(!kind||!id||!field) return;
    const it=findPwItem(kind,id);
    if(!it) return;
    el.innerHTML=renderDynamicRtfHtml(it[field],M);
  });
  document.querySelectorAll('[data-action="ins-token"][data-bld-mode="dyn"]').forEach(el=>{
    if(el.dataset.kind&&el.dataset.id) updatePwBuilderChipDOM(el.dataset.kind,el.dataset.id,M);
  });
}

export function updatePwBuilderChipDOM(kind,id,M=null){
  const it=findPwItem(kind,id); if(!it) return '';
  const isDyn=it.bldMode==='dyn', isSit=it.bldMode==='sit', isArmor=it.bldMode==='armor', isDmg=it.bldMode==='dmg', isRegen=it.bldMode==='regen';
  const dynSpec=isDyn?buildDynFormulaSpec(it,M||calcActiveMods()):null;
  const tok=isDyn?(dynSpec.evalRes.ok?dynSpec.token:''):getPwBuilderToken(it);
  const ch=$(`chip_${id}`);
  if(ch){
    ch.dataset.dragTok=tok;
    ch.setAttribute('draggable',tok?'true':'false');
    if(isDyn){
      ch.textContent=dynSpec.evalRes.ok?`⠿ ${dynSpec.token} (= ${dynSpec.evalRes.formatted})`:`⚠ ${dynSpec.evalRes.error||'Ungültige Formel'}`;
      ch.dataset.tip=dynSpec.evalRes.ok
        ?`Formel: ${dynSpec.expr}\nRechnung: ${dynSpec.evalRes.breakdown}\nIn Beschreibung, Effekte oder Zusatzinfos ziehen oder Einfüge-Button klicken.`
        :`Ungültige Formel: ${dynSpec.expr}\nFehler: ${dynSpec.evalRes.error||'Syntaxfehler'}`;
    }else if(isArmor){
      const emptyReason=it.bldArmorKind!=='gmrp'&&it.bldArmorAll===false&&!(Array.isArray(it.bldArmorZones)&&it.bldArmorZones.length)
        ?'⚠ Mindestens ein Körperteil wählen'
        :'⚠ Gültigen Wert ≠ 0 eingeben';
      ch.textContent=tok?`⠿ ${tok}`:emptyReason;
      ch.dataset.tip=tok
        ?`${tok}\nIns Effektfeld ziehen oder „+ Baustein“ klicken (${it.bldArmorKind==='gmrp'?'mRP schützt immer den gesamten Geist gegen mLP-Schaden':'gRP schützt gegen physischen LP-Schaden'})`
        :emptyReason;
    }else if(isDmg){
      const emptyReason=it.bldDmgAllTypes===false&&!(Array.isArray(it.bldDmgTypes)&&it.bldDmgTypes.length)
        ?'⚠ Mindestens eine Schadensart wählen'
        :'⚠ Gültigen Wert ≠ 0 eingeben';
      ch.textContent=tok?`⠿ ${tok}`:emptyReason;
      ch.dataset.tip=tok
        ?`${tok}\nIns Effektfeld ziehen oder „+ Baustein“ klicken (erhöht/senkt verursachten Schaden automatisch im Kampfsystem)`
        :emptyReason;
    }else if(isRegen){
      const emptyReason=it.bldRegenOp==='mult'
        ?'⚠ Gültigen Faktor > 0 eingeben (z. B. 2 oder 0,5)'
        :it.bldRegenOp==='set'
          ?'⚠ Gültigen Festwert ≥ 0 eingeben (0 = keine Regeneration)'
          :'⚠ Gültigen Wert ≠ 0 eingeben (z. B. +2 oder -1)';
      ch.textContent=tok?`⠿ ${tok}`:emptyReason;
      ch.dataset.tip=tok
        ?`${tok}\nIns Effektfeld ziehen oder „+ Baustein“ klicken (manipuliert die Regenerationsrate live)`
        :emptyReason;
    }else if(isSit){
      ch.textContent=tok?`⠿ ${tok}`:'⚠ Bedingung / Name eingeben';
      ch.dataset.tip=tok?`${tok}\nIns Effektfeld ziehen oder „+ Baustein“ klicken (erscheint als Checkbox im Würfelassistenten, solange „Auf Bogen aktiv“ an ist)`:'Bitte zuerst eine kurze Bedingung eingeben (z. B. Im Schatten, Gegen Untote)';
    }else{
      ch.textContent=tok?`⠿ ${tok}`:'⚠ Erst Fertigkeit in Tab 2 anlegen';
      ch.dataset.tip=tok?`${tok}\nIns Effektfeld ziehen oder „+ Baustein“ klicken`:'Erst mindestens eine Fertigkeit in Tab 2 anlegen';
    }
    ch.classList.toggle('cursor-grab',Boolean(tok));
    ch.classList.toggle('opacity-60',!tok);
    ch.classList.toggle('cursor-not-allowed',!tok);
  }
  const btn=$(`insTok_${id}`)||document.querySelector(`[data-action="ins-token"][data-kind="${kind}"][data-id="${id}"]`);
  if(btn){
    btn.disabled=!tok;
    if(isDyn){
      btn.textContent=dynSpec.evalRes.ok?`+ ${dynSpec.token} (= ${dynSpec.evalRes.formatted})`:`⚠ ${dynSpec.evalRes.error||'Ungültige Formel'}`;
      btn.dataset.tip=dynSpec.evalRes.ok
        ?`Rechnung: ${dynSpec.evalRes.breakdown}\nFügt ${dynSpec.token} an der letzten Cursor-Position (Beschreibung/Effekte/Zusatzinfos) oder im gewählten Zielfeld ein.\nBeispiel: „Die Reichweite beträgt ${dynSpec.token} Meter.“`
        :`Ungültige Formel: ${dynSpec.expr}\nFehler: ${dynSpec.evalRes.error||'Syntaxfehler'}`;
    }else{
      btn.textContent='+ Baustein';
      btn.removeAttribute('data-tip');
    }
  }
  if(isDyn){
    const presetSel=document.querySelector(`[data-pw-dyn-preset="${kind}:${id}"]`);
    if(presetSel) presetSel.value=getDynPresetSelectVal(it.bldDynFactor);
  }
  return tok;
}

export function openPwCardSecPicker(anchorEl,kindOrPwId,maybeId){
  const isAug=kindOrPwId==='augment';
  const kind=isAug?'augment':'power';
  const id=maybeId!==undefined?maybeId:kindOrPwId;
  const it=findPwItem(kind,id); if(!it) return;
  if(isAug&&it.parentPowerId) return;
  const curSecId=getValidPwSecId(it.sectionId);
  const flatSecs=getPwSecOptionsFlat();
  const items=[
    {icon:'📁',label:'Keine Sektion / Allgemein',active:!curSecId,onClick:()=>{it.sectionId='';hooks.renderMain?.();save();}},
    ...flatSecs.map(fs=>({
      icon:'📁',
      label:`${'↳ '.repeat(Math.min(3,fs.depth))}${fs.name}`,
      active:curSecId===fs.id,
      onClick:()=>{
        it.sectionId=fs.id;
        const secObj=S.powerSections.find(s=>s.id===fs.id);
        if(secObj) secObj.collapsed=false;
        hooks.renderMain?.();save();
      }
    }))
  ];
  openCtxMenu({key:`pw-sec-picker:${kind}:${id}`,title:'Sektion zuordnen',anchorEl,align:'right',minWidth:235,items});
}
export function openAugParentPicker(anchorEl,augId){
  const ag=S.augments.find(a=>a.id===augId); if(!ag) return;
  const items=[
    {icon:'🔓',label:'Freies Augment (keine Kraft)',active:!ag.parentPowerId,onClick:()=>{unlinkAugFromPower(ag);hooks.renderMain?.();save();}},
    ...S.powers.map(p=>{
      const cnt=getLinkedAugs(p.id).length, full=cnt>=3&&ag.parentPowerId!==p.id;
      return {
        icon:'✨',
        label:p.name||'Unbenannte Kraft',
        badge:`${cnt}/3`,
        active:ag.parentPowerId===p.id,
        disabled:full,
        onClick:()=>{
          if(getLinkedAugs(p.id).length>=3&&ag.parentPowerId!==p.id){toast('Maximal 3 Augmente pro Kraft!');return;}
          linkAugToPower(ag,p.id);hooks.renderMain?.();save();
        }
      };
    })
  ];
  openCtxMenu({key:`aug-parent-picker:${augId}`,title:'Eltern-Kraft zuordnen',anchorEl,align:'right',minWidth:240,items});
}
export function getPwSecSiblings(sec){
  const pId=sec?.parentSectionId&&S.powerSections.some(p=>p.id===sec.parentSectionId)?sec.parentSectionId:'';
  const sibs=S.powerSections.filter(s=>(s.parentSectionId&&S.powerSections.some(p=>p.id===s.parentSectionId)?s.parentSectionId:'')===pId);
  if(!pId&&sibs.length>1){
    const lay=getTabLayout('powers',S);
    const pos=new Map();
    lay.items.forEach((it,idx)=>{if(it?.id?.startsWith('pw_sec:')) pos.set(it.id.slice(7),idx);});
    if(pos.size){
      return [...sibs].sort((a,b)=>(pos.has(a.id)?pos.get(a.id):9999)-(pos.has(b.id)?pos.get(b.id):9999));
    }
  }
  return sibs;
}
export function movePwSecOrder(secId,dir){
  const sec=S.powerSections.find(s=>s.id===secId); if(!sec) return false;
  const sibs=getPwSecSiblings(sec), si=sibs.findIndex(s=>s.id===sec.id), tSib=sibs[si+Number(dir)];
  if(!tSib) return false;
  if(!sec.parentSectionId){
    const nextRootIds=sibs.map(s=>s.id);
    const a=nextRootIds.indexOf(sec.id), b=nextRootIds.indexOf(tSib.id);
    if(a>=0&&b>=0){nextRootIds[a]=tSib.id; nextRootIds[b]=sec.id;}
    const byId=new Map(S.powerSections.map(s=>[s.id,s]));
    const orderedRoots=nextRootIds.map(id=>byId.get(id)).filter(Boolean);
    const children=S.powerSections.filter(s=>Boolean(s.parentSectionId));
    S.powerSections.splice(0,S.powerSections.length,...orderedRoots,...children);
    syncSectionOrderToLayout('powers',sec.id,tSib.id);
  }else{
    const i1=S.powerSections.indexOf(sec), i2=S.powerSections.indexOf(tSib);
    S.powerSections[i1]=tSib; S.powerSections[i2]=sec;
  }
  save(); hooks.renderMain?.(); return true;
}
export function getPwPowerSiblings(p){
  const secId=p?.sectionId&&S.powerSections.some(s=>s.id===p.sectionId)?p.sectionId:'';
  return S.powers.filter(x=>(x.sectionId&&S.powerSections.some(s=>s.id===x.sectionId)?x.sectionId:'')===secId);
}
export function movePwOrder(pwId,dir){
  const p=S.powers.find(x=>x.id===pwId); if(!p) return false;
  const sibs=getPwPowerSiblings(p), si=sibs.findIndex(x=>x.id===p.id), tSib=sibs[si+Number(dir)];
  if(!tSib) return false;
  const i1=S.powers.indexOf(p), i2=S.powers.indexOf(tSib);
  S.powers[i1]=tSib; S.powers[i2]=p;
  save(); hooks.renderMain?.(); return true;
}
export function getPwAugSiblings(ag){
  const hasPar=Boolean(ag?.parentPowerId&&S.powers.some(p=>p.id===ag.parentPowerId));
  if(hasPar) return getLinkedAugs(ag.parentPowerId);
  const secId=getValidPwSecId(ag?.sectionId);
  return secId?getUnlinkedAugsInSec(secId):getRootUnlinkedAugs();
}
export function moveAugOrder(augId,dir){
  const ag=S.augments.find(a=>a.id===augId); if(!ag) return false;
  const sibs=getPwAugSiblings(ag), si=sibs.findIndex(x=>x.id===ag.id), tSib=sibs[si+Number(dir)];
  if(!tSib) return false;
  const i1=S.augments.indexOf(ag), i2=S.augments.indexOf(tSib);
  S.augments[i1]=tSib; S.augments[i2]=ag;
  save(); hooks.renderMain?.(); return true;
}
export function openPwCardMenu(anchorEl,kind,id,forceOpen=false){
  const isAug=kind==='augment', it=findPwItem(kind,id); if(!it) return;
  const sibs=isAug?getPwAugSiblings(it):getPwPowerSiblings(it);
  const idx=sibs.findIndex(x=>x.id===id);
  const c=calcPwCost(it), isGift=Boolean(it.manualCost&&c.sp===0&&c.msp===0);
  const isDelConfirm=UI.confirmDelId===id;
  const dispName=String(it.name||'').trim()||(isAug?'Augment':'Kraft');
  const items=[
    {type:'label',label:'Reihenfolge'},
    {
      icon:'▲',label:'Nach oben',disabled:idx<=0,keepOpen:true,
      onClick:()=>{
        const moved=isAug?moveAugOrder(id,-1):movePwOrder(id,-1);
        if(moved){
          const fresh=findVisibleBtn(`[data-action="open-pw-card-menu"][data-kind="${kind}"][data-id="${id}"]`);
          openPwCardMenu(fresh||anchorEl,kind,id,true);
        }
      }
    },
    {
      icon:'▼',label:'Nach unten',disabled:idx<0||idx>=sibs.length-1,keepOpen:true,
      onClick:()=>{
        const moved=isAug?moveAugOrder(id,1):movePwOrder(id,1);
        if(moved){
          const fresh=findVisibleBtn(`[data-action="open-pw-card-menu"][data-kind="${kind}"][data-id="${id}"]`);
          openPwCardMenu(fresh||anchorEl,kind,id,true);
        }
      }
    },
    {sep:true}
  ];
  if(!isAug&&S.powerSections.length){
    const curSec=S.powerSections.find(s=>s.id===it.sectionId);
    items.push({type:'label',label:'Zuordnung'});
    items.push({
      icon:'📁',
      label:'Sektion zuordnen',
      badge:curSec?(curSec.name||'Sektion'):'Keine Sektion',
      onClick:()=>{openPwCardSecPicker(anchorEl,'power',id);}
    });
    items.push({sep:true});
  }else if(isAug){
    const curPar=it.parentPowerId?S.powers.find(p=>p.id===it.parentPowerId):null;
    items.push({type:'label',label:'Zuordnung'});
    items.push({
      icon:'🔗',
      label:'Eltern-Kraft zuordnen',
      badge:curPar?(curPar.name||'Kraft'):'Frei',
      onClick:()=>{openAugParentPicker(anchorEl,id);}
    });
    if(curPar){
      items.push({icon:'🔓',label:'Aus Kraft-Slot lösen',action:'unlink-aug',dataset:{id}});
    }else if(S.powerSections.length){
      const curSec=S.powerSections.find(s=>s.id===it.sectionId);
      items.push({
        icon:'📁',
        label:'Sektion zuordnen',
        badge:curSec?(curSec.name||'Sektion'):'Keine Sektion',
        onClick:()=>{openPwCardSecPicker(anchorEl,'augment',id);}
      });
    }
    items.push({sep:true});
  }
  if(isPowerFormSelectionActive(S)&&!(isAug&&it.parentPowerId)){
    const effForms=getEffectivePowerFormIds(it,S);
    const formBadge=effForms?`${effForms.length} Form${effForms.length===1?'':'en'}`:'Alle';
    items.push({
      icon:'🦋',
      label:'Formen-Verfügbarkeit…',
      badge:formBadge,
      onClick:()=>{openPowerFormsMenu(anchorEl,kind,id,true);}
    });
    items.push({sep:true});
  }
  items.push({type:'label',label:'Darstellung & Kosten'});
  items.push({icon:'🏷️',label:'Farb-Badge / Symbol (links)',badge:(it.badgeIcon||it.badgeColor)?(it.badgeIcon||'●'):'',action:'open-pw-color',dataset:{kind,id,cmode:'badge'}});
  items.push({icon:'🎨',label:'Textfarbe (Name)',badge:it.color?'●':'',action:'open-pw-color',dataset:{kind,id,cmode:'text'}});
  items.push({icon:'🪟',label:'Fensterfarbe (Karte)',badge:it.bgColor?'●':'',action:'open-pw-color',dataset:{kind,id,cmode:'bg'}});
  items.push({
    icon:'✎',
    label:it.manualCost?'Manuelle Kosten zurücksetzen':(it.showManual?'Manuelle Kosten ausblenden':'Manuelle Kosten einblenden'),
    active:Boolean(it.showManual||it.manualCost),
    badge:it.manualCost?`${c.sp} SP${c.msp?`+${c.msp}M`:''}`:'',
    action:'toggle-pw-man',
    dataset:{kind,id}
  });
  items.push({
    icon:'🎁',
    label:isGift?'Geschenkt aktiv (Standardkosten)':'Als geschenkt setzen (0 SP)',
    active:isGift,
    action:'gift-pw',
    dataset:{kind,id}
  });
  const pinnedDash=isPinnedOnDashboard(kind,id,S);
  items.push({icon:it.collapsed?'▾':'▸',label:it.collapsed?'Karte ausklappen':'Karte einklappen',action:'toggle-pw-collapse',dataset:{kind,id}});
  items.push({sep:true});
  items.push({type:'label',label:'Aktionen'});
  items.push({
    icon:'📌',
    label:pinnedDash?'Vom Dashboard lösen':'Auf Dashboard anpinnen',
    sub:pinnedDash?'Entfernt das Mini-Widget aus Tab 1 (Original bleibt erhalten)':'Zeigt diese Karte als kompaktes Mini-Widget im Dashboard',
    active:pinnedDash,
    onClick:()=>{toggleDashboardPin(kind,id);}
  });
  items.push({icon:'📋',label:'Duplizieren',action:'dup-pw',dataset:{kind,id}});
  items.push({icon:'📄',label:'Als Text exportieren (für SL)',action:'open-pw-text-export',dataset:{scope:'item',kind,id}});
  items.push({icon:'📤',label:'Als .json exportieren',action:'export-pw-item',dataset:{kind,id}});
  items.push({sep:true});
  if(isDelConfirm){
    items.push({
      icon:'⚠️',
      label:'Wirklich entfernen? (2/2)',
      sub:`„${dispName}“ dauerhaft löschen`,
      danger:true,
      action:'confirm-del-pw',
      dataset:{kind,id}
    });
    items.push({
      icon:'↩️',
      label:'Abbrechen',
      keepOpen:true,
      onClick:()=>{UI.confirmDelId=null;openPwCardMenu(anchorEl,kind,id,true);}
    });
  }else{
    items.push({
      icon:'🗑️',
      label:'Löschen',
      danger:true,
      keepOpen:true,
      onClick:()=>{UI.confirmDelId=id;openPwCardMenu(anchorEl,kind,id,true);}
    });
  }
  openCtxMenu({
    key:`pw-card-menu:${kind}:${id}`,
    title:dispName,
    anchorEl,
    align:'right',
    minWidth:245,
    forceOpen,
    items,
    onClose:()=>{if(UI.confirmDelId===id)UI.confirmDelId=null;}
  });
}

export function buildPwActionRollTooltip(it,pm){
  if(!pm||!pm.enabled) return 'Im Würfelassistenten einsetzen';
  const lines=[];
  const nm=String(it?.name||'').trim()||'Aktion';
  const testBits=[];
  if(pm.sk) testBits.push(`${pm.sk.name} (${fmtSign(pm.skBonus)})`);
  if(pm.attrKey) testBits.push(`${pm.attrKey} (${pm.attrVal})`);
  lines.push(`🎲 ${nm} im Würfelassistenten einsetzen`);
  lines.push(`• ${pm.rollCat}${testBits.length?`: ${testBits.join(' + ')} = ${pm.pool}`:''}`);
  if(pm.hasSelfMod) lines.push(`• Eigener Test: ${fmtSign(pm.selfModVal)} ${pm.selfModKind==='dis'?(pm.selfModVal===1?'Nachteil':'Nachteile'):(pm.selfModVal===1?'Vorteil':'Vorteile')}`);
  if(pm.dealsEgDmg){
    const isFix=pm.dmgMode==='fixed';
    const fmtDmg=(v)=>isFix?`${v} (fest)`:`EG${v?` ${fmtSign(v)}`:''}`;
    if(pm.dmgPool==='both'){
      const lpDt=pm.replaceDmgType&&pm.dmgType?` [${pm.dmgType}]`:'';
      const mlpDt=pm.replaceDmgTypeMlp&&pm.dmgTypeMlp?` [${pm.dmgTypeMlp}]`:'';
      lines.push(`• Bei Erfolg (Parallel): LP ${fmtDmg(pm.dmgBonusVal)}${lpDt} + mLP ${fmtDmg(pm.dmgBonusMlpVal)}${mlpDt}`);
    }else if(pm.dmgPool==='ap_map'){
      lines.push(`• Bei Erfolg (Parallel): AP ${fmtDmg(pm.dmgBonusApVal)} + mAP ${fmtDmg(pm.dmgBonusMapVal)}`);
    }else if(pm.dmgPool==='ap'){
      lines.push(`• Bei Erfolg: ${fmtDmg(pm.dmgBonusApVal)} AP-Abzug (Überlauf ×2 LP)`);
    }else if(pm.dmgPool==='map'){
      lines.push(`• Bei Erfolg: ${fmtDmg(pm.dmgBonusMapVal)} mAP-Abzug (Überlauf ×2 mLP)`);
    }else if(pm.dmgPool==='mlp'){
      const dtTxt=pm.replaceDmgTypeMlp&&pm.dmgTypeMlp?`Schadenstyp: ${pm.dmgTypeMlp}`:'EG-Grundschaden';
      lines.push(`• Bei Erfolg: ${fmtDmg(pm.dmgBonusMlpVal)} • ${dtTxt} (mLP)`);
    }else{
      const dtTxt=pm.replaceDmgType&&pm.dmgType?`Schadenstyp: ${pm.dmgType}`:'EG-Grundschaden';
      lines.push(`• Bei Erfolg: ${fmtDmg(pm.dmgBonusVal)} • ${dtTxt} (LP)`);
    }
  }
  if(pm.hasTargetMod) lines.push(`• Ziel gegen Test: ${fmtSign(pm.targetModVal)} ${pm.targetModKind==='dis'?(pm.targetModVal===1?'Nachteil':'Nachteile'):(pm.targetModVal===1?'Vorteil':'Vorteile')}`);
  if(pm.useWeapon) lines.push('• Kombiniert mit ausgerüsteter Waffe');
  return lines.join('\n');
}

export function renderPwActionRollEditor(kind,it,opts={}){
  const M=opts.M||calcActiveMods();
  const basePm=getPowerActionRollMeta(it,M,S,0);
  if(!basePm.ar.enabled){
    return `<div class="subcard py-1.5 px-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        <span class="font-extrabold t-mut">🎲 Würfel-Aktion</span>
        <span class="text-[11px] t-mut hidden sm:inline">• Optionaler Aktions-Baukasten (auch mehrere Würfe &amp; AP/mAP-Abzug)</span>
      </div>
      <button type="button" data-action="toggle-pw-ar" data-kind="${kind}" data-id="${it.id}" data-tip="Aktiviert den Würfel-Aktions-Baukasten für diese Karte, damit sie direkt im Würfelassistenten eingesetzt werden kann" class="btn py-1 px-2.5 text-xs font-extrabold bdr-acc bg-acc-soft text-acc shrink-0">+ 🎲 Würfel-Aktion aktivieren</button>
    </div>`;
  }
  const extraCount=Array.isArray(it.extraRolls)?it.extraRolls.length:0;
  const rollCount=1+extraCount;
  const rawEditIdx=toInt(UI.pwEditRollIdx?.[it.id],0);
  const rIdx=Math.max(0,Math.min(rollCount-1,rawEditIdx));
  const pm=getPowerActionRollMeta(it,M,S,rIdx);
  const ar=pm.ar;
  const sortedSkills=Array.isArray(opts.sortedSkills)?opts.sortedSkills:[...(S.skills||[])].filter(s=>s&&String(s.name||'').trim()).sort((a,b)=>String(a.name).trim().localeCompare(String(b.name).trim(),'de'));
  const lpDmgListBase=getSheetDmgTypeList(S);
  const selLpTypes=Array.isArray(ar.dmgTypes)?ar.dmgTypes:[];
  const allLpDmgTypes=[...lpDmgListBase];
  selLpTypes.forEach(t=>{if(t&&!allLpDmgTypes.some(x=>x.toLowerCase()===t.toLowerCase()))allLpDmgTypes.push(t);});
  const mlpDmgListBase=getSheetMlpDmgTypeList(S);
  const selMlpTypes=Array.isArray(ar.dmgTypesMlp)?ar.dmgTypesMlp:[];
  const allMlpDmgTypes=[...mlpDmgListBase];
  selMlpTypes.forEach(t=>{if(t&&!allMlpDmgTypes.some(x=>x.toLowerCase()===t.toLowerCase()))allMlpDmgTypes.push(t);});
  const rollCats=[
    {v:'Normaler Test',l:'📋 Normaler Test'},
    {v:'Trefferwurf',l:'⚔️ Trefferwurf'},
    {v:'Parieren',l:'🛡️ Parieren'},
    {v:'Blocken',l:'🧱 Blocken'},
    {v:'Ausweichen',l:'💨 Ausweichen'}
  ];
  const poolParts=[];
  if(pm.sk) poolParts.push(`${pm.sk.name} (${fmtSign(pm.skBonus)})`);
  if(pm.attrKey) poolParts.push(`${pm.attrKey} ${pm.attrVal}`);
  const poolBadgeHtml=poolParts.length
    ?`<span class="px-2 py-0.5 rounded-md border bdr-acc bg-acc-soft text-acc text-[11px] font-black tabular">${esc(poolParts.join(' + '))} = ${pm.pool}</span>`
    :`<span class="text-[11px] text-amber-600 dark:text-amber-300 font-bold">Attribut oder Fertigkeit wählen</span>`;
  const autoAttrLbl=pm.sk&&pm.sk.linkedAttr?`Auto (${pm.sk.linkedAttr} ${getAttrTot(pm.sk.linkedAttr,M)})`:'— Keins / Auto —';

  const activeBlocks=[];
  if(ar.hasSelfMod){
    const isDis=ar.selfModKind==='dis';
    activeBlocks.push(`<div class="p-2 rounded-lg border flex items-start justify-between gap-2 text-xs ${isDis?'border-rose-500/45 bg-rose-500/10':'border-emerald-500/45 bg-emerald-500/10'}">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
        <span class="font-extrabold ${isDis?'text-rose-700 dark:text-rose-300':'text-emerald-700 dark:text-emerald-300'}">⚡ Test-Mod:</span>
        <div class="inline-flex items-center gap-1 tabular">
          <button type="button" data-action="pw-ar-step" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-field="selfModVal" data-d="-1" ${ar.selfModVal<=1?'disabled':''} aria-label="Weniger" class="btn w-6 h-6 p-0 text-xs font-black">−</button>
          <span class="min-w-[1.4rem] text-center font-black">${ar.selfModVal}</span>
          <button type="button" data-action="pw-ar-step" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-field="selfModVal" data-d="1" ${ar.selfModVal>=10?'disabled':''} aria-label="Mehr" class="btn w-6 h-6 p-0 text-xs font-black">+</button>
        </div>
        <select data-pw-ar-sel="${kind}:${it.id}:selfModKind:${rIdx}" class="inp py-0.5 px-2 text-xs font-bold">
          <option value="adv" ${!isDis?'selected':''}>Vorteil(e) auf Test</option>
          <option value="dis" ${isDis?'selected':''}>Nachteil(e) auf Test</option>
        </select>
      </div>
      <button type="button" data-action="pw-ar-rm-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="selfMod" data-tip="Baustein entfernen" class="btn py-0.5 px-1.5 text-[11px] hover:text-rose-400 shrink-0">✕</button>
    </div>`);
  }
  if(ar.dealsEgDmg){
    const dPool=ar.dmgPool;
    const isLp=dPool==='lp', isMlp=dPool==='mlp', isBoth=dPool==='both', isAp=dPool==='ap', isMap=dPool==='map', isApMap=dPool==='ap_map';
    const isFix=ar.dmgMode==='fixed';
    const bonEval=pm.dmgBonusEval, bonMlpEval=pm.dmgBonusMlpEval, bonApEval=pm.dmgBonusApEval, bonMapEval=pm.dmgBonusMapEval;
    const fmtHint=ev=>ev.isFormula?(ev.ok?`<span class="text-[10px] font-black text-acc tabular" data-tip="${esc(ev.breakdown)}">= ${isFix?ev.val:fmtSign(ev.val)}</span>`:`<span class="text-[10px] font-bold text-rose-400" data-tip="${esc(ev.breakdown)}">⚠ Formel</span>`):'';
    const renderTypePicker=(poolKey,listArr,selArr,isActive,title,accentCls,ltype)=>{
      if(!isActive) return '';
      const selLow=new Set(selArr.map(x=>x.toLowerCase()));
      return `<div class="pt-1.5 mt-1.5 border-t border-white/10 space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="font-extrabold ${accentCls}">${title} <span class="font-semibold opacity-75 text-[10px]">(Mehrfachauswahl möglich)</span></span>
          <button type="button" data-action="pw-ar-rm-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="${poolKey==='mlp'?'replaceDmgTypeMlp':'replaceDmgType'}" data-tip="Schadenstypen für ${poolKey==='mlp'?'mLP':'LP'} zurücksetzen" class="btn py-0.5 px-1.5 text-[10px] hover:text-rose-400 shrink-0">✕</button>
        </div>
        <div class="flex flex-wrap items-center gap-1">
          ${listArr.map(dt=>{
            const on=selLow.has(dt.toLowerCase());
            return `<button type="button" data-action="pw-ar-toggle-dmgtype" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-pool="${poolKey}" data-dt="${esc(dt)}" class="btn py-0.5 px-2 text-[11px] font-bold ${on?(poolKey==='mlp'?'border-indigo-400 bg-indigo-500/30 text-indigo-100':'border-amber-400 bg-amber-500/30 text-amber-100'):'opacity-75 hover:opacity-100'}">${on?'✓ ':''}${esc(dt)}</button>`;
          }).join('')}
        </div>
        <div class="flex items-center gap-1 max-w-xs">
          <input data-pw-ar-newdt="${kind}:${it.id}:${poolKey}:${rIdx}" type="text" placeholder="Neuer ${poolKey==='mlp'?'mLP-':'LP-'}Typ…" class="inp py-0.5 px-2 text-xs flex-1 min-w-0"/>
          <button type="button" data-action="pw-ar-add-dmgtype" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-pool="${poolKey}" data-tip="Schadenstyp zur ${poolKey==='mlp'?'mLP-':'LP-'}Standardliste hinzufügen &amp; aktivieren" class="btn btn-ok py-0.5 px-2 text-xs shrink-0">+</button>
          <button type="button" data-action="open-list" data-ltype="${ltype}" data-tip="${poolKey==='mlp'?'mLP-':'LP-'}Schadenstyp-Liste verwalten" class="btn py-0.5 px-1.5 text-xs shrink-0">⚙️</button>
        </div>
      </div>`;
    };
    const amtPrefix=isFix?'Wert:':'EG +';
    let dmgBodyHtml='';
    if(isBoth){
      dmgBodyHtml=`<div class="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1.5 mt-1.5 border-t border-white/10">
        <div class="p-2 rounded-lg border border-rose-500/35 bg-rose-500/8 space-y-1.5 min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <span class="font-black text-rose-300 text-[11px]">❤️ LP-Schaden</span>
            <label class="inline-flex items-center gap-1 min-w-0" data-tip="Zahl (z. B. 2) oder Formel (z. B. {{WA/2}})">
              <span class="t-mut font-bold text-[11px]">${amtPrefix}</span>
              <input data-pw-ar-inp="${kind}:${it.id}:dmgBonus:${rIdx}" type="text" value="${esc(ar.dmgBonus||'0')}" placeholder="0" class="inp py-0.5 px-1.5 w-16 text-center font-black tabular text-xs"/>
              ${fmtHint(bonEval)}
            </label>
          </div>
          ${ar.replaceDmgType
            ?renderTypePicker('lp',allLpDmgTypes,selLpTypes,true,'🔥 LP-Schadenstypen:','text-amber-300 text-[11px]','dmgTypes')
            :`<button type="button" data-action="pw-ar-add-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="replaceDmgType" class="btn py-0.5 px-2 text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-200">+ 🔥 LP-Schadenstyp(en)</button>`}
        </div>
        <div class="p-2 rounded-lg border border-indigo-400/40 bg-indigo-500/10 space-y-1.5 min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <span class="font-black text-indigo-200 text-[11px]">🧠 mLP-Schaden</span>
            <label class="inline-flex items-center gap-1 min-w-0" data-tip="Zahl (z. B. 1) oder Formel (z. B. {{WK/2}})">
              <span class="t-mut font-bold text-[11px]">${amtPrefix}</span>
              <input data-pw-ar-inp="${kind}:${it.id}:dmgBonusMlp:${rIdx}" type="text" value="${esc(ar.dmgBonusMlp||'0')}" placeholder="0" class="inp py-0.5 px-1.5 w-16 text-center font-black tabular text-xs"/>
              ${fmtHint(bonMlpEval)}
            </label>
          </div>
          ${ar.replaceDmgTypeMlp
            ?renderTypePicker('mlp',allMlpDmgTypes,selMlpTypes,true,'🧠 mLP-Schadenstypen:','text-indigo-200 text-[11px]','mlpDmgTypes')
            :`<button type="button" data-action="pw-ar-add-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="replaceDmgTypeMlp" class="btn py-0.5 px-2 text-[10px] border-indigo-400/45 bg-indigo-500/15 text-indigo-200">+ 🧠 mLP-Schadenstyp(en)</button>`}
        </div>
      </div>`;
    }else if(isApMap){
      dmgBodyHtml=`<div class="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1.5 mt-1.5 border-t border-white/10">
        <div class="p-2 rounded-lg border border-amber-400/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-1.5 min-w-0">
          <span class="font-black text-amber-200 text-[11px]">⚡ AP-Abzug</span>
          <label class="inline-flex items-center gap-1 min-w-0" data-tip="Zahl oder Formel für AP-Abzug (Überlauf unter 0 → ×2 LP-Verlust)">
            <span class="t-mut font-bold text-[11px]">${amtPrefix}</span>
            <input data-pw-ar-inp="${kind}:${it.id}:dmgBonusAp:${rIdx}" type="text" value="${esc(ar.dmgBonusAp||'0')}" placeholder="0" class="inp py-0.5 px-1.5 w-16 text-center font-black tabular text-xs"/>
            ${fmtHint(bonApEval)}
          </label>
        </div>
        <div class="p-2 rounded-lg border border-sky-400/40 bg-sky-500/10 flex flex-wrap items-center justify-between gap-1.5 min-w-0">
          <span class="font-black text-sky-200 text-[11px]">🔷 mAP-Abzug</span>
          <label class="inline-flex items-center gap-1 min-w-0" data-tip="Zahl oder Formel für mAP-Abzug (Überlauf unter 0 → ×2 mLP-Verlust)">
            <span class="t-mut font-bold text-[11px]">${amtPrefix}</span>
            <input data-pw-ar-inp="${kind}:${it.id}:dmgBonusMap:${rIdx}" type="text" value="${esc(ar.dmgBonusMap||'0')}" placeholder="0" class="inp py-0.5 px-1.5 w-16 text-center font-black tabular text-xs"/>
            ${fmtHint(bonMapEval)}
          </label>
        </div>
      </div>`;
    }else if(isAp||isMap){
      dmgBodyHtml=`<div class="text-[10px] t-mut pt-1">⚠️ Verliert das Ziel ${isAp?'AP':'mAP'} über 0 hinaus, erleidet es die doppelte Menge des Überschusses als ${isAp?'LP':'mLP'}-Verlust (im Würfellog getrackt).</div>`;
    }else if(isMlp){
      dmgBodyHtml=`${renderTypePicker('mlp',allMlpDmgTypes,selMlpTypes,ar.replaceDmgTypeMlp,'🧠 mLP-Schadenstypen:','text-indigo-200','mlpDmgTypes')}`;
    }else{
      dmgBodyHtml=`${renderTypePicker('lp',allLpDmgTypes,selLpTypes,ar.replaceDmgType,'🔥 Schadenstypen:','text-amber-700 dark:text-amber-300','dmgTypes')}`;
    }
    const singleBonusField=isMlp?'dmgBonusMlp':isAp?'dmgBonusAp':isMap?'dmgBonusMap':'dmgBonus';
    const singleBonusVal=isMlp?ar.dmgBonusMlp:isAp?ar.dmgBonusAp:isMap?ar.dmgBonusMap:ar.dmgBonus;
    const singleBonusEval=isMlp?bonMlpEval:isAp?bonApEval:isMap?bonMapEval:bonEval;
    activeBlocks.push(`<div class="p-2 rounded-lg border border-amber-500/45 bg-amber-500/10 text-xs">
      <div class="flex items-start justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          <span class="font-extrabold text-amber-700 dark:text-amber-300">💥 Schaden / Abzug bei Erfolg</span>
          <div class="inline-flex rounded-lg p-0.5 bg-black/25 border bdr-line text-[10px] shrink-0" role="group" aria-label="Berechnungsmodus">
            <button type="button" data-action="pw-ar-set-dmgmode" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-mode="eg" class="px-1.5 py-0.5 rounded font-black ${!isFix?'bg-amber-500/30 text-amber-100':'t-mut'}">EG +</button>
            <button type="button" data-action="pw-ar-set-dmgmode" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-mode="fixed" data-tip="Fester Betrag oder Formel (ohne EG-Grundschaden)" class="px-1.5 py-0.5 rounded font-black ${isFix?'bg-cyan-500/30 text-cyan-100':'t-mut'}">Fest</button>
          </div>
          <div class="inline-flex flex-wrap rounded-lg p-0.5 bg-black/25 border bdr-line text-[10px] shrink-0" role="group" aria-label="Schadens-Pool">
            <button type="button" data-action="pw-ar-set-pool" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-pool="lp" class="px-1.5 py-0.5 rounded font-black ${isLp?'bg-rose-500/25 text-rose-700 dark:text-rose-200':'t-mut'}">❤️ LP</button>
            <button type="button" data-action="pw-ar-set-pool" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-pool="mlp" class="px-1.5 py-0.5 rounded font-black ${isMlp?'bg-indigo-500/25 text-indigo-700 dark:text-indigo-200':'t-mut'}">🧠 mLP</button>
            <button type="button" data-action="pw-ar-set-pool" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-pool="both" data-tip="LP und mLP parallel" class="px-1.5 py-0.5 rounded font-black ${isBoth?'bg-purple-500/35 text-purple-100':'t-mut'}">❤️+🧠</button>
            <button type="button" data-action="pw-ar-set-pool" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-pool="ap" data-tip="Zieht AP ab (Überlauf unter 0 → ×2 LP)" class="px-1.5 py-0.5 rounded font-black ${isAp?'bg-amber-500/35 text-amber-100':'t-mut'}">⚡ AP</button>
            <button type="button" data-action="pw-ar-set-pool" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-pool="map" data-tip="Zieht mAP ab (Überlauf unter 0 → ×2 mLP)" class="px-1.5 py-0.5 rounded font-black ${isMap?'bg-sky-500/35 text-sky-100':'t-mut'}">🔷 mAP</button>
            <button type="button" data-action="pw-ar-set-pool" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-pool="ap_map" data-tip="Zieht AP und mAP parallel ab" class="px-1.5 py-0.5 rounded font-black ${isApMap?'bg-cyan-500/35 text-cyan-100':'t-mut'}">⚡+🔷</button>
          </div>
          ${(!isBoth&&!isApMap)?`<label class="inline-flex items-center gap-1 min-w-0" data-tip="Zahl (z. B. 2) oder dynamische Formel (z. B. {{WA/10}})">
            <span class="t-mut font-bold">${isFix?'Betrag:':'Zusatz:'}</span>
            <input data-pw-ar-inp="${kind}:${it.id}:${singleBonusField}:${rIdx}" type="text" value="${esc(singleBonusVal||'0')}" placeholder="0" class="inp py-0.5 px-1.5 w-20 text-center font-black tabular text-xs"/>
            ${fmtHint(singleBonusEval)}
          </label>`:''}
        </div>
        <button type="button" data-action="pw-ar-rm-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="egDmg" data-tip="Schadens-Baustein entfernen" class="btn py-0.5 px-1.5 text-[11px] hover:text-rose-400 shrink-0">✕</button>
      </div>
      ${dmgBodyHtml}
    </div>`);
  }
  if(ar.hasTargetMod){
    const tIsDis=ar.targetModKind==='dis';
    const effHint=tIsDis?`→ +${ar.targetModVal}V für dich`:`→ +${ar.targetModVal}N für dich`;
    activeBlocks.push(`<div class="p-2 rounded-lg border border-indigo-400/50 bg-indigo-500/10 flex items-start justify-between gap-2 text-xs">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
        <span class="font-extrabold text-indigo-700 dark:text-indigo-300">🎯 Ziel gegen Test:</span>
        <div class="inline-flex items-center gap-1 tabular">
          <button type="button" data-action="pw-ar-step" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-field="targetModVal" data-d="-1" ${ar.targetModVal<=1?'disabled':''} aria-label="Weniger" class="btn w-6 h-6 p-0 text-xs font-black">−</button>
          <span class="min-w-[1.4rem] text-center font-black">${ar.targetModVal}</span>
          <button type="button" data-action="pw-ar-step" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-field="targetModVal" data-d="1" ${ar.targetModVal>=10?'disabled':''} aria-label="Mehr" class="btn w-6 h-6 p-0 text-xs font-black">+</button>
        </div>
        <select data-pw-ar-sel="${kind}:${it.id}:targetModKind:${rIdx}" class="inp py-0.5 px-2 text-xs font-bold">
          <option value="dis" ${tIsDis?'selected':''}>Nachteil(e) fürs Ziel</option>
          <option value="adv" ${!tIsDis?'selected':''}>Vorteil(e) fürs Ziel</option>
        </select>
        <span class="text-[11px] font-bold t-mut tabular">(${effHint})</span>
      </div>
      <button type="button" data-action="pw-ar-rm-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="targetMod" data-tip="Ziel-Modifikator entfernen" class="btn py-0.5 px-1.5 text-[11px] hover:text-rose-400 shrink-0">✕</button>
    </div>`);
  }
  if(ar.useWeapon){
    activeBlocks.push(`<div class="p-2 rounded-lg border border-cyan-400/45 bg-cyan-500/10 flex items-start justify-between gap-2 text-xs">
      <span class="font-bold text-cyan-700 dark:text-cyan-200 flex-1 min-w-0">⚔️ Mit Waffe</span>
      <select data-pw-ar-sel="${kind}:${it.id}:weaponId:${rIdx}" class="inp py-0.5 text-[11px] font-bold max-w-[180px]"><option value="">Waffe…</option>${(S.weapons||[]).map(w=>`<option value="${esc(w.id)}" ${ar.weaponId===w.id?'selected':''}>${esc(w.name||'Waffe')}</option>`).join('')}</select>
      <button type="button" data-action="pw-ar-rm-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="useWeapon" data-tip="Waffen-Kombination entfernen" class="btn py-0.5 px-1.5 text-[11px] hover:text-rose-400 shrink-0">✕</button>
    </div>`);
  }

  const addChips=[];
  if(!ar.hasSelfMod) addChips.push(`<button type="button" data-action="pw-ar-add-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="selfMod" data-tip="Fügt Vorteile oder Nachteile für diesen Aktions-Test hinzu" class="btn py-0.5 px-2 text-[11px] border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">+ ± Test V/N</button>`);
  if(!ar.dealsEgDmg) addChips.push(`<button type="button" data-action="pw-ar-add-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="egDmg" data-tip="Verursacht bei Würfelerfolg Schaden oder AP/mAP-Abzug und aktiviert den Schadensrechner" class="btn py-0.5 px-2 text-[11px] border-amber-500/45 bg-amber-500/10 text-amber-700 dark:text-amber-300">+ 💥 Schaden / Abzug</button>`);
  if((ar.dmgPool==='lp'&&!ar.replaceDmgType)||(ar.dmgPool==='mlp'&&!ar.replaceDmgTypeMlp)||(!ar.dealsEgDmg)){
    const blk=ar.dmgPool==='mlp'?'replaceDmgTypeMlp':'replaceDmgType';
    addChips.push(`<button type="button" data-action="pw-ar-add-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="${blk}" data-tip="Wähle einen oder mehrere Schadenstypen (z. B. Energie + Schnitt oder Stress + Angst)" class="btn py-0.5 px-2 text-[11px] border-orange-500/45 bg-orange-500/10 text-orange-700 dark:text-orange-300">+ 🔥 Schadenstyp(en)</button>`);
  }
  if(!ar.hasTargetMod) addChips.push(`<button type="button" data-action="pw-ar-add-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="targetMod" data-tip="Gewähltes Ziel erhält Vor- oder Nachteile gegen diesen Test" class="btn py-0.5 px-2 text-[11px] border-indigo-400/45 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">+ 🎯 Ziel V/N</button>`);
  if(!ar.useWeapon) addChips.push(`<button type="button" data-action="pw-ar-add-block" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-block="useWeapon" data-tip="Kombiniert diese Aktion mit einer ausgerüsteten Waffe (inkl. Waffenschaden &amp; Waffen-Tags)" class="btn py-0.5 px-2 text-[11px] border-cyan-400/45 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300">+ ⚔️ Mit Waffe</button>`);

  const rollTabsHtml=rollCount>1?`<div class="flex flex-wrap items-center gap-1.5 pb-1.5 border-b border-white/10">
    ${Array.from({length:rollCount},(_,i)=>{
      const rm=getPowerActionRollMeta(it,M,S,i);
      const tLbl=String(rm.rollLabel||'').trim()||`Test ${i+1}`;
      const oppTag=rm.oppDefMode==='attr'?` vs.${rm.oppDefAttr}`:rm.oppDefMode==='manual'?` Schwierigkeit ${rm.oppDefManualDiff}`:'';
      const pTag=rm.dealsEgDmg?` • ${rm.dmgPool==='ap'?'AP':rm.dmgPool==='map'?'mAP':rm.dmgPool==='ap_map'?'AP+mAP':rm.dmgPool==='mlp'?'mLP':rm.dmgPool==='both'?'LP+mLP':'LP'}`:'';
      return `<button type="button" data-action="pw-ar-select-roll" data-kind="${kind}" data-id="${it.id}" data-ridx="${i}" class="btn py-0.5 px-2 text-[11px] font-extrabold ${i===rIdx?'btn-pri':'opacity-80 hover:opacity-100'}">${i+1}. ${esc(tLbl)}${esc(oppTag)}${esc(pTag)}</button>`;
    }).join('')}
    ${rollCount<6?`<button type="button" data-action="pw-ar-add-roll" data-kind="${kind}" data-id="${it.id}" data-tip="Weiteren Test für diese Kraft hinzufügen (z. B. 2. Probe gegen WK)" class="btn py-0.5 px-2 text-[11px] font-bold border-emerald-500/45 bg-emerald-500/10 text-emerald-300">+ Test</button>`:''}
    ${rIdx>0?`<button type="button" data-action="pw-ar-del-roll" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-tip="Diesen Zusatz-Test entfernen" class="btn btn-err py-0.5 px-2 text-[10px] ml-auto">🗑️ Test ${rIdx+1}</button>`:''}
  </div>`:'';

  const oppMode=ar.oppDefMode||'auto';
  const curManualSg=toInt(ar.oppDefManualDiff,40);
  const oppHint=oppMode==='auto'
    ?'Standard: Nutzt bei gewähltem Ziel dessen Abwehr (Trefferwurf → Ausweichen/Parieren/Blocken), sonst Schwierigkeit 40 (im Würfelassistent jederzeit änderbar).'
    :oppMode==='attr'
    ?`Gegenprobe: Das Ziel würfelt mit ${ar.oppDefAttr||'KO'} gegen deinen Wurf (eigene Fertigkeit des Ziels kann ergänzt werden).`
    :oppMode==='preset'
    ?`Gegenprobe: Nutzt automatisch das Abwehr-Preset „${({dodge:'Ausweichen',parry:'Parieren',block:'Blocken',attack:'Angriff'})[ar.oppDefPreset]||'Ausweichen'}“ des Ziels.`
    :`Feste Schwierigkeit: Dein Wurf geht direkt gegen Schwierigkeit ${curManualSg} (ohne Gegenprobe des Ziels – Ziel bleibt für Schaden & Effekte auswählbar).`;
  const oppDefRowHtml=`<div class="p-2 rounded-lg border border-white/10 bg-black/15 space-y-1.5 text-xs min-w-0 max-w-full">
    <div class="flex flex-wrap items-center gap-2 min-w-0">
      ${rollCount>1?`<label class="inline-flex flex-wrap items-center gap-1 min-w-0 max-w-full">
        <span class="text-[10px] font-bold t-mut uppercase shrink-0">Test-Name:</span>
        <input data-pw-ar-inp="${kind}:${it.id}:rollLabel:${rIdx}" type="text" value="${esc(ar.rollLabel||'')}" placeholder="z. B. KO-Test" class="inp py-0.5 px-2 text-xs font-bold w-36 sm:w-44 max-w-full min-w-0"/>
      </label>`:''}
      <label class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full flex-1 sm:flex-initial" data-tip="Legt fest, wogegen dein Wurf im Würfelassistenten geprüft wird">
        <span class="text-[10px] font-bold t-mut uppercase shrink-0">🛡️ Ziel-Gegenprobe:</span>
        <select data-pw-ar-sel="${kind}:${it.id}:oppDefMode:${rIdx}" class="inp py-0.5 px-2 text-xs font-bold min-w-0 max-w-full w-full sm:w-auto">
          <option value="auto" ${oppMode==='auto'?'selected':''}>Auto (Abwehr des Ziels / sonst Schwierigkeit 40)</option>
          <option value="attr" ${oppMode==='attr'?'selected':''}>Attribut-Gegenprobe (z. B. KO, WK)</option>
          <option value="preset" ${oppMode==='preset'?'selected':''}>Abwehr-Preset (Ausweichen/Parieren/…)</option>
          <option value="manual" ${oppMode==='manual'?'selected':''}>Feste Schwierigkeit vorgeben</option>
        </select>
      </label>
      ${oppMode==='attr'?`<select data-pw-ar-sel="${kind}:${it.id}:oppDefAttr:${rIdx}" class="inp py-0.5 px-2 text-xs font-black text-cyan-200 border-cyan-400/50 min-w-0 max-w-full">
        ${ATTRS.map(a=>`<option value="${a.k}" ${(ar.oppDefAttr||'KO')===a.k?'selected':''}>${a.k} – ${a.n}</option>`).join('')}
      </select>`:''}
      ${oppMode==='preset'?`<select data-pw-ar-sel="${kind}:${it.id}:oppDefPreset:${rIdx}" class="inp py-0.5 px-2 text-xs font-bold min-w-0 max-w-full">
        <option value="dodge" ${ar.oppDefPreset==='dodge'?'selected':''}>💨 Ausweichen</option>
        <option value="parry" ${ar.oppDefPreset==='parry'?'selected':''}>🛡️ Parieren</option>
        <option value="block" ${ar.oppDefPreset==='block'?'selected':''}>🧱 Blocken</option>
        <option value="attack" ${ar.oppDefPreset==='attack'?'selected':''}>⚔️ Angriff</option>
      </select>`:''}
      ${oppMode==='manual'?`<div class="inline-flex flex-wrap items-center gap-1 min-w-0 max-w-full">
        <label class="inline-flex items-center gap-1"><span class="text-[10px] text-amber-200 font-extrabold">Schwierigkeit:</span><input data-pw-ar-inp="${kind}:${it.id}:oppDefManualDiff:${rIdx}" type="number" min="0" max="200" value="${curManualSg}" class="inp py-0.5 px-1.5 w-16 text-center font-black tabular text-xs border-amber-400/55"/></label>
        ${[20,40,50,60,70,80].map(v=>`<button type="button" data-action="pw-ar-set-sg" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-val="${v}" class="px-1.5 py-0.5 rounded border text-[10px] font-black tabular ${curManualSg===v?'border-amber-400 bg-amber-500/25 text-amber-100':'border-white/15 bg-black/25 t-mut hover:text-[var(--txt)]'}">${v}</button>`).join('')}
      </div>`:''}
    </div>
    <div class="text-[10px] t-mut leading-snug break-words">ℹ️ ${esc(oppHint)}</div>
  </div>`;

  return `<div class="subcard p-2.5 border bdr-acc bg-acc-soft/10 space-y-2.5 text-xs min-w-0">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-1.5">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <span class="font-extrabold text-acc">🎲 Würfel-Aktion${rollCount>1?` (${rollCount} Tests)`:''}</span>
        ${poolBadgeHtml}
        <label class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border ${it.fxAoE?'border-cyan-400/60 bg-cyan-500/15 text-cyan-200':'border-white/15 bg-black/20 t-mut'} text-[10px] font-bold cursor-pointer" data-tip="Aktiviert im Würfelassistenten &amp; Einsatz-Dialog die Mehrfachauswahl mehrerer Ziele gleichzeitig">
          <input type="checkbox" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxAoE" ${it.fxAoE?'checked':''}/> 🌐 Flächeneffekt
        </label>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        ${rollCount===1?`<button type="button" data-action="pw-ar-add-roll" data-kind="${kind}" data-id="${it.id}" data-tip="Zweiten Test für diese Kraft hinzufügen (z. B. Test 1 vs. KO, Test 2 vs. WK; Kosten nur 1×)" class="btn py-0.5 px-2 text-[11px] font-bold border-emerald-500/45 bg-emerald-500/10 text-emerald-300">+ Weiterer Test</button>`:''}
        <button type="button" data-action="roll-power" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-tip="${esc(buildPwActionRollTooltip(it,pm))}" class="btn btn-pri py-0.5 px-2.5 text-[11px] font-black">🎲 Testen${rollCount>1?` (#${rIdx+1})`:''}</button>
        <button type="button" data-action="toggle-pw-ar" data-kind="${kind}" data-id="${it.id}" data-tip="Würfel-Aktion für diese Karte deaktivieren" class="btn btn-err py-0.5 px-2 text-[11px]">✕ Aus</button>
      </div>
    </div>
    ${rollTabsHtml}
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
      <div class="min-w-0">
        <label class="block text-[10px] font-bold t-mut uppercase mb-0.5">Testart</label>
        <select data-pw-ar-sel="${kind}:${it.id}:rollCat:${rIdx}" class="inp w-full py-1 px-2 text-xs font-bold">
          ${rollCats.map(rc=>`<option value="${rc.v}" ${ar.rollCat===rc.v?'selected':''}>${rc.l}</option>`).join('')}
        </select>
      </div>
      <div class="min-w-0">
        <label class="block text-[10px] font-bold t-mut uppercase mb-0.5">Fertigkeit (Tab 2)</label>
        <select data-pw-ar-sel="${kind}:${it.id}:skillId:${rIdx}" class="inp w-full py-1 px-2 text-xs font-bold">
          <option value="" ${!pm.sk?'selected':''}>— Keine Fertigkeit (+0) —</option>
          ${sortedSkills.map(sk=>`<option value="${esc(sk.id)}" ${pm.sk?.id===sk.id?'selected':''}>${esc(String(sk.name).trim())} (${fmtSign(getSkBonus(sk))} • ${sk.linkedAttr})</option>`).join('')}
          ${pm.missingSkillName?`<option value="__missing__" disabled selected>⚠ ${esc(pm.missingSkillName)} (nicht in Tab 2)</option>`:''}
        </select>
      </div>
      <div class="min-w-0">
        <label class="block text-[10px] font-bold t-mut uppercase mb-0.5">Attribut</label>
        <select data-pw-ar-sel="${kind}:${it.id}:attrKey:${rIdx}" class="inp w-full py-1 px-2 text-xs font-bold">
          <option value="" ${!ar.attrKey?'selected':''}>${esc(autoAttrLbl)}</option>
          ${ATTRS.map(a=>`<option value="${a.k}" ${ar.attrKey===a.k?'selected':''}>${a.k} – ${a.n} (${getAttrTot(a.k,M)})</option>`).join('')}
        </select>
      </div>
    </div>
    ${oppDefRowHtml}
    ${activeBlocks.length?`<div class="space-y-1.5">${activeBlocks.join('')}</div>`:''}
    ${addChips.length?`<div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10"><span class="text-[10px] font-extrabold t-mut uppercase mr-0.5">+ Baustein:</span>${addChips.join('')}</div>`:''}
  </div>`;
}

export function renderPwActionRollViewStrip(kind,it,pm){
  if(!pm||!pm.enabled) return '';
  const rollCount=getPowerRollCount(it);
  const renderOneRollRow=(rPm,rIdx)=>{
    const rollIcon=rPm.rollCat==='Trefferwurf'?'⚔️':rPm.rollCat==='Parieren'?'🛡️':rPm.rollCat==='Blocken'?'🧱':rPm.rollCat==='Ausweichen'?'💨':'🎲';
    const testBits=[];
    if(rPm.sk) testBits.push(rPm.sk.name);
    if(rPm.attrKey) testBits.push(rPm.attrKey);
    const customLbl=String(rPm.rollLabel||'').trim();
    const testTxt=(rollCount>1?`${rIdx+1}. ${customLbl?customLbl+': ':''}`:'')+(testBits.length?testBits.join(' + '):rPm.rollCat);
    const chips=[];
    if(rPm.oppDefMode==='attr'){
      chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black border border-cyan-400/45 bg-cyan-500/12 text-cyan-200">🛡️ vs. ${esc(rPm.oppDefAttr)}</span>`);
    }else if(rPm.oppDefMode==='manual'){
      chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black border border-white/20 bg-black/25 t-mut tabular">Schwierigkeit ${rPm.oppDefManualDiff}</span>`);
    }
    if(rPm.hasSelfMod){
      const isDis=rPm.selfModKind==='dis';
      chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black tabular border ${isDis?'border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300':'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'}">${fmtSign(rPm.selfModVal)}${isDis?'N':'V'}</span>`);
    }
    if(rPm.dealsEgDmg){
      const isFix=rPm.dmgMode==='fixed';
      const fmtDmg=(v)=>isFix?`${v}`:`EG${v?` ${fmtSign(v)}`:''}`;
      if(rPm.dmgPool==='both'){
        const lpDt=rPm.replaceDmgType&&rPm.dmgType?` → ${rPm.dmgType}`:'';
        const mlpDt=rPm.replaceDmgTypeMlp&&rPm.dmgTypeMlp?` → ${rPm.dmgTypeMlp}`:'';
        chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black tabular border border-rose-500/45 bg-rose-500/15 text-rose-200">❤️ ${esc(fmtDmg(rPm.dmgBonusVal))}${esc(lpDt)}</span>`);
        chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black tabular border border-indigo-400/50 bg-indigo-500/15 text-indigo-200">🧠 ${esc(fmtDmg(rPm.dmgBonusMlpVal))}${esc(mlpDt)}</span>`);
      }else if(rPm.dmgPool==='ap_map'){
        chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black tabular border border-amber-400/55 bg-amber-500/15 text-amber-200">⚡ ${esc(fmtDmg(rPm.dmgBonusApVal))} AP</span>`);
        chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black tabular border border-sky-400/55 bg-sky-500/15 text-sky-200">🔷 ${esc(fmtDmg(rPm.dmgBonusMapVal))} mAP</span>`);
      }else if(rPm.dmgPool==='ap'){
        chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black tabular border border-amber-400/55 bg-amber-500/15 text-amber-200">⚡ ${esc(fmtDmg(rPm.dmgBonusApVal))} AP</span>`);
      }else if(rPm.dmgPool==='map'){
        chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black tabular border border-sky-400/55 bg-sky-500/15 text-sky-200">🔷 ${esc(fmtDmg(rPm.dmgBonusMapVal))} mAP</span>`);
      }else if(rPm.dmgPool==='mlp'){
        const dtTxt=rPm.replaceDmgTypeMlp&&rPm.dmgTypeMlp?` → ${rPm.dmgTypeMlp}`:'';
        chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black tabular border border-indigo-400/50 bg-indigo-500/15 text-indigo-200">🧠 ${esc(fmtDmg(rPm.dmgBonusMlpVal))}${esc(dtTxt)} (mLP)</span>`);
      }else{
        const dtTxt=rPm.replaceDmgType&&rPm.dmgType?` → ${rPm.dmgType}`:'';
        chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black tabular border border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300">💥 ${esc(fmtDmg(rPm.dmgBonusVal))}${esc(dtTxt)}</span>`);
      }
    }
    if(rPm.hasTargetMod){
      const tIsDis=rPm.targetModKind==='dis';
      chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black tabular border border-indigo-400/50 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200">🎯 Ziel ${fmtSign(rPm.targetModVal)}${tIsDis?'N':'V'}</span>`);
    }
    if(rPm.useWeapon){
      chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black border border-cyan-400/50 bg-cyan-500/15 text-cyan-700 dark:text-cyan-200">⚔️ +Waffe</span>`);
    }
    const allSpecs=Array.isArray(it.fxStatusSpecs)?it.fxStatusSpecs.filter(Boolean):[];
    const rollSpecs=allSpecs.filter(sp=>rollCount>1?(toInt(sp.rollIdx,-1)===rIdx):statusSpecMatchesRollIdx(sp,rIdx));
    rollSpecs.forEach(sp=>{
      const isRem=sp.op==='remove';
      const keys=sp.mode==='fixed'?getStatusSpecKeys(sp):[];
      const lbl=sp.mode==='any'?'Beliebiger Status':(sp.mode==='choice'?'Status-Auswahl':keys.map(k=>{
        const d=findStatusDef(k,S);
        const nm=d?.name||k;
        const sv=getStatusSpecStacksForKey(sp,k);
        return (isRem&&sp.removeMode!=='stacks')||(!isRem&&d?.stackable===false)?nm:`${sv}× ${nm}`;
      }).join(', '));
      const svTag=sp.saveTest?.enabled?` (🎲 ${sp.saveTest.mode==='caster_vs_target'?`${sp.saveTest.casterAttr||'WK'} vs. ${sp.saveTest.attr||'KO'}`:(sp.saveTest.mode==='caster_sg'?`${sp.saveTest.casterAttr||'WK'} Schwierigkeit ${toInt(sp.saveTest.diff,40)}`:`Ziel-${sp.saveTest.attr||'KO'} Schwierigkeit ${toInt(sp.saveTest.diff,40)}`)})`:'';
      if(lbl){
        chips.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black border ${isRem?'border-rose-400/50 bg-rose-500/15 text-rose-200':'border-sky-400/50 bg-sky-500/15 text-sky-200'}">${isRem?'🧹 −':'✨ '}${esc(lbl)}${esc(svTag)}</span>`);
      }
    });
    return `<div class="flex flex-wrap items-center gap-1.5">
      <button type="button" data-action="roll-power" data-kind="${kind}" data-id="${it.id}" data-ridx="${rIdx}" data-tip="${esc(buildPwActionRollTooltip(it,rPm))}" class="inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[11px] font-extrabold border bdr-acc bg-acc-soft text-acc hover:brightness-110 transition-all cursor-pointer tabular">
        <span>${rollIcon}</span>
        <span>${esc(testTxt)}</span>
        ${testBits.length?`<strong class="px-1 rounded bg-black/20">${rPm.pool}</strong>`:''}
      </button>
      ${chips.join('')}
    </div>`;
  };
  const rows=[renderOneRollRow(pm,0)];
  for(let i=1;i<rollCount;i++){
    rows.push(renderOneRollRow(getPowerActionRollMeta(it,null,S,i),i));
  }
  const allRollsBtn=rollCount>1?`<div class="pt-0.5"><button type="button" data-action="roll-power-all" data-kind="${kind}" data-id="${it.id}" data-tip="Öffnet den Würfelassistenten für alle ${rollCount} Tests dieser Kraft (dort per 1 Klick gleichzeitig auf 1 Ziel oder mehrere Flächen-Ziele würfelbar)" class="btn py-0.5 px-2 text-[10px] font-black border-cyan-400/55 bg-cyan-500/15 text-cyan-200">⚡ Alle ${rollCount} Tests im Würfelassistenten</button></div>`:'';
  return `<div class="space-y-1 pt-1 border-t border-white/10">${rows.join('')}${allRollsBtn}</div>`;
}

function pwActSlot(inner, deskWidth, mobWidth = 'w-auto shrink-0') {
  if (!inner) {
    return `<span aria-hidden="true" class="hidden md:inline-flex ${deskWidth} h-9 items-center justify-center shrink-0"></span>`;
  }
  return `<span class="inline-flex ${mobWidth} ${deskWidth} h-9 items-center justify-center">${inner}</span>`;
}
function pwRollSlot(meta, kind, id, tip) {
  const btn = meta
    ? `<button type="button" data-action="roll-power" data-kind="${kind}" data-id="${id}" data-tip="${tip}" class="btn btn-pri h-9 w-full px-2 md:px-1 text-xs font-black tabular whitespace-nowrap">🎲 ${meta.pool}</button>`
    : '';
  return pwActSlot(btn, 'md:w-[4.75rem] md:shrink-0', 'w-auto shrink-0');
}
function pwSpendSlot(show, kind, id, label, tip, amber, icon = '⚡') {
  const btn = show
    ? `<button type="button" data-action="spend-pw" data-kind="${kind}" data-id="${id}" data-tip="${tip}" class="btn ${amber ? 'border-amber-400/60 bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'btn-pri'} h-9 w-full px-2 md:px-1.5 text-xs font-extrabold min-w-0"><span class="truncate">${icon} ${label}</span></button>`
    : '';
  return pwActSlot(btn, 'md:flex-none md:w-[6.75rem] md:shrink-0', 'flex-1 min-w-0 max-w-[11rem]');
}
function pwIconSlot(html) {
  return pwActSlot(html, 'md:w-9 md:shrink-0', 'w-9 shrink-0');
}

function getOrderedActionSubs(it){
  return DEF_ACTION_SUBS.filter(a=>Array.isArray(it?.actionSubs)&&it.actionSubs.includes(a));
}
function renderActionSubBadgesHtml(actionSubs,extraCls=''){
  return actionSubs.map(asub=>{
    const tip=getPwTermTip(asub);
    return `<span class="tag text-[10px] py-0.5 px-1.5 !border-indigo-400/55 !bg-indigo-500/15 !text-indigo-700 dark:!text-indigo-200 ${extraCls} ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(asub)}</span>`;
  }).join('');
}

export function renderPwCard(kind,it,idx,listLen,opts={}){
  const isAug=kind==='augment', c=calcPwCost(it), gi=getGroupMspInfo(kind,it), colStyle=it.color?`style="color:${esc(it.color)}"`:'', winStyle=cardColorStyle(it);
  const linkedParent=isAug&&it.parentPowerId?S.powers.find(p=>p.id===it.parentPowerId):null;
  const showParentBadge=Boolean(opts.showParentBadge&&linkedParent);
  const viaParentPower=Boolean(opts.viaParentPower&&isAug);
  const parentBadgeHtml=showParentBadge?`<span data-tip="${esc(`Verknüpft mit Kraft „${linkedParent.name||'Unbenannte Kraft'}“ (Zuordnung bleibt beim Filtern unverändert)`)}" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-400/60 bg-amber-500/20 text-amber-300 text-[11px] font-extrabold shrink-0 max-w-full sm:max-w-[240px] truncate">↳ Kraft: ${esc(linkedParent.name||'Unbenannte Kraft')}</span>`:'';
  const viaParentBadgeHtml=viaParentPower?`<span data-tip="Mitangezeigt, weil die übergeordnete Hauptkraft dem Filter entspricht (erfüllt den Filter selbst nicht direkt)" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-500/35 bg-amber-500/10 text-amber-300/85 text-[10px] font-bold shrink-0">↳ an Kraft gebunden</span>`:'';
  const itemMainArts=getPwMainArts(it);
  const hdrLeft=`<div class="flex flex-wrap md:flex-nowrap items-center gap-1.5 sm:gap-2 flex-1 min-w-0 w-full md:w-auto"><button type="button" data-action="toggle-pw-collapse" data-kind="${kind}" data-id="${it.id}" aria-expanded="${!it.collapsed}" data-tip="${it.collapsed?'Ausklappen':'Einklappen (nur Titel anzeigen)'}" class="btn w-9 h-9 md:w-7 md:h-7 p-0 text-xs font-black shrink-0">${it.collapsed?'▸':'▾'}</button>
    ${!isAug?`<span draggable="true" data-drag-pw="${it.id}" data-tip="Ziehen zum Verschieben der Kraft (inkl. gebundener Augmente)" class="w-7 h-7 rounded bg-acc-soft border bdr-acc text-acc text-xs font-black cursor-grab select-none shrink-0 inline-flex items-center justify-center">⠿</span>`:`<span draggable="true" data-drag-aug="${it.id}" data-tip="Ziehen zum Sortieren, in eine Sektion verschieben oder auf eine Kraft verknüpfen" class="w-7 h-7 rounded text-xs font-black bg-amber-500/15 text-amber-400 border border-amber-500/40 cursor-grab select-none shrink-0 inline-flex items-center justify-center">⠿</span>`}
    ${renderItemBadgeHtml(it)}
    <input data-pwf="${kind}:${it.id}:name" type="text" value="${esc(it.name)}" ${colStyle} placeholder="Name ${isAug?'des Augments':'der Kraft'}..." class="inp-line flex-1 min-w-0 ${it.collapsed?'text-sm':'text-base'} font-extrabold"/>
    ${parentBadgeHtml}${viaParentBadgeHtml}</div>`;
  const stToksInCard=parseStatusTokens(it.effects), uCosts=Array.isArray(it.useCosts)?it.useCosts:(it.useRes&&toInt(it.useAmt,0)>0?[{res:it.useRes,amt:toInt(it.useAmt,0)}]:[]), costSummary=formatPwUseCosts(it), hasUseCost=Boolean(costSummary), canSpendPw=!it.hideSpendBtn;
  const isRestAct=isRestActionItem(it), isPureRest=isPureRestActionItem(it), raInfo=isRestAct?ensureRestActions(S):null;
  const cardM=opts.M||calcActiveMods();
  const pwRollMeta=it.actionRoll?.enabled?getPowerActionRollMeta(it,cardM,S):null;
  const rollSlot = pwRollSlot(pwRollMeta, kind, it.id, esc(buildPwActionRollTooltip(it, pwRollMeta)));
  const reservableCosts=getReservablePwCosts(it), isReserved=Boolean(it.reserved), activeResCosts=(isReserved&&Array.isArray(it.reservedCosts)&&it.reservedCosts.length)?it.reservedCosts:reservableCosts, resTxt=activeResCosts.map(rc=>`${rc.amt} ${getResLabel(rc.res)}`).join(' + ');
  const lockBtn=(isReserved||(it.collapsed&&reservableCosts.length>0))?`<button type="button" data-action="toggle-reserve-pw" data-kind="${kind}" data-id="${it.id}" data-tip="${isReserved?`Reserviert: ${esc(resTxt)}. Tippen hebt auf, Kosten kommen nicht zurück.`:esc(resTxt)}" aria-label="${isReserved?'Reservierung aufheben':'Reservieren'}" class="btn h-9 w-9 p-0 text-xs shrink-0 ${isReserved?'bg-amber-500/25 border-amber-400 text-amber-300':''}">🔒</button>`:'';
  const itemActionSubs=getOrderedActionSubs(it);
  const tKey=getPwTierKey(it,isAug), tMeta=PW_TIERS[tKey]||PW_TIERS.marginal, tBadgeCls=PW_TIER_BADGE_CLS[tKey]||PW_TIER_BADGE_CLS.marginal;
  const tierBadgeHtml=`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-extrabold border shrink-0 ${tBadgeCls}" data-tip="${esc(tMeta.full)}">${esc(tMeta.l)}</span>`;
  const artBadgeHtml=itemMainArts.map(a=>{const isRuhe=a.toLowerCase()==='ruheaktion';const tip=getPwTermTip(a);return `<span class="tag text-[10px] py-0.5 px-1.5 shrink-0 ${isRuhe?'!border-teal-400/60 !bg-teal-500/18 !text-teal-200':''} ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${isRuhe?'🏕️ ':''}${esc(a)}</span>`;}).join('');
  const actionSubsBadgeHtml=renderActionSubBadgesHtml(itemActionSubs,'shrink-0');
  const costPillHtml=`<span class="pill cursor-default text-[11px] py-0.5 px-2 tabular shrink-0">${c.sp} SP${c.msp?` + ${c.msp} MsP`:''}</span>`;
  const restTipSfx=isPureRest?`\n🏕️ Ruheaktion-Budget: ${raInfo.remaining}/${raInfo.max} verfügbar${raInfo.remaining<=0?' (Klick erlaubt Override oder Pause/Rast)':''}`:(isRestAct?`\n🏕️ Auch als Ruheaktion nutzbar (Budget: ${raInfo.remaining}/${raInfo.max})`:'');
  const spendSlot = pwSpendSlot(canSpendPw, kind, it.id, hasUseCost ? esc(costSummary) : 'Einsetzen', esc((hasUseCost ? `Einsatzkosten (${costSummary}) abziehen` : 'Effekte / Status aktivieren') + restTipSfx), Boolean(pwRollMeta || (isPureRest && raInfo.remaining <= 0)), isPureRest ? '🏕️' : '⚡');
  const quickDoneBtnHtml=opts.isQuickEdit?`<button type="button" data-action="close-pw-quick-edit" data-kind="${kind}" data-id="${it.id}" data-tip="Einzelbearbeitung beenden und zurück in die kompakte Ansicht klappen" class="btn btn-ok h-9 px-2.5 text-xs font-extrabold shrink-0">Fertig</button>`:'';
  const pwAvailInForm=isPowerAvailableInActiveForm(it,S,isAug);
  const actFormObj=!pwAvailInForm?getActiveForm(S):null;
  const offFormBadgeHtml=!pwAvailInForm?`<span data-tip="${esc(`Diese ${isAug?'Augment-Karte':'Kraft'} ist in der aktiven Form „${actFormObj?.name||'Form'}“ nicht verfügbar (Effekte & Mods sind inaktiv).`)}" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-amber-400/60 bg-amber-500/15 text-amber-300 text-[10px] font-extrabold shrink-0">🚫 Nicht in ${esc(actFormObj?.name||'Form')}</span>`:'';
  const pwFormsBtnCompact=renderPowerFormsBadgeHtml(it,kind,{compact:true});
  const pwFormsBtnFull=renderPowerFormsBadgeHtml(it,kind);
  const offFormCardCls=!pwAvailInForm?' opacity-65 border-dashed':'';
  const hdrRight=`<div class="flex flex-wrap md:flex-nowrap items-center justify-end gap-1 min-w-0 w-full md:w-auto md:shrink-0 md:ml-auto">
    ${quickDoneBtnHtml}${rollSlot}${spendSlot}${pwIconSlot(lockBtn)}${pwIconSlot('')}<button type="button" data-action="open-pw-card-menu" data-kind="${kind}" data-id="${it.id}" aria-haspopup="menu" aria-expanded="false" aria-label="Aktionen für ${esc(it.name||(isAug?'Augment':'Kraft'))}" data-tip="Sortieren, Farben, Zuordnung, Duplizieren, Export, Kosten &amp; Löschen" class="btn h-9 w-9 p-0 text-base font-black shrink-0">⋮</button>
  </div>`;

  if(it.collapsed){
    return `<div ${isAug?`data-aug-card="${it.id}"`:""} class="card py-2 px-2.5 sm:px-3 min-w-0 max-w-full ${isAug?'border-amber-500/45 max-w-4xl':''}${viaParentPower?' opacity-75 hover:opacity-100 transition-opacity':''}${offFormCardCls}" ${winStyle}><div class="flex flex-col md:flex-row md:items-center gap-1.5 md:gap-2 min-w-0">${hdrLeft}${offFormBadgeHtml}${pwFormsBtnCompact}<span class="hidden lg:inline-flex flex-wrap items-center justify-end gap-1 min-w-0">${tierBadgeHtml}${artBadgeHtml}${actionSubsBadgeHtml}${costPillHtml}</span>${hdrRight}</div></div>`;
  }

  const statGroups=Array.isArray(opts.statGroups)?opts.statGroups:getStatGroups();
  const isSkBld=it.bldMode==='skill', isDynBld=it.bldMode==='dyn', isSitBld=it.bldMode==='sit', isArmorBld=it.bldMode==='armor', isDmgBld=it.bldMode==='dmg', isRegenBld=it.bldMode==='regen';
  const sortedSkills=Array.isArray(opts.sortedSkills)?opts.sortedSkills:[...(S.skills||[])].filter(s=>s&&String(s.name||'').trim()).sort((a,b)=>String(a.name).trim().localeCompare(String(b.name).trim(),'de'));
  const selSkId=(it.bldSkId&&sortedSkills.some(s=>s.id===it.bldSkId))?it.bldSkId:(sortedSkills[0]?.id||'');
  const selSitScope=String(it.bldSitScope||'all').trim()||'all';
  const armorKind=it.bldArmorKind==='gmrp'?'gmrp':'grp';
  const armorAll=armorKind==='gmrp'||it.bldArmorAll!==false;
  const armorSelZones=Array.isArray(it.bldArmorZones)?it.bldArmorZones:[];
  const hzNames=isArmorBld?[...new Set((S.hitZones||[]).map(z=>String(z?.zone||'').trim()).filter(Boolean))]:[];
  const dmgPool=it.bldDmgPool==='ment'?'ment':'phys';
  const dmgSub=(dmgPool==='phys'&&(it.bldDmgSub==='melee'||it.bldDmgSub==='ranged'))?it.bldDmgSub:'all';
  const dmgAllTypes=it.bldDmgAllTypes!==false;
  const dmgSelTypes=Array.isArray(it.bldDmgTypes)?it.bldDmgTypes:[];
  const availDmgTypes=isDmgBld?(dmgPool==='ment'?getSheetMlpDmgTypeList(S):getSheetDmgTypeList(S)):[];
  const regenOp=['add','mult','set'].includes(it.bldRegenOp)?it.bldRegenOp:'add';
  const regenPool=['lp','mlp','both'].includes(it.bldRegenPool)?it.bldRegenPool:'lp';
  const regenVal=it.bldRegenVal!==undefined&&it.bldRegenVal!==null?String(it.bldRegenVal):(regenOp==='mult'?'2':regenOp==='set'?'0':'+1');
  const dynGroups=isDynBld?getDynVarGroups():null;
  const dynSpec=isDynBld?buildDynFormulaSpec(it,cardM):null;
  const dynPresetVal=isDynBld?getDynPresetSelectVal(it.bldDynFactor):'/2';
  const dynTargetVal=['desc','effects','rules'].includes(it.bldDynTarget)?it.bldDynTarget:'desc';
  const bldToken=isDynBld?(dynSpec.evalRes.ok?dynSpec.token:''):getPwBuilderToken(it,sortedSkills,cardM);
  const hD=it.boxH?.desc>0?`style="height:${it.boxH.desc}px"`:'', hE=it.boxH?.effects>0?`style="height:${it.boxH.effects}px"`:'', hR=it.boxH?.rules>0?`style="height:${it.boxH.rules}px"`:'';
  const itemTags=Array.isArray(it.tags)?it.tags.filter(t=>String(t||'').trim()&&!isReservedPwTerm(t)):[];
  const availPwTags=sortAlpha((S.pwTagList||DEF_PW_TAGS).filter(t=>!isReservedPwTerm(t)&&!itemTags.some(x=>x.toLowerCase()===t.toLowerCase())));
  const artDdKey=`art:${kind}:${it.id}`, asubDdKey=`asub:${kind}:${it.id}`;
  const artOpen=UI.openPwMenu===artDdKey, asubOpen=UI.openPwMenu===asubDdKey;
  const linked=!isAug?getLinkedAugs(it.id):[], unlinked=!isAug?getUnlinkedAugs():[];
  const canChooseSec=(!isAug||!linkedParent)&&S.powerSections.length>0;
  const flatSecs=canChooseSec?(Array.isArray(opts.flatSecs)?opts.flatSecs:getPwSecOptionsFlat()):[];
  const curSecId=canChooseSec?getValidPwSecId(it.sectionId):'';
  const secAndFormsBarHtml=(canChooseSec||pwFormsBtnFull||offFormBadgeHtml)?`<div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      ${canChooseSec?`<div class="flex flex-wrap items-center gap-2 flex-1 min-w-0">
        <label class="font-bold t-mut shrink-0">📁 Sektion</label>
        <select ${isAug?`data-aug-sec-sel="${it.id}"`:`data-pw-sec-sel="${it.id}"`} class="inp py-1 px-2 text-xs font-semibold flex-1 min-w-0 sm:max-w-xs">
          <option value="">📁 Keine Sektion / Allgemein</option>
          ${flatSecs.map(fs=>`<option value="${esc(fs.id)}" ${curSecId===fs.id?'selected':''}>${'↳ '.repeat(Math.min(3,fs.depth))}📁 ${esc(fs.name)}</option>`).join('')}
        </select>
      </div>`:'<div></div>'}
      ${(pwFormsBtnFull||offFormBadgeHtml)?`<div class="flex flex-wrap items-center gap-1.5 shrink-0">${offFormBadgeHtml}${pwFormsBtnFull}</div>`:''}
    </div>`:'';
  const freeAugAssignBarHtml=(isAug&&!linkedParent)?(()=>{
    const availPowers=(S.powers||[]).filter(Boolean);
    const grpTxt=String(it.genericGroup||'').trim();
    const condTxt=String(it.genericCond||'').trim();
    return `<div class="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl border bdr-acc/50 bg-acc-soft/10 text-xs">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        <span class="font-extrabold text-acc">${it.isGeneric?'🧩 Generisches Augment':'🧩 Freies Augment'}</span>
        ${grpTxt?`<span class="px-1.5 py-0.2 rounded border bdr-line bg-[var(--surf)] text-[10px] font-bold">${esc(grpTxt)}</span>`:''}
        ${condTxt?`<span class="text-[11px] t-mut">(${esc(condTxt)})</span>`:''}
        ${it.allowDuplicate?`<span class="px-1.5 py-0.2 rounded border border-cyan-400/45 bg-cyan-500/12 text-cyan-500 dark:text-cyan-300 text-[10px] font-bold">∞ Mehrfach</span>`:''}
      </div>
      ${availPowers.length?`<select data-aug-quick-link="${esc(it.id)}" class="inp py-1 px-2 text-xs font-bold min-w-[170px] max-w-full">
        <option value="">↳ Einer Kraft zuordnen…</option>
        ${availPowers.map(p=>{
          const cnt=getLinkedAugs(p.id).length;
          return `<option value="${esc(p.id)}" ${cnt>=3?'disabled':''}>${esc(p.name||'Unbenannte Kraft')} (${cnt}/3 Slots)${cnt>=3?' – voll':''}</option>`;
        }).join('')}
      </select>`:`<span class="text-[11px] t-mut italic">Noch keine Kräfte angelegt</span>`}
    </div>`;
  })():'';

  const curEditTab=(UI.pwEditTab&&UI.pwEditTab[it.id])||'general';
  const rollCnt=it.actionRoll?.enabled?getPowerRollCount(it):0;
  const fxActiveCnt=(it.fxDurOn?1:0)+(it.fxAoE?1:0)+(toInt(it.fxDmg,0)!==0||it.fxAskDmg||it.fxAskRes?1:0)+(Array.isArray(it.fxStatusSpecs)?it.fxStatusSpecs.length:0)+(it.fxHealOn?1:0)+(it.fxXferOn?1:0);

  const editTabsBarHtml=`<div class="pw-cfg-tabs" role="tablist" aria-label="Kraft-Konfiguration">
    <button type="button" role="tab" aria-selected="${curEditTab==='general'}" data-action="set-pw-edit-tab" data-id="${esc(it.id)}" data-tab="general" class="pw-cfg-tab ${curEditTab==='general'?'is-active':''}">
      <span>📝</span><span class="sm:hidden truncate">Allgemein</span><span class="hidden sm:inline truncate">Allgemein &amp; Text</span>
    </button>
    <button type="button" role="tab" aria-selected="${curEditTab==='roll'}" data-action="set-pw-edit-tab" data-id="${esc(it.id)}" data-tab="roll" class="pw-cfg-tab ${curEditTab==='roll'?'is-active':''}">
      <span>🎲</span><span class="sm:hidden truncate">Würfeln</span><span class="hidden sm:inline truncate">Würfel-Aktion</span>${rollCnt?`<span class="pw-cfg-dot tabular">${rollCnt}</span>`:''}
    </button>
    <button type="button" role="tab" aria-selected="${curEditTab==='fx'}" data-action="set-pw-edit-tab" data-id="${esc(it.id)}" data-tab="fx" class="pw-cfg-tab ${curEditTab==='fx'?'is-active':''}">
      <span>⚙️</span><span class="sm:hidden truncate">Automatik</span><span class="hidden sm:inline truncate">Automatik &amp; Effekte</span>${fxActiveCnt?`<span class="pw-cfg-dot tabular">${fxActiveCnt}</span>`:''}
    </button>
  </div>`;

  const generalPanelHtml=`<div class="space-y-3">
    ${secAndFormsBarHtml}
    ${freeAugAssignBarHtml}
    <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs min-w-0">
      <div class="md:col-span-4"><label class="font-bold t-mut block mb-1">Voraussetzungen</label><input data-pwf="${kind}:${it.id}:req" type="text" value="${esc(it.req)}" placeholder="z.B. ST 30..." class="inp w-full"/></div>
      <div class="md:col-span-4">
        <div class="flex items-center justify-between mb-1"><label class="font-bold t-mut flex items-center gap-1.5"><span>Lernkosten</span>${gi.overLimit?`<span class="text-[10px] font-extrabold text-rose-400" data-tip="Mehr als 1 MsP in dieser Kraft-Gruppe vergeben!">⚠ &gt;1 MsP</span>`:''}</label><div class="flex items-center gap-1.5"><button type="button" data-action="gift-pw" data-kind="${kind}" data-id="${it.id}" data-tip="${it.manualCost&&c.sp===0&&c.msp===0?'Geschenkt aktiv (0 SP) – Klicken für Standardkosten':'Als geschenkt setzen (0 SP / 0 MsP) – Toggle'}" class="btn py-0.5 px-1.5 text-[10px] ${it.manualCost&&c.sp===0&&c.msp===0?'btn-ok':''}">🎁</button><button type="button" data-action="toggle-pw-man" data-kind="${kind}" data-id="${it.id}" class="text-[10px] font-extrabold ${it.manualCost||it.showManual?'text-amber-400':'text-acc'} hover:underline">✎ Manuell${it.manualCost?' ★':''}</button></div></div>
        ${renderPwCostSelect(kind,it)}
        ${it.showManual||it.manualCost?`<div class="mt-1.5 p-2 rounded-lg border bdr-line flex items-center gap-2 tabular" style="background:var(--surf)"><label class="flex items-center gap-1 text-[11px] font-bold flex-1">SP <input data-pwcost="${kind}:${it.id}:sp" type="text" inputmode="numeric" value="${c.sp}" class="inp w-full text-center font-black py-0.5 px-1"/></label><label class="flex items-center gap-1 text-[11px] font-bold text-amber-500 flex-1">MsP <input data-pwcost="${kind}:${it.id}:msp" type="text" inputmode="numeric" value="${c.msp}" class="inp w-full text-center font-black py-0.5 px-1"/></label></div>`:''}
      </div>
      <div class="md:col-span-4">
        <div class="flex items-center justify-between mb-1"><label class="font-bold t-mut" data-tip="Zieht alle hinterlegten Ressourcenkosten per Klick auf „⚡ Einsetzen“ gleichzeitig oben vom Bogen ab.">Einsatzkosten</label><button type="button" data-action="open-list" data-ltype="useRes" data-tip="Einsatzkosten-Ressourcen anpassen" class="text-[11px] text-acc">⚙️</button></div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${uCosts.map((uc,cIdx)=>{
            const rCol=getSecCol(uc.res)||'var(--acc)';
            return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border bg-[var(--surf2)] tabular" style="border-color:color-mix(in srgb,${esc(rCol)} 55%,var(--bdr))">
              <input data-pw-ucost-amt="${kind}:${it.id}:${cIdx}" type="text" inputmode="numeric" value="${esc(uc.amt)}" class="inp !py-0 !px-1 w-10 h-6 text-center font-black text-xs tabular"/>
              <span class="text-xs font-extrabold px-0.5" style="color:${esc(rCol)}">${esc(getResLabel(uc.res))}</span>
              <button type="button" data-action="rm-pw-ucost" data-kind="${kind}" data-id="${it.id}" data-cidx="${cIdx}" data-tip="Kosten-Ressource entfernen" class="t-mut hover:text-rose-400 font-black text-xs px-0.5">✕</button>
            </span>`;
          }).join('')}
          <select data-add-pw-ucost="${kind}:${it.id}" class="inp py-1 px-2 text-xs font-bold ${uCosts.length?'w-auto max-w-full':'flex-1 min-w-0 sm:min-w-[130px] max-w-full'}">
            <option value="">+ Kosten-Ressource...</option>
            ${getAvailableUseResources().map(r=>`<option value="${esc(r.res)}">${esc(r.label)}</option>`).join('')}
          </select>
          <button type="button" data-action="toggle-reserve-pw" data-kind="${kind}" data-id="${it.id}" ${!isReserved&&reservableCosts.length===0?'disabled':''} data-tip="${isReserved?'Aktive Reservierung aufheben. Verbrauchte Kosten kommen nicht zurück.':it.reserveOnUse?'Beim Einsetzen werden die Kosten reserviert. Nochmal klicken schaltet das aus.':'Kosten erst beim Einsetzen reservieren, nicht jetzt.'}" class="btn py-1 px-2 text-[11px] shrink-0 ${isReserved||it.reserveOnUse?'bg-amber-500/20 border-amber-400 text-amber-500 dark:text-amber-300 font-black':''}">${isReserved?`🔒 Reserviert (${esc(resTxt)})`:(it.reserveOnUse?'🔒 beim Einsatz':'🔒 Reservieren')}</button>
          <button type="button" data-action="toggle-fx-flag" data-kind="${kind}" data-id="${it.id}" data-flag="fxBurn" data-tip="Ausbrennen: Einsatzkosten kommen bei einer Pause nicht zurück, nur bei erholsamer Rast." class="btn py-1 px-2 text-[11px] shrink-0 ${it.fxBurn?'bg-rose-500/20 border-rose-400 text-rose-500 dark:text-rose-200 font-black':''}">${it.fxBurn?'🔥 Ausbrennen':'Ausbrennen'}</button>
          <div class="inline-flex items-center rounded-lg p-0.5 bg-[var(--surf2)] border bdr-line text-[11px] shrink-0" role="group" aria-label="Einsetzen-Button oder Passiv wählen">
            <button type="button" data-action="set-pw-hide-spend" data-kind="${kind}" data-id="${it.id}" data-val="0" aria-pressed="${!it.hideSpendBtn?'true':'false'}" data-tip="Aktiv: Zeigt den „⚡ Einsetzen“-Knopf für diese Karte an" class="px-2 py-0.5 rounded-md font-extrabold transition-colors cursor-pointer ${!it.hideSpendBtn?'btn-pri':'t-mut hover:text-[var(--txt)]'}">⚡ Einsetzen</button>
            <button type="button" data-action="set-pw-hide-spend" data-kind="${kind}" data-id="${it.id}" data-val="1" aria-pressed="${it.hideSpendBtn?'true':'false'}" data-tip="Passiv: Blendet den „⚡ Einsetzen“-Knopf aus (z. B. für passive Eigenschaften)" class="px-2 py-0.5 rounded-md font-extrabold transition-colors cursor-pointer ${it.hideSpendBtn?'bg-acc-soft text-acc font-black':'t-mut hover:text-[var(--txt)]'}">🚫 Passiv</button>
          </div>
        </div>
      </div>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs subcard p-2.5">
      <div class="md:col-span-4 space-y-1">
        <label class="font-bold t-mut block">Hauptaktionsarten</label>
        <div class="flex flex-wrap items-center gap-1.5">
          ${itemMainArts.map(a=>{const isRuhe=a.toLowerCase()==='ruheaktion';const tip=getPwTermTip(a);return `<span class="tag ${isRuhe?'!border-teal-400/60 !bg-teal-500/18 !text-teal-200':''} ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}><span>${isRuhe?'🏕️ ':''}${esc(a)}</span><button type="button" data-action="toggle-pw-main-art" data-kind="${kind}" data-id="${it.id}" data-val="${esc(a)}" aria-label="${esc(a)} entfernen" class="hover:text-rose-400 font-black ml-0.5">✕</button></span>`;}).join('')}
          <div class="pw-dd-wrap ${itemMainArts.length?'':'w-full'}">
            <button type="button" data-action="toggle-pw-dd" data-ddkey="${artDdKey}" aria-expanded="${artOpen}" class="inp py-1 px-2 text-xs font-bold flex items-center justify-between gap-1.5 cursor-pointer ${itemMainArts.length?'':'w-full'} ${artOpen?'bdr-acc':''}">
              <span>+ Hauptaktionsart</span>
              <span class="text-[10px] t-mut shrink-0">${artOpen?'▴':'▾'}</span>
            </button>
            ${artOpen?`<div class="pw-dd-menu">
              ${DEF_MAIN_ARTS.map(a=>{const on=itemMainArts.includes(a);const isRuhe=a.toLowerCase()==='ruheaktion';return `<button type="button" class="pw-dd-item ${on?'on':''}" data-action="toggle-pw-main-art" data-kind="${kind}" data-id="${it.id}" data-val="${esc(a)}" data-tip="${esc(getPwTermTip(a))}"><span class="inline-flex items-center gap-1.5"><span>${on?'☑':'☐'}</span><span>${isRuhe?'🏕️ ':''}${esc(a)}</span></span></button>`;}).join('')}
            </div>`:''}
          </div>
        </div>
      </div>
      <div class="md:col-span-4 space-y-1">
        <label class="font-bold t-mut block">Aktionsunterarten</label>
        <div class="flex flex-wrap items-center gap-1.5">
          ${itemActionSubs.map(asub=>`<span class="tag cursor-help" data-tip="${esc(getPwTermTip(asub))}"><span>${esc(asub)}</span><button type="button" data-action="toggle-pw-asub" data-kind="${kind}" data-id="${it.id}" data-val="${esc(asub)}" class="hover:text-rose-400 font-black ml-0.5">✕</button></span>`).join('')}
          <div class="pw-dd-wrap ${itemActionSubs.length?'':'w-full'}">
            <button type="button" data-action="toggle-pw-dd" data-ddkey="${asubDdKey}" aria-expanded="${asubOpen}" class="inp py-1 px-2 text-xs font-bold flex items-center justify-between gap-1.5 cursor-pointer ${itemActionSubs.length?'':'w-full'} ${asubOpen?'bdr-acc':''}">
              <span>+ Aktionsunterart</span>
              <span class="text-[10px] t-mut shrink-0">${asubOpen?'▴':'▾'}</span>
            </button>
            ${asubOpen?`<div class="pw-dd-menu">
              ${DEF_ACTION_SUBS.map(asub=>{const on=itemActionSubs.includes(asub);return `<button type="button" class="pw-dd-item ${on?'on':''}" data-action="toggle-pw-asub" data-kind="${kind}" data-id="${it.id}" data-val="${esc(asub)}" data-tip="${esc(getPwTermTip(asub))}"><span class="inline-flex items-center gap-1.5"><span>${on?'☑':'☐'}</span><span>${esc(asub)}</span></span></button>`;}).join('')}
            </div>`:''}
          </div>
        </div>
      </div>
      <div class="md:col-span-4 space-y-1">
        <div class="flex items-center justify-between"><label class="font-bold t-mut">Tags</label><button type="button" data-action="open-list" data-ltype="pwTag" data-tip="Tag-Liste verwalten (hinzufügen / entfernen)" class="text-[11px]">⚙️</button></div>
        ${itemTags.length?`<div class="flex flex-wrap items-center gap-1.5 mb-1">${itemTags.map(tg=>{const tTip=getPwTermTip(tg);return `<span class="tag ${tTip?'cursor-help':''}" ${tTip?`data-tip="${esc(tTip)}"`:''}><span>${esc(tg)}</span><button type="button" data-action="rm-pw-tag" data-kind="${kind}" data-id="${it.id}" data-val="${esc(tg)}" class="hover:text-rose-400 font-black ml-0.5">✕</button></span>`;}).join('')}</div>`:''}
        <div class="flex flex-wrap items-center gap-1">
          <select data-add-pw-tag="${kind}:${it.id}" class="inp py-1 px-2 text-xs font-semibold min-w-[115px] max-w-full flex-1">
            <option value="">+ Tag wählen…</option>
            ${availPwTags.map(tg=>`<option value="${esc(tg)}">${esc(tg)}</option>`).join('')}
          </select>
          <input data-new-pw-tag-inp="${kind}:${it.id}" type="text" placeholder="Eigenes Tag…" class="inp py-1 px-2 text-xs flex-1 min-w-[105px]"/>
          <button type="button" data-action="add-custom-pw-tag" data-kind="${kind}" data-id="${it.id}" data-tip="Eigenes Tag erstellen und hinzufügen" class="btn btn-ok py-1 px-2 text-xs shrink-0">+</button>
        </div>
      </div>
    </div>
    <div class="space-y-2.5 text-xs">
      <div class="rtf-wrap"><div class="flex flex-wrap items-center justify-between gap-1.5 mb-1"><label class="font-bold t-mut">Beschreibung</label>${renderRtfToolbarHtml(true)}</div><div contenteditable="true" id="desc_${it.id}" data-pwf="${kind}:${it.id}:desc" data-boxh="${kind}:${it.id}:desc" ${hD} data-ph="Kursiver Beschreibungstext..." class="inp w-full autogrow italic rtf-box">${toRtfHtml(it.desc)}</div></div>
      <div class="rtf-wrap min-w-0">
        <div class="space-y-1.5 mb-1.5 min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div class="flex flex-wrap items-center gap-2 min-w-0">
              <label class="font-bold t-mut cursor-help" data-tip="Freitext &amp; Baukasten: Erkennt Werte wie [+5 LP-Max], Vor-/Nachteile samt Einsatzgebiet sowie dynamische Formeln wie {{WA/2}} (in Beschreibung, Effekte oder Zusatzinfos).">Effekte</label>
              ${renderRtfToolbarHtml(true)}
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 lg:inline-flex lg:flex-wrap rounded-lg p-0.5 bg-black/25 border bdr-line text-[11px] gap-0.5 w-full lg:w-auto lg:shrink-0 min-w-0 max-w-full" role="group" aria-label="Baukasten-Modus">
              <button type="button" data-action="set-pw-bld-mode" data-kind="${kind}" data-id="${it.id}" data-mode="stat" data-tip="Werte-Baukasten (Attribute, Sekundärwerte, Status)" class="px-1.5 md:px-2 py-1 md:py-0.5 rounded font-extrabold transition-colors whitespace-nowrap truncate text-center ${!isSkBld&&!isDynBld&&!isSitBld&&!isArmorBld&&!isDmgBld&&!isRegenBld?'bg-acc-soft text-acc':'t-mut hover:text-acc'}">Werte</button>
              <button type="button" data-action="set-pw-bld-mode" data-kind="${kind}" data-id="${it.id}" data-mode="skill" data-tip="Vor- oder Nachteile auf eine konkrete Fertigkeit aus Tab 2 bauen" class="px-1.5 md:px-2 py-1 md:py-0.5 rounded font-extrabold transition-colors whitespace-nowrap truncate text-center ${isSkBld?'bg-acc-soft text-acc':'t-mut hover:text-acc'}"><span class="md:hidden">Fert. V/N</span><span class="hidden md:inline">Fertigkeit V/N</span></button>
              <button type="button" data-action="set-pw-bld-mode" data-kind="${kind}" data-id="${it.id}" data-mode="sit" data-tip="Situativen Vor- oder Nachteil als auswählbare Checkbox im Würfelassistenten bauen (aktiv solange „Auf Bogen aktiv“ eingeschaltet ist)" class="px-1.5 md:px-2 py-1 md:py-0.5 rounded font-extrabold transition-colors whitespace-nowrap truncate text-center ${isSitBld?'bg-acc-soft text-acc':'t-mut hover:text-acc'}">☑️ Situativ</button>
              <button type="button" data-action="set-pw-bld-mode" data-kind="${kind}" data-id="${it.id}" data-mode="armor" data-tip="Rüstungs-Baustein für gRP (generelle Rüstungspunkte, überall oder pro Körperteil) oder mRP (mentale Rüstungspunkte für den ganzen Geist)" class="px-1.5 md:px-2 py-1 md:py-0.5 rounded font-extrabold transition-colors whitespace-nowrap truncate text-center ${isArmorBld?'bg-acc-soft text-acc':'t-mut hover:text-acc'}">🛡️ Rüstung</button>
              <button type="button" data-action="set-pw-bld-mode" data-kind="${kind}" data-id="${it.id}" data-mode="dmg" data-tip="Schadensbonus-Baustein für verursachten physischen (Alle, Nahkampf oder Fernkampf) oder mentalen Schaden – optional eingeschränkt auf bestimmte Schadensarten" class="px-1.5 md:px-2 py-1 md:py-0.5 rounded font-extrabold transition-colors whitespace-nowrap truncate text-center ${isDmgBld?'bg-acc-soft text-acc':'t-mut hover:text-acc'}">💥 Schaden</button>
              <button type="button" data-action="set-pw-bld-mode" data-kind="${kind}" data-id="${it.id}" data-mode="regen" data-tip="Regenerations-Baustein für LP- und/oder mLP-Regeneration (+/− Wert, × Faktor wie ×2 / ×0,5 oder = Festwert)" class="px-1.5 md:px-2 py-1 md:py-0.5 rounded font-extrabold transition-colors whitespace-nowrap truncate text-center ${isRegenBld?'bg-acc-soft text-acc':'t-mut hover:text-acc'}">♻️ Regen.</button>
              <button type="button" data-action="set-pw-bld-mode" data-kind="${kind}" data-id="${it.id}" data-mode="dyn" data-tip="Dynamischer Wert ({{WA/2}} etc.) für Beschreibung, Effekte oder Zusatzinfos – wird live aus den Charakterwerten berechnet" class="px-1.5 md:px-2 py-1 md:py-0.5 rounded font-extrabold transition-colors whitespace-nowrap truncate text-center ${isDynBld?'bg-acc-soft text-acc':'t-mut hover:text-acc'}">🧮 Dyn. Wert</button>
            </div>
          </div>
          <div class="w-full min-w-0 max-w-full p-2 rounded-lg bg-[var(--surf2)]/65 border bdr-line space-y-1.5">
            ${isDynBld?`<div class="grid grid-cols-2 md:flex md:flex-wrap md:items-center gap-1.5 min-w-0">
              <select data-pw-sel="${kind}:${it.id}:bldDynVar" data-tip="Bezugswert wählen (Attribut, Sekundärwert oder eigene Ressource)" class="inp w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:max-w-[150px]">${dynGroups.map(([gl,arr])=>`<optgroup label="${esc(gl)}">${arr.map(v=>`<option value="${esc(v)}" ${dynSpec.varName===v?'selected':''}>${esc(v)}</option>`).join('')}</optgroup>`).join('')}${!dynGroups.some(([,arr])=>arr.includes(dynSpec.varName))?`<option value="${esc(dynSpec.varName)}" selected>${esc(dynSpec.varName)}</option>`:''}</select>
              <select data-pw-dyn-preset="${kind}:${it.id}" data-tip="Schnell-Faktor oder Operation wählen (kann rechts daneben frei bearbeitet werden)" class="inp w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:max-w-[125px]">${DYN_FACTOR_PRESETS.map(p=>`<option value="${esc(p.v)}" ${dynPresetVal===p.v?'selected':''}>${esc(p.l)}</option>`).join('')}<option value="__custom__" ${dynPresetVal==='__custom__'?'selected':''}>Eigene…</option></select>
              <input data-pwf="${kind}:${it.id}:bldDynFactor" type="text" value="${esc(dynSpec.factor)}" placeholder="z.B. /2, *1.5, /4+2" data-tip="Faktor oder Teilformel frei eintippen (z. B. /2, *1.5, x2, /4+2, -5 oder leer für ×1)" class="inp w-full md:w-28 py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold tabular min-w-0 max-w-full"/>
              <select data-pw-sel="${kind}:${it.id}:bldDynRound" data-tip="Optionale Rundung (exakt, abrunden, aufrunden, runden)" class="inp w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:max-w-[125px]">${DYN_ROUND_OPTS.map(r=>`<option value="${esc(r.v)}" ${dynSpec.round===r.v?'selected':''}>${esc(r.l)}</option>`).join('')}</select>
              <select data-pw-sel="${kind}:${it.id}:bldDynTarget" data-tip="Zielfeld beim Einfügen, falls kein Textfeld dieser Karte fokussiert ist (sonst wird exakt an deiner Cursorposition eingefügt)" class="inp col-span-2 md:col-span-1 w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:max-w-[135px]">${DYN_TARGET_OPTS.map(t=>`<option value="${esc(t.v)}" ${dynTargetVal===t.v?'selected':''}>→ ${esc(t.l)}</option>`).join('')}</select>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              <button type="button" id="insTok_${it.id}" data-action="ins-token" data-kind="${kind}" data-id="${it.id}" data-bld-mode="dyn" ${bldToken?'':'disabled'} data-tip="${esc(dynSpec.evalRes.ok?`Rechnung: ${dynSpec.evalRes.breakdown}\nFügt ${dynSpec.token} an der letzten Cursor-Position (Beschreibung/Effekte/Zusatzinfos) oder im gewählten Zielfeld ein.\nBeispiel: „Die Reichweite beträgt ${dynSpec.token} Meter.“`:`Ungültige Formel: ${dynSpec.expr}\nFehler: ${dynSpec.evalRes.error||'Syntaxfehler'}`).replace(/\n/g,'&#10;')}" class="btn btn-ok py-1 md:py-0.5 px-2.5 text-xs md:text-[11px] font-extrabold tabular shrink-0 max-w-full truncate">${dynSpec.evalRes.ok?`+ ${esc(dynSpec.token)} (= ${esc(dynSpec.evalRes.formatted)})`:`⚠ ${esc(dynSpec.evalRes.error||'Ungültige Formel')}`}</button>
              <span id="chip_${it.id}" draggable="${bldToken?'true':'false'}" data-drag-tok="${esc(bldToken)}" data-pw-kind="${kind}" data-pw-id="${it.id}" data-tip="${esc(dynSpec.evalRes.ok?`Formel: ${dynSpec.expr}\nRechnung: ${dynSpec.evalRes.breakdown}\nIn Beschreibung, Effekte oder Zusatzinfos ziehen oder Einfüge-Button klicken.`:`Ungültige Formel: ${dynSpec.expr}\nFehler: ${dynSpec.evalRes.error||'Syntaxfehler'}`).replace(/\n/g,'&#10;')}" class="tag select-none tabular min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap ${bldToken?'cursor-grab':'opacity-60 cursor-not-allowed'}">${dynSpec.evalRes.ok?`⠿ ${esc(dynSpec.token)} (= ${esc(dynSpec.evalRes.formatted)})`:`⚠ ${esc(dynSpec.evalRes.error||'Ungültige Formel')}`}</span>
              <span class="t-mut text-[11px] leading-snug basis-full cursor-help" data-tip="Du kannst {{...}}-Formeln jederzeit auch direkt per Hand eintippen – z. B. {{WA/2}}, {{floor(LP-Max/4)+1}} oder {{max(ST,GW)}}.">💡 Beispiel: „Die Reichweite beträgt <code class="text-acc font-bold">{{WA/2}}</code> Meter.“ → wird automatisch live berechnet.</span>
            </div>`:isDmgBld?`<div class="grid grid-cols-[minmax(3.75rem,4.5rem)_minmax(0,1fr)] md:flex md:flex-wrap md:items-center gap-1.5 min-w-0">
              <input data-pwf="${kind}:${it.id}:bldDmgAmt" type="text" value="${esc(it.bldDmgAmt||'+1')}" placeholder="+1" data-tip="Schadensbonus (z. B. +1, +2, +3 oder −1)" class="inp w-full md:w-14 text-center py-1 md:py-0.5 px-1.5 md:px-1 text-xs font-black tabular min-w-0 md:shrink-0"/>
              <select data-pw-sel="${kind}:${it.id}:bldDmgPool" data-tip="Physischer (LP) oder mentaler (mLP) verursachter Schaden" class="inp w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:shrink-0">
                <option value="phys" ${dmgPool==='phys'?'selected':''}>⚔️ Physischer Schaden (LP)</option>
                <option value="ment" ${dmgPool==='ment'?'selected':''}>🧠 Mentaler Schaden (mLP)</option>
              </select>
              ${dmgPool==='phys'?`<select data-pw-sel="${kind}:${it.id}:bldDmgSub" data-tip="Gilt für alle physischen Angriffe oder nur Nahkampf bzw. Fernkampf" class="inp col-span-2 md:col-span-1 w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:shrink-0">
                <option value="all" ${dmgSub==='all'?'selected':''}>⚔️🏹 Nah- &amp; Fernkampf</option>
                <option value="melee" ${dmgSub==='melee'?'selected':''}>⚔️ Nur Nahkampf</option>
                <option value="ranged" ${dmgSub==='ranged'?'selected':''}>🏹 Nur Fernkampf</option>
              </select>`:''}
              <div class="col-span-2 md:col-span-1 inline-flex rounded-lg p-0.5 bg-black/25 border bdr-line text-[11px] shrink-0" role="group" aria-label="Schadensarten-Filter">
                <button type="button" data-action="pw-bld-dmg-scope" data-kind="${kind}" data-id="${it.id}" data-all="1" class="px-2 py-0.5 rounded font-extrabold transition-colors ${dmgAllTypes?'bg-orange-500/30 text-orange-200':'t-mut hover:text-white'}">💥 Alle Arten</button>
                <button type="button" data-action="pw-bld-dmg-scope" data-kind="${kind}" data-id="${it.id}" data-all="0" class="px-2 py-0.5 rounded font-extrabold transition-colors ${!dmgAllTypes?'bg-orange-500/30 text-orange-200':'t-mut hover:text-white'}">🎯 Bestimmte Arten</button>
              </div>
            </div>
            ${!dmgAllTypes?`<div class="flex flex-wrap items-center gap-1 pt-0.5 min-w-0">
              <span class="text-[10px] font-extrabold t-mut uppercase mr-1">Schadensarten:</span>
              ${availDmgTypes.map(dt=>{
                const on=dmgSelTypes.some(x=>String(x||'').toLowerCase()===dt.toLowerCase());
                return `<button type="button" data-action="pw-bld-dmg-type" data-kind="${kind}" data-id="${it.id}" data-dtype="${esc(dt)}" class="btn py-0.5 px-2 text-[11px] font-bold ${on?'border-orange-400/75 bg-orange-500/25 text-orange-100':'opacity-75 hover:opacity-100'}">${on?'☑':'☐'} ${esc(dt)}</button>`;
              }).join('')}
            </div>`:''}
            <div class="flex items-center gap-1.5 min-w-0 overflow-hidden">
              <button type="button" id="insTok_${it.id}" data-action="ins-token" data-kind="${kind}" data-id="${it.id}" data-bld-mode="dmg" ${bldToken?'':'disabled'} class="btn btn-ok py-1 md:py-0.5 px-2.5 text-xs md:text-[11px] shrink-0">+ Baustein</button>
              <span id="chip_${it.id}" draggable="${bldToken?'true':'false'}" data-drag-tok="${esc(bldToken)}" data-pw-kind="${kind}" data-pw-id="${it.id}" data-tip="${esc(bldToken?`${bldToken}\nIns Effektfeld ziehen oder „+ Baustein“ klicken (wirkt automatisch beim verursachten Schaden im Kampfsystem)`:(!dmgAllTypes&&!dmgSelTypes.length?'Mindestens eine Schadensart auswählen':'Gültigen Wert ≠ 0 eingeben')).replace(/\n/g,'&#10;')}" class="tag select-none tabular min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap ${bldToken?'cursor-grab':'opacity-60 cursor-not-allowed'}">${bldToken?`⠿ ${esc(bldToken)}`:(!dmgAllTypes&&!dmgSelTypes.length?'⚠ Mindestens eine Schadensart wählen':'⚠ Gültigen Wert ≠ 0 eingeben')}</span>
            </div>`:isRegenBld?`<div class="grid grid-cols-[minmax(4.25rem,5rem)_minmax(0,1fr)] md:flex md:flex-wrap md:items-center gap-1.5 min-w-0">
              <input data-pwf="${kind}:${it.id}:bldRegenVal" type="text" value="${esc(regenVal)}" placeholder="${regenOp==='mult'?'2':regenOp==='set'?'0':'+1'}" data-tip="${regenOp==='mult'?'Multiplikator (z. B. 2 für doppelt, 0,5 für halbiert)':regenOp==='set'?'Festwert für die Regeneration (0 = keine Regeneration)':'Änderungswert (z. B. +2 oder −1)'}" class="inp w-full md:w-16 text-center py-1 md:py-0.5 px-1.5 md:px-1 text-xs font-black tabular min-w-0 md:shrink-0"/>
              <select data-pw-sel="${kind}:${it.id}:bldRegenOp" data-tip="Art der Regenerations-Manipulation wählen" class="inp w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:shrink-0">
                <option value="add" ${regenOp==='add'?'selected':''}>+/− Wert ändern</option>
                <option value="mult" ${regenOp==='mult'?'selected':''}>× Faktor (z. B. ×2 / ×0,5)</option>
                <option value="set" ${regenOp==='set'?'selected':''}>= Festwert (0 = blockiert)</option>
              </select>
              <select data-pw-sel="${kind}:${it.id}:bldRegenPool" data-tip="Welche Regenerationsrate soll manipuliert werden?" class="inp col-span-2 md:col-span-1 w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:shrink-0">
                <option value="lp" ${regenPool==='lp'?'selected':''}>❤️ LP-Regeneration</option>
                <option value="mlp" ${regenPool==='mlp'?'selected':''}>🧠 mLP-Regeneration</option>
                <option value="both" ${regenPool==='both'?'selected':''}>✨ Regeneration (LP &amp; mLP)</option>
              </select>
            </div>
            <div class="flex items-center gap-1.5 min-w-0 overflow-hidden">
              <button type="button" id="insTok_${it.id}" data-action="ins-token" data-kind="${kind}" data-id="${it.id}" data-bld-mode="regen" ${bldToken?'':'disabled'} class="btn btn-ok py-1 md:py-0.5 px-2.5 text-xs md:text-[11px] shrink-0">+ Baustein</button>
              <span id="chip_${it.id}" draggable="${bldToken?'true':'false'}" data-drag-tok="${esc(bldToken)}" data-pw-kind="${kind}" data-pw-id="${it.id}" data-tip="${esc(bldToken?`${bldToken}\nIns Effektfeld ziehen oder „+ Baustein“ klicken (manipuliert die Regenerationsrate live)`:'Bitte einen gültigen Wert eingeben').replace(/\n/g,'&#10;')}" class="tag select-none tabular min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap ${bldToken?'cursor-grab':'opacity-60 cursor-not-allowed'}">${bldToken?`⠿ ${esc(bldToken)}`:'⚠ Gültigen Wert eingeben'}</span>
            </div>`:isArmorBld?`<div class="grid grid-cols-[minmax(3.75rem,4.5rem)_minmax(0,1fr)] md:flex md:flex-wrap md:items-center gap-1.5 min-w-0">
              <input data-pwf="${kind}:${it.id}:bldArmorAmt" type="text" value="${esc(it.bldArmorAmt||'+1')}" placeholder="+1" data-tip="Rüstungswert (z. B. +1, +2, +3 oder −1)" class="inp w-full md:w-14 text-center py-1 md:py-0.5 px-1.5 md:px-1 text-xs font-black tabular min-w-0 md:shrink-0"/>
              <select data-pw-sel="${kind}:${it.id}:bldArmorKind" data-tip="gRP (generelle Rüstungspunkte für den Körper) oder mRP (mentale Rüstungspunkte für den gesamten Geist)" class="inp w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:shrink-0">
                <option value="grp" ${armorKind==='grp'?'selected':''}>🛡️ gRP (Körper / LP)</option>
                <option value="gmrp" ${armorKind==='gmrp'?'selected':''}>🧠 mRP (Geist / mLP)</option>
              </select>
              ${armorKind==='grp'?`<div class="col-span-2 md:col-span-1 inline-flex rounded-lg p-0.5 bg-black/25 border bdr-line text-[11px] shrink-0" role="group" aria-label="gRP-Geltungsbereich">
                <button type="button" data-action="pw-bld-armor-scope" data-kind="${kind}" data-id="${it.id}" data-all="1" class="px-2 py-0.5 rounded font-extrabold transition-colors ${armorAll?'bg-emerald-500/30 text-emerald-200':'t-mut hover:text-white'}">🛡️ Überall</button>
                <button type="button" data-action="pw-bld-armor-scope" data-kind="${kind}" data-id="${it.id}" data-all="0" class="px-2 py-0.5 rounded font-extrabold transition-colors ${!armorAll?'bg-emerald-500/30 text-emerald-200':'t-mut hover:text-white'}">🎯 Bestimmte Körperteile</button>
              </div>`:`<span class="col-span-2 md:col-span-1 text-[11px] font-bold text-indigo-300/90">🧠 Gilt immer für den gesamten Geist (nur gegen mLP-Schaden)</span>`}
            </div>
            ${armorKind==='grp'&&!armorAll?`<div class="flex flex-wrap items-center gap-1 pt-0.5 min-w-0">
              <span class="text-[10px] font-extrabold t-mut uppercase mr-1">Körperteile:</span>
              ${hzNames.map(zn=>{
                const on=armorSelZones.some(z=>z.toLowerCase()===zn.toLowerCase());
                return `<button type="button" data-action="pw-bld-armor-zone" data-kind="${kind}" data-id="${it.id}" data-zone="${esc(zn)}" class="btn py-0.5 px-2 text-[11px] font-bold ${on?'border-emerald-400/75 bg-emerald-500/25 text-emerald-100':'opacity-75 hover:opacity-100'}">${on?'☑':'☐'} ${esc(zn)}</button>`;
              }).join('')}
            </div>`:''}
            <div class="flex items-center gap-1.5 min-w-0 overflow-hidden">
              <button type="button" id="insTok_${it.id}" data-action="ins-token" data-kind="${kind}" data-id="${it.id}" data-bld-mode="armor" ${bldToken?'':'disabled'} class="btn btn-ok py-1 md:py-0.5 px-2.5 text-xs md:text-[11px] shrink-0">+ Baustein</button>
              <span id="chip_${it.id}" draggable="${bldToken?'true':'false'}" data-drag-tok="${esc(bldToken)}" data-pw-kind="${kind}" data-pw-id="${it.id}" data-tip="${esc(bldToken?`${bldToken}\nIns Effektfeld ziehen oder „+ Baustein“ klicken`:(armorKind==='grp'&&!armorAll&&!armorSelZones.length?'Mindestens ein Körperteil auswählen':'Gültigen Wert ≠ 0 eingeben')).replace(/\n/g,'&#10;')}" class="tag select-none tabular min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap ${bldToken?'cursor-grab':'opacity-60 cursor-not-allowed'}">${bldToken?`⠿ ${esc(bldToken)}`:(armorKind==='grp'&&!armorAll&&!armorSelZones.length?'⚠ Mindestens ein Körperteil wählen':'⚠ Gültigen Wert ≠ 0 eingeben')}</span>
            </div>`:isSitBld?`<div class="grid grid-cols-[minmax(3.75rem,4.5rem)_minmax(0,1fr)] md:flex md:flex-wrap md:items-center gap-1.5 min-w-0">
              <input data-pw-sitcnt="${kind}:${it.id}" type="text" inputmode="numeric" value="${esc(it.bldSitCnt||'1')}" placeholder="1" data-tip="Anzahl Vorteile/Nachteile (nur ganze Zahlen ≥ 1)" class="inp w-full md:w-12 text-center py-1 md:py-0.5 px-1.5 md:px-1 text-xs font-black tabular min-w-0 md:shrink-0"/>
              <select data-pw-sel="${kind}:${it.id}:bldSitKind" data-tip="Situativer Vorteil oder Nachteil" class="inp w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:shrink-0"><option value="adv" ${it.bldSitKind!=='dis'?'selected':''}>Vorteil(e)</option><option value="dis" ${it.bldSitKind==='dis'?'selected':''}>Nachteil(e)</option></select>
              <input data-pwf="${kind}:${it.id}:bldSitLabel" type="text" value="${esc(it.bldSitLabel||'')}" placeholder="Bedingung, z.B. Im Schatten…" data-tip="Name der auswählbaren Checkbox im Würfelassistenten" class="inp col-span-2 md:col-span-1 w-full md:flex-1 md:min-w-[170px] md:max-w-[280px] py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-semibold min-w-0 max-w-full"/>
              <select data-pw-sel="${kind}:${it.id}:bldSitScope" data-tip="Bei welchen Proben soll diese Checkbox im Würfelassistenten auftauchen?" class="inp col-span-2 md:col-span-1 w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:max-w-[190px] md:shrink-0">
                <optgroup label="Allgemein &amp; Kampf">${Object.entries(SIT_SCOPE_LABELS).map(([k,l])=>`<option value="${esc(k)}" ${selSitScope===k?'selected':''}>${esc(l)}</option>`).join('')}</optgroup>
                <optgroup label="Attribute">${ATTRS.map(a=>`<option value="attr:${a.k}" ${selSitScope==='attr:'+a.k?'selected':''}>${esc(a.k)} (${esc(a.n)})</option>`).join('')}</optgroup>
                ${sortedSkills.length?`<optgroup label="Fertigkeiten">${sortedSkills.map(sk=>`<option value="skill:${esc(sk.id)}" ${selSitScope==='skill:'+sk.id?'selected':''}>${esc(String(sk.name).trim())}</option>`).join('')}</optgroup>`:''}
              </select>
            </div>
            <div class="flex items-center gap-1.5 min-w-0 overflow-hidden">
              <button type="button" id="insTok_${it.id}" data-action="ins-token" data-kind="${kind}" data-id="${it.id}" data-bld-mode="sit" ${bldToken?'':'disabled'} class="btn btn-ok py-1 md:py-0.5 px-2.5 text-xs md:text-[11px] shrink-0">+ Baustein</button>
              <span id="chip_${it.id}" draggable="${bldToken?'true':'false'}" data-drag-tok="${esc(bldToken)}" data-pw-kind="${kind}" data-pw-id="${it.id}" data-tip="${esc(bldToken?`${bldToken}\nIns Effektfeld ziehen oder „+ Baustein“ klicken (erscheint als Checkbox im Würfelassistenten, solange „Auf Bogen aktiv“ an ist)`:'Bitte zuerst eine kurze Bedingung eingeben (z. B. Im Schatten)').replace(/\n/g,'&#10;')}" class="tag select-none tabular min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap ${bldToken?'cursor-grab':'opacity-60 cursor-not-allowed'}">${bldToken?`⠿ ${esc(bldToken)}`:'⚠ Bedingung / Name eingeben'}</span>
            </div>`:`<div class="grid grid-cols-[minmax(4.25rem,5rem)_minmax(0,1fr)] md:flex md:flex-wrap md:items-center gap-1.5 min-w-0">${isSkBld?`<input data-pw-skcnt="${kind}:${it.id}" type="text" inputmode="numeric" value="${esc(it.bldSkCnt||'1')}" placeholder="1" data-tip="Anzahl Vorteile/Nachteile (nur ganze Zahlen ≥ 1)" class="inp w-full md:w-12 text-center py-1 md:py-0.5 px-1.5 md:px-1 text-xs font-black tabular min-w-0 md:shrink-0"/><select data-pw-sel="${kind}:${it.id}:bldSkKind" data-tip="Vorteil(e) oder Nachteil(e) wählen" class="inp w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:shrink-0"><option value="adv" ${it.bldSkKind!=='dis'?'selected':''}>Vorteil(e)</option><option value="dis" ${it.bldSkKind==='dis'?'selected':''}>Nachteil(e)</option></select><select data-pw-sel="${kind}:${it.id}:bldSkId" data-tip="Fertigkeit oder Attribut wählen" class="inp col-span-2 w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:max-w-[240px]">${ATTRS.map(a=>`<option value="attr:${a.k}" ${selSkId==='attr:'+a.k?'selected':''}>${esc(a.k)} (${esc(a.n)})</option>`).join('')}${sortedSkills.map(sk=>`<option value="${esc(sk.id)}" ${selSkId===sk.id?'selected':''}>${esc(String(sk.name).trim())}</option>`).join('')}</select>`:`<input data-pwf="${kind}:${it.id}:bldAmt" type="text" value="${esc(it.bldAmt||'+1')}" class="inp w-full md:w-12 text-center py-1 md:py-0.5 px-1.5 md:px-1 text-xs font-black tabular min-w-0 md:shrink-0"/><select data-pw-sel="${kind}:${it.id}:bldStat" class="inp w-full md:w-auto py-1 md:py-0.5 px-2 md:px-1.5 text-xs font-bold min-w-0 max-w-full md:max-w-[220px]">${statGroups.map(([gl,arr])=>`<optgroup label="${esc(gl)}">${arr.map(st=>`<option value="${esc(st)}" ${it.bldStat===st?'selected':''}>${esc(st)}</option>`).join('')}</optgroup>`).join('')}</select>`}</div>
            <div class="flex items-center gap-1.5 min-w-0 overflow-hidden">
              <button type="button" id="insTok_${it.id}" data-action="ins-token" data-kind="${kind}" data-id="${it.id}" data-bld-mode="${isSkBld?'skill':'stat'}" ${bldToken?'':'disabled'} class="btn btn-ok py-1 md:py-0.5 px-2.5 text-xs md:text-[11px] shrink-0">+ Baustein</button>
              ${!isSkBld?`<button type="button" data-action="open-list" data-ltype="customStats" data-tip="Eigene Baukasten-Variablen verwalten" class="btn py-1 md:py-0.5 px-2 md:px-1.5 text-xs md:text-[11px] shrink-0">⚙️</button>`:''}
              <span id="chip_${it.id}" draggable="${bldToken?'true':'false'}" data-drag-tok="${esc(bldToken)}" data-pw-kind="${kind}" data-pw-id="${it.id}" data-tip="${esc(bldToken?`${bldToken}\nIns Effektfeld ziehen oder „+ Baustein“ klicken`:'Erst mindestens eine Fertigkeit in Tab 2 anlegen').replace(/\n/g,'&#10;')}" class="tag select-none tabular min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap ${bldToken?'cursor-grab':'opacity-60 cursor-not-allowed'}">${bldToken?`⠿ ${esc(bldToken)}`:'⚠ Erst Fertigkeit in Tab 2 anlegen'}</span>
            </div>`}
          </div>
        </div>
        <div contenteditable="true" id="eff_${it.id}" data-pwf="${kind}:${it.id}:effects" data-boxh="${kind}:${it.id}:effects" ${hE} data-ph="z.B. Erhöht dauerhaft deine Lebenskraft um [+5 LP-Max]..." class="inp w-full autogrow rtf-box">${toRtfHtml(it.effects)}</div>
        <div id="tokBar_${it.id}" class="flex flex-wrap items-center justify-between gap-2 mt-1.5">${buildTokBarInnerHtml(kind,it)}</div>
        ${(()=>{const prDef=UI.statusIniPromptKey&&stToksInCard.some(t=>t.statusKey===UI.statusIniPromptKey)?STATUS_DEFS.find(d=>d.k===UI.statusIniPromptKey):null;if(!prDef)return '';const pv=getStatusEffValues(prDef.k);return `<div class="mt-2 p-2.5 rounded-lg border border-amber-400/70 bg-amber-500/15 flex flex-wrap items-center justify-between gap-2 text-xs"><span class="font-extrabold text-amber-300">⚡ ${esc(prDef.name)} aktiviert: Initiative +${10*pv.stacks} oder −${10*pv.stacks} wählen?</span><div class="flex items-center gap-1.5"><button type="button" data-action="confirm-status-inidir" data-key="${prDef.k}" data-dir="1" class="btn py-0.5 px-2.5 text-xs font-black ${pv.iniDir>0?'bg-amber-500 text-slate-950 border-amber-400':'border-amber-400/50 text-amber-200'}">⚡ +${10*pv.stacks} Initiative</button><button type="button" data-action="confirm-status-inidir" data-key="${prDef.k}" data-dir="-1" class="btn py-0.5 px-2.5 text-xs font-black ${pv.iniDir<0?'bg-amber-500 text-slate-950 border-amber-400':'border-amber-400/50 text-amber-200'}">⚡ −${10*pv.stacks} Initiative</button></div></div>`;})()}
      </div>
      <div class="rtf-wrap"><div class="flex flex-wrap items-center justify-between gap-1.5 mb-1"><label class="font-bold t-mut">Zusätzliche Regeln &amp; Infos</label>${renderRtfToolbarHtml(true)}</div><div contenteditable="true" id="rules_${it.id}" data-pwf="${kind}:${it.id}:rules" data-boxh="${kind}:${it.id}:rules" ${hR} data-ph="Reichweite, Dauer, Spezialregeln..." class="inp w-full autogrow rtf-box">${toRtfHtml(it.rules)}</div></div>
      ${(()=>{const dynPrevInner=buildDynPreviewBarInnerHtml(it,cardM);return `<div id="dynPrev_${it.id}" data-dyn-prev="${kind}:${it.id}" class="dyn-prev-bar${dynPrevInner?'':' hidden'}">${dynPrevInner}</div>`;})()}
    </div>
    ${!isAug?`<div class="subcard space-y-2"><div class="flex items-center justify-between text-xs"><span class="font-extrabold text-acc">🧩 Augment-Slots (${linked.length} / 3 ausgerüstet)</span>${gi.overLimit?`<span class="text-[11px] font-bold text-rose-400">⚠ Kollektiv ${gi.totalMsp} MsP in dieser Gruppe</span>`:''}</div>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-2">${[0,1,2].map(sIdx=>{
      const ag=linked[sIdx];
      if(ag) return `<div class="p-2 rounded-lg border bdr-acc/50 bg-acc-soft/10 flex items-center justify-between gap-1.5 text-xs"><div class="min-w-0"><span class="block text-[10px] font-black text-acc">SLOT ${sIdx+1} · AKTIV</span><span class="block font-extrabold truncate" ${ag.color?`style="color:${esc(ag.color)}"`:''}>${esc(ag.name||'Unbenanntes Augment')}</span></div><button type="button" data-action="unlink-aug" data-id="${ag.id}" data-tip="Verknüpfung lösen" class="btn py-0.5 px-2 text-[11px]">✕</button></div>`;
      return `<div class="p-2 rounded-lg border border-dashed bdr-line flex flex-col gap-1.5 text-xs"><div class="flex items-center justify-between"><span class="text-[10px] font-bold t-mut">SLOT ${sIdx+1} · FREI</span><button type="button" data-action="new-linked-aug" data-pid="${it.id}" class="text-[10px] font-extrabold text-acc hover:underline">+ Neu</button></div>${unlinked.length?`<select data-link-slot="${it.id}" class="inp py-0.5 px-1.5 text-[11px]"><option value="">Freies Augment linken…</option>${unlinked.map(u=>`<option value="${u.id}">${esc(u.name||'Unbenanntes Augment')}${u.isGeneric?' (Generisch)':''}</option>`).join('')}</select>`:`<span class="text-[10px] t-mut italic">Kein freies Augment offen</span>`}</div>`;
    }).join('')}</div></div>`:''}
  </div>`;

  return `<div data-fx-anchor="${kind}:${it.id}" ${isAug?`data-aug-card="${it.id}"`:""} class="card space-y-3 min-w-0 max-w-full ${isAug?'border-l-2 border-l-amber-400/70':''}${viaParentPower?' opacity-75 hover:opacity-100 transition-opacity':''}${offFormCardCls}" ${winStyle}>
    <div class="flex flex-col md:flex-row md:items-center gap-2 border-b bdr-line pb-2 min-w-0">${hdrLeft}<span class="hidden lg:inline-flex flex-wrap items-center justify-end gap-1 min-w-0">${tierBadgeHtml}${artBadgeHtml}${actionSubsBadgeHtml}${costPillHtml}</span>${hdrRight}</div>
    ${editTabsBarHtml}
    ${curEditTab==='roll'?renderPwActionRollEditor(kind,it,{M:cardM,sortedSkills}):(curEditTab==='fx'?renderPwFxEditor(kind,it):generalPanelHtml)}
  </div>`;
}

export function renderPwViewCard(kind,it,idx,listLen,opts={}){
  const isAug=kind==='augment', colStyle=it.color?`style="color:${esc(it.color)}"`:'', winStyle=cardColorStyle(it);
  const dispName=String(it.name||'').trim();
  const linkedParent=isAug&&it.parentPowerId?S.powers.find(p=>p.id===it.parentPowerId):null;
  const showParentBadge=Boolean(opts.showParentBadge&&linkedParent);
  const viaParentPower=Boolean(opts.viaParentPower&&isAug);
  const augSecObj=(isAug&&!linkedParent&&opts.showSecBadge&&it.sectionId)?S.powerSections.find(s=>s.id===it.sectionId):null;
  const parentBadgeHtml=showParentBadge?`<span data-tip="${esc(`Verknüpft mit Kraft „${linkedParent.name||'Unbenannte Kraft'}“ (Zuordnung bleibt beim Filtern unverändert)`)}" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-amber-400/60 bg-amber-500/20 text-amber-300 text-[10px] font-extrabold shrink-0 max-w-full sm:max-w-[220px] truncate">↳ ${esc(linkedParent.name||'Unbenannte Kraft')}</span>`:(augSecObj?`<span data-tip="${esc(`Freies Augment in Sektion „${augSecObj.name||'Sektion'}“`)}" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border bdr-acc bg-acc-soft text-acc text-[10px] font-extrabold shrink-0 max-w-full sm:max-w-[200px] truncate">📁 ${esc(augSecObj.name||'Sektion')}</span>`:'');
  const viaParentBadgeHtml=viaParentPower?`<span data-tip="Mitangezeigt, weil die übergeordnete Hauptkraft dem Filter entspricht (erfüllt den Filter selbst nicht direkt)" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-amber-500/35 bg-amber-500/10 text-amber-300/85 text-[10px] font-bold shrink-0">↳ gebunden</span>`:'';
  const M=opts.M||calcActiveMods();
  const pwRollMeta=it.actionRoll?.enabled?getPowerActionRollMeta(it,M,S):null;
  const stToksInCard=parseStatusTokens(it.effects), costSummary=formatPwUseCosts(it), hasUseCost=Boolean(costSummary), canSpendPw=!it.hideSpendBtn;
  const isRestAct=isRestActionItem(it), isPureRest=isPureRestActionItem(it), raInfo=isRestAct?ensureRestActions(S):null;
  const reservableCosts=getReservablePwCosts(it), isReserved=Boolean(it.reserved), activeResCosts=(isReserved&&Array.isArray(it.reservedCosts)&&it.reservedCosts.length)?it.reservedCosts:reservableCosts, resTxt=activeResCosts.map(rc=>`${rc.amt} ${getResLabel(rc.res)}`).join(' + ');
  const rollSlot=pwRollSlot(pwRollMeta, kind, it.id, esc(buildPwActionRollTooltip(it, pwRollMeta)));
  const restTipSfx=isPureRest?`\n🏕️ Ruheaktion-Budget: ${raInfo.remaining}/${raInfo.max} verfügbar${raInfo.remaining<=0?' (Klick erlaubt Override oder Pause/Rast)':''}`:(isRestAct?`\n🏕️ Auch als Ruheaktion nutzbar (Budget: ${raInfo.remaining}/${raInfo.max})`:'');
  const spendSlot=pwSpendSlot(canSpendPw, kind, it.id, hasUseCost?esc(costSummary):'Einsetzen', esc((hasUseCost?`Einsatzkosten (${costSummary}) abziehen`:'Effekte / Status aktivieren')+restTipSfx), Boolean(pwRollMeta||(isPureRest&&raInfo.remaining<=0)), isPureRest?'🏕️':'⚡');
  const reserveBtnHtml=(isReserved||reservableCosts.length>0)?`<button type="button" data-action="toggle-reserve-pw" data-kind="${kind}" data-id="${it.id}" data-tip="${isReserved?`Reserviert: ${esc(resTxt)}. Tippen hebt auf.`:`Reservieren: ${esc(resTxt)}`}" aria-label="${isReserved?'Reservierung aufheben':'Reservieren'}" class="btn h-9 w-9 p-0 text-xs ${isReserved?'bg-amber-500/25 border-amber-400 text-amber-300':''}">🔒</button>`:'';
  const editBtnHtml=`<button type="button" data-action="open-pw-quick-edit" data-kind="${kind}" data-id="${it.id}" data-tip="Diese Karte direkt bearbeiten" aria-label="${esc(dispName||(isAug?'Augment':'Kraft'))} bearbeiten" class="btn h-9 w-9 p-0 text-xs">✏️</button>`;
  const menuBtnHtml=`<button type="button" data-action="open-pw-card-menu" data-kind="${kind}" data-id="${it.id}" aria-haspopup="menu" aria-expanded="false" aria-label="Aktionen für ${esc(dispName||(isAug?'Augment':'Kraft'))}" data-tip="Farben, Zuordnung, Duplizieren, Export, Kosten &amp; Löschen" class="btn h-9 w-9 p-0 text-sm font-black">⋮</button>`;
  const pwAvailInForm=isPowerAvailableInActiveForm(it,S,isAug);
  const actFormObj=!pwAvailInForm?getActiveForm(S):null;
  const offFormBadgeHtml=!pwAvailInForm?`<span data-tip="${esc(`Diese ${isAug?'Augment-Karte':'Kraft'} ist in der aktiven Form „${actFormObj?.name||'Form'}“ nicht verfügbar (Effekte & Mods sind inaktiv).`)}" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-amber-400/60 bg-amber-500/15 text-amber-300 text-[10px] font-extrabold shrink-0">🚫 Nicht in ${esc(actFormObj?.name||'Form')}</span>`:'';
  const pwFormsBtnCompact=renderPowerFormsBadgeHtml(it,kind,{compact:true});
  const offFormCardCls=!pwAvailInForm?' opacity-65 border-dashed':'';
  const itemActionSubs=getOrderedActionSubs(it);
  const artBadgeHtml=getPwMainArts(it).map(a=>{const isRuhe=a.toLowerCase()==='ruheaktion';const tip=getPwTermTip(a);return `<span class="tag text-[10px] py-0.5 px-1.5 shrink-0 ${isRuhe?'!border-teal-400/60 !bg-teal-500/18 !text-teal-200':''} ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${isRuhe?'🏕️ ':''}${esc(a)}</span>`;}).join('');
  const actionSubsBadgeHtml=renderActionSubBadgesHtml(itemActionSubs,'shrink-0');
  const collapsedActionMetaHtml=it.collapsed&&(artBadgeHtml||actionSubsBadgeHtml)?`${artBadgeHtml}${actionSubsBadgeHtml}`:'';
  const headerRow=`<div class="flex flex-col md:flex-row md:items-center gap-1.5 md:gap-2 min-w-0">
    <div class="flex items-center gap-1.5 min-w-0 flex-1">
      <button type="button" data-action="toggle-pw-collapse" data-kind="${kind}" data-id="${it.id}" data-tip="${it.collapsed?'Ausklappen':'Einklappen (nur Kopfzeile anzeigen)'}" aria-label="${it.collapsed?'Ausklappen':'Einklappen'}" aria-expanded="${!it.collapsed}" class="btn w-9 h-9 p-0 text-xs font-black shrink-0">${it.collapsed?'▸':'▾'}</button>
      ${(isAug&&!linkedParent&&!isMobileLayout())?`<span draggable="true" data-drag-aug="${it.id}" data-tip="Ziehen zum Sortieren, in eine Sektion verschieben oder auf eine Kraft verknüpfen" class="w-9 h-9 rounded text-xs font-black bg-amber-500/15 text-amber-400 border border-amber-500/40 cursor-grab select-none shrink-0 inline-flex items-center justify-center">⠿</span>`:''}
      <button type="button" data-action="toggle-pw-collapse" data-kind="${kind}" data-id="${it.id}" class="flex-1 min-w-0 text-left flex flex-wrap items-center gap-x-1.5 gap-y-0.5 py-1 cursor-pointer">
        ${renderItemBadgeHtml(it,{compact:true})}
        <span class="font-extrabold text-sm sm:text-[15px] leading-tight truncate min-w-0 max-w-full ${dispName?'':'t-mut italic font-semibold'}" ${dispName?colStyle:''}>${dispName?esc(dispName):(isAug?'Unbenanntes Augment':'Unbenannte Kraft')}</span>
        ${collapsedActionMetaHtml}${parentBadgeHtml}${viaParentBadgeHtml}${offFormBadgeHtml}
      </button>
    </div>
    <div class="flex flex-wrap md:flex-nowrap items-center justify-end gap-1 min-w-0 w-full md:w-auto md:shrink-0 md:ml-auto">${it.collapsed&&pwFormsBtnCompact?pwFormsBtnCompact:''}${rollSlot}${spendSlot}${pwIconSlot(reserveBtnHtml)}${pwIconSlot(editBtnHtml)}${pwIconSlot(menuBtnHtml)}</div>
  </div>`;
  if(it.collapsed){
    return `<div ${isAug?`data-aug-card="${it.id}"`:''} class="card py-1.5 px-2.5 sm:px-3 min-w-0 max-w-full ${isAug?'border-amber-500/45':''}${viaParentPower?' opacity-75 hover:opacity-100 transition-opacity':''}${offFormCardCls}" ${winStyle}>${headerRow}</div>`;
  }
  const itemTags=Array.isArray(it.tags)?it.tags.filter(t=>String(t||'').trim()&&!isReservedPwTerm(t)):[];
  const tKey=getPwTierKey(it,isAug), tMeta=PW_TIERS[tKey]||PW_TIERS.marginal, tBadgeCls=PW_TIER_BADGE_CLS[tKey]||PW_TIER_BADGE_CLS.marginal;
  const metaPills=[`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-extrabold border ${tBadgeCls}" data-tip="${esc(tMeta.full)}">${esc(tMeta.l)}</span>`];
  getPwMainArts(it).forEach(a=>{const isRuhe=a.toLowerCase()==='ruheaktion';const tip=getPwTermTip(a);metaPills.push(`<span class="tag text-[10px] py-0.5 px-1.5 ${isRuhe?'!border-teal-400/60 !bg-teal-500/18 !text-teal-200':''} ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${isRuhe?'🏕️ ':''}${esc(a)}</span>`);});
  if(actionSubsBadgeHtml) metaPills.push(actionSubsBadgeHtml);
  itemTags.forEach(tg=>{const tip=getPwTermTip(tg);metaPills.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold border bdr-line bg-black/20 t-mut ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(tg)}</span>`);});
  const costBadgeHtml=hasUseCost?`<span class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-black border border-amber-400/60 bg-amber-500/15 text-amber-300 tabular shrink-0" data-tip="Einsatzkosten">⚡ ${esc(costSummary)}</span>`:'';
  const fxBadgeHtml=renderPwFxBadge(it);
  const hasMeta=metaPills.length>0||Boolean(costBadgeHtml)||Boolean(fxBadgeHtml)||Boolean(pwFormsBtnCompact);
  const metaRow=hasMeta?`<div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t bdr-line min-w-0"><div class="flex flex-wrap items-center gap-1 min-w-0">${metaPills.join('')}${fxBadgeHtml}${pwFormsBtnCompact}</div>${costBadgeHtml}</div>`:'';
  const actionRollViewStrip=pwRollMeta?renderPwActionRollViewStrip(kind,it,pwRollMeta):'';
  const hasDesc=Boolean(stripHtml(it.desc).trim());
  const hasEffects=Boolean(stripHtml(it.effects).trim());
  const hasRules=Boolean(stripHtml(it.rules).trim());
  const descRow=hasDesc?`<div data-pw-view-rtf="${kind}:${it.id}:desc" class="text-xs italic leading-snug t-mut rtf-box cursor-auto break-words pw-view-text">${renderDynamicRtfHtml(it.desc,M)}</div>`:'';
  let effectsRow='';
  if(hasEffects){
    const chips=getAllParsedEffectChips(it.effects);
    const modInactive=it.applyMods===false;
    const modBadgesHtml=(chips.length||modInactive)?`<div class="flex flex-wrap items-center gap-1 mt-1">${chips.map(tk=>{
      const isAdv=tk.chipType==='adv', isDis=tk.chipType==='dis', isSt=tk.chipType==='status', isSit=tk.chipType==='sit', isAr=tk.chipType==='armor';
      const cls=isSt?'!border-amber-400/60 !bg-amber-500/15 !text-amber-300':isAr?(tk.kind==='gmrp'?'!border-indigo-400/60 !bg-indigo-500/15 !text-indigo-200':'!border-emerald-400/60 !bg-emerald-500/15 !text-emerald-200'):isSit?(tk.kind==='dis'?'!border-fuchsia-400/60 !bg-fuchsia-500/15 !text-fuchsia-200':'!border-cyan-400/60 !bg-cyan-500/15 !text-cyan-200'):isDis?'!border-rose-500/45 !bg-rose-500/15 !text-rose-300':isAdv?'!border-sky-400/50 !bg-sky-500/15 !text-sky-300':'!border-emerald-500/40 !bg-emerald-500/10 !text-emerald-300';
      const arTip=isAr?(tk.kind==='gmrp'?`Mentale Rüstungspunkte: ${fmtSign(tk.val)} mRP (wirkt immer für den ganzen Geist gegen mLP-Schaden).`:`Generelle Rüstungspunkte: ${fmtSign(tk.val)} gRP (${tk.isAll?'alle Körperteile / Überall':`nur an: ${tk.zones.join(', ')}`}, wirkt nur gegen physischen LP-Schaden).`):'';
      const tip=isSt?`data-tip="${esc(`Statuseffekt-Baustein: Aktiviert „${tk.statusName}“ (${tk.stacks}× Stapel) beim Klick auf ⚡`)}"`:isAr?`data-tip="${esc(arTip)}"`:isSit?`data-tip="${esc(`Situative Checkbox im Würfelassistenten: „${tk.sitLabel}“ (${fmtSign(tk.val)} ${tk.kind==='dis'?'Nachteil(e)':'Vorteil(e)'} • ${tk.label||'Alle Proben'}). Aktiv solange „Auf Bogen aktiv“ eingeschaltet ist.`)}"`:(isAdv||isDis)?`data-tip="${esc(`Erkannter Proben-Effekt: ${fmtSign(tk.val)} ${isDis?'Nachteil(e)':'Vorteil(e)'} → ${tk.label}`)}"`:'';
      return `<span ${tip} class="tag text-[10px] py-0 px-1.5 ${cls} tabular ${modInactive&&!isSt?'opacity-45 line-through':''} ${tip?'cursor-help':''}">${esc(tk.raw)}</span>`;
    }).join('')}${modInactive?`<button type="button" data-action="toggle-apply-mods" data-kind="${kind}" data-id="${it.id}" data-tip="Mods dieser Karte sind derzeit deaktiviert (nicht auf Bogen/Würfelassistent angerechnet) – klicken zum Aktivieren" class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold border border-amber-400/60 bg-amber-500/15 text-amber-300 cursor-pointer">⏸️ Mods inaktiv</button>`:''}</div>`:'';
    const prDef=UI.statusIniPromptKey&&stToksInCard.some(t=>t.statusKey===UI.statusIniPromptKey)?STATUS_DEFS.find(d=>d.k===UI.statusIniPromptKey):null;
    const iniPromptHtml=prDef?(()=>{const pv=getStatusEffValues(prDef.k);return `<div class="mt-1.5 p-2 rounded-lg border border-amber-400/70 bg-amber-500/15 flex flex-wrap items-center justify-between gap-2 text-xs"><span class="font-extrabold text-amber-300">⚡ ${esc(prDef.name)} aktiviert: Initiative +${10*pv.stacks} oder −${10*pv.stacks} wählen?</span><div class="flex items-center gap-1.5"><button type="button" data-action="confirm-status-inidir" data-key="${prDef.k}" data-dir="1" class="btn py-0.5 px-2.5 text-xs font-black ${pv.iniDir>0?'bg-amber-500 text-slate-950 border-amber-400':'border-amber-400/50 text-amber-200'}">⚡ +${10*pv.stacks} Ini</button><button type="button" data-action="confirm-status-inidir" data-key="${prDef.k}" data-dir="-1" class="btn py-0.5 px-2.5 text-xs font-black ${pv.iniDir<0?'bg-amber-500 text-slate-950 border-amber-400':'border-amber-400/50 text-amber-200'}">⚡ −${10*pv.stacks} Ini</button></div></div>`;})():'';
    effectsRow=`<div class="text-xs leading-snug min-w-0${hasDesc?' pt-1 border-t border-white/10':''}"><div data-pw-view-rtf="${kind}:${it.id}:effects" class="rtf-box cursor-auto break-words pw-view-text">${renderDynamicRtfHtml(it.effects,M)}</div>${modBadgesHtml}${iniPromptHtml}</div>`;
  }
  const rulesHtml=hasRules?renderDynamicRtfHtml(it.rules,M):'';
  const rulesIsBlock=hasRules&&/<(ul|ol|div|p|h1|h2|h3|br)\b/i.test(rulesHtml);
  const rulesRow=hasRules?`<div class="text-[11px] leading-snug min-w-0 break-words pw-view-text${(hasDesc||hasEffects)?' pt-1 border-t border-white/10':''} t-mut"><span class="font-extrabold text-acc mr-1">Zusatzinfos:</span>${rulesIsBlock?`<div data-pw-view-rtf="${kind}:${it.id}:rules" class="rtf-box cursor-auto mt-0.5">${rulesHtml}</div>`:`<span data-pw-view-rtf="${kind}:${it.id}:rules" class="rtf-box cursor-auto">${rulesHtml}</span>`}</div>`:'';
  const hasBody=hasDesc||hasEffects||hasRules;
  const viewGenericAssignBar=(isAug&&!linkedParent&&it.isGeneric&&!CLOUD.viewingRemote)?(()=>{
    const availPowers=(S.powers||[]).filter(Boolean);
    const grpTxt=String(it.genericGroup||'').trim();
    const condTxt=String(it.genericCond||'').trim();
    return `<div class="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 rounded-lg border bdr-acc/45 bg-acc-soft/10 text-[11px]">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        <span class="font-extrabold text-acc">🧩 Generisch${grpTxt?` · ${esc(grpTxt)}`:''}</span>
        ${condTxt?`<span class="t-mut">(${esc(condTxt)})</span>`:''}
      </div>
      ${availPowers.length?`<select data-aug-quick-link="${esc(it.id)}" class="inp py-0.5 px-2 text-[11px] font-bold max-w-full">
        <option value="">↳ Kraft zuordnen…</option>
        ${availPowers.map(p=>{
          const cnt=getLinkedAugs(p.id).length;
          return `<option value="${esc(p.id)}" ${cnt>=3?'disabled':''}>${esc(p.name||'Unbenannte Kraft')} (${cnt}/3)${cnt>=3?' voll':''}</option>`;
        }).join('')}
      </select>`:''}
    </div>`;
  })():'';
  return `<div data-fx-anchor="${kind}:${it.id}" ${isAug?`data-aug-card="${it.id}"`:''} class="card py-2 px-2.5 sm:px-3 space-y-1.5 min-w-0 max-w-full ${isAug?'border-l-2 border-l-amber-400/70':''}${viaParentPower?' opacity-75 hover:opacity-100 transition-opacity':''}${offFormCardCls}" ${winStyle}>
    ${headerRow}
    ${metaRow}
    ${viewGenericAssignBar}
    ${actionRollViewStrip}
    ${hasBody?`<div class="space-y-1.5 pt-1 border-t border-white/10 min-w-0">${descRow}${effectsRow}${rulesRow}</div>`:''}
  </div>`;
}

export function renderPwItem(kind,it,idx,listLen,opts={}){
  const isView=opts.viewMode!==undefined?Boolean(opts.viewMode):(UI.pwMode!=='edit');
  const isQuick=isView&&UI.pwQuickEditIds instanceof Set&&UI.pwQuickEditIds.has(pwQuickKey(kind,it.id));
  if(!isView||isQuick) return renderPwCard(kind,it,idx,listLen,{...opts,isQuickEdit:isQuick});
  return renderPwViewCard(kind,it,idx,listLen,opts);
}

export const isPwVisibleForForm=(it,kind='power')=>{
  if(!it) return false;
  if(UI.pwShowAllForms) return true;
  return isPowerAvailableInActiveForm(it,S,kind==='augment');
};
export const getPwFilterCnt=()=>(UI.pwFilterTypes?.length||0)+(UI.pwFilterArts?.length||0)+(UI.pwFilterActionSubs?.length||0)+(UI.pwFilterTiers?.length||0)+(UI.pwFilterTags?.length||0);
export const hasActivePwFilter=()=>getPwFilterCnt()>0;
export const isOnlyPowersFilter=()=>Array.isArray(UI.pwFilterTypes)&&UI.pwFilterTypes.length===1&&UI.pwFilterTypes[0]==='power';
export const isOnlyAugsFilter=()=>Array.isArray(UI.pwFilterTypes)&&UI.pwFilterTypes.length===1&&UI.pwFilterTypes[0]==='augment';
export function matchesPwItemFilter(it,kind){
  const itemKind=kind||(S.augments.includes(it)?'augment':'power');
  if(!isPwVisibleForForm(it,itemKind)) return false;
  if(!hasActivePwFilter()) return true;
  const hasTypes=(UI.pwFilterTypes?.length||0)>0;
  if(hasTypes&&!UI.pwFilterTypes.includes(itemKind)) return false;
  const hasArts=(UI.pwFilterArts?.length||0)>0;
  const hasAsubs=(UI.pwFilterActionSubs?.length||0)>0;
  const hasTiers=(UI.pwFilterTiers?.length||0)>0;
  const hasTags=(UI.pwFilterTags?.length||0)>0;
  if(!hasArts&&!hasAsubs&&!hasTiers&&!hasTags) return true;
  const itemArts=getPwMainArts(it);
  const itemAsubs=Array.isArray(it?.actionSubs)?it.actionSubs.map(s=>String(s||'').trim()):[];
  const isLegacyBasis=itemKind!=='augment'&&!it?.parentPowerId&&it?.tier==='marginal'&&it?.manualCost&&toInt(it?.sp,0)===0&&toInt(it?.msp,0)===0;
  const tKey=isLegacyBasis?'basisaktion':(PW_TIERS[it?.tier]?it.tier:'marginal');
  const itemTags=Array.isArray(it?.tags)?it.tags.map(s=>String(s||'').trim()):[];
  const matchArt=hasArts&&itemArts.some(a=>UI.pwFilterArts.includes(a));
  const matchAsub=hasAsubs&&itemAsubs.some(s=>UI.pwFilterActionSubs.includes(s));
  const matchTier=hasTiers&&UI.pwFilterTiers.includes(tKey);
  const matchTag=hasTags&&itemTags.some(tg=>UI.pwFilterTags.includes(tg));
  if(UI.pwFilterMode==='and'){
    return (!hasArts||matchArt)&&(!hasAsubs||matchAsub)&&(!hasTiers||matchTier)&&(!hasTags||matchTag);
  }
  return Boolean(matchArt||matchAsub||matchTier||matchTag);
}
export function matchesPwGroupFilter(p){
  if(!isPwVisibleForForm(p,'power')) return false;
  if(!hasActivePwFilter()) return true;
  return matchesPwItemFilter(p,'power')||getLinkedAugs(p.id).some(ag=>matchesPwItemFilter(ag,'augment'));
}

export function renderPwGroupList(pwArr,pwCtx={}){
  const fAct=hasActivePwFilter();
  const onlyPw=isOnlyPowersFilter();
  const isView=pwCtx.viewMode!==undefined?Boolean(pwCtx.viewMode):(UI.pwMode!=='edit');
  return pwArr.filter(p=>isPwVisibleForForm(p,'power')).map((p,i,visArr)=>{
    const pMatches=!fAct||matchesPwItemFilter(p,'power');
    const allLinked=getLinkedAugs(p.id).filter(ag=>isPwVisibleForForm(ag,'augment'));
    let linked;
    if(!fAct){
      linked=allLinked;
    }else if(pMatches){
      if(onlyPw) linked=[];
      else if(UI.pwFilterIncludeLinkedAugs) linked=allLinked;
      else linked=allLinked.filter(ag=>matchesPwItemFilter(ag,'augment'));
    }else{
      linked=allLinked.filter(ag=>matchesPwItemFilter(ag,'augment'));
    }
    if(!pMatches&&!linked.length) return '';
    const spCls=isView?'space-y-1.5':'space-y-2.5';
    if(!pMatches){
      return `<div data-pw-group="${p.id}" class="${spCls} min-w-0 max-w-full">${linked.map((ag,ai)=>renderPwItem('augment',ag,ai,linked.length,{...pwCtx,showParentBadge:true})).join('')}</div>`;
    }
    return `<div data-pw-group="${p.id}" class="${spCls} min-w-0 max-w-full">${renderPwItem('power',p,i,visArr.length,pwCtx)}${linked.length?`<div class="pl-2 sm:pl-6 border-l-2 border-amber-500/45 ${spCls} min-w-0 max-w-full">${linked.map((ag,ai)=>{
      const viaParent=fAct&&!matchesPwItemFilter(ag,'augment');
      return renderPwItem('augment',ag,ai,linked.length,{...pwCtx,viaParentPower:viaParent});
    }).join('')}</div>`:''}</div>`;
  }).filter(Boolean).join('');
}

export function secHasVisiblePowersForForm(secId){
  const rawP=S.powers.filter(p=>p.sectionId===secId);
  const rawA=getUnlinkedAugsInSec(secId);
  const childSecs=S.powerSections.filter(s=>(s.parentSectionId||'')===secId);
  const hasVisibleHere=rawP.some(p=>isPwVisibleForForm(p,'power'))||rawA.some(ag=>isPwVisibleForForm(ag,'augment'));
  if(hasVisibleHere) return true;
  if(childSecs.some(cs=>secHasVisiblePowersForForm(cs.id))) return true;
  // Genuinely empty section (no powers/augments/children at all) stays visible so user can add powers to it
  if(rawP.length===0&&rawA.length===0&&childSecs.length===0) return true;
  return false;
}
export function secHasFilteredPowers(secId){
  if(S.powers.filter(p=>p.sectionId===secId).some(matchesPwGroupFilter)) return true;
  if(getUnlinkedAugsInSec(secId).some(ag=>matchesPwItemFilter(ag,'augment'))) return true;
  return S.powerSections.filter(s=>(s.parentSectionId||'')===secId).some(cs=>secHasFilteredPowers(cs.id));
}
export function renderPwSecSlot(parentId,beforeSecId){
  return `<div data-pw-sec-slot="${esc(parentId)}" data-before-sec="${esc(beforeSecId||'')}" class="pw-sec-slot"></div>`;
}
export function openPwSecParentPicker(anchorEl,secId){
  const sec=S.powerSections.find(s=>s.id===secId); if(!sec) return;
  const validParents=S.powerSections.filter(s=>canSetSecParent(S.powerSections,secId,s.id));
  const items=[
    {icon:'📁',label:'Hauptebene',active:!sec.parentSectionId,onClick:()=>{sec.parentSectionId='';sanitizeSecHierarchy(S.powerSections);hooks.renderMain?.();save();toast('Sektion auf Hauptebene verschoben');}},
    ...validParents.map(s=>({
      icon:'↳',
      label:`in: ${s.name||'Sektion'}`,
      active:sec.parentSectionId===s.id,
      onClick:()=>{
        if(!canSetSecParent(S.powerSections,secId,s.id)){toast('⚠️ Zyklus verhindert: Eine Sektion kann nicht in sich selbst oder ihre Untersektion gelegt werden.');return;}
        sec.parentSectionId=s.id;s.collapsed=false;sanitizeSecHierarchy(S.powerSections);hooks.renderMain?.();save();toast('Sektion als Unterordner verschachtelt');
      }
    }))
  ];
  openCtxMenu({key:`pwsec-parent-picker:${secId}`,title:'Übergeordnete Sektion',anchorEl,align:'right',minWidth:235,items});
}
export function openPwSecArtPicker(anchorEl,secId){
  const sec=S.powerSections.find(s=>s.id===secId); if(!sec) return;
  const setArt=val=>{sec.filterArt=val;UI.confirmSecPullId=null;hooks.renderMain?.();save();};
  const items=[
    {icon:'✕',label:'Kein Sammler (Aus)',active:!sec.filterArt,onClick:()=>setArt('')},
    {sep:true},
    {type:'label',label:'Hauptaktionsart wählen'},
    ...DEF_MAIN_ARTS.map(a=>({
      icon:'⚡',
      label:a,
      tip:getPwTermTip(a),
      active:sec.filterArt===a,
      onClick:()=>setArt(a)
    }))
  ];
  openCtxMenu({key:`pwsec-art-picker:${secId}`,title:'Hauptaktionsart-Sammler',anchorEl,align:'right',minWidth:235,items});
}
export function openPwSecMenu(anchorEl,secId,forceOpen=false){
  const sec=S.powerSections.find(s=>s.id===secId); if(!sec) return;
  const sibs=getPwSecSiblings(sec);
  const sIdx=sibs.findIndex(s=>s.id===secId);
  const allSecPowers=S.powers.filter(p=>p.sectionId===sec.id);
  const allSecFreeAugs=getUnlinkedAugsInSec(sec.id);
  const curPar=sec.parentSectionId?S.powerSections.find(s=>s.id===sec.parentSectionId):null;
  const isPullConfirm=UI.confirmSecPullId===secId, isDelConfirm=UI.confirmDelSecId===secId, isDelPowersConfirm=UI.confirmDelSecPowersId===secId;
  const items=[
    {type:'label',label:'Reihenfolge'},
    {
      icon:'▲',label:'Nach oben',disabled:sIdx<=0,keepOpen:true,
      onClick:()=>{
        if(movePwSecOrder(secId,-1)){
          const fresh=findVisibleBtn(`[data-action="open-pw-sec-menu"][data-id="${secId}"]`);
          openPwSecMenu(fresh||anchorEl,secId,true);
        }
      }
    },
    {
      icon:'▼',label:'Nach unten',disabled:sIdx<0||sIdx>=sibs.length-1,keepOpen:true,
      onClick:()=>{
        if(movePwSecOrder(secId,1)){
          const fresh=findVisibleBtn(`[data-action="open-pw-sec-menu"][data-id="${secId}"]`);
          openPwSecMenu(fresh||anchorEl,secId,true);
        }
      }
    },
    {sep:true},
    {type:'label',label:'Struktur & Export'}
  ];
  if(S.powerSections.length>1){
    items.push({
      icon:'↳',
      label:'Übergeordnete Sektion',
      badge:curPar?(curPar.name||'Sektion'):'Hauptebene',
      onClick:()=>{openPwSecParentPicker(anchorEl,secId);}
    });
  }
  items.push({icon:'➕',label:'Untersektion erstellen',action:'add-pw-section',dataset:{parent:secId}});
  items.push({icon:'🧩',label:'Freies Augment in Sektion',action:'add-augment',dataset:{sec:secId}});
  items.push({icon:'📄',label:'Sektion als Text exportieren (für SL)',action:'open-pw-text-export',dataset:{scope:'section',id:secId}});
  items.push({icon:'📤',label:'Sektion als .json exportieren',action:'export-pw-sec',dataset:{id:secId}});
  items.push({sep:true});
  items.push({type:'label',label:'Sortieren & Sammeln'});
  if(allSecPowers.length>1||allSecFreeAugs.length>1){
    items.push({icon:'⇅',label:'Einträge A–Z sortieren',action:'sort-sec-az',dataset:{id:secId}});
  }
  items.push({
    icon:'🔍',
    label:'Hauptaktionsart-Sammler',
    badge:sec.filterArt||'Aus',
    onClick:()=>{openPwSecArtPicker(anchorEl,secId);}
  });
  if(sec.filterArt){
    if(isPullConfirm){
      items.push({
        icon:'⚠️',
        label:`Alle „${sec.filterArt}“ sammeln? (2/2)`,
        sub:'Verschiebt passende Kräfte & freie Augmente hierher & sortiert A–Z',
        action:'confirm-sec-pull',
        dataset:{id:secId}
      });
      items.push({
        icon:'↩️',
        label:'Sammeln abbrechen',
        keepOpen:true,
        onClick:()=>{UI.confirmSecPullId=null;openPwSecMenu(anchorEl,secId,true);}
      });
    }else{
      items.push({
        icon:'📥',
        label:`Alle „${sec.filterArt}“ sammeln & A–Z`,
        keepOpen:true,
        onClick:()=>{UI.confirmSecPullId=secId;openPwSecMenu(anchorEl,secId,true);}
      });
    }
  }
  items.push({sep:true});
  items.push({type:'label',label:'Darstellung'});
  items.push({icon:'🏷️',label:'Farb-Badge / Symbol (links)',badge:(sec.badgeIcon||sec.badgeColor)?(sec.badgeIcon||'●'):'',action:'open-sec-folder-color',dataset:{id:secId,cmode:'badge'}});
  items.push({icon:'🎨',label:'Textfarbe der Sektion',badge:sec.color?'●':'',action:'open-sec-folder-color',dataset:{id:secId,cmode:'text'}});
  items.push({icon:'🪟',label:'Fensterfarbe der Sektion',badge:sec.bgColor?'●':'',action:'open-sec-folder-color',dataset:{id:secId,cmode:'bg'}});
  items.push({icon:sec.collapsed?'▾':'▸',label:sec.collapsed?'Sektion ausklappen':'Sektion einklappen',action:'toggle-sec-collapse',dataset:{id:secId}});
  items.push({sep:true});
  if(allSecPowers.length>0){
    if(isDelPowersConfirm){
      items.push({
        icon:'⚠️',
        label:`Alle ${allSecPowers.length} Kräfte wirklich löschen? (2/2)`,
        sub:`Löscht NUR die ${allSecPowers.length} Kräfte direkt in „${sec.name||'Sektion'}“ (andere Sektionen & Untersektionen bleiben unberührt)`,
        danger:true,
        action:'confirm-del-sec-powers',
        dataset:{id:secId}
      });
      items.push({
        icon:'↩️',
        label:'Kräfte-Löschen abbrechen',
        keepOpen:true,
        onClick:()=>{UI.confirmDelSecPowersId=null;openPwSecMenu(anchorEl,secId,true);}
      });
    }else{
      items.push({
        icon:'🧹',
        label:`Alle Kräfte dieser Sektion löschen (${allSecPowers.length})`,
        danger:true,
        keepOpen:true,
        onClick:()=>{UI.confirmDelSecId=null;UI.confirmDelSecPowersId=secId;openPwSecMenu(anchorEl,secId,true);}
      });
    }
  }
  if(isDelConfirm){
    items.push({
      icon:'⚠️',
      label:'Sektion wirklich löschen? (2/2)',
      sub:'Enthaltene Kräfte, freie Augmente & Untersektionen bleiben erhalten',
      danger:true,
      action:'confirm-del-sec',
      dataset:{id:secId}
    });
    items.push({
      icon:'↩️',
      label:'Löschen abbrechen',
      keepOpen:true,
      onClick:()=>{UI.confirmDelSecId=null;openPwSecMenu(anchorEl,secId,true);}
    });
  }else{
    items.push({
      icon:'🗑️',
      label:'Sektion entfernen',
      danger:true,
      keepOpen:true,
      onClick:()=>{UI.confirmDelSecPowersId=null;UI.confirmDelSecId=secId;openPwSecMenu(anchorEl,secId,true);}
    });
  }
  openCtxMenu({
    key:`pw-sec-menu:${secId}`,
    title:sec.name||'Sektion',
    anchorEl,
    align:'right',
    minWidth:255,
    forceOpen,
    items,
    onClose:()=>{
      if(UI.confirmDelSecId===secId)UI.confirmDelSecId=null;
      if(UI.confirmDelSecPowersId===secId)UI.confirmDelSecPowersId=null;
      if(UI.confirmSecPullId===secId)UI.confirmSecPullId=null;
    }
  });
}

export function renderPwSection(sec,sIdx,sibLen=1,depth=0,pwCtx={}){
  const fAct=hasActivePwFilter();
  if(fAct&&!secHasFilteredPowers(sec.id)) return '';
  if(!fAct&&!secHasVisiblePowersForForm(sec.id)) return '';
  const allSecPowers=S.powers.filter(p=>p.sectionId===sec.id&&isPwVisibleForForm(p,'power')), secPowers=fAct?allSecPowers.filter(matchesPwGroupFilter):allSecPowers;
  const allSecFreeAugs=getUnlinkedAugsInSec(sec.id).filter(ag=>isPwVisibleForForm(ag,'augment')), secFreeAugs=fAct?allSecFreeAugs.filter(ag=>matchesPwItemFilter(ag,'augment')):allSecFreeAugs;
  const rawChildSecs=S.powerSections.filter(s=>(s.parentSectionId||'')===sec.id);
  const childSecs=fAct?rawChildSecs.filter(cs=>secHasFilteredPowers(cs.id)):rawChildSecs.filter(cs=>secHasVisiblePowersForForm(cs.id));
  const colStyle=sec.color?`style="color:${esc(sec.color)}"`:'', winStyle=cardColorStyle(sec);
  const showBody=!sec.collapsed||fAct;
  const secDirectPwCnt=fAct?allSecPowers.filter(p=>matchesPwItemFilter(p,'power')).length:allSecPowers.length;
  const secLinkedAugCnt=fAct?allSecPowers.reduce((s,p)=>s+getLinkedAugs(p.id).filter(ag=>matchesPwItemFilter(ag,'augment')).length,0):0;
  const secTotalAugMatchCnt=secLinkedAugCnt+secFreeAugs.length;
  let secPillTxt;
  if(fAct){
    if(secDirectPwCnt===0&&secTotalAugMatchCnt>0) secPillTxt=`${secTotalAugMatchCnt} ${secTotalAugMatchCnt===1?'Augment':'Augmente'}`;
    else secPillTxt=`${secDirectPwCnt}/${allSecPowers.length} Kräfte${secTotalAugMatchCnt?` • ${secTotalAugMatchCnt} Aug.`:''}`;
  }else{
    if(allSecPowers.length&&allSecFreeAugs.length) secPillTxt=`${allSecPowers.length} ${allSecPowers.length===1?'Kraft':'Kräfte'} • ${allSecFreeAugs.length} ${allSecFreeAugs.length===1?'Augment':'Augmente'}`;
    else if(!allSecPowers.length&&allSecFreeAugs.length) secPillTxt=`${allSecFreeAugs.length} ${allSecFreeAugs.length===1?'Augment':'Augmente'}`;
    else secPillTxt=`${allSecPowers.length} ${allSecPowers.length===1?'Kraft':'Kräfte'}`;
  }
  const isViewMode=pwCtx.viewMode!==undefined?Boolean(pwCtx.viewMode):(UI.pwMode!=='edit');
  const freeAugListCls=isViewMode?'space-y-1.5':'space-y-2.5';
  const wid=`pw_sec:${sec.id}`;
  return `<section data-pw-sec="${sec.id}" class="card min-w-0 max-w-full ${isViewMode?'py-2.5 px-2.5 sm:px-3 space-y-2':'space-y-3'} border-2 bdr-acc ${depth>0?'bg-black/15':''}" ${winStyle}>
    <div class="flex ${isViewMode?'flex-wrap items-center justify-between':'flex-col sm:flex-row sm:items-center sm:justify-between'} gap-2 min-w-0 ${showBody?(isViewMode?'border-b bdr-line pb-1.5':'border-b bdr-line pb-2.5'):''}">
      <div class="flex items-center gap-1.5 min-w-0 ${isViewMode?'flex-1':'w-full sm:flex-1 sm:w-auto sm:min-w-[180px]'}">
        <button type="button" data-action="toggle-sec-collapse" data-id="${sec.id}" aria-expanded="${!sec.collapsed}" data-tip="${sec.collapsed?'Sektion ausklappen':'Sektion einklappen'}" class="btn ${isViewMode?'w-9 h-9 md:w-7 md:h-7':'w-9 h-9 sm:w-7 sm:h-7'} p-0 text-xs font-black shrink-0">${sec.collapsed?'▸':'▾'}</button>
        <span draggable="true" data-drag-sec="${sec.id}" data-tip="Ziehen zum Sortieren oder in eine andere Sektion legen" class="${isViewMode?'w-7 h-7':'w-7 h-7'} rounded bg-acc-soft border bdr-acc text-acc text-xs font-black cursor-grab select-none shrink-0 inline-flex items-center justify-center">⠿</span>
        ${depth>0?`<span class="text-xs font-black text-acc shrink-0" data-tip="Untersektion (Ebene ${depth+1})">↳</span>`:''}
        ${renderItemBadgeHtml(sec,{compact:isViewMode})}
        ${isViewMode?`<button type="button" data-action="toggle-sec-collapse" data-id="${sec.id}" ${colStyle} class="flex-1 min-w-0 text-left text-sm sm:text-base font-black truncate py-1 cursor-pointer">${esc(sec.name||'Sektion')}</button>`:`<input data-secf="${sec.id}:name" type="text" value="${esc(sec.name)}" ${colStyle} placeholder="Sektionsname (z.B. Eigenschaften)..." class="inp-line flex-1 min-w-0 text-base font-black"/>`}
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0 max-w-full">
        <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular shrink-0">${secPillTxt}${childSecs.length?` • ${childSecs.length}📁`:''}</span>
        ${sec.filterArt?`<span class="tag text-[10px] py-0.5 px-1.5 shrink-0" data-tip="Hauptaktionsart-Sammler aktiv – im ⋮-Menü ausführbar">🔍 ${esc(sec.filterArt)}</span>`:''}
        ${!isViewMode?`<button type="button" data-action="add-power" data-sec="${sec.id}" class="btn btn-pri py-1.5 sm:py-1 px-2.5 text-xs shrink-0">+ Kraft</button><button type="button" data-action="add-augment" data-sec="${sec.id}" data-tip="Neues alleinstehendes Augment direkt in dieser Sektion anlegen" class="btn border-amber-400 text-amber-500 py-1.5 sm:py-1 px-2.5 text-xs shrink-0">+ Augment</button>`:''}
        <button type="button" data-action="open-pw-sec-menu" data-id="${sec.id}" aria-haspopup="menu" aria-expanded="false" aria-label="Sektions-Aktionen für ${esc(sec.name||'Sektion')}" data-tip="Verschachteln, Sammler, A–Z, Export, Farben &amp; Löschen" class="btn ${isViewMode?'w-9 h-9 md:w-7 md:h-7 text-sm':'w-9 h-9 sm:w-8 sm:h-8 text-base'} p-0 font-black shrink-0">⋮</button>
        ${depth===0?renderWidgetCtrlGroup('powers',wid,{compactLabel:true}):''}
      </div>
    </div>
    ${showBody?((secPowers.length||secFreeAugs.length||childSecs.length)?`<div class="min-w-0 max-w-full ${isViewMode?'space-y-2':'space-y-4 pt-1'}">${secPowers.length?renderPwGroupList(secPowers,pwCtx):''}${secFreeAugs.length?`<div class="${freeAugListCls} min-w-0 max-w-full">${secFreeAugs.map((ag,ai)=>renderPwItem('augment',ag,ai,secFreeAugs.length,pwCtx)).join('')}</div>`:''}${childSecs.length?`<div class="pl-2 sm:pl-5 border-l-2 bdr-acc min-w-0 max-w-full ${isViewMode?'space-y-2':''}">${childSecs.map((cs,ci)=>(isViewMode?'':renderPwSecSlot(sec.id,cs.id))+renderPwSection(cs,ci,childSecs.length,depth+1,pwCtx)).join('')}${isViewMode?'':renderPwSecSlot(sec.id,'')}</div>`:''}</div>`:`<div class="subcard border-dashed text-center py-4 text-xs t-mut">${isViewMode?'Keine Kräfte oder Augmente in dieser Sektion.':'Klicke auf „+ Kraft“, „+ Augment“ oder nutze das ⋮-Menü (Sammler / Untersektion).'}</div>`):''}
  </section>`;
}

export function tplPowers(){
  const P=calcProg(), fAct=hasActivePwFilter(), fCnt=getPwFilterCnt();
  const basePwCtx={
    M:calcActiveMods(),
    statGroups:getStatGroups(),
    sortedSkills:[...(S.skills||[])].filter(s=>s&&String(s.name||'').trim()).sort((a,b)=>String(a.name).trim().localeCompare(String(b.name).trim(),'de')),
    flatSecs:getPwSecOptionsFlat()
  };
  const onlyPw=isOnlyPowersFilter(), onlyAugs=isOnlyAugsFilter();
  const pwFormSelAct=isPowerFormSelectionActive(S);
  const sepPwForm=isActiveFormSeparate('separatePowers',S)?getActiveForm(S):null;
  const actForm=pwFormSelAct?getActiveForm(S):null;
  const hiddenByFormPwCnt=pwFormSelAct?S.powers.filter(p=>!isPowerAvailableInActiveForm(p,S,false)).length:0;
  const hiddenByFormAugCnt=pwFormSelAct?getUnlinkedAugs().filter(ag=>!isPowerAvailableInActiveForm(ag,S,true)).length:0;
  const hiddenByFormTotal=hiddenByFormPwCnt+hiddenByFormAugCnt;
  const allUnlinked=getUnlinkedAugs().filter(ag=>isPwVisibleForForm(ag,'augment')), unlinked=fAct?allUnlinked.filter(ag=>matchesPwItemFilter(ag,'augment')):allUnlinked;
  const allRootUnlinked=getRootUnlinkedAugs().filter(ag=>isPwVisibleForForm(ag,'augment')), rootUnlinked=fAct?allRootUnlinked.filter(ag=>matchesPwItemFilter(ag,'augment')):allRootUnlinked;
  const allUnsecPowers=S.powers.filter(p=>(!p.sectionId||!S.powerSections.some(s=>s.id===p.sectionId))&&isPwVisibleForForm(p,'power')), unsecPowers=fAct?allUnsecPowers.filter(matchesPwGroupFilter):allUnsecPowers;
  const hasAny=S.powers.length>0||S.augments.length>0||S.powerSections.length>0;
  const allPwTags=sortAlpha([...(S.pwTagList||DEF_PW_TAGS),...S.powers.flatMap(p=>p.tags||[]),...S.augments.flatMap(a=>a.tags||[])].filter(t=>!isReservedPwTerm(t)));
  const visPowersAll=S.powers.filter(p=>isPwVisibleForForm(p,'power'));
  const visAugsAll=S.augments.filter(ag=>isPwVisibleForForm(ag,'augment'));
  const matchedPwCnt=fAct?visPowersAll.filter(p=>matchesPwItemFilter(p,'power')).length:visPowersAll.length;
  const matchedAugCnt=fAct?visAugsAll.filter(ag=>matchesPwItemFilter(ag,'augment')).length:visAugsAll.length;
  const totalMatchedCnt=matchedPwCnt+matchedAugCnt;
  const formFilterBarHtml=pwFormSelAct&&(hiddenByFormTotal>0||UI.pwShowAllForms)?`<div class="subcard p-2 border ${UI.pwShowAllForms?'border-amber-400/60 bg-amber-500/12':'border-sky-400/50 bg-sky-500/10'} flex flex-wrap items-center justify-between gap-2 text-xs min-w-0 max-w-full">
    <div class="flex flex-wrap items-center gap-1.5 min-w-0">
      <span class="font-extrabold ${UI.pwShowAllForms?'text-amber-300':'text-sky-200'}">${UI.pwShowAllForms
        ?`👁️ Alle Formen eingeblendet (${hiddenByFormTotal} davon nicht in „${esc(actForm?.name||'Form')}“ aktiv – Mods bleiben inaktiv)`
        :`${esc(actForm?.icon||'🦋')} Form „${esc(actForm?.name||'Form')}“: ${hiddenByFormTotal} ${hiddenByFormTotal===1?'Kraft/Augment':'Kräfte/Augmente'} anderer Formen ausgeblendet`}</span>
    </div>
    <button type="button" data-action="toggle-pw-show-all-forms" class="btn py-0.5 px-2.5 text-[11px] font-extrabold shrink-0 ${UI.pwShowAllForms?'border-amber-400/60 bg-amber-500/20 text-amber-100':'border-sky-400/60 bg-sky-500/20 text-sky-100'}">${UI.pwShowAllForms?`🦋 Nur „${esc(actForm?.name||'Form')}“`:'👁️ Alle Formen anzeigen'}</button>
  </div>`:'';
  const activeTagsHtml=fAct?`<div class="subcard p-2.5 border bdr-acc bg-acc-soft/30 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0 max-w-full">
    <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
      <span class="font-extrabold text-acc">🎯 Aktiver Filter (${totalMatchedCnt} ${totalMatchedCnt===1?'Treffer':'Treffer'}):</span>
      ${(UI.pwFilterTypes||[]).map(tp=>`<button type="button" data-action="toggle-pw-filter-opt" data-fkind="type" data-fval="${esc(tp)}" data-tip="Filter entfernen" class="tag cursor-pointer max-w-full min-w-0 break-words text-left">Typ: ${tp==='augment'?'Augmente':'Kräfte'} ✕</button>`).join('')}
      ${(UI.pwFilterArts||[]).map(a=>`<button type="button" data-action="toggle-pw-filter-opt" data-fkind="art" data-fval="${esc(a)}" data-tip="${esc(getPwTermTip(a)||'Filter entfernen')}" class="tag cursor-pointer max-w-full min-w-0 break-words text-left">Hauptart: ${esc(a)} ✕</button>`).join('')}
      ${(UI.pwFilterActionSubs||[]).map(asub=>`<button type="button" data-action="toggle-pw-filter-opt" data-fkind="asub" data-fval="${esc(asub)}" data-tip="${esc(getPwTermTip(asub)||'Filter entfernen')}" class="tag cursor-pointer max-w-full min-w-0 break-words text-left">Unterart: ${esc(asub)} ✕</button>`).join('')}
      ${(UI.pwFilterTiers||[]).map(k=>`<button type="button" data-action="toggle-pw-filter-opt" data-fkind="tier" data-fval="${esc(k)}" data-tip="Filter entfernen" class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-extrabold border cursor-pointer max-w-full min-w-0 break-words text-left ${PW_TIER_BADGE_CLS[k]||'bdr-acc bg-acc-soft text-acc'}">Stufe: ${esc(PW_TIERS[k]?.l||k)} ✕</button>`).join('')}
      ${(UI.pwFilterTags||[]).map(tg=>`<button type="button" data-action="toggle-pw-filter-opt" data-fkind="tag" data-fval="${esc(tg)}" data-tip="${esc(getPwTermTip(tg)||'Filter entfernen')}" class="tag cursor-pointer max-w-full min-w-0 break-words text-left">Tag: ${esc(tg)} ✕</button>`).join('')}
    </div>
    <div class="flex flex-wrap items-center gap-1.5 min-w-0">
      <span class="text-[11px] t-mut tabular">${matchedPwCnt} ${matchedPwCnt===1?'Kraft':'Kräfte'} • ${matchedAugCnt} ${matchedAugCnt===1?'Augment':'Augmente'}</span>
      <button type="button" data-action="reset-pw-filter" class="btn btn-err py-0.5 px-2 text-[11px] shrink-0">↺ Alle einblenden</button>
    </div>
  </div>`:'';
  const filterMenuHtml=UI.pwFilterOpen?`<div class="subcard p-2.5 sm:p-3 space-y-3 border bdr-acc bg-acc-soft/20 text-xs min-w-0 max-w-full">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b bdr-line pb-2 min-w-0">
      <div class="font-extrabold text-acc flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
        <span class="break-words">🔍 Live-Filter für Kräfte &amp; Augmente</span>
        ${fAct?`<span class="pill cursor-default text-[10px] py-0.5 px-2 shrink-0">${fCnt} gewählt • ${totalMatchedCnt} Treffer</span>`:`<span class="text-[11px] font-normal t-mut break-words">(Blendet alle nicht passenden Kräfte &amp; Augmente aus)</span>`}
      </div>
      <div class="flex flex-wrap items-center gap-1.5 min-w-0 w-full sm:w-auto">
        <button type="button" data-action="toggle-pw-filter-mode" data-tip="Wechselt zwischen Überschneidung (mindestens 1 gewähltes Filterkriterium trifft zu) und Kombination (alle gewählten Kategorien müssen zutreffen)" class="btn py-1 sm:py-0.5 px-2.5 text-[11px] bdr-acc bg-acc-soft text-acc flex-1 sm:flex-initial min-w-0 max-w-full whitespace-normal text-center leading-tight">Modus: ${UI.pwFilterMode==='and'?'Kombination (UND)':'Überschneidung (ODER)'} ↻</button>
        ${fAct?`<button type="button" data-action="reset-pw-filter" class="btn btn-err py-1 sm:py-0.5 px-2.5 text-[11px] shrink-0">↺ Filter zurücksetzen</button>`:''}
        <button type="button" data-action="toggle-pw-filter" aria-label="Filter schließen" class="btn py-1 sm:py-0.5 px-2 text-[11px] shrink-0">✕</button>
      </div>
    </div>
    <div class="space-y-1.5 pb-1 border-b bdr-line min-w-0">
      <div class="text-[11px] font-extrabold t-mut uppercase tracking-wider">Typ</div>
      <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 min-w-0">
        <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 min-w-0">
          ${[['power','Kräfte'],['augment','Augmente']].map(([val,lbl])=>{const on=(UI.pwFilterTypes||[]).includes(val);return `<button type="button" data-action="toggle-pw-filter-opt" data-fkind="type" data-fval="${val}" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg border cursor-pointer select-none transition-colors min-w-0 max-w-full text-left ${on?'bdr-acc bg-acc-soft text-acc font-extrabold':'bdr-line bg-black/20 hover:border-sky-400/50'}"><span class="text-xs leading-none shrink-0">${on?'☑':'☐'}</span><span class="min-w-0 truncate">${lbl}</span></button>`;}).join('')}
        </div>
        ${(!onlyPw&&!onlyAugs)?`<button type="button" data-action="toggle-pw-filter-linked" data-tip="Wenn aktiv, werden verknüpfte Augmente einer passenden Hauptkraft direkt darunter mitangezeigt (statt ausgeblendet zu werden)" class="inline-flex items-start sm:items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg border cursor-pointer select-none transition-colors text-left min-w-0 max-w-full whitespace-normal leading-snug ${UI.pwFilterIncludeLinkedAugs?'border-amber-400/60 bg-amber-500/15 text-amber-300 font-extrabold':'bdr-line bg-black/20 t-mut hover:border-amber-400/50'}"><span class="text-xs leading-none shrink-0 mt-0.5 sm:mt-0">${UI.pwFilterIncludeLinkedAugs?'☑':'☐'}</span><span class="min-w-0 break-words">Gebundene Augmente bei passenden Kräften mitzeigen</span></button>`:''}
      </div>
    </div>
    <div class="space-y-1.5 min-w-0">
      <div class="text-[11px] font-extrabold t-mut uppercase tracking-wider">Hauptaktionsarten (${DEF_MAIN_ARTS.length})</div>
      <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 min-w-0">${DEF_MAIN_ARTS.map(a=>{const on=(UI.pwFilterArts||[]).includes(a);return `<button type="button" data-action="toggle-pw-filter-opt" data-fkind="art" data-fval="${esc(a)}" data-tip="${esc(getPwTermTip(a))}" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg border cursor-pointer select-none transition-colors min-w-0 max-w-full text-left ${on?'bdr-acc bg-acc-soft text-acc font-extrabold':'bdr-line bg-black/20 hover:border-sky-400/50'}"><span class="text-xs leading-none shrink-0">${on?'☑':'☐'}</span><span class="min-w-0 truncate">${esc(a)}</span></button>`;}).join('')}</div>
    </div>
    <div class="space-y-1.5 pt-1 border-t bdr-line min-w-0">
      <div class="text-[11px] font-extrabold t-mut uppercase tracking-wider">Aktionsunterarten (${DEF_ACTION_SUBS.length})</div>
      <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 min-w-0">${DEF_ACTION_SUBS.map(asub=>{const on=(UI.pwFilterActionSubs||[]).includes(asub);return `<button type="button" data-action="toggle-pw-filter-opt" data-fkind="asub" data-fval="${esc(asub)}" data-tip="${esc(getPwTermTip(asub))}" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg border cursor-pointer select-none transition-colors min-w-0 max-w-full text-left ${on?'bdr-acc bg-acc-soft text-acc font-extrabold':'bdr-line bg-black/20 hover:border-sky-400/50'}"><span class="text-xs leading-none shrink-0">${on?'☑':'☐'}</span><span class="min-w-0 truncate">${esc(asub)}</span></button>`;}).join('')}</div>
    </div>
    <div class="space-y-1.5 pt-1 border-t bdr-line min-w-0">
      <div class="text-[11px] font-extrabold t-mut uppercase tracking-wider">Lernkosten-Stufe</div>
      <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 min-w-0">${Object.entries(PW_TIERS).map(([k,t])=>{const on=(UI.pwFilterTiers||[]).includes(k), tCls=PW_TIER_BADGE_CLS[k]||'bdr-acc bg-acc-soft text-acc';return `<button type="button" data-action="toggle-pw-filter-opt" data-fkind="tier" data-fval="${esc(k)}" data-tip="${esc(t.full)}" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg border cursor-pointer select-none transition-colors min-w-0 max-w-full text-left ${on?`${tCls} font-extrabold`:'bdr-line bg-black/20 hover:border-sky-400/50'}"><span class="text-xs leading-none shrink-0">${on?'☑':'☐'}</span><span class="min-w-0 truncate">${esc(t.l)}</span></button>`;}).join('')}</div>
    </div>
    ${allPwTags.length?`<div class="space-y-1.5 pt-1 border-t bdr-line min-w-0">
      <div class="text-[11px] font-extrabold t-mut uppercase tracking-wider">Tags (${allPwTags.length})</div>
      <div class="flex flex-wrap gap-1.5 min-w-0">${allPwTags.map(tg=>{const on=(UI.pwFilterTags||[]).includes(tg), tTip=getPwTermTip(tg);return `<button type="button" data-action="toggle-pw-filter-opt" data-fkind="tag" data-fval="${esc(tg)}" ${tTip?`data-tip="${esc(tTip)}"`:''} class="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg border cursor-pointer select-none transition-colors min-w-0 max-w-full text-left ${on?'bdr-acc bg-acc-soft text-acc font-extrabold':'bdr-line bg-black/20 hover:border-sky-400/50'}"><span class="text-xs leading-none shrink-0">${on?'☑':'☐'}</span><span class="min-w-0 break-words">${esc(tg)}</span></button>`;}).join('')}</div>
    </div>`:''}
  </div>`:'';
  const onlyAugsLinked=onlyAugs?S.powers.flatMap(p=>getLinkedAugs(p.id)).filter(ag=>matchesPwItemFilter(ag,'augment')):[];
  const isGlobalView=UI.pwMode!=='edit';
  const listSpaceCls=isGlobalView?'space-y-1.5':'space-y-2.5';
  const onlyAugsListHtml=onlyAugs&&(onlyAugsLinked.length||unlinked.length)?`<section class="${isGlobalView?'space-y-2':'space-y-3'}">
    <div class="flex flex-wrap items-center justify-between gap-2 px-1">
      <h3 class="text-sm font-extrabold text-amber-400">Augmente – Trefferliste (${onlyAugsLinked.length+unlinked.length})</h3>
      <span class="text-[11px] t-mut tabular">${onlyAugsLinked.length} gebunden • ${unlinked.length} ungebunden</span>
    </div>
    ${onlyAugsLinked.length?`<div class="${listSpaceCls}">${onlyAugsLinked.map(ag=>{
      const sibs=getLinkedAugs(ag.parentPowerId);
      return renderPwItem('augment',ag,sibs.indexOf(ag),sibs.length,{...basePwCtx,viewMode:isGlobalView,showParentBadge:true});
    }).join('')}</div>`:''}
    ${unlinked.length?`<div class="${listSpaceCls} ${onlyAugsLinked.length?'pt-2':''}">${onlyAugsLinked.length?`<div class="text-xs font-extrabold text-amber-400/90 px-1">Ungebundene Augmente (${unlinked.length})</div>`:''}${unlinked.map((ag,ai)=>renderPwItem('augment',ag,ai,unlinked.length,{...basePwCtx,viewMode:isGlobalView,showSecBadge:true})).join('')}</div>`:''}
  </section>`:'';

  const lay=getTabLayout('powers',S);
  const visibleItems=lay.items.filter(x=>x.visible);
  const gridVisibleItems=visibleItems.filter(x=>x.id!=='pw_unsec');
  const unsecWidgetItem=lay.items.find(x=>x&&x.id==='pw_unsec')||{id:'pw_unsec',mode:UI.pwMode==='edit'?'edit':'view',visible:true};

  const renderPowerWidget=(item)=>{
    const wView=item.mode==='view';
    const ctx={...basePwCtx,viewMode:wView};
    if(item.id.startsWith('pw_sec:')){
      const secId=item.id.slice(7);
      const sec=S.powerSections.find(s=>s.id===secId);
      if(!sec) return '';
      if(fAct&&!secHasFilteredPowers(sec.id)) return '';
      if(!fAct&&!secHasVisiblePowersForForm(sec.id)) return '';
      return renderPwSection(sec,0,1,0,ctx);
    }
    if(item.id==='pw_free_augs'){
      if(!rootUnlinked.length) return '';
      return `<section data-pw-sec="" class="card min-w-0 max-w-full ${wView?'py-2.5 px-2.5 sm:px-3 space-y-2':'space-y-3'} border border-amber-500/40">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
          <div class="flex items-center gap-2 min-w-0">
            <h3 class="text-sm font-extrabold text-amber-400">${S.powerSections.length?'Freie Augmente ohne Sektion':'Ungebundene Augmente'}</h3>
            <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular">${fAct?`${rootUnlinked.length}/${allRootUnlinked.length}`:rootUnlinked.length}</span>
          </div>
          ${renderWidgetCtrlGroup('powers','pw_free_augs',{compactLabel:true})}
        </div>
        <div class="${wView?'space-y-1.5':'space-y-2.5'}">${rootUnlinked.map((ag,ai)=>renderPwItem('augment',ag,ai,rootUnlinked.length,ctx)).join('')}</div>
      </section>`;
    }
    return '';
  };

  const allHiddenByForm=!fAct&&!UI.pwShowAllForms&&pwFormSelAct&&hiddenByFormTotal>0&&visPowersAll.length===0&&visAugsAll.length===0;

  const unsecBottomHtml=(()=>{
    if(onlyAugs||!hasAny||allHiddenByForm||(fAct&&totalMatchedCnt===0)) return '';
    const uView=unsecWidgetItem.mode==='view';
    const uCtx={...basePwCtx,viewMode:uView};
    if(unsecPowers.length){
      return `<section data-pw-sec="" class="card min-w-0 max-w-full ${uView?'py-2.5 px-2.5 sm:px-3 space-y-2':'space-y-3'}">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
          <div class="flex items-center gap-2 min-w-0">
            <h3 class="text-sm font-extrabold ${S.powerSections.length?'t-mut':''}">${S.powerSections.length?'Kräfte ohne Sektion':'✨ Kräfte'}</h3>
            <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular">${fAct?`${unsecPowers.length}/${allUnsecPowers.length}`:unsecPowers.length}</span>
          </div>
          ${renderWidgetCtrlGroup('powers','pw_unsec',{compactLabel:true})}
        </div>
        <div class="${uView?'space-y-1.5':'space-y-3'}">${renderPwGroupList(unsecPowers,uCtx)}</div>
      </section>`;
    }
    if(S.powerSections.length&&(S.powers.length||S.augments.length)&&!fAct){
      return `<div data-pw-sec="" class="subcard border-dashed text-center py-3 text-xs t-mut">Hierher ziehen, um eine Kraft oder ein freies Augment aus einer Sektion herauszulösen</div>`;
    }
    return '';
  })();

  const curReadW=PW_READ_WIDTH_PRESETS.some(p=>p.k===UI.pwReadWidth)?UI.pwReadWidth:'normal';
  const readWidthBarHtml=`<div class="hidden sm:inline-flex items-center gap-1 rounded-lg p-0.5 bg-black/25 border bdr-line text-[11px] shrink-0" role="group" aria-label="Lesebreite im Ansichtsmodus" data-tip="Begrenzt die Zeilenbreite von Beschreibung, Effekten &amp; Zusatzinfos im Ansichtsmodus (Bearbeitungsmodus bleibt vollbreit)">
    <span class="px-1.5 text-[10px] font-extrabold t-mut select-none">↔ Breite:</span>
    ${PW_READ_WIDTH_PRESETS.map(p=>`<button type="button" data-action="set-pw-read-width" data-val="${p.k}" aria-pressed="${curReadW===p.k?'true':'false'}" data-tip="${esc(p.tip)}" class="px-2 py-0.5 rounded-md font-extrabold transition-colors cursor-pointer ${curReadW===p.k?'btn-pri':'t-mut hover:text-white'}">${esc(p.l)}</button>`).join('')}
  </div>`;

  const restItemsAll=getRestActionItems(S);
  const ra=ensureRestActions(S);
  const onlyRuheFilter=Array.isArray(UI.pwFilterArts)&&UI.pwFilterArts.length===1&&UI.pwFilterArts[0]==='Ruheaktion'&&!(UI.pwFilterTypes?.length||UI.pwFilterActionSubs?.length||UI.pwFilterTiers?.length||UI.pwFilterTags?.length);
  const showRestTracker=restItemsAll.length>0||ra.remaining>0||ra.max>0||(ra.usedLog&&ra.usedLog.length>0);
  const restTrackerBarHtml=showRestTracker?`<div class="p-2.5 rounded-xl border ${ra.remaining>0?'border-teal-400/55 bg-teal-500/10':'bdr-line bg-black/20'} flex flex-col gap-2 text-xs tabular">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <span class="font-black text-teal-200 cursor-help" data-tip="Ruheaktionen-Tracker: In einer Pause ist keine Ruheaktion möglich. Eine erholsame Rast gibt genau 1 Ruheaktion. Das Budget danach ist manuell überschreibbar.">🏕️ Ruheaktionen:</span>
        <div class="inline-flex items-center gap-1">
          <button type="button" data-action="rest-act-step" data-d="-1" ${ra.remaining<=0?'disabled':''} aria-label="Ruheaktionen minus 1" class="btn w-7 h-7 p-0 text-xs font-black">−</button>
          <input data-rest-act-inp="remaining" type="text" inputmode="numeric" value="${ra.remaining}" data-tip="Verfügbare Ruheaktionen direkt überschreiben" class="inp w-12 text-center font-black !py-0.5 !px-1 text-xs ${ra.remaining>0?'text-teal-300 border-teal-400/60':'t-mut'}"/>
          <span class="t-mut font-bold">/</span>
          <input data-rest-act-inp="max" type="text" inputmode="numeric" value="${ra.max}" data-tip="Aktuelles Maximum direkt überschreiben (Regel: 0 in der Pause, 1 nach erholsamer Rast)" class="inp w-12 text-center font-bold !py-0.5 !px-1 text-xs t-mut"/>
          <button type="button" data-action="rest-act-step" data-d="1" aria-label="Ruheaktionen plus 1" class="btn w-7 h-7 p-0 text-xs font-black">+</button>
        </div>
        ${ra.mode?`<span class="px-1.5 py-0.5 rounded bg-black/30 border bdr-line text-[10px] font-bold t-mut">${ra.mode==='pause'?'🔥 Letzte Pause':ra.mode==='rest'?'🌙 Letzte Rast':'✎ Manuell'}</span>`:''}
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="open-rest-assist" data-kind="pause" data-tip="Pause ausführen: AP/mAP wiederherstellen, keine Ruheaktion" class="btn py-1 px-2 text-[11px] font-extrabold border-amber-400/55 bg-amber-500/12 text-amber-200">🔥 Pause (0)</button>
        <button type="button" data-action="open-rest-assist" data-kind="rest" data-tip="Erholsame Rast ausführen: LP/mLP und genau 1 Ruheaktion" class="btn py-1 px-2 text-[11px] font-extrabold border-indigo-400/55 bg-indigo-500/12 text-indigo-200">🌙 Rast (1)</button>
        <button type="button" data-action="rest-act-set-preset" data-mode="pause" data-tip="Budget auf 0 setzen, ohne eine Pause auszulösen" class="btn py-1 px-1.5 text-[10px] font-bold">↺ 0</button>
        <button type="button" data-action="rest-act-set-preset" data-mode="rest" data-tip="Budget manuell auf 1/1 setzen, ohne eine Rast auszulösen" class="btn py-1 px-1.5 text-[10px] font-bold">↺ 1</button>
        <button type="button" data-action="rest-act-set-preset" data-mode="clear" data-tip="Budget manuell auf 0 setzen" class="btn py-1 px-1.5 text-[10px] font-bold">0</button>
        ${restItemsAll.length>0?`<button type="button" data-action="rest-act-filter-toggle" data-tip="Liste schnell auf deine Ruheaktionen filtern / Filter aufheben" class="btn py-1 px-2 text-[11px] font-extrabold ${onlyRuheFilter?'btn-pri':'border-teal-400/50 bg-teal-500/10 text-teal-200'}">🏕️ Nur Ruheaktionen (${restItemsAll.length})</button>`:''}
      </div>
    </div>
    ${ra.usedLog&&ra.usedLog.length?`<div class="flex flex-wrap items-center gap-1 pt-1 border-t border-white/10 text-[10px]">
      <span class="font-bold t-mut">Zuletzt genutzt:</span>
      ${ra.usedLog.slice(0,6).map(u=>`<span class="px-1.5 py-0.5 rounded bg-black/25 border ${u.override?'border-amber-400/50 text-amber-200':'border-teal-400/40 text-teal-200'} font-bold">${esc(u.name)}${u.override?' (Override)':''}</span>`).join('')}
    </div>`:''}
  </div>`:'';

  return `${renderTabWidgetBar('powers',{label:'Kräfte & Augmente',extraLeftHtml:`<span class="text-xs t-mut hidden md:inline"><strong id="pwSummaryHdr" class="text-acc tabular">${P.pwSp} SP${P.pwMsp?` + ${P.pwMsp} MsP`:''}</strong></span>${readWidthBarHtml}`})}
  <section class="card space-y-3"><div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"><div class="flex flex-wrap items-center gap-2 min-w-0"><h2 class="text-base sm:text-lg font-extrabold cursor-help" data-tip="Erstelle Sektionen, passe Fensterbreiten am rechten Rand oder über ⚙️ an und wechsle pro Bereich zwischen Kompakt/Ansicht und Bearbeitung.">Kräfte &amp; Augmente</h2>${sepPwForm?`<span class="px-2 py-0.5 rounded-md border border-amber-400/60 bg-amber-500/15 text-amber-200 text-[11px] font-extrabold cursor-help shrink-0" data-tip="Diese Form nutzt getrennte Kräfte (Overwrite). SP &amp; Chronik bleiben bei der Grundform.">${esc(sepPwForm.icon||'🦋')} ${esc(sepPwForm.name)} (Getrennt)</span>`:''}<span class="text-xs t-mut md:hidden"><strong class="text-acc tabular">${P.pwSp} SP${P.pwMsp?` + ${P.pwMsp} MsP`:''}</strong></span></div><div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="toggle-pw-filter" data-tip="Kräfte &amp; Augmente nach Typ, Hauptaktionsart, Aktionsunterarten, Lernkosten-Stufe oder Tags live filtern" class="btn py-1 px-2.5 text-xs ${(UI.pwFilterOpen||fAct)?'bdr-acc bg-acc-soft text-acc font-extrabold':''}">🔍 Filter${fAct?` (${fCnt})`:''} ${UI.pwFilterOpen?'▴':'▾'}</button>${fAct&&!UI.pwFilterOpen?`<button type="button" data-action="reset-pw-filter" data-tip="Aktiven Kräfte-Filter zurücksetzen" class="btn btn-err py-1 px-2 text-xs">✕</button>`:''}${hasAny?`<button type="button" data-action="collapse-all-pw" data-val="1" class="btn py-1 px-2 text-xs">▸ Alle zu</button><button type="button" data-action="collapse-all-pw" data-val="0" class="btn py-1 px-2 text-xs">▾ Alle auf</button>`:''}<button type="button" data-action="open-pw-library" data-tip="Server-Bibliothek durchsuchen, Basisaktionen abrufen oder lokale .json-Pakete importieren" class="btn py-1 px-2.5 text-xs bg-acc-soft bdr-acc text-acc">📚 Bibliothek</button><button type="button" data-action="open-pw-text-export" data-scope="${fAct?'filtered':'all'}" data-tip="Kräfte &amp; Augmente in gut lesbarer Textform kopieren oder als .txt speichern (z. B. für die Spielleitung)" class="btn py-1 px-2.5 text-xs">📄 Text-Export</button><button type="button" data-action="export-pw-all" data-tip="Alle Kräfte, Augmente &amp; Sektionen als .json-Paket herunterladen" class="btn py-1 px-2 text-xs">📤 JSON</button><button type="button" data-action="add-pw-section" class="btn py-1 px-2.5 text-xs bg-acc-soft bdr-acc text-acc">+ Sektion</button><button type="button" data-action="add-power" class="btn btn-pri py-1 px-2.5 text-xs">+ Kraft</button><button type="button" data-action="add-augment" class="btn py-1 px-2.5 text-xs border-amber-400 text-amber-500">+ Augment</button></div></div>${restTrackerBarHtml}${formFilterBarHtml}${filterMenuHtml}${activeTagsHtml}</section>
  ${!hasAny?`<div class="card text-center py-8 space-y-2.5 text-xs t-mut"><div class="font-extrabold text-sm text-acc">Noch keine Sektionen, Kräfte oder Augmente vorhanden.</div><div>Über die Bibliothek kannst du bei Bedarf Basisaktionen, Vorlagen vom Server oder eigene .json-Pakete importieren.</div><div class="pt-1"><button type="button" data-action="open-pw-library" class="btn btn-pri py-1.5 px-3.5 text-xs">📚 Bibliothek / Import öffnen</button></div></div>`:''}
  ${allHiddenByForm?`<div class="card text-center py-8 space-y-2 text-xs t-mut"><div class="font-extrabold text-sm text-sky-200">${esc(actForm?.icon||'🦋')} Keine Kräfte für Form „${esc(actForm?.name||'Form')}“ freigeschaltet.</div><div>${hiddenByFormTotal} ${hiddenByFormTotal===1?'Kraft/Augment gehört':'Kräfte/Augmente gehören'} zu anderen Formen. Du kannst sie einblenden, um deren Form-Zuordnung anzupassen.</div><div><button type="button" data-action="toggle-pw-show-all-forms" class="btn btn-pri py-1 px-3 text-xs mt-1">👁️ Alle Formen anzeigen</button></div></div>`:''}
  ${fAct&&totalMatchedCnt===0?`<div class="card text-center py-8 space-y-2 text-xs t-mut"><div class="font-extrabold text-sm text-acc">Keine Kräfte oder Augmente mit Überschneidung zum gewählten Filter gefunden.</div><div>Passe die Filterauswahl oben an oder setze den Filter zurück.</div><div><button type="button" data-action="reset-pw-filter" class="btn btn-pri py-1 px-3 text-xs mt-1">↺ Filter zurücksetzen</button></div></div>`:''}
  ${onlyAugs?onlyAugsListHtml:(hasAny?`${(gridVisibleItems.length||!unsecBottomHtml)?renderWidgetGrid('powers',gridVisibleItems,renderPowerWidget):''}${unsecBottomHtml}`:'')}`;
}

export function spendResource(kind,id){
  const it=findPwItem(kind,id); if(!it) return;
  const actCosts=getActivePwUseCosts(it);
  const stToks=parseStatusTokens(it.effects);
  if(!actCosts.length&&!stToks.length) return;
  const nm=it.name||(kind==='augment'?'Augment':'Kraft');
  const grouped=new Map();
  actCosts.forEach(c=>{grouped.set(c.res,(grouped.get(c.res)||0)+toInt(c.amt,0));});
  const getCurPool=r=>{
    if(r==='ap') return toInt(S.secondary.apCurrent,0);
    if(r==='map') return toInt(S.secondary.mapCurrent,0);
    if(r==='lp') return toInt(S.secondary.lpCurrent,0);
    if(r==='mlp') return toInt(S.secondary.mlpCurrent,0);
    if(r==='cres') return toInt(S.customRes.current,0);
    if(r==='bst') return getEffBst();
    if(String(r).startsWith('ex_')){const ex=(S.extraSecList||[]).find(x=>'ex_'+x.id===r);return ex?toInt(ex.current,0):0;}
    if(String(r).startsWith('stres_')){const sk=String(r).slice(6), st=S.statusEffects?.[sk];return st?.active?Math.max(1,toInt(st.stacks,1)):0;}
    return null;
  };
  for(const [r,reqAmt] of grouped.entries()){
    const curVal=getCurPool(r);
    if(curVal!==null&&curVal<reqAmt){
      toast(`⚠️ Nicht genügend ${getResLabel(r)} für „${nm}“ (benötigt: ${reqAmt}, verfügbar: ${curVal})!`);
      return;
    }
  }
  const costMsgs=[], logCostParts=[];
  for(const [r,reqAmt] of grouped.entries()){
    if(r==='ap') S.secondary.apCurrent=toInt(S.secondary.apCurrent,0)-reqAmt;
    else if(r==='map') S.secondary.mapCurrent=toInt(S.secondary.mapCurrent,0)-reqAmt;
    else if(r==='lp') S.secondary.lpCurrent=toInt(S.secondary.lpCurrent,0)-reqAmt;
    else if(r==='mlp') S.secondary.mlpCurrent=toInt(S.secondary.mlpCurrent,0)-reqAmt;
    else if(r==='cres') S.customRes.current=toInt(S.customRes.current,0)-reqAmt;
    else if(r==='bst'){const nb=getBstBase()-reqAmt;S.bst=nb;S.bstOvr=String(nb);}
    else if(String(r).startsWith('ex_')){const ex=(S.extraSecList||[]).find(x=>'ex_'+x.id===r);if(ex)ex.current=toInt(ex.current,0)-reqAmt;}
    else if(String(r).startsWith('stres_')){
      const sk=String(r).slice(6);
      if(S.statusEffects?.[sk]){
        const rem=Math.max(0,(S.statusEffects[sk].active?Math.max(1,toInt(S.statusEffects[sk].stacks,1)):0)-reqAmt);
        if(rem<=0){S.statusEffects[sk].active=false;S.statusEffects[sk].stacks=1;}
        else{S.statusEffects[sk].active=true;S.statusEffects[sk].stacks=rem;}
      }
    }
    const afterVal=getCurPool(r);
    costMsgs.push(`−${reqAmt} ${getResLabel(r)}`);
    logCostParts.push(`−${reqAmt} ${getResLabel(r)}${afterVal!==null?` (verbleibend: ${afterVal})`:''}`);
  }
  const logParts=[...logCostParts];
  const actNames=[];
  if(stToks.length){
    withPoolSync(()=>{
      stToks.forEach(tk=>{
        const def=STATUS_DEFS.find(d=>d.k===tk.statusKey);
        if(!def) return;
        if(!S.statusEffects[def.k]) S.statusEffects[def.k]={active:false,stacks:1,iniDir:def.k==='abgelenkt'?-1:1,statOvr:'',advOvr:''};
        S.statusEffects[def.k].active=true;
        S.statusEffects[def.k].stacks=Math.max(1,toInt(tk.stacks,1));
        if(def.hasIniChoice){
          UI.statusIniPromptKey=def.k;
          UI.tab1.status=false;
          S.statusCollapsed=false;
        }
        actNames.push(`${def.name}${tk.stacks>1?` (${tk.stacks}×)`:''}`);
      });
    });
    if(actNames.length) logParts.push(`Status aktiviert: ${actNames.join(', ')}`);
  }

  syncDiceFromSheet(); hooks.renderHeader?.(); hooks.renderMain?.(); renderDice(); save();
  const toastCostPart=costMsgs.length?`(${costMsgs.join(', ')})`:'';
  const toastStPart=actNames.length?`• Status ${actNames.join(', ')} aktiv!`:'';
  toast(`⚡ „${nm}“ eingesetzt ${toastCostPart} ${toastStPart}`.replace(/\s+/g,' ').trim());
}

export function addCustomPwTagFromInput(kind,id){
  const it=findPwItem(kind,id); if(!it) return;
  const inp=document.querySelector(`[data-new-pw-tag-inp="${kind}:${id}"]`);
  const raw=String(inp?.value||'').trim();
  if(!raw) return;
  if(isReservedPwTerm(raw)){
    toast(`„${raw}“ gehört zu Hauptaktionsart / Aktionsunterarten und kann nicht als Tag angelegt werden.`);
    return;
  }
  const canon=DEF_PW_TAGS.find(t=>t.toLowerCase()===raw.toLowerCase())||(S.pwTagList||[]).find(t=>t.toLowerCase()===raw.toLowerCase())||raw;
  S.pwTagList=sortAlpha([...(S.pwTagList||DEF_PW_TAGS),canon].filter(t=>!isReservedPwTerm(t)));
  
  if(!Array.isArray(it.tags)) it.tags=[];
  if(!it.tags.some(t=>t.toLowerCase()===canon.toLowerCase())) it.tags.push(canon);
  if(inp) inp.value='';
  save(); hooks.renderMain?.();
}

export function addCustomDmgTypeFromPwInput(kind,id,pool='lp',rollIdx=0){
  const it=findPwItem(kind,id); if(!it) return;
  const isMlp=pool==='mlp';
  const rIdx=Math.max(0,toInt(rollIdx,0));
  const inp=document.querySelector(`[data-pw-ar-newdt="${kind}:${id}:${isMlp?'mlp':'lp'}:${rIdx}"]`)||document.querySelector(`[data-pw-ar-newdt="${kind}:${id}:${isMlp?'mlp':'lp'}"]`)||document.querySelector(`[data-pw-ar-newdt="${kind}:${id}"]`);
  const raw=String(inp?.value||'').trim();
  if(!raw) return;
  const list=isMlp?getSheetMlpDmgTypeList(S):getSheetDmgTypeList(S);
  const existing=list.find(t=>t.toLowerCase()===raw.toLowerCase());
  const canon=existing||raw;
  if(!existing){
    if(isMlp) S.mlpDmgTypeList=[...list,canon];
    else S.dmgTypeList=[...list,canon];
  }
  const ar=getPowerRollAt(it,rIdx);
  ar.enabled=true;
  ar.dealsEgDmg=true;
  if(isMlp){
    ar.replaceDmgTypeMlp=true;
    if(!ar.dmgTypesMlp.some(x=>x.toLowerCase()===canon.toLowerCase())) ar.dmgTypesMlp.push(canon);
  }else{
    ar.replaceDmgType=true;
    if(!ar.dmgTypes.some(x=>x.toLowerCase()===canon.toLowerCase())) ar.dmgTypes.push(canon);
    ar.dmgType=ar.dmgTypes[0]||canon;
  }
  setPowerRollAt(it,rIdx,ar);
  if(inp) inp.value='';
  syncDiceFromSheet();
  hooks.renderMain?.();
  if(D.open) renderDice();
  save();
  toast(existing?`${isMlp?'mLP-':''}Schadenstyp „${canon}“ aktiviert`:`${isMlp?'mLP-':''}Schadenstyp „${canon}“ zur Standardliste hinzugefügt & aktiviert`);
}

function rtfToCleanPlainText(rawHtml, M, { showFormulas = false } = {}){
  let s = String(rawHtml || '');
  if(!s.trim()) return '';
  s = s
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*\/?(?:p|div|h[1-6]|blockquote)\b[^>]*>/gi, '\n')
    .replace(/<\s*li\b[^>]*>/gi, '\n• ')
    .replace(/<\s*\/li\s*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'");
  if(s.includes('{{')){
    s = s.replace(/\{\{([^{}]+)\}\}/g, (m, inner) => {
      const res = evalDynamicFormula(inner, M, S);
      if(!res.ok) return m;
      return showFormulas ? `${res.formatted} [${res.rawExpr}]` : String(res.formatted);
    });
  }
  const lines = s.split(/\r?\n/).map(l => l.replace(/[ \t]+/g, ' ').trim());
  const out = [];
  let blankRun = 0;
  for(const line of lines){
    if(!line){
      blankRun++;
      if(blankRun <= 1 && out.length) out.push('');
    }else{
      blankRun = 0;
      out.push(line);
    }
  }
  while(out.length && !out[out.length - 1]) out.pop();
  return out.join('\n');
}

function indentLines(text, prefix){
  return String(text || '').split('\n').map(l => l ? `${prefix}${l}` : '').join('\n');
}

export function formatPowerItemAsText(kind, it, M = calcActiveMods(), opts = {}){
  if(!it) return '';
  const isAug = kind === 'augment';
  const pad = String(opts.indent || '');
  const showFormulas = Boolean(opts.showFormulas);
  const showCosts = opts.showCosts !== false;
  const tKey = getPwTierKey(it, isAug);
  const tierObj = PW_TIERS[tKey] || PW_TIERS.marginal;
  const c = calcPwCost(it);
  const dispName = String(it.name || '').trim() || (isAug ? 'Unbenanntes Augment' : 'Unbenannte Kraft');
  const lines = [];

  let title = `${pad}${isAug ? '↳ [Augment]' : '[Kraft]'} ${dispName}`;
  if(showCosts){
    if(tKey === 'basisaktion'){
      title += ' (Basisaktion)';
    }else{
      const costStr = `${c.sp} SP${c.msp ? ` + ${c.msp} MsP` : ''}${it.manualCost ? ', manuell' : ''}`;
      title += ` (${tierObj.l}, ${costStr})`;
    }
  }
  lines.push(title);

  const metaParts = [];
  const mainArts = getPwMainArts(it);
  if(mainArts.length) metaParts.push(`Aktionsart: ${mainArts.join(', ')}`);
  if(Array.isArray(it.actionSubs) && it.actionSubs.length) metaParts.push(`Unterart: ${it.actionSubs.join(', ')}`);
  const useStr = formatPwUseCosts(it, S);
  if(useStr) metaParts.push(`Kosten: ${useStr}`);
  const resCosts = Array.isArray(it.reservedCosts) ? it.reservedCosts.filter(rc => rc && rc.res && toInt(rc.amt, 0) > 0) : [];
  if(resCosts.length){
    const rTxt = resCosts.map(rc => `${toInt(rc.amt, 0)} ${getResLabel(rc.res)}`).join(', ');
    metaParts.push(`Reservierung: ${rTxt}${it.reserved ? ' (aktiv)' : ''}`);
  }
  if(metaParts.length) lines.push(`${pad}  ${metaParts.join(' | ')}`);

  if(Array.isArray(it.tags) && it.tags.length){
    lines.push(`${pad}  Tags: ${it.tags.join(', ')}`);
  }

  const rollCnt = getPowerRollCount(it);
  const rollLines = [];
  for(let ri = 0; ri < rollCnt; ri++){
    const pm = getPowerActionRollMeta(it, M, S, ri);
    if(!pm || !pm.enabled) continue;
    const lbl = pm.rollLabel ? `${pm.rollLabel}: ` : (rollCnt > 1 ? `Wurf #${ri + 1}: ` : '');
    const poolParts = [];
    if(pm.attrKey) poolParts.push(`${pm.attrKey} (${pm.attrVal})`);
    if(pm.sk) poolParts.push(`${pm.sk.name} (${fmtSign(pm.skBonus)})`);
    else if(pm.missingSkillName) poolParts.push(pm.missingSkillName);
    let rLine = `${lbl}${poolParts.join(' + ') || 'Wurf'} = ${pm.pool} [${pm.rollCat}]`;
    if(pm.dealsEgDmg){
      const modeLbl = pm.dmgMode === 'fixed' ? 'Fix' : 'EG';
      const dmgBits = [];
      if(pm.dmgPool === 'lp' || pm.dmgPool === 'both') dmgBits.push(`LP ${modeLbl}${pm.dmgBonusVal ? fmtSign(pm.dmgBonusVal) : ''}${pm.dmgTypeStr ? ` (${pm.dmgTypeStr})` : ''}`);
      if(pm.dmgPool === 'mlp' || pm.dmgPool === 'both') dmgBits.push(`mLP ${modeLbl}${pm.dmgBonusMlpVal ? fmtSign(pm.dmgBonusMlpVal) : ''}${pm.dmgTypeMlpStr ? ` (${pm.dmgTypeMlpStr})` : ''}`);
      if(pm.dmgPool === 'ap' || pm.dmgPool === 'ap_map') dmgBits.push(`AP ${modeLbl}${pm.dmgBonusApVal ? fmtSign(pm.dmgBonusApVal) : ''}`);
      if(pm.dmgPool === 'map' || pm.dmgPool === 'ap_map') dmgBits.push(`mAP ${modeLbl}${pm.dmgBonusMapVal ? fmtSign(pm.dmgBonusMapVal) : ''}`);
      if(dmgBits.length) rLine += ` → Schaden: ${dmgBits.join(' / ')}`;
    }
    rollLines.push(rLine);
  }
  if(rollLines.length){
    rollLines.forEach(rl => lines.push(`${pad}  Probe: ${rl}`));
  }

  const descTxt = rtfToCleanPlainText(it.desc, M, { showFormulas });
  if(descTxt){
    lines.push(`${pad}  Beschreibung:`);
    lines.push(indentLines(descTxt, `${pad}    `));
  }
  const effTxt = rtfToCleanPlainText(it.effects, M, { showFormulas });
  if(effTxt){
    lines.push(`${pad}  Effekte:`);
    lines.push(indentLines(effTxt, `${pad}    `));
  }
  const rulesTxt = rtfToCleanPlainText(it.rules, M, { showFormulas });
  if(rulesTxt){
    lines.push(`${pad}  Zusatzinfos:`);
    lines.push(indentLines(rulesTxt, `${pad}    `));
  }
  return lines.join('\n');
}

export function formatPowersAsPlainText(opts = {}){
  const M = calcActiveMods();
  const scope = ['all', 'filtered', 'section', 'item'].includes(opts.scope) ? opts.scope : 'all';
  const includeAugs = opts.includeAugs !== false;
  const includeBasis = opts.includeBasis === true;
  const showFormulas = Boolean(opts.showFormulas);
  const showCosts = opts.showCosts !== false;
  const charName = String(S.profile?.name || '').trim() || 'Charakter';
  const fAct = scope === 'filtered' && hasActivePwFilter();

  const isBasis = (kind, it) => kind === 'power' && getPwTierKey(it, false) === 'basisaktion';
  let basisHiddenCount = 0;
  const keepItem = (kind, it) => {
    if(!it) return false;
    if(scope !== 'item' && !includeBasis && isBasis(kind, it)){
      basisHiddenCount++;
      return false;
    }
    if(fAct) return matchesPwItemFilter(it, kind);
    return true;
  };

  let powerCount = 0, augCount = 0, totalSp = 0, totalMsp = 0;
  const countEntry = (kind, it) => {
    if(kind === 'augment') augCount++; else powerCount++;
    if(getPwTierKey(it, kind === 'augment') !== 'basisaktion'){
      const c = calcPwCost(it);
      totalSp += c.sp;
      totalMsp += c.msp;
    }
  };

  const blocks = [];
  let titleSuffix = 'Kräfte & Augmente';

  const formatPowerWithLinked = (pw, pad = '') => {
    const out = [formatPowerItemAsText('power', pw, M, { indent: pad, showFormulas, showCosts })];
    countEntry('power', pw);
    if(includeAugs){
      const linked = getLinkedAugs(pw.id).filter(ag => !fAct || UI.pwFilterIncludeLinkedAugs || matchesPwItemFilter(ag, 'augment'));
      linked.forEach(ag => {
        out.push(formatPowerItemAsText('augment', ag, M, { indent: pad + '  ', showFormulas, showCosts }));
        countEntry('augment', ag);
      });
    }
    return out.join('\n\n');
  };

  if(scope === 'item'){
    const kind = opts.kind === 'augment' ? 'augment' : 'power';
    const it = findPwItem(kind, opts.id);
    if(it){
      titleSuffix = String(it.name || '').trim() || (kind === 'augment' ? 'Augment' : 'Kraft');
      if(kind === 'power'){
        blocks.push(formatPowerWithLinked(it, ''));
      }else{
        blocks.push(formatPowerItemAsText('augment', it, M, { indent: '', showFormulas, showCosts }));
        countEntry('augment', it);
      }
    }
  }else{
    const allSecs = Array.isArray(S.powerSections) ? S.powerSections : [];
    const renderSecTree = (sec, depth = 0) => {
      const secPowers = (S.powers || []).filter(p => p && p.sectionId === sec.id).filter(p => keepItem('power', p));
      const secFreeAugs = includeAugs ? getUnlinkedAugsInSec(sec.id).filter(ag => keepItem('augment', ag)) : [];
      const childSecs = allSecs.filter(s => (s.parentSectionId || '') === sec.id);
      const childBlocks = childSecs.map(cs => renderSecTree(cs, depth + 1)).filter(Boolean);
      if(!secPowers.length && !secFreeAugs.length && !childBlocks.length) return '';
      const headingMark = depth === 0 ? '---' : '  '.repeat(depth) + '▸';
      const secLines = [`${headingMark} ${String(sec.name || 'Sektion').trim()} ${depth === 0 ? '---' : ''}`.trimEnd()];
      secPowers.forEach(p => secLines.push(formatPowerWithLinked(p, '')));
      secFreeAugs.forEach(ag => {
        secLines.push(formatPowerItemAsText('augment', ag, M, { indent: '', showFormulas, showCosts }));
        countEntry('augment', ag);
      });
      childBlocks.forEach(cb => secLines.push(cb));
      return secLines.join('\n\n');
    };

    if(scope === 'section'){
      const sec = allSecs.find(s => s.id === opts.sectionId);
      if(sec){
        titleSuffix = `Sektion: ${String(sec.name || 'Sektion').trim()}`;
        const secTxt = renderSecTree(sec, 0);
        if(secTxt) blocks.push(secTxt);
      }
    }else{
      if(fAct) titleSuffix = 'Gefilterte Kräfte & Augmente';
      const rootSecs = allSecs.filter(s => !s.parentSectionId);
      rootSecs.forEach(sec => {
        const secTxt = renderSecTree(sec, 0);
        if(secTxt) blocks.push(secTxt);
      });
      const unsecPowers = (S.powers || []).filter(p => p && (!p.sectionId || !allSecs.some(s => s.id === p.sectionId))).filter(p => keepItem('power', p));
      if(unsecPowers.length){
        const uLines = allSecs.length ? ['--- Kräfte ohne Sektion ---'] : [];
        unsecPowers.forEach(p => uLines.push(formatPowerWithLinked(p, '')));
        blocks.push(uLines.join('\n\n'));
      }
      if(includeAugs){
        const rootFree = getRootUnlinkedAugs().filter(ag => keepItem('augment', ag));
        if(rootFree.length){
          const aLines = ['--- Ungebundene Augmente ---'];
          rootFree.forEach(ag => {
            aLines.push(formatPowerItemAsText('augment', ag, M, { indent: '', showFormulas, showCosts }));
            countEntry('augment', ag);
          });
          blocks.push(aLines.join('\n\n'));
        }
      }
    }
  }

  const itemCount = powerCount + augCount;
  const headerLines = [
    `=== ${charName} – ${titleSuffix} ===`
  ];
  const summaryBits = [];
  if(powerCount) summaryBits.push(`${powerCount} ${powerCount === 1 ? 'Kraft' : 'Kräfte'}`);
  if(augCount) summaryBits.push(`${augCount} ${augCount === 1 ? 'Augment' : 'Augmente'}`);
  if(showCosts && (totalSp || totalMsp)) summaryBits.push(`Gesamt: ${totalSp} SP${totalMsp ? ` + ${totalMsp} MsP` : ''}`);
  if(summaryBits.length) headerLines.push(summaryBits.join(' • '));

  const body = blocks.length ? blocks.join('\n\n') : '(Keine passenden Kräfte oder Augmente in dieser Auswahl.)';
  const text = `${headerLines.join('\n')}\n\n${body}\n`;
  const slug = `${charName}-${titleSuffix}`.toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'kraefte';
  return { text, filename: `${slug}.txt`, itemCount, powerCount, augCount, basisHiddenCount };
}




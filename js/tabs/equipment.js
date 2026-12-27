import {
  ATTRS, STATUS_DEFS, SK_RANKS, BIO_FIELDS, WEAPON_SUBTYPES, ARMOR_SUBTYPES, DEF_EQ_SEC_ORDER, DYN_FACTOR_PRESETS, DYN_ROUND_OPTS
} from '../constants.js';
import {
  $, uid, esc, clone, toInt, toFlt, fmtSign, stripHtml, toRtfHtml, isHex, cardColorStyle, renderItemBadgeHtml, hasTagX, fmtTagLabel, canSetSecParent, safeImgUrl
} from '../utils.js';
import {
  hooks
} from '../ui-hooks.js';
import {
  icon
} from '../icons.js';
import {
  openCtxMenu, toast, save, getWeaponSubtype, isArmorShield, fmtCustomValSummarySuffix, renderLinkedAmmoCustomDmgHtml, isWeaponMassiv, hasNoPrimaryBlockZone, getEffectiveBlockZoneLabel, getShieldBlockZones, normDmgType, normDmgPool, getMeleeAttrDmgType, getDmgTypeLabel, getSheetMlpDmgTypeList, syncEquipmentToInventory, getStatusSpecKeys, stepInvQtyValue, filterInventoryItems, S, D, isMobileLayout, UI
} from '../state.js';
import {
  invalidateModsCache, calcActiveMods, getAdvDisForContext, getWeaponRollMeta, getShieldRollMeta, formatBlockModShort, formatBlockModLong, getWeaponDualWieldInfo, getDualWieldPair, getHandAllocationInfo, getEqModStatOptions, getEqModAdvDisOptions, formatEqModTargetLabel, formatEqModShort, getTagDesc, fmtAdvSrcLines, getAttrTot, getSkBonus, findEqItem, getMentalArmorSummary, getArmorPieceEffectiveGrp, getSheetArmorGrpOverview, getAvailableUseResources, getResLabel, getSecCol, evalEqStatVal, buildEqDynFormulaSpec, fmtEvalCustomValSummarySuffix, getDynVarGroups, getDynPresetSelectVal
} from '../calc.js';
import {
  applyDiceAutoAdvDis, syncDiceFromSheet, renderDice
} from '../dice.js';
import {
  renderRtfToolbarHtml
} from '../notes.js';
import {
  hasActiveMagazines, getWeaponNextShotInfo, getAmmoMagStats, purgeDeletedAmmoFromMagazines, renderWeaponMagazineSectionHtml
} from '../magazines.js';
import {
  renderTimedStatusOptionsHtml, renderTimedStatusChipRowHtml, renderStatusSpecEditorHtml, listActiveFx, fxLeftLabel, durLabel
} from '../fx.js';
import {
  getTabLayout, isWidgetCompact, renderTabWidgetBar, renderWidgetCtrlGroup, renderWidgetGrid
} from '../widgets.js';

function eqCardKey(kind, id){ return `${kind}:${id}`; }
export function isEqCardEditing(kind, id, widgetCompact){
  if(!widgetCompact) return true;
  return Boolean(UI.eqCardEdit instanceof Set && UI.eqCardEdit.has(eqCardKey(kind, id)));
}
function eqCardEditBtn(kind, id, isLocalEdit){
  return `<button type="button" data-action="toggle-eq-card-edit" data-kind="${esc(kind)}" data-id="${esc(id)}" aria-label="${isLocalEdit?'Bearbeitung schließen':'Eintrag bearbeiten'}" data-tip="${isLocalEdit?'Zurück zur kompakten Spiel-Ansicht':'Nur diesen Eintrag bearbeiten'}" class="st-wg-btn ${isLocalEdit?'is-active px-2':'is-icon'}">${icon(isLocalEdit?'check':'edit','w-3.5 h-3.5')}${isLocalEdit?'<span>Fertig</span>':''}</button>`;
}

function renderEqInflictStatusBlock(ownerKind, item){
  const list=Array.isArray(item?.inflictStatuses)?item.inflictStatuses:[];
  const open=Boolean(UI.eqStatusOpen?.[`${ownerKind}:${item.id}`])||list.length>0;
  const applyCnt=list.filter(sp=>sp&&sp.op!=='remove').reduce((sum,sp)=>sum+Math.max(1,getStatusSpecKeys(sp).length),0);
  const removeCnt=list.filter(sp=>sp&&sp.op==='remove').reduce((sum,sp)=>sum+Math.max(1,getStatusSpecKeys(sp).length),0);
  return `<div class="pt-2 border-t bdr-line space-y-1.5">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <button type="button" data-action="toggle-eq-stspec-open" data-owner="${ownerKind}" data-id="${esc(item.id)}" class="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider cursor-pointer hover:opacity-100 opacity-90" style="color:var(--st-info)">
        ${icon(open?'chevronDown':'chevronRight','w-3 h-3')}
        ${icon('sparkles','w-3 h-3')}
        <span>Statuseffekte bei Treffer</span>
        ${applyCnt?`<span class="st-eq-badge is-info">${applyCnt}</span>`:''}
        ${removeCnt?`<span class="st-eq-badge is-danger">−${removeCnt}</span>`:''}
      </button>
    </div>
    ${open?`<div class="p-2 rounded-lg border" style="border-color:var(--st-info-b);background:var(--st-info-s)">${renderStatusSpecEditorHtml(list,{ownerKind,ownerId:item.id,allowChoice:false,showTarget:false,showTrigger:true})}</div>`:''}
  </div>`;
}

export function syncLinkedInvDOM(kind,srcId,sourceEl=null){
  const hadInv=Boolean((S.inventory||[]).some(it=>it?.linkedEq&&it.linkedEq.kind===kind&&it.linkedEq.id===srcId));
  syncEquipmentToInventory(S);
  const inv=(S.inventory||[]).find(it=>it?.linkedEq&&it.linkedEq.kind===kind&&it.linkedEq.id===srcId);
  if(!inv) return false;
  const invCard=document.querySelector(`[data-inv-item="${inv.id}"]`);
  if(!hadInv&&!invCard){
    return 'created';
  }
  const dispName=String(inv.name||'').trim()||'Gegenstand';
  document.querySelectorAll(`input[data-inv="${inv.id}:name"]`).forEach(inp=>{if(inp!==sourceEl)inp.value=inv.name;});
  document.querySelectorAll(`[data-inv-name-lbl="${inv.id}"]`).forEach(el=>{el.textContent=dispName;});
  document.querySelectorAll(`input[data-inv="${inv.id}:notes"]`).forEach(inp=>{if(inp!==sourceEl)inp.value=inv.notes;});
  if(kind==='ammo'){
    const qtyStr=String(inv.qty??'0');
    document.querySelectorAll(`input[data-inv="${inv.id}:qty"]`).forEach(inp=>{if(inp!==sourceEl)inp.value=qtyStr;});
    document.querySelectorAll(`[data-inv-qty-val="${inv.id}"]`).forEach(el=>{el.textContent=qtyStr;});
    document.querySelectorAll(`[data-inv-collapsed-qty="${inv.id}"]`).forEach(el=>{el.textContent=`× ${qtyStr}`;});
  }
  return true;
}
export function syncLinkedAmmoDOM(ammoId,sourceEl=null){
  const am=S.ammos.find(a=>a.id===ammoId);
  if(!am) return;
  const dispName=String(am.name||'').trim()||'Unbenannte Munition';
  const qtyStr=String(am.qty);
  document.querySelectorAll(`input[data-amf="${ammoId}:name"]`).forEach(inp=>{if(inp!==sourceEl)inp.value=am.name;});
  document.querySelectorAll(`input[data-amf="${ammoId}:qty"]`).forEach(inp=>{if(inp!==sourceEl)inp.value=qtyStr;});
  document.querySelectorAll(`input[data-amf="${ammoId}:dmgCut"]`).forEach(inp=>{if(inp!==sourceEl)inp.value=am.dmgCut;});
  document.querySelectorAll(`input[data-amf="${ammoId}:dmgPierce"]`).forEach(inp=>{if(inp!==sourceEl)inp.value=am.dmgPierce;});
  document.querySelectorAll(`input[data-amf="${ammoId}:dmgImpact"]`).forEach(inp=>{if(inp!==sourceEl)inp.value=am.dmgImpact;});
  document.querySelectorAll(`input[data-amf="${ammoId}:notes"]`).forEach(inp=>{if(inp!==sourceEl)inp.value=am.notes;});
  document.querySelectorAll(`[data-wp-ammo-lbl="${ammoId}"]`).forEach(el=>{el.textContent=`${dispName} (Vorrat: ${qtyStr})`;});
  document.querySelectorAll(`[data-linked-ammo-name="${ammoId}"]`).forEach(el=>{el.textContent=dispName;});
  document.querySelectorAll(`[data-linked-ammo-qty="${ammoId}"]`).forEach(el=>{el.textContent=qtyStr;});
  ['dmgCut','dmgPierce','dmgImpact'].forEach(df=>{
    document.querySelectorAll(`[data-linked-ammo-dmg="${ammoId}:${df}"]`).forEach(el=>{el.textContent=String(am[df]??'0');});
  });
  const customHtml=renderLinkedAmmoCustomDmgHtml(am.customDmg);
  document.querySelectorAll(`[data-linked-ammo-custom="${ammoId}"]`).forEach(box=>{box.innerHTML=customHtml;});
  const summaryText=`Schnitt ${am.dmgCut} · Durchstoß ${am.dmgPierce} · Einschlag ${am.dmgImpact}${fmtCustomValSummarySuffix(am.customDmg).replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"')}`;
  document.querySelectorAll(`[data-ammo-modal-dmg="${ammoId}"],[data-ammo-collapsed-dmg="${ammoId}"]`).forEach(el=>{el.textContent=summaryText;});
  const tagsHtml=(am.tags||[]).length?am.tags.map(tg=>`<span data-tip="${esc(getTagDesc(S.ammoTagList,tg.name,tg.x))}" class="st-eq-badge is-warn cursor-help">${esc(fmtTagLabel(tg.name,tg.x))}</span>`).join(''):'';
  document.querySelectorAll(`[data-linked-ammo-tags="${ammoId}"]`).forEach(box=>{
    box.innerHTML=tagsHtml;
    box.classList.toggle('hidden',!tagsHtml);
  });
  const ms=getAmmoMagStats(ammoId,S);
  document.querySelectorAll(`[data-ammo-mag-stat="${ammoId}"]`).forEach(el=>{
    el.textContent=`${ms.inMags} in Mag. · ${ms.looseQty} lose`;
    el.dataset.tip=`Davon sind ${ms.inMags} Schuss aktuell in Waffen-Magazinen geladen und ${ms.looseQty} Schuss lose im Vorrat`;
  });
  syncLinkedInvDOM('ammo',ammoId,sourceEl);
}
export function syncInvSecNameDOM(secId){
  const sec=(S.invSections||[]).find(s=>s.id===secId);
  if(!sec) return;
  const nm=String(sec.name||'').trim()||'Beutel';
  document.querySelectorAll(`[data-inv-sec-lbl="${secId}"]`).forEach(el=>{el.textContent=nm;});
  document.querySelectorAll(`[data-invsec-parent-lbl="${secId}"]`).forEach(el=>{el.textContent=`↳ in: ${nm}`;});
}
export function getOrderedInvSecsForPicker(){
  const secs=Array.isArray(S.invSections)?S.invSections:[];
  const out=[], visited=new Set();
  const walk=(parentId,depth)=>{
    secs.filter(s=>(s.parentSectionId||'')===parentId).forEach(s=>{
      if(visited.has(s.id)) return;
      visited.add(s.id);
      out.push({sec:s,depth});
      walk(s.id,depth+1);
    });
  };
  walk('',0);
  secs.forEach(s=>{if(!visited.has(s.id))out.push({sec:s,depth:0});});
  return out;
}
export function addEqTagToItem(kind,itemId,tagName){
  const k={weapon:'weapons',armor:'armors',ammo:'ammos'}[kind];
  const it=(S[k]||[]).find(x=>x.id===itemId), val=String(tagName||'').trim();
  if(!it||!val) return false;
  if(!Array.isArray(it.tags)) it.tags=[];
  if(it.tags.some(t=>String(t.name||'').toLowerCase()===val.toLowerCase())) return false;
  it.tags.push({name:val,x:'1'});
  if(kind==='weapon'&&val.toLowerCase()==='massiv'){
    it.wAttr='ST';
    if(D.weaponId===it.id) D.attrKey='ST';
    toast('Tag „Massiv“ aktiv: Waffen-Attribut automatisch auf ST gewechselt');
  }
  invalidateModsCache();
  syncDiceFromSheet();
  hooks.renderMain?.();
  if(D.open) renderDice();
  save();
  return true;
}
export function openAddWeaponMenu(anchorEl,ddKey,alignRight=false){
  openCtxMenu({
    key:`eq-add-weapon:${ddKey||'top'}`,
    title:'Neue Waffe anlegen',
    anchorEl,
    align:alignRight?'right':'left',
    minWidth:210,
    items:WEAPON_SUBTYPES.map(st=>({
      icon:st.icon,
      label:st.label,
      action:'add-weapon',
      dataset:{wtype:st.key}
    }))
  });
}
export function openAddArmorMenu(anchorEl,ddKey,alignRight=false){
  openCtxMenu({
    key:`eq-add-armor:${ddKey||'top'}`,
    title:'Rüstung oder Schild anlegen',
    anchorEl,
    align:alignRight?'right':'left',
    minWidth:245,
    items:ARMOR_SUBTYPES.map(st=>({
      icon:st.icon,
      label:st.label,
      sub:st.key==='shield'?'Mit Block-Mod, Rüstungswert & Schildangriff':'Körperrüstung für Trefferzonen',
      action:'add-armor',
      dataset:{artype:st.key}
    }))
  });
}
export function openShieldAttrPicker(anchorEl,arId){
  const ar=(S.armors||[]).find(x=>x.id===arId); if(!ar) return;
  const M=calcActiveMods(), sm=getShieldRollMeta(ar,M);
  const items=ATTRS.map(a=>{
    const mDmg=getMeleeAttrDmgType(a.k);
    return {
      label:`${a.k} – ${a.n}`,
      sub:mDmg?`Schildangriff → ${getDmgTypeLabel(mDmg)}schaden`:'',
      badge:String(getAttrTot(a.k,M)),
      active:sm.attrKey===a.k,
      onClick:()=>{
        ar.wAttr=a.k;
        if(D.shieldId===ar.id){
          D.attrKey=a.k;
          syncDiceFromSheet(); if(D.open) renderDice();
        }
        hooks.renderMain?.(); save();
      }
    };
  });
  openCtxMenu({
    key:`eq-sh-attr:${arId}`,
    title:'Schild-Attribut wählen',
    anchorEl,
    align:'left',
    minWidth:230,
    items
  });
}
export function openShieldSkillPicker(anchorEl,arId){
  const ar=(S.armors||[]).find(x=>x.id===arId); if(!ar) return;
  const items=[{
    label:'Keine Fertigkeit',
    badge:'+0',
    active:!ar.skillId||!S.skills.some(s=>s.id===ar.skillId),
    onClick:()=>{
      ar.skillId='';
      if(D.shieldId===ar.id){D.skillId=null;D.cSkill='0';syncDiceFromSheet();if(D.open)renderDice();}
      hooks.renderMain?.(); save();
    }
  }];
  if(S.skills.length){
    items.push({sep:true});
    S.skills.forEach(sk=>{
      const b=getSkBonus(sk), rLbl=SK_RANKS[sk.rank]?.n||('Grad '+sk.rank);
      items.push({
        label:sk.name||'Unbenannt',
        sub:`${rLbl} • ${sk.linkedAttr||'ST'}`,
        badge:fmtSign(b),
        active:ar.skillId===sk.id,
        onClick:()=>{
          ar.skillId=sk.id;
          if(D.shieldId===ar.id){
            D.skillId=sk.id;
            syncDiceFromSheet(); if(D.open) renderDice();
          }
          hooks.renderMain?.(); save();
        }
      });
    });
  }
  openCtxMenu({
    key:`eq-sh-skill:${arId}`,
    title:'Fertigkeit verknüpfen (Schild)',
    anchorEl,
    align:'left',
    minWidth:250,
    showClose:true,
    items
  });
}
export function openEqTagPicker(anchorEl,kind,itemId){
  const cfg={
    weapon:{arr:S.weapons,list:S.weaponTagList,ltype:'weaponTags',title:'Waffeneigenschaft hinzufügen'},
    ammo:{arr:S.ammos,list:S.ammoTagList,ltype:'ammoTags',title:'Munitions-Tag hinzufügen'},
    armor:{arr:S.armors,list:S.armorTagList,ltype:'armorTags',title:'Rüstungs-Tag hinzufügen'}
  }[kind];
  const it=cfg?(cfg.arr||[]).find(x=>x.id===itemId):null;
  if(!cfg||!it) return;
  const used=new Set((it.tags||[]).map(t=>String(t.name||'').toLowerCase()));
  const avail=(cfg.list||[]).filter(t=>t&&t.name&&!used.has(t.name.toLowerCase()));
  const items=avail.length
    ?avail.map(t=>({
      label:t.name,
      sub:t.desc||'',
      badge:hasTagX(t.name)?'(X)':'',
      onClick:()=>{addEqTagToItem(kind,itemId,t.name);}
    }))
    :[{label:'Alle verfügbaren Tags bereits hinzugefügt',disabled:true}];
  items.push({sep:true});
  items.push({
    icon:'⚙️',
    label:'Tag-Liste bearbeiten',
    sub:'Eigene Tags anlegen oder bestehende verwalten',
    action:'open-list',
    dataset:{ltype:cfg.ltype}
  });
  openCtxMenu({
    key:`eq-tag-picker:${kind}:${itemId}`,
    title:cfg.title,
    anchorEl,
    align:'left',
    minWidth:260,
    showClose:true,
    items
  });
}
export function openWpTypePicker(anchorEl,wId){
  const w=S.weapons.find(x=>x.id===wId); if(!w) return;
  const hasCustom=!WEAPON_SUBTYPES.some(st=>st.key===w.wType);
  const list=hasCustom?[...WEAPON_SUBTYPES,getWeaponSubtype(w.wType)]:WEAPON_SUBTYPES;
  openCtxMenu({
    key:`eq-wp-type:${wId}`,
    title:'Waffentyp wählen',
    anchorEl,
    align:'left',
    minWidth:210,
    items:list.map(st=>({
      icon:st.icon,
      label:st.label,
      active:w.wType===st.key,
      onClick:()=>{
        if(w.wType===st.key) return;
        w.wType=st.key;
        if(isWeaponMassiv(w)) w.wAttr='ST';
        else if(w.wType==='ranged') w.wAttr='PR';
        invalidateModsCache();
        if(D.weaponId===w.id){
          const wm=getWeaponRollMeta(w);
          D.attrKey=wm.attrKey; D.skillId=wm.sk?wm.sk.id:null;
          if(!wm.sk) D.cSkill='0';
          syncDiceFromSheet(); if(D.open) renderDice();
        }
        hooks.renderMain?.(); save();
      }
    }))
  });
}
export function openWpAttrPicker(anchorEl,wId){
  const w=S.weapons.find(x=>x.id===wId); if(!w) return;
  const M=calcActiveMods(), wm=getWeaponRollMeta(w,M);
  const items=[];
  if(wm.hasMassiv){
    items.push({type:'label',label:'Tag „Massiv“ aktiv → ST erzwungen'});
  }
  const isMelee=w.wType!=='ranged';
  ATTRS.forEach(a=>{
    const tot=getAttrTot(a.k,M);
    const mDmg=isMelee?getMeleeAttrDmgType(a.k):'';
    items.push({
      label:`${a.k} – ${a.n}`,
      sub:mDmg?`Nahkampf → ${getDmgTypeLabel(mDmg)}schaden`:'',
      badge:String(tot),
      active:wm.attrKey===a.k,
      disabled:wm.hasMassiv&&a.k!=='ST',
      onClick:()=>{
        if(isWeaponMassiv(w)&&a.k!=='ST'){
          w.wAttr='ST';
          toast('Tag „Massiv“ aktiv: Attribut bleibt auf ST');
          return;
        }
        w.wAttr=a.k;
        if(D.weaponId===w.id){
          D.attrKey=a.k;
          syncDiceFromSheet(); if(D.open) renderDice();
        }
        hooks.renderMain?.(); save();
      }
    });
  });
  openCtxMenu({
    key:`eq-wp-attr:${wId}`,
    title:'Waffen-Attribut wählen',
    anchorEl,
    align:'left',
    minWidth:230,
    items
  });
}
export function openWpSkillPicker(anchorEl,wId){
  const w=S.weapons.find(x=>x.id===wId); if(!w) return;
  const items=[{
    label:'Keine Fertigkeit',
    badge:'+0',
    active:!w.skillId||!S.skills.some(s=>s.id===w.skillId),
    onClick:()=>{
      w.skillId='';
      if(D.weaponId===w.id){D.skillId=null;D.cSkill='0';syncDiceFromSheet();if(D.open)renderDice();}
      hooks.renderMain?.(); save();
    }
  }];
  if(S.skills.length){
    items.push({sep:true});
    S.skills.forEach(sk=>{
      const b=getSkBonus(sk), rLbl=SK_RANKS[sk.rank]?.n||('Grad '+sk.rank);
      items.push({
        label:sk.name||'Unbenannt',
        sub:`${rLbl} • ${sk.linkedAttr||'PR'}`,
        badge:fmtSign(b),
        active:w.skillId===sk.id,
        onClick:()=>{
          w.skillId=sk.id;
          if(D.weaponId===w.id){
            D.skillId=sk.id;
            syncDiceFromSheet(); if(D.open) renderDice();
          }
          hooks.renderMain?.(); save();
        }
      });
    });
  }
  openCtxMenu({
    key:`eq-wp-skill:${wId}`,
    title:'Fertigkeit verknüpfen',
    anchorEl,
    align:'left',
    minWidth:250,
    showClose:true,
    items
  });
}
export function openWpAmmoPicker(anchorEl,wId){
  const w=S.weapons.find(x=>x.id===wId); if(!w) return;
  const items=[{
    label:'Keine Munition zugeordnet',
    active:!w.ammoId||!S.ammos.some(a=>a.id===w.ammoId),
    onClick:()=>{
      w.ammoId='';
      invalidateModsCache();
      syncDiceFromSheet();
      hooks.renderMain?.(); if(D.open) renderDice(); save();
    }
  }];
  if(S.ammos.length){
    items.push({sep:true});
    S.ammos.forEach(am=>{
      const dmgSub=`Schnitt ${am.dmgCut} • Durchstoß ${am.dmgPierce} • Einschlag ${am.dmgImpact}`;
      items.push({
        icon:'🎯',
        label:String(am.name||'').trim()||'Unbenannte Munition',
        sub:dmgSub,
        badge:`${am.qty} Stk.`,
        active:w.ammoId===am.id,
        onClick:()=>{
          w.ammoId=am.id;
          invalidateModsCache();
          syncDiceFromSheet();
          hooks.renderMain?.(); if(D.open) renderDice(); save();
        }
      });
    });
  }
  items.push({sep:true});
  items.push({icon:'+',label:'Neue Munition erstellen & zuordnen',action:'quick-new-ammo',dataset:{wid:w.id}});
  items.push({icon:'⚙️',label:'Munitions-Liste bearbeiten',action:'open-ammo-modal',dataset:{wid:w.id}});
  openCtxMenu({
    key:`eq-wp-ammo:${wId}`,
    title:'Munition zuordnen',
    anchorEl,
    align:'left',
    minWidth:260,
    showClose:true,
    items
  });
}
export function openArZonePicker(anchorEl,arId,forceOpen=false){
  const ar=S.armors.find(a=>a.id===arId); if(!ar) return;
  const hzNames=[...new Set(S.hitZones.map(z=>String(z.zone||'').trim()).filter(Boolean))];
  const subZonePairs=[];
  (S.hitZones||[]).forEach(z=>{
    const zn=String(z?.zone||'').trim();
    if(!zn||!Array.isArray(z.subZones)) return;
    z.subZones.forEach(sz=>{
      const sn=String(sz?.zone||'').trim();
      if(sn) subZonePairs.push({main:zn,sub:sn,key:`${zn}: ${sn}`});
    });
  });
  const subKeySet=new Set(subZonePairs.map(p=>p.key.toLowerCase()));
  const customNames=[...new Set([...(ar.extraZones||[]),...(ar.zones||[])])].filter(zn=>zn&&!hzNames.some(h=>h.toLowerCase()===zn.toLowerCase())&&!subKeySet.has(zn.toLowerCase()));
  const toggleZ=zn=>{
    if(!Array.isArray(ar.zones)) ar.zones=[];
    const idx=ar.zones.findIndex(z=>z.toLowerCase()===zn.toLowerCase());
    if(idx>-1) ar.zones.splice(idx,1);
    else ar.zones.push(zn);
    hooks.renderMain?.(); save();
    const freshAnchor=document.querySelector(`[data-action="open-ar-zone-picker"][data-id="${ar.id}"]`);
    openArZonePicker(freshAnchor||anchorEl,ar.id,true);
  };
  const items=[{type:'label',label:'Vollzonen (decken automatisch alle Detailzonen ab)'}];
  hzNames.forEach(zn=>{
    const on=(ar.zones||[]).some(z=>z.toLowerCase()===zn.toLowerCase());
    items.push({label:zn,active:on,badge:on?'✓':'',keepOpen:true,onClick:()=>toggleZ(zn)});
  });
  if(subZonePairs.length){
    items.push({sep:true});
    items.push({type:'label',label:'Detail- / Teilzonen (z. B. nur Gesicht oder Hand)'});
    subZonePairs.forEach(p=>{
      const fullOn=(ar.zones||[]).some(z=>z.toLowerCase()===p.main.toLowerCase());
      const on=(ar.zones||[]).some(z=>z.toLowerCase()===p.key.toLowerCase());
      items.push({label:p.key,sub:fullOn?`Bereits durch Vollzone „${p.main}“ abgedeckt`:'',active:on,badge:on?'✓':(fullOn?'Voll':''),keepOpen:true,onClick:()=>toggleZ(p.key)});
    });
  }
  if(customNames.length){
    items.push({sep:true});
    items.push({type:'label',label:'Eigene Zonen'});
    customNames.forEach(zn=>{
      const on=(ar.zones||[]).some(z=>z.toLowerCase()===zn.toLowerCase());
      items.push({label:zn,active:on,badge:on?'✓':'',keepOpen:true,onClick:()=>toggleZ(zn)});
    });
  }
  openCtxMenu({
    key:`eq-ar-zones:${arId}`,
    title:`Trefferzonen • ${String(ar.name||'').trim()||'Rüstung'}`,
    anchorEl,
    align:'left',
    minWidth:260,
    showClose:true,
    forceOpen,
    items
  });
}
export function openInvSecPicker(anchorEl,itemId){
  const it=S.inventory.find(x=>x.id===itemId); if(!it) return;
  const invSecs=Array.isArray(S.invSections)?S.invSections:[];
  const curSecId=(it.sectionId&&invSecs.some(s=>s.id===it.sectionId))?it.sectionId:'';
  const items=[{
    icon:'🎒',
    label:'Ohne Beutel (Hauptebene)',
    active:!curSecId,
    onClick:()=>{
      it.sectionId='';
      hooks.renderMain?.(); save();
    }
  }];
  const ordered=getOrderedInvSecsForPicker();
  if(ordered.length){
    items.push({sep:true});
    ordered.forEach(({sec,depth})=>{
      const pfx=depth>0?`${'↳ '.repeat(Math.min(depth,3))}`:'';
      items.push({
        icon:'🎒',
        label:`${pfx}${sec.name||'Beutel'}`,
        active:curSecId===sec.id,
        onClick:()=>{
          it.sectionId=sec.id;
          sec.collapsed=false;
          hooks.renderMain?.(); save();
        }
      });
    });
  }
  openCtxMenu({
    key:`eq-inv-sec:${itemId}`,
    title:'Beutel / Sektion zuordnen',
    anchorEl,
    align:'left',
    minWidth:230,
    items
  });
}
export function openInvSecParentPicker(anchorEl,secId){
  const invSecs=Array.isArray(S.invSections)?S.invSections:[];
  const sec=invSecs.find(s=>s.id===secId); if(!sec) return;
  const items=[{
    icon:'🎒',
    label:'Hauptebene (kein Überordner)',
    active:!sec.parentSectionId,
    onClick:()=>{
      sec.parentSectionId='';
      hooks.renderMain?.(); save();
      toast('Beutel auf Hauptebene verschoben');
    }
  }];
  const ordered=getOrderedInvSecsForPicker().filter(({sec:cand})=>canSetSecParent(invSecs,sec.id,cand.id));
  if(ordered.length){
    items.push({sep:true});
    ordered.forEach(({sec:cand,depth})=>{
      const pfx=depth>0?`${'↳ '.repeat(Math.min(depth,3))}`:'';
      items.push({
        icon:'↳',
        label:`${pfx}in: ${cand.name||'Beutel'}`,
        active:sec.parentSectionId===cand.id,
        onClick:()=>{
          if(!canSetSecParent(S.invSections,sec.id,cand.id)){
            toast('⚠️ Zyklus verhindert: Ein Beutel kann nicht in sich selbst oder seinen Unterordner gelegt werden.');
            return;
          }
          sec.parentSectionId=cand.id;
          cand.collapsed=false;
          hooks.renderMain?.(); save();
          toast('Beutel als Unterordner verschachtelt');
        }
      });
    });
  }
  openCtxMenu({
    key:`eq-invsec-parent:${secId}`,
    title:'Übergeordneten Beutel wählen',
    anchorEl,
    align:'right',
    minWidth:240,
    items
  });
}

export function renderEqTagBar(kind,item,tagList,ltype,lbl){
  const usedNames=(item.tags||[]).map(t=>t.name.toLowerCase());
  const avail=(tagList||[]).filter(t=>!usedNames.includes(t.name.toLowerCase()));
  return `<div class="space-y-1.5">
    <div class="flex items-center justify-between gap-2">
      <span class="text-[11px] font-bold t-mut">${lbl}</span>
      <button type="button" data-action="open-list" data-ltype="${ltype}" data-tip="Standardliste „${lbl}“ verwalten &amp; eigene Tags hinzufügen" class="text-[11px] text-acc hover:underline">⚙️ Liste bearbeiten</button>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">
      ${(item.tags||[]).map((tg,ti)=>{
        const isX=hasTagX(tg.name), tip=esc(getTagDesc(tagList,tg.name,tg.x)), baseLbl=String(tg.name).replace(/\(\s*X\s*\)/i,'').trim();
        return `<span id="eqtag_${kind}_${item.id}_${ti}" data-tip="${tip}" class="tag cursor-help py-1 px-2 text-xs">
          <span>${esc(baseLbl)}</span>
          ${isX?`<span class="inline-flex items-center gap-0.5 font-black">(<input data-eqtag-x="${kind}:${item.id}:${ti}" type="text" inputmode="text" value="${esc(tg.x??'1')}" class="inp !py-0 !px-1 w-9 text-center text-[11px] font-black tabular"/>)</span>`:''}
          <button type="button" data-action="rm-eq-tag" data-kind="${kind}" data-id="${item.id}" data-tidx="${ti}" class="hover:text-rose-400 font-black ml-0.5">✕</button>
        </span>`;
      }).join('')}
      <button type="button" data-action="open-eq-tag-picker" data-kind="${kind}" data-id="${item.id}" aria-haspopup="menu" aria-expanded="false" data-tip="Wähle einen Tag aus der alphabetischen Liste (oder füge über ⚙️ eigene hinzu)" class="inp py-1 px-2.5 text-xs font-semibold flex items-center justify-between gap-2 text-left cursor-pointer hover:border-sky-400/70 ${(item.tags||[]).length?'w-auto max-w-full':'w-full'}"><span class="truncate">+ ${lbl} hinzufügen${avail.length?` (${avail.length})`:''}</span><span class="t-mut text-[10px] shrink-0">▾</span></button>
    </div>
  </div>`;
}

export function openEqModPicker(anchorEl,kind,itemId){
  const it=findEqItem(kind,itemId);
  if(!it) return;
  const addMod=(modKind,target,targetLabel,defVal,extra={})=>{
    if(!Array.isArray(it.eqMods)) it.eqMods=[];
    it.eqMods.push({id:uid(),kind:modKind,target,targetLabel:String(targetLabel||''),val:String(defVal),situational:Boolean(extra.situational),sitLabel:String(extra.sitLabel||'').trim()});
    if(kind==='inv'&&!it.linkedEq&&it.equipped!==true) it.equipped=true;
    invalidateModsCache();
    syncDiceFromSheet();
    hooks.renderMain?.();
    if(D.open) renderDice();
    save();
  };
  const statOpts=getEqModStatOptions(S);
  const advDisOpts=getEqModAdvDisOptions(S);
  const items=[];
  items.push({type:'label',label:'☑️ Situativ (Checkbox im Würfelassistenten)'});
  items.push({
    icon:'☑️',
    label:'Situativer Vorteil (Trefferwürfe)',
    badge:'+1V',
    onClick:()=>addMod('adv','scope:hit','Trefferwürfe','1',{situational:true,sitLabel:'Situativ'})
  });
  items.push({
    icon:'☑️',
    label:'Situativer Nachteil (Trefferwürfe)',
    badge:'+1N',
    onClick:()=>addMod('dis','scope:hit','Trefferwürfe','1',{situational:true,sitLabel:'Situativ'})
  });
  items.push({
    icon:'☑️',
    label:'Situativer Vorteil (Alle Proben)',
    badge:'+1V',
    onClick:()=>addMod('adv','scope:all','Alle Proben','1',{situational:true,sitLabel:'Situativ'})
  });
  items.push({
    icon:'☑️',
    label:'Situativer Nachteil (Alle Proben)',
    badge:'+1N',
    onClick:()=>addMod('dis','scope:all','Alle Proben','1',{situational:true,sitLabel:'Situativ'})
  });
  items.push({
    icon:'☑️',
    label:'Situativer Vorteil (Abwehr / Parieren / Blocken)',
    badge:'+1V',
    onClick:()=>addMod('adv','scope:defense','Abwehr / Parieren / Blocken','1',{situational:true,sitLabel:'Situativ'})
  });
  const pushGrouped=(list,groupFilter,hdrLabel,modKind,defVal,icon)=>{
    const grp=list.filter(o=>o.group===groupFilter);
    if(!grp.length) return;
    if(items.length) items.push({sep:true});
    items.push({type:'label',label:hdrLabel});
    grp.forEach(o=>{
      items.push({
        icon,
        label:o.label,
        badge:modKind==='stat'?String(defVal):`+${defVal}N`,
        onClick:()=>addMod(modKind,o.target,o.label,defVal)
      });
    });
  };
  pushGrouped(statOpts,'Bewegung & Sekundärattribute','Sekundärattribute & Bewegung (Wert ±)','stat','-1','⚡');
  pushGrouped(statOpts,'Sekundärattribute','Eigene Ressourcen (Wert ±)','stat','-1','⚡');
  pushGrouped(statOpts,'Schwellenwerte','Verwundungs- & Traumaschwellen (Wert ±)','stat','-1','🩸');
  pushGrouped(statOpts,'Attribute','Attribute (Wert ±)','stat','-1','📊');
  pushGrouped(advDisOpts,'Attribute','Nachteil / Vorteil auf Attribute (umschaltbar)','dis','1','👎');
  pushGrouped(advDisOpts,'Fertigkeiten','Nachteil / Vorteil auf Fertigkeiten (umschaltbar)','dis','1','🎯');
  pushGrouped(advDisOpts,'Kampf & Allgemein','Nachteil / Vorteil im Kampf (umschaltbar)','dis','1','⚔️');
  openCtxMenu({
    key:`eq-mod-picker:${kind}:${itemId}`,
    title:'Modifikator / Situativ hinzufügen',
    anchorEl,
    align:'left',
    minWidth:285,
    showClose:true,
    items
  });
}

export function renderEqModsSummaryPills(item){
  const list=Array.isArray(item?.eqMods)?item.eqMods:[];
  if(!list.length) return '';
  return list.map(m=>{
    const txt=formatEqModShort(m,S);
    const isNeg=m.kind==='dis'||(m.kind==='stat'&&(m.target==='moveBase'?toFlt(m.val,0):toInt(m.val,0))<0);
    const tone=m.situational
      ?(isNeg?'is-warn':'is-info')
      :(isNeg?'is-danger':'is-ok');
    return `<span class="st-eq-badge ${tone} cursor-default">${esc(txt)}</span>`;
  }).join('');
}

export function renderEqModsBlock(kind,item){
  const list=Array.isArray(item?.eqMods)?item.eqMods:[];
  const isActive=kind==='inv'?(!item.linkedEq&&item.equipped===true):(item.equipped!==false);
  const chipsHtml=list.map(m=>{
    const lbl=formatEqModTargetLabel(m,S);
    if(m.kind==='stat'){
      const numVal=m.target==='moveBase'?toFlt(m.val,0):toInt(m.val,0);
      const isNeg=numVal<0, isPos=numVal>0;
      const cls=isNeg?'is-danger':isPos?'is-ok':'';
      return `<span class="st-eq-badge ${cls} py-1 px-1.5 gap-1.5">
        <input data-eqmod-val="${kind}:${item.id}:${m.id}" type="text" inputmode="${m.target==='moveBase'?'decimal':'numeric'}" value="${esc(m.val)}" data-tip="Wert-Modifikator für ${esc(lbl)} (negativ für Malus z. B. -2, positiv für Bonus z. B. +2)" class="inp !py-0 !px-1 w-12 text-center text-[11px] font-bold"/>
        <span class="font-semibold">${esc(lbl)}</span>
        <button type="button" data-action="rm-eq-mod" data-kind="${kind}" data-id="${item.id}" data-mid="${m.id}" aria-label="Modifikator entfernen" data-tip="Modifikator entfernen" class="t-mut hover:opacity-100 opacity-75 inline-flex items-center">${icon('close','w-3 h-3')}</button>
      </span>`;
    }
    const isDis=m.kind==='dis', isSit=Boolean(m.situational);
    const cls=isSit?(isDis?'is-warn':'is-info'):(isDis?'is-danger':'is-ok');
    return `<span class="st-eq-badge ${cls} flex-wrap py-1 px-1.5 gap-1.5">
      <input data-eqmod-val="${kind}:${item.id}:${m.id}" type="text" inputmode="numeric" value="${esc(m.val)}" data-tip="Anzahl ${isDis?'Nachteile':'Vorteile'}" class="inp !py-0 !px-1 w-9 text-center text-[11px] font-bold"/>
      <button type="button" data-action="toggle-eq-mod-kind" data-kind="${kind}" data-id="${item.id}" data-mid="${m.id}" data-tip="Klicken zum Umschalten zwischen Nachteil und Vorteil" class="px-1.5 py-0.5 rounded font-bold text-[10px] cursor-pointer border" style="${isDis?'border-color:var(--st-danger-b);background:var(--st-danger-s);color:var(--st-danger)':'border-color:var(--st-ok-b);background:var(--st-ok-s);color:var(--st-ok)'}">${isDis?'Nachteil':'Vorteil'}</button>
      <button type="button" data-action="toggle-eq-mod-sit" data-kind="${kind}" data-id="${item.id}" data-mid="${m.id}" data-tip="${isSit?'Situativ aktiv: erscheint als wählbare Checkbox im Würfelassistenten – klicken für dauerhaft aktiv':'Dauerhaft aktiv – klicken, um als situative Checkbox im Würfelassistenten anzubieten'}" class="px-1.5 py-0.5 rounded font-semibold text-[10px] cursor-pointer border inline-flex items-center gap-1" style="${isSit?'border-color:var(--st-info-b);background:var(--st-info-s);color:var(--st-info)':'border-color:var(--bdr);background:var(--st-subtle);color:var(--mut)'}">${icon(isSit?'check':'plus','w-3 h-3')}<span>Situativ</span></button>
      ${isSit?`<input data-eqmod-sitlabel="${kind}:${item.id}:${m.id}" type="text" value="${esc(m.sitLabel||'')}" placeholder="Bedingung…" data-tip="Checkbox-Label im Würfelassistenten (z. B. Gegen Untote, Aus Deckung)" class="inp !py-0 !px-1.5 w-28 sm:w-32 text-[11px] font-medium"/>`:''}
      <span class="font-semibold opacity-90">${esc(lbl)}</span>
      <button type="button" data-action="rm-eq-mod" data-kind="${kind}" data-id="${item.id}" data-mid="${m.id}" aria-label="Modifikator entfernen" data-tip="Modifikator entfernen" class="t-mut hover:opacity-100 opacity-75 inline-flex items-center">${icon('close','w-3 h-3')}</button>
    </span>`;
  }).join('');
  return `<div class="pt-2 border-t bdr-line space-y-1.5">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-[11px] font-semibold t-mut">Modifikatoren &amp; Situativ-Optionen ${!isActive&&list.length?'<span style="color:var(--st-warn)">(pausiert – abgelegt)</span>':''}</span>
      <button type="button" data-action="open-eq-mod-picker" data-kind="${kind}" data-id="${item.id}" aria-haspopup="menu" aria-expanded="false" data-tip="Fügt einen Malus/Bonus oder eine situative Würfel-Checkbox hinzu" class="st-wg-btn px-2">${icon('plus','w-3 h-3')}<span>Modifikator</span></button>
    </div>
    ${list.length?`<div class="flex flex-wrap items-center gap-1.5">${chipsHtml}</div>`:''}
  </div>`;
}

export const isTab5PhoneDefault=()=>window.innerWidth<768||isMobileLayout();
export function isTab5EquipNotesCollapsed(){
  const ov=UI.tab5?.equipNotes;
  if(ov!==null&&ov!==undefined) return Boolean(ov);
  return isTab5PhoneDefault();
}
export function isTab5BioGalleryCollapsed(){
  const ov=UI.tab5?.bioGallery;
  if(ov!==null&&ov!==undefined) return Boolean(ov);
  return !(Array.isArray(S.bioImages)&&S.bioImages.length>0)||isTab5PhoneDefault();
}
export function isTab5BioFieldCollapsed(k){
  const map=UI.tab5?.bioFields||{};
  if(Object.prototype.hasOwnProperty.call(map,k)) return Boolean(map[k]);
  return isTab5PhoneDefault();
}
export function getEqItemSiblingInfo(kind,id){
  if(kind==='inv'&&Array.isArray(S.invSections)&&S.invSections.length){
    const it=S.inventory.find(x=>x.id===id);
    if(!it) return {idx:-1,len:0,sibs:[]};
    const secId=(it.sectionId&&S.invSections.some(s=>s.id===it.sectionId))?it.sectionId:'';
    const sibs=S.inventory.filter(x=>((x.sectionId&&S.invSections.some(s=>s.id===x.sectionId))?x.sectionId:'')===secId);
    return {idx:sibs.findIndex(x=>x.id===id),len:sibs.length,sibs};
  }
  const arr={weapon:S.weapons,ammo:S.ammos,armor:S.armors,inv:S.inventory}[kind]||[];
  return {idx:arr.findIndex(x=>x.id===id),len:arr.length,sibs:arr};
}
export function moveEqSecOrder(secKey,dir){
  if(!Array.isArray(S.equipSecOrder)||S.equipSecOrder.length!==4) S.equipSecOrder=[...DEF_EQ_SEC_ORDER];
  const i=S.equipSecOrder.indexOf(secKey), ni=i+Number(dir);
  if(i>-1&&ni>=0&&ni<S.equipSecOrder.length){
    const [it]=S.equipSecOrder.splice(i,1);
    S.equipSecOrder.splice(ni,0,it);
    hooks.renderMain?.(); save();
    return true;
  }
  return false;
}
export function moveEqItemOrder(kind,id,dir){
  if(kind==='inv'&&Array.isArray(S.invSections)&&S.invSections.length){
    const it=S.inventory.find(x=>x.id===id); if(!it) return false;
    const secId=(it.sectionId&&S.invSections.some(s=>s.id===it.sectionId))?it.sectionId:'';
    const sibs=S.inventory.filter(x=>((x.sectionId&&S.invSections.some(s=>s.id===x.sectionId))?x.sectionId:'')===secId);
    const si=sibs.findIndex(x=>x.id===it.id), tSib=sibs[si+Number(dir)];
    if(tSib){
      const i1=S.inventory.indexOf(it),i2=S.inventory.indexOf(tSib);
      S.inventory[i1]=tSib; S.inventory[i2]=it;
      hooks.renderMain?.(); save();
      return true;
    }
    return false;
  }
  const arr={weapon:S.weapons,ammo:S.ammos,armor:S.armors,inv:S.inventory}[kind];
  if(arr){
    const i=arr.findIndex(x=>x.id===id), ni=i+Number(dir);
    if(i>-1&&ni>=0&&ni<arr.length){
      const [it]=arr.splice(i,1);
      arr.splice(ni,0,it);
      hooks.renderMain?.(); save();
      return true;
    }
  }
  return false;
}
export function moveInvSecOrder(secId,dir){
  const sec=(S.invSections||[]).find(s=>s.id===secId); if(!sec) return false;
  const pId=sec.parentSectionId||'', sibs=S.invSections.filter(s=>(s.parentSectionId||'')===pId);
  const si=sibs.findIndex(s=>s.id===sec.id), tSib=sibs[si+Number(dir)];
  if(tSib){
    const i1=S.invSections.indexOf(sec), i2=S.invSections.indexOf(tSib);
    S.invSections[i1]=tSib; S.invSections[i2]=sec;
    hooks.renderMain?.(); save();
    return true;
  }
  return false;
}
export function duplicateEqItem(kind,id){
  const arr={weapon:S.weapons,ammo:S.ammos,armor:S.armors,inv:S.inventory}[kind];
  if(!arr) return false;
  const idx=arr.findIndex(x=>x.id===id);
  if(idx<0) return false;
  const copy=clone(arr[idx]);
  copy.id=uid();
  if(kind==='inv') copy.linkedEq=null;
  if(String(copy.name||'').trim()) copy.name=`${String(copy.name).trim()} (Kopie)`;
  if(Array.isArray(copy.customDmg)) copy.customDmg=copy.customDmg.map(c=>({...c,id:uid()}));
  if(Array.isArray(copy.customProt)) copy.customProt=copy.customProt.map(c=>({...c,id:uid()}));
  if(Array.isArray(copy.eqMods)) copy.eqMods=copy.eqMods.map(m=>({...m,id:uid()}));
  if(kind==='weapon'&&copy.magCfg&&Array.isArray(copy.magCfg.mags)){
    const idMap=new Map();
    copy.magCfg.mags=copy.magCfg.mags.map(m=>{const nid=uid();idMap.set(m.id,nid);return {...m,id:nid};});
    copy.magCfg.activeMagId=idMap.get(copy.magCfg.activeMagId)||copy.magCfg.mags[0]?.id||'';
  }
  arr.splice(idx+1,0,copy);
  if(kind==='weapon'||kind==='armor'||kind==='ammo') syncEquipmentToInventory(S,{forceKeys:[`${kind}:${copy.id}`]});
  invalidateModsCache(); syncDiceFromSheet();
  hooks.renderMain?.(); if(D.open) renderDice(); save();
  toast('📋 Eintrag dupliziert');
  return true;
}
export function deleteEqItem(kind,id){
  UI.confirmDelEqKey='';
  if(UI.eqCardEdit instanceof Set) UI.eqCardEdit.delete(eqCardKey(kind,id));
  if(kind==='weapon'){
    S.weapons=S.weapons.filter(w=>w.id!==id);
    syncEquipmentToInventory(S);
    if(D.weaponId===id){D.weaponId=null;D.wRollCat='Normaler Test';D.sitActive={};applyDiceAutoAdvDis(true);if(D.open)renderDice();}
    hooks.renderMain?.(); save(); return true;
  }
  if(kind==='ammo'){
    S.ammos=S.ammos.filter(a=>a.id!==id);
    S.weapons.forEach(w=>{if(w.ammoId===id)w.ammoId='';});
    purgeDeletedAmmoFromMagazines(id,S);
    syncEquipmentToInventory(S);
    invalidateModsCache(); syncDiceFromSheet();
    hooks.renderMain?.(); if(UI.modal==='ammoList') hooks.renderModal?.(); if(D.open) renderDice(); save(); return true;
  }
  if(kind==='armor'){
    S.armors=S.armors.filter(a=>a.id!==id);
    if(UI.arZoneDrafts) delete UI.arZoneDrafts[id];
    if(D.shieldId===id){D.shieldId=null;D.wRollCat='Normaler Test';D.sitActive={};applyDiceAutoAdvDis(true);}
    syncEquipmentToInventory(S);
    invalidateModsCache(); syncDiceFromSheet();
    hooks.renderMain?.(); if(D.open) renderDice(); save(); return true;
  }
  if(kind==='inv'){
    const it=S.inventory.find(i=>i.id===id);
    if(UI.invInspectId===id) UI.invInspectId='';
    if(it?.linkedEq?.kind&&it.linkedEq.id){
      return deleteEqItem(it.linkedEq.kind,it.linkedEq.id);
    }
    S.inventory=S.inventory.filter(i=>i.id!==id);
    hooks.renderMain?.(); save(); return true;
  }
  return false;
}
export function openEqItemMenu(anchorEl,kind,id,forceOpen=false){
  const it=findEqItem(kind,id); if(!it) return;
  const isSh=kind==='armor'&&isArmorShield(it);
  const defName=isSh?'Schild':({weapon:'Waffe',ammo:'Munition',armor:'Rüstung',inv:'Gegenstand'}[kind]||'Eintrag');
  const titleName=String(it.name||'').trim()||defName;
  const {idx,len}=getEqItemSiblingInfo(kind,id);
  const delKey=`${kind}:${id}`;
  const isDelConfirm=UI.confirmDelEqKey===delKey;
  const lnkSrcObj=it.linkedEq?findEqItem(it.linkedEq.kind,it.linkedEq.id):null;
  const linkedKindLbl=it.linkedEq?(it.linkedEq.kind==='armor'&&isArmorShield(lnkSrcObj)?'Schild':({weapon:'Waffe',armor:'Rüstung',ammo:'Munition'}[it.linkedEq.kind]||'Ausrüstung')):'';
  const items=[];
  if(kind==='weapon'){
    items.push({type:'label',label:'Kampf-Aktionen'});
    items.push({icon:'🎲',label:'Trefferwurf würfeln',action:'roll-weapon',dataset:{id,wcat:'Trefferwurf'}});
    items.push({icon:'🛡️',label:'Parieren würfeln',action:'roll-weapon',dataset:{id,wcat:'Parieren'}});
    items.push({icon:'🧱',label:'Blocken würfeln',action:'roll-weapon',dataset:{id,wcat:'Blocken'}});
    items.push({sep:true});
  }
  if(isSh){
    items.push({type:'label',label:'Kampf-Aktionen'});
    items.push({icon:'🧱',label:'Blocken würfeln',action:'roll-shield',dataset:{id,wcat:'Blocken'}});
    items.push({icon:'⚔️',label:'Schildangriff würfeln',action:'roll-shield',dataset:{id,wcat:'Trefferwurf'}});
    items.push({sep:true});
  }
  if(kind==='inv'&&it.linkedEq){
    items.push({icon:'↗',label:`Zur verknüpften ${linkedKindLbl} springen`,action:'jump-eq-item',dataset:{kind:it.linkedEq.kind,id:it.linkedEq.id}});
    items.push({sep:true});
  }
  items.push({type:'label',label:'Reihenfolge & Organisation'});
  items.push({
    icon:'▲',
    label:'Nach oben verschieben',
    disabled:idx<=0,
    keepOpen:true,
    onClick:()=>{
      if(moveEqItemOrder(kind,id,-1)){
        const fresh=document.querySelector(`[data-action="open-eq-item-menu"][data-kind="${kind}"][data-id="${id}"]`);
        openEqItemMenu(fresh||anchorEl,kind,id,true);
      }
    }
  });
  items.push({
    icon:'▼',
    label:'Nach unten verschieben',
    disabled:idx<0||idx>=len-1,
    keepOpen:true,
    onClick:()=>{
      if(moveEqItemOrder(kind,id,1)){
        const fresh=document.querySelector(`[data-action="open-eq-item-menu"][data-kind="${kind}"][data-id="${id}"]`);
        openEqItemMenu(fresh||anchorEl,kind,id,true);
      }
    }
  });
  if(kind==='armor'){
    items.push({
      icon:'🔄',
      label:isSh?'In normale Rüstung umwandeln':'In Schild umwandeln',
      sub:isSh?'Wechselt zu Körperrüstung mit Trefferzonen':'Fügt Block-Mod, Schildangriff & Fertigkeit hinzu',
      action:'toggle-armor-type',
      dataset:{id}
    });
  }
  if(kind==='inv'&&Array.isArray(S.invSections)&&S.invSections.length){
    const curSec=S.invSections.find(s=>s.id===it.sectionId);
    items.push({
      icon:'🎒',
      label:'Beutel wechseln',
      badge:curSec?(curSec.name||'Beutel'):'Ohne Beutel',
      onClick:()=>{openInvSecPicker(anchorEl,id);}
    });
  }
  items.push({sep:true});
  items.push({type:'label',label:'Darstellung & Medien'});
  items.push({icon:'🏷️',label:'Farb-Badge / Symbol (links)',badge:(it.badgeIcon||it.badgeColor)?(it.badgeIcon||'●'):'',action:'open-eq-color',dataset:{kind,id,cmode:'badge'}});
  items.push({icon:'🎨',label:'Textfarbe (Name)',badge:it.color?'●':'',action:'open-eq-color',dataset:{kind,id,cmode:'text'}});
  items.push({icon:'🪟',label:'Fensterfarbe (Karte)',badge:it.bgColor?'●':'',action:'open-eq-color',dataset:{kind,id,cmode:'bg'}});
  items.push({icon:'🖼️',label:'Bild verwalten',badge:it.img?'Vorhanden':'Neu',action:'pick-item-img',dataset:{kind,id}});
  items.push({sep:true});
  items.push({icon:'📋',label:'Duplizieren',onClick:()=>{duplicateEqItem(kind,id);}});
  items.push({sep:true});
  if(isDelConfirm){
    items.push({
      icon:'⚠️',
      label:'Wirklich löschen? (Bestätigen)',
      sub:linkedKindLbl?`Entfernt „${titleName}“ aus ${linkedKindLbl} & Inventar`:`„${titleName}“ dauerhaft entfernen`,
      danger:true,
      onClick:()=>{deleteEqItem(kind,id);}
    });
    items.push({
      icon:'↩️',
      label:'Löschen abbrechen',
      keepOpen:true,
      onClick:()=>{
        UI.confirmDelEqKey='';
        openEqItemMenu(anchorEl,kind,id,true);
      }
    });
  }else{
    items.push({
      icon:'🗑️',
      label:linkedKindLbl?`Aus ${linkedKindLbl} & Inventar löschen`:'Löschen',
      danger:true,
      keepOpen:true,
      onClick:()=>{
        UI.confirmDelEqKey=delKey;
        openEqItemMenu(anchorEl,kind,id,true);
      }
    });
  }
  openCtxMenu({
    key:`eq-item-menu:${kind}:${id}`,
    title:titleName,
    anchorEl,
    align:'right',
    minWidth:245,
    forceOpen,
    items,
    onClose:()=>{if(UI.confirmDelEqKey===delKey) UI.confirmDelEqKey='';}
  });
}
export function openEqSecMenu(anchorEl,secKey,forceOpen=false){
  const ord=Array.isArray(S.equipSecOrder)&&S.equipSecOrder.length===4?S.equipSecOrder:DEF_EQ_SEC_ORDER;
  const secIdx=ord.indexOf(secKey);
  const meta=S.equipSecMeta?.[secKey]||{collapsed:false,color:'',bgColor:''};
  const secTitles={weapons:'⚔️ Waffen',ammos:'🎯 Munition',armors:'🛡️ Rüstungen',inventory:'🎒 Inventar'};
  const items=[
    {type:'label',label:'Kategorie sortieren'},
    {
      icon:'▲',
      label:'Kategorie nach oben',
      disabled:secIdx<=0,
      keepOpen:true,
      onClick:()=>{
        if(moveEqSecOrder(secKey,-1)){
          const fresh=document.querySelector(`[data-action="open-eq-sec-menu"][data-sec="${secKey}"]`);
          openEqSecMenu(fresh||anchorEl,secKey,true);
        }
      }
    },
    {
      icon:'▼',
      label:'Kategorie nach unten',
      disabled:secIdx<0||secIdx>=ord.length-1,
      keepOpen:true,
      onClick:()=>{
        if(moveEqSecOrder(secKey,1)){
          const fresh=document.querySelector(`[data-action="open-eq-sec-menu"][data-sec="${secKey}"]`);
          openEqSecMenu(fresh||anchorEl,secKey,true);
        }
      }
    },
    {sep:true},
    {type:'label',label:'Darstellung'},
    {icon:'🏷️',label:'Farb-Badge / Symbol (links)',badge:(meta.badgeIcon||meta.badgeColor)?(meta.badgeIcon||'●'):'',action:'open-eqsec-color',dataset:{sec:secKey,cmode:'badge'}},
    {icon:'🎨',label:'Textfarbe der Kategorie',badge:meta.color?'●':'',action:'open-eqsec-color',dataset:{sec:secKey,cmode:'text'}},
    {icon:'🪟',label:'Fensterfarbe der Kategorie',badge:meta.bgColor?'●':'',action:'open-eqsec-color',dataset:{sec:secKey,cmode:'bg'}},
    {icon:meta.collapsed?'▾':'▸',label:meta.collapsed?'Kategorie ausklappen':'Kategorie einklappen',action:'toggle-eqsec-collapse',dataset:{sec:secKey}},
    {sep:true},
    {type:'label',label:'Verwaltung'}
  ];
  if(secKey==='weapons'){
    items.push({icon:'⚙️',label:'Waffeneigenschaften verwalten',badge:String(S.weaponTagList.length),action:'open-list',dataset:{ltype:'weaponTags'}});
  }else if(secKey==='ammos'){
    items.push({icon:'📋',label:'Munitionsliste öffnen',badge:String(S.ammos.length),action:'open-ammo-modal',dataset:{wid:''}});
    items.push({icon:'⚙️',label:'Munitions-Tags verwalten',badge:String(S.ammoTagList.length),action:'open-list',dataset:{ltype:'ammoTags'}});
  }else if(secKey==='armors'){
    items.push({icon:'⚙️',label:'Rüstungs-Tags verwalten',badge:String(S.armorTagList.length),action:'open-list',dataset:{ltype:'armorTags'}});
  }else if(secKey==='inventory'){
    items.push({icon:'🎒',label:'Neuen Beutel / Sektion erstellen',action:'add-inv-section'});
    if(Array.isArray(S.invSections)&&S.invSections.length){
      items.push({icon:'▸',label:'Alle Beutel einklappen',action:'collapse-all-inv',dataset:{val:'1'}});
      items.push({icon:'▾',label:'Alle Beutel ausklappen',action:'collapse-all-inv',dataset:{val:'0'}});
    }
  }
  openCtxMenu({
    key:`eq-sec-menu:${secKey}`,
    title:secTitles[secKey]||'Kategorie',
    anchorEl,
    align:'right',
    minWidth:245,
    forceOpen,
    items
  });
}
export function openInvSecMenu(anchorEl,secId,forceOpen=false){
  const invSecs=Array.isArray(S.invSections)?S.invSections:[];
  const sec=invSecs.find(s=>s.id===secId); if(!sec) return;
  const pId=sec.parentSectionId||'';
  const sibs=invSecs.filter(s=>(s.parentSectionId||'')===pId);
  const sIdx=sibs.findIndex(s=>s.id===secId);
  const secItems=S.inventory.filter(it=>it.sectionId===sec.id);
  const isDelConfirm=UI.confirmDelInvSecId===secId;
  const curPar=sec.parentSectionId?invSecs.find(s=>s.id===sec.parentSectionId):null;
  const items=[
    {type:'label',label:'Beutel sortieren & verschachteln'},
    {
      icon:'▲',
      label:'Beutel nach oben',
      disabled:sIdx<=0,
      keepOpen:true,
      onClick:()=>{
        if(moveInvSecOrder(secId,-1)){
          const fresh=document.querySelector(`[data-action="open-invsec-menu"][data-id="${secId}"]`);
          openInvSecMenu(fresh||anchorEl,secId,true);
        }
      }
    },
    {
      icon:'▼',
      label:'Beutel nach unten',
      disabled:sIdx<0||sIdx>=sibs.length-1,
      keepOpen:true,
      onClick:()=>{
        if(moveInvSecOrder(secId,1)){
          const fresh=document.querySelector(`[data-action="open-invsec-menu"][data-id="${secId}"]`);
          openInvSecMenu(fresh||anchorEl,secId,true);
        }
      }
    }
  ];
  if(invSecs.length>1){
    items.push({
      icon:'↳',
      label:'Übergeordneten Beutel wählen',
      badge:curPar?(curPar.name||'Beutel'):'Hauptebene',
      onClick:()=>{openInvSecParentPicker(anchorEl,secId);}
    });
  }
  items.push({sep:true});
  items.push({icon:'➕',label:'Unterordner erstellen',action:'add-inv-section',dataset:{parent:secId}});
  if(secItems.length>1){
    items.push({icon:'⇅',label:'Gegenstände A–Z sortieren',action:'sort-invsec-az',dataset:{id:secId}});
  }
  items.push({sep:true});
  items.push({type:'label',label:'Darstellung'});
  items.push({icon:'🏷️',label:'Farb-Badge / Symbol (links)',badge:(sec.badgeIcon||sec.badgeColor)?(sec.badgeIcon||'●'):'',action:'open-invsec-color',dataset:{id:secId,cmode:'badge'}});
  items.push({icon:'🎨',label:'Textfarbe des Beutels',badge:sec.color?'●':'',action:'open-invsec-color',dataset:{id:secId,cmode:'text'}});
  items.push({icon:'🪟',label:'Fensterfarbe des Beutels',badge:sec.bgColor?'●':'',action:'open-invsec-color',dataset:{id:secId,cmode:'bg'}});
  items.push({sep:true});
  if(isDelConfirm){
    items.push({
      icon:'⚠️',
      label:'Beutel wirklich löschen? (2/2)',
      sub:'Gegenstände & Unterordner bleiben erhalten',
      danger:true,
      action:'confirm-del-invsec',
      dataset:{id:secId}
    });
    items.push({
      icon:'↩️',
      label:'Löschen abbrechen',
      keepOpen:true,
      onClick:()=>{
        UI.confirmDelInvSecId=null;
        openInvSecMenu(anchorEl,secId,true);
      }
    });
  }else{
    items.push({
      icon:'🗑️',
      label:'Beutel löschen',
      sub:'Gegenstände & Unterordner bleiben erhalten',
      danger:true,
      keepOpen:true,
      onClick:()=>{
        UI.confirmDelInvSecId=secId;
        openInvSecMenu(anchorEl,secId,true);
      }
    });
  }
  openCtxMenu({
    key:`eq-invsec-menu:${secId}`,
    title:`🎒 ${String(sec.name||'').trim()||'Beutel'}`,
    anchorEl,
    align:'right',
    minWidth:250,
    forceOpen,
    items,
    onClose:()=>{if(UI.confirmDelInvSecId===secId) UI.confirmDelInvSecId=null;}
  });
}
export function renderEqItemMenuBtn(kind,id){
  return `<button type="button" data-action="open-eq-item-menu" data-kind="${kind}" data-id="${id}" aria-haspopup="menu" aria-expanded="false" aria-label="Aktionen" data-tip="Weitere Aktionen (Farben, Bild, Sortieren, Duplizieren, Löschen)" class="st-wg-btn is-icon">${icon('moreVertical','w-3.5 h-3.5')}</button>`;
}
export function renderEqMiniThumb(kind,id,imgUrl){
  if(!imgUrl) return '';
  const safeUrl=safeImgUrl(imgUrl);
  if(!safeUrl) return '';
  return `<div role="button" tabindex="0" data-action="pick-item-img" data-kind="${esc(kind)}" data-id="${esc(id)}" data-tip="Bild-Aktionen öffnen (ändern, Großansicht, herunterladen oder entfernen)" class="w-8 h-8 rounded-lg overflow-hidden border bdr-acc bg-acc-soft shrink-0 cursor-pointer hover:opacity-90 transition-opacity p-0"><img src="${esc(safeUrl)}" alt="Gegenstand" class="w-full h-full object-cover"/></div>`;
}

export function renderEqStatEvalBadge(attrName,attrVal,ev,isBlockMod=false){
  if(!ev||!ev.isFormula){
    return `<div ${attrName}="${esc(attrVal)}" class="hidden"></div>`;
  }
  if(ev.ok){
    const disp=isBlockMod?(ev.val>0?'+'+ev.val:String(ev.val)):ev.formatted;
    const tip=`Formel: ${ev.expr}\nRechnung: ${ev.breakdown}`;
    return `<div ${attrName}="${esc(attrVal)}" data-tip="${esc(tip).replace(/\n/g,'&#10;')}" class="mt-0.5 text-[10px] font-bold text-center tabular truncate cursor-help" style="color:var(--st-info)">= ${esc(disp)}</div>`;
  }
  return `<div ${attrName}="${esc(attrVal)}" data-tip="${esc(ev.error||'Ungültige Formel')}" class="mt-0.5 text-[10px] font-bold text-center truncate cursor-help" style="color:var(--st-danger)">Formel-Fehler</div>`;
}

export function renderEqCustomValBoxes(kind,itemId,list,delAct,M=null){
  const phVal=kind==='armor'?'0':'-';
  const allowDyn=(kind==='armor'||kind==='armorDmg');
  const dynPrefix=kind==='armor'?'customProt':'customDmg';
  return (Array.isArray(list)?list:[]).map(cv=>{
    const ev=allowDyn?evalEqStatVal(cv.val,M,S):null;
    const boxStyle=ev?.isFormula?(ev.ok?'border-color:var(--st-info-b);background:var(--st-info-s)':'border-color:var(--st-danger-b);background:var(--st-danger-s)'):'';
    return `<div class="st-eq-stat-box flex flex-col gap-1"${boxStyle?` style="${boxStyle}"`:''}>
    <div class="flex items-center gap-1 min-w-0">
      <input data-eqcv="${kind}:${itemId}:${cv.id}:label" type="text" value="${esc(cv.label)}" placeholder="z.B. Energie" data-tip="Bezeichnung des benutzerdefinierten Werts (z.B. Energie, Feuer)" class="inp-line w-full min-w-0 text-center text-[11px] font-semibold !py-0 !px-0.5 leading-tight"/>
      ${allowDyn?`<button type="button" data-action="open-eq-dyn" data-id="${itemId}" data-field="${dynPrefix}:${cv.id}" aria-label="Dynamische Skalierung" data-tip="Dynamische Skalierung für diesen Wert einstellen (z. B. WK/10)" class="t-mut hover:opacity-100 opacity-80 inline-flex items-center px-0.5 shrink-0 cursor-pointer"${ev?.isFormula?' style="color:var(--st-info)"':''}>${icon('sliders','w-3 h-3')}</button>`:''}
      <button type="button" data-action="${delAct}" data-id="${itemId}" data-cvid="${cv.id}" aria-label="Zusatzwert entfernen" data-tip="Zusatzwert entfernen" class="t-mut hover:opacity-100 opacity-75 inline-flex items-center px-0.5 shrink-0 cursor-pointer">${icon('close','w-3 h-3')}</button>
    </div>
    <input data-eqcv="${kind}:${itemId}:${cv.id}:val" type="text" inputmode="text" value="${esc(cv.val)}" placeholder="${phVal}" class="inp w-full min-w-0 text-center font-bold py-1 px-1.5 text-xs"/>
    ${allowDyn?renderEqStatEvalBadge('data-eqcv-eval',`${kind}:${itemId}:${cv.id}`,ev):''}
  </div>`;
  }).join('');
}
export function renderAddWeaponDropdown(ddKey,btnCls='btn',alignRight=false){
  return `<button type="button" data-action="open-add-weapon-menu" data-ddkey="${esc(ddKey)}" data-align="${alignRight?'right':'left'}" aria-haspopup="menu" aria-expanded="false" class="${btnCls}">${icon('plus','w-3.5 h-3.5')}<span>Waffe</span>${icon('chevronDown','w-3 h-3')}</button>`;
}
export function renderAddArmorDropdown(ddKey,btnCls='btn',alignRight=false,label='Rüstung'){
  const cleanLbl=String(label||'Rüstung').replace(/[🛡️+\s▾]+/g,'').trim()||'Rüstung';
  return `<button type="button" data-action="open-add-armor-menu" data-ddkey="${esc(ddKey)}" data-align="${alignRight?'right':'left'}" aria-haspopup="menu" aria-expanded="false" class="${btnCls}">${icon('plus','w-3.5 h-3.5')}<span>${esc(cleanLbl)}</span>${icon('chevronDown','w-3 h-3')}</button>`;
}
export function renderWeaponRollBtns(w,wm,compact=false){
  const M=calcActiveMods(), wSub=getWeaponSubtype(w.wType), wRaw=String(w.name||'').trim()||wSub.label;
  const dwPair=getDualWieldPair(w,S);
  const poolBreak=`${wm.attrKey} ${wm.attrVal}${wm.sk?` ${fmtSign(wm.skBonus)} (${wm.sk.name})`:' + 0 (ohne Fertigkeit)'} = ${wm.pool}`;
  const wTip=cat=>{const ad=getAdvDisForContext({weaponId:w.id,wRollCat:cat,skillId:wm.sk?.id||null,attrKey:wm.attrKey},M),al=fmtAdvSrcLines(ad.src),cl=(ad.critSrc||[]).map(c=>`• ${c.srcName}: Kritische Ziffer +${c.val}`).join('\n'),sl=(ad.sitOptions||[]).map(s=>`• [Situativ] ${s.sitLabel}: ${s.reduceDis?'-'+s.reduceDis+'N':s.adv?'+'+s.adv+'V':'+'+s.dis+'N'}${s.counterNote?' ('+s.counterNote+')':''}`).join('\n');return esc(`${cat} mit ${wRaw} starten\nPool: ${poolBreak}${cat==='Blocken'&&wm.hasBlock?'\nTag Blockfähig aktiv (1-Wurf-Blocken: bei erfolgreichem Block statisch 3 EG ohne Krit)':''}${al?'\n'+al:''}${cl?'\n'+cl:''}${sl?'\n'+sl:''}`);};
  const dwBtnHtml=dwPair.active?(()=>{
    const mNm=String(dwPair.mainWeapon.name||'').trim()||getWeaponSubtype(dwPair.mainWeapon.wType).label;
    const oNm=String(dwPair.offWeapon.name||'').trim()||getWeaponSubtype(dwPair.offWeapon.wType).label;
    return `<button type="button" data-action="roll-weapon-dual" data-id="${dwPair.mainWeapon.id}" data-tip="${esc(`Beidhändiger Angriff mit beiden ausgerüsteten Waffen:\n• HH (+1N): ${mNm}\n• NH (+2N): ${oNm}`)}" class="btn ${compact?'py-1 px-2 text-xs':'py-1.5 px-2.5 text-xs'} font-bold whitespace-nowrap" style="border-color:var(--st-danger-b);background:var(--st-danger-s);color:var(--st-danger)">${icon('sword','w-3.5 h-3.5')}<span>Beidhändig</span></button>`;
  })():'';
  return `<div class="flex flex-wrap items-center gap-1.5 tabular w-full sm:w-auto sm:inline-flex sm:shrink-0 max-w-full">
    <button type="button" data-action="roll-weapon" data-id="${w.id}" data-wcat="Trefferwurf" data-tip="${wTip('Trefferwurf')}" class="btn btn-pri ${compact?'py-1 px-2.5 text-xs':'py-1.5 px-3 text-xs'} font-bold whitespace-nowrap">${icon('dice','w-3.5 h-3.5')}<span>Trefferwurf</span><span class="px-1.5 py-0.5 rounded text-[11px] font-bold" style="background:rgba(0,0,0,.2)">${wm.pool}</span></button>
    ${dwBtnHtml}
    <div class="inline-flex items-center rounded-lg border bdr-acc bg-acc-soft overflow-hidden shrink-0 max-w-full" role="group">
      <button type="button" data-action="roll-weapon" data-id="${w.id}" data-wcat="Parieren" data-tip="${wTip('Parieren')}" class="px-2 ${compact?'py-1':'py-1.5'} text-[11px] font-semibold text-acc hover:opacity-100 opacity-90 transition-opacity cursor-pointer whitespace-nowrap inline-flex items-center gap-1">${icon('shield','w-3 h-3')}<span>Parieren</span></button>
      <span class="w-px self-stretch" style="background:var(--accB)"></span>
      <button type="button" data-action="roll-weapon" data-id="${w.id}" data-wcat="Blocken" data-tip="${wTip('Blocken')}" class="px-2 ${compact?'py-1':'py-1.5'} text-[11px] font-semibold cursor-pointer whitespace-nowrap inline-flex items-center gap-1" style="${wm.hasBlock?'color:var(--st-ok);background:var(--st-ok-s)':'color:var(--accT);opacity:.85'}">${icon('shield','w-3 h-3')}<span>Blocken</span></button>
    </div>
  </div>`;
}
export function renderDmgTypePickerBar(kind,item,customArr=[]){
  const cur=normDmgType(item?.dmgType);
  const actName=kind==='ammo'?'set-am-dmgtype':'set-wp-dmgtype';
  const autoLbl=kind==='ammo'?'Wie Waffe':'Auto';
  const title=kind==='ammo'?'Schadenstyp (Munition):':'Schadenstyp (Waffe):';
  const tip=kind==='ammo'
    ?'Legt den Schadenstyp dieser Munition fest (überschreibt bei Fernkampfwaffen die Waffen-Einstellung).'
    :'Legt den Standard-Schadenstyp dieser Fernkampfwaffe fest (wird ggf. von der aktiven Munition überschrieben).';
  const opts=[
    {k:'',l:autoLbl},
    {k:'cut',l:'Schnitt'},
    {k:'pierce',l:'Durchstoß'},
    {k:'impact',l:'Einschlag'}
  ];
  (Array.isArray(customArr)?customArr:[]).forEach(cv=>{
    const lbl=String(cv?.label||'').trim();
    if(!lbl) return;
    const ck=`custom:${lbl.toLowerCase()}`;
    if(!opts.some(o=>o.k===ck)) opts.push({k:ck,l:lbl});
  });
  return `<div class="flex flex-wrap items-center gap-1.5 pt-1" data-tip="${esc(tip)}">
    <span class="text-[10px] font-extrabold t-mut uppercase tracking-wider shrink-0">${title}</span>
    <div class="flex flex-wrap items-center gap-1">
      ${opts.map(o=>`<button type="button" data-action="${actName}" data-id="${esc(item.id)}" data-dmgtype="${esc(o.k)}" class="btn py-0.5 px-2 text-[11px] font-extrabold ${cur===o.k?'btn-pri':'opacity-80 hover:opacity-100'}">${esc(o.l)}</button>`).join('')}
    </div>
  </div>`;
}
export function renderBlockZoneFieldHtml(kind,item){
  const isMulti=kind==='armor';
  const cur=String(item?.blockZone||'').trim();
  const eff=getEffectiveBlockZoneLabel(item);
  const inpAttr=kind==='weapon'?`data-wpf="${esc(item.id)}:blockZone"`:`data-arf="${esc(item.id)}:blockZone"`;
  if(isMulti){
    const noPrimary=hasNoPrimaryBlockZone(item);
    const selZones=getShieldBlockZones(item);
    const selLow=new Set(selZones.map(z=>z.toLowerCase()));
    const hzZones=(S.hitZones||[]).map(z=>String(z?.zone||'').trim()).filter(Boolean);
    const basePresets=['Kopf','Rumpf','Arm links','Arm rechts','Arm links: Hand','Arm rechts: Hand','Bein links','Bein rechts'];
    const presets=[], pSeen=new Set();
    [...hzZones,...basePresets].forEach(z=>{
      const low=z.toLowerCase();
      if(pSeen.has(low)) return;
      pSeen.add(low);
      presets.push(z);
    });
    return `<div class="p-2 rounded-xl border space-y-1.5 min-w-0" style="border-color:var(--st-info-b);background:var(--st-info-s)">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <label class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider" style="color:var(--st-info)" data-tip="Mehrere Blockzonen gleichzeitig auswählbar. Wenn Schaden durch den Block kommt, wird bei 2+ Zonen automatisch ausgewürfelt, welche Zone getroffen wird. Leer = Standard „Arm / Hand“. Alternativ kann „Keine primäre Blockzone“ für normalen W100-Trefferwurf auf alle Zonen aktiviert werden.">${icon('shield','w-3 h-3 shrink-0')}<span>Blockzonen</span> <span class="normal-case font-semibold opacity-85">(aktiv: ${esc(eff)})</span></label>
        <div class="flex items-center gap-1.5">
          <span class="text-[10px] t-mut">Mehrfachauswahl</span>
          ${(selZones.length||noPrimary)?`<button type="button" data-action="set-block-zone" data-kind="armor" data-id="${esc(item.id)}" data-zone="" data-tip="Blockzonen zurücksetzen auf Standard „Arm / Hand“" class="text-[10px] font-bold hover:underline cursor-pointer" style="color:var(--st-warn)">↺ Std</button>`:''}
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="toggle-shield-no-blockzone" data-id="${esc(item.id)}" aria-pressed="${noPrimary?'true':'false'}" data-tip="Deaktiviert die primäre Blockzone: Bei Durchschlag wird wie im Würfelassistent üblich ein normaler W100-Trefferwurf auf alle Trefferzonen gleichzeitig gewürfelt." class="btn py-1 px-2 text-[11px] font-bold ${noPrimary?'btn-pri':'opacity-85 hover:opacity-100'}">${noPrimary?icon('check','w-3 h-3'):''}${icon('dice','w-3.5 h-3.5')}<span>Keine primäre Blockzone (alle Zonen)</span></button>
      </div>
      ${noPrimary?`<div class="text-[10px] font-semibold rounded-lg px-2 py-1 border" style="color:var(--st-warn);background:var(--st-warn-s);border-color:var(--st-warn-b)"><strong>Keine primäre Blockzone aktiv:</strong> Beim Blocken wird keine feste Blockzone erzwungen – ein normaler W100-Trefferwurf auf alle Zonen gleichzeitig entscheidet bei Durchschlag.</div>`:''}
      <div class="flex flex-wrap items-center gap-1 ${noPrimary?'opacity-55':''}">
        ${presets.map(z=>{
          const isSel=!noPrimary&&selLow.has(z.toLowerCase());
          return `<button type="button" data-action="toggle-block-zone" data-kind="armor" data-id="${esc(item.id)}" data-zone="${esc(z)}" class="btn py-0.5 px-2 text-[10px] font-bold ${isSel?'btn-pri':'opacity-80 hover:opacity-100'}">${isSel?icon('check','w-3 h-3'):''}<span>${esc(z)}</span></button>`;
        }).join('')}
      </div>
      ${!noPrimary&&selZones.length>1?`<div class="text-[10px] font-semibold rounded-lg px-2 py-1 border" style="color:var(--st-info);background:var(--surf2);border-color:var(--st-info-b)"><strong>${selZones.length} Blockzonen gewählt:</strong> Beim Blocken wird ausgewürfelt, welche dieser Zonen getroffen wird, falls Schaden durchkommt.</div>`:''}
      <input ${inpAttr} type="text" value="${esc(cur)}" placeholder="${noPrimary?'Keine primäre Blockzone aktiv (Eingabe aktiviert feste Zone)...':'Arm / Hand (Standard) oder mehrere per Komma trennen...'}" class="inp w-full text-xs font-bold py-1 px-2 ${noPrimary?'opacity-65':''}"/>
    </div>`;
  }
  const presets=[
    {val:'',lbl:'Arm / Hand (Std)'},
    {val:'Arm links',lbl:'Arm links'},
    {val:'Arm rechts',lbl:'Arm rechts'},
    {val:'Arm links: Hand',lbl:'Arm links: Hand'},
    {val:'Arm rechts: Hand',lbl:'Arm rechts: Hand'},
    {val:'Rumpf',lbl:'Rumpf'}
  ];
  return `<div class="p-2 rounded-xl border space-y-1.5 min-w-0" style="border-color:var(--st-info-b);background:var(--st-info-s)">
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <label class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider" style="color:var(--st-info)" data-tip="Trefferzone, die bei einem Block mit diesem Gegenstand getroffen wird (überschreibt die zufällige Trefferzone). Leer = Standard „Arm / Hand“.">${icon('shield','w-3 h-3 shrink-0')}<span>Blockzone</span> <span class="normal-case font-semibold opacity-85">(aktiv: ${esc(eff)})</span></label>
      <span class="text-[10px] t-mut">Freitext oder Schnellwahl</span>
    </div>
    <input ${inpAttr} type="text" value="${esc(cur)}" placeholder="Arm / Hand (Standard)" class="inp w-full text-xs font-bold py-1 px-2"/>
    <div class="flex flex-wrap items-center gap-1">
      ${presets.map(p=>{
        const isSel=cur.toLowerCase()===p.val.toLowerCase();
        return `<button type="button" data-action="set-block-zone" data-kind="${esc(kind)}" data-id="${esc(item.id)}" data-zone="${esc(p.val)}" class="btn py-0.5 px-2 text-[10px] font-bold ${isSel?'btn-pri':'opacity-80 hover:opacity-100'}">${esc(p.lbl)}</button>`;
      }).join('')}
    </div>
  </div>`;
}
export function renderWeaponCard(w,idx,len,opts={}){
  const localEdit=Boolean(opts?.localEdit);
  const M=calcActiveMods(), wm=getWeaponRollMeta(w,M), dw=getWeaponDualWieldInfo(w,S);
  const wSub=getWeaponSubtype(w.wType), isRng=w.wType==='ranged', isEq=w.equipped!==false;
  const hasMags=hasActiveMagazines(w);
  const magInfo=hasMags?getWeaponNextShotInfo(w,S):null;
  const linkedAmmo=isRng&&w.ammoId?S.ammos.find(a=>a.id===w.ammoId):null;
  const effAmmo=isRng?(magInfo?.ammo||linkedAmmo||null):null;
  const meleeAttrDmg=!isRng?getMeleeAttrDmgType(wm.attrKey):'';
  const rngEffDmgKey=isRng?(normDmgType(effAmmo?.dmgType)||normDmgType(w.dmgType)):'';
  const rngEffDmgLbl=rngEffDmgKey?getDmgTypeLabel(rngEffDmgKey,[...(w.customDmg||[]),...(effAmmo?.customDmg||[])]):'';
  const dmgTypePillHtml=!isRng
    ?(meleeAttrDmg?`<span class="st-eq-badge is-acc" data-tip="Nahkampfwaffen bestimmen den Schadenstyp über ihr Attribut: ST = Einschlag, PR = Durchstoß, GW = Schnitt">${wm.attrKey} → ${esc(getDmgTypeLabel(meleeAttrDmg))}</span>`:'')
    :(rngEffDmgLbl?`<span class="st-eq-badge is-warn" data-tip="${normDmgType(effAmmo?.dmgType)?'Schadenstyp vorgegeben durch aktive Munition':'Standard-Schadenstyp dieser Fernkampfwaffe'}">${normDmgType(effAmmo?.dmgType)?'Munition':'Waffe'} → ${esc(rngEffDmgLbl)}</span>`:'');
  const colStyle=w.color?`style="color:${esc(w.color)}"`:'', winStyle=cardColorStyle(w);
  const wRaw=String(w.name||'').trim()||wSub.label;
  const hdrDwTip=dw.isDualWield
    ?`\nBeidhändig bereit (${dw.label}): Einzel ${dw.singleDis?`+${dw.singleDis}N`:'0N'} · Beidhändig +${dw.dualDis}N`
    :(dw.isOffHand?`\nNebenhand: +1 Nachteil auf Trefferwürfe`:'');
  const hdrRollTip=esc(`Trefferwurf mit ${wRaw} starten (Pool: ${wm.attrKey} ${wm.attrVal}${wm.sk?` ${fmtSign(wm.skBonus)}`:''} = ${wm.pool}${hdrDwTip})`);
  const hdrRow=`<div class="flex items-center gap-1.5 min-w-0">
    <button type="button" data-action="toggle-eqitem-collapse" data-kind="weapon" data-id="${w.id}" aria-label="${w.collapsed?'Waffe ausklappen':'Waffe einklappen'}" data-tip="${w.collapsed?'Waffe ausklappen':'Waffe einklappen'}" aria-expanded="${!w.collapsed}" class="st-wg-btn is-icon">${icon(w.collapsed?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>
    <span draggable="true" data-drag-eqitem="weapon:${w.id}" data-tip="Ziehen zum Sortieren" class="st-inv-drag">${icon('grip','w-3.5 h-3.5')}</span>
    ${renderItemBadgeHtml(w)}
    ${renderEqMiniThumb('weapon',w.id,w.img)}
    <input data-wpf="${w.id}:name" type="text" value="${esc(w.name)}" ${colStyle} placeholder="Waffenname..." class="inp-line flex-1 min-w-0 text-sm font-bold"/>
    <button type="button" data-action="toggle-wp-eq" data-id="${w.id}" data-tip="Waffe an-/ablegen (steuert Fertigkeits-Gegencheck, Mehrhändigkeit &amp; aktive Ausrüstungs-Modifikatoren)" class="st-wg-btn px-2 whitespace-nowrap ${isEq?'is-active':''}">${icon(isEq?'check':'minus','w-3 h-3')}<span class="hidden sm:inline">${isEq?'Angelegt':'Abgelegt'}</span></button>
    <button type="button" data-action="roll-weapon" data-id="${w.id}" data-wcat="Trefferwurf" data-tip="${hdrRollTip}" class="btn btn-pri h-[26px] py-0 px-2 text-xs font-bold shrink-0 tabular whitespace-nowrap">${icon('dice','w-3.5 h-3.5')}<span>${wm.pool}</span></button>
    ${localEdit?eqCardEditBtn('weapon',w.id,true):''}
    ${renderEqItemMenuBtn('weapon',w.id)}
  </div>`;
  const wPool=normDmgPool(w.dmgPool);
  const wPoolBadge=wPool==='mlp'?'<span class="st-eq-badge is-mlp">mLP</span>'
    :wPool==='both'?'<span class="st-eq-badge is-acc">LP+mLP</span>'
    :wPool==='ap'?'<span class="st-eq-badge is-warn">AP</span>'
    :wPool==='map'?'<span class="st-eq-badge is-info">mAP</span>'
    :wPool==='ap_map'?'<span class="st-eq-badge is-info">AP+mAP</span>':'';
  const handTip=isEq?'':' data-tip="Gespeicherte Hand-Konfiguration (erst wirksam, wenn Waffe angelegt ist)"';
  const handMute=isEq?'':' opacity-60';
  const handBadge=w.hand==='main'
    ?`<span class="st-eq-badge is-acc${handMute}"${handTip}>Haupthand</span>`
    :w.hand==='off'
      ?`<span class="st-eq-badge is-warn${handMute}"${handTip}>Nebenhand</span>`
      :(w.hand==='both'||w.grip==='2h')
        ?`<span class="st-eq-badge is-acc${handMute}"${handTip}>Zweihändig</span>`
        :w.hand==='none'
          ?`<span class="st-eq-badge${handMute}"${handTip}>0 Hände</span>`
          :(w.grip==='1h'?`<span class="st-eq-badge${handMute}"${handTip}>Einhändig</span>`:'');
  const dwBadge=dw.isDualWield
    ?`<span class="st-eq-badge is-warn" data-tip="2+ einhändige Waffen angelegt → Beidhändiger Kampf im Würfelassistenten wählbar (Einzel: ${dw.singleDis?`+${dw.singleDis}N`:'0N'} · Beidhändig: +${dw.dualDis}N)">Beidhändig (${dw.role==='off'?'NH +1N/+2N':'HH 0N/+1N'})</span>`
    :(dw.isOffHand?`<span class="st-eq-badge is-warn" data-tip="Angriffe mit der Nebenhand haben +1 Nachteil">+1N Nebenhand</span>`:'');
  if(w.collapsed){
    return `<div data-eqitem="weapon:${w.id}" class="st-eq-card ${isEq?'':'is-off'}" ${winStyle}>
      ${hdrRow}
      <div class="flex flex-wrap items-center gap-1.5 tabular min-w-0">
        <span class="st-eq-badge">${icon(isRng?'crosshair':'sword','w-3 h-3')}<span>${esc(wSub.label)}</span></span>
        ${wPoolBadge}
        ${dmgTypePillHtml}
        ${wm.hasBlock?`<span class="st-eq-badge is-info" data-tip="Blockzone bei Block mit dieser Waffe">${icon('shield','w-3 h-3')}<span>Block: ${esc(getEffectiveBlockZoneLabel(w))}</span></span>`:''}
        ${handBadge}
        ${dwBadge}
        <span class="st-eq-badge max-w-full whitespace-normal break-words">Schnitt ${esc(w.dmgCut)} · Durchstoß ${esc(w.dmgPierce)} · Einschlag ${esc(w.dmgImpact)}${fmtCustomValSummarySuffix(w.customDmg)}</span>
        ${magInfo
          ?`<span class="st-eq-badge ${magInfo.count===0?'is-danger':'is-warn'}">${icon('package','w-3 h-3')}<span>${esc(magInfo.mag?.name||'Mag.')}: ${magInfo.count}/${magInfo.cap}${magInfo.ammo?` · ${magInfo.isOverride?'★ ':''}${esc(magInfo.ammo.name||'Mun.')}`:''}</span></span>`
          :(linkedAmmo?`<span class="st-eq-badge is-warn">${icon('crosshair','w-3 h-3')}<span data-linked-ammo-name="${linkedAmmo.id}">${esc(linkedAmmo.name||'Munition')}</span>: <span data-linked-ammo-qty="${linkedAmmo.id}">${linkedAmmo.qty}</span></span>`:'')}
        ${renderEqModsSummaryPills(w)}
      </div>
    </div>`;
  }
  return `<div data-eqitem="weapon:${w.id}" class="st-eq-card ${isEq?'':'is-off'}" ${winStyle}>
    ${hdrRow}
    <div class="pt-2 border-t bdr-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
      <div class="min-w-0">
        <label class="st-inv-insp-lbl">WAFFENTYP</label>
        <button type="button" data-action="open-wp-type-picker" data-id="${w.id}" aria-haspopup="menu" aria-expanded="false" class="inp w-full py-1.5 px-2 text-xs font-semibold flex items-center justify-between gap-2 text-left cursor-pointer"><span class="inline-flex items-center gap-1.5 truncate">${icon(isRng?'crosshair':'sword','w-3.5 h-3.5')}<span class="truncate">${esc(wSub.label)}</span></span><span class="t-mut shrink-0">${icon('chevronDown','w-3 h-3')}</span></button>
      </div>
      <div class="min-w-0">
        <label class="st-inv-insp-lbl" data-tip="Wird fest pro Waffe gespeichert und zählt erst, wenn die Waffe angelegt ist.">HAND / FÜHRUNG${isEq?'':' (inaktiv)'}</label>
        <div class="grid grid-cols-4 gap-1">
          <button type="button" data-action="set-wp-hand" data-id="${w.id}" data-hand="main" data-tip="Haupthand (1H)" class="st-wg-btn w-full ${w.hand==='main'?'is-active':''}">HH</button>
          <button type="button" data-action="set-wp-hand" data-id="${w.id}" data-hand="off" data-tip="Nebenhand (1H)" class="st-wg-btn w-full ${w.hand==='off'?'is-active':''}">NH</button>
          <button type="button" data-action="set-wp-hand" data-id="${w.id}" data-hand="both" data-tip="Zweihändig (2H)" class="st-wg-btn w-full ${(w.hand==='both'||w.grip==='2h')?'is-active':''}">2H</button>
          <button type="button" data-action="set-wp-hand" data-id="${w.id}" data-hand="none" data-tip="Keine Hand (0H)" class="st-wg-btn w-full ${w.hand==='none'?'is-active':''}">0H</button>
        </div>
      </div>
      <div class="min-w-0">
        <label class="st-inv-insp-lbl truncate" data-tip="${isRng?'Pflicht-Attribut für Fernkampf-Würfe (Standard: PR)':'Pflicht-Attribut für Nahkampf-Würfe: ST = Einschlag, PR = Durchstoß, GW = Schnitt'}">ATTRIBUT ${wm.hasMassiv?`<span style="color:var(--st-warn)">· Massiv → ST</span>`:(!isRng&&meleeAttrDmg?`<span style="color:var(--st-ok)">→ ${esc(getDmgTypeLabel(meleeAttrDmg))}</span>`:`(${isRng?'PR':'ST/PR/GW'})`)}</label>
        <button type="button" data-action="open-wp-attr-picker" data-id="${w.id}" aria-haspopup="menu" aria-expanded="false" class="inp w-full py-1.5 px-2 text-xs font-semibold tabular flex items-center justify-between gap-2 text-left cursor-pointer"><span class="truncate">${wm.attrKey} – ${esc(ATTRS.find(a=>a.k===wm.attrKey)?.n||wm.attrKey)} (${wm.attrVal})</span><span class="t-mut shrink-0">${icon('chevronDown','w-3 h-3')}</span></button>
      </div>
      <div class="min-w-0">
        <label class="st-inv-insp-lbl truncate" data-tip="Optionale Verknüpfung mit einer gelernten Charakter-Fertigkeit aus Reiter 2">FERTIGKEIT (OPTIONAL)</label>
        <button type="button" data-action="open-wp-skill-picker" data-id="${w.id}" aria-haspopup="menu" aria-expanded="false" class="inp w-full py-1.5 px-2 text-xs font-semibold tabular flex items-center justify-between gap-2 text-left cursor-pointer"><span class="truncate">${wm.sk?`${esc(wm.sk.name||'Unbenannt')} (${fmtSign(wm.skBonus)})`:'— Keine (+0) —'}</span><span class="t-mut shrink-0">${icon('chevronDown','w-3 h-3')}</span></button>
      </div>
    </div>
    ${dw.isDualWield?`<div class="st-eq-stat-strip" style="border-color:var(--st-warn-b);background:var(--st-warn-s);color:var(--st-warn)"><span class="font-bold">Beidhändig bereit: ${esc(dw.label)} (Einzel ${dw.singleDis?`+${dw.singleDis}N`:'0N'} · Beidhändig +${dw.dualDis}N)</span><span class="text-[10px] opacity-85">im Würfelassistenten umschaltbar</span></div>`:(dw.isOffHand?`<div class="st-eq-stat-strip" style="border-color:var(--st-warn-b);background:var(--st-warn-s);color:var(--st-warn)"><span class="font-semibold">Nebenhand-Waffe: +1 Nachteil auf Trefferwürfe</span><span class="text-[10px] opacity-85">im Würfelassistenten anpassbar</span></div>`:'')}
    <div class="st-eq-stat-strip" style="border-color:var(--accB);background:var(--accS)">
      <div class="flex flex-wrap items-center gap-1.5 text-xs font-semibold t-mut tabular min-w-0">
        <span>Pool: <strong class="text-acc">${wm.attrKey} ${wm.attrVal}${wm.sk?` ${fmtSign(wm.skBonus)}`:''} = ${wm.pool}</strong></span>
        ${dmgTypePillHtml}
      </div>
      ${renderWeaponRollBtns(w,wm,true)}
    </div>
    ${wm.hasBlock?renderBlockZoneFieldHtml('weapon',w):''}
    <div class="space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[10px] font-bold t-mut uppercase tracking-wider">Schadenswerte</span>
          <div class="st-pool-seg" data-tip="Bestimmt, welche Ressource diese Waffe abzieht (LP, mLP, AP, mAP oder Kombination)">
            <button type="button" data-action="set-wp-dmgpool" data-id="${w.id}" data-pool="lp" class="st-pool-btn is-lp ${wPool==='lp'?'is-active':''}">${icon('heart','w-3 h-3')}<span>LP</span></button>
            <button type="button" data-action="set-wp-dmgpool" data-id="${w.id}" data-pool="mlp" class="st-pool-btn is-mlp ${wPool==='mlp'?'is-active':''}">${icon('brain','w-3 h-3')}<span>mLP</span></button>
            <button type="button" data-action="set-wp-dmgpool" data-id="${w.id}" data-pool="both" data-tip="Verursacht LP- und mLP-Schaden parallel" class="st-pool-btn is-both ${wPool==='both'?'is-active':''}">LP+mLP</button>
            <button type="button" data-action="set-wp-dmgpool" data-id="${w.id}" data-pool="ap" data-tip="Zieht AP ab (Überlauf unter 0 → ×2 LP)" class="st-pool-btn is-ap ${wPool==='ap'?'is-active':''}">${icon('zap','w-3 h-3')}<span>AP</span></button>
            <button type="button" data-action="set-wp-dmgpool" data-id="${w.id}" data-pool="map" data-tip="Zieht mAP ab (Überlauf unter 0 → ×2 mLP)" class="st-pool-btn is-map ${wPool==='map'?'is-active':''}">${icon('diamond','w-3 h-3')}<span>mAP</span></button>
            <button type="button" data-action="set-wp-dmgpool" data-id="${w.id}" data-pool="ap_map" data-tip="Zieht AP und mAP parallel ab" class="st-pool-btn is-ap_map ${wPool==='ap_map'?'is-active':''}">AP+mAP</button>
          </div>
        </div>
        <button type="button" data-action="add-weapon-dmg" data-id="${w.id}" data-tip="Benutzerdefinierten Schadenswert hinzufügen (z.B. Energie, Feuer)" class="st-wg-btn px-2">${icon('plus','w-3 h-3')}<span>Wert</span></button>
      </div>
      ${isRng?`<div class="grid grid-cols-1 sm:grid-cols-2 gap-2"><label class="text-[11px] font-semibold">Grundschaden <input data-wpf="${w.id}:baseDmg" type="text" value="${esc(w.baseDmg||'0')}" class="inp w-full text-center font-bold py-1 text-xs mt-0.5" data-tip="Typloser Grundschaden. Der Schadenstyp kommt von der gewählten Munition."></label><label class="flex items-center gap-2 text-[11px] font-semibold cursor-pointer"><input type="checkbox" data-action="toggle-wp-ammo-base" data-id="${w.id}" ${w.dmgFromAmmo?'checked':''}> Typ nur durch Munition</label></div>`:''}
      ${isRng?renderDmgTypePickerBar('weapon',w,w.customDmg):''}
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 tabular">
        <div class="st-eq-stat-box"><label class="block text-[10px] font-semibold t-mut text-center mb-0.5" data-tip="Schnittschaden-Bonus (Ganze Zahl oder - für nicht möglich)">Schnitt</label><input data-wpf="${w.id}:dmgCut" type="text" value="${esc(w.dmgCut)}" placeholder="-" class="inp w-full min-w-0 text-center font-bold py-1 px-1.5 text-xs"/></div>
        <div class="st-eq-stat-box"><label class="block text-[10px] font-semibold t-mut text-center mb-0.5" data-tip="Durchstoßschaden-Bonus (Ganze Zahl oder - für nicht möglich)">Durchstoß</label><input data-wpf="${w.id}:dmgPierce" type="text" value="${esc(w.dmgPierce)}" placeholder="-" class="inp w-full min-w-0 text-center font-bold py-1 px-1.5 text-xs"/></div>
        <div class="st-eq-stat-box"><label class="block text-[10px] font-semibold t-mut text-center mb-0.5" data-tip="Einschlagschaden-Bonus (Ganze Zahl oder - für nicht möglich)">Einschlag</label><input data-wpf="${w.id}:dmgImpact" type="text" value="${esc(w.dmgImpact)}" placeholder="-" class="inp w-full min-w-0 text-center font-bold py-1 px-1.5 text-xs"/></div>
        ${renderEqCustomValBoxes('weapon',w.id,w.customDmg,'del-weapon-dmg')}
      </div>
      ${(wPool==='mlp'||wPool==='both')?(()=>{
        const mlpList=getSheetMlpDmgTypeList(S);
        const selMlp=Array.isArray(w.dmgTypesMlp)?w.dmgTypesMlp:[];
        const allMlp=[...mlpList];
        selMlp.forEach(t=>{if(t&&!allMlp.some(x=>x.toLowerCase()===t.toLowerCase()))allMlp.push(t);});
        const selLow=new Set(selMlp.map(x=>x.toLowerCase()));
        return `<div class="p-2 rounded-lg border space-y-1.5 text-xs" style="border-color:color-mix(in srgb,var(--st-mlp) 45%,transparent);background:color-mix(in srgb,var(--st-mlp) 10%,transparent)">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold inline-flex items-center gap-1 text-[11px]" style="color:var(--st-mlp)">${icon('brain','w-3.5 h-3.5')}<span>mLP-Schaden${wPool==='both'?' (parallel zu LP)':''}</span></span>
            <div class="flex items-center gap-1.5">
              <label class="inline-flex items-center gap-1" data-tip="Zusatzschaden auf den mLP-EG-Grundschaden (z. B. +1)">
                <span class="text-[11px] t-mut font-semibold">EG +</span>
                <input data-wpf="${w.id}:dmgMlpBonus" type="text" value="${esc(w.dmgMlpBonus||'0')}" placeholder="0" class="inp py-0.5 px-1.5 w-16 text-center font-bold tabular text-xs"/>
              </label>
              <button type="button" data-action="open-list" data-ltype="mlpDmgTypes" aria-label="mLP-Schadenstyp-Liste verwalten" data-tip="mLP-Schadenstyp-Liste verwalten" class="st-wg-btn is-icon">${icon('settings','w-3.5 h-3.5')}</button>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <span class="text-[10px] font-semibold t-mut mr-0.5">Typ(en):</span>
            ${allMlp.map(dt=>{
              const on=selLow.has(dt.toLowerCase());
              return `<button type="button" data-action="toggle-wp-mlp-dmgtype" data-id="${w.id}" data-dt="${esc(dt)}" class="st-eq-badge cursor-pointer ${on?'is-mlp':''}">${on?'✓ ':''}${esc(dt)}</button>`;
            }).join('')}
          </div>
        </div>`;
      })():''}
      ${(wPool==='ap'||wPool==='map'||wPool==='ap_map')?`<div class="st-eq-stat-strip" style="border-color:var(--st-warn-b);background:var(--st-warn-s)">
        <span class="font-bold text-[11px]" style="color:var(--st-warn)">${wPool==='ap'?'AP-Entzug':wPool==='map'?'mAP-Entzug':'AP &amp; mAP-Entzug'} <span class="font-normal t-mut">(Überlauf unter 0 → ×2 LP/mLP)</span></span>
        <div class="flex flex-wrap items-center gap-2">
          ${(wPool==='ap'||wPool==='ap_map')?`<label class="inline-flex items-center gap-1" data-tip="Zusatz-Abzug auf AP (Zahl oder Formel)"><span class="text-[11px] t-mut font-semibold">AP EG +</span><input data-wpf="${w.id}:dmgApBonus" type="text" value="${esc(w.dmgApBonus||'0')}" placeholder="0" class="inp py-0.5 px-1.5 w-16 text-center font-bold tabular text-xs"/></label>`:''}
          ${(wPool==='map'||wPool==='ap_map')?`<label class="inline-flex items-center gap-1" data-tip="Zusatz-Abzug auf mAP (Zahl oder Formel)"><span class="text-[11px] t-mut font-semibold">mAP EG +</span><input data-wpf="${w.id}:dmgMapBonus" type="text" value="${esc(w.dmgMapBonus||'0')}" placeholder="0" class="inp py-0.5 px-1.5 w-16 text-center font-bold tabular text-xs"/></label>`:''}
        </div>
      </div>`:''}
    </div>
    ${isRng?`<div class="p-2.5 rounded-lg border space-y-2 text-xs" style="border-color:var(--st-warn-b);background:var(--st-subtle)">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
        <div class="min-w-0 space-y-1">
          <span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider" style="color:var(--st-warn)">${icon('crosshair','w-3 h-3')}<span>${hasMags?'Standard-Munition (Fallback)':'Zugeordnete Munition'}</span></span>
          <button type="button" data-action="open-wp-ammo-picker" data-id="${w.id}" aria-haspopup="menu" aria-expanded="false" class="inp w-full py-1.5 px-2 text-xs font-semibold flex items-center justify-between gap-2 text-left cursor-pointer"><span class="truncate"${linkedAmmo?` data-wp-ammo-lbl="${linkedAmmo.id}"`:''}>${linkedAmmo?`${esc(linkedAmmo.name||'Unbenannte Munition')} (Vorrat: ${linkedAmmo.qty})`:'— Keine Munition zugeordnet —'}</span><span class="t-mut shrink-0">${icon('chevronDown','w-3 h-3')}</span></button>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 sm:justify-end">
          <button type="button" data-action="quick-new-ammo" data-wid="${w.id}" data-tip="Neue Munition direkt erstellen &amp; dieser Waffe zuordnen" class="st-wg-btn px-2">${icon('plus','w-3 h-3')}<span>Neue Munition</span></button>
          <button type="button" data-action="open-ammo-modal" data-wid="${w.id}" data-tip="Munitions-Liste bearbeiten" class="st-wg-btn px-2">${icon('settings','w-3 h-3')}<span>Liste</span></button>
        </div>
      </div>
      ${!hasMags&&linkedAmmo?`<div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t bdr-line">
        <div class="flex flex-wrap items-center gap-1.5 tabular">
          <span class="text-[11px] font-bold" style="color:var(--st-warn)">Vorrat</span>
          <button type="button" data-action="ammo-step" data-id="${linkedAmmo.id}" data-delta="-1" class="btn w-7 h-7 p-0 font-bold">−</button>
          <input data-amf="${linkedAmmo.id}:qty" type="text" inputmode="numeric" value="${esc(linkedAmmo.qty)}" data-tip="Vorrat manuell überschreiben" class="inp w-16 text-center font-bold py-1 px-1 text-xs"/>
          <button type="button" data-action="ammo-step" data-id="${linkedAmmo.id}" data-delta="1" class="btn w-7 h-7 p-0 font-bold">+</button>
          <button type="button" data-action="ammo-step" data-id="${linkedAmmo.id}" data-delta="-1" class="btn py-1 px-2.5 text-[11px] font-bold" style="background:var(--st-warn-s);border-color:var(--st-warn-b);color:var(--st-warn)">${icon('crosshair','w-3.5 h-3.5')}<span>−1 Schuss</span></button>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 tabular">
          ${normDmgType(linkedAmmo.dmgType)?`<span class="st-eq-badge is-warn">${esc(getDmgTypeLabel(linkedAmmo.dmgType,linkedAmmo.customDmg))}</span>`:''}
          <span class="st-eq-badge">Schnitt <strong data-linked-ammo-dmg="${linkedAmmo.id}:dmgCut" style="color:var(--st-warn)">${esc(linkedAmmo.dmgCut)}</strong></span>
          <span class="st-eq-badge">Durchstoß <strong data-linked-ammo-dmg="${linkedAmmo.id}:dmgPierce" style="color:var(--st-warn)">${esc(linkedAmmo.dmgPierce)}</strong></span>
          <span class="st-eq-badge">Einschlag <strong data-linked-ammo-dmg="${linkedAmmo.id}:dmgImpact" style="color:var(--st-warn)">${esc(linkedAmmo.dmgImpact)}</strong></span>
          <span data-linked-ammo-custom="${linkedAmmo.id}" class="contents">${renderLinkedAmmoCustomDmgHtml(linkedAmmo.customDmg)}</span>
        </div>
        <div data-linked-ammo-tags="${linkedAmmo.id}" class="w-full flex flex-wrap items-center gap-1 ${(linkedAmmo.tags||[]).length?'':'hidden'}">${(linkedAmmo.tags||[]).map(tg=>`<span data-tip="${esc(getTagDesc(S.ammoTagList,tg.name,tg.x))}" class="st-eq-badge is-warn cursor-help">${esc(fmtTagLabel(tg.name,tg.x))}</span>`).join('')}</div>
      </div>`:''}
      ${renderWeaponMagazineSectionHtml(w)}
    </div>`:''}
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start pt-2 border-t bdr-line">
      <div class="lg:col-span-7 min-w-0">${renderEqTagBar('weapon',w,S.weaponTagList,'weaponTags','Waffeneigenschaften')}</div>
      <div class="lg:col-span-5 min-w-0">
        <label class="st-inv-insp-lbl">Notizen</label>
        <input data-wpf="${w.id}:notes" type="text" value="${esc(w.notes)}" placeholder="Notizen" class="inp w-full min-w-0 text-xs"/>
      </div>
    </div>
    ${renderEqInflictStatusBlock('weapon',w)}
    ${renderEqModsBlock('weapon',w)}
  </div>`;
}

export function renderAmmoCard(am,idx,len,opts={}){
  const localEdit=Boolean(opts?.localEdit);
  const colStyle=am.color?`style="color:${esc(am.color)}"`:'', winStyle=cardColorStyle(am);
  const magStats=getAmmoMagStats(am.id,S);
  const magBadgeHtml=magStats.inMags>0?`<span data-ammo-mag-stat="${am.id}" class="st-eq-badge is-warn" data-tip="Davon sind ${magStats.inMags} Schuss aktuell in Waffen-Magazinen geladen und ${magStats.looseQty} Schuss lose im Vorrat">${magStats.inMags} in Mag. · ${magStats.looseQty} lose</span>`:'';
  const hdrRow=`<div class="flex items-center gap-1.5 min-w-0">
    <button type="button" data-action="toggle-eqitem-collapse" data-kind="ammo" data-id="${am.id}" aria-label="${am.collapsed?'Munition ausklappen':'Munition einklappen'}" data-tip="${am.collapsed?'Munition ausklappen':'Munition einklappen'}" aria-expanded="${!am.collapsed}" class="st-wg-btn is-icon">${icon(am.collapsed?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>
    <span draggable="true" data-drag-eqitem="ammo:${am.id}" data-tip="Ziehen zum Sortieren" class="st-inv-drag">${icon('grip','w-3.5 h-3.5')}</span>
    ${renderItemBadgeHtml(am)}
    ${renderEqMiniThumb('ammo',am.id,am.img)}
    <input data-amf="${am.id}:name" type="text" value="${esc(am.name)}" ${colStyle} placeholder="Munitionsname..." class="inp-line flex-1 min-w-0 text-sm font-bold"/>
    <div class="st-qty-stepper">
      <button type="button" data-action="ammo-step" data-id="${am.id}" data-delta="-1" aria-label="Munition minus 1" class="st-qty-btn">−</button>
      <input data-amf="${am.id}:qty" type="text" inputmode="numeric" value="${esc(am.qty)}" aria-label="Munitionsbestand" class="w-12 text-center font-bold py-0.5 px-1 text-xs bg-transparent border-0 outline-none tabular" style="color:var(--st-warn)"/>
      <button type="button" data-action="ammo-step" data-id="${am.id}" data-delta="1" aria-label="Munition plus 1" class="st-qty-btn">+</button>
    </div>
    ${localEdit?eqCardEditBtn('ammo',am.id,true):''}
    ${renderEqItemMenuBtn('ammo',am.id)}
  </div>`;
  const amDmgTypeKey=normDmgType(am.dmgType);
  const amDmgTypeLbl=amDmgTypeKey?getDmgTypeLabel(amDmgTypeKey,am.customDmg):'';
  if(am.collapsed){
    return `<div data-eqitem="ammo:${am.id}" class="st-eq-card" ${winStyle}>
      ${hdrRow}
      <div class="flex flex-wrap items-center gap-1.5 tabular min-w-0">
        ${amDmgTypeLbl?`<span class="st-eq-badge is-warn">${esc(amDmgTypeLbl)}</span>`:''}
        <span data-ammo-collapsed-dmg="${am.id}" class="st-eq-badge max-w-full whitespace-normal break-words">Schnitt ${esc(am.dmgCut)} · Durchstoß ${esc(am.dmgPierce)} · Einschlag ${esc(am.dmgImpact)}${fmtCustomValSummarySuffix(am.customDmg)}</span>
        ${magBadgeHtml}
        ${(am.tags||[]).length?`<span class="st-eq-badge is-warn">${icon('tag','w-3 h-3')}<span>${am.tags.length}</span></span>`:''}
      </div>
    </div>`;
  }
  return `<div data-eqitem="ammo:${am.id}" class="st-eq-card" ${winStyle}>
    ${hdrRow}
    ${magBadgeHtml?`<div class="flex flex-wrap items-center gap-1.5">${magBadgeHtml}</div>`:''}
    <div class="pt-2 border-t bdr-line space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[10px] font-bold uppercase tracking-wider" style="color:var(--st-warn)">Munitions-Schaden</span>
        <button type="button" data-action="add-ammo-dmg" data-id="${am.id}" data-tip="Benutzerdefinierten Munitions-Schadenswert hinzufügen (z.B. Energie, Feuer)" class="st-wg-btn px-2">${icon('plus','w-3 h-3')}<span>Wert</span></button>
      </div>
      ${renderDmgTypePickerBar('ammo',am,am.customDmg)}
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 tabular">
        <div class="st-eq-stat-box"><label class="block text-[10px] font-semibold t-mut text-center mb-0.5">Schnitt</label><input data-amf="${am.id}:dmgCut" type="text" value="${esc(am.dmgCut)}" placeholder="-" class="inp w-full min-w-0 text-center font-bold py-1 px-1.5 text-xs"/></div>
        <div class="st-eq-stat-box"><label class="block text-[10px] font-semibold t-mut text-center mb-0.5">Durchstoß</label><input data-amf="${am.id}:dmgPierce" type="text" value="${esc(am.dmgPierce)}" placeholder="-" class="inp w-full min-w-0 text-center font-bold py-1 px-1.5 text-xs"/></div>
        <div class="st-eq-stat-box"><label class="block text-[10px] font-semibold t-mut text-center mb-0.5">Einschlag</label><input data-amf="${am.id}:dmgImpact" type="text" value="${esc(am.dmgImpact)}" placeholder="-" class="inp w-full min-w-0 text-center font-bold py-1 px-1.5 text-xs"/></div>
        ${renderEqCustomValBoxes('ammo',am.id,am.customDmg,'del-ammo-dmg')}
      </div>
    </div>
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start pt-2 border-t bdr-line">
      <div class="lg:col-span-7 min-w-0">${renderEqTagBar('ammo',am,S.ammoTagList,'ammoTags','Munitions-Tags')}</div>
      <div class="lg:col-span-5 min-w-0">
        <label class="st-inv-insp-lbl">Notizen</label>
        <input data-amf="${am.id}:notes" type="text" value="${esc(am.notes)}" placeholder="Notizen" class="inp w-full min-w-0 text-xs"/>
      </div>
    </div>
    ${renderEqInflictStatusBlock('ammo',am)}
  </div>`;
}

export function getArmorDynTargets(ar){
  const isSh=isArmorShield(ar);
  const out=[
    {key:'grp',label:'🛡️ gRP (Generelle RP)'},
    {key:'mentalProt',label:'🧠 mRP (Mentale RP)'},
    {key:'protCut',label:'Schutz: Schnitt'},
    {key:'protPierce',label:'Schutz: Durchstoß'},
    {key:'protImpact',label:'Schutz: Einschlag'}
  ];
  (Array.isArray(ar?.customProt)?ar.customProt:[]).forEach(cv=>{
    const lbl=String(cv?.label||'').trim()||'Zusatz-Schutz';
    out.push({key:`customProt:${cv.id}`,label:`Schutz: ${lbl}`});
  });
  if(isSh){
    out.push({key:'blockMod',label:'🧱 Block-Mod (Vor-/Nacht.)'});
    out.push({key:'dmgCut',label:'⚔️ Schaden: Schnitt'});
    out.push({key:'dmgPierce',label:'⚔️ Schaden: Durchstoß'});
    out.push({key:'dmgImpact',label:'⚔️ Schaden: Einschlag'});
    (Array.isArray(ar?.customDmg)?ar.customDmg:[]).forEach(cv=>{
      const lbl=String(cv?.label||'').trim()||'Zusatz-Schaden';
      out.push({key:`customDmg:${cv.id}`,label:`⚔️ Schaden: ${lbl}`});
    });
  }
  return out;
}

export function getArmorDynTargetRawVal(ar,targetKey){
  if(!ar||!targetKey) return '';
  if(targetKey.startsWith('customProt:')){
    const cid=targetKey.slice('customProt:'.length);
    return String((ar.customProt||[]).find(c=>c.id===cid)?.val??'');
  }
  if(targetKey.startsWith('customDmg:')){
    const cid=targetKey.slice('customDmg:'.length);
    return String((ar.customDmg||[]).find(c=>c.id===cid)?.val??'');
  }
  return String(ar[targetKey]??'');
}

export function parseEqDynPresetFromVal(rawVal,defaultVar='WK'){
  let s=String(rawVal??'').trim();
  if(s.startsWith('{{')&&s.endsWith('}}')) s=s.slice(2,-2).trim();
  let round='floor';
  if(s&&!/^[+-]?\d+$/.test(s)&&s!=='-'){
    const fnM=s.match(/^(floor|ceil|round|abrunden|aufrunden|runden)\s*\((.*)\)$/i);
    if(fnM){
      const fn=fnM[1].toLowerCase();
      round=(fn==='floor'||fn==='abrunden')?'floor':(fn==='ceil'||fn==='aufrunden')?'ceil':'round';
      s=fnM[2].trim();
    }else{
      round='';
    }
    const groups=getDynVarGroups(S);
    const allVars=groups.flatMap(([,arr])=>arr).sort((a,b)=>b.length-a.length);
    const low=s.toLowerCase();
    for(const vn of allVars){
      if(low.startsWith(vn.toLowerCase())){
        const rest=s.slice(vn.length).trim();
        if(!rest||/^[+\-*/×÷·:xX(\s]/.test(rest)){
          return {varName:vn,factor:rest,round};
        }
      }
    }
  }
  return {varName:defaultVar,factor:'/10',round:'floor'};
}

export function renderArmorDynBuilderHtml(ar,M){
  const st=UI.eqDynOpen?.[ar.id];
  if(!st) return '';
  const targets=getArmorDynTargets(ar);
  const validTarget=targets.some(t=>t.key===st.target)?st.target:(targets[0]?.key||'grp');
  if(st.target!==validTarget) st.target=validTarget;
  const varName=st.varName||'WK';
  const factor=st.factor!==undefined?String(st.factor):'/10';
  const round=st.round!==undefined?String(st.round):'floor';
  const dynGroups=getDynVarGroups(S);
  const presetVal=getDynPresetSelectVal(factor);
  const spec=buildEqDynFormulaSpec(varName,factor,round,M,S);
  const isBm=validTarget==='blockMod';
  const evFinal=isBm?evalEqStatVal(spec.expr,M,S,{clampMin:-10,clampMax:10}):spec.evalRes;
  const dispVal=evFinal.ok?(isBm?(evFinal.val>0?'+'+evFinal.val:String(evFinal.val)):evFinal.formatted):'';
  const curRaw=getArmorDynTargetRawVal(ar,validTarget);
  const curEv=evalEqStatVal(curRaw,M,S,isBm?{clampMin:-10,clampMax:10}:{});
  return `<div data-eq-dyn-box="${ar.id}" class="p-2.5 rounded-xl border space-y-2 min-w-0" style="border-color:var(--st-info-b);background:var(--st-info-s)">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="text-[11px] font-bold flex items-center gap-1.5" style="color:var(--st-info)">${icon('sliders','w-3.5 h-3.5 shrink-0')}<span>Dynamische Stat-Skalierung</span><span class="text-[10px] font-normal t-mut hidden sm:inline">(z. B. WK/10 abgerundet)</span></div>
      <button type="button" data-action="close-eq-dyn" data-id="${ar.id}" aria-label="Skalierungs-Baukasten schließen" class="st-wg-btn is-icon">${icon('close','w-3.5 h-3.5')}</button>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5 min-w-0">
      <div class="col-span-2 sm:col-span-1 min-w-0">
        <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Ziel-Wert</label>
        <select data-eq-dyn-target="${ar.id}" class="inp w-full py-1 px-1.5 text-xs font-bold min-w-0">${targets.map(t=>`<option value="${esc(t.key)}" ${t.key===validTarget?'selected':''}>${esc(t.label)}</option>`).join('')}</select>
      </div>
      <div class="min-w-0">
        <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Bezugswert</label>
        <select data-eq-dyn-var="${ar.id}" class="inp w-full py-1 px-1.5 text-xs font-bold min-w-0">${dynGroups.map(([gl,arr])=>`<optgroup label="${esc(gl)}">${arr.map(v=>`<option value="${esc(v)}" ${varName===v?'selected':''}>${esc(v)}</option>`).join('')}</optgroup>`).join('')}${!dynGroups.some(([,arr])=>arr.includes(varName))?`<option value="${esc(varName)}" selected>${esc(varName)}</option>`:''}</select>
      </div>
      <div class="min-w-0">
        <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Faktor</label>
        <select data-eq-dyn-preset="${ar.id}" class="inp w-full py-1 px-1.5 text-xs font-bold min-w-0">${DYN_FACTOR_PRESETS.map(p=>`<option value="${esc(p.v)}" ${presetVal===p.v?'selected':''}>${esc(p.l)}</option>`).join('')}<option value="__custom__" ${presetVal==='__custom__'?'selected':''}>Eigene…</option></select>
      </div>
      <div class="min-w-0">
        <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Faktor / Formel</label>
        <input data-eq-dyn-factor="${ar.id}" type="text" value="${esc(factor)}" placeholder="/10, /5, *0.5" class="inp w-full py-1 px-1.5 text-xs font-bold tabular min-w-0"/>
      </div>
      <div class="min-w-0">
        <label class="block text-[9px] font-bold t-mut uppercase mb-0.5">Rundung</label>
        <select data-eq-dyn-round="${ar.id}" class="inp w-full py-1 px-1.5 text-xs font-bold min-w-0">${DYN_ROUND_OPTS.map(r=>`<option value="${esc(r.v)}" ${round===r.v?'selected':''}>${esc(r.l)}</option>`).join('')}</select>
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        <button type="button" id="eqDynApply_${ar.id}" data-action="apply-eq-dyn" data-id="${ar.id}" ${evFinal.ok?'':'disabled'} data-tip="${esc(evFinal.ok?`Formel „${spec.expr}“ in das gewählte Feld eintragen\nRechnung: ${evFinal.breakdown}`:`Ungültige Formel: ${evFinal.error}`).replace(/\n/g,'&#10;')}" class="btn btn-ok py-1 px-2.5 text-xs font-black tabular max-w-full truncate">${evFinal.ok?`✓ ${esc(spec.expr)} (= ${esc(dispVal)})`:`⚠ ${esc(evFinal.error||'Ungültige Formel')}`}</button>
        ${curEv.isFormula?`<button type="button" data-action="clear-eq-dyn" data-id="${ar.id}" data-tip="Dynamische Formel durch aktuellen festen Zahlenwert ersetzen" class="btn py-1 px-2 text-[11px] font-bold">↺ Fester Wert (${esc(curEv.ok?curEv.formatted:'0')})</button>`:''}
      </div>
      <span id="eqDynBreak_${ar.id}" class="text-[10px] t-mut tabular truncate max-w-full">${evFinal.ok?`Live: ${esc(evFinal.breakdown)}`:'Tipp: Formeln wie WK/10 oder floor(KO/10) können auch direkt in jedes Stat-Feld eingetippt werden.'}</span>
    </div>
  </div>`;
}

function renderArmorStatBox(ar,field,label,tip,M,{wrapCls='',wrapStyle='',lblCls='t-mut font-bold',lblStyle='',inpCls='',inpStyle='',placeholder='0'}={}){
  const raw=ar[field]??(placeholder==='-'?'':'0');
  const ev=evalEqStatVal(raw,M,S);
  const fStyle=ev.isFormula?(ev.ok?'border-color:var(--st-info-b);':'border-color:var(--st-danger-b);'):'';
  const dynStyle=ev.isFormula?'color:var(--st-info)':'color:var(--mut)';
  const inpFStyle=ev.isFormula?(ev.ok?'border-color:var(--st-info-b);color:var(--st-info);':'border-color:var(--st-danger-b);color:var(--st-danger);'):'';
  return `<div class="st-eq-stat-box ${wrapCls}" style="${wrapStyle}${fStyle}">
    <div class="flex items-center justify-between gap-0.5 mb-0.5">
      <span class="w-4 shrink-0"></span>
      <label class="block text-[10px] ${lblCls} text-center truncate" style="${lblStyle}" data-tip="${esc(tip)}">${label}</label>
      <button type="button" data-action="open-eq-dyn" data-id="${ar.id}" data-field="${field}" data-tip="Dynamische Formel für ${esc(stripHtml(label))} festlegen (z. B. WK/10 abgerundet)" class="w-4 h-4 shrink-0 inline-flex items-center justify-center cursor-pointer opacity-75 hover:opacity-100" style="${dynStyle}">${icon('sliders','w-3 h-3')}</button>
    </div>
    <input data-arf="${ar.id}:${field}" type="text" value="${esc(raw)}" placeholder="${esc(placeholder)}" class="inp w-full min-w-0 text-center font-bold py-1 px-1.5 text-xs ${inpCls}" style="${inpStyle}${inpFStyle}"/>
    ${renderEqStatEvalBadge('data-arf-eval',`${ar.id}:${field}`,ev)}
  </div>`;
}

function fmtArmorPillStat(ev,prefix=''){
  const base=`${prefix}${ev.isFormula?(ev.ok?`${ev.formatted} ƒ`:'!'):ev.formatted}`;
  return base;
}

export function renderShieldCard(ar,idx,len,opts={}){
  const localEdit=Boolean(opts?.localEdit);
  const M=calcActiveMods(), sm=getShieldRollMeta(ar,M);
  const shAttrDmg=getMeleeAttrDmgType(sm.attrKey);
  const shAttrDmgPill=shAttrDmg?`<span class="st-eq-badge is-acc" data-tip="Schildangriffe bestimmen den Schadenstyp über ihr Attribut: ST = Einschlag, PR = Durchstoß, GW = Schnitt">${sm.attrKey} → ${esc(getDmgTypeLabel(shAttrDmg))}</span>`:'';
  const colStyle=ar.color?`style="color:${esc(ar.color)}"`:'', winStyle=cardColorStyle(ar);
  const isEq=ar.equipped!==false;
  const shRaw=String(ar.name||'').trim()||'Schild';
  const bm=sm.blockMod;
  const bmEv=sm.blockModEv||evalEqStatVal(ar.blockMod,M,S,{clampMin:-10,clampMax:10});
  const bmTone=bm>0?'is-ok':bm<0?'is-danger':'';
  const bmShort=formatBlockModShort(bm), bmLong=formatBlockModLong(bm);
  const poolBreak=`${sm.attrKey} ${sm.attrVal}${sm.sk?` ${fmtSign(sm.skBonus)} (${sm.sk.name})`:' + 0 (ohne Fertigkeit)'} = ${sm.pool}`;
  const shTip=cat=>{
    const ad=getAdvDisForContext({shieldId:ar.id,wRollCat:cat,skillId:sm.sk?.id||null,attrKey:sm.attrKey},M);
    const al=fmtAdvSrcLines(ad.src);
    return esc(`${cat==='Blocken'?'Blocken':'Schildangriff'} mit ${shRaw} starten\nPool: ${poolBreak}${cat==='Blocken'?`\nBlock-Mod: ${bmLong}`:''}${al?'\n'+al:''}`);
  };
  const hdrRow=`<div class="flex items-center gap-1.5 min-w-0">
    <button type="button" data-action="toggle-eqitem-collapse" data-kind="armor" data-id="${ar.id}" aria-label="${ar.collapsed?'Schild ausklappen':'Schild einklappen'}" data-tip="${ar.collapsed?'Schild ausklappen':'Schild einklappen'}" aria-expanded="${!ar.collapsed}" class="st-wg-btn is-icon">${icon(ar.collapsed?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>
    <span draggable="true" data-drag-eqitem="armor:${ar.id}" data-tip="Ziehen zum Sortieren" class="st-inv-drag">${icon('grip','w-3.5 h-3.5')}</span>
    ${renderItemBadgeHtml(ar)}
    ${renderEqMiniThumb('armor',ar.id,ar.img)}
    <input data-arf="${ar.id}:name" type="text" value="${esc(ar.name)}" ${colStyle} placeholder="Schildname..." class="inp-line flex-1 min-w-0 text-sm font-bold"/>
    <button type="button" data-action="toggle-ar-eq" data-id="${ar.id}" data-tip="Schild an-/ablegen (steuert aktive Tags, Fertigkeits-Verknüpfung &amp; Modifikatoren)" class="st-wg-btn px-2 whitespace-nowrap ${isEq?'is-active':''}">${icon(isEq?'check':'minus','w-3 h-3')}<span class="hidden sm:inline">${isEq?'Angelegt':'Abgelegt'}</span></button>
    <button type="button" data-action="roll-shield" data-id="${ar.id}" data-wcat="Blocken" data-tip="${shTip('Blocken')}" class="btn h-[26px] py-0 px-2 text-xs font-bold shrink-0 tabular whitespace-nowrap" style="border-color:var(--st-info-b);background:var(--st-info-s);color:var(--st-info)">${icon('shield','w-3.5 h-3.5')}<span>${sm.pool}</span></button>
    ${localEdit?eqCardEditBtn('armor',ar.id,true):''}
    ${renderEqItemMenuBtn('armor',ar.id)}
  </div>`;
  const evGrp=evalEqStatVal(ar.grp,M,S), evMrs=evalEqStatVal(ar.mentalProt,M,S), evCut=evalEqStatVal(ar.protCut,M,S), evPrc=evalEqStatVal(ar.protPierce,M,S), evImp=evalEqStatVal(ar.protImpact,M,S);
  const evDCut=evalEqStatVal(ar.dmgCut,M,S), evDPrc=evalEqStatVal(ar.dmgPierce,M,S), evDImp=evalEqStatVal(ar.dmgImpact,M,S);
  const shPool=normDmgPool(ar.dmgPool);
  const shPoolBadge=shPool==='mlp'?'<span class="st-eq-badge is-mlp">mLP</span>'
    :shPool==='both'?'<span class="st-eq-badge is-acc">LP+mLP</span>'
    :shPool==='ap'?'<span class="st-eq-badge is-warn">AP</span>'
    :shPool==='map'?'<span class="st-eq-badge is-info">mAP</span>'
    :shPool==='ap_map'?'<span class="st-eq-badge is-info">AP+mAP</span>':'';
  const customDmgSuffix=fmtEvalCustomValSummarySuffix(ar.customDmg,M,S);
  const hasAnyDmg=Boolean(evDCut.val||evDCut.isFormula||evDPrc.val||evDPrc.isFormula||evDImp.val||evDImp.isFormula||customDmgSuffix||String(ar.dmgApBonus||'').trim()||String(ar.dmgMapBonus||'').trim());
  const shHandTip=isEq?'':' data-tip="Gespeicherte Hand-Konfiguration (erst wirksam, wenn Schild angelegt ist)"';
  const shHandMute=isEq?'':' opacity-60';
  const shHandBadge=ar.hand==='main'
    ?`<span class="st-eq-badge is-acc${shHandMute}"${shHandTip}>Haupthand</span>`
    :ar.hand==='off'
      ?`<span class="st-eq-badge is-warn${shHandMute}"${shHandTip}>Nebenhand</span>`
      :ar.hand==='both'
        ?`<span class="st-eq-badge is-acc${shHandMute}"${shHandTip}>Zweihändig</span>`
        :ar.hand==='none'
          ?`<span class="st-eq-badge${shHandMute}"${shHandTip}>0 Hände</span>`
          :'';
  if(ar.collapsed){
    return `<div data-eqitem="armor:${ar.id}" class="st-eq-card ${isEq?'':'is-off'}" style="border-color:var(--st-info-b)${winStyle?`;${winStyle.replace(/^style="|"$/g,'')}`:''}">
      ${hdrRow}
      <div class="flex flex-wrap items-center gap-1.5 tabular min-w-0">
        <span class="st-eq-badge is-info">${icon('shield','w-3 h-3')}<span>Schild</span></span>
        ${shHandBadge}
        <span class="st-eq-badge ${bmTone}" data-tip="${esc(bmEv.isFormula?`Block-Mod: ${bmLong}\nFormel: ${bmEv.expr} → ${bmEv.breakdown}`:`Block-Mod: ${bmLong} auf Blocken-Tests`).replace(/\n/g,'&#10;')}">Block ${esc(bmShort)}</span>
        <span class="st-eq-badge is-info" data-tip="Blockzone beim Blocken mit diesem Schild">${icon('target','w-3 h-3')}<span>${esc(getEffectiveBlockZoneLabel(ar))}</span></span>
        <span class="st-eq-badge is-ok" ${evGrp.isFormula?`data-tip="${esc(`Formel: ${evGrp.expr}\nRechnung: ${evGrp.breakdown}`).replace(/\n/g,'&#10;')}"`:''}>${esc(fmtArmorPillStat(evGrp,'gRP '))}</span>
        ${(evMrs.val||evMrs.isFormula)?`<span class="st-eq-badge is-mlp" ${evMrs.isFormula?`data-tip="${esc(`Formel: ${evMrs.expr}\nRechnung: ${evMrs.breakdown}`).replace(/\n/g,'&#10;')}"`:''}>${esc(fmtArmorPillStat(evMrs,'mRP '))}</span>`:''}
        <span class="st-eq-badge max-w-full whitespace-normal break-words">Schnitt ${esc(fmtArmorPillStat(evCut))} · Durchstoß ${esc(fmtArmorPillStat(evPrc))} · Einschlag ${esc(fmtArmorPillStat(evImp))}${fmtEvalCustomValSummarySuffix(ar.customProt,M,S)}</span>
        ${hasAnyDmg?`<span class="st-eq-badge is-warn max-w-full whitespace-normal break-words">${icon('sword','w-3 h-3')}<span>S ${esc(fmtArmorPillStat(evDCut))} · D ${esc(fmtArmorPillStat(evDPrc))} · E ${esc(fmtArmorPillStat(evDImp))}${customDmgSuffix}</span></span>`:''}
        ${shAttrDmgPill}
        ${shPoolBadge}
        ${sm.sk?`<span class="st-eq-badge is-acc">${esc(sm.sk.name||'Fertigkeit')} (${fmtSign(sm.skBonus)})</span>`:''}
        ${renderEqModsSummaryPills(ar)}
      </div>
    </div>`;
  }
  const bmInputVal=bmEv.isFormula?String(ar.blockMod??''):(bm>0?'+'+bm:String(bm));
  const dynOpen=Boolean(UI.eqDynOpen?.[ar.id]);
  const bmInpStyle=bmEv.isFormula
    ?(bmEv.ok?'border-color:var(--st-info-b);color:var(--st-info)':'border-color:var(--st-danger-b);color:var(--st-danger)')
    :bm>0?'border-color:var(--st-ok-b);color:var(--st-ok)':bm<0?'border-color:var(--st-danger-b);color:var(--st-danger)':'';
  return `<div data-eqitem="armor:${ar.id}" class="st-eq-card ${isEq?'':'is-off'}" ${winStyle}>
    ${hdrRow}
    <div class="pt-2 border-t bdr-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
      <div class="min-w-0">
        <div class="flex items-center justify-between gap-1 mb-0.5">
          <label class="block text-[10px] font-bold truncate" style="color:var(--st-info)" data-tip="Größe &amp; Handlichkeit beim Blocken: +X = Vorteile, −X = Nachteile auf Blocken-Tests (z. B. −1 kleiner Buckler, +1 großer Turmschild). Auch Formeln wie floor(WK/20) möglich!">BLOCK-MOD (VOR-/NACHT.)</label>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-action="open-eq-dyn" data-id="${ar.id}" data-field="blockMod" data-tip="Dynamische Skalierung für Block-Mod festlegen" class="w-4 h-4 inline-flex items-center justify-center cursor-pointer" style="color:${bmEv.isFormula?'var(--st-info)':'var(--mut)'}">${icon('sliders','w-3 h-3')}</button>
            <span class="st-eq-badge ${bmTone}">${esc(bmLong)}</span>
          </div>
        </div>
        <div class="st-qty-stepper w-full tabular">
          <button type="button" data-action="shield-blockmod-step" data-id="${ar.id}" data-d="-1" aria-label="Block-Mod minus 1" class="st-qty-btn">−</button>
          <input data-arf="${ar.id}:blockMod" type="text" inputmode="text" value="${esc(bmInputVal)}" data-tip="Block-Mod direkt eingeben (Zahl oder Formel wie floor(WK/20); positiv = Vorteile, negativ = Nachteile)" class="inp flex-1 min-w-0 text-center font-bold py-1 px-1.5 text-xs !border-0 !bg-transparent" style="${bmInpStyle}"/>
          <button type="button" data-action="shield-blockmod-step" data-id="${ar.id}" data-d="1" aria-label="Block-Mod plus 1" class="st-qty-btn">+</button>
        </div>
        ${renderEqStatEvalBadge('data-arf-eval',`${ar.id}:blockMod`,bmEv,true)}
      </div>
      <div class="min-w-0">
        <label class="block text-[10px] font-bold t-mut mb-0.5 truncate" data-tip="Standardmäßig belegt ein Schild 1 Hand. „0H“ erlaubt Schilde, die nicht in der Hand gehalten werden müssen (z. B. Energieschild, Armschiene, schwebender Schild).">HAND / FÜHRUNG${!ar.hand?' <span class="text-[9px] opacity-70">(Std: 1H)</span>':''}</label>
        <div class="grid grid-cols-4 gap-1">
          <button type="button" data-action="set-sh-hand" data-id="${ar.id}" data-hand="main" data-tip="Haupthand (1H)" class="st-wg-btn w-full ${ar.hand==='main'?'is-active':''}"><span class="truncate">HH</span></button>
          <button type="button" data-action="set-sh-hand" data-id="${ar.id}" data-hand="off" data-tip="Nebenhand (1H)" class="st-wg-btn w-full ${ar.hand==='off'?'is-active':''}"><span class="truncate">NH</span></button>
          <button type="button" data-action="set-sh-hand" data-id="${ar.id}" data-hand="both" data-tip="Zweihändig (2H)" class="st-wg-btn w-full ${ar.hand==='both'?'is-active':''}"><span class="truncate">2H</span></button>
          <button type="button" data-action="set-sh-hand" data-id="${ar.id}" data-hand="none" data-tip="Keine Hand (0H – Schild muss nicht in der Hand gehalten werden, belegt 0 Hände)" class="st-wg-btn w-full ${ar.hand==='none'?'is-active':''}"><span class="truncate">0H</span></button>
        </div>
      </div>
      <div class="min-w-0">
        <label class="block text-[10px] font-bold text-acc mb-0.5 truncate" data-tip="Attribut für Blocken- und Schildangriffs-Proben (bestimmt beim Schildangriff den Schadenstyp: ST = Einschlag, PR = Durchstoß, GW = Schnitt)">ATTRIBUT ${shAttrDmg?`<span style="color:var(--st-ok)">→ ${esc(getDmgTypeLabel(shAttrDmg))}</span>`:`<span class="t-mut font-semibold">(Std: ST)</span>`}</label>
        <button type="button" data-action="open-shield-attr-picker" data-id="${ar.id}" aria-haspopup="menu" aria-expanded="false" class="inp w-full py-1.5 px-2 text-xs font-bold tabular flex items-center justify-between gap-2 text-left cursor-pointer"><span class="truncate">${sm.attrKey} – ${esc(ATTRS.find(a=>a.k===sm.attrKey)?.n||sm.attrKey)} (${sm.attrVal})</span>${icon('chevronDown','w-3.5 h-3.5 t-mut shrink-0')}</button>
      </div>
      <div class="min-w-0">
        <label class="block text-[10px] font-bold t-mut mb-0.5 truncate" data-tip="Optionale Verknüpfung mit einer gelernten Charakter-Fertigkeit (z. B. Blocken oder Schildkampf)">FERTIGKEIT (OPTIONAL)</label>
        <button type="button" data-action="open-shield-skill-picker" data-id="${ar.id}" aria-haspopup="menu" aria-expanded="false" class="inp w-full py-1.5 px-2 text-xs font-semibold tabular flex items-center justify-between gap-2 text-left cursor-pointer"><span class="truncate">${sm.sk?`${esc(sm.sk.name||'Unbenannt')} (${fmtSign(sm.skBonus)})`:'— Keine (+0) —'}</span>${icon('chevronDown','w-3.5 h-3.5 t-mut shrink-0')}</button>
      </div>
    </div>
    <div class="st-eq-stat-strip" style="border-color:var(--st-info-b);background:var(--st-info-s)">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold t-mut tabular min-w-0">
        <span>Pool: <strong style="color:var(--st-info)">${sm.attrKey} ${sm.attrVal}${sm.sk?` ${fmtSign(sm.skBonus)}`:''} = ${sm.pool}</strong></span>
        <span class="st-eq-badge ${bmTone}">Block-Mod ${esc(bmShort)}</span>
        ${shAttrDmgPill}
      </div>
      <div class="flex flex-wrap items-center gap-1.5 tabular w-full sm:w-auto sm:inline-flex sm:shrink-0 max-w-full">
        <button type="button" data-action="roll-shield" data-id="${ar.id}" data-wcat="Blocken" data-tip="${shTip('Blocken')}" class="btn btn-pri py-1 px-2.5 text-xs font-bold whitespace-nowrap">${icon('shield','w-3.5 h-3.5')}<span>Blocken</span><span class="st-eq-badge shrink-0" style="background:color-mix(in srgb,var(--btnTxt) 14%,transparent);border-color:color-mix(in srgb,var(--btnTxt) 24%,transparent);color:var(--btnTxt)">${sm.pool}</span></button>
        <button type="button" data-action="roll-shield" data-id="${ar.id}" data-wcat="Trefferwurf" data-tip="${shTip('Trefferwurf')}" class="btn py-1 px-2.5 text-xs font-bold bdr-acc bg-acc-soft text-acc whitespace-nowrap">${icon('sword','w-3.5 h-3.5')}<span>Schildangriff</span></button>
      </div>
    </div>
    ${renderBlockZoneFieldHtml('armor',ar)}
    <div class="pt-2 border-t bdr-line space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider" style="color:var(--st-ok)">${icon('shield','w-3 h-3')}<span>Schild-Rüstungswerte</span></span>
          <span class="text-[10px] t-mut">(addiert sich beim Blocken zur Zonenrüstung · Formeln möglich)</span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" data-action="open-eq-dyn" data-id="${ar.id}" data-field="grp" data-tip="Dynamische Skalierung für beliebige Schild-Werte einstellen (z. B. WK/10 abgerundet)" class="st-wg-btn px-2 ${dynOpen?'is-active':''}">${icon('sliders','w-3 h-3')}<span>Skalierung</span></button>
          <button type="button" data-action="add-armor-prot" data-id="${ar.id}" data-tip="Benutzerdefinierten Schutzwert hinzufügen (z.B. Energie, Feuer)" class="st-wg-btn px-2">+ Wert</button>
        </div>
      </div>
      ${renderArmorDynBuilderHtml(ar,M)}
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 tabular">
        ${renderArmorStatBox(ar,'grp','gRP','Generelle Rüstungspunkte (gRP) des Schildes beim Blocken – Zahl oder Formel wie floor(WK/10)',M,{wrapStyle:'background:var(--st-ok-s);border-color:var(--st-ok-b);',lblCls:'font-bold',lblStyle:'color:var(--st-ok)'})}
        ${renderArmorStatBox(ar,'mentalProt','mRP','Mentale Rüstungspunkte (mRP) des Schildes – Zahl oder Formel wie floor(WK/10)',M,{wrapStyle:'background:color-mix(in srgb,var(--st-mlp) 12%,transparent);border-color:color-mix(in srgb,var(--st-mlp) 45%,transparent);',lblCls:'font-bold',lblStyle:'color:var(--st-mlp)'})}
        ${renderArmorStatBox(ar,'protCut','Schnitt','Schild-Rüstung gegen Schnitt – Zahl oder Formel',M)}
        ${renderArmorStatBox(ar,'protPierce','Durchstoß','Schild-Rüstung gegen Durchstoß – Zahl oder Formel',M)}
        ${renderArmorStatBox(ar,'protImpact','Einschlag','Schild-Rüstung gegen Einschlag – Zahl oder Formel',M)}
        ${renderEqCustomValBoxes('armor',ar.id,ar.customProt,'del-armor-prot',M)}
      </div>
    </div>
    <div class="pt-2 border-t bdr-line space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider" style="color:var(--st-warn)">${icon('sword','w-3 h-3')}<span>Schild-Schadenswerte</span></span>
          <div class="st-pool-seg inline-flex flex-wrap gap-0.5 p-0.5 rounded-lg border bdr-line" style="background:var(--st-subtle)" data-tip="Schadenspool für Angriffe mit dem Schild (auch AP/mAP-Abzug möglich)">
            <button type="button" data-action="set-ar-dmgpool" data-id="${ar.id}" data-pool="lp" class="st-wg-btn h-[22px] text-[10px] px-2 !border-0 ${shPool==='lp'?'is-active':''}">LP</button>
            <button type="button" data-action="set-ar-dmgpool" data-id="${ar.id}" data-pool="mlp" class="st-wg-btn h-[22px] text-[10px] px-2 !border-0 ${shPool==='mlp'?'is-active':''}">mLP</button>
            <button type="button" data-action="set-ar-dmgpool" data-id="${ar.id}" data-pool="both" class="st-wg-btn h-[22px] text-[10px] px-2 !border-0 ${shPool==='both'?'is-active':''}">LP+mLP</button>
            <button type="button" data-action="set-ar-dmgpool" data-id="${ar.id}" data-pool="ap" class="st-wg-btn h-[22px] text-[10px] px-2 !border-0 ${shPool==='ap'?'is-active':''}">AP</button>
            <button type="button" data-action="set-ar-dmgpool" data-id="${ar.id}" data-pool="map" class="st-wg-btn h-[22px] text-[10px] px-2 !border-0 ${shPool==='map'?'is-active':''}">mAP</button>
            <button type="button" data-action="set-ar-dmgpool" data-id="${ar.id}" data-pool="ap_map" class="st-wg-btn h-[22px] text-[10px] px-2 !border-0 ${shPool==='ap_map'?'is-active':''}">AP+mAP</button>
          </div>
        </div>
        <button type="button" data-action="add-armor-dmg" data-id="${ar.id}" data-tip="Benutzerdefinierten Schadenswert für Schildangriffe hinzufügen (z.B. Schock, Feuer)" class="st-wg-btn px-2 shrink-0">+ Wert</button>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 tabular">
        ${renderArmorStatBox(ar,'dmgCut','Schnitt','Schnittschaden-Bonus bei Schildangriff – Zahl oder Formel',M,{placeholder:'-'})}
        ${renderArmorStatBox(ar,'dmgPierce','Durchstoß','Durchstoßschaden-Bonus bei Schildangriff – Zahl oder Formel',M,{placeholder:'-'})}
        ${renderArmorStatBox(ar,'dmgImpact','Einschlag','Einschlagschaden-Bonus bei Schildangriff – Zahl oder Formel',M,{placeholder:'-'})}
        ${(shPool==='ap'||shPool==='ap_map'||String(ar.dmgApBonus||'').trim())?renderArmorStatBox(ar,'dmgApBonus','AP-Abzug','Zusätzlicher AP-Abzug bei Schildangriff – Zahl oder Formel',M,{wrapStyle:'background:var(--st-warn-s);border-color:var(--st-warn-b);',lblCls:'font-bold',lblStyle:'color:var(--st-warn)',placeholder:'0'}):''}
        ${(shPool==='map'||shPool==='ap_map'||String(ar.dmgMapBonus||'').trim())?renderArmorStatBox(ar,'dmgMapBonus','mAP-Abzug','Zusätzlicher mAP-Abzug bei Schildangriff – Zahl oder Formel',M,{wrapStyle:'background:var(--st-info-s);border-color:var(--st-info-b);',lblCls:'font-bold',lblStyle:'color:var(--st-info)',placeholder:'0'}):''}
        ${renderEqCustomValBoxes('armorDmg',ar.id,ar.customDmg,'del-armor-dmg',M)}
      </div>
    </div>
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start pt-2 border-t bdr-line">
      <div class="lg:col-span-7 min-w-0">${renderEqTagBar('armor',ar,S.armorTagList,'armorTags','Rüstungs-Tags')}</div>
      <div class="lg:col-span-5 min-w-0">
        <label class="block text-[11px] font-bold t-mut mb-1">Notizen</label>
        <input data-arf="${ar.id}:notes" type="text" value="${esc(ar.notes)}" placeholder="Notizen" class="inp w-full min-w-0 text-xs"/>
      </div>
    </div>
    ${renderEqInflictStatusBlock('armor',ar)}
    ${renderEqModsBlock('armor',ar)}
  </div>`;
}

export function renderArmorCard(ar,idx,len,hzNames,opts={}){
  if(isArmorShield(ar)) return renderShieldCard(ar,idx,len,opts);
  const localEdit=Boolean(opts?.localEdit);
  const M=calcActiveMods();
  const colStyle=ar.color?`style="color:${esc(ar.color)}"`:'', winStyle=cardColorStyle(ar);
  const isEq=ar.equipped!==false;
  const hdrRow=`<div class="flex items-center gap-1.5 min-w-0">
    <button type="button" data-action="toggle-eqitem-collapse" data-kind="armor" data-id="${ar.id}" aria-label="${ar.collapsed?'Rüstung ausklappen':'Rüstung einklappen'}" data-tip="${ar.collapsed?'Rüstung ausklappen':'Rüstung einklappen'}" aria-expanded="${!ar.collapsed}" class="st-wg-btn is-icon">${icon(ar.collapsed?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>
    <span draggable="true" data-drag-eqitem="armor:${ar.id}" data-tip="Ziehen zum Sortieren" class="st-inv-drag">${icon('grip','w-3.5 h-3.5')}</span>
    ${renderItemBadgeHtml(ar)}
    ${renderEqMiniThumb('armor',ar.id,ar.img)}
    <input data-arf="${ar.id}:name" type="text" value="${esc(ar.name)}" ${colStyle} placeholder="Rüstungsname..." class="inp-line flex-1 min-w-0 text-sm font-bold"/>
    <button type="button" data-action="toggle-ar-eq" data-id="${ar.id}" data-tip="Rüstung an-/ablegen (steuert aktive Rüstungs-Tags bei Proben)" class="st-wg-btn px-2 whitespace-nowrap ${isEq?'is-active':''}">${icon(isEq?'check':'minus','w-3 h-3')}<span class="hidden sm:inline">${isEq?'Angelegt':'Abgelegt'}</span></button>
    ${localEdit?eqCardEditBtn('armor',ar.id,true):''}
    ${renderEqItemMenuBtn('armor',ar.id)}
  </div>`;
  const evGrp=evalEqStatVal(ar.grp,M,S), evMrs=evalEqStatVal(ar.mentalProt,M,S), evCut=evalEqStatVal(ar.protCut,M,S), evPrc=evalEqStatVal(ar.protPierce,M,S), evImp=evalEqStatVal(ar.protImpact,M,S);
  const effGrpInfo=getArmorPieceEffectiveGrp(ar,M,S);
  const hasGrpVal=effGrpInfo.total!==0||evGrp.isFormula;
  const hasMrsVal=evMrs.val!==0||evMrs.isFormula;
  const grpDispTxt=effGrpInfo.tag?`gRP ${effGrpInfo.total} (${evGrp.val}${fmtSign(effGrpInfo.tag)})`:fmtArmorPillStat(evGrp,'gRP ');
  const zonesList=Array.isArray(ar.zones)?ar.zones.filter(Boolean):[];
  const missingZonesWarn=isEq&&hasGrpVal&&!zonesList.length;
  if(ar.collapsed){
    return `<div data-eqitem="armor:${ar.id}" class="st-eq-card ${isEq?'':'is-off'}" ${winStyle}>
      ${hdrRow}
      <div class="flex flex-wrap items-center gap-1.5 tabular min-w-0">
        <span class="st-eq-badge is-ok" data-tip="${esc(evGrp.isFormula?`gRP (physisch, gilt an markierten Zonen)\nFormel: ${evGrp.expr}\nRechnung: ${evGrp.breakdown}`:`Generelle Rüstungspunkte (gRP): gilt an den markierten Trefferzonen${zonesList.length?` (${zonesList.join(', ')})`:' (noch keine Zone markiert)'}`).replace(/\n/g,'&#10;')}">${icon('shield','w-3 h-3')}<span>${esc(grpDispTxt)}${zonesList.length&&hasGrpVal?` → ${esc(zonesList.join(', '))}`:''}</span></span>
        ${missingZonesWarn?`<span class="st-eq-badge is-warn" data-tip="Diese Rüstung gibt gRP, hat aber noch keine Trefferzone markiert – bitte ausklappen und Zonen wählen">${icon('alertTriangle','w-3 h-3')}<span>Keine Zone</span></span>`:''}
        ${hasMrsVal?`<span class="st-eq-badge is-mlp" data-tip="${esc(evMrs.isFormula?`mRP (Geist/Seele · immer global ohne Trefferzonen)\nFormel: ${evMrs.expr}\nRechnung: ${evMrs.breakdown}`:'Mentale Rüstungspunkte (mRP): wirkt immer global für Geist/Seele – unabhängig von Trefferzonen').replace(/\n/g,'&#10;')}">${icon('brain','w-3 h-3')}<span>${esc(fmtArmorPillStat(evMrs,'mRP '))} (Geist)</span></span>`:''}
        <span class="st-eq-badge max-w-full whitespace-normal break-words">Schnitt ${esc(fmtArmorPillStat(evCut))} · Durchstoß ${esc(fmtArmorPillStat(evPrc))} · Einschlag ${esc(fmtArmorPillStat(evImp))}${fmtEvalCustomValSummarySuffix(ar.customProt,M,S)}</span>
        ${zonesList.length&&!hasGrpVal?`<span class="st-eq-badge max-w-full whitespace-normal break-words">${icon('target','w-3 h-3')}<span>${esc(zonesList.join(', '))}</span></span>`:''}
        ${renderEqModsSummaryPills(ar)}
      </div>
    </div>`;
  }
  const dynOpen=Boolean(UI.eqDynOpen?.[ar.id]);
  return `<div data-eqitem="armor:${ar.id}" class="st-eq-card ${isEq?'':'is-off'}" ${winStyle}>
    ${hdrRow}
    <div class="pt-2 border-t bdr-line space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="text-[10px] font-bold uppercase tracking-wider" style="color:var(--st-ok)">Schutzwerte</span>
          <span class="text-[10px] t-mut">(Zahl oder dynamische Formel wie floor(WK/10))</span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" data-action="open-eq-dyn" data-id="${ar.id}" data-field="grp" data-tip="Dynamische Skalierung für beliebige Rüstungs-Werte einstellen (z. B. WK/10 abgerundet)" class="st-wg-btn px-2 shrink-0 ${dynOpen?'is-active':''}">${icon('sliders','w-3 h-3')}<span>Skalierung</span></button>
          <button type="button" data-action="add-armor-prot" data-id="${ar.id}" data-tip="Benutzerdefinierten Schutzwert hinzufügen (z.B. Energie, Feuer)" class="st-wg-btn px-2">+ Wert</button>
        </div>
      </div>
      ${renderArmorDynBuilderHtml(ar,M)}
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 tabular">
        ${renderArmorStatBox(ar,'grp','gRP','Generelle Rüstungspunkte (gRP) gegen physischen Schaden – gilt an allen unten markierten Trefferzonen. Zahl oder Formel wie floor(WK/10)',M,{wrapStyle:'background:var(--st-ok-s);border-color:var(--st-ok-b);',lblCls:'font-bold',lblStyle:'color:var(--st-ok)'})}
        ${renderArmorStatBox(ar,'mentalProt','mRP','Mentale Rüstungspunkte (mRP) gegen mLP-Schaden – wirkt bei angelegter Rüstung immer global für Geist/Seele (nie an Trefferzonen gebunden)',M,{wrapStyle:'background:color-mix(in srgb,var(--st-mlp) 12%,transparent);border-color:color-mix(in srgb,var(--st-mlp) 45%,transparent);',lblCls:'font-bold',lblStyle:'color:var(--st-mlp)'})}
        ${renderArmorStatBox(ar,'protCut','Schnitt','Rüstung gegen Schnitt – Zahl oder Formel',M)}
        ${renderArmorStatBox(ar,'protPierce','Durchstoß','Rüstung gegen Durchstoß – Zahl oder Formel',M)}
        ${renderArmorStatBox(ar,'protImpact','Einschlag','Rüstung gegen Einschlag – Zahl oder Formel',M)}
        ${renderEqCustomValBoxes('armor',ar.id,ar.customProt,'del-armor-prot',M)}
      </div>
      ${(hasGrpVal&&hasMrsVal)?`<div class="flex flex-wrap items-center gap-1.5 pt-0.5">
        <span class="st-eq-badge is-ok">${icon('shield','w-3 h-3')}<span>gRP (${effGrpInfo.total}): ${zonesList.length?esc(zonesList.join(', ')):'noch keine Trefferzone gewählt'}</span></span>
        <span class="st-eq-badge is-mlp">${icon('brain','w-3 h-3')}<span>mRP (${evMrs.val}): Geist/Seele (immer global)</span></span>
      </div>`:''}
    </div>
    <div class="pt-2 border-t bdr-line space-y-2 text-xs">
      ${(()=>{
        const subGroups=(S.hitZones||[]).map(z=>({main:String(z?.zone||'').trim(),subs:(Array.isArray(z?.subZones)?z.subZones:[]).map(sz=>String(sz?.zone||'').trim()).filter(Boolean)})).filter(g=>g.main&&g.subs.length);
        const allSubKeys=new Set(subGroups.flatMap(g=>g.subs.map(s=>`${g.main}: ${s}`.toLowerCase())));
        const activeSubZones=(ar.zones||[]).filter(z=>allSubKeys.has(String(z||'').toLowerCase()));
        const subOpen=Boolean(UI.arSubZonesOpen?.[ar.id]);
        const customOnly=[...new Set([...(ar.extraZones||[]),...(ar.zones||[])])].filter(zn=>zn&&!hzNames.some(h=>h.toLowerCase()===zn.toLowerCase())&&!allSubKeys.has(zn.toLowerCase()));
        return `<div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            <label class="block text-[11px] font-bold t-mut">Abgedeckte Trefferzonen <span class="font-normal opacity-80">(physische gRP &amp; RS – mRP gilt immer global)</span></label>
            ${missingZonesWarn?`<span class="st-eq-badge is-warn">${icon('alertTriangle','w-3 h-3')}<span>Bitte Zonen für gRP markieren</span></span>`:''}
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${subGroups.length?`<button type="button" data-action="toggle-ar-subzones" data-id="${ar.id}" data-tip="Spezifische Teilzonen wie „Kopf: Gesicht“ oder „Arm links: Hand“ auswählen (für Teilrüstungen)" class="st-wg-btn px-2 ${subOpen||activeSubZones.length?'is-active':''}">${icon('search','w-3 h-3')}<span>Teilzonen${activeSubZones.length?` (${activeSubZones.length})`:''}</span>${icon(subOpen?'chevronDown':'chevronRight','w-3 h-3')}</button>`:''}
            <button type="button" data-action="open-ar-zone-picker" data-id="${ar.id}" aria-haspopup="menu" aria-expanded="false" data-tip="Trefferzonen &amp; Teilzonen bequem per Popover/Bottom-Sheet mehrfach an- &amp; abwählen" class="st-wg-btn px-2 is-active">${icon('target','w-3 h-3')}<span>Zonen (${(ar.zones||[]).length})</span>${icon('chevronDown','w-3 h-3')}</button>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${hzNames.map(zn=>{
            const on=(ar.zones||[]).some(z=>z.toLowerCase()===zn.toLowerCase());
            return `<button type="button" data-action="toggle-ar-zone" data-id="${ar.id}" data-zone="${esc(zn)}" data-tip="Vollzone „${esc(zn)}“ (deckt automatisch alle Detailzonen von ${esc(zn)} ab)" class="st-wg-btn px-2 ${on?'is-active':''}">${on?icon('check','w-3 h-3'):''}<span>${esc(zn)}</span></button>`;
          }).join('')}
          ${!subOpen?activeSubZones.map(zn=>`<button type="button" data-action="toggle-ar-zone" data-id="${ar.id}" data-zone="${esc(zn)}" data-tip="Teilzone aktiv – klicken zum Entfernen" class="st-wg-btn px-2 is-active">${icon('check','w-3 h-3')}<span>${esc(zn)}</span></button>`).join(''):''}
          ${customOnly.map(zn=>{
            const on=(ar.zones||[]).some(z=>z.toLowerCase()===zn.toLowerCase());
            return `<span class="inline-flex items-center"><button type="button" data-action="toggle-ar-zone" data-id="${ar.id}" data-zone="${esc(zn)}" class="st-wg-btn px-2 rounded-r-none ${on?'is-active':''}">${on?icon('check','w-3 h-3'):''}<span>${esc(zn)}</span></button><button type="button" data-action="del-ar-zone" data-id="${ar.id}" data-zone="${esc(zn)}" aria-label="Eigene Zone löschen" data-tip="Eigene Zone „${esc(zn)}“ löschen" class="st-wg-btn is-icon rounded-l-none border-l-0">${icon('close','w-3 h-3')}</button></span>`;
          }).join('')}
        </div>
        ${subOpen&&subGroups.length?`<div class="p-2 rounded-lg border space-y-2" style="background:var(--st-subtle);border-color:var(--st-info-b)">
          <div class="text-[10px] font-bold" style="color:var(--st-info)">Spezifische Teilzonen (schützen nur den gewählten Teilbereich; Vollzonen decken immer alle Teilzonen ab):</div>
          <div class="space-y-1.5">${subGroups.map(g=>{
            const fullOn=(ar.zones||[]).some(z=>z.toLowerCase()===g.main.toLowerCase());
            return `<div class="flex flex-wrap items-center gap-1"><span class="text-[10px] font-bold t-mut min-w-[74px]">${esc(g.main)}:</span>${g.subs.map(sn=>{
              const key=`${g.main}: ${sn}`;
              const on=(ar.zones||[]).some(z=>z.toLowerCase()===key.toLowerCase());
              return `<button type="button" data-action="toggle-ar-zone" data-id="${ar.id}" data-zone="${esc(key)}" class="st-wg-btn h-[22px] text-[10px] px-2 ${on?'is-active':fullOn?'opacity-50':''}">${on?icon('check','w-3 h-3'):''}<span>${esc(sn)}</span></button>`;
            }).join('')}</div>`;
          }).join('')}</div>
        </div>`:''}`;
      })()}
      <div class="flex items-center gap-1.5 w-full sm:max-w-xs">
        <input id="inpArCz_${ar.id}" data-ar-zone-draft="${ar.id}" type="text" value="${esc(UI.arZoneDrafts?.[ar.id]||'')}" placeholder="Weitere Zonen..." class="inp py-1 px-2 text-xs flex-1 min-w-0"/>
        <button type="button" data-action="add-ar-zone" data-id="${ar.id}" data-tip="Eingetragene Zone speichern &amp; als anwählbaren Button hinzufügen (oder Enter drücken)" class="btn btn-ok py-1 px-2.5 text-[11px] shrink-0">+ Zone</button>
      </div>
    </div>
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start pt-2 border-t bdr-line">
      <div class="lg:col-span-7 min-w-0">${renderEqTagBar('armor',ar,S.armorTagList,'armorTags','Rüstungs-Tags')}</div>
      <div class="lg:col-span-5 min-w-0">
        <label class="block text-[11px] font-bold t-mut mb-1">Notizen</label>
        <input data-arf="${ar.id}:notes" type="text" value="${esc(ar.notes)}" placeholder="Notizen" class="inp w-full min-w-0 text-xs"/>
      </div>
    </div>
    ${renderEqModsBlock('armor',ar)}
  </div>`;
}

export function renderInvSecSlot(parentId,beforeSecId){
  return `<div data-inv-sec-slot="${esc(parentId)}" data-before-sec="${esc(beforeSecId||'')}" class="pw-sec-slot"></div>`;
}

function renderInvConsumableBlock(it){
  const isCons=Boolean(it.consumable);
  const effList=Array.isArray(it.consumeEffects)?it.consumeEffects:[];
  const activeEffs=effList.filter(e=>e&&String(e.res||'').trim()&&toInt(e.amt,0)>0);
  const stList=Array.isArray(it.consumeStatuses)?it.consumeStatuses:[];
  const charges=Math.max(0,toInt(it.charges,1));
  const maxCharges=Math.max(1,toInt(it.maxCharges,Math.max(1,charges)));
  const unlimited=Boolean(it.unlimitedCharges);
  const canUse=isCons&&(activeEffs.length>0||stList.length>0)&&(unlimited||charges>0);
  const availRes=getAvailableUseResources();
  const activeFxForItem=isCons?listActiveFx().filter(f=>String(f.powerId||'').startsWith(`consumable:${it.id}:`)):[];
  return `<div class="p-2.5 rounded-xl border space-y-2 min-w-0" style="${isCons?'border-color:var(--st-ok-b);background:var(--st-ok-s)':'border-color:var(--bdr);background:var(--st-subtle)'}">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <label class="inline-flex items-center gap-2 text-xs font-bold cursor-pointer" style="color:${isCons?'var(--st-ok)':'var(--mut)'}">
        <input type="checkbox" data-action="toggle-inv-consumable" data-id="${esc(it.id)}" ${isCons?'checked':''}/>
        <span class="inline-flex items-center gap-1">${icon('flask','w-3.5 h-3.5')}<span>Verbrauchbar / Trank / Buff</span></span>
      </label>
      ${isCons?`<button type="button" data-action="use-inv-item" data-id="${esc(it.id)}" ${canUse?'':'disabled'} class="btn btn-ok py-1 px-2.5 text-xs font-bold shrink-0 ${canUse?'':'opacity-50'}">${icon('flask','w-3.5 h-3.5')}<span>Verwenden ${unlimited?'(∞)':`(${charges}/${maxCharges})`}</span></button>`:''}
    </div>
    ${activeFxForItem.length?`<div class="flex flex-wrap items-center gap-1.5">${activeFxForItem.map(f=>`<span class="st-eq-badge is-info tabular">${icon('sparkles','w-3 h-3')}<span>aktiv · ${esc(f.name)} · ${esc(fxLeftLabel(f))}</span><button type="button" data-action="fx-end" data-kind="${esc(f.kind)}" data-id="${esc(f.powerId)}" aria-label="Effekt beenden" data-tip="Effekt vorzeitig beenden" class="ml-0.5 inline-flex items-center hover:opacity-100 opacity-75 cursor-pointer">${icon('close','w-3 h-3')}</button></span>`).join('')}</div>`:''}
    ${isCons?`<div class="space-y-2 pt-1.5 border-t bdr-line">
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs tabular">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[10px] font-bold t-mut uppercase tracking-wider">Aufladungen:</span>
          ${!unlimited?`<div class="st-qty-stepper">
            <button type="button" data-action="step-inv-charges" data-id="${esc(it.id)}" data-d="-1" ${charges<=0?'disabled':''} aria-label="Aufladung minus 1" class="st-qty-btn">−</button>
            <input data-inv-charge="${esc(it.id)}:charges" type="text" inputmode="numeric" value="${charges}" class="inp w-10 text-center font-bold py-0.5 px-1 text-xs !border-0 !bg-transparent"/>
            <span class="t-mut font-bold text-[11px]">/</span>
            <input data-inv-charge="${esc(it.id)}:maxCharges" type="text" inputmode="numeric" value="${maxCharges}" data-tip="Maximale Aufladungen" class="inp w-10 text-center font-semibold py-0.5 px-1 text-xs t-mut !border-0 !bg-transparent"/>
            <button type="button" data-action="step-inv-charges" data-id="${esc(it.id)}" data-d="1" aria-label="Aufladung plus 1" class="st-qty-btn">+</button>
          </div>`:`<span class="st-eq-badge is-ok">∞ Unbegrenzt</span>`}
        </div>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          <label class="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" data-action="toggle-inv-unlimited" data-id="${esc(it.id)}" ${unlimited?'checked':''}/> Unbegrenzt</label>
          <label class="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" data-action="toggle-inv-overmax" data-id="${esc(it.id)}" ${it.consumeOverMax?'checked':''}/> Über Max erlauben</label>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        ${effList.map((ef,eIdx)=>{
          const rCol=getSecCol(ef.res)||'var(--st-ok)';
          return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border tabular" style="background:var(--surf2);border-color:color-mix(in srgb,${esc(rCol)} 55%,var(--bdr))">
            <span class="text-xs font-bold" style="color:var(--st-ok)">+</span>
            <input data-inv-eff-amt="${esc(it.id)}:${eIdx}" type="text" inputmode="numeric" value="${esc(ef.amt)}" class="inp !py-0 !px-1 w-11 h-6 text-center font-bold text-xs tabular"/>
            <span class="text-xs font-bold px-0.5" style="color:${esc(rCol)}">${esc(getResLabel(ef.res))}</span>
            <button type="button" data-action="rm-inv-eff" data-id="${esc(it.id)}" data-eidx="${eIdx}" aria-label="Effekt entfernen" data-tip="Effekt entfernen" class="t-mut hover:text-rose-400 inline-flex items-center px-0.5 cursor-pointer">${icon('close','w-3 h-3')}</button>
          </span>`;
        }).join('')}
        <select data-add-inv-eff="${esc(it.id)}" class="inp py-1 px-2 text-xs font-semibold ${effList.length?'w-auto max-w-full':'flex-1 min-w-[160px] max-w-full'}">
          <option value="">+ Sekundärattribut gutschreiben...</option>
          ${availRes.map(r=>`<option value="${esc(r.res)}">${esc(r.label)}</option>`).join('')}
        </select>
      </div>
      <div class="pt-1.5 border-t bdr-line space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1">
          <span class="inline-flex items-center gap-1 text-[11px] font-bold" style="color:var(--st-info)">${icon('sparkles','w-3 h-3')}<span>Statuseffekte an sich selbst (Runden-Laufzeit)</span></span>
          <span class="text-[10px] t-mut">Bei „Verwenden“ aktiv</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${renderTimedStatusChipRowHtml(stList,{prefix:'inv',itemKey:it.id,rmAction:'rm-inv-status',rmDataAttrs:`data-id="${esc(it.id)}"`})}
          <select data-add-inv-status="${esc(it.id)}" class="inp py-1 px-2 text-xs font-semibold ${stList.length?'w-auto max-w-full':'flex-1 min-w-[170px] max-w-full'}">
            <option value="">+ Statuseffekt (Buff/Debuff) hinzufügen...</option>
            ${renderTimedStatusOptionsHtml()}
          </select>
        </div>
      </div>
    </div>`:''}
  </div>`;
}

export function renderInvItemCard(it,idx,len,invSecs){
  const hasInvSec=invSecs.length>0;
  const curSecId=(it.sectionId&&invSecs.some(s=>s.id===it.sectionId))?it.sectionId:'';
  const curSecObj=curSecId?invSecs.find(s=>s.id===curSecId):null;
  const colStyle=it.color?`style="color:${esc(it.color)}"`:'', winStyle=cardColorStyle(it);
  const qtyTxt=String(it.qty??'').trim();
  const catTxt=String(it.category??'').trim();
  const noteTxt=String(it.notes??'').trim();
  const lnk=it.linkedEq&&typeof it.linkedEq==='object'?it.linkedEq:null;
  const lnkSrc=lnk?findEqItem(lnk.kind,lnk.id):null;
  const lnkBadgeHtml=lnk?(()=>{
    const isLnkShield=lnk.kind==='armor'&&isArmorShield(lnkSrc);
    const cfg=lnk.kind==='weapon'
      ?{svg:lnkSrc?.wType==='ranged'?'crosshair':'sword',lbl:lnkSrc?.equipped===false?'Waffe (Abgel.)':'Waffe',tone:'is-info'}
      :isLnkShield
        ?{svg:'shield',lbl:lnkSrc?.equipped===false?'Schild (Abgel.)':'Schild',tone:'is-info'}
        :lnk.kind==='armor'
          ?{svg:'shield',lbl:lnkSrc?.equipped===false?'Rüstung (Abgel.)':'Rüstung',tone:'is-ok'}
          :{svg:'target',lbl:'Munition',tone:'is-warn'};
    return `<button type="button" data-action="jump-eq-item" data-kind="${esc(lnk.kind)}" data-id="${esc(lnk.id)}" data-tip="Automatisch mit ${cfg.lbl} verknüpft – klicken zum Springen" class="st-eq-badge ${cfg.tone} cursor-pointer hover:brightness-110">${icon(cfg.svg,'w-3 h-3')}<span class="hidden sm:inline">${cfg.lbl}</span>${icon('arrowUpRight','w-3 h-3 opacity-75')}</button>`;
  })():'';
  const invEqOn=Boolean(!lnk&&it.equipped===true);
  const isCons=!lnk&&Boolean(it.consumable);
  const consEffs=isCons?(Array.isArray(it.consumeEffects)?it.consumeEffects:[]).filter(e=>e&&String(e.res||'').trim()&&toInt(e.amt,0)>0):[];
  const consSts=isCons?(Array.isArray(it.consumeStatuses)?it.consumeStatuses:[]).filter(s=>s&&STATUS_DEFS.some(d=>d.k===s.k)):[];
  const consCharges=Math.max(0,toInt(it.charges,1));
  const consMax=Math.max(1,toInt(it.maxCharges,Math.max(1,consCharges)));
  const consUnlimited=Boolean(it.unlimitedCharges);
  const canUseCons=isCons&&(consEffs.length>0||consSts.length>0)&&(consUnlimited||consCharges>0);
  const fmtConsDur=s=>s.durType&&s.durType!=='phases'?(s.durType==='manual'?'':durLabel(s.durType,s.phases)):(toInt(s.phases,0)>0?`${toInt(s.phases,0)} R.`:'');
  const consTipParts=[
    ...consEffs.map(e=>`+${e.amt} ${getResLabel(e.res)}`),
    ...consSts.map(s=>{const d=STATUS_DEFS.find(x=>x.k===s.k);if(!d)return '';const st=d.stackable!==false&&toInt(s.stacks,1)>1?` ×${toInt(s.stacks,1)}`:'';const dl=fmtConsDur(s);const ph=dl?` (${dl})`:'';return `${d.name}${st}${ph}`;}).filter(Boolean)
  ];
  const consTip=consTipParts.length?`Verwenden: ${consTipParts.join(', ')}${consUnlimited?' (unbegrenzt)':` (Aufladungen: ${consCharges}/${consMax})`}`:'Erst Effekt oder Statuseffekt konfigurieren';
  const useBtnHtml=isCons?`<button type="button" data-action="use-inv-item" data-id="${esc(it.id)}" ${canUseCons?'':'disabled'} data-tip="${esc(consTip)}" class="st-wg-btn px-2 whitespace-nowrap tabular ${canUseCons?'is-active':'opacity-50'}">${icon('flask','w-3 h-3')}<span class="hidden sm:inline">Nutzen</span><span>${consUnlimited?'∞':`${consCharges}/${consMax}`}</span></button>`:'';
  const invEqBtnHtml=!lnk?`<button type="button" data-action="toggle-inv-eq" data-id="${it.id}" data-tip="Gegenstand an-/ablegen (aktiviert dessen Modifikatoren/Nachteile)" class="st-wg-btn px-2 whitespace-nowrap ${invEqOn?'is-active':''}">${icon(invEqOn?'check':'minus','w-3 h-3')}<span class="hidden sm:inline">${invEqOn?'Angelegt':'Abgelegt'}</span></button>`:'';
  const namePh=lnk?(lnk.kind==='weapon'?'Waffenname...':lnk.kind==='armor'?(isArmorShield(lnkSrc)?'Schildname...':'Rüstungsname...'):'Munitionsname...'):'Gegenstand...';
  const hdrRow=`<div class="flex items-center gap-1.5 min-w-0">
    <button type="button" data-action="toggle-eqitem-collapse" data-kind="inv" data-id="${it.id}" aria-label="${it.collapsed?'Gegenstand ausklappen':'Gegenstand einklappen'}" data-tip="${it.collapsed?'Gegenstand ausklappen':'Gegenstand einklappen'}" aria-expanded="${!it.collapsed}" class="st-wg-btn is-icon">${icon(it.collapsed?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>
    <span draggable="true" data-drag-invitem="${it.id}" data-tip="Ziehen zum Sortieren oder Verschieben in einen Beutel" class="st-inv-drag">${icon('grip','w-3.5 h-3.5')}</span>
    ${renderItemBadgeHtml(it)}
    ${renderEqMiniThumb('inv',it.id,it.img)}
    <input data-inv="${it.id}:name" type="text" value="${esc(it.name)}" ${colStyle} placeholder="${namePh}" class="inp-line flex-1 min-w-0 text-sm font-bold"/>
    ${lnkBadgeHtml}
    ${useBtnHtml}
    ${invEqBtnHtml}
    ${it.collapsed&&qtyTxt?`<span data-inv-collapsed-qty="${it.id}" class="st-eq-badge is-acc shrink-0">× ${esc(qtyTxt)}</span>`:''}
    ${renderEqItemMenuBtn('inv',it.id)}
  </div>`;
  const invModsPills=!lnk?renderEqModsSummaryPills(it):'';
  const consPillsHtml=[
    ...consEffs.map(e=>`<span class="st-eq-badge is-ok tabular" style="color:${esc(getSecCol(e.res)||'var(--st-ok)')}">${icon('flask','w-3 h-3')}<span>+${e.amt} ${esc(getResLabel(e.res))}</span></span>`),
    ...consSts.map(s=>{const d=STATUS_DEFS.find(x=>x.k===s.k);if(!d)return '';const st=d.stackable!==false&&toInt(s.stacks,1)>1?` ×${toInt(s.stacks,1)}`:'';const dl=fmtConsDur(s);const ph=dl?` · ${dl}`:'';const tone=d.extended?'is-warn':(d.isPos?'is-ok':'is-danger');return `<span class="st-eq-badge ${tone} tabular">${icon('sparkles','w-3 h-3')}<span>${esc(d.name)}${st}${ph}</span></span>`;})
  ].join('');
  if(it.collapsed){
    const hasBadges=Boolean((catTxt&&catTxt!=='Inventar'&&!lnk)||curSecObj||noteTxt||invModsPills||consPillsHtml);
    return `<div data-inv-item="${it.id}" class="st-eq-card" ${winStyle}>
      ${hdrRow}
      ${hasBadges?`<div class="flex flex-wrap items-center gap-1.5 min-w-0">
        ${catTxt&&catTxt!=='Inventar'&&!lnk?`<span class="st-eq-badge">${esc(catTxt)}</span>`:''}
        ${curSecObj?`<span class="st-eq-badge is-acc" data-inv-sec-lbl="${curSecObj.id}">${icon('backpack','w-3 h-3')}<span>${esc(curSecObj.name||'Beutel')}</span></span>`:''}
        ${consPillsHtml}
        ${invModsPills}
        ${noteTxt?`<span class="text-[11px] t-mut truncate max-w-full inline-flex items-center gap-1">${icon('notes','w-3 h-3')}<span>${esc(noteTxt)}</span></span>`:''}
      </div>`:''}
    </div>`;
  }
  return `<div data-inv-item="${it.id}" class="st-eq-card" ${winStyle}>
    ${hdrRow}
    <div class="pt-2 border-t bdr-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
      <div class="min-w-0">
        <label class="block text-[10px] font-bold t-mut mb-0.5">MENGE${lnk?.kind==='ammo'?' (SYNCHRON)':''}</label>
        <input data-inv="${it.id}:qty" type="text" value="${esc(it.qty)}" placeholder="1" class="inp w-full min-w-0 text-center font-bold py-1.5 px-2 text-xs"/>
      </div>
      <div class="min-w-0">
        <label class="block text-[10px] font-bold t-mut mb-0.5">KATEGORIE</label>
        <input data-inv="${it.id}:category" type="text" value="${esc(it.category)}" placeholder="Inventar" class="inp w-full min-w-0 py-1.5 px-2 text-xs"/>
      </div>
      ${hasInvSec?`<div class="min-w-0">
        <label class="block text-[10px] font-bold t-mut mb-0.5">BEUTEL / SEKTION</label>
        <button type="button" data-action="open-inv-sec-picker" data-id="${it.id}" aria-haspopup="menu" aria-expanded="false" data-tip="Beutel / Sektion zuordnen" class="inp w-full py-1.5 px-2 text-xs font-semibold flex items-center justify-between gap-1.5 text-left cursor-pointer"><span class="inline-flex items-center gap-1.5 truncate"${curSecObj?` data-inv-sec-lbl="${curSecObj.id}"`:''}>${icon('backpack','w-3 h-3 t-mut shrink-0')}<span>${curSecObj?esc(curSecObj.name||'Beutel'):'Ohne Beutel'}</span></span>${icon('chevronDown','w-3.5 h-3.5 t-mut shrink-0')}</button>
      </div>`:''}
      <div class="min-w-0 ${hasInvSec?'':'sm:col-span-2'}">
        <label class="block text-[10px] font-bold t-mut mb-0.5">NOTIZEN</label>
        <input data-inv="${it.id}:notes" type="text" value="${esc(it.notes)}" placeholder="Notizen..." class="inp w-full min-w-0 py-1.5 px-2 text-xs"/>
      </div>
    </div>
    ${!lnk?renderInvConsumableBlock(it):''}
    ${!lnk?renderEqModsBlock('inv',it):''}
  </div>`;
}

function renderWeaponCompactTile(w, M){
  const wm=getWeaponRollMeta(w,M), dw=getWeaponDualWieldInfo(w,S);
  const wSub=getWeaponSubtype(w.wType), isRng=w.wType==='ranged', isEq=w.equipped!==false;
  const col=Boolean(w.collapsed);
  const hasMags=hasActiveMagazines(w);
  const magInfo=hasMags?getWeaponNextShotInfo(w,S):null;
  const nextReload=magInfo?.nextReloadMag||null;
  const linkedAmmo=isRng&&w.ammoId?S.ammos.find(a=>a.id===w.ammoId):null;
  const effAmmo=isRng?(magInfo?.ammo||linkedAmmo||null):null;
  const colStyle=w.color?`style="color:${esc(w.color)}"`:'', winStyle=cardColorStyle(w);
  const wName=String(w.name||'').trim()||wSub.label;
  const rollLabel=`${wm.attrKey}${wm.sk?` + ${wm.sk.name}`:''}`;
  const dwRollTip=dw.isDualWield
    ?`\nBeidhändig bereit (${dw.label}): Einzel ${dw.singleDis?`+${dw.singleDis}N`:'0N'} · Beidhändig +${dw.dualDis}N`
    :(dw.isOffHand?`\nNebenhand: +1N auf Trefferwürfe`:'');
  const rollTip=esc(`Trefferwurf mit ${wName}\nPool: ${wm.attrKey} ${wm.attrVal}${wm.sk?` ${fmtSign(wm.skBonus)} (${wm.sk.name})`:''} = ${wm.pool}${dwRollTip}`);
  const wIco=isRng?'crosshair':'sword';
  const colBtn=`<button type="button" data-action="toggle-eqitem-collapse" data-kind="weapon" data-id="${w.id}" aria-label="${col?'Waffe ausklappen':'Waffe einklappen'}" data-tip="${col?'Waffe ausklappen':'Waffe einklappen'}" aria-expanded="${!col}" class="st-wg-btn is-icon">${icon(col?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>`;
  const eqBtn=`<button type="button" data-action="toggle-wp-eq" data-id="${w.id}" aria-label="${isEq?'Ablegen':'Anlegen'}" data-tip="${isEq?'Angelegt – klicken zum Ablegen':'Abgelegt – klicken zum Anlegen'}" class="st-wg-btn is-icon ${isEq?'is-active':''}">${icon(isEq?'check':'minus','w-3.5 h-3.5')}</button>`;
  const editBtn=eqCardEditBtn('weapon',w.id,false);
  if(col){
    return `<article data-eqitem="weapon:${w.id}" class="st-eq-card !flex-row items-center justify-between !py-1.5 !px-2.5 gap-1.5 ${isEq?'':'is-off'}" ${winStyle}>
      <div class="flex items-center gap-1.5 min-w-0 flex-1">
        ${colBtn}
        ${renderItemBadgeHtml(w,{compact:true})}
        <span class="t-mut shrink-0 inline-flex">${icon(wIco,'w-3.5 h-3.5')}</span>
        <h4 class="text-xs sm:text-sm font-bold leading-tight truncate min-w-0 flex-1" ${colStyle} data-tip="${esc(wName)}">${esc(wName)}</h4>
      </div>
      <div class="flex items-center gap-1 shrink-0 tabular">
        <button type="button" data-action="roll-weapon" data-id="${w.id}" data-wcat="Trefferwurf" data-tip="${rollTip}" class="btn btn-pri h-[26px] py-0 px-2 text-[11px] font-bold shrink-0">${icon('dice','w-3.5 h-3.5')}<span>${wm.pool}</span></button>
        ${eqBtn}
        ${editBtn}
      </div>
    </article>`;
  }
  const dmgParts=[];
  const addDmg=(lbl,v)=>{const s=String(v??'').trim();if(s&&s!=='0'&&s!=='-')dmgParts.push(`${lbl} ${s}`);};
  addDmg('Schnitt',w.dmgCut);
  addDmg('Durchstoß',w.dmgPierce);
  addDmg('Einschlag',w.dmgImpact);
  (Array.isArray(w.customDmg)?w.customDmg:[]).forEach(c=>{const l=String(c?.label||'').trim(),v=String(c?.val??'').trim();if(l&&v&&v!=='0'&&v!=='-')dmgParts.push(`${l} ${v}`);});
  const meleeAttrDmg=!isRng?getMeleeAttrDmgType(wm.attrKey):'';
  const rngEffDmgKey=isRng?(normDmgType(effAmmo?.dmgType)||normDmgType(w.dmgType)):'';
  const dmgTypeTxt=!isRng?(meleeAttrDmg?getDmgTypeLabel(meleeAttrDmg):''):(rngEffDmgKey?getDmgTypeLabel(rngEffDmgKey,[...(w.customDmg||[]),...(effAmmo?.customDmg||[])]):'');
  const wPool=normDmgPool(w.dmgPool);
  const poolBadge=wPool!=='lp'?`<span class="st-eq-badge ${wPool==='mlp'?'is-mlp':wPool==='ap'?'is-warn':'is-info'} uppercase">${esc(wPool)}</span>`:'';
  const handTxt=w.hand==='main'?'Haupt':w.hand==='off'?'Neben':(w.hand==='both'||w.grip==='2h')?'2H':w.hand==='none'?'0H':(w.grip==='1h'?'1H':'');
  const thumbHtml=w.img
    ?`<button type="button" data-action="pick-item-img" data-kind="weapon" data-id="${esc(w.id)}" data-tip="Bild ansehen / ändern" class="st-eq-thumb cursor-pointer"><img src="${esc(safeImgUrl(w.img))}" alt="${esc(wName)}" class="w-full h-full object-cover"/></button>`
    :`<div class="st-eq-thumb">${icon(wIco,'w-4 h-4')}</div>`;

  return `<article data-eqitem="weapon:${w.id}" class="st-eq-card justify-between ${isEq?'':'is-off'}" ${winStyle}>
    <div class="flex items-start gap-2 min-w-0">
      ${colBtn}
      ${thumbHtml}
      <div class="min-w-0 flex-1">
        <div class="flex items-center justify-between gap-1 min-w-0">
          <div class="flex items-center gap-1.5 min-w-0 flex-1">${renderItemBadgeHtml(w,{compact:true})}<h4 class="text-sm font-bold leading-tight truncate" ${colStyle} data-tip="${esc(wName)}">${esc(wName)}</h4></div>
          <div class="flex items-center gap-1 shrink-0">${eqBtn}${editBtn}</div>
        </div>
        <div class="flex flex-wrap items-center gap-1 mt-1 text-[10px] t-mut">
          <span>${esc(wSub.label)}</span>
          ${handTxt?`<span>· ${handTxt}</span>`:''}
          ${poolBadge}
          ${dw.isDualWield?`<span class="st-eq-badge is-warn" data-tip="Beidhändiger Kampf bereit: Einzel ${dw.singleDis?`+${dw.singleDis}N`:'0N'} · Beidhändig +${dw.dualDis}N">${dw.role==='off'?'NH +1N/+2N':'HH 0N/+1N'}</span>`:(dw.isOffHand?`<span class="st-eq-badge is-warn" data-tip="Nebenhand: +1 Nachteil auf Trefferwürfe">+1N</span>`:'')}
        </div>
      </div>
    </div>
    <div class="space-y-1.5 text-xs tabular">
      <div class="st-eq-stat-strip">
        <span class="font-semibold text-[11px] break-words">${dmgParts.length?esc(dmgParts.join(' · ')):'<span class="t-mut">Kein Basisschaden</span>'}</span>
        ${dmgTypeTxt?`<span class="st-eq-badge is-acc shrink-0">${esc(dmgTypeTxt)}</span>`:''}
      </div>
      ${magInfo
        ?`<div class="st-eq-stat-strip" style="background:${magInfo.count===0?'var(--st-danger-s)':'var(--st-warn-s)'};border-color:${magInfo.count===0?'var(--st-danger-b)':'var(--st-warn-b)'}">
            <span class="truncate inline-flex items-center gap-1 font-bold" style="color:${magInfo.count===0?'var(--st-danger)':'var(--st-warn)'}">${icon('package','w-3.5 h-3.5 shrink-0')}<span>${magInfo.count}/${magInfo.cap}${magInfo.ammo?` · ${esc(magInfo.ammo.name||'Mun.')}`:''}</span></span>
            <div class="flex items-center gap-1 shrink-0">
              ${(magInfo.count===0||nextReload)?`<button type="button" data-action="wp-mag-reload" data-wid="${esc(w.id)}" ${!nextReload?'disabled':''} data-tip="${nextReload?`Nachladen: ${esc(nextReload.name)} (${nextReload.count}/${nextReload.cap})`:'Kein geladenes Ersatzmagazin verfügbar'}" class="st-wg-btn h-[22px] px-1.5 text-[10px] ${magInfo.count===0&&nextReload?'is-active':''}">${icon('refresh','w-3 h-3')}<span>Nachladen</span></button>`:''}
              <button type="button" data-action="wp-mag-shoot" data-wid="${esc(w.id)}" ${magInfo.count<=0?'disabled':''} data-tip="1 Schuss aus aktivem Magazin abfeuern" class="btn py-0 px-2 h-[22px] text-[10px] font-bold shrink-0" style="background:var(--surf-solid);border-color:var(--st-warn-b);color:var(--st-warn)">${icon('crosshair','w-3 h-3')}<span>−1</span></button>
            </div>
          </div>`
        :(linkedAmmo?`<div class="st-eq-stat-strip" style="background:var(--st-warn-s);border-color:var(--st-warn-b)">
            <span class="truncate inline-flex items-center gap-1 font-bold" style="color:var(--st-warn)">${icon('target','w-3.5 h-3.5 shrink-0')}<span>${esc(linkedAmmo.name||'Munition')}: <strong data-linked-ammo-qty="${linkedAmmo.id}">${linkedAmmo.qty}</strong></span></span>
            <button type="button" data-action="ammo-step" data-id="${linkedAmmo.id}" data-delta="-1" class="btn py-0 px-2 h-[22px] text-[10px] font-bold shrink-0" style="background:var(--surf-solid);border-color:var(--st-warn-b);color:var(--st-warn)">−1</button>
          </div>`:'')}
      ${(w.tags||[]).length?`<div class="flex flex-wrap gap-1">${w.tags.map(tg=>`<span data-tip="${esc(getTagDesc(S.weaponTagList,tg.name,tg.x))}" class="st-eq-badge cursor-help">${esc(fmtTagLabel(tg.name,tg.x))}</span>`).join('')}</div>`:''}
      ${String(w.notes||'').trim()?`<div class="text-[11px] t-mut truncate inline-flex items-center gap-1 max-w-full" data-tip="${esc(w.notes)}">${icon('notes','w-3 h-3 shrink-0')}<span class="truncate">${esc(w.notes)}</span></div>`:''}
    </div>
    <button type="button" data-action="roll-weapon" data-id="${w.id}" data-wcat="Trefferwurf" data-tip="${rollTip}" class="btn btn-pri w-full py-1.5 px-2.5 text-xs font-bold justify-between tabular">
      <span class="inline-flex items-center gap-1.5 truncate">${icon('dice','w-3.5 h-3.5 shrink-0')}<span class="truncate">${esc(rollLabel)}</span></span>
      <span class="st-eq-badge shrink-0" style="background:color-mix(in srgb,var(--btnTxt) 14%,transparent);border-color:color-mix(in srgb,var(--btnTxt) 24%,transparent);color:var(--btnTxt)">${wm.pool}</span>
    </button>
  </article>`;
}

function renderAmmoCompactTile(am){
  const colStyle=am.color?`style="color:${esc(am.color)}"`:'', winStyle=cardColorStyle(am);
  const amName=String(am.name||'').trim()||'Unbenannte Munition';
  const dmgParts=[];
  const addDmg=(lbl,v)=>{const s=String(v??'').trim();if(s&&s!=='0'&&s!=='-')dmgParts.push(`${lbl} ${s}`);};
  addDmg('Schnitt',am.dmgCut); addDmg('Durchstoß',am.dmgPierce); addDmg('Einschlag',am.dmgImpact);
  (Array.isArray(am.customDmg)?am.customDmg:[]).forEach(c=>{const l=String(c?.label||'').trim(),v=String(c?.val??'').trim();if(l&&v&&v!=='0'&&v!=='-')dmgParts.push(`${l} ${v}`);});
  const magStats=getAmmoMagStats(am.id,S);
  return `<article data-eqitem="ammo:${am.id}" class="st-eq-card" ${winStyle}>
    <div class="flex items-center justify-between gap-2 min-w-0">
      <div class="flex items-center gap-2 min-w-0 flex-1">
        ${renderItemBadgeHtml(am,{compact:true})}
        ${safeImgUrl(am.img)?`<img src="${esc(safeImgUrl(am.img))}" alt="" class="w-8 h-8 rounded-md object-cover border bdr-line shrink-0"/>`:`<span class="w-8 h-8 rounded-md border bdr-line inline-flex items-center justify-center shrink-0" style="background:var(--st-warn-s);color:var(--st-warn)">${icon('crosshair','w-4 h-4')}</span>`}
        <span class="text-sm font-bold truncate" ${colStyle}>${esc(amName)}</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0 tabular">
        <div class="st-qty-stepper">
          <button type="button" data-action="ammo-step" data-id="${am.id}" data-delta="-1" aria-label="Munition minus 1" class="st-qty-btn">−</button>
          <span data-linked-ammo-qty="${am.id}" class="st-qty-val" style="color:var(--st-warn)">${esc(am.qty)}</span>
          <button type="button" data-action="ammo-step" data-id="${am.id}" data-delta="1" aria-label="Munition plus 1" class="st-qty-btn">+</button>
        </div>
        ${eqCardEditBtn('ammo',am.id,false)}
      </div>
    </div>
    ${(dmgParts.length||magStats.inMags>0||(am.tags||[]).length)?`<div class="flex flex-wrap items-center gap-1.5 text-[11px] tabular">
      ${dmgParts.length?`<span class="t-mut font-semibold">${esc(dmgParts.join(' · '))}</span>`:''}
      ${magStats.inMags>0?`<span class="st-eq-badge is-warn">${icon('package','w-3 h-3')}<span>${magStats.inMags} in Mag.</span></span>`:''}
      ${(am.tags||[]).map(tg=>`<span data-tip="${esc(getTagDesc(S.ammoTagList,tg.name,tg.x))}" class="st-eq-badge is-warn cursor-help">${esc(fmtTagLabel(tg.name,tg.x))}</span>`).join('')}
    </div>`:''}
  </article>`;
}

function renderArmorCompactTile(ar, M){
  const isSh=isArmorShield(ar), isEq=ar.equipped!==false;
  const col=Boolean(ar.collapsed);
  const colStyle=ar.color?`style="color:${esc(ar.color)}"`:'', winStyle=cardColorStyle(ar);
  const name=String(ar.name||'').trim()||(isSh?'Schild':'Rüstung');
  const evGrp=evalEqStatVal(ar.grp,M,S), evMrs=evalEqStatVal(ar.mentalProt,M,S), evCut=evalEqStatVal(ar.protCut,M,S), evPrc=evalEqStatVal(ar.protPierce,M,S), evImp=evalEqStatVal(ar.protImpact,M,S);
  const effGrpInfo=getArmorPieceEffectiveGrp(ar,M,S);
  const hasGrpVal=effGrpInfo.total!==0||evGrp.isFormula;
  const hasMrsVal=evMrs.val!==0||evMrs.isFormula;
  const grpDispTxt=effGrpInfo.tag?`gRP ${effGrpInfo.total}`:fmtArmorPillStat(evGrp,'gRP ');
  const zonesList=Array.isArray(ar.zones)?ar.zones.filter(Boolean):[];
  const missingZonesWarn=!isSh&&isEq&&hasGrpVal&&!zonesList.length;
  const sm=isSh?getShieldRollMeta(ar,M):null;
  const colBtn=`<button type="button" data-action="toggle-eqitem-collapse" data-kind="armor" data-id="${ar.id}" aria-label="${col?(isSh?'Schild ausklappen':'Rüstung ausklappen'):(isSh?'Schild einklappen':'Rüstung einklappen')}" data-tip="${col?(isSh?'Schild ausklappen':'Rüstung ausklappen'):(isSh?'Schild einklappen':'Rüstung einklappen')}" aria-expanded="${!col}" class="st-wg-btn is-icon">${icon(col?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>`;
  const eqBtn=`<button type="button" data-action="toggle-ar-eq" data-id="${ar.id}" aria-label="${isEq?'Ablegen':'Anlegen'}" data-tip="${isEq?'Angelegt – klicken zum Ablegen':'Abgelegt – klicken zum Anlegen'}" class="st-wg-btn is-icon ${isEq?'is-active':''}">${icon(isEq?'check':'minus','w-3.5 h-3.5')}</button>`;
  const editBtn=eqCardEditBtn('armor',ar.id,false);
  if(col){
    return `<article data-eqitem="armor:${ar.id}" class="st-eq-card !flex-row items-center justify-between !py-1.5 !px-2.5 gap-1.5 ${isEq?'':'is-off'}" ${winStyle}>
      <div class="flex items-center gap-1.5 min-w-0 flex-1">
        ${colBtn}
        ${renderItemBadgeHtml(ar,{compact:true})}
        <span class="shrink-0 inline-flex" style="color:${isSh?'var(--st-info)':'var(--st-ok)'}">${icon('shield','w-3.5 h-3.5')}</span>
        <h4 class="text-xs sm:text-sm font-bold leading-tight truncate min-w-0 flex-1" ${colStyle} data-tip="${esc(name)}">${esc(name)}</h4>
      </div>
      <div class="flex items-center gap-1 shrink-0 tabular">
        <span class="st-eq-badge is-ok" data-tip="${esc(isSh?'gRP beim Blocken':(zonesList.length?`gRP an: ${zonesList.join(', ')}`:'gRP (keine Trefferzone markiert)'))}">${esc(grpDispTxt)}</span>
        ${hasMrsVal?`<span class="st-eq-badge is-mlp" data-tip="mRP (Geist/Seele · immer global ohne Trefferzonen)">${esc(fmtArmorPillStat(evMrs,'mRP '))}</span>`:''}
        ${isSh&&sm?`<button type="button" data-action="roll-shield" data-id="${ar.id}" data-wcat="Blocken" data-tip="Blocken mit ${esc(name)} (${sm.pool})" class="btn h-[26px] py-0 px-2 text-[11px] font-bold shrink-0" style="border-color:var(--st-info-b);background:var(--st-info-s);color:var(--st-info)">${icon('shield','w-3 h-3')}<span>${sm.pool}</span></button>`:''}
        ${eqBtn}
        ${editBtn}
      </div>
    </article>`;
  }
  const shHandTxt=isSh?(ar.hand==='main'?'Haupt':ar.hand==='off'?'Neben':ar.hand==='both'?'2H':ar.hand==='none'?'0H':''):'';
  const thumbHtml=ar.img
    ?`<button type="button" data-action="pick-item-img" data-kind="armor" data-id="${esc(ar.id)}" data-tip="Bild ansehen / ändern" class="st-eq-thumb cursor-pointer"><img src="${esc(safeImgUrl(ar.img))}" alt="${esc(name)}" class="w-full h-full object-cover"/></button>`
    :`<div class="st-eq-thumb" style="color:${isSh?'var(--st-info)':'var(--st-ok)'}">${icon('shield','w-4 h-4')}</div>`;
  const protParts=[];
  if(evCut.val||evCut.isFormula) protParts.push(`S ${fmtArmorPillStat(evCut)}`);
  if(evPrc.val||evPrc.isFormula) protParts.push(`D ${fmtArmorPillStat(evPrc)}`);
  if(evImp.val||evImp.isFormula) protParts.push(`E ${fmtArmorPillStat(evImp)}`);
  const customProt=fmtEvalCustomValSummarySuffix(ar.customProt,M,S);

  return `<article data-eqitem="armor:${ar.id}" class="st-eq-card justify-between ${isEq?'':'is-off'}" ${winStyle}>
    <div class="flex items-start gap-2 min-w-0">
      ${colBtn}
      ${thumbHtml}
      <div class="min-w-0 flex-1">
        <div class="flex items-center justify-between gap-1">
          <div class="flex items-center gap-1.5 min-w-0 flex-1">${renderItemBadgeHtml(ar,{compact:true})}<h4 class="text-sm font-bold leading-tight truncate" ${colStyle}>${esc(name)}</h4></div>
          <div class="flex items-center gap-1 shrink-0">${eqBtn}${editBtn}</div>
        </div>
        <div class="flex flex-wrap items-center gap-1 mt-1 tabular">
          <span class="st-eq-badge is-ok" data-tip="${esc(isSh?'gRP beim Blocken':(zonesList.length?`gRP an: ${zonesList.join(', ')}`:'gRP (keine Trefferzone markiert)'))}">${icon('shield','w-3 h-3')}<span>${esc(grpDispTxt)}</span></span>
          ${hasMrsVal?`<span class="st-eq-badge is-mlp" data-tip="mRP gilt immer global für Geist/Seele (nie für Trefferzonen)">${icon('brain','w-3 h-3')}<span>${esc(fmtArmorPillStat(evMrs,'mRP '))}</span></span>`:''}
          ${isSh&&sm?`<span class="st-eq-badge is-info">Block ${esc(formatBlockModShort(sm.blockMod))}</span>`:''}
          ${shHandTxt?`<span class="st-eq-badge">${shHandTxt}</span>`:''}
        </div>
      </div>
    </div>
    <div class="space-y-1 text-[11px] tabular">
      ${protParts.length||customProt?`<div class="st-eq-stat-strip font-semibold">${esc(protParts.join(' · '))}${customProt}</div>`:''}
      ${isSh
        ?`<div class="text-[10px] font-bold inline-flex items-center gap-1" style="color:var(--st-info)">${icon('target','w-3 h-3')}<span>Blockzone: ${esc(getEffectiveBlockZoneLabel(ar))}</span></div>`
        :(zonesList.length
          ?`<div class="text-[10px] t-mut break-words">Zonen: <strong style="color:var(--st-ok)">${esc(zonesList.join(', '))}</strong></div>`
          :(missingZonesWarn?`<div class="text-[10px] font-bold inline-flex items-center gap-1" style="color:var(--st-warn)">${icon('alertTriangle','w-3 h-3')}<span>gRP aktiv, aber keine Trefferzone markiert</span></div>`:''))}
      ${(ar.tags||[]).length?`<div class="flex flex-wrap gap-1">${ar.tags.map(tg=>`<span data-tip="${esc(getTagDesc(S.armorTagList,tg.name,tg.x))}" class="st-eq-badge cursor-help">${esc(fmtTagLabel(tg.name,tg.x))}</span>`).join('')}</div>`:''}
    </div>
    ${isSh&&sm?`<div class="grid grid-cols-2 gap-1.5">
      <button type="button" data-action="roll-shield" data-id="${ar.id}" data-wcat="Blocken" data-tip="Blocken mit ${esc(name)} (${sm.pool})" class="btn py-1 px-2 text-xs font-bold tabular" style="border-color:var(--st-info-b);background:var(--st-info-s);color:var(--st-info)">${icon('shield','w-3.5 h-3.5')}<span>Block ${sm.pool}</span></button>
      <button type="button" data-action="roll-shield" data-id="${ar.id}" data-wcat="Trefferwurf" data-tip="Schildangriff mit ${esc(name)} (${sm.pool})" class="btn btn-pri py-1 px-2 text-xs font-bold tabular">${icon('sword','w-3.5 h-3.5')}<span>Stoß ${sm.pool}</span></button>
    </div>`:''}
  </article>`;
}

function renderInvItemActionBits(it){
  const lnk=it.linkedEq&&typeof it.linkedEq==='object'?it.linkedEq:null;
  const lnkSrc=lnk?findEqItem(lnk.kind,lnk.id):null;
  const lnkBadgeHtml=lnk?(()=>{
    const isLnkShield=lnk.kind==='armor'&&isArmorShield(lnkSrc);
    const cfg=lnk.kind==='weapon'
      ?{svg:lnkSrc?.wType==='ranged'?'crosshair':'sword',lbl:'Waffe',tone:'is-info'}
      :isLnkShield
        ?{svg:'shield',lbl:'Schild',tone:'is-info'}
        :lnk.kind==='armor'
          ?{svg:'shield',lbl:'Rüstung',tone:'is-ok'}
          :{svg:'target',lbl:'Munition',tone:'is-warn'};
    return `<button type="button" data-action="jump-eq-item" data-kind="${esc(lnk.kind)}" data-id="${esc(lnk.id)}" data-tip="Verknüpft mit ${cfg.lbl} – klicken zum Springen" class="st-eq-badge ${cfg.tone} cursor-pointer shrink-0 hover:brightness-110">${icon(cfg.svg,'w-3 h-3')}${icon('arrowUpRight','w-2.5 h-2.5 opacity-75')}</button>`;
  })():'';
  const invEqOn=Boolean(!lnk&&it.equipped===true);
  const isCons=!lnk&&Boolean(it.consumable);
  const consEffs=isCons?(Array.isArray(it.consumeEffects)?it.consumeEffects:[]).filter(e=>e&&String(e.res||'').trim()&&toInt(e.amt,0)>0):[];
  const consSts=isCons?(Array.isArray(it.consumeStatuses)?it.consumeStatuses:[]).filter(s=>s&&STATUS_DEFS.some(d=>d.k===s.k)):[];
  const consCharges=Math.max(0,toInt(it.charges,1));
  const consMax=Math.max(1,toInt(it.maxCharges,Math.max(1,consCharges)));
  const consUnlimited=Boolean(it.unlimitedCharges);
  const canUseCons=isCons&&(consEffs.length>0||consSts.length>0)&&(consUnlimited||consCharges>0);
  const useBtnHtml=isCons?`<button type="button" data-action="use-inv-item" data-id="${esc(it.id)}" ${canUseCons?'':'disabled'} data-tip="Verbrauchsgut verwenden" class="st-wg-btn px-2 whitespace-nowrap tabular ${canUseCons?'is-active':'opacity-50'}">${icon('flask','w-3 h-3')}<span>${consUnlimited?'∞':`${consCharges}/${consMax}`}</span></button>`:'';
  const invEqBtnHtml=!lnk?`<button type="button" data-action="toggle-inv-eq" data-id="${it.id}" aria-label="${invEqOn?'Ablegen':'Anlegen'}" data-tip="${invEqOn?'Angelegt – klicken zum Ablegen':'Abgelegt – klicken zum Anlegen'}" class="st-wg-btn is-icon ${invEqOn?'is-active':''}">${icon(invEqOn?'check':'minus','w-3 h-3')}</button>`:'';
  return {lnk,lnkSrc,lnkBadgeHtml,useBtnHtml,invEqBtnHtml,isCons};
}

export function renderInvCompactTable(items, invSecs){
  const list=Array.isArray(items)?items:[];
  if(!list.length) return `<div class="py-4 text-center text-xs t-mut">Keine Gegenstände vorhanden.</div>`;
  const anyNotes=list.some(it=>Boolean(String(it.notes||'').trim()));
  if(isMobileLayout()){
    return `<div class="divide-y divide-white/10">${list.map(it=>{
      const {lnkBadgeHtml,useBtnHtml,invEqBtnHtml}=renderInvItemActionBits(it);
      const colStyle=it.color?`style="color:${esc(it.color)}"`:'';
      const dispName=String(it.name||'').trim()||'Gegenstand';
      const qtyTxt=String(it.qty??'1').trim()||'1';
      const catTxt=String(it.category||'').trim();
      const noteTxt=String(it.notes||'').trim();
      const rowParts=[];
      if(isHex(it.bgColor)) rowParts.push(`background:color-mix(in srgb,${esc(it.bgColor)} 14%,transparent)`);
      if(isHex(it.badgeColor)) rowParts.push(`border-left:4px solid ${esc(it.badgeColor)};padding-left:8px`);
      return `<div data-inv-item="${it.id}" class="py-2 flex flex-col gap-1 min-w-0" ${rowParts.length?`style="${rowParts.join(';')}"`:''}>
        <div class="flex items-center justify-between gap-2 min-w-0">
          <div class="flex items-center gap-1.5 min-w-0 flex-1">
            ${renderItemBadgeHtml(it,{compact:true})}
            ${safeImgUrl(it.img)?`<img src="${esc(safeImgUrl(it.img))}" alt="" class="w-6 h-6 rounded object-cover border bdr-line shrink-0"/>`:''}
            <span class="text-xs font-extrabold truncate" ${colStyle}>${esc(dispName)}</span>
            ${lnkBadgeHtml}
          </div>
          <div class="flex items-center gap-1 shrink-0 tabular">
            <span class="px-1.5 py-0.5 rounded bg-black/25 border bdr-line text-[11px] font-black text-acc">×${esc(qtyTxt)}</span>
            ${useBtnHtml}${invEqBtnHtml}
          </div>
        </div>
        ${(catTxt&&catTxt!=='Inventar')||noteTxt?`<div class="text-[11px] t-mut flex flex-wrap gap-x-2 gap-y-0.5 leading-snug">${catTxt&&catTxt!=='Inventar'?`<span class="font-bold opacity-85">${esc(catTxt)}</span>`:''}${noteTxt?`<span class="break-words">${esc(noteTxt)}</span>`:''}</div>`:''}
      </div>`;
    }).join('')}</div>`;
  }
  return `<div class="overflow-x-auto max-w-full min-w-0"><table class="wg-inv-tbl tabular">
    <thead><tr>
      <th>Gegenstand</th>
      <th class="w-16 text-center">Menge</th>
      <th class="w-28">Kategorie</th>
      <th class="w-24 text-center">Aktion</th>
      ${anyNotes?'<th>Notizen</th>':''}
    </tr></thead>
    <tbody>${list.map(it=>{
      const {lnkBadgeHtml,useBtnHtml,invEqBtnHtml}=renderInvItemActionBits(it);
      const colStyle=it.color?`style="color:${esc(it.color)}"`:'';
      const dispName=String(it.name||'').trim()||'Gegenstand';
      const qtyTxt=String(it.qty??'1').trim()||'1';
      const catTxt=String(it.category||'').trim();
      const noteTxt=String(it.notes||'').trim();
      const trParts=[];
      if(isHex(it.bgColor)) trParts.push(`background:color-mix(in srgb,${esc(it.bgColor)} 16%,transparent)`);
      if(isHex(it.badgeColor)) trParts.push(`box-shadow:inset 4px 0 0 ${esc(it.badgeColor)}`);
      return `<tr data-inv-item="${esc(it.id)}" ${trParts.length?`style="${trParts.join(';')}"`:''}>
        <td class="font-bold"><div class="flex items-center gap-1.5 min-w-0">${renderItemBadgeHtml(it,{compact:true})}${safeImgUrl(it.img)?`<img src="${esc(safeImgUrl(it.img))}" alt="" class="w-6 h-6 rounded object-cover border bdr-line shrink-0"/>`:''}<span class="truncate" ${colStyle}>${esc(dispName)}</span>${lnkBadgeHtml}</div></td>
        <td class="text-center font-black text-acc">${esc(qtyTxt)}</td>
        <td class="text-xs t-mut truncate max-w-[130px]">${esc(catTxt||'—')}</td>
        <td class="text-center"><div class="inline-flex items-center justify-center gap-1">${useBtnHtml}${invEqBtnHtml||(!useBtnHtml?'<span class="t-mut opacity-40">—</span>':'')}</div></td>
        ${anyNotes?`<td class="text-xs t-mut break-words max-w-[280px]">${noteTxt?esc(noteTxt):'<span class="opacity-40">—</span>'}</td>`:''}
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

export function renderInvEditTable(items, invSecs){
  const list=Array.isArray(items)?items:[];
  if(!list.length) return `<div class="py-4 text-center text-xs t-mut">Noch keine Gegenstände eingetragen.</div>`;
  const hasInvSec=invSecs.length>0;
  if(isMobileLayout()){
    return `<div class="space-y-2">${list.map((it,idx)=>renderInvItemCard(it,idx,list.length,invSecs)).join('')}</div>`;
  }
  return `<div class="overflow-x-auto max-w-full min-w-0"><table class="wg-inv-tbl tabular">
    <thead><tr>
      <th class="w-16"></th>
      <th>Gegenstand</th>
      <th class="w-20 text-center">Menge</th>
      <th class="w-32">Kategorie</th>
      ${hasInvSec?'<th class="w-32">Beutel</th>':''}
      <th>Notizen</th>
      <th class="w-28 text-right">Aktionen</th>
    </tr></thead>
    <tbody>${list.map(it=>{
      const {lnk,lnkSrc,lnkBadgeHtml,useBtnHtml,invEqBtnHtml}=renderInvItemActionBits(it);
      const curSecObj=(it.sectionId&&invSecs.some(s=>s.id===it.sectionId))?invSecs.find(s=>s.id===it.sectionId):null;
      const colStyle=it.color?`style="color:${esc(it.color)}"`:'';
      const exp=Boolean(UI.invEditExp?.[it.id]);
      const hasExtra=Boolean(!lnk&&(it.consumable||(it.eqMods||[]).length));
      const namePh=lnk?(lnk.kind==='weapon'?'Waffenname...':lnk.kind==='armor'?(isArmorShield(lnkSrc)?'Schildname...':'Rüstungsname...'):'Munitionsname...'):'Gegenstand...';
      const colCnt=hasInvSec?7:6;
      const trParts=[];
      if(isHex(it.bgColor)) trParts.push(`background:color-mix(in srgb,${esc(it.bgColor)} 16%,transparent)`);
      if(isHex(it.badgeColor)) trParts.push(`box-shadow:inset 4px 0 0 ${esc(it.badgeColor)}`);
      return `<tr data-inv-item="${it.id}" ${trParts.length?`style="${trParts.join(';')}"`:''}>
        <td><div class="inline-flex items-center gap-1">
          ${!lnk?`<button type="button" data-action="toggle-inv-edit-exp" data-id="${it.id}" aria-expanded="${exp}" data-tip="Details (Verbrauchbar/Trank &amp; Modifikatoren) ${exp?'einklappen':'aufklappen'}" class="btn w-6 h-6 p-0 text-[10px] font-black ${exp||hasExtra?'bdr-acc bg-acc-soft text-acc':''}">${exp?'▾':'▸'}</button>`:`<span class="w-6 inline-block"></span>`}
          <span draggable="true" data-drag-invitem="${it.id}" data-tip="Ziehen zum Sortieren oder in einen Beutel legen" class="w-6 h-6 rounded bg-black/25 border bdr-line t-mut text-[11px] font-black cursor-grab select-none inline-flex items-center justify-center">⠿</span>
        </div></td>
        <td class="min-w-[160px]"><div class="flex items-center gap-1.5 min-w-0">${renderItemBadgeHtml(it,{compact:true})}${renderEqMiniThumb('inv',it.id,it.img)}<input data-inv="${it.id}:name" type="text" value="${esc(it.name)}" ${colStyle} placeholder="${namePh}" class="inp-line flex-1 min-w-0 text-xs sm:text-sm font-bold"/>${lnkBadgeHtml}</div></td>
        <td class="text-center"><input data-inv="${it.id}:qty" type="text" value="${esc(it.qty)}" placeholder="1" class="inp w-16 text-center font-bold !py-0.5 !px-1 text-xs"/></td>
        <td><input data-inv="${it.id}:category" type="text" value="${esc(it.category)}" placeholder="Inventar" class="inp-line w-full min-w-0 text-xs"/></td>
        ${hasInvSec?`<td><button type="button" data-action="open-inv-sec-picker" data-id="${it.id}" aria-haspopup="menu" class="inp w-full !py-0.5 !px-1.5 text-[11px] font-semibold flex items-center justify-between gap-1 text-left"><span class="truncate"${curSecObj?` data-inv-sec-lbl="${curSecObj.id}"`:''}>${curSecObj?esc(curSecObj.name||'Beutel'):'Ohne'}</span><span class="t-mut text-[9px]">▾</span></button></td>`:''}
        <td class="min-w-[120px]"><input data-inv="${it.id}:notes" type="text" value="${esc(it.notes)}" placeholder="Notiz..." class="inp-line w-full min-w-0 text-xs"/></td>
        <td class="text-right"><div class="inline-flex items-center justify-end gap-1">${useBtnHtml}${invEqBtnHtml}${renderEqItemMenuBtn('inv',it.id)}</div></td>
      </tr>${!lnk&&exp?`<tr class="bg-black/20"><td colspan="${colCnt}" class="!p-2.5"><div class="space-y-2">${renderInvConsumableBlock(it)}${renderEqModsBlock('inv',it)}</div></td></tr>`:''}`;
    }).join('')}</tbody>
  </table></div>`;
}

export function renderInvTable(items, compact=false){
  const invSecs=Array.isArray(S.invSections)?S.invSections:[];
  if(compact) return renderInvCompactTable(items,invSecs);
  return renderInvEditTable(items,invSecs);
}

export function renderInvSection(sec,sIdx,sibLen=1,depth=0,compact=false){
  const invSecs=Array.isArray(S.invSections)?S.invSections:[];
  const secItems=S.inventory.filter(it=>it.sectionId===sec.id);
  const childSecs=invSecs.filter(s=>(s.parentSectionId||'')===sec.id);
  const colStyle=sec.color?`style="color:${esc(sec.color)}"`:'', winStyle=cardColorStyle(sec);
  return `<section data-inv-sec="${sec.id}" class="subcard p-2.5 sm:p-3 space-y-2.5 border bdr-acc ${depth>0?'bg-black/15':''} min-w-0" ${winStyle}>
    <div class="flex flex-wrap items-center justify-between gap-2 ${sec.collapsed?'':'border-b bdr-line pb-2'}">
      <div class="flex items-center gap-1.5 flex-1 min-w-0">
        <button type="button" data-action="toggle-invsec-collapse" data-id="${sec.id}" data-tip="${sec.collapsed?'Beutel ausklappen':'Beutel einklappen'}" aria-expanded="${!sec.collapsed}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${sec.collapsed?'▸':'▾'}</button>
        ${!compact?`<span draggable="true" data-drag-invsec="${sec.id}" data-tip="Ziehen zum Sortieren oder in einen anderen Beutel legen" class="w-7 h-7 rounded bg-acc-soft border bdr-acc text-acc text-xs font-black cursor-grab select-none shrink-0 inline-flex items-center justify-center">⠿</span>`:''}
        ${renderItemBadgeHtml(sec)}
        ${depth>0?`<span class="text-xs font-black text-acc shrink-0" data-tip="Unterordner (Ebene ${depth+1})">↳</span>`:''}
        ${compact
          ?`<span class="text-sm font-black truncate flex-1 min-w-0" ${colStyle}>🎒 ${esc(sec.name||'Beutel')}</span>`
          :`<input data-invsecf="${sec.id}:name" type="text" value="${esc(sec.name)}" ${colStyle} placeholder="z.B. Rucksack, Gürteltasche..." class="inp-line flex-1 min-w-0 text-sm sm:text-base font-black"/>`}
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular shrink-0">${secItems.length}${childSecs.length?` • ${childSecs.length} ↳`:''}</span>
        ${!compact?`<button type="button" data-action="add-inv" data-sec="${sec.id}" data-tip="Neuen Gegenstand direkt in diesem Beutel anlegen" class="btn btn-pri py-1 px-2 text-xs whitespace-nowrap">+ Item</button><button type="button" data-action="open-invsec-menu" data-id="${sec.id}" aria-haspopup="menu" aria-expanded="false" aria-label="Beutel-Aktionen" data-tip="Beutel-Aktionen (Sortieren ▲/▼, Unterordner, Farben, A–Z, Löschen)" class="btn w-7 h-7 p-0 text-sm font-black shrink-0">⋮</button>`:''}
      </div>
    </div>
    ${!sec.collapsed?((secItems.length||childSecs.length)?`<div class="space-y-2.5">${secItems.length?renderInvTable(secItems,compact):''}${childSecs.length?`<div class="pl-2.5 sm:pl-4 border-l-2 bdr-acc space-y-2">${childSecs.map((cs,ci)=>(compact?'':renderInvSecSlot(sec.id,cs.id))+renderInvSection(cs,ci,childSecs.length,depth+1,compact)).join('')}${compact?'':renderInvSecSlot(sec.id,'')}</div>`:''}</div>`:`<div class="text-center py-3 text-xs t-mut">${compact?'Leerer Beutel.':'Gegenstände per Drag &amp; Drop oder „+ Item“ hinzufügen.'}</div>`):''}
  </section>`;
}

function isInvItemLinkedEquipped(it){
  const lnk=it?.linkedEq&&typeof it.linkedEq==='object'?it.linkedEq:null;
  if(!lnk) return Boolean(it?.equipped);
  if(lnk.kind==='ammo') return false;
  const src=findEqItem(lnk.kind,lnk.id);
  return Boolean(src&&src.equipped!==false);
}

function resolveActiveInvBagFilter(invSecs){
  const raw=String(UI.invBagFilter||'all');
  if(raw==='all'||raw==='__none__') return raw;
  return invSecs.some(s=>s.id===raw)?raw:'all';
}

function renderInvExplorerBagsHtml(invSecs, allItems){
  const activeBag=resolveActiveInvBagFilter(invSecs);
  const ordered=getOrderedInvSecsForPicker();
  const ungroupedCnt=allItems.filter(it=>!it.sectionId||!invSecs.some(s=>s.id===it.sectionId)).length;
  if(!ordered.length&&!ungroupedCnt) return '';
  return `<div class="st-inv-bags" role="tablist" aria-label="Inventar-Beutel">
    <div class="st-inv-bag-wrap">
      <button type="button" role="tab" aria-selected="${activeBag==='all'}" data-action="inv-set-bag" data-bag="all" class="st-inv-bag ${activeBag==='all'?'is-active':''}">
        ${icon('package','w-3.5 h-3.5')}
        <span>Alle</span>
        <span class="st-inv-bag-cnt">${allItems.length}</span>
      </button>
    </div>
    ${ordered.map(({sec,depth})=>{
      const cnt=filterInventoryItems(allItems,invSecs,{bagFilter:sec.id,isLinkedEquippedFn:isInvItemLinkedEquipped}).length;
      const isAct=activeBag===sec.id;
      const dotCol=isHex(sec.badgeColor)?sec.badgeColor:(isHex(sec.color)?sec.color:'');
      return `<div class="st-inv-bag-wrap" data-inv-sec="${esc(sec.id)}">
        <button type="button" role="tab" aria-selected="${isAct}" data-action="inv-set-bag" data-bag="${esc(sec.id)}" class="st-inv-bag ${isAct?'is-active':''}" title="${esc(sec.name||'Beutel')}">
          ${depth>0?`<span class="opacity-60 text-[10px]" aria-hidden="true">↳</span>`:''}
          ${dotCol?`<span class="st-inv-bag-dot" style="background:${esc(dotCol)}"></span>`:''}
          <span data-inv-sec-lbl="${esc(sec.id)}">${esc(sec.name||'Beutel')}</span>
          <span class="st-inv-bag-cnt">${cnt}</span>
        </button>
        ${isAct?`<button type="button" data-action="open-invsec-menu" data-id="${esc(sec.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="Beutel-Aktionen" data-tip="Beutel-Aktionen" class="st-inv-bag-menu">${icon('moreVertical','w-3.5 h-3.5')}</button>`:''}
      </div>`;
    }).join('')}
    ${(ungroupedCnt>0||activeBag==='__none__')?`<div class="st-inv-bag-wrap" data-inv-sec="">
      <button type="button" role="tab" aria-selected="${activeBag==='__none__'}" data-action="inv-set-bag" data-bag="__none__" class="st-inv-bag ${activeBag==='__none__'?'is-active':''}">
        <span>Ohne Beutel</span>
        <span class="st-inv-bag-cnt">${ungroupedCnt}</span>
      </button>
    </div>`:''}
  </div>`;
}

function renderInvBagManagerNodeHtml(sec, invSecs, allItems, depth=0){
  const childSecs=invSecs.filter(s=>(s.parentSectionId||'')===sec.id);
  const directCnt=allItems.filter(it=>it.sectionId===sec.id).length;
  const colStyle=sec.color?`style="color:${esc(sec.color)}"`:'';
  const dotCol=isHex(sec.badgeColor)?sec.badgeColor:(isHex(sec.color)?sec.color:'');
  return `<div data-inv-sec="${esc(sec.id)}" class="space-y-1 min-w-0">
    <div class="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border bdr-line" style="background:var(--surf2)">
      <span draggable="true" data-drag-invsec="${esc(sec.id)}" data-tip="Ziehen zum Sortieren oder in einen anderen Beutel legen" class="st-inv-drag">${icon('grip','w-3.5 h-3.5')}</span>
      ${depth>0?`<span class="text-[11px] font-bold text-acc shrink-0" aria-hidden="true">↳</span>`:''}
      ${dotCol?`<span class="st-inv-bag-dot" style="background:${esc(dotCol)}"></span>`:''}
      <input data-invsecf="${esc(sec.id)}:name" type="text" value="${esc(sec.name)}" ${colStyle} placeholder="Beutelname..." class="inp-line flex-1 min-w-0 text-xs font-bold"/>
      <span class="st-eq-badge shrink-0">${directCnt}</span>
      <button type="button" data-action="add-inv-section" data-parent="${esc(sec.id)}" aria-label="Unterbeutel anlegen" data-tip="Unterbeutel in „${esc(sec.name||'Beutel')}“ anlegen" class="st-wg-btn px-2 text-[10px]">${icon('folderPlus','w-3 h-3')}<span class="hidden sm:inline">Unterbeutel</span></button>
      <button type="button" data-action="open-invsec-menu" data-id="${esc(sec.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="Beutel-Aktionen" data-tip="Beutel-Aktionen" class="st-wg-btn is-icon">${icon('moreVertical','w-3.5 h-3.5')}</button>
    </div>
    ${childSecs.length?`<div class="pl-3 sm:pl-4 border-l bdr-line space-y-1">${childSecs.map(cs=>renderInvSecSlot(sec.id,cs.id)+renderInvBagManagerNodeHtml(cs,invSecs,allItems,depth+1)).join('')}${renderInvSecSlot(sec.id,'')}</div>`:''}
  </div>`;
}

function renderInvBagManagerHtml(invSecs, allItems){
  const rootSecs=invSecs.filter(s=>!s.parentSectionId||!invSecs.some(p=>p.id===s.parentSectionId));
  return `<div class="p-2.5 rounded-xl border bdr-line space-y-2 min-w-0" style="background:var(--st-subtle)">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="inline-flex items-center gap-1.5 text-xs font-bold t-mut">${icon('folder','w-3.5 h-3.5')}<span>Beutel-Verwaltung &amp; Sortierung</span></span>
      <button type="button" data-action="add-inv-section" class="btn bg-acc-soft bdr-acc text-acc py-1 px-2 text-[11px] font-bold">${icon('folderPlus','w-3.5 h-3.5')}<span>+ Beutel</span></button>
    </div>
    ${rootSecs.length
      ?`<div class="pw-sec-list space-y-1">${rootSecs.map(sec=>renderInvSecSlot('',sec.id)+renderInvBagManagerNodeHtml(sec,invSecs,allItems,0)).join('')}${renderInvSecSlot('','')}</div>`
      :`<div class="py-2 text-center text-xs t-mut">Noch keine Beutel angelegt. Nutze „+ Beutel“, um das Inventar zu gliedern.</div>`}
  </div>`;
}

function renderInvExplorerToolbarHtml(invSecs, allItems, filteredCnt, compact){
  const curFilter=String(UI.invTypeFilter||'all');
  const q=String(UI.invSearch||'');
  const filters=[
    {k:'all',l:'Alle',ico:''},
    {k:'consumable',l:'Verbrauchbar',ico:'flask'},
    {k:'equipped',l:'Angelegt',ico:'check'},
    {k:'linked',l:'Verknüpft',ico:'link'},
    {k:'mods',l:'Effekte',ico:'sparkles'}
  ];
  return `<div class="st-inv-toolbar">
    <div class="st-inv-search-wrap">
      <span class="st-inv-search-ico">${icon('search','w-3.5 h-3.5')}</span>
      <input type="search" data-inv-search="1" value="${esc(q)}" placeholder="Inventar durchsuchen…" aria-label="Inventar durchsuchen" class="st-inv-search"/>
      <button type="button" data-action="inv-search-clear" aria-label="Suche leeren" data-tip="Suche leeren" class="st-inv-search-clear ${q.trim()?'':'hidden'}">${icon('close','w-3.5 h-3.5')}</button>
    </div>
    <div class="st-inv-filters" role="group" aria-label="Inventar-Filter">
      ${filters.map(f=>`<button type="button" data-action="inv-set-filter" data-filter="${f.k}" aria-pressed="${curFilter===f.k}" class="st-inv-filter-chip ${curFilter===f.k?'is-active':''}">${f.ico?icon(f.ico,'w-3 h-3'):''}<span>${f.l}</span></button>`).join('')}
    </div>
    <div class="flex items-center gap-1.5 shrink-0 ml-auto">
      <span id="invExplorerMeta" class="text-[11px] t-mut tabular whitespace-nowrap">${filteredCnt===allItems.length?`${allItems.length} ${allItems.length===1?'Eintrag':'Einträge'}`:`${filteredCnt} / ${allItems.length}`}</span>
      ${!compact?`<button type="button" data-action="toggle-inv-bag-mgr" aria-expanded="${Boolean(UI.invBagMgrOpen)}" data-tip="Beutel anlegen, umbenennen und per Ziehen sortieren" class="st-wg-btn px-2 ${UI.invBagMgrOpen?'is-active':''}">${icon('folder','w-3.5 h-3.5')}<span>Beutel</span></button>`:''}
    </div>
  </div>`;
}

function renderInvExplorerRowHtml(it, invSecs, secById, inspId){
  const {lnk,lnkSrc,lnkBadgeHtml,useBtnHtml,invEqBtnHtml,isCons}=renderInvItemActionBits(it);
  const colStyle=it.color?`style="color:${esc(it.color)}"`:'';
  const dispName=String(it.name||'').trim()||(lnk?(lnk.kind==='weapon'?'Waffe':lnk.kind==='armor'?(isArmorShield(lnkSrc)?'Schild':'Rüstung'):'Munition'):'Gegenstand');
  const qtyTxt=String(it.qty??'').trim()||'0';
  const catTxt=String(it.category||'').trim();
  const noteTxt=String(it.notes||'').trim();
  const sid=(it.sectionId&&secById.has(it.sectionId))?it.sectionId:'';
  const secObj=sid?secById.get(sid):null;
  const activeBag=resolveActiveInvBagFilter(invSecs);
  const showBagChip=Boolean(secObj&&(activeBag==='all'||activeBag!==sid));
  const hasMods=Boolean(!lnk&&Array.isArray(it.eqMods)&&it.eqMods.length);
  const rowParts=[];
  if(isHex(it.bgColor)) rowParts.push(`background:color-mix(in srgb,${esc(it.bgColor)} 14%,transparent)`);
  if(isHex(it.badgeColor)) rowParts.push(`box-shadow:inset 3px 0 0 ${esc(it.badgeColor)}`);
  return `<div data-inv-item="${esc(it.id)}" class="st-inv-row ${inspId===it.id?'is-selected':''}" ${rowParts.length?`style="${rowParts.join(';')}"`:''}>
    <span draggable="true" data-drag-invitem="${esc(it.id)}" data-tip="Ziehen zum Sortieren oder auf einen Beutel-Tab ziehen" class="st-inv-drag hidden sm:inline-flex">${icon('grip','w-3.5 h-3.5')}</span>
    <button type="button" data-action="inv-inspect" data-id="${esc(it.id)}" aria-expanded="${inspId===it.id}" class="st-inv-row-main">
      ${renderItemBadgeHtml(it,{compact:true})}
      ${safeImgUrl(it.img)?`<img src="${esc(safeImgUrl(it.img))}" alt="" class="w-6 h-6 rounded object-cover border bdr-line shrink-0"/>`:''}
      <span data-inv-name-lbl="${esc(it.id)}" class="st-inv-row-name" ${colStyle}>${esc(dispName)}</span>
      <span class="st-inv-row-meta hidden sm:flex">
        ${showBagChip?`<span class="st-eq-badge shrink-0" data-inv-sec-lbl="${esc(secObj.id)}">${esc(secObj.name||'Beutel')}</span>`:''}
        ${catTxt&&catTxt!=='Inventar'&&!lnk?`<span class="truncate max-w-[110px]">${esc(catTxt)}</span>`:''}
        ${isCons?`<span class="t-mut inline-flex" title="Verbrauchbar">${icon('flask','w-3 h-3')}</span>`:''}
        ${hasMods?`<span class="inline-flex" style="color:var(--st-info)" title="Modifikatoren aktiv">${icon('sparkles','w-3 h-3')}</span>`:''}
        ${noteTxt&&!showBagChip?`<span class="truncate max-w-[140px] opacity-80">${esc(noteTxt)}</span>`:''}
      </span>
    </button>
    <div class="st-inv-row-acts">
      ${useBtnHtml}
      ${lnkBadgeHtml}
      ${invEqBtnHtml}
      <div class="st-qty-stepper" data-tip="Menge anpassen${lnk?.kind==='ammo'?' (synchron mit Munition)':''}">
        <button type="button" data-action="inv-qty-step" data-id="${esc(it.id)}" data-d="-1" aria-label="Menge minus 1" class="st-qty-btn">−</button>
        <span data-inv-qty-val="${esc(it.id)}" class="st-qty-val">${esc(qtyTxt)}</span>
        <button type="button" data-action="inv-qty-step" data-id="${esc(it.id)}" data-d="1" aria-label="Menge plus 1" class="st-qty-btn">+</button>
      </div>
      ${renderEqItemMenuBtn('inv',it.id)}
    </div>
  </div>`;
}

function renderInvExplorerListInnerHtml(filteredItems, invSecs){
  const list=Array.isArray(filteredItems)?filteredItems:[];
  const allCnt=Array.isArray(S.inventory)?S.inventory.length:0;
  if(!list.length){
    const hasFilter=Boolean(String(UI.invSearch||'').trim()||(UI.invTypeFilter&&UI.invTypeFilter!=='all')||resolveActiveInvBagFilter(invSecs)!=='all');
    return `<div class="py-7 px-4 text-center space-y-2">
      <div class="inline-flex items-center justify-center w-9 h-9 rounded-xl border bdr-line t-mut" style="background:var(--st-subtle)">${icon('package','w-4 h-4')}</div>
      <div class="text-xs t-mut">${allCnt&&hasFilter?'Keine Gegenstände passen zum aktuellen Filter.':'Noch keine Gegenstände im Inventar.'}</div>
      ${allCnt&&hasFilter
        ?`<button type="button" data-action="inv-reset-filters" class="btn py-1 px-2.5 text-xs font-semibold">${icon('rotateCcw','w-3.5 h-3.5')}<span>Filter zurücksetzen</span></button>`
        :`<button type="button" data-action="add-inv" class="btn btn-pri py-1 px-2.5 text-xs font-semibold">${icon('plus','w-3.5 h-3.5')}<span>Gegenstand hinzufügen</span></button>`}
    </div>`;
  }
  const secById=new Map();
  invSecs.forEach(s=>{if(s?.id)secById.set(s.id,s);});
  const inspId=String(UI.invInspectId||'');
  return list.map(it=>renderInvExplorerRowHtml(it,invSecs,secById,inspId)).join('');
}

function renderInvDetailInspectorHtml(it, invSecs){
  if(!it) return '';
  const hasInvSec=invSecs.length>0;
  const curSecId=(it.sectionId&&invSecs.some(s=>s.id===it.sectionId))?it.sectionId:'';
  const curSecObj=curSecId?invSecs.find(s=>s.id===curSecId):null;
  const colStyle=it.color?`style="color:${esc(it.color)}"`:'';
  const lnk=it.linkedEq&&typeof it.linkedEq==='object'?it.linkedEq:null;
  const lnkSrc=lnk?findEqItem(lnk.kind,lnk.id):null;
  const invEqOn=Boolean(!lnk&&it.equipped===true);
  const namePh=lnk?(lnk.kind==='weapon'?'Waffenname...':lnk.kind==='armor'?(isArmorShield(lnkSrc)?'Schildname...':'Rüstungsname...'):'Munitionsname...'):'Gegenstandsname...';
  const lnkLabel=lnk?(lnk.kind==='weapon'?'Waffe':lnk.kind==='armor'?(isArmorShield(lnkSrc)?'Schild':'Rüstung'):'Munition'):'';
  return `<aside class="st-inv-inspector" aria-label="Gegenstands-Details">
    <div class="st-inv-insp-hdr">
      <button type="button" data-action="pick-item-img" data-kind="inv" data-id="${esc(it.id)}" data-tip="Bild ansehen / ändern" class="st-eq-thumb cursor-pointer">
        ${safeImgUrl(it.img)?`<img src="${esc(safeImgUrl(it.img))}" alt="" class="w-full h-full object-cover"/>`:icon('package','w-4 h-4')}
      </button>
      <input data-inv="${esc(it.id)}:name" type="text" value="${esc(it.name)}" ${colStyle} placeholder="${namePh}" class="inp-line flex-1 min-w-0 text-sm font-bold"/>
      ${renderEqItemMenuBtn('inv',it.id)}
      <button type="button" data-action="inv-inspect-close" aria-label="Details schließen" data-tip="Details schließen (Esc)" class="st-wg-btn is-icon">${icon('close','w-3.5 h-3.5')}</button>
    </div>
    <div class="st-inv-insp-grid">
      <div class="min-w-0">
        <label class="st-inv-insp-lbl">Menge${lnk?.kind==='ammo'?' (synchron)':''}</label>
        <div class="st-qty-stepper w-full">
          <button type="button" data-action="inv-qty-step" data-id="${esc(it.id)}" data-d="-1" aria-label="Menge minus 1" class="st-qty-btn">−</button>
          <input data-inv="${esc(it.id)}:qty" type="text" value="${esc(it.qty)}" placeholder="1" class="inp flex-1 min-w-0 text-center font-bold py-1 px-1 text-xs !border-0 !bg-transparent"/>
          <button type="button" data-action="inv-qty-step" data-id="${esc(it.id)}" data-d="1" aria-label="Menge plus 1" class="st-qty-btn">+</button>
        </div>
      </div>
      <div class="min-w-0">
        <label class="st-inv-insp-lbl">Kategorie</label>
        <input data-inv="${esc(it.id)}:category" type="text" value="${esc(it.category)}" placeholder="Inventar" class="inp w-full min-w-0 py-1 px-2 text-xs"/>
      </div>
      ${hasInvSec?`<div class="min-w-0">
        <label class="st-inv-insp-lbl">Beutel</label>
        <button type="button" data-action="open-inv-sec-picker" data-id="${esc(it.id)}" aria-haspopup="menu" aria-expanded="false" class="inp w-full py-1 px-2 text-xs font-semibold flex items-center justify-between gap-1 text-left cursor-pointer"><span class="truncate"${curSecObj?` data-inv-sec-lbl="${esc(curSecObj.id)}"`:''}>${curSecObj?esc(curSecObj.name||'Beutel'):'Ohne Beutel'}</span>${icon('chevronDown','w-3.5 h-3.5 t-mut shrink-0')}</button>
      </div>`:''}
      <div class="min-w-0 ${hasInvSec?'':'col-span-2'}">
        <label class="st-inv-insp-lbl">${lnk?'Verknüpfung':'Status'}</label>
        ${lnk
          ?`<button type="button" data-action="jump-eq-item" data-kind="${esc(lnk.kind)}" data-id="${esc(lnk.id)}" class="btn w-full py-1 px-2 text-xs font-semibold justify-between">${icon('link','w-3.5 h-3.5')}<span>Zu ${esc(lnkLabel)}</span>${icon('arrowUpRight','w-3.5 h-3.5 opacity-75')}</button>`
          :`<button type="button" data-action="toggle-inv-eq" data-id="${esc(it.id)}" class="btn w-full py-1 px-2 text-xs font-semibold ${invEqOn?'btn-ok':''}">${icon(invEqOn?'check':'minus','w-3.5 h-3.5')}<span>${invEqOn?'Angelegt':'Abgelegt'}</span></button>`}
      </div>
    </div>
    <div class="min-w-0">
      <label class="st-inv-insp-lbl">Notizen</label>
      <input data-inv="${esc(it.id)}:notes" type="text" value="${esc(it.notes)}" placeholder="Beschreibung oder Notiz…" class="inp w-full min-w-0 py-1 px-2 text-xs"/>
    </div>
    ${!lnk?renderInvConsumableBlock(it):`<div class="text-[11px] t-mut px-2.5 py-2 rounded-lg border bdr-line" style="background:var(--st-subtle)">Verknüpfter Eintrag aus ${esc(lnkLabel)}. Werte werden zentral an der Quelle bearbeitet.</div>`}
    ${!lnk?renderEqModsBlock('inv',it):''}
  </aside>`;
}

export function refreshInventoryExplorerDOM(){
  const listEl=$('invExplorerList');
  if(!listEl) return;
  const invSecs=Array.isArray(S.invSections)?S.invSections:[];
  const allItems=Array.isArray(S.inventory)?S.inventory:[];
  const filtered=filterInventoryItems(allItems,invSecs,{
    bagFilter:resolveActiveInvBagFilter(invSecs),
    typeFilter:UI.invTypeFilter||'all',
    query:UI.invSearch||'',
    isLinkedEquippedFn:isInvItemLinkedEquipped
  });
  listEl.innerHTML=renderInvExplorerListInnerHtml(filtered,invSecs);
  const metaEl=$('invExplorerMeta');
  if(metaEl){
    metaEl.textContent=filtered.length===allItems.length
      ?`${allItems.length} ${allItems.length===1?'Eintrag':'Einträge'}`
      :`${filtered.length} / ${allItems.length}`;
  }
  const clearBtn=document.querySelector('[data-action="inv-search-clear"]');
  if(clearBtn) clearBtn.classList.toggle('hidden',!String(UI.invSearch||'').trim());
}

function ammoPanelOn(){
  if(S.ammoPanel===false) return false;
  if(S.ammoPanel===true) return true;
  return Array.isArray(S.ammos)&&S.ammos.length>0;
}

export function renderEquipCategorySec(secKey,secIdx,totalSecs,hzNames,eqH,compactOverride=null){
  const widMap={weapons:'eq_weapons',ammos:'eq_ammos',armors:'eq_armors',inventory:'eq_inventory'};
  const wid=widMap[secKey]||`eq_${secKey}`;
  const compact=compactOverride!==null?Boolean(compactOverride):isWidgetCompact('equipment',wid);
  const meta=S.equipSecMeta?.[secKey]||{collapsed:false,color:'',bgColor:''};
  const colStyle=meta.color?`style="color:${esc(meta.color)}"`:'', winStyle=cardColorStyle(meta);
  const M=calcActiveMods();
  const hdrCommon=(titleHtml,rightAddHtml,alwaysShowRight=false)=>`<div class="flex flex-wrap items-center justify-between gap-2 ${meta.collapsed?'':'border-b bdr-line pb-2'}">
    <div class="flex items-center gap-1.5 min-w-0 flex-1">
      <button type="button" data-action="toggle-eqsec-collapse" data-sec="${secKey}" aria-label="${meta.collapsed?'Kategorie ausklappen':'Kategorie einklappen'}" data-tip="${meta.collapsed?'Kategorie ausklappen':'Kategorie einklappen'}" aria-expanded="${!meta.collapsed}" class="st-wg-btn is-icon">${icon(meta.collapsed?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>
      ${renderItemBadgeHtml(meta)}
      <h3 class="text-sm font-bold truncate inline-flex items-center gap-1.5 min-w-0" ${colStyle}>${titleHtml}</h3>
    </div>
    <div class="flex flex-wrap items-center gap-1.5 shrink-0">
      ${(!compact||alwaysShowRight)?rightAddHtml:''}
      ${!compact?`<button type="button" data-action="open-eq-sec-menu" data-sec="${secKey}" aria-haspopup="menu" aria-expanded="false" aria-label="Kategorie-Aktionen" data-tip="Kategorie-Aktionen (Farben, Tag-Listen)" class="st-wg-btn is-icon">${icon('moreVertical','w-3.5 h-3.5')}</button>`:''}
      ${renderWidgetCtrlGroup('equipment',wid,{compactLabel:true})}
    </div>
  </div>`;

  const handInfo=getHandAllocationInfo(S);
  const renderHandWarnBanner=(isSmall=false)=>handInfo.hasConflict?`<div class="p-2 rounded-lg border text-xs space-y-1 min-w-0" style="border-color:var(--st-warn-b);background:var(--st-warn-s)" role="status">
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <span class="font-bold inline-flex items-center gap-1.5" style="color:var(--st-warn)">${icon('alertTriangle','w-3.5 h-3.5 shrink-0')}<span>${esc(handInfo.headline)}</span></span>
      <span class="st-eq-badge is-warn shrink-0">${handInfo.totalHands} / 2 Hände</span>
    </div>
    <div class="text-[11px] font-medium break-words" style="color:var(--txt)">${esc(handInfo.itemsSummary)}</div>
    ${isSmall?'':`<div class="text-[11px] t-mut leading-snug">${esc(handInfo.hint)}</div>`}
  </div>`:'';

  if(secKey==='weapons'){
    return `<section data-eqsec="weapons" class="card p-3 sm:p-4 space-y-3 min-w-0" ${winStyle}>
      ${hdrCommon(`${icon('sword','w-4 h-4 t-mut shrink-0')}<span class="truncate">Waffen (${S.weapons.length})</span>${handInfo.hasConflict?`<span class="ml-1 st-eq-badge is-warn shrink-0" data-tip="${esc(handInfo.itemsSummary+'\n'+handInfo.hint)}">${handInfo.totalHands}H</span>`:''}`,renderAddWeaponDropdown('eq-add-weapon:sec','btn py-1 px-2 text-xs',true))}
      ${meta.collapsed?'':(compact
        ?`${renderHandWarnBanner(true)}${!S.weapons.length?`<div class="py-3 text-center text-xs t-mut">Noch keine Waffen eingetragen.</div>`:`<div class="wg-compact-wp-grid">${S.weapons.map((w,i)=>isEqCardEditing('weapon',w.id,true)?`<div style="grid-column:1 / -1">${renderWeaponCard(w,i,S.weapons.length,{localEdit:true})}</div>`:renderWeaponCompactTile(w,M)).join('')}</div>`}`
        :`${renderHandWarnBanner(false)}${!S.weapons.length?`<div class="py-4 text-center text-xs t-mut">Noch keine Waffen eingetragen.</div>`:`<div class="space-y-2.5">${S.weapons.map((w,i)=>renderWeaponCard(w,i,S.weapons.length)).join('')}</div>`}`)}
    </section>`;
  }
  if(secKey==='ammos'){
    return `<section data-eqsec="ammos" class="card p-3 sm:p-4 space-y-3 min-w-0" ${winStyle}>
      ${hdrCommon(`${icon('crosshair','w-4 h-4 shrink-0')}<span>Munition (${S.ammos.length})</span>`,`<button type="button" data-action="add-ammo" class="btn py-1 px-2 text-xs" style="border-color:var(--st-warn-b);color:var(--st-warn)">+ Munition</button>`)}
      ${meta.collapsed?'':(compact
        ?(!S.ammos.length?`<div class="py-3 text-center text-xs t-mut">Noch keine Munition eingetragen.</div>`:`<div class="wg-compact-wp-grid">${S.ammos.map((am,i)=>isEqCardEditing('ammo',am.id,true)?`<div style="grid-column:1 / -1">${renderAmmoCard(am,i,S.ammos.length,{localEdit:true})}</div>`:renderAmmoCompactTile(am)).join('')}</div>`)
        :(!S.ammos.length?`<div class="py-3 text-center text-xs t-mut">Noch keine Munition. „+ Munition“ legt einen Eintrag an.</div>`:`<div class="space-y-2.5">${S.ammos.map((am,i)=>renderAmmoCard(am,i,S.ammos.length)).join('')}</div>`))}
    </section>`;
  }
  if(secKey==='armors'){
    const mRs=getMentalArmorSummary(M,S);
    const grpOv=getSheetArmorGrpOverview(M,S);
    const shieldCnt=(S.armors||[]).filter(a=>isArmorShield(a)).length;
    const shieldPill=shieldCnt?`<span class="ml-1 st-eq-badge is-info shrink-0">${shieldCnt} ${shieldCnt===1?'Schild':'Schilde'}</span>`:'';
    const mRsBadge=mRs.total?`<span id="eqMentalArmorPill" data-tip="${esc(mRs.tip)}" class="ml-1.5 st-eq-badge is-mlp cursor-help">${icon('brain','w-3 h-3')}<span>mRP ${mRs.total}</span></span>`:`<span id="eqMentalArmorPill" class="hidden"></span>`;
    const grpSummaryHtml=(grpOv.hasAnyActiveGrp||mRs.total)?`<div class="st-eq-stat-strip" style="justify-content:flex-start;border-color:var(--st-ok-b)">
      <span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider mr-0.5" style="color:var(--st-ok)">${icon('shield','w-3 h-3')}<span>gRP je Zone:</span></span>
      ${grpOv.zones.map(z=>{
        const tot=z.info.total, hasSub=z.info.subOnlyEntries.length>0;
        const tone=tot>0?'is-ok':tot<0?'is-danger':hasSub?'is-info':'';
        const tipTxt=hasSub&&!tot?z.info.subOnlyTip:(hasSub?`${z.info.tip}\n\n${z.info.subOnlyTip}`:z.info.tip);
        return `<span data-tip="${esc(tipTxt)}" class="st-eq-badge ${tone} cursor-help">${esc(z.zone)}: ${tot}${hasSub?' +Detail':''}</span>`;
      }).join('')}
      ${grpOv.extraZones.map(ez=>{
        const ezTip=`Weitere markierte Zone „${ez.zone}“: ${ez.total} gRP\n`+ez.pieces.map(p=>`• Rüstung: ${p.name} (${fmtSign(p.val)} gRP)`).join('\n');
        return `<span data-tip="${esc(ezTip)}" class="st-eq-badge is-ok cursor-help">${esc(ez.zone)}: ${ez.total}</span>`;
      }).join('')}
      ${grpOv.unassignedArmors.map(ua=>`<span data-tip="${esc(`Angelegte Rüstung „${ua.name}“ gibt ${ua.val} gRP, hat aber keine Trefferzone markiert – bitte unten Zonen auswählen`)}" class="st-eq-badge is-warn cursor-help">${icon('alertTriangle','w-3 h-3')}<span>${esc(ua.name)}: ${ua.val} gRP (ohne Zone)</span></span>`).join('')}
      ${mRs.total?`<span data-tip="${esc(mRs.tip)}" class="st-eq-badge is-mlp cursor-help ml-auto">${icon('brain','w-3 h-3')}<span>mRP ${mRs.total} (Geist)</span></span>`:''}
    </div>`:'';
    return `<section data-eqsec="armors" class="card p-3 sm:p-4 space-y-3 min-w-0" ${winStyle}>
      ${hdrCommon(`${icon('shield','w-4 h-4 shrink-0')}<span class="truncate">Rüstungen &amp; Schilde (${S.armors.length})</span>${shieldPill}${mRsBadge}`,renderAddArmorDropdown('eq-add-armor:sec','btn py-1 px-2 text-xs',true,'+ Rüstung ▾'))}
      ${meta.collapsed?'':(compact
        ?`${handInfo.hasShield?renderHandWarnBanner(true):''}${grpSummaryHtml}${!S.armors.length?`<div class="py-3 text-center text-xs t-mut">Noch keine Rüstungen oder Schilde eingetragen.</div>`:`<div class="wg-compact-ar-grid">${S.armors.map((ar,i)=>isEqCardEditing('armor',ar.id,true)?`<div style="grid-column:1 / -1">${renderArmorCard(ar,i,S.armors.length,hzNames,{localEdit:true})}</div>`:renderArmorCompactTile(ar,M)).join('')}</div>`}`
        :`${handInfo.hasShield?renderHandWarnBanner(false):''}${grpSummaryHtml}${!S.armors.length?`<div class="py-3 text-center text-xs t-mut">Noch keine Rüstungen oder Schilde eingetragen.</div>`:`<div class="space-y-2.5">${S.armors.map((ar,i)=>renderArmorCard(ar,i,S.armors.length,hzNames)).join('')}</div>`}`)}
    </section>`;
  }
  const invSecs=Array.isArray(S.invSections)?S.invSections:[];
  const allInv=Array.isArray(S.inventory)?S.inventory:[];
  const activeBag=resolveActiveInvBagFilter(invSecs);
  const filteredInv=filterInventoryItems(allInv,invSecs,{
    bagFilter:activeBag,
    typeFilter:UI.invTypeFilter||'all',
    query:UI.invSearch||'',
    isLinkedEquippedFn:isInvItemLinkedEquipped
  });
  const inspItem=UI.invInspectId?(allInv.find(x=>x.id===UI.invInspectId)||null):null;
  const invRightBtns=`${!compact?`<button type="button" data-action="add-inv-section" data-tip="Neuen Beutel / Sektion erstellen" class="btn bg-acc-soft bdr-acc text-acc py-1 px-2 text-xs whitespace-nowrap">+ Beutel</button>`:''}<button type="button" data-action="add-inv" class="btn btn-pri py-1 px-2 text-xs whitespace-nowrap">${icon('plus','w-3.5 h-3.5')}<span>Item</span></button>`;
  const eqNotesCol=isTab5EquipNotesCollapsed();
  const eqNotesPlain=stripHtml(S.equipNotes||'').replace(/\s+/g,' ').trim();
  return `<section data-eqsec="inventory" class="card p-3 sm:p-4 space-y-3 min-w-0" ${winStyle}>
    ${hdrCommon(`${icon('backpack','w-4 h-4 t-mut shrink-0')}<span>Inventar (${allInv.length})</span>`,invRightBtns,true)}
    ${meta.collapsed?'':`<div class="st-inv-explorer">
      ${renderInvExplorerBagsHtml(invSecs,allInv)}
      ${renderInvExplorerToolbarHtml(invSecs,allInv,filteredInv.length,compact)}
      ${!compact&&UI.invBagMgrOpen?renderInvBagManagerHtml(invSecs,allInv):''}
      <div class="st-inv-layout${inspItem?' has-inspector':''}">
        <div id="invExplorerList" class="st-inv-list">${renderInvExplorerListInnerHtml(filteredInv,invSecs)}</div>
        ${renderInvDetailInspectorHtml(inspItem,invSecs)}
      </div>
    </div>
    ${compact
      ?(eqNotesPlain?`<div class="p-2.5 rounded-xl border bdr-line space-y-1" style="background:var(--st-subtle)"><div class="inline-flex items-center gap-1.5 text-[11px] font-bold t-mut">${icon('notes','w-3.5 h-3.5')}<span>Notizen</span></div><div class="text-xs rtf-box">${toRtfHtml(S.equipNotes)}</div></div>`:'')
      :`<div class="p-2.5 sm:p-3 rounded-xl border bdr-line space-y-2 rtf-wrap min-w-0" style="background:var(--st-subtle)">
        <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <button type="button" data-action="toggle-t5-sec" data-sec="equipNotes" aria-expanded="${!eqNotesCol}" class="t1-hdr-title flex-1 min-w-0">
            <span class="st-wg-btn is-icon">${icon(eqNotesCol?'chevronRight':'chevronDown','w-3.5 h-3.5')}</span>
            <span class="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold truncate">${icon('notes','w-3.5 h-3.5 t-mut shrink-0')}<span class="truncate">Waffen, Rüstung &amp; Handwerk (Freitext)</span></span>
            ${eqNotesCol&&eqNotesPlain?`<span class="text-[11px] t-mut truncate min-w-0 flex-1 hidden sm:inline">${esc(eqNotesPlain.slice(0,90))}</span>`:''}
          </button>
          ${!eqNotesCol?renderRtfToolbarHtml(true):''}
        </div>
        ${eqNotesCol&&eqNotesPlain?`<div class="text-[11px] t-mut truncate sm:hidden">${esc(eqNotesPlain.slice(0,80))}</div>`:''}
        ${!eqNotesCol?`<div contenteditable="true" data-bind-rtf="equipNotes" data-boxh="bio:equipNotes" ${eqH} data-ph="Notizen" class="inp w-full autogrow rtf-box">${toRtfHtml(S.equipNotes)}</div>`:''}
      </div>`}`}
  </section>`;
}

function renderBioWidget(compact){
  const bioSecCol=Boolean(UI.tab5?.bioSec);
  const bioGalCol=isTab5BioGalleryCollapsed();
  const filledBio=BIO_FIELDS.filter(b=>Boolean(stripHtml(S.bio?.[b.k]||'').trim()));
  return `<section class="card p-3 sm:p-4 space-y-3 min-w-0">
    <div class="flex flex-wrap items-center justify-between gap-2 ${bioSecCol?'':'border-b bdr-line pb-2'}">
      <div class="flex items-center gap-1.5 min-w-0 flex-1">
        <button type="button" data-action="toggle-t5-sec" data-sec="bioSec" aria-label="${bioSecCol?'Bio ausklappen':'Bio einklappen'}" aria-expanded="${!bioSecCol}" class="st-wg-btn is-icon">${icon(bioSecCol?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>
        <h2 class="text-sm font-bold truncate inline-flex items-center gap-1.5">${icon('bookOpen','w-4 h-4 t-mut shrink-0')}<span>Bio &amp; Beschreibung</span></h2>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        ${!compact&&!bioSecCol?`<button type="button" data-action="collapse-all-bio" data-val="1" class="st-wg-btn px-2">${icon('chevronRight','w-3 h-3')}<span>Alle zu</span></button><button type="button" data-action="collapse-all-bio" data-val="0" class="st-wg-btn px-2">${icon('chevronDown','w-3 h-3')}<span>Alle auf</span></button><div class="hidden md:inline-flex">${renderRtfToolbarHtml(false)}</div>`:''}
        ${renderWidgetCtrlGroup('equipment','eq_bio',{compactLabel:true})}
      </div>
    </div>
    ${bioSecCol?'':(compact
      ?`<div class="space-y-2.5">
          ${S.bioImages.length?`<div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">${S.bioImages.map(im=>{const u=safeImgUrl(im.url);return u?`<div role="button" tabindex="0" data-action="pick-bio-img" data-id="${esc(im.id)}" data-tip="${esc(im.caption||'Bio-Bild ansehen')}" class="rounded-lg overflow-hidden border bdr-line cursor-pointer hover:opacity-90" style="aspect-ratio:1/1;background:var(--st-subtle)"><img src="${esc(u)}" alt="${esc(im.caption||'Bio-Bild')}" class="w-full h-full object-cover"/></div>`:'';}).join('')}</div>`:''}
          ${filledBio.length
            ?`<div class="space-y-2">${filledBio.map(b=>`<div class="p-2.5 rounded-xl border bdr-line space-y-1" style="background:var(--st-subtle)"><div class="text-[11px] font-bold text-acc">${b.l}</div><div class="text-xs rtf-box">${toRtfHtml(S.bio[b.k])}</div></div>`).join('')}</div>`
            :(!S.bioImages.length?`<div class="text-xs t-mut italic py-2">Noch keine Bio-Einträge vorhanden. Zum Schreiben auf Bearbeiten wechseln.</div>`:'')}
        </div>`
      :`<div class="space-y-3">
        <div class="p-2.5 sm:p-3 rounded-xl border bdr-line space-y-2.5 min-w-0" style="background:var(--st-subtle)">
          <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <button type="button" data-action="toggle-t5-sec" data-sec="bioGallery" aria-expanded="${!bioGalCol}" class="t1-hdr-title flex-1 min-w-0">
              <span class="st-wg-btn is-icon">${icon(bioGalCol?'chevronRight':'chevronDown','w-3.5 h-3.5')}</span>
              <span class="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold truncate">${icon('image','w-3.5 h-3.5 t-mut shrink-0')}<span>Bio-Bildergalerie (${S.bioImages.length})</span></span>
            </button>
            <button type="button" data-action="pick-bio-img" data-tip="Bild zum Aussehen importieren (1:1 Quadrat-Ansicht, wird im JSON-Export mitgesichert)" class="btn py-1 px-2.5 text-xs bdr-acc bg-acc-soft text-acc shrink-0">${icon('plus','w-3.5 h-3.5')}<span>Bild</span></button>
          </div>
          ${!bioGalCol?(S.bioImages.length
            ?`<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 pt-1">${S.bioImages.map(im=>{const u=safeImgUrl(im.url);return `<div class="p-2 rounded-xl border bdr-line relative flex flex-col gap-1.5 min-w-0" style="background:var(--surf2)"><div role="button" tabindex="0" data-action="pick-bio-img" data-id="${esc(im.id)}" data-tip="Bild-Aktionen öffnen (ändern, Großansicht, herunterladen oder entfernen)" class="w-full overflow-hidden rounded-lg border bdr-line cursor-pointer hover:opacity-90 transition-opacity p-0 block" style="aspect-ratio:1/1;background:var(--st-subtle)">${u?`<img src="${esc(u)}" alt="${esc(im.caption||'Bio-Bild')}" class="w-full h-full object-cover" style="aspect-ratio:1/1"/>`:''}</div><input data-bioimg-cap="${esc(im.id)}" type="text" value="${esc(im.caption||'')}" placeholder="Bildnotiz..." class="inp-line text-[11px] w-full min-w-0"/></div>`;}).join('')}</div>`
            :`<div class="text-xs t-mut text-center py-3 border border-dashed bdr-line rounded-lg">Noch keine Bilder importiert – tippe auf „+ Bild“, um Charakter- oder Aussehensbilder hinzuzufügen.</div>`
          ):''}
        </div>
        <div class="space-y-2.5">${BIO_FIELDS.map(b=>{
          const bh=S.bioBoxH?.[b.k]>0?`style="height:${S.bioBoxH[b.k]}px"`:'';
          const fCol=isTab5BioFieldCollapsed(b.k);
          const plain=stripHtml(S.bio?.[b.k]||'').replace(/\s+/g,' ').trim();
          return `<div class="p-2.5 sm:p-3 rounded-xl border bdr-line space-y-2 rtf-wrap min-w-0" style="background:var(--st-subtle)">
            <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <button type="button" data-action="toggle-t5-bio" data-biok="${b.k}" aria-expanded="${!fCol}" class="t1-hdr-title flex-1 min-w-0">
                <span class="st-wg-btn is-icon">${icon(fCol?'chevronRight':'chevronDown','w-3.5 h-3.5')}</span>
                <span class="text-xs sm:text-sm font-bold truncate">${b.l}</span>
                ${fCol&&plain?`<span class="text-[11px] t-mut truncate min-w-0 flex-1 hidden sm:inline">${esc(plain.slice(0,90))}</span>`:''}
              </button>
              ${!fCol?renderRtfToolbarHtml(true):''}
            </div>
            ${fCol&&plain?`<div class="text-[11px] t-mut truncate sm:hidden">${esc(plain.slice(0,80))}</div>`:''}
            ${!fCol?`<div contenteditable="true" data-bio="${b.k}" data-boxh="bio:${b.k}" ${bh} data-ph="Notizen" class="inp w-full autogrow rtf-box">${toRtfHtml(S.bio[b.k])}</div>`:''}
          </div>`;
        }).join('')}</div>
      </div>`)}
  </section>`;
}

export function tplEquipment(){
  const hzNames=[...new Set(S.hitZones.map(z=>String(z.zone||'').trim()).filter(Boolean))];
  const eqH=S.bioBoxH?.equipNotes>0?`style="height:${S.bioBoxH.equipNotes}px"`:'';
  const lay=getTabLayout('equipment',S);
  const visibleItems=lay.items.filter(x=>x.visible);
  const allCompact=visibleItems.length>0&&visibleItems.every(x=>x.mode==='view');

  const quickAddBtns=!allCompact?`<div class="flex flex-wrap items-center gap-1.5">
    ${renderAddWeaponDropdown('eq-add-weapon:top','btn py-1 px-2 text-xs',true)}
    <button type="button" data-action="${ammoPanelOn()?'add-ammo':'show-ammo-panel'}" data-tip="${ammoPanelOn()?'Neuen Munitionseintrag anlegen':'Munitions-Widget einblenden'}" class="btn py-1 px-2 text-xs" style="border-color:var(--st-warn-b);color:var(--st-warn)">${icon('crosshair','w-3.5 h-3.5')}<span>+ Munition</span></button>
    ${renderAddArmorDropdown('eq-add-armor:top','btn py-1 px-2 text-xs',true,'+ Rüstung ▾')}
    <button type="button" data-action="add-inv" class="btn py-1 px-2 text-xs">${icon('backpack','w-3.5 h-3.5')}<span>+ Inv.</span></button>
  </div>`:'';

  const renderEqWidget=(item)=>{
    const compact=item.mode==='view';
    if(item.id==='eq_weapons') return renderEquipCategorySec('weapons',0,4,hzNames,eqH,compact);
    if(item.id==='eq_ammos') return renderEquipCategorySec('ammos',1,4,hzNames,eqH,compact);
    if(item.id==='eq_armors') return renderEquipCategorySec('armors',2,4,hzNames,eqH,compact);
    if(item.id==='eq_inventory') return renderEquipCategorySec('inventory',3,4,hzNames,eqH,compact);
    if(item.id==='eq_bio') return renderBioWidget(compact);
    return '';
  };

  return `${renderTabWidgetBar('equipment',{label:'Ausrüstung & Bio',extraRightHtml:quickAddBtns})}
  ${renderWidgetGrid('equipment',visibleItems,renderEqWidget)}`;
}



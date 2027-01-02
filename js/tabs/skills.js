import {
  ATTRS, SK_CATS, SK_RANKS, SK_CAT_SHORT
} from '../constants.js';
import {
  findVisibleBtn, $, uid, esc, toInt, fmtSign, isHex, cardColorStyle, renderItemBadgeHtml, canSetSecParent, sanitizeSecHierarchy
} from '../utils.js';
import {
  hooks
} from '../ui-hooks.js';
import {
  openCtxMenu, toast, logChron, save, getWeaponSubtype, isActiveFormSeparate, getActiveForm, S, D, isMobileLayout, UI
} from '../state.js';
import {
  calcActiveMods, getAdvDisForContext, getEquippedWeaponsForSkill, getEquippedShieldsForSkill, formatBlockModShort, getWeaponDualWieldInfo, calcAutoSkCost, calcSkCost, calcProg, fmtAdvSrcLines, getAttrCol, getAttrTot, getSkAutoBonus, hasSkBonusOvr, getSkBonus, evalEqStatVal
} from '../calc.js';
import {
  syncDiceFromSheet
} from '../dice.js';
import {
  getTabLayout, isWidgetCompact, renderTabWidgetBar, renderWidgetCtrlGroup, renderWidgetGrid, syncSectionOrderToLayout, isPinnedOnDashboard, toggleDashboardPin
} from '../widgets.js';
import { icon } from '../icons.js';

export const skAttrOpts=(sel,M=calcActiveMods())=>ATTRS.map(a=>`<option value="${a.k}" ${a.k===sel?'selected':''}>${a.k} (${getAttrTot(a.k,M)})</option>`).join('');
export const skCatOpts=sel=>Object.entries(SK_CATS).map(([k,v])=>`<option value="${k}" ${k===sel?'selected':''}>${v.l}</option>`).join('');

export function buildSkRollBtnMeta(sk,M=calcActiveMods()){
  const autoB=getSkAutoBonus(sk.rank), hasOvr=hasSkBonusOvr(sk), effB=getSkBonus(sk), av=getAttrTot(sk.linkedAttr,M), pool=av+effB;
  const skAd=getAdvDisForContext({skillId:sk.id,attrKey:sk.linkedAttr},M), adTip=fmtAdvSrcLines(skAd.src);
  const eqWps=getEquippedWeaponsForSkill(sk.id,S);
  const eqShs=getEquippedShieldsForSkill(sk.id,S);
  const skBadge=(skAd.autoAdv||skAd.autoDis)?`<span class="text-[10px] font-black shrink-0 ${skAd.autoAdv>=skAd.autoDis?'st-txt-ok':'st-txt-danger'}">${skAd.autoAdv?`+${skAd.autoAdv}V`:''}${skAd.autoDis?`${skAd.autoAdv?'/':''}+${skAd.autoDis}N`:''}</span>`:'';
  let wpBadge='', wpTip='';
  if(eqWps.length===1){
    const w0=eqWps[0], sub=getWeaponSubtype(w0.wType), dw=getWeaponDualWieldInfo(w0,S);
    const wNm=String(w0.name||'').trim()||sub.label;
    const dwLbl=dw.isDualWield?` • Beidhändig bereit (${dw.label}: Einzel ${dw.singleDis?`+${dw.singleDis}N`:'0N'} / Beidh. +${dw.dualDis}N)`:(dw.isOffHand?' • Nebenhand: +1N':'');
    wpBadge=`<span class="text-[10px] font-black shrink-0 st-txt-warn inline-flex items-center gap-0.5">${icon('sword','w-3 h-3')}${dw.isOffHand?'+1N':''}</span>`;
    wpTip=`\nAngelegte Waffe: ${wNm} (öffnet Trefferwurf inkl. Waffenschaden${dwLbl})`;
  }else if(eqWps.length>=2){
    wpBadge=`<span class="text-[10px] font-black shrink-0 st-txt-warn inline-flex items-center gap-0.5">${icon('sword','w-3 h-3')}×${eqWps.length}</span>`;
    const names=eqWps.map(w=>{const dw=getWeaponDualWieldInfo(w,S);const nm=String(w.name||'').trim()||getWeaponSubtype(w.wType).label;return dw.isDualWield?`${nm} (${dw.role==='off'?'NH +1N/+2N':'HH 0N/+1N'})`:(dw.isOffHand?`${nm} (NH +1N)`:nm);}).join(', ');
    wpTip=`\n${eqWps.length} angelegte Waffen: ${names} (Klick öffnet Waffenwahl)`;
  }
  let shBadge='', shTip='';
  if(eqShs.length===1){
    const sh0=eqShs[0];
    const shNm=String(sh0.name||'').trim()||'Schild';
    const bm=formatBlockModShort(evalEqStatVal(sh0.blockMod,M,S,{clampMin:-10,clampMax:10}).val);
    shBadge=`<span class="text-[10px] font-black shrink-0 st-txt-info inline-flex items-center gap-0.5">${icon('shield','w-3 h-3')}${bm?bm:''}</span>`;
    shTip=`\nAngelegter Schild: ${shNm}${bm?` (Block ${bm})`:''} (Klick öffnet Schild-Optionen)`;
  }else if(eqShs.length>=2){
    shBadge=`<span class="text-[10px] font-black shrink-0 st-txt-info inline-flex items-center gap-0.5">${icon('shield','w-3 h-3')}×${eqShs.length}</span>`;
    const names=eqShs.map(sh=>{const bm=formatBlockModShort(evalEqStatVal(sh.blockMod,M,S,{clampMin:-10,clampMax:10}).val);const nm=String(sh.name||'').trim()||'Schild';return bm?`${nm} (${bm})`:nm;}).join(', ');
    shTip=`\n${eqShs.length} angelegte Schilde: ${names} (Klick öffnet Schildwahl)`;
  }
  const skColStyle=sk.color?`style="color:${esc(sk.color)}"`:`style="color:var(--txt)"`;
  const dispName=String(sk.name||'').trim()||'Unbenannte Fertigkeit';
  const tip=`Probe auf ${dispName} (${pool} = ${sk.linkedAttr} ${av} ${fmtSign(effB)}${hasOvr?` • Manuell, Grad: +${autoB}`:''})${wpTip}${shTip}${adTip?'\n'+adTip:''}`;
  const innerHtml=`<span class="px-2 py-0.5 rounded-md bg-acc-soft border bdr-acc text-acc font-black shrink-0 tabular inline-flex items-center gap-1">${icon('dice','w-3.5 h-3.5')}<span>${pool}</span>${wpBadge}${shBadge}${skBadge}</span><span class="font-extrabold truncate text-left flex-1 min-w-0" ${skColStyle}>${esc(dispName)}</span>`;
  return {pool,av,effB,autoB,hasOvr,skBadge,wpBadge,shBadge,tip,innerHtml};
}

export function moveSkillOrder(skId,dir,isChron=false){
  const sk=S.skills.find(s=>s.id===skId); if(!sk) return false;
  const d=Number(dir);
  if(!isChron&&S.skillSections.length){
    const secId=sk.sectionId&&S.skillSections.some(s=>s.id===sk.sectionId)?sk.sectionId:'';
    const sibs=S.skills.filter(s=>(s.sectionId&&S.skillSections.some(sec=>sec.id===s.sectionId)?s.sectionId:'')===secId);
    const si=sibs.findIndex(s=>s.id===sk.id), tSib=sibs[si+d];
    if(!tSib) return false;
    const i1=S.skills.indexOf(sk), i2=S.skills.indexOf(tSib);
    S.skills[i1]=tSib; S.skills[i2]=sk;
    hooks.renderMain?.(); save(); return true;
  }
  const i=S.skills.findIndex(s=>s.id===skId), ni=i+d;
  if(i<0||ni<0||ni>=S.skills.length) return false;
  const [it]=S.skills.splice(i,1); S.skills.splice(ni,0,it);
  hooks.renderMain?.(); save(); return true;
}
export function getSkSecSiblings(sec){
  const pId=sec?.parentSectionId&&S.skillSections.some(p=>p.id===sec.parentSectionId)?sec.parentSectionId:'';
  const sibs=S.skillSections.filter(s=>(s.parentSectionId&&S.skillSections.some(p=>p.id===s.parentSectionId)?s.parentSectionId:'')===pId);
  if(!pId&&sibs.length>1){
    const lay=getTabLayout('skills',S);
    const pos=new Map();
    lay.items.forEach((it,idx)=>{if(it?.id?.startsWith('sk_sec:')) pos.set(it.id.slice(7),idx);});
    if(pos.size){
      return [...sibs].sort((a,b)=>(pos.has(a.id)?pos.get(a.id):9999)-(pos.has(b.id)?pos.get(b.id):9999));
    }
  }
  return sibs;
}
export function moveSkSecOrder(secId,dir){
  const sec=S.skillSections.find(s=>s.id===secId); if(!sec) return false;
  const sibs=getSkSecSiblings(sec);
  const si=sibs.findIndex(s=>s.id===sec.id), tSib=sibs[si+Number(dir)];
  if(!tSib) return false;
  const i1=S.skillSections.indexOf(sec), i2=S.skillSections.indexOf(tSib);
  if(i1>=0&&i2>=0){
    const nextRootIds=sibs.map(s=>s.id);
    const a=nextRootIds.indexOf(sec.id), b=nextRootIds.indexOf(tSib.id);
    if(a>=0&&b>=0){nextRootIds[a]=tSib.id; nextRootIds[b]=sec.id;}
    if(!sec.parentSectionId){
      const byId=new Map(S.skillSections.map(s=>[s.id,s]));
      const orderedRoots=nextRootIds.map(id=>byId.get(id)).filter(Boolean);
      const children=S.skillSections.filter(s=>Boolean(s.parentSectionId));
      S.skillSections.splice(0,S.skillSections.length,...orderedRoots,...children);
      syncSectionOrderToLayout('skills',sec.id,tSib.id);
    }else{
      S.skillSections[i1]=tSib; S.skillSections[i2]=sec;
    }
  }
  hooks.renderMain?.(); save(); return true;
}
export function openSkSecPicker(anchorEl,skId){
  const sk=S.skills.find(x=>x.id===skId); if(!sk) return;
  const items=[
    {icon:icon('folder','w-3.5 h-3.5'),iconHtml:true,label:'Ohne Sektion',active:!sk.sectionId,onClick:()=>{sk.sectionId='';hooks.renderMain?.();save();}},
    ...S.skillSections.map(s=>({
      icon:icon('folder','w-3.5 h-3.5'),iconHtml:true,
      label:s.name||'Sektion',
      active:sk.sectionId===s.id,
      onClick:()=>{sk.sectionId=s.id;s.collapsed=false;hooks.renderMain?.();save();}
    }))
  ];
  openCtxMenu({key:`sk-sec-picker:${skId}`,title:'Sektion zuordnen',anchorEl,align:'right',minWidth:220,items});
}
export function openSkMenu(anchorEl,skId,isChron=false,forceOpen=false){
  const sk=S.skills.find(x=>x.id===skId); if(!sk) return;
  const secId=!isChron&&S.skillSections.length&&sk.sectionId&&S.skillSections.some(s=>s.id===sk.sectionId)?sk.sectionId:'';
  const sibs=(!isChron&&S.skillSections.length)
    ?S.skills.filter(s=>(s.sectionId&&S.skillSections.some(sec=>sec.id===s.sectionId)?s.sectionId:'')===secId)
    :S.skills;
  const idx=sibs.findIndex(s=>s.id===skId);
  const c=calcSkCost(sk), autoB=getSkAutoBonus(sk.rank), hasOvr=hasSkBonusOvr(sk);
  const isGift=Boolean(c.manual&&c.sp===0&&c.msp===0);
  const isDelConfirm=UI.confirmDelSkId===skId;
  const curSecObj=sk.sectionId?S.skillSections.find(s=>s.id===sk.sectionId):null;
  const dispName=String(sk.name||'').trim()||'Fertigkeit';
  const items=[
    {type:'label',label:'Reihenfolge'},
    {
      icon:icon('arrowUp','w-3.5 h-3.5'),iconHtml:true,label:'Nach oben',disabled:idx<=0,keepOpen:true,
      onClick:()=>{
        if(moveSkillOrder(skId,-1,isChron)){
          const fresh=findVisibleBtn(`[data-action="open-sk-menu"][data-id="${skId}"]`);
          openSkMenu(fresh||anchorEl,skId,isChron,true);
        }
      }
    },
    {
      icon:icon('arrowDown','w-3.5 h-3.5'),iconHtml:true,label:'Nach unten',disabled:idx<0||idx>=sibs.length-1,keepOpen:true,
      onClick:()=>{
        if(moveSkillOrder(skId,1,isChron)){
          const fresh=findVisibleBtn(`[data-action="open-sk-menu"][data-id="${skId}"]`);
          openSkMenu(fresh||anchorEl,skId,isChron,true);
        }
      }
    }
  ];
  if(!isChron){
    const pinnedDash=isPinnedOnDashboard('skill',skId,S);
    items.push({sep:true});
    items.push({
      icon:icon('pin','w-3.5 h-3.5'),iconHtml:true,
      label:pinnedDash?'Vom Dashboard lösen':'Auf Dashboard anpinnen',
      sub:pinnedDash?'Entfernt das Mini-Widget aus Tab 1 (Fertigkeit bleibt erhalten)':'Zeigt diese Fertigkeit als kompaktes Mini-Widget im Dashboard',
      active:pinnedDash,
      onClick:()=>{toggleDashboardPin('skill',skId);}
    });
    items.push({icon:icon('edit','w-3.5 h-3.5'),iconHtml:true,label:'Namen bearbeiten',action:'toggle-sk-edit',dataset:{id:skId}});
    if(S.skillSections.length){
      items.push({
        icon:icon('folder','w-3.5 h-3.5'),iconHtml:true,label:'Sektion wechseln',
        badge:curSecObj?(curSecObj.name||'Sektion'):'Ohne',
        onClick:()=>{openSkSecPicker(anchorEl,skId);}
      });
    }
  }
  items.push({sep:true});
  items.push({type:'label',label:'Darstellung & Kosten'});
  items.push({icon:icon('tag','w-3.5 h-3.5'),iconHtml:true,label:'Farb-Badge / Symbol (links)',badge:(sk.badgeIcon||sk.badgeColor)?(sk.badgeIcon||'●'):'',action:'open-sk-color',dataset:{id:skId,cmode:'badge'}});
  items.push({icon:icon('palette','w-3.5 h-3.5'),iconHtml:true,label:'Textfarbe',badge:sk.color?'●':'',action:'open-sk-color',dataset:{id:skId,cmode:'text'}});
  items.push({icon:icon('layoutGrid','w-3.5 h-3.5'),iconHtml:true,label:'Fensterfarbe',badge:sk.bgColor?'●':'',action:'open-sk-color',dataset:{id:skId,cmode:'bg'}});
  items.push({
    icon:icon('gift','w-3.5 h-3.5'),iconHtml:true,
    label:isGift?'Geschenkt aktiv (Standardkosten)':'Als geschenkt setzen (0 SP)',
    active:isGift,
    action:'gift-sk',
    dataset:{id:skId}
  });
  if(hasOvr){
    items.push({icon:icon('rotateCcw','w-3.5 h-3.5'),iconHtml:true,label:`Bonus zurücksetzen (+${autoB})`,action:'reset-sk-bon',dataset:{id:skId}});
  }
  items.push({sep:true});
  if(isDelConfirm){
    items.push({
      icon:icon('alertTriangle','w-3.5 h-3.5'),iconHtml:true,label:'Wirklich löschen? (2/2)',sub:`„${dispName}“ dauerhaft entfernen`,danger:true,
      onClick:()=>{
        UI.confirmDelSkId=null;
        const i=S.skills.findIndex(x=>x.id===skId);
        if(i>-1){
          logChron(`Fertigkeit entfernt: "${S.skills[i].name}".`);
          S.skills.splice(i,1);
          if(UI.skMobExp) delete UI.skMobExp[skId];
          S.weapons.forEach(w=>{if(w.skillId===skId)w.skillId='';});
          if(D.skillId===skId)D.skillId=null;
          syncDiceFromSheet();
          hooks.renderAll?.();
        }
      }
    });
    items.push({
      icon:icon('undo','w-3.5 h-3.5'),iconHtml:true,label:'Abbrechen',keepOpen:true,
      onClick:()=>{UI.confirmDelSkId=null;openSkMenu(anchorEl,skId,isChron,true);}
    });
  }else{
    items.push({
      icon:icon('trash','w-3.5 h-3.5'),iconHtml:true,label:'Fertigkeit löschen',danger:true,keepOpen:true,
      onClick:()=>{UI.confirmDelSkId=skId;openSkMenu(anchorEl,skId,isChron,true);}
    });
  }
  openCtxMenu({
    key:`sk-menu:${skId}`,
    title:dispName,
    anchorEl,
    align:'right',
    minWidth:240,
    forceOpen,
    items,
    onClose:()=>{if(UI.confirmDelSkId===skId)UI.confirmDelSkId=null;}
  });
}
export function openSkSecParentPicker(anchorEl,secId){
  const sec=S.skillSections.find(s=>s.id===secId); if(!sec) return;
  const validParents=S.skillSections.filter(s=>canSetSecParent(S.skillSections,secId,s.id));
  const items=[
    {icon:icon('folder','w-3.5 h-3.5'),iconHtml:true,label:'Hauptebene',active:!sec.parentSectionId,onClick:()=>{sec.parentSectionId='';sanitizeSecHierarchy(S.skillSections);hooks.renderMain?.();save();}},
    ...validParents.map(s=>({
      icon:icon('chevronRight','w-3.5 h-3.5'),iconHtml:true,label:`in: ${s.name||'Sektion'}`,active:sec.parentSectionId===s.id,
      onClick:()=>{
        if(canSetSecParent(S.skillSections,secId,s.id)){
          sec.parentSectionId=s.id; s.collapsed=false; sanitizeSecHierarchy(S.skillSections); hooks.renderMain?.(); save();
        }
      }
    }))
  ];
  openCtxMenu({key:`sksec-parent-picker:${secId}`,title:'Übergeordnete Sektion',anchorEl,align:'right',minWidth:230,items});
}
export function openSkSecFilterPicker(anchorEl,secId){
  const sec=S.skillSections.find(s=>s.id===secId); if(!sec) return;
  const setF=val=>{sec.filterAttr=val;UI.confirmSkSecPullId=null;hooks.renderMain?.();save();};
  const items=[
    {icon:icon('close','w-3.5 h-3.5'),iconHtml:true,label:'Kein Filter (Aus)',active:!sec.filterAttr,onClick:()=>setF('')},
    {sep:true},
    {type:'label',label:'Nach Attribut'},
    ...ATTRS.map(a=>({icon:icon('zap','w-3.5 h-3.5'),iconHtml:true,label:`${a.k} (${a.n})`,active:sec.filterAttr===a.k,onClick:()=>setF(a.k)})),
    {sep:true},
    {type:'label',label:'Nach Kategorie'},
    ...Object.entries(SK_CATS).map(([k,v])=>({icon:icon('tag','w-3.5 h-3.5'),iconHtml:true,label:v.l,active:sec.filterAttr==='cat:'+k,onClick:()=>setF('cat:'+k)}))
  ];
  openCtxMenu({key:`sksec-filter-picker:${secId}`,title:'Sortierfilter wählen',anchorEl,align:'right',minWidth:235,items});
}
export function openSkSecMenu(anchorEl,secId,forceOpen=false){
  const sec=S.skillSections.find(s=>s.id===secId); if(!sec) return;
  const sibs=getSkSecSiblings(sec);
  const sIdx=sibs.findIndex(s=>s.id===secId);
  const secSkills=S.skills.filter(sk=>sk.sectionId===sec.id);
  const filterLbl=sec.filterAttr?(sec.filterAttr.startsWith('cat:')?SK_CATS[sec.filterAttr.slice(4)]?.l:sec.filterAttr):'';
  const curPar=sec.parentSectionId?S.skillSections.find(s=>s.id===sec.parentSectionId):null;
  const isPullConfirm=UI.confirmSkSecPullId===secId, isDelConfirm=UI.confirmDelSkSecId===secId;
  const items=[
    {type:'label',label:'Sektion sortieren & strukturieren'},
    {
      icon:icon('arrowUp','w-3.5 h-3.5'),iconHtml:true,label:'Sektion nach oben',disabled:sIdx<=0,keepOpen:true,
      onClick:()=>{
        if(moveSkSecOrder(secId,-1)){
          const fresh=document.querySelector(`[data-action="open-sksec-menu"][data-id="${secId}"]`);
          openSkSecMenu(fresh||anchorEl,secId,true);
        }
      }
    },
    {
      icon:icon('arrowDown','w-3.5 h-3.5'),iconHtml:true,label:'Sektion nach unten',disabled:sIdx<0||sIdx>=sibs.length-1,keepOpen:true,
      onClick:()=>{
        if(moveSkSecOrder(secId,1)){
          const fresh=document.querySelector(`[data-action="open-sksec-menu"][data-id="${secId}"]`);
          openSkSecMenu(fresh||anchorEl,secId,true);
        }
      }
    }
  ];
  if(S.skillSections.length>1){
    items.push({
      icon:icon('chevronRight','w-3.5 h-3.5'),iconHtml:true,label:'Übergeordnete Sektion',
      badge:curPar?(curPar.name||'Sektion'):'Hauptebene',
      onClick:()=>{openSkSecParentPicker(anchorEl,secId);}
    });
  }
  items.push({icon:icon('plus','w-3.5 h-3.5'),iconHtml:true,label:'Untersektion erstellen',action:'add-sk-section',dataset:{parent:secId}});
  items.push({sep:true});
  items.push({type:'label',label:'Sortieren & Sammeln'});
  if(secSkills.length>1){
    items.push({icon:icon('arrowUpDown','w-3.5 h-3.5'),iconHtml:true,label:'Fertigkeiten A–Z sortieren',action:'sort-sksec-az',dataset:{id:secId}});
  }
  items.push({
    icon:icon('search','w-3.5 h-3.5'),iconHtml:true,label:'Sortierfilter wählen',
    badge:filterLbl||'Aus',
    onClick:()=>{openSkSecFilterPicker(anchorEl,secId);}
  });
  if(sec.filterAttr){
    if(isPullConfirm){
      items.push({
        icon:icon('alertTriangle','w-3.5 h-3.5'),iconHtml:true,label:`Alle „${filterLbl}“ sammeln? (2/2)`,
        sub:'Verschiebt passende Fertigkeiten hierher & sortiert A–Z',
        action:'confirm-sksec-pull',dataset:{id:secId}
      });
      items.push({
        icon:icon('undo','w-3.5 h-3.5'),iconHtml:true,label:'Sammeln abbrechen',keepOpen:true,
        onClick:()=>{UI.confirmSkSecPullId=null;openSkSecMenu(anchorEl,secId,true);}
      });
    }else{
      items.push({
        icon:icon('download','w-3.5 h-3.5'),iconHtml:true,label:`Alle „${filterLbl}“ sammeln & A–Z`,keepOpen:true,
        onClick:()=>{UI.confirmSkSecPullId=secId;openSkSecMenu(anchorEl,secId,true);}
      });
    }
  }
  items.push({sep:true});
  items.push({type:'label',label:'Darstellung'});
  items.push({icon:icon('tag','w-3.5 h-3.5'),iconHtml:true,label:'Farb-Badge / Symbol (links)',badge:(sec.badgeIcon||sec.badgeColor)?(sec.badgeIcon||'●'):'',action:'open-sksec-color',dataset:{id:secId,cmode:'badge'}});
  items.push({icon:icon('palette','w-3.5 h-3.5'),iconHtml:true,label:'Textfarbe der Sektion',badge:sec.color?'●':'',action:'open-sksec-color',dataset:{id:secId,cmode:'text'}});
  items.push({icon:icon('layoutGrid','w-3.5 h-3.5'),iconHtml:true,label:'Fensterfarbe der Sektion',badge:sec.bgColor?'●':'',action:'open-sksec-color',dataset:{id:secId,cmode:'bg'}});
  items.push({icon:icon(sec.collapsed?'chevronDown':'chevronRight','w-3.5 h-3.5'),iconHtml:true,label:sec.collapsed?'Sektion ausklappen':'Sektion einklappen',action:'toggle-sksec-collapse',dataset:{id:secId}});
  items.push({sep:true});
  if(isDelConfirm){
    items.push({
      icon:icon('alertTriangle','w-3.5 h-3.5'),iconHtml:true,label:'Sektion wirklich löschen? (2/2)',
      sub:'Fertigkeiten & Untersektionen bleiben erhalten',
      danger:true,action:'confirm-del-sksec',dataset:{id:secId}
    });
    items.push({
      icon:icon('undo','w-3.5 h-3.5'),iconHtml:true,label:'Löschen abbrechen',keepOpen:true,
      onClick:()=>{UI.confirmDelSkSecId=null;openSkSecMenu(anchorEl,secId,true);}
    });
  }else{
    items.push({
      icon:icon('trash','w-3.5 h-3.5'),iconHtml:true,label:'Sektion entfernen',danger:true,keepOpen:true,
      onClick:()=>{UI.confirmDelSkSecId=secId;openSkSecMenu(anchorEl,secId,true);}
    });
  }
  openCtxMenu({
    key:`sksec-menu:${secId}`,
    title:sec.name||'Sektion',
    anchorEl,
    align:'right',
    minWidth:250,
    forceOpen,
    items,
    onClose:()=>{
      if(UI.confirmDelSkSecId===secId)UI.confirmDelSkSecId=null;
      if(UI.confirmSkSecPullId===secId)UI.confirmSkSecPullId=null;
    }
  });
}

export function renderSkillRows(isChron, listOverride=null){
  const arr=listOverride||S.skills;
  if(!arr.length) return isChron?`<tr><td colspan="8" class="text-center justify-center text-xs t-mut py-3">Noch keine Fertigkeiten erworben.</td></tr>`:'';
  const M=calcActiveMods(), rankLbls=['','Nov +10','Ges +15','Exp +20','Mei +30'];
  return arr.map((sk,idx)=>{
    const c=calcSkCost(sk), autoB=getSkAutoBonus(sk.rank), hasOvr=hasSkBonusOvr(sk), effB=getSkBonus(sk), av=getAttrTot(sk.linkedAttr,M), pool=av+effB;
    const dragBtn=`<span draggable="true" data-drag-sk="${sk.id}" data-tip="Ziehen zum Sortieren oder Verschieben in eine Sektion" class="px-1 py-1 rounded st-subtle-box t-mut cursor-grab select-none shrink-0 inline-flex items-center justify-center">${icon('grip','w-3.5 h-3.5')}</span>`;
    const skColStyle=sk.color?`style="color:${esc(sk.color)}"`:'';
    const menuBtnMobile=`<button type="button" data-action="open-sk-menu" data-id="${sk.id}" data-chron="${isChron?'1':'0'}" aria-haspopup="menu" aria-expanded="false" aria-label="Aktionen für ${esc(sk.name||'Fertigkeit')}" data-tip="Sortieren, Sektion wechseln, Farben &amp; Löschen" class="btn md:hidden w-9 h-9 p-0 shrink-0 inline-flex items-center justify-center">${icon('moreVertical','w-4 h-4')}</button>`;
    const menuBtnDesk=`<button type="button" data-action="open-sk-menu" data-id="${sk.id}" data-chron="${isChron?'1':'0'}" aria-haspopup="menu" aria-expanded="false" aria-label="Aktionen für ${esc(sk.name||'Fertigkeit')}" data-tip="Sortieren, Sektion wechseln, Farben &amp; Löschen" class="btn w-8 h-8 p-0 shrink-0 inline-flex items-center justify-center">${icon('moreVertical','w-4 h-4')}</button>`;
    const skBadge=renderItemBadgeHtml(sk,{compact:true});
    const nm=isChron
      ?`<td class="r-card-hdr"><div class="flex items-center gap-1.5 w-full min-w-0">${dragBtn}${skBadge}<input data-sk="${sk.id}:name" type="text" value="${esc(sk.name)}" ${skColStyle} placeholder="Fertigkeitsname..." class="inp-line flex-1 min-w-0 text-left font-bold"/>${menuBtnMobile}</div></td>`
      :`<td class="r-card-hdr"><div class="flex items-center gap-1.5 w-full min-w-0">${dragBtn}${skBadge}${UI.editSkNameId===sk.id
        ?`<input id="skNameInp_${sk.id}" data-sk="${sk.id}:name" type="text" value="${esc(sk.name)}" ${skColStyle} placeholder="Fertigkeitsname..." class="inp flex-1 min-w-0 w-full font-extrabold py-1.5 md:py-1 px-2"/><button type="button" data-action="toggle-sk-edit" data-id="${sk.id}" data-tip="Umbenennen bestätigen" class="btn btn-ok w-9 h-9 md:w-7 md:h-7 p-0 shrink-0 inline-flex items-center justify-center">${icon('check','w-3.5 h-3.5')}</button>`
        :(()=>{const bm=buildSkRollBtnMeta(sk,M);return `<button type="button" id="skRollBtn_${sk.id}" data-action="roll-skill" data-id="${sk.id}" data-tip="${esc(bm.tip)}" class="btn bg-acc-soft/40 hover:bg-acc-soft bdr-acc flex-1 min-w-0 justify-start gap-2 py-1.5 md:py-1 px-2 text-left tabular">${bm.innerHtml}</button><button type="button" data-action="toggle-sk-edit" data-id="${sk.id}" data-tip="Fertigkeitsnamen bearbeiten" aria-label="Fertigkeitsnamen bearbeiten" class="btn w-9 h-9 md:w-7 md:h-7 p-0 shrink-0 inline-flex items-center justify-center">${icon('edit','w-3.5 h-3.5')}</button>`;})()}${menuBtnMobile}</div></td>`;
    const bonCtrl=`<div class="inline-flex items-center justify-end md:justify-center gap-1.5 tabular shrink-0">
      <input id="skBon_${isChron?'chr_':''}${sk.id}" data-sk-bon="${sk.id}" type="text" inputmode="numeric" value="${fmtSign(effB)}" data-tip="${hasOvr?`Manueller Bonus-Overwrite aktiv (Grad-Standard: +${autoB})\nFeld leeren oder auf (+${autoB}) klicken für Standard`:`Fertigkeitsbonus (${SK_RANKS[sk.rank]?.n||'Ungelernt'}: +${autoB})\nDirekt eintippen für eigenen Bonus außerhalb von +10/+15/+20/+30`}" class="inp w-16 md:w-14 text-center py-1 md:py-0.5 px-1 text-xs font-extrabold ${hasOvr?'st-tone-warn':'text-acc'}"/>
      <button type="button" id="skBonReset_${isChron?'chr_':''}${sk.id}" data-action="reset-sk-bon" data-id="${sk.id}" data-tip="Manueller Bonus aktiv – Klicken für Grad-Standard (+${autoB})" class="text-[11px] font-black st-txt-warn hover:underline ${hasOvr?'':'hidden'}">(+${autoB})</button>
    </div>`;
    const giftBtn=`<button type="button" data-action="gift-sk" data-id="${sk.id}" aria-label="Als geschenkt umschalten" data-tip="${c.manual&&c.sp===0&&c.msp===0?`Geschenkt aktiv (0 SP) – Klicken für Standardkosten (${c.autoSp} SP${c.autoMsp?` + ${c.autoMsp} MsP`:''})`:'Als geschenkt markieren (0 SP / 0 MsP) – Toggle'}" class="btn py-1 md:py-0.5 px-2 md:px-1.5 inline-flex items-center justify-center ${c.manual&&c.sp===0&&c.msp===0?'btn-ok':''}">${icon('gift','w-3.5 h-3.5')}</button>`;
    const spInp=`<input data-skcost="${sk.id}:sp" type="text" inputmode="numeric" value="${c.sp}" data-tip="SP-Kosten direkt überschreiben (z.B. 0 = Geschenkt; Standard: ${c.autoSp} SP)" class="inp w-16 md:w-12 text-center py-1 md:py-0.5 px-1 text-xs font-extrabold ${c.manual?'st-tone-warn':''}"/>`;
    const costCells=isChron
      ?`<td data-lbl="Kosten (SP)" class="text-center"><div class="inline-flex items-center justify-end md:justify-center gap-1.5 tabular">${spInp}<span class="text-[11px] md:text-[10px] t-mut font-bold">SP</span></div></td><td data-lbl="MsP" class="text-center"><div class="inline-flex items-center justify-end md:justify-center gap-1.5 tabular"><input data-skcost="${sk.id}:msp" type="text" inputmode="numeric" value="${c.msp}" data-tip="MsP-Kosten direkt überschreiben (Standard: ${c.autoMsp} MsP)" class="inp w-16 md:w-12 text-center py-1 md:py-0.5 px-1 text-xs font-extrabold ${c.msp?'st-txt-warn':''}"/>${giftBtn}</div></td>`
      :`<td data-lbl="Kosten (SP)" class="text-center"><div class="inline-flex items-center justify-end md:justify-center gap-1.5 tabular">${spInp}<span class="text-[11px] md:text-[10px] t-mut font-bold">SP</span>${c.msp?`<span class="text-[10px] font-black st-txt-warn">+${c.msp}M</span>`:''}${giftBtn}</div></td>`;
    const mid=isChron
      ?`<td data-lbl="Grad &amp; Bonus"><div class="flex flex-wrap md:flex-nowrap items-center justify-end md:justify-start gap-1.5 min-w-0"><select data-sk-sel="${sk.id}:rank" class="inp py-1 px-1.5 text-xs font-bold min-w-0 max-w-full">${SK_RANKS.map(r=>`<option value="${r.r}" ${sk.rank===r.r?'selected':''}>${r.n} (+${r.b})</option>`).join('')}</select>${bonCtrl}</div></td>${costCells}`
      :`${[1,2,3,4].map(rk=>{const on=sk.rank>=rk;return `<td class="text-center r-rank-cell" data-lbl="${rankLbls[rk]}"><button type="button" data-action="set-sk-rank" data-id="${sk.id}" data-rank="${rk}" aria-label="${rankLbls[rk]}" class="st-sk-rank-btn ${on?(rk===4?'is-on is-master':'is-on'):''}">${on?icon('check','w-3.5 h-3.5'):''}</button></td>`;}).join('')}<td data-lbl="Bonus" class="text-center">${bonCtrl}</td>${costCells}`;
    return `<tr data-sk-row="${sk.id}" ${sk.bgColor?`style="background:color-mix(in srgb,${esc(sk.bgColor)} 22%,transparent)"`:''}>${nm}<td data-lbl="Attribut"><select data-sk-sel="${sk.id}:linkedAttr" class="inp py-1 px-1.5 text-xs font-bold min-w-0 max-w-full">${skAttrOpts(sk.linkedAttr)}</select></td><td data-lbl="Kategorie"><select data-sk-sel="${sk.id}:category" class="inp py-1 px-1.5 text-xs font-semibold min-w-0 max-w-full">${skCatOpts(sk.category)}</select></td>${mid}<td data-lbl="Notizen"><input data-sk="${sk.id}:notes" type="text" value="${esc(sk.notes)}" placeholder="Notiz..." class="inp-line w-full min-w-0 text-right md:text-left text-xs"/></td><td class="hidden md:table-cell text-right">${menuBtnDesk}</td></tr>`;
  }).join('');
}

export const skSortIcon=col=>UI.skSort?.col===col?icon(UI.skSort.asc?'arrowUp':'arrowDown','w-3 h-3'):icon('arrowUpDown','w-3 h-3 opacity-55');
export const skSortBtn=(col,lbl,align='text-left',tip='')=>`<button type="button" data-action="sort-sk-col" data-col="${col}" ${tip?`data-tip="${tip}"`:''} class="hover:text-acc font-extrabold inline-flex items-center gap-1 ${align} ${UI.skSort?.col===col?'text-acc':''}">${lbl}<span class="inline-flex items-center shrink-0">${skSortIcon(col)}</span></button>`;
export const skMobileSortBar=cols=>`<div class="flex md:hidden flex-wrap items-center gap-1.5 text-xs mb-2"><span class="t-mut font-bold shrink-0">Sortieren:</span>${cols.map(([c,l])=>`<button type="button" data-action="sort-sk-col" data-col="${c}" class="btn py-1 px-2 text-[11px] inline-flex items-center gap-1 ${UI.skSort?.col===c?'btn-pri':''}">${l}<span class="inline-flex items-center opacity-85">${skSortIcon(c)}</span></button>`).join('')}</div>`;

export function buildSkMobRankBtnMeta(sk){
  const rkObj=SK_RANKS[sk.rank]||SK_RANKS[0], autoB=getSkAutoBonus(sk.rank), hasOvr=hasSkBonusOvr(sk), effB=getSkBonus(sk);
  const cls=hasOvr?'st-tone-warn':(sk.rank===4?'st-tone-warn':(sk.rank>0?'bdr-acc bg-acc-soft/35 text-acc':'t-mut'));
  const html=`<span class="truncate inline-flex items-center gap-1">${esc(rkObj.n)} (${fmtSign(effB)})${hasOvr?icon('edit','w-3 h-3 shrink-0'):''}</span>${icon('chevronDown','w-3 h-3 opacity-80 shrink-0')}`;
  const tip=hasOvr?`${rkObj.n} • Manueller Bonus ${fmtSign(effB)} (Grad-Standard: +${autoB})`:`${rkObj.n} (+${autoB}) – Tippen zum Grad-Wechsel`;
  return {cls,html,tip};
}
export function buildSkMobCostPillMeta(sk){
  const c=calcSkCost(sk), catShort=SK_CAT_SHORT[sk.category]||(SK_CATS[sk.category]?.l||'Fund.');
  const isGift=Boolean(c.manual&&c.sp===0&&c.msp===0);
  const costTxt=isGift?'Geschenkt · 0 SP':`${c.sp} SP${c.msp?` + ${c.msp}M`:''}`;
  const cls=isGift?'st-tone-ok':(c.manual?'st-tone-warn':'st-subtle-box t-mut');
  return {text:`${catShort} • ${costTxt}`,cls};
}
export function openSkRankMenu(anchorEl,skId){
  const sk=S.skills.find(x=>x.id===skId); if(!sk) return;
  const dispName=String(sk.name||'').trim()||'Fertigkeit';
  const catLbl=SK_CATS[sk.category]?.l||'Fundamental';
  const items=SK_RANKS.map(rk=>{
    const cost=calcAutoSkCost(sk.category,rk.r);
    const isCur=sk.rank===rk.r;
    const reached=rk.r===0?(sk.rank===0):(sk.rank>=rk.r);
    const costStr=rk.r===0?'0 SP':`${cost.sp} SP${cost.msp?` + ${cost.msp} MsP`:''}`;
    return {
      icon:icon(reached?'check':'minus','w-3.5 h-3.5'),iconHtml:true,
      label:`${rk.n} (+${rk.b})`,
      sub:rk.r===0?(isCur?'Aktueller Grad (Ungelernt)':'Auf Ungelernt zurücksetzen'):`${catLbl} • kumulativ ${costStr}${isCur?' • Aktueller Grad':(reached?' • Erreicht':'')}`,
      badge:isCur?`Aktiv · ${costStr}`:costStr,
      active:isCur,
      onClick:()=>{
        if(sk.rank===rk.r) return;
        sk.rank=rk.r;
        if(!sk.manualCost){
          const auto=calcAutoSkCost(sk.category,sk.rank);
          sk.customSp=auto.sp;
          sk.customMsp=auto.msp;
        }
        logChron(`Fertigkeit "${sk.name}" → ${SK_RANKS[sk.rank].n}.`);
        syncDiceFromSheet();
        hooks.renderAll?.();
      }
    };
  });
  openCtxMenu({
    key:`sk-rank-menu:${skId}`,
    title:`${dispName} – Grad wählen`,
    anchorEl,
    align:'left',
    minWidth:260,
    items
  });
}
export function renderSkMobileList(skList){
  const arr=skList||S.skills;
  if(!arr.length) return '';
  const M=calcActiveMods(), hasSec=S.skillSections.length>0;
  const sortCols=[['name','Name'],['attr','Attribut'],['cat','Kategorie'],['bonus','Bonus'],['sp','SP']];
  const sortBar=`<div class="flex flex-wrap items-center gap-1.5 text-xs mb-2"><span class="t-mut font-bold shrink-0">Sortieren:</span>${sortCols.map(([c,l])=>`<button type="button" data-action="sort-sk-col" data-col="${c}" class="btn py-1 px-2 text-[11px] inline-flex items-center gap-1 ${UI.skSort?.col===c?'btn-pri':''}">${l}<span class="inline-flex items-center opacity-85">${skSortIcon(c)}</span></button>`).join('')}</div>`;
  const cards=arr.map(sk=>{
    const c=calcSkCost(sk), autoB=getSkAutoBonus(sk.rank), hasOvr=hasSkBonusOvr(sk), effB=getSkBonus(sk);
    const bm=buildSkRollBtnMeta(sk,M), rm=buildSkMobRankBtnMeta(sk), cp=buildSkMobCostPillMeta(sk);
    const attrCol=getAttrCol(sk.linkedAttr), dispName=String(sk.name||'').trim()||'Unbenannte Fertigkeit';
    const exp=Boolean(UI.skMobExp&&UI.skMobExp[sk.id]), hasNotes=Boolean(String(sk.notes||'').trim());
    const isGift=Boolean(c.manual&&c.sp===0&&c.msp===0);
    const isEditing=UI.editSkNameId===sk.id;
    const cardStyleParts=[];
    if(isHex(sk.bgColor)){
      cardStyleParts.push(`background:color-mix(in srgb,${esc(sk.bgColor)} 24%,var(--surf2))`);
      cardStyleParts.push(`border-color:color-mix(in srgb,${esc(sk.bgColor)} 62%,var(--bdr))`);
    }
    if(isHex(sk.badgeColor)) cardStyleParts.push(`border-left:4px solid ${esc(sk.badgeColor)}`);
    else if(isHex(sk.color)) cardStyleParts.push(`border-left:4px solid ${esc(sk.color)}`);
    const cardStyle=cardStyleParts.length?`style="${cardStyleParts.join(';')}"`:'';
    const nameColStyle=sk.color?`style="color:${esc(sk.color)}"`:'';
    const nameSlot=isEditing
      ?`<input id="skNameInp_${sk.id}" data-sk="${sk.id}:name" type="text" value="${esc(sk.name)}" ${nameColStyle} placeholder="Fertigkeitsname..." class="inp sk-mob-name-inp flex-1 min-w-0 font-extrabold py-1 px-2"/><button type="button" data-action="toggle-sk-edit" data-id="${sk.id}" aria-label="Umbenennen bestätigen" class="btn btn-ok w-8 h-8 p-0 shrink-0 inline-flex items-center justify-center">${icon('check','w-3.5 h-3.5')}</button>`
      :`<span id="skMobName_${sk.id}" class="font-extrabold text-sm truncate flex-1 min-w-0" ${nameColStyle}>${esc(dispName)}</span>`;
    const detailHtml=exp?`<div class="sk-mob-detail mt-2 pt-2 border-t bdr-line grid grid-cols-2 gap-2 min-w-0">
      <label class="flex flex-col gap-0.5 min-w-0">
        <span class="text-[10px] font-extrabold t-mut uppercase">Attribut</span>
        <select data-sk-sel="${sk.id}:linkedAttr" class="inp w-full py-1 px-1.5 font-bold">${skAttrOpts(sk.linkedAttr,M)}</select>
      </label>
      <label class="flex flex-col gap-0.5 min-w-0">
        <span class="text-[10px] font-extrabold t-mut uppercase">Kategorie</span>
        <select data-sk-sel="${sk.id}:category" class="inp w-full py-1 px-1.5 font-semibold">${skCatOpts(sk.category)}</select>
      </label>
      <div class="flex flex-col gap-0.5 min-w-0 ${hasSec?'':'col-span-2'}">
        <span class="text-[10px] font-extrabold t-mut uppercase">Bonus-Overwrite</span>
        <div class="flex items-center gap-1.5 min-w-0 tabular">
          <input id="skBon_${sk.id}" data-sk-bon="${sk.id}" type="text" inputmode="numeric" value="${fmtSign(effB)}" class="inp flex-1 min-w-0 text-center py-1 px-1.5 font-extrabold ${hasOvr?'st-tone-warn':'text-acc'}"/>
          <button type="button" id="skBonReset_${sk.id}" data-action="reset-sk-bon" data-id="${sk.id}" class="btn py-1 px-2 text-xs font-black st-tone-warn inline-flex items-center gap-1 shrink-0 ${hasOvr?'':'hidden'}">${icon('rotateCcw','w-3 h-3')}+${autoB}</button>
        </div>
      </div>
      ${hasSec?`<label class="flex flex-col gap-0.5 min-w-0">
        <span class="text-[10px] font-extrabold t-mut uppercase">Sektion</span>
        <select data-sk-sel="${sk.id}:sectionId" class="inp w-full py-1 px-1.5 font-semibold"><option value="">Ohne Sektion</option>${S.skillSections.map(s=>`<option value="${s.id}" ${sk.sectionId===s.id?'selected':''}>${esc(s.name||'Sektion')}</option>`).join('')}</select>
      </label>`:''}
      <div class="flex flex-col gap-0.5 min-w-0">
        <span class="text-[10px] font-extrabold t-mut uppercase">SP-Kosten ${c.manual?`(Auto: ${c.autoSp})`:''}</span>
        <div class="flex items-center gap-1 min-w-0 tabular">
          <input data-skcost="${sk.id}:sp" type="text" inputmode="numeric" value="${c.sp}" class="inp flex-1 min-w-0 text-center py-1 px-1 font-extrabold ${c.manual?'st-tone-warn':''}"/>
          <span class="text-[11px] font-bold t-mut shrink-0">SP</span>
        </div>
      </div>
      <div class="flex flex-col gap-0.5 min-w-0">
        <span class="text-[10px] font-extrabold t-mut uppercase">MsP &amp; Geschenkt</span>
        <div class="flex items-center gap-1 min-w-0 tabular">
          <input data-skcost="${sk.id}:msp" type="text" inputmode="numeric" value="${c.msp}" class="inp flex-1 min-w-0 text-center py-1 px-1 font-extrabold ${c.msp?'st-txt-warn':''}"/>
          <button type="button" data-action="gift-sk" data-id="${sk.id}" aria-label="Als geschenkt umschalten" class="btn py-1 px-2 inline-flex items-center justify-center shrink-0 ${isGift?'btn-ok':''}">${icon('gift','w-3.5 h-3.5')}</button>
          ${c.manual?`<button type="button" data-action="reset-sk-cost" data-id="${sk.id}" aria-label="Standardkosten wiederherstellen" class="btn py-1 px-1.5 st-tone-warn inline-flex items-center justify-center shrink-0">${icon('rotateCcw','w-3 h-3')}</button>`:''}
        </div>
      </div>
      <label class="col-span-2 flex flex-col gap-0.5 min-w-0">
        <span class="text-[10px] font-extrabold t-mut uppercase">Notizen</span>
        <input data-sk="${sk.id}:notes" type="text" value="${esc(sk.notes)}" placeholder="Notiz zur Fertigkeit..." class="inp w-full py-1 px-2"/>
      </label>
    </div>`:'';
    return `<article data-sk-row="${sk.id}" class="sk-mob-card" ${cardStyle}>
      <div class="flex items-center gap-1.5 min-w-0">
        ${renderItemBadgeHtml(sk,{compact:true})}
        ${nameSlot}
        ${!isEditing?`<span class="px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 tabular" style="color:${attrCol};background:color-mix(in srgb,${attrCol} 16%,transparent);border:1px solid color-mix(in srgb,${attrCol} 42%,transparent)">${esc(sk.linkedAttr)}</span>`:''}
        <button type="button" id="skMobRollBtn_${sk.id}" data-action="roll-skill" data-id="${sk.id}" data-tip="${esc(bm.tip)}" aria-label="Probe auf ${esc(dispName)} würfeln (${bm.pool})" class="btn bg-acc-soft/50 hover:bg-acc-soft bdr-acc py-1 px-2 text-xs font-black text-acc tabular shrink-0 min-h-[32px] inline-flex items-center gap-1">${icon('dice','w-3.5 h-3.5')}<span>${bm.pool}</span>${bm.wpBadge||''}${bm.skBadge}</button>
        <button type="button" data-action="toggle-sk-mob-exp" data-id="${sk.id}" aria-expanded="${exp?'true':'false'}" aria-label="Details für ${esc(dispName)} ${exp?'einklappen':'ausklappen'}" class="btn w-8 h-8 p-0 shrink-0 inline-flex items-center justify-center ${exp?'bdr-acc bg-acc-soft text-acc':''}">${icon(exp?'chevronDown':'chevronRight','w-3.5 h-3.5')}</button>
        <button type="button" data-action="open-sk-menu" data-id="${sk.id}" data-chron="0" aria-haspopup="menu" aria-expanded="false" aria-label="Aktionen für ${esc(dispName)}" class="btn w-8 h-8 p-0 shrink-0 inline-flex items-center justify-center">${icon('moreVertical','w-4 h-4')}</button>
      </div>
      <div class="flex items-center justify-between gap-1.5 mt-1.5 min-w-0">
        <button type="button" id="skMobRankBtn_${sk.id}" data-action="open-sk-rank-menu" data-id="${sk.id}" aria-haspopup="menu" aria-expanded="false" data-tip="${esc(rm.tip)}" class="btn py-1 px-2 text-[11px] font-extrabold tabular min-w-0 max-w-[60%] inline-flex items-center gap-1 ${rm.cls}">${rm.html}</button>
        <div class="flex items-center gap-1 shrink-0 min-w-0">
          <span id="skMobCostPill_${sk.id}" class="inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold tabular whitespace-nowrap ${cp.cls}">${esc(cp.text)}</span>
          <button type="button" id="skMobNoteBadge_${sk.id}" data-action="toggle-sk-mob-exp" data-id="${sk.id}" aria-label="Notizen anzeigen" class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md border st-subtle-box t-mut shrink-0 ${hasNotes?'':'hidden'}">${icon('fileText','w-3 h-3')}</button>
        </div>
      </div>
      ${detailHtml}
    </article>`;
  }).join('');
  return `${sortBar}<div class="space-y-2">${cards}</div>`;
}

function renderSkCompactRankBoxes(sk, bm){
  const rkObj=SK_RANKS[sk.rank]||SK_RANKS[0];
  const tip=`${rkObj.n} (${fmtSign(bm.effB)})${bm.hasOvr?` • Manuell, Grad: +${bm.autoB}`:''}`;
  const boxes=[1,2,3,4].map(rk=>{
    const on=sk.rank>=rk;
    const cls=on?(rk===4?'is-on is-master':'is-on'):'';
    return `<span class="sk-rank-box ${cls}" aria-hidden="true">${on?icon('check','w-2.5 h-2.5'):''}</span>`;
  }).join('');
  return `<span class="sk-rank-boxes ${bm.hasOvr?'is-ovr':''}" role="img" aria-label="${esc(tip)}" data-tip="${esc(tip)}">${boxes}</span>`;
}

export function renderSkCompactTable(skList){
  const arr=skList||S.skills;
  if(!arr.length) return `<div class="py-4 text-center text-xs t-mut">Keine Fertigkeiten vorhanden.</div>`;
  const M=calcActiveMods();
  const anyNotes=arr.some(sk=>Boolean(String(sk.notes||'').trim()));
  if(isMobileLayout()){
    return `<div class="space-y-1.5">${arr.map(sk=>{
      const bm=buildSkRollBtnMeta(sk,M);
      const dispName=String(sk.name||'').trim()||'Unbenannte Fertigkeit';
      const noteTxt=String(sk.notes||'').trim();
      const cardStyleParts=[];
      if(isHex(sk.bgColor)) cardStyleParts.push(`background:color-mix(in srgb,${esc(sk.bgColor)} 20%,var(--surf2))`);
      if(isHex(sk.badgeColor)) cardStyleParts.push(`border-left:4px solid ${esc(sk.badgeColor)}`);
      else if(isHex(sk.color)) cardStyleParts.push(`border-left:3px solid ${esc(sk.color)}`);
      return `<div data-sk-row="${sk.id}" class="sk-mob-card space-y-1" ${cardStyleParts.length?`style="${cardStyleParts.join(';')}"`:''}>
        <div class="flex items-center gap-1.5 min-w-0">
          ${renderItemBadgeHtml(sk,{compact:true})}
          <button type="button" id="skRollBtn_${sk.id}" data-action="roll-skill" data-id="${sk.id}" data-tip="${esc(bm.tip)}" class="btn sk-compact-roll-btn bg-acc-soft/45 hover:bg-acc-soft bdr-acc flex-1 min-w-0 justify-start gap-1.5 py-1 px-2 text-left tabular">${bm.innerHtml}</button>
        </div>
        <div class="flex items-center justify-between gap-2 pl-0.5 min-w-0">
          <select data-sk-sel="${sk.id}:linkedAttr" aria-label="Attribut für ${esc(dispName)}" class="inp !py-0.5 !px-1.5 text-xs font-bold shrink-0 w-[96px]">${skAttrOpts(sk.linkedAttr,M)}</select>
          ${renderSkCompactRankBoxes(sk,bm)}
        </div>
        ${noteTxt?`<div class="text-[11px] t-mut pl-1 break-words leading-snug">${esc(noteTxt)}</div>`:''}
      </div>`;
    }).join('')}</div>`;
  }
  return `<div class="overflow-x-auto max-w-full min-w-0"><table class="wg-inv-tbl sk-compact-tbl ${anyNotes?'':'sk-no-notes'} tabular">
    <thead><tr>
      <th class="sk-compact-name-col">${skSortBtn('name',`<span class="inline-flex items-center gap-1">${icon('dice','w-3.5 h-3.5')}<span>Fertigkeit</span></span>`,'text-left','Alphabetisch sortieren')}</th>
      <th class="sk-compact-attr-col">${skSortBtn('attr','Attribut','text-left','Nach Attribut sortieren')}</th>
      <th class="sk-compact-rank-col text-center">${skSortBtn('bonus','Grad','text-center','Nach Grad/Bonus sortieren (Nov / Ges / Exp / Mei)')}</th>
      ${anyNotes?'<th class="sk-compact-notes-col">Notizen</th>':''}
    </tr></thead>
    <tbody>${arr.map(sk=>{
      const bm=buildSkRollBtnMeta(sk,M);
      const dispName=String(sk.name||'').trim()||'Unbenannte Fertigkeit';
      const noteTxt=String(sk.notes||'').trim();
      const trStyleParts=[];
      if(isHex(sk.bgColor)) trStyleParts.push(`background:color-mix(in srgb,${esc(sk.bgColor)} 18%,transparent)`);
      if(isHex(sk.badgeColor)) trStyleParts.push(`box-shadow:inset 4px 0 0 ${esc(sk.badgeColor)}`);
      return `<tr data-sk-row="${sk.id}" ${trStyleParts.length?`style="${trStyleParts.join(';')}"`:''}>
        <td class="sk-compact-name-col"><div class="flex items-center gap-1.5 min-w-0">${renderItemBadgeHtml(sk,{compact:true})}<button type="button" id="skRollBtn_${sk.id}" data-action="roll-skill" data-id="${sk.id}" data-tip="${esc(bm.tip)}" class="btn sk-compact-roll-btn bg-acc-soft/40 hover:bg-acc-soft bdr-acc flex-1 min-w-0 justify-start gap-1.5 py-1 px-2 text-left tabular">${bm.innerHtml}</button></div></td>
        <td class="sk-compact-attr-col"><select data-sk-sel="${sk.id}:linkedAttr" aria-label="Attribut für ${esc(dispName)}" class="inp py-1 px-1.5 text-xs font-bold w-full">${skAttrOpts(sk.linkedAttr,M)}</select></td>
        <td class="sk-compact-rank-col text-center">${renderSkCompactRankBoxes(sk,bm)}</td>
        ${anyNotes?`<td class="sk-compact-notes-col text-xs t-mut break-words">${noteTxt?esc(noteTxt):'<span class="opacity-40">—</span>'}</td>`:''}
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

export function renderSkTable(skList, compact=false){
  if(compact) return renderSkCompactTable(skList);
  if(isMobileLayout()) return renderSkMobileList(skList);
  return `${skMobileSortBar([['name','Name'],['attr','Attribut'],['cat','Kategorie'],['bonus','Bonus'],['sp','SP']])}<div class="overflow-x-auto max-w-full min-w-0"><table class="tbl r-tbl md:min-w-[820px] text-sm"><thead><tr><th class="text-left">${skSortBtn('name',`<span class="inline-flex items-center gap-1">${icon('dice','w-3.5 h-3.5')}<span>Probe &amp; Fertigkeit</span></span>`,'text-left','Alphabetisch sortieren (auf-/absteigend)')}</th><th class="text-left">${skSortBtn('attr','Attribut','text-left','Nach Attribut &amp; höchstem Wert sortieren')}</th><th class="text-left">${skSortBtn('cat','Kategorie','text-left','Nach Kategorie sortieren')}</th><th class="text-center">Nov. +10</th><th class="text-center">Ges. +15</th><th class="text-center">Exp. +20</th><th class="text-center">Mei. +30</th><th class="text-center">${skSortBtn('bonus','Bonus (Overwrite)','text-center','Nach aktivem Fertigkeitsbonus sortieren (direkt eintippbar für eigene Boni)')}</th><th class="text-center">${skSortBtn('sp','Kosten (SP)','text-center','Nach SP-Kosten sortieren')}</th><th class="text-left">Notizen</th><th class="w-10"></th></tr></thead><tbody>${renderSkillRows(false,skList)}</tbody></table></div>`;
}

export function renderSkSection(sec,sIdx,sibLen=1,depth=0,rootCompact=null){
  const wid=`sk_sec:${sec.id}`;
  const compact=rootCompact!==null?Boolean(rootCompact):isWidgetCompact('skills',wid);
  const secSkills=S.skills.filter(sk=>sk.sectionId===sec.id), childSecs=S.skillSections.filter(s=>(s.parentSectionId||'')===sec.id);
  const colStyle=sec.color?`style="color:${esc(sec.color)}"`:'', winStyle=cardColorStyle(sec);
  const filterLbl=sec.filterAttr?(sec.filterAttr.startsWith('cat:')?SK_CATS[sec.filterAttr.slice(4)]?.l:sec.filterAttr):'';
  return `<section data-sk-sec="${sec.id}" class="card space-y-3 ${depth>0?'st-sec-nested':''}" ${winStyle}>
    <div class="flex flex-wrap items-center justify-between gap-2 ${sec.collapsed?'':'border-b bdr-line pb-2'}">
      <div class="flex items-center gap-1.5 flex-1 min-w-0">
        <button type="button" data-action="toggle-sksec-collapse" data-id="${sec.id}" aria-label="${sec.collapsed?'Sektion ausklappen':'Sektion einklappen'}" data-tip="${sec.collapsed?'Sektion ausklappen':'Sektion einklappen'}" class="btn w-7 h-7 p-0 shrink-0 inline-flex items-center justify-center">${icon(sec.collapsed?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>
        <span draggable="true" data-drag-sksec="${sec.id}" data-tip="Ziehen zum Sortieren oder in eine andere Sektion legen" class="w-7 h-7 rounded bg-acc-soft border bdr-acc text-acc cursor-grab select-none shrink-0 inline-flex items-center justify-center">${icon('grip','w-3.5 h-3.5')}</span>
        ${depth>0?`<span class="text-acc shrink-0 inline-flex items-center" data-tip="Untersektion (Ebene ${depth+1})">${icon('chevronRight','w-3.5 h-3.5')}</span>`:''}
        ${renderItemBadgeHtml(sec,{compact})}
        ${compact
          ?`<h3 class="text-sm sm:text-base font-black truncate flex-1 min-w-0" ${colStyle}>${esc(sec.name||'Sektion')}</h3>`
          :`<input data-sksecf="${sec.id}:name" type="text" value="${esc(sec.name)}" ${colStyle} placeholder="Sektionsname (z.B. Kampffertigkeiten, Wissen)..." class="inp-line flex-1 min-w-0 text-base font-black"/>`}
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular inline-flex items-center gap-1">${secSkills.length}${childSecs.length?`<span class="opacity-60">•</span>${icon('folder','w-3 h-3')}<span>${childSecs.length}</span>`:''}</span>
        ${!compact&&filterLbl?`<span class="tag text-[10px] inline-flex items-center gap-1">${icon('search','w-3 h-3')}<span>${esc(filterLbl)}</span></span>`:''}
        ${!compact?`<button type="button" data-action="add-sk-in-sec" data-sec="${sec.id}" data-tip="Neue Fertigkeit direkt in dieser Sektion anlegen" class="btn btn-pri py-1 px-2 text-xs inline-flex items-center gap-1">${icon('plus','w-3.5 h-3.5')}<span>Fertigkeit</span></button>`:''}
        <button type="button" data-action="open-sksec-menu" data-id="${sec.id}" aria-haspopup="menu" aria-expanded="false" aria-label="Sektions-Aktionen für ${esc(sec.name||'Sektion')}" data-tip="Sortieren, Verschachteln, Filter/Sammler, Farben &amp; Löschen" class="btn ${compact?'w-7 h-7':'w-8 h-8'} p-0 shrink-0 inline-flex items-center justify-center">${icon('moreVertical','w-4 h-4')}</button>
        ${depth===0?renderWidgetCtrlGroup('skills',wid,{compactLabel:true}):''}
      </div>
    </div>
    ${!sec.collapsed?((secSkills.length||childSecs.length)?`<div class="space-y-3">${secSkills.length?renderSkTable(secSkills,compact):''}${childSecs.length?`<div class="pl-2.5 sm:pl-5 border-l-2 bdr-acc space-y-3 pt-1">${childSecs.map((cs,ci)=>renderSkSection(cs,ci,childSecs.length,depth+1,compact)).join('')}</div>`:''}</div>`:`<div class="subcard border-dashed text-center py-4 text-xs t-mut">${compact?'Keine Fertigkeiten in dieser Sektion.':'Klicke auf „+ Fertigkeit“ oder nutze das ⋮-Menü (Sammler / Verschieben).'}</div>`):''}
  </section>`;
}

export function tplSkills(){
  const P=calcProg(), unsecSkills=S.skills.filter(sk=>!sk.sectionId||!S.skillSections.some(s=>s.id===sk.sectionId)), hasSec=S.skillSections.length>0;
  const lay=getTabLayout('skills',S);
  const visibleItems=lay.items.filter(x=>x.visible);
  const allCompact=visibleItems.length>0&&visibleItems.every(x=>x.mode==='view');

  const topActionsHtml=`<div class="flex flex-wrap items-center gap-1.5">
    ${hasSec?`<button type="button" data-action="collapse-all-sk" data-val="1" class="btn py-1 px-2 text-xs inline-flex items-center gap-1">${icon('chevronRight','w-3 h-3')}<span>Zu</span></button><button type="button" data-action="collapse-all-sk" data-val="0" class="btn py-1 px-2 text-xs inline-flex items-center gap-1">${icon('chevronDown','w-3 h-3')}<span>Auf</span></button>`:''}
    ${S.skills.length>1?`<button type="button" data-action="sort-skills-az" class="btn py-1 px-2 text-xs inline-flex items-center gap-1">${icon('arrowUpDown','w-3 h-3')}<span>A–Z</span></button>`:''}
    ${!allCompact?`<button type="button" data-action="add-sk-section" class="btn py-1 px-2 text-xs bg-acc-soft bdr-acc text-acc inline-flex items-center gap-1">${icon('folderPlus','w-3.5 h-3.5')}<span>Sektion</span></button>`:''}
  </div>`;

  const sepSkForm=isActiveFormSeparate('separateSkills',S)?getActiveForm(S):null;
  const sepSkBadgeHtml=sepSkForm?`<span class="px-2 py-0.5 rounded-md border st-tone-warn text-[11px] font-extrabold cursor-help shrink-0 inline-flex items-center gap-1" data-tip="Diese Form nutzt getrennte Fertigkeiten (Overwrite). SP &amp; Chronik bleiben bei der Grundform.">${esc(sepSkForm.icon||'🦋')} ${esc(sepSkForm.name)} (Getrennt)</span>`:'';

  const addFormHtml=!allCompact?`<section class="card !py-2.5 !px-3 space-y-2">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-sm sm:text-base font-extrabold cursor-help" data-tip="Live synchron mit der Steigerungschronik.\nErstelle Sektionen, passe Fensterbreiten am rechten Rand oder über das Einstellungsmenü an und wechsle pro Fenster zwischen Kompakt/Ansicht und Bearbeitung.">Fertigkeiten</h2>${sepSkBadgeHtml}
        <span class="text-xs t-mut">Aktuelle Kosten: <strong id="skSummaryHdr" class="text-acc tabular">${P.skSp} SP${P.skMsp?` + ${P.skMsp} MsP`:''}</strong></span>
      </div>
    </div>
    <form id="formAddSkill2" class="subcard p-2.5 grid grid-cols-2 lg:flex lg:flex-wrap items-center gap-2">
      <input id="skName2" type="text" placeholder="Fertigkeit (z.B. Schießen)" class="inp col-span-2 lg:flex-1 lg:min-w-[160px] w-full"/>
      <select id="skAttr2" class="inp col-span-1 lg:w-auto w-full font-bold">${skAttrOpts('PR')}</select>
      <select id="skCat2" class="inp col-span-1 lg:w-auto w-full font-semibold">${skCatOpts('fundamental')}</select>
      <select id="skRank2" class="inp col-span-1 lg:w-auto w-full font-semibold">${SK_RANKS.map(r=>`<option value="${r.r}" ${r.r===1?'selected':''}>${r.n} (+${r.b})</option>`).join('')}</select>
      <input id="skBonOvr2" type="text" inputmode="numeric" placeholder="Bonus-Ovr." data-tip="Optional: Eigener Bonus außerhalb der festen Grade +10/+15/+20/+30 (z.B. +25 oder +5)" class="inp col-span-1 lg:w-28 w-full text-center font-bold tabular"/>
      ${hasSec?`<select id="skSec2" class="inp col-span-1 lg:w-auto lg:max-w-[160px] w-full font-semibold"><option value="">Ohne Sektion</option>${S.skillSections.map(s=>`<option value="${s.id}">${esc(s.name||'Sektion')}</option>`).join('')}</select>`:''}
      <button type="submit" class="btn btn-ok ${hasSec?'col-span-1':'col-span-2'} lg:w-auto w-full py-2 lg:py-1.5 inline-flex items-center justify-center gap-1">${icon('plus','w-3.5 h-3.5')}<span>Eintragen</span></button>
    </form>
  </section>`:'';

  const renderSkillWidget=(item)=>{
    const compact=item.mode==='view';
    if(item.id==='sk_all'){
      return `<section class="card space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <h3 class="text-sm sm:text-base font-extrabold inline-flex items-center gap-1.5">${icon('target','w-4 h-4 text-acc')}<span>Fertigkeiten</span></h3>
            <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular">${S.skills.length}</span>
          </div>
          ${renderWidgetCtrlGroup('skills','sk_all')}
        </div>
        ${S.skills.length?renderSkTable(S.skills,compact):`<div class="py-6 text-center text-xs t-mut">Noch keine Fertigkeiten eingetragen (Standardgrad: Novize +10).</div>`}
      </section>`;
    }
    if(item.id.startsWith('sk_sec:')){
      const secId=item.id.slice(7);
      const sec=S.skillSections.find(s=>s.id===secId);
      if(!sec) return '';
      return renderSkSection(sec,0,1,0,compact);
    }
    if(item.id==='sk_unsec'){
      if(!unsecSkills.length){
        return compact?'':`<div data-sk-sec="" class="hidden md:block subcard border-dashed text-center py-3 text-xs t-mut">Hierher ziehen, um eine Fertigkeit aus einer Sektion herauszulösen</div>`;
      }
      return `<section data-sk-sec="" class="card space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-1.5 border-b bdr-line pb-2">
          <div class="flex items-center gap-2 min-w-0">
            <h3 class="text-sm font-extrabold t-mut">Fertigkeiten ohne Sektion</h3>
            <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular">${unsecSkills.length}</span>
          </div>
          ${renderWidgetCtrlGroup('skills','sk_unsec',{compactLabel:true})}
        </div>
        ${renderSkTable(unsecSkills,compact)}
      </section>`;
    }
    return '';
  };

  return `${renderTabWidgetBar('skills',{label:'Fertigkeiten',extraLeftHtml:`<span class="text-xs t-mut hidden md:inline"><strong id="skSummaryHdrBar" class="text-acc tabular">${P.skSp} SP${P.skMsp?` + ${P.skMsp} MsP`:''}</strong></span>`,extraRightHtml:topActionsHtml})}
  ${addFormHtml}
  ${renderWidgetGrid('skills',visibleItems,renderSkillWidget)}`;
}

export function upsertSkill(name,linkedAttr,cat,rank,src,bonusOvr='',secId=''){
  const clean=String(name||'').trim(); if(!clean){toast('Bitte Fertigkeitsnamen eingeben.');return;}
  const r=Math.max(0,Math.min(4,toInt(rank,1))), c=SK_CATS[cat]?cat:'fundamental', ak=ATTRS.some(a=>a.k===linkedAttr)?linkedAttr:'PR', auto=calcAutoSkCost(c,r);
  const bOvr=String(bonusOvr??'').trim()!==''?String(toInt(bonusOvr,0)):'';
  const sId=secId&&S.skillSections.some(s=>s.id===secId)?secId:'';
  const ex=S.skills.find(s=>s.name.trim().toLowerCase()===clean.toLowerCase());
  if(ex){ex.name=clean;ex.category=c;ex.rank=r;if(linkedAttr)ex.linkedAttr=ak;if(bOvr!=='')ex.bonusOvr=bOvr;if(sId)ex.sectionId=sId;if(!ex.manualCost){ex.customSp=auto.sp;ex.customMsp=auto.msp;}logChron(`Fertigkeit aktualisiert (${src}): "${clean}" → ${SK_RANKS[r].n} (${ex.linkedAttr}).`);}
  else{S.skills.push({id:uid(),name:clean,color:'',bgColor:'',linkedAttr:ak,category:c,rank:r,bonusOvr:bOvr,sectionId:sId,manualCost:false,customSp:auto.sp,customMsp:auto.msp,notes:''});logChron(`Fertigkeit erworben (${src}): "${clean}" [${ak}] (${SK_RANKS[r].n}).`);}
  syncDiceFromSheet(); hooks.renderAll?.(); toast(`"${clean}" gespeichert`);
}


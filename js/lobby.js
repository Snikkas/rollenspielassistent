import {
  $, esc, isHex, sortAlpha, stripHtml, toRtfHtml
} from './utils.js';
import {
  openCtxMenu, closeCtxMenu, getCampaigns, getActiveCampaigns, getArchivedCampaigns, setActiveCampaign, isUserInCampaign, isGlobalGM, isCampaignMainGM, canManageCampaign, getGmManageableCampaigns, canToggleEnemyStatus, isEnemySheet, getEnemyMeta, canManageEnemySheet, canViewEnemySheet, isEnemyDiceVisibleInCampaign, getAccessibleCampaigns, getCreatableCampaigns, getUserAvatar, renderUserNamePill, getActiveLiveCampaignId, save, load, S, UI, CLOUD, getCharOwner, getCharCampaignId, canManageChar
} from './state.js';
import { isCharLobbyVisible } from './account.js';
import {
  renderLobbyLiveDiceHtml, getCampaignSharedPages, extractPublicPages, updateCloudCharacterMeta, toggleEnemyActiveStatus, toggleEnemyCampaignAssignment, toggleEnemyDiceVisibility, toggleEnemyArchived, cloneEnemyToCampaign, getEnemyFoldersForScope, moveEnemyToFolder
} from './cloud.js';
import {
  renderRtfToolbarHtml
} from './notes.js';
import {
  getEnemyInitiativeCount
} from './initiative.js';

export function setLobbyCharCampaign(cid,newCampId){
  const cleanCampId=String(newCampId||'default').trim()||'default';
  const owner=getCharOwner(cid), isMyChar=Boolean(owner&&CLOUD.currentUser&&owner.toLowerCase()===CLOUD.currentUser.toLowerCase());
  if(!CLOUD.isAdmin&&!isMyChar&&!canManageCampaign(getCharCampaignId(cid))) return;
  const camps=CLOUD.isAdmin?getActiveCampaigns():getCreatableCampaigns(CLOUD.currentUser);
  const targetCamp=camps.find(c=>c.id===cleanCampId)||camps[0]||{id:'default',name:'Ohne Kampagne / Allgemein'};
  const effCampId=targetCamp.id;
  if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
  CLOUD.registry.charCampaigns[cid]=effCampId;
  const ch=CLOUD.list.find(x=>x.id===cid);
  if(ch) ch.campaignId=effCampId;
  if(S.charId===cid){S.campaignId=effCampId;save(false);}
  const charName=ch?.name||(S.charId===cid?S.profile.name:'')||'Charakter';
  updateCloudCharacterMeta(cid,d=>{d.campaignId=effCampId;if(d._summary)d._summary.campaignId=effCampId;},`🗺️ „${charName}“ in „${targetCamp.name}“ verschoben!`);
}
export function setLobbyCharOwner(cid,newOwnRaw){
  if(!CLOUD.isAdmin) return;
  const newOwn=String(newOwnRaw||'').trim();
  if(newOwn) CLOUD.registry.claims[cid]=newOwn;
  else CLOUD.registry.claims[cid]='';
  const ch=CLOUD.list.find(x=>x.id===cid);
  if(ch) ch.owner=newOwn;
  if(S.charId===cid) S.owner=newOwn;
  updateCloudCharacterMeta(cid,d=>{d.owner=newOwn;if(d._summary)d._summary.owner=newOwn;},newOwn?`👑 Besitzer auf „${newOwn}“ geändert`:'👑 Charakter auf „Frei“ gesetzt');
}
export function openLobbyCharCampPicker(anchorEl,cid){
  const ch=CLOUD.list.find(x=>x.id===cid);
  const charName=ch?.name||'Charakter';
  const curCampId=getCharCampaignId(cid);
  const camps=CLOUD.isAdmin?getActiveCampaigns():getCreatableCampaigns(CLOUD.currentUser);
  const items=[
    {type:'label',label:`Kampagne für „${charName}“`},
    ...camps.map(c=>({
      icon:c.id==='default'?'🌐':'📁',
      label:c.id==='default'?(c.name||'Ohne Kampagne / Allgemein'):(c.name||'Kampagne'),
      active:curCampId===c.id,
      onClick:()=>{if(curCampId!==c.id) setLobbyCharCampaign(cid,c.id);}
    }))
  ];
  openCtxMenu({key:`lobby-char-camp:${cid}`,title:'Kampagne wechseln',anchorEl,align:'right',minWidth:235,items});
}
export function openLobbyCharOwnerPicker(anchorEl,cid){
  if(!CLOUD.isAdmin) return;
  const ch=CLOUD.list.find(x=>x.id===cid);
  const charName=ch?.name||'Charakter';
  const curOwner=getCharOwner(cid);
  const regUsers=Object.keys(CLOUD.registry.users||{}).sort((a,b)=>a.localeCompare(b,'de'));
  const allCampaigns=getCampaigns();
  const knownUsers=sortAlpha([
    ...regUsers,
    ...Object.values(CLOUD.registry.claims||{}),
    ...allCampaigns.flatMap(c=>c.allowedUsers||[]),
    ...(CLOUD.currentUser?[CLOUD.currentUser]:[]),
    ...(curOwner?[curOwner]:[])
  ]);
  const items=[
    {type:'label',label:`Besitzer für „${charName}“`},
    {icon:'⚪',label:'Frei (Unbeansprucht)',active:!curOwner,onClick:()=>{if(curOwner) setLobbyCharOwner(cid,'');}},
    ...(knownUsers.length?[{sep:true}]:[]),
    ...knownUsers.map(u=>({
      icon:'👤',
      label:u,
      active:curOwner===u,
      onClick:()=>{if(curOwner!==u) setLobbyCharOwner(cid,u);}
    }))
  ];
  openCtxMenu({key:`lobby-char-owner:${cid}`,title:'Besitzer wechseln',anchorEl,align:'right',minWidth:235,items});
}
export function openLobbyCharMenu(anchorEl,cid,forceOpen=false){
  const ch=CLOUD.list.find(x=>x.id===cid);
  if(!ch) return;
  const dispName=String(ch.name||'').trim()||'Unbenannter Held';
  const owner=getCharOwner(cid);
  const isMyClaim=Boolean(owner&&CLOUD.currentUser&&owner.toLowerCase()===CLOUD.currentUser.toLowerCase());
  const charCampId=getCharCampaignId(cid);
  const isCampGM=charCampId!=='default'&&canManageCampaign(charCampId);
  const canManageThisChar=CLOUD.isAdmin||isMyClaim||isCampGM;
  const canEditThisChar=canManageThisChar||!owner;
  const allCamps=getCampaigns();
  const curCampObj=allCamps.find(c=>c.id===charCampId);
  const curCampName=curCampObj?(curCampObj.id==='default'?'Allgemein':curCampObj.name):'Allgemein';
  const isDelAsk=CLOUD.confirmDelCloudId===cid;
  const items=[];
  items.push({type:'label',label:'Ansicht & Teilen'});
  if(canEditThisChar){
    items.push({icon:'👁️',label:'Im Ansichtsmodus öffnen',sub:'Schreibgeschützte Vorschau (Mittelklick = neuer Tab)',action:'cloud-view-char',href:`?char=${encodeURIComponent(cid)}&view=1`,dataset:{id:cid}});
  }
  items.push({icon:'🔗',label:'Direktlink kopieren',sub:`?char=${cid}`,action:'copy-char-link',dataset:{id:cid}});
  if(CLOUD.currentUser&&!owner){
    items.push({sep:true});
    items.push({icon:'🙋‍♂️',label:'Charakter beanspruchen',sub:`Account „${CLOUD.currentUser}“ zuordnen`,action:'claim-char',dataset:{id:cid}});
  }else if(isMyClaim&&!CLOUD.isAdmin){
    items.push({sep:true});
    items.push({icon:'🔓',label:'Besitz freigeben',sub:'Zuordnung zu deinem Account aufheben',action:'unclaim-char',dataset:{id:cid}});
  }
  if(canManageThisChar){
    items.push({sep:true});
    items.push({type:'label',label:'Verwaltung'});
    items.push({icon:'📋',label:'Kopie erstellen',sub:'Eigenständige Kopie unter Allgemein anlegen',action:'dup-char-sheet',dataset:{id:cid}});
    items.push({
      icon:'🗺️',
      label:'Kampagne wechseln',
      badge:curCampName,
      keepOpen:true,
      onClick:()=>{openLobbyCharCampPicker(anchorEl,cid);}
    });
    if(CLOUD.isAdmin){
      items.push({
        icon:'👑',
        label:'Besitzer wechseln',
        badge:owner||'Frei',
        keepOpen:true,
        onClick:()=>{openLobbyCharOwnerPicker(anchorEl,cid);}
      });
    }
    if(isCampGM||(CLOUD.isAdmin&&charCampId!=='default')){
      items.push({icon:'🚪',label:'Aus Kampagne werfen',sub:'Zurück in „Ohne Kampagne / Allgemein“',danger:true,action:'kick-char-camp',dataset:{id:cid}});
    }
    items.push({sep:true});
    if(isDelAsk){
      items.push({
        icon:'⚠️',
        label:'Wirklich löschen? (2/2)',
        sub:`„${dispName}“ in den Admin-Papierkorb verschieben`,
        danger:true,
        action:'cloud-del-yes',
        dataset:{id:cid}
      });
      items.push({
        icon:'↩️',
        label:'Löschen abbrechen',
        keepOpen:true,
        onClick:()=>{CLOUD.confirmDelCloudId=null;openLobbyCharMenu(anchorEl,cid,true);}
      });
    }else{
      items.push({
        icon:'🗑️',
        label:'In Papierkorb verschieben',
        sub:'Admin kann wiederherstellen oder endgültig löschen',
        danger:true,
        keepOpen:true,
        onClick:()=>{CLOUD.confirmDelCloudId=cid;openLobbyCharMenu(anchorEl,cid,true);}
      });
    }
  }
  openCtxMenu({
    key:`lobby-char-menu:${cid}`,
    title:dispName,
    anchorEl,
    align:'right',
    minWidth:245,
    forceOpen,
    items,
    onClose:()=>{if(CLOUD.confirmDelCloudId===cid) CLOUD.confirmDelCloudId=null;}
  });
}

function resolveFreshAnchor(anchorEl, selector){
  if(anchorEl&&anchorEl.isConnected) return anchorEl;
  return selector?document.querySelector(selector):null;
}

export function openEnemyCampaignPicker(anchorEl,cid,forceOpen=false){
  if(!canToggleEnemyStatus()) return;
  const ch=CLOUD.list.find(x=>x&&x.id===cid);
  const dispName=String(ch?.name||(S.charId===cid?S.profile?.name:'')||'').trim()||'NPC-Vorlage';
  const meta=getEnemyMeta(cid);
  const gmCamps=getGmManageableCampaigns();
  const sel=`[data-action="open-enemy-camp-picker"][data-id="${CSS.escape?CSS.escape(cid):cid}"]`;
  const items=[
    {type:'label',label:`NPC-Status für „${dispName}“`},
    {
      icon:meta.isEnemy?'🎭':'📋',
      label:meta.isEnemy?'Als aktiver NPC (klicken → Vorlage)':'Nur Vorlage (klicken → als NPC aktivieren)',
      sub:meta.isEnemy?'Nur für Spielleiter & Admin sichtbar':'Normale Vorlage – noch keinem Würfelassistenten zugeordnet',
      active:Boolean(meta.isEnemy),
      badge:meta.isEnemy?'AN':'AUS',
      keepOpen:true,
      onClick:async()=>{
        const prefCamp=(CLOUD.activeCampaignId&&CLOUD.activeCampaignId!=='default'&&canManageCampaign(CLOUD.activeCampaignId))?CLOUD.activeCampaignId:'';
        await toggleEnemyActiveStatus(cid,prefCamp);
        openEnemyCampaignPicker(resolveFreshAnchor(anchorEl,sel),cid,true);
      }
    },
    {sep:true},
    {type:'label',label:'Kampagnen ankreuzen (Mehrfachauswahl)'}
  ];
  if(!gmCamps.length){
    items.push({icon:'ℹ️',label:'Keine SL-Kampagnen verfügbar',sub:'Du bist aktuell keiner Kampagne als Spielleiter zugewiesen.',disabled:true});
  }else{
    gmCamps.forEach(c=>{
      const checked=meta.campaignIds.includes(c.id);
      const vis=Boolean(checked&&meta.isEnemy&&!meta.archived&&meta.diceVisibleByCamp?.[c.id]);
      items.push({
        icon:checked?'☑️':'⬜',
        label:c.name||'Kampagne',
        sub:checked?(vis?'👁️ Im Würfelassistenten sichtbar':'🙈 Zugeordnet (im Würfelassistenten verborgen)'):'Ankreuzen, um als NPC zuzuordnen',
        badge:checked?(vis?'👁️ AN':'🙈 AUS'):'',
        active:checked,
        keepOpen:true,
        onClick:async()=>{
          await toggleEnemyCampaignAssignment(cid,c.id);
          openEnemyCampaignPicker(resolveFreshAnchor(anchorEl,sel),cid,true);
        }
      });
    });
  }
  items.push({sep:true});
  items.push({icon:'✓',label:'Fertig',onClick:()=>closeCtxMenu()});
  openCtxMenu({
    key:`enemy-camp-picker:${cid}`,
    title:`Kampagnen: ${dispName}`,
    anchorEl,
    align:'right',
    minWidth:275,
    showClose:true,
    forceOpen,
    items
  });
}

export function openGmTemplateAddPicker(anchorEl,campId,forceOpen=false){
  const cid=String(campId||'').trim();
  if(!cid||cid==='default'||!canManageCampaign(cid)) return;
  const camp=getCampaigns().find(c=>c.id===cid);
  const campName=camp?.name||'Kampagne';
  const sel=`[data-action="open-gm-template-add-picker"][data-camp="${CSS.escape?CSS.escape(cid):cid}"]`;
  const allSheets=(CLOUD.list||[])
    .filter(ch=>ch&&isEnemySheet(ch.id)&&canViewEnemySheet(ch.id))
    .sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
  const items=[
    {type:'label',label:`NPCs & Vorlagen für „${campName}“ ankreuzen`}
  ];
  if(!allSheets.length){
    items.push({icon:'ℹ️',label:'Noch keine NPCs oder Vorlagen vorhanden',sub:'Erstelle zuerst unten in der NPC-Sammlung oder über „+ Neuer NPC“ einen Eintrag.',disabled:true});
  }else{
    allSheets.forEach(ch=>{
      const m=getEnemyMeta(ch.id);
      const checked=Boolean(m.isEnemy&&m.campaignIds.includes(cid));
      const owner=getCharOwner(ch.id);
      const subParts=[];
      if(m.category) subParts.push(m.category);
      if(owner) subParts.push(`von ${owner}`);
      if(m.archived) subParts.push('📦 wegsortiert');
      else if(m.isEnemy) subParts.push('🎭 NPC');
      else subParts.push('📋 Vorlage');
      items.push({
        icon:checked?'☑️':'⬜',
        label:String(ch.name||'').trim()||'Unbenannter NPC',
        sub:subParts.join(' • '),
        badge:checked?(m.diceVisibleByCamp?.[cid]?'👁️':'✓'):'',
        active:checked,
        keepOpen:true,
        onClick:async()=>{
          await toggleEnemyCampaignAssignment(ch.id,cid);
          openGmTemplateAddPicker(resolveFreshAnchor(anchorEl,sel),cid,true);
        }
      });
    });
  }
  items.push({sep:true});
  items.push({icon:'✓',label:'Fertig',onClick:()=>closeCtxMenu()});
  openCtxMenu({
    key:`gm-tpl-add-picker:${cid}`,
    title:`NPC-Sammlung → ${campName}`,
    anchorEl,
    align:'right',
    minWidth:285,
    showClose:true,
    forceOpen,
    items
  });
}

export function openEnemyFolderPicker(anchorEl, cid, scopeCampId='__templates__', forceOpen=false){
  const sc=String(scopeCampId||'__templates__').trim()||'__templates__';
  const ch=CLOUD.list.find(x=>x&&x.id===cid);
  if(!ch) return;
  const meta=getEnemyMeta(cid);
  const curFid=String(meta.folderByCamp?.[sc]||'').trim();
  const folders=getEnemyFoldersForScope(sc);
  const items=[
    {type:'label',label:sc==='__templates__'?'Ordner in der NPC-Sammlung':'NPC-Ordner dieser Kampagne'},
    {
      icon:'🏠',
      label:'Hauptebene (Ohne Ordner)',
      active:!curFid,
      badge:!curFid?'✓':'',
      onClick:()=>{moveEnemyToFolder(cid,sc,'');}
    },
    ...(folders.length?[{sep:true},...folders.map(f=>({
      icon:'📁',
      label:f.name,
      active:curFid===f.id,
      badge:curFid===f.id?'✓':'',
      onClick:()=>{moveEnemyToFolder(cid,sc,f.id);}
    }))]:[{type:'label',label:'Noch keine Ordner erstellt'}]),
    {sep:true},
    {
      icon:'➕',
      label:'Neuen Ordner erstellen & verschieben',
      onClick:()=>{
        if(!CLOUD.enemyFolderCreateOpen) CLOUD.enemyFolderCreateOpen={};
        CLOUD.enemyFolderCreateOpen[sc]=cid;
        if(sc==='__templates__') CLOUD.templatesOpen=true;
        else CLOUD.gmEnemiesOpen=true;
        const main=document.getElementById('mainMount');
        if(main&&UI.inLobby){
          const inp=document.querySelector(`[data-enemy-folder-new-inp="${sc}"]`);
          if(!inp){
            // trigger full lobby render via action hook
            document.dispatchEvent(new CustomEvent('scherbensturm:rerender-lobby'));
          }
        }
      }
    }
  ];
  openCtxMenu({
    key:`enemy-folder-picker:${cid}:${sc}`,
    title:`📁 Verschieben: ${ch.name||'NPC'}`,
    anchorEl,
    align:'right',
    minWidth:240,
    forceOpen,
    items
  });
}

export function openLobbyEnemyMenu(anchorEl,cid,contextCampId='',forceOpen=false){
  const ch=CLOUD.list.find(x=>x&&x.id===cid);
  if(!ch) return;
  const dispName=String(ch.name||'').trim()||'Unbenannter NPC';
  const meta=getEnemyMeta(cid);
  const canManage=canManageEnemySheet(cid);
  const canToggle=canToggleEnemyStatus();
  const isDelAsk=CLOUD.confirmDelCloudId===cid;
  const effCamp=(contextCampId&&contextCampId!=='default'&&canManageCampaign(contextCampId))
    ?contextCampId
    :((CLOUD.activeCampaignId&&CLOUD.activeCampaignId!=='default'&&canManageCampaign(CLOUD.activeCampaignId))?CLOUD.activeCampaignId:'');
  const effCampName=effCamp?(getCampaigns().find(c=>c.id===effCamp)?.name||'Kampagne'):'';
  const folderScope=contextCampId?contextCampId:'__templates__';
  const curFolderId=String(meta.folderByCamp?.[folderScope]||'').trim();
  const curFolderObj=curFolderId?getEnemyFoldersForScope(folderScope).find(f=>f.id===curFolderId):null;
  const items=[];
  items.push({type:'label',label:meta.isEnemy?'NPC-Aktionen':'Vorlagen-Aktionen'});
  if(canManage){
    items.push({icon:'✏️',label:'Bogen bearbeiten',sub:'Mittelklick = neuer Tab',action:'cloud-edit-char',href:`?char=${encodeURIComponent(cid)}`,dataset:{id:cid}});
  }
  items.push({icon:'👁️',label:'Im Ansichtsmodus öffnen',sub:'Schreibgeschützte Vorschau (Mittelklick = neuer Tab)',action:'cloud-view-char',href:`?char=${encodeURIComponent(cid)}&view=1`,dataset:{id:cid}});
  items.push({icon:'🔗',label:'Direktlink kopieren',sub:`?char=${cid}`,action:'copy-char-link',dataset:{id:cid}});
  if(canToggle){
    items.push({sep:true});
    items.push({type:'label',label:'Spielleiter-Steuerung'});
    items.push({
      icon:meta.isEnemy?'🎭':'📋',
      label:meta.isEnemy?'Zurück zu Vorlage setzen':'Als NPC aktivieren',
      badge:meta.isEnemy?'NPC':'VORLAGE',
      active:Boolean(meta.isEnemy),
      onClick:()=>{toggleEnemyActiveStatus(cid,effCamp);}
    });
    items.push({
      icon:'🗺️',
      label:'Kampagnen auswählen (Checkboxen)',
      badge:`${meta.campaignIds.length}`,
      keepOpen:true,
      onClick:()=>{openEnemyCampaignPicker(anchorEl,cid,true);}
    });
    items.push({
      icon:'📁',
      label:'In Ordner verschieben',
      sub:curFolderObj?`Aktuell: ${curFolderObj.name}`:'Aktuell: Hauptebene',
      badge:curFolderObj?'📁':'',
      keepOpen:true,
      onClick:()=>{openEnemyFolderPicker(anchorEl,cid,folderScope,true);}
    });
    if(effCamp&&meta.isEnemy&&meta.campaignIds.includes(effCamp)&&!meta.archived){
      const isVis=isEnemyDiceVisibleInCampaign(cid,effCamp);
      items.push({
        icon:isVis?'🙈':'👁️',
        label:isVis?`In „${effCampName}“ verbergen`:`In „${effCampName}“ im Würfelassistent zeigen`,
        active:isVis,
        onClick:()=>{toggleEnemyDiceVisibility(cid,effCamp);}
      });
    }
    if(effCamp){
      const iniCnt=getEnemyInitiativeCount(effCamp,cid);
      items.push({
        icon:'⚡',
        label:'In Initiative aufnehmen',
        sub:`Fügt Instanz in die Initiative von „${effCampName}“ ein`,
        badge:iniCnt>0?`${iniCnt}×`:'',
        action:'ini-add-enemy',
        dataset:{id:cid,camp:effCamp}
      });
      items.push({
        icon:'🙈',
        label:'Verborgen in Initiative (Hinterhalt)',
        sub:'Nur für die Spielleitung sichtbar in der Reihenfolge',
        action:'ini-add-enemy-hidden',
        dataset:{id:cid,camp:effCamp}
      });
      items.push({
        icon:'🧬',
        label:`Als Instanz für „${effCampName}“ klonen`,
        sub:'Legt z. B. „… #1“ als eigenständigen NPC an',
        onClick:()=>{cloneEnemyToCampaign(cid,effCamp);}
      });
    }
  }
  if(canManage){
    items.push({sep:true});
    items.push({type:'label',label:'Verwaltung'});
    items.push({
      icon:'🏷️',
      label:'Kategorie ändern',
      sub:meta.category?`Aktuell: ${meta.category}`:'Noch keine Kategorie gesetzt',
      action:'edit-enemy-category',
      dataset:{id:cid}
    });
    items.push({
      icon:'📋',
      label:'Als neue Vorlage kopieren',
      sub:'Eigenständige Kopie in der NPC-Sammlung anlegen',
      onClick:()=>{cloneEnemyToCampaign(cid,'');}
    });
    items.push({
      icon:meta.archived?'↩️':'📦',
      label:meta.archived?'Aus Archiv wiederherstellen':'Wegsortieren (Archivieren)',
      sub:meta.archived?'Wieder aktiv anzeigen':'Räumt den NPC aus der aktiven Liste & verbirgt ihn',
      onClick:()=>{toggleEnemyArchived(cid);}
    });
    items.push({sep:true});
    if(isDelAsk){
      items.push({
        icon:'⚠️',
        label:'Wirklich löschen? (2/2)',
        sub:`„${dispName}“ in den Admin-Papierkorb verschieben`,
        danger:true,
        action:'cloud-del-yes',
        dataset:{id:cid}
      });
      items.push({
        icon:'↩️',
        label:'Löschen abbrechen',
        keepOpen:true,
        onClick:()=>{CLOUD.confirmDelCloudId=null;openLobbyEnemyMenu(anchorEl,cid,contextCampId,true);}
      });
    }else{
      items.push({
        icon:'🗑️',
        label:'In Papierkorb verschieben',
        sub:'Admin kann wiederherstellen oder endgültig löschen',
        danger:true,
        keepOpen:true,
        onClick:()=>{CLOUD.confirmDelCloudId=cid;openLobbyEnemyMenu(anchorEl,cid,contextCampId,true);}
      });
    }
  }
  openCtxMenu({
    key:`lobby-enemy-menu:${cid}`,
    title:dispName,
    anchorEl,
    align:'right',
    minWidth:260,
    forceOpen,
    items,
    onClose:()=>{if(CLOUD.confirmDelCloudId===cid) CLOUD.confirmDelCloudId=null;}
  });
}
function renderInlineTemplateCreateFormHtml(activeCampId, isGmContext=false){
  const targetCampId=isGmContext?activeCampId:String(CLOUD.newTemplateAsEnemyCampId||'').trim();
  const targetCamp=targetCampId?getCampaigns().find(c=>c.id===targetCampId):null;
  const asEnemy=Boolean(targetCamp&&targetCamp.id!=='default'&&canManageCampaign(targetCamp.id));
  const title=asEnemy
    ?`🎭 Neuen NPC für „${esc(targetCamp.name)}“ erstellen`
    :`📚 Neue NPC-Vorlage für „${esc(CLOUD.currentUser||'Admin')}“ anlegen`;
  const borderCls=asEnemy?'border-rose-500/60 bg-rose-500/10':'border-purple-500/55 bg-purple-500/10';
  const hdrCls=asEnemy?'text-rose-300':'text-purple-300';
  return `<div class="subcard border-2 ${borderCls} p-3.5 sm:p-4 space-y-3 min-w-0 max-w-full">
    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
      <h4 class="text-sm sm:text-base font-black ${hdrCls} break-words min-w-0">${title}</h4>
      <button type="button" data-action="create-template-cancel" aria-label="Abbrechen" class="btn py-1 px-2.5 text-xs shrink-0">✕</button>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
      <div class="lg:col-span-4 min-w-0">
        <label class="block text-xs font-extrabold ${hdrCls} mb-1">Name</label>
        <input id="inpNewTplName" type="text" value="${esc(CLOUD.newTemplateName||'')}" placeholder="${asEnemy?'z.B. Stadtwache / Schattenwolf':'z.B. Händler / Goblin-Späher'}" class="inp w-full py-2 px-3 text-sm font-bold"/>
      </div>
      <div class="lg:col-span-3 min-w-0">
        <label class="block text-xs font-bold t-mut mb-1">Volk / Typ <span class="opacity-65">(opt.)</span></label>
        <input id="inpNewTplAncestry" type="text" value="${esc(CLOUD.newTemplateAncestry||'')}" placeholder="z.B. Mensch / Bestie" class="inp w-full py-2 px-3 text-sm font-semibold"/>
      </div>
      <div class="lg:col-span-3 min-w-0">
        <label class="block text-xs font-bold t-mut mb-1">Rolle / Konzept <span class="opacity-65">(opt.)</span></label>
        <input id="inpNewTplConcept" type="text" value="${esc(CLOUD.newTemplateConcept||'')}" placeholder="z.B. Questgeber / Fernkämpfer" class="inp w-full py-2 px-3 text-sm font-semibold"/>
      </div>
      <div class="lg:col-span-2 min-w-0">
        <label class="block text-xs font-bold t-mut mb-1">Kategorie <span class="opacity-65">(opt.)</span></label>
        <input id="inpNewTplCategory" type="text" value="${esc(CLOUD.newTemplateCategory||'')}" placeholder="Verbündeter / Boss" class="inp w-full py-2 px-3 text-sm font-semibold"/>
      </div>
    </div>
    <div class="p-2.5 rounded-xl bg-black/25 border border-white/10 text-xs t-mut leading-relaxed">
      ${asEnemy
        ?`🔒 Wird direkt als <strong>NPC</strong> für „${esc(targetCamp.name)}“ angelegt – <strong>nur für Spielleitung &amp; Admin sichtbar</strong> und zunächst im Würfelassistenten <strong>verborgen</strong>, bis du den Toggle aktivierst.`
        :`💡 Wird als <strong>NPC-Vorlage</strong> in der Sammlung gespeichert (erscheint nicht in der normalen Helden-Galerie). Spielleiter können Vorlagen jederzeit als NPC aktivieren und beliebigen Kampagnen zuordnen.`}
    </div>
    <div class="flex flex-wrap items-center justify-end gap-2 pt-0.5">
      <button type="button" data-action="create-template-cancel" class="btn py-2 px-3.5 text-xs">Abbrechen</button>
      <button type="button" data-action="create-template-confirm" class="btn ${asEnemy?'bg-rose-600 text-white border-rose-500 hover:brightness-110':'btn-ok'} py-2 px-4 text-xs sm:text-sm font-black">${asEnemy?'🎭 NPC erstellen &amp; Bogen öffnen':'📋 Vorlage erstellen &amp; Bogen öffnen'}</button>
    </div>
  </div>`;
}

function renderEnemyFolderBarHtml(scopeCampId, items, canManageFolders){
  const sc=String(scopeCampId||'__templates__').trim()||'__templates__';
  const folders=getEnemyFoldersForScope(sc);
  const activeFolder=String(CLOUD.gmEnemyFolderByCamp?.[sc]||'');
  const folderIdSet=new Set(folders.map(f=>f.id));
  const effActive=(activeFolder==='__root__'||folderIdSet.has(activeFolder))?activeFolder:'';
  const createTarget=CLOUD.enemyFolderCreateOpen?.[sc];
  const renameId=String(CLOUD.enemyFolderRenameId||'');
  const delAskId=String(CLOUD.enemyFolderDelAskId||'');
  const countIn=(fid)=>items.filter(ch=>{
    const cur=String(getEnemyMeta(ch.id).folderByCamp?.[sc]||'').trim();
    if(fid==='__root__') return !cur||!folderIdSet.has(cur);
    return cur===fid;
  }).length;
  if(!canManageFolders&&!folders.length) return '';
  return `<div class="p-2 rounded-xl border border-white/10 bg-black/20 space-y-2 min-w-0">
    <div class="flex flex-wrap items-center gap-1.5 min-w-0 text-xs">
      <button type="button" data-action="select-enemy-folder" data-scope="${esc(sc)}" data-fid="" class="btn py-1 px-2 text-[11px] font-extrabold ${effActive===''?'btn-pri':'opacity-85 hover:opacity-100'}">📋 Alle <span class="opacity-75 tabular">(${items.length})</span></button>
      <button type="button" data-action="select-enemy-folder" data-scope="${esc(sc)}" data-fid="__root__" data-enemy-folder-drop="" data-drop-scope="${esc(sc)}" data-tip="NPCs ohne Ordner (NPC-Karte hierher ziehen, um ihn aus einem Ordner zu entfernen)" class="btn py-1 px-2 text-[11px] font-bold transition-all ${effActive==='__root__'?'btn-pri':'opacity-85 hover:opacity-100'}">🏠 Ohne Ordner <span class="opacity-75 tabular">(${countIn('__root__')})</span></button>
      ${folders.map(f=>{
        const isAct=effActive===f.id;
        const cnt=countIn(f.id);
        if(canManageFolders&&renameId===f.id){
          return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border border-amber-400/60 bg-amber-500/15">
            <input data-enemy-folder-rename-inp="${esc(f.id)}" type="text" value="${esc(f.name)}" class="inp !py-0.5 !px-1.5 text-xs font-bold w-28 sm:w-36"/>
            <button type="button" data-action="save-enemy-folder-rename" data-fid="${esc(f.id)}" class="btn btn-ok !py-0.5 !px-1.5 text-[10px] font-black">✓</button>
            <button type="button" data-action="cancel-enemy-folder-edit" class="btn !py-0.5 !px-1.5 text-[10px]">✕</button>
          </span>`;
        }
        return `<span data-enemy-folder-drop="${esc(f.id)}" data-drop-scope="${esc(sc)}" data-tip="Klicken zum Filtern · NPC-Karte hierher ziehen zum Verschieben" class="inline-flex items-center rounded-lg border transition-all ${isAct?'border-amber-400/75 bg-amber-500/20 text-amber-100 shadow-sm':'bdr-line bg-black/25'}">
          <button type="button" data-action="select-enemy-folder" data-scope="${esc(sc)}" data-fid="${esc(f.id)}" class="px-2 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"><span>📁</span><span class="truncate max-w-[140px]">${esc(f.name)}</span><span class="opacity-75 tabular">(${cnt})</span></button>
          ${canManageFolders?(delAskId===f.id
            ?`<button type="button" data-action="confirm-del-enemy-folder" data-fid="${esc(f.id)}" class="px-1.5 py-0.5 mr-0.5 rounded bg-rose-600 text-white text-[10px] font-black cursor-pointer">Löschen?</button><button type="button" data-action="cancel-enemy-folder-edit" class="px-1 py-0.5 text-[10px] t-mut cursor-pointer">✕</button>`
            :`<button type="button" data-action="ask-rename-enemy-folder" data-fid="${esc(f.id)}" data-tip="Ordner umbenennen" class="px-1 py-0.5 text-[10px] opacity-65 hover:opacity-100 cursor-pointer">✏️</button><button type="button" data-action="ask-del-enemy-folder" data-fid="${esc(f.id)}" data-tip="Ordner löschen (enthaltene NPCs bleiben auf der Hauptebene)" class="px-1 py-0.5 mr-0.5 text-[10px] opacity-65 hover:text-rose-400 hover:opacity-100 cursor-pointer">✕</button>`):''}
        </span>`;
      }).join('')}
      ${canManageFolders?`<button type="button" data-action="open-create-enemy-folder" data-scope="${esc(sc)}" data-tip="Neuen Ordner für NPCs erstellen" class="btn py-1 px-2 text-[11px] font-bold border-emerald-400/45 bg-emerald-500/12 text-emerald-200">+ 📁 Ordner</button>`:''}
    </div>
    ${canManageFolders&&createTarget!==undefined&&createTarget!==false?`<div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
      <input data-enemy-folder-new-inp="${esc(sc)}" type="text" placeholder="Neuer Ordnername (z. B. Verbündete, Stadt-Wachen, Bosskämpfe)…" class="inp flex-1 min-w-[180px] py-1 px-2 text-xs font-bold"/>
      <button type="button" data-action="create-enemy-folder-confirm" data-scope="${esc(sc)}" data-move-cid="${esc(typeof createTarget==='string'?createTarget:'')}" class="btn btn-ok py-1 px-2.5 text-xs font-black">✓ Erstellen${typeof createTarget==='string'&&createTarget?' &amp; verschieben':''}</button>
      <button type="button" data-action="cancel-enemy-folder-edit" data-scope="${esc(sc)}" class="btn py-1 px-2 text-xs">Abbrechen</button>
    </div>`:''}
    ${canManageFolders&&folders.length?`<div class="text-[10px] t-mut">💡 Ziehe NPC-Karten per <strong>Drag &amp; Drop</strong> auf einen Ordner (oder nutze das <strong>⋮</strong>-Menü → „📁 In Ordner verschieben“).</div>`:''}
  </div>`;
}

export function renderGmEnemiesListInnerHtml(activeCamp){
  const campId=activeCamp?.id||'';
  if(!campId||campId==='default'||!canManageCampaign(activeCamp)) return '';
  const myId=CLOUD.viewingRemote?'':S.charId;
  const allCamps=getCampaigns();
  const campMap=new Map(allCamps.map(c=>[c.id,c.name||'Kampagne']));
  const campEnemies=(CLOUD.list||[])
    .filter(ch=>{
      if(!ch||!isEnemySheet(ch.id)) return false;
      const m=getEnemyMeta(ch.id);
      return Boolean(m.isEnemy&&m.campaignIds.includes(campId));
    })
    .sort((a,b)=>{
      const va=isEnemyDiceVisibleInCampaign(a.id,campId)?1:0;
      const vb=isEnemyDiceVisibleInCampaign(b.id,campId)?1:0;
      if(va!==vb) return vb-va;
      return String(a.name||'').localeCompare(String(b.name||''),'de');
    });
  const tab=CLOUD.gmEnemyTab==='archived'?'archived':'active';
  const q=String(CLOUD.gmEnemySearch||'').trim().toLowerCase();
  const tabEnemies=campEnemies.filter(ch=>{
    const m=getEnemyMeta(ch.id);
    return tab==='archived'?m.archived:!m.archived;
  });
  const folders=getEnemyFoldersForScope(campId);
  const folderMap=new Map(folders.map(f=>[f.id,f]));
  const rawSelFolder=String(CLOUD.gmEnemyFolderByCamp?.[campId]||'');
  const selFolder=(rawSelFolder==='__root__'||folderMap.has(rawSelFolder))?rawSelFolder:'';
  const filtered=tabEnemies.filter(ch=>{
    const m=getEnemyMeta(ch.id);
    if(selFolder==='__root__'){
      const curF=String(m.folderByCamp?.[campId]||'').trim();
      if(curF&&folderMap.has(curF)) return false;
    }else if(selFolder){
      if(String(m.folderByCamp?.[campId]||'').trim()!==selFolder) return false;
    }
    if(!q) return true;
    const hay=[ch.name,ch.ancestry,ch.concept,m.category,getCharOwner(ch.id)].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });
  const folderBarHtml=renderEnemyFolderBarHtml(campId, tabEnemies, true);
  if(!filtered.length){
    return `${folderBarHtml}<div class="subcard border-dashed py-6 px-4 text-center text-xs t-mut space-y-2 mt-2.5">
      <div>${q
        ?`Keine NPCs passend zu „${esc(CLOUD.gmEnemySearch)}“ gefunden.`
        :(selFolder
          ?'In diesem Ordner liegen aktuell keine NPCs. Ziehe NPC-Karten hierher oder nutze das ⋮-Menü.'
          :(tab==='archived'
            ?'In dieser Kampagne sind aktuell keine NPCs wegsortiert.'
            :'Noch keine aktiven NPCs dieser Kampagne zugeordnet. Erstelle oben einen neuen NPC oder ordne vorhandene Einträge aus der NPC-Sammlung per Checkbox zu.'))}</div>
    </div>`;
  }
  return `${folderBarHtml}<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 min-w-0 mt-2.5">
    ${filtered.map(ch=>{
      const m=getEnemyMeta(ch.id);
      const isVis=isEnemyDiceVisibleInCampaign(ch.id,campId);
      const isOpenSheet=Boolean(UI.sheetLoaded&&ch.id===myId);
      const canManage=canManageEnemySheet(ch.id);
      const owner=getCharOwner(ch.id);
      const otherCampCount=Math.max(0,m.campaignIds.length-1);
      const curFolderObj=folderMap.get(String(m.folderByCamp?.[campId]||'').trim())||null;
      const cardBorder=isVis
        ?'border-emerald-400/75 bg-emerald-500/10 shadow-md'
        :(m.archived?'border-slate-500/40 bg-black/25 opacity-85':'border-rose-400/35 bg-black/20');
      return `<div draggable="true" data-drag-enemy="${esc(ch.id)}" data-drag-enemy-scope="${esc(campId)}" class="card p-3 sm:p-4 flex flex-col justify-between gap-3 min-w-0 max-w-full ${cardBorder}">
        <div class="flex items-start gap-2.5 sm:gap-3 min-w-0">
          <div class="w-12 h-12 rounded-xl overflow-hidden border-2 ${isVis?'border-emerald-400':'border-rose-400/60'} bg-black/35 shrink-0 flex items-center justify-center shadow">
            ${ch.avatar?`<img src="${esc(ch.avatar)}" class="w-full h-full object-cover" alt=""/>`:`<span class="text-lg leading-none">🎭</span>`}
          </div>
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              <span data-tip="Ziehen zum Verschieben in einen Ordner" class="text-[11px] t-mut cursor-grab select-none shrink-0">⠿</span>
              <span class="text-sm sm:text-base font-black break-words line-clamp-2 min-w-0">${esc(ch.name||'Unbenannter NPC')}</span>
            </div>
            <div class="text-[11px] t-mut truncate">${esc(ch.ancestry||'NPC')}${ch.concept?` • ${esc(ch.concept)}`:''}</div>
            <div class="flex flex-wrap items-center gap-1 pt-0.5 min-w-0">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-rose-500/20 text-rose-200 border border-rose-400/40 tabular shrink-0">St. ${ch.level||1}</span>
              ${canManage
                ?`<button type="button" data-action="edit-enemy-category" data-id="${esc(ch.id)}" data-tip="Kategorie bearbeiten" class="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-purple-500/20 hover:bg-purple-500/35 text-purple-200 border border-purple-400/40 truncate max-w-[130px] cursor-pointer">${m.category?`🏷️ ${esc(m.category)}`:'+ 🏷️ Kat.'}</button>`
                :(m.category?`<span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-purple-500/20 text-purple-200 border border-purple-400/40 truncate max-w-[120px]">${esc(m.category)}</span>`:'')}
              ${curFolderObj&&!selFolder?`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-200 border border-amber-400/40 truncate max-w-[115px]">📁 ${esc(curFolderObj.name)}</span>`:''}
              ${otherCampCount>0?`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-200 border border-sky-400/40 shrink-0" data-tip="Auch zugeordnet in: ${esc(m.campaignIds.filter(id=>id!==campId).map(id=>campMap.get(id)||id).join(', '))}">+${otherCampCount} Kamp.</span>`:''}
              ${owner?`<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-black/30 t-mut truncate max-w-[110px]">👤 ${esc(owner)}</span>`:''}
              ${isOpenSheet?`<span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-emerald-500/25 text-emerald-300 border border-emerald-400/60 shrink-0">Geöffnet</span>`:''}
            </div>
          </div>
        </div>

        <div class="grid grid-cols-4 gap-1.5 text-center text-[11px] tabular">
          <div class="subcard p-1.5 border bdr-line bg-black/25 min-w-0">
            <span class="block text-[9px] font-extrabold text-rose-400">LP</span>
            <strong class="font-black">${ch.lpCurrent??8}/${ch.lpMax??8}</strong>
          </div>
          <div class="subcard p-1.5 border bdr-line bg-black/25 min-w-0">
            <span class="block text-[9px] font-extrabold text-indigo-400">mLP</span>
            <strong class="font-black">${ch.mlpCurrent??8}/${ch.mlpMax??8}</strong>
          </div>
          <div class="subcard p-1.5 border bdr-line bg-black/25 min-w-0">
            <span class="block text-[9px] font-extrabold text-yellow-300">AP</span>
            <strong class="font-black">${ch.apCurrent??3}/${ch.apMax??3}</strong>
          </div>
          <div class="subcard p-1.5 border bdr-line bg-black/25 min-w-0">
            <span class="block text-[9px] font-extrabold text-amber-400">Ini</span>
            <strong class="font-black">${(ch.ini??0)>=0?'+'+(ch.ini??0):(ch.ini??0)}</strong>
          </div>
        </div>

        ${m.archived
          ?`<button type="button" data-action="toggle-enemy-archive" data-id="${esc(ch.id)}" class="btn w-full min-h-[40px] py-2 px-3 text-xs font-black border-amber-400/50 bg-amber-500/15 text-amber-200">↩️ Aus Archiv wiederherstellen</button>`
          :`<button type="button" role="switch" aria-checked="${isVis?'true':'false'}" data-action="toggle-enemy-dice-vis" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" data-tip="${isVis?'Klicken, um diesen NPC wieder aus der Liste des Würfelassistenten zu verbergen':'Klicken, um diesen NPC im Würfelassistenten dieser Kampagne freizuschalten (Spieler-Details bleiben verborgen)'}" class="btn w-full min-h-[40px] py-2 px-3 text-xs font-black justify-between transition-all ${isVis?'!border-emerald-400 !bg-emerald-500/25 text-emerald-200 shadow-sm':'opacity-90 hover:opacity-100'}">
              <span class="truncate">${isVis?'👁️ Im Würfelassistent sichtbar':'🙈 Im Würfelassistent verborgen'}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${isVis?'bg-emerald-500 text-slate-950':'bg-black/35 t-mut'}">${isVis?'AN':'AUS'}</span>
            </button>`}

        <div class="flex items-center gap-1.5 pt-2 border-t bdr-line min-w-0">
          <a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" data-tip="NPC-Bogen öffnen und bearbeiten (Mittelklick / Rechtsklick = neuer Tab)" class="btn btn-pri min-h-[38px] py-1.5 px-2.5 text-xs font-black flex-1 min-w-0"><span class="truncate">✏️ Öffnen</span></a>
          ${!m.archived?(()=>{const iniCnt=getEnemyInitiativeCount(campId,ch.id);return `<button type="button" data-action="ini-add-enemy" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" data-tip="${iniCnt>0?`Bereits ${iniCnt}× in der Initiative – erneut klicken für weitere Instanz`:'Diesen NPC direkt in die Initiative dieser Kampagne aufnehmen'}" class="btn min-h-[38px] py-1.5 px-2.5 text-xs font-black shrink-0 tabular ${iniCnt>0?'border-amber-400/70 bg-amber-500/20 text-amber-200':'border-amber-400/45 bg-amber-500/10 text-amber-200'}">⚡${iniCnt>0?` ${iniCnt}×`:' Ini'}</button>`;})():''}
          <button type="button" data-action="open-enemy-camp-picker" data-id="${esc(ch.id)}" aria-haspopup="menu" data-tip="Kampagnen-Zuordnung per Checkbox ändern" class="btn min-h-[38px] py-1.5 px-2 text-xs font-extrabold shrink-0">🗺️ <span class="tabular">${m.campaignIds.length}</span></button>
          <button type="button" data-action="clone-enemy-camp" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" data-tip="Klon für diese Kampagne anlegen (z. B. #1, #2)" class="btn min-h-[38px] py-1.5 px-2 text-xs font-extrabold shrink-0" aria-label="NPC für Kampagne klonen">🧬</button>
          <button type="button" data-action="open-lobby-enemy-menu" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" aria-haspopup="menu" aria-label="Weitere Aktionen für ${esc(ch.name||'NPC')}" data-tip="Weitere Aktionen (Ordner, Kategorie, In Ini, Klonen, Wegsortieren, Löschen)" class="btn min-h-[38px] min-w-[38px] py-1.5 px-2 text-base font-black shrink-0">⋮</button>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

export function renderGmEnemiesPanelHtml(activeCamp){
  const campId=activeCamp?.id||'';
  if(!campId||campId==='default'||!canManageCampaign(activeCamp)) return '';
  const campEnemies=(CLOUD.list||[]).filter(ch=>{
    if(!ch||!isEnemySheet(ch.id)) return false;
    const m=getEnemyMeta(ch.id);
    return Boolean(m.isEnemy&&m.campaignIds.includes(campId));
  });
  const activeCnt=campEnemies.filter(ch=>!getEnemyMeta(ch.id).archived).length;
  const archCnt=campEnemies.filter(ch=>getEnemyMeta(ch.id).archived).length;
  const diceVisCnt=campEnemies.filter(ch=>isEnemyDiceVisibleInCampaign(ch.id,campId)).length;
  const tab=CLOUD.gmEnemyTab==='archived'?'archived':'active';
  const showInlineCreate=Boolean(CLOUD.newTemplateOpen&&CLOUD.newTemplateAsEnemyCampId===campId);
  return `<div class="subcard p-2.5 sm:p-4 space-y-3 border-2 border-rose-500/45 bg-rose-500/10 min-w-0 max-w-full">
    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0 ${CLOUD.gmEnemiesOpen||showInlineCreate?'border-b bdr-line pb-2.5':''}">
      <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 max-w-full">
        <a href="?lobby=1&amp;camp=${encodeURIComponent(campId)}&amp;gmenemies=1" data-action="toggle-gm-enemies-open" aria-expanded="${CLOUD.gmEnemiesOpen?'true':'false'}" aria-label="${CLOUD.gmEnemiesOpen?'NPCs einklappen':'NPCs ausklappen'}" data-tip="${CLOUD.gmEnemiesOpen?'NPCs einklappen':'NPCs ausklappen'} (Mittelklick = neuer Tab)" class="btn w-8 h-8 p-0 text-xs font-black shrink-0 border-rose-400/50 text-rose-200">${CLOUD.gmEnemiesOpen?'▾':'▸'}</a>
        <h3 class="text-xs sm:text-sm font-black text-rose-300 uppercase tracking-wider break-words min-w-0">🎭 NPCs</h3>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-black/30 text-rose-200 border border-rose-400/40 inline-flex items-center gap-1 max-w-full min-w-0"><span class="shrink-0">🔒</span><span class="truncate">Nur SL · ${esc(activeCamp.name||'Kampagne')}</span></span>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-black tabular shrink-0 ${diceVisCnt>0?'bg-emerald-500/25 text-emerald-300 border border-emerald-400/60':'bg-black/25 t-mut border bdr-line'}">👁️ ${diceVisCnt} im Würfel</span>
        <span class="pill cursor-default text-[10px] py-0.5 px-2 tabular shrink-0">🎭 ${activeCnt} aktiv${archCnt?` · 📦 ${archCnt}`:''}</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
        <a href="?lobby=1&amp;camp=${encodeURIComponent(campId)}&amp;newtpl=1&amp;tplcamp=${encodeURIComponent(campId)}" data-action="open-new-template" data-camp="${esc(campId)}" data-tip="Neuen NPC direkt für diese Kampagne erstellen (Mittelklick / Rechtsklick = neuer Tab)" class="btn bg-rose-600/85 hover:bg-rose-600 text-white border-rose-400/60 py-1 px-2.5 text-xs font-extrabold shrink-0">+ Neuer NPC</a>
        <button type="button" data-action="open-gm-template-add-picker" data-camp="${esc(campId)}" aria-haspopup="menu" data-tip="Vorhandene NPCs oder Vorlagen aus der Sammlung per Checkbox dieser Kampagne zuordnen" class="btn py-1 px-2.5 text-xs font-extrabold border-purple-400/50 bg-purple-500/15 text-purple-200 shrink-0">📚 <span class="hidden sm:inline">Aus </span>Sammlung</button>
        ${activeCnt>0?`<button type="button" data-action="ini-add-visible-enemies" data-camp="${esc(campId)}" data-tip="${diceVisCnt>0?`Alle ${diceVisCnt} im Würfelassistent sichtbaren NPCs dieser Kampagne in die Initiative laden`:`Alle ${activeCnt} aktiven NPCs dieser Kampagne in die Initiative laden`}" class="btn py-1 px-2.5 text-xs font-extrabold border-amber-400/55 bg-amber-500/15 text-amber-200 shrink-0">⚡ <span class="hidden sm:inline">${diceVisCnt>0?'Sichtbare':'NPCs'} </span>→ Ini</button>`:''}
        ${diceVisCnt>0?`<button type="button" data-action="hide-all-camp-enemies-dice" data-camp="${esc(campId)}" data-tip="Alle NPCs dieser Kampagne sofort wieder aus dem Würfelassistenten ausblenden" class="btn py-1 px-2.5 text-xs font-extrabold border-amber-400/50 bg-amber-500/15 text-amber-200 shrink-0">🙈 Alle ausblenden</button>`:''}
        <a href="?lobby=1&amp;camp=${encodeURIComponent(campId)}&amp;gmenemies=1" data-action="toggle-gm-enemies-open" class="btn py-1 px-2 text-xs shrink-0">${CLOUD.gmEnemiesOpen?'▴':'▾'}<span class="hidden sm:inline"> ${CLOUD.gmEnemiesOpen?'Einklappen':'Öffnen'}</span></a>
      </div>
    </div>
    ${showInlineCreate?renderInlineTemplateCreateFormHtml(campId,true):''}
    ${CLOUD.gmEnemiesOpen?`
      <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div class="inline-flex rounded-xl p-0.5 bg-black/25 border bdr-line text-xs shrink-0">
          <button type="button" data-action="set-gm-enemy-tab" data-tab="active" class="px-2.5 py-1 rounded-lg font-extrabold transition-all ${tab==='active'?'bg-rose-500/30 text-rose-200 shadow-sm':'t-mut hover:text-white'}">🎭 Aktiv (${activeCnt})</button>
          <button type="button" data-action="set-gm-enemy-tab" data-tab="archived" class="px-2.5 py-1 rounded-lg font-extrabold transition-all ${tab==='archived'?'bg-amber-500/30 text-amber-200 shadow-sm':'t-mut hover:text-white'}">📦 Wegsortiert (${archCnt})</button>
        </div>
        <div class="flex-1 min-w-[160px] max-w-xs">
          <input type="search" data-gm-enemy-search="1" value="${esc(CLOUD.gmEnemySearch||'')}" placeholder="NPCs filtern..." class="inp w-full py-1 px-2.5 text-xs font-semibold"/>
        </div>
      </div>
      <div class="text-[11px] t-mut leading-relaxed">
        💡 Nur NPCs mit aktivem <strong class="text-emerald-300">👁️ AN</strong>-Toggle erscheinen in der Auswahl des Würfelassistenten dieser Kampagne. Für Spieler bleiben Attribute, Waffen, Fertigkeiten &amp; Rüstung verborgen.
      </div>
      <div data-gm-enemies-grid="1" class="min-w-0">${renderGmEnemiesListInnerHtml(activeCamp)}</div>
    `:''}
  </div>`;
}

export function renderTemplatesGridInnerHtml(activeCamp){
  const isGmOrAdmin=canToggleEnemyStatus();
  const curUserLow=String(CLOUD.currentUser||'').trim().toLowerCase();
  const myId=CLOUD.viewingRemote?'':S.charId;
  const allCamps=getCampaigns();
  const campMap=new Map(allCamps.map(c=>[c.id,c.name||'Kampagne']));
  const activeCampId=activeCamp?.id||'default';
  const canCloneToActiveCamp=Boolean(isGmOrAdmin&&activeCampId!=='default'&&canManageCampaign(activeCampId));
  const activeCampName=activeCamp?.name||'Kampagne';
  const allVisible=(CLOUD.list||[])
    .filter(ch=>ch&&isEnemySheet(ch.id)&&canViewEnemySheet(ch.id))
    .sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
  const flt=isGmOrAdmin?(CLOUD.templateFilter||'all'):'all';
  const q=String(CLOUD.templateSearch||'').trim().toLowerCase();
  const baseFiltered=allVisible.filter(ch=>{
    const m=getEnemyMeta(ch.id);
    const ownLow=getCharOwner(ch.id).toLowerCase();
    if(isGmOrAdmin){
      if(flt==='templates'&&(m.isEnemy||m.archived)) return false;
      if(flt==='enemies'&&(!m.isEnemy||m.archived)) return false;
      if(flt==='mine'&&(!curUserLow||ownLow!==curUserLow)) return false;
      if(flt==='archived'&&!m.archived) return false;
      if(flt==='all'&&m.archived) return false;
    }
    return true;
  });
  const tplScope='__templates__';
  const folders=getEnemyFoldersForScope(tplScope);
  const folderMap=new Map(folders.map(f=>[f.id,f]));
  const rawSelFolder=String(CLOUD.gmEnemyFolderByCamp?.[tplScope]||'');
  const selFolder=(rawSelFolder==='__root__'||folderMap.has(rawSelFolder))?rawSelFolder:'';
  const filtered=baseFiltered.filter(ch=>{
    const m=getEnemyMeta(ch.id);
    if(selFolder==='__root__'){
      const curF=String(m.folderByCamp?.[tplScope]||'').trim();
      if(curF&&folderMap.has(curF)) return false;
    }else if(selFolder){
      if(String(m.folderByCamp?.[tplScope]||'').trim()!==selFolder) return false;
    }
    if(!q) return true;
    const hay=[ch.name,ch.ancestry,ch.concept,m.category,getCharOwner(ch.id)].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });
  const folderBarHtml=renderEnemyFolderBarHtml(tplScope, baseFiltered, isGmOrAdmin);
  if(!filtered.length){
    return `${folderBarHtml}<div class="subcard border-dashed py-8 px-4 text-center text-xs t-mut space-y-2 mt-2.5">
      <div>${q
        ?`Keine NPCs oder Vorlagen passend zu „${esc(CLOUD.templateSearch)}“ gefunden.`
        :(selFolder
          ?'In diesem Ordner liegen aktuell keine NPCs/Vorlagen. Ziehe Karten hierher oder nutze das ⋮-Menü.'
          :(isGmOrAdmin
            ?(flt==='archived'?'Keine wegsortierten NPCs/Vorlagen vorhanden.':'In diesem Filter liegen aktuell keine NPCs oder Vorlagen.')
            :'Du hast noch keine eigenen NPC-Vorlagen angelegt. Klicke oben auf „+ Neue Vorlage“, um eine zu bauen!'))}</div>
    </div>`;
  }
  return `${folderBarHtml}<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 min-w-0 mt-2.5">
    ${filtered.map(ch=>{
      const m=getEnemyMeta(ch.id);
      const owner=getCharOwner(ch.id);
      const isMine=Boolean(owner&&curUserLow&&owner.toLowerCase()===curUserLow);
      const isOpenSheet=Boolean(UI.sheetLoaded&&ch.id===myId);
      const canManage=canManageEnemySheet(ch.id);
      const assignedCamps=m.campaignIds.map(id=>({id,name:campMap.get(id)||id,vis:isEnemyDiceVisibleInCampaign(ch.id,id)}));
      const curFolderObj=folderMap.get(String(m.folderByCamp?.[tplScope]||'').trim())||null;
      const cardCls=m.isEnemy
        ?(m.archived?'border-slate-500/45 bg-black/25 opacity-85':'border-rose-400/45 bg-rose-500/5')
        :'border-purple-400/35 bg-purple-500/5';
      return `<div ${isGmOrAdmin?`draggable="true" data-drag-enemy="${esc(ch.id)}" data-drag-enemy-scope="${tplScope}"`:''} class="card p-3.5 sm:p-4 flex flex-col justify-between gap-3 min-w-0 max-w-full ${cardCls}">
        <div class="flex items-start gap-3 min-w-0">
          <div class="w-12 h-12 rounded-xl overflow-hidden border-2 ${m.isEnemy?'border-rose-400/70':'border-purple-400/60'} bg-black/35 shrink-0 flex items-center justify-center shadow">
            ${ch.avatar?`<img src="${esc(ch.avatar)}" class="w-full h-full object-cover" alt=""/>`:`<span class="text-lg leading-none">${m.isEnemy?'🎭':'📋'}</span>`}
          </div>
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              ${isGmOrAdmin?`<span data-tip="Ziehen zum Verschieben in einen Ordner" class="text-[11px] t-mut cursor-grab select-none shrink-0">⠿</span>`:''}
              <span class="text-sm sm:text-base font-black break-words line-clamp-2 min-w-0">${esc(ch.name||'Unbenannter NPC')}</span>
            </div>
            <div class="text-[11px] t-mut truncate">${esc(ch.ancestry||'Volk')} • ${esc(ch.concept||'Konzept')}</div>
            <div class="flex flex-wrap items-center gap-1 pt-0.5 min-w-0">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-black ${m.isEnemy?'bg-rose-500/25 text-rose-200 border border-rose-400/50':'bg-purple-500/20 text-purple-200 border border-purple-400/40'} shrink-0">${m.isEnemy?'🎭 NPC':'📋 Vorlage'}</span>
              <span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-acc-soft text-acc border bdr-acc tabular shrink-0">St. ${ch.level||1}</span>
              ${canManage
                ?`<button type="button" data-action="edit-enemy-category" data-id="${esc(ch.id)}" data-tip="Kategorie bearbeiten" class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-black/30 hover:bg-amber-500/20 text-amber-200 border border-amber-400/35 truncate max-w-[130px] cursor-pointer">${m.category?`🏷️ ${esc(m.category)}`:'+ 🏷️ Kat.'}</button>`
                :(m.category?`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-black/30 text-amber-200 border border-amber-400/30 truncate max-w-[110px]">${esc(m.category)}</span>`:'')}
              ${curFolderObj&&!selFolder?`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-200 border border-amber-400/40 truncate max-w-[115px]">📁 ${esc(curFolderObj.name)}</span>`:''}
              ${m.archived?`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-500/30 text-slate-300 border border-slate-400/40 shrink-0">📦 Archiv</span>`:''}
              ${owner?renderUserNamePill(owner,{cls:`px-1.5 py-0.5 rounded text-[10px] font-black max-w-full ${isMine?'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50':'bg-indigo-500/20 text-indigo-300 border border-indigo-400/40'}`}):''}
              ${isOpenSheet?`<span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-emerald-500/25 text-emerald-300 border border-emerald-400/60 shrink-0">Geöffnet</span>`:''}
            </div>
          </div>
        </div>

        <div class="grid grid-cols-4 gap-1.5 text-center text-[11px] tabular">
          <div class="subcard p-1.5 border bdr-line bg-black/25 min-w-0"><span class="block text-[9px] font-extrabold text-rose-400">LP</span><strong class="font-black">${ch.lpCurrent??8}/${ch.lpMax??8}</strong></div>
          <div class="subcard p-1.5 border bdr-line bg-black/25 min-w-0"><span class="block text-[9px] font-extrabold text-indigo-400">mLP</span><strong class="font-black">${ch.mlpCurrent??8}/${ch.mlpMax??8}</strong></div>
          <div class="subcard p-1.5 border bdr-line bg-black/25 min-w-0"><span class="block text-[9px] font-extrabold text-yellow-300">AP</span><strong class="font-black">${ch.apCurrent??3}/${ch.apMax??3}</strong></div>
          <div class="subcard p-1.5 border bdr-line bg-black/25 min-w-0"><span class="block text-[9px] font-extrabold text-amber-400">Ini</span><strong class="font-black">${(ch.ini??0)>=0?'+'+(ch.ini??0):(ch.ini??0)}</strong></div>
        </div>

        ${isGmOrAdmin?`
          <div class="space-y-1.5 min-w-0">
            <div class="grid grid-cols-2 gap-1.5 min-w-0">
              <button type="button" role="switch" aria-checked="${m.isEnemy?'true':'false'}" data-action="toggle-enemy-active" data-id="${esc(ch.id)}" data-tip="${m.isEnemy?'Als NPC aktiv – klicken, um wieder als normale Vorlage zu markieren':'Als NPC aktivieren, um diesen Eintrag Kampagnen zuzuordnen'}" class="btn min-h-[40px] py-1.5 px-2.5 text-xs font-black justify-between min-w-0 ${m.isEnemy?'!border-rose-400 !bg-rose-500/25 text-rose-200':'opacity-90'}">
                <span class="truncate">${m.isEnemy?'🎭 NPC':'📋 Vorlage'}</span>
                <span class="px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${m.isEnemy?'bg-rose-500 text-white':'bg-black/35 t-mut'}">${m.isEnemy?'AN':'AUS'}</span>
              </button>
              <button type="button" data-action="open-enemy-camp-picker" data-id="${esc(ch.id)}" aria-haspopup="menu" data-tip="Kampagnen per Mehrfachauswahl (Checkboxen) zuordnen" class="btn min-h-[40px] py-1.5 px-2.5 text-xs font-extrabold min-w-0 ${assignedCamps.length?'border-sky-400/55 bg-sky-500/15 text-sky-200':''}">
                <span class="truncate">🗺️ Kampagnen (${assignedCamps.length})</span>
              </button>
            </div>
            ${assignedCamps.length?`<div class="flex flex-wrap items-center gap-1 min-w-0">
              ${assignedCamps.map(c=>`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold border max-w-full truncate ${c.vis?'bg-emerald-500/20 text-emerald-200 border-emerald-400/50':'bg-black/30 t-mut bdr-line'}" data-tip="${esc(c.name)}: ${c.vis?'Im Würfelassistent sichtbar':'Im Würfelassistent verborgen'}">${c.vis?'👁️':'📁'} ${esc(c.name)}</span>`).join('')}
            </div>`:''}
          </div>
        `:''}

        <div class="flex items-center gap-1.5 pt-2 border-t bdr-line min-w-0">
          ${canManage
            ?`<a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" data-tip="NPC- / Vorlagenbogen öffnen (Mittelklick / Rechtsklick = neuer Tab)" class="btn btn-pri min-h-[38px] py-1.5 px-2.5 text-xs font-black flex-1 min-w-0"><span class="truncate">✏️ Bogen öffnen</span></a>`
            :`<a href="?char=${encodeURIComponent(ch.id)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(ch.id)}" data-tip="NPC-Vorlage im Ansichtsmodus öffnen (Mittelklick / Rechtsklick = neuer Tab)" class="btn bdr-acc bg-acc-soft text-acc min-h-[38px] py-1.5 px-2.5 text-xs font-black flex-1 min-w-0"><span class="truncate">👁️ Ansehen</span></a>`}
          ${canCloneToActiveCamp?`<button type="button" data-action="clone-enemy-camp" data-id="${esc(ch.id)}" data-camp="${esc(activeCampId)}" data-tip="Als eigenständigen NPC in „${esc(activeCampName)}“ klonen" class="btn min-h-[38px] py-1.5 px-2.5 text-xs font-extrabold border-rose-400/45 bg-rose-500/15 text-rose-200 shrink-0">⚡ <span class="hidden sm:inline">Klonen</span></button>`:''}
          <button type="button" data-action="open-lobby-enemy-menu" data-id="${esc(ch.id)}" data-camp="" aria-haspopup="menu" aria-label="Weitere Aktionen für ${esc(ch.name||'NPC')}" class="btn min-h-[38px] min-w-[38px] py-1.5 px-2 text-base font-black shrink-0">⋮</button>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

export function renderLobbyTemplatesSectionHtml(activeCamp){
  if(!CLOUD.currentUser&&!CLOUD.isAdmin) return '';
  const isGmOrAdmin=canToggleEnemyStatus();
  if(!isGmOrAdmin) return '';
  const allVisible=(CLOUD.list||[]).filter(ch=>ch&&isEnemySheet(ch.id)&&canViewEnemySheet(ch.id));
  const tplCnt=allVisible.filter(ch=>!getEnemyMeta(ch.id).isEnemy&&!getEnemyMeta(ch.id).archived).length;
  const enCnt=allVisible.filter(ch=>getEnemyMeta(ch.id).isEnemy&&!getEnemyMeta(ch.id).archived).length;
  const archCnt=allVisible.filter(ch=>getEnemyMeta(ch.id).archived).length;
  const curUserLow=String(CLOUD.currentUser||'').trim().toLowerCase();
  const mineCnt=curUserLow?allVisible.filter(ch=>getCharOwner(ch.id).toLowerCase()===curUserLow).length:0;
  const activeCampId=activeCamp?.id||'default';
  const showInlineCreate=Boolean(CLOUD.newTemplateOpen&&(!CLOUD.newTemplateAsEnemyCampId||CLOUD.newTemplateAsEnemyCampId!==activeCampId||!canManageCampaign(activeCamp)));
  const flt=CLOUD.templateFilter||'all';
  return `<section class="card p-3 sm:p-6 space-y-4 min-w-0 max-w-full">
    <div class="flex flex-wrap items-center justify-between gap-2.5 min-w-0 ${CLOUD.templatesOpen||showInlineCreate?'border-b bdr-line pb-2.5':''}">
      <div class="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
        <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;templates=1" data-action="toggle-lobby-templates-open" aria-expanded="${CLOUD.templatesOpen?'true':'false'}" aria-label="${CLOUD.templatesOpen?'NPC-Sammlung einklappen':'NPC-Sammlung ausklappen'}" data-tip="${CLOUD.templatesOpen?'NPC-Sammlung einklappen':'NPC-Sammlung ausklappen'} (Mittelklick = neuer Tab)" class="btn w-8 h-8 p-0 text-xs font-black shrink-0">${CLOUD.templatesOpen?'▾':'▸'}</a>
        <h2 class="text-sm sm:text-lg font-black break-words min-w-0">${isGmOrAdmin?'📚 NPC-Sammlung (Alle Kampagnen)':'📚 Meine NPC-Sammlung'}</h2>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-black/30 text-purple-200 border border-purple-400/40 inline-flex items-center gap-1 shrink-0"><span>🔒</span><span>Nur SL</span></span>
        <span class="pill cursor-default text-[10px] py-0.5 px-2 tabular shrink-0">${allVisible.length} ${allVisible.length===1?'Eintrag':'Einträge'}</span>
        ${isGmOrAdmin&&enCnt?`<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-200 border border-rose-400/45 tabular shrink-0">🎭 ${enCnt} aktiv</span>`:''}
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;newtpl=1" data-action="open-new-template" data-camp="" data-tip="Neue NPC-Vorlage in der Sammlung anlegen (Mittelklick / Rechtsklick = neuer Tab)" class="btn btn-ok py-1.5 px-3 text-xs font-black">+ Neue Vorlage</a>
        <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;templates=1" data-action="toggle-lobby-templates-open" class="btn py-1.5 px-2.5 text-xs shrink-0">${CLOUD.templatesOpen?'▴':'▾'}<span class="hidden sm:inline"> ${CLOUD.templatesOpen?'Einklappen':'Öffnen'}</span></a>
      </div>
    </div>
    ${showInlineCreate?renderInlineTemplateCreateFormHtml('',false):''}
    ${CLOUD.templatesOpen?`
      <div class="space-y-3 min-w-0">
        <div class="text-xs t-mut leading-relaxed">
          ${isGmOrAdmin
            ?'💡 Erstelle hier NPC-Vorlagen (Verbündete, Händler, Gegner usw.) oder aktiviere Einträge als <strong class="text-rose-300">🎭 NPC</strong> und ordne sie per Checkbox-Menü beliebig vielen deiner Kampagnen zu. Im Kampagnen-Panel oben steuerst du dann pro NPC die Sichtbarkeit im Würfelassistenten.'
            :'💡 Hier kannst du eigene NPC-Vorlagen bauen, ohne Kampagnen zu überfluten. Spielleiter können Vorlagen später als NPC aktivieren und ihren Kampagnen zuordnen – fremde Einträge bleiben dabei verborgen.'}
        </div>
        ${isGmOrAdmin||allVisible.length>=4?`
          <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
            ${isGmOrAdmin?`<div class="flex flex-wrap items-center gap-1 text-xs min-w-0">
              ${[
                ['all',`Alle (${tplCnt+enCnt})`],
                ['templates',`📋 Vorlagen (${tplCnt})`],
                ['enemies',`🎭 NPCs (${enCnt})`],
                ...(curUserLow?[['mine',`👤 Meine (${mineCnt})`]]:[]),
                ['archived',`📦 Archiv (${archCnt})`]
              ].map(([k,lbl])=>`<button type="button" data-action="set-template-filter" data-filter="${k}" class="btn py-1 px-2.5 text-[11px] font-extrabold ${flt===k?'btn-pri':'opacity-85 hover:opacity-100'}">${lbl}</button>`).join('')}
            </div>`:'<div></div>'}
            <div class="flex-1 min-w-[160px] max-w-xs">
              <input type="search" data-template-search="1" value="${esc(CLOUD.templateSearch||'')}" placeholder="NPCs & Vorlagen suchen..." class="inp w-full py-1 px-2.5 text-xs font-semibold"/>
            </div>
          </div>
        `:''}
        <div data-templates-grid="1" class="min-w-0">${renderTemplatesGridInnerHtml(activeCamp)}</div>
      </div>
    `:''}
  </section>`;
}

export function tplLobbyScreen(){
  const myId=CLOUD.viewingRemote?'':S.charId;
  const baseOrig=window.location.origin&&window.location.origin!=='null'?`${window.location.origin}${window.location.pathname}`:'';
  const lobbyUrl=baseOrig?`${baseOrig}?lobby=1`:'?lobby=1';
  const regUsers=Object.keys(CLOUD.registry.users||{}).sort((a,b)=>a.localeCompare(b,'de'));
  const allCampaigns=getCampaigns();
  const knownUsers=sortAlpha([
    ...regUsers,
    ...Object.values(CLOUD.registry.claims||{}),
    ...allCampaigns.flatMap(c=>c.allowedUsers||[]),
    ...(CLOUD.currentUser?[CLOUD.currentUser]:[])
  ]);
  const visibleCampaigns=getAccessibleCampaigns(CLOUD.currentUser);
  if(!visibleCampaigns.some(c=>c.id===CLOUD.activeCampaignId)&&visibleCampaigns.length){
    setActiveCampaign(visibleCampaigns[0].id);
  }
  const activeCamp=visibleCampaigns.find(c=>c.id===CLOUD.activeCampaignId)||visibleCampaigns[0]||allCampaigns[0]||{id:'default',name:'Ohne Kampagne / Allgemein',allowedUsers:[]};
  const activeCampId=activeCamp?activeCamp.id:'default';
  const campAllowedUsers=Array.isArray(activeCamp?.allowedUsers)?activeCamp.allowedUsers:[];
  const availCampUsers=knownUsers.filter(u=>!campAllowedUsers.some(au=>au.toLowerCase()===u.toLowerCase()));
  const campGmUsers=Array.isArray(activeCamp?.gmUsers)?activeCamp.gmUsers:[];
  const availCampGMs=knownUsers.filter(u=>!campGmUsers.some(g=>g.toLowerCase()===u.toLowerCase()));
  const heroList=CLOUD.list.filter(ch=>ch&&!isEnemySheet(ch.id));
  const campCharList=heroList.filter(ch=>getCharCampaignId(ch.id)===activeCampId&&isCharLobbyVisible(ch.id));
  const myOwned=CLOUD.currentUser?heroList.filter(ch=>getCharOwner(ch.id).toLowerCase()===CLOUD.currentUser.toLowerCase()):[];
  const myTotalCnt=myOwned.length;
  const myCharTip=myOwned.map(ch=>{const cid=getCharCampaignId(ch.id);const camp=getCampaigns().find(c=>c&&c.id===cid);const campLbl=!camp||camp.id==='default'?'Ohne Kampagne':(camp.name||'Kampagne');return `${ch.name||'Unbenannt'} — ${campLbl}${isCharLobbyVisible(ch.id)?'':', nur Startseite'}`;}).join('\n')||'Keine eigenen Charaktere';
  const myCampCnt=CLOUD.currentUser?campCharList.filter(ch=>getCharOwner(ch.id).toLowerCase()===CLOUD.currentUser.toLowerCase()).length:0;
  const visibleList=CLOUD.filterMine&&CLOUD.currentUser?campCharList.filter(ch=>getCharOwner(ch.id).toLowerCase()===CLOUD.currentUser.toLowerCase()||(UI.sheetLoaded&&ch.id===myId)):campCharList;
  const creatableCamps=getCreatableCampaigns(CLOUD.currentUser);
  const hasSpecificCamp=creatableCamps.some(c=>c.id!=='default');
  const selNewCampId=creatableCamps.some(c=>c.id===CLOUD.newCharCampId)?CLOUD.newCharCampId:(creatableCamps.some(c=>c.id===activeCampId)?activeCampId:'default');
  const canReadPublicNotes=activeCampId!=='default'&&(CLOUD.isAdmin||(CLOUD.currentUser&&(isUserInCampaign(activeCamp,CLOUD.currentUser)||isCampaignMainGM(activeCamp,CLOUD.currentUser))));
  const pubNoteCharList=[...campCharList];
  if(canReadPublicNotes&&S.charId&&!isEnemySheet(S)&&getCharCampaignId(S.charId)===activeCampId&&!pubNoteCharList.some(c=>c.id===S.charId)&&(S.profile.name||S.campaignNotes?.find(n=>n.id==='cn_public')?.content)){
    pubNoteCharList.push({id:S.charId,name:S.profile.name||'Unbenannter Held',avatar:S.profile.avatar||'',owner:S.owner||CLOUD.currentUser||'',campaignId:activeCampId,updatedAt:CLOUD.registry.publicNotes?.[S.charId]?.updatedAt||''});
  }
  const pubNotesDocEntries=canReadPublicNotes?pubNoteCharList.map(ch=>{
    const regEntry=CLOUD.registry.publicNotes?.[ch.id];
    const content=String(CLOUD.registry.publicNotes?.[ch.id]?.content??ch.publicNote??ch._summary?.publicNote??(ch.id===S.charId?S.campaignNotes.find(n=>n.id==='cn_public')?.content:'')??'');
    const owner=getCharOwner(ch.id)||regEntry?.owner||ch.owner||'';
    const charName=ch.name||regEntry?.charName||(ch.id===S.charId?S.profile.name:'')||'Unbenannter Held';
    const avatar=ch.avatar||regEntry?.avatar||(ch.id===S.charId?S.profile.avatar:'')||'';
    const updatedAt=regEntry?.updatedAt||ch.updatedAt||ch._summary?.updatedAt||'';
    const isMyChar=Boolean((owner&&CLOUD.currentUser&&owner.toLowerCase()===CLOUD.currentUser.toLowerCase())||(!CLOUD.viewingRemote&&ch.id===S.charId&&canManageChar(ch.id)));
    const canEditNote=Boolean(CLOUD.isAdmin||isMyChar||canManageCampaign(activeCampId));
    const pages=(ch.id===S.charId&&S.campaignNotes?.length)
      ?extractPublicPages(S.campaignNotes,content,updatedAt)
      :(Array.isArray(regEntry?.pages)&&regEntry.pages.length?regEntry.pages:[{id:'cn_public',title:'🌐 Öffentlich',content,updatedAt}]);
    return {id:ch.id,charName,avatar,owner,updatedAt,content,pages,hasContent:Boolean(stripHtml(content).trim())||pages.some(pg=>Boolean(stripHtml(pg?.content||'').trim())),isMyChar,canEditNote};
  }).sort((a,b)=>a.charName.localeCompare(b.charName,'de')):[];
  const campPages=canReadPublicNotes?getCampaignSharedPages(activeCampId):[];
  const allPublicPages=[];
  if(canReadPublicNotes){
    campPages.forEach(pg=>{
      allPublicPages.push({
        pageKey: 'camp::' + pg.id,
        isCampPage: true,
        isDetached: Boolean(pg.isDetached),
        charId: '_camp_',
        pageId: pg.id,
        pageTitle: pg.title || '📖 Gemeinsame Notizen',
        charName: pg.isDetached ? ('Archiv: ' + (pg.originCharName || 'Charakter')) : 'Kampagne (Alle)',
        avatar: '',
        owner: pg.isDetached ? (pg.originOwner || '') : (pg.lastEditor || ''),
        originCharName: pg.originCharName || '',
        originOwner: pg.originOwner || '',
        lastEditor: pg.lastEditor || '',
        updatedAt: pg.updatedAt || '',
        content: String(pg.content || ''),
        hasContent: Boolean(stripHtml(pg.content || '').trim()),
        isMyChar: false,
        canEditNote: true,
        canDeletePage: Boolean(pg.id !== 'camp_main')
      });
    });
    pubNotesDocEntries.forEach(entry=>{
      (entry.pages||[]).forEach(pg=>{
        allPublicPages.push({
          pageKey:`${entry.id}::${pg.id}`,
          isCampPage:false,
          isDetached:false,
          charId:entry.id,
          pageId:pg.id,
          pageTitle:pg.title||'🌐 Öffentlich',
          charName:entry.charName,
          avatar:entry.avatar,
          owner:entry.owner,
          updatedAt:pg.updatedAt||entry.updatedAt||'',
          content:String(pg.content||''),
          hasContent:Boolean(stripHtml(pg.content||'').trim()),
          isMyChar:entry.isMyChar,
          canEditNote:entry.canEditNote,
          canDeletePage:false
        });
      });
    });
  }
  const activePubPage=allPublicPages.find(p=>p.pageKey===CLOUD.activePublicPageKey)||allPublicPages.find(p=>p.hasContent)||allPublicPages[0]||null;
  if(activePubPage) CLOUD.activePublicPageKey=activePubPage.pageKey;
  const activeBookCharEntry=(!activePubPage?.isCampPage&&activePubPage?.charId)?pubNotesDocEntries.find(e=>e.id===activePubPage.charId):null;
  const myCampNoteChar=pubNotesDocEntries.find(e=>e.isMyChar)||(CLOUD.currentUser?campCharList.find(ch=>getCharOwner(ch.id).toLowerCase()===CLOUD.currentUser.toLowerCase()):null);

  return `<div class="space-y-6">
    <!-- Sektion 1: Account- & Willkommens-Zentrale -->
    <section class="card p-3.5 sm:p-6 space-y-4 relative z-20">
      ${!CLOUD.currentUser?`
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div class="lg:col-span-5 space-y-2.5">
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-acc-soft border bdr-acc text-acc text-xs font-extrabold">
            <span>🔐</span><span>Spieler-Zugang &amp; Charakter-Claims</span>
          </div>
          <h2 class="text-lg sm:text-xl font-black leading-snug">Willkommen in der Scherbensturm-Lobby!</h2>
          <p class="text-xs sm:text-sm t-mut leading-relaxed">Willkommen in der Scherbensturm-Lobby! Melde dich mit deinem Spieler-Account an oder registriere dich, um eigene Charakterbögen zu erstellen und deine freigeschalteten Kampagnen zu sehen.</p>
          <div class="flex flex-wrap items-center gap-2 pt-1">
            <a href="?sheet=1" data-action="open-local-sheet" data-tip="Öffnet den lokal gespeicherten Charakterbogen (oder einen Test-Bogen) direkt ohne Cloud-Zwang (Mittelklick / Rechtsklick = neuer Tab)" class="btn btn-ok py-1.5 px-3 text-xs font-extrabold">🛠️ Lokalen Bogen öffnen / testen</a>
            <a href="${esc(lobbyUrl)}" data-action="copy-share-link" data-url="${esc(lobbyUrl)}" data-tip="Direktlink zur zentralen Lobby kopieren (Mittelklick / Rechtsklick = neuer Tab)" class="btn bg-acc-soft bdr-acc text-acc py-1.5 px-3 text-xs">🔗 Lobby-Direktlink</a>
            <a href="?lobby=1&amp;modal=admin" data-action="open-admin-panel" data-tip="Admin-Fenster (PIN &amp; Verwaltung) öffnen (Mittelklick / Rechtsklick = neuer Tab)" class="btn py-1.5 px-3 text-xs ${CLOUD.isAdmin?'!border-amber-400 !bg-amber-500/20 text-amber-300':'opacity-85'}">👑 ${CLOUD.isAdmin?'Admin aktiv':'Spielleiter / Admin'}</a>
          </div>
        </div>
        <div class="lg:col-span-7 relative z-30">
          <form id="formLobbyAuth" class="subcard p-4 sm:p-5 space-y-3 border-indigo-500/40 bg-indigo-500/10">
            <div class="text-xs font-extrabold text-indigo-300 uppercase tracking-wider">🔑 Spieler-Login &amp; Neuregistrierung</div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label for="inpLobbyUser" class="block text-[10px] font-bold t-mut mb-1">SPIELERNAME (ACCOUNT)</label>
                <input id="inpLobbyUser" type="text" autocomplete="username" enterkeyhint="next" placeholder="Dein Spielername..." class="inp w-full py-2 px-3 text-xs sm:text-sm font-bold"/>
              </div>
              <div>
                <label for="inpLobbyPass" class="block text-[10px] font-bold t-mut mb-1">PASSWORT</label>
                <input id="inpLobbyPass" type="password" autocomplete="current-password" enterkeyhint="go" placeholder="Passwort..." class="inp w-full py-2 px-3 text-xs sm:text-sm font-bold"/>
              </div>
              <div>
                <label for="inpLobbyPass2" class="block text-[10px] font-bold t-mut mb-1">PASSWORT WIEDERHOLEN</label>
                <input id="inpLobbyPass2" type="password" autocomplete="new-password" enterkeyhint="done" placeholder="Nur bei Registrierung..." class="inp w-full py-2 px-3 text-xs sm:text-sm font-bold"/>
              </div>
            </div>
            <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button type="submit" class="btn btn-pri py-2 px-4 text-xs sm:text-sm font-black">🔑 Anmelden</button>
              <button type="button" data-action="user-register" data-tip="Neuen Spieler-Account (Name + Passwort) im Backend registrieren" class="btn btn-ok py-2 px-4 text-xs sm:text-sm font-black">✨ Neuen Account registrieren</button>
            </div>
          </form>
          <div id="lobbyAuthErr" role="alert" aria-live="assertive" data-action="dismiss-lobby-auth-err" title="Klicken zum Schließen" class="${UI.lobbyAuthError?'':'hidden '}mt-2 relative z-40 sm:absolute sm:left-0 sm:right-0 sm:top-full sm:z-50 rounded-xl border-2 border-rose-500/80 bg-rose-950/95 text-rose-100 shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer backdrop-blur-md">
            <div class="flex items-center gap-2 min-w-0 text-xs sm:text-sm font-bold leading-snug">
              <span class="text-base shrink-0" aria-hidden="true">⚠️</span>
              <span id="lobbyAuthErrMsg" class="break-words">${esc(UI.lobbyAuthError||'')}</span>
            </div>
            <button type="button" data-action="dismiss-lobby-auth-err" aria-label="Fehlermeldung schließen" class="btn py-1 px-2 text-xs font-black border-rose-400/60 bg-rose-500/20 text-rose-100 shrink-0">✕</button>
          </div>
        </div>
      </div>
      `:`
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="flex flex-wrap items-center gap-3">
          ${(()=>{const uAv=getUserAvatar(CLOUD.currentUser);return `<div role="button" tabindex="0" data-action="open-user-avatar" data-user="${esc(CLOUD.currentUser)}" data-return="" data-tip="Profilbild ändern, vergrößern oder entfernen" class="w-12 h-12 rounded-2xl border-2 border-emerald-500/60 bg-emerald-500/15 text-emerald-300 flex items-center justify-center text-xl font-black shadow-md shrink-0 overflow-hidden cursor-pointer hover:brightness-110 transition-all">${uAv?`<img src="${esc(uAv)}" class="w-full h-full object-cover" alt=""/>`:`👤`}</div>`;})()}
          <div>
            <div class="flex flex-wrap items-center gap-2">
              ${renderUserNamePill(CLOUD.currentUser,{cls:'px-2.5 py-0.5 rounded-lg text-xs sm:text-sm font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/50',tip:'Eigenes Profil öffnen (Name, Passwort, User-ID, Profilbild)'})}
              ${isGlobalGM(CLOUD.currentUser)?`<span class="px-2 py-0.5 rounded text-[10px] font-black bg-purple-500/25 text-purple-300 border border-purple-400/50">🎲 SPIELLEITER</span>`:''}
              <span class="pill cursor-default text-xs py-0.5 px-2.5 tabular" data-tip="${esc(myCharTip)}">${myTotalCnt} eigene ${myTotalCnt===1?'Charakter':'Charaktere'} gesamt</span>
              ${CLOUD.isAdmin?`<span class="px-2 py-0.5 rounded text-[10px] font-black bg-amber-500/25 text-amber-300 border border-amber-400/50">👑 ADMIN AKTIV</span>`:''}
            </div>
            <div class="flex flex-wrap items-center gap-1.5 mt-2">
              <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}${CLOUD.filterMine?'':'&amp;mine=1'}" data-action="toggle-lobby-filter" data-tip="Ansicht umschalten (Mittelklick / Rechtsklick = neuer Tab)" class="btn py-1 px-2.5 text-xs ${CLOUD.filterMine?'btn-pri':''}">${CLOUD.filterMine?`Nur meine Charaktere (${myCampCnt})`:`Alle Charaktere (${campCharList.length})`}</a>
              <a href="?lobby=1&amp;modal=profile&amp;user=${encodeURIComponent(CLOUD.currentUser)}" data-action="open-user-profile" data-user="${esc(CLOUD.currentUser)}" data-tip="Eigenes Profil öffnen (Mittelklick / Rechtsklick = neuer Tab)" class="btn py-1 px-2.5 text-xs bdr-acc bg-acc-soft text-acc">👤 Profil</a>
              <a href="?lobby=1&amp;modal=admin" data-action="open-admin-panel" data-tip="Admin-Fenster öffnen (Mittelklick / Rechtsklick = neuer Tab)" class="btn py-1 px-2.5 text-xs ${CLOUD.isAdmin?'!border-amber-400 !bg-amber-500/20 text-amber-300':'opacity-85'}">👑 Admin</a>
              <a href="${esc(lobbyUrl)}" data-action="copy-share-link" data-url="${esc(lobbyUrl)}" data-tip="Lobby-Direktlink kopieren (Mittelklick / Rechtsklick = neuer Tab)" class="btn py-1 px-2.5 text-xs">🔗 Lobby-Link</a>
              <button type="button" data-action="user-logout" class="btn btn-err py-1 px-2.5 text-xs">Abmelden</button>
            </div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2.5 shrink-0">
          <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;newchar=1" data-action="lobby-new-sheet" data-tip="Neuen Charakterbogen anlegen (Mittelklick / Rechtsklick = neuer Tab)" class="btn btn-ok py-2.5 px-5 text-sm font-black shadow-lg">✨ + Neuen Charakterbogen erstellen</a>
          <a href="?sheet=1" data-action="open-local-sheet" data-tip="Öffnet den lokal gespeicherten Charakterbogen (oder einen Test-Bogen) direkt ohne Cloud-Zwang (Mittelklick / Rechtsklick = neuer Tab)" class="btn py-2.5 px-4 text-xs sm:text-sm font-extrabold border-emerald-500/60 bg-emerald-500/15 text-emerald-300">🛠️ Lokalen Bogen öffnen / testen</a>
        </div>
      </div>
      `}

    </section>

    <!-- Aufklappbarer Charakter-Erstellungs-Assistent -->
    ${CLOUD.currentUser&&CLOUD.newCharOpen?`
    <section class="card border-2 border-emerald-500/60 bg-emerald-500/10 p-3.5 sm:p-6 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-base sm:text-lg font-black text-emerald-300">✨ Neuen Charakterbogen für „${esc(CLOUD.currentUser)}“ anlegen</h3>
        <button type="button" data-action="create-user-char-cancel" class="btn py-1 px-2.5 text-xs">✕</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div class="md:col-span-4">
          <label class="block text-xs font-extrabold text-emerald-300 mb-1">Charakter-Name</label>
          <input id="inpNewCharName" type="text" value="${esc(CLOUD.newCharName||'')}" placeholder="z.B. Kaelen Sturmwind" class="inp w-full py-2 px-3 text-sm font-bold"/>
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-bold t-mut mb-1">Volk / Abstammung <span class="opacity-65">(opt.)</span></label>
          <input id="inpNewCharAncestry" type="text" value="${esc(CLOUD.newCharAncestry||'')}" placeholder="z.B. Mensch" class="inp w-full py-2 px-3 text-sm font-semibold"/>
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-bold t-mut mb-1">Konzept / Rolle <span class="opacity-65">(opt.)</span></label>
          <input id="inpNewCharConcept" type="text" value="${esc(CLOUD.newCharConcept||'')}" placeholder="z.B. Schwertmagier" class="inp w-full py-2 px-3 text-sm font-semibold"/>
        </div>
        <div class="md:col-span-4">
          <label class="block text-xs font-extrabold text-emerald-300 mb-1">Kampagnen-Zuordnung</label>
          <select id="selNewCharCamp" class="inp w-full py-2 px-3 text-sm font-bold">
            ${creatableCamps.map(c=>`<option value="${esc(c.id)}" ${selNewCampId===c.id?'selected':''}>${c.id==='default'?'🌐 Ohne Kampagne / Allgemein (direkt in Lobby & Startseite)':`📁 Kampagne: ${esc(c.name)} (direkt in Kampagne & Startseite)`}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="p-3 rounded-xl bg-black/25 border border-emerald-500/30 text-xs text-emerald-200/95">
        ${hasSpecificCamp
          ?`💡 Der Charakter wird direkt der gewählten Kampagne (bzw. Lobby) zugewiesen und erscheint gleichzeitig auf deiner Startseite. Für einen rein privaten Charakter erstelle ihn auf deiner Startseite.`
          :`ℹ️ Der Charakter wird deinem Account „${esc(CLOUD.currentUser)}“ zugeordnet und erscheint direkt in der Lobby sowie auf deiner Startseite.`}
      </div>
      <div class="flex flex-wrap items-center justify-end gap-2.5 pt-1">
        <button type="button" data-action="create-user-char-cancel" class="btn py-2 px-4 text-xs">Abbrechen</button>
        <button type="button" data-action="create-user-char-confirm" class="btn btn-ok py-2 px-5 text-sm font-black">🚀 Charakter erstellen &amp; Bogen öffnen</button>
      </div>
    </section>
    `:''}

    <!-- Sektion 2: Großzügige Kampagnen-Reiter & Charakter-Galerie -->
    <section class="card p-3 sm:p-6 space-y-4 sm:space-y-5 min-w-0 max-w-full">
      <div class="flex flex-wrap items-start xl:items-center justify-between gap-3 w-full min-w-0 ${CLOUD.galleryCollapsed?'':'border-b bdr-line pb-2.5'}">
        <div class="flex items-start sm:items-center gap-2.5 sm:gap-3 flex-[1_1_280px] sm:flex-[1_1_460px] w-full min-w-0 max-w-full">
          <button type="button" data-action="toggle-lobby-gallery-collapse" aria-label="${CLOUD.galleryCollapsed?'Kampagnen &amp; Charakter-Galerie ausklappen':'Kampagnen &amp; Charakter-Galerie einklappen'}" data-tip="${CLOUD.galleryCollapsed?'Kampagnen &amp; Charakter-Galerie ausklappen':'Kampagnen &amp; Charakter-Galerie einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${CLOUD.galleryCollapsed?'▸':'▾'}</button>
          ${!CLOUD.galleryCollapsed?((CLOUD.isAdmin||canManageCampaign(activeCampId))
            ?`<div role="button" tabindex="0" data-action="pick-camp-img" aria-label="${activeCamp?.img?'Kampagnenbild verwalten':'Kampagnenbild hochladen'}" data-tip="${activeCamp?.img?'Kampagnenbild verwalten (ändern, Großansicht oder entfernen)':'Kampagnenbild hochladen'}" class="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 bdr-acc bg-acc-soft flex items-center justify-center shadow-lg shrink-0 cursor-pointer hover:opacity-90 transition-opacity">${activeCamp?.img?`<img src="${activeCamp.img}" class="w-full h-full object-cover" alt="${esc(activeCamp?.name||'Kampagnenbild')}"/>`:`<span class="text-[9px] sm:text-[10px] font-black text-acc text-center px-1.5 leading-tight">KAMPAGNEN-<br/>BILD +</span>`}</div>`
            :(activeCamp?.img?`<div role="button" tabindex="0" data-action="pick-camp-img" aria-label="Kampagnenbild in Großansicht öffnen" data-tip="Kampagnenbild in Großansicht öffnen" class="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 bdr-acc bg-acc-soft flex items-center justify-center shadow-lg shrink-0 cursor-pointer hover:opacity-90 transition-opacity"><img src="${activeCamp.img}" class="w-full h-full object-cover" alt="${esc(activeCamp?.name||'Kampagnenbild')}"/></div>`:'')):''}
          <div class="w-full min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full min-w-0">
              <h2 class="text-sm sm:text-lg font-black break-words min-w-0">🗺️ Kampagnen &amp; Galerie</h2>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-acc-soft text-acc border bdr-acc inline-flex items-center gap-1 max-w-full min-w-0"><span class="shrink-0">${activeCampId==='default'?'🌐':'📁'}</span><span class="truncate">${esc(activeCamp?.name||'Ohne Kampagne / Allgemein')}</span></span>
              <span class="pill cursor-default text-[10px] py-0.5 px-2 tabular shrink-0">${visibleList.length} ${visibleList.length===1?'Charakter':'Charaktere'}</span>
            </div>
            ${!CLOUD.galleryCollapsed?`<p class="w-full min-w-0 text-xs t-mut break-words leading-relaxed">Wähle oben eine Kampagne oder den öffentlichen Bereich („Ohne Kampagne / Allgemein“), um die zugehörigen Helden zu sehen.</p>`:''}
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 max-w-full">
          <a href="?karte=1${activeCampId&&activeCampId!=='default'?`&amp;camp=${encodeURIComponent(activeCampId)}`:''}" data-tip="Öffnet die Karte dieser Kampagne. Derselbe Weg liegt im Menü ⋮." class="btn btn-pri py-2 px-3 text-xs font-extrabold shrink-0 inline-flex items-center gap-1.5">Zur Kampagnenkarte <span aria-hidden="true" class="text-sm leading-none">→</span></a>
          ${CLOUD.isAdmin?`
            <button type="button" data-action="camp-new-open" aria-label="Neue Kampagne erstellen" data-tip="Neue Kampagne erstellen" class="btn btn-ok py-1.5 px-2.5 sm:px-3 text-xs font-extrabold shrink-0">+ <span class="hidden sm:inline">Neue </span>Kampagne</button>
            ${activeCamp?`<button type="button" data-action="camp-rename-open" aria-label="Kampagne umbenennen" data-tip="Aktive Kampagne umbenennen" class="btn py-1.5 px-2.5 sm:px-3 text-xs border-amber-400/50 text-amber-300 shrink-0">✏️<span class="hidden sm:inline"> Umbenennen</span></button><button type="button" data-action="open-camp-color" data-id="${esc(activeCamp.id)}" data-cmode="text" aria-label="Textfarbe des Kampagnen-Titels anpassen" data-tip="👑 Admin: Textfarbe des Kampagnen-Titels anpassen" class="btn py-1.5 px-2 sm:px-2.5 text-xs shrink-0" ${activeCamp.color?`style="border-color:${esc(activeCamp.color)};color:${esc(activeCamp.color)}"`:''}>🎨<span class="hidden sm:inline"> Titel</span></button><button type="button" data-action="open-camp-color" data-id="${esc(activeCamp.id)}" data-cmode="bg" aria-label="Fensterfarbe des Kampagnen-Tabs anpassen" data-tip="👑 Admin: Fensterfarbe des Kampagnen-Tabs anpassen" class="btn py-1.5 px-2 sm:px-2.5 text-xs shrink-0" ${activeCamp.bgColor?`style="border-color:${esc(activeCamp.bgColor)};background:color-mix(in srgb,${esc(activeCamp.bgColor)} 38%,var(--surf2))"` :''}>🪟<span class="hidden sm:inline"> Tab-Farbe</span></button>`:''}
            ${(()=>{const archCnt=getArchivedCampaigns().length;return archCnt>0?`<a href="?lobby=1&amp;modal=admin" data-action="open-admin-panel" data-tip="Archivierte Kampagnen im Admin-Menü verwalten / wiederherstellen (Mittelklick / Rechtsklick = neuer Tab)" class="btn py-1.5 px-2.5 text-xs font-extrabold border-amber-400/50 bg-amber-500/15 text-amber-200 shrink-0 tabular">📦 <span class="hidden sm:inline">Archiv </span>(${archCnt})</a>`:'';})()}
          `:''}
          <button type="button" data-action="cloud-refresh-list" ${CLOUD.loading?'disabled':''} aria-label="Lobby-Liste aktualisieren" data-tip="Charakter- und Kampagnenliste vom Server aktualisieren" class="btn py-1.5 px-2.5 sm:px-3 text-xs shrink-0">${CLOUD.loading?'⏳':'🔄'}<span class="hidden sm:inline"> ${CLOUD.loading?'Lade...':'Aktualisieren'}</span></button>
          ${CLOUD.isAdmin&&activeCamp&&activeCamp.id!=='default'?`<div class="sm:pl-2.5 sm:ml-1 sm:border-l bdr-line flex flex-wrap items-center gap-1.5 max-w-full shrink-0">
            ${CLOUD.campAction==='archive'
              ?`<span class="inline-flex flex-wrap items-center gap-1 max-w-full"><button type="button" data-action="camp-archive-confirm" class="btn bg-amber-500 text-slate-950 border-amber-400 py-1 px-2.5 text-[11px] font-black whitespace-normal text-left">Archivieren? (${campCharList.length} → Allgemein)</button><button type="button" data-action="camp-action-cancel" aria-label="Archivieren abbrechen" class="btn py-1 px-2 text-[11px] shrink-0">✕</button></span>`
              :(CLOUD.campAction==='delete'
                ?`<span class="inline-flex flex-wrap items-center gap-1 max-w-full"><button type="button" data-action="camp-delete-confirm" class="btn bg-rose-600 text-white border-rose-600 py-1 px-2.5 text-[11px] font-black whitespace-normal text-left">Endgültig löschen? (${campCharList.length} → Allgemein)</button><button type="button" data-action="camp-action-cancel" aria-label="Löschen abbrechen" class="btn py-1 px-2 text-[11px] shrink-0">✕</button></span>`
                :`<button type="button" data-action="camp-archive-ask" aria-label="Kampagne archivieren" data-tip="Kampagne archivieren (aus Lobby entfernen, im Admin-Menü wiederherstellbar; Charaktere → Allgemein)" class="btn py-1.5 px-2.5 sm:px-3 text-xs border-amber-400/55 bg-amber-500/15 text-amber-200 shrink-0">📦<span class="hidden sm:inline"> Archivieren</span></button><button type="button" data-action="camp-delete-ask" aria-label="Kampagne löschen" data-tip="Kampagne dauerhaft löschen (enthaltene Charaktere werden automatisch in den allgemeinen Bereich verschoben)" class="btn btn-err py-1.5 px-2.5 sm:px-3 text-xs shrink-0">🗑️<span class="hidden sm:inline"> Löschen</span></button>`)}
          </div>`:''}
        </div>
      </div>

      ${!CLOUD.galleryCollapsed?`
      ${CLOUD.isAdmin&&(CLOUD.campAction==='new'||CLOUD.campAction==='rename')?`<div class="subcard p-3 sm:p-3.5 flex flex-wrap items-center gap-2 border-amber-400/50 bg-amber-500/10 min-w-0">
        <span class="text-xs font-extrabold text-amber-300 break-words">${CLOUD.campAction==='new'?'➕ Neue Kampagne erstellen:':`✏️ „${esc(activeCamp?.name||'')}“ umbenennen:`}</span>
        <input id="inpCampaignName" type="text" value="${CLOUD.campAction==='rename'?esc(activeCamp?.name||''):''}" placeholder="Kampagnenname eingeben..." class="inp flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] text-xs sm:text-sm font-bold"/>
        <button type="button" data-action="${CLOUD.campAction==='new'?'camp-new-save':'camp-rename-save'}" class="btn btn-ok py-1.5 px-3.5 text-xs font-black">💾 Speichern</button>
        <button type="button" data-action="camp-action-cancel" class="btn py-1.5 px-3 text-xs">Abbrechen</button>
      </div>`:''}

      <!-- Große Kampagnen-Tabs -->
      <div data-lobby-camp-tabs="1" class="flex items-center gap-2 sm:gap-2.5 overflow-x-auto pb-1 max-w-full">
        ${visibleCampaigns.map(c=>{
          const isAct=c.id===activeCampId;
          const cCnt=heroList.filter(ch=>getCharCampaignId(ch.id)===c.id&&isCharLobbyVisible(ch.id)).length;
          const icon=c.id==='default'?'🌐':'📁';
          const label=c.id==='default'?esc(c.name||'Ohne Kampagne / Allgemein'):esc(c.name||'Kampagne');
          const tabBgStyle=isHex(c.bgColor)?`background:${isAct?`linear-gradient(135deg,color-mix(in srgb,${c.bgColor} 78%,var(--surf2)),color-mix(in srgb,${c.bgColor} 58%,var(--surf)))`:`color-mix(in srgb,${c.bgColor} 34%,var(--surf2))`};border-color:color-mix(in srgb,${c.bgColor} ${isAct?'95%':'65%'},var(--bdr));${isAct?`box-shadow:0 0 0 2px color-mix(in srgb,${c.bgColor} 65%,transparent),0 6px 16px rgba(0,0,0,.28);`:''}`:'';
          const tabTxtStyle=isHex(c.color)?`style="color:${esc(c.color)}"`:'';
          return `<a href="?lobby=1&amp;camp=${encodeURIComponent(c.id)}" data-action="select-campaign-tab" data-id="${esc(c.id)}" data-camp-tab="${esc(c.id)}" ${CLOUD.isAdmin?`draggable="true" data-drag-camp="${esc(c.id)}"`:''} ${tabBgStyle?`style="${tabBgStyle}"`:''} data-tip="${label} (${cCnt}) — Mittelklick / Rechtsklick = neuer Tab" class="btn shrink-0 py-2 px-3 sm:py-2.5 sm:px-4 text-xs sm:text-sm font-black rounded-xl transition-all max-w-[82vw] sm:max-w-none ${isAct?(isHex(c.bgColor)?'shadow-lg scale-[1.01]':'btn-pri shadow-lg scale-[1.01]'):'opacity-85 hover:opacity-100'}">
            ${CLOUD.isAdmin?`<span data-tip="👑 Admin: Kampagne per Drag &amp; Drop nach links/rechts verschieben" class="hidden sm:inline px-1 py-0.5 rounded bg-black/25 text-[10px] font-black cursor-grab select-none shrink-0">⠿</span>`:''}
            ${c.img?`<img src="${c.img}" class="w-5 h-5 sm:w-6 sm:h-6 rounded-md object-cover border bdr-acc shrink-0"/>`:''}
            <span class="truncate min-w-0 max-w-[190px] sm:max-w-none" ${tabTxtStyle}>${icon} ${label}</span>
            <span class="px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] bg-black/30 tabular font-extrabold shrink-0">${cCnt}</span>
          </a>`;
        }).join('')}
      </div>

      <!-- Admin-Hinweis bzw. Spieler-Freischaltung der aktiven Kampagne -->
      ${(CLOUD.isAdmin||canManageCampaign(activeCamp)||activeCamp.id!=='default')&&activeCamp?(activeCamp.id==='default'?`
        <div class="subcard py-2.5 px-3 sm:px-3.5 text-xs text-sky-200 border-sky-400/40 bg-sky-500/10 flex flex-wrap items-center justify-between gap-2 min-w-0">
          <span class="break-words min-w-0">🌐 Öffentlicher Standardbereich: Für alle Spieler einsehbar.</span>
          <span class="text-[11px] t-mut tabular shrink-0">${campCharList.length} ${campCharList.length===1?'Charakter':'Charaktere'}</span>
        </div>
      `:`
        <div class="subcard p-3 sm:p-3.5 space-y-3 text-xs border-amber-400/40 bg-amber-500/10 min-w-0 max-w-full">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10 min-w-0">
            <div class="flex flex-wrap items-center gap-2 min-w-0 w-full">
              <span class="font-extrabold text-purple-300 shrink-0">🎲 Spielleitung:</span>
              ${campGmUsers.length?campGmUsers.map(u=>`<span class="px-2 py-0.5 rounded-lg inline-flex items-center gap-1 text-xs font-bold bg-purple-500/25 text-purple-200 border border-purple-400/50 max-w-full min-w-0"><span class="truncate">🎲 ${esc(u)}</span>${CLOUD.isAdmin?`<button type="button" data-action="camp-rm-gm" data-user="${esc(u)}" aria-label="Spielleiter ${esc(u)} entfernen" class="text-rose-400 font-black ml-1 shrink-0">✕</button>`:''}</span>`).join(''):`<span class="text-[11px] t-mut italic">Kein Haupt-Spielleiter</span>`}
              ${CLOUD.isAdmin?`<div class="flex flex-wrap items-center gap-1.5 max-w-full min-w-0 w-full sm:w-auto">
                <select id="selCampAddGM" class="inp !py-1 !px-2 text-xs font-bold flex-1 sm:flex-initial min-w-0 max-w-full">
                  <option value="">+ Spielleiter wählen...</option>
                  ${availCampGMs.map(u=>`<option value="${esc(u)}">🎲 ${esc(u)}</option>`).join('')}
                </select>
                <button type="button" data-action="camp-add-gm-btn" aria-label="Spielleiter zuweisen" data-tip="Ausgewählten Spielleiter dieser Kampagne zuweisen" class="btn py-1 px-2.5 text-xs border-purple-400/50 text-purple-300 shrink-0">+ <span class="hidden sm:inline">Spielleiter </span>zuweisen</button>
              </div>`:''}
            </div>
          </div>
          ${canManageCampaign(activeCamp)?`
          <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              <span class="font-extrabold text-amber-300 break-words min-w-0">👑 Freigeschaltete Spieler für „${esc(activeCamp.name)}“:</span>
              <span class="pill cursor-default text-[10px] py-0.5 px-2 tabular shrink-0">${campAllowedUsers.length} Spieler</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 max-w-full min-w-0 w-full sm:w-auto">
              ${availCampUsers.length?`<select data-camp-add-user-sel="${esc(activeCamp.id)}" class="inp !py-1 !px-2 text-xs font-bold w-full sm:w-auto min-w-0 max-w-full">
                <option value="">+ Bekannten Spieler wählen...</option>
                ${availCampUsers.map(u=>`<option value="${esc(u)}">👤 ${esc(u)}</option>`).join('')}
              </select>`:''}
              <div class="flex items-center gap-1 w-full sm:w-auto max-w-full min-w-0">
                <input id="inpCampAddUser" type="text" placeholder="Spielername..." class="inp !py-1 !px-2 text-xs font-bold flex-1 min-w-0 sm:w-44 max-w-full"/>
                <button type="button" data-action="camp-add-user-btn" class="btn btn-ok py-1 px-2.5 text-xs shrink-0">+ Zuordnen</button>
              </div>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            ${campAllowedUsers.length?campAllowedUsers.map(u=>`<span class="subcard py-0.5 px-2.5 inline-flex items-center gap-1.5 text-xs border-amber-400/40 bg-black/25 max-w-full min-w-0">${renderUserNamePill(u,{cls:'font-bold text-amber-200'})}<button type="button" data-action="camp-rm-user" data-user="${esc(u)}" aria-label="Spieler ${esc(u)} aus Kampagne entfernen" data-tip="Spieler „${esc(u)}“ aus „${esc(activeCamp.name)}“ entfernen" class="text-rose-400 hover:text-rose-300 font-black ml-0.5 shrink-0">✕</button></span>`).join(''):`<span class="text-[11px] t-mut italic">Noch keine Spieler zugeordnet – aktuell nur für Spielleitung &amp; Admin sichtbar.</span>`}
          </div>
          `:''}
        </div>
      `):''}

      ${CLOUD.error?`<div class="subcard border-amber-500/45 bg-amber-500/10 space-y-2 text-xs">
        <div class="font-extrabold text-amber-400">ℹ️ Hinweis zur Server-Verbindung</div>
        <p class="t-mut">${esc(CLOUD.error)}</p>
        <div class="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <span class="text-[11px] font-bold t-mut shrink-0">Netlify-URL (falls lokal geöffnet):</span>
          <input id="inpCloudServerUrl" type="text" value="${esc(CLOUD.serverUrl)}" placeholder="https://dein-projektname.netlify.app (leer lassen, wenn direkt auf Netlify geöffnet)" class="inp flex-1 text-xs"/>
          <button type="button" data-action="save-cloud-url" class="btn btn-pri py-1 px-3 text-xs shrink-0">Verbinden</button>
        </div>
      </div>`:''}

      <!-- 3-Spalten-Charakter-Galerie ohne Höhenbegrenzung -->
      ${CLOUD.loading?`<div class="subcard py-12 text-center text-sm t-mut">⏳ Lade Charakterbögen aus der Lobby...</div>`
      :visibleList.length?`<div data-lobby-char-grid="1" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        ${visibleList.map(ch=>{
          const isOpenSheet=Boolean(UI.sheetLoaded&&ch.id===myId);
          const isViewing=Boolean(CLOUD.viewingRemote&&CLOUD.remoteCharId===ch.id);
          const owner=getCharOwner(ch.id);
          const isMyClaim=Boolean(owner&&CLOUD.currentUser&&owner.toLowerCase()===CLOUD.currentUser.toLowerCase());
          const charCampId=getCharCampaignId(ch.id);
          const isCampGM = charCampId !== 'default' && canManageCampaign(charCampId);
          const canManageThisChar = CLOUD.isAdmin || isMyClaim || isCampGM;
          const canEditThisChar = canManageThisChar || !owner;
          return `<div class="card p-3.5 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-sky-400/60 transition-all min-w-0 max-w-full ${isViewing?'border-sky-400 bg-sky-500/10':isMyClaim||isOpenSheet?'bdr-acc bg-acc-soft/30':''}">
            <!-- Oben: Portrait, Name, Volk & Konzept, Badges -->
            <div class="flex items-start gap-3 sm:gap-3.5 min-w-0">
              <div class="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden border-2 bdr-acc bg-black/30 shrink-0 flex items-center justify-center shadow-md">
                ${ch.avatar?`<img src="${esc(ch.avatar)}" class="w-full h-full object-cover"/>`:`<span class="text-xs font-black text-acc text-center leading-tight">HELD</span>`}
              </div>
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span class="text-base sm:text-lg font-black break-words line-clamp-2 min-w-0">${esc(ch.name||'Unbenannt')}</span>
                </div>
                <div class="text-xs t-mut truncate">${esc(ch.ancestry||'Volk')} • ${esc(ch.concept||'Konzept')}</div>
                <div class="flex flex-wrap items-center gap-1.5 pt-0.5 min-w-0">
                  <span class="px-2 py-0.5 rounded-md text-[11px] font-black bg-acc-soft text-acc border bdr-acc tabular shrink-0">Stufe ${ch.level||1}</span>
                  ${owner?renderUserNamePill(owner,{cls:`px-2 py-0.5 rounded-md text-[11px] font-black max-w-full ${isMyClaim?'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50':'bg-indigo-500/20 text-indigo-300 border border-indigo-400/40'}`}):`<span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-black/25 t-mut shrink-0">⚪ Frei</span>`}
                  ${isOpenSheet?`<span class="px-2 py-0.5 rounded-md text-[11px] font-black bg-emerald-500/25 text-emerald-300 border border-emerald-400/60 shrink-0">Geöffnet</span>`:''}
                  ${isViewing&&!isOpenSheet?`<span class="px-2 py-0.5 rounded-md text-[11px] font-black bg-sky-500/25 text-sky-300 border border-sky-400/60 shrink-0">👁️ Offen</span>`:''}
                </div>
                ${ch.updatedAt?`<div class="text-[10px] t-mut opacity-75 tabular">Stand: ${esc(ch.updatedAt)}</div>`:''}
              </div>
            </div>

            <!-- Mitte: 5 übersichtliche Stat-Boxen -->
            <div class="grid grid-cols-3 min-[420px]:grid-cols-5 gap-1.5 sm:gap-2 text-center text-xs tabular">
              <div class="subcard p-1.5 sm:p-2 border bdr-line bg-black/25 min-w-0">
                <span class="block text-[10px] font-extrabold text-rose-400">LP</span>
                <strong class="text-xs sm:text-sm font-black">${ch.lpCurrent??8}/${ch.lpMax??8}</strong>
              </div>
              <div class="subcard p-1.5 sm:p-2 border bdr-line bg-black/25 min-w-0">
                <span class="block text-[10px] font-extrabold text-indigo-400">mLP</span>
                <strong class="text-xs sm:text-sm font-black">${ch.mlpCurrent??8}/${ch.mlpMax??8}</strong>
              </div>
              <div class="subcard p-1.5 sm:p-2 border bdr-line bg-black/25 min-w-0">
                <span class="block text-[10px] font-extrabold text-yellow-300">AP</span>
                <strong class="text-xs sm:text-sm font-black">${ch.apCurrent??3}/${ch.apMax??3}</strong>
              </div>
              <div class="subcard p-1.5 sm:p-2 border bdr-line bg-black/25 min-w-0">
                <span class="block text-[10px] font-extrabold text-sky-400">mAP</span>
                <strong class="text-xs sm:text-sm font-black">${ch.mapCurrent??3}/${ch.mapMax??3}</strong>
              </div>
              <div class="subcard p-1.5 sm:p-2 border bdr-line bg-black/25 min-w-0">
                <span class="block text-[10px] font-extrabold text-amber-400">Ini</span>
                <strong class="text-xs sm:text-sm font-black">${(ch.ini??0)>=0?'+'+(ch.ini??0):(ch.ini??0)}</strong>
              </div>
            </div>

            <!-- Unten: Kompakte Hauptaktion + ⋮-Kartenmenü -->
            <div class="flex items-center gap-2 pt-2 border-t bdr-line min-w-0">
              ${canEditThisChar
                ?`<a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" aria-label="${esc(ch.name||'Charakter')} öffnen und bearbeiten" data-tip="Charakterbogen zum Bearbeiten öffnen (Mittelklick / Rechtsklick = neuer Tab)" class="btn btn-pri min-h-[40px] py-2 px-3 text-xs font-black flex-1 min-w-0"><span class="truncate">✏️ <span class="hidden sm:inline">Bogen </span>öffnen</span></a>`
                :`<a href="?char=${encodeURIComponent(ch.id)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(ch.id)}" aria-label="${esc(ch.name||'Charakter')} ansehen" data-tip="Charakterbogen im schreibgeschützten Ansichtsmodus öffnen (Mittelklick / Rechtsklick = neuer Tab)" class="btn bdr-acc bg-acc-soft text-acc min-h-[40px] py-2 px-3 text-xs font-black flex-1 min-w-0"><span class="truncate">👁️ Ansehen</span></a>`}
              <button type="button" data-action="open-lobby-char-menu" data-id="${esc(ch.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="Weitere Aktionen für ${esc(ch.name||'Charakter')}" data-tip="Weitere Aktionen (Ansicht, Direktlink, Kopie, Kampagne/Besitzer, Löschen)" class="btn min-h-[40px] min-w-[40px] py-2 px-2.5 text-base font-black shrink-0">⋮</button>
            </div>
          </div>`;
        }).join('')}
      </div>`
      :`<div class="subcard border-dashed py-12 px-4 text-center space-y-3">
        <div class="text-sm sm:text-base font-extrabold t-mut">${CLOUD.filterMine?'Du hast in dieser Kampagne noch keinen eigenen Charakterbogen.':'In dieser Kampagne liegen aktuell noch keine Charakterbögen.'}</div>
        ${CLOUD.currentUser
          ?`<div><a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;newchar=1" data-action="lobby-new-sheet" data-tip="Neuen Charakterbogen anlegen (Mittelklick / Rechtsklick = neuer Tab)" class="btn btn-ok py-2.5 px-5 text-xs sm:text-sm font-black shadow-lg">✨ + Charakter in dieser Kampagne erstellen</a></div>`
          :`<div class="text-xs t-mut">Melde dich oben in der Willkommens-Zentrale an, um einen neuen Charakterbogen zu erstellen.</div>`}
      </div>`}
      `:''}

      ${renderGmEnemiesPanelHtml(activeCamp)}

      ${canReadPublicNotes?`
        <div class="subcard ${CLOUD.publicNotesOpen?'p-2.5 sm:p-4 space-y-3 sm:space-y-3.5 border-2 bdr-acc bg-acc-soft/20':'py-2 px-2.5 sm:px-3.5 border bdr-line bg-black/20'} min-w-0 max-w-full">
          <div class="flex flex-wrap items-center justify-between gap-2 min-w-0 ${CLOUD.publicNotesOpen?'border-b bdr-line pb-2.5':''}">
            <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 max-w-full">
              <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;pubnotes=1" data-action="toggle-lobby-pubnotes" aria-expanded="${CLOUD.publicNotesOpen?'true':'false'}" aria-label="${CLOUD.publicNotesOpen?'Öffentliche Kampagnennotizen einklappen':'Öffentliche Kampagnennotizen ausklappen'}" data-tip="${CLOUD.publicNotesOpen?'Gesammeltes Dokument einklappen':'Öffentliche Notizen öffnen (Mittelklick / Rechtsklick = neuer Tab)'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${CLOUD.publicNotesOpen?'▾':'▸'}</a>
              <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;pubnotes=1" data-action="toggle-lobby-pubnotes" class="text-left min-w-0 cursor-pointer hover:underline"><h3 class="text-xs sm:text-sm font-black text-acc uppercase tracking-wider break-words min-w-0">📖 Öffentliche Notizen${CLOUD.publicNotesOpen?'<span class="hidden sm:inline"> – Gesammeltes Dokument</span>':''}</h3></a>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-acc-soft text-acc border bdr-acc inline-flex items-center gap-1 max-w-full min-w-0"><span class="shrink-0">📁</span><span class="truncate">${esc(activeCamp?.name||'Kampagne')}</span></span>
              <span class="pill cursor-default text-[10px] py-0.5 px-2 tabular shrink-0">${allPublicPages.filter(p=>p.hasContent).length}/${allPublicPages.length} ${allPublicPages.length===1?'Seite':'Seiten'}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
              ${myCampNoteChar?`${CLOUD.publicNotesOpen?`<button type="button" data-action="lobby-focus-my-pubnote" data-id="${esc(myCampNoteChar.id)}" aria-label="Meine öffentliche Notizseite (${esc(myCampNoteChar.charName||myCampNoteChar.name||'Held')}) anzeigen" data-tip="Direkt zur ersten öffentlichen Notizseite deines Charakters hier im Lobby-Dokument springen" class="btn bdr-acc bg-acc-soft text-acc py-1 px-2 sm:px-2.5 text-xs font-extrabold max-w-full min-w-0"><span class="truncate">🎯 Meine Seite<span class="hidden sm:inline"> (${esc(myCampNoteChar.charName||myCampNoteChar.name||'Held')})</span></span></button>`:''}<a href="?char=${encodeURIComponent(myCampNoteChar.id)}&amp;notes=1" data-action="lobby-open-char-pubnote" data-id="${esc(myCampNoteChar.id)}" aria-label="Öffentliche Notizen im Charakterbogen öffnen" data-tip="Eigenen Charakterbogen öffnen und direkt die öffentlichen Kampagnennotizen bearbeiten (Mittelklick / Rechtsklick = neuer Tab)" class="btn btn-pri py-1 px-2 sm:px-2.5 text-xs font-extrabold shrink-0">📝 <span class="hidden sm:inline">Im Bogen öffnen</span><span class="sm:hidden">Im Bogen</span></a>`:''}
              <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;pubnotes=1" data-action="toggle-lobby-pubnotes" aria-label="${CLOUD.publicNotesOpen?'Einklappen':'Öffnen'}" data-tip="${CLOUD.publicNotesOpen?'Gesammeltes Dokument einklappen':'Öffentliche Notizen ausklappen (Mittelklick / Rechtsklick = neuer Tab)'}" class="btn py-1 px-2 sm:px-2.5 text-xs shrink-0">${CLOUD.publicNotesOpen?'▴':'▾'}<span class="hidden sm:inline"> ${CLOUD.publicNotesOpen?'Einklappen':'Öffnen'}</span></a>
            </div>
          </div>
          ${CLOUD.publicNotesOpen?(allPublicPages.length&&activePubPage?`
            <div class="subcard p-2.5 sm:p-5 bg-black/30 border bdr-line space-y-3 sm:space-y-3.5 min-w-0 max-w-full">
              <!-- Oben: Zwei-Ebenen Buch-/Ordner-Navigation -->
              <div class="space-y-2.5 border-b bdr-line pb-3 min-w-0">
                <!-- Ebene 1: Buch-/Quellen-Auswahl -->
                <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div class="flex flex-wrap items-center gap-2 flex-1 min-w-0 max-w-full">
                    <button type="button" data-action="select-lobby-pubpage" data-pagekey="camp::${esc(campPages[0]?.id||'camp_main')}" aria-label="Gemeinsame Kampagnennotizen (${campPages.length} Seiten)" data-tip="Gemeinsame Notizseiten der gesamten Kampagne anzeigen" class="btn py-1.5 px-3 text-xs sm:text-sm font-black flex items-center gap-1.5 w-full sm:w-auto max-w-full min-w-0 ${activePubPage.isCampPage?'btn-pri ring-1 ring-sky-400/40':'bdr-acc bg-acc-soft/40 opacity-90 hover:opacity-100'}">
                      <span class="truncate min-w-0">📖 Gemeinsame Notizen (${campPages.length})</span>
                    </button>
                    <select data-lobby-book-sel="1" aria-label="Öffentliches Spieler-Notizbuch auswählen" class="inp py-1.5 px-2.5 sm:px-3 text-xs sm:text-sm font-extrabold w-full sm:w-auto min-w-0 sm:min-w-[260px] max-w-full ${!activePubPage.isCampPage?'!border-sky-400 bg-acc-soft text-acc':''}">
                      <option value="camp" ${activePubPage.isCampPage?'selected':''}>— 👤 Spieler-Notizbücher (${pubNotesDocEntries.length}) —</option>
                      ${pubNotesDocEntries.map(entry=>`<option value="${esc(entry.id)}" ${!activePubPage.isCampPage&&activePubPage.charId===entry.id?'selected':''}>👤 ${esc(entry.charName)} (${esc(entry.owner||'Frei')}) — ${(entry.pages||[]).length} S.</option>`).join('')}
                    </select>
                  </div>
                </div>

                <!-- Ebene 2: Seiten-Tabs innerhalb des aktuell gewählten Buchs -->
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10 min-w-0">
                  ${activePubPage.isCampPage?`
                    <div class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
                      ${allPublicPages.filter(p=>p.isCampPage).map((pg,idx)=>{
                        const isAct=pg.pageKey===activePubPage?.pageKey;
                        if(pg.isDetached){
                          return `<button type="button" data-action="select-lobby-pubpage" data-pagekey="${esc(pg.pageKey)}" class="btn py-1.5 px-2.5 text-xs flex items-center gap-1.5 max-w-full min-w-0 ${isAct?'btn-pri':'opacity-85 hover:opacity-100'}">
                            <span class="text-xs leading-none shrink-0">🏛️</span>
                            <span class="font-extrabold truncate max-w-[140px] sm:max-w-[160px] min-w-0">${esc(pg.pageTitle||('Seite '+(idx+1)))}</span>
                            <span class="text-[10px] opacity-80 truncate max-w-[95px] sm:max-w-[120px] min-w-0">(${esc(pg.originCharName||'Charakter')})</span>
                            ${pg.hasContent?`<span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0" data-tip="Enthält öffentliche Notizen"></span>`:''}
                          </button>`;
                        }
                        return `<button type="button" data-action="select-lobby-pubpage" data-pagekey="${esc(pg.pageKey)}" class="btn py-1.5 px-2.5 text-xs flex items-center gap-1.5 max-w-full min-w-0 ${isAct?'btn-pri':'opacity-85 hover:opacity-100'}">
                          <span class="text-xs leading-none shrink-0">📄</span>
                          <span class="font-extrabold truncate max-w-[160px] sm:max-w-[180px] min-w-0">${esc(pg.pageTitle||('Seite '+(idx+1)))}</span>
                          ${pg.hasContent?`<span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0" data-tip="Enthält öffentliche Notizen"></span>`:''}
                        </button>`;
                      }).join('')}
                    </div>
                    ${canReadPublicNotes?`<button type="button" data-action="add-lobby-camppage" aria-label="Neue gemeinsame Kampagnenseite erstellen" data-tip="Neue gemeinsame Kampagnenseite für alle Mitglieder erstellen" class="btn bdr-acc bg-acc-soft text-acc py-1.5 px-2.5 text-xs font-extrabold shrink-0">+ <span class="hidden sm:inline">Neue Kampagnenseite</span><span class="sm:hidden">Seite</span></button>`:''}
                  `:`
                    <div class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
                      ${(activeBookCharEntry?.pages||[]).map((pg,idx)=>{
                        const pKey=`${activeBookCharEntry.id}::${pg.id}`;
                        const isAct=pKey===activePubPage?.pageKey;
                        const hasC=Boolean(stripHtml(pg.content||'').trim());
                        return `<button type="button" data-action="select-lobby-pubpage" data-pagekey="${esc(pKey)}" class="btn py-1.5 px-2.5 text-xs flex items-center gap-1.5 max-w-full min-w-0 ${isAct?'btn-pri':'opacity-85 hover:opacity-100'}">
                          <span class="text-xs leading-none shrink-0">📄</span>
                          <span class="font-extrabold truncate max-w-[160px] sm:max-w-[180px] min-w-0">${esc(pg.title||('Seite '+(idx+1)))}</span>
                          ${hasC?`<span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0" data-tip="Enthält öffentliche Notizen"></span>`:''}
                        </button>`;
                      }).join('')}
                    </div>
                    ${activeBookCharEntry?.canEditNote?`<button type="button" data-action="lobby-add-char-pubpage" data-cid="${esc(activeBookCharEntry.id)}" aria-label="Öffentliche Notizseite hinzufügen" data-tip="Dem ausgewählten Charakter eine weitere öffentliche Notizseite hinzufügen" class="btn bdr-acc bg-acc-soft text-acc py-1.5 px-2.5 text-xs font-extrabold shrink-0">+ <span class="hidden sm:inline">Öffentliche Seite hinzufügen</span><span class="sm:hidden">Seite</span></button>`:''}
                  `}
                </div>
              </div>

              <!-- Mitte: Klarstellungs-Banner der geöffneten Seite activePubPage -->
              <div class="p-2.5 sm:p-3 rounded-xl bg-black/35 border bdr-line flex flex-wrap items-center justify-between gap-2 sm:gap-2.5 min-w-0 max-w-full">
                ${activePubPage.isCampPage&&!activePubPage.isDetached?`
                  <div class="flex flex-wrap items-center gap-2 flex-[1_1_240px] sm:flex-[1_1_320px] w-full min-w-0 max-w-full">
                    <input type="text" data-lobby-camptitle="${esc(activePubPage.pageId)}" value="${esc(activePubPage.pageTitle)}" placeholder="Tab-Titel..." class="inp py-1 px-2.5 text-xs sm:text-sm font-extrabold w-full sm:w-64 min-w-0"/>
                    <span class="px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-extrabold bg-acc-soft text-acc border bdr-acc break-words max-w-full">📖 Gemeinsame Kampagnenseite<span class="hidden sm:inline"> (Alle Kampagnen-Mitglieder können hier schreiben)</span></span>
                  </div>
                  <div class="flex flex-wrap items-center gap-2 max-w-full min-w-0">
                    <div class="text-[11px] font-bold t-mut tabular break-words min-w-0">🕒 <span class="hidden sm:inline">Zuletzt bearbeitet: </span><span data-lobby-notets="1">${esc(activePubPage.updatedAt || 'Noch keine Einträge')}</span>${activePubPage.lastEditor ? ' (👤 ' + esc(activePubPage.lastEditor) + ')' : ''}</div>
                    ${activePubPage.canDeletePage?(CLOUD.confirmDelCampPageId===activePubPage.pageId?`<span class="inline-flex flex-wrap items-center gap-1 max-w-full"><button type="button" data-action="confirm-del-lobby-camppage" data-pageid="${esc(activePubPage.pageId)}" class="btn bg-rose-600 text-white border-rose-600 py-1 px-2.5 text-[11px] font-black">Löschen? (2/2)</button><button type="button" data-action="cancel-del-lobby-camppage" aria-label="Löschen abbrechen" class="btn py-1 px-2 text-[11px]">✕</button></span>`:`<button type="button" data-action="ask-del-lobby-camppage" data-pageid="${esc(activePubPage.pageId)}" aria-label="Seite löschen" data-tip="Diese Kampagnenseite löschen" class="btn btn-err py-1 px-2 sm:px-2.5 text-[11px] shrink-0">🗑️<span class="hidden sm:inline"> Seite löschen</span></button>`):''}
                  </div>
                `:activePubPage.isDetached?`
                  <div class="flex flex-wrap items-center gap-2 flex-[1_1_240px] sm:flex-[1_1_320px] w-full min-w-0 max-w-full">
                    <input type="text" data-lobby-camptitle="${esc(activePubPage.pageId)}" value="${esc(activePubPage.pageTitle)}" placeholder="Tab-Titel..." class="inp py-1 px-2.5 text-xs sm:text-sm font-extrabold w-full sm:w-64 min-w-0"/>
                    <span class="px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-extrabold bg-amber-500/20 text-amber-300 border border-amber-400/50 break-words max-w-full">🏛️ Erhaltene Notiz aus „${esc(activePubPage.originCharName)}“${activePubPage.originOwner ? ' (👤 ' + esc(activePubPage.originOwner) + ')' : ''}</span>
                  </div>
                  <div class="flex flex-wrap items-center gap-2 max-w-full min-w-0">
                    <div class="text-[11px] font-bold t-mut tabular break-words min-w-0">🕒 <span class="hidden sm:inline">Zuletzt bearbeitet: </span><span data-lobby-notets="1">${esc(activePubPage.updatedAt)}</span></div>
                    ${activePubPage.canDeletePage?(CLOUD.confirmDelCampPageId===activePubPage.pageId?`<span class="inline-flex flex-wrap items-center gap-1 max-w-full"><button type="button" data-action="confirm-del-lobby-camppage" data-pageid="${esc(activePubPage.pageId)}" class="btn bg-rose-600 text-white border-rose-600 py-1 px-2.5 text-[11px] font-black">Löschen? (2/2)</button><button type="button" data-action="cancel-del-lobby-camppage" aria-label="Löschen abbrechen" class="btn py-1 px-2 text-[11px]">✕</button></span>`:`<button type="button" data-action="ask-del-lobby-camppage" data-pageid="${esc(activePubPage.pageId)}" aria-label="Seite löschen" data-tip="Diese erhaltene Notizseite löschen" class="btn btn-err py-1 px-2 sm:px-2.5 text-[11px] shrink-0">🗑️<span class="hidden sm:inline"> Seite löschen</span></button>`):''}
                  </div>
                `:`
                  <div class="flex flex-wrap items-center gap-2 flex-[1_1_240px] sm:flex-[1_1_320px] w-full min-w-0 max-w-full">
                    <div class="w-9 h-9 rounded-xl overflow-hidden border bdr-acc bg-black/40 shrink-0 flex items-center justify-center shadow-sm">
                      ${activePubPage.avatar?`<img src="${esc(activePubPage.avatar)}" class="w-full h-full object-cover"/>`:`<span class="text-xs font-black text-acc">📝</span>`}
                    </div>
                    <span class="text-xs sm:text-sm font-black text-acc break-words min-w-0"><span class="hidden sm:inline">Von Charakterbogen: </span>${esc(activePubPage.charName)}</span>
                    ${activePubPage.owner?renderUserNamePill(activePubPage.owner,{cls:`px-2 py-0.5 rounded-md text-[10px] font-black max-w-full ${activePubPage.isMyChar?'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50':'bg-indigo-500/20 text-indigo-300 border border-indigo-400/40'}`}):`<span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-black/25 t-mut shrink-0">⚪ Frei</span>`}
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-acc-soft text-acc border bdr-acc break-words max-w-full">📄 ${esc(activePubPage.pageTitle)}</span>
                    <a href="?char=${encodeURIComponent(activePubPage.charId)}" data-action="cloud-load-char" data-id="${esc(activePubPage.charId)}" aria-label="Charakterbogen öffnen" data-tip="Diesen Charakterbogen öffnen (Mittelklick / Rechtsklick = neuer Tab)" class="btn py-1 px-2 sm:px-2.5 text-[11px] bdr-acc bg-acc-soft text-acc font-extrabold shrink-0">🔎 <span class="hidden sm:inline">Bogen </span>öffnen</a>
                  </div>
                  <div class="flex flex-wrap items-center gap-2 max-w-full min-w-0">
                    <div class="text-[11px] font-bold t-mut tabular break-words min-w-0">🕒 <span class="hidden sm:inline">Zuletzt bearbeitet: </span><span data-lobby-notets="1">${esc(activePubPage.updatedAt)}</span></div>
                    ${activePubPage.canDeletePage?(CLOUD.confirmDelCampPageId===activePubPage.pageId?`<span class="inline-flex flex-wrap items-center gap-1 max-w-full"><button type="button" data-action="confirm-del-lobby-camppage" data-pageid="${esc(activePubPage.pageId)}" class="btn bg-rose-600 text-white border-rose-600 py-1 px-2.5 text-[11px] font-black">Löschen? (2/2)</button><button type="button" data-action="cancel-del-lobby-camppage" aria-label="Löschen abbrechen" class="btn py-1 px-2 text-[11px]">✕</button></span>`:`<button type="button" data-action="ask-del-lobby-camppage" data-pageid="${esc(activePubPage.pageId)}" aria-label="Seite löschen" data-tip="Diese öffentliche Seite löschen" class="btn btn-err py-1 px-2 sm:px-2.5 text-[11px] shrink-0">🗑️<span class="hidden sm:inline"> Seite löschen</span></button>`):''}
                  </div>
                `}
              </div>

              <!-- Unten: Dokumentenblatt -->
              ${activePubPage.canEditNote?`
                <div class="space-y-2 min-w-0">
                  <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <div class="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
                      ${renderRtfToolbarHtml(false)}
                      <button type="button" onmousedown="event.preventDefault()" data-action="rtf-cmd" data-cmd="insertOrderedList" data-tip="Nummerierte Liste" class="btn py-0.5 px-2 text-xs font-bold touch-manipulation">1. Liste</button>
                    </div>
                    <button type="button" data-action="save-lobby-pubnote" data-id="${esc(activePubPage.charId)}" data-pageid="${esc(activePubPage.pageId)}" aria-label="Öffentliche Notiz speichern" data-tip="Öffentliche Kampagnennotiz jetzt speichern" class="btn btn-ok py-1 px-2.5 sm:px-3 text-xs font-black shrink-0">💾 <span class="hidden sm:inline">Öffentliche Notiz </span>speichern</button>
                  </div>
                  <div contenteditable="true" data-lobby-pubnote="${esc(activePubPage.charId)}" data-pageid="${esc(activePubPage.pageId)}" data-ph="Öffentliche Kampagnennotiz für ${esc(activePubPage.charName)} (${esc(activePubPage.pageTitle)}) eingeben..." class="inp w-full min-h-[220px] text-xs sm:text-sm rtf-box">${toRtfHtml(activePubPage.content)}</div>
                </div>
              `:`
                <div class="inp w-full min-h-[180px] text-xs sm:text-sm rtf-box pointer-events-none opacity-95">${activePubPage.hasContent?toRtfHtml(activePubPage.content):`<span class="t-mut italic opacity-75">Noch keine öffentliche Kampagnennotiz eingetragen.</span>`}</div>
              `}
            </div>
          `:`<div class="subcard border-dashed py-6 text-center text-xs t-mut">In dieser Kampagne befinden sich noch keine Charaktere. Sobald Charaktere zugeordnet sind, werden deren „🌐 Öffentlich“-Kampagnennotizen hier als gemeinsames Dokument zusammengeführt.</div>`):''}
        </div>
      `:''}
    </section>

    <!-- Sektion 2b: Aufklappbare Gegner-Vorlagen-Werkstatt -->
    ${renderLobbyTemplatesSectionHtml(activeCamp)}

    <!-- Initiative bleibt über den Kopf-Button und das Menü erreichbar. -->

    <!-- Sektion 3: Live-Würfel-Bereich am Ende der Lobby -->
    <div id="lobbyLiveDiceMount" data-last-camp-id="${esc(getActiveLiveCampaignId())}">${renderLobbyLiveDiceHtml()}</div>
  </div>`;
}

export function refreshGmEnemiesGridDOM(){
  const grid=document.querySelector('[data-gm-enemies-grid]');
  if(!grid) return;
  const visibleCampaigns=getAccessibleCampaigns(CLOUD.currentUser);
  const activeCamp=visibleCampaigns.find(c=>c.id===CLOUD.activeCampaignId)||visibleCampaigns[0]||getCampaigns()[0];
  grid.innerHTML=renderGmEnemiesListInnerHtml(activeCamp);
}

export function refreshTemplatesGridDOM(){
  const grid=document.querySelector('[data-templates-grid]');
  if(!grid) return;
  const visibleCampaigns=getAccessibleCampaigns(CLOUD.currentUser);
  const activeCamp=visibleCampaigns.find(c=>c.id===CLOUD.activeCampaignId)||visibleCampaigns[0]||getCampaigns()[0];
  grid.innerHTML=renderTemplatesGridInnerHtml(activeCamp);
}

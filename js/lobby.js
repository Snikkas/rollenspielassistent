import {
  $, esc, isHex, sortAlpha, stripHtml, toRtfHtml
} from './utils.js';
import { icon } from './icons.js';
import {
  openCtxMenu, closeCtxMenu, getCampaigns, getActiveCampaigns, getArchivedCampaigns, setActiveCampaign, isUserInCampaign, isGlobalGM, isCampaignMainGM, canManageCampaign, getGmManageableCampaigns, canToggleEnemyStatus, isEnemySheet, getEnemyMeta, canManageEnemySheet, canViewEnemySheet, isEnemyDiceVisibleInCampaign, getAccessibleCampaigns, getCreatableCampaigns, getUserAvatar, renderUserNamePill, getActiveLiveCampaignId, getCampaignFilteredDiceFeed, save, load, S, UI, CLOUD, getCharOwner, getCharCampaignId, canManageChar, NPC_STANCES, getNpcStanceMeta
} from './state.js';
import { isCharLobbyVisible, setCharLobbyVisibility, renderMfaLoginStepHtml, renderHomeHtml, renderNewCharModeTabsHtml, renderNewCharImportBodyHtml } from './account.js';
import {
  renderLobbyLiveDiceHtml, getCampaignSharedPages, extractPublicPages, updateCloudCharacterMeta, archiveCloudCharacter, toggleEnemyActiveStatus, toggleEnemyCampaignAssignment, toggleEnemyDiceVisibility, toggleEnemyArchived, cloneEnemyToCampaign, getEnemyFoldersForScope, moveEnemyToFolder
} from './cloud.js';
import {
  renderRtfToolbarHtml
} from './notes.js';
import {
  getEnemyInitiativeCount
} from './initiative.js';

const ico = (name, cls = 'w-3.5 h-3.5') => icon(name, cls);

export function setLobbyCharCampaign(cid,newCampId){
  const cleanCampId=String(newCampId||'default').trim()||'default';
  const archEntry=(CLOUD.archivedList||[]).find(x=>x&&x.id===cid)||null;
  const owner=archEntry?String(archEntry.owner||'').trim():getCharOwner(cid), isMyChar=Boolean(owner&&CLOUD.currentUser&&owner.toLowerCase()===CLOUD.currentUser.toLowerCase());
  if(!CLOUD.isAdmin&&(archEntry||(!isMyChar&&!canManageCampaign(getCharCampaignId(cid))))) return;
  const camps=CLOUD.isAdmin?getActiveCampaigns():getCreatableCampaigns(CLOUD.currentUser);
  const targetCamp=camps.find(c=>c.id===cleanCampId)||camps[0]||{id:'default',name:'Ohne Kampagne / Allgemein'};
  const effCampId=targetCamp.id;
  if(archEntry){
    archEntry.campaignId=effCampId;
    const archName=archEntry.name||'Charakter';
    updateCloudCharacterMeta(cid,d=>{d.campaignId=effCampId;if(d._summary)d._summary.campaignId=effCampId;},`„${archName}“ (Archiv) in „${targetCamp.name}“ verschoben.`);
    return;
  }
  if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
  CLOUD.registry.charCampaigns[cid]=effCampId;
  const ch=CLOUD.list.find(x=>x.id===cid);
  if(ch) ch.campaignId=effCampId;
  if(S.charId===cid){S.campaignId=effCampId;save(false);}
  const charName=ch?.name||(S.charId===cid?S.profile.name:'')||'Charakter';
  updateCloudCharacterMeta(cid,d=>{d.campaignId=effCampId;if(d._summary)d._summary.campaignId=effCampId;},`„${charName}“ in „${targetCamp.name}“ verschoben.`);
}
export function setLobbyCharOwner(cid,newOwnRaw){
  if(!CLOUD.isAdmin) return;
  const newOwn=String(newOwnRaw||'').trim();
  const archEntry=(CLOUD.archivedList||[]).find(x=>x&&x.id===cid)||null;
  if(archEntry){
    archEntry.owner=newOwn;
    updateCloudCharacterMeta(cid,d=>{d.owner=newOwn;if(d._summary)d._summary.owner=newOwn;},newOwn?`Besitzer (Archiv) auf „${newOwn}“ geändert`:'Archivierter Charakter auf „Frei“ gesetzt');
    return;
  }
  if(newOwn) CLOUD.registry.claims[cid]=newOwn;
  else CLOUD.registry.claims[cid]='';
  const ch=CLOUD.list.find(x=>x.id===cid);
  if(ch) ch.owner=newOwn;
  if(S.charId===cid) S.owner=newOwn;
  updateCloudCharacterMeta(cid,d=>{d.owner=newOwn;if(d._summary)d._summary.owner=newOwn;},newOwn?`Besitzer auf „${newOwn}“ geändert`:'Charakter auf „Frei“ gesetzt');
}
export function openLobbyCharCampPicker(anchorEl,cid){
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===cid)||(CLOUD.archivedList||[]).find(x=>x&&x.id===cid)||null;
  const charName=ch?.name||'Charakter';
  const curCampId=ch&&(CLOUD.archivedList||[]).some(a=>a&&a.id===cid)?String(ch.campaignId||'default'):getCharCampaignId(cid);
  const camps=CLOUD.isAdmin?getActiveCampaigns():getCreatableCampaigns(CLOUD.currentUser);
  const items=[
    {type:'label',label:`Kampagne für „${charName}“`},
    ...camps.map(c=>({
      icon:ico(c.id==='default'?'globe':'folder'),
      iconHtml:true,
      label:c.id==='default'?(c.name||'Ohne Kampagne / Allgemein'):(c.name||'Kampagne'),
      active:curCampId===c.id,
      onClick:()=>{if(curCampId!==c.id) setLobbyCharCampaign(cid,c.id);}
    }))
  ];
  openCtxMenu({key:`lobby-char-camp:${cid}`,title:'Kampagne wechseln',anchorEl,align:'right',minWidth:235,items});
}
export function openLobbyCharOwnerPicker(anchorEl,cid){
  if(!CLOUD.isAdmin) return;
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===cid)||(CLOUD.archivedList||[]).find(x=>x&&x.id===cid)||null;
  const charName=ch?.name||'Charakter';
  const curOwner=ch&&(CLOUD.archivedList||[]).some(a=>a&&a.id===cid)?String(ch.owner||'').trim():getCharOwner(cid);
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
    {icon:ico('close'),iconHtml:true,label:'Frei (Unbeansprucht)',active:!curOwner,onClick:()=>{if(curOwner) setLobbyCharOwner(cid,'');}},
    ...(knownUsers.length?[{sep:true}]:[]),
    ...knownUsers.map(u=>({
      icon:ico('user'),
      iconHtml:true,
      label:u,
      active:curOwner===u,
      onClick:()=>{if(curOwner!==u) setLobbyCharOwner(cid,u);}
    }))
  ];
  openCtxMenu({key:`lobby-char-owner:${cid}`,title:'Besitzer wechseln',anchorEl,align:'right',minWidth:235,items});
}
export function openLobbyCharMenu(anchorEl,cid,forceOpen=false){
  const ch=CLOUD.list.find(x=>x&&x.id===cid);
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
    items.push({icon:ico('eye'),iconHtml:true,label:'Im Ansichtsmodus öffnen',sub:'Schreibgeschützte Vorschau (Mittelklick = neuer Tab)',action:'cloud-view-char',href:`?char=${encodeURIComponent(cid)}&view=1`,dataset:{id:cid}});
  }
  items.push({icon:ico('link'),iconHtml:true,label:'Direktlink kopieren',sub:`?char=${cid}`,action:'copy-char-link',dataset:{id:cid}});
  items.push({icon:ico('download'),iconHtml:true,label:'Export',sub:'Charakterbogen direkt als .json herunterladen',action:'export-cloud-char',dataset:{id:cid}});
  if(CLOUD.currentUser&&!owner){
    items.push({sep:true});
    items.push({icon:ico('user'),iconHtml:true,label:'Charakter beanspruchen',sub:`Account „${CLOUD.currentUser}“ zuordnen`,action:'claim-char',dataset:{id:cid}});
  }else if(isMyClaim&&!CLOUD.isAdmin){
    items.push({sep:true});
    items.push({icon:ico('lock'),iconHtml:true,label:'Besitz freigeben',sub:'Zuordnung zu deinem Account aufheben',action:'unclaim-char',dataset:{id:cid}});
  }
  if(canManageThisChar){
    items.push({sep:true});
    items.push({type:'label',label:'Verwaltung'});
    items.push({icon:ico('copy'),iconHtml:true,label:'Kopie erstellen',sub:'Eigenständige Kopie unter Allgemein anlegen',action:'dup-char-sheet',dataset:{id:cid}});
    items.push({
      icon:ico('campaigns'),
      iconHtml:true,
      label:'Kampagne wechseln',
      badge:curCampName,
      keepOpen:true,
      onClick:()=>{openLobbyCharCampPicker(anchorEl,cid);}
    });
    if(CLOUD.isAdmin){
      const lobbyVis=isCharLobbyVisible(cid);
      items.push({
        icon:ico('admin'),
        iconHtml:true,
        label:'Besitzer wechseln',
        badge:owner||'Frei',
        keepOpen:true,
        onClick:()=>{openLobbyCharOwnerPicker(anchorEl,cid);}
      });
      items.push({
        icon:ico(lobbyVis?'home':'eye'),
        iconHtml:true,
        label:lobbyVis?'Zur Startseite schicken (Lobby aus)':'In Lobby freigeben (Lobby an)',
        sub:lobbyVis
          ?(owner?`Aus Lobby ausblenden – bleibt auf Startseite von „${owner}“`:'Aus der Lobby ausblenden (privat)')
          :'Charakter wieder in der Lobby anzeigen',
        badge:lobbyVis?'LOBBY AN':'PRIVAT',
        onClick:()=>{setCharLobbyVisibility(cid,!lobbyVis);}
      });
      items.push({
        icon:ico('archive'),
        iconHtml:true,
        label:'Ins Charakter-Archiv verschieben',
        sub:'Für Spieler ausblenden – im Admin-Fenster einsehbar & wiederherstellbar',
        onClick:()=>{archiveCloudCharacter(cid);}
      });
    }
    if(isCampGM||(CLOUD.isAdmin&&charCampId!=='default')){
      items.push({icon:ico('logout'),iconHtml:true,label:'Aus Kampagne werfen',sub:'Zurück in „Ohne Kampagne / Allgemein“',danger:true,action:'kick-char-camp',dataset:{id:cid}});
    }
    items.push({sep:true});
    if(isDelAsk){
      items.push({
        icon:ico('trash'),
        iconHtml:true,
        label:'Wirklich löschen? (2/2)',
        sub:`„${dispName}“ in den Admin-Papierkorb verschieben`,
        danger:true,
        action:'cloud-del-yes',
        dataset:{id:cid}
      });
      items.push({
        icon:ico('rotateCcw'),
        iconHtml:true,
        label:'Löschen abbrechen',
        keepOpen:true,
        onClick:()=>{CLOUD.confirmDelCloudId=null;openLobbyCharMenu(anchorEl,cid,true);}
      });
    }else{
      items.push({
        icon:ico('trash'),
        iconHtml:true,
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
  const dispName=String(ch?.name||(S.charId===cid?S.profile?.name:'')||'').trim()||'NSC-Vorlage';
  const meta=getEnemyMeta(cid);
  const gmCamps=getGmManageableCampaigns();
  const sel=`[data-action="open-enemy-camp-picker"][data-id="${CSS.escape?CSS.escape(cid):cid}"]`;
  const items=[
    {type:'label',label:`NSC-Status für „${dispName}“`},
    {
      icon:ico(meta.isEnemy?'npc':'notes'),
      iconHtml:true,
      label:meta.isEnemy?'Als aktiver NSC (klicken → Vorlage)':'Nur Vorlage (klicken → als NSC aktivieren)',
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
    {type:'label',label:'Kampagnen auswählen (Mehrfachauswahl)'}
  ];
  if(!gmCamps.length){
    items.push({icon:ico('info'),iconHtml:true,label:'Keine SL-Kampagnen verfügbar',sub:'Du bist aktuell keiner Kampagne als Spielleiter zugewiesen.',disabled:true});
  }else{
    gmCamps.forEach(c=>{
      const checked=meta.campaignIds.includes(c.id);
      const vis=Boolean(checked&&meta.isEnemy&&!meta.archived&&meta.diceVisibleByCamp?.[c.id]);
      items.push({
        icon:ico(checked?'check':'plus'),
        iconHtml:true,
        label:c.name||'Kampagne',
        sub:checked?(vis?'Im Würfelassistenten sichtbar':'Zugeordnet (im Würfelassistenten verborgen)'):'Auswählen, um als NSC zuzuordnen',
        badge:checked?(vis?'Sichtbar':'Verborgen'):'',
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
  items.push({icon:ico('check'),iconHtml:true,label:'Fertig',onClick:()=>closeCtxMenu()});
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
    {type:'label',label:`NSCs & Vorlagen für „${campName}“ auswählen`}
  ];
  if(!allSheets.length){
    items.push({icon:ico('info'),iconHtml:true,label:'Noch keine NSCs oder Vorlagen vorhanden',sub:'Erstelle zuerst in der NSC-Sammlung oder über „+ Neuer NSC“ einen Eintrag.',disabled:true});
  }else{
    allSheets.forEach(ch=>{
      const m=getEnemyMeta(ch.id);
      const checked=Boolean(m.isEnemy&&m.campaignIds.includes(cid));
      const owner=getCharOwner(ch.id);
      const subParts=[];
      if(m.category) subParts.push(m.category);
      if(owner) subParts.push(`von ${owner}`);
      if(m.archived) subParts.push('Archiv');
      else if(m.isEnemy) subParts.push('NSC');
      else subParts.push('Vorlage');
      items.push({
        icon:ico(checked?'check':'plus'),
        iconHtml:true,
        label:String(ch.name||'').trim()||'Unbenannter NSC',
        sub:subParts.join(' · '),
        badge:checked?(m.diceVisibleByCamp?.[cid]?'Sichtbar':'Zugeordnet'):'',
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
  items.push({icon:ico('check'),iconHtml:true,label:'Fertig',onClick:()=>closeCtxMenu()});
  openCtxMenu({
    key:`gm-tpl-add-picker:${cid}`,
    title:`NSC-Sammlung → ${campName}`,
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
    {type:'label',label:sc==='__templates__'?'Ordner in der NSC-Sammlung':'NSC-Ordner dieser Kampagne'},
    {
      icon:ico('home'),
      iconHtml:true,
      label:'Hauptebene (Ohne Ordner)',
      active:!curFid,
      badge:!curFid?'Aktiv':'',
      onClick:()=>{moveEnemyToFolder(cid,sc,'');}
    },
    ...(folders.length?[{sep:true},...folders.map(f=>({
      icon:ico('folder'),
      iconHtml:true,
      label:f.name,
      active:curFid===f.id,
      badge:curFid===f.id?'Aktiv':'',
      onClick:()=>{moveEnemyToFolder(cid,sc,f.id);}
    }))]:[{type:'label',label:'Noch keine Ordner erstellt'}]),
    {sep:true},
    {
      icon:ico('folderPlus'),
      iconHtml:true,
      label:'Neuen Ordner erstellen & verschieben',
      onClick:()=>{
        if(!CLOUD.enemyFolderCreateOpen) CLOUD.enemyFolderCreateOpen={};
        CLOUD.enemyFolderCreateOpen[sc]=cid;
        UI.lobbyTab='npcs';
        if(sc==='__templates__'){ CLOUD.templatesOpen=true; UI.npcSubScope='library'; }
        else { CLOUD.gmEnemiesOpen=true; UI.npcSubScope='camp'; }
        const main=document.getElementById('mainMount');
        if(main&&UI.inLobby){
          const inp=document.querySelector(`[data-enemy-folder-new-inp="${sc}"]`);
          if(!inp){
            document.dispatchEvent(new CustomEvent('scherbensturm:rerender-lobby'));
          }
        }
      }
    }
  ];
  openCtxMenu({
    key:`enemy-folder-picker:${cid}:${sc}`,
    title:`Verschieben: ${ch.name||'NSC'}`,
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
  const dispName=String(ch.name||'').trim()||'Unbenannter NSC';
  const meta=getEnemyMeta(cid);
  const stance=getNpcStanceMeta(meta);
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
  items.push({type:'label',label:meta.isEnemy?'NSC-Aktionen':'Vorlagen-Aktionen'});
  if(canManage){
    items.push({icon:ico('edit'),iconHtml:true,label:'Bogen bearbeiten',sub:'Mittelklick = neuer Tab',action:'cloud-edit-char',href:`?char=${encodeURIComponent(cid)}`,dataset:{id:cid}});
  }
  items.push({icon:ico('eye'),iconHtml:true,label:'Im Ansichtsmodus öffnen',sub:'Schreibgeschützte Vorschau (Mittelklick = neuer Tab)',action:'cloud-view-char',href:`?char=${encodeURIComponent(cid)}&view=1`,dataset:{id:cid}});
  items.push({icon:ico('link'),iconHtml:true,label:'Direktlink kopieren',sub:`?char=${cid}`,action:'copy-char-link',dataset:{id:cid}});
  items.push({icon:ico('download'),iconHtml:true,label:'Export',sub:meta.isEnemy?'NSC-Bogen direkt als .json herunterladen':'Vorlage direkt als .json herunterladen',action:'export-cloud-char',dataset:{id:cid}});
  if(canToggle){
    items.push({sep:true});
    items.push({type:'label',label:'Spielleiter-Steuerung'});
    items.push({
      icon:ico(meta.isEnemy?'npc':'notes'),
      iconHtml:true,
      label:meta.isEnemy?'Zurück zu Vorlage setzen':'Als NSC aktivieren',
      badge:meta.isEnemy?'NSC':'VORLAGE',
      active:Boolean(meta.isEnemy),
      onClick:()=>{toggleEnemyActiveStatus(cid,effCamp);}
    });
    items.push({
      icon:ico('campaigns'),
      iconHtml:true,
      label:'Kampagnen auswählen',
      badge:`${meta.campaignIds.length}`,
      keepOpen:true,
      onClick:()=>{openEnemyCampaignPicker(anchorEl,cid,true);}
    });
    items.push({
      icon:ico('folder'),
      iconHtml:true,
      label:'In Ordner verschieben',
      sub:curFolderObj?`Aktuell: ${curFolderObj.name}`:'Aktuell: Hauptebene',
      keepOpen:true,
      onClick:()=>{openEnemyFolderPicker(anchorEl,cid,folderScope,true);}
    });
    if(effCamp&&meta.isEnemy&&meta.campaignIds.includes(effCamp)&&!meta.archived){
      const isVis=isEnemyDiceVisibleInCampaign(cid,effCamp);
      items.push({
        icon:ico(isVis?'eyeOff':'eye'),
        iconHtml:true,
        label:isVis?`In „${effCampName}“ verbergen`:`In „${effCampName}“ im Würfelassistent zeigen`,
        active:isVis,
        onClick:()=>{toggleEnemyDiceVisibility(cid,effCamp);}
      });
    }
    if(effCamp){
      const iniCnt=getEnemyInitiativeCount(effCamp,cid);
      items.push({
        icon:ico('initiative'),
        iconHtml:true,
        label:'In Initiative aufnehmen',
        sub:`Fügt Instanz in die Initiative von „${effCampName}“ ein`,
        badge:iniCnt>0?`${iniCnt}×`:'',
        action:'ini-add-enemy',
        dataset:{id:cid,camp:effCamp}
      });
      items.push({
        icon:ico('eyeOff'),
        iconHtml:true,
        label:'Verborgen in Initiative (Hinterhalt)',
        sub:'Nur für die Spielleitung sichtbar in der Reihenfolge',
        action:'ini-add-enemy-hidden',
        dataset:{id:cid,camp:effCamp}
      });
      items.push({
        icon:ico('copy'),
        iconHtml:true,
        label:`Als Instanz für „${effCampName}“ klonen`,
        sub:'Legt z. B. „… #1“ als eigenständigen NSC an',
        onClick:()=>{cloneEnemyToCampaign(cid,effCamp);}
      });
    }
  }
  if(canManage){
    items.push({sep:true});
    items.push({type:'label',label:'Verwaltung'});
    items.push({
      icon:ico('tag'),
      iconHtml:true,
      label:'Haltung & Kategorie ändern',
      sub:`${stance.label}${meta.category?` · ${meta.category}`:''}`,
      action:'edit-enemy-category',
      dataset:{id:cid}
    });
    items.push({
      icon:ico('copy'),
      iconHtml:true,
      label:'Als neue Vorlage kopieren',
      sub:'Eigenständige Kopie in der NSC-Sammlung anlegen',
      onClick:()=>{cloneEnemyToCampaign(cid,'');}
    });
    items.push({
      icon:ico(meta.archived?'rotateCcw':'archive'),
      iconHtml:true,
      label:meta.archived?'Aus Archiv wiederherstellen':'Wegsortieren (Archivieren)',
      sub:meta.archived?'Wieder aktiv anzeigen':'Räumt den NSC aus der aktiven Liste & verbirgt ihn',
      onClick:()=>{toggleEnemyArchived(cid);}
    });
    items.push({sep:true});
    if(isDelAsk){
      items.push({
        icon:ico('trash'),
        iconHtml:true,
        label:'Wirklich löschen? (2/2)',
        sub:`„${dispName}“ in den Admin-Papierkorb verschieben`,
        danger:true,
        action:'cloud-del-yes',
        dataset:{id:cid}
      });
      items.push({
        icon:ico('rotateCcw'),
        iconHtml:true,
        label:'Löschen abbrechen',
        keepOpen:true,
        onClick:()=>{CLOUD.confirmDelCloudId=null;openLobbyEnemyMenu(anchorEl,cid,contextCampId,true);}
      });
    }else{
      items.push({
        icon:ico('trash'),
        iconHtml:true,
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

function renderViewModeSegHtml(){
  const mode=UI.lobbyViewMode==='table'?'table':'cards';
  return `<div class="st-seg" role="group" aria-label="Ansicht wechseln">
    <button type="button" data-action="set-lobby-view-mode" data-mode="cards" aria-label="Kartenansicht" aria-pressed="${mode==='cards'?'true':'false'}" data-tip="Kompakte Kartenansicht" class="st-seg-btn${mode==='cards'?' is-active':''}">${icon('grid','w-3.5 h-3.5')}<span class="hidden sm:inline">Karten</span></button>
    <button type="button" data-action="set-lobby-view-mode" data-mode="table" aria-label="Tabellenansicht" aria-pressed="${mode==='table'?'true':'false'}" data-tip="Kompakte Tabellenansicht" class="st-seg-btn${mode==='table'?' is-active':''}">${icon('list','w-3.5 h-3.5')}<span class="hidden sm:inline">Tabelle</span></button>
  </div>`;
}

function renderVitalsStripHtml(ch, includeMap=true){
  const ini=ch.ini??0;
  return `<div class="st-vitals-strip">
    <span class="st-vital-chip v-lp"><span>LP</span><strong>${ch.lpCurrent??8}/${ch.lpMax??8}</strong></span>
    <span class="st-vital-chip v-mlp"><span>mLP</span><strong>${ch.mlpCurrent??8}/${ch.mlpMax??8}</strong></span>
    <span class="st-vital-chip v-ap"><span>AP</span><strong>${ch.apCurrent??3}/${ch.apMax??3}</strong></span>
    ${includeMap?`<span class="st-vital-chip v-map"><span>mAP</span><strong>${ch.mapCurrent??3}/${ch.mapMax??3}</strong></span>`:''}
    <span class="st-vital-chip v-ini"><span>Ini</span><strong>${ini>=0?'+'+ini:ini}</strong></span>
  </div>`;
}

function renderInlineTemplateCreateFormHtml(activeCampId, isGmContext=false){
  const targetCampId=isGmContext?activeCampId:String(CLOUD.newTemplateAsEnemyCampId||'').trim();
  const targetCamp=targetCampId?getCampaigns().find(c=>c.id===targetCampId):null;
  const asEnemy=Boolean(targetCamp&&targetCamp.id!=='default'&&canManageCampaign(targetCamp.id));
  const title=asEnemy
    ?`Neuen NSC für „${esc(targetCamp.name)}“ erstellen`
    :`Neue NSC-Vorlage für „${esc(CLOUD.currentUser||'Admin')}“ anlegen`;
  const curStance=String(CLOUD.newTemplateStance||'').trim();
  return `<div class="subcard p-3.5 sm:p-4 space-y-3 min-w-0 max-w-full" style="border-color:var(--st-npc-b);background:var(--st-npc-s)">
    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
      <h4 class="text-sm font-bold flex items-center gap-2 min-w-0" style="color:var(--st-npc)">${icon('npc','w-4 h-4')}<span class="truncate">${title}</span></h4>
      <button type="button" data-action="create-template-cancel" aria-label="Abbrechen" class="btn btn-ghost !p-1 shrink-0">${icon('close','w-4 h-4')}</button>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
      <div class="lg:col-span-3 min-w-0">
        <label class="block text-[11px] font-semibold t-mut mb-1">Name</label>
        <input id="inpNewTplName" type="text" value="${esc(CLOUD.newTemplateName||'')}" placeholder="${asEnemy?'z. B. Stadtwache':'z. B. Händler / Späher'}" class="inp w-full py-1.5 px-2.5 text-sm font-semibold"/>
      </div>
      <div class="lg:col-span-2 min-w-0">
        <label class="block text-[11px] font-semibold t-mut mb-1">Volk / Typ</label>
        <input id="inpNewTplAncestry" type="text" value="${esc(CLOUD.newTemplateAncestry||'')}" placeholder="Optional" class="inp w-full py-1.5 px-2.5 text-sm"/>
      </div>
      <div class="lg:col-span-3 min-w-0">
        <label class="block text-[11px] font-semibold t-mut mb-1">Rolle / Konzept</label>
        <input id="inpNewTplConcept" type="text" value="${esc(CLOUD.newTemplateConcept||'')}" placeholder="Optional" class="inp w-full py-1.5 px-2.5 text-sm"/>
      </div>
      <div class="lg:col-span-2 min-w-0">
        <label class="block text-[11px] font-semibold t-mut mb-1">Kategorie</label>
        <input id="inpNewTplCategory" type="text" value="${esc(CLOUD.newTemplateCategory||'')}" placeholder="z. B. Wache, Boss" class="inp w-full py-1.5 px-2.5 text-sm"/>
      </div>
      <div class="lg:col-span-2 min-w-0">
        <label class="block text-[11px] font-semibold t-mut mb-1">Haltung</label>
        <select id="selNewTplStance" class="inp w-full py-1.5 px-2 text-sm font-medium">
          ${NPC_STANCES.map(s=>`<option value="${esc(s.key)}" ${curStance===s.key?'selected':''}>${esc(s.label)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="text-xs t-mut leading-relaxed">
      ${asEnemy
        ?`Wird direkt als NSC für „${esc(targetCamp.name)}“ angelegt – nur für Spielleitung &amp; Admin sichtbar und zunächst im Würfelassistenten verborgen.`
        :`Wird als NSC-Vorlage in der Sammlung gespeichert (erscheint nicht in der normalen Helden-Übersicht).`}
    </div>
    <div class="flex flex-wrap items-center justify-end gap-2">
      <button type="button" data-action="create-template-cancel" class="btn py-1.5 px-3 text-xs">Abbrechen</button>
      <button type="button" data-action="create-template-confirm" class="btn btn-pri py-1.5 px-3.5 text-xs font-bold">${asEnemy?'NSC erstellen &amp; öffnen':'Vorlage erstellen &amp; öffnen'}</button>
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
  return `<div class="subcard p-2 space-y-2 min-w-0">
    <div class="flex flex-wrap items-center gap-1.5 min-w-0 text-xs">
      <button type="button" data-action="select-enemy-folder" data-scope="${esc(sc)}" data-fid="" class="btn py-1 px-2 text-[11px] ${effActive===''?'btn-pri':''}">Alle <span class="opacity-75 tabular">(${items.length})</span></button>
      <button type="button" data-action="select-enemy-folder" data-scope="${esc(sc)}" data-fid="__root__" data-enemy-folder-drop="" data-drop-scope="${esc(sc)}" data-tip="NSCs ohne Ordner (hierher ziehen zum Entfernen)" class="btn py-1 px-2 text-[11px] ${effActive==='__root__'?'btn-pri':''}">${icon('home','w-3 h-3')}<span>Ohne Ordner</span><span class="opacity-75 tabular">(${countIn('__root__')})</span></button>
      ${folders.map(f=>{
        const isAct=effActive===f.id;
        const cnt=countIn(f.id);
        if(canManageFolders&&renameId===f.id){
          return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border" style="border-color:var(--st-warn-b);background:var(--st-warn-s)">
            <input data-enemy-folder-rename-inp="${esc(f.id)}" type="text" value="${esc(f.name)}" class="inp !py-0.5 !px-1.5 text-xs font-semibold w-28 sm:w-36"/>
            <button type="button" data-action="save-enemy-folder-rename" data-fid="${esc(f.id)}" class="btn btn-ok !py-0.5 !px-1.5" aria-label="Speichern">${icon('check','w-3 h-3')}</button>
            <button type="button" data-action="cancel-enemy-folder-edit" class="btn btn-ghost !py-0.5 !px-1" aria-label="Abbrechen">${icon('close','w-3 h-3')}</button>
          </span>`;
        }
        return `<span data-enemy-folder-drop="${esc(f.id)}" data-drop-scope="${esc(sc)}" data-tip="Klicken zum Filtern · NSC-Karte hierher ziehen zum Verschieben" class="inline-flex items-center rounded-lg border transition-colors ${isAct?'bdr-acc bg-acc-soft':'bdr-line'}" style="${isAct?'':'background:var(--st-subtle)'}">
          <button type="button" data-action="select-enemy-folder" data-scope="${esc(sc)}" data-fid="${esc(f.id)}" class="px-2 py-1 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer text-[var(--txt)]">${icon('folder','w-3 h-3')}<span class="truncate max-w-[140px]">${esc(f.name)}</span><span class="t-mut tabular">(${cnt})</span></button>
          ${canManageFolders?(delAskId===f.id
            ?`<button type="button" data-action="confirm-del-enemy-folder" data-fid="${esc(f.id)}" class="btn btn-err !py-0.5 !px-1.5 mr-0.5 text-[10px]">Löschen?</button><button type="button" data-action="cancel-enemy-folder-edit" class="btn btn-ghost !py-0.5 !px-1" aria-label="Abbrechen">${icon('close','w-3 h-3')}</button>`
            :`<button type="button" data-action="ask-rename-enemy-folder" data-fid="${esc(f.id)}" data-tip="Ordner umbenennen" aria-label="Ordner umbenennen" class="p-1 opacity-60 hover:opacity-100 cursor-pointer t-mut hover:text-[var(--txt)]">${icon('edit','w-3 h-3')}</button><button type="button" data-action="ask-del-enemy-folder" data-fid="${esc(f.id)}" data-tip="Ordner löschen (enthaltene NSCs bleiben auf der Hauptebene)" aria-label="Ordner löschen" class="p-1 mr-0.5 opacity-60 hover:opacity-100 cursor-pointer t-mut hover:text-[var(--st-danger)]">${icon('close','w-3 h-3')}</button>`):''}
        </span>`;
      }).join('')}
      ${canManageFolders?`<button type="button" data-action="open-create-enemy-folder" data-scope="${esc(sc)}" data-tip="Neuen Ordner für NSCs erstellen" class="btn btn-ok py-1 px-2 text-[11px]">${icon('folderPlus','w-3.5 h-3.5')}<span>Ordner</span></button>`:''}
    </div>
    ${canManageFolders&&createTarget!==undefined&&createTarget!==false?`<div class="flex flex-wrap items-center gap-1.5 pt-1.5 border-t bdr-line">
      <input data-enemy-folder-new-inp="${esc(sc)}" type="text" placeholder="Neuer Ordnername (z. B. Verbündete, Stadtwache, Bosskämpfe)…" class="inp flex-1 min-w-[180px] py-1 px-2 text-xs font-medium"/>
      <button type="button" data-action="create-enemy-folder-confirm" data-scope="${esc(sc)}" data-move-cid="${esc(typeof createTarget==='string'?createTarget:'')}" class="btn btn-ok py-1 px-2.5 text-xs font-bold">${icon('check','w-3.5 h-3.5')}<span>Erstellen${typeof createTarget==='string'&&createTarget?' &amp; verschieben':''}</span></button>
      <button type="button" data-action="cancel-enemy-folder-edit" data-scope="${esc(sc)}" class="btn py-1 px-2 text-xs">Abbrechen</button>
    </div>`:''}
  </div>`;
}

export function renderLobbyCharsGridInnerHtml(activeCamp){
  const activeCampId=activeCamp?.id||'default';
  const myId=CLOUD.viewingRemote?'':S.charId;
  const heroList=(CLOUD.list||[]).filter(ch=>ch&&!isEnemySheet(ch.id));
  const campCharList=heroList.filter(ch=>getCharCampaignId(ch.id)===activeCampId&&isCharLobbyVisible(ch.id));
  const baseList=CLOUD.filterMine&&CLOUD.currentUser
    ?campCharList.filter(ch=>getCharOwner(ch.id).toLowerCase()===CLOUD.currentUser.toLowerCase()||(UI.sheetLoaded&&ch.id===myId))
    :campCharList;
  const q=String(CLOUD.lobbyCharSearch||'').trim().toLowerCase();
  const list=q?baseList.filter(ch=>{
    const hay=[ch.name,ch.ancestry,ch.concept,getCharOwner(ch.id)].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  }):baseList;

  if(CLOUD.loading){
    return `<div class="subcard py-10 text-center text-xs t-mut">Lade Charakterbögen…</div>`;
  }
  if(!list.length){
    return `<div class="subcard border-dashed py-10 px-4 text-center space-y-3">
      <div class="text-sm font-semibold t-mut">${q
        ?`Keine Charaktere passend zu „${esc(CLOUD.lobbyCharSearch)}“ gefunden.`
        :(CLOUD.filterMine?'Du hast in dieser Kampagne noch keinen eigenen Charakterbogen.':'In dieser Kampagne liegen aktuell noch keine Charakterbögen.')}</div>
      ${(!q&&CLOUD.currentUser)
        ?`<div><a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;newchar=1" data-action="lobby-new-sheet" class="btn btn-ok py-2 px-4 text-xs font-bold">${icon('plus','w-3.5 h-3.5')}<span>Charakter in dieser Kampagne erstellen</span></a></div>`
        :(!q?`<div class="text-xs t-mut">Melde dich oben an, um einen neuen Charakterbogen zu erstellen.</div>`:'')}
    </div>`;
  }

  const getCharAccess=(ch)=>{
    const isOpenSheet=Boolean(UI.sheetLoaded&&ch.id===myId);
    const isViewing=Boolean(CLOUD.viewingRemote&&CLOUD.remoteCharId===ch.id);
    const owner=getCharOwner(ch.id);
    const isMyClaim=Boolean(owner&&CLOUD.currentUser&&owner.toLowerCase()===CLOUD.currentUser.toLowerCase());
    const charCampId=getCharCampaignId(ch.id);
    const isCampGM=charCampId!=='default'&&canManageCampaign(charCampId);
    const canManageThisChar=CLOUD.isAdmin||isMyClaim||isCampGM;
    const canEditThisChar=canManageThisChar||!owner;
    return {isOpenSheet,isViewing,owner,isMyClaim,canEditThisChar};
  };

  if(UI.lobbyViewMode==='table'){
    return `<div class="st-table-wrap">
      <table class="st-table">
        <thead>
          <tr>
            <th>Charakter</th>
            <th>St.</th>
            <th class="hidden md:table-cell">Besitzer</th>
            <th>LP</th>
            <th class="hidden sm:table-cell">mLP</th>
            <th class="hidden lg:table-cell">AP</th>
            <th class="hidden xl:table-cell">mAP</th>
            <th class="hidden md:table-cell">Ini</th>
            <th class="text-right">Aktionen</th>
          </tr>
        </thead>
        <tbody>
          ${list.map(ch=>{
            const {isOpenSheet,isViewing,owner,isMyClaim,canEditThisChar}=getCharAccess(ch);
            const init=String(ch.name||'H').trim().slice(0,2).toUpperCase();
            const ini=ch.ini??0;
            return `<tr>
              <td class="min-w-[160px]">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="st-entity-av !w-8 !h-8 !text-[11px]">${ch.avatar?`<img src="${esc(ch.avatar)}" alt=""/>`:esc(init)}</span>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="font-bold truncate">${esc(ch.name||'Unbenannt')}</span>
                      ${isOpenSheet?'<span class="st-chip is-ok">Offen</span>':(isViewing?'<span class="st-chip is-info">Ansicht</span>':'')}
                    </div>
                    <div class="text-[11px] t-mut truncate">${esc([ch.ancestry||'Volk',ch.concept].filter(Boolean).join(' · '))}</div>
                  </div>
                </div>
              </td>
              <td class="tabular font-semibold whitespace-nowrap">${ch.level||1}</td>
              <td class="hidden md:table-cell">${owner?renderUserNamePill(owner,{cls:`st-chip ${isMyClaim?'is-ok':''}`}):'<span class="st-chip">Frei</span>'}</td>
              <td class="tabular font-semibold whitespace-nowrap" style="color:var(--st-lp)">${ch.lpCurrent??8}/${ch.lpMax??8}</td>
              <td class="hidden sm:table-cell tabular font-semibold whitespace-nowrap" style="color:var(--st-mlp)">${ch.mlpCurrent??8}/${ch.mlpMax??8}</td>
              <td class="hidden lg:table-cell tabular font-semibold whitespace-nowrap" style="color:var(--st-ap)">${ch.apCurrent??3}/${ch.apMax??3}</td>
              <td class="hidden xl:table-cell tabular font-semibold whitespace-nowrap" style="color:var(--st-map)">${ch.mapCurrent??3}/${ch.mapMax??3}</td>
              <td class="hidden md:table-cell tabular font-semibold whitespace-nowrap" style="color:var(--st-ini)">${ini>=0?'+'+ini:ini}</td>
              <td class="text-right whitespace-nowrap">
                <div class="inline-flex items-center gap-1 justify-end">
                  ${canEditThisChar
                    ?`<a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" class="btn btn-pri py-1 px-2.5 text-xs">Öffnen</a>`
                    :`<a href="?char=${encodeURIComponent(ch.id)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(ch.id)}" class="btn py-1 px-2.5 text-xs">${icon('eye','w-3.5 h-3.5')}<span class="hidden sm:inline">Ansehen</span></a>`}
                  <button type="button" data-action="open-lobby-char-menu" data-id="${esc(ch.id)}" aria-haspopup="menu" aria-label="Weitere Aktionen für ${esc(ch.name||'Charakter')}" class="btn btn-ghost !w-[30px] !h-[30px] !p-0">${icon('moreVertical','w-4 h-4')}</button>
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
  }

  return `<div data-lobby-char-grid="1" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 min-w-0">
    ${list.map(ch=>{
      const {isOpenSheet,isViewing,owner,isMyClaim,canEditThisChar}=getCharAccess(ch);
      const init=String(ch.name||'H').trim().slice(0,2).toUpperCase();
      const cardCls=`st-entity-card${isOpenSheet?' is-open':(isMyClaim?' is-mine':'')}${isViewing?' is-open':''}`;
      return `<article class="${cardCls}">
        <div class="flex items-start gap-2.5 min-w-0">
          <div class="st-entity-av">${ch.avatar?`<img src="${esc(ch.avatar)}" alt=""/>`:esc(init)}</div>
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-center justify-between gap-1.5 min-w-0">
              <span class="text-sm font-bold truncate min-w-0">${esc(ch.name||'Unbenannt')}</span>
              <button type="button" data-action="open-lobby-char-menu" data-id="${esc(ch.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="Weitere Aktionen für ${esc(ch.name||'Charakter')}" class="btn btn-ghost !w-[28px] !h-[28px] !p-0 shrink-0">${icon('moreVertical','w-4 h-4')}</button>
            </div>
            <div class="text-[11px] t-mut truncate tabular">St. ${ch.level||1} · ${esc([ch.ancestry||'Volk',ch.concept].filter(Boolean).join(' · '))}</div>
            <div class="flex flex-wrap items-center gap-1 pt-0.5 min-w-0">
              ${owner?renderUserNamePill(owner,{cls:`st-chip ${isMyClaim?'is-ok':''}`}):'<span class="st-chip">Frei</span>'}
              ${isOpenSheet?'<span class="st-chip is-ok">Geöffnet</span>':''}
              ${isViewing&&!isOpenSheet?'<span class="st-chip is-info">Ansicht</span>':''}
            </div>
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t bdr-line min-w-0">
          ${renderVitalsStripHtml(ch,true)}
          ${canEditThisChar
            ?`<a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" data-tip="Charakterbogen zum Bearbeiten öffnen (Mittelklick = neuer Tab)" class="btn btn-pri py-1 px-2.5 text-xs shrink-0">Öffnen</a>`
            :`<a href="?char=${encodeURIComponent(ch.id)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(ch.id)}" data-tip="Schreibgeschützter Ansichtsmodus (Mittelklick = neuer Tab)" class="btn py-1 px-2.5 text-xs shrink-0">${icon('eye','w-3.5 h-3.5')}<span>Ansehen</span></a>`}
        </div>
      </article>`;
    }).join('')}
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
  const stanceFlt=String(CLOUD.gmEnemyStanceFilter||'').trim();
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
    if(stanceFlt){
      const effSt=m.stance||'standard';
      if(effSt!==stanceFlt) return false;
    }
    if(!q) return true;
    const hay=[ch.name,ch.ancestry,ch.concept,m.category,getCharOwner(ch.id),getNpcStanceMeta(m).label].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });
  const folderBarHtml=renderEnemyFolderBarHtml(campId, tabEnemies, true);
  if(!filtered.length){
    return `${folderBarHtml}<div class="subcard border-dashed py-8 px-4 text-center text-xs t-mut mt-2.5">
      ${q
        ?`Keine NSCs passend zu „${esc(CLOUD.gmEnemySearch)}“ gefunden.`
        :(stanceFlt
          ?'Keine NSCs mit dieser Haltung gefunden.'
          :(selFolder
            ?'In diesem Ordner liegen aktuell keine NSCs. Ziehe NSC-Karten hierher oder nutze das ⋮-Menü.'
            :(tab==='archived'
              ?'In dieser Kampagne sind aktuell keine NSCs wegsortiert.'
              :'Noch keine aktiven NSCs dieser Kampagne zugeordnet. Erstelle oben einen neuen NSC oder wähle Einträge aus der Sammlung.')))}
    </div>`;
  }

  if(UI.lobbyViewMode==='table'){
    return `${folderBarHtml}<div class="st-table-wrap mt-2.5">
      <table class="st-table">
        <thead>
          <tr>
            <th>NSC</th>
            <th class="hidden sm:table-cell">Haltung / Kat.</th>
            <th>St.</th>
            <th>LP</th>
            <th class="hidden lg:table-cell">mLP</th>
            <th class="hidden md:table-cell">Ini</th>
            <th>Würfel</th>
            <th class="text-right">Aktionen</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map(ch=>{
            const m=getEnemyMeta(ch.id);
            const stMeta=getNpcStanceMeta(m);
            const isVis=isEnemyDiceVisibleInCampaign(ch.id,campId);
            const isOpenSheet=Boolean(UI.sheetLoaded&&ch.id===myId);
            const canManage=canManageEnemySheet(ch.id);
            const ini=ch.ini??0;
            const iniCnt=getEnemyInitiativeCount(campId,ch.id);
            return `<tr draggable="true" data-drag-enemy="${esc(ch.id)}" data-drag-enemy-scope="${esc(campId)}" class="is-npc ${stMeta.cls}${isVis?' is-dice-vis':''}${m.archived?' is-archived':''}">
              <td class="min-w-[160px]">
                <div class="flex items-center gap-2 min-w-0">
                  <span data-tip="Ziehen zum Verschieben in einen Ordner" class="t-mut cursor-grab select-none shrink-0">${icon('grip','w-3.5 h-3.5')}</span>
                  <span class="st-entity-av is-npc !w-8 !h-8">${ch.avatar?`<img src="${esc(ch.avatar)}" alt=""/>`:icon('npc','w-4 h-4')}</span>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="font-bold truncate">${esc(ch.name||'Unbenannter NSC')}</span>
                      ${isOpenSheet?'<span class="st-chip is-ok">Offen</span>':''}
                    </div>
                    <div class="text-[11px] t-mut truncate">${esc([ch.ancestry||'NSC',ch.concept].filter(Boolean).join(' · '))}</div>
                  </div>
                </div>
              </td>
              <td class="hidden sm:table-cell">
                ${canManage
                  ?`<button type="button" data-action="edit-enemy-category" data-id="${esc(ch.id)}" class="st-badge-npc cursor-pointer hover:brightness-110"><span class="st-stance-dot"></span><span>${esc(m.category||stMeta.shortLabel)}</span></button>`
                  :`<span class="st-badge-npc"><span class="st-stance-dot"></span><span>${esc(m.category||stMeta.shortLabel)}</span></span>`}
              </td>
              <td class="tabular font-semibold">${ch.level||1}</td>
              <td class="tabular font-semibold whitespace-nowrap" style="color:var(--st-lp)">${ch.lpCurrent??8}/${ch.lpMax??8}</td>
              <td class="hidden lg:table-cell tabular font-semibold whitespace-nowrap" style="color:var(--st-mlp)">${ch.mlpCurrent??8}/${ch.mlpMax??8}</td>
              <td class="hidden md:table-cell tabular font-semibold whitespace-nowrap" style="color:var(--st-ini)">${ini>=0?'+'+ini:ini}</td>
              <td class="whitespace-nowrap">
                ${m.archived
                  ?`<button type="button" data-action="toggle-enemy-archive" data-id="${esc(ch.id)}" class="st-switch-btn">${icon('rotateCcw','w-3 h-3')}<span>Aktivieren</span></button>`
                  :`<button type="button" role="switch" aria-checked="${isVis?'true':'false'}" data-action="toggle-enemy-dice-vis" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" class="st-switch-btn${isVis?' is-on':''}">${icon(isVis?'eye':'eyeOff','w-3 h-3')}<span>${isVis?'Sichtbar':'Verborgen'}</span></button>`}
              </td>
              <td class="text-right whitespace-nowrap">
                <div class="inline-flex items-center gap-1 justify-end">
                  <a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" class="btn btn-pri py-1 px-2 text-xs">Öffnen</a>
                  ${!m.archived?`<button type="button" data-action="ini-add-enemy" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" data-tip="In Initiative aufnehmen" class="btn py-1 px-1.5 text-xs tabular">${icon('initiative','w-3.5 h-3.5')}${iniCnt>0?` ${iniCnt}×`:''}</button>`:''}
                  <button type="button" data-action="open-lobby-enemy-menu" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" aria-haspopup="menu" aria-label="Weitere Aktionen für ${esc(ch.name||'NSC')}" class="btn btn-ghost !w-[30px] !h-[30px] !p-0">${icon('moreVertical','w-4 h-4')}</button>
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
  }

  return `${folderBarHtml}<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 min-w-0 mt-2.5">
    ${filtered.map(ch=>{
      const m=getEnemyMeta(ch.id);
      const stMeta=getNpcStanceMeta(m);
      const isVis=isEnemyDiceVisibleInCampaign(ch.id,campId);
      const isOpenSheet=Boolean(UI.sheetLoaded&&ch.id===myId);
      const canManage=canManageEnemySheet(ch.id);
      const otherCampCount=Math.max(0,m.campaignIds.length-1);
      const curFolderObj=folderMap.get(String(m.folderByCamp?.[campId]||'').trim())||null;
      const iniCnt=getEnemyInitiativeCount(campId,ch.id);
      return `<article draggable="true" data-drag-enemy="${esc(ch.id)}" data-drag-enemy-scope="${esc(campId)}" class="st-entity-card is-npc ${stMeta.cls}${isVis?' is-dice-vis':''}${m.archived?' is-archived':''}">
        <div class="flex items-start gap-2.5 min-w-0">
          <div class="st-entity-av is-npc">${ch.avatar?`<img src="${esc(ch.avatar)}" alt=""/>`:icon('npc','w-4 h-4')}</div>
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-center justify-between gap-1.5 min-w-0">
              <div class="flex items-center gap-1 min-w-0">
                <span data-tip="Ziehen zum Verschieben in einen Ordner" class="t-mut cursor-grab select-none shrink-0">${icon('grip','w-3 h-3')}</span>
                <span class="text-sm font-bold truncate min-w-0">${esc(ch.name||'Unbenannter NSC')}</span>
              </div>
              <button type="button" data-action="open-lobby-enemy-menu" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" aria-haspopup="menu" aria-label="Weitere Aktionen für ${esc(ch.name||'NSC')}" class="btn btn-ghost !w-[28px] !h-[28px] !p-0 shrink-0">${icon('moreVertical','w-4 h-4')}</button>
            </div>
            <div class="text-[11px] t-mut truncate tabular">St. ${ch.level||1} · ${esc([ch.ancestry||'NSC',ch.concept].filter(Boolean).join(' · '))}</div>
            <div class="flex flex-wrap items-center gap-1 pt-0.5 min-w-0">
              ${canManage
                ?`<button type="button" data-action="edit-enemy-category" data-id="${esc(ch.id)}" data-tip="Haltung &amp; Kategorie bearbeiten" class="st-badge-npc cursor-pointer hover:brightness-110"><span class="st-stance-dot"></span><span>${esc(stMeta.shortLabel)}${m.category?` · ${esc(m.category)}`:''}</span></button>`
                :`<span class="st-badge-npc"><span class="st-stance-dot"></span><span>${esc(stMeta.shortLabel)}${m.category?` · ${esc(m.category)}`:''}</span></span>`}
              ${curFolderObj&&!selFolder?`<span class="st-chip truncate max-w-[120px]">${icon('folder','w-3 h-3')}<span>${esc(curFolderObj.name)}</span></span>`:''}
              ${otherCampCount>0?`<span class="st-chip is-info" data-tip="Auch zugeordnet in: ${esc(m.campaignIds.filter(id=>id!==campId).map(id=>campMap.get(id)||id).join(', '))}">+${otherCampCount} Kamp.</span>`:''}
              ${isOpenSheet?'<span class="st-chip is-ok">Geöffnet</span>':''}
            </div>
          </div>
        </div>
        ${renderVitalsStripHtml(ch,false)}
        <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t bdr-line min-w-0">
          ${m.archived
            ?`<button type="button" data-action="toggle-enemy-archive" data-id="${esc(ch.id)}" class="st-switch-btn shrink-0">${icon('rotateCcw','w-3.5 h-3.5')}<span>Wiederherstellen</span></button>`
            :`<button type="button" role="switch" aria-checked="${isVis?'true':'false'}" data-action="toggle-enemy-dice-vis" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" data-tip="${isVis?'Im Würfelassistenten sichtbar – klicken zum Verbergen':'Im Würfelassistenten verborgen – klicken zum Freischalten (Spieler-Details bleiben verborgen)'}" class="st-switch-btn shrink-0${isVis?' is-on':''}">${icon(isVis?'eye':'eyeOff','w-3.5 h-3.5')}<span>${isVis?'Sichtbar':'Verborgen'}</span></button>`}
          <a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" class="btn btn-pri h-[30px] py-0 px-2.5 text-xs ml-auto shrink-0">Öffnen</a>
          ${!m.archived?`<button type="button" data-action="ini-add-enemy" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" data-tip="${iniCnt>0?`Bereits ${iniCnt}× in der Initiative – erneut klicken für weitere Instanz`:'In die Initiative aufnehmen'}" aria-label="In Initiative aufnehmen" class="btn h-[30px] py-0 px-2 text-xs tabular shrink-0">${icon('initiative','w-3.5 h-3.5')}${iniCnt>0?` ${iniCnt}×`:''}</button>`:''}
          <button type="button" data-action="open-enemy-camp-picker" data-id="${esc(ch.id)}" aria-haspopup="menu" aria-label="Kampagnen-Zuordnung ändern" data-tip="Kampagnen-Zuordnung ändern" class="btn btn-ghost h-[30px] py-0 px-1.5 text-xs tabular shrink-0">${icon('campaigns','w-3.5 h-3.5')}<span>${m.campaignIds.length}</span></button>
          <button type="button" data-action="clone-enemy-camp" data-id="${esc(ch.id)}" data-camp="${esc(campId)}" data-tip="Als Instanz für diese Kampagne klonen" aria-label="NSC klonen" class="btn btn-ghost h-[30px] w-[30px] !p-0 shrink-0">${icon('copy','w-3.5 h-3.5')}</button>
        </div>
      </article>`;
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
  const stanceFlt=String(CLOUD.gmEnemyStanceFilter||'');
  return `<div class="space-y-3 min-w-0">
    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        <span class="st-chip is-npc">${icon('lock','w-3 h-3')}<span>Nur Spielleitung</span></span>
        <span class="st-chip ${diceVisCnt>0?'is-ok':''}">${icon(diceVisCnt>0?'eye':'eyeOff','w-3 h-3')}<span class="tabular">${diceVisCnt} im Würfelassistent</span></span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        <a href="?lobby=1&amp;camp=${encodeURIComponent(campId)}&amp;newtpl=1&amp;tplcamp=${encodeURIComponent(campId)}" data-action="open-new-template" data-camp="${esc(campId)}" class="btn btn-pri py-1.5 px-2.5 text-xs">${icon('plus','w-3.5 h-3.5')}<span>Neuer NSC</span></a>
        <button type="button" data-action="open-gm-template-add-picker" data-camp="${esc(campId)}" aria-haspopup="menu" class="btn py-1.5 px-2.5 text-xs">${icon('book','w-3.5 h-3.5')}<span class="hidden sm:inline">Aus Sammlung</span></button>
        ${activeCnt>0?`<button type="button" data-action="ini-add-visible-enemies" data-camp="${esc(campId)}" data-tip="${diceVisCnt>0?`Alle ${diceVisCnt} sichtbaren NSCs in die Initiative laden`:`Alle ${activeCnt} aktiven NSCs in die Initiative laden`}" class="btn py-1.5 px-2.5 text-xs">${icon('initiative','w-3.5 h-3.5')}<span class="hidden sm:inline">→ Ini</span></button>`:''}
        ${diceVisCnt>0?`<button type="button" data-action="hide-all-camp-enemies-dice" data-camp="${esc(campId)}" data-tip="Alle NSCs dieser Kampagne aus dem Würfelassistenten ausblenden" class="btn btn-ghost py-1.5 px-2 text-xs">${icon('eyeOff','w-3.5 h-3.5')}<span class="hidden md:inline">Alle ausblenden</span></button>`:''}
      </div>
    </div>
    ${showInlineCreate?renderInlineTemplateCreateFormHtml(campId,true):''}
    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <div class="st-seg">
          <button type="button" data-action="set-gm-enemy-tab" data-tab="active" class="st-seg-btn${tab==='active'?' is-active':''}">Aktiv (${activeCnt})</button>
          <button type="button" data-action="set-gm-enemy-tab" data-tab="archived" class="st-seg-btn${tab==='archived'?' is-active':''}">Archiv (${archCnt})</button>
        </div>
        <select data-gm-enemy-stance-filter="1" aria-label="Nach Haltung filtern" class="inp py-1 px-2 text-xs font-medium">
          <option value="" ${stanceFlt===''?'selected':''}>Alle Haltungen</option>
          <option value="standard" ${stanceFlt==='standard'?'selected':''}>Standard (NSC)</option>
          <option value="ally" ${stanceFlt==='ally'?'selected':''}>Verbündet</option>
          <option value="neutral" ${stanceFlt==='neutral'?'selected':''}>Neutral / Händler</option>
          <option value="hostile" ${stanceFlt==='hostile'?'selected':''}>Gegner / Gefahr</option>
        </select>
      </div>
      <div class="flex items-center gap-2 flex-1 sm:flex-initial justify-end min-w-[180px]">
        <input type="search" data-gm-enemy-search="1" value="${esc(CLOUD.gmEnemySearch||'')}" placeholder="NSCs filtern..." class="inp flex-1 sm:w-52 py-1 px-2.5 text-xs"/>
        ${renderViewModeSegHtml()}
      </div>
    </div>
    <div data-gm-enemies-grid="1" class="min-w-0">${renderGmEnemiesListInnerHtml(activeCamp)}</div>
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
    const hay=[ch.name,ch.ancestry,ch.concept,m.category,getCharOwner(ch.id),getNpcStanceMeta(m).label].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });
  const folderBarHtml=renderEnemyFolderBarHtml(tplScope, baseFiltered, isGmOrAdmin);
  if(!filtered.length){
    return `${folderBarHtml}<div class="subcard border-dashed py-8 px-4 text-center text-xs t-mut mt-2.5">
      ${q
        ?`Keine NSCs oder Vorlagen passend zu „${esc(CLOUD.templateSearch)}“ gefunden.`
        :(selFolder
          ?'In diesem Ordner liegen aktuell keine NSCs/Vorlagen. Ziehe Karten hierher oder nutze das ⋮-Menü.'
          :(isGmOrAdmin
            ?(flt==='archived'?'Keine wegsortierten NSCs/Vorlagen vorhanden.':'In diesem Filter liegen aktuell keine NSCs oder Vorlagen.')
            :'Du hast noch keine eigenen NSC-Vorlagen angelegt. Klicke oben auf „+ Neue Vorlage“.'))}
    </div>`;
  }

  if(UI.lobbyViewMode==='table'){
    return `${folderBarHtml}<div class="st-table-wrap mt-2.5">
      <table class="st-table">
        <thead>
          <tr>
            <th>Vorlage / NSC</th>
            <th class="hidden sm:table-cell">Typ / Haltung</th>
            <th>St.</th>
            <th class="hidden md:table-cell">LP</th>
            <th class="hidden lg:table-cell">Kampagnen</th>
            <th class="text-right">Aktionen</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map(ch=>{
            const m=getEnemyMeta(ch.id);
            const stMeta=getNpcStanceMeta(m);
            const canManage=canManageEnemySheet(ch.id);
            return `<tr ${isGmOrAdmin?`draggable="true" data-drag-enemy="${esc(ch.id)}" data-drag-enemy-scope="${tplScope}"`:''} class="is-npc ${stMeta.cls}${m.archived?' is-archived':''}">
              <td class="min-w-[160px]">
                <div class="flex items-center gap-2 min-w-0">
                  ${isGmOrAdmin?`<span data-tip="Ziehen zum Verschieben" class="t-mut cursor-grab select-none shrink-0">${icon('grip','w-3.5 h-3.5')}</span>`:''}
                  <span class="st-entity-av is-npc !w-8 !h-8">${ch.avatar?`<img src="${esc(ch.avatar)}" alt=""/>`:icon(m.isEnemy?'npc':'notes','w-4 h-4')}</span>
                  <div class="min-w-0">
                    <div class="font-bold truncate">${esc(ch.name||'Unbenannter NSC')}</div>
                    <div class="text-[11px] t-mut truncate">${esc([ch.ancestry||'Volk',ch.concept].filter(Boolean).join(' · '))}</div>
                  </div>
                </div>
              </td>
              <td class="hidden sm:table-cell">
                <span class="st-badge-npc"><span class="st-stance-dot"></span><span>${m.isEnemy?'NSC':'Vorlage'}${m.category?` · ${esc(m.category)}`:''}</span></span>
              </td>
              <td class="tabular font-semibold">${ch.level||1}</td>
              <td class="hidden md:table-cell tabular font-semibold whitespace-nowrap" style="color:var(--st-lp)">${ch.lpCurrent??8}/${ch.lpMax??8}</td>
              <td class="hidden lg:table-cell tabular t-mut">${m.campaignIds.length}</td>
              <td class="text-right whitespace-nowrap">
                <div class="inline-flex items-center gap-1 justify-end">
                  ${canManage
                    ?`<a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" class="btn btn-pri py-1 px-2 text-xs">Öffnen</a>`
                    :`<a href="?char=${encodeURIComponent(ch.id)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(ch.id)}" class="btn py-1 px-2 text-xs">${icon('eye','w-3.5 h-3.5')}</a>`}
                  ${isGmOrAdmin?`<button type="button" data-action="toggle-enemy-active" data-id="${esc(ch.id)}" class="st-switch-btn${m.isEnemy?' is-on-npc':''}">${m.isEnemy?'NSC':'Vorlage'}</button>`:''}
                  <button type="button" data-action="open-lobby-enemy-menu" data-id="${esc(ch.id)}" data-camp="" aria-haspopup="menu" aria-label="Weitere Aktionen für ${esc(ch.name||'NSC')}" class="btn btn-ghost !w-[30px] !h-[30px] !p-0">${icon('moreVertical','w-4 h-4')}</button>
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
  }

  return `${folderBarHtml}<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 min-w-0 mt-2.5">
    ${filtered.map(ch=>{
      const m=getEnemyMeta(ch.id);
      const stMeta=getNpcStanceMeta(m);
      const owner=getCharOwner(ch.id);
      const isMine=Boolean(owner&&curUserLow&&owner.toLowerCase()===curUserLow);
      const isOpenSheet=Boolean(UI.sheetLoaded&&ch.id===myId);
      const canManage=canManageEnemySheet(ch.id);
      const assignedCamps=m.campaignIds.map(id=>({id,name:campMap.get(id)||id,vis:isEnemyDiceVisibleInCampaign(ch.id,id)}));
      const curFolderObj=folderMap.get(String(m.folderByCamp?.[tplScope]||'').trim())||null;
      return `<article ${isGmOrAdmin?`draggable="true" data-drag-enemy="${esc(ch.id)}" data-drag-enemy-scope="${tplScope}"`:''} class="st-entity-card is-npc ${stMeta.cls}${m.archived?' is-archived':''}">
        <div class="flex items-start gap-2.5 min-w-0">
          <div class="st-entity-av is-npc">${ch.avatar?`<img src="${esc(ch.avatar)}" alt=""/>`:icon(m.isEnemy?'npc':'notes','w-4 h-4')}</div>
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-center justify-between gap-1.5 min-w-0">
              <div class="flex items-center gap-1 min-w-0">
                ${isGmOrAdmin?`<span data-tip="Ziehen zum Verschieben in einen Ordner" class="t-mut cursor-grab select-none shrink-0">${icon('grip','w-3 h-3')}</span>`:''}
                <span class="text-sm font-bold truncate min-w-0">${esc(ch.name||'Unbenannter NSC')}</span>
              </div>
              <button type="button" data-action="open-lobby-enemy-menu" data-id="${esc(ch.id)}" data-camp="" aria-haspopup="menu" aria-label="Weitere Aktionen für ${esc(ch.name||'NSC')}" class="btn btn-ghost !w-[28px] !h-[28px] !p-0 shrink-0">${icon('moreVertical','w-4 h-4')}</button>
            </div>
            <div class="text-[11px] t-mut truncate tabular">St. ${ch.level||1} · ${esc([ch.ancestry||'Volk',ch.concept].filter(Boolean).join(' · '))}</div>
            <div class="flex flex-wrap items-center gap-1 pt-0.5 min-w-0">
              ${canManage
                ?`<button type="button" data-action="edit-enemy-category" data-id="${esc(ch.id)}" data-tip="Haltung &amp; Kategorie bearbeiten" class="st-badge-npc cursor-pointer hover:brightness-110"><span class="st-stance-dot"></span><span>${m.isEnemy?'NSC':'Vorlage'}${m.category?` · ${esc(m.category)}`:''}</span></button>`
                :`<span class="st-badge-npc"><span class="st-stance-dot"></span><span>${m.isEnemy?'NSC':'Vorlage'}${m.category?` · ${esc(m.category)}`:''}</span></span>`}
              ${curFolderObj&&!selFolder?`<span class="st-chip truncate max-w-[120px]">${icon('folder','w-3 h-3')}<span>${esc(curFolderObj.name)}</span></span>`:''}
              ${m.archived?'<span class="st-chip">Archiv</span>':''}
              ${owner?renderUserNamePill(owner,{cls:`st-chip ${isMine?'is-ok':''}`}):''}
              ${isOpenSheet?'<span class="st-chip is-ok">Geöffnet</span>':''}
            </div>
          </div>
        </div>
        ${renderVitalsStripHtml(ch,false)}
        ${assignedCamps.length?`<div class="flex flex-wrap items-center gap-1 min-w-0">${assignedCamps.map(c=>`<span class="st-chip ${c.vis?'is-ok':''} truncate max-w-[140px]">${icon(c.vis?'eye':'folder','w-3 h-3')}<span class="truncate">${esc(c.name)}</span></span>`).join('')}</div>`:''}
        <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t bdr-line min-w-0">
          ${isGmOrAdmin?`<button type="button" role="switch" aria-checked="${m.isEnemy?'true':'false'}" data-action="toggle-enemy-active" data-id="${esc(ch.id)}" class="st-switch-btn${m.isEnemy?' is-on-npc':''}">${icon(m.isEnemy?'npc':'notes','w-3.5 h-3.5')}<span>${m.isEnemy?'NSC':'Vorlage'}</span></button>
          <button type="button" data-action="open-enemy-camp-picker" data-id="${esc(ch.id)}" aria-haspopup="menu" class="btn h-[30px] py-0 px-2 text-xs tabular">${icon('campaigns','w-3.5 h-3.5')}<span>${assignedCamps.length}</span></button>`:''}
          ${canManage
            ?`<a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" class="btn btn-pri h-[30px] py-0 px-2.5 text-xs ml-auto">Öffnen</a>`
            :`<a href="?char=${encodeURIComponent(ch.id)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(ch.id)}" class="btn h-[30px] py-0 px-2.5 text-xs ml-auto">${icon('eye','w-3.5 h-3.5')}<span>Ansehen</span></a>`}
          ${canCloneToActiveCamp?`<button type="button" data-action="clone-enemy-camp" data-id="${esc(ch.id)}" data-camp="${esc(activeCampId)}" data-tip="Als eigenständigen NSC in „${esc(activeCampName)}“ klonen" aria-label="In aktive Kampagne klonen" class="btn btn-ghost h-[30px] w-[30px] !p-0">${icon('copy','w-3.5 h-3.5')}</button>`:''}
        </div>
      </article>`;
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
  return `<div class="space-y-3 min-w-0">
    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        <span class="st-chip is-npc">${icon('lock','w-3 h-3')}<span>Nur SL · Alle Kampagnen</span></span>
        <span class="st-chip tabular">${allVisible.length} ${allVisible.length===1?'Eintrag':'Einträge'}</span>
      </div>
      <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;newtpl=1" data-action="open-new-template" data-camp="" class="btn btn-ok py-1.5 px-3 text-xs">${icon('plus','w-3.5 h-3.5')}<span>Neue Vorlage</span></a>
    </div>
    ${showInlineCreate?renderInlineTemplateCreateFormHtml('',false):''}
    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
      <div class="flex flex-wrap items-center gap-1 text-xs min-w-0">
        ${[
          ['all',`Alle (${tplCnt+enCnt})`],
          ['templates',`Vorlagen (${tplCnt})`],
          ['enemies',`NSCs (${enCnt})`],
          ...(curUserLow?[['mine',`Meine (${mineCnt})`]]:[]),
          ['archived',`Archiv (${archCnt})`]
        ].map(([k,lbl])=>`<button type="button" data-action="set-template-filter" data-filter="${k}" class="btn py-1 px-2.5 text-[11px] ${flt===k?'btn-pri':''}">${lbl}</button>`).join('')}
      </div>
      <div class="flex items-center gap-2 flex-1 sm:flex-initial justify-end min-w-[180px]">
        <input type="search" data-template-search="1" value="${esc(CLOUD.templateSearch||'')}" placeholder="NSCs & Vorlagen suchen..." class="inp flex-1 sm:w-52 py-1 px-2.5 text-xs"/>
        ${renderViewModeSegHtml()}
      </div>
    </div>
    <div data-templates-grid="1" class="min-w-0">${renderTemplatesGridInnerHtml(activeCamp)}</div>
  </div>`;
}

function renderCampaignDrawerHtml(activeCamp, campCharList, campGmUsers, availCampGMs, campAllowedUsers, availCampUsers){
  if(!UI.campDrawerOpen||!activeCamp||!(CLOUD.isAdmin||canManageCampaign(activeCamp))) return '';
  const isDef=activeCamp.id==='default';
  const archCnt=CLOUD.isAdmin?getArchivedCampaigns().length:0;
  return `<div class="st-drawer-backdrop" data-action="close-camp-drawer"></div>
  <aside class="st-drawer" role="dialog" aria-modal="true" aria-label="Kampagne verwalten">
    <div class="st-drawer-hdr">
      <div class="min-w-0 flex-1">
        <div class="text-[10px] font-bold uppercase tracking-wider t-mut flex flex-wrap items-center gap-1.5">
          <span>Kampagne verwalten</span>
          ${CLOUD.isAdmin
            ? `<span class="st-badge-admin !py-0 !px-1.5 !text-[9px]" data-tip="Voller Admin-Zugriff auf Name, Farben, SL, Spieler &amp; Archiv">${icon('crown','w-2.5 h-2.5')}<span>Admin</span></span>`
            : `<span class="st-badge-gm !py-0 !px-1.5 !text-[9px]" data-tip="Spielleiter-Zugriff auf Bild und freigeschaltete Spieler">${icon('shield','w-2.5 h-2.5')}<span>SL</span></span>`}
        </div>
        <div class="text-sm font-bold truncate">${esc(activeCamp.name||'Ohne Kampagne / Allgemein')}</div>
      </div>
      <button type="button" data-action="close-camp-drawer" class="sb-icon-btn" aria-label="Verwaltung schließen" data-tip="Verwaltung schließen">${icon('close','w-4 h-4')}</button>
    </div>
    <div class="st-drawer-body">
      <div class="st-drawer-sec">
        <div class="st-drawer-sec-title">Darstellung &amp; Bild</div>
        <div class="flex items-center gap-3 min-w-0">
          <button type="button" data-action="pick-camp-img" class="w-14 h-14 rounded-xl border bdr-line bg-[var(--surf2)] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-[var(--accB)] transition-colors" data-tip="${activeCamp.img?'Kampagnenbild verwalten':'Kampagnenbild hochladen'}">
            ${activeCamp.img?`<img src="${esc(activeCamp.img)}" alt="" class="w-full h-full object-cover"/>`:icon('image','w-5 h-5 t-mut')}
          </button>
          <div class="min-w-0 flex-1 space-y-1">
            <div class="text-xs font-semibold truncate">${esc(activeCamp.name||'Kampagne')}</div>
            <button type="button" data-action="pick-camp-img" class="btn py-1 px-2.5 text-xs">${icon('image','w-3.5 h-3.5')}<span>${activeCamp.img?'Bild ändern':'Bild hochladen'}</span></button>
          </div>
        </div>
        ${CLOUD.isAdmin?`
          ${CLOUD.campAction==='rename'?`<div class="flex flex-wrap items-center gap-1.5 pt-1">
            <input id="inpCampaignName" type="text" value="${esc(activeCamp.name||'')}" placeholder="Kampagnenname…" class="inp flex-1 min-w-[140px] py-1.5 px-2.5 text-xs font-semibold"/>
            <button type="button" data-action="camp-rename-save" class="btn btn-ok py-1.5 px-2.5 text-xs">${icon('save','w-3.5 h-3.5')}<span>Speichern</span></button>
            <button type="button" data-action="camp-action-cancel" class="btn btn-ghost py-1.5 px-2 text-xs">Abbruch</button>
          </div>`:`<div class="flex flex-wrap items-center gap-1.5 pt-1">
            <button type="button" data-action="camp-rename-open" class="btn py-1.5 px-2.5 text-xs">${icon('edit','w-3.5 h-3.5')}<span>Umbenennen</span></button>
            <button type="button" data-action="open-camp-color" data-id="${esc(activeCamp.id)}" data-cmode="text" class="btn py-1.5 px-2.5 text-xs">${icon('palette','w-3.5 h-3.5')}<span>Titelfarbe</span>${isHex(activeCamp.color)?`<span class="w-2.5 h-2.5 rounded-full border bdr-line" style="background:${esc(activeCamp.color)}"></span>`:''}</button>
            <button type="button" data-action="open-camp-color" data-id="${esc(activeCamp.id)}" data-cmode="bg" class="btn py-1.5 px-2.5 text-xs">${icon('palette','w-3.5 h-3.5')}<span>Tab-Farbe</span>${isHex(activeCamp.bgColor)?`<span class="w-2.5 h-2.5 rounded-full border bdr-line" style="background:${esc(activeCamp.bgColor)}"></span>`:''}</button>
          </div>`}
        `:''}
      </div>

      ${!isDef?`
        <div class="st-drawer-sec">
          <div class="flex items-center justify-between gap-2">
            <span class="st-drawer-sec-title">Spielleitung (SL)</span>
            <span class="st-count-pill">${campGmUsers.length}</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            ${campGmUsers.length
              ?campGmUsers.map(u=>`<span class="st-chip is-npc max-w-full min-w-0"><span class="truncate">${esc(u)}</span>${CLOUD.isAdmin?`<button type="button" data-action="camp-rm-gm" data-user="${esc(u)}" aria-label="Spielleiter ${esc(u)} entfernen" class="ml-0.5 cursor-pointer hover:text-[var(--st-danger)]">${icon('close','w-3 h-3')}</button>`:''}</span>`).join('')
              :'<span class="text-xs t-mut">Kein Haupt-Spielleiter zugewiesen.</span>'}
          </div>
          ${CLOUD.isAdmin?`<div class="st-admin-callout p-2 space-y-1.5" data-tip="Nur Admin darf globale Spielleiter einer Kampagne zuweisen">
            <div class="flex items-center justify-between gap-2"><span class="text-[10px] font-bold st-txt-warn">Spielleiter zuweisen</span><span class="st-badge-admin !py-0 !px-1.5 !text-[9px]">Nur Admin</span></div>
            <div class="flex items-center gap-1.5">
              <select id="selCampAddGM" class="inp flex-1 min-w-0 py-1.5 px-2 text-xs">
                <option value="">Spielleiter wählen...</option>
                ${availCampGMs.map(u=>`<option value="${esc(u)}">${esc(u)}</option>`).join('')}
              </select>
              <button type="button" data-action="camp-add-gm-btn" class="btn py-1.5 px-2.5 text-xs shrink-0">${icon('plus','w-3.5 h-3.5')}<span>Zuweisen</span></button>
            </div>
          </div>`:''}
        </div>

        ${canManageCampaign(activeCamp)?`
          <div class="st-drawer-sec">
            <div class="flex items-center justify-between gap-2">
              <span class="st-drawer-sec-title">Freigeschaltete Spieler</span>
              <span class="st-count-pill">${campAllowedUsers.length}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              ${campAllowedUsers.length
                ?campAllowedUsers.map(u=>`<span class="st-chip max-w-full min-w-0">${renderUserNamePill(u,{cls:'font-semibold text-[var(--txt)]'})}<button type="button" data-action="camp-rm-user" data-user="${esc(u)}" aria-label="Spieler ${esc(u)} entfernen" class="ml-0.5 cursor-pointer hover:text-[var(--st-danger)]">${icon('close','w-3 h-3')}</button></span>`).join('')
                :'<span class="text-xs t-mut">Noch keine Spieler zugeordnet – nur Spielleitung &amp; Admin haben Zugriff.</span>'}
            </div>
            ${availCampUsers.length?`<select data-camp-add-user-sel="${esc(activeCamp.id)}" class="inp w-full py-1.5 px-2 text-xs">
              <option value="">Bekannten Spieler hinzufügen...</option>
              ${availCampUsers.map(u=>`<option value="${esc(u)}">${esc(u)}</option>`).join('')}
            </select>`:''}
            <div class="flex items-center gap-1.5">
              <input id="inpCampAddUser" type="text" placeholder="Spielername..." class="inp flex-1 min-w-0 py-1.5 px-2.5 text-xs"/>
              <button type="button" data-action="camp-add-user-btn" class="btn btn-ok py-1.5 px-2.5 text-xs shrink-0">${icon('plus','w-3.5 h-3.5')}<span>Zuordnen</span></button>
            </div>
          </div>
        `:''}
      `:`<div class="st-drawer-sec">
        <div class="text-xs t-mut leading-relaxed">Der öffentliche Standardbereich ist für alle Spieler einsehbar und enthält freigegebene Charaktere ohne Kampagnengruppe.</div>
      </div>`}

      ${CLOUD.isAdmin?`
        <div class="st-drawer-sec st-admin-callout p-2.5" data-tip="Nur für Admin sichtbar">
          <div class="flex items-center justify-between gap-2"><span class="st-drawer-sec-title">Kampagnen &amp; Archiv</span><span class="st-badge-admin !py-0 !px-1.5 !text-[9px]">Nur Admin</span></div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-action="camp-new-open" data-tip="Neue Kampagne anlegen (Nur Admin)" class="btn btn-ok py-1.5 px-2.5 text-xs">${icon('plus','w-3.5 h-3.5')}<span>Neue Kampagne</span></button>
            ${archCnt>0?`<a href="?lobby=1&amp;modal=admin" data-action="open-admin-panel" data-tip="Archivierte Kampagnen in der Admin-Verwaltung öffnen" class="btn py-1.5 px-2.5 text-xs tabular">${icon('archive','w-3.5 h-3.5')}<span>Archiv (${archCnt})</span></a>`:''}
          </div>
          ${CLOUD.campAction==='new'?`<div class="flex flex-wrap items-center gap-1.5 pt-1">
            <input id="inpCampaignName" type="text" placeholder="Name der neuen Kampagne…" class="inp flex-1 min-w-[140px] py-1.5 px-2.5 text-xs font-semibold"/>
            <button type="button" data-action="camp-new-save" class="btn btn-ok py-1.5 px-2.5 text-xs">${icon('save','w-3.5 h-3.5')}<span>Erstellen</span></button>
            <button type="button" data-action="camp-action-cancel" class="btn btn-ghost py-1.5 px-2 text-xs">Abbruch</button>
          </div>`:''}
          ${!isDef?`<div class="pt-2 border-t bdr-line flex flex-wrap items-center gap-1.5">
            ${CLOUD.campAction==='archive'
              ?`<button type="button" data-action="camp-archive-confirm" class="btn py-1.5 px-2.5 text-xs font-bold" style="border-color:var(--st-warn-b);background:var(--st-warn-s);color:var(--st-warn)">Archivieren? (${campCharList.length} → Allgemein)</button><button type="button" data-action="camp-action-cancel" class="btn btn-ghost py-1.5 px-2 text-xs">Abbruch</button>`
              :(CLOUD.campAction==='delete'
                ?`<button type="button" data-action="camp-delete-confirm" class="btn btn-err py-1.5 px-2.5 text-xs font-bold">Endgültig löschen? (${campCharList.length} → Allgemein)</button><button type="button" data-action="camp-action-cancel" class="btn btn-ghost py-1.5 px-2 text-xs">Abbruch</button>`
                :`<button type="button" data-action="camp-archive-ask" class="btn py-1.5 px-2.5 text-xs">${icon('archive','w-3.5 h-3.5')}<span>Archivieren</span></button><button type="button" data-action="camp-delete-ask" class="btn btn-err py-1.5 px-2.5 text-xs">${icon('trash','w-3.5 h-3.5')}<span>Löschen</span></button>`)}
          </div>`:''}
        </div>
      `:''}
    </div>
  </aside>`;
}

export function tplLobbyScreen(){
  if(!CLOUD.currentUser) return renderHomeHtml();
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
  const isDefCamp=activeCampId==='default';
  const campAllowedUsers=Array.isArray(activeCamp?.allowedUsers)?activeCamp.allowedUsers:[];
  const availCampUsers=knownUsers.filter(u=>!campAllowedUsers.some(au=>au.toLowerCase()===u.toLowerCase()));
  const campGmUsers=Array.isArray(activeCamp?.gmUsers)?activeCamp.gmUsers:[];
  const availCampGMs=knownUsers.filter(u=>!campGmUsers.some(g=>g.toLowerCase()===u.toLowerCase()));
  const heroList=CLOUD.list.filter(ch=>ch&&!isEnemySheet(ch.id));
  const campCharList=heroList.filter(ch=>getCharCampaignId(ch.id)===activeCampId&&isCharLobbyVisible(ch.id));
  const myId=CLOUD.viewingRemote?'':S.charId;
  const myCampCnt=CLOUD.currentUser?campCharList.filter(ch=>getCharOwner(ch.id).toLowerCase()===CLOUD.currentUser.toLowerCase()).length:0;
  const visibleList=CLOUD.filterMine&&CLOUD.currentUser?campCharList.filter(ch=>getCharOwner(ch.id).toLowerCase()===CLOUD.currentUser.toLowerCase()||(UI.sheetLoaded&&ch.id===myId)):campCharList;
  const creatableCamps=getCreatableCampaigns(CLOUD.currentUser);
  const hasSpecificCamp=creatableCamps.some(c=>c.id!=='default');
  const selNewCampId=creatableCamps.some(c=>c.id===CLOUD.newCharCampId)?CLOUD.newCharCampId:(creatableCamps.some(c=>c.id===activeCampId)?activeCampId:'default');
  const canReadPublicNotes=!isDefCamp&&(CLOUD.isAdmin||(CLOUD.currentUser&&(isUserInCampaign(activeCamp,CLOUD.currentUser)||isCampaignMainGM(activeCamp,CLOUD.currentUser))));
  const canManageActiveCamp=Boolean(CLOUD.isAdmin||canManageCampaign(activeCamp));
  const isGmOrAdmin=canToggleEnemyStatus();
  const showNpcTab=Boolean((!isDefCamp&&canManageCampaign(activeCamp))||isGmOrAdmin);

  const campActiveNpcs=(!isDefCamp&&canManageCampaign(activeCamp))?(CLOUD.list||[]).filter(ch=>{
    if(!ch||!isEnemySheet(ch.id)) return false;
    const m=getEnemyMeta(ch.id);
    return Boolean(m.isEnemy&&m.campaignIds.includes(activeCampId)&&!m.archived);
  }):[];
  const campDiceVisCnt=campActiveNpcs.filter(ch=>isEnemyDiceVisibleInCampaign(ch.id,activeCampId)).length;
  const allLibCnt=isGmOrAdmin?(CLOUD.list||[]).filter(ch=>ch&&isEnemySheet(ch.id)&&canViewEnemySheet(ch.id)).length:0;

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
      :(Array.isArray(regEntry?.pages)&&regEntry.pages.length?regEntry.pages:[{id:'cn_public',title:'Öffentlich',content,updatedAt}]);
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
        pageTitle: pg.title || 'Gemeinsame Notizen',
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
          pageTitle:pg.title||'Öffentlich',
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

  const reqTab=UI.lobbyTab||'chars';
  const effTab=(reqTab==='npcs'&&showNpcTab)?'npcs'
    :(reqTab==='notes'&&canReadPublicNotes)?'notes'
    :(reqTab==='dice')?'dice'
    :'chars';
  const canCampNpcs=Boolean(!isDefCamp&&canManageCampaign(activeCamp));
  const effNpcScope=(canCampNpcs&&UI.npcSubScope!=='library')?'camp':'library';
  const campLiveCnt=String(getCampaignFilteredDiceFeed(activeCampId).length);

  const campMetaText=isDefCamp
    ?`Öffentlicher Standardbereich · ${campCharList.length} ${campCharList.length===1?'Charakter':'Charaktere'}`
    :`${campGmUsers.length?`SL: ${campGmUsers.join(', ')} · `:''}${campCharList.length} ${campCharList.length===1?'Charakter':'Charaktere'}`;

  let tabBodyHtml='';
  if(effTab==='chars'){
    tabBodyHtml=`<div class="space-y-3 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          ${CLOUD.currentUser?`<div class="st-seg">
            <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}" data-action="toggle-lobby-filter" data-mine="0" class="st-seg-btn${!CLOUD.filterMine?' is-active':''}">Alle (${campCharList.length})</a>
            <a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;mine=1" data-action="toggle-lobby-filter" data-mine="1" class="st-seg-btn${CLOUD.filterMine?' is-active':''}">Meine (${myCampCnt})</a>
          </div>`:''}
        </div>
        <div class="flex items-center gap-2 flex-1 sm:flex-initial justify-end min-w-[180px]">
          <input type="search" data-lobby-char-search="1" value="${esc(CLOUD.lobbyCharSearch||'')}" placeholder="Suchen..." aria-label="Charaktere suchen" class="inp flex-1 min-w-[110px] sm:w-56 py-1 px-2.5 text-xs"/>
          ${renderViewModeSegHtml()}
        </div>
      </div>
      <div data-lobby-chars-grid="1" class="min-w-0">${renderLobbyCharsGridInnerHtml(activeCamp)}</div>
    </div>`;
  }else if(effTab==='npcs'){
    tabBodyHtml=`<div class="space-y-3 min-w-0">
      ${canCampNpcs?`<div class="flex flex-wrap items-center justify-between gap-2">
        <div class="st-seg">
          <button type="button" data-action="set-npc-sub-scope" data-scope="camp" class="st-seg-btn${effNpcScope==='camp'?' is-active':''}">Kampagnen-NSCs (${campActiveNpcs.length})</button>
          <button type="button" data-action="set-npc-sub-scope" data-scope="library" class="st-seg-btn${effNpcScope==='library'?' is-active':''}">NSC-Sammlung (${allLibCnt})</button>
        </div>
      </div>`:''}
      ${effNpcScope==='camp'?renderGmEnemiesPanelHtml(activeCamp):renderLobbyTemplatesSectionHtml(activeCamp)}
    </div>`;
  }else if(effTab==='notes'){
    tabBodyHtml=allPublicPages.length&&activePubPage?`
      <div class="subcard p-3 sm:p-4 space-y-3 min-w-0 max-w-full">
        <div class="space-y-2.5 border-b bdr-line pb-3 min-w-0">
          <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 min-w-0">
            <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:flex-1 min-w-0">
              <button type="button" data-action="select-lobby-pubpage" data-pagekey="camp::${esc(campPages[0]?.id||'camp_main')}" class="btn py-1.5 px-3 text-xs font-semibold justify-center sm:justify-start ${activePubPage.isCampPage?'btn-pri':''}">${icon('book','w-3.5 h-3.5')}<span>Gemeinsame Notizen (${campPages.length})</span></button>
              <select data-lobby-book-sel="1" aria-label="Öffentliches Spieler-Notizbuch auswählen" class="inp py-1.5 px-2.5 text-xs font-medium w-full sm:w-auto sm:min-w-[230px] max-w-full">
                <option value="camp" ${activePubPage.isCampPage?'selected':''}>Spieler-Notizbücher (${pubNotesDocEntries.length})</option>
                ${pubNotesDocEntries.map(entry=>`<option value="${esc(entry.id)}" ${!activePubPage.isCampPage&&activePubPage.charId===entry.id?'selected':''}>${esc(entry.charName)} (${esc(entry.owner||'Frei')}) – ${(entry.pages||[]).length} S.</option>`).join('')}
              </select>
            </div>
            ${myCampNoteChar?`<div class="flex items-center gap-1.5 shrink-0">
              <button type="button" data-action="lobby-focus-my-pubnote" data-id="${esc(myCampNoteChar.id)}" class="btn py-1 px-2 text-xs">Meine Seite</button>
              <a href="?char=${encodeURIComponent(myCampNoteChar.id)}&amp;notes=1" data-action="lobby-open-char-pubnote" data-id="${esc(myCampNoteChar.id)}" class="btn btn-ghost py-1 px-2 text-xs">${icon('externalLink','w-3.5 h-3.5')}<span>Im Bogen</span></a>
            </div>`:''}
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t bdr-line min-w-0">
            ${activePubPage.isCampPage?`
              <div class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
                ${allPublicPages.filter(p=>p.isCampPage).map((pg,idx)=>{
                  const isAct=pg.pageKey===activePubPage?.pageKey;
                  return `<button type="button" data-action="select-lobby-pubpage" data-pagekey="${esc(pg.pageKey)}" class="btn py-1 px-2.5 text-xs ${isAct?'btn-pri':''}">
                    ${icon(pg.isDetached?'archive':'notes','w-3 h-3')}
                    <span class="truncate max-w-[160px]">${esc(pg.pageTitle||('Seite '+(idx+1)))}</span>
                    ${pg.isDetached?`<span class="text-[10px] opacity-75 truncate max-w-[90px]">(${esc(pg.originCharName||'Char')})</span>`:''}
                    ${pg.hasContent?'<span class="st-subtab-dot"></span>':''}
                  </button>`;
                }).join('')}
              </div>
              ${canReadPublicNotes?`<button type="button" data-action="add-lobby-camppage" class="btn py-1 px-2.5 text-xs shrink-0">${icon('plus','w-3.5 h-3.5')}<span>Seite</span></button>`:''}
            `:`
              <div class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
                ${(activeBookCharEntry?.pages||[]).map((pg,idx)=>{
                  const pKey=`${activeBookCharEntry.id}::${pg.id}`;
                  const isAct=pKey===activePubPage?.pageKey;
                  const hasC=Boolean(stripHtml(pg.content||'').trim());
                  return `<button type="button" data-action="select-lobby-pubpage" data-pagekey="${esc(pKey)}" class="btn py-1 px-2.5 text-xs ${isAct?'btn-pri':''}">
                    ${icon('notes','w-3 h-3')}
                    <span class="truncate max-w-[160px]">${esc(pg.title||('Seite '+(idx+1)))}</span>
                    ${hasC?'<span class="st-subtab-dot"></span>':''}
                  </button>`;
                }).join('')}
              </div>
              ${activeBookCharEntry?.canEditNote?`<button type="button" data-action="lobby-add-char-pubpage" data-cid="${esc(activeBookCharEntry.id)}" class="btn py-1 px-2.5 text-xs shrink-0">${icon('plus','w-3.5 h-3.5')}<span>Seite</span></button>`:''}
            `}
          </div>
        </div>

        <div class="p-2.5 rounded-lg border bdr-line flex flex-wrap items-center justify-between gap-2 min-w-0" style="background:var(--st-subtle)">
          ${activePubPage.isCampPage&&!activePubPage.isDetached?`
            <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
              <input type="text" data-lobby-camptitle="${esc(activePubPage.pageId)}" value="${esc(activePubPage.pageTitle)}" placeholder="Tab-Titel..." class="inp py-1 px-2.5 text-xs font-semibold w-full sm:w-60 min-w-0"/>
              <span class="st-chip is-acc">Gemeinsame Seite</span>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <span class="text-[11px] t-mut tabular inline-flex items-center gap-1">${icon('clock','w-3 h-3')}<span data-lobby-notets="1">${esc(activePubPage.updatedAt || 'Noch keine Einträge')}</span>${activePubPage.lastEditor?` · ${esc(activePubPage.lastEditor)}`:''}</span>
              ${activePubPage.canDeletePage?(CLOUD.confirmDelCampPageId===activePubPage.pageId?`<button type="button" data-action="confirm-del-lobby-camppage" data-pageid="${esc(activePubPage.pageId)}" class="btn btn-err py-1 px-2 text-[11px] font-bold">Löschen?</button><button type="button" data-action="cancel-del-lobby-camppage" class="btn btn-ghost py-1 px-1.5 text-[11px]">Abbruch</button>`:`<button type="button" data-action="ask-del-lobby-camppage" data-pageid="${esc(activePubPage.pageId)}" class="btn btn-ghost py-1 px-2 text-[11px] hover:text-[var(--st-danger)]">${icon('trash','w-3.5 h-3.5')}</button>`):''}
            </div>
          `:activePubPage.isDetached?`
            <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
              <input type="text" data-lobby-camptitle="${esc(activePubPage.pageId)}" value="${esc(activePubPage.pageTitle)}" placeholder="Tab-Titel..." class="inp py-1 px-2.5 text-xs font-semibold w-full sm:w-60 min-w-0"/>
              <span class="st-chip is-warn">Erhalten aus „${esc(activePubPage.originCharName)}“${activePubPage.originOwner?` (${esc(activePubPage.originOwner)})`:''}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <span class="text-[11px] t-mut tabular" data-lobby-notets="1">${esc(activePubPage.updatedAt)}</span>
              ${activePubPage.canDeletePage?(CLOUD.confirmDelCampPageId===activePubPage.pageId?`<button type="button" data-action="confirm-del-lobby-camppage" data-pageid="${esc(activePubPage.pageId)}" class="btn btn-err py-1 px-2 text-[11px] font-bold">Löschen?</button><button type="button" data-action="cancel-del-lobby-camppage" class="btn btn-ghost py-1 px-1.5 text-[11px]">Abbruch</button>`:`<button type="button" data-action="ask-del-lobby-camppage" data-pageid="${esc(activePubPage.pageId)}" class="btn btn-ghost py-1 px-2 text-[11px] hover:text-[var(--st-danger)]">${icon('trash','w-3.5 h-3.5')}</button>`):''}
            </div>
          `:`
            <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
              <span class="st-entity-av !w-8 !h-8">${activePubPage.avatar?`<img src="${esc(activePubPage.avatar)}" alt=""/>`:icon('notes','w-3.5 h-3.5')}</span>
              <span class="text-xs font-bold truncate">${esc(activePubPage.charName)}</span>
              ${activePubPage.owner?renderUserNamePill(activePubPage.owner,{cls:`st-chip ${activePubPage.isMyChar?'is-ok':''}`}):'<span class="st-chip">Frei</span>'}
              <span class="st-chip is-acc">${esc(activePubPage.pageTitle)}</span>
              ${canManageChar(activePubPage.charId)
                ? `<a href="?char=${encodeURIComponent(activePubPage.charId)}" data-action="cloud-load-char" data-id="${esc(activePubPage.charId)}" data-tip="Charakterbogen zum Bearbeiten öffnen" class="btn btn-ghost py-0.5 px-2 text-[11px]">${icon('externalLink','w-3 h-3')}<span>Bogen</span></a>`
                : `<a href="?char=${encodeURIComponent(activePubPage.charId)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(activePubPage.charId)}" data-tip="Fremden Charakterbogen schreibgeschützt ansehen" class="btn btn-ghost py-0.5 px-2 text-[11px]">${icon('eye','w-3 h-3')}<span>Ansicht</span></a>`}
            </div>
            <span class="text-[11px] t-mut tabular shrink-0" data-lobby-notets="1">${esc(activePubPage.updatedAt)}</span>
          `}
        </div>

        ${activePubPage.canEditNote?`
          <div class="space-y-2 min-w-0">
            <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div class="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
                ${renderRtfToolbarHtml(false)}
                <button type="button" data-action="rtf-cmd" data-cmd="insertOrderedList" data-tip="Nummerierte Liste" class="btn py-0.5 px-2 text-xs font-semibold touch-manipulation">1. Liste</button>
              </div>
              <button type="button" data-action="save-lobby-pubnote" data-id="${esc(activePubPage.charId)}" data-pageid="${esc(activePubPage.pageId)}" class="btn btn-ok py-1 px-3 text-xs shrink-0">${icon('save','w-3.5 h-3.5')}<span>Speichern</span></button>
            </div>
            <div contenteditable="true" data-lobby-pubnote="${esc(activePubPage.charId)}" data-pageid="${esc(activePubPage.pageId)}" data-ph="Öffentliche Kampagnennotiz für ${esc(activePubPage.charName)} (${esc(activePubPage.pageTitle)}) eingeben..." class="inp w-full min-h-[220px] text-xs sm:text-sm rtf-box">${toRtfHtml(activePubPage.content)}</div>
          </div>
        `:`
          <div class="inp w-full min-h-[180px] text-xs sm:text-sm rtf-box pointer-events-none opacity-95">${activePubPage.hasContent?toRtfHtml(activePubPage.content):'<span class="t-mut italic">Noch keine öffentliche Kampagnennotiz eingetragen.</span>'}</div>
        `}
      </div>
    `:'<div class="subcard border-dashed py-8 text-center text-xs t-mut">In dieser Kampagne liegen noch keine öffentlichen Notizseiten vor.</div>';
  }else if(effTab==='dice'){
    tabBodyHtml=`<div id="lobbyLiveDiceMount" data-last-camp-id="${esc(getActiveLiveCampaignId())}">${renderLobbyLiveDiceHtml()}</div>`;
  }

  return `<div class="space-y-4 min-w-0">
    ${!CLOUD.currentUser?`
      <section class="card p-4 sm:p-5 space-y-3.5 relative z-20 min-w-0">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div class="lg:col-span-5 space-y-2">
            <div class="st-chip is-acc">${icon('lock','w-3 h-3')}<span>Spieler-Zugang</span></div>
            <h2 class="text-lg font-extrabold tracking-tight">Willkommen in der Lobby</h2>
            <p class="text-xs sm:text-sm t-mut leading-relaxed">Melde dich mit deinem Spieler-Account an oder registriere dich, um eigene Charaktere zu erstellen und deine Kampagnen zu verwalten.</p>
            <div class="flex flex-wrap items-center gap-1.5 pt-1">
              <a href="?sheet=1" data-action="open-local-sheet" class="btn py-1.5 px-2.5 text-xs">${icon('wrench','w-3.5 h-3.5')}<span>Lokaler Bogen</span></a>
              <a href="${esc(lobbyUrl)}" data-action="copy-share-link" data-url="${esc(lobbyUrl)}" class="btn btn-ghost py-1.5 px-2.5 text-xs">${icon('link','w-3.5 h-3.5')}<span>Lobby-Link</span></a>
              ${CLOUD.isAdmin?`<a href="?lobby=1&amp;modal=admin" data-action="open-admin-panel" data-tip="Admin-Modus aktiv – Verwaltung öffnen" class="st-badge-admin !py-1.5 !px-2.5 !text-xs">${icon('admin','w-3.5 h-3.5')}<span>Admin aktiv</span></a>`:''}
            </div>
          </div>
          <div class="lg:col-span-7 relative z-30 min-w-0 space-y-2">
            ${CLOUD.authConfigured===false?`<div role="alert" class="p-3 rounded-lg border border-[var(--st-warn-b)] bg-[var(--st-warn-s)] text-[var(--st-warn)] text-xs font-semibold flex items-start gap-2">${icon('alertTriangle','w-4 h-4 mt-0.5 shrink-0')}<span>Server-Konfiguration unvollständig: <code class="font-mono">AUTH_SECRET</code> ist in Netlify noch nicht hinterlegt.</span></div>`:''}
            ${UI.mfaPendingUser?renderMfaLoginStepHtml({compact:true}):`<form id="formLobbyAuth" class="subcard p-3.5 sm:p-4 space-y-3 min-w-0">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="inline-flex items-center gap-1 p-1 rounded-lg border bdr-line bg-[var(--st-subtle)]" role="tablist" aria-label="Anmeldung oder Registrierung">
                  <button type="button" role="tab" aria-selected="${UI.authMode!=='register'}" data-action="auth-mode-login" class="btn ${UI.authMode!=='register'?'btn-pri':'btn-ghost'} py-1 px-2.5 text-xs font-bold">${icon('login','w-3.5 h-3.5')}<span>Anmelden</span></button>
                  <button type="button" role="tab" aria-selected="${UI.authMode==='register'}" data-action="auth-mode-register" class="btn ${UI.authMode==='register'?'btn-ok':'btn-ghost'} py-1 px-2.5 text-xs font-bold">${icon('userPlus','w-3.5 h-3.5')}<span>Registrieren</span></button>
                </div>
                ${UI.authMode!=='register'?`<button type="button" data-action="open-emergency-recovery" class="btn btn-ghost py-1 px-2 text-[11px] font-semibold t-mut hover:text-[var(--txt)]">${icon('key','w-3.5 h-3.5')}<span>Inhaber-Notfall</span></button>`:''}
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div class="min-w-0">
                  <label for="inpLobbyUser" class="block text-[10px] font-bold t-mut mb-1">SPIELERNAME</label>
                  <input id="inpLobbyUser" type="text" autocomplete="username" enterkeyhint="next" placeholder="Name..." class="inp w-full py-2 px-2.5 text-xs sm:text-sm font-semibold"/>
                </div>
                <div class="min-w-0">
                  <label for="inpLobbyPass" class="block text-[10px] font-bold t-mut mb-1">${UI.authMode==='register'?'PASSWORT (MIND. 8 ZEICHEN)':'PASSWORT'}</label>
                  <div class="st-pass-wrap">
                    <input id="inpLobbyPass" type="password" autocomplete="${UI.authMode==='register'?'new-password':'current-password'}" enterkeyhint="${UI.authMode==='register'?'next':'go'}" placeholder="${UI.authMode==='register'?'Mind. 8 Zeichen...':'Passwort...'}" class="inp w-full py-2 px-2.5 text-xs sm:text-sm font-semibold"/>
                    <button type="button" data-action="toggle-pass-vis" data-target="inpLobbyPass" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
                  </div>
                </div>
                ${UI.authMode==='register'?`<div class="min-w-0">
                  <label for="inpLobbyPass2" class="block text-[10px] font-bold t-mut mb-1">WIEDERHOLEN</label>
                  <div class="st-pass-wrap">
                    <input id="inpLobbyPass2" type="password" autocomplete="new-password" enterkeyhint="${CLOUD.inviteRequired!==false&&CLOUD.hasAnyUsers!==false?'next':'done'}" placeholder="Passwort wiederholen..." class="inp w-full py-2 px-2.5 text-xs sm:text-sm font-semibold"/>
                    <button type="button" data-action="toggle-pass-vis" data-target="inpLobbyPass2" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
                  </div>
                </div>`:''}
                ${UI.authMode==='register'&&CLOUD.inviteRequired!==false&&CLOUD.hasAnyUsers!==false?`<div class="min-w-0">
                  <label for="inpLobbyInvite" class="block text-[10px] font-bold t-mut mb-1">EINLADUNGSCODE</label>
                  <input id="inpLobbyInvite" type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="z. B. STURM-XXXX-XXXX" class="inp w-full py-2 px-2.5 text-xs sm:text-sm font-semibold font-mono"/>
                </div>`:''}
              </div>
              <div class="flex flex-wrap items-center ${UI.authMode==='register'?'justify-end':'justify-between'} gap-2">
                ${UI.authMode!=='register'?`<label class="inline-flex items-center gap-2 text-xs t-mut cursor-pointer select-none" data-tip="Speichert deine Sitzung per sicherem HttpOnly-Cookie für 30 Tage und verlängert sie bei aktiver Nutzung automatisch.">
                  <input id="chkLobbyRemember" type="checkbox" ${UI.authRememberMe!==false?'checked':''} class="rounded shrink-0"/>
                  <span>Angemeldet bleiben (30 Tage)</span>
                </label>`:''}
                ${UI.authMode==='register'
                  ?`<button type="submit" class="btn btn-ok py-1.5 px-4 text-xs font-bold">${icon('userPlus','w-3.5 h-3.5')}<span>Registrieren</span></button>`
                  :`<button type="submit" class="btn btn-pri py-1.5 px-4 text-xs font-bold">${icon('login','w-3.5 h-3.5')}<span>Anmelden</span></button>`}
              </div>
            </form>`}
            <div id="lobbyAuthErr" role="alert" aria-live="assertive" data-action="dismiss-lobby-auth-err" class="${UI.lobbyAuthError?'':'hidden '}st-alert-err flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer">
              <span id="lobbyAuthErrMsg" class="break-words">${esc(UI.lobbyAuthError||'')}</span>
              <button type="button" data-action="dismiss-lobby-auth-err" aria-label="Fehlermeldung schließen" class="btn btn-ghost !p-1 shrink-0">${icon('close','w-3.5 h-3.5')}</button>
            </div>
          </div>
        </div>
      </section>
    `:''}

    <!-- Kampagnen-Switcher-Strip -->
    <div data-lobby-camp-tabs="1" class="st-camp-strip">
      ${visibleCampaigns.map(c=>{
        const isAct=c.id===activeCampId;
        const cCnt=heroList.filter(ch=>getCharCampaignId(ch.id)===c.id&&isCharLobbyVisible(ch.id)).length;
        const isDef=c.id==='default';
        const label=isDef?(c.name||'Ohne Kampagne / Allgemein'):(c.name||'Kampagne');
        const dotCol=isHex(c.bgColor)?c.bgColor:(isHex(c.color)?c.color:'');
        const styleParts=[];
        if(isHex(c.bgColor)) styleParts.push(`border-color:color-mix(in srgb,${c.bgColor} ${isAct?'80%':'42%'},var(--bdr))`,isAct?`background:color-mix(in srgb,${c.bgColor} 22%,var(--surf2))`:'');
        const titleStyle=isHex(c.color)?`style="color:${esc(c.color)}"`:'';
        return `<a href="?lobby=1&amp;camp=${encodeURIComponent(c.id)}" data-action="select-campaign-tab" data-id="${esc(c.id)}" data-camp-tab="${esc(c.id)}" ${CLOUD.currentUser?`draggable="true" data-drag-camp="${esc(c.id)}"`:''} ${styleParts.filter(Boolean).length?`style="${styleParts.filter(Boolean).join(';')}"`:''} data-tip="${esc(label)} (${cCnt}) — Ziehen für eigene Reihenfolge" class="st-camp-pill${isAct?' is-active':''}">
          ${c.img?`<img src="${esc(c.img)}" alt="" class="w-4 h-4 rounded object-cover shrink-0"/>`:(isDef?icon('globe','w-3.5 h-3.5'):`<span class="sb-camp-dot" ${dotCol?`style="--camp-c:${esc(dotCol)}"`:''} aria-hidden="true"></span>`)}
          <span class="truncate max-w-[180px]" ${titleStyle}>${esc(label)}</span>
          <span class="st-camp-pill-cnt">${cCnt}</span>
        </a>`;
      }).join('')}
      ${CLOUD.currentUser&&visibleCampaigns.length>1?`<button type="button" data-action="open-camp-sort" aria-label="Kampagnen persönlich sortieren" data-tip="Eigene Kampagnen-Reihenfolge festlegen (gilt nur für dich)" class="st-camp-pill !border-dashed">${icon('sliders','w-3.5 h-3.5')}<span class="hidden sm:inline">Sortieren</span></button>`:''}
      ${CLOUD.isAdmin?`<button type="button" data-action="camp-new-open" class="st-camp-pill !border-dashed" data-tip="Neue Kampagne erstellen (Nur Admin)">${icon('plus','w-3.5 h-3.5')}<span>Kampagne</span></button>`:''}
    </div>

    <!-- Aktiver Kampagnen-Workspace -->
    <section class="card p-3.5 sm:p-5 space-y-3.5 min-w-0 max-w-full">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
        <div class="flex items-center gap-3 min-w-0">
          ${canManageActiveCamp
            ?`<button type="button" data-action="pick-camp-img" aria-label="${activeCamp?.img?'Kampagnenbild verwalten':'Kampagnenbild hochladen'}" data-tip="${activeCamp?.img?'Kampagnenbild verwalten':'Kampagnenbild hochladen'}" class="w-12 h-12 rounded-xl border bdr-line bg-[var(--surf2)] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-[var(--accB)] transition-colors">${activeCamp?.img?`<img src="${esc(activeCamp.img)}" alt="" class="w-full h-full object-cover"/>`:icon(isDefCamp?'globe':'campaigns','w-5 h-5 t-mut')}</button>`
            :`<div ${activeCamp?.img?'role="button" tabindex="0" data-action="pick-camp-img" aria-label="Kampagnenbild öffnen"':''} class="w-12 h-12 rounded-xl border bdr-line bg-[var(--surf2)] overflow-hidden flex items-center justify-center shrink-0 ${activeCamp?.img?'cursor-pointer':''}">${activeCamp?.img?`<img src="${esc(activeCamp.img)}" alt="" class="w-full h-full object-cover"/>`:icon(isDefCamp?'globe':'campaigns','w-5 h-5 t-mut')}</div>`}
          <div class="min-w-0 flex-1 space-y-0.5">
            <h2 class="text-base sm:text-lg font-extrabold tracking-tight truncate">${esc(activeCamp?.name||'Ohne Kampagne / Allgemein')}</h2>
            <p class="text-xs t-mut leading-snug">${esc(campMetaText)}</p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 sm:shrink-0">
          ${CLOUD.currentUser?`<a href="?lobby=1&amp;camp=${encodeURIComponent(activeCampId)}&amp;newchar=1" data-action="lobby-new-sheet" class="btn btn-ok py-1.5 px-3 text-xs">${icon('plus','w-3.5 h-3.5')}<span>Charakter</span></a>`:''}
          <a href="?karte=1${!isDefCamp?`&amp;camp=${encodeURIComponent(activeCampId)}`:''}" data-tip="Öffnet die Kampagnenkarte" class="btn btn-pri py-1.5 px-3 text-xs">${icon('map','w-3.5 h-3.5')}<span>Karte</span></a>
          ${canManageActiveCamp?`<button type="button" data-action="toggle-camp-drawer" aria-label="Kampagne verwalten" aria-expanded="${UI.campDrawerOpen?'true':'false'}" class="btn py-1.5 px-2.5 text-xs${UI.campDrawerOpen?' bdr-acc bg-acc-soft text-acc':''}">${icon('sliders','w-3.5 h-3.5')}<span class="hidden sm:inline">Verwalten</span></button>`:''}
          <button type="button" data-action="cloud-refresh-list" ${CLOUD.loading?'disabled':''} aria-label="Aktualisieren" data-tip="Liste vom Server aktualisieren" class="btn btn-ghost !w-[32px] !h-[32px] !p-0">${icon('refresh','w-4 h-4')}</button>
          <a href="${esc(lobbyUrl)}" data-action="copy-share-link" data-url="${esc(lobbyUrl)}" aria-label="Lobby-Link kopieren" data-tip="Lobby-Direktlink kopieren" class="btn btn-ghost !w-[32px] !h-[32px] !p-0">${icon('link','w-4 h-4')}</a>
        </div>
      </div>

      ${CLOUD.isAdmin&&!UI.campDrawerOpen&&(CLOUD.campAction==='new'||CLOUD.campAction==='rename')?`
        <div class="subcard p-2.5 flex flex-wrap items-center gap-2 min-w-0" style="border-color:var(--st-warn-b);background:var(--st-warn-s)">
          <span class="text-xs font-bold" style="color:var(--st-warn)">${CLOUD.campAction==='new'?'Neue Kampagne:':`Umbenennen:`}</span>
          <input id="inpCampaignName" type="text" value="${CLOUD.campAction==='rename'?esc(activeCamp?.name||''):''}" placeholder="Kampagnenname..." class="inp flex-1 min-w-[160px] py-1.5 px-2.5 text-xs font-semibold"/>
          <button type="button" data-action="${CLOUD.campAction==='new'?'camp-new-save':'camp-rename-save'}" class="btn btn-ok py-1.5 px-3 text-xs">${icon('save','w-3.5 h-3.5')}<span>Speichern</span></button>
          <button type="button" data-action="camp-action-cancel" class="btn btn-ghost py-1.5 px-2 text-xs">Abbruch</button>
        </div>
      `:''}

      ${CLOUD.currentUser&&CLOUD.newCharOpen?`
        <div class="subcard p-3.5 space-y-3 min-w-0" style="border-color:var(--st-ok-b);background:var(--st-ok-s)">
          <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <h3 class="text-sm font-bold" style="color:var(--st-ok)">Neuen Charakterbogen für „${esc(CLOUD.currentUser)}“ anlegen</h3>
            <div class="flex items-center gap-1.5 flex-wrap">
              ${renderNewCharModeTabsHtml()}
              <button type="button" data-action="create-user-char-cancel" aria-label="Abbrechen" class="btn btn-ghost !p-1">${icon('close','w-4 h-4')}</button>
            </div>
          </div>
          ${CLOUD.newCharMode==='import'
            ? renderNewCharImportBodyHtml({
                nameInputId:'inpNewCharName',
                campaignSelectHtml:`<label for="selNewCharCamp" class="block text-[11px] font-semibold t-mut mb-1">Kampagne</label><select id="selNewCharCamp" class="inp w-full py-1.5 px-2.5 text-sm font-medium">${creatableCamps.map(c=>`<option value="${esc(c.id)}" ${selNewCampId===c.id?'selected':''}>${c.id==='default'?'Ohne Kampagne / Allgemein':esc(c.name)}</option>`).join('')}</select>`,
                confirmAction:'create-user-char-confirm',
                hintText:hasSpecificCamp?'Wird als neuer, eigenständiger Bogen der gewählten Kampagne zugeordnet und erscheint auch auf deiner Startseite.':'Wird als neuer, eigenständiger Bogen deinem Account zugeordnet und erscheint in der Lobby sowie auf deiner Startseite.'
              })
            : `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
                <div class="lg:col-span-4 min-w-0">
                  <label class="block text-[11px] font-semibold t-mut mb-1">Charakter-Name</label>
                  <input id="inpNewCharName" type="text" value="${esc(CLOUD.newCharName||'')}" placeholder="z. B. Kaelen Sturmwind" class="inp w-full py-1.5 px-2.5 text-sm font-semibold"/>
                </div>
                <div class="lg:col-span-2 min-w-0">
                  <label class="block text-[11px] font-semibold t-mut mb-1">Volk</label>
                  <input id="inpNewCharAncestry" type="text" value="${esc(CLOUD.newCharAncestry||'')}" placeholder="Optional" class="inp w-full py-1.5 px-2.5 text-sm"/>
                </div>
                <div class="lg:col-span-2 min-w-0">
                  <label class="block text-[11px] font-semibold t-mut mb-1">Konzept</label>
                  <input id="inpNewCharConcept" type="text" value="${esc(CLOUD.newCharConcept||'')}" placeholder="Optional" class="inp w-full py-1.5 px-2.5 text-sm"/>
                </div>
                <div class="lg:col-span-4 min-w-0">
                  <label class="block text-[11px] font-semibold t-mut mb-1">Kampagne</label>
                  <select id="selNewCharCamp" class="inp w-full py-1.5 px-2.5 text-sm font-medium">
                    ${creatableCamps.map(c=>`<option value="${esc(c.id)}" ${selNewCampId===c.id?'selected':''}>${c.id==='default'?'Ohne Kampagne / Allgemein':esc(c.name)}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs t-mut">
                <span>${hasSpecificCamp?'Wird direkt der gewählten Kampagne zugeordnet und erscheint auch auf deiner Startseite.':'Wird deinem Account zugeordnet und erscheint in der Lobby sowie auf deiner Startseite.'}</span>
                <div class="flex flex-wrap items-center gap-2 shrink-0 ml-auto">
                  <button type="button" data-action="create-user-char-cancel" class="btn py-1.5 px-3 text-xs">Abbrechen</button>
                  <button type="button" data-action="create-user-char-confirm" data-open="0" class="btn py-1.5 px-3 text-xs font-bold">${icon('plus','w-3.5 h-3.5')}<span>Erstellen</span></button>
                  <button type="button" data-action="create-user-char-confirm" data-open="1" class="btn btn-ok py-1.5 px-3.5 text-xs font-bold">Erstellen &amp; öffnen</button>
                </div>
              </div>`}
        </div>
      `:''}

      ${CLOUD.error?`<div class="subcard space-y-2 text-xs" style="border-color:var(--st-warn-b);background:var(--st-warn-s)">
        <div class="font-bold" style="color:var(--st-warn)">Hinweis zur Server-Verbindung</div>
        <p class="t-mut">${esc(CLOUD.error)}</p>
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input id="inpCloudServerUrl" type="text" value="${esc(CLOUD.serverUrl)}" placeholder="https://dein-projektname.netlify.app (leer auf Netlify)" class="inp flex-1 text-xs"/>
          <button type="button" data-action="save-cloud-url" class="btn btn-pri py-1 px-3 text-xs shrink-0">Verbinden</button>
        </div>
      </div>`:''}

      <!-- Sub-Tabbar -->
      <nav class="st-subtabs" role="tablist" aria-label="Kampagnen-Bereiche">
        <button type="button" role="tab" aria-selected="${effTab==='chars'?'true':'false'}" data-action="set-lobby-tab" data-tab="chars" class="st-subtab${effTab==='chars'?' is-active':''}">${icon('users','w-3.5 h-3.5')}<span>Charaktere</span><span class="st-count-pill">${visibleList.length}</span></button>
        ${showNpcTab?`<button type="button" role="tab" aria-selected="${effTab==='npcs'?'true':'false'}" data-action="set-lobby-tab" data-tab="npcs" class="st-subtab${effTab==='npcs'?' is-active':''}">${icon('npc','w-3.5 h-3.5')}<span>NSCs</span><span class="st-count-pill">${canCampNpcs?campActiveNpcs.length:allLibCnt}</span>${campDiceVisCnt>0?'<span class="st-subtab-dot" title="NSCs im Würfelassistent sichtbar"></span>':''}</button>`:''}
        ${canReadPublicNotes?`<button type="button" role="tab" aria-selected="${effTab==='notes'?'true':'false'}" data-action="set-lobby-tab" data-tab="notes" class="st-subtab${effTab==='notes'?' is-active':''}">${icon('notes','w-3.5 h-3.5')}<span>Notizen</span><span class="st-count-pill">${allPublicPages.length}</span></button>`:''}
        <button type="button" role="tab" aria-selected="${effTab==='dice'?'true':'false'}" data-action="set-lobby-tab" data-tab="dice" class="st-subtab${effTab==='dice'?' is-active':''}">${icon('liveDice','w-3.5 h-3.5')}<span>Live-Würfel</span><span data-live-dice-cnt="1" class="st-count-pill">${esc(campLiveCnt||'0')}</span></button>
      </nav>

      <!-- Aktiver Sub-Tab-Inhalt -->
      <div class="min-w-0">${tabBodyHtml}</div>
    </section>
  </div>`;
}

export function renderCampaignDrawerMountHtml(){
  if(!UI.inLobby||UI.sheetLoaded||!UI.campDrawerOpen||!CLOUD.currentUser) return '';
  const regUsers=Object.keys(CLOUD.registry.users||{}).sort((a,b)=>a.localeCompare(b,'de'));
  const allCampaigns=getCampaigns();
  const knownUsers=sortAlpha([
    ...regUsers,
    ...Object.values(CLOUD.registry.claims||{}),
    ...allCampaigns.flatMap(c=>c.allowedUsers||[]),
    ...(CLOUD.currentUser?[CLOUD.currentUser]:[])
  ]);
  const visibleCampaigns=getAccessibleCampaigns(CLOUD.currentUser);
  const activeCamp=visibleCampaigns.find(c=>c.id===CLOUD.activeCampaignId)||visibleCampaigns[0]||allCampaigns[0];
  if(!activeCamp||!(CLOUD.isAdmin||canManageCampaign(activeCamp))) return '';
  const activeCampId=activeCamp.id;
  const campAllowedUsers=Array.isArray(activeCamp.allowedUsers)?activeCamp.allowedUsers:[];
  const availCampUsers=knownUsers.filter(u=>!campAllowedUsers.some(au=>au.toLowerCase()===u.toLowerCase()));
  const campGmUsers=Array.isArray(activeCamp.gmUsers)?activeCamp.gmUsers:[];
  const availCampGMs=knownUsers.filter(u=>!campGmUsers.some(g=>g.toLowerCase()===u.toLowerCase()));
  const heroList=CLOUD.list.filter(ch=>ch&&!isEnemySheet(ch.id));
  const campCharList=heroList.filter(ch=>getCharCampaignId(ch.id)===activeCampId&&isCharLobbyVisible(ch.id));
  return renderCampaignDrawerHtml(activeCamp, campCharList, campGmUsers, availCampGMs, campAllowedUsers, availCampUsers);
}

export function refreshLobbyCharsGridDOM(){
  const grid=document.querySelector('[data-lobby-chars-grid]');
  if(!grid) return;
  const visibleCampaigns=getAccessibleCampaigns(CLOUD.currentUser);
  const activeCamp=visibleCampaigns.find(c=>c.id===CLOUD.activeCampaignId)||visibleCampaigns[0]||getCampaigns()[0];
  grid.innerHTML=renderLobbyCharsGridInnerHtml(activeCamp);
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

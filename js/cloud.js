import {
  SYSTEM_ICON_DEFS, REGISTRY_ID, LIBRARY_ID, REPO_LIBRARY_URL, PWLIB_CACHE_KEY, PATCHNOTES_ID, PATCHNOTES_CACHE_KEY, FEEDBACK_ID, FEEDBACK_CACHE_KEY, DEF_FB_FOLDERS, ICON_STORE_ID, CUSTOM_ICONS_CACHE_KEY, TOKEN_MARKERS_STORE_ID, TOKEN_MARKERS_CACHE_KEY, CLOUD_SYNC_DEBOUNCE_MS, CLOUD_SYNC_RETRY_DELAYS, CLOUD_SYNC_KEEPALIVE_LIMIT, POWER_PACK_SCHEMA, DEFAULT_TOKEN_MARKERS, SPECIAL_NEUTRALIZED_MARKER_ID
} from './constants.js';
import {
  $, uid, stamp, esc, clone, toInt, fmtSign, sortAlpha, stripHtml, toRtfHtml, simpleHash, fastHash2, safeStorageSet, warnCatch, safeImgUrl
} from './utils.js';
import {
  hooks
} from './ui-hooks.js';
import { icon } from './icons.js';
import {
  defaultState, setS, normalizeCampaigns, normalizeEnemyMeta, normalizeEnemyFolders, normalizeInitiativeState, mergeThemePrefs, migrateUserLocalBgMap, sanitizeThemePrefsForRegistry, getCampaigns, getActiveCampaigns, setActiveCampaign, isGlobalGM, canManageCampaign, getGmManageableCampaigns, canManageIconsOrMarkers, canToggleEnemyStatus, canClearLiveDice, getCreatableCampaigns, ensureUserRecord, ensureAllRegistryUsers, findUserKeyByName, renderUserNamePill, saveRegistryLocal, saveDiceFeedLocal, saveSecretRollsLocal, getActiveLiveCampaignId, getRollVisibleCampaignIds, getInitiativeCampaignsForChar, getCampaignFilteredDiceFeed, captureScrollState, restoreScrollState, toast, hasNiceRoll, triggerNiceEasterEgg, normalizeForeignSheet, normCustomStatusDefs, normWoundsList, mergeLoaded, validateImportedCharacterJson, generateUniqueCharId, prepareImportedCharacterData, resetNewCharDraft, saveLastActiveTab, getSavedTabForChar, save, flushPendingSave, applySessionTheme, syncPalDraftFromSlot, applyTheme, CUSTOM_ICONS, TOKEN_MARKERS, getSheetActiveStatuses, getBaseForm, getActiveForm, isAlternateFormActive, S, D, CN, LD, INI, FBW, isMobileLayout, UI, LIVE_TAB_ID, PATCHNOTES, FEEDBACK, CLOUD, CLOUD_SYNC, PWLIB, getCharOwner, getCharCampaignId, canManageChar, isEnemySheet, getEnemyMeta, canManageEnemySheet, canViewEnemySheet, canSeeEnemyInDice
} from './state.js';
import {
  invalidateModsCache, withPoolSync, calcActiveMods, importPowerPackIntoSheet, getLpMax, getMlpMax, getLpRegen, getMlpRegen, getIniTot, getApMax, getMapMax, getCresMax, getExtraSecMax
} from './calc.js';
import { applyUserAccountFields, mergeAccountRegistry, markCharPrivate, markCharLobbyVisible, dropCharAccountMeta } from './account.js';

let cloudSyncTimer=null, liveDiceES=null, liveDiceBC=null, liveDiceTopicCur='', liveDicePollTimer=null, liveFocusListenersBound=false, registryPushInFlight=0, registryPushQueued=false, registryPushQueuedAllowCampDel=false, lastRegistryPushMs=0, registryPullFlight=null, lastRegistryPullMs=0;
let pwLibFetchPromise=null;
const LIVE_EVENT_TYPES=new Set([
  'campnote_live','clear_dice','duel_challenge','duel_response','duel_cancel',
  'combat_damage_offer','combat_damage_applied','status_offer','status_applied_sync','initiative_live','initiative_live_ping','initiative_char_sync',
  'enemy_meta_live','sheet_trash_live','sheet_archive_live','char_lobby_live','campaigns_live','map_op','map_active','map_assign','map_presence','map_watch','map_rtc','sheet_presence','resource_live',
  'status_live','custom_icons_live','token_markers_live','sheet_room','sheet_locus'
]);
const liveMapListeners=new Set();
export function onLiveMapEvent(fn){
  if(typeof fn!=='function') return ()=>{};
  liveMapListeners.add(fn);
  return ()=>liveMapListeners.delete(fn);
}
function emitLiveMap(raw){
  liveMapListeners.forEach(fn=>{try{fn(raw);}catch(e){}});
}

let lastOpenSheetLiveCharId='';
let lastOpenSheetLiveRev=0;
let openSheetLiveRefreshInFlight=false;

export function isOpenSheetMatching(cid){
  const id=String(cid||'').trim();
  return Boolean(id&&!UI.inLobby&&!UI.inHome&&!UI.mapOpen&&UI.sheetLoaded&&S?.charId&&S.charId===id);
}
export function isEditableOpenSheet(cid){
  return Boolean(isOpenSheetMatching(cid)&&!CLOUD.viewingRemote);
}
function noteOpenSheetLiveRev(cid, rev){
  const id=String(cid||'').trim();
  const r=Math.max(0,toInt(rev,0));
  if(!id) return;
  if(lastOpenSheetLiveCharId!==id){
    lastOpenSheetLiveCharId=id;
    lastOpenSheetLiveRev=r;
  }else if(r>lastOpenSheetLiveRev){
    lastOpenSheetLiveRev=r;
  }
  if(isOpenSheetMatching(id)&&r>toInt(S._liveRev,0)){
    S._liveRev=r;
  }
}
function utf8ByteLength(str){
  const s=String(str||'');
  try{ return new TextEncoder().encode(s).length; }catch(e){ return s.length*2; }
}
function mergeCustomStatusDefsList(existing, incoming, partial=false){
  const inc=normCustomStatusDefs(incoming);
  if(!partial) return inc;
  const base=normCustomStatusDefs(existing);
  const byKey=new Map(base.map(d=>[d.k,d]));
  inc.forEach(d=>{ if(d&&d.k) byKey.set(d.k,d); });
  return [...byKey.values()];
}
function mergeActiveFxList(existing, incoming, { partial=false, removedKeys=[] }={}){
  const inc=Array.isArray(incoming)?clone(incoming):[];
  if(!partial) return inc;
  const rmSet=new Set((Array.isArray(removedKeys)?removedKeys:[]).map(k=>String(k||'').trim()).filter(Boolean));
  const cur=(Array.isArray(existing)?existing:[]).filter(fx=>{
    if(!fx) return false;
    if(rmSet.size&&Array.isArray(fx.statusEffects)&&fx.statusEffects.some(se=>se&&rmSet.has(String(se.k||'')))) return false;
    return true;
  });
  inc.forEach(nf=>{
    if(!nf) return;
    const pid=String(nf.powerId||'').trim();
    const idx=pid?cur.findIndex(x=>x&&x.powerId===pid&&x.kind===nf.kind):-1;
    if(idx>=0) cur[idx]=nf;
    else cur.push(nf);
  });
  return cur;
}
function prependChronicleLogIfNew(sheet, text, ts){
  const clean=String(text||'').trim();
  if(!clean||!sheet) return false;
  if(!Array.isArray(sheet.chronicleLog)) sheet.chronicleLog=[];
  const head=sheet.chronicleLog[0];
  if(head&&String(head.text||'').trim()===clean) return false;
  sheet.chronicleLog.unshift({id:uid(),ts:ts||stamp(),text:clean});
  if(sheet.chronicleLog.length>300) sheet.chronicleLog.length=300;
  return true;
}
export function getSheetAuthHeaders(extra={}){
  return { Accept:'application/json', ...extra };
}
export async function refreshOpenSheetLiveState(force=false){
  if(!CLOUD.currentUser) return false;
  if(openSheetLiveRefreshInFlight) return false;
  if(!isOpenSheetMatching(S?.charId)) return false;
  if(!force&&(CLOUD_SYNC.dirty||CLOUD_SYNC.inFlight||CLOUD_SYNC.debounceTimer!==null)) return false;
  const cid=String(S.charId||'').trim();
  openSheetLiveRefreshInFlight=true;
  try{
    const res=await fetchJsonNoStore(`${getCloudEndpoint()}?id=${encodeURIComponent(cid)}`,{headers:getSheetAuthHeaders()});
    if(!res.ok) return false;
    const data=await res.json().catch(()=>null);
    if(!data||typeof data!=='object'||data.error) return false;
    if(!isOpenSheetMatching(cid)) return false;
    if(CLOUD_SYNC.dirty||CLOUD_SYNC.inFlight||CLOUD_SYNC.debounceTimer!==null) return false;
    const remoteRev=Math.max(toInt(data._liveRev,0),toInt(data._summary?.liveRev,0));
    const localRev=lastOpenSheetLiveCharId===cid?lastOpenSheetLiveRev:toInt(S._liveRev,0);
    if(!force&&(!remoteRev||remoteRev<=localRev)) return false;
    let changed=false;
    if(data.secondary&&typeof data.secondary==='object'&&S.secondary){
      ['lpCurrent','mlpCurrent','apCurrent','mapCurrent'].forEach(k=>{
        if(data.secondary[k]!==undefined&&data.secondary[k]!==null){
          const v=toInt(data.secondary[k],S.secondary[k]);
          if(toInt(S.secondary[k],v)!==v){ S.secondary[k]=v; changed=true; }
        }
      });
    }
    if(data.customRes&&S.customRes&&data.customRes.current!==undefined){
      const cv=toInt(data.customRes.current,S.customRes.current);
      if(toInt(S.customRes.current,cv)!==cv){ S.customRes.current=cv; changed=true; }
    }
    if(Array.isArray(data.extraSecList)&&Array.isArray(S.extraSecList)){
      data.extraSecList.forEach(rx=>{
        if(!rx||!rx.id) return;
        const loc=S.extraSecList.find(x=>x&&String(x.id)===String(rx.id));
        if(loc&&rx.current!==undefined){
          const nv=toInt(rx.current,loc.current);
          if(toInt(loc.current,nv)!==nv){ loc.current=nv; changed=true; }
        }
      });
    }
    const roomOwnsStatus = Boolean(hooks.sheetRoomIsActive?.());
    if (!roomOwnsStatus && data.statusEffects && typeof data.statusEffects === 'object') {
      const prevStSig=JSON.stringify(S.statusEffects||{});
      const nextSt=clone(data.statusEffects);
      if(JSON.stringify(nextSt)!==prevStSig){
        S.statusEffects=nextSt;
        changed=true;
      }
    }
    if (!roomOwnsStatus && Array.isArray(data.customStatusDefs)) {
      const nextDefs=normCustomStatusDefs(data.customStatusDefs);
      if(JSON.stringify(nextDefs)!==JSON.stringify(S.customStatusDefs||[])){
        S.customStatusDefs=nextDefs;
        changed=true;
      }
    }
    if(Array.isArray(data.activeFx)){
      const nextFx=clone(data.activeFx);
      if(JSON.stringify(nextFx)!==JSON.stringify(S.activeFx||[])){
        S.activeFx=nextFx;
        changed=true;
      }
    }
    if(Array.isArray(data.wounds)){
      const nextW=normWoundsList(data.wounds);
      if(JSON.stringify(nextW)!==JSON.stringify(S.wounds||[])){
        S.wounds=nextW;
        changed=true;
      }
    }
    if(Array.isArray(data.chronicleLog)&&data.chronicleLog.length){
      if(!Array.isArray(S.chronicleLog)) S.chronicleLog=[];
      const seenIds=new Set(S.chronicleLog.map(x=>String(x?.id||'')));
      const freshLogs=data.chronicleLog.slice(0,12).filter(x=>x&&x.id&&!seenIds.has(String(x.id)));
      if(freshLogs.length){
        S.chronicleLog=[...clone(freshLogs),...S.chronicleLog].slice(0,300);
        changed=true;
      }
    }
    noteOpenSheetLiveRev(cid,remoteRev);
    if(changed){
      invalidateModsCache(S);
      save(false);
      hooks.syncLiveCalculations?.(true);
      hooks.renderHeader?.();
      hooks.renderMain?.();
      if(D.open) hooks.renderDice?.();
      hooks.syncOwnCharToInitiative?.(S);
    }
    return changed;
  }catch(e){
    return false;
  }finally{
    openSheetLiveRefreshInFlight=false;
  }
}

const SHEET_PRESENCE_TTL_MS=45000;
const sheetPresByChar=new Map();
let activeSheetPresCharId='';
let sheetPresTimer=0;
let sheetPresCleanTimer=0;
let sheetPresBound=false;
let sheetPresMobOpen=false;

function sheetPresActorName(){
  return String(CLOUD.currentUser||(CLOUD.isAdmin?'Admin':'')).trim().slice(0,48);
}
function sheetPresAvatar(name){
  const uk=findUserKeyByName?.(name);
  const src=uk&&CLOUD.registry?.users?.[uk]?.avatar?String(CLOUD.registry.users[uk].avatar):'';
  return safeImgUrl(src);
}
function pruneSheetPresMap(charId){
  const map=sheetPresByChar.get(charId);
  if(!map) return [];
  const now=Date.now();
  const list=[];
  for(const [k,rec] of map.entries()){
    if(!rec) { map.delete(k); continue; }
    let latest=0;
    if(rec.tabs&&rec.tabs.size){
      for(const [tid,ts] of rec.tabs.entries()){
        if(now-ts>SHEET_PRESENCE_TTL_MS) rec.tabs.delete(tid);
        else if(ts>latest) latest=ts;
      }
      if(!rec.tabs.size&&now-(rec.at||0)>SHEET_PRESENCE_TTL_MS){ map.delete(k); continue; }
    }else if(now-(rec.at||0)>SHEET_PRESENCE_TTL_MS){
      map.delete(k);
      continue;
    }
    const at=Math.max(latest,rec.at||0);
    if(now-at>SHEET_PRESENCE_TTL_MS){ map.delete(k); continue; }
    list.push({ key:k, user:rec.user||k, at });
  }
  list.sort((a,b)=>String(a.user).localeCompare(String(b.user),'de'));
  return list;
}
function applyServerSheetPresence(charId,list){
  if(!charId||!Array.isArray(list)) return;
  const now=Date.now();
  const prev=sheetPresByChar.get(charId)||new Map();
  const next=new Map();
  list.forEach(item=>{
    const key=String(item?.key||item?.user||'').trim().toLowerCase();
    const user=String(item?.user||key).trim();
    if(!key||!user) return;
    const prevRec=prev.get(key);
    const tabs=prevRec?.tabs instanceof Map?new Map(prevRec.tabs):new Map();
    const at=Math.max(toInt(item?.at,now),prevRec?.at||0);
    next.set(key,{ user, at, tabs });
  });
  sheetPresByChar.set(charId,next);
}
function handleIncomingSheetPresence(msg){
  const charId=String(msg?.charId||'').trim();
  const user=String(msg?.user||'').trim();
  const key=user.toLowerCase();
  if(!charId||!key) return;
  const tabId=String(msg?.tabId||msg?.senderTabId||'tab').trim();
  const op=String(msg?.op||'ping');
  const now=Date.now();
  let map=sheetPresByChar.get(charId);
  if(!map){ map=new Map(); sheetPresByChar.set(charId,map); }
  if(op==='leave'){
    const rec=map.get(key);
    if(rec){
      if(rec.tabs instanceof Map){
        rec.tabs.delete(tabId);
        if(!rec.tabs.size) map.delete(key);
      }else{
        map.delete(key);
      }
    }
  }else{
    const rec=map.get(key)||{ user, at:now, tabs:new Map() };
    rec.user=user;
    rec.at=now;
    if(!(rec.tabs instanceof Map)) rec.tabs=new Map();
    rec.tabs.set(tabId,now);
    map.set(key,rec);
  }
  if(charId===activeSheetPresCharId) updateSheetPresenceDOM();
}
export function getOtherSheetViewers(charId=S?.charId){
  if(!charId) return [];
  const meKey=sheetPresActorName().toLowerCase();
  return pruneSheetPresMap(charId)
    .filter(x=>!meKey||x.key!==meKey)
    .map(x=>({ ...x, avatar:sheetPresAvatar(x.user), letter:String(x.user||'?').slice(0,1).toUpperCase() }));
}
export function updateSheetPresenceDOM(){
  const host=$('sheetPresenceMount');
  if(!host) return;
  const charId=!UI.inLobby&&!UI.inHome&&!UI.mapOpen&&UI.sheetLoaded?String(S?.charId||''):'';
  const others=charId?getOtherSheetViewers(charId):[];
  if(!others.length){
    sheetPresMobOpen=false;
    host.hidden=true;
    if(host.innerHTML) host.innerHTML='';
    return;
  }
  host.hidden=false;
  const miniAva=(u)=>u.avatar
    ?`<img src="${esc(u.avatar)}" alt="" class="sheet-pres-ava"/>`
    :`<span class="sheet-pres-ava sheet-pres-init" aria-hidden="true">${esc(u.letter)}</span>`;
  if(others.length===1){
    const u=others[0];
    host.innerHTML=`<div class="sheet-pres-pill" title="${esc(u.user)} hat diesen Charakterbogen gerade geöffnet"><span class="sheet-pres-dot" aria-hidden="true"></span>${miniAva(u)}<span class="sheet-pres-txt"><strong>${esc(u.user)}</strong> hat den Bogen geöffnet</span></div>`;
    return;
  }
  const names=others.map(u=>u.user).join(', ');
  const chips=others.map(u=>`<span class="sheet-pres-chip">${miniAva(u)}<span>${esc(u.user)}</span></span>`).join('');
  host.innerHTML=`<div class="sheet-pres-pill" title="${esc(names)} haben diesen Charakterbogen gerade geöffnet"><span class="sheet-pres-dot" aria-hidden="true"></span><span class="sheet-pres-txt sheet-pres-desk"><strong>${esc(names)}</strong> haben den Bogen geöffnet</span><button type="button" data-action="toggle-sheet-presence" aria-expanded="${sheetPresMobOpen?'true':'false'}" class="sheet-pres-mob-btn"><strong>${others.length} Nutzer</strong> im Bogen ${sheetPresMobOpen?'▴':'▾'}</button></div>${sheetPresMobOpen?`<div class="sheet-pres-pop">${chips}</div>`:''}`;
}
export function toggleSheetPresenceDetails(){
  sheetPresMobOpen=!sheetPresMobOpen;
  updateSheetPresenceDOM();
}
async function sendSheetPresence(charId,op='ping',{ keepalive=false }={}){
  const cid=String(charId||'').trim();
  if(!cid||cid.startsWith('_')) return;
  const actorUser=sheetPresActorName();
  if(!actorUser&&op!=='get') return;
  if(actorUser&&(op==='ping'||op==='leave')){
    sendLiveBroadcast({ type:'sheet_presence', charId:cid, user:actorUser, tabId:LIVE_TAB_ID, op, tsMs:Date.now(), senderTabId:LIVE_TAB_ID });
  }
  const payload=JSON.stringify({ action:'sheetPresence', charId:cid, op, tabId:LIVE_TAB_ID });
  try{
    if(keepalive){
      cloudFetch(getCloudEndpoint(),{ method:'POST', headers:{'Content-Type':'application/json'}, body:payload, keepalive:true }).catch(()=>{});
      return;
    }
    const res=await fetchJsonNoStore(getCloudEndpoint(),{ method:'POST', headers:{'Content-Type':'application/json'}, body:payload });
    if(!res.ok) return;
    const data=await res.json().catch(()=>null);
    if(data?.ok&&Array.isArray(data.presence)){
      applyServerSheetPresence(cid,data.presence);
      if(cid===activeSheetPresCharId) updateSheetPresenceDOM();
    }
  }catch(e){}
}
export function stopSheetPresence({ keepalive=false }={}){
  const prev=activeSheetPresCharId;
  activeSheetPresCharId='';
  sheetPresMobOpen=false;
  if(sheetPresTimer){ clearInterval(sheetPresTimer); sheetPresTimer=0; }
  if(sheetPresCleanTimer){ clearInterval(sheetPresCleanTimer); sheetPresCleanTimer=0; }
  if(prev) sendSheetPresence(prev,'leave',{ keepalive });
  updateSheetPresenceDOM();
}
function bindSheetPresenceListeners(){
  if(sheetPresBound||typeof window==='undefined') return;
  sheetPresBound=true;
  const leaveNow=()=>{ if(activeSheetPresCharId) sendSheetPresence(activeSheetPresCharId,'leave',{ keepalive:true }); };
  window.addEventListener('pagehide',leaveNow);
  window.addEventListener('beforeunload',leaveNow);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&activeSheetPresCharId) sendSheetPresence(activeSheetPresCharId,'ping');
  });
}
export function syncSheetPresenceLifecycle(){
  const onSheet=Boolean(!UI.inLobby&&!UI.inHome&&!UI.mapOpen&&UI.sheetLoaded&&S?.charId&&!String(S.charId).startsWith('_'));
  if(!onSheet){
    hooks.stopSheetRoom?.();
    if(activeSheetPresCharId) stopSheetPresence();
    else updateSheetPresenceDOM();
    return;
  }
  const cid=String(S.charId);
  bindSheetPresenceListeners();
  if(activeSheetPresCharId!==cid){
    const prev=activeSheetPresCharId;
    activeSheetPresCharId=cid;
    sheetPresMobOpen=false;
    if(prev) sendSheetPresence(prev,'leave',{ keepalive:true });
    sendSheetPresence(cid,'ping');
    if(sheetPresTimer) clearInterval(sheetPresTimer);
    sheetPresTimer=setInterval(()=>{
      if(!document.hidden&&activeSheetPresCharId) sendSheetPresence(activeSheetPresCharId,'ping');
    },15000);
    if(sheetPresCleanTimer) clearInterval(sheetPresCleanTimer);
    sheetPresCleanTimer=setInterval(()=>{
      if(activeSheetPresCharId) updateSheetPresenceDOM();
    },10000);
  }
  hooks.syncSheetRoom?.(cid, !CLOUD.viewingRemote && canWriteCurrentSheetToCloud());
  updateSheetPresenceDOM();
}
const TRASH_OVERRIDE_TTL_MS=25000;
const recentTrashOverrides=new Map();
const ARCHIVE_OVERRIDE_TTL_MS=20000;
const recentArchiveOverrides=new Map();
let lastSessionExpiredNotifyMs=0;
let lastAuthRefreshMs=0;
let sessionVerifyInFlight=null;
const AUTH_REFRESH_INTERVAL_MS=6*60*60*1000;
export async function verifySessionBeforeExpire(){
  if(!CLOUD.currentUser) return false;
  if(sessionVerifyInFlight) return sessionVerifyInFlight;
  const now=Date.now();
  if(now-lastSessionExpiredNotifyMs<3000) return true;
  sessionVerifyInFlight=(async()=>{
    try{
      const res=await callAuthApi('me');
      if(res.offline||res.status>=500||!res.data||typeof res.data!=='object'){
        return true;
      }
      if(res.ok&&res.data.authenticated===true){
        applyAuthSessionState(res.data);
        lastAuthRefreshMs=Date.now();
        return true;
      }
      if(res.ok&&res.data.authenticated===false){
        lastSessionExpiredNotifyMs=Date.now();
        hooks.onSessionExpired?.();
        return false;
      }
      return true;
    }finally{
      sessionVerifyInFlight=null;
    }
  })();
  return sessionVerifyInFlight;
}
export const cloudFetch=async (url,opts={})=>{
  const res=await fetch(url,{credentials:'include',...opts});
  if(res&&res.status===401&&CLOUD.currentUser&&!String(url||'').includes('/.netlify/functions/auth')){
    verifySessionBeforeExpire();
  }
  return res;
};
const fetchJsonNoStore=(url,opts={})=>cloudFetch(url,{cache:'no-store',...opts,headers:{'Accept':'application/json',...(opts.headers||{})}});
function pruneTrashOverrides(){
  const now=Date.now();
  for(const [k,v] of recentTrashOverrides.entries()){
    if(!v||now-toInt(v.tsMs,0)>TRASH_OVERRIDE_TTL_MS) recentTrashOverrides.delete(k);
  }
}
function recordTrashOverride(charId,status,item=null){
  const cid=String(charId||'').trim();
  if(!cid) return;
  recentTrashOverrides.set(cid,{status,item:item?clone(item):null,tsMs:Date.now()});
}
function pruneArchiveOverrides(){
  const now=Date.now();
  for(const [k,v] of recentArchiveOverrides.entries()){
    if(!v||now-toInt(v.tsMs,0)>ARCHIVE_OVERRIDE_TTL_MS) recentArchiveOverrides.delete(k);
  }
}
function recordArchiveOverride(charId,status,item=null){
  const cid=String(charId||'').trim();
  if(!cid) return;
  recentArchiveOverrides.set(cid,{status,item:item?clone(item):null,tsMs:Date.now()});
}
function dropCharActiveOrderAndLobby(charId){
  const cid=String(charId||'').trim();
  if(!cid||!CLOUD.registry) return;
  if(CLOUD.registry.charLobby) delete CLOUD.registry.charLobby[cid];
  Object.values(CLOUD.registry.users||{}).forEach(rec=>{
    if(rec&&Array.isArray(rec.charOrder)) rec.charOrder=rec.charOrder.filter(id=>id!==cid);
  });
}
const STATUS_LIVE_OVERRIDE_TTL_MS=12000;
const recentStatusOverrides=new Map();
function statusListSig(arr){
  if(!Array.isArray(arr)||!arr.length) return '';
  return arr
    .filter(x=>x&&x.k)
    .map(x=>`${String(x.k)}:${Math.max(1,toInt(x.stacks,1))}:${String(x.name||'')}:${String(x.icon||'')}`)
    .sort()
    .join('|');
}
function pruneStatusOverrides(){
  const now=Date.now();
  for(const [k,v] of recentStatusOverrides.entries()){
    if(!v||now-toInt(v.tsMs,0)>STATUS_LIVE_OVERRIDE_TTL_MS) recentStatusOverrides.delete(k);
  }
}
export function recordLiveStatusOverride(charId,activeStatuses,tsMs=Date.now()){
  const cid=String(charId||'').trim();
  if(!cid||!Array.isArray(activeStatuses)) return false;
  const ts=toInt(tsMs,Date.now())||Date.now();
  const prev=recentStatusOverrides.get(cid);
  if(prev&&ts<toInt(prev.tsMs,0)) return false;
  const copy=clone(activeStatuses);
  recentStatusOverrides.set(cid,{activeStatuses:copy,sig:statusListSig(copy),tsMs:ts});
  const li=(CLOUD.list||[]).find(c=>c&&c.id===cid);
  if(li) li.activeStatuses=copy;
  return true;
}
export function getLiveStatusOverride(charId){
  const cid=String(charId||'').trim();
  if(!cid) return null;
  const ov=recentStatusOverrides.get(cid);
  if(!ov) return null;
  if(Date.now()-toInt(ov.tsMs,0)>STATUS_LIVE_OVERRIDE_TTL_MS){
    recentStatusOverrides.delete(cid);
    return null;
  }
  return ov.activeStatuses;
}
function normalizeLobbySummaryItem(rawItem,validCampIds){
  if(!rawItem||typeof rawItem!=='object'||!rawItem.id) return null;
  const ch=clone(rawItem);
  const cid=String(ch.id).trim();
  if(!cid) return null;
  const activeCampIds=new Set(getActiveCampaigns().map(c=>c.id));
  if(ch.owner&&CLOUD.registry.claims[cid]===undefined) CLOUD.registry.claims[cid]=ch.owner;
  if(CLOUD.registry.charCampaigns[cid]===undefined){
    CLOUD.registry.charCampaigns[cid]=String(ch.campaignId||ch._summary?.campaignId||'default').trim()||'default';
  }
  const rawCamp=String(CLOUD.registry.charCampaigns[cid]||ch.campaignId||'default').trim()||'default';
  const effCamp=activeCampIds.has(rawCamp)?rawCamp:'default';
  ch.campaignId=effCamp;
  CLOUD.registry.charCampaigns[cid]=effCamp;
  const isEnemy=Boolean(ch.sheetType==='enemy'||ch._summary?.sheetType==='enemy'||CLOUD.registry.enemyMeta?.[cid]);
  if(isEnemy){
    ch.sheetType='enemy';
    const regEm=CLOUD.registry.enemyMeta?.[cid];
    const blobEm=(ch.enemyMeta&&typeof ch.enemyMeta==='object')?ch.enemyMeta:(ch._summary?.enemyMeta||null);
    const chosenEm=(regEm&&(!blobEm||toInt(regEm.updatedAtMs,0)>=toInt(blobEm.updatedAtMs,0)))?regEm:(blobEm||regEm);
    const normEm=normalizeEnemyMeta(chosenEm,validCampIds);
    if(!CLOUD.registry.enemyMeta||typeof CLOUD.registry.enemyMeta!=='object') CLOUD.registry.enemyMeta={};
    CLOUD.registry.enemyMeta[cid]=normEm;
    ch.enemyMeta=clone(normEm);
  }else{
    ch.sheetType='character';
  }
  return ch;
}
function upsertLobbyListItem(rawItem){
  if(!rawItem||!rawItem.id) return;
  const validCampIds=new Set(getCampaigns().map(c=>c.id));
  const norm=normalizeLobbySummaryItem(rawItem,validCampIds);
  if(!norm) return;
  const next=(CLOUD.list||[]).filter(c=>c&&c.id!==norm.id);
  next.push(norm);
  next.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
  CLOUD.list=next;
}
function removeLobbyListItem(charId){
  const cid=String(charId||'').trim();
  if(!cid) return;
  CLOUD.list=(CLOUD.list||[]).filter(c=>c&&c.id!==cid);
}
function refreshUIAfterSheetListChange(){
  if(UI.inLobby||UI.inHome){
    hooks.renderHeader?.();
    hooks.renderMain?.();
  }else if(UI.sheetLoaded){
    hooks.renderHeader?.();
  }
  if(UI.modal==='adminPanel'||UI.modal==='userProfile') hooks.renderModal?.();
  if(D.open) hooks.renderDice?.();
  if(INI.open||UI.inLobby) hooks.updateInitiativeUI?.();
}
export function getSecretRollCampaignId(campId=''){
  return String(campId||'').trim()||hooks.getActiveDiceCampaignId?.()||getActiveLiveCampaignId();
}
export function canUseSecretRolls(campId=''){
  if(CLOUD.isAdmin) return true;
  const cid=getSecretRollCampaignId(campId);
  return Boolean(cid&&cid!=='default'&&canManageCampaign(cid));
}
export const isSecretRollActive = (campId='') => Boolean(canUseSecretRolls(campId) && D.secretMode);
export const getLiveDiceTopic=()=>{
  if(!CLOUD.currentUser||CLOUD.liveRelayEnabled===false) return '';
  const t=String(CLOUD.liveDiceTopic||'').trim();
  return /^st_live_[A-Za-z0-9_-]{43}$/.test(t)?t:'';
};
export function mergeDiceFeeds(incArr,clearedAt=0,clearedByCamp=null,saveLocal=true){
  const clr=Math.max(toInt(CLOUD.registry?.diceClearedAt,0),toInt(clearedAt,0));
  if(clr>toInt(CLOUD.registry?.diceClearedAt,0)) CLOUD.registry.diceClearedAt=clr;
  if(!CLOUD.registry.diceClearedByCamp||typeof CLOUD.registry.diceClearedByCamp!=='object') CLOUD.registry.diceClearedByCamp={};
  if(clearedByCamp&&typeof clearedByCamp==='object'){
    Object.entries(clearedByCamp).forEach(([k,v])=>{
      CLOUD.registry.diceClearedByCamp[k]=Math.max(toInt(CLOUD.registry.diceClearedByCamp[k],0),toInt(v,0));
    });
  }
  const map=new Map();
  [...(CLOUD.diceFeed||[]),...(Array.isArray(incArr)?incArr:[])].forEach(r=>{
    if(!r||!r.id) return;
    const ts=toInt(r.tsMs,0);
    if(ts<=clr) return;
    const visCamps=getRollVisibleCampaignIds(r);
    const visibleInAny=visCamps.some(cid=>ts>toInt(CLOUD.registry?.diceClearedByCamp?.[cid],0));
    if(visibleInAny){
      if(!map.has(r.id)) map.set(r.id,r);
    }
  });
  const merged=[...map.values()].sort((a,b)=>toInt(b.tsMs,0)-toInt(a.tsMs,0)).slice(0,40);
  CLOUD.diceFeed=merged;
  CLOUD.registry.diceFeed=merged;
  if(saveLocal) saveDiceFeedLocal();
  return merged;
}
export function renderLobbyLiveDiceHtml(inFloatingWin=false){
  const activeCampId=getActiveLiveCampaignId();
  const lobbyH=Math.max(180,Math.min(1200,toInt(CLOUD.lobbyDiceH,340)));
  const activeCampObj=getCampaigns().find(c=>c.id===activeCampId);
  const feed=getCampaignFilteredDiceFeed(activeCampId);
  const statusBadge=CLOUD.diceConnected
    ?`<span class="st-chip is-ok"><span class="w-1.5 h-1.5 rounded-full animate-pulse" style="background:var(--st-ok)"></span><span>Live</span></span>`
    :`<span class="st-chip is-info">${icon('cloud','w-3 h-3')}<span>Cloud bereit</span></span>`;
  const renderRollCard=(entry,idx)=>{
    const isFirst=idx===0;
    const chMatch=entry.charId?(CLOUD.list||[]).find(c=>c.id===entry.charId):null;
    const av=chMatch?.avatar||(entry.charId&&entry.charId===S.charId?S.profile.avatar:'')||'';
    const res=Array.isArray(entry.res)?entry.res:[];
    const anyCrit=res.some(x=>x.crit), anyOk=res.some(x=>x.ok);
    const tone=entry.isDamage?(toInt(entry.finalDmg,0)>0?'danger':'warn'):entry.isHz?'warn':entry.isCustomDice?'info':anyCrit?'warn':anyOk?'ok':'danger';
    const cardStyle=`border-color:var(--st-${tone}-b);background:var(--st-${tone}-s)`;
    let resHtml='';
    if(entry.isDamage){
      const fd=toInt(entry.finalDmg,0);
      const poolLbl=entry.pool==='mlp'?'mLP':'LP';
      const thLvl=entry.thresholdLevel||'none';
      const thStyle=thLvl==='heavy'
        ?'background:var(--st-danger);color:#fff;border-color:var(--st-danger-b)'
        :thLvl==='medium'||thLvl==='light'
          ?'background:var(--st-warn);color:#0f172a;border-color:var(--st-warn-b)'
          :'background:var(--st-subtle);color:var(--mut);border-color:var(--bdr)';
      const dmgTone=fd>0?'danger':'warn';
      resHtml=`<div class="space-y-1.5 pt-1.5 border-t bdr-line tabular">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-lg sm:text-2xl font-black" style="background:var(--st-subtle);border-color:var(--st-${dmgTone}-b);color:var(--st-${dmgTone})">${icon('flame','w-4 h-4 sm:w-5 sm:h-5')}<span>${fd} ${poolLbl}</span></span>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5 text-xs font-extrabold break-words">
                ${entry.hzZone?`<span class="inline-flex items-center gap-1">${icon('target','w-3.5 h-3.5')}<span>${esc(entry.hzZone)}</span></span><span class="opacity-45">•</span>`:''}
                <span>${esc(entry.dmgTypeLabel||'Schaden')}</span>
                ${entry.isCrit?`<span class="st-chip is-warn">${icon('sparkles','w-3 h-3')}<span>Krit (+2)</span></span>`:''}
                ${entry.isBlocked?`<span class="st-chip is-info">${icon('shield','w-3 h-3')}<span>Geblockt</span></span>`:''}
                ${entry.durchschlagApplied?`<span class="st-chip is-danger">${icon('bolt','w-3 h-3')}<span>Durchschlag</span></span>`:''}
              </div>
              ${entry.formula?`<div class="text-[11px] t-mut break-words">${esc(entry.formula)}</div>`:''}
            </div>
          </div>
          ${entry.thresholdLabel?`<span class="px-2.5 py-1 rounded-lg border font-black text-[11px] sm:text-xs shrink-0" style="${thStyle}">${esc(entry.thresholdLabel)}</span>`:''}
        </div>
        ${entry.armorDetail?`<div class="st-subtle-box flex items-start gap-1.5 text-[10px] t-mut rounded-lg px-2 py-1 break-words">${icon('shield','w-3 h-3 shrink-0 mt-0.5')}<span>Rüstung: ${esc(entry.armorDetail)}</span></div>`:''}
      </div>`;
    }else if(entry.isHz){
      const r0=res[0]?.r??'-';
      resHtml=`<div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t bdr-line">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="inline-flex items-center gap-1.5 text-xl sm:text-2xl font-black tabular" style="color:var(--st-warn)">${icon('dice','w-5 h-5')}<span>${r0}</span></span>
          <span class="inline-flex items-center gap-1 text-xs font-extrabold break-words" style="color:var(--st-warn)">${icon('target','w-3.5 h-3.5 shrink-0')}<span>Trefferzone: ${esc(entry.hzZone||'Unbekannt')}</span></span>
        </div>
        <span class="st-chip is-warn font-bold tabular shrink-0">W100 = ${r0}</span>
      </div>`;
    }else if(entry.isCustomDice){
      const cRolls=Array.isArray(entry.customRolls)?entry.customRolls:res.map(x=>x.r);
      const cMod=toInt(entry.customMod,0);
      const cSum=entry.customSum!==undefined?entry.customSum:cRolls.reduce((a,b)=>a+b,0);
      const cTot=entry.customTotal!==undefined?entry.customTotal:(cSum+cMod);
      const cForm=entry.customFormula||`${cRolls.length}W${entry.customSides||'?'}${cMod?fmtSign(cMod):''}`;
      resHtml=`<div class="space-y-1.5 pt-1.5 border-t bdr-line tabular">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-lg sm:text-2xl font-black" style="background:var(--st-subtle);border-color:var(--st-info-b);color:var(--st-info)">${icon('dice','w-4 h-4 sm:w-5 sm:h-5')}<span>= ${cTot}</span></span>
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-black" style="color:var(--st-info)">${esc(cForm)}</div>
              <div class="text-[11px] t-mut">${cRolls.length}× W${entry.customSides||'?'}${cMod?` • Summe ${cSum} ${fmtSign(cMod)}`:''}</div>
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-lg font-black text-xs sm:text-sm shrink-0" style="background:var(--st-info);color:#fff">${esc(cForm)} = ${cTot}</span>
        </div>
        ${(cRolls.length>1||cMod!==0)?`<div class="flex flex-wrap items-center gap-1">${cRolls.map((rv,i)=>`<span class="st-chip is-info font-bold">${cRolls.length>1?`<span class="opacity-65">#${i+1}:</span>`:''}${rv}</span>`).join('')}${cMod?`<span class="st-chip is-acc font-bold">Mod ${fmtSign(cMod)}</span>`:''}</div>`:''}
      </div>`;
    }else if(res.length===1){
      const x=res[0];
      const xTone=x.crit?'warn':x.ok?'ok':'danger';
      const stIcon=x.crit?'sparkles':x.ok?'check':(x.r===100?'alertTriangle':'close');
      const stTxt=x.crit?'KRITISCHER ERFOLG!':x.ok?'ERFOLG':(x.r===100?'PATZER (100)':'MISSERFOLG');
      resHtml=`<div class="space-y-1.5 pt-1.5 border-t bdr-line tabular">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border bdr-line text-lg sm:text-2xl font-black" style="background:var(--st-subtle);color:var(--st-${xTone})">${icon('dice','w-4 h-4 sm:w-5 sm:h-5')}<span>${x.r}</span>${x.rollMod&&x.rawR!==undefined?`<span class="text-xs font-bold" style="color:var(--st-info)">(Wurf ${x.rawR}${fmtSign(x.rollMod)})</span>`:''}</span>
            <div class="min-w-0">
              <div class="inline-flex items-center gap-1 text-xs sm:text-sm font-black uppercase" style="color:var(--st-${xTone})">${icon(stIcon,'w-3.5 h-3.5 shrink-0')}<span>${stTxt}</span></div>
              <div class="text-[11px] t-mut">Schwelle ≤ <strong>${entry.th}</strong> (${entry.chance??Math.max(1,Math.min(99,entry.th))}%)</div>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${x.crit?`<span class="px-2 py-1 rounded-lg font-black text-xs sm:text-sm inline-flex items-center gap-1" style="background:var(--st-warn);color:#0f172a">${icon('sparkles','w-3.5 h-3.5')}<span>KRIT</span></span>`:''}
            <span class="px-3 py-1 rounded-lg text-white font-black text-xs sm:text-sm" style="background:var(--st-${x.ok?'ok':'danger'})">${x.ok?('EG: '+x.eg):'MEG: '+x.meg}</span>
          </div>
        </div>
        ${entry.hzSummary?`<div class="text-[11px] font-bold rounded-lg px-2 py-1 border break-words" style="color:var(--st-warn);background:var(--st-warn-s);border-color:var(--st-warn-b)">${esc(entry.hzSummary)}</div>`:''}
      </div>`;
    }else if(res.length>1){
      const w=res.filter(x=>x.ok).length, c=res.filter(x=>x.crit).length;
      resHtml=`<div class="space-y-1.5 pt-1.5 border-t bdr-line tabular">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
          <span class="t-mut">${res.length}× W100 gegen Schwelle ≤ <strong>${entry.th}</strong> (${entry.chance??Math.max(1,Math.min(99,entry.th))}%)</span>
          <span class="inline-flex items-center gap-1.5" style="color:var(--st-${w>0?'ok':'danger'})">${w}/${res.length} Erfolge${c?`<span class="st-chip is-warn">${icon('sparkles','w-3 h-3')}<span>${c} Krit</span></span>`:''}</span>
        </div>
        ${entry.hzSummary?`<div class="text-[11px] font-bold rounded-lg px-2 py-1 border break-words" style="color:var(--st-warn);background:var(--st-warn-s);border-color:var(--st-warn-b)">${esc(entry.hzSummary)}</div>`:''}
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5">${res.map((x,i)=>{
          const xt=x.crit?'warn':x.ok?'ok':'danger';
          return `<div class="px-2 py-1 rounded-lg border flex items-center justify-between gap-1 text-xs min-w-0" style="border-color:var(--st-${xt}-b);background:var(--st-${xt}-s);color:var(--st-${xt})"><span class="font-black truncate">#${i+1}: ${x.r}${x.rollMod&&x.rawR!==undefined?` (${x.rawR}${fmtSign(x.rollMod)})`:""}</span><span class="font-extrabold text-[11px] shrink-0">${x.crit?'★ ':''}${x.ok?('EG '+x.eg):'MEG '+x.meg}</span></div>`;
        }).join('')}</div>
      </div>`;
    }
    return `<div class="subcard p-2.5 sm:p-3 space-y-2 border ${anyCrit&&isFirst&&!entry.isDamage&&!entry.isHz&&!entry.isCustomDice?'crit-glow ':''}${isFirst?'ring-1 ring-sky-400/35':''} min-w-0" style="${cardStyle}">
      <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div class="flex items-center gap-2 min-w-0 flex-1">
          <div class="w-8 h-8 rounded-lg overflow-hidden border bdr-acc shrink-0 flex items-center justify-center" style="background:var(--st-subtle)">${safeImgUrl(av)?`<img src="${esc(safeImgUrl(av))}" class="w-full h-full object-cover" alt=""/>`:`<span class="text-acc">${icon(entry.isDamage?'flame':'dice','w-4 h-4')}</span>`}</div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              <span class="font-black text-xs sm:text-sm truncate max-w-full">${esc(entry.charName||'Unbenannter Held')}</span>
              ${entry.vsCharName?`<span class="st-chip is-info max-w-full truncate">${icon('sword','w-3 h-3 shrink-0')}<span class="truncate">vs. ${esc(entry.vsCharName)}</span></span>`:''}
              ${entry.playerName?renderUserNamePill(entry.playerName,{cls:'st-chip is-info'}):''}
              ${isFirst?`<span class="st-chip is-acc font-bold uppercase text-[9px]">Aktuell</span>`:''}
            </div>
            <div class="text-xs font-extrabold text-acc ${entry.vsCharName||entry.isDamage?'break-words':'truncate'}">${esc(entry.label||'Freie Probe')}</div>
          </div>
        </div>
        <span class="text-[11px] font-bold t-mut tabular shrink-0">${esc(entry.ts||'')}</span>
      </div>
      ${entry.wasSecret?`<div class="st-chip is-warn font-bold tabular">${icon('eyeOff','w-3 h-3 shrink-0')}<span>Enthüllter Geheimwurf (gewürfelt: ${esc(entry.originalTs || entry.ts)}${entry.revealedAt ? ` • enthüllt: ${esc(entry.revealedAt)}` : ''})</span></div>`:''}
      ${!entry.isHz && !entry.isCustomDice && !entry.isDamage?`<div class="st-subtle-box flex flex-wrap items-center gap-1.5 text-[11px] tabular rounded-lg px-2.5 py-1.5 break-words">
        <span class="font-extrabold text-acc">Aufschlüsselung:</span>
        <span>Wert: <strong>${esc(entry.cBreak??entry.cv)}</strong></span>
        <span class="opacity-50">•</span>
        <span>Schw.: <strong>${esc(entry.dBreak??entry.dv)}</strong></span>
        <span class="opacity-50">•</span>
        <span>Vor./Nacht.: <strong>${esc(entry.advBreak||'±0')}</strong></span>
        ${entry.critLbl?`<span class="opacity-50">•</span><span class="font-bold" style="color:var(--st-warn)">Krit: ${esc(entry.critLbl)}</span>`:''}
        ${entry.formula?`<span class="w-full text-[10px] t-mut pt-0.5 border-t bdr-line break-words">Formel: ${esc(entry.formula)}</span>`:''}
      </div>`:''}
      ${resHtml}
    </div>`;
  };
  const emptyText=`Noch keine Würfe in der Kampagne „${esc(activeCampObj?.name || 'Hauptkampagne')}“ im Live-Kanal. Klicke oben auf <strong>„Schnellwurf“</strong> oder öffne den <strong>„Würfelassistent“</strong> – jeder Wurf erscheint in Echtzeit bei allen Spielern.`;
  const mobWinFlow=Boolean(inFloatingWin&&isMobileLayout());
  const bodyHtml=CLOUD.diceCollapsed?'':(inFloatingWin
    ?(feed.length
      ?`<div data-scroll-key="livediceFeed" class="space-y-2.5 ${mobWinFlow?'':'flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1'}">${feed.map((e,i)=>renderRollCard(e,i)).join('')}</div>`
      :`<div data-scroll-key="livediceFeed" class="subcard border-dashed py-6 px-4 text-center text-xs t-mut ${mobWinFlow?'min-h-[140px]':'flex-1 min-h-0 overflow-y-auto overscroll-contain'} flex items-center justify-center"><div>${emptyText}</div></div>`)
    :`${feed.length
      ?`<div data-lobby-dice-body="1" class="space-y-2.5 overflow-y-auto pr-1" style="height:${lobbyH}px">${feed.map((e,i)=>renderRollCard(e,i)).join('')}</div>`
      :`<div data-lobby-dice-body="1" class="subcard border-dashed py-6 px-4 text-center text-xs t-mut overflow-y-auto flex items-center justify-center" style="height:${lobbyH}px"><div>${emptyText}</div></div>`}
    <div data-lobby-dice-resize="1" title="Ziehen zum vertikalen Vergrößern oder Verkleinern (${lobbyH} px)" class="relative -mx-2.5 sm:-mx-3 -mb-2.5 sm:-mb-3 mt-1 px-3 py-1.5 border-t bdr-line rounded-b-xl grid grid-cols-3 items-center cursor-ns-resize select-none transition-colors" style="touch-action:none;background:var(--st-subtle)">
      <div class="flex items-center gap-1.5 text-[10px] font-semibold t-mut tabular justify-self-start">
        <span data-lobby-dice-h-lbl="1">${lobbyH} px</span>
        ${lobbyH!==340?`<button type="button" data-action="reset-lobby-dice-h" data-tip="Höhe des Live-Würfelfensters auf Standard (340 px) zurücksetzen" class="btn btn-ghost !py-0 !px-1 text-[10px] cursor-pointer">${icon('rotateCcw','w-3 h-3')}</button>`:''}
      </div>
      <span class="text-sm leading-none font-bold t-mut tracking-widest pointer-events-none justify-self-center">⋯</span>
      <span class="text-[11px] leading-none font-bold t-mut pointer-events-none justify-self-end">◢</span>
    </div>`);
  return `<div class="subcard p-2.5 sm:p-3 min-w-0 max-w-full ${inFloatingWin&&!mobWinFlow?'flex-1 min-h-0 flex flex-col gap-3':'space-y-3'}">
    <div class="shrink-0 flex flex-wrap items-center justify-between gap-2 min-w-0 max-w-full ${CLOUD.diceCollapsed?'':'border-b bdr-line pb-2'}">
      <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 max-w-full">
        <button type="button" data-action="toggle-lobby-dice-collapse" aria-label="${CLOUD.diceCollapsed?'Live-Würfelfenster ausklappen':'Live-Würfelfenster einklappen'}" data-tip="${CLOUD.diceCollapsed?'Live-Würfelfenster ausklappen':'Live-Würfelfenster einklappen'}" class="btn btn-ghost !w-7 !h-7 !p-0 shrink-0">${icon(CLOUD.diceCollapsed?'chevronRight':'chevronDown','w-3.5 h-3.5')}</button>
        <span class="text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 min-w-0">${icon('liveDice','w-4 h-4 text-acc')}<span>Live-Würfel</span></span>
        <span class="st-chip max-w-full min-w-0">${icon('folder','w-3 h-3')}<span class="truncate">${esc(activeCampObj?.name || 'Hauptkampagne')}</span></span>
        ${statusBadge}
        <span class="st-count-pill">${feed.length}</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
        <button type="button" data-action="lobby-quick-roll" aria-label="${isSecretRollActive(activeCampId)?'Geheimer SL-':''}Schnellwurf (${D.cnt}× W100)" data-tip="Wirft sofort mit den aktuellen Einstellungen im Würfelassistenten (${esc(D.label)} · Schwelle ${hooks.calcThreshold().th})" class="btn ${isSecretRollActive(activeCampId)?'':'btn-ok'} py-1 px-2 sm:px-2.5 text-xs shrink-0" style="${isSecretRollActive(activeCampId)?'border-color:var(--st-warn-b);background:var(--st-warn-s);color:var(--st-warn)':''}">${icon(isSecretRollActive(activeCampId)?'eyeOff':'bolt','w-3.5 h-3.5')}<span class="hidden sm:inline">${isSecretRollActive(activeCampId)?'Geheimer ':''}Schnellwurf </span><span class="tabular">(${D.cnt}×)</span></button>
        <a href="?lobby=1&amp;win=dice" data-action="lobby-open-dice" aria-label="Würfelassistent öffnen" data-tip="Öffnet den Würfelassistenten direkt über der Lobby (Mittelklick = neuer Tab)" class="btn btn-pri py-1 px-2 sm:px-2.5 text-xs shrink-0">${icon('dice','w-3.5 h-3.5')}<span class="hidden sm:inline">Würfelassistent</span><span class="sm:hidden">Würfel</span></a>
        <button type="button" data-action="toggle-dice-toast" aria-label="${CLOUD.diceToast?'Live-Wurf-Popups deaktivieren':'Live-Wurf-Popups aktivieren'}" data-tip="Toast-Einblendung bei eingehenden Live-Würfen ein-/ausschalten" class="btn btn-ghost !h-[30px] !w-[30px] !p-0 shrink-0 ${CLOUD.diceToast?'text-acc':'opacity-60'}">${icon(CLOUD.diceToast?'bell':'bellOff','w-3.5 h-3.5')}</button>
        <button type="button" data-action="lobby-sync-dice" aria-label="Live-Würfelfenster synchronisieren" data-tip="Würfel-Feed jetzt mit dem Server abgleichen" class="btn btn-ghost !h-[30px] !w-[30px] !p-0 shrink-0">${icon('refresh','w-3.5 h-3.5')}</button>
        ${(feed.length&&canClearLiveDice(activeCampId))?(CLOUD.confirmClearDice?`<span class="inline-flex items-center gap-1 max-w-full"><button type="button" data-action="confirm-clear-lobby-dice" class="btn btn-err py-0.5 px-2 text-[10px] font-bold">Löschen? (2/2)</button><button type="button" data-action="cancel-clear-lobby-dice" aria-label="Löschen abbrechen" class="btn btn-ghost py-0.5 px-1.5 text-[10px]">${icon('close','w-3 h-3')}</button></span>`:`<button type="button" data-action="ask-clear-lobby-dice" aria-label="Live-Würfellog leeren" data-tip="Live-Würfellog für die Lobby leeren" class="btn btn-ghost !h-[30px] !w-[30px] !p-0 shrink-0 hover:text-[var(--st-danger)]">${icon('trash','w-3.5 h-3.5')}</button>`):''}
      </div>
    </div>
    ${bodyHtml}
  </div>`;
}
export function updateLiveDiceBadges(){
  const cnt=String(getCampaignFilteredDiceFeed().length);
  document.querySelectorAll('[data-live-dice-cnt]').forEach(el=>{if(el.textContent!==cnt) el.textContent=cnt;});
}
export function updateLobbyLiveDiceDOM(){
  const el=$('lobbyLiveDiceMount');
  if(el){
    const campId=getActiveLiveCampaignId();
    const sameCamp=el.childElementCount>0&&(!el.dataset.lastCampId||el.dataset.lastCampId===campId);
    const snap=sameCamp?captureScrollState(el):null;
    el.innerHTML=renderLobbyLiveDiceHtml();
    el.dataset.lastCampId=campId;
    if(snap) restoreScrollState(el,snap,{preserveWindow:false});
  }
  if(LD.open) hooks.renderLiveDice?.();
  updateLiveDiceBadges();
}
export function handleIncomingDicePayload(rawObj,isRealtimePush=false){
  if(!rawObj||typeof rawObj!=='object') return;
  if(rawObj.type==='map_op'||rawObj.type==='map_active'||rawObj.type==='map_assign'||rawObj.type==='map_presence'||rawObj.type==='map_watch'||rawObj.type==='map_rtc'){emitLiveMap(rawObj);return;}
  if(rawObj.type==='sheet_room'||rawObj.type==='sheet_locus'){hooks.onSheetRoomEvent?.(rawObj);return;}
  if(rawObj.type==='sheet_presence'){handleIncomingSheetPresence(rawObj);return;}
  if(rawObj.type==='status_live'){
    const cid=String(rawObj.charId||'').trim();
    if(cid&&Array.isArray(rawObj.activeStatuses)){
      recordLiveStatusOverride(cid,rawObj.activeStatuses,toInt(rawObj.tsMs,Date.now()));
      noteLiveChar(cid,{activeStatuses:rawObj.activeStatuses});
      const li=(CLOUD.list||[]).find(c=>c&&c.id===cid);
      if(li) li.activeStatuses=rawObj.activeStatuses;
      emitLiveMap(rawObj);
    }
    return;
  }
  if(rawObj.type==='resource_live'){
    const cid=String(rawObj.charId||'').trim();
    if(cid){
      const sec=rawObj.secondary&&typeof rawObj.secondary==='object'?rawObj.secondary:{};
      const exOut=rawObj.extra&&typeof rawObj.extra==='object'?rawObj.extra:{};
      noteLiveChar(cid,{secondary:sec,extra:exOut,extraBars:rawObj.extraBars,activeStatuses:rawObj.activeStatuses});
      const li=(CLOUD.list||[]).find(c=>c&&c.id===cid);
      if(li){
        ['lpCurrent','lpMax','mlpCurrent','mlpMax','apCurrent','apMax','mapCurrent','mapMax'].forEach(k=>{
          if(sec[k]!==undefined&&sec[k]!==null) li[k]=toInt(sec[k],li[k]);
        });
        if(Array.isArray(rawObj.extraBars)){
          li.extraBars=rawObj.extraBars;
        }else if(Array.isArray(li.extraBars)){
          if(sec.cres!==undefined){
            const crBar=li.extraBars.find(b=>b&&b.id==='cres');
            if(crBar) crBar.current=toInt(sec.cres,crBar.current);
          }
          Object.entries(exOut).forEach(([exId,val])=>{
            const eb=li.extraBars.find(b=>b&&String(b.id)===String(exId));
            if(eb) eb.current=toInt(val,eb.current);
          });
        }
        if(Array.isArray(rawObj.activeStatuses)) li.activeStatuses=rawObj.activeStatuses;
        if(rawObj.updatedAt) li.updatedAt=rawObj.updatedAt;
      }
      if(Array.isArray(rawObj.activeStatuses)){
        recordLiveStatusOverride(cid,rawObj.activeStatuses,toInt(rawObj.tsMs,Date.now()));
      }
      const hit=foreignSheetCache.get(cid);
      if(hit&&hit.sheet&&hit.sheet.secondary){
        ['lpCurrent','mlpCurrent','apCurrent','mapCurrent'].forEach(k=>{
          if(sec[k]!==undefined&&sec[k]!==null) hit.sheet.secondary[k]=toInt(sec[k],hit.sheet.secondary[k]);
        });
        if(sec.cres!==undefined&&hit.sheet.customRes) hit.sheet.customRes.current=toInt(sec.cres,hit.sheet.customRes.current);
        if(Array.isArray(hit.sheet.extraSecList)){
          Object.entries(exOut).forEach(([exId,val])=>{
            const row=hit.sheet.extraSecList.find(x=>x&&String(x.id)===String(exId));
            if(row) row.current=toInt(val,row.current);
          });
        }
        if(Array.isArray(rawObj.extraBars)){
          const crBar=rawObj.extraBars.find(b=>b&&b.id==='cres');
          if(crBar&&hit.sheet.customRes){ hit.sheet.customRes.current=toInt(crBar.current,hit.sheet.customRes.current); }
          if(Array.isArray(hit.sheet.extraSecList)){
            rawObj.extraBars.forEach(b=>{
              if(!b||b.id==='cres') return;
              const row=hit.sheet.extraSecList.find(x=>x&&String(x.id)===String(b.id));
              if(row) row.current=toInt(b.current,row.current);
            });
          }
        }
        if(Array.isArray(rawObj.appendedWounds)&&rawObj.appendedWounds.length){
          const curW=normWoundsList(hit.sheet.wounds);
          const addW=normWoundsList(rawObj.appendedWounds);
          const seen=new Set(curW.map(w=>w.id));
          const fresh=addW.filter(w=>!seen.has(w.id));
          if(fresh.length) hit.sheet.wounds=[...fresh,...curW].slice(0,100);
        }
        hit.ts=Date.now();
      }
      const sheetChanged=applyOpenSheetResourceSnapshot(cid,rawObj,sec,exOut);
      emitLiveMap(rawObj);
      if(sheetChanged){
        save(false);
        hooks.syncLiveCalculations?.(true);
        hooks.renderHeader?.();
        hooks.renderMain?.();
        hooks.syncOwnCharToInitiative?.(S);
        if(D.open) hooks.renderDice?.();
      }else if(UI.inLobby) hooks.renderMain?.();
      else if(D.open&&D.oppCharId===cid) hooks.renderDice?.();
    }
    return;
  }
  if(rawObj.type==='status_applied_sync'){
    const cid=String(rawObj.targetCharId||'').trim();
    if(!cid) return;
    const li=(CLOUD.list||[]).find(c=>c&&c.id===cid);
    if(Array.isArray(rawObj.activeStatuses)){
      const ts=toInt(rawObj.tsMs,Date.now());
      recordLiveStatusOverride(cid,rawObj.activeStatuses,ts);
      noteLiveChar(cid,{activeStatuses:rawObj.activeStatuses});
      if(li){
        li.activeStatuses=rawObj.activeStatuses;
        if(rawObj.updatedAt) li.updatedAt=rawObj.updatedAt;
      }
      emitLiveMap({ type:'status_live', charId:cid, activeStatuses:rawObj.activeStatuses, tsMs:ts, senderTabId:rawObj.senderTabId });
    }
    if(rawObj.secondary&&typeof rawObj.secondary==='object'){
      if(li){
        ['lpCurrent','lpMax','mlpCurrent','mlpMax'].forEach(k=>{
          if(rawObj.secondary[k]!==undefined&&rawObj.secondary[k]!==null) li[k]=toInt(rawObj.secondary[k],li[k]);
        });
      }
      emitLiveMap({ type:'resource_live', charId:cid, secondary:rawObj.secondary, ...(Array.isArray(rawObj.activeStatuses)?{activeStatuses:rawObj.activeStatuses}:{}) });
    }
    const hit=foreignSheetCache.get(cid);
    if(hit&&hit.sheet){
      if(rawObj.statusEffects&&typeof rawObj.statusEffects==='object'){
        if(!hit.sheet.statusEffects||typeof hit.sheet.statusEffects!=='object') hit.sheet.statusEffects={};
        Object.assign(hit.sheet.statusEffects,clone(rawObj.statusEffects));
      }
      if(Array.isArray(rawObj.customStatusDefs)){
        hit.sheet.customStatusDefs=mergeCustomStatusDefsList(hit.sheet.customStatusDefs,rawObj.customStatusDefs,Boolean(rawObj.partialDefs));
      }
      if(Array.isArray(rawObj.activeFx)){
        hit.sheet.activeFx=mergeActiveFxList(hit.sheet.activeFx,rawObj.activeFx,{partial:Boolean(rawObj.partialFx),removedKeys:rawObj.removedKeys});
      }
      if(rawObj.secondary&&typeof rawObj.secondary==='object'&&hit.sheet.secondary){
        ['lpCurrent','mlpCurrent'].forEach(k=>{
          if(rawObj.secondary[k]!==undefined&&rawObj.secondary[k]!==null) hit.sheet.secondary[k]=toInt(rawObj.secondary[k],hit.sheet.secondary[k]);
        });
      }
      hit.ts=Date.now();
    }
    if(rawObj.senderTabId&&rawObj.senderTabId===LIVE_TAB_ID) return;
    if(isOpenSheetMatching(cid)){
      if(rawObj.needsSheetSync){
        refreshOpenSheetLiveState(true);
        const lbls=Array.isArray(rawObj.appliedLabels)&&rawObj.appliedLabels.length?rawObj.appliedLabels.join(', '):'aktualisiert';
        const fromTxt=rawObj.actorName?` (${rawObj.actorName}${rawObj.sourceName?` • „${rawObj.sourceName}“`:''})`:'';
        toast(`✨ Statuseffekt synchronisiert${fromTxt}: ${lbls}`, 4200);
        return;
      }
      const applyIncomingStatus=()=>{
        if(rawObj.statusEffects&&typeof rawObj.statusEffects==='object'){
          if(!S.statusEffects||typeof S.statusEffects!=='object') S.statusEffects={};
          Object.assign(S.statusEffects,clone(rawObj.statusEffects));
        }
        if(Array.isArray(rawObj.customStatusDefs)){
          S.customStatusDefs=mergeCustomStatusDefsList(S.customStatusDefs,rawObj.customStatusDefs,Boolean(rawObj.partialDefs));
        }
        if(Array.isArray(rawObj.activeFx)){
          S.activeFx=mergeActiveFxList(S.activeFx,rawObj.activeFx,{partial:Boolean(rawObj.partialFx),removedKeys:rawObj.removedKeys});
        }
      };
      if(rawObj.secondary&&typeof rawObj.secondary==='object'&&S.secondary){
        applyIncomingStatus();
        ['lpCurrent','mlpCurrent'].forEach(k=>{
          if(rawObj.secondary[k]!==undefined&&rawObj.secondary[k]!==null) S.secondary[k]=toInt(rawObj.secondary[k],S.secondary[k]);
        });
      }else{
        withPoolSync(applyIncomingStatus);
      }
      if(rawObj.logText) prependChronicleLogIfNew(S,rawObj.logText,rawObj.updatedAt||stamp());
      if(rawObj.liveRev) noteOpenSheetLiveRev(cid,rawObj.liveRev);
      invalidateModsCache(S);
      save(false);
      hooks.syncLiveCalculations?.(true);
      hooks.renderHeader?.();
      hooks.renderMain?.();
      if(D.open) hooks.renderDice?.();
      hooks.syncOwnCharToInitiative?.(S);
      const lbls=Array.isArray(rawObj.appliedLabels)&&rawObj.appliedLabels.length?rawObj.appliedLabels.join(', '):'aktualisiert';
      const fromTxt=rawObj.actorName?` (${rawObj.actorName}${rawObj.sourceName?` • „${rawObj.sourceName}“`:''})`:'';
      toast(`✨ Statuseffekt synchronisiert${fromTxt}: ${lbls}`, 4200);
    }else if(UI.inLobby){
      hooks.renderMain?.();
    }else if(D.open&&D.oppCharId===cid){
      hooks.renderDice?.();
    }
    return;
  }
  if(rawObj.type==='custom_icons_live'){
    if(rawObj.senderTabId&&rawObj.senderTabId===LIVE_TAB_ID) return;
    if(rawObj.icons&&typeof rawObj.icons==='object'){
      CUSTOM_ICONS.icons=normalizeCustomIconsMap(rawObj.icons);
      CUSTOM_ICONS.loaded=true;
      CUSTOM_ICONS.lastLoadedTs=stamp();
      saveCustomIconsCache();
      hooks.renderHeader?.();
      if(!UI.inLobby&&S.activeTab==='attributes') hooks.renderMain?.();
      if(UI.modal==='adminIcons') hooks.renderModal?.();
      emitLiveMap(rawObj);
    }else{
      fetchCustomIcons(true);
    }
    return;
  }
  if(rawObj.type==='token_markers_live'){
    if(rawObj.senderTabId&&rawObj.senderTabId===LIVE_TAB_ID) return;
    if(Array.isArray(rawObj.items)){
      TOKEN_MARKERS.items=normalizeTokenMarkersList(rawObj.items);
      TOKEN_MARKERS.defaultsSeeded=true;
      TOKEN_MARKERS.loaded=true;
      TOKEN_MARKERS.lastLoadedTs=stamp();
      saveTokenMarkersCache();
      if(UI.modal==='tokenMarkers'||UI.modal==='settings'||UI.modal==='adminPanel') hooks.renderModal?.();
      emitLiveMap(rawObj);
    }else{
      fetchTokenMarkers(true);
    }
    return;
  }
  if(rawObj.type==='campnote_live'){
    if(rawObj.senderTabId===LIVE_TAB_ID) return;
    const pgPayload=(rawObj.page&&typeof rawObj.page==='object')?rawObj.page:rawObj;
    const pnePayload=(rawObj.publicNoteEntry&&typeof rawObj.publicNoteEntry==='object')?rawObj.publicNoteEntry:null;
    if(rawObj.scope==='camp'){
      const campId=String(rawObj.campaignId||'').trim();
      const pid=String(rawObj.pageId||pgPayload.id||'').trim();
      if(campId&&campId!=='default'){
        const shared=getCampaignSharedPages(campId);
        const idx=shared.findIndex(p=>p.id===pid);
        if(rawObj.deleted===true){
          if(idx>=0&&shared[idx].id!=='camp_main') shared.splice(idx,1);
          if(!shared.length) getCampaignSharedPages(campId);
        }else if(pid){
          if(idx>=0){
            if(pgPayload.title!==undefined) shared[idx].title=String(pgPayload.title||'Notiz');
            if(pgPayload.content!==undefined) shared[idx].content=String(pgPayload.content??'');
            shared[idx].updatedAt=String(pgPayload.updatedAt||rawObj.updatedAt||stamp());
            if(pgPayload.lastEditor!==undefined) shared[idx].lastEditor=String(pgPayload.lastEditor||'');
          }else{
            shared.push({
              id:pid,
              title:String(pgPayload.title||'Notiz'),
              content:String(pgPayload.content??''),
              updatedAt:String(pgPayload.updatedAt||rawObj.updatedAt||stamp()),
              lastEditor:String(pgPayload.lastEditor||''),
              originCharName:String(pgPayload.originCharName||''),
              originOwner:String(pgPayload.originOwner||''),
              isDetached:Boolean(pgPayload.isDetached),
              isCampaignNative:Boolean(pgPayload.isCampaignNative)
            });
          }
        }
      }
    }else if(rawObj.scope==='char'){
      const cid=String(rawObj.charId||pnePayload?.charId||'').trim();
      if(cid){
        if(pnePayload){
          upsertPublicNoteEntry(cid,pnePayload);
        }else{
          const pubEntry=upsertPublicNoteEntry(cid,{
            campaignId:rawObj.campaignId,
            charName:rawObj.charName,
            avatar:CLOUD.registry.publicNotes?.[cid]?undefined:rawObj.avatar,
            owner:rawObj.owner,
            updatedAt:String(rawObj.updatedAt||stamp()),
            pages:Array.isArray(rawObj.pages)?rawObj.pages:undefined
          });
          if(!Array.isArray(rawObj.pages)&&rawObj.pageId){
            const pIdx=pubEntry.pages.findIndex(p=>p.id===rawObj.pageId);
            if(rawObj.deleted===true||rawObj.isPublic===false){
              if(pIdx>=0) pubEntry.pages.splice(pIdx,1);
            }else if(pIdx>=0){
              if(rawObj.title!==undefined) pubEntry.pages[pIdx].title=String(rawObj.title||'🌐 Öffentlich');
              if(rawObj.content!==undefined) pubEntry.pages[pIdx].content=String(rawObj.content??'');
              pubEntry.pages[pIdx].updatedAt=String(rawObj.updatedAt||stamp());
            }else{
              pubEntry.pages.push({
                id:String(rawObj.pageId),
                title:String(rawObj.title||'🌐 Öffentlich'),
                content:String(rawObj.content??''),
                updatedAt:String(rawObj.updatedAt||stamp())
              });
            }
          }
          pubEntry.content=String(pubEntry.pages?.[0]?.content??rawObj.content??pubEntry.content??'');
        }
        if(cid===S.charId&&Array.isArray(S.campaignNotes)){
          const incPages=CLOUD.registry.publicNotes[cid]?.pages;
          if(Array.isArray(incPages)){
            incPages.forEach(ip=>{
              const localPg=S.campaignNotes.find(n=>n.id===ip.id);
              if(localPg){
                if(ip.title!==undefined) localPg.title=String(ip.title||localPg.title);
                if(ip.content!==undefined) localPg.content=String(ip.content??'');
                localPg.updatedAt=String(ip.updatedAt||stamp());
              }
            });
            save(false);
          }
        }
      }
    }
    saveRegistryLocal();
    if(UI.inLobby){
      const ae=document.activeElement;
      const isTypingNote=Boolean(ae&&ae.matches&&(ae.matches('[data-lobby-pubnote]')||ae.matches('[data-lobby-camptitle]')));
      const curPageId=String((ae&&(ae.dataset?.pageid||ae.getAttribute('data-lobby-camptitle')||ae.getAttribute('data-lobby-pubnote')))||(CLOUD.activePublicPageKey||'').split('::').pop()||'');
      const incPageId=String(rawObj.pageId||pgPayload?.id||(pnePayload?.pages?.find(p=>p.id===curPageId)?.id)||'');
      const incPgObj=pnePayload?.pages?.find(p=>p.id===curPageId)||pgPayload;
      const incContent=incPgObj?.content!==undefined?incPgObj.content:rawObj.content;
      const incTitle=incPgObj?.title!==undefined?incPgObj.title:rawObj.title;
      const incUpdatedAt=incPgObj?.updatedAt||rawObj.updatedAt||pnePayload?.updatedAt;
      const isSamePage=Boolean(incPageId&&curPageId&&curPageId===incPageId);
      if(!isTypingNote||!isSamePage){
        const isTypingOtherInput=Boolean(!isTypingNote&&ae&&(ae.tagName==='INPUT'||ae.tagName==='TEXTAREA'||ae.isContentEditable));
        if(!isTypingOtherInput&&!isTypingNote){
          hooks.renderMain?.();
        }else if(isSamePage){
          const box=document.querySelector('[data-lobby-pubnote]');
          if(box&&incContent!==undefined) box.innerHTML=toRtfHtml(incContent);
          const tInp=document.querySelector('[data-lobby-camptitle]');
          if(tInp&&incTitle!==undefined) tInp.value=String(incTitle||'');
          const tsEl=document.querySelector('[data-lobby-notets]');
          if(tsEl&&incUpdatedAt) tsEl.textContent=String(incUpdatedAt);
        }
      }else{
        if(!ae.matches('[data-lobby-pubnote]')&&incContent!==undefined){
          const box=document.querySelector('[data-lobby-pubnote]');
          if(box) box.innerHTML=toRtfHtml(incContent);
        }
        if(!ae.matches('[data-lobby-camptitle]')&&incTitle!==undefined){
          const tInp=document.querySelector('[data-lobby-camptitle]');
          if(tInp) tInp.value=String(incTitle||'');
        }
        const tsEl=document.querySelector('[data-lobby-notets]');
        if(tsEl&&incUpdatedAt) tsEl.textContent=String(incUpdatedAt);
      }
    }
    if(CN.open){
      const ae=document.activeElement;
      const isTypingCN=Boolean(ae&&ae.closest&&ae.closest('#notesMount'));
      if(!isTypingCN) hooks.renderCampNotes?.();
    }
    return;
  }
  if(rawObj.type==='duel_challenge'||rawObj.type==='duel_response'||rawObj.type==='duel_cancel'){
    return;
  }
  if(rawObj.type==='combat_damage_offer'||rawObj.type==='combat_damage_applied'||rawObj.type==='status_offer'){
    hooks.handleCombatLiveEvent?.(rawObj,isRealtimePush);
    return;
  }
  if(rawObj.type==='initiative_live'||rawObj.type==='initiative_live_ping'||rawObj.type==='initiative_char_sync'||rawObj.type==='initiative_kraft'||rawObj.type==='initiative_fx_sync'){
    hooks.handleInitiativeLiveEvent?.(rawObj,isRealtimePush);
    return;
  }
  if(rawObj.type==='enemy_meta_live'){
    if(rawObj.senderTabId===LIVE_TAB_ID) return;
    const cid=String(rawObj.charId||'').trim();
    if(!cid) return;
    const validIds=new Set(getCampaigns().map(c=>c.id));
    if(!CLOUD.registry.enemyMeta||typeof CLOUD.registry.enemyMeta!=='object') CLOUD.registry.enemyMeta={};
    const nextMeta=normalizeEnemyMeta(rawObj.meta||{},validIds);
    nextMeta.updatedAtMs=Math.max(toInt(nextMeta.updatedAtMs,0),toInt(rawObj.tsMs,Date.now()));
    CLOUD.registry.enemyMeta[cid]=nextMeta;
    const li=(CLOUD.list||[]).find(c=>c&&c.id===cid);
    if(li){
      li.sheetType='enemy';
      li.enemyMeta=clone(nextMeta);
      if(rawObj.name) li.name=String(rawObj.name);
    }else if(rawObj.summary&&typeof rawObj.summary==='object'){
      CLOUD.list.push({...rawObj.summary,id:cid,sheetType:'enemy',enemyMeta:clone(nextMeta)});
    }
    if(S?.charId===cid){
      S.sheetType='enemy';
      S.enemyMeta=clone(nextMeta);
      save(false);
    }
    saveRegistryLocal();
    if(D.dMode==='character'&&D.oppCharId===cid){
      const activeCamp=UI.inLobby?getActiveLiveCampaignId():getCharCampaignId(S.charId);
      if(!canSeeEnemyInDice(cid,activeCamp)){
        D.oppCharId='';
        D.oppWeaponId='';
        D.oppSkillId='';
        D.oppSitActive={};
      }
    }
    if(D.open) hooks.renderDice?.();
    if(UI.inLobby) hooks.renderMain?.();
    else if(S?.charId===cid) hooks.renderHeader?.();
    return;
  }
  if(rawObj.type==='sheet_trash_live'){
    if(rawObj.senderTabId===LIVE_TAB_ID) return;
    const action=String(rawObj.action||'').trim();
    const cid=String(rawObj.charId||'').trim();
    const validCampIds=new Set(getCampaigns().map(c=>c.id));
    if(action==='trashed'&&cid){
      recordTrashOverride(cid,'trashed',rawObj.item||null);
      removeLobbyListItem(cid);
      if(rawObj.item&&typeof rawObj.item==='object'){
        CLOUD.trashedList=[clone(rawObj.item),...(CLOUD.trashedList||[]).filter(t=>t&&t.id!==cid)];
      }
      if(CLOUD.registry.publicNotes) delete CLOUD.registry.publicNotes[cid];
      if(CLOUD.registry.enemyMeta) delete CLOUD.registry.enemyMeta[cid];
      if(CLOUD.registry.claims) delete CLOUD.registry.claims[cid];
      if(CLOUD.registry.charCampaigns) delete CLOUD.registry.charCampaigns[cid];
      if(D.dMode==='character'&&D.oppCharId===cid){
        D.oppCharId=''; D.oppWeaponId=''; D.oppSkillId=''; D.oppSitActive={};
      }
      saveRegistryLocal();
      refreshUIAfterSheetListChange();
    }else if(action==='restored'&&cid){
      const item=(rawObj.item&&typeof rawObj.item==='object')?rawObj.item:null;
      recordTrashOverride(cid,'restored',item);
      if(Array.isArray(CLOUD.registry.deletedCharIds)){
        CLOUD.registry.deletedCharIds=CLOUD.registry.deletedCharIds.filter(x=>x!==cid);
      }
      CLOUD.trashedList=(CLOUD.trashedList||[]).filter(t=>t&&t.id!==cid);
      if(item){
        const effCamp=validCampIds.has(item.campaignId)?item.campaignId:'default';
        if(!CLOUD.registry.claims) CLOUD.registry.claims={};
        if(item.owner) CLOUD.registry.claims[cid]=item.owner;
        if(!CLOUD.registry.charCampaigns) CLOUD.registry.charCampaigns={};
        CLOUD.registry.charCampaigns[cid]=effCamp;
        if(item.sheetType==='enemy'){
          if(!CLOUD.registry.enemyMeta) CLOUD.registry.enemyMeta={};
          CLOUD.registry.enemyMeta[cid]=normalizeEnemyMeta(item.enemyMeta||{},validCampIds);
        }
        upsertLobbyListItem(item);
      }
      saveRegistryLocal();
      refreshUIAfterSheetListChange();
      if(!item) fetchLobbyList(true);
    }else if(action==='permanent'&&cid){
      recordTrashOverride(cid,'trashed',null);
      removeLobbyListItem(cid);
      CLOUD.trashedList=(CLOUD.trashedList||[]).filter(t=>t&&t.id!==cid);
      if(!Array.isArray(CLOUD.registry.deletedCharIds)) CLOUD.registry.deletedCharIds=[];
      if(!CLOUD.registry.deletedCharIds.includes(cid)) CLOUD.registry.deletedCharIds.push(cid);
      saveRegistryLocal();
      refreshUIAfterSheetListChange();
    }else if(action==='empty_trash'){
      const ids=Array.isArray(rawObj.deletedIds)?rawObj.deletedIds:[];
      ids.forEach(did=>{if(did){recordTrashOverride(did,'trashed',null);removeLobbyListItem(did);}});
      CLOUD.trashedList=[];
      saveRegistryLocal();
      refreshUIAfterSheetListChange();
    }
    return;
  }
  if(rawObj.type==='sheet_archive_live'){
    if(rawObj.senderTabId===LIVE_TAB_ID) return;
    const action=String(rawObj.action||'').trim();
    const cid=String(rawObj.charId||'').trim();
    const validCampIds=new Set(getCampaigns().map(c=>c.id));
    if(action==='archived'&&cid){
      const item=(rawObj.item&&typeof rawObj.item==='object')?rawObj.item:null;
      recordArchiveOverride(cid,'archived',item);
      removeLobbyListItem(cid);
      CLOUD.trashedList=(CLOUD.trashedList||[]).filter(t=>t&&t.id!==cid);
      if(CLOUD.isAdmin&&item){
        CLOUD.archivedList=[clone(item),...(CLOUD.archivedList||[]).filter(a=>a&&a.id!==cid)];
      }
      if(CLOUD.registry.publicNotes) delete CLOUD.registry.publicNotes[cid];
      if(CLOUD.registry.enemyMeta) delete CLOUD.registry.enemyMeta[cid];
      if(CLOUD.registry.claims) delete CLOUD.registry.claims[cid];
      if(CLOUD.registry.charCampaigns) delete CLOUD.registry.charCampaigns[cid];
      dropCharActiveOrderAndLobby(cid);
      if(D.dMode==='character'&&D.oppCharId===cid){
        D.oppCharId=''; D.oppWeaponId=''; D.oppSkillId=''; D.oppSitActive={};
      }
      if(UI.sheetLoaded&&!UI.inLobby&&!UI.inHome&&S?.charId===cid){
        if(CLOUD.isAdmin){
          CLOUD.openSheetArchiveState={kind:'archived',at:String(item?.archivedAt||''),by:String(item?.archivedBy||'Admin')};
        }else{
          CLOUD.openSheetArchiveState=null;
          CLOUD.viewingRemote=false;
          CLOUD.remoteCharId='';
          UI.sheetLoaded=false;
          UI.inLobby=false;
          UI.inHome=true;
          toast('📦 Dieser Charakterbogen wurde vom Admin archiviert.');
          try{window.history.replaceState({},'',`${window.location.pathname}?home=1`);}catch(e){}
        }
      }
      saveRegistryLocal();
      refreshUIAfterSheetListChange();
    }else if(action==='unarchived'&&cid){
      const item=(rawObj.item&&typeof rawObj.item==='object')?rawObj.item:null;
      recordArchiveOverride(cid,'unarchived',item);
      if(Array.isArray(CLOUD.registry.deletedCharIds)){
        CLOUD.registry.deletedCharIds=CLOUD.registry.deletedCharIds.filter(x=>x!==cid);
      }
      CLOUD.archivedList=(CLOUD.archivedList||[]).filter(a=>a&&a.id!==cid);
      if(item){
        const effCamp=validCampIds.has(item.campaignId)?item.campaignId:'default';
        if(!CLOUD.registry.claims) CLOUD.registry.claims={};
        if(item.owner) CLOUD.registry.claims[cid]=item.owner;
        if(!CLOUD.registry.charCampaigns) CLOUD.registry.charCampaigns={};
        CLOUD.registry.charCampaigns[cid]=effCamp;
        if(item.sheetType==='enemy'){
          if(!CLOUD.registry.enemyMeta) CLOUD.registry.enemyMeta={};
          CLOUD.registry.enemyMeta[cid]=normalizeEnemyMeta(item.enemyMeta||{},validCampIds);
        }else{
          if(!CLOUD.registry.charLobby||typeof CLOUD.registry.charLobby!=='object') CLOUD.registry.charLobby={};
          CLOUD.registry.charLobby[cid]=rawObj.lobbyVisible!==false;
        }
        upsertLobbyListItem(item);
      }
      if(UI.sheetLoaded&&S?.charId===cid){
        CLOUD.openSheetArchiveState=null;
      }
      saveRegistryLocal();
      refreshUIAfterSheetListChange();
      if(!item) fetchLobbyList(true);
    }
    return;
  }
  if(rawObj.type==='char_lobby_live'){
    if(rawObj.senderTabId===LIVE_TAB_ID) return;
    const cid=String(rawObj.charId||'').trim();
    if(!cid) return;
    if(!CLOUD.registry.charLobby||typeof CLOUD.registry.charLobby!=='object') CLOUD.registry.charLobby={};
    CLOUD.registry.charLobby[cid]=Boolean(rawObj.visible);
    saveRegistryLocal();
    refreshUIAfterSheetListChange();
    return;
  }
  if(rawObj.type==='campaigns_live'){
    if(rawObj.senderTabId&&rawObj.senderTabId===LIVE_TAB_ID) return;
    if(Array.isArray(rawObj.campaigns)){
      CLOUD.registry.campaigns=normalizeCampaigns(rawObj.campaigns);
      const activeIds=new Set(getActiveCampaigns().map(c=>c.id));
      if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
      Object.keys(CLOUD.registry.charCampaigns).forEach(cid=>{
        if(!activeIds.has(CLOUD.registry.charCampaigns[cid])) CLOUD.registry.charCampaigns[cid]='default';
      });
      (CLOUD.list||[]).forEach(ch=>{
        if(ch&&ch.id){
          const cur=CLOUD.registry.charCampaigns[ch.id]||ch.campaignId||'default';
          ch.campaignId=activeIds.has(cur)?cur:'default';
          CLOUD.registry.charCampaigns[ch.id]=ch.campaignId;
        }
      });
      if(S?.campaignId&&!activeIds.has(S.campaignId)){S.campaignId='default';save(false);}
      if(!activeIds.has(CLOUD.activeCampaignId)) setActiveCampaign('default');
      saveRegistryLocal();
      if(UI.inLobby) hooks.renderMain?.();
      hooks.renderHeader?.();
      if(UI.modal==='adminPanel') hooks.renderModal?.();
      if(LD.open) hooks.renderLiveDice?.();
      if(INI.open) hooks.renderInitiativeWindow?.();
      updateLobbyLiveDiceDOM();
    }else{
      syncCloudRegistry(false);
    }
    return;
  }
  if(rawObj.type==='clear_dice'){
    const clr=toInt(rawObj.clearedAt,Date.now());
    if(rawObj.campaignId){
      if(!CLOUD.registry.diceClearedByCamp||typeof CLOUD.registry.diceClearedByCamp!=='object') CLOUD.registry.diceClearedByCamp={};
      CLOUD.registry.diceClearedByCamp[rawObj.campaignId]=Math.max(toInt(CLOUD.registry.diceClearedByCamp[rawObj.campaignId],0),clr);
      const keepEntry=e=>{
        const ts=toInt(e?.tsMs,0);
        if(ts>clr) return true;
        const vis=getRollVisibleCampaignIds(e);
        return vis.some(cid=>cid!==rawObj.campaignId&&ts>toInt(CLOUD.registry?.diceClearedByCamp?.[cid],0));
      };
      CLOUD.diceFeed=(CLOUD.diceFeed||[]).filter(keepEntry);
      CLOUD.registry.diceFeed=(CLOUD.registry.diceFeed||[]).filter(keepEntry);
    }else{
      CLOUD.registry.diceClearedAt=Math.max(toInt(CLOUD.registry.diceClearedAt,0),clr);
      CLOUD.diceFeed=[];
      CLOUD.registry.diceFeed=[];
    }
    saveDiceFeedLocal(); saveRegistryLocal();
    updateLobbyLiveDiceDOM();
    return;
  }
  if(!rawObj.id||!Array.isArray(rawObj.res)) return;
  const rollVisCamps=getRollVisibleCampaignIds(rawObj);
  const globClr=toInt(CLOUD.registry.diceClearedAt,0);
  const tsVal=toInt(rawObj.tsMs,0);
  if(tsVal<=globClr) return;
  const visibleInAnyCamp=rollVisCamps.some(cid=>tsVal>toInt(CLOUD.registry?.diceClearedByCamp?.[cid],0));
  if(!visibleInAnyCamp) return;
  const already=(CLOUD.diceFeed||[]).some(x=>x.id===rawObj.id);
  if(already) return;
  mergeDiceFeeds([rawObj]);
  updateLobbyLiveDiceDOM();
  const activeCampNow=getActiveLiveCampaignId();
  const activeCampClr=toInt(CLOUD.registry?.diceClearedByCamp?.[activeCampNow],0);
  if(isRealtimePush&&rawObj.senderTabId!==LIVE_TAB_ID&&CLOUD.diceToast&&tsVal>activeCampClr&&rollVisCamps.includes(activeCampNow)){
    const r0=rawObj.res[0];
    const sumTxt=rawObj.isDamage?`💥 ${toInt(rawObj.finalDmg,0)} ${rawObj.pool==='mlp'?'mLP':'LP'}${rawObj.hzZone?` (${rawObj.hzZone})`:''}${rawObj.thresholdLabel?` • ${rawObj.thresholdLabel}`:''}`:rawObj.isHz?`W100 = ${r0?.r} (${rawObj.hzZone||'Zone'})`:rawObj.isCustomDice?`${rawObj.customFormula} = ${rawObj.customTotal}`:rawObj.res.length===1
      ?`${r0.r} (${r0.crit?'★ KRIT! ':''}${r0.ok?('EG '+r0.eg):'MEG '+r0.meg})`
      :`${rawObj.res.filter(x=>x.ok).length}/${rawObj.res.length} Erfolge`;
     toast(`${rawObj.wasSecret?'🕵️ Enthüllt – ':''}🎲 Live-Wurf (${rawObj.charName||'Spieler'}): ${rawObj.label||'Probe'} → ${sumTxt}`);
   }
   hooks.onDiceRoll?.(rawObj);
}
function hasAnyRelevantActiveInitiative(){
  const map=CLOUD.registry?.initiatives;
  if(!map||typeof map!=='object') return false;
  if(INI.open) return true;
  if(!UI.inLobby&&S?.charId){
    const ownCamp=getCharCampaignId(S.charId);
    if(map[ownCamp]?.active) return true;
    if(Object.values(map).some(st=>st&&st.active&&Array.isArray(st.entries)&&st.entries.some(e=>e&&e.charId===S.charId))) return true;
  }
  const activeLive=getActiveLiveCampaignId();
  return Boolean(map[activeLive]?.active);
}
export function resetRegistrySyncCooldown(){
  lastRegistryPushMs=0;
  lastRegistryPullMs=0;
}
export function stopLiveDiceChannel(){
  if(liveDiceES){try{liveDiceES.close();}catch(e){} liveDiceES=null;}
  if(liveDicePollTimer){clearInterval(liveDicePollTimer);liveDicePollTimer=null;}
  liveDiceTopicCur='';
  CLOUD.diceConnected=false;
}
export function initLiveDiceChannel(){
  if(!CLOUD.currentUser) return;
  try{
    if(!liveDiceBC&&typeof BroadcastChannel!=='undefined'){
      liveDiceBC=new BroadcastChannel('scherbensturm_live_dice_bc');
      liveDiceBC.onmessage=ev=>{if(ev?.data&&CLOUD.currentUser) handleIncomingDicePayload(ev.data,true);};
    }
  }catch(e){}
  const connectSSE=(force=false)=>{
    if(!CLOUD.currentUser) return;
    try{
      const topic=getLiveDiceTopic();
      if(!topic||CLOUD.liveRelayEnabled===false){
        if(liveDiceES){try{liveDiceES.close();}catch(e){} liveDiceES=null;}
        liveDiceTopicCur='';
        if(CLOUD.diceConnected){CLOUD.diceConnected=false;updateLobbyLiveDiceDOM();}
        return;
      }
      const closed=liveDiceES&&liveDiceES.readyState===2;
      if(!force&&liveDiceES&&!closed&&liveDiceTopicCur===topic) return;
      if(liveDiceES){try{liveDiceES.close();}catch(e){} liveDiceES=null;}
      liveDiceTopicCur=topic;
      if(typeof EventSource!=='undefined'){
        liveDiceES=new EventSource(`https://ntfy.sh/${encodeURIComponent(topic)}/sse`);
        liveDiceES.onopen=()=>{CLOUD.diceConnected=true;updateLobbyLiveDiceDOM();};
        liveDiceES.onerror=()=>{CLOUD.diceConnected=false;updateLobbyLiveDiceDOM();};
        liveDiceES.onmessage=ev=>{
          if(!ev?.data||!CLOUD.currentUser||CLOUD.liveRelayEnabled===false) return;
          try{
            const outer=JSON.parse(ev.data);
            if(outer&&outer.event==='message'){
              const rawMsg=typeof outer.message==='string'?outer.message.trim():'';
              if(rawMsg.startsWith('{')||rawMsg.startsWith('[')){
                handleIncomingDicePayload(JSON.parse(rawMsg),true);
              }else if(outer.attachment&&typeof outer.attachment.url==='string'&&/^https:\/\/ntfy\.sh\//i.test(outer.attachment.url)){
                fetch(outer.attachment.url).then(r=>r.ok?r.text():'').then(txt=>{
                  const t=String(txt||'').trim();
                  if(t.startsWith('{')||t.startsWith('[')) handleIncomingDicePayload(JSON.parse(t),true);
                }).catch(()=>{});
              }
            }else if(outer&&((outer.id&&Array.isArray(outer.res))||LIVE_EVENT_TYPES.has(outer.type))){
              handleIncomingDicePayload(outer,true);
            }
          }catch(err){warnCatch('Live-Wurf parsen',err);}
        };
      }
    }catch(e){warnCatch('Live-Kanal',e);}
  };
  connectSSE(false);
  if(!liveFocusListenersBound&&typeof document!=='undefined'){
    liveFocusListenersBound=true;
    document.addEventListener('visibilitychange',()=>{
      if(!CLOUD.currentUser) return;
      if(document.hidden){
        if(CLOUD_SYNC.dirty&&!CLOUD.viewingRemote&&UI.sheetLoaded&&!UI.inLobby&&canWriteCurrentSheetToCloud()){
          sendKeepaliveSnapshot();
        }
        return;
      }
      refreshOpenSheetLiveState(false);
      connectSSE(false);
      syncCloudRegistry(false);
      if(Date.now()-lastAuthRefreshMs>AUTH_REFRESH_INTERVAL_MS){
        fetchAuthSession({retries:1}).catch(()=>{});
      }
    });
    window.addEventListener('online',()=>{
      if(!CLOUD.currentUser) return;
      connectSSE(true);
      syncCloudRegistry(false);
      refreshOpenSheetLiveState(false);
    });
  }
  if(!liveDicePollTimer){
    let lastLivePollMs=0;
    let lastSheetPollMs=0;
    liveDicePollTimer=setInterval(()=>{
      if(!CLOUD.currentUser||document.hidden) return;
      if(CLOUD.liveRelayEnabled===false&&liveDiceES){
        try{liveDiceES.close();}catch(e){}
        liveDiceES=null;
        liveDiceTopicCur='';
        CLOUD.diceConnected=false;
      }else if(liveDiceES&&liveDiceES.readyState===2){
        connectSSE(true);
      }
      const now=Date.now();
      if(isOpenSheetMatching(S?.charId)){
        const sheetGap=CLOUD.diceConnected?12000:6000;
        if(now-lastSheetPollMs>=sheetGap-250){
          lastSheetPollMs=now;
          refreshOpenSheetLiveState(false);
        }
      }
      const iniActive=hasAnyRelevantActiveInitiative();
      const needsFast=Boolean(INI.open||iniActive);
      const needsPoll=Boolean(UI.inLobby||LD.open||needsFast);
      const minGap=needsPoll
        ?(CLOUD.diceConnected?(needsFast?2000:6000):1200)
        :(CLOUD.diceConnected?20000:8000);
      if(now-lastLivePollMs<minGap-250) return;
      lastLivePollMs=now;
      syncCloudRegistry(false);
    },4000);
  }
}
export function sendLiveBroadcast(payload){
  if(!CLOUD.currentUser) return;
  try{if(liveDiceBC) liveDiceBC.postMessage(payload);}catch(e){}
  try{hooks.sendRtcLive?.(payload);}catch(e){}
  try{
    const topic=getLiveDiceTopic();
    if(!topic||CLOUD.liveRelayEnabled===false) return;
    fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`,{method:'POST',body:JSON.stringify(payload)}).catch(()=>{});
  }catch(e){warnCatch('Live-Broadcast',e);}
}
export function publishLiveRoll(entry, forcePublic = false){
  if(!entry) return;
  if(!forcePublic && hasNiceRoll(entry)) triggerNiceEasterEgg();
  if(!entry.campaignId){
    if(UI.inLobby) entry.campaignId=getActiveLiveCampaignId();
    else if(entry.charId&&isEnemySheet(entry.charId)){
      const em=getEnemyMeta(entry.charId);
      const iniCamps=getInitiativeCampaignsForChar(entry.charId,{activeOnly:true,visibleOnly:false});
      if(CLOUD.activeCampaignId&&(em.campaignIds.includes(CLOUD.activeCampaignId)||iniCamps.includes(CLOUD.activeCampaignId))){
        entry.campaignId=CLOUD.activeCampaignId;
      }else if(iniCamps.length){
        entry.campaignId=iniCamps[0];
      }else if(em.campaignIds.length){
        entry.campaignId=em.campaignIds[0];
      }else{
        entry.campaignId=getActiveLiveCampaignId();
      }
    }else{
      entry.campaignId=getCharCampaignId(entry.charId||S.charId);
    }
  }
  // Zusätzliche Kampagnen (z. B. Initiative einer anderen Kampagne oder Ziel-Kampagne) persistent am Wurf merken
  const extraSet=new Set(Array.isArray(entry.extraCampaignIds)?entry.extraCampaignIds:[]);
  if(entry.charId){
    getInitiativeCampaignsForChar(entry.charId,{activeOnly:false,visibleOnly:false}).forEach(c=>extraSet.add(c));
  }
  if(entry.vsCharId){
    if(!isEnemySheet(entry.vsCharId)){
      const vc=getCharCampaignId(entry.vsCharId);
      if(vc) extraSet.add(vc);
    }
    getInitiativeCampaignsForChar(entry.vsCharId,{activeOnly:false,visibleOnly:false}).forEach(c=>extraSet.add(c));
  }
  extraSet.delete(entry.campaignId);
  if(extraSet.size) entry.extraCampaignIds=[...extraSet];
  if(!forcePublic && isSecretRollActive(entry.campaignId)){
    entry.isSecret=true;
    entry.wasSecret=true;
    entry.revealed=false;
    entry.originalTs=entry.originalTs||entry.ts||stamp();
    entry.originalTsMs=entry.originalTsMs||entry.tsMs||Date.now();
    if(!Array.isArray(CLOUD.secretRolls)) CLOUD.secretRolls=[];
    CLOUD.secretRolls.unshift(entry);
    if(CLOUD.secretRolls.length>30) CLOUD.secretRolls.length=30;
    saveSecretRollsLocal();
    UI.lastSecretRollId=entry.id;
    toast('🕵️ Geheimer SL-Wurf gespeichert (nicht im Live-Feed).');
    if(D.open) hooks.renderDice?.();
    return;
  }
   if(!forcePublic) UI.lastSecretRollId='';
   mergeDiceFeeds([entry]);
   updateLobbyLiveDiceDOM();
   hooks.onDiceRoll?.(entry);
   sendLiveBroadcast(entry);
  syncCloudRegistry(true);
}
export function formatSecretRollSummary(r){
  if(!r) return '';
  if(r.isDamage){
    return `💥 ${toInt(r.finalDmg,0)} ${r.pool==='mlp'?'mLP':'LP'}${r.hzZone?` • 🎯 ${r.hzZone}`:''}${r.thresholdLabel?` • ${r.thresholdLabel}`:''}`;
  }
  if(r.isHz){
    const r0=r.res?.[0]?.r??'-';
    return `W100 = ${r0} • 🎯 ${r.hzZone||'Trefferzone'}`;
  }
  if(r.isCustomDice){
    const cForm=r.customFormula||`${(r.customRolls||r.res||[]).length}W${r.customSides||'?'}${toInt(r.customMod,0)?fmtSign(toInt(r.customMod,0)):''}`;
    const cTot=r.customTotal!==undefined?r.customTotal:((r.customRolls||[]).reduce((a,b)=>a+b,0)+toInt(r.customMod,0));
    return `${cForm} = ${cTot}`;
  }
  const res=Array.isArray(r.res)?r.res:[];
  if(res.length===1){
    const x=res[0];
    return `W100: ${x.r} [≤${r.th}] → ${x.crit?'★ KRIT ':''}${x.ok?('EG '+x.eg):'MEG '+x.meg}`;
  }
  if(res.length>1){
    const w=res.filter(x=>x.ok).length, c=res.filter(x=>x.crit).length;
    return `${res.length}× W100 [≤${r.th}] → ${w}/${res.length} Erfolge${c?` • ★${c}`:''}`;
  }
  return '';
}
export function revealSecretRoll(rollId){
  const item=(CLOUD.secretRolls||[]).find(x=>x&&x.id===rollId);
  if(!item){toast('ℹ️ Geheimwurf nicht gefunden.');return;}
  if(!canUseSecretRolls(item.campaignId)) return;
  if(item.revealed){toast('ℹ️ Dieser Geheimwurf wurde bereits enthüllt.');return;}
  const revealEntry=clone(item);
  revealEntry.wasSecret=true;
  revealEntry.isSecret=false;
  revealEntry.revealed=true;
  revealEntry.revealedAt=stamp();
  revealEntry.originalTs=item.originalTs||item.ts||stamp();
  revealEntry.ts=item.originalTs||item.ts;
  revealEntry.tsMs=Date.now();
  revealEntry.campaignId=item.campaignId||getActiveLiveCampaignId();
  publishLiveRoll(revealEntry, true);
  item.revealed=true;
  item.revealedAt=revealEntry.revealedAt;
  saveSecretRollsLocal();
  if(D.open) hooks.renderDice?.();
  toast('👁️ Geheimwurf im Live-Feed enthüllt!');
}
let liveNoteSyncTimer = null;
export function publishLiveCampNote(noteMsg){
  if(!noteMsg||typeof noteMsg!=='object') return;
  noteMsg.type = 'campnote_live';
  noteMsg.senderTabId = LIVE_TAB_ID;
  noteMsg.tsMs = Date.now();
  sendLiveBroadcast(noteMsg);
  clearTimeout(liveNoteSyncTimer);
  liveNoteSyncTimer = setTimeout(() => syncCloudRegistry(true), 1200);
}
export function clearLiveDiceFeed(){
  const campId=getActiveLiveCampaignId();
  if(!canClearLiveDice(campId)){
    CLOUD.confirmClearDice=false;
    updateLobbyLiveDiceDOM();
    toast('🔒 Nur der Admin oder ein Spielleiter dieser Kampagne kann den Live-Würfellog leeren.');
    return;
  }
  const clr=Date.now();
  if(!CLOUD.registry.diceClearedByCamp||typeof CLOUD.registry.diceClearedByCamp!=='object') CLOUD.registry.diceClearedByCamp={};
  CLOUD.registry.diceClearedByCamp[campId]=clr;
  const keepEntry=e=>{
    const ts=toInt(e?.tsMs,0);
    if(ts>clr) return true;
    const vis=getRollVisibleCampaignIds(e);
    return vis.some(cid=>cid!==campId&&ts>toInt(CLOUD.registry?.diceClearedByCamp?.[cid],0));
  };
  CLOUD.diceFeed=(CLOUD.diceFeed||[]).filter(keepEntry);
  CLOUD.registry.diceFeed=(CLOUD.registry.diceFeed||[]).filter(keepEntry);
  CLOUD.confirmClearDice=false;
  saveDiceFeedLocal(); saveRegistryLocal();
  updateLobbyLiveDiceDOM();
  sendLiveBroadcast({type:'clear_dice',campaignId:campId,clearedAt:clr,senderTabId:LIVE_TAB_ID});
  syncCloudRegistry(true);
  toast('🗑️ Live-Würfellog geleert');
}

export const getCloudEndpoint=()=>{const base=String(CLOUD.serverUrl||'').trim().replace(/\/+$/,'');return `${base}/.netlify/functions/sheets`;};
export const getAuthEndpoint=()=>{const base=String(CLOUD.serverUrl||'').trim().replace(/\/+$/,'');return `${base}/.netlify/functions/auth`;};

export async function callAuthApi(action, payload={}){
  try{
    const res=await cloudFetch(getAuthEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({action,...payload})
    });
    const data=await res.json().catch(()=>null);
    if(res.status===404){
      CLOUD.authServerAvailable=false;
      return {ok:false,status:404,offline:true,data:data||{error:'Auth-Server nicht erreichbar.'}};
    }
    if(data&&typeof data==='object') CLOUD.authServerAvailable=true;
    return {ok:res.ok,status:res.status,offline:false,data:data||{error:`HTTP ${res.status}`}};
  }catch(e){
    return {ok:false,status:0,offline:true,data:{error:'Auth-Server nicht erreichbar.'}};
  }
}

export function applyAuthSessionState(data){
  if(!data||typeof data!=='object') return;
  CLOUD.authChecked=true;
  if(data.configured===false){
    CLOUD.authConfigured=false;
    CLOUD.currentUser='';
    CLOUD.isAdmin=false;
    CLOUD.isSuperAdmin=false;
    CLOUD.has2fa=false;
    CLOUD.deviceTrusted=false;
    CLOUD.backupCodesRemaining=0;
    CLOUD.totpEnabledAtMs=0;
    CLOUD.usersWith2fa=[];
    CLOUD.mustChangePassword=false;
    CLOUD.coAdmins=[];
    CLOUD.hasInviteCode=false;
    CLOUD.inviteCode='';
    CLOUD.liveDiceTopic='';
    try{localStorage.removeItem('scherbensturm_cloud_admin');}catch(e){}
    return;
  }
  CLOUD.authConfigured=true;
  if(data.superAdminKey) CLOUD.superAdminKey=String(data.superAdminKey).trim().toLowerCase()||'snikkas';
  if(data.inviteRequired!==undefined) CLOUD.inviteRequired=data.inviteRequired!==false;
  if(data.hasAnyUsers!==undefined) CLOUD.hasAnyUsers=Boolean(data.hasAnyUsers);
  if(data.authenticated===true){
    CLOUD.currentUser=String(data.user||'').trim();
    CLOUD.isAdmin=Boolean(data.isAdmin);
    CLOUD.isSuperAdmin=Boolean(data.isSuperAdmin);
    CLOUD.has2fa=Boolean(data.has2fa);
    CLOUD.deviceTrusted=Boolean(data.deviceTrusted);
    CLOUD.backupCodesRemaining=Number(data.backupCodesRemaining||0);
    CLOUD.totpEnabledAtMs=Number(data.totpEnabledAtMs||0);
    CLOUD.usersWith2fa=Array.isArray(data.usersWith2fa)?data.usersWith2fa.map(x=>String(x||'').trim().toLowerCase()).filter(Boolean):[];
    CLOUD.mustChangePassword=Boolean(data.mustChangePassword);
    CLOUD.coAdmins=Array.isArray(data.coAdmins)?data.coAdmins.map(x=>String(x||'').trim().toLowerCase()).filter(Boolean):[];
    if(data.hasInviteCode!==undefined) CLOUD.hasInviteCode=Boolean(data.hasInviteCode);
    if(data.inviteCode!==undefined) CLOUD.inviteCode=String(data.inviteCode||'');
    if(data.liveRelayEnabled!==undefined) CLOUD.liveRelayEnabled=data.liveRelayEnabled!==false;
    if(data.liveDiceTopic!==undefined) CLOUD.liveDiceTopic=String(data.liveDiceTopic||'').trim();
    lastAuthRefreshMs=Date.now();
    safeStorageSet('scherbensturm_cloud_user',CLOUD.currentUser);
    try{localStorage.removeItem('scherbensturm_cloud_admin');}catch(e){}
  }else if(data.authenticated===false){
    CLOUD.currentUser='';
    CLOUD.isAdmin=false;
    CLOUD.isSuperAdmin=false;
    CLOUD.has2fa=false;
    CLOUD.deviceTrusted=false;
    CLOUD.backupCodesRemaining=0;
    CLOUD.totpEnabledAtMs=0;
    CLOUD.usersWith2fa=[];
    CLOUD.mustChangePassword=false;
    CLOUD.coAdmins=[];
    CLOUD.hasInviteCode=false;
    CLOUD.inviteCode='';
    CLOUD.liveDiceTopic='';
    try{localStorage.removeItem('scherbensturm_cloud_user');localStorage.removeItem('scherbensturm_cloud_admin');}catch(e){}
  }
}

export async function fetchAuthSession({ retries = 1 } = {}){
  let res=await callAuthApi('me');
  let left=Math.max(0,toInt(retries,0));
  while((res.offline||res.status>=500)&&left>0){
    left-=1;
    await new Promise(resolve=>setTimeout(resolve,600));
    res=await callAuthApi('me');
  }
  if(res.offline||res.status>=500){
    if(!CLOUD.currentUser){
      if(res.offline) CLOUD.authServerAvailable=false;
      CLOUD.authChecked=true;
    }
    return res;
  }
  if(res.data&&typeof res.data==='object'){
    applyAuthSessionState(res.data);
  }
  return res;
}

export async function authLogin(username,password,{rememberMe=true}={}){
  const res=await callAuthApi('login',{username,password,rememberMe:rememberMe!==false});
  if(res.ok&&res.data&&!res.data.needs2fa) applyAuthSessionState(res.data);
  return res;
}

export async function authVerify2fa(code,{trustDevice=false}={}){
  const res=await callAuthApi('verify2fa',{code,trustDevice:Boolean(trustDevice)});
  if(res.ok&&res.data) applyAuthSessionState(res.data);
  return res;
}

export async function authTotpSetupStart(){
  return await callAuthApi('totpSetupStart');
}

export async function authTotpSetupConfirm(code){
  const res=await callAuthApi('totpSetupConfirm',{code});
  if(res.ok&&res.data){
    CLOUD.has2fa=true;
    CLOUD.backupCodesRemaining=Number(res.data.backupCodesRemaining??8);
    CLOUD.totpEnabledAtMs=Number(res.data.totpEnabledAtMs||Date.now());
    if(Array.isArray(res.data.usersWith2fa)){
      CLOUD.usersWith2fa=res.data.usersWith2fa.map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
    }
  }
  return res;
}

export async function authTotpDisable(password,code){
  const res=await callAuthApi('totpDisable',{password,code});
  if(res.ok){
    CLOUD.has2fa=false;
    CLOUD.backupCodesRemaining=0;
    CLOUD.totpEnabledAtMs=0;
    if(Array.isArray(res.data?.usersWith2fa)){
      CLOUD.usersWith2fa=res.data.usersWith2fa.map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
    }
  }
  return res;
}

export async function authRegenerateBackupCodes(password,code){
  const res=await callAuthApi('regenerateBackupCodes',{password,code});
  if(res.ok&&res.data){
    CLOUD.backupCodesRemaining=Number(res.data.backupCodesRemaining??8);
  }
  return res;
}

export async function authAdminReset2fa(targetUser){
  const res=await callAuthApi('adminReset2fa',{targetUser});
  if(res.ok&&Array.isArray(res.data?.usersWith2fa)){
    CLOUD.usersWith2fa=res.data.usersWith2fa.map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
  }
  return res;
}

export async function authRegister(username,password,inviteCode=''){
  const res=await callAuthApi('register',{username,password,inviteCode});
  if(res.ok&&res.data) applyAuthSessionState(res.data);
  return res;
}

export async function authLogout(allDevices=false){
  const res=await callAuthApi(allDevices?'logoutAll':'logout');
  applyAuthSessionState({configured:CLOUD.authConfigured,authenticated:false,superAdminKey:CLOUD.superAdminKey,inviteRequired:CLOUD.inviteRequired,hasAnyUsers:CLOUD.hasAnyUsers});
  return res;
}

export async function authChangePassword(currentPassword,newPassword){
  const res=await callAuthApi('changePassword',{currentPassword,newPassword});
  if(res.ok&&res.data){
    CLOUD.mustChangePassword=Boolean(res.data.mustChangePassword);
    if(res.data.liveRelayEnabled!==undefined) CLOUD.liveRelayEnabled=res.data.liveRelayEnabled!==false;
    if(res.data.liveDiceTopic!==undefined) CLOUD.liveDiceTopic=String(res.data.liveDiceTopic||'').trim();
    if(CLOUD.currentUser&&!CLOUD.mustChangePassword) initLiveDiceChannel();
  }
  return res;
}

export async function authAdminResetPassword(targetUser){
  return await callAuthApi('adminResetPassword',{targetUser});
}

export async function authSetCoAdmin(targetUser,enabled){
  const res=await callAuthApi('setCoAdmin',{targetUser,enabled:Boolean(enabled)});
  if(res.ok&&Array.isArray(res.data?.coAdmins)){
    CLOUD.coAdmins=res.data.coAdmins.map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
  }
  return res;
}

export async function authSetInviteCode({inviteCode='',generate=false}={}){
  const res=await callAuthApi('setInviteCode',{inviteCode,generate:Boolean(generate)});
  if(res.ok&&res.data){
    CLOUD.hasInviteCode=Boolean(res.data.hasInviteCode);
    CLOUD.inviteCode=String(res.data.inviteCode||'');
    CLOUD.inviteRequired=res.data.inviteRequired!==false;
  }
  return res;
}

export async function authSetLiveRelay({enabled,rotate=false}={}){
  const payload={};
  if(typeof enabled==='boolean') payload.enabled=enabled;
  if(rotate) payload.rotate=true;
  const res=await callAuthApi('setLiveRelay',payload);
  if(res.ok&&res.data){
    CLOUD.liveRelayEnabled=res.data.liveRelayEnabled!==false;
    CLOUD.liveDiceTopic=CLOUD.liveRelayEnabled?String(res.data.liveDiceTopic||'').trim():'';
    if(CLOUD.currentUser) initLiveDiceChannel();
  }
  return res;
}

export async function authEmergencyRecovery(recoveryCode,newPassword,reset2fa=false){
  const res=await callAuthApi('emergencyRecovery',{recoveryCode,newPassword,reset2fa:Boolean(reset2fa)});
  if(res.ok&&res.data) applyAuthSessionState(res.data);
  return res;
}

export async function authRenameUser(oldName,newName){
  return await callAuthApi('renameUser',{oldName,newName});
}

export async function authAdminDeleteUser(targetUser){
  const res=await callAuthApi('adminDeleteUser',{targetUser});
  if(res.ok&&Array.isArray(res.data?.coAdmins)){
    CLOUD.coAdmins=res.data.coAdmins.map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
  }
  if(res.ok&&Array.isArray(res.data?.usersWith2fa)){
    CLOUD.usersWith2fa=res.data.usersWith2fa.map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
  }
  return res;
}
export async function syncCloudRegistry(push=false,opts={}){
  if(!push){
    if(registryPushInFlight>0||(Date.now()-lastRegistryPushMs<2500)) return;
    if(registryPullFlight) return registryPullFlight;
    if(!opts?.force&&CLOUD.registryLoaded&&(Date.now()-lastRegistryPullMs<1500)) return;
    const job=syncCloudRegistryImpl(false,opts);
    registryPullFlight=job.finally(()=>{ if(registryPullFlight===job) registryPullFlight=null; });
    return registryPullFlight;
  }
  return syncCloudRegistryImpl(true,opts);
}
async function syncCloudRegistryImpl(push=false,opts={}){
  if(!CLOUD.currentUser) return;
  if(!push&&(registryPushInFlight>0||(Date.now()-lastRegistryPushMs<2500))) return;
  const allowCampaignDelete=Boolean(opts?.allowCampaignDelete);
  const hadLoadedRegistry=Boolean(CLOUD.registryLoaded);
  if(push){
    if(registryPushInFlight>0){
      registryPushQueued=true;
      if(allowCampaignDelete) registryPushQueuedAllowCampDel=true;
      return;
    }
    registryPushInFlight++;
    CLOUD.registryLoaded=true;
  }
  const localSnap=push?clone({
    users:CLOUD.registry.users||{},
    claims:CLOUD.registry.claims||{},
    charCampaigns:CLOUD.registry.charCampaigns||{},
    enemyMeta:CLOUD.registry.enemyMeta||{},
    enemyFolders:normalizeEnemyFolders(CLOUD.registry.enemyFolders),
    initiatives:CLOUD.registry.initiatives||{},
    publicNotes:CLOUD.registry.publicNotes||{},
    campaignSharedNotes:CLOUD.registry.campaignSharedNotes||{},
    deletedCharIds:Array.isArray(CLOUD.registry.deletedCharIds)?[...new Set(CLOUD.registry.deletedCharIds.map(x=>String(x||'').trim()).filter(Boolean))]:[],
    campaigns:normalizeCampaigns(CLOUD.registry.campaigns),
    gmUsers:Array.isArray(CLOUD.registry.gmUsers)?[...new Set(CLOUD.registry.gmUsers.map(u=>String(u||'').trim()).filter(Boolean))]:[],
    lobbyLogo:String(CLOUD.registry.lobbyLogo??''),
    diceClearedAt:toInt(CLOUD.registry.diceClearedAt,0),
    diceClearedByCamp:clone(CLOUD.registry.diceClearedByCamp||{}),
    charLobby:(CLOUD.registry.charLobby&&typeof CLOUD.registry.charLobby==='object')?clone(CLOUD.registry.charLobby):{},
    charStats:(CLOUD.registry.charStats&&typeof CLOUD.registry.charStats==='object')?clone(CLOUD.registry.charStats):{}
  }):null;
  try{
    const getRes=await fetchJsonNoStore(`${getCloudEndpoint()}?id=${encodeURIComponent(REGISTRY_ID)}`);
    if(getRes.ok){
      const rem=await getRes.json();
      if(rem&&typeof rem==='object'&&rem.registry){
        if(!push&&(registryPushInFlight>0||(Date.now()-lastRegistryPushMs<2500))) return;
        const _regSig=(reg,feed)=>JSON.stringify({
          diceFeed:feed||[],
          publicNotes:reg?.publicNotes||{},
          campaignSharedNotes:reg?.campaignSharedNotes||{},
          campaigns:reg?.campaigns||[],
          claims:reg?.claims||{},
          charCampaigns:reg?.charCampaigns||{},
          enemyMeta:reg?.enemyMeta||{},
          enemyFolders:reg?.enemyFolders||[],
          initiatives:reg?.initiatives||{},
          users:reg?.users||{},
          charLobby:reg?.charLobby||{},
          charStats:reg?.charStats||{},
          gmUsers:reg?.gmUsers||[],
          lobbyLogo:reg?.lobbyLogo||'',
          diceClearedAt:toInt(reg?.diceClearedAt,0),
          diceClearedByCamp:reg?.diceClearedByCamp||{}
        });
        const prevSig=!push?_regSig(CLOUD.registry,CLOUD.diceFeed):'';
        const prevEnemySig=!push?JSON.stringify(CLOUD.registry?.enemyMeta||{}):'';
        const prevIniSig=!push?JSON.stringify(CLOUD.registry?.initiatives||{}):'';
        const curUserKeyPre=!push&&CLOUD.currentUser?findUserKeyByName(CLOUD.currentUser):'';
        const prevUserThemeSig=!push&&curUserKeyPre?JSON.stringify(CLOUD.registry.users?.[curUserKeyPre]?.themePrefs||null):'';
        const clrAt=Math.max(toInt(rem.registry.diceClearedAt,0),toInt(localSnap?localSnap.diceClearedAt:CLOUD.registry.diceClearedAt,0));
        const mergedDiceClearedByCamp={};
        const remByCamp=(rem.registry.diceClearedByCamp&&typeof rem.registry.diceClearedByCamp==='object')?rem.registry.diceClearedByCamp:{};
        const locByCamp=localSnap?(localSnap.diceClearedByCamp||{}):(CLOUD.registry.diceClearedByCamp||{});
        new Set([...Object.keys(remByCamp),...Object.keys(locByCamp)]).forEach(k=>{
          mergedDiceClearedByCamp[k]=Math.max(toInt(remByCamp[k],0),toInt(locByCamp[k],0));
        });
        const mergedClaims={...(rem.registry.claims||{})};
        const srcClaims=localSnap?localSnap.claims:(CLOUD.registry.claims||{});
        Object.entries(srcClaims).forEach(([k,v])=>{mergedClaims[k]=v??'';});
        if(!push){
          Object.entries(rem.registry.claims||{}).forEach(([k,v])=>{mergedClaims[k]=v??'';});
        }
        const mergedCharCampaigns={...(rem.registry.charCampaigns||{})};
        const srcCharCamps=localSnap?localSnap.charCampaigns:(CLOUD.registry.charCampaigns||{});
        Object.entries(srcCharCamps).forEach(([k,v])=>{mergedCharCampaigns[k]=String(v||'default').trim()||'default';});
        if(!push){
          Object.entries(rem.registry.charCampaigns||{}).forEach(([k,v])=>{mergedCharCampaigns[k]=String(v||'default').trim()||'default';});
        }
        const mergedPublicNotes={...(rem.registry.publicNotes||{})};
        const srcPublicNotes=localSnap?localSnap.publicNotes:(CLOUD.registry.publicNotes||{});
        Object.entries(srcPublicNotes||{}).forEach(([k,v])=>{if(v&&typeof v==='object')mergedPublicNotes[k]={...v};});
        if(!push){
          Object.entries(rem.registry.publicNotes||{}).forEach(([k,v])=>{if(v&&typeof v==='object')mergedPublicNotes[k]={...v};});
        }
        const mergedCampaignSharedNotes={...(rem.registry.campaignSharedNotes||{})};
        const srcCampSharedNotes=localSnap?localSnap.campaignSharedNotes:(CLOUD.registry.campaignSharedNotes||{});
        Object.entries(srcCampSharedNotes||{}).forEach(([k,v])=>{if(Array.isArray(v))mergedCampaignSharedNotes[k]=clone(v);});
        if(!push){
          Object.entries(rem.registry.campaignSharedNotes||{}).forEach(([k,v])=>{if(Array.isArray(v))mergedCampaignSharedNotes[k]=clone(v);});
        }
        const remHasCamps=Array.isArray(rem.registry.campaigns)&&rem.registry.campaigns.length>0;
        const remCamps=remHasCamps?normalizeCampaigns(rem.registry.campaigns):[];
        const locCamps=push?normalizeCampaigns(localSnap.campaigns):normalizeCampaigns(CLOUD.registry.campaigns);
        let mergedCampaigns;
        if(push){
          if(!hadLoadedRegistry&&remHasCamps){
            const remIds=new Set(remCamps.map(c=>c.id));
            const extraLoc=locCamps.filter(c=>c.id!=='default'&&!remIds.has(c.id));
            mergedCampaigns=normalizeCampaigns([...remCamps,...extraLoc]);
          }else if(!allowCampaignDelete&&remHasCamps){
            const locIds=new Set(locCamps.map(c=>c.id));
            const missingRem=remCamps.filter(c=>c.id!=='default'&&!locIds.has(c.id));
            mergedCampaigns=missingRem.length?normalizeCampaigns([...locCamps,...missingRem]):locCamps;
          }else{
            mergedCampaigns=locCamps;
          }
        }else{
          mergedCampaigns=remHasCamps?remCamps:locCamps;
        }
        const validCampIds=new Set(mergedCampaigns.map(c=>c.id));
        const activeCampIds=new Set(mergedCampaigns.filter(c=>c&&(c.id==='default'||!c.archived)).map(c=>c.id));
        Object.keys(mergedCharCampaigns).forEach(cid=>{
          if(!activeCampIds.has(mergedCharCampaigns[cid])) mergedCharCampaigns[cid]='default';
        });
        const srcUsers=localSnap?localSnap.users:(CLOUD.registry.users||{});
        const srcDelIds=localSnap?(localSnap.deletedCharIds||[]):(Array.isArray(CLOUD.registry.deletedCharIds)?CLOUD.registry.deletedCharIds:[]);
        const remDelIds=Array.isArray(rem.registry.deletedCharIds)?rem.registry.deletedCharIds:null;
        pruneTrashOverrides();
        pruneArchiveOverrides();
        const mergedDeletedCharIds=(push
          ?(!hadLoadedRegistry&&remDelIds!==null
            ?[...new Set([...remDelIds,...srcDelIds].map(x=>String(x||'').trim()).filter(Boolean))]
            :[...new Set(srcDelIds.map(x=>String(x||'').trim()).filter(Boolean))])
          :[...new Set((remDelIds!==null?remDelIds:srcDelIds).map(x=>String(x||'').trim()).filter(Boolean))]
        ).filter(did=>recentTrashOverrides.get(did)?.status!=='restored'&&recentArchiveOverrides.get(did)?.status!=='unarchived');
        const delSet=new Set(mergedDeletedCharIds);
        const hiddenActiveIds=new Set();
        for(const [ovId,ov] of recentTrashOverrides.entries()){
          if(ov?.status==='trashed') hiddenActiveIds.add(ovId);
        }
        for(const [ovId,ov] of recentArchiveOverrides.entries()){
          if(ov?.status==='archived') hiddenActiveIds.add(ovId);
        }
        const remEnemyMeta=(rem.registry.enemyMeta&&typeof rem.registry.enemyMeta==='object')?rem.registry.enemyMeta:{};
        const locEnemyMeta=localSnap?(localSnap.enemyMeta||{}):(CLOUD.registry.enemyMeta||{});
        const mergedEnemyMeta={};
        new Set([...Object.keys(remEnemyMeta),...Object.keys(locEnemyMeta)]).forEach(cid=>{
          if(!cid||delSet.has(cid)||hiddenActiveIds.has(cid)) return;
          const rEm=remEnemyMeta[cid], lEm=locEnemyMeta[cid];
          if(rEm&&!lEm){
            mergedEnemyMeta[cid]=normalizeEnemyMeta(rEm,validCampIds);
          }else if(lEm&&!rEm){
            mergedEnemyMeta[cid]=normalizeEnemyMeta(lEm,validCampIds);
          }else if(rEm&&lEm){
            const rTs=toInt(rEm.updatedAtMs,0), lTs=toInt(lEm.updatedAtMs,0);
            const pickLoc=(lTs>rTs)||(lTs===rTs&&push);
            mergedEnemyMeta[cid]=normalizeEnemyMeta(pickLoc?lEm:rEm,validCampIds);
          }
        });
        delSet.forEach(did=>{delete mergedPublicNotes[did];delete mergedEnemyMeta[did];});
        hiddenActiveIds.forEach(hid=>{
          delete mergedClaims[hid];
          delete mergedCharCampaigns[hid];
          delete mergedPublicNotes[hid];
          delete mergedEnemyMeta[hid];
        });
        Object.keys(mergedPublicNotes).forEach(cid=>{
          if(mergedEnemyMeta[cid]){delete mergedPublicNotes[cid];return;}
          if(mergedCharCampaigns[cid]) mergedPublicNotes[cid].campaignId=mergedCharCampaigns[cid];
          if(mergedClaims[cid]!==undefined) mergedPublicNotes[cid].owner=mergedClaims[cid];
        });
        const rawUsers=push?{...(rem.registry.users||{}),...srcUsers}:(rem.registry.users&&typeof rem.registry.users==='object'?rem.registry.users:srcUsers);
        const mergedUsers={};
        Object.entries(rawUsers||{}).forEach(([uk,uv])=>{
          if(uv&&typeof uv==='object'&&!uv._deleted){
            const locUser=srcUsers?.[uk];
            const remUser=rem.registry.users?.[uk];
            const fbObj=push?remUser:locUser;
            const avatarVal=uv.avatar!==undefined?String(uv.avatar||''):String(fbObj?.avatar||'');
            const mergedTp=mergeThemePrefs(locUser?.themePrefs,remUser?.themePrefs,push);
            const nextU={...uv,avatar:avatarVal};
            if(mergedTp){
              nextU.themePrefs=sanitizeThemePrefsForRegistry(mergedTp,uk).cleanPrefs;
            }else{
              delete nextU.themePrefs;
            }
            applyUserAccountFields(nextU, locUser, remUser, push);
            mergedUsers[uk]=nextU;
          }
        });
        const remInitiatives=(rem.registry.initiatives&&typeof rem.registry.initiatives==='object')?rem.registry.initiatives:{};
        const locInitiatives=localSnap?(localSnap.initiatives||{}):(CLOUD.registry.initiatives||{});
        const mergedInitiatives={};
        new Set([...Object.keys(remInitiatives),...Object.keys(locInitiatives)]).forEach(cid=>{
          if(!cid||!validCampIds.has(cid)) return;
          const rIn=remInitiatives[cid], lIn=locInitiatives[cid];
          if(rIn&&!lIn) mergedInitiatives[cid]=normalizeInitiativeState(rIn);
          else if(lIn&&!rIn) mergedInitiatives[cid]=normalizeInitiativeState(lIn);
          else if(rIn&&lIn){
            const rRev=toInt(rIn.rev,0), lRev=toInt(lIn.rev,0);
            const rTs=toInt(rIn.updatedAtMs,0), lTs=toInt(lIn.updatedAtMs,0);
            const pickLoc=(lRev!==rRev)?(lRev>rRev):((lTs>rTs)||(lTs===rTs&&push));
            let chosen=pickLoc?lIn:rIn;
            const other=pickLoc?rIn:lIn;
            const lWipe=toInt(lIn.wipedAt,0), rWipe=toInt(rIn.wipedAt,0);
            if(lWipe && lWipe>=toInt(rIn.updatedAtMs,0) && lWipe>=rWipe) chosen=lIn;
            else if(rWipe && rWipe>=toInt(lIn.updatedAtMs,0) && rWipe>lWipe) chosen=rIn;
            const live=CLOUD.registry?.initiatives?.[cid];
            if(live && (toInt(live.rev,0)>toInt(chosen.rev,0) || (toInt(live.wipedAt,0) && toInt(live.wipedAt,0)>=toInt(chosen.updatedAtMs,0) && !(chosen.entries||[]).length===false && toInt(live.wipedAt,0)>=toInt(chosen.wipedAt,0)))) chosen=live;
            const normChosen=normalizeInitiativeState(chosen);
            const normOther=normalizeInitiativeState(other);
            if(normChosen.active&&normOther.active&&normChosen.round===normOther.round&&toInt(normChosen.wipedAt,0)===toInt(normOther.wipedAt,0)){
              const otherById=new Map(normOther.entries.map(e=>[e.id,e]));
              const otherByChar=new Map(normOther.entries.filter(e=>e.charId).map(e=>[e.charId,e]));
              normChosen.entries.forEach(e=>{
                const oe=otherById.get(e.id)||(e.charId?otherByChar.get(e.charId):null);
                if(oe&&toInt(oe.actions?.updatedAt,0)>toInt(e.actions?.updatedAt,0)){
                  e.actions=oe.actions;
                }
              });
            }
            mergedInitiatives[cid]=normChosen;
          }
        });
        const accountMeta=mergeAccountRegistry(rem.registry, localSnap||CLOUD.registry, push, delSet);
        hiddenActiveIds.forEach(hid=>{delete accountMeta.charLobby[hid];});
        CLOUD.registry={
          users:mergedUsers,
          claims:mergedClaims,
          charCampaigns:mergedCharCampaigns,
          enemyMeta:mergedEnemyMeta,
          enemyFolders:push
            ?(!hadLoadedRegistry&&(!localSnap.enemyFolders||!localSnap.enemyFolders.length)&&Array.isArray(rem.registry.enemyFolders)&&rem.registry.enemyFolders.length
              ?normalizeEnemyFolders(rem.registry.enemyFolders)
              :normalizeEnemyFolders(localSnap.enemyFolders))
            :normalizeEnemyFolders(Array.isArray(rem.registry.enemyFolders)?rem.registry.enemyFolders:(CLOUD.registry.enemyFolders||[])),
          initiatives:mergedInitiatives,
          publicNotes:mergedPublicNotes,
          campaignSharedNotes:mergedCampaignSharedNotes,
          deletedCharIds:mergedDeletedCharIds,
          campaigns:mergedCampaigns,
          gmUsers: push
            ?(!hadLoadedRegistry&&!(localSnap.gmUsers&&localSnap.gmUsers.length)&&Array.isArray(rem.registry.gmUsers)&&rem.registry.gmUsers.length
              ?[...rem.registry.gmUsers]
              :(localSnap.gmUsers||[]))
            :(Array.isArray(rem.registry.gmUsers)?rem.registry.gmUsers:(CLOUD.registry.gmUsers||[])),
          lobbyLogo: push
            ?(!hadLoadedRegistry&&!localSnap.lobbyLogo&&rem.registry.lobbyLogo
              ?String(rem.registry.lobbyLogo)
              :(localSnap.lobbyLogo??''))
            :(rem.registry.lobbyLogo!==undefined?String(rem.registry.lobbyLogo):(CLOUD.registry.lobbyLogo||'')),
          adminHash:'',
          diceClearedAt:clrAt,
          diceClearedByCamp:mergedDiceClearedByCamp,
          diceFeed:CLOUD.diceFeed||[],
          charLobby:accountMeta.charLobby,
          charStats:accountMeta.charStats
        };
        ensureAllRegistryUsers();
        CLOUD.list=(CLOUD.list||[]).filter(ch=>ch&&!delSet.has(ch.id));
        CLOUD.list.forEach(ch=>{
          if(ch&&ch.id){
            const cid=mergedCharCampaigns[ch.id]||ch.campaignId||'default';
            ch.campaignId=activeCampIds.has(cid)?cid:'default';
            CLOUD.registry.charCampaigns[ch.id]=ch.campaignId;
            if(mergedEnemyMeta[ch.id]){
              ch.sheetType='enemy';
              ch.enemyMeta=clone(mergedEnemyMeta[ch.id]);
            }
          }
        });
        if(!activeCampIds.has(CLOUD.activeCampaignId)) setActiveCampaign('default');
        if(S?.charId&&mergedEnemyMeta[S.charId]){
          S.sheetType='enemy';
          S.enemyMeta=clone(mergedEnemyMeta[S.charId]);
        }
        CLOUD.registryLoaded=true;
        mergeDiceFeeds(rem.registry.diceFeed||[],clrAt,mergedDiceClearedByCamp,push);
        const changed=push||_regSig(CLOUD.registry,CLOUD.diceFeed)!==prevSig;
        const enemyChanged=!push&&JSON.stringify(CLOUD.registry.enemyMeta||{})!==prevEnemySig;
        const iniChanged=!push&&JSON.stringify(CLOUD.registry.initiatives||{})!==prevIniSig;
        if(changed){
          if(!push) saveDiceFeedLocal();
          saveRegistryLocal();
          updateLobbyLiveDiceDOM();
        }
        if(iniChanged){
          hooks.updateInitiativeUI?.();
          if(D.open) hooks.renderDice?.();
        }
        if(enemyChanged){
          if(D.dMode==='character'&&D.oppCharId&&isEnemySheet(D.oppCharId)){
            const activeCamp=UI.inLobby?getActiveLiveCampaignId():getCharCampaignId(S.charId);
            if(!canSeeEnemyInDice(D.oppCharId,activeCamp)){
              D.oppCharId=''; D.oppWeaponId=''; D.oppSkillId=''; D.oppSitActive={};
            }
          }
          if(D.open) hooks.renderDice?.();
          if(UI.inLobby) hooks.renderMain?.();
          else if(isEnemySheet(S)) hooks.renderHeader?.();
        }
        if(!push&&CLOUD.currentUser){
          const curUserKeyPost=findUserKeyByName(CLOUD.currentUser);
          const nextUserThemeSig=curUserKeyPost?JSON.stringify(CLOUD.registry.users?.[curUserKeyPost]?.themePrefs||null):'';
          if(nextUserThemeSig&&nextUserThemeSig!==prevUserThemeSig){
            const isEditingSheet=Boolean(!UI.inLobby&&!UI.inHome&&UI.sheetLoaded);
            const baseFallbackAp=(isEditingSheet&&S.forms?.enabled&&isAlternateFormActive(S)&&getActiveForm(S)?.useOwnTheme&&getBaseForm(S)?.theme)
              ?clone(getBaseForm(S).theme)
              :(isEditingSheet?clone(S.appearance):null);
            applySessionTheme({
              allowSheetFallback:isEditingSheet,
              sheetFallbackAppearance:baseFallbackAp,
              sheetFallbackPalettes:isEditingSheet?clone(S.customPalettes||[]):null,
              preserveEditScope:UI.modal==='settings'
            });
            applyTheme();
            if(UI.modal==='settings'){syncPalDraftFromSlot();hooks.renderModal?.();}
          }
        }
      }
    }
    if(push){
      const cleanPushUsers={};
      Object.entries(CLOUD.registry.users||{}).forEach(([uk,uv])=>{
        if(uv&&typeof uv==='object'&&!uv._deleted){
          const nextU={...uv};
          if(nextU.themePrefs&&typeof nextU.themePrefs==='object'){
            nextU.themePrefs=sanitizeThemePrefsForRegistry(nextU.themePrefs,uk).cleanPrefs;
          }else{
            delete nextU.themePrefs;
          }
          cleanPushUsers[uk]=nextU;
        }
      });
      CLOUD.registry.users=cleanPushUsers;
      ensureAllRegistryUsers();
      CLOUD.registry.campaigns=normalizeCampaigns(CLOUD.registry.campaigns);
      const payload={charId:REGISTRY_ID,profile:{name:'__REGISTRY__'},registry:CLOUD.registry,_summary:{updatedAt:stamp()},...(allowCampaignDelete?{_allowCampaignDelete:true}:{})};
      await cloudFetch(getCloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      lastRegistryPushMs=Date.now();
      saveRegistryLocal();
    }else{
      lastRegistryPullMs=Date.now();
    }
  }catch(e){saveRegistryLocal();}
  finally{
    if(push){
      registryPushInFlight=Math.max(0,registryPushInFlight-1);
      lastRegistryPushMs=Date.now();
      if(registryPushQueued&&registryPushInFlight===0){
        const queuedAllowDel=registryPushQueuedAllowCampDel;
        registryPushQueued=false;
        registryPushQueuedAllowCampDel=false;
        setTimeout(()=>{syncCloudRegistry(true,queuedAllowDel?{allowCampaignDelete:true}:{});},60);
      }
    }
  }
}
export async function renameUserAccount(oldName,newName){
  ensureAllRegistryUsers();
  const rawOld=String(oldName||'').trim();
  const oldKey=findUserKeyByName(rawOld);
  const isSelf=Boolean(CLOUD.currentUser&&rawOld&&CLOUD.currentUser.trim().toLowerCase()===rawOld.toLowerCase());
  if(CLOUD.isAdmin!==true&&!isSelf){
    toast('🔒 Keine Berechtigung zum Umbenennen dieses Accounts.');
    return false;
  }
  if(!oldKey||!CLOUD.registry?.users?.[oldKey]){
    toast(`⚠️ Account „${rawOld||String(oldName||'')}“ wurde nicht gefunden.`);
    return false;
  }
  const cleanNew=String(newName??'').trim();
  if(!cleanNew){
    toast('⚠️ Bitte einen neuen Benutzernamen eingeben.');
    return false;
  }
  if(cleanNew.length>40){
    toast('⚠️ Benutzername darf maximal 40 Zeichen lang sein.');
    return false;
  }
  if(/[\x00-\x1F\x7F]/.test(cleanNew)||!/[\p{L}\p{N}]/u.test(cleanNew)){
    toast('⚠️ Ungültiger Benutzername (keine Steuerzeichen oder reinen Sonderzeichen erlaubt).');
    return false;
  }
  const newLow=cleanNew.toLowerCase();
  if(newLow==='__admin__'||newLow==='gast'){
    toast(`⚠️ Der Benutzername „${cleanNew}“ ist reserviert und nicht erlaubt.`);
    return false;
  }
  if(cleanNew===oldKey){
    toast('ℹ️ Der neue Benutzername ist identisch mit dem aktuellen Namen.');
    return false;
  }
  const conflictKey=findUserKeyByName(cleanNew);
  if(conflictKey&&conflictKey.toLowerCase()!==oldKey.toLowerCase()){
    toast(`⚠️ Der Benutzername „${conflictKey}“ ist bereits vergeben.`);
    return false;
  }
  if(CLOUD.authServerAvailable){
    const authRes=await authRenameUser(oldKey,cleanNew);
    if(!authRes.ok&&!authRes.offline){
      toast(`🔒 ${authRes.data?.error||'Umbenennung vom Server abgelehnt.'}`);
      return false;
    }
  }
  const oldLow=oldKey.toLowerCase();
  const isOldUser=v=>String(v||'').trim().toLowerCase()===oldLow;
  const replaceUserInArr=arr=>{
    if(!Array.isArray(arr)) return arr;
    const out=[], seen=new Set();
    arr.forEach(item=>{
      const s=String(item||'').trim();
      if(!s) return;
      const next=isOldUser(s)?cleanNew:s;
      const low=next.toLowerCase();
      if(!seen.has(low)){
        seen.add(low);
        out.push(next);
      }
    });
    return out;
  };
  const existingRec=ensureUserRecord(oldKey,CLOUD.registry.users[oldKey],null);
  const nextHistory=[...(Array.isArray(existingRec.nameHistory)?existingRec.nameHistory:[])];
  nextHistory.push({from:oldKey,to:cleanNew,at:stamp(),atMs:Date.now()});
  const updatedRecord={
    ...existingRec,
    userId:existingRec.userId,
    passHash:existingRec.passHash,
    createdAt:existingRec.createdAt,
    avatar:existingRec.avatar,
    nameHistory:nextHistory,
    ...(existingRec.themePrefs?{themePrefs:clone(existingRec.themePrefs)}:{})
  };
  if(oldKey!==cleanNew){
    CLOUD.registry.users[cleanNew]=updatedRecord;
    CLOUD.registry.users[oldKey]={_deleted:true};
  }else{
    CLOUD.registry.users[oldKey]=updatedRecord;
  }
  const ownedCharIds=new Set();
  if(CLOUD.registry.claims&&typeof CLOUD.registry.claims==='object'){
    Object.keys(CLOUD.registry.claims).forEach(cid=>{
      if(isOldUser(CLOUD.registry.claims[cid])){
        ownedCharIds.add(cid);
        CLOUD.registry.claims[cid]=cleanNew;
      }
    });
  }
  if(Array.isArray(CLOUD.registry.gmUsers)){
    CLOUD.registry.gmUsers=replaceUserInArr(CLOUD.registry.gmUsers);
  }
  if(Array.isArray(CLOUD.registry.campaigns)){
    CLOUD.registry.campaigns.forEach(c=>{
      if(!c||typeof c!=='object') return;
      if(Array.isArray(c.allowedUsers)) c.allowedUsers=replaceUserInArr(c.allowedUsers);
      if(Array.isArray(c.gmUsers)) c.gmUsers=replaceUserInArr(c.gmUsers);
    });
  }
  if(CLOUD.registry.publicNotes&&typeof CLOUD.registry.publicNotes==='object'){
    Object.values(CLOUD.registry.publicNotes).forEach(pn=>{
      if(pn&&typeof pn==='object'&&isOldUser(pn.owner)) pn.owner=cleanNew;
    });
  }
  if(CLOUD.registry.campaignSharedNotes&&typeof CLOUD.registry.campaignSharedNotes==='object'){
    Object.values(CLOUD.registry.campaignSharedNotes).forEach(pages=>{
      if(!Array.isArray(pages)) return;
      pages.forEach(pg=>{
        if(!pg||typeof pg!=='object') return;
        if(isOldUser(pg.lastEditor)) pg.lastEditor=cleanNew;
        if(isOldUser(pg.originOwner)) pg.originOwner=cleanNew;
      });
    });
  }
  const migrateDiceFeeds=()=>{
    [CLOUD.registry.diceFeed,CLOUD.diceFeed].forEach(feed=>{
      if(!Array.isArray(feed)) return;
      feed.forEach(r=>{
        if(r&&typeof r==='object'&&isOldUser(r.playerName)) r.playerName=cleanNew;
      });
    });
  };
  migrateDiceFeeds();
  saveDiceFeedLocal();
  (CLOUD.list||[]).forEach(ch=>{
    if(ch&&ch.id&&isOldUser(ch.owner)){
      ownedCharIds.add(ch.id);
      ch.owner=cleanNew;
    }
  });
  if(isOldUser(S.owner)){
    S.owner=cleanNew;
    save(false);
  }
  if(isOldUser(CLOUD.currentUser)){
    CLOUD.currentUser=cleanNew;
    try{
      safeStorageSet('scherbensturm_cloud_user',cleanNew);
      if(oldLow!==newLow){
        migrateUserLocalBgMap(oldKey,cleanNew);
        const oldStyleKey=`scherbensturm_lobby_style_${oldLow}`;
        const newStyleKey=`scherbensturm_lobby_style_${newLow}`;
        const oldStyleVal=localStorage.getItem(oldStyleKey);
        if(oldStyleVal!==null){
          safeStorageSet(newStyleKey,oldStyleVal);
          localStorage.removeItem(oldStyleKey);
        }
        const oldNotifKey=`scherbensturm_notif_seen_${oldLow}`;
        const newNotifKey=`scherbensturm_notif_seen_${newLow}`;
        const oldNotifVal=localStorage.getItem(oldNotifKey);
        if(oldNotifVal!==null){
          safeStorageSet(newNotifKey,oldNotifVal);
          localStorage.removeItem(oldNotifKey);
        }
      }
    }catch(e){console.warn('Lokale Nutzerdaten umbenennen fehlgeschlagen:', e);}
  }
  await syncCloudRegistry(true);
  if(oldKey!==cleanNew){
    delete CLOUD.registry.users[oldKey];
  }
  migrateDiceFeeds();
  saveDiceFeedLocal();
  saveRegistryLocal();
  for(const cid of ownedCharIds){
    if(!cid||cid===REGISTRY_ID||cid===LIBRARY_ID||cid===PATCHNOTES_ID||cid===FEEDBACK_ID||cid===ICON_STORE_ID) continue;
    try{
      const res=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(cid)}`,{headers:getSheetAuthHeaders()});
      if(!res.ok) continue;
      const data=await res.json();
      if(!data||data.error) continue;
      if(isOldUser(data.owner)||isOldUser(data._summary?.owner)||!data.owner){
        data.owner=cleanNew;
        if(!data._summary||typeof data._summary!=='object') data._summary={};
        data._summary.owner=cleanNew;
        await cloudFetch(getCloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      }
    }catch(e){warnCatch('Charakter umbenennen',e);}
  }
  if(typeof FEEDBACK==='object'&&FEEDBACK&&typeof saveFeedbackStore==='function'){
    if(isOldUser(FEEDBACK.backlogUser)) FEEDBACK.backlogUser=cleanNew;
    try{
      await saveFeedbackStore(store=>{
        let fbChanged=false;
        (store.items||[]).forEach(it=>{
          if(!it||typeof it!=='object') return;
          if(isOldUser(it.author)){it.author=cleanNew;fbChanged=true;}
          (it.messages||[]).forEach(m=>{
            if(m&&typeof m==='object'&&!m.isAdmin&&isOldUser(m.author)){
              m.author=cleanNew;
              fbChanged=true;
            }
          });
        });
        (store.backlog||[]).forEach(b=>{
          if(b&&typeof b==='object'&&isOldUser(b.author)){
            b.author=cleanNew;
            fbChanged=true;
          }
        });
        return fbChanged;
      },'');
    }catch(e){warnCatch('Feedback umbenennen',e);}
  }
  if(UI.profileUser&&isOldUser(UI.profileUser)) UI.profileUser=cleanNew;
  hooks.renderHeader?.();
  hooks.renderMain?.();
  hooks.renderModal?.();
  updateLobbyLiveDiceDOM();
  if(typeof updateNotifBadges==='function') updateNotifBadges();
  toast(`✅ Benutzername „${oldKey}“ wurde zu „${cleanNew}“ umbenannt.`);
  return true;
}
export function addCampaignAllowedUser(rawName){
  if(!canManageCampaign(CLOUD.activeCampaignId)) return;
  const clean=String(rawName||'').trim();
  if(!clean){toast('⚠️ Bitte einen Spielernamen eingeben oder auswählen.');return;}
  const camps=getCampaigns();
  const camp=camps.find(c=>c.id===CLOUD.activeCampaignId);
  if(!camp) return;
  if(!Array.isArray(camp.allowedUsers)) camp.allowedUsers=[];
  const known=sortAlpha([
    ...Object.keys(CLOUD.registry.users||{}),
    ...Object.values(CLOUD.registry.claims||{}),
    ...camps.flatMap(c=>c.allowedUsers||[]),
    ...(CLOUD.currentUser?[CLOUD.currentUser]:[])
  ]);
  const canonical=known.find(u=>u.toLowerCase()===clean.toLowerCase())||clean;
  if(camp.allowedUsers.some(u=>u.toLowerCase()===canonical.toLowerCase())){
    toast(`ℹ️ „${canonical}“ ist dieser Kampagne bereits zugeordnet.`);
    return;
  }
  camp.allowedUsers.push(canonical);
  CLOUD.registry.campaigns=normalizeCampaigns(camps);
  saveRegistryLocal();
  hooks.renderModal?.();
  syncCloudRegistry(true);
  toast(`👤 „${canonical}“ zu „${camp.name}“ zugeordnet!`);
}
export function removeCampaignAllowedUser(rawName){
  if(!canManageCampaign(CLOUD.activeCampaignId)) return;
  const clean=String(rawName||'').trim();
  if(!clean) return;
  const camps=getCampaigns();
  const camp=camps.find(c=>c.id===CLOUD.activeCampaignId);
  if(!camp||!Array.isArray(camp.allowedUsers)) return;
  camp.allowedUsers=camp.allowedUsers.filter(u=>u.toLowerCase()!==clean.toLowerCase());
  CLOUD.registry.campaigns=normalizeCampaigns(camps);
  saveRegistryLocal();
  hooks.renderMain?.();
  hooks.renderModal?.();
  syncCloudRegistry(true);
  toast(`👤 „${clean}“ aus „${camp.name}“ entfernt.`);
}
export function archiveCampaignById(campId){
  if(!CLOUD.isAdmin) return false;
  const targetId=String(campId||'').trim();
  if(!targetId||targetId==='default') return false;
  const camps=getCampaigns();
  const camp=camps.find(c=>c.id===targetId);
  if(!camp) return false;
  if(camp.archived) return true;
  const campName=camp.name||'Kampagne';
  camp.archived=true;
  camp.archivedAt=stamp();
  camp.archivedAtMs=Date.now();
  CLOUD.registry.campaigns=normalizeCampaigns(camps);
  if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
  const affectedIds=[];
  (CLOUD.list||[]).forEach(ch=>{
    if(!ch||!ch.id||isEnemySheet(ch.id)) return;
    const rawC=String(CLOUD.registry.charCampaigns[ch.id]||ch.campaignId||'default').trim();
    if(rawC===targetId){
      ch.campaignId='default';
      CLOUD.registry.charCampaigns[ch.id]='default';
      affectedIds.push(ch.id);
    }
  });
  Object.keys(CLOUD.registry.charCampaigns).forEach(cid=>{
    if(CLOUD.registry.charCampaigns[cid]===targetId){
      CLOUD.registry.charCampaigns[cid]='default';
      if(!affectedIds.includes(cid)) affectedIds.push(cid);
    }
  });
  if(S?.campaignId===targetId&&!isEnemySheet(S)){S.campaignId='default';save(false);}
  if(CLOUD.registry.enemyMeta&&typeof CLOUD.registry.enemyMeta==='object'){
    Object.keys(CLOUD.registry.enemyMeta).forEach(eid=>{
      const em=CLOUD.registry.enemyMeta[eid];
      if(em&&em.diceVisibleByCamp&&em.diceVisibleByCamp[targetId]){
        delete em.diceVisibleByCamp[targetId];
        em.updatedAtMs=Date.now();
        const li=(CLOUD.list||[]).find(c=>c&&c.id===eid);
        if(li&&li.enemyMeta?.diceVisibleByCamp) delete li.enemyMeta.diceVisibleByCamp[targetId];
      }
    });
  }
  if(CLOUD.registry.initiatives?.[targetId]?.active){
    CLOUD.registry.initiatives[targetId].active=false;
    CLOUD.registry.initiatives[targetId].updatedAtMs=Date.now();
    CLOUD.registry.initiatives[targetId].rev=toInt(CLOUD.registry.initiatives[targetId].rev,0)+1;
  }
  if(CLOUD.activeCampaignId===targetId) setActiveCampaign('default');
  CLOUD.campAction='';
  CLOUD.confirmArchCampId=null;
  CLOUD.confirmDelCampId=null;
  saveRegistryLocal();
  syncCloudRegistry(true);
  sendLiveBroadcast({type:'campaigns_live',action:'archive',campId:targetId,campaigns:CLOUD.registry.campaigns,senderTabId:LIVE_TAB_ID,tsMs:Date.now()});
  affectedIds.forEach(cid=>{
    updateCloudCharacterMeta(cid,d=>{d.campaignId='default';if(d._summary)d._summary.campaignId='default';},'');
  });
  hooks.renderMain?.();
  hooks.renderHeader?.();
  hooks.renderModal?.();
  if(LD.open) hooks.renderLiveDice?.();
  if(INI.open) hooks.renderInitiativeWindow?.();
  updateLobbyLiveDiceDOM();
  toast(`📦 Kampagne „${campName}“ archiviert${affectedIds.length?` (${affectedIds.length} ${affectedIds.length===1?'Charakter':'Charaktere'} → Allgemein verschoben)`:''}.`);
  return true;
}
export function restoreCampaignById(campId){
  if(!CLOUD.isAdmin) return false;
  const targetId=String(campId||'').trim();
  if(!targetId||targetId==='default') return false;
  const camps=getCampaigns();
  const camp=camps.find(c=>c.id===targetId);
  if(!camp) return false;
  const campName=camp.name||'Kampagne';
  camp.archived=false;
  camp.archivedAt='';
  camp.archivedAtMs=0;
  CLOUD.registry.campaigns=normalizeCampaigns(camps);
  CLOUD.confirmArchCampId=null;
  CLOUD.confirmDelCampId=null;
  saveRegistryLocal();
  syncCloudRegistry(true);
  sendLiveBroadcast({type:'campaigns_live',action:'restore',campId:targetId,campaigns:CLOUD.registry.campaigns,senderTabId:LIVE_TAB_ID,tsMs:Date.now()});
  hooks.renderMain?.();
  hooks.renderHeader?.();
  hooks.renderModal?.();
  if(LD.open) hooks.renderLiveDice?.();
  if(INI.open) hooks.renderInitiativeWindow?.();
  updateLobbyLiveDiceDOM();
  toast(`↩️ Kampagne „${campName}“ wiederhergestellt – wieder in der Lobby sichtbar!`);
  return true;
}
export function deleteCampaignById(campId){
  if(!CLOUD.isAdmin) return false;
  const delId=String(campId||'').trim();
  if(!delId||delId==='default') return false;
  const camps=getCampaigns();
  const delCamp=camps.find(c=>c.id===delId);
  if(!delCamp) return false;
  const delName=delCamp.name||'Kampagne';
  const nextCamps=normalizeCampaigns(camps.filter(c=>c.id!==delId));
  CLOUD.registry.campaigns=nextCamps;
  if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
  const affectedIds=[];
  (CLOUD.list||[]).forEach(ch=>{
    if(!ch||!ch.id) return;
    const rawC=String(CLOUD.registry.charCampaigns[ch.id]||ch.campaignId||'default').trim();
    if(rawC===delId){
      ch.campaignId='default';
      CLOUD.registry.charCampaigns[ch.id]='default';
      if(!isEnemySheet(ch.id)) affectedIds.push(ch.id);
    }
  });
  Object.keys(CLOUD.registry.charCampaigns).forEach(cid=>{
    if(CLOUD.registry.charCampaigns[cid]===delId){
      CLOUD.registry.charCampaigns[cid]='default';
      if(!isEnemySheet(cid)&&!affectedIds.includes(cid)) affectedIds.push(cid);
    }
  });
  const validIds=new Set(nextCamps.map(c=>c.id));
  const affectedEnemyIds=[];
  if(!CLOUD.registry.enemyMeta||typeof CLOUD.registry.enemyMeta!=='object') CLOUD.registry.enemyMeta={};
  const allEnemyIds=new Set([
    ...Object.keys(CLOUD.registry.enemyMeta),
    ...(CLOUD.list||[]).filter(ch=>ch&&isEnemySheet(ch.id)).map(ch=>ch.id)
  ]);
  allEnemyIds.forEach(eid=>{
    const m=getEnemyMeta(eid);
    if(m.campaignIds.includes(delId)||m.diceVisibleByCamp?.[delId]){
      const nextM=normalizeEnemyMeta({
        ...m,
        campaignIds:m.campaignIds.filter(x=>x!==delId),
        diceVisibleByCamp:Object.fromEntries(Object.entries(m.diceVisibleByCamp||{}).filter(([k])=>k!==delId)),
        updatedAtMs:Date.now()
      },validIds);
      CLOUD.registry.enemyMeta[eid]=clone(nextM);
      const li=(CLOUD.list||[]).find(c=>c&&c.id===eid);
      if(li) li.enemyMeta=clone(nextM);
      if(S.charId===eid){S.enemyMeta=clone(nextM);save(false);}
      affectedEnemyIds.push({id:eid,meta:nextM});
    }
  });
  if(CLOUD.registry.initiatives&&CLOUD.registry.initiatives[delId]) delete CLOUD.registry.initiatives[delId];
  if(CLOUD.registry.campaignSharedNotes&&CLOUD.registry.campaignSharedNotes[delId]) delete CLOUD.registry.campaignSharedNotes[delId];
  if(CLOUD.registry.diceClearedByCamp&&CLOUD.registry.diceClearedByCamp[delId]) delete CLOUD.registry.diceClearedByCamp[delId];
  if(S?.campaignId===delId){S.campaignId='default';save(false);}
  if(CLOUD.activeCampaignId===delId) setActiveCampaign('default');
  CLOUD.campAction='';
  CLOUD.confirmArchCampId=null;
  CLOUD.confirmDelCampId=null;
  saveRegistryLocal();
  syncCloudRegistry(true,{allowCampaignDelete:true});
  sendLiveBroadcast({type:'campaigns_live',action:'delete',campId:delId,campaigns:CLOUD.registry.campaigns,senderTabId:LIVE_TAB_ID,tsMs:Date.now()});
  affectedIds.forEach(cid=>{
    updateCloudCharacterMeta(cid,d=>{d.campaignId='default';if(d._summary)d._summary.campaignId='default';},'');
  });
  affectedEnemyIds.forEach(({id:eid,meta:nm})=>{
    updateCloudCharacterMeta(eid,d=>{d.enemyMeta=clone(nm);if(d._summary)d._summary.enemyMeta=clone(nm);},'');
  });
  hooks.renderMain?.();
  hooks.renderHeader?.();
  hooks.renderModal?.();
  if(LD.open) hooks.renderLiveDice?.();
  if(INI.open) hooks.renderInitiativeWindow?.();
  updateLobbyLiveDiceDOM();
  toast(`🗑️ Kampagne „${delName}“ gelöscht${affectedIds.length?` (${affectedIds.length} ${affectedIds.length===1?'Charakter':'Charaktere'} → Allgemein verschoben)`:''}.`);
  return true;
}
export function toggleGlobalGMTag(rawName){
  if(!CLOUD.isAdmin) return;
  const clean=String(rawName||'').trim(); if(!clean) return;
  if(!Array.isArray(CLOUD.registry.gmUsers)) CLOUD.registry.gmUsers=[];
  const idx=CLOUD.registry.gmUsers.findIndex(u=>u.toLowerCase()===clean.toLowerCase());
  if(idx>=0){
    CLOUD.registry.gmUsers.splice(idx,1);
    getCampaigns().forEach(c=>{
      c.gmUsers=(c.gmUsers||[]).filter(u=>u.toLowerCase()!==clean.toLowerCase());
    });
    toast(`🎲 Spielleiter-Tag von „${clean}“ entfernt.`);
  }else{
    CLOUD.registry.gmUsers.push(clean);
    toast(`🎲 „${clean}“ zum Spielleiter ernannt!`);
  }
  saveRegistryLocal(); hooks.renderModal?.(); syncCloudRegistry(true);
}
export function addCampaignMainGM(rawName){
  if(!CLOUD.isAdmin) return;
  const clean=String(rawName||'').trim(); if(!clean) return;
  const camp=getCampaigns().find(c=>c.id===CLOUD.activeCampaignId);
  if(!camp||camp.id==='default') return;
  if(!Array.isArray(CLOUD.registry.gmUsers)) CLOUD.registry.gmUsers=[];
  if(!isGlobalGM(clean)) CLOUD.registry.gmUsers.push(clean);
  if(!Array.isArray(camp.gmUsers)) camp.gmUsers=[];
  if(!camp.gmUsers.some(u=>u.toLowerCase()===clean.toLowerCase())) camp.gmUsers.push(clean);
  if(!camp.allowedUsers.some(u=>u.toLowerCase()===clean.toLowerCase())) camp.allowedUsers.push(clean);
  saveRegistryLocal(); hooks.renderModal?.(); syncCloudRegistry(true);
  toast(`🎲 „${clean}“ als Spielleiter für „${camp.name}“ eingesetzt!`);
}
export function removeCampaignMainGM(rawName){
  if(!CLOUD.isAdmin) return;
  const clean=String(rawName||'').trim(); if(!clean) return;
  const camp=getCampaigns().find(c=>c.id===CLOUD.activeCampaignId);
  if(!camp) return;
  camp.gmUsers=(camp.gmUsers||[]).filter(u=>u.toLowerCase()!==clean.toLowerCase());
  saveRegistryLocal(); hooks.renderModal?.(); syncCloudRegistry(true);
  toast(`🎲 „${clean}“ als Haupt-Spielleiter von „${camp.name}“ entfernt.`);
}
export function archiveCharPublicNotesToCampaign(charId, explicitCampId=''){
  const campId = explicitCampId || getCharCampaignId(charId);
  if(!campId || campId === 'default') return;
  const pubEntry = CLOUD.registry.publicNotes?.[charId];
  const pages = (charId === S.charId && Array.isArray(S.campaignNotes)) ? extractPublicPages(S.campaignNotes) : (Array.isArray(pubEntry?.pages) ? pubEntry.pages : []);
  const validPages = pages.filter(pg => Boolean(stripHtml(pg?.content || '').trim()));
  if(!validPages.length) return;
  const shared = getCampaignSharedPages(campId);
  const originCharName = pubEntry?.charName || (charId === S.charId ? S.profile.name : '') || 'Ehemaliger Charakter';
  const originOwner = pubEntry?.owner || getCharOwner(charId) || '';
  let archived = false;
  validPages.forEach(pg => {
    const title = String(pg.title || 'Notiz');
    const content = String(pg.content || '');
    const alreadyExists = shared.some(sp => String(sp.title || '') === title && String(sp.content || '') === content && String(sp.originCharName || '') === originCharName);
    if(!alreadyExists){
      shared.push({ id: 'arch_' + uid(), title, content, updatedAt: pg.updatedAt || stamp(), lastEditor: pubEntry?.owner || '', originCharName, originOwner, isDetached: true });
      archived = true;
    }
  });
  if(archived) saveRegistryLocal();
}
export async function kickCharFromCampaign(charId){
  const curCampId=getCharCampaignId(charId);
  if(!curCampId||curCampId==='default') return;
  if(!CLOUD.isAdmin&&!canManageCampaign(curCampId)){toast('🔒 Nur Spielleiter oder der Admin dürfen Charaktere aus der Kampagne werfen.');return;}
  archiveCharPublicNotesToCampaign(charId, curCampId);
  if(CLOUD.registry.publicNotes) delete CLOUD.registry.publicNotes[charId];
  CLOUD.registry.charCampaigns[charId]='default';
  const ch=CLOUD.list.find(x=>x.id===charId); if(ch) ch.campaignId='default';
  if(S.charId===charId) S.campaignId='default';
  await updateCloudCharacterMeta(charId,data=>{data.campaignId='default';if(data._summary)data._summary.campaignId='default';},'🚪 Charakter aus der Kampagne geworfen (nun unter „Ohne Kampagne / Allgemein“).');
}
export async function duplicateCharacterSheet(charId){
  if(!CLOUD.currentUser&&!CLOUD.isAdmin){toast('🔒 Bitte zuerst anmelden.');return;}
  if(isEnemySheet(charId)&&!canViewEnemySheet(charId)){toast('Keine Berechtigung zum Kopieren dieses NSC-Bogens.');return;}
  try{
    let srcData=null;
    if(UI.sheetLoaded&&S.charId===charId&&!CLOUD.viewingRemote){srcData=clone(S);}
    else{
      const res=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(charId)}`,{headers:getSheetAuthHeaders()});
      if(res.ok) srcData=await res.json();
    }
    if(!srcData||srcData.error){toast('⚠️ Charakterdaten für Kopie konnten nicht geladen werden.');return;}
    const isEnemy=Boolean(srcData.sheetType==='enemy'||srcData._summary?.sheetType==='enemy'||isEnemySheet(charId));
    const newId=uid(), newOwner=CLOUD.currentUser||srcData.owner||'';
    srcData.charId=newId;
    srcData.owner=newOwner;
    srcData.campaignId='default';
    if(!srcData.profile) srcData.profile={};
    srcData.profile.name=`${String(srcData.profile.name||(isEnemy?'Vorlage':'Charakter')).trim()} (Kopie)`;
    if(isEnemy){
      const newMeta=normalizeEnemyMeta({isEnemy:false,campaignIds:[],diceVisibleByCamp:{},archived:false,category:srcData.enemyMeta?.category||'',stance:srcData.enemyMeta?.stance||'',updatedAtMs:Date.now()});
      srcData.sheetType='enemy';
      srcData.enemyMeta=newMeta;
      if(!CLOUD.registry.enemyMeta||typeof CLOUD.registry.enemyMeta!=='object') CLOUD.registry.enemyMeta={};
      CLOUD.registry.enemyMeta[newId]=clone(newMeta);
    }
    if(srcData._summary){
      srcData._summary.owner=newOwner;
      srcData._summary.campaignId='default';
      srcData._summary.updatedAt=stamp();
      if(isEnemy){srcData._summary.sheetType='enemy';srcData._summary.enemyMeta=clone(srcData.enemyMeta);}
    }
    if(newOwner) CLOUD.registry.claims[newId]=newOwner;
    CLOUD.registry.charCampaigns[newId]='default';
    if(!isEnemy) markCharPrivate(newId);
    await syncCloudRegistry(true);
    await cloudFetch(getCloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(srcData)});
    await fetchLobbyList(true);
    toast(isEnemy?`📋 Vorlagen-Kopie „${srcData.profile.name}“ angelegt!`:`📋 Kopie „${srcData.profile.name}“ unter „Ohne Kampagne / Allgemein“ angelegt!`);
  }catch(e){toast('⚠️ Kopieren fehlgeschlagen.');}
}
export function buildCharacterExportFilename(sheetData, fallbackMeta = null){
  const isEnemy=Boolean(sheetData?.sheetType==='enemy'||sheetData?._summary?.sheetType==='enemy'||fallbackMeta?.sheetType==='enemy');
  const fallbackBase=isEnemy?'Scherbensturm_NSC':'Scherbensturm_Charakter';
  const rawName=String(sheetData?.profile?.name||'').trim()||String(fallbackMeta?.name||'').trim();
  const safeName=(rawName||fallbackBase).replace(/[^a-zA-Z0-9äöüÄÖÜß_-]/g,'_').replace(/^_+|_+$/g,'')||fallbackBase;
  const lvl=Math.max(1,toInt(sheetData?.progression?.level??fallbackMeta?.level,1));
  return `${safeName}_Stufe${lvl}.json`;
}
const exportingCharIds=new Set();
export async function exportCloudCharacterJson(charId){
  const targetId=String(charId||'').trim();
  if(!targetId) return false;
  if(isEnemySheet(targetId)&&!canViewEnemySheet(targetId)){
    toast('🔒 Keine Berechtigung zum Exportieren dieses NSC-Bogens.');
    return false;
  }
  if(exportingCharIds.has(targetId)) return false;
  exportingCharIds.add(targetId);
  const listEntry=(CLOUD.list||[]).find(x=>x&&x.id===targetId)||(CLOUD.archivedList||[]).find(x=>x&&x.id===targetId)||(CLOUD.trashedList||[]).find(x=>x&&x.id===targetId)||null;
  let slowTimer=null;
  try{
    let srcData=null;
    if(UI.sheetLoaded&&S.charId===targetId&&!CLOUD.viewingRemote){
      srcData=clone(S);
    }else{
      slowTimer=setTimeout(()=>{
        const nm=String(listEntry?.name||'').trim();
        toast(nm?`⏳ Exportiere „${nm}“…`:'⏳ Export wird vorbereitet…');
      },350);
      const inflightForTarget=pendingSaveByCharId.get(targetId);
      if(inflightForTarget){
        await Promise.race([inflightForTarget,new Promise(r=>setTimeout(r,3500))]);
      }
      const res=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(targetId)}`,{
        headers:getSheetAuthHeaders(),
        cache:'no-store'
      });
      let data=null;
      try{ data=await res.json(); }catch(e){}
      if(!res.ok||!data||data.error){
        toast(`⚠️ ${data?.error||'Charakterbogen konnte nicht exportiert werden.'}`);
        return false;
      }
      srcData=data;
    }
    const isEnemy=Boolean(srcData.sheetType==='enemy'||srcData._summary?.sheetType==='enemy'||isEnemySheet(targetId));
    if(isEnemy&&!canViewEnemySheet({...srcData,id:targetId,charId:targetId})){
      toast('🔒 Dieser NSC-Bogen ist nur für die Spielleitung einsehbar.');
      return false;
    }
    const exportObj=clone(srcData);
    delete exportObj._trashed;
    delete exportObj._trashedAt;
    delete exportObj._trashedAtMs;
    delete exportObj._trashedBy;
    delete exportObj._archived;
    delete exportObj._archivedAt;
    delete exportObj._archivedAtMs;
    delete exportObj._archivedBy;
    delete exportObj._archivedPrevLobby;
    const filename=buildCharacterExportFilename(exportObj,listEntry);
    const blob=new Blob([JSON.stringify(exportObj,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;
    a.download=filename;
    if(document.body){
      document.body.appendChild(a);
      a.click();
      a.remove();
    }else{
      a.click();
    }
    setTimeout(()=>{try{URL.revokeObjectURL(url);}catch(e){}},1000);
    const dispName=String(exportObj.profile?.name||listEntry?.name||(isEnemy?'NSC':'Charakter')).trim();
    toast(isEnemy?`⬇ NSC „${dispName}“ exportiert (.json)`:`⬇ „${dispName}“ exportiert (.json)`);
    return true;
  }catch(e){
    toast('⚠️ Export fehlgeschlagen.');
    return false;
  }finally{
    if(slowTimer!==null) clearTimeout(slowTimer);
    exportingCharIds.delete(targetId);
  }
}
export function getCampaignSharedPages(campId){
  if(!CLOUD.registry.campaignSharedNotes||typeof CLOUD.registry.campaignSharedNotes!=='object'){
    CLOUD.registry.campaignSharedNotes={};
  }
  if(!Array.isArray(CLOUD.registry.campaignSharedNotes[campId])||!CLOUD.registry.campaignSharedNotes[campId].length){
    CLOUD.registry.campaignSharedNotes[campId]=[{id:'camp_main',title:'📖 Gemeinsame Notizen',content:'',updatedAt:'',lastEditor:'',isCampaignNative:true}];
  }
  return CLOUD.registry.campaignSharedNotes[campId];
}
export function extractPublicPages(notesArr,fallbackContent='',fallbackTs=''){
  if(Array.isArray(notesArr)){
    return notesArr.filter(n=>Boolean(n&&n.isPublic)).map(n=>({
      id:String(n.id||'cn_public'),
      title:String(n.title||'🌐 Öffentlich'),
      content:String(n.content||''),
      updatedAt:String(n.updatedAt||fallbackTs||'')
    }));
  }
  if(String(fallbackContent||'').trim()){
    return [{id:'cn_public',title:'🌐 Öffentlich',content:String(fallbackContent||''),updatedAt:String(fallbackTs||'')}];
  }
  return [];
}
export function upsertPublicNoteEntry(charId,data={}){
  const id=String(charId||data?.charId||'').trim();
  if(!id) return null;
  if(!CLOUD.registry.publicNotes||typeof CLOUD.registry.publicNotes!=='object') CLOUD.registry.publicNotes={};
  const cur=CLOUD.registry.publicNotes[id];
  const pages=Array.isArray(data.pages)?data.pages:(Array.isArray(cur?.pages)?cur.pages:[]);
  const entry={
    ...(cur||{}),
    charId:id,
    campaignId:String(data.campaignId||cur?.campaignId||getCharCampaignId(id)||'default'),
    charName:String(data.charName||cur?.charName||'Unbenannter Held'),
    avatar:data.avatar!==undefined?String(data.avatar||''):String(cur?.avatar||''),
    owner:data.owner!==undefined?String(data.owner??''):String(cur?.owner??getCharOwner(id)??''),
    content:data.content!==undefined?String(data.content??''):String(cur?.content??pages[0]?.content??''),
    updatedAt:String((data.updatedAt!==undefined&&data.updatedAt!=='')?data.updatedAt:(cur?.updatedAt??data.updatedAt??'')),
    pages
  };
  CLOUD.registry.publicNotes[id]=entry;
  return entry;
}
let lobbyListFlight=null;
export async function fetchLobbyList(silent=false){
  if(lobbyListFlight) return lobbyListFlight;
  const job=fetchLobbyListJob(silent);
  lobbyListFlight=job.finally(()=>{ if(lobbyListFlight===job) lobbyListFlight=null; });
  return lobbyListFlight;
}
async function fetchLobbyListJob(silent=false){
  if(!CLOUD.currentUser) return;
  const showLoader=!silent||!CLOUD.list.length;
  if(showLoader){CLOUD.loading=true; CLOUD.error=''; if(UI.inLobby){hooks.renderHeader?.();hooks.renderMain?.();}}
  else CLOUD.error='';
  try{
    const [,res]=await Promise.all([
      syncCloudRegistry(false),
      fetchJsonNoStore(getCloudEndpoint())
    ]);
    if(res.status===401) return;
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const data=await res.json();
    const validCampIds=new Set(getCampaigns().map(c=>c.id));
    const activeCampIds=new Set(getActiveCampaigns().map(c=>c.id));
    if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
    if(!CLOUD.registry.enemyMeta||typeof CLOUD.registry.enemyMeta!=='object') CLOUD.registry.enemyMeta={};
    if(!Array.isArray(CLOUD.registry.deletedCharIds)) CLOUD.registry.deletedCharIds=[];
    pruneTrashOverrides();
    pruneArchiveOverrides();
    pruneStatusOverrides();
    const delSet=new Set(CLOUD.registry.deletedCharIds);
    const rawItems=(Array.isArray(data)?data:[]).filter(ch=>ch&&ch.id!==REGISTRY_ID&&ch.name!=='__REGISTRY__'&&ch.id!==LIBRARY_ID&&ch.name!=='__POWER_LIBRARY__'&&ch.id!==PATCHNOTES_ID&&ch.name!=='__PATCHNOTES__'&&ch.id!==FEEDBACK_ID&&ch.name!=='__FEEDBACK__'&&ch.id!==ICON_STORE_ID&&ch.name!=='__CUSTOM_ICONS__'&&!delSet.has(ch.id));
    const serverIds=new Set(rawItems.map(ch=>ch.id));
    for(const [ovId,ov] of recentTrashOverrides.entries()){
      if(ov.status==='trashed'&&!serverIds.has(ovId)) recentTrashOverrides.delete(ovId);
      else if(ov.status==='restored'&&serverIds.has(ovId)) recentTrashOverrides.delete(ovId);
    }
    for(const [ovId,ov] of recentArchiveOverrides.entries()){
      if(ov.status==='archived'&&!serverIds.has(ovId)) recentArchiveOverrides.delete(ovId);
      else if(ov.status==='unarchived'&&serverIds.has(ovId)) recentArchiveOverrides.delete(ovId);
    }
    const filteredItems=rawItems.filter(ch=>recentTrashOverrides.get(ch.id)?.status!=='trashed'&&recentArchiveOverrides.get(ch.id)?.status!=='archived');
    for(const [ovId,ov] of recentTrashOverrides.entries()){
      if(ov.status==='restored'&&ov.item&&!filteredItems.some(ch=>ch.id===ovId)){
        filteredItems.push(clone(ov.item));
      }
    }
    for(const [ovId,ov] of recentArchiveOverrides.entries()){
      if(ov.status==='unarchived'&&ov.item&&!filteredItems.some(ch=>ch.id===ovId)){
        filteredItems.push(clone(ov.item));
      }
    }
    filteredItems.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
    CLOUD.list=filteredItems;
    CLOUD.list.forEach(ch=>{
      const stOv=recentStatusOverrides.get(ch.id);
      if(stOv){
        if(statusListSig(ch.activeStatuses)===stOv.sig){
          recentStatusOverrides.delete(ch.id);
        }else{
          ch.activeStatuses=clone(stOv.activeStatuses);
        }
      }
      if(ch.owner&&CLOUD.registry.claims[ch.id]===undefined) CLOUD.registry.claims[ch.id]=ch.owner;
      if(CLOUD.registry.charCampaigns[ch.id]===undefined){
        CLOUD.registry.charCampaigns[ch.id]=String(ch.campaignId||ch._summary?.campaignId||'default').trim()||'default';
      }
      const rawCamp=String(CLOUD.registry.charCampaigns[ch.id]||'default').trim()||'default';
      const effCamp=activeCampIds.has(rawCamp)?rawCamp:'default';
      ch.campaignId=effCamp;
      CLOUD.registry.charCampaigns[ch.id]=effCamp;
      const isEnemy=Boolean(ch.sheetType==='enemy'||ch._summary?.sheetType==='enemy'||CLOUD.registry.enemyMeta[ch.id]);
      if(isEnemy){
        ch.sheetType='enemy';
        const regEm=CLOUD.registry.enemyMeta[ch.id];
        const blobEm=(ch.enemyMeta&&typeof ch.enemyMeta==='object')?ch.enemyMeta:(ch._summary?.enemyMeta||null);
        const chosenEm=(regEm&&(!blobEm||toInt(regEm.updatedAtMs,0)>=toInt(blobEm.updatedAtMs,0)))?regEm:(blobEm||regEm);
        const normEm=normalizeEnemyMeta(chosenEm,validCampIds);
        CLOUD.registry.enemyMeta[ch.id]=normEm;
        ch.enemyMeta=clone(normEm);
        if(CLOUD.registry.publicNotes&&CLOUD.registry.publicNotes[ch.id]) delete CLOUD.registry.publicNotes[ch.id];
        return;
      }
      ch.sheetType='character';
      if(!CLOUD.registry.publicNotes||typeof CLOUD.registry.publicNotes!=='object') CLOUD.registry.publicNotes={};
      const curPub=CLOUD.registry.publicNotes[ch.id];
      const chPub=ch.publicNote??ch._summary?.publicNote;
      const chPages=Array.isArray(curPub?.pages)&&curPub.pages.length
        ?curPub.pages
        :(Array.isArray(ch.publicPages)&&ch.publicPages.length?ch.publicPages:(Array.isArray(ch._summary?.publicPages)&&ch._summary.publicPages.length?ch._summary.publicPages:null));
      if(curPub||chPub!==undefined||chPages){
        const initPages=chPages||extractPublicPages(ch.campaignNotes,String(curPub?.content||chPub||''),curPub?.updatedAt||ch.updatedAt||'');
        upsertPublicNoteEntry(ch.id,{
          campaignId:effCamp,
          charName:ch.name,
          avatar:ch.avatar!==undefined?ch.avatar:curPub?.avatar,
          owner:getCharOwner(ch.id),
          content:curPub?curPub.content:String(chPub??initPages[0]?.content??''),
          updatedAt:curPub?curPub.updatedAt:(ch.updatedAt||initPages[0]?.updatedAt||''),
          pages:initPages
        });
      }
    });
    saveRegistryLocal();
  }catch(err){
    CLOUD.error='Server-Endpunkt (/.netlify/functions/sheets) noch nicht erreichbar. Sobald das Projekt auf Netlify veröffentlicht ist, erscheinen hier alle Charakterbögen der Gruppe.';
    if(!silent) toast('Cloud-Lobby lokal nicht erreichbar (erst auf Netlify aktiv).');
  }finally{
    CLOUD.loading=false;
    if(UI.inLobby){hooks.renderHeader?.();hooks.renderMain?.();}
    else if(UI.inHome){
      hooks.renderHeader?.();
      if(!document.activeElement?.closest?.('#formLobbyAuth')) hooks.renderMain?.();
    }
  }
}
export function canWriteCurrentSheetToCloud(){
  if(CLOUD.viewingRemote||!S) return false;
  const cid=String(S.charId||'').trim();
  if(!cid) return true;
  if(isEnemySheet(S)) return canManageEnemySheet(S);
  const existingOwner=getCharOwner(cid);
  if(!existingOwner) return true;
  if(CLOUD.isAdmin) return true;
  const curCampForAuth=getCharCampaignId(cid);
  const isCampGMAuth=Boolean(curCampForAuth&&curCampForAuth!=='default'&&canManageCampaign(curCampForAuth,CLOUD.currentUser));
  if(isCampGMAuth) return true;
  return Boolean(CLOUD.currentUser&&existingOwner.toLowerCase()===CLOUD.currentUser.toLowerCase());
}
export function computeCharMetaSignature(st=S){
  if(!st) return '';
  const cid=String(st.charId||'').trim();
  const nm=String(st.profile?.name||'').trim();
  const av=String(st.profile?.avatar||'');
  const avSig=av?`${av.length}:${simpleHash(av)}:${fastHash2(av)}`:'';
  const own=String(st.owner||'').trim();
  const camp=String(st.campaignId||'default').trim()||'default';
  const stType=st.sheetType==='enemy'?'enemy':'character';
  const emSig=stType==='enemy'?JSON.stringify(st.enemyMeta||{}):'';
  const pubPages=stType==='enemy'?[]:(Array.isArray(st.campaignNotes)
    ?st.campaignNotes.filter(n=>Boolean(n&&n.isPublic)).map(n=>`${n.id||''}\x1f${n.title||''}\x1f${n.content||''}`)
    :[]);
  const raw=`${cid}\x1e${nm}\x1e${avSig}\x1e${own}\x1e${camp}\x1e${stType}\x1e${emSig}\x1e${pubPages.join('\x1d')}`;
  return `${raw.length}:${simpleHash(raw)}:${fastHash2(raw)}`;
}
export function resetCloudSyncState(opts={}){
  clearTimeout(CLOUD_SYNC.debounceTimer);
  CLOUD_SYNC.debounceTimer=null;
  clearTimeout(CLOUD_SYNC.retryTimer);
  CLOUD_SYNC.retryTimer=null;
  clearTimeout(cloudSyncTimer);
  cloudSyncTimer=null;
  CLOUD_SYNC.dirty=false;
  CLOUD_SYNC.retryStep=0;
  CLOUD_SYNC.pendingSilent=true;
  CLOUD_SYNC.pendingForceRegistry=false;
  CLOUD_SYNC.lastError='';
  CLOUD_SYNC.status=opts.status||'saved';
  if(opts.clearMeta){
    CLOUD_SYNC.lastMetaCharId='';
    CLOUD_SYNC.lastMetaSig='';
  }else if(opts.metaCharId!==undefined){
    CLOUD_SYNC.lastMetaCharId=String(opts.metaCharId||'');
    CLOUD_SYNC.lastMetaSig=String(opts.metaSig||'');
  }
  if(opts.lastSyncTs!==undefined) CLOUD.lastSyncTs=String(opts.lastSyncTs||'');
  CLOUD.error='';
  updateCloudSyncStatusDOM();
}
export function getCloudSyncBadgeInfo(){
  const isOffline=(typeof navigator!=='undefined'&&navigator.onLine===false);
  const canWrite=canWriteCurrentSheetToCloud();
  if(!canWrite){
    const own=getCharOwner(S.charId);
    return {
      state:'readonly',
      icon:'🔒',
      text:'',
      tip:own
        ?`Nur lokal gesichert (Bogen gehört „${own}“ – keine Server-Schreibrechte)`
        :'Nur lokal gesichert (keine Server-Schreibrechte)',
      aria:'Keine Schreibberechtigung für Server-Synchronisation',
      cls:'btn h-8 sm:h-9 w-8 sm:w-9 p-0 text-sm shrink-0 opacity-65 bdr-line cursor-default'
    };
  }
  if(CLOUD.syncing||CLOUD_SYNC.inFlight){
    return {
      state:'saving',
      icon:'⏳',
      text:'',
      tip:'Speichert… Änderungen werden automatisch auf dem Server gespeichert',
      aria:'Speichert automatisch auf dem Server',
      cls:'btn h-8 sm:h-9 w-8 sm:w-9 p-0 text-sm shrink-0 bdr-acc bg-acc-soft text-acc animate-pulse cursor-default'
    };
  }
  if(CLOUD_SYNC.status==='error'||(isOffline&&(CLOUD_SYNC.dirty||CLOUD_SYNC.debounceTimer!==null||CLOUD_SYNC.retryTimer!==null))){
    const reason=isOffline
      ?'Offline – Änderungen lokal gesichert. Automatischer Abgleich sobald wieder online.'
      :(CLOUD_SYNC.lastError||CLOUD.error||'Server nicht erreichbar – Änderungen lokal gesichert.');
    const retryLine=(!isOffline&&CLOUD_SYNC.retryTimer!==null)
      ?'\nAutomatischer Retry aktiv – zum sofortigen Versuch antippen.'
      :'\nZum sofortigen Retry antippen.';
    return {
      state:'error',
      icon:'⚠️',
      text:'',
      tip:`Synchronisation ausstehend\n${reason}${retryLine}`+(CLOUD.lastSyncTs?`\nZuletzt gespeichert: ${CLOUD.lastSyncTs}`:''),
      aria:'Synchronisation ausstehend oder fehlgeschlagen – antippen für sofortigen Retry',
      cls:'btn h-8 sm:h-9 w-8 sm:w-9 p-0 text-sm shrink-0 border-amber-400/70 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30 cursor-pointer'
    };
  }
  if(CLOUD_SYNC.dirty||CLOUD_SYNC.debounceTimer!==null){
    return {
      state:'pending',
      icon:'⏳',
      text:'',
      tip:'Speichert… Änderungen lokal gesichert – automatischer Server-Sync startet gleich'+(CLOUD.lastSyncTs?`\nZuletzt gespeichert: ${CLOUD.lastSyncTs}`:''),
      aria:'Änderungen ausstehend, speichert automatisch',
      cls:'btn h-8 sm:h-9 w-8 sm:w-9 p-0 text-sm shrink-0 bdr-acc bg-acc-soft text-acc opacity-90 cursor-default'
    };
  }
  if(isOffline){
    return {
      state:'offline',
      icon:'⚠️',
      text:'',
      tip:'Offline – Änderungen werden lokal gesichert und bei Verbindung automatisch synchronisiert.\nAntippen für sofortigen Retry.'+(CLOUD.lastSyncTs?`\nZuletzt gespeichert: ${CLOUD.lastSyncTs}`:''),
      aria:'Offline – antippen für sofortigen Retry',
      cls:'btn h-8 sm:h-9 w-8 sm:w-9 p-0 text-sm shrink-0 border-amber-400/70 bg-amber-500/15 text-amber-200 cursor-pointer'
    };
  }
  return {
    state:'saved',
    icon:'☁️',
    text:'',
    tip:CLOUD.lastSyncTs
      ?`Automatisch auf dem Server gespeichert\nZuletzt gespeichert: ${CLOUD.lastSyncTs}`
      :'Automatisches Server-Speichern aktiv',
    aria:CLOUD.lastSyncTs?`Automatisch gespeichert (${CLOUD.lastSyncTs})`:'Automatisches Server-Speichern aktiv',
    cls:'btn h-8 sm:h-9 w-8 sm:w-9 p-0 text-sm shrink-0 bdr-line bg-black/15 opacity-75 hover:opacity-100 cursor-default'
  };
}
export function renderCloudSyncBadgeHtml(){
  const info=getCloudSyncBadgeInfo();
  const txtHtml=info.text?`<span class="hidden sm:inline">${esc(info.text)}</span>`:'';
  return `<button type="button" id="cloudSyncStatus" data-action="cloud-sync-badge" data-sync-state="${info.state}" aria-label="${esc(info.aria)}" data-tip="${esc(info.tip)}" class="${info.cls}">${info.icon}${txtHtml}</button>`;
}
export function updateCloudSyncStatusDOM(){
  const el=$('cloudSyncStatus');
  if(el){
    const info=getCloudSyncBadgeInfo();
    el.dataset.syncState=info.state;
    el.setAttribute('aria-label',info.aria);
    el.dataset.tip=info.tip;
    el.className=info.cls;
    el.innerHTML=info.icon+(info.text?`<span class="hidden sm:inline">${esc(info.text)}</span>`:'');
  }
  updateHdrMenuDots();
}
export function scheduleCloudSyncRetry(){
  clearTimeout(CLOUD_SYNC.retryTimer);
  CLOUD_SYNC.retryTimer=null;
  if(CLOUD.viewingRemote||!UI.sheetLoaded||UI.inLobby||!canWriteCurrentSheetToCloud()) return;
  if(typeof navigator!=='undefined'&&navigator.onLine===false){
    updateCloudSyncStatusDOM();
    return;
  }
  const idx=Math.min(CLOUD_SYNC.retryStep,CLOUD_SYNC_RETRY_DELAYS.length-1);
  const delay=CLOUD_SYNC_RETRY_DELAYS[idx];
  CLOUD_SYNC.retryStep=Math.min(CLOUD_SYNC.retryStep+1,CLOUD_SYNC_RETRY_DELAYS.length-1);
  CLOUD_SYNC.retryTimer=setTimeout(()=>{
    CLOUD_SYNC.retryTimer=null;
    if(CLOUD.viewingRemote||!UI.sheetLoaded||UI.inLobby||!canWriteCurrentSheetToCloud()) return;
    if(!CLOUD_SYNC.dirty&&CLOUD_SYNC.status!=='error') return;
    if(CLOUD_SYNC.inFlight) return;
    pushToCloud(true,{fromRetry:true});
  },delay);
  updateCloudSyncStatusDOM();
}
let _resLiveTimer=null, _lastResLiveCharId='', _lastResLiveSig='';
const liveCharPatch=new Map();
export function getLiveCharPatch(charId){
  return liveCharPatch.get(String(charId||'').trim())||null;
}
function noteLiveChar(charId,patch){
  const id=String(charId||'').trim();
  if(!id||!patch||typeof patch!=='object') return;
  const prev=liveCharPatch.get(id)||{};
  const next={...prev,tsMs:Date.now()};
  if(Array.isArray(patch.activeStatuses)) next.activeStatuses=patch.activeStatuses;
  if(patch.secondary&&typeof patch.secondary==='object') next.secondary={...(prev.secondary||{}),...patch.secondary};
  if(patch.extra&&typeof patch.extra==='object') next.extra={...(prev.extra||{}),...patch.extra};
  if(Array.isArray(patch.extraBars)) next.extraBars=patch.extraBars;
  liveCharPatch.set(id,next);
}
function applyOpenSheetResourceSnapshot(cid,rawObj,sec,exOut){
  if(rawObj?.senderTabId&&rawObj.senderTabId===LIVE_TAB_ID) return false;
  if(UI.inLobby||!S?.charId||S.charId!==cid||!S.secondary) return false;
  let changed=false;
  ['lpCurrent','mlpCurrent','apCurrent','mapCurrent'].forEach(k=>{
    if(sec[k]===undefined||sec[k]===null) return;
    const next=toInt(sec[k],S.secondary[k]);
    if(toInt(S.secondary[k],next)!==next){ S.secondary[k]=next; changed=true; }
  });
  if(sec.cres!==undefined&&S.customRes){
    const next=toInt(sec.cres,S.customRes.current);
    if(toInt(S.customRes.current,next)!==next){ S.customRes.current=next; changed=true; }
  }
  if(Array.isArray(S.extraSecList)){
    Object.entries(exOut||{}).forEach(([exId,val])=>{
      const row=S.extraSecList.find(x=>x&&String(x.id)===String(exId));
      if(!row) return;
      const next=toInt(val,row.current);
      if(toInt(row.current,next)!==next){ row.current=next; changed=true; }
    });
    if(Array.isArray(rawObj.extraBars)){
      rawObj.extraBars.forEach(b=>{
        if(!b||b.id==='cres') return;
        const row=S.extraSecList.find(x=>x&&String(x.id)===String(b.id));
        if(!row) return;
        const next=toInt(b.current,row.current);
        if(toInt(row.current,next)!==next){ row.current=next; changed=true; }
      });
    }
  }
  if(Array.isArray(rawObj.appendedWounds)&&rawObj.appendedWounds.length){
    const curW=normWoundsList(S.wounds);
    const addW=normWoundsList(rawObj.appendedWounds);
    const seen=new Set(curW.map(w=>w.id));
    const fresh=addW.filter(w=>w&&!seen.has(w.id));
    if(fresh.length){
      S.wounds=[...fresh,...curW].slice(0,100);
      changed=true;
    }
  }
  return changed;
}
function buildSheetExtraBarsLive(sheet, M){
  const out=[];
  const cr=sheet?.customRes;
  if(cr&&String(cr.name||'').trim()){
    out.push({ id:'cres', name:String(cr.name).trim(), current:toInt(cr.current,0), max:Math.max(0,getCresMax(M,sheet)), color:String(cr.color||'') });
  }
  (sheet?.extraSecList||[]).forEach(x=>{
    if(!x||!x.id) return;
    out.push({ id:String(x.id), name:String(x.name||x.id), current:toInt(x.current,0), max:Math.max(0,getExtraSecMax(x,M,sheet)), color:String(x.color||'') });
  });
  return out;
}
export function broadcastSheetResources(sheet=S, { force=false, appendedWounds=null }={}){
  if(sheet===S&&CLOUD.viewingRemote) return;
  const cid=String(sheet?.charId||'').trim();
  if(!cid||!sheet?.secondary) return;
  const M=calcActiveMods(sheet);
  const secondary={
    lpCurrent:toInt(sheet.secondary.lpCurrent,0),
    lpMax:Math.max(0,getLpMax(M,sheet)),
    mlpCurrent:toInt(sheet.secondary.mlpCurrent,0),
    mlpMax:Math.max(0,getMlpMax(M,sheet)),
    apCurrent:toInt(sheet.secondary.apCurrent,0),
    apMax:Math.max(0,getApMax(M,sheet)),
    mapCurrent:toInt(sheet.secondary.mapCurrent,0),
    mapMax:Math.max(0,getMapMax(M,sheet))
  };
  const extraBars=buildSheetExtraBarsLive(sheet,M);
  const activeStatuses=getSheetActiveStatuses(sheet);
  const wounds=Array.isArray(appendedWounds)?normWoundsList(appendedWounds).slice(0,20):[];
  const sig=JSON.stringify([secondary,extraBars,activeStatuses,wounds.map(w=>w.id)]);
  if(!force&&!wounds.length&&_lastResLiveCharId===cid&&_lastResLiveSig===sig) return;
  _lastResLiveCharId=cid;
  _lastResLiveSig=sig;
  noteLiveChar(cid,{secondary,extraBars,activeStatuses});
  const li=(CLOUD.list||[]).find(c=>c&&c.id===cid);
  if(li){
    Object.assign(li,secondary);
    li.extraBars=extraBars;
    li.activeStatuses=activeStatuses;
  }
  const ev={type:'resource_live',charId:cid,secondary,extraBars,activeStatuses,...(wounds.length?{appendedWounds:wounds}:{}),senderTabId:LIVE_TAB_ID,tsMs:Date.now()};
  sendLiveBroadcast(ev);
  emitLiveMap(ev);
}
function scheduleLiveResourceBroadcast(){
  if(CLOUD.viewingRemote||!UI.sheetLoaded||UI.inLobby||!S?.charId) return;
  clearTimeout(_resLiveTimer);
  _resLiveTimer=setTimeout(()=>{
    _resLiveTimer=null;
    if(CLOUD.viewingRemote||!UI.sheetLoaded||UI.inLobby||!S?.charId) return;
    broadcastSheetResources(S,{force:false});
  },220);
}
export function scheduleCloudSync(){
  if(CLOUD.viewingRemote||!UI.sheetLoaded||UI.inLobby||!canWriteCurrentSheetToCloud()) return;
  scheduleLiveResourceBroadcast();
  CLOUD_SYNC.seq++;
  CLOUD_SYNC.dirty=true;
  CLOUD_SYNC.retryStep=0;
  clearTimeout(CLOUD_SYNC.retryTimer);
  CLOUD_SYNC.retryTimer=null;
  clearTimeout(CLOUD_SYNC.debounceTimer);
  CLOUD_SYNC.debounceTimer=null;
  if(CLOUD_SYNC.inFlight){
    updateCloudSyncStatusDOM();
    return;
  }
  if(typeof navigator!=='undefined'&&navigator.onLine===false){
    CLOUD_SYNC.status='error';
    CLOUD_SYNC.lastError='Offline – keine Netzwerkverbindung.';
    updateCloudSyncStatusDOM();
    return;
  }
  CLOUD_SYNC.status='pending';
  updateCloudSyncStatusDOM();
  CLOUD_SYNC.debounceTimer=setTimeout(()=>{
    CLOUD_SYNC.debounceTimer=null;
    if(CLOUD.viewingRemote||!UI.sheetLoaded||UI.inLobby||!canWriteCurrentSheetToCloud()) return;
    if(!CLOUD_SYNC.dirty) return;
    pushToCloud(true,{fromDebounce:true});
  },CLOUD_SYNC_DEBOUNCE_MS);
}
export function buildCloudPushSnapshot(opts={}){
  if(!S.charId) S.charId=uid();
  const isEnemy=isEnemySheet(S);
  const existingOwner=getCharOwner(S.charId);
  const curCampForAuth=getCharCampaignId(S.charId);
  const isCampGMAuth=Boolean(curCampForAuth&&curCampForAuth!=='default'&&canManageCampaign(curCampForAuth,CLOUD.currentUser));
  if(isEnemy){
    if(!canManageEnemySheet(S)) return {blocked:true,owner:existingOwner||'Spielleitung'};
  }else if(existingOwner&&!CLOUD.isAdmin&&!isCampGMAuth&&(!CLOUD.currentUser||existingOwner.toLowerCase()!==CLOUD.currentUser.toLowerCase())){
    return {blocked:true,owner:existingOwner};
  }
  if(CLOUD.currentUser&&!existingOwner) S.owner=CLOUD.currentUser;
  else if(existingOwner) S.owner=existingOwner;
  const validCampIds=new Set(getCampaigns().map(c=>c.id));
  if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
  const existingCamp=CLOUD.registry.charCampaigns[S.charId]||S.campaignId||'default';
  S.campaignId=validCampIds.has(existingCamp)?existingCamp:'default';
  CLOUD.registry.charCampaigns[S.charId]=S.campaignId;
  if(isEnemy){
    S.sheetType='enemy';
    S.enemyMeta=normalizeEnemyMeta(S.enemyMeta,validCampIds);
  }else{
    S.sheetType='character';
  }
  const metaSig=computeCharMetaSignature(S);
  const metaChanged=(CLOUD_SYNC.lastMetaCharId!==S.charId)||(CLOUD_SYNC.lastMetaSig!==metaSig);
  const needRegistryPush=Boolean(opts.forceRegistry||metaChanged);
  const nowTs=stamp();
  const pubNote=isEnemy?null:(S.campaignNotes||[]).find(n=>n&&(n.id==='cn_public'||n.isPublic));
  const pubNoteContent=isEnemy?'':String(pubNote?.content||'');
  const pubPages=isEnemy?[]:extractPublicPages(S.campaignNotes,'',pubNote?.updatedAt||nowTs);
  if(needRegistryPush){
    if(S.owner) CLOUD.registry.claims[S.charId]=S.owner;
    if(isEnemy){
      if(!CLOUD.registry.enemyMeta||typeof CLOUD.registry.enemyMeta!=='object') CLOUD.registry.enemyMeta={};
      CLOUD.registry.enemyMeta[S.charId]=clone(S.enemyMeta);
      if(CLOUD.registry.publicNotes&&CLOUD.registry.publicNotes[S.charId]) delete CLOUD.registry.publicNotes[S.charId];
    }else{
      upsertPublicNoteEntry(S.charId,{campaignId:S.campaignId,charName:S.profile.name||'Unbenannter Held',avatar:S.profile.avatar||'',owner:S.owner||CLOUD.currentUser||'',content:pubNoteContent,updatedAt:pubNote?.updatedAt||nowTs,pages:pubPages});
    }
  }
  const M=calcActiveMods();
  const activeStatuses=getSheetActiveStatuses(S);
  const lpMax=getLpMax(M), mlpMax=getMlpMax(M), apMax=getApMax(M), mapMax=getMapMax(M), lpRegen=getLpRegen(M), mlpRegen=getMlpRegen(M);
  const extraBars=buildSheetExtraBarsLive(S,M);
  const liSelf=(CLOUD.list||[]).find(c=>c&&c.id===S.charId);
  if(liSelf){
    liSelf.lpCurrent=toInt(S.secondary?.lpCurrent,liSelf.lpCurrent);
    liSelf.lpMax=lpMax;
    liSelf.mlpCurrent=toInt(S.secondary?.mlpCurrent,liSelf.mlpCurrent);
    liSelf.mlpMax=mlpMax;
    liSelf.lpRegen=lpRegen;
    liSelf.mlpRegen=mlpRegen;
    liSelf.apCurrent=toInt(S.secondary?.apCurrent,liSelf.apCurrent);
    liSelf.apMax=apMax;
    liSelf.mapCurrent=toInt(S.secondary?.mapCurrent,liSelf.mapCurrent);
    liSelf.mapMax=mapMax;
    liSelf.extraBars=extraBars;
    liSelf.activeStatuses=activeStatuses;
  }
  const effLiveRev=Math.max(toInt(S._liveRev,0),lastOpenSheetLiveCharId===S.charId?lastOpenSheetLiveRev:0);
  const payload={...S,_liveRev:effLiveRev,sheetType:isEnemy?'enemy':'character',enemyMeta:isEnemy?clone(S.enemyMeta):undefined,cloudAutoSync:true,campaignId:S.campaignId,_summary:{owner:S.owner||'',campaignId:S.campaignId,sheetType:isEnemy?'enemy':'character',enemyMeta:isEnemy?clone(S.enemyMeta):null,lpMax,mlpMax,lpRegen,mlpRegen,apMax,mapMax,activeStatuses,ini:getIniTot(M),publicNote:pubNoteContent,publicPages:pubPages,liveRev:effLiveRev,updatedAt:nowTs}};
  const bodyJson=JSON.stringify(payload);
  const byteSize=(typeof Blob!=='undefined')?new Blob([bodyJson]).size:(bodyJson.length*2);
  return {blocked:false,charId:S.charId,charName:S.profile.name||(isEnemy?'NSC':'Charakter'),metaSig,needRegistryPush,bodyJson,byteSize};
}
let _quickStatusPushTimer=null;
export function broadcastSheetStatuses(sheet=S){
  if(sheet===S&&CLOUD.viewingRemote) return;
  const cid=String(sheet?.charId||'').trim();
  if(!cid) return;
  const activeStatuses=getSheetActiveStatuses(sheet);
  const tsMs=Date.now();
  recordLiveStatusOverride(cid,activeStatuses,tsMs);
  noteLiveChar(cid,{activeStatuses});
  const li=(CLOUD.list||[]).find(c=>c&&c.id===cid);
  if(li) li.activeStatuses=activeStatuses;
  const ev={type:'status_live',charId:cid,activeStatuses,senderTabId:LIVE_TAB_ID,tsMs};
  sendLiveBroadcast(ev);
  emitLiveMap(ev);
  if(sheet===S&&!CLOUD.viewingRemote&&UI.sheetLoaded&&!UI.inLobby&&canWriteCurrentSheetToCloud()){
    clearTimeout(_quickStatusPushTimer);
    _quickStatusPushTimer=setTimeout(()=>{
      _quickStatusPushTimer=null;
      if(CLOUD.viewingRemote||!UI.sheetLoaded||UI.inLobby||S?.charId!==cid||!canWriteCurrentSheetToCloud()) return;
      if(typeof navigator!=='undefined'&&navigator.onLine===false) return;
      if(CLOUD_SYNC.inFlight){ CLOUD_SYNC.dirty=true; return; }
      pushToCloud(true,{fromDebounce:true});
    },150);
  }
}
export function sendKeepaliveSnapshot(){
  if(CLOUD.viewingRemote||!canWriteCurrentSheetToCloud()) return false;
  const snap=buildCloudPushSnapshot({forceRegistry:false});
  if(snap.blocked) return false;
  const useKeepalive=snap.byteSize<CLOUD_SYNC_KEEPALIVE_LIMIT;
  CLOUD_SYNC.dirty=false;
  try{
    cloudFetch(getCloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:snap.bodyJson,keepalive:useKeepalive}).catch(()=>{});
    return true;
  }catch(e){return false;}
}
export async function pushToCloud(silent=false,opts={}){
  if(CLOUD.viewingRemote){if(!silent)toast('Im Ansichtsmodus gesperrt – übernimm den Bogen zuerst oder kehre zu deinem Charakter zurück.');return false;}
  if(!S.charId) S.charId=uid();
  if(CLOUD_SYNC.inFlight){
    CLOUD_SYNC.dirty=true;
    if(!silent) CLOUD_SYNC.pendingSilent=false;
    if(opts.forceRegistry) CLOUD_SYNC.pendingForceRegistry=true;
    updateCloudSyncStatusDOM();
    return CLOUD_SYNC.inFlightPromise||false;
  }
  clearTimeout(CLOUD_SYNC.debounceTimer);
  CLOUD_SYNC.debounceTimer=null;
  clearTimeout(CLOUD_SYNC.retryTimer);
  CLOUD_SYNC.retryTimer=null;
  const snap=buildCloudPushSnapshot(opts);
  if(snap.blocked){
    if(!silent) toast(`🔒 Dieser Bogen gehört „${snap.owner}“. Bitte als „${snap.owner}“ anmelden.`);
    updateCloudSyncStatusDOM();
    return false;
  }
  const mySeq=CLOUD_SYNC.seq;
  const myCharId=snap.charId;
  const useKeepalive=Boolean(opts.keepalive&&snap.byteSize<CLOUD_SYNC_KEEPALIVE_LIMIT);
  CLOUD_SYNC.inFlight=true;
  CLOUD_SYNC.dirty=false;
  CLOUD_SYNC.pendingSilent=true;
  CLOUD_SYNC.pendingForceRegistry=false;
  CLOUD_SYNC.status='saving';
  CLOUD.syncing=true;
  updateCloudSyncStatusDOM();
  const run=(async()=>{
    let ok=false, registrySynced=!snap.needRegistryPush;
    try{
      if(opts.keepalive){
        const res=await cloudFetch(getCloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:snap.bodyJson,keepalive:useKeepalive});
        const data=await res.json().catch(()=>({}));
        if(!res.ok||data.error) throw new Error(data.error||`HTTP ${res.status}`);
        if(snap.needRegistryPush){
          try{await syncCloudRegistry(true);registrySynced=true;}catch(e){warnCatch('Registry-Sync',e);}
        }
      }else{
        if(snap.needRegistryPush){
          await syncCloudRegistry(true);
          registrySynced=true;
        }
        const res=await cloudFetch(getCloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:snap.bodyJson});
        const data=await res.json().catch(()=>({}));
        if(!res.ok||data.error) throw new Error(data.error||`HTTP ${res.status}`);
      }
      ok=true;
      if(S.charId===myCharId){
        CLOUD_SYNC.syncedSeq=Math.max(CLOUD_SYNC.syncedSeq,mySeq);
        if(registrySynced){
          CLOUD_SYNC.lastMetaCharId=myCharId;
          CLOUD_SYNC.lastMetaSig=snap.metaSig;
        }
        CLOUD_SYNC.retryStep=0;
        CLOUD_SYNC.lastError='';
        CLOUD.lastSyncTs=stamp();
        CLOUD.error='';
        if(!CLOUD_SYNC.dirty&&CLOUD_SYNC.seq===mySeq) CLOUD_SYNC.status='saved';
        broadcastSheetResources(S,{force:false});
        if(UI.sheetLoaded&&!UI.inLobby&&!UI.inHome&&!UI.mapOpen&&!hooks.sheetRoomIsActive?.()){
          hooks.syncSheetRoom?.(myCharId, !CLOUD.viewingRemote && canWriteCurrentSheetToCloud(), { forcePull: true });
        }
      }
      if(!silent){
        toast(`☁️ „${snap.charName}“ auf dem Server gespeichert!`);
        if(UI.inLobby) await fetchLobbyList(true);
      }
    }catch(err){
      const msg=String(err?.message||'Synchronisation fehlgeschlagen.');
      if(S.charId===myCharId){
        CLOUD_SYNC.dirty=true;
        CLOUD_SYNC.status='error';
        CLOUD_SYNC.lastError=msg;
        CLOUD.error=msg;
      }
      if(!silent) toast(`⚠️ Cloud-Fehler: ${msg}`);
    }finally{
      if(CLOUD_SYNC.inFlightPromise===run){
        CLOUD_SYNC.inFlight=false;
        CLOUD.syncing=false;
        CLOUD_SYNC.inFlightPromise=null;
      }
      updateCloudSyncStatusDOM();
      if(S.charId===myCharId&&!ok){
        scheduleCloudSyncRetry();
      }else if(CLOUD_SYNC.dirty&&!CLOUD_SYNC.inFlight&&!CLOUD.viewingRemote&&canWriteCurrentSheetToCloud()&&(typeof navigator==='undefined'||navigator.onLine!==false)){
        const followCharId=String(S.charId||'').trim();
        const nextSilent=CLOUD_SYNC.pendingSilent;
        const nextForceReg=CLOUD_SYNC.pendingForceRegistry;
        CLOUD_SYNC.pendingSilent=true;
        CLOUD_SYNC.pendingForceRegistry=false;
        setTimeout(()=>{
          if(CLOUD_SYNC.dirty&&!CLOUD_SYNC.inFlight&&String(S.charId||'').trim()===followCharId&&!CLOUD.viewingRemote&&canWriteCurrentSheetToCloud()){
            pushToCloud(nextSilent,{forceRegistry:nextForceReg,fromFollowUp:true});
          }
        },0);
      }
    }
    return ok;
  })();
  CLOUD_SYNC.inFlightPromise=run;
  return run;
}
export async function flushCloudSyncNow(opts={}){
  flushPendingSave(false);
  if(CLOUD.viewingRemote) return false;
  if(!canWriteCurrentSheetToCloud()) return false;
  const startCharId=String(S.charId||'').trim();
  const silent=opts.silent!==false;
  const force=Boolean(opts.force);
  const keepalive=Boolean(opts.keepalive);
  const forceRegistry=Boolean(opts.forceRegistry);
  clearTimeout(CLOUD_SYNC.debounceTimer);
  CLOUD_SYNC.debounceTimer=null;
  clearTimeout(CLOUD_SYNC.retryTimer);
  CLOUD_SYNC.retryTimer=null;
  if(!force&&!CLOUD_SYNC.dirty&&!CLOUD_SYNC.inFlight&&CLOUD_SYNC.status!=='error'){
    return true;
  }
  if(CLOUD_SYNC.inFlight){
    if(keepalive&&CLOUD_SYNC.dirty){
      return sendKeepaliveSnapshot();
    }
    if(force||CLOUD_SYNC.dirty){
      CLOUD_SYNC.dirty=true;
      if(!silent) CLOUD_SYNC.pendingSilent=false;
      if(forceRegistry) CLOUD_SYNC.pendingForceRegistry=true;
    }
    const waitCur=CLOUD_SYNC.inFlightPromise;
    if(waitCur){
      if(opts.maxWaitMs>0) await Promise.race([waitCur,new Promise(r=>setTimeout(r,opts.maxWaitMs))]);
      else await waitCur;
    }
    if(String(S.charId||'').trim()===startCharId&&CLOUD_SYNC.dirty&&!CLOUD_SYNC.inFlight&&!keepalive&&canWriteCurrentSheetToCloud()){
      const followP=pushToCloud(silent,{forceRegistry,fromFlush:true});
      if(opts.maxWaitMs>0) await Promise.race([followP,new Promise(r=>setTimeout(r,opts.maxWaitMs))]);
      else await followP;
    }else if(CLOUD_SYNC.inFlight&&CLOUD_SYNC.inFlightPromise){
      if(opts.maxWaitMs>0) await Promise.race([CLOUD_SYNC.inFlightPromise,new Promise(r=>setTimeout(r,opts.maxWaitMs))]);
      else await CLOUD_SYNC.inFlightPromise;
    }
    return CLOUD_SYNC.status==='saved';
  }
  const runP=pushToCloud(silent,{keepalive,forceRegistry,fromFlush:true});
  if(opts.maxWaitMs>0) await Promise.race([runP,new Promise(r=>setTimeout(r,opts.maxWaitMs))]);
  else await runP;
  return CLOUD_SYNC.status==='saved';
}
const pendingSaveByCharId=new Map();
let sheetLoadSeq=0;
let sheetLoadAbort=null;

export function updateSheetLoadingDOM(){
  if(typeof document==='undefined') return;
  const activeId=String(CLOUD.loadingCharId||'').trim();
  const sel='[data-action="cloud-edit-char"][data-id],[data-action="cloud-view-char"][data-id],[data-action="cloud-load-char"][data-id]';
  document.querySelectorAll(sel).forEach(el=>{
    const cid=String(el.dataset?.id||'').trim();
    const isThis=Boolean(activeId&&cid===activeId);
    if(isThis){
      if(!el.dataset.origText){
        el.dataset.origText=el.textContent||'';
      }
      el.classList.add('is-loading');
      el.setAttribute('aria-busy','true');
      el.style.opacity='0.75';
    }else{
      el.classList.remove('is-loading');
      el.removeAttribute('aria-busy');
      el.style.opacity='';
      if(el.dataset.origText!==undefined) delete el.dataset.origText;
    }
  });
}

export function cancelPendingSheetLoad(){
  sheetLoadSeq++;
  if(sheetLoadAbort){
    try{ sheetLoadAbort.abort(); }catch(e){}
    sheetLoadAbort=null;
  }
  if(CLOUD.loadingCharId){
    CLOUD.loadingCharId='';
    updateSheetLoadingDOM();
  }
}

export async function flushBeforeCharacterSwitch(nextCharId=''){
  flushPendingSave(false);
  if(!CLOUD.viewingRemote&&UI.sheetLoaded&&!UI.inLobby&&!UI.inHome&&canWriteCurrentSheetToCloud()){
    if(CLOUD_SYNC.dirty||CLOUD_SYNC.debounceTimer!==null||CLOUD_SYNC.inFlight||CLOUD_SYNC.status==='error'){
      const outId=String(S.charId||'').trim();
      const nextId=String(nextCharId||'').trim();
      const sameChar=Boolean(nextId&&outId&&nextId===outId);
      if(!sameChar&&CLOUD_SYNC.inFlight&&CLOUD_SYNC.dirty){
        sendKeepaliveSnapshot();
      }
      const p=flushCloudSyncNow({silent:true,maxWaitMs:3500});
      if(outId){
        pendingSaveByCharId.set(outId,p);
        p.finally(()=>{
          if(pendingSaveByCharId.get(outId)===p) pendingSaveByCharId.delete(outId);
        });
      }
      if(sameChar){
        await p;
      }
    }
  }
}

const RETRYABLE_LOAD_STATUSES=new Set([408,429,502,503,504]);
function waitAbortable(ms,signal){
  return new Promise((resolve)=>{
    if(signal?.aborted){resolve(false);return;}
    const onAbort=()=>{clearTimeout(t);resolve(false);};
    const t=setTimeout(()=>{
      if(signal) signal.removeEventListener('abort',onAbort);
      resolve(true);
    },ms);
    if(signal) signal.addEventListener('abort',onAbort,{once:true});
  });
}

export async function loadCloudCharacter(id,asViewOnly=true,autoFallbackView=false){
  const targetId=String(id||'').trim();
  if(!targetId) return false;
  const mySeq=++sheetLoadSeq;
  if(sheetLoadAbort){
    try{ sheetLoadAbort.abort(); }catch(e){}
  }
  const ctrl=typeof AbortController!=='undefined'?new AbortController():null;
  sheetLoadAbort=ctrl;
  let timedOut=false;
  const timer=ctrl?setTimeout(()=>{
    timedOut=true;
    try{ ctrl.abort(); }catch(e){}
  },20000):null;
  CLOUD.loadingCharId=targetId;
  updateSheetLoadingDOM();
  let data=null;
  let res=null;
  try{
    try{
      if(UI.sheetLoaded&&!UI.inLobby&&!UI.inHome&&!CLOUD.viewingRemote&&(targetId!==S.charId||asViewOnly)){
        await flushBeforeCharacterSwitch(targetId);
        if(mySeq!==sheetLoadSeq||ctrl?.signal?.aborted) return false;
      }
      const inflightForTarget=pendingSaveByCharId.get(targetId);
      if(inflightForTarget){
        await Promise.race([inflightForTarget,new Promise(r=>setTimeout(r,3500))]);
        if(mySeq!==sheetLoadSeq||ctrl?.signal?.aborted) return false;
      }
      const url=`${getCloudEndpoint()}?id=${encodeURIComponent(targetId)}`;
      const retryDelays=[450,900];
      let lastFetchErr=null;
      for(let attempt=0;attempt<=retryDelays.length;attempt++){
        if(mySeq!==sheetLoadSeq||ctrl?.signal?.aborted) return false;
        try{
          res=await cloudFetch(url,{
            headers:getSheetAuthHeaders(),
            cache:'no-store',
            ...(ctrl?{signal:ctrl.signal}:{})
          });
          if(mySeq!==sheetLoadSeq||ctrl?.signal?.aborted) return false;
          const rawText=await res.text();
          if(mySeq!==sheetLoadSeq||ctrl?.signal?.aborted) return false;
          let parsed=null;
          try{
            parsed=rawText?JSON.parse(rawText):null;
          }catch(parseErr){
            parsed=null;
          }
          if(parsed&&typeof parsed==='object'){
            data=parsed;
            if(!RETRYABLE_LOAD_STATUSES.has(res.status)||attempt>=retryDelays.length) break;
          }else{
            if(res.ok||RETRYABLE_LOAD_STATUSES.has(res.status)){
              lastFetchErr=new Error('Ungültige Server-Antwort');
              if(attempt>=retryDelays.length) throw lastFetchErr;
            }else{
              data={error:`Serverfehler (HTTP ${res.status})`};
              break;
            }
          }
        }catch(fetchErr){
          if(fetchErr?.name==='AbortError'||mySeq!==sheetLoadSeq||ctrl?.signal?.aborted) throw fetchErr;
          lastFetchErr=fetchErr;
          if(attempt>=retryDelays.length) throw fetchErr;
        }
        const okWait=await waitAbortable(retryDelays[attempt],ctrl?.signal);
        if(!okWait||mySeq!==sheetLoadSeq||ctrl?.signal?.aborted) return false;
      }
      if(!res||!data||typeof data!=='object'){
        throw lastFetchErr||new Error('Leere Server-Antwort');
      }
    }catch(err){
      if(timedOut&&mySeq===sheetLoadSeq){
        toast('⚠️ Zeitüberschreitung beim Laden des Charakterbogens. Bitte erneut versuchen.');
        return false;
      }
      if(err?.name==='AbortError'||mySeq!==sheetLoadSeq) return false;
      toast('⚠️ Server aktuell nicht erreichbar – Charakterbogen konnte nicht geladen werden. Bitte erneut versuchen.');
      return false;
    }

    if(!res.ok||data.error){if(!autoFallbackView)toast(`⚠️ ${data.error||'Charakter konnte nicht geladen werden.'}`);return false;}
    const isEnemy=Boolean(data.sheetType==='enemy'||data._summary?.sheetType==='enemy'||isEnemySheet(targetId));
    if(isEnemy){
      const validIds=new Set(getCampaigns().map(c=>c.id));
      const regEm=CLOUD.registry?.enemyMeta?.[targetId];
      const blobEm=(data.enemyMeta&&typeof data.enemyMeta==='object')?data.enemyMeta:(data._summary?.enemyMeta||null);
      const chosenEm=(regEm&&(!blobEm||toInt(regEm.updatedAtMs,0)>=toInt(blobEm.updatedAtMs,0)))?regEm:(blobEm||regEm);
      const normEm=normalizeEnemyMeta(chosenEm,validIds);
      if(!CLOUD.registry.enemyMeta||typeof CLOUD.registry.enemyMeta!=='object') CLOUD.registry.enemyMeta={};
      CLOUD.registry.enemyMeta[targetId]=normEm;
      data.sheetType='enemy';
      data.enemyMeta=clone(normEm);
      if(!canViewEnemySheet({...data,id:targetId,charId:targetId})){
        toast('🔒 Dieser NPC-Bogen ist nur für die Spielleitung einsehbar.');
        return false;
      }
    }
    const isTrashedDoc=Boolean(data._trashed===true);
    const isArchivedDoc=Boolean(!isTrashedDoc&&data._archived===true);
    if(isTrashedDoc){
      asViewOnly=true;
    }
    const owner=getCharOwner(targetId)||String(data.owner||data._summary?.owner||'').trim();
    const charCampId=getCharCampaignId(targetId);
    const isCampGM=charCampId&&charCampId!=='default'&&canManageCampaign(charCampId,CLOUD.currentUser);
    const isOwner=Boolean(owner&&CLOUD.currentUser&&owner.toLowerCase()===CLOUD.currentUser.toLowerCase());
    const allowedToEdit=isTrashedDoc
      ?false
      :(isArchivedDoc?Boolean(CLOUD.isAdmin):(isEnemy?canManageEnemySheet({...data,id:targetId,charId:targetId}):Boolean(CLOUD.isAdmin||isOwner||isCampGM||(!owner&&CLOUD.currentUser))));
    if(!asViewOnly&&!allowedToEdit){
      asViewOnly=true;
    }
    if(!asViewOnly&&owner&&!allowedToEdit){
      toast(`🔒 Dieser Charakter gehört „${owner}“. Bitte als „${owner}“ anmelden.`);
      return false;
    }
    const prevView={
      inLobby:Boolean(UI.inLobby),
      inHome:Boolean(UI.inHome),
      sheetLoaded:Boolean(UI.sheetLoaded),
      viewingRemote:Boolean(CLOUD.viewingRemote),
      remoteCharId:String(CLOUD.remoteCharId||''),
      openSheetArchiveState:CLOUD.openSheetArchiveState?clone(CLOUD.openSheetArchiveState):null
    };
    const nextArchiveState=isTrashedDoc
      ?{kind:'trashed',at:String(data._trashedAt||''),by:String(data._trashedBy||'')}
      :(isArchivedDoc
        ?{kind:'archived',at:String(data._archivedAt||''),by:String(data._archivedBy||'')}
        :null);
    try{
      CLOUD.openSheetArchiveState=nextArchiveState;
      if(asViewOnly){
        CLOUD.viewingRemote=true; CLOUD.remoteCharId=targetId; UI.layoutEditMode=false;
        mergeLoaded(data);
        const loadedRev=Math.max(toInt(data._liveRev,0),toInt(data._summary?.liveRev,0));
        S._liveRev=loadedRev;
        resetCloudSyncState({clearMeta:true,status:'saved',lastSyncTs:data._summary?.updatedAt||''});
        try{window.history.replaceState({},'',`${window.location.pathname}?char=${encodeURIComponent(targetId)}&view=1`);}catch(e){}
        UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null;
        noteOpenSheetLiveRev(S.charId,loadedRev);
        hooks.exitLobbyNeutralDice?.(); hooks.renderAll?.(false);
        toast(isTrashedDoc
          ?`🗑️ Papierkorb-Vorschau: „${S.profile.name||'Charakter'}“ (schreibgeschützt)`
          :(isArchivedDoc
            ?`📦 Archivierter Bogen (Ansicht): „${S.profile.name||'Charakter'}“ geladen`
            :`👁️ 👄 👁️ Ansichtsmodus: „${S.profile.name||'Charakter'}“ geladen`));
      }else{
        CLOUD.viewingRemote=false; CLOUD.remoteCharId='';
        mergeLoaded(data);
        const loadedRev=Math.max(toInt(data._liveRev,0),toInt(data._summary?.liveRev,0));
        S._liveRev=loadedRev;
        S.activeTab=getSavedTabForChar(S.charId,data.activeTab);
        saveLastActiveTab(S.charId,S.activeTab);
        if(owner&&!S.owner) S.owner=owner;
        resetCloudSyncState({status:'saved',metaCharId:S.charId,metaSig:computeCharMetaSignature(S),lastSyncTs:data._summary?.updatedAt||stamp()});
        try{window.history.replaceState({},'',`${window.location.pathname}?char=${encodeURIComponent(targetId)}`);}catch(e){}
        UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null;
        noteOpenSheetLiveRev(S.charId,loadedRev);
        hooks.exitLobbyNeutralDice?.(); hooks.renderAll?.(false);
        toast(isArchivedDoc
          ?`📦 Archivierter Bogen „${S.profile.name||(isEnemy?'NPC':'Charakter')}“ zum Bearbeiten geladen (nur Admin)!`
          :`✏️ „${S.profile.name||(isEnemy?'NPC':'Charakter')}“ zum Bearbeiten geladen!`);
      }
      return true;
    }catch(renderErr){
      console.error('[loadCloudCharacter] Render-Fehler:',renderErr);
      const mainEl=typeof document!=='undefined'?$('mainMount'):null;
      const staleView=String(mainEl?.dataset?.lastViewKey||'');
      if(staleView==='lobby'||staleView==='home'){
        let recovered=false;
        try{
          hooks.renderMain?.();
          const nextView=String($('mainMount')?.dataset?.lastViewKey||'');
          recovered=nextView.startsWith('sheet:');
        }catch(retryRenderErr){
          console.error('[loadCloudCharacter] Render-Retry fehlgeschlagen:',retryRenderErr);
        }
        if(!recovered){
          UI.inLobby=prevView.inLobby;
          UI.inHome=prevView.inHome;
          UI.sheetLoaded=prevView.sheetLoaded;
          CLOUD.viewingRemote=prevView.viewingRemote;
          CLOUD.remoteCharId=prevView.remoteCharId;
          CLOUD.openSheetArchiveState=prevView.openSheetArchiveState;
          try{hooks.renderHeader?.();}catch(_){}
          try{hooks.renderMain?.();}catch(_){}
        }
      }
      toast('⚠️ Charakterbogen konnte nicht vollständig dargestellt werden. Bitte erneut öffnen.');
      return false;
    }
  }finally{
    if(timer!==null) clearTimeout(timer);
    if(mySeq===sheetLoadSeq){
      sheetLoadAbort=null;
      CLOUD.loadingCharId='';
      updateSheetLoadingDOM();
    }
  }
}
const FOREIGN_SHEET_TTL_MS=60000;
const foreignSheetCache=new Map();
const foreignSheetInflight=new Map();
const foreignSheetErrors=new Map();
export function getCachedForeignSheet(charId){
  const id=String(charId||'').trim();
  if(!id) return null;
  if(isOpenSheetMatching(id)) return S;
  return foreignSheetCache.get(id)?.sheet||null;
}
export function getForeignSheetLoadedAt(charId){
  const id=String(charId||'').trim();
  if(!id) return 0;
  if(isOpenSheetMatching(id)) return Date.now();
  return foreignSheetCache.get(id)?.ts||0;
}
export function isForeignSheetLoading(charId){
  const id=String(charId||'').trim();
  return Boolean(id&&foreignSheetInflight.has(id));
}
export function getForeignSheetError(charId){
  const id=String(charId||'').trim();
  return id?(foreignSheetErrors.get(id)||''):'';
}
export async function fetchForeignCharacterSheet(charId,{force=false,silent=true}={}){
  const id=String(charId||'').trim();
  if(!id) return null;
  if(isOpenSheetMatching(id)){
    foreignSheetErrors.delete(id);
    if(D.open) hooks.renderDice?.();
    return S;
  }
  const canFetchEnemyForContext=(targetId,sheetObj=null)=>{
    if(canViewEnemySheet(sheetObj||targetId)) return true;
    const activeCamps=new Set([getActiveLiveCampaignId()]);
    if(!UI.inLobby&&S?.charId){
      activeCamps.add(getCharCampaignId(S.charId));
      getInitiativeCampaignsForChar(S.charId,{activeOnly:true,visibleOnly:false}).forEach(c=>activeCamps.add(c));
    }
    for(const cid of activeCamps){
      if(cid&&canSeeEnemyInDice(targetId,cid)) return true;
    }
    return false;
  };
  if(isEnemySheet(id)){
    if(!canFetchEnemyForContext(id)){
      foreignSheetErrors.set(id,'Dieser NSC ist aktuell nicht für den Würfelassistenten freigeschaltet.');
      if(D.open) hooks.renderDice?.();
      return null;
    }
  }
  const hit=foreignSheetCache.get(id);
  if(!force&&hit&&(Date.now()-hit.ts)<FOREIGN_SHEET_TTL_MS){
    foreignSheetErrors.delete(id);
    return hit.sheet;
  }
  if(foreignSheetInflight.has(id)){
    return foreignSheetInflight.get(id);
  }
  foreignSheetErrors.delete(id);
  const req=(async()=>{
    try{
      const url=`${getCloudEndpoint()}?id=${encodeURIComponent(id)}`;
      const res=await cloudFetch(url,{headers:getSheetAuthHeaders()});
      const data=await res.json().catch(()=>({}));
      if(!res.ok||!data||data.error){
        const msg=data?.error||'NSC-Bogen konnte nicht geladen werden.';
        foreignSheetErrors.set(id,msg);
        if(!silent) toast(`⚠️ ${msg}`);
        return hit?.sheet||null;
      }
      const norm=normalizeForeignSheet(data);
      if(norm.sheetType==='enemy'){
        if(!canFetchEnemyForContext(id,norm)){
          foreignSheetCache.delete(id);
          foreignSheetErrors.set(id,'Dieser NSC ist aktuell nicht freigeschaltet.');
          return null;
        }
      }
      invalidateModsCache(norm);
      foreignSheetCache.set(id,{sheet:norm,ts:Date.now()});
      foreignSheetErrors.delete(id);
      if(!silent) toast(`🔄 „${norm.profile?.name||'Charakter'}“ aktualisiert!`);
      return norm;
    }catch(err){
      const msg='Cloud-Endpunkt nicht erreichbar (NSC-Bogen konnte nicht geladen werden).';
      foreignSheetErrors.set(id,msg);
      if(!silent) toast(`⚠️ ${msg}`);
      return hit?.sheet||null;
    }finally{
      foreignSheetInflight.delete(id);
      if(D.open) hooks.renderDice?.();
    }
  })();
  foreignSheetInflight.set(id,req);
  if(D.open) hooks.renderDice?.();
  return req;
}
export async function applyCloudResourceDelta(charId,deltas={},logText='',opts={}){
  const id=String(charId||'').trim();
  if(!id) return {ok:false,error:'Keine Ziel-Charakter-ID.'};
  const appendWounds=Array.isArray(opts?.appendWounds)&&opts.appendWounds.length?normWoundsList(opts.appendWounds):[];
  const payload={
    action:'deltaResource',
    charId:id,
    deltas,
    clampMax:Boolean(opts?.clampMax),
    apOverflowToLp:Boolean(opts?.apOverflowToLp),
    ...(appendWounds.length?{appendWounds}:{}),
    logText:String(logText||'').trim(),
    ts:stamp()
  };
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'PATCH',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify(payload)
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok||!data||!data.ok){
      return {ok:false,error:data?.error||`Fehler (${res.status}) beim Anwenden am Bogen.`};
    }
    const sec=data.secondary||{};
    const extraOut=data.extra&&typeof data.extra==='object'?data.extra:{};
    const li=(CLOUD.list||[]).find(c=>c&&c.id===id);
    if(li){
      if(sec.lpCurrent!==undefined) li.lpCurrent=sec.lpCurrent;
      if(sec.mlpCurrent!==undefined) li.mlpCurrent=sec.mlpCurrent;
      if(sec.apCurrent!==undefined) li.apCurrent=sec.apCurrent;
      if(sec.mapCurrent!==undefined) li.mapCurrent=sec.mapCurrent;
      if(Array.isArray(data.extraBars)){
        li.extraBars=data.extraBars;
      }else if(Array.isArray(li.extraBars)){
        if(sec.cres!==undefined){
          const crBar=li.extraBars.find(b=>b&&b.id==='cres');
          if(crBar) crBar.current=sec.cres;
        }
        Object.entries(extraOut).forEach(([exId,val])=>{
          const eb=li.extraBars.find(b=>b&&String(b.id)===String(exId));
          if(eb) eb.current=val;
        });
      }
      if(data.updatedAt) li.updatedAt=data.updatedAt;
    }
    const hit=foreignSheetCache.get(id);
    if(hit&&hit.sheet&&hit.sheet.secondary){
      Object.assign(hit.sheet.secondary,sec);
      if(sec.cres!==undefined&&hit.sheet.customRes) hit.sheet.customRes.current=sec.cres;
      if(Array.isArray(hit.sheet.extraSecList)){
        Object.entries(extraOut).forEach(([exId,val])=>{
          const row=hit.sheet.extraSecList.find(x=>x&&String(x.id)===String(exId));
          if(row) row.current=val;
        });
      }
      if(Array.isArray(data.wounds)) hit.sheet.wounds=normWoundsList(data.wounds);
      hit.ts=Date.now();
    }
    const effLog=String(data.logText||payload.logText||'').trim();
    if(isOpenSheetMatching(id)&&S.secondary){
      Object.assign(S.secondary,sec);
      if(sec.cres!==undefined&&S.customRes) S.customRes.current=sec.cres;
      if(Array.isArray(S.extraSecList)){
        Object.entries(extraOut).forEach(([exId,val])=>{
          const row=S.extraSecList.find(x=>x&&String(x.id)===String(exId));
          if(row) row.current=val;
        });
      }
      if(Array.isArray(data.wounds)) S.wounds=normWoundsList(data.wounds);
      if(effLog) prependChronicleLogIfNew(S,effLog,data.updatedAt||payload.ts);
      if(data.liveRev) noteOpenSheetLiveRev(id,data.liveRev);
      save(false);
      hooks.syncLiveCalculations?.(true);
      hooks.renderHeader?.();
      if(appendWounds.length||S.activeTab==='chronicle') hooks.renderMain?.();
      if(D.open) hooks.renderDice?.();
      hooks.syncOwnCharToInitiative?.(S);
    }else if(UI.inLobby){
      hooks.renderMain?.();
    }
    const resEv={
      type:'resource_live',
      charId:id,
      secondary:sec,
      extra:extraOut,
      ...(Array.isArray(data.extraBars)?{extraBars:data.extraBars}:{}),
      ...(appendWounds.length?{appendedWounds:appendWounds}:{}),
      ...(effLog?{logText:effLog.slice(0,220)}:{}),
      actorName:String(opts?.actorName||CLOUD.currentUser||(isOpenSheetMatching(S?.charId)?S?.profile?.name:'')||'').trim().slice(0,48),
      updatedAt:data.updatedAt||payload.ts,
      ...(data.liveRev?{liveRev:data.liveRev}:{}),
      senderTabId:LIVE_TAB_ID,
      tsMs:Date.now()
    };
    noteLiveChar(id,{secondary:sec,extra:extraOut,extraBars:resEv.extraBars,appendedWounds:appendWounds});
    if(utf8ByteLength(JSON.stringify(resEv))>3200){
      delete resEv.appendedWounds;
      delete resEv.extraBars;
    }
    emitLiveMap(resEv);
    sendLiveBroadcast(resEv);
    return {ok:true,...data};
  }catch(err){
    return {ok:false,error:'Cloud-Endpunkt nicht erreichbar (Ressourcenänderung fehlgeschlagen).'};
  }
}
export async function applyCloudStatusOps(charId,ops=[],meta={}){
  const id=String(charId||'').trim();
  const cleanOps=(Array.isArray(ops)?ops:[]).filter(o=>o&&typeof o==='object'&&String(o.k||'').trim());
  if(!id) return {ok:false,error:'Keine Ziel-Charakter-ID.'};
  if(!cleanOps.length) return {ok:false,error:'Keine Statuseffekte angegeben.'};
  const payload={
    action:'applyStatus',
    charId:id,
    ops:cleanOps,
    srcKind:String(meta?.srcKind||'power'),
    srcId:String(meta?.srcId||uid()),
    srcName:String(meta?.srcName||'Effekt'),
    casterCharId:String(meta?.casterCharId||S?.charId||''),
    logText:String(meta?.logText||'').trim(),
    ts:stamp()
  };
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify(payload)
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok||!data||!data.ok){
      return {ok:false,error:data?.error||`Fehler (${res.status}) beim Synchronisieren der Statuseffekte.`};
    }
    const activeStatuses=Array.isArray(data.activeStatuses)?data.activeStatuses:[];
    const secOut=data.secondary&&typeof data.secondary==='object'?data.secondary:null;
    const li=(CLOUD.list||[]).find(c=>c&&c.id===id);
    if(li){
      li.activeStatuses=activeStatuses;
      if(secOut){
        ['lpCurrent','lpMax','mlpCurrent','mlpMax'].forEach(k=>{
          if(secOut[k]!==undefined&&secOut[k]!==null) li[k]=toInt(secOut[k],li[k]);
        });
      }
      if(data.updatedAt) li.updatedAt=data.updatedAt;
    }
    const hit=foreignSheetCache.get(id);
    if(hit&&hit.sheet){
      if(data.statusEffects&&typeof data.statusEffects==='object') hit.sheet.statusEffects=clone(data.statusEffects);
      if(Array.isArray(data.customStatusDefs)) hit.sheet.customStatusDefs=normCustomStatusDefs(data.customStatusDefs);
      if(Array.isArray(data.activeFx)) hit.sheet.activeFx=clone(data.activeFx);
      if(secOut&&hit.sheet.secondary){
        ['lpCurrent','mlpCurrent'].forEach(k=>{
          if(secOut[k]!==undefined&&secOut[k]!==null) hit.sheet.secondary[k]=toInt(secOut[k],hit.sheet.secondary[k]);
        });
      }
      hit.ts=Date.now();
    }
    if(isOpenSheetMatching(id)){
      const applyLocalStatus=()=>{
        if(data.statusEffects&&typeof data.statusEffects==='object'){
          if(!S.statusEffects||typeof S.statusEffects!=='object') S.statusEffects={};
          Object.assign(S.statusEffects,clone(data.statusEffects));
        }
        if(Array.isArray(data.customStatusDefs)) S.customStatusDefs=normCustomStatusDefs(data.customStatusDefs);
        if(Array.isArray(data.activeFx)) S.activeFx=clone(data.activeFx);
      };
      if(secOut&&S.secondary){
        applyLocalStatus();
        ['lpCurrent','mlpCurrent'].forEach(k=>{
          if(secOut[k]!==undefined&&secOut[k]!==null) S.secondary[k]=toInt(secOut[k],S.secondary[k]);
        });
      }else{
        withPoolSync(applyLocalStatus);
      }
      const effLog=String(data.logText||payload.logText||'').trim();
      if(effLog) prependChronicleLogIfNew(S,effLog,data.updatedAt||payload.ts);
      if(data.liveRev) noteOpenSheetLiveRev(id,data.liveRev);
      invalidateModsCache(S);
      save(false);
      hooks.syncLiveCalculations?.(true);
      hooks.renderHeader?.();
      hooks.renderMain?.();
      if(D.open) hooks.renderDice?.();
      hooks.syncOwnCharToInitiative?.(S);
    }else if(UI.inLobby){
      hooks.renderMain?.();
    }
    const nowMs=Date.now();
    recordLiveStatusOverride(id,activeStatuses,nowMs);
    emitLiveMap({ type:'status_live', charId:id, activeStatuses, senderTabId:LIVE_TAB_ID, tsMs:nowMs });
    if(secOut){
      emitLiveMap({ type:'resource_live', charId:id, secondary:secOut, activeStatuses });
    }
    // Kompaktes Live-Payload (< 3200 Bytes) bauen, damit ntfy.sh Nachrichten nie als Anhang abschneidet
    const chKeys=new Set([
      ...(Array.isArray(data.changedKeys)?data.changedKeys:[]),
      ...cleanOps.map(o=>String(o.k||'').trim())
    ].filter(Boolean));
    const removedKeys=cleanOps.filter(o=>o.op==='remove').map(o=>String(o.k||'').trim()).filter(Boolean);
    const partialStatusEffects={};
    if(data.statusEffects&&typeof data.statusEffects==='object'){
      chKeys.forEach(k=>{
        if(data.statusEffects[k]!==undefined) partialStatusEffects[k]=data.statusEffects[k];
      });
    }
    const partialCustomDefs=Array.isArray(data.customStatusDefs)
      ? data.customStatusDefs.filter(d=>d&&chKeys.has(String(d.k||'')))
      : [];
    const partialActiveFx=Array.isArray(data.activeFx)
      ? data.activeFx.filter(fx=>fx&&Array.isArray(fx.statusEffects)&&fx.statusEffects.some(se=>se&&chKeys.has(String(se.k||''))))
      : [];
    const effLog=String(data.logText||payload.logText||'').trim();
    const syncEv={
      type:'status_applied_sync',
      campaignId:String(meta?.campaignId||getActiveLiveCampaignId()||'default'),
      targetCharId:id,
      targetName:String(data.name||meta?.targetName||'Ziel').slice(0,60),
      actorName:String(meta?.actorName||(isOpenSheetMatching(S?.charId)?S?.profile?.name:'')||CLOUD.currentUser||'Charakter').slice(0,60),
      sourceName:String(payload.srcName||'Effekt').slice(0,60),
      statusEffects:partialStatusEffects,
      ...(partialCustomDefs.length?{customStatusDefs:partialCustomDefs,partialDefs:true}:{}),
      ...(partialActiveFx.length||removedKeys.length?{activeFx:partialActiveFx,partialFx:true,removedKeys}:{}),
      ...(secOut?{secondary:secOut}:{}),
      activeStatuses,
      appliedLabels:Array.isArray(data.appliedLabels)?data.appliedLabels:[],
      ...(effLog?{logText:effLog.slice(0,220)}:{}),
      ...(data.liveRev?{liveRev:data.liveRev}:{}),
      updatedAt:data.updatedAt||payload.ts,
      senderTabId:LIVE_TAB_ID,
      tsMs:Date.now()
    };
    if(utf8ByteLength(JSON.stringify(syncEv))>3200){
      delete syncEv.customStatusDefs;
      delete syncEv.partialDefs;
      delete syncEv.activeFx;
      delete syncEv.partialFx;
      delete syncEv.removedKeys;
      syncEv.needsSheetSync=true;
      if(utf8ByteLength(JSON.stringify(syncEv))>3200){
        delete syncEv.statusEffects;
        delete syncEv.logText;
      }
    }
    sendLiveBroadcast(syncEv);
    return {ok:true,...data};
  }catch(err){
    return {ok:false,error:'Cloud-Endpunkt nicht erreichbar (Statuseffekt-Sync fehlgeschlagen).'};
  }
}
async function saveStandaloneCharacterToCloud(sheet,{isPrivate=false,skipRegistrySync=false,skipUiRefresh=false}={}){
  const charId=String(sheet?.charId||'').trim();
  if(!charId) return {ok:false,error:'Ungültige Charakter-ID.'};
  const targetCampId=String(sheet.campaignId||'default').trim()||'default';
  const owner=String(sheet.owner||CLOUD.currentUser||'').trim();
  sheet.owner=owner;
  sheet.campaignId=targetCampId;
  sheet.sheetType='character';
  sheet.cloudAutoSync=true;
  const nowTs=stamp();
  const M=calcActiveMods(sheet);
  const lpMax=getLpMax(M,sheet), mlpMax=getMlpMax(M,sheet), apMax=getApMax(M,sheet), mapMax=getMapMax(M,sheet), lpRegen=getLpRegen(M,sheet), mlpRegen=getMlpRegen(M,sheet);
  const activeStatuses=getSheetActiveStatuses(sheet);
  const extraBars=buildSheetExtraBarsLive(sheet,M);
  const pubNote=(sheet.campaignNotes||[]).find(n=>n&&(n.id==='cn_public'||n.isPublic));
  const pubNoteContent=String(pubNote?.content||'');
  const pubPages=extractPublicPages(sheet.campaignNotes,'',pubNote?.updatedAt||nowTs);
  if(owner) CLOUD.registry.claims[charId]=owner;
  if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
  CLOUD.registry.charCampaigns[charId]=targetCampId;
  if(isPrivate) markCharPrivate(charId);
  else markCharLobbyVisible(charId);
  upsertPublicNoteEntry(charId,{
    campaignId:targetCampId,
    charName:sheet.profile?.name||'Unbenannter Held',
    avatar:sheet.profile?.avatar||'',
    owner,
    content:pubNoteContent,
    updatedAt:pubNote?.updatedAt||nowTs,
    pages:pubPages
  });
  saveRegistryLocal();
  const payload={
    ...sheet,
    _liveRev:0,
    sheetType:'character',
    cloudAutoSync:true,
    campaignId:targetCampId,
    _summary:{
      owner,
      campaignId:targetCampId,
      sheetType:'character',
      enemyMeta:null,
      lpMax,mlpMax,lpRegen,mlpRegen,apMax,mapMax,
      activeStatuses,
      ini:getIniTot(M,sheet),
      publicNote:pubNoteContent,
      publicPages:pubPages,
      liveRev:0,
      updatedAt:nowTs
    }
  };
  try{
    if(!skipRegistrySync){
      await syncCloudRegistry(true);
    }
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok||data.error) throw new Error(data.error||`HTTP ${res.status}`);
    upsertLobbyListItem({
      id:charId,
      name:sheet.profile?.name||'Unbenannter Held',
      ancestry:sheet.profile?.ancestry||'',
      concept:sheet.profile?.concept||'',
      avatar:sheet.profile?.avatar||'',
      level:sheet.progression?.level||1,
      owner,
      campaignId:targetCampId,
      sheetType:'character',
      lpCurrent:sheet.secondary?.lpCurrent??8,
      lpMax,
      mlpCurrent:sheet.secondary?.mlpCurrent??8,
      mlpMax,
      lpRegen,
      mlpRegen,
      apCurrent:sheet.secondary?.apCurrent??3,
      apMax,
      mapCurrent:sheet.secondary?.mapCurrent??3,
      mapMax,
      ini:getIniTot(M,sheet),
      activeStatuses,
      extraBars,
      updatedAt:nowTs
    });
    if(!skipUiRefresh){
      hooks.renderHeader?.();
      hooks.renderMain?.();
    }
    return {ok:true,charId,name:sheet.profile?.name||'Unbenannter Held'};
  }catch(err){
    return {ok:false,charId,error:String(err?.message||'Speichern fehlgeschlagen.')};
  }
}

export async function createNewUserCharacter(opts={}){
  if(!CLOUD.currentUser){
    toast('🔒 Charaktererstellung ist nur für angemeldete Spieler-Accounts möglich. Bitte melde dich zuerst an!');
    return false;
  }
  const hasImport=opts.importJson!==undefined&&opts.importJson!==null;
  if(hasImport){
    const check=validateImportedCharacterJson(opts.importJson);
    if(!check.ok){
      toast(`⚠️ ${check.error}`);
      return false;
    }
  }
  const openAfter=opts.openAfter!==false;
  const allowedCamps=getCreatableCampaigns(CLOUD.currentUser);
  const reqCamp=String(opts.campaignId??CLOUD.newCharCampId??CLOUD.activeCampaignId??'default').trim()||'default';
  const targetCampId=allowedCamps.some(c=>c.id===reqCamp)?reqCamp:'default';
  const isPrivate=opts.private!==undefined?Boolean(opts.private):(targetCampId==='default');

  if(!openAfter){
    let sheet;
    if(hasImport){
      const prepared=prepareImportedCharacterData(opts.importJson,{
        owner:CLOUD.currentUser,
        campaignId:targetCampId,
        name:opts.name,
        ancestry:opts.ancestry,
        concept:opts.concept,
        charId:opts.charId
      });
      sheet=normalizeForeignSheet(prepared);
      sheet.charId=prepared.charId;
      sheet.owner=CLOUD.currentUser;
      sheet.campaignId=targetCampId;
      sheet.sheetType='character';
      sheet.cloudAutoSync=true;
    }else{
      sheet=defaultState();
      sheet.charId=String(opts.charId||'').trim()||generateUniqueCharId(opts.excludeIds||[]);
      sheet.profile.name=String(opts.name??CLOUD.newCharName??'').trim();
      sheet.profile.ancestry=String(opts.ancestry??CLOUD.newCharAncestry??'').trim();
      sheet.profile.concept=String(opts.concept??CLOUD.newCharConcept??'').trim();
      sheet.owner=CLOUD.currentUser;
      sheet.campaignId=targetCampId;
      sheet.sheetType='character';
      sheet.cloudAutoSync=true;
    }
    const res=await saveStandaloneCharacterToCloud(sheet,{
      isPrivate,
      skipRegistrySync:Boolean(opts.skipRegistrySync),
      skipUiRefresh:Boolean(opts.skipUiRefresh)
    });
    if(!opts.bulk){
      if(res.ok){
        const keepMode=CLOUD.newCharMode;
        resetNewCharDraft();
        CLOUD.newCharMode=keepMode;
        CLOUD.newCharOpen=true;
        if(!opts.skipUiRefresh){
          hooks.renderHeader?.();
          hooks.renderMain?.();
        }
        toast(hasImport
          ? `📥 „${res.name}“ aus .json importiert & gespeichert!`
          : `✅ „${res.name}“ erstellt & gespeichert!`);
      }else{
        toast(`⚠️ Speichern fehlgeschlagen: ${res.error||'Bitte erneut versuchen.'}`);
      }
    }
    return Boolean(res.ok);
  }

  cancelPendingSheetLoad();
  await flushBeforeCharacterSwitch();
  CLOUD.viewingRemote=false; CLOUD.remoteCharId='';
  if(hasImport){
    const prepared=prepareImportedCharacterData(opts.importJson,{
      owner:CLOUD.currentUser,
      campaignId:targetCampId,
      name:opts.name,
      ancestry:opts.ancestry,
      concept:opts.concept
    });
    mergeLoaded(prepared);
    S.owner=CLOUD.currentUser;
    S.campaignId=targetCampId;
    S.sheetType='character';
    S.cloudAutoSync=true;
  }else{
    const fresh=defaultState();
    fresh.charId=generateUniqueCharId();
    setS(fresh);
    applySessionTheme({allowSheetFallback:false,forSheet:true});
    S.profile.name=String(opts.name??CLOUD.newCharName??'').trim();
    S.profile.ancestry=String(opts.ancestry??CLOUD.newCharAncestry??'').trim();
    S.profile.concept=String(opts.concept??CLOUD.newCharConcept??'').trim();
    S.owner=CLOUD.currentUser;
    S.campaignId=targetCampId;
    S.cloudAutoSync=true;
  }
  CLOUD.registry.claims[S.charId]=CLOUD.currentUser;
  if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
  CLOUD.registry.charCampaigns[S.charId]=targetCampId;
  if(isPrivate) markCharPrivate(S.charId);
  else markCharLobbyVisible(S.charId);
  saveRegistryLocal();
  const M=calcActiveMods(S);
  upsertLobbyListItem({
    id:S.charId,
    name:S.profile.name||'Unbenannter Held',
    ancestry:S.profile.ancestry||'',
    concept:S.profile.concept||'',
    avatar:S.profile.avatar||'',
    level:S.progression?.level||1,
    owner:S.owner,
    campaignId:targetCampId,
    sheetType:'character',
    lpCurrent:S.secondary?.lpCurrent??8,
    lpMax:getLpMax(M,S),
    mlpCurrent:S.secondary?.mlpCurrent??8,
    mlpMax:getMlpMax(M,S),
    lpRegen:getLpRegen(M,S),
    mlpRegen:getMlpRegen(M,S),
    apCurrent:S.secondary?.apCurrent??3,
    apMax:getApMax(M,S),
    mapCurrent:S.secondary?.mapCurrent??3,
    mapMax:getMapMax(M,S),
    ini:getIniTot(M,S),
    activeStatuses:getSheetActiveStatuses(S),
    extraBars:buildSheetExtraBarsLive(S,M),
    updatedAt:stamp()
  });
  CLOUD.newCharOpen=false;
  resetNewCharDraft();
  setActiveCampaign(targetCampId);
  resetCloudSyncState({clearMeta:true,status:'pending',lastSyncTs:''});
  try{
    if(typeof window!=='undefined'&&window.history?.replaceState){
      window.history.replaceState({},'',`${window.location.pathname}?char=${encodeURIComponent(S.charId)}`);
    }
  }catch(e){}
  UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null; hooks.exitLobbyNeutralDice?.();
  hooks.renderAll?.(false);
  const pushed=await pushToCloud(hasImport,{forceRegistry:true});
  if(hasImport){
    if(pushed) toast(`📥 „${S.profile.name||'Charakter'}“ aus .json importiert & gespeichert!`);
    else toast(`⚠️ Import angelegt, aber Cloud-Speicherung fehlgeschlagen: ${CLOUD_SYNC.lastError||'Bitte erneut speichern.'}`);
  }
  return pushed;
}

export async function importMultipleUserCharacters(items,opts={}){
  if(!CLOUD.currentUser){
    toast('🔒 Charaktererstellung ist nur für angemeldete Spieler-Accounts möglich. Bitte melde dich zuerst an!');
    return {ok:false,importedIds:[],failed:[]};
  }
  const list=Array.isArray(items)?items.filter(it=>it&&it.data):[];
  if(!list.length){
    toast('Bitte zuerst mindestens eine Charakter-Datei (.json) auswählen.');
    return {ok:false,importedIds:[],failed:[]};
  }
  if(CLOUD.newCharImportBusy) return {ok:false,importedIds:[],failed:[]};
  const openAfter=Boolean(opts.openAfter);
  const allowedCamps=getCreatableCampaigns(CLOUD.currentUser);
  const reqCamp=String(opts.campaignId??CLOUD.newCharCampId??CLOUD.activeCampaignId??'default').trim()||'default';
  const targetCampId=allowedCamps.some(c=>c.id===reqCamp)?reqCamp:'default';
  const isPrivate=opts.private!==undefined?Boolean(opts.private):(targetCampId==='default');
  if(list.length===1){
    const one=list[0];
    const oldId=String(one.data?.charId||one.data?.id||'').trim();
    const singleId=openAfter?'':generateUniqueCharId([oldId]);
    const ok=await createNewUserCharacter({
      name:String(one.name??one.preview?.name??'').trim(),
      campaignId:targetCampId,
      private:isPrivate,
      importJson:one.data,
      charId:singleId||undefined,
      openAfter
    });
    const createdId=openAfter?(S?.charId||''):singleId;
    return {ok:Boolean(ok),importedIds:ok?[createdId].filter(Boolean):[],failed:ok?[]:[one]};
  }
  CLOUD.newCharImportBusy=true;
  hooks.renderMain?.();
  const usedIds=[];
  const importedIds=[];
  const failed=[];
  try{
    for(const item of list){
      const check=validateImportedCharacterJson(item.data);
      if(!check.ok){
        failed.push({item,error:check.error});
        continue;
      }
      const oldId=String(item.data?.charId||item.data?.id||'').trim();
      const freshId=generateUniqueCharId([...usedIds,oldId]);
      usedIds.push(freshId);
      const prepared=prepareImportedCharacterData(item.data,{
        owner:CLOUD.currentUser,
        campaignId:targetCampId,
        name:String(item.name??item.preview?.name??'').trim(),
        charId:freshId
      });
      const sheet=normalizeForeignSheet(prepared);
      sheet.charId=freshId;
      sheet.owner=CLOUD.currentUser;
      sheet.campaignId=targetCampId;
      sheet.sheetType='character';
      sheet.cloudAutoSync=true;
      const res=await saveStandaloneCharacterToCloud(sheet,{
        isPrivate,
        skipRegistrySync:true,
        skipUiRefresh:true
      });
      if(res.ok){
        importedIds.push(res.charId);
      }else{
        failed.push({item,error:res.error||'Speichern fehlgeschlagen.'});
      }
    }
    if(importedIds.length){
      try{ await syncCloudRegistry(true); }catch(e){ warnCatch('Bulk-Import Registry-Sync',e); }
    }
  }finally{
    CLOUD.newCharImportBusy=false;
  }
  if(failed.length){
    CLOUD.newCharImportItems=failed.map(f=>f.item);
    CLOUD.newCharImportError=`${failed.length} ${failed.length===1?'Datei konnte':'Dateien konnten'} nicht importiert werden.`;
    if(CLOUD.newCharImportItems.length){
      CLOUD.newCharImportData=CLOUD.newCharImportItems[0].data;
      CLOUD.newCharImportFileName=CLOUD.newCharImportItems.length===1?CLOUD.newCharImportItems[0].fileName:`${CLOUD.newCharImportItems.length} Dateien`;
      CLOUD.newCharImportPreview=CLOUD.newCharImportItems[0].preview;
    }
  }else{
    resetNewCharDraft();
    CLOUD.newCharMode='import';
  }
  if(openAfter&&importedIds.length){
    CLOUD.newCharOpen=false;
    resetNewCharDraft();
    setActiveCampaign(targetCampId);
    await loadCloudCharacter(importedIds[0],false);
    toast(failed.length
      ? `📥 ${importedIds.length} Bögen importiert (${failed.length} fehlgeschlagen) – 1. Bogen geöffnet.`
      : `📥 ${importedIds.length} Charakterbögen importiert – 1. Bogen geöffnet!`);
  }else{
    hooks.renderHeader?.();
    hooks.renderMain?.();
    if(importedIds.length&&!failed.length){
      toast(`📥 ${importedIds.length} Charakterbögen importiert & gespeichert!`);
    }else if(importedIds.length&&failed.length){
      toast(`⚠️ ${importedIds.length} importiert, ${failed.length} fehlgeschlagen.`);
    }else{
      toast(`⚠️ Import fehlgeschlagen.`);
    }
  }
  return {ok:importedIds.length>0&&failed.length===0,importedIds,failed};
}
export function publishCharLobbyChange(charId,visible){
  const cid=String(charId||'').trim();
  if(!cid) return;
  sendLiveBroadcast({
    type:'char_lobby_live',
    charId:cid,
    visible:Boolean(visible),
    senderTabId:LIVE_TAB_ID,
    tsMs:Date.now()
  });
}
export async function updateCloudCharacterMeta(id,mutatorFn,successMsg){
  const archEntry=(CLOUD.archivedList||[]).find(x=>x&&x.id===id)||null;
  if(archEntry){
    try{
      const url=`${getCloudEndpoint()}?id=${encodeURIComponent(id)}`;
      const res=await cloudFetch(url,{headers:getSheetAuthHeaders(),cache:'no-store'});
      if(res.ok){
        const data=await res.json();
        if(data&&!data.error){
          mutatorFn(data);
          if(data._summary&&typeof data._summary==='object'){
            data._summary.owner=String(data.owner??data._summary.owner??'');
            data._summary.campaignId=String(data.campaignId||data._summary.campaignId||'default');
          }
          const saveRes=await cloudFetch(getCloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
          if(!saveRes.ok){
            const errOut=await saveRes.json().catch(()=>({}));
            toast(`⚠️ ${errOut?.error||'Änderung am archivierten Bogen fehlgeschlagen.'}`);
            return;
          }
          archEntry.owner=String(data.owner??archEntry.owner??'');
          archEntry.campaignId=String(data.campaignId||archEntry.campaignId||'default');
        }
      }
      refreshUIAfterSheetListChange();
      if(successMsg) toast(successMsg);
    }catch(err){
      toast('⚠️ Änderung am archivierten Bogen fehlgeschlagen.');
    }
    return;
  }
  if(!CLOUD.registry.publicNotes||typeof CLOUD.registry.publicNotes!=='object') CLOUD.registry.publicNotes={};
  if(CLOUD.registry.publicNotes[id]){
    upsertPublicNoteEntry(id,{campaignId:getCharCampaignId(id),owner:getCharOwner(id)});
  }
  saveRegistryLocal();
  if(UI.inLobby){hooks.renderHeader?.();hooks.renderMain?.();}
  if(UI.modal==='adminPanel'||UI.modal==='userProfile') hooks.renderModal?.();
  try{
    const url=`${getCloudEndpoint()}?id=${encodeURIComponent(id)}`;
    const res=await cloudFetch(url,{headers:getSheetAuthHeaders()});
    if(res.ok){
      const data=await res.json();
      if(data&&!data.error){
        mutatorFn(data);
        const curPub=CLOUD.registry.publicNotes?.[id];
        const pNote=(data.campaignNotes||[]).find(n=>n&&(n.id==='cn_public'||n.isPublic));
        const pContent=String(pNote?.content??data._summary?.publicNote??curPub?.content??'');
        const pUpdatedAt=pNote?.updatedAt||curPub?.updatedAt||stamp();
        const pPages=(Array.isArray(data.campaignNotes)&&data.campaignNotes.length)
          ?extractPublicPages(data.campaignNotes,pContent,pUpdatedAt)
          :(Array.isArray(curPub?.pages)&&curPub.pages.length
            ?curPub.pages
            :(Array.isArray(data._summary?.publicPages)&&data._summary.publicPages.length
              ?data._summary.publicPages
              :extractPublicPages(null,pContent,pUpdatedAt)));
        if(!data._summary) data._summary={};
        data._summary.publicNote=pContent;
        data._summary.publicPages=pPages;
        upsertPublicNoteEntry(id,{
          campaignId:String(data.campaignId||CLOUD.registry.charCampaigns?.[id]||'default'),
          charName:data.profile?.name,
          avatar:data.profile?.avatar||curPub?.avatar||'',
          owner:String(data.owner??CLOUD.registry.claims?.[id]??''),
          content:pContent,
          updatedAt:pUpdatedAt,
          pages:pPages
        });
        await cloudFetch(getCloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      }
    }
    await syncCloudRegistry(true);
    await fetchLobbyList(true);
    refreshUIAfterSheetListChange();
    if(successMsg) toast(successMsg);
  }catch(err){
    await syncCloudRegistry(true);
    refreshUIAfterSheetListChange();
    if(successMsg) toast(successMsg);
  }
}
export async function fetchArchivedCharacters(silent=false){
  if(!CLOUD.isAdmin){
    CLOUD.archivedList=[];
    CLOUD.archivedError='';
    return [];
  }
  CLOUD.archivedLoading=true;
  CLOUD.archivedError='';
  if(!silent && (UI.modal==='adminPanel'||UI.modal==='userProfile')) hooks.renderModal?.();
  try{
    const res=await fetchJsonNoStore(getCloudEndpoint(),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ action:'listArchived' })
    });
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const data=await res.json();
    pruneArchiveOverrides();
    pruneTrashOverrides();
    let list=Array.isArray(data)?data.filter(Boolean):[];
    list=list.filter(a=>recentArchiveOverrides.get(a.id)?.status!=='unarchived'&&recentTrashOverrides.get(a.id)?.status!=='trashed');
    for(const [ovId,ov] of recentArchiveOverrides.entries()){
      if(ov.status==='archived'&&ov.item&&!list.some(a=>a.id===ovId)&&recentTrashOverrides.get(ovId)?.status!=='trashed'){
        list.unshift(clone(ov.item));
      }
    }
    CLOUD.archivedList=list;
    return CLOUD.archivedList;
  }catch(err){
    CLOUD.archivedError='Charakter-Archiv konnte nicht vom Server geladen werden.';
    if(!silent) toast('⚠️ Charakter-Archiv konnte nicht geladen werden.');
    return CLOUD.archivedList||[];
  }finally{
    CLOUD.archivedLoading=false;
    if(UI.modal==='adminPanel'||UI.modal==='userProfile') hooks.renderModal?.();
  }
}
export async function archiveCloudCharacter(id){
  if(!CLOUD.isAdmin){
    toast('🔒 Nur der Admin kann Charakterbögen archivieren.');
    return false;
  }
  const cid=String(id||'').trim();
  if(!cid) return false;
  try{
    const isEnemy=isEnemySheet(cid);
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({ action:'archiveSheet', charId:cid })
    });
    const out=await res.json().catch(()=>({}));
    if(!res.ok){
      toast(`⚠️ ${out?.error||'Archivierung fehlgeschlagen.'}`);
      return false;
    }
    const item=out?.item||null;
    recordArchiveOverride(cid,'archived',item);
    recentTrashOverrides.delete(cid);
    if(!isEnemy) archiveCharPublicNotesToCampaign(cid);
    if(CLOUD.registry.publicNotes) delete CLOUD.registry.publicNotes[cid];
    if(CLOUD.registry.enemyMeta) delete CLOUD.registry.enemyMeta[cid];
    if(CLOUD.registry.claims) delete CLOUD.registry.claims[cid];
    if(CLOUD.registry.charCampaigns) delete CLOUD.registry.charCampaigns[cid];
    dropCharActiveOrderAndLobby(cid);
    removeLobbyListItem(cid);
    CLOUD.trashedList=(CLOUD.trashedList||[]).filter(t=>t&&t.id!==cid);
    if(item){
      CLOUD.archivedList=[clone(item),...(CLOUD.archivedList||[]).filter(a=>a&&a.id!==cid)];
    }
    if(D.dMode==='character'&&D.oppCharId===cid){
      D.oppCharId=''; D.oppWeaponId=''; D.oppSkillId=''; D.oppSitActive={};
    }
    if(UI.sheetLoaded&&!UI.inLobby&&!UI.inHome&&S?.charId===cid){
      CLOUD.openSheetArchiveState={kind:'archived',at:String(item?.archivedAt||''),by:String(item?.archivedBy||CLOUD.currentUser||'Admin')};
    }
    if(CLOUD.confirmAdminTrashCharId===cid) CLOUD.confirmAdminTrashCharId=null;
    if(CLOUD.confirmPermDelTrashId===cid) CLOUD.confirmPermDelTrashId=null;
    saveRegistryLocal();
    refreshUIAfterSheetListChange();
    sendLiveBroadcast({
      type:'sheet_archive_live',
      action:'archived',
      charId:cid,
      item,
      senderTabId:LIVE_TAB_ID,
      tsMs:Date.now()
    });
    toast(`📦 „${item?.name||'Charakterbogen'}“ wurde ins Charakter-Archiv verschoben (für Spieler ausgeblendet).`);
    await syncCloudRegistry(true);
    await fetchLobbyList(true);
    refreshUIAfterSheetListChange();
    return true;
  }catch(err){
    toast('⚠️ Archivierung fehlgeschlagen.');
    return false;
  }
}
export async function unarchiveCloudCharacter(id,{toHome=false}={}){
  if(!CLOUD.isAdmin){
    toast('🔒 Nur der Admin kann Charakterbögen aus dem Archiv wiederherstellen.');
    return false;
  }
  const cid=String(id||'').trim();
  if(!cid) return false;
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({ action:'unarchiveSheet', charId:cid, toHome:Boolean(toHome) })
    });
    const out=await res.json().catch(()=>({}));
    if(!res.ok){
      toast(`⚠️ ${out?.error||'Wiederherstellung aus dem Archiv fehlgeschlagen.'}`);
      return false;
    }
    const item=out?.item||null;
    const lobbyVisible=toHome?false:(out?.lobbyVisible!==false);
    recordArchiveOverride(cid,'unarchived',item);
    if(Array.isArray(CLOUD.registry.deletedCharIds)){
      CLOUD.registry.deletedCharIds=CLOUD.registry.deletedCharIds.filter(x=>x!==cid);
    }
    if(item){
      const validCampIds=new Set(getCampaigns().map(c=>c.id));
      const effCamp=validCampIds.has(item.campaignId)?item.campaignId:'default';
      if(!CLOUD.registry.claims) CLOUD.registry.claims={};
      if(item.owner) CLOUD.registry.claims[cid]=item.owner;
      if(!CLOUD.registry.charCampaigns) CLOUD.registry.charCampaigns={};
      CLOUD.registry.charCampaigns[cid]=effCamp;
      if(item.sheetType==='enemy'){
        if(!CLOUD.registry.enemyMeta) CLOUD.registry.enemyMeta={};
        CLOUD.registry.enemyMeta[cid]=normalizeEnemyMeta(item.enemyMeta||{},validCampIds);
      }else{
        if(!CLOUD.registry.charLobby||typeof CLOUD.registry.charLobby!=='object') CLOUD.registry.charLobby={};
        CLOUD.registry.charLobby[cid]=lobbyVisible;
      }
      upsertLobbyListItem(item);
    }
    CLOUD.archivedList=(CLOUD.archivedList||[]).filter(a=>a&&a.id!==cid);
    if(CLOUD.confirmAdminTrashCharId===cid) CLOUD.confirmAdminTrashCharId=null;
    if(UI.sheetLoaded&&S?.charId===cid){
      CLOUD.openSheetArchiveState=null;
    }
    saveRegistryLocal();
    refreshUIAfterSheetListChange();
    sendLiveBroadcast({
      type:'sheet_archive_live',
      action:'unarchived',
      charId:cid,
      lobbyVisible,
      item,
      senderTabId:LIVE_TAB_ID,
      tsMs:Date.now()
    });
    const destLabel=item?.sheetType==='enemy'?'NSC-Verwaltung':(toHome?'privat auf Startseite':(lobbyVisible?'Lobby':'Startseite'));
    toast(`↩️ „${item?.name||'Charakterbogen'}“ wurde aus dem Archiv wiederhergestellt (${destLabel}).`);
    await syncCloudRegistry(true);
    await fetchLobbyList(true);
    refreshUIAfterSheetListChange();
    return true;
  }catch(err){
    toast('⚠️ Wiederherstellung aus dem Archiv fehlgeschlagen.');
    return false;
  }
}
export async function fetchTrashedCharacters(silent=false){
  if(!CLOUD.isAdmin){
    CLOUD.trashedList=[];
    CLOUD.trashedError='';
    return [];
  }
  CLOUD.trashedLoading=true;
  CLOUD.trashedError='';
  if(!silent && (UI.modal==='adminPanel'||UI.modal==='userProfile')) hooks.renderModal?.();
  try{
    const res=await fetchJsonNoStore(getCloudEndpoint(),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ action:'listTrash' })
    });
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const data=await res.json();
    pruneTrashOverrides();
    let list=Array.isArray(data)?data.filter(Boolean):[];
    list=list.filter(t=>recentTrashOverrides.get(t.id)?.status!=='restored');
    for(const [ovId,ov] of recentTrashOverrides.entries()){
      if(ov.status==='trashed'&&ov.item&&!list.some(t=>t.id===ovId)){
        list.unshift(clone(ov.item));
      }
    }
    CLOUD.trashedList=list;
    return CLOUD.trashedList;
  }catch(err){
    CLOUD.trashedError='Papierkorb konnte nicht vom Server geladen werden.';
    if(!silent) toast('⚠️ Papierkorb konnte nicht geladen werden.');
    return CLOUD.trashedList||[];
  }finally{
    CLOUD.trashedLoading=false;
    if(UI.modal==='adminPanel'||UI.modal==='userProfile') hooks.renderModal?.();
  }
}
export async function deleteCloudCharacter(id){
  try{
    const cid=String(id||'').trim();
    if(!cid) return;
    const archItem=(CLOUD.archivedList||[]).find(a=>a&&a.id===cid)||null;
    const isEnemy=Boolean(archItem?archItem.sheetType==='enemy':isEnemySheet(cid));
    const owner=archItem?String(archItem.owner||'').trim():getCharOwner(cid);
    const allowed=archItem?Boolean(CLOUD.isAdmin):canManageChar(cid);
    if((owner||isEnemy||archItem)&&!allowed){
      toast(archItem?'🔒 Nur der Admin kann archivierte Bögen in den Papierkorb verschieben.':(isEnemy?'🔒 Keine Berechtigung zum Löschen dieses NPCs/dieser Vorlage.':`🔒 Nur „${owner}“, der Kampagnen-Spielleiter oder der Admin kann diesen Charakter löschen.`));
      return;
    }
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({
        action:'trashSheet',
        charId:cid
      })
    });
    const out=await res.json().catch(()=>({}));
    if(!res.ok){
      toast(`⚠️ ${out?.error||'Verschieben in den Papierkorb fehlgeschlagen.'}`);
      return;
    }
    recentArchiveOverrides.delete(cid);
    recordTrashOverride(cid,'trashed',out?.item||null);
    if(!isEnemy) archiveCharPublicNotesToCampaign(cid);
    if(CLOUD.registry.publicNotes) delete CLOUD.registry.publicNotes[cid];
    if(CLOUD.registry.enemyMeta) delete CLOUD.registry.enemyMeta[cid];
    delete CLOUD.registry.claims[cid];
    dropCharAccountMeta(cid);
    if(CLOUD.registry.charCampaigns) delete CLOUD.registry.charCampaigns[cid];
    removeLobbyListItem(cid);
    CLOUD.archivedList=(CLOUD.archivedList||[]).filter(a=>a&&a.id!==cid);
    if(out?.item){
      CLOUD.trashedList=[clone(out.item),...(CLOUD.trashedList||[]).filter(t=>t&&t.id!==cid)];
    }
    if(UI.sheetLoaded&&!UI.inLobby&&!UI.inHome&&S?.charId===cid){
      CLOUD.openSheetArchiveState={kind:'trashed',at:String(out?.item?.trashedAt||''),by:String(out?.item?.trashedBy||'')};
      CLOUD.viewingRemote=true;
      CLOUD.remoteCharId=cid;
    }
    if(D.dMode==='character'&&D.oppCharId===cid){
      D.oppCharId=''; D.oppWeaponId=''; D.oppSkillId=''; D.oppSitActive={};
    }
    CLOUD.confirmDelCloudId=null;
    CLOUD.confirmAdminTrashCharId=null;
    saveRegistryLocal();
    refreshUIAfterSheetListChange();
    sendLiveBroadcast({
      type:'sheet_trash_live',
      action:'trashed',
      charId:cid,
      item:out?.item||null,
      senderTabId:LIVE_TAB_ID,
      tsMs:Date.now()
    });
    toast(isEnemy?'🗑️ NPC/Vorlage in den Admin-Papierkorb verschoben.':'🗑️ Charakter in den Admin-Papierkorb verschoben.');
    await syncCloudRegistry(true);
    await fetchLobbyList(true);
    refreshUIAfterSheetListChange();
  }catch(err){
    toast('⚠️ Löschen fehlgeschlagen.');
  }
}
export async function restoreTrashedCharacter(id){
  if(!CLOUD.isAdmin){
    toast('🔒 Nur der Admin kann Charakterbögen aus dem Papierkorb wiederherstellen.');
    return false;
  }
  const cid=String(id||'').trim();
  if(!cid) return false;
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({
        action:'restoreSheet',
        charId:cid
      })
    });
    const out=await res.json().catch(()=>({}));
    if(!res.ok){
      toast(`⚠️ ${out?.error||'Wiederherstellung fehlgeschlagen.'}`);
      return false;
    }
    const item=out?.item||null;
    recordTrashOverride(cid,'restored',item);
    if(Array.isArray(CLOUD.registry.deletedCharIds)){
      CLOUD.registry.deletedCharIds=CLOUD.registry.deletedCharIds.filter(x=>x!==cid);
    }
    if(item){
      const validCampIds=new Set(getCampaigns().map(c=>c.id));
      const effCamp=validCampIds.has(item.campaignId)?item.campaignId:'default';
      if(!CLOUD.registry.claims) CLOUD.registry.claims={};
      if(item.owner) CLOUD.registry.claims[cid]=item.owner;
      if(!CLOUD.registry.charCampaigns) CLOUD.registry.charCampaigns={};
      CLOUD.registry.charCampaigns[cid]=effCamp;
      if(item.sheetType==='enemy'){
        if(!CLOUD.registry.enemyMeta) CLOUD.registry.enemyMeta={};
        CLOUD.registry.enemyMeta[cid]=normalizeEnemyMeta(item.enemyMeta||{},validCampIds);
      }
      upsertLobbyListItem(item);
    }
    CLOUD.trashedList=(CLOUD.trashedList||[]).filter(t=>t&&t.id!==cid);
    if(CLOUD.confirmPermDelTrashId===cid) CLOUD.confirmPermDelTrashId=null;
    if(UI.sheetLoaded&&S?.charId===cid){
      CLOUD.openSheetArchiveState=null;
    }
    saveRegistryLocal();
    refreshUIAfterSheetListChange();
    sendLiveBroadcast({
      type:'sheet_trash_live',
      action:'restored',
      charId:cid,
      item,
      senderTabId:LIVE_TAB_ID,
      tsMs:Date.now()
    });
    toast(`↩️ „${item?.name||'Charakterbogen'}“ wurde wiederhergestellt!`);
    await syncCloudRegistry(true);
    await fetchLobbyList(true);
    refreshUIAfterSheetListChange();
    return true;
  }catch(err){
    toast('⚠️ Wiederherstellung fehlgeschlagen.');
    return false;
  }
}
export async function permanentDeleteTrashedCharacter(id){
  if(!CLOUD.isAdmin){
    toast('🔒 Nur der Admin kann Charakterbögen permanent löschen.');
    return false;
  }
  const cid=String(id||'').trim();
  if(!cid) return false;
  try{
    const prevItem=(CLOUD.trashedList||[]).find(t=>t&&t.id===cid);
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({
        action:'permanentDeleteSheet',
        charId:cid
      })
    });
    const out=await res.json().catch(()=>({}));
    if(!res.ok){
      toast(`⚠️ ${out?.error||'Permanentes Löschen fehlgeschlagen.'}`);
      return false;
    }
    recordTrashOverride(cid,'trashed',null);
    if(!Array.isArray(CLOUD.registry.deletedCharIds)) CLOUD.registry.deletedCharIds=[];
    if(!CLOUD.registry.deletedCharIds.includes(cid)) CLOUD.registry.deletedCharIds.push(cid);
    dropCharAccountMeta(cid);
    removeLobbyListItem(cid);
    CLOUD.trashedList=(CLOUD.trashedList||[]).filter(t=>t&&t.id!==cid);
    if(CLOUD.confirmPermDelTrashId===cid) CLOUD.confirmPermDelTrashId=null;
    saveRegistryLocal();
    refreshUIAfterSheetListChange();
    sendLiveBroadcast({
      type:'sheet_trash_live',
      action:'permanent',
      charId:cid,
      senderTabId:LIVE_TAB_ID,
      tsMs:Date.now()
    });
    toast(`🔥 „${prevItem?.name||'Charakterbogen'}“ endgültig gelöscht.`);
    await syncCloudRegistry(true);
    return true;
  }catch(err){
    toast('⚠️ Permanentes Löschen fehlgeschlagen.');
    return false;
  }
}
export async function emptyTrashedCharacters(){
  if(!CLOUD.isAdmin){
    toast('🔒 Nur der Admin kann den Papierkorb leeren.');
    return false;
  }
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({
        action:'emptyTrash'
      })
    });
    const out=await res.json().catch(()=>({}));
    if(!res.ok){
      toast(`⚠️ ${out?.error||'Papierkorb konnte nicht geleert werden.'}`);
      return false;
    }
    const delIds=Array.isArray(out?.deletedIds)?out.deletedIds:[];
    if(!Array.isArray(CLOUD.registry.deletedCharIds)) CLOUD.registry.deletedCharIds=[];
    delIds.forEach(did=>{
      if(did){
        recordTrashOverride(did,'trashed',null);
        removeLobbyListItem(did);
        dropCharAccountMeta(did);
        if(!CLOUD.registry.deletedCharIds.includes(did)) CLOUD.registry.deletedCharIds.push(did);
      }
    });
    CLOUD.trashedList=[];
    CLOUD.confirmEmptyTrash=false;
    CLOUD.confirmPermDelTrashId=null;
    saveRegistryLocal();
    refreshUIAfterSheetListChange();
    sendLiveBroadcast({
      type:'sheet_trash_live',
      action:'empty_trash',
      deletedIds:delIds,
      senderTabId:LIVE_TAB_ID,
      tsMs:Date.now()
    });
    toast(`🔥 Papierkorb geleert (${delIds.length} ${delIds.length===1?'Bogen':'Bögen'} permanent gelöscht).`);
    await syncCloudRegistry(true);
    return true;
  }catch(err){
    toast('⚠️ Papierkorb konnte nicht geleert werden.');
    return false;
  }
}
export function publishLiveEnemyMeta(charId,meta,extra={}){
  const id=String(charId||'').trim();
  if(!id||!meta) return;
  sendLiveBroadcast({
    type:'enemy_meta_live',
    charId:id,
    meta:clone(meta),
    name:extra.name||'',
    summary:extra.summary||null,
    senderTabId:LIVE_TAB_ID,
    tsMs:toInt(meta.updatedAtMs,Date.now())
  });
}
export async function updateEnemyMetaCloud(charId,mutatorFn,successMsg=''){
  const id=String(charId||'').trim();
  if(!id) return false;
  const validCampIds=new Set(getCampaigns().map(c=>c.id));
  const curMeta=getEnemyMeta(id);
  const nextDraft=clone(curMeta);
  mutatorFn(nextDraft);
  nextDraft.updatedAtMs=Date.now();
  const norm=normalizeEnemyMeta(nextDraft,validCampIds);
  const prevCamp=String(CLOUD.registry.charCampaigns?.[id]||'default').trim()||'default';
  const effEnemyCamp=(norm.isEnemy&&norm.campaignIds.length)
    ?(norm.campaignIds.includes(prevCamp)?prevCamp:norm.campaignIds[0])
    :'default';
  if(!CLOUD.registry.enemyMeta||typeof CLOUD.registry.enemyMeta!=='object') CLOUD.registry.enemyMeta={};
  CLOUD.registry.enemyMeta[id]=clone(norm);
  if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
  CLOUD.registry.charCampaigns[id]=effEnemyCamp;
  if(CLOUD.registry.publicNotes&&CLOUD.registry.publicNotes[id]) delete CLOUD.registry.publicNotes[id];
  const li=(CLOUD.list||[]).find(c=>c&&c.id===id);
  if(li){
    li.sheetType='enemy';
    li.campaignId=effEnemyCamp;
    li.enemyMeta=clone(norm);
  }
  if(S?.charId===id){
    S.sheetType='enemy';
    S.campaignId=effEnemyCamp;
    S.enemyMeta=clone(norm);
    save(false);
  }
  saveRegistryLocal();
  publishLiveEnemyMeta(id,norm,{name:li?.name||(S?.charId===id?S.profile?.name:'')||''});
  if(UI.inLobby){hooks.renderHeader?.();hooks.renderMain?.();}
  else if(S?.charId===id){hooks.renderHeader?.();}
  if(D.open) hooks.renderDice?.();
  if(successMsg) toast(successMsg);
  try{
    await syncCloudRegistry(true);
    const res=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(id)}`,{headers:getSheetAuthHeaders()});
    if(res.ok){
      const data=await res.json().catch(()=>null);
      if(data&&!data.error){
        data.sheetType='enemy';
        data.campaignId=effEnemyCamp;
        data.enemyMeta=clone(norm);
        if(!data._summary||typeof data._summary!=='object') data._summary={};
        data._summary.sheetType='enemy';
        data._summary.campaignId=effEnemyCamp;
        data._summary.enemyMeta=clone(norm);
        await cloudFetch(getCloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      }
    }
    return true;
  }catch(err){
    return false;
  }
}
export async function createNewEnemyOrTemplate(opts={}){
  if(!CLOUD.currentUser&&!CLOUD.isAdmin){
    toast('🔒 Bitte melde dich zuerst mit deinem Account an, um Vorlagen zu erstellen.');
    return;
  }
  const asEnemyCampId=String(opts.asEnemyCampId||'').trim();
  const canMakeEnemy=Boolean(asEnemyCampId&&canManageCampaign(asEnemyCampId));
  const effCampId=canMakeEnemy?asEnemyCampId:'default';
  cancelPendingSheetLoad();
  await flushBeforeCharacterSwitch();
  CLOUD.viewingRemote=false; CLOUD.remoteCharId='';
  setS(defaultState());
  applySessionTheme({allowSheetFallback:false,forSheet:true});
  S.sheetType='enemy';
  S.profile.name=String(opts.name||'').trim()||(canMakeEnemy?'Neuer NPC':'Neue Vorlage');
  S.profile.ancestry=String(opts.ancestry||'').trim();
  S.profile.concept=String(opts.concept||'').trim();
  S.owner=CLOUD.currentUser||(CLOUD.isAdmin?'Admin':'');
  S.campaignId=effCampId;
  S.cloudAutoSync=true;
  const initMeta=normalizeEnemyMeta({
    isEnemy:canMakeEnemy,
    campaignIds:canMakeEnemy?[asEnemyCampId]:[],
    diceVisibleByCamp:{},
    archived:false,
    category:String(opts.category||'').trim(),
    stance:String(opts.stance||'').trim(),
    updatedAtMs:Date.now()
  },new Set(getCampaigns().map(c=>c.id)));
  S.enemyMeta=initMeta;
  if(S.owner) CLOUD.registry.claims[S.charId]=S.owner;
  if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
  CLOUD.registry.charCampaigns[S.charId]=effCampId;
  if(!CLOUD.registry.enemyMeta||typeof CLOUD.registry.enemyMeta!=='object') CLOUD.registry.enemyMeta={};
  CLOUD.registry.enemyMeta[S.charId]=clone(initMeta);
  CLOUD.newTemplateOpen=false; CLOUD.newTemplateName=''; CLOUD.newTemplateAncestry=''; CLOUD.newTemplateConcept=''; CLOUD.newTemplateCategory=''; CLOUD.newTemplateStance=''; CLOUD.newTemplateAsEnemyCampId='';
  resetCloudSyncState({clearMeta:true,status:'pending',lastSyncTs:''});
  UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null; hooks.exitLobbyNeutralDice?.();
  hooks.renderAll?.(false);
  await pushToCloud(false,{forceRegistry:true});
  publishLiveEnemyMeta(S.charId,initMeta,{name:S.profile.name});
}
export async function toggleEnemyActiveStatus(charId,defaultCampId=''){
  if(!canToggleEnemyStatus()){
    toast('🔒 Nur Spielleiter oder der Admin können Vorlagen als NPC aktivieren.');
    return false;
  }
  const cur=getEnemyMeta(charId);
  const nextIsEnemy=!cur.isEnemy;
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===charId);
  const nm=ch?.name||(S?.charId===charId?S.profile?.name:'')||'NPC';
  return await updateEnemyMetaCloud(charId,m=>{
    m.isEnemy=nextIsEnemy;
    if(!nextIsEnemy){
      m.diceVisibleByCamp={};
    }else if(!m.campaignIds.length){
      const pref=String(defaultCampId||'').trim();
      if(pref&&pref!=='default'&&canManageCampaign(pref)){
        m.campaignIds=[pref];
      }else{
        const mg=getGmManageableCampaigns();
        if(mg.length===1) m.campaignIds=[mg[0].id];
      }
    }
  },nextIsEnemy?`🎭 „${nm}“ als NPC aktiviert (Kampagnen über Checkboxen wählbar)`:`📋 „${nm}“ zurück in den Vorlagen-Status gesetzt`);
}
export async function toggleEnemyCampaignAssignment(charId,campId){
  const cid=String(campId||'').trim();
  if(!cid||cid==='default') return false;
  if(!canManageCampaign(cid)){
    toast('🔒 Nur Spielleiter dieser Kampagne oder der Admin können NPCs hier zuordnen.');
    return false;
  }
  const campName=getCampaigns().find(c=>c.id===cid)?.name||'Kampagne';
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===charId);
  const nm=ch?.name||(S?.charId===charId?S.profile?.name:'')||'NPC';
  let added=false;
  await updateEnemyMetaCloud(charId,m=>{
    const idx=m.campaignIds.indexOf(cid);
    if(idx>=0){
      m.campaignIds.splice(idx,1);
      if(m.diceVisibleByCamp) delete m.diceVisibleByCamp[cid];
      added=false;
    }else{
      m.campaignIds.push(cid);
      m.isEnemy=true;
      m.archived=false;
      added=true;
    }
  },added?`🎭 „${nm}“ zu „${campName}“ hinzugefügt (noch verborgen im Würfelassistenten)`:`🗺️ „${nm}“ aus „${campName}“ entfernt`);
  return true;
}
export async function toggleEnemyDiceVisibility(charId,campId){
  const cid=String(campId||'').trim();
  if(!cid||cid==='default') return false;
  if(!canManageCampaign(cid)){
    toast('🔒 Nur Spielleiter dieser Kampagne können die Sichtbarkeit im Würfelassistenten umschalten.');
    return false;
  }
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===charId);
  const nm=ch?.name||(S?.charId===charId?S.profile?.name:'')||'NPC';
  let nowVis=false;
  await updateEnemyMetaCloud(charId,m=>{
    if(!m.isEnemy) m.isEnemy=true;
    if(m.archived) m.archived=false;
    if(!m.campaignIds.includes(cid)) m.campaignIds.push(cid);
    if(!m.diceVisibleByCamp||typeof m.diceVisibleByCamp!=='object') m.diceVisibleByCamp={};
    nowVis=!Boolean(m.diceVisibleByCamp[cid]);
    if(nowVis) m.diceVisibleByCamp[cid]=true;
    else delete m.diceVisibleByCamp[cid];
  },nowVis?`👁️ „${nm}“ ist jetzt im Würfelassistenten auswählbar!`:`🙈 „${nm}“ im Würfelassistenten verborgen.`);
  return nowVis;
}
export async function hideAllEnemiesInCampaignDice(campId){
  const cid=String(campId||'').trim();
  if(!cid||cid==='default'||!canManageCampaign(cid)) return 0;
  const targets=(CLOUD.list||[]).filter(ch=>ch&&isEnemySheet(ch.id)&&getEnemyMeta(ch.id).diceVisibleByCamp?.[cid]);
  if(!targets.length){toast('ℹ️ In dieser Kampagne sind bereits alle NPCs verborgen.');return 0;}
  const nowMs=Date.now();
  const validCampIds=new Set(getCampaigns().map(c=>c.id));
  targets.forEach(ch=>{
    const next=clone(getEnemyMeta(ch.id));
    if(next.diceVisibleByCamp) delete next.diceVisibleByCamp[cid];
    next.updatedAtMs=nowMs;
    const norm=normalizeEnemyMeta(next,validCampIds);
    CLOUD.registry.enemyMeta[ch.id]=clone(norm);
    ch.enemyMeta=clone(norm);
    if(S?.charId===ch.id){S.enemyMeta=clone(norm);save(false);}
    publishLiveEnemyMeta(ch.id,norm,{name:ch.name||''});
  });
  saveRegistryLocal();
  if(UI.inLobby){hooks.renderHeader?.();hooks.renderMain?.();}
  if(D.open) hooks.renderDice?.();
  toast(`🙈 ${targets.length} ${targets.length===1?'NPC':'NPCs'} im Würfelassistenten verborgen.`);
  await syncCloudRegistry(true);
  return targets.length;
}
export async function toggleEnemyArchived(charId){
  if(!canManageEnemySheet(charId)){
    toast('🔒 Keine Berechtigung zum Wegsortieren/Wiederherstellen.');
    return false;
  }
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===charId);
  const nm=ch?.name||(S?.charId===charId?S.profile?.name:'')||'NPC';
  let nowArch=false;
  await updateEnemyMetaCloud(charId,m=>{
    nowArch=!Boolean(m.archived);
    m.archived=nowArch;
    if(nowArch) m.diceVisibleByCamp={};
  },nowArch?`📦 „${nm}“ wegsortiert (im Archiv & im Würfelassistenten verborgen)`:`↩️ „${nm}“ aus dem Archiv wiederhergestellt`);
  return nowArch;
}
export async function updateEnemyCategory(charId, newCategory='', newStance=undefined){
  if(!canManageEnemySheet(charId)){
    toast('Keine Berechtigung zum Ändern von Haltung/Kategorie.');
    return false;
  }
  const clean=String(newCategory||'').trim().slice(0,60);
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===charId);
  const nm=ch?.name||(S?.charId===charId?S.profile?.name:'')||'NSC';
  const hasStance=newStance!==undefined;
  const cleanStance=hasStance?(['ally','neutral','hostile'].includes(String(newStance||'').trim().toLowerCase())?String(newStance||'').trim().toLowerCase():''):'';
  const msgParts=[];
  if(clean) msgParts.push(`Kategorie: ${clean}`);
  if(hasStance){
    const lbl={ally:'Verbündet',neutral:'Neutral / Händler',hostile:'Gegner / Gefahr'}[cleanStance]||'Standard (NSC)';
    msgParts.push(`Haltung: ${lbl}`);
  }
  await updateEnemyMetaCloud(charId,m=>{
    m.category=clean;
    if(hasStance) m.stance=cleanStance;
  },msgParts.length?`„${nm}“ aktualisiert (${msgParts.join(' · ')})`:`Kategorie von „${nm}“ entfernt`);
  return true;
}
export function getEnemyFoldersForScope(scopeCampId='__templates__'){
  const sc=String(scopeCampId||'__templates__').trim()||'__templates__';
  const all=normalizeEnemyFolders(CLOUD.registry?.enemyFolders);
  return all.filter(f=>f.campId===sc).sort((a,b)=>a.name.localeCompare(b.name,'de'));
}
export async function createEnemyFolder(scopeCampId='__templates__', name=''){
  const sc=String(scopeCampId||'__templates__').trim()||'__templates__';
  const clean=String(name||'').trim().slice(0,60);
  if(!clean){ toast('Bitte einen Ordnernamen eingeben.'); return null; }
  const canDo=sc==='__templates__'?canToggleEnemyStatus():canManageCampaign(sc);
  if(!canDo){ toast('🔒 Nur Spielleitung oder Admin können NPC-Ordner verwalten.'); return null; }
  const list=normalizeEnemyFolders(CLOUD.registry?.enemyFolders);
  if(list.some(f=>f.campId===sc&&f.name.toLowerCase()===clean.toLowerCase())){
    toast(`⚠️ Ordner „${clean}“ existiert bereits.`);
    return null;
  }
  const nf={ id:'ef_'+uid(), name:clean, campId:sc, updatedAtMs:Date.now() };
  list.push(nf);
  CLOUD.registry.enemyFolders=list;
  saveRegistryLocal();
  toast(`📁 Ordner „${clean}“ erstellt.`);
  hooks.renderMain?.();
  await syncCloudRegistry(true);
  return nf;
}
export async function renameEnemyFolder(folderId, newName=''){
  const fid=String(folderId||'').trim();
  const clean=String(newName||'').trim().slice(0,60);
  if(!fid||!clean) return false;
  const list=normalizeEnemyFolders(CLOUD.registry?.enemyFolders);
  const f=list.find(x=>x.id===fid);
  if(!f) return false;
  const canDo=f.campId==='__templates__'?canToggleEnemyStatus():canManageCampaign(f.campId);
  if(!canDo){ toast('🔒 Keine Berechtigung zum Umbenennen dieses Ordners.'); return false; }
  f.name=clean;
  f.updatedAtMs=Date.now();
  CLOUD.registry.enemyFolders=list;
  saveRegistryLocal();
  toast(`✏️ Ordner umbenannt in „${clean}“.`);
  hooks.renderMain?.();
  await syncCloudRegistry(true);
  return true;
}
export async function deleteEnemyFolder(folderId){
  const fid=String(folderId||'').trim();
  if(!fid) return false;
  const list=normalizeEnemyFolders(CLOUD.registry?.enemyFolders);
  const f=list.find(x=>x.id===fid);
  if(!f) return false;
  const canDo=f.campId==='__templates__'?canToggleEnemyStatus():canManageCampaign(f.campId);
  if(!canDo){ toast('🔒 Keine Berechtigung zum Löschen dieses Ordners.'); return false; }
  CLOUD.registry.enemyFolders=list.filter(x=>x.id!==fid);
  const affectedIds=[];
  Object.entries(CLOUD.registry.enemyMeta||{}).forEach(([cid,em])=>{
    if(em&&em.folderByCamp&&em.folderByCamp[f.campId]===fid){
      delete em.folderByCamp[f.campId];
      em.updatedAtMs=Date.now();
      affectedIds.push(cid);
    }
  });
  (CLOUD.list||[]).forEach(ch=>{
    if(ch&&affectedIds.includes(ch.id)&&ch.enemyMeta?.folderByCamp){
      delete ch.enemyMeta.folderByCamp[f.campId];
    }
  });
  if(CLOUD.gmEnemyFolderByCamp&&CLOUD.gmEnemyFolderByCamp[f.campId]===fid){
    CLOUD.gmEnemyFolderByCamp[f.campId]='';
  }
  saveRegistryLocal();
  toast(`🗑️ Ordner „${f.name}“ gelöscht (NPCs wurden auf die Hauptebene verschoben).`);
  hooks.renderMain?.();
  await syncCloudRegistry(true);
  return true;
}
export async function moveEnemyToFolder(charId, scopeCampId='__templates__', folderId=''){
  const cid=String(charId||'').trim();
  const sc=String(scopeCampId||'__templates__').trim()||'__templates__';
  const fid=String(folderId||'').trim();
  if(!cid) return false;
  const canDo=sc==='__templates__'?canManageEnemySheet(cid):canManageCampaign(sc);
  if(!canDo){ toast('🔒 Keine Berechtigung zum Verschieben in Ordner.'); return false; }
  const folderObj=fid?getEnemyFoldersForScope(sc).find(f=>f.id===fid):null;
  const ch=(CLOUD.list||[]).find(x=>x&&x.id===cid);
  const nm=ch?.name||(S?.charId===cid?S.profile?.name:'')||'NPC';
  await updateEnemyMetaCloud(cid,m=>{
    if(!m.folderByCamp||typeof m.folderByCamp!=='object') m.folderByCamp={};
    if(folderObj) m.folderByCamp[sc]=folderObj.id;
    else delete m.folderByCamp[sc];
  },folderObj?`📁 „${nm}“ in Ordner „${folderObj.name}“ verschoben`:`🏠 „${nm}“ auf die Hauptebene verschoben`);
  return true;
}
export async function cloneEnemyToCampaign(srcCharId,campId=''){
  if(!CLOUD.currentUser&&!CLOUD.isAdmin){toast('🔒 Bitte zuerst anmelden.');return null;}
  const cid=String(campId||'').trim();
  const asEnemy=Boolean(cid&&cid!=='default'&&canManageCampaign(cid));
  if(isEnemySheet(srcCharId)&&!canViewEnemySheet(srcCharId)){toast('🔒 Keine Berechtigung zum Kopieren.');return null;}
  try{
    let srcData=null;
    if(UI.sheetLoaded&&S.charId===srcCharId&&!CLOUD.viewingRemote){srcData=clone(S);}
    else{
      const res=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(srcCharId)}`,{headers:getSheetAuthHeaders()});
      if(res.ok) srcData=await res.json();
    }
    if(!srcData||srcData.error){toast('⚠️ Vorlage konnte nicht geladen werden.');return null;}
    const baseName=String(srcData.profile?.name||'NPC').trim().replace(/\s+#\d+$/,'');
    const existingNames=new Set((CLOUD.list||[]).filter(c=>c&&isEnemySheet(c.id)).map(c=>String(c.name||'').trim().toLowerCase()));
    let nextName=asEnemy?`${baseName} #1`:`${baseName} (Kopie)`;
    if(asEnemy){
      let n=1;
      while(existingNames.has(`${baseName} #${n}`.toLowerCase())) n++;
      nextName=`${baseName} #${n}`;
    }
    const newId=uid(), newOwner=CLOUD.currentUser||srcData.owner||'';
    const effCampId=asEnemy?cid:'default';
    const newMeta=normalizeEnemyMeta({
      isEnemy:asEnemy,
      campaignIds:asEnemy?[cid]:[],
      diceVisibleByCamp:{},
      archived:false,
      category:srcData.enemyMeta?.category||'',
      stance:srcData.enemyMeta?.stance||'',
      updatedAtMs:Date.now()
    },new Set(getCampaigns().map(c=>c.id)));
    srcData.charId=newId;
    srcData.owner=newOwner;
    srcData.campaignId=effCampId;
    srcData.sheetType='enemy';
    srcData.enemyMeta=clone(newMeta);
    if(!srcData.profile) srcData.profile={};
    srcData.profile.name=nextName;
    if(!srcData._summary||typeof srcData._summary!=='object') srcData._summary={};
    srcData._summary.owner=newOwner;
    srcData._summary.campaignId=effCampId;
    srcData._summary.sheetType='enemy';
    srcData._summary.enemyMeta=clone(newMeta);
    srcData._summary.updatedAt=stamp();
    if(newOwner) CLOUD.registry.claims[newId]=newOwner;
    if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
    CLOUD.registry.charCampaigns[newId]=effCampId;
    if(!CLOUD.registry.enemyMeta||typeof CLOUD.registry.enemyMeta!=='object') CLOUD.registry.enemyMeta={};
    CLOUD.registry.enemyMeta[newId]=clone(newMeta);
    await syncCloudRegistry(true);
    await cloudFetch(getCloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(srcData)});
    publishLiveEnemyMeta(newId,newMeta,{name:nextName});
    await fetchLobbyList(true);
    toast(asEnemy?`⚡ NPC-Instanz „${nextName}“ erstellt (noch verborgen im Würfelassistenten)`:`📋 Vorlagen-Kopie „${nextName}“ erstellt!`);
    return newId;
  }catch(err){
    toast('⚠️ Erstellen der Kopie fehlgeschlagen.');
    return null;
  }
}
export function normalizeLibraryPack(raw,origin='repo'){
  if(!raw||typeof raw!=='object') return null;
  const sections=Array.isArray(raw.sections)?raw.sections:(Array.isArray(raw.powerSections)?raw.powerSections:[]);
  const powers=Array.isArray(raw.powers)?raw.powers:[];
  const augments=Array.isArray(raw.augments)?raw.augments:[];
  const name=String(raw.name||raw.title||'Unbenanntes Paket').trim()||'Unbenanntes Paket';
  const rawId=String(raw.id||'').trim();
  const id=rawId||('pack_'+simpleHash(`${origin}_${name}_${sections.length}_${powers.length}_${augments.length}`));
  return {
    schema:String(raw.schema||POWER_PACK_SCHEMA),
    id,
    name,
    category:String(raw.category||'Allgemein').trim()||'Allgemein',
    description:String(raw.description||''),
    isBasisPack:Boolean(raw.isBasisPack||id.toLowerCase()==='basisaktionen'),
    isGenericPack:Boolean(raw.isGenericPack||id.toLowerCase()==='generische_augmente'),
    updatedAt:String(raw.updatedAt||''),
    sections,
    powers,
    augments,
    _origin:origin==='cloud'?'cloud':'repo'
  };
}
export function stripLibraryPackMeta(pack){
  if(!pack||typeof pack!=='object') return pack;
  const copy=clone(pack);
  delete copy._origin;
  return copy;
}
export function extractLibraryPacks(data,origin='repo'){
  if(!data||typeof data!=='object') return [];
  let rawList=[];
  if(Array.isArray(data)){
    rawList=data;
  }else if(Array.isArray(data.packs)){
    rawList=data.packs;
  }else if(Array.isArray(data.library?.packs)){
    rawList=data.library.packs;
  }else if(origin==='repo'&&(data.schema===POWER_PACK_SCHEMA||Array.isArray(data.sections)||Array.isArray(data.powerSections)||Array.isArray(data.powers)||Array.isArray(data.augments))){
    rawList=[data];
  }
  return rawList.map(p=>normalizeLibraryPack(p,origin)).filter(Boolean);
}
export function savePowerLibraryCache(){
  try{
    safeStorageSet(PWLIB_CACHE_KEY,JSON.stringify({
      repoPacks:PWLIB.repoPacks||[],
      cloudPacks:PWLIB.cloudPacks||[],
      lastLoadedTs:PWLIB.lastLoadedTs||stamp()
    }));
  }catch(e){warnCatch('Kräfte-Cache',e);}
}
export function loadPowerLibraryCache(){
  try{
    const raw=localStorage.getItem(PWLIB_CACHE_KEY);
    if(!raw) return null;
    const parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object') return null;
    return {
      repoPacks:Array.isArray(parsed.repoPacks)?parsed.repoPacks.map(p=>normalizeLibraryPack(p,'repo')).filter(Boolean):[],
      cloudPacks:Array.isArray(parsed.cloudPacks)?parsed.cloudPacks.map(p=>normalizeLibraryPack(p,'cloud')).filter(Boolean):[],
      lastLoadedTs:String(parsed.lastLoadedTs||'')
    };
  }catch(e){return null;}
}
const normLibPackName=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
export function getAllLibraryPacks(){
  const merged=new Map();
  const repoKeyByName=new Map();
  let repoBasisKey='';
  let repoGenericKey='';
  let maxRepoMs=0;
  (PWLIB.repoPacks||[]).forEach(p=>{
    const norm=normalizeLibraryPack(p,'repo');
    if(!norm) return;
    merged.set(norm.id,norm);
    const ms=parsePatchnoteTsMs(norm.updatedAt,0);
    if(ms>maxRepoMs) maxRepoMs=ms;
    const nk=normLibPackName(norm.name);
    if(nk&&!repoKeyByName.has(nk)) repoKeyByName.set(nk,norm.id);
    if(norm.isBasisPack&&!repoBasisKey) repoBasisKey=norm.id;
    if(norm.isGenericPack&&!repoGenericKey) repoGenericKey=norm.id;
  });
  (PWLIB.cloudPacks||[]).forEach(p=>{
    const norm=normalizeLibraryPack(p,'cloud');
    if(!norm) return;
    const cloudMs=parsePatchnoteTsMs(norm.updatedAt,0);
    // Ignoriere veraltete einzelne aug_basis_* Cloud-Pakete sowie entfernte Legacy-Pakete (basics, expertise), sofern nicht neuer als das Repo
    if(/^aug_basis_/i.test(norm.id) && repoBasisKey) return;
    if(/^(?:basics|expertise)$/i.test(norm.id) && maxRepoMs>0 && cloudMs<=maxRepoMs) return;
    let targetKey=merged.has(norm.id)?norm.id:'';
    if(!targetKey&&norm.isBasisPack&&repoBasisKey) targetKey=repoBasisKey;
    if(!targetKey&&norm.isGenericPack&&repoGenericKey) targetKey=repoGenericKey;
    if(!targetKey){
      const nk=normLibPackName(norm.name);
      if(nk&&repoKeyByName.has(nk)) targetKey=repoKeyByName.get(nk);
    }
    if(targetKey){
      const existing=merged.get(targetKey);
      const repoMs=parsePatchnoteTsMs(existing?.updatedAt,0);
      const cloudMs=parsePatchnoteTsMs(norm.updatedAt,0);
      if(existing&&existing._origin==='repo'&&repoMs>0&&cloudMs<=repoMs) return;
      merged.set(targetKey,norm);
      return;
    }
    merged.set(norm.id,norm);
  });
  return [...merged.values()];
}
export function canPublishPowerLibrary(){
  return Boolean(CLOUD.isAdmin);
}
export async function fetchPowerLibrary(force=false){
  if(!CLOUD.currentUser) return getAllLibraryPacks();
  if(PWLIB.loaded&&!force) return getAllLibraryPacks();
  if(pwLibFetchPromise&&!force) return pwLibFetchPromise;
  const run=(async()=>{
    PWLIB.loading=true;
    PWLIB.error='';
    if(UI.modal==='powerLibrary') hooks.renderModal?.();
    try{
      const repoReq=fetch(`${REPO_LIBRARY_URL}?t=${Date.now()}`,{headers:{'Accept':'application/json'}}).then(async res=>{
        if(res.status===404) return [];
        if(!res.ok) throw new Error(`Repo HTTP ${res.status}`);
        const data=await res.json();
        return extractLibraryPacks(data,'repo');
      });
      const cloudReq=cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(LIBRARY_ID)}`,{headers:{'Accept':'application/json'}}).then(async res=>{
        if(res.status===404) return [];
        if(!res.ok) throw new Error(`Cloud HTTP ${res.status}`);
        const data=await res.json();
        if(data&&data.error&&/not\s*found|nicht\s*gefunden/i.test(String(data.error))) return [];
        return extractLibraryPacks(data,'cloud');
      });
      const [repoRes,cloudRes]=await Promise.allSettled([repoReq,cloudReq]);
      const repoOk=repoRes.status==='fulfilled';
      const cloudOk=cloudRes.status==='fulfilled';
      const cache=(!repoOk||!cloudOk)?loadPowerLibraryCache():null;
      if(repoOk){
        PWLIB.repoPacks=repoRes.value;
      }else if(cache&&cache.repoPacks.length&&!PWLIB.repoPacks.length){
        PWLIB.repoPacks=cache.repoPacks;
      }
      if(cloudOk){
        PWLIB.cloudPacks=cloudRes.value;
      }else if(cache&&cache.cloudPacks.length&&!PWLIB.cloudPacks.length){
        PWLIB.cloudPacks=cache.cloudPacks;
      }
      if(repoOk||cloudOk){
        PWLIB.loaded=true;
        PWLIB.lastLoadedTs=stamp();
        PWLIB.error='';
        savePowerLibraryCache();
      }else if(cache&&(cache.repoPacks.length||cache.cloudPacks.length)){
        PWLIB.repoPacks=cache.repoPacks;
        PWLIB.cloudPacks=cache.cloudPacks;
        PWLIB.loaded=true;
        PWLIB.lastLoadedTs=cache.lastLoadedTs||PWLIB.lastLoadedTs;
        PWLIB.error='Offline-Modus: Lokaler Bibliotheks-Cache wird angezeigt.';
      }else{
        PWLIB.loaded=false;
        PWLIB.error='Externe Kräfte-Bibliothek derzeit nicht erreichbar (weder Repo noch Cloud).';
      }
      return getAllLibraryPacks();
    }finally{
      PWLIB.loading=false;
      if(pwLibFetchPromise===run) pwLibFetchPromise=null;
      if(UI.modal==='powerLibrary') hooks.renderModal?.();
    }
  })();
  pwLibFetchPromise=run;
  return run;
}
export async function publishPackToCloudLibrary(pack){
  if(!canPublishPowerLibrary()){
    toast('🔒 Nur der Admin kann Pakete in der Server-Bibliothek bearbeiten oder veröffentlichen.');
    return false;
  }
  if(!pack||typeof pack!=='object'){
    toast('⚠️ Ungültiges Kräfte-Paket zum Veröffentlichen.');
    return false;
  }
  PWLIB.saving=true;
  PWLIB.error='';
  if(UI.modal==='powerLibrary') hooks.renderModal?.();
  try{
    let currentPacks=[];
    const getRes=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(LIBRARY_ID)}`,{headers:{'Accept':'application/json'}});
    if(getRes.ok){
      const rem=await getRes.json().catch(()=>null);
      if(rem&&!rem.error) currentPacks=extractLibraryPacks(rem,'cloud').map(stripLibraryPackMeta);
    }else if(getRes.status!==404){
      throw new Error(`HTTP ${getRes.status}`);
    }
    const rawCopy=clone(pack);
    rawCopy.id=String(rawCopy.id||'').trim()||uid();
    rawCopy.updatedAt=stamp();
    const normPack=normalizeLibraryPack(rawCopy,'cloud');
    const cleanPack=stripLibraryPackMeta(normPack);
    const idx=currentPacks.findIndex(p=>p&&p.id===cleanPack.id);
    const wasUpdate=idx>=0;
    if(wasUpdate) currentPacks[idx]=cleanPack;
    else currentPacks.push(cleanPack);
    const payload={
      charId:LIBRARY_ID,
      profile:{name:'__POWER_LIBRARY__'},
      packs:currentPacks,
      _summary:{updatedAt:stamp()}
    };
    const postRes=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    const postData=await postRes.json().catch(()=>({}));
    if(!postRes.ok||postData.error) throw new Error(postData.error||`HTTP ${postRes.status}`);
    PWLIB.cloudPacks=currentPacks.map(p=>normalizeLibraryPack(p,'cloud')).filter(Boolean);
    PWLIB.loaded=true;
    PWLIB.lastLoadedTs=stamp();
    PWLIB.error='';
    savePowerLibraryCache();
    toast(`☁️ Paket „${cleanPack.name}“ in der Server-Bibliothek ${wasUpdate?'aktualisiert':'veröffentlicht'}!`);
    return true;
  }catch(err){
    PWLIB.error=String(err?.message||'Veröffentlichung fehlgeschlagen.');
    toast(`⚠️ Veröffentlichung fehlgeschlagen: ${PWLIB.error}`);
    return false;
  }finally{
    PWLIB.saving=false;
    if(UI.modal==='powerLibrary') hooks.renderModal?.();
  }
}
export async function deletePackFromCloudLibrary(packId){
  if(!CLOUD.isAdmin){
    toast('🔒 Nur der Admin kann Pakete aus der Server-Bibliothek entfernen.');
    return false;
  }
  const pid=String(packId||'').trim();
  if(!pid) return false;
  PWLIB.saving=true;
  PWLIB.error='';
  if(UI.modal==='powerLibrary') hooks.renderModal?.();
  try{
    let currentPacks=[];
    const getRes=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(LIBRARY_ID)}`,{headers:{'Accept':'application/json'}});
    if(getRes.ok){
      const rem=await getRes.json().catch(()=>null);
      if(rem&&!rem.error) currentPacks=extractLibraryPacks(rem,'cloud').map(stripLibraryPackMeta);
    }else if(getRes.status!==404){
      throw new Error(`HTTP ${getRes.status}`);
    }
    const removed=currentPacks.find(p=>p&&p.id===pid);
    const nextPacks=currentPacks.filter(p=>p&&p.id!==pid);
    const payload={
      charId:LIBRARY_ID,
      profile:{name:'__POWER_LIBRARY__'},
      packs:nextPacks,
      _summary:{updatedAt:stamp()}
    };
    const postRes=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    const postData=await postRes.json().catch(()=>({}));
    if(!postRes.ok||postData.error) throw new Error(postData.error||`HTTP ${postRes.status}`);
    PWLIB.cloudPacks=nextPacks.map(p=>normalizeLibraryPack(p,'cloud')).filter(Boolean);
    if(PWLIB.selectedPackId===pid) PWLIB.selectedPackId='';
    if(PWLIB.openPacks) delete PWLIB.openPacks[pid];
    PWLIB.lastLoadedTs=stamp();
    PWLIB.error='';
    savePowerLibraryCache();
    toast(`🗑️ Paket „${removed?.name||pid}“ aus der Server-Bibliothek entfernt.`);
    return true;
  }catch(err){
    PWLIB.error=String(err?.message||'Entfernen fehlgeschlagen.');
    toast(`⚠️ Löschen fehlgeschlagen: ${PWLIB.error}`);
    return false;
  }finally{
    PWLIB.saving=false;
    if(UI.modal==='powerLibrary') hooks.renderModal?.();
  }
}
export function parsePatchnoteTsMs(tsStr, fallbackMs = 0){
  const s=String(tsStr||'').trim();
  if(s){
    const m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if(m){
      const day=parseInt(m[1],10), month=parseInt(m[2],10), year=parseInt(m[3],10);
      const hh=m[4]!==undefined?parseInt(m[4],10):0;
      const mm=m[5]!==undefined?parseInt(m[5],10):0;
      const ss=m[6]!==undefined?parseInt(m[6],10):0;
      const ms=new Date(year,month-1,day,hh,mm,ss).getTime();
      if(!Number.isNaN(ms)) return ms;
    }
    const parsed=Date.parse(s);
    if(!Number.isNaN(parsed)) return parsed;
  }
  return toInt(fallbackMs,0);
}
export function getSortedPatchnoteEntries(list=PATCHNOTES.entries, order=PATCHNOTES.sortOrder){
  const arr=Array.isArray(list)?list:[];
  const dir=order==='asc'?'asc':'desc';
  return arr.map((e,origIdx)=>({e,origIdx,ms:parsePatchnoteTsMs(e?.ts,e?.tsMs)})).sort((a,b)=>{
    const diff=dir==='asc'?(a.ms-b.ms):(b.ms-a.ms);
    return diff!==0?diff:(a.origIdx-b.origIdx);
  }).map(x=>x.e);
}
export function getNewestPatchnoteId(list=PATCHNOTES.entries){
  const desc=getSortedPatchnoteEntries(list,'desc');
  return desc.length&&desc[0]?.id?String(desc[0].id):'';
}
export function isPatchnoteCollapsed(e, newestId='', edId=null){
  if(!e||!e.id) return false;
  const map=(PATCHNOTES.collapsedIds&&typeof PATCHNOTES.collapsedIds==='object')?PATCHNOTES.collapsedIds:{};
  if(Object.prototype.hasOwnProperty.call(map,e.id)) return Boolean(map[e.id]);
  if(edId&&e.id===edId) return false;
  const topId=newestId||getNewestPatchnoteId();
  return e.id!==topId;
}
export function normalizePatchnoteEntry(raw){
  if(!raw||typeof raw!=='object') return null;
  const items=Array.isArray(raw.items)?raw.items.filter(it=>it&&typeof it==='object').map(it=>({
    id:String(it.id||'').trim()||uid(),
    heading:String(it.heading??''),
    text:String(it.text??'')
  })):[];
  const ts=String(raw.ts||raw.date||raw.createdAt||'').trim()||stamp();
  return {
    id:String(raw.id||'').trim()||uid(),
    title:String(raw.title??'').trim(),
    version:String(raw.version??'').trim(),
    ts,
    tsMs:parsePatchnoteTsMs(ts,toInt(raw.tsMs,0)),
    updatedAt:String(raw.updatedAt||ts).trim(),
    intro:String(raw.intro??''),
    items
  };
}
export function loadPatchnotesCache(){
  try{
    const raw=localStorage.getItem(PATCHNOTES_CACHE_KEY);
    if(!raw) return null;
    const parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object') return null;
    return {
      entries:Array.isArray(parsed.entries)?parsed.entries.map(normalizePatchnoteEntry).filter(Boolean):[],
      lastLoadedTs:String(parsed.lastLoadedTs||'')
    };
  }catch(e){return null;}
}
export function savePatchnotesCache(){
  try{
    safeStorageSet(PATCHNOTES_CACHE_KEY,JSON.stringify({
      entries:Array.isArray(PATCHNOTES.entries)?PATCHNOTES.entries:[],
      lastLoadedTs:PATCHNOTES.lastLoadedTs||stamp()
    }));
  }catch(e){warnCatch('Patchnotes-Cache',e);}
}
export async function fetchPatchnotes(force=false){
  if(!CLOUD.currentUser) return PATCHNOTES.entries;
  if((PATCHNOTES.loaded||PATCHNOTES.loading)&&!force) return PATCHNOTES.entries;
  PATCHNOTES.loading=true;
  PATCHNOTES.error='';
  if(UI.modal==='notifs'&&UI.notifsTab==='patchnotes') hooks.renderModal?.();
  try{
    const res=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(PATCHNOTES_ID)}`,{headers:{'Accept':'application/json'}});
    if(res.status===404){
      PATCHNOTES.entries=[];
      PATCHNOTES.loaded=true;
      PATCHNOTES.lastLoadedTs=stamp();
      PATCHNOTES.error='';
      savePatchnotesCache();
      return PATCHNOTES.entries;
    }
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const data=await res.json().catch(()=>null);
    if(data&&data.error&&/not\s*found|nicht\s*gefunden/i.test(String(data.error))){
      PATCHNOTES.entries=[];
      PATCHNOTES.loaded=true;
      PATCHNOTES.lastLoadedTs=stamp();
      PATCHNOTES.error='';
      savePatchnotesCache();
      return PATCHNOTES.entries;
    }
    const rawList=Array.isArray(data?.entries)?data.entries:(Array.isArray(data?.patchnotes?.entries)?data.patchnotes.entries:(Array.isArray(data)?data:[]));
    PATCHNOTES.entries=rawList.map(normalizePatchnoteEntry).filter(Boolean);
    PATCHNOTES.loaded=true;
    PATCHNOTES.lastLoadedTs=stamp();
    PATCHNOTES.error='';
    savePatchnotesCache();
    return PATCHNOTES.entries;
  }catch(err){
    const cache=loadPatchnotesCache();
    if(cache){
      PATCHNOTES.entries=cache.entries;
      PATCHNOTES.loaded=true;
      PATCHNOTES.lastLoadedTs=cache.lastLoadedTs||PATCHNOTES.lastLoadedTs;
      PATCHNOTES.error='Offline-Modus: Lokaler Patchnotes-Cache wird angezeigt.';
    }else{
      PATCHNOTES.loaded=false;
      PATCHNOTES.error='Patchnotes derzeit nicht vom Server erreichbar.';
    }
    return PATCHNOTES.entries;
  }finally{
    PATCHNOTES.loading=false;
    if(UI.modal==='notifs'&&UI.notifsTab==='patchnotes') hooks.renderModal?.();
    if(typeof updateNotifBadges==='function') updateNotifBadges();
  }
}
export async function savePatchnotesToServer(nextEntries,successMsg){
  if(!CLOUD.isAdmin){
    toast('🔒 Nur der Admin kann Patchnotes bearbeiten.');
    return false;
  }
  const cleaned=(Array.isArray(nextEntries)?nextEntries:[]).map(normalizePatchnoteEntry).filter(Boolean);
  PATCHNOTES.saving=true;
  PATCHNOTES.error='';
  if(UI.modal==='notifs'&&UI.notifsTab==='patchnotes') hooks.renderModal?.();
  try{
    const payload={
      charId:PATCHNOTES_ID,
      profile:{name:'__PATCHNOTES__'},
      entries:cleaned,
      _summary:{updatedAt:stamp()}
    };
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok||data.error) throw new Error(data.error||`HTTP ${res.status}`);
    PATCHNOTES.entries=cleaned;
    PATCHNOTES.loaded=true;
    PATCHNOTES.lastLoadedTs=stamp();
    PATCHNOTES.error='';
    savePatchnotesCache();
    toast(successMsg||'☁️ Patchnotes auf dem Server gespeichert!');
    return true;
  }catch(err){
    PATCHNOTES.entries=cleaned;
    PATCHNOTES.loaded=true;
    PATCHNOTES.lastLoadedTs=stamp();
    PATCHNOTES.error='Lokal im Cache gespeichert (Server nicht erreichbar).';
    savePatchnotesCache();
    toast('⚠️ Server nicht erreichbar – Patchnotes lokal im Browser-Cache gespeichert.');
    return true;
  }finally{
    PATCHNOTES.saving=false;
    if(UI.modal==='notifs'&&UI.notifsTab==='patchnotes') hooks.renderModal?.();
    if(typeof updateNotifBadges==='function') updateNotifBadges();
  }
}
export function normalizeFeedbackStore(raw){
  const src=(raw&&typeof raw==='object'&&raw.feedback&&typeof raw.feedback==='object')?raw.feedback:(raw&&typeof raw==='object'?raw:{});
  const rawFolders=Array.isArray(src.folders)?src.folders:[];
  const folders=[];
  const seenF=new Set();
  rawFolders.forEach(f=>{
    if(!f||typeof f!=='object') return;
    const id=String(f.id||'').trim()||uid();
    if(seenF.has(id)) return;
    seenF.add(id);
    folders.push({
      id,
      name:String(f.name||(id==='fb_inbox'?'📥 Posteingang':'Ordner')).trim()||(id==='fb_inbox'?'📥 Posteingang':'Ordner'),
      isSystem:id==='fb_inbox'?true:Boolean(f.isSystem)
    });
  });
  if(!folders.length){
    clone(DEF_FB_FOLDERS).forEach(f=>{seenF.add(f.id);folders.push(f);});
  }else if(!seenF.has('fb_inbox')){
    folders.unshift({ id:'fb_inbox', name:'📥 Posteingang', isSystem:true });
    seenF.add('fb_inbox');
  }else{
    const inb=folders.find(f=>f.id==='fb_inbox');
    if(inb) inb.isSystem=true;
  }
  const items=(Array.isArray(src.items)?src.items:[]).filter(it=>it&&typeof it==='object').map((it,idx)=>{
    const ts=String(it.ts||'').trim()||stamp();
    const tsMs=toInt(it.tsMs,0)||Date.now();
    const rawFolderId=String(it.folderId||'fb_inbox').trim()||'fb_inbox';
    const folderId=seenF.has(rawFolderId)?rawFolderId:'fb_inbox';
    const messages=(Array.isArray(it.messages)?it.messages:[]).filter(m=>m&&typeof m==='object').map(m=>{
      const mts=String(m.ts||'').trim()||stamp();
      const mtsMs=toInt(m.tsMs,0)||tsMs;
      return {
        id:String(m.id||'').trim()||uid(),
        author:String(m.author??'').trim()||(m.isAdmin?'Admin':'Gast'),
        isAdmin:Boolean(m.isAdmin),
        html:String(m.html??m.text??''),
        ts:mts,
        tsMs:mtsMs
      };
    });
    const calcAdminMs=messages.reduce((mx,m)=>m.isAdmin?Math.max(mx,toInt(m.tsMs,0)):mx,0);
    const lastAdminReplyMs=Math.max(toInt(it.lastAdminReplyMs,0),calcAdminMs);
    return {
      id:String(it.id||'').trim()||uid(),
      author:String(it.author??'').trim()||'Gast',
      title:String(it.title??'').trim(),
      html:String(it.html??it.text??''),
      ts,
      tsMs,
      folderId,
      order:typeof it.order==='number'&&!Number.isNaN(it.order)?it.order:toInt(it.order,idx),
      messages,
      lastAdminReplyMs
    };
  });
  const backlog=(Array.isArray(src.backlog)?src.backlog:[]).filter(b=>b&&typeof b==='object').map(b=>{
    const ts=String(b.ts||'').trim()||stamp();
    const tsMs=toInt(b.tsMs,0)||Date.now();
    return {
      id:String(b.id||'').trim()||uid(),
      author:String(b.author??'').trim()||'Gast',
      title:String(b.title??'').trim(),
      html:String(b.html??b.text??''),
      ts,
      tsMs,
      status:String(b.status||'done').trim()||'done',
      closedAt:String(b.closedAt||ts).trim()||ts
    };
  });
  return { folders, items, backlog };
}
export function loadFeedbackCache(){
  try{
    const raw=localStorage.getItem(FEEDBACK_CACHE_KEY);
    if(!raw) return null;
    const parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object') return null;
    const norm=normalizeFeedbackStore(parsed);
    return { ...norm, lastLoadedTs:String(parsed.lastLoadedTs||'') };
  }catch(e){return null;}
}
export function saveFeedbackCache(){
  try{
    safeStorageSet(FEEDBACK_CACHE_KEY,JSON.stringify({
      folders:Array.isArray(FEEDBACK.folders)?FEEDBACK.folders:clone(DEF_FB_FOLDERS),
      items:Array.isArray(FEEDBACK.items)?FEEDBACK.items:[],
      backlog:Array.isArray(FEEDBACK.backlog)?FEEDBACK.backlog:[],
      lastLoadedTs:FEEDBACK.lastLoadedTs||stamp()
    }));
  }catch(e){warnCatch('Feedback-Cache',e);}
}
export async function fetchFeedback(force=false){
  if(!CLOUD.currentUser) return FEEDBACK;
  if((FEEDBACK.loaded||FEEDBACK.loading)&&!force) return FEEDBACK;
  FEEDBACK.loading=true;
  FEEDBACK.error='';
  if (UI.modal==='feedback') hooks.renderModal?.();
  if (typeof hooks.renderFbAdminWin==='function' && FBW?.open) hooks.renderFbAdminWin?.();
  try{
    const res=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(FEEDBACK_ID)}`,{headers:{'Accept':'application/json'}});
    if(res.status===404){
      const empty=normalizeFeedbackStore({});
      FEEDBACK.folders=empty.folders;
      FEEDBACK.items=empty.items;
      FEEDBACK.backlog=empty.backlog;
      FEEDBACK.loaded=true;
      FEEDBACK.lastLoadedTs=stamp();
      FEEDBACK.error='';
      saveFeedbackCache();
      return FEEDBACK;
    }
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const data=await res.json().catch(()=>null);
    if(data&&data.error&&/not\s*found|nicht\s*gefunden/i.test(String(data.error))){
      const empty=normalizeFeedbackStore({});
      FEEDBACK.folders=empty.folders;
      FEEDBACK.items=empty.items;
      FEEDBACK.backlog=empty.backlog;
      FEEDBACK.loaded=true;
      FEEDBACK.lastLoadedTs=stamp();
      FEEDBACK.error='';
      saveFeedbackCache();
      return FEEDBACK;
    }
    const norm=normalizeFeedbackStore(data);
    FEEDBACK.folders=norm.folders;
    FEEDBACK.items=norm.items;
    FEEDBACK.backlog=norm.backlog;
    FEEDBACK.loaded=true;
    FEEDBACK.lastLoadedTs=stamp();
    FEEDBACK.error='';
    saveFeedbackCache();
    return FEEDBACK;
  }catch(err){
    const cache=loadFeedbackCache();
    if(cache){
      FEEDBACK.folders=cache.folders;
      FEEDBACK.items=cache.items;
      FEEDBACK.backlog=cache.backlog;
      FEEDBACK.loaded=true;
      FEEDBACK.lastLoadedTs=cache.lastLoadedTs||FEEDBACK.lastLoadedTs||stamp();
      FEEDBACK.error='Offline-Modus: Lokaler Feedback-Cache wird angezeigt.';
    }else{
      const fbNorm=normalizeFeedbackStore(FEEDBACK);
      FEEDBACK.folders=fbNorm.folders;
      FEEDBACK.items=fbNorm.items;
      FEEDBACK.backlog=fbNorm.backlog;
      FEEDBACK.loaded=false;
      FEEDBACK.error='Feedback derzeit nicht vom Server erreichbar.';
    }
    return FEEDBACK;
  }finally{
    FEEDBACK.loading=false;
    if (UI.modal==='feedback') hooks.renderModal?.();
    if (typeof hooks.renderFbAdminWin==='function' && FBW?.open) hooks.renderFbAdminWin?.();
    if (typeof updateNotifBadges==='function') updateNotifBadges();
  }
}
export async function saveFeedbackStore(mutatorFn, successMsg=''){
  if(typeof mutatorFn!=='function') return false;
  FEEDBACK.saving=true;
  FEEDBACK.error='';
  if (UI.modal==='feedback') hooks.renderModal?.();
  if (typeof hooks.renderFbAdminWin==='function' && FBW?.open) hooks.renderFbAdminWin?.();
  let store=normalizeFeedbackStore(FEEDBACK);
  try{
    const getRes=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(FEEDBACK_ID)}`,{headers:{'Accept':'application/json'}});
    if(getRes.ok){
      const rem=await getRes.json().catch(()=>null);
      if(rem&&!(rem.error&&/not\s*found|nicht\s*gefunden/i.test(String(rem.error)))){
        store=normalizeFeedbackStore(rem);
      }
    }
  }catch(e){warnCatch('Feedback laden',e);}
  const res=mutatorFn(store);
  if(res===false){
    FEEDBACK.saving=false;
    if (UI.modal==='feedback') hooks.renderModal?.();
    if (typeof hooks.renderFbAdminWin==='function' && FBW?.open) hooks.renderFbAdminWin?.();
    return false;
  }
  store=normalizeFeedbackStore(store);
  try{
    const payload={ charId: FEEDBACK_ID, profile:{ name:'__FEEDBACK__' }, feedback: store, _summary:{ updatedAt: stamp() } };
    const postRes=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    const postData=await postRes.json().catch(()=>({}));
    if(!postRes.ok||postData.error) throw new Error(postData.error||`HTTP ${postRes.status}`);
    FEEDBACK.folders=store.folders;
    FEEDBACK.items=store.items;
    FEEDBACK.backlog=store.backlog;
    FEEDBACK.loaded=true;
    FEEDBACK.lastLoadedTs=stamp();
    FEEDBACK.error='';
    saveFeedbackCache();
    if(successMsg) toast(successMsg);
    return true;
  }catch(err){
    FEEDBACK.folders=store.folders;
    FEEDBACK.items=store.items;
    FEEDBACK.backlog=store.backlog;
    FEEDBACK.loaded=true;
    FEEDBACK.lastLoadedTs=stamp();
    FEEDBACK.error='Lokal im Cache gespeichert (Server nicht erreichbar).';
    saveFeedbackCache();
    if(successMsg) toast(successMsg);
    else toast('⚠️ Server nicht erreichbar – Feedback lokal im Browser-Cache gespeichert.');
    return true;
  }finally{
    FEEDBACK.saving=false;
    if (UI.modal==='feedback') hooks.renderModal?.();
    if (typeof hooks.renderFbAdminWin==='function' && FBW?.open) hooks.renderFbAdminWin?.();
    if (typeof updateNotifBadges==='function') updateNotifBadges();
  }
}
export function normalizeCustomIconsMap(raw){
  const out={};
  if(!raw||typeof raw!=='object') return out;
  const validKeys=new Set(SYSTEM_ICON_DEFS.map(d=>d.key));
  Object.entries(raw).forEach(([k,v])=>{
    if(!validKeys.has(k)||typeof v!=='string') return;
    const val=v.trim();
    if(/^(?:data:image\/|https?:\/\/)/i.test(val)) out[k]=val;
  });
  return out;
}
export function loadCustomIconsCache(){
  try{
    const raw=localStorage.getItem(CUSTOM_ICONS_CACHE_KEY);
    if(!raw) return null;
    const parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object') return null;
    return {
      icons:normalizeCustomIconsMap(parsed.icons),
      lastLoadedTs:String(parsed.lastLoadedTs||'')
    };
  }catch(e){return null;}
}
export function saveCustomIconsCache(){
  try{
    safeStorageSet(CUSTOM_ICONS_CACHE_KEY,JSON.stringify({
      icons:normalizeCustomIconsMap(CUSTOM_ICONS.icons),
      lastLoadedTs:CUSTOM_ICONS.lastLoadedTs||stamp()
    }));
  }catch(e){warnCatch('Icon-Cache',e);}
}
export async function fetchCustomIcons(force=false){
  if(!CLOUD.currentUser) return CUSTOM_ICONS.icons;
  if((CUSTOM_ICONS.loaded||CUSTOM_ICONS.loading)&&!force) return CUSTOM_ICONS.icons;
  const prevJson=JSON.stringify(CUSTOM_ICONS.icons||{});
  CUSTOM_ICONS.loading=true;
  CUSTOM_ICONS.error='';
  if(UI.modal==='adminIcons') hooks.renderModal?.();
  try{
    const res=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(ICON_STORE_ID)}`,{headers:{'Accept':'application/json'}});
    if(res.status===404){
      CUSTOM_ICONS.icons={};
      CUSTOM_ICONS.loaded=true;
      CUSTOM_ICONS.lastLoadedTs=stamp();
      CUSTOM_ICONS.error='';
      saveCustomIconsCache();
      return CUSTOM_ICONS.icons;
    }
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const data=await res.json().catch(()=>null);
    if(data&&data.error&&/not\s*found|nicht\s*gefunden/i.test(String(data.error))){
      CUSTOM_ICONS.icons={};
      CUSTOM_ICONS.loaded=true;
      CUSTOM_ICONS.lastLoadedTs=stamp();
      CUSTOM_ICONS.error='';
      saveCustomIconsCache();
      return CUSTOM_ICONS.icons;
    }
    const rawIcons=(data&&typeof data.icons==='object'&&data.icons)?data.icons:{};
    CUSTOM_ICONS.icons=normalizeCustomIconsMap(rawIcons);
    CUSTOM_ICONS.loaded=true;
    CUSTOM_ICONS.lastLoadedTs=stamp();
    CUSTOM_ICONS.error='';
    saveCustomIconsCache();
    return CUSTOM_ICONS.icons;
  }catch(err){
    const cache=loadCustomIconsCache();
    if(cache){
      CUSTOM_ICONS.icons=cache.icons;
      CUSTOM_ICONS.loaded=true;
      CUSTOM_ICONS.lastLoadedTs=cache.lastLoadedTs||CUSTOM_ICONS.lastLoadedTs;
      CUSTOM_ICONS.error='Offline-Modus: Lokaler Icon-Cache wird angezeigt.';
    }else{
      CUSTOM_ICONS.loaded=false;
      CUSTOM_ICONS.error='Standard-Icons derzeit nicht vom Server erreichbar.';
    }
    return CUSTOM_ICONS.icons;
  }finally{
    CUSTOM_ICONS.loading=false;
    const changed=JSON.stringify(CUSTOM_ICONS.icons||{})!==prevJson;
    if(changed){
      hooks.renderHeader?.();
      if(!UI.inLobby && S.activeTab==='attributes') hooks.renderMain?.();
    }
    if(UI.modal==='adminIcons') hooks.renderModal?.();
  }
}
export async function saveCustomIconsToServer(nextIcons, successMsg = ''){
  if(!canManageIconsOrMarkers()) { toast('🔒 Nur Spielleiter und Admin können Standard-Icons ändern.'); return false; }
  const cleaned=normalizeCustomIconsMap(nextIcons);
  CUSTOM_ICONS.saving=true;
  CUSTOM_ICONS.error='';
  if(UI.modal==='adminIcons') hooks.renderModal?.();
  try{
    const payload={
      charId: ICON_STORE_ID,
      profile: { name: '__CUSTOM_ICONS__' },
      icons: cleaned,
      _summary: { updatedAt: stamp() }
    };
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok||data.error) throw new Error(data.error||`HTTP ${res.status}`);
    CUSTOM_ICONS.icons=cleaned;
    CUSTOM_ICONS.loaded=true;
    CUSTOM_ICONS.lastLoadedTs=stamp();
    CUSTOM_ICONS.error='';
    saveCustomIconsCache();
    const ev={type:'custom_icons_live',icons:cleaned,senderTabId:LIVE_TAB_ID,tsMs:Date.now()};
    sendLiveBroadcast(ev);
    emitLiveMap(ev);
    toast(successMsg||'☁️ Standard-Icons auf dem Server gespeichert!');
    return true;
  }catch(err){
    CUSTOM_ICONS.icons=cleaned;
    CUSTOM_ICONS.loaded=true;
    CUSTOM_ICONS.lastLoadedTs=stamp();
    CUSTOM_ICONS.error='Lokal im Cache gespeichert (Server nicht erreichbar).';
    saveCustomIconsCache();
    toast('⚠️ Server nicht erreichbar – Standard-Icons lokal im Browser-Cache gespeichert.');
    return true;
  }finally{
    CUSTOM_ICONS.saving=false;
    hooks.renderHeader?.();
    if(!UI.inLobby && S.activeTab==='attributes') hooks.renderMain?.();
    if(UI.modal==='adminIcons') hooks.renderModal?.();
  }
}
const _DEF_MARKER_IDS=new Set(DEFAULT_TOKEN_MARKERS.map(d=>d.id));
export function normalizeTokenMarkersList(raw){
  if(!Array.isArray(raw)) return [];
  const out=[], seen=new Set();
  for(const m of raw){
    if(!m||typeof m!=='object') continue;
    const id=String(m.id||'').trim().replace(/[^A-Za-z0-9_-]/g,'').slice(0,48);
    const url=String(m.url||'').trim();
    if(!id||seen.has(id)||!/^(?:data:image\/|https?:\/\/)/i.test(url)) continue;
    seen.add(id);
    const owner=String(m.owner||'').trim().slice(0,64);
    const scope=(m.scope==='global'||!owner)?'global':'gm';
    const isDefault=Boolean(m.isDefault||_DEF_MARKER_IDS.has(id));
    out.push({
      id,
      name:String(m.name||'').trim().slice(0,48),
      url,
      owner,
      scope,
      isDefault,
      overlayMode:id===SPECIAL_NEUTRALIZED_MARKER_ID?'full_x':'',
      createdAt:String(m.createdAt||'')
    });
    if(out.length>=120) break;
  }
  return out;
}
export function seedDefaultTokenMarkers(items, alreadySeeded=false){
  const list=normalizeTokenMarkersList(items);
  if(alreadySeeded) return list;
  const seen=new Set(list.map(m=>m.id));
  const missing=DEFAULT_TOKEN_MARKERS.filter(d=>!seen.has(d.id)).map(d=>({
    id:d.id,
    name:d.name,
    url:d.url,
    owner:'',
    scope:'global',
    isDefault:true,
    overlayMode:d.id===SPECIAL_NEUTRALIZED_MARKER_ID?'full_x':'',
    createdAt:''
  }));
  return [...list,...missing].slice(0,120);
}
export function loadTokenMarkersCache(){
  try{
    const raw=localStorage.getItem(TOKEN_MARKERS_CACHE_KEY);
    if(!raw) return null;
    const parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object') return null;
    const seeded=Boolean(parsed.defaultsSeeded);
    return {
      items:seedDefaultTokenMarkers(parsed.items,seeded),
      defaultsSeeded:seeded,
      lastLoadedTs:String(parsed.lastLoadedTs||'')
    };
  }catch(e){return null;}
}
export function saveTokenMarkersCache(){
  try{
    safeStorageSet(TOKEN_MARKERS_CACHE_KEY,JSON.stringify({
      items:normalizeTokenMarkersList(TOKEN_MARKERS.items),
      defaultsSeeded:Boolean(TOKEN_MARKERS.defaultsSeeded),
      lastLoadedTs:TOKEN_MARKERS.lastLoadedTs||stamp()
    }));
  }catch(e){warnCatch('Marker-Cache',e);}
}
export async function fetchTokenMarkers(force=false){
  if(!CLOUD.currentUser) return TOKEN_MARKERS.items;
  if((TOKEN_MARKERS.loaded||TOKEN_MARKERS.loading)&&!force) return TOKEN_MARKERS.items;
  const prevJson=JSON.stringify(TOKEN_MARKERS.items||[]);
  TOKEN_MARKERS.loading=true;
  TOKEN_MARKERS.error='';
  if(UI.modal==='tokenMarkers') hooks.renderModal?.();
  try{
    const res=await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(TOKEN_MARKERS_STORE_ID)}`,{headers:{'Accept':'application/json'}});
    if(res.status===404){
      TOKEN_MARKERS.items=seedDefaultTokenMarkers([],false);
      TOKEN_MARKERS.defaultsSeeded=false;
      TOKEN_MARKERS.loaded=true;
      TOKEN_MARKERS.lastLoadedTs=stamp();
      TOKEN_MARKERS.error='';
      saveTokenMarkersCache();
      return TOKEN_MARKERS.items;
    }
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const data=await res.json().catch(()=>null);
    if(data&&data.error&&/not\s*found|nicht\s*gefunden/i.test(String(data.error))){
      TOKEN_MARKERS.items=seedDefaultTokenMarkers([],false);
      TOKEN_MARKERS.defaultsSeeded=false;
      TOKEN_MARKERS.loaded=true;
      TOKEN_MARKERS.lastLoadedTs=stamp();
      TOKEN_MARKERS.error='';
      saveTokenMarkersCache();
      return TOKEN_MARKERS.items;
    }
    const rawList=Array.isArray(data?.items)?data.items:(Array.isArray(data?.markers)?data.markers:[]);
    const serverSeeded=Boolean(data?.defaultsSeeded);
    TOKEN_MARKERS.items=seedDefaultTokenMarkers(rawList,serverSeeded);
    TOKEN_MARKERS.defaultsSeeded=serverSeeded;
    TOKEN_MARKERS.loaded=true;
    TOKEN_MARKERS.lastLoadedTs=stamp();
    TOKEN_MARKERS.error='';
    saveTokenMarkersCache();
    return TOKEN_MARKERS.items;
  }catch(err){
    const cache=loadTokenMarkersCache();
    if(cache){
      TOKEN_MARKERS.items=cache.items;
      TOKEN_MARKERS.defaultsSeeded=cache.defaultsSeeded;
      TOKEN_MARKERS.loaded=true;
      TOKEN_MARKERS.lastLoadedTs=cache.lastLoadedTs||TOKEN_MARKERS.lastLoadedTs;
      TOKEN_MARKERS.error='Offline-Modus: Lokaler Markierungs-Cache wird angezeigt.';
    }else{
      TOKEN_MARKERS.items=seedDefaultTokenMarkers(TOKEN_MARKERS.items,false);
      TOKEN_MARKERS.loaded=false;
      TOKEN_MARKERS.error='Karten-Markierungen derzeit nicht vom Server erreichbar.';
    }
    return TOKEN_MARKERS.items;
  }finally{
    TOKEN_MARKERS.loading=false;
    const changed=JSON.stringify(TOKEN_MARKERS.items||[])!==prevJson;
    if(changed){
      emitLiveMap({type:'token_markers_live',items:TOKEN_MARKERS.items,senderTabId:LIVE_TAB_ID,tsMs:Date.now()});
    }
    if(UI.modal==='tokenMarkers'||UI.modal==='settings'||UI.modal==='adminPanel') hooks.renderModal?.();
  }
}
export async function saveTokenMarkersToServer(nextItems, successMsg = ''){
  if(!canManageIconsOrMarkers()) { toast('🔒 Nur Spielleiter und Admin können Karten-Markierungen verwalten.'); return false; }
  const cleaned=normalizeTokenMarkersList(nextItems);
  TOKEN_MARKERS.saving=true;
  TOKEN_MARKERS.error='';
  if(UI.modal==='tokenMarkers') hooks.renderModal?.();
  try{
    const payload={
      charId: TOKEN_MARKERS_STORE_ID,
      profile: { name: '__TOKEN_MARKERS__' },
      defaultsSeeded: true,
      items: cleaned,
      _summary: { updatedAt: stamp() }
    };
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok||data.error) throw new Error(data.error||`HTTP ${res.status}`);
    TOKEN_MARKERS.items=cleaned;
    TOKEN_MARKERS.defaultsSeeded=true;
    TOKEN_MARKERS.loaded=true;
    TOKEN_MARKERS.lastLoadedTs=stamp();
    TOKEN_MARKERS.error='';
    saveTokenMarkersCache();
    const ev={type:'token_markers_live',items:cleaned,senderTabId:LIVE_TAB_ID,tsMs:Date.now()};
    sendLiveBroadcast(ev);
    emitLiveMap(ev);
    if(successMsg) toast(successMsg);
    return true;
  }catch(err){
    TOKEN_MARKERS.items=cleaned;
    TOKEN_MARKERS.defaultsSeeded=true;
    TOKEN_MARKERS.loaded=true;
    TOKEN_MARKERS.lastLoadedTs=stamp();
    TOKEN_MARKERS.error='Lokal im Cache gespeichert (Server nicht erreichbar).';
    saveTokenMarkersCache();
    toast('⚠️ Server nicht erreichbar – Markierungen lokal im Browser-Cache gespeichert.');
    return true;
  }finally{
    TOKEN_MARKERS.saving=false;
    if(UI.modal==='tokenMarkers'||UI.modal==='settings'||UI.modal==='adminPanel') hooks.renderModal?.();
  }
}
export function getNotifSeenKey(user=CLOUD.currentUser){
  const effUser = String(user || (CLOUD.isAdmin ? '__admin__' : '')).trim().toLowerCase();
  return `scherbensturm_notif_seen_${effUser}`;
}
export function loadNotifSeen(user=CLOUD.currentUser){
  const def={patchnotes:{},replies:{},adminFb:{}};
  const effUser = String(user || (CLOUD.isAdmin ? '__admin__' : '')).trim().toLowerCase();
  if(!effUser) return def;
  try{
    const raw=localStorage.getItem(getNotifSeenKey(effUser));
    if(!raw) return def;
    const parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object') return def;
    return {
      patchnotes:(parsed.patchnotes&&typeof parsed.patchnotes==='object')?{...parsed.patchnotes}:{},
      replies:(parsed.replies&&typeof parsed.replies==='object')?{...parsed.replies}:{},
      adminFb:(parsed.adminFb&&typeof parsed.adminFb==='object')?{...parsed.adminFb}:{}
    };
  }catch(e){return def;}
}
export function saveNotifSeen(obj,user=CLOUD.currentUser){
  const effUser = String(user || (CLOUD.isAdmin ? '__admin__' : '')).trim().toLowerCase();
  if(!effUser) return;
  try{
    const safe={
      patchnotes:(obj?.patchnotes&&typeof obj.patchnotes==='object')?obj.patchnotes:{},
      replies:(obj?.replies&&typeof obj.replies==='object')?obj.replies:{},
      adminFb:(obj?.adminFb&&typeof obj.adminFb==='object')?obj.adminFb:{}
    };
    safeStorageSet(getNotifSeenKey(effUser),JSON.stringify(safe));
  }catch(e){console.warn('Gelesene Hinweise speichern fehlgeschlagen:', e);}
}
export function getPatchnoteNotifKey(entry){
  return String(entry?.id??'');
}
export function getUserNotifications(user=CLOUD.currentUser){
  if(!Boolean(user || CLOUD.isAdmin)) return {unread:[],read:[],unreadCount:0};
  const seen=loadNotifSeen(user);
  const uLow=String(user||'').trim().toLowerCase();
  const all=[];
  if(user){
    (Array.isArray(PATCHNOTES.entries)?PATCHNOTES.entries:[]).forEach(pn=>{
      if(!pn||!pn.id) return;
      const key=getPatchnoteNotifKey(pn);
      const isUnread=!seen.patchnotes[key];
      all.push({
        kind:'patchnote',
        key,
        id:pn.id,
        version:String(pn.version||'').trim(),
        title:pn.title||pn.version||'Neue Patchnotes',
        preview:pn.items?.[0]?.heading||pn.intro||'Änderungen ansehen',
        ts:pn.ts||'',
        tsMs:parsePatchnoteTsMs(pn.ts,toInt(pn.tsMs,0)),
        unread:isUnread
      });
    });
    (Array.isArray(FEEDBACK.items)?FEEDBACK.items:[]).forEach(it=>{
      if(!it||String(it.author||'').trim().toLowerCase()!==uLow) return;
      (Array.isArray(it.messages)?it.messages:[]).forEach(m=>{
        if(!m||m.isAdmin!==true||!m.id) return;
        const key=String(m.id);
        const isUnread=!seen.replies[key];
        all.push({
          kind:'fb_reply',
          key,
          feedbackId:it.id,
          msgId:m.id,
          title:`Antwort auf „${it.title||'Dein Feedback'}“`,
          preview:stripHtml(m.html||'').trim().slice(0,110),
          ts:m.ts||'',
          tsMs:toInt(m.tsMs,0),
          unread:isUnread
        });
      });
    });
  }
  if(CLOUD.isAdmin === true){
    (Array.isArray(FEEDBACK.items)?FEEDBACK.items:[]).forEach(it=>{
      if(!it||!it.id) return;
      const itemKey = 'item_' + it.id;
      const hasAdminReplied = (it.messages||[]).some(m=>m&&m.isAdmin);
      const isUnread = hasAdminReplied ? false : !seen.adminFb[itemKey];
      all.push({
        kind:'fb_admin',
        subKind:'new',
        key:itemKey,
        feedbackId:it.id,
        folderId:it.folderId||'fb_inbox',
        title:'Neues Feedback von ' + (it.author||'Spieler') + ': „' + (it.title||'Ohne Betreff') + '“',
        preview:stripHtml(it.html||'').trim().slice(0,110),
        ts:it.ts||'',
        tsMs:toInt(it.tsMs,0),
        unread:isUnread
      });
      (Array.isArray(it.messages)?it.messages:[]).forEach(m=>{
        if(!m||m.isAdmin||!m.id) return;
        const msgKey = 'umsg_' + m.id;
        const isUnread = !seen.adminFb[msgKey];
        all.push({
          kind:'fb_admin',
          subKind:'reply',
          key:msgKey,
          feedbackId:it.id,
          folderId:it.folderId||'fb_inbox',
          title:'Antwort von ' + (m.author||it.author||'Spieler') + ' zu „' + (it.title||'Feedback') + '“',
          preview:stripHtml(m.html||'').trim().slice(0,110),
          ts:m.ts||'',
          tsMs:toInt(m.tsMs,0),
          unread:isUnread
        });
      });
    });
  }
  const unread=all.filter(n=>n.unread);
  const read=all.filter(n=>!n.unread);
  return {unread,read,unreadCount:unread.length};
}
export function markNotifRead(kind,key,user=CLOUD.currentUser){
  if(!(user||CLOUD.isAdmin)||!key) return;
  const seen=loadNotifSeen(user);
  if(kind==='patchnote') seen.patchnotes[String(key)]=1;
  else if(kind==='fb_admin') seen.adminFb[String(key)]=1;
  else seen.replies[String(key)]=1;
  saveNotifSeen(seen,user);
  updateNotifBadges();
}
export function markAllNotifsRead(user=CLOUD.currentUser){
  if(!(user||CLOUD.isAdmin)) return;
  const seen=loadNotifSeen(user);
  if(user){
    (Array.isArray(PATCHNOTES.entries)?PATCHNOTES.entries:[]).forEach(pn=>{
      if(pn&&pn.id) seen.patchnotes[getPatchnoteNotifKey(pn)]=1;
    });
    const uLow=String(user).trim().toLowerCase();
    (Array.isArray(FEEDBACK.items)?FEEDBACK.items:[]).forEach(it=>{
      if(!it||String(it.author||'').trim().toLowerCase()!==uLow) return;
      (Array.isArray(it.messages)?it.messages:[]).forEach(m=>{
        if(m&&m.isAdmin===true&&m.id) seen.replies[String(m.id)]=1;
      });
    });
  }
  if(CLOUD.isAdmin){
    (Array.isArray(FEEDBACK.items)?FEEDBACK.items:[]).forEach(it=>{
      if(!it||!it.id) return;
      seen.adminFb[`item_${it.id}`]=1;
      (Array.isArray(it.messages)?it.messages:[]).forEach(m=>{
        if(m&&!m.isAdmin&&m.id) seen.adminFb[`umsg_${m.id}`]=1;
      });
    });
  }
  saveNotifSeen(seen,user);
  updateNotifBadges();
}
export function updateHdrMenuDots(){
  const notifCnt=(CLOUD.currentUser||CLOUD.isAdmin)?getUserNotifications().unreadCount:0;
  const syncState=(!CLOUD.viewingRemote&&!UI.inLobby)?getCloudSyncBadgeInfo().state:'saved';
  const hasSyncAlert=syncState==='error'||syncState==='offline';
  document.querySelectorAll('[data-hdr-menu-dot]').forEach(dot=>{
    const kind=dot.dataset.hdrMenuDot||'';
    const iniAct=dot.dataset.iniAct==='1';
    if(kind==='lobby'){
      const isAdm=Boolean(CLOUD.isAdmin);
      const cls=notifCnt>0?'bg-rose-500 ring-2 ring-slate-950/80':((isAdm||iniAct)?'bg-amber-400':'hidden');
      dot.className=`${isAdm?'':'md:hidden '}absolute top-1 right-1 w-2 h-2 rounded-full ${cls}`;
    }else{
      const cls=(notifCnt>0||hasSyncAlert)?'bg-rose-500 ring-2 ring-slate-950/80':(iniAct?'bg-amber-400':'hidden');
      dot.className=`md:hidden absolute top-1 right-1 w-2 h-2 rounded-full ${cls}`;
    }
  });
}
export function updateNotifBadges(){
  const cnt=(CLOUD.currentUser||CLOUD.isAdmin)?getUserNotifications().unreadCount:0;
  document.querySelectorAll('[data-notif-cnt]').forEach(el=>{
    el.textContent=String(cnt);
    el.classList.toggle('inline-flex',cnt>0);
    el.classList.toggle('hidden',cnt<=0);
  });
  document.querySelectorAll('[data-action="open-notifs"]').forEach(btn=>{
    btn.classList.toggle('border-amber-400/70',cnt>0);
    btn.classList.toggle('bg-amber-500/15',cnt>0);
    btn.classList.toggle('text-amber-200',cnt>0);
    btn.classList.toggle('bdr-acc',cnt<=0);
    btn.classList.toggle('bg-acc-soft',cnt<=0);
  });
  updateHdrMenuDots();
}
export function renderNotifBellBtnHtml(compact=false){
  if(!(CLOUD.currentUser||CLOUD.isAdmin)) return '';
  const cnt=getUserNotifications().unreadCount;
  const szCls=compact?'w-8 h-8 sm:w-9 sm:h-9 p-0 text-sm font-extrabold shrink-0':'h-9 px-2.5 text-xs font-extrabold shrink-0';
  const badgeCls=compact
    ?`${cnt>0?'inline-flex':'hidden'} absolute -top-1 -right-1 items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-black tabular leading-none shadow`
    :`${cnt>0?'inline-flex':'hidden'} items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black tabular leading-none`;
  const ariaLbl=`Benachrichtigungen öffnen${cnt>0?` (${cnt} ungelesen)`:''}`;
  return `<a href="?lobby=1&amp;modal=notifs" data-action="open-notifs" aria-label="${esc(ariaLbl)}" data-tip="Benachrichtigungen (Patchnotes &amp; Feedback) – Mittelklick / Rechtsklick = neuer Tab" class="btn relative ${szCls} ${cnt>0?'border-amber-400/70 bg-amber-500/15 text-amber-200':'bdr-acc bg-acc-soft'}">🔔<span data-notif-cnt="1" class="${badgeCls}">${cnt}</span></a>`;
}
export function renderNotifsModalHtml(){
  if(!(CLOUD.currentUser||CLOUD.isAdmin)){
    return `<div class="subcard p-6 border-2 border-amber-500/40 bg-amber-500/10 text-center space-y-2">
      <div class="text-2xl">🔒</div>
      <div class="text-sm font-black text-amber-300">🔒 Nur für eingeloggte Benutzer – Bitte melde dich zuerst in der Lobby mit deinem Benutzernamen an, um deine Benachrichtigungen zu sehen.</div>
    </div>`;
  }
  const N = getUserNotifications();
  const renderItemCard = (it, isRead=false) => {
    const isPn = it.kind === 'patchnote';
    const isFbAdmin = it.kind === 'fb_admin';
    const icon = isPn ? '📋' : isFbAdmin ? '📥' : '💬';
    const badgeTxt = isPn ? 'Neue Patchnote' : isFbAdmin ? (it.subKind==='reply' ? 'Spieler-Antwort' : 'Neues Feedback') : 'Admin-Antwort';
    const badgeCls = isPn
      ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
      : isFbAdmin
        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
        : 'bg-amber-500/20 text-amber-300 border-amber-400/50';
    const cardCls = isRead
      ? 'subcard p-2.5 opacity-70 hover:opacity-100 border bdr-line transition-opacity'
      : 'subcard p-3 border-2 bdr-acc bg-acc-soft/20 hover:bg-acc-soft/35 transition-colors';
    const pnVer = isPn ? String(it.version || '').trim() : '';
    const rawTitle = String(it.title || '').trim();
    const dispTitle = (isPn && pnVer && rawTitle.toLowerCase() === pnVer.toLowerCase()) ? 'Neue Patchnotes' : rawTitle;
    return `<button type="button" data-action="notif-open-item" data-nkind="${it.kind}" data-nkey="${esc(it.key)}" data-nid="${esc(it.id||it.feedbackId||'')}" class="${cardCls} w-full text-left flex items-start gap-2.5 cursor-pointer">
      <span class="text-lg leading-none shrink-0 mt-0.5">${icon}</span>
      <div class="min-w-0 flex-1 space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${badgeCls}">${badgeTxt}</span>
            ${(isPn && it.version)?`<span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-acc-soft border bdr-acc text-acc tabular">${esc(it.version)}</span>`:''}
          </div>
          ${it.ts?`<span class="text-[10px] t-mut tabular">🕒 ${esc(it.ts)}</span>`:''}
        </div>
        <div class="font-black text-xs sm:text-sm text-acc break-words">${esc(dispTitle)}</div>
        ${it.preview?`<div class="text-xs t-mut break-words">${esc(stripHtml(it.preview))}</div>`:''}
      </div>
    </button>`;
  };
  const unreadHtml = N.unread.length
    ? `<div class="space-y-2">${N.unread.map(it=>renderItemCard(it,false)).join('')}</div>`
    : `<div class="subcard border-dashed p-5 text-center text-xs t-mut">Alles gelesen – keine neuen Benachrichtigungen.</div>`;
  const recentRead = N.read.slice(0, 8);
  const readHtml = recentRead.length
    ? `<div class="space-y-2 pt-2 border-t bdr-line">
        <div class="text-xs font-extrabold t-mut uppercase tracking-wider">Zuletzt gelesen (${recentRead.length})</div>
        <div class="space-y-1.5">${recentRead.map(it=>renderItemCard(it,true)).join('')}</div>
      </div>`
    : '';
  return `<div class="space-y-4">
    <div class="subcard p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2 bg-black/20">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-xs sm:text-sm font-black text-acc">🔔 Benachrichtigungen</span>
        <span class="pill cursor-default text-[11px] py-0.5 px-2.5 tabular ${N.unreadCount>0?'border-amber-400/70 bg-amber-500/15 text-amber-200':'opacity-75'}">${N.unreadCount} ungelesen</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="notif-refresh" class="btn py-1 px-2.5 text-xs font-bold">🔄 Prüfen</button>
        ${N.unreadCount>0?`<button type="button" data-action="notif-mark-all" class="btn btn-ok py-1 px-2.5 text-xs font-extrabold">✓ Alle als gelesen markieren</button>`:''}
      </div>
    </div>
    <div class="space-y-2">
      <div class="text-xs font-extrabold text-acc uppercase tracking-wider">Ungelesen (${N.unread.length})</div>
      ${unreadHtml}
    </div>
    ${readHtml}
  </div>`;
}
export function refreshUserNotificationsBg(force=false){
  if(!(CLOUD.currentUser||CLOUD.isAdmin)){
    updateNotifBadges();
    return Promise.resolve();
  }
  return Promise.allSettled([fetchPatchnotes(force),fetchFeedback(force)]).then(()=>updateNotifBadges());
}
const LEGACY_REMOVED_BASIS_IDS=new Set(['umwf1683vltu4','umwf17kmxnmuu','umwf1czaxv9g8']);
const LEGACY_REMOVED_BASIS_NAMES=new Set(['bewegen','inspiration','abschütteln']);
export async function fetchAndSyncBasisPowers(mode='skipExisting',opts={}){
  const silent=Boolean(opts&&opts.silent);
  const targetCharId=S.charId;
  try{
    const packs=await fetchPowerLibrary(!silent);
    const isBasis=p=>Boolean(p&&(p.isBasisPack===true||String(p.id||'').trim().toLowerCase()==='basisaktionen'));
    const basisPack=packs.find(isBasis)||null;
    if(!basisPack){
      if(!silent) toast('ℹ️ Auf dem Server wurde noch kein Basisaktionen-Paket gefunden.');
      return null;
    }
    if(silent&&(CLOUD.viewingRemote||S.charId!==targetCharId)) return null;
    const rawTargetSecId=String(opts&&opts.targetSectionId||'').trim();
    const targetSectionId=(rawTargetSecId&&Array.isArray(S.powerSections)&&S.powerSections.some(s=>s&&s.id===rawTargetSecId))?rawTargetSecId:'';
    const basisPowersOnly={...basisPack, augments:[]};
    const res=importPowerPackIntoSheet(basisPowersOnly,{dedupeMode:mode,targetSectionId,flattenIntoTargetSection:Boolean(targetSectionId),silent});
    let removedObsolete=0, keptObsolete=0;
    if(mode==='updateExisting'&&Array.isArray(S.powers)){
      const activeTids=new Set();
      const activeNames=new Set();
      (basisPack.powers||[]).forEach(p=>{
        if(!p) return;
        const tid=String(p.templateId||p.id||'').trim();
        if(tid) activeTids.add(tid);
        const nm=normLibPackName(p.name);
        if(nm) activeNames.add(nm);
      });
      const basisSecIds=new Set((S.powerSections||[]).filter(sec=>{
        const sn=normLibPackName(sec?.name);
        return sn==='basisaktionen (immer verfügbar)'||sn==='basisaktionen';
      }).map(sec=>sec.id));
      const keptPowers=[];
      S.powers.forEach(pw=>{
        if(!pw){return;}
        const tid=String(pw.templateId||'').trim();
        const pid=String(pw.id||'').trim();
        const nm=normLibPackName(pw.name);
        const isRemovedById=(tid&&LEGACY_REMOVED_BASIS_IDS.has(tid)&&!activeTids.has(tid))||(pid&&LEGACY_REMOVED_BASIS_IDS.has(pid)&&!activeTids.has(pid));
        const looksLikeBasis=pw.tier==='basisaktion'||basisSecIds.has(pw.sectionId)||(pw.tier==='marginal'&&pw.manualCost&&toInt(pw.sp,0)===0&&toInt(pw.msp,0)===0);
        const isRemovedByName=looksLikeBasis&&LEGACY_REMOVED_BASIS_NAMES.has(nm)&&!activeNames.has(nm);
        if(isRemovedById||isRemovedByName){
          const hasLinkedAugs=(S.augments||[]).some(a=>a&&a.parentPowerId===pw.id);
          if(hasLinkedAugs){
            keptObsolete++;
            keptPowers.push(pw);
          }else{
            removedObsolete++;
          }
          return;
        }
        keptPowers.push(pw);
      });
      if(removedObsolete>0){
        S.powers=keptPowers;
        invalidateModsCache();
        hooks.renderMain?.();
        save();
      }
    }
    res.removedObsolete=removedObsolete;
    res.keptObsolete=keptObsolete;
    const parts=[];
    if(res.addedPw) parts.push(`${res.addedPw} ergänzt`);
    if(res.updatedPw) parts.push(`${res.updatedPw} aktualisiert`);
    if(res.addedAug) parts.push(`+${res.addedAug} ${res.addedAug===1?'Augment':'Augmente'}`);
    if(removedObsolete) parts.push(`${removedObsolete} veraltete entfernt`);
    if(keptObsolete) parts.push(`${keptObsolete} mit Augmenten behalten`);
    if(parts.length){
      toast(`✅ Basisaktionen synchronisiert: ${parts.join(', ')}${res.skipped?` (${res.skipped} unverändert)`:''}.`);
    }else if(!silent){
      if(res.skipped) toast(`✅ Alle ${res.skipped} Basisaktionen sind bereits aktuell.`);
      else toast('ℹ️ Das Basisaktionen-Paket enthielt keine neuen Einträge.');
    }
    return res;
  }catch(e){
    if(!silent) toast('⚠️ Basisaktionen konnten nicht vom Server geladen werden.');
    return null;
  }
}

export async function downloadAdminCloudBackup(){
  if(!CLOUD.isAdmin){
    return { ok:false, error:'Nur Admins können ein vollständiges Cloud-Backup erstellen.' };
  }
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({ action:'exportBackup' })
    });
    const data=await res.json().catch(()=>null);
    if(!res.ok||!data?.ok||!data?.backup){
      return { ok:false, error:data?.error||`Backup fehlgeschlagen (HTTP ${res.status}).` };
    }
    const now=new Date();
    const pad=n=>String(n).padStart(2,'0');
    const filename=`scherbensturm-backup-${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}.json`;
    if(typeof Blob!=='undefined'&&typeof document!=='undefined'&&typeof URL!=='undefined'){
      const blob=new Blob([JSON.stringify(data.backup,null,2)],{ type:'application/json;charset=utf-8' });
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;
      a.download=filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(()=>{ try{ URL.revokeObjectURL(url); }catch(e){} },1500);
    }
    return { ok:true, filename, counts:data.backup.counts||{} };
  }catch(e){
    return { ok:false, error:'Backup konnte nicht heruntergeladen werden.' };
  }
}

export async function scanOrphanedCampaignsCloud(){
  if(!CLOUD.isAdmin){
    return { ok:false, error:'Nur Admins können fehlende Kampagnen scannen.' };
  }
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({ action:'scanOrphanedCampaigns' })
    });
    const data=await res.json().catch(()=>null);
    if(!res.ok||!data?.ok){
      return { ok:false, error:data?.error||`Scan fehlgeschlagen (HTTP ${res.status}).` };
    }
    return {
      ok:true,
      orphans:Array.isArray(data.orphans)?data.orphans:[],
      mismatchedCharCount:toInt(data.mismatchedCharCount,0),
      mismatchedEnemyCount:toInt(data.mismatchedEnemyCount,0),
      emptyGmUsers:Boolean(data.emptyGmUsers)
    };
  }catch(e){
    return { ok:false, error:'Scan nach fehlenden Kampagnen fehlgeschlagen.' };
  }
}

export async function recoverOrphanedCampaignsCloud({ names = {}, archivedIds = [], restoreGmUser = true } = {}){
  if(!CLOUD.isAdmin){
    return { ok:false, error:'Nur Admins können Kampagnen wiederherstellen.' };
  }
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({
        action:'recoverOrphanedCampaigns',
        names,
        archivedIds,
        restoreGmUser:Boolean(restoreGmUser)
      })
    });
    const data=await res.json().catch(()=>null);
    if(!res.ok||!data?.ok){
      return { ok:false, error:data?.error||`Wiederherstellung fehlgeschlagen (HTTP ${res.status}).` };
    }
    if(data.registry&&typeof data.registry==='object'){
      CLOUD.registry={
        ...CLOUD.registry,
        ...data.registry,
        campaigns:normalizeCampaigns(data.registry.campaigns),
        gmUsers:Array.isArray(data.registry.gmUsers)?data.registry.gmUsers:[],
        charCampaigns:(data.registry.charCampaigns&&typeof data.registry.charCampaigns==='object')?data.registry.charCampaigns:{},
        enemyMeta:(data.registry.enemyMeta&&typeof data.registry.enemyMeta==='object')?data.registry.enemyMeta:{}
      };
      CLOUD.registryLoaded=true;
      saveRegistryLocal();
    }
    resetRegistrySyncCooldown();
    await syncCloudRegistry(false,{ force:true });
    await fetchLobbyList(true);
    sendLiveBroadcast({type:'campaigns_live',action:'restore',campaigns:CLOUD.registry.campaigns,senderTabId:LIVE_TAB_ID,tsMs:Date.now()});
    return {
      ok:true,
      restoredCampaigns:Array.isArray(data.restoredCampaigns)?data.restoredCampaigns:[],
      restoredCharLinks:toInt(data.restoredCharLinks,0),
      restoredEnemyLinks:toInt(data.restoredEnemyLinks,0),
      restoredGmUser:Boolean(data.restoredGmUser)
    };
  }catch(e){
    return { ok:false, error:'Wiederherstellung fehlgeschlagen.' };
  }
}

export async function listRegistrySnapshotsCloud(){
  if(!CLOUD.isAdmin){
    return { ok:false, error:'Nur Admins können Registry-Snapshots einsehen.' };
  }
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({ action:'listRegistrySnapshots' })
    });
    const data=await res.json().catch(()=>null);
    if(!res.ok||!data?.ok){
      return { ok:false, error:data?.error||`Snapshots konnten nicht geladen werden (HTTP ${res.status}).` };
    }
    return {
      ok:true,
      maxSnapshots:toInt(data.maxSnapshots,10),
      snapshots:Array.isArray(data.snapshots)?data.snapshots:[]
    };
  }catch(e){
    return { ok:false, error:'Registry-Snapshots konnten nicht geladen werden.' };
  }
}

export async function createRegistrySnapshotCloud(){
  if(!CLOUD.isAdmin){
    return { ok:false, error:'Nur Admins können Registry-Snapshots erstellen.' };
  }
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({ action:'createRegistrySnapshot' })
    });
    const data=await res.json().catch(()=>null);
    if(!res.ok||!data?.ok){
      return { ok:false, error:data?.error||`Snapshot konnte nicht erstellt werden (HTTP ${res.status}).` };
    }
    return {
      ok:true,
      snapshot:data.snapshot||null,
      maxSnapshots:toInt(data.maxSnapshots,10),
      snapshots:Array.isArray(data.snapshots)?data.snapshots:[]
    };
  }catch(e){
    return { ok:false, error:'Registry-Snapshot konnte nicht erstellt werden.' };
  }
}

export async function restoreRegistrySnapshotCloud(snapshotId, { syncSheets = true } = {}){
  if(!CLOUD.isAdmin){
    return { ok:false, error:'Nur Admins können Registry-Snapshots wiederherstellen.' };
  }
  const cleanId=String(snapshotId||'').trim();
  if(!cleanId){
    return { ok:false, error:'Keine Snapshot-ID angegeben.' };
  }
  try{
    const res=await cloudFetch(getCloudEndpoint(),{
      method:'POST',
      cache:'no-store',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({
        action:'restoreRegistrySnapshot',
        snapshotId:cleanId,
        syncSheets:Boolean(syncSheets)
      })
    });
    const data=await res.json().catch(()=>null);
    if(!res.ok||!data?.ok){
      return { ok:false, error:data?.error||`Snapshot-Wiederherstellung fehlgeschlagen (HTTP ${res.status}).` };
    }
    if(data.registry&&typeof data.registry==='object'){
      CLOUD.registry={
        ...CLOUD.registry,
        ...data.registry,
        campaigns:normalizeCampaigns(data.registry.campaigns),
        gmUsers:Array.isArray(data.registry.gmUsers)?data.registry.gmUsers:[],
        charCampaigns:(data.registry.charCampaigns&&typeof data.registry.charCampaigns==='object')?data.registry.charCampaigns:{},
        enemyMeta:(data.registry.enemyMeta&&typeof data.registry.enemyMeta==='object')?data.registry.enemyMeta:{},
        enemyFolders:normalizeEnemyFolders(data.registry.enemyFolders),
        campaignSharedNotes:(data.registry.campaignSharedNotes&&typeof data.registry.campaignSharedNotes==='object')?data.registry.campaignSharedNotes:{},
        lobbyLogo:String(data.registry.lobbyLogo||'')
      };
      CLOUD.registryLoaded=true;
      saveRegistryLocal();
    }
    resetRegistrySyncCooldown();
    await syncCloudRegistry(false,{ force:true });
    await fetchLobbyList(true);
    sendLiveBroadcast({type:'campaigns_live',action:'restore',campaigns:CLOUD.registry.campaigns,senderTabId:LIVE_TAB_ID,tsMs:Date.now()});
    return {
      ok:true,
      restoredSnapshotId:String(data.restoredSnapshotId||cleanId),
      restoredFrom:data.restoredFrom||null,
      syncedSheets:toInt(data.syncedSheets,0),
      maxSnapshots:toInt(data.maxSnapshots,10),
      snapshots:Array.isArray(data.snapshots)?data.snapshots:[]
    };
  }catch(e){
    return { ok:false, error:'Snapshot-Wiederherstellung fehlgeschlagen.' };
  }
}

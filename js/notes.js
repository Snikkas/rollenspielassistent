import {
  WIN_DEFAULTS
} from './constants.js';
import {
  $, stamp, esc, toInt, toRtfHtml
} from './utils.js';
import {
  hooks
} from './ui-hooks.js';
import {
  icon
} from './icons.js';
import {
  applyWinFrame, renderWinCtrlBtns, renderWinResizeHandles, getCampaigns, getActiveLiveCampaignId, saveRegistryLocal, captureScrollState, restoreScrollState, toast, save, S, CN, isMobileLayout, isToolDockedInStudio, savedEffRanges, savedPwRanges, lastPwFieldById, UI, CLOUD, PATCHNOTES, getCharCampaignId, canManageChar
} from './state.js';
import {
  withPoolSync, findPwItem
} from './calc.js';
import {
  publishLiveCampNote, extractPublicPages, upsertPublicNoteEntry, getCampaignSharedPages
} from './cloud.js';

export const RTF_STATE = { lastActiveRtfEl: null, lastActiveRtfRange: null, rtfBlurTimer: null, rtfToolbarTouchUntil: 0, lastRtfTouchCmdAt: 0, rtfTouchTap: null };
export const renderRtfToolbarHtml=(compact=true)=>{
  const pCls=compact?'py-0.5 px-1.5 text-[10px]':'py-0.5 px-2 text-xs';
  return `<div class="inline-flex flex-wrap items-center gap-1 max-w-full" data-rtf-toolbar="1">
    <button type="button" onmousedown="event.preventDefault()" data-action="rtf-cmd" data-cmd="H1" data-tip="Überschrift 1 (Alt+1)" class="btn ${pCls} font-black text-acc touch-manipulation">H1</button>
    <button type="button" onmousedown="event.preventDefault()" data-action="rtf-cmd" data-cmd="H2" data-tip="Überschrift 2 (Alt+2)" class="btn ${pCls} font-extrabold touch-manipulation">H2</button>
    <button type="button" onmousedown="event.preventDefault()" data-action="rtf-cmd" data-cmd="H3" data-tip="Überschrift 3 (Alt+3)" class="btn ${pCls} font-bold t-mut touch-manipulation">H3</button>
    <button type="button" onmousedown="event.preventDefault()" data-action="rtf-cmd" data-cmd="DIV" data-tip="Normaltext (Alt+0)" class="btn ${pCls} font-bold touch-manipulation">¶</button>
    <button type="button" onmousedown="event.preventDefault()" data-action="rtf-cmd" data-cmd="bold" data-tip="Fett (Strg+B)" class="btn ${pCls} font-black touch-manipulation">B</button>
    <button type="button" onmousedown="event.preventDefault()" data-action="rtf-cmd" data-cmd="italic" data-tip="Kursiv (Strg+I)" class="btn ${pCls} italic font-serif touch-manipulation">I</button>
    <button type="button" onmousedown="event.preventDefault()" data-action="rtf-cmd" data-cmd="underline" data-tip="Unterstrichen (Strg+U)" class="btn ${pCls} underline touch-manipulation">U</button>
    <button type="button" onmousedown="event.preventDefault()" data-action="rtf-cmd" data-cmd="insertUnorderedList" data-tip="Aufzählungsliste (* + Leertaste)" class="btn ${pCls} font-bold touch-manipulation">• Liste</button>
  </div>`;
};
export function applyRtfCommand(cmd,val='',triggerEl=null){
  if(CLOUD.viewingRemote) return;
  let rtf=document.activeElement?.closest?.('.rtf-box[contenteditable="true"]');
  if(!rtf&&triggerEl){
    const scope=triggerEl.closest('.rtf-wrap')||triggerEl.closest('div')?.parentElement;
    const localBox=scope?.querySelector?.('.rtf-box[contenteditable="true"]');
    if(localBox) rtf=localBox;
  }
  if(!rtf&&RTF_STATE.lastActiveRtfEl&&RTF_STATE.lastActiveRtfEl.isConnected&&RTF_STATE.lastActiveRtfEl.getAttribute('contenteditable')==='true'){
    rtf=RTF_STATE.lastActiveRtfEl;
  }
  if(!rtf) return;
  const wrap=rtf.closest('.rtf-wrap');
  if(wrap){
    clearTimeout(RTF_STATE.rtfBlurTimer);
    wrap.classList.add('rtf-focused');
  }
  if(document.activeElement!==rtf){
    try{rtf.focus({preventScroll:true});}catch(_){rtf.focus();}
    const sel=window.getSelection();
    if(RTF_STATE.lastActiveRtfRange&&rtf.contains(RTF_STATE.lastActiveRtfRange.commonAncestorContainer)&&sel){
      try{
        sel.removeAllRanges();
        sel.addRange(RTF_STATE.lastActiveRtfRange);
      }catch(_){}
    }
  }
  const upper=String(cmd||'').toUpperCase();
  if(['H1','H2','H3','DIV','P'].includes(upper)){
    const sel=window.getSelection();
    const aNode=sel?.anchorNode;
    const curHeading=aNode?(aNode.nodeType===1?aNode.closest('h1,h2,h3'):aNode.parentElement?.closest('h1,h2,h3')):null;
    const targetTag=(curHeading&&rtf.contains(curHeading)&&curHeading.tagName.toUpperCase()===upper)?'DIV':(upper==='P'?'DIV':upper);
    document.execCommand('formatBlock',false,targetTag);
    if(!document.queryCommandValue('formatBlock')) document.execCommand('formatBlock',false,`<${targetTag}>`);
  }else{
    document.execCommand(cmd,false,val||null);
  }
  RTF_STATE.lastActiveRtfEl=rtf;
  saveEffRangeIfActive();
  rtf.dispatchEvent(new Event('input',{bubbles:true}));
  save();
}
export function syncPatchnoteAutogrowBox(el,{fromInput=false}={}){
  if(!el||!el.isConnected) return;
  const key=String(el.dataset?.pnBoxh||'').trim();
  if(!PATCHNOTES.boxState||typeof PATCHNOTES.boxState!=='object') PATCHNOTES.boxState={};
  const st=key?PATCHNOTES.boxState[key]:null;
  const minH=58;
  const borderY=Math.max(0,el.offsetHeight-el.clientHeight);
  if(st?.shrunk&&st.h>0){
    if(!fromInput) el.style.height=st.h+'px';
    return;
  }
  if(fromInput){
    if(el.scrollHeight>el.clientHeight){
      const targetH=Math.max(minH,Math.ceil(el.scrollHeight+borderY)+2);
      el.style.height=targetH+'px';
      if(key&&st&&targetH>st.h) st.h=targetH;
    }
    return;
  }
  const scrollParent=el.closest('.modal-body');
  const prevTop=scrollParent?scrollParent.scrollTop:0;
  el.style.height='auto';
  const neededH=Math.max(minH,Math.ceil(el.scrollHeight+borderY)+2);
  const manualH=(st&&!st.shrunk&&st.h>0)?st.h:0;
  el.style.height=Math.max(neededH,manualH)+'px';
  if(scrollParent&&scrollParent.scrollTop!==prevTop) scrollParent.scrollTop=prevTop;
}
export function autoSizePatchnoteBoxes(root=document){
  if(!root||!root.querySelectorAll) return;
  root.querySelectorAll('[data-pn-boxh]').forEach(el=>syncPatchnoteAutogrowBox(el,{fromInput:false}));
}
export function autoSizeAllTextareas(){
  document.querySelectorAll('.autogrow').forEach(ta=>{
    if(ta.dataset?.pnBoxh){syncPatchnoteAutogrowBox(ta,{fromInput:false});return;}
    const parts=(ta.dataset.boxh||'').split(':');
    let saved=0;
    if(parts[0]==='bio') saved=toInt(S.bioBoxH?.[parts[1]],0);
    else{const it=findPwItem(parts[0],parts[1]);saved=it?.boxH?.[parts[2]]||0;}
    if(saved>0) ta.style.height=saved+'px';
    else ta.style.height=Math.max(58,ta.scrollHeight)+'px';
  });
}
export function ensureCampNotesStructure(){
  if(!Array.isArray(S.campNoteFolders)||!S.campNoteFolders.length){
    S.campNoteFolders=[
      {id:'cf_private',name:'🔒 Private Notizen',isPublic:false,collapsed:false,isSystem:true},
      {id:'cf_public',name:'🌐 Öffentliche Notizen',isPublic:true,collapsed:false,isSystem:true}
    ];
  }
  if(!S.campNoteFolders.some(f=>f.id==='cf_private')) S.campNoteFolders.unshift({id:'cf_private',name:'🔒 Private Notizen',isPublic:false,collapsed:false,isSystem:true});
  if(!S.campNoteFolders.some(f=>f.id==='cf_public')) S.campNoteFolders.splice(1,0,{id:'cf_public',name:'🌐 Öffentliche Notizen',isPublic:true,collapsed:false,isSystem:true});
  if(!Array.isArray(S.campaignNotes)||!S.campaignNotes.length){
    S.campaignNotes=[{id:'cn_main',title:'Allgemein',content:'',isPublic:false,folderId:'cf_private',updatedAt:''}];
  }
  const fMap=new Map(S.campNoteFolders.map(f=>[f.id,f]));
  S.campaignNotes.forEach(n=>{
    const isPub=Boolean(n.isPublic);
    if(!n.folderId||!fMap.has(n.folderId)){
      n.folderId=isPub?'cf_public':'cf_private';
    }else{
      const f=fMap.get(n.folderId);
      if(f&&Boolean(f.isPublic)!==isPub){
        n.isPublic=Boolean(f.isPublic);
      }
    }
  });
  if(!S.campaignNotes.some(n=>n.id===S.activeCampNoteId)){
    S.activeCampNoteId=S.campaignNotes[0].id;
  }
}

export function syncPublicNotesAfterChange(activePage=null,deletedPageId=''){
  if(CLOUD.viewingRemote) return;
  const campId=getCharCampaignId(S.charId);
  const pubPages=extractPublicPages(S.campaignNotes,'',stamp());
  upsertPublicNoteEntry(S.charId,{
    campaignId:campId,
    charName:S.profile.name||'Unbenannter Held',
    avatar:S.profile.avatar||'',
    owner:S.owner||CLOUD.currentUser||'',
    content:String(pubPages[0]?.content||''),
    updatedAt:stamp(),
    pages:pubPages
  });
  saveRegistryLocal();
  if(activePage||deletedPageId){
    publishLiveCampNote({
      scope:'char',
      charId:S.charId,
      campaignId:campId,
      charName:S.profile.name||'Unbenannter Held',
      owner:S.owner||CLOUD.currentUser||'',
      pageId:deletedPageId||activePage?.id||'',
      title:activePage?.title||'',
      content:activePage?.content||'',
      isPublic:Boolean(activePage?.isPublic),
      deleted:Boolean(deletedPageId),
      updatedAt:stamp(),
      pages:pubPages,
      publicNoteEntry:CLOUD.registry.publicNotes?.[S.charId]
    });
  }
}

export const getOrderedCampNoteFolders=()=>[
  ...(S.campNoteFolders||[]).filter(f=>!f.isPublic),
  ...(S.campNoteFolders||[]).filter(f=>f.isPublic)
];

export function renderCampNotes(){
  const mount=$('notesMount'), bd=$('notesBackdrop');
  if(!mount) return;
  const snap=mount.childElementCount>0?captureScrollState(mount):null;
  if(!CN.open){
    applyWinFrame('cnotes',mount,bd,WIN_DEFAULTS.cnotes.dockClass);
    mount.innerHTML='';
    return;
  }
  applyWinFrame('cnotes',mount,bd,WIN_DEFAULTS.cnotes.dockClass);
  const mob=isMobileLayout();
  const isDocked=isToolDockedInStudio('cnotes');

  if(!UI.sheetLoaded){
    const campId=getActiveLiveCampaignId();
    const campObj=getCampaigns().find(c=>c.id===campId);
    const campName=campObj?.name||'Ohne Kampagne / Allgemein';
    const shared=getCampaignSharedPages(campId);
    const openTabBtn=UI.inLobby
      ?`<button type="button" data-action="set-lobby-tab" data-tab="notes" class="btn btn-pri py-1.5 px-3 text-xs w-full justify-center">${icon('bookOpen','w-3.5 h-3.5')}<span>Im Kampagnen-Tab öffnen</span></button>`
      :`<a href="?lobby=1&amp;pubnotes=1${campId&&campId!=='default'?`&amp;camp=${encodeURIComponent(campId)}`:''}" data-action="open-lobby" class="btn btn-pri py-1.5 px-3 text-xs w-full justify-center">${icon('bookOpen','w-3.5 h-3.5')}<span>Im Kampagnen-Tab öffnen</span></a>`;
    const pagesHtml=shared.length
      ?shared.map(pg=>{
          const cleanTitle=String(pg.title||'Gemeinsame Notizen').replace(/^(?:📖|🌐|🔒)\s*/,'');
          const contentHtml=toRtfHtml(pg.content||'');
          return `<article class="rounded-lg border bdr-line p-3 space-y-2" style="background:var(--surf2)">
            <div class="flex items-center justify-between gap-2 min-w-0">
              <span class="font-bold text-xs inline-flex items-center gap-1.5 min-w-0">${icon('globe','w-3.5 h-3.5 text-[var(--st-ok)]')}<span class="truncate">${esc(cleanTitle)}</span></span>
              ${pg.updatedAt?`<span class="text-[10px] t-mut tabular shrink-0">${esc(pg.updatedAt)}</span>`:''}
            </div>
            ${contentHtml?`<div class="rtf-box text-xs leading-relaxed">${contentHtml}</div>`:`<p class="text-xs t-mut italic">Noch kein Inhalt auf dieser Seite.</p>`}
          </article>`;
        }).join('')
      :`<div class="subcard border-dashed py-6 px-4 text-center text-xs t-mut">Noch keine geteilten Kampagnennotizen vorhanden.</div>`;
    const quickBody=`<div data-scroll-key="cnotesQuick" class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2.5 ${mob?'safe-pb':''}">
        ${pagesHtml}
        <div class="rounded-lg p-3 st-subtle-box space-y-2 text-xs">
          <p class="t-mut leading-relaxed">Persönliche und geteilte Charakter-Notizen bearbeitest du direkt im geöffneten Charakterbogen.</p>
          ${openTabBtn}
        </div>
      </div>`;
    if(isDocked){
      mount.innerHTML=`<div class="flex-1 h-full min-h-0 flex flex-col overflow-hidden">
        <div data-win-drag="cnotes" class="st-dock-subhdr win-drag-hdr">
          <span class="st-chip max-w-[200px]">${icon('folder','w-3 h-3')}<span class="truncate">${esc(campName)}</span></span>
          <span class="st-chip is-ok">${icon('globe','w-3 h-3')}<span>${shared.length} ${shared.length===1?'Seite':'Seiten'}</span></span>
        </div>
        ${quickBody}
      </div>`;
    }else{
      mount.innerHTML=`<div class="st-float-card ${mob?'rounded-none border-0':''} flex-1 h-full flex flex-col min-h-0 overflow-hidden relative">
        <div data-win-drag="cnotes" class="st-win-hdr win-drag-hdr">
          <div class="flex items-center gap-1.5 min-w-0 flex-1">
            ${icon('notes','w-4 h-4 text-acc')}
            <h2 class="text-xs sm:text-sm font-bold truncate">Kampagnennotizen</h2>
            <span class="st-chip truncate max-w-[200px] hidden sm:inline-flex" title="${esc(campName)}">${esc(campName)}</span>
          </div>
          <div class="flex items-center gap-0.5 shrink-0">
            ${renderWinCtrlBtns('cnotes')}
            <button type="button" data-action="close-cnotes" aria-label="Notizen schließen" class="st-win-btn is-danger">${icon('close','w-4 h-4')}</button>
          </div>
        </div>
        ${quickBody}
        ${renderWinResizeHandles('cnotes')}
      </div>`;
    }
    if(snap) restoreScrollState(mount,snap);
    return;
  }

  ensureCampNotesStructure();
  const campId=getCharCampaignId(S.charId);
  const campObj=getCampaigns().find(c=>c.id===campId);
  const hasCamp=Boolean(campId&&campId!=='default');
  const canEdit=!CLOUD.viewingRemote;
  const canSeePrivate=!CLOUD.viewingRemote||canManageChar(S.charId);
  const allFolders=canSeePrivate?S.campNoteFolders:S.campNoteFolders.filter(f=>f&&f.isPublic);
  const allPages=canSeePrivate?S.campaignNotes:S.campaignNotes.filter(n=>n&&n.isPublic);
  const privFolders=canSeePrivate?allFolders.filter(f=>!f.isPublic):[];
  const pubFolders=allFolders.filter(f=>f.isPublic);
  const orderedFolders=[...privFolders,...pubFolders];
  const orderedPages=[];
  orderedFolders.forEach(folder=>{
    allPages.filter(n=>n.folderId===folder.id).forEach(n=>orderedPages.push(n));
  });
  allPages.forEach(n=>{if(!orderedPages.includes(n)) orderedPages.push(n);});
  const activePage=orderedPages.find(n=>n.id===S.activeCampNoteId)||orderedPages[0]||null;
  if(activePage) S.activeCampNoteId=activePage.id;
  const curIdx=Math.max(0,orderedPages.indexOf(activePage));
  const activeFolder=allFolders.find(f=>f.id===activePage?.folderId)||allFolders[0]||null;
  const pubCount=allPages.filter(n=>n.isPublic).length;
  const privCount=canSeePrivate?(allPages.length-pubCount):0;

  const renderFolderGroup=(groupFolders,isPubGroup)=>{
    const grpCount=isPubGroup?pubCount:privCount;
    const secLabel=isPubGroup?'Öffentlich (Lobby)':'Privat';
    const secIcon=isPubGroup?'globe':'lock';
    return `<div class="space-y-1.5 min-w-0">
      <div class="flex items-center justify-between px-1.5">
        <span class="text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1" style="color:${isPubGroup?'var(--st-ok)':'var(--mut)'}">${icon(secIcon,'w-3 h-3')}<span>${secLabel}</span></span>
        <span class="text-[10px] font-bold tabular" style="color:${isPubGroup?'var(--st-ok)':'var(--mut)'}">${grpCount}</span>
      </div>
      ${groupFolders.map((folder,gIdx)=>{
        const fPages=S.campaignNotes.filter(n=>n.folderId===folder.id);
        const isPubFolder=Boolean(folder.isPublic);
        const hasActiveInside=fPages.some(p=>p.id===activePage?.id);
        const showMgmtBar=canEdit&&(!folder.isSystem||groupFolders.length>1);
        const isConfirmDel=CN.confirmDelFolderId===folder.id;
        const cleanSysName=folder.isSystem?String(folder.name||'').replace(/^(?:🔒|🌐)\s*/,''):folder.name;
        const boxStyle=isPubFolder
          ?`background:color-mix(in srgb,var(--st-ok-s) 45%,transparent);border-color:${hasActiveInside?'var(--st-ok-b)':'var(--bdr)'}`
          :`background:var(--st-subtle);border-color:${hasActiveInside?'var(--accB)':'var(--bdr)'}`;
        return `<div data-drop-cnfolder="${esc(folder.id)}" class="rounded-lg border p-1.5 space-y-1 transition-colors min-w-0" style="${boxStyle}">
          <div class="cn-row ${hasActiveInside?'cn-row-active':''} flex items-center gap-1 min-w-0">
            <button type="button" data-action="toggle-cnfolder-collapse" data-fid="${esc(folder.id)}" aria-label="${folder.collapsed?'Ordner aufklappen':'Ordner einklappen'}" class="w-5 h-5 inline-flex items-center justify-center rounded t-mut hover:text-[var(--txt)] shrink-0 cursor-pointer">${icon(folder.collapsed?'chevronRight':'chevronDown','w-3 h-3')}</button>
            ${canEdit&&!mob?`<span draggable="true" data-drag-cnfolder="${esc(folder.id)}" title="Ordner ziehen zum Umsortieren" class="t-mut hover:text-acc cursor-grab select-none shrink-0 leading-none inline-flex">${icon('grip','w-3 h-3')}</span>`:''}
            ${!folder.isSystem&&canEdit
              ?`<input data-cnfolder-name="${esc(folder.id)}" type="text" value="${esc(folder.name)}" class="inp-sec-name text-xs font-bold flex-1 min-w-0 py-0 px-0.5"/>`
              :`<span class="text-xs font-bold truncate flex-1 min-w-0" style="${isPubFolder?'color:var(--st-ok)':''}">${esc(cleanSysName)}</span>`}
            <span class="text-[10px] t-mut tabular shrink-0 px-0.5">${fPages.length}</span>
            ${canEdit?`<button type="button" data-action="add-cn-page" data-pub="${isPubFolder?'1':'0'}" data-folder="${esc(folder.id)}" data-tip="Neue Seite in diesem Ordner erstellen" aria-label="Neue Seite in diesem Ordner erstellen" class="w-5 h-5 inline-flex items-center justify-center rounded border border-transparent hover:border-[var(--acc)] hover:bg-acc-soft text-acc shrink-0 cursor-pointer">${icon('plus','w-3 h-3')}</button>`:''}
          </div>
          ${showMgmtBar?`<div class="flex flex-wrap items-center justify-between gap-1 pl-5 pr-0.5 pt-1 border-t bdr-line">
            <div class="flex items-center gap-1">
              ${!folder.isSystem?`<button type="button" data-action="toggle-cnfolder-pub" data-fid="${esc(folder.id)}" data-tip="Ordner samt enthaltenen Seiten zwischen Öffentlich &amp; Privat umschalten" class="btn btn-ghost !py-0 !px-1.5 text-[10px]">${icon(isPubFolder?'lock':'globe','w-3 h-3')}</button>`:''}
              ${groupFolders.length>1?`<button type="button" data-action="move-cnfolder" data-fid="${esc(folder.id)}" data-dir="-1" ${gIdx===0?'disabled':''} aria-label="Ordner nach oben" title="Ordner nach oben" class="btn btn-ghost !py-0 !px-1">${icon('chevronUp','w-3 h-3')}</button><button type="button" data-action="move-cnfolder" data-fid="${esc(folder.id)}" data-dir="1" ${gIdx===groupFolders.length-1?'disabled':''} aria-label="Ordner nach unten" title="Ordner nach unten" class="btn btn-ghost !py-0 !px-1">${icon('chevronDown','w-3 h-3')}</button>`:''}
            </div>
            ${!folder.isSystem?(isConfirmDel
              ?`<span class="inline-flex items-center gap-1"><button type="button" data-action="confirm-del-cnfolder" data-fid="${esc(folder.id)}" class="btn btn-err py-0 px-1.5 text-[10px] font-bold">Löschen? (2/2)</button><button type="button" data-action="cancel-del-cnfolder" aria-label="Abbrechen" class="btn btn-ghost !py-0 !px-1">${icon('close','w-3 h-3')}</button></span>`
              :`<button type="button" data-action="ask-del-cnfolder" data-fid="${esc(folder.id)}" aria-label="Ordner entfernen" data-tip="Ordner entfernen (Seiten wandern in den Standard-Ordner)" class="btn btn-ghost !py-0 !px-1 hover:text-[var(--st-danger)]">${icon('trash','w-3 h-3')}</button>`):''}
          </div>`:''}
          ${!folder.collapsed?`<div class="space-y-0.5 pl-2 ml-2 border-l min-w-0" style="border-color:${isPubFolder?'var(--st-ok-b)':'var(--bdr)'}">
            ${fPages.length?fPages.map((pg,pIdx)=>{
              const isAct=pg.id===activePage?.id;
              const rowStyle=isAct
                ?(pg.isPublic?'border-color:var(--st-ok-b);background:var(--st-ok-s);color:var(--st-ok)':'border-color:var(--accB);background:var(--accS);color:var(--accT)')
                :'border-color:transparent';
              return `<div data-drop-cnpage="${esc(pg.id)}" data-drop-cnfolder="${esc(folder.id)}" class="cn-row ${isAct?'cn-row-active font-bold':''} flex items-center gap-1 px-1.5 py-1.5 rounded-md border text-xs transition-all min-w-0" style="${rowStyle}">
                ${canEdit&&!mob?`<span draggable="true" data-drag-cnpage="${esc(pg.id)}" title="Seite ziehen zum Sortieren oder in anderen Ordner legen" class="opacity-50 hover:opacity-100 cursor-grab select-none shrink-0 leading-none inline-flex">${icon('grip','w-3 h-3')}</span>`:''}
                <button type="button" data-action="sel-cn-page" data-id="${esc(pg.id)}" class="text-left truncate flex-1 min-w-0 flex items-center gap-1.5 cursor-pointer">
                  <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${isAct?(pg.isPublic?'var(--st-ok)':'var(--acc)'):'transparent'}"></span>
                  <span class="truncate">${esc(pg.title||'Unbenannte Seite')}</span>
                </button>
                ${canEdit&&fPages.length>1?`<div class="cn-item-acts flex items-center gap-0.5 shrink-0 tabular"><button type="button" data-action="move-cnpage" data-id="${esc(pg.id)}" data-dir="-1" ${pIdx===0?'disabled':''} aria-label="Nach oben" title="Nach oben" class="btn btn-ghost !py-0 !px-0.5">${icon('chevronUp','w-3 h-3')}</button><button type="button" data-action="move-cnpage" data-id="${esc(pg.id)}" data-dir="1" ${pIdx===fPages.length-1?'disabled':''} aria-label="Nach unten" title="Nach unten" class="btn btn-ghost !py-0 !px-0.5">${icon('chevronDown','w-3 h-3')}</button></div>`:''}
              </div>`;
            }).join(''):`<div data-drop-cnfolder="${esc(folder.id)}" class="py-1.5 px-2 text-[11px] t-mut italic border border-dashed bdr-line rounded-md text-center">Noch keine Seiten</div>`}
          </div>`:''}
        </div>`;
      }).join('')}
    </div>`;
  };

  const sidebarHtml=CN.tocOpen?`<aside class="cn-sidebar min-w-0">
    ${canEdit?`<div class="shrink-0 p-2.5 border-b bdr-line space-y-1.5">
      <div class="grid grid-cols-2 gap-1.5">
        <button type="button" data-action="add-cn-page" data-pub="0" data-folder="${activeFolder&&!activeFolder.isPublic?esc(activeFolder.id):'cf_private'}" data-tip="Neue private Notizseite anlegen" class="btn py-1.5 px-2 text-[11px]">${icon('lock','w-3 h-3')}<span>Privat</span></button>
        <button type="button" data-action="add-cn-page" data-pub="1" data-folder="${activeFolder&&activeFolder.isPublic?esc(activeFolder.id):'cf_public'}" data-tip="Neue öffentliche Notizseite anlegen (wird mit der Kampagne in der Lobby geteilt)" class="btn btn-ok py-1.5 px-2 text-[11px]">${icon('globe','w-3 h-3')}<span>Öffentlich</span></button>
      </div>
      <button type="button" data-action="toggle-cn-newfolder" data-tip="Neuen Ordner / neues Kapitel anlegen" class="btn w-full py-1 px-2 text-[11px] ${CN.newFolderOpen?'bdr-acc bg-acc-soft text-acc':''}">${icon(CN.newFolderOpen?'close':'folderPlus','w-3.5 h-3.5')}<span>${CN.newFolderOpen?'Formular schließen':'Neuer Ordner'}</span></button>
    </div>`:''}
    ${CN.newFolderOpen&&canEdit?`<div class="shrink-0 p-2.5 border-b bdr-line bg-acc-soft/15 space-y-2 text-xs">
      <input id="inpNewCnFolderName" type="text" value="${esc(CN.newFolderName||'')}" placeholder="Ordner- / Kapitelname..." class="inp w-full py-1.5 px-2 text-xs font-semibold"/>
      <div class="flex items-center justify-between gap-1.5">
        <button type="button" data-action="toggle-cn-newfolder-pub" class="btn flex-1 py-1 px-2 text-[11px] ${CN.newFolderPublic?'btn-ok':''}">${icon(CN.newFolderPublic?'globe':'lock','w-3 h-3')}<span>${CN.newFolderPublic?'Öffentlich':'Privat'}</span></button>
        <button type="button" data-action="create-cn-folder" class="btn btn-ok py-1 px-2.5 text-[11px] shrink-0">${icon('check','w-3 h-3')}<span>Anlegen</span></button>
      </div>
    </div>`:''}
    <div data-scroll-key="cnotesToc" class="cn-sidebar-list p-2.5 space-y-3 min-w-0">
      ${privFolders.length?`${renderFolderGroup(privFolders,false)}<div class="border-t bdr-line"></div>`:''}
      ${renderFolderGroup(pubFolders,true)}
    </div>
  </aside>`:'';

  const editorHtml=activePage?`<section class="cn-editor-pane rtf-wrap min-w-0">
    <div class="shrink-0 px-3.5 sm:px-5 pt-3 pb-2.5 border-b bdr-line space-y-2" style="background:color-mix(in srgb,var(--surf2) 38%,transparent)">
      <div class="flex items-center gap-2 min-w-0">
        <span class="shrink-0 inline-flex" style="color:${activePage.isPublic?'var(--st-ok)':'var(--mut)'}" aria-hidden="true">${icon(activePage.isPublic?'globe':'lock','w-4 h-4')}</span>
        <input id="inpCnTitle" data-cn-title="${esc(activePage.id)}" type="text" value="${esc(activePage.title)}" ${!canEdit?'disabled':''} placeholder="Seitentitel..." class="inp-sec-name flex-1 min-w-0 text-base sm:text-lg font-extrabold tracking-tight py-0.5"/>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          ${canEdit?`<button type="button" data-action="toggle-cn-public" data-id="${esc(activePage.id)}" data-tip="Wechselt die Seite zwischen dem Öffentlichen Ordner (in der Lobby geteilt) und dem Privaten Ordner" class="btn py-0.5 px-2.5 text-[11px] rounded-full ${activePage.isPublic?'btn-ok':''}">${icon(activePage.isPublic?'globe':'lock','w-3 h-3')}<span>${activePage.isPublic?'Öffentlich (Lobby)':'Privat'}</span></button>
          <select data-cn-folder-sel="${esc(activePage.id)}" data-tip="Seite in einen anderen Ordner / ein anderes Kapitel verschieben" class="inp py-0.5 px-2 text-[11px] font-semibold max-w-[180px] min-w-0">
            ${orderedFolders.map(f=>`<option value="${esc(f.id)}" ${activePage.folderId===f.id?'selected':''}>${f.isPublic?'[Ö] ':'[P] '}${esc(String(f.name||'').replace(/^(?:🔒|🌐)\s*/,''))}</option>`).join('')}
          </select>`:`<span class="st-chip ${activePage.isPublic?'is-ok':''}" data-tip="Schreibgeschützte Ansicht – Änderungen gesperrt">${icon(activePage.isPublic?'globe':'lock','w-3 h-3')}<span>${activePage.isPublic?'Öffentlich':'Privat'} • Nur Ansicht</span></span>`}
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          <span data-cn-ts="${esc(activePage.id)}" class="text-[10px] t-mut tabular">${activePage.updatedAt?`Geändert: ${esc(activePage.updatedAt)}`:'Noch nicht geändert'}</span>
          ${canEdit&&allPages.length>1?(CN.confirmDelId===activePage.id
            ?`<span class="inline-flex items-center gap-1"><button type="button" data-action="confirm-del-cnpage" data-id="${esc(activePage.id)}" class="btn btn-err py-0.5 px-2 text-[10px] font-bold">Löschen? (2/2)</button><button type="button" data-action="cancel-del-cnpage" aria-label="Abbrechen" class="btn btn-ghost !py-0.5 !px-1">${icon('close','w-3 h-3')}</button></span>`
            :`<button type="button" data-action="ask-del-cnpage" data-id="${esc(activePage.id)}" aria-label="Diese Notizseite löschen" data-tip="Diese Notizseite löschen" class="btn btn-ghost !w-7 !h-7 !p-0 hover:text-[var(--st-danger)]">${icon('trash','w-3.5 h-3.5')}</button>`):''}
        </div>
      </div>
      ${activePage.isPublic&&!hasCamp?`<div class="text-[11px] rounded-md px-2.5 py-1.5 border flex items-start gap-1.5" style="border-color:var(--st-warn-b);background:var(--st-warn-s);color:var(--st-warn)">${icon('info','w-3.5 h-3.5 mt-0.5')}<span>Diese Seite liegt im Ordner <strong>Öffentliche Notizen</strong>. Sobald dein Charakter einer Kampagne zugeordnet ist, erscheint sie dort im gemeinsamen Kampagnenbuch.</span></div>`:''}
    </div>
    ${canEdit?`<div class="cn-rtf-bar shrink-0 px-3.5 sm:px-5 py-1.5 border-b bdr-line flex flex-wrap items-center justify-between gap-2" style="background:color-mix(in srgb,var(--surf2) 55%,transparent)">
      ${renderRtfToolbarHtml(true)}
    </div>`:''}
    <div contenteditable="${canEdit?'true':'false'}" id="cnEditorBox" data-scroll-key="cnotesEditor" data-cn-content="${esc(activePage.id)}" data-ph="Schreibe hier deine Notizen für „${esc(activePage.title||'diese Seite')}“..." class="cn-editor-box rtf-box px-3.5 sm:px-5 py-3.5 text-sm">${toRtfHtml(activePage.content)}</div>
  </section>`:`<section class="cn-editor-pane min-w-0 flex items-center justify-center p-6 text-center text-xs t-mut"><div class="space-y-1.5">${icon('lock','w-5 h-5 mx-auto opacity-60')}<p>Keine öffentlichen Notizen auf diesem Bogen.</p></div></section>`;

  const stepperHtml=`<div class="inline-flex items-center gap-0.5 tabular shrink-0">
    <button type="button" data-action="prev-cn-page" ${curIdx<=0?'disabled':''} aria-label="Vorherige Seite" data-tip="Vorherige Seite" class="st-win-btn">${icon('chevronLeft','w-3.5 h-3.5')}</button>
    <span class="px-1 text-[11px] font-semibold t-mut">${curIdx+1}/${orderedPages.length}</span>
    <button type="button" data-action="next-cn-page" ${curIdx>=orderedPages.length-1?'disabled':''} aria-label="Nächste Seite" data-tip="Nächste Seite" class="st-win-btn">${icon('chevronRight','w-3.5 h-3.5')}</button>
  </div>`;

  if(isDocked){
    mount.innerHTML=`<div class="flex-1 h-full min-h-0 flex flex-col overflow-hidden">
      <div data-win-drag="cnotes" class="st-dock-subhdr win-drag-hdr">
        <div class="flex items-center gap-1.5 min-w-0 flex-1">
          <button type="button" data-action="toggle-cn-toc" aria-label="${CN.tocOpen?'Ordner einklappen':'Ordner ausklappen'}" data-tip="Ordner &amp; Seiten (${S.campNoteFolders.length} Ordner • ${orderedPages.length} Seiten) ein-/ausblenden" class="btn py-0.5 px-2 text-[11px] shrink-0 ${CN.tocOpen?'btn-pri':''}">${icon('bookOpen','w-3.5 h-3.5')}<span>Seiten</span></button>
          <span class="st-chip is-ok !py-0 !px-1.5 tabular shrink-0">${icon('globe','w-2.5 h-2.5')}${pubCount}</span>
          <span class="st-chip !py-0 !px-1.5 tabular shrink-0">${icon('lock','w-2.5 h-2.5')}${privCount}</span>
        </div>
        ${stepperHtml}
      </div>
      <div class="cn-body-wrap">
        <div data-scroll-key="cnotesBody" class="cn-shell${mob?' cn-is-mobile safe-pb':''}">
          ${sidebarHtml}
          ${editorHtml}
        </div>
      </div>
    </div>`;
    if(snap) restoreScrollState(mount,snap);
    hooks.applySheetReadOnlyLock?.();
    return;
  }

  mount.innerHTML=`<div class="st-float-card ${mob?'rounded-none border-0':''} flex-1 h-full flex flex-col min-h-0 overflow-hidden relative">
    <div data-win-drag="cnotes" class="st-win-hdr win-drag-hdr">
      <div class="flex items-center gap-2 min-w-0 flex-1">
        <button type="button" data-action="toggle-cn-toc" aria-label="${CN.tocOpen?'Seitenleiste einklappen':'Seitenleiste ausklappen'}" data-tip="Ordner &amp; Seiten (${S.campNoteFolders.length} Ordner • ${orderedPages.length} Seiten) ein-/ausblenden" class="btn ${mob?'!w-8 !h-8 !p-0':'py-1 px-2'} text-xs shrink-0 ${CN.tocOpen?'btn-pri':''}">${icon('bookOpen','w-3.5 h-3.5')}<span class="hidden sm:inline">Seiten</span></button>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 min-w-0">
            ${icon('notes','w-3.5 h-3.5 text-acc')}
            <h2 class="text-xs sm:text-sm font-bold truncate">Kampagnennotizen</h2>
          </div>
          <div class="text-[10px] t-mut flex items-center gap-1.5 min-w-0">
            <span class="truncate">${esc(campObj?.name||'Ohne Kampagne / Allgemein')}</span>
            <span class="shrink-0 opacity-50">•</span>
            <span class="inline-flex items-center gap-0.5 shrink-0 tabular" style="color:var(--st-ok)">${icon('globe','w-2.5 h-2.5')}${pubCount}</span>
            <span class="shrink-0 opacity-50">•</span>
            <span class="inline-flex items-center gap-0.5 shrink-0 tabular">${icon('lock','w-2.5 h-2.5')}${privCount}</span>
          </div>
        </div>
      </div>
      <div class="flex items-center gap-0.5 sm:gap-1 shrink-0">
        ${stepperHtml}
        ${renderWinCtrlBtns('cnotes')}
        <button type="button" data-action="close-cnotes" aria-label="Notizen schließen" class="st-win-btn is-danger">${icon('close','w-4 h-4')}</button>
      </div>
    </div>

    <div class="cn-body-wrap">
      <div data-scroll-key="cnotesBody" class="cn-shell${mob?' cn-is-mobile safe-pb':''}">
        ${sidebarHtml}
        ${editorHtml}
      </div>
    </div>
    ${renderWinResizeHandles('cnotes')}
  </div>`;
  if(snap) restoreScrollState(mount,snap);
  hooks.applySheetReadOnlyLock?.();
}

export function getCaretRangeAtPoint(x,y){
  if(typeof document.caretRangeFromPoint==='function') return document.caretRangeFromPoint(x,y);
  if(typeof document.caretPositionFromPoint==='function'){
    const pos=document.caretPositionFromPoint(x,y);
    if(pos&&pos.offsetNode){
      const r=document.createRange();
      r.setStart(pos.offsetNode,pos.offset);
      r.collapse(true);
      return r;
    }
  }
  return null;
}

export function syncPwFieldCursorState(box,rng=null){
  if(!box||!box.dataset?.pwf) return;
  const [kind,id,field]=String(box.dataset.pwf||'').split(':');
  if(!kind||!id||!['desc','effects','rules'].includes(field)) return;
  if(rng) savedPwRanges[`${id}:${field}`]=rng.cloneRange();
  if(document.activeElement===box||box.contains(document.activeElement)){
    lastPwFieldById[id]=field;
    const it=findPwItem(kind,id);
    if(it&&it.bldMode==='dyn'){
      it.bldDynTarget=field;
      const tSel=document.querySelector(`[data-pw-sel="${kind}:${id}:bldDynTarget"]`);
      if(tSel&&document.activeElement!==tSel) tSel.value=field;
    }
  }
}
export function saveEffRangeIfActive(){
  const activeRtf=document.activeElement?.closest?.('.rtf-box[contenteditable="true"]');
  if(activeRtf){
    RTF_STATE.lastActiveRtfEl=activeRtf;
    syncPwFieldCursorState(activeRtf,null);
  }
  const sel=window.getSelection();
  if(!sel||!sel.rangeCount) return;
  const rng=sel.getRangeAt(0);
  const node=rng.commonAncestorContainer;
  const rtfBox=node?.nodeType===1?node.closest?.('.rtf-box[contenteditable="true"]'):node?.parentElement?.closest?.('.rtf-box[contenteditable="true"]');
  if(rtfBox){
    RTF_STATE.lastActiveRtfEl=rtfBox;
    RTF_STATE.lastActiveRtfRange=rng.cloneRange();
    syncPwFieldCursorState(rtfBox,rng);
  }
  const effEl=node?.nodeType===1?node.closest?.('[id^="eff_"]'):node?.parentElement?.closest?.('[id^="eff_"]');
  if(effEl&&effEl.id?.startsWith('eff_')){
    savedEffRanges[effEl.id.slice(4)]=rng.cloneRange();
  }
}

export function insertTokenAtCursor(kind,id,tok,dropPoint=null,explicitField=null){
  const it=findPwItem(kind,id); if(!it||!tok) return;
  const isDynTok=/^\{\{[\s\S]*\}\}$/.test(String(tok||'').trim());
  const validFields=['desc','effects','rules'];
  const fieldLabels={desc:'Beschreibung',effects:'Effekte',rules:'Zusatzinfos'};
  let targetField='effects';
  if(explicitField&&validFields.includes(explicitField)){
    targetField=explicitField;
  }else if(isDynTok||it.bldMode==='dyn'){
    const activeRtf=document.activeElement?.closest?.('.rtf-box[contenteditable="true"]');
    const activePwf=activeRtf?.dataset?.pwf?activeRtf.dataset.pwf.split(':'):null;
    if(activePwf&&activePwf[0]===kind&&activePwf[1]===id&&validFields.includes(activePwf[2])){
      targetField=activePwf[2];
    }else if(lastPwFieldById[id]&&validFields.includes(lastPwFieldById[id])){
      targetField=lastPwFieldById[id];
    }else if(RTF_STATE.lastActiveRtfEl&&RTF_STATE.lastActiveRtfEl.isConnected&&RTF_STATE.lastActiveRtfEl.dataset?.pwf){
      const lp=RTF_STATE.lastActiveRtfEl.dataset.pwf.split(':');
      if(lp[0]===kind&&lp[1]===id&&validFields.includes(lp[2])) targetField=lp[2];
      else targetField=validFields.includes(it.bldDynTarget)?it.bldDynTarget:'desc';
    }else{
      targetField=validFields.includes(it.bldDynTarget)?it.bldDynTarget:'desc';
    }
  }
  const targetEl=targetField==='effects'
    ?$(`eff_${id}`)
    :(targetField==='desc'?($(`desc_${id}`)||document.querySelector(`[data-pwf="${kind}:${id}:desc"]`)):($(`rules_${id}`)||document.querySelector(`[data-pwf="${kind}:${id}:rules"]`)));
  let targetRange=null;
  if(targetEl){
    if(dropPoint&&typeof dropPoint.x==='number'&&typeof dropPoint.y==='number'){
      const dr=getCaretRangeAtPoint(dropPoint.x,dropPoint.y);
      if(dr&&targetEl.contains(dr.startContainer)) targetRange=dr;
    }
    if(!targetRange){
      const sel=window.getSelection();
      if(sel&&sel.rangeCount){
        const sr=sel.getRangeAt(0);
        if(targetEl.contains(sr.commonAncestorContainer)) targetRange=sr.cloneRange();
      }
    }
    if(!targetRange){
      const savedR=savedPwRanges[`${id}:${targetField}`]||(targetField==='effects'?savedEffRanges[id]:null);
      if(savedR&&savedR.startContainer&&savedR.startContainer.isConnected&&targetEl.contains(savedR.startContainer)){
        targetRange=savedR.cloneRange();
      }
    }
  }
  if(targetEl){
    let insertedAtCursor=false;
    if(targetRange){
      insertedAtCursor=true;
      targetEl.focus();
      let pre='', post='';
      if(targetRange.startContainer.nodeType===3){
        const txt=targetRange.startContainer.nodeValue||'';
        const chBefore=targetRange.startOffset>0?txt[targetRange.startOffset-1]:'';
        const chAfter=targetRange.startOffset<txt.length?txt[targetRange.startOffset]:'';
        if(chBefore&&!/[\s(\[{]/.test(chBefore)) pre=' ';
        if(chAfter&&!/[\s.,;:!?)\]}]/.test(chAfter)) post=' ';
      }
      targetRange.deleteContents();
      const tNode=document.createTextNode(pre+tok+post);
      targetRange.insertNode(tNode);
      const nr=document.createRange();
      nr.setStartAfter(tNode); nr.collapse(true);
      const sel=window.getSelection();
      if(sel){sel.removeAllRanges();sel.addRange(nr);}
      savedPwRanges[`${id}:${targetField}`]=nr.cloneRange();
      if(targetField==='effects') savedEffRanges[id]=nr.cloneRange();
      RTF_STATE.lastActiveRtfEl=targetEl;
      RTF_STATE.lastActiveRtfRange=nr.cloneRange();
      lastPwFieldById[id]=targetField;
    }else{
      targetEl.focus();
      const plainNow=targetEl.textContent||'';
      const needsSpace=plainNow.length>0&&!/[\s(\[{]$/.test(plainNow);
      const tNode=document.createTextNode((needsSpace?' ':'')+tok);
      targetEl.appendChild(tNode);
      const nr=document.createRange();
      nr.setStartAfter(tNode); nr.collapse(true);
      const sel=window.getSelection();
      if(sel){sel.removeAllRanges();sel.addRange(nr);}
      savedPwRanges[`${id}:${targetField}`]=nr.cloneRange();
      if(targetField==='effects') savedEffRanges[id]=nr.cloneRange();
      RTF_STATE.lastActiveRtfEl=targetEl;
      RTF_STATE.lastActiveRtfRange=nr.cloneRange();
      lastPwFieldById[id]=targetField;
    }
    if(targetField==='effects'&&!isDynTok){
      withPoolSync(()=>{
        it.applyMods=true;
        it.effects=targetEl.innerHTML;
      });
    }else{
      it[targetField]=targetEl.innerHTML;
    }
    targetEl.dispatchEvent(new Event('input',{bubbles:true}));
    if(targetField==='effects'){
      const tb=$(`tokBar_${id}`); if(tb) tb.innerHTML=hooks.buildTokBarInnerHtml(kind,it);
    }
    hooks.updatePwDynPreviewDOM?.(kind,id);
    autoSizeAllTextareas();
    if(targetField==='effects'){
      hooks.syncLiveCalculations?.();
      hooks.renderHeader?.();
    }
    save();
    toast(insertedAtCursor
      ?`Baustein ${tok} in ${fieldLabels[targetField]} eingefügt!`
      :`Baustein ${tok} an ${fieldLabels[targetField]} angehängt!`);
    return;
  }
  if(targetField==='effects'&&!isDynTok){
    withPoolSync(()=>{
      it.applyMods=true;
      const cur=String(it.effects||'').trim();
      it.effects=cur?`${cur} ${esc(tok)}`:esc(tok);
    });
  }else{
    const cur=String(it[targetField]||'').trim();
    it[targetField]=cur?`${cur} ${esc(tok)}`:esc(tok);
  }
  hooks.renderMain?.(); hooks.renderHeader?.(); hooks.syncLiveCalculations?.(); save();
  toast(`Baustein ${tok} in ${fieldLabels[targetField]} eingefügt!`);
}

export function placeCaretAtStart(el){
  const r=document.createRange(), s=window.getSelection();
  r.selectNodeContents(el); r.collapse(true);
  s.removeAllRanges(); s.addRange(r);
}
export function indentRtfLi(li){
  const prevLi=li.previousElementSibling;
  if(prevLi&&prevLi.tagName==='LI'){
    let sub=Array.from(prevLi.children).find(c=>c.tagName==='UL'||c.tagName==='OL');
    if(!sub){sub=document.createElement('ul');prevLi.appendChild(sub);}
    sub.appendChild(li);
  }else{
    const sub=document.createElement('ul');
    li.before(sub); sub.appendChild(li);
  }
  placeCaretAtStart(li);
}
export function outdentRtfLi(li,rtf){
  const ul=li.parentElement; if(!ul) return;
  const par=ul.parentElement;
  if(par&&(par.tagName==='LI'||par.tagName==='UL'||par.tagName==='OL')){
    const afterSibs=[]; let nxt=li.nextElementSibling;
    while(nxt){afterSibs.push(nxt);nxt=nxt.nextElementSibling;}
    if(par.tagName==='LI'){
      par.after(li);
      if(afterSibs.length){const sub=document.createElement('ul');afterSibs.forEach(s=>sub.appendChild(s));li.appendChild(sub);}
    }else{
      ul.after(li);
    }
    if(!ul.children.length) ul.remove();
    placeCaretAtStart(li);
  }else{
    const div=document.createElement('div');
    while(li.firstChild) div.appendChild(li.firstChild);
    if(!div.childNodes.length) div.appendChild(document.createElement('br'));
    const afterSibs=[]; let nxt=li.nextElementSibling;
    while(nxt){afterSibs.push(nxt);nxt=nxt.nextElementSibling;}
    ul.after(div);
    if(afterSibs.length){const nUl=document.createElement('ul');afterSibs.forEach(s=>nUl.appendChild(s));div.after(nUl);}
    li.remove();
    if(!ul.children.length) ul.remove();
    placeCaretAtStart(div);
  }
  if(rtf) rtf.dispatchEvent(new Event('input',{bubbles:true}));
}


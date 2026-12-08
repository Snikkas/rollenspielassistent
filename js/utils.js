export const $=id=>document.getElementById(id), uid=()=>'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
export const stamp=()=>new Date().toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
export const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export const clone=v=>typeof structuredClone==='function'?structuredClone(v):JSON.parse(JSON.stringify(v));
export const toInt=(v,fb=0)=>{const n=parseInt(String(v??'').trim(),10);return Number.isNaN(n)?fb:n;};
export const toFlt=(v,fb=0)=>{const n=parseFloat(String(v??'').replace(',','.').trim());return Number.isNaN(n)?fb:n;};
export const fmtN=n=>String(Math.round(n*100)/100), fmtSign=n=>n>0?`+${n}`:`${n}`;
export const isHex=s=>/^#[0-9a-fA-F]{6}$/.test(String(s||'').trim());
export const sortAlpha=arr=>[...new Set(arr.map(x=>String(x).trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de'));
export const stripHtml=s=>String(s??'').replace(/<br\s*\/?>/gi,'\n').replace(/<\/(div|p|li|ul|ol|h1|h2|h3)>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"');
 const RTF_ALLOW=new Set(['b','strong','i','em','u','br','div','span','p','ul','ol','li','h1','h2','h3']);
 const RTF_PILL_CLASS=new Set(['dyn-val-pill','dyn-val-err','tabular','font-extrabold']);
 const RTF_DROP=new Set(['script','style','iframe','object','embed','svg','math','noscript','template','link','meta','base']);
 function appendCleanRtf(parent,node){
   if(!node) return;
   if(node.nodeType===3){ parent.appendChild(node.cloneNode()); return; }
   if(node.nodeType!==1) return;
   const tag=node.tagName.toLowerCase();
   if(tag==='font'||RTF_DROP.has(tag)){
     if(RTF_DROP.has(tag)) return;
     [...node.childNodes].forEach(ch=>appendCleanRtf(parent,ch));
     return;
   }
   if(tag==='b'){
     const style=String(node.getAttribute('style')||'');
     const id=String(node.getAttribute('id')||'');
     if(/font-weight\s*:\s*(?:normal|400)\b/i.test(style)||/docs-internal-guid/i.test(id+style+String(node.getAttribute('class')||''))){
       [...node.childNodes].forEach(ch=>appendCleanRtf(parent,ch));
       return;
     }
   }
   if(!RTF_ALLOW.has(tag)){
     [...node.childNodes].forEach(ch=>appendCleanRtf(parent,ch));
     return;
   }
   const el=parent.ownerDocument.createElement(tag);
   if(tag==='span'){
     const classes=String(node.getAttribute('class')||'').split(/\s+/).filter(c=>RTF_PILL_CLASS.has(c));
     if(classes.includes('dyn-val-pill')){
       el.className=classes.join(' ');
       const tip=node.getAttribute('data-tip');
       if(tip) el.setAttribute('data-tip',String(tip).replace(/[\u0000-\u001f]/g,'').slice(0,800));
     }
   }
   if(tag!=='br') [...node.childNodes].forEach(ch=>appendCleanRtf(el,ch));
   parent.appendChild(el);
 }
 export function cleanInlineStyles(s){
   const src=String(s??'');
   if(!src) return '';
   if(typeof DOMParser!=='function') return esc(src.replace(/<[^>]*>/g,''));
   const doc=new DOMParser().parseFromString(src,'text/html');
   const out=doc.createElement('div');
   [...doc.body.childNodes].forEach(n=>appendCleanRtf(out,n));
   return out.innerHTML;
 }
 export function toRtfHtml(s){
   const str=String(s??'');
   if(!str) return '';
   if(/<(?:b|strong|i|em|u|br|div|span|ul|ol|li|p|font|h1|h2|h3|script|img|iframe|svg|object)\b/i.test(str)) return cleanInlineStyles(str);
   return esc(str).replace(/\n/g,'<br>');
 }
export const simpleHash=str=>{let h=2166136261;const s=String(str||'');for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);};
export const fastHash2=str=>{let h=5381;const s=String(str||'');for(let i=0;i<s.length;i++){h=((h<<5)+h)^s.charCodeAt(i);}return (h>>>0).toString(36);};
export const ITEM_BADGE_ICONS=['','⭐','🔥','⚔️','🛡️','⚡','❄️','💚','💀','👁️','💎','🧪','🏹','🌀','📌','🎯','🌙','☀️','🧠','❤️','🔔','🔮','🗡️','📜'];
export const cardColorStyle=it=>{const p=[];if(isHex(it?.bgColor)){p.push(`background:color-mix(in srgb,${it.bgColor} 34%,var(--surf))`);p.push(`border-color:color-mix(in srgb,${it.bgColor} 72%,var(--bdr))`);}if(isHex(it?.badgeColor)){p.push(`border-left:5px solid ${it.badgeColor}`);}else if(isHex(it?.color)){p.push(`border-left:4px solid ${it.color}`);}return p.length?`style="${p.join(';')}"`:'';};
export const renderItemBadgeHtml=(it,{compact=false}={})=>{
  const col=isHex(it?.badgeColor)?it.badgeColor:'';
  const ico=String(it?.badgeIcon||'').trim().slice(0,4);
  if(!col&&!ico) return '';
  if(!ico){
    return `<span class="item-mark-pill${compact?' is-compact':''}" style="--mb:${esc(col)}" aria-hidden="true"></span>`;
  }
  const styleAttr=col?` style="--mb:${esc(col)}"`:'';
  return `<span class="item-mark-badge${col?' has-col':''}${compact?' is-compact':''}"${styleAttr} aria-hidden="true">${esc(ico)}</span>`;
};
export const sortTagDefs=arr=>[...(arr||[])].filter(t=>t&&String(t.name||'').trim()).map(t=>({name:String(t.name).trim(),desc:String(t.desc||'').trim()})).sort((a,b)=>a.name.localeCompare(b.name,'de'));
export const hasTagX=name=>/\(\s*X\s*\)/i.test(String(name||''));
export const fmtTagLabel=(name,x)=>hasTagX(name)?String(name).replace(/\(\s*X\s*\)/i,`(${x??1})`):String(name||'');
export const canSetSecParent=(secList,secId,parentId)=>{
  if(!parentId) return true;
  if(parentId===secId) return false;
  if(!(secList||[]).some(s=>s.id===parentId)) return false;
  const visited=new Set([secId]);
  let cur=parentId;
  while(cur){
    if(visited.has(cur)) return false;
    visited.add(cur);
    const pObj=(secList||[]).find(s=>s.id===cur);
    cur=pObj?.parentSectionId||'';
  }
  return true;
};
export const sanitizeSecHierarchy=secList=>{
  (secList||[]).forEach(s=>{
    s.parentSectionId=String(s.parentSectionId||'');
    if(s.parentSectionId&&!canSetSecParent(secList,s.id,s.parentSectionId)) s.parentSectionId='';
  });
};
export const isDynWordChar=ch=>/[a-zA-Z0-9äöüÄÖÜß_]/.test(ch||'');
export function findVisibleBtn(sel){
  return Array.from(document.querySelectorAll(sel)).find(b=>b.offsetParent!==null)||document.querySelector(sel);
}
const RELOADABLE_CACHE_KEYS = [
  'scherbensturm_power_library_cache',
  'scherbensturm_patchnotes_cache',
  'scherbensturm_feedback_cache',
  'scherbensturm_custom_icons_cache',
  'scherbensturm_token_markers_cache',
  'scherbensturm_live_dice_feed'
];
const RELOADABLE_CACHE = new Set(RELOADABLE_CACHE_KEYS);
let storageToastFn = null;
let storageToastAt = 0;
export function warnCatch(tag, err) {
  console.warn(tag, err);
}
export function setStorageToast(fn) {
  storageToastFn = typeof fn === 'function' ? fn : null;
}

function isQuotaError(err) {
  const name = String(err?.name || '');
  const code = err?.code;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014;
}

function purgeReloadableCaches() {
  RELOADABLE_CACHE_KEYS.forEach((key) => {
    try { localStorage.removeItem(key); } catch (err) { console.warn('Cache-Purge fehlgeschlagen:', key, err); }
  });
}

function notifyStorageFailure(key, opts) {
  if (!storageToastFn || (opts && opts.toast === false) || RELOADABLE_CACHE.has(key)) return;
  const now = Date.now();
  if (now - storageToastAt < 30000) return;
  storageToastAt = now;
  storageToastFn('⚠️ Speicherlimit erreicht – bitte kleinere Bilder nutzen oder JSON exportieren.');
}

export function safeStorageSet(key, value, opts) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    if (!isQuotaError(err)) {
      console.warn('localStorage.setItem fehlgeschlagen:', key, err);
      return false;
    }
    purgeReloadableCaches();
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (retryErr) {
      console.warn('localStorage.setItem fehlgeschlagen:', key, retryErr);
      notifyStorageFailure(key, opts);
      return false;
    }
  }
}

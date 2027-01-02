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
 const RTF_DROP=new Set(['script','style','iframe','object','embed','svg','math','noscript','template','link','meta','base','textarea','title','xmp']);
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
   if(/<(?:b|strong|i|em|u|br|div|span|ul|ol|li|p|font|h1|h2|h3|script|img|iframe|svg|object|embed|style|details|a)\b/i.test(str)) return cleanInlineStyles(str);
   return esc(str).replace(/\n/g,'<br>');
 }
 const SVG_DROP_TAGS=new Set(['script','foreignobject','iframe','object','embed','audio','video','applet','base','link','meta','style','animate','set','animatemotion','animatetransform','handler','listener']);
 const SVG_URL_ATTRS=new Set(['href','xlink:href','src','action','formaction']);
 function isSafeSvgAttrValue(name,val){
   const lowName=String(name||'').toLowerCase();
   const raw=String(val??'').trim();
   if(!lowName||lowName.startsWith('on')) return false;
   if(/[\u0000-\u001f\u007f]/.test(raw)) return false;
   if(/(?:javascript|vbscript)\s*:/i.test(raw)) return false;
   if(SVG_URL_ATTRS.has(lowName)){
     return /^#[A-Za-z_][A-Za-z0-9_.:-]*$/.test(raw);
   }
   if(lowName==='style'){
     if(/url\s*\(|expression\s*\(|@import|behavior\s*:|javascript\s*:/i.test(raw)) return false;
   }
   if(/url\s*\(\s*['"]?\s*(?!#)/i.test(raw)) return false;
   return true;
 }
 function sanitizeSvgNodeTree(node){
   if(!node||!node.childNodes) return;
   const children=[...node.childNodes];
   for(const ch of children){
     if(ch.nodeType===8){ ch.parentNode?.removeChild(ch); continue; }
     if(ch.nodeType!==1) continue;
     const tag=String(ch.localName||ch.tagName||'').toLowerCase();
     if(SVG_DROP_TAGS.has(tag)||tag==='parsererror'){
       ch.parentNode?.removeChild(ch);
       continue;
     }
     if(ch.attributes){
       for(const attr of [...ch.attributes]){
         if(!isSafeSvgAttrValue(attr.name,attr.value)){
           ch.removeAttribute(attr.name);
         }
       }
     }
     sanitizeSvgNodeTree(ch);
   }
 }
 export function sanitizeSvgMarkup(rawSvg){
   const src=String(rawSvg||'').trim();
   if(!src||src.length>512*1024) return '';
   if(!/<svg\b/i.test(src)) return '';
   if(typeof DOMParser==='function'&&typeof XMLSerializer==='function'){
     try{
       const doc=new DOMParser().parseFromString(src,'image/svg+xml');
       const root=doc.documentElement;
       if(!root||String(root.localName||root.tagName||'').toLowerCase()!=='svg') return '';
       if(doc.querySelector('parsererror')) return '';
       for(const attr of [...root.attributes]){
         if(!isSafeSvgAttrValue(attr.name,attr.value)) root.removeAttribute(attr.name);
       }
       if(!root.getAttribute('xmlns')) root.setAttribute('xmlns','http://www.w3.org/2000/svg');
       sanitizeSvgNodeTree(root);
       const out=new XMLSerializer().serializeToString(root);
       if(!out||/<(?:script|foreignobject|iframe|object|embed|style)\b/i.test(out)||/\bon[a-z]+\s*=/i.test(out)||/(?:javascript|vbscript)\s*:/i.test(out)) return '';
       return out;
     }catch{
       return '';
     }
   }
   // Konservativer Fallback ohne Browser-DOM (z. B. Node-Tests)
   if(/<!(?:ENTITY|DOCTYPE)\b/i.test(src)) return '';
   if(/<(?:script|foreignobject|iframe|object|embed|style|animate|set|animatemotion|animatetransform|audio|video|applet|base|link|meta)\b/i.test(src)) return '';
   if(/\bon[a-z]+\s*=/i.test(src)) return '';
   if(/(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i.test(src)) return '';
   if(/\b(?:xlink:)?href\s*=\s*["']\s*(?!#)/i.test(src)) return '';
   if(/url\s*\(\s*['"]?\s*(?!#)/i.test(src)) return '';
   return src;
 }
 function decodeBase64Utf8(b64){
   try{
     if(typeof atob==='function'){
       const bin=atob(b64);
       const bytes=new Uint8Array(bin.length);
       for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
       if(typeof TextDecoder==='function') return new TextDecoder('utf-8').decode(bytes);
       return bin;
     }
     if(typeof Buffer!=='undefined') return Buffer.from(b64,'base64').toString('utf8');
   }catch{}
   return '';
 }
 export function sanitizeSvgDataUrl(rawUrl){
   const s=String(rawUrl||'').trim();
   const m=s.match(/^data:image\/svg\+xml([^,]*),([\s\S]*)$/i);
   if(!m) return '';
   const meta=String(m[1]||'').toLowerCase();
   const body=String(m[2]||'');
   let svgText='';
   if(/;base64\b/.test(meta)){
     svgText=decodeBase64Utf8(body.replace(/\s+/g,''));
   }else{
     try{ svgText=decodeURIComponent(body); }catch{ svgText=body; }
   }
   const clean=sanitizeSvgMarkup(svgText);
   if(!clean) return '';
   return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(clean);
 }
 export function safeImgUrl(raw){
   const s=String(raw||'').trim();
   if(!s||/[\u0000-\u001f\u007f]/.test(s)) return '';
   if(/^data:image\/svg\+xml\b/i.test(s)) return sanitizeSvgDataUrl(s);
   if(/^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) return s;
   if(/^blob:https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
   if(/^(?:\/(?!\/)|\.\/)[^\s"'<>]+$/.test(s)) return s;
   if(/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
   return '';
 }
 export function safeCssUrl(raw){
   const u=safeImgUrl(raw);
   if(!u||/["'\\\r\n]/.test(u)) return '';
   return u;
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

const PAGE_FAVICONS = {
  // Kampagnenkarte: gefaltete Karte
  map: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/><path d="M6.5 9.5L12.5 7.5L19.5 10.5L25.5 8.5V22.5L19.5 24.5L12.5 21.5L6.5 23.5Z" fill="#0284c7" fill-opacity=".35" stroke="#38bdf8" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 7.5V21.5M19.5 10.5V24.5" stroke="#7dd3fc" stroke-width="1.6"/><circle cx="16" cy="14" r="2.2" fill="#fbbf24"/></svg>`,
  // Charakterbogen: aufgeschlagenes Buch
  sheet: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#0f172a" stroke="#fbbf24" stroke-width="2"/><path d="M6.5 9.5C9.8 8.3 13.4 8.8 16 10.8C18.6 8.8 22.2 8.3 25.5 9.5V23.2C22.2 22 18.6 22.4 16 24.2C13.4 22.4 9.8 22 6.5 23.2Z" fill="#f59e0b" fill-opacity=".28" stroke="#fbbf24" stroke-width="1.8" stroke-linejoin="round"/><path d="M16 10.8V24.2" stroke="#fde68a" stroke-width="1.6"/><path d="M9.2 13.5H13.4M9.2 17H13.4M18.6 13.5H22.8M18.6 17H22.8" stroke="#fde68a" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  // Lobby: kleines Schloss-Symbol (Burg mit Zinnen & Tor)
  lobby: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#0f172a" stroke="#a78bfa" stroke-width="2"/><path d="M7.5 24.5V12.5H9.8V9.5H12.2V12.5H14.5V8.5H17.5V12.5H19.8V9.5H22.2V12.5H24.5V24.5Z" fill="#8b5cf6" fill-opacity=".35" stroke="#c4b5fd" stroke-width="1.7" stroke-linejoin="round"/><path d="M13.6 24.5V19.6C13.6 18.2 14.7 17.2 16 17.2C17.3 17.2 18.4 18.2 18.4 19.6V24.5Z" fill="#0f172a" stroke="#ddd6fe" stroke-width="1.4"/></svg>`,
  // Startseite: kleines Profil-Icon
  home: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#0f172a" stroke="#34d399" stroke-width="2"/><circle cx="16" cy="12" r="4.3" fill="#10b981" fill-opacity=".38" stroke="#6ee7b7" stroke-width="1.8"/><path d="M8.5 24.2C9.4 19.8 12.4 17.8 16 17.8C19.6 17.8 22.6 19.8 23.5 24.2" fill="#10b981" fill-opacity=".32" stroke="#6ee7b7" stroke-width="1.8" stroke-linecap="round"/></svg>`
};

let _activeFaviconKind = '';
export function setPageFavicon(kind) {
  const k = PAGE_FAVICONS[kind] ? kind : 'sheet';
  if (_activeFaviconKind === k) return;
  _activeFaviconKind = k;
  try {
    let link = document.querySelector('link[rel~="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.type = 'image/svg+xml';
    link.dataset.faviconKind = k;
    link.href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(PAGE_FAVICONS[k]);
  } catch (err) {
    warnCatch('Favicon aktualisieren', err);
  }
}

export function isBetaHost(hostname) {
  const h = String(hostname || '').trim().toLowerCase();
  if (!h) return false;
  return (
    h === 'beta.rollenspielassistent.de' ||
    h.startsWith('beta.') ||
    h.startsWith('beta--') ||
    h.endsWith('-beta.netlify.app')
  );
}

export function isBetaMode() {
  try {
    return typeof window !== 'undefined' && isBetaHost(window.location?.hostname || '');
  } catch {
    return false;
  }
}

export function renderBetaBadgeHtml({ compact = false } = {}) {
  if (!isBetaMode()) return '';
  return `<span class="st-badge-beta${compact ? ' is-compact' : ''}" data-tip="Beta-Testumgebung – getrennte Datenbank und eigene Anmeldung (unabhängig von Live)" aria-label="Beta-Testumgebung">BETA</span>`;
}

export function formatBetaTitle(baseTitle, beta = isBetaMode()) {
  const clean = String(baseTitle || 'Scherbensturm').replace(/^\s*\[BETA\]\s*/i, '').trim();
  return beta ? `[BETA] ${clean}` : clean;
}

export function syncBetaDocumentTitle(baseTitle) {
  try {
    if (typeof document === 'undefined') return;
    const raw = baseTitle !== undefined ? baseTitle : document.title;
    const next = formatBetaTitle(raw);
    if (next && document.title !== next) document.title = next;
  } catch (err) {
    warnCatch('Beta-Titel aktualisieren', err);
  }
}



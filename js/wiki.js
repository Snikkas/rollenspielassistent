import { esc, stamp, isBetaMode } from './utils.js';
import { icon } from './icons.js';
import { UI, CLOUD, toast } from './state.js';
import { getCloudEndpoint, cloudFetch } from './cloud.js';

const WIKI_STORE_ID = '_wiki_rules_';
const FULLSCREEN_KEY = 'scherbensturm_wiki_fullscreen';
const DEFAULT_CAT_ORDER = [
  'Grundlagen',
  'Würfelsystem',
  'Attribute & Werte',
  'Kampf & Aktionen',
  'Statuseffekte',
  'Ausrüstung & Handwerk',
  'Charakterfortschritt',
  'Optionale Spielweisen'
];
const SUGGESTED_TAGS = [
  'basiswissen',
  'würfeln',
  'kampf',
  'aktionen',
  'ressourcen',
  'status',
  'ausrüstung',
  'tags',
  'fortschritt',
  'beta-referenz'
];
const DEFAULT_GLOSSARY_CATS = [
  'Attribute & Sekundärwerte',
  'Würfel & Kampf',
  'Aktionen, Zustände & Ressourcen',
  'Fortschritt & Kräfte'
];

function loadFullscreenPref() {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(FULLSCREEN_KEY) === '1';
  } catch {
    return false;
  }
}

function saveFullscreenPref(val) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FULLSCREEN_KEY, val ? '1' : '0');
    }
  } catch {}
}

export const WIKI = {
  loaded: false,
  loading: false,
  saving: false,
  cloudSynced: false,
  error: '',
  cloudNote: '',
  fullscreen: loadFullscreenPref(),
  mobileNavOpen: false,
  sidebarScrollTop: 0,
  view: 'home', // 'home' | 'article' | 'glossary' | 'editor' | 'audit' | 'export'
  activeId: '',
  history: [],
  historyIdx: -1,
  search: '',
  catFilter: '',
  tagFilter: '',
  glossSearch: '',
  glossCat: 'all',
  collapsedCats: {},
  editorMode: 'split', // 'edit' | 'split' | 'preview'
  editorDraft: null,
  confirmDelId: '',
  confirmResetId: '',
  glossDraft: null,
  confirmDelGlossId: '',
  auditAdminFilter: 'all',
  auditActionFilter: 'all',
  auditSearch: '',
  auditExpanded: {},
  baseBundle: null,
  cloudDoc: null,
  merged: {
    categories: [...DEFAULT_CAT_ORDER],
    glossaryCategories: [...DEFAULT_GLOSSARY_CATS],
    articles: [],
    glossary: [],
    aliasMap: new Map(),
    backlinks: new Map(),
    glossaryRefs: new Map(),
    baseArticleMap: new Map(),
    baseGlossaryMap: new Map()
  }
};

function normKey(s) {
  return String(s || '').trim().toLowerCase();
}

export function slugifyWikiId(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || ('artikel-' + Date.now().toString(36));
}

export function extractWikiLinks(text) {
  const out = [];
  const re = /\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g;
  let m;
  while ((m = re.exec(String(text || ''))) !== null) {
    out.push({
      raw: m[0],
      target: m[1].trim(),
      anchor: (m[2] || '').trim(),
      label: (m[3] || m[1]).trim()
    });
  }
  return out;
}

export function resolveWikiTarget(target, articles = [], aliasMap = null) {
  const nk = normKey(target);
  if (!nk) return null;
  if (aliasMap && aliasMap.has(nk)) {
    const id = aliasMap.get(nk);
    return articles.find((a) => a.id === id) || null;
  }
  return articles.find((a) => normKey(a.id) === nk)
    || articles.find((a) => normKey(a.title) === nk)
    || articles.find((a) => Array.isArray(a.aliases) && a.aliases.some((al) => normKey(al) === nk))
    || null;
}

export function mergeWikiState(baseBundle, cloudDoc, isAdmin = false) {
  const baseArticles = Array.isArray(baseBundle?.articles) ? baseBundle.articles : [];
  const baseGlossary = Array.isArray(baseBundle?.glossary) ? baseBundle.glossary : [];
  const baseArticleMap = new Map();
  const baseGlossaryMap = new Map();
  for (const a of baseArticles) {
    if (a && a.id) baseArticleMap.set(a.id, a);
  }
  for (const g of baseGlossary) {
    if (g && g.id) baseGlossaryMap.set(g.id, g);
  }

  const artOverrides = (cloudDoc && cloudDoc.articleOverrides && typeof cloudDoc.articleOverrides === 'object')
    ? cloudDoc.articleOverrides
    : {};
  const delArtIds = new Set(Array.isArray(cloudDoc?.deletedArticleIds) ? cloudDoc.deletedArticleIds : []);
  const glossOverrides = (cloudDoc && cloudDoc.glossaryOverrides && typeof cloudDoc.glossaryOverrides === 'object')
    ? cloudDoc.glossaryOverrides
    : {};
  const delGlossIds = new Set(Array.isArray(cloudDoc?.deletedGlossaryIds) ? cloudDoc.deletedGlossaryIds : []);

  const artMap = new Map();
  for (const a of baseArticles) {
    if (!a || !a.id || delArtIds.has(a.id)) continue;
    artMap.set(a.id, { ...a, sourceState: 'git', isGitBase: true });
  }
  for (const [id, ov] of Object.entries(artOverrides)) {
    if (!ov || typeof ov !== 'object') continue;
    const aid = ov.id || id;
    if (!aid) continue;
    const isGit = baseArticleMap.has(aid);
    artMap.set(aid, {
      ...ov,
      id: aid,
      body: String(ov.body ?? ov.content ?? ''),
      tags: Array.isArray(ov.tags) ? ov.tags : [],
      aliases: Array.isArray(ov.aliases) ? ov.aliases : [],
      status: ov.status === 'draft' ? 'draft' : 'published',
      sourceState: isGit ? 'override' : 'live',
      isGitBase: isGit
    });
  }

  const articles = [...artMap.values()]
    .filter((a) => isAdmin || a.status !== 'draft')
    .sort((a, b) => {
      const ca = DEFAULT_CAT_ORDER.indexOf(a.category);
      const cb = DEFAULT_CAT_ORDER.indexOf(b.category);
      const oa = ca === -1 ? 999 : ca;
      const ob = cb === -1 ? 999 : cb;
      return (oa - ob)
        || String(a.category || '').localeCompare(String(b.category || ''), 'de')
        || (Number(a.order || 999) - Number(b.order || 999))
        || String(a.title || '').localeCompare(String(b.title || ''), 'de');
    });

  const glossMap = new Map();
  for (const g of baseGlossary) {
    if (!g || !g.id || delGlossIds.has(g.id)) continue;
    glossMap.set(g.id, { ...g, sourceState: 'git', isGitBase: true });
  }
  for (const [id, ov] of Object.entries(glossOverrides)) {
    if (!ov || typeof ov !== 'object') continue;
    const gid = ov.id || id;
    if (!gid) continue;
    const isGit = baseGlossaryMap.has(gid);
    glossMap.set(gid, {
      ...ov,
      id: gid,
      sourceState: isGit ? 'override' : 'live',
      isGitBase: isGit
    });
  }
  const glossary = [...glossMap.values()].sort((a, b) =>
    String(a.abbr || '').localeCompare(String(b.abbr || ''), 'de')
  );

  const aliasMap = new Map();
  const regAlias = (k, id) => {
    const nk = normKey(k);
    if (nk && !aliasMap.has(nk)) aliasMap.set(nk, id);
  };
  for (const a of articles) regAlias(a.id, a.id);
  for (const a of articles) regAlias(a.title, a.id);
  for (const a of articles) {
    for (const al of (a.aliases || [])) regAlias(al, a.id);
  }

  const backlinks = new Map();
  const glossaryRefs = new Map();
  for (const a of articles) {
    backlinks.set(a.id, new Map());
    glossaryRefs.set(a.id, new Map());
  }
  for (const a of articles) {
    for (const lnk of extractWikiLinks(a.body)) {
      const target = resolveWikiTarget(lnk.target, articles, aliasMap);
      if (target && target.id !== a.id) {
        backlinks.get(target.id).set(a.id, { id: a.id, title: a.title, category: a.category, type: 'article' });
      }
    }
  }
  for (const g of glossary) {
    for (const lnk of extractWikiLinks(g.desc)) {
      const target = resolveWikiTarget(lnk.target, articles, aliasMap);
      if (target) {
        glossaryRefs.get(target.id).set(g.id, { id: g.id, title: `${g.abbr} · ${g.name}`, category: 'Glossar', type: 'glossary' });
      }
    }
  }

  const catSet = new Set(articles.map((a) => a.category).filter(Boolean));
  const categories = [
    ...DEFAULT_CAT_ORDER.filter((c) => catSet.has(c)),
    ...[...catSet].filter((c) => !DEFAULT_CAT_ORDER.includes(c)).sort((a, b) => a.localeCompare(b, 'de'))
  ];
  const baseGCats = Array.isArray(baseBundle?.glossaryCategories) ? baseBundle.glossaryCategories : DEFAULT_GLOSSARY_CATS;
  const gCatSet = new Set([...baseGCats, ...glossary.map((g) => g.cat).filter(Boolean)]);
  const glossaryCategories = [...gCatSet];

  return {
    categories,
    glossaryCategories,
    articles,
    glossary,
    aliasMap,
    backlinks,
    glossaryRefs,
    baseArticleMap,
    baseGlossaryMap
  };
}

function rebuildMerged() {
  WIKI.merged = mergeWikiState(WIKI.baseBundle, WIKI.cloudDoc, Boolean(CLOUD.isAdmin));
}

export function resetWikiCacheOnLogout() {
  WIKI.cloudDoc = null;
  WIKI.cloudSynced = false;
  WIKI.cloudNote = '';
  WIKI.view = 'home';
  WIKI.activeId = '';
  WIKI.editorDraft = null;
  WIKI.glossDraft = null;
  if (WIKI.baseBundle) rebuildMerged();
}

export function renderWikiInline(rawText, articles = WIKI.merged.articles, aliasMap = WIKI.merged.aliasMap, isAdmin = Boolean(CLOUD.isAdmin)) {
  let s = esc(rawText);
  const codeSpans = [];
  s = s.replace(/`([^`]+)`/g, (_, code) => {
    codeSpans.push(code);
    return `\x00C${codeSpans.length - 1}\x00`;
  });
  s = s.replace(/\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g, (_, rawTarget, rawAnchor, rawLabel) => {
    const tDecoded = rawTarget.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    const label = (rawLabel || rawTarget).trim();
    const art = resolveWikiTarget(tDecoded, articles, aliasMap);
    if (!art || (!isAdmin && art.status === 'draft')) {
      return `<span class="st-wiki-link is-broken" title="Artikel noch nicht angelegt oder Entwurf">${label}</span>`;
    }
    const anchorAttr = rawAnchor ? ` data-wiki-anchor="${esc(slugifyWikiId(rawAnchor.trim()))}"` : '';
    return `<button type="button" class="st-wiki-link" data-wiki-link="${esc(art.id)}"${anchorAttr}>${icon('link', 'w-3 h-3 shrink-0')}<span>${label}</span></button>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/\x00C(\d+)\x00/g, (_, idx) => `<code class="st-wiki-code">${codeSpans[Number(idx)]}</code>`);
  return s;
}

export function parseWikiMarkdown(md, articles = WIKI.merged.articles, aliasMap = WIKI.merged.aliasMap, isAdmin = Boolean(CLOUD.isAdmin)) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const html = [];
  const toc = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) { i++; continue; }

    if (trimmed.startsWith(':::formula ')) {
      const parts = trimmed.slice(11).split('|').map((p) => p.trim()).filter(Boolean);
      html.push(`<div class="st-wiki-formula-box">${parts.map((p) => `<span class="st-wiki-formula-pill">${renderWikiInline(p, articles, aliasMap, isAdmin)}</span>`).join('')}</div>`);
      i++;
      continue;
    }

    const cm = trimmed.match(/^:::(merksatz|warnung|beispiel|beta)(?:\s+(.*))?$/i);
    if (cm) {
      const kind = cm[1].toLowerCase();
      const titleDefaults = { merksatz: 'Merksatz', warnung: 'Wichtiger Hinweis', beispiel: 'Praxisbeispiel', beta: 'Beta-Referenz' };
      const label = cm[2] ? cm[2].trim() : titleDefaults[kind];
      const inner = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') {
        inner.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const innerHtml = parseWikiMarkdown(inner.join('\n'), articles, aliasMap, isAdmin).html;
      html.push(`<aside class="st-wiki-note is-${kind}"><div class="st-wiki-note-lbl">${esc(label)}</div><div class="st-wiki-note-body">${innerHtml}</div></aside>`);
      continue;
    }

    if (trimmed.startsWith('## ')) {
      const txt = trimmed.slice(3).trim();
      const hid = 'wsec-' + slugifyWikiId(txt);
      toc.push({ level: 2, text: txt, id: hid });
      html.push(`<h2 id="${esc(hid)}">${renderWikiInline(txt, articles, aliasMap, isAdmin)}</h2>`);
      i++;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      const txt = trimmed.slice(4).trim();
      const hid = 'wsec-' + slugifyWikiId(txt);
      toc.push({ level: 3, text: txt, id: hid });
      html.push(`<h3 id="${esc(hid)}">${renderWikiInline(txt, articles, aliasMap, isAdmin)}</h3>`);
      i++;
      continue;
    }

    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      const parseRow = (row) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const headers = parseRow(lines[i]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      html.push(
        `<div class="st-wiki-tbl-wrap"><table class="st-wiki-tbl"><thead><tr>${headers.map((h) => `<th>${renderWikiInline(h, articles, aliasMap, isAdmin)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${renderWikiInline(c, articles, aliasMap, isAdmin)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        let item = lines[i].trim().replace(/^[-*]\s+/, '');
        if (item.startsWith('[ ] ')) item = '☐ ' + item.slice(4);
        if (item.startsWith('[x] ')) item = '☑ ' + item.slice(4);
        items.push(item);
        i++;
      }
      html.push(`<ul>${items.map((x) => `<li>${renderWikiInline(x, articles, aliasMap, isAdmin)}</li>`).join('')}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      html.push(`<ol>${items.map((x) => `<li>${renderWikiInline(x, articles, aliasMap, isAdmin)}</li>`).join('')}</ol>`);
      continue;
    }

    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('##') &&
      !lines[i].trim().startsWith(':::') &&
      !lines[i].trim().startsWith('|') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      para.push(lines[i].trim());
      i++;
    }
    html.push(`<p>${renderWikiInline(para.join(' '), articles, aliasMap, isAdmin)}</p>`);
  }

  return { html: html.join('\n'), toc };
}

export function formatWikiArticleAsMarkdown(art) {
  const tags = JSON.stringify(Array.isArray(art.tags) ? art.tags : []);
  const aliases = Array.isArray(art.aliases) && art.aliases.length ? `\naliases: ${JSON.stringify(art.aliases)}` : '';
  return `---\nid: ${art.id}\ntitle: ${JSON.stringify(art.title)}\ncategory: ${JSON.stringify(art.category)}\norder: ${Number(art.order || 100)}\nstatus: ${art.status === 'draft' ? 'draft' : 'published'}\nbetaVerified: ${art.betaVerified !== false ? 'true' : 'false'}\nsummary: ${JSON.stringify(art.summary || '')}\ntags: ${tags}${aliases}\n---\n\n${String(art.body || '').trim()}\n`;
}

export async function ensureWikiLoaded(force = false) {
  if (WIKI.loading) return;
  if (WIKI.loaded && !force) {
    // Cloud-Overlay nur nachladen, falls angemeldet und noch nicht geholt
    if (CLOUD.currentUser && !WIKI.cloudSynced) {
      await fetchWikiCloudOnly();
    }
    return;
  }
  WIKI.loading = true;
  WIKI.error = '';
  refreshWikiIfOpen();

  try {
    const bust = force ? `?t=${Date.now()}` : '';
    const bundlePromise = fetch(`./data/wiki/search-bundle.json${bust}`, { cache: force ? 'no-store' : 'default' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      });
    const cloudPromise = (CLOUD.currentUser || CLOUD.isAdmin)
      ? cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(WIKI_STORE_ID)}`, { headers: { Accept: 'application/json' } })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      : Promise.resolve(null);

    const [bundleRes, cloudRes] = await Promise.allSettled([bundlePromise, cloudPromise]);
    if (bundleRes.status === 'fulfilled' && bundleRes.value && Array.isArray(bundleRes.value.articles)) {
      WIKI.baseBundle = bundleRes.value;
    } else if (!WIKI.baseBundle) {
      throw new Error('Wiki-Basisdaten konnten nicht geladen werden.');
    }

    if (cloudRes.status === 'fulfilled' && cloudRes.value && typeof cloudRes.value === 'object') {
      WIKI.cloudDoc = cloudRes.value;
      WIKI.cloudSynced = true;
      WIKI.cloudNote = '';
    } else if (CLOUD.currentUser || CLOUD.isAdmin) {
      WIKI.cloudSynced = false;
      WIKI.cloudNote = 'Live-Overlay gerade nicht erreichbar – Git-Basis wird angezeigt.';
    }

    rebuildMerged();
    WIKI.loaded = true;
    if (WIKI.history.length === 0) {
      WIKI.history = [{ view: 'home', id: '' }];
      WIKI.historyIdx = 0;
    }
  } catch (err) {
    WIKI.error = err?.message || 'Fehler beim Laden des Regelwerk-Wikis.';
  } finally {
    WIKI.loading = false;
    refreshWikiIfOpen();
  }
}

async function fetchWikiCloudOnly() {
  try {
    const res = await cloudFetch(`${getCloudEndpoint()}?id=${encodeURIComponent(WIKI_STORE_ID)}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return;
    const data = await res.json().catch(() => null);
    if (data && typeof data === 'object') {
      WIKI.cloudDoc = data;
      WIKI.cloudSynced = true;
      WIKI.cloudNote = '';
      rebuildMerged();
      refreshWikiIfOpen();
    }
  } catch {}
}

async function sendWikiMutation(mutation, successMsg = '☁️ Live gespeichert & im Audit-Log protokolliert.') {
  if (!CLOUD.isAdmin) {
    toast('🔒 Nur Admins dürfen das Regelsystem bearbeiten.');
    return false;
  }
  WIKI.saving = true;
  refreshWikiIfOpen();
  try {
    const res = await cloudFetch(getCloudEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'wikiMutate', mutation })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new Error(data.error || `HTTP ${res.status}`);
    if (data.doc && typeof data.doc === 'object') {
      WIKI.cloudDoc = data.doc;
      WIKI.cloudSynced = true;
      WIKI.cloudNote = '';
      rebuildMerged();
    }
    toast(successMsg);
    return true;
  } catch (err) {
    toast(`⚠️ Speichern fehlgeschlagen: ${err?.message || 'Serverfehler'}`);
    return false;
  } finally {
    WIKI.saving = false;
    refreshWikiIfOpen();
  }
}

function pushHistory(view, id = '') {
  const cur = WIKI.history[WIKI.historyIdx];
  if (cur && cur.view === view && cur.id === id) return;
  WIKI.history.splice(WIKI.historyIdx + 1);
  WIKI.history.push({ view, id });
  WIKI.historyIdx = WIKI.history.length - 1;
}

function navigateWiki(view, id = '', record = true) {
  if ((view === 'editor' || view === 'audit' || view === 'export') && !CLOUD.isAdmin) {
    toast('🔒 Nur Admins haben Zugriff auf diesen Bereich.');
    return;
  }
  if (view === 'article') {
    const art = WIKI.merged.articles.find((a) => a.id === id);
    if (!art) {
      view = 'home';
      id = '';
    }
  }
  WIKI.view = view;
  WIKI.activeId = id;
  WIKI.mobileNavOpen = false;
  WIKI.confirmDelId = '';
  WIKI.confirmResetId = '';
  if (record && (view === 'home' || view === 'article' || view === 'glossary' || view === 'audit')) {
    pushHistory(view, id);
  }
  refreshWikiIfOpen(true);
}

function getAllTags() {
  const counts = {};
  for (const a of WIKI.merged.articles) {
    for (const t of (a.tags || [])) {
      const k = normKey(t);
      if (k) counts[k] = (counts[k] || 0) + 1;
    }
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'));
}

function highlightText(raw, query) {
  const safe = esc(raw);
  if (!query) return safe;
  const qEsc = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return safe.replace(new RegExp(`(${qEsc})`, 'gi'), '<mark class="st-wiki-hl">$1</mark>');
}

function makeSnippet(text, query) {
  const plain = String(text || '')
    .replace(/:::(?:merksatz|warnung|beispiel|beta|formula)/gi, ' ')
    .replace(/:::/g, ' ')
    .replace(/[#*_`|]/g, ' ')
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g, (_, t, l) => l || t)
    .replace(/\s+/g, ' ')
    .trim();
  const idx = plain.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return plain.slice(0, 120) + (plain.length > 120 ? '…' : '');
  const s = Math.max(0, idx - 35);
  const e = Math.min(plain.length, idx + query.length + 75);
  return (s > 0 ? '…' : '') + plain.slice(s, e) + (e < plain.length ? '…' : '');
}

function getSearchHits(rawQuery) {
  const q = String(rawQuery || '').trim();
  if (!q) return { q: '', artHits: [], glossHits: [] };
  const ql = q.replace(/^#/, '').toLowerCase();
  const artHits = WIKI.merged.articles.filter((a) => {
    const hay = `${a.title} ${a.category} ${a.summary} ${(a.tags || []).join(' ')} ${(a.aliases || []).join(' ')} ${a.body}`.toLowerCase();
    return hay.includes(ql);
  }).map((a) => ({
    type: 'article',
    id: a.id,
    title: a.title,
    badge: a.category,
    draft: a.status === 'draft',
    snippet: makeSnippet(`${a.summary} ${a.body}`, ql)
  }));
  const glossHits = WIKI.merged.glossary.filter((g) => {
    return `${g.abbr} ${g.name} ${g.desc} ${g.cat}`.toLowerCase().includes(ql);
  }).map((g) => ({
    type: 'glossary',
    id: g.id,
    title: `${g.abbr} · ${g.name}`,
    badge: 'Glossar',
    draft: false,
    snippet: makeSnippet(g.desc, ql)
  }));
  return { q: ql, artHits, glossHits };
}

function renderSidebarInnerHtml() {
  const cats = WIKI.merged.categories;
  const arts = WIKI.merged.articles;
  const isAdm = Boolean(CLOUD.isAdmin);
  const auditCount = isAdm ? (Array.isArray(WIKI.cloudDoc?.auditLog) ? WIKI.cloudDoc.auditLog.length : 0) : 0;

  const treeHtml = cats.map((cat) => {
    const items = arts.filter((a) => a.category === cat);
    if (!items.length) return '';
    const collapsed = Boolean(WIKI.collapsedCats[cat]);
    return `<div class="st-wiki-cat-grp">
      <button type="button" data-wiki-toggle-cat="${esc(cat)}" class="st-wiki-cat-btn">
        <span class="truncate">${esc(cat)}</span>
        <span class="st-wiki-cat-meta"><span class="tabular">${items.length}</span>${icon(collapsed ? 'chevronRight' : 'chevronDown', 'w-3 h-3')}</span>
      </button>
      <div class="st-wiki-cat-items${collapsed ? ' hidden' : ''}">
        ${items.map((a) => {
          const active = (WIKI.view === 'article' || WIKI.view === 'editor') && WIKI.activeId === a.id;
          const dotCls = a.status === 'draft' ? 'is-draft' : (a.sourceState === 'override' || a.sourceState === 'live' ? 'is-live' : '');
          return `<button type="button" data-wiki-open-art="${esc(a.id)}" class="st-wiki-nav-item is-child${active ? ' is-active' : ''}">
            <span class="st-wiki-dot ${dotCls}" aria-hidden="true"></span>
            <span class="truncate flex-1">${esc(a.title)}</span>
            ${a.status === 'draft' ? '<span class="st-wiki-mini-tag is-warn">Entw.</span>' : (a.sourceState === 'override' ? '<span class="st-wiki-mini-tag is-info">Live</span>' : '')}
          </button>`;
        }).join('')}
      </div>
    </div>`;
  }).join('');

  return `
    <div class="st-wiki-sb-top">
      <button type="button" data-wiki-nav="home" class="st-wiki-nav-item${WIKI.view === 'home' ? ' is-active' : ''}">
        ${icon('bookOpen', 'w-4 h-4 shrink-0')}
        <span class="truncate">Übersicht</span>
      </button>
      <button type="button" data-wiki-nav="glossary" class="st-wiki-nav-item${WIKI.view === 'glossary' ? ' is-active' : ''}">
        ${icon('list', 'w-4 h-4 shrink-0')}
        <span class="truncate flex-1">Glossar (A–Z)</span>
        <span class="st-wiki-cnt tabular">${WIKI.merged.glossary.length}</span>
      </button>
    </div>
    <div class="st-wiki-sb-sep"></div>
    <div class="st-wiki-sb-hdr">
      <span>Regelwerk</span>
      ${isAdm ? `<button type="button" data-wiki-new-art="1" class="st-wiki-sb-add" title="Neuen Regelartikel erstellen">+ Neu</button>` : ''}
    </div>
    <nav class="st-wiki-tree" aria-label="Wiki-Artikel">${treeHtml || '<div class="text-xs t-mut px-2 py-2">Noch keine Artikel.</div>'}</nav>
    ${isAdm ? `
      <div class="st-wiki-sb-sep"></div>
      <div class="st-wiki-sb-hdr"><span>Admin-Werkzeuge</span></div>
      <div class="st-wiki-sb-adm">
        <button type="button" data-wiki-nav="audit" class="st-wiki-nav-item${WIKI.view === 'audit' ? ' is-active' : ''}">
          ${icon('clock', 'w-4 h-4 shrink-0')}
          <span class="truncate flex-1">Audit-Log</span>
          <span class="st-wiki-cnt tabular">${auditCount}</span>
        </button>
        <button type="button" data-wiki-nav="export" class="st-wiki-nav-item${WIKI.view === 'export' ? ' is-active' : ''}">
          ${icon('download', 'w-4 h-4 shrink-0')}
          <span class="truncate">Git-Export / Import</span>
        </button>
      </div>
    ` : ''}
  `;
}

function renderHomeViewHtml() {
  const arts = WIKI.merged.articles;
  const tags = getAllTags();
  const cats = WIKI.merged.categories;
  const filtered = arts.filter((a) => {
    if (WIKI.catFilter && a.category !== WIKI.catFilter) return false;
    if (WIKI.tagFilter && !(a.tags || []).map(normKey).includes(WIKI.tagFilter)) return false;
    return true;
  });
  const totalEdges = arts.reduce((sum, a) => sum + extractWikiLinks(a.body).length, 0);
  const liveCount = arts.filter((a) => a.sourceState === 'override' || a.sourceState === 'live').length;

  return `<div class="st-wiki-home">
    <div class="st-wiki-hero">
      <div class="min-w-0">
        <div class="st-wiki-eyebrow">${isBetaMode() ? 'Scherbensturm · Verbindlicher Beta-Stand' : 'Scherbensturm · Verbindliches Regelwerk'}</div>
        <h2 class="st-wiki-h1">Regelwerk (Wiki)</h2>
        <p class="st-wiki-sub">${isBetaMode() ? 'Durchsuchbar, intern verlinkt und klar strukturiert. Alle Regeln sind gegen den aktuellen Beta-Rollenspielassistenten abgeglichen.' : 'Durchsuchbar, intern verlinkt und klar strukturiert. Alle Regeln sind gegen den aktuellen Rollenspielassistenten abgeglichen.'}${CLOUD.isAdmin && liveCount ? ` <strong>${liveCount}</strong> Artikel mit Live-Änderungen aktiv.` : ''}</p>
      </div>
      <div class="st-wiki-hero-acts">
        ${CLOUD.isAdmin ? `<button type="button" data-wiki-new-art="1" class="btn btn-pri">${icon('plus', 'w-3.5 h-3.5')}<span>Neuer Artikel</span></button>` : ''}
        <button type="button" data-wiki-nav="glossary" class="btn">${icon('bookOpen', 'w-3.5 h-3.5')}<span>Glossar (${WIKI.merged.glossary.length})</span></button>
      </div>
    </div>

    ${WIKI.cloudNote ? `<div class="st-wiki-note is-warn"><div class="st-wiki-note-lbl">Hinweis</div><div class="st-wiki-note-body"><p>${esc(WIKI.cloudNote)}</p></div></div>` : ''}

    <div class="st-wiki-kpis tabular">
      <div class="st-wiki-kpi"><span class="st-wiki-kpi-lbl">Regelartikel</span><span class="st-wiki-kpi-val">${arts.length}</span></div>
      <div class="st-wiki-kpi"><span class="st-wiki-kpi-lbl">Glossar-Begriffe</span><span class="st-wiki-kpi-val">${WIKI.merged.glossary.length}</span></div>
      <div class="st-wiki-kpi"><span class="st-wiki-kpi-lbl">Verlinkungen</span><span class="st-wiki-kpi-val">${totalEdges}</span></div>
    </div>

    <div class="st-wiki-filters">
      <div class="st-wiki-chip-row">
        <button type="button" data-wiki-cat="" class="st-wiki-chip${!WIKI.catFilter ? ' is-active' : ''}">Alle Bereiche</button>
        ${cats.map((c) => `<button type="button" data-wiki-cat="${esc(c)}" class="st-wiki-chip${WIKI.catFilter === c ? ' is-active' : ''}">${esc(c)}</button>`).join('')}
        ${(WIKI.catFilter || WIKI.tagFilter) ? `<button type="button" data-wiki-reset-filters="1" class="st-wiki-clear-lnk">Filter zurücksetzen</button>` : ''}
      </div>
      <div class="st-wiki-chip-row">
        <span class="st-wiki-chip-lbl">Tags:</span>
        ${tags.map(([t, cnt]) => `<button type="button" data-wiki-tag="${esc(t)}" class="st-wiki-chip is-tag${WIKI.tagFilter === t ? ' is-active' : ''}">#${esc(t)} <span class="tabular opacity-75">${cnt}</span></button>`).join('')}
      </div>
    </div>

    <div class="st-wiki-grid">
      ${filtered.length ? filtered.map((a) => {
        const blCount = (WIKI.merged.backlinks.get(a.id)?.size || 0) + (WIKI.merged.glossaryRefs.get(a.id)?.size || 0);
        return `<article data-wiki-open-art="${esc(a.id)}" class="st-wiki-card-item" role="button" tabindex="0">
          <div class="st-wiki-card-top">
            <span class="st-wiki-card-cat truncate">${esc(a.category)}</span>
            <span class="st-wiki-badges">
              ${a.status === 'draft' ? '<span class="st-wiki-mini-tag is-warn">Entwurf</span>' : ''}
              ${a.sourceState === 'override' ? '<span class="st-wiki-mini-tag is-info">Live-Änderung</span>' : (a.sourceState === 'live' ? '<span class="st-wiki-mini-tag is-ok">Live</span>' : '')}
              ${a.status !== 'draft' && (a.tags || []).includes('beta-referenz') ? `<span class="st-wiki-mini-tag">${isBetaMode() ? 'Beta-Ref.' : 'Referenz'}</span>` : ''}
            </span>
          </div>
          <h3 class="st-wiki-card-title">${esc(a.title)}</h3>
          <p class="st-wiki-card-sum">${esc(a.summary || 'Keine Kurzfassung hinterlegt.')}</p>
          <div class="st-wiki-card-foot">
            <div class="st-wiki-card-tags">${(a.tags || []).slice(0, 3).map((t) => `<span class="st-wiki-tag-txt">#${esc(t)}</span>`).join('')}</div>
            <span class="st-wiki-bl-cnt tabular" title="Verlinkt von ${blCount} Einträgen">← ${blCount}</span>
          </div>
        </article>`;
      }).join('') : `<div class="st-wiki-empty">Keine Artikel für diese Filterkombination gefunden.</div>`}
    </div>
  </div>`;
}

function renderArticleViewHtml() {
  const art = WIKI.merged.articles.find((a) => a.id === WIKI.activeId);
  if (!art) return renderHomeViewHtml();
  const isAdm = Boolean(CLOUD.isAdmin);
  const parsed = parseWikiMarkdown(art.body, WIKI.merged.articles, WIKI.merged.aliasMap, isAdm);
  const artBls = [...(WIKI.merged.backlinks.get(art.id)?.values() || [])];
  const glossBls = [...(WIKI.merged.glossaryRefs.get(art.id)?.values() || [])];
  const backlinks = [...artBls, ...glossBls];
  const pool = WIKI.merged.articles;
  const idx = pool.findIndex((a) => a.id === art.id);
  const prevArt = idx > 0 ? pool[idx - 1] : null;
  const nextArt = idx >= 0 && idx < pool.length - 1 ? pool[idx + 1] : null;

  return `<div class="st-wiki-art-layout">
    <article class="st-wiki-art-col">
      <div class="st-wiki-bc-row">
        <div class="st-wiki-bc">
          <button type="button" data-wiki-nav="home" class="st-wiki-bc-lnk">Wiki</button>
          <span>/</span>
          <button type="button" data-wiki-jump-cat="${esc(art.category)}" class="st-wiki-bc-lnk">${esc(art.category)}</button>
          <span>/</span>
          <span class="st-wiki-bc-cur truncate">${esc(art.title)}</span>
        </div>
        ${isAdm ? `<div class="st-wiki-adm-bar">
          <button type="button" data-wiki-edit-art="${esc(art.id)}" class="btn btn-pri py-1 px-2.5 text-xs">${icon('edit', 'w-3.5 h-3.5')}<span>Bearbeiten</span></button>
          <button type="button" data-wiki-dl-art="${esc(art.id)}" class="btn py-1 px-2 text-xs" title="Als Markdown (.md) für Git/Obsidian herunterladen">${icon('download', 'w-3.5 h-3.5')}</button>
          ${art.sourceState === 'override' ? (WIKI.confirmResetId === art.id
            ? `<button type="button" data-wiki-reset-confirm="${esc(art.id)}" class="btn btn-err py-1 px-2 text-xs">Wirklich zurücksetzen?</button><button type="button" data-wiki-reset-cancel="1" class="btn py-1 px-2 text-xs">Nein</button>`
            : `<button type="button" data-wiki-reset-ask="${esc(art.id)}" class="btn py-1 px-2 text-xs" title="Live-Änderung verwerfen und Git-Stand wiederherstellen">${icon('rotateCcw', 'w-3.5 h-3.5')}</button>`) : ''}
          ${WIKI.confirmDelId === art.id
            ? `<button type="button" data-wiki-del-confirm="${esc(art.id)}" class="btn btn-err py-1 px-2 text-xs">Wirklich löschen?</button><button type="button" data-wiki-del-cancel="1" class="btn py-1 px-2 text-xs">Abbrechen</button>`
            : `<button type="button" data-wiki-del-ask="${esc(art.id)}" class="btn py-1 px-2 text-xs" title="Artikel löschen">${icon('trash', 'w-3.5 h-3.5')}</button>`}
        </div>` : ''}
      </div>

      <header class="st-wiki-art-hdr">
        <div class="st-wiki-badges">
          <span class="st-wiki-mini-tag">${esc(art.category)}</span>
          ${art.status === 'draft' ? '<span class="st-wiki-mini-tag is-warn">Entwurf (nur Admin)</span>' : '<span class="st-wiki-mini-tag is-ok">Veröffentlicht</span>'}
          ${art.sourceState === 'override' ? '<span class="st-wiki-mini-tag is-info">Live-Änderung (über Git-Basis)</span>' : (art.sourceState === 'live' ? '<span class="st-wiki-mini-tag is-info">Live angelegt</span>' : '<span class="st-wiki-mini-tag">Git-Basis</span>')}
          ${art.updatedAt ? `<span class="text-xs t-mut">Stand: ${esc(art.updatedAt)}</span>` : ''}
        </div>
        <h1 class="st-wiki-h1">${esc(art.title)}</h1>
        ${art.summary ? `<p class="st-wiki-sub">${esc(art.summary)}</p>` : ''}
        ${(art.tags || []).length ? `<div class="st-wiki-chip-row">${art.tags.map((t) => `<button type="button" data-wiki-jump-tag="${esc(t)}" class="st-wiki-chip is-tag">#${esc(t)}</button>`).join('')}</div>` : ''}
      </header>

      <div class="st-wiki-prose">${parsed.html}</div>

      <div class="st-wiki-prev-next">
        ${prevArt ? `<button type="button" data-wiki-open-art="${esc(prevArt.id)}" class="st-wiki-pn-btn">
          <span class="text-xs t-mut">← Vorheriger Artikel</span>
          <span class="st-wiki-pn-title truncate">${esc(prevArt.title)}</span>
        </button>` : '<div></div>'}
        ${nextArt ? `<button type="button" data-wiki-open-art="${esc(nextArt.id)}" class="st-wiki-pn-btn is-next">
          <span class="text-xs t-mut">Nächster Artikel →</span>
          <span class="st-wiki-pn-title truncate">${esc(nextArt.title)}</span>
        </button>` : '<div></div>'}
      </div>
    </article>

    <aside class="st-wiki-meta-col" data-scroll-key="wikiMeta">
      ${parsed.toc.length ? `<div class="st-wiki-meta-sec">
        <div class="st-wiki-meta-hdr">Auf dieser Seite</div>
        <ul class="st-wiki-toc">
          ${parsed.toc.map((h) => `<li class="${h.level === 3 ? 'is-sub' : ''}"><button type="button" data-wiki-toc="${esc(h.id)}" class="st-wiki-toc-lnk">${esc(h.text)}</button></li>`).join('')}
        </ul>
      </div>` : ''}

      <div class="st-wiki-meta-sec">
        <div class="st-wiki-meta-hdr"><span>Verlinkt von</span><span class="tabular">${backlinks.length}</span></div>
        ${backlinks.length ? `<div class="st-wiki-bl-list">
          ${backlinks.map((bl) => `<button type="button" data-wiki-bl-type="${esc(bl.type)}" data-wiki-bl-id="${esc(bl.id)}" class="st-wiki-bl-card">
            <span class="st-wiki-bl-title truncate">${esc(bl.title)}</span>
            <span class="st-wiki-bl-cat truncate">${esc(bl.category)}</span>
          </button>`).join('')}
        </div>` : '<p class="text-xs t-mut">Keine eingehenden Verlinkungen.</p>'}
      </div>
    </aside>
  </div>`;
}

function renderGlossaryViewHtml() {
  const isAdm = Boolean(CLOUD.isAdmin);
  const q = WIKI.glossSearch.trim().toLowerCase();
  const filtered = WIKI.merged.glossary.filter((g) => {
    if (WIKI.glossCat !== 'all' && g.cat !== WIKI.glossCat) return false;
    if (!q) return true;
    return `${g.abbr} ${g.name} ${g.desc} ${g.cat}`.toLowerCase().includes(q);
  });
  const cats = WIKI.glossCat === 'all'
    ? WIKI.merged.glossaryCategories.filter((c) => filtered.some((g) => g.cat === c))
    : [WIKI.glossCat];

  const draft = isAdm && WIKI.glossDraft;
  const editorHtml = draft ? `<div class="st-wiki-gloss-editor">
    <div class="st-wiki-note-lbl">${draft.isNew ? 'Neuer Glossar-Begriff' : 'Glossar-Begriff bearbeiten'}</div>
    <div class="st-wiki-ed-meta">
      <label class="st-wiki-field"><span>Kürzel</span><input id="wikiGlAbbr" type="text" class="inp st-wiki-inp" value="${esc(draft.abbr || '')}" placeholder="z. B. EG / MEG"/></label>
      <label class="st-wiki-field"><span>Kategorie</span><select id="wikiGlCat" class="inp st-wiki-inp">${WIKI.merged.glossaryCategories.map((c) => `<option value="${esc(c)}"${draft.cat === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <label class="st-wiki-field is-full"><span>Vollständiger Name</span><input id="wikiGlName" type="text" class="inp st-wiki-inp" value="${esc(draft.name || '')}" placeholder="z. B. Erfolgs- & Misserfolgsgrade"/></label>
      <label class="st-wiki-field is-full"><span>Erklärung ([[Wikilinks]] erlaubt)</span><textarea id="wikiGlDesc" rows="3" class="inp st-wiki-inp">${esc(draft.desc || '')}</textarea></label>
    </div>
    <div class="st-wiki-ed-acts">
      <button type="button" data-wiki-gl-cancel="1" class="btn py-1 px-3 text-xs">Abbrechen</button>
      <button type="button" data-wiki-gl-save="1" ${WIKI.saving ? 'disabled' : ''} class="btn btn-ok py-1 px-3 text-xs">${WIKI.saving ? 'Speichert…' : '☁️ Live speichern'}</button>
    </div>
  </div>` : '';

  return `<div class="st-wiki-home">
    <div class="st-wiki-hero">
      <div class="min-w-0">
        <div class="st-wiki-eyebrow">Nachschlagewerk</div>
        <h2 class="st-wiki-h1">Glossar (A–Z)</h2>
        <p class="st-wiki-sub">${isBetaMode() ? 'Alle Kürzel und Kernbegriffe nach aktuellem Beta-Stand, direkt mit den passenden Wiki-Artikeln verknüpft.' : 'Alle Kürzel und Kernbegriffe nach aktuellem Regelstand, direkt mit den passenden Wiki-Artikeln verknüpft.'}</p>
      </div>
      ${isAdm ? `<button type="button" data-wiki-gl-new="1" class="btn btn-pri">${icon('plus', 'w-3.5 h-3.5')}<span>Begriff anlegen</span></button>` : ''}
    </div>

    ${editorHtml}

    <div class="st-wiki-gloss-bar">
      <div class="st-wiki-gloss-search-row">
        <input id="wikiGlossSearchInp" type="search" value="${esc(WIKI.glossSearch)}" placeholder="Begriff, Kürzel oder Regeltext filtern…" class="inp st-wiki-inp flex-1"/>
        <span class="st-wiki-cnt tabular">${filtered.length} / ${WIKI.merged.glossary.length}</span>
      </div>
      <div class="st-wiki-chip-row">
        <button type="button" data-wiki-gcat="all" class="st-wiki-chip${WIKI.glossCat === 'all' ? ' is-active' : ''}">Alle</button>
        ${WIKI.merged.glossaryCategories.map((c) => `<button type="button" data-wiki-gcat="${esc(c)}" class="st-wiki-chip${WIKI.glossCat === c ? ' is-active' : ''}">${esc(c)}</button>`).join('')}
      </div>
    </div>

    ${cats.length ? cats.map((cat) => {
      const items = filtered.filter((g) => g.cat === cat);
      return `<section class="st-wiki-gloss-sec">
        <div class="st-wiki-gloss-sec-hdr"><h3>${esc(cat)}</h3><span class="tabular t-mut text-xs">${items.length}</span></div>
        <div class="st-wiki-gloss-grid">
          ${items.map((g) => `<article class="st-wiki-gloss-card">
            <span class="st-wiki-gloss-abbr">${esc(g.abbr)}</span>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="st-wiki-gloss-card-hdr">
                <span class="st-wiki-gloss-name">${esc(g.name)}</span>
                ${isAdm ? `<span class="st-wiki-gloss-acts">
                  <button type="button" data-wiki-gl-edit="${esc(g.id)}" class="st-wiki-clear-lnk">Bearb.</button>
                  ${g.sourceState === 'override' ? `<button type="button" data-wiki-gl-reset="${esc(g.id)}" class="st-wiki-clear-lnk" title="Auf Git-Stand zurücksetzen">↺</button>` : ''}
                  ${WIKI.confirmDelGlossId === g.id
                    ? `<button type="button" data-wiki-gl-del-confirm="${esc(g.id)}" class="st-wiki-clear-lnk is-danger">Sicher?</button>`
                    : `<button type="button" data-wiki-gl-del-ask="${esc(g.id)}" class="st-wiki-clear-lnk is-danger">×</button>`}
                </span>` : ''}
              </div>
              <p class="st-wiki-gloss-desc">${renderWikiInline(g.desc, WIKI.merged.articles, WIKI.merged.aliasMap, isAdm)}</p>
            </div>
          </article>`).join('')}
        </div>
      </section>`;
    }).join('') : '<div class="st-wiki-empty">Keine Glossar-Einträge gefunden.</div>'}
  </div>`;
}

function renderEditorViewHtml() {
  if (!CLOUD.isAdmin || !WIKI.editorDraft) return renderHomeViewHtml();
  const d = WIKI.editorDraft;
  const catOptions = [...new Set([...DEFAULT_CAT_ORDER, ...WIKI.merged.categories])];
  const prevHtml = parseWikiMarkdown(d.body, WIKI.merged.articles, WIKI.merged.aliasMap, true).html;

  return `<div class="st-wiki-editor-wrap">
    <div class="st-wiki-bc-row">
      <div>
        <div class="st-wiki-eyebrow">Admin-Editor (Live-Speicherung + Audit-Log)</div>
        <h2 class="st-wiki-h2">${d.isNew ? 'Neuen Artikel erstellen' : 'Artikel bearbeiten'}</h2>
      </div>
      <div class="st-wiki-ed-acts">
        <div class="st-wiki-seg" role="group" aria-label="Editor-Ansicht">
          <button type="button" data-wiki-ed-mode="edit" class="st-wiki-seg-btn${WIKI.editorMode === 'edit' ? ' is-active' : ''}">Editor</button>
          <button type="button" data-wiki-ed-mode="split" class="st-wiki-seg-btn hide-sm${WIKI.editorMode === 'split' ? ' is-active' : ''}">Geteilt</button>
          <button type="button" data-wiki-ed-mode="preview" class="st-wiki-seg-btn${WIKI.editorMode === 'preview' ? ' is-active' : ''}">Vorschau</button>
        </div>
        <button type="button" data-wiki-ed-cancel="1" class="btn py-1 px-3 text-xs">Abbrechen</button>
        <button type="button" data-wiki-ed-save="1" ${WIKI.saving ? 'disabled' : ''} class="btn btn-ok py-1 px-3 text-xs">${WIKI.saving ? 'Speichert…' : '☁️ Live speichern'}</button>
      </div>
    </div>

    <div class="st-wiki-ed-meta-card">
      <div class="st-wiki-ed-meta">
        <label class="st-wiki-field is-wide"><span>Titel</span><input id="wikiEdTitle" type="text" class="inp st-wiki-inp" value="${esc(d.title)}"/></label>
        <label class="st-wiki-field"><span>Bereich / Kategorie</span><select id="wikiEdCat" class="inp st-wiki-inp">${catOptions.map((c) => `<option value="${esc(c)}"${d.category === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        <label class="st-wiki-field"><span>Sichtbarkeit</span><select id="wikiEdStatus" class="inp st-wiki-inp"><option value="published"${d.status === 'published' ? ' selected' : ''}>Veröffentlicht (für alle)</option><option value="draft"${d.status === 'draft' ? ' selected' : ''}>Entwurf (nur Admin)</option></select></label>
        <label class="st-wiki-field is-full"><span>Kurzfassung (für Suche, Übersicht &amp; Hover-Vorschau)</span><input id="wikiEdSummary" type="text" class="inp st-wiki-inp" value="${esc(d.summary)}"/></label>
        <label class="st-wiki-field"><span>Reihenfolge (Zahl)</span><input id="wikiEdOrder" type="number" min="0" max="9999" class="inp st-wiki-inp tabular" value="${esc(String(d.order ?? 100))}"/></label>
        <label class="st-wiki-field is-wide"><span>Aliase / Suchbegriffe (Komma-getrennt)</span><input id="wikiEdAliases" type="text" class="inp st-wiki-inp" value="${esc((d.aliases || []).join(', '))}" placeholder="z. B. Block, Parade, Abwehr"/></label>
        <div class="st-wiki-field is-full">
          <span>Tags</span>
          <div class="st-wiki-tag-editor">
            <div id="wikiEdTagChips" class="st-wiki-chip-row">
              ${(d.tags || []).map((t) => `<span class="st-wiki-chip is-tag">#${esc(t)} <button type="button" data-wiki-rm-tag="${esc(t)}" class="st-wiki-tag-x" aria-label="Tag entfernen">×</button></span>`).join('')}
            </div>
            <input id="wikiEdTagInp" type="text" class="inp st-wiki-inp st-wiki-tag-inp" placeholder="+ Tag tippen &amp; Enter"/>
          </div>
          <div class="st-wiki-quick-tags">
            <span>Schnellwahl:</span>
            ${SUGGESTED_TAGS.map((t) => `<button type="button" data-wiki-add-tag="${esc(t)}" class="st-wiki-clear-lnk">#${esc(t)}</button>`).join('')}
          </div>
        </div>
      </div>
    </div>

    <div class="st-wiki-ed-grid mode-${esc(WIKI.editorMode)}">
      <div class="st-wiki-ed-pane is-edit">
        <div class="st-wiki-toolbar">
          <button type="button" data-wiki-fmt="h2" class="st-wiki-tb-btn">Überschrift</button>
          <button type="button" data-wiki-fmt="h3" class="st-wiki-tb-btn">Unterüberschr.</button>
          <button type="button" data-wiki-fmt="bold" class="st-wiki-tb-btn"><strong>Fett</strong></button>
          <button type="button" data-wiki-fmt="list" class="st-wiki-tb-btn">Liste</button>
          <button type="button" data-wiki-fmt="merksatz" class="st-wiki-tb-btn">Merksatz</button>
          <button type="button" data-wiki-fmt="warnung" class="st-wiki-tb-btn">Warnung</button>
          <button type="button" data-wiki-fmt="beispiel" class="st-wiki-tb-btn">Beispiel</button>
          <button type="button" data-wiki-fmt="formula" class="st-wiki-tb-btn">Formel</button>
          <button type="button" data-wiki-fmt="table" class="st-wiki-tb-btn">Tabelle</button>
          <button type="button" data-wiki-fmt="link" class="st-wiki-tb-btn is-link">🔗 Artikel verlinken</button>
        </div>
        <div class="st-wiki-ta-wrap">
          <textarea id="wikiEdBody" class="st-wiki-textarea" placeholder="Tippe [[ für interne Verlinkungen…">${esc(d.body)}</textarea>
          <div id="wikiAcMenu" class="st-wiki-ac hidden"></div>
        </div>
        <div class="st-wiki-ed-hint">Tipp: Tippe <code>[[</code> im Text, um einen anderen Artikel direkt zu verlinken.</div>
      </div>
      <div class="st-wiki-ed-pane is-preview">
        <div class="st-wiki-prev-lbl">Live-Vorschau</div>
        <h3 id="wikiPrevTitle" class="st-wiki-h2">${esc(d.title || 'Ohne Titel')}</h3>
        <p id="wikiPrevSummary" class="st-wiki-sub">${esc(d.summary || '')}</p>
        <div id="wikiPrevBody" class="st-wiki-prose">${prevHtml}</div>
      </div>
    </div>
  </div>`;
}

function renderAuditViewHtml() {
  if (!CLOUD.isAdmin) return renderHomeViewHtml();
  const rawLog = Array.isArray(WIKI.cloudDoc?.auditLog) ? WIKI.cloudDoc.auditLog : [];
  const admins = [...new Set(rawLog.map((e) => e.admin).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  const q = WIKI.auditSearch.trim().toLowerCase();
  const filtered = rawLog.filter((e) => {
    if (WIKI.auditAdminFilter !== 'all' && e.admin !== WIKI.auditAdminFilter) return false;
    if (WIKI.auditActionFilter !== 'all' && e.action !== WIKI.auditActionFilter) return false;
    if (!q) return true;
    return `${e.admin} ${e.targetTitle} ${e.location} ${e.summary} ${(e.changedFields || []).join(' ')}`.toLowerCase().includes(q);
  });
  const actionLabels = {
    create: ['Erstellt', 'is-ok'],
    update: ['Bearbeitet', 'is-info'],
    delete: ['Gelöscht', 'is-danger'],
    reset: ['Zurückgesetzt', 'is-warn'],
    import: ['Importiert', 'is-info']
  };

  return `<div class="st-wiki-home">
    <div class="st-wiki-hero">
      <div class="min-w-0">
        <div class="st-wiki-eyebrow">Nur für Admins sichtbar</div>
        <h2 class="st-wiki-h1">Audit-Log</h2>
        <p class="st-wiki-sub">Lückenloses, serverseitig protokolliertes Änderungsprotokoll: welcher Admin wann, was und wo im Regelsystem geändert hat.</p>
      </div>
      <button type="button" data-wiki-refresh="1" class="btn">${icon('refresh', 'w-3.5 h-3.5')}<span>Aktualisieren</span></button>
    </div>

    <div class="st-wiki-gloss-bar">
      <div class="st-wiki-audit-filters">
        <input id="wikiAuditSearchInp" type="search" value="${esc(WIKI.auditSearch)}" placeholder="Suche nach Artikel, Ort oder Beschreibung…" class="inp st-wiki-inp flex-1"/>
        <select id="wikiAuditAdminSel" class="inp st-wiki-inp">
          <option value="all"${WIKI.auditAdminFilter === 'all' ? ' selected' : ''}>Alle Admins</option>
          ${admins.map((a) => `<option value="${esc(a)}"${WIKI.auditAdminFilter === a ? ' selected' : ''}>${esc(a)}</option>`).join('')}
        </select>
        <select id="wikiAuditActSel" class="inp st-wiki-inp">
          <option value="all"${WIKI.auditActionFilter === 'all' ? ' selected' : ''}>Alle Aktionen</option>
          <option value="create"${WIKI.auditActionFilter === 'create' ? ' selected' : ''}>Erstellt</option>
          <option value="update"${WIKI.auditActionFilter === 'update' ? ' selected' : ''}>Bearbeitet</option>
          <option value="delete"${WIKI.auditActionFilter === 'delete' ? ' selected' : ''}>Gelöscht</option>
          <option value="reset"${WIKI.auditActionFilter === 'reset' ? ' selected' : ''}>Zurückgesetzt</option>
          <option value="import"${WIKI.auditActionFilter === 'import' ? ' selected' : ''}>Importiert</option>
        </select>
      </div>
    </div>

    ${filtered.length ? `<div class="st-wiki-audit-list">
      ${filtered.map((e) => {
        const [lbl, cls] = actionLabels[e.action] || [e.action || 'Aktion', ''];
        const exp = Boolean(WIKI.auditExpanded[e.id]);
        const details = Array.isArray(e.details) ? e.details : [];
        return `<article class="st-wiki-audit-row">
          <div class="st-wiki-audit-top">
            <div class="st-wiki-badges">
              <span class="st-wiki-mini-tag ${cls}">${esc(lbl)}</span>
              <strong class="text-xs">${esc(e.admin || 'Admin')}</strong>
              <span class="text-xs t-mut">· ${esc(e.location || e.targetTitle || '')}</span>
            </div>
            <span class="text-xs t-mut tabular">${esc(e.ts || e.tsIso || '')}</span>
          </div>
          <div class="st-wiki-audit-sum">${esc(e.summary || '')}</div>
          ${details.length ? `<div class="st-wiki-audit-det-wrap">
            <button type="button" data-wiki-audit-toggle="${esc(e.id)}" class="st-wiki-clear-lnk">${exp ? '▾ Details ausblenden' : `▸ Feld-Details anzeigen (${details.length})`}</button>
            ${exp ? `<div class="st-wiki-audit-dets">${details.map((det) => `<div class="st-wiki-audit-det">
              <span class="st-wiki-audit-field">${esc(det.field || '')}</span>
              <span class="t-mut">${esc(det.before || '—')}</span>
              <span>→</span>
              <span>${esc(det.after || '—')}</span>
            </div>`).join('')}</div>` : ''}
          </div>` : ''}
        </article>`;
      }).join('')}
    </div>` : `<div class="st-wiki-empty">${rawLog.length ? 'Keine Einträge für diesen Filter.' : 'Noch keine Live-Änderungen protokolliert.'}</div>`}
  </div>`;
}

function renderExportViewHtml() {
  if (!CLOUD.isAdmin) return renderHomeViewHtml();
  const overrides = Object.keys(WIKI.cloudDoc?.articleOverrides || {}).length;
  const gOverrides = Object.keys(WIKI.cloudDoc?.glossaryOverrides || {}).length;
  return `<div class="st-wiki-home">
    <div class="st-wiki-hero">
      <div class="min-w-0">
        <div class="st-wiki-eyebrow">Hybrid: Live-Cloud ↔ Git-Repo</div>
        <h2 class="st-wiki-h1">Git-Export / Import</h2>
        <p class="st-wiki-sub">Lade aktuelle Änderungen als <strong>Markdown (.md)</strong> für <code>data/wiki/articles/</code> oder als komplettes <strong>JSON</strong> herunter und führe sie bequem in Git oder Obsidian ein.</p>
      </div>
    </div>

    <div class="st-wiki-note is-beta">
      <div class="st-wiki-note-lbl">Aktueller Live-Overlay-Status</div>
      <div class="st-wiki-note-body">
        <p><strong>${overrides}</strong> überschriebene/neue Artikel und <strong>${gOverrides}</strong> geänderte Glossar-Begriffe liegen live in der Cloud über dem Git-Stand.</p>
      </div>
    </div>

    <div class="st-wiki-ed-meta-card space-y-3">
      <div class="st-wiki-chip-row">
        <button type="button" data-wiki-exp-json="1" class="btn btn-pri">${icon('download', 'w-3.5 h-3.5')}<span>Komplettes JSON exportieren</span></button>
        <button type="button" data-wiki-exp-md="1" class="btn">${icon('fileText', 'w-3.5 h-3.5')}<span>Alle Artikel als Markdown (.md)</span></button>
        <button type="button" data-wiki-exp-overrides="1" class="btn">${icon('download', 'w-3.5 h-3.5')}<span>Nur Live-Änderungen (.json)</span></button>
      </div>
      <div class="st-wiki-field is-full">
        <span>JSON-Import (legt/überschreibt Artikel &amp; Glossar live inkl. Audit-Log-Eintrag):</span>
        <textarea id="wikiImportJsonTa" rows="8" class="st-wiki-textarea" style="min-height:170px" placeholder='{"articles":[...],"glossary":[...]}'></textarea>
      </div>
      <div class="st-wiki-ed-acts">
        <button type="button" data-wiki-imp-json="1" ${WIKI.saving ? 'disabled' : ''} class="btn btn-ok">${WIKI.saving ? 'Importiert…' : '☁️ JSON live importieren'}</button>
      </div>
    </div>
  </div>`;
}

function renderSearchDropdownHtml() {
  const { q, artHits, glossHits } = getSearchHits(WIKI.search);
  if (!q) return '';
  const all = [...artHits, ...glossHits];
  if (!all.length) {
    return `<div class="st-wiki-search-dd">
      <div class="st-wiki-search-meta"><span>0 Treffer</span></div>
      <div class="st-wiki-empty py-3 px-3">Keine Treffer für „${esc(WIKI.search.trim())}“. Probiere z. B. <em>Blocken</em>, <em>Überzug</em> oder <em>EG</em>.</div>
    </div>`;
  }
  return `<div class="st-wiki-search-dd">
    <div class="st-wiki-search-meta"><span><strong>${all.length}</strong> Treffer</span><span>${artHits.length} Artikel · ${glossHits.length} Glossar</span></div>
    <div class="st-wiki-search-list">
      ${all.slice(0, 14).map((h) => `<button type="button" data-wiki-hit-type="${esc(h.type)}" data-wiki-hit-id="${esc(h.id)}" class="st-wiki-search-hit">
        <div class="st-wiki-search-hit-top">
          <span class="st-wiki-search-hit-title">${highlightText(h.title, q)}${h.draft ? ' <span class="st-wiki-mini-tag is-warn">Entwurf</span>' : ''}</span>
          <span class="st-wiki-mini-tag">${esc(h.badge)}</span>
        </div>
        <div class="st-wiki-search-hit-snip">${highlightText(h.snippet, q)}</div>
      </button>`).join('')}
    </div>
  </div>`;
}

function renderWikiBodyHtml() {
  if (WIKI.loading && !WIKI.loaded) {
    return `<div class="st-wiki-loading">⏳ Regelwerk (Wiki) wird geladen…</div>`;
  }
  if (WIKI.error && !WIKI.loaded) {
    return `<div class="st-wiki-note is-warn"><div class="st-wiki-note-lbl">Fehler</div><div class="st-wiki-note-body"><p>${esc(WIKI.error)}</p><button type="button" data-wiki-refresh="1" class="btn mt-2">Erneut versuchen</button></div></div>`;
  }
  if (WIKI.view === 'article') return renderArticleViewHtml();
  if (WIKI.view === 'glossary') return renderGlossaryViewHtml();
  if (WIKI.view === 'editor') return renderEditorViewHtml();
  if (WIKI.view === 'audit') return renderAuditViewHtml();
  if (WIKI.view === 'export') return renderExportViewHtml();
  return renderHomeViewHtml();
}

export function renderWikiModalHtml() {
  const canBack = WIKI.historyIdx > 0;
  const canFwd = WIKI.historyIdx < WIKI.history.length - 1;
  const bodyContent = renderWikiBodyHtml();

  return `<div data-action="close-modal-bg" class="modal-backdrop st-wiki-backdrop${WIKI.fullscreen ? ' is-fullscreen' : ''}">
    <div id="wikiShell" class="st-wiki-shell${WIKI.fullscreen ? ' is-fullscreen' : ''}" role="dialog" aria-modal="true" aria-label="Regelwerk (Wiki)">
      <header class="st-wiki-hdr">
        <div class="st-wiki-hdr-left">
          <button type="button" data-wiki-mob-nav="1" class="st-win-btn st-wiki-mob-btn" aria-label="Wiki-Menü öffnen">${icon('menu', 'w-4 h-4')}</button>
          <button type="button" data-wiki-nav="home" class="st-wiki-brand" title="Zur Wiki-Übersicht">
            ${icon('book', 'w-4 h-4 shrink-0')}
            <span class="truncate">Regelwerk (Wiki)</span>
          </button>
          <div class="st-wiki-hist">
            <button type="button" data-wiki-hist="back" ${canBack ? '' : 'disabled'} class="st-win-btn" aria-label="Zurück" title="Zurück">${icon('chevronLeft', 'w-4 h-4')}</button>
            <button type="button" data-wiki-hist="fwd" ${canFwd ? '' : 'disabled'} class="st-win-btn" aria-label="Vorwärts" title="Vorwärts">${icon('chevronRight', 'w-4 h-4')}</button>
          </div>
        </div>

        <div class="st-wiki-search-wrap">
          <span class="st-wiki-search-ic">${icon('search', 'w-3.5 h-3.5')}</span>
          <input id="wikiGlobalSearch" type="search" value="${esc(WIKI.search)}" autocomplete="off" placeholder="Regeln, Tags &amp; Glossar suchen…" aria-label="Regelwerk (Wiki) durchsuchen" class="inp st-wiki-inp st-wiki-search-inp"/>
          <button id="wikiSearchClear" type="button" data-wiki-search-clear="1" class="st-wiki-search-clr${WIKI.search ? '' : ' hidden'}" aria-label="Suche leeren">${icon('close', 'w-3.5 h-3.5')}</button>
          <div id="wikiSearchDdHost">${renderSearchDropdownHtml()}</div>
        </div>

        <div class="st-wiki-hdr-right">
          <button type="button" data-wiki-toggle-fs="1" class="btn py-1 px-2.5 text-xs st-wiki-fs-btn" title="${WIKI.fullscreen ? 'Zurück zum Schnell-Modal' : 'Als Vollbild öffnen'}">
            ${icon(WIKI.fullscreen ? 'minimize' : 'maximize', 'w-3.5 h-3.5')}
            <span class="hide-xs">${WIKI.fullscreen ? 'Kompakt' : 'Vollbild'}</span>
          </button>
          <button type="button" data-action="close-modal" aria-label="Schließen" class="st-modal-close">${icon('close', 'w-4 h-4')}</button>
        </div>
      </header>

      <div class="st-wiki-body">
        <div class="st-wiki-sb-backdrop${WIKI.mobileNavOpen ? ' is-open' : ''}" data-wiki-mob-close="1"></div>
        <aside id="wikiSidebar" data-scroll-key="wikiSidebar" class="st-wiki-sidebar${WIKI.mobileNavOpen ? ' is-open' : ''}" aria-label="Wiki-Navigation">
          ${renderSidebarInnerHtml()}
        </aside>
        <div id="wikiMainScroll" data-scroll-key="wikiMain" class="st-wiki-main">
          ${bodyContent}
        </div>
      </div>

      <div id="wikiHoverCard" class="st-wiki-hover hidden" role="tooltip"></div>
    </div>
  </div>`;
}

export function refreshWikiIfOpen(resetScroll = false) {
  if (typeof document === 'undefined' || UI.modal !== 'info') return;
  const mount = document.getElementById('modalMount');
  if (!mount) return;
  const oldShell = mount.querySelector('#wikiShell');
  const oldSb = oldShell?.querySelector('#wikiSidebar, .st-wiki-sidebar') || null;
  const oldMain = oldShell?.querySelector('#wikiMainScroll') || null;
  if (oldShell && oldSb && oldMain) {
    const prevSbScroll = oldSb.scrollTop || 0;
    WIKI.sidebarScrollTop = prevSbScroll;
    const prevMainScroll = resetScroll ? 0 : (oldMain.scrollTop || 0);
    const prevMetaScroll = resetScroll ? 0 : (oldMain.querySelector('.st-wiki-meta-col')?.scrollTop || 0);

    const backdrop = mount.querySelector('.st-wiki-backdrop');
    backdrop?.classList?.toggle('is-fullscreen', Boolean(WIKI.fullscreen));
    oldShell.classList?.toggle('is-fullscreen', Boolean(WIKI.fullscreen));
    oldShell.querySelector('.st-wiki-sb-backdrop')?.classList?.toggle('is-open', Boolean(WIKI.mobileNavOpen));
    oldSb.classList?.toggle('is-open', Boolean(WIKI.mobileNavOpen));

    const backBtn = oldShell.querySelector('[data-wiki-hist="back"]');
    if (backBtn) backBtn.disabled = !(WIKI.historyIdx > 0);
    const fwdBtn = oldShell.querySelector('[data-wiki-hist="fwd"]');
    if (fwdBtn) fwdBtn.disabled = !(WIKI.historyIdx < WIKI.history.length - 1);
    const fsBtn = oldShell.querySelector('[data-wiki-toggle-fs]');
    if (fsBtn) {
      fsBtn.title = WIKI.fullscreen ? 'Zurück zum Schnell-Modal' : 'Als Vollbild öffnen';
      fsBtn.innerHTML = `${icon(WIKI.fullscreen ? 'minimize' : 'maximize', 'w-3.5 h-3.5')}<span class="hide-xs">${WIKI.fullscreen ? 'Kompakt' : 'Vollbild'}</span>`;
    }
    oldShell.querySelector('#wikiHoverCard')?.classList?.add('hidden');

    oldSb.innerHTML = renderSidebarInnerHtml();
    oldSb.scrollTop = prevSbScroll;
    bindWikiSidebarEvents(oldShell);

    oldMain.innerHTML = renderWikiBodyHtml();
    bindWikiMainEvents(oldShell);
    oldMain.scrollTop = prevMainScroll;
    if (prevMetaScroll > 0) {
      const nextMeta = oldMain.querySelector('.st-wiki-meta-col');
      if (nextMeta) nextMeta.scrollTop = prevMetaScroll;
    }

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (oldSb.isConnected) oldSb.scrollTop = prevSbScroll;
        if (prevMainScroll > 0 && oldMain.isConnected) oldMain.scrollTop = prevMainScroll;
        if (prevMetaScroll > 0 && oldMain.isConnected) {
          const m = oldMain.querySelector('.st-wiki-meta-col');
          if (m) m.scrollTop = prevMetaScroll;
        }
      });
    }
    return;
  }

  const prevSbScroll = oldSb ? (oldSb.scrollTop || 0) : (WIKI.sidebarScrollTop || 0);
  const prevMainScroll = (!resetScroll && oldMain) ? (oldMain.scrollTop || 0) : 0;
  mount.innerHTML = renderWikiModalHtml();
  bindWikiModalEvents(mount);
  const nextSb = mount.querySelector('#wikiSidebar, .st-wiki-sidebar');
  if (nextSb && prevSbScroll > 0) nextSb.scrollTop = prevSbScroll;
  const nextMain = mount.querySelector('#wikiMainScroll');
  if (nextMain && prevMainScroll > 0) nextMain.scrollTop = prevMainScroll;
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (nextSb && prevSbScroll > 0 && nextSb.isConnected) nextSb.scrollTop = prevSbScroll;
      if (nextMain && prevMainScroll > 0 && nextMain.isConnected) nextMain.scrollTop = prevMainScroll;
    });
  }
}

function downloadBlob(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function startNewArticle() {
  if (!CLOUD.isAdmin) return;
  WIKI.editorDraft = {
    isNew: true,
    id: `artikel-${Date.now().toString(36)}`,
    title: 'Neuer Regelartikel',
    category: DEFAULT_CAT_ORDER[0],
    order: 50,
    status: 'draft',
    summary: '',
    tags: ['beta-referenz'],
    aliases: [],
    betaVerified: true,
    body: `## Kurzüberblick\n\nBeschreibe hier die Regel klar und verständlich. Tippe \`[[\`, um auf andere Artikel zu verlinken (z. B. [[Würfelsystem (W100)]]).\n\n:::merksatz Merksatz\nWichtiger Kernpunkt oder Hinweis.\n:::\n`,
    isGitBase: false,
    baseSnapshot: null
  };
  navigateWiki('editor', WIKI.editorDraft.id, false);
}

function startEditArticle(id) {
  if (!CLOUD.isAdmin) return;
  const art = WIKI.merged.articles.find((a) => a.id === id);
  if (!art) return;
  const baseSnap = WIKI.merged.baseArticleMap.get(id) || null;
  WIKI.editorDraft = {
    isNew: false,
    id: art.id,
    title: art.title,
    category: art.category,
    order: Number(art.order ?? 100),
    status: art.status === 'draft' ? 'draft' : 'published',
    summary: art.summary || '',
    tags: [...(art.tags || [])],
    aliases: [...(art.aliases || [])],
    betaVerified: art.betaVerified !== false,
    body: String(art.body || ''),
    isGitBase: Boolean(art.isGitBase),
    baseSnapshot: baseSnap ? {
      id: baseSnap.id,
      title: baseSnap.title,
      category: baseSnap.category,
      order: baseSnap.order,
      status: baseSnap.status,
      summary: baseSnap.summary,
      tags: baseSnap.tags,
      aliases: baseSnap.aliases,
      betaVerified: baseSnap.betaVerified,
      body: baseSnap.body
    } : null
  };
  navigateWiki('editor', art.id, false);
}

let keyListenerBound = false;
function ensureGlobalWikiKeys() {
  if (keyListenerBound || typeof document === 'undefined') return;
  keyListenerBound = true;
  document.addEventListener('keydown', (e) => {
    if (UI.modal !== 'info') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      const inp = document.getElementById('wikiGlobalSearch');
      if (inp) { e.preventDefault(); inp.focus(); inp.select(); }
    } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '')) {
      const inp = document.getElementById('wikiGlobalSearch');
      if (inp) { e.preventDefault(); inp.focus(); }
    }
  });
  document.addEventListener('click', (e) => {
    if (UI.modal !== 'info') return;
    const ddHost = document.getElementById('wikiSearchDdHost');
    if (!ddHost || !ddHost.childElementCount) return;
    if (e.target && e.target.closest && e.target.closest('.st-wiki-search-wrap')) return;
    ddHost.innerHTML = '';
  });
}

function bindWikiShellChrome(shell) {
  ensureGlobalWikiKeys();

  const sInp = shell.querySelector('#wikiGlobalSearch');
  const sDd = shell.querySelector('#wikiSearchDdHost');
  const sClr = shell.querySelector('#wikiSearchClear');
  const bindSearchHits = () => {
    if (!sDd) return;
    sDd.querySelectorAll('[data-wiki-hit-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.wikiHitType;
        const id = btn.dataset.wikiHitId;
        if (type === 'glossary') {
          WIKI.glossSearch = WIKI.search.trim();
          WIKI.glossCat = 'all';
          WIKI.search = '';
          navigateWiki('glossary', '');
        } else {
          WIKI.search = '';
          navigateWiki('article', id);
        }
      });
    });
  };
  sInp?.addEventListener('input', () => {
    WIKI.search = sInp.value;
    if (sClr) sClr.classList.toggle('hidden', !WIKI.search);
    if (sDd) { sDd.innerHTML = renderSearchDropdownHtml(); bindSearchHits(); }
  });
  bindSearchHits();
  sClr?.addEventListener('click', () => {
    WIKI.search = '';
    if (sInp) { sInp.value = ''; try { sInp.focus({ preventScroll: true }); } catch { sInp.focus(); } }
    if (sClr) sClr.classList.add('hidden');
    if (sDd) sDd.innerHTML = '';
  });

  shell.querySelectorAll('[data-wiki-toggle-fs]').forEach((b) => b.addEventListener('click', () => {
    WIKI.fullscreen = !WIKI.fullscreen;
    saveFullscreenPref(WIKI.fullscreen);
    refreshWikiIfOpen();
  }));
  shell.querySelectorAll('[data-wiki-mob-nav]').forEach((b) => b.addEventListener('click', () => {
    WIKI.mobileNavOpen = !WIKI.mobileNavOpen;
    refreshWikiIfOpen();
  }));
  shell.querySelectorAll('[data-wiki-mob-close]').forEach((b) => b.addEventListener('click', () => {
    WIKI.mobileNavOpen = false;
    refreshWikiIfOpen();
  }));
  shell.querySelectorAll('[data-wiki-hist]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.wikiHist === 'back' && WIKI.historyIdx > 0) {
      WIKI.historyIdx--;
      const h = WIKI.history[WIKI.historyIdx];
      navigateWiki(h.view, h.id, false);
    } else if (b.dataset.wikiHist === 'fwd' && WIKI.historyIdx < WIKI.history.length - 1) {
      WIKI.historyIdx++;
      const h = WIKI.history[WIKI.historyIdx];
      navigateWiki(h.view, h.id, false);
    }
  }));
  shell.querySelectorAll('.st-wiki-hdr [data-wiki-nav]').forEach((b) => b.addEventListener('click', () => navigateWiki(b.dataset.wikiNav, '')));

  const sbEl = shell.querySelector('#wikiSidebar, .st-wiki-sidebar');
  if (sbEl) {
    sbEl.addEventListener('scroll', () => {
      WIKI.sidebarScrollTop = sbEl.scrollTop || 0;
    }, { passive: true });
  }
}

function bindWikiSidebarEvents(shell) {
  const sb = shell.querySelector('#wikiSidebar, .st-wiki-sidebar');
  if (!sb) return;
  sb.querySelectorAll('[data-wiki-nav]').forEach((b) => b.addEventListener('click', () => navigateWiki(b.dataset.wikiNav, '')));
  sb.querySelectorAll('[data-wiki-toggle-cat]').forEach((b) => b.addEventListener('click', () => {
    const c = b.dataset.wikiToggleCat;
    WIKI.collapsedCats[c] = !WIKI.collapsedCats[c];
    refreshWikiIfOpen();
  }));
  sb.querySelectorAll('[data-wiki-open-art]').forEach((el) => {
    const open = () => navigateWiki('article', el.dataset.wikiOpenArt);
    el.addEventListener('click', open);
    if (el.getAttribute('role') === 'button') {
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    }
  });
  if (CLOUD.isAdmin) {
    sb.querySelectorAll('[data-wiki-new-art]').forEach((b) => b.addEventListener('click', startNewArticle));
  }
}

function bindWikiMainEvents(shellRoot) {
  const shell = shellRoot?.querySelector('#wikiMainScroll');
  if (!shell) return;

  const hoverCard = shellRoot.querySelector('#wikiHoverCard');
  let hoverTimer = null;
  const hideHover = () => {
    clearTimeout(hoverTimer);
    if (hoverCard) hoverCard.classList.add('hidden');
  };
  const showHover = (el, art) => {
    if (!hoverCard || (typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches)) return;
    const rect = el.getBoundingClientRect();
    const blCnt = (WIKI.merged.backlinks.get(art.id)?.size || 0) + (WIKI.merged.glossaryRefs.get(art.id)?.size || 0);
    hoverCard.innerHTML = `
      <div class="st-wiki-hover-top"><span>${esc(art.category)}</span><span class="tabular">← ${blCnt}</span></div>
      <div class="st-wiki-hover-title">${esc(art.title)}</div>
      <p class="st-wiki-hover-sum">${esc(art.summary || '')}</p>
    `;
    hoverCard.classList.remove('hidden');
    const w = hoverCard.offsetWidth || 290;
    const h = hoverCard.offsetHeight || 110;
    const left = Math.min(window.innerWidth - w - 12, Math.max(12, rect.left));
    let top = rect.bottom + 8;
    if (top + h > window.innerHeight - 12) top = Math.max(12, rect.top - h - 8);
    hoverCard.style.left = `${left}px`;
    hoverCard.style.top = `${top}px`;
  };

  shell.querySelectorAll('[data-wiki-nav]').forEach((b) => b.addEventListener('click', () => navigateWiki(b.dataset.wikiNav, '')));
  shell.querySelectorAll('[data-wiki-refresh]').forEach((b) => b.addEventListener('click', () => ensureWikiLoaded(true)));
  shell.querySelectorAll('[data-wiki-open-art]').forEach((el) => {
    const open = () => navigateWiki('article', el.dataset.wikiOpenArt);
    el.addEventListener('click', open);
    if (el.getAttribute('role') === 'button') {
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    }
  });

  // Home Filters
  shell.querySelectorAll('[data-wiki-cat]').forEach((b) => b.addEventListener('click', () => {
    WIKI.catFilter = b.dataset.wikiCat;
    refreshWikiIfOpen();
  }));
  shell.querySelectorAll('[data-wiki-tag]').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.wikiTag;
    WIKI.tagFilter = WIKI.tagFilter === t ? '' : t;
    refreshWikiIfOpen();
  }));
  shell.querySelectorAll('[data-wiki-reset-filters]').forEach((b) => b.addEventListener('click', () => {
    WIKI.catFilter = '';
    WIKI.tagFilter = '';
    refreshWikiIfOpen();
  }));
  shell.querySelectorAll('[data-wiki-jump-cat]').forEach((b) => b.addEventListener('click', () => {
    WIKI.catFilter = b.dataset.wikiJumpCat;
    WIKI.tagFilter = '';
    navigateWiki('home', '');
  }));
  shell.querySelectorAll('[data-wiki-jump-tag]').forEach((b) => b.addEventListener('click', () => {
    WIKI.tagFilter = b.dataset.wikiJumpTag;
    WIKI.catFilter = '';
    navigateWiki('home', '');
  }));

  // TOC, Backlinks & Wikilinks
  shell.querySelectorAll('[data-wiki-toc]').forEach((b) => b.addEventListener('click', () => {
    shell.querySelector(`#${CSS.escape ? CSS.escape(b.dataset.wikiToc) : b.dataset.wikiToc}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  shell.querySelectorAll('[data-wiki-bl-type]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.wikiBlType === 'glossary') navigateWiki('glossary', '');
    else navigateWiki('article', b.dataset.wikiBlId);
  }));
  const bindLinksIn = (container) => {
    container.querySelectorAll('[data-wiki-link]').forEach((el) => {
      const id = el.dataset.wikiLink;
      const anchor = el.dataset.wikiAnchor || '';
      const art = WIKI.merged.articles.find((a) => a.id === id);
      el.addEventListener('click', (e) => {
        e.preventDefault();
        hideHover();
        navigateWiki('article', id);
        if (anchor) {
          requestAnimationFrame(() => {
            document.getElementById(`wsec-${anchor}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        }
      });
      if (art) {
        el.addEventListener('mouseenter', () => { clearTimeout(hoverTimer); hoverTimer = setTimeout(() => showHover(el, art), 180); });
        el.addEventListener('mouseleave', hideHover);
      }
    });
  };
  bindLinksIn(shell);

  // Glossary Search & Filter
  const gInp = shell.querySelector('#wikiGlossSearchInp');
  gInp?.addEventListener('input', () => {
    WIKI.glossSearch = gInp.value;
    const pos = gInp.selectionStart || 0;
    refreshWikiIfOpen();
    const nextInp = document.getElementById('wikiGlossSearchInp');
    if (nextInp) { try { nextInp.focus({ preventScroll: true }); } catch { nextInp.focus(); } try { nextInp.setSelectionRange(pos, pos); } catch {} }
  });
  shell.querySelectorAll('[data-wiki-gcat]').forEach((b) => b.addEventListener('click', () => {
    WIKI.glossCat = b.dataset.wikiGcat;
    refreshWikiIfOpen();
  }));

  // Admin actions
  if (!CLOUD.isAdmin) return;

  shell.querySelectorAll('[data-wiki-new-art]').forEach((b) => b.addEventListener('click', startNewArticle));
  shell.querySelectorAll('[data-wiki-edit-art]').forEach((b) => b.addEventListener('click', () => startEditArticle(b.dataset.wikiEditArt)));
  shell.querySelectorAll('[data-wiki-dl-art]').forEach((b) => b.addEventListener('click', () => {
    const art = WIKI.merged.articles.find((a) => a.id === b.dataset.wikiDlArt);
    if (!art) return;
    downloadBlob(`${art.id}.md`, formatWikiArticleAsMarkdown(art), 'text/markdown;charset=utf-8');
    toast(`📥 ${art.id}.md heruntergeladen`);
  }));
  shell.querySelectorAll('[data-wiki-del-ask]').forEach((b) => b.addEventListener('click', () => { WIKI.confirmDelId = b.dataset.wikiDelAsk; refreshWikiIfOpen(); }));
  shell.querySelectorAll('[data-wiki-del-cancel]').forEach((b) => b.addEventListener('click', () => { WIKI.confirmDelId = ''; refreshWikiIfOpen(); }));
  shell.querySelectorAll('[data-wiki-del-confirm]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.wikiDelConfirm;
    const art = WIKI.merged.articles.find((a) => a.id === id);
    const ok = await sendWikiMutation({ op: 'deleteArticle', id, targetTitle: art?.title || id, targetCategory: art?.category || 'Wiki', isGitBase: Boolean(art?.isGitBase) }, '🗑️ Artikel gelöscht & protokolliert.');
    if (ok) navigateWiki('home', '');
  }));
  shell.querySelectorAll('[data-wiki-reset-ask]').forEach((b) => b.addEventListener('click', () => { WIKI.confirmResetId = b.dataset.wikiResetAsk; refreshWikiIfOpen(); }));
  shell.querySelectorAll('[data-wiki-reset-cancel]').forEach((b) => b.addEventListener('click', () => { WIKI.confirmResetId = ''; refreshWikiIfOpen(); }));
  shell.querySelectorAll('[data-wiki-reset-confirm]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.wikiResetConfirm;
    const art = WIKI.merged.articles.find((a) => a.id === id);
    const ok = await sendWikiMutation({ op: 'resetArticleOverride', id, targetTitle: art?.title || id, targetCategory: art?.category || 'Wiki' }, '↺ Artikel auf Git-Stand zurückgesetzt.');
    if (ok) { WIKI.confirmResetId = ''; navigateWiki('article', id, false); }
  }));

  // Glossary Admin
  shell.querySelectorAll('[data-wiki-gl-new]').forEach((b) => b.addEventListener('click', () => {
    WIKI.glossDraft = { isNew: true, id: `g-${Date.now().toString(36)}`, abbr: '', name: '', cat: WIKI.merged.glossaryCategories[0] || DEFAULT_GLOSSARY_CATS[0], desc: '', isGitBase: false, baseSnapshot: null };
    refreshWikiIfOpen();
  }));
  shell.querySelectorAll('[data-wiki-gl-edit]').forEach((b) => b.addEventListener('click', () => {
    const g = WIKI.merged.glossary.find((x) => x.id === b.dataset.wikiGlEdit);
    if (!g) return;
    const base = WIKI.merged.baseGlossaryMap.get(g.id) || null;
    WIKI.glossDraft = { isNew: false, ...g, isGitBase: Boolean(g.isGitBase), baseSnapshot: base ? { id: base.id, abbr: base.abbr, name: base.name, cat: base.cat, desc: base.desc } : null };
    refreshWikiIfOpen();
  }));
  shell.querySelectorAll('[data-wiki-gl-cancel]').forEach((b) => b.addEventListener('click', () => { WIKI.glossDraft = null; refreshWikiIfOpen(); }));
  shell.querySelectorAll('[data-wiki-gl-save]').forEach((b) => b.addEventListener('click', async () => {
    const d = WIKI.glossDraft;
    if (!d) return;
    const abbr = shell.querySelector('#wikiGlAbbr')?.value.trim() || '';
    const name = shell.querySelector('#wikiGlName')?.value.trim() || '';
    const cat = shell.querySelector('#wikiGlCat')?.value || DEFAULT_GLOSSARY_CATS[0];
    const desc = shell.querySelector('#wikiGlDesc')?.value.trim() || '';
    if (!abbr || !name) { toast('Bitte Kürzel und Namen ausfüllen.'); return; }
    const ok = await sendWikiMutation({
      op: 'upsertGlossary',
      isGitBase: Boolean(d.isGitBase),
      baseSnapshot: d.baseSnapshot,
      entry: { id: d.id, abbr, name, cat, desc }
    });
    if (ok) { WIKI.glossDraft = null; refreshWikiIfOpen(); }
  }));
  shell.querySelectorAll('[data-wiki-gl-del-ask]').forEach((b) => b.addEventListener('click', () => { WIKI.confirmDelGlossId = b.dataset.wikiGlDelAsk; refreshWikiIfOpen(); }));
  shell.querySelectorAll('[data-wiki-gl-del-confirm]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.wikiGlDelConfirm;
    const g = WIKI.merged.glossary.find((x) => x.id === id);
    const ok = await sendWikiMutation({ op: 'deleteGlossary', id, targetTitle: g ? `${g.abbr} · ${g.name}` : id, isGitBase: Boolean(g?.isGitBase) }, '🗑️ Glossar-Begriff entfernt.');
    if (ok) { WIKI.confirmDelGlossId = ''; refreshWikiIfOpen(); }
  }));
  shell.querySelectorAll('[data-wiki-gl-reset]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.wikiGlReset;
    const g = WIKI.merged.glossary.find((x) => x.id === id);
    await sendWikiMutation({ op: 'resetGlossaryOverride', id, targetTitle: g ? `${g.abbr} · ${g.name}` : id }, '↺ Begriff auf Git-Stand zurückgesetzt.');
  }));

  // Article Editor
  if (WIKI.view === 'editor' && WIKI.editorDraft) {
    const d = WIKI.editorDraft;
    const titleInp = shell.querySelector('#wikiEdTitle');
    const catSel = shell.querySelector('#wikiEdCat');
    const statSel = shell.querySelector('#wikiEdStatus');
    const sumInp = shell.querySelector('#wikiEdSummary');
    const ordInp = shell.querySelector('#wikiEdOrder');
    const aliInp = shell.querySelector('#wikiEdAliases');
    const bodyTa = shell.querySelector('#wikiEdBody');
    const acMenu = shell.querySelector('#wikiAcMenu');
    let ac = { open: false, start: 0, items: [], active: 0 };

    const syncDraftFromInputs = () => {
      if (titleInp) d.title = titleInp.value;
      if (catSel) d.category = catSel.value;
      if (statSel) d.status = statSel.value;
      if (sumInp) d.summary = sumInp.value;
      if (ordInp) d.order = Number(ordInp.value || 100);
      if (aliInp) d.aliases = aliInp.value.split(',').map((s) => s.trim()).filter(Boolean);
      if (bodyTa) d.body = bodyTa.value;
    };
    const updatePreview = () => {
      syncDraftFromInputs();
      const pt = shell.querySelector('#wikiPrevTitle');
      const ps = shell.querySelector('#wikiPrevSummary');
      const pb = shell.querySelector('#wikiPrevBody');
      if (pt) pt.textContent = d.title || 'Ohne Titel';
      if (ps) ps.textContent = d.summary || '';
      if (pb) {
        pb.innerHTML = parseWikiMarkdown(d.body, WIKI.merged.articles, WIKI.merged.aliasMap, true).html;
        bindLinksIn(pb);
      }
    };
    const closeAc = () => { ac.open = false; acMenu?.classList.add('hidden'); };
    const applyAc = (idx) => {
      const it = ac.items[idx];
      if (!it || !bodyTa) return;
      const caret = bodyTa.selectionStart || 0;
      const ins = `[[${it.title}]]`;
      bodyTa.value = bodyTa.value.slice(0, ac.start) + ins + bodyTa.value.slice(caret);
      const pos = ac.start + ins.length;
      bodyTa.focus();
      bodyTa.setSelectionRange(pos, pos);
      closeAc();
      updatePreview();
    };
    const renderAc = () => {
      if (!acMenu) return;
      acMenu.classList.remove('hidden');
      acMenu.innerHTML = ac.items.map((a, i) => `<button type="button" data-ac-i="${i}" class="st-wiki-ac-item${i === ac.active ? ' is-active' : ''}"><span>${esc(a.title)}</span><span class="t-mut">${esc(a.category)}</span></button>`).join('');
      acMenu.querySelectorAll('[data-ac-i]').forEach((b) => b.addEventListener('mousedown', (e) => { e.preventDefault(); applyAc(Number(b.dataset.acI)); }));
    };
    const checkAc = () => {
      if (!bodyTa) return;
      const caret = bodyTa.selectionStart || 0;
      const before = bodyTa.value.slice(0, caret);
      const openIdx = before.lastIndexOf('[[');
      if (openIdx === -1) { closeAc(); return; }
      const q = before.slice(openIdx + 2);
      if (q.includes(']]') || q.includes('\n')) { closeAc(); return; }
      const ql = q.toLowerCase();
      const items = WIKI.merged.articles.filter((a) => a.title.toLowerCase().includes(ql) || a.category.toLowerCase().includes(ql)).slice(0, 12);
      if (!items.length) { closeAc(); return; }
      ac = { open: true, start: openIdx, items, active: 0 };
      renderAc();
    };

    [titleInp, sumInp, ordInp, aliInp].forEach((el) => el?.addEventListener('input', updatePreview));
    [catSel, statSel].forEach((el) => el?.addEventListener('change', syncDraftFromInputs));
    bodyTa?.addEventListener('input', () => { updatePreview(); checkAc(); });
    bodyTa?.addEventListener('click', checkAc);
    bodyTa?.addEventListener('blur', () => setTimeout(closeAc, 160));
    bodyTa?.addEventListener('keydown', (e) => {
      if (!ac.open) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); ac.active = (ac.active + 1) % ac.items.length; renderAc(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); ac.active = (ac.active - 1 + ac.items.length) % ac.items.length; renderAc(); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); applyAc(ac.active); }
      else if (e.key === 'Escape') { e.preventDefault(); closeAc(); }
    });

    shell.querySelectorAll('[data-wiki-fmt]').forEach((btn) => btn.addEventListener('click', () => {
      if (!bodyTa) return;
      const start = bodyTa.selectionStart || 0;
      const end = bodyTa.selectionEnd || 0;
      const sel = bodyTa.value.slice(start, end);
      const map = {
        h2: `\n## ${sel || 'Überschrift'}\n`,
        h3: `\n### ${sel || 'Unterüberschrift'}\n`,
        bold: `**${sel || 'Wichtiger Begriff'}**`,
        list: `\n- Punkt 1\n- Punkt 2\n`,
        merksatz: `\n:::merksatz Merksatz\n${sel || 'Wichtiger Hinweis.'}\n:::\n`,
        warnung: `\n:::warnung Hinweis\n${sel || 'Worauf geachtet werden muss.'}\n:::\n`,
        beispiel: `\n:::beispiel Beispiel\n${sel || 'Durchgerechnetes Beispiel.'}\n:::\n`,
        formula: `\n:::formula Begriff | = | Teil A | + Teil B\n`,
        table: `\n| Spalte 1 | Spalte 2 |\n| --- | --- |\n| Wert A | Wert B |\n`,
        link: '[['
      };
      const snip = map[btn.dataset.wikiFmt] || '';
      bodyTa.value = bodyTa.value.slice(0, start) + snip + bodyTa.value.slice(end);
      const pos = start + snip.length;
      bodyTa.focus();
      bodyTa.setSelectionRange(pos, pos);
      updatePreview();
      if (btn.dataset.wikiFmt === 'link') checkAc();
    }));

    const renderTagChips = () => {
      const wrap = shell.querySelector('#wikiEdTagChips');
      if (!wrap) return;
      wrap.innerHTML = (d.tags || []).map((t) => `<span class="st-wiki-chip is-tag">#${esc(t)} <button type="button" data-wiki-rm-tag="${esc(t)}" class="st-wiki-tag-x" aria-label="Tag entfernen">×</button></span>`).join('');
      wrap.querySelectorAll('[data-wiki-rm-tag]').forEach((b) => b.addEventListener('click', () => {
        d.tags = (d.tags || []).filter((x) => x !== b.dataset.wikiRmTag);
        renderTagChips();
      }));
    };
    shell.querySelectorAll('[data-wiki-rm-tag]').forEach((b) => b.addEventListener('click', () => {
      d.tags = (d.tags || []).filter((x) => x !== b.dataset.wikiRmTag);
      renderTagChips();
    }));
    shell.querySelectorAll('[data-wiki-add-tag]').forEach((b) => b.addEventListener('click', () => {
      const t = normKey(b.dataset.wikiAddTag);
      if (t && !(d.tags || []).includes(t)) { d.tags = [...(d.tags || []), t]; renderTagChips(); }
    }));
    const tInp = shell.querySelector('#wikiEdTagInp');
    tInp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const t = normKey(tInp.value.replace(/^[#,]+/, ''));
        if (t && !(d.tags || []).includes(t)) { d.tags = [...(d.tags || []), t]; renderTagChips(); }
        tInp.value = '';
      }
    });

    shell.querySelectorAll('[data-wiki-ed-mode]').forEach((b) => b.addEventListener('click', () => {
      syncDraftFromInputs();
      WIKI.editorMode = b.dataset.wikiEdMode;
      refreshWikiIfOpen();
    }));
    shell.querySelectorAll('[data-wiki-ed-cancel]').forEach((b) => b.addEventListener('click', () => {
      const backId = d.isNew ? '' : d.id;
      WIKI.editorDraft = null;
      navigateWiki(backId ? 'article' : 'home', backId, false);
    }));
    shell.querySelectorAll('[data-wiki-ed-save]').forEach((b) => b.addEventListener('click', async () => {
      syncDraftFromInputs();
      if (!String(d.title || '').trim()) { toast('Bitte einen Titel eingeben.'); return; }
      const id = d.isNew ? slugifyWikiId(d.title) : d.id;
      const ok = await sendWikiMutation({
        op: 'upsertArticle',
        isGitBase: Boolean(d.isGitBase),
        baseSnapshot: d.baseSnapshot,
        article: {
          id,
          title: d.title.trim(),
          category: d.category || DEFAULT_CAT_ORDER[0],
          order: Number.isFinite(Number(d.order)) ? Number(d.order) : 100,
          status: d.status === 'draft' ? 'draft' : 'published',
          summary: d.summary || '',
          tags: d.tags || [],
          aliases: d.aliases || [],
          betaVerified: d.betaVerified !== false,
          body: d.body || ''
        }
      });
      if (ok) {
        WIKI.editorDraft = null;
        navigateWiki('article', id);
      }
    }));
  }

  // Audit filters
  const auInp = shell.querySelector('#wikiAuditSearchInp');
  auInp?.addEventListener('input', () => {
    WIKI.auditSearch = auInp.value;
    const pos = auInp.selectionStart || 0;
    refreshWikiIfOpen();
    const next = document.getElementById('wikiAuditSearchInp');
    if (next) { try { next.focus({ preventScroll: true }); } catch { next.focus(); } try { next.setSelectionRange(pos, pos); } catch {} }
  });
  shell.querySelector('#wikiAuditAdminSel')?.addEventListener('change', (e) => { WIKI.auditAdminFilter = e.target.value; refreshWikiIfOpen(); });
  shell.querySelector('#wikiAuditActSel')?.addEventListener('change', (e) => { WIKI.auditActionFilter = e.target.value; refreshWikiIfOpen(); });
  shell.querySelectorAll('[data-wiki-audit-toggle]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.wikiAuditToggle;
    WIKI.auditExpanded[id] = !WIKI.auditExpanded[id];
    refreshWikiIfOpen();
  }));

  // Export / Import
  shell.querySelectorAll('[data-wiki-exp-json]').forEach((b) => b.addEventListener('click', () => {
    const payload = {
      schemaVersion: 1,
      exportedAt: stamp(),
      categories: WIKI.merged.categories,
      glossaryCategories: WIKI.merged.glossaryCategories,
      articles: WIKI.merged.articles.map(({ sourceState, isGitBase, ...rest }) => rest),
      glossary: WIKI.merged.glossary.map(({ sourceState, isGitBase, ...rest }) => rest)
    };
    downloadBlob('scherbensturm-wiki-bundle.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    toast('📥 JSON-Bundle exportiert');
  }));
  shell.querySelectorAll('[data-wiki-exp-md]').forEach((b) => b.addEventListener('click', () => {
    const mdAll = WIKI.merged.articles.map(formatWikiArticleAsMarkdown).join('\n\n<!-- === -->\n\n');
    downloadBlob('scherbensturm-wiki-obsidian.md', mdAll, 'text/markdown;charset=utf-8');
    toast('📥 Markdown-Export heruntergeladen');
  }));
  shell.querySelectorAll('[data-wiki-exp-overrides]').forEach((b) => b.addEventListener('click', () => {
    const doc = WIKI.cloudDoc || { articleOverrides: {}, glossaryOverrides: {}, deletedArticleIds: [], deletedGlossaryIds: [] };
    downloadBlob('scherbensturm-wiki-live-overrides.json', JSON.stringify(doc, null, 2), 'application/json;charset=utf-8');
    toast('📥 Live-Änderungen exportiert');
  }));
  shell.querySelectorAll('[data-wiki-imp-json]').forEach((b) => b.addEventListener('click', async () => {
    const raw = shell.querySelector('#wikiImportJsonTa')?.value || '';
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || (!Array.isArray(parsed.articles) && !Array.isArray(parsed.glossary))) {
        throw new Error('JSON braucht articles und/oder glossary');
      }
      const ok = await sendWikiMutation({ op: 'importBundle', bundle: parsed }, '☁️ JSON-Import live übernommen & protokolliert.');
      if (ok) navigateWiki('home', '');
    } catch (err) {
      toast(`⚠️ Ungültiges JSON: ${err?.message || 'Fehler'}`);
    }
  }));
}

export function bindWikiModalEvents(root) {
  const shell = root?.querySelector('#wikiShell');
  if (!shell) return;
  bindWikiShellChrome(shell);
  bindWikiSidebarEvents(shell);
  bindWikiMainEvents(shell);
  const sbEl = shell.querySelector('#wikiSidebar, .st-wiki-sidebar');
  if (sbEl && WIKI.sidebarScrollTop > 0 && sbEl.scrollTop === 0) {
    sbEl.scrollTop = WIKI.sidebarScrollTop;
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => { if (sbEl.isConnected && WIKI.sidebarScrollTop > 0) sbEl.scrollTop = WIKI.sidebarScrollTop; });
    }
  }
}

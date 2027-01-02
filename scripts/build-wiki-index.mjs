import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const wikiDir = path.join(repoRoot, 'data', 'wiki');
const articlesDir = path.join(wikiDir, 'articles');
const glossaryPath = path.join(wikiDir, 'glossary.json');
const graphOutPath = path.join(wikiDir, 'graph.json');
const bundleOutPath = path.join(wikiDir, 'search-bundle.json');

function parseScalar(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+$/.test(s)) return Number(s);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
  }
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    const items = [];
    let cur = '';
    let quote = '';
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if ((ch === '"' || ch === "'") && inner[i - 1] !== '\\') {
        if (!quote) quote = ch;
        else if (quote === ch) quote = '';
        else cur += ch;
      } else if (ch === ',' && !quote) {
        const val = parseScalar(cur);
        if (val !== '') items.push(String(val));
        cur = '';
      } else {
        cur += ch;
      }
    }
    const last = parseScalar(cur);
    if (last !== '') items.push(String(last));
    return items;
  }
  return s;
}

export function parseFrontmatter(rawText) {
  const norm = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (!norm.startsWith('---\n')) {
    return { meta: {}, body: norm.trim() };
  }
  const endIdx = norm.indexOf('\n---', 4);
  if (endIdx === -1) {
    return { meta: {}, body: norm.trim() };
  }
  const fmBlock = norm.slice(4, endIdx);
  const afterEnd = norm.indexOf('\n', endIdx + 4);
  const body = (afterEnd === -1 ? '' : norm.slice(afterEnd + 1)).trim();
  const meta = {};
  const lines = fmBlock.split('\n');
  let activeListKey = '';
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && activeListKey) {
      if (!Array.isArray(meta[activeListKey])) meta[activeListKey] = [];
      const val = parseScalar(listMatch[1]);
      if (val !== '') meta[activeListKey].push(String(val));
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) {
      activeListKey = '';
      continue;
    }
    const key = kv[1].trim();
    const rest = kv[2].trim();
    if (rest === '') {
      meta[key] = [];
      activeListKey = key;
    } else {
      meta[key] = parseScalar(rest);
      activeListKey = '';
    }
  }
  return { meta, body };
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

function normKey(s) {
  return String(s || '').trim().toLowerCase();
}

export function buildWikiIndex() {
  mkdirSync(wikiDir, { recursive: true });
  const files = readdirSync(articlesDir)
    .filter((f) => f.endsWith('.md'))
    .sort((a, b) => a.localeCompare(b, 'de'));

  const articles = [];
  const aliasMap = new Map();
  const seenIds = new Set();

  for (const file of files) {
    const raw = readFileSync(path.join(articlesDir, file), 'utf8');
    const { meta, body } = parseFrontmatter(raw);
    const id = String(meta.id || file.replace(/\.md$/i, '')).trim();
    if (!id) throw new Error(`Fehlende Artikel-ID in ${file}`);
    if (seenIds.has(id)) throw new Error(`Doppelte Artikel-ID "${id}" in ${file}`);
    seenIds.add(id);

    const title = String(meta.title || id).trim();
    const category = String(meta.category || 'Sonstiges').trim();
    const order = Number.isFinite(Number(meta.order)) ? Number(meta.order) : 999;
    const status = meta.status === 'draft' ? 'draft' : 'published';
    const tags = Array.isArray(meta.tags)
      ? [...new Set(meta.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean))]
      : [];
    const aliases = Array.isArray(meta.aliases)
      ? [...new Set(meta.aliases.map((a) => String(a).trim()).filter(Boolean))]
      : [];
    const summary = String(meta.summary || '').trim();
    const betaVerified = meta.betaVerified !== false;
    const source = String(meta.source || 'git').trim();

    articles.push({
      id,
      file: `articles/${file}`,
      title,
      category,
      order,
      status,
      tags,
      aliases,
      summary,
      betaVerified,
      source,
      body
    });
  }

  articles.sort((a, b) => a.category.localeCompare(b.category, 'de') || a.order - b.order || a.title.localeCompare(b.title, 'de'));

  const idSet = new Set(articles.map((a) => a.id));
  const registerAlias = (key, targetId) => {
    const nk = normKey(key);
    if (!nk) return;
    if (!aliasMap.has(nk)) aliasMap.set(nk, targetId);
  };
  for (const a of articles) registerAlias(a.id, a.id);
  for (const a of articles) registerAlias(a.title, a.id);
  for (const a of articles) {
    for (const al of a.aliases) registerAlias(al, a.id);
  }

  const glossaryRaw = JSON.parse(readFileSync(glossaryPath, 'utf8'));
  const glossary = Array.isArray(glossaryRaw.entries) ? glossaryRaw.entries : (Array.isArray(glossaryRaw) ? glossaryRaw : []);
  const glossaryCats = Array.isArray(glossaryRaw.categories)
    ? glossaryRaw.categories
    : [...new Set(glossary.map((g) => g.cat).filter(Boolean))];

  const linksOut = {};
  const linksIn = {};
  const brokenLinks = [];
  for (const a of articles) {
    linksOut[a.id] = new Set();
    linksIn[a.id] = new Set();
  }

  const resolveTarget = (target) => {
    const nk = normKey(target);
    if (!nk) return '';
    if (aliasMap.has(nk)) return aliasMap.get(nk);
    if (idSet.has(target)) return target;
    return '';
  };

  for (const a of articles) {
    for (const lnk of extractWikiLinks(a.body)) {
      const targetId = resolveTarget(lnk.target);
      if (!targetId) {
        brokenLinks.push({ from: a.id, file: a.file, target: lnk.target, raw: lnk.raw });
        continue;
      }
      if (targetId !== a.id) {
        linksOut[a.id].add(targetId);
        linksIn[targetId].add(a.id);
      }
    }
  }

  const glossaryLinksIn = {};
  for (const a of articles) glossaryLinksIn[a.id] = new Set();
  for (const g of glossary) {
    for (const lnk of extractWikiLinks(g.desc || '')) {
      const targetId = resolveTarget(lnk.target);
      if (!targetId) {
        brokenLinks.push({ from: `glossary:${g.id}`, file: 'glossary.json', target: lnk.target, raw: lnk.raw });
        continue;
      }
      glossaryLinksIn[targetId].add(g.id);
    }
  }

  if (brokenLinks.length) {
    console.error(`FEHLER: ${brokenLinks.length} defekte [[Wikilinks]] gefunden:`);
    for (const b of brokenLinks) {
      console.error(`  - ${b.file} (${b.from}): ${b.raw}`);
    }
    process.exit(1);
  }

  const tagCounts = {};
  const catOrderPref = [
    'Grundlagen',
    'Würfelsystem',
    'Attribute & Werte',
    'Kampf & Aktionen',
    'Statuseffekte',
    'Ausrüstung & Handwerk',
    'Charakterfortschritt',
    'Optionale Spielweisen'
  ];
  const catSet = new Set(articles.map((a) => a.category));
  const categories = [
    ...catOrderPref.filter((c) => catSet.has(c)),
    ...[...catSet].filter((c) => !catOrderPref.includes(c)).sort((a, b) => a.localeCompare(b, 'de'))
  ];

  const nodes = {};
  for (const a of articles) {
    for (const t of a.tags) {
      tagCounts[t] = (tagCounts[t] || 0) + 1;
    }
    nodes[a.id] = {
      id: a.id,
      file: a.file,
      title: a.title,
      category: a.category,
      order: a.order,
      status: a.status,
      tags: a.tags,
      aliases: a.aliases,
      summary: a.summary,
      betaVerified: a.betaVerified,
      source: a.source,
      linksOut: [...linksOut[a.id]].sort(),
      linksIn: [...linksIn[a.id]].sort(),
      glossaryRefs: [...glossaryLinksIn[a.id]].sort()
    };
  }

  const aliasesObj = {};
  for (const [k, v] of [...aliasMap.entries()].sort((a, b) => a[0].localeCompare(b[0], 'de'))) {
    const targetNode = nodes[v];
    if (!targetNode) continue;
    if (k === normKey(v) || k === normKey(targetNode.title)) continue;
    aliasesObj[k] = v;
  }

  const tagsSorted = Object.fromEntries(
    Object.entries(tagCounts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'))
  );

  const graph = {
    schemaVersion: 1,
    note: 'Kompakter Knowledge-Graph (OHNE Artikel-Volltext) für Token-sparende Suche und Link-Navigation.',
    stats: {
      articles: articles.length,
      published: articles.filter((a) => a.status === 'published').length,
      drafts: articles.filter((a) => a.status === 'draft').length,
      glossaryEntries: glossary.length,
      edges: Object.values(nodes).reduce((sum, n) => sum + n.linksOut.length, 0)
    },
    categories,
    tags: tagsSorted,
    aliases: aliasesObj,
    nodes
  };

  const bundle = {
    schemaVersion: 1,
    categories,
    glossaryCategories: glossaryCats,
    articles: articles.map((a) => ({
      id: a.id,
      file: a.file,
      title: a.title,
      category: a.category,
      order: a.order,
      status: a.status,
      tags: a.tags,
      aliases: a.aliases,
      summary: a.summary,
      betaVerified: a.betaVerified,
      source: a.source,
      body: a.body
    })),
    glossary
  };

  // Ein Node pro Zeile: extrem kompakt für Token-Budget & ideal für gezieltes rg
  const nodeLines = Object.entries(nodes).map(([nid, nObj]) => `    ${JSON.stringify(nid)}: ${JSON.stringify(nObj)}`);
  const graphText = [
    '{',
    `  "schemaVersion": ${graph.schemaVersion},`,
    `  "note": ${JSON.stringify(graph.note)},`,
    `  "stats": ${JSON.stringify(graph.stats)},`,
    `  "categories": ${JSON.stringify(graph.categories)},`,
    `  "tags": ${JSON.stringify(graph.tags)},`,
    `  "aliases": ${JSON.stringify(graph.aliases)},`,
    '  "nodes": {',
    nodeLines.join(',\n'),
    '  }',
    '}'
  ].join('\n') + '\n';
  const bundleText = JSON.stringify(bundle) + '\n';

  writeFileSync(graphOutPath, graphText, 'utf8');
  writeFileSync(bundleOutPath, bundleText, 'utf8');

  const graphBytes = Buffer.byteLength(graphText, 'utf8');
  const bundleBytes = Buffer.byteLength(bundleText, 'utf8');
  console.log(
    `OK Wiki-Index erzeugt: ${articles.length} Artikel (${graph.stats.published} veröffentlicht, ${graph.stats.drafts} Entwurf), ` +
    `${glossary.length} Glossar-Einträge, ${graph.stats.edges} Graph-Kanten, 0 defekte Links | ` +
    `graph.json: ${(graphBytes / 1024).toFixed(1)} KB | search-bundle.json: ${(bundleBytes / 1024).toFixed(1)} KB`
  );
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  buildWikiIndex();
}

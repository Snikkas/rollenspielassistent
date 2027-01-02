import { icon } from './icons.js';

export const MAP_PALETTE_GRID = [
  '#000000', '#3f3f46', '#6b7280', '#9ca3af', '#d4d4d8', '#ffffff', '#991b1b', '#ff0000',
  '#f97316', '#facc15', '#22c55e', '#06b6d4', '#60a5fa', '#2563eb', '#9333ea', '#ec4899',
  '#e6b8a2', '#f3c6cc', '#fce2c4', '#fef3c7', '#d8edd3', '#cfe0e3', '#cfe0f5', '#d5e8fa',
  '#ddd6fe', '#eed6e5', '#d97f66', '#e68c94', '#f2c191', '#f7e097', '#b2d4a5', '#96bec7',
  '#9ec5f8', '#99c4e6', '#b8a6dc', '#d2a8c2', '#c83e2b', '#e06363', '#f2ad6e', '#fde06c',
  '#8bc377', '#7aa9b3', '#6da1f2', '#6ea8dc', '#9a7ec8', '#c17da3', '#a62a0d', '#cc0000',
  '#dd852d', '#ecc32e', '#5ea14a', '#44828f', '#3d74db', '#4688be', '#6e51a6', '#9b4a76',
  '#5c1a06', '#660000', '#7c4308', '#806400', '#2d571e', '#103c44', '#1f4488', '#0c3b6e'
];

export const MAP_STROKE_WIDTHS = [
  { id: 'thin', label: 'Dünn', width: 2, barH: 1.5 },
  { id: 'small', label: 'Schmal', width: 3, barH: 3 },
  { id: 'regular', label: 'Normal', width: 4, barH: 5 },
  { id: 'large', label: 'Groß', width: 8, barH: 8 },
  { id: 'xlarge', label: 'Sehr groß', width: 14, barH: 12, dot: true }
];

export function strokeWidthPreset(w) {
  const num = Number(w) || 4;
  let best = MAP_STROKE_WIDTHS[2];
  let bestDiff = Infinity;
  for (const p of MAP_STROKE_WIDTHS) {
    const d = Math.abs(p.width - num);
    if (d < bestDiff) { best = p; bestDiff = d; }
  }
  return best;
}

export const MAP_TEXT_FONTS = [
  { id: 'sans', label: 'Inter', stack: "'Inter', system-ui, sans-serif" },
  { id: 'arial', label: 'Arial', stack: 'Arial, Helvetica, sans-serif' },
  { id: 'serif', label: 'Georgia', stack: "Georgia, 'Times New Roman', serif" },
  { id: 'mono', label: 'Mono', stack: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  { id: 'cursive', label: 'Handschrift', stack: "'Segoe Print', 'Bradley Hand', cursive" }
];

export const MAP_TEXT_SIZES = [12, 14, 16, 18, 22, 26, 32, 42, 56, 72];

export function resolveTextFontStack(id) {
  const hit = MAP_TEXT_FONTS.find((f) => f.id === id);
  return hit ? hit.stack : MAP_TEXT_FONTS[0].stack;
}

export const MAP_MEASURE_SHAPES = [
  { id: 'line', label: 'Linie', icon: 'measureLine' },
  { id: 'square', label: 'Quadrat', icon: 'rect' },
  { id: 'radius', label: 'Kreis', icon: 'ellipse' },
  { id: 'angle', label: 'Kegel', icon: 'measureCone' },
  { id: 'beam', label: 'Strahl', icon: 'measureBeam' }
];

export const MAP_MEASURE_SNAPS = [
  { id: 'center', label: 'Zentrum', icon: 'snapCenter' },
  { id: 'corner', label: 'Ecke', icon: 'snapCorner' },
  { id: 'none', label: 'Kein', icon: 'snapNone' }
];

export function snapMeasurePoint(pt, snapMode = 'center', cellSize = 64, gridOn = true) {
  const x = Number(pt?.x) || 0;
  const y = Number(pt?.y) || 0;
  if (!gridOn || snapMode === 'none') return { x, y };
  const c = Number(cellSize) > 0 ? Number(cellSize) : 64;
  if (snapMode === 'corner') {
    return { x: Math.round(x / c) * c, y: Math.round(y / c) * c };
  }
  return {
    x: Math.floor(x / c) * c + c / 2,
    y: Math.floor(y / c) * c + c / 2
  };
}

function isLightHex(hex) {
  const m = String(hex || '').match(/^#([0-9a-fA-F]{6})$/);
  if (!m) return false;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return (r * 0.299 + g * 0.587 + b * 0.114) > 165;
}

export function railMenuMarkup(c) {
  const e = c.esc;
  const gm = Boolean(c.gm);
  const gridOn = Boolean(c.gridOn);
  const exportRows = (gm || c.offline)
    ? `<div class="map-fly-sep"></div>
       <button type="button" class="map-fly-item" data-map="export-map">${icon('download', 'w-4 h-4')}<span>Karte exportieren</span></button>
       <button type="button" class="map-fly-item" data-map="import-map">${icon('upload', 'w-4 h-4')}<span>Karte importieren</span></button>`
    : '';
  return `<div class="map-flyout" id="mapRailMenu" role="menu" aria-label="Kartenmenü">
    <a class="map-fly-item" href="?lobby=1">${icon('chevronLeft', 'w-4 h-4')}<span>Zur Lobby</span></a>
    ${gm ? `<button type="button" class="map-fly-item ${c.deckOpen ? 'on' : ''}" data-map="deck-toggle">${icon('layers', 'w-4 h-4')}<span>Kartenverwaltung</span></button>` : ''}
    <div class="map-fly-sep"></div>
    <button type="button" class="map-fly-item" data-map="fit">${icon('maximize', 'w-4 h-4')}<span>Ansicht einpassen</span></button>
    ${gm ? `<button type="button" class="map-fly-item ${gridOn ? 'on' : ''}" data-map="grid">${icon('grid', 'w-4 h-4')}<span>Raster ${gridOn ? 'ausblenden' : 'einblenden'}</span></button>` : ''}
    <button type="button" class="map-fly-item" data-map="map-opts">${icon('settings', 'w-4 h-4')}<span>Darstellung &amp; Optionen</span></button>
    ${exportRows}
  </div>`;
}

export function drawFlyoutMarkup(c) {
  const activePaint = c.tool === 'paint';
  const activePoly = c.tool === 'shape' && c.shapeKind === 'polygon';
  const activeRect = c.tool === 'shape' && c.shapeKind === 'rect';
  const activeCircle = c.tool === 'shape' && c.shapeKind === 'circle';
  const activeErase = c.tool === 'erase';
  return `<div class="map-flyout is-draw" id="mapDrawFlyout" role="menu" aria-label="Zeichenwerkzeuge">
    <button type="button" class="map-fly-item ${activePaint ? 'on' : ''}" data-map="draw-mode" data-mode="paint">${icon('freehand', 'w-4 h-4')}<span>Freihand</span><kbd class="map-fly-kbd">Strg+F</kbd></button>
    <button type="button" class="map-fly-item ${activePoly ? 'on' : ''}" data-map="draw-mode" data-mode="polygon">${icon('polyline', 'w-4 h-4')}<span>Linie / Polygon</span></button>
    <button type="button" class="map-fly-item ${activeRect ? 'on' : ''}" data-map="draw-mode" data-mode="rect">${icon('rect', 'w-4 h-4')}<span>Rechteck</span><kbd class="map-fly-kbd">Strg+D</kbd></button>
    <button type="button" class="map-fly-item ${activeCircle ? 'on' : ''}" data-map="draw-mode" data-mode="circle">${icon('ellipse', 'w-4 h-4')}<span>Ellipse / Kreis</span></button>
    <button type="button" class="map-fly-item ${activeErase ? 'on' : ''}" data-map="draw-mode" data-mode="erase">${icon('eraser', 'w-4 h-4')}<span>Radieren</span></button>
    <div class="map-fly-sep"></div>
    <button type="button" class="map-fly-item is-danger ${c.clearDrawArm ? 'armed' : ''}" data-map="draw-clear-all">${icon('trash', 'w-4 h-4')}<span>${c.clearDrawArm ? 'Wirklich alles löschen?' : 'Alle löschen'}</span></button>
  </div>`;
}

export function sideMarkup(c) {
  const tab = (id, label) => `<button type="button" class="map-tab ${!c.opts && c.sideTab === id ? 'on' : ''}" data-map="side-tab" data-tab="${id}">${label}</button>`;
  const watchDot = c.watchBadge?.active ? `<span class="map-tab-dot ${c.watchBadge.joined ? 'joined' : ''}" aria-hidden="true"></span>` : '';
  const pvDot = c.playerView ? `<span class="map-tab-dot is-pv" aria-hidden="true"></span>` : '';
  const tabs = `<div class="map-side-tabs">${c.chat ? tab('chat', 'Chat') : ''}${tab('chars', 'Charaktere')}${c.watch ? tab('watch', `Stream${watchDot}`) : ''}${c.gm ? tab('gallery', 'Galerie') : ''}<button type="button" class="map-tab map-gear-tab ${c.opts ? 'on' : ''}" data-map="map-opts" aria-label="Darstellung" data-tip="${c.playerView ? 'Spieleransicht aktiv – Optionen öffnen' : 'Farbschema, Standardfarbe, Würfelfeed'}">${icon('settings', 'w-3.5 h-3.5')}${pvDot}</button></div>`;
  const body = c.opts
    ? c.options
    : (c.sideTab === 'chat' && c.chat
      ? c.chatBody
      : (c.sideTab === 'watch' && c.watch
        ? c.watchBody
        : (c.sideTab === 'gallery' && c.gm ? c.gallery : c.chars)));
  return `<button type="button" class="map-side-arrow" data-map="toggle-chars" aria-expanded="${c.open ? 'true' : 'false'}" aria-label="${c.open ? 'Seitenleiste zuklappen' : 'Seitenleiste aufklappen'}">${icon(c.open ? 'chevronRight' : 'chevronLeft', 'w-4 h-4')}</button>
    <div class="map-side-main" ${c.open ? '' : 'hidden'}>${tabs}<div id="mapSideBody" class="map-side-body">${body}</div></div>`;
}

function escFallback(v) {
  return String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function normalizeJournalFolders(rawSections) {
  const src = Array.isArray(rawSections) && rawSections.length
    ? rawSections
    : [{ id: 'sec_std', name: 'Standardordner', parentId: '', open: true, members: [] }];
  const seen = new Set();
  const out = [];
  for (const s of src) {
    const id = String(s?.id || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name: String(s?.name || 'Ordner').trim() || 'Ordner',
      parentId: String(s?.parentId || '').trim(),
      open: s?.open !== false,
      members: Array.isArray(s?.members) ? s.members.map((m) => String(m || '').trim()).filter(Boolean) : []
    });
  }
  const byId = new Map(out.map((s) => [s.id, s]));
  out.forEach((s) => {
    if (!s.parentId || !byId.has(s.parentId) || s.parentId === s.id) { s.parentId = ''; return; }
    const trail = new Set([s.id]);
    let cur = s.parentId;
    while (cur && byId.has(cur)) {
      if (trail.has(cur)) { s.parentId = ''; break; }
      trail.add(cur);
      cur = byId.get(cur).parentId;
    }
  });
  return out;
}

function journalFolderPathOptions(sections, curSecId, esc) {
  const norm = normalizeJournalFolders(sections);
  const byId = new Map(norm.map((s) => [s.id, s]));
  const kids = new Map();
  norm.forEach((s) => {
    const p = s.parentId && byId.has(s.parentId) ? s.parentId : '';
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p).push(s);
  });
  const opts = [];
  const walk = (parentId, depth, trail) => {
    for (const f of (kids.get(parentId) || [])) {
      const prefix = depth > 0 ? '\u00a0'.repeat(Math.min(depth, 5) * 3) + '└ ' : '';
      const label = trail ? `${trail} / ${f.name}` : f.name;
      opts.push(`<option value="${esc(f.id)}" ${curSecId === f.id ? 'selected' : ''} title="${esc(label)}">${esc(prefix + f.name)}</option>`);
      walk(f.id, depth + 1, label);
    }
  };
  walk('', 0, '');
  return opts.join('');
}

function journalPersonRow(c, item, depth) {
  const esc = c.esc || escFallback;
  const isHandout = item.tokKind === 'handout';
  const isActor = item.tokKind === 'actor';
  const fallbackIco = isHandout ? 'fileText' : (item.isEnemy || isActor ? 'npc' : 'user');
  const thumb = item.img
    ? `<img class="map-jrn-ava" draggable="false" src="${esc(item.img)}" alt="">`
    : `<span class="map-jrn-ava is-empty" draggable="false" aria-hidden="true">${icon(fallbackIco, 'w-4 h-4')}</span>`;
  const canDragToMap = !isHandout && Boolean(c.gm || item.canControl);
  const canDragInTree = Boolean(c.gm || canDragToMap);
  const dragKind = isHandout ? 'handout' : item.drag;
  const dragKey = item.secKey || '';
  const dots = c.gm && item.dotsHtml
    ? `<span class="map-tok-dots">${item.dotsHtml}</span>`
    : (!c.gm ? `<i class="map-tok-dot vis-all map-jrn-player-dot" title="Für dich freigegeben"></i>` : '');
  const typeTag = c.gm && item.isEnemy
    ? `<span class="map-tok-type-tag enemy" title="NSC-Bogen (nur SL sofern nicht freigegeben)">NSC</span>`
    : (c.gm && isActor
      ? `<span class="map-tok-type-tag npc" title="Freies NPC-Token ohne Charakterbogen">Token</span>`
      : (c.gm && isHandout ? `<span class="map-tok-type-tag ho" title="Handout / Notiz">Handout</span>` : ''));
  const nameHtml = (isHandout || isActor)
    ? `<button type="button" class="map-jrn-name-btn" data-map="open-bio" data-bio-kind="${esc(item.tokKind)}" data-id="${esc(item.id)}" title="${isHandout ? 'Handout öffnen' : 'NPC-Bio &amp; SL-Notizen öffnen'}">${typeTag}<span class="truncate">${esc(item.name)}</span></button>`
    : `<span class="map-jrn-name" title="${esc(item.name)}">${typeTag}<span class="truncate">${esc(item.name)}</span></span>`;
  const link = item.href
    ? `<a class="btn map-jrn-act-btn ${item.editable ? '' : 'is-view'}" href="${esc(item.href)}" title="${item.editable ? 'Charakterbogen öffnen' : 'Fremden Charakterbogen schreibgeschützt ansehen'}" aria-label="${item.editable ? 'Charakterbogen öffnen' : 'Ansicht (schreibgeschützt)'}">${item.editable ? 'Bogen' : 'Ansicht'}</a>`
    : '';
  const gear = item.canOpts
    ? `<button type="button" class="btn map-tok-gear map-jrn-gear ${c.activeTokOpt === dragKey ? 'on' : ''}" data-map="tok-opts" data-tok-kind="${esc(item.tokKind)}" data-id="${esc(item.id)}" title="${c.gm ? 'Token-Optionen &amp; Sichtbarkeit' : 'Tokenbild'}" aria-label="Token-Optionen">${icon('settings', 'w-3.5 h-3.5')}</button>`
    : '';
  return `<article class="map-person map-jrn-item" data-sec-item="${esc(dragKey)}" style="--jrn-depth:${depth}">
    <div class="map-jrn-row ${canDragToMap ? '' : (canDragInTree ? 'tree-drag-only' : 'no-drag')}" draggable="${canDragInTree ? 'true' : 'false'}" data-drag-kind="${esc(dragKind)}" data-id="${esc(item.id)}" data-sec-key="${esc(dragKey)}" data-label="${esc(item.name)}" data-img="${esc(item.imgId || '')}" data-can-ctrl="${item.canControl ? '1' : '0'}">
      ${canDragToMap ? `<span class="map-drag map-jrn-grip" data-touch-drag="1" aria-hidden="true" title="Ziehen auf die Karte oder in einen Ordner">${icon('grip', 'w-3 h-3')}</span>` : ''}
      ${thumb}
      ${nameHtml}
      <div class="map-jrn-row-right">
        ${dots}
        ${gear}
        ${link}
      </div>
    </div>
  </article>`;
}

export function buildJournalTree(c) {
  const sections = normalizeJournalFolders(c?.sections);
  const byId = new Map(sections.map((s) => [s.id, s]));
  const placed = new Set(sections.flatMap((s) => s.members || []));
  const loose = [];
  (c?.chars || []).forEach((ch) => { if (ch?.id && !placed.has('char:' + ch.id)) loose.push('char:' + ch.id); });
  (c?.actors || []).forEach((a) => { if (a?.id && !placed.has('actor:' + a.id)) loose.push('actor:' + a.id); });
  (c?.handouts || []).forEach((h) => { if (h?.id && !placed.has('handout:' + h.id)) loose.push('handout:' + h.id); });
  const std = sections.find((s) => s.id === 'sec_std') || sections.find((s) => !s.parentId) || sections[0];
  const rawMembersMap = new Map();
  sections.forEach((s) => {
    const base = s.members || [];
    rawMembersMap.set(s.id, s.id === std.id ? [...base, ...loose.filter((k) => !base.includes(k))] : base.slice());
  });
  const childrenByParent = new Map();
  sections.forEach((s) => {
    const pid = s.parentId && byId.has(s.parentId) ? s.parentId : '';
    if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
    childrenByParent.get(pid).push(s);
  });
  const q = String(c?.query || '').trim().toLowerCase();
  const isItemPlayerVisible = (item) => {
    if (!item) return false;
    if (c?.gm) {
      if (item.perm?.visMode) return item.perm.visMode !== 'none';
      return false;
    }
    return true;
  };
  const buildNode = (sec, depth, ancestorMatched) => {
    const selfMatch = !q || ancestorMatched || sec.name.toLowerCase().includes(q);
    const allItems = (rawMembersMap.get(sec.id) || []).map((key) => lookup(c, key)).filter(Boolean);
    const matchedItems = q
      ? allItems.filter((it) => selfMatch || String(it.name || '').toLowerCase().includes(q))
      : allItems;
    const childNodes = (childrenByParent.get(sec.id) || [])
      .map((child) => buildNode(child, depth + 1, selfMatch))
      .filter(Boolean);
    const totalAllItems = allItems.length + childNodes.reduce((acc, ch) => acc + ch.totalAllItems, 0);
    const totalVisibleItems = matchedItems.length + childNodes.reduce((acc, ch) => acc + ch.totalVisibleItems, 0);
    const playerVisibleCount = allItems.filter(isItemPlayerVisible).length + childNodes.reduce((acc, ch) => acc + ch.playerVisibleCount, 0);
    // STRIKTE Ordner-Sichtbarkeitsregel: Spieler sehen Ordner NUR wenn direkt oder in einem Unterordner >=1 sichtbarer Eintrag liegt
    if (!c?.gm && totalVisibleItems === 0) return null;
    if (q && totalVisibleItems === 0 && !sec.name.toLowerCase().includes(q)) return null;
    const forceOpen = Boolean(q && childNodes.some((ch) => ch.totalVisibleItems > 0 || ch.selfMatch));
    return {
      ...sec,
      depth,
      selfMatch: Boolean(q && sec.name.toLowerCase().includes(q)),
      open: forceOpen ? true : sec.open,
      items: matchedItems,
      children: childNodes,
      totalAllItems,
      totalVisibleItems,
      playerVisibleCount
    };
  };
  const roots = (childrenByParent.get('') || [])
    .map((sec) => buildNode(sec, 0, false))
    .filter(Boolean);
  const flat = [];
  const collectFlat = (nodes) => {
    for (const n of nodes) {
      flat.push(n);
      collectFlat(n.children);
    }
  };
  collectFlat(roots);
  return {
    roots,
    flat,
    totalItems: roots.reduce((acc, r) => acc + r.totalVisibleItems, 0),
    hasLoose: loose.length > 0
  };
}

function renderJournalNode(c, node, siblingsCount, siblingIndex) {
  const esc = c.esc || escFallback;
  const editing = Boolean(c.gm && c.secEdit === node.id);
  const open = node.open !== false;
  const titleHtml = editing
    ? `<input class="inp map-jrn-rename-inp" data-map="sec-name" data-id="${esc(node.id)}" value="${esc(node.name)}" maxlength="40" aria-label="Ordnername"><button type="button" class="btn map-sec-pen" data-map="sec-save" data-id="${esc(node.id)}" aria-label="Namen speichern" title="Speichern">${checkIcon()}</button>`
    : `<strong class="map-jrn-fld-name" title="${esc(node.name)}">${esc(node.name)}</strong><span class="map-jrn-cnt" title="Einträge in diesem Ordner">${node.totalVisibleItems}</span>${c.gm && node.playerVisibleCount === 0 ? `<span class="map-gm-tag" title="Für Spieler unsichtbar – enthält keine freigegebenen Einträge">Nur SL</span>` : ''}`;
  const tools = c.gm && !editing ? `<div class="map-jrn-fld-tools">
      <button type="button" class="btn map-jrn-ico-btn" data-map="sec-add-sub" data-id="${esc(node.id)}" title="Unterordner in „${esc(node.name)}“ erstellen" aria-label="Unterordner erstellen">${icon('folderPlus', 'w-3 h-3')}</button>
      <button type="button" class="btn map-jrn-ico-btn" data-map="sec-edit" data-id="${esc(node.id)}" title="Ordner umbenennen" aria-label="Ordner umbenennen">${penIcon()}</button>
      <button type="button" class="btn map-jrn-ico-btn" data-map="sec-order" data-id="${esc(node.id)}" data-dir="-1" ${siblingIndex ? '' : 'disabled'} title="Nach oben" aria-label="Nach oben">${icon('arrowUp', 'w-3 h-3')}</button>
      <button type="button" class="btn map-jrn-ico-btn" data-map="sec-order" data-id="${esc(node.id)}" data-dir="1" ${siblingIndex < siblingsCount - 1 ? '' : 'disabled'} title="Nach unten" aria-label="Nach unten">${icon('arrowDown', 'w-3 h-3')}</button>
      <button type="button" class="btn map-jrn-ico-btn is-danger" data-map="sec-del" data-id="${esc(node.id)}" title="Ordner löschen (Inhalte bleiben erhalten)" aria-label="Ordner löschen">${icon('trash', 'w-3 h-3')}</button>
    </div>` : '';
  const bodyItems = node.items.map((it) => journalPersonRow(c, it, node.depth + 1)).join('');
  const bodyKids = node.children.map((ch, idx) => renderJournalNode(c, ch, node.children.length, idx)).join('');
  const emptyHint = (!bodyItems && !bodyKids && c.gm) ? `<p class="map-note map-jrn-empty" style="--jrn-depth:${node.depth + 1}">Leer – Einträge oder Ordner hierher ziehen.</p>` : '';
  return `<section class="map-sec map-jrn-fld" data-sec-drop="${esc(node.id)}" style="--jrn-depth:${node.depth}">
    <div class="map-jrn-fld-row" ${c.gm && !editing ? `draggable="true" data-drag-kind="sec-folder" data-drag-id="${esc(node.id)}" data-id="${esc(node.id)}"` : ''}>
      <button type="button" class="map-jrn-toggle" data-map="sec-toggle" data-id="${esc(node.id)}" aria-expanded="${open ? 'true' : 'false'}" aria-label="${open ? 'Ordner zuklappen' : 'Ordner aufklappen'}" title="${open ? 'Zuklappen' : 'Aufklappen'}">${icon(open ? 'minus' : 'plus', 'w-3 h-3')}</button>
      ${titleHtml}
      ${tools}
    </div>
    <div class="map-jrn-children" ${open ? '' : 'hidden'}>${bodyItems}${bodyKids}${emptyHint}</div>
  </section>`;
}

export function journalTreeMarkup(c) {
  const tree = buildJournalTree(c);
  if (!tree.roots.length) {
    if (String(c?.query || '').trim()) {
      return `<p class="map-note map-jrn-no-res">Keine Treffer für „${(c.esc || escFallback)(c.query)}“.</p>`;
    }
    return c?.gm
      ? `<p class="map-note map-jrn-no-res">Noch keine Ordner oder Einträge vorhanden.</p>`
      : `<p class="map-note map-jrn-no-res">Derzeit sind keine Charaktere, Tokens oder Handouts für dich freigegeben.</p>`;
  }
  return tree.roots.map((n, i) => renderJournalNode(c, n, tree.roots.length, i)).join('');
}

export function charListMarkup(c) {
  const esc = c.esc || escFallback;
  const q = String(c.query || '');
  const legend = c.gm
    ? `<div class="map-tok-legend" title="Legende der farbigen Punkte neben jedem Eintrag">
        <span><i class="map-tok-dot vis-all"></i>Alle Spieler</span>
        <span><i class="map-tok-dot vis-some"></i>Ausgewählte</span>
        <span><i class="map-tok-dot ctrl-on"></i>Kontrolle</span>
        <span><i class="map-tok-dot vis-none"></i>Nur SL</span>
      </div>`
    : '';
  const search = `<div class="map-jrn-search">
    <span class="map-jrn-search-ico" aria-hidden="true">${icon('search', 'w-3.5 h-3.5')}</span>
    <input type="search" class="inp map-jrn-search-inp" data-map="jrn-search" value="${esc(q)}" placeholder="Nach Name oder Ordner suchen..." aria-label="Journal durchsuchen">
    ${q ? `<button type="button" class="map-jrn-search-clr" data-map="jrn-search-clear" aria-label="Suche leeren" title="Suche leeren">${icon('close', 'w-3 h-3')}</button>` : ''}
  </div>`;
  const acts = `<div class="map-jrn-acts">
    <button type="button" class="btn map-jrn-cnotes-btn" data-map="open-cnotes" title="Kampagnennotizen als Fenster öffnen">${icon('bookOpen', 'w-3.5 h-3.5')}<span>Kampagnennotizen</span></button>
    ${c.gm ? `<button type="button" class="btn btn-pri" data-map="actor-add" title="Freies NPC-Token ohne Charakterbogen anlegen">${icon('plus', 'w-3.5 h-3.5')}<span>Token</span></button>
    <button type="button" class="btn" data-map="handout-add" title="Neues Handout mit Text, Bild &amp; SL-Notizen erstellen">${icon('fileText', 'w-3.5 h-3.5')}<span>Handout</span></button>
    <button type="button" class="btn" data-map="sec-add" title="Neuen Ordner auf oberster Ebene anlegen">${icon('folderPlus', 'w-3.5 h-3.5')}<span>Ordner</span></button>` : ''}
  </div>`;
  return `<div class="map-jrn">${search}${acts}${legend}<div id="mapJrnTree" class="map-jrn-tree">${journalTreeMarkup(c)}</div></div>`;
}

function penIcon() {
  return icon('edit', 'w-3 h-3');
}
function checkIcon() {
  return icon('check', 'w-3 h-3');
}
function mapIcon() {
  return `<span class="map-map-icon" aria-hidden="true">${icon('map', 'w-7 h-7')}</span>`;
}

function buildPermDots(c, perm, ownerName) {
  const esc = c.esc || escFallback;
  const dots = [];
  if (perm.visMode === 'all') {
    dots.push(`<i class="map-tok-dot vis-all" title="Sichtbar im Journal: Alle Spieler"></i>`);
  } else if (perm.visMode === 'users' && (perm.visUsers || []).length) {
    const names = perm.visUsers.map((u) => (c.players || []).find((p) => p.toLowerCase() === u) || u).join(', ');
    dots.push(`<i class="map-tok-dot vis-some" title="Sichtbar im Journal für: ${esc(names)}"></i>`);
  } else {
    dots.push(`<i class="map-tok-dot vis-none" title="Im Journal nur für Spielleitung sichtbar"></i>`);
  }
  if (perm.ctrlMode === 'all') {
    dots.push(`<i class="map-tok-dot ctrl-on" title="Kontrolle auf Spielbereich: Alle Spieler"></i>`);
  } else if (perm.ctrlMode === 'users' && (perm.ctrlUsers || []).length) {
    const names = perm.ctrlUsers.map((u) => (c.players || []).find((p) => p.toLowerCase() === u) || u).join(', ');
    dots.push(`<i class="map-tok-dot ctrl-on" title="Kontrolle auf Spielbereich für: ${esc(names)}"></i>`);
  } else if (perm.ctrlMode === 'default' && ownerName) {
    dots.push(`<i class="map-tok-dot ctrl-own" title="Kontrolle auf Spielbereich: ${esc(ownerName)} (Besitzer)"></i>`);
  }
  return dots.join('');
}

export function buildPermEditorHtml(c, kind, id, perm, ownerName) {
  const players = Array.isArray(c.players) ? c.players : [];
  const visSet = new Set((perm.visUsers || []).map((u) => String(u).toLowerCase()));
  const ctrlSet = new Set((perm.ctrlUsers || []).map((u) => String(u).toLowerCase()));
  const visUserChecks = perm.visMode === 'users'
    ? `<div class="map-perm-users">${players.length ? players.map((u) => `<label class="map-check"><input type="checkbox" data-map="tok-vis-user" data-tok-kind="${kind}" data-id="${c.esc(id)}" data-user="${c.esc(u.toLowerCase())}" ${visSet.has(u.toLowerCase()) ? 'checked' : ''}>${c.esc(u)}</label>`).join('') : '<span class="map-note">Keine Spieler in der Kampagne.</span>'}</div>`
    : '';
  const ctrlUserChecks = perm.ctrlMode === 'users'
    ? `<div class="map-perm-users">${players.length ? players.map((u) => `<label class="map-check"><input type="checkbox" data-map="tok-ctrl-user" data-tok-kind="${kind}" data-id="${c.esc(id)}" data-user="${c.esc(u.toLowerCase())}" ${ctrlSet.has(u.toLowerCase()) ? 'checked' : ''}>${c.esc(u)}</label>`).join('') : '<span class="map-note">Keine Spieler in der Kampagne.</span>'}</div>`
    : '';
  const defCtrlLbl = ownerName ? `Standard (${ownerName})` : 'Standard (nur SL)';
  return `<div class="map-perm-box" data-perm-box="${kind}:${c.esc(id)}">
    <label class="map-note"><span class="inline-flex items-center gap-1">${icon('eye', 'w-3.5 h-3.5')}Sichtbar (Journal &amp; Ordner)</span>
      <select class="inp" data-map="tok-vis-mode" data-tok-kind="${kind}" data-id="${c.esc(id)}">
        <option value="none" ${perm.visMode === 'none' ? 'selected' : ''}>Nur Spielleitung</option>
        <option value="all" ${perm.visMode === 'all' ? 'selected' : ''}>Alle Spieler</option>
        <option value="users" ${perm.visMode === 'users' ? 'selected' : ''}>Ausgewählte Spieler</option>
      </select>
    </label>
    ${visUserChecks}
    <label class="map-note"><span class="inline-flex items-center gap-1">${icon('sliders', 'w-3.5 h-3.5')}Kontrolle (Spielbereich)</span>
      <select class="inp" data-map="tok-ctrl-mode" data-tok-kind="${kind}" data-id="${c.esc(id)}">
        <option value="default" ${perm.ctrlMode === 'default' ? 'selected' : ''}>${c.esc(defCtrlLbl)}</option>
        <option value="none" ${perm.ctrlMode === 'none' ? 'selected' : ''}>Nur Spielleitung</option>
        <option value="all" ${perm.ctrlMode === 'all' ? 'selected' : ''}>Alle Spieler</option>
        <option value="users" ${perm.ctrlMode === 'users' ? 'selected' : ''}>Ausgewählte Spieler</option>
      </select>
    </label>
    ${ctrlUserChecks}
  </div>`;
}

export function tokenOptionsMarkup(c) {
  const esc = c.esc;
  const sections = normalizeJournalFolders(c.sections);
  const secKey = `${c.kind}:${c.id}`;
  const curSec = memberOf({ sections }, secKey);
  const secOpts = journalFolderPathOptions(sections, curSec, esc);
  const face = c.img
    ? `<img class="map-tok-dlg-ava" src="${esc(c.img)}" alt="">`
    : `<span class="map-tok-dlg-ava empty">${esc(String(c.name || '?').slice(0, 2).toUpperCase())}</span>`;
  const subtitle = c.kind === 'actor'
    ? 'Freies NPC-Token'
    : (c.isEnemy ? 'NSC-Bogen' : (c.ownerName ? `Besitzer: ${c.ownerName}` : 'Charakter'));
  const generalSec = c.kind === 'actor'
    ? `<section class="map-tok-sec">
        <h3>Allgemein</h3>
        <label class="map-note">Tokenname
          <input class="inp" data-map="actor-name" data-id="${esc(c.id)}" value="${esc(c.name || '')}" maxlength="40" placeholder="Tokenname...">
        </label>
        <button type="button" class="btn" data-map="open-bio" data-bio-kind="actor" data-id="${esc(c.id)}">${icon('fileText', 'w-3.5 h-3.5')}Bio &amp; SL-Notizen öffnen</button>
      </section>`
    : (c.href ? `<section class="map-tok-sec">
        <h3>Charakter</h3>
        <a class="btn" href="${esc(c.href)}">${icon(c.editable === false ? 'eye' : 'externalLink', 'w-3.5 h-3.5')}${c.editable === false ? 'Charakterbogen ansehen (schreibgeschützt)' : 'Charakterbogen öffnen'}</a>
      </section>` : '');
  const imgSec = c.kind === 'actor'
    ? `<section class="map-tok-sec">
        <h3>Tokenbild</h3>
        <div class="map-tok-img-row">
          ${face}
          <div class="map-tok-img-acts">
            <button type="button" class="btn map-img-btn" data-map="actor-img" data-id="${esc(c.id)}">${imgIcon()} Bild wählen</button>
          </div>
        </div>
      </section>`
    : `<section class="map-tok-sec">
        <h3>Tokenbild</h3>
        <div class="map-tok-img-row">
          ${face}
          <div class="map-tok-img-acts">
            <button type="button" class="btn" data-map="char-sheet-img" data-id="${esc(c.id)}">Charakterbogen-Bild</button>
            <button type="button" class="btn" data-map="char-own-img" data-id="${esc(c.id)}">Eigenes Bild</button>
          </div>
        </div>
      </section>`;
  const gmSecs = c.gm
    ? `<section class="map-tok-sec">
        <h3>Organisation</h3>
        <label class="map-note">Ordner
          <select class="inp" data-map="sec-move" data-key="${esc(secKey)}">${secOpts}</select>
        </label>
        ${c.kind === 'char' ? `<label class="map-check"><input type="checkbox" data-map="tok-default-unlinked" data-id="${esc(c.id)}" ${c.defaultUnlinked ? 'checked' : ''}>Neue Tokens unverknüpft platzieren (eigenständige LP/mLP/AP/mAP je Kopie)</label>` : ''}
      </section>
      <section class="map-tok-sec">
        <h3>Sichtbarkeit &amp; Kontrolle</h3>
        ${buildPermEditorHtml(c, c.kind, c.id, c.perm, c.isEnemy ? '' : (c.ownerName || ''))}
      </section>`
    : '';
  const dangerSec = (c.gm && c.kind === 'actor')
    ? `<section class="map-tok-sec danger">
        <h3>Aktionen</h3>
        <button type="button" class="btn btn-reset" data-map="actor-del" data-id="${esc(c.id)}">${icon('trash', 'w-3.5 h-3.5')}${c.delArmed ? 'Wirklich löschen?' : 'NPC-Token löschen'}</button>
      </section>`
    : '';
  return `<div class="map-tok-dlg-head">
      <div class="map-tok-dlg-title">
        ${face}
        <div>
          <h2 id="mapTokOptTitle">${esc(c.name || 'Token')}</h2>
          <p class="map-note">${esc(subtitle)}</p>
        </div>
      </div>
      <button type="button" class="btn map-marker-x" data-map="tok-opts-close" aria-label="Schließen">${icon('close', 'w-4 h-4')}</button>
    </div>
    <div class="map-tok-dlg-body">
      ${generalSec}
      ${imgSec}
      ${gmSecs}
      ${dangerSec}
    </div>
    <div class="map-tok-dlg-foot">
      <button type="button" class="btn btn-pri" data-map="tok-opts-close">Fertig</button>
    </div>`;
}

function escapeNl2br(text, esc) {
  const clean = String(text || '').trim();
  if (!clean) return '';
  return esc(clean).replace(/\r?\n/g, '<br>');
}

export function handoutModalMarkup(c) {
  const esc = c.esc || escFallback;
  const gm = Boolean(c.gm);
  const isActor = c.kind === 'actor';
  const item = c.item || {};
  const draft = c.draft || {};
  const editMode = Boolean(gm && c.editMode);
  const title = editMode ? (draft.title ?? (isActor ? item.name : item.title) ?? '') : ((isActor ? item.name : item.title) || (isActor ? 'NPC-Token' : 'Handout'));
  const img = c.img || '';
  const zoomed = Boolean(c.zoomed && img);
  const bio = String((editMode ? draft.bio : item.bio) || '');
  const gmNotes = gm ? String((editMode ? draft.gmNotes : item.gmNotes) || '') : '';
  const visMode = ['none', 'all', 'users'].includes(draft.visMode) ? draft.visMode : (['none', 'all', 'users'].includes(item.visMode) ? item.visMode : 'none');
  const visUsers = new Set((Array.isArray(draft.visUsers) ? draft.visUsers : (Array.isArray(item.visUsers) ? item.visUsers : [])).map((u) => String(u).toLowerCase()));
  const players = Array.isArray(c.players) ? c.players : [];
  const sections = normalizeJournalFolders(c.sections);
  const curSecId = c.curSecId || memberOf({ sections }, `${isActor ? 'actor' : 'handout'}:${item.id || ''}`);
  const headIco = isActor ? 'npc' : 'fileText';

  const headActions = gm && !editMode
    ? `<button type="button" class="btn btn-pri map-ho-head-btn" data-map="ho-show" title="Dieses Fenster jetzt bei allen berechtigten Spielern einblenden (setzt Sichtbarkeit ggf. auf Alle)">${icon('eye', 'w-3.5 h-3.5')}<span>Spielern zeigen</span></button>
       <button type="button" class="btn map-ho-head-btn" data-map="ho-edit" title="Titel, Bild, Bio, Sichtbarkeit &amp; SL-Notizen bearbeiten">${icon('edit', 'w-3.5 h-3.5')}<span>Bearbeiten</span></button>`
    : '';

  let bodyHtml = '';
  let footHtml = '';

  if (editMode) {
    const secOpts = journalFolderPathOptions(sections, curSecId, esc);
    const visChecks = visMode === 'users'
      ? `<div class="map-perm-users">${players.length ? players.map((u) => `<label class="map-check"><input type="checkbox" class="map-ho-vis-user" value="${esc(u.toLowerCase())}" ${visUsers.has(u.toLowerCase()) ? 'checked' : ''}>${esc(u)}</label>`).join('') : '<span class="map-note">Keine Spieler in der Kampagne.</span>'}</div>`
      : '';
    bodyHtml = `<div class="map-ho-edit-grid">
      <label class="map-note">Titel
        <input id="mapHoTitle" class="inp" type="text" maxlength="64" value="${esc(title)}" placeholder="${isActor ? 'Tokenname...' : 'Handout-Titel...'}">
      </label>
      <label class="map-note">Ordner
        <select id="mapHoFolder" class="inp">${secOpts}</select>
      </label>
      <label class="map-note">Sichtbar für Spieler
        <select id="mapHoVisMode" class="inp" data-map="ho-vis-mode">
          <option value="none" ${visMode === 'none' ? 'selected' : ''}>Nur Spielleitung</option>
          <option value="all" ${visMode === 'all' ? 'selected' : ''}>Alle Spieler</option>
          <option value="users" ${visMode === 'users' ? 'selected' : ''}>Ausgewählte Spieler</option>
        </select>
      </label>
      ${visChecks}
      <div class="map-ho-img-editor">
        ${img ? `<img class="map-ho-thumb" src="${esc(img)}" alt="">` : `<span class="map-ho-thumb is-empty" aria-hidden="true">${icon('image', 'w-6 h-6')}</span>`}
        <div class="map-ho-img-acts">
          <button type="button" class="btn" data-map="ho-img-upload">${icon('upload', 'w-3.5 h-3.5')}<span>Bild wählen</span></button>
          ${img ? `<button type="button" class="btn btn-reset" data-map="ho-img-clear">${icon('trash', 'w-3.5 h-3.5')}<span>Entfernen</span></button>` : ''}
        </div>
      </div>
      <label class="map-note">Bio &amp; Info (sichtbar für berechtigte Spieler)
        <textarea id="mapHoBio" class="inp map-ho-ta" rows="5" maxlength="${isActor ? 4000 : 8000}" placeholder="Beschreibung, Hintergrund oder Notiz zum Teilen...">${esc(bio)}</textarea>
      </label>
      <div class="map-gm-box" title="Nur für Spielleitung &amp; Admin sichtbar – wird niemals an Spieler übertragen">
        <div class="map-gm-box-head">
          <span>SL-Notizen</span>
          <span class="map-gm-tag">Nur SL</span>
        </div>
        <textarea id="mapHoGmNotes" class="inp map-ho-ta" rows="4" maxlength="${isActor ? 4000 : 8000}" placeholder="Geheime Spielleiter-Notizen (nur für SL &amp; Admin)...">${esc(gmNotes)}</textarea>
      </div>
    </div>`;
    footHtml = `${!isActor ? `<button type="button" class="btn btn-reset map-ho-del-btn" data-map="ho-del">${icon('trash', 'w-3.5 h-3.5')}<span>${c.delArmed ? 'Wirklich löschen?' : 'Löschen'}</span></button>` : ''}
      <span class="map-ho-foot-spacer"></span>
      <button type="button" class="btn" data-map="ho-edit-cancel">Abbrechen</button>
      <button type="button" class="btn btn-pri" data-map="ho-save">${icon('save', 'w-3.5 h-3.5')}<span>Speichern</span></button>`;
  } else {
    const picBlock = img
      ? `<div class="map-ho-pic-wrap">
          <img class="map-ho-pic" src="${esc(img)}" alt="${esc(title)}">
          <button type="button" class="btn map-ho-zoom-btn" data-map="ho-zoom" aria-label="${zoomed ? 'Verkleinern' : 'Vergrößern'}" title="${zoomed ? 'Großansicht schließen' : 'Bild vergrößern'}">${icon(zoomed ? 'minimize' : 'maximize', 'w-3.5 h-3.5')}</button>
        </div>`
      : '';
    const gmBlock = gm
      ? `<hr class="map-ho-sep">
         <div class="map-gm-box" title="Nur für Spielleitung &amp; Admin sichtbar – wird nicht an Spieler gesendet">
           <div class="map-gm-box-head">
             <span>SL-Notizen (nur für Spielleitung)</span>
             <span class="map-gm-tag">Nur SL</span>
           </div>
           <div class="map-ho-text">${gmNotes.trim() ? escapeNl2br(gmNotes, esc) : '<span class="map-note">Noch keine SL-Notizen hinterlegt.</span>'}</div>
         </div>`
      : '';
    const lightbox = zoomed
      ? `<div class="map-ho-lightbox" data-map="ho-zoom" role="button" tabindex="0" aria-label="Großansicht schließen">
          <img src="${esc(img)}" alt="${esc(title)}">
          <button type="button" class="btn map-ho-lb-close" data-map="ho-zoom" aria-label="Schließen">${icon('close', 'w-4 h-4')}</button>
        </div>`
      : '';
    bodyHtml = `<div class="map-ho-tabs" role="tablist">
        <span class="map-ho-tab on" role="tab" aria-selected="true">Bio &amp; Info</span>
        ${gm && isActor ? `<button type="button" class="btn map-ho-tab-btn" data-map="tok-opts" data-tok-kind="actor" data-id="${esc(item.id)}" title="Tokenbild, Ordner &amp; Sichtbarkeit">${icon('settings', 'w-3.5 h-3.5')}<span>Token-Optionen</span></button>` : ''}
      </div>
      <div class="map-ho-view">
        ${picBlock}
        <div class="map-ho-text">${bio.trim() ? escapeNl2br(bio, esc) : '<span class="map-note">Noch keine Beschreibung eingetragen.</span>'}</div>
        ${gmBlock}
      </div>${lightbox}`;
    footHtml = `<button type="button" class="btn btn-pri" data-map="ho-close">Schließen</button>`;
  }

  return `<div class="map-tok-dlg-head map-ho-head">
      <div class="map-tok-dlg-title">
        <span class="map-ho-head-ico" aria-hidden="true">${icon(headIco, 'w-4 h-4')}</span>
        <div class="min-w-0">
          <h2 id="mapHoDlgTitle">${esc(title || (isActor ? 'NPC-Token' : 'Handout'))}</h2>
          <p class="map-note">${isActor ? 'Freies NPC-Token' : 'Handout / Notiz'}${gm && item.visMode === 'none' ? ' · Nur SL' : ''}</p>
        </div>
      </div>
      <div class="map-ho-head-acts">
        ${headActions}
        <button type="button" class="btn map-marker-x" data-map="ho-close" aria-label="Schließen" title="Schließen (Esc)">${icon('close', 'w-4 h-4')}</button>
      </div>
    </div>
    <div class="map-tok-dlg-body map-ho-body">${bodyHtml}</div>
    <div class="map-tok-dlg-foot map-ho-foot">${footHtml}</div>`;
}

function lookup(c, key) {
  const [kind, id] = String(key).split(':');
  if (kind === 'char') {
    const ch = (c.chars || []).find((x) => x.id === id);
    if (!ch) return null;
    const isEnemy = Boolean(c.isEnemy && c.isEnemy(ch.id));
    const mine = Boolean(c.gm || (c.own && c.own(ch.id)));
    const editable = Boolean(c.gm || (c.canEditChar && c.canEditChar(ch.id)));
    const canCtrl = Boolean(c.gm || (c.canCtrlChar && c.canCtrlChar(ch.id)));
    const perm = c.gm && c.getPerm ? c.getPerm('char', ch.id) : { visMode: 'all', visUsers: [], ctrlMode: 'default', ctrlUsers: [] };
    const ownerName = c.ownerOf ? c.ownerOf(ch.id) : '';
    const imgId = c.charImage ? c.charImage(ch.id) : '';
    const showHref = !isEnemy || c.gm;
    return {
      id: ch.id,
      tokKind: 'char',
      secKey: 'char:' + ch.id,
      name: ch.name || 'Charakter',
      img: imgId && c.image ? c.image(imgId) : (c.portrait ? c.portrait(ch.id) : ''),
      imgId,
      drag: 'token',
      href: showHref ? `?char=${encodeURIComponent(ch.id)}${editable ? '' : '&view=1'}` : '',
      editable,
      canControl: canCtrl,
      canOpts: Boolean(mine),
      isEnemy,
      perm,
      dotsHtml: c.gm ? buildPermDots(c, perm, isEnemy ? '' : ownerName) : ''
    };
  }
  if (kind === 'handout') {
    const h = (c.handouts || []).find((x) => x.id === id);
    if (!h) return null;
    const perm = c.gm
      ? { visMode: ['none', 'all', 'users'].includes(h.visMode) ? h.visMode : (h.show ? 'all' : 'none'), visUsers: Array.isArray(h.visUsers) ? h.visUsers : [], ctrlMode: 'none', ctrlUsers: [] }
      : { visMode: 'all', visUsers: [], ctrlMode: 'none', ctrlUsers: [] };
    return {
      id: h.id,
      tokKind: 'handout',
      secKey: 'handout:' + h.id,
      name: h.title || 'Handout',
      img: h.imgId && c.image ? c.image(h.imgId) : '',
      imgId: h.imgId || '',
      drag: 'handout',
      canControl: false,
      canOpts: false,
      isHandout: true,
      perm,
      dotsHtml: c.gm ? buildPermDots(c, perm, '') : ''
    };
  }
  const a = (c.actors || []).find((x) => x.id === id);
  if (!a) return null;
  const canCtrl = Boolean(c.gm || a.canControl || (c.canCtrlActor && c.canCtrlActor(a.id)));
  const perm = c.gm && c.getPerm ? c.getPerm('actor', a.id) : { visMode: a.show ? 'all' : 'none', visUsers: [], ctrlMode: 'default', ctrlUsers: [] };
  return {
    id: a.id,
    tokKind: 'actor',
    secKey: 'actor:' + a.id,
    name: a.name || 'Token',
    img: a.imgId && c.image ? c.image(a.imgId) : '',
    imgId: a.imgId || '',
    drag: 'actor',
    canControl: canCtrl,
    canOpts: Boolean(c.gm),
    isActor: true,
    perm,
    dotsHtml: c.gm ? buildPermDots(c, perm, '') : ''
  };
}

function memberOf(c, key) {
  return (c.sections || []).find((s) => (s.members || []).includes(key))?.id || (c.sections?.[0]?.id || 'sec_std');
}

function imgIcon() {
  return icon('image', 'w-4 h-4');
}

export function galleryMarkup(c) {
  const esc = c.esc;
  const folderTree = Array.isArray(c.folderTree) ? c.folderTree : (Array.isArray(c.folders) ? c.folders.map((f) => ({ ...f, depth: 0, open: true, hasKids: false, totalCount: (c.counts || {})[f.id] || 0 })) : []);
  const selFolder = c.selectedFolder ?? '__all__';
  const sort = c.sort || 'date-desc';
  const folderPathById = c.folderPathById instanceof Map
    ? c.folderPathById
    : new Map((c.folders || folderTree).map((f) => [f.id, f.name]));
  const folderRows = folderTree.map((f) => {
    const editing = c.editingFolderId === f.id;
    const armed = c.delArmFolderId === f.id;
    const toggleBtn = f.hasKids
      ? `<button type="button" class="map-fld-exp" data-map="gfld-toggle" data-id="${esc(f.id)}" aria-label="${f.open ? 'Zuklappen' : 'Aufklappen'}">${icon(f.open ? 'chevronDown' : 'chevronRight', 'w-3 h-3')}</button>`
      : `<span class="map-fld-exp empty" aria-hidden="true"></span>`;
    const inner = editing
      ? `<input class="inp map-fld-inp" data-map="gfld-name" data-id="${esc(f.id)}" value="${esc(f.name)}" maxlength="40" aria-label="Ordnername"><button type="button" class="btn map-fld-act" data-map="gfld-save" data-id="${esc(f.id)}" aria-label="Speichern">${checkIcon()}</button>`
      : `<button type="button" class="map-fld-btn" data-map="gfld-select" data-id="${esc(f.id)}"><span class="map-fld-ico" aria-hidden="true">${icon('folder', 'w-3.5 h-3.5')}</span><span class="map-fld-label">${esc(f.name)}</span><span class="map-fld-cnt">${f.totalCount ?? 0}</span></button>
         <span class="map-fld-tools">
           <button type="button" class="map-fld-act" data-map="gfld-add-sub" data-id="${esc(f.id)}" title="Unterordner in „${esc(f.name)}“ erstellen" aria-label="Unterordner erstellen">${icon('plus', 'w-3 h-3')}</button>
           <button type="button" class="map-fld-act" data-map="gfld-edit" data-id="${esc(f.id)}" title="Ordner umbenennen" aria-label="Ordner umbenennen">${penIcon()}</button>
           <button type="button" class="map-fld-act del ${armed ? 'armed' : ''}" data-map="gfld-del" data-id="${esc(f.id)}" title="${armed ? 'Klick bestätigen: Inhalte wandern eine Ebene höher!' : 'Ordner löschen (Bilder & Unterordner bleiben erhalten)'}" aria-label="Ordner löschen">${icon(armed ? 'check' : 'close', 'w-3 h-3')}</button>
         </span>`;
    return `<div class="map-gal-fld ${selFolder === f.id ? 'on' : ''}" style="--depth:${f.depth || 0}" draggable="${editing ? 'false' : 'true'}" data-drag-kind="gal-folder" data-id="${esc(f.id)}" data-label="${esc(f.name)}" data-gal-folder-drop="${esc(f.id)}">${toggleBtn}${inner}</div>`;
  }).join('');
  const crumbsArr = Array.isArray(c.breadcrumbs) ? c.breadcrumbs : [];
  const crumbsHtml = crumbsArr.length > 1
    ? `<nav class="map-gal-crumbs" aria-label="Ordnerpfad">${crumbsArr.map((b, i, arr) => `<button type="button" class="map-deck-crumb ${i === arr.length - 1 ? 'cur' : ''}" data-map="gfld-select" data-id="${esc(b.id)}">${esc(b.label)}</button>`).join('<span class="map-deck-sep" aria-hidden="true">›</span>')}</nav>`
    : '';
  const items = (c.items || []).map((g) => {
    const fTag = selFolder === '__all__' && g.folderId && folderPathById.has(g.folderId)
      ? `<small class="map-gal-ftag">${icon('folder', 'w-3 h-3')}${esc(folderPathById.get(g.folderId))}</small>`
      : '';
    return `<div class="map-row map-gal-row" draggable="true" data-drag-kind="gallery" data-id="${esc(g.id)}" data-label="${esc(g.name || 'Bild')}">
      ${c.image(g.id) ? `<img class="map-avatar" draggable="false" src="${esc(c.image(g.id))}" alt="">` : `<span class="map-avatar"></span>`}
      <span class="map-gal-info"><span class="map-name">${esc(g.name || 'Bild')}</span>${fTag}</span>
      <button type="button" class="btn map-tok-gear ${c.activeGalId === g.id ? 'on' : ''}" data-map="gal-opts" data-id="${esc(g.id)}" title="Bildoptionen & Originalgröße" aria-label="Bildoptionen">${icon('settings', 'w-3.5 h-3.5')}</button>
    </div>`;
  }).join('');
  const addFolderTitle = c.selectedFolderName
    ? `Unterordner in „${c.selectedFolderName}“ erstellen`
    : 'Neuen Ordner in der Hauptebene erstellen';
  const emptyMsg = c.selectedHasSubfolders
    ? '<p class="map-note">Keine Bilder direkt in diesem Ordner (Unterordner oben auswählen).</p>'
    : '<p class="map-note">Keine Bilder in diesem Ordner.</p>';
  return `<div class="map-gal-head">
      <div class="map-gal-actions">
        <button type="button" class="btn btn-pri" data-map="gallery-add">${icon('plus', 'w-3.5 h-3.5')}Bild laden</button>
        <button type="button" class="btn" data-map="gfld-add" title="${esc(addFolderTitle)}">${icon('folderPlus', 'w-3.5 h-3.5')}Ordner</button>
      </div>
      <label class="map-note map-gal-sort">Sortierung
        <select class="inp" data-map="gal-sort" aria-label="Galerie sortieren">
          <option value="date-desc" ${sort === 'date-desc' ? 'selected' : ''}>Uploaddatum (Neueste)</option>
          <option value="date-asc" ${sort === 'date-asc' ? 'selected' : ''}>Uploaddatum (Älteste)</option>
          <option value="name-asc" ${sort === 'name-asc' ? 'selected' : ''}>Alphabetisch (A–Z)</option>
          <option value="name-desc" ${sort === 'name-desc' ? 'selected' : ''}>Alphabetisch (Z–A)</option>
        </select>
      </label>
    </div>
    <div class="map-gal-folders" aria-label="Galerie-Ordner">
      <div class="map-gal-fld ${selFolder === '__all__' ? 'on' : ''}" style="--depth:0">
        <span class="map-fld-exp empty" aria-hidden="true"></span>
        <button type="button" class="map-fld-btn" data-map="gfld-select" data-id="__all__"><span class="map-fld-ico" aria-hidden="true">${icon('image', 'w-3.5 h-3.5')}</span><span class="map-fld-label">Alle Bilder</span><span class="map-fld-cnt">${c.totalCount || 0}</span></button>
      </div>
      <div class="map-gal-fld ${selFolder === '' ? 'on' : ''}" style="--depth:0" data-gal-folder-drop="">
        <span class="map-fld-exp empty" aria-hidden="true"></span>
        <button type="button" class="map-fld-btn" data-map="gfld-select" data-id=""><span class="map-fld-ico" aria-hidden="true">${icon('home', 'w-3.5 h-3.5')}</span><span class="map-fld-label">Hauptebene</span><span class="map-fld-cnt">${c.rootCount || 0}</span></button>
      </div>
      ${folderRows}
    </div>
    ${crumbsHtml}
    <p class="map-note">Bilder auf Karte oder Ordner ziehen · Ordner aufeinander ziehen zum Verschachteln.</p>
    <div class="map-list">${items || emptyMsg}</div>`;
}

export function galleryModalMarkup(c) {
  const esc = c.esc;
  const g = c.item;
  const curFid = String(g.folderId || '');
  const optionsList = Array.isArray(c.folderOptions)
    ? c.folderOptions
    : (Array.isArray(c.folders) ? c.folders.map((f) => ({ id: f.id, label: f.name })) : []);
  const folderOpts = `<option value="" ${curFid === '' ? 'selected' : ''}>Hauptebene (Kein Ordner)</option>`
    + optionsList.map((f) => `<option value="${esc(f.id)}" ${curFid === f.id ? 'selected' : ''}>${esc(String(f.label || '').replace(/📁\s*/g, ''))}</option>`).join('');
  const metaParts = [];
  if (c.natW && c.natH) metaParts.push(`${c.natW} × ${c.natH} px`);
  if (c.formatLabel) metaParts.push(c.formatLabel);
  if (c.sizeKb) metaParts.push(`${c.sizeKb} KB`);
  if (c.dateStr) metaParts.push(c.dateStr);
  const fitCls = c.fitMode ? 'fit' : 'orig';
  const imgTag = c.url
    ? `<img class="map-gal-img ${fitCls}" src="${esc(c.url)}" alt="${esc(g.name || 'Bild')}" ${!c.fitMode && c.natW && c.natH ? `width="${c.natW}" height="${c.natH}"` : ''}>`
    : '<p class="map-note">Lade Bild…</p>';
  return `<div class="map-tok-dlg-head">
      <div class="map-tok-dlg-title">
        <div>
          <h2 id="mapGalDlgTitle">${esc(g.name || 'Bild')}</h2>
          <p class="map-note">${esc(metaParts.join(' · ') || 'Galeriebild')}</p>
        </div>
      </div>
      <div class="map-gal-head-acts">
        <button type="button" class="btn" data-map="gal-fit-toggle" title="Zwischen Originalgröße und Einpassen wechseln">${c.fitMode ? '100% Original' : 'Einpassen'}</button>
        <button type="button" class="btn map-marker-x" data-map="gal-close" aria-label="Schließen">${icon('close', 'w-4 h-4')}</button>
      </div>
    </div>
    <div class="map-gal-stage ${fitCls}">
      ${imgTag}
    </div>
    <div class="map-gal-ctrl">
      <div class="map-gal-row-ctrl">
        <label class="map-note map-gal-field">Name
          <div class="map-gal-inline">
            <input id="mapGalRename" class="inp" maxlength="48" value="${esc(g.name || 'Bild')}" data-id="${esc(g.id)}">
            <button type="button" class="btn" data-map="gal-rename" data-id="${esc(g.id)}">Umbenennen</button>
          </div>
        </label>
        <label class="map-note map-gal-field">Ordner
          <select class="inp" data-map="gal-folder-pick" data-id="${esc(g.id)}">${folderOpts}</select>
        </label>
      </div>
      <div class="map-gal-foot-acts">
        <button type="button" class="btn btn-pri" data-map="gal-download" data-id="${esc(g.id)}">${icon('download', 'w-3.5 h-3.5')}Herunterladen${c.formatLabel ? ` (${esc(c.formatLabel)})` : ''}</button>
        <button type="button" class="btn btn-reset" data-map="gal-del" data-id="${esc(g.id)}">${icon('trash', 'w-3.5 h-3.5')}Löschen</button>
      </div>
    </div>`;
}

export function mapSettingsMarkup(c) {
  const s = c.settings;
  const colors = ['lp', 'mlp', 'ap', 'map'].map((k) => {
    const label = { lp: 'LP', mlp: 'mLP', ap: 'AP', map: 'mAP' }[k];
    return `<label class="map-gear-color-chip"><span>${label}</span><input type="color" data-map="res-color" data-key="${k}" value="${c.resColors[k] || c.fallback[k]}"></label>`;
  }).join('');
  const layerLabel = { play: 'Token', map: 'Map', gm: 'GM' };
  const objList = Array.isArray(c.objects) ? c.objects : [];
  const objs = c.objOpen
    ? objList.map((o) => `<div class="map-row ${c.selectedId === o.id ? 'on' : ''}">
        <button type="button" data-map="z-step" data-dir="1" data-id="${c.esc(o.id)}" data-layer="${o.layer}" aria-label="Nach vorne" title="Nach vorne">${icon('arrowUp', 'w-3.5 h-3.5')}</button>
        <button type="button" data-map="z-step" data-dir="-1" data-id="${c.esc(o.id)}" data-layer="${o.layer}" aria-label="Nach hinten" title="Nach hinten">${icon('arrowDown', 'w-3.5 h-3.5')}</button>
        <button type="button" data-map="select-obj" data-id="${c.esc(o.id)}" data-layer="${o.layer}"><span>${c.esc(o.label)}</span></button>
        <span class="map-note">${layerLabel[o.layer] || o.layer}</span>
        <button type="button" class="btn" data-map="del" data-id="${c.esc(o.id)}" data-layer="${o.layer}" aria-label="Löschen">${icon('close', 'w-3.5 h-3.5')}</button>
      </div>`).join('')
    : '';
  const face = c.thumb ? `<img src="${c.esc(c.thumb)}" alt="">` : mapIcon();
  const curFid = String(c.currentFolderId || '');
  const folderOpts = `<option value="" ${curFid === '' ? 'selected' : ''}>Hauptebene (Kein Ordner)</option>`
    + (c.folderOptions || []).map((f) => `<option value="${c.esc(f.id)}" ${curFid === f.id ? 'selected' : ''}>${c.esc(String(f.label || '').replace(/📁\s*/g, ''))}</option>`).join('');
  const fowMode = s.fowMode === 'static' ? 'static' : (s.fowMode === 'dynamic' ? 'dynamic' : 'off');
  const fowDimPct = Math.max(10, Math.min(95, Math.round((Number(s.fowDimOpacity) || 0.62) * 100)));
  const fowSec = `<section class="map-gear-sec">
      <h3 class="map-gear-sec-title"><span class="inline-flex items-center gap-1.5">${icon('fowMask', 'w-3.5 h-3.5')}Fog of War</span></h3>
      <label class="map-gear-field">
        <span class="map-note">Modus</span>
        <select id="mapFowMode" class="inp" data-map="fow-mode-sel">
          <option value="off" ${fowMode === 'off' ? 'selected' : ''}>Aus</option>
          <option value="static" ${fowMode === 'static' ? 'selected' : ''}>Statisches Fog of War</option>
          <option value="dynamic" ${fowMode === 'dynamic' ? 'selected' : ''}>Dynamisches Fog of War (Sicht &amp; Wände)</option>
        </select>
      </label>
      ${fowMode === 'dynamic' ? `<label class="map-note map-ruler-thick">Ausgrauen (erkundeter Bereich) <strong id="mapFowDimSetVal">${fowDimPct}%</strong><input type="range" min="10" max="95" step="5" data-map="fow-dim" value="${fowDimPct}" aria-label="Stärke des Ausgrauens für erkundete Bereiche"></label>` : ''}
      ${fowMode !== 'off' ? `<div class="map-fow-btn-row"><button type="button" class="btn" data-map="fow-cover-all">${icon('eyeOff', 'w-3.5 h-3.5')}Alles verdecken</button><button type="button" class="btn" data-map="fow-reveal-all">${icon('eye', 'w-3.5 h-3.5')}Alles aufdecken</button></div>` : ''}
    </section>`;
  return `<section class="map-gear-sec">
      <h3 class="map-gear-sec-title">Allgemein</h3>
      <div class="map-thumb-edit">
        ${face}
        <div class="map-thumb-acts">
          <p class="map-note">Thumbnail (1:1 Einpassung)</p>
          <div class="map-thumb-btns">
            <button type="button" class="btn" data-map="thumb-pick">Bild wählen</button>
            <button type="button" class="btn" data-map="thumb-clear">Standard-Icon</button>
          </div>
        </div>
      </div>
      <div class="map-gear-grid-2">
        <label class="map-gear-field"><span class="map-note">Name</span><input id="mapName" class="inp" maxlength="48" value="${c.esc(s.name)}"></label>
        <label class="map-gear-field"><span class="map-note">Ordner</span><select id="mapFolderPick" class="inp" data-map="map-folder-pick">${folderOpts}</select></label>
      </div>
    </section>
    <section class="map-gear-sec">
      <h3 class="map-gear-sec-title">Raster &amp; Spielfläche</h3>
      <div class="map-gear-grid-top">
        <button type="button" class="btn map-gear-grid-btn ${s.gridOn ? 'on' : ''}" data-map="grid">${s.gridOn ? `${icon('check', 'w-3.5 h-3.5')}Raster an` : 'Raster aus'}</button>
        <div class="map-gear-grid-3 map-gear-colors-inline">
          <label class="map-gear-color-chip" title="Hintergrundfarbe innerhalb des Rasters"><span>Spielfläche</span><input id="mapBgColor" type="color" value="${s.bg}"></label>
          <label class="map-gear-color-chip" title="Hintergrundfarbe außerhalb des Rasters (gesamte Kartenfläche)"><span>Außenfläche</span><input id="mapOuterBgColor" type="color" value="${s.outerBg || s.bg}"></label>
          <label class="map-gear-color-chip" title="Farbe der Rasterlinien"><span>Rasterfarbe</span><input id="mapGridColor" type="color" value="${s.grid}"></label>
        </div>
      </div>
      <div class="map-gear-grid-3">
        <label class="map-gear-field"><span class="map-note">Meter / Zelle</span><input id="mapMeters" class="inp" inputmode="decimal" value="${String(s.meters).replace('.', ',')}"></label>
        <label class="map-gear-field"><span class="map-note">Breite (Zellen)</span><input id="mapCols" class="inp" inputmode="numeric" value="${s.cols}"></label>
        <label class="map-gear-field"><span class="map-note">Höhe (Zellen)</span><input id="mapRows" class="inp" inputmode="numeric" value="${s.rows}"></label>
      </div>
    </section>
    ${fowSec}
    <section class="map-gear-sec">
      <h3 class="map-gear-sec-title">Ressourcenfarben</h3>
      <div class="map-gear-res-grid">${colors}</div>
      <p class="map-note">Wer welche Karte sieht, steht rechts bei den Spielern. „Alle Spieler“ auf eine Karte ziehen ist der Normalfall.</p>
    </section>
    <section class="map-gear-sec map-gear-obj-sec">
      <button type="button" class="btn map-obj-toggle ${c.objOpen ? 'open' : ''}" data-map="obj-folder" aria-expanded="${c.objOpen ? 'true' : 'false'}">
        <span class="map-obj-chev" aria-hidden="true">${icon(c.objOpen ? 'chevronDown' : 'chevronRight', 'w-3.5 h-3.5')}</span>
        <span class="map-obj-lbl">Objekte</span>
        <span class="map-fld-cnt">${objList.length}</span>
      </button>
      ${c.objOpen ? `<div class="map-list map-gear-obj-list">${objs || '<p class="map-note">Nichts auf der Karte.</p>'}</div>` : ''}
    </section>
    <div class="map-gear-actions">
      <button type="button" class="btn" data-map="dup-map">${icon('copy', 'w-3.5 h-3.5')}Karte duplizieren</button>
      <button type="button" class="btn btn-reset" data-map="del-map">${icon('trash', 'w-3.5 h-3.5')}Karte löschen</button>
    </div>`;
}

function renderColorPopover(c, { popId, value, swatchAct, pickAct, hexAct, allowTransparent = false, transpAct = '', fallbackHex = '#ffffff' }) {
  const esc = c.esc;
  const val = String(value || '').trim();
  const valLow = val.toLowerCase();
  const isTransp = !val || valLow === 'transparent';
  const hexValid = /^#[0-9a-fA-F]{6}$/.test(val);
  const custom = Array.isArray(c.custom) ? c.custom : [];
  const paletteCells = MAP_PALETTE_GRID.map((col) => {
    const on = !isTransp && valLow === col.toLowerCase();
    return `<button type="button" class="map-cgrid-sw ${on ? 'on' : ''} ${isLightHex(col) ? 'is-light' : ''}" style="background:${col}" data-map="${swatchAct}" data-color="${col}" aria-label="Farbe ${col}" title="${col}"></button>`;
  }).join('');
  const transpCell = allowTransparent
    ? `<button type="button" class="map-cgrid-sw is-transp ${isTransp ? 'on is-light' : ''}" data-map="${transpAct}" title="Transparent" aria-label="Transparent"></button>`
    : '';
  const customRow = custom.length
    ? `<div class="map-cgrid-custom-row">${custom.map((col) => `<span class="map-cgrid-custom-item"><button type="button" class="map-cgrid-sw ${!isTransp && valLow === col.toLowerCase() ? 'on' : ''} ${isLightHex(col) ? 'is-light' : ''}" style="width:22px;height:22px;background:${esc(col)}" data-map="${swatchAct}" data-color="${esc(col)}" aria-label="Farbe ${esc(col)}"></button><button type="button" class="map-cgrid-del" data-map="color-del" data-color="${esc(col)}" aria-label="Farbe entfernen">${icon('close', 'w-2.5 h-2.5')}</button></span>`).join('')}</div>`
    : '';
  return `<div class="map-sub-pop map-color-pop" data-pop-id="${esc(popId)}" role="dialog" aria-label="Farbwähler">
    <div class="map-color-grid">${paletteCells}${transpCell}</div>
    ${customRow}
    <div class="map-color-hex-row">
      <input type="color" class="map-color-native" data-map="${pickAct}" value="${hexValid ? val : fallbackHex}" aria-label="Farbe wählen">
      <input type="text" class="map-color-hex-inp" data-map="${hexAct}" value="${hexValid ? val : ''}" maxlength="7" placeholder="${isTransp ? 'transparent' : fallbackHex}" aria-label="Hex-Farbcode">
    </div>
  </div>`;
}

function renderWidthDropdown(c) {
  const cur = strokeWidthPreset(c.width);
  const rows = MAP_STROKE_WIDTHS.map((p) => {
    const bar = p.dot
      ? `<span class="map-width-bar is-dot" aria-hidden="true"></span>`
      : `<span class="map-width-bar" style="height:${p.barH}px" aria-hidden="true"></span>`;
    return `<button type="button" class="map-width-opt ${cur.id === p.id ? 'on' : ''}" data-map="width" data-width="${p.width}">${bar}<span>${p.label}</span></button>`;
  }).join('');
  return `<div class="map-sub-pop map-width-pop" role="menu" aria-label="Strichstärke">${rows}</div>`;
}

function renderOpacityPopover(c) {
  const pct = Math.max(5, Math.min(100, Math.round((Number.isFinite(Number(c.opacity)) ? Number(c.opacity) : 1) * 100)));
  return `<div class="map-sub-pop map-color-pop" role="dialog" aria-label="Deckkraft">
    <label class="map-rpop-lbl"><span>Deckkraft</span><strong id="mapOpacityVal">${pct}%</strong></label>
    <input type="range" min="5" max="100" step="5" data-map="opacity" value="${pct}" aria-label="Deckkraft / Transparenz">
  </div>`;
}

function renderSwatchBtn(popName, curColor, activePop, label, isTransp = false) {
  const style = isTransp ? '' : `background:${curColor}`;
  return `<button type="button" class="map-swatch-btn ${isTransp ? 'is-transp' : ''} ${activePop === popName ? 'on' : ''}" style="${style}" data-map="pill-pop" data-pop="${popName}" title="${label}" aria-label="${label}" aria-expanded="${activePop === popName ? 'true' : 'false'}"></button>`;
}

export function optMarkup(c) {
  const esc = c.esc;
  const tool = c.optTool || c.tool;
  if (!tool || tool === 'select' || tool === 'nav' || tool === 'image') return '';
  const editAttr = c.editing && c.editIds ? ` data-edit-ids="${esc(c.editIds)}"` : '';
  const pillPop = String(c.pillPop || '');
  const opPct = Math.max(5, Math.min(100, Math.round((Number.isFinite(Number(c.opacity)) ? Number(c.opacity) : 1) * 100)));

  if (tool === 'erase') {
    const preset = strokeWidthPreset(c.width);
    const bar = preset.dot
      ? `<span class="map-width-bar is-dot" aria-hidden="true"></span>`
      : `<span class="map-width-bar" style="height:${preset.barH}px" aria-hidden="true"></span>`;
    const subPop = pillPop === 'stroke-width' ? renderWidthDropdown(c) : '';
    return `<div class="map-opt-anchor" id="mapOpt"${editAttr}>
      <div class="map-ctx-pill" role="toolbar" aria-label="Radierer">
        <span class="map-pill-lbl inline-flex items-center gap-1.5">${icon('eraser', 'w-3.5 h-3.5')}Radierer</span>
        <span class="map-pill-div" aria-hidden="true"></span>
        <button type="button" class="map-pill-btn ${pillPop === 'stroke-width' ? 'on' : ''}" data-map="pill-pop" data-pop="stroke-width" aria-expanded="${pillPop === 'stroke-width' ? 'true' : 'false'}">${bar}<span>${preset.label}</span>${icon('chevronDown', 'w-3.5 h-3.5')}</button>
        <span class="map-pill-div" aria-hidden="true"></span>
        <button type="button" class="map-pill-ico-btn" data-map="opt-toggle" aria-label="Leiste einklappen" title="Einklappen">${icon('close', 'w-3.5 h-3.5')}</button>
      </div>
      ${subPop}
    </div>`;
  }

  if (tool === 'paint' || tool === 'stroke' || tool === 'shape') {
    const isShape = tool === 'shape';
    const strokeTransp = Boolean(c.strokeClear) || !c.color || String(c.color).toLowerCase() === 'transparent';
    const fillTransp = !c.fill || String(c.fill).toLowerCase() === 'transparent';
    const preset = strokeWidthPreset(c.width);
    const bar = preset.dot
      ? `<span class="map-width-bar is-dot" aria-hidden="true"></span>`
      : `<span class="map-width-bar" style="height:${preset.barH}px" aria-hidden="true"></span>`;
    const editTag = c.editing
      ? `<span class="map-pill-tag">${c.shapeKind === 'polygon' ? 'Polygon' : (isShape ? 'Form' : 'Strich')}</span>`
      : '';
    const shapeSwitch = (c.editing && isShape && c.shapeKind !== 'polygon')
      ? `<span class="map-pill-div" aria-hidden="true"></span>
         <button type="button" class="map-pill-ico-btn ${c.shapeKind === 'rect' ? 'on' : ''}" data-map="shape-kind" data-kind="rect" title="Rechteck" aria-label="Rechteck">${icon('rect', 'w-3.5 h-3.5')}</button>
         <button type="button" class="map-pill-ico-btn ${c.shapeKind === 'circle' ? 'on' : ''}" data-map="shape-kind" data-kind="circle" title="Kreis / Ellipse" aria-label="Kreis">${icon('ellipse', 'w-3.5 h-3.5')}</button>`
      : '';
    const subPop = pillPop === 'stroke-color'
      ? renderColorPopover(c, { popId: 'stroke-color', value: strokeTransp ? '' : c.color, swatchAct: 'color', pickAct: 'color-pick', hexAct: 'color-hex', allowTransparent: isShape, transpAct: 'stroke-transp-btn', fallbackHex: '#f43f5e' })
      : pillPop === 'fill-color' && isShape
        ? renderColorPopover(c, { popId: 'fill-color', value: fillTransp ? '' : c.fill, swatchAct: 'fill-color', pickAct: 'fill', hexAct: 'fill-hex', allowTransparent: true, transpAct: 'fill-transp-btn', fallbackHex: '#38bdf8' })
        : pillPop === 'stroke-width'
          ? renderWidthDropdown(c)
          : pillPop === 'opacity'
            ? renderOpacityPopover(c)
            : '';
    return `<div class="map-opt-anchor" id="mapOpt"${editAttr}>
      <div class="map-ctx-pill" role="toolbar" aria-label="Zeichen-Optionen">
        ${editTag}
        ${renderSwatchBtn('stroke-color', strokeTransp ? '' : c.color, pillPop, isShape ? 'Linienfarbe' : 'Zeichenfarbe', strokeTransp)}
        ${isShape ? renderSwatchBtn('fill-color', fillTransp ? '' : c.fill, pillPop, 'Füllfarbe', fillTransp) : ''}
        <span class="map-pill-div" aria-hidden="true"></span>
        <button type="button" class="map-pill-btn ${pillPop === 'stroke-width' ? 'on' : ''}" data-map="pill-pop" data-pop="stroke-width" aria-expanded="${pillPop === 'stroke-width' ? 'true' : 'false'}" title="Strichstärke">${bar}<span>${preset.label}</span>${icon(pillPop === 'stroke-width' ? 'chevronUp' : 'chevronDown', 'w-3.5 h-3.5')}</button>
        <span class="map-pill-div" aria-hidden="true"></span>
        <button type="button" class="map-pill-btn tabular ${pillPop === 'opacity' ? 'on' : ''}" data-map="pill-pop" data-pop="opacity" aria-expanded="${pillPop === 'opacity' ? 'true' : 'false'}" title="Deckkraft">${opPct}%</button>
        ${shapeSwitch}
        <button type="button" class="map-pill-ico-btn" data-map="opt-toggle" aria-label="Leiste einklappen" title="Einklappen">${icon('close', 'w-3.5 h-3.5')}</button>
      </div>
      ${subPop}
    </div>`;
  }

  if (tool === 'text') {
    const fgHex = /^#[0-9a-fA-F]{6}$/.test(String(c.color || '')) ? c.color : '#0f172a';
    const bgRaw = String(c.textBg || '').trim();
    const bgTransp = !bgRaw || bgRaw.toLowerCase() === 'transparent';
    const curFont = MAP_TEXT_FONTS.some((f) => f.id === c.fontFamily) ? c.fontFamily : 'sans';
    const fontOpts = MAP_TEXT_FONTS.map((f) => `<option value="${f.id}" ${curFont === f.id ? 'selected' : ''}>${f.label}</option>`).join('');
    const sizeOpts = MAP_TEXT_SIZES.map((sz) => `<button type="button" class="map-width-opt ${Number(c.font) === sz ? 'on' : ''}" data-map="text-size" data-size="${sz}"><span>${sz} px</span></button>`).join('');
    const subPop = pillPop === 'text-color'
      ? renderColorPopover(c, { popId: 'text-color', value: fgHex, swatchAct: 'color', pickAct: 'color-pick', hexAct: 'color-hex', allowTransparent: false, fallbackHex: '#0f172a' })
      : pillPop === 'text-bg'
        ? renderColorPopover(c, { popId: 'text-bg', value: bgTransp ? '' : bgRaw, swatchAct: 'text-bg-color', pickAct: 'text-bg-pick', hexAct: 'text-bg-hex', allowTransparent: true, transpAct: 'text-bg-transp-btn', fallbackHex: '#ffffff' })
        : pillPop === 'text-size'
          ? `<div class="map-sub-pop map-width-pop" role="menu" aria-label="Schriftgröße">${sizeOpts}</div>`
          : pillPop === 'opacity'
            ? renderOpacityPopover(c)
            : '';
    return `<div class="map-opt-anchor" id="mapOpt"${editAttr}>
      <div class="map-ctx-pill" role="toolbar" aria-label="Text-Formatierung">
        ${renderSwatchBtn('text-color', fgHex, pillPop, 'Textfarbe', false)}
        ${renderSwatchBtn('text-bg', bgTransp ? '' : bgRaw, pillPop, 'Hintergrundfarbe', bgTransp)}
        <span class="map-pill-div" aria-hidden="true"></span>
        <select class="map-pill-select" data-map="text-font" aria-label="Schriftart">${fontOpts}</select>
        <span class="map-pill-div" aria-hidden="true"></span>
        <span class="map-pill-size-wrap">
          <input id="mapFont" class="map-pill-size" inputmode="numeric" value="${Number(c.font) || 18}" aria-label="Schriftgröße">
          <button type="button" class="map-pill-ico-btn ${pillPop === 'text-size' ? 'on' : ''}" data-map="pill-pop" data-pop="text-size" aria-label="Schriftgröße wählen" title="Vorgaben">${icon('chevronDown', 'w-3 h-3')}</button>
        </span>
        <span class="map-pill-div" aria-hidden="true"></span>
        <button type="button" class="map-pill-ico-btn ${c.bold ? 'on' : ''}" data-map="font-flag-btn" data-flag="bold" aria-pressed="${c.bold ? 'true' : 'false'}" aria-label="Fett" title="Fett">${icon('bold', 'w-3.5 h-3.5')}</button>
        <button type="button" class="map-pill-ico-btn ${c.italic ? 'on' : ''}" data-map="font-flag-btn" data-flag="italic" aria-pressed="${c.italic ? 'true' : 'false'}" aria-label="Kursiv" title="Kursiv">${icon('italic', 'w-3.5 h-3.5')}</button>
        <button type="button" class="map-pill-ico-btn ${c.underline ? 'on' : ''}" data-map="font-flag-btn" data-flag="underline" aria-pressed="${c.underline ? 'true' : 'false'}" aria-label="Unterstrichen" title="Unterstrichen">${icon('underline', 'w-3.5 h-3.5')}</button>
        <span class="map-pill-div" aria-hidden="true"></span>
        <button type="button" class="map-pill-btn tabular ${pillPop === 'opacity' ? 'on' : ''}" data-map="pill-pop" data-pop="opacity" title="Deckkraft">${opPct}%</button>
        <button type="button" class="map-pill-ico-btn" data-map="opt-toggle" aria-label="Leiste einklappen" title="Einklappen">${icon('close', 'w-3.5 h-3.5')}</button>
      </div>
      ${subPop}
    </div>`;
  }

  if (tool === 'measure') {
    const mMode = MAP_MEASURE_SHAPES.some((s) => s.id === c.measureMode) ? c.measureMode : 'line';
    const curShape = MAP_MEASURE_SHAPES.find((s) => s.id === mMode) || MAP_MEASURE_SHAPES[0];
    const mSnap = MAP_MEASURE_SNAPS.some((s) => s.id === c.measureSnap) ? c.measureSnap : 'center';
    const curSnap = MAP_MEASURE_SNAPS.find((s) => s.id === mSnap) || MAP_MEASURE_SNAPS[0];
    const mFade = c.measureFade === 'linger' ? 'linger' : 'instant';
    const mTokMove = Boolean(c.measureTokenMove);
    const mBroadcast = c.measureBroadcast !== false;
    const mpc = String(Number(c.metersPerCell) || 1).replace('.', ',');
    const mw = Number.isFinite(Number(c.measureWidth)) ? Number(c.measureWidth) : 4;
    const mt = Number.isFinite(Number(c.measureTransparency)) ? Math.max(0, Math.min(90, Math.round(Number(c.measureTransparency)))) : 45;
    const shapeOpen = pillPop === 'measure-shape';
    const snapOpen = pillPop === 'measure-snap';
    const shapeMenu = shapeOpen
      ? `<div class="map-dd-menu" role="menu">${MAP_MEASURE_SHAPES.map((s) => `<button type="button" class="map-dd-opt ${s.id === mMode ? 'on' : ''}" data-map="measure-mode" data-mode="${s.id}">${icon(s.icon, 'w-4 h-4')}<span>${s.label}</span></button>`).join('')}</div>`
      : '';
    const snapMenu = snapOpen
      ? `<div class="map-dd-menu" role="menu">${MAP_MEASURE_SNAPS.map((s) => `<button type="button" class="map-dd-opt ${s.id === mSnap ? 'on' : ''}" data-map="measure-snap" data-snap="${s.id}">${icon(s.icon, 'w-4 h-4')}<span>${s.label}</span></button>`).join('')}</div>`
      : '';
    const angleSec = mMode === 'angle'
      ? `<div class="map-rpop-sec">
          <span class="map-rpop-lbl">Kegelwinkel</span>
          <div class="map-seg4">${[30, 45, 60, 90].map((n) => `<button type="button" class="map-seg-btn ${Number(c.measureAngle) === n ? 'on' : ''}" data-map="measure-angle" data-angle="${n}">${n}°</button>`).join('')}</div>
          <label class="map-note">Eigener Winkel <input id="mapAngle" class="inp" inputmode="decimal" value="${Number(c.measureAngle) || 45}" maxlength="3" style="width:68px;margin-left:4px"> °</label>
        </div>`
      : '';
    const swatchStrip = colorRow(c);
    return `<div class="map-rpop map-measure-pop" id="mapOpt"${editAttr} role="dialog" aria-label="Messen">
      <div class="map-rpop-head">
        <strong>Messen</strong>
        <button type="button" class="map-rpop-close" data-map="opt-toggle" aria-label="Popover einklappen" title="Einklappen">${icon('chevronsLeft', 'w-4 h-4')}</button>
      </div>
      <div class="map-rpop-body">
        <div class="map-rpop-grid2">
          <div class="map-rpop-sec">
            <span class="map-rpop-lbl">Form</span>
            <div class="map-dd-wrap">
              <button type="button" class="map-dd-btn ${shapeOpen ? 'open' : ''}" data-map="pill-pop" data-pop="measure-shape" aria-expanded="${shapeOpen ? 'true' : 'false'}">${icon(curShape.icon, 'w-4 h-4')}<span>${curShape.label}</span>${icon(shapeOpen ? 'chevronUp' : 'chevronDown', 'w-3.5 h-3.5')}</button>
              ${shapeMenu}
            </div>
          </div>
          <div class="map-rpop-sec">
            <span class="map-rpop-lbl">Raster-Einrasten</span>
            <div class="map-dd-wrap">
              <button type="button" class="map-dd-btn ${snapOpen ? 'open' : ''}" data-map="pill-pop" data-pop="measure-snap" aria-expanded="${snapOpen ? 'true' : 'false'}">${icon(curSnap.icon, 'w-4 h-4')}<span>${curSnap.label}</span>${icon(snapOpen ? 'chevronUp' : 'chevronDown', 'w-3.5 h-3.5')}</button>
              ${snapMenu}
            </div>
          </div>
        </div>
        ${angleSec}
        <div class="map-rpop-div"></div>
        <div class="map-rpop-sec">
          <span class="map-rpop-lbl">Ausblenden</span>
          <div class="map-seg2" role="group" aria-label="Ausblenden">
            <button type="button" class="map-seg-btn ${mFade === 'instant' ? 'on' : ''}" data-map="measure-fade" data-val="instant">Sofort</button>
            <button type="button" class="map-seg-btn ${mFade === 'linger' ? 'on' : ''}" data-map="measure-fade" data-val="linger">Bleibt</button>
          </div>
        </div>
        <label class="map-switch-row">
          <span>Token-Bewegung immer messen</span>
          <span class="map-switch"><input type="checkbox" data-map="measure-token-move" ${mTokMove ? 'checked' : ''}><span class="map-switch-track"></span></span>
        </label>
        <div class="map-rpop-div"></div>
        <label class="map-switch-row">
          <span>Für andere anzeigen</span>
          <span class="map-switch"><input type="checkbox" data-map="measure-broadcast" ${mBroadcast ? 'checked' : ''}><span class="map-switch-track"></span></span>
        </label>
        <details class="map-rpop-fold">
          <summary>Darstellung (Farbe &amp; Dicke)</summary>
          ${swatchStrip}
          <label class="map-note map-ruler-thick">Strich- &amp; Pfeildicke <strong id="mapMeasureWVal">${String(mw).replace('.', ',')}</strong><input type="range" min="1" max="12" step="0.5" data-map="measure-width" value="${mw}" aria-label="Strich- und Pfeildicke des Lineals"></label>
          <label class="map-note map-ruler-thick">Transparenz <strong id="mapMeasureTranspVal">${mt}%</strong><input type="range" min="0" max="90" step="5" data-map="measure-transparency" value="${mt}" aria-label="Transparenz des Lineals"></label>
        </details>
        ${mMode === 'line' ? `<p class="map-ruler-hint">Rechtsklick beim Ziehen: Checkpoint setzen · Shift / „Bleibt“: Lineal liegen lassen · Backspace: Punkt entfernen</p>` : ''}
      </div>
      <div class="map-rpop-foot">
        <span>Euklidisch</span>
        <span>1 Feld = ${esc(mpc)} m</span>
      </div>
    </div>`;
  }

  if (tool === 'fow') {
    if (!c.canControl) return '';
    const fMode = c.fowMode === 'static' ? 'static' : (c.fowMode === 'dynamic' ? 'dynamic' : 'off');
    const fAct = c.fowAction === 'hide' ? 'hide' : 'reveal';
    const fShape = ['rect', 'circle', 'polygon', 'wall'].includes(c.fowShape) ? c.fowShape : 'rect';
    const gmPct = Math.max(10, Math.min(100, Math.round((Number(c.fowGmAlpha) || 0.55) * 100)));
    const dimPct = Math.max(10, Math.min(95, Math.round((Number(c.fowDimOpacity) || 0.62) * 100)));
    const modeBtns = `<div class="map-seg3" role="group" aria-label="Fog of War Modus">
      <button type="button" class="map-seg-btn ${fMode === 'off' ? 'on' : ''}" aria-pressed="${fMode === 'off' ? 'true' : 'false'}" data-map="fow-mode" data-mode="off">Aus</button>
      <button type="button" class="map-seg-btn ${fMode === 'static' ? 'on' : ''}" aria-pressed="${fMode === 'static' ? 'true' : 'false'}" data-map="fow-mode" data-mode="static">Statisch</button>
      <button type="button" class="map-seg-btn ${fMode === 'dynamic' ? 'on' : ''}" aria-pressed="${fMode === 'dynamic' ? 'true' : 'false'}" data-map="fow-mode" data-mode="dynamic">Dynamisch</button>
    </div>`;
    if (fMode === 'off') {
      return `<div class="map-rpop map-fow-pop" id="mapOpt"${editAttr} role="dialog" aria-label="Fog of War">
        <div class="map-rpop-head">
          <strong>Fog of War</strong>
          <button type="button" class="map-rpop-close" data-map="opt-toggle" aria-label="Popover einklappen">${icon('chevronsLeft', 'w-4 h-4')}</button>
        </div>
        <div class="map-rpop-body">
          ${modeBtns}
          <p class="map-rpop-mode-hint">Wähle „Statisch“ (manuell aufdecken/verdecken) oder „Dynamisch“ (Token-Sicht, Ausgrauen &amp; Wände).</p>
        </div>
      </div>`;
    }
    const actionBtns = fShape !== 'wall'
      ? `<div class="map-fow-mask-seg" role="group" aria-label="Aufdecken oder Verdecken">
          <button type="button" class="map-seg-btn ${fAct === 'reveal' ? 'on' : ''}" aria-pressed="${fAct === 'reveal' ? 'true' : 'false'}" data-map="fow-action" data-val="reveal">${icon('eye', 'w-3.5 h-3.5')}Aufdecken</button>
          <button type="button" class="map-seg-btn ${fAct === 'hide' ? 'on' : ''}" aria-pressed="${fAct === 'hide' ? 'true' : 'false'}" data-map="fow-action" data-val="hide">${icon('eyeOff', 'w-3.5 h-3.5')}Verdecken</button>
        </div>`
      : '';
    const shapeBtns = `<div class="${fMode === 'dynamic' ? 'map-seg4' : 'map-seg3'}" role="group" aria-label="Maskenform">
      <button type="button" class="map-seg-btn ${fShape === 'rect' ? 'on' : ''}" aria-pressed="${fShape === 'rect' ? 'true' : 'false'}" data-map="fow-shape" data-kind="rect">Rechteck</button>
      <button type="button" class="map-seg-btn ${fShape === 'polygon' ? 'on' : ''}" aria-pressed="${fShape === 'polygon' ? 'true' : 'false'}" data-map="fow-shape" data-kind="polygon">Polygon</button>
      <button type="button" class="map-seg-btn ${fShape === 'circle' ? 'on' : ''}" aria-pressed="${fShape === 'circle' ? 'true' : 'false'}" data-map="fow-shape" data-kind="circle">Kreis</button>
      ${fMode === 'dynamic' ? `<button type="button" class="map-seg-btn ${fShape === 'wall' ? 'on' : ''}" aria-pressed="${fShape === 'wall' ? 'true' : 'false'}" data-map="fow-shape" data-kind="wall">Wand</button>` : ''}
    </div>`;
    const hint = fShape === 'wall'
      ? 'Linksklick setzt Wandpunkte · Shift = Raster · Startpunkt schließt · Enter/Esc beendet.'
      : (fShape === 'polygon'
        ? 'Linksklick setzt Punkte · Startpunkt oder Enter schließt das Polygon · Esc bricht ab.'
        : 'Auf der Karte ziehen, um die Maske anzuwenden (Shift = Quadrat/Kreis).');
    const wallClear = fMode === 'dynamic' && Number(c.wallCount || 0) > 0
      ? `<button type="button" class="btn btn-reset" data-map="fow-clear-walls">${icon('walls', 'w-3.5 h-3.5')}${c.wallClearArm ? `Wirklich alle ${c.wallCount} Wände löschen?` : `Alle Wände löschen (${c.wallCount})`}</button>`
      : '';
    return `<div class="map-rpop map-fow-pop" id="mapOpt"${editAttr} role="dialog" aria-label="Fog of War">
      <div class="map-rpop-head">
        <strong>Fog of War</strong>
        <button type="button" class="map-rpop-close" data-map="opt-toggle" aria-label="Popover einklappen">${icon('chevronsLeft', 'w-4 h-4')}</button>
      </div>
      <div class="map-rpop-body">
        ${modeBtns}
        <div class="map-rpop-sec">
          <span class="map-rpop-lbl">SL-Deckkraft</span>
          <div class="map-slider-pct">
            <input type="range" min="10" max="100" step="5" data-map="fow-gm-alpha" value="${gmPct}" aria-label="SL-Deckkraft des unentdeckten Fog of War">
            <span class="map-pct-box"><input id="mapFowGmVal" type="number" min="10" max="100" step="5" data-map="fow-gm-alpha-num" value="${gmPct}" aria-label="SL-Deckkraft Prozent">%</span>
          </div>
        </div>
        ${fMode === 'dynamic' ? `<div class="map-rpop-sec">
          <span class="map-rpop-lbl">Ausgrauen (erkundet)</span>
          <div class="map-slider-pct">
            <input type="range" min="10" max="95" step="5" data-map="fow-dim" value="${dimPct}" aria-label="Stärke des Ausgrauens für erkundete Bereiche">
            <span class="map-pct-box"><input id="mapFowDimVal" type="number" min="10" max="95" step="5" data-map="fow-dim-num" value="${dimPct}" aria-label="Ausgrauen Prozent">%</span>
          </div>
        </div>` : ''}
        <div class="map-rpop-div"></div>
        <div class="map-rpop-sec">
          <span class="map-rpop-lbl">Maske zeichnen</span>
          ${actionBtns}
          ${shapeBtns}
          <p class="map-fow-hint">${hint}</p>
        </div>
        <div class="map-rpop-div"></div>
        <div class="map-rpop-sec">
          <span class="map-rpop-lbl">Ganze Karte</span>
          <button type="button" class="map-fow-full-btn" data-map="fow-cover-all">${icon('eyeOff', 'w-4 h-4')}Ganze Karte verdecken</button>
          <button type="button" class="map-fow-reveal-link" data-map="fow-reveal-all">${icon('eye', 'w-3.5 h-3.5')}Ganze Karte aufdecken</button>
        </div>
        ${wallClear}
      </div>
    </div>`;
  }
  return '';
}

function colorRow(c, opts = {}) {
  const val = String(opts.value !== undefined ? opts.value : (c.color || ''));
  const valLow = val.toLowerCase();
  const swatchAct = opts.swatchAct || 'color';
  const pickAct = opts.pickAct || 'color-pick';
  const hexAct = opts.hexAct || 'color-hex';
  const fbPick = opts.fallbackPick || '#38bdf8';
  const custom = Array.isArray(c.custom) ? c.custom : [];
  const hexValid = /^#[0-9a-fA-F]{6}$/.test(val);
  const swatches = (c.colors || []).slice(0, 16).map((col) => `<button type="button" class="map-swatch ${valLow && col.toLowerCase() === valLow ? 'on' : ''}" style="background:${col}" data-map="${swatchAct}" data-color="${col}" aria-label="Farbe ${col}"></button>${custom.includes(col) ? `<button type="button" class="map-cgrid-del" data-map="color-del" data-color="${col}" aria-label="Farbe entfernen">${icon('close', 'w-2.5 h-2.5')}</button>` : ''}`).join('');
  return `<div class="map-swatches">${swatches}</div>
    <div class="map-color-hex-row">
      <input type="color" class="map-color-native" data-map="${pickAct}" value="${hexValid ? val : fbPick}" aria-label="Farbe wählen">
      <input type="text" class="map-color-hex-inp" data-map="${hexAct}" value="${hexValid ? val : ''}" maxlength="7" placeholder="${fbPick}" aria-label="Hex-Farbcode">
    </div>`;
}

function faceHtml(c, item, cls) {
  if (item.img) return `<img class="${cls}" draggable="false" src="${c.esc(item.img)}" alt="">`;
  return `<span class="${cls}" draggable="false">${c.esc(item.letter || '?')}</span>`;
}
export function deckMarkup(c) {
  if (!c.gm) return '';
  const arm = c.arm || '';
  const selectMode = Boolean(c.selectMode);
  const selSet = c.selectedIds instanceof Set ? c.selectedIds : new Set(Array.isArray(c.selectedIds) ? c.selectedIds : []);
  const selectedCount = selSet.size;
  const bulkBusy = Boolean(c.bulkBusy);
  const bulkStatus = String(c.bulkStatus || '');
  const thumbSize = Math.max(100, Math.min(260, Number(c.thumbSize) || 168));
  const compactCards = thumbSize <= 125;
  const playersOpen = Boolean(c.playersOpen);
  const armedName = (c.players || []).find((p) => p.user === arm)?.name || 'diesen Spieler';
  const hint = arm === 'all'
    ? 'Karte anklicken → alle Spieler wechseln dorthin.'
    : (arm ? `Karte anklicken → ${armedName} wechselt dorthin.` : 'Ziehen oder anklicken → Karte wählen.');
  const players = (c.players || []).map((p) => `<button type="button" class="map-deck-player ${arm === p.user ? 'arm' : ''}" draggable="true" data-drag-kind="player" data-map="deck-arm" data-id="${c.esc(p.user)}" data-label="${c.esc(p.name)}" title="${c.esc(p.name)} einer Karte zuweisen">${faceHtml(c, p, 'map-deck-ava')}<em>${c.esc(p.name)}</em></button>`).join('');
  const selectedFolder = c.selectedFolder ?? '';
  const folderRows = (c.folderTree || []).map((f) => {
    const isEditing = c.editingFolderId === f.id;
    const isArmedDel = c.delArmFolderId === f.id;
    const toggleBtn = f.hasKids
      ? `<button type="button" class="map-fld-exp" data-map="mfld-toggle" data-id="${c.esc(f.id)}" aria-label="${f.open ? 'Zuklappen' : 'Aufklappen'}">${icon(f.open ? 'chevronDown' : 'chevronRight', 'w-3 h-3')}</button>`
      : `<span class="map-fld-exp empty" aria-hidden="true"></span>`;
    const main = isEditing
      ? `<input class="inp map-fld-inp" data-map="mfld-name" data-id="${c.esc(f.id)}" value="${c.esc(f.name)}" maxlength="40" aria-label="Ordnername"><button type="button" class="btn map-fld-act" data-map="mfld-save" data-id="${c.esc(f.id)}" aria-label="Speichern">${checkIcon()}</button>`
      : `<button type="button" class="map-fld-btn" data-map="mfld-select" data-id="${c.esc(f.id)}"><span class="map-fld-ico" aria-hidden="true">${icon('folder', 'w-3.5 h-3.5')}</span><span class="map-fld-label">${c.esc(f.name)}</span><span class="map-fld-cnt">${f.totalCount}</span></button>
         <span class="map-fld-tools">
           <button type="button" class="map-fld-act" data-map="mfld-edit" data-id="${c.esc(f.id)}" title="Ordner umbenennen" aria-label="Ordner umbenennen">${penIcon()}</button>
           <button type="button" class="map-fld-act del ${isArmedDel ? 'armed' : ''}" data-map="mfld-del" data-id="${c.esc(f.id)}" title="${isArmedDel ? 'Klick bestätigen: Karten bleiben erhalten!' : 'Ordner löschen (Karten wandern eine Ebene höher)'}" aria-label="Ordner löschen">${icon(isArmedDel ? 'check' : 'close', 'w-3 h-3')}</button>
         </span>`;
    return `<div class="map-fld-row ${selectedFolder === f.id ? 'on' : ''}" style="--depth:${f.depth}" draggable="${isEditing ? 'false' : 'true'}" data-drag-kind="map-folder" data-id="${c.esc(f.id)}" data-label="${c.esc(f.name)}" data-folder-drop="${c.esc(f.id)}">${toggleBtn}${main}</div>`;
  }).join('');

  const folderNameById = new Map((c.allFolders || []).map((f) => [f.id, f.name]));
  const cards = (c.maps || []).map((m) => {
    const img = m.thumbId ? c.image(m.thumbId) : '';
    const face = img ? `<img draggable="false" src="${c.esc(img)}" alt="">` : mapIcon();
    const list = c.badges[m.id] || [];
    const maxB = compactCards ? 3 : 5;
    const badges = list.slice(0, maxB).map((b) => faceHtml(c, b, 'map-deck-badge')).join('');
    const more = list.length > maxB ? `<i class="map-deck-badge more">+${list.length - maxB}</i>` : '';
    const all = c.allOn === m.id ? `<span class="map-deck-all">Alle</span>` : '';
    const active = m.id === c.activeMapId ? `<span class="map-deck-flag">Aktiv</span>` : '';
    const isSel = selectMode && selSet.has(m.id);
    const chkBadge = selectMode
      ? `<span class="map-deck-chk ${isSel ? 'on' : ''}" aria-hidden="true">${isSel ? icon('check', 'w-3 h-3') : ''}</span>`
      : '';
    const fldTag = selectedFolder === '__all__' && m.folderId && folderNameById.has(m.folderId)
      ? `<small class="map-deck-card-fld">${icon('folder', 'w-3 h-3')}${c.esc(folderNameById.get(m.folderId))}</small>`
      : '';
    return `<article class="map-deck-card ${m.id === c.mapId ? 'on' : ''} ${m.id === c.activeMapId ? 'live' : ''} ${arm && !selectMode ? 'arm-target' : ''} ${selectMode ? 'sel-mode' : ''} ${isSel ? 'is-selected' : ''}" draggable="${selectMode ? 'false' : 'true'}" data-drag-kind="map-card" data-id="${c.esc(m.id)}" data-label="${c.esc(m.name || 'Karte')}">
      <button type="button" class="map-deck-face" data-map="${selectMode ? 'deck-toggle-sel' : 'deck-open'}" data-id="${c.esc(m.id)}" aria-pressed="${selectMode ? (isSel ? 'true' : 'false') : ''}" aria-label="${c.esc(m.name || 'Karte')} ${selectMode ? (isSel ? 'abwählen' : 'auswählen') : 'öffnen'}">${face}${chkBadge}${active}<span class="map-deck-badges">${all}${badges}${more}</span></button>
      ${selectMode ? '' : `<button type="button" class="map-deck-gear ${c.gearId === m.id ? 'on' : ''}" data-map="deck-gear" data-id="${c.esc(m.id)}" aria-label="Einstellungen ${c.esc(m.name || 'Karte')}">${icon('settings', 'w-3.5 h-3.5')}</button>`}
      <strong>${c.esc(m.name || 'Karte')}</strong>${fldTag}
    </article>`;
  }).join('');

  const crumbs = (c.breadcrumbs || []).map((b, i, arr) => `<button type="button" class="map-deck-crumb ${i === arr.length - 1 ? 'cur' : ''}" data-map="mfld-select" data-id="${c.esc(b.id)}">${c.esc(b.label)}</button>`).join('<span class="map-deck-sep" aria-hidden="true">›</span>');
  const hasFolders = (c.allFolders || []).length > 0;
  const playerCnt = (c.players || []).length;
  const totalCount = Number(c.totalCount ?? (c.maps || []).length) || 0;
  const visCount = (c.maps || []).length;
  const bulkBar = selectMode
    ? `<div class="map-deck-bulk-bar" role="region" aria-label="Mehrfachauswahl">
        <div class="map-deck-bulk-left">
          <span class="map-deck-bulk-cnt">${selectedCount} / ${totalCount} ausgewählt</span>
          <button type="button" class="btn map-deck-bulk-btn" data-map="deck-select-all" ${bulkBusy || totalCount === 0 ? 'disabled' : ''} title="Alle ${totalCount} Kampagnenkarten auswählen">Alle (${totalCount})</button>
          ${visCount > 0 && visCount < totalCount ? `<button type="button" class="btn map-deck-bulk-btn" data-map="deck-select-folder" ${bulkBusy ? 'disabled' : ''} title="Alle sichtbaren Karten in diesem Ordner auswählen">Ordner (${visCount})</button>` : ''}
          ${selectedCount > 0 ? `<button type="button" class="btn map-deck-bulk-btn" data-map="deck-select-none" ${bulkBusy ? 'disabled' : ''}>Keine</button>` : ''}
        </div>
        <div class="map-deck-bulk-right">
          ${bulkStatus ? `<span class="map-note map-deck-bulk-status">${c.esc(bulkStatus)}</span>` : ''}
          <button type="button" class="btn btn-pri map-deck-bulk-btn" data-map="deck-export-selected" ${bulkBusy || selectedCount === 0 ? 'disabled' : ''} title="Ausgewählte Karten vollständig inkl. Bildern, Ordnern, Objekten &amp; Fog of War exportieren">${icon('download', 'w-3.5 h-3.5')}${bulkBusy ? 'Exportiere…' : `Exportieren (${selectedCount})`}</button>
          <button type="button" class="btn map-deck-bulk-btn" data-map="deck-select-toggle" ${bulkBusy ? 'disabled' : ''}>Fertig</button>
        </div>
      </div>`
    : '';
  return `<div class="map-deck-body">
    <div class="map-deck-head">
      <div class="map-deck-head-left">
        <strong>Kartenverwaltung</strong>
        ${arm && !selectMode ? `<span class="map-deck-arm-banner">${c.esc(hint)}</span>` : ''}
      </div>
      <div class="map-deck-head-acts">
        <button type="button" class="btn map-deck-act-btn ${selectMode ? 'on' : ''}" data-map="deck-select-toggle" aria-pressed="${selectMode ? 'true' : 'false'}" ${bulkBusy ? 'disabled' : ''} title="Mehrere oder alle Kampagnenkarten auswählen &amp; gebündelt exportieren">${icon('check', 'w-3.5 h-3.5')}<span>${selectMode ? 'Auswahl aktiv' : 'Auswählen'}</span></button>
        <button type="button" class="btn map-deck-act-btn" data-map="deck-import-open" ${bulkBusy ? 'disabled' : ''} title="Einzelne oder mehrere Karten (.json) bzw. Karten-Pakete importieren">${icon('upload', 'w-3.5 h-3.5')}<span>Importieren</span></button>
        <button type="button" class="btn map-deck-players-toggle ${playersOpen || arm ? 'on' : ''}" data-map="deck-players-toggle" aria-expanded="${playersOpen || arm ? 'true' : 'false'}" title="Spieler-Zuweisung ein- oder ausklappen">${icon('users', 'w-3.5 h-3.5')}Spieler${playerCnt ? ` (${playerCnt})` : ''} ${icon(playersOpen || arm ? 'chevronUp' : 'chevronDown', 'w-3.5 h-3.5')}</button>
        <button type="button" class="btn map-deck-close" data-map="deck-toggle" aria-label="Kartenverwaltung schließen">${icon('close', 'w-4 h-4')}</button>
      </div>
    </div>
    <div class="map-deck-split">
      <aside class="map-deck-folders" aria-label="Kartenordner">
        <div class="map-deck-folders-head">
          <span>Ordner</span>
          <button type="button" class="btn map-fld-add" data-map="mfld-add" title="Neuen Ordner erstellen">${icon('folderPlus', 'w-3.5 h-3.5')}Ordner</button>
        </div>
        <div class="map-deck-tree">
          <div class="map-fld-row root ${selectedFolder === '' ? 'on' : ''}" style="--depth:0" data-folder-drop="">
            <span class="map-fld-exp empty" aria-hidden="true"></span>
            <button type="button" class="map-fld-btn" data-map="mfld-select" data-id=""><span class="map-fld-ico" aria-hidden="true">${icon('home', 'w-3.5 h-3.5')}</span><span class="map-fld-label">Hauptebene</span><span class="map-fld-cnt">${c.rootCount ?? 0}</span></button>
          </div>
          ${hasFolders ? `<div class="map-fld-row all ${selectedFolder === '__all__' ? 'on' : ''}" style="--depth:0">
            <span class="map-fld-exp empty" aria-hidden="true"></span>
            <button type="button" class="map-fld-btn" data-map="mfld-select" data-id="__all__"><span class="map-fld-ico" aria-hidden="true">${icon('map', 'w-3.5 h-3.5')}</span><span class="map-fld-label">Alle Karten</span><span class="map-fld-cnt">${c.totalCount ?? 0}</span></button>
          </div>` : ''}
          ${folderRows}
          ${!hasFolders ? '<p class="map-note map-fld-empty">Noch keine Ordner. Erstelle Ordner und ziehe Karten hinein.</p>' : ''}
        </div>
      </aside>
      <div class="map-deck-pane">
        <div class="map-deck-pane-head">
          <div class="map-deck-pane-left">
            <nav class="map-deck-crumbs" aria-label="Ordnerpfad">${crumbs}</nav>
            <span class="map-note map-deck-cnt">${visCount} ${visCount === 1 ? 'Karte' : 'Karten'}</span>
          </div>
          <label class="map-deck-scale" title="Thumbnail-Größe anpassen (wie im Datei-Explorer)">
            <span class="map-deck-scale-ico sm" aria-hidden="true">${icon('minus', 'w-3 h-3')}</span>
            <input type="range" min="100" max="260" step="10" data-map="deck-thumb-size" value="${thumbSize}" aria-label="Thumbnail-Größe">
            <span class="map-deck-scale-ico lg" aria-hidden="true">${icon('plus', 'w-3 h-3')}</span>
          </label>
        </div>
        ${bulkBar}
        <div class="map-deck-grid ${compactCards ? 'compact-cards' : ''}" style="--deck-card-w:${thumbSize}px">${cards}${selectMode ? '' : `<button type="button" class="map-deck-card add" data-map="deck-create" aria-label="Neue Karte">${icon('plus', 'w-5 h-5')}<strong>Karte</strong></button>`}</div>
      </div>
      <aside class="map-deck-players-pane ${playersOpen || arm ? 'mob-open' : ''}" aria-label="Spieler zuweisen">
        <div class="map-deck-players-head">
          <span>Spieler</span>
          <small class="map-note">${arm ? 'Karte wählen' : 'Ziehen / Klick'}</small>
        </div>
        <div class="map-deck-players">
          <button type="button" class="map-deck-player all ${arm === 'all' ? 'arm' : ''}" draggable="true" data-drag-kind="players-all" data-map="deck-arm" data-id="all" data-label="Alle Spieler"><span class="map-deck-ava all">Alle</span><span class="map-deck-pinfo"><em>Alle Spieler</em><small>Normalfall</small></span></button>
          ${players || '<p class="map-note map-deck-pempty">Keine Spieler in der Kampagne.</p>'}
        </div>
        <p class="map-deck-hint">${c.esc(hint)}</p>
      </aside>
    </div>
    </div>
    <div class="map-deck-resizer" data-map="deck-resize" role="separator" aria-orientation="horizontal" aria-label="Kartenfenster in der Höhe verstellen" title="Nach oben oder unten ziehen, um die Höhe anzupassen (Doppelklick = Standardhöhe)"><span class="map-deck-grip" aria-hidden="true"></span></div>`;
}

const STD_COLOR_DEFAULT = '#f43f5e';
const STD_COLOR_PRESETS = ['#f43f5e', '#f59e0b', '#eab308', '#22c55e', '#14b8a6', '#38bdf8', '#6366f1', '#a855f7', '#ffffff', '#0f172a'];

function normStdHex(raw, fallback = STD_COLOR_DEFAULT) {
  const s = String(raw || '').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return fallback;
}

export function hexToHsv(hex) {
  const clean = normStdHex(hex);
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h: h >= 360 ? 0 : h, s, v };
}

export function hsvToHex(h, s, v) {
  const hh = ((Number(h) || 0) % 360 + 360) % 360;
  const ss = Math.max(0, Math.min(1, Number(s) || 0));
  const vv = Math.max(0, Math.min(1, Number(v) || 0));
  const c = vv * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vv - c;
  let r1 = 0, g1 = 0, b1 = 0;
  if (hh < 60) { r1 = c; g1 = x; }
  else if (hh < 120) { r1 = x; g1 = c; }
  else if (hh < 180) { g1 = c; b1 = x; }
  else if (hh < 240) { g1 = x; b1 = c; }
  else if (hh < 300) { r1 = x; b1 = c; }
  else { r1 = c; b1 = x; }
  const to2 = (n) => Math.max(0, Math.min(255, Math.round((n + m) * 255))).toString(16).padStart(2, '0');
  return `#${to2(r1)}${to2(g1)}${to2(b1)}`;
}

export function stdColorPickerMarkup(c) {
  const esc = c.esc || ((v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])));
  const hex = normStdHex(c.hex);
  const hsv = c.hsv && Number.isFinite(c.hsv.h) ? c.hsv : hexToHsv(hex);
  const h = ((hsv.h % 360) + 360) % 360;
  const s = Math.max(0, Math.min(1, Number(hsv.s) || 0));
  const v = Math.max(0, Math.min(1, Number(hsv.v) || 0));
  const pureHueHex = hsvToHex(h, 1, 1);
  const presets = STD_COLOR_PRESETS.map((p) => {
    const on = p === hex;
    return `<button type="button" class="map-cp-preset ${on ? 'on' : ''}" data-map="std-color-preset" data-color="${p}" style="background:${p}" aria-label="Farbe ${p.toUpperCase()}" title="${p.toUpperCase()}"></button>`;
  }).join('');
  return `<div id="mapStdColorPop" class="map-rpop map-stdcolor-pop" role="dialog" aria-label="Standardfarbe wählen">
    <div class="map-rpop-head">
      <strong>Standardfarbe</strong>
      <button type="button" class="map-rpop-close" data-map="std-color-cancel" aria-label="Schließen" title="Abbrechen (Esc)">${icon('close', 'w-3.5 h-3.5')}</button>
    </div>
    <div class="map-rpop-body map-cp-body">
      <div class="map-cp-main">
        <div class="map-cp-sv" data-cp-sv="1" style="--cp-hue:${pureHueHex}" role="slider" aria-label="Sättigung und Helligkeit" tabindex="0">
          <span class="map-cp-sv-knob" style="left:${(s * 100).toFixed(2)}%;top:${((1 - v) * 100).toFixed(2)}%"></span>
        </div>
        <div class="map-cp-hue" data-cp-hue="1" role="slider" aria-label="Farbton" tabindex="0">
          <span class="map-cp-hue-knob" style="top:${((h / 360) * 100).toFixed(2)}%"></span>
        </div>
      </div>
      <div class="map-cp-presets" role="group" aria-label="Schnellauswahl">${presets}</div>
      <div class="map-cp-foot">
        <span class="map-cp-preview" style="background:${hex}" aria-hidden="true"></span>
        <input id="mapStdColorHex" class="inp map-cp-hex" type="text" maxlength="7" value="${hex.toUpperCase()}" data-map="std-color-hex" aria-label="Hex-Farbcode" spellcheck="false" autocomplete="off">
        <button type="button" class="btn map-cp-clear" data-map="std-color-clear" title="Auf Standardfarbe (#F43F5E) zurücksetzen">Zurücksetzen</button>
        <button type="button" class="btn btn-pri map-cp-ok" data-map="std-color-ok" title="Standardfarbe übernehmen (Enter)">OK</button>
      </div>
    </div>
  </div>`;
}

function fmtRulerMeters(val) {
  const rounded = Math.round((Number(val) || 0) * 10) / 10;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-6) return String(Math.round(rounded));
  return rounded.toFixed(1).replace('.', ',');
}

export function computeRulerWaypoints(points, cellPx = 64, metersPerCell = 1) {
  const raw = (Array.isArray(points) ? points : []).map((p) => {
    const x = Array.isArray(p) ? Number(p[0]) : Number(p?.x);
    const y = Array.isArray(p) ? Number(p[1]) : Number(p?.y);
    return (Number.isFinite(x) && Number.isFinite(y)) ? { x, y } : null;
  }).filter(Boolean).slice(0, 32);
  const pts = raw.slice();
  if (pts.length >= 3) {
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    if (Math.hypot(last.x - prev.x, last.y - prev.y) < 2) pts.pop();
  }
  const safeCell = Number(cellPx) > 0 ? Number(cellPx) : 64;
  const safeMpc = Number(metersPerCell) > 0 ? Number(metersPerCell) : 1;
  let cumDist = 0;
  const nodes = [];
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cumDist += seg;
    const cumMeters = (cumDist / safeCell) * safeMpc;
    const isEnd = i === pts.length - 1;
    const numStr = fmtRulerMeters(cumMeters);
    nodes.push({
      x: pts[i].x,
      y: pts[i].y,
      cumDist,
      cumMeters,
      label: isEnd ? `${numStr} m` : numStr,
      isEnd
    });
  }
  const totalMeters = (cumDist / safeCell) * safeMpc;
  return { pts, totalDist: cumDist, totalMeters, nodes };
}

export function collectMapOwnImgIds(scene, gm = null, meta = null) {
  const ids = new Set();
  const add = (id) => {
    const s = String(id || '').trim();
    if (s) ids.add(s);
  };
  add(meta?.thumbId);
  add(scene?.settings?.bgImageId);
  const take = (bag) => {
    if (!bag || typeof bag !== 'object') return;
    (Array.isArray(bag.images) ? bag.images : []).forEach((im) => add(im?.imgId));
    (Array.isArray(bag.tokens) ? bag.tokens : []).forEach((t) => add(t?.imgId));
  };
  take(scene?.play);
  take(scene?.map);
  take(gm);
  return [...ids];
}

function collectUsedFolderTree(allFolders, mapList) {
  const byId = new Map();
  (Array.isArray(allFolders) ? allFolders : []).forEach((f) => {
    if (f && f.id) byId.set(String(f.id), f);
  });
  const keep = new Set();
  (Array.isArray(mapList) ? mapList : []).forEach((m) => {
    let cur = String(m?.folderId || '').trim();
    let guard = 0;
    while (cur && byId.has(cur) && !keep.has(cur) && guard < 16) {
      keep.add(cur);
      cur = String(byId.get(cur)?.parentId || '').trim();
      guard += 1;
    }
  });
  return (Array.isArray(allFolders) ? allFolders : [])
    .filter((f) => f && keep.has(String(f.id)))
    .map((f) => ({
      id: String(f.id),
      name: String(f.name || 'Ordner').trim().slice(0, 40) || 'Ordner',
      parentId: (f.parentId && keep.has(String(f.parentId))) ? String(f.parentId) : '',
      open: f.open !== false
    }));
}

export function buildMapBundlePayload({ maps = [], allFolders = [], imagesById = null, campaignName = '' } = {}) {
  const list = Array.isArray(maps) ? maps.filter((m) => m && typeof m === 'object') : [];
  const usedFolders = collectUsedFolderTree(allFolders, list);
  const validFolderIds = new Set(usedFolders.map((f) => f.id));
  const images = {};
  const readImg = (id) => {
    if (!id) return '';
    if (imagesById instanceof Map) return imagesById.get(id) || '';
    if (imagesById && typeof imagesById === 'object') return imagesById[id] || '';
    return '';
  };
  const outMaps = list.map((m) => {
    const entry = {
      id: String(m.id || ''),
      name: String(m.name || 'Karte').trim() || 'Karte',
      folderId: (m.folderId && validFolderIds.has(String(m.folderId))) ? String(m.folderId) : '',
      thumbId: String(m.thumbId || ''),
      settings: m.settings ? JSON.parse(JSON.stringify(m.settings)) : {},
      fow: m.fow ? JSON.parse(JSON.stringify(m.fow)) : null,
      play: m.play ? JSON.parse(JSON.stringify(m.play)) : { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
      map: m.map ? JSON.parse(JSON.stringify(m.map)) : { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
      gm: m.gm ? JSON.parse(JSON.stringify(m.gm)) : null
    };
    const needed = collectMapOwnImgIds(entry, entry.gm, entry);
    needed.forEach((imgId) => {
      if (images[imgId]) return;
      const url = readImg(imgId);
      if (typeof url === 'string' && url) images[imgId] = url;
    });
    return entry;
  });
  return {
    v: 2,
    kind: 'scherbensturm-map-bundle',
    exportedAt: new Date().toISOString(),
    campaignName: String(campaignName || '').trim(),
    mapFolders: usedFolders,
    maps: outMaps,
    images
  };
}

function countBagStats(bag) {
  if (!bag || typeof bag !== 'object') return { tokens: 0, objects: 0 };
  const tokens = Array.isArray(bag.tokens) ? bag.tokens.length : 0;
  const strokes = Array.isArray(bag.strokes) ? bag.strokes.length : 0;
  const images = Array.isArray(bag.images) ? bag.images.length : 0;
  const shapes = Array.isArray(bag.shapes) ? bag.shapes.length : 0;
  const texts = Array.isArray(bag.texts) ? bag.texts.length : 0;
  return { tokens, objects: strokes + images + shapes + texts };
}

function buildMapEntryStats(entry, ownImgs) {
  const sPlay = countBagStats(entry.play);
  const sMap = countBagStats(entry.map);
  const sGm = countBagStats(entry.gm);
  const cols = Number(entry.settings?.cols) || 40;
  const rows = Number(entry.settings?.rows) || 28;
  const walls = Array.isArray(entry.fow?.walls) ? entry.fow.walls.length : 0;
  const fowOps = Array.isArray(entry.fow?.ops) ? entry.fow.ops.length : 0;
  const fowMode = String(entry.settings?.fowMode || 'off');
  return {
    cols,
    rows,
    tokens: sPlay.tokens + sMap.tokens + sGm.tokens,
    objects: sPlay.objects + sMap.objects + sGm.objects,
    walls,
    fowOps,
    hasFow: fowMode !== 'off' || walls > 0 || fowOps > 0,
    imgCount: Object.keys(ownImgs || {}).length
  };
}

function buildFolderLabelPath(folderId, foldersById) {
  if (!folderId || !foldersById.has(folderId)) return '';
  const parts = [];
  let cur = folderId;
  let guard = 0;
  while (cur && foldersById.has(cur) && guard < 12) {
    const f = foldersById.get(cur);
    parts.unshift(String(f.name || 'Ordner'));
    cur = String(f.parentId || '');
    guard += 1;
  }
  return parts.join(' › ');
}

export function parseMapImportPayload(raw, fileName = 'karte.json') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Ungültige Datei: Erwartet wird eine Karten-Datei (.karte.json oder .karten-paket.json).' };
  }
  const cleanFileName = String(fileName || 'karte.json');
  const defaultTitle = cleanFileName.replace(/(?:\.karten-paket|\.karte)?\.json$/i, '').trim() || 'Import';
  const isBundle = raw.kind === 'scherbensturm-map-bundle' || (raw.v === 2 && Array.isArray(raw.maps));
  if (isBundle) {
    const rawMaps = Array.isArray(raw.maps) ? raw.maps.filter((m) => m && typeof m === 'object') : [];
    if (!rawMaps.length) {
      return { ok: false, error: 'Das Karten-Paket enthält keine Karten.' };
    }
    const rawFolders = Array.isArray(raw.mapFolders)
      ? raw.mapFolders.filter((f) => f && f.id && typeof f.id === 'string').map((f) => ({
          id: String(f.id),
          name: String(f.name || 'Ordner').trim().slice(0, 40) || 'Ordner',
          parentId: String(f.parentId || ''),
          open: f.open !== false
        }))
      : [];
    const foldersById = new Map(rawFolders.map((f) => [f.id, f]));
    const sharedImages = raw.images && typeof raw.images === 'object' && !Array.isArray(raw.images) ? raw.images : {};
    const items = rawMaps.map((m, idx) => {
      const mergedImgs = { ...sharedImages, ...(m.images && typeof m.images === 'object' ? m.images : {}) };
      const neededIds = collectMapOwnImgIds(m, m.gm, m);
      const ownImgs = {};
      neededIds.forEach((id) => {
        if (typeof mergedImgs[id] === 'string' && mergedImgs[id]) ownImgs[id] = mergedImgs[id];
      });
      let thumbId = String(m.thumbId || '').trim();
      const inlineThumb = (typeof m.thumbDataUrl === 'string' && m.thumbDataUrl.startsWith('data:image/'))
        ? m.thumbDataUrl
        : ((typeof m.thumb === 'string' && m.thumb.startsWith('data:image/')) ? m.thumb : '');
      if (thumbId && !ownImgs[thumbId] && inlineThumb) {
        ownImgs[thumbId] = inlineThumb;
      } else if (!thumbId && inlineThumb) {
        thumbId = `im_thumb_${idx + 1}`;
        ownImgs[thumbId] = inlineThumb;
      }
      if (thumbId && !ownImgs[thumbId]) thumbId = '';
      const fid = (m.folderId && foldersById.has(String(m.folderId))) ? String(m.folderId) : '';
      return {
        name: String(m.name || `Karte ${idx + 1}`).trim() || `Karte ${idx + 1}`,
        sourceFile: cleanFileName,
        folderId: fid,
        folderPath: buildFolderLabelPath(fid, foldersById),
        thumbId,
        settings: m.settings && typeof m.settings === 'object' ? m.settings : {},
        fow: m.fow && typeof m.fow === 'object' ? m.fow : null,
        play: m.play && typeof m.play === 'object' ? m.play : { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
        map: m.map && typeof m.map === 'object' ? m.map : { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
        gm: m.gm && typeof m.gm === 'object' ? m.gm : null,
        images: ownImgs,
        stats: buildMapEntryStats(m, ownImgs)
      };
    });
    return { ok: true, isBundle: true, folders: rawFolders, items };
  }
  if (raw.v === 1 && (raw.settings || raw.play || raw.map || raw.gm)) {
    const rawImgs = raw.images && typeof raw.images === 'object' && !Array.isArray(raw.images) ? raw.images : {};
    const neededIds = collectMapOwnImgIds(raw, raw.gm, raw);
    const neededSet = new Set(neededIds);
    const ownImgs = {};
    neededIds.forEach((id) => {
      if (typeof rawImgs[id] === 'string' && rawImgs[id]) ownImgs[id] = rawImgs[id];
    });
    let thumbId = String(raw.thumbId || '').trim();
    const inlineThumb = (typeof raw.thumbDataUrl === 'string' && raw.thumbDataUrl.startsWith('data:image/'))
      ? raw.thumbDataUrl
      : ((typeof raw.thumb === 'string' && raw.thumb.startsWith('data:image/')) ? raw.thumb : '');
    if (thumbId && !ownImgs[thumbId] && inlineThumb) {
      ownImgs[thumbId] = inlineThumb;
    } else if (!thumbId && inlineThumb) {
      thumbId = 'im_thumb_1';
      ownImgs[thumbId] = inlineThumb;
    } else if (!thumbId && !Object.prototype.hasOwnProperty.call(raw, 'thumbId')) {
      // Legacy v1-Export (z. B. alte Live-Version ohne thumbId-Feld):
      // Falls genau ein unreferenziertes Bild im Export liegt, ist es das Karten-Thumbnail.
      const extraImgIds = Object.entries(rawImgs)
        .filter(([id, url]) => id && !neededSet.has(id) && typeof url === 'string' && url.startsWith('data:image/'))
        .map(([id]) => id);
      if (extraImgIds.length === 1) {
        thumbId = extraImgIds[0];
        ownImgs[thumbId] = rawImgs[thumbId];
      }
    }
    if (thumbId && !ownImgs[thumbId]) thumbId = '';
    const entry = {
      name: String(raw.name || defaultTitle).trim() || defaultTitle,
      sourceFile: cleanFileName,
      folderId: '',
      folderPath: String(raw.folderPath || raw.folderName || '').trim(),
      thumbId,
      settings: raw.settings && typeof raw.settings === 'object' ? raw.settings : {},
      fow: raw.fow && typeof raw.fow === 'object' ? raw.fow : null,
      play: raw.play && typeof raw.play === 'object' ? raw.play : { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
      map: raw.map && typeof raw.map === 'object' ? raw.map : { tokens: [], strokes: [], images: [], shapes: [], texts: [] },
      gm: raw.gm && typeof raw.gm === 'object' ? raw.gm : null,
      images: ownImgs,
      stats: buildMapEntryStats(raw, ownImgs)
    };
    return { ok: true, isBundle: false, folders: [], items: [entry] };
  }
  if (raw.attributes || raw.profile) {
    return { ok: false, error: 'Das ist ein Charakterbogen-Export, keine Kampagnenkarte.' };
  }
  return { ok: false, error: 'Keine gültige Kampagnenkarten-Datei (.karte.json oder .karten-paket.json).' };
}

export function planImportFolders(existingFolders = [], importedFolders = [], makeId = () => `mfld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`) {
  const nextFolders = (Array.isArray(existingFolders) ? existingFolders : [])
    .filter((f) => f && f.id)
    .map((f) => ({ id: String(f.id), name: String(f.name || 'Ordner'), parentId: String(f.parentId || ''), open: f.open !== false }));
  const srcList = (Array.isArray(importedFolders) ? importedFolders : []).filter((f) => f && f.id);
  const srcById = new Map(srcList.map((f) => [String(f.id), f]));
  const folderIdMap = new Map();
  let createdCount = 0;

  const findExisting = (parentId, name) => {
    const targetName = String(name || '').trim().toLowerCase();
    return nextFolders.find((f) => String(f.parentId || '') === String(parentId || '') && String(f.name || '').trim().toLowerCase() === targetName) || null;
  };

  const resolveFolder = (oldId, depth = 0) => {
    const key = String(oldId || '').trim();
    if (!key || !srcById.has(key) || depth > 12) return '';
    if (folderIdMap.has(key)) return folderIdMap.get(key);
    const src = srcById.get(key);
    const resolvedParent = src.parentId && src.parentId !== key ? resolveFolder(src.parentId, depth + 1) : '';
    const clean = String(src.name || 'Ordner').trim().slice(0, 40) || 'Ordner';
    const hit = findExisting(resolvedParent, clean);
    if (hit) {
      folderIdMap.set(key, hit.id);
      return hit.id;
    }
    const usedIds = new Set(nextFolders.map((f) => f.id));
    let nid = makeId();
    while (usedIds.has(nid)) nid = makeId();
    nextFolders.push({ id: nid, name: clean, parentId: resolvedParent, open: src.open !== false });
    folderIdMap.set(key, nid);
    createdCount += 1;
    return nid;
  };

  srcList.forEach((f) => resolveFolder(f.id, 0));
  return { nextFolders, folderIdMap, createdCount };
}

export function mapImportModalMarkup(c) {
  const items = Array.isArray(c.items) ? c.items : [];
  const busy = Boolean(c.busy);
  const status = String(c.status || '');
  const err = String(c.error || '');
  const hasExportFolders = Boolean(c.hasExportFolders);
  const targetFolder = String(c.targetFolder ?? (hasExportFolders ? '__keep__' : ''));
  const folderOpts = Array.isArray(c.folderOptions) ? c.folderOptions : [];

  const errBox = err
    ? `<div class="map-imp-err" role="alert">${icon('alertTriangle', 'w-3.5 h-3.5')}<span>${c.esc(err)}</span></div>`
    : '';

  const folderSelect = items.length
    ? `<label class="map-imp-fld-sel">
        <span>Zielordner</span>
        <select class="inp" data-map="map-import-folder" ${busy ? 'disabled' : ''}>
          ${hasExportFolders ? `<option value="__keep__" ${targetFolder === '__keep__' ? 'selected' : ''}>Ordnerstruktur aus Export beibehalten</option>` : ''}
          <option value="" ${targetFolder === '' ? 'selected' : ''}>Hauptebene</option>
          ${folderOpts.map((f) => `<option value="${c.esc(f.id)}" ${targetFolder === f.id ? 'selected' : ''}>${c.esc(f.label)}</option>`).join('')}
        </select>
      </label>`
    : '';

  const rowsHtml = items.map((it) => {
    const thumbSrc = (it.thumbId && it.images?.[it.thumbId]) || (it.settings?.bgImageId && it.images?.[it.settings.bgImageId]) || '';
    const thumbHtml = thumbSrc
      ? `<img class="map-imp-thumb" src="${c.esc(thumbSrc)}" alt="">`
      : `<span class="map-imp-thumb ph" aria-hidden="true">${icon('map', 'w-4 h-4')}</span>`;
    const st = it.stats || {};
    const chips = [
      `${st.cols || 40}×${st.rows || 28}`,
      st.tokens ? `${st.tokens} Token${st.tokens === 1 ? '' : 's'}` : '',
      st.objects ? `${st.objects} Obj.` : '',
      st.walls ? `${st.walls} Wände` : '',
      st.hasFow ? 'Fog of War' : '',
      st.imgCount ? `${st.imgCount} Bild${st.imgCount === 1 ? '' : 'er'}` : ''
    ].filter(Boolean).map((lbl) => `<span class="map-imp-chip">${c.esc(lbl)}</span>`).join('');
    const fldChip = it.folderPath ? `<span class="map-imp-chip fld">${icon('folder', 'w-3 h-3')}${c.esc(it.folderPath)}</span>` : '';
    return `<div class="map-imp-row">
      ${thumbHtml}
      <div class="map-imp-meta">
        <input type="text" class="inp map-imp-name" data-map-imp-name="${c.esc(it.localId)}" value="${c.esc(it.name || '')}" maxlength="48" placeholder="Kartenname" aria-label="Kartenname" ${busy ? 'disabled' : ''}>
        <div class="map-imp-chips">${fldChip}${chips}</div>
      </div>
      <button type="button" class="btn map-imp-rm" data-map="map-import-remove" data-id="${c.esc(it.localId)}" ${busy ? 'disabled' : ''} aria-label="Aus Importliste entfernen" title="Entfernen">${icon('close', 'w-3.5 h-3.5')}</button>
    </div>`;
  }).join('');

  const body = !items.length
    ? `<div class="map-imp-drop" data-map-import-dropzone="1">
        <div class="map-imp-drop-ico">${icon('upload', 'w-5 h-5')}</div>
        <strong>Karten-Datei(en) (.json) auswählen oder hierher ziehen</strong>
        <p class="map-note">Unterstützt einzelne Karten (<code>.karte.json</code>), mehrere Dateien gleichzeitig und komplette Karten-Pakete (<code>.karten-paket.json</code>) inkl. Ordner, Vorschaubilder, Hintergründe, Tokens, Zeichnungen, Wände &amp; Fog of War.</p>
        <button type="button" class="btn btn-pri" data-map="map-import-pick" ${busy ? 'disabled' : ''}>${icon('upload', 'w-3.5 h-3.5')} .json-Datei(en) wählen</button>
      </div>`
    : `<div class="map-imp-drop compact" data-map-import-dropzone="1">
        <div class="map-imp-list-head">
          <span class="map-imp-cnt">${items.length} ${items.length === 1 ? 'Karte' : 'Karten'} bereit</span>
          <div class="map-imp-list-acts">
            <button type="button" class="btn" data-map="map-import-add" ${busy ? 'disabled' : ''}>${icon('plus', 'w-3.5 h-3.5')} Weitere hinzufügen</button>
            <button type="button" class="btn" data-map="map-import-clear" ${busy ? 'disabled' : ''}>Alle entfernen</button>
          </div>
        </div>
        <div class="map-imp-list">${rowsHtml}</div>
      </div>
      ${folderSelect}`;

  const stayLabel = items.length > 1 ? `Alle ${items.length} importieren` : 'Importieren';
  const openLabel = items.length > 1 ? 'Importieren & 1. öffnen' : 'Importieren & öffnen';

  return `<div class="map-gear-head">
    <h2>Karten importieren (.json)</h2>
    <button type="button" class="btn map-marker-x" data-map="map-import-close" ${busy ? 'disabled' : ''} aria-label="Schließen">${icon('close', 'w-4 h-4')}</button>
  </div>
  <div class="map-imp-body">
    ${body}
    ${errBox}
    ${status ? `<div class="map-imp-status">${c.esc(status)}</div>` : ''}
  </div>
  <div class="map-imp-foot">
    <button type="button" class="btn" data-map="map-import-close" ${busy ? 'disabled' : ''}>Abbrechen</button>
    <div class="map-imp-foot-acts">
      <button type="button" class="btn ${items.length > 1 ? 'btn-pri' : ''}" data-map="map-import-run" data-open="0" ${busy || !items.length ? 'disabled' : ''}>${icon('upload', 'w-3.5 h-3.5')} ${busy ? 'Importiere…' : stayLabel}</button>
      <button type="button" class="btn ${items.length <= 1 ? 'btn-pri' : ''}" data-map="map-import-run" data-open="1" ${busy || !items.length ? 'disabled' : ''}>${icon('upload', 'w-3.5 h-3.5')} ${busy ? 'Importiere…' : openLabel}</button>
    </div>
  </div>`;
}

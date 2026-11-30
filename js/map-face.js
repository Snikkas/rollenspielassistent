export function sideMarkup(c) {
  const tab = (id, label) => `<button type="button" class="map-tab ${c.sideTab === id ? 'on' : ''}" data-map="side-tab" data-tab="${id}">${label}</button>`;
  const tabs = `<div class="map-side-tabs">${tab('chars', 'Charaktere')}${c.gm ? tab('maps', 'Karte') : ''}</div>`;
  const body = c.sideTab === 'maps' && c.gm ? c.maps : c.chars;
  return `<button type="button" class="map-side-arrow" data-map="toggle-chars" aria-expanded="${c.open ? 'true' : 'false'}" aria-label="${c.open ? 'Seitenleiste zuklappen' : 'Seitenleiste aufklappen'}">${c.open ? '›' : '‹'}</button>
    <div class="map-side-main" ${c.open ? '' : 'hidden'}>
      ${tabs}
      <div id="mapSideBody" class="map-side-body">${body}</div>
    </div>`;
}

function row(c, item) {
  const thumb = item.img ? `<img class="map-avatar" src="${c.esc(item.img)}" alt="">` : `<span class="map-avatar"></span>`;
  const link = item.href ? `<a class="btn" href="${c.esc(item.href)}">Bogen</a>` : '';
  const extra = item.extra || '';
  return `<div class="map-row">
    <span class="map-drag" draggable="true" data-drag-kind="${item.drag}" data-id="${c.esc(item.id)}" data-label="${c.esc(item.name)}" title="Auf die Karte ziehen">⠿</span>
    ${thumb}
    <button type="button" data-map="${item.pick}" data-id="${c.esc(item.id)}"><span>${c.esc(item.name)}</span></button>
    ${extra}${link}
  </div>`;
}

export function charListMarkup(c) {
  const sections = Array.isArray(c.sections) ? c.sections : [];
  const placed = new Set(sections.flatMap((s) => s.members || []));
  const loose = [];
  c.chars.forEach((ch) => { if (!placed.has('char:' + ch.id)) loose.push({ key: 'char:' + ch.id, item: charItem(c, ch) }); });
  (c.gm ? c.actors : c.actors.filter((a) => a.show)).forEach((a) => { if (!placed.has('actor:' + a.id)) loose.push({ key: 'actor:' + a.id, item: actorItem(c, a) }); });
  const block = (title, open, id, members) => {
    const body = members.map((m) => m.item || lookup(c, m)).filter(Boolean).map((item) => row(c, item)).join('');
    return `<section class="map-sec">
      <div class="map-sec-h"><button type="button" class="btn" data-map="sec-toggle" data-id="${c.esc(id)}">${open ? '▾' : '▸'}</button><span>${c.esc(title)}</span></div>
      <div ${open ? '' : 'hidden'}>${body || '<p class="map-note">Leer.</p>'}</div>
    </section>`;
  };
  const folders = sections.map((s) => block(s.name, s.open !== false, s.id, (s.members || []).map((key) => ({ key, item: lookup(c, key) })).filter((m) => m.item)));
  const add = c.gm ? `<label class="map-note">Abschnitt <input id="mapSecName" class="inp" maxlength="40" placeholder="Name"></label><button type="button" class="btn" data-map="sec-add">Abschnitt anlegen</button>
    <label class="map-note">Neue Figur <input id="mapActorName" class="inp" maxlength="40" placeholder="Name"></label><button type="button" class="btn" data-map="actor-add">Figur anlegen</button>` : '';
  return `${folders.join('')}${block('Ohne Abschnitt', true, '', loose)}${add}`;
}
function charItem(c, ch) {
  const secs = (c.sections || []).map((s) => `<option value="${c.esc(s.id)}">${c.esc(s.name)}</option>`).join('');
  const extra = c.gm && secs ? `<select class="inp" data-map="sec-move" data-key="char:${c.esc(ch.id)}"><option value="">Abschnitt</option>${secs}</select>` : '';
  return { id: ch.id, name: ch.name || 'Charakter', img: c.portrait(ch.id), drag: 'token', pick: 'pick-char', href: `?char=${encodeURIComponent(ch.id)}`, extra };
}
function actorItem(c, a) {
  const extra = c.gm ? `<input class="inp" data-map="actor-name" data-id="${c.esc(a.id)}" value="${c.esc(a.name || '')}" maxlength="40">
    <button type="button" class="btn" data-map="actor-img" data-id="${c.esc(a.id)}">Bild</button>
    <label class="map-check"><input type="checkbox" data-map="actor-show" data-id="${c.esc(a.id)}" ${a.show ? 'checked' : ''}>Spieler</label>
    <button type="button" class="btn" data-map="actor-del" data-id="${c.esc(a.id)}" aria-label="Löschen">✕</button>` : '';
  return { id: a.id, name: a.name || 'Figur', img: a.imgId && c.image ? c.image(a.imgId) : '', drag: 'actor', pick: 'pick-actor', extra };
}
function lookup(c, key) {
  const [kind, id] = String(key).split(':');
  if (kind === 'char') {
    const ch = c.chars.find((x) => x.id === id);
    return ch ? charItem(c, ch) : null;
  }
  const a = c.actors.find((x) => x.id === id);
  if (!a || (!c.gm && !a.show)) return null;
  return actorItem(c, a);
}

export function mapSettingsMarkup(c) {
  const s = c.settings;
  const users = c.users.map((u) => {
    const on = c.playerMaps[String(u).toLowerCase()] === c.mapId;
    return `<label class="map-check"><input type="checkbox" data-map="player-map" data-user="${c.esc(u)}" ${on ? 'checked' : ''}>${c.esc(u)}</label>`;
  }).join('');
  const colors = ['lp', 'mlp', 'ap', 'map', 'cres'].map((k) => {
    const label = { lp: 'LP', mlp: 'mLP', ap: 'AP', map: 'mAP', cres: 'Eigene' }[k];
    return `<label class="map-note">${label} <input type="color" data-map="res-color" data-key="${k}" value="${c.resColors[k] || c.fallback[k]}"></label>`;
  }).join('');
  const objs = c.objects.map((o, i) => `<div class="map-row ${c.selectedId === o.id ? 'on' : ''}">
    <button type="button" data-map="z-step" data-dir="-1" data-id="${c.esc(o.id)}" data-layer="${o.layer}" aria-label="Nach hinten">↑</button>
    <button type="button" data-map="z-step" data-dir="1" data-id="${c.esc(o.id)}" data-layer="${o.layer}" aria-label="Nach vorne">↓</button>
    <button type="button" data-map="select-obj" data-id="${c.esc(o.id)}" data-layer="${o.layer}"><span>${c.esc(o.label)}</span></button>
    <span class="map-note">${c.esc(o.layer)}</span>
    <button type="button" class="btn" data-map="del" data-id="${c.esc(o.id)}" data-layer="${o.layer}" aria-label="Löschen">✕</button>
  </div>`).join('');
  return `<label class="map-note">Name <input id="mapName" class="inp" maxlength="48" value="${c.esc(s.name)}"></label>
    <button type="button" class="btn ${s.gridOn ? 'on' : ''}" data-map="grid">${s.gridOn ? 'Raster an' : 'Raster aus'}</button>
    <label class="map-note">Meter/Zelle <input id="mapMeters" class="inp" inputmode="decimal" value="${String(s.meters).replace('.', ',')}"></label>
    <label class="map-note">Breite <input id="mapCols" class="inp" inputmode="numeric" value="${s.cols}"></label>
    <label class="map-note">Höhe <input id="mapRows" class="inp" inputmode="numeric" value="${s.rows}"></label>
    <label class="map-note">Hintergrund <input id="mapBgColor" type="color" value="${s.bg}"></label>
    <label class="map-note">Rasterfarbe <input id="mapGridColor" type="color" value="${s.grid}"></label>
    <h2>Ressourcenfarben</h2><div class="map-color-grid">${colors}</div>
    <h2>Spieler auf dieser Karte</h2><div class="map-list">${users || '<p class="map-note">Keine Spieler.</p>'}</div>
    <button type="button" class="btn" data-map="activate" ${s.active ? 'disabled' : ''}>Für alle aktiv</button>
    <section class="map-sec"><button type="button" class="btn" data-map="obj-folder">${c.objOpen ? '▾' : '▸'} Objekte</button>
      <div class="map-list" ${c.objOpen ? '' : 'hidden'}>${objs || '<p class="map-note">Nichts auf der Karte.</p>'}</div>
    </section>`;
}

export function optMarkup(c) {
  if (!c.tool || c.tool === 'select' || c.tool === 'image') return '';
  const swatches = c.colors.map((col) => `<button type="button" class="map-swatch ${c.color === col ? 'on' : ''}" style="background:${col}" data-map="color" data-color="${col}" aria-label="Farbe ${col}"></button>`).join('');
  const widths = c.widths.map((w) => `<button type="button" class="btn ${c.width === w ? 'on' : ''}" data-map="width" data-width="${w}">${w}</button>`).join('');
  if (c.tool === 'measure') {
    const modes = [['line', 'Linie'], ['angle', 'Winkel'], ['radius', 'Kreis']].map(([id, label]) => `<button type="button" class="btn ${c.measureMode === id ? 'on' : ''}" data-map="measure-mode" data-mode="${id}">${label}</button>`).join('');
    const angles = [30, 45, 60, 90].map((n) => `<button type="button" class="btn ${c.measureAngle === n ? 'on' : ''}" data-map="measure-angle" data-angle="${n}">${n}°</button>`).join('');
    return `<div class="map-opt" id="mapOpt"><p class="map-note">Lineal</p><div class="map-swatches">${swatches}</div><div class="map-widths">${widths}</div><div class="map-widths">${modes}</div>${c.measureMode === 'angle' ? `<div class="map-widths">${angles}</div>` : ''}<p class="map-note">Shift hält die Kette. Rechtsklick setzt den nächsten Punkt.</p></div>`;
  }
  if (c.tool === 'shape') {
    return `<div class="map-opt" id="mapOpt"><p class="map-note">Form</p>
      <div class="map-widths"><button type="button" class="btn ${c.shapeKind === 'rect' ? 'on' : ''}" data-map="shape-kind" data-kind="rect">Quadrat</button><button type="button" class="btn ${c.shapeKind === 'circle' ? 'on' : ''}" data-map="shape-kind" data-kind="circle">Kreis</button></div>
      <p class="map-note">Rand</p><div class="map-swatches">${swatches}</div>
      <label class="map-check"><input type="checkbox" data-map="stroke-clear" ${c.strokeClear ? 'checked' : ''}>Rand transparent</label>
      <p class="map-note">Füllung</p><input type="color" data-map="fill" value="${c.fill || '#38bdf8'}">
      <label class="map-check"><input type="checkbox" data-map="fill-clear" ${c.fill ? '' : 'checked'}>Füllung transparent</label>
      <div class="map-widths">${widths}</div></div>`;
  }
  if (c.tool === 'text') {
    return `<div class="map-opt" id="mapOpt"><p class="map-note">Text</p><div class="map-swatches">${swatches}</div>
      <label class="map-note">Größe <input id="mapFont" class="inp" inputmode="numeric" value="${c.font}"></label>
      <label class="map-check"><input type="checkbox" data-map="font-flag" data-flag="bold" ${c.bold ? 'checked' : ''}>Fett</label>
      <label class="map-check"><input type="checkbox" data-map="font-flag" data-flag="italic" ${c.italic ? 'checked' : ''}>Kursiv</label>
      <label class="map-check"><input type="checkbox" data-map="font-flag" data-flag="underline" ${c.underline ? 'checked' : ''}>Unterstrichen</label></div>`;
  }
  if (c.tool === 'paint' || c.tool === 'erase') return `<div class="map-opt" id="mapOpt"><p class="map-note">${c.tool === 'erase' ? 'Radierer' : 'Malen'}</p><div class="map-swatches">${swatches}</div><div class="map-widths">${widths}</div></div>`;
  return '';
}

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

export function charListMarkup(c) {
  const row = (id, name, extra) => `<div class="map-row" draggable="true" data-drag-kind="token" data-id="${c.esc(id)}" data-label="${c.esc(name)}">
      <button type="button" data-map="pick-char" data-id="${c.esc(id)}"><span>${c.esc(name)}</span></button>${extra}</div>`;
  const chars = c.chars.map((ch) => {
    const acc = c.access(ch.id) || {};
    const toggles = c.gm ? `<label class="map-check"><input type="checkbox" data-map="access" data-id="${c.esc(ch.id)}" data-flag="show" ${acc.show ? 'checked' : ''}>sichtbar</label><label class="map-check"><input type="checkbox" data-map="access" data-id="${c.esc(ch.id)}" data-flag="link" ${acc.link ? 'checked' : ''}>Bogen</label>` : '';
    return row(ch.id, ch.name || 'Charakter', toggles);
  }).join('');
  const actors = c.gm ? c.actors.map((a) => `<div class="map-row" draggable="true" data-drag-kind="actor" data-id="${c.esc(a.id)}" data-label="${c.esc(a.name || 'Figur')}">
      <button type="button" data-map="pick-actor" data-id="${c.esc(a.id)}"><span>${c.esc(a.name || 'Figur')}</span></button>
      <button type="button" class="btn" data-map="actor-img" data-id="${c.esc(a.id)}">Bild</button>
      <button type="button" class="btn" data-map="actor-del" data-id="${c.esc(a.id)}" aria-label="Figur löschen">✕</button>
    </div>`).join('') : '';
  const add = c.gm ? `<label class="map-note">Neue Figur <input id="mapActorName" class="inp" maxlength="40" placeholder="Name"></label><button type="button" class="btn" data-map="actor-add">Anlegen</button>` : '';
  return `<p class="map-note">Ziehen oder antippen, dann auf die Karte setzen.</p><div class="map-list">${chars || '<p class="map-note">Keine freigegebenen Charaktere.</p>'}</div>${c.gm ? `<h2>Figuren</h2><div class="map-list">${actors || '<p class="map-note">Noch keine eigenen Figuren.</p>'}</div>${add}` : ''}`;
}

export function mapSettingsMarkup(c) {
  const s = c.settings;
  const users = c.users.map((u) => {
    const on = c.playerMaps[String(u).toLowerCase()] === c.mapId;
    return `<label class="map-check"><input type="checkbox" data-map="player-map" data-user="${c.esc(u)}" ${on ? 'checked' : ''}>${c.esc(u)}</label>`;
  }).join('');
  const colors = ['lp', 'mlp', 'ap', 'map', 'cres'].map((k) => {
    const label = { lp: 'LP', mlp: 'mLP', ap: 'AP', map: 'mAP', cres: 'Eigene' }[k];
    const val = c.resColors[k] || c.fallback[k];
    return `<label class="map-note">${label} <input type="color" data-map="res-color" data-key="${k}" value="${val}"></label>`;
  }).join('');
  const objs = c.objects.map((o) => `<div class="map-row ${c.selectedId === o.id ? 'on' : ''}"><button type="button" data-map="select-obj" data-id="${c.esc(o.id)}" data-layer="${o.layer}"><span>${c.esc(o.label)}</span></button><span class="map-note">${c.esc(o.layer)}</span><button type="button" class="btn" data-map="del" data-id="${c.esc(o.id)}" data-layer="${o.layer}" aria-label="Löschen">✕</button></div>`).join('');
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
    <h2>Objekte</h2><div class="map-list">${objs || '<p class="map-note">Nichts auf der Karte.</p>'}</div>
    <p class="map-note">Alte, nicht anklickbare Token stehen hier und lassen sich löschen.</p>`;
}

export function optMarkup(c) {
  if (c.tool === 'select' || c.tool === 'measure') {
    if (c.tool !== 'measure') return '';
  }
  const swatches = c.colors.map((col) => `<button type="button" class="map-swatch ${c.color === col ? 'on' : ''}" style="background:${col}" data-map="color" data-color="${col}" aria-label="Farbe ${col}"></button>`).join('');
  const widths = c.widths.map((w) => `<button type="button" class="btn ${c.width === w ? 'on' : ''}" data-map="width" data-width="${w}">${w}</button>`).join('');
  if (c.tool === 'measure') {
    const modes = [['line', 'Linie'], ['angle', 'Winkel'], ['radius', 'Kreis']].map(([id, label]) => `<button type="button" class="btn ${c.measureMode === id ? 'on' : ''}" data-map="measure-mode" data-mode="${id}">${label}</button>`).join('');
    const angles = [30, 45, 60, 90].map((n) => `<button type="button" class="btn ${c.measureAngle === n ? 'on' : ''}" data-map="measure-angle" data-angle="${n}">${n}°</button>`).join('');
    return `<div class="map-opt"><p class="map-note">Lineal</p><div class="map-swatches">${swatches}</div><div class="map-widths">${widths}</div>${modes}${c.measureMode === 'angle' ? `<div class="map-widths">${angles}</div>` : ''}<p class="map-note">Shift hält die Linie. Rechtsklick setzt einen Knick.</p></div>`;
  }
  if (c.tool === 'shape') {
    return `<div class="map-opt"><p class="map-note">Form</p>
      <div class="map-widths"><button type="button" class="btn ${c.shapeKind === 'rect' ? 'on' : ''}" data-map="shape-kind" data-kind="rect">Quadrat</button><button type="button" class="btn ${c.shapeKind === 'circle' ? 'on' : ''}" data-map="shape-kind" data-kind="circle">Kreis</button></div>
      <p class="map-note">Rand</p><div class="map-swatches">${swatches}</div>
      <label class="map-check"><input type="checkbox" data-map="stroke-clear" ${c.strokeClear ? 'checked' : ''}>Rand transparent</label>
      <p class="map-note">Füllung</p><input type="color" data-map="fill" value="${c.fill || '#38bdf8'}">
      <label class="map-check"><input type="checkbox" data-map="fill-clear" ${c.fill ? '' : 'checked'}>Füllung transparent</label>
      <div class="map-widths">${widths}</div></div>`;
  }
  if (c.tool === 'text') {
    return `<div class="map-opt"><p class="map-note">Text</p><div class="map-swatches">${swatches}</div>
      <label class="map-note">Größe <input id="mapFont" class="inp" inputmode="numeric" value="${c.font}"></label>
      <label class="map-check"><input type="checkbox" data-map="font-flag" data-flag="bold" ${c.bold ? 'checked' : ''}>Fett</label>
      <label class="map-check"><input type="checkbox" data-map="font-flag" data-flag="italic" ${c.italic ? 'checked' : ''}>Kursiv</label>
      <label class="map-check"><input type="checkbox" data-map="font-flag" data-flag="underline" ${c.underline ? 'checked' : ''}>Unterstrichen</label></div>`;
  }
  if (c.tool === 'paint' || c.tool === 'erase') {
    return `<div class="map-opt"><p class="map-note">${c.tool === 'erase' ? 'Radierer' : 'Malen'}</p><div class="map-swatches">${swatches}</div><div class="map-widths">${widths}</div></div>`;
  }
  return '';
}

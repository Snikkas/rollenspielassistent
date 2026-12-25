export function sideMarkup(c) {
  const tab = (id, label) => `<button type="button" class="map-tab ${!c.opts && c.sideTab === id ? 'on' : ''}" data-map="side-tab" data-tab="${id}">${label}</button>`;
  const watchDot = c.watchBadge?.active ? `<span class="map-tab-dot ${c.watchBadge.joined ? 'joined' : ''}" aria-hidden="true"></span>` : '';
  const tabs = `<div class="map-side-tabs">${c.chat ? tab('chat', 'Chat') : ''}${tab('chars', 'Charaktere')}${c.watch ? tab('watch', `Stream${watchDot}`) : ''}${c.gm ? tab('gallery', 'Galerie') : ''}<button type="button" class="map-tab map-gear-tab ${c.opts ? 'on' : ''}" data-map="map-opts" aria-label="Darstellung" data-tip="Farbschema, Standardfarbe, Würfelfeed">⚙</button></div>`;
  const body = c.opts
    ? c.options
    : (c.sideTab === 'chat' && c.chat
      ? c.chatBody
      : (c.sideTab === 'watch' && c.watch
        ? c.watchBody
        : (c.sideTab === 'gallery' && c.gm ? c.gallery : c.chars)));
  return `<button type="button" class="map-side-arrow" data-map="toggle-chars" aria-expanded="${c.open ? 'true' : 'false'}" aria-label="${c.open ? 'Seitenleiste zuklappen' : 'Seitenleiste aufklappen'}">${c.open ? '›' : '‹'}</button>
    <div class="map-side-main" ${c.open ? '' : 'hidden'}>${tabs}<div id="mapSideBody" class="map-side-body">${body}</div></div>`;
}

function person(c, item) {
  const thumb = item.img
    ? `<img class="map-avatar" draggable="false" src="${c.esc(item.img)}" alt="">`
    : `<span class="map-avatar" draggable="false"></span>`;
  const link = item.href ? `<a class="btn map-sheet" href="${c.esc(item.href)}">Bogen</a>` : '';
  const gear = item.canOpts
    ? `<button type="button" class="btn map-tok-gear ${c.activeTokOpt === item.secKey ? 'on' : ''}" data-map="tok-opts" data-tok-kind="${item.tokKind}" data-id="${c.esc(item.id)}" title="${c.gm ? 'Token-Optionen' : 'Tokenbild'}" aria-label="Token-Optionen">⚙</button>`
    : '';
  const canDrag = Boolean(c.gm || item.canControl);
  const dragKey = item.secKey || '';
  const dots = c.gm && item.dotsHtml ? `<span class="map-tok-dots">${item.dotsHtml}</span>` : '';
  const typeTag = c.gm && item.isEnemy ? `<span class="map-tok-type-tag enemy" title="NSC-Bogen">NSC</span>` : (c.gm && item.isActor ? `<span class="map-tok-type-tag npc" title="Freies NSC-Token (ohne Charakterbogen)">Token</span>` : '');
  return `<article class="map-person" data-sec-item="${c.esc(dragKey)}">
    <div class="map-row ${canDrag ? '' : 'no-drag'}" draggable="${canDrag ? 'true' : 'false'}" data-drag-kind="${item.drag}" data-id="${c.esc(item.id)}" data-sec-key="${c.esc(dragKey)}" data-label="${c.esc(item.name)}" data-img="${c.esc(item.imgId || '')}" data-can-ctrl="${item.canControl ? '1' : '0'}">
      ${canDrag ? `<span class="map-drag" data-touch-drag="1" aria-hidden="true" title="Ziehen auf Karte oder in anderen Abschnitt">⠿</span>` : ''}
      ${thumb}
      <span class="map-name">${typeTag}${c.esc(item.name)}</span>
      ${dots}
      ${gear}
      ${link}
    </div>
  </article>`;
}

export function charListMarkup(c) {
  const sections = c.sections.length ? c.sections : [{ id: 'sec_std', name: 'Standardordner', open: true, members: [] }];
  const placed = new Set(sections.flatMap((s) => s.members || []));
  const loose = [];
  c.chars.forEach((ch) => { if (!placed.has('char:' + ch.id)) loose.push('char:' + ch.id); });
  const actors = c.actors || [];
  actors.forEach((a) => { if (!placed.has('actor:' + a.id)) loose.push('actor:' + a.id); });
  const std = sections.find((s) => s.id === 'sec_std') || sections[0];
  const blocks = sections
    .map((s, i) => sectionBlock(c, s, i, sections.length, s.id === std.id ? [...(s.members || []), ...loose.filter((k) => !(s.members || []).includes(k))] : s.members))
    .filter(Boolean);
  const legend = c.gm
    ? `<div class="map-tok-legend" title="Legende der farbigen Punkte neben jedem Token">
        <span><i class="map-tok-dot vis-all"></i>Alle Spieler</span>
        <span><i class="map-tok-dot vis-some"></i>Ausgewählte</span>
        <span><i class="map-tok-dot ctrl-on"></i>Kontrolle</span>
        <span><i class="map-tok-dot vis-none"></i>Nur SL</span>
      </div>`
    : '';
  const add = c.gm ? `<button type="button" class="btn" data-map="sec-add">Abschnitt erstellen</button><button type="button" class="btn" data-map="actor-add">Token erstellen (NPC)</button>` : '';
  const emptyPlayer = (!c.gm && !blocks.length) ? `<p class="map-note">Derzeit sind keine freigegebenen Tokens in den Abschnitten vorhanden.</p>` : '';
  return `${legend}${blocks.join('')}${emptyPlayer}${add}`;
}

function penIcon() {
  return `<svg class="map-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L18 10l-4-4L4 16v4z" fill="none" stroke="currentColor" stroke-width="2"/><path d="m13 6 4 4" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
}
function checkIcon() {
  return `<svg class="map-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function mapIcon() {
  return `<svg class="map-deck-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5 3.5 6.2v13.3L9 17.8l6 1.7 5.5-1.7V4.5L15 6.2 9 4.5z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 4.5v13.3M15 6.2v13.3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
}
function sectionBlock(c, s, i, n, members) {
  const items = (members || []).map((key) => lookup(c, key)).filter(Boolean);
  // Spieler sehen keine Abschnitte ohne mindestens ein für sie freigegebenes Token
  if (!c.gm && !items.length) return '';
  const body = items.map((item) => person(c, item)).join('');
  const editing = Boolean(c.gm && c.secEdit === s.id);
  const title = editing
    ? `<input class="inp" data-map="sec-name" data-id="${c.esc(s.id)}" value="${c.esc(s.name || 'Standardordner')}" maxlength="40" aria-label="Abschnittsname"><button type="button" class="btn map-sec-pen" data-map="sec-save" data-id="${c.esc(s.id)}" aria-label="Namen speichern">${checkIcon()}</button>`
    : `<strong>${c.esc(s.name || 'Standardordner')}</strong>${c.gm ? `<button type="button" class="btn map-sec-pen" data-map="sec-edit" data-id="${c.esc(s.id)}" aria-label="Abschnitt umbenennen">${penIcon()}</button>` : ''}`;
  const tools = c.gm ? `<div class="map-sec-tools">
      <button type="button" class="btn" data-map="sec-order" data-id="${c.esc(s.id)}" data-dir="-1" ${i ? '' : 'disabled'} aria-label="Nach oben">↑</button>
      <button type="button" class="btn" data-map="sec-order" data-id="${c.esc(s.id)}" data-dir="1" ${i < n - 1 ? '' : 'disabled'} aria-label="Nach unten">↓</button>
      <button type="button" class="btn" data-map="sec-del" data-id="${c.esc(s.id)}">Löschen</button>
    </div>` : '';
  return `<section class="map-sec" data-sec-drop="${c.esc(s.id)}">
    <div class="map-sec-title">
      <button type="button" class="btn" data-map="sec-toggle" data-id="${c.esc(s.id)}" aria-label="${s.open === false ? 'Aufklappen' : 'Zuklappen'}">${s.open === false ? '▸' : '▾'}</button>
      ${title}
    </div>
    ${tools}
    <div ${s.open === false ? 'hidden' : ''}>${body || '<p class="map-note">Leer.</p>'}</div>
  </section>`;
}

function buildPermDots(c, perm, ownerName) {
  const dots = [];
  if (perm.visMode === 'all') {
    dots.push(`<i class="map-tok-dot vis-all" title="Sichtbar in Abschnitten: Alle Spieler"></i>`);
  } else if (perm.visMode === 'users' && perm.visUsers.length) {
    const names = perm.visUsers.map((u) => (c.players || []).find((p) => p.toLowerCase() === u) || u).join(', ');
    dots.push(`<i class="map-tok-dot vis-some" title="Sichtbar in Abschnitten für: ${c.esc(names)}"></i>`);
  } else {
    dots.push(`<i class="map-tok-dot vis-none" title="In Abschnitten nur für Spielleitung sichtbar (auf der Karte dennoch sichtbar, sobald platziert)"></i>`);
  }
  if (perm.ctrlMode === 'all') {
    dots.push(`<i class="map-tok-dot ctrl-on" title="Kontrolle auf Spielbereich: Alle Spieler"></i>`);
  } else if (perm.ctrlMode === 'users' && perm.ctrlUsers.length) {
    const names = perm.ctrlUsers.map((u) => (c.players || []).find((p) => p.toLowerCase() === u) || u).join(', ');
    dots.push(`<i class="map-tok-dot ctrl-on" title="Kontrolle auf Spielbereich für: ${c.esc(names)}"></i>`);
  } else if (perm.ctrlMode === 'default' && ownerName) {
    dots.push(`<i class="map-tok-dot ctrl-own" title="Kontrolle auf Spielbereich: ${c.esc(ownerName)} (Besitzer)"></i>`);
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
    <label class="map-note">👁️ Sichtbar (Abschnitte)
      <select class="inp" data-map="tok-vis-mode" data-tok-kind="${kind}" data-id="${c.esc(id)}">
        <option value="none" ${perm.visMode === 'none' ? 'selected' : ''}>Nur Spielleitung</option>
        <option value="all" ${perm.visMode === 'all' ? 'selected' : ''}>Alle Spieler</option>
        <option value="users" ${perm.visMode === 'users' ? 'selected' : ''}>Ausgewählte Spieler</option>
      </select>
    </label>
    ${visUserChecks}
    <label class="map-note">🎮 Kontrolle (Spielbereich)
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
  const sections = c.sections?.length ? c.sections : [{ id: 'sec_std', name: 'Standardordner', open: true, members: [] }];
  const secKey = `${c.kind}:${c.id}`;
  const curSec = memberOf({ sections }, secKey);
  const secOpts = sections.map((s) => `<option value="${esc(s.id)}" ${curSec === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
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
      </section>`
    : (c.href ? `<section class="map-tok-sec">
        <h3>Charakter</h3>
        <a class="btn" href="${esc(c.href)}">Charakterbogen öffnen</a>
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
        <label class="map-note">Abschnitt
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
        <button type="button" class="btn btn-reset" data-map="actor-del" data-id="${esc(c.id)}">${c.delArmed ? 'Wirklich löschen?' : 'NPC-Token löschen'}</button>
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
      <button type="button" class="btn map-marker-x" data-map="tok-opts-close" aria-label="Schließen">✕</button>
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

function lookup(c, key) {
  const [kind, id] = String(key).split(':');
  if (kind === 'char') {
    const ch = c.chars.find((x) => x.id === id);
    if (!ch) return null;
    const isEnemy = Boolean(c.isEnemy && c.isEnemy(ch.id));
    const mine = c.gm || c.own(ch.id);
    const canCtrl = c.gm || Boolean(c.canCtrlChar && c.canCtrlChar(ch.id));
    const perm = c.gm && c.getPerm ? c.getPerm('char', ch.id) : { visMode: 'all', visUsers: [], ctrlMode: 'default', ctrlUsers: [] };
    const ownerName = c.ownerOf ? c.ownerOf(ch.id) : '';
    const imgId = c.charImage(ch.id);
    const showHref = !isEnemy || c.gm;
    return {
      id: ch.id,
      tokKind: 'char',
      secKey: 'char:' + ch.id,
      name: ch.name || 'Charakter',
      img: imgId ? c.image(imgId) : c.portrait(ch.id),
      imgId,
      drag: 'token',
      href: showHref ? `?char=${encodeURIComponent(ch.id)}` : '',
      canControl: canCtrl,
      canOpts: Boolean(mine),
      isEnemy,
      dotsHtml: c.gm ? buildPermDots(c, perm, isEnemy ? '' : ownerName) : ''
    };
  }
  const a = (c.actors || []).find((x) => x.id === id);
  if (!a) return null;
  const canCtrl = c.gm || Boolean(a.canControl || (c.canCtrlActor && c.canCtrlActor(a.id)));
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
    dotsHtml: c.gm ? buildPermDots(c, perm, '') : ''
  };
}

function memberOf(c, key) {
  return (c.sections || []).find((s) => (s.members || []).includes(key))?.id || (c.sections?.[0]?.id || 'sec_std');
}

function imgIcon() {
  return `<svg class="map-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8.5" cy="10" r="1.6" fill="currentColor"/><path d="M4 16.5 9 12l3 2.5 3-2 5 4" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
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
      ? `<button type="button" class="map-fld-exp" data-map="gfld-toggle" data-id="${esc(f.id)}" aria-label="${f.open ? 'Zuklappen' : 'Aufklappen'}">${f.open ? '▾' : '▸'}</button>`
      : `<span class="map-fld-exp empty" aria-hidden="true"></span>`;
    const inner = editing
      ? `<input class="inp map-fld-inp" data-map="gfld-name" data-id="${esc(f.id)}" value="${esc(f.name)}" maxlength="40" aria-label="Ordnername"><button type="button" class="btn map-fld-act" data-map="gfld-save" data-id="${esc(f.id)}" aria-label="Speichern">${checkIcon()}</button>`
      : `<button type="button" class="map-fld-btn" data-map="gfld-select" data-id="${esc(f.id)}"><span class="map-fld-ico" aria-hidden="true">📁</span><span class="map-fld-label">${esc(f.name)}</span><span class="map-fld-cnt">${f.totalCount ?? 0}</span></button>
         <span class="map-fld-tools">
           <button type="button" class="map-fld-act" data-map="gfld-add-sub" data-id="${esc(f.id)}" title="Unterordner in „${esc(f.name)}“ erstellen" aria-label="Unterordner erstellen">+</button>
           <button type="button" class="map-fld-act" data-map="gfld-edit" data-id="${esc(f.id)}" title="Ordner umbenennen" aria-label="Ordner umbenennen">${penIcon()}</button>
           <button type="button" class="map-fld-act del ${armed ? 'armed' : ''}" data-map="gfld-del" data-id="${esc(f.id)}" title="${armed ? 'Klick bestätigen: Inhalte wandern eine Ebene höher!' : 'Ordner löschen (Bilder & Unterordner bleiben erhalten)'}" aria-label="Ordner löschen">${armed ? '✓' : '✕'}</button>
         </span>`;
    return `<div class="map-gal-fld ${selFolder === f.id ? 'on' : ''}" style="--depth:${f.depth || 0}" draggable="${editing ? 'false' : 'true'}" data-drag-kind="gal-folder" data-id="${esc(f.id)}" data-label="${esc(f.name)}" data-gal-folder-drop="${esc(f.id)}">${toggleBtn}${inner}</div>`;
  }).join('');
  const crumbsArr = Array.isArray(c.breadcrumbs) ? c.breadcrumbs : [];
  const crumbsHtml = crumbsArr.length > 1
    ? `<nav class="map-gal-crumbs" aria-label="Ordnerpfad">${crumbsArr.map((b, i, arr) => `<button type="button" class="map-deck-crumb ${i === arr.length - 1 ? 'cur' : ''}" data-map="gfld-select" data-id="${esc(b.id)}">${esc(b.label)}</button>`).join('<span class="map-deck-sep" aria-hidden="true">›</span>')}</nav>`
    : '';
  const items = (c.items || []).map((g) => {
    const fTag = selFolder === '__all__' && g.folderId && folderPathById.has(g.folderId)
      ? `<small class="map-gal-ftag">📁 ${esc(folderPathById.get(g.folderId))}</small>`
      : '';
    return `<div class="map-row map-gal-row" draggable="true" data-drag-kind="gallery" data-id="${esc(g.id)}" data-label="${esc(g.name || 'Bild')}">
      ${c.image(g.id) ? `<img class="map-avatar" draggable="false" src="${esc(c.image(g.id))}" alt="">` : `<span class="map-avatar"></span>`}
      <span class="map-gal-info"><span class="map-name">${esc(g.name || 'Bild')}</span>${fTag}</span>
      <button type="button" class="btn map-tok-gear ${c.activeGalId === g.id ? 'on' : ''}" data-map="gal-opts" data-id="${esc(g.id)}" title="Bildoptionen & Originalgröße" aria-label="Bildoptionen">⚙</button>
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
        <button type="button" class="btn btn-pri" data-map="gallery-add">+ Bild laden</button>
        <button type="button" class="btn" data-map="gfld-add" title="${esc(addFolderTitle)}">+ Ordner</button>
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
        <button type="button" class="map-fld-btn" data-map="gfld-select" data-id="__all__"><span class="map-fld-ico" aria-hidden="true">🖼️</span><span class="map-fld-label">Alle Bilder</span><span class="map-fld-cnt">${c.totalCount || 0}</span></button>
      </div>
      <div class="map-gal-fld ${selFolder === '' ? 'on' : ''}" style="--depth:0" data-gal-folder-drop="">
        <span class="map-fld-exp empty" aria-hidden="true"></span>
        <button type="button" class="map-fld-btn" data-map="gfld-select" data-id=""><span class="map-fld-ico" aria-hidden="true">🏠</span><span class="map-fld-label">Hauptebene</span><span class="map-fld-cnt">${c.rootCount || 0}</span></button>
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
    : (Array.isArray(c.folders) ? c.folders.map((f) => ({ id: f.id, label: `📁 ${f.name}` })) : []);
  const folderOpts = `<option value="" ${curFid === '' ? 'selected' : ''}>Hauptebene (Kein Ordner)</option>`
    + optionsList.map((f) => `<option value="${esc(f.id)}" ${curFid === f.id ? 'selected' : ''}>${esc(f.label)}</option>`).join('');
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
        <button type="button" class="btn map-marker-x" data-map="gal-close" aria-label="Schließen">✕</button>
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
        <button type="button" class="btn btn-pri" data-map="gal-download" data-id="${esc(g.id)}">⬇ Herunterladen${c.formatLabel ? ` (${esc(c.formatLabel)})` : ''}</button>
        <button type="button" class="btn btn-reset" data-map="gal-del" data-id="${esc(g.id)}">🗑 Löschen</button>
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
        <button type="button" data-map="z-step" data-dir="1" data-id="${c.esc(o.id)}" data-layer="${o.layer}" aria-label="Nach vorne" title="Nach vorne">↑</button>
        <button type="button" data-map="z-step" data-dir="-1" data-id="${c.esc(o.id)}" data-layer="${o.layer}" aria-label="Nach hinten" title="Nach hinten">↓</button>
        <button type="button" data-map="select-obj" data-id="${c.esc(o.id)}" data-layer="${o.layer}"><span>${c.esc(o.label)}</span></button>
        <span class="map-note">${layerLabel[o.layer] || o.layer}</span>
        <button type="button" class="btn" data-map="del" data-id="${c.esc(o.id)}" data-layer="${o.layer}" aria-label="Löschen">✕</button>
      </div>`).join('')
    : '';
  const face = c.thumb ? `<img src="${c.esc(c.thumb)}" alt="">` : mapIcon();
  const curFid = String(c.currentFolderId || '');
  const folderOpts = `<option value="" ${curFid === '' ? 'selected' : ''}>Hauptebene (Kein Ordner)</option>`
    + (c.folderOptions || []).map((f) => `<option value="${c.esc(f.id)}" ${curFid === f.id ? 'selected' : ''}>${c.esc(f.label)}</option>`).join('');
  const fowMode = s.fowMode === 'static' ? 'static' : (s.fowMode === 'dynamic' ? 'dynamic' : 'off');
  const fowDimPct = Math.max(10, Math.min(95, Math.round((Number(s.fowDimOpacity) || 0.62) * 100)));
  const fowSec = `<section class="map-gear-sec">
      <h3 class="map-gear-sec-title">☁️ Fog of War</h3>
      <label class="map-gear-field">
        <span class="map-note">Modus</span>
        <select id="mapFowMode" class="inp" data-map="fow-mode-sel">
          <option value="off" ${fowMode === 'off' ? 'selected' : ''}>Aus</option>
          <option value="static" ${fowMode === 'static' ? 'selected' : ''}>Statisches Fog of War</option>
          <option value="dynamic" ${fowMode === 'dynamic' ? 'selected' : ''}>Dynamisches Fog of War (Sicht &amp; Wände)</option>
        </select>
      </label>
      ${fowMode === 'dynamic' ? `<label class="map-note map-ruler-thick">Ausgrauen (erkundeter Bereich) <strong id="mapFowDimSetVal">${fowDimPct}%</strong><input type="range" min="10" max="95" step="5" data-map="fow-dim" value="${fowDimPct}" aria-label="Stärke des Ausgrauens für erkundete Bereiche"></label>` : ''}
      ${fowMode !== 'off' ? `<div class="map-fow-btn-row"><button type="button" class="btn" data-map="fow-cover-all">⬛ Alles verdecken</button><button type="button" class="btn" data-map="fow-reveal-all">☀️ Alles aufdecken</button></div>` : ''}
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
        <button type="button" class="btn map-gear-grid-btn ${s.gridOn ? 'on' : ''}" data-map="grid">${s.gridOn ? '✓ Raster an' : 'Raster aus'}</button>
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
        <span class="map-obj-chev" aria-hidden="true">${c.objOpen ? '▾' : '▸'}</span>
        <span class="map-obj-lbl">Objekte</span>
        <span class="map-fld-cnt">${objList.length}</span>
      </button>
      ${c.objOpen ? `<div class="map-list map-gear-obj-list">${objs || '<p class="map-note">Nichts auf der Karte.</p>'}</div>` : ''}
    </section>
    <div class="map-gear-actions">
      <button type="button" class="btn" data-map="dup-map">📋 Karte duplizieren</button>
      <button type="button" class="btn btn-reset" data-map="del-map">Karte löschen</button>
    </div>`;
}

export function optMarkup(c) {
  const tool = c.optTool || c.tool;
  if (!tool || tool === 'select' || tool === 'nav' || tool === 'image' || tool === 'erase') {
    if (tool === 'erase') return optShell(`<p class="map-note">Radierer</p><div class="map-widths">${widths(c)}</div>`);
    return '';
  }
  const colors = colorRow(c);
  const fillColors = colorRow(c, {
    value: c.fill || '',
    swatchAct: 'fill-color',
    pickAct: 'fill',
    hexAct: 'fill-hex',
    fallbackPick: '#38bdf8'
  });
  const opHtml = opacityRow(c);
  const editTag = c.editing ? ' bearbeiten' : '';
  const editAttr = c.editing && c.editIds ? ` data-edit-ids="${c.esc(c.editIds)}"` : '';
  const drawModesHtml = !c.editing
    ? `<div class="map-draw-modes" role="group" aria-label="Zeichenwerkzeug">
        <button type="button" class="btn ${c.tool === 'paint' ? 'on' : ''}" data-map="draw-mode" data-mode="paint">Malen</button>
        <button type="button" class="btn ${c.tool === 'shape' && c.shapeKind === 'rect' ? 'on' : ''}" data-map="draw-mode" data-mode="rect">Quadrat</button>
        <button type="button" class="btn ${c.tool === 'shape' && c.shapeKind === 'circle' ? 'on' : ''}" data-map="draw-mode" data-mode="circle">Kreis</button>
        <button type="button" class="btn ${c.tool === 'shape' && c.shapeKind === 'polygon' ? 'on' : ''}" data-map="draw-mode" data-mode="polygon">Polygon</button>
      </div>`
    : '';
  if (tool === 'measure') {
    const modes = [['line', 'Linie'], ['angle', 'Winkel'], ['radius', 'Kreis']].map(([id, label]) => `<button type="button" class="btn ${c.measureMode === id ? 'on' : ''}" data-map="measure-mode" data-mode="${id}">${label}</button>`).join('');
    const angles = [30, 45, 60, 90].map((n) => `<button type="button" class="btn ${c.measureAngle === n ? 'on' : ''}" data-map="measure-angle" data-angle="${n}">${n}°</button>`).join('');
    const mw = Number.isFinite(Number(c.measureWidth)) ? Number(c.measureWidth) : 4;
    const mt = Number.isFinite(Number(c.measureTransparency)) ? Math.max(0, Math.min(90, Math.round(Number(c.measureTransparency)))) : 45;
    return optShell(`<p class="map-note">Lineal</p>${colors}<div class="map-widths">${modes}</div>${c.measureMode === 'angle' ? `<div class="map-widths">${angles}</div><label class="map-note">Eigener Winkel <input id="mapAngle" class="inp" inputmode="decimal" value="${c.measureAngle}" maxlength="3">°</label>` : ''}<label class="map-note map-ruler-thick">Strich- &amp; Pfeildicke <strong id="mapMeasureWVal">${String(mw).replace('.', ',')}</strong><input type="range" min="1" max="12" step="0.5" data-map="measure-width" value="${mw}" aria-label="Strich- und Pfeildicke des Lineals"></label><label class="map-note map-ruler-thick">Transparenz <strong id="mapMeasureTranspVal">${mt}%</strong><input type="range" min="0" max="90" step="5" data-map="measure-transparency" value="${mt}" aria-label="Transparenz des Lineals"></label><p class="map-note">Linksklick ziehen misst live für alle · Rechtsklick beim Ziehen setzt eine Achse (Wegpunkt) · Shift beim Loslassen hält das Lineal.</p>`, editAttr);
  }
  if (tool === 'shape') {
    const kindBtns = c.editing
      ? (c.shapeKind === 'polygon'
        ? ''
        : `<div class="map-widths"><button type="button" class="btn ${c.shapeKind === 'rect' ? 'on' : ''}" data-map="shape-kind" data-kind="rect">Quadrat</button><button type="button" class="btn ${c.shapeKind === 'circle' ? 'on' : ''}" data-map="shape-kind" data-kind="circle">Kreis</button></div>`)
      : drawModesHtml;
    const shapeHint = !c.editing
      ? (c.shapeKind === 'polygon'
        ? '<p class="map-note">Linksklick setzt Punkte · Shift = Raster · Shift+Alt (oder Raster aus) = frei gerade · Startpunkt schließt · Enter/Esc beendet.</p>'
        : '<p class="map-note">Ziehen passt Breite &amp; Höhe dynamisch an · Shift = perfektes Quadrat / perfekter Kreis.</p>')
      : '';
    return optShell(`<p class="map-note">${c.editing ? (c.shapeKind === 'polygon' ? '✏️ Polygon bearbeiten' : '✏️ Form bearbeiten') : 'Formen &amp; Malen'}</p>
      ${kindBtns}${shapeHint}
      <p class="map-note">Rand</p>${colors}
      <label class="map-check"><input type="checkbox" data-map="stroke-clear" ${c.strokeClear ? 'checked' : ''}>Rand transparent</label>
      <p class="map-note">Füllung</p>${fillColors}
      <label class="map-check"><input type="checkbox" data-map="fill-clear" ${c.fill ? '' : 'checked'}>Füllung transparent</label>
      ${opHtml}
      <p class="map-note">Strichdicke</p><div class="map-widths">${widths(c)}</div>`, editAttr);
  }
  if (tool === 'text') {
    return optShell(`<p class="map-note">${c.editing ? '✏️ Text bearbeiten' : 'Text'}</p>${colors}
      ${opHtml}
      <label class="map-note">Größe <input id="mapFont" class="inp" inputmode="numeric" value="${c.font}"></label>
      <label class="map-check"><input type="checkbox" data-map="font-flag" data-flag="bold" ${c.bold ? 'checked' : ''}>Fett</label>
      <label class="map-check"><input type="checkbox" data-map="font-flag" data-flag="italic" ${c.italic ? 'checked' : ''}>Kursiv</label>
      <label class="map-check"><input type="checkbox" data-map="font-flag" data-flag="underline" ${c.underline ? 'checked' : ''}>Unterstrichen</label>`, editAttr);
  }
  if (tool === 'fow') {
    if (!c.canControl) return '';
    const fMode = c.fowMode === 'static' ? 'static' : (c.fowMode === 'dynamic' ? 'dynamic' : 'off');
    const fAct = c.fowAction === 'hide' ? 'hide' : 'reveal';
    const fShape = ['rect', 'circle', 'polygon', 'wall'].includes(c.fowShape) ? c.fowShape : 'rect';
    const gmPct = Math.max(10, Math.min(100, Math.round((Number(c.fowGmAlpha) || 0.55) * 100)));
    const dimPct = Math.max(10, Math.min(95, Math.round((Number(c.fowDimOpacity) || 0.62) * 100)));
    const modeBtns = `<div class="map-fow-mode-row" role="group" aria-label="Fog of War Modus">
      <button type="button" class="btn ${fMode === 'off' ? 'on' : ''}" aria-pressed="${fMode === 'off' ? 'true' : 'false'}" data-map="fow-mode" data-mode="off">Aus</button>
      <button type="button" class="btn ${fMode === 'static' ? 'on' : ''}" aria-pressed="${fMode === 'static' ? 'true' : 'false'}" data-map="fow-mode" data-mode="static">Statisch</button>
      <button type="button" class="btn ${fMode === 'dynamic' ? 'on' : ''}" aria-pressed="${fMode === 'dynamic' ? 'true' : 'false'}" data-map="fow-mode" data-mode="dynamic">Dynamisch</button>
    </div>`;
    if (fMode === 'off') {
      return optShell(`<p class="map-note">☁️ Fog of War (Spielleitung)</p>${modeBtns}<p class="map-note">Wähle „Statisch“ (manuell aufdecken/verdecken) oder „Dynamisch“ (Token-Sicht, Ausgrauen &amp; Wände).</p>`, editAttr);
    }
    const shapeBtns = `<div class="${fMode === 'dynamic' ? 'map-draw-modes' : 'map-fow-mode-row'}" role="group" aria-label="Fog of War Werkzeug">
      <button type="button" class="btn ${fShape === 'rect' ? 'on' : ''}" aria-pressed="${fShape === 'rect' ? 'true' : 'false'}" data-map="fow-shape" data-kind="rect">Quadrat</button>
      <button type="button" class="btn ${fShape === 'circle' ? 'on' : ''}" aria-pressed="${fShape === 'circle' ? 'true' : 'false'}" data-map="fow-shape" data-kind="circle">Kreis</button>
      <button type="button" class="btn ${fShape === 'polygon' ? 'on' : ''}" aria-pressed="${fShape === 'polygon' ? 'true' : 'false'}" data-map="fow-shape" data-kind="polygon">Polygon</button>
      ${fMode === 'dynamic' ? `<button type="button" class="btn ${fShape === 'wall' ? 'on' : ''}" aria-pressed="${fShape === 'wall' ? 'true' : 'false'}" data-map="fow-shape" data-kind="wall">🧱 Wand</button>` : ''}
    </div>`;
    const actionBtns = fShape !== 'wall'
      ? `<div class="map-fow-btn-row" role="group" aria-label="Aufdecken oder Verdecken">
          <button type="button" class="btn ${fAct === 'reveal' ? 'on' : ''}" aria-pressed="${fAct === 'reveal' ? 'true' : 'false'}" data-map="fow-action" data-val="reveal">☀️ Aufdecken</button>
          <button type="button" class="btn ${fAct === 'hide' ? 'on' : ''}" aria-pressed="${fAct === 'hide' ? 'true' : 'false'}" data-map="fow-action" data-val="hide">⬛ Verdecken</button>
        </div>`
      : '';
    const hint = fShape === 'wall'
      ? '<p class="map-note">Linksklick setzt Wandpunkte · Shift = Raster · Startpunkt schließt · Enter/Esc beendet. Du kannst auch direkt auf die Ebene „Wände“ wechseln und dort mit Polygon, Form oder Malen farbige Wände zeichnen.</p>'
      : (fShape === 'polygon'
        ? '<p class="map-note">Linksklick setzt Punkte · Startpunkt (oder Enter) schließt das Polygon und wendet die Fläche an · Esc bricht ab.</p>'
        : '<p class="map-note">Ziehen wendet die Fläche an (Shift = Quadrat/Kreis).</p>');
    const wallClear = fMode === 'dynamic' && Number(c.wallCount || 0) > 0
      ? `<button type="button" class="btn btn-reset" data-map="fow-clear-walls">${c.wallClearArm ? `Wirklich alle ${c.wallCount} Wände löschen?` : `🧱 Alle Wände löschen (${c.wallCount})`}</button>`
      : '';
    return optShell(`<p class="map-note">☁️ Fog of War (${fMode === 'dynamic' ? 'Dynamisch' : 'Statisch'})</p>
      ${modeBtns}
      <div class="map-fow-btn-row">
        <button type="button" class="btn" data-map="fow-cover-all">⬛ Alles verdecken</button>
        <button type="button" class="btn" data-map="fow-reveal-all">☀️ Alles aufdecken</button>
      </div>
      ${actionBtns}
      ${shapeBtns}
      ${hint}
      <label class="map-note map-ruler-thick">SL-Deckkraft (Unentdecktes) <strong id="mapFowGmVal">${gmPct}%</strong><input type="range" min="10" max="100" step="5" data-map="fow-gm-alpha" value="${gmPct}" aria-label="Deckkraft des unentdeckten Fog of War für die Spielleitung"></label>
      ${fMode === 'dynamic' ? `<label class="map-note map-ruler-thick">Ausgrauen (erkundet) <strong id="mapFowDimVal">${dimPct}%</strong><input type="range" min="10" max="95" step="5" data-map="fow-dim" value="${dimPct}" aria-label="Stärke des Ausgrauens für erkundete Bereiche"></label>` : ''}
      ${wallClear}`, editAttr);
  }
  if (tool === 'paint' || tool === 'stroke') {
    return optShell(`<p class="map-note">${c.editing ? '✏️ Pinselstrich bearbeiten' : 'Formen &amp; Malen'}</p>${drawModesHtml}${colors}${opHtml}<p class="map-note">Strichdicke</p><div class="map-widths">${widths(c)}</div>${c.editing ? '' : '<p class="map-note">Shift = gerade am Raster · Shift+Alt (oder Raster aus) = frei gerade.</p>'}`, editAttr);
  }
  return '';
}

function optShell(inner, extraAttr = '') {
  return `<div class="map-opt" id="mapOpt"${extraAttr}><button type="button" class="map-opt-x" data-map="opt-toggle" aria-label="Einklappen">‹</button>${inner}</div>`;
}

function opacityRow(c) {
  const pct = Math.max(5, Math.min(100, Math.round((Number.isFinite(Number(c.opacity)) ? Number(c.opacity) : 1) * 100)));
  return `<label class="map-note">Deckkraft <strong id="mapOpacityVal">${pct}%</strong><input type="range" min="5" max="100" step="5" data-map="opacity" value="${pct}" aria-label="Deckkraft / Transparenz"></label>`;
}

function widths(c) {
  return c.widths.map((w) => `<button type="button" class="btn ${c.width === w ? 'on' : ''}" data-map="width" data-width="${w}">${w}</button>`).join('');
}

function colorRow(c, opts = {}) {
  const val = String(opts.value !== undefined ? opts.value : (c.color || ''));
  const valLow = val.toLowerCase();
  const swatchAct = opts.swatchAct || 'color';
  const pickAct = opts.pickAct || 'color-pick';
  const hexAct = opts.hexAct || 'color-hex';
  const fbPick = opts.fallbackPick || '#000000';
  const custom = Array.isArray(c.custom) ? c.custom : [];
  const hexValid = /^#[0-9a-fA-F]{6}$/.test(val);
  const swatches = c.colors.map((col) => `<button type="button" class="map-swatch ${valLow && col.toLowerCase() === valLow ? 'on' : ''}" style="background:${col}" data-map="${swatchAct}" data-color="${col}" aria-label="Farbe ${col}"></button>${custom.includes(col) ? `<button type="button" class="btn" data-map="color-del" data-color="${col}" aria-label="Farbe entfernen">×</button>` : ''}`).join('');
  return `<div class="map-swatches">${swatches}</div>
    <label class="map-note">Farbe <input type="color" data-map="${pickAct}" value="${hexValid ? val : fbPick}"></label>
    <label class="map-note">Hex <input class="inp" data-map="${hexAct}" value="${hexValid ? val : ''}" maxlength="7" placeholder="${fbPick}"></label>`;
}

function faceHtml(c, item, cls) {
  if (item.img) return `<img class="${cls}" draggable="false" src="${c.esc(item.img)}" alt="">`;
  return `<span class="${cls}" draggable="false">${c.esc(item.letter || '?')}</span>`;
}
export function deckMarkup(c) {
  if (!c.gm) return '';
  const arm = c.arm || '';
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
      ? `<button type="button" class="map-fld-exp" data-map="mfld-toggle" data-id="${c.esc(f.id)}" aria-label="${f.open ? 'Zuklappen' : 'Aufklappen'}">${f.open ? '▾' : '▸'}</button>`
      : `<span class="map-fld-exp empty" aria-hidden="true"></span>`;
    const main = isEditing
      ? `<input class="inp map-fld-inp" data-map="mfld-name" data-id="${c.esc(f.id)}" value="${c.esc(f.name)}" maxlength="40" aria-label="Ordnername"><button type="button" class="btn map-fld-act" data-map="mfld-save" data-id="${c.esc(f.id)}" aria-label="Speichern">${checkIcon()}</button>`
      : `<button type="button" class="map-fld-btn" data-map="mfld-select" data-id="${c.esc(f.id)}"><span class="map-fld-ico" aria-hidden="true">📁</span><span class="map-fld-label">${c.esc(f.name)}</span><span class="map-fld-cnt">${f.totalCount}</span></button>
         <span class="map-fld-tools">
           <button type="button" class="map-fld-act" data-map="mfld-edit" data-id="${c.esc(f.id)}" title="Ordner umbenennen" aria-label="Ordner umbenennen">${penIcon()}</button>
           <button type="button" class="map-fld-act del ${isArmedDel ? 'armed' : ''}" data-map="mfld-del" data-id="${c.esc(f.id)}" title="${isArmedDel ? 'Klick bestätigen: Karten bleiben erhalten!' : 'Ordner löschen (Karten wandern eine Ebene höher)'}" aria-label="Ordner löschen">${isArmedDel ? '✓' : '✕'}</button>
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
    const fldTag = selectedFolder === '__all__' && m.folderId && folderNameById.has(m.folderId)
      ? `<small class="map-deck-card-fld">📁 ${c.esc(folderNameById.get(m.folderId))}</small>`
      : '';
    return `<article class="map-deck-card ${m.id === c.mapId ? 'on' : ''} ${m.id === c.activeMapId ? 'live' : ''} ${arm ? 'arm-target' : ''}" draggable="true" data-drag-kind="map-card" data-id="${c.esc(m.id)}" data-label="${c.esc(m.name || 'Karte')}">
      <button type="button" class="map-deck-face" data-map="deck-open" data-id="${c.esc(m.id)}" aria-label="${c.esc(m.name || 'Karte')} öffnen">${face}${active}<span class="map-deck-badges">${all}${badges}${more}</span></button>
      <button type="button" class="map-deck-gear ${c.gearId === m.id ? 'on' : ''}" data-map="deck-gear" data-id="${c.esc(m.id)}" aria-label="Einstellungen ${c.esc(m.name || 'Karte')}">⚙</button>
      <strong>${c.esc(m.name || 'Karte')}</strong>${fldTag}
    </article>`;
  }).join('');

  const crumbs = (c.breadcrumbs || []).map((b, i, arr) => `<button type="button" class="map-deck-crumb ${i === arr.length - 1 ? 'cur' : ''}" data-map="mfld-select" data-id="${c.esc(b.id)}">${c.esc(b.label)}</button>`).join('<span class="map-deck-sep" aria-hidden="true">›</span>');
  const hasFolders = (c.allFolders || []).length > 0;
  const playerCnt = (c.players || []).length;
  return `<div class="map-deck-body">
    <div class="map-deck-head">
      <div class="map-deck-head-left">
        <strong>Kartenverwaltung</strong>
        ${arm ? `<span class="map-deck-arm-banner">${c.esc(hint)}</span>` : ''}
      </div>
      <div class="map-deck-head-acts">
        <button type="button" class="btn map-deck-players-toggle ${playersOpen || arm ? 'on' : ''}" data-map="deck-players-toggle" aria-expanded="${playersOpen || arm ? 'true' : 'false'}" title="Spieler-Zuweisung ein- oder ausklappen">👥 Spieler${playerCnt ? ` (${playerCnt})` : ''} ${playersOpen || arm ? '▴' : '▾'}</button>
        <button type="button" class="btn map-deck-close" data-map="deck-toggle" aria-label="Kartenverwaltung schließen">✕</button>
      </div>
    </div>
    <div class="map-deck-split">
      <aside class="map-deck-folders" aria-label="Kartenordner">
        <div class="map-deck-folders-head">
          <span>Ordner</span>
          <button type="button" class="btn map-fld-add" data-map="mfld-add" title="Neuen Ordner erstellen">+ Ordner</button>
        </div>
        <div class="map-deck-tree">
          <div class="map-fld-row root ${selectedFolder === '' ? 'on' : ''}" style="--depth:0" data-folder-drop="">
            <span class="map-fld-exp empty" aria-hidden="true"></span>
            <button type="button" class="map-fld-btn" data-map="mfld-select" data-id=""><span class="map-fld-ico" aria-hidden="true">🏠</span><span class="map-fld-label">Hauptebene</span><span class="map-fld-cnt">${c.rootCount ?? 0}</span></button>
          </div>
          ${hasFolders ? `<div class="map-fld-row all ${selectedFolder === '__all__' ? 'on' : ''}" style="--depth:0">
            <span class="map-fld-exp empty" aria-hidden="true"></span>
            <button type="button" class="map-fld-btn" data-map="mfld-select" data-id="__all__"><span class="map-fld-ico" aria-hidden="true">🗺️</span><span class="map-fld-label">Alle Karten</span><span class="map-fld-cnt">${c.totalCount ?? 0}</span></button>
          </div>` : ''}
          ${folderRows}
          ${!hasFolders ? '<p class="map-note map-fld-empty">Noch keine Ordner. Erstelle Ordner und ziehe Karten hinein.</p>' : ''}
        </div>
      </aside>
      <div class="map-deck-pane">
        <div class="map-deck-pane-head">
          <div class="map-deck-pane-left">
            <nav class="map-deck-crumbs" aria-label="Ordnerpfad">${crumbs}</nav>
            <span class="map-note map-deck-cnt">${(c.maps || []).length} ${(c.maps || []).length === 1 ? 'Karte' : 'Karten'}</span>
          </div>
          <label class="map-deck-scale" title="Thumbnail-Größe anpassen (wie im Datei-Explorer)">
            <span class="map-deck-scale-ico sm" aria-hidden="true">▫</span>
            <input type="range" min="100" max="260" step="10" data-map="deck-thumb-size" value="${thumbSize}" aria-label="Thumbnail-Größe">
            <span class="map-deck-scale-ico lg" aria-hidden="true">▣</span>
          </label>
        </div>
        <div class="map-deck-grid ${compactCards ? 'compact-cards' : ''}" style="--deck-card-w:${thumbSize}px">${cards}<button type="button" class="map-deck-card add" data-map="deck-create" aria-label="Neue Karte"><span>+</span><strong>Karte</strong></button></div>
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

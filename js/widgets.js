import { $, uid, esc, toInt } from './utils.js';
import { S, UI, CLOUD, openCtxMenu, closeCtxMenu, toast, save, isMobileLayout, setPwMode, getPwMainArts } from './state.js';
import { hooks } from './ui-hooks.js';
import { icon } from './icons.js';

export function isLayoutEditMode() {
  return Boolean(UI.layoutEditMode && !CLOUD.viewingRemote);
}
export function setLayoutEditMode(next) {
  const val = Boolean(next) && !CLOUD.viewingRemote;
  if (Boolean(UI.layoutEditMode) === val) return val;
  UI.layoutEditMode = val;
  UI.confirmResetTabLayout = '';
  try { closeCtxMenu({ silent: true }); } catch (_) {}
  hooks.renderHeader?.();
  hooks.renderMain?.();
  return val;
}
export function toggleLayoutEditMode() {
  return setLayoutEditMode(!isLayoutEditMode());
}

export const WG_COLS = 24;
export const WG_GRID_LEVELS = [
  { level: 1, label: 'Sehr grob (6 Spalten / 80 px)', short: '6×', visCols: 6, colStep: 4, rowPx: 80 },
  { level: 2, label: 'Grob (8 Spalten / 60 px)', short: '8×', visCols: 8, colStep: 3, rowPx: 60 },
  { level: 3, label: 'Standard (12 Spalten / 40 px)', short: '12×', visCols: 12, colStep: 2, rowPx: 40 },
  { level: 4, label: 'Fein (24 Spalten / 24 px)', short: '24×', visCols: 24, colStep: 1, rowPx: 24 },
  { level: 5, label: 'Sehr fein (24 Spalten / 14 px)', short: '24×+', visCols: 24, colStep: 1, rowPx: 14 }
];
export const WG_DEFAULT_GRID_LEVEL = 3;
export const WG_SNAP_SPANS = Array.from({ length: 21 }, (_, i) => i + 4); // 4..24 in 1-Spalten-Schritten
export const WG_SIZE_PRESETS = [
  { span: 6, label: '¼ Breite (6/24)', short: '¼' },
  { span: 8, label: '⅓ Breite (8/24)', short: '⅓' },
  { span: 12, label: '½ Breite (12/24)', short: '½' },
  { span: 16, label: '⅔ Breite (16/24)', short: '⅔' },
  { span: 18, label: '¾ Breite (18/24)', short: '¾' },
  { span: 24, label: 'Volle Breite (24/24)', short: 'Voll' }
];

export function getGridConfig(sheet = S) {
  const lay = sheet?.sheetLayout;
  const lvl = Math.max(1, Math.min(WG_GRID_LEVELS.length, toInt(lay?.gridLevel, WG_DEFAULT_GRID_LEVEL)));
  const def = WG_GRID_LEVELS[lvl - 1] || WG_GRID_LEVELS[WG_DEFAULT_GRID_LEVEL - 1];
  return { ...def, showGrid: Boolean(lay?.showGrid) };
}

let _gridPeekTimer = 0;
function rescaleTrackRows(lay, oldPx, newPx) {
  if (!lay || !oldPx || !newPx || oldPx === newPx) return;
  const factor = oldPx / newPx;
  Object.values(lay.tabs || {}).forEach((tab) => {
    if (!tab || !Array.isArray(tab.items)) return;
    tab.items.forEach((it) => {
      if (!it || !(toInt(it.rowSpan, 0) > 0)) return;
      const start = Math.max(1, toInt(it.rowStart, 1));
      it.rowStart = clampWidgetRowStart(Math.round((start - 1) * factor) + 1);
      it.rowSpan = clampWidgetRowSpan(Math.max(1, Math.round(toInt(it.rowSpan, 1) * factor)));
    });
  });
}
export function setGridLevel(level, { saveNow = true, peek = true } = {}) {
  const lay = ensureSheetLayout(S);
  const prevPx = getGridConfig(S).rowPx || 40;
  const lvl = Math.max(1, Math.min(WG_GRID_LEVELS.length, toInt(level, WG_DEFAULT_GRID_LEVEL)));
  lay.gridLevel = lvl;
  const cfg = getGridConfig(S);
  if (prevPx !== cfg.rowPx) rescaleTrackRows(lay, prevPx, cfg.rowPx);
  if (saveNow) save();
  if (prevPx !== cfg.rowPx) {
    hooks.renderMain?.();
  }
  document.querySelectorAll('.wg-grid').forEach(g => {
    g.style.setProperty('--wg-vis-cols', String(cfg.visCols));
    g.style.setProperty('--wg-row-px', `${cfg.rowPx}px`);
    if (peek) g.classList.add('wg-grid-peek');
  });
  document.querySelectorAll('[data-wg-grid-lbl]').forEach(el => {
    el.textContent = cfg.short;
    el.dataset.tip = `Raster-Feinheit: ${cfg.label}`;
  });
  if (peek) {
    clearTimeout(_gridPeekTimer);
    _gridPeekTimer = setTimeout(() => {
      document.querySelectorAll('.wg-grid.wg-grid-peek').forEach(g => g.classList.remove('wg-grid-peek'));
    }, 1500);
  }
}

export function toggleGridVisible() {
  const lay = ensureSheetLayout(S);
  lay.showGrid = !lay.showGrid;
  save();
  hooks.renderMain?.();
  toast(lay.showGrid ? '⊞ Widget-Raster dauerhaft eingeblendet' : '⊞ Widget-Raster nur beim Ziehen sichtbar');
}

export function handleWgGridSliderInput(target) {
  if (!target || !target.dataset || !target.dataset.wgGridSlider) return false;
  setGridLevel(target.value, { saveNow: true, peek: true });
  return true;
}

export const TAB1_WIDGET_DEFS = [
  {
    id: 'attrs',
    icon: '⚡',
    title: 'Attribute',
    tooltip: 'Die 8 Grundattribute (ST, KO, PR, GW, WA, IN, AU, WK) inkl. Direktwurf, Charaktergröße und Regenerationsrate.',
    defaultSpan: 24,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'sec',
    icon: '❤️',
    title: 'Sekundärwerte & Ressourcen',
    tooltip: 'LP, Initiative, mLP, AP, mAP sowie benutzerdefinierte Ressourcen mit aktuellem und maximalem Wert.',
    defaultSpan: 24,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'status',
    icon: '✨',
    title: 'Statuseffekte',
    tooltip: 'Evergreen-Statuseffekte (wirken auf Tests & Skalierungen) sowie optional importierte Effekte (Unruhe, Nass, Schock, Gepflegt, Getröstet, Wehrlos, Flink & eigene Statuseffekte).',
    defaultSpan: 16,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'prep',
    icon: '🎯',
    title: 'Vorbereiten',
    tooltip: 'Optionales Widget zum Vormerken von Vorbereitungen (+1V Hauptattribut/Basisaktion, +2V Fertigkeit/erlernte Aktion — gilt für Tests & Skalierungen).',
    defaultSpan: 8,
    minSpan: 4,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'res',
    icon: '🔒',
    title: 'Reservierungen',
    tooltip: 'Optionales Widget für dauerhaft durch Kräfte oder Augmente gebundene Ressourcen (LP, mLP, AP, mAP …).',
    defaultSpan: 12,
    minSpan: 4,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'insp',
    icon: '🌟',
    title: 'Inspiration',
    tooltip: 'Optionales Widget für Inspirations-Stapel (+1 Vorteil für den nächsten Wurf durch Verbrauch eines Stapels).',
    defaultSpan: 12,
    minSpan: 4,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'thresholds',
    icon: '🩹',
    title: 'Verwundungs- & Traumaschwellen',
    tooltip: 'Physische Verwundungs- und mentale Traumaschwellen (leicht / mittel / schwer) inkl. mentalem Rüstungsschutz.',
    defaultSpan: 24,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'move',
    icon: '🏃',
    title: 'Bewegungen (Bew & BSt)',
    tooltip: 'Optionales Widget für Bewegungsstufe (BSt) und Bewegungsarten (Meter pro Aktion, halb, doppelt).',
    defaultSpan: 24,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'hz',
    icon: '🎯',
    title: 'Trefferzonen',
    tooltip: 'Optionales Widget mit W100-Trefferzonentabelle, Detailzonen, Rüstungsnotizen und Direkt-W100-Wurf.',
    defaultSpan: 14,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'quick',
    icon: '📝',
    title: 'Schnellzugriff (Notizen)',
    tooltip: 'Optionales Notiz-Widget für schnelles Nachschlagen zu Proben/Bestehen, Schaden und Rüstung/Widerständen.',
    defaultSpan: 10,
    minSpan: 4,
    optional: true,
    defaultVisible: true
  }
];

export const TAB4_WIDGET_DEFS = [
  {
    id: 'eq_weapons',
    icon: '⚔️',
    title: 'Waffen',
    tooltip: 'Nah- und Fernkampfwaffen mit Trefferwurf, Schadenswerten, Eigenschaften, Magazinen und Statuseffekten.',
    defaultSpan: 24,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'eq_ammos',
    icon: '🎯',
    title: 'Munition',
    tooltip: 'Optionales Widget zur Verwaltung von Munitionsvorräten, Munitionsschaden und Munitions-Tags.',
    defaultSpan: 24,
    minSpan: 6,
    optional: true,
    defaultVisible: false
  },
  {
    id: 'eq_armors',
    icon: '🛡️',
    title: 'Rüstungen & Schilde',
    tooltip: 'Körperrüstungen (gRP, mRP, Schnitt/Durchstoß/Einschlag, Zonen) und Schilde inkl. Block- & Angriffsaktionen.',
    defaultSpan: 24,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'eq_inventory',
    icon: '🎒',
    title: 'Inventar',
    tooltip: 'Tabellarische Übersicht über Beutel, Gegenstände, Verbrauchsgüter/Tränke und allgemeine Ausrüstungsnotizen.',
    defaultSpan: 24,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'eq_bio',
    icon: '📖',
    title: 'Bio & Beschreibung',
    tooltip: 'Aussehen, Persönlichkeit, Volksmerkmale, Geschichte, allgemeine Notizen und Charakter-Bildergalerie.',
    defaultSpan: 24,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  }
];

export function clampWidgetSpan(span, minSpan = 4) {
  const n = toInt(span, WG_COLS);
  const lo = Math.max(4, Math.min(WG_COLS, toInt(minSpan, 4)));
  return Math.max(lo, Math.min(WG_COLS, n));
}

export function clampWidgetColStart(colStart, span) {
  const s = clampWidgetSpan(span, 4);
  if (s >= WG_COLS) return 0;
  const st = toInt(colStart, 0);
  if (st <= 0) return 0;
  return Math.max(1, Math.min(WG_COLS - s + 1, st));
}

export function clampWidgetRowStart(rowStart) {
  const r = toInt(rowStart, 0);
  if (r <= 0) return 0;
  return Math.max(1, Math.min(400, r));
}
export function clampWidgetRowSpan(rowSpan) {
  const n = toInt(rowSpan, 0);
  if (n <= 0) return 0;
  return Math.max(1, Math.min(120, n));
}

export function clampWidgetHeight(height) {
  const h = toInt(height, 0);
  if (h <= 0) return 0;
  return Math.max(120, Math.min(1400, h));
}

export function snapWidgetSpan(rawCols, minSpan = 4, colStep = 1) {
  const lo = Math.max(4, Math.min(WG_COLS, toInt(minSpan, 4)));
  const step = Math.max(1, toInt(colStep, 1));
  const snapped = step > 1 ? Math.round(rawCols / step) * step : Math.round(rawCols);
  return Math.max(lo, Math.min(WG_COLS, snapped));
}

export function snapColStartToStep(rawStart, span, colStep = 1) {
  const maxStart = Math.max(1, WG_COLS - span + 1);
  const step = Math.max(1, toInt(colStep, 1));
  const snapped = step > 1 ? (1 + Math.round((rawStart - 1) / step) * step) : Math.round(rawStart);
  return Math.max(1, Math.min(maxStart, snapped));
}

export function parseDashboardPinId(widgetId) {
  const s = String(widgetId || '').trim();
  if (s.startsWith('pin_pw:')) return { kind: 'power', id: s.slice(7) };
  if (s.startsWith('pin_aug:')) return { kind: 'augment', id: s.slice(8) };
  if (s.startsWith('pin_sk:')) return { kind: 'skill', id: s.slice(7) };
  return null;
}

export function isDashboardGroupId(widgetId) {
  return String(widgetId || '').trim().startsWith('pin_grp:');
}

export function isDashboardMergeableId(widgetId) {
  return Boolean(parseDashboardPinId(widgetId) || isDashboardGroupId(widgetId));
}

export function makeDashboardPinId(kind, id) {
  const k = kind === 'augment' ? 'pin_aug' : (kind === 'skill' ? 'pin_sk' : 'pin_pw');
  return `${k}:${String(id || '').trim()}`;
}

function resolveDashboardEntryObj(kind, id, sheet = S) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;
  if (kind === 'augment') return (sheet?.augments || []).find(a => a && a.id === cleanId) || null;
  if (kind === 'skill') return (sheet?.skills || []).find(s => s && s.id === cleanId) || null;
  if (kind === 'power') return (sheet?.powers || []).find(p => p && p.id === cleanId) || null;
  return null;
}

export function getValidGroupEntries(item, sheet = S) {
  const raw = Array.isArray(item?.entries) ? item.entries : [];
  const seen = new Set();
  const out = [];
  raw.forEach(e => {
    if (!e || typeof e !== 'object') return;
    const kind = ['power', 'augment', 'skill'].includes(e.kind) ? e.kind : '';
    const id = String(e.id || '').trim();
    if (!kind || !id) return;
    const key = `${kind}:${id}`;
    if (seen.has(key)) return;
    if (!resolveDashboardEntryObj(kind, id, sheet)) return;
    seen.add(key);
    out.push({ kind, id, expanded: Boolean(e.expanded) });
  });
  return out;
}

export function inferDashboardGroupTitle(entries) {
  const list = Array.isArray(entries) ? entries : [];
  if (!list.length) return 'Dashboard-Gruppe';
  const hasSk = list.some(e => e.kind === 'skill');
  const hasPw = list.some(e => e.kind === 'power' || e.kind === 'augment');
  if (hasSk && !hasPw) return 'Fertigkeiten-Übersicht';
  if (hasPw && !hasSk) return 'Kräfte-Übersicht';
  return 'Kräfte & Fertigkeiten';
}

export function findDashboardPinLocation(kind, id, sheet = S) {
  const wid = makeDashboardPinId(kind, id);
  const items = sheet?.sheetLayout?.tabs?.attributes?.items;
  if (!Array.isArray(items)) return null;
  const standalone = items.find(x => x && x.id === wid && x.visible !== false);
  if (standalone) return { type: 'standalone', item: standalone };
  for (const it of items) {
    if (!it || it.visible === false || !isDashboardGroupId(it.id)) continue;
    const entries = Array.isArray(it.entries) ? it.entries : [];
    if (entries.some(e => e && e.kind === kind && e.id === id)) {
      return { type: 'group', item: it };
    }
  }
  return null;
}

export function isPinnedOnDashboard(kind, id, sheet = S) {
  return Boolean(findDashboardPinLocation(kind, id, sheet));
}

function nextDashboardTrackRow(lay) {
  if (!lay?.trackRows) return 0;
  let nextRow = 1;
  (lay.items || []).forEach(it => {
    if (it && it.visible !== false && toInt(it.rowStart, 0) > 0) {
      nextRow = Math.max(nextRow, toInt(it.rowStart, 1) + Math.max(1, toInt(it.rowSpan, 4)));
    }
  });
  return nextRow;
}

export function toggleDashboardPin(kind, id, { silent = false } = {}) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return false;
  const wid = makeDashboardPinId(kind, cleanId);
  const lay = getTabLayout('attributes', S);
  const targetObj = resolveDashboardEntryObj(kind, cleanId, S);
  const label = String(targetObj?.name || '').trim() || (kind === 'augment' ? 'Augment' : (kind === 'skill' ? 'Fertigkeit' : 'Kraft'));
  const loc = findDashboardPinLocation(kind, cleanId, S);
  if (loc) {
    if (loc.type === 'standalone') {
      const idx = lay.items.indexOf(loc.item);
      if (idx >= 0) lay.items.splice(idx, 1);
    } else if (loc.type === 'group') {
      loc.item.entries = (loc.item.entries || []).filter(e => !(e && e.kind === kind && e.id === cleanId));
      if (!getValidGroupEntries(loc.item, S).length) {
        const idx = lay.items.indexOf(loc.item);
        if (idx >= 0) lay.items.splice(idx, 1);
      }
    }
    save();
    hooks.renderMain?.();
    if (!silent) toast(`📌 „${label}“ vom Dashboard entfernt.`);
    return false;
  }
  if (!targetObj) return false;
  const nextRow = nextDashboardTrackRow(lay);
  const newItem = {
    id: wid,
    span: 8,
    colStart: 0,
    rowStart: nextRow,
    rowSpan: lay.trackRows ? 4 : 0,
    height: 0,
    mode: 'view',
    visible: true,
    collapsed: false
  };
  const existingIdx = lay.items.findIndex(x => x && x.id === wid);
  if (existingIdx >= 0) lay.items[existingIdx] = { ...lay.items[existingIdx], ...newItem, visible: true };
  else lay.items.push(newItem);
  save();
  hooks.renderMain?.();
  if (!silent) toast(`📌 „${label}“ zum Dashboard hinzugefügt.`);
  return true;
}

export function createDashboardGroup(initialEntries = [], title = '') {
  const lay = getTabLayout('attributes', S);
  const cleanEntries = [];
  const seen = new Set();
  (Array.isArray(initialEntries) ? initialEntries : []).forEach(e => {
    if (!e || !['power', 'augment', 'skill'].includes(e.kind) || !e.id) return;
    const k = `${e.kind}:${e.id}`;
    if (seen.has(k) || !resolveDashboardEntryObj(e.kind, e.id, S)) return;
    seen.add(k);
    cleanEntries.push({ kind: e.kind, id: String(e.id), expanded: Boolean(e.expanded) });
  });
  const grpId = `pin_grp:${uid()}`;
  const nextRow = nextDashboardTrackRow(lay);
  const grp = {
    id: grpId,
    span: 12,
    colStart: 0,
    rowStart: nextRow,
    rowSpan: lay.trackRows ? 5 : 0,
    height: 0,
    mode: 'view',
    visible: true,
    collapsed: false,
    title: String(title || '').trim() || inferDashboardGroupTitle(cleanEntries),
    entries: cleanEntries
  };
  lay.items.push(grp);
  save();
  hooks.renderMain?.();
  return grp;
}

export function mergeDashboardPins(sourceWid, targetWid) {
  if (!sourceWid || !targetWid || sourceWid === targetWid) return false;
  if (!isDashboardMergeableId(sourceWid) || !isDashboardMergeableId(targetWid)) return false;
  const lay = getTabLayout('attributes', S);
  const srcIdx = lay.items.findIndex(x => x && x.id === sourceWid);
  const tgtIdx = lay.items.findIndex(x => x && x.id === targetWid);
  if (srcIdx < 0 || tgtIdx < 0) return false;
  const src = lay.items[srcIdx];
  const tgt = lay.items[tgtIdx];
  const extract = (it) => {
    if (isDashboardGroupId(it.id)) return getValidGroupEntries(it, S);
    const p = parseDashboardPinId(it.id);
    if (!p || !resolveDashboardEntryObj(p.kind, p.id, S)) return [];
    return [{ kind: p.kind, id: p.id, expanded: false }];
  };
  const tgtEntries = extract(tgt);
  const srcEntries = extract(src);
  if (!tgtEntries.length && !srcEntries.length) return false;
  const merged = [];
  const seen = new Set();
  [...tgtEntries, ...srcEntries].forEach(e => {
    const k = `${e.kind}:${e.id}`;
    if (seen.has(k)) return;
    seen.add(k);
    merged.push({ kind: e.kind, id: e.id, expanded: Boolean(e.expanded) });
  });

  if (isDashboardGroupId(tgt.id)) {
    tgt.entries = merged;
    tgt.collapsed = false;
    tgt.visible = true;
    lay.items.splice(srcIdx, 1);
    save();
    hooks.renderMain?.();
    toast(`📂 In „${tgt.title || inferDashboardGroupTitle(merged)}“ zusammengelegt (${merged.length} Einträge).`);
    return true;
  }

  if (isDashboardGroupId(src.id)) {
    src.entries = merged;
    src.collapsed = false;
    src.visible = true;
    src.colStart = clampWidgetColStart(tgt.colStart || 0, src.span);
    src.rowStart = tgt.rowStart || src.rowStart || 0;
    lay.items.splice(tgtIdx, 1);
    save();
    hooks.renderMain?.();
    toast(`📂 In „${src.title || inferDashboardGroupTitle(merged)}“ zusammengelegt (${merged.length} Einträge).`);
    return true;
  }

  const grpSpan = Math.max(clampWidgetSpan(tgt.span || 8, 4), 12);
  const grpItem = {
    id: `pin_grp:${uid()}`,
    span: grpSpan,
    colStart: clampWidgetColStart(tgt.colStart || 0, grpSpan),
    rowStart: tgt.rowStart || 0,
    rowSpan: tgt.rowSpan || 0,
    height: 0,
    mode: 'view',
    visible: true,
    collapsed: false,
    title: inferDashboardGroupTitle(merged),
    entries: merged
  };
  lay.items[tgtIdx] = grpItem;
  const removeIdx = lay.items.findIndex(x => x && x.id === sourceWid);
  if (removeIdx >= 0) lay.items.splice(removeIdx, 1);
  save();
  hooks.renderMain?.();
  toast(`📂 Neue Gruppe „${grpItem.title}“ erstellt (${merged.length} Einträge).`);
  return true;
}

export function toggleEntryInDashboardGroup(groupWid, kind, id) {
  const lay = getTabLayout('attributes', S);
  const grp = lay.items.find(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (!grp) return false;
  if (!Array.isArray(grp.entries)) grp.entries = [];
  const idx = grp.entries.findIndex(e => e && e.kind === kind && e.id === id);
  if (idx >= 0) {
    grp.entries.splice(idx, 1);
    save();
    hooks.renderMain?.();
    return false;
  }
  if (!resolveDashboardEntryObj(kind, id, S)) return false;
  const standaloneWid = makeDashboardPinId(kind, id);
  const sIdx = lay.items.findIndex(x => x && x.id === standaloneWid);
  if (sIdx >= 0) lay.items.splice(sIdx, 1);
  grp.entries.push({ kind, id: String(id), expanded: false });
  grp.collapsed = false;
  save();
  hooks.renderMain?.();
  return true;
}

export function toggleDashboardGroupEntryExpanded(groupWid, kind, id) {
  const lay = getTabLayout('attributes', S);
  const grp = lay.items.find(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (!grp || !Array.isArray(grp.entries)) return;
  const e = grp.entries.find(x => x && x.kind === kind && x.id === id);
  if (!e) return;
  e.expanded = !e.expanded;
  save();
  hooks.renderMain?.();
}

export function setAllDashboardGroupEntriesExpanded(groupWid, expanded) {
  const lay = getTabLayout('attributes', S);
  const grp = lay.items.find(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (!grp || !Array.isArray(grp.entries)) return;
  grp.entries.forEach(e => { if (e) e.expanded = Boolean(expanded); });
  save();
  hooks.renderMain?.();
}

export function moveDashboardGroupEntry(groupWid, kind, id, dir) {
  const lay = getTabLayout('attributes', S);
  const grp = lay.items.find(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (!grp || !Array.isArray(grp.entries)) return false;
  const i = grp.entries.findIndex(e => e && e.kind === kind && e.id === id);
  const ni = i + Number(dir);
  if (i < 0 || ni < 0 || ni >= grp.entries.length) return false;
  const [it] = grp.entries.splice(i, 1);
  grp.entries.splice(ni, 0, it);
  save();
  hooks.renderMain?.();
  return true;
}

export function extractDashboardGroupEntry(groupWid, kind, id) {
  const lay = getTabLayout('attributes', S);
  const grpIdx = lay.items.findIndex(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (grpIdx < 0) return false;
  const grp = lay.items[grpIdx];
  if (!Array.isArray(grp.entries)) return false;
  const eIdx = grp.entries.findIndex(e => e && e.kind === kind && e.id === id);
  if (eIdx < 0) return false;
  grp.entries.splice(eIdx, 1);
  const wid = makeDashboardPinId(kind, id);
  if (!lay.items.some(x => x && x.id === wid)) {
    const nextRow = nextDashboardTrackRow(lay);
    lay.items.splice(grpIdx + 1, 0, {
      id: wid,
      span: 8,
      colStart: 0,
      rowStart: nextRow,
      rowSpan: lay.trackRows ? 4 : 0,
      height: 0,
      mode: 'view',
      visible: true,
      collapsed: false
    });
  }
  if (!getValidGroupEntries(grp, S).length) {
    const curGIdx = lay.items.indexOf(grp);
    if (curGIdx >= 0) lay.items.splice(curGIdx, 1);
  }
  save();
  hooks.renderMain?.();
  toast('🔓 Als eigenes Mini-Widget herausgelöst.');
  return true;
}

export function extractDashboardGroupEntryAt(groupWid, kind, id, opts = {}) {
  const lay = getTabLayout('attributes', S);
  const grpIdx = lay.items.findIndex(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (grpIdx < 0) return false;
  const grp = lay.items[grpIdx];
  if (!Array.isArray(grp.entries)) return false;
  const eIdx = grp.entries.findIndex(e => e && e.kind === kind && e.id === id);
  if (eIdx < 0) return false;
  const obj = resolveDashboardEntryObj(kind, id, S);
  const entryName = String(obj?.name || '').trim() || (kind === 'skill' ? 'Fertigkeit' : (kind === 'augment' ? 'Augment' : 'Kraft'));
  grp.entries.splice(eIdx, 1);

  lay.trackRows = true;
  lay.freeGrid = true;
  freezeOtherTrackBoxes('attributes', lay, opts.others);

  const wid = makeDashboardPinId(kind, id);
  const wSpan = clampWidgetSpan(opts.span || 8, 4);
  const colStart = wSpan >= WG_COLS ? 0 : clampWidgetColStart(opts.snapCol || 1, wSpan);
  const targetVisRow = clampWidgetRowStart(opts.snapRow || nextDashboardTrackRow(lay));
  const rowStart = opts.snapRow
    ? invertCollapsedRowShift('attributes', lay, colStart || 1, wSpan, targetVisRow, wid)
    : targetVisRow;
  const rowSpan = clampWidgetRowSpan(opts.rowSpan || 4);
  const existing = lay.items.find(x => x && x.id === wid);
  if (existing) {
    existing.span = wSpan;
    existing.colStart = colStart;
    existing.rowStart = rowStart;
    existing.rowSpan = rowSpan;
    existing.visible = true;
    existing.collapsed = false;
  } else {
    lay.items.splice(grpIdx + 1, 0, {
      id: wid,
      span: wSpan,
      colStart,
      rowStart,
      rowSpan,
      height: 0,
      mode: 'view',
      visible: true,
      collapsed: false
    });
  }

  if (!getValidGroupEntries(grp, S).length) {
    const curGIdx = lay.items.indexOf(grp);
    if (curGIdx >= 0) lay.items.splice(curGIdx, 1);
  }
  save();
  hooks.renderMain?.();
  toast(`🔓 „${entryName}“ als eigenes Mini-Widget herausgelöst.`);
  return true;
}

export function transferDashboardGroupEntry(sourceGroupWid, kind, id, targetWid) {
  if (!sourceGroupWid || !targetWid || sourceGroupWid === targetWid) return false;
  if (!isDashboardGroupId(sourceGroupWid) || !isDashboardMergeableId(targetWid)) return false;
  const lay = getTabLayout('attributes', S);
  const srcGrp = lay.items.find(x => x && x.id === sourceGroupWid);
  const tgtIdx = lay.items.findIndex(x => x && x.id === targetWid);
  if (!srcGrp || !Array.isArray(srcGrp.entries) || tgtIdx < 0) return false;
  const eIdx = srcGrp.entries.findIndex(e => e && e.kind === kind && e.id === id);
  if (eIdx < 0) return false;
  const obj = resolveDashboardEntryObj(kind, id, S);
  if (!obj) return false;
  const entryName = String(obj.name || '').trim() || (kind === 'skill' ? 'Fertigkeit' : (kind === 'augment' ? 'Augment' : 'Kraft'));
  const [movedEntry] = srcGrp.entries.splice(eIdx, 1);
  const tgt = lay.items[tgtIdx];

  if (isDashboardGroupId(tgt.id)) {
    if (!Array.isArray(tgt.entries)) tgt.entries = [];
    if (!tgt.entries.some(e => e && e.kind === kind && e.id === id)) {
      tgt.entries.push({ kind, id: String(id), expanded: Boolean(movedEntry.expanded) });
    }
    tgt.collapsed = false;
    tgt.visible = true;
    if (!getValidGroupEntries(srcGrp, S).length) {
      const sIdx = lay.items.indexOf(srcGrp);
      if (sIdx >= 0) lay.items.splice(sIdx, 1);
    }
    save();
    hooks.renderMain?.();
    toast(`📂 „${entryName}“ in „${tgt.title || inferDashboardGroupTitle(tgt.entries)}“ verschoben.`);
    return true;
  }

  const tgtPin = parseDashboardPinId(tgt.id);
  if (!tgtPin || !resolveDashboardEntryObj(tgtPin.kind, tgtPin.id, S)) {
    srcGrp.entries.splice(eIdx, 0, movedEntry);
    return false;
  }
  const merged = [{ kind: tgtPin.kind, id: tgtPin.id, expanded: false }];
  if (!(tgtPin.kind === kind && tgtPin.id === id)) {
    merged.push({ kind, id: String(id), expanded: Boolean(movedEntry.expanded) });
  }
  const grpSpan = Math.max(clampWidgetSpan(tgt.span || 8, 4), 12);
  const grpItem = {
    id: `pin_grp:${uid()}`,
    span: grpSpan,
    colStart: clampWidgetColStart(tgt.colStart || 0, grpSpan),
    rowStart: tgt.rowStart || 0,
    rowSpan: tgt.rowSpan || 0,
    height: 0,
    mode: 'view',
    visible: true,
    collapsed: false,
    title: inferDashboardGroupTitle(merged),
    entries: merged
  };
  lay.items[tgtIdx] = grpItem;
  if (!getValidGroupEntries(srcGrp, S).length) {
    const sIdx = lay.items.indexOf(srcGrp);
    if (sIdx >= 0) lay.items.splice(sIdx, 1);
  }
  save();
  hooks.renderMain?.();
  toast(`📂 Neue Gruppe „${grpItem.title}“ erstellt (${merged.length} Einträge).`);
  return true;
}

export function reorderDashboardGroupEntry(groupWid, kind, id, targetIndex) {
  const lay = getTabLayout('attributes', S);
  const grp = lay.items.find(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (!grp || !Array.isArray(grp.entries)) return false;
  grp.entries = getValidGroupEntries(grp, S);
  const fromIdx = grp.entries.findIndex(e => e && e.kind === kind && e.id === id);
  const toIdx = Math.max(0, Math.min(grp.entries.length - 1, Number(targetIndex)));
  if (fromIdx < 0 || fromIdx === toIdx) return false;
  const [moved] = grp.entries.splice(fromIdx, 1);
  grp.entries.splice(toIdx, 0, moved);
  save();
  hooks.renderMain?.();
  return true;
}

export function removeDashboardGroupEntry(groupWid, kind, id) {
  const lay = getTabLayout('attributes', S);
  const grpIdx = lay.items.findIndex(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (grpIdx < 0) return false;
  const grp = lay.items[grpIdx];
  if (!Array.isArray(grp.entries)) return false;
  grp.entries = grp.entries.filter(e => !(e && e.kind === kind && e.id === id));
  if (!getValidGroupEntries(grp, S).length) {
    lay.items.splice(grpIdx, 1);
  }
  save();
  hooks.renderMain?.();
  toast('📌 Eintrag aus Dashboard-Gruppe entfernt.');
  return true;
}

export function dissolveDashboardGroup(groupWid) {
  const lay = getTabLayout('attributes', S);
  const grpIdx = lay.items.findIndex(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (grpIdx < 0) return false;
  const grp = lay.items[grpIdx];
  const entries = getValidGroupEntries(grp, S);
  lay.items.splice(grpIdx, 1);
  let cursorRow = nextDashboardTrackRow(lay);
  entries.forEach((e, idx) => {
    const wid = makeDashboardPinId(e.kind, e.id);
    if (lay.items.some(x => x && x.id === wid)) return;
    lay.items.splice(grpIdx + idx, 0, {
      id: wid,
      span: 8,
      colStart: 0,
      rowStart: lay.trackRows ? cursorRow : 0,
      rowSpan: lay.trackRows ? 4 : 0,
      height: 0,
      mode: 'view',
      visible: true,
      collapsed: false
    });
    if (lay.trackRows) cursorRow += 4;
  });
  save();
  hooks.renderMain?.();
  toast(`🔓 Gruppe in ${entries.length} einzelne Mini-Widgets aufgelöst.`);
  return true;
}

export function removeDashboardGroup(groupWid) {
  const lay = getTabLayout('attributes', S);
  const grpIdx = lay.items.findIndex(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (grpIdx < 0) return false;
  const title = lay.items[grpIdx]?.title || 'Gruppe';
  lay.items.splice(grpIdx, 1);
  save();
  hooks.renderMain?.();
  toast(`📌 Gruppe „${title}“ vom Dashboard entfernt.`);
  return true;
}

export function renameDashboardGroup(groupWid, nextTitle) {
  const lay = getTabLayout('attributes', S);
  const grp = lay.items.find(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (!grp) return;
  grp.title = String(nextTitle || '').trim() || inferDashboardGroupTitle(getValidGroupEntries(grp, S));
  save();
}

export function toggleWidgetCollapsed(tabId, widgetId) {
  const it = getWidgetItem(tabId, widgetId, S);
  if (!it) return;
  it.collapsed = !it.collapsed;
  save();
  hooks.renderMain?.();
}

export function getTabWidgetDefs(tabId, sheet = S) {
  if (tabId === 'attributes') {
    const defs = [...TAB1_WIDGET_DEFS];
    const rawItems = sheet?.sheetLayout?.tabs?.attributes?.items;
    if (Array.isArray(rawItems)) {
      const seen = new Set(defs.map(d => d.id));
      rawItems.forEach(raw => {
        const wid = String(raw?.id || '').trim();
        if (!wid || seen.has(wid)) return;
        if (isDashboardGroupId(wid)) {
          seen.add(wid);
          const entries = getValidGroupEntries(raw, sheet);
          const title = String(raw.title || '').trim() || inferDashboardGroupTitle(entries);
          defs.push({
            id: wid,
            icon: '📂',
            title,
            tooltip: `Zusammengelegte Dashboard-Gruppe „${title}“ (${entries.length} Einträge) in kompakter Tabellenansicht.`,
            defaultSpan: 12,
            minSpan: 6,
            optional: true,
            defaultVisible: true,
            isPin: true,
            isGroup: true
          });
          return;
        }
        const pin = parseDashboardPinId(wid);
        if (!pin) return;
        const obj = resolveDashboardEntryObj(pin.kind, pin.id, sheet);
        if (!obj) return;
        seen.add(wid);
        const nm = String(obj.name || '').trim() || (pin.kind === 'augment' ? 'Augment' : (pin.kind === 'skill' ? 'Fertigkeit' : 'Kraft'));
        defs.push({
          id: wid,
          icon: pin.kind === 'augment' ? '🔸' : (pin.kind === 'skill' ? '🎯' : '✨'),
          title: nm,
          tooltip: pin.kind === 'skill'
            ? `Angepinnte Fertigkeit „${nm}“ inkl. Direktwurf & Sprung zur Fertigkeit.`
            : `Angepinnte${pin.kind === 'augment' ? 's Augment' : ' Kraft'} „${nm}“ inkl. Kurzinfo, Wurf/Einsetzen & Sprung zum Original.`,
          defaultSpan: 8,
          minSpan: 4,
          optional: true,
          defaultVisible: true,
          isPin: true,
          pinKind: pin.kind,
          pinTargetId: pin.id
        });
      });
    }
    return defs;
  }
  if (tabId === 'equipment') {
    const ammoOn = sheet?.ammoPanel === true || (sheet?.ammoPanel !== false && Array.isArray(sheet?.ammos) && sheet.ammos.length > 0);
    return TAB4_WIDGET_DEFS.map(d => d.id === 'eq_ammos' ? { ...d, defaultVisible: ammoOn } : d);
  }
  if (tabId === 'skills') {
    const secs = Array.isArray(sheet?.skillSections) ? sheet.skillSections : [];
    const rootSecs = secs.filter(s => s && (!s.parentSectionId || !secs.some(p => p && p.id === s.parentSectionId)));
    const defs = [];
    if (!rootSecs.length) {
      defs.push({
        id: 'sk_all',
        icon: '🎯',
        title: 'Alle Fertigkeiten',
        tooltip: 'Gesamtliste aller Fertigkeiten – in der Kompaktansicht auf Würfel, Attribut, Grad und lesbare Notizen reduziert.',
        defaultSpan: 24,
        minSpan: 6,
        optional: false,
        defaultVisible: true
      });
    } else {
      rootSecs.forEach(sec => {
        const nm = String(sec.name || '').trim() || 'Fertigkeiten-Sektion';
        defs.push({
          id: `sk_sec:${sec.id}`,
          icon: '📁',
          title: nm,
          tooltip: `Fertigkeiten-Sektion „${nm}“ – frei in Breite, Höhe und Position im Grid anpassbar.`,
          defaultSpan: 24,
          minSpan: 6,
          optional: true,
          defaultVisible: true
        });
      });
      const unsec = (sheet?.skills || []).filter(sk => !sk.sectionId || !secs.some(s => s && s.id === sk.sectionId));
      if (unsec.length || (sheet?.skills || []).length) {
        defs.push({
          id: 'sk_unsec',
          icon: '📋',
          title: 'Fertigkeiten ohne Sektion',
          tooltip: 'Fertigkeiten, die keiner Sektion zugeordnet sind.',
          defaultSpan: 24,
          minSpan: 6,
          optional: true,
          defaultVisible: true
        });
      }
    }
    return defs;
  }
  if (tabId === 'powers') {
    const secs = Array.isArray(sheet?.powerSections) ? sheet.powerSections : [];
    const rootSecs = secs.filter(s => s && (!s.parentSectionId || !secs.some(p => p && p.id === s.parentSectionId)));
    const defs = [];
    rootSecs.forEach(sec => {
      const nm = String(sec.name || '').trim() || 'Kräfte-Sektion';
      defs.push({
        id: `pw_sec:${sec.id}`,
        icon: '📁',
        title: nm,
        tooltip: `Kräfte-Sektion „${nm}“ – lässt sich im Grid links/rechts/unten ziehen und frei anordnen.`,
        defaultSpan: 24,
        minSpan: 6,
        optional: true,
        defaultVisible: true
      });
    });
    const unsecPw = (sheet?.powers || []).filter(p => !p.sectionId || !secs.some(s => s && s.id === p.sectionId));
    if (unsecPw.length || !rootSecs.length || (sheet?.powers || []).length || (sheet?.augments || []).length) {
      defs.push({
        id: 'pw_unsec',
        icon: '✨',
        title: rootSecs.length ? 'Kräfte ohne Sektion' : 'Kräfte',
        tooltip: 'Kräfte außerhalb von Sektionen.',
        defaultSpan: 24,
        minSpan: 6,
        optional: true,
        defaultVisible: true
      });
    }
    const rootUnlinkedAugs = (sheet?.augments || []).filter(a => !a.parentPowerId && (!a.sectionId || !secs.some(s => s && s.id === a.sectionId)));
    if (rootUnlinkedAugs.length) {
      defs.push({
        id: 'pw_free_augs',
        icon: '🔸',
        title: rootSecs.length ? 'Freie Augmente ohne Sektion' : 'Ungebundene Augmente',
        tooltip: 'Freie Augmente ohne zugeordnete Eltern-Kraft oder Sektion.',
        defaultSpan: 24,
        minSpan: 6,
        optional: true,
        defaultVisible: true
      });
    }
    return defs;
  }
  return [];
}

export function ensureSheetLayout(sheet = S) {
  if (!sheet || typeof sheet !== 'object') return { version: 2, tabs: {} };
  if (!sheet.sheetLayout || typeof sheet.sheetLayout !== 'object') {
    sheet.sheetLayout = { version: 2, tabs: {} };
  }
  if (!sheet.sheetLayout.tabs || typeof sheet.sheetLayout.tabs !== 'object') {
    sheet.sheetLayout.tabs = {};
  }
  if (toInt(sheet.sheetLayout.version, 1) < 2) {
    Object.values(sheet.sheetLayout.tabs).forEach(tabCfg => {
      if (!tabCfg || !Array.isArray(tabCfg.items)) return;
      tabCfg.items.forEach(it => {
        if (!it || typeof it !== 'object') return;
        const sp = toInt(it.span, 12);
        it.span = clampWidgetSpan(sp <= 12 ? sp * 2 : sp, 4);
        it.colStart = clampWidgetColStart(it.colStart, it.span);
        it.height = clampWidgetHeight(it.height);
      });
    });
    sheet.sheetLayout.version = 2;
  }
  return sheet.sheetLayout;
}

export function getTabLayout(tabId, sheet = S) {
  const defs = getTabWidgetDefs(tabId, sheet);
  const defMap = new Map(defs.map(d => [d.id, d]));
  const lay = ensureSheetLayout(sheet);
  let tabCfg = lay.tabs[tabId];
  const defaultModeForTab = (tabId === 'powers' && UI.pwMode === 'view') ? 'view' : 'edit';

  if (!tabCfg || !Array.isArray(tabCfg.items)) {
    let initialDefs = defs;
    if (tabId === 'equipment' && Array.isArray(sheet?.equipSecOrder)) {
      const keyMap = { weapons: 'eq_weapons', ammos: 'eq_ammos', armors: 'eq_armors', inventory: 'eq_inventory' };
      const ordIds = sheet.equipSecOrder.map(k => keyMap[k]).filter(id => defMap.has(id));
      const rest = defs.map(d => d.id).filter(id => !ordIds.includes(id));
      initialDefs = [...ordIds, ...rest].map(id => defMap.get(id)).filter(Boolean);
    }
    tabCfg = {
      items: initialDefs.map(d => ({
        id: d.id,
        span: clampWidgetSpan(d.defaultSpan, d.minSpan),
        colStart: 0,
        rowStart: 0,
        height: 0,
        mode: defaultModeForTab,
        visible: d.defaultVisible !== false
      }))
    };
    lay.tabs[tabId] = tabCfg;
    return tabCfg;
  }

  const seen = new Set();
  const clean = [];
  tabCfg.items.forEach(raw => {
    if (!raw || typeof raw !== 'object') return;
    const id = String(raw.id || '').trim();
    const def = defMap.get(id);
    if (!def || seen.has(id)) return;
    seen.add(id);
    let visible = def.optional === false ? true : raw.visible !== false;
    if (tabId === 'equipment' && id === 'eq_ammos') {
      if (sheet?.ammoPanel === false) visible = false;
      else if (sheet?.ammoPanel === true && raw.visible === undefined) visible = true;
    }
    const span = clampWidgetSpan(raw.span ?? def.defaultSpan, def.minSpan);
    const entryObj = {
      id,
      span,
      colStart: clampWidgetColStart(raw.colStart, span),
      rowStart: clampWidgetRowStart(raw.rowStart),
      rowSpan: clampWidgetRowSpan(raw.rowSpan),
      height: clampWidgetHeight(raw.height),
      mode: raw.mode === 'view' ? 'view' : 'edit',
      visible,
      collapsed: Boolean(raw.collapsed)
    };
    if (isDashboardGroupId(id)) {
      entryObj.title = String(raw.title || '').trim();
      entryObj.entries = Array.isArray(raw.entries)
        ? raw.entries.filter(e => e && typeof e === 'object' && ['power', 'augment', 'skill'].includes(e.kind) && String(e.id || '').trim())
            .map(e => ({ kind: e.kind, id: String(e.id).trim(), expanded: Boolean(e.expanded) }))
        : [];
    }
    clean.push(entryObj);
  });

  const existingModes = clean.filter(x => x.visible).map(x => x.mode);
  const allView = existingModes.length > 0 && existingModes.every(m => m === 'view');
  const fallbackNewMode = allView ? 'view' : defaultModeForTab;

  defs.forEach(def => {
    if (seen.has(def.id)) return;
    seen.add(def.id);
    clean.push({
      id: def.id,
      span: clampWidgetSpan(def.defaultSpan, def.minSpan),
      colStart: 0,
      rowStart: 0,
      height: 0,
      mode: def.isPin ? 'view' : fallbackNewMode,
      visible: def.defaultVisible !== false,
      collapsed: false
    });
  });

  tabCfg.items = clean;
  return tabCfg;
}

export function getWidgetItem(tabId, widgetId, sheet = S) {
  const lay = getTabLayout(tabId, sheet);
  return lay.items.find(x => x.id === widgetId) || null;
}

export function getWidgetMode(tabId, widgetId, sheet = S) {
  const it = getWidgetItem(tabId, widgetId, sheet);
  return it?.mode === 'view' ? 'view' : 'edit';
}

export function isWidgetCompact(tabId, widgetId, sheet = S) {
  return getWidgetMode(tabId, widgetId, sheet) === 'view';
}

export function setWidgetMode(tabId, widgetId, mode) {
  const it = getWidgetItem(tabId, widgetId, S);
  if (!it) return;
  it.mode = mode === 'view' ? 'view' : 'edit';
  if (tabId === 'powers') syncPowersGlobalModeFromWidgets();
  save();
  hooks.renderMain?.();
}

export function toggleWidgetMode(tabId, widgetId) {
  const cur = getWidgetMode(tabId, widgetId, S);
  setWidgetMode(tabId, widgetId, cur === 'view' ? 'edit' : 'view');
}

export function setAllTabWidgetsMode(tabId, mode) {
  const next = mode === 'view' ? 'view' : 'edit';
  const lay = getTabLayout(tabId, S);
  lay.items.forEach(it => { it.mode = next; });
  if (tabId === 'powers') {
    setPwMode(next, { skipRender: true });
  }
  save();
  hooks.renderMain?.();
  const msg = tabId === 'powers'
    ? (next === 'view' ? '👁️ Alle Kräfte & Augmente auf Ansicht umgestellt' : '✏️ Alle Kräfte & Augmente auf Bearbeiten umgestellt')
    : (next === 'view' ? '👁️ Alle Fenster in diesem Tab auf Kompakt/Ansicht umgestellt' : '✏️ Alle Fenster in diesem Tab auf Bearbeitung/Komplex umgestellt');
  toast(msg);
}

function syncPowersGlobalModeFromWidgets() {
  const lay = getTabLayout('powers', S);
  const secs = Array.isArray(S?.powerSections) ? S.powerSections : [];
  const hasUnsecPw = (S?.powers || []).some(p => !p.sectionId || !secs.some(s => s && s.id === p.sectionId));
  const vis = lay.items.filter(x => x.visible && (x.id !== 'pw_unsec' || hasUnsecPw));
  const target = vis.length ? vis : lay.items.filter(x => x.visible);
  if (!target.length) return;
  if (target.every(x => x.mode === 'view')) setPwMode('view', { skipRender: true });
  else if (target.every(x => x.mode === 'edit')) setPwMode('edit', { skipRender: true });
}

export function setWidgetSpan(tabId, widgetId, span) {
  const defs = getTabWidgetDefs(tabId, S);
  const def = defs.find(d => d.id === widgetId);
  const it = getWidgetItem(tabId, widgetId, S);
  if (!it) return;
  it.span = clampWidgetSpan(span, def?.minSpan || 4);
  it.colStart = clampWidgetColStart(it.colStart, it.span);
  save();
  hooks.renderMain?.();
}

export function setWidgetBox(tabId, widgetId, { span, colStart, rowStart, height } = {}) {
  const defs = getTabWidgetDefs(tabId, S);
  const def = defs.find(d => d.id === widgetId);
  const it = getWidgetItem(tabId, widgetId, S);
  if (!it) return;
  if (span !== undefined) it.span = clampWidgetSpan(span, def?.minSpan || 4);
  if (colStart !== undefined) it.colStart = clampWidgetColStart(colStart, it.span);
  else it.colStart = clampWidgetColStart(it.colStart, it.span);
  if (rowStart !== undefined) it.rowStart = clampWidgetRowStart(rowStart);
  if (height !== undefined) it.height = clampWidgetHeight(height);
  save();
  hooks.renderMain?.();
}

export function setWidgetHeight(tabId, widgetId, height) {
  const lay = getTabLayout(tabId, S);
  const it = lay.items.find((x) => x.id === widgetId);
  if (!it) return;
  it.height = clampWidgetHeight(height);
  if (it.rowSpan > 0 || lay.trackRows) {
    const rowPx = Math.max(8, getGridConfig(S).rowPx || 40);
    if (it.height > 0) {
      it.rowSpan = clampWidgetRowSpan(Math.max(1, Math.round(it.height / rowPx)));
    } else {
      const cardEl = document.querySelector(`.wg-item[data-wg-tab="${CSS.escape(tabId)}"][data-wg-id="${CSS.escape(widgetId)}"] > .card`);
      const natH = cardEl ? Math.max(cardEl.scrollHeight || 0, 80) : 0;
      it.rowSpan = natH > 0
        ? clampWidgetRowSpan(Math.max(1, Math.ceil(natH / rowPx)))
        : clampWidgetRowSpan(Math.min(it.rowSpan || 6, 6));
    }
  }
  save();
  hooks.renderMain?.();
}

export function alignWidgetHorizontally(tabId, widgetId, mode = 'auto') {
  const defs = getTabWidgetDefs(tabId, S);
  const def = defs.find(d => d.id === widgetId);
  const it = getWidgetItem(tabId, widgetId, S);
  if (!it) return;
  const minSp = def?.minSpan || 4;
  if (mode === 'auto') {
    it.colStart = 0;
    it.rowStart = 0;
  } else if (mode === 'center') {
    if (it.span >= WG_COLS) it.span = clampWidgetSpan(16, minSp);
    it.colStart = Math.max(1, Math.floor((WG_COLS - it.span) / 2) + 1);
  } else if (mode === 'left') {
    it.colStart = it.span >= WG_COLS ? 0 : 1;
  } else if (mode === 'right') {
    if (it.span >= WG_COLS) it.span = clampWidgetSpan(16, minSp);
    it.colStart = Math.max(1, WG_COLS - it.span + 1);
  }
  save();
  hooks.renderMain?.();
}

export function setWidgetVisible(tabId, widgetId, visible) {
  const defs = getTabWidgetDefs(tabId, S);
  const def = defs.find(d => d.id === widgetId);
  if (def && def.optional === false && !visible) return;
  const it = getWidgetItem(tabId, widgetId, S);
  if (!it) return;
  it.visible = Boolean(visible);
  if (tabId === 'equipment' && widgetId === 'eq_ammos') {
    S.ammoPanel = it.visible;
  }
  save();
  hooks.renderMain?.();
}

export function syncSectionOrderToLayout(tabId, swapSecA = '', swapSecB = '') {
  if (tabId !== 'skills' && tabId !== 'powers') return;
  const prefix = tabId === 'skills' ? 'sk_sec:' : 'pw_sec:';
  const secs = tabId === 'skills' ? (S.skillSections || []) : (S.powerSections || []);
  const rootIds = secs
    .filter(s => s && (!s.parentSectionId || !secs.some(p => p && p.id === s.parentSectionId)))
    .map(s => prefix + s.id);
  const lay = getTabLayout(tabId, S);
  if (!lay || !Array.isArray(lay.items)) return;

  if (swapSecA && swapSecB && lay.trackRows) {
    const itA = lay.items.find(x => x.id === prefix + swapSecA);
    const itB = lay.items.find(x => x.id === prefix + swapSecB);
    if (itA && itB) {
      const rA = itA.rowStart || 0, cA = itA.colStart || 0;
      itA.rowStart = itB.rowStart || 0;
      itA.colStart = clampWidgetColStart(itB.colStart || 0, itA.span);
      itB.rowStart = rA;
      itB.colStart = clampWidgetColStart(cA, itB.span);
    }
  } else if (lay.trackRows) {
    lay.trackRows = false;
    lay.items.forEach(it => {
      if (it && it.id && it.id.startsWith(prefix)) {
        it.rowStart = 0;
        it.rowSpan = 0;
      }
    });
  }

  const secItemsById = new Map();
  lay.items.forEach(it => { if (it && it.id && it.id.startsWith(prefix)) secItemsById.set(it.id, it); });
  const orderedSecItems = rootIds.map(id => secItemsById.get(id)).filter(Boolean);
  let cursor = 0;
  lay.items = lay.items.map(it => {
    if (it && it.id && it.id.startsWith(prefix) && cursor < orderedSecItems.length) {
      return orderedSecItems[cursor++];
    }
    return it;
  });
}

function syncSectionsFromWidgetLayout(tabId) {
  if (tabId !== 'skills' && tabId !== 'powers') return;
  const prefix = tabId === 'skills' ? 'sk_sec:' : 'pw_sec:';
  const arr = tabId === 'skills' ? S.skillSections : S.powerSections;
  if (!Array.isArray(arr) || arr.length < 2) return;
  const lay = getTabLayout(tabId, S);
  const desiredRootOrder = lay.items
    .filter(x => x && x.id && x.id.startsWith(prefix))
    .map(x => x.id.slice(prefix.length));
  if (desiredRootOrder.length < 2) return;
  const byId = new Map(arr.map(s => [s.id, s]));
  const roots = [];
  const seen = new Set();
  desiredRootOrder.forEach(id => {
    const s = byId.get(id);
    if (s && !s.parentSectionId && !seen.has(id)) { roots.push(s); seen.add(id); }
  });
  arr.forEach(s => { if (s && !s.parentSectionId && !seen.has(s.id)) { roots.push(s); seen.add(s.id); } });
  const children = arr.filter(s => s && Boolean(s.parentSectionId));
  arr.splice(0, arr.length, ...roots, ...children);
}

export function moveWidgetOrder(tabId, widgetId, dir) {
  const lay = getTabLayout(tabId, S);
  const vis = lay.items.filter(x => x.visible);
  const vi = vis.findIndex(x => x.id === widgetId);
  const target = vis[vi + Number(dir)];
  if (!target) return false;
  const i1 = lay.items.findIndex(x => x.id === widgetId);
  const i2 = lay.items.findIndex(x => x.id === target.id);
  if (i1 < 0 || i2 < 0) return false;
  const tmp = lay.items[i1];
  const tgt = lay.items[i2];
  if (lay.trackRows) {
    const r1 = tmp.rowStart || 0, c1 = tmp.colStart || 0;
    tmp.rowStart = tgt.rowStart || 0;
    tmp.colStart = clampWidgetColStart(tgt.colStart || 0, tmp.span);
    tgt.rowStart = r1;
    tgt.colStart = clampWidgetColStart(c1, tgt.span);
  }
  lay.items[i1] = tgt;
  lay.items[i2] = tmp;
  syncEqSecOrderFromLayout(tabId);
  syncSectionsFromWidgetLayout(tabId);
  save();
  hooks.renderMain?.();
  return true;
}

export function placeWidgetRelative(tabId, draggedId, targetId, position = 'before') {
  if (!draggedId) return false;
  const lay = getTabLayout(tabId, S);
  const fromIdx = lay.items.findIndex(x => x.id === draggedId);
  if (fromIdx < 0) return false;

  if (position === 'end') {
    const [moved] = lay.items.splice(fromIdx, 1);
    lay.items.push(moved);
    syncEqSecOrderFromLayout(tabId);
    save();
    hooks.renderMain?.();
    return true;
  }

  if (!targetId || draggedId === targetId) return false;
  const targetIdxOrig = lay.items.findIndex(x => x.id === targetId);
  if (targetIdxOrig < 0) return false;

  if (position === 'swap') {
    const a = lay.items[fromIdx];
    const b = lay.items[targetIdxOrig];
    const aStart = a.colStart || 0;
    const bStart = b.colStart || 0;
    if (aStart && bStart) {
      a.colStart = clampWidgetColStart(bStart, a.span);
      b.colStart = clampWidgetColStart(aStart, b.span);
    } else {
      a.colStart = 0;
      b.colStart = 0;
    }
    lay.items[fromIdx] = b;
    lay.items[targetIdxOrig] = a;
    syncEqSecOrderFromLayout(tabId);
    save();
    hooks.renderMain?.();
    return true;
  }

  const defs = getTabWidgetDefs(tabId, S);
  const [moved] = lay.items.splice(fromIdx, 1);
  const targetIdx = lay.items.findIndex(x => x.id === targetId);
  const target = targetIdx >= 0 ? lay.items[targetIdx] : null;

  if ((position === 'left' || position === 'right') && target) {
    const dMoved = defs.find(d => d.id === moved.id);
    const dTarget = defs.find(d => d.id === target.id);
    const minM = dMoved?.minSpan || 4;
    const minT = dTarget?.minSpan || 4;
    if ((moved.span || 24) + (target.span || 24) > WG_COLS) {
      const nextTargetSpan = clampWidgetSpan(Math.min(target.span, 12), minT);
      const nextMovedSpan = clampWidgetSpan(Math.min(moved.span, WG_COLS - nextTargetSpan), minM);
      target.span = clampWidgetSpan(Math.min(nextTargetSpan, WG_COLS - nextMovedSpan), minT);
      moved.span = nextMovedSpan;
    }
    moved.colStart = 0;
    target.colStart = 0;
    const insertIdx = position === 'right' ? targetIdx + 1 : targetIdx;
    lay.items.splice(insertIdx, 0, moved);
  } else if (targetIdx < 0) {
    lay.items.push(moved);
  } else {
    const insertIdx = position === 'after' ? targetIdx + 1 : targetIdx;
    lay.items.splice(insertIdx, 0, moved);
  }

  syncEqSecOrderFromLayout(tabId);
  save();
  hooks.renderMain?.();
  return true;
}

export function swapOrReplaceWidgetSlot(tabId, slotWidgetId, replacementWidgetId) {
  if (!slotWidgetId || !replacementWidgetId || slotWidgetId === replacementWidgetId) return false;
  const lay = getTabLayout(tabId, S);
  const i1 = lay.items.findIndex(x => x.id === slotWidgetId);
  const i2 = lay.items.findIndex(x => x.id === replacementWidgetId);
  if (i1 < 0 || i2 < 0) return false;
  const cur = lay.items[i1];
  const rep = lay.items[i2];
  if (rep.visible) {
    const span1 = cur.span;
    const start1 = cur.colStart || 0;
    cur.span = rep.span;
    cur.colStart = clampWidgetColStart(rep.colStart || 0, cur.span);
    rep.span = span1;
    rep.colStart = clampWidgetColStart(start1, rep.span);
    lay.items[i1] = rep;
    lay.items[i2] = cur;
  } else {
    rep.visible = true;
    rep.span = cur.span;
    rep.colStart = clampWidgetColStart(cur.colStart || 0, rep.span);
    const defs = getTabWidgetDefs(tabId, S);
    const curDef = defs.find(d => d.id === cur.id);
    if (!curDef || curDef.optional !== false) {
      cur.visible = false;
    }
    lay.items[i1] = rep;
    lay.items[i2] = cur;
    if (tabId === 'equipment') {
      if (rep.id === 'eq_ammos') S.ammoPanel = true;
      if (cur.id === 'eq_ammos' && !cur.visible) S.ammoPanel = false;
    }
  }
  syncEqSecOrderFromLayout(tabId);
  save();
  hooks.renderMain?.();
  return true;
}

function syncEqSecOrderFromLayout(tabId) {
  if (tabId !== 'equipment') return;
  const lay = getTabLayout('equipment', S);
  const rev = { eq_weapons: 'weapons', eq_ammos: 'ammos', eq_armors: 'armors', eq_inventory: 'inventory' };
  const nextOrd = lay.items.map(x => rev[x.id]).filter(Boolean);
  ['weapons', 'ammos', 'armors', 'inventory'].forEach(k => {
    if (!nextOrd.includes(k)) nextOrd.push(k);
  });
  S.equipSecOrder = nextOrd;
}

export function resetTabLayout(tabId) {
  const lay = ensureSheetLayout(S);
  delete lay.tabs[tabId];
  if (tabId === 'attributes') {
    UI.tab1 = { attrs: null, size: true, attrPairs: {}, sec: null, status: null, prep: null, insp: null, res: null, thresholds: null, move: null, hz: null, quick: null };
    S.statusCollapsed = false;
  } else if (tabId === 'powers') {
    setPwMode('edit');
  } else if (tabId === 'equipment') {
    S.equipSecOrder = ['weapons', 'ammos', 'armors', 'inventory'];
    if (S.ammoPanel === false && Array.isArray(S.ammos) && S.ammos.length > 0) {
      S.ammoPanel = true;
    }
  }
  UI.confirmResetTabLayout = '';
  getTabLayout(tabId, S);
  save();
  hooks.renderMain?.();
  toast('↺ Bereich erfolgreich auf Standard-Layout zurückgesetzt.');
}

export function openDashboardPinPicker(anchorEl, forceOpen = false, targetGroupWid = '') {
  const powers = Array.isArray(S.powers) ? S.powers : [];
  const augments = Array.isArray(S.augments) ? S.augments : [];
  const skills = Array.isArray(S.skills) ? S.skills : [];
  const lay = getTabLayout('attributes', S);
  const targetGrp = targetGroupWid ? lay.items.find(x => x && x.id === targetGroupWid && isDashboardGroupId(x.id)) : null;
  const grpEntries = targetGrp ? getValidGroupEntries(targetGrp, S) : [];
  const inTargetGrp = (kind, id) => grpEntries.some(e => e.kind === kind && e.id === id);
  const reopen = (nextGrpWid = targetGroupWid) => {
    const fresh = (nextGrpWid
      ? document.querySelector(`[data-action="open-dash-pin-picker"][data-grpid="${CSS.escape(nextGrpWid)}"]`)
      : document.querySelector('[data-action="open-dash-pin-picker"]:not([data-grpid])'))
      || document.querySelector('[data-action="wg-sheet-menu"][data-tab="attributes"]');
    openDashboardPinPicker(fresh || anchorEl, true, nextGrpWid);
  };
  const items = [];
  if (!targetGrp) {
    items.push({
      icon: '📂',
      label: 'Neue tabellarische Gruppe erstellen',
      sub: 'Legt eine neue Gruppe an (oder ziehe 2 Mini-Widgets per Drag & Drop übereinander)',
      onClick: () => {
        const g = createDashboardGroup([], 'Neue Gruppe');
        toast('Neue Dashboard-Gruppe erstellt – wähle jetzt Einträge aus!');
        setTimeout(() => reopen(g.id), 30);
      }
    });
    if (powers.length || augments.length || skills.length) items.push({ sep: true });
  }
  const makeEntryItem = (kind, obj, fallbackLbl, iconIdle, subText) => {
    const nm = String(obj.name || '').trim() || fallbackLbl;
    if (targetGrp) {
      const on = inTargetGrp(kind, obj.id);
      return {
        iconHtml: true,
        icon: icon(on ? 'check' : iconIdle, 'w-3.5 h-3.5'),
        label: nm,
        sub: subText,
        badge: on ? 'In Gruppe' : '+ Hinzufügen',
        active: on,
        keepOpen: true,
        onClick: () => { toggleEntryInDashboardGroup(targetGrp.id, kind, obj.id); reopen(targetGrp.id); }
      };
    }
    const loc = findDashboardPinLocation(kind, obj.id, S);
    const on = Boolean(loc);
    const badge = !loc ? '+ Anpinnen' : (loc.type === 'group' ? String(loc.item?.title || 'Gruppe').slice(0, 14) : 'Im Dashboard');
    return {
      iconHtml: true,
      icon: icon(on ? 'pin' : iconIdle, 'w-3.5 h-3.5'),
      label: nm,
      sub: subText,
      badge,
      active: on,
      keepOpen: true,
      onClick: () => { toggleDashboardPin(kind, obj.id); reopen(''); }
    };
  };
  if (powers.length) {
    items.push({ type: 'label', label: `Kräfte (${powers.length})` });
    powers.forEach(p => {
      const subBits = [getPwMainArts(p).join(' / '), ...(Array.isArray(p.actionSubs) ? p.actionSubs : []), ...(Array.isArray(p.tags) ? p.tags.slice(0, 3) : [])].filter(Boolean);
      items.push(makeEntryItem('power', p, 'Unbenannte Kraft', 'sparkles', subBits.join(' • ')));
    });
  }
  if (augments.length) {
    if (items.length) items.push({ sep: true });
    items.push({ type: 'label', label: `Augmente (${augments.length})` });
    augments.forEach(a => {
      const par = a.parentPowerId ? powers.find(p => p.id === a.parentPowerId) : null;
      const subBits = [par ? `↳ ${par.name || 'Kraft'}` : '', getPwMainArts(a).join(' / '), ...(Array.isArray(a.actionSubs) ? a.actionSubs : [])].filter(Boolean);
      items.push(makeEntryItem('augment', a, 'Unbenanntes Augment', 'puzzle', subBits.join(' • ')));
    });
  }
  if (skills.length) {
    if (items.length) items.push({ sep: true });
    items.push({ type: 'label', label: `Fertigkeiten (${skills.length})` });
    skills.forEach(sk => {
      const subBits = [sk.linkedAttr || 'PR', sk.category].filter(Boolean);
      items.push(makeEntryItem('skill', sk, 'Unbenannte Fertigkeit', 'target', subBits.join(' • ')));
    });
  }
  if (!powers.length && !augments.length && !skills.length) {
    items.push({ type: 'label', label: 'Noch keine Kräfte, Augmente oder Fertigkeiten vorhanden.' });
  }
  openCtxMenu({
    key: targetGrp ? `dash-pin-picker:${targetGrp.id}` : 'dash-pin-picker',
    title: targetGrp ? `Einträge für „${targetGrp.title || 'Gruppe'}“` : 'Kraft / Fertigkeit ans Dashboard anpinnen',
    anchorEl,
    align: 'right',
    minWidth: 300,
    forceOpen,
    showClose: true,
    items
  });
}

export function openDashboardGroupRowMenu(anchorEl, groupWid, kind, id) {
  const lay = getTabLayout('attributes', S);
  const grp = lay.items.find(x => x && x.id === groupWid && isDashboardGroupId(x.id));
  if (!grp) return;
  const entries = getValidGroupEntries(grp, S);
  const idx = entries.findIndex(e => e.kind === kind && e.id === id);
  const obj = resolveDashboardEntryObj(kind, id, S);
  const nm = String(obj?.name || '').trim() || (kind === 'augment' ? 'Augment' : (kind === 'skill' ? 'Fertigkeit' : 'Kraft'));
  const items = [
    { type: 'label', label: 'Reihenfolge in der Gruppe' },
    { iconHtml: true, icon: icon('arrowUp', 'w-3.5 h-3.5'), label: 'Nach oben', disabled: idx <= 0, onClick: () => moveDashboardGroupEntry(groupWid, kind, id, -1) },
    { iconHtml: true, icon: icon('arrowDown', 'w-3.5 h-3.5'), label: 'Nach unten', disabled: idx < 0 || idx >= entries.length - 1, onClick: () => moveDashboardGroupEntry(groupWid, kind, id, 1) },
    { sep: true },
    {
      iconHtml: true,
      icon: icon('unlock', 'w-3.5 h-3.5'),
      label: 'Als eigenes Mini-Widget herauslösen',
      sub: 'Löst diesen Eintrag als frei verschiebbares Einzel-Widget heraus',
      onClick: () => extractDashboardGroupEntry(groupWid, kind, id)
    },
    {
      iconHtml: true,
      icon: icon('close', 'w-3.5 h-3.5'),
      label: 'Aus Gruppe entfernen',
      sub: 'Original bleibt im jeweiligen Tab erhalten',
      danger: true,
      onClick: () => removeDashboardGroupEntry(groupWid, kind, id)
    }
  ];
  openCtxMenu({
    key: `dash-grp-row:${groupWid}:${kind}:${id}`,
    title: nm,
    anchorEl,
    align: 'right',
    minWidth: 250,
    showClose: true,
    items
  });
}

export function openWidgetCatalogMenu(anchorEl, tabId, forceOpen = false) {
  const defs = getTabWidgetDefs(tabId, S);
  const lay = getTabLayout(tabId, S);
  const byId = new Map(lay.items.map(x => [x.id, x]));
  const items = [];
  if (tabId === 'attributes') {
    items.push({
      iconHtml: true,
      icon: icon('plus', 'w-4 h-4'),
      label: 'Einzelne Kraft / Fertigkeit / Gruppe anpinnen…',
      sub: 'Kräfte, Augmente, Fertigkeiten oder Gruppen im Dashboard konfigurieren',
      onClick: () => openDashboardPinPicker(anchorEl)
    });
    items.push({ sep: true });
  }
  items.push({ type: 'label', label: 'Widgets ein- oder ausblenden (Daten bleiben erhalten)' });
  defs.forEach(def => {
    const st = byId.get(def.id);
    const on = st ? st.visible : def.defaultVisible !== false;
    items.push({
      iconHtml: true,
      icon: icon(def.isGroup ? 'folder' : (on ? 'check' : 'plus'), 'w-4 h-4'),
      label: def.title,
      sub: def.tooltip,
      tip: def.tooltip,
      badge: def.isGroup ? 'Gruppe' : (def.isPin ? (on ? 'Angepinnt' : '+ Anpinnen') : (on ? 'Aktiv' : '+ Einblenden')),
      active: on,
      disabled: def.optional === false && on,
      keepOpen: true,
      onClick: () => {
        if (def.isGroup) removeDashboardGroup(def.id);
        else if (def.isPin) toggleDashboardPin(def.pinKind, def.pinTargetId);
        else setWidgetVisible(tabId, def.id, !on);
        const fresh = document.querySelector(`[data-action="wg-catalog"][data-tab="${tabId}"]`) || document.querySelector(`[data-action="wg-sheet-menu"][data-tab="${tabId}"]`);
        openWidgetCatalogMenu(fresh || anchorEl, tabId, true);
      }
    });
  });
  openCtxMenu({
    key: `wg-catalog:${tabId}`,
    title: 'Widgets konfigurieren',
    anchorEl,
    align: 'right',
    minWidth: 280,
    forceOpen,
    showClose: true,
    items
  });
}

export function openWidgetSlotSwapMenu(anchorEl, tabId, widgetId) {
  const defs = getTabWidgetDefs(tabId, S);
  const lay = getTabLayout(tabId, S);
  const byId = new Map(lay.items.map(x => [x.id, x]));
  const curDef = defs.find(d => d.id === widgetId);
  const others = defs.filter(d => d.id !== widgetId);
  const items = [
    { type: 'label', label: `Slot „${curDef?.title || widgetId}“ ersetzen oder tauschen` },
    ...others.map(def => {
      const st = byId.get(def.id);
      const isVis = st ? st.visible : def.defaultVisible !== false;
      return {
        iconHtml: true,
        icon: icon(def.isGroup ? 'folder' : (def.isPin ? 'pin' : 'layoutGrid'), 'w-4 h-4'),
        label: def.title,
        sub: def.tooltip,
        tip: def.tooltip,
        badge: isVis ? '⇄ Tauschen' : '+ Einsetzen',
        onClick: () => {
          swapOrReplaceWidgetSlot(tabId, widgetId, def.id);
          toast(isVis ? `„${curDef?.title || ''}“ mit „${def.title}“ getauscht` : `„${def.title}“ in diesen Slot eingesetzt`);
        }
      };
    })
  ];
  openCtxMenu({
    key: `wg-swap:${tabId}:${widgetId}`,
    title: 'Widget für diesen Slot wählen',
    anchorEl,
    align: 'right',
    minWidth: 280,
    showClose: true,
    items
  });
}

export function openWidgetGearMenu(anchorEl, tabId, widgetId, forceOpen = false) {
  const defs = getTabWidgetDefs(tabId, S);
  const def = defs.find(d => d.id === widgetId);
  const lay = getTabLayout(tabId, S);
  const item = lay.items.find(x => x.id === widgetId);
  if (!item) return;
  const isView = item.mode === 'view';
  const isPin = Boolean(def?.isPin);
  const isGroup = Boolean(def?.isGroup);
  const minSpan = def?.minSpan || 4;
  const mob = isMobileLayout();
  const reopen = () => {
    const fresh = document.querySelector(`[data-action="wg-menu"][data-tab="${tabId}"][data-wid="${CSS.escape(widgetId)}"]`);
    openWidgetGearMenu(fresh || anchorEl, tabId, widgetId, true);
  };

  const items = [];
  if (isGroup) {
    items.push({
      iconHtml: true,
      icon: icon(item.collapsed ? 'chevronDown' : 'chevronRight', 'w-4 h-4'),
      label: item.collapsed ? 'Gruppe ausklappen' : 'Gruppe einklappen',
      onClick: () => { toggleWidgetCollapsed(tabId, widgetId); }
    });
    items.push({
      iconHtml: true,
      icon: icon('edit', 'w-4 h-4'),
      label: 'Gruppennamen bearbeiten',
      onClick: () => {
        UI.dashGrpEditId = widgetId;
        hooks.renderMain?.();
        setTimeout(() => {
          const inp = document.querySelector(`input[data-dash-grp-title="${CSS.escape(widgetId)}"]`);
          if (inp) { inp.focus(); inp.select(); }
        }, 30);
      }
    });
    items.push({
      iconHtml: true,
      icon: icon('plus', 'w-4 h-4'),
      label: 'Kräfte / Fertigkeiten hinzufügen…',
      onClick: () => { openDashboardPinPicker(anchorEl, false, widgetId); }
    });
    items.push({
      iconHtml: true,
      icon: icon('chevronDown', 'w-4 h-4'),
      label: 'Alle Einträge aufklappen',
      onClick: () => { setAllDashboardGroupEntriesExpanded(widgetId, true); }
    });
    items.push({
      iconHtml: true,
      icon: icon('chevronRight', 'w-4 h-4'),
      label: 'Alle Einträge einklappen',
      onClick: () => { setAllDashboardGroupEntriesExpanded(widgetId, false); }
    });
  } else if (isPin) {
    items.push({
      iconHtml: true,
      icon: icon(item.collapsed ? 'chevronDown' : 'chevronRight', 'w-4 h-4'),
      label: item.collapsed ? 'Mini-Widget ausklappen' : 'Mini-Widget einklappen',
      onClick: () => { toggleWidgetCollapsed(tabId, widgetId); }
    });
  } else {
    items.push({ type: 'label', label: 'Darstellungsmodus' });
    items.push({
      iconHtml: true,
      icon: icon(isView ? 'edit' : 'eye', 'w-4 h-4'),
      label: isView ? 'Bearbeitung / Komplex öffnen' : 'Kompakt / Ansicht aktivieren',
      sub: isView ? 'Zeigt alle Felder, Overwrites und Einstellungen' : 'Reduzierte, aufgeräumte Spielansicht',
      onClick: () => { setWidgetMode(tabId, widgetId, isView ? 'edit' : 'view'); }
    });
  }

  if (tabId === 'attributes' && widgetId === 'status') {
    const hasCustomOrder = Array.isArray(S.statusOrder) && S.statusOrder.length > 0;
    items.push({ sep: true });
    items.push({ type: 'label', label: 'Statuseffekte-Reihenfolge (Drag & Drop)' });
    items.push({
      iconHtml: true,
      icon: icon('rotateCcw', 'w-4 h-4'),
      label: 'Standard-Reihenfolge wiederherstellen',
      sub: hasCustomOrder ? 'Setzt deine manuelle Kachel-Sortierung auf Standard zurück' : 'Standard-Sortierung (paarweise) aktiv – Kacheln zum Umsortieren ziehen',
      badge: hasCustomOrder ? 'Angepasst' : 'Standard',
      disabled: !hasCustomOrder,
      onClick: () => {
        S.statusOrder = [];
        save();
        hooks.renderMain?.();
        toast('Statuseffekt-Reihenfolge auf Standard zurückgesetzt.');
      }
    });
  }

  const isPowersPinnedBottom = tabId === 'powers' && widgetId === 'pw_unsec';
  if (!mob && !isPowersPinnedBottom) {
    const curStart = clampWidgetColStart(item.colStart, item.span);
    const isCentered = curStart > 0 && (curStart - 1) === (WG_COLS - (curStart + item.span - 1));
    items.push({ sep: true });
    items.push({ type: 'label', label: `Breite (${item.span}/${WG_COLS} Spalten)` });
    WG_SIZE_PRESETS.filter(p => p.span >= minSpan).forEach(p => {
      items.push({
        icon: item.span === p.span ? '●' : '○',
        label: p.label,
        active: item.span === p.span,
        keepOpen: true,
        onClick: () => { setWidgetSpan(tabId, widgetId, p.span); reopen(); }
      });
    });

    items.push({ sep: true });
    items.push({ type: 'label', label: 'Horizontale Ausrichtung (links / mittig / rechts)' });
    items.push({
      iconHtml: true,
      icon: icon('rotateCcw', 'w-4 h-4'),
      label: 'Auto-Fluss (nebeneinander anordnen)',
      active: !curStart,
      keepOpen: true,
      onClick: () => { alignWidgetHorizontally(tabId, widgetId, 'auto'); reopen(); }
    });
    items.push({
      iconHtml: true,
      icon: icon('chevronLeft', 'w-4 h-4'),
      label: 'Links ausrichten',
      active: curStart === 1,
      keepOpen: true,
      onClick: () => { alignWidgetHorizontally(tabId, widgetId, 'left'); reopen(); }
    });
    items.push({
      iconHtml: true,
      icon: icon('sliders', 'w-4 h-4'),
      label: 'Zentrieren (mittig im Raster)',
      active: isCentered,
      keepOpen: true,
      onClick: () => { alignWidgetHorizontally(tabId, widgetId, 'center'); reopen(); }
    });
    items.push({
      iconHtml: true,
      icon: icon('chevronRight', 'w-4 h-4'),
      label: 'Rechts ausrichten',
      active: curStart > 1 && curStart === (WG_COLS - item.span + 1),
      keepOpen: true,
      onClick: () => { alignWidgetHorizontally(tabId, widgetId, 'right'); reopen(); }
    });

    if (tabId !== 'powers') {
      items.push({ sep: true });
      items.push({ type: 'label', label: `Fensterhöhe (${item.height ? `${item.height} px` : 'Automatisch'})` });
      items.push({
        iconHtml: true,
        icon: icon(item.height ? 'rotateCcw' : 'check', 'w-4 h-4'),
        label: item.height ? `Höhe auf Auto zurücksetzen (aktuell ${item.height} px)` : 'Höhe: Automatisch (am unteren Rand ziehbar)',
        active: !item.height,
        keepOpen: true,
        onClick: () => { setWidgetHeight(tabId, widgetId, 0); reopen(); }
      });
    }
  }

  if (defs.length > 1 && !isPowersPinnedBottom) {
    items.push({ sep: true });
    items.push({
      iconHtml: true,
      icon: icon('refresh', 'w-4 h-4'),
      label: 'Slot-Widget wechseln / tauschen',
      sub: 'Anderes Widget in diesen Platz setzen (mit Tooltips)',
      onClick: () => { openWidgetSlotSwapMenu(anchorEl, tabId, widgetId); }
    });
  }

  if (!def || def.optional !== false) {
    items.push({ sep: true });
    if (isGroup) {
      items.push({
        iconHtml: true,
        icon: icon('unlock', 'w-4 h-4'),
        label: 'In einzelne Mini-Widgets auflösen',
        sub: 'Alle Einträge werden wieder einzeln im Dashboard platziert',
        onClick: () => { dissolveDashboardGroup(widgetId); }
      });
      items.push({
        iconHtml: true,
        icon: icon('trash', 'w-4 h-4'),
        label: 'Gruppe vom Dashboard entfernen',
        sub: 'Alle Originale in Kräfte/Fertigkeiten bleiben erhalten',
        danger: true,
        onClick: () => { removeDashboardGroup(widgetId); }
      });
    } else if (isPin) {
      items.push({
        iconHtml: true,
        icon: icon('close', 'w-4 h-4'),
        label: 'Vom Dashboard lösen',
        sub: 'Original bleibt im jeweiligen Tab vollständig erhalten',
        danger: true,
        onClick: () => { toggleDashboardPin(def.pinKind, def.pinTargetId); }
      });
    } else {
      items.push({
        iconHtml: true,
        icon: icon('eyeOff', 'w-4 h-4'),
        label: 'Widget ausblenden',
        sub: 'Daten bleiben gespeichert – jederzeit über „Widgets“ wieder hinzufügbar',
        danger: true,
        onClick: () => {
          setWidgetVisible(tabId, widgetId, false);
          toast(`Widget „${def?.title || widgetId}“ ausgeblendet (über „Widgets“ wiederherstellbar).`);
        }
      });
    }
  }

  openCtxMenu({
    key: `wg-menu:${tabId}:${widgetId}`,
    title: def?.title || 'Widget',
    anchorEl,
    align: 'right',
    minWidth: 275,
    forceOpen,
    showClose: true,
    items
  });
}

function layoutPrefs() {
  const lay = ensureSheetLayout(S);
  return { lay, allowOverlap: lay.allowOverlap === true };
}
export function openWidgetSheetMenu(anchorEl, tabId, forceOpen = false) {
  const lay = getTabLayout(tabId, S);
  const vis = lay.items.filter((x) => x.visible);
  const allView = vis.length > 0 && vis.every((x) => x.mode === 'view');
  const allEdit = vis.length > 0 && vis.every((x) => x.mode === 'edit');
  const gridCfg = getGridConfig(S);
  const allowOverlap = lay.allowOverlap === true;
  const resetAsk = UI.confirmResetTabLayout === tabId;
  const reopen = () => {
    const fresh = document.querySelector(`[data-action="wg-sheet-menu"][data-tab="${tabId}"]`);
    openWidgetSheetMenu(fresh || anchorEl, tabId, true);
  };
  const items = [
    { type: 'label', label: 'Fenster' },
    { iconHtml: true, icon: icon(allView ? 'check' : 'eye', 'w-4 h-4'), label: 'Alle auf Ansicht', active: allView, onClick: () => setAllTabWidgetsMode(tabId, 'view') },
    { iconHtml: true, icon: icon(allEdit ? 'check' : 'edit', 'w-4 h-4'), label: 'Alle auf Bearbeiten', active: allEdit, onClick: () => setAllTabWidgetsMode(tabId, 'edit') },
    { sep: true },
    { type: 'label', label: 'Weiches Raster' },
    {
      iconHtml: true,
      icon: icon(gridCfg.showGrid ? 'check' : 'grid', 'w-4 h-4'),
      label: gridCfg.showGrid ? 'Rasterlinien ausblenden' : 'Rasterlinien einblenden',
      keepOpen: true,
      onClick: () => { toggleGridVisible(); reopen(); }
    },
    ...WG_GRID_LEVELS.map((lvl) => ({
      icon: gridCfg.level === lvl.level ? '●' : '○',
      label: lvl.label,
      active: gridCfg.level === lvl.level,
      keepOpen: true,
      onClick: () => { setGridLevel(lvl.level); reopen(); }
    })),
    { sep: true },
    {
      iconHtml: true,
      icon: icon(allowOverlap ? 'check' : 'layers', 'w-4 h-4'),
      label: allowOverlap ? 'Überlappung wieder sperren' : 'Überlappung erlauben',
      sub: 'Standard: freie Stelle, ohne in die Mitte zu springen',
      keepOpen: true,
      onClick: () => {
        lay.allowOverlap = !allowOverlap;
        save();
        hooks.renderMain?.();
        reopen();
      }
    },
    { sep: true },
    ...(tabId === 'attributes' ? [{ iconHtml: true, icon: icon('plus', 'w-4 h-4'), label: 'Kraft / Fertigkeit ans Dashboard anpinnen…', onClick: () => openDashboardPinPicker(anchorEl) }] : []),
    { iconHtml: true, icon: icon('layoutGrid', 'w-4 h-4'), label: 'Widgets ein- oder ausblenden', onClick: () => openWidgetCatalogMenu(anchorEl, tabId) },
    resetAsk
      ? { iconHtml: true, icon: icon('alertTriangle', 'w-4 h-4'), label: 'Wirklich zurücksetzen?', danger: true, onClick: () => { UI.confirmResetTabLayout = ''; resetTabLayout(tabId); } }
      : { iconHtml: true, icon: icon('rotateCcw', 'w-4 h-4'), label: 'Layout zurücksetzen', keepOpen: true, onClick: () => { UI.confirmResetTabLayout = tabId; reopen(); } }
  ];
  openCtxMenu({
    key: `wg-sheet:${tabId}`,
    title: 'Bereichsoptionen',
    anchorEl,
    align: 'right',
    minWidth: 280,
    forceOpen,
    showClose: true,
    items
  });
}
export function renderTabWidgetBar(tabId, { label = '', extraLeftHtml = '', extraRightHtml = '', showCatalog = true } = {}) {
  const editOn = isLayoutEditMode();
  const extras = `${extraLeftHtml || ''}${extraRightHtml || ''}`;
  if (!editOn) {
    if (!extras) return '';
    return `<div class="wg-sheet-gear-row has-extras">${extraLeftHtml || ''}<span class="wg-sheet-gear-gap"></span>${extraRightHtml || ''}</div>`;
  }
  const gridCfg = getGridConfig(S);
  const lay = getTabLayout(tabId, S);
  const vis = lay.items.filter((x) => x.visible);
  const allView = vis.length > 0 && vis.every((x) => x.mode === 'view');
  const allEdit = vis.length > 0 && vis.every((x) => x.mode === 'edit');
  const layoutBar = `<div class="st-layout-bar" role="region" aria-label="Layout-Bearbeitung">
    <div class="st-layout-bar-left">
      ${icon('layoutGrid', 'w-3.5 h-3.5')}
      <span>Layout-Modus</span>
      <span class="st-layout-bar-hint hidden lg:inline">Titel ziehen · Ränder skalieren</span>
    </div>
    <div class="st-layout-bar-acts">
      <button type="button" data-action="wg-tab-mode" data-tab="${esc(tabId)}" data-mode="view" class="st-wg-btn px-2 ${allView ? 'is-active' : ''}" data-tip="Alle Widgets auf kompakte Spiel-Ansicht">${icon('eye', 'w-3.5 h-3.5')}<span>Ansicht</span></button>
      <button type="button" data-action="wg-tab-mode" data-tab="${esc(tabId)}" data-mode="edit" class="st-wg-btn px-2 ${allEdit ? 'is-active' : ''}" data-tip="Alle Widgets auf Bearbeiten aufklappen">${icon('edit', 'w-3.5 h-3.5')}<span>Bearb.</span></button>
      <button type="button" data-action="wg-grid-toggle" data-tab="${esc(tabId)}" class="st-wg-btn px-2 hidden lg:inline-flex ${gridCfg.showGrid ? 'is-active' : ''}" data-tip="Rasterlinien ein- oder ausblenden">${icon('grid', 'w-3.5 h-3.5')}<span>Raster</span></button>
      ${showCatalog ? `<button type="button" data-action="wg-catalog" data-tab="${esc(tabId)}" class="st-wg-btn px-2" data-tip="Widgets ein- oder ausblenden">${icon('plus', 'w-3.5 h-3.5')}<span>Widgets</span></button>` : ''}
      <button type="button" data-action="wg-sheet-menu" data-tab="${esc(tabId)}" aria-label="Bereichsoptionen" class="st-wg-btn px-2" data-tip="Rasterfeinheit, Überlappung &amp; Zurücksetzen">${icon('settings', 'w-3.5 h-3.5')}<span class="hidden sm:inline">Optionen</span></button>
      <button type="button" data-action="toggle-layout-edit" class="btn btn-pri h-[26px] py-0 px-2.5 text-[11px] font-bold">${icon('check', 'w-3.5 h-3.5')}<span>Fertig</span></button>
    </div>
  </div>`;
  if (!extras) return layoutBar;
  return `${layoutBar}<div class="wg-sheet-gear-row has-extras">${extraLeftHtml || ''}<span class="wg-sheet-gear-gap"></span>${extraRightHtml || ''}</div>`;
}

export function renderWidgetCtrlGroup(tabId, widgetId, { compactLabel = false } = {}) {
  const mode = getWidgetMode(tabId, widgetId, S);
  const isView = mode === 'view';
  const editOn = isLayoutEditMode();
  return `<div class="wg-ctrls inline-flex items-center gap-1 shrink-0">
    ${editOn ? `<span class="st-wg-grip hidden lg:inline-flex" aria-hidden="true" data-tip="Titel ziehen zum Verschieben">${icon('grip', 'w-3.5 h-3.5')}</span>` : ''}
    <button type="button" data-action="wg-toggle-mode" data-tab="${esc(tabId)}" data-wid="${esc(widgetId)}" aria-pressed="${isView ? 'true' : 'false'}" data-tip="${isView ? 'Auf Bearbeitung / Komplex aufklappen' : 'Auf Kompakt / Ansicht reduzieren'}" class="st-wg-btn ${compactLabel ? 'is-icon' : ''} ${isView ? 'is-active' : ''}">${icon(isView ? 'edit' : 'eye', 'w-3.5 h-3.5')}${compactLabel ? '' : `<span class="hidden md:inline">${isView ? 'Bearb.' : 'Kompakt'}</span>`}</button>
    ${editOn ? `<button type="button" data-action="wg-menu" data-tab="${esc(tabId)}" data-wid="${esc(widgetId)}" aria-haspopup="menu" aria-label="Widget-Optionen" data-tip="Breite, Ausrichtung, Höhe, Ausblenden" class="st-wg-btn is-icon">${icon('settings', 'w-3.5 h-3.5')}</button>` : ''}
  </div>`;
}

export function isWidgetCollapsed(tabId, widgetId, sheet = S) {
  if (!tabId || !widgetId) return false;
  if (tabId === 'equipment') {
    if (widgetId === 'eq_weapons') return Boolean(sheet?.equipSecMeta?.weapons?.collapsed);
    if (widgetId === 'eq_ammos') return Boolean(sheet?.equipSecMeta?.ammos?.collapsed);
    if (widgetId === 'eq_armors') return Boolean(sheet?.equipSecMeta?.armors?.collapsed);
    if (widgetId === 'eq_inventory') return Boolean(sheet?.equipSecMeta?.inventory?.collapsed);
    if (widgetId === 'eq_bio') return Boolean(UI.tab5?.bioSec);
    return false;
  }
  if (tabId === 'skills') {
    if (widgetId.startsWith('sk_sec:')) {
      const sid = widgetId.slice(7);
      const sec = (sheet?.skillSections || []).find(s => s && s.id === sid);
      return Boolean(sec?.collapsed);
    }
    return false;
  }
  if (tabId === 'powers') {
    if (widgetId.startsWith('pw_sec:')) {
      const sid = widgetId.slice(7);
      const sec = (sheet?.powerSections || []).find(s => s && s.id === sid);
      return Boolean(sec?.collapsed);
    }
    return false;
  }
  if (tabId === 'attributes') {
    const rawItems = sheet?.sheetLayout?.tabs?.attributes?.items;
    const rawIt = Array.isArray(rawItems) ? rawItems.find(x => x && x.id === widgetId) : null;
    if (isDashboardMergeableId(widgetId)) {
      return Boolean(rawIt?.collapsed);
    }
    const isCompact = rawIt?.mode === 'view';
    if (isCompact) return false;
    if (widgetId === 'status') {
      const v = UI.tab1?.status;
      if (v === true || v === false) return v;
      return Boolean(sheet?.statusCollapsed);
    }
    if (['prep', 'insp', 'res', 'sec', 'thresholds', 'move', 'hz', 'quick'].includes(widgetId)) {
      return UI.tab1?.[widgetId] === true;
    }
  }
  return false;
}

export function renderWidgetSlotWrap(tabId, item, innerHtml, { extraCls = '', collapsed = false } = {}) {
  const isPowersTab = tabId === 'powers';
  const span = clampWidgetSpan(item?.span || WG_COLS, 4);
  const colStart = clampWidgetColStart(item?.colStart || 0, span);
  const rowStart = clampWidgetRowStart(item?.rowStart || 0);
  const rowSpan = clampWidgetRowSpan(item?.rowSpan || 0);
  const height = isPowersTab ? 0 : clampWidgetHeight(item?.height || 0);
  const mode = item?.mode === 'view' ? 'view' : 'edit';
  const isCol = Boolean(collapsed || item?._collapsed);
  const styles = [`--wg-span:${span}`];
  if (colStart > 0) styles.push(`--wg-start:${colStart}`);
  if (rowStart > 0 && rowSpan > 0) {
    styles.push(`--wg-row:${rowStart}`);
    styles.push(`--wg-rows:${rowSpan}`);
  } else if (rowStart > 0) styles.push(`--wg-row:${rowStart}`);
  if (height > 0 && !isCol) styles.push(`--wg-h:${height}px`);
  const cls = [
    'wg-item',
    `wg-mode-${mode}`,
    colStart > 0 ? 'wg-has-start' : '',
    rowStart > 0 ? 'wg-has-row' : '',
    rowSpan > 0 ? 'wg-has-rows' : '',
    height > 0 && !isCol ? 'wg-has-h' : '',
    isCol ? 'wg-collapsed' : '',
    extraCls
  ].filter(Boolean).join(' ');
  const keyAttr = `${esc(tabId)}:${esc(item.id)}`;
  return `<div class="${cls}" data-wg-tab="${esc(tabId)}" data-wg-id="${esc(item.id)}" data-wg-span="${span}" data-wg-colstart="${colStart}" data-wg-rowstart="${rowStart}" data-wg-h="${isCol ? 0 : height}" style="${styles.join(';')}">
    ${innerHtml}
    <div class="wg-resize-x wg-resize-l" data-wg-resize-l="${keyAttr}" data-tip="Links ziehen: Breite &amp; Position anpassen / zentrieren (${span}/${WG_COLS} Spalten)" aria-hidden="true"></div>
    <div class="wg-resize-x wg-resize-r" data-wg-resize-r="${keyAttr}" data-tip="Rechts ziehen: Fensterbreite anpassen (${span}/${WG_COLS} Spalten)" aria-hidden="true"></div>
    ${isPowersTab ? '' : `<div class="wg-resize-b" data-wg-resize-b="${keyAttr}" data-tip="${height ? `Unten ziehen: Höhe ändern (${height} px) • Doppelklick = Auto` : 'Unten ziehen: Fensterhöhe anpassen • Doppelklick = Auto'}" aria-hidden="true"></div>`}
  </div>`;
}

function decorateTrackItems(tabId, items, layRef = null) {
  const lay = layRef || getTabLayout(tabId, S);
  const useTrack = Boolean(lay.trackRows) || items.some((it) => toInt(it.rowSpan, 0) > 0);
  if (!useTrack) {
    return {
      useTrack: false,
      items: items.map((it) => ({ ...it, _collapsed: isWidgetCollapsed(tabId, it.id, S) }))
    };
  }
  const rowPx = Math.max(8, getGridConfig(S).rowPx || 40);
  const colSpanRows = Math.max(1, Math.ceil(58 / rowPx));
  const out = items.map((it) => ({ ...it, _collapsed: isWidgetCollapsed(tabId, it.id, S) }));
  let cursor = 1;
  out.forEach((it) => {
    if (toInt(it.rowSpan, 0) > 0 && toInt(it.rowStart, 0) > 0) cursor = Math.max(cursor, it.rowStart + it.rowSpan);
  });
  out.forEach((it) => {
    if (toInt(it.rowSpan, 0) > 0 && toInt(it.rowStart, 0) > 0) return;
    const span = it.height > 0 ? Math.max(1, Math.round(it.height / rowPx)) : 6;
    it.rowStart = cursor;
    it.rowSpan = span;
    cursor += span;
  });
  const anyCollapsed = out.some((it) => it._collapsed);
  if (anyCollapsed) {
    const meta = out.map((it, idx) => {
      const sp = clampWidgetSpan(it.span || WG_COLS, 4);
      const c1 = sp >= WG_COLS ? 1 : Math.max(1, clampWidgetColStart(it.colStart || 0, sp) || 1);
      const c2 = Math.min(WG_COLS, c1 + sp - 1);
      const origRow = Math.max(1, toInt(it.rowStart, 1));
      const origSpan = Math.max(1, toInt(it.rowSpan, 1));
      const curSpan = it._collapsed ? Math.min(origSpan, colSpanRows) : origSpan;
      it.rowSpan = curSpan;
      const freed = Math.max(0, origSpan - curSpan);
      it._freed = freed;
      return { it, idx, c1, c2, origRow, origSpan, curSpan, freed };
    });
    const sorted = [...meta].sort((a, b) => (a.origRow - b.origRow) || (a.c1 - b.c1) || (a.idx - b.idx));
    const placed = [];
    sorted.forEach((m) => {
      let maxColFreed = 0;
      for (let c = m.c1; c <= m.c2; c++) {
        let colSum = 0;
        for (const o of sorted) {
          if (o !== m && o.it._collapsed && o.freed > 0 && (o.origRow + o.origSpan - 1) < m.origRow && c >= o.c1 && c <= o.c2) {
            colSum += o.freed;
          }
        }
        if (colSum > maxColFreed) maxColFreed = colSum;
      }
      let nextRow = m.origRow;
      if (maxColFreed > 0) {
        let minSafe = 1;
        placed.forEach((p) => {
          if (!(p.c2 < m.c1 || p.c1 > m.c2)) {
            minSafe = Math.max(minSafe, p.rowEnd + 1);
          }
        });
        nextRow = Math.max(minSafe, m.origRow - maxColFreed);
      }
      m.it.rowStart = nextRow;
      placed.push({ c1: m.c1, c2: m.c2, rowStart: nextRow, rowEnd: nextRow + m.curSpan - 1 });
    });
  }
  return { useTrack: true, items: out };
}
function invertCollapsedRowShift(tabId, lay, colStart, span, visualRow, excludeWid = '') {
  const vRow = clampWidgetRowStart(visualRow);
  const visItems = (lay?.items || []).filter((x) => x && x.visible !== false && x.id !== excludeWid);
  if (!visItems.some((it) => isWidgetCollapsed(tabId, it.id, S))) return vRow;
  const laid = decorateTrackItems(tabId, visItems, lay);
  if (!laid.useTrack) return vRow;
  const sp = clampWidgetSpan(span || WG_COLS, 4);
  const c1 = sp >= WG_COLS ? 1 : Math.max(1, clampWidgetColStart(colStart || 0, sp) || 1);
  const c2 = Math.min(WG_COLS, c1 + sp - 1);
  let maxColFreed = 0;
  for (let c = c1; c <= c2; c++) {
    let colSum = 0;
    for (const o of laid.items) {
      if (!o._collapsed || !(o._freed > 0)) continue;
      const osp = clampWidgetSpan(o.span || WG_COLS, 4);
      const oc1 = osp >= WG_COLS ? 1 : Math.max(1, clampWidgetColStart(o.colStart || 0, osp) || 1);
      const oc2 = Math.min(WG_COLS, oc1 + osp - 1);
      if (c < oc1 || c > oc2) continue;
      const oVisEnd = Math.max(1, toInt(o.rowStart, 1)) + Math.max(1, toInt(o.rowSpan, 1)) - 1;
      if (oVisEnd < vRow) colSum += o._freed;
    }
    if (colSum > maxColFreed) maxColFreed = colSum;
  }
  return clampWidgetRowStart(vRow + maxColFreed);
}
export function renderWidgetGrid(tabId, visibleItems, renderFn) {
  if (!visibleItems.length) {
    return `<div class="card text-center py-8 space-y-2.5 text-xs t-mut">
      <div class="font-bold text-sm text-acc">Alle Widgets in diesem Bereich sind derzeit ausgeblendet.</div>
      <div class="flex flex-wrap justify-center gap-2">
        <button type="button" data-action="wg-catalog" data-tab="${esc(tabId)}" class="btn btn-pri py-1.5 px-3 text-xs font-bold">${icon('layoutGrid', 'w-3.5 h-3.5')}<span>Widgets einblenden</span></button>
        <button type="button" data-action="wg-reset-ask" data-tab="${esc(tabId)}" class="btn py-1.5 px-3 text-xs font-semibold">${icon('rotateCcw', 'w-3.5 h-3.5')}<span>Standard-Layout</span></button>
      </div>
    </div>`;
  }
  const gridCfg = getGridConfig(S);
  const laid = decorateTrackItems(tabId, visibleItems);
  const editOn = isLayoutEditMode();
  const gridStyle = `--wg-vis-cols:${gridCfg.visCols};--wg-row-px:${gridCfg.rowPx}px`;
  const gridCls = `wg-grid${laid.useTrack ? ' wg-track' : ''}${gridCfg.showGrid ? ' wg-grid-visible' : ''}${editOn ? ' wg-edit-on' : ''}`;
  return `<div class="${gridCls}" data-wg-grid="${esc(tabId)}" style="${gridStyle}">${laid.items.map(item => {
    const html = renderFn(item);
    return html ? renderWidgetSlotWrap(tabId, item, html, { collapsed: item._collapsed }) : '';
  }).join('')}</div>`;
}

export function syncDynamicTrackRows(tabId = 'powers') {
  if (typeof document === 'undefined' || isMobileLayout() || window.innerWidth < 1024) return;
  const grid = document.querySelector(`.wg-grid.wg-track[data-wg-grid="${CSS.escape(tabId)}"]`);
  if (!grid) return;
  const cs = getComputedStyle(grid);
  const rowPx = Math.max(8, parseFloat(cs.getPropertyValue('--wg-row-px')) || getGridConfig(S).rowPx || 40);
  const els = [...grid.querySelectorAll(':scope > .wg-item')];
  if (!els.length) return;
  const entries = els.map((el, idx) => {
    const span = clampWidgetSpan(el.dataset.wgSpan || WG_COLS, 4);
    const savedCol = toInt(el.dataset.wgColstart, 0);
    const c1 = span >= WG_COLS ? 1 : Math.max(1, savedCol || 1);
    const c2 = Math.min(WG_COLS, c1 + span - 1);
    const origRow = Math.max(1, toInt(el.dataset.wgRowstart, 1));
    const child = el.firstElementChild;
    const natH = Math.max(child ? Math.max(child.scrollHeight || 0, child.offsetHeight || 0) : (el.scrollHeight || 0), rowPx);
    const padB = parseFloat(getComputedStyle(el).paddingBottom) || 6;
    const rows = Math.max(1, Math.ceil((natH + padB + 4) / rowPx));
    return { el, idx, c1, c2, origRow, rows };
  });
  entries.sort((a, b) => (a.origRow - b.origRow) || (a.c1 - b.c1) || (a.idx - b.idx));
  const placed = [];
  entries.forEach((m) => {
    let rStart = m.origRow;
    placed.forEach((p) => {
      if (!(p.c2 < m.c1 || p.c1 > m.c2) && p.rowEnd >= rStart) {
        rStart = p.rowEnd + 1;
      }
    });
    m.el.style.setProperty('--wg-row', String(rStart));
    m.el.style.setProperty('--wg-rows', String(m.rows));
    m.el.classList.add('wg-has-row', 'wg-has-rows');
    placed.push({ c1: m.c1, c2: m.c2, rowStart: rStart, rowEnd: rStart + m.rows - 1 });
  });
}

// --- Freies 2D-Grid-Snapping per Pointer-Drag & Drop + 3-Wege Pointer-Resize ---
let _dragState = null;

export function isWgDragging() {
  return Boolean(_dragState);
}
export function handleWgDragStart() { return false; }
export function handleWgDragOver() { return false; }
export function handleWgDrop() { return false; }
export function handleWgDragEnd() {}

function trackMetrics(grid) {
  const rect = grid.getBoundingClientRect();
  const cs = getComputedStyle(grid);
  const rowPx = Math.max(8, parseFloat(cs.getPropertyValue('--wg-row-px')) || getGridConfig(S).rowPx || 40);
  const gap = parseFloat(cs.columnGap) || 0;
  const colPitch = Math.max(8, (rect.width - gap * (WG_COLS - 1)) / WG_COLS);
  const colW = Math.max(8, rect.width / WG_COLS);
  return { rect, rowPx, gap, colPitch, colW };
}
function itemTrackBox(el, m) {
  const id = el.dataset.wgId || '';
  const r = el.getBoundingClientRect();
  const span = clampWidgetSpan(el.dataset.wgSpan || WG_COLS, 4);
  const savedCol = toInt(el.dataset.wgColstart, 0);
  const stepX = Math.max(8, (m.colPitch || m.colW) + (m.gap || 0));
  const colStart = savedCol > 0
    ? savedCol
    : Math.max(1, Math.min(WG_COLS - span + 1, Math.round((r.left - m.rect.left) / stepX) + 1));
  const top = Math.max(0, r.top - m.rect.top);
  const rowStart = Math.max(1, Math.round(top / m.rowPx) + 1);
  const rowSpan = Math.max(1, Math.min(120, Math.ceil(Math.max(m.rowPx, r.height - 2) / m.rowPx)));
  return {
    id,
    span,
    colStart,
    colEnd: Math.min(WG_COLS, colStart + span - 1),
    rowStart,
    rowSpan,
    rowEnd: rowStart + rowSpan - 1,
    top,
    height: r.height
  };
}
function tracksOverlap(a, b) {
  if (!a || !b) return false;
  if (a.colEnd < b.colStart || a.colStart > b.colEnd) return false;
  return !(a.rowEnd < b.rowStart || a.rowStart > b.rowEnd);
}
function nearestFreeRow(boxes, colStart, span, rowSpan, preferRow) {
  const colEnd = Math.min(WG_COLS, colStart + span - 1);
  const prefer = Math.max(1, preferRow);
  const freeAt = (row) => !boxes.some((b) => tracksOverlap({ colStart, colEnd, rowStart: row, rowEnd: row + rowSpan - 1 }, b));
  if (freeAt(prefer)) return prefer;
  for (let d = 1; d < 80; d++) {
    if (prefer - d >= 1 && freeAt(prefer - d)) return prefer - d;
    if (freeAt(prefer + d)) return prefer + d;
  }
  return prefer;
}
function nearestFreeCell(boxes, preferCol, span, rowSpan, preferRow) {
  const maxCol = Math.max(1, WG_COLS - span + 1);
  const prefer = Math.max(1, Math.min(maxCol, preferCol));
  let best = null;
  for (let cd = 0; cd < WG_COLS; cd++) {
    const cols = cd === 0 ? [prefer] : [prefer - cd, prefer + cd];
    for (const col of cols) {
      if (col < 1 || col > maxCol) continue;
      const row = nearestFreeRow(boxes, col, span, rowSpan, preferRow);
      const dist = Math.abs(row - preferRow) + Math.abs(col - prefer) * 3;
      if (!best || dist < best.dist) best = { col, row, dist };
    }
    if (best && best.dist === 0) return best;
  }
  return best || { col: prefer, row: Math.max(1, preferRow) };
}
function freezeOtherTrackBoxes(tabId, lay, others) {
  const placed = [];
  (Array.isArray(others) ? others : []).forEach((bx) => {
    const it = lay.items.find((x) => x && x.id === bx.id);
    if (!it) return;
    if (it.rowSpan > 0 && it.rowStart > 0) {
      if (!it.height && !isWidgetCollapsed(tabId, it.id, S)) {
        it.rowSpan = clampWidgetRowSpan(bx.rowSpan);
      }
      const sp = clampWidgetSpan(it.span || WG_COLS, 4);
      const c1 = sp >= WG_COLS ? 1 : Math.max(1, clampWidgetColStart(it.colStart || 0, sp) || 1);
      const c2 = Math.min(WG_COLS, c1 + sp - 1);
      placed.push({ c1, c2, rowStart: it.rowStart, rowEnd: it.rowStart + it.rowSpan - 1 });
    }
  });
  const toFreeze = (Array.isArray(others) ? others : [])
    .map((bx) => ({ bx, it: lay.items.find((x) => x && x.id === bx.id) }))
    .filter(({ it }) => it && !(it.rowSpan > 0 && it.rowStart > 0))
    .sort((a, b) => (a.bx.rowStart - b.bx.rowStart) || (a.bx.colStart - b.bx.colStart));
  toFreeze.forEach(({ bx, it }) => {
    const sp = clampWidgetSpan(it.span || WG_COLS, 4);
    const colStart = sp >= WG_COLS ? 0 : clampWidgetColStart(bx.colStart, sp);
    const c1 = sp >= WG_COLS ? 1 : Math.max(1, colStart || 1);
    const c2 = Math.min(WG_COLS, c1 + sp - 1);
    const rSpan = clampWidgetRowSpan(bx.rowSpan);
    let rStart = clampWidgetRowStart(bx.rowStart);
    for (const p of placed) {
      if (!(p.c2 < c1 || p.c1 > c2) && p.rowStart <= rStart && p.rowEnd >= rStart) {
        rStart = p.rowEnd + 1;
      }
    }
    it.colStart = colStart;
    it.rowStart = rStart;
    it.rowSpan = rSpan;
    placed.push({ c1, c2, rowStart: rStart, rowEnd: rStart + rSpan - 1 });
  });
}
function commitDrop(tabId, wid, snapCol, snapRow, rowSpan, others) {
  const lay = getTabLayout(tabId, S);
  const moved = lay.items.find((x) => x.id === wid);
  if (!moved) return;
  lay.trackRows = true;
  lay.freeGrid = true;
  freezeOtherTrackBoxes(tabId, lay, others);
  const nextColStart = moved.span >= WG_COLS ? 0 : clampWidgetColStart(snapCol, moved.span);
  moved.colStart = nextColStart;
  moved.rowStart = invertCollapsedRowShift(tabId, lay, nextColStart || 1, moved.span || WG_COLS, snapRow, wid);
  if (!(isWidgetCollapsed(tabId, wid, S) && moved.rowSpan > 0)) {
    moved.rowSpan = clampWidgetRowSpan(rowSpan);
  }
  syncEqSecOrderFromLayout(tabId);
  save();
  hooks.renderMain?.();
}
function commitTrackPlacement(tabId, wid, snapCol, snapRow, rowSpan, others, origin, swapId) {
  const lay = getTabLayout(tabId, S);
  const moved = lay.items.find((x) => x.id === wid);
  if (!moved) return;
  lay.trackRows = true;
  others.forEach((bx) => {
    const it = lay.items.find((x) => x.id === bx.id);
    if (!it) return;
    it.rowStart = clampWidgetRowStart(bx.rowStart);
    it.rowSpan = clampWidgetRowSpan(bx.rowSpan);
    it.colStart = it.span >= WG_COLS ? 0 : clampWidgetColStart(bx.colStart, it.span);
  });
  if (swapId) {
    const target = lay.items.find((x) => x.id === swapId);
    const hit = others.find((b) => b.id === swapId);
    if (target && hit && origin) {
      moved.rowStart = clampWidgetRowStart(hit.rowStart);
      moved.colStart = clampWidgetColStart(hit.colStart, moved.span);
      moved.rowSpan = clampWidgetRowSpan(rowSpan);
      target.rowStart = clampWidgetRowStart(origin.rowStart);
      target.colStart = target.span >= WG_COLS ? 0 : clampWidgetColStart(origin.colStart, target.span);
      target.rowSpan = clampWidgetRowSpan(hit.rowSpan);
      syncEqSecOrderFromLayout(tabId);
      save();
      hooks.renderMain?.();
      return;
    }
  }
  moved.colStart = moved.span >= WG_COLS ? 0 : clampWidgetColStart(snapCol, moved.span);
  moved.rowStart = clampWidgetRowStart(snapRow);
  moved.rowSpan = clampWidgetRowSpan(rowSpan);
  syncEqSecOrderFromLayout(tabId);
  save();
  hooks.renderMain?.();
}
function handleDashGroupRowDragPointerDown(e) {
  if (!isLayoutEditMode() || e.button > 0 || e.pointerType === 'touch' || isMobileLayout()) return false;
  if (e.target?.closest?.('button,a,input,select,textarea,label,[data-action],[contenteditable="true"],.wg-resize-x,.wg-resize-b')) return false;
  const handle = e.target?.closest?.('[data-dash-grp-drag="1"]');
  if (!handle) return false;
  const sourceGroupWid = String(handle.dataset.grpid || '');
  const kind = String(handle.dataset.kind || '');
  const id = String(handle.dataset.id || '');
  const rowTitle = String(handle.dataset.title || '').trim() || 'Eintrag';
  const rowEl = handle.closest('.dash-grp-row');
  const wgItem = handle.closest('.wg-item');
  const grid = wgItem?.closest('.wg-grid');
  if (!sourceGroupWid || !kind || !id || !rowEl || !wgItem || !grid) return false;
  if (String(grid.dataset.wgGrid || '') !== 'attributes' || !isDashboardGroupId(sourceGroupWid)) return false;
  const srcGrpItem = getWidgetItem('attributes', sourceGroupWid, S);
  if (!srcGrpItem) return false;

  e.preventDefault();
  e.stopPropagation();

  const defs = getTabWidgetDefs('attributes', S);
  const defById = new Map(defs.map((d) => [d.id, d]));
  const metrics = trackMetrics(grid);
  const allBoxes = [...grid.querySelectorAll(':scope > .wg-item')].map((el) => itemTrackBox(el, metrics)).filter((b) => b.id);
  const sourceEntryCount = getValidGroupEntries(srcGrpItem, S).length;
  const overlapBoxes = sourceEntryCount <= 1 ? allBoxes.filter((b) => b.id !== sourceGroupWid) : allBoxes;
  const rowEls = [...wgItem.querySelectorAll('.dash-grp-row')];
  const fromIdx = rowEls.indexOf(rowEl);
  const mergeCandidates = [...grid.querySelectorAll(':scope > .wg-item')]
    .filter((el) => {
      const cid = String(el.dataset.wgId || '');
      return cid && cid !== sourceGroupWid && isDashboardMergeableId(cid);
    })
    .map((el) => ({ id: String(el.dataset.wgId || ''), el }));

  const extractSpan = 8;
  const extractRowSpan = 4;
  const kindIcon = kind === 'skill' ? '🎯' : (kind === 'augment' ? '🔸' : '✨');

  let ghost = null;
  let ghostBadge = null;
  let floatCard = null;
  let floatSub = null;
  let mounted = false;
  let scrollRaf = 0;
  let lastClientY = e.clientY;
  let curMode = 'none';
  let curMergeTargetId = '';
  let curMergeEl = null;
  let curReorderEl = null;
  let curReorderToIdx = -1;
  let curSnapCol = 1;
  let curSnapRow = 1;
  let curBlocked = false;

  const clearMergeHighlight = () => {
    if (curMergeEl) {
      curMergeEl.classList.remove('wg-merge-target');
      curMergeEl = null;
    }
    curMergeTargetId = '';
  };
  const clearReorderHighlight = () => {
    if (curReorderEl) {
      curReorderEl.classList.remove('is-drop-before', 'is-drop-after');
      curReorderEl = null;
    }
    curReorderToIdx = -1;
  };
  const tickAutoScroll = () => {
    if (!_dragState) return;
    const edge = 76;
    if (lastClientY < edge) window.scrollBy(0, -12);
    else if (lastClientY > window.innerHeight - edge) window.scrollBy(0, 12);
    scrollRaf = requestAnimationFrame(tickAutoScroll);
  };
  const mountDragUi = () => {
    if (mounted) return;
    mounted = true;
    ghost = document.createElement('div');
    ghost.className = 'wg-snap-ghost is-live';
    ghost.innerHTML = `<div class="wg-snap-badge"></div>`;
    ghostBadge = ghost.querySelector('.wg-snap-badge');
    grid.appendChild(ghost);
    floatCard = document.createElement('div');
    floatCard.className = 'wg-drag-float';
    floatCard.innerHTML = `<span>⠿ ${kindIcon} ${esc(rowTitle)}</span><small>🔓 Herauslösen</small>`;
    floatSub = floatCard.querySelector('small');
    floatCard.style.maxWidth = '320px';
    document.body.appendChild(floatCard);
    grid.classList.add('wg-grid-dragging');
    rowEl.classList.add('is-dragging');
    scrollRaf = requestAnimationFrame(tickAutoScroll);
  };

  const updateTarget = (clientX, clientY) => {
    lastClientY = clientY;
    if (!mounted) return;
    floatCard.style.left = `${Math.round(clientX + 14)}px`;
    floatCard.style.top = `${Math.round(clientY - 14)}px`;
    const gRect = grid.getBoundingClientRect();

    // 1) Prüfen, ob über einem anderen zusammenlegbaren Widget/Gruppe
    let hitCand = null;
    for (const c of mergeCandidates) {
      const cr = c.el.getBoundingClientRect();
      if (clientX >= cr.left && clientX <= cr.right && clientY >= cr.top && clientY <= cr.bottom) {
        hitCand = { ...c, rect: cr };
        break;
      }
    }
    if (hitCand) {
      clearReorderHighlight();
      if (curMergeEl && curMergeEl !== hitCand.el) curMergeEl.classList.remove('wg-merge-target');
      curMergeEl = hitCand.el;
      curMergeEl.classList.add('wg-merge-target');
      curMergeTargetId = hitCand.id;
      curMode = 'merge';
      curBlocked = false;
      ghost.style.display = '';
      ghost.style.left = `${Math.round(hitCand.rect.left - gRect.left)}px`;
      ghost.style.top = `${Math.round(hitCand.rect.top - gRect.top)}px`;
      ghost.style.width = `${Math.round(hitCand.rect.width)}px`;
      ghost.style.height = `${Math.round(hitCand.rect.height)}px`;
      ghost.classList.remove('is-blocked', 'is-insert');
      ghost.classList.add('is-merge');
      const tTitle = defById.get(hitCand.id)?.title || 'Gruppe';
      ghostBadge.textContent = isDashboardGroupId(hitCand.id)
        ? `📂 In „${tTitle}“ ablegen`
        : `📂 Mit „${tTitle}“ zu Gruppe zusammenlegen`;
      floatSub.textContent = '📂 Ablegen';
      return;
    }

    clearMergeHighlight();
    ghost.classList.remove('is-merge');

    // 2) Prüfen, ob noch innerhalb des eigenen Gruppen-Widgets (Umsortieren)
    const srcRect = wgItem.getBoundingClientRect();
    if (clientX >= srcRect.left && clientX <= srcRect.right && clientY >= srcRect.top && clientY <= srcRect.bottom) {
      ghost.style.display = 'none';
      if (rowEls.length > 1 && fromIdx >= 0) {
        let targetIdx = -1;
        let isAfter = false;
        let bestDist = Infinity;
        rowEls.forEach((rEl, idx) => {
          const rr = rEl.getBoundingClientRect();
          const mid = rr.top + rr.height / 2;
          const dist = Math.abs(clientY - mid);
          if (dist < bestDist) {
            bestDist = dist;
            targetIdx = idx;
            isAfter = clientY > mid;
          }
        });
        if (targetIdx >= 0) {
          const insertBeforeIdx = targetIdx + (isAfter ? 1 : 0);
          const toIdx = fromIdx < insertBeforeIdx ? insertBeforeIdx - 1 : insertBeforeIdx;
          if (toIdx !== fromIdx) {
            clearReorderHighlight();
            curReorderEl = rowEls[targetIdx];
            curReorderEl.classList.add(isAfter ? 'is-drop-after' : 'is-drop-before');
            curReorderToIdx = toIdx;
            curMode = 'reorder';
            curBlocked = false;
            floatSub.textContent = '↕ Umsortieren';
            return;
          }
        }
      }
      clearReorderHighlight();
      curMode = 'none';
      curBlocked = false;
      floatSub.textContent = 'Nach außen ziehen';
      return;
    }

    // 3) Außerhalb der Gruppe -> als eigenes Mini-Widget aufs Dashboard-Grid herauslösen
    clearReorderHighlight();
    ghost.style.display = '';
    const rowPx = Math.max(8, parseFloat(getComputedStyle(grid).getPropertyValue('--wg-row-px')) || metrics.rowPx);
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    const colPitch = Math.max(8, (gRect.width - gap * (WG_COLS - 1)) / WG_COLS);
    const maxStart = Math.max(1, WG_COLS - extractSpan + 1);
    const estW = extractSpan * colPitch + Math.max(0, extractSpan - 1) * gap;
    const relLeft = clientX - gRect.left - estW / 2;
    const snapCol = Math.max(1, Math.min(maxStart, Math.round(relLeft / (colPitch + gap) + 1)));
    const relTop = clientY - gRect.top - (extractRowSpan * rowPx) / 2;
    const rawRow = Math.max(1, Math.min(400, Math.round(relTop / rowPx) + 1));
    const allowOverlap = layoutPrefs().allowOverlap;
    const overlapsAt = (col, row) => overlapBoxes.some((b) => tracksOverlap({ colStart: col, colEnd: col + extractSpan - 1, rowStart: row, rowEnd: row + extractRowSpan - 1 }, b));
    let placeCol = snapCol;
    let placeRow = rawRow;
    let blocked = false;
    if (!allowOverlap && overlapsAt(snapCol, rawRow)) {
      let cleared = false;
      for (let dc = 1; dc <= 2 && !cleared; dc++) {
        if (snapCol + dc <= maxStart && !overlapsAt(snapCol + dc, rawRow)) { placeCol = snapCol + dc; cleared = true; }
        else if (snapCol - dc >= 1 && !overlapsAt(snapCol - dc, rawRow)) { placeCol = snapCol - dc; cleared = true; }
      }
      for (let dr = 1; dr <= 3 && !cleared; dr++) {
        if (rawRow - dr >= 1 && !overlapsAt(snapCol, rawRow - dr)) { placeRow = rawRow - dr; cleared = true; }
        else if (!overlapsAt(snapCol, rawRow + dr)) { placeRow = rawRow + dr; cleared = true; }
      }
      if (!cleared) blocked = true;
    }
    const endCol = placeCol + extractSpan - 1;
    curMode = 'extract';
    curBlocked = blocked;
    curSnapCol = placeCol;
    curSnapRow = placeRow;
    ghost.style.left = `${Math.round((placeCol - 1) * (colPitch + gap))}px`;
    ghost.style.width = `${Math.round(estW)}px`;
    ghost.style.top = `${Math.round((placeRow - 1) * rowPx)}px`;
    ghost.style.height = `${Math.round(extractRowSpan * rowPx)}px`;
    ghost.classList.toggle('is-blocked', blocked);
    ghost.classList.toggle('is-insert', !blocked);
    ghostBadge.textContent = blocked
      ? '⚠️ Belegt – auf freie Stelle ziehen'
      : `🔓 Herauslösen · Spalte ${placeCol}–${endCol} · Zeile ${placeRow}`;
    floatSub.textContent = blocked ? 'Belegt' : '🔓 Herauslösen';
  };

  _dragState = { tabId: 'attributes', wid: sourceGroupWid, startX: e.clientX, startY: e.clientY, moved: false };
  const onMove = (ev) => {
    if (!_dragState) return;
    if (!_dragState.moved && (Math.abs(ev.clientX - _dragState.startX) > 4 || Math.abs(ev.clientY - _dragState.startY) > 4)) {
      _dragState.moved = true;
      mountDragUi();
    }
    if (_dragState.moved) updateTarget(ev.clientX, ev.clientY);
  };
  const onUp = () => {
    cancelAnimationFrame(scrollRaf);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    const st = _dragState;
    const mode = curMode;
    const mergeId = curMergeTargetId;
    const reorderIdx = curReorderToIdx;
    const snapCol = curSnapCol;
    const snapRow = curSnapRow;
    const blocked = curBlocked;
    clearMergeHighlight();
    clearReorderHighlight();
    _dragState = null;
    if (mounted) {
      grid.classList.remove('wg-grid-dragging');
      rowEl.classList.remove('is-dragging');
      ghost?.remove();
      floatCard?.remove();
    }
    if (!st || !st.moved) return;
    if (mode === 'merge' && mergeId) {
      transferDashboardGroupEntry(sourceGroupWid, kind, id, mergeId);
    } else if (mode === 'reorder' && reorderIdx >= 0) {
      reorderDashboardGroupEntry(sourceGroupWid, kind, id, reorderIdx);
    } else if (mode === 'extract' && !blocked) {
      extractDashboardGroupEntryAt(sourceGroupWid, kind, id, { snapCol, snapRow, span: extractSpan, rowSpan: extractRowSpan, others: allBoxes });
    } else if (mode === 'extract' && blocked) {
      toast('Platz ist belegt. Zieh auf eine freie Stelle oder erlaube Überlappung im Zahnrad.');
    }
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  return true;
}

export function handleWgDragPointerDown(e) {
  if (!isLayoutEditMode()) return false;
  if (handleDashGroupRowDragPointerDown(e)) return true;
  if (e.button > 0 || e.pointerType === 'touch' || isMobileLayout()) return false;
  if (e.target?.closest?.('button,a,input,select,textarea,label,[data-action],[contenteditable="true"],.wg-resize-x,.wg-resize-b')) return false;
  const heading = e.target?.closest?.('h2, h3, h4');
  let wgItem = null;
  if (heading) {
    const item = heading.closest('.wg-item');
    let node = heading.parentElement;
    while (item && node && node !== item) {
      const ctrls = node.querySelector('.wg-ctrls');
      if (ctrls && (ctrls.parentElement === node || ctrls.parentElement?.parentElement === node)) {
        wgItem = item;
        break;
      }
      node = node.parentElement;
    }
  }
  if (!wgItem) return false;
  const tabId = String(wgItem.dataset.wgTab || '');
  const wid = String(wgItem.dataset.wgId || '');
  if (!tabId || !wid) return false;
  const grid = wgItem.closest('.wg-grid');
  const item = getWidgetItem(tabId, wid, S);
  if (!grid || !item) return false;
  e.preventDefault();
  e.stopPropagation();
  const gridCfg = getGridConfig(S);
  const defs = getTabWidgetDefs(tabId, S);
  const defById = new Map(defs.map((d) => [d.id, d]));
  const metrics = trackMetrics(grid);
  const itemRect = wgItem.getBoundingClientRect();
  const span = clampWidgetSpan(item.span || WG_COLS, 4);
  const grabOffsetX = e.clientX - itemRect.left;
  const grabOffsetY = e.clientY - itemRect.top;
  const allBoxes = [...grid.querySelectorAll(':scope > .wg-item')].map((el) => itemTrackBox(el, metrics)).filter((b) => b.id);
  const origin = allBoxes.find((b) => b.id === wid) || itemTrackBox(wgItem, metrics);
  const others = allBoxes.filter((b) => b.id !== wid);
  const rowSpan = Math.max(1, origin.rowSpan || 1);
  const ghost = document.createElement('div');
  ghost.className = 'wg-snap-ghost is-live';
  ghost.innerHTML = `<div class="wg-snap-badge"></div>`;
  const ghostBadge = ghost.querySelector('.wg-snap-badge');
  grid.appendChild(ghost);
  const floatCard = document.createElement('div');
  floatCard.className = 'wg-drag-float';
  const titleTxt = defById.get(wid)?.title || 'Widget';
  floatCard.innerHTML = `<span>⠿ ${esc(titleTxt)}</span><small>${span}/${WG_COLS}</small>`;
  floatCard.style.width = `${Math.min(320, Math.max(150, itemRect.width * 0.45))}px`;
  document.body.appendChild(floatCard);
  grid.classList.add('wg-grid-dragging');
  wgItem.classList.add('wg-dragging');
  const canMerge = tabId === 'attributes' && isDashboardMergeableId(wid);
  const mergeCandidates = canMerge
    ? [...grid.querySelectorAll(':scope > .wg-item')]
        .filter((el) => {
          const cid = String(el.dataset.wgId || '');
          return cid && cid !== wid && isDashboardMergeableId(cid);
        })
        .map((el) => ({ id: String(el.dataset.wgId || ''), el }))
    : [];
  let curSnapCol = origin.colStart || 1;
  let curSnapRow = origin.rowStart || 1;
  let curBlocked = false;
  let curMergeTargetId = '';
  let curMergeEl = null;
  let scrollRaf = 0;
  let lastClientY = e.clientY;
  const clearMergeHighlight = () => {
    if (curMergeEl) {
      curMergeEl.classList.remove('wg-merge-target');
      curMergeEl = null;
    }
    curMergeTargetId = '';
  };
  const updateGhost = (clientX, clientY) => {
    lastClientY = clientY;
    floatCard.style.left = `${Math.round(clientX + 14)}px`;
    floatCard.style.top = `${Math.round(clientY - 14)}px`;
    const gRect = grid.getBoundingClientRect();
    if (canMerge && mergeCandidates.length) {
      let hitCand = null;
      for (const c of mergeCandidates) {
        const cr = c.el.getBoundingClientRect();
        if (clientX >= cr.left && clientX <= cr.right && clientY >= cr.top && clientY <= cr.bottom) {
          hitCand = { ...c, rect: cr };
          break;
        }
      }
      if (hitCand) {
        if (curMergeEl && curMergeEl !== hitCand.el) curMergeEl.classList.remove('wg-merge-target');
        curMergeEl = hitCand.el;
        curMergeEl.classList.add('wg-merge-target');
        curMergeTargetId = hitCand.id;
        curBlocked = false;
        ghost.style.left = `${Math.round(hitCand.rect.left - gRect.left)}px`;
        ghost.style.top = `${Math.round(hitCand.rect.top - gRect.top)}px`;
        ghost.style.width = `${Math.round(hitCand.rect.width)}px`;
        ghost.style.height = `${Math.round(hitCand.rect.height)}px`;
        ghost.classList.remove('is-blocked', 'is-insert');
        ghost.classList.add('is-merge');
        const tTitle = defById.get(hitCand.id)?.title || 'Gruppe';
        ghostBadge.textContent = isDashboardGroupId(hitCand.id)
          ? `📂 In „${tTitle}“ zusammenlegen`
          : `📂 Mit „${tTitle}“ zu Gruppe zusammenlegen`;
        return;
      }
    }
    clearMergeHighlight();
    ghost.classList.remove('is-merge');
    const rowPx = Math.max(8, parseFloat(getComputedStyle(grid).getPropertyValue('--wg-row-px')) || metrics.rowPx);
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    const colPitch = Math.max(8, (gRect.width - gap * (WG_COLS - 1)) / WG_COLS);
    const maxStart = Math.max(1, WG_COLS - span + 1);
    const relLeft = clientX - gRect.left - grabOffsetX;
    const rawCol = relLeft / (colPitch + gap) + 1;
    const snapCol = Math.max(1, Math.min(maxStart, Math.round(rawCol)));
    const relTop = clientY - gRect.top - grabOffsetY;
    const rawRow = Math.max(1, Math.min(400, Math.round(relTop / rowPx) + 1));
    const allowOverlap = layoutPrefs().allowOverlap;
    const overlapsAt = (col, row) => others.some((b) => tracksOverlap({ colStart: col, colEnd: col + span - 1, rowStart: row, rowEnd: row + rowSpan - 1 }, b));
    let placeCol = snapCol;
    let placeRow = rawRow;
    let blocked = false;
    if (!allowOverlap && overlapsAt(snapCol, rawRow)) {
      let cleared = false;
      for (let dc = 1; dc <= 2 && !cleared; dc++) {
        if (snapCol + dc <= maxStart && !overlapsAt(snapCol + dc, rawRow)) { placeCol = snapCol + dc; cleared = true; }
        else if (snapCol - dc >= 1 && !overlapsAt(snapCol - dc, rawRow)) { placeCol = snapCol - dc; cleared = true; }
      }
      for (let dr = 1; dr <= 2 && !cleared; dr++) {
        if (rawRow - dr >= 1 && !overlapsAt(snapCol, rawRow - dr)) { placeRow = rawRow - dr; cleared = true; }
        else if (!overlapsAt(snapCol, rawRow + dr)) { placeRow = rawRow + dr; cleared = true; }
      }
      if (!cleared) blocked = true;
    }
    const endCol = placeCol + span - 1;
    curBlocked = blocked;
    curSnapCol = placeCol;
    curSnapRow = placeRow;
    ghost.style.left = `${Math.round((placeCol - 1) * (colPitch + gap))}px`;
    ghost.style.width = `${Math.round(span * colPitch + Math.max(0, span - 1) * gap)}px`;
    ghost.style.top = `${Math.round((placeRow - 1) * rowPx)}px`;
    ghost.style.height = `${Math.round(rowSpan * rowPx)}px`;
    ghost.classList.toggle('is-blocked', blocked);
    ghost.classList.toggle('is-insert', !blocked);
    ghostBadge.textContent = blocked
      ? '⚠️ Belegt – freie Stelle oder Überlappung im Zahnrad'
      : `✓ Spalte ${placeCol}–${endCol} · Zeile ${placeRow}`;
  };
  const tickAutoScroll = () => {
    if (!_dragState) return;
    const edge = 76;
    if (lastClientY < edge) window.scrollBy(0, -12);
    else if (lastClientY > window.innerHeight - edge) window.scrollBy(0, 12);
    scrollRaf = requestAnimationFrame(tickAutoScroll);
  };
  _dragState = { tabId, wid, startX: e.clientX, startY: e.clientY, moved: false };
  updateGhost(e.clientX, e.clientY);
  scrollRaf = requestAnimationFrame(tickAutoScroll);
  const onMove = (ev) => {
    if (!_dragState) return;
    if (Math.abs(ev.clientX - _dragState.startX) > 4 || Math.abs(ev.clientY - _dragState.startY) > 4) _dragState.moved = true;
    updateGhost(ev.clientX, ev.clientY);
  };
  const onUp = () => {
    cancelAnimationFrame(scrollRaf);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    const st = _dragState;
    const mergeId = curMergeTargetId;
    clearMergeHighlight();
    _dragState = null;
    grid.classList.remove('wg-grid-dragging');
    wgItem.classList.remove('wg-dragging');
    ghost.remove();
    floatCard.remove();
    if (st && st.moved && mergeId) {
      mergeDashboardPins(wid, mergeId);
    } else if (st && st.moved && !curBlocked) {
      commitDrop(tabId, wid, curSnapCol, curSnapRow, rowSpan, others);
    } else if (st && st.moved && curBlocked) {
      toast('Platz ist belegt. Zieh auf eine freie Stelle oder erlaube Überlappung im Zahnrad.');
    }
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  return true;
}

let _resizeState = null;
let _lastBottomTap = { key: '', ts: 0 };


function formatResizeBadge(span, colStart) {
  const pct = Math.round((span / WG_COLS) * 100);
  if (colStart > 0) {
    const endCol = colStart + span - 1;
    const leftGap = colStart - 1;
    const rightGap = WG_COLS - endCol;
    const centered = leftGap === rightGap ? ' • ↔ Zentriert' : '';
    return `Spalte ${colStart}–${endCol} • ${span}/${WG_COLS} (${pct}%)${centered}`;
  }
  return `${span}/${WG_COLS} Spalten (${pct}%)`;
}

export function handleWgResizePointerDown(e) {
  if (!isLayoutEditMode()) return false;
  const gripL = e.target?.closest?.('[data-wg-resize-l]');
  const gripR = e.target?.closest?.('[data-wg-resize-r], [data-wg-resize]');
  const gripB = e.target?.closest?.('[data-wg-resize-b]');
  const grip = gripL || gripR || gripB;
  if (!grip || e.button > 0 || e.pointerType === 'touch' || isMobileLayout()) return false;

  const axis = gripB ? 'b' : (gripL ? 'l' : 'r');
  const raw = String(grip.dataset.wgResizeL || grip.dataset.wgResizeR || grip.dataset.wgResizeB || grip.dataset.wgResize || '');
  const idx = raw.indexOf(':');
  if (idx < 0) return false;
  const tabId = raw.slice(0, idx);
  const wid = raw.slice(idx + 1);
  if (axis === 'b' && tabId === 'powers') return false;
  const wgItem = grip.closest('.wg-item');
  const grid = grip.closest('.wg-grid');
  if (!wgItem || !grid) return false;
  const def = getTabWidgetDefs(tabId, S).find(d => d.id === wid);
  const item = getWidgetItem(tabId, wid, S);
  if (!item) return false;

  e.preventDefault();
  e.stopPropagation();

  if (axis === 'b') {
    const now = Date.now();
    const tapKey = `${tabId}:${wid}`;
    if (_lastBottomTap.key === tapKey && (now - _lastBottomTap.ts) < 340) {
      _lastBottomTap = { key: '', ts: 0 };
      if (item.height) {
        setWidgetHeight(tabId, wid, 0);
        toast('↕️ Fensterhöhe auf Automatisch zurückgesetzt.');
      }
      return true;
    }
    _lastBottomTap = { key: tapKey, ts: now };
  }

  const gridCfg = getGridConfig(S);
  const gridRect = grid.getBoundingClientRect();
  const itemRect = wgItem.getBoundingClientRect();
  const colW = Math.max(16, gridRect.width / WG_COLS);
  const startSpan = clampWidgetSpan(item.span || WG_COLS, def?.minSpan || 4);
  const minSpan = def?.minSpan || 4;
  const startColStart = clampWidgetColStart(item.colStart || 0, startSpan);
  const visualStart = startColStart > 0
    ? startColStart
    : Math.max(1, Math.min(WG_COLS - startSpan + 1, Math.round((itemRect.left - gridRect.left) / colW) + 1));
  const visualEnd = Math.min(WG_COLS + 1, visualStart + startSpan);
  const startHeight = item.height > 0 ? item.height : Math.round(itemRect.height);

  const ghost = document.createElement('div');
  ghost.className = 'wg-snap-ghost wg-resize-ghost is-live';
  ghost.innerHTML = `<div class="wg-snap-badge"></div>`;
  const badge = ghost.querySelector('.wg-snap-badge');
  grid.appendChild(ghost);
  grid.classList.add('wg-grid-resizing');
  const paintGhost = (spanNow, colNow, heightNow) => {
    const g = grid.getBoundingClientRect();
    const itemNow = wgItem.getBoundingClientRect();
    badge.textContent = axis === 'b'
      ? `↕ ${heightNow} px`
      : formatResizeBadge(spanNow, colNow);
    if (axis === 'b') {
      ghost.style.left = `${Math.round(itemNow.left - g.left)}px`;
      ghost.style.top = `${Math.round(itemNow.top - g.top)}px`;
      ghost.style.width = `${Math.round(itemNow.width)}px`;
      ghost.style.height = `${heightNow}px`;
      return;
    }
    const colWNow = Math.max(8, g.width / WG_COLS);
    const start = colNow > 0 ? colNow : 1;
    ghost.style.left = `${Math.round((start - 1) * colWNow)}px`;
    ghost.style.width = `${Math.round(spanNow * colWNow)}px`;
    ghost.style.top = `${Math.round(itemNow.top - g.top)}px`;
    ghost.style.height = `${Math.round(itemNow.height)}px`;
  };
  paintGhost(startSpan, startColStart, startHeight);
  _resizeState = {
    axis, tabId, wid, wgItem, grid, ghost, gridCfg,
    startX: e.clientX, startY: e.clientY,
    startSpan, startColStart, visualStart, visualEnd,
    startHeight, origSavedHeight: item.height || 0,
    colW, minSpan,
    curSpan: startSpan, curColStart: startColStart, curHeight: startHeight,
    moved: false, paintGhost
  };
  const onMove = ev => {
    if (!_resizeState) return;
    const st = _resizeState;
    if (st.axis === 'b') {
      const dy = ev.clientY - st.startY;
      if (Math.abs(dy) > 4) st.moved = true;
      const stepY = Math.max(8, st.gridCfg.rowPx || 20);
      const nextH = clampWidgetHeight(Math.round((st.startHeight + dy) / stepY) * stepY);
      if (nextH !== st.curHeight) {
        st.curHeight = nextH;
        st.paintGhost(st.curSpan, st.curColStart, nextH);
      }
      return;
    }
    const dx = ev.clientX - st.startX;
    if (Math.abs(dx) > 4) st.moved = true;
    const stepX = st.gridCfg.colStep || 1;
    if (st.axis === 'l') {
      const rawStart = st.visualStart + (dx / st.colW);
      const snappedStart = Math.max(1, Math.min(st.visualEnd - st.minSpan, 1 + Math.round((rawStart - 1) / stepX) * stepX));
      const nextSpan = clampWidgetSpan(st.visualEnd - snappedStart, st.minSpan);
      const effectiveStart = (snappedStart === 1 && nextSpan >= WG_COLS) ? 0 : snappedStart;
      if (nextSpan !== st.curSpan || effectiveStart !== st.curColStart) {
        st.curSpan = nextSpan;
        st.curColStart = effectiveStart;
        st.paintGhost(nextSpan, effectiveStart, st.startHeight);
      }
    } else {
      const rawSpan = st.startSpan + dx / st.colW;
      const maxAllowed = st.startColStart > 0 ? (WG_COLS - st.startColStart + 1) : WG_COLS;
      const nextSpan = Math.min(maxAllowed, snapWidgetSpan(rawSpan, st.minSpan, stepX));
      const effectiveStart = (st.startColStart === 1 && nextSpan >= WG_COLS) ? 0 : st.startColStart;
      if (nextSpan !== st.curSpan || effectiveStart !== st.curColStart) {
        st.curSpan = nextSpan;
        st.curColStart = effectiveStart;
        st.paintGhost(nextSpan, effectiveStart, st.startHeight);
      }
    }
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (!_resizeState) return;
    const st = _resizeState;
    _resizeState = null;
    st.grid.classList.remove('wg-grid-resizing');
    st.ghost?.remove();
    if (!st.moved) return;
    if (st.axis === 'b') {
      if (st.curHeight !== st.origSavedHeight) setWidgetHeight(st.tabId, st.wid, st.curHeight);
    } else if (st.curSpan !== st.startSpan || st.curColStart !== st.startColStart) {
      setWidgetBox(st.tabId, st.wid, { span: st.curSpan, colStart: st.curColStart });
    }
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  return true;
}


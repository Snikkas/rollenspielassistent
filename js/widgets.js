import { $, esc, toInt } from './utils.js';
import { S, UI, openCtxMenu, toast, save, isMobileLayout, setPwMode } from './state.js';
import { hooks } from './ui-hooks.js';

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
export function setGridLevel(level, { saveNow = true, peek = true } = {}) {
  const lay = ensureSheetLayout(S);
  const lvl = Math.max(1, Math.min(WG_GRID_LEVELS.length, toInt(level, WG_DEFAULT_GRID_LEVEL)));
  lay.gridLevel = lvl;
  const cfg = getGridConfig(S);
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
  if (saveNow) save();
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
    tooltip: 'Positive & negative Standard-Zustände sowie optional importierte Effekte (Unruhe, Nass, Schock & eigene Statuseffekte).',
    defaultSpan: 16,
    minSpan: 6,
    optional: true,
    defaultVisible: true
  },
  {
    id: 'prep',
    icon: '🎯',
    title: 'Vorbereiten',
    tooltip: 'Optionales Widget zum Vormerken von Vorbereitungen (+2 Vorteile auf Attribut, Fertigkeit oder Aktion).',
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
  return Math.max(1, Math.min(80, r));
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

export function getTabWidgetDefs(tabId, sheet = S) {
  if (tabId === 'attributes') return TAB1_WIDGET_DEFS;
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
    clean.push({
      id,
      span,
      colStart: clampWidgetColStart(raw.colStart, span),
      rowStart: clampWidgetRowStart(raw.rowStart),
      height: clampWidgetHeight(raw.height),
      mode: raw.mode === 'view' ? 'view' : 'edit',
      visible
    });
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
      mode: fallbackNewMode,
      visible: def.defaultVisible !== false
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
    setPwMode(next);
  }
  save();
  hooks.renderMain?.();
  toast(next === 'view' ? '👁️ Alle Fenster in diesem Tab auf Kompakt/Ansicht umgestellt' : '✏️ Alle Fenster in diesem Tab auf Bearbeitung/Komplex umgestellt');
}

function syncPowersGlobalModeFromWidgets() {
  const lay = getTabLayout('powers', S);
  const vis = lay.items.filter(x => x.visible);
  if (!vis.length) return;
  if (vis.every(x => x.mode === 'view')) setPwMode('view');
  else if (vis.every(x => x.mode === 'edit')) setPwMode('edit');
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
  const it = getWidgetItem(tabId, widgetId, S);
  if (!it) return;
  it.height = clampWidgetHeight(height);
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
  lay.items[i1] = lay.items[i2];
  lay.items[i2] = tmp;
  syncEqSecOrderFromLayout(tabId);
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

export function openWidgetCatalogMenu(anchorEl, tabId, forceOpen = false) {
  const defs = getTabWidgetDefs(tabId, S);
  const lay = getTabLayout(tabId, S);
  const byId = new Map(lay.items.map(x => [x.id, x]));
  const items = [
    { type: 'label', label: 'Widgets ein- oder ausblenden (Daten bleiben erhalten)' },
    ...defs.map(def => {
      const st = byId.get(def.id);
      const on = st ? st.visible : def.defaultVisible !== false;
      return {
        icon: def.icon || '🧩',
        label: def.title,
        sub: def.tooltip,
        tip: def.tooltip,
        badge: on ? '✓ Aktiv' : '+ Hinzufügen',
        active: on,
        disabled: def.optional === false && on,
        keepOpen: true,
        onClick: () => {
          setWidgetVisible(tabId, def.id, !on);
          const fresh = document.querySelector(`[data-action="wg-catalog"][data-tab="${tabId}"]`);
          openWidgetCatalogMenu(fresh || anchorEl, tabId, true);
        }
      };
    })
  ];
  openCtxMenu({
    key: `wg-catalog:${tabId}`,
    title: '🧩 Widgets konfigurieren',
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
        icon: def.icon || '🧩',
        label: def.title,
        sub: def.tooltip,
        tip: def.tooltip,
        badge: isVis ? '⇄ Tauschen' : '+ Einsetzen',
        onClick: () => {
          swapOrReplaceWidgetSlot(tabId, widgetId, def.id);
          toast(isVis ? `⇄ „${curDef?.title || ''}“ mit „${def.title}“ getauscht` : `🧩 „${def.title}“ in diesen Slot eingesetzt`);
        }
      };
    })
  ];
  openCtxMenu({
    key: `wg-swap:${tabId}:${widgetId}`,
    title: '🔄 Widget für diesen Slot wählen',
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
  const vis = lay.items.filter(x => x.visible);
  const visIdx = vis.findIndex(x => x.id === widgetId);
  const item = lay.items.find(x => x.id === widgetId);
  if (!item) return;
  const isView = item.mode === 'view';
  const minSpan = def?.minSpan || 4;
  const mob = isMobileLayout();
  const reopen = () => {
    const fresh = document.querySelector(`[data-action="wg-menu"][data-tab="${tabId}"][data-wid="${CSS.escape(widgetId)}"]`);
    openWidgetGearMenu(fresh || anchorEl, tabId, widgetId, true);
  };

  const items = [
    { type: 'label', label: 'Darstellungsmodus' },
    {
      icon: isView ? '✏️' : '👁️',
      label: isView ? 'Bearbeitung / Komplex öffnen' : 'Kompakt / Ansicht aktivieren',
      sub: isView ? 'Zeigt alle Felder, Overwrites und Einstellungen' : 'Reduzierte, aufgeräumte Spielansicht',
      onClick: () => { setWidgetMode(tabId, widgetId, isView ? 'edit' : 'view'); }
    },
    { sep: true },
    { type: 'label', label: 'Position im Bereich' },
    {
      icon: '▲',
      label: 'Nach oben / vorheriger Slot',
      disabled: visIdx <= 0,
      keepOpen: true,
      onClick: () => { if (moveWidgetOrder(tabId, widgetId, -1)) reopen(); }
    },
    {
      icon: '▼',
      label: 'Nach unten / nächster Slot',
      disabled: visIdx < 0 || visIdx >= vis.length - 1,
      keepOpen: true,
      onClick: () => { if (moveWidgetOrder(tabId, widgetId, 1)) reopen(); }
    }
  ];

  if (!mob) {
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
      icon: '↺',
      label: 'Auto-Fluss (nebeneinander anordnen)',
      active: !curStart,
      keepOpen: true,
      onClick: () => { alignWidgetHorizontally(tabId, widgetId, 'auto'); reopen(); }
    });
    items.push({
      icon: '⬅️',
      label: 'Links ausrichten',
      active: curStart === 1,
      keepOpen: true,
      onClick: () => { alignWidgetHorizontally(tabId, widgetId, 'left'); reopen(); }
    });
    items.push({
      icon: '↔️',
      label: 'Zentrieren (mittig im Raster)',
      active: isCentered,
      keepOpen: true,
      onClick: () => { alignWidgetHorizontally(tabId, widgetId, 'center'); reopen(); }
    });
    items.push({
      icon: '➡️',
      label: 'Rechts ausrichten',
      active: curStart > 1 && curStart === (WG_COLS - item.span + 1),
      keepOpen: true,
      onClick: () => { alignWidgetHorizontally(tabId, widgetId, 'right'); reopen(); }
    });

    items.push({ sep: true });
    items.push({ type: 'label', label: `Fensterhöhe (${item.height ? `${item.height} px` : 'Automatisch'})` });
    items.push({
      icon: item.height ? '↺' : '●',
      label: item.height ? `Höhe auf Auto zurücksetzen (aktuell ${item.height} px)` : 'Höhe: Automatisch (am unteren Rand ziehbar)',
      active: !item.height,
      keepOpen: true,
      onClick: () => { setWidgetHeight(tabId, widgetId, 0); reopen(); }
    });
  }

  if (defs.length > 1) {
    items.push({ sep: true });
    items.push({
      icon: '🔄',
      label: 'Slot-Widget wechseln / tauschen',
      sub: 'Anderes Widget in diesen Platz setzen (mit Tooltips)',
      onClick: () => { openWidgetSlotSwapMenu(anchorEl, tabId, widgetId); }
    });
  }

  if (!def || def.optional !== false) {
    items.push({ sep: true });
    items.push({
      icon: '🙈',
      label: 'Widget ausblenden',
      sub: 'Daten bleiben gespeichert – jederzeit über „+ Widgets“ wieder hinzufügbar',
      danger: true,
      onClick: () => {
        setWidgetVisible(tabId, widgetId, false);
        toast(`🙈 Widget „${def?.title || widgetId}“ ausgeblendet (über „+ Widgets“ wiederherstellbar).`);
      }
    });
  }

  openCtxMenu({
    key: `wg-menu:${tabId}:${widgetId}`,
    title: `${def?.icon || '🧩'} ${def?.title || 'Widget'}`,
    anchorEl,
    align: 'right',
    minWidth: 275,
    forceOpen,
    showClose: true,
    items
  });
}

export function renderTabWidgetBar(tabId, { label = '', extraLeftHtml = '', extraRightHtml = '', showCatalog = true } = {}) {
  const defs = getTabWidgetDefs(tabId, S);
  const lay = getTabLayout(tabId, S);
  const vis = lay.items.filter(x => x.visible);
  const hiddenCnt = lay.items.filter(x => !x.visible).length;
  const allView = vis.length > 0 && vis.every(x => x.mode === 'view');
  const allEdit = vis.length > 0 && vis.every(x => x.mode === 'edit');
  const isResetAsk = UI.confirmResetTabLayout === tabId;
  const gridCfg = getGridConfig(S);

  return `<div class="wg-toolbar card !py-2 !px-3 flex flex-wrap items-center justify-between gap-2 min-w-0">
    <div class="flex flex-wrap items-center gap-2 min-w-0">
      <div class="inline-flex items-center rounded-lg p-0.5 bg-black/25 border bdr-line text-xs shrink-0" role="group" aria-label="Darstellungsmodus für ${esc(label || tabId)}">
        <button type="button" data-action="wg-tab-mode" data-tab="${esc(tabId)}" data-mode="view" aria-pressed="${allView ? 'true' : 'false'}" data-tip="Alle Fenster in diesem Bereich auf Kompakt / Ansicht umschalten" class="px-2.5 py-1 rounded-md font-extrabold transition-colors whitespace-nowrap ${allView ? 'btn-pri' : 't-mut hover:text-acc'}">👁️ Ansicht</button>
        <button type="button" data-action="wg-tab-mode" data-tab="${esc(tabId)}" data-mode="edit" aria-pressed="${allEdit ? 'true' : 'false'}" data-tip="Alle Fenster in diesem Bereich auf Bearbeitung / Komplex umschalten" class="px-2.5 py-1 rounded-md font-extrabold transition-colors whitespace-nowrap ${allEdit ? 'btn-pri' : 't-mut hover:text-acc'}">✏️ Bearbeiten</button>
      </div>
      ${!allView && !allEdit && vis.length ? `<span class="text-[11px] font-bold t-mut hidden sm:inline" data-tip="Einige Fenster sind im Ansichts-, andere im Bearbeitungsmodus">Gemischt</span>` : ''}
      ${extraLeftHtml}
    </div>
    <div class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
      ${extraRightHtml}
      <div class="wg-grid-ctrl hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-black/20 border bdr-line text-[11px] shrink-0" data-tip="Raster-Feinheit für Drag &amp; Drop und Größenänderung anpassen (grob ↔ fein)">
        <button type="button" data-action="wg-grid-toggle" aria-pressed="${gridCfg.showGrid ? 'true' : 'false'}" data-tip="${gridCfg.showGrid ? 'Rasterlinien ausblenden (nur beim Ziehen zeigen)' : 'Rasterlinien dauerhaft einblenden'}" class="btn !h-6 !w-6 !p-0 text-xs font-black ${gridCfg.showGrid ? 'bdr-acc bg-acc-soft text-acc' : 'opacity-80 hover:opacity-100'}">⊞</button>
        <input type="range" min="1" max="${WG_GRID_LEVELS.length}" step="1" value="${gridCfg.level}" data-wg-grid-slider="${esc(tabId)}" aria-label="Raster-Feinheit" class="wg-grid-slider"/>
        <span data-wg-grid-lbl data-tip="Raster-Feinheit: ${esc(gridCfg.label)}" class="font-extrabold tabular text-[10px] t-mut min-w-[2.1rem] text-right">${esc(gridCfg.short)}</span>
      </div>
      ${showCatalog && defs.length > 0 ? `<button type="button" data-action="wg-catalog" data-tab="${esc(tabId)}" aria-haspopup="menu" data-tip="Widgets für diesen Bereich hinzufügen oder ausblenden (mit Erklärung pro Widget)" class="btn py-1 px-2.5 text-xs font-extrabold ${hiddenCnt ? 'bdr-acc bg-acc-soft text-acc' : ''}">🧩 Widgets${hiddenCnt ? ` <span class="px-1 rounded bg-black/25 text-[10px] tabular">+${hiddenCnt}</span>` : ''}</button>` : ''}
      ${isResetAsk
        ? `<span class="inline-flex items-center gap-1"><button type="button" data-action="wg-reset-confirm" data-tab="${esc(tabId)}" data-tip="Layout, Breiten, Höhen, versteckte Widgets und Ansichtsmodi für diesen Bereich zurücksetzen" class="btn bg-rose-600 text-white border-rose-500 py-1 px-2 text-xs font-black">⚠️ Reset? (2/2)</button><button type="button" data-action="wg-reset-cancel" aria-label="Reset abbrechen" class="btn w-7 h-7 p-0 text-xs">✕</button></span>`
        : `<button type="button" data-action="wg-reset-ask" data-tab="${esc(tabId)}" data-tip="Bereichs-Layout auf Normal/Standard zurücksetzen (mit doppelter Sicherheitsabfrage)" class="btn py-1 px-2 text-xs font-bold opacity-85 hover:opacity-100">↺ <span class="hidden sm:inline">Reset</span></button>`}
    </div>
  </div>`;
}

export function renderWidgetCtrlGroup(tabId, widgetId, { compactLabel = false } = {}) {
  const mode = getWidgetMode(tabId, widgetId, S);
  const isView = mode === 'view';
  const it = getWidgetItem(tabId, widgetId, S);
  const span = it?.span || WG_COLS;
  return `<div class="wg-ctrls inline-flex items-center gap-1 shrink-0">
    <span data-wg-drag="${esc(tabId)}:${esc(widgetId)}" data-tip="Ziehen: Widget frei auf dem 2D-Raster anordnen (rastet am Raster ein)" class="wg-drag-handle w-7 h-7 rounded-lg bg-black/25 border bdr-line t-mut hover:text-acc hover:border-sky-400/60 text-xs font-black cursor-grab select-none shrink-0 inline-flex items-center justify-center" aria-hidden="true">⠿</span>
    <button type="button" data-action="wg-toggle-mode" data-tab="${esc(tabId)}" data-wid="${esc(widgetId)}" aria-pressed="${isView ? 'true' : 'false'}" data-tip="${isView ? 'Auf Bearbeitung / Komplex aufklappen' : 'Auf Kompakt / Ansicht reduzieren'}" class="btn h-7 px-2 text-[11px] font-extrabold shrink-0 ${isView ? 'bdr-acc bg-acc-soft text-acc' : 'opacity-85 hover:opacity-100'}">${isView ? '✏️' : '👁️'}${compactLabel ? '' : `<span class="hidden md:inline">${isView ? ' Bearb.' : ' Kompakt'}</span>`}</button>
    <button type="button" data-action="wg-menu" data-tab="${esc(tabId)}" data-wid="${esc(widgetId)}" aria-haspopup="menu" aria-label="Widget-Optionen" data-tip="Widget-Slot konfigurieren (Breite ${span}/${WG_COLS}, Zentrieren, Höhe, Reihenfolge, Ausblenden)" class="btn w-7 h-7 p-0 text-xs shrink-0 opacity-85 hover:opacity-100">⚙️</button>
  </div>`;
}

export function renderWidgetSlotWrap(tabId, item, innerHtml, { extraCls = '' } = {}) {
  const span = clampWidgetSpan(item?.span || WG_COLS, 4);
  const colStart = clampWidgetColStart(item?.colStart || 0, span);
  const rowStart = clampWidgetRowStart(item?.rowStart || 0);
  const height = clampWidgetHeight(item?.height || 0);
  const mode = item?.mode === 'view' ? 'view' : 'edit';
  const styles = [`--wg-span:${span}`];
  if (colStart > 0) styles.push(`--wg-start:${colStart}`);
  if (rowStart > 0) styles.push(`--wg-row:${rowStart}`);
  if (height > 0) styles.push(`--wg-h:${height}px`);
  const cls = [
    'wg-item',
    `wg-mode-${mode}`,
    colStart > 0 ? 'wg-has-start' : '',
    rowStart > 0 ? 'wg-has-row' : '',
    height > 0 ? 'wg-has-h' : '',
    extraCls
  ].filter(Boolean).join(' ');
  const keyAttr = `${esc(tabId)}:${esc(item.id)}`;
  return `<div class="${cls}" data-wg-tab="${esc(tabId)}" data-wg-id="${esc(item.id)}" data-wg-span="${span}" data-wg-colstart="${colStart}" data-wg-rowstart="${rowStart}" data-wg-h="${height}" style="${styles.join(';')}">
    ${innerHtml}
    <div class="wg-resize-x wg-resize-l" data-wg-resize-l="${keyAttr}" data-tip="Links ziehen: Breite &amp; Position anpassen / zentrieren (${span}/${WG_COLS} Spalten)" aria-hidden="true"></div>
    <div class="wg-resize-x wg-resize-r" data-wg-resize-r="${keyAttr}" data-tip="Rechts ziehen: Fensterbreite anpassen (${span}/${WG_COLS} Spalten)" aria-hidden="true"></div>
    <div class="wg-resize-b" data-wg-resize-b="${keyAttr}" data-tip="${height ? `Unten ziehen: Höhe ändern (${height} px) • Doppelklick = Auto` : 'Unten ziehen: Fensterhöhe anpassen • Doppelklick = Auto'}" aria-hidden="true"></div>
  </div>`;
}

export function renderWidgetGrid(tabId, visibleItems, renderFn) {
  if (!visibleItems.length) {
    return `<div class="card text-center py-8 space-y-2.5 text-xs t-mut">
      <div class="font-extrabold text-sm text-acc">Alle Widgets in diesem Bereich sind derzeit ausgeblendet.</div>
      <div class="flex flex-wrap justify-center gap-2">
        <button type="button" data-action="wg-catalog" data-tab="${esc(tabId)}" class="btn btn-pri py-1.5 px-3 text-xs font-black">🧩 Widgets einblenden</button>
        <button type="button" data-action="wg-reset-ask" data-tab="${esc(tabId)}" class="btn py-1.5 px-3 text-xs font-bold">↺ Standard-Layout</button>
      </div>
    </div>`;
  }
  const gridCfg = getGridConfig(S);
  const gridStyle = `--wg-vis-cols:${gridCfg.visCols};--wg-row-px:${gridCfg.rowPx}px`;
  const gridCls = `wg-grid${gridCfg.showGrid ? ' wg-grid-visible' : ''}`;
  return `<div class="${gridCls}" data-wg-grid="${esc(tabId)}" style="${gridStyle}">${visibleItems.map(item => {
    const html = renderFn(item);
    return html ? renderWidgetSlotWrap(tabId, item, html) : '';
  }).join('')}</div>`;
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

function measureGridRows(grid, excludeId) {
  const gridRect = grid.getBoundingClientRect();
  const colW = Math.max(12, gridRect.width / WG_COLS);
  const raw = [];
  grid.querySelectorAll(':scope > .wg-item').forEach(el => {
    const id = el.dataset.wgId || '';
    if (!id || id === excludeId) return;
    const r = el.getBoundingClientRect();
    const span = clampWidgetSpan(el.dataset.wgSpan || WG_COLS, 4);
    const savedCol = toInt(el.dataset.wgColstart, 0);
    const colStart = savedCol > 0
      ? savedCol
      : Math.max(1, Math.min(WG_COLS - span + 1, Math.round((r.left - gridRect.left) / colW) + 1));
    raw.push({
      id,
      el,
      top: r.top - gridRect.top,
      bottom: r.bottom - gridRect.top,
      left: r.left - gridRect.left,
      right: r.right - gridRect.left,
      height: Math.max(40, r.height),
      span,
      colStart,
      colEnd: Math.min(WG_COLS, colStart + span - 1)
    });
  });
  raw.sort((a, b) => (a.top - b.top) || (a.colStart - b.colStart));
  const bands = [];
  raw.forEach(box => {
    const hit = bands.find(b => box.top < (b.bottom - 18) && box.bottom > (b.top + 18));
    if (hit) {
      hit.top = Math.min(hit.top, box.top);
      hit.bottom = Math.max(hit.bottom, box.bottom);
      hit.boxes.push(box);
    } else {
      bands.push({ top: box.top, bottom: box.bottom, boxes: [box] });
    }
  });
  bands.forEach(b => b.boxes.sort((a, c) => a.colStart - c.colStart));
  return bands;
}

function commitFreeGridPlacement(tabId, wid, snapCol, placement, bands) {
  const lay = getTabLayout(tabId, S);
  const moved = lay.items.find(x => x.id === wid);
  if (!moved) return;

  if (placement.mode === 'swap' && placement.swapId) {
    const target = lay.items.find(x => x.id === placement.swapId);
    if (target) {
      const mRow = moved.rowStart || 0;
      const mCol = moved.colStart || 0;
      const tRow = target.rowStart || 0;
      const tCol = target.colStart || 0;
      const i1 = lay.items.indexOf(moved);
      const i2 = lay.items.indexOf(target);
      moved.rowStart = tRow;
      moved.colStart = clampWidgetColStart(tCol, moved.span);
      target.rowStart = mRow;
      target.colStart = clampWidgetColStart(mCol, target.span);
      if (i1 >= 0 && i2 >= 0) {
        lay.items[i1] = target;
        lay.items[i2] = moved;
      }
      syncEqSecOrderFromLayout(tabId);
      save();
      hooks.renderMain?.();
      return;
    }
  }

  // Visuelle Zeilen sauber als explizite Zeilen 1..N neu aufbauen
  const rows = bands.map(b => b.boxes.map(bx => ({ id: bx.id, colStart: bx.colStart, span: bx.span })));
  const effCol = moved.span >= WG_COLS ? 0 : clampWidgetColStart(snapCol, moved.span);

  if (placement.mode === 'sameRow' && placement.rowIdx >= 0 && placement.rowIdx < rows.length) {
    rows[placement.rowIdx].push({ id: wid, colStart: effCol || 1, span: moved.span });
    rows[placement.rowIdx].sort((a, b) => a.colStart - b.colStart);
  } else {
    const insertAt = Math.max(0, Math.min(rows.length, toInt(placement.rowIdx, rows.length)));
    rows.splice(insertAt, 0, [{ id: wid, colStart: effCol || 1, span: moved.span }]);
  }

  const byId = new Map(lay.items.map(x => [x.id, x]));
  const orderedVisible = [];
  rows.forEach((rowEntries, rIdx) => {
    const rNum = rIdx + 1;
    const multiInRow = rowEntries.length > 1;
    rowEntries.forEach(entry => {
      const it = byId.get(entry.id);
      if (!it) return;
      it.rowStart = rNum;
      it.colStart = it.span >= WG_COLS ? 0 : (entry.id === wid ? effCol : (multiInRow || it.colStart > 0 ? clampWidgetColStart(entry.colStart, it.span) : 0));
      orderedVisible.push(it);
    });
  });

  const placedSet = new Set(orderedVisible.map(x => x.id));
  const rest = lay.items.filter(x => !placedSet.has(x.id));
  lay.items = [...orderedVisible, ...rest];
  syncEqSecOrderFromLayout(tabId);
  save();
  hooks.renderMain?.();
}

export function handleWgDragPointerDown(e) {
  const handle = e.target?.closest?.('[data-wg-drag]');
  if (!handle || e.button > 0) return false;
  const raw = String(handle.dataset.wgDrag || '');
  const idx = raw.indexOf(':');
  if (idx < 0) return false;
  const tabId = raw.slice(0, idx);
  const wid = raw.slice(idx + 1);
  if (!tabId || !wid) return false;
  const wgItem = handle.closest('.wg-item');
  const grid = handle.closest('.wg-grid');
  const item = getWidgetItem(tabId, wid, S);
  if (!wgItem || !grid || !item) return false;

  e.preventDefault();
  e.stopPropagation();

  const gridCfg = getGridConfig(S);
  const defs = getTabWidgetDefs(tabId, S);
  const defById = new Map(defs.map(d => [d.id, d]));
  const gridRect = grid.getBoundingClientRect();
  const itemRect = wgItem.getBoundingClientRect();
  const colW = Math.max(12, gridRect.width / WG_COLS);
  const span = clampWidgetSpan(item.span || WG_COLS, 4);
  const grabOffsetX = e.clientX - itemRect.left;
  const grabOffsetY = e.clientY - itemRect.top;
  const bands = measureGridRows(grid, wid);

  const ghost = document.createElement('div');
  ghost.className = 'wg-snap-ghost';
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

  let curSnapCol = snapColStartToStep(Math.round((itemRect.left - gridRect.left) / colW) + 1, span, gridCfg.colStep);
  let curPlacement = { mode: 'insertRow', rowIdx: bands.length, swapId: '' };
  let scrollRaf = 0;
  let lastClientY = e.clientY;

  const updateGhost = (clientX, clientY) => {
    lastClientY = clientY;
    floatCard.style.left = `${Math.round(clientX + 14)}px`;
    floatCard.style.top = `${Math.round(clientY - 14)}px`;

    const gRect = grid.getBoundingClientRect();
    const curColW = Math.max(12, gRect.width / WG_COLS);
    const relLeft = clientX - gRect.left - Math.min(grabOffsetX, (span * curColW) * 0.85);
    const rawCol = (relLeft / curColW) + 1;
    const snapCol = span >= WG_COLS ? 1 : snapColStartToStep(rawCol, span, gridCfg.colStep);
    const snapEnd = snapCol + span - 1;
    const relY = clientY - gRect.top;

    let placement = { mode: 'insertRow', rowIdx: bands.length, swapId: '' };
    let ghostTop = (bands.length ? bands[bands.length - 1].bottom + 10 : 0);
    let ghostH = Math.min(180, Math.max(64, itemRect.height * 0.65));

    if (!bands.length) {
      placement = { mode: 'insertRow', rowIdx: 0, swapId: '' };
      ghostTop = 0;
    } else if (relY < bands[0].top + 14) {
      placement = { mode: 'insertRow', rowIdx: 0, swapId: '' };
      ghostTop = Math.max(0, bands[0].top - 6);
      ghostH = 44;
    } else {
      let matched = false;
      for (let i = 0; i < bands.length; i++) {
        const b = bands[i];
        const nextTop = i < bands.length - 1 ? bands[i + 1].top : b.bottom + 9999;
        if (relY >= b.top && relY <= b.bottom) {
          matched = true;
          const colliding = b.boxes.filter(bx => !(snapEnd < bx.colStart || snapCol > bx.colEnd));
          if (!colliding.length) {
            placement = { mode: 'sameRow', rowIdx: i, swapId: '' };
            ghostTop = b.top;
            ghostH = Math.max(56, Math.min(b.bottom - b.top, itemRect.height));
          } else {
            const ry = (relY - b.top) / Math.max(1, b.bottom - b.top);
            if (ry < 0.28) {
              placement = { mode: 'insertRow', rowIdx: i, swapId: '' };
              ghostTop = Math.max(0, b.top - 10);
              ghostH = 38;
            } else if (ry > 0.72) {
              placement = { mode: 'insertRow', rowIdx: i + 1, swapId: '' };
              ghostTop = b.bottom - 10;
              ghostH = 38;
            } else if (colliding.length === 1) {
              placement = { mode: 'swap', rowIdx: i, swapId: colliding[0].id };
              ghostTop = colliding[0].top;
              ghostH = colliding[0].height;
            } else {
              placement = { mode: 'insertRow', rowIdx: i + 1, swapId: '' };
              ghostTop = b.bottom - 10;
              ghostH = 38;
            }
          }
          break;
        }
        if (relY > b.bottom && relY < nextTop && i < bands.length - 1) {
          matched = true;
          placement = { mode: 'insertRow', rowIdx: i + 1, swapId: '' };
          ghostTop = b.bottom + Math.max(0, (nextTop - b.bottom) / 2 - 18);
          ghostH = 36;
          break;
        }
      }
      if (!matched) {
        placement = { mode: 'insertRow', rowIdx: bands.length, swapId: '' };
        ghostTop = bands[bands.length - 1].bottom + 10;
        ghostH = Math.min(120, Math.max(56, itemRect.height * 0.5));
      }
    }

    curSnapCol = snapCol;
    curPlacement = placement;

    let gx = ((snapCol - 1) / WG_COLS) * 100;
    let gw = (span / WG_COLS) * 100;
    if (placement.mode === 'swap' && placement.swapId) {
      const hit = bands.flatMap(b => b.boxes).find(bx => bx.id === placement.swapId);
      if (hit) {
        gx = ((hit.colStart - 1) / WG_COLS) * 100;
        gw = (hit.span / WG_COLS) * 100;
      }
    }
    ghost.style.left = `${gx}%`;
    ghost.style.width = `${gw}%`;
    ghost.style.top = `${Math.round(ghostTop)}px`;
    ghost.style.height = `${Math.round(ghostH)}px`;
    ghost.classList.toggle('is-swap', placement.mode === 'swap');
    ghost.classList.toggle('is-insert', placement.mode === 'insertRow');

    if (placement.mode === 'swap') {
      const swTitle = defById.get(placement.swapId)?.title || 'Widget';
      ghostBadge.textContent = `⇄ Tauschen mit „${swTitle}“`;
    } else if (placement.mode === 'sameRow') {
      ghostBadge.textContent = `⊞ Zeile ${placement.rowIdx + 1} · Spalte ${snapCol}–${snapEnd} (Raster ${gridCfg.short})`;
    } else {
      ghostBadge.textContent = `⊞ Neue Zeile ${placement.rowIdx + 1} · Spalte ${snapCol}–${snapEnd} (Raster ${gridCfg.short})`;
    }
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

  const onMove = ev => {
    if (!_dragState) return;
    if (Math.abs(ev.clientX - _dragState.startX) > 4 || Math.abs(ev.clientY - _dragState.startY) > 4) {
      _dragState.moved = true;
    }
    updateGhost(ev.clientX, ev.clientY);
  };

  const onUp = () => {
    cancelAnimationFrame(scrollRaf);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    const st = _dragState;
    _dragState = null;
    grid.classList.remove('wg-grid-dragging');
    wgItem.classList.remove('wg-dragging');
    ghost.remove();
    floatCard.remove();
    if (st && st.moved) {
      commitFreeGridPlacement(tabId, wid, curSnapCol, curPlacement, bands);
    }
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  return true;
}

let _resizeState = null;
let _lastBottomTap = { key: '', ts: 0 };

function applyLiveWgBox(wgItem, { span, colStart, height }) {
  if (span !== undefined) {
    wgItem.style.setProperty('--wg-span', String(span));
    wgItem.dataset.wgSpan = String(span);
  }
  if (colStart !== undefined) {
    if (colStart > 0) {
      wgItem.style.setProperty('--wg-start', String(colStart));
      wgItem.classList.add('wg-has-start');
    } else {
      wgItem.style.removeProperty('--wg-start');
      wgItem.classList.remove('wg-has-start');
    }
    wgItem.dataset.wgColstart = String(colStart);
  }
  if (height !== undefined) {
    if (height > 0) {
      wgItem.style.setProperty('--wg-h', `${height}px`);
      wgItem.classList.add('wg-has-h');
    } else {
      wgItem.style.removeProperty('--wg-h');
      wgItem.classList.remove('wg-has-h');
    }
    wgItem.dataset.wgH = String(height);
  }
}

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
  const gripL = e.target?.closest?.('[data-wg-resize-l]');
  const gripR = e.target?.closest?.('[data-wg-resize-r], [data-wg-resize]');
  const gripB = e.target?.closest?.('[data-wg-resize-b]');
  const grip = gripL || gripR || gripB;
  if (!grip || e.button > 0) return false;

  const axis = gripB ? 'b' : (gripL ? 'l' : 'r');
  const raw = String(grip.dataset.wgResizeL || grip.dataset.wgResizeR || grip.dataset.wgResizeB || grip.dataset.wgResize || '');
  const idx = raw.indexOf(':');
  if (idx < 0) return false;
  const tabId = raw.slice(0, idx);
  const wid = raw.slice(idx + 1);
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

  const badge = document.createElement('div');
  badge.className = 'wg-resize-badge';
  badge.textContent = axis === 'b'
    ? `↕ Höhe: ${startHeight} px (Raster ${gridCfg.rowPx} px · Doppelklick = Auto)`
    : formatResizeBadge(startSpan, startColStart);
  wgItem.appendChild(badge);
  wgItem.classList.add('wg-resizing');
  grid.classList.add('wg-grid-resizing');

  _resizeState = {
    axis, tabId, wid, wgItem, grid, badge, gridCfg,
    startX: e.clientX, startY: e.clientY,
    startSpan, startColStart, visualStart, visualEnd,
    startHeight, origSavedHeight: item.height || 0,
    colW, minSpan,
    curSpan: startSpan, curColStart: startColStart, curHeight: item.height || 0,
    moved: false
  };

  const onMove = ev => {
    if (!_resizeState) return;
    const st = _resizeState;
    if (st.axis === 'b') {
      const dy = ev.clientY - st.startY;
      if (Math.abs(dy) > 4) st.moved = true;
      const stepY = Math.max(10, st.gridCfg.rowPx || 20);
      const nextH = clampWidgetHeight(Math.round((st.startHeight + dy) / stepY) * stepY);
      if (nextH !== st.curHeight) {
        st.curHeight = nextH;
        applyLiveWgBox(st.wgItem, { height: nextH });
        st.badge.textContent = `↕ Höhe: ${nextH} px (Raster ${stepY} px · Doppelklick = Auto)`;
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
        applyLiveWgBox(st.wgItem, { span: nextSpan, colStart: effectiveStart });
        st.badge.textContent = formatResizeBadge(nextSpan, effectiveStart);
      }
    } else {
      const rawSpan = st.startSpan + dx / st.colW;
      const maxAllowed = st.startColStart > 0 ? (WG_COLS - st.startColStart + 1) : WG_COLS;
      const nextSpan = Math.min(maxAllowed, snapWidgetSpan(rawSpan, st.minSpan, stepX));
      const effectiveStart = (st.startColStart === 1 && nextSpan >= WG_COLS) ? 0 : st.startColStart;
      if (nextSpan !== st.curSpan || effectiveStart !== st.curColStart) {
        st.curSpan = nextSpan;
        st.curColStart = effectiveStart;
        applyLiveWgBox(st.wgItem, { span: nextSpan, colStart: effectiveStart });
        st.badge.textContent = formatResizeBadge(nextSpan, effectiveStart);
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
    st.wgItem.classList.remove('wg-resizing');
    st.grid.classList.remove('wg-grid-resizing');
    if (st.badge && st.badge.parentNode) st.badge.parentNode.removeChild(st.badge);
    if (!st.moved) return;
    if (st.axis === 'b') {
      if (st.curHeight !== st.origSavedHeight) {
        setWidgetHeight(st.tabId, st.wid, st.curHeight);
      }
    } else if (st.curSpan !== st.startSpan || st.curColStart !== st.startColStart) {
      setWidgetBox(st.tabId, st.wid, { span: st.curSpan, colStart: st.curColStart });
    }
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  return true;
}


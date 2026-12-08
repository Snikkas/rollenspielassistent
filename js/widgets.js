import { $, esc, toInt } from './utils.js';
import { S, UI, openCtxMenu, toast, save, isMobileLayout, setPwMode } from './state.js';
import { hooks } from './ui-hooks.js';

export const WG_COLS = 24;
export const WG_SNAP_SPANS = Array.from({ length: 21 }, (_, i) => i + 4); // 4..24 in 1-Spalten-Schritten
export const WG_SIZE_PRESETS = [
  { span: 6, label: '¼ Breite (6/24)', short: '¼' },
  { span: 8, label: '⅓ Breite (8/24)', short: '⅓' },
  { span: 12, label: '½ Breite (12/24)', short: '½' },
  { span: 16, label: '⅔ Breite (16/24)', short: '⅔' },
  { span: 18, label: '¾ Breite (18/24)', short: '¾' },
  { span: 24, label: 'Volle Breite (24/24)', short: 'Voll' }
];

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

export function clampWidgetHeight(height) {
  const h = toInt(height, 0);
  if (h <= 0) return 0;
  return Math.max(120, Math.min(1400, h));
}

export function snapWidgetSpan(rawCols, minSpan = 4) {
  const lo = Math.max(4, Math.min(WG_COLS, toInt(minSpan, 4)));
  return Math.max(lo, Math.min(WG_COLS, Math.round(rawCols)));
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

export function setWidgetBox(tabId, widgetId, { span, colStart, height } = {}) {
  const defs = getTabWidgetDefs(tabId, S);
  const def = defs.find(d => d.id === widgetId);
  const it = getWidgetItem(tabId, widgetId, S);
  if (!it) return;
  if (span !== undefined) it.span = clampWidgetSpan(span, def?.minSpan || 4);
  if (colStart !== undefined) it.colStart = clampWidgetColStart(colStart, it.span);
  else it.colStart = clampWidgetColStart(it.colStart, it.span);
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
    <span draggable="true" data-wg-drag="${esc(tabId)}:${esc(widgetId)}" data-tip="Widget ziehen zum Vertauschen, Übereinander- oder Nebeneinander-Anordnen (mit gestrichelten Zielzonen)" class="wg-drag-handle w-7 h-7 rounded-lg bg-black/25 border bdr-line t-mut hover:text-acc hover:border-sky-400/60 text-xs font-black cursor-grab select-none shrink-0 inline-flex items-center justify-center" aria-hidden="true">⠿</span>
    <button type="button" data-action="wg-toggle-mode" data-tab="${esc(tabId)}" data-wid="${esc(widgetId)}" aria-pressed="${isView ? 'true' : 'false'}" data-tip="${isView ? 'Auf Bearbeitung / Komplex aufklappen' : 'Auf Kompakt / Ansicht reduzieren'}" class="btn h-7 px-2 text-[11px] font-extrabold shrink-0 ${isView ? 'bdr-acc bg-acc-soft text-acc' : 'opacity-85 hover:opacity-100'}">${isView ? '✏️' : '👁️'}${compactLabel ? '' : `<span class="hidden md:inline">${isView ? ' Bearb.' : ' Kompakt'}</span>`}</button>
    <button type="button" data-action="wg-menu" data-tab="${esc(tabId)}" data-wid="${esc(widgetId)}" aria-haspopup="menu" aria-label="Widget-Optionen" data-tip="Widget-Slot konfigurieren (Breite ${span}/${WG_COLS}, Zentrieren, Höhe, Reihenfolge, Ausblenden)" class="btn w-7 h-7 p-0 text-xs shrink-0 opacity-85 hover:opacity-100">⚙️</button>
  </div>`;
}

export function renderWidgetSlotWrap(tabId, item, innerHtml, { extraCls = '' } = {}) {
  const span = clampWidgetSpan(item?.span || WG_COLS, 4);
  const colStart = clampWidgetColStart(item?.colStart || 0, span);
  const height = clampWidgetHeight(item?.height || 0);
  const mode = item?.mode === 'view' ? 'view' : 'edit';
  const styles = [`--wg-span:${span}`];
  if (colStart > 0) styles.push(`--wg-start:${colStart}`);
  if (height > 0) styles.push(`--wg-h:${height}px`);
  const cls = [
    'wg-item',
    `wg-mode-${mode}`,
    colStart > 0 ? 'wg-has-start' : '',
    height > 0 ? 'wg-has-h' : '',
    extraCls
  ].filter(Boolean).join(' ');
  const keyAttr = `${esc(tabId)}:${esc(item.id)}`;
  return `<div class="${cls}" data-wg-tab="${esc(tabId)}" data-wg-id="${esc(item.id)}" data-wg-span="${span}" data-wg-colstart="${colStart}" data-wg-h="${height}" style="${styles.join(';')}">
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
  return `<div class="wg-grid" data-wg-grid="${esc(tabId)}">${visibleItems.map(item => {
    const html = renderFn(item);
    return html ? renderWidgetSlotWrap(tabId, item, html) : '';
  }).join('')}</div>`;
}

// --- Drag & Drop (mit sichtbaren halbdurchsichtigen gestrichelten Drop-Zonen) + 3-Wege Pointer-Resize ---
const WG_DND = {
  tabId: '',
  wid: '',
  span: WG_COLS,
  targetId: '',
  pos: '',
  activeZoneEl: null
};

function clearWgDropZones() {
  document.querySelectorAll('.wg-dz-overlay, .wg-dz-end').forEach(el => el.remove());
  document.querySelectorAll('.wg-item.wg-dragging').forEach(el => el.classList.remove('wg-dragging'));
  document.querySelectorAll('.wg-grid.wg-grid-dragging').forEach(el => el.classList.remove('wg-grid-dragging'));
  WG_DND.activeZoneEl = null;
}

function setActiveDropZone(zoneEl, targetId, pos) {
  if (WG_DND.activeZoneEl && WG_DND.activeZoneEl !== zoneEl) {
    WG_DND.activeZoneEl.classList.remove('wg-dz-active');
  }
  WG_DND.activeZoneEl = zoneEl || null;
  if (zoneEl) zoneEl.classList.add('wg-dz-active');
  WG_DND.targetId = targetId || '';
  WG_DND.pos = pos || '';
}

function buildDropZonesForGrid(grid, tabId, draggedId) {
  if (!grid) return;
  const defs = getTabWidgetDefs(tabId, S);
  const defById = new Map(defs.map(d => [d.id, d]));

  grid.querySelectorAll(':scope > .wg-item').forEach(el => {
    const tid = el.dataset.wgId || '';
    if (!tid || tid === draggedId) return;
    const tTitle = defById.get(tid)?.title || 'Widget';
    const ov = document.createElement('div');
    ov.className = 'wg-dz-overlay';
    ov.dataset.wgDzOwner = tid;
    ov.innerHTML = `
      <div class="wg-dz-slot wg-dz-top" data-wg-dz="before" data-wg-target="${esc(tid)}"><span>⬆ Über „${esc(tTitle)}“</span></div>
      <div class="wg-dz-mid">
        <div class="wg-dz-slot wg-dz-side" data-wg-dz="left" data-wg-target="${esc(tid)}"><span>⬅ Links</span></div>
        <div class="wg-dz-slot wg-dz-swap" data-wg-dz="swap" data-wg-target="${esc(tid)}"><span>⇄ Tauschen</span></div>
        <div class="wg-dz-slot wg-dz-side" data-wg-dz="right" data-wg-target="${esc(tid)}"><span>➡ Rechts</span></div>
      </div>
      <div class="wg-dz-slot wg-dz-bot" data-wg-dz="after" data-wg-target="${esc(tid)}"><span>⬇ Unter „${esc(tTitle)}“</span></div>
    `;
    el.appendChild(ov);
  });

  const endZone = document.createElement('div');
  endZone.className = 'wg-dz-end wg-dz-slot';
  endZone.dataset.wgDz = 'end';
  endZone.dataset.wgTarget = '__end__';
  endZone.innerHTML = `<span>⬇ Ganz ans Ende des Bereichs legen</span>`;
  grid.appendChild(endZone);
}

export function isWgDragging() {
  return Boolean(WG_DND.tabId && WG_DND.wid);
}

export function handleWgDragStart(e) {
  const handle = e.target?.closest?.('[data-wg-drag]');
  if (!handle) return false;
  const raw = String(handle.dataset.wgDrag || '');
  const idx = raw.indexOf(':');
  if (idx < 0) return false;
  const tabId = raw.slice(0, idx);
  const wid = raw.slice(idx + 1);
  if (!tabId || !wid) return false;
  const wgItem = handle.closest('.wg-item');
  const grid = handle.closest('.wg-grid');
  const itemState = getWidgetItem(tabId, wid, S);

  clearWgDropZones();
  WG_DND.tabId = tabId;
  WG_DND.wid = wid;
  WG_DND.span = itemState?.span || WG_COLS;
  WG_DND.targetId = '';
  WG_DND.pos = '';

  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', `wg:${tabId}:${wid}`); } catch (_) {}
    if (wgItem && typeof e.dataTransfer.setDragImage === 'function') {
      try { e.dataTransfer.setDragImage(wgItem, 28, 20); } catch (_) {}
    }
  }
  if (grid) {
    grid.classList.add('wg-grid-dragging');
    requestAnimationFrame(() => {
      if (!isWgDragging() || !grid.isConnected) return;
      if (wgItem && wgItem.isConnected) wgItem.classList.add('wg-dragging');
      buildDropZonesForGrid(grid, tabId, wid);
    });
  }
  e.stopPropagation();
  return true;
}

export function handleWgDragOver(e) {
  if (!isWgDragging()) return false;
  const grid = e.target?.closest?.(`[data-wg-grid="${WG_DND.tabId}"]`);
  if (!grid) return false;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

  const dz = e.target?.closest?.('[data-wg-dz]');
  if (dz) {
    setActiveDropZone(dz, dz.dataset.wgTarget || '', dz.dataset.wgDz || '');
    return true;
  }

  const overItem = e.target?.closest?.('.wg-item');
  if (overItem && overItem.dataset.wgTab === WG_DND.tabId) {
    const tid = overItem.dataset.wgId || '';
    if (tid && tid !== WG_DND.wid) {
      const r = overItem.getBoundingClientRect();
      const ry = (e.clientY - r.top) / Math.max(1, r.height);
      const rx = (e.clientX - r.left) / Math.max(1, r.width);
      let zone = 'swap';
      if (ry < 0.25) zone = 'before';
      else if (ry > 0.75) zone = 'after';
      else if (rx < 0.28) zone = 'left';
      else if (rx > 0.72) zone = 'right';
      const fallbackDz = overItem.querySelector(`[data-wg-dz="${zone}"]`);
      setActiveDropZone(fallbackDz, tid, zone);
      return true;
    }
  }
  return true;
}

export function handleWgDrop(e) {
  if (!isWgDragging()) return false;
  const { tabId, wid, targetId, pos } = WG_DND;
  e.preventDefault();
  clearWgDropZones();
  WG_DND.tabId = '';
  WG_DND.wid = '';
  WG_DND.targetId = '';
  WG_DND.pos = '';
  if (tabId && wid && pos) {
    if (pos === 'end') {
      placeWidgetRelative(tabId, wid, '', 'end');
    } else if (targetId && wid !== targetId) {
      placeWidgetRelative(tabId, wid, targetId, pos);
    }
  }
  return true;
}

export function handleWgDragEnd() {
  if (!isWgDragging() && !document.querySelector('.wg-dz-overlay, .wg-dz-end')) return;
  clearWgDropZones();
  WG_DND.tabId = '';
  WG_DND.wid = '';
  WG_DND.targetId = '';
  WG_DND.pos = '';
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
    ? `↕ Höhe: ${startHeight} px (Doppelklick = Auto)`
    : formatResizeBadge(startSpan, startColStart);
  wgItem.appendChild(badge);
  wgItem.classList.add('wg-resizing');
  if (axis !== 'b') grid.classList.add('wg-grid-resizing');

  _resizeState = {
    axis, tabId, wid, wgItem, grid, badge,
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
      const nextH = clampWidgetHeight(Math.round((st.startHeight + dy) / 10) * 10);
      if (nextH !== st.curHeight) {
        st.curHeight = nextH;
        applyLiveWgBox(st.wgItem, { height: nextH });
        st.badge.textContent = `↕ Höhe: ${nextH} px (Doppelklick = Auto)`;
      }
      return;
    }

    const dx = ev.clientX - st.startX;
    if (Math.abs(dx) > 4) st.moved = true;

    if (st.axis === 'l') {
      const dCols = Math.round(dx / st.colW);
      const nextStart = Math.max(1, Math.min(st.visualEnd - st.minSpan, st.visualStart + dCols));
      const nextSpan = clampWidgetSpan(st.visualEnd - nextStart, st.minSpan);
      const effectiveStart = (nextStart === 1 && nextSpan >= WG_COLS) ? 0 : nextStart;
      if (nextSpan !== st.curSpan || effectiveStart !== st.curColStart) {
        st.curSpan = nextSpan;
        st.curColStart = effectiveStart;
        applyLiveWgBox(st.wgItem, { span: nextSpan, colStart: effectiveStart });
        st.badge.textContent = formatResizeBadge(nextSpan, effectiveStart);
      }
    } else {
      const rawSpan = st.startSpan + dx / st.colW;
      const maxAllowed = st.startColStart > 0 ? (WG_COLS - st.startColStart + 1) : WG_COLS;
      const nextSpan = Math.min(maxAllowed, snapWidgetSpan(rawSpan, st.minSpan));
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


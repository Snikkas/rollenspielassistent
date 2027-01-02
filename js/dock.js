// Gemeinsames rechtes Studio-Dock (Würfelassistent | Live-Log | Initiative | Notizen)
import {
  DOCK_TOOLS, STUDIO_DOCK_DEFAULT_W, STUDIO_DOCK_MIN_W, STUDIO_DOCK_MAX_W, WIN_DEFAULTS
} from './constants.js';
import { $, esc } from './utils.js';
import { icon } from './icons.js';
import { hooks } from './ui-hooks.js';
import {
  UI, DOCK, CN, INI,
  getWinState, saveDockPrefs, clampDockWidth, isDockTool, isWinOccluded,
  bringWinToFront, saveWinPref, animateWinTransition,
  getCampaignFilteredDiceFeed, isMobileLayout, syncBodyScrollLock
} from './state.js';

const DOCK_TAB_META = {
  dice: { id: 'dice', label: 'Würfel', fullLabel: 'Würfelassistent', icon: 'dice' },
  livedice: { id: 'livedice', label: 'Live-Log', fullLabel: 'Live-Würfellog', icon: 'liveDice' },
  ini: { id: 'ini', label: 'Initiative', fullLabel: 'Initiative-Reihenfolge', icon: 'initiative' },
  cnotes: { id: 'cnotes', label: 'Notizen', fullLabel: 'Kampagnennotizen', icon: 'notes' }
};

const DOCK_MOUNT_IDS = {
  dice: ['diceMount', 'diceBackdrop'],
  livedice: ['liveDiceMount', 'liveDiceBackdrop'],
  ini: ['iniMount', 'iniBackdrop'],
  cnotes: ['notesMount', 'notesBackdrop']
};

function callToolRenderer(k) {
  if (k === 'dice') hooks.renderDice?.();
  else if (k === 'livedice') hooks.renderLiveDice?.();
  else if (k === 'ini') hooks.renderInitiativeWindow?.();
  else if (k === 'cnotes') hooks.renderCampNotes?.();
}

function moveMountToFloatHost(mount, bd) {
  const host = UI.mapOpen ? document.body : ($('floatWinHost') || document.body);
  if (bd && bd.parentElement !== host) host.appendChild(bd);
  if (mount && mount.parentElement !== host) host.appendChild(mount);
}

function prepareToolForOpen(k) {
  if (k === 'dice') {
    hooks.ensureLobbyNeutralDiceOnOpen?.();
    if (!hooks.isLobbyNeutralDice?.()) {
      hooks.invalidateModsCache?.();
      hooks.syncDiceFromSheet?.();
    }
  } else if (k === 'livedice' || k === 'ini') {
    hooks.syncCloudRegistry?.(false);
  } else if (k === 'cnotes') {
    CN.confirmDelId = null;
  }
}

export function getMaxStudioDockWidth() {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  if (vw >= 1280) {
    const sbW = UI.sidebarCollapsed ? 60 : 248;
    return Math.min(STUDIO_DOCK_MAX_W, Math.max(STUDIO_DOCK_MIN_W, vw - sbW - 480));
  }
  if (vw >= 1024) {
    return Math.min(STUDIO_DOCK_MAX_W, Math.max(STUDIO_DOCK_MIN_W, vw - 64));
  }
  return Math.min(480, Math.max(300, vw));
}

export function getEffectiveDockWidth() {
  return clampDockWidth(DOCK.width, getMaxStudioDockWidth());
}

export function renderStudioDock() {
  const dockEl = $('studioDock');
  const tabsEl = $('studioDockTabs');
  const bdEl = $('dockBackdrop');
  if (!dockEl || !tabsEl) return;

  if (UI.mapOpen) {
    dockEl.classList.remove('is-open');
    dockEl.classList.add('is-collapsed');
    if (bdEl) { bdEl.hidden = true; bdEl.classList.remove('is-open'); }
    return;
  }

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const open = Boolean(DOCK.open);
  const effW = getEffectiveDockWidth();
  dockEl.classList.toggle('is-open', open);
  dockEl.classList.toggle('is-collapsed', !open);
  dockEl.style.setProperty('--dock-w', `${effW}px`);

  const showBd = Boolean(open && vw < 1280);
  if (bdEl) {
    bdEl.hidden = !showBd;
    bdEl.classList.toggle('is-open', showBd);
  }

  const liveDiceCnt = getCampaignFilteredDiceFeed().length;
  const iniCampId = hooks.getActiveInitiativeCampaignId?.();
  const iniSt = iniCampId ? hooks.getCampaignInitiative?.(iniCampId) : null;
  const iniActive = Boolean(iniSt?.active);
  const iniRound = iniActive ? Math.max(1, Number(iniSt?.round) || 1) : 0;

  let html = '';
  if (!open && vw >= 1024) {
    const railBtns = DOCK_TOOLS.map(k => {
      const m = DOCK_TAB_META[k];
      const st = getWinState(k);
      const isFloating = Boolean(st?.open && st?.floating && !isMobileLayout());
      let badgeHtml = '';
      if (k === 'livedice' && liveDiceCnt > 0) {
        badgeHtml = `<span data-live-dice-cnt="1" class="st-dock-rail-badge">${liveDiceCnt}</span>`;
      } else if (k === 'ini' && iniActive) {
        badgeHtml = `<span class="st-dock-rail-badge is-warn">R${iniRound}</span>`;
      }
      return `<button type="button" data-action="dock-select-tab" data-tab="${k}" aria-label="${esc(m.fullLabel)}" data-tip="${esc(m.fullLabel)}${isFloating ? ' (schwebend offen)' : ''}" class="st-dock-rail-btn${isFloating ? ' is-floating' : ''}">${icon(m.icon, 'w-4 h-4')}${badgeHtml}</button>`;
    }).join('');
    html = `<div class="st-dock-rail">
      <button type="button" data-action="toggle-studio-dock" aria-label="Werkzeug-Dock ausklappen" data-tip="Werkzeug-Dock ausklappen" class="st-dock-rail-btn st-dock-rail-expand">${icon('chevronsLeft', 'w-4 h-4')}</button>
      <div class="st-dock-rail-sep" aria-hidden="true"></div>
      <div class="st-dock-rail-group" role="tablist" aria-label="Studio-Werkzeuge" aria-orientation="vertical">${railBtns}</div>
    </div>`;
  } else if (open) {
    const activeTab = DOCK_TOOLS.includes(DOCK.activeTab) ? DOCK.activeTab : 'dice';
    const tabBtns = DOCK_TOOLS.map(k => {
      const m = DOCK_TAB_META[k];
      const st = getWinState(k);
      const isAct = activeTab === k;
      const isFloating = Boolean(st?.open && st?.floating && !isMobileLayout());
      let badgeHtml = '';
      if (k === 'livedice') {
        badgeHtml = `<span data-live-dice-cnt="1" class="st-dock-tab-cnt">${liveDiceCnt}</span>`;
      } else if (k === 'ini' && iniActive) {
        badgeHtml = `<span class="st-dock-tab-cnt is-warn">R${iniRound}</span>`;
      }
      return `<button type="button" role="tab" aria-selected="${isAct ? 'true' : 'false'}" data-action="dock-select-tab" data-tab="${k}" aria-label="${esc(m.fullLabel)}" data-tip="${esc(m.fullLabel)}${isFloating ? ' (schwebendes Fenster)' : ''}" class="st-dock-tab${isAct ? ' is-active' : ''}${isFloating ? ' is-floating' : ''}">${icon(m.icon, 'w-4 h-4')}<span class="st-dock-tab-lbl">${esc(m.label)}</span>${badgeHtml}</button>`;
    }).join('');
    const closeIcon = vw >= 1024 ? 'chevronsRight' : 'close';
    const closeTip = vw >= 1024 ? 'Dock einklappen' : 'Dock schließen';
    html = `<div class="st-dock-tabs-bar">
      <div class="st-dock-tablist" role="tablist" aria-label="Studio-Werkzeuge">${tabBtns}</div>
      <div class="st-dock-tab-acts">
        <button type="button" data-action="dock-undock" data-win="${esc(activeTab)}" aria-label="Als schwebendes Fenster abdocken" data-tip="Als schwebendes Fenster abdocken" class="st-win-btn hidden md:inline-flex">${icon('floatWin', 'w-3.5 h-3.5')}</button>
        <button type="button" data-action="close-studio-dock" aria-label="${closeTip}" data-tip="${closeTip}" class="st-win-btn">${icon(closeIcon, 'w-4 h-4')}</button>
      </div>
    </div>`;
  }

  if (tabsEl.dataset.sig !== html) {
    tabsEl.dataset.sig = html;
    tabsEl.innerHTML = html;
  }
}

export function syncDockOnToolOpen(k, mount, bd) {
  if (!isDockTool(k)) return;
  const dockBody = $('studioDockBody');
  DOCK_TOOLS.forEach(other => {
    if (other === k) return;
    const otherSt = getWinState(other);
    if (otherSt && otherSt.open && !otherSt.floating) {
      otherSt.open = false;
      const [mId, bId] = DOCK_MOUNT_IDS[other] || [];
      const om = mId ? $(mId) : null;
      const ob = bId ? $(bId) : null;
      if (om) {
        om.innerHTML = '';
        om.className = 'hidden';
        om.style.cssText = '';
        if (om.parentElement?.id === 'studioDockBody') moveMountToFloatHost(om, ob);
      }
      if (ob) ob.classList.add('hidden');
    }
  });
  DOCK.open = true;
  DOCK.activeTab = k;
  saveDockPrefs();
  if (bd) bd.classList.add('hidden');
  if (mount && dockBody && mount.parentElement !== dockBody) {
    dockBody.appendChild(mount);
  }
  if (mount) {
    mount.className = 'st-dock-pane';
    mount.style.cssText = '';
  }
  renderStudioDock();
}

export function syncDockOnToolClose(k) {
  if (!isDockTool(k)) return;
  const [mId, bId] = DOCK_MOUNT_IDS[k] || [];
  const mount = mId ? $(mId) : null;
  const bd = bId ? $(bId) : null;
  if (mount && mount.parentElement?.id === 'studioDockBody') {
    moveMountToFloatHost(mount, bd);
  }
  const anyDockedOpen = DOCK_TOOLS.some(t => {
    const s = getWinState(t);
    return Boolean(s && s.open && !s.floating);
  });
  if (DOCK.open && DOCK.activeTab === k && !anyDockedOpen) {
    DOCK.open = false;
  }
  renderStudioDock();
}

function pulseFloatingMount(k) {
  const [mId] = DOCK_MOUNT_IDS[k] || [];
  const m = mId ? $(mId) : null;
  if (!m) return;
  m.classList.remove('st-float-pulse');
  void m.offsetWidth;
  m.classList.add('st-float-pulse');
  setTimeout(() => { m.classList.remove('st-float-pulse'); }, 520);
}

export function openDockTool(k, { forceDock = false } = {}) {
  if (!isDockTool(k)) return;
  const st = getWinState(k);
  if (!st) return;
  prepareToolForOpen(k);

  if (UI.mapOpen) {
    st.floating = true;
    st.docked = false;
    st.open = true;
    if (k === 'ini') INI.collapsed = false;
    bringWinToFront(k);
    callToolRenderer(k);
    hooks.renderHeader?.();
    return;
  }

  if (!forceDock && !isMobileLayout() && st.open && st.floating) {
    if (k === 'ini') INI.collapsed = false;
    bringWinToFront(k);
    callToolRenderer(k);
    pulseFloatingMount(k);
    renderStudioDock();
    hooks.renderHeader?.();
    return;
  }

  DOCK_TOOLS.forEach(other => {
    if (other === k) return;
    const otherSt = getWinState(other);
    if (otherSt && otherSt.open && (isMobileLayout() || !otherSt.floating)) {
      otherSt.open = false;
      callToolRenderer(other);
    }
  });

  st.floating = false;
  st.docked = false;
  st.maximized = false;
  if (k === 'ini') INI.collapsed = false;
  st.open = true;
  DOCK.open = true;
  DOCK.activeTab = k;
  saveDockPrefs();
  bringWinToFront(k);
  callToolRenderer(k);
  renderStudioDock();
  hooks.renderHeader?.();
  syncBodyScrollLock();
}

export function toggleDockTool(k) {
  if (!isDockTool(k)) return;
  const st = getWinState(k);
  if (!st) return;
  if (UI.mapOpen) {
    if (st.open && isWinOccluded(k)) {
      bringWinToFront(k);
      if (k === 'ini') INI.collapsed = false;
    } else {
      st.open = !st.open;
      if (st.open) {
        prepareToolForOpen(k);
        st.floating = true;
        if (k === 'ini') INI.collapsed = false;
        bringWinToFront(k);
      }
    }
    callToolRenderer(k);
    hooks.renderHeader?.();
    return;
  }
  if (!isMobileLayout() && st.open && st.floating) {
    if (isWinOccluded(k)) {
      if (k === 'ini') INI.collapsed = false;
      bringWinToFront(k);
      callToolRenderer(k);
      pulseFloatingMount(k);
    } else {
      st.open = false;
      callToolRenderer(k);
    }
    renderStudioDock();
    hooks.renderHeader?.();
    return;
  }
  if (DOCK.open && DOCK.activeTab === k && st.open) {
    closeStudioDock();
    return;
  }
  openDockTool(k);
}

export function closeStudioDock() {
  DOCK.open = false;
  DOCK_TOOLS.forEach(k => {
    const st = getWinState(k);
    if (st && st.open && (isMobileLayout() || !st.floating)) {
      st.open = false;
      if (k === 'cnotes') CN.confirmDelId = null;
      callToolRenderer(k);
    }
  });
  renderStudioDock();
  hooks.renderHeader?.();
  syncBodyScrollLock();
}

export function toggleStudioDock() {
  if (DOCK.open) {
    closeStudioDock();
    return;
  }
  let target = DOCK_TOOLS.includes(DOCK.activeTab) ? DOCK.activeTab : 'dice';
  const targetSt = getWinState(target);
  if (!isMobileLayout() && targetSt?.open && targetSt?.floating) {
    const alt = DOCK_TOOLS.find(k => {
      const s = getWinState(k);
      return !(s?.open && s?.floating);
    });
    if (alt) target = alt;
  }
  openDockTool(target);
}

export function undockTool(k) {
  if (!isDockTool(k) || isMobileLayout()) return;
  const st = getWinState(k);
  if (!st) return;
  const dockEl = $('studioDock');
  const [mId] = DOCK_MOUNT_IDS[k] || [];
  const mount = mId ? $(mId) : null;
  const fromRect = dockEl?.classList.contains('is-open') ? dockEl.getBoundingClientRect() : (mount?.getBoundingClientRect() || null);
  const defCfg = WIN_DEFAULTS[k] || WIN_DEFAULTS.dice;
  const defW = Math.min(defCfg.w || 540, Math.max(320, window.innerWidth - 96));

  DOCK.open = false;
  st.floating = true;
  st.docked = false;
  st.maximized = false;
  st.open = true;
  if (st.x === null || st.y === null) {
    st.x = Math.max(16, window.innerWidth - defW - 64);
    st.y = 68;
  }
  saveWinPref(k);
  bringWinToFront(k);
  callToolRenderer(k);
  if (mount && fromRect && fromRect.width > 0) {
    animateWinTransition(k, mount, fromRect, {
      onViewportChanged: () => callToolRenderer(k)
    });
  }
  renderStudioDock();
  hooks.renderHeader?.();
  syncBodyScrollLock();
}

export function redockTool(k) {
  if (!isDockTool(k) || UI.mapOpen) return;
  const st = getWinState(k);
  if (!st) return;
  st.floating = false;
  st.docked = false;
  st.maximized = false;
  if (k === 'ini') INI.collapsed = false;
  saveWinPref(k);
  openDockTool(k, { forceDock: true });
}

export { STUDIO_DOCK_DEFAULT_W };

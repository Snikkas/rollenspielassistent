// Linke Studio-Seitenleiste (Workspace-Navigation & mobiler Slide-in-Drawer)
import { $, esc, isHex, isBetaMode, renderBetaBadgeHtml } from './utils.js';
import { icon } from './icons.js';
import { hooks } from './ui-hooks.js';
import {
  S, UI, CLOUD,
  getAccessibleCampaigns, getCharCampaignId, isEnemySheet,
  isGlobalGM, canToggleEnemyStatus, getUserAvatar, syncBodyScrollLock,
  getActiveLiveCampaignId
} from './state.js';
import { isCharLobbyVisible } from './account.js';

function isCurrentViewDark() {
  return document.documentElement.classList.contains('dark');
}

function campMapHref(campId) {
  const id = String(campId || '').trim();
  return id && id !== 'default' ? `?karte=1&camp=${encodeURIComponent(id)}` : '?karte=1';
}

export function renderSidebar() {
  const mount = $('sidebarMount');
  const backdrop = $('sidebarBackdrop');
  if (!mount) return;
  const loggedIn = Boolean(CLOUD.currentUser);
  try { document.body?.classList?.toggle('st-auth-gate', !loggedIn); } catch (_) {}
  if (!loggedIn) {
    mount.innerHTML = '';
    mount.dataset.sig = '';
    mount.hidden = true;
    mount.classList.remove('is-mobile-open');
    if (backdrop) {
      backdrop.hidden = true;
      backdrop.classList.remove('is-open');
    }
    syncBodyScrollLock();
    return;
  }
  mount.hidden = false;
  const collapsed = Boolean(UI.sidebarCollapsed);
  const mobileOpen = Boolean(UI.mobileNavOpen);
  mount.classList.toggle('is-collapsed', collapsed);
  mount.classList.toggle('is-mobile-open', mobileOpen);
  if (backdrop) {
    backdrop.hidden = !mobileOpen;
    backdrop.classList.toggle('is-open', mobileOpen);
  }
  syncBodyScrollLock();

  const homeOn = Boolean(UI.inHome && !UI.sheetLoaded);
  const lobbyOn = Boolean(UI.inLobby && !UI.sheetLoaded);
  const sheetOn = Boolean(UI.sheetLoaded);
  const camps = getAccessibleCampaigns(CLOUD.currentUser);
  const activeCampId = CLOUD.activeCampaignId || 'default';
  const heroList = (CLOUD.list || []).filter(ch => ch && !isEnemySheet(ch.id));
  const isGmOrAdmin = canToggleEnemyStatus();
  const isDark = isCurrentViewDark();
  const lobbyLogo = CLOUD.registry?.lobbyLogo || '';
  const liveCampId = getActiveLiveCampaignId();
  const mapHref = campMapHref(liveCampId);

  const charName = String(S.profile?.name || '').trim() || (isEnemySheet(S) ? 'Unbenannter NPC' : 'Unbenannter Held');
  const charAv = S.profile?.avatar || '';
  const charInit = charName.slice(0, 1).toUpperCase();

  const user = CLOUD.currentUser || '';
  const userAv = user ? getUserAvatar(user) : '';
  const userRole = CLOUD.isAdmin ? 'Admin' : (isGlobalGM(user) ? 'Spielleitung' : 'Spieler');

  const tip = (txt) => collapsed ? ` data-tip="${esc(txt)}"` : '';

  const campRowsHtml = camps.map(c => {
    const isAct = lobbyOn && activeCampId === c.id;
    const cnt = heroList.filter(ch => getCharCampaignId(ch.id) === c.id && isCharLobbyVisible(ch.id)).length;
    const rawCol = isHex(c.bgColor) ? c.bgColor : (isHex(c.color) ? c.color : '');
    const dotStyle = rawCol ? `style="--camp-c:${esc(rawCol)}"` : '';
    const isDef = c.id === 'default';
    const label = isDef ? (c.name || 'Allgemein') : (c.name || 'Kampagne');
    return `<div class="sb-camp-row">
      <a href="?lobby=1&amp;camp=${encodeURIComponent(c.id)}" data-action="sidebar-open-campaign" data-id="${esc(c.id)}" class="sb-item${isAct ? ' is-active' : ''}"${tip(`${label} (${cnt})`)} title="${esc(label)} (${cnt})" aria-current="${isAct ? 'page' : 'false'}">
        ${isDef ? icon('globe', 'w-3.5 h-3.5') : `<span class="sb-camp-dot" ${dotStyle} aria-hidden="true"></span>`}
        <span class="sb-item-lbl">${esc(label)}</span>
        <span class="sb-item-meta">${cnt}</span>
      </a>
      ${!isDef ? `<a href="${esc(campMapHref(c.id))}" class="sb-camp-map-lnk" data-tip="Karte öffnen: ${esc(label)}" aria-label="Karte öffnen: ${esc(label)}">${icon('map', 'w-3.5 h-3.5')}</a>` : ''}
    </div>`;
  }).join('');

  const html = `
    <div class="sb-hdr">
      <a href="${user ? '?home=1' : '?lobby=1'}" data-action="${user ? 'open-home' : 'open-lobby'}" class="sb-brand">
        <span class="sb-brand-mark">${lobbyLogo ? `<img src="${esc(lobbyLogo)}" alt=""/>` : icon('logo', 'w-4 h-4')}</span>
        <span class="sb-brand-txt">Scherbensturm</span>${renderBetaBadgeHtml({ compact: true })}
      </a>
      <button type="button" data-action="toggle-sidebar" class="sb-icon-btn hidden lg:inline-flex" aria-label="${collapsed ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen'}" data-tip="${collapsed ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen'}">
        ${icon(collapsed ? 'chevronsRight' : 'chevronsLeft', 'w-4 h-4')}
      </button>
      <button type="button" data-action="close-mobile-nav" class="sb-icon-btn lg:hidden" aria-label="Navigation schließen">
        ${icon('close', 'w-4 h-4')}
      </button>
    </div>

    <div class="sb-scroll" data-scroll-key="appSidebar">
      <nav class="sb-sec" aria-label="Bereiche">
        <a href="?home=1" data-action="open-home" class="sb-item${homeOn ? ' is-active' : ''}"${tip('Startseite')} aria-current="${homeOn ? 'page' : 'false'}">
          ${icon('home', 'w-4 h-4')}
          <span class="sb-item-lbl">Startseite</span>
        </a>
        <a href="?lobby=1${activeCampId !== 'default' ? `&amp;camp=${encodeURIComponent(activeCampId)}` : ''}" data-action="open-lobby" class="sb-item${lobbyOn ? ' is-active' : ''}"${tip('Lobby & Übersicht')} aria-current="${lobbyOn ? 'page' : 'false'}">
          ${icon('campaigns', 'w-4 h-4')}
          <span class="sb-item-lbl">Lobby &amp; Übersicht</span>
        </a>
        ${sheetOn ? `<div class="sb-active-char mt-1"${tip(`Geöffneter Bogen: ${charName}`)}>
          <span class="sb-active-char-av">${charAv ? `<img src="${esc(charAv)}" alt=""/>` : esc(charInit)}</span>
          <span class="sb-active-char-txt min-w-0 flex-1 flex flex-col">
            <span class="text-[11px] font-bold truncate leading-tight">${esc(charName)}</span>
            <span class="text-[10px] t-mut truncate leading-tight">${CLOUD.viewingRemote ? 'Ansichtsmodus' : 'Aktiver Bogen'}</span>
          </span>
        </div>` : ''}
      </nav>

      <div class="sb-sec">
        <div class="sb-sec-hdr">
          <span>Kampagnen</span>
          ${CLOUD.isAdmin ? `<button type="button" data-action="sidebar-new-campaign" class="sb-icon-btn !w-5 !h-5 !min-w-[20px]" aria-label="Neue Kampagne erstellen" data-tip="Neue Kampagne erstellen (Nur Admin)">${icon('plus', 'w-3.5 h-3.5')}</button>` : ''}
        </div>
        ${campRowsHtml || `<div class="sb-item-lbl px-2 py-1 text-xs t-mut">Keine Kampagnen</div>`}
      </div>

      <div class="sb-sec">
        <div class="sb-sec-hdr"><span>Werkzeuge</span></div>
        ${isGmOrAdmin ? `<button type="button" data-action="sidebar-open-npc-lib" class="sb-item"${tip('NSC-Bibliothek (Nur Spielleitung & Admin)')} title="NSC-Bibliothek (Nur Spielleitung & Admin)">
          ${icon('npc', 'w-4 h-4')}
          <span class="sb-item-lbl">NSC-Bibliothek</span>
          <span class="sb-item-meta st-badge-gm !py-0 !px-1.5 !text-[9px]" data-tip="Nur für Spielleitung &amp; Admin sichtbar">SL</span>
        </button>` : ''}
        <a href="${esc(mapHref)}" class="sb-item"${tip('Kampagnenkarte öffnen')}>
          ${icon('map', 'w-4 h-4')}
          <span class="sb-item-lbl">Kampagnenkarte</span>
        </a>
        <a href="?editor=1" class="sb-item"${tip('Offline-Karten-Editor öffnen')}>
          ${icon('mapEdit', 'w-4 h-4')}
          <span class="sb-item-lbl">Karten-Editor</span>
        </a>
        ${user ? `<button type="button" data-action="open-account-stats" class="sb-item"${tip('Spielzeit & Charakter-Statistiken')}>
          ${icon('barChart', 'w-4 h-4')}
          <span class="sb-item-lbl">Statistiken</span>
        </button>` : ''}
        <button type="button" data-action="open-info" class="sb-item"${tip('Regelwerk (Wiki) & Glossar')}>
          ${icon('book', 'w-4 h-4')}
          <span class="sb-item-lbl">Regelwerk (Wiki)</span>
        </button>
      </div>
    </div>

    <div class="sb-foot">
      ${user ? `<button type="button" data-action="open-user-profile" data-user="${esc(user)}" class="sb-user-row"${tip(`Eigenes Profil (${user})`)}>
        <span class="sb-user-av">${userAv ? `<img src="${esc(userAv)}" alt=""/>` : icon('user', 'w-4 h-4')}</span>
        <span class="sb-user-meta">
          <span class="sb-user-name">${esc(user)}</span>
          <span class="sb-user-role">${CLOUD.isAdmin
            ? `<span class="st-badge-admin !py-0 !px-1.5 !text-[9px]" data-tip="Admin-Modus aktiv – erweiterte Verwaltungs- und Zugriffsrechte">${icon('crown', 'w-2.5 h-2.5')}<span>Admin</span></span>`
            : (isGlobalGM(user)
              ? `<span class="st-badge-gm !py-0 !px-1.5 !text-[9px]" data-tip="Spielleitung – Zugriff auf Spielleiter-Funktionen und NSC-Bibliothek">${icon('shield', 'w-2.5 h-2.5')}<span>Spielleitung</span></span>`
              : esc(userRole))}</span>
        </span>
      </button>` : `<button type="button" data-action="open-home" class="sb-item"${tip('Anmelden / Registrieren')}>
        ${icon('login', 'w-4 h-4')}
        <span class="sb-item-lbl">Anmelden</span>
      </button>`}
      <div class="sb-foot-acts">
        <button type="button" data-action="toggle-dark" class="sb-icon-btn" aria-label="${isDark ? 'Zu Light Mode wechseln' : 'Zu Dark Mode wechseln'}" data-tip="${isDark ? 'Light Mode aktivieren' : 'Dark Mode aktivieren'}">
          ${icon(isDark ? 'sun' : 'moon', 'w-4 h-4')}
        </button>
        <button type="button" data-action="open-settings" class="sb-icon-btn" aria-label="Optionen &amp; Design" data-tip="Optionen &amp; Design">
          ${icon('settings', 'w-4 h-4')}
        </button>
        ${CLOUD.isAdmin ? `<button type="button" data-action="open-admin-panel" class="sb-icon-btn${CLOUD.isAdmin ? ' is-active is-admin-on' : ''}" aria-label="Admin-Verwaltung" data-tip="Admin-Modus aktiv – Verwaltung &amp; Einstellungen öffnen">
          ${icon('admin', 'w-4 h-4')}
        </button>` : ''}
        ${user ? `<button type="button" data-action="user-logout" class="sb-icon-btn" aria-label="Abmelden" data-tip="Abmelden">
          ${icon('logout', 'w-4 h-4')}
        </button>` : ''}
      </div>
      <div class="sb-foot-meta">
        <button type="button" data-action="open-privacy" class="sb-privacy-lnk" data-tip="Datenschutz &amp; Sicherheit">Datenschutz</button>
        ${isBetaMode() ? '<span class="opacity-65">Beta</span>' : ''}
      </div>
    </div>
  `;

  if (mount.dataset.sig !== html) {
    const prevSbScroll = mount.querySelector('.sb-scroll')?.scrollTop || 0;
    mount.dataset.sig = html;
    mount.innerHTML = html;
    if (prevSbScroll > 0) {
      const nextSb = mount.querySelector('.sb-scroll');
      if (nextSb) {
        nextSb.scrollTop = prevSbScroll;
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => { if (nextSb.isConnected) nextSb.scrollTop = prevSbScroll; });
        }
      }
    }
  }
}

export function toggleSidebarCollapsed() {
  UI.sidebarCollapsed = !UI.sidebarCollapsed;
  try {
    localStorage.setItem('scherbensturm_sidebar_collapsed', UI.sidebarCollapsed ? '1' : '0');
  } catch (_) {}
  renderSidebar();
  hooks.renderStudioDock?.();
}

export function openMobileNav() {
  UI.mobileNavOpen = true;
  renderSidebar();
}

export function closeMobileNav() {
  if (!UI.mobileNavOpen) return;
  UI.mobileNavOpen = false;
  renderSidebar();
}

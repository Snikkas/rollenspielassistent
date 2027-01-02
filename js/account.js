// Startseite, Spielzeit und optionale Bogen-Stats.
// Additive Felder only. Fehlende Flags = bisheriges Verhalten.
// charLobby[id] === false → privat. Fehlend oder true → in der Lobby sichtbar.
// Bestehende user-Records werden nicht gelöscht und nicht neu gehasht.

import { $, esc, toInt, isHex, renderBetaBadgeHtml } from './utils.js';
import { hooks } from './ui-hooks.js';
import { icon } from './icons.js';
import {
  CLOUD, UI, S, saveRegistryLocal, getCharOwner, getCharCampaignId, isEnemySheet,
  findUserKeyByName, getUserAvatar, toast, getCampaigns, getAccessibleCampaigns,
  canManageCampaign, isGlobalGM, findDuplicateCharacterName, getNewCharImportItems
} from './state.js';

const PLAY_CAP_MS = 90000;
const STAT_KEYS = ['rolls', 'ok', 'fail', 'egSum', 'megSum', 'dmgOut', 'dmgOutN', 'dmgIn', 'dmgInN', 'rests', 'pauses'];

let beatAt = 0;
let playTimer = 0;
let playSyncTimer = 0;
let confirmKey = '';
const openStatIds = new Set();

function userKey() {
  return CLOUD.currentUser ? (findUserKeyByName(CLOUD.currentUser) || '') : '';
}

function userRec() {
  const key = userKey();
  const rec = key ? CLOUD.registry?.users?.[key] : null;
  return rec && !rec._deleted ? rec : null;
}

function owns(charId) {
  const me = String(CLOUD.currentUser || '').trim().toLowerCase();
  if (!me || !charId) return false;
  return String(getCharOwner(charId) || '').trim().toLowerCase() === me;
}

export function isCharLobbyVisible(charId) {
  return CLOUD.registry?.charLobby?.[charId] !== false;
}

export function markCharPrivate(charId) {
  const cid = String(charId || '').trim();
  if (!cid) return;
  if (!CLOUD.registry.charLobby || typeof CLOUD.registry.charLobby !== 'object') CLOUD.registry.charLobby = {};
  CLOUD.registry.charLobby[cid] = false;
}

export function markCharLobbyVisible(charId) {
  const cid = String(charId || '').trim();
  if (!cid) return;
  if (!CLOUD.registry.charLobby || typeof CLOUD.registry.charLobby !== 'object') CLOUD.registry.charLobby = {};
  CLOUD.registry.charLobby[cid] = true;
}

export function dropCharAccountMeta(charId) {
  const cid = String(charId || '').trim();
  if (!cid || !CLOUD.registry) return;
  if (CLOUD.registry.charLobby) delete CLOUD.registry.charLobby[cid];
  if (CLOUD.registry.charStats) delete CLOUD.registry.charStats[cid];
  Object.values(CLOUD.registry.users || {}).forEach(rec => {
    if (rec && Array.isArray(rec.charOrder)) rec.charOrder = rec.charOrder.filter(id => id !== cid);
  });
}

function blankStat(on) {
  const out = { on: Boolean(on), rev: 1 };
  STAT_KEYS.forEach(k => { out[k] = 0; });
  return out;
}

function statOf(charId, create) {
  if (!CLOUD.registry.charStats || typeof CLOUD.registry.charStats !== 'object') {
    if (!create) return null;
    CLOUD.registry.charStats = {};
  }
  const cur = CLOUD.registry.charStats[charId];
  if (!cur || typeof cur !== 'object') {
    if (!create) return null;
    CLOUD.registry.charStats[charId] = blankStat(false);
  }
  return CLOUD.registry.charStats[charId];
}

function bump(st) {
  st.rev = Math.max(0, toInt(st.rev, 0)) + 1;
}

function captureOpenStats() {
  document.querySelectorAll('details[data-stat-char]').forEach(el => {
    const id = el.getAttribute('data-stat-char') || '';
    if (!id) return;
    if (el.open) openStatIds.add(id);
    else openStatIds.delete(id);
  });
}
function persistStats() {
  captureOpenStats();
  saveRegistryLocal();
  clearTimeout(playSyncTimer);
  playSyncTimer = setTimeout(() => hooks.syncCloudRegistry?.(true), 1500);
  if (UI.modal === 'accountStats' || UI.modal === 'settings') hooks.renderModal?.();
  if (UI.inHome && !UI.sheetLoaded) hooks.renderMain?.();
}

export function noteRollStats(charId, rolls) {
  const cid = String(charId || '').trim();
  if (!cid || !owns(cid) || isEnemySheet(cid)) return;
  const st = statOf(cid, false);
  if (!st?.on || !Array.isArray(rolls) || !rolls.length) return;
  rolls.forEach(r => {
    if (!r) return;
    st.rolls += 1;
    const eg = Math.max(0, toInt(r.eg, 0));
    const meg = Math.max(0, toInt(r.meg, 0));
    if (r.ok) {
      st.ok += 1;
      st.egSum += eg;
    } else {
      st.fail += 1;
      st.megSum += meg;
    }
  });
  bump(st);
  persistStats();
}

export function noteDamageDealt(charId, amount) {
  const cid = String(charId || '').trim();
  const n = Math.max(0, toInt(amount, 0));
  if (!cid || n <= 0 || !owns(cid)) return;
  const st = statOf(cid, false);
  if (!st?.on) return;
  st.dmgOut += n;
  st.dmgOutN += 1;
  bump(st);
  persistStats();
}

export function noteDamageTaken(charId, amount) {
  const cid = String(charId || '').trim();
  const n = Math.max(0, toInt(amount, 0));
  if (!cid || n <= 0) return;
  const st = statOf(cid, false);
  if (!st?.on) return;
  st.dmgIn += n;
  st.dmgInN += 1;
  bump(st);
  persistStats();
}

export function noteCharRest(kind) {
  if (UI.inLobby || UI.inHome || !UI.sheetLoaded || CLOUD.viewingRemote) return;
  const cid = String(S.charId || '').trim();
  if (!cid || !owns(cid) || isEnemySheet(cid)) return;
  const st = statOf(cid, false);
  if (!st?.on) return;
  if (kind === 'pause') st.pauses += 1;
  else if (kind === 'rest') st.rests += 1;
  else return;
  bump(st);
  persistStats();
}

export function presenceCounts() {
  if (!CLOUD.currentUser || document.visibilityState !== 'visible') return false;
  if (UI.mapOpen) {
    const q = new URLSearchParams(window.location.search);
    return q.get('karte') === '1' && q.get('editor') !== '1';
  }
  if (UI.inHome || UI.inLobby || !UI.sheetLoaded || CLOUD.viewingRemote) return false;
  const cid = String(S.charId || '').trim();
  return Boolean(cid && owns(cid) && !isEnemySheet(cid));
}

function addPlayMs(ms) {
  const rec = userRec();
  if (!rec || ms <= 0) return;
  rec.playMs = Math.max(0, toInt(rec.playMs, 0)) + ms;
  if (rec.playGen == null) rec.playGen = 0;
  saveRegistryLocal();
  clearTimeout(playSyncTimer);
  playSyncTimer = setTimeout(() => hooks.syncCloudRegistry?.(true), 20000);
  const readout = document.querySelector('[data-play-readout]');
  if (readout) readout.textContent = formatPlay(rec.playMs);
  else if (UI.modal === 'accountStats') hooks.renderModal?.();
}

export function flushAccountPresence(syncNow) {
  const now = Date.now();
  if (beatAt) {
    const elapsed = Math.min(PLAY_CAP_MS, Math.max(0, now - beatAt));
    beatAt = presenceCounts() ? now : 0;
    if (elapsed >= 1000) addPlayMs(elapsed);
  } else if (presenceCounts()) {
    beatAt = now;
  }
  if (syncNow) {
    clearTimeout(playSyncTimer);
    hooks.syncCloudRegistry?.(true);
  }
}

export function startAccountPresence() {
  if (playTimer) return;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushAccountPresence(true);
      beatAt = 0;
    } else if (presenceCounts()) {
      beatAt = Date.now();
    }
  });
  playTimer = setInterval(() => {
    if (document.visibilityState === 'visible') flushAccountPresence(false);
  }, 10000);
  if (presenceCounts()) beatAt = Date.now();
}

export function formatPlay(ms) {
  const total = Math.max(0, Math.floor(toInt(ms, 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min ${s} s`;
  return `${s} s`;
}

function avg(sum, n) {
  const d = Math.max(0, toInt(n, 0));
  if (!d) return '–';
  const v = toInt(sum, 0) / d;
  return (Math.round(v * 10) / 10).toLocaleString('de-DE');
}

export function ownCharacters() {
  const me = String(CLOUD.currentUser || '').trim().toLowerCase();
  if (!me) return [];
  const list = (CLOUD.list || []).filter(ch => ch && ch.id && !isEnemySheet(ch.id) && String(getCharOwner(ch.id) || '').toLowerCase() === me);
  const order = Array.isArray(userRec()?.charOrder) ? userRec().charOrder : [];
  const idx = new Map(order.map((id, i) => [id, i]));
  return list.slice().sort((a, b) => {
    const ia = idx.has(a.id) ? idx.get(a.id) : 1e9;
    const ib = idx.has(b.id) ? idx.get(b.id) : 1e9;
    if (ia !== ib) return ia - ib;
    return String(a.name || '').localeCompare(String(b.name || ''), 'de');
  });
}

function campName(id) {
  const cid = String(id || 'default');
  const c = getCampaigns().find(x => x && x.id === cid);
  if (!c || c.id === 'default') return 'Ohne Kampagne';
  return c.name || 'Kampagne';
}

export function renderMfaLoginStepHtml({ compact = false } = {}) {
  const useBackup = Boolean(UI.mfaUseBackup);
  const padCls = compact ? 'p-3.5 sm:p-4 space-y-3' : 'p-4 sm:p-5 space-y-3.5';
  return `<form id="formLobbyAuth" data-mfa-step="1" class="subcard ${padCls} min-w-0">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <span class="w-8 h-8 rounded-lg border border-[var(--accB)] bg-[var(--accS)] text-[var(--accT)] inline-flex items-center justify-center shrink-0">${icon('smartphone', 'w-4 h-4')}</span>
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-bold text-[var(--txt)] leading-tight">Zwei-Faktor-Bestätigung</div>
          <div class="text-[11px] t-mut truncate">${esc(UI.mfaPendingUser || '')}</div>
        </div>
      </div>
      <span class="st-chip is-acc">${icon('shield', 'w-3 h-3')}<span>${useBackup ? 'Backup-Code' : 'Authenticator'}</span></span>
    </div>
    <p class="text-xs t-mut leading-relaxed">${useBackup
      ? 'Gib einen deiner ungenutzten 8-stelligen Einmal-Backup-Codes ein (z. B. XXXX-XXXX). Jeder Code funktioniert genau einmal.'
      : 'Öffne deine Authenticator-App und gib den aktuellen 6-stelligen Sicherheitscode für Scherbensturm ein.'}</p>
    <div class="space-y-1.5 min-w-0">
      <label for="inpLobbyMfaCode" class="block text-[10px] font-bold t-mut">${useBackup ? 'EINMAL-BACKUP-CODE' : '6-STELLIGER CODE'}</label>
      <input id="inpLobbyMfaCode" type="text" inputmode="${useBackup ? 'text' : 'numeric'}" autocomplete="${useBackup ? 'off' : 'one-time-code'}" spellcheck="false" enterkeyhint="go" maxlength="${useBackup ? '16' : '10'}" placeholder="${useBackup ? 'XXXX-XXXX' : '000 000'}" class="inp st-otp-inp w-full py-2.5 px-3 font-bold text-center"/>
      <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <label class="inline-flex items-start gap-2 text-[11px] sm:text-xs t-mut cursor-pointer select-none min-w-0" data-tip="Speichert ein signiertes HttpOnly-Cookie für 30 Tage auf diesem Gerät. „Überall abmelden“, Passwort- oder 2FA-Änderung heben das Vertrauen sofort wieder auf.">
          <input id="chkLobbyTrustDevice" type="checkbox" ${UI.mfaTrustDevice !== false ? 'checked' : ''} class="rounded mt-0.5 shrink-0"/>
          <span class="leading-snug">Diesem Gerät 30 Tage vertrauen <span class="hidden sm:inline">(kein erneuter 2FA-Code auf diesem Gerät)</span></span>
        </label>
        <button type="button" data-action="auth-mfa-toggle-backup" class="btn btn-ghost py-1 px-2 text-[11px] font-semibold text-acc ml-auto shrink-0">${icon('key', 'w-3.5 h-3.5')}<span>${useBackup ? '6-stelligen App-Code verwenden' : 'Backup-Code verwenden'}</span></button>
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
      <button type="button" data-action="auth-mfa-back" class="btn py-1.5 px-3 text-xs font-semibold">${icon('chevronLeft', 'w-3.5 h-3.5')}<span>Zurück</span></button>
      <button type="submit" class="btn btn-pri py-2 px-4 text-xs sm:text-sm font-bold">${icon('login', 'w-3.5 h-3.5')}<span>Bestätigen &amp; anmelden</span></button>
    </div>
  </form>`;
}

function authFormHtml() {
  if (UI.mfaPendingUser) {
    return `<div class="space-y-2.5 min-w-0">
      ${renderMfaLoginStepHtml({ compact: false })}
      <div id="lobbyAuthErr" role="alert" data-action="dismiss-lobby-auth-err" class="${UI.lobbyAuthError ? '' : 'hidden '}st-alert-err flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"><span id="lobbyAuthErrMsg" class="break-words">${esc(UI.lobbyAuthError || '')}</span><button type="button" data-action="dismiss-lobby-auth-err" aria-label="Fehlermeldung schließen" class="btn btn-ghost !p-1 shrink-0">${icon('close', 'w-3.5 h-3.5')}</button></div>
    </div>`;
  }
  const isReg = UI.authMode === 'register';
  const needInvite = Boolean(isReg && CLOUD.inviteRequired !== false && CLOUD.hasAnyUsers !== false);
  const notCfg = CLOUD.authConfigured === false;
  const offline = CLOUD.authServerAvailable === false;
  return `<div class="space-y-2.5 min-w-0">
    ${notCfg ? `<div role="alert" class="p-3 rounded-lg border border-[var(--st-warn-b)] bg-[var(--st-warn-s)] text-[var(--st-warn)] text-xs font-semibold flex items-start gap-2">
      ${icon('alertTriangle', 'w-4 h-4 mt-0.5 shrink-0')}
      <span>Server-Konfiguration unvollständig: <code class="font-mono">AUTH_SECRET</code> ist in Netlify noch nicht hinterlegt. Anmeldung ist bis dahin gesperrt.</span>
    </div>` : ''}
    ${!notCfg && offline ? `<div role="alert" class="p-3 rounded-lg border border-[var(--st-warn-b)] bg-[var(--st-warn-s)] text-[var(--st-warn)] text-xs font-semibold flex items-start gap-2">
      ${icon('alertTriangle', 'w-4 h-4 mt-0.5 shrink-0')}
      <span>Auth-Server derzeit nicht erreichbar. Bitte prüfe deine Verbindung oder versuche es später erneut.</span>
    </div>` : ''}
    <form id="formLobbyAuth" class="subcard p-4 sm:p-5 space-y-3.5 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="inline-flex items-center gap-1 p-1 rounded-lg border bdr-line bg-[var(--st-subtle)]" role="tablist" aria-label="Anmeldung oder Registrierung">
          <button type="button" role="tab" aria-selected="${!isReg}" data-action="auth-mode-login" class="btn ${!isReg ? 'btn-pri' : 'btn-ghost'} py-1.5 px-3 text-xs font-bold">${icon('login', 'w-3.5 h-3.5')}<span>Anmelden</span></button>
          <button type="button" role="tab" aria-selected="${isReg}" data-action="auth-mode-register" class="btn ${isReg ? 'btn-ok' : 'btn-ghost'} py-1.5 px-3 text-xs font-bold">${icon('userPlus', 'w-3.5 h-3.5')}<span>Registrieren</span></button>
        </div>
        ${!isReg ? `<button type="button" data-action="open-emergency-recovery" class="btn btn-ghost py-1 px-2 text-[11px] font-semibold t-mut hover:text-[var(--txt)]">${icon('key', 'w-3.5 h-3.5')}<span>Inhaber-Notfall-Zugang</span></button>` : ''}
      </div>
      <p class="text-xs t-mut leading-relaxed">${isReg
        ? (needInvite ? 'Erstelle deinen Account mit einem gültigen Gruppen-Einladungscode (mindestens 8 Zeichen Passwort).' : 'Erstelle dein Spieler-Profil (mindestens 8 Zeichen Passwort).')
        : 'Dein Spielername bleibt dein bestehendes Profil. Bestehende Passwörter werden beim Anmelden automatisch sicher aktualisiert.'}</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div class="min-w-0">
          <label for="inpLobbyUser" class="block text-[10px] font-bold t-mut mb-1">SPIELERNAME</label>
          <input id="inpLobbyUser" type="text" autocomplete="username" enterkeyhint="next" placeholder="Dein Spielername..." class="inp w-full py-2 px-3 text-xs sm:text-sm font-semibold"/>
        </div>
        <div class="min-w-0">
          <label for="inpLobbyPass" class="block text-[10px] font-bold t-mut mb-1">${isReg ? 'PASSWORT (MIND. 8 ZEICHEN)' : 'PASSWORT'}</label>
          <div class="st-pass-wrap">
            <input id="inpLobbyPass" type="password" autocomplete="${isReg ? 'new-password' : 'current-password'}" enterkeyhint="${isReg ? 'next' : 'go'}" placeholder="${isReg ? 'Mindestens 8 Zeichen...' : 'Passwort...'}" class="inp w-full py-2 px-3 text-xs sm:text-sm font-semibold"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpLobbyPass" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye', 'w-4 h-4')}</button>
          </div>
        </div>
        ${isReg ? `<div class="min-w-0">
          <label for="inpLobbyPass2" class="block text-[10px] font-bold t-mut mb-1">PASSWORT WIEDERHOLEN</label>
          <div class="st-pass-wrap">
            <input id="inpLobbyPass2" type="password" autocomplete="new-password" enterkeyhint="${needInvite ? 'next' : 'done'}" placeholder="Passwort wiederholen..." class="inp w-full py-2 px-3 text-xs sm:text-sm font-semibold"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpLobbyPass2" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye', 'w-4 h-4')}</button>
          </div>
        </div>` : ''}
        ${needInvite ? `<div class="min-w-0">
          <label for="inpLobbyInvite" class="block text-[10px] font-bold t-mut mb-1">EINLADUNGSCODE</label>
          <input id="inpLobbyInvite" type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" placeholder="z. B. STURM-XXXX-XXXX" class="inp w-full py-2 px-3 text-xs sm:text-sm font-semibold font-mono"/>
        </div>` : ''}
      </div>
      <div class="flex flex-wrap items-center ${isReg ? 'justify-end' : 'justify-between'} gap-2 pt-1">
        ${!isReg ? `<label class="inline-flex items-center gap-2 text-xs t-mut cursor-pointer select-none" data-tip="Speichert deine Sitzung per sicherem HttpOnly-Cookie für 30 Tage und verlängert sie bei aktiver Nutzung automatisch.">
          <input id="chkLobbyRemember" type="checkbox" ${UI.authRememberMe !== false ? 'checked' : ''} class="rounded shrink-0"/>
          <span>Angemeldet bleiben (30 Tage)</span>
        </label>` : ''}
        ${isReg
          ? `<button type="submit" class="btn btn-ok py-2 px-4 text-xs sm:text-sm font-bold">${icon('userPlus', 'w-3.5 h-3.5')}<span>Registrieren</span></button>`
          : `<button type="submit" class="btn btn-pri py-2 px-4 text-xs sm:text-sm font-bold">${icon('login', 'w-3.5 h-3.5')}<span>Anmelden</span></button>`}
      </div>
    </form>
    <div id="lobbyAuthErr" role="alert" data-action="dismiss-lobby-auth-err" class="${UI.lobbyAuthError ? '' : 'hidden '}st-alert-err flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"><span id="lobbyAuthErrMsg" class="break-words">${esc(UI.lobbyAuthError || '')}</span><button type="button" data-action="dismiss-lobby-auth-err" aria-label="Fehlermeldung schließen" class="btn btn-ghost !p-1 shrink-0">${icon('close', 'w-3.5 h-3.5')}</button></div>
  </div>`;
}

export function renderNewCharModeTabsHtml() {
  const isImp = CLOUD.newCharMode === 'import';
  return `<div class="inline-flex items-center gap-1 p-0.5 rounded-lg border bdr-line bg-[var(--surf2)]" role="tablist" aria-label="Erstellungsmodus">
    <button type="button" role="tab" aria-selected="${!isImp ? 'true' : 'false'}" data-action="new-char-mode" data-mode="blank" class="btn !py-1 !px-2 text-[11px] font-semibold ${!isImp ? 'btn-ok' : 'btn-ghost'}">${icon('plus', 'w-3 h-3')}<span>Leerer Bogen</span></button>
    <button type="button" role="tab" aria-selected="${isImp ? 'true' : 'false'}" data-action="new-char-mode" data-mode="import" class="btn !py-1 !px-2 text-[11px] font-semibold ${isImp ? 'btn-ok' : 'btn-ghost'}">${icon('upload', 'w-3 h-3')}<span>Aus .json importieren</span></button>
  </div>`;
}

export function renderNewCharImportBodyHtml({ nameInputId, campaignSelectHtml = '', confirmAction, hintText = '' }) {
  const items = getNewCharImportItems();
  const busy = Boolean(CLOUD.newCharImportBusy);
  const errBox = CLOUD.newCharImportError
    ? `<div role="alert" class="rounded-lg border px-2.5 py-2 text-xs font-semibold flex items-start gap-2 min-w-0" style="border-color:var(--st-danger-b);background:var(--st-danger-s);color:var(--st-danger)">${icon('alertTriangle', 'w-3.5 h-3.5 shrink-0 mt-0.5')}<span class="min-w-0 break-words">${esc(CLOUD.newCharImportError)}</span></div>`
    : '';
  if (!items.length) {
    return `<div class="space-y-2.5 min-w-0">
      <div data-new-char-dropzone="1" class="rounded-xl border border-dashed bdr-line bg-[var(--surf2)] p-4 text-center space-y-2 transition-colors">
        <div class="inline-flex items-center justify-center w-9 h-9 rounded-xl border mx-auto" style="border-color:var(--st-ok-b);background:var(--st-ok-s);color:var(--st-ok)">${icon('upload', 'w-4 h-4')}</div>
        <div class="text-xs font-bold">Eine oder mehrere Charakter-Dateien (.json) auswählen oder hierher ziehen</div>
        <p class="text-[11px] t-mut max-w-md mx-auto leading-relaxed">Erstellt pro Datei einen komplett eigenständigen neuen Charakterbogen mit eigener ID – auch bei gleichem Namen oder im Bulk.</p>
        <div class="pt-1">
          <button type="button" data-action="new-char-pick-json" class="btn btn-ok py-1.5 px-3.5 text-xs font-bold">${icon('upload', 'w-3.5 h-3.5')}<span>.json-Datei(en) wählen</span></button>
        </div>
      </div>
      ${errBox}
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button type="button" data-action="create-user-char-cancel" class="btn py-1.5 px-3 text-xs">Abbrechen</button>
      </div>
    </div>`;
  }
  if (items.length === 1) {
    const single = items[0];
    const pv = single.preview;
    const effName = String(CLOUD.newCharName || single.name || pv.name || '').trim();
    const dup = findDuplicateCharacterName(effName);
    const subParts = [pv.ancestry, pv.concept].filter(Boolean).join(' · ');
    const avatarHtml = pv.avatar
      ? `<img src="${esc(pv.avatar)}" alt="" class="w-10 h-10 rounded-lg object-cover border bdr-line shrink-0"/>`
      : `<div class="w-10 h-10 rounded-lg border bdr-line bg-[var(--surf2)] flex items-center justify-center shrink-0 t-mut">${icon('user', 'w-5 h-5')}</div>`;
    return `<div class="space-y-2.5 min-w-0">
      <div data-new-char-dropzone="1" class="rounded-xl border bdr-line bg-[var(--surf2)] p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
        <div class="flex items-center gap-2.5 min-w-0">
          ${avatarHtml}
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              <span class="inline-flex items-center gap-1 text-xs font-bold min-w-0 truncate">${icon('fileText', 'w-3.5 h-3.5 t-mut shrink-0')}<span class="truncate">${esc(single.fileName || CLOUD.newCharImportFileName || 'charakter.json')}</span></span>
              <span class="st-chip is-ok">Stufe ${pv.level}</span>
              ${pv.wasEnemy ? `<span class="st-chip is-info">NSC-Export → Charakter</span>` : ''}
            </div>
            ${subParts ? `<div class="text-[11px] t-mut truncate">${esc(subParts)}</div>` : ''}
            <div class="flex flex-wrap items-center gap-1">
              <span class="st-chip">${pv.skillsCount} Fertigkeiten</span>
              <span class="st-chip">${pv.powersCount} Kräfte/Augmente</span>
              <span class="st-chip">${pv.itemsCount} Ausrüstung</span>
              ${pv.formsCount > 1 ? `<span class="st-chip">${pv.formsCount} Formen</span>` : ''}
            </div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          <button type="button" data-action="new-char-add-json" ${busy ? 'disabled' : ''} class="btn py-1 px-2.5 text-[11px]">${icon('plus', 'w-3 h-3')}<span>Weitere</span></button>
          <button type="button" data-action="new-char-pick-json" ${busy ? 'disabled' : ''} class="btn py-1 px-2.5 text-[11px]">Andere</button>
          <button type="button" data-action="new-char-clear-json" ${busy ? 'disabled' : ''} class="btn btn-ghost py-1 px-2 text-[11px]">Entfernen</button>
        </div>
      </div>
      ${errBox}
      <div class="grid grid-cols-1 ${campaignSelectHtml ? 'sm:grid-cols-2 lg:grid-cols-12' : ''} gap-2.5 items-end min-w-0">
        <div class="${campaignSelectHtml ? 'lg:col-span-7' : ''} min-w-0">
          <label for="${esc(nameInputId)}" class="block text-[11px] font-semibold t-mut mb-1">Charakter-Name (optional anpassbar)</label>
          <input id="${esc(nameInputId)}" type="text" value="${esc(CLOUD.newCharName || single.name || '')}" placeholder="Name aus Export" class="inp w-full min-w-0 py-1.5 px-2.5 text-sm font-semibold"/>
        </div>
        ${campaignSelectHtml ? `<div class="lg:col-span-5 min-w-0">${campaignSelectHtml}</div>` : ''}
      </div>
      <div id="newCharDupHint" class="${dup ? '' : 'hidden '}rounded-lg border px-2.5 py-1.5 text-[11px] font-medium flex items-start gap-2 min-w-0" style="border-color:var(--st-info-b);background:var(--st-info-s);color:var(--st-info)">
        ${icon('info', 'w-3.5 h-3.5 shrink-0 mt-0.5')}
        <span id="newCharDupHintText" class="min-w-0 break-words">${dup ? `Ein Charakter namens „${esc(dup.name)}“ existiert bereits – beim Import wird automatisch eine eigene ID angelegt, sodass keine Konflikte entstehen.` : ''}</span>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs t-mut">
        <span class="min-w-0">${esc(hintText)}</span>
        <div class="flex flex-wrap items-center gap-2 shrink-0 ml-auto">
          <button type="button" data-action="create-user-char-cancel" ${busy ? 'disabled' : ''} class="btn py-1.5 px-3 text-xs">Abbrechen</button>
          <button type="button" data-action="${esc(confirmAction)}" data-open="0" ${busy ? 'disabled' : ''} class="btn py-1.5 px-3 text-xs font-bold">${icon('upload', 'w-3.5 h-3.5')}<span>${busy ? 'Importiere…' : 'Erstellen'}</span></button>
          <button type="button" data-action="${esc(confirmAction)}" data-open="1" ${busy ? 'disabled' : ''} class="btn btn-ok py-1.5 px-3.5 text-xs font-bold">${icon('upload', 'w-3.5 h-3.5')}<span>${busy ? 'Importiere…' : 'Erstellen &amp; öffnen'}</span></button>
        </div>
      </div>
    </div>`;
  }
  const rowsHtml = items.map((it) => {
    const pv = it.preview || {};
    const effNm = String(it.name || pv.name || '').trim();
    const dup = findDuplicateCharacterName(effNm);
    const avHtml = pv.avatar
      ? `<img src="${esc(pv.avatar)}" alt="" class="w-8 h-8 rounded-lg object-cover border bdr-line shrink-0"/>`
      : `<div class="w-8 h-8 rounded-lg border bdr-line bg-[var(--surf)] flex items-center justify-center shrink-0 t-mut">${icon('user', 'w-4 h-4')}</div>`;
    return `<div class="rounded-lg border bdr-line bg-[var(--surf)] p-2 flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
      <div class="flex items-center gap-2 min-w-0 flex-1">
        ${avHtml}
        <div class="min-w-0 flex-1 space-y-1">
          <input type="text" data-new-char-item-name="${esc(it.id)}" value="${esc(it.name || '')}" placeholder="Name aus Export" aria-label="Name für ${esc(it.fileName)}" class="inp w-full min-w-0 py-1 px-2 text-xs font-semibold"/>
          <div class="flex flex-wrap items-center gap-1 text-[10px] t-mut">
            <span class="truncate max-w-[180px]" title="${esc(it.fileName)}">${esc(it.fileName)}</span>
            <span class="st-chip is-ok">St. ${pv.level || 1}</span>
            <span class="st-chip">${pv.skillsCount || 0} Fert.</span>
            <span class="st-chip">${pv.powersCount || 0} Kräfte</span>
            ${pv.wasEnemy ? `<span class="st-chip is-info">NSC → Char</span>` : ''}
            ${dup ? `<span class="st-chip is-info" title="Existiert bereits – erhält eigene ID">Eigene ID</span>` : ''}
          </div>
        </div>
      </div>
      <button type="button" data-action="new-char-remove-item" data-id="${esc(it.id)}" ${busy ? 'disabled' : ''} aria-label="${esc(it.fileName)} entfernen" title="Aus Liste entfernen" class="btn btn-ghost !p-1.5 shrink-0 self-end sm:self-center">${icon('close', 'w-3.5 h-3.5')}</button>
    </div>`;
  }).join('');
  return `<div class="space-y-2.5 min-w-0">
    <div data-new-char-dropzone="1" class="rounded-xl border bdr-line bg-[var(--surf2)] p-2.5 sm:p-3 space-y-2 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="st-chip is-ok">${items.length} Dateien bereit</span>
          <span class="text-[11px] t-mut">Weitere .json-Dateien einfach hierher ziehen</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          <button type="button" data-action="new-char-add-json" ${busy ? 'disabled' : ''} class="btn py-1 px-2.5 text-[11px]">${icon('plus', 'w-3 h-3')}<span>Weitere hinzufügen</span></button>
          <button type="button" data-action="new-char-clear-json" ${busy ? 'disabled' : ''} class="btn btn-ghost py-1 px-2 text-[11px]">Alle entfernen</button>
        </div>
      </div>
      <div class="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">${rowsHtml}</div>
    </div>
    ${errBox}
    ${campaignSelectHtml ? `<div class="min-w-0 max-w-md">${campaignSelectHtml}</div>` : ''}
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs t-mut">
      <span class="min-w-0">${esc(hintText)}</span>
      <div class="flex flex-wrap items-center gap-2 shrink-0 ml-auto">
        <button type="button" data-action="create-user-char-cancel" ${busy ? 'disabled' : ''} class="btn py-1.5 px-3 text-xs">Abbrechen</button>
        <button type="button" data-action="${esc(confirmAction)}" data-open="0" ${busy ? 'disabled' : ''} class="btn btn-ok py-1.5 px-3.5 text-xs font-bold">${icon('upload', 'w-3.5 h-3.5')}<span>${busy ? 'Importiere…' : `Alle ${items.length} erstellen`}</span></button>
        <button type="button" data-action="${esc(confirmAction)}" data-open="1" ${busy ? 'disabled' : ''} class="btn py-1.5 px-3 text-xs font-bold">${icon('upload', 'w-3.5 h-3.5')}<span>${busy ? 'Importiere…' : 'Erstellen &amp; 1. öffnen'}</span></button>
      </div>
    </div>
  </div>`;
}

export function renderHomeHtml() {
  if (!CLOUD.currentUser && !CLOUD.authChecked) {
    return `<section class="card max-w-md mx-auto my-8 sm:my-14 p-6 text-center space-y-2.5 min-w-0">
      <div class="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[var(--accB)] bg-[var(--accS)] text-[var(--accT)] mx-auto">${icon('logo', 'w-5 h-5')}</div>
      <h1 class="text-base font-extrabold tracking-tight inline-flex items-center justify-center gap-2"><span>Scherbensturm</span>${renderBetaBadgeHtml()}</h1>
      <p class="text-xs t-mut">Prüfe Sitzung…</p>
    </section>`;
  }
  if (!CLOUD.currentUser) {
    return `<section class="card max-w-xl mx-auto my-4 sm:my-10 p-4 sm:p-6 space-y-4 min-w-0">
      <div class="space-y-1.5">
        <div class="inline-flex items-center gap-2 text-xs font-semibold text-acc">
          ${icon('logo', 'w-4 h-4')}
          <span>Scherbensturm</span>
          ${renderBetaBadgeHtml()}
        </div>
        <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight">Anmelden</h1>
        <p class="text-xs sm:text-sm t-mut leading-relaxed">Geschützter Gruppenbereich. Melde dich mit deinem Account an, um Charaktere, Kampagnen und Werkzeuge zu öffnen.</p>
      </div>
      ${authFormHtml()}
      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] t-mut pt-2 border-t bdr-line">
        <span class="inline-flex items-center gap-1.5 min-w-0">${icon('shield', 'w-3.5 h-3.5 shrink-0')}<span>Keine E-Mail nötig · sichere Sitzungs-Cookies &amp; 2FA</span></span>
        <button type="button" data-action="open-privacy" class="btn btn-ghost py-1 px-2 text-[11px] font-semibold text-acc hover:underline shrink-0">${icon('info', 'w-3.5 h-3.5')}<span>Datenschutz &amp; Sicherheit</span></button>
      </div>
    </section>`;
  }
  const rec = userRec();
  const chars = ownCharacters();
  const av = getUserAvatar(CLOUD.currentUser);
  const sharedCnt = chars.filter(ch => isCharLobbyVisible(ch.id)).length;
  const privCnt = chars.length - sharedCnt;
  const roleLabel = CLOUD.isAdmin ? 'Admin' : (isGlobalGM(CLOUD.currentUser) ? 'Spielleitung' : 'Spieler');
  const accessibleCamps = getAccessibleCampaigns(CLOUD.currentUser);
  const specificCamps = accessibleCamps.filter(c => c && c.id !== 'default');
  const sortedCamps = [...specificCamps, ...accessibleCamps.filter(c => c && c.id === 'default')];
  const gmCampCnt = specificCamps.filter(c => canManageCampaign(c)).length;
  const heroListAll = (CLOUD.list || []).filter(ch => ch && !isEnemySheet(ch.id));

  const rows = chars.map((ch, i) => {
    const shared = isCharLobbyVisible(ch.id);
    const st = statOf(ch.id, false);
    const on = Boolean(st?.on);
    const isDelAsk = CLOUD.confirmDelCloudId === ch.id;
    const cid = getCharCampaignId(ch.id);
    const cName = campName(cid);
    const initials = String(ch.name || 'H').trim().slice(0, 2).toUpperCase();
    const metaSub = [`St. ${ch.level || 1}`, ch.ancestry, ch.concept].filter(Boolean).join(' · ');
    const iniVal = ch.ini ?? 0;
    return `<article class="st-char-row">
      <div class="flex items-start gap-2.5 min-w-0">
        <a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" class="st-entity-av !w-10 !h-10 shrink-0" aria-label="${esc(ch.name || 'Unbenannter Held')} öffnen">
          ${ch.avatar ? `<img src="${esc(ch.avatar)}" alt=""/>` : esc(initials)}
        </a>
        <div class="min-w-0 flex-1 space-y-0.5">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            <a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" class="text-sm font-bold hover:underline text-[var(--txt)] break-words">${esc(ch.name || 'Unbenannter Held')}</a>
            <span class="st-chip ${shared ? 'is-ok' : ''}">${shared ? 'Lobby' : 'Privat'}</span>
            ${on ? '<span class="st-chip is-info">Stats</span>' : ''}
          </div>
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] t-mut min-w-0">
            <span>${esc(metaSub)}</span>
            <a href="?lobby=1&amp;camp=${encodeURIComponent(cid)}" data-action="sidebar-open-campaign" data-id="${esc(cid)}" class="inline-flex items-center gap-1 text-[11px] font-medium text-acc hover:underline">${icon(cid === 'default' ? 'globe' : 'folder', 'w-3 h-3 shrink-0')}<span>${esc(cName)}</span></a>
          </div>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t bdr-line min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 tabular">
          <span class="st-vital-chip v-lp"><span>LP</span><strong>${ch.lpCurrent ?? 8}/${ch.lpMax ?? 8}</strong></span>
          <span class="st-vital-chip v-mlp"><span>mLP</span><strong>${ch.mlpCurrent ?? 8}/${ch.mlpMax ?? 8}</strong></span>
          <span class="st-vital-chip v-ini"><span>Ini</span><strong>${iniVal >= 0 ? `+${iniVal}` : iniVal}</strong></span>
        </div>
        <div class="flex flex-wrap items-center gap-1 shrink-0 ml-auto">
          <button type="button" data-action="home-char-move" data-id="${esc(ch.id)}" data-dir="-1" class="btn btn-ghost min-h-[34px] sm:min-h-[30px] !w-[30px] !p-0" aria-label="Nach oben verschieben" data-tip="Nach oben verschieben" ${i === 0 ? 'disabled' : ''}>${icon('arrowUp', 'w-3.5 h-3.5')}</button>
          <button type="button" data-action="home-char-move" data-id="${esc(ch.id)}" data-dir="1" class="btn btn-ghost min-h-[34px] sm:min-h-[30px] !w-[30px] !p-0" aria-label="Nach unten verschieben" data-tip="Nach unten verschieben" ${i === chars.length - 1 ? 'disabled' : ''}>${icon('arrowDown', 'w-3.5 h-3.5')}</button>
          <button type="button" data-action="toggle-char-lobby" data-id="${esc(ch.id)}" class="st-switch-btn min-h-[34px] sm:min-h-[30px] ${shared ? 'is-on' : ''}">${icon(shared ? 'eye' : 'eyeOff', 'w-3.5 h-3.5')}<span>${shared ? 'Lobby an' : 'Freigeben'}</span></button>
          <a href="?char=${encodeURIComponent(ch.id)}" data-action="cloud-edit-char" data-id="${esc(ch.id)}" class="btn btn-pri min-h-[34px] sm:min-h-[30px] py-1 px-2.5 text-xs">Öffnen</a>
          ${isDelAsk
            ? `<button type="button" data-action="cloud-del-yes" data-id="${esc(ch.id)}" class="btn btn-err min-h-[34px] sm:min-h-[30px] py-1 px-2.5 text-xs font-bold">Löschen?</button><button type="button" data-action="home-char-del-cancel" class="btn min-h-[34px] sm:min-h-[30px] py-1 px-2 text-xs">Abbrechen</button>`
            : `<button type="button" data-action="home-char-del-ask" data-id="${esc(ch.id)}" aria-label="${esc(`Charakter ${ch.name || 'Unbenannter Held'} löschen`)}" data-tip="Charakter in den Admin-Papierkorb verschieben" class="btn btn-ghost min-h-[34px] sm:min-h-[30px] !w-[30px] !p-0 hover:text-[var(--st-danger)]">${icon('trash', 'w-3.5 h-3.5')}</button>`}
        </div>
      </div>
    </article>`;
  }).join('');

  const campJumpRows = sortedCamps.map(c => {
    const isDef = c.id === 'default';
    const label = isDef ? (c.name || 'Ohne Kampagne / Allgemein') : (c.name || 'Kampagne');
    const cnt = heroListAll.filter(ch => getCharCampaignId(ch.id) === c.id && isCharLobbyVisible(ch.id)).length;
    const isGm = !isDef && canManageCampaign(c);
    const rawCol = isHex(c.bgColor) ? c.bgColor : (isHex(c.color) ? c.color : '');
    const dotStyle = rawCol ? `style="--camp-c:${esc(rawCol)}"` : '';
    return `<div class="st-camp-jump-row">
      <a href="?lobby=1&amp;camp=${encodeURIComponent(c.id)}" data-action="sidebar-open-campaign" data-id="${esc(c.id)}" class="flex items-center gap-2.5 min-w-0 flex-1 no-underline text-[var(--txt)]">
        <span class="w-7 h-7 rounded-md border bdr-line bg-[var(--st-subtle)] overflow-hidden flex items-center justify-center shrink-0">
          ${c.img ? `<img src="${esc(c.img)}" alt="" class="w-full h-full object-cover"/>` : (isDef ? icon('globe', 'w-3.5 h-3.5 t-mut') : `<span class="sb-camp-dot" ${dotStyle} aria-hidden="true"></span>`)}
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-xs font-semibold truncate">${esc(label)}</span>
          <span class="block text-[10px] t-mut tabular">${cnt} ${cnt === 1 ? 'Charakter' : 'Charaktere'}</span>
        </span>
        ${isGm ? '<span class="st-chip is-npc">SL</span>' : ''}
      </a>
      ${!isDef ? `<a href="?karte=1&amp;camp=${encodeURIComponent(c.id)}" class="sb-icon-btn" data-tip="Karte öffnen: ${esc(label)}" aria-label="Karte öffnen: ${esc(label)}">${icon('map', 'w-3.5 h-3.5')}</a>` : ''}
    </div>`;
  }).join('');

  return `<div class="space-y-4 min-w-0">
    <!-- Account-Kopf & KPIs -->
    <section class="card p-4 sm:p-5 space-y-4 min-w-0">
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 min-w-0">
        <div class="flex items-center gap-3 min-w-0">
          <button type="button" data-action="open-user-avatar" data-user="${esc(CLOUD.currentUser)}" data-return="" data-tip="Profilbild ändern, vergrößern oder entfernen" class="w-11 h-11 rounded-xl border border-[var(--st-bdr-strong)] bg-[var(--surf2)] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-[var(--accB)] transition-colors">
            ${av ? `<img src="${esc(av)}" alt="" class="w-full h-full object-cover"/>` : icon('user', 'w-5 h-5 t-mut')}
          </button>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2 min-w-0">
              <h1 class="text-lg sm:text-xl font-extrabold tracking-tight truncate">${esc(CLOUD.currentUser)}</h1>
              <span class="st-chip ${CLOUD.isAdmin ? 'is-warn' : (isGlobalGM(CLOUD.currentUser) ? 'is-npc' : '')}">${esc(roleLabel)}</span>
            </div>
            <p class="text-xs t-mut leading-snug">Persönliche Übersicht · private &amp; aktive Charaktere</p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 lg:shrink-0">
          <button type="button" data-action="lobby-new-sheet" class="btn btn-ok py-1.5 px-3 text-xs">${icon('plus', 'w-3.5 h-3.5')}<span>Neuer Charakter</span></button>
          <button type="button" data-action="open-account-stats" class="btn py-1.5 px-2.5 text-xs" aria-label="Statistiken">${icon('barChart', 'w-3.5 h-3.5')}<span class="hidden sm:inline">Statistiken</span></button>
          <button type="button" data-action="open-user-profile" data-user="${esc(CLOUD.currentUser)}" class="btn py-1.5 px-2.5 text-xs" aria-label="Profil">${icon('user', 'w-3.5 h-3.5')}<span class="hidden sm:inline">Profil</span></button>
          <button type="button" data-action="export-own-account" aria-label="Account-Daten exportieren" data-tip="Lädt deine eigenen Profildaten und Charakter-Stats als JSON herunter. Ohne Passwort, ohne fremde Profile." class="btn py-1.5 px-2.5 text-xs">${icon('download', 'w-3.5 h-3.5')}<span class="hidden md:inline">Export</span></button>
          <button type="button" data-action="user-logout" class="btn btn-ghost py-1.5 px-2.5 text-xs hover:text-[var(--st-danger)]" aria-label="Abmelden">${icon('logout', 'w-3.5 h-3.5')}<span class="hidden sm:inline">Abmelden</span></button>
        </div>
      </div>

      <div class="st-kpi-grid">
        <div class="st-kpi-card">
          <div class="min-w-0">
            <div class="st-kpi-label">Spielzeit</div>
            <div class="st-kpi-val" data-play-readout="1">${esc(formatPlay(rec?.playMs || 0))}</div>
            <div class="st-kpi-sub">Aktiver Bogen &amp; Karte</div>
          </div>
          <span class="st-kpi-ico">${icon('clock', 'w-4 h-4')}</span>
        </div>
        <div class="st-kpi-card">
          <div class="min-w-0">
            <div class="st-kpi-label">Eigene Charaktere</div>
            <div class="st-kpi-val">${chars.length}</div>
            <div class="st-kpi-sub">${sharedCnt} Lobby · ${privCnt} privat</div>
          </div>
          <span class="st-kpi-ico">${icon('users', 'w-4 h-4')}</span>
        </div>
        <div class="st-kpi-card">
          <div class="min-w-0">
            <div class="st-kpi-label">Kampagnen</div>
            <div class="st-kpi-val">${specificCamps.length}</div>
            <div class="st-kpi-sub">${gmCampCnt > 0 ? `Spielleitung in ${gmCampCnt}` : 'Freigeschaltete Welten'}</div>
          </div>
          <span class="st-kpi-ico">${icon('campaigns', 'w-4 h-4')}</span>
        </div>
      </div>
    </section>

    <!-- 2-Spalten-Dashboard -->
    <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 min-w-0">
      <section class="card xl:col-span-8 p-4 sm:p-5 space-y-3 min-w-0">
        <div class="st-section-hdr">
          <h2 class="st-section-title">${icon('users', 'w-4 h-4 t-mut')}<span>Eigene Charaktere</span><span class="st-count-pill">${chars.length}</span></h2>
          ${CLOUD.newCharOpen ? '' : `<button type="button" data-action="lobby-new-sheet" class="btn btn-ghost py-1 px-2 text-xs">${icon('plus', 'w-3.5 h-3.5')}<span>Privat anlegen</span></button>`}
        </div>
        <p class="text-xs t-mut leading-relaxed">Hier angelegte Charaktere bleiben privat, bis du sie für die Lobby freigibst. In Kampagnen erstellte Charaktere sind dort sofort sichtbar und erscheinen auch hier.</p>
        ${CLOUD.newCharOpen ? `<div class="subcard p-3 space-y-2.5 min-w-0" style="border-color:var(--st-ok-b);background:var(--st-ok-s)">
          <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div class="text-xs font-bold" style="color:var(--st-ok)">Neuer privater Charakter</div>
            <div class="flex items-center gap-1.5 flex-wrap">
              ${renderNewCharModeTabsHtml()}
              <button type="button" data-action="create-user-char-cancel" aria-label="Abbrechen" class="btn btn-ghost !p-1">${icon('close', 'w-4 h-4')}</button>
            </div>
          </div>
          ${CLOUD.newCharMode === 'import'
            ? renderNewCharImportBodyHtml({
                nameInputId: 'inpHomeCharName',
                confirmAction: 'create-home-char',
                hintText: 'Wird als neuer, eigenständiger privater Charakter mit eigener ID angelegt.'
              })
            : `<div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input id="inpHomeCharName" type="text" value="${esc(CLOUD.newCharName || '')}" placeholder="Name" class="inp w-full min-w-0 py-2 px-3 text-sm font-semibold"/>
                <input id="inpHomeCharAnc" type="text" value="${esc(CLOUD.newCharAncestry || '')}" placeholder="Volk (optional)" class="inp w-full min-w-0 py-2 px-3 text-sm"/>
                <input id="inpHomeCharCon" type="text" value="${esc(CLOUD.newCharConcept || '')}" placeholder="Konzept (optional)" class="inp w-full min-w-0 py-2 px-3 text-sm"/>
              </div>
              <div class="flex flex-wrap justify-end gap-2">
                <button type="button" data-action="create-user-char-cancel" class="btn py-1.5 px-3 text-xs">Abbrechen</button>
                <button type="button" data-action="create-home-char" data-open="0" class="btn py-1.5 px-3 text-xs font-bold">${icon('plus', 'w-3.5 h-3.5')}<span>Erstellen</span></button>
                <button type="button" data-action="create-home-char" data-open="1" class="btn btn-ok py-1.5 px-3 text-xs font-bold">Erstellen &amp; öffnen</button>
              </div>`}
        </div>` : ''}
        <div class="space-y-2">${rows || '<div class="subcard p-5 text-center text-xs t-mut">Noch keine eigenen Charaktere angelegt.</div>'}</div>
      </section>

      <div class="xl:col-span-4 space-y-4 min-w-0">
        <section class="card p-4 sm:p-5 space-y-3 min-w-0">
          <div class="st-section-hdr">
            <h2 class="st-section-title">${icon('campaigns', 'w-4 h-4 t-mut')}<span>Kampagnen</span><span class="st-count-pill">${sortedCamps.length}</span></h2>
            <a href="?lobby=1" data-action="open-lobby" class="text-[11px] font-semibold text-acc hover:underline">Zur Lobby</a>
          </div>
          <div class="space-y-1.5">${campJumpRows || '<div class="text-xs t-mut">Keine Kampagnen verfügbar.</div>'}</div>
        </section>

        <section class="card p-4 sm:p-5 space-y-2.5 min-w-0">
          <h2 class="st-section-title">${icon('wrench', 'w-4 h-4 t-mut')}<span>Schnellzugriff</span></h2>
          <div class="grid grid-cols-1 gap-1.5">
            <a href="?lobby=1" data-action="open-lobby" class="st-camp-jump-row no-underline text-[var(--txt)]">
              ${icon('campaigns', 'w-4 h-4 t-mut')}
              <span class="text-xs font-semibold flex-1">Lobby &amp; Kampagnen</span>
              ${icon('chevronRight', 'w-3.5 h-3.5 t-mut')}
            </a>
            <a href="?sheet=1" data-action="open-local-sheet" class="st-camp-jump-row no-underline text-[var(--txt)]">
              ${icon('scroll', 'w-4 h-4 t-mut')}
              <span class="text-xs font-semibold flex-1">Lokalen Bogen öffnen</span>
              ${icon('chevronRight', 'w-3.5 h-3.5 t-mut')}
            </a>
            <a href="?editor=1" class="st-camp-jump-row no-underline text-[var(--txt)]">
              ${icon('mapEdit', 'w-4 h-4 t-mut')}
              <span class="text-xs font-semibold flex-1">Karten-Editor</span>
              ${icon('chevronRight', 'w-3.5 h-3.5 t-mut')}
            </a>
          </div>
        </section>
      </div>
    </div>
  </div>`;
}

function statLine(label, value, resetAction, resetId, resetKey) {
  const pending = confirmKey === `${resetAction}:${resetId || ''}:${resetKey || ''}`;
  return `<div class="flex items-center justify-between gap-2 text-xs py-1 border-b bdr-line min-w-0">
    <span class="t-mut min-w-0 flex-1 break-words">${esc(label)}</span>
    <span class="flex items-center gap-2 shrink-0">
      <strong class="tabular" ${resetAction === 'reset-play' ? 'data-play-readout="1"' : ''}>${esc(String(value))}</strong>
      ${resetAction ? `<button type="button" data-action="${esc(resetAction)}" ${resetId ? `data-id="${esc(resetId)}"` : ''} ${resetKey ? `data-key="${esc(resetKey)}"` : ''} data-confirm="${pending ? '1' : ''}" class="btn py-0.5 px-1.5 text-[10px]">${pending ? 'Wirklich?' : 'Reset'}</button>` : ''}
    </span>
  </div>`;
}

export function renderAccountStatsBody() {
  if (!CLOUD.currentUser) return '<p class="text-sm t-mut">Bitte zuerst anmelden.</p>';
  const rec = userRec();
  const chars = ownCharacters();
  const allPending = confirmKey === 'all';
  const blocks = chars.map(ch => {
    const st = statOf(ch.id, false) || blankStat(false);
    const on = Boolean(st.on);
    const stayOpen = openStatIds.has(ch.id);
    return `<details class="subcard p-3" data-stat-char="${esc(ch.id)}" ${stayOpen ? 'open' : ''}>
      <summary class="font-black cursor-pointer">${esc(ch.name || 'Unbenannter Held')} <span class="text-[11px] t-mut font-semibold">${on ? 'Tracking an' : 'Tracking aus'}</span></summary>
      <div class="mt-2 flex flex-wrap gap-1.5">
        <button type="button" data-action="toggle-char-stats" data-id="${esc(ch.id)}" class="btn py-1 px-2 text-xs ${on ? 'btn-pri' : ''}">${on ? 'Stats aus' : 'Stats an'}</button>
        <button type="button" data-action="reset-char-all" data-id="${esc(ch.id)}" data-confirm="${confirmKey === `char:${ch.id}` ? '1' : ''}" class="btn py-1 px-2 text-xs">${confirmKey === `char:${ch.id}` ? 'Wirklich alle löschen?' : 'Alle Stats dieses Bogens'}</button>
      </div>
      <div class="mt-2">
        ${statLine('Würfe', st.rolls || 0, 'reset-char-stat', ch.id, 'rolls')}
        ${statLine('Bestanden', st.ok || 0, 'reset-char-stat', ch.id, 'ok')}
        ${statLine('Versagt', st.fail || 0, 'reset-char-stat', ch.id, 'fail')}
        ${statLine('EG gesamt', st.egSum || 0, 'reset-char-stat', ch.id, 'egSum')}
        ${statLine('EG im Schnitt (bestandene Würfe)', avg(st.egSum, st.ok), '', '', '')}
        ${statLine('MEG gesamt', st.megSum || 0, 'reset-char-stat', ch.id, 'megSum')}
        ${statLine('MEG im Schnitt (versagte Würfe)', avg(st.megSum, st.fail), '', '', '')}
        ${statLine('Schaden verursacht', st.dmgOut || 0, 'reset-char-stat', ch.id, 'dmgOut')}
        ${statLine('Schaden verursacht im Schnitt', avg(st.dmgOut, st.dmgOutN), '', '', '')}
        ${statLine('Schaden erhalten', st.dmgIn || 0, 'reset-char-stat', ch.id, 'dmgIn')}
        ${statLine('Schaden erhalten im Schnitt', avg(st.dmgIn, st.dmgInN), '', '', '')}
        ${statLine('Erholsame Rast', st.rests || 0, 'reset-char-stat', ch.id, 'rests')}
        ${statLine('Pause', st.pauses || 0, 'reset-char-stat', ch.id, 'pauses')}
      </div>
    </details>`;
  }).join('');
  return `<div class="space-y-3">
    <div class="subcard p-3">
      <div class="text-xs font-extrabold text-acc mb-1">Spielzeit</div>
      ${statLine('Sichtbare Zeit am eigenen Bogen oder auf der Kampagnenkarte', formatPlay(rec?.playMs || 0), 'reset-play', '', '')}
    </div>
    ${blocks || '<p class="text-sm t-mut">Keine eigenen Charaktere.</p>'}
    <button type="button" data-action="reset-all-account-stats" data-confirm="${allPending ? '1' : ''}" class="btn btn-err py-2 px-3 text-xs">${allPending ? 'Wirklich Spielzeit und alle Bogen-Stats löschen?' : 'Alle eigenen Stats zurücksetzen'}</button>
    <p class="text-[11px] t-mut">Gelöschte Charaktere verschwinden hier mit. Tracking ist pro Bogen aus, bis du es einschaltest. Lobby-Neutralwürfe zählen nicht.</p>
  </div>`;
}

function resetStatKey(st, key) {
  if (!STAT_KEYS.includes(key)) return;
  st[key] = 0;
  if (key === 'dmgOut') st.dmgOutN = 0;
  if (key === 'dmgIn') st.dmgInN = 0;
  bump(st);
}

export function moveOwnChar(charId, dir) {
  const chars = ownCharacters();
  const i = chars.findIndex(ch => ch.id === charId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= chars.length) return;
  const order = chars.map(ch => ch.id);
  const tmp = order[i];
  order[i] = order[j];
  order[j] = tmp;
  const rec = userRec();
  if (!rec) return;
  rec.charOrder = order;
  saveRegistryLocal();
  hooks.syncCloudRegistry?.(true);
  hooks.renderMain?.();
}

export function setCharLobbyVisibility(charId, visible, { silentToast = false } = {}) {
  const cid = String(charId || '').trim();
  if (!cid || (!owns(cid) && !CLOUD.isAdmin)) return false;
  if (!CLOUD.registry.charLobby || typeof CLOUD.registry.charLobby !== 'object') CLOUD.registry.charLobby = {};
  const nextVis = Boolean(visible);
  CLOUD.registry.charLobby[cid] = nextVis;
  saveRegistryLocal();
  hooks.syncCloudRegistry?.(true);
  hooks.publishCharLobbyChange?.(cid, nextVis);
  hooks.renderHeader?.();
  hooks.renderMain?.();
  if (UI.modal === 'adminPanel' || UI.modal === 'userProfile') hooks.renderModal?.();
  if (!silentToast) {
    const ch = (CLOUD.list || []).find(x => x && x.id === cid);
    const owner = String(getCharOwner(cid) || ch?.owner || '').trim();
    const charName = String(ch?.name || (S?.charId === cid ? S.profile?.name : '') || '').trim() || 'Charakter';
    const isAdminForeign = Boolean(CLOUD.isAdmin && !owns(cid));
    if (!nextVis) {
      if (isAdminForeign) {
        toast(owner
          ? `„${charName}“ wurde zurück zur Startseite von ${owner} geschickt (Lobby aus).`
          : `„${charName}“ wurde aus der Lobby ausgeblendet (Lobby aus).`);
      } else {
        toast('Charakter ist privat und nicht in der Lobby.');
      }
    } else {
      toast(isAdminForeign
        ? `„${charName}“ ist wieder in der Lobby sichtbar (Lobby an).`
        : 'Charakter ist in der Lobby freigegeben.');
    }
  }
  return true;
}

export function toggleCharLobby(charId) {
  return setCharLobbyVisibility(charId, !isCharLobbyVisible(charId));
}

export function toggleCharStats(charId) {
  if (!owns(charId) && !CLOUD.isAdmin) return;
  const st = statOf(charId, true);
  st.on = !st.on;
  bump(st);
  persistStats();
}

export function resetPlayTime() {
  const rec = userRec();
  if (!rec) return;
  rec.playMs = 0;
  rec.playGen = toInt(rec.playGen, 0) + 1;
  saveRegistryLocal();
  hooks.syncCloudRegistry?.(true);
}

export function resetCharStats(charId, key) {
  if (!owns(charId) && !CLOUD.isAdmin) return;
  const st = statOf(charId, true);
  if (key) resetStatKey(st, key);
  else {
    const on = Boolean(st.on);
    const next = blankStat(on);
    next.rev = toInt(st.rev, 0) + 1;
    CLOUD.registry.charStats[charId] = next;
  }
  persistStats();
}

export function resetAllOwnStats() {
  resetPlayTime();
  ownCharacters().forEach(ch => resetCharStats(ch.id));
  confirmKey = '';
  toast('Eigene Spielzeit und Bogen-Stats zurückgesetzt. Profile bleiben.');
}

export function takeStatConfirm(action, id, key) {
  const token = action === 'reset-all-account-stats' ? 'all' : action === 'reset-char-all' ? `char:${id}` : `${action}:${id || ''}:${key || ''}`;
  if (confirmKey !== token) {
    confirmKey = token;
    hooks.renderModal?.();
    return false;
  }
  confirmKey = '';
  return true;
}

export function exportOwnAccount() {
  const rec = userRec();
  if (!rec) return;
  const data = {
    user: CLOUD.currentUser,
    userId: rec.userId || '',
    createdAt: rec.createdAt || '',
    playMs: toInt(rec.playMs, 0),
    characters: ownCharacters().map(ch => ({
      id: ch.id,
      name: ch.name || '',
      campaignId: getCharCampaignId(ch.id),
      lobbyShared: isCharLobbyVisible(ch.id),
      stats: statOf(ch.id, false) || null
    }))
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `scherbensturm-${String(CLOUD.currentUser).replace(/[^\w\-]+/g, '_')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function applyUserAccountFields(nextU, locUser, remUser, push) {
  const hasPlay = locUser?.playMs != null || remUser?.playMs != null || locUser?.playGen != null || remUser?.playGen != null;
  if (hasPlay) {
    const locGen = toInt(locUser?.playGen, 0);
    const remGen = toInt(remUser?.playGen, 0);
    const locMs = Math.max(0, toInt(locUser?.playMs, 0));
    const remMs = Math.max(0, toInt(remUser?.playMs, 0));
    if (locGen > remGen) {
      nextU.playGen = locGen;
      nextU.playMs = locMs;
    } else if (remGen > locGen) {
      nextU.playGen = remGen;
      nextU.playMs = remMs;
    } else {
      nextU.playGen = Math.max(locGen, remGen);
      nextU.playMs = Math.max(locMs, remMs);
    }
  }
  const locOrder = Array.isArray(locUser?.charOrder) ? locUser.charOrder : null;
  const remOrder = Array.isArray(remUser?.charOrder) ? remUser.charOrder : null;
  if (push && locOrder) nextU.charOrder = locOrder.map(x => String(x || '')).filter(Boolean);
  else if (remOrder) nextU.charOrder = remOrder.map(x => String(x || '')).filter(Boolean);
  else if (locOrder) nextU.charOrder = locOrder.map(x => String(x || '')).filter(Boolean);
  const locCampOrder = Array.isArray(locUser?.campOrder) ? locUser.campOrder : null;
  const remCampOrder = Array.isArray(remUser?.campOrder) ? remUser.campOrder : null;
  if (locCampOrder || remCampOrder) {
    const locTs = Math.max(0, toInt(locUser?.campOrderUpdatedAtMs, 0));
    const remTs = Math.max(0, toInt(remUser?.campOrderUpdatedAtMs, 0));
    const pickLoc = (locCampOrder && !remCampOrder)
      ? true
      : (!locCampOrder && remCampOrder)
        ? false
        : (locTs > remTs || (locTs === remTs && push));
    const chosen = (pickLoc ? locCampOrder : remCampOrder).map(x => String(x || '').trim()).filter(Boolean);
    nextU.campOrder = [...new Set(chosen)];
    nextU.campOrderUpdatedAtMs = pickLoc ? locTs : remTs;
  }
}

function normStat(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = { on: Boolean(raw.on), rev: Math.max(0, toInt(raw.rev, 0)) };
  STAT_KEYS.forEach(k => { out[k] = Math.max(0, toInt(raw[k], 0)); });
  return out;
}

export function mergeAccountRegistry(remRegistry, localRegistry, push, deletedIds) {
  const remLobby = remRegistry?.charLobby && typeof remRegistry.charLobby === 'object' ? remRegistry.charLobby : {};
  const locLobby = localRegistry?.charLobby && typeof localRegistry.charLobby === 'object' ? localRegistry.charLobby : {};
  const charLobby = {};
  new Set([...Object.keys(remLobby), ...Object.keys(locLobby)]).forEach(id => {
    if (!id || deletedIds.has(id)) return;
    const src = (push && Object.prototype.hasOwnProperty.call(locLobby, id)) ? locLobby : (Object.prototype.hasOwnProperty.call(remLobby, id) ? remLobby : locLobby);
    if (!Object.prototype.hasOwnProperty.call(src, id)) return;
    charLobby[id] = src[id] === false ? false : true;
  });
  const remStats = remRegistry?.charStats && typeof remRegistry.charStats === 'object' ? remRegistry.charStats : {};
  const locStats = localRegistry?.charStats && typeof localRegistry.charStats === 'object' ? localRegistry.charStats : {};
  const charStats = {};
  new Set([...Object.keys(remStats), ...Object.keys(locStats)]).forEach(id => {
    if (!id || deletedIds.has(id)) return;
    const r = normStat(remStats[id]);
    const l = normStat(locStats[id]);
    if (r && !l) charStats[id] = r;
    else if (l && !r) charStats[id] = l;
    else if (r && l) charStats[id] = l.rev > r.rev ? l : r.rev > l.rev ? r : (push ? l : r);
  });
  return { charLobby, charStats };
}

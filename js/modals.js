import {
  ATTRS, DEF_WEAPON_TAGS, DEF_ARMOR_TAGS, ATTR_GROUPS, STATUS_DEFS, STATUS_DUR_TYPES, CUSTOM_STATUS_TEMPLATES, SYSTEM_ICON_DEFS, SEC_META, DEF_MAIN_ARTS, DEF_ACTION_SUBS, PW_ACTION_WEIGHT_LABELS, DEF_PW_TAGS, DEF_DMG_TYPES, DEF_MLP_DMG_TYPES, PW_TIERS, PW_TIER_BADGE_CLS, TABS, COL_PRESETS, PALETTES, GLOSSARY_CATS, GLOSSARY, WIN_DEFAULTS, DEF_FB_FOLDERS, THEME_BG_SYNC_LIMIT, DUAL_COL_TARGETS, DEFAULT_TOKEN_MARKERS, SPECIAL_NEUTRALIZED_MARKER_ID
} from './constants.js';
import {
  $, uid, stamp, esc, clone, toInt, fmtSign, isHex, sortAlpha, stripHtml, toRtfHtml, safeStorageSet, renderItemBadgeHtml, ITEM_BADGE_ICONS, safeImgUrl, sanitizeSvgDataUrl, renderBetaBadgeHtml
} from './utils.js';
import {
  hooks
} from './ui-hooks.js';
import { renderAccountStatsBody, isCharLobbyVisible } from './account.js';
import {
  renderSystemIconHtml, syncBodyScrollLock, bindSwipeDownClose, closeCtxMenu, openCtxMenu, applyWinFrame, renderWinCtrlBtns, renderWinResizeHandles, setModalSwipeCleanup, cleanupModalSwipe, isOversizedBgDataUrl, compressBgDataUrlForProfile, getCampaigns, getActiveCampaigns, getArchivedCampaigns, getAccessibleCampaigns, getUserCampaignOrder, isGlobalGM, canManageCampaign, getGmManageableCampaigns, canManageIconsOrMarkers, canDeleteTokenMarker, canToggleEnemyStatus, isEnemySheet, getEnemyMeta, canManageEnemySheet, isEnemyDiceVisibleInCampaign, ensureUserRecord, ensureAllRegistryUsers, findUserKeyByName, findUserKeyById, getUserAvatar, canViewUserProfile, renderUserNamePill, saveRegistryLocal, getCampaignFilteredDiceFeed, captureScrollState, restoreScrollState, toast, save, persistCurrentThemeChange, applyTheme, CUSTOM_ICONS, TOKEN_MARKERS, getPwMainArts, getPwTermTip, getPwTierTip, fmtCustomValSummarySuffix, getSheetDmgTypeList, getSheetMlpDmgTypeList, syncEquipmentToInventory, getAllStatusDefs, getEnabledOptionalStatusKeys, describeArmorTagModsShort, getBaseForm, getActiveForm, isAlternateFormActive, syncActiveFormSnapshot, S, D, CN, LD, INI, FBW, isMobileLayout, CTX_MENU, UI, PATCHNOTES, FEEDBACK, CLOUD, CLOUD_SYNC, PWLIB, getCharOwner, getCharCampaignId, canManageChar, getEditStyleSlot, NPC_STANCES, getNpcStanceMeta
} from './state.js';
import {
  formatPwUseCosts, getEffectivePoolCap, getReservedSrcList, calcActiveMods, buildPowerExportPack, getSuggestedAugmentsForPower, calcPwCost, calcProg, getPwSecOptionsFlat, cresName, getResLabel, getAttrTot, getLpMax, getMlpMax, getLpRegenAuto, getMlpRegenAuto, hasLpRegenOvr, hasMlpRegenOvr, getLpRegen, getMlpRegen, getIniTot, getApBase, getApMax, getMapBase, getMapMax, getCresMax, getExtraSecMax, DEFAULT_SEC_FORMULAS, resolveSecFormula, previewSecFormula, isApScaling, isMapScaling, fmtSrcLines, findPwItem, findEqItem, renderDynamicRtfHtml
} from './calc.js';
import {
  updateLobbyLiveDiceDOM, syncCloudRegistry, getCloudSyncBadgeInfo, renderCloudSyncBadgeHtml, getAllLibraryPacks, getSortedPatchnoteEntries, getNewestPatchnoteId, isPatchnoteCollapsed, saveCustomIconsToServer, saveTokenMarkersToServer, getUserNotifications, renderNotifBellBtnHtml, renderNotifsModalHtml, refreshUserNotificationsBg, fetchTrashedCharacters, fetchArchivedCharacters, syncSheetPresenceLifecycle
} from './cloud.js';
import {
  renderDice
} from './dice.js';
import {
  renderRtfToolbarHtml, autoSizePatchnoteBoxes
} from './notes.js';
import {
  getActiveInitiativeCampaignId, getCampaignInitiative
} from './initiative.js';
import {
  evalCustomStatusMaxStacks, evalCustomStatusTriggerVal, previewRestExpiringEffects
} from './fx.js';
import {
  formatPowersAsPlainText, hasActivePwFilter
} from './tabs/powers.js';
import {
  renderHeaderFormBarHtml, renderFormsModalHtml, getFormEffectiveAvatar, ensureSheetFormsReady
} from './forms.js';
import { icon } from './icons.js';
import { renderSidebar } from './shell.js';
import { renderQrSvg } from './vendor/qrcode-mini.js';
import { renderWikiModalHtml, bindWikiModalEvents } from './wiki.js';

export function resetTotpUi(){
  UI.totpUi={step:'idle',busy:false,error:'',secret:'',otpauthUri:'',backupCodes:[],backupSavedAck:false,backupDownloaded:false,fromRegen:false};
}
function formatTotpSecretGrouped(secret){
  return String(secret||'').replace(/\s+/g,'').replace(/(.{4})/g,'$1 ').trim();
}
function renderAdminReset2faControlsHtml(targetUser,compact=false){
  const u=String(targetUser||'').trim();
  const uLow=u.toLowerCase();
  const isAsk=Boolean(UI.confirmReset2faUser&&UI.confirmReset2faUser===uLow);
  const pad=compact?'py-0.5 px-2 text-[11px]':'py-1.5 px-3 text-xs';
  if(isAsk){
    return `<span class="inline-flex items-center gap-1"><button type="button" data-action="admin-reset-2fa-confirm" data-user="${esc(u)}" class="btn btn-err ${pad} font-bold">${icon('shieldOff','w-3 h-3')}<span>2FA wirklich zurücksetzen?</span></button><button type="button" data-action="admin-reset-2fa-cancel" aria-label="Abbrechen" class="btn ${pad}">${icon('close','w-3 h-3')}</button></span>`;
  }
  return `<button type="button" data-action="admin-reset-2fa-ask" data-user="${esc(u)}" data-tip="2FA und Backup-Codes von „${esc(u)}“ zurücksetzen (Nur Admin)" class="btn ${pad} font-semibold border-[var(--st-warn-b)] text-[var(--st-warn)]">${icon('shieldOff','w-3 h-3')}<span>2FA zurücksetzen</span></button>`;
}
function renderUser2faSectionHtml(){
  const t=UI.totpUi||{step:'idle',busy:false,error:'',secret:'',otpauthUri:'',backupCodes:[],backupSavedAck:false,backupDownloaded:false,fromRegen:false};
  const has2fa=Boolean(CLOUD.has2fa);
  const rem=Math.max(0,toInt(CLOUD.backupCodesRemaining,0));
  const enabledDate=CLOUD.totpEnabledAtMs>0?(()=>{try{return new Date(CLOUD.totpEnabledAtMs).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'});}catch{return '';}})():'';
  const errHtml=t.error?`<div role="alert" class="st-alert-err text-xs font-semibold flex items-center gap-2">${icon('alertTriangle','w-3.5 h-3.5 shrink-0')}<span>${esc(t.error)}</span></div>`:'';
  let contentHtml='';

  if(t.step==='setup'){
    let qrSvg='';
    try{
      qrSvg=renderQrSvg(t.otpauthUri,{margin:4,dark:'#0f172a',light:'#ffffff',size:196,label:'2FA QR-Code für Scherbensturm'});
    }catch{
      qrSvg='';
    }
    const grouped=formatTotpSecretGrouped(t.secret);
    contentHtml=`<div class="space-y-3">
      <p class="text-xs t-mut leading-relaxed">Scanne den QR-Code mit deiner Authenticator-App (z. B. Google Authenticator, Authy, Bitwarden, 1Password, Apple Passwörter oder FreeOTP) oder gib den Schlüssel manuell ein.</p>
      <div class="flex flex-col sm:flex-row items-center sm:items-start gap-4">
        <div class="flex flex-col items-center gap-1.5 shrink-0">
          ${qrSvg?`<div class="st-qr-box">${qrSvg}</div>`:`<div class="subcard p-3 text-xs t-mut">QR-Code konnte nicht erzeugt werden. Bitte nutze den manuellen Schlüssel.</div>`}
          <span class="text-[10px] t-mut text-center max-w-[210px] leading-snug">Lokal im Browser erzeugt — der Schlüssel verlässt niemals dein Gerät.</span>
        </div>
        <div class="min-w-0 flex-1 w-full space-y-3">
          <div class="p-2.5 rounded-lg bg-[var(--st-subtle)] border bdr-line space-y-1.5">
            <div class="text-[10px] font-bold uppercase tracking-wider t-mut">Manueller Einrichtungsschlüssel</div>
            <div class="flex flex-wrap items-center gap-2">
              <code class="text-xs sm:text-sm font-mono font-bold text-acc select-all break-all flex-1 min-w-0">${esc(grouped)}</code>
              <button type="button" data-action="totp-copy-secret" class="btn py-1 px-2 text-[11px] font-semibold shrink-0">${icon('copy','w-3.5 h-3.5')}<span>Kopieren</span></button>
            </div>
          </div>
          <form id="formTotpSetupConfirm" class="space-y-2.5">
            <div>
              <label for="inpTotpConfirmCode" class="block text-[10px] font-bold t-mut mb-1">6-STELLIGER BESTÄTIGUNGSCODE</label>
              <input id="inpTotpConfirmCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="000 000" class="inp st-otp-inp w-full py-2 px-3 font-bold text-center"/>
            </div>
            ${errHtml}
            <div class="flex flex-wrap items-center gap-2">
              <button type="submit" ${t.busy?'disabled':''} class="btn btn-ok flex-1 py-2 px-3 text-xs font-bold">${icon('check','w-3.5 h-3.5')}<span>Code bestätigen &amp; 2FA aktivieren</span></button>
              <button type="button" data-action="totp-setup-cancel" ${t.busy?'disabled':''} class="btn py-2 px-3 text-xs font-semibold">Abbrechen</button>
            </div>
          </form>
        </div>
      </div>
    </div>`;
  }else if(t.step==='backupCodes'){
    const codes=Array.isArray(t.backupCodes)?t.backupCodes:[];
    contentHtml=`<div class="space-y-3">
      <div class="p-3 rounded-lg border border-[var(--st-warn-b)] bg-[var(--st-warn-s)] text-[var(--st-warn)] text-xs font-semibold flex items-start gap-2">
        ${icon('alertTriangle','w-4 h-4 shrink-0 mt-0.5')}
        <span>${t.fromRegen?'Deine alten Backup-Codes sind jetzt ungültig.':'2FA ist jetzt aktiv!'} Speichere diese 8 Einmal-Backup-Codes sicher ab — sie werden <strong>nur jetzt</strong> angezeigt. Jeder Code funktioniert genau einmal.</span>
      </div>
      <div class="st-backup-grid">
        ${codes.map(c=>`<code class="st-backup-code">${esc(c)}</code>`).join('')}
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-action="totp-download-backups" class="btn btn-pri py-1.5 px-3 text-xs font-bold">${icon('download','w-3.5 h-3.5')}<span>Als TXT herunterladen</span></button>
        <button type="button" data-action="totp-copy-backups" class="btn py-1.5 px-3 text-xs font-semibold">${icon('copy','w-3.5 h-3.5')}<span>Alle kopieren</span></button>
        ${t.backupDownloaded?`<span class="st-chip is-ok">${icon('check','w-3 h-3')}<span>Heruntergeladen</span></span>`:''}
      </div>
      <label class="flex items-start gap-2 text-xs text-[var(--txt)] cursor-pointer select-none p-2.5 rounded-lg bg-[var(--st-subtle)] border bdr-line">
        <input id="chkTotpBackupAck" type="checkbox" class="mt-0.5 rounded shrink-0" ${t.backupSavedAck?'checked':''}/>
        <span>Ich habe meine 8 Backup-Codes sicher gespeichert und weiß, dass sie nicht erneut angezeigt werden.</span>
      </label>
      <div class="flex justify-end">
        <button type="button" data-action="totp-backup-done" ${t.backupSavedAck?'':'disabled'} class="btn btn-ok py-2 px-4 text-xs font-bold">${icon('check','w-3.5 h-3.5')}<span>Fertig</span></button>
      </div>
    </div>`;
  }else if(t.step==='regen'){
    contentHtml=`<form id="formTotpRegen" class="space-y-3">
      <div class="p-2.5 rounded-lg border border-[var(--st-warn-b)] bg-[var(--st-warn-s)] text-xs text-[var(--st-warn)] flex items-start gap-2">
        ${icon('info','w-4 h-4 shrink-0 mt-0.5')}
        <span>Beim Erzeugen neuer Backup-Codes werden alle bisherigen Codes sofort ungültig. Aus Sicherheitsgründen ist hier ein aktueller 6-stelliger App-Code erforderlich (kein Backup-Code).</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label for="inpTotpRegenPass" class="block text-[10px] font-bold t-mut mb-1">PASSWORT</label>
          <div class="st-pass-wrap">
            <input id="inpTotpRegenPass" type="password" autocomplete="current-password" placeholder="Dein Passwort..." class="inp w-full py-2 px-3 text-xs sm:text-sm font-semibold"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpTotpRegenPass" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
          </div>
        </div>
        <div>
          <label for="inpTotpRegenCode" class="block text-[10px] font-bold t-mut mb-1">6-STELLIGER APP-CODE</label>
          <input id="inpTotpRegenCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="000 000" class="inp st-otp-inp w-full py-2 px-3 font-bold text-center"/>
        </div>
      </div>
      ${errHtml}
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button type="button" data-action="totp-flow-cancel" ${t.busy?'disabled':''} class="btn py-1.5 px-3 text-xs font-semibold">Abbrechen</button>
        <button type="submit" ${t.busy?'disabled':''} class="btn btn-pri py-1.5 px-3.5 text-xs font-bold">${icon('refresh','w-3.5 h-3.5')}<span>8 neue Codes erzeugen</span></button>
      </div>
    </form>`;
  }else if(t.step==='disable'){
    contentHtml=`<form id="formTotpDisable" class="space-y-3">
      <div class="p-2.5 rounded-lg border border-[var(--st-danger-b)] bg-[var(--st-danger-s)] text-xs text-[var(--st-danger)] flex items-start gap-2">
        ${icon('shieldOff','w-4 h-4 shrink-0 mt-0.5')}
        <span>Wenn du 2FA deaktivierst, werden alle Backup-Codes gelöscht und bestehende andere Sitzungen beendet. Du kannst 2FA jederzeit wieder einrichten.</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label for="inpTotpDisablePass" class="block text-[10px] font-bold t-mut mb-1">PASSWORT</label>
          <div class="st-pass-wrap">
            <input id="inpTotpDisablePass" type="password" autocomplete="current-password" placeholder="Dein Passwort..." class="inp w-full py-2 px-3 text-xs sm:text-sm font-semibold"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpTotpDisablePass" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
          </div>
        </div>
        <div>
          <label for="inpTotpDisableCode" class="block text-[10px] font-bold t-mut mb-1">APP- ODER BACKUP-CODE</label>
          <input id="inpTotpDisableCode" type="text" autocomplete="off" spellcheck="false" maxlength="16" placeholder="000 000 oder XXXX-XXXX" class="inp st-otp-inp w-full py-2 px-3 font-bold text-center"/>
        </div>
      </div>
      ${errHtml}
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button type="button" data-action="totp-flow-cancel" ${t.busy?'disabled':''} class="btn py-1.5 px-3 text-xs font-semibold">Abbrechen</button>
        <button type="submit" ${t.busy?'disabled':''} class="btn btn-err py-1.5 px-3.5 text-xs font-bold">${icon('shieldOff','w-3.5 h-3.5')}<span>2FA deaktivieren</span></button>
      </div>
    </form>`;
  }else if(has2fa){
    contentHtml=`<div class="space-y-3">
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <span class="st-chip ${rem<=2?'is-warn':'is-ok'}">${icon('key','w-3 h-3')}<span>${rem} von 8 Backup-Codes übrig</span></span>
        ${CLOUD.deviceTrusted?`<span class="st-chip is-ok cursor-help" data-tip="Dieses Gerät ist für 30 Tage als vertraut gespeichert – bei erneutem Login hier ist kein 2FA-Code nötig. „Alle Geräte abmelden“ beendet dies sofort.">${icon('shield','w-3 h-3')}<span>Gerät vertraut</span></span>`:''}
        ${enabledDate?`<span class="t-mut">Aktiv seit ${esc(enabledDate)}</span>`:''}
      </div>
      <p class="text-xs t-mut leading-relaxed">Dein Account ist mit einem zweiten Faktor geschützt. Bei jeder neuen Anmeldung wird nach deinem Passwort ein 6-stelliger Code aus deiner Authenticator-App (oder ein Einmal-Backup-Code) abgefragt — es sei denn, du hast diesem Gerät für 30 Tage vertraut.</p>
      ${errHtml}
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-action="totp-open-regen" class="btn py-1.5 px-3 text-xs font-semibold">${icon('refresh','w-3.5 h-3.5')}<span>Backup-Codes neu erzeugen</span></button>
        <button type="button" data-action="totp-open-disable" class="btn btn-err py-1.5 px-3 text-xs font-semibold">${icon('shieldOff','w-3.5 h-3.5')}<span>2FA deaktivieren</span></button>
      </div>
    </div>`;
  }else{
    contentHtml=`<div class="space-y-3">
      <p class="text-xs t-mut leading-relaxed">Schütze deinen Account zusätzlich mit einer Authenticator-App (kein E-Mail-Konto nötig). Die Einrichtung wird erst aktiv, nachdem du einen gültigen 6-stelligen Code bestätigt hast — du kannst dich also nicht versehentlich aussperren.</p>
      ${CLOUD.mustChangePassword?`<p class="text-xs text-[var(--st-warn)] font-semibold">Bitte ändere zuerst dein Einmal-Passwort, bevor du 2FA einrichtest.</p>`:''}
      ${errHtml}
      <div class="flex justify-end">
        <button type="button" data-action="totp-setup-start" ${t.busy||CLOUD.mustChangePassword?'disabled':''} class="btn btn-pri py-2 px-4 text-xs font-bold">${icon('qrCode','w-3.5 h-3.5')}<span>2FA einrichten</span></button>
      </div>
    </div>`;
  }

  return `<div id="user2faSection" class="subcard p-3.5 space-y-3 border ${has2fa?'border-[var(--st-ok-b)]':'border-[var(--st-bdr-strong)]'}">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex items-center gap-1.5">
        ${icon('smartphone','w-4 h-4 text-acc')}
        <span>Zwei-Faktor-Authentifizierung (2FA)</span>
      </div>
      <span class="st-chip ${has2fa?'is-ok':''}">${icon(has2fa?'shield':'shieldOff','w-3 h-3')}<span>${has2fa?'Aktiv':'Nicht aktiv'}</span></span>
    </div>
    ${contentHtml}
  </div>`;
}

export function openUserProfile(targetUser){
  if(ensureAllRegistryUsers()) saveRegistryLocal();
  const raw=String(targetUser||'').trim();
  let key=findUserKeyByName(raw)||findUserKeyById(raw)||raw;
  if(!key||!canViewUserProfile(key)){
    toast('🔒 Du kannst nur dein eigenes Profil öffnen.');
    return false;
  }
  const curUser=String(CLOUD.currentUser||'').trim();
  if((!CLOUD.registry?.users?.[key]||CLOUD.registry.users[key]._deleted)&&curUser&&key.toLowerCase()===curUser.toLowerCase()){
    if(!CLOUD.registry.users||typeof CLOUD.registry.users!=='object') CLOUD.registry.users={};
    key=curUser;
    CLOUD.registry.users[key]=ensureUserRecord(key,{userId:'usr_'+uid(),passHash:'',createdAt:stamp(),avatar:'',nameHistory:[]},null);
    ensureAllRegistryUsers();
    saveRegistryLocal();
  }
  const rec=CLOUD.registry?.users?.[key];
  if(!rec||typeof rec!=='object'||rec._deleted){
    toast(`⚠️ Benutzerprofil „${key}“ nicht gefunden.`);
    return false;
  }
  if(UI.modal!=='userProfile'||UI.profileUser!==key){
    resetTotpUi();
    UI.confirmReset2faUser='';
  }
  UI.profileUser=key;
  UI.modal='userProfile';
  renderModal();
  return true;
}
export function ensureProfileModalAccess(){
  if(UI.modal==='userProfile'){
    const raw=String(UI.profileUser||'').trim();
    const key=findUserKeyByName(raw)||findUserKeyById(raw);
    if(!key||!canViewUserProfile(key)||!CLOUD.registry?.users?.[key]||CLOUD.registry.users[key]._deleted){
      UI.modal=null;
      UI.profileUser='';
      resetTotpUi();
    }
  }
}
export function closeActiveModal(force=false){
  if(UI.modal==='forcePasswordChange'&&CLOUD.mustChangePassword) return;
  if(!force&&UI.modal==='userProfile'&&UI.totpUi?.step==='backupCodes'&&!UI.totpUi.backupSavedAck){
    toast('Bitte bestätige zuerst per Häkchen, dass du deine 8 Backup-Codes gespeichert hast.');
    return;
  }
  if(UI.modal==='imgMenu'&&UI.imgReturnModal){
    const ret=UI.imgReturnModal;
    UI.imgReturnModal='';
    UI.imgZoomOpen=false;
    UI.modal=ret;
    applyTheme();
    renderModal();
    return;
  }
  if(UI.adminReturnModal&&UI.modal!==UI.adminReturnModal&&['adminIcons','tokenMarkers','userProfile','feedback','adminTempPw'].includes(UI.modal)){
    const ret=UI.adminReturnModal;
    UI.adminReturnModal='';
    UI.profileUser='';
    UI.confirmResetAllIcons=false;
    UI.confirmReset2faUser='';
    UI.adminResetPwResult=null;
    resetTotpUi();
    UI.modal=ret;
    applyTheme();
    renderModal(false,true);
    return;
  }
  const refocusPw=UI.modal==='dupPwName'?UI.dupPwWarn:null;
  UI.modal=null;
  UI.profileUser='';
  UI.adminReturnModal='';
  UI.adminResetPwResult=null;
  UI.adminSecurityError='';
  UI.confirmReset2faUser='';
  resetTotpUi();
  UI.forcePwError='';
  UI.recoveryError='';
  UI.recoveryWarning='';
  UI.ammoModalWeaponId='';
  UI.imgZoomOpen=false;
  UI.imgReturnModal='';
  UI.dupPwWarn=null;
  applyTheme();
  renderModal();
  if(D.open) renderDice();
  if(refocusPw){
    setTimeout(()=>{
      const targetInp=document.querySelector(`input[data-pwf="${refocusPw.targetKind}:${refocusPw.targetId}:name"]`);
      if(targetInp){targetInp.focus({preventScroll:true});targetInp.select?.();}
    },30);
  }
}
export function renderFbMiniChatHtml(item, asAdmin=false){
  if(!item) return '';
  if(!Array.isArray(item.messages)) item.messages=[];
  if(!FEEDBACK.replyDrafts||typeof FEEDBACK.replyDrafts!=='object') FEEDBACK.replyDrafts={};
  const canReply=Boolean((asAdmin&&CLOUD.isAdmin)||(!asAdmin&&CLOUD.currentUser&&String(item.author||'').toLowerCase()===CLOUD.currentUser.toLowerCase()));
  return `<div data-fb-minichat="${esc(item.id)}" class="subcard border bdr-acc/50 bg-[var(--st-subtle)] space-y-2 p-2.5 sm:p-3">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-1.5">
      <span class="text-xs font-extrabold text-acc">💬 Miniatur-Chat (${item.messages.length} ${item.messages.length===1?'Nachricht':'Nachrichten'})</span>
      <span class="text-[10px] font-semibold t-mut">Wird nach Erledigen/Löschen geschlossen</span>
    </div>
    <div class="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
      ${item.messages.length?item.messages.map(m=>{
        const isAdm=Boolean(m&&m.isAdmin);
        const bCls=isAdm?'border-amber-400/50 bg-amber-500/15':'bdr-acc bg-acc-soft/30';
        const authorHtml=isAdm?`<span class="font-black st-txt-warn">👑 Admin</span>`:renderUserNamePill(m.author,{cls:'font-extrabold text-acc'});
        return `<div class="p-2 rounded-lg border ${bCls} space-y-1">
          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            ${authorHtml}
            <span class="text-[10px] t-mut tabular">${esc(m.ts)}</span>
          </div>
          <div class="rtf-box text-xs leading-snug">${toRtfHtml(m.html)}</div>
        </div>`;
      }).join(''):`<div class="text-[11px] t-mut italic py-1.5 text-center">Noch keine Antworten im Chat.</div>`}
    </div>
    ${canReply?`<div class="rtf-wrap space-y-1.5 pt-1.5 border-t bdr-line">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="text-[11px] font-bold ${asAdmin?'st-txt-warn':'text-acc'}">${asAdmin?'👑 Antwort als Admin':'💬 Antwort an den Admin'}</span>
        ${renderRtfToolbarHtml(true)}
      </div>
      <div contenteditable="true" data-fb-reply="${esc(item.id)}" data-ph="${asAdmin?'Antwort als Admin schreiben...':'Antwort an den Admin schreiben...'}" class="inp w-full autogrow rtf-box min-h-[60px] text-xs">${toRtfHtml(FEEDBACK.replyDrafts[item.id]||'')}</div>
      <div class="flex justify-end">
        <button type="button" data-action="fb-send-reply" data-id="${esc(item.id)}" data-asadmin="${asAdmin?'1':'0'}" class="btn btn-pri py-1 px-3 text-xs">📨 Antworten</button>
      </div>
    </div>`:''}
  </div>`;
}
export function renderFbAdminPanelHtml(inExtraWin=false){
  if(!CLOUD.isAdmin) return '';
  const folders=Array.isArray(FEEDBACK.folders)&&FEEDBACK.folders.length?FEEDBACK.folders:clone(DEF_FB_FOLDERS);
  const allItems=Array.isArray(FEEDBACK.items)?FEEDBACK.items:[];
  if(FEEDBACK.activeFolderId!=='all'&&!folders.some(f=>f&&f.id===FEEDBACK.activeFolderId)) FEEDBACK.activeFolderId='all';
  const activeFid=FEEDBACK.activeFolderId||'all';
  const sortBy=FEEDBACK.sortBy||'newest';
  const filtered=allItems.filter(it=>it&&(activeFid==='all'||(String(it.folderId||'fb_inbox')===activeFid)));
  const sorted=[...filtered].sort((a,b)=>{
    if(sortBy==='oldest') return toInt(a.tsMs,0)-toInt(b.tsMs,0);
    if(sortBy==='author') return String(a.author||'').localeCompare(String(b.author||''),'de')||(toInt(b.tsMs,0)-toInt(a.tsMs,0));
    if(sortBy==='manual') return (toInt(a.order,0)-toInt(b.order,0))||(toInt(b.tsMs,0)-toInt(a.tsMs,0));
    return toInt(b.tsMs,0)-toInt(a.tsMs,0);
  });
  const validIds=new Set(allItems.map(it=>it&&it.id).filter(Boolean));
  if(!Array.isArray(FEEDBACK.selectedExportIds)) FEEDBACK.selectedExportIds=[];
  FEEDBACK.selectedExportIds=FEEDBACK.selectedExportIds.filter(id=>validIds.has(id));
  const selSet=new Set(FEEDBACK.selectedExportIds);
  const selCount=selSet.size;
  const visibleIds=sorted.map(it=>it.id);
  const allVisibleSel=visibleIds.length>0&&visibleIds.every(id=>selSet.has(id));
  const hdrHtml=`<div class="subcard p-2.5 sm:p-3 space-y-2 bg-[var(--st-subtle)]">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-xs font-extrabold st-txt-warn">📥 Admin-Posteingang (${filtered.length}/${allItems.length})</span>
        <label class="inline-flex items-center gap-1.5 text-xs font-bold t-mut">
          <span>Sortierung:</span>
          <select data-fb-sort="1" class="inp py-1 px-2 text-xs font-bold">
            <option value="newest" ${sortBy==='newest'?'selected':''}>Neueste zuerst</option>
            <option value="oldest" ${sortBy==='oldest'?'selected':''}>Älteste zuerst</option>
            <option value="author" ${sortBy==='author'?'selected':''}>Benutzer A–Z</option>
            <option value="manual" ${sortBy==='manual'?'selected':''}>Manuell ▲/▼</option>
          </select>
        </label>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        ${!inExtraWin?'<button type="button" data-action="open-fbadmin-win" class="btn py-1 px-2.5 text-xs bdr-acc bg-acc-soft text-acc">🪟 Extrafenster</button>':''}
      </div>
    </div>
    ${allItems.length?`<div class="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t bdr-line">
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="fb-export-toggle-all" class="btn py-1 px-2 text-[11px] font-bold" data-tip="${allVisibleSel?'Alle sichtbaren Einträge abwählen':'Alle sichtbaren offenen Einträge für den .txt-Export auswählen'}">${allVisibleSel?'☐ Sichtbare abwählen':'☑️ Alle sichtbaren wählen'}</button>
        ${selCount?`<button type="button" data-action="fb-export-clear" class="btn py-1 px-2 text-[11px] font-bold">✕ Auswahl (${selCount})</button>`:''}
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="fb-export-txt-selected" ${selCount?'':'disabled'} data-tip="${selCount===1?'Ausgewähltes Feedback (Titel & Text) als .txt herunterladen':(selCount>1?`${selCount} ausgewählte offene Feedbacks zusammen in EINER .txt-Datei herunterladen`:'Zuerst ein oder mehrere offene Feedbacks per Checkbox auswählen')}" class="btn ${selCount?'btn-pri':'opacity-50'} py-1 px-2.5 text-[11px] font-extrabold">💾 Auswahl als .txt (${selCount})</button>
        <button type="button" data-action="fb-export-txt-all" data-tip="Alle ${allItems.length} noch offenen Feedbacks (Titel &amp; Text) in EINER .txt-Datei herunterladen" class="btn border-cyan-400/50 bg-cyan-500/15 st-txt-info py-1 px-2.5 text-[11px] font-extrabold">📥 Alle offenen (.txt)</button>
      </div>
    </div>`:''}
  </div>`;
  const foldersHtml=`<div class="subcard p-2.5 space-y-2 bg-[var(--st-subtle)]">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="fb-select-folder" data-fid="all" class="btn py-1 px-2.5 text-xs font-extrabold ${activeFid==='all'?'btn-pri':''}">📁 Alle (${allItems.length})</button>
        ${folders.map(f=>{
          const cnt=allItems.filter(it=>it&&String(it.folderId||'fb_inbox')===f.id).length;
          const isAct=activeFid===f.id;
          const canDel=!f.isSystem&&f.id!=='fb_inbox';
          const isConfirmDel=canDel&&FEEDBACK.confirmDelFolderId===f.id;
          return `<div class="inline-flex items-center gap-0.5">
            <button type="button" data-action="fb-select-folder" data-fid="${esc(f.id)}" class="btn py-1 px-2.5 text-xs font-extrabold ${isAct?'btn-pri':''}">${esc(f.name)} (${cnt})</button>
            ${canDel?(isConfirmDel
              ?`<button type="button" data-action="fb-confirm-del-folder" data-fid="${esc(f.id)}" class="btn bg-rose-600 text-white border-rose-600 py-1 px-2 text-[10px] font-black">Löschen? (2/2)</button><button type="button" data-action="fb-cancel-del-folder" class="btn py-1 px-1.5 text-[10px]">✕</button>`
              :`<button type="button" data-action="fb-ask-del-folder" data-fid="${esc(f.id)}" data-tip="Ordner löschen (Einträge wandern in den Posteingang)" class="btn btn-err py-1 px-1.5 text-[10px]">✕</button>`
            ):''}
          </div>`;
        }).join('')}
      </div>
      <div class="flex flex-wrap items-center gap-1.5 min-w-0 w-full sm:w-auto">
        <input type="text" data-fb-new-folder="1" value="${esc(FEEDBACK.newFolderName||'')}" placeholder="Neuer Ordner..." class="inp py-1 px-2 text-xs flex-1 min-w-0 sm:flex-none sm:w-44"/>
        <button type="button" data-action="fb-add-folder" ${FEEDBACK.saving?'disabled':''} class="btn btn-ok py-1 px-2.5 text-xs font-extrabold shrink-0">+ Ordner</button>
      </div>
    </div>
  </div>`;
  const listHtml=!sorted.length
    ?`<div class="subcard border-dashed p-6 text-center text-xs t-mut">📭 Keine Feedback-Einträge in dieser Ansicht.</div>`
    :`<div class="space-y-3">${sorted.map((it,idx)=>{
      const titleTxt=String(it.title||'').trim()||'Feedback ohne Betreff';
      const isDelConfirm=FEEDBACK.confirmDelId===it.id;
      const isExpSel=selSet.has(it.id);
      const curFid=folders.some(f=>f.id===it.folderId)?it.folderId:'fb_inbox';
      return `<div class="subcard p-3.5 space-y-2.5 border ${isExpSel?'border-cyan-400/70 bg-cyan-500/8':'bdr-line'}">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0 flex-1 flex items-start gap-2">
            <button type="button" data-action="fb-toggle-export-select" data-id="${esc(it.id)}" aria-pressed="${isExpSel?'true':'false'}" data-tip="${isExpSel?'Für .txt-Export abwählen':'Für .txt-Export auswählen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0 mt-0.5 ${isExpSel?'border-cyan-400 bg-cyan-500/25 st-txt-info':'opacity-75 hover:opacity-100'}">${isExpSel?'☑':'☐'}</button>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-black text-sm text-acc break-words">${esc(titleTxt)}</span>
                ${renderUserNamePill(it.author||'Gast',{cls:'px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-indigo-500/20 st-txt-mlp border border-indigo-400/40'})}
                <span class="text-[11px] t-mut tabular">🕒 ${esc(it.ts||'')}</span>
              </div>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full shrink-0">
            <button type="button" data-action="fb-export-txt-one" data-id="${esc(it.id)}" data-tip="Dieses Feedback (Titel &amp; Text) direkt als .txt herunterladen" class="btn py-1 px-2 text-[11px] font-extrabold border-cyan-400/45 bg-cyan-500/10 st-txt-info">💾 .txt</button>
            <select data-fb-move-folder="${esc(it.id)}" data-tip="In Ordner verschieben" class="inp py-0.5 px-2 text-[11px] font-bold max-w-full min-w-0">
              ${folders.map(f=>`<option value="${esc(f.id)}" ${curFid===f.id?'selected':''}>${esc(f.name)}</option>`).join('')}
            </select>
            <div class="inline-flex items-center gap-0.5">
              <button type="button" data-action="fb-move-item" data-id="${esc(it.id)}" data-dir="-1" ${idx===0?'disabled':''} data-tip="Manuell nach oben schieben" class="btn py-0.5 px-1.5 text-[11px]">▲</button>
              <button type="button" data-action="fb-move-item" data-id="${esc(it.id)}" data-dir="1" ${idx===sorted.length-1?'disabled':''} data-tip="Manuell nach unten schieben" class="btn py-0.5 px-1.5 text-[11px]">▼</button>
            </div>
            <button type="button" data-action="fb-done-item" data-id="${esc(it.id)}" ${FEEDBACK.saving?'disabled':''} data-tip="Als erledigt markieren (wandert ins Benutzer-Backlog, Chat wird geschlossen)" class="btn btn-ok py-1 px-2.5 text-xs font-extrabold">✅ Erledigt</button>
            ${isDelConfirm
              ?`<span class="inline-flex items-center gap-1"><button type="button" data-action="fb-confirm-del-item" data-id="${esc(it.id)}" class="btn bg-rose-600 text-white border-rose-600 py-1 px-2 text-[11px] font-black">Löschen? (2/2)</button><button type="button" data-action="fb-cancel-del-item" class="btn py-1 px-1.5 text-[11px]">✕</button></span>`
              :`<button type="button" data-action="fb-ask-del-item" data-id="${esc(it.id)}" ${FEEDBACK.saving?'disabled':''} data-tip="Eintrag löschen (wird im Benutzer-Backlog als Gelöscht vermerkt)" class="btn btn-err py-1 px-2.5 text-xs font-extrabold">🗑️ Löschen</button>`}
          </div>
        </div>
        <div class="rtf-box text-xs sm:text-sm p-2.5 rounded-lg bg-[var(--st-subtle)] border bdr-line leading-relaxed">${toRtfHtml(it.html||'')}</div>
        ${renderFbMiniChatHtml(it, true)}
      </div>`;
    }).join('')}</div>`;
  return `<div class="space-y-3">${hdrHtml}${foldersHtml}${listHtml}</div>`;
}
export function renderFbAdminWin(){
  if(!CLOUD.isAdmin) FBW.open=false;
  const mount=$('fbAdminMount'), bd=$('fbAdminBackdrop');
  if(!mount) return;
  const hadContent=mount.childElementCount>0;
  const snap=hadContent?captureScrollState(mount):null;
  applyWinFrame('fbadmin',mount,bd,WIN_DEFAULTS.fbadmin.dockClass);
  if(!FBW.open){mount.innerHTML='';return;}
  const mob=isMobileLayout();
  mount.innerHTML=`<div class="st-float-card p-0 relative ${mob?'rounded-none border-0':''} flex-1 h-full flex flex-col min-h-0 overflow-hidden">
    <div data-win-drag="fbadmin" class="st-win-hdr win-drag-hdr">
      <div class="flex items-center gap-2 min-w-0 flex-1">
        <span class="text-acc shrink-0">${icon('feedback','w-4 h-4')}</span>
        <span class="text-xs sm:text-sm font-bold truncate">Feedback-Ablage (Admin)</span>
      </div>
      <div class="flex items-center gap-0.5 shrink-0">
        ${renderWinCtrlBtns('fbadmin')}
        <button type="button" data-action="fb-refresh" ${FEEDBACK.loading?'disabled':''} aria-label="Aktualisieren" data-tip="Feedback vom Server aktualisieren" class="st-win-btn">${icon('refresh','w-3.5 h-3.5')}</button>
        <button type="button" data-action="close-fbadmin" aria-label="Extrafenster schließen" data-tip="Extrafenster schließen" class="st-win-btn is-danger">${icon('close','w-4 h-4')}</button>
      </div>
    </div>
    <div data-scroll-key="fbAdminBody" class="p-3 sm:p-4 space-y-3 min-w-0 flex-1 min-h-0 overflow-y-auto overscroll-contain${mob?' safe-pb':''}">
      ${renderFbAdminPanelHtml(true)}
    </div>
    ${renderWinResizeHandles('fbadmin')}
  </div>`;
  if(snap) restoreScrollState(mount,snap);
}
export function renderFbStatusBadge(b, activeItem=null){
  const hasAdminReply=Boolean(activeItem&&((toInt(activeItem.lastAdminReplyMs,0)>0)||(Array.isArray(activeItem.messages)&&activeItem.messages.some(m=>m&&m.isAdmin))));
  const rawSt=String(b?.status||'open').trim().toLowerCase();
  const effSt=(rawSt==='open'&&hasAdminReply)?'answered':rawSt;
  const closedSuffix=b?.closedAt?` (${esc(b.closedAt)})`:'';
  if(effSt==='deleted') return `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-500/20 st-txt-danger border border-rose-500/40">🗑️ Gelöscht${closedSuffix}</span>`;
  if(effSt==='resolved'||effSt==='done') return `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-500/20 st-txt-ok border border-emerald-500/40">✅ Erledigt${closedSuffix}</span>`;
  if(effSt==='answered') return `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-sky-500/20 st-txt-info border border-sky-400/50">💬 Beantwortet</span>`;
  return `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/20 st-txt-warn border border-amber-400/50">🟡 Offen</span>`;
}
export function renderFbBacklogPanelHtml(){
  if(!CLOUD.isAdmin) return '';
  if(!Array.isArray(FEEDBACK.backlog)) FEEDBACK.backlog=[];
  const allUsers=sortAlpha([...Object.keys(CLOUD.registry?.users||{}), ...(FEEDBACK.backlog||[]).map(b=>b.author)]);
  const countByUser=u=>(FEEDBACK.backlog||[]).filter(b=>b&&String(b.author||'').toLowerCase()===String(u||'').toLowerCase()).length;
  const curSel=String(FEEDBACK.backlogUser||'all');
  const usersWithEntries=allUsers.filter(u=>countByUser(u)>0);
  const filtered=(FEEDBACK.backlog||[])
    .filter(b=>b&&(curSel==='all'||String(b.author||'').toLowerCase()===curSel.toLowerCase()))
    .sort((a,b)=>toInt(b.tsMs,0)-toInt(a.tsMs,0));
  const filterRowHtml=`<div class="subcard p-2.5 sm:p-3 space-y-2 bg-[var(--st-subtle)]">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-xs font-extrabold st-txt-warn">📚 Benutzer-Backlogs (${filtered.length}/${FEEDBACK.backlog.length})</span>
        <select data-fb-backlog-user="1" class="inp py-1 px-2.5 text-xs font-bold">
          <option value="all" ${curSel==='all'?'selected':''}>👥 Alle Benutzer (${FEEDBACK.backlog.length})</option>
          ${allUsers.map(u=>{
            const cnt=countByUser(u);
            const isSel=curSel!=='all'&&curSel.toLowerCase()===u.toLowerCase();
            return `<option value="${esc(u)}" ${isSel?'selected':''}>👤 ${esc(u)} (${cnt})</option>`;
          }).join('')}
        </select>
      </div>
    </div>
    ${usersWithEntries.length?`<div class="flex flex-wrap items-center gap-1.5 pt-1 border-t bdr-line">
      <button type="button" data-action="fb-set-backlog-user" data-user="all" class="pill text-[11px] py-0.5 px-2.5 ${curSel==='all'?'bdr-acc bg-acc-soft text-acc':''}">👥 Alle (${FEEDBACK.backlog.length})</button>
      ${usersWithEntries.map(u=>{
        const cnt=countByUser(u);
        const isSel=curSel!=='all'&&curSel.toLowerCase()===u.toLowerCase();
        return `<button type="button" data-action="fb-set-backlog-user" data-user="${esc(u)}" class="pill text-[11px] py-0.5 px-2.5 ${isSel?'bdr-acc bg-acc-soft text-acc':''}">👤 ${esc(u)} (${cnt})</button>`;
      }).join('')}
    </div>`:''}
  </div>`;
  const cardsHtml=!filtered.length
    ?`<div class="subcard border-dashed p-6 text-center text-xs t-mut">📭 Keine Backlog-Einträge für diese Auswahl vorhanden.</div>`
    :`<div class="space-y-2.5">${filtered.map(b=>{
      const activeItem=(Array.isArray(FEEDBACK.items)?FEEDBACK.items:[]).find(it=>it&&it.id===b.id)||null;
      const stBadge=renderFbStatusBadge(b, activeItem);
      return `<div class="subcard p-3 space-y-2 border bdr-line">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            ${renderUserNamePill(b.author,{cls:'px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-indigo-500/20 st-txt-mlp border border-indigo-400/40'})}
            <span class="font-black text-xs sm:text-sm text-acc break-words">${esc(b.title||'Feedback')}</span>
            <span class="text-[11px] t-mut tabular">🕒 ${esc(b.ts)}</span>
          </div>
          <div class="shrink-0">${stBadge}</div>
        </div>
        <div class="rtf-box text-xs p-2 rounded bg-[var(--st-subtle)] border bdr-line">${toRtfHtml(b.html)}</div>
      </div>`;
    }).join('')}</div>`;
  return `<div class="space-y-3">${filterRowHtml}${cardsHtml}</div>`;
}
export function renderFeedbackModalHtml(){
  if(!CLOUD.isAdmin&&(FEEDBACK.activeTab==='admin'||FEEDBACK.activeTab==='backlog')){
    FEEDBACK.activeTab='write';
  }
  const tab=FEEDBACK.activeTab||'write';
  const curUser=String(CLOUD.currentUser||'').trim();
  const myBacklog=curUser
    ?(Array.isArray(FEEDBACK.backlog)?FEEDBACK.backlog:[])
        .filter(b=>b&&String(b.author||'').trim().toLowerCase()===curUser.toLowerCase())
        .sort((a,b)=>toInt(b.tsMs,0)-toInt(a.tsMs,0))
    :[];
  const activeItemsCnt=Array.isArray(FEEDBACK.items)?FEEDBACK.items.length:0;
  const totalBacklogCnt=Array.isArray(FEEDBACK.backlog)?FEEDBACK.backlog.length:0;

  const tabsHtml=`<div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2.5">
    <div class="st-modal-tabs">
      <button type="button" data-action="fb-tab" data-tab="write" class="st-modal-tab ${tab==='write'?'is-active':''}">${icon('edit','w-3.5 h-3.5')}<span>Feedback schreiben</span></button>
      <button type="button" data-action="fb-tab" data-tab="mylog" class="st-modal-tab ${tab==='mylog'?'is-active':''}">${icon('scroll','w-3.5 h-3.5')}<span>Mein Feedback-Log</span>${curUser?` <span class="opacity-80 tabular text-[10px]">(${myBacklog.length})</span>`:''}</button>
      ${CLOUD.isAdmin===true?`
        <button type="button" data-action="fb-tab" data-tab="admin" class="st-modal-tab is-admin ${tab==='admin'?'is-active':''}">${icon('download','w-3.5 h-3.5')}<span>Admin-Posteingang</span> <span class="opacity-80 tabular text-[10px]">(${activeItemsCnt})</span></button>
        <button type="button" data-action="fb-tab" data-tab="backlog" class="st-modal-tab is-admin ${tab==='backlog'?'is-active':''}">${icon('bookOpen','w-3.5 h-3.5')}<span>Benutzer-Backlogs</span> <span class="opacity-80 tabular text-[10px]">(${totalBacklogCnt})</span></button>
      `:''}
    </div>
    <div class="flex items-center gap-1.5">
      ${FEEDBACK.lastLoadedTs?`<span class="text-[10px] t-mut tabular hidden sm:inline">Stand: ${esc(FEEDBACK.lastLoadedTs)}</span>`:''}
      ${CLOUD.isAdmin===true?`<button type="button" data-action="fb-refresh" ${FEEDBACK.loading?'disabled':''} class="btn py-1 px-2.5 text-xs font-bold inline-flex items-center gap-1">${icon('refresh','w-3.5 h-3.5')}<span>Aktualisieren</span></button>`:`<button type="button" data-action="fb-refresh" ${FEEDBACK.loading?'disabled':''} class="btn py-1 px-2 text-[11px] inline-flex items-center justify-center" aria-label="Aktualisieren" data-tip="Feedback-Status aktualisieren">${icon('refresh','w-3.5 h-3.5')}</button>`}
    </div>
  </div>`;

  const statusBanner=FEEDBACK.error?`<div class="p-2.5 rounded-xl border border-amber-400/50 bg-amber-500/10 st-txt-warn text-xs font-semibold flex items-center justify-between gap-2"><span>⚠️ ${esc(FEEDBACK.error)}</span></div>`:'';

  let bodyHtml='';
  if(tab==='write'){
    if(!curUser){
      bodyHtml=`<div class="subcard p-6 border-2 border-amber-500/40 bg-amber-500/10 text-center space-y-2">
        <div class="text-2xl">🔒</div>
        <div class="text-sm font-black st-txt-warn">🔒 Nur für eingeloggte Benutzer – Bitte melde dich zuerst in der Lobby mit deinem Benutzernamen an, damit dein Feedback mit Benutzername und Zeitstempel übermittelt werden kann.</div>
      </div>`;
    }else{
      bodyHtml=`<div class="space-y-3">
        <div class="subcard p-3 flex flex-wrap items-center justify-between gap-2 bg-acc-soft/20 bdr-acc">
          <div class="flex items-center gap-2 text-xs font-bold">
            ${renderUserNamePill(curUser,{cls:'px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 st-txt-ok font-black'})}
            <span class="t-mut">Dein Feedback wird mit Benutzername und Zeitstempel versehen und ist <strong>ausschließlich für den Admin</strong> sichtbar.</span>
          </div>
        </div>
        <div class="space-y-1.5">
          <label for="fbDraftTitle" class="block text-xs font-extrabold text-acc uppercase tracking-wider">Betreff / Titel (optional)</label>
          <input id="fbDraftTitle" data-fb-draft="title" type="text" value="${esc(FEEDBACK.draftTitle||'')}" placeholder="Kurzer Betreff (z.B. Wunsch für Kräfte-Filter, Bug bei Rüstung...)" class="inp w-full text-sm font-bold py-2 px-3"/>
        </div>
        <div class="space-y-1.5 rtf-wrap">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="text-xs font-extrabold text-acc uppercase tracking-wider">Nachricht / Beschreibung</label>
            ${renderRtfToolbarHtml(true)}
          </div>
          <div contenteditable="true" id="fbDraftBody" data-fb-draft="html" data-ph="Dein Feedback, Wunsch oder Bug-Report..." class="inp w-full autogrow rtf-box min-h-[140px] text-xs sm:text-sm p-3">${toRtfHtml(FEEDBACK.draftHtml||'')}</div>
        </div>
        <div class="flex items-center justify-end gap-2 pt-1">
          <button type="button" data-action="fb-submit" ${FEEDBACK.saving?'disabled':''} class="btn btn-pri py-2 px-4 text-xs sm:text-sm font-black shadow-lg">${FEEDBACK.saving?'⏳ Wird gesendet...':'📨 Feedback absenden'}</button>
        </div>
      </div>`;
    }
  }else if(tab==='mylog'){
    if(!curUser){
      bodyHtml=`<div class="subcard p-6 border-2 border-amber-500/40 bg-amber-500/10 text-center space-y-2">
        <div class="text-2xl">🔒</div>
        <div class="text-sm font-black st-txt-warn">🔒 Nur für eingeloggte Benutzer – Bitte melde dich zuerst in der Lobby mit deinem Benutzernamen an, um dein persönliches Feedback-Log einzusehen.</div>
      </div>`;
    }else if(!myBacklog.length){
      bodyHtml=`<div class="subcard border-dashed p-6 text-center text-xs t-mut space-y-2">
        <div class="text-lg">📭</div>
        <div>Du hast bisher noch kein Feedback eingereicht. Wechsle auf <strong>„✍️ Feedback schreiben“</strong>, um dem Admin eine Nachricht zu senden.</div>
      </div>`;
    }else{
      bodyHtml=`<div class="space-y-3">${myBacklog.map(b=>{
        const activeItem=(Array.isArray(FEEDBACK.items)?FEEDBACK.items:[]).find(it=>it&&it.id===b.id)||null;
        const stBadge=renderFbStatusBadge(b, activeItem);
        const titleTxt=String(b.title||'').trim()||'Feedback ohne Betreff';
        return `<div class="subcard p-3.5 space-y-2.5 border bdr-line">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="font-black text-sm text-acc break-words">${esc(titleTxt)}</div>
              <div class="text-[11px] t-mut tabular mt-0.5">🕒 ${esc(b.ts||'')} • ${renderUserNamePill(b.author||curUser,{cls:'font-bold'})}</div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 shrink-0">${stBadge}</div>
          </div>
          <div class="rtf-box text-xs sm:text-sm p-2.5 rounded-lg bg-[var(--st-subtle)] border bdr-line leading-relaxed">${toRtfHtml(b.html||'')}</div>
          ${activeItem ? renderFbMiniChatHtml(activeItem, false) : ''}
        </div>`;
      }).join('')}</div>`;
    }
  }else if(tab==='admin'||tab==='backlog'){
    if(!CLOUD.isAdmin){
      bodyHtml=`<div class="subcard p-6 border-2 border-rose-500/40 bg-rose-500/10 text-center text-xs font-black st-txt-danger">🔒 Zugriff verweigert – Dieser Bereich ist strikt dem Admin vorbehalten.</div>`;
    }else if(tab==='admin'){
      bodyHtml=renderFbAdminPanelHtml(false);
    }else{
      bodyHtml=`${renderFbBacklogPanelHtml()}`;
    }
  }

  return `<div class="space-y-4">
    ${tabsHtml}
    ${statusBanner}
    ${FEEDBACK.loading&&!FEEDBACK.loaded?`<div class="subcard p-6 text-center text-xs t-mut animate-pulse">⏳ Feedback-Daten werden vom Server geladen...</div>`:bodyHtml}
  </div>`;
}
export function buildHdrPillsHtml(P,M=calcActiveMods()){
  const spTip=`Steigerungspunkte (aufgewendet / gesamt)\n• Basis (Stufe ${P.lvl}): ${P.baseSp} SP${P.bonusSp?`\n• Bonus-SP: ${fmtSign(P.bonusSp)} SP`:''}${P.spMod?`\n• SP-Mod (Effekte): ${fmtSign(P.spMod)} SP\n${P.spModSrc}`:''}\nNoch frei verfügbar: ${P.spRem} SP`;
  return `<button type="button" data-action="switch-tab" data-tab="chronicle" data-tip="Charakterstufe\nPro Stufe: +5 SP\nJede 10. Stufe: +1 MsP" class="st-sh-pill is-acc"><span class="st-sh-pill-lbl">St.</span><span>${P.lvl}</span></button>
    <button type="button" data-action="switch-tab" data-tab="chronicle" data-tip="Erfahrungspunkte\nJe 100 EP = +1 Stufe (mit Rest-Übertrag)\nPro Stufe: +5 SP • Jede 10. Stufe: +1 MsP" class="st-sh-pill st-sh-pill-ep"><span class="st-sh-pill-lbl">EP</span><span>${S.progression.ep}/100</span></button>
    <button type="button" data-action="switch-tab" data-tab="chronicle" data-tip="${esc(spTip)}" class="st-sh-pill ${P.spRem<0?'is-danger':''}"><span class="st-sh-pill-lbl">SP</span><span>${P.spSpent}/${P.totSp}</span></button>
    <button type="button" data-action="switch-tab" data-tab="chronicle" data-tip="Meisterschaftspunkte (aufgewendet / gesamt)\nNoch frei verfügbar: ${P.mspRem} MsP" class="st-sh-pill ${P.mspRem<0?'is-danger':''}"><span class="st-sh-pill-lbl">MsP</span><span>${P.mspSpent}/${P.totMsp}</span></button>`;
}

export function syncHdrCtxBtnState(){
  const sheetOpen=Boolean(CTX_MENU.open&&CTX_MENU.key==='hdr-sheet-menu');
  const lobbyOpen=Boolean(CTX_MENU.open&&CTX_MENU.key==='hdr-lobby-menu');
  const enemyOpen=Boolean(CTX_MENU.open&&CTX_MENU.key==='hdr-enemy-banner-menu');
  document.querySelectorAll('[data-action="open-sheet-ctx-menu"]').forEach(b=>{
    b.setAttribute('aria-expanded',sheetOpen?'true':'false');
    b.classList.toggle('is-active',sheetOpen);
  });
  document.querySelectorAll('[data-action="open-lobby-ctx-menu"],[data-action="toggle-mobile-lobby-menu"]').forEach(b=>{
    b.setAttribute('aria-expanded',lobbyOpen?'true':'false');
    b.classList.toggle('is-active',lobbyOpen);
  });
  document.querySelectorAll('[data-action="open-enemy-banner-menu"]').forEach(b=>{
    b.setAttribute('aria-expanded',enemyOpen?'true':'false');
  });
}

function mapPageHref(){
  const camp=UI.inLobby?String(CLOUD.activeCampaignId||''):getCharCampaignId(S.charId);
  const q=new URLSearchParams({karte:'1'});
  if(camp&&camp!=='default') q.set('camp', camp);
  return `?${q.toString()}`;
}

export function openEnemyBannerMenu(anchorEl){
  if(!isEnemySheet(S)) return;
  const em=getEnemyMeta(S.charId);
  const allCamps=getCampaigns();
  const campMap=new Map(allCamps.map(c=>[c.id,c.name||'Kampagne']));
  const assigned=em.campaignIds.map(id=>({id,name:campMap.get(id)||id,vis:isEnemyDiceVisibleInCampaign(S.charId,id)}));
  const canToggle=!CLOUD.viewingRemote&&canToggleEnemyStatus();
  const canManage=!CLOUD.viewingRemote&&canManageEnemySheet(S.charId);
  const quickCampId=canToggle&&em.isEnemy&&!em.archived
    ?((CLOUD.activeCampaignId&&em.campaignIds.includes(CLOUD.activeCampaignId)&&canManageCampaign(CLOUD.activeCampaignId))
      ?CLOUD.activeCampaignId
      :(em.campaignIds.find(id=>canManageCampaign(id))||''))
    :'';
  const quickVis=quickCampId?isEnemyDiceVisibleInCampaign(S.charId,quickCampId):false;
  const quickCampName=quickCampId?(campMap.get(quickCampId)||'Kampagne'):'';
  const items=[];
  if(canToggle){
    items.push({
      iconHtml:true,
      icon:icon(em.isEnemy?'npc':'fileText','w-3.5 h-3.5'),
      label:em.isEnemy?'NPC-Status: Aktiv':'Vorlage (nicht als NPC aktiv)',
      sub:'Zwischen aktivem NPC-Bogen und Vorlage umschalten',
      action:'toggle-enemy-active',
      dataset:{id:S.charId},
      active:Boolean(em.isEnemy),
      badge:em.isEnemy?'AN':'AUS'
    });
    items.push({
      iconHtml:true,
      icon:icon('map','w-3.5 h-3.5'),
      label:'Kampagnen zuordnen',
      sub:assigned.length?assigned.map(c=>c.name).join(', '):'Noch keiner Kampagne zugeordnet',
      action:'open-enemy-camp-picker',
      dataset:{id:S.charId},
      badge:String(assigned.length)
    });
  }
  if(quickCampId){
    items.push({
      iconHtml:true,
      icon:icon(quickVis?'eye':'eyeOff','w-3.5 h-3.5'),
      label:quickVis?'Im Würfelassistenten sichtbar':'Im Würfelassistenten verborgen',
      sub:`Für „${quickCampName}“ umschalten`,
      action:'toggle-enemy-dice-vis',
      dataset:{id:S.charId,camp:quickCampId},
      active:Boolean(quickVis),
      badge:quickVis?'AN':'AUS'
    });
  }
  if(canManage){
    if(items.length) items.push({type:'sep'});
    items.push({
      iconHtml:true,
      icon:icon('tag','w-3.5 h-3.5'),
      label:'Kategorie ändern',
      sub:em.category?`Aktuell: ${em.category}`:'Noch keine Kategorie gesetzt',
      action:'edit-enemy-category',
      dataset:{id:S.charId}
    });
    items.push({
      iconHtml:true,
      icon:icon(em.archived?'undo':'archive','w-3.5 h-3.5'),
      label:em.archived?'Aus Archiv aktivieren':'Wegsortieren (Archivieren)',
      sub:em.archived?'NPC-Bogen wieder aktiv anzeigen':'In das NPC-Archiv verschieben',
      action:'toggle-enemy-archive',
      dataset:{id:S.charId}
    });
  }
  if(!items.length) return;
  openCtxMenu({
    key:'hdr-enemy-banner-menu',
    title:em.isEnemy?'NPC-Bogen-Optionen':'Vorlagen-Optionen',
    anchorEl,
    align:'right',
    minWidth:250,
    items,
    onClose:syncHdrCtxBtnState
  });
  syncHdrCtxBtnState();
}

export function openSheetCtxMenu(anchorEl){
  const isCompact=window.innerWidth<768;
  const M=calcActiveMods(), lpReg=getLpRegen(M), mlpReg=getMlpRegen(M);
  const lpCap=getEffectivePoolCap('lp',M), mlpCap=getEffectivePoolCap('mlp',M), apCap=getEffectivePoolCap('ap',M), mapCap=getEffectivePoolCap('map',M);
  const fmtHdrRes=(k,cap)=>{if(cap.reserved<=0)return '';const s=getReservedSrcList(k);return `\n• Reserviert: −${cap.reserved} ${getResLabel(k)}${s.length?` (${s.join(', ')})`:''} → Frei max: ${cap.effMax}`;};
  const simpleRestTip=`Pause ausführen\nStellt AP (${apCap.effMax}${apCap.reserved?` von ${apCap.fullMax}`:''}) und mAP (${mapCap.effMax}${mapCap.reserved?` von ${mapCap.fullMax}`:''}) wieder her.${fmtHdrRes('ap',apCap)}${fmtHdrRes('map',mapCap)}\nHinweis: Ausgebrannte Sekundärattribute (meistens wie AP und mAP) werden durch eine Pause NICHT regeneriert.`;
  const unruheOn=Boolean(S.statusEffects?.unruhe?.active), unruheSt=unruheOn?Math.max(1,toInt(S.statusEffects?.unruhe?.stacks,1)):0;
  const fullRestTip=`Erholsame Rast ausführen\nStellt einfache Regeneration wieder her:\n• +${lpReg} LP (1 × ${lpReg} LP-Reg., bis max. ${lpCap.effMax}${lpCap.reserved?` von ${lpCap.fullMax}`:''})${fmtHdrRes('lp',lpCap)}\n• ${unruheOn?`Unruhe (${unruheSt}× aktiv): Keine mLP-Regeneration, stattdessen −2 mLP & −1 Stapel Unruhe${unruheSt>1?` (→ ${unruheSt-1}×)`:' (danach entfernt)'}`:`+${mlpReg} mLP (1 × ${mlpReg} mLP-Reg., bis max. ${mlpCap.effMax}${mlpCap.reserved?` von ${mlpCap.fullMax}`:''})${fmtHdrRes('mlp',mlpCap)}`}\n• Stellt zudem AP (${apCap.effMax}${apCap.reserved?` von ${apCap.fullMax}`:''}), mAP (${mapCap.effMax}${mapCap.reserved?` von ${mapCap.fullMax}`:''}) sowie ausgebrannte Ressourcen wieder her.${fmtHdrRes('ap',apCap)}${fmtHdrRes('map',mapCap)}`;
  const liveDiceCnt=getCampaignFilteredDiceFeed().length;
  const iniCampId=getActiveInitiativeCampaignId();
  const iniSt=getCampaignInitiative(iniCampId);
  const iniIsGm=canManageCampaign(iniCampId);
  const canSeeNotifs=Boolean(CLOUD.currentUser||CLOUD.isAdmin);
  const notifCnt=canSeeNotifs?getUserNotifications().unreadCount:0;
  const canToggleLayout=!CLOUD.viewingRemote&&S.activeTab!=='chronicle';
  const items=[
    {type:'label',label:'Rast & Werkzeuge'},
    {iconHtml:true,icon:icon('flame','w-4 h-4'),label:'Pause',sub:`AP (${apCap.effMax}) & mAP (${mapCap.effMax})`,action:'open-rest-assist',dataset:{kind:'pause'},tip:simpleRestTip},
    {iconHtml:true,icon:icon('moon','w-4 h-4'),label:'Erholsame Rast',sub:unruheOn?`+${lpReg} LP, Unruhe ${unruheSt}× (−2 mLP, −1 Stapel), AP/mAP`:`+${lpReg} LP, +${mlpReg} mLP, AP/mAP`,action:'open-rest-assist',dataset:{kind:'rest'},tip:fullRestTip},
    ...(canToggleLayout?[{iconHtml:true,icon:icon(UI.layoutEditMode?'check':'layoutGrid','w-4 h-4'),label:UI.layoutEditMode?'Layout-Modus beenden':'Layout bearbeiten',sub:UI.layoutEditMode?'Zurück zum ruhigen Spiel-Modus':'Widgets ziehen, skalieren & ein-/ausblenden',action:'toggle-layout-edit',active:Boolean(UI.layoutEditMode),tip:'Umschalten zwischen Spielen und 24-Spalten-Layout-Bearbeitung'}]:[]),
    ...(isCompact?[{iconHtml:true,icon:icon('liveDice','w-4 h-4'),label:'Live-Würfel',sub:'Echtzeit-Würfelkanal im Studio-Dock',action:'toggle-livedice',active:Boolean(LD.open),badge:String(liveDiceCnt),tip:'Live-Würfel öffnen/schließen'}]:[]),
    {iconHtml:true,icon:icon('initiative','w-4 h-4'),label:'Initiative-Reihenfolge',sub:iniSt.active?`Aktiv • Runde ${iniSt.round}`:(iniIsGm?'Kampftracker & Runden-Aktionen öffnen':'Kampftracker & Runden-Aktionen ansehen'),action:'toggle-ini',active:Boolean(INI.open),badge:iniSt.active?`R${iniSt.round}`:(INI.open?'Offen':''),tip:'Initiative-Reihenfolge & Runden-Aktionsbudget öffnen/schließen'},
    {iconHtml:true,icon:icon('notes','w-4 h-4'),label:'Kampagnennotizen',sub:'Geteilte & private Notizen',action:'toggle-cnotes',active:Boolean(CN.open),badge:CN.open?'Offen':'',tip:'Kampagnennotizen öffnen/schließen (im Studio-Dock oder abgedockt)'},
    ...(!CLOUD.viewingRemote?[{
      iconHtml:true,
      icon:icon('layers','w-4 h-4'),
      label:'Formen & Extrabilder',
      sub:S.forms?.enabled?`Aktiv: ${getActiveForm(S)?.name||'Grundform'} (${(S.forms.items||[]).length} Formen)`:'Verwandlungen, Tierformen, Extrabilder & eigene Farblayouts',
      action:'open-forms-modal',
      active:Boolean(S.forms?.enabled),
      badge:S.forms?.enabled?`${(S.forms.items||[]).length}`:'Aus',
      tip:'Alternative Charakter-Formen (Attribute, Größe, Schwellen, Bewegung, Trefferzonen, Bild & Farblayout) aktivieren und verwalten'
    }]:[]),
    {type:'sep'},
    {type:'label',label:'Navigation'},
    {iconHtml:true,icon:icon('campaigns','w-4 h-4'),label:'Zur Lobby',sub:'Kampagnenzentrale & Charakterauswahl',action:'open-lobby',href:'?lobby=1',badge:(CLOUD.syncing||CLOUD_SYNC.inFlight)?'…':(CLOUD_SYNC.status==='error'?'!':''),tip:'Zurück zur zentralen Lobby (?lobby=1)'},
    {iconHtml:true,icon:icon('home','w-4 h-4'),label:'Startseite',sub:'Eigene Charaktere und Spielzeit',action:'open-home',href:'?home=1',tip:'Eigene Startseite mit privaten Charakteren'},
    {iconHtml:true,icon:icon('barChart','w-4 h-4'),label:'Statistiken',sub:'Spielzeit und Bogen-Stats',action:'open-account-stats',tip:'Spielzeit und optionale Charakter-Statistiken'},
    {iconHtml:true,icon:icon('map','w-4 h-4'),label:'Kampagnenkarte',sub:'Tokens, Paint und Maß',href:mapPageHref(),tip:'Öffnet die Kampagnenkarte als eigene Seite. Mittelklick öffnet einen neuen Tab.'}
  ];
  if(CLOUD.currentUser){
    items.push({iconHtml:true,icon:icon('user','w-4 h-4'),label:'Eigenes Profil',sub:CLOUD.currentUser,action:'open-user-profile',dataset:{user:CLOUD.currentUser},tip:'Eigenes Profil öffnen (Name, Passwort, User-ID, Profilbild)'});
  }
  items.push(
    {type:'sep'},
    {type:'label',label:'Hilfe & System'},
    ...(isCompact&&canSeeNotifs?[{iconHtml:true,icon:icon('bell','w-4 h-4'),label:'Benachrichtigungen',sub:'Patchnotes & Feedback-Antworten',action:'open-notifs',active:notifCnt>0,badge:notifCnt>0?`${notifCnt} neu`:'',tip:'Benachrichtigungen (Patchnotes & Feedback) öffnen'}]:[]),
    {iconHtml:true,icon:icon('book','w-4 h-4'),label:'Regelwerk (Wiki)',sub:'Regelwerk, Suche, Verlinkungen & Glossar',action:'open-info',tip:'Regelwerk (Wiki) & Glossar öffnen (Schnell-Modal / Vollbild)'},
    {iconHtml:true,icon:icon('feedback','w-4 h-4'),label:'Feedback',sub:'Nachricht an Admin & eigenes Log',action:'open-feedback',tip:'Feedback an den Admin senden, Antworten lesen & eigenes Feedback-Log ansehen'},
    {iconHtml:true,icon:icon('settings','w-4 h-4'),label:'Optionen & Design',sub:'Export/Import, Themen & Hintergrund',action:'open-settings',tip:'Optionen & Design (JSON Export/Import, Themen, Hintergrund)'},
    {iconHtml:true,icon:icon('mapEdit','w-4 h-4'),label:'Karten-Editor',sub:'Eigene Seite unter den Optionen',href:'?editor=1',tip:'Öffnet den Karten-Editor als eigene Seite. Nicht die Kampagnenkarte.'}
  );
  if(!CLOUD.viewingRemote){
    const syncInfo=getCloudSyncBadgeInfo();
    const syncNowSub=(CLOUD.syncing||CLOUD_SYNC.inFlight)
      ?'Synchronisiert gerade…'
      :syncInfo.state==='offline'
        ?'Offline – lokal gesichert, tippen zum erneuten Senden'
        :syncInfo.state==='error'
          ?'Sync-Fehler – tippen zum erneuten Senden'
          :(CLOUD.lastSyncTs?`Zuletzt gespeichert: ${CLOUD.lastSyncTs}`:'Noch nicht synchronisiert');
    items.push({
      iconHtml:true,
      icon:icon(syncInfo.state==='offline'?'cloudOff':'cloud','w-4 h-4'),
      label:'Jetzt synchronisieren',
      sub:syncNowSub,
      action:'cloud-push-now',
      disabled:Boolean(CLOUD.syncing||CLOUD_SYNC.inFlight),
      badge:(syncInfo.state==='error'||syncInfo.state==='offline'||CLOUD_SYNC.dirty)?'!':(isCompact&&syncInfo.state==='saved'?'✓':''),
      tip:'Charakterbogen jetzt sofort manuell mit dem Server abgleichen'+(CLOUD.lastSyncTs?`\nZuletzt gespeichert: ${CLOUD.lastSyncTs}`:'')
    });
  }
  openCtxMenu({
    key:'hdr-sheet-menu',
    title:'Charakterbogen-Menü',
    anchorEl,
    align:'right',
    minWidth:255,
    items,
    onClose:syncHdrCtxBtnState
  });
  syncHdrCtxBtnState();
}

export function openLobbyCtxMenu(anchorEl){
  const isCompact=window.innerWidth<768;
  const isUnderXl=window.innerWidth<1280;
  const liveDiceCnt=getCampaignFilteredDiceFeed().length;
  const iniCampId=getActiveInitiativeCampaignId();
  const iniSt=getCampaignInitiative(iniCampId);
  const iniIsGm=canManageCampaign(iniCampId);
  const canSeeNotifs=Boolean(CLOUD.currentUser||CLOUD.isAdmin);
  const notifCnt=canSeeNotifs?getUserNotifications().unreadCount:0;
  const campQ=CLOUD.activeCampaignId?`&camp=${encodeURIComponent(CLOUD.activeCampaignId)}`:'';
  const items=[
    ...(CLOUD.currentUser?[
      {type:'label',label:'Profil & Account'},
      {iconHtml:true,icon:icon('user','w-4 h-4'),label:'Eigenes Profil',sub:CLOUD.currentUser,action:'open-user-profile',href:`?lobby=1&modal=profile&user=${encodeURIComponent(CLOUD.currentUser)}`,dataset:{user:CLOUD.currentUser},tip:'Eigenes Profil öffnen (Name, Passwort, User-ID, Profilbild)'},
      {type:'sep'}
    ]:[]),
    {type:'label',label:'Navigation & Werkzeuge'},
    {iconHtml:true,icon:icon('home','w-4 h-4'),label:'Startseite',sub:'Eigene Charaktere und Spielzeit',action:'open-home',href:'?home=1',active:Boolean(UI.inHome&&!UI.sheetLoaded),tip:'Eigene Startseite. Login über einen Lobby-Link bleibt in der Lobby.'},
    {iconHtml:true,icon:icon('campaigns','w-4 h-4'),label:'Lobby',sub:'Kampagnenzentrale & Charakterauswahl',action:'open-lobby',href:`?lobby=1${campQ}`,active:Boolean(UI.inLobby&&!UI.sheetLoaded),tip:'Zur Kampagnen-Lobby wechseln'},
    {iconHtml:true,icon:icon('barChart','w-4 h-4'),label:'Statistiken',sub:'Spielzeit und Bogen-Stats',action:'open-account-stats',href:'?home=1&modal=stats',tip:'Spielzeit und optionale Charakter-Statistiken'},
    {iconHtml:true,icon:icon('wrench','w-4 h-4'),label:'Lokalen Bogen öffnen',sub:'Lokal gespeicherten Bogen direkt öffnen / testen',action:'open-local-sheet',href:'?sheet=1',tip:'Öffnet den lokal gespeicherten Charakterbogen (oder einen Test-Bogen) direkt ohne Cloud-Zwang (Mittelklick = neuer Tab)'},
    ...(isUnderXl?[{iconHtml:true,icon:icon('liveDice','w-4 h-4'),label:'Live-Würfel',sub:'Echtzeit-Würfelkanal im Studio-Dock',action:'toggle-livedice',href:`?lobby=1${campQ}&win=livedice`,active:Boolean(LD.open),badge:String(liveDiceCnt),tip:'Live-Würfel öffnen/schließen (Mittelklick = neuer Tab)'}]:[]),
    {iconHtml:true,icon:icon('map','w-4 h-4'),label:'Kampagnenkarte',sub:'Tokens, Paint und Maß',href:mapPageHref(),tip:'Öffnet die Kampagnenkarte als eigene Seite. Mittelklick öffnet einen neuen Tab.'},
    {iconHtml:true,icon:icon('initiative','w-4 h-4'),label:'Initiative-Reihenfolge',sub:iniSt.active?`Aktiv • Runde ${iniSt.round}`:(iniIsGm?'Kampftracker & Runden-Aktionen öffnen':'Kampftracker & Runden-Aktionen ansehen'),action:'toggle-ini',href:`?lobby=1${campQ}&win=ini`,active:Boolean(INI.open),badge:iniSt.active?`R${iniSt.round}`:(INI.open?'Offen':''),tip:'Initiative-Tracker öffnen/schließen (Mittelklick = neuer Tab)'},
    {type:'sep'},
    {type:'label',label:'Hilfe & System'},
    ...(isCompact&&canSeeNotifs?[{iconHtml:true,icon:icon('bell','w-4 h-4'),label:'Benachrichtigungen',sub:'Patchnotes & Feedback-Antworten',action:'open-notifs',href:`?lobby=1${campQ}&modal=notifs`,active:notifCnt>0,badge:notifCnt>0?`${notifCnt} neu`:'',tip:'Benachrichtigungen (Patchnotes & Feedback) öffnen (Mittelklick = neuer Tab)'}]:[]),
    {iconHtml:true,icon:icon('book','w-4 h-4'),label:'Regelwerk (Wiki)',sub:'Regelwerk, Suche, Verlinkungen & Glossar',action:'open-info',href:`?lobby=1${campQ}&modal=info`,tip:'Regelwerk (Wiki) & Glossar öffnen (Schnell-Modal / Vollbild)'},
    {iconHtml:true,icon:icon('feedback','w-4 h-4'),label:'Feedback',sub:'An Admin senden & Antworten lesen',action:'open-feedback',href:`?lobby=1${campQ}&modal=feedback`,tip:'Feedback an den Admin senden, Antworten lesen & eigenes Feedback-Log ansehen (Mittelklick = neuer Tab)'},
    {iconHtml:true,icon:icon('settings','w-4 h-4'),label:'Optionen',sub:'Design, Farbschema & Hintergrund',action:'open-settings',href:`?lobby=1${campQ}&modal=settings`,tip:'Optionen & Design öffnen (Mittelklick = neuer Tab)'},
    {iconHtml:true,icon:icon('mapEdit','w-4 h-4'),label:'Karten-Editor',sub:'Eigene Seite, nicht die Kampagnenkarte',href:'?editor=1',tip:'Öffnet den Karten-Editor als eigene Seite. Dort Karten bauen, exportieren und importieren.'},
    ...(CLOUD.isAdmin?[{iconHtml:true,icon:icon('admin','w-4 h-4'),label:'Admin',sub:'Admin-Fenster & Verwaltung öffnen',action:'open-admin-panel',href:`?lobby=1${campQ}&modal=admin`,active:Boolean(CLOUD.isAdmin||UI.modal==='adminPanel'),badge:'Aktiv',tip:'Eigenständiges Admin-Fenster öffnen (Mittelklick = neuer Tab)'}]:[])
  ];
  openCtxMenu({
    key:'hdr-lobby-menu',
    title:'Lobby-Menü',
    anchorEl,
    align:'right',
    minWidth:255,
    items,
    onClose:syncHdrCtxBtnState
  });
  syncHdrCtxBtnState();
}

export function renderHeader(){
  if(UI.mapOpen) return;
  const isDarkNow=document.documentElement.classList.contains('dark');
  const mobTabbar=$('mobileTabbarMount');
  if(!CLOUD.currentUser){
    if(mobTabbar){mobTabbar.hidden=true;mobTabbar.innerHTML='';}
    document.body.classList.remove('has-mob-tabbar');
    $('hdrMount').innerHTML=`<div class="h-[2px] w-full accent-bar"></div><header class="hdr-glass"><div class="st-topbar w-full max-w-[1600px] mx-auto min-w-0">
      <div class="flex items-center gap-2 min-w-0 flex-1">
        <span class="w-7 h-7 rounded-lg border border-[var(--accB)] bg-[var(--accS)] text-[var(--accT)] inline-flex items-center justify-center shrink-0">${icon('logo','w-4 h-4')}</span>
        <span class="text-sm sm:text-[15px] font-bold tracking-tight truncate">Scherbensturm</span>
        ${renderBetaBadgeHtml()}
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" data-action="toggle-dark" class="st-topbar-btn is-icon" aria-label="${isDarkNow?'Zu Light Mode wechseln':'Zu Dark Mode wechseln'}" data-tip="${isDarkNow?'Light Mode aktivieren':'Dark Mode aktivieren'}">${icon(isDarkNow?'sun':'moon','w-4 h-4')}</button>
      </div>
    </div></header>`;
    renderSidebar();
    hooks.renderStudioDock?.();
    syncSheetPresenceLifecycle();
    return;
  }
  const liveDiceCnt=getCampaignFilteredDiceFeed().length;
  const iniCampId=getActiveInitiativeCampaignId();
  const iniSt=getCampaignInitiative(iniCampId);
  const showIniBtn=Boolean(!UI.inLobby&&!UI.inHome||iniSt.active||canManageCampaign(iniCampId)||CLOUD.activeCampaignId);
  const notifCnt=(CLOUD.currentUser||CLOUD.isAdmin)?getUserNotifications().unreadCount:0;
  const syncState=!CLOUD.viewingRemote&&!UI.inLobby?getCloudSyncBadgeInfo().state:'saved';
  const hasSyncAlert=syncState==='error'||syncState==='offline';
  const campQ=CLOUD.activeCampaignId?`&amp;camp=${encodeURIComponent(CLOUD.activeCampaignId)}`:'';
  const iniHdrBtn=(isLobby=false,extraCls='')=>showIniBtn?(isLobby
    ?`<a href="?lobby=1${campQ}&amp;win=ini" data-action="toggle-ini" aria-label="Initiative-Reihenfolge öffnen oder schließen" data-tip="${iniSt.active?`Initiative-Reihenfolge aktiv (Runde ${iniSt.round}) – Mittelklick / Rechtsklick = neuer Tab`:'Initiative-Reihenfolge öffnen – Mittelklick / Rechtsklick = neuer Tab'}" class="${extraCls} st-topbar-btn ${INI.open?'is-active':iniSt.active?'is-warn':''} tabular">${icon('initiative','w-4 h-4')}${iniSt.active?`<span class="st-count-pill">R${iniSt.round}</span>`:'<span class="hidden 2xl:inline">Initiative</span>'}</a>`
    :`<button type="button" data-action="toggle-ini" aria-label="Initiative-Reihenfolge öffnen oder schließen" data-tip="${iniSt.active?`Initiative-Reihenfolge aktiv (Runde ${iniSt.round}) – klicken zum Öffnen/Schließen`:'Initiative-Reihenfolge &amp; Runden-Aktionsbudget öffnen'}" class="${extraCls} st-topbar-btn ${INI.open?'is-active':iniSt.active?'is-warn':''} ${iniSt.active?'':'is-icon'} shrink-0 tabular">${icon('initiative','w-4 h-4')}${iniSt.active?`<span class="st-count-pill">R${iniSt.round}</span>`:''}</button>`):'';
  if((UI.inLobby||UI.inHome)&&!UI.sheetLoaded){
    if(mobTabbar){mobTabbar.hidden=true;mobTabbar.innerHTML='';}
    document.body.classList.remove('has-mob-tabbar');
    const lobbyMenuOpen=Boolean(CTX_MENU.open&&CTX_MENU.key==='hdr-lobby-menu');
    const lobbyDotCls=notifCnt>0
      ?'bg-rose-500 ring-2 ring-slate-950/80'
      :(CLOUD.isAdmin||iniSt.active?'bg-amber-400':'hidden');
    const lobbyDotResp=CLOUD.isAdmin?'':'md:hidden ';
    const activeCampObj=UI.inLobby?getCampaigns().find(c=>c&&c.id===(CLOUD.activeCampaignId||'default')):null;
    const activeCampLabel=activeCampObj?(activeCampObj.id==='default'?(activeCampObj.name||'Allgemein'):(activeCampObj.name||'Kampagne')):'';
    const crumbHtml=UI.inHome
      ?`<h1 class="text-sm sm:text-[15px] font-bold tracking-tight truncate">Startseite</h1>`
      :`<div class="flex items-center gap-1.5 min-w-0">
          <h1 class="text-sm sm:text-[15px] font-bold tracking-tight shrink-0">Lobby</h1>
          ${activeCampLabel?`<span class="t-mut text-xs shrink-0" aria-hidden="true">/</span><span class="text-xs sm:text-sm font-medium t-mut truncate">${esc(activeCampLabel)}</span>`:''}
        </div>`;
    $('hdrMount').innerHTML=`<div class="h-[2px] w-full accent-bar"></div><header class="hdr-glass"><div class="st-topbar w-full max-w-[1600px] mx-auto min-w-0">
      <div class="flex items-center gap-2.5 min-w-0 flex-1">
        <button type="button" data-action="toggle-mobile-nav" class="st-topbar-btn is-icon lg:hidden" aria-label="Navigation öffnen">${icon('menu','w-4 h-4')}</button>
        ${crumbHtml}
        ${renderBetaBadgeHtml({compact:true})}
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        ${iniHdrBtn(true,'hidden md:inline-flex')}
        <a href="?lobby=1${campQ}&amp;win=livedice" data-action="toggle-livedice" aria-label="Live-Würfel öffnen oder schließen" data-tip="Live-Würfel öffnen/schließen (Mittelklick / Rechtsklick = neuer Tab)" class="hidden xl:inline-flex st-topbar-btn ${LD.open?'is-active':''}">${icon('liveDice','w-4 h-4')}<span class="hidden 2xl:inline">Live-Würfel</span><span data-live-dice-cnt="1" class="st-count-pill">${liveDiceCnt}</span></a>
        <span class="hidden md:inline-flex">${renderNotifBellBtnHtml(true)}</span>
        <a href="?lobby=1${campQ}&amp;win=dice" data-action="toggle-dice" aria-label="Würfelassistent öffnen oder schließen" data-tip="Würfelassistent öffnen/schließen (Mittelklick / Rechtsklick = neuer Tab)" class="st-topbar-btn ${D.open?'is-active':''} 2xl:px-3 px-0 w-[34px] 2xl:w-auto">${icon('dice','w-4 h-4')}<span class="hidden 2xl:inline">Würfeln</span></a>
        <button type="button" data-action="toggle-dark" class="st-topbar-btn is-icon lg:hidden" aria-label="${isDarkNow?'Zu Light Mode wechseln':'Zu Dark Mode wechseln'}" data-tip="${isDarkNow?'Light Mode aktivieren':'Dark Mode aktivieren'}">${icon(isDarkNow?'sun':'moon','w-4 h-4')}</button>
        <button type="button" data-action="open-lobby-ctx-menu" aria-label="Weitere Aktionen öffnen" aria-haspopup="menu" aria-expanded="${lobbyMenuOpen?'true':'false'}" data-tip="Profil, Werkzeuge &amp; Optionen" class="st-topbar-btn is-icon relative ${lobbyMenuOpen?'is-active':''}">${icon('moreVertical','w-4 h-4')}<span data-hdr-menu-dot="lobby" data-ini-act="${iniSt.active?'1':'0'}" data-is-admin="${CLOUD.isAdmin?'1':'0'}" aria-hidden="true" class="${lobbyDotResp}absolute top-1 right-1 w-2 h-2 rounded-full ${lobbyDotCls}"></span></button>
      </div>
    </div></header>`;
    if(lobbyMenuOpen){const nb=document.querySelector('[data-action="open-lobby-ctx-menu"]');if(nb)CTX_MENU.anchorEl=nb;}
    renderSidebar();
    hooks.renderStudioDock?.();
    try{syncSheetPresenceLifecycle();}catch(err){console.error('[renderHeader] Presence/Room-Sync fehlgeschlagen:',err);}
    return;
  }
  const P=calcProg(), hasAv=Boolean(S.profile.avatar), pwTot=S.powers.length+S.augments.length, sheetIsEnemy=isEnemySheet(S), charDispName=String(S.profile.name||'').trim()||(sheetIsEnemy?'Unbenannter NPC':'Unbenannter Held');
  const metaSub=[String(S.profile.ancestry||'').trim(),String(S.profile.concept||'').trim()].filter(Boolean).join(' · ');
  const sheetMenuOpen=Boolean(CTX_MENU.open&&CTX_MENU.key==='hdr-sheet-menu');
  const showLayoutBtn=!CLOUD.viewingRemote&&S.activeTab!=='chronicle';
  const layoutOn=Boolean(UI.layoutEditMode&&showLayoutBtn);
  const sheetDotCls=(notifCnt>0||hasSyncAlert)
    ?'bg-rose-500 ring-2 ring-slate-950/80'
    :(iniSt.active?'bg-amber-400':'hidden');
  const sheetOwnerName=getCharOwner(S.charId)||String(S.owner||'').trim();
  const isOwnSheet=Boolean(sheetOwnerName&&CLOUD.currentUser&&sheetOwnerName.toLowerCase()===CLOUD.currentUser.toLowerCase());
  const canEditCurrentSheet=canManageChar(S.charId);
  const canAdoptCurrentSheet=!sheetIsEnemy||canManageEnemySheet(S.charId);
  const isForeignPrivileged=!CLOUD.viewingRemote&&!sheetIsEnemy&&Boolean(sheetOwnerName)&&!isOwnSheet&&canEditCurrentSheet;
  const openArchState=CLOUD.isAdmin&&CLOUD.openSheetArchiveState?CLOUD.openSheetArchiveState:null;
  const isArchivedSheet=Boolean(openArchState?.kind==='archived');
  const isTrashedSheet=Boolean(openArchState?.kind==='trashed');
  const canAdminQuickLobby=Boolean(CLOUD.isAdmin&&!sheetIsEnemy&&!isArchivedSheet&&!isTrashedSheet&&!isOwnSheet&&S.charId);
  const sheetLobbyVis=canAdminQuickLobby?isCharLobbyVisible(S.charId):true;
  const adminQuickLobbyHtml=canAdminQuickLobby
    ?`<span class="st-chip ${sheetLobbyVis?'is-ok':'is-info'} !py-0 !px-1.5 text-[10px]">${sheetLobbyVis?'In Lobby':'Privat · Startseite'}</span><button type="button" data-action="admin-toggle-char-lobby" data-id="${esc(S.charId)}" data-tip="${sheetLobbyVis?'Charakter zurück zur Startseite des Besitzers schicken (Lobby aus)':'Charakter wieder in der Lobby freigeben (Lobby an)'}" class="btn py-0.5 px-2 text-[11px] font-semibold">${icon(sheetLobbyVis?'home':'eye','w-3 h-3')}<span>${sheetLobbyVis?'Lobby aus':'Lobby an'}</span></button>`
    :'';
  const archiveBanner=isArchivedSheet?`<div class="px-2.5 sm:px-5 lg:px-8 py-1.5 text-xs border-b border-amber-400/50 bg-amber-500/15"><div class="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2"><div class="flex flex-wrap items-center gap-1.5 min-w-0 font-bold st-txt-warn">${icon('archive','w-3.5 h-3.5 shrink-0')}<span>Archivierter Charakterbogen (nur für Admin sichtbar)</span>${openArchState.at?`<span class="text-[11px] font-normal t-mut">· ${esc(openArchState.at)}</span>`:''}${sheetOwnerName?`<span class="st-chip !py-0 !px-1.5 text-[10px]">von ${esc(sheetOwnerName)}</span>`:''}</div><div class="flex flex-wrap items-center gap-1.5 shrink-0"><button type="button" data-action="admin-unarchive-char" data-id="${esc(S.charId)}" class="btn btn-ok py-1 px-2 text-[11px] font-bold">${icon('rotateCcw','w-3 h-3')}<span>Wiederherstellen</span></button>${!sheetIsEnemy?`<button type="button" data-action="admin-unarchive-char-home" data-id="${esc(S.charId)}" class="btn py-1 px-2 text-[11px] font-semibold">${icon('home','w-3 h-3')}<span>→ Startseite</span></button>`:''}<button type="button" data-action="open-admin-panel" class="btn py-1 px-2 text-[11px] font-semibold">${icon('admin','w-3 h-3')}<span>Admin-Fenster</span></button></div></div></div>`:'';
  const trashBanner=isTrashedSheet?`<div class="px-2.5 sm:px-5 lg:px-8 py-1.5 text-xs border-b border-rose-400/45 bg-rose-500/10"><div class="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2"><div class="flex flex-wrap items-center gap-1.5 min-w-0 font-bold st-txt-danger">${icon('trash','w-3.5 h-3.5 shrink-0')}<span>Papierkorb-Vorschau (schreibgeschützt · nur für Admin)</span>${openArchState.at?`<span class="text-[11px] font-normal t-mut">· ${esc(openArchState.at)}</span>`:''}${openArchState.by?`<span class="text-[11px] font-normal t-mut">(von ${esc(openArchState.by)})</span>`:''}</div><div class="flex flex-wrap items-center gap-1.5 shrink-0"><button type="button" data-action="admin-restore-trash" data-id="${esc(S.charId)}" class="btn btn-ok py-1 px-2 text-[11px] font-bold">${icon('rotateCcw','w-3 h-3')}<span>Wiederherstellen</span></button><button type="button" data-action="admin-archive-char" data-id="${esc(S.charId)}" class="btn py-1 px-2 text-[11px] font-semibold border-amber-400/50 bg-amber-500/15 st-txt-warn">${icon('archive','w-3 h-3')}<span>Ins Archiv</span></button><button type="button" data-action="open-admin-panel" class="btn py-1 px-2 text-[11px] font-semibold">${icon('admin','w-3 h-3')}<span>Admin-Fenster</span></button></div></div></div>`:'';
  const viewBanner=CLOUD.viewingRemote?`<div class="st-view-banner px-2.5 sm:px-5 lg:px-8 py-1.5 text-xs"><div class="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-1.5 sm:gap-2"><div class="font-bold flex flex-wrap items-center gap-1.5 min-w-0 flex-1" data-tip="Fremder Charakterbogen im reinen Ansichtsmodus – alle Änderungen sind gesperrt (nur Besitzer, Kampagnen-SL oder Admin können bearbeiten)."><span class="shrink-0">${icon('lock','w-3.5 h-3.5')}</span><span class="truncate">Nur Ansicht: <strong>${esc(S.profile.name||'Unbenannt')}</strong> (St. ${P.lvl}) · Schreibgeschützt</span>${sheetOwnerName?`<span class="hidden md:inline-flex st-chip !py-0 !px-1.5 text-[10px]">von ${esc(sheetOwnerName)}</span>`:''}${adminQuickLobbyHtml}</div><div class="flex items-center gap-1 sm:gap-1.5 shrink-0">${canEditCurrentSheet&&!isTrashedSheet?`<button type="button" data-action="cloud-edit-char" data-id="${esc(S.charId)}" data-tip="${CLOUD.isAdmin&&!isOwnSheet?'Fremden Bogen mit Admin-Rechten bearbeiten':(!isOwnSheet?'Fremden Bogen als Spielleitung bearbeiten':'Eigenen Charakterbogen zum Bearbeiten öffnen')}" class="btn btn-pri py-1 px-2 text-xs">${icon('edit','w-3.5 h-3.5')}<span>Bearbeiten</span>${!isOwnSheet?`<span class="${CLOUD.isAdmin?'st-badge-admin':'st-badge-gm'} !py-0 !px-1.5 !text-[9px]">${CLOUD.isAdmin?'Admin':'SL'}</span>`:''}</button>`:''}<button type="button" data-action="cloud-reload-view" aria-label="Ansicht aktualisieren" data-tip="Ansicht vom Server aktualisieren" class="btn py-1 px-2 text-xs">${icon('refresh','w-3.5 h-3.5')}<span class="hidden sm:inline"> Aktualisieren</span></button>${canAdoptCurrentSheet?`<button type="button" data-action="cloud-adopt-copy" data-tip="Übernimmt diesen Charakter als neuen eigenen Bogen in deinen lokalen Speicher" class="btn btn-ok py-1 px-2 text-xs">${icon('copy','w-3.5 h-3.5')}<span class="hidden min-[380px]:inline"> Kopie</span><span class="hidden sm:inline"> übernehmen</span></button>`:''}<a href="?lobby=1" data-action="cloud-exit-view" data-tip="Zurück zur Lobby" class="btn btn-pri py-1 px-2 sm:px-3 text-xs">${icon('chevronLeft','w-3.5 h-3.5')}<span class="hidden min-[360px]:inline"> Lobby</span></a></div></div></div>`:'';
  const privEditBanner=isForeignPrivileged?`<div class="st-priv-banner${CLOUD.isAdmin?'':' is-gm'} px-2.5 sm:px-5 lg:px-8 py-1 text-xs"><div class="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2"><div class="flex flex-wrap items-center gap-1.5 min-w-0" data-tip="Du bearbeitest diesen fremden Charakterbogen mit ${CLOUD.isAdmin?'Admin':'Spielleiter'}-Rechten."><span class="${CLOUD.isAdmin?'st-badge-admin':'st-badge-gm'}">${icon(CLOUD.isAdmin?'crown':'shield','w-3 h-3')}<span>${CLOUD.isAdmin?'Admin-Bearbeitung':'Spielleiter-Bearbeitung'}</span></span><span class="truncate">Bogen von <strong>${esc(sheetOwnerName)}</strong></span>${adminQuickLobbyHtml}</div><button type="button" data-action="cloud-view-char" data-id="${esc(S.charId)}" data-tip="In den schreibgeschützten Ansichtsmodus wechseln" class="btn btn-ghost !py-0.5 !px-2 text-[11px]">${icon('eye','w-3 h-3')}<span>Zur Ansicht</span></button></div></div>`:'';
  const enemyBanner=sheetIsEnemy?(()=>{
    const em=getEnemyMeta(S.charId);
    const allCamps=getCampaigns();
    const campMap=new Map(allCamps.map(c=>[c.id,c.name||'Kampagne']));
    const assigned=em.campaignIds.map(id=>({id,name:campMap.get(id)||id,vis:isEnemyDiceVisibleInCampaign(S.charId,id)}));
    const canToggle=!CLOUD.viewingRemote&&canToggleEnemyStatus();
    const canManage=!CLOUD.viewingRemote&&canManageEnemySheet(S.charId);
    const quickCampId=canToggle&&em.isEnemy&&!em.archived
      ?((CLOUD.activeCampaignId&&em.campaignIds.includes(CLOUD.activeCampaignId)&&canManageCampaign(CLOUD.activeCampaignId))
        ?CLOUD.activeCampaignId
        :(em.campaignIds.find(id=>canManageCampaign(id))||''))
      :'';
    const quickVis=quickCampId?isEnemyDiceVisibleInCampaign(S.charId,quickCampId):false;
    const quickCampName=quickCampId?(campMap.get(quickCampId)||'Kampagne'):'';
    const hasMobileEnemyActs=Boolean(canToggle||canManage||quickCampId);
    const enemyMenuOpen=Boolean(CTX_MENU.open&&CTX_MENU.key==='hdr-enemy-banner-menu');
    const stMeta=getNpcStanceMeta(em);
    const barStyle=em.isEnemy
      ?'border-bottom:1px solid var(--npc-b);background:var(--npc-s)'
      :'border-bottom:1px solid var(--st-npc-b);background:var(--st-npc-s)';
    return `<div class="${stMeta.cls} px-2.5 sm:px-5 lg:px-8 py-1.5 text-xs" style="${barStyle}"><div class="max-w-[1600px] mx-auto flex items-center justify-between gap-2 min-w-0">
      <div class="flex items-center flex-wrap gap-1.5 min-w-0 flex-1">
        <span class="st-badge-npc shrink-0">${em.isEnemy?'<span class="st-stance-dot"></span>':icon('notes','w-3 h-3')}<span>${em.isEnemy?`${esc(stMeta.shortLabel)}`:'Vorlage'}<span class="hidden sm:inline">${em.isEnemy?'-Bogen':''}</span></span></span>
        <span class="st-badge-gm shrink-0" data-tip="NSC-Bogen – nur für Spielleitung &amp; Admin einsehbar">${icon('shield','w-3 h-3')}<span>Nur SL</span></span>
        ${canManage
          ?`<button type="button" data-action="edit-enemy-category" data-id="${esc(S.charId)}" data-tip="Haltung &amp; Kategorie ändern" class="st-chip max-w-[160px] cursor-pointer hover:brightness-110">${icon('tag','w-3 h-3')}<span class="truncate">${em.category?esc(em.category):'Kategorie'}</span></button>`
          :(em.category?`<span class="st-chip max-w-[140px]">${icon('tag','w-3 h-3')}<span class="truncate">${esc(em.category)}</span></span>`:'')}
        ${em.archived?`<span class="st-chip shrink-0">${icon('archive','w-3 h-3')}<span class="hidden sm:inline">Archiv</span></span>`:''}
        ${assigned.length?`<span class="hidden md:inline-flex flex-wrap items-center gap-1 min-w-0">${assigned.map(c=>`<span class="st-chip ${c.vis?'is-ok':''} max-w-[160px]">${icon(c.vis?'eye':'folder','w-3 h-3')}<span class="truncate">${esc(c.name)}</span></span>`).join('')}</span>`:`<span class="text-[11px] t-mut hidden md:inline">Noch keiner Kampagne zugeordnet</span>`}
      </div>
      ${hasMobileEnemyActs?`<button type="button" data-action="open-enemy-banner-menu" aria-haspopup="menu" aria-expanded="${enemyMenuOpen?'true':'false'}" class="md:hidden btn py-1 px-2 text-[11px] font-semibold shrink-0 ${enemyMenuOpen?'btn-pri':''}">${icon('settings','w-3.5 h-3.5')}<span>Optionen</span></button>`:''}
      <div class="hidden md:flex flex-wrap items-center gap-1.5 shrink-0 max-w-full">
        ${canToggle?`<button type="button" role="switch" aria-checked="${em.isEnemy?'true':'false'}" data-action="toggle-enemy-active" data-id="${esc(S.charId)}" data-tip="Vorlage als NSC aktivieren oder deaktivieren" class="st-switch-btn${em.isEnemy?' is-on-npc':''}">${icon(em.isEnemy?'npc':'notes','w-3.5 h-3.5')}<span>${em.isEnemy?'NSC: AN':'Vorlage'}</span></button>
        <button type="button" data-action="open-enemy-camp-picker" data-id="${esc(S.charId)}" aria-haspopup="menu" data-tip="Kampagnen auswählen" class="btn py-1 px-2 text-[11px] tabular">${icon('campaigns','w-3.5 h-3.5')}<span>Kampagnen (${assigned.length})</span></button>`:''}
        ${quickCampId?`<button type="button" role="switch" aria-checked="${quickVis?'true':'false'}" data-action="toggle-enemy-dice-vis" data-id="${esc(S.charId)}" data-camp="${esc(quickCampId)}" data-tip="Sichtbarkeit im Würfelassistenten für „${esc(quickCampName)}“ umschalten" class="st-switch-btn${quickVis?' is-on':''}">${icon(quickVis?'eye':'eyeOff','w-3.5 h-3.5')}<span>${quickVis?'Würfel: AN':'Würfel: AUS'}</span></button>`:''}
        ${canManage?`<button type="button" data-action="toggle-enemy-archive" data-id="${esc(S.charId)}" data-tip="${em.archived?'Aus Archiv wiederherstellen':'Wegsortieren (Archivieren)'}" class="btn btn-ghost py-1 px-2 text-[11px]">${icon(em.archived?'rotateCcw':'archive','w-3.5 h-3.5')}<span>${em.archived?'Aktivieren':'Archivieren'}</span></button>`:''}
        ${!CLOUD.viewingRemote?`<a href="?lobby=1" data-action="open-lobby" class="btn py-1 px-2 text-[11px]">${icon('campaigns','w-3.5 h-3.5')}<span>Lobby</span></a>`:''}
      </div>
    </div></div>`;
  })():'';
  const activeFormMob=isAlternateFormActive(S)?getActiveForm(S):null;
  const tabCntVal=id=>id==='skills'?S.skills.length:id==='powers'?pwTot:id==='chronicle'?S.chronicleLog.length:null;
  const tabCntId=id=>id==='skills'?'hdrSkCnt':id==='powers'?'hdrPwCnt':id==='chronicle'?'hdrLogCnt':'';

  $('hdrMount').innerHTML=`<div class="h-[2px] w-full accent-bar"></div>${archiveBanner}${trashBanner}${viewBanner}${privEditBanner}${enemyBanner}<header class="hdr-glass"><div class="st-sh-wrap max-w-[1600px] mx-auto">
    <div class="st-sh-row1">
      <div class="flex items-center gap-1.5 min-w-0 flex-1 md:hidden">
        <button type="button" data-action="toggle-mobile-nav" class="st-topbar-btn is-icon" aria-label="Navigation öffnen">${icon('menu','w-4 h-4')}</button>
        <button type="button" data-action="toggle-mobile-hdr" aria-expanded="${UI.mobileHdrOpen?'true':'false'}" aria-label="Charakter-Stammdaten ein- oder ausblenden" class="st-sh-mob-toggle ${UI.mobileHdrOpen?'is-open':''}">
          <span class="w-8 h-8 rounded-lg overflow-hidden border bdr-acc bg-acc-soft flex items-center justify-center shrink-0">${hasAv?`<img src="${esc(S.profile.avatar)}" class="w-full h-full object-cover" alt=""/>`:icon('user','w-4 h-4 text-acc')}</span>
          <span class="min-w-0 flex-1 flex flex-col">
            <span class="flex items-center gap-1.5 min-w-0">
              <span id="hdrCompactName" class="font-bold text-[13px] truncate">${esc(charDispName)}</span>
              ${activeFormMob?`<span class="st-eq-badge is-acc max-w-[82px] truncate">${icon('layers','w-3 h-3')}<span class="truncate">${esc(activeFormMob.name)}</span></span>`:''}
              <span id="hdrCompactLvl" class="hidden min-[400px]:inline-flex st-sh-pill is-acc !h-[18px] !px-1.5 !text-[10px]">St. ${P.lvl}</span>
            </span>
            <span id="hdrCompactMeta" class="${metaSub?'block':'hidden'} text-[10px] t-mut truncate leading-tight">${esc(metaSub)}</span>
          </span>
          <span aria-hidden="true" class="t-mut shrink-0">${icon(UI.mobileHdrOpen?'chevronUp':'chevronDown','w-3.5 h-3.5')}</span>
        </button>
      </div>
      <div class="st-sh-id ${UI.mobileHdrOpen?'flex':'hidden'} md:flex">
        <button type="button" data-action="toggle-mobile-nav" class="st-topbar-btn is-icon hidden md:inline-flex lg:hidden" aria-label="Navigation öffnen">${icon('menu','w-4 h-4')}</button>
        <div role="button" tabindex="0" data-action="pick-avatar" aria-label="Charakter-Portrait ändern" data-tip="Charakter-Portrait verwalten (ändern, Großansicht, herunterladen oder entfernen)" class="st-sh-avatar">${hasAv?`<img src="${esc(S.profile.avatar)}" class="w-full h-full object-cover" alt="${esc(charDispName)}"/>`:icon('user','w-4 h-4 text-acc')}</div>
        <div class="st-sh-id-fields">
          <input data-bind="profile.name" type="text" value="${esc(S.profile.name)}" placeholder="Charaktername" aria-label="Charaktername" class="st-sh-name-inp"/>
          <div class="st-sh-sub-row">
            <input data-bind="profile.ancestry" type="text" value="${esc(S.profile.ancestry)}" placeholder="Abstammung" aria-label="Volk oder Abstammung" class="st-sh-sub-inp"/>
            <span class="st-sh-sub-sep" aria-hidden="true">·</span>
            <input data-bind="profile.concept" type="text" value="${esc(S.profile.concept)}" placeholder="Konzept" aria-label="Konzept oder Rolle" class="st-sh-sub-inp"/>
          </div>
          <div data-mob-hdr-pills="1" class="flex md:hidden flex-wrap items-center gap-1.5 pt-1.5 mt-1 border-t bdr-line w-full">${buildHdrPillsHtml(P)}</div>
        </div>
      </div>
      <div class="st-sh-acts flex items-center gap-1 sm:gap-1.5 shrink-0">
        ${renderBetaBadgeHtml({compact:true})}
        ${!CLOUD.viewingRemote?`<span class="hidden md:inline-flex">${renderCloudSyncBadgeHtml()}</span>`:''}
        ${iniHdrBtn(false,'hidden md:inline-flex')}
        <button type="button" data-action="toggle-dice" aria-label="Würfelassistent öffnen oder schließen" data-tip="Würfelassistent öffnen/schließen" class="st-topbar-btn is-icon ${D.open?'is-active':''}">${icon('dice','w-4 h-4')}</button>
        <button type="button" data-action="toggle-livedice" aria-label="Live-Würfel öffnen oder schließen" data-tip="Live-Würfel-Fenster öffnen/schließen" class="hidden md:inline-flex st-sh-dock-dup st-topbar-btn ${LD.open?'is-active':''}">${icon('liveDice','w-4 h-4')}<span data-live-dice-cnt="1" class="st-count-pill">${liveDiceCnt}</span></button>
        <button type="button" data-action="toggle-cnotes" aria-label="Kampagnennotizen öffnen oder schließen" data-tip="Kampagnennotizen öffnen/schließen" class="hidden md:inline-flex st-sh-dock-dup st-topbar-btn is-icon ${CN.open?'is-active':''}">${icon('notes','w-4 h-4')}</button>
        <span class="hidden md:inline-flex">${renderNotifBellBtnHtml(true)}</span>
        <button type="button" data-action="open-sheet-ctx-menu" aria-label="Weitere Aktionen und Menü öffnen" aria-haspopup="menu" aria-expanded="${sheetMenuOpen?'true':'false'}" data-tip="Menü: Rast, Layout, Formen, Werkzeuge, Lobby, Profil &amp; Optionen" class="st-topbar-btn is-icon relative ${sheetMenuOpen?'is-active':''}">${icon('moreVertical','w-4 h-4')}<span data-hdr-menu-dot="sheet" data-ini-act="${iniSt.active?'1':'0'}" aria-hidden="true" class="md:hidden absolute top-1 right-1 w-2 h-2 rounded-full ${sheetDotCls}"></span></button>
      </div>
    </div>
    ${renderHeaderFormBarHtml(S)}
    <div class="st-sh-row2">
      <nav aria-label="Charakterbogen-Bereiche" class="st-sh-tabs">
        ${TABS.map(t=>{
          const isAct=S.activeTab===t.id;
          const cnt=tabCntVal(t.id);
          const cid=tabCntId(t.id);
          const cntHtml=cnt!==null?`<span${cid?` id="${cid}"`:''} class="st-sh-tab-cnt">${cnt}</span>`:'';
          return `<button type="button" data-action="switch-tab" data-tab="${t.id}" aria-current="${isAct?'page':'false'}" aria-label="${esc(t.l)}" data-tip="${esc(t.l)}" class="st-sh-tab${isAct?' is-active':''}">${icon(t.svg||'bolt','w-3.5 h-3.5')}<span class="st-sh-tab-full">${esc(t.label||t.short)}</span><span class="st-sh-tab-short">${esc(t.short)}</span>${cntHtml}</button>`;
        }).join('')}
      </nav>
      <div class="st-sh-right-meta">
        <div id="hdrPills" class="st-sh-pills">${buildHdrPillsHtml(P)}</div>
        ${showLayoutBtn?`<button type="button" data-action="toggle-layout-edit" aria-pressed="${layoutOn?'true':'false'}" aria-label="${layoutOn?'Layout-Modus beenden':'Layout bearbeiten'}" data-tip="${layoutOn?'Zurück zum ruhigen Spiel-Modus (Drag &amp; Resize gesperrt)':'24-Spalten-Widget-Layout bearbeiten (ziehen, skalieren, ein-/ausblenden)'}" class="st-sh-layout-btn${layoutOn?' is-active':''}">${icon(layoutOn?'check':'layoutGrid','w-3.5 h-3.5')}<span class="st-sh-layout-lbl">${layoutOn?'Fertig':'Layout'}</span></button>`:''}
      </div>
    </div>
    <div id="sheetPresenceMount" class="sheet-presence-bar" aria-live="polite" hidden></div>
    <div id="sheetLocusMount" class="sheet-locus-mount" hidden></div>
  </div></header>`;

  if(mobTabbar){
    mobTabbar.innerHTML=TABS.map(t=>{
      const isAct=S.activeTab===t.id;
      const cnt=tabCntVal(t.id);
      return `<button type="button" data-action="switch-tab" data-tab="${t.id}" aria-current="${isAct?'page':'false'}" aria-label="${esc(t.l)}" class="st-mob-tab${isAct?' is-active':''}">${icon(t.svg||'bolt','w-4 h-4')}<span class="truncate max-w-full">${esc(t.short)}</span>${cnt!==null?`<span data-mob-tab-cnt="${t.id}" class="st-mob-tab-cnt">${cnt}</span>`:''}</button>`;
    }).join('');
    mobTabbar.hidden=false;
    document.body.classList.add('has-mob-tabbar');
  }
  if(sheetMenuOpen){const nb=document.querySelector('[data-action="open-sheet-ctx-menu"]');if(nb)CTX_MENU.anchorEl=nb;}
  renderSidebar();
  hooks.renderStudioDock?.();
  hooks.applySheetReadOnlyLock?.();
  try{syncSheetPresenceLifecycle();}catch(err){console.error('[renderHeader] Presence/Room-Sync fehlgeschlagen:',err);}
}

export const getColTargetObj=()=>UI.colTarget==='pw'?findPwItem(UI.colPwKind,UI.colPwId):UI.colTarget==='sec-folder'?S.powerSections.find(s=>s.id===UI.colPwId):UI.colTarget==='sksec-folder'?S.skillSections.find(s=>s.id===UI.colPwId):UI.colTarget==='invsec-folder'?(S.invSections||[]).find(s=>s.id===UI.colPwId):UI.colTarget==='sk-item'?S.skills.find(s=>s.id===UI.colPwId):UI.colTarget==='eq'?findEqItem(UI.colPwKind,UI.colPwId):UI.colTarget==='chrsec'?S.chrSecMeta?.[UI.colPwId]:UI.colTarget==='camp'?getCampaigns().find(c=>c.id===UI.colPwId):UI.colTarget==='eqsec'?S.equipSecMeta?.[UI.colPwId]:null;
export const openDualColorModal=(target,id,cmode,kind='')=>{UI.colTarget=target;UI.colPwKind=kind;UI.colPwId=id;UI.colMode=cmode==='bg'?'bg':(cmode==='badge'?'badge':'text');const it=getColTargetObj();if(!it)return;const cur=UI.colMode==='bg'?it.bgColor:(UI.colMode==='badge'?it.badgeColor:it.color);UI.colDraft=isHex(cur)?cur:(UI.colMode==='bg'?'#1e293b':(UI.colMode==='badge'?'#f59e0b':'#38bdf8'));UI.colBadgeNoColor=Boolean(UI.colMode==='badge'&&!isHex(it.badgeColor)&&String(it.badgeIcon||'').trim());UI.colBadgeIconDraft=String(it.badgeIcon||'');UI.modal='color';renderModal();};
export const modalShell=(title,sub,body,foot,maxW='max-w-2xl',extra='')=>`<div data-action="close-modal-bg" class="modal-backdrop"><div class="card modal-panel ${maxW} p-0 shadow-2xl"><div class="modal-hdr z-10 flex items-start sm:items-center justify-between gap-2 px-3.5 sm:px-5 pb-3 sm:pb-3.5 border-b bdr-line shrink-0" style="background:var(--surf2)">${(String(title||'').trim()||String(sub||'').trim())?`<div class="min-w-0 flex-1"><h2 class="text-base sm:text-lg font-extrabold break-words">${title}</h2>${sub?`<p class="text-xs t-mut break-words">${sub}</p>`:''}</div><div class="flex flex-wrap items-center justify-end gap-1.5 shrink-0">${extra}<button type="button" data-action="close-modal" aria-label="Schließen" class="st-modal-close">${icon('close','w-4 h-4')}</button></div>`:`${extra?`<div class="flex-1 min-w-0 flex flex-wrap items-center gap-1.5">${extra}</div>`:'<div class="flex-1 min-w-0"></div>'}<button type="button" data-action="close-modal" aria-label="Schließen" class="st-modal-close">${icon('close','w-4 h-4')}</button>`}</div><div class="modal-body p-3.5 sm:p-5 space-y-4 text-xs sm:text-sm min-w-0${String(foot||'').trim()?'':' safe-pb'}">${body}</div>${String(foot||'').trim()?`<div class="modal-foot z-10 px-3.5 sm:px-5 pt-3 border-t bdr-line flex flex-wrap items-center justify-end gap-2 shrink-0" style="background:var(--surf2)">${foot}</div>`:''}</div></div>`;

export function formatPwLibImportToast(res,label=''){
  if(!res) return '⚠️ Import fehlgeschlagen.';
  const parts=[];
  if(res.addedSec) parts.push(`+${res.addedSec} ${res.addedSec===1?'Sektion':'Sektionen'}`);
  if(res.addedPw) parts.push(`+${res.addedPw} ${res.addedPw===1?'Kraft':'Kräfte'}`);
  if(res.addedAug) parts.push(`+${res.addedAug} ${res.addedAug===1?'Augment':'Augmente'}${res.autoLinkedAugs?` (${res.autoLinkedAugs} zugeordnet)`:''}`);
  if(res.updatedPw) parts.push(`${res.updatedPw} an ihrer Stelle ersetzt`);
  if(res.renamedOld) parts.push(`${res.renamedOld} bestehende als „(Alt)“ benannt`);
  if(res.renamedNew) parts.push(`${res.renamedNew} neue als „(Neu)“ benannt`);
  if(res.skipped) parts.push(`${res.skipped} übersprungen`);
  const secNames=Array.isArray(res.targetSectionNames)?res.targetSectionNames.filter(Boolean):[];
  const secSuffix=secNames.length?` → in ${secNames.slice(0,3).map(n=>`„${n}“`).join(', ')}${secNames.length>3?` (+${secNames.length-3})`:''}`:'';
  const pfx=label?`📥 „${label}“: `:'📥 Import: ';
  const extras=[];
  if(res.addedGenericAug){
    extras.push(`🧩 ${res.addedGenericAug} Generisch als frei importiert (im Kräfte-Reiter einer Kraft zuordnen)`);
  }
  const fullSlots=Array.isArray(res.fullSlotNotices)?res.fullSlotNotices:[];
  if(fullSlots.length){
    const fullList=fullSlots.slice(0,3).map(x=>`„${x.augName}“ (Kraft „${x.powerName}“ hat bereits 3/3 Augmente)`).join(', ')+(fullSlots.length>3?` (+${fullSlots.length-3} weitere)`:'');
    extras.push(`⚠️ Als freies Augment importiert: ${fullList}`);
  }
  if(!parts.length&&!extras.length) return `${pfx}Keine neuen Einträge gefunden.`;
  const base=parts.length?`${pfx}${parts.join(', ')}${secSuffix}`:`${pfx}Keine neuen Einträge importiert`;
  return extras.length?`${base} • ${extras.join(' • ')}`:base;
}
export function getValidPwLibTargetSecId(){
  const raw=String(PWLIB.targetSecId||'');
  if(!raw) return '';
  if(Array.isArray(S.powerSections)&&S.powerSections.some(s=>s&&s.id===raw)) return raw;
  PWLIB.targetSecId='';
  return '';
}
export function getPwLibItemSecVal(kind,id){
  const key=`${kind}:${String(id||'')}`;
  const raw=String(PWLIB.itemTargetSecs?.[key]||'');
  if(!raw) return '';
  if(raw==='__root__') return '__root__';
  if(Array.isArray(S.powerSections)&&S.powerSections.some(s=>s&&s.id===raw)) return raw;
  if(PWLIB.itemTargetSecs) delete PWLIB.itemTargetSecs[key];
  return '';
}
export function getPwLibGlobalSecLabel(){
  const sid=getValidPwLibTargetSecId();
  if(!sid) return 'Hauptebene / Original';
  const sec=(S.powerSections||[]).find(s=>s&&s.id===sid);
  return String(sec?.name||'Sektion').trim()||'Sektion';
}
export function countPwLibCustomItemSecs(){
  let cnt=0;
  Object.keys(PWLIB.selPwIds||{}).forEach(id=>{if(PWLIB.selPwIds[id]&&getPwLibItemSecVal('power',id))cnt++;});
  Object.keys(PWLIB.selAugIds||{}).forEach(id=>{if(PWLIB.selAugIds[id]&&getPwLibItemSecVal('augment',id))cnt++;});
  return cnt;
}
export function clearPwLibSelection(){
  PWLIB.selSecIds={};
  PWLIB.selPwIds={};
  PWLIB.selAugIds={};
  PWLIB.itemTargetSecs={};
  PWLIB.pendingImport=null;
}
export function countPwLibSelectedTotal(){
  return Object.values(PWLIB.selSecIds||{}).filter(Boolean).length
    + Object.values(PWLIB.selPwIds||{}).filter(Boolean).length
    + Object.values(PWLIB.selAugIds||{}).filter(Boolean).length;
}
export function isLibItemInSheet(it,isAug=false){
  if(!it) return false;
  const sameList=isAug?(S.augments||[]):(S.powers||[]);
  const allList=[...(S.powers||[]),...(S.augments||[])];
  const tid=String(it.templateId||it.id||'').trim();
  const nm=String(it.name||'').trim().toLowerCase().replace(/\s+/g,' ');
  if(tid&&sameList.some(x=>x&&String(x.templateId||x.id||'').trim()===tid)) return true;
  if(nm&&allList.some(x=>x&&String(x.name||'').trim().toLowerCase().replace(/\s+/g,' ')===nm)) return true;
  return false;
}
export function renderPwLibSecOptionsHtml(selectedVal='',{includeGlobalInherit=false,globalLabel='',includeCreateOpt=false}={}){
  const flatSecs=getPwSecOptionsFlat();
  const opts=[];
  if(includeGlobalInherit){
    opts.push(`<option value="" ${!selectedVal?'selected':''}>Wie global (${esc(globalLabel||'Hauptebene / Original')})</option>`);
    opts.push(`<option value="__root__" ${selectedVal==='__root__'?'selected':''}>Ohne Sektion (Hauptebene)</option>`);
  }else{
    opts.push(`<option value="" ${!selectedVal?'selected':''}>Hauptebene / Original</option>`);
  }
  flatSecs.forEach(s=>{
    opts.push(`<option value="${esc(s.id)}" ${selectedVal===s.id?'selected':''}>${'— '.repeat(Math.min(3,s.depth))}${esc(s.name)}</option>`);
  });
  if(includeCreateOpt){
    opts.push(`<option value="__new__">+ Neue Sektion anlegen…</option>`);
  }
  return opts.join('');
}
export function renderPwLibImportOptsHtml({includeTarget=false}={}){
  const targetSecId=getValidPwLibTargetSecId();
  const dedupeVal=['ask','replaceInPlace','renameOld','renameNew','skipExisting'].includes(PWLIB.dedupeMode)?PWLIB.dedupeMode:'ask';
  return `<div class="subcard p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
    <div class="min-w-0">
      <label class="block text-[10px] font-extrabold t-mut uppercase tracking-wider mb-1">Duplikat-Verhalten</label>
      <select data-pwlib-sel="dedupeMode" class="inp w-full min-w-0 text-xs font-semibold">
        <option value="ask" ${dedupeVal==='ask'?'selected':''}>Nachfragen bei Namensgleichheit (Standard)</option>
        <option value="replaceInPlace" ${dedupeVal==='replaceInPlace'?'selected':''}>Bestehende an ihrer Stelle ersetzen</option>
        <option value="renameOld" ${dedupeVal==='renameOld'?'selected':''}>Alte als „(Alt)“ benennen, neue importieren</option>
        <option value="renameNew" ${dedupeVal==='renameNew'?'selected':''}>Neue Importe als „(Neu)“ benennen</option>
        <option value="skipExisting" ${dedupeVal==='skipExisting'?'selected':''}>Vorhandene überspringen</option>
      </select>
    </div>
    <div class="min-w-0">
      <label class="block text-[10px] font-extrabold t-mut uppercase tracking-wider mb-1">Paket-Struktur bei Ziel-Sektion</label>
      <select data-pwlib-sel="keepPackSubsections" class="inp w-full min-w-0 text-xs font-semibold">
        <option value="0" ${!PWLIB.keepPackSubsections?'selected':''}>Direkt in Ziel-Sektion legen (Standard)</option>
        <option value="1" ${PWLIB.keepPackSubsections?'selected':''}>Paket-Sektionen als Untersektionen anlegen</option>
      </select>
    </div>
    ${includeTarget?`<div class="sm:col-span-2 min-w-0">
      <label class="block text-[10px] font-extrabold t-mut uppercase tracking-wider mb-1">Ziel-Sektion</label>
      <div class="flex flex-wrap items-center gap-2">
        <select data-pwlib-sel="targetSecId" class="inp st-pwlib-sec-sel flex-1 min-w-0 text-xs font-semibold">${renderPwLibSecOptionsHtml(targetSecId)}</select>
        <button type="button" data-action="pwlib-open-new-sec" data-for-key="" class="btn py-1.5 px-2.5 text-xs font-bold shrink-0 inline-flex items-center gap-1">${icon('folderPlus','w-3.5 h-3.5')}<span>Neue Sektion</span></button>
      </div>
    </div>`:''}
  </div>`;
}
export function renderPwLibPendingImportHtml(){
  const pend=PWLIB.pendingImport;
  if(!pend||!Array.isArray(pend.duplicates)||!pend.duplicates.length) return '';
  const uniqueNames=[];
  pend.duplicates.forEach(d=>{
    const nm=String(d?.name||'').trim()||'Unbenannter Eintrag';
    if(!uniqueNames.includes(nm)) uniqueNames.push(nm);
  });
  const shownList=uniqueNames.slice(0,5).map(n=>`„${esc(n)}“`).join(', ')+(uniqueNames.length>5?` (+${uniqueNames.length-5} weitere)`:'');
  const newCnt=Number(pend.newCount)||0;
  return `<div class="st-pwlib-info-box text-xs" role="status">
    <div class="flex items-start gap-2 min-w-0">
      ${icon('info','w-4 h-4 text-acc shrink-0 mt-0.5')}
      <div class="min-w-0 flex-1 space-y-0.5">
        <div class="font-extrabold">Hinweis: Bereits auf dem Charakterbogen vorhanden</div>
        <div class="text-[11px] t-mut leading-snug break-words">Folgende Einträge liegen bereits auf deinem Bogen: ${shownList}. Da Namensgleichheiten bei Kräften &amp; Augmenten nicht erlaubt sind, wähle bitte, wie verfahren werden soll.${newCnt>0?` (${newCnt} weitere ${newCnt===1?'Eintrag ist':'Einträge sind'} neu.)`:''}</div>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">
      <button type="button" data-action="pwlib-confirm-import" data-mode="replaceInPlace" class="btn btn-pri py-1 px-2.5 text-xs font-bold inline-flex items-center gap-1">${icon('refresh','w-3.5 h-3.5')}<span>An ihrer Stelle ersetzen</span></button>
      <button type="button" data-action="pwlib-confirm-import" data-mode="renameOld" class="btn py-1 px-2.5 text-xs font-bold inline-flex items-center gap-1">${icon('edit','w-3.5 h-3.5')}<span>Alte als „(Alt)“ + neu importieren</span></button>
      <button type="button" data-action="pwlib-confirm-import" data-mode="renameNew" class="btn py-1 px-2.5 text-xs font-bold inline-flex items-center gap-1">${icon('copy','w-3.5 h-3.5')}<span>Neue als „(Neu)“ importieren</span></button>
      ${newCnt>0?`<button type="button" data-action="pwlib-confirm-import" data-mode="skipExisting" class="btn btn-ok py-1 px-2.5 text-xs font-bold inline-flex items-center gap-1">${icon('plus','w-3.5 h-3.5')}<span>Nur neue importieren (${newCnt})</span></button>`:''}
      <button type="button" data-action="pwlib-cancel-import" class="btn py-1 px-2.5 text-xs">Abbrechen</button>
    </div>
  </div>`;
}
export function renderPwLibNewSecInlineHtml(){
  if(!PWLIB.newSecOpen) return '';
  const flatSecs=getPwSecOptionsFlat();
  const title=PWLIB.newSecForKey?'Neue Sektion für diesen Eintrag erstellen':'Neue Sektion erstellen';
  const curParent=String(PWLIB.newSecParentId||'');
  return `<div class="st-pwlib-info-box text-xs">
    <div class="flex items-center gap-1.5 font-extrabold text-acc">${icon('folderPlus','w-4 h-4 shrink-0')}<span>${title}</span></div>
    <div class="flex flex-wrap items-center gap-2">
      <input id="pwlibNewSecNameInp" data-pwlib-inp="newSecName" type="text" value="${esc(PWLIB.newSecName||'')}" placeholder="Name der neuen Sektion (z. B. Kampfmanöver)…" class="inp st-pwlib-newsec-inp text-xs font-bold"/>
      <select data-pwlib-sel="newSecParentId" aria-label="Übergeordnete Sektion" class="inp st-pwlib-sec-sel text-xs font-semibold">
        <option value="" ${!curParent?'selected':''}>Hauptebene</option>
        ${flatSecs.map(s=>`<option value="${esc(s.id)}" ${curParent===s.id?'selected':''}>${'— '.repeat(Math.min(3,s.depth))}${esc(s.name)}</option>`).join('')}
      </select>
      <button type="button" data-action="pwlib-create-sec" class="btn btn-pri py-1.5 px-3 text-xs font-bold shrink-0 inline-flex items-center gap-1">${icon('check','w-3.5 h-3.5')}<span>Anlegen</span></button>
      <button type="button" data-action="pwlib-cancel-new-sec" class="btn py-1.5 px-2.5 text-xs shrink-0">Abbrechen</button>
    </div>
  </div>`;
}
export function renderPwLibFooterInnerHtml(curTab=(PWLIB.tab==='server'?'basis':(PWLIB.tab||'basis'))){
  const isCatalogTab=(curTab==='basis'||curTab==='packs'||curTab==='generic');
  if(isCatalogTab){
    const selTot=countPwLibSelectedTotal();
    const targetSecId=getValidPwLibTargetSecId();
    const customCnt=countPwLibCustomItemSecs();
    return `${renderPwLibPendingImportHtml()}${renderPwLibNewSecInlineHtml()}<div class="st-pwlib-foot-bar">
      <div class="st-pwlib-target-bar">
        <label class="inline-flex items-center gap-1.5 text-[11px] font-bold t-mut shrink-0">${icon('folder','w-3.5 h-3.5 text-acc')}<span>Ziel:</span></label>
        <select data-pwlib-sel="targetSecId" aria-label="Ziel-Sektion für Import" class="inp st-pwlib-sec-sel text-xs font-semibold">${renderPwLibSecOptionsHtml(targetSecId)}</select>
        <button type="button" data-action="pwlib-open-new-sec" data-for-key="" data-tip="Neue Kräfte-Sektion direkt anlegen und als Ziel wählen" class="btn py-1 px-2 text-[11px] font-bold shrink-0 inline-flex items-center gap-1">${icon('folderPlus','w-3.5 h-3.5')}<span>Neue Sektion</span></button>
        ${customCnt?`<span class="st-pwlib-tag is-dup tabular" data-tip="Individuelle Ziel-Sektion bei ausgewählten Einträgen">${customCnt} individuell</span>`:''}
      </div>
      <div class="flex flex-wrap items-center gap-2 ml-auto">
        <button id="pwlibSelClearBtn" type="button" data-action="pwlib-clear-sel" class="btn py-1.5 px-2.5 text-xs inline-flex items-center gap-1 ${selTot===0?'hidden':''}">${icon('close','w-3.5 h-3.5')}<span>Auswahl leeren</span></button>
        <button id="pwlibSelFootBtn" type="button" data-action="pwlib-import-selected-all" ${selTot===0?'disabled':''} class="btn btn-ok py-1.5 px-4 text-xs font-black inline-flex items-center gap-1.5">${icon('download','w-3.5 h-3.5')}<span>Auswahl importieren${selTot?` (${selTot})`:''}</span></button>
        <button type="button" data-action="close-modal" class="btn btn-pri py-1.5 px-4 text-xs">Schließen</button>
      </div>
    </div>`;
  }
  if(curTab==='local'){
    return `${renderPwLibPendingImportHtml()}${renderPwLibNewSecInlineHtml()}<div class="flex justify-end w-full"><button type="button" data-action="close-modal" class="btn btn-pri px-6">Schließen</button></div>`;
  }
  return `<div class="flex justify-end w-full"><button type="button" data-action="close-modal" class="btn btn-pri px-6">Schließen</button></div>`;
}
export function refreshPwLibFooterDOM(){
  const footEl=$('pwlibModalFoot');
  if(!footEl) return;
  footEl.innerHTML=renderPwLibFooterInnerHtml();
}
export function refreshPwLibListDOM(){
  const listEl=$('pwlibPackList');
  if(!listEl){if(UI.modal==='powerLibrary')renderModal();return;}
  const snap=captureScrollState(listEl);
  listEl.innerHTML=renderPwLibPackListHtml();
  restoreScrollState(listEl,snap,{preserveWindow:false});
  refreshPwLibFooterDOM();
}

export function renderPwLibPackListHtml(){
  const allPacks=getAllLibraryPacks();
  const curTab=PWLIB.tab==='server'?'basis':(PWLIB.tab||'basis');
  const q=String(PWLIB.search||'').trim().toLowerCase();
  const fTier=String(PWLIB.filterTier||'').trim();
  const fArt=String(PWLIB.filterArt||'').trim();
  const fGroup=String(PWLIB.filterGroup||'').trim();
  const openPacks=PWLIB.openPacks||(PWLIB.openPacks={});
  const openAugFolders=PWLIB.openAugFolders||(PWLIB.openAugFolders={});
  const isNodeOpen=(map,key,autoOpen)=>Object.prototype.hasOwnProperty.call(map,key)?Boolean(map[key]):Boolean(autoOpen);
  const M=calcActiveMods(S);
  const itemTierKey=it=>PW_TIERS[it?.tier]?it.tier:'marginal';
  const itemMatchesTier=it=>!fTier||itemTierKey(it)===fTier;
  const itemMatchesArt=it=>!fArt||getPwMainArts(it).includes(fArt);
  const itemMatchesGroup=(it,pk)=>{
    if(!fGroup) return true;
    const sec=Array.isArray(pk?.sections)?pk.sections.find(s=>s&&s.id===it.sectionId):null;
    const grp=String(it?.genericGroup||sec?.name||'Allgemein').trim()||'Allgemein';
    return grp===fGroup;
  };
  const itemMatchesQuery=it=>{
    if(!q) return true;
    const hay=[it?.name,it?.genericGroup,it?.genericCond,...getPwMainArts(it),it?.req,...(Array.isArray(it?.actionSubs)?it.actionSubs:[]),...(Array.isArray(it?.tags)?it.tags:[]),stripHtml(it?.desc||''),stripHtml(it?.effects||''),stripHtml(it?.rules||it?.notes||'')].join(' ').toLowerCase();
    return hay.includes(q);
  };

  if(PWLIB.loading&&!allPacks.length){
    return `<div class="subcard py-10 text-center text-xs t-mut inline-flex items-center justify-center gap-2 w-full">${icon('refresh','w-4 h-4')}<span>Lade Kräfte-Bibliothek vom Server…</span></div>`;
  }

  const globalSecLbl=getPwLibGlobalSecLabel();
  const visibleEntries=[];
  const registerEntry=(key,it,pk,isAug,isGeneric)=>{
    visibleEntries.push({key,it,pk,isAug,isGeneric});
  };

  const renderDetailBodyHtml=(entry,{isInspector=false}={})=>{
    const {it,pk,isAug,isGeneric}=entry;
    const id=String(it.id||'');
    const itemKind=isAug?'augment':'power';
    const itemSecKey=`${itemKind}:${id}`;
    const itemSecVal=getPwLibItemSecVal(itemKind,id);
    const tKey=itemTierKey(it), tInfo=PW_TIERS[tKey]||PW_TIERS.marginal, tBadgeCls=PW_TIER_BADGE_CLS[tKey]||PW_TIER_BADGE_CLS.marginal;
    const c=calcPwCost(it);
    const spLabel=tKey==='basisaktion'&&c.sp===0?'Basisaktion (0 SP)':`${tInfo.l} · ${c.sp} SP${c.msp?` + ${c.msp} MsP`:''}`;
    const mArts=getPwMainArts(it);
    const itemActionSubs=DEF_ACTION_SUBS.filter(a=>Array.isArray(it.actionSubs)&&it.actionSubs.includes(a));
    const itemTags=Array.isArray(it.tags)?it.tags.filter(t=>String(t||'').trim()):[];
    const uCostTxt=formatPwUseCosts(it);
    const reqTxt=String(it?.req||'').trim();
    const condTxt=String(it?.genericCond||'').trim();
    const descHtml=String(it?.desc||'').trim();
    const effHtml=String(it?.effects||'').trim();
    const rulesHtml=String(it?.rules||it?.notes||'').trim();
    const inSheet=isLibItemInSheet(it,isAug);
    const checked=Boolean(isAug?PWLIB.selAugIds?.[id]:PWLIB.selPwIds?.[id]);
    const importBtnLabel=inSheet?'Erneut importieren':'In Bogen importieren';
    return `<div class="space-y-3 text-xs leading-relaxed min-w-0">
      ${isInspector?`<div class="space-y-2 pb-2.5 border-b bdr-line">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <h3 class="text-sm font-black tracking-tight break-words">${esc(it.name||(isAug?'Unbenanntes Augment':'Unbenannte Kraft'))}</h3>
              ${inSheet?`<span class="st-pwlib-in-sheet">${icon('check','w-3 h-3')}<span>Im Bogen</span></span>`:''}
            </div>
            <div class="text-[11px] t-mut mt-0.5">${esc(pk.name)}${isGeneric&&it.genericGroup?` · ${esc(it.genericGroup)}`:''}</div>
          </div>
          <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold border shrink-0 tabular cursor-help ${tBadgeCls}" data-tip="${esc(getPwTierTip(tKey))}">${esc(spLabel)}</span>
        </div>
        <div class="flex flex-wrap items-center gap-1">
          ${mArts.map(a=>{const tip=getPwTermTip(a);return `<span class="st-pwlib-tag ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(a)}</span>`;}).join('')}
          ${itemActionSubs.map(asub=>{const tip=getPwTermTip(asub);return `<span class="st-pwlib-tag is-sub ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(asub)}</span>`;}).join('')}
          ${itemTags.map(tg=>{const tip=getPwTermTip(tg);return `<span class="st-pwlib-tag ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(tg)}</span>`;}).join('')}
          ${uCostTxt?`<span class="st-pwlib-tag is-cost tabular">${icon('zap','w-2.5 h-2.5')}<span>${esc(uCostTxt)}</span></span>`:''}
          ${isGeneric&&it.allowDuplicate?`<span class="st-pwlib-tag is-dup">${icon('copy','w-2.5 h-2.5')}<span>Duplikat erlaubt</span></span>`:''}
        </div>
      </div>`:''}
      ${isGeneric&&condTxt?`<div class="p-2 rounded-lg border bdr-acc bg-acc-soft/15 text-[11px] flex items-start gap-1.5"><span class="text-acc shrink-0 mt-0.5">${icon('link','w-3.5 h-3.5')}</span><div><strong class="text-acc">Gilt für:</strong> ${esc(condTxt)}</div></div>`:''}
      ${reqTxt&&reqTxt!=='-'?`<div class="text-[11px]"><span class="font-extrabold t-mut uppercase text-[10px] tracking-wider">Voraussetzungen:</span> ${esc(reqTxt)}</div>`:''}
      ${descHtml?`<div class="t-mut italic rtf-box break-words">${renderDynamicRtfHtml(descHtml,M,S)}</div>`:''}
      ${effHtml?`<div class="p-2.5 rounded-lg border bdr-line bg-[var(--st-subtle)] space-y-1"><div class="text-[10px] font-extrabold t-mut uppercase tracking-wider">Effekte</div><div class="rtf-box break-words">${renderDynamicRtfHtml(effHtml,M,S)}</div></div>`:''}
      ${rulesHtml?`<div class="p-2.5 rounded-lg border bdr-line bg-[var(--surf)] space-y-1"><div class="text-[10px] font-extrabold t-mut uppercase tracking-wider">Zusätzliche Regeln &amp; Infos</div><div class="text-[11px] rtf-box break-words">${renderDynamicRtfHtml(rulesHtml,M,S)}</div></div>`:''}
      ${(isInspector||!checked)?`<div class="space-y-1 pt-2 border-t bdr-line">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="inline-flex items-center gap-1 text-[11px] font-bold t-mut shrink-0">${icon('folder','w-3.5 h-3.5 text-acc')}<span>Ziel-Sektion:</span></span>
          <select data-pwlib-item-sec="${esc(itemSecKey)}" aria-label="Ziel-Sektion für diesen Eintrag" class="inp st-pwlib-item-sec-sel font-semibold ${itemSecVal?'is-custom':''}">${renderPwLibSecOptionsHtml(itemSecVal,{includeGlobalInherit:true,globalLabel:globalSecLbl,includeCreateOpt:true})}</select>
        </div>
        ${isAug&&!isGeneric&&it.parentPowerId?`<div class="text-[10px] t-mut">Falls zugehörige Kraft vorhanden ist, wird es dort verknüpft; sonst landet es in dieser Sektion.</div>`:''}
      </div>`:''}
      <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t bdr-line">
        <button type="button" data-action="pwlib-quick-import" data-kind="${itemKind}" data-pack="${esc(pk.id)}" data-id="${esc(id)}" class="btn btn-pri py-1.5 px-3 text-xs font-extrabold inline-flex items-center gap-1.5">${icon('download','w-3.5 h-3.5')}<span>${esc(importBtnLabel)}</span></button>
        <button type="button" data-action="pwlib-toggle-sel" data-kind="${itemKind}" data-pack="${esc(pk.id)}" data-id="${esc(id)}" class="btn py-1.5 px-2.5 text-xs font-bold inline-flex items-center gap-1 ${checked?'btn-ok':''}">${icon(checked?'check':'plus','w-3.5 h-3.5')}<span>${checked?'Ausgewählt':'Zur Auswahl'}</span></button>
      </div>
    </div>`;
  };

  const renderItemRow=(it,pk,isAug,{ indent=false, isGeneric=false }={})=>{
    if(fTier&&!itemMatchesTier(it)) return '';
    const id=String(it.id||'');
    const itemKind=isAug?'augment':'power';
    const itemSecKey=`${itemKind}:${id}`;
    const itemSecVal=getPwLibItemSecVal(itemKind,id);
    const itemKey=`${pk.id}::${id}`;
    const entry={key:itemKey,it,pk,isAug,isGeneric};
    registerEntry(itemKey,it,pk,isAug,isGeneric);
    const checked=Boolean(isAug?PWLIB.selAugIds?.[id]:PWLIB.selPwIds?.[id]);
    const inSheet=isLibItemInSheet(it,isAug);
    const isInsp=PWLIB.inspectKey===itemKey;
    const tKey=itemTierKey(it), tBadgeCls=PW_TIER_BADGE_CLS[tKey]||PW_TIER_BADGE_CLS.marginal;
    const c=calcPwCost(it);
    const uCostTxt=formatPwUseCosts(it);
    const prevTxt=stripHtml(it.desc||it.effects||'').replace(/\s+/g,' ').trim();
    const mArts=getPwMainArts(it);
    const itemActionSubs=DEF_ACTION_SUBS.filter(a=>Array.isArray(it.actionSubs)&&it.actionSubs.includes(a));
    const spLabel=tKey==='basisaktion'&&c.sp===0?'Basis':`${c.sp} SP${c.msp?`+${c.msp}M`:''}`;
    return `<div class="st-pwlib-row ${checked?'is-selected':''} ${isInsp?'is-inspected':''} ${indent?'is-indent':''}" data-pwlib-row="${esc(itemKey)}">
      <div class="st-pwlib-row-main">
        <button type="button" data-action="pwlib-toggle-sel" data-kind="${itemKind}" data-pack="${esc(pk.id)}" data-id="${esc(id)}" aria-label="${checked?'Abwählen':'Auswählen'}" class="st-pwlib-check ${checked?'is-checked':''}">${checked?icon('check','w-3 h-3'):''}</button>
        <button type="button" data-action="pwlib-inspect" data-key="${esc(itemKey)}" class="min-w-0 flex-1 text-left cursor-pointer space-y-1">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            <span class="font-extrabold text-xs sm:text-[13px] leading-snug break-words">${esc(it.name||(isAug?'Unbenanntes Augment':'Unbenannte Kraft'))}</span>
            ${inSheet?`<span class="st-pwlib-in-sheet">${icon('check','w-2.5 h-2.5')}<span>Im Bogen</span></span>`:''}
            ${isGeneric&&it.allowDuplicate?`<span class="st-pwlib-tag is-dup" data-tip="Mehrfach erwerbbar">${icon('copy','w-2.5 h-2.5')}<span>Duplikat</span></span>`:''}
          </div>
          <div class="flex flex-wrap items-center gap-1">
            ${mArts.map(a=>`<span class="st-pwlib-tag">${esc(a)}</span>`).join('')}
            ${itemActionSubs.map(asub=>`<span class="st-pwlib-tag is-sub">${esc(asub)}</span>`).join('')}
            ${uCostTxt?`<span class="st-pwlib-tag is-cost tabular">${icon('zap','w-2.5 h-2.5')}<span>${esc(uCostTxt)}</span></span>`:''}
            ${(curTab==='packs'||curTab==='generic')?`<span class="px-1.5 py-0.2 rounded text-[10px] font-extrabold border tabular ${tBadgeCls}">${esc(spLabel)}</span>`:''}
          </div>
          ${!isInsp&&prevTxt?`<div class="text-[11px] t-mut line-clamp-1">${esc(prevTxt.slice(0,120))}${prevTxt.length>120?'…':''}</div>`:''}
        </button>
        <button type="button" data-action="pwlib-quick-import" data-kind="${itemKind}" data-pack="${esc(pk.id)}" data-id="${esc(id)}" data-tip="Direkt in den Charakterbogen importieren" aria-label="Direkt importieren" class="btn py-1 px-2 text-[10px] font-extrabold bg-acc-soft bdr-acc text-acc shrink-0 inline-flex items-center gap-1">${icon('plus','w-3 h-3')}<span class="hidden sm:inline">Import</span></button>
      </div>
      ${checked?`<div class="st-pwlib-item-sec-row">
        <span class="inline-flex items-center gap-1 font-bold t-mut shrink-0">${icon('folder','w-3 h-3 text-acc')}<span>Ziel:</span></span>
        <select data-pwlib-item-sec="${esc(itemSecKey)}" aria-label="Ziel-Sektion für ${esc(it.name||'Eintrag')}" class="inp st-pwlib-item-sec-sel font-semibold ${itemSecVal?'is-custom':''}">${renderPwLibSecOptionsHtml(itemSecVal,{includeGlobalInherit:true,globalLabel:globalSecLbl,includeCreateOpt:true})}</select>
      </div>`:''}
      ${isInsp?`<div class="st-pwlib-mobile-detail">${renderDetailBodyHtml(entry,{isInspector:false})}</div>`:''}
    </div>`;
  };

  const renderPowerBlock=(p,pk)=>{
    const pid=String(p.id||'');
    const ownAugs=(pk.augments||[]).filter(a=>a&&!a.isGeneric&&String(a.parentPowerId||'')===pid);
    const tierAugs=ownAugs.filter(itemMatchesTier);
    const qAugs=q?tierAugs.filter(itemMatchesQuery):tierAugs;
    const pMatchesFilters=(!fTier||itemMatchesTier(p))&&(!fArt||itemMatchesArt(p));
    const pMatchesQ=!q||itemMatchesQuery(p);
    const showP=pMatchesFilters&&(pMatchesQ||qAugs.length>0);
    const showAugs=q&&!pMatchesQ?qAugs:tierAugs;
    if(!showP&&!showAugs.length) return '';
    const fkey=`${pk.id}::${pid}`;
    const augIds=showAugs.map(a=>String(a.id||'')).filter(Boolean);
    const selInAugs=augIds.filter(id=>Boolean(PWLIB.selAugIds?.[id])).length;
    const allAugsSel=augIds.length>0&&selInAugs===augIds.length;
    const isAugOpen=isNodeOpen(openAugFolders,fkey,Boolean(q&&qAugs.length>0));
    const pRow=showP?renderItemRow(p,pk,false):'';
    const augBlock=showAugs.length?`<div class="ml-3 sm:ml-4 pl-2.5 border-l-2 bdr-line space-y-1.5 mt-1">
      <div class="flex items-center justify-between gap-1.5 py-0.5">
        <button type="button" data-action="pwlib-toggle-aug-folder" data-fkey="${esc(fkey)}" data-open="${isAugOpen?'1':'0'}" class="inline-flex items-center gap-1.5 text-[11px] font-bold t-mut hover:text-[var(--txt)] cursor-pointer">
          ${icon(isAugOpen?'chevronDown':'chevronRight','w-3.5 h-3.5')}
          ${icon('puzzle','w-3 h-3')}
          <span>${showAugs.length} ${showAugs.length===1?'Augment':'Augmente'}</span>
          ${selInAugs?`<span class="st-pwlib-tag is-dup tabular">${selInAugs}/${showAugs.length}</span>`:''}
        </button>
        ${isAugOpen?`<button type="button" data-action="pwlib-toggle-aug-folder-all" data-pack="${esc(pk.id)}" data-power="${esc(pid)}" class="text-[10px] font-extrabold text-acc hover:underline cursor-pointer">${allAugsSel?'Alle abwählen':'Alle wählen'}</button>`:''}
      </div>
      ${isAugOpen?`<div class="space-y-1.5">${showAugs.map(a=>renderItemRow(a,pk,true,{indent:true})).filter(Boolean).join('')}</div>`:''}
    </div>`:'';
    return `<div class="space-y-1">${pRow}${augBlock}</div>`;
  };

  const renderSplitLayout=(listHtml,subBarHtml='')=>{
    const activeEntry=visibleEntries.find(e=>e.key===PWLIB.inspectKey)||visibleEntries[0]||null;
    const visPayload=JSON.stringify(visibleEntries.map(e=>({kind:e.isAug?'augment':'power',id:String(e.it.id||'')})));
    const allVisSel=visibleEntries.length>0&&visibleEntries.every(e=>Boolean(e.isAug?PWLIB.selAugIds?.[String(e.it.id||'')]:PWLIB.selPwIds?.[String(e.it.id||'')]));
    const autoSubBar=subBarHtml||`<div class="st-pwlib-subbar">
      <span class="t-mut font-semibold tabular">${visibleEntries.length} ${visibleEntries.length===1?'Eintrag':'Einträge'} angezeigt</span>
      ${visibleEntries.length?`<button type="button" data-action="pwlib-select-visible" data-items="${esc(visPayload)}" class="btn py-0.5 px-2 text-[11px] font-bold inline-flex items-center gap-1">${icon(allVisSel?'close':'check','w-3 h-3')}<span>${allVisSel?'Sichtbare abwählen':'Alle sichtbaren wählen'}</span></button>`:''}
    </div>`;
    const inspectorHtml=activeEntry
      ?`<aside class="st-pwlib-inspector" data-pwlib-scroll="inspector">${renderDetailBodyHtml(activeEntry,{isInspector:true})}</aside>`
      :`<aside class="st-pwlib-inspector flex flex-col items-center justify-center text-center py-10 text-xs t-mut gap-2">${icon('info','w-5 h-5 opacity-60')}<span>Wähle links einen Eintrag aus, um vollständige Regeln &amp; Live-Werte zu sehen.</span></aside>`;
    return `<div class="space-y-2.5 min-w-0">${autoSubBar}<div class="st-pwlib-split"><div class="st-pwlib-list" data-pwlib-scroll="list">${listHtml}</div>${inspectorHtml}</div></div>`;
  };

  if(curTab==='basis'){
    const basisPack=allPacks.find(p=>p.isBasisPack||p.id==='basisaktionen');
    if(!basisPack){
      return `<div class="subcard border-dashed py-8 text-center text-xs t-mut flex flex-col items-center gap-2">${icon('star','w-5 h-5 opacity-60')}<span>Kein Basisaktionen-Paket gefunden. Klicke oben auf „Neu laden“.</span></div>`;
    }
    const blocks=(basisPack.powers||[]).map(p=>renderPowerBlock(p,basisPack)).filter(Boolean);
    const pwIds=new Set((basisPack.powers||[]).map(p=>String(p.id||'')));
    const orphanAugs=(basisPack.augments||[]).filter(a=>a&&(!a.parentPowerId||!pwIds.has(String(a.parentPowerId)))&&itemMatchesTier(a)&&itemMatchesQuery(a));
    if(!blocks.length&&!orphanAugs.length){
      return `<div class="subcard border-dashed py-8 text-center text-xs t-mut flex flex-col items-center gap-2">${icon('search','w-5 h-5 opacity-60')}<span>Keine Basisaktionen für diesen Filter gefunden.</span></div>`;
    }
    const visPayload=JSON.stringify(visibleEntries.map(e=>({kind:e.isAug?'augment':'power',id:String(e.it.id||'')})));
    const allVisSel=visibleEntries.length>0&&visibleEntries.every(e=>Boolean(e.isAug?PWLIB.selAugIds?.[String(e.it.id||'')]:PWLIB.selPwIds?.[String(e.it.id||'')]));
    const basisBar=`<div class="st-pwlib-subbar">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        <span class="font-extrabold inline-flex items-center gap-1">${icon('star','w-3.5 h-3.5 text-acc')}<span>Basisaktionen</span></span>
        <span class="t-mut tabular">${visibleEntries.length} / ${(basisPack.powers||[]).length} · 0 SP</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
        ${visibleEntries.length?`<button type="button" data-action="pwlib-select-visible" data-items="${esc(visPayload)}" class="btn py-1 px-2 text-[11px] font-bold inline-flex items-center gap-1">${icon(allVisSel?'close':'check','w-3 h-3')}<span>${allVisSel?'Auswahl aufheben':'Alle wählen'}</span></button>`:''}
        <button type="button" data-action="pwlib-sync-basis" data-mode="skipExisting" ${PWLIB.loading?'disabled':''} data-tip="Ergänzt fehlende kostenlose Basisaktionen auf deinem Bogen" class="btn bg-acc-soft bdr-acc text-acc py-1 px-2 text-[11px] font-bold inline-flex items-center gap-1">${icon('plus','w-3 h-3')}<span>Fehlende ergänzen</span></button>
        <button type="button" data-action="pwlib-sync-basis" data-mode="updateExisting" ${PWLIB.loading?'disabled':''} data-tip="Aktualisiert Texte &amp; Aktionsarten bestehender Basisaktionen" class="btn py-1 px-2 text-[11px] font-bold inline-flex items-center gap-1">${icon('refresh','w-3 h-3')}<span>Texte aktualisieren</span></button>
      </div>
    </div>`;
    return renderSplitLayout(`${blocks.join('')}${orphanAugs.map(a=>renderItemRow(a,basisPack,true)).join('')}`,basisBar);
  }

  if(curTab==='generic'){
    const genPacks=allPacks.filter(p=>p.isGenericPack||p.id==='generische_augmente');
    const allGenEntries=[];
    genPacks.forEach(pk=>{
      (pk.augments||[]).forEach(a=>{
        if(!a) return;
        if(!itemMatchesTier(a)||!itemMatchesGroup(a,pk)||!itemMatchesQuery(a)) return;
        const sec=Array.isArray(pk.sections)?pk.sections.find(s=>s&&s.id===a.sectionId):null;
        const grp=String(a.genericGroup||sec?.name||'Allgemein').trim()||'Allgemein';
        allGenEntries.push({ aug:a, pk, grp });
      });
    });
    const infoBar=`<div class="st-pwlib-subbar">
      <div class="flex items-start gap-2 min-w-0">
        <span class="text-acc shrink-0 mt-0.5">${icon('puzzle','w-3.5 h-3.5')}</span>
        <span class="text-[11px] t-mut leading-snug"><strong class="text-[var(--txt)]">Generische Augmente</strong> brauchen keine spezifische Aktion und landen als freie Augmente im Kräfte-Reiter (nach Spielleiter-Absprache jeder passenden Kraft zuordnen).</span>
      </div>
    </div>`;
    if(!allGenEntries.length){
      return `${infoBar}<div class="subcard border-dashed py-8 mt-2.5 text-center text-xs t-mut flex flex-col items-center gap-2">${icon('search','w-5 h-5 opacity-60')}<span>${genPacks.length?'Keine generischen Augmente für diesen Filter gefunden.':'Noch keine generischen Augmente in der Bibliothek hinterlegt.'}</span></div>`;
    }
    const groups=new Map();
    allGenEntries.forEach(entry=>{
      if(!groups.has(entry.grp)) groups.set(entry.grp,[]);
      groups.get(entry.grp).push(entry);
    });
    const groupedHtml=Array.from(groups.entries()).map(([grp,items])=>{
      const conds=[...new Set(items.map(x=>String(x.aug.genericCond||'').trim()).filter(Boolean))];
      return `<section class="space-y-1.5">
        <div class="flex flex-wrap items-center gap-1.5 px-1 pt-1">
          <h4 class="text-[11px] font-black uppercase tracking-wider text-acc">${esc(grp)}</h4>
          <span class="st-pwlib-tag tabular">${items.length}</span>
          ${conds.length===1?`<span class="text-[11px] t-mut truncate">· ${esc(conds[0])}</span>`:''}
        </div>
        <div class="space-y-1.5">${items.map(({aug,pk})=>renderItemRow(aug,pk,true,{isGeneric:true})).join('')}</div>
      </section>`;
    }).join('');
    return `<div class="space-y-2.5">${infoBar}${renderSplitLayout(groupedHtml)}</div>`;
  }

  // curTab === 'packs'
  const otherPacks=allPacks.filter(p=>!p.isBasisPack&&p.id!=='basisaktionen'&&!p.isGenericPack&&p.id!=='generische_augmente');
  if(!otherPacks.length){
    return `<div class="subcard border-dashed py-10 px-4 text-center space-y-2">
      <div class="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[var(--st-subtle)] border bdr-line t-mut">${icon('package','w-4 h-4')}</div>
      <div class="text-xs font-extrabold">Keine zusätzlichen Kräfte-Pakete vorhanden</div>
      <p class="text-[11px] t-mut max-w-md mx-auto">Basisaktionen und generische Augmente findest du in den eigenen Tabs. Eigene <code>.json</code>-Pakete kannst du im Tab <strong>Lokal</strong> importieren.</p>
      <button type="button" data-action="pwlib-tab" data-tab="local" class="btn py-1 px-3 text-xs font-bold inline-flex items-center gap-1.5">${icon('upload','w-3.5 h-3.5')}<span>Zum Tab Lokal</span></button>
    </div>`;
  }
  const renderedPacks=otherPacks.map(pk=>{
    const pws=Array.isArray(pk.powers)?pk.powers:[];
    const augs=Array.isArray(pk.augments)?pk.augments:[];
    const pwIds=new Set(pws.map(p=>String(p.id||'')));
    const blocksHtml=pws.map(p=>renderPowerBlock(p,pk)).filter(Boolean).join('');
    const looseAugs=augs.filter(a=>a&&(!a.parentPowerId||!pwIds.has(String(a.parentPowerId)))&&itemMatchesTier(a)&&itemMatchesQuery(a));
    const looseAugsHtml=looseAugs.map(a=>renderItemRow(a,pk,true)).filter(Boolean).join('');
    if((q||fTier)&&!blocksHtml&&!looseAugsHtml&&!String(pk.name||'').toLowerCase().includes(q)) return '';
    const isPackOpen=isNodeOpen(openPacks,pk.id,otherPacks.length<=4||Boolean(q));
    return `<div class="rounded-xl border bdr-line bg-[var(--surf)] overflow-hidden min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[var(--surf2)]/70">
        <button type="button" data-action="pwlib-select-pack" data-id="${esc(pk.id)}" data-open="${isPackOpen?'1':'0'}" class="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer">
          <span class="t-mut shrink-0">${icon(isPackOpen?'chevronDown':'chevronRight','w-3.5 h-3.5')}</span>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-extrabold text-xs sm:text-sm break-words">${esc(pk.name)}</span>
              <span class="st-pwlib-tag">${esc(pk.category||'Allgemein')}</span>
              <span class="text-[10px] t-mut tabular">${pws.length} ${pws.length===1?'Kraft':'Kräfte'}${augs.length?` · ${augs.length} Augm.`:''}</span>
            </div>
            ${pk.description?`<div class="text-[11px] t-mut truncate">${esc(pk.description)}</div>`:''}
          </div>
        </button>
        <button type="button" data-action="pwlib-import-pack" data-id="${esc(pk.id)}" class="btn py-1 px-2.5 text-[11px] font-bold bg-acc-soft bdr-acc text-acc shrink-0 inline-flex items-center gap-1">${icon('download','w-3 h-3')}<span>Ganzes Paket</span></button>
      </div>
      ${isPackOpen?`<div class="p-2.5 space-y-2 border-t bdr-line">${blocksHtml}${looseAugsHtml}${!blocksHtml&&!looseAugsHtml?'<div class="text-xs t-mut text-center py-3">Keine passenden Einträge in diesem Paket.</div>':''}</div>`:''}
    </div>`;
  }).filter(Boolean);

  if(!renderedPacks.length){
    return `<div class="subcard border-dashed py-8 text-center text-xs t-mut flex flex-col items-center gap-2">${icon('search','w-5 h-5 opacity-60')}<span>Keine Kräfte-Pakete für diesen Filter gefunden.</span></div>`;
  }
  return renderSplitLayout(`<div class="space-y-2.5">${renderedPacks.join('')}</div>`);
}

export function buildAdminDraftPack(){
  const srcVal=String(PWLIB.adminSrc||'all');
  const isSec=srcVal.startsWith('sec:');
  const secId=isSec?srcVal.slice(4):'';
  const isBasis=Boolean(PWLIB.adminIsBasis);
  const packOpts={
    mode:isSec?'section':'all',
    sectionId:secId,
    name:String(PWLIB.adminName||'').trim(),
    category:String(PWLIB.adminCat||'Allgemein').trim()||'Allgemein',
    description:String(PWLIB.adminDesc||'').trim(),
    isBasisPack:isBasis
  };
  if(isBasis) packOpts.packId='basisaktionen';
  return buildPowerExportPack(packOpts);
}

export function getImgMenuContext(kindOverride,idOverride){
  const kind=String(kindOverride!==undefined?kindOverride:(UI.imgTargetKind||(UI.modal==='avatar'?'avatar':'')));
  const id=String(idOverride!==undefined?idOverride:(UI.imgTargetId||''));
  if(kind==='avatar'){
    const altForm=isAlternateFormActive(S)?getActiveForm(S):null;
    const title=altForm?`🖼️ Charakterbild (${altForm.icon||'🦋'} ${altForm.name})`:'🖼️ Charakterbild';
    const sub=altForm
      ?`Bild für Form „${altForm.name}“ hochladen/ändern, vergrößern, entfernen oder zwischen Formbildern wechseln.`
      :'Profilbild hochladen/ändern, per Drag &amp; Drop ersetzen, vergrößern oder entfernen.';
    return {kind,id:'',title,subtitle:sub,url:S.profile.avatar||'',fileInputId:'fileAvatar',maxDim:240,quality:0.85,canEdit:!CLOUD.viewingRemote,caption:altForm?`${S.profile.name||'Charakter'} (${altForm.name})`:(S.profile.name||''),isWide:false};
  }
  if(kind==='formAvatar'){
    const fs=ensureSheetFormsReady(S);
    const form=fs.items.find(f=>f&&f.id===id);
    if(!form) return null;
    const url=form.isBase?String(form.avatar||''):(form.useOwnAvatar?String(form.avatar||''):'');
    return {kind,id:form.id,title:`🖼️ Form-Bild: ${form.icon||'🦋'} ${form.name}`,subtitle:form.isBase?'Portrait der Grundform hochladen/ändern, vergrößern oder entfernen.':'Eigenes Portrait für diese Form hochladen/ändern (oder entfernen, um wieder das Grundform-Bild zu nutzen).',url,fileInputId:'fileAvatar',maxDim:240,quality:0.85,canEdit:!CLOUD.viewingRemote,caption:`${S.profile.name||'Charakter'} – ${form.name}`,isWide:false};
  }
  if(kind==='lobbyLogo'){
    return {kind,id:'',title:'🏰 Lobby-Bild',subtitle:CLOUD.isAdmin?'👑 Admin: Lobby-Logo für alle ändern, vergrößern oder entfernen.':'Aktuelles Lobby-Bild',url:CLOUD.registry?.lobbyLogo||'',fileInputId:'fileLobbyLogo',maxDim:256,quality:0.82,canEdit:Boolean(CLOUD.isAdmin),caption:'Scherbensturm – Lobby',isWide:false};
  }
  if(kind==='campImg'){
    const cid=id||CLOUD.activeCampaignId;
    const camp=getCampaigns().find(x=>x.id===cid);
    const canEd=Boolean(CLOUD.isAdmin||canManageCampaign(cid));
    return {kind,id:cid,title:`🗺️ Kampagnenbild${camp?.name?`: ${camp.name}`:''}`,subtitle:canEd?'Kampagnenbild hochladen/ändern, vergrößern oder entfernen (wird mit der Lobby synchronisiert).':'Aktuelles Kampagnenbild',url:camp?.img||'',fileInputId:'fileCampImg',maxDim:480,quality:0.82,canEdit:canEd,caption:camp?.name||'',isWide:false};
  }
  if(kind==='userAvatar'){
    const targetKey=findUserKeyByName(id||UI.profileUser||CLOUD.currentUser)||findUserKeyById(id||UI.profileUser||CLOUD.currentUser);
    if(!targetKey) return null;
    const canEdit=Boolean(targetKey&&canViewUserProfile(targetKey));
    return {kind,id:targetKey,title:'🖼️ Profilbild: '+targetKey,subtitle:canEdit?'Benutzer-Profilbild hochladen/ändern, per Drag &amp; Drop ersetzen, vergrößern oder entfernen (kompakt gespeichert).':'Aktuelles Benutzer-Profilbild',url:getUserAvatar(targetKey),fileInputId:'fileUserAvatar',maxDim:160,quality:0.80,canEdit,caption:targetKey,isWide:false};
  }
  if(['weapon','ammo','armor','inv'].includes(kind)){
    const k={weapon:'weapons',armor:'armors',ammo:'ammos',inv:'inventory'}[kind];
    const lbl={weapon:'Waffenbild',ammo:'Munitionsbild',armor:'Rüstungsbild',inv:'Inventarbild'}[kind];
    const it=(S[k]||[]).find(x=>x.id===id);
    if(!it) return null;
    return {kind,id,title:`🖼️ ${lbl}${it.name?`: ${it.name}`:''}`,subtitle:!CLOUD.viewingRemote?'Gegenstandsbild hochladen/ändern, in Großansicht öffnen oder entfernen.':'Nur Ansicht – Gegenstandsbild',url:it.img||'',fileInputId:'fileItemImg',maxDim:320,quality:0.82,canEdit:!CLOUD.viewingRemote,caption:it.name||lbl,isWide:false};
  }
  if(kind==='bio'){
    const im=id?(S.bioImages||[]).find(x=>x.id===id):null;
    return {kind,id:im?im.id:'',title:im?`🖼️ Aussehen-Bild${im.caption?`: ${im.caption}`:''}`:'🖼️ Aussehen-Bild importieren',subtitle:!CLOUD.viewingRemote?(im?'Galeriebild ersetzen, in Großansicht ansehen oder entfernen (1:1 Ansicht).':'Neues Bild für die Aussehen-Galerie per Klick oder Drag &amp; Drop importieren.'):'Nur Ansicht – Galeriebild',url:im?.url||'',fileInputId:'fileBioImg',maxDim:720,quality:0.82,canEdit:!CLOUD.viewingRemote,caption:im?.caption||'',isWide:false};
  }
  if(kind==='bg'){
    const isLob=UI.inLobby||UI.inHome||S.appearance.editScope==='lobby';
    const scLbl=isLob?'Lobby':(S.appearance.mode==='perTab'?(TABS.find(t=>t.id===S.appearance.editScope)?.l||'Reiter'):'Alle Reiter');
    return {kind,id:'',title:`🖼️ Hintergrundbild (${scLbl})`,subtitle:(isLob||!CLOUD.viewingRemote)?'Hintergrundbild hochladen/ändern, in Großansicht ansehen oder entfernen.':'Nur Ansicht – Hintergrundbild',url:getEditStyleSlot().bg||'',fileInputId:'fileBg',maxDim:1400,quality:0.78,canEdit:Boolean(isLob||!CLOUD.viewingRemote),caption:`Hintergrund (${scLbl})`,isWide:true};
  }
  return null;
}
export function openImgMenu(kind,id='',returnModal=''){
  UI.imgTargetKind=String(kind||'');
  UI.imgTargetId=String(id||'');
  UI.imgReturnModal=String(returnModal||'');
  const ctx=getImgMenuContext();
  if(!ctx||(!ctx.canEdit&&!ctx.url)) return;
  UI.imgZoomOpen=!ctx.canEdit&&Boolean(ctx.url);
  UI.modal='imgMenu';
  renderModal();
}
export function applyImgUrlForContext(ctx,url,fromDrop=false){
  if(!ctx||!ctx.canEdit||!url) return;
  const cleanUrl=safeImgUrl(url);
  if(!cleanUrl){toast('⚠️ Bild-URL ist ungültig oder nicht erlaubt.');return;}
  url=cleanUrl;
  const dSfx=fromDrop?' per Drag & Drop':'';
  if(ctx.kind==='avatar'){
    S.profile.avatar=url;
    if(S.forms?.enabled){
      const af=getActiveForm(S);
      if(af){
        af.avatar=url;
        if(!af.isBase) af.useOwnAvatar=true;
      }
      syncActiveFormSnapshot(S);
    }
    renderHeader(); save(); toast(`Profilbild${dSfx} gespeichert`);
  }else if(ctx.kind==='formAvatar'){
    const fs=ensureSheetFormsReady(S);
    const form=fs.items.find(f=>f&&f.id===ctx.id);
    if(form){
      form.avatar=url;
      form.useOwnAvatar=true;
      if(fs.activeFormId===form.id){
        S.profile.avatar=url;
      }else if(form.isBase){
        const af=getActiveForm(S);
        if(af&&!af.isBase&&!af.useOwnAvatar) S.profile.avatar=url;
      }
      renderHeader(); save(); toast(`Form-Bild für „${form.name}“${dSfx} gespeichert`);
    }
  }else if(ctx.kind==='lobbyLogo'){
    CLOUD.registry.lobbyLogo=url; saveRegistryLocal(); renderHeader(); hooks.renderMain?.(); syncCloudRegistry(true); toast(`🖼️ Lobby-Bild${dSfx} für alle aktualisiert!`);
  }else if(ctx.kind==='campImg'){
    const camp=getCampaigns().find(c=>c.id===(ctx.id||CLOUD.activeCampaignId));
    if(camp){camp.img=url; saveRegistryLocal(); hooks.renderMain?.(); syncCloudRegistry(true); toast(`🖼️ Kampagnenbild${dSfx} gespeichert!`);}
  }else if(ctx.kind==='userAvatar'){
    const key=findUserKeyByName(ctx.id)||findUserKeyById(ctx.id);
    if(!key||!canViewUserProfile(key)||!CLOUD.registry?.users?.[key]||CLOUD.registry.users[key]._deleted) return;
    CLOUD.registry.users[key].avatar=url;
    saveRegistryLocal();
    syncCloudRegistry(true);
    renderHeader();
    hooks.renderMain?.();
    renderModal();
    toast(`🖼️ Profilbild für „${key}“${dSfx} gespeichert!`);
    return;
  }else if(['weapon','ammo','armor','inv'].includes(ctx.kind)){
    const k={weapon:'weapons',armor:'armors',ammo:'ammos',inv:'inventory'}[ctx.kind], it=(S[k]||[]).find(x=>x.id===ctx.id);
    if(it){
      it.img=url;
      if(ctx.kind==='inv'&&it.linkedEq){const src=findEqItem(it.linkedEq.kind,it.linkedEq.id);if(src)src.img=url;}
      syncEquipmentToInventory(S);
      hooks.renderMain?.(); save(); toast(`Gegenstandsbild${dSfx} gespeichert`);
    }
  }else if(ctx.kind==='bio'){
    const ex=ctx.id?(S.bioImages||[]).find(x=>x.id===ctx.id):null;
    if(ex){ex.url=url; hooks.renderMain?.(); save(); toast(`Aussehen-Bild${dSfx} aktualisiert`);}
    else{const nid=uid(); S.bioImages.push({id:nid,url,caption:''}); UI.imgTargetId=nid; if(UI.tab5)UI.tab5.bioGallery=false; hooks.renderMain?.(); save(); toast(`Aussehen-Bild${dSfx} importiert`);}
  }else if(ctx.kind==='bg'){
    const applyBgFinal=(finalUrl,wasComp)=>{
      getEditStyleSlot().bg=finalUrl;
      applyTheme();
      persistCurrentThemeChange({scope:'auto'});
      if(!UI.inLobby) save();
      if(UI.modal==='imgMenu'||UI.modal==='avatar'||UI.modal==='settings'||UI.modal==='adminPanel') renderModal();
      if(wasComp) toast(`Hintergrund${dSfx} fürs Profil komprimiert & gespeichert`);
      else if(!CLOUD.currentUser||!isOversizedBgDataUrl(finalUrl)) toast(`Hintergrund${dSfx} gespeichert`);
    };
    if(CLOUD.currentUser&&isOversizedBgDataUrl(url)){
      compressBgDataUrlForProfile(url,THEME_BG_SYNC_LIMIT,(compUrl,wasComp)=>applyBgFinal(compUrl,wasComp));
    }else{
      applyBgFinal(url,false);
    }
    return;
  }
  if(UI.modal==='imgMenu'||UI.modal==='avatar'||UI.modal==='settings'||UI.modal==='adminPanel'||UI.modal==='forms') renderModal();
}
export function applyImgFileForCurrentTarget(file,fromDrop=false){
  const ctx=getImgMenuContext();
  if(!ctx||!ctx.canEdit) return;
  if(!file||!file.type.startsWith('image/')){toast('Bitte eine gültige Bilddatei auswählen oder hineinziehen.');return;}
  compressImg(file,ctx.maxDim,ctx.quality,url=>applyImgUrlForContext(ctx,url,fromDrop));
}
export function removeImgForCurrentTarget(){
  const ctx=getImgMenuContext();
  if(!ctx||!ctx.canEdit||!ctx.url) return;
  if(ctx.kind==='avatar'){
    if(S.forms?.enabled&&isAlternateFormActive(S)){
      const af=getActiveForm(S), bf=getBaseForm(S);
      if(af){af.avatar=''; af.useOwnAvatar=false;}
      S.profile.avatar=String(bf?.avatar||'');
      syncActiveFormSnapshot(S);
      renderHeader(); save(); toast('🗑️ Eigenes Form-Bild entfernt (nutzt wieder Grundform-Bild)');
    }else{
      S.profile.avatar='';
      if(S.forms?.enabled){const bf=getBaseForm(S); if(bf) bf.avatar='';}
      renderHeader(); save(); toast('🗑️ Profilbild entfernt');
    }
  }else if(ctx.kind==='formAvatar'){
    const fs=ensureSheetFormsReady(S);
    const form=fs.items.find(f=>f&&f.id===ctx.id);
    if(form){
      form.avatar='';
      if(!form.isBase) form.useOwnAvatar=false;
      const bf=getBaseForm(S);
      if(fs.activeFormId===form.id){
        S.profile.avatar=form.isBase?'':String(bf?.avatar||'');
      }else if(form.isBase){
        const af=getActiveForm(S);
        if(af&&!af.isBase&&!af.useOwnAvatar) S.profile.avatar='';
      }
      renderHeader(); save(); toast(`🗑️ Bild für „${form.name}“ entfernt.`);
    }
  }else if(ctx.kind==='lobbyLogo'){
    CLOUD.registry.lobbyLogo=''; saveRegistryLocal(); renderHeader(); hooks.renderMain?.(); syncCloudRegistry(true); toast('🗑️ Lobby-Bild entfernt.');
  }else if(ctx.kind==='campImg'){
    const camp=getCampaigns().find(c=>c.id===(ctx.id||CLOUD.activeCampaignId));
    if(camp){camp.img=''; saveRegistryLocal(); hooks.renderMain?.(); syncCloudRegistry(true); toast('🗑️ Kampagnenbild entfernt.');}
  }else if(ctx.kind==='userAvatar'){
    const key=findUserKeyByName(ctx.id)||findUserKeyById(ctx.id);
    if(key&&canViewUserProfile(key)&&CLOUD.registry?.users?.[key]&&!CLOUD.registry.users[key]._deleted){
      CLOUD.registry.users[key].avatar='';
      saveRegistryLocal();
      syncCloudRegistry(true);
      renderHeader();
      hooks.renderMain?.();
      toast('🗑️ Profilbild entfernt.');
    }
  }else if(['weapon','ammo','armor','inv'].includes(ctx.kind)){
    const k={weapon:'weapons',armor:'armors',ammo:'ammos',inv:'inventory'}[ctx.kind], it=(S[k]||[]).find(x=>x.id===ctx.id);
    if(it){
      it.img='';
      if(ctx.kind==='inv'&&it.linkedEq){const src=findEqItem(it.linkedEq.kind,it.linkedEq.id);if(src)src.img='';}
      syncEquipmentToInventory(S);
      hooks.renderMain?.(); save(); toast('🗑️ Gegenstandsbild entfernt.');
    }
  }else if(ctx.kind==='bio'){
    S.bioImages=S.bioImages.filter(im=>im.id!==ctx.id); hooks.renderMain?.(); save(); toast('🗑️ Aussehen-Bild entfernt.');
  }else if(ctx.kind==='bg'){
    getEditStyleSlot().bg='';
    applyTheme();
    persistCurrentThemeChange({scope:'auto',clearBgSlot:true});
    if(!UI.inLobby) save();
    toast('🗑️ Hintergrundbild entfernt.');
  }
  UI.imgTargetKind=''; UI.imgTargetId='';
  closeActiveModal();
}

export function renderPatchnotesTabHtml(){
  const isAdm=Boolean(CLOUD.isAdmin);
  const entries=Array.isArray(PATCHNOTES.entries)?PATCHNOTES.entries:[];
  const edId=isAdm?PATCHNOTES.editingId:null;
  const d=(edId&&PATCHNOTES.draft)?PATCHNOTES.draft:{id:uid(),title:'',version:'',ts:stamp(),updatedAt:'',intro:'',items:[{id:uid(),heading:'',text:''}]};
  const dItems=Array.isArray(d.items)&&d.items.length?d.items:[{id:uid(),heading:'',text:''}];
  const editorHtml=(isAdm&&edId)?`<div class="subcard p-3.5 space-y-3 border-2 border-amber-400/70 bg-amber-500/10">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
      <div class="text-xs sm:text-sm font-black st-txt-warn flex items-center gap-1.5">
        <span>👑 ${edId==='__new__'?'Neuen Patchnotes-Eintrag erstellen':'Patchnotes-Eintrag bearbeiten'}</span>
      </div>
      <span class="text-[11px] t-mut">Fokus-stabiler Live-Entwurf</span>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
      <div class="sm:col-span-6">
        <label class="font-bold t-mut block mb-1">Titel</label>
        <input type="text" data-pn-field="title" value="${esc(d.title||'')}" placeholder="z.B. Großes Kampagnen- &amp; UI-Update" class="inp w-full font-extrabold"/>
      </div>
      <div class="sm:col-span-2">
        <label class="font-bold t-mut block mb-1">Version (optional)</label>
        <input type="text" data-pn-field="version" value="${esc(d.version||'')}" placeholder="z.B. v2.4" class="inp w-full font-bold tabular"/>
      </div>
      <div class="sm:col-span-4">
        <label class="font-bold t-mut block mb-1">Zeitstempel</label>
        <div class="flex items-center gap-1.5">
          <input type="text" data-pn-field="ts" value="${esc(d.ts||stamp())}" placeholder="TT.MM.JJJJ, HH:MM" class="inp flex-1 min-w-0 font-semibold tabular"/>
          <button type="button" data-action="pn-set-now" data-tip="Aktuelles Datum &amp; Uhrzeit eintragen" class="btn py-1 px-2 text-xs shrink-0">🕒 Jetzt</button>
        </div>
      </div>
      <div class="sm:col-span-12 rtf-wrap">
        <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1">
          <label class="font-bold t-mut">Kurze Einleitung (optional)</label>
          ${renderRtfToolbarHtml(true)}
        </div>
        <div contenteditable="true" data-pn-field="intro" data-pn-boxh="intro" data-ph="Kurze Zusammenfassung oder Kontext zum Update..." class="inp w-full autogrow rtf-box text-xs leading-relaxed">${toRtfHtml(d.intro||'')}</div>
      </div>
    </div>
    <div class="space-y-2 pt-1">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <label class="text-xs font-extrabold text-acc uppercase tracking-wider">Oberbegriffe &amp; Erklärungen (${dItems.length})</label>
        <button type="button" data-action="pn-item-add" class="btn bg-acc-soft bdr-acc text-acc py-1 px-2.5 text-xs font-extrabold">+ Oberbegriff hinzufügen</button>
      </div>
      <div class="space-y-2">
        ${dItems.map((it,idx)=>`<div class="subcard p-2.5 space-y-2 bg-[var(--st-subtle)] border bdr-line">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 flex-1 min-w-0">
              <span class="px-1.5 py-0.5 rounded bg-acc-soft border bdr-acc text-acc font-black text-[10px] tabular shrink-0">#${idx+1}</span>
              <input type="text" data-pn-item="${idx}:heading" value="${esc(it.heading||'')}" placeholder="Oberbegriff (z.B. Würfelassistent, Neue Kräfte, Bugfixes)..." class="inp flex-1 min-w-0 font-extrabold text-xs"/>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-action="pn-item-move" data-idx="${idx}" data-dir="-1" ${idx===0?'disabled':''} data-tip="Punkt nach oben verschieben" class="btn w-6 h-6 p-0 text-[10px]">▲</button>
              <button type="button" data-action="pn-item-move" data-idx="${idx}" data-dir="1" ${idx===dItems.length-1?'disabled':''} data-tip="Punkt nach unten verschieben" class="btn w-6 h-6 p-0 text-[10px]">▼</button>
              <button type="button" data-action="pn-item-del" data-idx="${idx}" data-tip="Punkt entfernen" class="btn btn-err w-6 h-6 p-0 text-[10px] font-black">✕</button>
            </div>
          </div>
          <div class="rtf-wrap">
            <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1">
              <label class="font-bold t-mut text-[11px]">Erklärung / Details</label>
              ${renderRtfToolbarHtml(true)}
            </div>
            <div contenteditable="true" data-pn-item="${idx}:text" data-pn-boxh="item:${esc(it.id||idx)}" data-ph="Erklärung / Details zu diesem Oberbegriff..." class="inp w-full autogrow rtf-box text-xs leading-relaxed">${toRtfHtml(it.text||'')}</div>
          </div>
        </div>`).join('')}
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t bdr-line">
      <button type="button" data-action="pn-item-add" class="btn py-1 px-2.5 text-xs">+ Oberbegriff hinzufügen</button>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-action="pn-cancel" ${PATCHNOTES.saving?'disabled':''} class="btn py-1.5 px-3 text-xs">Abbrechen</button>
        <button type="button" data-action="pn-save" ${PATCHNOTES.saving?'disabled':''} class="btn btn-ok py-1.5 px-3.5 text-xs font-black">${PATCHNOTES.saving?'⏳ Speichert...':'☁️ Auf Server speichern'}</button>
      </div>
    </div>
  </div>`:'';

  const sortOrder=PATCHNOTES.sortOrder==='asc'?'asc':'desc';
  const sortedEntries=getSortedPatchnoteEntries(entries,sortOrder);
  const newestId=getNewestPatchnoteId(entries);
  const anyCollapsed=sortedEntries.some(e=>isPatchnoteCollapsed(e,newestId,edId));
  const cardsHtml=sortedEntries.length?`<div class="space-y-3">${sortedEntries.map(e=>{
    const items=Array.isArray(e.items)?e.items.filter(it=>it&&(String(it.heading||'').trim()||stripHtml(it.text||'').trim())):[];
    const showUpd=Boolean(e.updatedAt&&e.updatedAt!==e.ts);
    const isDelAsk=isAdm&&PATCHNOTES.confirmDelId===e.id;
    const isCollapsed=isPatchnoteCollapsed(e,newestId,edId);
    return `<div class="subcard p-3.5 ${isCollapsed?'':'space-y-2.5'} border bdr-line hover:border-sky-500/40 transition-colors">
      <div class="flex flex-wrap items-start justify-between gap-2 ${isCollapsed?'':'border-b bdr-line pb-2'}">
        <button type="button" data-action="pn-toggle-collapse" data-id="${esc(e.id)}" aria-expanded="${isCollapsed?'false':'true'}" data-tip="${isCollapsed?'Patchnote ausklappen':'Patchnote einklappen'}" class="flex items-start gap-2 min-w-0 flex-1 text-left cursor-pointer group bg-transparent border-0 p-0">
          <span class="btn w-6 h-6 p-0 text-xs font-black shrink-0 mt-0.5 pointer-events-none">${isCollapsed?'▸':'▾'}</span>
          <div class="space-y-1 min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              ${e.version?`<span class="px-2 py-0.5 rounded-md bg-acc-soft border bdr-acc text-acc font-black text-xs tabular">${esc(e.version)}</span>`:''}
              <h4 class="text-sm sm:text-base font-black tracking-tight break-words group-hover:text-acc transition-colors">${esc(e.title||'Patchnotes')}</h4>
              ${items.length?`<span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--st-subtle)] border bdr-line t-mut tabular shrink-0">${items.length} ${items.length===1?'Punkt':'Punkte'}</span>`:''}
            </div>
            <div class="flex flex-wrap items-center gap-2 text-[11px] t-mut tabular">
              <span>🕒 ${esc(e.ts||'')}</span>
              ${showUpd?`<span>• bearbeitet: ${esc(e.updatedAt)}</span>`:''}
            </div>
          </div>
        </button>
        ${isAdm?`<div class="flex flex-wrap items-center gap-1 shrink-0">
          <button type="button" data-action="pn-edit" data-id="${esc(e.id)}" class="btn py-1 px-2 text-xs font-bold">✎ Bearbeiten</button>
          ${isDelAsk
            ?`<span class="inline-flex items-center gap-1"><button type="button" data-action="pn-confirm-del" data-id="${esc(e.id)}" class="btn bg-rose-600 text-white border-rose-600 py-1 px-2 text-[11px] font-black">Löschen? (2/2)</button><button type="button" data-action="pn-cancel-del" class="btn py-1 px-1.5 text-[11px]">✕</button></span>`
            :`<button type="button" data-action="pn-ask-del" data-id="${esc(e.id)}" data-tip="Eintrag löschen (2-Stufen)" class="btn btn-err py-1 px-2 text-xs">🗑️</button>`}
        </div>`:''}
      </div>
      ${!isCollapsed?`${stripHtml(e.intro||'').trim()?`<div class="text-xs t-mut leading-relaxed rtf-box cursor-auto">${toRtfHtml(e.intro)}</div>`:''}
      ${items.length?`<div class="space-y-2 pt-0.5">${items.map(it=>`<div class="p-2.5 rounded-lg bg-[var(--st-subtle)] border bdr-line space-y-1">
        ${String(it.heading||'').trim()?`<div class="font-extrabold text-xs sm:text-sm text-acc break-words">${esc(it.heading)}</div>`:''}
        ${stripHtml(it.text||'').trim()?`<div class="text-xs leading-relaxed rtf-box cursor-auto">${toRtfHtml(it.text)}</div>`:''}
      </div>`).join('')}</div>`:''}`:''}
    </div>`;
  }).join('')}</div>`:`<div class="subcard border-dashed py-8 px-4 text-center text-xs t-mut">${PATCHNOTES.loading?'⏳ Patchnotes werden vom Server geladen...':'Noch keine Patchnotes hinterlegt.'}</div>`;

  return `<div class="space-y-3.5">
    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b bdr-line">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-sm sm:text-base font-black text-acc">📋 Patchnotes &amp; Änderungen</h3>
        <span class="pill cursor-default text-[10px] py-0.5 px-2 tabular">${entries.length} ${entries.length===1?'Eintrag':'Einträge'}</span>
        ${PATCHNOTES.lastLoadedTs?`<span class="text-[11px] t-mut tabular">Stand: ${esc(PATCHNOTES.lastLoadedTs)}</span>`:''}
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="pn-toggle-sort" data-tip="Sortierung nach Datum umschalten" class="btn py-1 px-2.5 text-xs font-bold">${sortOrder==='asc'?'↑ Älteste zuerst':'↓ Neueste zuerst'}</button>
        ${sortedEntries.length?`<button type="button" data-action="pn-toggle-all-collapse" data-tip="${anyCollapsed?'Alle Patchnotes ausklappen':'Alle Patchnotes einklappen'}" class="btn py-1 px-2.5 text-xs font-bold">${anyCollapsed?'▾ Alle ausklappen':'▸ Alle einklappen'}</button>`:''}
        <button type="button" data-action="pn-refresh" ${PATCHNOTES.loading?'disabled':''} class="btn py-1 px-2.5 text-xs font-bold">${PATCHNOTES.loading?'⏳ Lädt...':'🔄 Aktualisieren'}</button>
        ${isAdm?`<button type="button" data-action="pn-new" class="btn btn-pri py-1 px-2.5 text-xs font-extrabold">+ Neuer Eintrag</button>`:''}
      </div>
    </div>
    ${PATCHNOTES.error?`<div class="p-2.5 rounded-xl border border-amber-400/50 bg-amber-500/15 st-txt-warn text-xs font-semibold">${esc(PATCHNOTES.error)}</div>`:''}
    ${editorHtml}
    ${cardsHtml}
  </div>`;
}
export function buildAdminAllCharsModel({ ownerFilterOverride = null, ignoreFilters = false } = {}){
  const activeList=Array.isArray(CLOUD.list)?CLOUD.list:[];
  const archivedList=Array.isArray(CLOUD.archivedList)?CLOUD.archivedList:[];
  const trashedList=Array.isArray(CLOUD.trashedList)?CLOUD.trashedList:[];
  const allCamps=getCampaigns();
  const campNameMap=new Map(allCamps.map(c=>[c.id,c.id==='default'?(c.name||'Ohne Kampagne / Allgemein'):(c.name||'Kampagne')]));
  const byId=new Map();
  const pushEntry=(ch,source)=>{
    if(!ch||!ch.id) return;
    const id=String(ch.id).trim();
    if(!id||byId.has(id)) return;
    const isArchived=source==='archived';
    const isTrashed=source==='trashed';
    const isEnemy=Boolean(ch.sheetType==='enemy'||(!isArchived&&!isTrashed&&isEnemySheet(id)));
    const owner=isArchived||isTrashed?String(ch.owner||'').trim():String(getCharOwner(id)||ch.owner||'').trim();
    const rawCamp=isArchived||isTrashed?String(ch.campaignId||'default').trim()||'default':String(getCharCampaignId(id)||ch.campaignId||'default').trim()||'default';
    const lobbyVisible=!isArchived&&!isTrashed&&!isEnemy&&isCharLobbyVisible(id);
    const status=isTrashed?'trashed':(isArchived?'archived':(isEnemy?'npc':(lobbyVisible?'lobby':'home')));
    const campName=campNameMap.get(rawCamp)||(rawCamp==='default'?'Allgemein':rawCamp);
    byId.set(id,{
      id,
      raw:ch,
      name:String(ch.name||'').trim()||(isEnemy?'Unbenannter NSC':'Unbenannter Held'),
      ancestry:String(ch.ancestry||'').trim(),
      concept:String(ch.concept||'').trim(),
      avatar:String(ch.avatar||''),
      level:Math.max(1,toInt(ch.level,1)),
      lpCurrent:ch.lpCurrent??8,
      lpMax:ch.lpMax??8,
      mlpCurrent:ch.mlpCurrent??8,
      mlpMax:ch.mlpMax??8,
      owner,
      campaignId:rawCamp,
      campName,
      isEnemy,
      isArchived,
      isTrashed,
      lobbyVisible,
      status,
      enemyIsActive:Boolean(ch.enemyMeta?.isEnemy),
      archivedAt:String(ch.archivedAt||''),
      archivedBy:String(ch.archivedBy||''),
      trashedAt:String(ch.trashedAt||''),
      trashedBy:String(ch.trashedBy||'')
    });
  };
  activeList.forEach(ch=>pushEntry(ch,'active'));
  archivedList.forEach(ch=>pushEntry(ch,'archived'));
  trashedList.forEach(ch=>pushEntry(ch,'trashed'));

  const allEntries=[...byId.values()].sort((a,b)=>a.name.localeCompare(b.name,'de'));
  const heroesAll=allEntries.filter(e=>!e.isEnemy);
  const npcsAll=allEntries.filter(e=>e.isEnemy);

  const counts={
    total:allEntries.length,
    heroesTotal:heroesAll.length,
    npcCount:npcsAll.length,
    lobbyCount:heroesAll.filter(e=>e.status==='lobby').length,
    homeCount:heroesAll.filter(e=>e.status==='home').length,
    archivedCount:allEntries.filter(e=>e.isArchived).length,
    trashedCount:allEntries.filter(e=>e.isTrashed).length,
    archivedHeroesCount:heroesAll.filter(e=>e.isArchived).length,
    trashedHeroesCount:heroesAll.filter(e=>e.isTrashed).length
  };

  const ownerSet=new Set();
  Object.keys(CLOUD.registry?.users||{}).forEach(k=>{if(k&&!CLOUD.registry.users[k]?._deleted)ownerSet.add(k);});
  allEntries.forEach(e=>{if(e.owner)ownerSet.add(e.owner);});
  const ownerOptions=[...ownerSet].sort((a,b)=>a.localeCompare(b,'de'));
  const hasUnowned=allEntries.some(e=>!e.owner);

  const typeFlt=ignoreFilters?'all':(CLOUD.adminCharType||'heroes');
  const statusFlt=ignoreFilters?'all':(CLOUD.adminCharStatus||'all');
  const ownerFlt=ownerFilterOverride!==null?String(ownerFilterOverride):(ignoreFilters?'':String(CLOUD.adminCharOwner||''));
  const campFlt=ignoreFilters?'':String(CLOUD.adminCharCamp||'');
  const searchQ=ignoreFilters?'':String(CLOUD.adminCharSearch||'').trim().toLowerCase();

  const filtered=allEntries.filter(e=>{
    if(typeFlt==='heroes'&&e.isEnemy) return false;
    if(typeFlt==='enemies'&&!e.isEnemy) return false;
    if(statusFlt==='lobby'&&e.status!=='lobby') return false;
    if(statusFlt==='home'&&e.status!=='home') return false;
    if(statusFlt==='archived'&&!e.isArchived) return false;
    if(statusFlt==='trashed'&&!e.isTrashed) return false;
    if(ownerFlt==='__unowned__'&&e.owner) return false;
    if(ownerFlt&&ownerFlt!=='__unowned__'&&e.owner.toLowerCase()!==ownerFlt.toLowerCase()) return false;
    if(campFlt&&e.campaignId!==campFlt) return false;
    if(searchQ){
      const hay=[e.name,e.ancestry,e.concept,e.owner,e.campName,e.id].filter(Boolean).join(' ').toLowerCase();
      if(!hay.includes(searchQ)) return false;
    }
    return true;
  });

  return {allEntries,filtered,counts,ownerOptions,hasUnowned,campNameMap,allCamps,typeFlt,statusFlt,ownerFlt,campFlt,searchQ};
}

export function renderAdminCharRowHtml(entry,{compact=false}={}){
  const e=entry;
  const init=String(e.name||'H').trim().slice(0,2).toUpperCase();
  const isTrashAsk=CLOUD.confirmAdminTrashCharId===e.id;
  const isPermAsk=CLOUD.confirmPermDelTrashId===e.id;
  const metaParts=[`St. ${e.level}`,e.ancestry,e.concept].filter(Boolean).join(' · ');
  const rowCls=e.isTrashed
    ?'bg-rose-500/5 border-rose-400/45'
    :(e.isArchived?'bg-amber-500/10 border-amber-400/35':'bg-[var(--st-subtle)] bdr-line');
  const statusChip=e.isTrashed
    ?`<span class="st-chip border-rose-400/50 bg-rose-500/20 st-txt-danger shrink-0">${icon('trash','w-3 h-3')}<span>Papierkorb</span></span>`
    :(e.isArchived
      ?`<span class="st-chip is-warn shrink-0">${icon('archive','w-3 h-3')}<span>Archiviert</span></span>`
      :(e.isEnemy
        ?`<span class="st-chip is-npc shrink-0">${e.enemyIsActive?'NSC':'Vorlage'}</span>`
        :(e.lobbyVisible
          ?`<span class="st-chip is-ok shrink-0">${icon('eye','w-3 h-3')}<span>Lobby</span></span>`
          :`<span class="st-chip is-info shrink-0">${icon('home','w-3 h-3')}<span>Startseite · Privat</span></span>`)));
  const ownerHtml=e.owner
    ?(!compact?`<button type="button" data-action="open-user-profile" data-user="${esc(e.owner)}" class="st-chip hover:underline cursor-pointer max-w-[140px]">${icon('user','w-3 h-3')}<span class="truncate">${esc(e.owner)}</span></button>`:`<span class="st-chip max-w-[140px]">${icon('user','w-3 h-3')}<span class="truncate">${esc(e.owner)}</span></span>`)
    :`<span class="st-chip">Frei</span>`;
  const subStamp=e.isTrashed
    ?(e.trashedAt?` • ${esc(e.trashedAt)}${e.trashedBy?` (${esc(e.trashedBy)})`:''}`:'')
    :(e.isArchived&&e.archivedAt?` • ${esc(e.archivedAt)}${e.archivedBy?` (${esc(e.archivedBy)})`:''}`:'');

  let actsHtml='';
  if(e.isTrashed){
    actsHtml=`<a href="?char=${encodeURIComponent(e.id)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(e.id)}" class="btn py-1 px-2 text-[11px] font-semibold">${icon('eye','w-3.5 h-3.5')}<span>Ansehen</span></a>
      <button type="button" data-action="admin-restore-trash" data-id="${esc(e.id)}" class="btn btn-ok py-1 px-2 text-[11px] font-bold">${icon('rotateCcw','w-3 h-3')}<span>Wiederherstellen</span></button>
      <button type="button" data-action="admin-archive-char" data-id="${esc(e.id)}" class="btn py-1 px-2 text-[11px] font-semibold border-amber-400/50 bg-amber-500/15 st-txt-warn">${icon('archive','w-3 h-3')}<span>Ins Archiv</span></button>
      ${isPermAsk
        ?`<button type="button" data-action="admin-confirm-perm-del-trash" data-id="${esc(e.id)}" class="btn bg-rose-600 text-white border-rose-500 py-1 px-2 text-[11px] font-black">Endgültig? (2/2)</button><button type="button" data-action="admin-cancel-perm-del-trash" class="btn py-1 px-2 text-[11px]">✕</button>`
        :`<button type="button" data-action="admin-ask-perm-del-trash" data-id="${esc(e.id)}" class="btn btn-err py-1 px-2 text-[11px] font-semibold">${icon('trash','w-3 h-3')}<span>Permanent</span></button>`}`;
  }else if(e.isArchived){
    actsHtml=`<a href="?char=${encodeURIComponent(e.id)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(e.id)}" class="btn py-1 px-2 text-[11px] font-semibold">${icon('eye','w-3.5 h-3.5')}<span>Ansehen</span></a>
      <a href="?char=${encodeURIComponent(e.id)}" data-action="cloud-edit-char" data-id="${esc(e.id)}" class="btn btn-pri py-1 px-2 text-[11px] font-semibold">${icon('edit','w-3 h-3')}<span>Bearbeiten</span></a>
      <button type="button" data-action="admin-unarchive-char" data-id="${esc(e.id)}" class="btn btn-ok py-1 px-2 text-[11px] font-bold">${icon('rotateCcw','w-3 h-3')}<span>Wiederherstellen</span></button>
      ${!e.isEnemy?`<button type="button" data-action="admin-unarchive-char-home" data-id="${esc(e.id)}" data-tip="Aus dem Archiv privat auf die Startseite des Besitzers wiederherstellen" class="btn py-1 px-2 text-[11px] font-semibold">${icon('home','w-3 h-3')}<span>→ Startseite</span></button>`:''}
      ${!e.isEnemy?`<button type="button" data-action="admin-pick-char-camp" data-id="${esc(e.id)}" class="btn py-1 px-2 text-[11px] font-semibold">${icon('campaigns','w-3 h-3')}<span>Kampagne</span></button>
      <button type="button" data-action="admin-pick-char-owner" data-id="${esc(e.id)}" class="btn py-1 px-2 text-[11px] font-semibold">${icon('user','w-3 h-3')}<span>Besitzer</span></button>`:''}
      <button type="button" data-action="export-cloud-char" data-id="${esc(e.id)}" aria-label="Exportieren" data-tip="Als JSON exportieren" class="btn py-1 px-2 text-[11px]">${icon('download','w-3 h-3')}</button>
      ${isTrashAsk
        ?`<button type="button" data-action="admin-trash-char-confirm" data-id="${esc(e.id)}" class="btn bg-rose-600 text-white border-rose-500 py-1 px-2 text-[11px] font-black">Papierkorb? (2/2)</button><button type="button" data-action="admin-trash-char-cancel" class="btn py-1 px-2 text-[11px]">✕</button>`
        :`<button type="button" data-action="admin-trash-char-ask" data-id="${esc(e.id)}" aria-label="In Papierkorb" data-tip="In den Admin-Papierkorb verschieben" class="btn btn-err py-1 px-2 text-[11px] font-semibold">${icon('trash','w-3 h-3')}</button>`}`;
  }else{
    actsHtml=`<a href="?char=${encodeURIComponent(e.id)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(e.id)}" class="btn py-1 px-2 text-[11px] font-semibold">${icon('eye','w-3.5 h-3.5')}<span>Ansehen</span></a>
      <a href="?char=${encodeURIComponent(e.id)}" data-action="cloud-edit-char" data-id="${esc(e.id)}" class="btn btn-pri py-1 px-2 text-[11px] font-semibold">${icon('edit','w-3 h-3')}<span>Bearbeiten</span></a>
      ${!e.isEnemy?`<button type="button" data-action="admin-toggle-char-lobby" data-id="${esc(e.id)}" data-tip="${e.lobbyVisible?'Zur Startseite des Besitzers zurückschicken (Lobby aus)':'Charakter wieder in der Lobby freigeben (Lobby an)'}" class="st-switch-btn min-h-[30px] !py-1 !px-2 text-[11px] ${e.lobbyVisible?'is-on':''}">${icon(e.lobbyVisible?'eye':'home','w-3 h-3')}<span>${e.lobbyVisible?'Lobby an':'Startseite'}</span></button>
      <button type="button" data-action="admin-pick-char-camp" data-id="${esc(e.id)}" class="btn py-1 px-2 text-[11px] font-semibold">${icon('campaigns','w-3 h-3')}<span>Kampagne</span></button>
      <button type="button" data-action="admin-pick-char-owner" data-id="${esc(e.id)}" class="btn py-1 px-2 text-[11px] font-semibold">${icon('user','w-3 h-3')}<span>Besitzer</span></button>`:''}
      <button type="button" data-action="export-cloud-char" data-id="${esc(e.id)}" aria-label="Exportieren" data-tip="Als JSON exportieren" class="btn py-1 px-2 text-[11px]">${icon('download','w-3 h-3')}</button>
      <button type="button" data-action="admin-archive-char" data-id="${esc(e.id)}" data-tip="Ins Charakter-Archiv verschieben (für Spieler ausgeblendet)" class="btn py-1 px-2 text-[11px] font-semibold border-amber-400/50 bg-amber-500/15 st-txt-warn">${icon('archive','w-3 h-3')}<span>Archiv</span></button>
      ${isTrashAsk
        ?`<button type="button" data-action="admin-trash-char-confirm" data-id="${esc(e.id)}" class="btn bg-rose-600 text-white border-rose-500 py-1 px-2 text-[11px] font-black">Papierkorb? (2/2)</button><button type="button" data-action="admin-trash-char-cancel" class="btn py-1 px-2 text-[11px]">✕</button>`
        :`<button type="button" data-action="admin-trash-char-ask" data-id="${esc(e.id)}" aria-label="Löschen" data-tip="In den Admin-Papierkorb verschieben" class="btn btn-err py-1 px-2 text-[11px] font-semibold">${icon('trash','w-3 h-3')}</button>`}`;
  }

  return `<div class="p-2.5 rounded-xl border ${rowCls} space-y-2 text-xs min-w-0">
    <div class="flex items-start gap-2.5 min-w-0">
      <div class="w-9 h-9 rounded-lg overflow-hidden border bdr-line bg-[var(--surf)] shrink-0 flex items-center justify-center font-bold text-[11px]">
        ${safeImgUrl(e.avatar)?`<img src="${esc(safeImgUrl(e.avatar))}" class="w-full h-full object-cover" alt=""/>`:esc(init)}
      </div>
      <div class="min-w-0 flex-1 space-y-0.5">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="font-black text-xs sm:text-sm truncate">${esc(e.name)}</span>
          ${e.isEnemy?`<span class="st-chip is-npc shrink-0">NSC</span>`:`<span class="st-chip is-acc shrink-0">Held</span>`}
          ${statusChip}
          ${ownerHtml}
        </div>
        <div class="text-[11px] t-mut break-words tabular">${esc(metaParts)} • ${icon(e.campaignId==='default'?'globe':'folder','w-3 h-3 inline align-middle')} ${esc(e.campName)}${subStamp}</div>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-1.5 pt-1.5 border-t bdr-line min-w-0">${actsHtml}</div>
  </div>`;
}

export function renderAdminCharsListInnerHtml(model=null){
  const m=model||buildAdminAllCharsModel();
  if((CLOUD.archivedLoading||CLOUD.trashedLoading||CLOUD.loading)&&!m.allEntries.length){
    return `<div class="text-xs t-mut text-center py-4">⏳ Lade Charakterbögen vom Server…</div>`;
  }
  if(!m.filtered.length){
    return `<div class="text-xs t-mut italic text-center py-4">Keine Charakterbögen passend zu den aktuellen Filtern gefunden.</div>`;
  }
  return m.filtered.map(e=>renderAdminCharRowHtml(e,{compact:false})).join('');
}

export function refreshAdminCharsListDOM(){
  if(UI.modal!=='adminPanel') return;
  const listEl=document.querySelector('[data-admin-chars-list="1"]');
  const cntEl=document.querySelector('[data-admin-chars-count="1"]');
  if(!listEl) return;
  const model=buildAdminAllCharsModel();
  const snap=captureScrollState(listEl);
  listEl.innerHTML=renderAdminCharsListInnerHtml(model);
  if(cntEl) cntEl.textContent=`${model.filtered.length} von ${model.counts.total}`;
  restoreScrollState(listEl,snap,{preserveWindow:false});
}

export function getActiveModalScrollKey(){
  if(!UI.modal) return '';
  return `${UI.modal}:${UI.modal==='adminPanel'?(CLOUD.isAdmin?'1':'0'):''}:${UI.infoTab||''}:${UI.notifsTab||''}:${FEEDBACK.activeTab||''}:${PWLIB.tab||''}:${UI.listType||''}:${UI.profileUser||''}`;
}
export function openAdminPanel(){
  closeCtxMenu();
  CLOUD.confirmAdminTrashCharId=null;
  CLOUD.confirmPermDelTrashId=null;
  CLOUD.confirmEmptyTrash=false;
  UI.adminReturnModal='';
  UI.adminSecurityError='';
  UI.modal='adminPanel';
  renderModal(false,true);
  if(CLOUD.isAdmin){
    fetchArchivedCharacters(true);
    fetchTrashedCharacters(true);
  }
}
export function renderAdminPanelModalHtml(){
  const mob=isMobileLayout();
  const isAdm=Boolean(CLOUD.isAdmin);
  const isSuper=Boolean(CLOUD.isSuperAdmin);
  const superKey=String(CLOUD.superAdminKey||'snikkas').trim().toLowerCase();
  const isSuperAcc=u=>String(u||'').trim().toLowerCase()===superKey;
  const coAdminSet=new Set((Array.isArray(CLOUD.coAdmins)?CLOUD.coAdmins:[]).map(x=>String(x||'').trim().toLowerCase()).filter(Boolean));
  const usersWith2faSet=new Set((Array.isArray(CLOUD.usersWith2fa)?CLOUD.usersWith2fa:[]).map(x=>String(x||'').trim().toLowerCase()).filter(Boolean));
  const isCoAdminAcc=u=>!isSuperAcc(u)&&coAdminSet.has(String(u||'').trim().toLowerCase());
  const regUsers=Object.keys(CLOUD.registry?.users||{}).filter(k=>CLOUD.registry.users[k]&&!CLOUD.registry.users[k]._deleted).sort((a,b)=>a.localeCompare(b,'de'));
  const superDisplay=regUsers.find(u=>isSuperAcc(u))||(superKey?superKey.charAt(0).toUpperCase()+superKey.slice(1):'Snikkas');
  const coAdminDisplayList=[...coAdminSet].map(ck=>regUsers.find(u=>u.toLowerCase()===ck)||ck).sort((a,b)=>a.localeCompare(b,'de'));
  const coAdminCandidates=regUsers.filter(u=>!isSuperAcc(u)&&!isCoAdminAcc(u));
  const globalGms=Array.isArray(CLOUD.registry?.gmUsers)?[...new Set(CLOUD.registry.gmUsers.map(u=>String(u||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de')):[];
  const allCamps=getCampaigns();
  const activeCustomCamps=getActiveCampaigns().filter(c=>c&&c.id!=='default');
  const archivedCamps=getArchivedCampaigns();
  const campNameMap=new Map(allCamps.map(c=>[c.id,c.name||'Kampagne']));
  const heroCharList=(CLOUD.list||[]).filter(ch=>ch&&!isEnemySheet(ch.id));
  const customIconCnt=Object.keys(CUSTOM_ICONS?.icons||{}).length;
  const fbItems=Array.isArray(FEEDBACK?.items)?FEEDBACK.items:[];
  const fbBacklog=Array.isArray(FEEDBACK?.backlog)?FEEDBACK.backlog:[];
  const trashedList=Array.isArray(CLOUD.trashedList)?CLOUD.trashedList:[];
  const allCharsModel=isAdm?buildAdminAllCharsModel():null;
  const logoUrl=String(CLOUD.registry?.lobbyLogo||'');

  const titleHtml=`${isAdm?'Admin-Verwaltung':'Admin-Zugang'} <span class="st-badge-admin ml-1.5 align-middle" data-tip="Konto-gebundene Verwaltung">${icon('crown','w-3 h-3')}<span>${isAdm?(isSuper?'Super-Admin':'Co-Admin'):'Geschützt'}</span></span>`;
  const subHtml=isAdm
    ?'Zentrale Steuerung für Administratoren, Einladungscode, Charakterbögen, Archiv, Kampagnen, Accounts, Spielleiter, Papierkorb &amp; Icons'
    :'Admin-Rechte sind fest an den Inhaber-Account und ernannte Co-Admins gebunden.';

  let bodyHtml='';
  let footHtml='';

  if(!isAdm){
    bodyHtml=`<div class="max-w-md mx-auto py-2 sm:py-4 space-y-4">
      <div class="subcard p-4 sm:p-5 border border-[var(--st-bdr-strong)] space-y-3.5">
        <div class="flex items-start gap-3">
          <div class="w-10 h-10 rounded-xl bg-[var(--st-warn-s)] border border-[var(--st-warn-b)] text-[var(--st-warn)] flex items-center justify-center shrink-0">${icon('shield','w-5 h-5')}</div>
          <div class="min-w-0 flex-1 space-y-1">
            <div class="font-bold text-sm text-[var(--txt)]">Konto-gebundener Admin-Zugang</div>
            <p class="text-xs t-mut leading-relaxed">Es gibt keine globale Admin-Master-PIN mehr. Admin-Rechte gelten ausschließlich für den Inhaber-Account (<strong class="text-[var(--txt)]">${esc(superDisplay)}</strong>) und von ihm ernannte Co-Admins nach normaler Anmeldung.</p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 pt-1">
          ${!CLOUD.currentUser?`<button type="button" data-action="open-home" class="btn btn-pri flex-1 py-2 px-3 text-xs font-bold">${icon('login','w-3.5 h-3.5')}<span>Zur Anmeldung</span></button>`:''}
          <button type="button" data-action="open-emergency-recovery" class="btn py-2 px-3 text-xs font-semibold ${!CLOUD.currentUser?'':'flex-1'}">${icon('key','w-3.5 h-3.5')}<span>Inhaber-Notfall-Wiederherstellung</span></button>
        </div>
      </div>
    </div>`;
    footHtml=`<button type="button" data-action="close-modal" class="btn btn-pri px-5">Schließen</button>`;
  }else{
    const cm=allCharsModel;
    const cc=cm.counts;
    const allCharsSectionHtml=`<div class="subcard st-admin-callout p-3.5 space-y-3 border border-[var(--st-bdr-strong)]">
      <div class="flex flex-wrap items-start justify-between gap-2 border-b bdr-line pb-2">
        <div class="min-w-0 space-y-1">
          <div class="text-xs sm:text-sm font-black text-[var(--txt)] flex flex-wrap items-center gap-1.5">
            ${icon('users','w-4 h-4 text-acc')}
            <span>Alle Charakterbögen (Verwaltung &amp; Archiv)</span>
            <span class="st-badge-admin !py-0 !px-1.5 !text-[9px]" data-tip="Nur für Admin sichtbar">Nur Admin</span>
            <span data-admin-chars-count="1" class="st-chip is-acc tabular">${cm.filtered.length} von ${cc.total}</span>
          </div>
          <div class="text-[11px] t-mut">Sieh jeden Charakterbogen aller Spieler ein (Lobby, Privat auf Startseite, Charakter-Archiv &amp; Papierkorb), schicke Bögen zurück zur Startseite (Lobby aus), archiviere oder lösche sie.</div>
        </div>
        <button type="button" data-action="admin-refresh-all-chars" ${CLOUD.archivedLoading||CLOUD.trashedLoading||CLOUD.loading?'disabled':''} data-tip="Aktive Bögen, Charakter-Archiv &amp; Papierkorb neu laden" class="btn py-1 px-2.5 text-xs font-bold shrink-0">${icon('refresh',`w-3.5 h-3.5 ${CLOUD.archivedLoading||CLOUD.trashedLoading?'animate-spin':''}`)}<span>Neu laden</span></button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
        ${[
          ['all',`Alle (${cc.total})`],
          ['lobby',`Lobby (${cc.lobbyCount})`],
          ['home',`Startseite / Privat (${cc.homeCount})`],
          ['archived',`Archiv (${cc.archivedCount})`],
          ['trashed',`Papierkorb (${cc.trashedCount})`]
        ].map(([st,lbl])=>`<button type="button" data-action="admin-char-filter-status" data-status="${st}" class="btn py-1 px-2 text-[11px] font-semibold tabular ${cm.statusFlt===st?'btn-pri':''}">${lbl}</button>`).join('')}
      </div>
      <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span class="text-[10px] font-bold uppercase tracking-wider t-mut mr-0.5">Typ:</span>
        ${[
          ['heroes',`Helden (${cc.heroesTotal})`],
          ['enemies',`NSCs & Vorlagen (${cc.npcCount})`],
          ['all',`Alle (${cc.total})`]
        ].map(([tp,lbl])=>`<button type="button" data-action="admin-char-filter-type" data-type="${tp}" class="btn py-0.5 px-2 text-[11px] font-semibold tabular ${cm.typeFlt===tp?'btn-pri':''}">${lbl}</button>`).join('')}
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input type="search" data-admin-char-search="1" value="${esc(CLOUD.adminCharSearch||'')}" placeholder="Name, Volk, Spieler, ID suchen…" aria-label="Charakterbögen suchen" class="inp w-full py-1.5 px-2.5 text-base sm:text-xs font-medium"/>
        <select data-admin-char-owner-sel="1" aria-label="Nach Spieler filtern" class="inp w-full py-1.5 px-2 text-base sm:text-xs font-medium">
          <option value="">Alle Spieler</option>
          ${cm.hasUnowned?`<option value="__unowned__" ${cm.ownerFlt==='__unowned__'?'selected':''}>Frei (ohne Besitzer)</option>`:''}
          ${cm.ownerOptions.map(u=>`<option value="${esc(u)}" ${cm.ownerFlt.toLowerCase()===u.toLowerCase()?'selected':''}>${esc(u)}</option>`).join('')}
        </select>
        <select data-admin-char-camp-sel="1" aria-label="Nach Kampagne filtern" class="inp w-full py-1.5 px-2 text-base sm:text-xs font-medium">
          <option value="">Alle Kampagnen</option>
          ${cm.allCamps.map(c=>`<option value="${esc(c.id)}" ${cm.campFlt===c.id?'selected':''}>${esc(c.id==='default'?(c.name||'Ohne Kampagne / Allgemein'):(c.name||'Kampagne'))}${c.archived?' (Archiv)':''}</option>`).join('')}
        </select>
      </div>
      ${CLOUD.archivedError?`<div class="text-[11px] st-txt-warn font-bold bg-amber-500/10 rounded-lg p-2 border border-amber-400/40">⚠️ ${esc(CLOUD.archivedError)}</div>`:''}
      <div class="space-y-2 max-h-80 overflow-y-auto pr-0.5" data-scroll-key="adminAllCharsList" data-admin-chars-list="1">
        ${renderAdminCharsListInnerHtml(cm)}
      </div>
    </div>`;

    const campMgmtSectionHtml=`<div class="subcard st-admin-callout p-3.5 space-y-3 border ${archivedCamps.length?'border-amber-400/50 bg-amber-500/5':''}">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-black st-txt-warn flex flex-wrap items-center gap-1.5">
            <span>🗺️ Kampagnen-Verwaltung (Aktiv &amp; Archiv)</span>
            <span class="st-badge-admin !py-0 !px-1.5 !text-[9px]" data-tip="Nur für Admin sichtbar">Nur Admin</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black tabular bg-acc-soft text-acc border bdr-acc">${activeCustomCamps.length} aktiv</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black tabular ${archivedCamps.length?'bg-amber-500/25 st-txt-warn border border-amber-400/50':'bg-[var(--st-subtle)] t-mut border bdr-line'}">📦 ${archivedCamps.length} archiviert</span>
          </div>
          <div class="text-[11px] t-mut">Archivierte Kampagnen verschwinden aus der Lobby und können hier jederzeit wiederhergestellt oder dauerhaft gelöscht werden. Zugeordnete Charaktere landen standardmäßig in „Ohne Kampagne / Allgemein“.</div>
        </div>
      </div>
      <div class="space-y-2.5">
        <div class="space-y-1.5">
          <div class="text-[11px] font-extrabold text-acc uppercase tracking-wider">📁 Aktive Kampagnen (${activeCustomCamps.length})</div>
          ${activeCustomCamps.length?`<div class="space-y-1.5 max-h-56 overflow-y-auto pr-0.5" data-scroll-key="adminActiveCamps">${activeCustomCamps.map(c=>{
            const cChars=heroCharList.filter(ch=>getCharCampaignId(ch.id)===c.id).length;
            const cUsers=(c.allowedUsers||[]).length, cGms=(c.gmUsers||[]).length;
            const isArchAsk=CLOUD.confirmArchCampId===c.id;
            const isDelAsk=CLOUD.confirmDelCampId===c.id;
            return `<div class="p-2.5 rounded-xl bg-[var(--st-subtle)] border bdr-line flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
              <div class="flex items-center gap-2.5 min-w-0 flex-1">
                ${safeImgUrl(c.img)?`<img src="${esc(safeImgUrl(c.img))}" class="w-8 h-8 rounded-lg object-cover border bdr-acc shrink-0" alt=""/>`:`<div class="w-8 h-8 rounded-lg border bdr-line bg-[var(--st-subtle)] flex items-center justify-center text-sm shrink-0">📁</div>`}
                <div class="min-w-0 flex-1">
                  <div class="font-black text-xs sm:text-sm truncate" ${isHex(c.color)?`style="color:${esc(c.color)}"`:''}>${esc(c.name||'Kampagne')}</div>
                  <div class="text-[11px] t-mut tabular">👤 ${cChars} ${cChars===1?'Charakter':'Charaktere'} • 👥 ${cUsers} Spieler • 🎲 ${cGms} SL</div>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                ${isArchAsk
                  ?`<button type="button" data-action="admin-camp-archive-confirm" data-id="${esc(c.id)}" class="btn bg-amber-500 text-slate-950 border-amber-400 py-1 px-2.5 text-[11px] font-black">Archivieren? (${cChars} → Allgemein)</button><button type="button" data-action="admin-camp-action-cancel" class="btn py-1 px-2 text-[11px]">✕</button>`
                  :(isDelAsk
                    ?`<button type="button" data-action="admin-camp-delete-confirm" data-id="${esc(c.id)}" class="btn bg-rose-600 text-white border-rose-500 py-1 px-2.5 text-[11px] font-black">Endgültig löschen? (${cChars} → Allgemein)</button><button type="button" data-action="admin-camp-action-cancel" class="btn py-1 px-2 text-[11px]">✕</button>`
                    :`<button type="button" data-action="admin-camp-archive-ask" data-id="${esc(c.id)}" data-tip="Kampagne archivieren (aus Lobby entfernen, später wiederherstellbar; Charaktere → Allgemein)" class="btn py-1 px-2.5 text-[11px] font-black border-amber-400/55 bg-amber-500/15 st-txt-warn">📦 Archivieren</button><button type="button" data-action="admin-camp-delete-ask" data-id="${esc(c.id)}" data-tip="Kampagne endgültig löschen (Charaktere → Allgemein)" class="btn btn-err py-1 px-2.5 text-[11px] font-black">🗑️ Löschen</button>`)}
              </div>
            </div>`;
          }).join('')}</div>`:`<div class="text-xs t-mut italic py-1">Keine zusätzlichen aktiven Kampagnen vorhanden (nur der öffentliche Bereich „Ohne Kampagne / Allgemein“).</div>`}
        </div>

        <div class="space-y-1.5 pt-2 border-t bdr-line">
          <div class="text-[11px] font-extrabold st-txt-warn uppercase tracking-wider">📦 Archivierte Kampagnen (${archivedCamps.length})</div>
          ${archivedCamps.length?`<div class="space-y-1.5 max-h-56 overflow-y-auto pr-0.5" data-scroll-key="adminArchivedCamps">${archivedCamps.map(c=>{
            const cUsers=(c.allowedUsers||[]).length, cGms=(c.gmUsers||[]).length;
            const isDelAsk=CLOUD.confirmDelCampId===c.id;
            return `<div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
              <div class="flex items-center gap-2.5 min-w-0 flex-1">
                ${safeImgUrl(c.img)?`<img src="${esc(safeImgUrl(c.img))}" class="w-8 h-8 rounded-lg object-cover border border-amber-400/50 opacity-85 shrink-0" alt=""/>`:`<div class="w-8 h-8 rounded-lg border border-amber-400/40 bg-[var(--st-subtle)] flex items-center justify-center text-sm shrink-0">📦</div>`}
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span class="font-black text-xs sm:text-sm truncate">${esc(c.name||'Kampagne')}</span>
                    <span class="px-1.5 py-0.2 rounded text-[10px] font-black bg-amber-500/25 st-txt-warn border border-amber-400/40 shrink-0">Archiviert</span>
                  </div>
                  <div class="text-[11px] t-mut tabular">👥 ${cUsers} Spieler • 🎲 ${cGms} SL${c.archivedAt?` • 📦 ${esc(c.archivedAt)}`:''}</div>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                <button type="button" data-action="admin-camp-restore" data-id="${esc(c.id)}" data-tip="Kampagne wiederherstellen und zurück in die Lobby bringen" class="btn btn-ok py-1 px-2.5 text-[11px] font-black">↩️ Wiederherstellen</button>
                ${isDelAsk
                  ?`<button type="button" data-action="admin-camp-delete-confirm" data-id="${esc(c.id)}" class="btn bg-rose-600 text-white border-rose-500 py-1 px-2.5 text-[11px] font-black">Endgültig löschen? (2/2)</button><button type="button" data-action="admin-camp-action-cancel" class="btn py-1 px-2 text-[11px]">✕</button>`
                  :`<button type="button" data-action="admin-camp-delete-ask" data-id="${esc(c.id)}" data-tip="Archivierte Kampagne endgültig und unwiderruflich löschen" class="btn btn-err py-1 px-2.5 text-[11px] font-black">🔥 Löschen</button>`}
              </div>
            </div>`;
          }).join('')}</div>`:`<div class="text-xs t-mut italic py-1">Keine archivierten Kampagnen vorhanden.</div>`}
        </div>
      </div>
    </div>`;

    const trashSectionHtml=`<div class="subcard st-admin-callout p-3.5 space-y-3 border ${trashedList.length?'border-rose-400/45 bg-rose-500/5':''}">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-black st-txt-danger flex flex-wrap items-center gap-1.5">
            <span>🗑️ Papierkorb (Gelöschte Charakterbögen)</span>
            <span class="st-badge-admin !py-0 !px-1.5 !text-[9px]" data-tip="Nur für Admin einsehbar">Nur Admin</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black tabular ${trashedList.length?'bg-rose-500/25 st-txt-danger border border-rose-400/50':'bg-[var(--st-subtle)] t-mut border bdr-line'}">${trashedList.length}</span>
          </div>
          <div class="text-[11px] t-mut">Gelöschte Helden, NPCs &amp; Vorlagen landen zuerst hier und können eingesehen, archiviert, wiederhergestellt oder endgültig entfernt werden.</div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          <button type="button" data-action="admin-refresh-trash" ${CLOUD.trashedLoading?'disabled':''} data-tip="Papierkorb vom Server neu laden" class="btn py-1 px-2 text-xs font-extrabold ${CLOUD.trashedLoading?'animate-spin':''}">🔄</button>
          ${trashedList.length?(CLOUD.confirmEmptyTrash
            ?`<span class="inline-flex items-center gap-1"><button type="button" data-action="admin-confirm-empty-trash" class="btn bg-rose-600 text-white border-rose-500 py-1 px-2.5 text-[11px] font-black">Alle ${trashedList.length} endgültig löschen? (2/2)</button><button type="button" data-action="admin-cancel-empty-trash" class="btn py-1 px-2 text-xs">✕</button></span>`
            :`<button type="button" data-action="admin-ask-empty-trash" data-tip="Alle Einträge im Papierkorb unwiderruflich löschen" class="btn btn-err py-1 px-2.5 text-[11px] font-extrabold">🔥 Papierkorb leeren</button>`):''}
        </div>
      </div>
      ${CLOUD.trashedError?`<div class="text-[11px] st-txt-danger font-bold bg-rose-500/10 rounded-lg p-2 border border-rose-500/35">⚠️ ${esc(CLOUD.trashedError)}</div>`:''}
      ${CLOUD.trashedLoading && !trashedList.length
        ?`<div class="text-xs t-mut text-center py-4">⏳ Lade Papierkorb vom Server...</div>`
        :(trashedList.length
          ?`<div class="space-y-2 max-h-72 overflow-y-auto pr-0.5" data-scroll-key="adminTrashList">${trashedList.map(ch=>{
            const isEn=ch.sheetType==='enemy';
            const typeBadge=isEn?(ch.enemyMeta?.isEnemy?'NSC':'Vorlage'):'Held';
            const campNm=campNameMap.get(ch.campaignId||'default')||'Allgemein';
            const isConfirm=CLOUD.confirmPermDelTrashId===ch.id;
            return `<div class="p-2.5 rounded-xl bg-[var(--st-subtle)] border bdr-line flex flex-wrap items-center justify-between gap-2.5 text-xs min-w-0">
              <div class="flex items-center gap-2.5 min-w-0 flex-1">
                <div class="w-9 h-9 rounded-lg overflow-hidden border bdr-line bg-[var(--st-subtle)] shrink-0 flex items-center justify-center">
                  ${ch.avatar?`<img src="${esc(ch.avatar)}" class="w-full h-full object-cover" alt=""/>`:`<span class="text-sm leading-none">${isEn?'🎭':'👤'}</span>`}
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span class="font-black text-xs sm:text-sm truncate">${esc(ch.name||'Unbenannter Charakter')}</span>
                    <span class="px-1.5 py-0.2 rounded text-[10px] font-extrabold ${isEn?'bg-rose-500/20 st-txt-danger border border-rose-400/40':'bg-acc-soft text-acc border bdr-acc'} shrink-0">${typeBadge}</span>
                    <span class="px-1.5 py-0.2 rounded text-[10px] font-bold bg-[var(--st-subtle)] t-mut tabular shrink-0">St. ${ch.level||1}</span>
                  </div>
                  <div class="text-[11px] t-mut truncate">
                    ${ch.owner?`👤 ${esc(ch.owner)} • `:''}📁 ${esc(campNm)}${ch.trashedAt?` • 🗑️ ${esc(ch.trashedAt)}`:''}${ch.trashedBy?` (von ${esc(ch.trashedBy)})`:''}
                  </div>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                <a href="?char=${encodeURIComponent(ch.id)}&amp;view=1" data-action="cloud-view-char" data-id="${esc(ch.id)}" data-tip="Papierkorb-Bogen schreibgeschützt ansehen" class="btn py-1 px-2 text-[11px] font-semibold">${icon('eye','w-3.5 h-3.5')}<span>Ansehen</span></a>
                <button type="button" data-action="admin-archive-char" data-id="${esc(ch.id)}" data-tip="Aus dem Papierkorb ins Charakter-Archiv verschieben" class="btn py-1 px-2 text-[11px] font-semibold border-amber-400/50 bg-amber-500/15 st-txt-warn">${icon('archive','w-3 h-3')}<span>Ins Archiv</span></button>
                <button type="button" data-action="admin-restore-trash" data-id="${esc(ch.id)}" data-tip="Charakterbogen komplett wiederherstellen" class="btn btn-ok py-1 px-2.5 text-[11px] font-black">↩️ Wiederherstellen</button>
                ${isConfirm
                  ?`<button type="button" data-action="admin-confirm-perm-del-trash" data-id="${esc(ch.id)}" class="btn bg-rose-600 text-white border-rose-500 py-1 px-2.5 text-[11px] font-black">Endgültig? (2/2)</button><button type="button" data-action="admin-cancel-perm-del-trash" class="btn py-1 px-2 text-[11px]">✕</button>`
                  :`<button type="button" data-action="admin-ask-perm-del-trash" data-id="${esc(ch.id)}" data-tip="Charakterbogen endgültig und unwiderruflich löschen" class="btn btn-err py-1 px-2.5 text-[11px] font-black">🔥 Permanent</button>`}
              </div>
            </div>`;
          }).join('')}</div>`
          :`<div class="text-xs t-mut text-center py-3">Der Papierkorb ist leer.</div>`)}
    </div>`;

    const adminsSectionHtml=`<div class="subcard p-3.5 space-y-3 border border-[var(--st-bdr-strong)]">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex flex-wrap items-center gap-1.5">
            ${icon('shield','w-4 h-4 text-[var(--st-warn)]')}
            <span>Administratoren</span>
            <span class="st-chip is-warn">${1+coAdminDisplayList.length} aktiv</span>
          </div>
          <div class="text-[11px] t-mut mt-0.5">${isSuper?'Nur du als Inhaber kannst weitere Co-Admins ernennen oder entfernen.':'Nur der Inhaber ('+esc(superDisplay)+') kann Co-Admins verwalten.'}</div>
        </div>
      </div>
      <div class="space-y-2">
        <div class="p-2.5 rounded-lg bg-[var(--st-warn-s)] border border-[var(--st-warn-b)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-2 min-w-0">
            ${icon('crown','w-4 h-4 text-[var(--st-warn)]')}
            <span class="font-bold text-[var(--txt)] truncate">${esc(superDisplay)}</span>
          </div>
          <span class="st-badge-admin"><span>Super-Admin · Inhaber</span></span>
        </div>
        ${coAdminDisplayList.length?`<div class="space-y-1.5">${coAdminDisplayList.map(ca=>`<div class="p-2 rounded-lg bg-[var(--st-subtle)] border bdr-line flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-2 min-w-0">
            ${icon('admin','w-3.5 h-3.5 text-acc')}
            <span class="font-semibold text-[var(--txt)] truncate">${esc(ca)}</span>
            <span class="st-chip is-acc">Co-Admin</span>
          </div>
          ${isSuper?`<button type="button" data-action="admin-remove-coadmin" data-user="${esc(ca)}" ${UI.adminSecurityBusy?'disabled':''} class="btn btn-err py-1 px-2.5 text-[11px] font-semibold">${icon('close','w-3 h-3')}<span>Entfernen</span></button>`:''}
        </div>`).join('')}</div>`:`<div class="text-[11px] t-mut">Derzeit sind keine Co-Admins ernannt.</div>`}
        ${isSuper?`<div class="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <select id="selNewCoAdmin" class="inp flex-1 min-w-0 py-2 px-2.5 text-xs sm:text-sm font-semibold" aria-label="Account als Co-Admin auswählen">
            <option value="">Account auswählen...</option>
            ${coAdminCandidates.map(u=>`<option value="${esc(u)}">${esc(u)}</option>`).join('')}
          </select>
          <button type="button" data-action="admin-add-coadmin" ${!coAdminCandidates.length||UI.adminSecurityBusy?'disabled':''} class="btn btn-pri py-2 px-3.5 text-xs font-bold shrink-0">${icon('userPlus','w-3.5 h-3.5')}<span>Als Co-Admin ernennen</span></button>
        </div>`:''}
        ${UI.adminSecurityError?`<div role="alert" class="st-alert-err text-xs font-semibold flex items-center gap-2">${icon('alertTriangle','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.adminSecurityError)}</span></div>`:''}
      </div>
    </div>`;

    const inviteSectionHtml=`<div class="subcard p-3.5 space-y-3 border border-[var(--st-bdr-strong)]">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex flex-wrap items-center gap-1.5">
            ${icon('key','w-4 h-4 text-acc')}
            <span>Gruppen-Einladungscode</span>
            <span class="st-chip ${CLOUD.hasInviteCode?'is-ok':'is-warn'}">${CLOUD.hasInviteCode?'Aktiv':'Noch nicht festgelegt'}</span>
          </div>
          <div class="text-[11px] t-mut mt-0.5">Neue Spieler benötigen diesen Code bei der Registrierung. Du kannst ihn jederzeit neu vergeben.</div>
        </div>
      </div>
      ${CLOUD.hasInviteCode&&CLOUD.inviteCode?`<div class="p-2.5 rounded-lg bg-[var(--st-subtle)] border bdr-line flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="text-[10px] font-bold uppercase tracking-wider t-mut">Aktueller Einladungscode</div>
          <code class="text-sm font-mono font-bold text-acc select-all break-all">${esc(CLOUD.inviteCode)}</code>
        </div>
        <button type="button" data-action="admin-copy-invite-code" class="btn py-1.5 px-2.5 text-xs font-semibold shrink-0">${icon('copy','w-3.5 h-3.5')}<span>Kopieren</span></button>
      </div>`:`<div class="text-xs t-mut">Aktuell ist noch kein Einladungscode hinterlegt. Ohne Code können sich keine neuen Spieler registrieren.</div>`}
      <form id="formAdminInviteCode" class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <input id="inpAdminInviteCode" type="text" autocomplete="off" spellcheck="false" placeholder="Eigenen Code eingeben (mind. 6 Zeichen)..." class="inp flex-1 min-w-0 py-2 px-3 text-xs sm:text-sm font-mono font-semibold"/>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button type="submit" ${UI.adminSecurityBusy?'disabled':''} class="btn py-2 px-3 text-xs font-bold">${icon('save','w-3.5 h-3.5')}<span>Code speichern</span></button>
          <button type="button" data-action="admin-gen-invite-code" ${UI.adminSecurityBusy?'disabled':''} class="btn btn-pri py-2 px-3 text-xs font-bold">${icon('refresh','w-3.5 h-3.5')}<span>Zufälligen Code erzeugen</span></button>
        </div>
      </form>
    </div>`;

    const backupSectionHtml=`<div class="subcard p-3.5 space-y-3 border border-[var(--st-bdr-strong)]">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex flex-wrap items-center gap-1.5">
            ${icon('download','w-4 h-4 text-acc')}
            <span>Cloud-Backup (JSON)</span>
            <span class="st-chip is-ok">${icon('shield','w-3 h-3')}<span>Ohne Passwörter/Secrets</span></span>
          </div>
          <div class="text-[11px] t-mut mt-0.5">Lädt alle Charakterbögen, Papierkorb-Einträge, Kampagnen, System-Stores und die bereinigte Registry als JSON-Datei herunter. Passwort-Hashes, 2FA-Secrets und Auth-Daten sind bewusst nicht enthalten.</div>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button type="button" data-action="admin-download-backup" ${UI.adminBackupBusy?'disabled':''} class="btn btn-pri py-2 px-3.5 text-xs font-bold">${icon('download','w-3.5 h-3.5')}<span>${UI.adminBackupBusy?'Backup wird erstellt…':'Backup als JSON herunterladen'}</span></button>
      </div>
      ${UI.adminBackupInfo?`<div class="text-xs font-semibold text-[var(--st-ok)] flex items-center gap-1.5">${icon('check','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.adminBackupInfo)}</span></div>`:''}
      ${UI.adminBackupError?`<div role="alert" class="st-alert-err text-xs font-semibold flex items-center gap-1.5">${icon('alertTriangle','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.adminBackupError)}</span></div>`:''}
    </div>`;

    const snapshotsList=Array.isArray(UI.adminSnapshots)?UI.adminSnapshots:[];
    const snapMax=toInt(UI.adminSnapshotsMax,10)||10;
    const snapReasonLabel=(r)=>r==='manual'?'Manuell':(r==='pre-restore'?'Vor Restore':(r==='pre-recovery'?'Vor Rettung':'Auto'));
    const snapshotsSectionHtml=`<div class="subcard p-3.5 space-y-3 border border-[var(--st-bdr-strong)]">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex flex-wrap items-center gap-1.5">
            ${icon('archive','w-4 h-4 text-acc')}
            <span>Automatische Registry-Snapshots</span>
            <span class="st-chip ${snapshotsList.length?'is-ok':''}">${snapshotsList.length}/${snapMax} gespeichert</span>
          </div>
          <div class="text-[11px] t-mut mt-0.5">Sichert vor strukturellen Änderungen an Kampagnen, Zuordnungen, NSCs oder Spielleitern automatisch bis zu ${snapMax} Stände auf dem Server (inkl. Namen, Farben, Bildern &amp; Bogen-Zuordnungen). Vor jeder Wiederherstellung wird der aktuelle Stand ebenfalls automatisch gesichert.</div>
        </div>
      </div>
      ${snapshotsList.length?`<div class="space-y-2 max-h-64 overflow-y-auto pr-0.5" data-scroll-key="adminRegistrySnapshots">
        ${snapshotsList.map(sn=>{
          const sid=String(sn.id||'');
          const sum=sn.summary||{};
          const campNames=Array.isArray(sum.campaignNames)?sum.campaignNames:[];
          const isConfirm=UI.adminConfirmRestoreSnapId===sid;
          const rLbl=snapReasonLabel(sn.reason);
          return `<div class="p-2.5 rounded-lg border bdr-line bg-[var(--surf)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs min-w-0">
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                <span class="font-bold text-[var(--txt)] tabular">${esc(sn.createdAt||'Unbekannt')}</span>
                <span class="st-chip ${sn.reason==='manual'?'is-acc':(sn.reason==='pre-restore'||sn.reason==='pre-recovery'?'is-warn':'')}">${esc(rLbl)}</span>
                ${sn.actor?`<span class="text-[11px] t-mut truncate">von ${esc(sn.actor)}</span>`:''}
              </div>
              <div class="text-[11px] t-mut tabular flex flex-wrap gap-x-2 gap-y-0.5">
                <span>${sum.campaignCount||0} ${(sum.campaignCount||0)===1?'Kampagne':'Kampagnen'}${sum.archivedCount?` (${sum.archivedCount} arch.)`:''}</span>
                <span>· ${sum.charLinkCount||0} Charaktere</span>
                <span>· ${sum.enemyCount||0} NSCs</span>
                <span>· ${sum.gmCount||0} SL</span>
              </div>
              ${campNames.length?`<div class="text-[11px] t-mut truncate" title="${esc(campNames.join(', '))}"><strong class="text-[var(--txt)]">Kampagnen:</strong> ${esc(campNames.join(', '))}${(sum.campaignCount||0)>campNames.length?` (+${(sum.campaignCount||0)-campNames.length})`:''}</div>`:''}
            </div>
            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
              ${isConfirm
                ?`<button type="button" data-action="admin-restore-snapshot-confirm" data-id="${esc(sid)}" ${UI.adminSnapshotsBusy?'disabled':''} class="btn btn-ok py-1.5 px-2.5 text-[11px] font-bold">${icon('check','w-3.5 h-3.5')}<span>Wirklich wiederherstellen? (2/2)</span></button><button type="button" data-action="admin-restore-snapshot-cancel" ${UI.adminSnapshotsBusy?'disabled':''} class="btn py-1.5 px-2 text-[11px]">${icon('close','w-3.5 h-3.5')}</button>`
                :`<button type="button" data-action="admin-restore-snapshot-ask" data-id="${esc(sid)}" ${UI.adminSnapshotsBusy?'disabled':''} class="btn py-1.5 px-2.5 text-[11px] font-semibold">${icon('refresh','w-3.5 h-3.5')}<span>Wiederherstellen</span></button>`}
            </div>
          </div>`;
        }).join('')}
      </div>`:`<div class="text-xs t-mut italic py-1">${UI.adminSnapshotsBusy?'Lade Snapshots vom Server…':'Noch keine Server-Snapshots vorhanden. Bei der nächsten Kampagnen-Änderung oder über „Jetzt Snapshot sichern“ wird automatisch der erste Stand angelegt.'}</div>`}
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-action="admin-create-snapshot" ${UI.adminSnapshotsBusy?'disabled':''} class="btn btn-pri py-2 px-3.5 text-xs font-bold">${icon('plus','w-3.5 h-3.5')}<span>${UI.adminSnapshotsBusy?'Bitte warten…':'Jetzt Snapshot sichern'}</span></button>
        <button type="button" data-action="admin-refresh-snapshots" ${UI.adminSnapshotsBusy?'disabled':''} class="btn py-2 px-3 text-xs font-bold">${icon('refresh','w-3.5 h-3.5')}<span>Liste aktualisieren</span></button>
      </div>
      ${UI.adminSnapshotsInfo?`<div class="text-xs font-semibold text-[var(--st-ok)] flex items-center gap-1.5">${icon('check','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.adminSnapshotsInfo)}</span></div>`:''}
      ${UI.adminSnapshotsError?`<div role="alert" class="st-alert-err text-xs font-semibold flex items-center gap-1.5">${icon('alertTriangle','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.adminSnapshotsError)}</span></div>`:''}
    </div>`;

    const orphans=Array.isArray(UI.adminRecoveryOrphans)?UI.adminRecoveryOrphans:[];
    const hasRecoveryWork=Boolean(orphans.length||UI.adminRecoveryMismatchedChars>0||UI.adminRecoveryMismatchedEnemies>0);
    const recoverySectionHtml=`<div class="subcard p-3.5 space-y-3 border ${hasRecoveryWork?'border-[var(--st-warn-b)] bg-[var(--st-warn-s)]':'border-[var(--st-bdr-strong)]'}">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex flex-wrap items-center gap-1.5">
            ${icon('campaigns','w-4 h-4 text-acc')}
            <span>Kampagnen &amp; Karten wiederherstellen</span>
            ${hasRecoveryWork
              ?`<span class="st-chip is-warn">${icon('alertTriangle','w-3 h-3')}<span>${orphans.length} ${orphans.length===1?'fehlende Kampagne':'fehlende Kampagnen'} gefunden</span></span>`
              :(UI.adminRecoveryScanned?`<span class="st-chip is-ok">${icon('check','w-3 h-3')}<span>Alles synchron</span></span>`:'')}
          </div>
          <div class="text-[11px] t-mut mt-0.5">Durchsucht den Karten-Store (<code class="font-mono">scherbensturm-maps</code>), alle Charakter-/NSC-Bögen und Kampagnen-Notizen nach Kampagnen-IDs, die in der Registry fehlen, und verknüpft Karten sowie Charaktere per Klick wieder mit ihren originalen IDs.</div>
        </div>
      </div>
      ${orphans.length?`<div class="space-y-2">
        ${orphans.map(o=>{
          const cid=String(o.id||'');
          const curVal=String((UI.adminRecoveryNames&&UI.adminRecoveryNames[cid]!==undefined)?UI.adminRecoveryNames[cid]:(o.suggestedName||''));
          const mapNames=(o.maps||[]).map(m=>m.name).filter(Boolean);
          const charLabels=(o.characters||[]).map(c=>c.owner?`${c.name} (${c.owner})`:c.name);
          const enemyNames=(o.enemies||[]).map(e=>e.name);
          return `<div class="p-2.5 rounded-lg border bdr-line bg-[var(--surf)] space-y-2 min-w-0">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                <code class="font-mono text-[11px] font-bold text-acc break-all">${esc(cid)}</code>
                ${o.mapCount?`<span class="st-chip is-ok">${icon('map','w-3 h-3')}<span>${o.mapCount} ${o.mapCount===1?'Karte':'Karten'}</span></span>`:''}
                ${(o.characters||[]).length?`<span class="st-chip is-acc">${icon('users','w-3 h-3')}<span>${o.characters.length} ${o.characters.length===1?'Charakter':'Charaktere'}</span></span>`:''}
                ${(o.enemies||[]).length?`<span class="st-chip">${o.enemies.length} NSC</span>`:''}
                ${o.sharedNoteCount?`<span class="st-chip">${o.sharedNoteCount} ${o.sharedNoteCount===1?'Notizseite':'Notizseiten'}</span>`:''}
              </div>
            </div>
            <div class="space-y-1 min-w-0">
              <label class="block text-[10px] font-bold t-mut">KAMPAGNENNAME (KANN SPÄTER UMBENANNT WERDEN)</label>
              <input type="text" data-recovery-camp-name="${esc(cid)}" maxlength="64" value="${esc(curVal)}" placeholder="Name der Kampagne" class="inp w-full py-1.5 px-2.5 text-base sm:text-xs font-semibold"/>
            </div>
            <div class="text-[11px] t-mut space-y-0.5 break-words">
              ${mapNames.length?`<div><strong class="text-[var(--txt)]">Karten:</strong> ${esc(mapNames.slice(0,8).join(', '))}${mapNames.length>8?` (+${mapNames.length-8} weitere)`:''}</div>`:''}
              ${charLabels.length?`<div><strong class="text-[var(--txt)]">Charaktere:</strong> ${esc(charLabels.join(', '))}</div>`:''}
              ${enemyNames.length?`<div><strong class="text-[var(--txt)]">NSCs:</strong> ${esc(enemyNames.slice(0,8).join(', '))}${enemyNames.length>8?` (+${enemyNames.length-8} weitere)`:''}</div>`:''}
            </div>
          </div>`;
        }).join('')}
      </div>`:''}
      ${!orphans.length&&(UI.adminRecoveryMismatchedChars>0||UI.adminRecoveryMismatchedEnemies>0)?`<div class="text-xs font-semibold text-[var(--st-warn)]">${UI.adminRecoveryMismatchedChars} Charakter- und ${UI.adminRecoveryMismatchedEnemies} NSC-Zuordnungen weichen von der Registry ab und können wiederhergestellt werden.</div>`:''}
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-action="admin-scan-orphans" ${UI.adminRecoveryBusy?'disabled':''} class="btn py-2 px-3 text-xs font-bold">${icon('refresh','w-3.5 h-3.5')}<span>${UI.adminRecoveryBusy?'Prüfe Server…':'Server erneut scannen'}</span></button>
        ${hasRecoveryWork?`<button type="button" data-action="admin-recover-orphans" ${UI.adminRecoveryBusy?'disabled':''} class="btn btn-ok py-2 px-3.5 text-xs font-bold">${icon('check','w-3.5 h-3.5')}<span>${orphans.length?`Alle ${orphans.length} Kampagnen &amp; Karten wiederherstellen`:'Zuordnungen jetzt reparieren'}</span></button>`:''}
      </div>
      ${UI.adminRecoveryInfo?`<div class="text-xs font-semibold text-[var(--st-ok)] flex items-center gap-1.5">${icon('check','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.adminRecoveryInfo)}</span></div>`:''}
      ${UI.adminRecoveryError?`<div role="alert" class="st-alert-err text-xs font-semibold flex items-center gap-1.5">${icon('alertTriangle','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.adminRecoveryError)}</span></div>`:''}
    </div>`;

    const relayOn=CLOUD.liveRelayEnabled!==false;
    const topicHint=relayOn&&CLOUD.liveDiceTopic?`…${String(CLOUD.liveDiceTopic).slice(-8)}`:'';
    const liveRelaySectionHtml=`<div class="subcard p-3.5 space-y-3 border border-[var(--st-bdr-strong)]">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex flex-wrap items-center gap-1.5">
            ${icon(relayOn?'liveDice':'cloudOff','w-4 h-4 text-acc')}
            <span>Echtzeit-Relay (ntfy.sh)</span>
            <span class="st-chip ${relayOn?'is-ok':'is-warn'} cursor-help" data-tip="${relayOn?'Echtzeit-Push ist aktiv: Live-Würfel, Initiative und Karten-Signale werden sofort über ein zufälliges, nicht erratbares 256-Bit-Gruppen-Topic verteilt.':'Echtzeit-Relay ist aus: Alle Live-Updates laufen zu 100 % über regelmäßige Abfragen (Polling) an deinen eigenen Netlify-Server — ohne Drittanbieter.'}">${relayOn?'Aktiv (256-Bit-Topic)':'Deaktiviert (nur Netlify-Polling)'}</span>
          </div>
          <div class="text-[11px] t-mut mt-0.5">Beschleunigt Live-Würfel, Initiative und Karten-Signale auf Sofort-Anzeige über ein zufälliges, nicht erratbares 256-Bit-Gruppen-Topic${topicHint?` (<code class="font-mono">${esc(topicHint)}</code>)`:''}, das nur angemeldete Accounts erhalten. Gespeicherte Charakterbögen und Spieldaten bleiben immer ausschließlich auf Netlify. Bei Deaktivierung erfolgen alle Updates zu 100 % über den eigenen Netlify-Server ohne Drittanbieter.</div>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-action="admin-rotate-live-topic" ${UI.adminRelayBusy||!relayOn?'disabled':''} data-tip="${relayOn?'Erzeugt sofort einen neuen geheimen 256-Bit-Kanalnamen für Live-Signale (z. B. wenn jemand die Gruppe verlässt). Aktive Spieler wechseln automatisch mit.':'Nur verfügbar, solange das externe Live-Relay aktiviert ist.'}" class="btn py-2 px-3 text-xs font-bold">${icon('refresh','w-3.5 h-3.5')}<span>Topic rotieren</span></button>
        <button type="button" data-action="admin-toggle-live-relay" ${UI.adminRelayBusy?'disabled':''} data-tip="${relayOn?'Schaltet ntfy.sh für alle Accounts ab. Alles funktioniert weiterhin zu 100 % über Netlify-Polling (ca. 1–8 Sek. Verzögerung statt sofort), ohne Drittanbieter.':'Aktiviert den externen Push-Verteiler ntfy.sh mit einem zufälligen 256-Bit-Gruppen-Topic für sofortige Live-Würfel- und Karten-Updates.'}" class="btn ${relayOn?'btn-err':'btn-pri'} py-2 px-3 text-xs font-bold">${icon(relayOn?'cloudOff':'liveDice','w-3.5 h-3.5')}<span>${relayOn?'Externes Live-Relay (ntfy.sh) deaktivieren':'Externes Live-Relay (ntfy.sh) aktivieren'}</span></button>
      </div>
      ${UI.adminRelayInfo?`<div class="text-xs font-semibold text-[var(--st-ok)] flex items-center gap-1.5">${icon('check','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.adminRelayInfo)}</span></div>`:''}
      ${UI.adminRelayError?`<div role="alert" class="st-alert-err text-xs font-semibold flex items-center gap-1.5">${icon('alertTriangle','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.adminRelayError)}</span></div>`:''}
    </div>`;

    const activeCampTotal=activeCustomCamps.length+1;
    const campOwnLabel=`${activeCustomCamps.length} eigene aktive ${activeCustomCamps.length===1?'Kampagne':'Kampagnen'}`;
    bodyHtml=`<div class="space-y-4">
      <!-- 1. Status & Sitzung -->
      <div class="subcard st-admin-callout p-3.5 border border-[var(--st-warn-b)] bg-[var(--st-warn-s)] space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="st-badge-admin cursor-help" data-tip="${isSuper?'Inhaber-Rolle (Super-Admin): Volle Verwaltungsrechte inklusive Co-Admin-Verwaltung, Backups, Snapshots, Accounts und Echtzeit-Relay.':'Co-Admin-Rolle: Konto-gebundene Verwaltungsrechte für Kampagnen, Spieler, Papierkorb und Icons.'}">${icon('crown','w-3 h-3')}<span>${isSuper?'SUPER-ADMIN · INHABER':'CO-ADMIN'}</span></span>
            <span class="text-xs font-semibold text-[var(--txt)] truncate">${esc(CLOUD.currentUser||'')}</span>
            ${CLOUD.has2fa?`<span class="st-chip is-ok cursor-help" data-tip="${CLOUD.deviceTrusted?'Zwei-Faktor-Authentifizierung (TOTP) ist aktiv. Dieses Gerät ist für 30 Tage als vertraut gespeichert (kein erneuter 2FA-Code bei erneutem Login hier).':'Zwei-Faktor-Authentifizierung (TOTP) ist für deinen Account aktiv.'}">${icon('smartphone','w-3 h-3')}<span>2FA aktiv</span></span>`:''}
          </div>
          <div class="flex flex-wrap items-center gap-1.5 shrink-0">
            <button type="button" data-action="user-logout-all" data-tip="Alle aktiven Sitzungen und gespeicherten 2FA-Gerätevertrauen auf allen Geräten sofort beenden" class="btn py-1 px-2.5 text-xs font-semibold">${icon('shield','w-3.5 h-3.5')}<span>Überall abmelden</span></button>
            <button type="button" data-action="user-logout" data-tip="Sitzung nur auf diesem Gerät beenden (ein gespeichertes 2FA-Gerätevertrauen bleibt erhalten)" class="btn btn-err py-1 px-2.5 text-xs font-semibold">${icon('logout','w-3.5 h-3.5')}<span>Abmelden</span></button>
          </div>
        </div>
        ${isSuper&&!CLOUD.has2fa?`<div class="p-2.5 rounded-lg bg-[var(--surf)] border border-[var(--st-bdr-strong)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            ${icon('smartphone','w-4 h-4 text-acc shrink-0')}
            <span class="text-[var(--txt)]">Empfehlung für deinen Inhaber-Account: Aktiviere die Zwei-Faktor-Authentifizierung (2FA) für zusätzlichen Schutz.</span>
          </div>
          <button type="button" data-action="admin-open-own-2fa" data-tip="Öffnet dein Profil direkt im Bereich Zwei-Faktor-Authentifizierung (2FA)" class="btn btn-pri py-1 px-3 text-xs font-bold shrink-0">${icon('qrCode','w-3.5 h-3.5')}<span>2FA einrichten</span></button>
        </div>`:''}
        <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span class="pill cursor-help py-0.5 px-2 tabular" data-tip="Status-Anzeige: Registrierte Spieler-Accounts in dieser Instanz (Verwaltung weiter unten unter „Accounts &amp; Spielleiter“).">${icon('users','w-3 h-3')} ${regUsers.length} ${regUsers.length===1?'Account':'Accounts'}</span>
          <span class="pill cursor-help py-0.5 px-2 tabular" data-tip="Status-Anzeige: Alle Helden- &amp; NSC-Bögen insgesamt (inkl. ${cc.homeCount} privat auf Startseite).">${icon('campaigns','w-3 h-3')} ${cc.heroesTotal} Helden${cc.homeCount?` (${cc.homeCount} privat)`:''}</span>
          <span class="pill cursor-help py-0.5 px-2 tabular ${cc.archivedCount?'border-amber-400/60 bg-amber-500/15 st-txt-warn':''}" data-tip="Status-Anzeige: Archivierte Charakterbögen (für Spieler ausgeblendet, nur für Admins einsehbar &amp; wiederherstellbar).">${icon('archive','w-3 h-3')} ${cc.archivedCount} Bögen archiviert</span>
          <span class="pill cursor-help py-0.5 px-2 tabular" data-tip="Status-Anzeige: Accounts mit globalen Spielleiter-Rechten (NSCs verwalten, Kampagnen leiten, verdeckte Würfe sehen).">${icon('shield','w-3 h-3')} ${globalGms.length} Spielleiter</span>
          <span class="pill cursor-help py-0.5 px-2 tabular" data-tip="Status-Anzeige: Aktive Kampagnen insgesamt (${campOwnLabel} + 1 fester Standard-Bereich „Ohne Kampagne / Allgemein“).">${icon('campaigns','w-3 h-3')} ${activeCampTotal} Kampagnen aktiv</span>
          <span class="pill cursor-help py-0.5 px-2 tabular ${archivedCamps.length?'border-amber-400/60 bg-amber-500/15 st-txt-warn':''}" data-tip="Status-Anzeige: Archivierte Kampagnen (aus der Lobby ausgeblendet, weiter unten jederzeit wiederherstellbar).">${icon('archive','w-3 h-3')} ${archivedCamps.length} Kamp. archiviert</span>
          <span class="pill cursor-help py-0.5 px-2 tabular ${trashedList.length?'border-rose-400/60 bg-rose-500/15 st-txt-danger':''}" data-tip="Status-Anzeige: Gelöschte Charakterbögen im Admin-Papierkorb (weiter unten einsehbar, archivierbar, wiederherstellbar oder endgültig löschbar).">${icon('trash','w-3 h-3')} ${trashedList.length} im Papierkorb</span>
          <span class="pill cursor-help py-0.5 px-2 tabular" data-tip="Status-Anzeige: ${customIconCnt} von ${SYSTEM_ICON_DEFS.length} System-Icons durch eigene Grafiken ersetzt (anpassbar unter „Icons &amp; Karten-Markierungen“).">${icon('palette','w-3 h-3')} ${customIconCnt}/${SYSTEM_ICON_DEFS.length} Icons</span>
          <span class="pill cursor-help py-0.5 px-2 tabular" data-tip="Status-Anzeige: Offene Rückmeldungen und Fehlermeldungen aus dem Spieler-Feedback.">${icon('feedback','w-3 h-3')} ${fbItems.length} offenes Feedback</span>
        </div>
        <p class="text-[11px] t-mut leading-relaxed">Du kannst jeden Charakterbogen einsehen, zwischen Lobby und Startseite umschalten, ins Charakter-Archiv verschieben, Kampagnen archivieren, Spieler zuordnen sowie gelöschte Bögen aus dem Papierkorb einsehen oder wiederherstellen.</p>
      </div>

      <!-- 2. Administratoren, Einladungscode, Cloud-Backup, Snapshots, Datenrettung & Echtzeit-Relay -->
      ${adminsSectionHtml}
      ${inviteSectionHtml}
      ${backupSectionHtml}
      ${snapshotsSectionHtml}
      ${recoverySectionHtml}
      ${liveRelaySectionHtml}

      <!-- 3. Alle Charakterbögen (Verwaltung & Archiv) -->
      ${allCharsSectionHtml}

      <!-- 4. Kampagnen-Verwaltung (Aktiv & Archiv) -->
      ${campMgmtSectionHtml}

      <!-- 5. Papierkorb -->
      ${trashSectionHtml}

      <!-- 3. Zentrale Admin-Werkzeuge -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <!-- Standard-Icons & Karten-Markierungen -->
        <div class="subcard p-3.5 space-y-2.5 flex flex-col justify-between">
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs sm:text-sm font-black text-acc">🎨 Icons &amp; Karten-Markierungen</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-acc-soft border bdr-acc text-acc tabular">${customIconCnt}/${SYSTEM_ICON_DEFS.length} • ${(TOKEN_MARKERS?.items||[]).length} Badges</span>
            </div>
            <p class="text-[11px] t-mut leading-snug">Globale Icons für alle Statuseffekte (inkl. Erweitert) sowie Token-Markierungen für die Kampagnenkarte verwalten.</p>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" data-action="open-admin-icons" class="btn btn-pri flex-1 py-1.5 px-2.5 text-xs font-extrabold">🎨 Status-Icons</button>
            <button type="button" data-action="open-token-markers" class="btn bdr-acc bg-acc-soft text-acc flex-1 py-1.5 px-2.5 text-xs font-extrabold">🏷️ Token-Markierungen</button>
          </div>
        </div>

        <!-- Feedback-Ablage -->
        <div class="subcard p-3.5 space-y-2.5 flex flex-col justify-between">
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs sm:text-sm font-black text-acc">💬 Feedback-Ablage</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-acc-soft border bdr-acc text-acc tabular">${fbItems.length} offen • ${fbBacklog.length} Log</span>
            </div>
            <p class="text-[11px] t-mut leading-snug">Admin-Posteingang, Ordner, Mini-Chats und Benutzer-Backlogs verwalten.</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-action="open-feedback" class="btn btn-pri flex-1 py-1.5 px-3 text-xs font-extrabold">📥 Posteingang öffnen</button>
            <button type="button" data-action="open-fbadmin-win" data-tip="Feedback-Ablage als schwebendes Extrafenster öffnen" class="btn bdr-acc bg-acc-soft text-acc py-1.5 px-2.5 text-xs font-extrabold">🪟 Extrafenster</button>
          </div>
        </div>

        <!-- Lobby-Logo -->
        <div class="subcard p-3.5 space-y-2.5 flex flex-col justify-between">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-11 h-11 rounded-xl overflow-hidden border-2 bdr-acc bg-acc-soft flex items-center justify-center text-xl shrink-0 shadow">${safeImgUrl(logoUrl)?`<img src="${esc(safeImgUrl(logoUrl))}" class="w-full h-full object-cover" alt=""/>`:'🏰'}</div>
            <div class="min-w-0 flex-1">
              <div class="text-xs sm:text-sm font-black text-acc">🏰 Lobby-Logo</div>
              <p class="text-[11px] t-mut leading-snug">${logoUrl?'Benutzerdefiniertes Lobby-Bild aktiv (für alle sichtbar).':'Standard-Symbol aktiv – eigenes Bild hochladen.'}</p>
            </div>
          </div>
          <button type="button" data-action="pick-lobby-logo" class="btn bdr-acc bg-acc-soft text-acc w-full py-1.5 px-3 text-xs font-extrabold">🖼️ Lobby-Logo ändern / verwalten</button>
        </div>
      </div>

      <!-- 5. Benutzerverwaltung & Globale Spielleiter -->
      <div class="subcard st-admin-callout p-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
          <div>
            <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex flex-wrap items-center gap-1.5">${icon('users','w-4 h-4 text-[var(--st-warn)]')}<span>Benutzerverwaltung &amp; Globale Spielleiter</span><span class="st-badge-admin !py-0 !px-1.5 !text-[9px]" data-tip="Nur für Admin einsehbar und bearbeitbar">Nur Admin</span></div>
            <div class="text-[11px] t-mut">Profile einsehen, Spielleiter-Status vergeben, zufällige 12-stellige Einmal-Passwörter erzeugen oder Accounts entfernen.</div>
          </div>
          <span class="pill cursor-default text-[11px] py-0.5 px-2.5 tabular">${regUsers.length} Accounts</span>
        </div>

        <div class="p-2.5 rounded-lg bg-purple-500/10 border border-purple-400/35 space-y-1.5">
          <div class="text-[11px] font-bold st-txt-mlp flex items-center gap-1.5">${icon('shield','w-3.5 h-3.5')}<span>Globale Spielleiter (${globalGms.length}):</span></div>
          ${globalGms.length?`<div class="flex flex-wrap gap-1.5">${globalGms.map(g=>`<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-purple-500/25 border border-purple-400/50 st-txt-mlp text-xs font-bold"><span>${esc(g)}</span><button type="button" data-action="admin-toggle-gm" data-user="${esc(g)}" data-tip="Spielleiter-Status von „${esc(g)}“ entfernen" class="st-txt-danger hover:text-[var(--st-danger)] font-bold">${icon('close','w-3 h-3')}</button></span>`).join('')}</div>`:`<div class="text-[11px] t-mut">Derzeit keine globalen Spielleiter ernannt. Vergib den Status unten bei einem Account.</div>`}
        </div>

        ${regUsers.length?`<div class="space-y-1.5 max-h-72 overflow-y-auto pr-0.5" data-scroll-key="adminUsersList">${regUsers.map(u=>{
          const av=safeImgUrl(getUserAvatar(u));
          const gm=isGlobalGM(u);
          const targetIsSuper=isSuperAcc(u);
          const targetIsCo=isCoAdminAcc(u);
          const targetHas2fa=usersWith2faSet.has(u.toLowerCase());
          const canManageTargetAuth=!targetIsSuper&&(!targetIsCo||isSuper);
          return `<div class="p-2 rounded-xl bg-[var(--st-subtle)] border bdr-line flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              <button type="button" data-action="open-user-profile" data-user="${esc(u)}" data-tip="Benutzerprofil, User-ID &amp; Namenshistorie von „${esc(u)}“ öffnen" class="font-bold text-[var(--txt)] hover:text-acc hover:underline cursor-pointer inline-flex items-center gap-1.5 min-w-0">
                ${av?`<img src="${esc(av)}" class="w-6 h-6 rounded-full object-cover shrink-0 border border-[var(--st-bdr-strong)]" alt=""/>`:`<span class="w-6 h-6 rounded-full bg-[var(--st-elev)] border bdr-line inline-flex items-center justify-center shrink-0">${icon('user','w-3.5 h-3.5 t-mut')}</span>`}
                <span class="truncate">${esc(u)}</span>
              </button>
              ${targetIsSuper?`<span class="st-badge-admin !py-0 !px-1.5 !text-[9px]">${icon('crown','w-2.5 h-2.5')}<span>Inhaber</span></span>`:(targetIsCo?`<span class="st-chip is-acc">Co-Admin</span>`:'')}
              ${targetHas2fa?`<span class="st-chip is-ok">${icon('smartphone','w-2.5 h-2.5')}<span>2FA</span></span>`:''}
            </div>
            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
              <button type="button" data-action="admin-toggle-gm" data-user="${esc(u)}" data-tip="Spielleiter-Status für „${esc(u)}“ umschalten (nur durch Admin)" class="btn py-0.5 px-2 text-[11px] font-semibold ${gm?'border-purple-400/70 bg-purple-500/30 st-txt-mlp':'opacity-85 hover:text-[var(--st-mlp)]'}">${gm?'Spielleiter aktiv':'+ Spielleiter'}</button>
              ${canManageTargetAuth?`<button type="button" data-action="admin-reset-user-pw" data-user="${esc(u)}" data-tip="Zufälliges 12-stelliges Einmal-Passwort für „${esc(u)}“ erzeugen" class="btn py-0.5 px-2 text-[11px] font-semibold border-[var(--st-warn-b)] text-[var(--st-warn)]">${icon('key','w-3 h-3')}<span>Einmal-PW</span></button>
              ${targetHas2fa?renderAdminReset2faControlsHtml(u,true):''}
              <button type="button" data-action="admin-del-user" data-user="${esc(u)}" aria-label="Account ${esc(u)} löschen" data-tip="Account „${esc(u)}“ dauerhaft löschen" class="btn btn-err py-0.5 px-2 text-[11px] font-semibold">${icon('trash','w-3 h-3')}</button>`:`<span class="text-[10px] t-mut px-1">Geschützt</span>`}
            </div>
          </div>`;
        }).join('')}</div>`:`<div class="text-xs t-mut text-center py-3">Noch keine Spieler-Accounts registriert.</div>`}
      </div>
    </div>`;
    footHtml=`<button type="button" data-action="user-logout" data-tip="Sitzung auf diesem Gerät beenden" class="btn btn-err mr-auto">${icon('logout','w-3.5 h-3.5')}<span>Abmelden</span></button><button type="button" data-action="close-modal" class="btn btn-pri px-5">Schließen</button>`;
  }

  const swipeStripHtml=mob?'<div class="admin-swipe-strip" aria-hidden="true"><div class="ctx-sheet-handle" style="margin:0 auto"></div></div>':'';
  return `<div data-action="close-modal-bg" class="modal-backdrop"><div id="adminPanelModal" class="card modal-panel admin-modal-panel max-w-3xl p-0 shadow-2xl">${swipeStripHtml}<div class="modal-hdr ${mob?'admin-swipe-hdr':''} z-10 flex items-start sm:items-center justify-between gap-2 px-3.5 sm:px-5 pb-3 sm:pb-3.5 border-b bdr-line shrink-0" style="background:var(--surf2)"><div class="min-w-0 flex-1"><h2 class="text-base sm:text-lg font-extrabold break-words">${titleHtml}</h2><p class="text-xs t-mut break-words">${subHtml}</p></div><div class="flex flex-wrap items-center justify-end gap-1.5 shrink-0"><button type="button" data-action="close-modal" aria-label="Schließen" class="btn min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 py-1 px-2.5 font-black shrink-0">✕</button></div></div><div class="modal-body p-3.5 sm:p-5 space-y-4 text-xs sm:text-sm min-w-0">${bodyHtml}</div><div class="modal-foot z-10 px-3.5 sm:px-5 pt-3 border-t bdr-line flex flex-wrap items-center justify-end gap-2 shrink-0" style="background:var(--surf2)">${footHtml}</div></div></div>`;
}
let modalFocusReturn=null;
function rememberModalFocus(){
  const ae=document.activeElement;
  if(ae&&ae!==document.body&&!ae.closest?.('#modalMount')) modalFocusReturn=ae;
}
function restoreModalFocus(){
  const el=modalFocusReturn;
  modalFocusReturn=null;
  if(!el||!el.isConnected||typeof el.focus!=='function') return;
  requestAnimationFrame(()=>{ try{ el.focus({preventScroll:true}); }catch(e){} });
}
function focusModalDialog(root){
  const dlg=root?.querySelector?.('[role="dialog"]');
  const focusEl=dlg?.querySelector('input,select,textarea,button,[href]');
  if(!focusEl) return;
  requestAnimationFrame(()=>{ try{ focusEl.focus({preventScroll:true}); }catch(e){} });
}
function markModalDialog(root){
  const panel=root?.querySelector?.('.modal-panel');
  if(!panel) return;
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-modal','true');
  const title=panel.querySelector('h2');
  if(title){
    if(!title.id) title.id='modalTitle';
    panel.setAttribute('aria-labelledby', title.id);
  }
}
export function renderModal(fromRenderAll=false,resetScroll=false){
  hooks.hideTooltip?.();
  cleanupModalSwipe();
  const m=$('modalMount');
  if(CLOUD.viewingRemote&&UI.sheetLoaded&&!UI.inLobby&&!UI.inHome&&!UI.mapOpen&&['forms','customStatusEditor','customStatusTemplates','restAssist','editArmorTag','itemEditor'].includes(UI.modal)){
    UI.modal=null;
    toast('🔒 Nur Ansicht – Bearbeitungsdialoge sind auf diesem Charakterbogen gesperrt.');
  }
  syncBodyScrollLock();
  if(!UI.modal){
    const wasOpen=Boolean(m&&m.childElementCount);
    if(m){m.innerHTML=''; m.dataset.lastModalKey='';}
    if(wasOpen) restoreModalFocus();
    if(UI.inLobby&&!fromRenderAll){renderHeader();hooks.renderMain?.();}
    return;
  }
  const opening=!m?.childElementCount;
  if(opening) rememberModalFocus();
  const nextKey=getActiveModalScrollKey();
  const sameModalCtx=!resetScroll&&Boolean(m&&m.childElementCount>0&&m.dataset.lastModalKey&&m.dataset.lastModalKey===nextKey);
  const snap=sameModalCtx?captureScrollState(m):{winX:window.scrollX,winY:window.scrollY,rootTop:0,rootLeft:0,byKey:new Map(),yList:[],xList:[],anyScrolled:[]};
  renderModalBody(m,fromRenderAll);
  if(m){
    const hasPnBoxes=Boolean(m.querySelector('[data-pn-boxh]'));
    if(hasPnBoxes) autoSizePatchnoteBoxes(m);
    m.dataset.lastModalKey=UI.modal?getActiveModalScrollKey():'';
    if(sameModalCtx&&UI.modal){
      restoreScrollState(m,snap);
    }else{
      const mb=m.querySelector('.modal-body');
      if(mb){mb.scrollTop=0; mb.scrollLeft=0;}
      if(window.scrollY!==snap.winY||window.scrollX!==snap.winX){
        window.scrollTo(snap.winX,snap.winY);
      }
    }
    if(hasPnBoxes) requestAnimationFrame(()=>autoSizePatchnoteBoxes(m));
    if(UI.modal==='adminPanel'&&isMobileLayout()){
      const adminPanelEl=m.querySelector('#adminPanelModal');
      if(adminPanelEl){
        setModalSwipeCleanup(bindSwipeDownClose(adminPanelEl,'.admin-swipe-strip, .admin-swipe-hdr',()=>closeActiveModal()));
      }
    }
    markModalDialog(m);
    if((opening||resetScroll)&&!sameModalCtx) focusModalDialog(m);
  }
}
export function renderAdminIconsModalHtml(){
  if(!canManageIconsOrMarkers()){
    const lockBody=`<div class="subcard p-6 border-2 border-rose-500/40 bg-rose-500/10 text-center space-y-2">
      <div class="text-2xl">🔒</div>
      <div class="text-sm font-black st-txt-danger">Zugriff verweigert – Die Verwaltung globaler Icons ist Spielleitern und dem Admin vorbehalten.</div>
    </div>`;
    const lockFoot=`<button type="button" data-action="close-modal" class="btn btn-pri">Schließen</button>`;
    return modalShell('Statuseffekt-Icons verwalten','Globale Icons für Standard- &amp; erweiterte Statuseffekte zentral auf dem Server hinterlegen.',lockBody,lockFoot,'max-w-4xl');
  }
  const iconsMap=CUSTOM_ICONS?.icons||{};
  const totalSlots=SYSTEM_ICON_DEFS.length;
  const customCount=SYSTEM_ICON_DEFS.filter(d=>Boolean(iconsMap[d.key])).length;
  const statusDefs=SYSTEM_ICON_DEFS.filter(d=>d.group==='status');
  const baseStatusDefs=statusDefs.filter(d=>!STATUS_DEFS.find(s=>s.k===d.statusKey)?.extended);
  const extStatusDefs=statusDefs.filter(d=>Boolean(STATUS_DEFS.find(s=>s.k===d.statusKey)?.extended));
  const busy=Boolean(CUSTOM_ICONS.loading||CUSTOM_ICONS.saving);
  const renderTile=def=>{
    const hasCustom=Boolean(iconsMap[def.key]);
    const stDef=def.statusKey?STATUS_DEFS.find(x=>x.k===def.statusKey):null;
    const grpCol=stDef?(stDef.accent||S.attrColors?.[stDef.group]||'#38bdf8'):'#38bdf8';
    const pillCls=stDef?.isPos?'bg-emerald-500/20 st-txt-ok border-emerald-500/45 font-bold':'bg-rose-500/20 st-txt-danger border-rose-500/45 font-bold';
    const statusBadge=hasCustom
      ?`<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 st-txt-ok border border-emerald-400/50">✨ Custom aktiv</span>`
      :`<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 t-mut border bdr-line">Standard</span>`;
    const posNegBadge=stDef
      ?(stDef.extended
        ?`<span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-indigo-500/20 st-txt-mlp border border-indigo-400/40">Erweitert</span>`
        :(stDef.isPos
          ?`<span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-emerald-500/15 st-txt-ok border border-emerald-500/35">Positiv</span>`
          :`<span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-rose-500/15 st-txt-danger border border-rose-500/35">Negativ</span>`))
      :'';
    const attrTags=stDef
      ?(stDef.attrs||[]).map(ak=>`<span class="px-1.5 py-0.5 rounded text-[9px] font-black border" style="color:${esc(grpCol)};border-color:color-mix(in srgb,${esc(grpCol)} 45%,transparent);background:color-mix(in srgb,${esc(grpCol)} 14%,transparent)">${ak}</span>`).join('')
      :'';
    return `<div data-admin-icon-drop="${esc(def.key)}" class="subcard p-3 flex items-start gap-3 border transition-all ${hasCustom?'border-amber-400/50 bg-amber-500/5':'bdr-line'}" style="border-left:4px solid ${esc(grpCol)}">
      <div class="flex flex-col items-center gap-1.5 shrink-0">
        <div class="w-14 h-14 rounded-xl border bdr-line bg-[var(--st-subtle)] flex items-center justify-center shadow-inner overflow-hidden" style="background-image:linear-gradient(45deg,rgba(255,255,255,.05) 25%,transparent 25%,transparent 75%,rgba(255,255,255,.05) 75%),linear-gradient(45deg,rgba(255,255,255,.05) 25%,transparent 25%,transparent 75%,rgba(255,255,255,.05) 75%);background-size:12px 12px;background-position:0 0,6px 6px">
          ${renderSystemIconHtml(def.key,'w-10 h-10')}
        </div>
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] leading-none max-w-[116px] truncate ${pillCls}" data-tip="Vorschau in Originalgröße (16×16 px)">
          ${renderSystemIconHtml(def.key,'w-4 h-4')}
          <span class="truncate">${esc(def.label)}</span>
        </span>
      </div>
      <div class="min-w-0 flex-1 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            <span class="font-black text-sm truncate">${esc(def.label)}</span>
            ${posNegBadge}
            ${attrTags}
          </div>
          ${statusBadge}
        </div>
        <div class="text-[10px] t-mut font-mono truncate opacity-75">Key: ${esc(def.key)}</div>
        <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
          <button type="button" data-action="admin-icon-pick" data-ikey="${esc(def.key)}" ${busy?'disabled':''} class="btn btn-pri py-1 px-2.5 text-xs font-extrabold">📁 Bild hochladen</button>
          ${hasCustom?`<button type="button" data-action="admin-icon-reset" data-ikey="${esc(def.key)}" ${busy?'disabled':''} data-tip="Custom-Icon entfernen und Standard-SVG wiederherstellen" class="btn btn-err py-1 px-2.5 text-xs font-bold">↺ Standard</button>`:''}
        </div>
      </div>
    </div>`;
  };
  const body=`<div class="space-y-4">
    <div class="subcard p-3 space-y-2.5 border bdr-acc/50 bg-[var(--st-subtle)]">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="pill cursor-default text-xs py-1 px-2.5 border-amber-400/60 bg-amber-500/15 st-txt-warn font-black tabular">🎨 ${customCount} / ${totalSlots} Custom-Icons aktiv</span>
          ${CUSTOM_ICONS.lastLoadedTs?`<span class="text-[11px] t-mut tabular">Stand: ${esc(CUSTOM_ICONS.lastLoadedTs)}</span>`:''}
          ${CUSTOM_ICONS.saving?`<span class="text-xs font-extrabold st-txt-warn animate-pulse">⏳ Speichert auf Server...</span>`:CUSTOM_ICONS.loading?`<span class="text-xs font-extrabold st-txt-info animate-pulse">⏳ Lädt vom Server...</span>`:''}
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-action="admin-icons-refresh" ${busy?'disabled':''} class="btn py-1 px-2.5 text-xs font-bold">🔄 Vom Server laden</button>
          ${customCount>0?(UI.confirmResetAllIcons
            ?`<span class="inline-flex items-center gap-1"><button type="button" data-action="admin-icons-confirm-reset-all" ${busy?'disabled':''} class="btn bg-rose-600 text-white border-rose-600 py-1 px-2.5 text-xs font-black">Alle auf Standard? (2/2)</button><button type="button" data-action="admin-icons-cancel-reset-all" class="btn py-1 px-2 text-xs">✕</button></span>`
            :`<button type="button" data-action="admin-icons-ask-reset-all" ${busy?'disabled':''} class="btn btn-err py-1 px-2.5 text-xs font-bold">↺ Alle zurücksetzen</button>`
          ):''}
        </div>
      </div>
      <p class="text-[11px] t-mut leading-relaxed">Empfohlen: Quadratische PNG-, WebP- oder SVG-Icons mit transparentem Hintergrund (werden kompakt auf 128×128 px skaliert und auf dem Server gespeichert). Alle Statuseffekt-Icons (Standard &amp; Erweitert) erscheinen bei Aktivierung automatisch als Miniatur-Badges an den Charakter-Tokens auf der Kampagnenkarte!</p>
      ${CUSTOM_ICONS.error?`<div class="p-2 rounded-lg border border-amber-400/50 bg-amber-500/10 st-txt-warn text-xs font-semibold">⚠️ ${esc(CUSTOM_ICONS.error)}</div>`:''}
    </div>
    <section class="space-y-2.5">
      <div class="flex items-center justify-between gap-2 border-b bdr-line pb-1.5">
        <h4 class="text-xs sm:text-sm font-black text-acc uppercase tracking-wider">⚡ Standard-Statuseffekte (${baseStatusDefs.length})</h4>
        <span class="text-[11px] t-mut">Attributbogen &amp; Karten-Tokens</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">${baseStatusDefs.map(renderTile).join('')}</div>
    </section>
    <section class="space-y-2.5">
      <div class="flex items-center justify-between gap-2 border-b bdr-line pb-1.5">
        <h4 class="text-xs sm:text-sm font-black st-txt-mlp uppercase tracking-wider">🧩 Erweiterte Statuseffekte (${extStatusDefs.length})</h4>
        <span class="text-[11px] t-mut">Erweitert-Fenster &amp; Karten-Tokens</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">${extStatusDefs.map(renderTile).join('')}</div>
    </section>
  </div>`;
  const backBtn=UI.adminReturnModal==='adminPanel'
    ?`<button type="button" data-action="admin-return-panel" class="btn mr-auto">← Zurück zum Admin-Fenster</button>`
    :(UI.adminReturnModal==='settings'?`<button type="button" data-action="open-settings" class="btn mr-auto">← Zurück zu Optionen</button>`:'');
  const foot=`${backBtn}<button type="button" data-action="close-modal" class="btn btn-pri">Schließen</button>`;
  return modalShell('Statuseffekt-Icons verwalten','Globale Icons für Standard- &amp; erweiterte Statuseffekte zentral auf dem Server verwalten.',body,foot,'max-w-4xl');
}

function renderTokenMarkersModalHtml(){
  if(!canManageIconsOrMarkers()){
    const lockBody=`<div class="subcard p-6 border-2 border-rose-500/40 bg-rose-500/10 text-center space-y-2">
      <div class="text-2xl">🔒</div>
      <div class="text-sm font-black st-txt-danger">Zugriff verweigert – Karten-Markierungen können nur von Spielleitern oder dem Admin verwaltet werden.</div>
    </div>`;
    return modalShell('Karten-Markierungen (Token-Badges)','Markierungs-Symbole für Spieler-Tokens auf der Kampagnenkarte importieren und sortieren.',lockBody,`<button type="button" data-action="close-modal" class="btn btn-pri">Schließen</button>`,'max-w-4xl');
  }
  const allItems=Array.isArray(TOKEN_MARKERS?.items)?TOKEN_MARKERS.items:[];
  const curLow=String(CLOUD.currentUser||'').trim().toLowerCase();
  const visibleItems=CLOUD.isAdmin
    ?allItems
    :allItems.filter(m=>m&&((m.scope==='global'||!m.owner)||String(m.owner||'').trim().toLowerCase()===curLow));
  const existingIds=new Set(allItems.map(m=>m?.id).filter(Boolean));
  const missingDefaults=DEFAULT_TOKEN_MARKERS.filter(d=>!existingIds.has(d.id));
  const myCamps=getGmManageableCampaigns(CLOUD.currentUser);
  const scopeInfo=CLOUD.isAdmin
    ?'👑 Als Admin importierte Symbole sind in <strong>allen Kampagnen</strong> für Spieler-Tokens verfügbar.'
    :`🎲 Als Spielleiter importierte Symbole erscheinen automatisch in <strong>allen Kampagnen, auf die du Zugriff hast</strong>${myCamps.length?` (${myCamps.map(c=>esc(c.name)).join(', ')})`:' (inkl. Allgemein)'}.`;
  const busy=Boolean(TOKEN_MARKERS.loading||TOKEN_MARKERS.saving);
  const tilesHtml=visibleItems.length
    ?`<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5" id="tokenMarkerList">
      ${visibleItems.map((m,idx)=>{
        const canDel=canDeleteTokenMarker(m);
        const isSpecialX=m.id===SPECIAL_NEUTRALIZED_MARKER_ID;
        const ownerTxt=isSpecialX?'✖ Spezial · Vollbild-X':(m.isDefault?'⭐ Standard-Badge':(m.scope==='global'||!m.owner?'👑 Global (Admin)':`🎲 ${m.owner}`));
        return `<div draggable="true" data-drag-tmarker="${esc(m.id)}" data-drop-tmarker="${esc(m.id)}" class="subcard p-2.5 flex flex-col gap-2 border ${isSpecialX?'border-rose-500/60 bg-rose-500/5':'bdr-line'} hover:border-sky-400/60 transition-all cursor-grab active:cursor-grabbing select-none">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="px-1.5 py-1 rounded bg-[var(--st-subtle)] border bdr-line t-mut text-xs font-black shrink-0" data-tip="Ziehen zum Ändern der Auswahlreihenfolge">⠿</span>
            <div class="relative w-12 h-12 rounded-xl border ${isSpecialX?'border-rose-500/60':'bdr-line'} bg-[var(--st-subtle)] flex items-center justify-center shrink-0 overflow-hidden" style="background-image:linear-gradient(45deg,rgba(255,255,255,.05) 25%,transparent 25%,transparent 75%,rgba(255,255,255,.05) 75%),linear-gradient(45deg,rgba(255,255,255,.05) 25%,transparent 25%,transparent 75%,rgba(255,255,255,.05) 75%);background-size:10px 10px;background-position:0 0,5px 5px">
              <img src="${esc(m.url)}" alt="" class="w-9 h-9 object-contain pointer-events-none"/>
            </div>
            <div class="min-w-0 flex-1 space-y-1">
              <input data-tmarker-name="${esc(m.id)}" type="text" value="${esc(m.name||'')}" placeholder="Bezeichnung (Tooltip)..." class="inp w-full py-1 px-2 text-xs font-bold"/>
              <div class="flex items-center justify-between gap-1 text-[10px] ${isSpecialX?'st-txt-danger font-extrabold':'t-mut'}">
                <span class="truncate">${esc(ownerTxt)}</span>
                ${isSpecialX
                  ?`<span class="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/50 st-txt-danger text-[9px] font-black shrink-0" data-tip="Legt ein großes rotes X quer über den gesamten Token (exklusiv für diesen Badge)">Über Token</span>`
                  :`<span class="inline-flex items-center gap-1 shrink-0" data-tip="Miniatur-Vorschau am Token (14×14 px)">
                  <span>Badge:</span>
                  <span class="w-4 h-4 rounded-full bg-[var(--surf2)] border border-[var(--st-bdr-strong)] inline-flex items-center justify-center overflow-hidden"><img src="${esc(m.url)}" alt="" class="w-3 h-3 object-contain pointer-events-none"/></span>
                </span>`}
              </div>
            </div>
          </div>
          <div class="flex items-center justify-between gap-1.5 pt-1.5 border-t bdr-line">
            <div class="flex items-center gap-1">
              <span class="text-[10px] font-black t-mut tabular mr-1">#${idx+1}</span>
              <button type="button" data-action="token-marker-move" data-id="${esc(m.id)}" data-dir="-1" ${idx<=0||busy?'disabled':''} data-tip="In der Reihenfolge nach vorne" class="btn w-7 h-7 p-0 text-xs font-black">▲</button>
              <button type="button" data-action="token-marker-move" data-id="${esc(m.id)}" data-dir="1" ${idx>=visibleItems.length-1||busy?'disabled':''} data-tip="In der Reihenfolge nach hinten" class="btn w-7 h-7 p-0 text-xs font-black">▼</button>
            </div>
            ${canDel?`<button type="button" data-action="token-marker-del" data-id="${esc(m.id)}" ${busy?'disabled':''} data-tip="Markierungs-Symbol dauerhaft entfernen" class="btn btn-err py-1 px-2 text-xs font-bold">🗑️ Löschen</button>`:`<span class="text-[10px] t-mut italic">Admin-Symbol</span>`}
          </div>
        </div>`;
      }).join('')}
    </div>`
    :`<div class="subcard border-dashed p-8 text-center space-y-2 text-xs t-mut">
      <div class="text-2xl">🏷️</div>
      <div class="font-extrabold text-sm text-acc">Noch keine Karten-Markierungen vorhanden.</div>
      <div>Klicke oben auf <strong>„📁 Bilder importieren“</strong>, stelle die <strong>Standard-Badges</strong> wieder her oder ziehe PNG-/WebP-/SVG-Icons direkt in dieses Fenster.</div>
    </div>`;
  const body=`<div id="tokenMarkerDropZone" class="space-y-4">
    <div class="subcard p-3 space-y-2.5 border bdr-acc/50 bg-[var(--st-subtle)]">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="pill cursor-default text-xs py-1 px-2.5 border-sky-400/60 bg-sky-500/15 st-txt-info font-black tabular">🏷️ ${visibleItems.length} ${visibleItems.length===1?'Symbol':'Symbole'}</span>
          ${TOKEN_MARKERS.lastLoadedTs?`<span class="text-[11px] t-mut tabular">Stand: ${esc(TOKEN_MARKERS.lastLoadedTs)}</span>`:''}
          ${TOKEN_MARKERS.saving?`<span class="text-xs font-extrabold st-txt-warn animate-pulse">⏳ Speichert auf Server...</span>`:TOKEN_MARKERS.loading?`<span class="text-xs font-extrabold st-txt-info animate-pulse">⏳ Lädt vom Server...</span>`:''}
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-action="token-marker-pick" ${busy?'disabled':''} class="btn btn-pri py-1.5 px-3 text-xs font-black">📁 Bilder importieren</button>
          ${missingDefaults.length?`<button type="button" data-action="token-markers-restore-defaults" ${busy?'disabled':''} data-tip="Fehlende Standard-Badges wieder hinzufügen (eigene Badges bleiben erhalten)" class="btn py-1.5 px-2.5 text-xs font-bold border-sky-400/50 bg-sky-500/15 st-txt-info">↺ Standard-Badges (+${missingDefaults.length})</button>`:''}
          <button type="button" data-action="token-markers-refresh" ${busy?'disabled':''} class="btn py-1.5 px-2.5 text-xs font-bold">🔄 Aktualisieren</button>
        </div>
      </div>
      <p class="text-[11px] t-mut leading-relaxed">${scopeInfo} Ziehe Kacheln per <strong>Drag &amp; Drop</strong>, um die Auswahlreihenfolge für Spieler festzulegen, oder ziehe neue Bilddateien direkt hier hinein.</p>
      ${TOKEN_MARKERS.error?`<div class="p-2 rounded-lg border border-amber-400/50 bg-amber-500/10 st-txt-warn text-xs font-semibold">⚠️ ${esc(TOKEN_MARKERS.error)}</div>`:''}
    </div>
    ${tilesHtml}
  </div>`;
  const backBtn=UI.adminReturnModal==='adminPanel'
    ?`<button type="button" data-action="admin-return-panel" class="btn mr-auto">← Zurück zum Admin-Fenster</button>`
    :(UI.adminReturnModal==='settings'?`<button type="button" data-action="open-settings" class="btn mr-auto">← Zurück zu Optionen</button>`:'');
  const foot=`${backBtn}<button type="button" data-action="close-modal" class="btn btn-pri">Schließen</button>`;
  return modalShell('Karten-Markierungen (Token-Badges)','Symbole importieren, per Drag &amp; Drop sortieren und für Spieler-Tokens auf der Kampagnenkarte bereitstellen.',body,foot,'max-w-4xl');
}

export function renderModalBody(m,fromRenderAll=false){
  if(UI.modal==='adminTempPw'&&UI.adminResetPwResult){
    const info=UI.adminResetPwResult;
    const body=`<div class="space-y-4">
      <div class="subcard p-4 border border-[var(--st-warn-b)] bg-[var(--st-warn-s)] space-y-2.5">
        <div class="flex items-start gap-2.5">
          ${icon('key','w-5 h-5 text-[var(--st-warn)] shrink-0 mt-0.5')}
          <div class="min-w-0 space-y-1">
            <div class="font-bold text-sm text-[var(--txt)]">Einmal-Passwort für „${esc(info.user||'')}“</div>
            <p class="text-xs t-mut leading-relaxed">Gib dieses zufällige Passwort einmalig weiter. Alle bisherigen Sitzungen dieses Accounts wurden sofort beendet. Beim nächsten Login muss der Spieler zwingend ein eigenes neues Passwort vergeben.</p>
          </div>
        </div>
        <div class="p-3 rounded-lg bg-[var(--surf)] border bdr-line flex flex-wrap items-center justify-between gap-2">
          <code class="text-base sm:text-lg font-mono font-bold text-acc select-all break-all tracking-wider">${esc(info.tempPassword||'')}</code>
          <button type="button" data-action="copy-temp-pw" class="btn btn-pri py-1.5 px-3 text-xs font-bold shrink-0">${icon('copy','w-3.5 h-3.5')}<span>Kopieren</span></button>
        </div>
      </div>
    </div>`;
    const foot=`${UI.adminReturnModal==='adminPanel'?`<button type="button" data-action="admin-return-panel" class="btn mr-auto">${icon('chevronLeft','w-3.5 h-3.5')}<span>Zurück zum Admin-Fenster</span></button>`:''}<button type="button" data-action="close-modal" class="btn btn-pri px-5">Fertig</button>`;
    m.innerHTML=modalShell('Einmal-Passwort erstellt','Dieses Passwort wird nur jetzt angezeigt',body,foot,'max-w-lg');
    return;
  }
  if(UI.modal==='forcePasswordChange'){
    const body=`<div class="space-y-4">
      <div class="subcard p-3.5 border border-[var(--st-warn-b)] bg-[var(--st-warn-s)] flex items-start gap-2.5 text-xs">
        ${icon('lock','w-4 h-4 text-[var(--st-warn)] shrink-0 mt-0.5')}
        <p class="t-mut leading-relaxed">Du hast dich mit einem Einmal-Passwort angemeldet. Bitte lege jetzt dein persönliches neues Passwort fest (mindestens 8 Zeichen), um fortzufahren.</p>
      </div>
      <form id="formForceChangePw" class="space-y-3">
        <div>
          <label for="inpForceNewPass" class="block text-[10px] font-bold t-mut mb-1">NEUES PASSWORT (MIND. 8 ZEICHEN)</label>
          <div class="st-pass-wrap">
            <input id="inpForceNewPass" type="password" autocomplete="new-password" placeholder="Mindestens 8 Zeichen..." class="inp w-full py-2.5 px-3 text-xs sm:text-sm font-semibold"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpForceNewPass" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
          </div>
        </div>
        <div>
          <label for="inpForceNewPass2" class="block text-[10px] font-bold t-mut mb-1">NEUES PASSWORT WIEDERHOLEN</label>
          <div class="st-pass-wrap">
            <input id="inpForceNewPass2" type="password" autocomplete="new-password" placeholder="Passwort wiederholen..." class="inp w-full py-2.5 px-3 text-xs sm:text-sm font-semibold"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpForceNewPass2" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
          </div>
        </div>
        ${UI.forcePwError?`<div role="alert" class="st-alert-err text-xs font-semibold flex items-center gap-2">${icon('alertTriangle','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.forcePwError)}</span></div>`:''}
        <button type="submit" class="btn btn-ok w-full py-2.5 px-4 text-xs sm:text-sm font-bold">${icon('save','w-3.5 h-3.5')}<span>Neues Passwort speichern</span></button>
      </form>
    </div>`;
    m.innerHTML=`<div class="modal-backdrop"><div class="card modal-panel max-w-md p-0 shadow-2xl"><div class="modal-hdr z-10 flex items-start justify-between gap-2 px-4 sm:px-5 pb-3 border-b bdr-line shrink-0" style="background:var(--surf2)"><div class="min-w-0 flex-1"><h2 class="text-base sm:text-lg font-extrabold break-words">Neues Passwort festlegen</h2><p class="text-xs t-mut break-words">Erforderlich nach Einmal-Passwort-Login</p></div></div><div class="modal-body p-4 sm:p-5 space-y-4 text-xs sm:text-sm min-w-0">${body}</div><div class="modal-foot z-10 px-4 sm:px-5 pt-3 border-t bdr-line flex flex-wrap items-center justify-between gap-2 shrink-0" style="background:var(--surf2)"><button type="button" data-action="user-logout" class="btn btn-ghost text-xs hover:text-[var(--st-danger)]">${icon('logout','w-3.5 h-3.5')}<span>Abmelden</span></button></div></div></div>`;
    return;
  }
  if(UI.modal==='emergencyRecovery'){
    const superKey=String(CLOUD.superAdminKey||'snikkas').trim().toLowerCase();
    const superLbl=superKey?superKey.charAt(0).toUpperCase()+superKey.slice(1):'Snikkas';
    const body=`<div class="space-y-4">
      <div class="subcard p-3.5 border border-[var(--st-bdr-strong)] flex items-start gap-2.5 text-xs">
        ${icon('shield','w-4 h-4 text-[var(--st-warn)] shrink-0 mt-0.5')}
        <p class="t-mut leading-relaxed">Nur für den Inhaber (<strong class="text-[var(--txt)]">${esc(superLbl)}</strong>): Funktioniert ausschließlich, solange in Netlify temporär die Umgebungsvariable <code class="font-mono">ADMIN_RECOVERY_CODE</code> (mind. 20 Zeichen) gesetzt ist.</p>
      </div>
      ${UI.recoveryWarning?`<div role="status" class="p-3 rounded-lg border border-[var(--st-warn-b)] bg-[var(--st-warn-s)] text-[var(--st-warn)] text-xs font-semibold flex items-start gap-2">${icon('alertTriangle','w-4 h-4 shrink-0 mt-0.5')}<span>${esc(UI.recoveryWarning)}</span></div>`:''}
      <form id="formEmergencyRecovery" class="space-y-3">
        <div>
          <label for="inpRecoveryCode" class="block text-[10px] font-bold t-mut mb-1">WIEDERHERSTELLUNGSCODE (AUS NETLIFY)</label>
          <div class="st-pass-wrap">
            <input id="inpRecoveryCode" type="password" autocomplete="off" spellcheck="false" placeholder="ADMIN_RECOVERY_CODE eingeben..." class="inp w-full py-2.5 px-3 text-xs sm:text-sm font-mono font-semibold"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpRecoveryCode" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
          </div>
        </div>
        <div>
          <label for="inpRecoveryNewPass" class="block text-[10px] font-bold t-mut mb-1">NEUES PASSWORT (MIND. 8 ZEICHEN)</label>
          <div class="st-pass-wrap">
            <input id="inpRecoveryNewPass" type="password" autocomplete="new-password" placeholder="Mindestens 8 Zeichen..." class="inp w-full py-2.5 px-3 text-xs sm:text-sm font-semibold"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpRecoveryNewPass" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
          </div>
        </div>
        <div>
          <label for="inpRecoveryNewPass2" class="block text-[10px] font-bold t-mut mb-1">NEUES PASSWORT WIEDERHOLEN</label>
          <div class="st-pass-wrap">
            <input id="inpRecoveryNewPass2" type="password" autocomplete="new-password" placeholder="Passwort wiederholen..." class="inp w-full py-2.5 px-3 text-xs sm:text-sm font-semibold"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpRecoveryNewPass2" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
          </div>
        </div>
        <label class="flex items-center gap-2 text-xs t-mut cursor-pointer select-none">
          <input id="chkRecoveryReset2fa" type="checkbox" class="rounded"/>
          <span>Aktivierte Zwei-Faktor-Authentifizierung (2FA) ebenfalls zurücksetzen</span>
        </label>
        ${UI.recoveryError?`<div role="alert" class="st-alert-err text-xs font-semibold flex items-center gap-2">${icon('alertTriangle','w-3.5 h-3.5 shrink-0')}<span>${esc(UI.recoveryError)}</span></div>`:''}
        <button type="submit" class="btn btn-pri w-full py-2.5 px-4 text-xs sm:text-sm font-bold">${icon('key','w-3.5 h-3.5')}<span>Inhaber-Zugang wiederherstellen</span></button>
      </form>
    </div>`;
    m.innerHTML=modalShell('Inhaber-Notfall-Wiederherstellung','Temporärer Zugang über Netlify-Umgebungsvariable',body,'<button type="button" data-action="close-modal" class="btn px-5">Schließen</button>','max-w-lg');
    return;
  }
  if(UI.modal==='accountStats'){
    m.innerHTML=modalShell('Statistiken','Spielzeit des eigenen Profils und optionale Stats je Charakter. Reset einzeln oder alles. Gelöschte Bögen verschwinden hier.',renderAccountStatsBody(),'<button type="button" data-action="close-modal" class="btn btn-pri px-5">Fertig</button>','max-w-2xl');
    return;
  }
  if(UI.modal==='campSort'){
    const camps=getAccessibleCampaigns(CLOUD.currentUser);
    const hasCustom=getUserCampaignOrder(CLOUD.currentUser).length>0;
    const rowsHtml=camps.length
      ?camps.map((c,idx)=>{
        const isDef=c.id==='default';
        const lbl=isDef?(c.name||'Ohne Kampagne / Allgemein'):(c.name||'Kampagne');
        const dotCol=isHex(c.bgColor)?c.bgColor:(isHex(c.color)?c.color:'');
        return `<div class="subcard p-2.5 flex items-center justify-between gap-2 min-w-0">
          <div class="flex items-center gap-2.5 min-w-0 flex-1">
            <span class="text-[11px] font-bold t-mut w-5 text-center tabular shrink-0">${idx+1}.</span>
            ${c.img?`<img src="${esc(c.img)}" alt="" class="w-6 h-6 rounded-md object-cover shrink-0"/>`:(isDef?icon('globe','w-4 h-4 t-mut shrink-0'):`<span class="sb-camp-dot" ${dotCol?`style="--camp-c:${esc(dotCol)}"`:''} aria-hidden="true"></span>`)}
            <span class="font-bold text-xs sm:text-sm truncate">${esc(lbl)}</span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-action="move-user-camp" data-id="${esc(c.id)}" data-dir="-1" ${idx===0?'disabled':''} aria-label="${esc(lbl)} nach oben verschieben" class="btn min-w-[38px] min-h-[38px] sm:min-w-[32px] sm:min-h-[32px] p-0 inline-flex items-center justify-center">${icon('arrowUp','w-4 h-4')}</button>
            <button type="button" data-action="move-user-camp" data-id="${esc(c.id)}" data-dir="1" ${idx===camps.length-1?'disabled':''} aria-label="${esc(lbl)} nach unten verschieben" class="btn min-w-[38px] min-h-[38px] sm:min-w-[32px] sm:min-h-[32px] p-0 inline-flex items-center justify-center">${icon('arrowDown','w-4 h-4')}</button>
          </div>
        </div>`;
      }).join('')
      :'<div class="text-xs t-mut py-4 text-center">Keine Kampagnen verfügbar.</div>';
    m.innerHTML=modalShell(
      'Kampagnen sortieren',
      'Eigene Ansicht – gilt nur für dein Konto (Lobby, Seitenleiste & Startseite).',
      `<div class="space-y-2">${rowsHtml}</div>`,
      `<button type="button" data-action="sort-user-camps-az" class="btn py-1.5 px-3 text-xs">A–Z</button><button type="button" data-action="reset-user-camp-order" ${hasCustom?'':'disabled'} class="btn py-1.5 px-3 text-xs mr-auto">${icon('rotateCcw','w-3.5 h-3.5')}<span>Standard</span></button><button type="button" data-action="close-modal" class="btn btn-pri px-5">Fertig</button>`,
      'max-w-lg'
    );
    return;
  }
  if(UI.modal==='adminPanel'){
    m.innerHTML=renderAdminPanelModalHtml();
    return;
  }
  if(UI.modal==='adminIcons'){
    if(!canManageIconsOrMarkers()){
      UI.modal=null;
      UI.confirmResetAllIcons=false;
      m.innerHTML='';
      if(UI.inLobby&&!fromRenderAll){renderHeader();hooks.renderMain?.();}
      return;
    }
    m.innerHTML=renderAdminIconsModalHtml();
    return;
  }
  if(UI.modal==='tokenMarkers'){
    if(!canManageIconsOrMarkers()){
      UI.modal=null;
      m.innerHTML='';
      if(UI.inLobby&&!fromRenderAll){renderHeader();hooks.renderMain?.();}
      return;
    }
    m.innerHTML=renderTokenMarkersModalHtml();
    return;
  }
  if(UI.modal==='userProfile'){
    if(ensureAllRegistryUsers()) saveRegistryLocal();
    const rawTarget=String(UI.profileUser||'').trim();
    const targetKey=findUserKeyByName(rawTarget)||findUserKeyById(rawTarget);
    if(!targetKey||!canViewUserProfile(targetKey)||!CLOUD.registry?.users?.[targetKey]||CLOUD.registry.users[targetKey]._deleted){
      UI.modal=null;
      UI.profileUser='';
      m.innerHTML='';
      if(UI.inLobby&&!fromRenderAll){renderHeader();hooks.renderMain?.();}
      return;
    }
    UI.profileUser=targetKey;
    const rec=CLOUD.registry.users[targetKey];
    const isSelf=Boolean(CLOUD.currentUser&&CLOUD.currentUser.trim().toLowerCase()===targetKey.toLowerCase());
    const isGm=isGlobalGM(targetKey);
    const isTargetAdmin=Boolean(CLOUD.isAdmin===true&&isSelf);
    const targetLow=targetKey.toLowerCase();
    const delSet=new Set(Array.isArray(CLOUD.registry?.deletedCharIds)?CLOUD.registry.deletedCharIds:[]);
    const ownedCharIds=new Set();
    Object.entries(CLOUD.registry?.claims||{}).forEach(([cid,own])=>{
      if(cid&&!delSet.has(cid)&&String(own||'').trim().toLowerCase()===targetLow) ownedCharIds.add(cid);
    });
    (CLOUD.list||[]).forEach(ch=>{
      if(ch&&ch.id&&!delSet.has(ch.id)&&String(getCharOwner(ch.id)||ch.owner||'').trim().toLowerCase()===targetLow) ownedCharIds.add(ch.id);
    });
    const ownedRows = [...ownedCharIds].map(cid => {
      const ch = (CLOUD.list || []).find(x => x && x.id === cid && !isEnemySheet(x.id));
      const campId = getCharCampaignId(cid);
      const camp = getCampaigns().find(c => c && c.id === campId);
      const campLbl = !camp || camp.id === 'default' ? 'Ohne Kampagne' : (camp.name || 'Kampagne');
      return {
        id: cid,
        name: String(ch?.name || '').trim() || 'Unbenannter Held',
        live: Boolean(ch),
        where: ch ? `${campLbl}${isCharLobbyVisible(cid) ? '' : ', nur Startseite'}` : 'kein geladener Bogen'
      };
    });
    const openable = ownedRows.filter(r => r.live);
    const missing = ownedRows.filter(r => !r.live);
    const ownCharCnt = openable.length;
    const ownCharTip = [
      ...openable.map(r => `${r.name} — ${r.where}`),
      ...(missing.length ? [`${missing.length} Zuordnung${missing.length === 1 ? '' : 'en'} ohne geladenen Bogen`] : [])
    ].join('\n') || 'Keine eigenen Charaktere';
    const avatarUrl=String(rec.avatar||'');
    const createdAt=String(rec.createdAt||'').trim();
    const userIdVal=String(rec.userId||'').trim();
    let adminHistoryHtml='';
    if(CLOUD.isAdmin===true){
      const rawHist=Array.isArray(rec.nameHistory)?rec.nameHistory:[];
      const hist=[...rawHist].reverse().sort((a,b)=>toInt(b.atMs,0)-toInt(a.atMs,0));
      adminHistoryHtml=`<div class="subcard p-3.5 space-y-2.5 border border-amber-400/50 bg-amber-500/10">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs sm:text-sm font-black st-txt-warn flex items-center gap-1.5"><span>📜 Namenshistorie</span><span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-500/20 border border-amber-400/40">👑 Nur Admin</span></div>
          <span class="text-[11px] t-mut tabular">${hist.length} ${hist.length===1?'Wechsel':'Wechsel'}</span>
        </div>
        ${hist.length?`<div class="space-y-1.5 max-h-52 overflow-y-auto pr-1">${hist.map(h=>`<div class="p-2 rounded-lg bg-[var(--st-subtle)] border bdr-line flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-1.5 font-bold min-w-0">
            <span class="t-mut line-through break-all">${esc(h.from||'—')}</span>
            <span class="text-amber-400 font-black">→</span>
            <span class="st-txt-ok font-black break-all">${esc(h.to||'—')}</span>
          </div>
          <span class="text-[11px] t-mut tabular shrink-0">🕒 ${esc(h.at||'—')}</span>
        </div>`).join('')}</div>`:`<div class="text-xs t-mut italic py-1">Noch keine Namensänderungen protokolliert.</div>`}
      </div>`;
    }
    const superKeyProf=String(CLOUD.superAdminKey||'snikkas').trim().toLowerCase();
    const targetIsSuperProf=targetKey.toLowerCase()===superKeyProf;
    const coAdminSetProf=new Set((Array.isArray(CLOUD.coAdmins)?CLOUD.coAdmins:[]).map(x=>String(x||'').trim().toLowerCase()).filter(Boolean));
    const usersWith2faSetProf=new Set((Array.isArray(CLOUD.usersWith2fa)?CLOUD.usersWith2fa:[]).map(x=>String(x||'').trim().toLowerCase()).filter(Boolean));
    const targetHas2faProf=isSelf?Boolean(CLOUD.has2fa):usersWith2faSetProf.has(targetKey.toLowerCase());
    const targetIsCoProf=!targetIsSuperProf&&coAdminSetProf.has(targetKey.toLowerCase());
    const canAdminResetTarget=!targetIsSuperProf&&(!targetIsCoProf||CLOUD.isSuperAdmin===true);
    const canRenameTarget=!(targetIsSuperProf&&CLOUD.isSuperAdmin!==true)&&!(targetIsCoProf&&!isSelf&&CLOUD.isSuperAdmin!==true);
    const pwOrAdminSecHtml=isSelf?`<div class="subcard p-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs sm:text-sm font-bold text-acc flex items-center gap-1.5">${icon('key','w-4 h-4')}<span>Passwort ändern</span></div>
          <button type="button" data-action="user-logout-all" class="btn btn-ghost py-1 px-2 text-[11px] font-semibold hover:text-[var(--st-danger)]">${icon('shield','w-3.5 h-3.5')}<span>Alle Geräte abmelden</span></button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
          <div class="st-pass-wrap">
            <input id="inpProfileCurPass" type="password" autocomplete="current-password" placeholder="Aktuelles Passwort..." class="inp w-full text-xs sm:text-sm font-semibold py-2"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpProfileCurPass" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
          </div>
          <div class="st-pass-wrap">
            <input id="inpProfileNewPass" type="password" autocomplete="new-password" placeholder="Neues (mind. 8 Zeichen)..." class="inp w-full text-xs sm:text-sm font-semibold py-2"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpProfileNewPass" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
          </div>
          <div class="st-pass-wrap">
            <input id="inpProfileNewPass2" type="password" autocomplete="new-password" placeholder="Wiederholen..." class="inp w-full text-xs sm:text-sm font-semibold py-2"/>
            <button type="button" data-action="toggle-pass-vis" data-target="inpProfileNewPass2" aria-label="Passwort im Klartext anzeigen" aria-pressed="false" data-tip="Passwort ein-/ausblenden" class="st-pass-eye">${icon('eye','w-4 h-4')}</button>
          </div>
        </div>
        <div class="flex justify-end">
          <button type="button" data-action="profile-save-pw" class="btn btn-ok py-2 px-4 text-xs font-bold">${icon('save','w-3.5 h-3.5')}<span>Passwort speichern</span></button>
        </div>
      </div>${renderUser2faSectionHtml()}`:(CLOUD.isAdmin===true?`<div class="subcard st-admin-callout p-3.5 space-y-2.5">
        <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex flex-wrap items-center gap-1.5">${icon('shield','w-4 h-4 text-[var(--st-warn)]')}<span>Admin-Aktionen für „${esc(targetKey)}“</span><span class="st-badge-admin !py-0 !px-1.5 !text-[9px]" data-tip="Nur für Admin sichtbar">Nur Admin</span><span class="st-chip ${targetHas2faProf?'is-ok':''}">${icon(targetHas2faProf?'smartphone':'shieldOff','w-3 h-3')}<span>${targetHas2faProf?'2FA aktiv':'2FA aus'}</span></span></div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" data-action="admin-toggle-gm" data-user="${esc(targetKey)}" data-tip="Globalen Spielleiter-Status für diesen Account umschalten (Nur Admin)" class="btn py-1.5 px-3 text-xs font-semibold ${isGm?'border-purple-400/70 bg-purple-500/25 st-txt-mlp':'bdr-line'}">${isGm?'Spielleiter entfernen':'Zum Spielleiter ernennen'}</button>
          ${canAdminResetTarget?`<button type="button" data-action="admin-reset-user-pw" data-user="${esc(targetKey)}" data-tip="Zufälliges 12-stelliges Einmal-Passwort für diesen Account erzeugen (Nur Admin)" class="btn py-1.5 px-3 text-xs font-semibold border-[var(--st-warn-b)] bg-[var(--st-warn-s)] text-[var(--st-warn)]">${icon('key','w-3.5 h-3.5')}<span>Einmal-Passwort erzeugen</span></button>${targetHas2faProf?renderAdminReset2faControlsHtml(targetKey,false):''}`:`<span class="text-[11px] t-mut">${targetIsSuperProf?'Inhaber-Account ist gegen Zurücksetzen geschützt.':'Nur der Inhaber kann Co-Admins zurücksetzen.'}</span>`}
        </div>
      </div>`:'');
    let adminProfileCharsHtml='';
    if(CLOUD.isAdmin===true){
      const profModel=buildAdminAllCharsModel({ownerFilterOverride:targetKey,ignoreFilters:true});
      const pRows=profModel.filtered;
      const pLobby=pRows.filter(e=>!e.isEnemy&&e.status==='lobby').length;
      const pHome=pRows.filter(e=>!e.isEnemy&&e.status==='home').length;
      const pArch=pRows.filter(e=>e.isArchived).length;
      const pTrash=pRows.filter(e=>e.isTrashed).length;
      adminProfileCharsHtml=`<div class="subcard st-admin-callout p-3.5 space-y-2.5 border border-[var(--st-bdr-strong)]">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
          <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex flex-wrap items-center gap-1.5">
            ${icon('users','w-4 h-4 text-acc')}
            <span>Charakterbögen von ${esc(targetKey)}</span>
            <span class="st-badge-admin !py-0 !px-1.5 !text-[9px]" data-tip="Nur für Admin sichtbar">Nur Admin</span>
          </div>
          <div class="flex flex-wrap items-center gap-1 text-[10px] tabular">
            <span class="st-chip is-ok">${pLobby} Lobby</span>
            <span class="st-chip is-info">${pHome} Privat</span>
            <span class="st-chip ${pArch?'is-warn':''}">${pArch} Archiv</span>
            <span class="st-chip ${pTrash?'border-rose-400/50 bg-rose-500/20 st-txt-danger':''}">${pTrash} Papierkorb</span>
          </div>
        </div>
        ${(CLOUD.archivedLoading||CLOUD.trashedLoading)&&!pRows.length
          ?`<div class="text-xs t-mut text-center py-3">⏳ Lade Charakterbögen…</div>`
          :(pRows.length
            ?`<div class="space-y-2 max-h-80 overflow-y-auto pr-0.5" data-scroll-key="profileAdminCharsList">${pRows.map(e=>renderAdminCharRowHtml(e,{compact:true})).join('')}</div>`
            :`<div class="text-xs t-mut italic py-1">Keine Charakterbögen für diesen Account vorhanden.</div>`)}
      </div>`;
    }
    m.innerHTML=modalShell(`Benutzerprofil: ${esc(targetKey)}`,isSelf?'Dein persönlicher Account – Name, Passwort, 2FA &amp; User-ID':'Admin-Profilansicht &amp; Account-Verwaltung',
      `<div class="space-y-4">
        <div class="subcard p-4 border-2 bdr-acc bg-acc-soft/20 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div class="flex flex-col items-center gap-1.5 shrink-0">
            <div role="button" tabindex="0" data-action="open-user-avatar" data-user="${esc(targetKey)}" data-tip="Profilbild ansehen, herunterladen oder ändern (Rechtsklick auf Bild zum Speichern)" class="w-20 h-20 rounded-2xl overflow-hidden border-2 bdr-acc bg-[var(--st-subtle)] flex flex-col items-center justify-center shrink-0 shadow-lg cursor-pointer hover:brightness-110 transition-all">
              ${avatarUrl?`<img src="${esc(avatarUrl)}" class="w-full h-full object-cover" alt="${esc(targetKey)}"/>`:`<span class="text-2xl leading-none">👤</span><span class="text-[10px] font-extrabold text-acc mt-1">Profilbild</span>`}
            </div>
            ${canViewUserProfile(targetKey)?`<button type="button" data-action="open-user-avatar" data-user="${esc(targetKey)}" class="btn py-0.5 px-2 text-[11px] font-bold whitespace-nowrap">🖼️ Profilbild ändern</button>`:``}
          </div>
          <div class="min-w-0 flex-1 space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-lg sm:text-xl font-black tracking-tight break-all">${esc(targetKey)}</span>
              ${isGm?`<span class="st-badge-gm" data-tip="Globaler Spielleiter">${icon('shield','w-3 h-3')}<span>Spielleiter</span></span>`:''}
              ${targetIsSuperProf?`<span class="st-badge-admin">${icon('crown','w-3 h-3')}<span>Super-Admin</span></span>`:(targetIsCoProf?`<span class="st-chip is-acc">Co-Admin</span>`:(isTargetAdmin?`<span class="st-badge-admin" data-tip="Nur für Admin sichtbar">${icon('crown','w-3 h-3')}<span>Admin</span></span>`:(!isSelf&&CLOUD.isAdmin===true?`<span class="st-badge-admin" data-tip="Nur für Admin sichtbar">${icon('crown','w-3 h-3')}<span>Admin-Ansicht</span></span>`:'')))}
            </div>
            <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span class="pill cursor-default py-0.5 px-2.5 tabular" data-tip="${esc(ownCharTip)}">${ownCharCnt} eigene ${ownCharCnt===1?'Charakter':'Charaktere'}</span>
              <span class="pill cursor-default py-0.5 px-2.5 tabular">${createdAt?`Registriert seit ${esc(createdAt)}`:'Registrierter Account'}</span>
            </div>
            <div class="text-[11px] t-mut leading-snug">${openable.length ? openable.map(r => `${esc(r.name)} <span class="opacity-75">(${esc(r.where)})</span>`).join(' · ') : 'Keine geladenen eigenen Bögen.'}${missing.length ? ` <span class="opacity-75">· ${missing.length} Zuordnung${missing.length === 1 ? '' : 'en'} ohne Bogen</span>` : ''}</div>
            ${isSelf ? '<p class="text-[11px] t-mut">Keine E-Mail-Adresse nötig: Anmeldung, Zwei-Faktor-Authentifizierung (2FA) und Einmal-Backup-Codes funktionieren komplett ohne E-Mail-Adresse.</p>' : ''}
            <div class="pt-1 flex flex-wrap items-center gap-2 text-xs">
              <span class="text-[11px] font-extrabold t-mut uppercase tracking-wider">User-ID:</span>
              <code class="px-2 py-0.5 rounded-md bg-[var(--st-subtle)] border bdr-line font-mono text-[11px] sm:text-xs text-acc select-all break-all">${esc(userIdVal||'—')}</code>
              <button type="button" data-action="copy-user-id" data-uid="${esc(userIdVal)}" class="btn py-0.5 px-2.5 text-[11px] font-extrabold">📋 Kopieren</button>
            </div>
          </div>
        </div>

        ${canRenameTarget?`<div class="subcard p-3.5 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs sm:text-sm font-bold text-acc flex items-center gap-1.5">${icon('edit','w-4 h-4')}<span>Benutzernamen ändern</span></div>
            <span class="text-[11px] t-mut">${targetIsSuperProf?'Für den Inhaber-Account kann nur die Schreibweise geändert werden.':'Alle Charaktere, Kampagnen &amp; Beiträge werden automatisch mitgenommen.'}</span>
          </div>
          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input id="inpProfileNewName" type="text" maxlength="40" value="${esc(targetKey)}" placeholder="Neuer Benutzername..." class="inp flex-1 min-w-0 text-sm font-bold py-2 px-3"/>
            <button type="button" data-action="profile-rename-user" class="btn btn-pri py-2 px-4 text-xs font-bold shrink-0">Namen ändern</button>
          </div>
        </div>`:`<div class="subcard p-3 text-xs t-mut flex items-center gap-2">${icon('shield','w-4 h-4 text-[var(--st-warn)] shrink-0')}<span>Dieser Account ist geschützt und kann hier nicht umbenannt werden.</span></div>`}

        ${adminProfileCharsHtml}
        ${pwOrAdminSecHtml}
        ${adminHistoryHtml}
      </div>`,
      `${UI.adminReturnModal==='adminPanel'?`<button type="button" data-action="admin-return-panel" class="btn mr-auto">← Zurück zum Admin-Fenster</button>`:''}<button type="button" data-action="close-modal" class="btn btn-pri px-6">${UI.adminReturnModal==='adminPanel'?'Zurück':'Schließen'}</button>`,'max-w-xl');
    return;
  }
  if(UI.modal==='forms'){
    m.innerHTML=modalShell(
      '🦋 Charakter-Formen &amp; Extrabilder',
      'Alternative Formen (z. B. Tiergestalt, Verwandlung) mit eigenen Attributen, Größe, Schwellen, Bewegung, Trefferzonen, Bildern &amp; Farblayouts.',
      renderFormsModalHtml(),
      `<button type="button" data-action="close-modal" class="btn btn-pri px-5">Schließen</button>`,
      'max-w-3xl'
    );
    return;
  }
  if(UI.modal==='imgMenu'||UI.modal==='avatar'){
    const ctx=getImgMenuContext();
    if(!ctx){UI.modal=null; m.innerHTML=''; return;}
    const hasImg=Boolean(ctx.url);
    const dlExt=(()=>{
      const u=String(ctx.url||'');
      const mData=u.match(/^data:image\/([a-z0-9+.-]+);/i);
      if(mData){
        const raw=mData[1].toLowerCase();
        if(raw==='jpeg'||raw==='jpg') return 'jpg';
        if(raw==='svg+xml') return 'svg';
        return raw.replace(/[^a-z0-9]/g,'')||'png';
      }
      const mUrl=u.match(/\.([a-z0-9]{2,5})(?:[?#]|$)/i);
      return mUrl?mUrl[1].toLowerCase():'png';
    })();
    const dlSlug=String(ctx.caption||ctx.title||'bild').replace(/[^\p{L}\p{N}_-]+/gu,'_').replace(/^_+|_+$/g,'').slice(0,48)||'bild';
    const dlFilename=`${dlSlug}.${dlExt}`;
    const safeCtxUrl=safeImgUrl(ctx.url);
    const hasSafeImg=Boolean(hasImg&&safeCtxUrl);
    if(UI.imgZoomOpen&&hasSafeImg){
      m.innerHTML=modalShell(ctx.title,ctx.caption?esc(ctx.caption):'Großansicht (Rechtsklick auf das Bild → „Bild speichern unter…“)',
        `<div class="flex flex-col items-center justify-center gap-2"><img src="${esc(safeCtxUrl)}" alt="${esc(ctx.caption||ctx.title||'Bild')}" style="max-height:68vh;max-height:68dvh" class="w-auto max-w-full rounded-xl object-contain border bdr-line bg-[var(--st-subtle)] shadow-2xl"/></div>`,
        `${ctx.canEdit?`<button type="button" data-action="img-menu-zoom-close" class="btn mr-auto">← Zurück zum Menü</button>`:''}<a href="${esc(safeCtxUrl)}" download="${esc(dlFilename)}" class="btn btn-ok px-4 font-extrabold">⬇️ Herunterladen</a><button type="button" data-action="close-modal" class="btn btn-pri px-6">Schließen</button>`,'max-w-3xl');
      return;
    }
    const prevCls=ctx.isWide?'w-full max-w-[280px] h-32':'w-32 h-32';
    const formImgStripHtml=ctx.kind==='avatar'?(()=>{
      const formsOn=Boolean(S.forms?.enabled);
      const fItems=formsOn&&Array.isArray(S.forms.items)?S.forms.items:[];
      const actId=S.forms?.activeFormId||'base';
      if(formsOn&&fItems.length>1){
        return `<div class="subcard p-2.5 space-y-2 border bdr-line">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-extrabold text-acc">🦋 Form-Bilder wechseln</span>
            ${ctx.canEdit?`<button type="button" data-action="open-forms-modal" class="text-[11px] font-bold text-acc hover:underline">⚙️ Formen verwalten</button>`:''}
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${fItems.map(f=>{
              const isAct=f.id===actId;
              const av=safeImgUrl(getFormEffectiveAvatar(f,S));
              return `<button type="button" data-action="form-switch" data-id="${esc(f.id)}" data-tip="${esc(`Zu Form „${f.name}“ wechseln`)}" class="btn py-1 px-2 text-xs gap-1.5 ${isAct?'btn-pri':'opacity-85 hover:opacity-100'}">${av?`<span class="w-5 h-5 rounded-full overflow-hidden border border-[var(--st-bdr-strong)] shrink-0"><img src="${esc(av)}" alt="" class="w-full h-full object-cover"/></span>`:`<span>${esc(f.icon||(f.isBase?'🧑':'🐺'))}</span>`}<span class="font-extrabold">${esc(f.name)}</span></button>`;
            }).join('')}
          </div>
        </div>`;
      }
      if(ctx.canEdit){
        return `<div class="pt-1 text-center"><button type="button" data-action="open-forms-modal" data-tip="Mehrere Charakterbilder &amp; alternative Formen (z. B. Tiergestalten) einrichten" class="btn py-1 px-3 text-xs bdr-acc bg-acc-soft text-acc font-bold">🦋 ${formsOn?'Weitere Formen / Bilder anlegen…':'Extrabilder &amp; Formen aktivieren…'}</button></div>`;
      }
      return '';
    })():'';
    m.innerHTML=modalShell(ctx.title,ctx.subtitle,
      `<div class="space-y-3">
        ${ctx.canEdit?`<div id="imgDropZone" data-action="img-menu-upload" class="subcard border-2 border-dashed bdr-acc bg-acc-soft/40 hover:bg-acc-soft transition-colors cursor-pointer p-5 flex flex-col items-center justify-center gap-3 text-center">
          <div class="${prevCls} rounded-2xl overflow-hidden border-2 bdr-acc bg-[var(--st-subtle)] flex items-center justify-center shadow-lg">
            ${hasSafeImg?`<img src="${esc(safeCtxUrl)}" alt="${esc(ctx.caption||ctx.title||'Bild')}" class="w-full h-full object-cover"/>`:`<span class="text-xs font-black text-acc px-2">KEIN BILD<br/>GESETZT</span>`}
          </div>
          <div class="space-y-1">
            <div class="text-sm font-extrabold text-acc">Bilddatei hierher ziehen (Drag &amp; Drop)</div>
            <div class="text-xs t-mut">oder klicken, um eine Bilddatei auszuwählen (JPG, PNG, GIF, WebP)${hasSafeImg?' · Rechtsklick auf Bild zum Speichern':''}</div>
          </div>
        </div>`:`<div class="subcard p-5 flex flex-col items-center justify-center gap-3"><div class="${prevCls} rounded-2xl overflow-hidden border-2 bdr-acc bg-[var(--st-subtle)] flex items-center justify-center shadow-lg">${hasSafeImg?`<img src="${esc(safeCtxUrl)}" alt="${esc(ctx.caption||ctx.title||'Bild')}" class="w-full h-full object-cover"/>`:`<span class="text-xs font-black text-acc px-2">KEIN BILD</span>`}</div><div class="text-[11px] t-mut">💡 Rechtsklick auf das Bild → „Bild speichern unter…“</div></div>`}
        <div class="flex flex-wrap items-center justify-center gap-2">
          ${ctx.canEdit?`<button type="button" data-action="img-menu-upload" class="btn btn-pri py-1.5 px-4 text-xs">${hasSafeImg?'📁 Bild ändern':'📁 Bild hochladen'}</button>`:''}
          ${hasSafeImg?`<button type="button" data-action="img-menu-zoom" class="btn bdr-acc bg-acc-soft text-acc py-1.5 px-4 text-xs">🔍 Großansicht</button><a href="${esc(safeCtxUrl)}" download="${esc(dlFilename)}" class="btn btn-ok py-1.5 px-4 text-xs font-extrabold">⬇️ Herunterladen</a>`:''}
        </div>
        ${formImgStripHtml}
      </div>`,
      `${ctx.canEdit&&hasImg?`<button type="button" data-action="img-menu-remove" class="btn btn-err mr-auto">🗑️ Bild entfernen</button>`:''}<button type="button" data-action="close-modal" class="btn px-5">${UI.imgReturnModal==='adminPanel'?'← Zurück zum Admin-Fenster':(UI.imgReturnModal==='forms'?'← Zurück zu Formen':(UI.imgReturnModal?'Zurück':'Schließen'))}</button>`,'max-w-md');
    return;
  }
  if(UI.modal==='editEnemyCategory'&&UI.editEnemyCatId){
    const cid=String(UI.editEnemyCatId);
    const ch=(CLOUD.list||[]).find(x=>x&&x.id===cid);
    const nm=ch?.name||(S?.charId===cid?S.profile?.name:'')||'NSC / Vorlage';
    const curCat=getEnemyMeta(cid).category||'';
    const curStance=['ally','neutral','hostile'].includes(UI.editEnemyStance)?UI.editEnemyStance:'';
    const existingCats=[...new Set([
      ...Object.values(CLOUD.registry?.enemyMeta||{}).map(m=>String(m?.category||'').trim()),
      ...(CLOUD.list||[]).map(x=>String(x?.enemyMeta?.category||'').trim())
    ].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de'));
    m.innerHTML=modalShell('Haltung &amp; Kategorie',`Für „${nm}“`,
      `<form id="formEditEnemyCategory" class="space-y-4">
        <div class="space-y-1.5">
          <div class="text-xs font-semibold t-mut">Haltung / Farbcodierung</div>
          <div class="grid grid-cols-2 gap-1.5">
            ${NPC_STANCES.map(s=>{
              const active=curStance===s.key;
              return `<button type="button" data-action="pick-enemy-stance" data-stance="${esc(s.key)}" aria-pressed="${active?'true':'false'}" class="st-stance-btn ${s.cls}${active?' is-active':''}"><span class="st-stance-dot"></span><span>${esc(s.label)}</span></button>`;
            }).join('')}
          </div>
        </div>
        <div>
          <label for="inpEditEnemyCat" class="block text-xs font-semibold t-mut mb-1">Kategorie (optional, z. B. Händler, Stadtwache, Boss…)</label>
          <input id="inpEditEnemyCat" type="text" value="${esc(curCat)}" placeholder="Leer lassen zum Entfernen…" class="inp w-full py-2 px-3 text-sm font-semibold"/>
        </div>
        ${existingCats.length?`<div class="space-y-1.5">
          <div class="text-[10px] font-bold t-mut uppercase tracking-wider">Vorhandene Kategorien</div>
          <div class="flex flex-wrap gap-1.5">${existingCats.map(c=>`<button type="button" data-action="pick-enemy-cat-preset" data-val="${esc(c)}" class="st-chip cursor-pointer hover:brightness-110 ${curCat===c?'is-acc':''}">${icon('tag','w-3 h-3')}<span>${esc(c)}</span></button>`).join('')}</div>
        </div>`:''}
      </form>`,
      `<button type="button" data-action="close-modal" class="btn">Abbrechen</button><button type="button" data-action="save-enemy-category" class="btn btn-pri px-5 font-bold">${icon('save','w-3.5 h-3.5')}<span>Speichern</span></button>`,'max-w-md');
    setTimeout(()=>{const el=$('inpEditEnemyCat');if(el){el.focus();el.select();}},20);
    return;
  }
  if(UI.modal==='dupPwName'&&UI.dupPwWarn){
    const w=UI.dupPwWarn;
    m.innerHTML=modalShell('Name bereits vergeben','Globale Namens-Eindeutigkeit für Kräfte & Augmente',
      `<div class="subcard space-y-2.5 border-2 border-rose-500/60 bg-rose-500/15">
        <p class="font-extrabold st-txt-danger text-sm">⚠️ Der Name „${esc(w.name)}“ existiert bereits (als ${esc(w.dupKind)}). Bitte wähle einen eindeutigen Namen!</p>
        <p class="text-xs t-mut">Weder zwei Kräfte noch zwei Augmente noch eine Kraft und ein Augment dürfen denselben Namen tragen. Der Name wurde auf <strong>${w.revertedTo?`„${esc(w.revertedTo)}“`:'leer'}</strong> zurückgesetzt.</p>
      </div>`,
      `<button id="btnDupPwOk" type="button" data-action="close-modal" class="btn btn-pri px-5 font-black">Verstanden – Namen anpassen</button>`,'max-w-md');
    setTimeout(()=>$('btnDupPwOk')?.focus({preventScroll:true}),20);
    return;
  }
  if(UI.modal==='resetHz'){
    const s2=UI.confirmHzStep===2;
    m.innerHTML=modalShell('Trefferzonen auf Standard zurücksetzen','Doppelte Sicherheitsabfrage',
      `<div class="subcard space-y-2 border-amber-500/40 bg-amber-500/10">
        <p class="font-extrabold text-amber-400">${s2?'Schritt 2/2: Bist du dir absolut sicher?':'Schritt 1/2: Standard-Trefferzonen wiederherstellen?'}</p>
        <p class="text-xs t-mut">Dadurch werden alle eigenen Zonen sowie eingetragene Rüstungswerte und Notizen in der Trefferzonen-Tabelle durch die 6 Standard-Trefferzonen (Kopf, Rumpf, Arme, Beine) überschrieben.</p>
      </div>`,
      `<button type="button" data-action="close-modal" class="btn">Abbrechen</button>${s2?`<button type="button" data-action="confirm-reset-hz-2" class="btn bg-rose-600 text-white border-rose-600 font-black px-5">Ja, endgültig auf Standard zurücksetzen! (2/2)</button>`:`<button type="button" data-action="confirm-reset-hz-1" class="btn bg-amber-500 text-slate-950 border-amber-400 font-black px-5">Ja, Standard wiederherstellen (1/2)</button>`}`,'max-w-md');
    return;
  }
  if(UI.modal==='ammoList'){
    const w=UI.ammoModalWeaponId?S.weapons.find(x=>x.id===UI.ammoModalWeaponId):null;
    m.innerHTML=modalShell('Munitions-Liste verwalten',w?`Für Fernkampfwaffe: ${w.name||'Unbenannte Fernkampfwaffe'}`:'Alle Munitionsarten des Charakters (live synchron mit dem Ausrüstungs-Reiter)',
      `<form id="formAddAmmoModal" class="subcard space-y-2 border-amber-500/40">
        <div class="text-xs font-extrabold text-amber-400">Neue Munition zur Liste hinzufügen</div>
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <div class="sm:col-span-5"><label class="block text-[10px] font-bold t-mut mb-0.5">Benennung (Name)</label><input id="inpAmmoModalName" type="text" placeholder="z.B. Jagdpfeile, Stahlbolzen..." class="inp w-full font-bold"/></div>
          <div class="sm:col-span-2"><label class="block text-[10px] font-bold t-mut mb-0.5">Anzahl</label><input id="inpAmmoModalQty" type="text" inputmode="numeric" value="20" class="inp w-full text-center font-black tabular"/></div>
          <div class="sm:col-span-1"><label class="block text-[10px] font-bold t-mut mb-0.5 text-center" data-tip="Schnittschaden">Schn.</label><input id="inpAmmoModalCut" type="text" value="0" class="inp w-full text-center font-bold px-1"/></div>
          <div class="sm:col-span-1"><label class="block text-[10px] font-bold t-mut mb-0.5 text-center" data-tip="Durchstoßschaden">Durch.</label><input id="inpAmmoModalPierce" type="text" value="0" class="inp w-full text-center font-bold px-1"/></div>
          <div class="sm:col-span-1"><label class="block text-[10px] font-bold t-mut mb-0.5 text-center" data-tip="Einschlagschaden">Eins.</label><input id="inpAmmoModalImpact" type="text" value="0" class="inp w-full text-center font-bold px-1"/></div>
          <div class="sm:col-span-2"><button type="submit" class="btn btn-ok w-full">+ Anlegen</button></div>
        </div>
      </form>
      <div class="space-y-2 max-h-80 overflow-y-auto pr-1">
        ${S.ammos.length?S.ammos.map(am=>{
          const isSel=w&&w.ammoId===am.id;
          return `<div class="subcard p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${isSel?'border-amber-400 bg-amber-500/10':''}">
            <div class="flex items-center gap-2 flex-1 min-w-0 w-full sm:w-auto sm:min-w-[160px]">
              <input data-amf="${am.id}:name" type="text" value="${esc(am.name)}" placeholder="Munitionsname..." class="inp-line font-extrabold flex-1 min-w-0"/>
            </div>
            <div class="flex flex-wrap items-center gap-2 tabular">
              <span class="text-[11px] t-mut">Anzahl:</span>
              <button type="button" data-action="ammo-step" data-id="${am.id}" data-delta="-1" class="btn w-6 h-6 p-0">−</button>
              <input data-amf="${am.id}:qty" type="text" inputmode="numeric" value="${esc(am.qty)}" class="inp w-14 text-center font-black py-0.5 px-1 text-xs st-txt-warn"/>
              <button type="button" data-action="ammo-step" data-id="${am.id}" data-delta="1" class="btn w-6 h-6 p-0">+</button>
              <span data-ammo-modal-dmg="${am.id}" class="px-2 py-0.5 rounded bg-[var(--st-subtle)] border bdr-line text-[11px]">Schnitt ${esc(am.dmgCut)} • Durchstoß ${esc(am.dmgPierce)} • Einschlag ${esc(am.dmgImpact)}${fmtCustomValSummarySuffix(am.customDmg)}</span>
              ${w?`<button type="button" data-action="select-ammo-for-wp" data-wid="${w.id}" data-aid="${am.id}" class="btn py-0.5 px-2.5 text-[11px] ${isSel?'btn-ok':'border-amber-400/50 st-txt-warn'}">${isSel?'✓ Ausgewählt':'Auswählen'}</button>`:''}
              <button type="button" data-action="del-ammo" data-id="${am.id}" class="text-rose-400 font-black px-1">✕</button>
            </div>
          </div>`;
        }).join(''):`<div class="text-xs t-mut py-4 text-center">Noch keine Munition in der Liste. Füge oben eine neue Munitionsart mit Name &amp; Anzahl hinzu.</div>`}
      </div>`,
      `<button type="button" data-action="close-modal" class="btn btn-pri px-6">Fertig</button>`,'max-w-2xl');
    return;
  }
  if(UI.modal==='color'){
    const isAttr=UI.colTarget==='attr', isPw=UI.colTarget==='pw', isSecF=UI.colTarget==='sec-folder', isSkSecF=UI.colTarget==='sksec-folder', isInvSecF=UI.colTarget==='invsec-folder', isSk=UI.colTarget==='sk-item', isEq=UI.colTarget==='eq', isEqSec=UI.colTarget==='eqsec', isChrSec=UI.colTarget==='chrsec', isCamp=UI.colTarget==='camp';
    const isSecStat=['lp','mlp','ini','ap','map','cres'].includes(UI.colTarget)||String(UI.colTarget||'').startsWith('ex_');
    const hasDual=DUAL_COL_TARGETS.has(UI.colTarget), isBg=hasDual&&UI.colMode==='bg', isBadge=hasDual&&UI.colMode==='badge', col=isHex(UI.colDraft)?UI.colDraft:'#38bdf8';
    const eqSecNames={weapons:'Kategorie: Waffen',ammos:'Kategorie: Munition',armors:'Kategorie: Rüstungen',inventory:'Kategorie: Inventar'};
    const chrSecNames={training:'Fenster: Training',skills:'Fenster: Fertigkeiten',powers:'Fenster: Kräfte & Augmente'};
    const pwIt=getColTargetObj();
    const baseName=isAttr?(ATTR_GROUPS.find(g=>g.k===UI.attrGroupSel)?.l||''):isPw?(pwIt?.name||(UI.colPwKind==='augment'?'Augment':'Kraft')):(isSecF||isSkSecF)?(pwIt?.name||'Sektion'):isInvSecF?(pwIt?.name||'Beutel / Sektion'):isSk?(pwIt?.name||'Fertigkeit'):isEq?(pwIt?.name||({weapon:'Waffe',ammo:'Munition',armor:'Rüstung',inv:'Gegenstand'}[UI.colPwKind]||'Eintrag')):isEqSec?(eqSecNames[UI.colPwId]||'Kategorie'):isChrSec?(chrSecNames[UI.colPwId]||'Chronik-Fenster'):isCamp?`Kampagne: ${pwIt?.name||'Kampagne'}`:(UI.colTarget==='cres'?cresName():String(UI.colTarget||'').startsWith('ex_')?getResLabel(UI.colTarget):SEC_META[UI.colTarget]);
    const lbl=hasDual?`${baseName} • ${isBadge?'Farb-Badge & Symbol (links)':isBg?'Fensterfarbe (Hintergrund)':'Textfarbe (Name)'}`:baseName;
    const badgeDraftCol=(isBadge&&UI.colBadgeNoColor)?'':col;
    const badgeDraftIco=isBadge?String(UI.colBadgeIconDraft||''):'';
    const prevBadgeHtml=isBadge?renderItemBadgeHtml({badgeColor:badgeDraftCol,badgeIcon:badgeDraftIco}):'';
    const prevStyle=isBadge
      ?(badgeDraftCol?`border-left:5px solid ${esc(badgeDraftCol)}`:'')
      :(isBg?`background:color-mix(in srgb,${esc(col)} 38%,var(--surf));border-color:color-mix(in srgb,${esc(col)} 75%,var(--bdr))`:`border-color:color-mix(in srgb,${esc(col)} 55%,var(--bdr))`);
    const prevTxtStyle=isBadge?(pwIt?.color?`color:${esc(pwIt.color)}`:''):(isBg?(pwIt?.color?`color:${esc(pwIt.color)}`:''):`color:${esc(col)}`);
    let secResetPanelHtml='';
    if(isSecStat){
      const M=calcActiveMods();
      const tgt=UI.colTarget;
      const isApOrMap=tgt==='ap'||tgt==='map';
      const curMode=tgt==='ap'?(isApScaling(S)?'scaling':'static'):(tgt==='map'?(isMapScaling(S)?'scaling':'static'):'static');
      const rf=resolveSecFormula(tgt,M);
      const fmtRoundWrap=(e,r)=>r==='ceil'?`⌈${e}⌉`:r==='round'?`round(${e})`:`⌊${e}⌋`;
      let formulaDesc='', modsVal=0, modSrcKey='', calcStd=0, curMax=0, manOffset=0, regenInfo='';
      if(tgt==='lp'){
        modsVal=M.lpMax||0; modSrcKey='lpMax'; calcStd=rf.value+modsVal; curMax=getLpMax(M); manOffset=toInt(S.secondary.lpMod,0);
        formulaDesc=`${fmtRoundWrap(rf.expr,rf.round)}${rf.breakdown?` (${esc(rf.breakdown)})`:''} = <strong>${rf.value}</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
        if(hasLpRegenOvr(S)) regenInfo=`Manuelle LP-Regen-Überschreibung aktiv (${getLpRegen(M)} statt Auto ${getLpRegenAuto(M)}) — wird mit zurückgesetzt.`;
      }else if(tgt==='mlp'){
        modsVal=M.mlpMax||0; modSrcKey='mlpMax'; calcStd=rf.value+modsVal; curMax=getMlpMax(M); manOffset=toInt(S.secondary.mlpMod,0);
        formulaDesc=`${fmtRoundWrap(rf.expr,rf.round)}${rf.breakdown?` (${esc(rf.breakdown)})`:''} = <strong>${rf.value}</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
        if(hasMlpRegenOvr(S)) regenInfo=`Manuelle mLP-Regen-Überschreibung aktiv (${getMlpRegen(M)} statt Auto ${getMlpRegenAuto(M)}) — wird mit zurückgesetzt.`;
      }else if(tgt==='ini'){
        modsVal=M.ini||0; modSrcKey='ini'; calcStd=rf.value+modsVal; curMax=getIniTot(M); manOffset=toInt(S.secondary.iniMod,0);
        formulaDesc=`${fmtRoundWrap(rf.expr,rf.round)}${rf.breakdown?` (${esc(rf.breakdown)})`:''} = <strong>${fmtSign(rf.value)}</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
      }else if(tgt==='ap'){
        modsVal=M.apMax||0; modSrcKey='apMax'; curMax=getApMax(M);
        if(rf){
          calcStd=rf.value+modsVal; manOffset=toInt(S.secondary.apMod,0);
          formulaDesc=`${fmtRoundWrap(rf.expr,rf.round)}${rf.breakdown?` (${esc(rf.breakdown)})`:''} = <strong>${rf.value}</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
        }else{
          calcStd=3+modsVal; manOffset=toInt(S.secondary.apMax,3)-3;
          formulaDesc=`Standard-Basis <strong>3</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
        }
      }else if(tgt==='map'){
        modsVal=M.mapMax||0; modSrcKey='mapMax'; curMax=getMapMax(M);
        if(rf){
          calcStd=rf.value+modsVal; manOffset=toInt(S.secondary.mapMod,0);
          formulaDesc=`${fmtRoundWrap(rf.expr,rf.round)}${rf.breakdown?` (${esc(rf.breakdown)})`:''} = <strong>${rf.value}</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
        }else{
          calcStd=3+modsVal; manOffset=toInt(S.secondary.mapMax,3)-3;
          formulaDesc=`Standard-Basis <strong>3</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
        }
      }else if(tgt==='cres'){
        modsVal=M.cresMax||0; modSrcKey='cresMax'; curMax=getCresMax(M);
        if(rf){
          calcStd=rf.value+modsVal; manOffset=toInt(S.customRes?.mod,0);
          formulaDesc=`${fmtRoundWrap(rf.expr,rf.round)}${rf.breakdown?` (${esc(rf.breakdown)})`:''} = <strong>${rf.value}</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
        }else{
          calcStd=3+modsVal; manOffset=toInt(S.customRes?.max,3)-3;
          formulaDesc=`Standard-Basis <strong>3</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
        }
      }else if(String(tgt||'').startsWith('ex_')){
        const ex=(S.extraSecList||[]).find(x=>'ex_'+x.id===tgt);
        if(ex){
          modsVal=M.extraSec?.[ex.id]||0; modSrcKey=tgt; curMax=getExtraSecMax(ex,M);
          if(rf){
            calcStd=rf.value+modsVal; manOffset=toInt(ex.mod,0);
            formulaDesc=`${fmtRoundWrap(rf.expr,rf.round)}${rf.breakdown?` (${esc(rf.breakdown)})`:''} = <strong>${rf.value}</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
          }else{
            calcStd=3+modsVal; manOffset=toInt(ex.max,3)-3;
            formulaDesc=`Standard-Basis <strong>3</strong>${modsVal?` ${fmtSign(modsVal)} (Kräfte/Status/Ausrüstung)`:''}`;
          }
        }
      }
      const hasValDiff=manOffset!==0||Boolean(regenInfo);
      const srcLines=modSrcKey?fmtSrcLines(M,modSrcKey):'';
      const fmtStd=tgt==='ini'?fmtSign(calcStd):String(calcStd);
      const fmtCur=tgt==='ini'?fmtSign(curMax):String(curMax);
      const secModePanelHtml=isApOrMap?`<div class="subcard p-3 space-y-2 border bdr-acc/45 bg-acc-soft/15">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-extrabold text-acc">⚙️ Aufbau-Modus (${tgt==='ap'?'AP':'mAP'})</span>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded border ${curMode==='scaling'?'st-tone-warn':'st-tone-muted'}">${curMode==='scaling'?'Skalierend aktiv':'Statisch (Standard)'}</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <button type="button" data-action="set-sec-mode" data-target="${esc(tgt)}" data-mode="static" class="btn py-1.5 px-2.5 text-xs font-extrabold ${curMode==='static'?'btn-pri':''}">Statisch (Standard = 3)</button>
          <button type="button" data-action="set-sec-mode" data-target="${esc(tgt)}" data-mode="scaling" class="btn py-1.5 px-2.5 text-xs font-extrabold ${curMode==='scaling'?'btn-pri':''}">Attributsabhängig / Skalierend</button>
        </div>
        <div class="text-[11px] t-mut leading-snug">Skalierend: ${tgt==='ap'?'<strong>AP = ⌊(ST + KO) / 2⌋</strong>':'<strong>mAP = ⌊(AU + WK) / 2⌋</strong>'}. Aktiviert zudem den <strong>Überzug auf ${tgt==='ap'?'LP (Erschöpfung)':'mLP (Ermüdung)'}</strong> mit Warnhinweis, wenn eine Kraft mehr als 0 ${tgt==='ap'?'AP':'mAP'} kostet.</div>
        <button type="button" data-action="set-sec-mode-both" data-mode="${curMode}" class="btn py-1 px-2.5 text-[11px] font-bold">Für AP &amp; mAP übernehmen (${curMode==='scaling'?'Skalierend':'Statisch'})</button>
      </div>`:'';
      const manFormula=S.secFormulas?.[tgt]||null;
      const draftExpr=manFormula?manFormula.expr:(rf?rf.expr:'');
      const draftRound=manFormula?manFormula.round:(rf?rf.round:'floor');
      const prevRes=draftExpr?previewSecFormula(tgt,draftExpr,draftRound,M,S):null;
      const srcBadgeTxt=rf?(rf.source==='manual'?'Eigene Formel (überschreibt Kraft-Formel)':rf.source==='power'?`Kraft/Augment: ${rf.srcName||'Aktiv'}`:'Standardformel'):'Statisch (keine Formel)';
      const defPlaceholder=tgt==='lp'?'(KO + ST) / 4':tgt==='mlp'?'(AU + WK) / 4':tgt==='ini'?'WA - IN':tgt==='ap'?'(ST + KO) / 2':tgt==='map'?'(AU + WK) / 2':'(ST + KO) / 4';
      const quickVars=['ST','KO','PR','GW','WA','IN','AU','WK','Stufe'];
      const prevHtml=prevRes
        ?(prevRes.ok
          ?`<span class="st-txt-ok font-extrabold">Vorschau: ${tgt==='ini'?fmtSign(prevRes.value):prevRes.value}</span>${prevRes.breakdown?` <span class="t-mut">(${esc(prevRes.breakdown)})</span>`:''}`
          :`<span class="st-txt-danger font-extrabold">⚠️ ${esc(prevRes.error)}</span>`)
        :`<span class="t-mut">Keine Formel aktiv (statischer Basiswert)</span>`;
      const secFormulaPanelHtml=`<div class="subcard p-3 space-y-2 border bdr-line">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-extrabold">🧮 Berechnungsformel anpassen (Erweitert)</span>
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded border ${rf?.source==='manual'?'st-tone-warn':rf?.source==='power'?'st-tone-info':'st-tone-muted'}">${esc(srcBadgeTxt)}</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input id="inpSecFormulaExpr" data-sec-formula-target="${esc(tgt)}" type="text" maxlength="240" value="${esc(draftExpr)}" placeholder="z. B. ${esc(defPlaceholder)}" class="inp sm:col-span-8 font-mono text-xs font-bold py-1.5 px-2"/>
          <select id="selSecFormulaRound" data-sec-formula-target="${esc(tgt)}" class="inp sm:col-span-4 text-xs font-bold py-1.5 px-2">
            <option value="floor" ${draftRound==='floor'?'selected':''}>Abrunden ⌊x⌋</option>
            <option value="round" ${draftRound==='round'?'selected':''}>Kaufmännisch</option>
            <option value="ceil" ${draftRound==='ceil'?'selected':''}>Aufrunden ⌈x⌉</option>
          </select>
        </div>
        <div class="flex flex-wrap gap-1">${quickVars.map(v=>`<button type="button" data-action="ins-sec-formula-var" data-var="${esc(v)}" class="btn py-0.5 px-1.5 text-[10px] font-bold">${esc(v)}</button>`).join('')}</div>
        <div id="secFormulaLivePrev" class="text-[11px] tabular">${prevHtml}</div>
        <div class="flex flex-wrap items-center gap-2 pt-0.5">
          <button type="button" data-action="save-sec-formula" data-target="${esc(tgt)}" class="btn btn-pri py-1.5 px-3 text-xs font-extrabold">Formel speichern</button>
          <button type="button" data-action="reset-sec-formula" data-target="${esc(tgt)}" ${manFormula?'':'disabled'} class="btn py-1.5 px-3 text-xs font-bold">↺ Standardformel</button>
        </div>
        <div class="text-[10px] t-mut leading-snug">Skalierungs-Vor-/Nachteile wirken hier nicht (Basis-Attribute + Mods). Eine eigene Formel hat Vorrang vor Kraft-Bausteinen (<code class="font-mono">[Formel ...]</code>).</div>
      </div>`;
      secResetPanelHtml=`${secModePanelHtml}
      <div class="subcard p-3 space-y-2 border ${hasValDiff?'border-amber-400/55 bg-amber-500/10':'border-emerald-500/35 bg-emerald-500/5'}">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-extrabold ${hasValDiff?'st-txt-warn':'st-txt-ok'}">📐 Berechnung &amp; Standardwert</span>
          <span class="px-2 py-0.5 rounded-md text-[11px] font-black tabular ${hasValDiff?'bg-amber-500/20 st-txt-warn border border-amber-400/45':'bg-emerald-500/20 st-txt-ok border border-emerald-400/45'}">Errechnet: ${esc(fmtStd)}</span>
        </div>
        <div class="text-[11px] t-mut leading-snug">${formulaDesc}</div>
        ${srcLines?`<div class="text-[10px] t-mut whitespace-pre-line pl-2 border-l-2 bdr-line">${esc(srcLines)}</div>`:''}
        ${hasValDiff
          ?`<div class="text-[11px] font-bold st-txt-warn">${manOffset!==0?`⚠️ Manuelle Abweichung: <strong>${fmtSign(manOffset)}</strong> (Aktuell angezeigt: ${esc(fmtCur)} statt ${esc(fmtStd)})`:''}${manOffset!==0&&regenInfo?'<br/>':''}${regenInfo?`⚠️ ${esc(regenInfo)}`:''}</div>`
          :`<div class="text-[11px] st-txt-ok font-semibold">✓ Der Wert entspricht bereits genau der automatischen Berechnung (inkl. Training, Kräften &amp; Effekten).</div>`}
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button type="button" data-action="reset-sec-val" data-target="${esc(tgt)}" class="btn ${hasValDiff?'btn-ok':'opacity-80'} py-1.5 px-3 text-xs font-extrabold w-full sm:w-auto">↺ Standardwert neu berechnen (${esc(fmtStd)})</button>
          <span class="text-[10px] t-mut">Setzt nur manuelle Offsets zurück – Modus, Formel &amp; Farbe bleiben erhalten.</span>
        </div>
      </div>
      ${secFormulaPanelHtml}
      <div class="text-[11px] font-extrabold t-mut uppercase tracking-wider pt-1">🎨 Farbe separat anpassen</div>`;
    }
    const badgeIconRowHtml=isBadge?`<div class="space-y-1.5 pt-1 border-t bdr-line">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-extrabold t-mut uppercase tracking-wider">Symbol / Emoji (optional)</span>
        <button type="button" data-action="col-badge-nocolor" class="btn py-0.5 px-2 text-[10px] font-bold ${UI.colBadgeNoColor?'btn-pri':''}">${UI.colBadgeNoColor?'✓ Ohne Farbe':'Ohne Farbe'}</button>
      </div>
      <div class="grid grid-cols-8 gap-1">${ITEM_BADGE_ICONS.map(ic=>`<button type="button" data-action="col-badge-icon" data-icon="${esc(ic)}" class="btn h-8 p-0 text-sm ${badgeDraftIco===ic?'btn-pri':''}">${ic?esc(ic):'<span class="text-[10px] font-bold">Kein</span>'}</button>`).join('')}</div>
      <div class="flex items-center gap-2"><span class="text-[11px] t-mut shrink-0">Eigenes Symbol:</span><input id="colBadgeIconInp" type="text" maxlength="4" value="${esc(badgeDraftIco)}" placeholder="z.B. 🗡️ oder A" class="inp flex-1 py-1 px-2 text-xs font-bold"/></div>
    </div>`:'';
    m.innerHTML=modalShell(isSecStat?`${baseName} – Einstellungen`:(isBadge?'Farb-Badge & Symbol':'Farbe anpassen'),isSecStat?'Modus, Formel, Standardwert oder Farbe individuell anpassen':lbl,
      `${secResetPanelHtml}
      ${isAttr?`<div class="grid grid-cols-2 gap-1.5">${ATTR_GROUPS.map(g=>`<button type="button" data-action="sel-attr-grp" data-grp="${g.k}" class="btn text-xs ${UI.attrGroupSel===g.k?'btn-pri':''}"><span class="w-3 h-3 rounded-full" style="background:${S.attrColors[g.k]}"></span>${g.l}</button>`).join('')}</div>`:''}
      ${hasDual?`<div class="grid grid-cols-3 gap-1.5"><button type="button" data-action="switch-col-mode" data-cmode="badge" class="btn text-xs px-1.5 ${isBadge?'btn-pri':''}">🏷️ Badge</button><button type="button" data-action="switch-col-mode" data-cmode="text" class="btn text-xs px-1.5 ${!isBg&&!isBadge?'btn-pri':''}">🎨 Text</button><button type="button" data-action="switch-col-mode" data-cmode="bg" class="btn text-xs px-1.5 ${isBg?'btn-pri':''}">🪟 Fenster</button></div>`:''}
      <div id="colPrevBox" class="subcard flex items-center justify-between gap-2 px-3.5 py-2.5" style="${prevStyle}"><span class="inline-flex items-center gap-2 min-w-0">${prevBadgeHtml}<span id="colPrevTxt" class="font-extrabold text-sm truncate" style="${prevTxtStyle}">${esc(baseName)}</span></span><span class="font-mono text-xs t-mut shrink-0" id="colPrevHex">${esc(isBadge&&UI.colBadgeNoColor?'—':col.toUpperCase())}</span></div>
      <div class="grid grid-cols-9 gap-2">${COL_PRESETS.map(c=>`<button type="button" data-action="col-preset" data-col="${c}" data-tip="${c==='#ffffff'?'Weiß (#FFFFFF)':c==='#000000'?'Schwarz (#000000)':c.toUpperCase()}" class="h-7 rounded-lg border-2 ${(!isBadge||!UI.colBadgeNoColor)&&col.toLowerCase()===c.toLowerCase()?'border-sky-400 ring-2 ring-sky-400':'border-slate-500/45'}" style="background:${c}"></button>`).join('')}</div>
      <div class="flex items-center gap-2.5"><input id="colPickerInp" type="color" value="${esc(col)}" class="w-11 h-10 shrink-0"/><input id="colHexInp" type="text" maxlength="7" value="${esc(col.toUpperCase())}" class="inp flex-1 font-mono font-extrabold uppercase"/></div>
      ${badgeIconRowHtml}`,
      `<button type="button" data-action="reset-col" class="btn mr-auto">${isBadge?'↺ Entfernen':'↺ Standardfarbe'}</button><button type="button" data-action="close-modal" class="btn">Abbrechen</button><button type="button" data-action="save-col" class="btn btn-pri px-5">${isBadge?'Badge speichern':'Farbe speichern'}</button>`,isSecStat?'max-w-lg':'max-w-md');
    return;
  }
  if(UI.modal==='list'){
    const lt=UI.listType;
    if(lt==='armorTags'){
      const draft=UI.editArmorTagDraft||null;
      const origName=String(UI.editArmorTagOrigName||'');
      const dmgTypes=getSheetDmgTypeList(S);
      const statOpts=[
        ['ini','Initiative'],['moveBase','Bewegung (m)'],['lpMax','LP-Max'],['mlpMax','mLP-Max'],
        ['apMax','AP-Max'],['mapMax','mAP-Max'],['ALL_ATTR','Alle Attribute'],
        ...ATTRS.map(a=>[a.k,`${a.k} (${a.l})`])
      ];
      const protOpts=[
        ['grp','Grundschutz (gRP)'],['cut','Schnitt-RS'],['pierce','Durchstoß-RS'],['impact','Einschlag-RS'],
        ['all_phys','Alle phys. RS (Schnitt/Durchstoß/Einschlag)'],['mental','Mentaler RS'],['custom','Eigener Schadenstyp…']
      ];
      const scopeOpts=[
        ['all','Alle Proben'],['attr','Bestimmtes Attribut'],['skill','Bestimmte Fertigkeit'],
        ['hit','Trefferwürfe'],['defense','Abwehr (alle)'],['dodge','Ausweichen'],['parry','Parieren'],['block','Blocken']
      ];
      const editorHtml=draft?(()=>{
        const hasX=/\(\s*X\s*\)/i.test(draft.name||'');
        const mods=Array.isArray(draft.mods)?draft.mods:[];
        const previewChips=describeArmorTagModsShort(draft,null);
        return `<div class="subcard p-3 sm:p-3.5 space-y-3 border-2 bdr-acc bg-acc-soft/20">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs sm:text-sm font-black text-acc">${origName?`✏️ Rüstungs-Tag bearbeiten: „${esc(origName)}“`:'✨ Neuen Rüstungs-Tag im Baukasten erstellen'}</span>
            <button type="button" data-action="cancel-edit-armor-tag" class="btn py-0.5 px-2 text-xs">✕ Abbrechen</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div class="sm:col-span-5">
              <label class="block text-[10px] font-extrabold t-mut mb-0.5">TAG-NAME (nutze „(X)“ für variablen Wert)</label>
              <input data-atag-field="name" type="text" value="${esc(draft.name||'')}" placeholder="z. B. Verstärkt (X), Sperrig (X)…" class="inp w-full font-bold text-xs sm:text-sm"/>
            </div>
            <div class="sm:col-span-7">
              <label class="block text-[10px] font-extrabold t-mut mb-0.5">BESCHREIBUNG / TOOLTIP</label>
              <input data-atag-field="desc" type="text" value="${esc(draft.desc||'')}" placeholder="Kurze Regelerklärung für den Tooltip…" class="inp w-full text-xs sm:text-sm"/>
            </div>
          </div>
          <div class="space-y-2 pt-1 border-t bdr-line">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <span class="text-[11px] font-extrabold st-txt-warn">🧱 Automatische Regel-Bausteine (${mods.length})</span>
              <div class="flex flex-wrap gap-1.5">
                <button type="button" data-action="atag-add-mod" data-mtype="prot_mod" class="btn py-1 px-2 text-[11px] font-bold border-sky-400/50 bg-sky-500/15 st-txt-info">+ 🛡️ Schutz-Mod</button>
                <button type="button" data-action="atag-add-mod" data-mtype="stat" class="btn py-1 px-2 text-[11px] font-bold border-emerald-400/50 bg-emerald-500/15 st-txt-ok">+ 📊 Werte-Mod</button>
                <button type="button" data-action="atag-add-mod" data-mtype="roll_mod" class="btn py-1 px-2 text-[11px] font-bold border-purple-400/50 bg-purple-500/15 st-txt-mlp">+ 🎲 Proben / Situativ</button>
              </div>
            </div>
            ${mods.length?`<div class="space-y-1.5">${mods.map((mod,idx)=>{
              const perXChk=`<label class="inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer px-1.5 py-0.5 rounded border ${mod.perX?'border-amber-400/60 bg-amber-500/20 st-txt-warn':'bdr-line bg-[var(--st-subtle)] t-mut'}" data-tip="${hasX?'Multipliziert den Wert automatisch mit dem (X)-Wert auf der Rüstung':'Füge (X) im Tag-Namen hinzu, damit dieser Wert pro X skaliert'}"><input type="checkbox" data-atag-mod="${idx}:perX" ${mod.perX?'checked':''}/><span>× X</span></label>`;
              if(mod.type==='prot_mod'){
                return `<div class="p-2 rounded-lg border border-sky-400/35 bg-[var(--st-subtle)] flex flex-wrap items-center gap-1.5 text-xs">
                  <span class="font-extrabold st-txt-info shrink-0">🛡️ Schutz</span>
                  <input type="number" data-atag-mod="${idx}:val" value="${esc(mod.val??1)}" class="inp w-16 py-1 px-1.5 text-center font-black tabular"/>
                  ${perXChk}
                  <select data-atag-mod="${idx}:target" class="inp py-1 px-2 text-xs font-bold flex-1 min-w-[140px]">${protOpts.map(([k,l])=>`<option value="${k}" ${mod.target===k?'selected':''}>${esc(l)}</option>`).join('')}</select>
                  ${mod.target==='custom'?`<input type="text" list="dlArmorTagDmgTypes" data-atag-mod="${idx}:dmgType" value="${esc(mod.dmgType||'')}" placeholder="z. B. Kälte, Feuer…" class="inp py-1 px-2 text-xs w-32 font-bold"/>`:''}
                  <button type="button" data-action="atag-del-mod" data-idx="${idx}" aria-label="Baustein entfernen" class="text-rose-400 font-black px-1.5 ml-auto cursor-pointer">✕</button>
                </div>`;
              }
              if(mod.type==='stat'){
                return `<div class="p-2 rounded-lg border border-emerald-400/35 bg-[var(--st-subtle)] flex flex-wrap items-center gap-1.5 text-xs">
                  <span class="font-extrabold st-txt-ok shrink-0">📊 Wert</span>
                  <input type="number" step="${mod.target==='moveBase'?'0.5':'1'}" data-atag-mod="${idx}:val" value="${esc(mod.val??-5)}" class="inp w-16 py-1 px-1.5 text-center font-black tabular"/>
                  ${perXChk}
                  <select data-atag-mod="${idx}:target" class="inp py-1 px-2 text-xs font-bold flex-1 min-w-[140px]">${statOpts.map(([k,l])=>`<option value="${k}" ${mod.target===k?'selected':''}>${esc(l)}</option>`).join('')}</select>
                  <button type="button" data-action="atag-del-mod" data-idx="${idx}" aria-label="Baustein entfernen" class="text-rose-400 font-black px-1.5 ml-auto cursor-pointer">✕</button>
                </div>`;
              }
              return `<div class="p-2 rounded-lg border border-purple-400/35 bg-[var(--st-subtle)] space-y-1.5 text-xs">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-extrabold st-txt-mlp shrink-0">🎲 Probe</span>
                  <select data-atag-mod="${idx}:kind" class="inp py-1 px-2 text-xs font-bold">
                    <option value="adv" ${mod.kind==='adv'?'selected':''}>Vorteil</option>
                    <option value="dis" ${mod.kind==='dis'?'selected':''}>Nachteil</option>
                    <option value="rollmod" ${mod.kind==='rollmod'?'selected':''}>Wurf-Mod (±)</option>
                    <option value="crit" ${mod.kind==='crit'?'selected':''}>Krit-Bereich (±)</option>
                  </select>
                  <input type="number" data-atag-mod="${idx}:val" value="${esc(mod.val??1)}" class="inp w-16 py-1 px-1.5 text-center font-black tabular"/>
                  ${perXChk}
                  <select data-atag-mod="${idx}:scope" class="inp py-1 px-2 text-xs font-bold flex-1 min-w-[125px]">${scopeOpts.map(([k,l])=>`<option value="${k}" ${mod.scope===k?'selected':''}>${esc(l)}</option>`).join('')}</select>
                  ${mod.scope==='attr'?`<select data-atag-mod="${idx}:attrKey" class="inp py-1 px-2 text-xs font-bold">${ATTRS.map(a=>`<option value="${a.k}" ${mod.attrKey===a.k?'selected':''}>${a.k}</option>`).join('')}</select>`:''}
                  ${mod.scope==='skill'?`<input type="text" data-atag-mod="${idx}:skillName" value="${esc(mod.skillName||'')}" placeholder="Fertigkeitsname…" class="inp py-1 px-2 text-xs w-32 font-bold"/>`:''}
                  <button type="button" data-action="atag-del-mod" data-idx="${idx}" aria-label="Baustein entfernen" class="text-rose-400 font-black px-1.5 ml-auto cursor-pointer">✕</button>
                </div>
                ${(mod.kind==='adv'||mod.kind==='dis')?`<div class="flex flex-wrap items-center gap-2 pl-1">
                  <label class="inline-flex items-center gap-1 text-[11px] font-bold t-mut cursor-pointer"><input type="checkbox" data-atag-mod="${idx}:situational" ${mod.situational?'checked':''}/><span>Nur situativ (im Würfelassistenten anklickbar)</span></label>
                  ${mod.situational?`<input type="text" data-atag-mod="${idx}:sitLabel" value="${esc(mod.sitLabel||'')}" placeholder="Situations-Name (z. B. Bei Kälte, Im Wasser)…" class="inp py-0.5 px-2 text-[11px] flex-1 min-w-[160px]"/>`:''}
                </div>`:''}
              </div>`;
            }).join('')}</div>`:`<div class="text-[11px] t-mut italic">Noch keine automatischen Bausteine – nutze die Buttons oben, um Schutz-, Werte- oder Proben-Effekte hinzuzufügen (optional).</div>`}
            <datalist id="dlArmorTagDmgTypes">${dmgTypes.map(d=>`<option value="${esc(d)}"></option>`).join('')}</datalist>
          </div>
          ${previewChips.length?`<div class="px-2.5 py-1.5 rounded-lg bg-[var(--st-subtle)] border bdr-line text-[11px] flex flex-wrap items-center gap-1.5"><span class="font-extrabold text-acc">💬 Wirkung:</span>${previewChips.map(c=>`<span class="px-1.5 py-0.5 rounded bg-acc-soft border bdr-acc text-[10px] font-bold">${esc(c)}</span>`).join('')}</div>`:''}
          <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button type="button" data-action="cancel-edit-armor-tag" class="btn py-1.5 px-3 text-xs">Abbrechen</button>
            <button type="button" data-action="save-armor-tag" class="btn btn-ok py-1.5 px-4 text-xs font-black">💾 Rüstungs-Tag speichern</button>
          </div>
        </div>`;
      })():`<div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs t-mut">Klicke bei einem beliebigen Tag auf <strong>✏️</strong>, um Name, Beschreibung &amp; automatische Regel-Bausteine zu bearbeiten.</span>
        <button type="button" data-action="new-armor-tag" class="btn btn-ok py-1.5 px-3.5 text-xs font-black shrink-0">+ ✨ Neuer Rüstungs-Tag (Baukasten)</button>
      </div>`;
      m.innerHTML=modalShell('Rüstungs-Tags (Baukasten &amp; Verwaltung)','Editierbare Rüstungs-Tags mit optionalen Schutz-, Werte- &amp; Proben-Bausteinen. Nutze (X) im Namen für variable Zahlenwerte.',
        `<div class="space-y-3">
          ${editorHtml}
          <div class="space-y-1.5 max-h-80 overflow-y-auto pr-1">${S.armorTagList.length?S.armorTagList.map(t=>{
            const chips=describeArmorTagModsShort(t,null);
            const isEd=Boolean(draft&&origName&&origName.toLowerCase()===t.name.toLowerCase());
            return `<div class="subcard py-2 px-3 flex items-start justify-between gap-2 text-xs ${isEd?'border-sky-400 bg-sky-500/10':''}">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-extrabold text-acc">${esc(t.name)}</span>
                  ${chips.map(c=>`<span class="px-1.5 py-0.5 rounded bg-[var(--st-subtle)] border bdr-line text-[10px] font-bold">${esc(c)}</span>`).join('')}
                </div>
                ${t.desc?`<p class="text-[11px] t-mut">${esc(t.desc)}</p>`:''}
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-action="edit-armor-tag" data-val="${esc(t.name)}" data-tip="Tag bearbeiten (Name, Beschreibung &amp; Bausteine)" class="btn py-0.5 px-2 text-[11px] font-bold">✏️<span class="hidden sm:inline"> Bearbeiten</span></button>
                <button type="button" data-action="del-list-item" data-val="${esc(t.name)}" data-tip="Tag löschen" class="text-rose-400 font-black px-1.5 py-0.5 cursor-pointer">✕</button>
              </div>
            </div>`;
          }).join(''):`<div class="text-xs t-mut py-4 text-center">Liste ist noch leer – erstelle oben deinen ersten Rüstungs-Tag.</div>`}</div>
        </div>`,
        `<button type="button" data-action="reset-list" class="btn mr-auto">↺ Standardliste (${DEF_ARMOR_TAGS.length} Tags)</button><button type="button" data-action="close-modal" class="btn btn-pri px-5">Fertig</button>`,'max-w-3xl');
      return;
    }
    if(lt==='weaponTags'||lt==='ammoTags'){
      const tagMeta={
        weaponTags:['Waffeneigenschaften (Tags)',S.weaponTagList,'Neue Eigenschaft, z.B. Scharfkantig (X)...'],
        ammoTags:['Munitions-Tags',S.ammoTagList,'Neuer Munitions-Tag, z.B. Widerhaken (X)...']
      }[lt];
      m.innerHTML=modalShell(`${tagMeta[0]}`,'Alphabetisch sortiert. Nutze (X) im Namen für einen variablen Zahlenwert auf dem Gegenstand.',
        `<form id="formAddListItem" class="subcard space-y-2">
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input id="inpListItem" type="text" placeholder="${tagMeta[2]}" class="inp sm:col-span-5 font-bold"/>
            <input id="inpListDesc" type="text" placeholder="Tooltip-Erklärung (z.B. Verursacht +X Schaden...)" class="inp sm:col-span-5"/>
            <button type="submit" class="btn btn-ok sm:col-span-2">+ Tag</button>
          </div>
        </form>
        <div class="space-y-1.5 max-h-80 overflow-y-auto pr-1">${tagMeta[1].length?tagMeta[1].map(t=>`<div data-tip="${esc(t.name+(t.desc?'\n'+t.desc:''))}" class="subcard py-1.5 px-3 flex items-start justify-between gap-2 text-xs cursor-help"><div><span class="font-extrabold text-acc">${esc(t.name)}</span>${t.desc?`<p class="text-[11px] t-mut mt-0.5">${esc(t.desc)}</p>`:''}</div><button type="button" data-action="del-list-item" data-val="${esc(t.name)}" class="text-rose-400 font-black shrink-0">✕</button></div>`).join(''):`<div class="text-xs t-mut py-4 text-center">Liste ist noch leer – füge oben eigene Tags hinzu.</div>`}</div>`,
        `${lt==='weaponTags'?`<button type="button" data-action="reset-list" class="btn mr-auto">↺ Standardliste (${DEF_WEAPON_TAGS.length} Eigenschaften)</button>`:(tagMeta[1].length?`<button type="button" data-action="reset-list" class="btn mr-auto">Liste leeren</button>`:'')}<button type="button" data-action="close-modal" class="btn btn-pri px-5">Fertig</button>`,'max-w-2xl');
      return;
    }
    const normLt=(lt==='subcat'||lt==='pwTag')?'pwTag':lt;
    const meta={
      pwTag:['Tags (Kräfte & Augmente)',S.pwTagList||DEF_PW_TAGS,'Neues Tag (z.B. Fernkampf, Ritual)…'],
      useRes:['Einsatzkosten-Ressourcen',S.useResList,'Eigene Ressource...'],
      dmgTypes:['LP-Schadenstypen (Standardliste)',getSheetDmgTypeList(S),'Neuer LP-Schadenstyp (z.B. Kälte, Gift, Schall)…'],
      mlpDmgTypes:['mLP-Schadenstypen (Standardliste)',getSheetMlpDmgTypeList(S),'Neuer mLP-Schadenstyp (z.B. Wahnsinn, Verzweiflung)…'],
      customStats:['Eigene Baukasten-Variablen',S.customStats,'Neue Variable (z.B. Tragkraft)...']
    }[normLt]||{pwTag:['Tags (Kräfte & Augmente)',S.pwTagList||DEF_PW_TAGS,'Neues Tag…']}.pwTag;
    const quickPools=normLt==='useRes'?`<div class="space-y-1"><span class="text-[11px] font-bold t-mut">Charakterbogen-Pools schnell hinzufügen:</span><div class="flex flex-wrap gap-1.5">${['ap','map','lp','mlp','cres',...(S.extraSecList||[]).map(x=>'ex_'+x.id)].map(pk=>`<button type="button" data-action="quick-add-res" data-val="${pk}" ${S.useResList.includes(pk)?'disabled':''} class="btn py-1 px-2 text-xs">+ ${esc(getResLabel(pk))}</button>`).join('')}</div></div>`:'';
    const subNote=normLt==='pwTag'
      ?'Hauptaktionsarten &amp; Aktionsunterarten sind fest vorgegeben und können nicht als Tag angelegt werden.'
      :(normLt==='dmgTypes'
        ?`Standardtypen für LP (${DEF_DMG_TYPES.join(', ')}) sowie eigene Erweiterungen für Kräfte-Aktionswürfe &amp; Schadensverrechnung.`
        :(normLt==='mlpDmgTypes'
          ?`Standardtypen für mLP (${DEF_MLP_DMG_TYPES.join(', ')}) sowie eigene Erweiterungen für mentale Schadensverrechnung.`
          :'Änderungen werden im Charakterbogen gespeichert und mit exportiert.'));
    m.innerHTML=modalShell(`${meta[0]}`,subNote,
      `${quickPools}<form id="formAddListItem" class="flex gap-2"><input id="inpListItem" type="text" placeholder="${meta[2]}" class="inp flex-1"/><button type="submit" class="btn btn-ok">+ Hinzufügen</button></form>
      <div class="flex flex-wrap gap-1.5">${meta[1].length?meta[1].map(item=>{const iTip=normLt==='pwTag'?getPwTermTip(item):'';return `<span ${iTip?`data-tip="${esc(iTip)}"`:''} class="subcard py-1.5 px-2.5 inline-flex items-center gap-2 text-xs font-bold ${iTip?'cursor-help':''}"><span>${esc(normLt==='useRes'?getResLabel(item):item)}</span><button type="button" data-action="del-list-item" data-val="${esc(item)}" class="text-rose-400 font-black">✕</button></span>`;}).join(''):`<span class="text-xs t-mut">Liste ist leer.</span>`}</div>`,
      `${normLt!=='customStats'?`<button type="button" data-action="reset-list" class="btn mr-auto">↺ Standardliste</button>`:''}<button type="button" data-action="close-modal" class="btn btn-pri px-5">Fertig</button>`,'max-w-lg');
    return;
  }
  if(UI.modal==='settings'){
    const inLobbyView=Boolean(UI.inLobby||UI.inHome);
    const isLobbyScope=inLobbyView||S.appearance.editScope==='lobby', isPer=!isLobbyScope&&S.appearance.mode==='perTab', tgt=getEditStyleSlot();
    const sheetIsEnemy=isEnemySheet(S), sheetDispName=String(S.profile?.name||'').trim()||(sheetIsEnemy?'Unbenannter NSC':'Unbenannter Held');
    const actFormObj=(!isLobbyScope&&S.forms?.enabled)?getActiveForm(S):null;
    const isAltForm=Boolean(actFormObj&&!actFormObj.isBase);
    const isFormOwnTheme=Boolean(isAltForm&&actFormObj.useOwnTheme);
    const curScopeDark=isLobbyScope?(S.appearance.lobbyDark!==undefined?Boolean(S.appearance.lobbyDark):Boolean(S.appearance.dark)):Boolean(S.appearance.dark);
    const scopeBaseName=isFormOwnTheme?`${sheetDispName} (${actFormObj.icon||'🦋'} ${actFormObj.name})`:sheetDispName;
    const scopeLbl=isLobbyScope?'Lobby & Startseite':(isPer?`${scopeBaseName} • ${TABS.find(t=>t.id===S.appearance.editScope)?.l||''}`:`${scopeBaseName} • Alle Reiter`);
    const scopePill=isLobbyScope
      ?`<span class="st-chip is-acc" data-tip="Gilt nur für Lobby &amp; Startseite – Charakter- und NSC-Bögen behalten jeweils ihr eigenes Farbschema.">Nur Lobby${CLOUD.currentUser?` (${esc(CLOUD.currentUser)})`:''}</span>`
      :(isFormOwnTheme
        ?`<span class="st-chip is-warn" data-tip="Du bearbeitest das eigene Farblayout dieser Form. Das Grundform-Design bleibt unberührt.">${esc(actFormObj.icon||'🦋')} Form-Design: ${esc(actFormObj.name)}</span>`
        :`<span class="${sheetIsEnemy?'st-badge-npc':'st-chip is-acc'}" data-tip="Farbschemata gelten immer spezifisch pro Charakter-/NSC-Bogen. Andere Bögen bleiben davon unberührt.">${icon(sheetIsEnemy?'npc':'user','w-3 h-3')}<span>Nur dieser Bogen: ${esc(sheetDispName)}</span></span>`);
    const d=UI.palDraft||{}, activeCp=(S.customPalettes||[]).find(p=>p.id===tgt.palette);
    const colFields=[
      ['bg','Hintergrund',d.bg||'#020617'],
      ['acc','Primär-Akzent',d.acc||'#0ea5e9'],
      ['acc2','Sekundär-Akzent',d.acc2||'#6366f1'],
      ['txt','Haupttext',d.txt||'#f1f5f9'],
      ['mut','Sekundärtext',d.mut||'#94a3b8'],
      ['btnTxt','Button-Text',d.btnTxt||'#ffffff']
    ];
    const formsSettingsCard=(!inLobbyView&&!CLOUD.viewingRemote)?`<div class="subcard p-2.5 flex flex-wrap items-center justify-between gap-2 border ${S.forms?.enabled?'bdr-acc bg-acc-soft/15':'bdr-line'}">
      <div class="space-y-0.5 min-w-0">
        <div class="text-xs font-extrabold text-acc flex items-center gap-1.5"><span>🦋 CHARAKTER-FORMEN &amp; EXTRABILDER</span><span class="px-1.5 py-0.2 rounded text-[10px] font-black ${S.forms?.enabled?'bg-emerald-500/20 st-txt-ok border border-emerald-400/50':'bg-[var(--st-subtle)] t-mut border bdr-line'}">${S.forms?.enabled?`${(S.forms.items||[]).length} Formen`:'Aus'}</span></div>
        <p class="text-[11px] t-mut">Alternative Formen (z. B. Tiergestalten) mit eigenen Attributen, Größe, Schwellen, Bewegung, Trefferzonen, Bildern &amp; Farblayouts.</p>
      </div>
      <button type="button" data-action="open-forms-modal" class="btn py-1.5 px-3 text-xs font-black bdr-acc bg-acc-soft text-acc shrink-0">🦋 Formen verwalten</button>
    </div>`:'';
    const altFormDesignBanner=(isAltForm&&!CLOUD.viewingRemote)?`<div class="p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${isFormOwnTheme?'border-amber-400/55 bg-amber-500/12':'bdr-line bg-[var(--st-subtle)]'}">
      <div class="min-w-0 flex-1 space-y-0.5">
        <div class="font-extrabold ${isFormOwnTheme?'st-txt-warn':'text-acc'}">${esc(actFormObj.icon||'🦋')} ${isFormOwnTheme?`Eigenes Design aktiv für „${esc(actFormObj.name)}“`:`Aktive Form „${esc(actFormObj.name)}“ erbt Grundform-Design`}</div>
        <div class="text-[11px] t-mut">${isFormOwnTheme?'Änderungen an Farbschema, Hell/Dunkel, Reitern oder Hintergrund gelten nur für diese Form. Die Grundform bleibt unverändert.':'Sobald du hier das Design änderst, erhält diese Form automatisch ihr eigenes Design (die Grundform bleibt unverändert).'}</div>
      </div>
      <button type="button" data-action="settings-toggle-form-own-theme" data-id="${esc(actFormObj.id)}" data-on="${isFormOwnTheme?'0':'1'}" class="btn py-1 px-2.5 text-xs font-bold shrink-0 ${isFormOwnTheme?'':'bdr-acc bg-acc-soft text-acc'}">${isFormOwnTheme?'↺ Grundform-Design erben':'🎨 Eigenes Design aktivieren'}</button>
    </div>`:'';
    m.innerHTML=modalShell('Optionen, Datei &amp; Design','Kompletter Export &amp; Import inkl. eigenen Farbpaletten, Listen, Box-Größen &amp; Bildern.',
      `${canManageIconsOrMarkers()?`<div class="subcard ${CLOUD.isAdmin?'st-admin-callout':'st-gm-callout'} p-2.5 flex flex-wrap items-center justify-between gap-2" data-tip="Serverweite Änderungen an Status-Icons und Karten-Markierungen gelten für alle Nutzer">
      <div class="text-xs font-extrabold ${CLOUD.isAdmin?'st-txt-warn':'st-txt-mlp'} flex flex-wrap items-center gap-1.5">${CLOUD.isAdmin?`<span class="st-badge-admin !py-0 !px-1.5 !text-[9px]">${icon('crown','w-2.5 h-2.5')}<span>Nur Admin</span></span><span>Admin- &amp; Spielleiter-Verwaltung (Server)</span>`:`<span class="st-badge-gm !py-0 !px-1.5 !text-[9px]">${icon('shield','w-2.5 h-2.5')}<span>Nur SL</span></span><span>Spielleiter-Verwaltung (Server)</span>`}</div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="open-admin-icons" data-tip="Globale Icons für Standard- &amp; erweiterte Statuseffekte (Unruhe, Nass, Schock) zentral verwalten" class="btn py-1 px-3 text-xs font-extrabold border-amber-400/60 bg-amber-500/20 st-txt-warn">🎨 Status-Icons</button>
        <button type="button" data-action="open-token-markers" data-tip="Markierungs-Symbole für Spieler-Tokens auf der Kampagnenkarte importieren, per Drag &amp; Drop sortieren und löschen" class="btn py-1 px-3 text-xs font-extrabold border-sky-400/60 bg-sky-500/20 st-txt-info">🏷️ Karten-Markierungen (${(TOKEN_MARKERS?.items||[]).length})</button>
      </div>
    </div>`:''}
    ${formsSettingsCard}
    <div class="subcard space-y-2.5"><h3 class="text-xs font-extrabold text-acc">1. EXPORT, IMPORT &amp; RESET</h3><div class="flex flex-wrap items-center gap-2"><button type="button" data-action="export-json" class="btn btn-pri">⬇ Charakter exportieren (.json)</button><button type="button" data-action="import-json" class="btn">⬆ Charakter importieren (.json)</button>${UI.confirmNew?`<div class="flex gap-1.5 ml-auto"><button type="button" data-action="new-sheet-yes" class="btn bg-rose-600 text-white">Alles leeren!</button><button type="button" data-action="new-sheet-no" class="btn">Abbrechen</button></div>`:`<button type="button" data-action="new-sheet-ask" class="btn btn-err ml-auto">Neuer Charakterbogen</button>`}</div></div><div class="subcard space-y-2"><h3 class="text-xs font-extrabold text-acc">Karten-Editor</h3><p class="text-[11px] t-mut">Eigene Seite zum Bauen von Karten. Nicht die Kampagnenkarte. Export und Import liegen nur dort.</p><a class="btn btn-pri" href="?editor=1">Karten-Editor öffnen</a></div>
      <div class="subcard space-y-3"><div class="flex flex-wrap items-center justify-between gap-2"><div class="flex flex-wrap items-center gap-2"><h3 class="text-xs font-extrabold text-acc">2. MODUS &amp; REITER-DESIGN</h3>${scopePill}</div><button type="button" data-action="toggle-dark" class="btn">🌓 ${curScopeDark?'Dunkles Design':'Helles Design'}</button></div>${altFormDesignBanner}${isLobbyScope
      ?`<div class="pt-2 border-t bdr-line flex flex-wrap items-center justify-between gap-2 text-xs"><span class="text-acc font-bold">Eigenes Farbschema für deine Lobby &amp; Startseite${CLOUD.currentUser?` (${esc(CLOUD.currentUser)})`:''} – unabhängig von deinen Charakter- &amp; NSC-Bögen.</span>${!inLobbyView?`<button type="button" data-action="edit-scope" data-scope="${esc(S.activeTab||'attributes')}" class="btn py-1 px-2.5 text-[11px]">← Bogen-Design bearbeiten</button>`:''}</div>`
      :`<div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t bdr-line"><span class="text-xs font-bold">Bogen-Design:</span><div class="inline-flex flex-wrap rounded-xl p-1 bg-[var(--st-subtle)] border bdr-line"><button type="button" data-action="app-mode" data-mode="global" class="px-3 py-1 rounded-lg text-xs font-extrabold ${!isPer?'bg-acc-soft text-acc':''}">Ganzer Bogen</button><button type="button" data-action="app-mode" data-mode="perTab" class="px-3 py-1 rounded-lg text-xs font-extrabold ${isPer?'bg-acc-soft text-acc':''}">Pro Reiter</button><button type="button" data-action="edit-scope" data-scope="lobby" class="px-3 py-1 rounded-lg text-xs font-extrabold hover:text-acc">🏠 Lobby-Design</button></div></div>${isPer?`<div class="flex flex-wrap gap-1.5">${TABS.map(t=>`<button type="button" data-action="edit-scope" data-scope="${t.id}" class="btn text-xs ${S.appearance.editScope===t.id?'btn-pri':''}">${t.l}</button>`).join('')}</div>`:''}`}</div>
      <div class="subcard space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-xs font-extrabold text-acc">3. LAYOUT-THEMA &amp; EIGENE FARBPALETTEN (${esc(scopeLbl)})</h3>
            <div class="text-[10px] t-mut">Vorauswahl inspiriert von Sanzo Wadas „A Dictionary of Color Combinations“ · bisherige Farbschemata bleiben als eigene Paletten erhalten</div>
          </div>
          <button type="button" data-action="toggle-pal-builder" class="btn ${UI.palBuilderOpen?'btn-pri':'bdr-acc bg-acc-soft text-acc'} py-1 px-2.5 text-xs">🎨 ${UI.palBuilderOpen?'Farb-Konfigurator schließen':'Eigenes Farbschema konfigurieren'}</button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          ${Object.entries(PALETTES).map(([k,p])=>`<button type="button" data-action="pick-pal" data-pal="${k}" class="subcard p-2.5 flex items-center gap-2.5 text-left ${tgt.palette===k&&!tgt.customColors?'bdr-acc ring-2 ring-sky-400/30':''}"><span class="flex -space-x-1.5 shrink-0">${p[2].map(c=>`<span class="w-4 h-4 rounded-full border border-[var(--st-bdr-strong)]" style="background:${c}"></span>`).join('')}</span><span class="min-w-0"><span class="block text-xs font-extrabold truncate">${esc(p[0])}</span><span class="block text-[10px] t-mut truncate">${esc(p[1])}</span></span></button>`).join('')}
        </div>
        ${(S.customPalettes||[]).length?`<div class="pt-2 border-t bdr-line space-y-2">
          <div class="text-[11px] font-extrabold text-acc uppercase tracking-wider">Gespeicherte eigene Farbpaletten (${S.customPalettes.length})</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            ${S.customPalettes.map(cp=>`<div class="subcard p-2 flex items-center justify-between gap-2 ${tgt.palette===cp.id&&!tgt.customColors?'bdr-acc ring-2 ring-sky-400/30':''}">
              <button type="button" data-action="pick-pal" data-pal="${esc(cp.id)}" class="flex items-center gap-2 text-left min-w-0 flex-1">
                <span class="flex -space-x-1.5 shrink-0">${[cp.bg,cp.acc,cp.acc2].map(c=>`<span class="w-4 h-4 rounded-full border border-[var(--st-bdr-strong)]" style="background:${esc(c)}"></span>`).join('')}</span>
                <span class="min-w-0"><span class="block text-xs font-extrabold truncate">${esc(cp.name)}</span><span class="block text-[10px] t-mut truncate">${cp.isLt?'Helle Basis':'Dunkle Basis'} • Eigene</span></span>
              </button>
              <button type="button" data-action="del-custom-pal" data-id="${esc(cp.id)}" data-tip="Eigene Palette löschen" class="btn btn-err py-0.5 px-1.5 text-[10px] shrink-0">✕</button>
            </div>`).join('')}
          </div>
        </div>`:''}
        ${UI.palBuilderOpen?`<div class="p-3.5 rounded-xl border-2 bdr-acc bg-[var(--st-subtle)] space-y-3 mt-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-xs font-extrabold text-acc">🎨 Eigenes Farbschema live konfigurieren &amp; speichern</div>
              <div class="text-[11px] t-mut">Jede Farbänderung wird sofort live auf dem Bogen angezeigt. Speichere deine Lieblingskombination als eigene Palette ab.</div>
            </div>
            <button type="button" data-action="pal-draft-islt" class="btn py-1 px-2.5 text-xs">${d.isLt?'☀️ Helle Oberfläche (Kontrast)':'🌙 Dunkle Oberfläche (Kontrast)'}</button>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            ${colFields.map(([fk,fl,fv])=>`<div class="subcard p-2 flex flex-col gap-1">
              <span class="text-[10px] font-bold t-mut">${fl}</span>
              <div class="flex items-center gap-1.5">
                <input type="color" data-pal-col="${fk}" value="${esc(isHex(fv)?fv:'#0ea5e9')}" class="w-8 h-7 shrink-0"/>
                <input type="text" data-pal-hex="${fk}" maxlength="7" value="${esc(String(fv||'').toUpperCase())}" class="inp w-full py-0.5 px-1.5 font-mono text-xs font-bold uppercase"/>
              </div>
            </div>`).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-2 pt-2 border-t bdr-line">
            <input id="inpCustomPalName" data-pal-name="1" type="text" value="${esc(d.name||'')}" placeholder="Name für Farbpalette (z.B. Blutmond, Arkan-Gold)..." class="inp flex-1 min-w-0 w-full sm:w-auto sm:min-w-[180px] text-xs font-bold"/>
            <button type="button" data-action="save-custom-pal" class="btn btn-ok py-1.5 px-3.5 text-xs">💾 Als neue Palette speichern</button>
            ${activeCp?`<button type="button" data-action="update-custom-pal" data-id="${esc(activeCp.id)}" class="btn btn-pri py-1.5 px-3 text-xs">✓ „${esc(activeCp.name)}“ überschreiben</button>`:''}
          </div>
        </div>`:''}
      </div>
      <div class="subcard space-y-3"><div class="flex flex-wrap items-center justify-between gap-2"><h3 class="text-xs font-extrabold text-acc">4. HINTERGRUNDBILD (${esc(scopeLbl)})</h3><div class="flex flex-wrap gap-2"><button type="button" data-action="pick-bg" class="btn btn-pri">${tgt.bg?'🖼 Bild verwalten':'🖼 Bild wählen'}</button></div></div>
      ${safeImgUrl(tgt.bg)?`<div class="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t bdr-line items-center"><div class="sm:col-span-4"><div role="button" tabindex="0" data-action="pick-bg" data-tip="Hintergrundbild verwalten (ändern, Großansicht, herunterladen oder entfernen) — Rechtsklick zum Speichern" class="w-full block p-0 rounded-lg overflow-hidden border bdr-line cursor-pointer hover:opacity-90 transition-opacity"><img src="${esc(safeImgUrl(tgt.bg))}" alt="Hintergrundbild" class="w-full h-24 object-cover block"/></div></div><div class="sm:col-span-8 space-y-2"><div><div class="flex justify-between text-xs font-bold"><span>Schleier</span><span id="bgOvLbl">${tgt.overlay}%</span></div><input id="rngOverlay" type="range" min="0" max="95" value="${tgt.overlay}" class="w-full"/></div><div><div class="flex justify-between text-xs font-bold"><span>Unschärfe</span><span id="bgBlurLbl">${tgt.blur||0} px</span></div><input id="rngBlur" type="range" min="0" max="20" value="${tgt.blur||0}" class="w-full"/></div></div></div>`:''}</div>`,
      `<button type="button" data-action="close-modal" class="btn btn-pri px-6">Fertig</button>`,'max-w-3xl');
    const statsHost=m.querySelector('.modal-body');
    if(statsHost) statsHost.insertAdjacentHTML('afterbegin', `<section class="subcard space-y-2 border-emerald-500/30"><h3 class="text-xs font-extrabold text-acc">Statistiken</h3>${CLOUD.currentUser?renderAccountStatsBody():'<p class="text-xs t-mut">Melde dich an, um Spielzeit und Charakter-Stats zu sehen.</p>'}</section>`);
    return;
  }
  if(UI.modal==='powerLibrary'){
    if(PWLIB.tab==='server') PWLIB.tab='basis';
    if(!CLOUD.isAdmin&&PWLIB.tab==='admin') PWLIB.tab='basis';
    const curTab=PWLIB.tab||'basis';
    const allPacks=getAllLibraryPacks();
    const basisPack=allPacks.find(p=>p.isBasisPack||p.id==='basisaktionen');
    const genPacks=allPacks.filter(p=>p.isGenericPack||p.id==='generische_augmente');
    const otherPacks=allPacks.filter(p=>!p.isBasisPack&&p.id!=='basisaktionen'&&!p.isGenericPack&&p.id!=='generische_augmente');
    const basisCnt=(basisPack?.powers?.length||0);
    const genCnt=genPacks.reduce((s,p)=>s+(p.augments?.length||0),0);
    const otherCnt=otherPacks.reduce((s,p)=>s+(p.powers?.length||0)+(p.augments?.length||0),0);
    const isCatalogTab=(curTab==='basis'||curTab==='packs'||curTab==='generic');
    const selTot=countPwLibSelectedTotal();

    const modalTabs=`<div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b bdr-line">
      <div class="st-modal-tabs">
        <button type="button" data-action="pwlib-tab" data-tab="basis" class="st-modal-tab ${curTab==='basis'?'is-active':''}">${icon('star','w-3.5 h-3.5')}<span>Basisaktionen</span> <span class="opacity-75 tabular">${basisCnt}</span></button>
        <button type="button" data-action="pwlib-tab" data-tab="packs" class="st-modal-tab ${curTab==='packs'?'is-active':''}">${icon('package','w-3.5 h-3.5')}<span>Pakete</span> <span class="opacity-75 tabular">${otherCnt}</span></button>
        <button type="button" data-action="pwlib-tab" data-tab="generic" class="st-modal-tab ${curTab==='generic'?'is-active':''}">${icon('puzzle','w-3.5 h-3.5')}<span>Generisch</span> <span class="opacity-75 tabular">${genCnt}</span></button>
        <button type="button" data-action="pwlib-tab" data-tab="local" class="st-modal-tab ${curTab==='local'?'is-active':''}">${icon('folder','w-3.5 h-3.5')}<span>Lokal</span></button>
        ${CLOUD.isAdmin?`<button type="button" data-action="pwlib-tab" data-tab="admin" data-tip="Nur für Admin sichtbar – Globale Kräfte-Bibliothek bearbeiten" class="st-modal-tab is-admin ${curTab==='admin'?'is-active':''}">${icon('crown','w-3.5 h-3.5')}<span>Admin</span></button>`:''}
      </div>
      <button type="button" data-action="pwlib-reload" ${PWLIB.loading?'disabled':''} aria-label="Bibliothek neu laden" data-tip="${PWLIB.lastLoadedTs?`Stand: ${esc(PWLIB.lastLoadedTs)}`:'Bibliothek neu laden'}" class="btn py-1 px-2.5 text-xs shrink-0 inline-flex items-center gap-1.5">${icon('refresh','w-3.5 h-3.5')}<span class="hidden sm:inline">Neu laden</span></button>
    </div>`;

    let tabBody='';
    if(isCatalogTab){
      let filterPillsHtml='';
      if(curTab==='basis'){
        const artList=['','Freiaktion','Schnellaktion','Hauptaktion','Vollaktion','Einsatz'];
        filterPillsHtml=artList.map(a=>`<button type="button" data-action="pwlib-set-art" data-art="${esc(a)}" ${a?`data-tip="${esc(getPwTermTip(a))}"`:''} class="st-pwlib-pill ${(PWLIB.filterArt||'')===a?'is-active':''}">${esc(a||'Alle Aktionsarten')}</button>`).join('');
      }else if(curTab==='generic'){
        const grpSet=new Set();
        genPacks.forEach(pk=>{
          (pk.augments||[]).forEach(a=>{
            if(!a) return;
            const sec=Array.isArray(pk.sections)?pk.sections.find(s=>s&&s.id===a.sectionId):null;
            grpSet.add(String(a.genericGroup||sec?.name||'Allgemein').trim()||'Allgemein');
          });
        });
        const grps=['',...Array.from(grpSet).sort((a,b)=>a.localeCompare(b,'de'))];
        filterPillsHtml=grps.map(g=>`<button type="button" data-action="pwlib-set-group" data-group="${esc(g)}" class="st-pwlib-pill ${(PWLIB.filterGroup||'')===g?'is-active':''}">${esc(g||'Alle Gruppen')}</button>`).join('');
      }else{
        const tierPills=[
          { k:'', l:'Alle Stufen' },
          ...Object.entries(PW_TIERS).filter(([k])=>k!=='basisaktion').map(([k,t])=>({ k, l:t.l }))
        ];
        filterPillsHtml=tierPills.map(tp=>`<button type="button" data-action="pwlib-set-tier" data-tier="${esc(tp.k)}" ${tp.k?`data-tip="${esc(getPwTierTip(tp.k))}"`:''} class="st-pwlib-pill ${(PWLIB.filterTier||'')===tp.k?'is-active':''}">${esc(tp.l)}</button>`).join('');
      }
      tabBody=`<div class="space-y-3 min-w-0">
        <div class="st-pwlib-toolbar">
          <div class="st-pwlib-search-row">
            <div class="st-pwlib-search-wrap">
              <span class="st-pwlib-search-ic">${icon('search','w-3.5 h-3.5')}</span>
              <input id="pwlibSearchInp" data-pwlib-inp="search" type="text" value="${esc(PWLIB.search)}" placeholder="Nach Name, Aktionsart, Effekt oder Tag filtern…" class="inp st-pwlib-search-inp text-xs"/>
              ${PWLIB.search?`<button type="button" data-action="pwlib-clear-search" aria-label="Suche leeren" class="st-pwlib-search-clear">${icon('close','w-3.5 h-3.5')}</button>`:''}
            </div>
            <button type="button" data-action="pwlib-toggle-opts" class="btn py-1.5 px-2.5 text-xs font-bold shrink-0 inline-flex items-center gap-1.5 ${PWLIB.optsOpen?'btn-pri':''}" data-tip="Duplikat-Verhalten &amp; Paket-Struktur einstellen">${icon('sliders','w-3.5 h-3.5')}<span>Optionen</span>${((PWLIB.dedupeMode&&PWLIB.dedupeMode!=='ask')||PWLIB.keepPackSubsections)?`<span class="w-1.5 h-1.5 rounded-full bg-current"></span>`:''}</button>
          </div>
          <div class="st-pwlib-filters">${filterPillsHtml}</div>
          ${PWLIB.optsOpen?renderPwLibImportOptsHtml():''}
        </div>
        ${PWLIB.error?`<div class="p-2.5 rounded-xl border st-tone-warn text-xs font-semibold inline-flex items-center gap-2 w-full">${icon('alertTriangle','w-4 h-4 shrink-0')}<span>${esc(PWLIB.error)}</span></div>`:''}
        <div id="pwlibPackList" class="min-w-0">${renderPwLibPackListHtml()}</div>
      </div>`;
    }else if(curTab==='local'){
      tabBody=`<div class="space-y-3.5 min-w-0">
        ${renderPwLibImportOptsHtml({includeTarget:true})}
        <div class="subcard p-4 space-y-3 border-2 border-dashed bdr-acc bg-acc-soft/10">
          <div class="flex items-start gap-2.5">
            <span class="text-acc shrink-0 mt-0.5">${icon('upload','w-4 h-4')}</span>
            <div class="space-y-1 min-w-0">
              <h3 class="text-sm font-extrabold text-acc">Lokale .json-Datei importieren</h3>
              <p class="text-xs t-mut">Importiere ein exportiertes Kräfte-Paket (<code>.json</code>), eine <code>powers-library.json</code> oder extrahiere Kräfte, Augmente &amp; Sektionen aus einem anderen Scherbensturm-Charakterbogen.</p>
            </div>
          </div>
          <button type="button" data-action="pwlib-pick-file" class="btn btn-pri py-2 px-4 text-xs font-bold inline-flex items-center gap-1.5">${icon('folder','w-3.5 h-3.5')}<span>.json-Datei auswählen &amp; importieren</span></button>
        </div>
        <div class="subcard p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-start gap-2.5 min-w-0 flex-1">
              <span class="text-acc shrink-0 mt-0.5">${icon('download','w-4 h-4')}</span>
              <div class="space-y-0.5 min-w-0">
                <h3 class="text-sm font-extrabold">Eigene Kräfte als Paket (.json) exportieren</h3>
                <p class="text-xs t-mut">Exportiert alle Sektionen, Kräfte &amp; Augmente dieses Bogens.</p>
              </div>
            </div>
            <span class="pill cursor-default text-[11px] tabular shrink-0">${S.powerSections.length} Sekt. · ${S.powers.length} Kräfte · ${S.augments.length} Augm.</span>
          </div>
          <button type="button" data-action="export-pw-all" class="btn btn-ok py-2 px-4 text-xs font-bold inline-flex items-center gap-1.5">${icon('download','w-3.5 h-3.5')}<span>Alle eigenen Kräfte exportieren (.json)</span></button>
        </div>
      </div>`;
    }else if(curTab==='admin'&&CLOUD.isAdmin){
      const flatSecs=getPwSecOptionsFlat();
      const selPack=allPacks.find(p=>p.id===PWLIB.adminPackId)||allPacks[0]||null;
      if(selPack&&PWLIB.adminPackId!==selPack.id) PWLIB.adminPackId=selPack.id;
      const ed=PWLIB.adminEdit;
      const isGenericPack=Boolean(selPack&&(selPack.isGenericPack||selPack.id==='generische_augmente'));

      const renderAdminItemEditor=()=>{
        if(!ed||!ed.draft) return '';
        const dr=ed.draft;
        const isAug=(ed.kind==='augment'||ed.kind==='generic');
        const isGen=(ed.kind==='generic'||Boolean(dr.isGeneric));
        const drArts=Array.isArray(dr.arts)&&dr.arts.length?dr.arts:(dr.art?[dr.art]:[]);
        const drSubs=Array.isArray(dr.actionSubs)?dr.actionSubs:[];
        const parentOpts=(selPack?.powers||[]).map(p=>`<option value="${esc(p.id)}" ${dr.parentPowerId===p.id?'selected':''}>${esc(p.name||'Unbenannte Kraft')}</option>`).join('');
        return `<div class="rounded-xl border-2 bdr-acc bg-[var(--surf2)] p-3 space-y-3 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
            <div class="font-black text-acc inline-flex items-center gap-1.5">${icon(ed.mode==='new'?'plus':'edit','w-3.5 h-3.5')}<span>${ed.mode==='new'?'Neu anlegen':'Bearbeiten'}: ${isGen?'Generisches Augment':(isAug?'Augment':'Kraft')}</span></div>
            <button type="button" data-action="pwlib-admin-edit-cancel" class="btn py-0.5 px-2 text-[11px]">Abbrechen</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div class="sm:col-span-6 min-w-0">
              <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Name *</label>
              <input data-pwlib-ed="name" type="text" value="${esc(dr.name||'')}" placeholder="z.B. Bewegungsstufe" class="inp w-full text-xs font-bold"/>
            </div>
            <div class="sm:col-span-3 min-w-0">
              <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Stufe / Lernkosten</label>
              <select data-pwlib-ed="tier" class="inp w-full text-xs font-semibold">
                ${Object.entries(PW_TIERS).map(([k,t])=>`<option value="${k}" ${(dr.tier||'marginal')===k?'selected':''}>${esc(t.l)} (${t.sp} SP${t.msp?'+1M':''})</option>`).join('')}
              </select>
            </div>
            <div class="sm:col-span-3 min-w-0">
              <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Voraussetzungen</label>
              <input data-pwlib-ed="req" type="text" value="${esc(dr.req||'-')}" placeholder="-" class="inp w-full text-xs"/>
            </div>
            ${isGen?`
              <div class="sm:col-span-4 min-w-0">
                <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Kategorie / Gruppe</label>
                <input data-pwlib-ed="genericGroup" type="text" value="${esc(dr.genericGroup||'Bewegung')}" placeholder="z.B. Bewegung, Vorbereitung" class="inp w-full text-xs font-bold"/>
              </div>
              <div class="sm:col-span-5 min-w-0">
                <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Bedingung / Gilt für</label>
                <input data-pwlib-ed="genericCond" type="text" value="${esc(dr.genericCond||'')}" placeholder="z.B. Kraft, bei der du dich bewegst" class="inp w-full text-xs"/>
              </div>
              <div class="sm:col-span-3 flex items-end pb-1">
                <label class="inline-flex items-center gap-1.5 font-bold cursor-pointer select-none">
                  <input data-pwlib-ed-chk="allowDuplicate" type="checkbox" ${dr.allowDuplicate?'checked':''} class="w-4 h-4 accent-cyan-400"/>
                  <span>Duplikat erlaubt</span>
                </label>
              </div>
            `:(isAug?`
              <div class="sm:col-span-6 min-w-0">
                <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Zugeordnete Kraft (im Paket)</label>
                <select data-pwlib-ed="parentPowerId" class="inp w-full text-xs font-semibold">
                  <option value="">Freies Augment</option>
                  ${parentOpts}
                </select>
              </div>
              <div class="sm:col-span-6 flex items-end pb-1">
                <label class="inline-flex items-center gap-1.5 font-bold cursor-pointer select-none">
                  <input data-pwlib-ed-chk="allowDuplicate" type="checkbox" ${dr.allowDuplicate?'checked':''} class="w-4 h-4 accent-cyan-400"/>
                  <span>Mehrfach erwerbbar (Duplikat)</span>
                </label>
              </div>
            `:'')}
            <div class="sm:col-span-12 space-y-1.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[10px] font-extrabold t-mut uppercase mr-1">Hauptaktionsart:</span>
                ${DEF_MAIN_ARTS.map(a=>{const wLbl=PW_ACTION_WEIGHT_LABELS[a]||'';return `<button type="button" data-action="pwlib-admin-ed-art" data-val="${esc(a)}" data-tip="${esc(getPwTermTip(a))}" class="px-2 py-0.5 rounded-lg border text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 ${drArts.includes(a)?'bdr-acc bg-acc-soft text-acc':'bdr-line bg-[var(--st-subtle)] t-mut'}"><span>${esc(a)}</span>${wLbl?`<span class="text-[10px] opacity-75 tabular">(${esc(wLbl)})</span>`:''}</button>`;}).join('')}
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[10px] font-extrabold t-mut uppercase mr-1">Unterart:</span>
                ${DEF_ACTION_SUBS.map(a=>`<button type="button" data-action="pwlib-admin-ed-sub" data-val="${esc(a)}" data-tip="${esc(getPwTermTip(a))}" class="px-2 py-0.5 rounded-lg border text-[11px] font-bold cursor-pointer ${drSubs.includes(a)?'st-tone-mlp':'bdr-line bg-[var(--st-subtle)] t-mut'}">${esc(a)}</button>`).join('')}
              </div>
            </div>
            <div class="sm:col-span-12 flex flex-wrap items-center gap-3 pt-0.5">
              <label class="inline-flex items-center gap-1.5 font-bold cursor-pointer select-none">
                <input data-pwlib-ed-chk="hideSpendBtn" type="checkbox" ${dr.hideSpendBtn?'checked':''} class="w-4 h-4 accent-amber-400"/>
                <span>Passiv (Einsetzen-Button ausblenden)</span>
              </label>
            </div>
            <div class="sm:col-span-12 min-w-0">
              <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Beschreibung</label>
              <textarea data-pwlib-ed="desc" rows="2" class="inp w-full text-xs">${esc(stripHtml(dr.desc||''))}</textarea>
            </div>
            <div class="sm:col-span-12 min-w-0">
              <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Effekte</label>
              <textarea data-pwlib-ed="effects" rows="3" class="inp w-full text-xs">${esc(stripHtml(dr.effects||''))}</textarea>
            </div>
            <div class="sm:col-span-12 min-w-0">
              <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Zusätzliche Regeln &amp; Infos</label>
              <textarea data-pwlib-ed="rules" rows="2" class="inp w-full text-xs">${esc(stripHtml(dr.rules||dr.notes||''))}</textarea>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button type="button" data-action="pwlib-admin-edit-cancel" class="btn py-1 px-3 text-xs">Abbrechen</button>
            <button type="button" data-action="pwlib-admin-edit-save" ${PWLIB.saving?'disabled':''} class="btn btn-pri py-1 px-4 text-xs font-black inline-flex items-center gap-1.5">${icon('save','w-3.5 h-3.5')}<span>${PWLIB.saving?'Speichere…':'In Bibliothek speichern'}</span></button>
          </div>
        </div>`;
      };

      const packItemsList=selPack?[
        ...(selPack.powers||[]).map(p=>({ kind:'power', it:p })),
        ...(selPack.augments||[]).map(a=>({ kind:(a.isGeneric||isGenericPack)?'generic':'augment', it:a }))
      ]:[];
      const admQ=String(PWLIB.search||'').trim().toLowerCase();
      const filteredAdminItems=admQ?packItemsList.filter(({it})=>`${it.name||''} ${it.genericGroup||''} ${stripHtml(it.effects||'')} ${stripHtml(it.rules||it.notes||'')}`.toLowerCase().includes(admQ)):packItemsList;

      tabBody=`<div class="space-y-3.5 min-w-0">
        <div class="st-admin-callout p-2.5 flex flex-wrap items-center gap-2 text-xs" data-tip="Nur für Admin sichtbar">
          <span class="st-badge-admin !py-0 !px-1.5 !text-[9px]">${icon('crown','w-2.5 h-2.5')}<span>Admin-Bereich</span></span>
          <span class="t-mut">Änderungen an Paketen, Kräften und Augmenten gelten serverweit für alle Nutzer.</span>
        </div>
        <div class="subcard st-admin-callout p-3 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-extrabold st-txt-warn flex flex-wrap items-center gap-1.5"><span>Bibliotheks-Editor</span><span class="st-badge-admin !py-0 !px-1.5 !text-[9px]">Nur Admin</span></h3>
              <p class="text-[11px] t-mut">Erstelle, bearbeite oder entferne Kräfte, Augmente, generische Augmente &amp; Pakete direkt in der Cloud-Bibliothek.</p>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-action="pwlib-admin-toggle-newpack" data-tip="Neues Kräfte-Paket in der globalen Bibliothek anlegen (Nur Admin)" class="btn py-1 px-2.5 text-xs font-bold inline-flex items-center gap-1 ${PWLIB.adminNewPackOpen?'btn-pri':''}">${icon('plus','w-3.5 h-3.5')}<span>Neues Paket</span></button>
              <button type="button" data-action="pwlib-download-full-repo-json" data-tip="Exportiert alle aktuellen Repo- &amp; Cloud-Pakete als fertige data/powers-library.json für GitHub" class="btn btn-ok py-1 px-2.5 text-xs font-bold inline-flex items-center gap-1">${icon('download','w-3.5 h-3.5')}<span>powers-library.json</span></button>
            </div>
          </div>

          ${PWLIB.adminNewPackOpen?`<div class="p-2.5 rounded-xl border bdr-line bg-[var(--surf2)] space-y-2 text-xs">
            <div class="font-extrabold">Neues Bibliotheks-Paket erstellen</div>
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input data-pwlib-inp="adminNewPackName" type="text" value="${esc(PWLIB.adminNewPackName||'')}" placeholder="Paketname (z.B. Kampfmanöver)" class="inp sm:col-span-5 text-xs font-bold"/>
              <input data-pwlib-inp="adminNewPackCat" type="text" value="${esc(PWLIB.adminNewPackCat||'Allgemein')}" placeholder="Kategorie" class="inp sm:col-span-3 text-xs"/>
              <input data-pwlib-inp="adminNewPackDesc" type="text" value="${esc(PWLIB.adminNewPackDesc||'')}" placeholder="Kurzbeschreibung" class="inp sm:col-span-4 text-xs"/>
            </div>
            <div class="flex justify-end gap-1.5">
              <button type="button" data-action="pwlib-admin-toggle-newpack" class="btn py-1 px-2.5 text-xs">Abbrechen</button>
              <button type="button" data-action="pwlib-admin-create-pack" ${PWLIB.saving?'disabled':''} class="btn btn-pri py-1 px-3 text-xs font-black inline-flex items-center gap-1">${icon('check','w-3.5 h-3.5')}<span>Paket anlegen</span></button>
            </div>
          </div>`:''}

          <div class="flex flex-wrap items-center gap-1.5">
            ${allPacks.map(pk=>`<button type="button" data-action="pwlib-admin-pick-pack" data-id="${esc(pk.id)}" class="px-2.5 py-1 rounded-lg border text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${selPack?.id===pk.id?'bdr-acc bg-acc-soft text-acc':'bdr-line bg-[var(--st-subtle)] t-mut hover:text-[var(--txt)]'}">${icon(pk.isBasisPack?'star':(pk.isGenericPack?'puzzle':'package'),'w-3.5 h-3.5')}<span>${esc(pk.name)}</span><span class="opacity-70 text-[10px] tabular">(${(pk.powers||[]).length+(pk.augments||[]).length})</span></button>`).join('')}
          </div>

          ${selPack?`<div class="space-y-2.5 pt-2 border-t bdr-line">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-black">${esc(selPack.name)}</span>
                <span class="px-1.5 py-0.2 rounded text-[10px] font-bold border inline-flex items-center gap-1 ${selPack._origin==='cloud'?'st-tone-mlp':'st-tone-ok'}">${icon(selPack._origin==='cloud'?'cloud':'folder','w-2.5 h-2.5')}<span>${selPack._origin==='cloud'?'Cloud':'Repo'}</span></span>
                ${selPack.updatedAt?`<span class="text-[10px] t-mut tabular">${esc(selPack.updatedAt)}</span>`:''}
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                ${!isGenericPack?`<button type="button" data-action="pwlib-admin-new-item" data-pack="${esc(selPack.id)}" data-kind="power" class="btn py-1 px-2.5 text-[11px] font-bold bg-acc-soft bdr-acc text-acc inline-flex items-center gap-1">${icon('plus','w-3 h-3')}<span>Kraft</span></button>`:''}
                ${!isGenericPack?`<button type="button" data-action="pwlib-admin-new-item" data-pack="${esc(selPack.id)}" data-kind="augment" class="btn py-1 px-2.5 text-[11px] font-bold inline-flex items-center gap-1">${icon('plus','w-3 h-3')}<span>Augment</span></button>`:''}
                ${isGenericPack?`<button type="button" data-action="pwlib-admin-new-item" data-pack="${esc(selPack.id)}" data-kind="generic" class="btn btn-pri py-1 px-2.5 text-[11px] font-black inline-flex items-center gap-1">${icon('plus','w-3 h-3')}<span>Generisches Augment</span></button>`:''}
                ${selPack._origin==='cloud'?((PWLIB.confirmDelPackId===selPack.id)
                  ?`<button type="button" data-action="pwlib-del-cloud" data-id="${esc(selPack.id)}" ${PWLIB.saving?'disabled':''} class="btn bg-rose-600 text-white border-rose-600 py-1 px-2 text-[11px] font-black">Cloud-Paket löschen? (2/2)</button><button type="button" data-action="pwlib-cancel-del-cloud" class="btn py-1 px-2 text-[11px] inline-flex items-center">${icon('close','w-3 h-3')}</button>`
                  :`<button type="button" data-action="pwlib-del-cloud" data-id="${esc(selPack.id)}" ${PWLIB.saving?'disabled':''} data-tip="Cloud-Version dieses Pakets entfernen" aria-label="Cloud-Paket löschen" class="btn btn-err py-1 px-2 text-[11px] inline-flex items-center">${icon('trash','w-3.5 h-3.5')}</button>`):''}
              </div>
            </div>

            ${renderAdminItemEditor()}

            <div class="st-pwlib-search-wrap">
              <span class="st-pwlib-search-ic">${icon('search','w-3.5 h-3.5')}</span>
              <input data-pwlib-inp="search" type="text" value="${esc(PWLIB.search)}" placeholder="Einträge in „${esc(selPack.name)}“ filtern…" class="inp st-pwlib-search-inp text-xs"/>
            </div>
            <div class="space-y-1.5 max-h-[320px] overflow-y-auto pr-0.5">
              ${filteredAdminItems.length?filteredAdminItems.map(({kind,it})=>{
                const tInfo=PW_TIERS[it.tier]||PW_TIERS.marginal;
                const par=it.parentPowerId?(selPack.powers||[]).find(p=>p.id===it.parentPowerId):null;
                const isDelAsk=PWLIB.confirmDelPackId===`item:${selPack.id}:${it.id}`;
                return `<div class="p-2 rounded-lg border bdr-line bg-[var(--surf2)]/50 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="st-pwlib-tag">${icon(kind==='power'?'sparkles':'puzzle','w-2.5 h-2.5')}<span>${kind==='power'?'Kraft':(kind==='generic'?'Generisch':'Augment')}</span></span>
                      <span class="font-extrabold break-words">${esc(it.name||'Unbenannt')}</span>
                      ${it.genericGroup?`<span class="text-[10px] text-acc font-bold">· ${esc(it.genericGroup)}</span>`:''}
                      ${par?`<span class="text-[10px] t-mut">→ ${esc(par.name)}</span>`:''}
                      <span class="text-[10px] t-mut tabular">(${esc(tInfo.l)})</span>
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" data-action="pwlib-admin-edit-item" data-pack="${esc(selPack.id)}" data-kind="${kind}" data-id="${esc(it.id)}" class="btn py-0.5 px-2 text-[11px] font-bold inline-flex items-center gap-1">${icon('edit','w-3 h-3')}<span>Bearbeiten</span></button>
                    ${isDelAsk
                      ?`<button type="button" data-action="pwlib-admin-del-item" data-pack="${esc(selPack.id)}" data-kind="${kind}" data-id="${esc(it.id)}" class="btn bg-rose-600 text-white border-rose-600 py-0.5 px-2 text-[11px] font-black">Löschen?</button><button type="button" data-action="pwlib-cancel-del-cloud" class="btn py-0.5 px-1.5 text-[11px] inline-flex items-center">${icon('close','w-3 h-3')}</button>`
                      :`<button type="button" data-action="pwlib-admin-del-item" data-pack="${esc(selPack.id)}" data-kind="${kind}" data-id="${esc(it.id)}" aria-label="Löschen" class="btn btn-err py-0.5 px-2 text-[11px] inline-flex items-center">${icon('trash','w-3 h-3')}</button>`}
                  </div>
                </div>`;
              }).join(''):`<div class="text-xs t-mut text-center py-4">Keine Einträge in diesem Paket.</div>`}
            </div>
          </div>`:''}
        </div>

        <div class="subcard p-3 space-y-2.5">
          <button type="button" data-action="pwlib-admin-toggle-publish" class="w-full flex items-center justify-between text-left cursor-pointer">
            <span class="text-xs font-extrabold inline-flex items-center gap-1.5">${icon('upload','w-3.5 h-3.5 text-acc')}<span>Aus aktuellem Charakterbogen als Paket veröffentlichen</span></span>
            <span class="t-mut">${icon(PWLIB.adminPublishOpen?'chevronDown':'chevronRight','w-4 h-4')}</span>
          </button>
          ${PWLIB.adminPublishOpen?`<div class="space-y-2.5 pt-2 border-t bdr-line text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div class="sm:col-span-6 min-w-0">
                <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Quelle</label>
                <select data-pwlib-sel="adminSrc" class="inp w-full text-xs font-semibold">
                  <option value="all" ${PWLIB.adminSrc==='all'?'selected':''}>Alle Kräfte &amp; Sektionen (${S.powers.length} Kräfte)</option>
                  ${flatSecs.map(s=>`<option value="sec:${esc(s.id)}" ${PWLIB.adminSrc==='sec:'+s.id?'selected':''}>${'— '.repeat(Math.min(3,s.depth))}${esc(s.name)}</option>`).join('')}
                </select>
              </div>
              <div class="sm:col-span-6 min-w-0">
                <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Paketname</label>
                <input data-pwlib-inp="adminName" type="text" value="${esc(PWLIB.adminName)}" placeholder="z.B. Kampfmanöver" class="inp w-full text-xs font-bold"/>
              </div>
              <div class="sm:col-span-5 min-w-0">
                <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Kategorie</label>
                <input data-pwlib-inp="adminCat" type="text" value="${esc(PWLIB.adminCat||'Allgemein')}" class="inp w-full text-xs"/>
              </div>
              <div class="sm:col-span-7 min-w-0">
                <label class="block text-[10px] font-extrabold t-mut uppercase mb-0.5">Kurzbeschreibung</label>
                <input data-pwlib-inp="adminDesc" type="text" value="${esc(PWLIB.adminDesc)}" class="inp w-full text-xs"/>
              </div>
            </div>
            <label class="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input data-pwlib-chk="adminIsBasis" type="checkbox" ${PWLIB.adminIsBasis?'checked':''} class="w-4 h-4 accent-amber-400"/>
              <span>Als Basisaktionen-Paket markieren</span>
            </label>
            <div class="flex flex-wrap gap-2">
              <button type="button" data-action="pwlib-publish-cloud" ${PWLIB.saving?'disabled':''} class="btn btn-pri py-1.5 px-3 text-xs font-bold inline-flex items-center gap-1.5">${icon('cloud','w-3.5 h-3.5')}<span>${PWLIB.saving?'Speichere…':'Veröffentlichen'}</span></button>
              <button type="button" data-action="pwlib-download-repo-json" class="btn btn-ok py-1.5 px-3 text-xs font-bold inline-flex items-center gap-1.5">${icon('download','w-3.5 h-3.5')}<span>Als powers-library.json laden</span></button>
            </div>
          </div>`:''}
        </div>
      </div>`;
    }

    const footHtml=`<div id="pwlibModalFoot" class="w-full st-pwlib-foot">${renderPwLibFooterInnerHtml(curTab)}</div>`;

    m.innerHTML=modalShell('Kräfte-Bibliothek','Basisaktionen, Pakete &amp; generische Augmente durchsuchen, prüfen und importieren.',`${modalTabs}${tabBody}`,footHtml,'max-w-5xl');
    return;
  }
  if(UI.modal==='powerTextExport'){
    const opts=UI.pwTextExport||(UI.pwTextExport={scope:'all',sectionId:'',kind:'power',id:'',includeAugs:true,includeBasis:false,showFormulas:false,showCosts:true});
    const fAct=hasActivePwFilter();
    if(opts.scope==='filtered'&&!fAct) opts.scope='all';
    const flatSecs=getPwSecOptionsFlat();
    if(opts.scope==='section'&&!flatSecs.some(s=>s.id===opts.sectionId)){
      opts.sectionId=flatSecs[0]?.id||'';
    }
    const allItems=[
      ...(S.powers||[]).map(p=>({kind:'power',id:p.id,label:`✨ ${String(p.name||'Unbenannte Kraft').trim()}`})),
      ...(S.augments||[]).map(a=>({kind:'augment',id:a.id,label:`🧩 ${String(a.name||'Unbenanntes Augment').trim()}`}))
    ];
    if(opts.scope==='item'&&!allItems.some(x=>x.kind===opts.kind&&x.id===opts.id)&&allItems.length){
      opts.kind=allItems[0].kind;
      opts.id=allItems[0].id;
    }
    const res=formatPowersAsPlainText(opts);
    const lineCnt=res.text?res.text.split('\n').length:0;
    const scopeBtns=[
      ['all','📋 Alle Kräfte'],
      ...(fAct?[['filtered','🔍 Aktiver Filter']]:[]),
      ...(flatSecs.length?[['section','📁 Sektion']]:[]),
      ...(allItems.length?[['item','✨ Einzelner Eintrag']]:[])
    ].map(([sc,lbl])=>`<button type="button" data-action="pw-txtexp-scope" data-scope="${sc}" class="btn py-1 px-2.5 text-xs ${opts.scope===sc?'btn-pri font-extrabold':''}">${lbl}</button>`).join('');
    const pickerHtml=opts.scope==='section'
      ?`<div class="flex flex-wrap items-center gap-2 text-xs"><span class="font-bold t-mut">Sektion:</span><select data-pw-txtexp-sel="section" class="inp flex-1 min-w-[200px] py-1.5 px-2 text-xs font-bold">${flatSecs.map(s=>`<option value="${esc(s.id)}" ${opts.sectionId===s.id?'selected':''}>${esc(s.label)}</option>`).join('')}</select></div>`
      :(opts.scope==='item'
        ?`<div class="flex flex-wrap items-center gap-2 text-xs"><span class="font-bold t-mut">Eintrag:</span><select data-pw-txtexp-sel="item" class="inp flex-1 min-w-[200px] py-1.5 px-2 text-xs font-bold">${allItems.map(x=>`<option value="${esc(x.kind+':'+x.id)}" ${opts.kind===x.kind&&opts.id===x.id?'selected':''}>${esc(x.label)}</option>`).join('')}</select></div>`
        :'');
    const body=`<div class="space-y-3">
      <div class="flex flex-wrap items-center gap-1.5">${scopeBtns}</div>
      ${pickerHtml}
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs subcard p-2.5">
        <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
          <input type="checkbox" data-action="pw-txtexp-toggle" data-field="includeAugs" ${opts.includeAugs!==false?'checked':''}/> Augmente einschließen
        </label>
        ${opts.scope!=='item'?`<label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
          <input type="checkbox" data-action="pw-txtexp-toggle" data-field="includeBasis" ${opts.includeBasis?'checked':''}/> Basisaktionen einbeziehen${res.basisHiddenCount>0&&!opts.includeBasis?` <span class="t-mut">(${res.basisHiddenCount} ausgeblendet)</span>`:''}
        </label>`:''}
        <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
          <input type="checkbox" data-action="pw-txtexp-toggle" data-field="showCosts" ${opts.showCosts!==false?'checked':''}/> SP/MsP-Kosten anzeigen
        </label>
        <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
          <input type="checkbox" data-action="pw-txtexp-toggle" data-field="showFormulas" ${opts.showFormulas?'checked':''}/> Formeln in Klammern zeigen
        </label>
      </div>
      <div class="space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] t-mut tabular">
          <span><strong>${res.powerCount}</strong> ${res.powerCount===1?'Kraft':'Kräfte'} • <strong>${res.augCount}</strong> ${res.augCount===1?'Augment':'Augmente'}</span>
          <span>${lineCnt} Zeilen • ${res.text.length} Zeichen</span>
        </div>
        <textarea id="pwTextExportArea" readonly rows="14" class="inp w-full font-mono text-xs leading-relaxed p-3 resize-y min-h-[240px] max-h-[55vh] bg-[var(--st-subtle)] select-all">${esc(res.text)}</textarea>
      </div>
    </div>`;
    const footer=`<div class="flex flex-wrap items-center justify-between gap-2 w-full">
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-action="copy-pw-text-export" class="btn btn-pri px-4 font-black">📋 Text kopieren</button>
        <button type="button" data-action="download-pw-text-export" class="btn px-4 font-bold">💾 Als .txt speichern</button>
      </div>
      <button type="button" data-action="close-modal" class="btn px-5">Schließen</button>
    </div>`;
    m.innerHTML=modalShell('Kräfte als Text exportieren','Gut lesbare Textübersicht zum Kopieren oder Weitergeben (z. B. an die Spielleitung).',body,footer,'max-w-3xl');
    return;
  }
  if(UI.modal==='feedback'){
    const fbBackBtn=UI.adminReturnModal==='adminPanel'?`<button type="button" data-action="admin-return-panel" class="btn mr-auto">← Zurück zum Admin-Fenster</button>`:'';
    m.innerHTML=modalShell('Feedback &amp; Wünsche','Direkter Kanal an den Admin, Antworten &amp; persönliches Feedback-Log',renderFeedbackModalHtml(),`${fbBackBtn}<button type="button" data-action="close-modal" class="btn btn-pri px-5">${UI.adminReturnModal==='adminPanel'?'Zurück':'Schließen'}</button>`,'max-w-4xl');
    return;
  }
  if(UI.modal==='notifs'){
    const nTab=UI.notifsTab==='patchnotes'?'patchnotes':'inbox';
    const unreadCnt=(CLOUD.currentUser||CLOUD.isAdmin)?getUserNotifications().unreadCount:0;
    const tabs=`<div class="st-modal-tabs">
      <button type="button" data-action="notifs-tab" data-ntab="inbox" class="st-modal-tab ${nTab==='inbox'?'is-active':''}">${icon('bell','w-3.5 h-3.5')}<span>Benachrichtigungen${unreadCnt>0?` (${unreadCnt})`:''}</span></button>
      <button type="button" data-action="notifs-tab" data-ntab="patchnotes" class="st-modal-tab ${nTab==='patchnotes'?'is-active':''}">${icon('fileText','w-3.5 h-3.5')}<span>Patchnotes</span></button>
    </div>`;
    const body=nTab==='patchnotes'?renderPatchnotesTabHtml():renderNotifsModalHtml();
    const maxW=nTab==='patchnotes'?'max-w-3xl':'max-w-xl';
    m.innerHTML=modalShell('','',body,`<button type="button" data-action="close-modal" class="btn btn-pri px-5">Schließen</button>`,maxW,tabs);
    return;
  }
  if(UI.modal==='privacy'){
    m.innerHTML=modalShell('Datenschutz &amp; Sicherheit','Datenminimierung, Cookies &amp; Sicherheitshinweise',renderInfoPrivacyHtml(),`<button type="button" data-action="close-modal" class="btn btn-pri px-5">Schließen</button>`,'max-w-3xl');
    return;
  }
  if(UI.modal==='customStatusEditor'){
    const isEdit=Boolean(UI.custStDraft?.editingKey);
    m.innerHTML=modalShell(
      isEdit?'✏️ Benutzerdefinierten Statuseffekt bearbeiten [BETA]':'🧪 Neuen Statuseffekt erstellen [BETA]',
      'Frei konfigurierbar als reine Textbeschreibung oder mit systemischen Bausteinen',
      renderCustomStatusEditorModalHtml(),
      `<button type="button" data-action="close-modal" class="btn px-4">Abbrechen</button><button type="button" data-action="save-cust-st" class="btn btn-ok px-5 font-black">✓ Speichern</button>`,
      'max-w-3xl'
    );
    return;
  }
  if(UI.modal==='customStatusTemplates'){
    m.innerHTML=modalShell(
      '📋 Statuseffekt-Vorlagen [BETA]',
      'Fertige Beispiel-Statuseffekte mit korrigierten Regeltexten & systemischen Bausteinen',
      renderCustomStatusTemplatesModalHtml(),
      `<button type="button" data-action="add-all-cust-st-tpls" class="btn btn-pri mr-auto px-4 font-black">+ Alle fehlenden hinzufügen</button><button type="button" data-action="close-modal" class="btn px-5">Schließen</button>`,
      'max-w-3xl'
    );
    return;
  }
  if(UI.modal==='restAssist'){
    const raSt=UI.restAssist||{kind:'pause'};
    const isFull=raSt.kind==='rest';
    const title=isFull?'🌙 Erholsame Rast durchführen':'🔥 Pause durchführen';
    const sub=isFull
      ?`LP/mLP-Regeneration, AP/mAP & Ausgebranntes wiederherstellen`
      :`AP & mAP wiederherstellen`;
    const foot=`<button type="button" data-action="close-modal" class="btn px-3 text-xs">Abbrechen</button>
      <button type="button" data-action="rest-assist-confirm" class="btn btn-pri px-4 text-xs font-black">${isFull?'🌙 Erholsame Rast abschließen':'🔥 Pause abschließen'}</button>`;
    m.innerHTML=modalShell(title,sub,renderRestAssistModalHtml(),foot,'max-w-xl');
    return;
  }
  if(UI.modal==='info'){
    m.innerHTML=renderWikiModalHtml();
    bindWikiModalEvents(m);
  }
}

export function renderInfoPrivacyHtml(){
  const relayOn=CLOUD.liveRelayEnabled!==false;
  return `<div class="space-y-4">
    <div class="subcard p-4 border border-[var(--st-bdr-strong)] space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 text-sm sm:text-base font-extrabold text-[var(--txt)]">
          ${icon('shield','w-4 h-4 text-acc')}
          <span>Datenschutz &amp; Sicherheit</span>
        </div>
        <span class="st-chip is-ok">${icon('check','w-3 h-3')}<span>0 Tracker · keine E-Mails</span></span>
      </div>
      <p class="text-xs sm:text-sm t-mut leading-relaxed">Scherbensturm ist nach dem Prinzip der <strong class="text-[var(--txt)]">Datenminimierung</strong> aufgebaut. Alle Schriften, Styles, Skripte und der 2FA-QR-Code-Generator laufen vollständig lokal von diesem Server – beim Aufrufen der Seite werden <strong class="text-[var(--txt)]">keine Drittanbieter-Anfragen</strong> ausgelöst.</p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <section class="subcard p-3.5 space-y-2 border bdr-line">
        <h3 class="text-xs sm:text-sm font-bold text-[var(--txt)] flex items-center gap-1.5">${icon('lock','w-4 h-4 text-acc')}<span>Welche Daten werden gespeichert?</span></h3>
        <ul class="space-y-1.5 text-xs t-mut leading-relaxed list-disc pl-4">
          <li><strong class="text-[var(--txt)]">Account:</strong> Gewählter Benutzername sowie ein serverseitig gesalzenes <code class="font-mono">scrypt</code>-Passwort-Hash. <strong class="text-[var(--txt)]">Keine E-Mail-Adressen</strong>, keine Telefonnummern, keine Klarnamen-Pflicht.</li>
          <li><strong class="text-[var(--txt)]">Zwei-Faktor-Schutz (optional):</strong> TOTP-Secrets werden serverseitig mit <code class="font-mono">AES-256-GCM</code> verschlüsselt gespeichert; 8 Einmal-Backup-Codes liegen nur als Hash vor.</li>
          <li><strong class="text-[var(--txt)]">Spieldaten:</strong> Charakterbögen, Kampagnen, Karten, Chat-Nachrichten, Notizen und Feedback in privaten Netlify-Speichern – ausschließlich für angemeldete Gruppenmitglieder nach Rollenrechten zugänglich.</li>
          <li><strong class="text-[var(--txt)]">Schutz vor Brute-Force:</strong> IP-Adressen werden niemals im Klartext gespeichert, sondern ausschließlich kurzzeitig als gesalzener HMAC-Hash für Login-Ratenlimits verwendet.</li>
        </ul>
      </section>

      <section class="subcard p-3.5 space-y-2 border bdr-line">
        <h3 class="text-xs sm:text-sm font-bold text-[var(--txt)] flex items-center gap-1.5">${icon('key','w-4 h-4 text-acc')}<span>Cookies &amp; lokaler Speicher</span></h3>
        <ul class="space-y-1.5 text-xs t-mut leading-relaxed list-disc pl-4">
          <li><strong class="text-[var(--txt)]">Technisch notwendiges Session-Cookie:</strong> <code class="font-mono">__Host-st_session</code> (<code class="font-mono">HttpOnly</code>, <code class="font-mono">Secure</code>, <code class="font-mono">SameSite=Lax</code>) dient ausschließlich der sicheren Anmeldung und Zugriffskontrolle. Mit aktiviertem „Angemeldet bleiben“ gilt es 30 Tage und verlängert sich bei aktiver Nutzung automatisch (deaktiviert: nur für die aktuelle Browser-Sitzung, max. 24 Std. serverseitig).</li>
          <li><strong class="text-[var(--txt)]">Optionales 2FA-Geräte-Cookie:</strong> <code class="font-mono">__Host-st_mfa_trust</code> (<code class="font-mono">HttpOnly</code>, <code class="font-mono">Secure</code>, <code class="font-mono">SameSite=Lax</code>, 30 Tage) wird nur gesetzt, wenn du beim 2FA-Login „Diesem Gerät 30 Tage vertrauen“ aktiviert lässt. Durch „Überall abmelden“, Passwort- oder 2FA-Änderung wird es sofort widerrufen.</li>
          <li><strong class="text-[var(--txt)]">Kein Tracking:</strong> Es werden keine Analyse-, Werbe- oder Marketing-Cookies gesetzt und keine Nutzerprofile über Websites hinweg erstellt.</li>
          <li><strong class="text-[var(--txt)]">Lokaler Browser-Speicher (<code class="font-mono">localStorage</code>):</strong> Speichert Design-Einstellungen (Dark/Light Mode, Farbpaletten), Fenster-Positionen sowie einen Offline-Zwischenspeicher direkt auf deinem Gerät.</li>
          <li><strong class="text-[var(--txt)]">Zero-Trust &amp; SVG-Schutz:</strong> Alle Server-Endpunkte prüfen die signierte Sitzung serverseitig; hochgeladene Bilder/SVGs werden auf unzulässige Skripte bereinigt.</li>
        </ul>
      </section>
    </div>

    <section class="subcard p-3.5 space-y-2.5 border bdr-line">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-xs sm:text-sm font-bold text-[var(--txt)] flex items-center gap-1.5">${icon('globe','w-4 h-4 text-acc')}<span>Optionale externe Dienste (transparent &amp; steuerbar)</span></h3>
        <span class="st-chip is-info">Alle abschaltbar / 2-Klick-geschützt</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
        <div class="p-3 rounded-lg bg-[var(--st-subtle)] border bdr-line space-y-1">
          <div class="font-bold text-[var(--txt)] flex items-center justify-between gap-1">
            <span class="inline-flex items-center gap-1.5">${icon('liveDice','w-3.5 h-3.5 text-acc')}<span>Live-Relay (ntfy.sh)</span></span>
            <span class="st-chip ${relayOn?'is-ok':'is-warn'} !text-[10px]">${relayOn?'Aktiv':'Aus'}</span>
          </div>
          <p class="t-mut leading-relaxed">Optional für sofortige Live-Würfel- &amp; Karten-Signale über ein zufälliges, nicht erratbares 256-Bit-Gruppen-Topic (nur für angemeldete Nutzer). Im Admin-Panel jederzeit rotierbar oder vollständig deaktivierbar (dann 100 % Netlify-Polling).</p>
        </div>
        <div class="p-3 rounded-lg bg-[var(--st-subtle)] border bdr-line space-y-1">
          <div class="font-bold text-[var(--txt)] flex items-center justify-between gap-1">
            <span class="inline-flex items-center gap-1.5">${icon('tv','w-3.5 h-3.5 text-acc')}<span>YouTube Watch-Party</span></span>
            <span class="st-chip is-ok !text-[10px]">2-Klick-Schutz</span>
          </div>
          <p class="t-mut leading-relaxed">Vorschaubilder (<code class="font-mono">i.ytimg.com</code>) und eingebetteter Player (<code class="font-mono">youtube-nocookie.com</code>) werden erst nach deiner ausdrücklichen Freigabe für die aktuelle Sitzung geladen.</p>
        </div>
        <div class="p-3 rounded-lg bg-[var(--st-subtle)] border bdr-line space-y-1">
          <div class="font-bold text-[var(--txt)] flex items-center justify-between gap-1">
            <span class="inline-flex items-center gap-1.5">${icon('map','w-3.5 h-3.5 text-acc')}<span>WebRTC / STUN</span></span>
            <span class="st-chip is-info !text-[10px]">In Karte wählbar</span>
          </div>
          <p class="t-mut leading-relaxed">Optionale Peer-to-Peer-Direktverbindung für flüssiges Token-Ziehen &amp; Zeichnen. Tauscht technisch bedingt IP-Adressen über <code class="font-mono">stun.l.google.com</code> aus – in den Karten-Optionen jederzeit deaktivierbar.</p>
        </div>
      </div>
    </section>

    <section class="subcard p-3.5 border border-[var(--st-warn-b)] bg-[var(--st-warn-s)] space-y-1.5">
      <div class="text-xs sm:text-sm font-bold text-[var(--txt)] flex items-center gap-1.5">
        ${icon('info','w-4 h-4 text-[var(--st-warn)]')}
        <span>Hinweis zu Betrieb, Impressum &amp; DSGVO</span>
      </div>
      <p class="text-xs t-mut leading-relaxed">Diese Instanz ist durch Login-Pflicht, Gruppen-Einladungscode und <code class="font-mono">noindex/nofollow</code> als <strong class="text-[var(--txt)]">private, geschlossene Spielgruppe</strong> ausgelegt (persönliche/familiäre Nutzung). Sollte die Anwendung künftig öffentlich ohne geschlossene Gruppenbindung betrieben werden, sind ein Impressum (§ 5 DDG) sowie eine vollständige Datenschutzerklärung mit Kontaktdaten des Verantwortlichen (Art. 13 DSGVO) zu hinterlegen.</p>
    </section>
  </div>`;
}

export function renderRestAssistModalHtml(){
  const raSt=UI.restAssist||{kind:'pause'};
  const isFull=raSt.kind==='rest';
  const M=calcActiveMods();
  const baseLpReg=getLpRegen(M), baseMlpReg=getMlpRegen(M);
  const blockLp=Array.isArray(M.blockRestLp)&&M.blockRestLp.length>0;
  const blockMlp=Array.isArray(M.blockRestMlp)&&M.blockRestMlp.length>0;
  const gepflegtOn=Boolean(S.statusEffects?.gepflegt?.active), gepflegtSt=gepflegtOn?Math.max(1,toInt(S.statusEffects?.gepflegt?.stacks,1)):0;
  const getroestetOn=Boolean(S.statusEffects?.getroestet?.active), getroestetSt=getroestetOn?Math.max(1,toInt(S.statusEffects?.getroestet?.stacks,1)):0;
  const lpReg=blockLp?0:(baseLpReg*(gepflegtOn?2:1));
  const mlpReg=blockMlp?0:(baseMlpReg*(getroestetOn?2:1));
  const lpCap=getEffectivePoolCap('lp',M), mlpCap=getEffectivePoolCap('mlp',M), apCap=getEffectivePoolCap('ap',M), mapCap=getEffectivePoolCap('map',M);
  const exhOn=Boolean(S.statusEffects?.erschoepfung?.active), exhSt=exhOn?Math.max(1,toInt(S.statusEffects?.erschoepfung?.stacks,1)):0;
  const fatOn=Boolean(S.statusEffects?.ermuedung?.active), fatSt=fatOn?Math.max(1,toInt(S.statusEffects?.ermuedung?.stacks,1)):0;
  const lpCapAfterRest=lpCap.effMax+(M.exhaustionLp||0);
  const mlpCapAfterRest=mlpCap.effMax+(M.fatigueMlp||0);
  const unruheOn=Boolean(S.statusEffects?.unruhe?.active), unruheSt=unruheOn?Math.max(1,toInt(S.statusEffects?.unruhe?.stacks,1)):0;
  const burnedList=Object.entries(S.burned||{}).filter(([,n])=>toInt(n,0)>0);
  const fxPreview=previewRestExpiringEffects(isFull?'rest':'pause',S);

  const healSummaryHtml=isFull
    ?`<div class="flex flex-wrap gap-1.5 text-[11px] font-extrabold tabular">
        ${blockLp
          ?`<span class="px-2 py-0.5 rounded-md border border-rose-400/45 bg-rose-500/12 st-txt-danger">Keine LP-Reg. (${esc(M.blockRestLp.join(', '))})</span>`
          :`<span class="px-2 py-0.5 rounded-md border border-rose-400/45 bg-rose-500/12 st-txt-danger">+${lpReg} LP (max. ${lpCapAfterRest})${gepflegtOn?' · 2× Gepflegt':''}</span>`}
        ${unruheOn
          ?`<span class="px-2 py-0.5 rounded-md border border-purple-400/55 bg-purple-500/18 st-txt-mlp">🌙 Unruhe ${unruheSt}×: −2 mLP, −1 Stapel (keine mLP-Reg.)</span>`
          :(blockMlp
            ?`<span class="px-2 py-0.5 rounded-md border border-indigo-400/45 bg-indigo-500/12 st-txt-mlp">Keine mLP-Reg. (${esc(M.blockRestMlp.join(', '))})</span>`
            :`<span class="px-2 py-0.5 rounded-md border border-indigo-400/45 bg-indigo-500/12 st-txt-mlp">+${mlpReg} mLP (max. ${mlpCapAfterRest})${getroestetOn?' · 2× Getröstet':''}</span>`)}
        ${exhOn?`<span class="px-2 py-0.5 rounded-md border st-tone-ok">💤 Erschöpfung (${exhSt}×) freigegeben → Max-LP ${lpCapAfterRest}</span>`:''}
        ${fatOn?`<span class="px-2 py-0.5 rounded-md border st-tone-ok">💤 Ermüdung (${fatSt}×) freigegeben → Max-mLP ${mlpCapAfterRest}</span>`:''}
        ${gepflegtOn?`<span class="px-2 py-0.5 rounded-md border border-emerald-400/50 bg-emerald-500/12 st-txt-ok">Gepflegt (${gepflegtSt}×): ${blockLp?'bleibt erhalten (LP-Reg. blockiert)':'2× LP-Reg. & Wundheilung, −1 Stapel'}</span>`:''}
        ${getroestetOn?`<span class="px-2 py-0.5 rounded-md border border-sky-400/50 bg-sky-500/12 st-txt-info">Getröstet (${getroestetSt}×): ${(unruheOn||blockMlp)?'bleibt erhalten (mLP-Reg. blockiert)':'2× mLP-Reg. & Traumaheilung, −1 Stapel'}</span>`:''}
        <span class="px-2 py-0.5 rounded-md border border-amber-400/45 bg-amber-500/12 st-txt-warn">AP → ${apCap.effMax}</span>
        <span class="px-2 py-0.5 rounded-md border border-sky-400/45 bg-sky-500/12 st-txt-info">mAP → ${mapCap.effMax}</span>
        ${burnedList.length?`<span class="px-2 py-0.5 rounded-md border border-emerald-400/50 bg-emerald-500/12 st-txt-ok">🔥 Ausgebranntes entfernt (${burnedList.map(([r,n])=>`${n} ${getResLabel(r)}`).join(', ')})</span>`:''}
      </div>`
    :`<div class="flex flex-wrap gap-1.5 text-[11px] font-extrabold tabular">
        <span class="px-2 py-0.5 rounded-md border border-amber-400/45 bg-amber-500/12 st-txt-warn">AP → ${apCap.effMax}</span>
        <span class="px-2 py-0.5 rounded-md border border-sky-400/45 bg-sky-500/12 st-txt-info">mAP → ${mapCap.effMax}</span>
        ${burnedList.length?`<span class="px-2 py-0.5 rounded-md border bdr-line bg-[var(--st-subtle)] t-mut">🔥 Ausgebrannt bleibt bis zur Erholsamen Rast</span>`:''}
        ${(exhOn||fatOn)?`<span class="px-2 py-0.5 rounded-md border bdr-line bg-[var(--st-subtle)] t-mut">💤 Erschöpfung/Ermüdung bleiben bis zur Erholsamen Rast</span>`:''}
      </div>`;

  const timingHtml=(fxPreview.before.length||fxPreview.after.length)?`<div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
    ${fxPreview.before.length?`<div class="p-2 rounded-lg border border-sky-400/45 bg-sky-500/10 space-y-1">
      <div class="font-black st-txt-info">⏱ Endet VOR der ${isFull?'Rast':'Pause'} (wirkt nicht auf Erholung)</div>
      <div class="flex flex-wrap gap-1">${fxPreview.before.map(n=>`<span class="px-1.5 py-0.5 rounded bg-[var(--st-subtle)] border border-sky-400/35 st-txt-info font-bold">${esc(n)}</span>`).join('')}</div>
    </div>`:''}
    ${fxPreview.after.length?`<div class="p-2 rounded-lg border border-indigo-400/45 bg-indigo-500/10 space-y-1">
      <div class="font-black st-txt-mlp">⏱ Endet NACH der ${isFull?'Rast':'Pause'}</div>
      <div class="flex flex-wrap gap-1">${fxPreview.after.map(n=>`<span class="px-1.5 py-0.5 rounded bg-[var(--st-subtle)] border border-indigo-400/35 st-txt-mlp font-bold">${esc(n)}</span>`).join('')}</div>
    </div>`:''}
  </div>`:'';

  return `<div class="space-y-3">
    <div class="subcard p-2.5 space-y-2 border ${isFull?'border-indigo-400/45 bg-indigo-500/8':'border-amber-400/45 bg-amber-500/8'}">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-black ${isFull?'st-txt-mlp':'st-txt-warn'}">${isFull?'🌙 Erholsame Rast – Übersicht':'🔥 Pause – Übersicht'}</span>
        <div class="inline-flex rounded-lg p-0.5 bg-[var(--st-subtle)] border bdr-line text-[11px]">
          <button type="button" data-action="open-rest-assist" data-kind="pause" class="px-2 py-0.5 rounded font-extrabold cursor-pointer ${!isFull?'btn-pri':'t-mut'}">🔥 Pause</button>
          <button type="button" data-action="open-rest-assist" data-kind="rest" class="px-2 py-0.5 rounded font-extrabold cursor-pointer ${isFull?'btn-pri':'t-mut'}">🌙 Rast</button>
        </div>
      </div>
      ${healSummaryHtml}
      ${timingHtml}
    </div>
  </div>`;
}

export function describeCustomStatusDraftHuman(dr, M, sheet = S){
  if(!dr) return '';
  const mods = Array.isArray(dr.modules) ? dr.modules : [];
  if(!mods.length && !dr.defaultDurType) return 'Reiner beschreibender Statuseffekt (ohne automatische Regeln).';
  const evMap = {
    turnStart: 'Zum Beginn des eigenen Zuges',
    turnEnd: 'Am Ende des eigenen Zuges',
    phaseStart: 'Zum Beginn der Runde',
    phaseEnd: 'Am Ende der Runde',
    pause: 'Am Ende einer Pause',
    pauseStart: 'Zum Anfang einer Pause',
    pauseEnd: 'Am Ende einer Pause',
    rest: 'Am Ende einer Erholsamen Rast',
    restStart: 'Zum Anfang einer Erholsamen Rast',
    restEnd: 'Am Ende einer Erholsamen Rast',
    expire: 'Beim Auslaufen'
  };
  const sentences = [];
  if(dr.defaultDurType && dr.defaultDurType !== 'manual'){
    const normDur = dr.defaultDurType === 'until_pause' ? 'pauseStart' : dr.defaultDurType === 'until_rest' ? 'restStart' : dr.defaultDurType;
    const dMeta = STATUS_DUR_TYPES.find(d => d.k === normDur);
    const nTxt = dMeta?.hasN ? ` (${Math.max(1, toInt(dr.defaultDurN, 1))})` : '';
    sentences.push(`Standard-Laufzeit: ${dMeta?.l || dr.defaultDurType}${nTxt}.`);
  }
  mods.forEach(m => {
    if(!m) return;
    if(m.type === 'stat'){
      const pTxt = m.perStack ? ' pro Stapel' : '';
      const sTxt = m.signChoice ? '±' + String(m.val || '0').replace(/^[+-]/, '') + ' (Vorzeichen beim Aktivieren wählbar)' : String(m.val || '0');
      sentences.push(`Ändert ${m.target || 'Wert'} um ${sTxt}${pTxt}.`);
    }else if(m.type === 'roll_mod'){
      const kMap = {
        adv: 'Test-Vorteil(e)',
        dis: 'Test-Nachteil(e)',
        scale_adv: 'Skalierungs-Vorteil(e)',
        scale_dis: 'Skalierungs-Nachteil(e)',
        both_adv: 'Test- & Skalierungs-Vorteil(e)',
        both_dis: 'Test- & Skalierungs-Nachteil(e)',
        ignore_dis: 'Test-Nachteile ignorieren',
        th: 'Testschwelle',
        rollmod: 'W100-Wurf-Mod'
      };
      const isPureScale = m.kind === 'scale_adv' || m.kind === 'scale_dis';
      const aks = Array.isArray(m.attrKeys) && m.attrKeys.length ? m.attrKeys : (m.attrKey ? [m.attrKey] : []);
      const scTxt = isPureScale
        ? (m.scope === 'attr' ? `auf ${aks.join('- & ') || '?'}-Skalierungen` : 'auf alle Attribut-Skalierungen')
        : (m.scope === 'hit' ? 'auf Trefferwürfe' : m.scope === 'defense' ? 'auf Abwehrproben' : m.scope === 'attr' ? `auf alle ${aks.join('- & ') || '?'}-Tests${m.kind === 'both_adv' || m.kind === 'both_dis' ? ' & -Skalierungen' : ''}` : m.scope === 'skill' ? `auf ${m.skillName || 'Fertigkeit'}` : `auf alle Tests${m.kind === 'both_adv' || m.kind === 'both_dis' ? ' & Skalierungen' : ''}`);
      const pTxt = m.perStack ? ' pro Stapel' : '';
      const sitTxt = (!isPureScale && m.situational) ? ` (situativ: „${m.sitLabel || 'Bedingung'}“)` : '';
      sentences.push(`Gibt ${m.kind === 'th' || m.kind === 'rollmod' ? fmtSign(toInt(m.val, 0)) : Math.abs(toInt(m.val, 1))} ${kMap[m.kind] || m.kind}${pTxt} ${scTxt}${sitTxt}.`);
    }else if(m.type === 'roll_twice'){
      const scTxt = m.scope === 'hit' ? 'Trefferwürfe' : m.scope === 'defense' ? 'Abwehr' : 'alle Tests';
      sentences.push(`Würfelt für ${scTxt} zweimal W100 – der ${m.pick === 'highest' ? 'höhere' : 'niedrigere'} Wurf zählt.`);
    }else if(m.type === 'damage_mod'){
      const dirTxt = m.dir === 'incoming' ? 'erlittenen' : 'verursachten';
      const pTxt = m.pool === 'all' ? 'Schaden' : `${m.pool.toUpperCase()}-Schaden`;
      const tTxt = m.dmgTypes ? ` (${m.dmgTypes})` : '';
      const sTxt = m.perStack !== false ? ' pro Stapel' : '';
      sentences.push(`Verändert ${dirTxt} ${pTxt}${tTxt} um ${fmtSign(toInt(m.val, 0))}${sTxt}.`);
    }else if(m.type === 'trigger'){
      const ev = evMap[m.event] || m.event;
      if(m.action === 'heal'){
        if(m.res === 'lp_mlp_regen'){
          const lpR = getLpRegen(M, sheet), mlpR = getMlpRegen(M, sheet);
          sentences.push(`${ev}: heilt LP (+${lpR}) und mLP (+${mlpR}) in Höhe der jeweiligen Regeneration${m.overMax ? ' (auch über Maximum)' : ''}.`);
        }else{
          const evRes = evalCustomStatusTriggerVal(m, 1, M, sheet);
          sentences.push(`${ev}: heilt ${getResLabel(m.res || 'lp', sheet)} um „${m.expr || '0'}“ (bei 1 Stapel = +${Math.max(0, evRes.val)})${m.overMax ? ' über Max' : ''}.`);
        }
      }else if(m.action === 'damage'){
        const evRes = evalCustomStatusTriggerVal(m, 1, M, sheet);
        const dt = m.dmgType ? ` ${m.dmgType}-` : ' ';
        sentences.push(`${ev}: erleidet „${m.expr || 'X'}“${dt}Schaden auf ${getResLabel(m.res || 'lp', sheet)} (bei 1 Stapel = −${Math.max(0, evRes.val)})${m.useProtection !== false ? ' inkl. Schutz-Mods' : ' direkt'}.`);
      }else if(m.action === 'mod_stacks'){
        sentences.push(`${ev}: ändert Stapel um ${m.expr || m.delta} (bei 0 wird der Status entfernt).`);
      }else if(m.action === 'remove'){
        sentences.push(`${ev}: entfernt den Statuseffekt vollständig.`);
      }else if(m.action === 'mod_res'){
        sentences.push(`${ev}: ändert ${getResLabel(m.res || 'lp', sheet)} um „${m.expr || m.delta}“.`);
      }else if(m.action === 'reminder'){
        sentences.push(`${ev}: zeigt Hinweis „${m.note || 'Erinnerung'}“.`);
      }
    }else if(m.type === 'shake_off'){
      sentences.push(`Abschüttel-Test (${m.attrKey || 'WK'} gegen Schwierigkeit ${toInt(m.diff, 50)}, +${toInt(m.advPerFail, 1)}V je Fehlversuch → ${m.removeMode === 'one' ? '−1 Stapel' : 'entfernt Status'}).`);
    }else if(m.type === 'rest_rule'){
      const blk = [m.blockLpRegen ? 'LP' : '', m.blockMlpRegen ? 'mLP' : ''].filter(Boolean).join(' & ');
      if(blk) sentences.push(`Blockiert bei einer erholsamen Rast die ${blk}-Regeneration.`);
    }else if(m.type === 'alias'){
      if(Array.isArray(m.keys) && m.keys.length){
        const nms = m.keys.map(k => getAllStatusDefs(sheet).find(x => x.k === k)?.name || k);
        sentences.push(`Zählt zusätzlich als: ${nms.join(', ')}.`);
      }
    }
  });
  return sentences.join(' ');
}

export function renderCustomStatusEditorModalHtml(){
  const dr=UI.custStDraft;
  if(!dr) return '<div class="text-xs t-mut">Kein Entwurf geladen.</div>';
  const M=calcActiveMods();
  const maxStPreview=dr.maxStacksExpr?evalCustomStatusMaxStacks(dr,M,S):null;
  const quickIcons=['❤️','💚','💗','💪','✨','🌌','⚔️','🌀','👁️‍🗨️','🧠','🛡️','⚖️','👑','🔥','❄️','⚡','☠️','🩸','💫','🎯','🧪','🌿','🌙','☀️','💨','🪨','⛓️','🔒','💢','👁️','🦴','👻'];
  const quickCols=['#34d399','#10b981','#38bdf8','#06b6d4','#818cf8','#a855f7','#f59e0b','#fb7185','#f43f5e'];
  const statTargets=[
    'LP (akt. & max.)','LP-Max (nur Max)','mLP (akt. & max.)','mLP-Max (nur Max)','AP-Max','mAP-Max','Ini','BSt','LP-Regen','mLP-Regen','Basis-Bewegung','gRP','mRP','Testschwelle',
    'Verwundungsschwellen','Verwundung (leicht)','Verwundung (mittel)','Verwundung (schwer)',
    'Traumaschwellen','Trauma (leicht)','Trauma (mittel)','Trauma (schwer)',
    'Kritische Ziffer (Trefferwürfe)','Kritische Ziffer (Alle Tests)',
    'Alle Attribute',...ATTRS.map(a=>a.k),
    cresName(S),...(S.extraSecList||[]).map(x=>String(x.name||'').trim()).filter(Boolean)
  ];
  const allOtherStatuses=getAllStatusDefs(S).filter(d=>d&&d.k!==dr.k);
  const resOpts=[
    {k:'lp',l:'❤️ LP'},{k:'mlp',l:'🧠 mLP'},{k:'ap',l:'⚡ AP'},{k:'map',l:'🔷 mAP'},{k:'cres',l:cresName(S)},
    ...(S.extraSecList||[]).map(x=>({k:'ex_'+x.id,l:String(x.name||'Ressource').trim()}))
  ];
  const healResOpts=[
    {k:'lp_mlp_regen',l:'💚 LP & mLP (jeweils eigene Regeneration)'},
    ...resOpts
  ];
  const dmgTypeSuggestions=[...new Set([...getSheetDmgTypeList(S),...getSheetMlpDmgTypeList(S),'Kälte','Gift','Blutung','Schall','Säure'])];
  const mods=Array.isArray(dr.modules)?dr.modules:[];
  const lpRegNow=getLpRegen(M,S), mlpRegNow=getMlpRegen(M,S);
  const defDurChoices=STATUS_DUR_TYPES.filter(d=>d.k!=='default');
  const defDurMeta=defDurChoices.find(d=>d.k===dr.defaultDurType)||null;
  const renderModCard=(mod,mIdx)=>{
    const typeMeta={
      stat:{ic:'📊',lbl:'Werte-Modifikator',cls:'border-emerald-400/45 bg-emerald-500/8'},
      roll_mod:{ic:'🎲',lbl:'Proben-Modifikator / Situativ',cls:'border-sky-400/45 bg-sky-500/8'},
      roll_twice:{ic:'⚖️',lbl:'2× W100 (Vorsicht / Arroganz)',cls:'border-indigo-400/45 bg-indigo-500/8'},
      damage_mod:{ic:'💥',lbl:'Schaden / Schutz (Ausgehend & Eingehend)',cls:'border-rose-400/45 bg-rose-500/8'},
      trigger:{ic:'⏱',lbl:'Zeit- & Ereignis-Trigger (Heilung, Schaden, Stapel)',cls:'border-amber-400/45 bg-amber-500/8'},
      shake_off:{ic:'🔓',lbl:'Abschüttel-Test (mit Fehlversuch-Bonus)',cls:'border-purple-400/45 bg-purple-500/8'},
      rest_rule:{ic:'🌙',lbl:'Rast- & Regenerationsregel',cls:'border-indigo-400/45 bg-indigo-500/8'},
      alias:{ic:'🔗',lbl:'Zählt-als / Status-Verbund',cls:'border-cyan-400/45 bg-cyan-500/8'}
    }[mod.type]||{ic:'🧩',lbl:mod.type,cls:'bdr-line bg-[var(--st-subtle)]'};
    let body='';
    if(mod.type==='stat'){
      const curTarget=mod.target==='LP-Max'?'LP (akt. & max.)':(mod.target==='mLP-Max'?'mLP (akt. & max.)':mod.target);
      const targetList=statTargets.includes(curTarget)?statTargets:[curTarget,...statTargets];
      body=`<div class="space-y-2 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <label class="sm:col-span-5 space-y-1"><span class="text-[10px] font-bold t-mut">Ziel-Wert</span>
            <select data-cst-mod-sel="${mIdx}:target" class="inp w-full py-1.5 px-2 text-xs font-bold">
              ${targetList.map(t=>`<option value="${esc(t)}" ${curTarget===t?'selected':''}>${esc(t)}</option>`).join('')}
            </select>
          </label>
          <label class="sm:col-span-4 space-y-1"><span class="text-[10px] font-bold t-mut">Wert oder Formel (z. B. +2, -5, floor(KO/10), X)</span>
            <input data-cst-mod-inp="${mIdx}:val" type="text" value="${esc(mod.val??'0')}" class="inp w-full py-1.5 px-2 text-xs font-black tabular"/>
          </label>
          <label class="sm:col-span-3 inline-flex items-center gap-1.5 py-2 cursor-pointer font-bold">
            <input type="checkbox" data-action="cst-mod-toggle" data-midx="${mIdx}" data-field="perStack" ${mod.perStack?'checked':''}/> Pro Stapel (×X)
          </label>
        </div>
        <label class="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold st-txt-warn" data-tip="Wie bei Konzentriert / Abgelenkt: beim Aktivieren kann zwischen +Wert und −Wert gewählt werden.">
          <input type="checkbox" data-action="cst-mod-toggle" data-midx="${mIdx}" data-field="signChoice" ${mod.signChoice?'checked':''}/> ± Vorzeichen beim Aktivieren frei wählbar (z. B. +10, ±0 oder −10 Initiative)
        </label>
      </div>`;
    }else if(mod.type==='roll_mod'){
      const selAttrs=Array.isArray(mod.attrKeys)&&mod.attrKeys.length?mod.attrKeys:(mod.attrKey?[mod.attrKey]:[]);
      body=`<div class="space-y-2 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <label class="sm:col-span-4 space-y-1"><span class="text-[10px] font-bold t-mut">Art</span>
            <select data-cst-mod-sel="${mIdx}:kind" class="inp w-full py-1.5 px-2 text-xs font-bold">
              <option value="adv" ${mod.kind==='adv'?'selected':''}>🟢 Test-Vorteil(e)</option>
              <option value="dis" ${mod.kind==='dis'?'selected':''}>🔴 Test-Nachteil(e)</option>
              <option value="scale_adv" ${mod.kind==='scale_adv'?'selected':''}>📐 Skalierungs-Vorteil(e)</option>
              <option value="scale_dis" ${mod.kind==='scale_dis'?'selected':''}>📐 Skalierungs-Nachteil(e)</option>
              <option value="both_adv" ${mod.kind==='both_adv'?'selected':''}>✨ Test- &amp; Skal.-Vorteil(e)</option>
              <option value="both_dis" ${mod.kind==='both_dis'?'selected':''}>✨ Test- &amp; Skal.-Nachteil(e)</option>
              <option value="ignore_dis" ${mod.kind==='ignore_dis'?'selected':''}>🛡️ Nachteile ignorieren</option>
              <option value="th" ${mod.kind==='th'?'selected':''}>🎯 Testschwelle (±)</option>
              <option value="rollmod" ${mod.kind==='rollmod'?'selected':''}>🎲 W100-Wurf-Mod (±)</option>
            </select>
          </label>
          <label class="sm:col-span-2 space-y-1"><span class="text-[10px] font-bold t-mut">Wert</span>
            <input data-cst-mod-inp="${mIdx}:val" type="number" value="${toInt(mod.val,1)}" class="inp w-full py-1.5 px-2 text-xs font-black text-center tabular"/>
          </label>
          <label class="sm:col-span-3 space-y-1"><span class="text-[10px] font-bold t-mut">Bereich</span>
            <select data-cst-mod-sel="${mIdx}:scope" class="inp w-full py-1.5 px-2 text-xs font-bold">
              <option value="all" ${mod.scope==='all'?'selected':''}>Alle Tests / Attribute</option>
              ${(mod.kind!=='scale_adv'&&mod.kind!=='scale_dis')?`<option value="hit" ${mod.scope==='hit'?'selected':''}>Trefferwürfe</option><option value="defense" ${mod.scope==='defense'?'selected':''}>Abwehr (Ausw./Par./Block)</option>`:''}
              <option value="attr" ${mod.scope==='attr'?'selected':''}>Bestimmte Attribute (Mehrfachwahl)</option>
              ${(mod.kind!=='scale_adv'&&mod.kind!=='scale_dis')?`<option value="skill" ${mod.scope==='skill'?'selected':''}>Bestimmte Fertigkeit</option>`:''}
            </select>
          </label>
          <label class="sm:col-span-3 inline-flex items-center gap-1.5 py-2 cursor-pointer font-bold">
            <input type="checkbox" data-action="cst-mod-toggle" data-midx="${mIdx}" data-field="perStack" ${mod.perStack?'checked':''}/> Pro Stapel (×X)
          </label>
        </div>
        ${mod.scope==='attr'?`<div class="p-2 rounded-lg bg-[var(--st-subtle)] border bdr-line space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <span class="text-[10px] font-bold t-mut">Betroffene Attribute anklicken (Mehrfachauswahl möglich):</span>
            <div class="flex flex-wrap gap-1">
              ${[['ST,KO','ST+KO'],['PR,GW','PR+GW'],['WA,IN','WA+IN'],['AU,WK','AU+WK']].map(([pair,lbl])=>`<button type="button" data-action="cst-mod-attr-preset" data-midx="${mIdx}" data-attrs="${pair}" class="btn py-0 px-1.5 text-[10px] font-bold opacity-85 hover:opacity-100">${lbl}</button>`).join('')}
            </div>
          </div>
          <div class="flex flex-wrap gap-1">
            ${ATTRS.map(a=>{
              const on=selAttrs.includes(a.k);
              return `<button type="button" data-action="cst-mod-attr-toggle" data-midx="${mIdx}" data-attr="${a.k}" class="btn py-1 px-2 text-xs font-black ${on?'btn-pri':'opacity-75 hover:opacity-100'}">${on?'✓ ':''}${a.k} <span class="hidden sm:inline font-normal opacity-80">${esc(a.n)}</span></button>`;
            }).join('')}
          </div>
        </div>`:''}
        ${(mod.scope==='skill'&&mod.kind!=='scale_adv'&&mod.kind!=='scale_dis')?`<label class="block space-y-1"><span class="text-[10px] font-bold t-mut">Fertigkeitsname (z. B. Wahrnehmung, Magie (Kosmos))</span>
          <input data-cst-mod-inp="${mIdx}:skillName" type="text" value="${esc(mod.skillName||'')}" placeholder="Name der Fertigkeit…" class="inp w-full py-1.5 px-2 text-xs font-bold"/>
        </label>`:''}
        ${(mod.kind==='adv'||mod.kind==='dis'||mod.kind==='both_adv'||mod.kind==='both_dis'||mod.kind==='ignore_dis')?`<div class="flex flex-wrap items-center gap-2 pt-1 border-t bdr-line">
          <label class="inline-flex items-center gap-1.5 cursor-pointer font-bold st-txt-warn">
            <input type="checkbox" data-action="cst-mod-toggle" data-midx="${mIdx}" data-field="situational" ${mod.situational?'checked':''}/> Situativ (Checkbox im Würfelassistenten)
          </label>
          ${mod.situational?`<input data-cst-mod-inp="${mIdx}:sitLabel" type="text" value="${esc(mod.sitLabel||'')}" placeholder="z. B. Sichtbasierter Test, Gegen Magie (Kosmos)…" class="inp flex-1 min-w-[200px] py-1 px-2 text-xs font-bold"/>`:''}
        </div>`:''}
      </div>`;
    }else if(mod.type==='roll_twice'){
      body=`<div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <label class="space-y-1"><span class="text-[10px] font-bold t-mut">Welcher Wurf zählt?</span>
          <select data-cst-mod-sel="${mIdx}:pick" class="inp w-full py-1.5 px-2 text-xs font-bold">
            <option value="lowest" ${mod.pick!=='highest'?'selected':''}>⚖️ Niedrigerer Wurf zählt (Vorsicht)</option>
            <option value="highest" ${mod.pick==='highest'?'selected':''}>👑 Höherer Wurf zählt (Arroganz)</option>
          </select>
        </label>
        <label class="space-y-1"><span class="text-[10px] font-bold t-mut">Gilt für</span>
          <select data-cst-mod-sel="${mIdx}:scope" class="inp w-full py-1.5 px-2 text-xs font-bold">
            <option value="all" ${mod.scope==='all'?'selected':''}>Alle Tests</option>
            <option value="hit" ${mod.scope==='hit'?'selected':''}>Nur Trefferwürfe</option>
            <option value="defense" ${mod.scope==='defense'?'selected':''}>Nur Abwehr</option>
          </select>
        </label>
      </div>`;
    }else if(mod.type==='damage_mod'){
      body=`<div class="space-y-2 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <label class="sm:col-span-4 space-y-1"><span class="text-[10px] font-bold t-mut">Richtung</span>
            <select data-cst-mod-sel="${mIdx}:dir" class="inp w-full py-1.5 px-2 text-xs font-bold">
              <option value="outgoing" ${mod.dir!=='incoming'?'selected':''}>⚔️ Verursachter Schaden (z. B. Verstärkung)</option>
              <option value="incoming" ${mod.dir==='incoming'?'selected':''}>🛡️ Erlittener Schaden (z. B. Schutz/Tapferkeit/Nass)</option>
            </select>
          </label>
          <label class="sm:col-span-3 space-y-1"><span class="text-[10px] font-bold t-mut">Schadens-Pool</span>
            <select data-cst-mod-sel="${mIdx}:pool" class="inp w-full py-1.5 px-2 text-xs font-bold">
              <option value="all" ${mod.pool==='all'?'selected':''}>Alle Pools</option>
              <option value="lp" ${mod.pool==='lp'?'selected':''}>❤️ Nur LP</option>
              <option value="mlp" ${mod.pool==='mlp'?'selected':''}>🧠 Nur mLP</option>
              <option value="ap" ${mod.pool==='ap'?'selected':''}>⚡ Nur AP</option>
              <option value="map" ${mod.pool==='map'?'selected':''}>🔷 Nur mAP</option>
            </select>
          </label>
          <label class="sm:col-span-2 space-y-1"><span class="text-[10px] font-bold t-mut">Mod (±)</span>
            <input data-cst-mod-inp="${mIdx}:val" type="number" value="${toInt(mod.val,1)}" data-tip="Positiv = mehr Schaden (z. B. +1 für Verstärkung oder +1 Blitz bei Nass), Negativ = weniger Schaden (z. B. -1 für Schutz/Tapferkeit)" class="inp w-full py-1.5 px-2 text-xs font-black text-center tabular"/>
          </label>
          <label class="sm:col-span-3 inline-flex items-center gap-1.5 py-2 cursor-pointer font-bold">
            <input type="checkbox" data-action="cst-mod-toggle" data-midx="${mIdx}" data-field="perStack" ${mod.perStack!==false?'checked':''}/> Pro Stapel (×X)
          </label>
        </div>
        <label class="block space-y-1"><span class="text-[10px] font-bold t-mut">Optional: Nur für Schadenstypen (kommagetrennt, leer = alle)</span>
          <input data-cst-mod-inp="${mIdx}:dmgTypes" type="text" value="${esc(mod.dmgTypes||'')}" placeholder="z. B. Feuer, Blitz, Kälte oder leer für alle…" class="inp w-full py-1 px-2 text-xs"/>
        </label>
      </div>`;
    }else if(mod.type==='trigger'){
      const evPrev=evalCustomStatusTriggerVal(mod,1,M,S);
      const isBothRegen=mod.action==='heal'&&mod.res==='lp_mlp_regen';
      const showExpr=(mod.action==='heal'&&!isBothRegen)||mod.action==='damage'||mod.action==='mod_stacks'||mod.action==='mod_res';
      const quickExprs=mod.action==='heal'
        ?[['LP-Regen',`LP-Regen (${lpRegNow})`],['mLP-Regen',`mLP-Regen (${mlpRegNow})`],['X','Stapel (X)'],['floor(KO/10)','⌊KO/10⌋'],['floor(WK/10)','⌊WK/10⌋']]
        :mod.action==='damage'
          ?[['X','Stapel (X)'],['2*X','2×Stapel'],['floor(KO/10)','⌊KO/10⌋'],['floor(LP-Max/5)','⌊LP/5⌋']]
          :[['-1','−1'],['+1','+1'],['-X','Alle weg']];
      body=`<div class="space-y-2 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <label class="sm:col-span-6 space-y-1"><span class="text-[10px] font-bold t-mut">Wann auslösen? (automatisch via Initiative oder per 1-Klick-Button)</span>
            <select data-cst-mod-sel="${mIdx}:event" class="inp w-full py-1.5 px-2 text-xs font-bold">
              <option value="turnStart" ${mod.event==='turnStart'?'selected':''}>▶ Zum Beginn des eigenen Zuges</option>
              <option value="turnEnd" ${mod.event==='turnEnd'?'selected':''}>⏹ Am Ende des eigenen Zuges</option>
              <option value="phaseStart" ${mod.event==='phaseStart'?'selected':''}>🔄 Zum Beginn der Runde</option>
              <option value="phaseEnd" ${mod.event==='phaseEnd'?'selected':''}>🏁 Am Ende der Runde</option>
              <option value="pauseStart" ${mod.event==='pauseStart'?'selected':''}>🔥 Zum Anfang einer Pause</option>
              <option value="pauseEnd" ${mod.event==='pauseEnd'||mod.event==='pause'?'selected':''}>🔥 Am Ende einer Pause</option>
              <option value="restStart" ${mod.event==='restStart'?'selected':''}>🌙 Zum Anfang einer Erholsamen Rast</option>
              <option value="restEnd" ${mod.event==='restEnd'||mod.event==='rest'?'selected':''}>🌙 Am Ende einer Erholsamen Rast</option>
              <option value="expire" ${mod.event==='expire'?'selected':''}>⌛ Beim Auslaufen des Effekts</option>
            </select>
          </label>
          <label class="sm:col-span-6 space-y-1"><span class="text-[10px] font-bold t-mut">Was passiert?</span>
            <select data-cst-mod-sel="${mIdx}:action" class="inp w-full py-1.5 px-2 text-xs font-bold">
              <option value="heal" ${mod.action==='heal'?'selected':''}>💚 Heilen / Ressource wiederherstellen</option>
              <option value="damage" ${mod.action==='damage'?'selected':''}>💥 Schaden / Verlust erleiden</option>
              <option value="mod_stacks" ${mod.action==='mod_stacks'?'selected':''}>📊 Stapel ändern (z. B. −1)</option>
              <option value="remove" ${mod.action==='remove'?'selected':''}>🗑️ Status komplett entfernen</option>
              <option value="mod_res" ${mod.action==='mod_res'?'selected':''}>🔄 Ressource direkt ändern (±)</option>
              <option value="reminder" ${mod.action==='reminder'?'selected':''}>🔔 Nur Hinweis / Erinnerung anzeigen</option>
            </select>
          </label>
        </div>
        ${(mod.action==='heal'||mod.action==='damage'||mod.action==='mod_res')?`<div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <label class="${showExpr?'sm:col-span-5':'sm:col-span-12'} space-y-1"><span class="text-[10px] font-bold t-mut">${mod.action==='heal'?'Ziel-Ressource / Regeneration':'Ziel-Pool'}</span>
            <select data-cst-mod-sel="${mIdx}:res" class="inp w-full py-1.5 px-2 text-xs font-bold">
              ${(mod.action==='heal'?healResOpts:resOpts).map(r=>`<option value="${esc(r.k)}" ${mod.res===r.k?'selected':''}>${esc(r.l)}</option>`).join('')}
            </select>
          </label>
          ${showExpr?`<label class="sm:col-span-7 space-y-1"><span class="text-[10px] font-bold t-mut">Menge (Zahl oder Formel: <code class="st-txt-info">X</code>, <code class="st-txt-info">LP-Regen</code>, <code class="st-txt-info">mLP-Regen</code>, <code class="st-txt-info">floor(KO/10)</code>)</span>
            <div class="flex items-center gap-1.5">
              <input data-cst-mod-inp="${mIdx}:expr" type="text" value="${esc(mod.expr??String(mod.delta??''))}" placeholder="z. B. X, LP-Regen, floor(KO/10), 3…" class="inp flex-1 py-1.5 px-2 text-xs font-black tabular"/>
              <span class="px-2 py-1 rounded-lg border text-[11px] font-black tabular shrink-0 ${evPrev.ok?'border-cyan-400/50 bg-cyan-500/15 st-txt-info':'border-rose-400/55 bg-rose-500/15 st-txt-danger'}" data-tip="${esc(evPrev.breakdown)}">${evPrev.ok?`= ${evPrev.val}`:'⚠ ?'}</span>
            </div>
          </label>`:''}
        </div>`:''}
        ${isBothRegen?`<div class="p-2 rounded-lg border border-emerald-400/40 bg-emerald-500/10 text-[11px] font-bold st-txt-ok">💚 Heilt automatisch <strong>+${lpRegNow} LP</strong> (LP-Regen) und <strong>+${mlpRegNow} mLP</strong> (mLP-Regen) — skaliert immer mit der aktuellen Regeneration des Charakters!</div>`:''}
        ${mod.action==='mod_stacks'?`<label class="block space-y-1"><span class="text-[10px] font-bold t-mut">Stapel-Änderung (Zahl oder Formel, z. B. <code class="st-txt-info">-1</code>, <code class="st-txt-info">+1</code>)</span>
          <div class="flex items-center gap-1.5">
            <input data-cst-mod-inp="${mIdx}:expr" type="text" value="${esc(mod.expr??String(mod.delta??-1))}" class="inp w-32 py-1.5 px-2 text-xs font-black text-center tabular"/>
            <span class="text-[11px] t-mut">Bei ≤ 0 wird der Status automatisch entfernt.</span>
          </div>
        </label>`:''}
        ${showExpr?`<div class="flex flex-wrap items-center gap-1">
          <span class="text-[10px] font-bold t-mut mr-0.5">Schnellformel:</span>
          ${quickExprs.map(([ex,lbl])=>`<button type="button" data-action="cst-mod-expr-preset" data-midx="${mIdx}" data-expr="${esc(ex)}" class="btn py-0 px-1.5 text-[10px] font-bold border-cyan-400/40 bg-cyan-500/10 st-txt-info">${esc(lbl)}</button>`).join('')}
        </div>`:''}
        ${mod.action==='heal'?`<label class="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold st-txt-ok">
          <input type="checkbox" data-action="cst-mod-toggle" data-midx="${mIdx}" data-field="overMax" ${mod.overMax?'checked':''}/> Heilung über das normale Maximum hinaus erlauben
        </label>`:''}
        ${mod.action==='damage'?`<div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
          <label class="sm:col-span-6 space-y-1"><span class="text-[10px] font-bold t-mut">Schadenstyp (optional, z. B. Kälte, Feuer, Gift)</span>
            <input data-cst-mod-inp="${mIdx}:dmgType" list="cstDmgTypeList" type="text" value="${esc(mod.dmgType||'')}" placeholder="z. B. Kälte, Feuer, Blutung…" class="inp w-full py-1 px-2 text-xs font-bold"/>
          </label>
          <label class="sm:col-span-6 inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold pt-3" data-tip="Wenn aktiv, werden eingehende Status-Schutz- und Verwundbarkeits-Mods (z. B. Schutz, Tapferkeit, Nass +1 Blitz) berücksichtigt.">
            <input type="checkbox" data-action="cst-mod-toggle" data-midx="${mIdx}" data-field="useProtection" ${mod.useProtection!==false?'checked':''}/> Eingehende Schutz-/Status-Mods verrechnen
          </label>
        </div>`:''}
        <label class="block space-y-1"><span class="text-[10px] font-bold t-mut">Optionaler Hinweis-Text (Toast / Chronik)</span>
          <input data-cst-mod-inp="${mIdx}:note" type="text" value="${esc(mod.note||'')}" placeholder="z. B. Am Zugende −1 Stapel" class="inp w-full py-1 px-2 text-xs"/>
        </label>
      </div>`;
    }else if(mod.type==='shake_off'){
      body=`<div class="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
        <label class="sm:col-span-3 space-y-1"><span class="text-[10px] font-bold t-mut">Attribut</span>
          <select data-cst-mod-sel="${mIdx}:attrKey" class="inp w-full py-1.5 px-2 text-xs font-bold">
            ${ATTRS.map(a=>`<option value="${a.k}" ${mod.attrKey===a.k?'selected':''}>${a.k} – ${esc(a.n)}</option>`).join('')}
          </select>
        </label>
        <label class="sm:col-span-3 space-y-1"><span class="text-[10px] font-bold t-mut">Schwierigkeit</span>
          <input data-cst-mod-inp="${mIdx}:diff" type="number" min="0" max="200" value="${toInt(mod.diff,50)}" class="inp w-full py-1.5 px-2 text-xs font-black text-center tabular"/>
        </label>
        <label class="sm:col-span-3 space-y-1"><span class="text-[10px] font-bold t-mut">+V pro Fehlversuch</span>
          <input data-cst-mod-inp="${mIdx}:advPerFail" type="number" min="0" max="5" value="${toInt(mod.advPerFail,1)}" class="inp w-full py-1.5 px-2 text-xs font-black text-center tabular"/>
        </label>
        <label class="sm:col-span-3 space-y-1"><span class="text-[10px] font-bold t-mut">Bei Erfolg</span>
          <select data-cst-mod-sel="${mIdx}:removeMode" class="inp w-full py-1.5 px-2 text-xs font-bold">
            <option value="all" ${mod.removeMode!=='one'?'selected':''}>Status entfernen</option>
            <option value="one" ${mod.removeMode==='one'?'selected':''}>−1 Stapel</option>
          </select>
        </label>
      </div>`;
    }else if(mod.type==='rest_rule'){
      body=`<div class="flex flex-wrap items-center gap-4 text-xs">
        <label class="inline-flex items-center gap-1.5 cursor-pointer font-bold st-txt-danger">
          <input type="checkbox" data-action="cst-mod-toggle" data-midx="${mIdx}" data-field="blockLpRegen" ${mod.blockLpRegen?'checked':''}/> 🚫 Keine LP-Regeneration bei erholsamer Rast
        </label>
        <label class="inline-flex items-center gap-1.5 cursor-pointer font-bold st-txt-mlp">
          <input type="checkbox" data-action="cst-mod-toggle" data-midx="${mIdx}" data-field="blockMlpRegen" ${mod.blockMlpRegen?'checked':''}/> 🚫 Keine mLP-Regeneration bei erholsamer Rast (wie Unruhe)
        </label>
      </div>`;
    }else if(mod.type==='alias'){
      const selKeys=Array.isArray(mod.keys)?mod.keys:[];
      body=`<div class="space-y-2 text-xs">
        <div class="flex flex-wrap gap-1">
          ${selKeys.length?selKeys.map(ak=>{
            const refD=allOtherStatuses.find(x=>x.k===ak);
            return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 st-txt-info font-bold">${esc(refD?.name||ak)}<button type="button" data-action="cst-alias-rm" data-midx="${mIdx}" data-key="${esc(ak)}" class="hover:text-[var(--st-danger)] font-black">✕</button></span>`;
          }).join(''):'<span class="text-[11px] t-mut italic">Noch kein Ziel-Status gewählt.</span>'}
        </div>
        <select data-cst-alias-add="${mIdx}" class="inp w-full sm:w-64 py-1.5 px-2 text-xs font-bold">
          <option value="">+ Bestehenden Statuseffekt verknüpfen…</option>
          ${allOtherStatuses.filter(d=>!selKeys.includes(d.k)).map(d=>`<option value="${esc(d.k)}">${d.isCustom?esc(d.icon||'✨'):(d.isPos?'🟢':'🔴')} ${esc(d.name)}</option>`).join('')}
        </select>
      </div>`;
    }
    return `<div class="subcard p-2.5 sm:p-3 border space-y-2 ${typeMeta.cls}">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-black">${typeMeta.ic} ${typeMeta.lbl}</span>
        <div class="inline-flex items-center gap-1 shrink-0">
          ${mods.length>1?`<button type="button" data-action="cst-mod-move" data-midx="${mIdx}" data-dir="-1" ${mIdx===0?'disabled':''} data-tip="Baustein nach oben (wird früher ausgeführt)" class="btn w-6 h-6 p-0 text-[10px]">↑</button><button type="button" data-action="cst-mod-move" data-midx="${mIdx}" data-dir="1" ${mIdx===mods.length-1?'disabled':''} data-tip="Baustein nach unten (wird später ausgeführt)" class="btn w-6 h-6 p-0 text-[10px]">↓</button>`:''}
          <button type="button" data-action="cst-mod-rm" data-midx="${mIdx}" class="btn py-0.5 px-2 text-[11px] hover:text-rose-400 font-bold">✕ Entfernen</button>
        </div>
      </div>
      ${body}
    </div>`;
  };
  const humanSummary=describeCustomStatusDraftHuman(dr,M,S);
  return `<div class="space-y-4">
    <datalist id="cstDmgTypeList">${dmgTypeSuggestions.map(dt=>`<option value="${esc(dt)}"></option>`).join('')}</datalist>
    <div class="subcard p-3 space-y-3 border bdr-line">
      <div class="text-[11px] font-black uppercase tracking-wider text-acc">1. Basisdaten &amp; Beschreibung</div>
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <label class="sm:col-span-6 space-y-1">
          <span class="text-[11px] font-bold t-mut">Name des Statuseffekts</span>
          <input data-cst-inp="name" type="text" value="${esc(dr.name||'')}" placeholder="z. B. Frost, Regeneration, Mal des Firmaments…" class="inp w-full py-1.5 px-2.5 text-sm font-black"/>
        </label>
        <div class="sm:col-span-6 space-y-1">
          <span class="text-[11px] font-bold t-mut">Polarität</span>
          <div class="grid grid-cols-3 gap-1">
            <button type="button" data-action="cst-set" data-field="polarity" data-val="pos" class="btn py-1.5 px-2 text-xs font-black inline-flex items-center justify-center gap-1.5 ${dr.polarity==='pos'?'st-tone-ok':'opacity-80'}"><span class="w-2 h-2 rounded-full shrink-0" style="background:var(--st-ok)"></span><span>Positiv</span></button>
            <button type="button" data-action="cst-set" data-field="polarity" data-val="neg" class="btn py-1.5 px-2 text-xs font-black inline-flex items-center justify-center gap-1.5 ${dr.polarity==='neg'?'st-tone-danger':'opacity-80'}"><span class="w-2 h-2 rounded-full shrink-0" style="background:var(--st-danger)"></span><span>Negativ</span></button>
            <button type="button" data-action="cst-set" data-field="polarity" data-val="neutral" class="btn py-1.5 px-2 text-xs font-black inline-flex items-center justify-center gap-1.5 ${dr.polarity==='neutral'?'st-tone-info':'opacity-80'}"><span class="w-2 h-2 rounded-full shrink-0" style="background:var(--st-info)"></span><span>Neutral</span></button>
          </div>
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
        <div class="sm:col-span-8 space-y-1">
          <span class="text-[11px] font-bold t-mut">Icon (Emoji – eigenes eintippbar oder per Klick wählen)</span>
          <div class="flex flex-wrap items-center gap-1">
            <input data-cst-inp="icon" type="text" value="${esc(dr.icon||'✨')}" class="inp w-14 text-center py-1 text-base"/>
            ${quickIcons.map(ic=>`<button type="button" data-action="cst-set" data-field="icon" data-val="${esc(ic)}" class="btn w-7 h-7 p-0 text-sm ${dr.icon===ic?'bdr-acc bg-acc-soft ring-1 ring-sky-400':''}">${ic}</button>`).join('')}
          </div>
        </div>
        <div class="sm:col-span-4 space-y-1">
          <span class="text-[11px] font-bold t-mut">Akzentfarbe</span>
          <div class="flex flex-wrap items-center gap-1.5">
            <input data-cst-inp="color" type="color" value="${esc(dr.color||'#38bdf8')}" class="w-8 h-8 rounded cursor-pointer border bdr-line bg-transparent"/>
            ${quickCols.map(c=>`<button type="button" data-action="cst-set" data-field="color" data-val="${c}" class="w-6 h-6 rounded-full border-2 cursor-pointer ${dr.color===c?'border-white scale-110':'border-black/40'}" style="background:${c}"></button>`).join('')}
          </div>
        </div>
      </div>
      <label class="block space-y-1">
        <span class="text-[11px] font-bold t-mut">Regeltext / Beschreibung <span class="font-normal">(funktioniert auch komplett ohne Bausteine!)</span></span>
        <textarea data-cst-inp="desc" rows="3" placeholder="Beschreibe den Statuseffekt in eigenen Worten…" class="inp w-full py-1.5 px-2.5 text-xs leading-relaxed">${esc(dr.desc||'')}</textarea>
      </label>
    </div>

    <div class="subcard p-3 space-y-2.5 border bdr-line">
      <div class="text-[11px] font-black uppercase tracking-wider text-acc">2. Stapel, Standard-Laufzeit &amp; Kraft-Ressource</div>
      <div class="flex flex-wrap items-center gap-4 text-xs">
        <label class="inline-flex items-center gap-1.5 cursor-pointer font-bold">
          <input type="checkbox" data-action="cst-toggle" data-field="stackable" ${dr.stackable!==false?'checked':''}/> Stapelbar (1×, 2×, X×)
        </label>
        <label class="inline-flex items-center gap-1.5 cursor-pointer font-bold st-txt-info">
          <input type="checkbox" data-action="cst-toggle" data-field="isResource" ${dr.isResource?'checked':''}/> 🌀 Als Kraft-Ressource nutzbar (z. B. Aufgedreht)
        </label>
      </div>
      ${dr.stackable!==false?`<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <label class="space-y-1">
          <span class="text-[11px] font-bold t-mut">Max. Stapel (Zahl oder Formel, z. B. <code class="st-txt-info">floor(GW/10)</code>)</span>
          <div class="flex items-center gap-2">
            <input data-cst-inp="maxStacksExpr" type="text" value="${esc(dr.maxStacksExpr||'')}" placeholder="leer = unbegrenzt" class="inp flex-1 py-1.5 px-2 text-xs font-bold tabular"/>
            ${dr.maxStacksExpr?`<span class="px-2 py-1 rounded-lg border border-cyan-400/50 bg-cyan-500/15 st-txt-info text-[11px] font-black tabular shrink-0">= ${maxStPreview!==null?maxStPreview:'?'}</span>`:''}
          </div>
        </label>
        <label class="space-y-1">
          <span class="text-[11px] font-bold t-mut">Ablaufverhalten bei Stapeln</span>
          <select data-cst-sel="stackDecayMode" class="inp w-full py-1.5 px-2 text-xs font-bold">
            <option value="refresh_all" ${dr.stackDecayMode==='refresh_all'?'selected':''}>Neuester Stapel verlängert alle (bei Ablauf alle weg)</option>
            <option value="decay_one" ${dr.stackDecayMode==='decay_one'?'selected':''}>Bei Ablauf nur −1 Stapel entfernen</option>
            <option value="independent" ${dr.stackDecayMode==='independent'?'selected':''}>Jeder Stapel läuft separat</option>
          </select>
        </label>
      </div>`:''}
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-1.5 border-t bdr-line text-xs">
        <label class="sm:col-span-7 space-y-1">
          <span class="text-[11px] font-bold t-mut">Standard-Laufzeit dieses Effekts (optional – wird bei Kräften automatisch genutzt)</span>
          <select data-cst-sel="defaultDurType" class="inp w-full py-1.5 px-2 text-xs font-bold">
            <option value="" ${!dr.defaultDurType?'selected':''}>Kein fester Timer (nur eigene Trigger / manuell)</option>
            ${defDurChoices.map(dt=>{const normDrDur=dr.defaultDurType==='until_pause'?'pauseStart':dr.defaultDurType==='until_rest'?'restStart':dr.defaultDurType;return `<option value="${dt.k}" ${normDrDur===dt.k?'selected':''}>${dt.l}</option>`;}).join('')}
          </select>
        </label>
        ${defDurMeta?.hasN?`<label class="sm:col-span-2 space-y-1"><span class="text-[11px] font-bold t-mut">Anzahl (X)</span>
          <input data-cst-inp="defaultDurN" type="number" min="1" max="999" value="${Math.max(1,toInt(dr.defaultDurN,1))}" class="inp w-full py-1.5 px-2 text-xs font-black text-center tabular"/>
        </label>`:''}
        ${(dr.defaultDurType==='turnEnd'||dr.defaultDurType==='turnStart')?`<label class="sm:col-span-3 space-y-1"><span class="text-[11px] font-bold t-mut">Bezug</span>
          <select data-cst-sel="defaultDurOwner" class="inp w-full py-1.5 px-2 text-xs font-bold">
            <option value="target" ${dr.defaultDurOwner!=='caster'?'selected':''}>Züge des Ziels</option>
            <option value="caster" ${dr.defaultDurOwner==='caster'?'selected':''}>Züge des Wirkers</option>
          </select>
        </label>`:''}
      </div>
    </div>

    <div class="subcard p-3 space-y-3 border border-amber-400/35">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="text-[11px] font-black uppercase tracking-wider st-txt-warn">3. Systemische Bausteine (${mods.length}) — frei kombinierbar</div>
        <span class="text-[10px] t-mut">Reihenfolge per ↑/↓ anpassbar (z. B. erst Schaden, dann −1 Stapel)</span>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button type="button" data-action="cst-mod-add" data-mtype="stat" class="btn py-1 px-2 text-[11px] font-extrabold border-emerald-400/50 bg-emerald-500/12 st-txt-ok">+ 📊 Werte-Mod</button>
        <button type="button" data-action="cst-mod-add" data-mtype="roll_mod" class="btn py-1 px-2 text-[11px] font-extrabold border-sky-400/50 bg-sky-500/12 st-txt-info">+ 🎲 Proben / Situativ</button>
        <button type="button" data-action="cst-mod-add" data-mtype="roll_twice" class="btn py-1 px-2 text-[11px] font-extrabold border-indigo-400/50 bg-indigo-500/12 st-txt-mlp">+ ⚖️ 2× W100</button>
        <button type="button" data-action="cst-mod-add" data-mtype="damage_mod" class="btn py-1 px-2 text-[11px] font-extrabold border-rose-400/50 bg-rose-500/12 st-txt-danger">+ 💥 Schaden / Schutz</button>
        <button type="button" data-action="cst-mod-add" data-mtype="trigger" class="btn py-1 px-2 text-[11px] font-extrabold border-amber-400/50 bg-amber-500/12 st-txt-warn">+ ⏱ Zeit-Trigger (Heilen/Schaden/Stapel)</button>
        <button type="button" data-action="cst-mod-add" data-mtype="shake_off" class="btn py-1 px-2 text-[11px] font-extrabold border-purple-400/50 bg-purple-500/12 st-txt-mlp">+ 🔓 Abschüttel-Test</button>
        <button type="button" data-action="cst-mod-add" data-mtype="rest_rule" class="btn py-1 px-2 text-[11px] font-extrabold border-indigo-400/50 bg-indigo-500/12 st-txt-mlp">+ 🌙 Rast-Regel</button>
        <button type="button" data-action="cst-mod-add" data-mtype="alias" class="btn py-1 px-2 text-[11px] font-extrabold border-cyan-400/50 bg-cyan-500/12 st-txt-info">+ 🔗 Zählt-als</button>
      </div>
      ${mods.length
        ?`<div class="space-y-2">${mods.map((mod,i)=>renderModCard(mod,i)).join('')}</div>`
        :`<div class="p-3 rounded-lg bg-[var(--st-subtle)] border bdr-line text-center text-xs t-mut">Keine Bausteine hinzugefügt — dieser Statuseffekt funktioniert als reine, manuelle Textbeschreibung. Klicke oben auf einen Baustein, um ihn systemisch zu vernetzen.</div>`}
      <div class="p-2.5 rounded-xl border border-sky-400/40 bg-sky-500/10 text-[11px] leading-relaxed">
        <span class="font-black st-txt-info">💬 In Klartext:</span> <span class="st-txt-info">${esc(humanSummary)}</span>
      </div>
    </div>
  </div>`;
}

export function renderCustomStatusTemplatesModalHtml(){
  const existingNames=new Set((S.customStatusDefs||[]).map(d=>String(d?.name||'').trim().toLowerCase()));
  const enabledOpt=new Set(getEnabledOptionalStatusKeys(S));
  const optDefs=STATUS_DEFS.filter(d=>d.extended);
  const totalCnt=optDefs.length+CUSTOM_STATUS_TEMPLATES.length;
  const optColMap={unruhe:'#a855f7',nass:'#38bdf8',schock:'#f59e0b',leidenschaft:'#f97316',schmerz:'#f43f5e',gepflegt:'#10b981',getroestet:'#6366f1',wehrlos:'#ef4444',flink:'#06b6d4'};
  const optCardsHtml=optDefs.map(d=>{
    const on=enabledOpt.has(d.k);
    const col=optColMap[d.k]||d.accent||'#38bdf8';
    const polTag=d.isPos?'Positiv • System':'System-Vorlage';
    const polCls=d.isPos?'border-emerald-400/50 st-txt-ok bg-emerald-500/12':'border-amber-400/50 st-txt-warn bg-amber-500/12';
    return `<div class="subcard p-3 border bdr-line flex flex-col justify-between gap-2.5" style="border-left:4px solid ${col}">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="font-black text-sm inline-flex items-center gap-1.5">${renderSystemIconHtml('status_'+d.k,'w-4 h-4')}<span>${esc(d.name)}</span></span>
          <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${polCls}">${polTag}</span>
        </div>
        <p class="text-[11px] t-mut leading-relaxed">${esc(d.desc)}</p>
        ${d.summaryBadge?`<div class="flex flex-wrap gap-1"><span class="px-1.5 py-0.5 rounded bg-[var(--st-subtle)] border bdr-line text-[10px] font-bold">${esc(d.summaryBadge)}</span></div>`:''}
      </div>
      <button type="button" data-action="toggle-opt-status" data-key="${esc(d.k)}" class="btn w-full py-1.5 text-xs font-black ${on?'border-emerald-400/60 bg-emerald-500/15 st-txt-ok hover:bg-rose-500/20 hover:text-[var(--st-danger)] hover:border-rose-400/60':'btn-pri'}">${on?'✓ Im Bogen aktiv (klicken zum Entfernen)':'+ Vorlage hinzufügen'}</button>
    </div>`;
  }).join('');
  return `<div class="space-y-2.5">
    <p class="text-xs t-mut leading-relaxed">Alle ${totalCnt} Vorlagen (inkl. Unruhe, Nass, Schock, Leidenschaft, Schmerz, Gepflegt, Getröstet, Wehrlos, Flink sowie Custom-Vorlagen) lassen sich pro Charakterbogen einzeln importieren.</p>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      ${optCardsHtml}
      ${CUSTOM_STATUS_TEMPLATES.map(tpl=>{
        const exists=existingNames.has(String(tpl.name||'').trim().toLowerCase());
        const polTag=tpl.polarity==='pos'?'Positiv':tpl.polarity==='neutral'?'Neutral / Ressource':'Negativ';
        const polCls=tpl.polarity==='pos'?'border-emerald-400/50 st-txt-ok bg-emerald-500/12':tpl.polarity==='neutral'?'border-sky-400/50 st-txt-info bg-sky-500/12':'border-rose-400/50 st-txt-danger bg-rose-500/12';
        return `<div class="subcard p-3 border bdr-line flex flex-col justify-between gap-2.5" style="border-left:4px solid ${esc(tpl.color||'#38bdf8')}">
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <span class="font-black text-sm">${esc(tpl.icon||'✨')} ${esc(tpl.name)}</span>
              <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${polCls}">${polTag}</span>
            </div>
            <p class="text-[11px] t-mut leading-relaxed">${esc(tpl.desc)}</p>
            <div class="flex flex-wrap gap-1">
              ${tpl.isResource?`<span class="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/45 st-txt-info text-[10px] font-bold">🌀 Kraft-Ressource${tpl.maxStacksExpr?` (${esc(tpl.maxStacksExpr)})`:''}</span>`:''}
              ${(tpl.modules||[]).map(m=>{
                const lbl=m.type==='roll_mod'
                  ?(m.situational?`🎲 Situativ: ${m.sitLabel}`:`🎲 ${m.kind==='dis'?'Nachteil':'Vorteil'} (${m.scope==='attr'?(m.attrKeys||[m.attrKey]).join('/'):m.scope})`)
                  :m.type==='damage_mod'?`💥 ${m.dir==='incoming'?'Schutz':'Bonus'} ${fmtSign(m.val)} ${m.pool.toUpperCase()}`
                  :m.type==='roll_twice'?`⚖️ 2× W100 (${m.pick==='highest'?'Höher':'Niedriger'})`
                  :m.type==='shake_off'?`🔓 ${m.attrKey} vs. ${m.diff}`
                  :m.type==='trigger'?`⏱ ${m.note||(m.action==='heal'?'Heilung':m.action==='damage'?`${m.expr} ${m.dmgType||''} Schaden`:m.event)}`
                  :m.type==='rest_rule'?'🌙 Rast-Regel'
                  :m.type;
                return `<span class="px-1.5 py-0.5 rounded bg-[var(--st-subtle)] border bdr-line text-[10px] font-bold">${esc(lbl)}</span>`;
              }).join('')}
            </div>
          </div>
          <button type="button" data-action="add-cust-st-tpl" data-tpl="${esc(tpl.tplId)}" class="btn w-full py-1.5 text-xs font-black ${exists?'opacity-85':'btn-pri'}">${exists?'✓ Bereits vorhanden (+ Kopie anlegen)':'+ Vorlage hinzufügen'}</button>
        </div>`;
      }).join('')}
    </div>
  </div>`;
}


export function renderInfoDiceWikiHtml(){
  const advRows=[
    ['±1','±10','Basis-Stufe'],
    ['±2','±15','+5 zusätzlich'],
    ['±3','±20','+5 zusätzlich'],
    ['±4','±25','+5 zusätzlich'],
    ['±5+ (Max.)','±30','Deckelung bei ±5']
  ];
  const hzRows=[
    ['01–10','Kopf','klein (+1 Nachteil)'],
    ['11–50','Rumpf','groß (+1 Vorteil)'],
    ['51–62','Arm links','normal (±0)'],
    ['63–74','Arm rechts','normal (±0)'],
    ['75–87','Bein links','normal (±0)'],
    ['88–100','Bein rechts','normal (±0)']
  ];
  const egSteps=[
    ['1–10','1 EG'],['11–20','2 EG'],['21–30','3 EG'],['31–40','4 EG'],['41–50','5 EG'],
    ['51–60','6 EG'],['61–70','7 EG'],['71–80','8 EG'],['81–90','9 EG'],['91–99','10 EG']
  ];
  const megSteps=[
    ['100–91','1 MEG'],['90–81','2 MEG'],['80–71','3 MEG'],['70–61','4 MEG'],['60–51','5 MEG'],
    ['50–41','6 MEG'],['40–31','7 MEG'],['30–21','8 MEG'],['20–11','9 MEG'],['10–1','10 MEG']
  ];
  return `<div class="space-y-5">
    <section class="st-wiki-card border-2 bdr-acc space-y-4">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">${icon('dice','w-3 h-3')}<span>Sektion 1</span></span>
          <h3 class="text-sm sm:text-base font-black tracking-tight">Grundformel des W100-Systems</h3>
        </div>
        <span class="text-[11px] font-bold t-mut">W100 · Gleich-oder-Unterbieten</span>
      </div>
      <div class="st-wiki-formula tabular">
        <span class="px-3 py-1.5 rounded-lg bg-acc-soft border-2 bdr-acc text-acc font-black text-xs sm:text-sm">Testschwelle</span>
        <span class="font-black text-base sm:text-lg text-acc px-0.5">=</span>
        <span class="px-2.5 py-1.5 rounded-lg border st-tone-info font-extrabold text-xs sm:text-sm">Charakterwert</span>
        <span class="px-2.5 py-1.5 rounded-lg border st-tone-ok font-black text-xs sm:text-sm">+ 50</span>
        <span class="px-2.5 py-1.5 rounded-lg border st-tone-danger font-extrabold text-xs sm:text-sm">− Schwierigkeit</span>
        <span class="px-2.5 py-1.5 rounded-lg border st-tone-warn font-extrabold text-xs sm:text-sm">+ Test-Vor-/Nachteils-Bonus</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <div class="st-wiki-callout is-info space-y-1">
          <div class="text-[11px] font-black uppercase tracking-wider st-txt-info">Charakterwert</div>
          <p class="text-xs t-mut leading-snug">Attributswert + Fertigkeitsbonus <span class="st-txt-info font-semibold tabular">(z. B. PR 30 + Schwertkampf 15 = 45)</span>.</p>
        </div>
        <div class="st-wiki-callout is-danger space-y-1">
          <div class="text-[11px] font-black uppercase tracking-wider st-txt-danger">Schwierigkeit</div>
          <p class="text-xs t-mut leading-snug">Fester Zielwert <span class="st-txt-danger font-semibold tabular">(z. B. 40)</span> oder gegnerischer Vergleichswert im direkten Duell.</p>
        </div>
        <div class="st-wiki-callout is-ok space-y-1">
          <div class="text-[11px] font-black uppercase tracking-wider st-txt-ok">Basis-Chance</div>
          <p class="text-xs t-mut leading-snug">Bei Gleichstand <span class="font-semibold st-txt-ok tabular">(Wert = Schwierigkeit)</span> liegt die Schwelle exakt bei <strong class="st-txt-ok tabular">50 (50 %)</strong>.</p>
        </div>
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">Sektion 2</span>
          <h3 class="text-sm font-black tracking-tight">Ablauf eines W100-Tests</h3>
        </div>
        <span class="text-[11px] font-bold t-mut">3 Schritte</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div class="st-wiki-card space-y-1.5">
          <div class="flex items-center gap-2">
            <span class="w-6 h-6 rounded-lg bg-acc-soft border bdr-acc text-acc font-black text-xs inline-flex items-center justify-center shrink-0 tabular">1</span>
            <h4 class="font-extrabold text-xs sm:text-sm">Schwelle bestimmen</h4>
          </div>
          <p class="text-xs t-mut leading-relaxed">Formel anwenden. Die effektive Erfolgschance liegt stets zwischen <strong class="st-txt-ok tabular">1 %</strong> und <strong class="st-txt-ok tabular">99 %</strong>, da eine <strong class="tabular">1</strong> immer gelingt und eine <strong class="tabular">100</strong> immer patzt.</p>
        </div>
        <div class="st-wiki-card space-y-1.5">
          <div class="flex items-center gap-2">
            <span class="w-6 h-6 rounded-lg bg-acc-soft border bdr-acc text-acc font-black text-xs inline-flex items-center justify-center shrink-0 tabular">2</span>
            <h4 class="font-extrabold text-xs sm:text-sm">W100 würfeln</h4>
          </div>
          <p class="text-xs t-mut leading-relaxed">Ist das Ergebnis <strong class="st-txt-ok tabular">≤ Testschwelle</strong> (und keine <strong class="tabular">100</strong>), ist der Test <strong class="st-txt-ok">bestanden</strong>; liegt der Wurf darüber, ist er <strong class="st-txt-danger">gescheitert</strong>.</p>
        </div>
        <div class="st-wiki-card space-y-1.5">
          <div class="flex items-center gap-2">
            <span class="w-6 h-6 rounded-lg bg-acc-soft border bdr-acc text-acc font-black text-xs inline-flex items-center justify-center shrink-0 tabular">3</span>
            <h4 class="font-extrabold text-xs sm:text-sm">Qualität (EG / MEG) ablesen</h4>
          </div>
          <p class="text-xs t-mut leading-relaxed">Je <strong>höher</strong> der erfolgreiche Wurf ausfällt (ohne die Schwelle zu überschreiten), desto mehr <strong class="st-txt-ok">Erfolgsgrade (EG)</strong> werden erzielt.</p>
        </div>
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">Sektion 3</span>
          <h3 class="text-sm font-black tracking-tight">Test- &amp; Skalierungs-Vor-/Nachteile</h3>
        </div>
        <span class="text-[11px] font-bold t-mut tabular">Je Netto ±5 gedeckelt · nicht stapelbar</span>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div class="lg:col-span-5 st-wiki-card space-y-2.5 flex flex-col justify-between">
          <div class="space-y-2">
            <div class="text-xs font-extrabold text-acc">Verrechnung &amp; Trennung</div>
            <p class="text-xs t-mut leading-relaxed">Vorteile und Nachteile heben sich innerhalb ihrer Art stets <strong class="text-acc tabular">1:1</strong> auf (Netto-Deckelung <strong class="st-txt-warn tabular">±5</strong>). <strong class="text-acc">Test-Vorteile</strong> und <strong class="st-txt-info">Skalierungs-Vorteile</strong> stapeln sich systemisch <strong>nicht</strong> miteinander.</p>
            <div class="rounded-lg p-2 bg-[var(--st-subtle)] border bdr-line text-[11px] t-mut leading-snug space-y-1">
              <div><strong class="st-txt-info">Skalierungs-Vorteile:</strong> Wirken auf dynamische Attribut-Formeln (z. B. Kräfte, Augmente, Ausrüstung, Kraft-Schaden <span class="tabular">ST/10</span>, eigene Status; Ergebnis ≥ 0). Basisattribute, LP-Max, mLP-Max &amp; Initiative bleiben unverändert.</div>
              <div class="tabular"><strong class="text-[var(--txt)]">Beispiel:</strong> WA <strong class="st-txt-info">40</strong> + 1 Skal.-Vorteil (+10) → WA <strong class="st-txt-ok">50</strong> → <span class="font-bold">{{WA/10}} = 5 m</span>.</div>
            </div>
          </div>
          <div class="st-wiki-callout is-warn text-xs leading-snug space-y-1">
            <div class="font-black st-txt-warn inline-flex items-center gap-1.5">${icon('sparkles','w-3.5 h-3.5')}<span>Inspiration &amp; Vorbereitung</span></div>
            <p class="t-mut"><strong class="st-txt-warn">Inspiration:</strong> 1 Stapel für <strong class="tabular">+1 Test-Vorteil</strong> (max. 1×/Test). <strong class="text-acc">Vorbereitung:</strong> Hauptattribut / Basisaktion = <strong class="tabular">+1V</strong> · Fertigkeit / erlernte Aktion = <strong class="tabular">+2V</strong> — wirkt auf <strong>Tests &amp; Skalierungen</strong> (max. 1 Instanz gleichzeitig; per <em>Überbrückung</em> für die nächste Runde).</p>
          </div>
        </div>
        <div class="lg:col-span-7 st-wiki-card overflow-x-auto max-w-full min-w-0">
          <table class="tbl tabular text-xs">
            <thead>
              <tr>
                <th class="text-left">Netto-Differenz</th>
                <th class="text-center">Testschwelle / Attribut-Skalierung</th>
                <th class="text-right">Hinweis</th>
              </tr>
            </thead>
            <tbody>
              ${advRows.map(([net,mod,note],idx)=>`<tr class="${idx===4?'st-tone-warn':''}">
                <td class="font-black ${idx===4?'st-txt-warn':'text-acc'}">${net}</td>
                <td class="text-center"><span class="px-2 py-0.5 rounded-md bg-acc-soft border bdr-acc font-black text-acc">${mod}</span></td>
                <td class="text-right text-[11px] t-mut">${note}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">Sektion 4</span>
          <h3 class="text-sm font-black tracking-tight">Erfolgsgrade (EG), Misserfolgsgrade (MEG) &amp; Über-100-Regel</h3>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="st-wiki-card space-y-2.5" style="border-top:2px solid var(--st-ok)">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="font-black text-xs sm:text-sm st-txt-ok inline-flex items-center gap-1.5">${icon('check','w-3.5 h-3.5')}<span>Erfolgsgrade (EG)</span></h4>
            <span class="px-2 py-0.5 rounded-md border st-tone-ok font-black text-xs tabular">EG = ⌈Wurf / 10⌉</span>
          </div>
          <p class="text-[11px] t-mut leading-snug">Zählt bei bestandenem Test. Ein hoher Wurf knapp unter der Schwelle liefert maximale Qualität.</p>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5 tabular">
            ${egSteps.map(([rng,val])=>`<div class="px-2 py-1 rounded-lg bg-[var(--st-subtle)] border bdr-line text-center"><div class="text-[10px] t-mut font-semibold">${rng}</div><div class="text-[11px] font-black st-txt-ok">${val}</div></div>`).join('')}
          </div>
        </div>
        <div class="st-wiki-card space-y-2.5" style="border-top:2px solid var(--st-danger)">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="font-black text-xs sm:text-sm st-txt-danger inline-flex items-center gap-1.5">${icon('close','w-3.5 h-3.5')}<span>Misserfolgsgrade (MEG)</span></h4>
            <span class="px-2 py-0.5 rounded-md border st-tone-danger font-black text-xs tabular">MEG = ⌈(101 − Wurf) / 10⌉</span>
          </div>
          <p class="text-[11px] t-mut leading-snug">Zählt bei gescheitertem Test. Je weiter unterhalb der 100 der Fehlversuch liegt, desto höher die MEG.</p>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5 tabular">
            ${megSteps.map(([rng,val])=>`<div class="px-2 py-1 rounded-lg bg-[var(--st-subtle)] border bdr-line text-center"><div class="text-[10px] t-mut font-semibold">${rng}</div><div class="text-[11px] font-black st-txt-danger">${val}</div></div>`).join('')}
          </div>
        </div>
      </div>
      <div class="st-wiki-callout flex items-start gap-2.5 text-xs t-mut leading-relaxed">
        <span class="text-acc shrink-0 mt-0.5">${icon('info','w-4 h-4')}</span>
        <span>Eine Testschwelle <strong class="tabular text-[var(--txt)]">&gt; 100</strong> bringt keinen zusätzlichen EG-Bonus — es zählen stets die einfachen Erfolgsgrade (<span class="tabular font-bold text-[var(--txt)]">1–10 EG</span>), und eine gewürfelte <strong class="st-txt-danger tabular">100</strong> bleibt immer ein Patzer.</span>
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">Sektion 5</span>
          <h3 class="text-sm font-black tracking-tight">Kritische Erfolge &amp; Patzer</h3>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="st-wiki-callout is-warn space-y-2">
          <div class="font-black text-xs sm:text-sm st-txt-warn inline-flex items-center gap-1.5">${icon('star','w-4 h-4')}<span>Kritischer Erfolg</span></div>
          <p class="text-xs t-mut leading-relaxed">Eine gewürfelte <strong class="st-txt-warn tabular">1</strong> ist <strong>immer</strong> ein kritischer Erfolg. Zudem ist jeder bestandene Wurf mit der <strong class="st-txt-warn">kritischen Endziffer</strong> (Standard: <strong class="tabular st-txt-warn">1</strong> → 1, 11, 21, 31, …) kritisch. Bei einem Trefferwurf gibt ein kritischer Erfolg <strong class="st-txt-warn tabular">+2 Extraschaden</strong>.</p>
          <div class="rounded-lg p-2 bg-[var(--surf)] border bdr-line text-[11px] leading-snug">
            <span class="font-bold st-txt-warn">Erweiterung (z. B. <em>Tödlich (X)</em>):</span> <span class="t-mut">Erweitert die kritische Endziffer Schritt für Schritt in der Reihe</span>
            <div class="mt-1 font-black st-txt-warn tabular tracking-wide">1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 0</div>
          </div>
        </div>
        <div class="st-wiki-callout is-danger space-y-2 flex flex-col justify-between">
          <div class="space-y-2">
            <div class="font-black text-xs sm:text-sm st-txt-danger inline-flex items-center gap-1.5">${icon('alertTriangle','w-4 h-4')}<span>Patzer</span></div>
            <p class="text-xs t-mut leading-relaxed">Eine gewürfelte <strong class="st-txt-danger tabular">100</strong> ist <strong>immer</strong> ein automatischer Misserfolg (Patzer) — völlig unabhängig davon, wie hoch die berechnete Testschwelle liegt.</p>
          </div>
          <div class="rounded-lg p-2 bg-[var(--surf)] border bdr-line text-[11px] st-txt-danger font-semibold tabular">
            Wurf 100 ⇒ Misserfolg (1 MEG) · selbst bei Schwelle &gt; 100
          </div>
        </div>
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">Sektion 6</span>
          <h3 class="text-sm font-black tracking-tight">Kampf-Sonderregeln</h3>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="st-wiki-callout is-info space-y-2.5 flex flex-col justify-between">
          <div class="space-y-2">
            <div class="font-black text-xs sm:text-sm st-txt-info inline-flex items-center gap-1.5">${icon('shield','w-4 h-4')}<span>Blocken (1-Wurf-System)</span></div>
            <p class="text-xs t-mut leading-relaxed">Es gibt nur noch <strong class="st-txt-info">einen Trefferwurf</strong> gegen den Blocker: Trifft der Angreifer erfolgreich durch den Block, zählen normale EG (+ ggf. Krit). Blockt der Verteidiger erfolgreich (Misserfolg des Angreifers, außer Patzer 100), zählt der Treffer statisch als <strong class="st-txt-warn">3 EG ohne kritischen Treffer</strong> — der Verteidiger bestimmt die geblockte Trefferzone (Schild oder blockfähige Waffe + dahinterliegende Rüstung).</p>
          </div>
          <div class="rounded-lg p-2.5 bg-[var(--surf)] border bdr-line text-xs font-extrabold st-txt-info text-center tabular">
            Erfolgreicher Block = <span class="st-txt-warn">3 EG (kein Krit)</span> · Verteidiger wählt Zone &amp; Schild/Waffe
          </div>
        </div>
        <div class="st-wiki-card space-y-2 overflow-x-auto max-w-full min-w-0">
          <div class="font-black text-xs sm:text-sm text-acc inline-flex items-center gap-1.5">${icon('target','w-4 h-4')}<span>Trefferzonen (W100) &amp; Zielen</span></div>
          <table class="tbl tabular text-xs">
            <thead>
              <tr>
                <th class="text-left">W100</th>
                <th class="text-left">Trefferzone</th>
                <th class="text-right">Größe / Zielen</th>
              </tr>
            </thead>
            <tbody>
              ${hzRows.map(([rng,zone,sz])=>`<tr>
                <td class="font-black text-acc">${rng}</td>
                <td class="font-bold">${zone}</td>
                <td class="text-right text-[11px] t-mut">${sz}</td>
              </tr>`).join('')}
            </tbody>
          </table>
          <div class="text-[11px] t-mut leading-relaxed pt-1.5 border-t bdr-line">
            <strong class="st-txt-info">Charaktergröße:</strong> Bei Trefferwürfen gilt relativ zum Ziel <span class="tabular font-bold text-[var(--txt)]">Ziel-Stufe − Angreifer-Stufe</span> als Vor- (+) bzw. Nachteil (−).
          </div>
        </div>
      </div>
    </section>

    <section class="st-wiki-callout is-ok space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-black text-xs sm:text-sm st-txt-ok inline-flex items-center gap-1.5">${icon('bookOpen','w-4 h-4')}<span>Praxisbeispiel (Durchgerechnet)</span></span>
        <span class="px-2 py-0.5 rounded-md border st-tone-warn font-black text-[11px] tabular inline-flex items-center gap-1">${icon('star','w-3 h-3')}<span>Kritisch · 6 EG</span></span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs tabular">
        <div class="rounded-lg p-2.5 bg-[var(--surf)] border bdr-line">
          <div class="text-[10px] font-bold uppercase t-mut">1. Ausgangslage</div>
          <div class="mt-0.5 font-semibold">Wert <strong class="st-txt-info">45</strong> vs. Schwierigkeit <strong class="st-txt-danger">40</strong><br/>mit <strong class="st-txt-warn">1 Test-Vorteil (+10)</strong></div>
        </div>
        <div class="rounded-lg p-2.5 bg-[var(--surf)] border bdr-line">
          <div class="text-[10px] font-bold uppercase t-mut">2. Testschwelle</div>
          <div class="mt-0.5 font-semibold">45 + 50 − 40 + 10 = <strong class="text-acc text-sm">65</strong><br/><span class="text-[11px] t-mut">(65 % Erfolgschance)</span></div>
        </div>
        <div class="rounded-lg p-2.5 bg-[var(--surf)] border bdr-line">
          <div class="text-[10px] font-bold uppercase t-mut">3. W100-Ergebnis: 51</div>
          <div class="mt-0.5 font-semibold"><strong class="st-txt-ok">51 ≤ 65 (Bestanden)</strong><br/>Endziffer <strong class="st-txt-warn">1 = Kritisch</strong> · ⌈51/10⌉ = <strong class="st-txt-ok">6 EG</strong></div>
        </div>
      </div>
    </section>
  </div>`;
}

export function renderInfoCrashcourseWikiHtml(){
  const combatArts=[
    {
      name:'Hauptaktion',
      weight:'0.6',
      desc:'Deine hauptsächliche Handlung für diese Runde.',
      badgeCls:'st-tone-ok',
      accentVar:'var(--st-ok)'
    },
    {
      name:'Schnellaktion',
      weight:'0.4',
      desc:'Eine schnelle Aktion, die zusätzlich zu deiner Hauptaktion ausgeführt werden kann.',
      badgeCls:'st-tone-info',
      accentVar:'var(--st-info)'
    },
    {
      name:'Vollaktion',
      weight:'1',
      desc:'Eine langwierige Aktion, die deinen gesamten Zug verbraucht.',
      badgeCls:'st-tone-mlp',
      accentVar:'var(--st-npc)'
    },
    {
      name:'Freiaktion',
      weight:'0',
      desc:'Eine blitzschnelle Aktion, die kaum Zeit verbraucht.',
      badgeCls:'st-tone-warn',
      accentVar:'var(--st-warn)'
    },
    {
      name:'Übergreifende Aktion',
      weight:'>1',
      desc:'Diese Aktion braucht so viel Zeit, dass sie über mehrere Runden hinweg in einzelnen Teilaktionen ausgeführt werden muss.',
      badgeCls:'st-tier-exzeptionell',
      accentVar:'var(--st-npc)'
    }
  ];
  const outsideArts=[
    {
      ic:'clock',
      name:'Einsatz',
      badge:'Zeit',
      desc:'Diese Aktion benötigt so viel Zeit und Aufwand, dass sie üblicherweise nicht für Kampfsituationen geeignet ist.',
      calloutCls:'',
      titleCls:'text-acc'
    }
  ];
  const subArts=[
    {name:'Reaktion',tag:'Außerhalb des Zugs',desc:'Du kannst diese Aktion außerhalb deines Zuges einsetzen, wenn bestimmte Umstände eintreten.'},
    {name:'Sofortaktion',tag:'Jederzeit',desc:'Du kannst diese Aktion jederzeit einsetzen — auch außerhalb deines Zuges und sogar innerhalb laufender Aktionen.'},
    {name:'Fokusaktion',tag:'Vorarbeit nötig',desc:'Diese Aktion benötigt zusätzliche vorangegangene Handlungen, bevor sie einsetzbar ist.'},
    {name:'Eigenschaft',tag:'Tag · Passiv',desc:'Passive Befähigung. Kann im Charakterbogen ohne „Einsetzen“-Knopf geführt werden (zugehörige Augmente bleiben individuell einstellbar).'}
  ];
  return `<div class="space-y-5">
    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">${icon('zap','w-3 h-3')}<span>Crashcourse</span></span>
          <h3 class="text-sm sm:text-base font-black tracking-tight">Runden, Initiative &amp; Zug-Aufbau</h3>
        </div>
        <span class="text-[11px] font-bold t-mut tabular">Zug-Budget = 1.0</span>
      </div>
      <div class="st-wiki-callout text-xs sm:text-[13px] leading-relaxed">
        Eine Kampfsituation wird in <strong class="text-acc">Runden</strong> ausgeführt. In jeder Runde bekommen alle Charaktere in absteigender Initiative-Reihenfolge einen <strong class="text-acc">Zug</strong>, also die Gelegenheit, Aktionen einzusetzen.
      </div>
      <div class="space-y-2">
        <div class="text-[11px] font-extrabold uppercase tracking-wider t-mut px-0.5">Ein Zug kann bestehen aus:</div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 tabular">
          <div class="st-wiki-card space-y-2.5 flex flex-col justify-between">
            <div class="space-y-1">
              <div class="text-[10px] font-black uppercase tracking-wider t-mut">Option A · Standard</div>
              <div class="text-xs sm:text-sm font-black">1 Hauptaktion + 1 Schnellaktion</div>
            </div>
            <div class="grid gap-1" style="grid-template-columns:6fr 4fr">
              <div class="h-7 px-2 rounded-lg border st-tone-ok text-[10px] font-black flex items-center justify-center truncate">Haupt · 0.6</div>
              <div class="h-7 px-1.5 rounded-lg border st-tone-info text-[10px] font-black flex items-center justify-center truncate">Schnell · 0.4</div>
            </div>
          </div>
          <div class="st-wiki-card space-y-2.5 flex flex-col justify-between">
            <div class="space-y-1">
              <div class="text-[10px] font-black uppercase tracking-wider t-mut">Option B · Flink</div>
              <div class="text-xs sm:text-sm font-black">2 Schnellaktionen</div>
            </div>
            <div class="grid grid-cols-2 gap-1">
              <div class="h-7 px-1.5 rounded-lg border st-tone-info text-[10px] font-black flex items-center justify-center truncate">Schnell · 0.4</div>
              <div class="h-7 px-1.5 rounded-lg border st-tone-info text-[10px] font-black flex items-center justify-center truncate">Schnell (als Haupt)</div>
            </div>
          </div>
          <div class="st-wiki-card space-y-2.5 flex flex-col justify-between">
            <div class="space-y-1">
              <div class="text-[10px] font-black uppercase tracking-wider t-mut">Option C · Voller Einsatz</div>
              <div class="text-xs sm:text-sm font-black">1 Vollaktion</div>
            </div>
            <div class="h-7 px-2 rounded-lg border st-tone-mlp text-[10px] font-black flex items-center justify-center">Vollaktion · 1.0</div>
          </div>
        </div>
      </div>
      <div class="st-wiki-callout is-warn flex items-center gap-2.5 text-xs leading-relaxed">
        <span class="px-2 py-0.5 rounded-md border st-tone-warn font-black tabular shrink-0">0</span>
        <span>Zusätzlich kannst du während deines Zuges <strong class="st-txt-warn">beliebig viele Freiaktionen</strong> einsetzen.</span>
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">Aktionsarten</span>
          <h3 class="text-sm font-black tracking-tight">Übersicht aller Hauptaktionsarten</h3>
        </div>
        <span class="text-[11px] font-bold t-mut">Anteil an einer Runde in Klammern</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        ${combatArts.map((a,i)=>`<div class="st-wiki-card space-y-1.5 ${i===4?'md:col-span-2':''}" style="border-left:3px solid ${a.accentVar}">
          <div class="flex items-center justify-between gap-2">
            <span class="font-black text-xs sm:text-sm">${esc(a.name)}</span>
            <span class="px-2 py-0.5 rounded-md border text-[11px] font-black tabular shrink-0 ${a.badgeCls}">${esc(a.weight)}</span>
          </div>
          <p class="text-xs t-mut leading-relaxed">${esc(a.desc)}</p>
        </div>`).join('')}
      </div>
      <div class="pt-2 border-t bdr-line grid grid-cols-1 gap-2.5">
        ${outsideArts.map(a=>`<div class="st-wiki-callout ${a.calloutCls} space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <div class="font-black text-xs sm:text-sm inline-flex items-center gap-1.5 ${a.titleCls}">${icon(a.ic,'w-3.5 h-3.5')}<span>${esc(a.name)}</span></div>
            <span class="px-1.5 py-0.5 rounded border bdr-line bg-[var(--surf)] text-[10px] font-bold t-mut">${esc(a.badge)}</span>
          </div>
          <p class="text-xs t-mut leading-relaxed">${esc(a.desc)}</p>
        </div>`).join('')}
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">Unterarten</span>
          <h3 class="text-sm font-black tracking-tight">Aktionsunterarten &amp; Eigenschaften</h3>
        </div>
        <span class="text-[11px] font-bold t-mut">Frei mit Hauptaktionsarten kombinierbar</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        ${subArts.map(s=>`<div class="st-wiki-card space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="font-black text-xs sm:text-sm text-acc">${esc(s.name)}</span>
            <span class="px-1.5 py-0.5 rounded border bdr-line bg-[var(--st-subtle)] text-[10px] font-bold t-mut">${esc(s.tag)}</span>
          </div>
          <p class="text-xs t-mut leading-relaxed">${esc(s.desc)}</p>
        </div>`).join('')}
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">${icon('shield','w-3 h-3')}<span>Evergreen &amp; Basisaktionen</span></span>
          <h3 class="text-sm font-black tracking-tight">Evergreen-Statuseffekte &amp; zentrale Basisaktionen</h3>
        </div>
        <span class="text-[11px] font-bold t-mut">Kurzreferenz</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 tabular">
        <div class="st-wiki-card space-y-1">
          <div class="text-[11px] font-black text-acc">ST / KO</div>
          <div class="text-xs font-extrabold"><span class="st-txt-ok">Gestärkt</span> / <span class="st-txt-danger">Geschwächt</span></div>
          <p class="text-[11px] t-mut leading-snug">−1 / +1 eintr. phys. Schaden · ±1 Test- &amp; Skal.-Vorteil pro Stapel.</p>
        </div>
        <div class="st-wiki-card space-y-1">
          <div class="text-[11px] font-black text-acc">PR / GW</div>
          <div class="text-xs font-extrabold"><span class="st-txt-ok">Beweglich</span> / <span class="st-txt-danger">Eingeschränkt</span></div>
          <p class="text-[11px] t-mut leading-snug">+1 / −1 Bewegungsstufe (BSt) · ±1 Test- &amp; Skal.-Vorteil pro Stapel.</p>
        </div>
        <div class="st-wiki-card space-y-1">
          <div class="text-[11px] font-black text-acc">WA / IN</div>
          <div class="text-xs font-extrabold"><span class="st-txt-ok">Konzentriert</span> / <span class="st-txt-danger">Abgelenkt</span></div>
          <p class="text-[11px] t-mut leading-snug">+10 / ±0 / −10 Initiative (Wahl) · ±1 Test- &amp; Skal.-Vorteil pro Stapel.</p>
        </div>
        <div class="st-wiki-card space-y-1">
          <div class="text-[11px] font-black text-acc">AU / WK</div>
          <div class="text-xs font-extrabold"><span class="st-txt-ok">Entschlossen</span> / <span class="st-txt-danger">Verunsichert</span></div>
          <p class="text-[11px] t-mut leading-snug">−1 / +1 eintr. ment. Schaden · ±1 Test- &amp; Skal.-Vorteil pro Stapel.</p>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs leading-snug">
        <div class="st-wiki-callout is-info space-y-1">
          <div class="font-black st-txt-info inline-flex items-center gap-1.5">${icon('shield','w-3.5 h-3.5')}<span>Abwehrreaktion (1× / Trefferversuch)</span></div>
          <p class="t-mut"><strong>Ausweichen</strong> (GW vs. alle Angriffe), <strong>Parieren</strong> (PR im Nahkampf; Krit entwaffnet Angreifer) oder <strong>Blocken</strong> (ST im Nahbereich; lenkt auf dich um, statisch 3 EG ohne Krit, du wählst Zone).</p>
        </div>
        <div class="st-wiki-callout space-y-1">
          <div class="font-black text-acc inline-flex items-center gap-1.5">${icon('target','w-3.5 h-3.5')}<span>Überbrückung &amp; Vorbereitung</span></div>
          <p class="t-mut">Bei <strong>Vorbereitung</strong> (Basisaktion/Attribut +1V, erlernte Aktion/Fertigkeit +2V — Tests &amp; Skalierung), <strong>Zielen</strong> und <strong>Plan schmieden</strong> kann der Effekt per <em>Überbrückung</em> auf die nächste Runde verschoben werden.</p>
        </div>
        <div class="st-wiki-callout is-warn space-y-1">
          <div class="font-black st-txt-warn inline-flex items-center gap-1.5">${icon('sparkles','w-3.5 h-3.5')}<span>Wendung (1× / Spielrunde) &amp; Risiko / Wehrlos</span></div>
          <p class="t-mut"><strong>Wendung</strong> (Wurfmanipulation, Freiaktion): Wiederholt einen Wurf vor den Konsequenzen (1×/Spielrunde). <strong>Risiko</strong> (1×/Runde): Schnellaktion beschleunigen, danach bis zum nächsten Zugbeginn <strong>Wehrlos</strong> (keine Aktionen).</p>
        </div>
        <div class="st-wiki-callout is-ok space-y-1">
          <div class="font-black st-txt-ok inline-flex items-center gap-1.5">${icon('clock','w-3.5 h-3.5')}<span>Pflege &amp; Trost (Einsatz)</span></div>
          <p class="t-mut"><strong>Pflege</strong> verleiht <em>Gepflegt</em> (nächste Rast: −1 Stapel → 2× LP-Regen &amp; Verwundungsheilung). <strong>Trost</strong> verleiht <em>Getröstet</em> (2× mLP-Regen &amp; Traumaheilung; wird bei <em>Unruhe</em> nicht verbraucht).</p>
        </div>
      </div>
    </section>

    <section class="st-wiki-callout is-info flex items-start gap-2.5">
      <span class="st-txt-info shrink-0 mt-0.5">${icon('zap','w-4 h-4')}</span>
      <div class="space-y-0.5 text-xs leading-relaxed">
        <div class="font-black st-txt-info">Runden-Tracker &amp; Zusammenspiel mit Kräften</div>
        <p class="t-mut">Bei aktiver Initiative wird dein Runden-Aktionsbudget (<strong class="tabular text-[var(--txt)]">0.6 / 0.4 / 1.0</strong>) automatisch live mitgeführt: Waffen-Trefferwürfe ziehen eine <strong>Hauptaktion (0.6)</strong> ab, Kräfte &amp; Augmente ihre hinterlegte Hauptaktionsart (bei mehreren wählbar). Ist das Budget voll, greift eine weiche Warnung mit 1-Klick-Option für <strong>Beschleunigt</strong> (senkt die Stufe um 1) oder <strong>Ohne Aktionsabzug</strong> (z. B. für <strong>Reaktionen</strong>/<strong>Sofortaktionen</strong> außerhalb des Zuges); zu jeder neuen Runde wird automatisch zurückgesetzt.</p>
      </div>
    </section>
  </div>`;
}

export function renderInfoProgWikiHtml(){
  const trRows=[
    ['Block 1','+5','2 SP','—'],
    ['Block 2','+5','2 SP','—'],
    ['Block 3','+5','3 SP','—'],
    ['Block 4','+5','3 SP','—'],
    ['Block 5','+5','4 SP','—'],
    ['Block 6','+5','4 SP','—']
  ];
  const skRanks=[
    ['Ungelernt','+0'],
    ['Novize','+10'],
    ['Geselle','+15'],
    ['Experte','+20'],
    ['Meister','+30']
  ];
  const skMatrix=[
    ['Marginal','1 SP','+1 SP','+2 SP','+2 SP + 1 MsP','6 SP + 1 MsP'],
    ['Fundamental','2 SP','+2 SP','+3 SP','+3 SP + 1 MsP','10 SP + 1 MsP'],
    ['Grandios','3 SP','+2 SP','+3 SP','+4 SP + 1 MsP','12 SP + 1 MsP']
  ];
  const tierOrder=['basisaktion','marginal','fundamental','exzeptionell','grandios'];
  const tierCardMeta={
    marginal:{ cls:'is-tier-1', badgeCls:'st-tier-marginal', title:'Tier 1 · „Options“-Tier', cost:'1 SP' },
    fundamental:{ cls:'is-tier-2', badgeCls:'st-tier-fundamental', title:'Tier 2 · „Core“-Tier', cost:'2 SP' },
    exzeptionell:{ cls:'is-tier-3', badgeCls:'st-tier-exzeptionell', title:'Tier 3 · „Ace“-Tier', cost:'3 SP' }
  };
  return `<div class="space-y-5">
    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">Sektion 1</span>
          <h3 class="text-sm sm:text-base font-black tracking-tight">Stufenaufstieg &amp; Punkte-Ökonomie</h3>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3 tabular">
        <div class="st-wiki-callout is-info space-y-1.5">
          <div class="text-[11px] font-black uppercase tracking-wider st-txt-info">Erfahrung (EP)</div>
          <div class="text-lg sm:text-xl font-black st-txt-info">100 EP = +1 Stufe</div>
          <p class="text-xs t-mut leading-snug">Überschüssige EP werden beim Stufenaufstieg automatisch in die nächste Stufe übertragen.</p>
        </div>
        <div class="st-wiki-callout is-ok space-y-1.5">
          <div class="text-[11px] font-black uppercase tracking-wider st-txt-ok">Steigerungspunkte (SP)</div>
          <div class="text-lg sm:text-xl font-black st-txt-ok">+5 SP / Stufe</div>
          <p class="text-xs t-mut leading-snug">Jede Charakterstufe gewährt 5 SP — inklusive <strong class="st-txt-ok">Stufe 1 = 5 SP</strong>.</p>
        </div>
        <div class="st-wiki-callout is-warn space-y-1.5">
          <div class="text-[11px] font-black uppercase tracking-wider st-txt-warn">Meisterschaftspunkte (MsP)</div>
          <div class="text-lg sm:text-xl font-black st-txt-warn">+1 MsP alle 10 Stufen</div>
          <p class="text-xs t-mut leading-snug">Wird auf jeder 10. Charakterstufe vergeben (<strong class="st-txt-warn">Stufe 10, 20, 30, …</strong>).</p>
        </div>
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">Sektion 2</span>
          <h3 class="text-sm font-black tracking-tight">Attributs-Training</h3>
        </div>
        <span class="text-[11px] font-bold t-mut">6 aufeinanderfolgende Trainingsblöcke</span>
      </div>
      <div class="st-wiki-callout text-xs leading-relaxed">
        <span class="font-extrabold text-acc">Attributs-Formel:</span> Jedes Attribut setzt sich aus <strong>Volkswert (Standard 20) + Potenzial + Training + Modifikatoren</strong> zusammen.
      </div>
      <div class="st-wiki-card overflow-x-auto">
        <table class="tbl tabular text-xs">
          <thead>
            <tr>
              <th class="text-left">Trainingsblock</th>
              <th class="text-center">Attributs-Bonus</th>
              <th class="text-center">SP-Kosten</th>
              <th class="text-right">MsP-Kosten</th>
            </tr>
          </thead>
          <tbody>
            ${trRows.map(([lbl,bon,sp,msp])=>`<tr>
              <td class="font-extrabold">${lbl}</td>
              <td class="text-center font-black st-txt-ok">${bon}</td>
              <td class="text-center font-bold">${sp}</td>
              <td class="text-right font-black t-mut">${msp}</td>
            </tr>`).join('')}
            <tr class="bg-acc-soft/25 border-t-2 bdr-acc">
              <td class="font-black text-acc">Gesamt (alle 6 Blöcke)</td>
              <td class="text-center font-black st-txt-ok">+30</td>
              <td class="text-center font-black text-acc">18 SP</td>
              <td class="text-right font-black t-mut">—</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">Sektion 3</span>
          <h3 class="text-sm font-black tracking-tight">Fertigkeiten (Ränge, Boni &amp; SP-Kostenmatrix)</h3>
        </div>
      </div>
      <div class="st-wiki-card flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 tabular">
        ${skRanks.map(([rn,rb],i)=>`<span class="px-2.5 py-1 rounded-lg border ${i===4?'st-tone-warn':i===0?'bdr-line bg-[var(--st-subtle)] t-mut':'bdr-acc bg-acc-soft/40 text-acc'} text-xs font-extrabold">${rn} <strong class="${i===4?'st-txt-warn':i===0?'':'st-txt-ok'}">${rb}</strong></span>${i<skRanks.length-1?'<span class="t-mut font-black text-xs">→</span>':''}`).join('')}
      </div>
      <div class="st-wiki-card overflow-x-auto max-w-full min-w-0">
        <table class="tbl tabular text-xs min-w-[540px]">
          <thead>
            <tr>
              <th class="text-left">Kategorie</th>
              <th class="text-center">Novize (+10)</th>
              <th class="text-center">Geselle (+15)</th>
              <th class="text-center">Experte (+20)</th>
              <th class="text-center st-txt-warn">Meister (+30)</th>
              <th class="text-right text-acc">Gesamt bis Meister</th>
            </tr>
          </thead>
          <tbody>
            ${skMatrix.map(([cat,r1,r2,r3,r4,tot])=>`<tr>
              <td class="font-black text-acc">${cat}</td>
              <td class="text-center font-semibold">${r1}</td>
              <td class="text-center font-semibold">${r2}</td>
              <td class="text-center font-semibold">${r3}</td>
              <td class="text-center font-bold st-txt-warn">${r4}</td>
              <td class="text-right font-black st-txt-ok">${tot}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="space-y-3">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="st-wiki-pill">${icon('sparkles','w-3 h-3')}<span>Sektion 4</span></span>
          <h3 class="text-sm sm:text-base font-black tracking-tight">Kräfte-Tiers, Balancing &amp; Augmente</h3>
        </div>
        <span class="text-[11px] font-bold t-mut">Bestimmt SP-Kosten &amp; Spielrolle</span>
      </div>
      <div class="st-wiki-callout text-xs leading-relaxed">
        Jede Kraft gehört zu einem <strong class="text-acc">Tier (Kategorie)</strong>, das die SP-Kosten beim Erwerb bestimmt. Maßgeblich sind vor allem die <strong>Aufgabe der Kraft</strong> für den Charakter sowie ihre Eigenschaften und Einschränkungen — jede Kraft bleibt im Charakterbogen jederzeit frei anpassbar.
      </div>
      <div class="st-wiki-card overflow-x-auto">
        <table class="tbl tabular text-xs">
          <thead>
            <tr>
              <th class="text-left">Tier / Stufe</th>
              <th class="text-center">SP</th>
              <th class="text-center">MsP</th>
              <th class="text-left">Rolle im Spiel</th>
            </tr>
          </thead>
          <tbody>
            ${tierOrder.map(tKey=>{
              const t=PW_TIERS[tKey];
              const badgeCls=PW_TIER_BADGE_CLS[tKey]||'st-tier-basis';
              return `<tr>
                <td><span class="inline-flex items-center gap-1.5"><span class="px-2 py-0.5 rounded-md border text-[11px] font-extrabold ${badgeCls}">${esc(t.tierTag==='Basis'||t.tierTag==='Meister'?t.l:`${t.tierTag} · ${t.l}`)}</span></span></td>
                <td class="text-center font-bold">${t.sp} SP</td>
                <td class="text-center font-black ${t.msp?'st-txt-warn':'t-mut'}">${t.msp?`${t.msp} MsP`:'—'}</td>
                <td class="t-mut">${esc(t.shortDesc)}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>

      <div class="space-y-3">
        ${['marginal','fundamental','exzeptionell'].map(tKey=>{
          const t=PW_TIERS[tKey], m=tierCardMeta[tKey];
          return `<article class="st-wiki-tier-card ${m.cls}">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2 min-w-0">
                <span class="px-2 py-0.5 rounded-md border text-[11px] font-black ${m.badgeCls}">${esc(m.title)}</span>
                <span class="text-xs font-extrabold tabular t-mut">${esc(m.cost)}</span>
              </div>
              <div class="flex flex-wrap items-center gap-1">
                ${(t.traits||[]).map(tr=>`<span class="px-2 py-0.5 rounded-full border bdr-line bg-[var(--st-subtle)] text-[10px] font-bold t-mut">${esc(tr)}</span>`).join('')}
              </div>
            </div>
            <p class="text-xs leading-relaxed">${esc(t.shortDesc)}</p>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 border-t bdr-line">
              <div class="space-y-1">
                <div class="text-[10px] font-extrabold uppercase tracking-wider t-mut">Typische Beispiele</div>
                <ul class="list-disc pl-4 space-y-0.5 text-[11px] t-mut leading-snug">
                  ${(t.examples||[]).map(ex=>`<li>${esc(ex)}</li>`).join('')}
                </ul>
              </div>
              <div class="space-y-1">
                <div class="text-[10px] font-extrabold uppercase tracking-wider text-acc">Balancing-Leitlinie</div>
                <p class="text-[11px] t-mut leading-relaxed">${esc(t.balancing)}</p>
              </div>
            </div>
          </article>`;
        }).join('')}
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="st-wiki-callout is-info space-y-1">
          <div class="font-black text-xs st-txt-info inline-flex items-center gap-1.5">${icon('puzzle','w-3.5 h-3.5')}<span>Augment-Slots pro Kraft</span></div>
          <p class="text-xs t-mut leading-relaxed">Pro Kraft können bis zu <strong class="st-txt-info tabular">3 Augmente</strong> direkt verknüpft werden.</p>
        </div>
        <div class="st-wiki-callout is-warn space-y-1">
          <div class="font-black text-xs st-txt-warn inline-flex items-center gap-1.5">${icon('crown','w-3.5 h-3.5')}<span>MsP-Limit pro Kraft-Gruppe</span></div>
          <p class="text-xs t-mut leading-relaxed">Eine Kraft und ihre verknüpften Augmente dürfen zusammen <strong class="st-txt-warn">maximal 1 MsP</strong> kosten (also höchstens einen <strong>Game Changer</strong> in der gesamten Gruppe).</p>
        </div>
      </div>
    </section>

    <section class="st-wiki-callout is-info flex items-start gap-2.5">
      <span class="st-txt-info shrink-0 mt-0.5">${icon('info','w-4 h-4')}</span>
      <div class="space-y-0.5 text-xs leading-relaxed">
        <div class="font-black st-txt-info">Hinweis zur Steigerungschronik</div>
        <p class="t-mut">Im Tab <strong class="text-acc">„5. Steigerungschronik &amp; Log“</strong> werden alle SP- und MsP-Ausgaben automatisch summiert. Einzelkosten (z. B. für geschenkte Trainings, umgewandelte Kräfte oder Spielleiter-Boni) können dort jederzeit manuell überschrieben werden.</p>
      </div>
    </section>
  </div>`;
}

export function buildInfoGlossaryGridState(rawQuery=UI.glossSearch, rawCat=UI.glossCat){
  const raw=String(rawQuery||''), q=raw.trim().toLowerCase();
  const activeCat=String(rawCat||'all').trim()||'all';
  const normalized=GLOSSARY.map(item=>[item[0]||'',item[1]||'',item[2]||'',item[3]||'Sonstiges']);
  const total=normalized.length;
  const searchMatched=normalized.filter(([a,n,d,c])=>{
    if(!q) return true;
    return (`${a} ${n} ${d} ${c}`).toLowerCase().includes(q);
  });
  const extraAllCats=[...new Set(normalized.map(x=>x[3]).filter(c=>!GLOSSARY_CATS.includes(c)))];
  const allCats=[...GLOSSARY_CATS,...extraAllCats];
  const catCounts={};
  allCats.forEach(c=>{ catCounts[c]=0; });
  searchMatched.forEach(x=>{ catCounts[x[3]]=(catCounts[x[3]]||0)+1; });
  const catValid=activeCat==='all'||allCats.includes(activeCat)?activeCat:'all';
  const filtered=catValid==='all'?searchMatched:searchMatched.filter(x=>x[3]===catValid);
  const catOrder=catValid==='all'?allCats:[catValid];
  const catIcons={
    'Attribute & Sekundärwerte':'heartPulse',
    'Würfel & Kampf':'sword',
    'Aktionen, Zustände & Ressourcen':'zap',
    'Fortschritt & Kräfte':'sparkles'
  };
  const catsHtml=`<button type="button" data-action="gloss-cat" data-cat="all" class="st-gloss-cat-btn ${catValid==='all'?'is-active':''}"><span>Alle</span><span class="tabular opacity-75">${searchMatched.length}</span></button>`
    +allCats.map(c=>`<button type="button" data-action="gloss-cat" data-cat="${esc(c)}" class="st-gloss-cat-btn ${catValid===c?'is-active':''}">${icon(catIcons[c]||'tag','w-3 h-3')}<span>${esc(c)}</span><span class="tabular opacity-75">${catCounts[c]||0}</span></button>`).join('');
  const sectionsHtml=catOrder.map(cat=>{
    const items=filtered.filter(x=>x[3]===cat);
    if(!items.length) return '';
    return `<section class="space-y-2.5">
      <div class="st-wiki-hdr">
        <div class="st-wiki-hdr-main">
          <span class="text-acc inline-flex shrink-0">${icon(catIcons[cat]||'bookOpen','w-3.5 h-3.5')}</span>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-acc">${esc(cat)}</h3>
        </div>
        <span class="text-[11px] font-bold t-mut tabular">${items.length} ${items.length===1?'Begriff':'Begriffe'}</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">${items.map(([a,n,d])=>`<article class="st-gloss-card">
        <span class="st-gloss-abbr">${esc(a)}</span>
        <div class="min-w-0 flex-1 space-y-0.5">
          <div class="font-extrabold text-xs text-[var(--txt)] leading-snug">${esc(n)}</div>
          <p class="text-xs t-mut leading-relaxed">${esc(d)}</p>
        </div>
      </article>`).join('')}</div>
    </section>`;
  }).filter(Boolean).join('');
  const gridHtml=sectionsHtml||`<div class="st-wiki-card border-dashed py-6 px-4 text-center space-y-2">
    <div class="text-xs t-mut">Keine Glossar-Einträge${raw.trim()?` für „${esc(raw.trim())}“`:''}${catValid!=='all'?` in „${esc(catValid)}“`:''} gefunden.</div>
    <button type="button" data-action="gloss-clear" class="btn py-1 px-3 text-xs font-bold">Filter zurücksetzen</button>
  </div>`;
  return {total,count:filtered.length,activeCat:catValid,catsHtml,gridHtml,hasFilter:Boolean(raw.trim()||catValid!=='all')};
}
export function renderInfoGlossaryHtml(){
  const st=buildInfoGlossaryGridState(UI.glossSearch,UI.glossCat);
  return `<div class="space-y-4">
    <div class="st-gloss-toolbar">
      <div class="flex flex-wrap items-center gap-2">
        <div class="st-gloss-search-wrap min-w-[180px]">
          <span class="st-gloss-search-ic">${icon('search','w-3.5 h-3.5')}</span>
          <input type="search" data-gloss-search="1" value="${esc(UI.glossSearch||'')}" placeholder="Glossar durchsuchen…" aria-label="Glossar durchsuchen (Kürzel, Begriff, Regeltext)" class="inp st-gloss-search-inp text-xs py-1.5"/>
          <button id="glossClearBtn" type="button" data-action="gloss-clear" aria-label="Suche & Filter leeren" class="st-gloss-clear ${st.hasFilter?'':'hidden'}">${icon('close','w-3.5 h-3.5')}</button>
        </div>
        <span id="glossCount" class="pill cursor-default text-[11px] py-0.5 px-2.5 tabular shrink-0">${st.count} / ${st.total} Begriffe</span>
      </div>
      <div id="glossCatBar" class="st-gloss-cat-row" role="group" aria-label="Glossar-Kategorien">${st.catsHtml}</div>
    </div>
    <div id="glossGrid" class="space-y-5">${st.gridHtml}</div>
  </div>`;
}
export function updateInfoGlossaryGridDOM(){
  const grid=$('glossGrid'), cnt=$('glossCount'), catBar=$('glossCatBar'), clr=$('glossClearBtn');
  if(!grid&&!cnt&&!catBar) return;
  const st=buildInfoGlossaryGridState(UI.glossSearch,UI.glossCat);
  if(grid) grid.innerHTML=st.gridHtml;
  if(cnt) cnt.textContent=`${st.count} / ${st.total} Begriffe`;
  if(catBar) catBar.innerHTML=st.catsHtml;
  if(clr) clr.classList.toggle('hidden',!st.hasFilter);
}

export function compressImg(file,maxDim,q,cb){
  if(!file) return;
  const rd=new FileReader();
  rd.onload=ev=>{
    const rawUrl=String(ev.target.result||'');
    const rawType=String(file.type||'').toLowerCase();
    const fn=String(file.name||'').toLowerCase();
    const isGif=rawType==='image/gif'||fn.endsWith('.gif');
    const isPng=rawType==='image/png'||fn.endsWith('.png');
    const isJpeg=rawType==='image/jpeg'||rawType==='image/jpg'||/\.jpe?g$/.test(fn);
    const isWebp=rawType==='image/webp'||fn.endsWith('.webp');
    const isSvg=rawType==='image/svg+xml'||fn.endsWith('.svg');
    if(isSvg){
      const cleanSvgUrl=sanitizeSvgDataUrl(rawUrl);
      if(!cleanSvgUrl){
        toast('⚠️ SVG-Datei ist ungültig oder enthält nicht erlaubte Elemente/Skripte.');
        cb('');
        return;
      }
      const im=new Image();
      im.onload=()=>{
        let w=im.width||maxDim||256, h=im.height||maxDim||256;
        const lim=Math.max(64,Math.min(maxDim||512,1024));
        if(w>lim||h>lim){
          if(w>h){h=Math.max(1,Math.round(h*lim/w));w=lim;}
          else{w=Math.max(1,Math.round(w*lim/h));h=lim;}
        }
        try{
          const cv=document.createElement('canvas');
          cv.width=w; cv.height=h;
          const ctx=cv.getContext('2d');
          ctx.clearRect(0,0,w,h);
          ctx.drawImage(im,0,0,w,h);
          const png=cv.toDataURL('image/png');
          if(png&&png.startsWith('data:image/png;base64,')){ cb(png); return; }
        }catch{}
        cb(cleanSvgUrl);
      };
      im.onerror=()=>cb(file.size<=512*1024?cleanSvgUrl:'');
      im.src=cleanSvgUrl;
      return;
    }
    if(isGif&&file.size<=2*1024*1024){
      const safeGif=safeImgUrl(rawUrl);
      cb(safeGif);
      return;
    }
    const im=new Image();
    im.onload=()=>{
      let w=im.width||1,h=im.height||1;
      const needsResize=w>maxDim||h>maxDim;
      if(!needsResize&&(isPng||isJpeg||isWebp)&&file.size<=1200*1024){
        const safeRaw=safeImgUrl(rawUrl);
        if(safeRaw){ cb(safeRaw); return; }
      }
      if(needsResize){
        if(w>h){h=Math.max(1,Math.round(h*maxDim/w));w=maxDim;}
        else{w=Math.max(1,Math.round(w*maxDim/h));h=maxDim;}
      }
      const cv=document.createElement('canvas');
      cv.width=w;cv.height=h;
      const ctx=cv.getContext('2d');
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(im,0,0,w,h);
      const targetMime=isPng?'image/png':(isJpeg?'image/jpeg':(isWebp?'image/webp':'image/png'));
      let out=targetMime==='image/png'?cv.toDataURL('image/png'):cv.toDataURL(targetMime,q);
      if(!out.startsWith('data:image/')) out=cv.toDataURL('image/jpeg',q);
      cb(out);
    };
    im.onerror=()=>{
      toast('⚠️ Bilddatei konnte nicht sicher verarbeitet werden.');
      cb('');
    };
    im.src=rawUrl;
  };
  rd.readAsDataURL(file);
}
export function compressIconImg(file, maxDim = 128, q = 0.86, cb){
  if(!file) return;
  const rd=new FileReader();
  rd.onload=ev=>{
    const rawUrl=String(ev.target.result||'');
    const rawType=String(file.type||'').toLowerCase();
    const fn=String(file.name||'').toLowerCase();
    const isSvg=rawType==='image/svg+xml'||fn.endsWith('.svg');
    if(isSvg){
      const cleanSvgUrl=sanitizeSvgDataUrl(rawUrl);
      if(!cleanSvgUrl){
        toast('⚠️ SVG-Datei ist ungültig oder enthält nicht erlaubte Elemente/Skripte.');
        cb('');
        return;
      }
      if(cleanSvgUrl.length<=48*1024 && file.size<=32768){
        cb(cleanSvgUrl);
        return;
      }
      const im=new Image();
      im.onload=()=>{
        let w=im.width||maxDim, h=im.height||maxDim;
        if(w>maxDim||h>maxDim){
          if(w>h){h=Math.max(1,Math.round(h*maxDim/w));w=maxDim;}
          else{w=Math.max(1,Math.round(w*maxDim/h));h=maxDim;}
        }
        try{
          const cv=document.createElement('canvas');
          cv.width=w; cv.height=h;
          const ctx=cv.getContext('2d');
          ctx.clearRect(0,0,w,h);
          ctx.drawImage(im,0,0,w,h);
          let out=cv.toDataURL('image/webp',q);
          if(!out.startsWith('data:image/webp')) out=cv.toDataURL('image/png');
          cb(out);
        }catch{
          cb(cleanSvgUrl);
        }
      };
      im.onerror=()=>cb('');
      im.src=cleanSvgUrl;
      return;
    }
    const im=new Image();
    im.onload=()=>{
      let w=im.width||1, h=im.height||1;
      if(w>maxDim||h>maxDim){
        if(w>h){h=Math.max(1,Math.round(h*maxDim/w));w=maxDim;}
        else{w=Math.max(1,Math.round(w*maxDim/h));h=maxDim;}
      }
      const cv=document.createElement('canvas');
      cv.width=w; cv.height=h;
      const ctx=cv.getContext('2d');
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(im,0,0,w,h);
      let out=cv.toDataURL('image/webp',q);
      if(!out.startsWith('data:image/webp')) out=cv.toDataURL('image/png');
      cb(out);
    };
    im.onerror=()=>cb('');
    im.src=rawUrl;
  };
  rd.readAsDataURL(file);
}

export function handleAdminIconFileUpload(file, ikey){
  if(!canManageIconsOrMarkers()){toast('🔒 Nur Spielleiter und Admin können Standard-Icons ändern.');return;}
  const key=String(ikey||'').trim();
  if(!key||!SYSTEM_ICON_DEFS.some(d=>d.key===key)) return;
  if(!file) return;
  const isImg=Boolean((file.type&&/^image\//i.test(file.type))||/\.(png|webp|svg|jpe?g|gif)$/i.test(file.name||''));
  if(!isImg){toast('⚠️ Bitte eine gültige Bilddatei (PNG, WebP, SVG, JPG, GIF) wählen.');return;}
  compressIconImg(file,128,0.86,url=>{
    if(!url){toast('⚠️ Bild konnte nicht verarbeitet werden.');return;}
    const next={...(CUSTOM_ICONS.icons||{}),[key]:url};
    UI.confirmResetAllIcons=false;
    saveCustomIconsToServer(next,'🎨 Custom-Icon auf dem Server gespeichert!');
  });
}
export function handleTokenMarkerFilesUpload(fileList){
  if(!canManageIconsOrMarkers()){toast('🔒 Nur Spielleiter und Admin können Karten-Markierungen importieren.');return;}
  const files=Array.from(fileList||[]).filter(f=>f&&((f.type&&/^image\//i.test(f.type))||/\.(png|webp|svg|jpe?g|gif)$/i.test(f.name||'')));
  if(!files.length){toast('⚠️ Bitte gültige Bilddateien (PNG, WebP, SVG, JPG, GIF) wählen.');return;}
  const existing=Array.isArray(TOKEN_MARKERS?.items)?[...TOKEN_MARKERS.items]:[];
  const slotsLeft=Math.max(0,120-existing.length);
  if(slotsLeft<=0){toast('⚠️ Maximum von 120 Karten-Markierungen erreicht.');return;}
  const toProcess=files.slice(0,slotsLeft);
  const owner=CLOUD.isAdmin?'':String(CLOUD.currentUser||'').trim();
  const scope=CLOUD.isAdmin||!owner?'global':'gm';
  let done=0;
  const added=[];
  toProcess.forEach(file=>{
    const baseName=String(file.name||'').replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim().slice(0,40);
    compressIconImg(file,128,0.86,url=>{
      if(url){
        added.push({
          id:'tm_'+uid(),
          name:baseName||'Symbol',
          url,
          owner,
          scope,
          createdAt:stamp()
        });
      }
      done++;
      if(done>=toProcess.length){
        if(!added.length){toast('⚠️ Bilder konnten nicht verarbeitet werden.');return;}
        const next=[...existing,...added];
        saveTokenMarkersToServer(next,`🏷️ ${added.length} ${added.length===1?'Markierung':'Markierungen'} importiert!`);
      }
    });
  });
}

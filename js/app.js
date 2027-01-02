import {
  FEEDBACK_CACHE_KEY, DEF_WEAPON_TAGS, DEF_ARMOR_TAGS, ATTRS, DEF_ATTR_COLS, ATTR_GROUPS, STATUS_DEFS, CUSTOM_STATUS_TEMPLATES, DEF_SEC_COLS, DEF_MAIN_ARTS, DEF_ACTION_SUBS, DEF_PW_TAGS, DEF_USERES, DEF_DMG_TYPES, DEF_MLP_DMG_TYPES, TR_DEFS, SK_RANKS, PW_TIERS, DEF_HZ, TABS, BIO_FIELDS, CRIT_SEQ, DEFAULT_PALETTE_ID, WEAPON_SUBTYPES, DEF_EQ_SEC_ORDER, DEF_CHR_SEC_ORDER, DICE_DEF, WIN_DEFAULTS, STUDIO_DOCK_DEFAULT_W, DEF_FB_FOLDERS, POWER_PACK_SCHEMA, DUAL_COL_TARGETS, DEFAULT_TOKEN_MARKERS
} from './constants.js';
import {
  $, uid, stamp, esc, clone, toInt, toFlt, fmtN, fmtSign, isHex, sortAlpha, stripHtml, cleanInlineStyles, sortTagDefs, canSetSecParent, sanitizeSecHierarchy, safeStorageSet, warnCatch, setPageFavicon, syncBetaDocumentTitle
} from './utils.js';
import {
   registerHooks, hooks
} from './ui-hooks.js';
import {
  resetCloudRuntimeState, resetNewCharDraft, getNewCharImportItems, syncNewCharImportLegacyFields, validateImportedCharacterJson, findDuplicateCharacterName, syncPwUseCostsLegacy, normIniDir, cycleIniDir, makeDefaultStatusEffects, makeWoundEntry, defaultState, setS, setD, clearDiceLogs, syncBodyScrollLock, positionFloatingMenu, openCtxMenu, closeCtxMenu, closePwDropdown, repositionOpenPwMenus, hydrateWinPrefs, saveWinPref, clearWinPref, applyWinFrame, bringWinToFront, cancelWinAnim, animateWinTransition, isWinOccluded, setPwMode, setPwReadWidth, normalizeCampaigns, normalizeEnemyMeta, getUserBgLocalKey, getCampaigns, getActiveCampaigns, getAccessibleCampaigns, setUserCampaignOrder, resetUserCampaignOrder, setActiveCampaign, canManageCampaign, canManageIconsOrMarkers, canDeleteTokenMarker, canClearLiveDice, getCreatableCampaigns, isEnemySheet, getEnemyMeta, canManageEnemySheet, canViewEnemySheet, ensureAllRegistryUsers, findUserKeyByName, findUserKeyById, getUserAvatar, canViewUserProfile, saveRegistryLocal, saveSecretRollsLocal, getActiveLiveCampaignId, captureScrollState, restoreScrollState, toast, triggerNiceEasterEgg, logChron, mergeLoaded, saveLastActiveTab, save, flushPendingSave, saveSoon, load, flushThemePrefsSync, cancelThemePrefsSync, applySessionTheme, persistCurrentThemeChange, syncPalDraftFromSlot, applyTheme, CUSTOM_ICONS, TOKEN_MARKERS, findMainArt, getPwMainArts, findActionSub, isReservedPwTerm, getWeaponSubtype, isWeaponMassiv, isArmorShield, isWeaponBlockable, getShieldBlockZones, syncItemBlockZones, normDmgType, normDmgPool, normActionRoll, getPowerRollAt, setPowerRollAt, findStatusDef, getAllStatusDefs, getStatusSpecKeys, getStatusSpecStacksForKey, getConflictingStatusKeysForSpec, pickFirstNonConflictingStatusKey, normStatusSpec, normXferEntry, normCustomStatusDef, normCustomStatusModule, normArmorTagMod, normArmorTagDef, getSheetDmgTypeList, getSheetMlpDmgTypeList, makeWeapon, makeAmmo, makeArmor, makeInvItem, makeEqSecMeta, makeChrSecMeta, makeSection, makeSkSection, makeInvSection, makePower, makeAugment, syncEquipmentToInventory, stepInvQtyValue, getBaseFormAttributes, S, D, CN, LD, INI, FBW, DOCK, saveDockPrefs, clampDockWidth, isDockTool, isToolDockedInStudio, DUEL, COMBAT, isMobileLayout, CTX_MENU, getWinState, hasSavedWinPref, savedEffRanges, savedPwRanges, lastPwFieldById, pwQuickKey, UI, LIVE_TAB_ID, PATCHNOTES, FEEDBACK, CLOUD, CLOUD_SYNC, PWLIB, getCharOwner, getCharCampaignId, canManageChar, getEditStyleSlot
} from './state.js';
import {
  getStatusEffValues, formatPwUseCosts, getReservablePwCosts, getEffectivePoolCap, getPwBuilderToken, parseStatusTokens, getAllParsedEffectChips, invalidateModsCache, calcActiveMods, buildAttrTip, buildSecTip, getMentalArmorSummary, getZoneGrpSummary, syncCresRenameInTokens, syncSkillRenameInTokens, purgeExtraSecFromPowers, calcAutoSkCost, findDuplicatePwEntry, makeUniquePwName, updatePwNameDupHint, enforceUniquePwName, collectPowerPackExistingMatches, buildPowerExportPack, downloadPowerPackJson, resolveLibraryAugmentParentName, getSuggestedAugmentsForPower, importPowerPackIntoSheet, getTrCost, performSimpleRest, performFullRest, withPoolSync, linkAugToPower, unlinkAugFromPower, calcPwCost, calcSkCost, calcProg, getWeaponRollMeta, getShieldRollMeta, getSheetBlockOptions, getEquippedWeaponsForSkill, getEquippedShieldsForSkill, formatBlockModShort, getWeaponDualWieldInfo, getDualWieldPair, getHandAllocationInfo, getTagDesc, cresName, makeExtraSec, getExtraSecName, getResLabel, escReStr, getAttrCol, getSecCol, getAttrTot, getLpBase, getLpMax, getMlpBase, getMlpMax, getLpRegenAuto, getMlpRegenAuto, hasLpRegenOvr, hasMlpRegenOvr, getLpRegen, getMlpRegen, getIniBase, getIniTot, getApBase, getApMax, getMapBase, getMapMax, getCresBase, getCresMax, getExtraSecBase, getExtraSecMax, resolveSecFormula, previewSecFormula, isApScaling, isMapScaling, getBstAuto, hasBstOvr, getBstBase, getEffBst, getSkAutoBonus, hasSkBonusOvr, getSkBonus, findPwItem, findEqItem, getLinkedAugs, getValidPwSecId, getDefaultHitZoneSize, resolvePowerActionSkill, evalEqStatVal, buildEqDynFormulaSpec, getDynPresetSelectVal
} from './calc.js';
import {
  updateLobbyLiveDiceDOM, initLiveDiceChannel, stopLiveDiceChannel, stopSheetPresence, resetRegistrySyncCooldown, downloadAdminCloudBackup, scanOrphanedCampaignsCloud, recoverOrphanedCampaignsCloud, listRegistrySnapshotsCloud, createRegistrySnapshotCloud, restoreRegistrySnapshotCloud, publishLiveRoll, revealSecretRoll, publishLiveCampNote, clearLiveDiceFeed, syncCloudRegistry, renameUserAccount, addCampaignAllowedUser, removeCampaignAllowedUser, archiveCampaignById, restoreCampaignById, deleteCampaignById, toggleGlobalGMTag, addCampaignMainGM, removeCampaignMainGM, kickCharFromCampaign, duplicateCharacterSheet, exportCloudCharacterJson, getCampaignSharedPages, extractPublicPages, upsertPublicNoteEntry, fetchLobbyList, fetchForeignCharacterSheet, canWriteCurrentSheetToCloud, resetCloudSyncState, updateCloudSyncStatusDOM, scheduleCloudSync, pushToCloud, flushCloudSyncNow, flushBeforeCharacterSwitch, cancelPendingSheetLoad, loadCloudCharacter, createNewUserCharacter, importMultipleUserCharacters, updateCloudCharacterMeta, fetchTrashedCharacters, fetchArchivedCharacters, archiveCloudCharacter, unarchiveCloudCharacter, publishCharLobbyChange, deleteCloudCharacter, restoreTrashedCharacter, permanentDeleteTrashedCharacter, emptyTrashedCharacters, updateEnemyCategory, createEnemyFolder, renameEnemyFolder, deleteEnemyFolder, moveEnemyToFolder, createNewEnemyOrTemplate, toggleEnemyActiveStatus, toggleEnemyDiceVisibility, hideAllEnemiesInCampaignDice, toggleEnemyArchived, cloneEnemyToCampaign, stripLibraryPackMeta, getAllLibraryPacks, fetchPowerLibrary, publishPackToCloudLibrary, deletePackFromCloudLibrary, parsePatchnoteTsMs, getNewestPatchnoteId, isPatchnoteCollapsed, normalizePatchnoteEntry, fetchPatchnotes, savePatchnotesToServer, fetchFeedback, saveFeedbackStore, loadCustomIconsCache, fetchCustomIcons, saveCustomIconsToServer, loadTokenMarkersCache, fetchTokenMarkers, saveTokenMarkersToServer, seedDefaultTokenMarkers, broadcastSheetStatuses, broadcastSheetResources, loadNotifSeen, saveNotifSeen, markNotifRead, markAllNotifsRead, updateNotifBadges, refreshUserNotificationsBg, fetchAndSyncBasisPowers, canUseSecretRolls, isSecretRollActive, toggleSheetPresenceDetails, getCloudEndpoint, sendLiveBroadcast, verifySessionBeforeExpire, fetchAuthSession, authLogin, authVerify2fa, authTotpSetupStart, authTotpSetupConfirm, authTotpDisable, authRegenerateBackupCodes, authAdminReset2fa, authRegister, authLogout, authChangePassword, authAdminResetPassword, authSetCoAdmin, authSetInviteCode, authSetLiveRelay, authEmergencyRecovery, authAdminDeleteUser
} from './cloud.js';
import {
  renderHomeHtml, startAccountPresence, flushAccountPresence, moveOwnChar, isCharLobbyVisible, setCharLobbyVisibility, toggleCharLobby, toggleCharStats,
  resetPlayTime, resetCharStats, resetAllOwnStats, takeStatConfirm, exportOwnAccount,
  noteRollStats, noteDamageDealt, noteDamageTaken, noteCharRest
} from './account.js';
import {
  getActiveDiceCampaignId, resetDiceToLobbyNeutral, exitLobbyNeutralDice, ensureLobbyNeutralDiceOnOpen, applyDiceAutoAdvDis, calcThreshold, openWeaponRoll, openShieldRoll, openPowerRoll, openStatusShakeOffRoll, selectDiceWeapon, selectDicePower, syncDiceFromSheet, buildAdvDisInnerHtml, renderDice, renderLiveDice, rollW100, rollShieldBlockZone, renderBlockFollowUpBox, executeBlockFollowUpRoll, executeDualWieldBothRolls, focusDualWieldOutcome, executeDiceRoll, executeAllPowerTests, rollCustomDice, spendLeidenschaftOnRoll, getCSkVal, getDSkVal, getEffC, getEffD, isLobbyNeutralDice, calcEgMultiplier, buildThresholdInnerHtml, refreshMultiOppThresholdBadges, applyPowerOppDefPreset, getEffectiveDicePower, activateVsCharMode, selectDiceOpponent, createOppConfigSnapshot, getDualHandOppConfig, setDualHandOppField, resolveOpponentComparison, resolveDiceAimInfo, getCampaignOpponents, getSelectedMultiOppIds, getMultiOppConfig, ensureMultiOppConfig, updateMultiOppConfig, setAllMultiOppConfigs, resetMultiOppConfigs
} from './dice.js';
import {
  renderDuelBanner
} from './duel.js';
import {
  normCombatPool, initCombatFromRoll, initCombatFromDualWieldRoll, resetCombatState, mutateCombatHit, addParallelPoolToCombatHit, rollCombatHitZone, rollAllCombatHitZones, rollCombatSubHitZone, publishCombatDamageToFeed, publishAllCombatDamageToFeed, renderCombatDamageBox, sendCombatDamageOffer, sendCombinedCombatDamageOffer, applyCombatDamageDirectly, applyCombinedCombatDamageDirectly, applyCombatStatusesDirectly, rollCombatHitSaveTest, spendCombatAmmo, handleCombatLiveEvent, acceptCombatDamageOffer, declineCombatDamageOffer, resolveCombatTargetSheet, resolveBlockZoneForTarget, applyBlockItemZoneToHit
} from './combat.js';
import {
  ensureWeaponMagCfg, purgeDeletedAmmoFromMagazines, toggleWeaponMagazines, toggleWeaponMagAutoSync, setWeaponMagDefaultCap, setWeaponMagCount, addWeaponMagazine, deleteWeaponMagazine, selectWeaponActiveMag, reloadWeaponMagazine, fireWeaponMagazineShot, stepMagazineCount, fillMagazine, fillAllWeaponMagazines, emptyMagazine, syncWeaponAmmoExactFromMags, clearMagSlotOverrides, openMagDefaultAmmoPicker, openMagSlotAmmoPicker, syncAmmoTotalsFromMagazines
} from './magazines.js';
import {
  getActiveInitiativeCampaignId, getCampaignInitiative, toggleCampaignInitiativeActive, loadCampaignHeroesIntoInitiative, addCharacterOrEnemyToInitiative, addAllCampaignEnemiesToInitiative, openInitiativePopout, addCustomInitiativeEntry, openInitiativeAddEnemyPicker, refreshAllInitiativeEntries, stepInitiativeTurn, setInitiativeActiveEntry, resetInitiativeRound, toggleInitiativeEntryHidden, removeInitiativeEntry, clearInitiativeEntries, syncOwnCharToInitiative, handleInitiativeLiveEvent, renderInitiativeWindow, updateInitiativeUI
} from './initiative.js';
import { listFxRequests, toggleIniExpand, focusPhaseEnd, toggleInitiativeEntryActionSlot } from './initiative.js';
import {
  applyRtfCommand, syncPatchnoteAutogrowBox, autoSizeAllTextareas, ensureCampNotesStructure, syncPublicNotesAfterChange, renderCampNotes, getCaretRangeAtPoint, syncPwFieldCursorState, saveEffRangeIfActive, insertTokenAtCursor, placeCaretAtStart, indentRtfLi, outdentRtfLi, RTF_STATE, getOrderedCampNoteFolders
} from './notes.js';
import {
  isTab1SecCollapsed, tplAttributes, modChip, isTab1PhoneDefault
} from './tabs/attributes.js';
import {
  buildSkRollBtnMeta, openSkMenu, openSkSecMenu, buildSkMobRankBtnMeta, buildSkMobCostPillMeta, openSkRankMenu, tplSkills, upsertSkill
} from './tabs/skills.js';
import {
  buildTokBarInnerHtml, updatePwDynPreviewDOM, refreshTab3DynamicDOM, updatePwBuilderChipDOM, movePwSecOrder, movePwOrder, moveAugOrder, openPwCardMenu, openPwSecMenu, tplPowers, addCustomPwTagFromInput, addCustomDmgTypeFromPwInput, formatPowersAsPlainText
} from './tabs/powers.js';
import {
  buildPwCatPillsHtml, openChrSecMenu, openChrPwMenu, tplChronicle, applyEp
} from './tabs/chronicle.js';
import {
  syncLinkedInvDOM, syncLinkedAmmoDOM, syncInvSecNameDOM, addEqTagToItem, openAddWeaponMenu, openAddArmorMenu, openEqTagPicker, openEqModPicker, openWpTypePicker, openWpAttrPicker, openWpSkillPicker, openWpAmmoPicker, openShieldAttrPicker, openShieldSkillPicker, openArZonePicker, openInvSecPicker, isTab5EquipNotesCollapsed, isTab5BioGalleryCollapsed, isTab5BioFieldCollapsed, openEqItemMenu, openEqSecMenu, openInvSecMenu, refreshInventoryExplorerDOM, tplEquipment, parseEqDynPresetFromVal, getArmorDynTargetRawVal
} from './tabs/equipment.js';
import {
  icon
} from './icons.js';
import {
  openLobbyCharMenu, openLobbyCharCampPicker, openLobbyCharOwnerPicker, openEnemyCampaignPicker, openGmTemplateAddPicker, openLobbyEnemyMenu, tplLobbyScreen, renderCampaignDrawerMountHtml, refreshLobbyCharsGridDOM, refreshGmEnemiesGridDOM, refreshTemplatesGridDOM
} from './lobby.js';
import {
  beginDeploy, finishDeploy, needsDeployPrompt, calcPowerOverdraftPlan, renderOverdraftBannerHtml, getFxPromptConfirmMeta, acceptFxRequest, declineFxRequest, renderFxPromptHtml, notePwBaseline, flushPwEditLog, endActiveFx, pushFxToIni, getActiveXferList, applyResourceRestoreLocal, restoreBurned, applyTimedSelfStatuses, detachStatusTimer, setManualStatusTimer, durLabel, acceptStatusOffer, declineStatusOffer, buildStatusOfferPayloadEntry, tickSheet, runCustomStatusTriggersManual, campaignTargets
} from './fx.js';
import {
  openUserProfile, ensureProfileModalAccess, closeActiveModal, resetTotpUi, renderFbAdminWin, buildHdrPillsHtml, openEnemyBannerMenu, openSheetCtxMenu, openLobbyCtxMenu, renderHeader, formatPwLibImportToast, refreshPwLibFooterDOM, refreshPwLibListDOM, clearPwLibSelection, buildAdminDraftPack, getImgMenuContext, openImgMenu, applyImgUrlForContext, applyImgFileForCurrentTarget, removeImgForCurrentTarget, openAdminPanel, renderModal, refreshAdminCharsListDOM, updateInfoGlossaryGridDOM, compressImg, handleAdminIconFileUpload, handleTokenMarkerFilesUpload, getColTargetObj, openDualColorModal
} from './modals.js';
import {
  ensureWikiLoaded, resetWikiCacheOnLogout
} from './wiki.js';
import {
  OPTIONAL_STATUS_KEYS, getEnabledOptionalStatusKeys, setOptionalStatusEnabled, syncActiveFormSnapshot
} from './state.js';
import {
  getTabLayout, toggleWidgetMode, setAllTabWidgetsMode, setWidgetVisible, openWidgetGearMenu, openWidgetSheetMenu, openWidgetCatalogMenu, openDashboardPinPicker, toggleWidgetCollapsed, toggleDashboardGroupEntryExpanded, openDashboardGroupRowMenu, renameDashboardGroup, resetTabLayout, isWgDragging, handleWgDragStart, handleWgDragOver, handleWgDrop, handleWgDragEnd, handleWgDragPointerDown, handleWgResizePointerDown, toggleGridVisible, handleWgGridSliderInput, syncSectionOrderToLayout, syncDynamicTrackRows, toggleLayoutEditMode, setLayoutEditMode
} from './widgets.js';
import {
  ensureSheetFormsReady, switchCharacterForm, toggleFormsEnabled, setFormSecTransferMode, createCharacterForm, duplicateCharacterForm, deleteCharacterForm, moveCharacterForm, setFormSeparateField, setFormUseOwnTheme, setFormPalette, setFormDarkMode, setFormUseOwnAvatar, openPowerFormsMenu
} from './forms.js';
import { syncSheetRoom, stopSheetRoom, onSheetRoomEvent, onSheetEdited, sheetRoomIsActive } from './sheet-room.js';
import { renderSidebar, toggleSidebarCollapsed, openMobileNav, closeMobileNav } from './shell.js';
import {
  renderStudioDock, openDockTool, toggleDockTool, closeStudioDock, toggleStudioDock, undockTool, redockTool, syncDockOnToolOpen, syncDockOnToolClose, getMaxStudioDockWidth
} from './dock.js';

function resolveStatusSpecHost(owner, id){
  if(owner==='power'||owner==='augment'){
    const it=findPwItem(owner,id);
    if(!it) return null;
    if(!Array.isArray(it.fxStatusSpecs)) it.fxStatusSpecs=[];
    return { item:it, list:it.fxStatusSpecs };
  }
  if(owner==='weapon'){
    const w=(S.weapons||[]).find(x=>x.id===id);
    if(!w) return null;
    if(!Array.isArray(w.inflictStatuses)) w.inflictStatuses=[];
    return { item:w, list:w.inflictStatuses };
  }
  if(owner==='armor'){
    const a=(S.armors||[]).find(x=>x.id===id);
    if(!a) return null;
    if(!Array.isArray(a.inflictStatuses)) a.inflictStatuses=[];
    return { item:a, list:a.inflictStatuses };
  }
  if(owner==='ammo'){
    const am=(S.ammos||[]).find(x=>x.id===id);
    if(!am) return null;
    if(!Array.isArray(am.inflictStatuses)) am.inflictStatuses=[];
    return { item:am, list:am.inflictStatuses };
  }
  return null;
}

let dragPwId=null, dragAugId=null, dragSecId=null, dragSkSecId=null, dragSkId=null, dragChrPw=null, dragChrSec=null, dragEqSec=null, dragEqItem=null, dragInvSecId=null, dragInvItemId=null, dragCampId=null, dragCnPageId=null, dragCnFolderId=null, dragTokenMarkerId=null, dragEnemyId=null, dragEnemyScope='', dragStatusKey=null, dragToken='';
let dragMouseY=null, dragScrollRaf=null;
{
  const _initIconsCache=loadCustomIconsCache();
  if(_initIconsCache){
    CUSTOM_ICONS.icons=_initIconsCache.icons;
    if(_initIconsCache.lastLoadedTs) CUSTOM_ICONS.lastLoadedTs=_initIconsCache.lastLoadedTs;
  }
  const _initMarkersCache=loadTokenMarkersCache();
  if(_initMarkersCache){
    TOKEN_MARKERS.items=_initMarkersCache.items;
    TOKEN_MARKERS.defaultsSeeded=Boolean(_initMarkersCache.defaultsSeeded);
    if(_initMarkersCache.lastLoadedTs) TOKEN_MARKERS.lastLoadedTs=_initMarkersCache.lastLoadedTs;
  }else{
    TOKEN_MARKERS.items=seedDefaultTokenMarkers([],false);
    TOKEN_MARKERS.defaultsSeeded=false;
  }
}
const RO_SEARCH_SEL = '[data-ro-allow], #inpPwSearch, #inpSkSearch, #inpInvSearch, #inpChronSearch, [data-pw-search], [data-sk-search], [data-inv-search], [data-chron-search], input[type="search"]';
const READONLY_SHEET_ACTIONS = new Set([
  // Navigation & Shell
  'switch-tab', 'toggle-mobile-nav', 'close-mobile-nav', 'toggle-mobile-hdr', 'toggle-sidebar',
  'open-home', 'open-lobby', 'sidebar-open-campaign', 'sidebar-open-npc-lib', 'sidebar-new-campaign',
  'open-account-stats', 'open-info', 'open-privacy', 'open-settings', 'toggle-dark', 'open-admin-panel',
  'open-user-profile', 'user-logout', 'user-logout-all', 'toggle-pass-vis', 'auth-mode-login', 'auth-mode-register', 'auth-mfa-back', 'auth-mfa-toggle-backup', 'open-emergency-recovery', 'admin-add-coadmin', 'admin-remove-coadmin', 'admin-gen-invite-code', 'admin-copy-invite-code', 'admin-download-backup', 'admin-scan-orphans', 'admin-recover-orphans', 'admin-refresh-snapshots', 'admin-create-snapshot', 'admin-restore-snapshot-ask', 'admin-restore-snapshot-cancel', 'admin-restore-snapshot-confirm', 'admin-rotate-live-topic', 'admin-toggle-live-relay', 'admin-refresh-all-chars', 'admin-refresh-trash', 'admin-restore-trash', 'admin-ask-perm-del-trash', 'admin-cancel-perm-del-trash', 'admin-confirm-perm-del-trash', 'admin-ask-empty-trash', 'admin-cancel-empty-trash', 'admin-confirm-empty-trash', 'admin-char-filter-status', 'admin-char-filter-type', 'admin-toggle-char-lobby', 'admin-pick-char-camp', 'admin-pick-char-owner', 'admin-archive-char', 'admin-unarchive-char', 'admin-unarchive-char-home', 'admin-trash-char-ask', 'admin-trash-char-cancel', 'admin-trash-char-confirm', 'admin-return-panel', 'copy-temp-pw', 'totp-setup-start', 'totp-setup-cancel', 'totp-copy-secret', 'totp-copy-backups', 'totp-download-backups', 'totp-backup-done', 'totp-open-regen', 'totp-open-disable', 'totp-flow-cancel', 'admin-open-own-2fa', 'admin-reset-2fa-ask', 'admin-reset-2fa-confirm', 'admin-reset-2fa-cancel', 'open-sheet-ctx-menu', 'open-notifs', 'notifs-tab', 'open-feedback',
  'toggle-sheet-presence', 'open-lobby-ctx-menu', 'open-enemy-banner-menu',
  // View-Banner & Teilen
  'cloud-reload-view', 'cloud-adopt-copy', 'cloud-exit-view', 'cloud-edit-char', 'cloud-view-char', 'copy-char-link',
  // Dock & Werkzeuge
  'toggle-dice', 'toggle-livedice', 'toggle-cnotes', 'toggle-ini', 'dock-select-tab',
  'toggle-studio-dock', 'close-studio-dock', 'dock-undock', 'dock-redock', 'win-maximize',
  'win-float', 'win-reset', 'close-cnotes', 'toggle-cn-toc', 'sel-cn-page', 'prev-cn-page',
  'next-cn-page', 'toggle-cnfolder-collapse',
  // Reines Auf-/Zuklappen, Filtern, Springen, Export & Bild-Vorschau
  'toggle-status-sec', 'toggle-status-ext', 'toggle-t1-sec', 'toggle-attr-pair',
  'toggle-inv-edit-exp', 'toggle-inv-inspect', 'wg-toggle-collapse', 'toggle-dash-grp-row',
  'jump-to-power', 'jump-to-skill', 'toggle-pw-show-all-forms',
  'toggle-pw-collapse', 'toggle-sec-collapse', 'toggle-sksec-collapse', 'toggle-sk-mob-exp',
  'toggle-chrsec-collapse', 'toggle-tr-grp', 'toggle-all-tr-grp', 'toggle-eqsec-collapse',
  'toggle-eqitem-collapse', 'toggle-invsec-collapse', 'toggle-t5-sec', 'toggle-t5-bio',
  'toggle-pw-filter', 'toggle-pw-filter-mode', 'toggle-pw-filter-linked', 'toggle-pw-filter-opt',
  'toggle-pw-dd', 'pw-filter-type', 'pw-filter-art', 'pw-filter-sub', 'pw-filter-tier',
  'pw-filter-tag', 'pw-filter-reset', 'pw-filter-toggle', 'sk-filter-attr', 'sk-filter-reset',
  'chron-filter', 'pick-avatar', 'pick-bio-img', 'pick-item-img',
  'open-pw-text-export', 'export-json', 'export-cloud-char', 'copy-pw-text-export', 'download-pw-text-export',
  'close-modal', 'close-modal-bg', 'reload-page'
]);
function isSheetReadOnlyNow(){
  return Boolean(CLOUD.viewingRemote && UI.sheetLoaded && !UI.inLobby && !UI.inHome && !UI.mapOpen);
}
function isInsideSheetSurface(el){
  return Boolean(el && el.closest && el.closest('#mainMount, #hdrMount, #notesMount'));
}
function isRoAllowedControl(el){
  if(!el || !el.matches) return false;
  return el.matches(RO_SEARCH_SEL);
}
function applySheetReadOnlyLock(){
  const ro = isSheetReadOnlyNow();
  if(typeof document === 'undefined') return;
  document.body.classList.toggle('st-sheet-readonly', ro);
  if(!ro) return;
  ['hdrMount', 'mainMount', 'notesMount'].forEach(id => {
    const root = $(id);
    if(!root) return;
    root.querySelectorAll('input, textarea, select').forEach(ctrl => {
      if(isRoAllowedControl(ctrl)) return;
      ctrl.disabled = true;
      if(ctrl.tagName === 'INPUT' || ctrl.tagName === 'TEXTAREA') ctrl.readOnly = true;
    });
    root.querySelectorAll('[contenteditable="true"]').forEach(ce => {
      ce.setAttribute('contenteditable', 'false');
    });
    root.querySelectorAll('[draggable="true"]').forEach(dr => {
      dr.setAttribute('draggable', 'false');
    });
    root.querySelectorAll('[data-rtf-toolbar]').forEach(tb => {
      tb.hidden = true;
    });
  });
}
function renderMain(){
  if(UI.mapOpen) return;
  const mainEl=$('mainMount');
  if(!mainEl) return;
  const viewKey=UI.inHome&&!UI.sheetLoaded?'home':(UI.inLobby&&!UI.sheetLoaded?'lobby':('sheet:'+S.activeTab));
  const prevViewKey=String(mainEl.dataset.lastViewKey||'');
  const sameView=mainEl.childElementCount>0&&prevViewKey===viewKey;
  const snap=sameView?captureScrollState(mainEl):null;
  const prevMinH=sameView?mainEl.style.minHeight:'';
  if(sameView){
    const curH=mainEl.offsetHeight;
    if(curH>0) mainEl.style.minHeight=`${curH}px`;
  }
  if(UI.inHome&&!UI.sheetLoaded){
    mainEl.innerHTML=renderHomeHtml();
    mainEl.dataset.lastViewKey=viewKey;
    applySheetReadOnlyLock();
    renderCampDrawer();
    if(snap) restoreScrollState(mainEl,snap);
    else if(prevViewKey&&window.scrollY>0) window.scrollTo(0,0);
    if(sameView) requestAnimationFrame(()=>{mainEl.style.minHeight=prevMinH;});
    return;
  }
  if(UI.inLobby&&!UI.sheetLoaded){
    mainEl.innerHTML=tplLobbyScreen();
    mainEl.dataset.lastViewKey=viewKey;
    applySheetReadOnlyLock();
    renderCampDrawer();
    if(snap) restoreScrollState(mainEl,snap);
    else if(prevViewKey&&window.scrollY>0) window.scrollTo(0,0);
    if(sameView) requestAnimationFrame(()=>{mainEl.style.minHeight=prevMinH;});
    return;
  }
  mainEl.innerHTML=S.activeTab==='attributes'?tplAttributes():S.activeTab==='skills'?tplSkills():S.activeTab==='powers'?tplPowers():S.activeTab==='chronicle'?tplChronicle():tplEquipment();
  mainEl.dataset.lastViewKey=viewKey;
  if(S.activeTab==='powers'||S.activeTab==='equipment') autoSizeAllTextareas();
  if(S.activeTab==='powers') requestAnimationFrame(()=>syncDynamicTrackRows('powers'));
  applySheetReadOnlyLock();
  renderCampDrawer();
  if(snap) restoreScrollState(mainEl,snap);
  else if(prevViewKey&&window.scrollY>0) window.scrollTo(0,0);
  if(sameView){
    requestAnimationFrame(()=>{
      mainEl.style.minHeight=prevMinH;
      if(snap&&(window.scrollY!==snap.winY||window.scrollX!==snap.winX)) window.scrollTo(snap.winX,snap.winY);
    });
  }
  if(UI.openPwMenu) repositionOpenPwMenus();
}

function renderCampDrawer(){
  const mount=$('campDrawerMount');
  if(!mount) return;
  const snap=mount.childElementCount>0?captureScrollState(mount):null;
  mount.innerHTML=renderCampaignDrawerMountHtml();
  if(snap) restoreScrollState(mount,snap,{preserveWindow:false});
}

function renderAll(userSave=true){
  if(UI.mapOpen){ setPageFavicon('map'); return; }
  const mainEl=$('mainMount');
  const viewKey=UI.inHome&&!UI.sheetLoaded?'home':(UI.inLobby&&!UI.sheetLoaded?'lobby':('sheet:'+S.activeTab));
  setPageFavicon(viewKey==='home'?'home':(viewKey==='lobby'?'lobby':'sheet'));
  const sameView=Boolean(mainEl&&mainEl.childElementCount>0&&mainEl.dataset.lastViewKey===viewKey);
  const prevWinX=window.scrollX, prevWinY=window.scrollY;
  if(!UI.inHome&&!UI.inLobby) syncActiveFormSnapshot(S);
  const safeSub=(label,fn)=>{try{fn();}catch(err){console.error(`[renderAll] ${label} fehlgeschlagen:`,err);}};
  applyTheme();renderHeader();renderMain();
  safeSub('renderDice',()=>renderDice());
  safeSub('renderLiveDice',()=>renderLiveDice());
  safeSub('renderInitiativeWindow',()=>renderInitiativeWindow());
  safeSub('renderCampNotes',()=>renderCampNotes());
  safeSub('renderStudioDock',()=>renderStudioDock());
  safeSub('renderModal',()=>renderModal(true));
  safeSub('renderFxPrompt',()=>renderFxPrompt());
  safeSub('syncOwnCharToInitiative',()=>syncOwnCharToInitiative());
  safeSub('save',()=>save(userSave));
  if(sameView&&(window.scrollY!==prevWinY||window.scrollX!==prevWinX)){
    window.scrollTo(prevWinX,prevWinY);
    requestAnimationFrame(()=>{if(window.scrollY!==prevWinY||window.scrollX!==prevWinX)window.scrollTo(prevWinX,prevWinY);});
  }
}
function renderFxPrompt(){let mount=$('fxPromptMount');if(!mount){mount=document.createElement('div');mount.id='fxPromptMount';document.body.appendChild(mount);}mount.innerHTML=renderFxPromptHtml();}

const updateCalcDOM=()=>syncLiveCalculations();
function syncLiveCalculations(deferSave=false){
  if(!UI.inHome&&!UI.inLobby) syncActiveFormSnapshot(S);
  const P=calcProg(), M=calcActiveMods();
  const hp=$('hdrPills'); if(hp) hp.innerHTML=buildHdrPillsHtml(P);
  const hcl=$('hdrCompactLvl'); if(hcl) hcl.textContent=`St. ${P.lvl}`;
  const hcs=$('hdrCompactSp'); if(hcs){hcs.textContent=`SP ${P.spSpent}/${P.totSp}`;hcs.classList.toggle('!border-rose-500',P.spRem<0);hcs.classList.toggle('text-rose-400',P.spRem<0);hcs.classList.toggle('t-mut',P.spRem>=0);}
  if(S.activeTab==='attributes'){
    ATTRS.forEach(a=>{
      const g=$(`ges_${a.k}`), h=$(`hdr_${a.k}`), ch=$(`chipAttr_${a.k}`), em=M[a.k]||0, tot=getAttrTot(a.k,M), tip=buildAttrTip(a.k,M), ac=getAttrCol(a.k);
      if(g){g.innerHTML=`<span>${tot}</span>${em?`<span class="text-[10px]">(${fmtSign(em)})</span>`:''}`;g.dataset.tip=tip;}
      if(h) h.dataset.tip=tip;
      if(ch){ch.innerHTML=`<span class="text-[11px] font-black tracking-wide leading-none flex items-center gap-0.5 max-w-full" style="color:${ac}"><span>${a.k}</span>${em?`<span class="text-[9px] opacity-90">${fmtSign(em)}</span>`:''}</span><span class="text-base sm:text-lg font-black leading-tight">${tot}</span>`;ch.dataset.tip=tip;}
    });
    ATTR_GROUPS.forEach(gr=>{
      const ps=$(`pairSum_${gr.k}`);
      if(ps){
        const gc=S.attrColors[gr.k]||DEF_ATTR_COLS[gr.k];
        ps.innerHTML=ATTRS.filter(a=>a.g===gr.k).map(a=>`<button type="button" data-action="roll-attr" data-attr="${a.k}" data-tip="${esc(buildAttrTip(a.k,M))}" class="px-2 py-1 rounded-lg text-[11px] font-black border tabular" style="color:${gc};border-color:color-mix(in srgb,${gc} 50%,var(--bdr));background:color-mix(in srgb,${gc} 16%,var(--surf2))">🎲 ${a.k} ${getAttrTot(a.k,M)}</button>`).join('');
      }
    });
    const lpTip=buildSecTip('lp',M), mlpTip=buildSecTip('mlp',M), iniTip=buildSecTip('ini',M), apTip=buildSecTip('ap',M), mapTip=buildSecTip('map',M), cresTip=buildSecTip('cres',M), bstTip=buildSecTip('bst',M);
    const lpBase=getLpBase(), lpMax=getLpMax(M), lpDiff=lpMax-lpBase, lm=$('val_lpMax');
    if($('inp_lpCurrent')&&document.activeElement!==$('inp_lpCurrent'))$('inp_lpCurrent').value=S.secondary.lpCurrent;
    if(lm){if(document.activeElement!==lm)lm.value=lpMax;lm.dataset.tip=lpTip;}
    if($('inp_lpMod')&&document.activeElement!==$('inp_lpMod'))$('inp_lpMod').value=S.secondary.lpMod;
    if($('val_lpMaxEff')){$('val_lpMaxEff').textContent=`(${lpBase})`;$('val_lpMaxEff').dataset.tip=lpTip;$('val_lpMaxEff').classList.toggle('hidden',!lpDiff);}
    if($('chip_lpMax'))$('chip_lpMax').innerHTML=modChip(lpDiff);
    if($('tip_val_lpMax_hdr'))$('tip_val_lpMax_hdr').dataset.tip=lpTip;
    const mlpBase=getMlpBase(), mlpMax=getMlpMax(M), mlpDiff=mlpMax-mlpBase, mm=$('val_mlpMax');
    if($('inp_mlpCurrent')&&document.activeElement!==$('inp_mlpCurrent'))$('inp_mlpCurrent').value=S.secondary.mlpCurrent;
    if(mm){if(document.activeElement!==mm)mm.value=mlpMax;mm.dataset.tip=mlpTip;}
    if($('inp_mlpMod')&&document.activeElement!==$('inp_mlpMod'))$('inp_mlpMod').value=S.secondary.mlpMod;
    if($('val_mlpMaxEff')){$('val_mlpMaxEff').textContent=`(${mlpBase})`;$('val_mlpMaxEff').dataset.tip=mlpTip;$('val_mlpMaxEff').classList.toggle('hidden',!mlpDiff);}
    if($('chip_mlpMax'))$('chip_mlpMax').innerHTML=modChip(mlpDiff);
    if($('tip_val_mlpMax_hdr'))$('tip_val_mlpMax_hdr').dataset.tip=mlpTip;
    const iniBase=getIniBase(), ini=getIniTot(M), iniDiff=ini-iniBase, it=$('val_iniTot'), is=$('val_iniSub');
    const iniRf=resolveSecFormula('ini',M);
    if(it){if(document.activeElement!==it)it.value=ini;it.dataset.tip=iniTip;}
    if($('inp_iniMod')&&document.activeElement!==$('inp_iniMod'))$('inp_iniMod').value=S.secondary.iniMod;
    if($('val_iniOrig')){$('val_iniOrig').textContent=`(${iniBase})`;$('val_iniOrig').dataset.tip=iniTip;$('val_iniOrig').classList.toggle('hidden',!iniDiff);}
    if($('chip_ini'))$('chip_ini').innerHTML=modChip(iniDiff);
    if($('tip_ini_hdr'))$('tip_ini_hdr').dataset.tip=iniTip;
    if(is) is.textContent=iniRf&&iniRf.source!=='default'?`${iniRf.breakdown||iniRf.expr}${S.secondary.iniMod||M.ini?` + (${toInt(S.secondary.iniMod)+M.ini})`:''} = ${ini}`:`${getAttrTot('WA',M)} (WA) − ${getAttrTot('IN',M)} (IN)${S.secondary.iniMod||M.ini?` + (${toInt(S.secondary.iniMod)+M.ini})`:''} = ${ini}`;
    const apBase=getApBase(), apMax=getApMax(M), apDiff=apMax-apBase;
    if($('inp_apCurrent')&&document.activeElement!==$('inp_apCurrent'))$('inp_apCurrent').value=S.secondary.apCurrent;
    if($('inp_apMax')){if(document.activeElement!==$('inp_apMax'))$('inp_apMax').value=apMax;$('inp_apMax').dataset.tip=apTip;}
    if($('inp_apMod')&&document.activeElement!==$('inp_apMod'))$('inp_apMod').value=S.secondary.apMod||0;
    if($('tip_apMax_hdr'))$('tip_apMax_hdr').dataset.tip=apTip;
    if($('chip_apMax'))$('chip_apMax').innerHTML=modChip(apDiff);
    if($('val_apMaxEff')){$('val_apMaxEff').textContent=`(${apBase})`;$('val_apMaxEff').dataset.tip=apTip;$('val_apMaxEff').classList.toggle('hidden',!apDiff);}
    const mapBase=getMapBase(), mapMax=getMapMax(M), mapDiff=mapMax-mapBase;
    if($('inp_mapCurrent')&&document.activeElement!==$('inp_mapCurrent'))$('inp_mapCurrent').value=S.secondary.mapCurrent;
    if($('inp_mapMax')){if(document.activeElement!==$('inp_mapMax'))$('inp_mapMax').value=mapMax;$('inp_mapMax').dataset.tip=mapTip;}
    if($('inp_mapMod')&&document.activeElement!==$('inp_mapMod'))$('inp_mapMod').value=S.secondary.mapMod||0;
    if($('tip_mapMax_hdr'))$('tip_mapMax_hdr').dataset.tip=mapTip;
    if($('chip_mapMax'))$('chip_mapMax').innerHTML=modChip(mapDiff);
    if($('val_mapMaxEff')){$('val_mapMaxEff').textContent=`(${mapBase})`;$('val_mapMaxEff').dataset.tip=mapTip;$('val_mapMaxEff').classList.toggle('hidden',!mapDiff);}
    const cresBase=getCresBase(), cresMax=getCresMax(M), cresDiff=cresMax-cresBase;
    if($('cresNameInp'))$('cresNameInp').dataset.tip=cresTip;
    if($('inp_cresCurrent')&&document.activeElement!==$('inp_cresCurrent'))$('inp_cresCurrent').value=S.customRes.current;
    if($('inp_cresMax')){if(document.activeElement!==$('inp_cresMax'))$('inp_cresMax').value=cresMax;$('inp_cresMax').dataset.tip=cresTip;}
    if($('inp_cresMod')&&document.activeElement!==$('inp_cresMod'))$('inp_cresMod').value=S.customRes.mod||0;
    if($('chip_cresMax'))$('chip_cresMax').innerHTML=modChip(cresDiff);
    if($('val_cresMaxEff')){$('val_cresMaxEff').textContent=`(${cresBase})`;$('val_cresMaxEff').dataset.tip=cresTip;$('val_cresMaxEff').classList.toggle('hidden',!cresDiff);}
    if($('val_compact_lp_max'))$('val_compact_lp_max').textContent=lpMax;
    if($('val_compact_mlp_max'))$('val_compact_mlp_max').textContent=mlpMax;
    if($('val_compact_ap_max'))$('val_compact_ap_max').textContent=apMax;
    if($('val_compact_map_max'))$('val_compact_map_max').textContent=mapMax;
    if($('val_compact_cres_max'))$('val_compact_cres_max').textContent=cresMax;
    (S.extraSecList||[]).forEach(ex=>{
      const exKey='ex_'+ex.id,exBase=getExtraSecBase(ex),exMax=getExtraSecMax(ex,M),exDiff=exMax-exBase,exTip=buildSecTip(exKey,M);
      if($(`exName_${ex.id}`))$(`exName_${ex.id}`).dataset.tip=exTip;
      if($(`inp_ex_${ex.id}_cur`)&&document.activeElement!==$(`inp_ex_${ex.id}_cur`))$(`inp_ex_${ex.id}_cur`).value=ex.current;
      if($(`inp_ex_${ex.id}_max`)){if(document.activeElement!==$(`inp_ex_${ex.id}_max`))$(`inp_ex_${ex.id}_max`).value=exMax;$(`inp_ex_${ex.id}_max`).dataset.tip=exTip;}
      if($(`inp_ex_${ex.id}_mod`)&&document.activeElement!==$(`inp_ex_${ex.id}_mod`))$(`inp_ex_${ex.id}_mod`).value=ex.mod||0;
      if($(`chip_ex_${ex.id}Max`))$(`chip_ex_${ex.id}Max`).innerHTML=modChip(exDiff);
      if($(`val_ex_${ex.id}_eff`)){$(`val_ex_${ex.id}_eff`).textContent=`(${exBase})`;$(`val_ex_${ex.id}_eff`).dataset.tip=exTip;$(`val_ex_${ex.id}_eff`).classList.toggle('hidden',!exDiff);}
      if($(`val_compact_${exKey}_max`))$(`val_compact_${exKey}_max`).textContent=exMax;
    });
    ['woundLight','woundMedium','woundHeavy','traumaLight','traumaMedium','traumaHeavy'].forEach(k=>{
      const bx=$(`thBox_${k}`), ef=$(`thEff_${k}`), inp=$(`thInp_${k}`), b=toInt(S.thresholds[k],0), em=M[k]||0, eff=b+em;
      if(bx) bx.dataset.tip=buildSecTip(k,M);
      if(ef){ef.textContent=`(${b})`;ef.classList.toggle('hidden',!em);}
      if(inp&&document.activeElement!==inp){inp.value=eff;inp.classList.toggle('!border-emerald-500/60',Boolean(em));inp.classList.toggle('text-emerald-300',Boolean(em));}
    });
    const bst=getEffBst(M), bstAuto=getBstAuto(), bstBase=getBstBase(), bstOvr=hasBstOvr();
    if($('bstBox'))$('bstBox').dataset.tip=bstTip;
    if($('val_bstEff')){
      if(document.activeElement!==$('val_bstEff'))$('val_bstEff').value=bst;
      $('val_bstEff').classList.toggle('!border-amber-400',bstOvr);
      $('val_bstEff').classList.toggle('text-amber-300',bstOvr);
      $('val_bstEff').classList.toggle('text-acc',!bstOvr);
    }
    if($('rst_bstOvr')){
      $('rst_bstOvr').textContent=`(${bstAuto})`;
      $('rst_bstOvr').dataset.tip=`Manueller Overwrite aktiv – Klicken für Standardberechnung (${bstAuto})`;
      $('rst_bstOvr').classList.toggle('hidden',!bstOvr);
    }
    if($('val_bstOrig')){$('val_bstOrig').textContent=`(${bstBase})`;$('val_bstOrig').classList.toggle('hidden',!M.bst);}
    if($('chip_bstMod'))$('chip_bstMod').innerHTML=modChip(M.bst);
    S.movements.forEach(mv=>{
      const bstDelta=bst-bstAuto,autoBew=Math.max(0,toFlt(mv.base,5)+M.moveBase+bstDelta),hasOvr=mv.ovr!==undefined&&mv.ovr!==null&&String(mv.ovr).trim()!=='',bew=hasOvr?Math.max(0,toFlt(mv.ovr,autoBew)):autoBew;
      const inp1=$(`mv1_${mv.id}`),rst=$(`mvOvrReset_${mv.id}`);
      if(inp1){
        if(document.activeElement!==inp1) inp1.value=fmtN(bew);
        inp1.classList.toggle('!border-amber-400',hasOvr);
        inp1.classList.toggle('text-amber-300',hasOvr);
        inp1.dataset.tip=hasOvr?`Manueller Overwrite aktiv (Automatisch: ${fmtN(autoBew)} m)\nFeld leeren oder auf (${fmtN(autoBew)}) klicken für Automatik`:`Automatisch berechnet: ${fmtN(autoBew)} m (Basis + BSt)\nDirekt eintippen für manuellen Overwrite`;
      }
      if(rst){rst.textContent=`(${fmtN(autoBew)})`;rst.dataset.tip=`Manueller Overwrite aktiv – Klicken für Standardberechnung (${fmtN(autoBew)} m)`;rst.classList.toggle('hidden',!hasOvr);}
      if($(`mv2_${mv.id}`))$(`mv2_${mv.id}`).textContent=fmtN(bew/2)+' m';
      if($(`mv3_${mv.id}`))$(`mv3_${mv.id}`).textContent=fmtN(bew*2)+' m';
    });
    STATUS_DEFS.forEach(def=>{
      const v=getStatusEffValues(def.k), isPos=def.isPos;
      const sb=$(`stSumBadge_${def.k}`), sr=$(`stStatRst_${def.k}`), ar=$(`stAdvRst_${def.k}`), si=$(`stStatOvr_${def.k}`), ai=$(`stAdvOvr_${def.k}`), ki=$(`stStackInp_${def.k}`);
      if(sb){
        if(def.extended){
          const hasAdv=Array.isArray(def.attrs)&&def.attrs.length>0&&toInt(def.baseAdv,0)>0;
          sb.textContent=hasAdv?`+${v.effAdv} ${isPos?(v.effAdv===1?'Vorteil':'Vorteile'):(v.effAdv===1?'Nachteil':'Nachteile')} (${def.attrs.join('/')})`:(def.summaryBadge||'');
        }else{
          const advLbl=def.appliesToScaling
            ?(isPos?(v.effAdv===1?'Test-/Skal.-Vorteil':'Test-/Skal.-Vorteile'):(v.effAdv===1?'Test-/Skal.-Nachteil':'Test-/Skal.-Nachteile'))
            :(isPos?(v.effAdv===1?'Vorteil':'Vorteile'):(v.effAdv===1?'Nachteil':'Nachteile'));
          sb.textContent=`${fmtSign(v.effStat)} ${def.statLbl} • +${v.effAdv} ${advLbl} (${def.attrs.join('/')})`;
        }
      }
      if(ki&&document.activeElement!==ki) ki.value=v.stacks;
      if(si){if(document.activeElement!==si)si.value=fmtSign(v.effStat);si.classList.toggle('!border-amber-400',v.hasStatOvr);si.classList.toggle('text-amber-300',v.hasStatOvr);}
      if(ai){if(document.activeElement!==ai)ai.value='+'+v.effAdv;ai.classList.toggle('!border-amber-400',v.hasAdvOvr);ai.classList.toggle('text-amber-300',v.hasAdvOvr);}
      if(sr){sr.textContent=`(${fmtSign(v.autoStat)})`;sr.classList.toggle('hidden',!v.hasStatOvr);}
      if(ar){ar.textContent=`(+${v.autoAdv})`;ar.classList.toggle('hidden',!v.hasAdvOvr);}
    });
    if($('t1Prev_lp')) $('t1Prev_lp').textContent=`LP ${S.secondary.lpCurrent}/${lpMax}`;
    if($('t1Prev_mlp')) $('t1Prev_mlp').textContent=`mLP ${S.secondary.mlpCurrent}/${mlpMax}`;
    if($('t1Prev_ap')) $('t1Prev_ap').textContent=`AP ${S.secondary.apCurrent}/${apMax}`;
    if($('t1Prev_map')) $('t1Prev_map').textContent=`mAP ${S.secondary.mapCurrent}/${mapMax}`;
    if($('t1Prev_ini')) $('t1Prev_ini').textContent=`Ini ${fmtSign(ini)}`;
    if($('t1Prev_wound')) $('t1Prev_wound').textContent=`Verw. ${toInt(S.thresholds.woundLight,0)+(M.woundLight||0)}/${toInt(S.thresholds.woundMedium,0)+(M.woundMedium||0)}/${toInt(S.thresholds.woundHeavy,0)+(M.woundHeavy||0)}`;
    if($('t1Prev_trauma')) $('t1Prev_trauma').textContent=`Trauma ${toInt(S.thresholds.traumaLight,0)+(M.traumaLight||0)}/${toInt(S.thresholds.traumaMedium,0)+(M.traumaMedium||0)}/${toInt(S.thresholds.traumaHeavy,0)+(M.traumaHeavy||0)}`;
    const mRsLive=getMentalArmorSummary(M);
    if($('t1Prev_mRs')){$('t1Prev_mRs').textContent=`🧠 mRP ${mRsLive.total}`;$('t1Prev_mRs').dataset.tip=mRsLive.tip;$('t1Prev_mRs').classList.toggle('hidden',!mRsLive.total);}
    if($('t1Hz_mRs')){$('t1Hz_mRs').textContent=`🧠 ${mRsLive.total} mRP (Geist)`;$('t1Hz_mRs').dataset.tip=mRsLive.tip;$('t1Hz_mRs').classList.toggle('hidden',!mRsLive.total);}
    (S.hitZones||[]).forEach(z=>{
      const zb=$(`hzGrpBadge_${z.id}`);
      if(zb){
        const g=getZoneGrpSummary(z.zone,'',M,S);
        zb.textContent=`🛡️ ${g.total} gRP`;
        zb.dataset.tip=g.tip;
        zb.classList.toggle('hidden',g.total===0);
      }
      (Array.isArray(z.subZones)?z.subZones:[]).forEach(sz=>{
        const sb=$(`hzGrpSubBadge_${z.id}_${sz.id}`);
        if(sb){
          const sg=getZoneGrpSummary(z.zone,sz.zone,M,S);
          sb.textContent=`🛡️ ${sg.total} gRP`;
          sb.dataset.tip=sg.tip;
          sb.classList.toggle('hidden',sg.total===0);
        }
      });
    });
    if($('t1Prev_bst')){$('t1Prev_bst').textContent=`BSt ${bst}`;$('t1Prev_bst').dataset.tip=bstTip;}
    if($('t1Prev_move0')&&S.movements[0]){
      const mv0=S.movements[0], bstDelta0=bst-bstAuto, autoBew0=Math.max(0,toFlt(mv0.base,5)+M.moveBase+bstDelta0), hasOvr0=mv0.ovr!==undefined&&mv0.ovr!==null&&String(mv0.ovr).trim()!=='', bew0=hasOvr0?Math.max(0,toFlt(mv0.ovr,autoBew0)):autoBew0;
      $('t1Prev_move0').innerHTML=`${esc(mv0.type)}: <strong>${fmtN(bew0)} m</strong>${S.movements.length>1?` <span class="t-mut">(+${S.movements.length-1})</span>`:''}`;
    }
    if($('t1Regen_lp')) $('t1Regen_lp').textContent=`LP ${getLpRegen(M)}`;
    if($('t1Regen_mlp')) $('t1Regen_mlp').textContent=`mLP ${getMlpRegen(M)}`;
  }else if(S.activeTab==='skills'){
    const ss=$('skSummaryHdr'); if(ss) ss.textContent=`${P.skSp} SP${P.skMsp?` + ${P.skMsp} MsP`:''}`;
  }else if(S.activeTab==='powers'){
    const ps=$('pwSummaryHdr'); if(ps) ps.textContent=`${P.pwSp} SP${P.pwMsp?` + ${P.pwMsp} MsP`:''}`;
    refreshTab3DynamicDOM(M);
  }else if(S.activeTab==='chronicle'){
    if($('chrSpRem'))$('chrSpRem').textContent=P.spRem; if($('chrSpSpent'))$('chrSpSpent').textContent=P.spSpent; if($('chrSpTot'))$('chrSpTot').textContent=P.totSp;
    if($('chrMspRem'))$('chrMspRem').textContent=P.mspRem; if($('chrMspSpent'))$('chrMspSpent').textContent=P.mspSpent; if($('chrMspTot'))$('chrMspTot').textContent=P.totMsp;
    $('chrSpBox')?.classList.toggle('is-over', P.spRem<0);
    $('chrMspBox')?.classList.toggle('is-over', P.mspRem<0);
    if($('chrSpBreak'))$('chrSpBreak').innerHTML=`Tr: ${P.trSp} • Fert.: ${P.skSp} • Kräfte: ${P.pwSp}${P.spMod?` • <span class="st-txt-ok font-bold" data-tip="${esc('SP-Mod durch Kraft-Effekte:\n'+P.spModSrc)}">SP-Mod: ${fmtSign(P.spMod)}</span>`:''}`;
    if($('chrMspBreak'))$('chrMspBreak').textContent=`Tr: ${P.trMsp} • Fert.: ${P.skMsp} • Kräfte: ${P.pwMsp}`;
    if($('chrTrBadge'))$('chrTrBadge').textContent=`${P.trSp} SP | ${P.trMsp||'-'} MsP`;
    if($('chrSkBadge'))$('chrSkBadge').textContent=`${P.skSp} SP | ${P.skMsp||'-'} MsP`;
    if($('chrPwBadge'))$('chrPwBadge').textContent=`${P.pwSp} SP | ${P.pwMsp||'-'} MsP`;
    if($('chrPwCats'))$('chrPwCats').innerHTML=buildPwCatPillsHtml();
    const baseAttrs=getBaseFormAttributes(S);
    ATTRS.forEach(a=>{
      const spEl=$(`trSumSp_${a.k}`), mspEl=$(`trSumMsp_${a.k}`);
      if(spEl||mspEl){
        let sSp=0, sMsp=0;
        TR_DEFS.forEach(b=>{if(baseAttrs?.[a.k]?.tr?.[b.i]){const tc=getTrCost(a.k,b.i,S,baseAttrs);sSp+=tc.sp;sMsp+=tc.msp;}});
        if(spEl) spEl.textContent=`${sSp} SP`;
        if(mspEl) mspEl.textContent=sMsp||0;
      }
    });
  }
  S.skills.forEach(sk=>{
    const rb=$(`skRollBtn_${sk.id}`), mrb=$(`skMobRollBtn_${sk.id}`);
    if(rb||mrb){
      const bm=buildSkRollBtnMeta(sk,M);
      if(rb){rb.innerHTML=bm.innerHtml;rb.dataset.tip=bm.tip;}
      if(mrb){mrb.innerHTML=`${icon('dice','w-3.5 h-3.5')}<span>${bm.pool}</span>${bm.wpBadge||''}${bm.skBadge}`;mrb.dataset.tip=bm.tip;}
    }
    const mrank=$(`skMobRankBtn_${sk.id}`);
    if(mrank){
      const rm=buildSkMobRankBtnMeta(sk);
      mrank.className=`btn py-1 px-2 text-[11px] font-extrabold tabular min-w-0 max-w-[60%] ${rm.cls}`;
      mrank.innerHTML=rm.html;
      mrank.dataset.tip=rm.tip;
    }
    const mcp=$(`skMobCostPill_${sk.id}`);
    if(mcp){
      const cp=buildSkMobCostPillMeta(sk);
      mcp.className=`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold tabular whitespace-nowrap ${cp.cls}`;
      mcp.textContent=cp.text;
    }
  });
  syncDiceFromSheet();
  if(D.open){
    const ae=document.activeElement, inDice=Boolean(ae&&ae.closest&&ae.closest('#diceMount'));
    if(!inDice){renderDice();}
    else{const dT=calcThreshold();if($('diceAdvDisBox'))$('diceAdvDisBox').innerHTML=buildAdvDisInnerHtml(dT);if($('diceThBox'))$('diceThBox').innerHTML=buildThresholdInnerHtml(dT);refreshMultiOppThresholdBadges();}
  }
  syncOwnCharToInitiative();
  if(deferSave) saveSoon(); else save();
}

document.addEventListener('click',async e=>{
  if(CTX_MENU.open){
    const closeTrigger=e.target.closest('[data-ctx-backdrop],[data-ctx-close]');
    if(closeTrigger){
      closeCtxMenu();
      return;
    }
    const inCtx=e.target.closest('.ctx-menu');
    if(!inCtx){
      const clickedOwnAnchor=Boolean(CTX_MENU.anchorEl&&(e.target===CTX_MENU.anchorEl||CTX_MENU.anchorEl.contains(e.target)));
      closeCtxMenu();
      if(clickedOwnAnchor) return;
    }else{
      const ctxItem=e.target.closest('.ctx-item');
      if(ctxItem){
        if(ctxItem.disabled) return;
        const isHrefLink=ctxItem.tagName==='A'&&ctxItem.hasAttribute('href');
        if(isHrefLink&&(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)){
          closeCtxMenu();
          return;
        }
        if(isHrefLink) e.preventDefault();
        const curMenuId=CTX_MENU.id;
        const keepOpen=ctxItem.hasAttribute('data-ctx-keep-open');
        const cbIdx=ctxItem.dataset.ctxCb;
        const ctxActionEl=ctxItem.dataset.action?ctxItem:null;
        if(cbIdx!==undefined){
          const fn=CTX_MENU.callbacks[toInt(cbIdx,-1)];
          if(typeof fn==='function'){
            try{await fn(e,ctxItem);}catch(err){console.error(err);}
          }
        }
        if(!keepOpen&&CTX_MENU.open&&CTX_MENU.id===curMenuId){
          closeCtxMenu();
        }
        if(!ctxActionEl){
          if(isHrefLink){
            const href=ctxItem.getAttribute('href');
            if(href) location.href=href;
          }
          return;
        }
      }
    }
  }
  if(UI.openPwMenu&&!e.target.closest('.pw-dd-wrap')) closePwDropdown();
  const el=e.target.closest('[data-action]'); if(!el) return;
  if(el.tagName==='A'&&el.hasAttribute('href')){
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0) return;
    e.preventDefault();
  }
  const btn=el, act=el.dataset.action; if(act==='close-modal-bg'&&e.target!==el) return;
  if(isSheetReadOnlyNow()){
    if(isInsideSheetSurface(el)&&!READONLY_SHEET_ACTIONS.has(act)){
      e.preventDefault();
      toast('🔒 Nur Ansicht – Änderungen sind auf diesem Charakterbogen gesperrt.');
      return;
    }
    if(act==='open-forms-modal'||act==='open-rest-assist'||act==='open-cust-st-editor'||act==='open-cust-st-templates'||act==='open-status-add-menu'||act==='toggle-layout-edit'){
      e.preventDefault();
      toast('🔒 Nur Ansicht – Änderungen sind auf diesem Charakterbogen gesperrt.');
      return;
    }
  }
  if(act==='reload-page'){ window.location.reload(); return; }
  if(act==='fb-set-backlog-user'){if(!CLOUD.isAdmin)return;FEEDBACK.backlogUser=btn.dataset.user||'all';renderModal();return;}
  if(act==='dock-select-tab'){ openDockTool(btn.dataset.tab||'dice'); return; }
  if(act==='toggle-studio-dock'){ toggleStudioDock(); return; }
  if(act==='close-studio-dock'){ closeStudioDock(); return; }
  if(act==='dock-undock'){ undockTool(btn.dataset.win||DOCK.activeTab); return; }
  if(act==='dock-redock'){ redockTool(btn.dataset.win||''); return; }
  if(act==='win-maximize'){ toggleWinMaximize(btn.dataset.win||''); return; }
  if(act==='win-float'){ const k=btn.dataset.win, st=getWinState(k); if(isDockTool(k)){ if(!st.floating) undockTool(k); else redockTool(k); }else{ st.maximized=false; st.floating=!st.floating; if(st.floating){st.docked=false; bringWinToFront(k);} saveWinPref(k); renderFbAdminWin(); } return; }
  if(act==='win-reset'){ const k=btn.dataset.win, st=getWinState(k); st.maximized=false; st.w=0; st.h=0; st.x=null; st.y=null; if(k==='ini'){st.compact=false;st.collapsed=false;} clearWinPref(k); if(k==='dice') renderDice(); else if(k==='livedice') renderLiveDice(); else if(k==='ini') renderInitiativeWindow(); else if(k==='cnotes') renderCampNotes(); else if(k==='fbadmin') renderFbAdminWin(); renderStudioDock(); return; }
  if(act==='open-fbadmin-win'){ if(CLOUD.isAdmin){ UI.modal=null; FBW.open=true; if(!hasSavedWinPref('fbadmin')) FBW.floating=true; bringWinToFront('fbadmin'); renderModal(); renderFbAdminWin(); fetchFeedback(false); } return; }
  if(act==='close-fbadmin'){ FBW.open=false; renderFbAdminWin(); return; }
  switch(act){
    case 'switch-tab': closeCtxMenu({silent:true}); UI.mobileHdrOpen=false; UI.confirmResetTabLayout=''; S.activeTab=el.dataset.tab; UI.openPwMenu=''; UI.confirmDelId=null; UI.confirmDelExSecId=null; saveLastActiveTab(S.charId,S.activeTab); applyTheme(); renderHeader(); renderMain(); save(false); break;
    case 'open-forms-modal':
      if(CLOUD.viewingRemote) break;
      closeCtxMenu({silent:true});
      UI.confirmDelFormId=null;
      UI.modal='forms';
      renderModal();
      break;
    case 'form-toggle-enabled':
      if(CLOUD.viewingRemote) break;
      toggleFormsEnabled(!S.forms?.enabled);
      break;
    case 'form-set-transfer':
      if(CLOUD.viewingRemote) break;
      setFormSecTransferMode(el.dataset.val);
      break;
    case 'form-switch':
      switchCharacterForm(el.dataset.id);
      break;
    case 'form-add':
      if(CLOUD.viewingRemote) break;
      createCharacterForm({switchNow:el.dataset.switch==='1'});
      break;
    case 'form-dup':
      if(CLOUD.viewingRemote) break;
      duplicateCharacterForm(el.dataset.id);
      break;
    case 'form-del-ask':
      if(CLOUD.viewingRemote) break;
      UI.confirmDelFormId=el.dataset.id;
      renderModal();
      break;
    case 'form-del-cancel':
      UI.confirmDelFormId=null;
      renderModal();
      break;
    case 'form-del-confirm':
      if(CLOUD.viewingRemote) break;
      deleteCharacterForm(el.dataset.id);
      break;
    case 'form-move':
      if(CLOUD.viewingRemote) break;
      moveCharacterForm(el.dataset.id,toInt(el.dataset.dir,0));
      break;
    case 'form-set-icon': {
      if(CLOUD.viewingRemote) break;
      const fs=ensureSheetFormsReady(S);
      const fm=fs.items.find(f=>f&&f.id===el.dataset.id);
      if(fm){
        fm.icon=String(el.dataset.val||'🦋').trim().slice(0,8)||'🦋';
        save(true); renderHeader(); renderModal();
      }
      break;
    }
    case 'form-clear-color': {
      if(CLOUD.viewingRemote) break;
      const fs=ensureSheetFormsReady(S);
      const fm=fs.items.find(f=>f&&f.id===el.dataset.id);
      if(fm){
        fm.color='';
        save(true); renderHeader(); renderModal();
      }
      break;
    }
    case 'form-toggle-own-avatar':
      if(CLOUD.viewingRemote) break;
      setFormUseOwnAvatar(el.dataset.id, Boolean(el.checked));
      break;
    case 'form-toggle-own-theme':
      if(CLOUD.viewingRemote) break;
      setFormUseOwnTheme(el.dataset.id, Boolean(el.checked));
      break;
    case 'settings-toggle-form-own-theme':
      if(CLOUD.viewingRemote) break;
      setFormUseOwnTheme(el.dataset.id, el.dataset.on==='1');
      syncPalDraftFromSlot();
      renderModal();
      break;
    case 'form-toggle-dark': {
      if(CLOUD.viewingRemote) break;
      const fs=ensureSheetFormsReady(S);
      const fm=fs.items.find(f=>f&&f.id===el.dataset.id);
      if(fm){
        const curDark=fm.theme?.dark!==undefined?Boolean(fm.theme.dark):true;
        setFormDarkMode(fm.id,!curDark);
      }
      break;
    }
    case 'form-open-theme-settings': {
      if(CLOUD.viewingRemote) break;
      const fid=el.dataset.id;
      setFormUseOwnTheme(fid,true);
      switchCharacterForm(fid,{silent:true});
      S.appearance.editScope=S.activeTab||'attributes';
      syncPalDraftFromSlot();
      UI.modal='settings';
      renderModal();
      break;
    }
    case 'pick-form-avatar':
      if(CLOUD.viewingRemote) break;
      openImgMenu('formAvatar', el.dataset.id, 'forms');
      break;
    case 'form-toggle-sep':
      if(CLOUD.viewingRemote) break;
      setFormSeparateField(el.dataset.id, el.dataset.field, Boolean(el.checked));
      break;
    case 'open-pw-forms-menu':
      openPowerFormsMenu(el, el.dataset.kind || 'power', el.dataset.id);
      break;
    case 'toggle-pw-show-all-forms':
      UI.pwShowAllForms = !UI.pwShowAllForms;
      renderMain();
      break;
    case 'wg-toggle-mode': {
      const tab=String(el.dataset.tab||'').trim(), wid=String(el.dataset.wid||'').trim();
      if(tab&&wid) toggleWidgetMode(tab,wid);
      break;
    }
    case 'wg-tab-mode': {
      const tab=String(el.dataset.tab||'').trim(), mode=el.dataset.mode==='view'?'view':'edit';
      if(tab) setAllTabWidgetsMode(tab,mode);
      break;
    }
    case 'set-pw-read-width': {
      setPwReadWidth(el.dataset.val);
      break;
    }
    case 'wg-menu': {
      const tab=String(el.dataset.tab||'').trim(), wid=String(el.dataset.wid||'').trim();
      if(tab&&wid) openWidgetGearMenu(el,tab,wid);
      break;
    }
    case 'wg-catalog': {
      const tab=String(el.dataset.tab||'').trim();
      if(tab) openWidgetCatalogMenu(el,tab);
      break;
    }
    case 'wg-reset-ask': {
      UI.confirmResetTabLayout=String(el.dataset.tab||'').trim();
      renderMain();
      break;
    }
    case 'wg-reset-cancel': {
      UI.confirmResetTabLayout='';
      renderMain();
      break;
    }
    case 'wg-grid-toggle': {
      toggleGridVisible();
      break;
    }
    case 'toggle-layout-edit': {
      toggleLayoutEditMode();
      break;
    }
    case 'wg-sheet-menu': {
      const tab=String(el.dataset.tab||'').trim();
      if(tab) openWidgetSheetMenu(el, tab);
      break;
    }
    case 'wg-reset-confirm': {
      const tab=String(el.dataset.tab||'').trim();
      if(tab) resetTabLayout(tab);
      break;
    }
    case 'wg-toggle-collapse': {
      const tab=String(el.dataset.tab||'').trim(), wid=String(el.dataset.wid||'').trim();
      if(tab&&wid) toggleWidgetCollapsed(tab, wid);
      break;
    }
    case 'open-dash-pin-picker': {
      openDashboardPinPicker(el, false, String(el.dataset.grpid||'').trim());
      break;
    }
    case 'toggle-dash-grp-row': {
      const gid=String(el.dataset.grpid||'').trim(), kind=String(el.dataset.kind||'').trim(), id=String(el.dataset.id||'').trim();
      if(gid&&kind&&id) toggleDashboardGroupEntryExpanded(gid, kind, id);
      break;
    }
    case 'open-dash-grp-row-menu': {
      const gid=String(el.dataset.grpid||'').trim(), kind=String(el.dataset.kind||'').trim(), id=String(el.dataset.id||'').trim();
      if(gid&&kind&&id) openDashboardGroupRowMenu(el, gid, kind, id);
      break;
    }
    case 'jump-to-power': {
      const kind=el.dataset.kind==='augment'?'augment':'power';
      const pid=String(el.dataset.id||'').trim();
      const item=findPwItem(kind,pid,S);
      if(!item){toast('Kraft wurde nicht mehr gefunden.'); break;}
      item.collapsed=false;
      const parentPw=kind==='augment'&&item.parentPowerId?(S.powers||[]).find(p=>p&&p.id===item.parentPowerId):null;
      if(parentPw) parentPw.collapsed=false;
      let curSecId=parentPw?parentPw.sectionId:item.sectionId;
      let rootSecId='';
      const seenSec=new Set();
      while(curSecId&&!seenSec.has(curSecId)){
        seenSec.add(curSecId);
        const sec=(S.powerSections||[]).find(s=>s&&s.id===curSecId);
        if(!sec) break;
        sec.collapsed=false;
        rootSecId=sec.id;
        curSecId=sec.parentSectionId||'';
      }
      const pwLay=getTabLayout('powers',S);
      const targetWid=rootSecId?`pw_sec:${rootSecId}`:(kind==='augment'&&!parentPw?'pw_free_augs':'pw_unsec');
      const wIt=pwLay.items.find(x=>x&&x.id===targetWid)||pwLay.items.find(x=>x&&x.id==='pw_unsec');
      if(wIt) wIt.visible=true;
      closeCtxMenu({silent:true});
      UI.mobileHdrOpen=false; UI.confirmResetTabLayout=''; UI.openPwMenu=''; UI.confirmDelId=null; UI.confirmDelExSecId=null;
      S.activeTab='powers';
      saveLastActiveTab(S.charId,'powers');
      applyTheme(); renderHeader(); renderMain(); save(false);
      setTimeout(()=>{
        const sel=`[data-fx-anchor="${CSS.escape(`${kind}:${pid}`)}"]`;
        let card=document.querySelector(sel);
        if(!card){
          const hadFilter=Boolean(UI.pwSearch||UI.pwFilterTypes?.length||UI.pwFilterArts?.length||UI.pwFilterActionSubs?.length||UI.pwFilterTiers?.length||UI.pwFilterTags?.length);
          if(hadFilter){
            UI.pwSearch=''; UI.pwFilterTypes=[]; UI.pwFilterArts=[]; UI.pwFilterActionSubs=[]; UI.pwFilterTiers=[]; UI.pwFilterTags=[];
            renderMain();
            card=document.querySelector(sel);
          }
        }
        if(card){
          card.scrollIntoView({behavior:'smooth',block:'center'});
          card.classList.add('ring-2','ring-sky-400');
          setTimeout(()=>card.classList.remove('ring-2','ring-sky-400'),1600);
        }
      },45);
      break;
    }
    case 'jump-to-skill': {
      const sid=String(el.dataset.id||'').trim();
      const sk=(S.skills||[]).find(s=>s&&s.id===sid);
      if(!sk){toast('Fertigkeit wurde nicht mehr gefunden.'); break;}
      let curSecId=sk.sectionId||'';
      let rootSecId='';
      const seenSec=new Set();
      while(curSecId&&!seenSec.has(curSecId)){
        seenSec.add(curSecId);
        const sec=(S.skillSections||[]).find(s=>s&&s.id===curSecId);
        if(!sec) break;
        sec.collapsed=false;
        rootSecId=sec.id;
        curSecId=sec.parentSectionId||'';
      }
      const skLay=getTabLayout('skills',S);
      const targetWid=rootSecId?`sk_sec:${rootSecId}`:(skLay.items.some(x=>x&&x.id==='sk_unsec')?'sk_unsec':'sk_all');
      const wIt=skLay.items.find(x=>x&&x.id===targetWid)||skLay.items.find(x=>x&&x.id==='sk_all');
      if(wIt) wIt.visible=true;
      closeCtxMenu({silent:true});
      UI.mobileHdrOpen=false; UI.confirmResetTabLayout=''; UI.openPwMenu=''; UI.confirmDelId=null; UI.confirmDelExSecId=null;
      S.activeTab='skills';
      saveLastActiveTab(S.charId,'skills');
      applyTheme(); renderHeader(); renderMain(); save(false);
      setTimeout(()=>{
        const row=document.querySelector(`[data-sk-row="${CSS.escape(sid)}"]`);
        if(row){
          row.scrollIntoView({behavior:'smooth',block:'center'});
          row.classList.add('ring-2','ring-sky-400');
          setTimeout(()=>row.classList.remove('ring-2','ring-sky-400'),1600);
        }
      },45);
      break;
    }
    case 'toggle-inv-edit-exp': {
      const iid=String(el.dataset.id||'').trim();
      if(!iid) break;
      if(!UI.invEditExp) UI.invEditExp={};
      UI.invEditExp[iid]=!UI.invEditExp[iid];
      renderMain();
      break;
    }
    case 'toggle-opt-status': {
      const k=String(el.dataset.key||'').trim();
      if(!OPTIONAL_STATUS_KEYS.includes(k)) break;
      const cur=getEnabledOptionalStatusKeys(S).includes(k);
      const def=STATUS_DEFS.find(d=>d.k===k);
      setOptionalStatusEnabled(k,!cur,S);
      if(cur&&S.statusEffects?.[k]?.active){
        withPoolSync(()=>{ S.statusEffects[k].active=false; S.statusEffects[k].failCount=0; });
        detachStatusTimer(k,S);
      }
      invalidateModsCache(); syncDiceFromSheet(); renderMain(); renderHeader(); if(UI.modal==='customStatusTemplates') renderModal(); if(D.open) renderDice(); broadcastSheetStatuses(S); save();
      toast(!cur?`✓ Vorlage „${def?.name||k}“ zum Charakterbogen hinzugefügt!`:`Vorlage „${def?.name||k}“ aus diesem Bogen entfernt.`);
      break;
    }
    case 'open-status-add-menu': {
      const totalTplCnt=OPTIONAL_STATUS_KEYS.length+CUSTOM_STATUS_TEMPLATES.length;
      const items=[
        {type:'label',label:'Statuseffekte & Vorlagen'},
        {icon:icon('fileText','w-3.5 h-3.5'),iconHtml:true,label:`Vorlagen importieren (${totalTplCnt})`,sub:'Unruhe, Nass, Schock, Leidenschaft, Schmerz, Frost, Regeneration …',action:'open-cust-st-templates'},
        {icon:icon('plus','w-3.5 h-3.5'),iconHtml:true,label:'Neuen Statuseffekt erstellen',sub:'Eigenen Statuseffekt mit Text oder Regel-Bausteinen bauen',action:'open-cust-st-editor',dataset:{key:''}},
        {sep:true},
        {icon:icon('download','w-3.5 h-3.5'),iconHtml:true,label:'Statuseffekte aus JSON importieren',action:'import-cust-st'},
        ...((Array.isArray(S.customStatusDefs)&&S.customStatusDefs.length)?[{icon:icon('upload','w-3.5 h-3.5'),iconHtml:true,label:'Eigene Statuseffekte exportieren',action:'export-cust-st'}]:[])
      ];
      openCtxMenu({key:'status-add-menu',title:'Statuseffekte konfigurieren',anchorEl:el,align:'right',minWidth:285,showClose:true,items});
      break;
    }
    case 'rest-simple': performSimpleRest(); broadcastSheetStatuses(S); broadcastSheetResources(S, { force: true }); break;
    case 'rest-full': performFullRest(); broadcastSheetStatuses(S); broadcastSheetResources(S, { force: true }); break;
    case 'open-rest-assist': {
      if(CLOUD.viewingRemote){ toast('👁️ Im Ansichtsmodus kann keine Pause/Rast ausgelöst werden.'); break; }
      const kind=el.dataset.kind==='rest'?'rest':'pause';
      UI.restAssist={ kind };
      UI.modal='restAssist';
      renderModal();
      break;
    }
    case 'rest-assist-confirm': {
      if(CLOUD.viewingRemote){ toast('👁️ Im Ansichtsmodus nicht verfügbar.'); break; }
      const raSt=UI.restAssist||{kind:'pause'};
      const isFull=raSt.kind==='rest';
      UI.modal=null; UI.restAssist=null; renderModal();
      if(isFull) performFullRest();
      else performSimpleRest();
      broadcastSheetStatuses(S);
      broadcastSheetResources(S, { force: true });
      break;
    }
    case 'toggle-wound-draft': {
      if(CLOUD.viewingRemote){ toast('👁️ Im Ansichtsmodus können Verwundungen/Traumata nicht bearbeitet werden.'); break; }
      if(!UI.woundDraft||typeof UI.woundDraft!=='object') UI.woundDraft={open:false,kind:'wound',severity:'light',dmgType:'',location:'',source:'',note:''};
      UI.woundDraft.open=!UI.woundDraft.open;
      renderMain();
      break;
    }
    case 'wound-draft-set-kind': {
      if(!UI.woundDraft||typeof UI.woundDraft!=='object') UI.woundDraft={open:true,kind:'wound',severity:'light',dmgType:'',location:'',source:'',note:''};
      UI.woundDraft.kind=el.dataset.kind==='trauma'?'trauma':'wound';
      renderMain();
      break;
    }
    case 'wound-draft-set-sev': {
      if(!UI.woundDraft||typeof UI.woundDraft!=='object') UI.woundDraft={open:true,kind:'wound',severity:'light',dmgType:'',location:'',source:'',note:''};
      const sev=String(el.dataset.sev||'light');
      UI.woundDraft.severity=['light','medium','heavy'].includes(sev)?sev:'light';
      renderMain();
      break;
    }
    case 'add-wound-entry': {
      if(CLOUD.viewingRemote){ toast('👁️ Im Ansichtsmodus können Verwundungen/Traumata nicht eingetragen werden.'); break; }
      const wd=UI.woundDraft||{kind:'wound',severity:'light',dmgType:'',location:'',source:'',note:''};
      const entry=makeWoundEntry({
        kind:wd.kind==='trauma'?'trauma':'wound',
        severity:wd.severity||'light',
        dmgType:wd.dmgType||'',
        location:wd.location||'',
        source:wd.source||'',
        note:wd.note||'',
        auto:false,
        ts:stamp()
      });
      if(!Array.isArray(S.wounds)) S.wounds=[];
      S.wounds.unshift(entry);
      if(S.wounds.length>100) S.wounds.length=100;
      const isT=entry.kind==='trauma';
      const sevTxt=isT
        ?({light:'Leichtes Trauma',medium:'Mittleres Trauma',heavy:'Schweres Trauma'}[entry.severity]||'Trauma')
        :({light:'Leichte Verwundung',medium:'Mittlere Verwundung',heavy:'Schwere Verwundung'}[entry.severity]||'Verwundung');
      const det=[entry.dmgType,entry.location,entry.source].filter(Boolean).join(' • ');
      logChron(`${isT?'🧠':'🩸'} ${sevTxt} eingetragen${det?` (${det})`:''}${entry.note?` — ${entry.note.slice(0,90)}`:''}.`);
      UI.woundDraft={open:false,kind:entry.kind,severity:'light',dmgType:'',location:'',source:'',note:''};
      save(); renderMain();
      toast(`${isT?'🧠':'🩸'} ${sevTxt} hinzugefügt.`);
      break;
    }
    case 'toggle-wound-edit': {
      if(CLOUD.viewingRemote){ toast('👁️ Im Ansichtsmodus nicht bearbeitbar.'); break; }
      const wid=String(el.dataset.id||'').trim();
      UI.woundEditId=UI.woundEditId===wid?null:wid;
      renderMain();
      break;
    }
    case 'del-wound-entry': {
      if(CLOUD.viewingRemote){ toast('👁️ Im Ansichtsmodus nicht bearbeitbar.'); break; }
      const wid=String(el.dataset.id||'').trim();
      if(!Array.isArray(S.wounds)) break;
      const hit=S.wounds.find(w=>w&&w.id===wid);
      if(!hit) break;
      S.wounds=S.wounds.filter(w=>w&&w.id!==wid);
      if(UI.woundEditId===wid) UI.woundEditId=null;
      const isT=hit.kind==='trauma';
      const det=[hit.dmgType,hit.location,hit.source].filter(Boolean).join(' • ');
      logChron(`🩹 ${isT?'Trauma':'Verwundung'} entfernt${det?` (${det})`:''}.`);
      save(); renderMain();
      toast(`🩹 ${isT?'Trauma':'Verwundung'} entfernt.`);
      break;
    }
    case 'clear-burn':{
      if(CLOUD.viewingRemote||!canWriteCurrentSheetToCloud()){
        toast('👁️ Im Ansichtsmodus kann Ausgebrannt nicht zurückgesetzt werden.');
        break;
      }
      const res=String(el.dataset.res||'').trim();
      if(!res) break;
      const n=restoreBurned(res,S);
      if(!n){ toast('Nichts ausgebrannt.'); break; }
      renderAll();
      save();
      toast(`🔥 ${n} ${getResLabel(res)} zurückgegeben.`);
      break;
    }
    case 'reset-regen-ovr':{
      const k=el.dataset.key;
      if(k==='lp') S.secondary.lpRegenOvr='';
      else if(k==='mlp') S.secondary.mlpRegenOvr='';
      save(); renderHeader(); renderMain();
      break;
    }
    case 'insp-step':{
      const d=toInt(el.dataset.d,0);
      S.inspiration=Math.max(0,toInt(S.inspiration,0)+d);
      renderMain(); save(); break;
    }
    case 'use-inspiration':{
      if(S.inspirationActive){toast('✨ Inspiration ist bereits für den nächsten Wurf aktiv!');break;}
      const cur=Math.max(0,toInt(S.inspiration,0));
      if(cur<=0){toast('Keine Inspirations-Stapel verfügbar.');break;}
      S.inspiration=cur-1;
      S.inspirationActive=true;
      logChron(`Inspiration eingesetzt: 1 Stapel verbraucht (verbleibend: ${S.inspiration}) → +1 Vorteil für den nächsten Wurf aktiv.`);
      syncDiceFromSheet(); renderMain(); renderDice(); save();
      toast('✨ Inspiration aktiv (+1 Vorteil für den nächsten Wurf)!');
      break;
    }
    case 'cancel-inspiration':{
      if(!S.inspirationActive) break;
      S.inspirationActive=false;
      S.inspiration=Math.max(0,toInt(S.inspiration,0))+1;
      syncDiceFromSheet(); renderMain(); renderDice(); save();
      toast('↺ Inspiration zurückgelegt (+1 Stapel).');
      break;
    }
    case 'prep-set-kind':{
      const k=String(el.dataset.kind||'attr');
      UI.prepDraftKind=['attr','skill','action'].includes(k)?k:'attr';
      if(UI.prepDraftKind==='attr') UI.prepDraftN=1;
      else if(UI.prepDraftKind==='skill') UI.prepDraftN=2;
      else {
        const pid=String(UI.prepDraftActionPowerId||'').trim();
        const pw=pid?(S.powers||[]).find(x=>x&&x.id===pid):null;
        const isBasis=pw&&((Array.isArray(pw.tags)&&pw.tags.some(t=>String(t).toLowerCase()==='basisaktion'))||String(pw.templateId||'').startsWith('umwf')||String(pw.templateId||'').startsWith('basis_'));
        UI.prepDraftN=isBasis?1:2;
      }
      renderMain();
      break;
    }
    case 'prep-add':{
      if(!Array.isArray(S.preparations)) S.preparations=[];
      const kind=['attr','skill','action'].includes(UI.prepDraftKind)?UI.prepDraftKind:'attr';
      const defaultNForKind=kind==='attr'?1:2;
      const prepN=()=>Math.max(0,Math.min(10,toInt(($('inpPrepN')||{}).value ?? UI.prepDraftN,defaultNForKind)));
      if(kind==='attr'){
        const sel=$('selPrepAttr');
        const ak=sel?sel.value:UI.prepDraftAttr;
        if(!ATTRS.some(a=>a.k===ak)){toast('⚠️ Bitte ein gültiges Attribut wählen.');break;}
        UI.prepDraftAttr=ak;
        if(S.preparations.some(p=>p&&p.kind==='attr'&&p.attrKey===ak)){
          toast(`ℹ️ Attribut (${ak}) ist bereits vorbereitet.`);
          break;
        }
        const nVal=prepN();
        S.preparations.push({id:uid(),kind:'attr',attrKey:ak,skillId:'',skillName:'',actionText:'',powerId:'',actionTier:'',n:nVal});
        toast(`🎯 Vorbereitung aktiv: Attribut (${ak}) (+${nVal} Test-/Skal.-Vorteil${nVal===1?'':'e'})`);
      }else if(kind==='skill'){
        const sel=$('selPrepSkill');
        const sid=sel?sel.value:UI.prepDraftSkillId;
        const sk=(S.skills||[]).find(s=>s&&s.id===sid);
        if(!sk){toast('⚠️ Bitte eine Fertigkeit wählen.');break;}
        UI.prepDraftSkillId=sk.id;
        if(S.preparations.some(p=>p&&p.kind==='skill'&&p.skillId===sk.id)){
          toast(`ℹ️ Fertigkeit (${sk.name}) ist bereits vorbereitet.`);
          break;
        }
        const nVal=prepN();
        S.preparations.push({id:uid(),kind:'skill',attrKey:'',skillId:sk.id,skillName:String(sk.name||'').trim(),actionText:'',powerId:'',actionTier:'',n:nVal});
        toast(`🎯 Vorbereitung aktiv: Fertigkeit (${sk.name}) (+${nVal} Test-/Skal.-Vorteil${nVal===1?'':'e'})`);
      }else{
        const selAct=$('selPrepActionPower');
        const inp=$('inpPrepAction');
        const rawPid=String(selAct?selAct.value:(UI.prepDraftActionPowerId||'')).trim();
        const linkedPw=rawPid?(S.powers||[]).find(x=>x&&x.id===rawPid):null;
        const isBasis=linkedPw&&((Array.isArray(linkedPw.tags)&&linkedPw.tags.some(t=>String(t).toLowerCase()==='basisaktion'))||String(linkedPw.templateId||'').startsWith('umwf')||String(linkedPw.templateId||'').startsWith('basis_'));
        const actionTier=linkedPw?(isBasis?'basisaktion':'learned'):'';
        const txt=linkedPw?String(linkedPw.name||'').trim().slice(0,120):String(inp?inp.value:UI.prepDraftAction).trim().slice(0,120);
        const nVal=Math.max(0,Math.min(10,toInt(($('inpPrepN')||{}).value ?? UI.prepDraftN,isBasis?1:2)));
        S.preparations.push({id:uid(),kind:'action',attrKey:'',skillId:'',skillName:'',actionText:txt,powerId:linkedPw?linkedPw.id:'',actionTier,n:nVal});
        UI.prepDraftAction='';
        UI.prepDraftActionPowerId='';
        toast(`🎯 Vorbereitung aktiv: ${txt?`Aktion (${txt})`:'Aktion'} (+${nVal} Test-/Skal.-Vorteil${nVal===1?'':'e'})`);
      }
      D.prepPaused=false;
      invalidateModsCache(); syncDiceFromSheet(); renderMain(); renderDice(); save();
      break;
    }
    case 'prep-remove':{
      const pid=String(el.dataset.id||'').trim();
      if(!Array.isArray(S.preparations)||!pid) break;
      S.preparations=S.preparations.filter(p=>p&&p.id!==pid);
      invalidateModsCache(); syncDiceFromSheet(); renderMain(); renderDice(); save();
      break;
    }
    case 'prep-clear-all':{
      S.preparations=[];
      D.prepPaused=false;
      invalidateModsCache(); syncDiceFromSheet(); renderMain(); renderDice(); save();
      toast('↺ Alle Vorbereitungen entfernt.');
      break;
    }
    case 'dice-toggle-prep-pause':{
      D.prepPaused=!D.prepPaused;
      applyDiceAutoAdvDis(false);
      renderDice();
      break;
    }
    case 'dice-consume-prep':{
      const pid=String(el.dataset.id||'').trim();
      if(Array.isArray(S.preparations)&&pid){
        S.preparations=S.preparations.filter(p=>p&&p.id!==pid);
      }
      D.prepPaused=false;
      invalidateModsCache(); syncDiceFromSheet(); renderMain(); renderDice(); save();
      toast('✓ Vorbereitung verbraucht.');
      break;
    }
    case 'toggle-dice-aim':{
      D.aimActive=!D.aimActive;
      if(D.aimActive&&!String(D.aimZone||'').trim()){
        const opp=D.dMode==='character'?resolveOpponentComparison('Trefferwurf'):null;
        D.aimZone=resolveDiceAimInfo(opp).zoneName;
      }
      applyDiceAutoAdvDis(false);
      renderDice();
      break;
    }
    case 'dice-aim-zone':{
      D.aimActive=true;
      D.aimZone=String(el.dataset.zone||'').trim();
      D.aimSizeOvr='auto';
      applyDiceAutoAdvDis(false);
      renderDice();
      break;
    }
    case 'dice-aim-ovr':{
      const ovr=String(el.dataset.ovr||'auto').trim();
      D.aimSizeOvr=['groß','normal','klein'].includes(ovr)?ovr:'auto';
      applyDiceAutoAdvDis(false);
      renderDice();
      break;
    }
    case 'toggle-status-sec': {
      const next=!isTab1SecCollapsed('status');
      UI.tab1.status=next;
      if(!isTab1PhoneDefault()){S.statusCollapsed=next; save(false);}
      renderMain();
      break;
    }
    case 'toggle-status-ext': {
      UI.statusExtOpen=!UI.statusExtOpen;
      renderMain();
      break;
    }
    case 'toggle-t1-sec': {
      const sec=String(el.dataset.sec||'');
      if(!sec||!Object.prototype.hasOwnProperty.call(UI.tab1,sec)) break;
      const next=!isTab1SecCollapsed(sec);
      UI.tab1[sec]=next;
      if(sec==='attrs'){
        if(!next) UI.tab1.attrPairs={ST_KO:true,PR_GW:true,WA_IN:true,AU_WK:true};
        else UI.tab1.attrPairs={};
      }
      renderMain();
      break;
    }
    case 'char-size-ovr-step': {
      if(!S.charSize||typeof S.charSize!=='object') S.charSize={level:0,ovr:'',customLevels:[]};
      const cur=String(S.charSize.ovr??'').trim()!==''?toInt(S.charSize.ovr,toInt(S.charSize.level,0)):toInt(S.charSize.level,0);
      const next=cur+toInt(el.dataset.d,0);
      S.charSize.ovr=(next===toInt(S.charSize.level,0))?'':String(next);
      renderMain(); if(D.open){applyDiceAutoAdvDis(false);renderDice();} save();
      break;
    }
    case 'char-size-ovr-reset': {
      if(!S.charSize||typeof S.charSize!=='object') S.charSize={level:0,ovr:'',customLevels:[]};
      S.charSize.ovr='';
      renderMain(); if(D.open){applyDiceAutoAdvDis(false);renderDice();} save();
      break;
    }
    case 'char-size-add-custom': {
      if(!S.charSize||typeof S.charSize!=='object') S.charSize={level:0,ovr:'',customLevels:[]};
      if(!Array.isArray(S.charSize.customLevels)) S.charSize.customLevels=[];
      const lvlInp=$('inpCharSizeNewLvl'), lblInp=$('inpCharSizeNewLbl');
      const rawLvl=String(lvlInp?.value||'').trim(), rawLbl=String(lblInp?.value||'').trim();
      if(rawLvl===''||!Number.isFinite(Number(rawLvl))){toast('⚠️ Bitte eine gültige ganze Zahl als Größenstufe eingeben (z. B. +3 oder -3).');break;}
      if(!rawLbl){toast('⚠️ Bitte eine Bezeichnung für die Größenstufe eingeben (z. B. Riesig).');break;}
      const lv=toInt(rawLvl,0);
      S.charSize.customLevels=S.charSize.customLevels.filter(x=>x&&toInt(x.level,NaN)!==lv);
      S.charSize.customLevels.push({level:lv,label:rawLbl});
      S.charSize.customLevels.sort((a,b)=>a.level-b.level);
      S.charSize.level=lv;
      S.charSize.ovr='';
      renderMain(); if(D.open){applyDiceAutoAdvDis(false);renderDice();} save();
      toast(`📏 Größenstufe „${rawLbl} (${lv>0?'+'+lv:lv})“ hinzugefügt & ausgewählt.`);
      break;
    }
    case 'char-size-del-custom': {
      if(!S.charSize||!Array.isArray(S.charSize.customLevels)) break;
      const lv=toInt(el.dataset.level,NaN);
      if(!Number.isFinite(lv)) break;
      S.charSize.customLevels=S.charSize.customLevels.filter(x=>x&&toInt(x.level,NaN)!==lv);
      renderMain(); if(D.open){applyDiceAutoAdvDis(false);renderDice();} save();
      toast('🗑️ Eigene Größenstufe entfernt.');
      break;
    }
    case 'toggle-attr-pair': {
      const grp=String(el.dataset.group||'');
      if(!grp) break;
      if(!UI.tab1.attrPairs) UI.tab1.attrPairs={};
      if(isTab1SecCollapsed('attrs')) UI.tab1.attrPairs[grp]=!UI.tab1.attrPairs[grp];
      else UI.tab1.attrPairs[grp]=!(UI.tab1.attrPairs[grp]!==false);
      renderMain();
      break;
    }
    case 'toggle-ini-automode': {
      S.iniAutoMode = S.iniAutoMode === 'manual' ? 'deploy_only' : 'manual';
      renderMain(); renderHeader(); updateInitiativeUI(); save();
      toast(S.iniAutoMode === 'manual'
        ? '✋ Alle automatischen Initiative-Tracker AUS: Du steuerst alles manuell!'
        : '⚡ Automatische Initiative-Tracker AN: Runden-Aktionen, Timer & Trigger laufen automatisch.');
      break;
    }
    case 'detach-status-timer': {
      const k=el.dataset.key;
      if(k){
        detachStatusTimer(k, S);
        renderMain(); renderHeader(); save();
        toast('📌 Timer gelöst – Statuseffekt bleibt manuell aktiv (Ini ändert ihn nicht mehr).');
      }
      break;
    }
    case 'toggle-status-eff': {
      const k=el.dataset.key, def=findStatusDef(k, S); if(!def) break;
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      if(!S.statusEffects[k]) S.statusEffects[k]={active:false,stacks:1,iniDir:k==='abgelenkt'?-1:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
      const st=S.statusEffects[k];
      withPoolSync(()=>{
        st.active=!st.active;
        st.source='manual';
        if(!st.active) st.failCount=0;
        if(st.active&&def.hasIniChoice) UI.statusIniPromptKey=k;
        else if(!st.active&&UI.statusIniPromptKey===k) UI.statusIniPromptKey='';
      });
      detachStatusTimer(k, S);
      syncLiveCalculations(); renderMain(); renderHeader(); renderDice(); broadcastSheetStatuses(S); save();
      break;
    }
    case 'set-status-inidir':
    case 'confirm-status-inidir': {
      const k=el.dataset.key, dir=normIniDir(el.dataset.dir,k==='abgelenkt'?-1:1), def=findStatusDef(k,S); if(!def) break;
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      if(!S.statusEffects[k]) S.statusEffects[k]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
      const st=S.statusEffects[k];
      withPoolSync(()=>{
        st.iniDir=dir;
        st.active=true;
        if(UI.statusIniPromptKey===k) UI.statusIniPromptKey='';
      });
      invalidateModsCache();
      syncLiveCalculations(); renderMain(); renderHeader(); renderDice(); broadcastSheetStatuses(S); save();
      break;
    }
    case 'set-status-stack': {
      const k=el.dataset.key, val=Math.max(1,toInt(el.dataset.val,1));
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      if(!S.statusEffects[k]&&findStatusDef(k,S)) S.statusEffects[k]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
      if(S.statusEffects[k]){
        withPoolSync(()=>{S.statusEffects[k].stacks=val;});
        syncLiveCalculations(); renderMain(); renderHeader(); renderDice(); broadcastSheetStatuses(S); save();
      }
      break;
    }
    case 'step-status-stack': {
      const k=el.dataset.key, d=toInt(el.dataset.d,0);
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      if(!S.statusEffects[k]&&findStatusDef(k,S)) S.statusEffects[k]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
      if(S.statusEffects[k]){
        withPoolSync(()=>{S.statusEffects[k].stacks=Math.max(1,toInt(S.statusEffects[k].stacks,1)+d);});
        syncLiveCalculations(); renderMain(); renderHeader(); renderDice(); broadcastSheetStatuses(S); save();
      }
      break;
    }
    case 'reset-status-ovr': {
      const k=el.dataset.key, fld=el.dataset.field;
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      if(S.statusEffects[k]){
        withPoolSync(()=>{if(fld==='stat')S.statusEffects[k].statOvr='';else if(fld==='adv')S.statusEffects[k].advOvr='';});
        syncLiveCalculations(); renderMain(); renderHeader(); renderDice(); save();
      }
      break;
    }
    case 'reset-all-status': {
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      withPoolSync(()=>{
        Object.keys(S.statusEffects).forEach(sk=>{
          if(S.statusEffects[sk]){
            S.statusEffects[sk].active=false;
            S.statusEffects[sk].source='manual';
            S.statusEffects[sk].failCount=0;
          }
          detachStatusTimer(sk,S);
        });
        UI.statusIniPromptKey='';
      });
      syncLiveCalculations(); renderMain(); renderHeader(); renderDice(); broadcastSheetStatuses(S); save();
      toast('Alle Statuseffekte deaktiviert');
      break;
    }
    case 'open-cust-st-editor': {
      const key=String(el.dataset.key||'').trim();
      const existing=key?(S.customStatusDefs||[]).find(d=>d&&d.k===key):null;
      if(existing){
        UI.custStDraft={...clone(existing),editingKey:existing.k};
      }else{
        const nid=uid();
        UI.custStDraft={
          editingKey:'',
          id:nid,
          k:'cust_'+nid,
          name:'',
          polarity:'neg',
          icon:'✨',
          color:'#a855f7',
          desc:'',
          stackable:true,
          maxStacksExpr:'',
          stackDecayMode:'refresh_all',
          defaultDurType:'',
          defaultDurN:1,
          defaultDurOwner:'target',
          isResource:false,
          modules:[]
        };
      }
      UI.modal='customStatusEditor';
      renderModal();
      break;
    }
    case 'open-cust-st-templates': {
      UI.modal='customStatusTemplates';
      renderModal();
      break;
    }
    case 'add-cust-st-tpl': {
      const tplId=String(el.dataset.tpl||'').trim();
      const tpl=CUSTOM_STATUS_TEMPLATES.find(t=>t.tplId===tplId);
      if(!tpl) break;
      if(!Array.isArray(S.customStatusDefs)) S.customStatusDefs=[];
      const nid=uid();
      const def=normCustomStatusDef({...clone(tpl),id:nid,k:'cust_'+nid});
      if(def){
        S.customStatusDefs.push(def);
        if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
        S.statusEffects[def.k]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
        UI.statusExtOpen=true;
        invalidateModsCache();
        renderMain(); renderModal(); save();
        toast(`✓ Vorlage „${def.name}“ hinzugefügt!`);
      }
      break;
    }
    case 'add-all-cust-st-tpls': {
      if(!Array.isArray(S.customStatusDefs)) S.customStatusDefs=[];
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      const existingNames=new Set(S.customStatusDefs.map(d=>String(d?.name||'').trim().toLowerCase()));
      const enabledOpt=new Set(getEnabledOptionalStatusKeys(S));
      let added=0;
      OPTIONAL_STATUS_KEYS.forEach(k=>{
        if(!enabledOpt.has(k)){
          setOptionalStatusEnabled(k,true,S);
          added++;
        }
      });
      CUSTOM_STATUS_TEMPLATES.forEach(tpl=>{
        if(existingNames.has(String(tpl.name||'').trim().toLowerCase())) return;
        const nid=uid();
        const def=normCustomStatusDef({...clone(tpl),id:nid,k:'cust_'+nid});
        if(def){
          S.customStatusDefs.push(def);
          S.statusEffects[def.k]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
          added++;
        }
      });
      UI.statusExtOpen=true;
      invalidateModsCache();
      renderMain(); renderModal(); save();
      toast(added?`✓ ${added} Statuseffekt-Vorlage(n) hinzugefügt!`:`Alle ${OPTIONAL_STATUS_KEYS.length+CUSTOM_STATUS_TEMPLATES.length} Vorlagen sind bereits vorhanden.`);
      break;
    }
    case 'cst-set': {
      if(!UI.custStDraft) break;
      const fld=el.dataset.field, v=el.dataset.val;
      if(fld==='polarity'){
        UI.custStDraft.polarity=['pos','neg','neutral'].includes(v)?v:'neg';
        UI.custStDraft.isPos=UI.custStDraft.polarity==='pos';
      }else if(fld==='icon') UI.custStDraft.icon=String(v||'✨');
      else if(fld==='color'&&isHex(v)) UI.custStDraft.color=v;
      renderModal();
      break;
    }
    case 'cst-toggle': {
      if(!UI.custStDraft) break;
      const fld=el.dataset.field;
      if(fld==='stackable') UI.custStDraft.stackable=UI.custStDraft.stackable===false?true:false;
      else if(fld==='isResource') UI.custStDraft.isResource=!UI.custStDraft.isResource;
      renderModal();
      break;
    }
    case 'cst-mod-add': {
      if(!UI.custStDraft) break;
      if(!Array.isArray(UI.custStDraft.modules)) UI.custStDraft.modules=[];
      const mt=String(el.dataset.mtype||'').trim();
      const defaults={
        stat:{type:'stat',target:'LP (akt. & max.)',val:'+2',perStack:true,signChoice:false},
        roll_mod:{type:'roll_mod',kind:'dis',val:1,perStack:false,scope:'all',attrKey:'PR',attrKeys:['PR','GW'],skillName:'',situational:false,sitLabel:''},
        roll_twice:{type:'roll_twice',pick:'lowest',scope:'all'},
        damage_mod:{type:'damage_mod',dir:'outgoing',pool:'all',val:1,perStack:true,dmgTypes:''},
        trigger:{type:'trigger',event:'turnStart',action:'heal',delta:1,expr:'LP-Regen',res:'lp_mlp_regen',dmgType:'',overMax:false,useProtection:true,note:''},
        shake_off:{type:'shake_off',event:'turnEnd',attrKey:'WK',diff:50,advPerFail:1,removeMode:'all'},
        rest_rule:{type:'rest_rule',blockLpRegen:false,blockMlpRegen:true},
        alias:{type:'alias',keys:[]}
      };
      const created=normCustomStatusModule(defaults[mt]);
      if(created){
        UI.custStDraft.modules.push(created);
        renderModal();
      }
      break;
    }
    case 'cst-mod-move': {
      if(!UI.custStDraft||!Array.isArray(UI.custStDraft.modules)) break;
      const mIdx=toInt(el.dataset.midx,-1), dir=toInt(el.dataset.dir,0);
      const nxt=mIdx+dir;
      if(mIdx>=0&&nxt>=0&&nxt<UI.custStDraft.modules.length){
        [UI.custStDraft.modules[mIdx],UI.custStDraft.modules[nxt]]=[UI.custStDraft.modules[nxt],UI.custStDraft.modules[mIdx]];
        renderModal();
      }
      break;
    }
    case 'cst-mod-rm': {
      if(!UI.custStDraft||!Array.isArray(UI.custStDraft.modules)) break;
      const mIdx=toInt(el.dataset.midx,-1);
      if(mIdx>=0&&mIdx<UI.custStDraft.modules.length){
        UI.custStDraft.modules.splice(mIdx,1);
        renderModal();
      }
      break;
    }
    case 'cst-mod-toggle': {
      if(!UI.custStDraft||!Array.isArray(UI.custStDraft.modules)) break;
      const mIdx=toInt(el.dataset.midx,-1), fld=el.dataset.field;
      const mod=UI.custStDraft.modules[mIdx];
      if(mod&&['perStack','situational','signChoice','overMax','useProtection','blockLpRegen','blockMlpRegen'].includes(fld)){
        mod[fld]=fld==='useProtection'?(mod.useProtection===false?true:false):!mod[fld];
        renderModal();
      }
      break;
    }
    case 'cst-mod-attr-toggle': {
      if(!UI.custStDraft||!Array.isArray(UI.custStDraft.modules)) break;
      const mIdx=toInt(el.dataset.midx,-1), ak=String(el.dataset.attr||'').trim().toUpperCase();
      const mod=UI.custStDraft.modules[mIdx];
      if(mod&&mod.type==='roll_mod'&&ATTRS.some(a=>a.k===ak)){
        const cur=Array.isArray(mod.attrKeys)&&mod.attrKeys.length?[...mod.attrKeys]:(mod.attrKey?[mod.attrKey]:[]);
        const idx=cur.indexOf(ak);
        if(idx>=0){
          if(cur.length>1) cur.splice(idx,1);
        }else cur.push(ak);
        mod.attrKeys=cur;
        mod.attrKey=cur[0]||'';
        renderModal();
      }
      break;
    }
    case 'cst-mod-attr-preset': {
      if(!UI.custStDraft||!Array.isArray(UI.custStDraft.modules)) break;
      const mIdx=toInt(el.dataset.midx,-1);
      const list=String(el.dataset.attrs||'').split(',').map(s=>s.trim().toUpperCase()).filter(k=>ATTRS.some(a=>a.k===k));
      const mod=UI.custStDraft.modules[mIdx];
      if(mod&&mod.type==='roll_mod'&&list.length){
        mod.attrKeys=[...new Set(list)];
        mod.attrKey=mod.attrKeys[0]||'';
        renderModal();
      }
      break;
    }
    case 'cst-mod-expr-preset': {
      if(!UI.custStDraft||!Array.isArray(UI.custStDraft.modules)) break;
      const mIdx=toInt(el.dataset.midx,-1), expr=String(el.dataset.expr||'').trim();
      const mod=UI.custStDraft.modules[mIdx];
      if(mod&&mod.type==='trigger'){
        mod.expr=expr;
        if(/^[+-]?\d+$/.test(expr)) mod.delta=parseInt(expr,10);
        renderModal();
      }
      break;
    }
    case 'run-cust-st-triggers': {
      const key=String(el.dataset.key||'').trim();
      const res=runCustomStatusTriggersManual(key,'',S);
      if(res.notes.length||res.reminders.length){
        syncLiveCalculations(); renderMain(); renderHeader(); renderDice(); save();
        toast(`⚡ ${[...res.notes,...res.reminders].join(' • ')}`,4500);
      }else{
        toast('ℹ️ Keine auslösbaren Trigger-Effekte aktiv.');
      }
      break;
    }
    case 'cst-alias-rm': {
      if(!UI.custStDraft||!Array.isArray(UI.custStDraft.modules)) break;
      const mIdx=toInt(el.dataset.midx,-1), rk=String(el.dataset.key||'').trim();
      const mod=UI.custStDraft.modules[mIdx];
      if(mod&&Array.isArray(mod.keys)){
        mod.keys=mod.keys.filter(x=>x!==rk);
        renderModal();
      }
      break;
    }
    case 'save-cust-st': {
      const dr=UI.custStDraft;
      if(!dr) break;
      const nm=String(dr.name||'').trim();
      if(!nm){ toast('⚠️ Bitte einen Namen für den Statuseffekt eingeben.'); break; }
      const def=normCustomStatusDef({...dr,name:nm});
      if(!def) break;
      if(!Array.isArray(S.customStatusDefs)) S.customStatusDefs=[];
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      const editKey=String(dr.editingKey||'').trim();
      const idx=editKey?S.customStatusDefs.findIndex(d=>d&&d.k===editKey):-1;
      if(idx>=0) S.customStatusDefs[idx]=def;
      else S.customStatusDefs.push(def);
      if(!S.statusEffects[def.k]) S.statusEffects[def.k]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
      UI.custStDraft=null;
      UI.modal=null;
      UI.statusExtOpen=true;
      invalidateModsCache();
      renderAll();
      broadcastSheetStatuses(S);
      toast(`✓ Statuseffekt „${def.name}“ gespeichert!`);
      break;
    }
    case 'del-cust-st': {
      const key=String(el.dataset.key||'').trim();
      const def=(S.customStatusDefs||[]).find(d=>d&&d.k===key);
      if(!def) break;
      if(!confirm(`Benutzerdefinierten Statuseffekt „${def.name}“ wirklich löschen?`)) break;
      withPoolSync(()=>{
        S.customStatusDefs=(S.customStatusDefs||[]).filter(d=>d&&d.k!==key);
        if(S.statusEffects?.[key]) delete S.statusEffects[key];
        detachStatusTimer(key,S);
      });
      invalidateModsCache();
      syncLiveCalculations(); renderMain(); renderHeader(); renderDice(); broadcastSheetStatuses(S); save();
      toast(`🗑️ „${def.name}“ gelöscht`);
      break;
    }
    case 'dup-cust-st': {
      const key=String(el.dataset.key||'').trim();
      const idx=(S.customStatusDefs||[]).findIndex(d=>d&&d.k===key);
      if(idx<0) break;
      const orig=S.customStatusDefs[idx];
      const nid=uid();
      const copy=normCustomStatusDef({...clone(orig),id:nid,k:'cust_'+nid,name:`${orig.name} (Kopie)`});
      if(copy){
        S.customStatusDefs.splice(idx+1,0,copy);
        if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
        S.statusEffects[copy.k]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
        renderMain(); save();
        toast(`📄 „${copy.name}“ erstellt`);
      }
      break;
    }
    case 'move-cust-st': {
      const key=String(el.dataset.key||'').trim(), dir=toInt(el.dataset.dir,0);
      const list=S.customStatusDefs||[], idx=list.findIndex(d=>d&&d.k===key);
      const next=idx+dir;
      if(idx>=0&&next>=0&&next<list.length){
        [list[idx],list[next]]=[list[next],list[idx]];
        renderMain(); save();
      }
      break;
    }
    case 'toggle-cust-st-pause': {
      const key=String(el.dataset.key||'').trim();
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      if(!S.statusEffects[key]&&findStatusDef(key,S)) S.statusEffects[key]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
      if(S.statusEffects[key]){
        withPoolSync(()=>{ S.statusEffects[key].rulesPaused=!S.statusEffects[key].rulesPaused; });
        invalidateModsCache();
        syncLiveCalculations(); renderMain(); renderHeader(); renderDice(); save();
        toast(S.statusEffects[key].rulesPaused?'⏸ Systemische Bausteine pausiert (rein visuell)':'▶ Systemische Bausteine wieder aktiv');
      }
      break;
    }
    case 'step-cust-st-fail': {
      const key=String(el.dataset.key||'').trim(), d=toInt(el.dataset.d,0);
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      if(!S.statusEffects[key]&&findStatusDef(key,S)) S.statusEffects[key]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
      if(S.statusEffects[key]){
        S.statusEffects[key].failCount=Math.max(0,toInt(S.statusEffects[key].failCount,0)+d);
        renderMain(); save();
      }
      break;
    }
    case 'roll-cust-st-shakeoff': {
      openStatusShakeOffRoll(String(el.dataset.key||'').trim());
      break;
    }
    case 'clear-dice-shakeoff': {
      D.shakeOffKey='';
      renderDice();
      break;
    }
    case 'apply-shakeoff-result': {
      const key=String(el.dataset.key||'').trim(), outcome=String(el.dataset.outcome||'').trim();
      const def=findStatusDef(key,S);
      if(!def) break;
      if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
      if(!S.statusEffects[key]) S.statusEffects[key]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
      const soMod=(Array.isArray(def.modules)?def.modules:[]).find(m=>m&&m.type==='shake_off')||{removeMode:'all',advPerFail:1};
      if(outcome==='success'){
        withPoolSync(()=>{
          if(soMod.removeMode==='one'&&toInt(S.statusEffects[key].stacks,1)>1){
            S.statusEffects[key].stacks=Math.max(1,toInt(S.statusEffects[key].stacks,1)-1);
          }else{
            S.statusEffects[key].active=false;
            S.statusEffects[key].source='manual';
            detachStatusTimer(key,S);
          }
          S.statusEffects[key].failCount=0;
        });
        D.shakeOffKey='';
        D.advAdj=0;
        invalidateModsCache();
        syncLiveCalculations(); renderMain(); renderHeader(); renderDice(); broadcastSheetStatuses(S); save();
        toast(`✓ „${def.name}“ abgeschüttelt!`);
      }else{
        S.statusEffects[key].failCount=Math.max(0,toInt(S.statusEffects[key].failCount,0)+1);
        const fAdv=S.statusEffects[key].failCount*Math.max(0,toInt(soMod.advPerFail,1));
        D.advAdj=fAdv;
        renderMain(); renderDice(); save();
        toast(`✗ Fehlversuch #${S.statusEffects[key].failCount} gespeichert (nächster Test +${fAdv}V).`);
      }
      break;
    }
    case 'set-dice-rolltwice-ovr': {
      const v=String(el.dataset.val||'auto');
      D.rollTwiceOvr=['auto','off','lowest','highest'].includes(v)?v:'auto';
      renderDice();
      break;
    }
    case 'export-cust-st': {
      const arr=Array.isArray(S.customStatusDefs)?S.customStatusDefs:[];
      if(!arr.length){ toast('Keine benutzerdefinierten Statuseffekte zum Exportieren.'); break; }
      const payload=JSON.stringify({schema:'scherbensturm_custom_statuses_v1',exportedAt:stamp(),items:arr},null,2);
      const blob=new Blob([payload],{type:'application/json'});
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url; a.download=`scherbensturm-statuseffekte-${(S.profile?.name||'charakter').toLowerCase().replace(/[^a-z0-9]+/g,'-')}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      toast(`📤 ${arr.length} Statuseffekt(e) exportiert!`);
      break;
    }
    case 'import-cust-st': {
      const inp=document.createElement('input');
      inp.type='file'; inp.accept='application/json,.json';
      inp.onchange=()=>{
        const f=inp.files?.[0];
        if(!f) return;
        const r=new FileReader();
        r.onload=()=>{
          try{
            const parsed=JSON.parse(String(r.result||''));
            const rawItems=Array.isArray(parsed)?parsed:(Array.isArray(parsed?.items)?parsed.items:[]);
            if(!rawItems.length){ toast('⚠️ Keine Statuseffekte in dieser Datei gefunden.'); return; }
            if(!Array.isArray(S.customStatusDefs)) S.customStatusDefs=[];
            if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
            let added=0;
            rawItems.forEach(item=>{
              const nid=uid();
              const def=normCustomStatusDef({...item,id:nid,k:'cust_'+nid});
              if(def){
                S.customStatusDefs.push(def);
                S.statusEffects[def.k]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
                added++;
              }
            });
            UI.statusExtOpen=true;
            invalidateModsCache();
            renderMain(); save();
            toast(`📥 ${added} Statuseffekt(e) importiert!`);
          }catch(err){
            toast('⚠️ Ungültige JSON-Datei.');
          }
        };
        r.readAsText(f);
      };
      inp.click();
      break;
    }
    case 'switch-qtab': S.quickTab=el.dataset.qtab; renderMain(); save(false); break;
    case 'toggle-tr': {const k=el.dataset.attr,idx=+el.dataset.idx,a=S.attributes[k],nx=a.tr.lastIndexOf(true)===idx?idx-1:idx;withPoolSync(()=>{a.tr=TR_DEFS.map(b=>b.i<=nx);});logChron(`Training (${el.dataset.src}): ${k} → ${nx<0?'0':`Block ${nx+1}`}.`);syncDiceFromSheet();renderAll();break;}
    case 'toggle-tr-grp': {const k=el.dataset.attr;if(!S.chrTrExpanded)S.chrTrExpanded={};S.chrTrExpanded[k]=!S.chrTrExpanded[k];renderMain();save(false);break;}
    case 'toggle-all-tr-grp': {const v=el.dataset.val==='1';if(!S.chrTrExpanded)S.chrTrExpanded={};ATTRS.forEach(a=>{S.chrTrExpanded[a.k]=v;});renderMain();save(false);break;}
    case 'gift-tr-attr': {
      const k=el.dataset.attr,a=S.attributes[k];
      if(a){
        const actBlocks=TR_DEFS.filter(b=>a.tr[b.i]);
        const allGift=actBlocks.length>0&&actBlocks.every(b=>{const tc=getTrCost(k,b.i);return tc.manual&&tc.sp===0&&tc.msp===0;});
        if(allGift){
          TR_DEFS.forEach(b=>{a.trSp[b.i]=null;a.trMsp[b.i]=null;});
          renderAll();toast(`Standard-Trainingskosten für ${k} wiederhergestellt`);
        }else{
          TR_DEFS.forEach(b=>{if(a.tr[b.i]){a.trSp[b.i]=0;a.trMsp[b.i]=0;}});
          renderAll();toast(`Alle aktiven Stufen von ${k} auf 0 SP gesetzt`);
        }
      }
      break;
    }
    case 'gift-tr': {
      const k=el.dataset.attr,a=S.attributes[k],i=+el.dataset.idx;
      if(a){
        const tc=getTrCost(k,i);
        if(tc.manual&&tc.sp===0&&tc.msp===0){
          a.trSp[i]=null;a.trMsp[i]=null;
          renderAll();toast(`${k} Block ${i+1}: Standardkosten wiederhergestellt`);
        }else{
          a.trSp[i]=0;a.trMsp[i]=0;
          renderAll();toast(`${k} Block ${i+1} auf 0 SP gesetzt`);
        }
      }
      break;
    }
    case 'toggle-chrsec-collapse': {if(!S.chrSecMeta)S.chrSecMeta=makeChrSecMeta();const m=S.chrSecMeta[el.dataset.sec];if(m){m.collapsed=!m.collapsed;renderMain();save(false);}break;}
    case 'collapse-all-chr': {const v=el.dataset.val==='1';if(!S.chrSecMeta)S.chrSecMeta=makeChrSecMeta();DEF_CHR_SEC_ORDER.forEach(k=>{if(S.chrSecMeta[k])S.chrSecMeta[k].collapsed=v;});renderMain();save(false);break;}
    case 'open-chrsec-menu': openChrSecMenu(el,el.dataset.sec); break;
    case 'open-chrpw-menu': openChrPwMenu(el,el.dataset.kind,el.dataset.id); break;
    case 'open-chrsec-color': if(!S.chrSecMeta)S.chrSecMeta=makeChrSecMeta(); openDualColorModal('chrsec',el.dataset.sec,el.dataset.cmode); break;
    case 'sec-step': {
      const f=el.dataset.field, d=Number(el.dataset.delta);
      let next=toInt(S.secondary[f])+d;
      const resMap={lpCurrent:'lp',mlpCurrent:'mlp',apCurrent:'ap',mapCurrent:'map'};
      const rKey=resMap[f];
      if(rKey&&d>0){
        const cap=getEffectivePoolCap(rKey);
        if(cap.reserved>0&&next>cap.effMax){
          next=cap.effMax;
          toast(`🔒 ${cap.reserved} ${getResLabel(rKey)} reserviert (max. ${cap.effMax}/${cap.fullMax}) – zum Freigeben Reservierung aufheben.`);
        }
      }
      S.secondary[f]=next; renderMain(); save(); break;
    }
    case 'cres-step': {
      const d=Number(el.dataset.delta);
      let next=toInt(S.customRes.current)+d;
      if(d>0){
        const cap=getEffectivePoolCap('cres');
        if(cap.reserved>0&&next>cap.effMax){
          next=cap.effMax;
          toast(`🔒 ${cap.reserved} ${getResLabel('cres')} reserviert (max. ${cap.effMax}/${cap.fullMax}) – zum Freigeben Reservierung aufheben.`);
        }
      }
      S.customRes.current=next; renderMain(); save(); break;
    }
    case 'add-extra-sec': if(!Array.isArray(S.extraSecList))S.extraSecList=[]; S.extraSecList.push(makeExtraSec(S.extraSecList.length+1)); renderMain(); save(); toast('Sekundärattribut hinzugefügt'); break;
    case 'ask-del-extra-sec': UI.confirmDelExSecId=el.dataset.id; renderMain(); break;
    case 'cancel-del-extra-sec': UI.confirmDelExSecId=null; renderMain(); break;
    case 'confirm-del-extra-sec': {
      const id=el.dataset.id, ex=(S.extraSecList||[]).find(x=>x.id===id);
      UI.confirmDelExSecId=null;
      if(ex){
        const nm=getExtraSecName(ex);
        purgeExtraSecFromPowers(nm,id);
        S.extraSecList=(S.extraSecList||[]).filter(x=>x.id!==id);
        S.useResList=(S.useResList||[]).filter(r=>r!=='ex_'+id);
        renderAll();
        toast(`Sekundärattribut „${nm}“ & zugehörige Effekt-Bausteine entfernt`);
      }
      break;
    }
    case 'exsec-step': {
      const ex=(S.extraSecList||[]).find(x=>x.id===el.dataset.id);
      if(ex){
        const d=Number(el.dataset.delta);
        let next=toInt(ex.current)+d;
        if(d>0){
          const rKey='ex_'+ex.id, cap=getEffectivePoolCap(rKey);
          if(cap.reserved>0&&next>cap.effMax){
            next=cap.effMax;
            toast(`🔒 ${cap.reserved} ${getResLabel(rKey)} reserviert (max. ${cap.effMax}/${cap.fullMax}) – zum Freigeben Reservierung aufheben.`);
          }
        }
        ex.current=next; renderMain(); save();
      }
      break;
    }
    case 'open-attr-colors': UI.colTarget='attr'; UI.attrGroupSel='ST_KO'; UI.colDraft=S.attrColors.ST_KO; UI.modal='color'; renderModal(); break;
    case 'sel-attr-grp': UI.attrGroupSel=el.dataset.grp; UI.colDraft=S.attrColors[UI.attrGroupSel]; renderModal(); break;
    case 'open-sec-color': UI.colTarget=el.dataset.target; UI.colDraft=getSecCol(UI.colTarget); UI.modal='color'; renderModal(); break;
    case 'open-pw-color': openDualColorModal('pw',el.dataset.id,el.dataset.cmode,el.dataset.kind); break;
    case 'open-sec-folder-color': openDualColorModal('sec-folder',el.dataset.id,el.dataset.cmode); break;
    case 'open-sksec-color': openDualColorModal('sksec-folder',el.dataset.id,el.dataset.cmode); break;
    case 'open-invsec-color': openDualColorModal('invsec-folder',el.dataset.id,el.dataset.cmode); break;
    case 'open-sk-color': openDualColorModal('sk-item',el.dataset.id,el.dataset.cmode); break;
    case 'open-eq-color': openDualColorModal('eq',el.dataset.id,el.dataset.cmode,el.dataset.kind); break;
    case 'open-eqsec-color': if(!S.equipSecMeta)S.equipSecMeta=makeEqSecMeta(); openDualColorModal('eqsec',el.dataset.sec,el.dataset.cmode); break;
    case 'open-camp-color': if(CLOUD.isAdmin) openDualColorModal('camp',el.dataset.id,el.dataset.cmode); break;
    case 'switch-col-mode': {
      UI.colMode=el.dataset.cmode==='bg'?'bg':(el.dataset.cmode==='badge'?'badge':'text');
      const it=getColTargetObj(), cur=UI.colMode==='bg'?it?.bgColor:(UI.colMode==='badge'?it?.badgeColor:it?.color);
      UI.colDraft=isHex(cur)?cur:(UI.colMode==='bg'?'#1e293b':(UI.colMode==='badge'?'#f59e0b':'#38bdf8'));
      if(UI.colMode==='badge'){
        UI.colBadgeNoColor=Boolean(!isHex(it?.badgeColor)&&String(it?.badgeIcon||'').trim());
        UI.colBadgeIconDraft=String(it?.badgeIcon||'');
      }
      renderModal(); break;
    }
    case 'col-badge-icon': {
      UI.colBadgeIconDraft=String(el.dataset.icon||'').slice(0,4);
      renderModal(); break;
    }
    case 'col-badge-nocolor': {
      UI.colBadgeNoColor=!UI.colBadgeNoColor;
      renderModal(); break;
    }
    case 'col-preset': UI.colDraft=el.dataset.col; UI.colBadgeNoColor=false; renderModal(); break;
    case 'reset-sec-val': {
      const tgt=String(el.dataset.target||UI.colTarget||'').trim();
      let msg='';
      withPoolSync(()=>{
        const M0=calcActiveMods();
        const rf0=resolveSecFormula(tgt,M0);
        if(tgt==='lp'){
          S.secondary.lpMod=0; S.secondary.lpRegenOvr='';
        }else if(tgt==='mlp'){
          S.secondary.mlpMod=0; S.secondary.mlpRegenOvr='';
        }else if(tgt==='ini'){
          S.secondary.iniMod=0;
        }else if(tgt==='ap'){
          if(rf0) S.secondary.apMod=0;
          else{ S.secondary.apMax=3; S.secondary.apMod=0; }
        }else if(tgt==='map'){
          if(rf0) S.secondary.mapMod=0;
          else{ S.secondary.mapMax=3; S.secondary.mapMod=0; }
        }else if(tgt==='cres'){
          if(rf0) S.customRes.mod=0;
          else{ S.customRes.max=3; S.customRes.mod=0; }
        }else if(tgt.startsWith('ex_')){
          const ex=(S.extraSecList||[]).find(x=>'ex_'+x.id===tgt);
          if(ex){
            if(rf0) ex.mod=0;
            else{ ex.max=3; ex.mod=0; }
          }
        }
      });
      const M2=calcActiveMods();
      if(tgt==='lp') msg=`LP-Maximum neu berechnet: ${getLpMax(M2)} (LP-Regen: ${getLpRegen(M2)})`;
      else if(tgt==='mlp') msg=`mLP-Maximum neu berechnet: ${getMlpMax(M2)} (mLP-Regen: ${getMlpRegen(M2)})`;
      else if(tgt==='ini') msg=`Initiative neu berechnet: ${fmtSign(getIniTot(M2))}`;
      else if(tgt==='ap') msg=`AP-Maximum neu berechnet: ${getApMax(M2)}`;
      else if(tgt==='map') msg=`mAP-Maximum neu berechnet: ${getMapMax(M2)}`;
      else if(tgt==='cres') msg=`${cresName()}-Maximum neu berechnet: ${getCresMax(M2)}`;
      else if(tgt.startsWith('ex_')){
        const ex=(S.extraSecList||[]).find(x=>'ex_'+x.id===tgt);
        if(ex) msg=`${getExtraSecName(ex)}-Maximum neu berechnet: ${getExtraSecMax(ex,M2)}`;
      }
      renderHeader(); renderMain(); renderModal(); if(D.open) renderDice(); save();
      if(msg) toast(`↺ ${msg}`);
      break;
    }
    case 'set-sec-mode': {
      const tgt=String(el.dataset.target||UI.colTarget||'').trim();
      const mode=el.dataset.mode==='scaling'?'scaling':'static';
      if(tgt!=='ap'&&tgt!=='map') break;
      withPoolSync(()=>{
        if(tgt==='ap') S.secondary.apMode=mode;
        else S.secondary.mapMode=mode;
      });
      const M2=calcActiveMods();
      renderHeader(); renderMain(); renderModal(); if(D.open) renderDice(); save();
      toast(`${tgt==='ap'?'AP':'mAP'}-Modus: ${mode==='scaling'?'Attributsabhängig / Skalierend':'Statisch (Standard = 3)'} (Max: ${tgt==='ap'?getApMax(M2):getMapMax(M2)})`);
      break;
    }
    case 'set-sec-mode-both': {
      const mode=el.dataset.mode==='scaling'?'scaling':'static';
      withPoolSync(()=>{
        S.secondary.apMode=mode;
        S.secondary.mapMode=mode;
      });
      const M2=calcActiveMods();
      renderHeader(); renderMain(); renderModal(); if(D.open) renderDice(); save();
      toast(`AP & mAP auf ${mode==='scaling'?'Skalierend':'Statisch'} umgestellt (AP: ${getApMax(M2)}, mAP: ${getMapMax(M2)})`);
      break;
    }
    case 'ins-sec-formula-var': {
      const inp=$('inpSecFormulaExpr'), v=String(el.dataset.var||'').trim();
      if(!inp||!v) break;
      const start=typeof inp.selectionStart==='number'?inp.selectionStart:inp.value.length;
      const end=typeof inp.selectionEnd==='number'?inp.selectionEnd:inp.value.length;
      const before=inp.value.slice(0,start), after=inp.value.slice(end);
      inp.value=`${before}${v}${after}`;
      inp.focus();
      try{inp.setSelectionRange(start+v.length,start+v.length);}catch(e){}
      inp.dispatchEvent(new Event('input',{bubbles:true}));
      break;
    }
    case 'save-sec-formula': {
      const tgt=String(el.dataset.target||UI.colTarget||'').trim();
      const expr=String($('inpSecFormulaExpr')?.value||'').trim();
      const round=['floor','round','ceil'].includes($('selSecFormulaRound')?.value)?$('selSecFormulaRound').value:'floor';
      if(!tgt) break;
      if(!expr){
        withPoolSync(()=>{
          if(S.secFormulas&&typeof S.secFormulas==='object') delete S.secFormulas[tgt];
        });
        renderHeader(); renderMain(); renderModal(); if(D.open) renderDice(); save();
        toast('↺ Eigene Formel entfernt – Standardberechnung wieder aktiv.');
        break;
      }
      const prev=previewSecFormula(tgt,expr,round,calcActiveMods(),S);
      if(!prev.ok){
        toast(`⚠️ Ungültige Formel: ${prev.error}`);
        break;
      }
      withPoolSync(()=>{
        if(!S.secFormulas||typeof S.secFormulas!=='object') S.secFormulas={};
        S.secFormulas[tgt]={expr,round};
      });
      renderHeader(); renderMain(); renderModal(); if(D.open) renderDice(); save();
      toast(`✓ Formel gespeichert (${tgt==='ini'?fmtSign(prev.value):prev.value})`);
      break;
    }
    case 'reset-sec-formula': {
      const tgt=String(el.dataset.target||UI.colTarget||'').trim();
      if(!tgt) break;
      withPoolSync(()=>{
        if(S.secFormulas&&typeof S.secFormulas==='object') delete S.secFormulas[tgt];
      });
      renderHeader(); renderMain(); renderModal(); if(D.open) renderDice(); save();
      toast('↺ Standardformel wiederhergestellt.');
      break;
    }
    case 'reset-col':
      if(UI.colTarget==='attr') UI.colDraft=DEF_ATTR_COLS[UI.attrGroupSel];
      else if(DUAL_COL_TARGETS.has(UI.colTarget)){
        const it=getColTargetObj();
        if(it){
          if(UI.colMode==='badge'){it.badgeColor='';it.badgeIcon='';}
          else if(UI.colMode==='bg')it.bgColor='';
          else it.color='';
          if(UI.colTarget==='eq'){
            if(UI.colPwKind==='inv'&&it.linkedEq){const src=findEqItem(it.linkedEq.kind,it.linkedEq.id);if(src){if(UI.colMode==='badge'){src.badgeColor='';src.badgeIcon='';}else if(UI.colMode==='bg')src.bgColor='';else src.color='';}}
            syncEquipmentToInventory(S);
          }
        }
        const wasCamp=UI.colTarget==='camp';
        UI.modal=null;
        if(wasCamp){saveRegistryLocal();syncCloudRegistry(true);}else save();
        renderMain();renderModal();
        toast(UI.colMode==='badge'?'Farb-Badge entfernt':(UI.colMode==='bg'?'Standard-Fensterfarbe wiederhergestellt':'Standard-Textfarbe wiederhergestellt'));break;
      }
      else if(UI.colTarget==='cres') UI.colDraft='#c084fc';
      else if(String(UI.colTarget||'').startsWith('ex_')) UI.colDraft='#34d399';
      else UI.colDraft=DEF_SEC_COLS[UI.colTarget];
      renderModal(); break;
    case 'save-col': {
      const raw=$('colHexInp')?$('colHexInp').value.trim():UI.colDraft, hx=raw.startsWith('#')?raw:'#'+raw, fin=isHex(hx)?hx.toLowerCase():UI.colDraft;
      if(UI.colTarget==='attr'){S.attrColors[UI.attrGroupSel]=fin;renderMain();save();renderModal();toast('Paarfarbe gespeichert');}
      else if(DUAL_COL_TARGETS.has(UI.colTarget)){
        const it=getColTargetObj();
        if(it){
          if(UI.colMode==='badge'){
            const ico=String($('colBadgeIconInp')?$('colBadgeIconInp').value:UI.colBadgeIconDraft||'').trim().slice(0,4);
            const bCol=UI.colBadgeNoColor?'':fin;
            it.badgeColor=bCol;
            it.badgeIcon=ico;
          }else if(UI.colMode==='bg') it.bgColor=fin;
          else it.color=fin;
          if(UI.colTarget==='eq'){
            if(UI.colPwKind==='inv'&&it.linkedEq){
              const src=findEqItem(it.linkedEq.kind,it.linkedEq.id);
              if(src){
                if(UI.colMode==='badge'){src.badgeColor=it.badgeColor;src.badgeIcon=it.badgeIcon;}
                else if(UI.colMode==='bg') src.bgColor=fin;
                else src.color=fin;
              }
            }
            syncEquipmentToInventory(S);
          }
        }
        const wasCamp=UI.colTarget==='camp';
        UI.modal=null;
        if(wasCamp){saveRegistryLocal();syncCloudRegistry(true);}else save();
        renderMain();renderModal();
        toast(UI.colMode==='badge'?'Farb-Badge gespeichert':(UI.colMode==='bg'?'Fensterfarbe gespeichert':'Textfarbe gespeichert'));
      }
      else{
        if(UI.colTarget==='cres') S.customRes.color=fin;
        else if(String(UI.colTarget||'').startsWith('ex_')){const ex=(S.extraSecList||[]).find(x=>'ex_'+x.id===UI.colTarget);if(ex)ex.color=fin;}
        else S.secColors[UI.colTarget]=fin;
        UI.modal=null;renderMain();renderModal();save();toast('Farbe gespeichert');
      }
      break;
    }
    case 'open-list': UI.listType=el.dataset.ltype==='subcat'?'pwTag':el.dataset.ltype; UI.editArmorTagDraft=null; UI.editArmorTagOrigName=''; UI.modal='list'; renderModal(); break;
    case 'new-armor-tag': {
      UI.editArmorTagOrigName='';
      UI.editArmorTagDraft={name:'',desc:'',mods:[]};
      renderModal();
      setTimeout(()=>document.querySelector('[data-atag-field="name"]')?.focus(),20);
      break;
    }
    case 'edit-armor-tag': {
      const nm=String(el.dataset.val||'').trim();
      const ex=(S.armorTagList||[]).find(t=>t&&t.name.toLowerCase()===nm.toLowerCase());
      if(!ex) break;
      UI.editArmorTagOrigName=ex.name;
      UI.editArmorTagDraft={name:ex.name,desc:ex.desc||'',mods:Array.isArray(ex.mods)?clone(ex.mods):[]};
      renderModal();
      setTimeout(()=>document.querySelector('[data-atag-field="name"]')?.focus(),20);
      break;
    }
    case 'cancel-edit-armor-tag': {
      UI.editArmorTagDraft=null; UI.editArmorTagOrigName='';
      renderModal();
      break;
    }
    case 'atag-add-mod': {
      if(!UI.editArmorTagDraft) break;
      if(!Array.isArray(UI.editArmorTagDraft.mods)) UI.editArmorTagDraft.mods=[];
      const mt=el.dataset.mtype||'prot_mod';
      const hasX=/\(\s*X\s*\)/i.test(UI.editArmorTagDraft.name||'');
      if(mt==='prot_mod'){
        UI.editArmorTagDraft.mods.push(normArmorTagMod({type:'prot_mod',target:'grp',val:1,perX:hasX}));
      }else if(mt==='stat'){
        UI.editArmorTagDraft.mods.push(normArmorTagMod({type:'stat',target:'ini',val:-5,perX:hasX}));
      }else{
        UI.editArmorTagDraft.mods.push(normArmorTagMod({type:'roll_mod',kind:'dis',val:1,perX:hasX,scope:'attr',attrKey:'GW',situational:false,sitLabel:''}));
      }
      renderModal();
      break;
    }
    case 'atag-del-mod': {
      const idx=toInt(el.dataset.idx,-1);
      if(UI.editArmorTagDraft&&Array.isArray(UI.editArmorTagDraft.mods)&&idx>=0&&idx<UI.editArmorTagDraft.mods.length){
        UI.editArmorTagDraft.mods.splice(idx,1);
        renderModal();
      }
      break;
    }
    case 'save-armor-tag': {
      if(!UI.editArmorTagDraft) break;
      const clean=normArmorTagDef(UI.editArmorTagDraft);
      if(!clean){toast('Bitte einen Namen für den Rüstungs-Tag eingeben.');document.querySelector('[data-atag-field="name"]')?.focus();break;}
      const orig=String(UI.editArmorTagOrigName||'').trim();
      const nextList=(S.armorTagList||[]).filter(t=>{
        if(!t) return false;
        const low=t.name.toLowerCase();
        if(orig&&low===orig.toLowerCase()) return false;
        if(low===clean.name.toLowerCase()) return false;
        return true;
      });
      nextList.push(clean);
      S.armorTagList=sortTagDefs(nextList);
      if(orig&&orig.toLowerCase()!==clean.name.toLowerCase()){
        (S.armors||[]).forEach(ar=>{
          (ar?.tags||[]).forEach(tg=>{
            if(tg&&String(tg.name||'').trim().toLowerCase()===orig.toLowerCase()) tg.name=clean.name;
          });
        });
      }
      UI.editArmorTagDraft=null; UI.editArmorTagOrigName='';
      invalidateModsCache(); syncDiceFromSheet();
      renderHeader(); renderMain(); renderModal(); if(D.open) renderDice(); save();
      toast(`💾 Rüstungs-Tag „${clean.name}“ gespeichert`);
      break;
    }
    case 'quick-add-res': if(!S.useResList.includes(el.dataset.val)){S.useResList.push(el.dataset.val);renderMain();renderModal();save();} break;
    case 'del-list-item': {
      const v=el.dataset.val, lt=UI.listType;
      if(lt==='weaponTags'||lt==='armorTags'||lt==='ammoTags'){
        const k={weaponTags:'weaponTagList',armorTags:'armorTagList',ammoTags:'ammoTagList'}[lt];
        S[k]=S[k].filter(x=>x.name!==v);
        if(lt==='armorTags'&&UI.editArmorTagOrigName&&UI.editArmorTagOrigName.toLowerCase()===String(v||'').toLowerCase()){
          UI.editArmorTagDraft=null; UI.editArmorTagOrigName='';
        }
        invalidateModsCache();
        syncDiceFromSheet();
      }else if(lt==='pwTag'||lt==='subcat'){
        S.pwTagList=(S.pwTagList||DEF_PW_TAGS).filter(x=>x!==v);
      }else if(lt==='dmgTypes'){
        const next=getSheetDmgTypeList(S).filter(x=>x!==v);
        if(next.length){S.dmgTypeList=next;}
        else{S.dmgTypeList=[...DEF_DMG_TYPES];toast('Standard-LP-Schadenstypen wiederhergestellt (Liste darf nicht leer sein)');}
      }else if(lt==='mlpDmgTypes'){
        const next=getSheetMlpDmgTypeList(S).filter(x=>x!==v);
        if(next.length){S.mlpDmgTypeList=next;}
        else{S.mlpDmgTypeList=[...DEF_MLP_DMG_TYPES];toast('Standard-mLP-Schadenstypen wiederhergestellt (Liste darf nicht leer sein)');}
      }else{
        const k={useRes:'useResList',customStats:'customStats'}[lt];
        if(k) S[k]=S[k].filter(x=>x!==v);
      }
      renderMain();renderModal();if(D.open)renderDice();save();break;
    }
    case 'reset-list':
      if(UI.listType==='pwTag'||UI.listType==='subcat'){S.pwTagList=[...DEF_PW_TAGS];}
      else if(UI.listType==='dmgTypes'){S.dmgTypeList=[...DEF_DMG_TYPES];}
      else if(UI.listType==='mlpDmgTypes'){S.mlpDmgTypeList=[...DEF_MLP_DMG_TYPES];}
      else if(UI.listType==='useRes')S.useResList=[...DEF_USERES];
      else if(UI.listType==='weaponTags'){S.weaponTagList=clone(DEF_WEAPON_TAGS);invalidateModsCache();syncDiceFromSheet();}
      else if(UI.listType==='armorTags'){S.armorTagList=clone(DEF_ARMOR_TAGS);UI.editArmorTagDraft=null;UI.editArmorTagOrigName='';invalidateModsCache();syncDiceFromSheet();}
      else if(UI.listType==='ammoTags'){S.ammoTagList=[];invalidateModsCache();syncDiceFromSheet();}
      renderMain(); renderModal(); if(D.open)renderDice(); save(); break;
    case 'bst-step': {const nb=getBstBase()+Number(el.dataset.delta);S.bst=nb;S.bstOvr=String(nb);renderMain();save();break;}
    case 'reset-bst-ovr': S.bstOvr=''; S.bst=getBstAuto(); renderMain(); save(); toast('BSt auf Automatik (⌊Bew/5⌋) zurückgesetzt'); break;
    case 'reset-mv-ovr': {const mv=S.movements.find(x=>x.id===el.dataset.id);if(mv){mv.ovr='';renderMain();save();toast('Bew (BSt) auf Automatik zurückgesetzt');}break;}
    case 'add-move': S.movements.push({id:uid(),type:'Bewegung',base:5,ovr:''}); renderMain(); save(); break;
    case 'del-move': S.movements=S.movements.filter(m=>m.id!==el.dataset.id); renderMain(); save(); break;
    case 'add-hz': S.hitZones.push({id:uid(),range:'01 - 10',zone:'Neue Zone',size:'normal',armor:'',subZones:[]}); renderMain(); save(); break;
    case 'del-hz': if(S.hitZones.length>1){S.hitZones=S.hitZones.filter(z=>z.id!==el.dataset.id);renderMain();save();} break;
    case 'toggle-hz-sub': {
      const hid=el.dataset.id;
      if(hid){if(!UI.hzSubExp)UI.hzSubExp={};UI.hzSubExp[hid]=!UI.hzSubExp[hid];renderMain();}
      break;
    }
    case 'add-hz-sub': {
      const hz=S.hitZones.find(z=>z.id===el.dataset.id);
      if(hz){
        if(!Array.isArray(hz.subZones)) hz.subZones=[];
        hz.subZones.push({id:uid(),range:'01 - 50',zone:'Neue Detailzone'});
        if(!UI.hzSubExp) UI.hzSubExp={};
        UI.hzSubExp[hz.id]=true;
        renderMain(); save();
      }
      break;
    }
    case 'del-hz-sub': {
      const hz=S.hitZones.find(z=>z.id===el.dataset.id), sid=el.dataset.subid;
      if(hz&&Array.isArray(hz.subZones)&&sid){
        hz.subZones=hz.subZones.filter(sz=>sz.id!==sid);
        renderMain(); save();
      }
      break;
    }
    case 'reset-hz-size': {
      const z=S.hitZones.find(x=>x.id===el.dataset.id);
      if(z){
        z.size=getDefaultHitZoneSize(z.zone);
        renderMain();
        if(D.open){applyDiceAutoAdvDis(false);renderDice();}
        save();
      }
      break;
    }
    case 'reset-hz': UI.confirmHzStep=1; UI.modal='resetHz'; renderModal(); break;
    case 'confirm-reset-hz-1': UI.confirmHzStep=2; renderModal(); break;
    case 'confirm-reset-hz-2': S.hitZones=JSON.parse(JSON.stringify(DEF_HZ)); S.lastHzRoll=null; S.lastSubHzRoll=null; S.lastSubHzZone=''; UI.modal=null; renderMain(); renderModal(); save(); toast('Standard-Trefferzonen wiederhergestellt'); break;
    case 'roll-hz': {const prevWinY=window.scrollY,prevWinX=window.scrollX;const r=rollW100(); if(r===69) triggerNiceEasterEgg();S.lastHzRoll=r;S.lastSubHzRoll=null;S.lastSubHzZone='';const hzHit=S.hitZones.find(z=>{const m=String(z.range||'').match(/\d+/g);return m&&r>=Math.min(+m[0],+(m[1]??m[0]))&&r<=Math.max(+m[0],+(m[1]??m[0]));});const isLobHz=Boolean(UI.inLobby);publishLiveRoll({id:uid(),tsMs:Date.now(),ts:new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',second:'2-digit'}),senderTabId:LIVE_TAB_ID,charId:isLobHz?'':(S.charId||''),charName:isLobHz?(CLOUD.currentUser?CLOUD.currentUser:'Gast'):(String(S.profile.name||'').trim()||'Unbenannter Held'),playerName:isLobHz?'':String(CLOUD.currentUser||S.owner||'').trim(),campaignId:isLobHz?getActiveLiveCampaignId():getCharCampaignId(S.charId),label:'🎯 Trefferzonen-Wurf',isHz:true,hzZone:hzHit?`${hzHit.zone} (${hzHit.size||'normal'})`:'Keine Zone',th:100,chance:100,res:[{r,ok:true,crit:false,eg:0,meg:0}]});renderMain();if(window.scrollY!==prevWinY)window.scrollTo(prevWinX,prevWinY);save();if(!isSecretRollActive()) toast(`Trefferzone W100 = ${r}${hzHit?` (${hzHit.zone})`:''}`);break;}
    case 'roll-subhz': {
      const prevWinY=window.scrollY, prevWinX=window.scrollX;
      const hzHit=S.lastHzRoll!==null?S.hitZones.find(z=>{const m=String(z.range||'').match(/\d+/g);return m&&S.lastHzRoll>=Math.min(+m[0],+(m[1]??m[0]))&&S.lastHzRoll<=Math.max(+m[0],+(m[1]??m[0]));}):null;
      const subs=Array.isArray(hzHit?.subZones)?hzHit.subZones:[];
      if(!hzHit||!subs.length){toast('Keine Detailzonen für die aktuelle Trefferzone vorhanden.');break;}
      const r2=rollW100(); if(r2===69) triggerNiceEasterEgg();
      const sHit=subs.find(sz=>{const m=String(sz.range||'').match(/\d+/g);return m&&r2>=Math.min(+m[0],+(m[1]??m[0]))&&r2<=Math.max(+m[0],+(m[1]??m[0]));})||subs[0];
      S.lastSubHzRoll=r2;
      S.lastSubHzZone=sHit?String(sHit.zone||'').trim():'';
      if(!UI.hzSubExp) UI.hzSubExp={};
      UI.hzSubExp[hzHit.id]=true;
      const isLobHz=Boolean(UI.inLobby);
      publishLiveRoll({id:uid(),tsMs:Date.now(),ts:new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',second:'2-digit'}),senderTabId:LIVE_TAB_ID,charId:isLobHz?'':(S.charId||''),charName:isLobHz?(CLOUD.currentUser?CLOUD.currentUser:'Gast'):(String(S.profile.name||'').trim()||'Unbenannter Held'),playerName:isLobHz?'':String(CLOUD.currentUser||S.owner||'').trim(),campaignId:isLobHz?getActiveLiveCampaignId():getCharCampaignId(S.charId),label:'🔍 Detail-Trefferzone',isHz:true,hzZone:`${hzHit.zone} → ${S.lastSubHzZone||'Detailzone'}`,th:100,chance:100,res:[{r:r2,ok:true,crit:false,eg:0,meg:0}]});
      renderMain(); if(window.scrollY!==prevWinY) window.scrollTo(prevWinX,prevWinY); save();
      if(!isSecretRollActive()) toast(`🔍 Detailzone (${hzHit.zone}): W100 = ${r2} → ${S.lastSubHzZone}`);
      break;
    }
    case 'roll-attr': {const k=el.dataset.attr,v=getAttrTot(k);D.weaponId=null;D.shieldId=null;D.powerKind=null;D.powerId=null;D.wRollCat='Normaler Test';D.skillId=null;D.attrKey=k;D.prepPaused=false;D.critOff=0;D.sitActive={};D.cMode='breakdown';D.cAttr=v;D.cSkill='0';D.cDirect=v;D.label=`Normaler Test: ${k} (${v})`;applyDiceAutoAdvDis(true);D.open=true;renderHeader();renderDice();break;}
    case 'toggle-sk-edit': {
      const sid=el.dataset.id;
      if(UI.editSkNameId===sid){
        UI.editSkNameId=null;
        renderMain();
        updateCalcDOM();
      }else{
        UI.editSkNameId=sid;
        renderMain();
        const inp=$(`skNameInp_${sid}`);
        if(inp){
          inp.focus();
          const len=inp.value.length;
          try{inp.setSelectionRange(len,len);}catch(err){}
        }
      }
      break;
    }
    case 'roll-skill': {
      const sk=S.skills.find(x=>x.id===el.dataset.id);
      if(!sk) break;
      const startNormalSkillRoll=()=>{
        const ak=sk.linkedAttr||'PR',av=getAttrTot(ak),b=getSkBonus(sk);
        D.weaponId=null;D.shieldId=null;D.powerKind=null;D.powerId=null;D.wRollCat='Normaler Test';D.dualWieldOvr='off';D.skillId=sk.id;D.attrKey=ak;D.prepPaused=false;D.critOff=0;D.sitActive={};
        D.cMode='breakdown';D.cAttr=av;
        if(['0','10','15','20','30'].includes(String(b))){D.cSkill=String(b);}else{D.cSkill='custom';D.cCustom=b;}
        D.cDirect=av+b;
        D.label=`Normaler Test: ${sk.name} (${fmtSign(b)}) + ${ak} (${av})`;
        applyDiceAutoAdvDis(true);D.open=true;renderHeader();renderDice();
      };
      const eqWps=getEquippedWeaponsForSkill(sk.id,S);
      const eqShs=getEquippedShieldsForSkill(sk.id,S);
      if(eqWps.length===1&&eqShs.length===0){
        openWeaponRoll(eqWps[0].id,'Trefferwurf');
      }else if(eqShs.length>0||eqWps.length>=2){
        const items=[];
        if(eqShs.length){
          items.push({type:'label',label:`Angelegte Schilde für „${sk.name||'Fertigkeit'}“`});
          eqShs.forEach(sh=>{
            const sm=getShieldRollMeta(sh);
            const shNm=String(sh.name||'').trim()||'Schild';
            const bm=formatBlockModShort(sm.blockMod);
            items.push({
              icon:'🧱',
              label:`Blocken: ${shNm}`,
              sub:`Pool ${sm.pool} (${sm.attrKey} ${sm.attrVal} ${fmtSign(sm.skBonus)})${bm?` • Block-Mod ${bm}`:''}`,
              badge:bm||`🎲 ${sm.pool}`,
              onClick:()=>{openShieldRoll(sh.id,'Blocken');}
            });
            items.push({
              icon:'⚔️',
              label:`Schildangriff: ${shNm}`,
              sub:`Trefferwurf • Pool ${sm.pool} (${sm.attrKey} ${sm.attrVal} ${fmtSign(sm.skBonus)})`,
              badge:`🎲 ${sm.pool}`,
              onClick:()=>{openShieldRoll(sh.id,'Trefferwurf');}
            });
          });
        }
        if(eqWps.length){
          if(items.length) items.push({sep:true});
          items.push({type:'label',label:`Angelegte Waffen für „${sk.name||'Fertigkeit'}“`});
          const dwPairFirst=eqWps.map(w=>getDualWieldPair(w,S)).find(p=>p&&p.active)||null;
          if(dwPairFirst){
            const mNm=String(dwPairFirst.mainWeapon.name||'').trim()||getWeaponSubtype(dwPairFirst.mainWeapon.wType).label;
            const oNm=String(dwPairFirst.offWeapon.name||'').trim()||getWeaponSubtype(dwPairFirst.offWeapon.wType).label;
            items.push({
              icon:'⚔️',
              label:`Beidhändig: ${mNm} & ${oNm}`,
              sub:`2 Trefferwürfe direkt • HH (+1N) & NH (+2N)`,
              badge:'2× W100',
              onClick:()=>{openWeaponRoll(dwPairFirst.mainWeapon.id,'Trefferwurf',{dualWield:true});}
            });
          }
          eqWps.forEach(w=>{
            const sub=getWeaponSubtype(w.wType), wm=getWeaponRollMeta(w), dw=getWeaponDualWieldInfo(w,S);
            const wNm=String(w.name||'').trim()||sub.label;
            const handSub=dw.isDualWield
              ?`${dw.label} (Einzel ${dw.singleDis?`+${dw.singleDis}N`:'0N'} • Beidh. +${dw.dualDis}N) • `
              :(dw.isOffHand?'Nebenhand (+1N) • ':(dw.label?`${dw.label} • `:''));
            items.push({
              icon:sub.icon,
              label:wNm,
              sub:`${handSub}Pool ${wm.pool} (${wm.attrKey} ${wm.attrVal} ${fmtSign(wm.skBonus)})`,
              badge:dw.isOffHand?'+1N':`🎲 ${wm.pool}`,
              onClick:()=>{openWeaponRoll(w.id,'Trefferwurf');}
            });
          });
        }
        items.push({sep:true});
        items.push({
          icon:'📋',
          label:'Normaler Test (ohne Waffe/Schild)',
          sub:`${sk.linkedAttr||'PR'} ${getAttrTot(sk.linkedAttr||'PR')} ${fmtSign(getSkBonus(sk))} = ${getAttrTot(sk.linkedAttr||'PR')+getSkBonus(sk)}`,
          onClick:()=>startNormalSkillRoll()
        });
        openCtxMenu({
          key:`roll-skill-wp:${sk.id}`,
          title:`${eqShs.length&&!eqWps.length?'🛡️':'⚔️'} ${String(sk.name||'Fertigkeit').trim()} – Aktion wählen`,
          anchorEl:el,
          align:'left',
          minWidth:275,
          showClose:true,
          items
        });
      }else{
        startNormalSkillRoll();
      }
      break;
    }
    case 'roll-weapon': openWeaponRoll(el.dataset.id,el.dataset.wcat); break;
    case 'roll-weapon-dual': openWeaponRoll(el.dataset.id,'Trefferwurf',{dualWield:true}); break;
    case 'roll-shield': openShieldRoll(el.dataset.id,el.dataset.wcat); break;
    case 'roll-power': {
      const k=el.dataset.kind, pid=el.dataset.id, rIdx=toInt(el.dataset.ridx,0);
      const pwIt=findPwItem(k,pid);
      if(pwIt&&needsDeployPrompt(pwIt)) beginDeploy(k,pid,{rollIdx:rIdx});
      else openPowerRoll(k,pid,{rollIdx:rIdx});
      break;
    }
    case 'roll-power-all': {
      const k=el.dataset.kind, pid=el.dataset.id;
      const pwIt=findPwItem(k,pid);
      if(pwIt&&needsDeployPrompt(pwIt)) beginDeploy(k,pid,{rollIdx:0});
      else openPowerRoll(k,pid,{rollIdx:0});
      break;
    }
    case 'dice-switch-power-roll': {
      if(D.powerId) openPowerRoll(D.powerKind||'power',D.powerId,{rollIdx:toInt(el.dataset.ridx,0),keepCostState:true});
      break;
    }
    case 'dice-roll-all-power-tests': executeAllPowerTests(); break;
    case 'dice-roll-dual-wield': executeDualWieldBothRolls(); break;
    case 'dice-dw-focus-hit': focusDualWieldOutcome(toInt(el.dataset.idx,-1)); break;
    case 'combat-roll-save-test': rollCombatHitSaveTest(toInt(el.dataset.hidx,0), el.dataset.specid||'__all__'); break;
    case 'dice-clear-power': selectDicePower('__none__'); break;
    case 'set-dice-dw-ovr': {
      const ovr=['auto','off','none','main','offhand'].includes(el.dataset.ovr)?el.dataset.ovr:'off';
      D.dualWieldOvr=ovr;
      applyDiceAutoAdvDis(false);
      renderDice();
      break;
    }
    case 'dice-switch-dw-weapon': {
      const wid=String(el.dataset.id||'').trim();
      if(wid) selectDiceWeapon(wid,{keepDualWield:true});
      break;
    }
    case 'set-dice-wcat': {
      const wc=el.dataset.wcat||'Normaler Test';
      D.wRollCat=wc;D.sitActive={};
      if(wc==='Normaler Test'||wc==='Ausweichen'){
        D.wpEditOpen=false;
      }else if(wc==='Parieren'&&D.shieldId){
        D.shieldId=null;
        D.wpEditOpen=false;
      }else if(wc==='Blocken'&&!isLobbyNeutralDice()&&!D.powerId){
        const curSh=D.shieldId?(S.armors||[]).find(a=>a.id===D.shieldId&&isArmorShield(a)):null;
        const curWp=D.weaponId?(S.weapons||[]).find(w=>w.id===D.weaponId):null;
        const curWpBlockable=Boolean(curWp&&isWeaponBlockable(curWp));
        if(!curSh&&!curWpBlockable){
          D.weaponId=null;
          const blkOpts=getSheetBlockOptions(S);
          const pickSh=blkOpts.shields.find(s=>s.equipped!==false)||blkOpts.shields[0]||null;
          const pickWp=!pickSh?(blkOpts.blockWeapons.find(w=>w.equipped!==false)||blkOpts.blockWeapons[0]||null):null;
          if(pickSh){
            const sm=getShieldRollMeta(pickSh);
            D.shieldId=pickSh.id;
            D.attrKey=sm.attrKey;
            D.skillId=sm.sk?sm.sk.id:null;
          }else if(pickWp){
            const wm=getWeaponRollMeta(pickWp);
            D.weaponId=pickWp.id;
            D.shieldId=null;
            D.attrKey=wm.attrKey;
            D.skillId=wm.sk?wm.sk.id:null;
          }
        }
      }
      if(D.dMode==='character'){
        const effPw=isLobbyNeutralDice()?null:getEffectiveDicePower();
        if(!applyPowerOppDefPreset(effPw?.meta)){
          if(wc==='Trefferwurf'){D.oppKind='preset';if(!['dodge','parry','block'].includes(D.oppPreset))D.oppPreset='dodge';D.oppSitActive={};}
          else if(wc==='Parieren'||wc==='Blocken'||wc==='Ausweichen'){D.oppKind='preset';D.oppPreset='attack';D.oppSitActive={};}
        }
      }
      applyDiceAutoAdvDis(true);syncDiceFromSheet();renderDice();break;
    }
    case 'set-dice-atkpool': {
      D.atkPool=normDmgPool(el.dataset.pool);
      D.sitActive={};
      applyDiceAutoAdvDis(false);syncDiceFromSheet();renderDice();break;
    }
    case 'toggle-wp-mlp-dmgtype': {
      const w=(S.weapons||[]).find(x=>x.id===el.dataset.id);
      const dt=String(el.dataset.dt||'').trim();
      if(w&&dt){
        if(!Array.isArray(w.dmgTypesMlp)) w.dmgTypesMlp=[];
        const idx=w.dmgTypesMlp.findIndex(x=>x.toLowerCase()===dt.toLowerCase());
        if(idx>=0) w.dmgTypesMlp.splice(idx,1);
        else w.dmgTypesMlp.push(dt);
        renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'dice-clear-weapon-only': selectDiceWeapon('__none__'); break;
    case 'toggle-dice-wp-edit': D.wpEditOpen=!D.wpEditOpen; renderDice(); break;
    case 'toggle-dice-advsrc': D.advSrcOpen=!D.advSrcOpen; renderDice(); break;
    case 'toggle-dice-log': D.logOpen=!D.logOpen; renderDice(); break;
    case 'dice-wp-set-pool': {
      const w=(S.weapons||[]).find(x=>x.id===el.dataset.id);
      const pl=normDmgPool(el.dataset.pool);
      if(w){
        w.dmgPool=pl;
        invalidateModsCache();
        syncDiceFromSheet();
        if(S.activeTab==='equipment') renderMain();
        renderDice();
        save();
      }
      break;
    }
    case 'toggle-dice-sit': {
      const sk=el.dataset.sit;
      const fxId=String(el.dataset.fxid||'').trim();
      if(sk){
        if(!D.sitActive) D.sitActive={};
        if(fxId&&Array.isArray(S?.activeFx)){
          const fx=S.activeFx.find(x=>x&&String(x.id||'')===fxId&&x.adv?.situativ);
          if(fx){
            const curOn=D.sitActive[sk]!==undefined?Boolean(D.sitActive[sk]):Boolean(fx.adv.sitEnabled!==false);
            const nextOn=!curOn;
            D.sitActive[sk]=nextOn;
            fx.adv.sitEnabled=nextOn;
            invalidateModsCache(S);
            pushFxToIni(S);
            save();
          }else{
            D.sitActive[sk]=!D.sitActive[sk];
          }
        }else{
          D.sitActive[sk]=!D.sitActive[sk];
        }
        applyDiceAutoAdvDis(false);
        renderDice();
      }
      break;
    }
    case 'dice-toggle-xfer-sit-stored': {
      const fxId=String(el.dataset.fxid||'').trim();
      const fx=fxId&&Array.isArray(S?.activeFx)?S.activeFx.find(x=>x&&String(x.id||'')===fxId&&x.adv?.situativ):null;
      if(fx){
        const nextOn=!(fx.adv.sitEnabled!==false);
        fx.adv.sitEnabled=nextOn;
        if(!D.sitActive) D.sitActive={};
        D.sitActive[`xfersit_${fxId.replace(/[^a-z0-9_-]+/gi,'')}`]=nextOn;
        invalidateModsCache(S);
        pushFxToIni(S);
        applyDiceAutoAdvDis(false);
        renderDice();
        save();
      }
      break;
    }
    case 'dice-edit-xfer-sit': {
      const fxId=String(el.dataset.fxid||'').trim();
      if(!fxId) break;
      if(D.editXferSitId===fxId){
        D.editXferSitId='';
        D.editXferSitDraft=null;
      }else{
        const fx=Array.isArray(S?.activeFx)?S.activeFx.find(x=>x&&String(x.id||'')===fxId&&x.adv?.situativ):null;
        if(fx){
          D.editXferSitId=fxId;
          D.editXferSitDraft={
            sitLabel:String(fx.adv.sitLabel||fx.name||''),
            kind:fx.adv.kind==='dis'?'dis':'adv',
            n:Math.max(1,toInt(fx.adv.n,1)),
            scope:fx.adv.scope||'all',
            attrKey:fx.adv.attrKey||(ATTRS[0]?.k||'ST'),
            skillId:fx.adv.skillId||''
          };
        }
      }
      renderDice();
      break;
    }
    case 'dice-cancel-xfer-sit': {
      D.editXferSitId='';
      D.editXferSitDraft=null;
      renderDice();
      break;
    }
    case 'dice-save-xfer-sit': {
      const fxId=String(el.dataset.fxid||D.editXferSitId||'').trim();
      const fx=fxId&&Array.isArray(S?.activeFx)?S.activeFx.find(x=>x&&String(x.id||'')===fxId&&x.adv?.situativ):null;
      const dr=D.editXferSitDraft;
      if(fx&&dr){
        const scope=['all','hit','attr','skill','vsHit'].includes(dr.scope)?dr.scope:'all';
        const attrKey=scope==='attr'?String(dr.attrKey||ATTRS[0]?.k||'ST'):'';
        const skillId=scope==='skill'?String(dr.skillId||''):'';
        const skillName=skillId?String((S.skills||[]).find(s=>s&&s.id===skillId)?.name||''):'';
        const sitLabel=String(dr.sitLabel||'').trim()||'Situativ';
        fx.name=sitLabel;
        fx.adv={
          ...fx.adv,
          kind:dr.kind==='dis'?'dis':'adv',
          n:Math.max(1,toInt(dr.n,1)),
          scope,
          attrKey,
          skillId,
          skillName,
          label:scope==='vsHit'?'Treffer gegen dich':scope==='hit'?'Trefferwürfe':scope==='attr'?(attrKey||'Attribut'):scope==='skill'?(skillName||'Fertigkeit'):'Alle Tests',
          situativ:true,
          sitLabel
        };
        D.editXferSitId='';
        D.editXferSitDraft=null;
        invalidateModsCache(S);
        pushFxToIni(S);
        applyDiceAutoAdvDis(false);
        renderDice();
        renderMain();
        save();
        toast('✓ Situativer Effekt aktualisiert.');
      }
      break;
    }
    case 'dice-del-xfer-sit': {
      const fxId=String(el.dataset.fxid||'').trim();
      if(fxId&&Array.isArray(S?.activeFx)){
        const before=S.activeFx.length;
        S.activeFx=S.activeFx.filter(x=>!(x&&String(x.id||'')===fxId));
        if(S.activeFx.length!==before){
          if(D.editXferSitId===fxId){D.editXferSitId='';D.editXferSitDraft=null;}
          if(D.sitActive) delete D.sitActive[`xfersit_${fxId.replace(/[^a-z0-9_-]+/gi,'')}`];
          invalidateModsCache(S);
          pushFxToIni(S);
          applyDiceAutoAdvDis(false);
          renderDice();
          renderHeader();
          renderMain();
          save();
          toast('🗑️ Situativer Effekt entfernt.');
        }
      }
      break;
    }
    case 'dice-pick-lobby-attr': {const ak=el.dataset.attr||'ST';D.cAttr=50;D.cDirect=D.cMode==='breakdown'?50+getCSkVal():50;D.label='Freie Probe: '+ak+' (50)';D.attrKey=null;D.skillId=null;D.weaponId=null;D.shieldId=null;D.powerKind=null;D.powerId=null;applyDiceAutoAdvDis(false);renderDice();break;}
    case 'dice-pick-attr': {if(isLobbyNeutralDice()){const ak=el.dataset.attr||'ST';D.cAttr=50;D.cDirect=D.cMode==='breakdown'?50+getCSkVal():50;D.label='Freie Probe: '+ak+' (50)';D.attrKey=null;D.skillId=null;D.weaponId=null;D.shieldId=null;D.powerKind=null;D.powerId=null;applyDiceAutoAdvDis(false);renderDice();break;}const k=el.dataset.attr,av=getAttrTot(k);D.attrKey=k;if(D.weaponId||D.shieldId||D.powerId){D.cMode='breakdown';syncDiceFromSheet();}else if(D.skillId){const sk=S.skills.find(x=>x.id===D.skillId);if(sk){const b=getSkBonus(sk);D.cMode='breakdown';D.cAttr=av;if(['0','10','15','20','30'].includes(String(b))){D.cSkill=String(b);}else{D.cSkill='custom';D.cCustom=b;}D.cDirect=av+b;D.label=`${sk.name} (${fmtSign(b)}) + ${k} (${av})`;applyDiceAutoAdvDis(false);}}else{D.cMode='breakdown';D.cAttr=av;D.cSkill='0';D.cDirect=av;D.label=`Attributsprobe: ${k} (${av})`;applyDiceAutoAdvDis(false);}renderDice();break;}
    case 'set-sk-rank': {const sk=S.skills.find(x=>x.id===el.dataset.id),rk=+el.dataset.rank;if(sk){sk.rank=sk.rank===rk?rk-1:rk;if(!sk.manualCost){const auto=calcAutoSkCost(sk.category,sk.rank);sk.customSp=auto.sp;sk.customMsp=auto.msp;}logChron(`Fertigkeit "${sk.name}" → ${SK_RANKS[sk.rank].n}.`);syncDiceFromSheet();renderAll();}break;}
    case 'open-sk-rank-menu': openSkRankMenu(el,el.dataset.id); break;
    case 'toggle-sk-mob-exp': {const sid=el.dataset.id;if(sid){if(!UI.skMobExp)UI.skMobExp={};UI.skMobExp[sid]=!UI.skMobExp[sid];renderMain();}break;}
    case 'reset-sk-cost': {const sk=S.skills.find(x=>x.id===el.dataset.id);if(sk){const auto=calcAutoSkCost(sk.category,sk.rank);sk.manualCost=false;sk.customSp=auto.sp;sk.customMsp=auto.msp;renderAll();toast(`"${sk.name}": Standardkosten wiederhergestellt (${auto.sp} SP${auto.msp?` + ${auto.msp} MsP`:''})`);}break;}
    case 'reset-sk-bon': {const sk=S.skills.find(x=>x.id===el.dataset.id);if(sk){sk.bonusOvr='';syncDiceFromSheet();renderMain();save();toast(`"${sk.name}": Bonus auf Grad-Standard (+${getSkAutoBonus(sk.rank)}) zurückgesetzt`);}break;}
    case 'gift-sk': {
      const sk=S.skills.find(x=>x.id===el.dataset.id);
      if(sk){
        const isGifted=sk.manualCost&&toInt(sk.customSp,0)===0&&toInt(sk.customMsp,0)===0;
        if(isGifted){
          const auto=calcAutoSkCost(sk.category,sk.rank);
          sk.manualCost=false;sk.customSp=auto.sp;sk.customMsp=auto.msp;
          renderAll();toast(`"${sk.name}": Standardkosten wiederhergestellt`);
        }else{
          sk.manualCost=true;sk.customSp=0;sk.customMsp=0;
          renderAll();toast(`"${sk.name}" auf 0 SP (Geschenkt) gesetzt`);
        }
      }
      break;
    }
    case 'sort-skills-az': UI.skSort={col:'name',asc:true}; S.skills.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de')); renderMain(); save(); toast('Fertigkeiten A–Z sortiert'); break;
    case 'sort-sk-col': {
      const col=el.dataset.col;
      if(UI.skSort?.col===col) UI.skSort.asc=!UI.skSort.asc;
      else UI.skSort={col,asc:true};
      const dir=UI.skSort.asc?1:-1, attrOrd=ATTRS.map(a=>a.k), catOrd=['marginal','fundamental','grandios'];
      S.skills.sort((a,b)=>{
        if(col==='name') return dir*String(a.name||'').localeCompare(String(b.name||''),'de');
        if(col==='attr'){
          const ai=attrOrd.indexOf(a.linkedAttr), bi=attrOrd.indexOf(b.linkedAttr);
          if(ai!==bi) return dir*(ai-bi);
          const pa=getAttrTot(a.linkedAttr)+getSkBonus(a), pb=getAttrTot(b.linkedAttr)+getSkBonus(b);
          if(pb!==pa) return dir*(pb-pa);
          return String(a.name||'').localeCompare(String(b.name||''),'de');
        }
        if(col==='cat'){
          const ci=catOrd.indexOf(a.category)-catOrd.indexOf(b.category);
          return ci!==0?dir*ci:String(a.name||'').localeCompare(String(b.name||''),'de');
        }
        if(col==='rank'){
          const d=(toInt(a.rank,0)-toInt(b.rank,0));
          return d!==0?dir*d:String(a.name||'').localeCompare(String(b.name||''),'de');
        }
        if(col==='bonus'){
          const d=getSkBonus(a)-getSkBonus(b);
          return d!==0?dir*d:String(a.name||'').localeCompare(String(b.name||''),'de');
        }
        if(col==='sp'){
          const d=calcSkCost(a).sp-calcSkCost(b).sp;
          return d!==0?dir*d:String(a.name||'').localeCompare(String(b.name||''),'de');
        }
        if(col==='msp'){
          const d=calcSkCost(a).msp-calcSkCost(b).msp;
          return d!==0?dir*d:String(a.name||'').localeCompare(String(b.name||''),'de');
        }
        return 0;
      });
      renderMain(); save(); break;
    }
    case 'open-sk-menu': openSkMenu(el,el.dataset.id,el.dataset.chron==='1'); break;
    case 'open-sksec-menu': openSkSecMenu(el,el.dataset.id); break;
    case 'add-sk-section': {const pId=el.dataset.parent||'';S.skillSections.push(makeSkSection(pId));if(pId){const par=S.skillSections.find(s=>s.id===pId);if(par)par.collapsed=false;}renderMain();save();toast(pId?'Neue Untersektion erstellt':'Neue Fertigkeits-Sektion erstellt');break;}
    case 'toggle-sksec-collapse': {const sec=S.skillSections.find(s=>s.id===el.dataset.id);if(sec){sec.collapsed=!sec.collapsed;renderMain();save(false);}break;}
    case 'collapse-all-sk': {const v=el.dataset.val==='1';S.skillSections.forEach(s=>{s.collapsed=v;});renderMain();save(false);break;}
    case 'confirm-del-sksec': {
      const sid=el.dataset.id, delSec=S.skillSections.find(s=>s.id===sid), upPar=delSec?.parentSectionId||''; UI.confirmDelSkSecId=null;
      S.skills.forEach(sk=>{if(sk.sectionId===sid)sk.sectionId=upPar;});
      S.skillSections.forEach(s=>{if(s.parentSectionId===sid)s.parentSectionId=upPar;});
      S.skillSections=S.skillSections.filter(s=>s.id!==sid);
      sanitizeSecHierarchy(S.skillSections);
      renderMain(); save(); toast('Sektion entfernt (Fertigkeiten & Untersektionen wurden behalten)'); break;
    }
    case 'confirm-sksec-pull': {
      const sec=S.skillSections.find(s=>s.id===el.dataset.id); UI.confirmSkSecPullId=null;
      if(sec&&sec.filterAttr){
        const isCat=sec.filterAttr.startsWith('cat:'), target=isCat?sec.filterAttr.slice(4):sec.filterAttr;
        S.skills.forEach(sk=>{if(isCat?(sk.category===target):(sk.linkedAttr===target)) sk.sectionId=sec.id;});
        const inSec=S.skills.filter(sk=>sk.sectionId===sec.id).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
        const outSec=S.skills.filter(sk=>sk.sectionId!==sec.id);
        S.skills=[...inSec,...outSec];
        sec.collapsed=false;
        renderMain(); save(); toast('Passende Fertigkeiten gesammelt & A–Z sortiert!');
      }
      break;
    }
    case 'sort-sksec-az': {
      const sec=S.skillSections.find(s=>s.id===el.dataset.id);
      if(sec){
        const inSec=S.skills.filter(sk=>sk.sectionId===sec.id).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
        const outSec=S.skills.filter(sk=>sk.sectionId!==sec.id);
        S.skills=[...inSec,...outSec];
        renderMain(); save(); toast(`Sektion „${sec.name}“ A–Z sortiert`);
      }
      break;
    }
    case 'add-sk-in-sec': {
      const secId=el.dataset.sec||'', auto=calcAutoSkCost('fundamental',1);
      const nSk={id:uid(),name:'Neue Fertigkeit',color:'',bgColor:'',linkedAttr:'PR',category:'fundamental',rank:1,bonusOvr:'',sectionId:secId,manualCost:false,customSp:auto.sp,customMsp:auto.msp,notes:''};
      S.skills.push(nSk);
      const sec=S.skillSections.find(s=>s.id===secId); if(sec) sec.collapsed=false;
      logChron('Neue Fertigkeit in Sektion angelegt.');
      renderAll(); break;
    }
    case 'open-pw-card-menu': openPwCardMenu(el,el.dataset.kind,el.dataset.id); break;
    case 'open-pw-sec-menu': openPwSecMenu(el,el.dataset.id); break;
    case 'add-pw-section': {const pId=el.dataset.parent||'';S.powerSections.push(makeSection(pId));if(pId){const par=S.powerSections.find(s=>s.id===pId);if(par)par.collapsed=false;}renderMain();save();toast(pId?'Neue Untersektion erstellt':'Neue Sektion erstellt');break;}
    case 'toggle-sec-collapse': {const sec=S.powerSections.find(s=>s.id===el.dataset.id);if(sec){sec.collapsed=!sec.collapsed;renderMain();save(false);}break;}
    case 'move-sec': movePwSecOrder(el.dataset.id,el.dataset.dir); break;
    case 'confirm-del-sec': {
      const sid=el.dataset.id, delSec=S.powerSections.find(s=>s.id===sid), upPar=delSec?.parentSectionId||''; UI.confirmDelSecId=null;
      S.powers.forEach(p=>{if(p.sectionId===sid)p.sectionId=upPar;});
      S.augments.forEach(a=>{if(!a.parentPowerId&&a.sectionId===sid)a.sectionId=upPar;});
      S.powerSections.forEach(s=>{if(s.parentSectionId===sid)s.parentSectionId=upPar;});
      S.powerSections=S.powerSections.filter(s=>s.id!==sid);
      sanitizeSecHierarchy(S.powerSections);
      renderMain(); save(); toast('Sektion entfernt (Kräfte, freie Augmente & Untersektionen wurden behalten)'); break;
    }
    case 'confirm-del-sec-powers': {
      const sid=String(el.dataset.id||'').trim();
      const sec=S.powerSections.find(s=>s.id===sid);
      UI.confirmDelSecPowersId=null;
      closeCtxMenu({silent:true});
      if(!sid||!sec) break;
      const toDelete=S.powers.filter(p=>p.sectionId===sid);
      if(!toDelete.length){ toast('Keine Kräfte direkt in dieser Sektion vorhanden.'); break; }
      const delIds=new Set(toDelete.map(p=>p.id));
      const prevWinX=window.scrollX, prevWinY=window.scrollY;
      if(UI.pwQuickEditIds instanceof Set){
        delIds.forEach(pid=>UI.pwQuickEditIds.delete(pwQuickKey('power',pid)));
      }
      withPoolSync(()=>{
        S.augments.forEach(a=>{
          if(a.parentPowerId&&delIds.has(a.parentPowerId)){
            a.parentPowerId='';
            a.sectionId=sid;
          }
        });
        S.powers=S.powers.filter(p=>!delIds.has(p.id));
        logChron(`${toDelete.length} ${toDelete.length===1?'Kraft':'Kräfte'} aus Sektion „${sec.name||'Sektion'}“ gelöscht.`);
      });
      if(D.powerKind==='power'&&delIds.has(D.powerId)){D.powerKind=null;D.powerId=null;}
      syncDiceFromSheet(); renderAll();
      window.scrollTo(prevWinX,prevWinY);
      requestAnimationFrame(()=>window.scrollTo(prevWinX,prevWinY));
      toast(`🧹 ${toDelete.length} ${toDelete.length===1?'Kraft':'Kräfte'} aus „${sec.name||'Sektion'}“ gelöscht`);
      break;
    }
    case 'confirm-sec-pull': {
      const sec=S.powerSections.find(s=>s.id===el.dataset.id); UI.confirmSecPullId=null;
      if(sec&&sec.filterArt){
        const targetArt=sec.filterArt.toLowerCase();
        S.powers.forEach(p=>{if(getPwMainArts(p).some(a=>a.toLowerCase()===targetArt)) p.sectionId=sec.id;});
        S.augments.forEach(a=>{if(!a.parentPowerId&&getPwMainArts(a).some(x=>x.toLowerCase()===targetArt)) a.sectionId=sec.id;});
        const inSec=S.powers.filter(p=>p.sectionId===sec.id).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
        const outSec=S.powers.filter(p=>p.sectionId!==sec.id);
        S.powers=[...inSec,...outSec];
        inSec.forEach(p=>{
          const idxs=[], linked=[];
          S.augments.forEach((a,i)=>{if(a.parentPowerId===p.id){idxs.push(i);linked.push(a);}});
          linked.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
          idxs.forEach((pos,k)=>{S.augments[pos]=linked[k];});
        });
        const augIdxs=[], secFreeAugs=[];
        S.augments.forEach((a,i)=>{if(!a.parentPowerId&&a.sectionId===sec.id){augIdxs.push(i);secFreeAugs.push(a);}});
        secFreeAugs.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
        augIdxs.forEach((pos,k)=>{S.augments[pos]=secFreeAugs[k];});
        sec.collapsed=false;
        renderMain(); save(); toast(`Alle Kräfte & freien Augmente der Art „${sec.filterArt}“ gesammelt & A–Z sortiert!`);
      }
      break;
    }
    case 'sort-sec-az': {
      const sec=S.powerSections.find(s=>s.id===el.dataset.id);
      if(sec){
        const inSec=S.powers.filter(p=>p.sectionId===sec.id).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
        const outSec=S.powers.filter(p=>p.sectionId!==sec.id);
        S.powers=[...inSec,...outSec];
        inSec.forEach(p=>{
          const idxs=[], linked=[];
          S.augments.forEach((a,i)=>{if(a.parentPowerId===p.id){idxs.push(i);linked.push(a);}});
          linked.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
          idxs.forEach((pos,k)=>{S.augments[pos]=linked[k];});
        });
        const augIdxs=[], secFreeAugs=[];
        S.augments.forEach((a,i)=>{if(!a.parentPowerId&&a.sectionId===sec.id){augIdxs.push(i);secFreeAugs.push(a);}});
        secFreeAugs.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
        augIdxs.forEach((pos,k)=>{S.augments[pos]=secFreeAugs[k];});
        renderMain(); save(); toast(`Sektion „${sec.name}“ A–Z sortiert`);
      }
      break;
    }
    case 'set-pw-mode': setAllTabWidgetsMode('powers', el.dataset.mode); break;
    case 'open-pw-quick-edit': {
      const k=el.dataset.kind==='augment'?'augment':'power', id=String(el.dataset.id||''), it=findPwItem(k,id);
      if(it){
        if(!(UI.pwQuickEditIds instanceof Set)) UI.pwQuickEditIds=new Set();
        UI.pwQuickEditIds.add(pwQuickKey(k,id));
        if(it.collapsed){it.collapsed=false;save(false);}
        closePwDropdown(); closeCtxMenu(); renderMain();
      }
      break;
    }
    case 'close-pw-quick-edit': {
      const k=el.dataset.kind==='augment'?'augment':'power', id=String(el.dataset.id||'');
      if(UI.pwQuickEditIds instanceof Set) UI.pwQuickEditIds.delete(pwQuickKey(k,id));
      closePwDropdown(); closeCtxMenu(); renderMain();
      break;
    }
    case 'add-power': {const np=makePower(el.dataset.sec||''); S.powers.push(np); if(UI.pwMode!=='edit'){if(!(UI.pwQuickEditIds instanceof Set))UI.pwQuickEditIds=new Set();UI.pwQuickEditIds.add(pwQuickKey('power',np.id)); logChron(`Kraft angelegt: „${np.name||'Unbenannt'}“.`, {kind:'power', refId:np.id, name:np.name||'Unbenannt'});} renderAll(); break;}
    case 'add-augment': {const secId=getValidPwSecId(el.dataset.sec||''); const na=makeAugment('',secId); S.augments.push(na); if(secId){const sec=S.powerSections.find(s=>s.id===secId);if(sec)sec.collapsed=false;} if(UI.pwMode!=='edit'){if(!(UI.pwQuickEditIds instanceof Set))UI.pwQuickEditIds=new Set();UI.pwQuickEditIds.add(pwQuickKey('augment',na.id)); logChron(`Augment angelegt: „${na.name||'Unbenannt'}“.`, {kind:'augment', refId:na.id, name:na.name||'Unbenannt'});} renderAll(); break;}
    case 'new-linked-aug': if(getLinkedAugs(el.dataset.pid).length<3){const na=makeAugment(el.dataset.pid); S.augments.push(na); if(UI.pwMode!=='edit'){if(!(UI.pwQuickEditIds instanceof Set))UI.pwQuickEditIds=new Set();UI.pwQuickEditIds.add(pwQuickKey('augment',na.id)); logChron(`Augment angelegt: „${na.name||'Unbenannt'}“.`, {kind:'augment', refId:na.id, name:na.name||'Unbenannt'});} renderAll();} break;
    case 'dup-pw': {
      const kind=el.dataset.kind==='augment'?'augment':'power', id=String(el.dataset.id||''), it=findPwItem(kind,id);
      if(!it) break;
      const copy=clone(it);
      copy.id=uid();
      copy.templateId='';
      copy.collapsed=false;
      copy.showManual=false;
      copy.reserved=false;
      copy.reservedCosts=[];
      if(String(it.name||'').trim()) copy.name=makeUniquePwName(it.name);
      else copy.name='';
      let slotFullNotice=false;
      withPoolSync(()=>{
        if(kind==='power'){
          const origIdx=S.powers.indexOf(it);
          if(origIdx>=0) S.powers.splice(origIdx+1,0,copy);
          else S.powers.push(copy);
        }else{
          if(copy.parentPowerId&&getLinkedAugs(copy.parentPowerId).length>=3){
            const parPw=S.powers.find(p=>p.id===copy.parentPowerId);
            copy.sectionId=getValidPwSecId(parPw?.sectionId);
            copy.parentPowerId='';
            slotFullNotice=true;
          }
          const origIdx=S.augments.indexOf(it);
          if(origIdx>=0) S.augments.splice(origIdx+1,0,copy);
          else S.augments.push(copy);
        }
      });
      invalidateModsCache();
      logChron(`${kind==='augment'?'Augment':'Kraft'} dupliziert${copy.name?`: "${copy.name}"`:''}${slotFullNotice?' (als freies Augment, da 3/3 Slots belegt)':''}.`);
      save();
      renderHeader();
      renderMain();
      syncDiceFromSheet();
      if(D.open) renderDice();
      if(slotFullNotice){
        toast(`📋 Augment „${copy.name||'Unbenanntes Augment'}“ als freies Augment dupliziert (3/3 Slots belegt).`,4500);
      }else{
        toast(`📋 ${kind==='augment'?'Augment':'Kraft'} dupliziert${copy.name?`: „${copy.name}“`:''}`);
      }
      break;
    }
    case 'unlink-aug': {const ag=S.augments.find(a=>a.id===el.dataset.id);if(ag){unlinkAugFromPower(ag);renderMain();save();toast('Augment aus Slot gelöst');}break;}
    case 'toggle-pw-collapse': {const it=findPwItem(el.dataset.kind,el.dataset.id);if(it){it.collapsed=!it.collapsed;renderMain();save(false);}break;}
    case 'toggle-pw-filter': UI.pwFilterOpen=!UI.pwFilterOpen; renderMain(); break;
    case 'toggle-pw-filter-mode': UI.pwFilterMode=UI.pwFilterMode==='and'?'or':'and'; renderMain(); break;
    case 'toggle-pw-filter-linked': UI.pwFilterIncludeLinkedAugs=!UI.pwFilterIncludeLinkedAugs; renderMain(); break;
    case 'toggle-pw-filter-opt': {
      const fk=el.dataset.fkind, fv=String(el.dataset.fval||'');
      const arrKey=fk==='type'?'pwFilterTypes':fk==='art'?'pwFilterArts':fk==='asub'?'pwFilterActionSubs':fk==='tier'?'pwFilterTiers':'pwFilterTags';
      if(!Array.isArray(UI[arrKey])) UI[arrKey]=[];
      const idx=UI[arrKey].indexOf(fv);
      if(idx>=0) UI[arrKey].splice(idx,1);
      else if(fv) UI[arrKey].push(fv);
      renderMain();
      break;
    }
    case 'reset-pw-filter': UI.pwFilterTypes=[]; UI.pwFilterArts=[]; UI.pwFilterActionSubs=[]; UI.pwFilterTiers=[]; UI.pwFilterTags=[]; renderMain(); toast('Kräfte-Filter zurückgesetzt'); break;
    case 'collapse-all-pw': {const v=el.dataset.val==='1';[...S.powers,...S.augments,...S.powerSections].forEach(it=>{it.collapsed=v;});renderMain();save(false);break;}
    case 'ask-del-pw': {
      const prevWinX=window.scrollX, prevWinY=window.scrollY;
      UI.confirmDelId=el.dataset.id;
      if(document.activeElement) document.activeElement.blur();
      renderMain();
      window.scrollTo(prevWinX,prevWinY);
      requestAnimationFrame(()=>window.scrollTo(prevWinX,prevWinY));
      break;
    }
    case 'cancel-del-pw': {
      const prevWinX=window.scrollX, prevWinY=window.scrollY;
      UI.confirmDelId=null;
      renderMain();
      window.scrollTo(prevWinX,prevWinY);
      break;
    }
    case 'confirm-del-pw': {
      const prevWinX=window.scrollX, prevWinY=window.scrollY;
      const id=el.dataset.id, isAug=el.dataset.kind==='augment'; UI.confirmDelId=null;
      closeCtxMenu({silent:true});
      if(UI.pwQuickEditIds instanceof Set) UI.pwQuickEditIds.delete(pwQuickKey(isAug?'augment':'power',id));
      withPoolSync(()=>{
        if(isAug){const a=S.augments.find(x=>x.id===id);S.augments=S.augments.filter(x=>x.id!==id);logChron(`Augment gelöscht${a?.name?`: "${a.name}"`:''}.`);}
        else{const p=S.powers.find(x=>x.id===id);const inheritedSec=getValidPwSecId(p?.sectionId);S.augments.forEach(a=>{if(a.parentPowerId===id){a.parentPowerId='';a.sectionId=inheritedSec;}});S.powers=S.powers.filter(x=>x.id!==id);logChron(`Kraft gelöscht${p?.name?`: "${p.name}"`:''}.`);}
      });
      if(D.powerId===id&&(D.powerKind===(isAug?'augment':'power'))){D.powerKind=null;D.powerId=null;}
      syncDiceFromSheet(); renderAll();
      window.scrollTo(prevWinX,prevWinY);
      requestAnimationFrame(()=>window.scrollTo(prevWinX,prevWinY));
      toast('Eintrag gelöscht'); break;
    }
    case 'move-pw': movePwOrder(el.dataset.id,el.dataset.dir); break;
    case 'move-aug': moveAugOrder(el.dataset.id,el.dataset.dir); break;
    case 'toggle-pw-man': {
      const k=el.dataset.kind==='augment'?'augment':'power', it=findPwItem(k,el.dataset.id);
      if(!it) break;
      if(it.manualCost){
        const d=PW_TIERS[it.tier]||PW_TIERS.marginal;
        it.manualCost=false; it.showManual=false; it.sp=d.sp; it.msp=d.msp;
        renderAll(); save(false); toast('Standardkosten wiederhergestellt');
        break;
      }
      it.showManual=!it.showManual;
      if(it.showManual&&UI.pwMode!=='edit'){if(!(UI.pwQuickEditIds instanceof Set))UI.pwQuickEditIds=new Set();UI.pwQuickEditIds.add(pwQuickKey(k,it.id));it.collapsed=false;}
      renderMain(); save(false);
      break;
    }
    case 'gift-pw': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      if(it){
        const c=calcPwCost(it), isGifted=it.manualCost&&c.sp===0&&c.msp===0;
        if(isGifted){
          const d=PW_TIERS[it.tier]||PW_TIERS.marginal;
          it.manualCost=false;it.sp=d.sp;it.msp=d.msp;
          renderAll();toast('Standardkosten wiederhergestellt');
        }else{
          it.manualCost=true;it.sp=0;it.msp=0;
          renderAll();toast('Auf 0 SP (Geschenkt) gesetzt');
        }
      }
      break;
    }
    case 'toggle-pw-dd': {
      const k=String(el.dataset.ddkey||'');
      UI.openPwMenu=(UI.openPwMenu===k)?'':k;
      hideTooltip();
      renderMain();
      break;
    }
    case 'set-pw-main-art': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      if(it){
        const rawV=String(el.dataset.val||'').trim();
        const m=rawV?findMainArt(rawV):'';
        it.arts=m?[m]:[];
        it.art=m;
        it.artManual=false;
        UI.openPwMenu='';
        hideTooltip();
        save(); renderMain();
      }
      break;
    }
    case 'toggle-pw-main-art': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      const rawV=String(el.dataset.val||'').trim();
      const mainArt=findMainArt(rawV);
      if(it&&mainArt){
        const cur=new Set(getPwMainArts(it).map(a=>findMainArt(a)).filter(Boolean));
        if(cur.has(mainArt)) cur.delete(mainArt);
        else cur.add(mainArt);
        it.arts=DEF_MAIN_ARTS.filter(a=>cur.has(a));
        it.art=it.arts[0]||'';
        it.artManual=false;
        hideTooltip();
        save(); renderMain();
      }else if(it&&rawV&&String(it.art||'').trim()===rawV){
        it.arts=[];
        it.art='';
        it.artManual=false;
        hideTooltip();
        save(); renderMain();
      }
      break;
    }
    case 'toggle-pw-asub': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      const asub=findActionSub(el.dataset.val);
      if(it&&asub){
        const cur=new Set(Array.isArray(it.actionSubs)?it.actionSubs:[]);
        if(cur.has(asub)) cur.delete(asub);
        else cur.add(asub);
        it.actionSubs=DEF_ACTION_SUBS.filter(a=>cur.has(a));
        hideTooltip();
        save(); renderMain();
      }
      break;
    }
    case 'rm-pw-tag': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      if(it){
        it.tags=(Array.isArray(it.tags)?it.tags:[]).filter(t=>t!==el.dataset.val);
        save(); renderMain();
      }
      break;
    }
    case 'add-custom-pw-tag': {
      addCustomPwTagFromInput(el.dataset.kind,el.dataset.id);
      break;
    }
    case 'toggle-pw-ar': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      if(it){
        it.actionRoll=normActionRoll(it.actionRoll);
        it.actionRoll.enabled=!it.actionRoll.enabled;
        if(!it.actionRoll.enabled&&D.powerId===it.id){
          D.powerKind=null;D.powerId=null;
        }
        syncDiceFromSheet();
        renderMain();
        if(D.open) renderDice();
        save();
      }
      break;
    }
    case 'set-pw-edit-tab': {
      const id=String(el.dataset.id||''), tab=String(el.dataset.tab||'general');
      if(!id) break;
      if(!UI.pwEditTab) UI.pwEditTab={};
      UI.pwEditTab[id]=['general','roll','fx'].includes(tab)?tab:'general';
      renderMain();
      break;
    }
    case 'pw-ar-select-roll': {
      const id=String(el.dataset.id||'').trim();
      if(id){
        if(!UI.pwEditRollIdx) UI.pwEditRollIdx={};
        const rVal=toInt(el.dataset.ridx,0);
        UI.pwEditRollIdx[id]=rVal<0?-1:rVal;
        renderMain();
      }
      break;
    }
    case 'pw-ar-add-roll': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      if(it){
        if(!Array.isArray(it.extraRolls)) it.extraRolls=[];
        if(it.extraRolls.length<5){
          if(it.extraRolls.length===0&&Array.isArray(it.fxStatusSpecs)){
            it.fxStatusSpecs.forEach(sp=>{
              if(sp&&typeof sp==='object'&&toInt(sp.rollIdx,-1)<0) sp.rollIdx=0;
            });
          }
          const prev=getPowerRollAt(it,it.extraRolls.length);
          const nextRoll=normActionRoll({
            enabled:true,
            rollLabel:'',
            rollCat:prev.rollCat||'Normaler Test',
            skillId:prev.skillId||'',
            skillName:prev.skillName||'',
            attrKey:prev.attrKey||'',
            dealsEgDmg:prev.dealsEgDmg,
            dmgMode:prev.dmgMode||'eg',
            dmgPool:prev.dmgPool==='ap'?'map':(prev.dmgPool==='lp'?'mlp':prev.dmgPool),
            oppDefMode:prev.oppDefMode||'auto',
            oppDefAttr:prev.oppDefAttr==='KO'?'WK':'KO',
            oppDefPreset:prev.oppDefPreset||'dodge',
            oppDefManualDiff:toInt(prev.oppDefManualDiff,40)
          });
          it.extraRolls.push(nextRoll);
          if(!UI.pwEditRollIdx) UI.pwEditRollIdx={};
          UI.pwEditRollIdx[it.id]=it.extraRolls.length;
          syncDiceFromSheet();
          renderMain();
          if(D.open) renderDice();
          save();
          toast(`🎲 Test ${it.extraRolls.length+1} hinzugefügt — wähle jetzt die Statuseffekte für Test ${it.extraRolls.length+1}`);
        }
      }
      break;
    }
    case 'pw-ar-set-sg': {
      const it=findPwItem(el.dataset.kind,el.dataset.id), rIdx=Math.max(0,toInt(el.dataset.ridx,0));
      if(it){
        const ar=getPowerRollAt(it,rIdx);
        ar.oppDefMode='manual';
        ar.oppDefManualDiff=Math.max(0,Math.min(200,toInt(el.dataset.val,40)));
        setPowerRollAt(it,rIdx,ar);
        syncDiceFromSheet();
        renderMain();
        if(D.open) renderDice();
        save();
      }
      break;
    }
    case 'pw-ar-del-roll': {
      const it=findPwItem(el.dataset.kind,el.dataset.id), rIdx=Math.max(0,toInt(el.dataset.ridx,0));
      if(it&&rIdx>0&&Array.isArray(it.extraRolls)&&it.extraRolls[rIdx-1]){
        it.extraRolls.splice(rIdx-1,1);
        if(Array.isArray(it.fxStatusSpecs)){
          it.fxStatusSpecs.forEach(sp=>{
            if(!sp||typeof sp!=='object') return;
            const sr=toInt(sp.rollIdx,-1);
            if(sr===rIdx) sp.rollIdx=-1;
            else if(sr>rIdx) sp.rollIdx=sr-1;
          });
        }
        if(!UI.pwEditRollIdx) UI.pwEditRollIdx={};
        UI.pwEditRollIdx[it.id]=Math.max(0,rIdx-1);
        if(D.powerId===it.id&&toInt(D.powerRollIdx,0)>=1+it.extraRolls.length) D.powerRollIdx=0;
        syncDiceFromSheet();
        renderMain();
        if(D.open) renderDice();
        save();
        toast('🗑️ Zusatzwurf entfernt');
      }
      break;
    }
    case 'pw-ar-add-block': {
      const it=findPwItem(el.dataset.kind,el.dataset.id), blk=el.dataset.block, rIdx=Math.max(0,toInt(el.dataset.ridx,0));
      if(it){
        const ar=getPowerRollAt(it,rIdx);
        ar.enabled=true;
        if(blk==='selfMod'){ar.hasSelfMod=true;if(!ar.selfModVal||ar.selfModVal<1)ar.selfModVal=1;}
        else if(blk==='egDmg'){ar.dealsEgDmg=true;if(ar.rollCat==='Normaler Test')ar.rollCat='Trefferwurf';}
        else if(blk==='replaceDmgType'){
          ar.dealsEgDmg=true;ar.replaceDmgType=true;
          if(ar.rollCat==='Normaler Test')ar.rollCat='Trefferwurf';
          if(!Array.isArray(ar.dmgTypes)||!ar.dmgTypes.length){
            const defDt=getSheetDmgTypeList(S)[0]||'Feuer';
            ar.dmgTypes=[defDt];
            ar.dmgType=defDt;
          }
        }
        else if(blk==='replaceDmgTypeMlp'){
          ar.dealsEgDmg=true;ar.replaceDmgTypeMlp=true;
          if(ar.rollCat==='Normaler Test')ar.rollCat='Trefferwurf';
          if(!Array.isArray(ar.dmgTypesMlp)||!ar.dmgTypesMlp.length){
            ar.dmgTypesMlp=[getSheetMlpDmgTypeList(S)[0]||'Stress'];
          }
        }
        else if(blk==='targetMod'){ar.hasTargetMod=true;if(!ar.targetModVal||ar.targetModVal<1)ar.targetModVal=1;}
        else if(blk==='useWeapon'){ar.useWeapon=true;}
        setPowerRollAt(it,rIdx,ar);
        if(D.powerId===it.id&&toInt(D.powerRollIdx,0)===rIdx&&(blk==='egDmg'||blk==='replaceDmgType'||blk==='replaceDmgTypeMlp')) D.wRollCat=ar.rollCat;
        syncDiceFromSheet();
        renderMain();
        if(D.open) renderDice();
        save();
      }
      break;
    }
    case 'pw-ar-rm-block': {
      const it=findPwItem(el.dataset.kind,el.dataset.id), blk=el.dataset.block, rIdx=Math.max(0,toInt(el.dataset.ridx,0));
      if(it){
        const ar=getPowerRollAt(it,rIdx);
        if(blk==='selfMod') ar.hasSelfMod=false;
        else if(blk==='egDmg'){ar.dealsEgDmg=false;ar.replaceDmgType=false;ar.replaceDmgTypeMlp=false;}
        else if(blk==='replaceDmgType'){ar.replaceDmgType=false;ar.dmgTypes=[];}
        else if(blk==='replaceDmgTypeMlp'){ar.replaceDmgTypeMlp=false;ar.dmgTypesMlp=[];}
        else if(blk==='targetMod') ar.hasTargetMod=false;
        else if(blk==='useWeapon'){ar.useWeapon=false;if(D.powerId===it.id&&toInt(D.powerRollIdx,0)===rIdx){D.weaponId=null;D.shieldId=null;}}
        setPowerRollAt(it,rIdx,ar);
        syncDiceFromSheet();
        renderMain();
        if(D.open) renderDice();
        save();
      }
      break;
    }
    case 'pw-ar-step': {
      const it=findPwItem(el.dataset.kind,el.dataset.id), f=el.dataset.field, d=toInt(el.dataset.d,0), rIdx=Math.max(0,toInt(el.dataset.ridx,0));
      if(it&&(f==='selfModVal'||f==='targetModVal')){
        const ar=getPowerRollAt(it,rIdx);
        ar[f]=Math.max(1,Math.min(10,toInt(ar[f],1)+d));
        setPowerRollAt(it,rIdx,ar);
        syncDiceFromSheet();
        renderMain();
        if(D.open) renderDice();
        save();
      }
      break;
    }
    case 'pw-ar-set-pool': {
      const it=findPwItem(el.dataset.kind,el.dataset.id), pl=normDmgPool(el.dataset.pool), rIdx=Math.max(0,toInt(el.dataset.ridx,0));
      if(it){
        const ar=getPowerRollAt(it,rIdx);
        ar.dmgPool=pl;
        setPowerRollAt(it,rIdx,ar);
        if(D.powerId===it.id&&toInt(D.powerRollIdx,0)===rIdx) D.atkPool=pl;
        syncDiceFromSheet();
        renderMain();
        if(D.open) renderDice();
        save();
      }
      break;
    }
    case 'pw-ar-set-dmgmode': {
      const it=findPwItem(el.dataset.kind,el.dataset.id), dm=el.dataset.mode==='fixed'?'fixed':'eg', rIdx=Math.max(0,toInt(el.dataset.ridx,0));
      if(it){
        const ar=getPowerRollAt(it,rIdx);
        ar.dmgMode=dm;
        setPowerRollAt(it,rIdx,ar);
        syncDiceFromSheet();
        renderMain();
        if(D.open) renderDice();
        save();
      }
      break;
    }
    case 'pw-ar-toggle-dmgtype': {
      const it=findPwItem(el.dataset.kind,el.dataset.id), rIdx=Math.max(0,toInt(el.dataset.ridx,0));
      const pl=el.dataset.pool==='mlp'?'mlp':'lp';
      const dt=String(el.dataset.dt||'').trim();
      if(it&&dt){
        const ar=getPowerRollAt(it,rIdx);
        ar.enabled=true; ar.dealsEgDmg=true;
        if(pl==='mlp'){
          ar.replaceDmgTypeMlp=true;
          if(!Array.isArray(ar.dmgTypesMlp)) ar.dmgTypesMlp=[];
          const idx=ar.dmgTypesMlp.findIndex(x=>x.toLowerCase()===dt.toLowerCase());
          if(idx>=0) ar.dmgTypesMlp.splice(idx,1);
          else ar.dmgTypesMlp.push(dt);
          if(!ar.dmgTypesMlp.length) ar.replaceDmgTypeMlp=false;
        }else{
          ar.replaceDmgType=true;
          if(!Array.isArray(ar.dmgTypes)) ar.dmgTypes=[];
          const idx=ar.dmgTypes.findIndex(x=>x.toLowerCase()===dt.toLowerCase());
          if(idx>=0) ar.dmgTypes.splice(idx,1);
          else ar.dmgTypes.push(dt);
          ar.dmgType=ar.dmgTypes[0]||ar.dmgType;
          if(!ar.dmgTypes.length) ar.replaceDmgType=false;
        }
        setPowerRollAt(it,rIdx,ar);
        syncDiceFromSheet();
        renderMain();
        if(D.open) renderDice();
        save();
      }
      break;
    }
    case 'pw-ar-add-dmgtype': {
      addCustomDmgTypeFromPwInput(el.dataset.kind,el.dataset.id,el.dataset.pool==='mlp'?'mlp':'lp',toInt(el.dataset.ridx,0));
      break;
    }
    case 'set-pw-bld-mode': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      if(it){
        const rawM=el.dataset.mode;
        const mode=['skill','dyn','formula','sit','armor','dmg','regen','stat'].includes(rawM)?rawM:(it.bldMode==='skill'?'stat':'skill');
        if(it.bldMode!==mode){
          it.bldMode=mode;
          if(mode==='skill'){
            if(it.bldSkApplyTo!=='scale') it.bldSkApplyTo='test';
            const named=(S.skills||[]).filter(s=>s&&String(s.name||'').trim()).sort((a,b)=>String(a.name).trim().localeCompare(String(b.name).trim(),'de'));
            if(it.bldSkApplyTo==='scale'){
              if(!it.bldSkId||(!it.bldSkId.startsWith('attr:')&&it.bldSkId!=='all_attrs')) it.bldSkId='all_attrs';
            }else if(!it.bldSkId||!named.some(s=>s.id===it.bldSkId)) it.bldSkId=named[0]?.id||'';
            if(!String(it.bldSkCnt||'').replace(/\D/g,'').replace(/^0+/,'')) it.bldSkCnt='1';
            if(it.bldSkKind!=='dis') it.bldSkKind='adv';
          }else if(mode==='sit'){
            if(!String(it.bldSitCnt||'').replace(/\D/g,'').replace(/^0+/,'')) it.bldSitCnt='1';
            if(it.bldSitKind!=='dis') it.bldSitKind='adv';
            if(!String(it.bldSitScope||'').trim()) it.bldSitScope='all';
          }else if(mode==='armor'){
            if(it.bldArmorKind!=='gmrp') it.bldArmorKind='grp';
            if(!String(it.bldArmorAmt||'').trim()) it.bldArmorAmt='+1';
            if(it.bldArmorAll===undefined) it.bldArmorAll=true;
            if(!Array.isArray(it.bldArmorZones)) it.bldArmorZones=[];
          }else if(mode==='dmg'){
            if(it.bldDmgPool!=='ment') it.bldDmgPool='phys';
            if(!['all','melee','ranged'].includes(it.bldDmgSub)) it.bldDmgSub='all';
            if(!String(it.bldDmgAmt||'').trim()) it.bldDmgAmt='+1';
            if(it.bldDmgAllTypes===undefined) it.bldDmgAllTypes=true;
            if(!Array.isArray(it.bldDmgTypes)) it.bldDmgTypes=[];
          }else if(mode==='regen'){
            if(!['add','mult','set'].includes(it.bldRegenOp)) it.bldRegenOp='add';
            if(!['lp','mlp','both'].includes(it.bldRegenPool)) it.bldRegenPool='lp';
            if(it.bldRegenVal===undefined||it.bldRegenVal===null||String(it.bldRegenVal).trim()==='') it.bldRegenVal=it.bldRegenOp==='mult'?'2':it.bldRegenOp==='set'?'0':'+1';
          }else if(mode==='formula'){
            if(!String(it.bldFormTarget||'').trim()) it.bldFormTarget='lp';
            if(it.bldFormExpr===undefined||it.bldFormExpr===null||!String(it.bldFormExpr).trim()) it.bldFormExpr='(KO + ST) / 4';
            if(!['floor','round','ceil'].includes(it.bldFormRound)) it.bldFormRound='floor';
          }else if(mode==='dyn'){
            if(!String(it.bldDynVar||'').trim()) it.bldDynVar='WA';
            if(it.bldDynFactor===undefined||it.bldDynFactor===null) it.bldDynFactor='/2';
            if(!['','floor','ceil','round'].includes(it.bldDynRound)) it.bldDynRound='';
            if(!['desc','effects','rules'].includes(it.bldDynTarget)) it.bldDynTarget='desc';
          }
          renderMain(); save();
        }
      }
      break;
    }
    case 'pw-bld-armor-scope': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      if(it){
        it.bldArmorAll=el.dataset.all==='1';
        if(!Array.isArray(it.bldArmorZones)) it.bldArmorZones=[];
        renderMain(); save();
      }
      break;
    }
    case 'pw-bld-armor-zone': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      const zn=String(el.dataset.zone||'').trim();
      if(it&&zn){
        const cur=Array.isArray(it.bldArmorZones)?[...it.bldArmorZones]:[];
        const idx=cur.findIndex(z=>String(z||'').toLowerCase()===zn.toLowerCase());
        if(idx>=0) cur.splice(idx,1);
        else cur.push(zn);
        it.bldArmorZones=cur;
        it.bldArmorAll=false;
        renderMain(); save();
      }
      break;
    }
    case 'pw-bld-dmg-scope': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      if(it){
        it.bldDmgAllTypes=el.dataset.all==='1';
        if(!Array.isArray(it.bldDmgTypes)) it.bldDmgTypes=[];
        renderMain(); save();
      }
      break;
    }
    case 'pw-bld-dmg-type': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      const dt=String(el.dataset.dtype||'').trim();
      if(it&&dt){
        const cur=Array.isArray(it.bldDmgTypes)?[...it.bldDmgTypes]:[];
        const idx=cur.findIndex(x=>String(x||'').toLowerCase()===dt.toLowerCase());
        if(idx>=0) cur.splice(idx,1);
        else cur.push(dt);
        it.bldDmgTypes=cur;
        it.bldDmgAllTypes=false;
        renderMain(); save();
      }
      break;
    }
    case 'ins-token': {const it=findPwItem(el.dataset.kind,el.dataset.id);if(it){const tok=getPwBuilderToken(it);if(tok)insertTokenAtCursor(el.dataset.kind,el.dataset.id,tok);}break;}
    case 'rm-token': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      if(it){
        const tks=getAllParsedEffectChips(it.effects),tk=tks[+el.dataset.tidx];
        if(tk){
          withPoolSync(()=>{
            const prev=String(it.effects||'');
            let nx=prev.replace(tk.raw,'');
            if(nx===prev) nx=prev.replace(esc(tk.raw),'');
            if(nx===prev){
              const flexRe=new RegExp(tk.raw.split(/(\s+)/).map(p=>/^\s+$/.test(p)?'(?:\\s|<[^>]+>|&nbsp;)+':escReStr(p)).join('(?:<[^>]+>)*'));
              nx=prev.replace(flexRe,'');
            }
            it.effects=nx.replace(/\s{2,}/g,' ').trim();
          });
          syncDiceFromSheet();renderMain();renderHeader();if(D.open)renderDice();save();
        }
      }
      break;
    }
    case 'toggle-apply-mods': {const it=findPwItem(el.dataset.kind,el.dataset.id);if(it){withPoolSync(()=>{it.applyMods=!it.applyMods;});syncDiceFromSheet();renderAll();toast(it.applyMods?'Effekt-Bausteine auf Charakterbogen aktiv!':'Effekt-Bausteine deaktiviert');}break;}
    case 'spend-pw': beginDeploy(el.dataset.kind, el.dataset.id); break;
    case 'fx-prompt-cancel': UI.fxPrompt=null; renderFxPrompt(); break;
    case 'fx-prompt-pick-status': {
      const p=UI.fxPrompt, sIdx=toInt(el.dataset.sidx,-1), k=String(el.dataset.key||'').trim();
      if(p&&Array.isArray(p.statusPicks)&&p.statusPicks[sIdx]&&k){
        p.statusPicks[sIdx].statusKey=k;
        p.statusPicks[sIdx].iniDir=k==='abgelenkt'?-1:1;
        // Komfort für Basisaktion Schub: Gestärkt/Beweglich → 1 AP, Konzentriert/Entschlossen → 1 mAP
        const it=findPwItem(p.kind,p.id);
        if(it&&it.fxAskRes&&p.res&&typeof p.res==='object'){
          if(k==='gestaerkt'||k==='beweglich'){
            p.res={ap:'1'};
          }else if(k==='konzentriert'||k==='entschlossen'){
            p.res={map:'1'};
          }
        }
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-st-step': {
      const p=UI.fxPrompt, sIdx=toInt(el.dataset.sidx,-1), d=toInt(el.dataset.d,0);
      if(p&&Array.isArray(p.statusPicks)&&p.statusPicks[sIdx]){
        p.statusPicks[sIdx].stacks=String(Math.max(1,toInt(p.statusPicks[sIdx].stacks,1)+d));
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-kst-step': {
      const p=UI.fxPrompt, sIdx=toInt(el.dataset.sidx,-1), k=String(el.dataset.key||'').trim(), d=toInt(el.dataset.d,0);
      if(p&&Array.isArray(p.statusPicks)&&p.statusPicks[sIdx]&&k){
        const pk=p.statusPicks[sIdx];
        if(!pk.stacksByKey||typeof pk.stacksByKey!=='object') pk.stacksByKey={};
        const cur=toInt(getStatusSpecStacksForKey(pk,k,pk.stacks||'1'),1);
        pk.stacksByKey[k]=String(Math.max(1,cur+d));
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-st-inidir': {
      const p=UI.fxPrompt, sIdx=toInt(el.dataset.sidx,-1);
      if(p&&Array.isArray(p.statusPicks)&&p.statusPicks[sIdx]){
        const pk=p.statusPicks[sIdx];
        if(el.dataset.dir!==undefined&&el.dataset.dir!==''){
          pk.iniDir=normIniDir(el.dataset.dir,1);
        }else{
          pk.iniDir=cycleIniDir(pk.iniDir);
        }
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-sp-mtoggle': {
      const p=UI.fxPrompt, sIdx=toInt(el.dataset.sidx,-1), tid=String(el.dataset.tid||'').trim();
      if(p&&Array.isArray(p.statusPicks)&&p.statusPicks[sIdx]){
        const cur=Array.isArray(p.statusPicks[sIdx].targetIds)?[...p.statusPicks[sIdx].targetIds]:[];
        const idx=cur.indexOf(tid);
        if(idx>=0) cur.splice(idx,1); else cur.push(tid);
        p.statusPicks[sIdx].targetIds=cur;
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-sp-mtoggle-preset': {
      const p=UI.fxPrompt, sIdx=toInt(el.dataset.sidx,-1), preset=String(el.dataset.preset||'');
      if(p&&Array.isArray(p.statusPicks)&&p.statusPicks[sIdx]){
        const tgts=campaignTargets();
        if(preset==='enemies') p.statusPicks[sIdx].targetIds=tgts.filter(t=>t.enemy).map(t=>t.id);
        else if(preset==='allies') p.statusPicks[sIdx].targetIds=[...(S.charId?[S.charId]:[]),...tgts.filter(t=>!t.enemy).map(t=>t.id)];
        else p.statusPicks[sIdx].targetIds=[];
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-heal-mtoggle': {
      const p=UI.fxPrompt, tid=String(el.dataset.tid||'').trim();
      if(p){
        const cur=Array.isArray(p.healTargetIds)?[...p.healTargetIds]:[];
        const idx=cur.indexOf(tid);
        if(idx>=0) cur.splice(idx,1); else cur.push(tid);
        p.healTargetIds=cur;
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-heal-mtoggle-preset': {
      const p=UI.fxPrompt, preset=String(el.dataset.preset||'');
      if(p){
        const tgts=campaignTargets();
        if(preset==='enemies') p.healTargetIds=tgts.filter(t=>t.enemy).map(t=>t.id);
        else if(preset==='allies') p.healTargetIds=[...(S.charId?[S.charId]:[]),...tgts.filter(t=>!t.enemy).map(t=>t.id)];
        else p.healTargetIds=[];
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-xfer-mtoggle': {
      const p=UI.fxPrompt, tid=String(el.dataset.tid||'').trim();
      if(p){
        const cur=Array.isArray(p.targetIds)?[...p.targetIds]:[];
        const idx=cur.indexOf(tid);
        if(idx>=0) cur.splice(idx,1); else cur.push(tid);
        p.targetIds=cur;
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-xfer-mtoggle-preset': {
      const p=UI.fxPrompt, preset=String(el.dataset.preset||'');
      if(p){
        const tgts=campaignTargets();
        if(preset==='enemies') p.targetIds=tgts.filter(t=>t.enemy).map(t=>t.id);
        else if(preset==='allies') p.targetIds=[...(S.charId?[S.charId]:[]),...tgts.filter(t=>!t.enemy).map(t=>t.id)];
        else p.targetIds=[];
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-set-action-art': {
      const p=UI.fxPrompt; if(!p) break;
      const nextArt=String(el.dataset.val||'').trim();
      if(nextArt){
        p.actionArt=nextArt;
        p.actionAccel=false;
        p.actionSkip=false;
        renderFxPrompt();
      }
      break;
    }
    case 'fx-prompt-toggle-accel': {
      const p=UI.fxPrompt; if(!p) break;
      p.actionAccel=!p.actionAccel;
      if(p.actionAccel) p.actionSkip=false;
      renderFxPrompt();
      break;
    }
    case 'fx-prompt-toggle-skip-action': {
      const p=UI.fxPrompt; if(!p) break;
      p.actionSkip=!p.actionSkip;
      if(p.actionSkip) p.actionAccel=false;
      renderFxPrompt();
      break;
    }
    case 'fx-prompt-ok': {
      const p=UI.fxPrompt; if(!p) break;
      const res={};
      document.querySelectorAll('[data-fx-res]').forEach(inp=>{res[inp.dataset.fxRes]=inp.value;});
      const dmg=document.querySelector('[data-fx-dmg]')?.value;
      const targetId=document.querySelector('[data-fx-target]')?.value||'';
      const targetIds=Array.isArray(p.targetIds)?[...p.targetIds]:[];
      const healTargetEl=document.querySelector('[data-fx-heal-target]');
      const healTargetId=healTargetEl?healTargetEl.value:'';
      const healTargetIds=Array.isArray(p.healTargetIds)?[...p.healTargetIds]:[];
      const healAmts=[];
      document.querySelectorAll('[data-fx-heal-idx]').forEach(inp=>{healAmts[toInt(inp.dataset.fxHealIdx,0)]=inp.value;});
      const statusPicks=Array.isArray(p.statusPicks)?p.statusPicks.map(x=>({...x,stacksByKey:clone(x.stacksByKey||{}),targetIds:Array.isArray(x.targetIds)?[...x.targetIds]:[]})):[];
      document.querySelectorAll('[data-fx-sp-en]').forEach(cb=>{const i=toInt(cb.dataset.fxSpEn,-1);if(statusPicks[i])statusPicks[i].enabled=cb.checked;});
      document.querySelectorAll('[data-fx-sp-key]').forEach(sel=>{const i=toInt(sel.dataset.fxSpKey,-1);if(statusPicks[i])statusPicks[i].statusKey=sel.value;});
      document.querySelectorAll('[data-fx-sp-stacks]').forEach(inp=>{const i=toInt(inp.dataset.fxSpStacks,-1);if(statusPicks[i])statusPicks[i].stacks=inp.value;});
      document.querySelectorAll('[data-fx-sp-kstacks]').forEach(inp=>{
        const raw=String(inp.dataset.fxSpKstacks||''), sep=raw.indexOf(':');
        if(sep>0){
          const i=toInt(raw.slice(0,sep),-1), k=raw.slice(sep+1);
          if(statusPicks[i]&&k){
            if(!statusPicks[i].stacksByKey||typeof statusPicks[i].stacksByKey!=='object') statusPicks[i].stacksByKey={};
            statusPicks[i].stacksByKey[k]=inp.value;
          }
        }
      });
      document.querySelectorAll('[data-fx-sp-dur]').forEach(sel=>{const i=toInt(sel.dataset.fxSpDur,-1);if(statusPicks[i])statusPicks[i].durType=sel.value;});
      document.querySelectorAll('[data-fx-sp-durn]').forEach(inp=>{const i=toInt(inp.dataset.fxSpDurn,-1);if(statusPicks[i])statusPicks[i].durN=Math.max(1,toInt(inp.value,1));});
      document.querySelectorAll('[data-fx-sp-durowner]').forEach(sel=>{const i=toInt(sel.dataset.fxSpDurowner,-1);if(statusPicks[i])statusPicks[i].durOwner=sel.value==='caster'?'caster':'target';});
      document.querySelectorAll('[data-fx-sp-target]').forEach(sel=>{const i=toInt(sel.dataset.fxSpTarget,-1);if(statusPicks[i])statusPicks[i].targetId=sel.value;});
      finishDeploy(p.kind, p.id, {
        res, dmg, targetId, targetIds, healTargetId, healTargetIds, healAmts, statusPicks,
        rollIdx: p.rollIdx, autoRollAfter: p.autoRollAfter,
        actionArt: p.actionArt || '', actionAccel: Boolean(p.actionAccel), actionSkip: Boolean(p.actionSkip), forceAction: true
      });
      break;
    }
    case 'toggle-eq-stspec-open': {
      const key=`${el.dataset.owner}:${el.dataset.id}`;
      if(!UI.eqStatusOpen) UI.eqStatusOpen={};
      UI.eqStatusOpen[key]=!UI.eqStatusOpen[key];
      renderMain();
      break;
    }
    case 'stspec-add': {
      const host=resolveStatusSpecHost(el.dataset.owner,el.dataset.id);
      if(!host) break;
      const preset=el.dataset.preset||'fixed';
      const isEq=el.dataset.owner==='weapon'||el.dataset.owner==='armor'||el.dataset.owner==='ammo';
      const hasPwRoll=Boolean(!isEq&&host.item?.actionRoll?.enabled);
      const rIdx=(el.dataset.ridx!==undefined&&el.dataset.ridx!=='')?toInt(el.dataset.ridx,-1):-1;
      const defTarget=isEq?'target':(host.item?.fxAoE?'multi':'target');
      const defTrigger=(isEq||hasPwRoll)?'on_hit':'always';
      const allDefs=getAllStatusDefs(S);
      if(preset==='schub'){
        const blocked=new Set();
        host.list.forEach(o=>{ if(o&&o.op==='remove'&&o.mode==='fixed'&&o.target!=='self'&&(rIdx<0||toInt(o.rollIdx,-1)<0||toInt(o.rollIdx,-1)===rIdx)) getStatusSpecKeys(o).forEach(k=>blocked.add(k)); });
        const choices=['gestaerkt','beweglich','konzentriert','entschlossen'].filter(k=>!blocked.has(k));
        host.list.push(normStatusSpec({op:'apply',mode:'choice',statusKey:choices[0]||'gestaerkt',choices:choices.length?choices:['gestaerkt','beweglich','konzentriert','entschlossen'],target:defTarget,stacks:'1',askStacks:false,durType:'phaseEnd',durN:1,askDur:false,triggerWhen:defTrigger,rollIdx:rIdx}));
      }else if(preset==='choice'){
        const k1=pickFirstNonConflictingStatusKey(host.list,'apply',defTarget,['gestaerkt','beweglich','konzentriert'],allDefs,rIdx);
        const k2=pickFirstNonConflictingStatusKey(host.list,'apply',defTarget,['beweglich','konzentriert','entschlossen'].filter(x=>x!==k1),allDefs,rIdx);
        host.list.push(normStatusSpec({op:'apply',mode:'choice',statusKey:k1,choices:[k1,k2].filter(Boolean),target:defTarget,stacks:'1',askStacks:false,durType:'default',durN:1,askDur:false,triggerWhen:defTrigger,rollIdx:rIdx}));
      }else if(preset==='remove'){
        const rmTarget=isEq?'target':(host.item?.fxAoE?'multi':'target');
        const k=pickFirstNonConflictingStatusKey(host.list,'remove',rmTarget,isEq?['gestaerkt','beweglich','konzentriert','entschlossen','geschwaecht']:['geschwaecht','eingeschraenkt','abgelenkt','gestaerkt'],allDefs,rIdx);
        host.list.push(normStatusSpec({op:'remove',removeMode:'all',mode:'fixed',statusKey:k,statusKeys:[k],target:rmTarget,stacks:'1',triggerWhen:defTrigger,rollIdx:rIdx}));
      }else{
        const apTarget=(isEq||hasPwRoll)?(host.item?.fxAoE?'multi':'target'):(host.item?.fxAoE?'multi':'self');
        const k=pickFirstNonConflictingStatusKey(host.list,'apply',apTarget,(isEq||hasPwRoll)?['geschwaecht','eingeschraenkt','abgelenkt','verunsichert','gestaerkt']:['gestaerkt','beweglich','konzentriert','geschwaecht'],allDefs,rIdx);
        host.list.push(normStatusSpec({op:'apply',mode:'fixed',statusKey:k,statusKeys:[k],target:apTarget,stacks:'1',durType:'default',durN:1,triggerWhen:defTrigger,rollIdx:rIdx}));
      }
      renderMain(); save();
      break;
    }
    case 'stspec-rm': {
      const host=resolveStatusSpecHost(el.dataset.owner,el.dataset.id), idx=toInt(el.dataset.sidx,-1);
      if(host&&idx>=0&&idx<host.list.length){ host.list.splice(idx,1); renderMain(); save(); }
      break;
    }
    case 'stspec-set': {
      const host=resolveStatusSpecHost(el.dataset.owner,el.dataset.id), idx=toInt(el.dataset.sidx,-1), f=el.dataset.field, v=el.dataset.val;
      if(host&&host.list[idx]){
        const sp=host.list[idx];
        if(f==='op'){
          const nextOp=v==='remove'?'remove':'apply';
          sp.op=nextOp;
          if(sp.op==='apply'&&sp.mode==='any') sp.mode='fixed';
          const conflicts=getConflictingStatusKeysForSpec(host.list,idx,nextOp,sp.target);
          if(conflicts.size){
            const curKeys=getStatusSpecKeys(sp);
            const cleanKeys=curKeys.filter(k=>!conflicts.has(k));
            const dropped=curKeys.filter(k=>conflicts.has(k));
            if(dropped.length){
              const fallback=cleanKeys.length?cleanKeys:[pickFirstNonConflictingStatusKey(host.list.filter((_,i)=>i!==idx),nextOp,sp.target,['gestaerkt','geschwaecht','beweglich','eingeschraenkt'],getAllStatusDefs(S))];
              sp.statusKeys=fallback;
              sp.statusKey=fallback[0]||'gestaerkt';
              const dNames=dropped.map(k=>findStatusDef(k,S)?.name||k).join(', ');
              toast(`⚠️ Konflikt vermieden: ${dNames} wird bereits ${nextOp==='remove'?'ausgelöst':'entfernt'} und wurde angepasst.`);
            }
            if(Array.isArray(sp.choices)) sp.choices=sp.choices.filter(k=>!conflicts.has(k));
          }
        }else if(f==='mode'){
          sp.mode=v==='choice'?'choice':(v==='any'&&sp.op==='remove'?'any':'fixed');
          if(sp.mode==='choice'&&(!Array.isArray(sp.choices)||!sp.choices.length)){
            const conflicts=getConflictingStatusKeysForSpec(host.list,idx);
            const baseChoices=['gestaerkt','beweglich','konzentriert','entschlossen'].filter(k=>!conflicts.has(k));
            sp.choices=baseChoices.length?baseChoices:['gestaerkt','beweglich'];
          }
        }
        host.list[idx]=normStatusSpec(sp);
        renderMain(); save();
      }
      break;
    }
    case 'stspec-toggle': {
      const host=resolveStatusSpecHost(el.dataset.owner,el.dataset.id), idx=toInt(el.dataset.sidx,-1), f=el.dataset.field;
      if(host&&host.list[idx]&&f){
        host.list[idx][f]=!host.list[idx][f];
        if(f==='overrideInternal'&&host.list[idx].overrideInternal&&host.list[idx].durType==='default'){
          host.list[idx].durType='turnEnd';
        }
        renderMain(); save();
      }
      break;
    }
    case 'stspec-rm-key': {
      const host=resolveStatusSpecHost(el.dataset.owner,el.dataset.id), idx=toInt(el.dataset.sidx,-1), k=String(el.dataset.key||'').trim();
      if(host&&host.list[idx]&&k){
        const sp=host.list[idx];
        const cur=getStatusSpecKeys(sp);
        const next=cur.filter(x=>x!==k);
        if(next.length){
          if(sp.stacksByKey&&typeof sp.stacksByKey==='object') delete sp.stacksByKey[k];
          sp.statusKeys=next;
          sp.statusKey=next[0];
          if(next.length===1) sp.stacks=getStatusSpecStacksForKey(sp,next[0]);
          host.list[idx]=normStatusSpec(sp);
          renderMain(); save();
        }
      }
      break;
    }
    case 'stspec-rm-choice': {
      const host=resolveStatusSpecHost(el.dataset.owner,el.dataset.id), idx=toInt(el.dataset.sidx,-1), k=el.dataset.key;
      if(host&&host.list[idx]&&Array.isArray(host.list[idx].choices)){
        host.list[idx].choices=host.list[idx].choices.filter(x=>x!==k);
        renderMain(); save();
      }
      break;
    }
    case 'toggle-fx-dur': {const it=findPwItem(el.dataset.kind, el.dataset.id); if(it){it.fxDurOn=!it.fxDurOn; renderMain(); save();} break;}
    case 'toggle-fx-flag': {
      const it=findPwItem(el.dataset.kind, el.dataset.id); const flag=el.dataset.flag;
      if(it&&flag){
        it[flag]=!it[flag];
        if(flag==='fxHealOn'&&it.fxHealOn&&(!Array.isArray(it.fxHealEffects)||!it.fxHealEffects.length)){
          it.fxHealEffects=[{res:'lp',amt:5}];
        }
        if(flag==='fxXferOn'&&it.fxXferOn&&(!Array.isArray(it.fxXferList)||!it.fxXferList.length)){
          it.fxXferList=getActiveXferList(it);
          if(!it.fxXferList.length) it.fxXferList=[normXferEntry({kind:'adv',scope:'all',n:1,situativ:false})];
        }
        renderMain(); save();
      }
      break;
    }
    case 'fx-xfer-add': {
      const it=findPwItem(el.dataset.kind, el.dataset.id);
      if(it){
        if(!Array.isArray(it.fxXferList)||!it.fxXferList.length) it.fxXferList=getActiveXferList(it);
        it.fxXferList.push(normXferEntry({id:uid(),kind:'adv',scope:'all',attrKey:ATTRS[0]?.k||'ST',skillId:'',n:1,situativ:false,sitLabel:'',durMode:'',durN:1}));
        renderMain(); save();
      }
      break;
    }
    case 'fx-xfer-del': {
      const it=findPwItem(el.dataset.kind, el.dataset.id), idx=toInt(el.dataset.xidx,-1);
      if(it){
        if(!Array.isArray(it.fxXferList)||!it.fxXferList.length) it.fxXferList=getActiveXferList(it);
        if(idx>=0&&idx<it.fxXferList.length&&it.fxXferList.length>1){
          it.fxXferList.splice(idx,1);
          renderMain(); save();
        }
      }
      break;
    }
    case 'fx-xfer-toggle-sit': {
      const it=findPwItem(el.dataset.kind, el.dataset.id), idx=toInt(el.dataset.xidx,-1);
      if(it){
        if(!Array.isArray(it.fxXferList)||!it.fxXferList.length) it.fxXferList=getActiveXferList(it);
        if(it.fxXferList[idx]){
          it.fxXferList[idx].situativ=!it.fxXferList[idx].situativ;
          renderMain(); save();
        }
      }
      break;
    }
    case 'rm-pw-heal': {
      const it=findPwItem(el.dataset.kind, el.dataset.id), idx=toInt(el.dataset.hidx,-1);
      if(it&&Array.isArray(it.fxHealEffects)&&idx>=0&&idx<it.fxHealEffects.length){
        it.fxHealEffects.splice(idx,1);
        renderMain(); save();
      }
      break;
    }
    case 'rm-pw-status': {
      const it=findPwItem(el.dataset.kind, el.dataset.id), idx=toInt(el.dataset.sidx,-1);
      if(it&&Array.isArray(it.fxSelfStatuses)&&idx>=0&&idx<it.fxSelfStatuses.length){
        it.fxSelfStatuses.splice(idx,1);
        renderMain(); save();
      }
      break;
    }
    case 'pw-st-inidir': {
      const it=findPwItem(el.dataset.kind, el.dataset.id), idx=toInt(el.dataset.sidx,-1);
      if(it&&Array.isArray(it.fxSelfStatuses)&&it.fxSelfStatuses[idx]){
        it.fxSelfStatuses[idx].iniDir=cycleIniDir(it.fxSelfStatuses[idx].iniDir);
        renderMain(); save();
      }
      break;
    }
    case 'toggle-wp-ammo-base': {const w=S.weapons.find(x=>x.id===el.dataset.id); if(w){w.dmgFromAmmo=!w.dmgFromAmmo; renderMain(); save();} break;}
    case 'fx-decline': declineFxRequest(el.dataset.id); break;
    case 'fx-end': endActiveFx(el.dataset.kind, el.dataset.id); break;
    case 'fx-accept': {const req=listFxRequests().find(r=>r.id===el.dataset.id); if(req) acceptFxRequest(req); break;}

    case 'goto-log': {
      const kind=el.dataset.kind==='skill'?'skills':(el.dataset.kind==='augment'||el.dataset.kind==='power')?'powers':S.activeTab;
      S.activeTab=kind; UI.pwMode='view'; renderAll(false);
      const anchor=document.querySelector(`[data-fx-anchor="${el.dataset.kind}:${el.dataset.id}"]`)||document.getElementById(el.dataset.kind==='skill'?`sk_${el.dataset.id}`:'');
      anchor?.scrollIntoView({block:'center'});
      break;
    }
    case 'toggle-reserve-pw': {
      const kind=el.dataset.kind==='augment'?'augment':'power', it=findPwItem(kind,el.dataset.id);
      if(!it) break;
      const nm=String(it.name||'').trim()||(kind==='augment'?'Augment':'Kraft');
      if(it.reserved){
        it.reserved=false;
        it.reservedCosts=[];
        logChron(`🔓 Reservierung aufgehoben (${kind==='augment'?'Augment':'Kraft'}): ${nm}. Verbrauchte Kosten bleiben verbraucht.`);
        save(); renderHeader(); renderMain();
        toast('🔓 Reservierung aufgehoben. Verbrauchte Kosten kommen nicht zurück.');
      }else{
        const costs=getReservablePwCosts(it);
        if(!costs.length){ toast('⚠️ Bitte zuerst AP, mAP, LP oder mLP als Einsatzkosten eintragen.'); break; }
        it.reserveOnUse=!it.reserveOnUse;
        save(); renderMain();
        toast(it.reserveOnUse?`🔒 „${nm}“ reserviert beim Einsetzen.`:'Reservieren beim Einsetzen aus.');
      }
      break;
    }
    case 'set-pw-hide-spend': {
      const it=findPwItem(el.dataset.kind,el.dataset.id);
      if(it){
        const next=el.dataset.val==='1';
        if(Boolean(it.hideSpendBtn)===next) break;
        it.hideSpendBtn=next;
        save(); renderMain();
        toast(it.hideSpendBtn?'🚫 Auf Passiv gestellt (Einsetzen-Button ausgeblendet).':'⚡ Einsetzen-Button aktiviert.');
      }
      break;
    }
    case 'rm-pw-ucost': {
      const it=findPwItem(el.dataset.kind,el.dataset.id), idx=toInt(el.dataset.cidx,-1);
      if(it){
        if(!Array.isArray(it.useCosts)) syncPwUseCostsLegacy(it);
        if(idx>=0&&idx<it.useCosts.length){
          it.useCosts.splice(idx,1);
          syncPwUseCostsLegacy(it);
          renderMain(); save();
        }
      }
      break;
    }
    case 'toggle-eqsec-collapse': {if(!S.equipSecMeta)S.equipSecMeta=makeEqSecMeta();const m=S.equipSecMeta[el.dataset.sec];if(m){m.collapsed=!m.collapsed;renderMain();save(false);}break;}
    case 'toggle-eqitem-collapse': {const it=findEqItem(el.dataset.kind,el.dataset.id);if(it){it.collapsed=!it.collapsed;renderMain();save(false);}break;}
    case 'collapse-all-eq': {
      const v=el.dataset.val==='1';
      if(!S.equipSecMeta) S.equipSecMeta=makeEqSecMeta();
      if(!v){DEF_EQ_SEC_ORDER.forEach(k=>{if(S.equipSecMeta[k])S.equipSecMeta[k].collapsed=false;});}
      [...S.weapons,...S.ammos,...S.armors,...(S.invSections||[]),...S.inventory].forEach(it=>{if(it)it.collapsed=v;});
      renderMain(); save(false); break;
    }
    case 'toggle-t5-sec': {
      const sec=String(el.dataset.sec||'');
      if(!UI.tab5) UI.tab5={equipNotes:null,bioSec:false,bioGallery:null,bioFields:{}};
      if(sec==='equipNotes') UI.tab5.equipNotes=!isTab5EquipNotesCollapsed();
      else if(sec==='bioSec') UI.tab5.bioSec=!UI.tab5.bioSec;
      else if(sec==='bioGallery') UI.tab5.bioGallery=!isTab5BioGalleryCollapsed();
      renderMain(); break;
    }
    case 'toggle-t5-bio': {
      const k=String(el.dataset.biok||'');
      if(!k) break;
      if(!UI.tab5) UI.tab5={equipNotes:null,bioSec:false,bioGallery:null,bioFields:{}};
      if(!UI.tab5.bioFields) UI.tab5.bioFields={};
      UI.tab5.bioFields[k]=!isTab5BioFieldCollapsed(k);
      renderMain(); break;
    }
    case 'collapse-all-bio': {
      const v=el.dataset.val==='1';
      if(!UI.tab5) UI.tab5={equipNotes:null,bioSec:false,bioGallery:null,bioFields:{}};
      UI.tab5.bioGallery=v;
      if(!UI.tab5.bioFields) UI.tab5.bioFields={};
      BIO_FIELDS.forEach(b=>{UI.tab5.bioFields[b.k]=v;});
      renderMain(); break;
    }
    case 'open-eq-item-menu': openEqItemMenu(el,el.dataset.kind,el.dataset.id); break;
    case 'open-eq-sec-menu': openEqSecMenu(el,el.dataset.sec); break;
    case 'open-invsec-menu': openInvSecMenu(el,el.dataset.id); break;
    case 'open-add-weapon-menu': openAddWeaponMenu(el,el.dataset.ddkey||'top',el.dataset.align==='right'); break;
    case 'open-add-armor-menu': openAddArmorMenu(el,el.dataset.ddkey||'top',el.dataset.align==='right'); break;
    case 'open-eq-tag-picker': openEqTagPicker(el,el.dataset.kind,el.dataset.id); break;
    case 'open-wp-type-picker': openWpTypePicker(el,el.dataset.id); break;
    case 'open-wp-attr-picker': openWpAttrPicker(el,el.dataset.id); break;
    case 'open-wp-skill-picker': openWpSkillPicker(el,el.dataset.id); break;
    case 'open-wp-ammo-picker': openWpAmmoPicker(el,el.dataset.id); break;
    case 'open-shield-attr-picker': openShieldAttrPicker(el,el.dataset.id); break;
    case 'open-shield-skill-picker': openShieldSkillPicker(el,el.dataset.id); break;
    case 'open-ar-zone-picker': openArZonePicker(el,el.dataset.id); break;
    case 'open-inv-sec-picker': openInvSecPicker(el,el.dataset.id); break;
    case 'jump-eq-item': {
      const k=el.dataset.kind, id=el.dataset.id;
      const secKey=k==='weapon'?'weapons':k==='armor'?'armors':k==='ammo'?'ammos':'';
      if(secKey&&S.equipSecMeta?.[secKey]) S.equipSecMeta[secKey].collapsed=false;
      const src=findEqItem(k,id);
      if(src&&src.collapsed){src.collapsed=false;renderMain();}
      else if(secKey){renderMain();}
      setTimeout(()=>{
        const card=document.querySelector(`[data-eqitem="${k}:${id}"]`);
        if(card){
          card.scrollIntoView({behavior:'smooth',block:'center'});
          card.classList.add('ring-2','ring-sky-400');
          setTimeout(()=>card.classList.remove('ring-2','ring-sky-400'),1400);
        }
      },40);
      break;
    }
    case 'add-weapon': {const nw=makeWeapon(el.dataset.wtype||WEAPON_SUBTYPES[0].key); S.weapons.push(nw); syncEquipmentToInventory(S,{forceKeys:[`weapon:${nw.id}`]}); if(S.equipSecMeta?.weapons)S.equipSecMeta.weapons.collapsed=false; UI.openPwMenu=''; hideTooltip(); renderMain(); save(); break;}
    case 'add-weapon-dmg': {
      const w=S.weapons.find(x=>x.id===el.dataset.id);
      if(w){if(!Array.isArray(w.customDmg))w.customDmg=[];const entry={id:uid(),label:'',val:'0'};w.customDmg.push(entry);renderMain();save();setTimeout(()=>{document.querySelector(`input[data-eqcv="weapon:${w.id}:${entry.id}:label"]`)?.focus();},0);}
      break;
    }
    case 'del-weapon-dmg': {
      const w=S.weapons.find(x=>x.id===el.dataset.id);
      if(w&&Array.isArray(w.customDmg)){w.customDmg=w.customDmg.filter(c=>c.id!==el.dataset.cvid);renderMain();save();}
      break;
    }
    case 'add-ammo-dmg': {
      const am=S.ammos.find(x=>x.id===el.dataset.id);
      if(am){if(!Array.isArray(am.customDmg))am.customDmg=[];const entry={id:uid(),label:'',val:'0'};am.customDmg.push(entry);renderMain();save();setTimeout(()=>{document.querySelector(`input[data-eqcv="ammo:${am.id}:${entry.id}:label"]`)?.focus();},0);}
      break;
    }
    case 'del-ammo-dmg': {
      const am=S.ammos.find(x=>x.id===el.dataset.id);
      if(am&&Array.isArray(am.customDmg)){am.customDmg=am.customDmg.filter(c=>c.id!==el.dataset.cvid);renderMain();save();}
      break;
    }
    case 'add-armor-prot': {
      const ar=S.armors.find(x=>x.id===el.dataset.id);
      if(ar){if(!Array.isArray(ar.customProt))ar.customProt=[];const entry={id:uid(),label:'',val:'0'};ar.customProt.push(entry);renderMain();save();setTimeout(()=>{document.querySelector(`input[data-eqcv="armor:${ar.id}:${entry.id}:label"]`)?.focus();},0);}
      break;
    }
    case 'del-armor-prot': {
      const ar=S.armors.find(x=>x.id===el.dataset.id);
      if(ar&&Array.isArray(ar.customProt)){ar.customProt=ar.customProt.filter(c=>c.id!==el.dataset.cvid);renderMain();if(D.open&&COMBAT.active)renderDice();save();}
      break;
    }
    case 'add-armor-dmg': {
      const ar=S.armors.find(x=>x.id===el.dataset.id);
      if(ar){if(!Array.isArray(ar.customDmg))ar.customDmg=[];const entry={id:uid(),label:'',val:'0'};ar.customDmg.push(entry);renderMain();save();setTimeout(()=>{document.querySelector(`input[data-eqcv="armorDmg:${ar.id}:${entry.id}:label"]`)?.focus();},0);}
      break;
    }
    case 'del-armor-dmg': {
      const ar=S.armors.find(x=>x.id===el.dataset.id);
      if(ar&&Array.isArray(ar.customDmg)){ar.customDmg=ar.customDmg.filter(c=>c.id!==el.dataset.cvid);renderMain();if(D.open&&COMBAT.active)renderDice();save();}
      break;
    }
    case 'add-ammo': {
      S.ammoPanel=true;
      const na=makeAmmo(`Munition #${S.ammos.length+1}`,20);
      S.ammos.push(na);
      syncEquipmentToInventory(S,{forceKeys:[`ammo:${na.id}`]});
      if(S.equipSecMeta?.ammos) S.equipSecMeta.ammos.collapsed=false;
      renderMain(); if(UI.modal==='ammoList') renderModal(); save(); break;
    }
    case 'show-ammo-panel': S.ammoPanel=true; if(S.equipSecMeta?.ammos) S.equipSecMeta.ammos.collapsed=false; setWidgetVisible('equipment','eq_ammos',true); break;
    case 'hide-ammo-panel': S.ammoPanel=false; setWidgetVisible('equipment','eq_ammos',false); break;
    case 'quick-new-ammo': {
      S.ammoPanel=true;
      const na=makeAmmo(`Munition #${S.ammos.length+1}`,20);
      S.ammos.push(na);
      syncEquipmentToInventory(S,{forceKeys:[`ammo:${na.id}`]});
      const w=S.weapons.find(x=>x.id===el.dataset.wid);
      if(w) w.ammoId=na.id;
      if(S.equipSecMeta?.ammos) S.equipSecMeta.ammos.collapsed=false;
      invalidateModsCache(); syncDiceFromSheet();
      renderMain(); if(D.open) renderDice(); save(); toast('Neue Munition erstellt & verknüpft'); break;
    }
    case 'open-ammo-modal': UI.ammoModalWeaponId=el.dataset.wid||''; UI.modal='ammoList'; renderModal(); break;
    case 'select-ammo-for-wp': {
      const w=S.weapons.find(x=>x.id===el.dataset.wid);
      if(w){w.ammoId=el.dataset.aid;invalidateModsCache();syncDiceFromSheet();renderMain();renderModal();if(D.open)renderDice();save();toast('Munition zugeordnet');}
      break;
    }
    case 'del-ammo': {const aid=el.dataset.id; S.ammos=S.ammos.filter(a=>a.id!==aid); S.weapons.forEach(w=>{if(w.ammoId===aid)w.ammoId='';}); purgeDeletedAmmoFromMagazines(aid,S); syncEquipmentToInventory(S); invalidateModsCache(); syncDiceFromSheet(); renderMain(); if(UI.modal==='ammoList') renderModal(); if(D.open) renderDice(); save(); break;}
    case 'ammo-step': {const am=S.ammos.find(a=>a.id===el.dataset.id);if(am){am.qty=Math.max(0,toInt(am.qty,0)+Number(el.dataset.delta));syncLinkedAmmoDOM(am.id);save();}break;}
    case 'wp-mag-toggle': toggleWeaponMagazines(el.dataset.wid); break;
    case 'wp-mag-toggle-exp': {const w=(S.weapons||[]).find(x=>x.id===el.dataset.wid);if(w){const cfg=ensureWeaponMagCfg(w);cfg.expanded=!cfg.expanded;renderMain();save(false);}break;}
    case 'wp-mag-toggle-autosync': toggleWeaponMagAutoSync(el.dataset.wid); break;
    case 'wp-mag-count-step': {const w=(S.weapons||[]).find(x=>x.id===el.dataset.wid);if(w){const cfg=ensureWeaponMagCfg(w);setWeaponMagCount(w.id,cfg.mags.length+toInt(el.dataset.delta,0));}break;}
    case 'wp-mag-apply-cap-all': {const w=(S.weapons||[]).find(x=>x.id===el.dataset.wid);if(w){const cfg=ensureWeaponMagCfg(w);setWeaponMagDefaultCap(w.id,cfg.cap,{applyToAll:true});toast(`📦 Alle Magazine auf Kapazität ${cfg.cap} gesetzt.`);}break;}
    case 'wp-mag-fill-all': fillAllWeaponMagazines(el.dataset.wid); break;
    case 'wp-mag-sync-exact': syncWeaponAmmoExactFromMags(el.dataset.wid); break;
    case 'wp-mag-select': selectWeaponActiveMag(el.dataset.wid,el.dataset.mid); break;
    case 'mag-fire':
    case 'wp-mag-shoot': fireWeaponMagazineShot(el.dataset.wid); break;
    case 'wp-mag-reload': reloadWeaponMagazine(el.dataset.wid); break;
    case 'wp-mag-step': stepMagazineCount(el.dataset.wid,el.dataset.mid,toInt(el.dataset.delta,0)); break;
    case 'wp-mag-fill': fillMagazine(el.dataset.wid,el.dataset.mid); break;
    case 'wp-mag-empty': emptyMagazine(el.dataset.wid,el.dataset.mid); break;
    case 'wp-mag-dup': addWeaponMagazine(el.dataset.wid,{duplicateFromId:el.dataset.mid}); break;
    case 'wp-mag-del': deleteWeaponMagazine(el.dataset.wid,el.dataset.mid); break;
    case 'wp-mag-defammo': openMagDefaultAmmoPicker(el,el.dataset.wid,el.dataset.mid); break;
    case 'wp-mag-toggle-slots': {const w=(S.weapons||[]).find(x=>x.id===el.dataset.wid);const m=w?.magCfg?.mags?.find(x=>x.id===el.dataset.mid);if(m){m.slotsOpen=!m.slotsOpen;renderMain();save(false);}break;}
    case 'wp-mag-slot-pick': openMagSlotAmmoPicker(el,el.dataset.wid,el.dataset.mid,toInt(el.dataset.slot,1)); break;
    case 'wp-mag-slot-pick-inp': {
      const inp=$(`inpMagSlot_${el.dataset.wid}_${el.dataset.mid}`);
      const slotNum=toInt(inp?.value,1);
      openMagSlotAmmoPicker(el,el.dataset.wid,el.dataset.mid,slotNum);
      break;
    }
    case 'wp-mag-slot-clear': clearMagSlotOverrides(el.dataset.wid,el.dataset.mid); break;
    case 'add-armor': {
      const arType=el.dataset.artype==='shield'?'shield':'armor';
      const na=makeArmor(arType);
      S.armors.push(na);
      syncEquipmentToInventory(S,{forceKeys:[`armor:${na.id}`]});
      if(S.equipSecMeta?.armors) S.equipSecMeta.armors.collapsed=false;
      UI.openPwMenu=''; hideTooltip();
      renderMain(); save();
      break;
    }
    case 'toggle-armor-type': {
      const ar=(S.armors||[]).find(a=>a.id===el.dataset.id);
      if(ar){
        const toShield=!isArmorShield(ar);
        ar.arType=toShield?'shield':'armor';
        if(!toShield&&D.shieldId===ar.id){D.shieldId=null;D.wpEditOpen=false;}
        syncEquipmentToInventory(S);
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
        toast(toShield?'🛡️ In Schild umgewandelt (Inventar aktualisiert)':'🛡️ In normale Rüstung umgewandelt (Inventar aktualisiert)');
      }
      break;
    }
    case 'shield-blockmod-step': {
      const ar=(S.armors||[]).find(a=>a.id===el.dataset.id);
      if(ar){
        const curBm=evalEqStatVal(ar.blockMod,null,S,{clampMin:-10,clampMax:10}).val;
        const next=Math.max(-10,Math.min(10,curBm+Number(el.dataset.d||0)));
        ar.blockMod=String(next);
        invalidateModsCache(); syncDiceFromSheet();
        if(S.activeTab==='equipment') renderMain();
        if(D.open) renderDice();
        save();
      }
      break;
    }
    case 'open-eq-dyn': {
      const ar=(S.armors||[]).find(a=>a.id===el.dataset.id);
      if(ar){
        if(!UI.eqDynOpen) UI.eqDynOpen={};
        const field=String(el.dataset.field||'grp');
        const prev=UI.eqDynOpen[ar.id];
        if(prev&&prev.target===field&&el.textContent?.includes('Dyn. Skalierung')){
          delete UI.eqDynOpen[ar.id];
        }else{
          const raw=getArmorDynTargetRawVal(ar,field);
          const parsed=parseEqDynPresetFromVal(raw,'WK');
          UI.eqDynOpen[ar.id]={target:field,varName:parsed.varName,factor:parsed.factor,round:parsed.round};
        }
        renderMain();
      }
      break;
    }
    case 'close-eq-dyn': {
      if(UI.eqDynOpen&&el.dataset.id) delete UI.eqDynOpen[el.dataset.id];
      renderMain();
      break;
    }
    case 'apply-eq-dyn': {
      const ar=(S.armors||[]).find(a=>a.id===el.dataset.id);
      const st=ar&&UI.eqDynOpen?.[ar.id];
      if(ar&&st){
        const M=calcActiveMods();
        const spec=buildEqDynFormulaSpec(st.varName,st.factor,st.round,M,S);
        const isBm=st.target==='blockMod';
        const ev=isBm?evalEqStatVal(spec.expr,M,S,{clampMin:-10,clampMax:10}):spec.evalRes;
        if(!ev.ok){toast(`⚠️ Ungültige Formel: ${ev.error||'Syntaxfehler'}`);break;}
        if(st.target.startsWith('customProt:')){
          const cid=st.target.slice('customProt:'.length);
          const cv=(ar.customProt||[]).find(c=>c.id===cid);
          if(cv) cv.val=spec.expr;
        }else if(st.target.startsWith('customDmg:')){
          const cid=st.target.slice('customDmg:'.length);
          const cv=(ar.customDmg||[]).find(c=>c.id===cid);
          if(cv) cv.val=spec.expr;
        }else{
          ar[st.target]=spec.expr;
        }
        invalidateModsCache();
        syncDiceFromSheet();
        renderHeader();
        renderMain();
        if(D.open) renderDice();
        save();
        toast(`🧮 Dynamische Skalierung gesetzt: ${spec.expr} (= ${ev.formatted})`);
      }
      break;
    }
    case 'clear-eq-dyn': {
      const ar=(S.armors||[]).find(a=>a.id===el.dataset.id);
      const st=ar&&UI.eqDynOpen?.[ar.id];
      if(ar&&st){
        const M=calcActiveMods();
        const isBm=st.target==='blockMod';
        const curRaw=getArmorDynTargetRawVal(ar,st.target);
        const ev=evalEqStatVal(curRaw,M,S,isBm?{clampMin:-10,clampMax:10}:{});
        const fixedVal=String(ev.ok?ev.val:0);
        if(st.target.startsWith('customProt:')){
          const cid=st.target.slice('customProt:'.length);
          const cv=(ar.customProt||[]).find(c=>c.id===cid);
          if(cv) cv.val=fixedVal;
        }else if(st.target.startsWith('customDmg:')){
          const cid=st.target.slice('customDmg:'.length);
          const cv=(ar.customDmg||[]).find(c=>c.id===cid);
          if(cv) cv.val=fixedVal;
        }else{
          ar[st.target]=fixedVal;
        }
        invalidateModsCache();
        syncDiceFromSheet();
        renderHeader();
        renderMain();
        if(D.open) renderDice();
        save();
        toast(`↺ Auf festen Wert gesetzt (${fixedVal})`);
      }
      break;
    }
    case 'set-ar-dmgpool': {
      const ar=(S.armors||[]).find(a=>a.id===el.dataset.id);
      const pl=normDmgPool(el.dataset.pool);
      if(ar){
        ar.dmgPool=pl;
        invalidateModsCache(); syncDiceFromSheet();
        if(S.activeTab==='equipment') renderMain();
        if(D.open) renderDice();
        save();
      }
      break;
    }
    case 'toggle-wp-eq': {
      const w=(S.weapons||[]).find(x=>x.id===el.dataset.id);
      if(w){
        w.equipped=w.equipped===false?true:false;
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
        if(w.equipped!==false){
          const hi=getHandAllocationInfo(S);
          if(hi.hasConflict) toast(`✋ Hinweis: ${hi.totalHands} Hände belegt (${hi.itemsSummary}) – erlaubt, aber ungewöhnlich für 2 Arme.`,5200);
        }
      }
      break;
    }
    case 'set-wp-hand': {
      const w=(S.weapons||[]).find(x=>x.id===el.dataset.id), h=el.dataset.hand;
      if(w&&(h==='main'||h==='off'||h==='both'||h==='none')){
        if(w.hand===h){
          w.hand='';
          if(h==='both'||h==='none') w.grip='';
        }else{
          w.hand=h;
          w.grip=h==='both'?'2h':(h==='none'?'':'1h');
        }
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
        if(w.equipped!==false&&w.hand==='both'){
          const hi=getHandAllocationInfo(S);
          if(hi.hasConflict) toast(`✋ Hinweis: ${hi.totalHands} Hände belegt (${hi.itemsSummary}) – erlaubt, aber ungewöhnlich für 2 Arme.`,5200);
        }
      }
      break;
    }
    case 'set-sh-hand': {
      const ar=(S.armors||[]).find(x=>x.id===el.dataset.id&&isArmorShield(x)), h=el.dataset.hand;
      if(ar&&(h==='main'||h==='off'||h==='both'||h==='none')){
        ar.hand=ar.hand===h?'':h;
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
        if(ar.equipped!==false&&ar.hand!=='none'){
          const hi=getHandAllocationInfo(S);
          if(hi.hasConflict) toast(`✋ Hinweis: ${hi.totalHands} Hände belegt (${hi.itemsSummary}) – erlaubt, aber ungewöhnlich für 2 Arme.`,5200);
        }
      }
      break;
    }
    case 'set-wp-dmgpool': {
      const w=S.weapons.find(x=>x.id===el.dataset.id);
      const pl=normDmgPool(el.dataset.pool);
      if(w){
        w.dmgPool=pl;
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'set-wp-dmgtype': {
      const w=(S.weapons||[]).find(x=>x.id===el.dataset.id);
      if(w){
        w.dmgType=normDmgType(el.dataset.dmgtype);
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'set-am-dmgtype': {
      const am=(S.ammos||[]).find(x=>x.id===el.dataset.id);
      if(am){
        am.dmgType=normDmgType(el.dataset.dmgtype);
        syncLinkedAmmoDOM(am.id);
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'toggle-shield-no-blockzone': {
      const ar=(S.armors||[]).find(x=>x.id===el.dataset.id&&isArmorShield(x));
      if(ar){
        ar.noPrimaryBlockZone=!ar.noPrimaryBlockZone;
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'toggle-block-zone': {
      const kind=el.dataset.kind, id=el.dataset.id, z=String(el.dataset.zone||'').trim();
      const item=kind==='weapon'
        ?(S.weapons||[]).find(x=>x.id===id)
        :(S.armors||[]).find(x=>x.id===id);
      if(item&&z){
        if(kind==='armor') item.noPrimaryBlockZone=false;
        const cur=getShieldBlockZones(item);
        const idx=cur.findIndex(x=>x.toLowerCase()===z.toLowerCase());
        if(idx>=0) cur.splice(idx,1);
        else cur.push(z);
        syncItemBlockZones(item,cur);
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'set-block-zone': {
      const kind=el.dataset.kind, id=el.dataset.id, z=String(el.dataset.zone||'').trim();
      const item=kind==='weapon'
        ?(S.weapons||[]).find(x=>x.id===id)
        :(S.armors||[]).find(x=>x.id===id);
      if(item){
        if(kind==='armor'){
          item.noPrimaryBlockZone=false;
          syncItemBlockZones(item,z?[z]:[]);
        }else item.blockZone=z;
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'reroll-block-zone': {
      const activeSh=(!isLobbyNeutralDice()&&D.shieldId)?(S.armors||[]).find(a=>a&&a.id===D.shieldId&&isArmorShield(a)):null;
      if(activeSh){
        const r=rollShieldBlockZone(activeSh);
        if(r){
          UI.lastBlockZoneRoll=r;
          if(UI.lastBlockBaseHtml) UI.lastRollHtml=UI.lastBlockBaseHtml+renderBlockFollowUpBox();
          renderDice();
          toast(`🎲 Blockzone ausgewürfelt: ${r.picked} (${r.roll}/${r.total})`);
        }
      }
      break;
    }
    case 'toggle-ar-subzones': {
      const aid=el.dataset.id;
      if(aid){if(!UI.arSubZonesOpen)UI.arSubZonesOpen={};UI.arSubZonesOpen[aid]=!UI.arSubZonesOpen[aid];renderMain();}
      break;
    }
    case 'toggle-ar-zone': {
      const ar=S.armors.find(a=>a.id===el.dataset.id), zn=String(el.dataset.zone||'').trim();
      if(ar&&zn){
        if(!Array.isArray(ar.zones)) ar.zones=[];
        const idx=ar.zones.findIndex(z=>z.toLowerCase()===zn.toLowerCase());
        if(idx>-1) ar.zones.splice(idx,1);
        else ar.zones.push(zn);
        renderMain(); save();
      }
      break;
    }
    case 'add-ar-zone': {
      const ar=S.armors.find(a=>a.id===el.dataset.id);
      if(ar){
        const raw=String($(`inpArCz_${ar.id}`)?.value??UI.arZoneDrafts?.[ar.id]??'').trim();
        const parts=raw.split(/[,;]+/).map(s=>s.trim()).filter(Boolean);
        if(!parts.length){toast('Bitte zuerst eine Trefferzone unter „Weitere Zonen...“ eintragen.');break;}
        if(!Array.isArray(ar.extraZones)) ar.extraZones=[];
        if(!Array.isArray(ar.zones)) ar.zones=[];
        const hzNames=S.hitZones.map(z=>String(z.zone||'').trim()).filter(Boolean);
        parts.forEach(p=>{
          const hzMatch=hzNames.find(h=>h.toLowerCase()===p.toLowerCase());
          const canon=hzMatch||ar.extraZones.find(e=>e.toLowerCase()===p.toLowerCase())||p;
          if(!hzMatch&&!ar.extraZones.some(e=>e.toLowerCase()===canon.toLowerCase())) ar.extraZones.push(canon);
          if(!ar.zones.some(z=>z.toLowerCase()===canon.toLowerCase())) ar.zones.push(canon);
        });
        if(!UI.arZoneDrafts) UI.arZoneDrafts={};
        UI.arZoneDrafts[ar.id]='';
        delete ar.customZones;
        renderMain(); save();
      }
      break;
    }
    case 'del-ar-zone': {
      const ar=S.armors.find(a=>a.id===el.dataset.id), zn=String(el.dataset.zone||'').trim();
      if(ar&&zn){
        const low=zn.toLowerCase();
        if(Array.isArray(ar.extraZones)) ar.extraZones=ar.extraZones.filter(z=>z.toLowerCase()!==low);
        if(Array.isArray(ar.zones)) ar.zones=ar.zones.filter(z=>z.toLowerCase()!==low);
        renderMain(); save();
      }
      break;
    }
    case 'toggle-ar-eq': {
      const ar=S.armors.find(a=>a.id===el.dataset.id);
      if(ar){
        ar.equipped=ar.equipped===false?true:false;
        invalidateModsCache();syncDiceFromSheet();renderMain();if(D.open)renderDice();save();
        if(ar.equipped!==false&&isArmorShield(ar)){
          const hi=getHandAllocationInfo(S);
          if(hi.hasConflict) toast(`✋ Hinweis: ${hi.totalHands} Hände belegt (${hi.itemsSummary}) – erlaubt, aber ungewöhnlich für 2 Arme.`,5200);
        }
      }
      break;
    }
    case 'toggle-inv-eq': {
      const it=(S.inventory||[]).find(x=>x.id===el.dataset.id);
      if(it&&!it.linkedEq){
        it.equipped=!it.equipped;
        invalidateModsCache(); syncDiceFromSheet();
        renderHeader(); renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'toggle-inv-consumable': {
      const it=(S.inventory||[]).find(x=>x.id===el.dataset.id);
      if(it&&!it.linkedEq){
        it.consumable=!it.consumable;
        if(it.consumable){
          if(!Array.isArray(it.consumeEffects)||!it.consumeEffects.length) it.consumeEffects=[{res:'lp',amt:5}];
          if(!it.maxCharges||toInt(it.maxCharges,0)<=0){
            const q=Math.max(1,toInt(it.qty,1));
            it.maxCharges=q;
            it.charges=q;
          }
        }
        renderMain(); save();
      }
      break;
    }
    case 'toggle-inv-unlimited': {
      const it=(S.inventory||[]).find(x=>x.id===el.dataset.id);
      if(it&&!it.linkedEq){ it.unlimitedCharges=!it.unlimitedCharges; renderMain(); save(); }
      break;
    }
    case 'toggle-inv-overmax': {
      const it=(S.inventory||[]).find(x=>x.id===el.dataset.id);
      if(it&&!it.linkedEq){ it.consumeOverMax=!it.consumeOverMax; renderMain(); save(); }
      break;
    }
    case 'step-inv-charges': {
      const it=(S.inventory||[]).find(x=>x.id===el.dataset.id), d=toInt(el.dataset.d,0);
      if(it&&!it.linkedEq&&d!==0){
        const next=Math.max(0,toInt(it.charges,1)+d);
        it.charges=next;
        if(next>Math.max(1,toInt(it.maxCharges,1))) it.maxCharges=next;
        renderMain(); save();
      }
      break;
    }
    case 'rm-inv-eff': {
      const it=(S.inventory||[]).find(x=>x.id===el.dataset.id), idx=toInt(el.dataset.eidx,-1);
      if(it&&Array.isArray(it.consumeEffects)&&idx>=0&&idx<it.consumeEffects.length){
        it.consumeEffects.splice(idx,1);
        renderMain(); save();
      }
      break;
    }
    case 'rm-inv-status': {
      const it=(S.inventory||[]).find(x=>x.id===el.dataset.id), idx=toInt(el.dataset.sidx,-1);
      if(it&&Array.isArray(it.consumeStatuses)&&idx>=0&&idx<it.consumeStatuses.length){
        it.consumeStatuses.splice(idx,1);
        renderMain(); save();
      }
      break;
    }
    case 'inv-st-inidir': {
      const it=(S.inventory||[]).find(x=>x.id===el.dataset.id), idx=toInt(el.dataset.sidx,-1);
      if(it&&Array.isArray(it.consumeStatuses)&&it.consumeStatuses[idx]){
        it.consumeStatuses[idx].iniDir=cycleIniDir(it.consumeStatuses[idx].iniDir);
        renderMain(); save();
      }
      break;
    }
    case 'use-inv-item': {
      const it=(S.inventory||[]).find(x=>x.id===el.dataset.id);
      if(!it||it.linkedEq||!it.consumable) break;
      const effs=(Array.isArray(it.consumeEffects)?it.consumeEffects:[]).filter(e=>e&&String(e.res||'').trim()&&toInt(e.amt,0)>0);
      const sts=(Array.isArray(it.consumeStatuses)?it.consumeStatuses:[]).filter(s=>s&&STATUS_DEFS.some(d=>d.k===s.k));
      if(!effs.length&&!sts.length){ toast('⚠️ Bitte zuerst mindestens einen Sekundärattribut-Effekt oder Statuseffekt konfigurieren.'); break; }
      const unlimited=Boolean(it.unlimitedCharges);
      const curCh=Math.max(0,toInt(it.charges,0));
      if(!unlimited&&curCh<=0){ toast('⚠️ Keine Aufladungen mehr übrig!'); break; }
      const nm=String(it.name||'').trim()||'Gegenstand';
      const summaryParts=[];
      if(effs.length){
        const res=applyResourceRestoreLocal(effs,{overMax:Boolean(it.consumeOverMax)},S);
        summaryParts.push(res.parts.length?res.parts.join(', '):'Werte bereits voll');
      }
      if(sts.length){
        const stRes=applyTimedSelfStatuses(sts,{srcKind:'consumable',srcId:it.id,srcName:nm,defaultMode:'phases',defaultPhases:1},S);
        if(stRes.appliedParts.length) summaryParts.push(`✨ ${stRes.appliedParts.join(', ')}`);
      }
      if(!unlimited) it.charges=Math.max(0,curCh-1);
      const maxCh=Math.max(1,toInt(it.maxCharges,1));
      const chTxt=unlimited?'∞':`${it.charges}/${maxCh}`;
      const gainTxt=summaryParts.length?summaryParts.join(' • '):'angewendet';
      logChron(`🧪 „${nm}“ verwendet: ${gainTxt} (Aufladungen: ${chTxt}).`);
      syncLiveCalculations(); renderHeader(); renderMain(); if(D.open) renderDice(); save();
      toast(`🧪 „${nm}“ verwendet: ${gainTxt} (${chTxt})`);
      break;
    }
    case 'open-eq-mod-picker': openEqModPicker(el,el.dataset.kind,el.dataset.id); break;
    case 'rm-eq-mod': {
      const it=findEqItem(el.dataset.kind,el.dataset.id);
      const mid=el.dataset.mid;
      if(it&&Array.isArray(it.eqMods)&&mid){
        it.eqMods=it.eqMods.filter(m=>m.id!==mid);
        invalidateModsCache(); syncDiceFromSheet();
        renderHeader(); renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'toggle-eq-mod-kind': {
      const it=findEqItem(el.dataset.kind,el.dataset.id);
      const mid=el.dataset.mid;
      const m=(it&&Array.isArray(it.eqMods))?it.eqMods.find(x=>x.id===mid):null;
      if(m&&(m.kind==='adv'||m.kind==='dis')){
        m.kind=m.kind==='dis'?'adv':'dis';
        invalidateModsCache(); syncDiceFromSheet();
        renderHeader(); renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'toggle-eq-mod-sit': {
      const it=findEqItem(el.dataset.kind,el.dataset.id);
      const mid=el.dataset.mid;
      const m=(it&&Array.isArray(it.eqMods))?it.eqMods.find(x=>x.id===mid):null;
      if(m&&(m.kind==='adv'||m.kind==='dis')){
        m.situational=!m.situational;
        if(m.situational&&!String(m.sitLabel||'').trim()) m.sitLabel='Situativ';
        invalidateModsCache(); syncDiceFromSheet();
        renderHeader(); renderMain(); if(D.open) renderDice(); save();
      }
      break;
    }
    case 'rm-eq-tag': {
      const k={weapon:'weapons',armor:'armors',ammo:'ammos'}[el.dataset.kind], it=(S[k]||[]).find(x=>x.id===el.dataset.id);
      if(it&&Array.isArray(it.tags)){it.tags.splice(+el.dataset.tidx,1);invalidateModsCache();syncDiceFromSheet();renderMain();if(D.open)renderDice();save();}
      break;
    }
    case 'pick-item-img': openImgMenu(el.dataset.kind,el.dataset.id); break;
    case 'pick-bio-img': openImgMenu('bio',el.dataset.id||''); break;
    case 'rtf-cmd': if(Date.now()-RTF_STATE.lastRtfTouchCmdAt<450) break; applyRtfCommand(el.dataset.cmd,'',el); break;
    case 'add-inv': {
      const invSecs=Array.isArray(S.invSections)?S.invSections:[];
      const fallbackBag=(UI.invBagFilter&&UI.invBagFilter!=='all'&&UI.invBagFilter!=='__none__'&&invSecs.some(s=>s.id===UI.invBagFilter))?UI.invBagFilter:'';
      const secId=el.dataset.sec||fallbackBag;
      const newIt=makeInvItem(secId);
      S.inventory.push(newIt);
      if(S.equipSecMeta?.inventory) S.equipSecMeta.inventory.collapsed=false;
      if(secId){const sec=invSecs.find(s=>s.id===secId);if(sec)sec.collapsed=false;}
      UI.invInspectId=newIt.id;
      renderMain(); save(); break;
    }
    case 'inv-set-bag': {
      UI.invBagFilter=el.dataset.bag||'all';
      renderMain(); break;
    }
    case 'inv-set-filter': {
      UI.invTypeFilter=el.dataset.filter||'all';
      renderMain(); break;
    }
    case 'inv-search-clear': {
      UI.invSearch='';
      const inp=document.querySelector('[data-inv-search="1"]');
      if(inp){inp.value='';inp.focus();}
      refreshInventoryExplorerDOM();
      break;
    }
    case 'inv-reset-filters': {
      UI.invBagFilter='all';
      UI.invTypeFilter='all';
      UI.invSearch='';
      renderMain(); break;
    }
    case 'inv-inspect': {
      const id=el.dataset.id||'';
      UI.invInspectId=UI.invInspectId===id?'':id;
      renderMain(); break;
    }
    case 'inv-inspect-close': {
      UI.invInspectId='';
      renderMain(); break;
    }
    case 'toggle-inv-bag-mgr': {
      UI.invBagMgrOpen=!UI.invBagMgrOpen;
      renderMain(); break;
    }
    case 'inv-qty-step': {
      const it=(S.inventory||[]).find(x=>x.id===el.dataset.id);
      if(it){
        const d=toInt(el.dataset.d,0);
        const nextVal=stepInvQtyValue(it.qty,d);
        it.qty=nextVal;
        if(it.linkedEq?.kind==='ammo'&&it.linkedEq.id){
          const src=(S.ammos||[]).find(a=>a.id===it.linkedEq.id);
          if(src){
            src.qty=Math.max(0,toInt(nextVal,0));
            syncLinkedAmmoDOM(src.id);
          }
        }else{
          document.querySelectorAll(`input[data-inv="${it.id}:qty"]`).forEach(inp=>{inp.value=nextVal;});
          document.querySelectorAll(`[data-inv-qty-val="${it.id}"]`).forEach(sp=>{sp.textContent=nextVal;});
          document.querySelectorAll(`[data-inv-collapsed-qty="${it.id}"]`).forEach(sp=>{sp.textContent=`× ${nextVal}`;});
        }
        save();
      }
      break;
    }
    case 'toggle-eq-card-edit': {
      const k=el.dataset.kind||'', id=el.dataset.id||'';
      if(k&&id){
        if(!(UI.eqCardEdit instanceof Set)) UI.eqCardEdit=new Set();
        const key=`${k}:${id}`;
        if(UI.eqCardEdit.has(key)) UI.eqCardEdit.delete(key);
        else UI.eqCardEdit.add(key);
        renderMain();
      }
      break;
    }
    case 'add-inv-section': {
      if(!Array.isArray(S.invSections)) S.invSections=[];
      const pId=el.dataset.parent||'';
      S.invSections.push(makeInvSection(pId));
      if(S.equipSecMeta?.inventory) S.equipSecMeta.inventory.collapsed=false;
      if(pId){const par=S.invSections.find(s=>s.id===pId);if(par)par.collapsed=false;}
      renderMain(); save(); toast(pId?'Neuer Unterordner erstellt':'Neuer Beutel / Sektion erstellt'); break;
    }
    case 'toggle-invsec-collapse': {
      const sec=(S.invSections||[]).find(s=>s.id===el.dataset.id);
      if(sec){sec.collapsed=!sec.collapsed;renderMain();save(false);}
      break;
    }
    case 'collapse-all-inv': {
      const v=el.dataset.val==='1';
      (S.invSections||[]).forEach(s=>{s.collapsed=v;});
      renderMain(); save(false); break;
    }
    case 'sort-invsec-az': {
      const sec=(S.invSections||[]).find(s=>s.id===el.dataset.id);
      if(sec){
        const indices=[], inSec=[];
        S.inventory.forEach((it,idx)=>{if(it.sectionId===sec.id){indices.push(idx);inSec.push(it);}});
        inSec.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'de'));
        indices.forEach((pos,k)=>{S.inventory[pos]=inSec[k];});
        renderMain(); save(); toast(`Beutel „${sec.name||'Beutel'}“ A–Z sortiert`);
      }
      break;
    }
    case 'confirm-del-invsec': {
      const sid=el.dataset.id, delSec=(S.invSections||[]).find(s=>s.id===sid), upPar=delSec?.parentSectionId||''; UI.confirmDelInvSecId=null;
      S.inventory.forEach(it=>{if(it.sectionId===sid)it.sectionId=upPar;});
      (S.invSections||[]).forEach(s=>{if(s.parentSectionId===sid)s.parentSectionId=upPar;});
      S.invSections=(S.invSections||[]).filter(s=>s.id!==sid);
      sanitizeSecHierarchy(S.invSections);
      renderMain(); save(); toast('Beutel entfernt (Gegenstände & Unterordner wurden behalten)'); break;
    }
    case 'lvl-step': S.progression.level=Math.max(1,toInt(S.progression.level,1)+Number(el.dataset.delta)); logChron(`Stufe → ${S.progression.level}.`); renderAll(); break;
    case 'clear-log-ask': UI.confirmLog=true; renderMain(); break;
    case 'clear-log-no': UI.confirmLog=false; renderMain(); break;
    case 'clear-log-yes': S.chronicleLog=[]; UI.confirmLog=false; renderAll(); break;
    case 'toggle-mobile-hdr': UI.mobileHdrOpen=!UI.mobileHdrOpen; renderHeader(); break;
    case 'toggle-sheet-presence': toggleSheetPresenceDetails(); break;
    case 'toggle-mobile-lobby-menu':
    case 'open-lobby-ctx-menu': openLobbyCtxMenu(el); break;
    case 'open-sheet-ctx-menu': openSheetCtxMenu(el); break;
    case 'open-enemy-banner-menu': openEnemyBannerMenu(el); break;
    case 'toggle-dice': if(!CLOUD.currentUser) break; toggleDockTool('dice'); break;
    case 'close-dice': D.open=false; renderHeader(); renderDice(); renderLiveDice(); renderStudioDock(); break;
    case 'toggle-dock': if(D.floating) redockTool('dice'); else undockTool('dice'); break;
    case 'toggle-livedice': if(!CLOUD.currentUser) break; toggleDockTool('livedice'); break;
    case 'close-livedice': LD.open=false; renderHeader(); renderDice(); renderLiveDice(); renderStudioDock(); break;
    case 'toggle-dock-livedice': if(LD.floating) redockTool('livedice'); else undockTool('livedice'); break;
    case 'toggle-ini': if(!CLOUD.currentUser) break; toggleDockTool('ini'); break;
    case 'close-ini': INI.open=false; renderHeader(); renderInitiativeWindow(); renderStudioDock(); break;
    case 'ini-popout': {
      const fromWin=Boolean(el.closest&&el.closest('#iniMount'));
      if(!fromWin&&INI.open&&INI.floating){
        INI.open=false;
        renderHeader(); renderInitiativeWindow(); renderStudioDock();
        if(UI.inLobby) updateInitiativeUI();
      }else{
        openInitiativePopout();
      }
      break;
    }
    case 'ini-toggle-compact': INI.maximized=false; INI.compact=!INI.compact; INI.collapsed=false; if(INI.compact){INI.w=0;INI.h=0;} saveWinPref('ini'); renderInitiativeWindow(); break;
    case 'ini-toggle-collapsed': INI.maximized=false; INI.collapsed=!INI.collapsed; renderInitiativeWindow(); break;
    case 'toggle-ini-dock': if(INI.floating) redockTool('ini'); else undockTool('ini'); break;
    case 'ini-toggle-active': await toggleCampaignInitiativeActive(el.dataset.camp||getActiveInitiativeCampaignId()); break;
    case 'ini-load-heroes': await loadCampaignHeroesIntoInitiative(el.dataset.camp||getActiveInitiativeCampaignId()); break;
    case 'ini-add-enemy': await addCharacterOrEnemyToInitiative(el.dataset.camp||getActiveInitiativeCampaignId(),el.dataset.id||'',{isEnemy:true,allowDuplicate:true,hidden:false}); break;
    case 'ini-add-enemy-hidden': await addCharacterOrEnemyToInitiative(el.dataset.camp||getActiveInitiativeCampaignId(),el.dataset.id||'',{isEnemy:true,allowDuplicate:true,hidden:true}); break;
    case 'ini-add-visible-enemies': await addAllCampaignEnemiesToInitiative(el.dataset.camp||getActiveInitiativeCampaignId(),{onlyDiceVisible:true,hidden:false}); break;
    case 'ini-open-add-picker': openInitiativeAddEnemyPicker(el,el.dataset.camp||getActiveInitiativeCampaignId()); break;
    case 'ini-toggle-custom': INI.addCustomOpen=!INI.addCustomOpen; updateInitiativeUI(); break;
    case 'ini-add-custom': addCustomInitiativeEntry(el.dataset.camp||getActiveInitiativeCampaignId()); break;
    case 'ini-custom-toggle-enemy': INI.customIsEnemy=!INI.customIsEnemy; updateInitiativeUI(); break;
    case 'ini-custom-toggle-hidden': INI.customHidden=!INI.customHidden; updateInitiativeUI(); break;
    case 'ini-refresh-all': await refreshAllInitiativeEntries(el.dataset.camp||getActiveInitiativeCampaignId()); break;
    case 'ini-clear': clearInitiativeEntries(el.dataset.camp||getActiveInitiativeCampaignId()); break;
    case 'ini-step': stepInitiativeTurn(el.dataset.camp||getActiveInitiativeCampaignId(),Number(el.dataset.delta||1)); break;
    case 'ini-expand': toggleIniExpand(el.dataset.id); break;
    case 'ini-set-phase-end': focusPhaseEnd(el.dataset.camp||getActiveInitiativeCampaignId()); break;
    case 'ini-action-slot': toggleInitiativeEntryActionSlot(el.dataset.camp||getActiveInitiativeCampaignId(), el.dataset.id||'', el.dataset.slot||'main'); break;
    case 'ini-action-reset': toggleInitiativeEntryActionSlot(el.dataset.camp||getActiveInitiativeCampaignId(), el.dataset.id||'', 'reset'); break;
    case 'ini-set-active': setInitiativeActiveEntry(el.dataset.camp||getActiveInitiativeCampaignId(),el.dataset.id||''); break;
    case 'ini-reset-round': resetInitiativeRound(el.dataset.camp||getActiveInitiativeCampaignId()); break;
    case 'ini-toggle-hidden': toggleInitiativeEntryHidden(el.dataset.camp||getActiveInitiativeCampaignId(),el.dataset.id||''); break;
    case 'ini-remove': removeInitiativeEntry(el.dataset.camp||getActiveInitiativeCampaignId(),el.dataset.id||''); break;
    case 'ini-target-dice': {
      const tid=String(el.dataset.id||'').trim();
      if(!tid) break;
      openDockTool('dice');
      D.dMode='character';
      selectDiceOpponent(tid,{force:false,silent:true});
      renderHeader(); renderStudioDock();
      break;
    }
    case 'spend-leidenschaft-roll': spendLeidenschaftOnRoll(toInt(el.dataset.idx, 0)); break;
    case 'reset-dice': resetCombatState(); setD({...DICE_DEF,sitActive:{},oppSitActive:{},oppCharIds:[],oppMultiConfigs:{},oppMultiExpanded:{},open:true,docked:D.docked,floating:D.floating,maximized:D.maximized,x:D.x,y:D.y,w:D.w,h:D.h,z:D.z}); if(isLobbyNeutralDice()) resetDiceToLobbyNeutral(); UI.lastRollHtml=''; UI.lastRollPassion=null; UI.lastBlockBaseHtml=''; UI.lastBlockFollowRes=null; UI.lastSecretRollId=''; renderDice(); updateLobbyLiveDiceDOM(); break;
    case 'toggle-cnotes': if(!CLOUD.currentUser) break; toggleDockTool('cnotes'); break;
    case 'close-cnotes': CN.open=false; CN.confirmDelId=null; renderHeader(); renderCampNotes(); renderStudioDock(); break;
    case 'dock-cnotes':
    case 'toggle-cn-toc':
    case 'toggle-cn-newfolder':
    case 'toggle-cn-newfolder-pub':
    case 'create-cn-folder':
    case 'toggle-cnfolder-collapse':
    case 'toggle-cnfolder-pub':
    case 'move-cnfolder':
    case 'ask-del-cnfolder':
    case 'cancel-del-cnfolder':
    case 'confirm-del-cnfolder':
    case 'add-cn-page':
    case 'sel-cn-page':
    case 'prev-cn-page':
    case 'next-cn-page':
    case 'toggle-cn-public':
    case 'move-cnpage':
    case 'ask-del-cnpage':
    case 'cancel-del-cnpage':
    case 'confirm-del-cnpage':
  if(act==='dock-cnotes'){if(CN.floating) redockTool('cnotes'); else undockTool('cnotes'); return;}
  if(act==='toggle-cn-toc'){CN.tocOpen=!CN.tocOpen;renderCampNotes();return;}
  if(act==='toggle-cn-newfolder'){CN.newFolderOpen=!CN.newFolderOpen;if(CN.newFolderOpen)CN.tocOpen=true;CN.newFolderName='';renderCampNotes();setTimeout(()=>{const el=$('inpNewCnFolderName');if(el){try{el.focus({preventScroll:true});}catch(_){el.focus();}}},20);return;}
  if(act==='toggle-cn-newfolder-pub'){CN.newFolderPublic=!CN.newFolderPublic;renderCampNotes();return;}
  if(act==='create-cn-folder'){
    ensureCampNotesStructure();
    const rawName=String($('inpNewCnFolderName')?.value||CN.newFolderName||'').trim()||'Neues Kapitel';
    const isPub=Boolean(CN.newFolderPublic);
    const fid='cf_'+uid();
    S.campNoteFolders.push({id:fid,name:rawName,isPublic:isPub,collapsed:false,isSystem:false});
    CN.newFolderOpen=false; CN.newFolderName=''; CN.tocOpen=true;
    save(); renderCampNotes(); toast(`📁 Ordner „${rawName}“ angelegt!`);
    return;
  }
  if(act==='toggle-cnfolder-collapse'){
    ensureCampNotesStructure();
    const f=S.campNoteFolders.find(x=>x.id===btn.dataset.fid);
    if(f){f.collapsed=!f.collapsed;save(false);renderCampNotes();}
    return;
  }
  if(act==='toggle-cnfolder-pub'){
    ensureCampNotesStructure();
    const f=S.campNoteFolders.find(x=>x.id===btn.dataset.fid);
    if(f&&!f.isSystem){
      f.isPublic=!f.isPublic;
      S.campaignNotes.filter(n=>n.folderId===f.id).forEach(n=>{n.isPublic=f.isPublic;n.updatedAt=stamp();});
      syncPublicNotesAfterChange();
      save(); renderCampNotes();
      toast(f.isPublic?`🌐 Ordner „${f.name}“ ist jetzt öffentlich!`:`🔒 Ordner „${f.name}“ ist jetzt privat.`);
    }
    return;
  }
  if(act==='move-cnfolder'){
    ensureCampNotesStructure();
    const curF=S.campNoteFolders.find(x=>x.id===btn.dataset.fid), dir=toInt(btn.dataset.dir,0);
    if(curF&&dir){
      const sameGroup=S.campNoteFolders.filter(x=>Boolean(x.isPublic)===Boolean(curF.isPublic));
      const gIdx=sameGroup.indexOf(curF), tgtF=sameGroup[gIdx+dir];
      if(tgtF){
        const aIdx=S.campNoteFolders.indexOf(curF), bIdx=S.campNoteFolders.indexOf(tgtF);
        S.campNoteFolders[aIdx]=tgtF;
        S.campNoteFolders[bIdx]=curF;
        save(); renderCampNotes();
      }
    }
    return;
  }
  if(act==='ask-del-cnfolder'){CN.confirmDelFolderId=btn.dataset.fid;renderCampNotes();return;}
  if(act==='cancel-del-cnfolder'){CN.confirmDelFolderId=null;renderCampNotes();return;}
  if(act==='confirm-del-cnfolder'){
    ensureCampNotesStructure();
    const fid=btn.dataset.fid, f=S.campNoteFolders.find(x=>x.id===fid);
    if(f&&!f.isSystem){
      const fallbackId=f.isPublic?'cf_public':'cf_private';
      S.campaignNotes.filter(n=>n.folderId===fid).forEach(n=>{n.folderId=fallbackId;});
      S.campNoteFolders=S.campNoteFolders.filter(x=>x.id!==fid);
      CN.confirmDelFolderId=null;
      save(); renderCampNotes(); toast('🗑️ Ordner entfernt (Seiten wurden in den Standard-Ordner verschoben).');
    }
    return;
  }
  if(act==='add-cn-page'){
    ensureCampNotesStructure();
    const isPub=btn.dataset.pub==='1';
    const targetFolderId=btn.dataset.folder||(isPub?'cf_public':'cf_private');
    const folder=S.campNoteFolders.find(f=>f.id===targetFolderId)||(isPub?S.campNoteFolders.find(f=>f.id==='cf_public'):S.campNoteFolders.find(f=>f.id==='cf_private'));
    if(folder) folder.collapsed=false;
    const newPg={
      id:'cn_'+uid(),
      title:isPub?'Öffentliche Notiz':'Neue Notiz',
      content:'',
      isPublic:Boolean(folder?folder.isPublic:isPub),
      folderId:folder?folder.id:(isPub?'cf_public':'cf_private'),
      updatedAt:stamp()
    };
    S.campaignNotes.push(newPg);
    S.activeCampNoteId=newPg.id;
    CN.confirmDelId=null;
    syncPublicNotesAfterChange(newPg);
    save(); renderCampNotes();
    setTimeout(()=>{const el=$('inpCnTitle');if(el){try{el.focus({preventScroll:true});}catch(_){el.focus();}}},20);
    return;
  }
  if(act==='sel-cn-page'){
    S.activeCampNoteId=btn.dataset.id;
    CN.confirmDelId=null;
    save(false); renderCampNotes();
    return;
  }
  if(act==='prev-cn-page'||act==='next-cn-page'){
    ensureCampNotesStructure();
    const ordered=[];
    getOrderedCampNoteFolders().forEach(f=>S.campaignNotes.filter(n=>n.folderId===f.id).forEach(n=>ordered.push(n)));
    const idx=ordered.findIndex(n=>n.id===S.activeCampNoteId);
    const nextIdx=act==='prev-cn-page'?idx-1:idx+1;
    if(nextIdx>=0&&nextIdx<ordered.length){
      S.activeCampNoteId=ordered[nextIdx].id;
      CN.confirmDelId=null;
      save(false); renderCampNotes();
    }
    return;
  }
  if(act==='toggle-cn-public'){
    ensureCampNotesStructure();
    const pg=S.campaignNotes.find(n=>n.id===btn.dataset.id);
    if(pg){
      pg.isPublic=!pg.isPublic;
      const curF=S.campNoteFolders.find(f=>f.id===pg.folderId);
      if(!curF||Boolean(curF.isPublic)!==pg.isPublic){
        pg.folderId=pg.isPublic?'cf_public':'cf_private';
      }
      pg.updatedAt=stamp();
      syncPublicNotesAfterChange(pg);
      save(); renderCampNotes();
      toast(pg.isPublic?'🌐 Seite in „Öffentliche Notizen“ verschoben!':'🔒 Seite in „Private Notizen“ verschoben.');
    }
    return;
  }
  if(act==='move-cnpage'){
    ensureCampNotesStructure();
    const pg=S.campaignNotes.find(n=>n.id===btn.dataset.id);
    if(!pg) return;
    const fPages=S.campaignNotes.filter(n=>n.folderId===pg.folderId);
    const pIdx=fPages.indexOf(pg), dir=toInt(btn.dataset.dir,0), targetPg=fPages[pIdx+dir];
    if(targetPg){
      const aIdx=S.campaignNotes.indexOf(pg), bIdx=S.campaignNotes.indexOf(targetPg);
      S.campaignNotes[aIdx]=targetPg;
      S.campaignNotes[bIdx]=pg;
      syncPublicNotesAfterChange(pg);
      save(); renderCampNotes();
    }
    return;
  }
  if(act==='ask-del-cnpage'){CN.confirmDelId=btn.dataset.id;renderCampNotes();return;}
  if(act==='cancel-del-cnpage'){CN.confirmDelId=null;renderCampNotes();return;}
  if(act==='confirm-del-cnpage'){
    ensureCampNotesStructure();
    const delId=btn.dataset.id;
    if(S.campaignNotes.length<=1) return;
    S.campaignNotes=S.campaignNotes.filter(n=>n.id!==delId);
    if(S.activeCampNoteId===delId) S.activeCampNoteId=S.campaignNotes[0].id;
    CN.confirmDelId=null;
    syncPublicNotesAfterChange(null,delId);
    save(); renderCampNotes(); toast('🗑️ Notizseite gelöscht.');
    return;
  }
    break;
    case 'toggle-lobby-pubnotes': CLOUD.publicNotesOpen=!CLOUD.publicNotesOpen; renderMain(); break;
    case 'select-lobby-pubpage': {
      CLOUD.activePublicPageKey=el.dataset.pagekey||'';
      CLOUD.confirmDelCampPageId=null;
      renderMain();
      break;
    }
    case 'add-lobby-camppage': {
      const shared=getCampaignSharedPages(CLOUD.activeCampaignId);
      const newPg={
        id:'cpg_'+uid(),
        title:'Neue Seite',
        content:'',
        updatedAt:stamp(),
        lastEditor:CLOUD.currentUser||'Admin',
        isCampaignNative:true
      };
      shared.push(newPg);
      CLOUD.activePublicPageKey='camp::'+newPg.id;
      CLOUD.confirmDelCampPageId=null;
      saveRegistryLocal();
      renderMain();
      publishLiveCampNote({scope:'camp',campaignId:CLOUD.activeCampaignId,pageId:newPg.id,page:newPg});
      break;
    }
    case 'ask-del-lobby-camppage': {
      CLOUD.confirmDelCampPageId=el.dataset.pageid||null;
      renderMain();
      break;
    }
    case 'cancel-del-lobby-camppage': {
      CLOUD.confirmDelCampPageId=null;
      renderMain();
      break;
    }
    case 'confirm-del-lobby-camppage': {
      const pid=el.dataset.pageid||'';
      if(pid&&pid!=='camp_main'){
        const shared=getCampaignSharedPages(CLOUD.activeCampaignId);
        CLOUD.registry.campaignSharedNotes[CLOUD.activeCampaignId]=shared.filter(p=>p&&p.id!==pid);
        CLOUD.confirmDelCampPageId=null;
        CLOUD.activePublicPageKey='';
        saveRegistryLocal();
        renderMain();
        publishLiveCampNote({scope:'camp',campaignId:CLOUD.activeCampaignId,pageId:pid,deleted:true});
        toast('🗑️ Kampagnenseite gelöscht.');
      }
      break;
    }
    case 'lobby-add-char-pubpage': {
      const cid=el.dataset.cid||el.dataset.id||'';
      if(!cid||cid==='_camp_') break;
      if(!CLOUD.isAdmin&&!canManageChar(cid)&&!canManageCampaign(CLOUD.activeCampaignId)){
        toast('🔒 Keine Berechtigung für diesen Charakter.');
        break;
      }
      const nowTs=stamp();
      const pubEntry=CLOUD.registry.publicNotes?.[cid];
      const existingPages=(cid===S.charId&&!CLOUD.viewingRemote&&Array.isArray(S.campaignNotes))
        ?extractPublicPages(S.campaignNotes,'',nowTs)
        :(Array.isArray(pubEntry?.pages)?pubEntry.pages:[]);
      const newPg={
        id:'cn_'+uid(),
        title:`Öffentliche Seite ${existingPages.length+1}`,
        content:'',
        isPublic:true,
        updatedAt:nowTs
      };
      if(cid===S.charId&&!CLOUD.viewingRemote){
        if(!Array.isArray(S.campaignNotes)) S.campaignNotes=[];
        S.campaignNotes.push(newPg);
        S.activeCampNoteId=newPg.id;
        save(false);
        const pubPages=extractPublicPages(S.campaignNotes,'',nowTs);
        upsertPublicNoteEntry(cid,{
          campaignId:CLOUD.activeCampaignId,
          charName:S.profile.name||'Unbenannter Held',
          avatar:S.profile.avatar||'',
          owner:S.owner||CLOUD.currentUser||'',
          content:String(pubPages[0]?.content||''),
          updatedAt:nowTs,
          pages:pubPages
        });
        CLOUD.activePublicPageKey=`${cid}::${newPg.id}`;
        CLOUD.confirmDelCampPageId=null;
        saveRegistryLocal();
        renderMain();
        if(CN.open) renderCampNotes();
        publishLiveCampNote({scope:'char',campaignId:CLOUD.activeCampaignId,charId:cid,publicNoteEntry:CLOUD.registry.publicNotes[cid]});
        pushToCloud(true);
        toast('📄 Neue öffentliche Seite hinzugefügt!');
      }else{
        const ch=CLOUD.list.find(x=>x.id===cid);
        const nextPages=[...existingPages,{id:newPg.id,title:newPg.title,content:'',updatedAt:nowTs}];
        upsertPublicNoteEntry(cid,{
          campaignId:CLOUD.activeCampaignId,
          charName:pubEntry?.charName||ch?.name||'Unbenannter Held',
          avatar:pubEntry?.avatar||ch?.avatar||'',
          owner:getCharOwner(cid)||pubEntry?.owner||'',
          content:String(nextPages[0]?.content||''),
          updatedAt:nowTs,
          pages:nextPages
        });
        CLOUD.activePublicPageKey=`${cid}::${newPg.id}`;
        CLOUD.confirmDelCampPageId=null;
        saveRegistryLocal();
        renderMain();
        publishLiveCampNote({scope:'char',campaignId:CLOUD.activeCampaignId,charId:cid,publicNoteEntry:CLOUD.registry.publicNotes[cid]});
        updateCloudCharacterMeta(cid,data=>{
          if(!Array.isArray(data.campaignNotes)) data.campaignNotes=[];
          data.campaignNotes.push(newPg);
        },'📄 Neue öffentliche Seite hinzugefügt!');
      }
      break;
    }
    case 'lobby-focus-my-pubnote': {
      const charId=el.dataset.id||S.charId||'';
      if(charId){
        const firstPid=(charId===S.charId?(S.campaignNotes||[]).find(n=>n&&n.isPublic)?.id:'')||CLOUD.registry.publicNotes?.[charId]?.pages?.[0]?.id||'cn_public';
        CLOUD.activePublicPageKey=`${charId}::${firstPid}`;
      }
      CLOUD.publicNotesOpen=true;
      renderMain();
      setTimeout(()=>{
        const fld=document.querySelector('[data-lobby-pubnote]');
        if(fld) fld.focus();
      },30);
      break;
    }
    case 'cloud-load-char': {
      const cid=el.dataset.id||'';
      if(cid) loadCloudCharacter(cid,false,true);
      break;
    }
    case 'save-lobby-pubnote': {
      const cid=el.dataset.id||'';
      const pid=el.dataset.pageid||'cn_public';
      if(!cid) break;
      const rtfEl=document.querySelector(`[data-lobby-pubnote="${cid}"][data-pageid="${pid}"]`)||document.querySelector(`[data-lobby-pubnote="${cid}"]`);
      const content=rtfEl?rtfEl.innerHTML:'';
      const nowTs=stamp();
      if(cid==='_camp_'){
        const shared=getCampaignSharedPages(CLOUD.activeCampaignId);
        const pg=shared.find(p=>p&&p.id===pid);
        if(pg){
          pg.content=content;
          pg.updatedAt=nowTs;
          pg.lastEditor=CLOUD.currentUser||'Admin';
          saveRegistryLocal();
          publishLiveCampNote({scope:'camp',campaignId:CLOUD.activeCampaignId,pageId:pid,page:pg});
          await syncCloudRegistry(true);
          renderMain();
          toast('💾 Gemeinsame Kampagnenseite gespeichert!');
        }
        break;
      }
      if(!CLOUD.registry.publicNotes||typeof CLOUD.registry.publicNotes!=='object') CLOUD.registry.publicNotes={};
      if(!CLOUD.registry.publicNotes[cid]){
        const ch=CLOUD.list.find(x=>x.id===cid);
        CLOUD.registry.publicNotes[cid]={
          charId:cid,
          campaignId:getCharCampaignId(cid),
          charName:ch?.name||(cid===S.charId?S.profile.name:'')||'Unbenannter Held',
          avatar:ch?.avatar||(cid===S.charId?S.profile.avatar:'')||'',
          owner:getCharOwner(cid),
          content:pid==='cn_public'?content:'',
          updatedAt:nowTs,
          pages:[{id:pid,title:pid==='cn_public'?'🌐 Öffentlich':'Notiz',content,updatedAt:nowTs}]
        };
      }else{
        const entry=CLOUD.registry.publicNotes[cid];
        if(!Array.isArray(entry.pages)) entry.pages=[];
        const pg=entry.pages.find(p=>p&&p.id===pid);
        if(pg){
          pg.content=content;
          pg.updatedAt=nowTs;
        }else{
          entry.pages.push({id:pid,title:pid==='cn_public'?'🌐 Öffentlich':'Notiz',content,updatedAt:nowTs});
        }
        entry.content=String(entry.pages[0]?.content??content??'');
        entry.updatedAt=nowTs;
      }
      saveRegistryLocal();
      publishLiveCampNote({scope:'char',campaignId:CLOUD.activeCampaignId,charId:cid,publicNoteEntry:CLOUD.registry.publicNotes[cid]});
      if(cid===S.charId&&!CLOUD.viewingRemote){
        const ownNote=(S.campaignNotes||[]).find(n=>n&&n.id===pid);
        if(ownNote){
          ownNote.content=content;
          ownNote.updatedAt=nowTs;
        }
        save(false);
        pushToCloud(false).then(()=>renderMain());
      }else{
        updateCloudCharacterMeta(cid,data=>{
          if(!Array.isArray(data.campaignNotes)||!data.campaignNotes.length){
            data.campaignNotes=[
              {id:'cn_main',title:'Allgemein',content:'',isPublic:false,updatedAt:''},
              {id:'cn_public',title:'🌐 Öffentlich',content:'',isPublic:true,updatedAt:''}
            ];
          }
          let targetNote=data.campaignNotes.find(n=>n&&n.id===pid);
          if(!targetNote){
            targetNote={id:pid,title:pid==='cn_public'?'🌐 Öffentlich':'Notiz',content:'',isPublic:true,updatedAt:nowTs};
            data.campaignNotes.push(targetNote);
          }
          targetNote.content=content;
          targetNote.updatedAt=nowTs;
          targetNote.isPublic=true;
          if(!data._summary) data._summary={};
          if(pid==='cn_public') data._summary.publicNote=content;
          data._summary.publicPages=extractPublicPages(data.campaignNotes,'',nowTs);
        },'💾 Öffentliche Notiz gespeichert!');
      }
      break;
    }
    case 'lobby-open-char-pubnote': {
      const cid=el.dataset.id||'';
      if(!cid) break;
      const focusFirstPublic=()=>{
        const pubPg=(S.campaignNotes||[]).find(n=>n&&n.isPublic);
        if(pubPg) S.activeCampNoteId=pubPg.id;
        else if(S.campaignNotes?.[0]) S.activeCampNoteId=S.campaignNotes[0].id;
        CN.open=true;
      };
      if(UI.sheetLoaded&&S.charId===cid&&!CLOUD.viewingRemote){
        UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null; exitLobbyNeutralDice();
        focusFirstPublic();
        renderAll(false);
      }else{
        loadCloudCharacter(cid,false,true).then((ok)=>{
          if(ok&&!UI.inLobby&&!UI.inHome&&UI.sheetLoaded&&S.charId===cid){
            focusFirstPublic();
            renderHeader(); renderCampNotes();
          }
        });
      }
      break;
    }
    case 'c-mode': if(el.dataset.mode==='direct')D.cDirect=getEffC();else{D.cAttr=getEffC();D.cSkill='0';} D.cMode=el.dataset.mode; renderDice(); break;
    case 'd-mode': {
      const m=el.dataset.mode;
      if(m==='character'){activateVsCharMode();break;}
      const eff=getEffD();
      if(m==='direct') D.dDirect=eff; else {D.dAttr=eff; D.dSkill='0';}
      D.dMode=m; applyDiceAutoAdvDis(false); renderDice(); break;
    }
    case 'refresh-dice-opp': {
      if(D.oppMultiMode){
        const ids=getSelectedMultiOppIds();
        if(ids.length){
          ids.forEach(cid=>fetchForeignCharacterSheet(cid,{force:true,silent:true}));
          renderDice();
        }else{
          fetchLobbyList(true).then(()=>{if(D.open)renderDice();});
        }
      }else if(D.oppCharId){
        fetchForeignCharacterSheet(D.oppCharId,{force:true,silent:false});renderDice();
      }else{
        fetchLobbyList(true).then(()=>{if(D.dMode==='character')activateVsCharMode();});
      }
      break;
    }
    case 'dice-opp-kind': {D.oppKind=el.dataset.kind||'preset';D.oppSitActive={};applyDiceAutoAdvDis(false);renderDice();break;}
    case 'dice-set-opp-manual-diff': {D.oppKind='manual';D.oppManualDiff=toInt(el.dataset.val,40);applyDiceAutoAdvDis(false);renderDice();break;}
    case 'dice-opp-dual-split': {
      const nextOn=el.dataset.val==='1';
      if(nextOn){
        if(!D.oppDualMain||typeof D.oppDualMain!=='object') D.oppDualMain=createOppConfigSnapshot(D);
        if(!D.oppDualOff||typeof D.oppDualOff!=='object') D.oppDualOff=createOppConfigSnapshot(D);
        D.oppDualSplit=true;
      }else{
        D.oppDualSplit=false;
      }
      applyDiceAutoAdvDis(false);
      renderDice();
      break;
    }
    case 'dice-dual-opp-kind': {const role=el.dataset.role==='off'?'off':'main'; setDualHandOppField(role,{oppKind:el.dataset.kind||'preset'},true); applyDiceAutoAdvDis(false); renderDice(); break;}
    case 'dice-dual-opp-preset': {const role=el.dataset.role==='off'?'off':'main'; setDualHandOppField(role,{oppKind:'preset',oppPreset:el.dataset.preset||'dodge',oppWeaponId:'',oppSkillId:''},true); applyDiceAutoAdvDis(false); renderDice(); break;}
    case 'dice-dual-opp-attr': {const role=el.dataset.role==='off'?'off':'main'; setDualHandOppField(role,{oppKind:'attr',oppAttrKey:el.dataset.attr||'GW'},true); applyDiceAutoAdvDis(false); renderDice(); break;}
    case 'dice-dual-opp-manual-diff': {const role=el.dataset.role==='off'?'off':'main'; setDualHandOppField(role,{oppKind:'manual',oppManualDiff:toInt(el.dataset.val,40)},true); applyDiceAutoAdvDis(false); renderDice(); break;}
    case 'toggle-dice-dual-opp-sit': {const role=el.dataset.role==='off'?'off':'main'; const sk=el.dataset.sit; if(sk){const cur=getDualHandOppConfig(role)||{oppSitActive:{}}; const nextSit={...(cur.oppSitActive||{})}; nextSit[sk]=!nextSit[sk]; setDualHandOppField(role,{oppSitActive:nextSit},false); applyDiceAutoAdvDis(false); renderDice();} break;}
    case 'toggle-dice-pw-autospend': {D.autoSpendPwCost=(D.autoSpendPwCost===false);D.pwCostAlreadySpent=false;renderDice();break;}
    case 'dice-opp-preset': {D.oppPreset=el.dataset.preset||'dodge';D.oppWeaponId='';D.oppSkillId='';D.oppSitActive={};applyDiceAutoAdvDis(false);renderDice();break;}
    case 'dice-opp-attr': {D.oppAttrKey=el.dataset.attr||'GW';D.oppSitActive={};applyDiceAutoAdvDis(false);renderDice();break;}
    case 'toggle-dice-opp-sit': {const sk=el.dataset.sit;if(sk){if(!D.oppSitActive)D.oppSitActive={};D.oppSitActive[sk]=!D.oppSitActive[sk];applyDiceAutoAdvDis(false);renderDice();}break;}
    case 'adv-step': {const r=applyDiceAutoAdvDis(false);D.advAdj=Math.max(-r.autoAdv,toInt(D.advAdj,0)+Number(el.dataset.d));applyDiceAutoAdvDis(false);renderDice();break;}
    case 'dis-step': {const r=applyDiceAutoAdvDis(false);D.disAdj=Math.max(-r.autoDis,toInt(D.disAdj,0)+Number(el.dataset.d));applyDiceAutoAdvDis(false);renderDice();break;}
    case 'reset-dice-diff': D.dMode='direct'; D.dDirect=40; D.dAttr=30; D.dSkill='10'; D.dCustom=25; applyDiceAutoAdvDis(false); renderDice(); break;
    case 'dice-set-diff': D.dMode='direct'; D.dDirect=toInt(el.dataset.val,40); applyDiceAutoAdvDis(false); renderDice(); break;
    case 'reset-dice-advdis': D.advAdj=0; D.disAdj=0; applyDiceAutoAdvDis(true); renderDice(); break;
    case 'cnt-step': D.cnt=Math.max(1,Math.min(10,D.cnt+Number(el.dataset.d))); renderDice(); break;
    case 'crit-step': {const T=calcThreshold(),i=CRIT_SEQ.indexOf(T.effCrit),ni=Math.max(0,Math.min(CRIT_SEQ.length-1,i+Number(el.dataset.d)));D.critOff=ni-T.autoCrit;D.crit=CRIT_SEQ[ni];renderDice();break;}
    case 'crit-mode': D.critMode=D.critMode==='range'?'exact':'range'; renderDice(); break;
    case 'dice-set-action-ovr': {
      const v=String(el.dataset.val||'auto');
      D.actionCostOvr=['auto','accel','none','override'].includes(v)?v:'auto';
      renderDice();
      break;
    }
    case 'dice-roll-override-action': executeDiceRoll({ forceAction: true }); break;
    case 'roll-d100': executeDiceRoll(); break;
    case 'roll-block-followup': executeBlockFollowUpRoll(); break;
    case 'combat-open-blocked-3eg':
    case 'combat-close': resetCombatState(); renderDice(); break;
    case 'combat-toggle-collapse': COMBAT.collapsed=!COMBAT.collapsed; renderDice(); break;
    case 'combat-hit-toggle-collapse': {
      const hi=toInt(el.dataset.hitIdx,0);
      mutateCombatHit(hi,h=>{h.collapsed=!h.collapsed;},{resetCombined:false});
      renderDice();
      break;
    }
    case 'combat-roll-all-hz': rollAllCombatHitZones(); break;
    case 'combat-roll-hz': {
      const hi=toInt(el.dataset.hitIdx,0);
      mutateCombatHit(hi,h=>{h.offerStatus='';h.offerNote='';h.directAppliedNote='';});
      rollCombatHitZone(hi);
      break;
    }
    case 'combat-reroll-blockzone': {
      const hi=toInt(el.dataset.hitIdx,0);
      const tSheet=resolveCombatTargetSheet();
      let pickedMsg='';
      mutateCombatHit(hi,h=>{
        const cands=Array.isArray(h.blockZoneRoll?.candidates)?h.blockZoneRoll.candidates:[];
        if(cands.length>1){
          const fakeSh={arType:'shield',blockZones:cands,blockZone:cands.join(', '),name:h.blockZoneSource||'Schild'};
          const bz=resolveBlockZoneForTarget(fakeSh,tSheet);
          h.zoneName=bz.zoneName;
          h.subZoneName=bz.subZoneName;
          h.lastHzRoll=null;
          h.lastSubHzRoll=null;
          h.blockZoneRoll=bz.blockZoneRoll;
          h.posted=false; h.offerStatus=''; h.offerNote=''; h.directAppliedNote='';
          pickedMsg=`🎲 Blockzone neu gewürfelt: ${bz.displayLabel} (${bz.blockZoneRoll.roll}/${bz.blockZoneRoll.total})`;
        }
      });
      renderDice();
      if(pickedMsg) toast(pickedMsg);
      break;
    }
    case 'combat-roll-subhz': {
      const hi=toInt(el.dataset.hitIdx,0);
      mutateCombatHit(hi,h=>{h.offerStatus='';h.offerNote='';h.directAppliedNote='';});
      rollCombatSubHitZone(hi);
      break;
    }
    case 'combat-set-zone': {
      const hi=toInt(el.dataset.hitIdx,0);
      mutateCombatHit(hi,h=>{h.zoneName=el.dataset.zone||'';h.subZoneName='';h.lastHzRoll=null;h.lastSubHzRoll=null;h.posted=false;h.offerStatus='';h.offerNote='';h.directAppliedNote='';});
      renderDice();
      break;
    }
    case 'combat-set-subzone': {
      const hi=toInt(el.dataset.hitIdx,0);
      mutateCombatHit(hi,h=>{h.subZoneName=el.dataset.subzone||'';h.lastSubHzRoll=null;h.posted=false;h.offerStatus='';h.offerNote='';h.directAppliedNote='';});
      renderDice();
      break;
    }
    case 'combat-set-dmgtype': {
      const hi=toInt(el.dataset.hitIdx,0);
      const dk=String(el.dataset.dmgtype||'cut').trim()||'cut';
      mutateCombatHit(hi,h=>{
        const isMulti=Boolean(h.multiDmgTypes)||(Array.isArray(h.dmgTypes)&&h.dmgTypes.length>1);
        if(isMulti){
          const cur=Array.isArray(h.dmgTypes)&&h.dmgTypes.length?[...h.dmgTypes]:(h.dmgType?[h.dmgType]:[]);
          const idx=cur.indexOf(dk);
          if(idx>=0){
            if(cur.length>1) cur.splice(idx,1);
          }else{
            cur.push(dk);
          }
          h.dmgTypes=cur;
          h.dmgType=cur[0]||dk;
        }else{
          h.dmgType=dk;
          h.dmgTypes=[dk];
        }
        h.posted=false;h.offerStatus='';h.offerNote='';h.directAppliedNote='';
      });
      renderDice();
      break;
    }
    case 'combat-toggle-multi-dmgtype': {
      const hi=toInt(el.dataset.hitIdx,0);
      mutateCombatHit(hi,h=>{
        const next=!Boolean(h.multiDmgTypes);
        h.multiDmgTypes=next;
        if(!next){
          const first=(Array.isArray(h.dmgTypes)&&h.dmgTypes[0])||h.dmgType||'cut';
          h.dmgTypes=[first];
          h.dmgType=first;
        }else if(!Array.isArray(h.dmgTypes)||!h.dmgTypes.length){
          h.dmgTypes=[h.dmgType||'cut'];
        }
        h.posted=false;h.offerStatus='';h.offerNote='';h.directAppliedNote='';
      });
      renderDice();
      break;
    }
    case 'combat-add-parallel-pool': {
      const hi=toInt(el.dataset.hitIdx,0);
      if(addParallelPoolToCombatHit(hi, el.dataset.pool || '')) renderDice();
      break;
    }
    case 'combat-set-pool': {
      const hi=toInt(el.dataset.hitIdx,0);
      const nextPool=normCombatPool(el.dataset.pool);
      mutateCombatHit(hi,h=>{
        if(h.pool!==nextPool){
          h.pool=nextPool;
          h.dmgTypes=[];
          h.dmgType='';
          h.multiDmgTypes=false;
        }
        h.posted=false;h.offerStatus='';h.offerNote='';h.directAppliedNote='';
      });
      renderDice();
      break;
    }
    case 'combat-toggle-ap-overflow': {
      const hi=toInt(el.dataset.hitIdx,0);
      mutateCombatHit(hi,h=>{
        h.applyApOverflow = h.applyApOverflow === false ? true : false;
        h.posted=false;h.offerStatus='';h.offerNote='';h.directAppliedNote='';
      });
      renderDice();
      break;
    }
    case 'combat-toggle-block-red': {
      const hi=toInt(el.dataset.hitIdx,0);
      const targetSheet=resolveCombatTargetSheet(COMBAT.targetCharId);
      const blkWp=targetSheet?(targetSheet.weapons||[]).find(w=>w&&w.equipped!==false&&isWeaponBlockable(w))||null:null;
      mutateCombatHit(hi,h=>{
        const next=!h.blockItemRed||Boolean(h.blockShieldId);
        h.blockItemRed=next;
        if(next){
          h.blockShieldId='';h.blockShieldName='';
          applyBlockItemZoneToHit(h,blkWp,targetSheet);
        }
        h.posted=false; h.offerStatus=''; h.offerNote=''; h.directAppliedNote='';
      });
      renderDice();
      break;
    }
    case 'combat-set-block-shield': {
      const hi=toInt(el.dataset.hitIdx,0);
      const sid=String(el.dataset.id||'').trim();
      const targetSheet=resolveCombatTargetSheet(COMBAT.targetCharId);
      const sh=targetSheet?(targetSheet.armors||[]).find(a=>a&&a.id===sid&&isArmorShield(a))||null:null;
      mutateCombatHit(hi,h=>{
        if(h.blockShieldId===sid){
          h.blockShieldId='';
          h.blockShieldName='';
        }else{
          h.blockShieldId=sid;
          h.blockShieldName=sh?(String(sh.name||'').trim()||'Schild'):'';
          h.blockItemRed=false;
          applyBlockItemZoneToHit(h,sh,targetSheet);
        }
        h.posted=false; h.offerStatus=''; h.offerNote=''; h.directAppliedNote='';
      });
      renderDice();
      break;
    }
    case 'combat-dmg-step': {
      const hi=toInt(el.dataset.hitIdx,0);
      mutateCombatHit(hi,h=>{h.dmgMod=toInt(h.dmgMod,0)+Number(el.dataset.d);h.posted=false;h.offerStatus='';h.offerNote='';h.directAppliedNote='';});
      renderDice();
      break;
    }
    case 'combat-armor-step': {
      const hi=toInt(el.dataset.hitIdx,0);
      mutateCombatHit(hi,h=>{h.armorMod=toInt(h.armorMod,0)+Number(el.dataset.d);h.posted=false;h.offerStatus='';h.offerNote='';h.directAppliedNote='';});
      renderDice();
      break;
    }
    case 'combat-post-feed': publishCombatDamageToFeed(toInt(el.dataset.hitIdx,0)); break;
    case 'combat-post-all-feed': publishAllCombatDamageToFeed(); break;
    case 'combat-send-offer': sendCombatDamageOffer(toInt(el.dataset.hitIdx,0)); break;
    case 'combat-send-combined-offer': sendCombinedCombatDamageOffer(); break;
    case 'combat-apply-direct': await applyCombatDamageDirectly(toInt(el.dataset.hitIdx,0)); break;
    case 'combat-apply-status-direct': await applyCombatStatusesDirectly(toInt(el.dataset.hitIdx,0)); break;
    case 'combat-apply-combined-direct': await applyCombinedCombatDamageDirectly(); break;
    case 'dice-toggle-opp-multi': {
      D.oppMultiMode=!D.oppMultiMode;
      if(D.oppMultiMode){
        if(D.dMode!=='character'){
          const effPw=isLobbyNeutralDice()?null:getEffectiveDicePower();
          applyPowerOppDefPreset(effPw?.meta);
        }
        D.dMode='character';
        if(!Array.isArray(D.oppCharIds)) D.oppCharIds=[];
        if(!D.oppCharIds.length&&D.oppCharId) D.oppCharIds=[D.oppCharId];
        D.oppCharIds.forEach(cid=>{
          ensureMultiOppConfig(cid);
          fetchForeignCharacterSheet(cid,{force:false,silent:true});
        });
      }else{
        const ids=getSelectedMultiOppIds();
        if(!D.oppCharId&&ids.length) D.oppCharId=ids[0];
        if(D.oppCharId) fetchForeignCharacterSheet(D.oppCharId,{force:false,silent:true});
      }
      applyDiceAutoAdvDis(false);
      renderDice();
      break;
    }
    case 'dice-opp-multi-toggle': {
      const cid=String(el.dataset.id||'').trim();
      if(cid){
        if(!Array.isArray(D.oppCharIds)) D.oppCharIds=[];
        const idx=D.oppCharIds.indexOf(cid);
        if(idx>=0) D.oppCharIds.splice(idx,1);
        else {
          D.oppCharIds.push(cid);
          ensureMultiOppConfig(cid);
          fetchForeignCharacterSheet(cid,{force:false,silent:true});
        }
        renderDice();
      }
      break;
    }
    case 'dice-opp-multi-preset': {
      const pr=String(el.dataset.preset||'');
      if(pr==='enemies'){
        const ens=getCampaignOpponents().filter(o=>o.isEnemy).map(o=>o.id);
        D.oppCharIds=ens;
        ens.forEach(cid=>{
          ensureMultiOppConfig(cid);
          fetchForeignCharacterSheet(cid,{force:false,silent:true});
        });
      }else{
        D.oppCharIds=[];
      }
      renderDice();
      break;
    }
    case 'dice-multi-remove': {
      const cid=String(el.dataset.cid||'').trim();
      if(cid&&Array.isArray(D.oppCharIds)){
        D.oppCharIds=D.oppCharIds.filter(x=>x!==cid);
        renderDice();
      }
      break;
    }
    case 'dice-multi-toggle-expand': {
      const cid=String(el.dataset.cid||'').trim();
      if(cid){
        if(!D.oppMultiExpanded||typeof D.oppMultiExpanded!=='object') D.oppMultiExpanded={};
        const cfg=getMultiOppConfig(cid);
        const autoOpen=(cfg.oppKind==='attr'||cfg.oppKind==='skill'||cfg.oppKind==='manual');
        const curOpen=D.oppMultiExpanded[cid]!==undefined?Boolean(D.oppMultiExpanded[cid]):autoOpen;
        D.oppMultiExpanded[cid]=!curOpen;
        renderDice();
      }
      break;
    }
    case 'dice-multi-all-preset': {
      const pr=String(el.dataset.preset||'dodge');
      D.oppKind='preset';
      D.oppPreset=pr;
      setAllMultiOppConfigs({oppKind:'preset',oppPreset:pr,oppWeaponId:'',oppSkillId:''});
      renderDice();
      break;
    }
    case 'dice-multi-all-kind': {
      const k=String(el.dataset.kind||'attr');
      D.oppKind=k;
      setAllMultiOppConfigs({oppKind:k,oppWeaponId:'',oppSkillId:''});
      if(k==='attr'||k==='skill'||k==='manual'){
        if(!D.oppMultiExpanded||typeof D.oppMultiExpanded!=='object') D.oppMultiExpanded={};
        getSelectedMultiOppIds().forEach(cid=>{D.oppMultiExpanded[cid]=true;});
      }
      renderDice();
      break;
    }
    case 'dice-multi-kind': {
      const cid=String(el.dataset.cid||'').trim();
      const k=String(el.dataset.kind||'preset');
      if(cid){
        updateMultiOppConfig(cid,{oppKind:k,oppSitActive:{}});
        if(!D.oppMultiExpanded||typeof D.oppMultiExpanded!=='object') D.oppMultiExpanded={};
        if(k==='attr'||k==='skill'||k==='manual') D.oppMultiExpanded[cid]=true;
        renderDice();
      }
      break;
    }
    case 'dice-multi-preset': {
      const cid=String(el.dataset.cid||'').trim();
      const pr=String(el.dataset.preset||'dodge');
      if(cid){
        const cur=getMultiOppConfig(cid);
        if(cur.oppKind==='preset'&&cur.oppPreset===pr){
          if(!D.oppMultiExpanded||typeof D.oppMultiExpanded!=='object') D.oppMultiExpanded={};
          D.oppMultiExpanded[cid]=!Boolean(D.oppMultiExpanded[cid]);
        }else{
          updateMultiOppConfig(cid,{oppKind:'preset',oppPreset:pr,oppWeaponId:'',oppSkillId:'',oppSitActive:{}});
        }
        renderDice();
      }
      break;
    }
    case 'dice-multi-attr': {
      const cid=String(el.dataset.cid||'').trim();
      const attr=String(el.dataset.attr||'GW');
      if(cid){
        updateMultiOppConfig(cid,{oppKind:'attr',oppAttrKey:attr,oppSitActive:{}});
        renderDice();
      }
      break;
    }
    case 'dice-multi-manual-diff': {
      const cid=String(el.dataset.cid||'').trim();
      const val=toInt(el.dataset.val,40);
      if(cid){
        updateMultiOppConfig(cid,{oppKind:'manual',oppManualDiff:val});
        renderDice();
      }
      break;
    }
    case 'dice-multi-sit': {
      const cid=String(el.dataset.cid||'').trim();
      const sk=String(el.dataset.sit||'').trim();
      if(cid&&sk){
        const cur=getMultiOppConfig(cid);
        const nextSit={...(cur.oppSitActive||{})};
        nextSit[sk]=!nextSit[sk];
        updateMultiOppConfig(cid,{oppSitActive:nextSit});
        renderDice();
      }
      break;
    }
    case 'dice-multi-adv-step': {
      const cid=String(el.dataset.cid||'').trim();
      const d=Number(el.dataset.d)||0;
      if(cid&&d){
        const cur=getMultiOppConfig(cid);
        updateMultiOppConfig(cid,{advAdj:Math.max(-10,Math.min(10,toInt(cur.advAdj,0)+d))});
        renderDice();
      }
      break;
    }
    case 'dice-multi-dis-step': {
      const cid=String(el.dataset.cid||'').trim();
      const d=Number(el.dataset.d)||0;
      if(cid&&d){
        const cur=getMultiOppConfig(cid);
        updateMultiOppConfig(cid,{disAdj:Math.max(-10,Math.min(10,toInt(cur.disAdj,0)+d))});
        renderDice();
      }
      break;
    }
    case 'dice-multi-reset-mod': {
      const cid=String(el.dataset.cid||'').trim();
      if(cid){
        updateMultiOppConfig(cid,{advAdj:0,disAdj:0});
        renderDice();
      }
      break;
    }
    case 'dice-multi-focus-hit': {
      const idx=toInt(el.dataset.idx,-1);
      const o=Array.isArray(D.lastMultiOutcomes)?D.lastMultiOutcomes[idx]:null;
      if(o&&o.roll&&(o.roll.ok||o.isBlockedMiss)){
        D.oppCharId=o.tid;
        const atkName=Boolean(UI.inLobby)?(CLOUD.currentUser||'Gast'):(String(S.profile.name||'').trim()||'Held');
        initCombatFromRoll({ T:o.T, res:[o.roll], attackerName:atkName, skipAutoStatusSync:true });
        renderDice();
      }
      break;
    }
    case 'combat-spend-ammo': spendCombatAmmo(toInt(el.dataset.hitIdx,0)); break;
    case 'combat-offer-accept': await acceptCombatDamageOffer(el.dataset.id); break;
    case 'combat-offer-decline': declineCombatDamageOffer(el.dataset.id); break;
    case 'combat-offer-toggle-edit': {
      const of=(DUEL.damageOffers||[]).find(x=>x&&x.offerId===el.dataset.id);
      if(of){of.editOpen=!of.editOpen;if(of.editOpen&&(of.editAmount===undefined||of.editAmount===null))of.editAmount=Math.max(0,toInt(of.amount,0));renderDuelBanner();}
      break;
    }
    case 'combat-offer-step': {
      const of=(DUEL.damageOffers||[]).find(x=>x&&x.offerId===el.dataset.id);
      if(of){of.editOpen=true;of.editAmount=Math.max(0,toInt(of.editAmount??of.amount,0)+Number(el.dataset.d));renderDuelBanner();}
      break;
    }
    case 'combat-offer-toggle-overflow': {
      const of=(DUEL.damageOffers||[]).find(x=>x&&x.offerId===el.dataset.id);
      if(of){of.apOverflowToLp = of.apOverflowToLp === false ? true : false; renderDuelBanner();}
      break;
    }
    case 'combat-offer-toggle-st': {
      const of=(DUEL.damageOffers||[]).find(x=>x&&x.offerId===el.dataset.id);
      const sIdx=toInt(el.dataset.sidx,-1);
      if(of&&Array.isArray(of.statusOffers)&&of.statusOffers[sIdx]){
        of.statusOffers[sIdx].checked = of.statusOffers[sIdx].checked === false ? true : false;
        renderDuelBanner();
      }
      break;
    }
    case 'combat-st-toggle': {
      const hi=toInt(el.dataset.hitIdx,0), sIdx=toInt(el.dataset.sidx,-1);
      mutateCombatHit(hi,h=>{
        if(Array.isArray(h.statusOffers)&&h.statusOffers[sIdx]){
          h.statusOffers[sIdx].checked = h.statusOffers[sIdx].checked === false ? true : false;
          h.statusOffers[sIdx].autoApplied = false;
          h.offerStatus=''; h.offerNote=''; h.directAppliedNote='';
        }
      });
      renderDice();
      break;
    }
    case 'combat-st-step': {
      const hi=toInt(el.dataset.hitIdx,0), sIdx=toInt(el.dataset.sidx,-1), d=toInt(el.dataset.d,0);
      mutateCombatHit(hi,h=>{
        if(Array.isArray(h.statusOffers)&&h.statusOffers[sIdx]){
          h.statusOffers[sIdx].stacks=Math.max(1,toInt(h.statusOffers[sIdx].stacks,1)+d);
          h.statusOffers[sIdx].autoApplied = false;
          h.offerStatus=''; h.offerNote=''; h.directAppliedNote='';
        }
      });
      renderDice();
      break;
    }
    case 'combat-st-rm': {
      const hi=toInt(el.dataset.hitIdx,0), sIdx=toInt(el.dataset.sidx,-1);
      mutateCombatHit(hi,h=>{
        if(Array.isArray(h.statusOffers)&&h.statusOffers[sIdx]){
          h.statusOffers.splice(sIdx,1);
          h.offerStatus=''; h.offerNote=''; h.directAppliedNote='';
        }
      });
      renderDice();
      break;
    }
    case 'status-offer-accept': await acceptStatusOffer(el.dataset.id); break;
    case 'status-offer-decline': declineStatusOffer(el.dataset.id); break;
    case 'status-offer-toggle-entry': {
      const of=(DUEL.statusOffers||[]).find(x=>x&&x.offerId===el.dataset.id);
      const sIdx=toInt(el.dataset.sidx,-1);
      if(of&&Array.isArray(of.entries)&&of.entries[sIdx]){
        of.entries[sIdx].checked = of.entries[sIdx].checked === false ? true : false;
        renderDuelBanner();
      }
      break;
    }
    case 'status-offer-step': {
      const of=(DUEL.statusOffers||[]).find(x=>x&&x.offerId===el.dataset.id);
      const sIdx=toInt(el.dataset.sidx,-1), d=toInt(el.dataset.d,0);
      if(of&&Array.isArray(of.entries)&&of.entries[sIdx]){
        of.entries[sIdx].stacks=Math.max(1,toInt(of.entries[sIdx].stacks,1)+d);
        renderDuelBanner();
      }
      break;
    }
    case 'toggle-dice-custom': D.customOpen=!D.customOpen; renderDice(); break;
    case 'dice-custom-preset': D.customSides=Math.max(1,toInt(el.dataset.sides,20)); D.customOpen=true; renderDice(); break;
    case 'roll-custom-dice': rollCustomDice(); break;
    case 'toggle-dice-secret': if(!canUseSecretRolls()) break; D.secretMode=!D.secretMode; if(UI.lastBlockBaseHtml&&UI.lastRollHtml&&UI.lastRollHtml.includes('roll-block-followup')) UI.lastRollHtml=UI.lastBlockBaseHtml+renderBlockFollowUpBox(); renderDice(); updateLobbyLiveDiceDOM(); toast(D.secretMode?'🕵️ Geheimer SL-Wurf AKTIV (nur für dich sichtbar)':'👁️ Öffentlicher Live-Feed-Modus aktiv'); break;
    case 'reveal-secret-roll': revealSecretRoll(el.dataset.id); break;
    case 'toggle-secret-list': UI.secretRollsCollapsed=!UI.secretRollsCollapsed; renderDice(); break;
    case 'clear-secret-rolls': if(!canUseSecretRolls()) break; if(CLOUD.isAdmin){CLOUD.secretRolls=[]; UI.lastSecretRollId='';}else{CLOUD.secretRolls=(CLOUD.secretRolls||[]).filter(r=>r&&!canUseSecretRolls(r.campaignId||'')); if(UI.lastSecretRollId&&!(CLOUD.secretRolls||[]).some(r=>r&&r.id===UI.lastSecretRollId)) UI.lastSecretRollId='';} saveSecretRollsLocal(); renderDice(); toast('🗑️ Geheime SL-Würfe geleert'); break;
    case 'clear-dice-log': clearDiceLogs(); renderDice(); break;
    case 'pick-avatar': openImgMenu('avatar'); break;
    case 'pick-lobby-logo': if(CLOUD.isAdmin||CLOUD.registry?.lobbyLogo) openImgMenu('lobbyLogo','',UI.modal==='adminPanel'?'adminPanel':''); break;
    case 'pick-camp-img': {
      const c=getCampaigns().find(x=>x.id===CLOUD.activeCampaignId);
      if(CLOUD.isAdmin||canManageCampaign(CLOUD.activeCampaignId)||c?.img) openImgMenu('campImg',CLOUD.activeCampaignId);
      break;
    }
    case 'open-user-avatar': {
      const raw=el.dataset.user||UI.profileUser||CLOUD.currentUser||'';
      const targetKey=findUserKeyByName(raw)||findUserKeyById(raw);
      if(!targetKey) break;
      if(!canViewUserProfile(targetKey)&&!getUserAvatar(targetKey)){
        toast('🔒 Du kannst nur dein eigenes Profilbild bearbeiten.');
        break;
      }
      const retModal=el.dataset.return!==undefined?el.dataset.return:'userProfile';
      if(retModal==='userProfile') UI.profileUser=targetKey;
      openImgMenu('userAvatar',targetKey,retModal);
      break;
    }
    case 'img-menu-upload': {
      const ctx=getImgMenuContext();
      if(ctx&&ctx.canEdit&&ctx.fileInputId) $(ctx.fileInputId)?.click();
      break;
    }
    case 'img-menu-zoom': {
      const ctx=getImgMenuContext();
      if(ctx&&ctx.url){UI.imgZoomOpen=true; renderModal();}
      break;
    }
    case 'img-menu-zoom-close': UI.imgZoomOpen=false; renderModal(); break;
    case 'img-menu-remove': removeImgForCurrentTarget(); break;
    case 'toggle-sidebar':
      toggleSidebarCollapsed();
      break;
    case 'toggle-mobile-nav':
      if(UI.mobileNavOpen) closeMobileNav();
      else openMobileNav();
      break;
    case 'close-mobile-nav':
      closeMobileNav();
      break;
    case 'sidebar-open-campaign': {
      if(!CLOUD.currentUser) break;
      const cid=el.dataset.id||'default';
      closeMobileNav();
      cancelPendingSheetLoad();
      setActiveCampaign(cid);
      CLOUD.campAction='';
      if(cid==='default'&&UI.lobbyTab==='notes') UI.lobbyTab='chars';
      if(UI.inLobby&&!UI.sheetLoaded){
        try{window.history.replaceState({},'',`${window.location.pathname}?lobby=1${cid!=='default'?`&camp=${encodeURIComponent(cid)}`:''}`);}catch(e){}
        renderHeader(); renderMain();
        if(LD.open) renderLiveDice();
        if(INI.open) renderInitiativeWindow();
      }else{
        await flushBeforeCharacterSwitch();
        UI.inLobby=true; UI.inHome=false; UI.sheetLoaded=false; UI.modal=null; UI.campDrawerOpen=false; syncBodyScrollLock(); CLOUD.viewingRemote=false; CLOUD.remoteCharId=''; CLOUD.openSheetArchiveState=null;
        CLOUD.confirmDelCloudId=null; CLOUD.confirmClearDice=false;
        D.open=false; CN.open=false; resetDiceToLobbyNeutral();
        applySessionTheme({allowSheetFallback:false});
        try{window.history.replaceState({},'',`${window.location.pathname}?lobby=1${cid!=='default'?`&camp=${encodeURIComponent(cid)}`:''}`);}catch(e){}
        initLiveDiceChannel(); renderAll(false); fetchLobbyList(true);
      }
      break;
    }
    case 'sidebar-new-campaign': {
      if(!CLOUD.isAdmin) break;
      closeMobileNav();
      cancelPendingSheetLoad();
      if(!UI.inLobby||UI.sheetLoaded){
        await flushBeforeCharacterSwitch();
        UI.inLobby=true; UI.inHome=false; UI.sheetLoaded=false; UI.modal=null; CLOUD.viewingRemote=false; CLOUD.remoteCharId=''; CLOUD.openSheetArchiveState=null;
        CLOUD.confirmDelCloudId=null; CLOUD.confirmClearDice=false;
        D.open=false; CN.open=false; resetDiceToLobbyNeutral();
        applySessionTheme({allowSheetFallback:false});
        try{window.history.replaceState({},'',`${window.location.pathname}?lobby=1`);}catch(e){}
        initLiveDiceChannel(); renderAll(false); fetchLobbyList(true);
      }
      CLOUD.campAction='new';
      CLOUD.galleryCollapsed=false;
      renderMain();
      setTimeout(()=>{const inp=$('inpCampaignName');if(inp)inp.focus();},40);
      break;
    }
    case 'sidebar-open-npc-lib': {
      if(!CLOUD.currentUser) break;
      closeMobileNav();
      cancelPendingSheetLoad();
      CLOUD.templatesOpen=true;
      UI.lobbyTab='npcs';
      UI.npcSubScope='library';
      UI.campDrawerOpen=false;
      syncBodyScrollLock();
      if(!UI.inLobby||UI.sheetLoaded){
        await flushBeforeCharacterSwitch();
        UI.inLobby=true; UI.inHome=false; UI.sheetLoaded=false; UI.modal=null; CLOUD.viewingRemote=false; CLOUD.remoteCharId=''; CLOUD.openSheetArchiveState=null;
        CLOUD.confirmDelCloudId=null; CLOUD.confirmClearDice=false;
        D.open=false; CN.open=false; resetDiceToLobbyNeutral();
        applySessionTheme({allowSheetFallback:false});
        try{window.history.replaceState({},'',`${window.location.pathname}?lobby=1&templates=1`);}catch(e){}
        initLiveDiceChannel(); renderAll(false); fetchLobbyList(true);
      }else{
        renderMain();
      }
      setTimeout(()=>{const g=document.querySelector('[data-templates-grid="1"]');if(g)g.scrollIntoView({behavior:'smooth',block:'start'});},80);
      break;
    }
    case 'set-lobby-tab': {
      const t=String(el.dataset.tab||'chars');
      UI.lobbyTab=['chars','npcs','notes','dice'].includes(t)?t:'chars';
      if(UI.lobbyTab==='notes') CLOUD.publicNotesOpen=true;
      if(UI.lobbyTab==='npcs') CLOUD.gmEnemiesOpen=true;
      renderMain();
      break;
    }
    case 'set-lobby-view-mode': {
      UI.lobbyViewMode=el.dataset.mode==='table'?'table':'cards';
      safeStorageSet('scherbensturm_lobby_view_mode',UI.lobbyViewMode);
      renderMain();
      break;
    }
    case 'set-npc-sub-scope': {
      UI.npcSubScope=el.dataset.scope==='library'?'library':'camp';
      if(UI.npcSubScope==='library') CLOUD.templatesOpen=true;
      else CLOUD.gmEnemiesOpen=true;
      renderMain();
      break;
    }
    case 'toggle-camp-drawer': {
      UI.campDrawerOpen=!UI.campDrawerOpen;
      if(!UI.campDrawerOpen) CLOUD.campAction='';
      syncBodyScrollLock();
      renderMain();
      break;
    }
    case 'close-camp-drawer': {
      UI.campDrawerOpen=false;
      CLOUD.campAction='';
      syncBodyScrollLock();
      renderMain();
      break;
    }
    case 'open-camp-sort': {
      if(!CLOUD.currentUser) break;
      UI.modal='campSort';
      renderModal();
      break;
    }
    case 'move-user-camp': {
      if(!CLOUD.currentUser) break;
      const cid=String(el.dataset.id||'').trim();
      const dir=toInt(el.dataset.dir,0);
      if(!cid||!dir) break;
      const camps=getAccessibleCampaigns(CLOUD.currentUser);
      const ids=camps.map(c=>c.id);
      const idx=ids.indexOf(cid);
      const targetIdx=idx+dir;
      if(idx<0||targetIdx<0||targetIdx>=ids.length) break;
      const [moved]=ids.splice(idx,1);
      ids.splice(targetIdx,0,moved);
      setUserCampaignOrder(ids,CLOUD.currentUser);
      renderSidebar(); renderMain(); renderModal();
      break;
    }
    case 'sort-user-camps-az': {
      if(!CLOUD.currentUser) break;
      const camps=getAccessibleCampaigns(CLOUD.currentUser).slice();
      camps.sort((a,b)=>{
        const la=a.id==='default'?(a.name||'Ohne Kampagne / Allgemein'):(a.name||'');
        const lb=b.id==='default'?(b.name||'Ohne Kampagne / Allgemein'):(b.name||'');
        return String(la).localeCompare(String(lb),'de');
      });
      setUserCampaignOrder(camps.map(c=>c.id),CLOUD.currentUser);
      renderSidebar(); renderMain(); renderModal();
      toast('🗺️ Kampagnen alphabetisch sortiert (nur deine Ansicht).');
      break;
    }
    case 'reset-user-camp-order': {
      if(!CLOUD.currentUser) break;
      resetUserCampaignOrder(CLOUD.currentUser);
      renderSidebar(); renderMain(); renderModal();
      toast('↺ Standard-Reihenfolge wiederhergestellt (nur deine Ansicht).');
      break;
    }
    case 'open-lobby':
      if(!CLOUD.currentUser) break;
      closeMobileNav();
      cancelPendingSheetLoad();
      await flushBeforeCharacterSwitch();
      UI.inLobby=true; UI.inHome=false; UI.sheetLoaded=false; UI.modal=null; UI.campDrawerOpen=false; UI.layoutEditMode=false; syncBodyScrollLock(); CLOUD.viewingRemote=false; CLOUD.remoteCharId=''; CLOUD.openSheetArchiveState=null;
      CLOUD.confirmDelCloudId=null; CLOUD.confirmClearDice=false; CLOUD.campAction='';
      D.open=false; CN.open=false; resetDiceToLobbyNeutral();
      applySessionTheme({allowSheetFallback:false});
      try{window.history.replaceState({},'',`${window.location.pathname}?lobby=1`);}catch(e){}
      initLiveDiceChannel(); renderAll(false); fetchLobbyList(true);
      toast('Charakterbogen geschlossen – du bist in der Lobby.');
      break;
    case 'open-local-sheet': {
      if(!CLOUD.currentUser) break;
      cancelPendingSheetLoad();
      await flushBeforeCharacterSwitch();
      CLOUD.viewingRemote=false; CLOUD.remoteCharId='';
      load();
      if(CLOUD.currentUser&&!S.owner) S.owner=CLOUD.currentUser;
      if(!S.campaignId) S.campaignId=CLOUD.activeCampaignId||'default';
      resetCloudSyncState({clearMeta:true,status:'saved'});
      UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null; UI.campDrawerOpen=false; syncBodyScrollLock(); exitLobbyNeutralDice();
      try{window.history.replaceState({},'',S.charId?`${window.location.pathname}?char=${encodeURIComponent(S.charId)}`:window.location.pathname);}catch(e){}
      renderAll(false);
      toast(`Lokaler Charakterbogen „${S.profile.name||'Charakter'}“ geöffnet.`);
      break;
    }
    case 'copy-char-link': {
      const id=el.dataset.id||'';
      const url=`${window.location.origin&&window.location.origin!=='null'?window.location.origin+window.location.pathname:''}?char=${encodeURIComponent(id)}`;
      if(navigator.clipboard) navigator.clipboard.writeText(url);
      toast('Direktlink zum Charakterbogen kopiert.');
      break;
    }
    case 'select-campaign-tab': {
      const cid=el.dataset.id||'default';
      setActiveCampaign(cid);
      CLOUD.campAction='';
      if(cid==='default'&&UI.lobbyTab==='notes') UI.lobbyTab='chars';
      if(UI.inLobby){renderHeader();renderMain();}
      if(LD.open) renderLiveDice();
      if(INI.open) renderInitiativeWindow();
      renderHeader();
      break;
    }
    case 'camp-new-open': {
      if(!CLOUD.isAdmin) break;
      CLOUD.campAction=CLOUD.campAction==='new'?'':'new';
      renderMain(); renderModal();
      if(CLOUD.campAction==='new') setTimeout(()=>{const inp=$('inpCampaignName');if(inp)inp.focus();},30);
      break;
    }
    case 'camp-new-save': {
      if(!CLOUD.isAdmin) break;
      const nm=($('inpCampaignName')?.value||'').trim();
      if(!nm){toast('⚠️ Bitte einen Namen für die neue Kampagne eingeben.');break;}
      const camps=getCampaigns();
      const newId='camp_'+uid();
      camps.push({id:newId,name:nm,allowedUsers:[],gmUsers:[],img:'',archived:false,archivedAt:'',archivedAtMs:0});
      CLOUD.registry.campaigns=normalizeCampaigns(camps);
      setActiveCampaign(newId);
      CLOUD.campAction='';
      syncCloudRegistry(true);
      renderMain(); renderModal();
      toast(`🗺️ Kampagne „${nm}“ erstellt!`);
      break;
    }
    case 'camp-rename-open': {
      if(!CLOUD.isAdmin) break;
      CLOUD.campAction=CLOUD.campAction==='rename'?'':'rename';
      renderMain(); renderModal();
      if(CLOUD.campAction==='rename') setTimeout(()=>{const inp=$('inpCampaignName');if(inp){inp.focus();inp.select();}},30);
      break;
    }
    case 'camp-rename-save': {
      if(!CLOUD.isAdmin) break;
      const nm=($('inpCampaignName')?.value||'').trim();
      if(!nm){toast('⚠️ Kampagnenname darf nicht leer sein.');break;}
      const camps=getCampaigns();
      const target=camps.find(c=>c.id===CLOUD.activeCampaignId);
      if(target){
        target.name=nm;
        CLOUD.registry.campaigns=normalizeCampaigns(camps);
        CLOUD.campAction='';
        syncCloudRegistry(true);
        renderMain(); renderModal();
        toast(`✏️ Kampagne in „${nm}“ umbenannt!`);
      }
      break;
    }
    case 'camp-archive-ask': {
      if(!CLOUD.isAdmin||CLOUD.activeCampaignId==='default') break;
      CLOUD.campAction='archive';
      renderMain();
      break;
    }
    case 'camp-archive-confirm': {
      if(!CLOUD.isAdmin||CLOUD.activeCampaignId==='default') break;
      UI.campDrawerOpen=false; syncBodyScrollLock();
      archiveCampaignById(CLOUD.activeCampaignId);
      break;
    }
    case 'camp-delete-ask': {
      if(!CLOUD.isAdmin||CLOUD.activeCampaignId==='default') break;
      CLOUD.campAction='delete';
      renderMain();
      break;
    }
    case 'camp-delete-confirm': {
      if(!CLOUD.isAdmin||CLOUD.activeCampaignId==='default') break;
      UI.campDrawerOpen=false; syncBodyScrollLock();
      deleteCampaignById(CLOUD.activeCampaignId);
      break;
    }
    case 'camp-action-cancel': {
      CLOUD.campAction='';
      renderMain(); renderModal();
      break;
    }
    case 'admin-camp-archive-ask': {
      if(!CLOUD.isAdmin) break;
      const cid=String(el.dataset.id||'').trim();
      if(!cid||cid==='default') break;
      CLOUD.confirmArchCampId=cid;
      CLOUD.confirmDelCampId=null;
      renderModal();
      break;
    }
    case 'admin-camp-archive-confirm': {
      if(!CLOUD.isAdmin) break;
      archiveCampaignById(el.dataset.id||'');
      break;
    }
    case 'admin-camp-restore': {
      if(!CLOUD.isAdmin) break;
      restoreCampaignById(el.dataset.id||'');
      break;
    }
    case 'admin-camp-delete-ask': {
      if(!CLOUD.isAdmin) break;
      const cid=String(el.dataset.id||'').trim();
      if(!cid||cid==='default') break;
      CLOUD.confirmDelCampId=cid;
      CLOUD.confirmArchCampId=null;
      renderModal();
      break;
    }
    case 'admin-camp-delete-confirm': {
      if(!CLOUD.isAdmin) break;
      deleteCampaignById(el.dataset.id||'');
      break;
    }
    case 'admin-camp-action-cancel': {
      CLOUD.confirmArchCampId=null;
      CLOUD.confirmDelCampId=null;
      renderModal();
      break;
    }
    case 'camp-add-user-btn': {
      if(!canManageCampaign(CLOUD.activeCampaignId)) break;
      const inp=$('inpCampAddUser');
      addCampaignAllowedUser(inp?inp.value:'');
      break;
    }
    case 'camp-rm-user': {
      if(!canManageCampaign(CLOUD.activeCampaignId)) break;
      removeCampaignAllowedUser(el.dataset.user||'');
      break;
    }
    case 'admin-toggle-gm': toggleGlobalGMTag(el.dataset.user); break;
    case 'camp-add-gm-btn': {const s=$('selCampAddGM'); if(s&&s.value) addCampaignMainGM(s.value);} break;
    case 'camp-rm-gm': removeCampaignMainGM(el.dataset.user); break;
    case 'kick-char-camp': kickCharFromCampaign(el.dataset.id); break;
    case 'dup-char-sheet': duplicateCharacterSheet(el.dataset.id); break;
    case 'export-cloud-char': exportCloudCharacterJson(el.dataset.id); break;
    case 'toggle-lobby-dice-collapse': CLOUD.diceCollapsed=!CLOUD.diceCollapsed; updateLobbyLiveDiceDOM(); break;
    case 'reset-lobby-dice-h': CLOUD.lobbyDiceH=340; safeStorageSet('scherbensturm_lobby_dice_h','340'); updateLobbyLiveDiceDOM(); break;
    case 'toggle-lobby-gallery-collapse': CLOUD.galleryCollapsed=!CLOUD.galleryCollapsed; safeStorageSet('scherbensturm_lobby_gallery_collapsed',CLOUD.galleryCollapsed?'1':'0'); renderMain(); break;
    case 'toggle-gm-enemies-open': CLOUD.gmEnemiesOpen=!CLOUD.gmEnemiesOpen; safeStorageSet('scherbensturm_lobby_gm_enemies_open',CLOUD.gmEnemiesOpen?'1':'0'); renderMain(); break;
    case 'set-gm-enemy-tab': CLOUD.gmEnemyTab=(el.dataset.tab==='archived'?'archived':'active'); renderMain(); break;
    case 'toggle-lobby-templates-open': CLOUD.templatesOpen=!CLOUD.templatesOpen; safeStorageSet('scherbensturm_lobby_templates_open',CLOUD.templatesOpen?'1':'0'); renderMain(); break;
    case 'set-template-filter': CLOUD.templateFilter=el.dataset.filter||'all'; renderMain(); break;
    case 'open-new-template': {
      if(!CLOUD.currentUser&&!CLOUD.isAdmin){toast('Bitte melde dich zuerst an, um NSC-Vorlagen zu erstellen.');break;}
      const reqCamp=String(el.dataset.camp||'').trim();
      const sameTarget=CLOUD.newTemplateOpen&&CLOUD.newTemplateAsEnemyCampId===reqCamp;
      if(sameTarget){
        CLOUD.newTemplateOpen=false;
        CLOUD.newTemplateAsEnemyCampId='';
        CLOUD.newTemplateStance='';
      }else{
        CLOUD.newTemplateOpen=true;
        CLOUD.newTemplateStance='';
        CLOUD.newTemplateAsEnemyCampId=(reqCamp&&reqCamp!=='default'&&canManageCampaign(reqCamp))?reqCamp:'';
        UI.lobbyTab='npcs';
        if(CLOUD.newTemplateAsEnemyCampId){ CLOUD.gmEnemiesOpen=true; UI.npcSubScope='camp'; }
        else { CLOUD.templatesOpen=true; UI.npcSubScope='library'; }
      }
      renderMain();
      if(CLOUD.newTemplateOpen) setTimeout(()=>$('inpNewTplName')?.focus(),40);
      break;
    }
    case 'create-template-cancel': {
      CLOUD.newTemplateOpen=false;
      CLOUD.newTemplateAsEnemyCampId='';
      CLOUD.newTemplateStance='';
      renderMain();
      break;
    }
    case 'create-template-confirm': {
      const nm=($('inpNewTplName')?.value??CLOUD.newTemplateName??'').trim();
      const anc=($('inpNewTplAncestry')?.value??CLOUD.newTemplateAncestry??'').trim();
      const con=($('inpNewTplConcept')?.value??CLOUD.newTemplateConcept??'').trim();
      const cat=($('inpNewTplCategory')?.value??CLOUD.newTemplateCategory??'').trim();
      const stance=String($('selNewTplStance')?.value??CLOUD.newTemplateStance??'').trim();
      createNewEnemyOrTemplate({name:nm,ancestry:anc,concept:con,category:cat,stance,asEnemyCampId:CLOUD.newTemplateAsEnemyCampId||''});
      break;
    }
    case 'toggle-enemy-active': {
      const cid=el.dataset.id||'';
      const pref=(CLOUD.activeCampaignId&&CLOUD.activeCampaignId!=='default'&&canManageCampaign(CLOUD.activeCampaignId))?CLOUD.activeCampaignId:'';
      if(cid) toggleEnemyActiveStatus(cid,pref);
      break;
    }
    case 'toggle-enemy-dice-vis': {
      const cid=el.dataset.id||'';
      const cmp=el.dataset.camp||CLOUD.activeCampaignId||'';
      if(cid&&cmp) toggleEnemyDiceVisibility(cid,cmp);
      break;
    }
    case 'hide-all-camp-enemies-dice': {
      const cmp=el.dataset.camp||CLOUD.activeCampaignId||'';
      if(cmp) hideAllEnemiesInCampaignDice(cmp);
      break;
    }
    case 'toggle-enemy-archive': {
      const cid=el.dataset.id||'';
      if(cid) toggleEnemyArchived(cid);
      break;
    }
    case 'clone-enemy-camp': {
      const cid=el.dataset.id||'';
      const cmp=el.dataset.camp||'';
      if(cid) cloneEnemyToCampaign(cid,cmp);
      break;
    }
    case 'open-enemy-camp-picker': openEnemyCampaignPicker(el,el.dataset.id); break;
    case 'open-gm-template-add-picker': openGmTemplateAddPicker(el,el.dataset.camp||CLOUD.activeCampaignId); break;
    case 'open-lobby-enemy-menu': openLobbyEnemyMenu(el,el.dataset.id,el.dataset.camp||''); break;
    case 'edit-enemy-category': {
      const cid=String(el.dataset.id||(isEnemySheet(S)?S.charId:'')).trim();
      if(!cid||!canManageEnemySheet(cid)){toast('Keine Berechtigung, Haltung oder Kategorie zu ändern.');break;}
      UI.editEnemyCatId=cid;
      UI.editEnemyStance=getEnemyMeta(cid).stance||'';
      UI.modal='editEnemyCategory';
      renderModal();
      break;
    }
    case 'pick-enemy-stance': {
      const st=String(el.dataset.stance||'');
      UI.editEnemyStance=['ally','neutral','hostile'].includes(st)?st:'';
      document.querySelectorAll('[data-action="pick-enemy-stance"]').forEach(btn=>{
        const isOn=String(btn.dataset.stance||'')===UI.editEnemyStance;
        btn.classList.toggle('is-active',isOn);
        btn.setAttribute('aria-pressed',isOn?'true':'false');
      });
      break;
    }
    case 'pick-enemy-cat-preset': {
      const inp=$('inpEditEnemyCat');
      if(inp){inp.value=el.dataset.val||'';inp.focus();}
      break;
    }
    case 'save-enemy-category': {
      const cid=String(UI.editEnemyCatId||'').trim();
      const val=String($('inpEditEnemyCat')?.value||'').trim();
      if(cid){
        updateEnemyCategory(cid,val,UI.editEnemyStance||'').then(ok=>{
          if(ok){
            UI.modal=null; UI.editEnemyCatId=''; UI.editEnemyStance='';
            renderModal();
            if(UI.inLobby) renderMain();
            else renderHeader();
          }
        });
      }
      break;
    }
    case 'select-enemy-folder': {
      const sc=String(el.dataset.scope||'__templates__').trim()||'__templates__';
      const fid=String(el.dataset.fid||'');
      if(!CLOUD.gmEnemyFolderByCamp||typeof CLOUD.gmEnemyFolderByCamp!=='object') CLOUD.gmEnemyFolderByCamp={};
      CLOUD.gmEnemyFolderByCamp[sc]=fid;
      if(sc==='__templates__') refreshTemplatesGridDOM();
      else refreshGmEnemiesGridDOM();
      break;
    }
    case 'open-create-enemy-folder': {
      const sc=String(el.dataset.scope||'__templates__').trim()||'__templates__';
      if(!CLOUD.enemyFolderCreateOpen||typeof CLOUD.enemyFolderCreateOpen!=='object') CLOUD.enemyFolderCreateOpen={};
      CLOUD.enemyFolderRenameId=''; CLOUD.enemyFolderDelAskId='';
      CLOUD.enemyFolderCreateOpen[sc]=true;
      if(sc==='__templates__') refreshTemplatesGridDOM();
      else refreshGmEnemiesGridDOM();
      setTimeout(()=>document.querySelector(`[data-enemy-folder-new-inp="${CSS.escape?CSS.escape(sc):sc}"]`)?.focus(),20);
      break;
    }
    case 'create-enemy-folder-confirm': {
      const sc=String(el.dataset.scope||'__templates__').trim()||'__templates__';
      const moveCid=String(el.dataset.moveCid||'').trim();
      const inp=document.querySelector(`[data-enemy-folder-new-inp="${CSS.escape?CSS.escape(sc):sc}"]`);
      const name=String(inp?.value||'').trim();
      if(!name){toast('Bitte einen Ordnernamen eingeben.');inp?.focus();break;}
      if(CLOUD.enemyFolderCreateOpen) delete CLOUD.enemyFolderCreateOpen[sc];
      createEnemyFolder(sc,name).then(async f=>{
        if(f&&moveCid) await moveEnemyToFolder(moveCid,sc,f.id);
        if(UI.inLobby){
          if(sc==='__templates__') refreshTemplatesGridDOM();
          else refreshGmEnemiesGridDOM();
        }
      });
      break;
    }
    case 'ask-rename-enemy-folder': {
      const fid=String(el.dataset.fid||'').trim();
      CLOUD.enemyFolderRenameId=fid; CLOUD.enemyFolderDelAskId='';
      if(UI.inLobby){refreshGmEnemiesGridDOM();refreshTemplatesGridDOM();}
      setTimeout(()=>{const inp=document.querySelector(`[data-enemy-folder-rename-inp="${CSS.escape?CSS.escape(fid):fid}"]`);if(inp){inp.focus();inp.select();}},20);
      break;
    }
    case 'save-enemy-folder-rename': {
      const fid=String(el.dataset.fid||'').trim();
      const inp=document.querySelector(`[data-enemy-folder-rename-inp="${CSS.escape?CSS.escape(fid):fid}"]`);
      const name=String(inp?.value||'').trim();
      if(!name){toast('Bitte einen Ordnernamen eingeben.');inp?.focus();break;}
      CLOUD.enemyFolderRenameId='';
      renameEnemyFolder(fid,name).then(()=>{
        if(UI.inLobby){refreshGmEnemiesGridDOM();refreshTemplatesGridDOM();}
      });
      break;
    }
    case 'ask-del-enemy-folder': {
      CLOUD.enemyFolderDelAskId=String(el.dataset.fid||'').trim();
      CLOUD.enemyFolderRenameId='';
      if(UI.inLobby){refreshGmEnemiesGridDOM();refreshTemplatesGridDOM();}
      break;
    }
    case 'confirm-del-enemy-folder': {
      const fid=String(el.dataset.fid||'').trim();
      CLOUD.enemyFolderDelAskId='';
      deleteEnemyFolder(fid).then(()=>{
        if(UI.inLobby){refreshGmEnemiesGridDOM();refreshTemplatesGridDOM();}
      });
      break;
    }
    case 'cancel-enemy-folder-edit': {
      const sc=String(el.dataset.scope||'').trim();
      CLOUD.enemyFolderRenameId=''; CLOUD.enemyFolderDelAskId='';
      if(CLOUD.enemyFolderCreateOpen){
        if(sc) delete CLOUD.enemyFolderCreateOpen[sc];
        else CLOUD.enemyFolderCreateOpen={};
      }
      if(UI.inLobby){refreshGmEnemiesGridDOM();refreshTemplatesGridDOM();}
      break;
    }
    case 'lobby-open-dice': openDockTool('dice'); break;
    case 'lobby-quick-roll': ensureLobbyNeutralDiceOnOpen(); syncDiceFromSheet(); executeDiceRoll(); break;
    case 'toggle-dice-toast': CLOUD.diceToast=!CLOUD.diceToast; safeStorageSet('scherbensturm_dice_toast',CLOUD.diceToast?'1':'0'); updateLobbyLiveDiceDOM(); toast(CLOUD.diceToast?'🔔 Live-Wurf-Popups aktiviert':'🔕 Live-Wurf-Popups stummgeschaltet'); break;
    case 'lobby-sync-dice': if(!CLOUD.currentUser) break; initLiveDiceChannel(); syncCloudRegistry(false); toast('🔄 Live-Würfelfenster synchronisiert'); break;
    case 'ask-clear-lobby-dice': if(!canClearLiveDice()){toast('🔒 Nur der Admin oder ein Spielleiter dieser Kampagne kann den Live-Würfellog leeren.');return;} CLOUD.confirmClearDice=true; updateLobbyLiveDiceDOM(); break;
    case 'cancel-clear-lobby-dice': CLOUD.confirmClearDice=false; updateLobbyLiveDiceDOM(); break;
    case 'confirm-clear-lobby-dice': if(!canClearLiveDice()){CLOUD.confirmClearDice=false;updateLobbyLiveDiceDOM();toast('🔒 Nur der Admin oder ein Spielleiter dieser Kampagne kann den Live-Würfellog leeren.');return;} clearLiveDiceFeed(); break;
    case 'toggle-lobby-filter':
      CLOUD.filterMine=el.dataset.mine!==undefined?(el.dataset.mine==='1'):!CLOUD.filterMine;
      if(UI.inLobby) renderMain();
      renderModal();
      break;
    case 'lobby-new-sheet': {
      if(!CLOUD.currentUser){toast('Charaktererstellung ist nur für angemeldete Spieler-Accounts möglich.');break;}
      CLOUD.newCharOpen=!CLOUD.newCharOpen;
      if(!CLOUD.newCharOpen){
        resetNewCharDraft();
      }else{
        const allowed=getCreatableCampaigns(CLOUD.currentUser);
        CLOUD.newCharCampId=allowed.some(x=>x.id===CLOUD.activeCampaignId)?CLOUD.activeCampaignId:'default';
      }
      renderMain(); renderModal();
      if(CLOUD.newCharOpen&&CLOUD.newCharMode!=='import') setTimeout(()=>($('inpNewCharName')||$('inpHomeCharName'))?.focus(),40);
      break;
    }
    case 'new-char-mode': {
      const nextMode=el.dataset.mode==='import'?'import':'blank';
      CLOUD.newCharMode=nextMode;
      CLOUD.newCharImportError='';
      renderMain();
      if(nextMode==='blank') setTimeout(()=>($('inpNewCharName')||$('inpHomeCharName'))?.focus(),40);
      break;
    }
    case 'new-char-pick-json': {
      if(!CLOUD.currentUser){toast('Charaktererstellung ist nur für angemeldete Spieler-Accounts möglich.');break;}
      CLOUD.newCharMode='import';
      const inp=$('fileNewCharImport');
      if(inp){inp.dataset.append='0';inp.click();}
      break;
    }
    case 'new-char-add-json': {
      if(!CLOUD.currentUser){toast('Charaktererstellung ist nur für angemeldete Spieler-Accounts möglich.');break;}
      CLOUD.newCharMode='import';
      const inp=$('fileNewCharImport');
      if(inp){inp.dataset.append='1';inp.click();}
      break;
    }
    case 'new-char-remove-item': {
      const remId=String(el.dataset.id||'');
      const cur=getNewCharImportItems().filter(it=>it&&it.id!==remId);
      CLOUD.newCharImportItems=cur;
      CLOUD.newCharImportError='';
      if(!cur.length) CLOUD.newCharName='';
      syncNewCharImportLegacyFields();
      renderMain();
      break;
    }
    case 'new-char-clear-json': {
      CLOUD.newCharImportItems=[];
      CLOUD.newCharImportData=null;
      CLOUD.newCharImportFileName='';
      CLOUD.newCharImportPreview=null;
      CLOUD.newCharImportError='';
      CLOUD.newCharName='';
      renderMain();
      break;
    }
    case 'create-user-char-cancel': {
      CLOUD.newCharOpen=false;
      resetNewCharDraft();
      renderMain(); renderModal();
      break;
    }
    case 'create-user-char-confirm': {
      const openAfter=el.dataset.open!=='0';
      const cmp=$('selNewCharCamp')?.value||CLOUD.newCharCampId||CLOUD.activeCampaignId||'default';
      if(CLOUD.newCharMode==='import'){
        const items=getNewCharImportItems();
        if(!items.length){toast('Bitte zuerst mindestens eine Charakter-Datei (.json) auswählen.');break;}
        if(items.length===1){
          const nm=($('inpNewCharName')?.value??CLOUD.newCharName??items[0].name??items[0].preview?.name??'').trim();
          items[0].name=nm;
        }
        importMultipleUserCharacters(items,{campaignId:cmp,private:false,openAfter});
        break;
      }
      const nm=($('inpNewCharName')?.value??CLOUD.newCharName??'').trim();
      const anc=($('inpNewCharAncestry')?.value??CLOUD.newCharAncestry??'').trim();
      const con=($('inpNewCharConcept')?.value??CLOUD.newCharConcept??'').trim();
      createNewUserCharacter({name:nm,ancestry:anc,concept:con,campaignId:cmp,private:false,openAfter}).then(ok=>{
        if(ok&&!openAfter) setTimeout(()=>$('inpNewCharName')?.focus(),40);
      });
      break;
    }
    case 'open-home':
      closeMobileNav();
      cancelPendingSheetLoad();
      await flushBeforeCharacterSwitch();
      UI.inHome=true; UI.inLobby=false; UI.sheetLoaded=false; UI.modal=null; UI.campDrawerOpen=false; UI.layoutEditMode=false; syncBodyScrollLock(); CLOUD.viewingRemote=false; CLOUD.remoteCharId=''; CLOUD.confirmDelCloudId=null; CLOUD.openSheetArchiveState=null;
      D.open=false; CN.open=false; resetDiceToLobbyNeutral();
      applySessionTheme({allowSheetFallback:false});
      try{window.history.replaceState({},'',`${window.location.pathname}?home=1`);}catch(e){}
      renderAll(false); if(CLOUD.currentUser) fetchLobbyList(true);
      break;
    case 'open-account-stats':
    case 'open-settings': if(!CLOUD.currentUser) break; closeMobileNav(); S.appearance.editScope=(UI.inLobby||UI.inHome||CLOUD.viewingRemote)?'lobby':S.activeTab; UI.modal='settings'; UI.confirmNew=false; syncPalDraftFromSlot(); applyTheme(); renderModal(); break;
    case 'create-home-char': {
      CLOUD.openSheetArchiveState=null;
      const openAfter=el.dataset.open!=='0';
      if(CLOUD.newCharMode==='import'){
        const items=getNewCharImportItems();
        if(!items.length){toast('Bitte zuerst mindestens eine Charakter-Datei (.json) auswählen.');break;}
        if(items.length===1){
          const nm=($('inpHomeCharName')?.value??CLOUD.newCharName??items[0].name??items[0].preview?.name??'').trim();
          items[0].name=nm;
        }
        importMultipleUserCharacters(items,{campaignId:'default',private:true,openAfter});
        break;
      }
      const nm=($('inpHomeCharName')?.value??CLOUD.newCharName??'').trim();
      const anc=($('inpHomeCharAnc')?.value??CLOUD.newCharAncestry??'').trim();
      const con=($('inpHomeCharCon')?.value??CLOUD.newCharConcept??'').trim();
      if(!nm){toast('Bitte einen Namen eingeben.');break;}
      createNewUserCharacter({name:nm,ancestry:anc,concept:con,campaignId:'default',private:true,openAfter}).then(ok=>{
        if(ok&&!openAfter) setTimeout(()=>$('inpHomeCharName')?.focus(),40);
      });
      break;
    }
    case 'home-char-del-ask':
      CLOUD.confirmDelCloudId=el.dataset.id||null;
      renderMain();
      break;
    case 'home-char-del-cancel':
      CLOUD.confirmDelCloudId=null;
      renderMain();
      break;
    case 'home-char-move': moveOwnChar(el.dataset.id, toInt(el.dataset.dir, 0)); break;
    case 'toggle-char-lobby': toggleCharLobby(el.dataset.id); break;
    case 'toggle-char-stats': toggleCharStats(el.dataset.id); break;
    case 'reset-play': if(takeStatConfirm('reset-play','','')){resetPlayTime(); renderModal();} break;
    case 'reset-char-stat': if(takeStatConfirm('reset-char-stat', el.dataset.id, el.dataset.key)){resetCharStats(el.dataset.id, el.dataset.key); renderModal();} break;
    case 'reset-char-all': if(takeStatConfirm('reset-char-all', el.dataset.id, '')){resetCharStats(el.dataset.id); renderModal();} break;
    case 'reset-all-account-stats': if(takeStatConfirm('reset-all-account-stats','','')){resetAllOwnStats(); renderModal();} break;
    case 'export-own-account': exportOwnAccount(); break;
    case 'user-register': performUserRegister(); break;
    case 'auth-mode-login': {
      UI.authMode='login';
      UI.mfaPendingUser=''; UI.mfaUseBackup=false;
      clearLobbyAuthError();
      renderMain();
      setTimeout(()=>$('inpLobbyUser')?.focus(),20);
      break;
    }
    case 'auth-mode-register': {
      UI.authMode='register';
      UI.mfaPendingUser=''; UI.mfaUseBackup=false;
      clearLobbyAuthError();
      renderMain();
      setTimeout(()=>$('inpLobbyUser')?.focus(),20);
      break;
    }
    case 'auth-mfa-toggle-backup': {
      UI.mfaUseBackup=!UI.mfaUseBackup;
      clearLobbyAuthError();
      renderMain();
      setTimeout(()=>$('inpLobbyMfaCode')?.focus(),20);
      break;
    }
    case 'auth-mfa-back': {
      UI.mfaPendingUser='';
      UI.mfaUseBackup=false;
      clearLobbyAuthError();
      await authLogout(false);
      renderMain();
      setTimeout(()=>$('inpLobbyUser')?.focus(),20);
      break;
    }
    case 'open-emergency-recovery': {
      UI.recoveryError='';
      UI.recoveryWarning='';
      UI.modal='emergencyRecovery';
      renderModal(false,true);
      setTimeout(()=>$('inpRecoveryCode')?.focus(),30);
      break;
    }
    case 'dismiss-lobby-auth-err': clearLobbyAuthError(); break;
    case 'toggle-pass-vis': {
      const targetId=String(el.dataset.target||'').trim();
      const inp=targetId?$(targetId):null;
      if(!inp) break;
      const show=inp.type==='password';
      inp.type=show?'text':'password';
      el.setAttribute('aria-pressed',show?'true':'false');
      el.setAttribute('aria-label',show?'Passwort verbergen':'Passwort im Klartext anzeigen');
      el.innerHTML=icon(show?'eyeOff':'eye','w-4 h-4');
      break;
    }
    case 'user-logout':
    case 'admin-logout':
    case 'user-logout-all': {
      const allDev=act==='user-logout-all';
      closeMobileNav();
      cancelPendingSheetLoad();
      flushThemePrefsSync();
      await authLogout(allDev);
      clearClientCloudSession({ clearStorage: true, expired: false });
      resetWikiCacheOnLogout();
      toast(allDev?'Auf allen Geräten abgemeldet':'Abgemeldet');
      break;
    }
    case 'open-admin-panel':
    case 'admin-return-panel': {
      if(!CLOUD.currentUser) break;
      if(act==='admin-return-panel'&&UI.modal==='userProfile'&&UI.totpUi?.step==='backupCodes'&&!UI.totpUi.backupSavedAck){
        toast('Bitte bestätige zuerst per Häkchen, dass du deine 8 Backup-Codes gespeichert hast.');
        break;
      }
      closeMobileNav();
      UI.adminReturnModal='';
      UI.profileUser='';
      UI.adminResetPwResult=null;
      UI.adminSecurityError='';
      UI.adminBackupError='';
      UI.adminBackupInfo='';
      UI.adminRecoveryError='';
      UI.adminRecoveryInfo='';
      UI.adminSnapshotsError='';
      UI.adminSnapshotsInfo='';
      UI.adminConfirmRestoreSnapId='';
      UI.confirmResetAllIcons=false;
      UI.confirmReset2faUser='';
      UI.adminRelayInfo='';
      UI.adminRelayError='';
      CLOUD.confirmAdminTrashCharId=null;
      resetTotpUi();
      UI.modal='adminPanel';
      applyTheme();
      renderModal(false,true);
      if(CLOUD.isAdmin){
        fetchLobbyList(true);
        fetchArchivedCharacters(true);
        fetchTrashedCharacters(true);
        (async()=>{
          if(UI.adminRecoveryBusy) return;
          UI.adminRecoveryBusy=true;
          try{
            const res=await scanOrphanedCampaignsCloud();
            if(res?.ok){
              UI.adminRecoveryScanned=true;
              UI.adminRecoveryOrphans=res.orphans||[];
              UI.adminRecoveryMismatchedChars=res.mismatchedCharCount||0;
              UI.adminRecoveryMismatchedEnemies=res.mismatchedEnemyCount||0;
              UI.adminRecoveryEmptyGm=Boolean(res.emptyGmUsers);
              const nextNames={...(UI.adminRecoveryNames||{})};
              (res.orphans||[]).forEach(o=>{ if(o?.id&&nextNames[o.id]===undefined) nextNames[o.id]=o.suggestedName||''; });
              UI.adminRecoveryNames=nextNames;
            }
          }finally{
            UI.adminRecoveryBusy=false;
            if(UI.modal==='adminPanel') renderModal();
          }
        })();
        (async()=>{
          if(UI.adminSnapshotsBusy) return;
          UI.adminSnapshotsBusy=true;
          try{
            const res=await listRegistrySnapshotsCloud();
            if(res?.ok){
              UI.adminSnapshotsLoaded=true;
              UI.adminSnapshots=res.snapshots||[];
              UI.adminSnapshotsMax=res.maxSnapshots||10;
            }
          }finally{
            UI.adminSnapshotsBusy=false;
            if(UI.modal==='adminPanel') renderModal();
          }
        })();
      }
      break;
    }
    case 'admin-scan-orphans': {
      if(!CLOUD.isAdmin||UI.adminRecoveryBusy) break;
      UI.adminRecoveryBusy=true;
      UI.adminRecoveryError='';
      UI.adminRecoveryInfo='';
      renderModal();
      try{
        const res=await scanOrphanedCampaignsCloud();
        if(!res?.ok){
          UI.adminRecoveryError=res?.error||'Scan fehlgeschlagen.';
          toast(UI.adminRecoveryError);
        }else{
          UI.adminRecoveryScanned=true;
          UI.adminRecoveryOrphans=res.orphans||[];
          UI.adminRecoveryMismatchedChars=res.mismatchedCharCount||0;
          UI.adminRecoveryMismatchedEnemies=res.mismatchedEnemyCount||0;
          UI.adminRecoveryEmptyGm=Boolean(res.emptyGmUsers);
          const nextNames={...(UI.adminRecoveryNames||{})};
          (res.orphans||[]).forEach(o=>{ if(o?.id&&!String(nextNames[o.id]||'').trim()) nextNames[o.id]=o.suggestedName||''; });
          UI.adminRecoveryNames=nextNames;
          if(!res.orphans.length&&!res.mismatchedCharCount&&!res.mismatchedEnemyCount){
            UI.adminRecoveryInfo='Keine fehlenden Kampagnen oder Abweichungen gefunden – alles ist synchron.';
          }
        }
      }finally{
        UI.adminRecoveryBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'admin-recover-orphans': {
      if(!CLOUD.isAdmin||UI.adminRecoveryBusy) break;
      UI.adminRecoveryBusy=true;
      UI.adminRecoveryError='';
      UI.adminRecoveryInfo='';
      renderModal();
      try{
        const names={...(UI.adminRecoveryNames||{})};
        document.querySelectorAll('[data-recovery-camp-name]').forEach(inp=>{
          const cid=String(inp.dataset.recoveryCampName||'').trim();
          if(cid) names[cid]=String(inp.value||'').trim();
        });
        const res=await recoverOrphanedCampaignsCloud({ names, restoreGmUser:true });
        if(!res?.ok){
          UI.adminRecoveryError=res?.error||'Wiederherstellung fehlgeschlagen.';
          toast(UI.adminRecoveryError);
        }else{
          const nCamps=(res.restoredCampaigns||[]).length;
          const nMaps=(res.restoredCampaigns||[]).reduce((sum,c)=>sum+(c.mapCount||0),0);
          UI.adminRecoveryOrphans=[];
          UI.adminRecoveryNames={};
          UI.adminRecoveryMismatchedChars=0;
          UI.adminRecoveryMismatchedEnemies=0;
          UI.adminRecoveryEmptyGm=false;
          UI.adminRecoveryScanned=true;
          UI.adminRecoveryInfo=`Wiederhergestellt: ${nCamps} ${nCamps===1?'Kampagne':'Kampagnen'}${nMaps?` (${nMaps} ${nMaps===1?'Karte':'Karten'} verknüpft)`:''}, ${res.restoredCharLinks||0} Charakter- und ${res.restoredEnemyLinks||0} NSC-Zuordnungen.`;
          renderHeader();
          renderMain();
          toast(`✅ ${UI.adminRecoveryInfo}`);
          listRegistrySnapshotsCloud().then(sr=>{
            if(sr?.ok){
              UI.adminSnapshotsLoaded=true;
              UI.adminSnapshots=sr.snapshots||[];
              UI.adminSnapshotsMax=sr.maxSnapshots||10;
              if(UI.modal==='adminPanel') renderModal();
            }
          });
        }
      }finally{
        UI.adminRecoveryBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'admin-refresh-snapshots': {
      if(!CLOUD.isAdmin||UI.adminSnapshotsBusy) break;
      UI.adminSnapshotsBusy=true;
      UI.adminSnapshotsError='';
      UI.adminSnapshotsInfo='';
      UI.adminConfirmRestoreSnapId='';
      renderModal();
      try{
        const res=await listRegistrySnapshotsCloud();
        if(!res?.ok){
          UI.adminSnapshotsError=res?.error||'Snapshots konnten nicht geladen werden.';
          toast(UI.adminSnapshotsError);
        }else{
          UI.adminSnapshotsLoaded=true;
          UI.adminSnapshots=res.snapshots||[];
          UI.adminSnapshotsMax=res.maxSnapshots||10;
        }
      }finally{
        UI.adminSnapshotsBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'admin-create-snapshot': {
      if(!CLOUD.isAdmin||UI.adminSnapshotsBusy) break;
      UI.adminSnapshotsBusy=true;
      UI.adminSnapshotsError='';
      UI.adminSnapshotsInfo='';
      UI.adminConfirmRestoreSnapId='';
      renderModal();
      try{
        const res=await createRegistrySnapshotCloud();
        if(!res?.ok){
          UI.adminSnapshotsError=res?.error||'Snapshot konnte nicht erstellt werden.';
          toast(UI.adminSnapshotsError);
        }else{
          UI.adminSnapshotsLoaded=true;
          UI.adminSnapshots=res.snapshots||[];
          UI.adminSnapshotsMax=res.maxSnapshots||10;
          UI.adminSnapshotsInfo=`Snapshot gespeichert (${res.snapshot?.createdAt||'jetzt'}).`;
          toast(`✅ ${UI.adminSnapshotsInfo}`);
        }
      }finally{
        UI.adminSnapshotsBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'admin-restore-snapshot-ask': {
      if(!CLOUD.isAdmin||UI.adminSnapshotsBusy) break;
      UI.adminConfirmRestoreSnapId=String(el.dataset.id||'').trim();
      UI.adminSnapshotsError='';
      UI.adminSnapshotsInfo='';
      renderModal();
      break;
    }
    case 'admin-restore-snapshot-cancel': {
      if(!CLOUD.isAdmin) break;
      UI.adminConfirmRestoreSnapId='';
      renderModal();
      break;
    }
    case 'admin-restore-snapshot-confirm': {
      if(!CLOUD.isAdmin||UI.adminSnapshotsBusy) break;
      const snapId=String(el.dataset.id||UI.adminConfirmRestoreSnapId||'').trim();
      if(!snapId) break;
      UI.adminSnapshotsBusy=true;
      UI.adminSnapshotsError='';
      UI.adminSnapshotsInfo='';
      UI.adminConfirmRestoreSnapId='';
      renderModal();
      try{
        const res=await restoreRegistrySnapshotCloud(snapId,{ syncSheets:true });
        if(!res?.ok){
          UI.adminSnapshotsError=res?.error||'Snapshot-Wiederherstellung fehlgeschlagen.';
          toast(UI.adminSnapshotsError);
        }else{
          UI.adminSnapshotsLoaded=true;
          UI.adminSnapshots=res.snapshots||[];
          UI.adminSnapshotsMax=res.maxSnapshots||10;
          const tsLbl=res.restoredFrom?.createdAt||'gewählter Stand';
          const syncTxt=res.syncedSheets?` · ${res.syncedSheets} ${res.syncedSheets===1?'Bogen':'Bögen'} abgeglichen`:'';
          UI.adminSnapshotsInfo=`Registry auf Snapshot vom ${tsLbl} zurückgesetzt${syncTxt} (vorheriger Stand wurde automatisch gesichert).`;
          renderHeader();
          renderMain();
          toast(`✅ ${UI.adminSnapshotsInfo}`);
        }
      }finally{
        UI.adminSnapshotsBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'admin-download-backup': {
      if(!CLOUD.isAdmin||UI.adminBackupBusy) break;
      UI.adminBackupBusy=true;
      UI.adminBackupError='';
      UI.adminBackupInfo='';
      renderModal();
      try{
        const res=await downloadAdminCloudBackup();
        if(!res?.ok){
          UI.adminBackupError=res?.error||'Backup konnte nicht erstellt werden.';
          toast(UI.adminBackupError);
        }else{
          const c=res.counts||{};
          UI.adminBackupInfo=`Backup gespeichert (${c.sheets??0} Bögen, ${c.trashedSheets??0} Papierkorb, ${c.campaigns??0} Kampagnen).`;
          toast('Cloud-Backup als JSON heruntergeladen.');
        }
      }finally{
        UI.adminBackupBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'admin-rotate-live-topic': {
      if(!CLOUD.isAdmin||UI.adminRelayBusy||CLOUD.liveRelayEnabled===false) break;
      UI.adminRelayBusy=true;
      UI.adminRelayError='';
      UI.adminRelayInfo='';
      renderModal();
      try{
        const res=await authSetLiveRelay({rotate:true});
        if(!res?.ok){
          UI.adminRelayError=res?.data?.error||'Topic konnte nicht rotiert werden.';
          toast(UI.adminRelayError);
        }else{
          UI.adminRelayInfo='Neues 256-Bit-Live-Topic erzeugt. Andere Tabs übernehmen es beim nächsten Sitzungs-Refresh oder Neuladen.';
          toast('Neues 256-Bit-Live-Topic aktiv.');
        }
      }finally{
        UI.adminRelayBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'admin-toggle-live-relay': {
      if(!CLOUD.isAdmin||UI.adminRelayBusy) break;
      const nextEnabled=CLOUD.liveRelayEnabled===false;
      UI.adminRelayBusy=true;
      UI.adminRelayError='';
      UI.adminRelayInfo='';
      renderModal();
      try{
        const res=await authSetLiveRelay({enabled:nextEnabled});
        if(!res?.ok){
          UI.adminRelayError=res?.data?.error||'Relay-Status konnte nicht geändert werden.';
          toast(UI.adminRelayError);
        }else{
          UI.adminRelayInfo=nextEnabled
            ?'Externes Live-Relay (ntfy.sh) mit 256-Bit-Topic aktiviert.'
            :'Externes Live-Relay deaktiviert – Updates laufen jetzt rein über Netlify-Polling (0 Drittanbieter).';
          toast(nextEnabled?'Echtzeit-Relay aktiviert.':'Echtzeit-Relay deaktiviert (nur Netlify-Polling).');
        }
      }finally{
        UI.adminRelayBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'totp-setup-start': {
      if(!CLOUD.currentUser||UI.totpUi?.busy) break;
      UI.totpUi={...UI.totpUi,busy:true,error:''};
      renderModal();
      try{
        const res=await authTotpSetupStart();
        if(!res.ok){
          UI.totpUi={...UI.totpUi,busy:false,error:res.data?.error||'2FA-Einrichtung konnte nicht gestartet werden.'};
          toast(UI.totpUi.error);
        }else{
          UI.totpUi={
            step:'setup',
            busy:false,
            error:'',
            secret:String(res.data?.secret||''),
            otpauthUri:String(res.data?.otpauthUri||''),
            backupCodes:[],
            backupSavedAck:false,
            backupDownloaded:false,
            fromRegen:false
          };
        }
      }finally{
        if(UI.modal==='userProfile'){
          renderModal();
          setTimeout(()=>$('inpTotpConfirmCode')?.focus(),30);
        }
      }
      break;
    }
    case 'totp-setup-cancel':
    case 'totp-flow-cancel': {
      resetTotpUi();
      renderModal();
      break;
    }
    case 'totp-copy-secret': {
      const secret=String(UI.totpUi?.secret||'').trim();
      if(secret) copyTextValue(secret,'Einrichtungsschlüssel kopiert!');
      break;
    }
    case 'totp-copy-backups': {
      const codes=Array.isArray(UI.totpUi?.backupCodes)?UI.totpUi.backupCodes:[];
      if(codes.length){
        copyTextValue(codes.join('\n'),'Alle 8 Backup-Codes kopiert!');
      }
      break;
    }
    case 'totp-download-backups': {
      const codes=Array.isArray(UI.totpUi?.backupCodes)?UI.totpUi.backupCodes:[];
      if(!codes.length) break;
      const userSafe=String(CLOUD.currentUser||'user').replace(/[^\w\-]+/g,'_');
      const nowStr=new Date().toLocaleString('de-DE');
      const txt=`Scherbensturm – 2FA Einmal-Backup-Codes\nAccount: ${CLOUD.currentUser||''}\nErstellt: ${nowStr}\n\nJeder Code kann genau EINMAL zur Anmeldung verwendet werden.\nBewahre diese Datei sicher auf (z. B. im Passwortmanager).\n\n${codes.map((c,i)=>`${i+1}. ${c}`).join('\n')}\n`;
      const blob=new Blob([txt],{type:'text/plain;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;
      a.download=`scherbensturm-2fa-backup-${userSafe}.txt`;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      UI.totpUi={...UI.totpUi,backupDownloaded:true};
      renderModal();
      toast('Backup-Codes als TXT-Datei heruntergeladen.');
      break;
    }
    case 'totp-backup-done': {
      if(!UI.totpUi?.backupSavedAck){
        toast('Bitte bestätige zuerst per Häkchen, dass du deine 8 Backup-Codes gespeichert hast.');
        break;
      }
      resetTotpUi();
      renderModal();
      toast('2FA-Backup-Codes abgeschlossen.');
      break;
    }
    case 'totp-open-regen': {
      if(!CLOUD.has2fa) break;
      UI.totpUi={...UI.totpUi,step:'regen',busy:false,error:''};
      renderModal();
      setTimeout(()=>$('inpTotpRegenPass')?.focus(),30);
      break;
    }
    case 'totp-open-disable': {
      if(!CLOUD.has2fa) break;
      UI.totpUi={...UI.totpUi,step:'disable',busy:false,error:''};
      renderModal();
      setTimeout(()=>$('inpTotpDisablePass')?.focus(),30);
      break;
    }
    case 'admin-open-own-2fa': {
      if(!CLOUD.currentUser) break;
      const fromAdmin=UI.modal==='adminPanel';
      if(openUserProfile(CLOUD.currentUser)){
        UI.adminReturnModal=fromAdmin?'adminPanel':'';
        renderModal();
        setTimeout(()=>{
          const sec=$('user2faSection');
          if(sec&&typeof sec.scrollIntoView==='function'){
            sec.scrollIntoView({behavior:'smooth',block:'center'});
          }
        },40);
      }
      break;
    }
    case 'admin-reset-2fa-ask': {
      if(!CLOUD.isAdmin) break;
      const target=String(el.dataset.user||'').trim().toLowerCase();
      if(!target) break;
      UI.confirmReset2faUser=target;
      renderModal();
      break;
    }
    case 'admin-reset-2fa-cancel': {
      UI.confirmReset2faUser='';
      renderModal();
      break;
    }
    case 'admin-reset-2fa-confirm': {
      if(!CLOUD.isAdmin) break;
      const target=String(el.dataset.user||'').trim();
      if(!target) break;
      el.disabled=true;
      try{
        const res=await authAdminReset2fa(target);
        UI.confirmReset2faUser='';
        if(!res.ok){
          toast(res.data?.error||'2FA konnte nicht zurückgesetzt werden.');
        }else{
          toast(`2FA für „${res.data?.targetUser||target}“ wurde zurückgesetzt.`);
        }
      }finally{
        renderModal();
      }
      break;
    }
    case 'admin-add-coadmin': {
      if(!CLOUD.isSuperAdmin) break;
      const target=($('selNewCoAdmin')?.value||'').trim();
      if(!target){toast('Bitte zuerst einen Account auswählen.');break;}
      UI.adminSecurityBusy=true; UI.adminSecurityError=''; renderModal();
      try{
        const res=await authSetCoAdmin(target,true);
        if(!res.ok){
          UI.adminSecurityError=res.data?.error||'Co-Admin konnte nicht hinzugefügt werden.';
          toast(UI.adminSecurityError);
        }else{
          toast(`„${target}“ wurde als Co-Admin ernannt.`);
        }
      }finally{
        UI.adminSecurityBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'admin-remove-coadmin': {
      if(!CLOUD.isSuperAdmin) break;
      const target=(el.dataset.user||'').trim();
      if(!target) break;
      UI.adminSecurityBusy=true; UI.adminSecurityError=''; renderModal();
      try{
        const res=await authSetCoAdmin(target,false);
        if(!res.ok){
          UI.adminSecurityError=res.data?.error||'Co-Admin konnte nicht entfernt werden.';
          toast(UI.adminSecurityError);
        }else{
          toast(`Co-Admin-Rechte von „${target}“ entfernt.`);
        }
      }finally{
        UI.adminSecurityBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'admin-gen-invite-code': {
      if(!CLOUD.isAdmin) break;
      UI.adminSecurityBusy=true; UI.adminSecurityError=''; renderModal();
      try{
        const res=await authSetInviteCode({generate:true});
        if(!res.ok){
          UI.adminSecurityError=res.data?.error||'Einladungscode konnte nicht erzeugt werden.';
          toast(UI.adminSecurityError);
        }else{
          toast('Neuer Gruppen-Einladungscode erzeugt!');
        }
      }finally{
        UI.adminSecurityBusy=false;
        if(UI.modal==='adminPanel') renderModal();
      }
      break;
    }
    case 'admin-copy-invite-code': {
      if(!CLOUD.isAdmin||!CLOUD.inviteCode) break;
      copyTextValue(CLOUD.inviteCode,'Einladungscode kopiert!');
      break;
    }
    case 'admin-refresh-all-chars': {
      if(!CLOUD.isAdmin) break;
      await Promise.all([fetchLobbyList(true), fetchArchivedCharacters(false), fetchTrashedCharacters(false)]);
      renderModal();
      break;
    }
    case 'admin-char-filter-status': {
      if(!CLOUD.isAdmin) break;
      CLOUD.adminCharStatus=el.dataset.status||'all';
      CLOUD.confirmAdminTrashCharId=null;
      renderModal();
      break;
    }
    case 'admin-char-filter-type': {
      if(!CLOUD.isAdmin) break;
      CLOUD.adminCharType=el.dataset.type||'heroes';
      CLOUD.confirmAdminTrashCharId=null;
      renderModal();
      break;
    }
    case 'admin-toggle-char-lobby': {
      if(!CLOUD.isAdmin) break;
      const cid=String(el.dataset.id||'').trim();
      if(cid) setCharLobbyVisibility(cid, !isCharLobbyVisible(cid));
      break;
    }
    case 'admin-pick-char-camp': {
      if(!CLOUD.isAdmin) break;
      openLobbyCharCampPicker(el, el.dataset.id);
      break;
    }
    case 'admin-pick-char-owner': {
      if(!CLOUD.isAdmin) break;
      openLobbyCharOwnerPicker(el, el.dataset.id);
      break;
    }
    case 'admin-archive-char': {
      if(!CLOUD.isAdmin) break;
      CLOUD.confirmAdminTrashCharId=null;
      await archiveCloudCharacter(el.dataset.id);
      break;
    }
    case 'admin-unarchive-char': {
      if(!CLOUD.isAdmin) break;
      await unarchiveCloudCharacter(el.dataset.id, { toHome: false });
      break;
    }
    case 'admin-unarchive-char-home': {
      if(!CLOUD.isAdmin) break;
      await unarchiveCloudCharacter(el.dataset.id, { toHome: true });
      break;
    }
    case 'admin-trash-char-ask': {
      if(!CLOUD.isAdmin) break;
      CLOUD.confirmAdminTrashCharId=el.dataset.id||null;
      renderModal();
      break;
    }
    case 'admin-trash-char-cancel': {
      if(!CLOUD.isAdmin) break;
      CLOUD.confirmAdminTrashCharId=null;
      renderModal();
      break;
    }
    case 'admin-trash-char-confirm': {
      if(!CLOUD.isAdmin) break;
      const cid=el.dataset.id;
      CLOUD.confirmAdminTrashCharId=null;
      await deleteCloudCharacter(cid);
      break;
    }
    case 'admin-refresh-trash': if(!CLOUD.isAdmin) break; fetchTrashedCharacters(false); break;
    case 'admin-restore-trash': if(!CLOUD.isAdmin) break; await restoreTrashedCharacter(el.dataset.id); break;
    case 'admin-ask-perm-del-trash': if(!CLOUD.isAdmin) break; CLOUD.confirmPermDelTrashId=el.dataset.id||null; CLOUD.confirmEmptyTrash=false; renderModal(); break;
    case 'admin-cancel-perm-del-trash': if(!CLOUD.isAdmin) break; CLOUD.confirmPermDelTrashId=null; renderModal(); break;
    case 'admin-confirm-perm-del-trash': if(!CLOUD.isAdmin) break; await permanentDeleteTrashedCharacter(el.dataset.id); break;
    case 'admin-ask-empty-trash': if(!CLOUD.isAdmin) break; CLOUD.confirmEmptyTrash=true; CLOUD.confirmPermDelTrashId=null; renderModal(); break;
    case 'admin-cancel-empty-trash': if(!CLOUD.isAdmin) break; CLOUD.confirmEmptyTrash=false; renderModal(); break;
    case 'admin-confirm-empty-trash': if(!CLOUD.isAdmin) break; await emptyTrashedCharacters(); break;
    case 'admin-del-user': {
      if(!CLOUD.isAdmin) break;
      const u=el.dataset.user;
      if(u&&CLOUD.registry.users?.[u]!==undefined){
        const uLow=u.toLowerCase();
        const superKey=String(CLOUD.superAdminKey||'snikkas').trim().toLowerCase();
        if(uLow===superKey){toast('Der Inhaber-Account kann nicht gelöscht werden.');break;}
        if(CLOUD.authServerAvailable){
          const delRes=await authAdminDeleteUser(u);
          if(!delRes.ok&&!delRes.offline){
            toast(delRes.data?.error||'Account konnte nicht gelöscht werden.');
            break;
          }
        }
        CLOUD.registry.users[u]=null;
        if(Array.isArray(CLOUD.registry.gmUsers)) CLOUD.registry.gmUsers=CLOUD.registry.gmUsers.filter(x=>String(x||'').toLowerCase()!==uLow);
        Object.keys(CLOUD.registry.claims||{}).forEach(cid=>{if(String(CLOUD.registry.claims[cid]||'').toLowerCase()===uLow)CLOUD.registry.claims[cid]="";});
        (CLOUD.list||[]).forEach(ch=>{if(String(ch.owner||'').toLowerCase()===uLow){ch.owner='';CLOUD.registry.claims[ch.id]="";}});
        getCampaigns().forEach(c=>{
          c.allowedUsers=(c.allowedUsers||[]).filter(x=>String(x||'').toLowerCase()!==uLow);
          c.gmUsers=(c.gmUsers||[]).filter(x=>String(x||'').toLowerCase()!==uLow);
        });
        try{const bk=getUserBgLocalKey(u);if(bk)localStorage.removeItem(bk);}catch(e){warnCatch('Account-Hintergrund löschen',e);}
        if(CLOUD.currentUser&&CLOUD.currentUser.toLowerCase()===uLow){
          cancelThemePrefsSync();
          CLOUD.currentUser='';
          try{localStorage.removeItem('scherbensturm_cloud_user');}catch(e){warnCatch('Account-Nutzer löschen',e);}
          applySessionTheme({allowSheetFallback:false});
          applyTheme();
        }
        syncCloudRegistry(true);
        delete CLOUD.registry.users[u];
        saveRegistryLocal();
        ensureProfileModalAccess();
        renderHeader(); renderMain(); renderModal();
        toast(`Account „${u}“ dauerhaft entfernt`);
      }
      break;
    }
    case 'admin-reset-user-pw': {
      if(!CLOUD.isAdmin) break;
      const u=el.dataset.user;
      if(!u) break;
      const res=await authAdminResetPassword(u);
      if(!res.ok){
        toast(res.data?.error||'Einmal-Passwort konnte nicht erzeugt werden.');
        break;
      }
      UI.adminReturnModal=(UI.modal==='adminPanel')?'adminPanel':'';
      UI.adminResetPwResult={user:res.data?.targetUser||u,tempPassword:String(res.data?.tempPassword||'')};
      UI.modal='adminTempPw';
      renderModal(false,true);
      toast(`Einmal-Passwort für „${res.data?.targetUser||u}“ erstellt.`);
      break;
    }
    case 'copy-temp-pw': {
      const pw=String(UI.adminResetPwResult?.tempPassword||'');
      if(pw) copyTextValue(pw,'Einmal-Passwort kopiert!');
      break;
    }
    case 'open-user-profile': {
      const u=el.dataset.user||CLOUD.currentUser||'';
      const fromAdmin=UI.modal==='adminPanel';
      if(CLOUD.isAdmin) CLOUD.confirmAdminTrashCharId=null;
      if(openUserProfile(u)){
        UI.adminReturnModal=fromAdmin?'adminPanel':'';
        if(fromAdmin) renderModal();
        if(CLOUD.isAdmin){
          fetchArchivedCharacters(true);
          fetchTrashedCharacters(true);
        }
      }
      break;
    }
    case 'copy-user-id': {
      const targetKey=findUserKeyByName(UI.profileUser)||findUserKeyById(UI.profileUser);
      if(!targetKey||!canViewUserProfile(targetKey)){toast('🔒 Keine Berechtigung.');break;}
      const idToCopy=String(el.dataset.uid||CLOUD.registry?.users?.[targetKey]?.userId||'').trim();
      if(!idToCopy){toast('⚠️ Keine User-ID vorhanden.');break;}
      copyTextValue(idToCopy,'User-ID kopiert!');
      break;
    }
    case 'profile-rename-user': {
      const targetKey=findUserKeyByName(UI.profileUser)||findUserKeyById(UI.profileUser);
      if(!targetKey||!canViewUserProfile(targetKey)){
        toast('🔒 Du kannst nur dein eigenes Profil bearbeiten.');
        break;
      }
      const newName=($('inpProfileNewName')?.value||'').trim();
      if(!newName){toast('⚠️ Bitte einen neuen Benutzernamen eingeben.');break;}
      el.disabled=true;
      (async()=>{
        try{
          const ok=await renameUserAccount(targetKey,newName);
          if(ok){
            UI.profileUser=findUserKeyByName(newName)||newName;
          }
        }finally{
          if(UI.modal==='userProfile') renderModal();
        }
      })();
      break;
    }
    case 'profile-save-pw': {
      const targetKey=findUserKeyByName(UI.profileUser)||findUserKeyById(UI.profileUser);
      const isSelf=Boolean(targetKey&&CLOUD.currentUser&&CLOUD.currentUser.trim().toLowerCase()===targetKey.toLowerCase());
      if(!targetKey||!isSelf||!canViewUserProfile(targetKey)){
        toast('Du kannst hier nur dein eigenes Passwort ändern.');
        break;
      }
      const cur=String($('inpProfileCurPass')?.value??'');
      const np1=String($('inpProfileNewPass')?.value??'');
      const np2=String($('inpProfileNewPass2')?.value??'');
      if(!cur||!np1||!np2){toast('Bitte alle Passwortfelder ausfüllen.');break;}
      if(np1.length<8){toast('Das neue Passwort muss mindestens 8 Zeichen lang sein.');break;}
      if(np1!==np2){toast('Die beiden neuen Passwörter stimmen nicht überein.');break;}
      el.disabled=true;
      try{
        const res=await authChangePassword(cur,np1);
        if(!res.ok){
          toast(res.data?.error||'Passwort konnte nicht geändert werden.');
          break;
        }
        if($('inpProfileCurPass')) $('inpProfileCurPass').value='';
        if($('inpProfileNewPass')) $('inpProfileNewPass').value='';
        if($('inpProfileNewPass2')) $('inpProfileNewPass2').value='';
        renderModal();
        toast('Passwort erfolgreich geändert!');
      }finally{
        el.disabled=false;
      }
      break;
    }
    case 'claim-char': {
      if(!CLOUD.currentUser){toast('Bitte zuerst oben mit deinem Spielernamen anmelden.');break;}
      const cid=el.dataset.id, curOwn=getCharOwner(cid);
      if(curOwn&&!CLOUD.isAdmin){toast(`Bereits von „${curOwn}“ beansprucht.`);break;}
      CLOUD.registry.claims[cid]=CLOUD.currentUser;
      const ch=CLOUD.list.find(x=>x.id===cid);
      if(ch) ch.owner=CLOUD.currentUser;
      if(S.charId===cid) S.owner=CLOUD.currentUser;
      updateCloudCharacterMeta(cid,d=>{d.owner=CLOUD.currentUser;if(d._summary)d._summary.owner=CLOUD.currentUser;},`🙋‍♂️ Charakter für „${CLOUD.currentUser}“ beansprucht!`);
      break;
    }
    case 'unclaim-char': {
      const cid=el.dataset.id, curOwn=getCharOwner(cid);
      if(!CLOUD.isAdmin&&(!CLOUD.currentUser||curOwn.toLowerCase()!==CLOUD.currentUser.toLowerCase())) break;
      CLOUD.registry.claims[cid]="";
      const ch=CLOUD.list.find(x=>x.id===cid);
      if(ch) ch.owner='';
      if(S.charId===cid) S.owner='';
      updateCloudCharacterMeta(cid,d=>{d.owner='';if(d._summary)d._summary.owner='';},'🔓 Charakter-Zuordnung freigegeben');
      break;
    }
    case 'cloud-push-now': flushPendingSave(false); pushToCloud(false,{forceRegistry:true}); break;
    case 'cloud-sync-badge': {
      if(CLOUD.viewingRemote) break;
      const st=el.dataset.syncState||'';
      if(st==='error'||st==='offline'||CLOUD_SYNC.dirty||CLOUD_SYNC.status==='error'){
        CLOUD_SYNC.retryStep=0;
        flushCloudSyncNow({silent:false,force:true});
      }else if(st==='saved'){
        toast(CLOUD.lastSyncTs?`☁️ Automatisch gespeichert (${CLOUD.lastSyncTs})`:'☁️ Automatisches Server-Speichern aktiv');
      }
      break;
    }
    case 'copy-share-link': {const u=el.dataset.url;if(u&&navigator.clipboard){navigator.clipboard.writeText(u);toast('🔗 Direktlink in die Zwischenablage kopiert!');}break;}
    case 'cloud-refresh-list': fetchLobbyList(false); break;
    case 'save-cloud-url': {const v=($('inpCloudServerUrl')?.value||'').trim().replace(/\/+$/,'');CLOUD.serverUrl=v;safeStorageSet('scherbensturm_cloud_url',v);initLiveDiceChannel();fetchLobbyList(false);break;}
    case 'open-lobby-char-menu': openLobbyCharMenu(el,el.dataset.id); break;
    case 'cloud-view-char': loadCloudCharacter(el.dataset.id,true); break;
    case 'cloud-edit-char': loadCloudCharacter(el.dataset.id,false); break;
    case 'cloud-del-yes': deleteCloudCharacter(el.dataset.id); break;
    case 'cloud-reload-view': if(CLOUD.remoteCharId) loadCloudCharacter(CLOUD.remoteCharId,true); break;
    case 'cloud-adopt-copy': {
      if(isEnemySheet(S)&&!canManageEnemySheet(S)){ toast('🔒 Dieser NSC-Bogen darf nicht kopiert werden.'); break; }
      cancelPendingSheetLoad();
      CLOUD.viewingRemote=false; CLOUD.remoteCharId=''; UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null; exitLobbyNeutralDice();
      S.charId=uid(); S.owner=CLOUD.currentUser||''; S.cloudAutoSync=true;
      if(isEnemySheet(S)){
        S.campaignId='default';
        S.enemyMeta=normalizeEnemyMeta({isEnemy:false,campaignIds:[],diceVisibleByCamp:{},archived:false,category:S.enemyMeta?.category||''});
      }
      resetCloudSyncState({clearMeta:true,status:'saved',lastSyncTs:''});
      persistCurrentThemeChange({scope:'sheet'});
      renderAll(true); toast(isEnemySheet(S)?'📥 Als eigene NPC-Vorlage übernommen!':'📥 Charakter als eigene Kopie übernommen!');
      break;
    }
    case 'cloud-exit-view': {
      cancelPendingSheetLoad();
      resetCloudSyncState({clearMeta:true,status:'saved'});
      UI.inLobby=true; UI.inHome=false; UI.sheetLoaded=false; UI.modal=null; UI.layoutEditMode=false; CLOUD.viewingRemote=false; CLOUD.remoteCharId=''; CLOUD.openSheetArchiveState=null;
      D.open=false; CN.open=false; resetDiceToLobbyNeutral();
      applySessionTheme({allowSheetFallback:false});
      try{window.history.replaceState({},'',`${window.location.pathname}?lobby=1`);}catch(e){}
      renderAll(false); fetchLobbyList(true);
      toast('🔙 Ansichtsmodus beendet – du bist in der Lobby.');
      break;
    }
    case 'open-info': closeMobileNav(); UI.modal='info'; renderModal(false,true); ensureWikiLoaded(false); break;
    case 'open-privacy': closeMobileNav(); UI.modal='privacy'; renderModal(false,true); break;
    case 'open-notifs': if(!(CLOUD.currentUser||CLOUD.isAdmin)) return; UI.modal='notifs'; if(!UI.notifsTab) UI.notifsTab='inbox'; renderModal(); refreshUserNotificationsBg(true); break;
    case 'notifs-tab': {
      UI.notifsTab=el.dataset.ntab==='patchnotes'?'patchnotes':'inbox';
      if(UI.notifsTab==='patchnotes'&&CLOUD.currentUser&&PATCHNOTES.entries.length) PATCHNOTES.entries.forEach(e=>markNotifRead('patchnote',String(e.id)));
      renderModal();
      if(UI.notifsTab==='patchnotes'&&CLOUD.currentUser&&!PATCHNOTES.loaded&&!PATCHNOTES.loading){
        fetchPatchnotes(false).then(()=>{
          if(UI.modal==='notifs'&&UI.notifsTab==='patchnotes'&&CLOUD.currentUser&&PATCHNOTES.entries.length) PATCHNOTES.entries.forEach(e=>markNotifRead('patchnote',String(e.id)));
        });
      }
      break;
    }
    case 'notif-refresh': refreshUserNotificationsBg(true).then(()=>{ if(UI.modal==='notifs') renderModal(); }); break;
    case 'notif-mark-all': markAllNotifsRead(); toast('✓ Alle Benachrichtigungen als gelesen markiert.'); renderModal(); break;
    case 'notif-open-item': {
      const nkind=btn.dataset.nkind||'', nkey=btn.dataset.nkey||'', nid=btn.dataset.nid||'';
      markNotifRead(nkind,nkey);
    if(nkind==='fb_admin'){
      const seen=loadNotifSeen();
      if(nkey) seen.adminFb[String(nkey)]=1;
      if(nid){
        seen.adminFb['item_'+nid]=1;
        const fbIt=(Array.isArray(FEEDBACK.items)?FEEDBACK.items:[]).find(x=>x&&x.id===nid);
        if(fbIt&&Array.isArray(fbIt.messages)){
          fbIt.messages.forEach(m=>{if(m&&!m.isAdmin&&m.id) seen.adminFb['umsg_'+m.id]=1;});
        }
      }
      saveNotifSeen(seen);
      updateNotifBadges();
      UI.modal = 'feedback';
      FEEDBACK.activeTab = 'admin';
      FEEDBACK.activeFolderId = 'all';
      renderModal();
      fetchFeedback(false);
      return;
    }
      if(nkind==='patchnote'){
        if(nid){
          if(!PATCHNOTES.collapsedIds||typeof PATCHNOTES.collapsedIds!=='object') PATCHNOTES.collapsedIds={};
          PATCHNOTES.collapsedIds[nid]=false;
        }
        UI.modal='notifs'; UI.notifsTab='patchnotes';
        if(CLOUD.currentUser&&PATCHNOTES.entries.length) PATCHNOTES.entries.forEach(e=>markNotifRead('patchnote',String(e.id)));
        renderModal(); fetchPatchnotes(false);
      }else if(nkind==='fb_reply'){
        const fbIt=(Array.isArray(FEEDBACK.items)?FEEDBACK.items:[]).find(x=>x&&String(x.id)===String(nid));
        if(fbIt&&Array.isArray(fbIt.messages)) fbIt.messages.forEach(m=>{if(m&&m.isAdmin&&m.id) markNotifRead('fb_reply',String(m.id));});
        UI.modal='feedback'; FEEDBACK.activeTab='mylog'; FEEDBACK.selectedId=nid;
        renderModal(); fetchFeedback(false);
      }
      break;
    }
    case 'open-admin-icons': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      UI.adminReturnModal=(UI.modal==='adminPanel'||UI.modal==='settings')?UI.modal:'';
      UI.confirmResetAllIcons=false;
      UI.modal='adminIcons';
      renderModal();
      fetchCustomIcons(true);
      break;
    }
    case 'admin-icons-refresh': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      fetchCustomIcons(true);
      break;
    }
    case 'admin-icon-pick': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      UI.adminIconTargetKey=btn.dataset.ikey||'';
      const inp=$('fileAdminIcon');
      if(inp){inp.value='';inp.click();}
      break;
    }
    case 'admin-icon-reset': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      const ikey=btn.dataset.ikey||'';
      if(!ikey) break;
      const next={...(CUSTOM_ICONS.icons||{})};
      delete next[ikey];
      UI.confirmResetAllIcons=false;
      saveCustomIconsToServer(next,'↺ Standard-Icon wiederhergestellt.');
      break;
    }
    case 'admin-icons-ask-reset-all': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      UI.confirmResetAllIcons=true;
      renderModal();
      break;
    }
    case 'admin-icons-cancel-reset-all': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      UI.confirmResetAllIcons=false;
      renderModal();
      break;
    }
    case 'admin-icons-confirm-reset-all': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      UI.confirmResetAllIcons=false;
      saveCustomIconsToServer({},'↺ Alle Icons auf Standard zurückgesetzt.');
      break;
    }
    case 'open-token-markers': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      UI.adminReturnModal=(UI.modal==='adminPanel'||UI.modal==='settings')?UI.modal:'';
      UI.modal='tokenMarkers';
      renderModal();
      fetchTokenMarkers(true);
      break;
    }
    case 'token-markers-refresh': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      fetchTokenMarkers(true);
      break;
    }
    case 'token-markers-restore-defaults': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      const cur=[...(TOKEN_MARKERS.items||[])];
      const existing=new Set(cur.map(x=>x?.id).filter(Boolean));
      const missing=DEFAULT_TOKEN_MARKERS.filter(d=>!existing.has(d.id));
      if(!missing.length){toast('✓ Alle Standard-Badges sind bereits vorhanden.');break;}
      const next=seedDefaultTokenMarkers(cur,false);
      saveTokenMarkersToServer(next,`↺ ${missing.length} Standard-${missing.length===1?'Badge':'Badges'} wiederhergestellt.`);
      break;
    }
    case 'token-marker-pick': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      const inp=$('fileTokenMarker');
      if(inp){inp.value='';inp.click();}
      break;
    }
    case 'token-marker-del': {
      if(!canManageIconsOrMarkers()){toast('🔒 Nur für Spielleiter und Admin zugänglich.');break;}
      const mid=String(btn.dataset.id||'').trim();
      const target=(TOKEN_MARKERS.items||[]).find(x=>x&&x.id===mid);
      if(!target) break;
      if(!canDeleteTokenMarker(target)){toast('🔒 Du darfst nur eigene Markierungen löschen.');break;}
      const next=(TOKEN_MARKERS.items||[]).filter(x=>x&&x.id!==mid);
      saveTokenMarkersToServer(next,'🗑️ Markierung gelöscht.');
      break;
    }
    case 'token-marker-move': {
      if(!canManageIconsOrMarkers()) break;
      const mid=String(btn.dataset.id||'').trim(), dir=toInt(btn.dataset.dir,0);
      if(!mid||!dir) break;
      const list=[...(TOKEN_MARKERS.items||[])];
      const curLow=String(CLOUD.currentUser||'').trim().toLowerCase();
      const visIndices=[];
      list.forEach((m,i)=>{
        if(CLOUD.isAdmin||(m&&((m.scope==='global'||!m.owner)||String(m.owner||'').trim().toLowerCase()===curLow))) visIndices.push(i);
      });
      const posInVis=visIndices.findIndex(i=>list[i]?.id===mid);
      const swapPos=posInVis+dir;
      if(posInVis>=0&&swapPos>=0&&swapPos<visIndices.length){
        const a=visIndices[posInVis], b=visIndices[swapPos];
        const tmp=list[a]; list[a]=list[b]; list[b]=tmp;
        saveTokenMarkersToServer(list,'');
      }
      break;
    }
    case 'open-feedback': if(!CLOUD.currentUser) break; UI.adminReturnModal=(UI.modal==='adminPanel')?'adminPanel':''; UI.modal='feedback'; FEEDBACK.activeTab=CLOUD.isAdmin?'admin':'write'; renderModal(); fetchFeedback(true); break;
    case 'fb-tab': {
      const nextTab=String(btn.dataset.tab||'write').trim();
      if(!CLOUD.isAdmin&&(nextTab==='admin'||nextTab==='backlog')){
        toast('🔒 Nur für den Admin zugänglich.');
        break;
      }
      FEEDBACK.activeTab=nextTab;
      renderModal();
      break;
    }
    case 'fb-refresh': fetchFeedback(true); break;
    case 'fb-submit': {
      if(!CLOUD.currentUser){
        toast('🔒 Bitte zuerst anmelden.');
        break;
      }
      const titleEl=$('fbDraftTitle');
      const bodyEl=$('fbDraftBody');
      const title=String(titleEl?titleEl.value:(FEEDBACK.draftTitle||'')).trim();
      const html=cleanInlineStyles(bodyEl?bodyEl.innerHTML:(FEEDBACK.draftHtml||''));
      if(!stripHtml(html).trim()){
        toast('⚠️ Bitte gib einen Feedback-Text ein.');
        break;
      }
      const id=uid(), ts=stamp(), tsMs=Date.now(), author=CLOUD.currentUser;
      saveFeedbackStore(store=>{
        if(!Array.isArray(store.items)) store.items=[];
        if(!Array.isArray(store.backlog)) store.backlog=[];
        store.items.unshift({
          id,
          author,
          title,
          html,
          ts,
          tsMs,
          folderId:'fb_inbox',
          order:0,
          messages:[],
          lastAdminReplyMs:0
        });
        store.backlog.unshift({
          id,
          author,
          title,
          html,
          ts,
          tsMs,
          status:'open',
          closedAt:''
        });
      }).then(ok=>{
        if(ok){
          FEEDBACK.draftTitle='';
          FEEDBACK.draftHtml='';
          FEEDBACK.activeTab='mylog';
          renderModal();
          toast('📨 Feedback erfolgreich an den Admin gesendet!');
        }
      });
      break;
    }
    case 'fb-select-folder': {
      if(!CLOUD.isAdmin) break;
      FEEDBACK.activeFolderId=String(btn.dataset.fid||'all').trim()||'all';
      FEEDBACK.confirmDelFolderId=null;
      renderModal();
      if(typeof renderFbAdminWin==='function'&&FBW?.open) renderFbAdminWin();
      break;
    }
    case 'fb-add-folder': {
      if(!CLOUD.isAdmin) break;
      const inp=document.querySelector('[data-fb-new-folder]');
      const rawName=String(inp?inp.value:(FEEDBACK.newFolderName||'')).trim();
      if(!rawName){toast('⚠️ Bitte einen Namen für den neuen Ordner eingeben.');break;}
      const newId='fb_f_'+uid();
      await saveFeedbackStore(store=>{
        if(!Array.isArray(store.folders)) store.folders=clone(DEF_FB_FOLDERS);
        if(store.folders.some(f=>f&&String(f.name||'').trim().toLowerCase()===rawName.toLowerCase())){
          toast('ℹ️ Ein Ordner mit diesem Namen existiert bereits.');
          return false;
        }
        store.folders.push({id:newId,name:rawName,isSystem:false});
        FEEDBACK.newFolderName='';
        FEEDBACK.activeFolderId=newId;
      },`📁 Ordner „${rawName}“ erstellt.`);
      break;
    }
    case 'fb-ask-del-folder': {
      if(!CLOUD.isAdmin) break;
      FEEDBACK.confirmDelFolderId=String(btn.dataset.fid||'').trim()||null;
      renderModal();
      if(typeof renderFbAdminWin==='function'&&FBW?.open) renderFbAdminWin();
      break;
    }
    case 'fb-cancel-del-folder': {
      FEEDBACK.confirmDelFolderId=null;
      renderModal();
      if(typeof renderFbAdminWin==='function'&&FBW?.open) renderFbAdminWin();
      break;
    }
    case 'fb-confirm-del-folder': {
      if(!CLOUD.isAdmin) break;
      const fid=String(btn.dataset.fid||'').trim();
      if(!fid||fid==='fb_inbox') break;
      await saveFeedbackStore(store=>{
        const fObj=(store.folders||[]).find(f=>f&&f.id===fid);
        if(!fObj||fObj.isSystem) return false;
        store.folders=store.folders.filter(f=>f&&f.id!==fid);
        (store.items||[]).forEach(it=>{if(it&&it.folderId===fid) it.folderId='fb_inbox';});
        FEEDBACK.confirmDelFolderId=null;
        if(FEEDBACK.activeFolderId===fid) FEEDBACK.activeFolderId='all';
      },'🗑️ Ordner gelöscht (Einträge in Posteingang verschoben).');
      break;
    }
    case 'fb-move-item': {
      if(!CLOUD.isAdmin) break;
      const id=String(btn.dataset.id||'').trim(), dir=toInt(btn.dataset.dir,0);
      if(!id||!dir) break;
      await saveFeedbackStore(store=>{
        const activeFid=FEEDBACK.activeFolderId||'all';
        const sortBy=FEEDBACK.sortBy||'newest';
        const vis=(store.items||[]).filter(it=>it&&(activeFid==='all'||String(it.folderId||'fb_inbox')===activeFid));
        vis.sort((a,b)=>{
          if(sortBy==='oldest') return toInt(a.tsMs,0)-toInt(b.tsMs,0);
          if(sortBy==='author') return String(a.author||'').localeCompare(String(b.author||''),'de')||(toInt(b.tsMs,0)-toInt(a.tsMs,0));
          if(sortBy==='manual') return (toInt(a.order,0)-toInt(b.order,0))||(toInt(b.tsMs,0)-toInt(a.tsMs,0));
          return toInt(b.tsMs,0)-toInt(a.tsMs,0);
        });
        vis.forEach((it,i)=>{it.order=i;});
        const idx=vis.findIndex(it=>it.id===id);
        const tIdx=idx+dir;
        if(idx<0||tIdx<0||tIdx>=vis.length) return false;
        const tmp=vis[idx].order;
        vis[idx].order=vis[tIdx].order;
        vis[tIdx].order=tmp;
        FEEDBACK.sortBy='manual';
      });
      break;
    }
    case 'fb-done-item': {
      if(!CLOUD.isAdmin) break;
      const id=String(btn.dataset.id||'').trim();
      if(!id) break;
      await saveFeedbackStore(store=>{
        const idx=(store.items||[]).findIndex(it=>it&&it.id===id);
        if(idx<0) return false;
        const [it]=store.items.splice(idx,1);
        const nowStr=stamp();
        if(!Array.isArray(store.backlog)) store.backlog=[];
        const bEntry=store.backlog.find(b=>b&&b.id===id);
        if(bEntry){
          bEntry.status='done';
          bEntry.closedAt=nowStr;
        }else{
          store.backlog.unshift({id:it.id,author:it.author,title:it.title,html:it.html,ts:it.ts,tsMs:it.tsMs,status:'done',closedAt:nowStr});
        }
        if(FEEDBACK.confirmDelId===id) FEEDBACK.confirmDelId=null;
        if(Array.isArray(FEEDBACK.selectedExportIds)) FEEDBACK.selectedExportIds=FEEDBACK.selectedExportIds.filter(x=>x!==id);
        if(FEEDBACK.replyDrafts) delete FEEDBACK.replyDrafts[id];
      },'✅ Feedback als erledigt abgeschlossen.');
      break;
    }
    case 'fb-ask-del-item': {
      if(!CLOUD.isAdmin) break;
      FEEDBACK.confirmDelId=String(btn.dataset.id||'').trim()||null;
      renderModal();
      if(typeof renderFbAdminWin==='function'&&FBW?.open) renderFbAdminWin();
      break;
    }
    case 'fb-cancel-del-item': {
      FEEDBACK.confirmDelId=null;
      renderModal();
      if(typeof renderFbAdminWin==='function'&&FBW?.open) renderFbAdminWin();
      break;
    }
    case 'fb-confirm-del-item': {
      if(!CLOUD.isAdmin) break;
      const id=String(btn.dataset.id||'').trim();
      if(!id) break;
      await saveFeedbackStore(store=>{
        const idx=(store.items||[]).findIndex(it=>it&&it.id===id);
        if(idx<0) return false;
        const [it]=store.items.splice(idx,1);
        const nowStr=stamp();
        if(!Array.isArray(store.backlog)) store.backlog=[];
        const bEntry=store.backlog.find(b=>b&&b.id===id);
        if(bEntry){
          bEntry.status='deleted';
          bEntry.closedAt=nowStr;
        }else{
          store.backlog.unshift({id:it.id,author:it.author,title:it.title,html:it.html,ts:it.ts,tsMs:it.tsMs,status:'deleted',closedAt:nowStr});
        }
        FEEDBACK.confirmDelId=null;
        if(Array.isArray(FEEDBACK.selectedExportIds)) FEEDBACK.selectedExportIds=FEEDBACK.selectedExportIds.filter(x=>x!==id);
        if(FEEDBACK.replyDrafts) delete FEEDBACK.replyDrafts[id];
      },'🗑️ Feedback gelöscht.');
      break;
    }
    case 'fb-toggle-export-select': {
      if(!CLOUD.isAdmin) break;
      const id=String(btn.dataset.id||'').trim();
      if(!id) break;
      if(!Array.isArray(FEEDBACK.selectedExportIds)) FEEDBACK.selectedExportIds=[];
      const idx=FEEDBACK.selectedExportIds.indexOf(id);
      if(idx>=0) FEEDBACK.selectedExportIds.splice(idx,1);
      else FEEDBACK.selectedExportIds.push(id);
      renderModal();
      if(typeof renderFbAdminWin==='function'&&FBW?.open) renderFbAdminWin();
      break;
    }
    case 'fb-export-toggle-all': {
      if(!CLOUD.isAdmin) break;
      const allItems=Array.isArray(FEEDBACK.items)?FEEDBACK.items:[];
      const activeFid=FEEDBACK.activeFolderId||'all';
      const visIds=allItems.filter(it=>it&&(activeFid==='all'||String(it.folderId||'fb_inbox')===activeFid)).map(it=>it.id);
      if(!Array.isArray(FEEDBACK.selectedExportIds)) FEEDBACK.selectedExportIds=[];
      const selSet=new Set(FEEDBACK.selectedExportIds);
      const allVisSel=visIds.length>0&&visIds.every(id=>selSet.has(id));
      if(allVisSel){
        const visSet=new Set(visIds);
        FEEDBACK.selectedExportIds=FEEDBACK.selectedExportIds.filter(id=>!visSet.has(id));
      }else{
        visIds.forEach(id=>selSet.add(id));
        FEEDBACK.selectedExportIds=[...selSet];
      }
      renderModal();
      if(typeof renderFbAdminWin==='function'&&FBW?.open) renderFbAdminWin();
      break;
    }
    case 'fb-export-clear': {
      if(!CLOUD.isAdmin) break;
      FEEDBACK.selectedExportIds=[];
      renderModal();
      if(typeof renderFbAdminWin==='function'&&FBW?.open) renderFbAdminWin();
      break;
    }
    case 'fb-export-txt-one':
    case 'fb-export-txt-selected':
    case 'fb-export-txt-all': {
      if(!CLOUD.isAdmin) break;
      const allOpen=Array.isArray(FEEDBACK.items)?FEEDBACK.items.filter(Boolean):[];
      const sortBy=FEEDBACK.sortBy||'newest';
      const sortOpen=arr=>[...arr].sort((a,b)=>{
        if(sortBy==='oldest') return toInt(a.tsMs,0)-toInt(b.tsMs,0);
        if(sortBy==='author') return String(a.author||'').localeCompare(String(b.author||''),'de')||(toInt(b.tsMs,0)-toInt(a.tsMs,0));
        if(sortBy==='manual') return (toInt(a.order,0)-toInt(b.order,0))||(toInt(b.tsMs,0)-toInt(a.tsMs,0));
        return toInt(b.tsMs,0)-toInt(a.tsMs,0);
      });
      let targetItems=[];
      if(act==='fb-export-txt-one'){
        const id=String(btn.dataset.id||'').trim();
        const found=allOpen.find(it=>it.id===id);
        if(found) targetItems=[found];
      }else if(act==='fb-export-txt-selected'){
        const selSet=new Set(Array.isArray(FEEDBACK.selectedExportIds)?FEEDBACK.selectedExportIds:[]);
        targetItems=sortOpen(allOpen.filter(it=>selSet.has(it.id)));
      }else{
        targetItems=sortOpen(allOpen);
      }
      if(!targetItems.length){
        toast('⚠️ Kein offenes Feedback zum Herunterladen ausgewählt.');
        break;
      }
      const fbHtmlToTxt=rawHtml=>{
        const norm=String(rawHtml||'')
          .replace(/<\s*br\s*\/?>/gi,'\n')
          .replace(/<\s*\/(p|div|h[1-6]|tr|blockquote)\s*>/gi,'\n')
          .replace(/<\s*li[^>]*>/gi,'- ')
          .replace(/<\s*\/li\s*>/gi,'\n');
        const tmp=document.createElement('div');
        tmp.innerHTML=norm;
        return String(tmp.textContent||tmp.innerText||'')
          .replace(/\r\n?/g,'\n')
          .replace(/\n{3,}/g,'\n\n')
          .trim();
      };
      const dateSlug=new Date().toISOString().slice(0,10);
      let txtContent='';
      let filename='';
      if(targetItems.length===1){
        const it=targetItems[0];
        const title=String(it.title||'').trim()||'Feedback ohne Betreff';
        const body=fbHtmlToTxt(it.html||'');
        txtContent=`${title}\n${'='.repeat(Math.min(60,Math.max(12,title.length)))}\n\n${body}\n`;
        const safeTitle=title.toLowerCase().replace(/[^a-z0-9äöüß_-]+/gi,'_').replace(/^_+|_+$/g,'').slice(0,48)||'feedback';
        filename=`feedback_${safeTitle}.txt`;
      }else{
        txtContent=targetItems.map((it,i)=>{
          const title=String(it.title||'').trim()||'Feedback ohne Betreff';
          const body=fbHtmlToTxt(it.html||'');
          return `[${i+1}] ${title}\n${'-'.repeat(Math.min(60,Math.max(12,title.length+4)))}\n${body}`;
        }).join('\n\n\n')+'\n';
        filename=act==='fb-export-txt-selected'
          ?`feedback_auswahl_${targetItems.length}_${dateSlug}.txt`
          :`feedback_offen_${targetItems.length}_${dateSlug}.txt`;
      }
      const blob=new Blob([txtContent],{type:'text/plain;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;
      a.download=filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      toast(targetItems.length===1?`💾 Feedback als „${filename}“ heruntergeladen.`:`💾 ${targetItems.length} offene Feedbacks in „${filename}“ heruntergeladen.`);
      break;
    }
    case 'fb-send-reply': {
      const id=String(btn.dataset.id||'').trim();
      const asAdmin=btn.dataset.asadmin==='1';
      if(!id) break;
      if(asAdmin){
        if(!CLOUD.isAdmin){toast('🔒 Nur der Admin kann als Admin antworten.');break;}
      }else{
        if(!CLOUD.currentUser){toast('🔒 Bitte melde dich zuerst an, um zu antworten.');break;}
        const curItem=(Array.isArray(FEEDBACK.items)?FEEDBACK.items:[]).find(x=>x&&x.id===id);
        if(curItem&&String(curItem.author||'').toLowerCase()!==CLOUD.currentUser.toLowerCase()){
          toast('🔒 Du kannst nur auf dein eigenes Feedback antworten.');
          break;
        }
      }
      if(!FEEDBACK.replyDrafts||typeof FEEDBACK.replyDrafts!=='object') FEEDBACK.replyDrafts={};
      const rawHtml=String(FEEDBACK.replyDrafts[id]||'');
      if(!stripHtml(rawHtml).trim()){
        toast('⚠️ Bitte gib zuerst eine Antwort ein.');
        break;
      }
      if(asAdmin){markNotifRead('fb_admin','item_'+id);const _it=(FEEDBACK.items||[]).find(x=>x&&x.id===id);if(_it&&Array.isArray(_it.messages))_it.messages.forEach(m=>{if(m&&!m.isAdmin&&m.id)markNotifRead('fb_admin','umsg_'+m.id);});setTimeout(()=>refreshUserNotificationsBg(false),50);}saveFeedbackStore(store=>{
        const target=(store.items||[]).find(x=>x&&x.id===id);
        if(!target){
          toast('Dieses Feedback wurde bereits geschlossen.');
          return false;
        }
        if(!asAdmin&&(!CLOUD.currentUser||String(target.author||'').toLowerCase()!==CLOUD.currentUser.toLowerCase())){
          toast('🔒 Du kannst nur auf dein eigenes Feedback antworten.');
          return false;
        }
        if(!Array.isArray(target.messages)) target.messages=[];
        target.messages.push({
          id:uid(),
          author:asAdmin?'Admin':CLOUD.currentUser,
          isAdmin:asAdmin,
          html:cleanInlineStyles(rawHtml),
          ts:stamp(),
          tsMs:Date.now()
        });
        if(asAdmin){
          target.lastAdminReplyMs=Date.now();
          const bEntry=(store.backlog||[]).find(b=>b&&b.id===id);
          if(bEntry) bEntry.status='answered';
        }
        FEEDBACK.replyDrafts[id]='';
      }).then(ok=>{
        if(ok){
          FEEDBACK.replyDrafts[id]='';
          toast(asAdmin?'📨 Admin-Antwort gesendet!':'📨 Antwort gesendet!');
          if(UI.modal==='feedback') renderModal();
          if(typeof renderFbAdminWin==='function'&&typeof FBW!=='undefined'&&FBW?.open) renderFbAdminWin();
        }
      });
      break;
    }
    case 'close-modal': case 'close-modal-bg': closeActiveModal(); break;
    case 'info-tab': UI.infoTab=el.dataset.itab; if(UI.infoTab==='patchnotes'&&CLOUD.currentUser&&PATCHNOTES.entries.length) PATCHNOTES.entries.forEach(e=>markNotifRead('patchnote',String(e.id))); renderModal(); if(UI.infoTab==='patchnotes'&&CLOUD.currentUser&&!PATCHNOTES.loaded&&!PATCHNOTES.loading) fetchPatchnotes(false).then(()=>{if(UI.modal==='info'&&UI.infoTab==='patchnotes'&&CLOUD.currentUser&&PATCHNOTES.entries.length) PATCHNOTES.entries.forEach(e=>markNotifRead('patchnote',String(e.id)));}); break;
    case 'gloss-cat': UI.glossCat=String(el.dataset.cat||'all'); updateInfoGlossaryGridDOM(); break;
    case 'gloss-clear': UI.glossSearch=''; UI.glossCat='all'; updateInfoGlossaryGridDOM(); { const inp=document.querySelector('[data-gloss-search="1"]'); if(inp){ inp.value=''; inp.focus(); } } break;
    case 'pn-refresh': fetchPatchnotes(true); break;
    case 'pn-new': {
      if(!CLOUD.isAdmin) return;
      PATCHNOTES.editingId='__new__';
      PATCHNOTES.draft={id:uid(),title:'',version:'',ts:stamp(),updatedAt:'',intro:'',items:[{id:uid(),heading:'',text:''}]};
      PATCHNOTES.boxState={};
      PATCHNOTES.confirmDelId=null;
      renderModal(false,true);
      break;
    }
    case 'pn-edit': {
      if(!CLOUD.isAdmin) return;
      const id=String(el.dataset.id||'').trim();
      const found=(PATCHNOTES.entries||[]).find(x=>x&&x.id===id);
      if(!found) return;
      PATCHNOTES.editingId=found.id;
      if(!PATCHNOTES.collapsedIds||typeof PATCHNOTES.collapsedIds!=='object') PATCHNOTES.collapsedIds={};
      PATCHNOTES.collapsedIds[found.id]=false;
      PATCHNOTES.draft=clone(found);
      if(!Array.isArray(PATCHNOTES.draft.items)||!PATCHNOTES.draft.items.length){
        PATCHNOTES.draft.items=[{id:uid(),heading:'',text:''}];
      }
      PATCHNOTES.boxState={};
      PATCHNOTES.confirmDelId=null;
      renderModal(false,true);
      break;
    }
    case 'pn-cancel': {
      if(!CLOUD.isAdmin) return;
      PATCHNOTES.editingId=null;
      PATCHNOTES.draft=null;
      PATCHNOTES.boxState={};
      renderModal();
      break;
    }
    case 'pn-set-now': {
      if(!CLOUD.isAdmin) return;
      if(!PATCHNOTES.draft) return;
      PATCHNOTES.draft.ts=stamp();
      const tsInp=document.querySelector('[data-pn-field="ts"]');
      if(tsInp) tsInp.value=PATCHNOTES.draft.ts;
      else renderModal();
      break;
    }
    case 'pn-item-add': {
      if(!CLOUD.isAdmin) return;
      if(!PATCHNOTES.draft) return;
      if(!Array.isArray(PATCHNOTES.draft.items)) PATCHNOTES.draft.items=[];
      PATCHNOTES.draft.items.push({id:uid(),heading:'',text:''});
      renderModal();
      break;
    }
    case 'pn-item-del': {
      if(!CLOUD.isAdmin) return;
      if(!PATCHNOTES.draft||!Array.isArray(PATCHNOTES.draft.items)) return;
      const idx=toInt(el.dataset.idx,-1);
      if(idx>=0&&idx<PATCHNOTES.draft.items.length){
        const [removed]=PATCHNOTES.draft.items.splice(idx,1);
        if(removed?.id&&PATCHNOTES.boxState) delete PATCHNOTES.boxState['item:'+removed.id];
        if(!PATCHNOTES.draft.items.length) PATCHNOTES.draft.items.push({id:uid(),heading:'',text:''});
        renderModal();
      }
      break;
    }
    case 'pn-item-move': {
      if(!CLOUD.isAdmin) return;
      if(!PATCHNOTES.draft||!Array.isArray(PATCHNOTES.draft.items)) return;
      const idx=toInt(el.dataset.idx,-1), dir=toInt(el.dataset.dir,0), nxt=idx+dir;
      if(idx>=0&&nxt>=0&&idx<PATCHNOTES.draft.items.length&&nxt<PATCHNOTES.draft.items.length){
        const [it]=PATCHNOTES.draft.items.splice(idx,1);
        PATCHNOTES.draft.items.splice(nxt,0,it);
        renderModal();
      }
      break;
    }
    case 'pn-save': {
      if(!CLOUD.isAdmin) return;
      if(!PATCHNOTES.draft||PATCHNOTES.saving) return;
      const introDom=document.querySelector('[data-pn-field="intro"]');
      if(introDom) PATCHNOTES.draft.intro=introDom.isContentEditable?cleanInlineStyles(introDom.innerHTML):introDom.value;
      if(Array.isArray(PATCHNOTES.draft.items)){
        document.querySelectorAll('[data-pn-item$=":text"]').forEach(box=>{
          const [idxStr]=String(box.dataset.pnItem||'').split(':');
          const idx=toInt(idxStr,-1);
          if(idx>=0&&idx<PATCHNOTES.draft.items.length){
            PATCHNOTES.draft.items[idx].text=box.isContentEditable?cleanInlineStyles(box.innerHTML):box.value;
          }
        });
      }
      const normRtfVal=raw=>{
        const cleaned=cleanInlineStyles(String(raw??'')).trim();
        return stripHtml(cleaned).trim()?cleaned:'';
      };
      const cleanItems=(Array.isArray(PATCHNOTES.draft.items)?PATCHNOTES.draft.items:[]).map(it=>({
        id:String(it?.id||'').trim()||uid(),
        heading:String(it?.heading??'').trim(),
        text:normRtfVal(it?.text)
      })).filter(it=>it.heading||stripHtml(it.text).trim());
      const cleanTitle=String(PATCHNOTES.draft.title??'').trim();
      if(!cleanTitle&&!cleanItems.length){
        toast('⚠️ Bitte mindestens einen Titel oder einen Punkt (Oberbegriff/Erklärung) ausfüllen.');
        return;
      }
      const isNew=PATCHNOTES.editingId==='__new__' || !(PATCHNOTES.entries||[]).some(e=>e&&e.id===PATCHNOTES.editingId);
      const nowTs=stamp();
      const cleanTs=String(PATCHNOTES.draft.ts??'').trim()||nowTs;
      const entryObj=normalizePatchnoteEntry({
        id:isNew?(String(PATCHNOTES.draft.id||'').trim()||uid()):PATCHNOTES.editingId,
        title:cleanTitle||'Patchnotes',
        version:String(PATCHNOTES.draft.version??'').trim(),
        ts:cleanTs,
        tsMs:parsePatchnoteTsMs(cleanTs,Date.now()),
        updatedAt:isNew?cleanTs:nowTs,
        intro:normRtfVal(PATCHNOTES.draft.intro),
        items:cleanItems
      });
      const nextEntries=clone(PATCHNOTES.entries||[]);
      if(isNew){
        nextEntries.unshift(entryObj);
      }else{
        const eIdx=nextEntries.findIndex(e=>e&&e.id===PATCHNOTES.editingId);
        if(eIdx>=0) nextEntries[eIdx]=entryObj;
        else nextEntries.unshift(entryObj);
      }
      (async()=>{
        const ok=await savePatchnotesToServer(nextEntries,isNew?'☁️ Neuer Patchnotes-Eintrag gespeichert!':'☁️ Patchnotes-Eintrag aktualisiert!');
        if(ok){
          PATCHNOTES.editingId=null;
          PATCHNOTES.draft=null;
          PATCHNOTES.boxState={};
          renderModal();
        }
      })();
      break;
    }
    case 'pn-toggle-sort': {
      PATCHNOTES.sortOrder=PATCHNOTES.sortOrder==='asc'?'desc':'asc';
      renderModal();
      break;
    }
    case 'pn-toggle-collapse': {
      const id=String(el.dataset.id||'').trim();
      if(!id) return;
      const entry=(PATCHNOTES.entries||[]).find(e=>e&&e.id===id);
      const edId=CLOUD.isAdmin?PATCHNOTES.editingId:null;
      const cur=isPatchnoteCollapsed(entry||{id},getNewestPatchnoteId(),edId);
      if(!PATCHNOTES.collapsedIds||typeof PATCHNOTES.collapsedIds!=='object') PATCHNOTES.collapsedIds={};
      PATCHNOTES.collapsedIds[id]=!cur;
      renderModal();
      break;
    }
    case 'pn-toggle-all-collapse': {
      const entries=Array.isArray(PATCHNOTES.entries)?PATCHNOTES.entries:[];
      if(!entries.length) return;
      const newestId=getNewestPatchnoteId(entries);
      const edId=CLOUD.isAdmin?PATCHNOTES.editingId:null;
      const anyCol=entries.some(e=>isPatchnoteCollapsed(e,newestId,edId));
      const nextState=!anyCol;
      if(!PATCHNOTES.collapsedIds||typeof PATCHNOTES.collapsedIds!=='object') PATCHNOTES.collapsedIds={};
      entries.forEach(e=>{if(e&&e.id) PATCHNOTES.collapsedIds[e.id]=nextState;});
      renderModal();
      break;
    }
    case 'pn-ask-del': {
      if(!CLOUD.isAdmin) return;
      PATCHNOTES.confirmDelId=String(el.dataset.id||'').trim()||null;
      renderModal();
      break;
    }
    case 'pn-cancel-del': {
      if(!CLOUD.isAdmin) return;
      PATCHNOTES.confirmDelId=null;
      renderModal();
      break;
    }
    case 'pn-confirm-del': {
      if(!CLOUD.isAdmin) return;
      const id=String(el.dataset.id||'').trim();
      if(!id) return;
      const nextEntries=(PATCHNOTES.entries||[]).filter(e=>e&&e.id!==id);
      PATCHNOTES.confirmDelId=null;
      if(PATCHNOTES.editingId===id){
        PATCHNOTES.editingId=null;
        PATCHNOTES.draft=null;
      }
      savePatchnotesToServer(nextEntries,'🗑️ Patchnotes-Eintrag gelöscht.');
      break;
    }
    case 'toggle-dark': {
      const inLobView=Boolean(UI.inLobby||UI.inHome);
      const isLobbyScope=inLobView||(UI.modal==='settings'&&S.appearance.editScope==='lobby');
      if(isLobbyScope){
        S.appearance.lobbyDark=!(S.appearance.lobbyDark!==undefined?S.appearance.lobbyDark:S.appearance.dark);
        if(inLobView) S.appearance.dark=S.appearance.lobbyDark;
      }else{
        S.appearance.dark=!S.appearance.dark;
      }
      syncPalDraftFromSlot(); applyTheme(); persistCurrentThemeChange({scope:'dark'}); renderHeader(); renderModal(); if(!isLobbyScope&&!inLobView) save(); break;
    }
    case 'app-mode': S.appearance.mode=el.dataset.mode; S.appearance.editScope=S.activeTab; syncPalDraftFromSlot(); applyTheme(); persistCurrentThemeChange({scope:'sheet'}); renderModal(); if(!UI.inLobby&&!UI.inHome) save(); break;
    case 'edit-scope': S.appearance.editScope=el.dataset.scope; syncPalDraftFromSlot(); applyTheme(); renderModal(); break;
    case 'pick-pal': {const inLobView=Boolean(UI.inLobby||UI.inHome);const isLob=inLobView||S.appearance.editScope==='lobby';const sl=getEditStyleSlot();sl.palette=el.dataset.pal;sl.customColors=null;syncPalDraftFromSlot(sl);applyTheme();persistCurrentThemeChange({scope:'auto'});renderModal();if(!isLob&&!inLobView) save();break;}
    case 'toggle-pal-builder': UI.palBuilderOpen=!UI.palBuilderOpen; if(UI.palBuilderOpen)syncPalDraftFromSlot(); renderModal(); break;
    case 'pal-draft-islt': {const inLobView=Boolean(UI.inLobby||UI.inHome);const isLob=inLobView||S.appearance.editScope==='lobby';UI.palDraft.isLt=!UI.palDraft.isLt;const sl=getEditStyleSlot();sl.customColors={...UI.palDraft};applyTheme();persistCurrentThemeChange({scope:'auto'});renderModal();if(!isLob&&!inLobView) save();break;}
    case 'save-custom-pal': {
      const inLobView=Boolean(UI.inLobby||UI.inHome);
      const isLob=inLobView||S.appearance.editScope==='lobby';
      const nm=(($('inpCustomPalName')?.value||UI.palDraft.name||'').trim())||`Eigene Palette ${(S.customPalettes?.length||0)+1}`;
      const np={id:'cp_'+uid(),name:nm,isLt:Boolean(UI.palDraft.isLt),bg:UI.palDraft.bg||'#020617',acc:UI.palDraft.acc||'#0ea5e9',acc2:UI.palDraft.acc2||'#6366f1',txt:UI.palDraft.txt||'#f1f5f9',mut:UI.palDraft.mut||'#94a3b8',btnTxt:UI.palDraft.btnTxt||'#ffffff'};
      if(!Array.isArray(S.customPalettes)) S.customPalettes=[];
      S.customPalettes.push(np);
      const sl=getEditStyleSlot(); sl.palette=np.id; sl.customColors=null;
      UI.palDraft.name=np.name;
      applyTheme(); persistCurrentThemeChange({scope:'palettes'}); renderModal(); if(!isLob&&!inLobView) save(); toast(`🎨 Farbpalette „${nm}“ gespeichert!`);
      break;
    }
    case 'update-custom-pal': {
      const inLobView=Boolean(UI.inLobby||UI.inHome);
      const isLob=inLobView||S.appearance.editScope==='lobby';
      const cp=(S.customPalettes||[]).find(p=>p.id===el.dataset.id);
      if(cp){
        const nm=(($('inpCustomPalName')?.value||UI.palDraft.name||cp.name).trim())||cp.name;
        Object.assign(cp,{name:nm,isLt:Boolean(UI.palDraft.isLt),bg:UI.palDraft.bg,acc:UI.palDraft.acc,acc2:UI.palDraft.acc2,txt:UI.palDraft.txt,mut:UI.palDraft.mut,btnTxt:UI.palDraft.btnTxt});
        const sl=getEditStyleSlot(); sl.palette=cp.id; sl.customColors=null;
        applyTheme(); persistCurrentThemeChange({scope:'palettes'}); renderModal(); if(!isLob&&!inLobView) save(); toast(`✓ Farbpalette „${nm}“ aktualisiert!`);
      }
      break;
    }
    case 'del-custom-pal': {
      const pid=el.dataset.id;
      S.customPalettes=(S.customPalettes||[]).filter(p=>p.id!==pid);
      if(S.appearance.global.palette===pid) S.appearance.global.palette=DEFAULT_PALETTE_ID;
      if(S.appearance.lobby?.palette===pid) S.appearance.lobby.palette=DEFAULT_PALETTE_ID;
      TABS.forEach(t=>{if(S.appearance.tabs[t.id]?.palette===pid)S.appearance.tabs[t.id].palette=DEFAULT_PALETTE_ID;});
      if(Array.isArray(S.forms?.items)){
        S.forms.items.forEach(fm=>{
          if(!fm?.theme) return;
          if(fm.theme.global?.palette===pid) fm.theme.global.palette=DEFAULT_PALETTE_ID;
          TABS.forEach(t=>{if(fm.theme.tabs?.[t.id]?.palette===pid) fm.theme.tabs[t.id].palette=DEFAULT_PALETTE_ID;});
        });
      }
      syncPalDraftFromSlot(); applyTheme(); persistCurrentThemeChange({scope:'palettes',keepFormInheritance:true}); renderModal(); if(!UI.inLobby&&!UI.inHome) save(); toast('Eigene Farbpalette gelöscht');
      break;
    }
    case 'pick-bg': openImgMenu('bg','',UI.modal==='settings'?'settings':''); break;
    case 'export-json': {const nm=(S.profile.name||'Scherbensturm_Charakter').replace(/[^a-zA-Z0-9äöüÄÖÜß_-]/g,'_'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(S,null,2)],{type:'application/json'}));a.download=`${nm}_Stufe${S.progression.level}.json`;a.click();URL.revokeObjectURL(a.href);toast('Charakterbogen exportiert (.json)');break;}
    case 'import-json': $('fileImport').click(); break;
    case 'open-pw-library': {
      UI.modal='powerLibrary';
      PWLIB.confirmDelPackId='';
      PWLIB.selectedPackId='';
      PWLIB.openCats={};
      PWLIB.openPacks={};
      PWLIB.openAugFolders={};
      PWLIB.filterArt='';
      PWLIB.filterGroup='';
      PWLIB.filterTier='';
      PWLIB.inspectKey='';
      PWLIB.previewId='';
      PWLIB.newSecOpen=false;
      PWLIB.newSecName='';
      PWLIB.newSecParentId='';
      PWLIB.newSecForKey='';
      clearPwLibSelection();
      if(!CLOUD.isAdmin&&PWLIB.tab==='admin') PWLIB.tab='basis';
      renderModal();
      fetchPowerLibrary(false);
      break;
    }
    case 'pwlib-tab': {
      const nextTab=String(el.dataset.tab||'basis');
      PWLIB.tab=(nextTab==='admin'&&!CLOUD.isAdmin)?'basis':nextTab;
      PWLIB.confirmDelPackId='';
      PWLIB.adminEdit=null;
      PWLIB.filterArt='';
      PWLIB.filterGroup='';
      PWLIB.filterTier='';
      PWLIB.inspectKey='';
      PWLIB.previewId='';
      PWLIB.pendingImport=null;
      PWLIB.newSecOpen=false;
      PWLIB.newSecName='';
      PWLIB.newSecParentId='';
      PWLIB.newSecForKey='';
      renderModal();
      break;
    }
    case 'pwlib-reload': {
      await fetchPowerLibrary(true);
      toast(PWLIB.error?`⚠️ ${PWLIB.error}`:`Bibliothek aktualisiert (${getAllLibraryPacks().length} Pakete)`);
      break;
    }
    case 'pwlib-sync-basis': {
      const mode=el.dataset.mode==='updateExisting'?'updateExisting':'skipExisting';
      await fetchAndSyncBasisPowers(mode,{targetSectionId:PWLIB.targetSecId});
      if(UI.modal==='powerLibrary') renderModal();
      break;
    }
    case 'pwlib-toggle-opts': {
      PWLIB.optsOpen=!PWLIB.optsOpen;
      renderModal();
      break;
    }
    case 'pwlib-set-tier': {
      PWLIB.filterTier=String(el.dataset.tier||'');
      PWLIB.inspectKey='';
      renderModal();
      break;
    }
    case 'pwlib-set-art': {
      PWLIB.filterArt=String(el.dataset.art||'');
      PWLIB.inspectKey='';
      renderModal();
      break;
    }
    case 'pwlib-set-group': {
      PWLIB.filterGroup=String(el.dataset.group||'');
      PWLIB.inspectKey='';
      renderModal();
      break;
    }
    case 'pwlib-clear-search': {
      PWLIB.search='';
      PWLIB.inspectKey='';
      renderModal();
      const sInp=$('pwlibSearchInp');
      if(sInp) sInp.focus({preventScroll:true});
      break;
    }
    case 'pwlib-inspect': {
      const key=String(el.dataset.key||'');
      const isNarrow=(typeof window!=='undefined'&&typeof window.matchMedia==='function')?window.matchMedia('(max-width: 899px)').matches:isMobileLayout();
      if(isNarrow&&PWLIB.inspectKey===key){
        PWLIB.inspectKey='';
      }else{
        PWLIB.inspectKey=key;
      }
      PWLIB.previewId=PWLIB.inspectKey;
      refreshPwLibListDOM();
      break;
    }
    case 'pwlib-select-visible': {
      let items=[];
      try{
        const raw=String(el.dataset.items||'[]');
        const parsed=JSON.parse(raw);
        if(Array.isArray(parsed)) items=parsed;
      }catch(_e){ items=[]; }
      if(!items.length) break;
      const allSel=items.every(x=>Boolean(x.kind==='augment'?PWLIB.selAugIds?.[x.id]:PWLIB.selPwIds?.[x.id]));
      items.forEach(x=>{
        const map=x.kind==='augment'?(PWLIB.selAugIds||(PWLIB.selAugIds={})):(PWLIB.selPwIds||(PWLIB.selPwIds={}));
        if(allSel) delete map[x.id];
        else map[x.id]=true;
      });
      refreshPwLibListDOM();
      break;
    }
    case 'pwlib-toggle-preview': {
      const key=String(el.dataset.key||'');
      PWLIB.previewId=(PWLIB.previewId===key)?'':key;
      PWLIB.inspectKey=PWLIB.previewId;
      refreshPwLibListDOM();
      break;
    }
    case 'pwlib-clear-sel': {
      clearPwLibSelection();
      refreshPwLibListDOM();
      break;
    }
    case 'pwlib-quick-import': {
      const pid=String(el.dataset.pack||''), kind=String(el.dataset.kind||''), id=String(el.dataset.id||'');
      const allPacks=getAllLibraryPacks();
      const pk=allPacks.find(p=>p.id===pid);
      if(!pk||!id){toast('⚠️ Eintrag nicht gefunden.');break;}
      const itemObj=(kind==='augment'?(pk.augments||[]):(pk.powers||[])).find(x=>x&&String(x.id||'')===id)||null;
      startPwLibImport({
        label:String(itemObj?.name||pk.name||'Eintrag'),
        jobs:[{
          pack:pk,
          opts:buildPwLibJobOpts({
            onlySectionIds:[],
            onlyPowerIds:kind==='power'?[id]:[],
            onlyAugmentIds:kind==='augment'?[id]:[],
            allPacks
          })
        }],
        clearSelAfter:false
      });
      break;
    }
    case 'pwlib-import-selected-all': {
      const allPacks=getAllLibraryPacks();
      const selSec=PWLIB.selSecIds||{}, selPw=PWLIB.selPwIds||{}, selAug=PWLIB.selAugIds||{};
      const jobs=[];
      allPacks.forEach(pk=>{
        const secIdSet=new Set((pk.sections||[]).map(s=>String(s.id||'')));
        const pwIdSet=new Set((pk.powers||[]).map(p=>String(p.id||'')));
        const augIdSet=new Set((pk.augments||[]).map(a=>String(a.id||'')));
        const onlySectionIds=Object.keys(selSec).filter(k=>selSec[k]&&secIdSet.has(k));
        const onlyPowerIds=Object.keys(selPw).filter(k=>selPw[k]&&pwIdSet.has(k));
        const onlyAugmentIds=Object.keys(selAug).filter(k=>selAug[k]&&augIdSet.has(k));
        if(!onlySectionIds.length&&!onlyPowerIds.length&&!onlyAugmentIds.length) return;
        jobs.push({
          pack:pk,
          opts:buildPwLibJobOpts({onlySectionIds,onlyPowerIds,onlyAugmentIds,allPacks})
        });
      });
      if(!jobs.length){toast('Bitte zuerst mindestens einen Eintrag auswählen.');break;}
      startPwLibImport({label:'Auswahl',jobs,clearSelAfter:true});
      break;
    }
    case 'pwlib-toggle-cat': {
      const cat=String(el.dataset.cat||'');
      if(!cat) break;
      if(!PWLIB.openCats) PWLIB.openCats={};
      PWLIB.openCats[cat]=!(el.dataset.open==='1');
      refreshPwLibListDOM();
      break;
    }
    case 'pwlib-select-pack': {
      const pid=String(el.dataset.id||'');
      if(!pid) break;
      if(!PWLIB.openPacks) PWLIB.openPacks={};
      const nextOpen=!(el.dataset.open==='1');
      PWLIB.openPacks[pid]=nextOpen;
      PWLIB.selectedPackId=nextOpen?pid:(PWLIB.selectedPackId===pid?'':PWLIB.selectedPackId);
      refreshPwLibListDOM();
      break;
    }
    case 'pwlib-toggle-aug-folder': {
      const fkey=String(el.dataset.fkey||'');
      if(!fkey) break;
      if(!PWLIB.openAugFolders) PWLIB.openAugFolders={};
      PWLIB.openAugFolders[fkey]=!(el.dataset.open==='1');
      refreshPwLibListDOM();
      break;
    }
    case 'pwlib-toggle-aug-folder-all': {
      const packId=String(el.dataset.pack||''), pwId=String(el.dataset.power||'');
      const allPacks=getAllLibraryPacks();
      const pk=allPacks.find(p=>p.id===packId);
      if(!pk) break;
      const ids=(pk.augments||[]).filter(a=>a&&!a.isGeneric&&String(a.parentPowerId||'')===pwId).map(a=>String(a.id||'')).filter(Boolean);
      if(!ids.length) break;
      const allSel=ids.every(id=>Boolean(PWLIB.selAugIds?.[id]));
      ids.forEach(id=>{if(allSel) delete PWLIB.selAugIds[id]; else PWLIB.selAugIds[id]=true;});
      refreshPwLibListDOM();
      break;
    }
    case 'pwlib-toggle-sel': {
      const kind=el.dataset.kind||'', id=String(el.dataset.id||''), packId=String(el.dataset.pack||PWLIB.selectedPackId||'');
      if(!id) break;
      if(kind==='section'){
        const pk=getAllLibraryPacks().find(p=>p.id===packId);
        if(!pk) break;
        const next=!Boolean(PWLIB.selSecIds[id]);
        const secs=Array.isArray(pk.sections)?pk.sections:[];
        const pws=Array.isArray(pk.powers)?pk.powers:[];
        const secIdSet=new Set([id]), queue=[id];
        while(queue.length){
          const cur=queue.shift();
          secs.forEach(s=>{if(s&&String(s.parentSectionId||'')===cur&&!secIdSet.has(String(s.id||''))){secIdSet.add(String(s.id));queue.push(String(s.id));}});
        }
        const augs=Array.isArray(pk.augments)?pk.augments:[];
        const pwIdSet=new Set();
        secIdSet.forEach(sid=>{if(next)PWLIB.selSecIds[sid]=true;else delete PWLIB.selSecIds[sid];});
        pws.forEach(p=>{if(p&&secIdSet.has(String(p.sectionId||''))){const pid=String(p.id||'');pwIdSet.add(pid);if(next)PWLIB.selPwIds[pid]=true;else delete PWLIB.selPwIds[pid];}});
        augs.forEach(a=>{if(!a)return;const aid=String(a.id||''),ppid=String(a.parentPowerId||''),sid=String(a.sectionId||'');if(aid&&((ppid&&pwIdSet.has(ppid))||(!ppid&&sid&&secIdSet.has(sid)))){if(next)PWLIB.selAugIds[aid]=true;else delete PWLIB.selAugIds[aid];}});
      }else if(kind==='power'){
        if(PWLIB.selPwIds[id]) delete PWLIB.selPwIds[id]; else PWLIB.selPwIds[id]=true;
      }else if(kind==='augment'){
        if(PWLIB.selAugIds[id]) delete PWLIB.selAugIds[id]; else PWLIB.selAugIds[id]=true;
      }
      refreshPwLibListDOM();
      break;
    }
    case 'pwlib-import-pack': {
      const pid=String(el.dataset.id||PWLIB.selectedPackId||'');
      const allPacks=getAllLibraryPacks();
      const pk=allPacks.find(p=>p.id===pid);
      if(!pk){toast('⚠️ Paket nicht gefunden.');break;}
      startPwLibImport({label:pk.name,jobs:[{pack:pk,opts:buildPwLibJobOpts({allPacks})}],clearSelAfter:true});
      break;
    }
    case 'pwlib-import-sec': {
      const pid=String(el.dataset.pack||PWLIB.selectedPackId||''), secId=String(el.dataset.sec||'');
      const allPacks=getAllLibraryPacks();
      const pk=allPacks.find(p=>p.id===pid);
      if(!pk||!secId){toast('⚠️ Sektion nicht gefunden.');break;}
      const secObj=(pk.sections||[]).find(s=>s&&String(s.id||'')===secId)||null;
      startPwLibImport({label:String(secObj?.name||pk.name||'Sektion'),jobs:[{pack:pk,opts:buildPwLibJobOpts({onlySectionIds:[secId],allPacks})}],clearSelAfter:true});
      break;
    }
    case 'pwlib-import-selected': {
      const pid=String(el.dataset.id||PWLIB.selectedPackId||'');
      const allPacks=getAllLibraryPacks();
      const pk=allPacks.find(p=>p.id===pid);
      if(!pk){toast('⚠️ Paket nicht gefunden.');break;}
      const secIdSet=new Set((pk.sections||[]).map(s=>String(s.id||'')));
      const pwIdSet=new Set((pk.powers||[]).map(p=>String(p.id||'')));
      const packAugIdSet=new Set((pk.augments||[]).map(a=>String(a.id||'')));
      const onlySectionIds=Object.keys(PWLIB.selSecIds||{}).filter(k=>PWLIB.selSecIds[k]&&secIdSet.has(k));
      const onlyPowerIds=Object.keys(PWLIB.selPwIds||{}).filter(k=>PWLIB.selPwIds[k]&&pwIdSet.has(k));
      const onlyAugmentIds=Object.keys(PWLIB.selAugIds||{}).filter(k=>PWLIB.selAugIds[k]&&packAugIdSet.has(k));
      if(!onlySectionIds.length&&!onlyPowerIds.length&&!onlyAugmentIds.length){toast('Bitte zuerst mindestens eine Sektion, Kraft oder ein Augment auswählen.');break;}
      startPwLibImport({label:pk.name,jobs:[{pack:pk,opts:buildPwLibJobOpts({onlySectionIds,onlyPowerIds,onlyAugmentIds,allPacks})}],clearSelAfter:true});
      break;
    }
    case 'pwlib-confirm-import': {
      const pend=PWLIB.pendingImport;
      if(!pend||!Array.isArray(pend.jobs)||!pend.jobs.length){PWLIB.pendingImport=null;refreshPwLibFooterDOM();break;}
      const rawMode=String(el.dataset.mode||'replaceInPlace');
      const mode=['replaceInPlace','renameOld','renameNew','skipExisting'].includes(rawMode)?rawMode:'replaceInPlace';
      executePwLibImportJobs({label:pend.label,jobs:pend.jobs,mode,clearSelAfter:Boolean(pend.clearSelAfter)});
      break;
    }
    case 'pwlib-cancel-import': {
      PWLIB.pendingImport=null;
      refreshPwLibFooterDOM();
      break;
    }
    case 'pwlib-open-new-sec': {
      PWLIB.newSecOpen=true;
      PWLIB.newSecForKey=String(el.dataset.forKey||'');
      PWLIB.newSecName='';
      PWLIB.newSecParentId='';
      PWLIB.pendingImport=null;
      refreshPwLibFooterDOM();
      setTimeout(()=>$('pwlibNewSecNameInp')?.focus({preventScroll:true}),10);
      break;
    }
    case 'pwlib-cancel-new-sec': {
      PWLIB.newSecOpen=false;
      PWLIB.newSecName='';
      PWLIB.newSecParentId='';
      PWLIB.newSecForKey='';
      refreshPwLibFooterDOM();
      break;
    }
    case 'pwlib-create-sec': {
      createPwLibTargetSection();
      break;
    }
    case 'pwlib-admin-pick-pack': {
      if(!CLOUD.isAdmin) break;
      PWLIB.adminPackId=String(el.dataset.id||'');
      PWLIB.adminEdit=null;
      PWLIB.confirmDelPackId='';
      renderModal();
      break;
    }
    case 'pwlib-admin-toggle-newpack': {
      if(!CLOUD.isAdmin) break;
      PWLIB.adminNewPackOpen=!PWLIB.adminNewPackOpen;
      renderModal();
      break;
    }
    case 'pwlib-admin-toggle-publish': {
      if(!CLOUD.isAdmin) break;
      PWLIB.adminPublishOpen=!PWLIB.adminPublishOpen;
      renderModal();
      break;
    }
    case 'pwlib-admin-create-pack': {
      if(!CLOUD.isAdmin){toast('🔒 Nur der Admin kann Bibliotheks-Pakete erstellen.');break;}
      const nm=String(PWLIB.adminNewPackName||'').trim();
      if(!nm){toast('⚠️ Bitte einen Paketnamen eingeben.');break;}
      const slug=nm.toLowerCase().replace(/[^a-z0-9äöüß]+/g,'_').replace(/^_|_$/g,'').slice(0,32)||uid();
      const newPack={
        schema:'scherbensturm_power_pack_v1',
        id:`pack_${slug}_${uid().slice(0,5)}`,
        name:nm,
        category:String(PWLIB.adminNewPackCat||'Allgemein').trim()||'Allgemein',
        description:String(PWLIB.adminNewPackDesc||'').trim(),
        isBasisPack:false,
        isGenericPack:false,
        updatedAt:stamp(),
        sections:[],
        powers:[],
        augments:[]
      };
      const ok=await publishPackToCloudLibrary(newPack);
      if(ok){
        PWLIB.adminPackId=newPack.id;
        PWLIB.adminNewPackOpen=false;
        PWLIB.adminNewPackName='';
        PWLIB.adminNewPackDesc='';
        renderModal();
      }
      break;
    }
    case 'pwlib-admin-new-item': {
      if(!CLOUD.isAdmin) break;
      const packId=String(el.dataset.pack||PWLIB.adminPackId||'');
      const kind=String(el.dataset.kind||'power');
      const isGen=(kind==='generic');
      PWLIB.adminEdit={
        mode:'new',
        packId,
        kind,
        itemId:'',
        draft:{
          id:(isGen?'gen_aug_':'lib_')+uid(),
          name:'',
          tier:isGen?'marginal':(kind==='power'?'fundamental':'marginal'),
          req:'-',
          art:kind==='power'?'Hauptaktion':'',
          arts:kind==='power'?['Hauptaktion']:[],
          actionSubs:[],
          parentPowerId:'',
          isGeneric:isGen,
          genericGroup:isGen?'Bewegung':'',
          genericCond:isGen?'':'',
          allowDuplicate:false,
          desc:'',
          effects:'',
          notes:''
        }
      };
      renderModal();
      break;
    }
    case 'pwlib-admin-edit-item': {
      if(!CLOUD.isAdmin) break;
      const packId=String(el.dataset.pack||''), kind=String(el.dataset.kind||''), id=String(el.dataset.id||'');
      const pk=getAllLibraryPacks().find(p=>p.id===packId);
      if(!pk) break;
      const list=kind==='power'?(pk.powers||[]):(pk.augments||[]);
      const found=list.find(x=>x&&String(x.id||'')===id);
      if(!found) break;
      PWLIB.adminEdit={
        mode:'edit',
        packId,
        kind,
        itemId:id,
        draft:clone(found)
      };
      renderModal();
      break;
    }
    case 'pwlib-admin-edit-cancel': {
      PWLIB.adminEdit=null;
      renderModal();
      break;
    }
    case 'pwlib-admin-ed-art': {
      if(!CLOUD.isAdmin||!PWLIB.adminEdit?.draft) break;
      const val=String(el.dataset.val||'');
      const dr=PWLIB.adminEdit.draft;
      const cur=Array.isArray(dr.arts)&&dr.arts.length?[...dr.arts]:(dr.art?[dr.art]:[]);
      const idx=cur.indexOf(val);
      if(idx>=0){if(cur.length>1) cur.splice(idx,1);}else cur.push(val);
      dr.arts=cur;
      dr.art=cur[0]||'Hauptaktion';
      renderModal();
      break;
    }
    case 'pwlib-admin-ed-sub': {
      if(!CLOUD.isAdmin||!PWLIB.adminEdit?.draft) break;
      const val=String(el.dataset.val||'');
      const dr=PWLIB.adminEdit.draft;
      const cur=Array.isArray(dr.actionSubs)?[...dr.actionSubs]:[];
      const idx=cur.indexOf(val);
      if(idx>=0) cur.splice(idx,1); else cur.push(val);
      dr.actionSubs=cur;
      renderModal();
      break;
    }
    case 'pwlib-admin-edit-save': {
      if(!CLOUD.isAdmin){toast('🔒 Nur der Admin kann die Bibliothek bearbeiten.');break;}
      const ed=PWLIB.adminEdit;
      if(!ed||!ed.draft) break;
      const dr=clone(ed.draft);
      dr.name=String(dr.name||'').trim();
      if(!dr.name){toast('⚠️ Bitte einen Namen angeben.');break;}
      const pkRaw=getAllLibraryPacks().find(p=>p.id===ed.packId);
      if(!pkRaw){toast('⚠️ Paket nicht gefunden.');break;}
      const nextPack=stripLibraryPackMeta(pkRaw);
      const isPower=(ed.kind==='power');
      const isGen=(ed.kind==='generic'||Boolean(nextPack.isGenericPack));
      const toHtml=v=>String(v||'').trim().replace(/\n/g,'<br>');
      dr.desc=toHtml(dr.desc);
      dr.effects=toHtml(dr.effects);
      dr.rules=toHtml(dr.rules!==undefined?dr.rules:dr.notes);
      dr.notes=toHtml(dr.notes);
      dr.templateId=dr.templateId||dr.id;
      if(isGen){
        dr.isGeneric=true;
        dr.parentPowerId='';
        dr.genericGroup=String(dr.genericGroup||'Allgemein').trim()||'Allgemein';
        dr.genericCond=String(dr.genericCond||'').trim();
        dr.allowDuplicate=Boolean(dr.allowDuplicate);
        if(!Array.isArray(nextPack.sections)) nextPack.sections=[];
        let grpSec=nextPack.sections.find(s=>s&&String(s.name||'').trim().toLowerCase()===dr.genericGroup.toLowerCase());
        if(!grpSec){
          grpSec={id:'sec_gen_'+uid(),name:dr.genericGroup,color:'',bgColor:'',collapsed:false,filterArt:'',parentSectionId:''};
          nextPack.sections.push(grpSec);
        }
        dr.sectionId=grpSec.id;
      }else if(!isPower){
        dr.isGeneric=false;
        dr.allowDuplicate=Boolean(dr.allowDuplicate);
      }
      const listKey=isPower?'powers':'augments';
      if(!Array.isArray(nextPack[listKey])) nextPack[listKey]=[];
      if(ed.mode==='edit'){
        const idx=nextPack[listKey].findIndex(x=>x&&String(x.id||'')===ed.itemId);
        if(idx>=0) nextPack[listKey][idx]=dr; else nextPack[listKey].push(dr);
      }else{
        nextPack[listKey].push(dr);
      }
      const ok=await publishPackToCloudLibrary(nextPack);
      if(ok){
        PWLIB.adminEdit=null;
        renderModal();
      }
      break;
    }
    case 'pwlib-admin-del-item': {
      if(!CLOUD.isAdmin) break;
      const packId=String(el.dataset.pack||''), kind=String(el.dataset.kind||''), id=String(el.dataset.id||'');
      const key=`item:${packId}:${id}`;
      if(PWLIB.confirmDelPackId!==key){
        PWLIB.confirmDelPackId=key;
        renderModal();
        break;
      }
      PWLIB.confirmDelPackId='';
      const pkRaw=getAllLibraryPacks().find(p=>p.id===packId);
      if(!pkRaw) break;
      const nextPack=stripLibraryPackMeta(pkRaw);
      if(kind==='power'){
        nextPack.powers=(nextPack.powers||[]).filter(p=>p&&String(p.id||'')!==id);
      }else{
        nextPack.augments=(nextPack.augments||[]).filter(a=>a&&String(a.id||'')!==id);
      }
      await publishPackToCloudLibrary(nextPack);
      renderModal();
      break;
    }
    case 'pwlib-download-full-repo-json': {
      if(!CLOUD.isAdmin){toast('🔒 Nur für Admins verfügbar.');break;}
      const merged=getAllLibraryPacks().map(stripLibraryPackMeta);
      const repoPayload={schema:'scherbensturm_power_library_v1',updatedAt:stamp(),packs:merged};
      downloadPowerPackJson(repoPayload,'powers-library');
      toast(`📥 Komplette powers-library.json (${merged.length} Pakete) heruntergeladen!`);
      break;
    }
    case 'pwlib-publish-cloud': {
      if(!CLOUD.isAdmin){toast('🔒 Nur der Admin kann hier Pakete veröffentlichen.');break;}
      const pack=buildAdminDraftPack();
      if(!pack.sections.length&&!pack.powers.length&&!pack.augments.length){toast('⚠️ Die gewählte Quelle enthält keine Sektionen, Kräfte oder Augmente.');break;}
      await publishPackToCloudLibrary(pack);
      break;
    }
    case 'pwlib-download-repo-json': {
      if(!CLOUD.isAdmin){toast('🔒 Nur für Admins verfügbar.');break;}
      const newPack=stripLibraryPackMeta(buildAdminDraftPack());
      if(!newPack.sections.length&&!newPack.powers.length&&!newPack.augments.length){toast('⚠️ Die gewählte Quelle enthält keine Sektionen, Kräfte oder Augmente.');break;}
      const existing=getAllLibraryPacks().map(stripLibraryPackMeta);
      const idx=existing.findIndex(p=>p&&(p.id===newPack.id||(newPack.isBasisPack&&p.isBasisPack)));
      if(idx>=0) existing[idx]=newPack; else existing.push(newPack);
      const repoPayload={schema:'scherbensturm_power_library_v1',updatedAt:stamp(),packs:existing};
      downloadPowerPackJson(repoPayload,'powers-library');
      toast(`📥 powers-library.json mit „${newPack.name}“ heruntergeladen!`);
      break;
    }
    case 'pwlib-del-cloud': {
      if(!CLOUD.isAdmin) break;
      const pid=String(el.dataset.id||'');
      if(!pid) break;
      if(PWLIB.confirmDelPackId===pid){
        PWLIB.confirmDelPackId='';
        await deletePackFromCloudLibrary(pid);
      }else{
        PWLIB.confirmDelPackId=pid;
        renderModal();
      }
      break;
    }
    case 'pwlib-cancel-del-cloud': PWLIB.confirmDelPackId=''; renderModal(); break;
    case 'export-pw-all': {
      const pack=buildPowerExportPack({mode:'all'});
      if(!pack.sections.length&&!pack.powers.length&&!pack.augments.length){toast('ℹ️ Keine Kräfte, Augmente oder Sektionen zum Exportieren vorhanden.');break;}
      downloadPowerPackJson(pack);
      toast(`📤 Paket „${pack.name}“ (${pack.powers.length} Kräfte, ${pack.augments.length} Augm.) exportiert!`);
      break;
    }
    case 'export-pw-sec': {
      const secId=String(el.dataset.id||'');
      const pack=buildPowerExportPack({mode:'section',sectionId:secId});
      if(!pack.sections.length){toast('⚠️ Sektion nicht gefunden.');break;}
      downloadPowerPackJson(pack);
      toast(`📤 Sektion „${pack.name}“ (${pack.sections.length} Sekt., ${pack.powers.length} Kräfte, ${pack.augments.length} Augm.) exportiert!`);
      break;
    }
    case 'export-pw-item': {
      const kind=el.dataset.kind==='augment'?'augment':'power', id=String(el.dataset.id||'');
      const pack=buildPowerExportPack({mode:'item',kind,id});
      if(!pack.powers.length&&!pack.augments.length){toast('⚠️ Eintrag nicht gefunden.');break;}
      downloadPowerPackJson(pack);
      toast(`📤 ${kind==='augment'?'Augment':'Kraft'} „${pack.name}“ exportiert!`);
      break;
    }
    case 'open-pw-text-export': {
      const scope=['all','filtered','section','item'].includes(el.dataset.scope)?el.dataset.scope:'all';
      const prev=UI.pwTextExport||{includeAugs:true,includeBasis:false,showFormulas:false,showCosts:true};
      const nonBasisCnt=(S.powers||[]).filter(p=>p&&p.tier!=='basisaktion').length+(S.augments||[]).length;
      UI.pwTextExport={
        scope,
        sectionId:scope==='section'?String(el.dataset.id||''):(prev.sectionId||''),
        kind:scope==='item'?(el.dataset.kind==='augment'?'augment':'power'):(prev.kind||'power'),
        id:scope==='item'?String(el.dataset.id||''):(prev.id||''),
        includeAugs:prev.includeAugs!==false,
        includeBasis:nonBasisCnt===0?true:Boolean(prev.includeBasis),
        showFormulas:Boolean(prev.showFormulas),
        showCosts:prev.showCosts!==false
      };
      UI.modal='powerTextExport';
      renderModal();
      break;
    }
    case 'pw-txtexp-scope': {
      if(!UI.pwTextExport) UI.pwTextExport={scope:'all',sectionId:'',kind:'power',id:'',includeAugs:true,includeBasis:false,showFormulas:false,showCosts:true};
      const sc=String(el.dataset.scope||'all');
      if(['all','filtered','section','item'].includes(sc)) UI.pwTextExport.scope=sc;
      renderModal();
      break;
    }
    case 'pw-txtexp-toggle': {
      if(!UI.pwTextExport) UI.pwTextExport={scope:'all',sectionId:'',kind:'power',id:'',includeAugs:true,includeBasis:false,showFormulas:false,showCosts:true};
      const f=String(el.dataset.field||'');
      if(['includeAugs','includeBasis','showFormulas','showCosts'].includes(f)){
        UI.pwTextExport[f]=Boolean(el.checked);
        renderModal();
      }
      break;
    }
    case 'copy-pw-text-export': {
      const ta=$('pwTextExportArea');
      const txt=ta?ta.value:formatPowersAsPlainText(UI.pwTextExport||{}).text;
      if(!txt){toast('ℹ️ Kein Text zum Kopieren vorhanden.');break;}
      const fallbackCopy=()=>{
        if(ta){ta.focus();ta.select();try{document.execCommand('copy');toast('📋 Kräfte-Text in die Zwischenablage kopiert!');return;}catch{}}
        toast('⚠️ Konnte nicht automatisch kopieren – bitte Text markieren und kopieren.');
      };
      if(navigator.clipboard?.writeText){
        navigator.clipboard.writeText(txt).then(()=>toast('📋 Kräfte-Text in die Zwischenablage kopiert!')).catch(fallbackCopy);
      }else{
        fallbackCopy();
      }
      break;
    }
    case 'download-pw-text-export': {
      const res=formatPowersAsPlainText(UI.pwTextExport||{});
      const blob=new Blob([res.text],{type:'text/plain;charset=utf-8'});
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download=res.filename||'kraefte.txt';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),1500);
      toast(`💾 Text-Export „${a.download}“ gespeichert!`);
      break;
    }
    case 'pwlib-pick-file': $('filePwImport')?.click(); break;
    case 'new-sheet-ask': UI.confirmNew=true; renderModal(); break;
    case 'new-sheet-no': UI.confirmNew=false; renderModal(); break;
    case 'new-sheet-yes': await flushBeforeCharacterSwitch(); CLOUD.viewingRemote=false; CLOUD.remoteCharId=''; setS(defaultState()); if(CLOUD.currentUser) S.owner=CLOUD.currentUser; UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null; UI.confirmNew=false; syncBodyScrollLock(); applySessionTheme({allowSheetFallback:false,forSheet:true}); resetCloudSyncState({clearMeta:true,status:'saved',lastSyncTs:''}); exitLobbyNeutralDice(); renderAll(false); toast('Neuer Charakterbogen geladen'); break;
  }
});

document.addEventListener('focusin',e=>{if(e.target.dataset?.cres==='name') e.target.dataset.prevCres=cresName();if(e.target.dataset?.exsec?.endsWith(':name')){const id=e.target.dataset.exsec.split(':')[0],ex=(S.extraSecList||[]).find(x=>x.id===id);if(ex)e.target.dataset.prevExName=getExtraSecName(ex);}if(e.target.dataset?.sk?.endsWith(':name')){const id=e.target.dataset.sk.split(':')[0],sk=S.skills.find(x=>x.id===id);if(sk)e.target.dataset.prevSkName=String(sk.name||'').trim();}if(e.target.dataset?.pwf?.endsWith(':name')){const [kind,id]=e.target.dataset.pwf.split(':'),it=findPwItem(kind,id);if(it)e.target.dataset.prevName=String(it.name||'');}});

document.addEventListener('input',e=>{
  if(isSheetReadOnlyNow()&&isInsideSheetSurface(e.target)&&!isRoAllowedControl(e.target)){
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if(e.target?.dataset?.adminCharSearch){
    CLOUD.adminCharSearch=String(e.target.value||'');
    refreshAdminCharsListDOM();
    return;
  }
  if(e.target?.dataset?.recoveryCampName){
    const cid=String(e.target.dataset.recoveryCampName||'').trim();
    if(cid){
      if(!UI.adminRecoveryNames||typeof UI.adminRecoveryNames!=='object') UI.adminRecoveryNames={};
      UI.adminRecoveryNames[cid]=String(e.target.value||'');
    }
    return;
  }
  if(handleWgGridSliderInput(e.target)) return;
  if(e.target?.dataset?.woundDraft){
    if(!UI.woundDraft||typeof UI.woundDraft!=='object') UI.woundDraft={open:true,kind:'wound',severity:'light',dmgType:'',location:'',source:'',note:''};
    const fld=e.target.dataset.woundDraft;
    if(['dmgType','location','source','note'].includes(fld)){
      UI.woundDraft[fld]=String(e.target.value||'');
    }
    return;
  }
  if(e.target?.dataset?.woundNote){
    if(CLOUD.viewingRemote) return;
    const wid=String(e.target.dataset.woundNote||'');
    const w=(S.wounds||[]).find(x=>x&&x.id===wid);
    if(w){
      w.note=String(e.target.value||'').slice(0,600);
      saveSoon();
    }
    return;
  }
  if(e.target?.dataset?.woundEdit){
    if(CLOUD.viewingRemote) return;
    const raw=String(e.target.dataset.woundEdit||'');
    const sep=raw.lastIndexOf(':');
    if(sep>0){
      const wid=raw.slice(0,sep), fld=raw.slice(sep+1);
      const w=(S.wounds||[]).find(x=>x&&x.id===wid);
      if(w&&['dmgType','location','source'].includes(fld)){
        const maxLen=fld==='dmgType'?60:(fld==='location'?80:110);
        w[fld]=String(e.target.value||'').slice(0,maxLen);
        saveSoon();
      }
    }
    return;
  }
  if(e.target?.dataset?.formField){
    if(CLOUD.viewingRemote) return;
    const raw=String(e.target.dataset.formField||'');
    const sep=raw.lastIndexOf(':');
    if(sep>0){
      const fid=raw.slice(0,sep), fld=raw.slice(sep+1);
      const fs=ensureSheetFormsReady(S);
      const fm=fs.items.find(f=>f&&f.id===fid);
      if(fm){
        if(fld==='name') fm.name=String(e.target.value||'').slice(0,48);
        else if(fld==='icon') fm.icon=String(e.target.value||'').trim().slice(0,8);
        else if(fld==='color') fm.color=isHex(e.target.value)?e.target.value:'';
        renderHeader();
        saveSoon();
      }
    }
    return;
  }
  if(e.target?.dataset?.atagField&&UI.editArmorTagDraft){
    const f=e.target.dataset.atagField;
    if(f==='name'||f==='desc') UI.editArmorTagDraft[f]=e.target.value;
    return;
  }
  if(e.target?.dataset?.atagMod&&UI.editArmorTagDraft&&Array.isArray(UI.editArmorTagDraft.mods)){
    const [idxRaw,f]=e.target.dataset.atagMod.split(':');
    const mod=UI.editArmorTagDraft.mods[toInt(idxRaw,-1)];
    if(mod&&e.target.tagName!=='SELECT'&&e.target.type!=='checkbox'){
      if(f==='val') mod.val=mod.type==='stat'&&mod.target==='moveBase'?toFlt(e.target.value,0):toInt(e.target.value,0);
      else if(f==='dmgType'||f==='skillName'||f==='sitLabel') mod[f]=e.target.value;
    }
    return;
  }
  if(e.target?.dataset?.iniCustom){
    const f=e.target.dataset.iniCustom;
    if(f==='name') INI.customName=e.target.value;
    else if(f==='ini') INI.customIni=e.target.value;
    return;
  }
  if(e.target?.dataset?.combatOfferInp){
    const oid=e.target.dataset.combatOfferInp;
    const of=(DUEL.damageOffers||[]).find(x=>x&&x.offerId===oid);
    if(of){
      of.editOpen=true;
      of.editAmount=Math.max(0,toInt(e.target.value,0));
    }
    return;
  }
  if(e.target?.dataset?.glossSearch){
    UI.glossSearch=e.target.value;
    updateInfoGlossaryGridDOM();
    return;
  }
  const pnEl=e.target?.closest?.('[data-pn-field],[data-pn-item]')||e.target;
  if(pnEl?.dataset?.pnField){
    if(!CLOUD.isAdmin||!PATCHNOTES.draft) return;
    const f=pnEl.dataset.pnField;
    if(f==='intro'){
      PATCHNOTES.draft.intro=pnEl.isContentEditable?cleanInlineStyles(pnEl.innerHTML):pnEl.value;
      if(pnEl.dataset.pnBoxh) syncPatchnoteAutogrowBox(pnEl,{fromInput:true});
    }else if(f==='title'||f==='version'||f==='ts'){
      PATCHNOTES.draft[f]=pnEl.value;
    }
    return;
  }
  if(pnEl?.dataset?.pnItem){
    if(!CLOUD.isAdmin||!PATCHNOTES.draft||!Array.isArray(PATCHNOTES.draft.items)) return;
    const [idxStr,field]=pnEl.dataset.pnItem.split(':');
    const idx=toInt(idxStr,-1);
    if(idx>=0&&idx<PATCHNOTES.draft.items.length){
      if(field==='heading'){
        PATCHNOTES.draft.items[idx].heading=pnEl.value;
      }else if(field==='text'){
        PATCHNOTES.draft.items[idx].text=pnEl.isContentEditable?cleanInlineStyles(pnEl.innerHTML):pnEl.value;
        if(pnEl.dataset.pnBoxh) syncPatchnoteAutogrowBox(pnEl,{fromInput:true});
      }
    }
    return;
  }
  if(e.target?.dataset?.pwlibEd && CLOUD.isAdmin && PWLIB.adminEdit?.draft){
    PWLIB.adminEdit.draft[e.target.dataset.pwlibEd]=e.target.value;
    return;
  }
  if(e.target?.dataset?.pwlibInp){
    const f=e.target.dataset.pwlibInp;
    PWLIB[f]=e.target.value;
    if(f==='search'){
      if(!String(PWLIB.search||'').trim()){PWLIB.openCats={};PWLIB.openPacks={};PWLIB.openAugFolders={};}
      if(PWLIB.tab==='admin'){
        const pos=e.target.selectionStart;
        renderModal();
        const nextInp=document.querySelector('[data-pwlib-inp="search"]');
        if(nextInp){nextInp.focus();if(pos!=null)nextInp.setSelectionRange(pos,pos);}
      }else{
        refreshPwLibListDOM();
      }
    }
    return;
  }
  if(e.target?.dataset?.newCharItemName){
    const itemId=e.target.dataset.newCharItemName;
    const hit=(CLOUD.newCharImportItems||[]).find(it=>it&&it.id===itemId);
    if(hit) hit.name=e.target.value;
    return;
  }
  if(e.target?.id==='inpNewCharName'||e.target?.id==='inpHomeCharName'){
    CLOUD.newCharName=e.target.value;
    if(CLOUD.newCharMode==='import'){
      if(Array.isArray(CLOUD.newCharImportItems)&&CLOUD.newCharImportItems.length===1) CLOUD.newCharImportItems[0].name=e.target.value;
      updateNewCharDupHintDOM();
    }
    return;
  }
  if(e.target?.id==='inpNewCharAncestry'||e.target?.id==='inpHomeCharAnc'){CLOUD.newCharAncestry=e.target.value;return;}
  if(e.target?.id==='inpNewCharConcept'||e.target?.id==='inpHomeCharCon'){CLOUD.newCharConcept=e.target.value;return;}
  if(e.target?.id==='inpNewTplName'){CLOUD.newTemplateName=e.target.value;return;}
  if(e.target?.id==='inpNewTplAncestry'){CLOUD.newTemplateAncestry=e.target.value;return;}
  if(e.target?.id==='inpNewTplConcept'){CLOUD.newTemplateConcept=e.target.value;return;}
  if(e.target?.id==='inpNewTplCategory'){CLOUD.newTemplateCategory=e.target.value;return;}
  if(e.target?.dataset?.lobbyCharSearch){CLOUD.lobbyCharSearch=e.target.value;refreshLobbyCharsGridDOM();return;}
  if(e.target?.id==='selNewTplStance'){CLOUD.newTemplateStance=e.target.value;return;}
  if(e.target?.dataset?.gmEnemySearch){CLOUD.gmEnemySearch=e.target.value;refreshGmEnemiesGridDOM();return;}
  if(e.target?.dataset?.templateSearch){CLOUD.templateSearch=e.target.value;refreshTemplatesGridDOM();return;}
  if(e.target&&e.target.dataset?.regenOvr){
    const el=e.target, k=el.dataset.regenOvr, raw=el.value.trim();
    const M=calcActiveMods(), auto=k==='lp'?getLpRegenAuto(M):getMlpRegenAuto(M);
    const f=k==='lp'?'lpRegenOvr':'mlpRegenOvr';
    if(raw===''||raw==='-'){
      S.secondary[f]='';
    }else{
      const n=toInt(raw,auto);
      S.secondary[f]=String(Math.max(0,n));
    }
    const hasOvr=k==='lp'?hasLpRegenOvr():hasMlpRegenOvr();
    const eff=k==='lp'?getLpRegen(M):getMlpRegen(M);
    el.classList.toggle('!border-amber-400',hasOvr);
    el.classList.toggle('text-amber-300',hasOvr);
    el.classList.toggle('text-acc',!hasOvr);
    const rst=$(k==='lp'?'rst_lpRegenOvr':'rst_mlpRegenOvr');
    if(rst){rst.textContent=`(${auto})`;rst.classList.toggle('hidden',!hasOvr);}
    const r4=$(k==='lp'?'val_lpReg4':'val_mlpReg4');
    if(r4) r4.textContent=`+${eff*2} ${k==='lp'?'LP':'mLP'}`;
    const tipEl=$(k==='lp'?'tip_lpRegen':'tip_mlpRegen');
    if(tipEl) tipEl.dataset.tip=buildSecTip(k==='lp'?'lpRegen':'mlpRegen',M);
    const hp=$('hdrPills'); if(hp) hp.innerHTML=buildHdrPillsHtml(calcProg());
    save();
    return;
  }
  if(e.target&&e.target.dataset?.prepDraft){
    const dk=e.target.dataset.prepDraft;
    if(dk==='action') UI.prepDraftAction=String(e.target.value||'');
    return;
  }
  if(e.target&&e.target.dataset?.inspInp){
    S.inspiration=Math.max(0,toInt(e.target.value,0));
    if($('inspBadgeCnt')) $('inspBadgeCnt').textContent=`${S.inspiration} Stapel`;
    if($('t1StatusInspChip')) $('t1StatusInspChip').textContent=`✨ Insp. ${S.inspiration}×`;
    save();
    return;
  }
  const stEl=e.target;
  if(stEl&&stEl.dataset&&stEl.dataset.stStacks){
    const k=stEl.dataset.stStacks;
    if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
    if(!S.statusEffects[k]&&findStatusDef(k,S)) S.statusEffects[k]={active:false,stacks:1,iniDir:1,statOvr:'',advOvr:'',source:'manual',failCount:0,rulesPaused:false};
    if(S.statusEffects[k]){
      const raw=String(stEl.value||'').trim();
      if(raw!==''&&/^\d+$/.test(raw)){
        withPoolSync(()=>{S.statusEffects[k].stacks=Math.max(1,toInt(raw,1));});
        syncLiveCalculations(); renderHeader(); broadcastSheetStatuses(S);
      }
    }
    return;
  }
  if(stEl&&stEl.dataset&&stEl.dataset.cstInp){
    if(UI.custStDraft){
      const fld=stEl.dataset.cstInp;
      if(['name','icon','color','desc','maxStacksExpr'].includes(fld)){
        UI.custStDraft[fld]=String(stEl.value??'');
      }else if(fld==='defaultDurN'){
        UI.custStDraft.defaultDurN=Math.max(1,Math.min(999,toInt(stEl.value,1)));
      }
    }
    return;
  }
  if(stEl&&stEl.dataset&&stEl.dataset.cstModInp){
    if(UI.custStDraft&&Array.isArray(UI.custStDraft.modules)){
      const [mIdxRaw,fld]=stEl.dataset.cstModInp.split(':');
      const mod=UI.custStDraft.modules[toInt(mIdxRaw,-1)];
      if(mod){
        if(['val','delta','diff','advPerFail'].includes(fld)&&mod.type!=='stat'){
          mod[fld]=toInt(stEl.value,0);
        }else{
          const sVal=String(stEl.value??'');
          mod[fld]=sVal;
          if(fld==='expr'&&/^[+-]?\d+$/.test(sVal.trim())) mod.delta=toInt(sVal.trim(),0);
        }
      }
    }
    return;
  }
  if(stEl&&stEl.dataset&&stEl.dataset.stOvr){
    const [k,fld]=stEl.dataset.stOvr.split(':');
    if(!S.statusEffects) S.statusEffects=makeDefaultStatusEffects();
    if(S.statusEffects[k]){
      const raw=String(stEl.value||'').trim();
      if(raw===''||raw==='+'||raw==='-'){
        if(raw===''){
          withPoolSync(()=>{if(fld==='stat')S.statusEffects[k].statOvr='';else S.statusEffects[k].advOvr='';});
          syncLiveCalculations(); renderHeader();
        }
        return;
      }
      const num=parseInt(raw,10);
      if(!Number.isNaN(num)){
        withPoolSync(()=>{
          if(fld==='stat') S.statusEffects[k].statOvr=String(num);
          else S.statusEffects[k].advOvr=String(Math.max(0,num));
        });
        syncLiveCalculations(); renderHeader();
      }
    }
    return;
  }
  const el=e.target.closest?.('[contenteditable="true"]')||e.target, t=el;
  const val=el.isContentEditable?el.innerHTML:el.value;
  if(el.classList?.contains('autogrow')&&el.dataset.boxh){
    if(el.scrollHeight>el.clientHeight){
      el.style.height=el.scrollHeight+'px';
      const parts=el.dataset.boxh.split(':');
      if(parts[0]==='bio'){if(!S.bioBoxH)S.bioBoxH={};S.bioBoxH[parts[1]]=el.offsetHeight;}
      else{const it=findPwItem(parts[0],parts[1]);if(it)it.boxH[parts[2]]=el.offsetHeight;}
    }
  }
  if(el.dataset.bind){
    const [a,b]=el.dataset.bind.split('.');
    if(b)S[a][b]=el.value;else S[a]=el.value;
    if(a==='profile'){
      if(b==='name'){const hn=$('hdrCompactName');if(hn)hn.textContent=String(el.value||'').trim()||'Unbenannter Held';}
      if(b==='ancestry'||b==='concept'){
        const hm=$('hdrCompactMeta');
        if(hm){
          const ms=[String(S.profile.ancestry||'').trim(),String(S.profile.concept||'').trim()].filter(Boolean).join(' • ');
          hm.textContent=ms;
          hm.className=(ms?'hidden sm:block':'hidden')+' text-[10px] t-mut truncate leading-tight';
        }
      }
    }
    saveSoon();return;
  }
  if(el.dataset.bindRtf){S[el.dataset.bindRtf]=val;saveSoon();return;}
  if(t.id==='inpNewCnFolderName'){CN.newFolderName=t.value;return;}
  if(t.dataset.cnfolderName){
    const f=(S.campNoteFolders||[]).find(x=>x.id===t.dataset.cnfolderName);
    if(f&&!f.isSystem){f.name=t.value;saveSoon();}
    return;
  }
  if(t.dataset.cnFolderSel){
    ensureCampNotesStructure();
    const pg=S.campaignNotes.find(n=>n.id===t.dataset.cnFolderSel);
    const targetF=S.campNoteFolders.find(f=>f.id===t.value);
    if(pg&&targetF){
      pg.folderId=targetF.id;
      pg.isPublic=Boolean(targetF.isPublic);
      pg.updatedAt=stamp();
      syncPublicNotesAfterChange(pg);
      save(); renderCampNotes();
    }
    return;
  }
  if(t.dataset.cnTitle){
    const pg=(S.campaignNotes||[]).find(n=>n.id===t.dataset.cnTitle);
    if(pg){
      pg.title=t.value;
      pg.updatedAt=stamp();
      const tsEl=document.querySelector(`[data-cn-ts="${pg.id}"]`);
      if(tsEl) tsEl.textContent=`Zuletzt geändert: ${pg.updatedAt}`;
      syncPublicNotesAfterChange(pg);
      saveSoon();
    }
    return;
  }
  if(t.dataset.cnContent){
    const pg=(S.campaignNotes||[]).find(n=>n.id===t.dataset.cnContent);
    if(pg){
      pg.content=cleanInlineStyles(t.innerHTML);
      pg.updatedAt=stamp();
      const tsEl=document.querySelector(`[data-cn-ts="${pg.id}"]`);
      if(tsEl) tsEl.textContent=`Zuletzt geändert: ${pg.updatedAt}`;
      syncPublicNotesAfterChange(pg);
      saveSoon();
    }
    return;
  }
  if(el.dataset.lobbyCamptitle){
    const pid=el.dataset.lobbyCamptitle;
    const shared=getCampaignSharedPages(CLOUD.activeCampaignId);
    const pg=shared.find(p=>p&&p.id===pid);
    if(pg){
      pg.title=el.value;
      pg.updatedAt=stamp();
      pg.lastEditor=CLOUD.currentUser||'Admin';
      const tabTxt=document.querySelector(`[data-action="select-lobby-pubpage"][data-pagekey="camp::${pid}"] span.font-extrabold`);
      if(tabTxt) tabTxt.textContent=pg.title||'Neue Seite';
      const tsEl=document.querySelector('[data-lobby-notets]');
      if(tsEl) tsEl.textContent=pg.updatedAt;
      saveRegistryLocal();
      publishLiveCampNote({scope:'camp',campaignId:CLOUD.activeCampaignId,pageId:pid,page:pg});
    }
    return;
  }
  if(el.dataset.lobbyPubnote){
    const cid=el.dataset.lobbyPubnote;
    const pid=el.dataset.pageid||'cn_public';
    const nowTs=stamp();
    if(cid==='_camp_'){
      const shared=getCampaignSharedPages(CLOUD.activeCampaignId);
      const pg=shared.find(p=>p&&p.id===pid);
      if(pg){
        pg.content=String(val||'');
        pg.updatedAt=nowTs;
        pg.lastEditor=CLOUD.currentUser||'Admin';
        const tsEl=document.querySelector('[data-lobby-notets]');
        if(tsEl) tsEl.textContent=nowTs;
        saveRegistryLocal();
        publishLiveCampNote({scope:'camp',campaignId:CLOUD.activeCampaignId,pageId:pid,page:pg});
      }
      return;
    }
    if(!CLOUD.registry.publicNotes||typeof CLOUD.registry.publicNotes!=='object') CLOUD.registry.publicNotes={};
    if(!CLOUD.registry.publicNotes[cid]){
      const ch=CLOUD.list.find(x=>x.id===cid);
      CLOUD.registry.publicNotes[cid]={
        charId:cid,
        campaignId:getCharCampaignId(cid),
        charName:ch?.name||(cid===S.charId?S.profile.name:'')||'Unbenannter Held',
        avatar:ch?.avatar||(cid===S.charId?S.profile.avatar:'')||'',
        owner:getCharOwner(cid),
        content:pid==='cn_public'?String(val||''):'',
        updatedAt:nowTs,
        pages:[{id:pid,title:pid==='cn_public'?'🌐 Öffentlich':'Notiz',content:String(val||''),updatedAt:nowTs}]
      };
    }else{
      const entry=CLOUD.registry.publicNotes[cid];
      if(!Array.isArray(entry.pages)) entry.pages=[];
      const pg=entry.pages.find(p=>p&&p.id===pid);
      if(pg){
        pg.content=String(val||'');
        pg.updatedAt=nowTs;
      }else{
        entry.pages.push({id:pid,title:pid==='cn_public'?'🌐 Öffentlich':'Notiz',content:String(val||''),updatedAt:nowTs});
      }
      entry.content=String(entry.pages[0]?.content??val??'');
      entry.updatedAt=nowTs;
    }
    saveRegistryLocal();
    if(cid===S.charId&&!CLOUD.viewingRemote){
      const ownNote=(S.campaignNotes||[]).find(n=>n&&n.id===pid);
      if(ownNote){
        ownNote.content=String(val||'');
        ownNote.updatedAt=nowTs;
        save(false);
      }
    }
    const tsEl=document.querySelector('[data-lobby-notets]');
    if(tsEl) tsEl.textContent=nowTs;
    publishLiveCampNote({scope:'char',campaignId:CLOUD.activeCampaignId,charId:cid,publicNoteEntry:CLOUD.registry.publicNotes[cid]});
    return;
  }
  if(el.dataset.secf){const [id,f]=el.dataset.secf.split(':'),sec=S.powerSections.find(s=>s.id===id);if(sec){sec[f]=el.value;saveSoon();}return;}
  if(el.dataset.sksecf){const [id,f]=el.dataset.sksecf.split(':'),sec=S.skillSections.find(s=>s.id===id);if(sec){sec[f]=el.value;saveSoon();}return;}
  if(el.dataset.invsecf){const [id,f]=el.dataset.invsecf.split(':'),sec=(S.invSections||[]).find(s=>s.id===id);if(sec){sec[f]=el.value;if(f==='name')syncInvSecNameDOM(id);saveSoon();}return;}
  if(el.dataset.at){const [k,f]=el.dataset.at.split(':');withPoolSync(()=>{S.attributes[k][f]=toInt(el.value,0);});if($('inp_lpCurrent')&&document.activeElement!==$('inp_lpCurrent'))$('inp_lpCurrent').value=S.secondary.lpCurrent;if($('inp_mlpCurrent')&&document.activeElement!==$('inp_mlpCurrent'))$('inp_mlpCurrent').value=S.secondary.mlpCurrent;syncLiveCalculations();return;}
  if(el.dataset.sec){
    const f=el.dataset.sec;
    withPoolSync(()=>{
      const M=calcActiveMods();
      if(f==='apMax'){
        const rf=resolveSecFormula('ap',M);
        if(rf) S.secondary.apMod=toInt(el.value,0)-rf.value-M.apMax;
        else S.secondary.apMax=toInt(el.value,0)-M.apMax;
      }else if(f==='mapMax'){
        const rf=resolveSecFormula('map',M);
        if(rf) S.secondary.mapMod=toInt(el.value,0)-rf.value-M.mapMax;
        else S.secondary.mapMax=toInt(el.value,0)-M.mapMax;
      }else S.secondary[f]=toInt(el.value,0);
    });
    ['lpCurrent','mlpCurrent','apCurrent','mapCurrent'].forEach(cf=>{const ci=$(`inp_${cf}`);if(ci&&document.activeElement!==ci)ci.value=S.secondary[cf];});
    syncLiveCalculations();return;
  }
  if(el.dataset.secMax){
    const k=el.dataset.secMax;
    withPoolSync(()=>{
      const M=calcActiveMods();
      if(k==='lp'){const rf=resolveSecFormula('lp',M);S.secondary.lpMod=toInt(el.value,0)-rf.value-M.lpMax;}
      else if(k==='mlp'){const rf=resolveSecFormula('mlp',M);S.secondary.mlpMod=toInt(el.value,0)-rf.value-M.mlpMax;}
      else if(k==='ini'){const rf=resolveSecFormula('ini',M);S.secondary.iniMod=toInt(el.value,0)-rf.value-M.ini;}
    });
    if($('inp_lpCurrent')&&document.activeElement!==$('inp_lpCurrent'))$('inp_lpCurrent').value=S.secondary.lpCurrent;
    if($('inp_mlpCurrent')&&document.activeElement!==$('inp_mlpCurrent'))$('inp_mlpCurrent').value=S.secondary.mlpCurrent;
    syncLiveCalculations();return;
  }
  if(el.dataset.cres){
    const f=el.dataset.cres;
    if(f==='name'){
      const prev=el.dataset.prevCres||cresName();
      S.customRes.name=el.value;
      if(String(el.value||'').trim()){
        const cur=cresName();
        syncCresRenameInTokens(prev,cur);
        el.dataset.prevCres=cur;
      }
    }else if(f==='max'){
      withPoolSync(()=>{
        const M=calcActiveMods(), rf=resolveSecFormula('cres',M);
        if(rf) S.customRes.mod=toInt(el.value,0)-rf.value-M.cresMax;
        else S.customRes.max=toInt(el.value,0)-M.cresMax;
      });
      if($('inp_cresCurrent')&&document.activeElement!==$('inp_cresCurrent'))$('inp_cresCurrent').value=S.customRes.current;
    }else if(f==='mod'){
      withPoolSync(()=>{S.customRes.mod=toInt(el.value,0);});
      if($('inp_cresCurrent')&&document.activeElement!==$('inp_cresCurrent'))$('inp_cresCurrent').value=S.customRes.current;
    }else S.customRes[f]=toInt(el.value,0);
    syncLiveCalculations();return;
  }
  if(el.dataset.exsec){
    const [id,f]=el.dataset.exsec.split(':'),ex=(S.extraSecList||[]).find(x=>x.id===id);
    if(ex){
      if(f==='name'){
        const prev=el.dataset.prevExName||getExtraSecName(ex);
        ex.name=el.value;
        if(String(el.value||'').trim()){
          const cur=getExtraSecName(ex);
          syncCresRenameInTokens(prev,cur);
          el.dataset.prevExName=cur;
        }
      }else if(f==='max'){
        withPoolSync(()=>{
          const M=calcActiveMods(), rf=resolveSecFormula('ex_'+ex.id,M);
          if(rf) ex.mod=toInt(el.value,0)-rf.value-(M.extraSec?.[ex.id]||0);
          else ex.max=toInt(el.value,0)-(M.extraSec?.[ex.id]||0);
        });
        if($(`inp_ex_${ex.id}_cur`)&&document.activeElement!==$(`inp_ex_${ex.id}_cur`))$(`inp_ex_${ex.id}_cur`).value=ex.current;
      }else if(f==='mod'){
        withPoolSync(()=>{ex.mod=toInt(el.value,0);});
        if($(`inp_ex_${ex.id}_cur`)&&document.activeElement!==$(`inp_ex_${ex.id}_cur`))$(`inp_ex_${ex.id}_cur`).value=ex.current;
      }else ex.current=toInt(el.value,0);
      syncLiveCalculations();
    }
    return;
  }
  if(el.id==='inpSecFormulaExpr'||el.id==='selSecFormulaRound'){
    const tgt=String(el.dataset.secFormulaTarget||UI.colTarget||'').trim();
    const expr=String($('inpSecFormulaExpr')?.value||'').trim();
    const round=$('selSecFormulaRound')?.value||'floor';
    const box=$('secFormulaLivePrev');
    if(box){
      if(!expr){
        box.innerHTML='<span class="t-mut">Keine Formel aktiv (beim Speichern wird die Standardberechnung wiederhergestellt)</span>';
      }else{
        const res=previewSecFormula(tgt,expr,round,calcActiveMods(),S);
        box.innerHTML=res.ok
          ?`<span class="st-txt-ok font-extrabold">Vorschau: ${tgt==='ini'?fmtSign(res.value):res.value}</span>${res.breakdown?` <span class="t-mut">(${esc(res.breakdown)})</span>`:''}`
          :`<span class="st-txt-danger font-extrabold">⚠️ ${esc(res.error)}</span>`;
      }
    }
    return;
  }
  if(el.dataset.fxRes&&UI.fxPrompt){
    const p=UI.fxPrompt;
    if(!p.res||typeof p.res!=='object') p.res={};
    p.res[el.dataset.fxRes]=el.value;
    const it=findPwItem(p.kind,p.id);
    if(it){
      const od=calcPowerOverdraftPlan(it,p.res,null,S);
      const box=$('fxOverdraftBox');
      if(box) box.innerHTML=renderOverdraftBannerHtml(od);
      const okBtn=$('fxPromptOkBtn');
      if(okBtn){
        const meta=getFxPromptConfirmMeta(od,Boolean(p.actionBlocked&&!p.actionSkip&&!p.actionAccel),p.autoRollAfter);
        okBtn.textContent=meta.label;
        okBtn.disabled=Boolean(meta.disabled);
        okBtn.className=`${meta.cls} py-1.5 px-3 text-xs font-black inline-flex items-center gap-1`;
        okBtn.setAttribute('style',meta.style||'');
      }
    }
    return;
  }
  if(el.dataset.bstInp){
    const raw=String(el.value??'').trim(), M=calcActiveMods();
    if(raw===''||raw==='-'){
      S.bstOvr='';
      S.bst=getBstAuto();
    }else{
      const typedVal=toInt(raw,getEffBst(M)), newBase=typedVal-(M.bst||0);
      S.bstOvr=String(newBase);
      S.bst=newBase;
    }
    syncLiveCalculations();
    save();
    return;
  }
  if(el.id==='colBadgeIconInp'){
    UI.colBadgeIconDraft=String(el.value||'').slice(0,4);
    const pb=$('colPrevBox');
    if(pb){
      const wrap=pb.querySelector('span');
      const txtEl=$('colPrevTxt');
      if(wrap&&txtEl){
        wrap.querySelectorAll('.item-mark-badge,.item-mark-pill').forEach(n=>n.remove());
        const bCol=UI.colBadgeNoColor?'':(isHex(UI.colDraft)?UI.colDraft:'');
        const ico=UI.colBadgeIconDraft.trim();
        if(bCol||ico){
          const sp=document.createElement('span');
          if(!ico){sp.className='item-mark-pill';sp.style.setProperty('--mb',bCol);}
          else{sp.className='item-mark-badge'+(bCol?' has-col':'');if(bCol)sp.style.setProperty('--mb',bCol);sp.textContent=ico;}
          wrap.insertBefore(sp,txtEl);
        }
      }
    }
    return;
  }
  if(el.id==='colPickerInp'||el.id==='colHexInp'){
    let v=el.value.trim();if(el.id==='colHexInp'&&v&&!v.startsWith('#'))v='#'+v;
    if(isHex(v)){
      UI.colDraft=v;
      UI.colBadgeNoColor=false;
      if(el.id==='colPickerInp'&&$('colHexInp'))$('colHexInp').value=v.toUpperCase();
      if(el.id==='colHexInp'&&$('colPickerInp'))$('colPickerInp').value=v;
      if(DUAL_COL_TARGETS.has(UI.colTarget)&&UI.colMode==='badge'){
        if($('colPrevBox'))$('colPrevBox').style.borderLeft=`5px solid ${v}`;
        const mb=$('colPrevBox')?.querySelector('.item-mark-badge,.item-mark-pill');
        if(mb){mb.classList.add('has-col');mb.style.setProperty('--mb',v);}
      }
      else if(DUAL_COL_TARGETS.has(UI.colTarget)&&UI.colMode==='bg'){if($('colPrevBox'))$('colPrevBox').style.background=`color-mix(in srgb,${v} 38%,var(--surf))`;}
      else if($('colPrevTxt'))$('colPrevTxt').style.color=v;
      if($('colPrevHex'))$('colPrevHex').textContent=v.toUpperCase();
    }
    return;
  }
  if(el.dataset.th){const k=el.dataset.th,M=calcActiveMods();S.thresholds[k]=toInt(el.value,0)-(M[k]||0);syncLiveCalculations();return;}
  if(el.dataset.mv){const [id,f]=el.dataset.mv.split(':'),m=S.movements.find(x=>x.id===id);if(m){m[f]=el.value;syncLiveCalculations();}return;}
  if(el.dataset.hzSub){const [hid,sid,f]=el.dataset.hzSub.split(':'),z=S.hitZones.find(x=>x.id===hid),sz=(z&&Array.isArray(z.subZones))?z.subZones.find(s=>s.id===sid):null;if(sz&&(f==='range'||f==='zone')){sz[f]=el.value;saveSoon();}return;}
  if(el.dataset.hz){const [id,f]=el.dataset.hz.split(':'),z=S.hitZones.find(x=>x.id===id);if(z){z[f]=el.value;if(f!=='size') saveSoon();}return;}
  if(el.dataset.fbNewFolder){
    FEEDBACK.newFolderName=el.value;
    return;
  }
  if(el.dataset.fbSort){
    if(!CLOUD.isAdmin) return;
    FEEDBACK.sortBy=String(el.value||'newest');
    renderModal();
    if(typeof renderFbAdminWin==='function'&&FBW?.open) renderFbAdminWin();
    return;
  }
  if(el.dataset.fbMoveFolder){
    if(!CLOUD.isAdmin) return;
    const itemId=String(el.dataset.fbMoveFolder||'').trim(), targetFid=String(el.value||'fb_inbox').trim();
    if(!itemId) return;
    saveFeedbackStore(store=>{
      const it=(store.items||[]).find(x=>x&&x.id===itemId);
      if(!it) return false;
      it.folderId=targetFid;
    },'📁 Feedback verschoben.');
    return;
  }
  if(el.dataset.fbDraft){
    const f=el.dataset.fbDraft;
    if(f==='title') FEEDBACK.draftTitle=el.value;
    else if(f==='html') FEEDBACK.draftHtml=cleanInlineStyles(el.innerHTML);
    return;
  }
  if(el.dataset.fbReply){
    if(!FEEDBACK.replyDrafts||typeof FEEDBACK.replyDrafts!=='object') FEEDBACK.replyDrafts={};
    FEEDBACK.replyDrafts[el.dataset.fbReply]=cleanInlineStyles(el.innerHTML);
    return;
  }
  if(el.dataset.qnote){S.combatNotes[el.dataset.qnote]=val;saveSoon();return;}
  if(el.dataset.trnote){const [k,i]=el.dataset.trnote.split(':');S.attributes[k].trNotes[+i]=el.value;syncActiveFormSnapshot(S);saveSoon();return;}
  if(el.dataset.trcost){
    const [k,i,f]=el.dataset.trcost.split(':'),a=S.attributes[k],idx=+i;
    if(a){
      const v=el.value.trim()===''?null:toInt(el.value,0);
      if(f==='sp') a.trSp[idx]=v; else a.trMsp[idx]=v;
      syncLiveCalculations();
    }
    return;
  }
  if(el.dataset.prog){const f=el.dataset.prog;S.progression[f]=f==='bonusNote'?el.value:toInt(el.value,0);syncLiveCalculations(f==='bonusNote');return;}
  if(el.dataset.sk){
    const [id,f]=el.dataset.sk.split(':'),sk=S.skills.find(x=>x.id===id);
    if(sk){
      if(f==='name'){
        const prev=String(el.dataset.prevSkName!==undefined?el.dataset.prevSkName:(sk.name||'')).trim();
        if(el.dataset.prevSkName===undefined&&prev) el.dataset.prevSkName=prev;
        sk.name=el.value;
        const cur=String(el.value||'').trim();
        if(cur){
          if(prev&&prev!==cur) syncSkillRenameInTokens(prev,cur);
          el.dataset.prevSkName=cur;
        }
        if(D.open||D.skillId===sk.id){syncLiveCalculations(true);return;}
      }else{
        sk[f]=el.value;
        if(f==='notes'){
          const nb=$(`skMobNoteBadge_${sk.id}`);
          if(nb) nb.classList.toggle('hidden',!String(el.value||'').trim());
        }
      }
      saveSoon();
    }
    return;
  }
  if(el.dataset.skBon){
    const sk=S.skills.find(x=>x.id===el.dataset.skBon);
    if(sk){
      const raw=el.value.trim();
      if(raw===''||raw==='+'||raw==='-'){
        if(raw==='') sk.bonusOvr='';
      }else{
        sk.bonusOvr=String(toInt(raw,getSkAutoBonus(sk.rank)));
      }
      const autoB=getSkAutoBonus(sk.rank), hasOvr=hasSkBonusOvr(sk);
      const rb=$(`skRollBtn_${sk.id}`);
      if(rb){const bm=buildSkRollBtnMeta(sk);rb.innerHTML=bm.innerHtml;rb.dataset.tip=bm.tip;}
      ['','chr_'].forEach(p=>{
        const bi=$(`skBon_${p}${sk.id}`), br=$(`skBonReset_${p}${sk.id}`);
        if(bi){bi.classList.toggle('!border-amber-400',hasOvr);bi.classList.toggle('text-amber-300',hasOvr);bi.classList.toggle('text-acc',!hasOvr);}
        if(br){br.textContent=br.closest('.sk-mob-detail')?`↺ +${autoB}`:`(+${autoB})`;br.classList.toggle('hidden',!hasOvr);}
      });
      syncLiveCalculations();
    }
    return;
  }
  if(el.dataset.skcost){
    const [id,f]=el.dataset.skcost.split(':'),sk=S.skills.find(x=>x.id===id);
    if(sk){
      const v=toInt(el.value,0);
      if(f==='sp') sk.customSp=v; else sk.customMsp=v;
      sk.manualCost=true;
      syncLiveCalculations();
    }
    return;
  }
  if(el.dataset.pwcost){
    const [kind,id,f]=el.dataset.pwcost.split(':'),it=findPwItem(kind,id);
    if(it){it[f]=toInt(el.value,0);it.manualCost=true;syncLiveCalculations();}
    return;
  }
  if(el.dataset.pwUcostAmt){
    const [kind,id,cIdx]=el.dataset.pwUcostAmt.split(':'), it=findPwItem(kind,id), idx=toInt(cIdx,-1);
    if(it){
      if(!Array.isArray(it.useCosts)) syncPwUseCostsLegacy(it);
      if(it.useCosts[idx]){
        it.useCosts[idx].amt=Math.max(0,toInt(el.value,0));
        syncPwUseCostsLegacy(it);
        const card=el.closest('.card');
        if(card){
          const btn=card.querySelector('[data-action="spend-pw"]');
          if(btn){
            const cs=formatPwUseCosts(it), canSp=Boolean(cs)||parseStatusTokens(it.effects).length>0;
            btn.disabled=!canSp;
            btn.textContent=`⚡ ${cs||'Einsetzen'}`;
          }
        }
        save();
      }
    }
    return;
  }
  if(el.dataset.diceEditXs){
    const fld=el.dataset.diceEditXs;
    if(D.editXferSitDraft&&typeof D.editXferSitDraft==='object'){
      if(fld==='n') D.editXferSitDraft.n=Math.max(1,toInt(el.value,1));
      else if(fld==='sitLabel') D.editXferSitDraft.sitLabel=el.value;
    }
    return;
  }
  if(el.dataset.fxXfer){
    const parts=el.dataset.fxXfer.split(':');
    const kind=parts[0], id=parts[1], idx=toInt(parts[2],-1), fld=parts[3];
    const it=findPwItem(kind,id);
    if(it&&idx>=0&&(fld==='n'||fld==='sitLabel'||fld==='durN')){
      if(!Array.isArray(it.fxXferList)||!it.fxXferList.length) it.fxXferList=getActiveXferList(it);
      if(it.fxXferList[idx]){
        if(fld==='n'||fld==='durN') it.fxXferList[idx][fld]=Math.max(1,toInt(el.value,1));
        else it.fxXferList[idx][fld]=el.value;
        save();
      }
    }
    return;
  }
  if(el.dataset.pwHealAmt){
    const [kind,id,hIdx]=el.dataset.pwHealAmt.split(':'), it=findPwItem(kind,id), idx=toInt(hIdx,-1);
    if(it&&Array.isArray(it.fxHealEffects)&&it.fxHealEffects[idx]){
      it.fxHealEffects[idx].amt=Math.max(0,toInt(el.value,0));
      save();
    }
    return;
  }
  if(el.dataset.invCharge){
    const [id,fld]=el.dataset.invCharge.split(':'), it=(S.inventory||[]).find(x=>x.id===id);
    if(it&&(fld==='charges'||fld==='maxCharges')){
      const val=Math.max(fld==='maxCharges'?1:0,toInt(el.value,fld==='maxCharges'?1:0));
      it[fld]=val;
      if(fld==='charges'&&val>Math.max(1,toInt(it.maxCharges,1))) it.maxCharges=val;
      save();
    }
    return;
  }
  if(el.dataset.invEffAmt){
    const [id,eIdx]=el.dataset.invEffAmt.split(':'), it=(S.inventory||[]).find(x=>x.id===id), idx=toInt(eIdx,-1);
    if(it&&Array.isArray(it.consumeEffects)&&it.consumeEffects[idx]){
      it.consumeEffects[idx].amt=Math.max(0,toInt(el.value,0));
      save();
    }
    return;
  }
  if(el.dataset.invStStacks||el.dataset.invStPhases){
    const isPh=Boolean(el.dataset.invStPhases);
    const [id,sIdx]=String(isPh?el.dataset.invStPhases:el.dataset.invStStacks).split(':');
    const it=(S.inventory||[]).find(x=>x.id===id), idx=toInt(sIdx,-1);
    if(it&&Array.isArray(it.consumeStatuses)&&it.consumeStatuses[idx]){
      if(isPh) it.consumeStatuses[idx].phases=Math.max(0,Math.min(999,toInt(el.value,0)));
      else it.consumeStatuses[idx].stacks=Math.max(1,Math.min(20,toInt(el.value,1)));
      save();
    }
    return;
  }
  if(el.dataset.pwStStacks||el.dataset.pwStPhases){
    const isPh=Boolean(el.dataset.pwStPhases);
    const [kind,id,sIdx]=String(isPh?el.dataset.pwStPhases:el.dataset.pwStStacks).split(':');
    const it=findPwItem(kind,id), idx=toInt(sIdx,-1);
    if(it&&Array.isArray(it.fxSelfStatuses)&&it.fxSelfStatuses[idx]){
      if(isPh) it.fxSelfStatuses[idx].phases=Math.max(0,Math.min(999,toInt(el.value,0)));
      else it.fxSelfStatuses[idx].stacks=Math.max(1,Math.min(20,toInt(el.value,1)));
      save();
    }
    return;
  }
  if(el.dataset.pwSkcnt){
    const [kind,id]=el.dataset.pwSkcnt.split(':'),it=findPwItem(kind,id);
    if(it){
      const clean=String(el.value||'').replace(/\D/g,'').replace(/^0+/,'');
      if(el.value!==clean) el.value=clean;
      it.bldSkCnt=clean;
      updatePwBuilderChipDOM(kind,id);
      save();
    }
    return;
  }
  if(el.dataset.pwSitcnt){
    const [kind,id]=el.dataset.pwSitcnt.split(':'),it=findPwItem(kind,id);
    if(it){
      const clean=String(el.value||'').replace(/\D/g,'').replace(/^0+/,'');
      if(el.value!==clean) el.value=clean;
      it.bldSitCnt=clean;
      updatePwBuilderChipDOM(kind,id);
      save();
    }
    return;
  }
  if(el.dataset.pwArInp){
    const [kind,id,f,rIdxRaw]=el.dataset.pwArInp.split(':'), it=findPwItem(kind,id), rIdx=Math.max(0,toInt(rIdxRaw,0));
    if(it&&(f==='dmgBonus'||f==='dmgBonusMlp'||f==='dmgBonusAp'||f==='dmgBonusMap'||f==='rollLabel'||f==='oppDefManualDiff')){
      const ar=getPowerRollAt(it,rIdx);
      ar[f]=f==='oppDefManualDiff'?toInt(el.value,40):String(el.value??'');
      setPowerRollAt(it,rIdx,ar);
      syncDiceFromSheet();
      if(D.open) renderDice();
      saveSoon();
    }
    return;
  }
  if(el.dataset.stspecInp){
    const [owner,id,sIdxRaw,f]=el.dataset.stspecInp.split(':'), host=resolveStatusSpecHost(owner,id), sIdx=toInt(sIdxRaw,-1);
    if(host&&Array.isArray(host.list)&&host.list[sIdx]){
      const sp=host.list[sIdx];
      if(f==='stacks'){
        const nextVal=String(el.value||'1').trim()||'1';
        sp.stacks=nextVal;
        const keys=getStatusSpecKeys(sp);
        if(keys.length===1){
          if(!sp.stacksByKey||typeof sp.stacksByKey!=='object') sp.stacksByKey={};
          sp.stacksByKey[keys[0]]=nextVal;
        }
      }
      else if(f==='durN') sp.durN=Math.max(1,toInt(el.value,1));
      saveSoon();
    }
    return;
  }
  if(el.dataset.stspecKeyStacks){
    const [owner,id,sIdxRaw,...kParts]=el.dataset.stspecKeyStacks.split(':');
    const k=kParts.join(':'), host=resolveStatusSpecHost(owner,id), sIdx=toInt(sIdxRaw,-1);
    if(host&&Array.isArray(host.list)&&host.list[sIdx]&&k){
      const sp=host.list[sIdx];
      if(!sp.stacksByKey||typeof sp.stacksByKey!=='object') sp.stacksByKey={};
      const v=String(el.value||'').trim();
      sp.stacksByKey[k]=v||'1';
      if(k===sp.statusKey) sp.stacks=v||'1';
      saveSoon();
    }
    return;
  }
  if(el.dataset.stspecSavetestDiff){
    const [owner,id,sIdxRaw]=el.dataset.stspecSavetestDiff.split(':'), host=resolveStatusSpecHost(owner,id), sIdx=toInt(sIdxRaw,-1);
    if(host&&Array.isArray(host.list)&&host.list[sIdx]){
      const sp=host.list[sIdx];
      sp.saveTest={ ...(sp.saveTest||{enabled:true,attr:'KO',diff:40}), enabled:true, diff:Math.max(0,Math.min(200,toInt(el.value,40))) };
      saveSoon();
    }
    return;
  }
  if(el.dataset.fxSpStacks!==undefined){
    const i=toInt(el.dataset.fxSpStacks,-1);
    if(UI.fxPrompt&&Array.isArray(UI.fxPrompt.statusPicks)&&UI.fxPrompt.statusPicks[i]){
      UI.fxPrompt.statusPicks[i].stacks=String(el.value||'1');
    }
    return;
  }
  if(el.dataset.fxSpKstacks!==undefined){
    const raw=String(el.dataset.fxSpKstacks||''), sep=raw.indexOf(':');
    if(sep>0){
      const i=toInt(raw.slice(0,sep),-1), k=raw.slice(sep+1);
      if(UI.fxPrompt&&Array.isArray(UI.fxPrompt.statusPicks)&&UI.fxPrompt.statusPicks[i]&&k){
        const pk=UI.fxPrompt.statusPicks[i];
        if(!pk.stacksByKey||typeof pk.stacksByKey!=='object') pk.stacksByKey={};
        pk.stacksByKey[k]=String(el.value||'1');
      }
    }
    return;
  }
  if(el.dataset.fxSpDurn!==undefined){
    const i=toInt(el.dataset.fxSpDurn,-1);
    if(UI.fxPrompt&&Array.isArray(UI.fxPrompt.statusPicks)&&UI.fxPrompt.statusPicks[i]){
      UI.fxPrompt.statusPicks[i].durN=Math.max(1,toInt(el.value,1));
    }
    return;
  }
  if(el.dataset.pwf){
    const [kind,id,f]=el.dataset.pwf.split(':'),it=findPwItem(kind,id);
    if(it){
      if(f==='effects'){
        withPoolSync(()=>{it[f]=val;});
        const tb=$(`tokBar_${id}`); if(tb) tb.innerHTML=buildTokBarInnerHtml(kind,it);
        syncLiveCalculations(true);
      }else if(f==='name'){
        const dup=findDuplicatePwEntry(val,id);
        if(dup){
          if(el.dataset.prevName===undefined) el.dataset.prevName=String(it.name||'');
          el.classList.add('!border-rose-500');
          updatePwNameDupHint(el,dup);
        }else{
          el.classList.remove('!border-rose-500');
          updatePwNameDupHint(el,null);
          it.name=val;
          el.dataset.prevName=val;
          syncLiveCalculations(true);
          saveSoon();
        }
      }else{
        it[f]=f==='useAmt'?toInt(el.value,0):val;
        if(f==='useAmt'){if(Array.isArray(it.useCosts)&&it.useCosts[0])it.useCosts[0].amt=Math.max(0,it.useAmt);syncPwUseCostsLegacy(it);}
        if(f==='bldAmt'||f==='bldDynFactor'||f==='bldFormExpr'||f==='bldSitLabel'||f==='bldArmorAmt'||f==='bldDmgAmt'||f==='bldRegenVal') updatePwBuilderChipDOM(kind,id);
        if(f==='desc'||f==='rules') updatePwDynPreviewDOM(kind,id);
        if(f==='useAmt') save();
        else saveSoon();
      }
    }
    return;
  }
  if(el.dataset.wpf){const [id,f]=el.dataset.wpf.split(':'),w=S.weapons.find(x=>x.id===id);if(w){w[f]=el.value;syncLinkedInvDOM('weapon',id,el);if(f==='name'&&D.weaponId===id){syncDiceFromSheet();if(D.open)renderDice();}saveSoon();}return;}
  if(el.dataset.wpmagF){
    const [wid,mid,f]=el.dataset.wpmagF.split(':');
    const w=(S.weapons||[]).find(x=>x.id===wid), m=w?.magCfg?.mags?.find(x=>x.id===mid);
    if(m&&f==='name'){m.name=el.value;saveSoon();}
    return;
  }
  if(el.dataset.amf){
    const [id,f]=el.dataset.amf.split(':'),am=S.ammos.find(x=>x.id===id);
    if(am){
      if(f==='qty'){
        const raw=String(el.value??'').trim();
        am.qty=raw===''?0:Math.max(0,toInt(raw,0));
      }else{
        am[f]=el.value;
      }
      syncLinkedAmmoDOM(id,el);
      saveSoon();
    }
    return;
  }
  if(el.dataset.arZoneDraft){
    if(!UI.arZoneDrafts) UI.arZoneDrafts={};
    UI.arZoneDrafts[el.dataset.arZoneDraft]=el.value;
    return;
  }
  if(el.dataset.eqDynFactor){
    const id=el.dataset.eqDynFactor;
    const st=UI.eqDynOpen?.[id];
    if(st){
      st.factor=el.value;
      const presetSel=document.querySelector(`select[data-eq-dyn-preset="${id}"]`);
      if(presetSel) presetSel.value=getDynPresetSelectVal(st.factor);
      const M=calcActiveMods();
      const spec=buildEqDynFormulaSpec(st.varName,st.factor,st.round,M,S);
      const isBm=st.target==='blockMod';
      const ev=isBm?evalEqStatVal(spec.expr,M,S,{clampMin:-10,clampMax:10}):spec.evalRes;
      const dispVal=ev.ok?(isBm?(ev.val>0?'+'+ev.val:String(ev.val)):ev.formatted):'';
      const btn=$(`eqDynApply_${id}`);
      if(btn){
        btn.disabled=!ev.ok;
        btn.textContent=ev.ok?`✓ ${spec.expr} (= ${dispVal})`:`⚠ ${ev.error||'Ungültige Formel'}`;
        btn.dataset.tip=ev.ok?`Formel „${spec.expr}“ in das gewählte Feld eintragen\nRechnung: ${ev.breakdown}`:`Ungültige Formel: ${ev.error||'Syntaxfehler'}`;
      }
      const brk=$(`eqDynBreak_${id}`);
      if(brk) brk.textContent=ev.ok?`Live: ${ev.breakdown}`:'Tipp: Formeln wie WK/10 oder floor(KO/10) können auch direkt in jedes Stat-Feld eingetippt werden.';
    }
    return;
  }
  if(el.dataset.arf){
    const [id,f]=el.dataset.arf.split(':'),ar=S.armors.find(x=>x.id===id);
    if(ar){
      if(f==='blockZone'){
        ar.blockZone=el.value;
        ar.blockZones=el.value.split(/[,;]+/).map(s=>s.trim()).filter(Boolean);
        if(ar.blockZones.length) ar.noPrimaryBlockZone=false;
      }else{
        ar[f]=el.value;
      }
      syncLinkedInvDOM('armor',id,el);
      const statFields=['grp','mentalProt','protCut','protPierce','protImpact','blockMod','dmgCut','dmgPierce','dmgImpact','dmgApBonus','dmgMapBonus'];
      if(statFields.includes(f)){
        const badge=document.querySelector(`[data-arf-eval="${id}:${f}"]`);
        if(badge){
          const isBm=f==='blockMod';
          const ev=evalEqStatVal(ar[f],null,S,isBm?{clampMin:-10,clampMax:10}:{});
          if(!ev.isFormula){
            badge.className='hidden';
            badge.textContent='';
            badge.dataset.tip='';
          }else if(ev.ok){
            const disp=isBm?(ev.val>0?'+'+ev.val:String(ev.val)):ev.formatted;
            badge.className='mt-0.5 text-[10px] font-black text-center text-cyan-300 tabular truncate cursor-help';
            badge.textContent=`🧮 = ${disp}`;
            badge.dataset.tip=`Formel: ${ev.expr}\nRechnung: ${ev.breakdown}`;
          }else{
            badge.className='mt-0.5 text-[10px] font-black text-center text-rose-400 truncate cursor-help';
            badge.textContent='⚠ Formel';
            badge.dataset.tip=ev.error||'Ungültige Formel';
          }
        }
      }
      if(f==='mentalProt'){
        const mp=$('eqMentalArmorPill');
        if(mp){
          const mRs=getMentalArmorSummary();
          mp.innerHTML=`${icon('brain','w-3 h-3')}<span>mRP ${mRs.total}</span>`;
          mp.dataset.tip=mRs.tip;
          mp.className=mRs.total?'ml-1.5 st-eq-badge is-mlp cursor-help':'hidden';
        }
      }
      if(f==='blockMod'){
        invalidateModsCache();
        syncDiceFromSheet();
        if(D.open) renderDice();
      }else if(f==='name'&&D.shieldId===id){
        syncDiceFromSheet();
        if(D.open) renderDice();
      }else if(['grp','protCut','protPierce','protImpact','mentalProt','dmgCut','dmgPierce','dmgImpact'].includes(f)&&D.open&&COMBAT.active){
        renderDice();
      }
      saveSoon();
    }
    return;
  }
  if(el.dataset.eqcv){
    const [kind,id,cvId,field]=el.dataset.eqcv.split(':');
    const arrKey=kind==='weapon'?'weapons':kind==='ammo'?'ammos':(kind==='armor'||kind==='armorDmg')?'armors':'';
    const propKey=kind==='armor'?'customProt':'customDmg';
    const item=arrKey?(S[arrKey]||[]).find(x=>x.id===id):null;
    const cv=item&&Array.isArray(item[propKey])?item[propKey].find(c=>c.id===cvId):null;
    if(cv&&(field==='label'||field==='val')){
      cv[field]=el.value;
      if(kind==='ammo') syncLinkedAmmoDOM(id,el);
      if((kind==='armor'||kind==='armorDmg')&&field==='val'){
        const badge=document.querySelector(`[data-eqcv-eval="${kind}:${id}:${cvId}"]`);
        if(badge){
          const ev=evalEqStatVal(cv.val,null,S);
          if(!ev.isFormula){
            badge.className='hidden';
            badge.textContent='';
            badge.dataset.tip='';
          }else if(ev.ok){
            badge.className='mt-0.5 text-[10px] font-black text-center text-cyan-300 tabular truncate cursor-help';
            badge.textContent=`🧮 = ${ev.formatted}`;
            badge.dataset.tip=`Formel: ${ev.expr}\nRechnung: ${ev.breakdown}`;
          }else{
            badge.className='mt-0.5 text-[10px] font-black text-center text-rose-400 truncate cursor-help';
            badge.textContent='⚠ Formel';
            badge.dataset.tip=ev.error||'Ungültige Formel';
          }
        }
      }
      if((kind==='armor'||kind==='armorDmg')&&D.open&&COMBAT.active) renderDice();
      saveSoon();
    }
    return;
  }
  if(el.dataset.eqmodVal){
    const [kind,id,mid]=el.dataset.eqmodVal.split(':'), it=findEqItem(kind,id);
    const m=(it&&Array.isArray(it.eqMods))?it.eqMods.find(x=>x.id===mid):null;
    if(m){
      m.val=el.value;
      invalidateModsCache();
      syncDiceFromSheet();
      renderHeader();
      if(D.open) renderDice();
      saveSoon();
    }
    return;
  }
  if(el.dataset.eqmodSitlabel){
    const [kind,id,mid]=el.dataset.eqmodSitlabel.split(':'), it=findEqItem(kind,id);
    const m=(it&&Array.isArray(it.eqMods))?it.eqMods.find(x=>x.id===mid):null;
    if(m){
      m.sitLabel=el.value;
      invalidateModsCache();
      syncDiceFromSheet();
      if(D.open) renderDice();
      saveSoon();
    }
    return;
  }
  if(el.dataset.eqtagX){
    const [kind,id,ti]=el.dataset.eqtagX.split(':'),k={weapon:'weapons',armor:'armors',ammo:'ammos'}[kind],tList={weapon:S.weaponTagList,armor:S.armorTagList,ammo:S.ammoTagList}[kind],it=(S[k]||[]).find(x=>x.id===id);
    if(it&&it.tags?.[+ti]){
      it.tags[+ti].x=el.value;
      const chip=$(`eqtag_${kind}_${id}_${ti}`);
      if(chip) chip.dataset.tip=getTagDesc(tList,it.tags[+ti].name,el.value);
      if(kind==='ammo') syncLinkedAmmoDOM(id,el);
      invalidateModsCache();
      syncDiceFromSheet();
      if(D.open) renderDice();
      else syncLiveCalculations();
      saveSoon();
    }
    return;
  }
  if(el.dataset.bioimgCap){const im=S.bioImages.find(x=>x.id===el.dataset.bioimgCap);if(im){im.caption=el.value;saveSoon();}return;}
  if(el.dataset.invSearch){UI.invSearch=el.value||'';refreshInventoryExplorerDOM();return;}
  if(el.dataset.inv){
    const [id,f]=el.dataset.inv.split(':'),it=S.inventory.find(x=>x.id===id);
    if(it){
      it[f]=el.value;
      if(f==='name'){
        const dispName=String(el.value||'').trim()||'Gegenstand';
        document.querySelectorAll(`[data-inv-name-lbl="${id}"]`).forEach(sp=>{sp.textContent=dispName;});
        document.querySelectorAll(`input[data-inv="${id}:name"]`).forEach(inp=>{if(inp!==el)inp.value=el.value;});
      }else if(f==='qty'){
        const qTxt=String(el.value??'').trim()||'0';
        document.querySelectorAll(`[data-inv-qty-val="${id}"]`).forEach(sp=>{sp.textContent=qTxt;});
        document.querySelectorAll(`[data-inv-collapsed-qty="${id}"]`).forEach(sp=>{sp.textContent=`× ${qTxt}`;});
        document.querySelectorAll(`input[data-inv="${id}:qty"]`).forEach(inp=>{if(inp!==el)inp.value=el.value;});
      }
      if(it.linkedEq?.kind&&it.linkedEq.id){
        const {kind,id:srcId}=it.linkedEq;
        const src=findEqItem(kind,srcId);
        if(src){
          if(f==='name'||f==='notes'){
            src[f]=el.value;
            const attr=kind==='weapon'?'data-wpf':kind==='armor'?'data-arf':'data-amf';
            document.querySelectorAll(`input[${attr}="${srcId}:${f}"]`).forEach(inp=>{if(inp!==el)inp.value=el.value;});
            if(kind==='ammo') syncLinkedAmmoDOM(srcId,el);
            if(kind==='weapon'&&f==='name'&&D.weaponId===srcId){syncDiceFromSheet();if(D.open)renderDice();}
            if(kind==='armor'&&f==='name'&&D.shieldId===srcId){syncDiceFromSheet();if(D.open)renderDice();}
          }else if(f==='qty'&&kind==='ammo'){
            const raw=String(el.value??'').trim();
            src.qty=raw===''?0:Math.max(0,toInt(raw,0));
            syncLinkedAmmoDOM(srcId,el);
          }
        }
      }
      saveSoon();
    }
    return;
  }
  if(el.dataset.bio){S.bio[el.dataset.bio]=val;saveSoon();return;}
  if(el.dataset.diceWpInp){
    const [id,f]=el.dataset.diceWpInp.split(':');
    const w=(S.weapons||[]).find(x=>x.id===id);
    if(w&&['dmgCut','dmgPierce','dmgImpact','blockZone'].includes(f)){
      w[f]=f==='blockZone'?el.value.trim():el.value;
      const twin=document.querySelector(`[data-wpf="${CSS.escape(`${id}:${f}`)}"]`);
      if(twin&&twin!==el&&twin.value!==el.value) twin.value=el.value;
      saveSoon();
    }
    return;
  }
  if(el.dataset.diceShInp){
    const [id,f]=el.dataset.diceShInp.split(':');
    const ar=(S.armors||[]).find(x=>x.id===id&&isArmorShield(x));
    if(ar&&['dmgCut','dmgPierce','dmgImpact','blockZone'].includes(f)){
      if(f==='blockZone'){
        syncItemBlockZones(ar,el.value);
        if(ar.blockZones.length) ar.noPrimaryBlockZone=false;
      }else ar[f]=el.value;
      const twin=document.querySelector(`[data-arf="${CSS.escape(`${id}:${f}`)}"]`);
      if(twin&&twin!==el&&twin.value!==el.value) twin.value=el.value;
      saveSoon();
    }
    return;
  }
  if(el.dataset.diceCustom){
    const k=el.dataset.diceCustom;
    if(k==='cnt') D.customCnt=Math.max(1,Math.min(100,toInt(el.value,1)));
    else if(k==='sides') D.customSides=Math.max(1,toInt(el.value,20));
    D.customMod=0;
    const cForm=`${D.customCnt}W${D.customSides}`;
    const btn=$('btnRollCustomDice'); if(btn){const lbl=btn.querySelector('[data-custom-roll-lbl]'); const txt=isSecretRollActive()?`${cForm} geheim würfeln`:`${cForm} würfeln`; if(lbl) lbl.textContent=txt; else btn.textContent=isSecretRollActive()?`🕵️ ${cForm} geheim würfeln`:`🎲 ${cForm} würfeln`;}
    const pill=$('lblCustomFormulaPill'); if(pill) pill.textContent=cForm;
    document.querySelectorAll('#diceMount [data-action="dice-custom-preset"]').forEach(b=>{
      const act=D.customSides===toInt(b.dataset.sides,0);
      b.classList.toggle('btn-pri',act);
      b.classList.toggle('font-black',act);
      b.classList.toggle('opacity-85',!act);
    });
    return;
  }
  if(el.dataset.diceMultiManual){
    const cid=String(el.dataset.diceMultiManual||'').trim();
    const val=toInt(el.value,40);
    if(cid){
      updateMultiOppConfig(cid,{oppKind:'manual',oppManualDiff:val});
      document.querySelectorAll(`#diceMount [data-action="dice-multi-manual-diff"][data-cid="${CSS.escape(cid)}"]`).forEach(b=>{
        const act=val===toInt(b.dataset.val,0);
        b.classList.toggle('btn-pri',act);
        b.classList.toggle('font-black',act);
        b.classList.toggle('opacity-80',!act);
      });
      const dT=calcThreshold();
      if($('diceThBox')) $('diceThBox').innerHTML=buildThresholdInnerHtml(dT);
      refreshMultiOppThresholdBadges();
    }
    return;
  }
  if(el.dataset.diceDualManual){
    const role=el.dataset.diceDualManual==='off'?'off':'main';
    const val=toInt(el.value,40);
    setDualHandOppField(role,{oppKind:'manual',oppManualDiff:val},true);
    document.querySelectorAll(`#diceMount [data-action="dice-dual-opp-manual-diff"][data-role="${role}"]`).forEach(b=>{
      const act=val===toInt(b.dataset.val,0);
      b.classList.toggle('btn-pri',act);
      b.classList.toggle('font-bold',act);
    });
    const dT=calcThreshold();
    if($('diceAdvDisBox')) $('diceAdvDisBox').innerHTML=buildAdvDisInnerHtml(dT);
    if($('diceThBox')) $('diceThBox').innerHTML=buildThresholdInnerHtml(dT);
    return;
  }
  if(el.dataset.dice){
    D[el.dataset.dice]=toInt(el.value,0);
    if(el.dataset.dice==='blockFollowAtk'){
      const th2=D.blockFollowAtk+30, ch2=Math.max(1,Math.min(99,th2)), m2=calcEgMultiplier(th2), info=$('blockFollowThInfo');
      if(info) info.textContent=`Schw. 20 • Schwelle ≤ ${th2} (${ch2}%)${m2>1?` • EG ×${m2}`:''}`;
      if(UI.lastBlockBaseHtml) UI.lastRollHtml=UI.lastBlockBaseHtml+renderBlockFollowUpBox();
      return;
    }
    if(el.dataset.dice==='cDirect'){D.skillId=null;D.attrKey=null;D.weaponId=null;D.shieldId=null;D.wpEditOpen=false;D.wRollCat='Normaler Test';}
    if($('diceCMath')) $('diceCMath').textContent=`${D.cAttr} + ${getCSkVal()} = ${toInt(D.cAttr)+getCSkVal()}`;
    if($('diceDMath')) $('diceDMath').textContent=`${D.dAttr} + ${getDSkVal()} = ${toInt(D.dAttr)+getDSkVal()}`;
    const dRstBtn=$('btnResetDiceDiff');
    if(dRstBtn){
      const isDiffChg=(getEffD()!==40||D.dMode!=='direct');
      dRstBtn.classList.toggle('!border-amber-400',isDiffChg);
      dRstBtn.classList.toggle('!bg-amber-500/25',isDiffChg);
      dRstBtn.classList.toggle('text-amber-300',isDiffChg);
      dRstBtn.classList.toggle('shadow-sm',isDiffChg);
      dRstBtn.classList.toggle('opacity-70',!isDiffChg);
    }
    document.querySelectorAll('#diceMount [data-action="dice-set-diff"]').forEach(b=>{
      const act=D.dMode==='direct'&&toInt(D.dDirect)===toInt(b.dataset.val,0);
      b.classList.toggle('btn-pri',act);
      b.classList.toggle('font-black',act);
      b.classList.toggle('opacity-85',!act);
    });
    if(el.dataset.dice==='oppManualDiff'){
      document.querySelectorAll('#diceMount [data-action="dice-set-opp-manual-diff"]').forEach(b=>{
        const act=D.oppKind==='manual'&&toInt(D.oppManualDiff,40)===toInt(b.dataset.val,0);
        b.classList.toggle('btn-pri',act);
        b.classList.toggle('font-black',act);
        b.classList.toggle('opacity-80',!act);
      });
    }
    syncLiveCalculations();return;
  }
  if(el.id==='rngOverlay'){const t=getEditStyleSlot();t.overlay=toInt(el.value,75);if($('bgOvLbl'))$('bgOvLbl').textContent=t.overlay+'%';applyTheme();persistCurrentThemeChange({scope:'auto'});if(!UI.inLobby) saveSoon(300);return;}
  if(el.id==='rngBlur'){const t=getEditStyleSlot();t.blur=toInt(el.value,0);if($('bgBlurLbl'))$('bgBlurLbl').textContent=t.blur+' px';applyTheme();persistCurrentThemeChange({scope:'auto'});if(!UI.inLobby) saveSoon(300);return;}
  if(el.dataset.palName){UI.palDraft.name=el.value;return;}
  if(el.dataset.palCol){
    const k=el.dataset.palCol, v=el.value;
    UI.palDraft[k]=v;
    const hx=document.querySelector(`input[data-pal-hex="${k}"]`); if(hx) hx.value=v.toUpperCase();
    const sl=getEditStyleSlot(); sl.customColors={...UI.palDraft};
    applyTheme(); persistCurrentThemeChange({scope:'auto'}); if(!UI.inLobby) saveSoon(300); return;
  }
  if(el.dataset.palHex){
    const k=el.dataset.palHex; let v=el.value.trim(); if(v&&!v.startsWith('#')) v='#'+v;
    if(isHex(v)){
      UI.palDraft[k]=v.toLowerCase();
      const cp=document.querySelector(`input[data-pal-col="${k}"]`); if(cp) cp.value=v.toLowerCase();
      const sl=getEditStyleSlot(); sl.customColors={...UI.palDraft};
      applyTheme(); persistCurrentThemeChange({scope:'auto'}); if(!UI.inLobby) saveSoon(300);
    }
    return;
  }
});

let activePnResize=null;
document.addEventListener('pointerdown',e=>{
  if(handleWgDragPointerDown(e)) return;
  if(handleWgResizePointerDown(e)) return;
  const pnBox=e.target?.closest?.('[data-pn-boxh]');
  if(pnBox){
    activePnResize={el:pnBox,key:String(pnBox.dataset.pnBoxh||'').trim(),startH:pnBox.offsetHeight};
  }
});
const finishPnResize=()=>{
  if(!activePnResize) return;
  const {el:pnBox,key:pnKey,startH}=activePnResize;
  activePnResize=null;
  if(!pnBox||!pnBox.isConnected||!pnKey) return;
  const newH=pnBox.offsetHeight;
  if(Math.abs(newH-startH)<3) return;
  if(!PATCHNOTES.boxState||typeof PATCHNOTES.boxState!=='object') PATCHNOTES.boxState={};
  const prev=PATCHNOTES.boxState[pnKey];
  const hasOverflow=pnBox.scrollHeight>pnBox.clientHeight+2;
  if(newH<startH&&hasOverflow){
    PATCHNOTES.boxState[pnKey]={h:newH,shrunk:true};
  }else if(hasOverflow&&prev?.shrunk){
    PATCHNOTES.boxState[pnKey]={h:newH,shrunk:true};
  }else{
    PATCHNOTES.boxState[pnKey]={h:newH,shrunk:false};
  }
};
document.addEventListener('pointercancel',finishPnResize);
document.addEventListener('pointerup',e=>{
  finishPnResize();
  const ta=e.target.closest?.('[data-boxh]'); if(!ta||ta.offsetHeight<=40) return;
  const parts=ta.dataset.boxh.split(':');
  if(parts[0]==='bio'){
    if(!S.bioBoxH) S.bioBoxH={};
    if(S.bioBoxH[parts[1]]!==ta.offsetHeight){S.bioBoxH[parts[1]]=ta.offsetHeight;save();}
  }else{
    const it=findPwItem(parts[0],parts[1]);
    if(it&&it.boxH[parts[2]]!==ta.offsetHeight){it.boxH[parts[2]]=ta.offsetHeight;save();}
  }
});

$('fileLobbyLogo')?.addEventListener('change',e=>{
  const f=e.target.files?.[0]; e.target.value='';
  if(!f||!CLOUD.isAdmin) return;
  const ctx=getImgMenuContext('lobbyLogo','');
  compressImg(f,ctx.maxDim,ctx.quality,dataUrl=>applyImgUrlForContext(ctx,dataUrl,false));
});
$('fileCampImg')?.addEventListener('change',e=>{
  const f=e.target.files?.[0]; e.target.value='';
  const cid=UI.imgTargetKind==='campImg'&&UI.imgTargetId?UI.imgTargetId:CLOUD.activeCampaignId;
  if(!f||!(CLOUD.isAdmin||canManageCampaign(cid))) return;
  const ctx=getImgMenuContext('campImg',cid);
  compressImg(f,ctx.maxDim,ctx.quality,dataUrl=>applyImgUrlForContext(ctx,dataUrl,false));
});
$('fileUserAvatar')?.addEventListener('change',e=>{
  const f=e.target.files?.[0]; e.target.value='';
  const rawTarget=(UI.imgTargetKind==='userAvatar'&&UI.imgTargetId)?UI.imgTargetId:(UI.profileUser||CLOUD.currentUser);
  const targetKey=findUserKeyByName(rawTarget)||findUserKeyById(rawTarget);
  if(!f||!targetKey||!canViewUserProfile(targetKey)) return;
  const ctx=getImgMenuContext('userAvatar',targetKey);
  if(!ctx||!ctx.canEdit) return;
  compressImg(f,ctx.maxDim,ctx.quality,dataUrl=>applyImgUrlForContext(ctx,dataUrl,false));
});
$('fileAdminIcon')?.addEventListener('change',e=>{
  const f=e.target.files?.[0];
  e.target.value='';
  if(!canManageIconsOrMarkers()||!UI.adminIconTargetKey||!f) return;
  const targetKey=UI.adminIconTargetKey;
  UI.adminIconTargetKey='';
  handleAdminIconFileUpload(f,targetKey);
});
$('fileTokenMarker')?.addEventListener('change',e=>{
  const files=e.target.files;
  if(!canManageIconsOrMarkers()||!files||!files.length){e.target.value='';return;}
  handleTokenMarkerFilesUpload(files);
  e.target.value='';
});
document.addEventListener('change',e=>{
  if(isSheetReadOnlyNow()&&isInsideSheetSurface(e.target)&&!isRoAllowedControl(e.target)){
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if(e.target?.id==='chkLobbyRemember'){
    UI.authRememberMe=Boolean(e.target.checked);
    return;
  }
  if(e.target?.id==='chkLobbyTrustDevice'){
    UI.mfaTrustDevice=Boolean(e.target.checked);
    return;
  }
  if(e.target?.id==='chkTotpBackupAck'){
    UI.totpUi={...UI.totpUi,backupSavedAck:Boolean(e.target.checked)};
    renderModal();
    return;
  }
  if(e.target?.dataset?.woundNote){
    if(CLOUD.viewingRemote) return;
    const wid=String(e.target.dataset.woundNote||'');
    const w=(S.wounds||[]).find(x=>x&&x.id===wid);
    if(w){
      w.note=String(e.target.value||'').slice(0,600);
      save();
    }
    return;
  }
  if(e.target?.dataset?.woundEdit){
    if(CLOUD.viewingRemote) return;
    const raw=String(e.target.dataset.woundEdit||'');
    const sep=raw.lastIndexOf(':');
    if(sep>0){
      const wid=raw.slice(0,sep), fld=raw.slice(sep+1);
      const w=(S.wounds||[]).find(x=>x&&x.id===wid);
      if(w){
        if(fld==='kind') w.kind=e.target.value==='trauma'?'trauma':'wound';
        else if(fld==='severity') w.severity=['light','medium','heavy'].includes(e.target.value)?e.target.value:'light';
        else if(fld==='dmgType') w.dmgType=String(e.target.value||'').trim().slice(0,60);
        else if(fld==='location') w.location=String(e.target.value||'').trim().slice(0,80);
        else if(fld==='source') w.source=String(e.target.value||'').trim().slice(0,110);
        save(); renderMain();
      }
    }
    return;
  }
  if(e.target?.dataset?.formPalette){
    if(CLOUD.viewingRemote) return;
    setFormPalette(e.target.dataset.formPalette, e.target.value);
    return;
  }
  if(e.target?.dataset?.formField){
    if(CLOUD.viewingRemote) return;
    const raw=String(e.target.dataset.formField||'');
    const sep=raw.lastIndexOf(':');
    if(sep>0){
      const fid=raw.slice(0,sep), fld=raw.slice(sep+1);
      const fs=ensureSheetFormsReady(S);
      const fm=fs.items.find(f=>f&&f.id===fid);
      if(fm){
        if(fld==='name'){
          const v=String(e.target.value||'').trim().slice(0,48);
          fm.name=v||(fm.isBase?'Grundform':'Form');
          if(!v) e.target.value=fm.name;
        }else if(fld==='icon'){
          const v=String(e.target.value||'').trim().slice(0,8);
          fm.icon=v||(fm.isBase?'🧑':'🐺');
          if(!v) e.target.value=fm.icon;
        }else if(fld==='color'){
          fm.color=isHex(e.target.value)?e.target.value:'';
          if(UI.modal==='forms') renderModal();
        }
        renderHeader();
        save(true);
      }
    }
    return;
  }
  if(e.target?.dataset?.pwTxtexpSel&&UI.pwTextExport){
    const mode=e.target.dataset.pwTxtexpSel;
    if(mode==='section'){
      UI.pwTextExport.sectionId=String(e.target.value||'');
    }else if(mode==='item'){
      const [k,...rest]=String(e.target.value||'').split(':');
      UI.pwTextExport.kind=k==='augment'?'augment':'power';
      UI.pwTextExport.id=rest.join(':');
    }
    renderModal();
    return;
  }
  if(e.target?.dataset?.atagMod&&UI.editArmorTagDraft&&Array.isArray(UI.editArmorTagDraft.mods)){
    const [idxRaw,f]=e.target.dataset.atagMod.split(':');
    const mod=UI.editArmorTagDraft.mods[toInt(idxRaw,-1)];
    if(mod){
      if(e.target.type==='checkbox') mod[f]=Boolean(e.target.checked);
      else if(f==='val') mod.val=mod.type==='stat'&&mod.target==='moveBase'?toFlt(e.target.value,0):toInt(e.target.value,0);
      else mod[f]=e.target.value;
      renderModal();
    }
    return;
  }
  {const el=e.target;if(el&&el.matches&&el.matches('[data-fb-backlog-user]')){if(!CLOUD.isAdmin)return;FEEDBACK.backlogUser=el.value||'all';renderModal();return;}}
  if(e.target&&e.target.dataset?.tmarkerName){
    if(!canManageIconsOrMarkers()) return;
    const mid=String(e.target.dataset.tmarkerName||'').trim();
    const list=[...(TOKEN_MARKERS.items||[])];
    const item=list.find(x=>x&&x.id===mid);
    if(item){
      item.name=String(e.target.value||'').trim().slice(0,48);
      saveTokenMarkersToServer(list,'');
    }
    return;
  }
  if(e.target&&e.target.dataset?.prepDraft){
    const dk=e.target.dataset.prepDraft;
    if(dk==='attr'){UI.prepDraftAttr=String(e.target.value||'PR');}
    else if(dk==='skill'){UI.prepDraftSkillId=String(e.target.value||'');}
    else if(dk==='action'){UI.prepDraftAction=String(e.target.value||'');}
    else if(dk==='actionPower'){
      const pid=String(e.target.value||'').trim();
      UI.prepDraftActionPowerId=pid;
      if(pid){
        const pw=(S.powers||[]).find(x=>x&&x.id===pid);
        const isBasis=pw&&((Array.isArray(pw.tags)&&pw.tags.some(t=>String(t).toLowerCase()==='basisaktion'))||String(pw.templateId||'').startsWith('umwf')||String(pw.templateId||'').startsWith('basis_'));
        UI.prepDraftN=isBasis?1:2;
        renderMain();
      }
    }
    else if(dk==='n'){
      const defN=UI.prepDraftKind==='attr'?1:2;
      UI.prepDraftN=Math.max(0,Math.min(10,toInt(e.target.value,defN)));
    }
    return;
  }
  if(e.target&&e.target.dataset?.prepN){
    const p=(S.preparations||[]).find(x=>x&&x.id===e.target.dataset.prepN);
    if(p){ p.n=Math.max(0,Math.min(10,toInt(e.target.value,2))); invalidateModsCache(); syncDiceFromSheet(); if(D.open) renderDice(); save(); }
    return;
  }
  if(e.target&&e.target.dataset?.inspInp){renderMain();save();return;}
  const stEl=e.target;
  if(stEl&&stEl.dataset&&(stEl.dataset.stStacks||stEl.dataset.stOvr)){
    renderMain(); renderHeader(); renderDice(); if(stEl.dataset.stStacks) broadcastSheetStatuses(S); save();
    return;
  }
  const el=e.target, t=el;
  if(el.dataset.gmEnemyStanceFilter){CLOUD.gmEnemyStanceFilter=String(el.value||'');refreshGmEnemiesGridDOM();return;}
  if(el.id==='selNewTplStance'){CLOUD.newTemplateStance=String(el.value||'');return;}
  if(el.dataset.lobbyBookSel){
    const val=String(el.value||'').trim();
    if(!val||val==='camp'){
      const shared=getCampaignSharedPages(CLOUD.activeCampaignId);
      CLOUD.activePublicPageKey='camp::'+(shared[0]?.id||'camp_main');
    }else{
      const firstPid=(val===S.charId&&!CLOUD.viewingRemote?(S.campaignNotes||[]).find(n=>n&&n.isPublic)?.id:'')||CLOUD.registry.publicNotes?.[val]?.pages?.[0]?.id||'cn_public';
      CLOUD.activePublicPageKey=`${val}::${firstPid}`;
    }
    CLOUD.confirmDelCampPageId=null;
    renderMain();
    return;
  }
  if(el.dataset.cres==='name'){syncCresRenameInTokens(el.dataset.prevCres||'',cresName());el.dataset.prevCres=cresName();renderHeader();syncLiveCalculations();return;}
  if(el.dataset.exsec?.endsWith(':name')){const id=el.dataset.exsec.split(':')[0],ex=(S.extraSecList||[]).find(x=>x.id===id);if(ex){syncCresRenameInTokens(el.dataset.prevExName||'',getExtraSecName(ex));el.dataset.prevExName=getExtraSecName(ex);renderHeader();syncLiveCalculations();}return;}
  if(el.dataset.mv?.endsWith(':ovr')&&String(el.value).trim()===''){renderMain();save();return;}
  if(el.dataset.bstInp){if(String(el.value??'').trim()===''){S.bstOvr='';S.bst=getBstAuto();}renderMain();save();return;}
  if(el.dataset.charSizeSel){
    if(!S.charSize||typeof S.charSize!=='object') S.charSize={level:0,ovr:'',customLevels:[]};
    S.charSize.level=toInt(el.value,0);
    S.charSize.ovr='';
    renderMain(); if(D.open){applyDiceAutoAdvDis(false);renderDice();} save();
    return;
  }
  if(el.dataset.charSizeOvr){
    if(!S.charSize||typeof S.charSize!=='object') S.charSize={level:0,ovr:'',customLevels:[]};
    const raw=String(el.value??'').trim();
    if(raw===''){
      S.charSize.ovr='';
    }else{
      const num=toInt(raw,toInt(S.charSize.level,0));
      S.charSize.ovr=(num===toInt(S.charSize.level,0))?'':String(num);
    }
    renderMain(); if(D.open){applyDiceAutoAdvDis(false);renderDice();} save();
    return;
  }
  if(el.dataset.hz&&el.dataset.hz.endsWith(':size')){
    const [id]=el.dataset.hz.split(':'), z=S.hitZones.find(x=>x.id===id);
    if(z){
      z.size=String(el.value||'normal');
      renderMain(); if(D.open){applyDiceAutoAdvDis(false);renderDice();} save();
    }
    return;
  }
  if(t.dataset.cnFolderSel){
    ensureCampNotesStructure();
    const pg=S.campaignNotes.find(n=>n.id===t.dataset.cnFolderSel);
    const targetF=S.campNoteFolders.find(f=>f.id===t.value);
    if(pg&&targetF){
      pg.folderId=targetF.id;
      pg.isPublic=Boolean(targetF.isPublic);
      pg.updatedAt=stamp();
      syncPublicNotesAfterChange(pg);
      save(); renderCampNotes();
    }
    return;
  }
  if(t.dataset.cnTitle||t.dataset.cnfolderName){renderCampNotes();save();return;}
  if(el.dataset.invsecf?.endsWith(':name')){const [id]=el.dataset.invsecf.split(':');syncInvSecNameDOM(id);save();return;}
  if(el.dataset.secf?.endsWith(':name')||el.dataset.sksecf?.endsWith(':name')){renderMain();save();return;}
  if(el.dataset.skBon){const sk=S.skills.find(x=>x.id===el.dataset.skBon);if(sk){if(String(el.value).trim()==='')sk.bonusOvr='';renderMain();save();}return;}
  if(el.dataset.secParent){
    const sec=S.powerSections.find(s=>s.id===el.dataset.secParent), pid=el.value;
    if(sec){
      if(!canSetSecParent(S.powerSections,sec.id,pid)){toast('⚠️ Zyklus verhindert: Eine Sektion kann nicht in sich selbst oder ihre Untersektion gelegt werden.');renderMain();return;}
      sec.parentSectionId=pid;
      if(pid){const par=S.powerSections.find(s=>s.id===pid);if(par)par.collapsed=false;}
      renderMain();save();
      toast(pid?'Sektion als Unterordner verschachtelt':'Sektion auf Hauptebene verschoben');
    }
    return;
  }
  if(el.dataset.sksecParent){
    const sec=S.skillSections.find(s=>s.id===el.dataset.sksecParent), pid=el.value;
    if(sec){
      if(!canSetSecParent(S.skillSections,sec.id,pid)){toast('⚠️ Zyklus verhindert: Eine Sektion kann nicht in sich selbst oder ihre Untersektion gelegt werden.');renderMain();return;}
      sec.parentSectionId=pid;
      if(pid){const par=S.skillSections.find(s=>s.id===pid);if(par)par.collapsed=false;}
      renderMain();save();
      toast(pid?'Sektion als Unterordner verschachtelt':'Sektion auf Hauptebene verschoben');
    }
    return;
  }
  if(el.dataset.secArt){const sec=S.powerSections.find(s=>s.id===el.dataset.secArt);if(sec){sec.filterArt=el.value;UI.confirmSecPullId=null;renderMain();save();}return;}
  if(el.dataset.sksecFilter){const sec=S.skillSections.find(s=>s.id===el.dataset.sksecFilter);if(sec){sec.filterAttr=el.value;UI.confirmSkSecPullId=null;renderMain();save();}return;}
  if(el.dataset.pwSecSel){const p=S.powers.find(x=>x.id===el.dataset.pwSecSel);if(p){p.sectionId=getValidPwSecId(el.value);if(p.sectionId){const tSec=S.powerSections.find(s=>s.id===p.sectionId);if(tSec)tSec.collapsed=false;}renderMain();save();}return;}
  if(el.dataset.augSecSel){const ag=S.augments.find(a=>a.id===el.dataset.augSecSel);if(ag&&!ag.parentPowerId){ag.sectionId=getValidPwSecId(el.value);if(ag.sectionId){const tSec=S.powerSections.find(s=>s.id===ag.sectionId);if(tSec)tSec.collapsed=false;}renderMain();save();}return;}
  if(el.dataset.skSecSel){const sk=S.skills.find(x=>x.id===el.dataset.skSecSel);if(sk){sk.sectionId=el.value;renderMain();save();}return;}
  if(el.dataset.invsecParent){
    const sec=(S.invSections||[]).find(s=>s.id===el.dataset.invsecParent), pid=el.value;
    if(sec){
      if(!canSetSecParent(S.invSections,sec.id,pid)){toast('⚠️ Zyklus verhindert: Ein Beutel kann nicht in sich selbst oder seinen Unterordner gelegt werden.');renderMain();return;}
      sec.parentSectionId=pid;
      if(pid){const par=S.invSections.find(s=>s.id===pid);if(par)par.collapsed=false;}
      renderMain();save();
      toast(pid?'Beutel als Unterordner verschachtelt':'Beutel auf Hauptebene verschoben');
    }
    return;
  }
  if(el.dataset.invSecSel){const it=S.inventory.find(x=>x.id===el.dataset.invSecSel);if(it){it.sectionId=el.value;if(el.value){const par=(S.invSections||[]).find(s=>s.id===el.value);if(par)par.collapsed=false;}renderMain();save();}return;}
  if(el.dataset.pwf?.endsWith(':name')){if(!enforceUniquePwName(el))return;renderMain();save();return;}
  if(el.dataset.pwUcostAmt||el.dataset.pwf?.endsWith(':useAmt')||el.dataset.pwHealAmt||el.dataset.invCharge||el.dataset.invEffAmt||el.dataset.invStStacks||el.dataset.invStPhases||el.dataset.pwStStacks||el.dataset.pwStPhases){renderMain();save();return;}
  if(el.dataset.addInvEff){
    const id=el.dataset.addInvEff, it=(S.inventory||[]).find(x=>x.id===id), res=String(el.value||'').trim();
    if(it&&res){
      if(!Array.isArray(it.consumeEffects)) it.consumeEffects=[];
      it.consumeEffects.push({res,amt:5});
      it.consumable=true;
      renderMain(); save();
    }
    return;
  }
  if(el.dataset.addInvStatus){
    const id=el.dataset.addInvStatus, it=(S.inventory||[]).find(x=>x.id===id), k=String(el.value||'').trim();
    const def=STATUS_DEFS.find(d=>d.k===k);
    if(it&&def){
      if(!Array.isArray(it.consumeStatuses)) it.consumeStatuses=[];
      it.consumeStatuses.push({k:def.k,stacks:1,phases:3,iniDir:def.k==='abgelenkt'?-1:1});
      it.consumable=true;
      renderMain(); save();
    }
    return;
  }
  if(el.dataset.addPwStatus){
    const [kind,id]=el.dataset.addPwStatus.split(':'), it=findPwItem(kind,id), k=String(el.value||'').trim();
    const def=STATUS_DEFS.find(d=>d.k===k);
    if(it&&def){
      if(!Array.isArray(it.fxSelfStatuses)) it.fxSelfStatuses=[];
      const defPh=it.fxDurOn?Math.max(1,toInt(it.fxDurN,1)):3;
      it.fxSelfStatuses.push({k:def.k,stacks:1,phases:defPh,iniDir:def.k==='abgelenkt'?-1:1});
      renderMain(); save();
    }
    return;
  }
  if(el.dataset.addPwHeal){
    const [kind,id]=el.dataset.addPwHeal.split(':'), it=findPwItem(kind,id), res=String(el.value||'').trim();
    if(it&&res){
      if(!Array.isArray(it.fxHealEffects)) it.fxHealEffects=[];
      const defAmt=(res==='lp_regen'||res==='mlp_regen'||res==='lp_mlp_regen')?1:5;
      it.fxHealEffects.push({res,amt:defAmt});
      it.fxHealOn=true;
      renderMain(); save();
    }
    return;
  }
  if(el.dataset.addPwUcost){
    const [kind,id]=el.dataset.addPwUcost.split(':'), it=findPwItem(kind,id), res=String(el.value||'').trim();
    if(it&&res){
      if(!Array.isArray(it.useCosts)) syncPwUseCostsLegacy(it);
      it.useCosts.push({res,amt:1});
      syncPwUseCostsLegacy(it);
      renderMain(); save();
    }
    return;
  }
  if(el.dataset.skcost||el.dataset.trcost||el.dataset.pwcost){renderAll();return;}
  if(el.id==='inpDirectLvl'){S.progression.level=Math.max(1,toInt(el.value,1));logChron(`Stufe auf ${S.progression.level} gesetzt.`);renderAll();return;}
  if(el.id==='inpDirectEp'){applyEp(el.value,'EP geändert');renderAll();return;}
  if(el.dataset.skSel){
    const [id,f]=el.dataset.skSel.split(':'),sk=S.skills.find(x=>x.id===id);
    if(sk){
      sk[f]=f==='rank'?toInt(el.value,0):el.value;
      if(f==='sectionId'&&el.value){const tSec=S.skillSections.find(s=>s.id===el.value);if(tSec)tSec.collapsed=false;}
      if(f==='linkedAttr'&&D.skillId===sk.id&&!D.weaponId) D.attrKey=sk.linkedAttr;
      if(!sk.manualCost){const auto=calcAutoSkCost(sk.category,sk.rank);sk.customSp=auto.sp;sk.customMsp=auto.msp;}
      syncDiceFromSheet();renderAll();
    }
    return;
  }
  if(el.dataset.pwTier){const [kind,id]=el.dataset.pwTier.split(':'),it=findPwItem(kind,id);if(it&&PW_TIERS[el.value]){it.tier=el.value;const d=PW_TIERS[it.tier];if(!it.manualCost){it.sp=d.sp;it.msp=d.msp;}renderAll();}return;}
  if(el.dataset.pwSkcnt){
    const [kind,id]=el.dataset.pwSkcnt.split(':'),it=findPwItem(kind,id);
    if(it){
      const clean=String(el.value||'').replace(/\D/g,'').replace(/^0+/,'');
      const finalVal=clean||'1';
      if(el.value!==finalVal) el.value=finalVal;
      it.bldSkCnt=finalVal;
      updatePwBuilderChipDOM(kind,id);
      save();
    }
    return;
  }
  if(el.dataset.pwSitcnt){
    const [kind,id]=el.dataset.pwSitcnt.split(':'),it=findPwItem(kind,id);
    if(it){
      const clean=String(el.value||'').replace(/\D/g,'').replace(/^0+/,'');
      const finalVal=clean||'1';
      if(el.value!==finalVal) el.value=finalVal;
      it.bldSitCnt=finalVal;
      updatePwBuilderChipDOM(kind,id);
      save();
    }
    return;
  }
  if(el.dataset.eqDynTarget||el.dataset.eqDynVar||el.dataset.eqDynPreset||el.dataset.eqDynRound){
    const id=el.dataset.eqDynTarget||el.dataset.eqDynVar||el.dataset.eqDynPreset||el.dataset.eqDynRound;
    const ar=(S.armors||[]).find(a=>a.id===id);
    const st=UI.eqDynOpen?.[id];
    if(ar&&st){
      if(el.dataset.eqDynTarget){
        st.target=el.value;
        const parsed=parseEqDynPresetFromVal(getArmorDynTargetRawVal(ar,st.target),st.varName||'WK');
        st.varName=parsed.varName;
        st.factor=parsed.factor;
        st.round=parsed.round;
      }else if(el.dataset.eqDynVar){
        st.varName=el.value;
      }else if(el.dataset.eqDynPreset){
        if(el.value!=='__custom__') st.factor=el.value;
      }else if(el.dataset.eqDynRound){
        st.round=el.value;
      }
      renderMain();
    }
    return;
  }
  if(el.dataset.pwDynPreset){
    const [kind,id]=el.dataset.pwDynPreset.split(':'),it=findPwItem(kind,id);
    if(it&&el.value!=='__custom__'){
      it.bldDynFactor=el.value;
      const facInp=document.querySelector(`input[data-pwf="${kind}:${id}:bldDynFactor"]`);
      if(facInp) facInp.value=el.value;
      updatePwBuilderChipDOM(kind,id);
      save();
    }
    return;
  }
  if(el.dataset.diceEditXs){
    const fld=el.dataset.diceEditXs;
    if(D.editXferSitDraft&&typeof D.editXferSitDraft==='object'){
      if(fld==='n') D.editXferSitDraft.n=Math.max(1,toInt(el.value,1));
      else D.editXferSitDraft[fld]=el.value;
      if(fld==='scope') renderDice();
    }
    return;
  }
  if(el.dataset.fxXfer){
    const parts=el.dataset.fxXfer.split(':');
    const kind=parts[0], id=parts[1], idx=toInt(parts[2],-1), fld=parts[3];
    const it=findPwItem(kind,id);
    if(it&&idx>=0&&fld){
      if(!Array.isArray(it.fxXferList)||!it.fxXferList.length) it.fxXferList=getActiveXferList(it);
      if(it.fxXferList[idx]){
        if(fld==='n'||fld==='durN') it.fxXferList[idx][fld]=Math.max(1,toInt(el.value,1));
        else it.fxXferList[idx][fld]=el.value;
        if(fld==='scope'&&el.value==='attr'&&!it.fxXferList[idx].attrKey) it.fxXferList[idx].attrKey=ATTRS[0]?.k||'ST';
        renderMain(); save();
      }
    }
    return;
  }
  if(el.dataset.pwSel){
    const [kind,id,f]=el.dataset.pwSel.split(':'),it=findPwItem(kind,id);
    if(it){
      it[f]=el.value;
      if(f==='bldDmgPool'){
        if(el.value==='ment') it.bldDmgSub='all';
        it.bldDmgTypes=[];
        renderMain(); save();
        return;
      }
      if(f==='bldRegenOp'){
        it.bldRegenVal=el.value==='mult'?'2':(el.value==='set'?'0':'+1');
        renderMain(); save();
        return;
      }
      if(f==='bldSkApplyTo'){
        const nextMode=el.value==='scale'?'scale':'test';
        it.bldSkApplyTo=nextMode;
        if(nextMode==='scale'){
          if(!it.bldSkId||(!String(it.bldSkId).startsWith('attr:')&&it.bldSkId!=='all_attrs')) it.bldSkId='all_attrs';
        }else{
          const named=(S.skills||[]).filter(s=>s&&String(s.name||'').trim()).sort((a,b)=>String(a.name).trim().localeCompare(String(b.name).trim(),'de'));
          if(!it.bldSkId||it.bldSkId==='all_attrs'||(!String(it.bldSkId).startsWith('attr:')&&!named.some(s=>s.id===it.bldSkId))) it.bldSkId=named[0]?.id||'attr:ST';
        }
        renderMain(); save();
        return;
      }
      if(f==='bldSkKind'||f==='bldSkId'||f==='bldSitKind'||f==='bldSitScope'||f==='bldStat'||f==='bldDynVar'||f==='bldDynRound'||f==='bldDynTarget'||f==='bldFormTarget'||f==='bldFormRound'||f==='bldDmgSub'||f==='bldRegenPool'){
        if(f==='bldDynTarget'&&['desc','effects','rules'].includes(el.value)){
          lastPwFieldById[id]=el.value;
          if(RTF_STATE.lastActiveRtfEl&&RTF_STATE.lastActiveRtfEl.dataset?.pwf?.startsWith(`${kind}:${id}:`)&&!RTF_STATE.lastActiveRtfEl.dataset.pwf.endsWith(`:${el.value}`)){
            RTF_STATE.lastActiveRtfEl=null;
            RTF_STATE.lastActiveRtfRange=null;
          }
        }
        updatePwBuilderChipDOM(kind,id);
        save();
      }else{
        if(f==='useRes'&&!el.value) it.useAmt=0;
        renderMain();save();
      }
    }
    return;
  }
  if(el.id==='selSecFormulaRound'){
    const inp=$('inpSecFormulaExpr');
    if(inp) inp.dispatchEvent(new Event('input',{bubbles:true}));
    return;
  }
  if(el.dataset.addPwTag){
    const [kind,id]=el.dataset.addPwTag.split(':'), it=findPwItem(kind,id), val=String(el.value||'').trim();
    if(it&&val){
      if(isReservedPwTerm(val)){
        toast(`„${val}“ gehört zu Hauptaktionsart / Aktionsunterarten und kann nicht als Tag hinzugefügt werden.`);
      }else{
        if(!Array.isArray(it.tags)) it.tags=[];
        const isNew=!it.tags.some(t=>t.toLowerCase()===val.toLowerCase());
        if(isNew) it.tags.push(val);
        if(isNew&&val.toLowerCase()==='eigenschaft'&&!it.hideSpendBtn){
          const hasCombatArt=getPwMainArts(it).some(a=>['Vollaktion','Hauptaktion','Schnellaktion','Übergreifende Aktion'].includes(a));
          const hasCosts=Boolean(formatPwUseCosts(it));
          if(!hasCombatArt&&!hasCosts&&!it.actionRoll?.enabled){
            it.hideSpendBtn=true;
            toast('🚫 Tag „Eigenschaft“ gesetzt – Einsetzen-Button ausgeblendet (jederzeit individuell umschaltbar).');
          }
        }
        save(); renderMain();
      }
    }
    return;
  }
  if(el.dataset.agLink){const ag=S.augments.find(a=>a.id===el.dataset.agLink);if(ag){if(el.value&&getLinkedAugs(el.value).length>=3){toast('Maximal 3 Augmente pro Kraft!');renderMain();return;}if(el.value)linkAugToPower(ag,el.value);else unlinkAugFromPower(ag);renderMain();save();}return;}
  if(el.dataset.linkSlot){const pid=el.dataset.linkSlot,ag=S.augments.find(a=>a.id===el.value);if(ag&&getLinkedAugs(pid).length<3){linkAugToPower(ag,pid);renderMain();save();toast('Augment in Slot verknüpft');}return;}
  if(el.dataset.augQuickLink){
    const aid=el.dataset.augQuickLink, pid=String(el.value||'').trim();
    const ag=S.augments.find(a=>a&&a.id===aid), pw=S.powers.find(p=>p&&p.id===pid);
    if(ag&&pw){
      if(getLinkedAugs(pid).length>=3){toast(`⚠️ „${pw.name||'Kraft'}“ hat bereits 3/3 Augmente.`);renderMain();return;}
      linkAugToPower(ag,pid);
      renderMain();
      save();
      toast(`🧩 „${ag.name||'Augment'}“ an „${pw.name||'Kraft'}“ zugeordnet!`);
    }
    return;
  }
  if(el.dataset.adminCharOwnerSel){
    if(!CLOUD.isAdmin) return;
    CLOUD.adminCharOwner=String(el.value||'');
    CLOUD.confirmAdminTrashCharId=null;
    refreshAdminCharsListDOM();
    return;
  }
  if(el.dataset.adminCharCampSel){
    if(!CLOUD.isAdmin) return;
    CLOUD.adminCharCamp=String(el.value||'');
    CLOUD.confirmAdminTrashCharId=null;
    refreshAdminCharsListDOM();
    return;
  }
  if(el.dataset.campAddUserSel){
    if(!canManageCampaign(CLOUD.activeCampaignId)) return;
    const val=el.value.trim();
    if(val) addCampaignAllowedUser(val);
    return;
  }
  if(el.dataset.adminAssign){
    if(!CLOUD.isAdmin) return;
    const cid=el.dataset.adminAssign, newOwn=el.value.trim();
    if(newOwn) CLOUD.registry.claims[cid]=newOwn;
    else CLOUD.registry.claims[cid]="";
    const ch=CLOUD.list.find(x=>x.id===cid);
    if(ch) ch.owner=newOwn;
    if(S.charId===cid) S.owner=newOwn;
    updateCloudCharacterMeta(cid,d=>{d.owner=newOwn;if(d._summary)d._summary.owner=newOwn;},newOwn?`👑 Besitzer auf „${newOwn}“ geändert`:'👑 Charakter auf „Frei“ gesetzt');
    return;
  }
  if(el.id==='selNewCharCamp'){CLOUD.newCharCampId=el.value;return;}
  if(el.dataset.adminCampChar){
    const cid=el.dataset.adminCampChar, newCampId=String(el.value||'default').trim()||'default';
    const owner=getCharOwner(cid), isMyChar=Boolean(owner&&CLOUD.currentUser&&owner.toLowerCase()===CLOUD.currentUser.toLowerCase());
    if(!CLOUD.isAdmin&&!isMyChar&&!canManageCampaign(getCharCampaignId(cid))) return;
    const camps=CLOUD.isAdmin?getActiveCampaigns():getCreatableCampaigns(CLOUD.currentUser);
    const targetCamp=camps.find(c=>c.id===newCampId)||camps[0]||{id:'default',name:'Ohne Kampagne / Allgemein'};
    const effCampId=targetCamp.id;
    if(!CLOUD.registry.charCampaigns||typeof CLOUD.registry.charCampaigns!=='object') CLOUD.registry.charCampaigns={};
    CLOUD.registry.charCampaigns[cid]=effCampId;
    const ch=CLOUD.list.find(x=>x.id===cid);
    if(ch) ch.campaignId=effCampId;
    if(S.charId===cid){S.campaignId=effCampId;save(false);}
    const charName=ch?.name||(S.charId===cid?S.profile.name:'')||'Charakter';
    updateCloudCharacterMeta(cid,d=>{d.campaignId=effCampId;if(d._summary)d._summary.campaignId=effCampId;},`🗺️ „${charName}“ in „${targetCamp.name}“ verschoben!`);
    return;
  }
  if(el.dataset.dicePowerSel){selectDicePower(el.value);return;}
  if(el.dataset.chrLogQ!==undefined){ UI.chrLogQ=el.value; renderMain(); return; }
  if(el.dataset.chrLogKind!==undefined){ UI.chrLogKind=el.value; renderMain(); return; }
  if(el.dataset.pwArInp){renderMain();if(D.open)renderDice();save();return;}
  if(el.dataset.pwArSel){
    const [kind,id,f,rIdxRaw]=el.dataset.pwArSel.split(':'), it=findPwItem(kind,id), rIdx=Math.max(0,toInt(rIdxRaw,0));
    if(it){
      const ar=getPowerRollAt(it,rIdx);
      const v=String(el.value??'');
      const isCurRoll=(D.powerId===it.id&&toInt(D.powerRollIdx,0)===rIdx);
      if(f==='rollCat'){
        ar.rollCat=['Normaler Test','Trefferwurf','Parieren','Blocken','Ausweichen'].includes(v)?v:'Normaler Test';
        if(isCurRoll) D.wRollCat=ar.rollCat;
      }else if(f==='skillId'){
        ar.skillId=v;
        const sk=(S.skills||[]).find(s=>s.id===v);
        ar.skillName=sk?String(sk.name||'').trim():'';
        if(isCurRoll) D.skillId=sk?sk.id:null;
      }else if(f==='attrKey'){
        ar.attrKey=ATTRS.some(a=>a.k===v)?v:'';
        if(isCurRoll) D.attrKey=ar.attrKey||(resolvePowerActionSkill(ar,S)?.linkedAttr||null);
      }else if(f==='selfModKind'){
        ar.selfModKind=v==='dis'?'dis':'adv';
      }else if(f==='dmgType'){
        ar.dmgType=v.trim();
      }else if(f==='targetModKind'){
        ar.targetModKind=v==='adv'?'adv':'dis';
      }else if(f==='weaponId'){
        ar.weaponId=v;
        if(isCurRoll) D.weaponId=v||null;
      }else if(f==='oppDefMode'){
        ar.oppDefMode=['auto','attr','preset','manual'].includes(v)?v:'auto';
      }else if(f==='oppDefAttr'){
        ar.oppDefAttr=ATTRS.some(a=>a.k===v)?v:'KO';
      }else if(f==='oppDefPreset'){
        ar.oppDefPreset=['dodge','parry','block','attack'].includes(v)?v:'dodge';
      }
      setPowerRollAt(it,rIdx,ar);
      syncDiceFromSheet();
      renderMain();
      if(D.open) renderDice();
      save();
    }
    return;
  }
  if(el.dataset.cstInp==='maxStacksExpr'||el.dataset.cstInp==='color'||el.dataset.cstInp==='defaultDurN'){
    if(UI.custStDraft) renderModal();
    return;
  }
  if(el.dataset.cstModInp){
    const [,fld]=el.dataset.cstModInp.split(':');
    if(UI.custStDraft&&['expr','val','dmgType','dmgTypes','sitLabel','skillName','diff','advPerFail'].includes(fld)){
      renderModal();
    }
    return;
  }
  if(el.dataset.stTimer){
    const k=el.dataset.stTimer, val=String(el.value||'manual');
    if(val!=='__keep__'){
      const def=findStatusDef(k,S);
      if(setManualStatusTimer(k,val,1,S)){
        renderMain(); renderHeader(); save();
        toast(val==='manual'?`📌 Timer für „${def?.name||k}“ gelöst (manuell aktiv).`:`⏱ Laufzeit für „${def?.name||k}“ gesetzt: ${durLabel(val,1)}.`);
      }
    }
    return;
  }
  if(el.dataset.invStDurtype){
    const [id,sIdxRaw]=String(el.dataset.invStDurtype).split(':');
    const it=(S.inventory||[]).find(x=>x.id===id);
    const sIdx=toInt(sIdxRaw,-1);
    if(it&&Array.isArray(it.consumeStatuses)&&it.consumeStatuses[sIdx]){
      const val=String(el.value||'phases');
      it.consumeStatuses[sIdx].durType=val;
      if(val==='manual') it.consumeStatuses[sIdx].phases=0;
      else if(val==='phases'&&toInt(it.consumeStatuses[sIdx].phases,0)<=0) it.consumeStatuses[sIdx].phases=1;
      renderMain(); save();
    }
    return;
  }
  if(el.dataset.pwStDurtype){
    const [kind,id,sIdxRaw]=String(el.dataset.pwStDurtype).split(':');
    const it=findPwItem(kind,id);
    const sIdx=toInt(sIdxRaw,-1);
    if(it&&Array.isArray(it.fxStatuses)&&it.fxStatuses[sIdx]){
      const val=String(el.value||'phases');
      it.fxStatuses[sIdx].durType=val;
      if(val==='manual') it.fxStatuses[sIdx].phases=0;
      else if(val==='phases'&&toInt(it.fxStatuses[sIdx].phases,0)<=0) it.fxStatuses[sIdx].phases=1;
      renderMain(); save();
    }
    return;
  }
  if(el.dataset.cstSel){
    if(UI.custStDraft){
      const k=el.dataset.cstSel;
      if(k==='stackDecayMode') UI.custStDraft.stackDecayMode=String(el.value||'refresh_all');
      else if(k==='defaultDurType') UI.custStDraft.defaultDurType=String(el.value||'manual');
      else if(k==='defaultDurOwner') UI.custStDraft.defaultDurOwner=el.value==='caster'?'caster':'target';
      renderModal();
    }
    return;
  }
  if(el.dataset.cstModSel){
    if(UI.custStDraft&&Array.isArray(UI.custStDraft.modules)){
      const [mIdxRaw,fld]=el.dataset.cstModSel.split(':');
      const mIdx=toInt(mIdxRaw,-1);
      const mod=UI.custStDraft.modules[mIdx];
      if(mod){
        const nextVal=String(el.value||'');
        mod[fld]=nextVal;
        if(mod.type==='trigger'&&fld==='action'){
          if(nextVal==='heal'){
            if(!['lp','mlp','lp_mlp_regen','ap','map'].includes(mod.res)) mod.res='lp_mlp_regen';
            if(!mod.expr||mod.expr==='-1') mod.expr=mod.res==='lp_mlp_regen'?'':'LP-Regen';
          }else if(nextVal==='damage'){
            if(!['lp','mlp','ap','map'].includes(mod.res)) mod.res='lp';
            if(!mod.expr||mod.expr==='-1') mod.expr='X';
          }else if(nextVal==='mod_stacks'){
            mod.expr='-1';
            mod.delta=-1;
          }else if(nextVal==='mod_res'){
            if(!['lp','mlp','ap','map'].includes(mod.res)) mod.res='lp';
            if(!mod.expr) mod.expr='-1';
          }
        }
        if(mod.type==='trigger'&&fld==='res'&&mod.action==='heal'){
          if(nextVal==='lp'&&!mod.expr) mod.expr='LP-Regen';
          else if(nextVal==='mlp'&&!mod.expr) mod.expr='mLP-Regen';
        }
        UI.custStDraft.modules[mIdx]=normCustomStatusModule(mod)||mod;
        renderModal();
      }
    }
    return;
  }
  if(el.dataset.cstAliasAdd!==undefined){
    const mIdx=toInt(el.dataset.cstAliasAdd,-1), rk=String(el.value||'').trim();
    if(UI.custStDraft&&Array.isArray(UI.custStDraft.modules)&&UI.custStDraft.modules[mIdx]&&rk){
      const mod=UI.custStDraft.modules[mIdx];
      if(!Array.isArray(mod.keys)) mod.keys=[];
      if(!mod.keys.includes(rk)) mod.keys.push(rk);
      renderModal();
    }
    el.value='';
    return;
  }
  if(el.dataset.stspecInp || el.dataset.stspecKeyStacks){
    renderMain();
    save();
    return;
  }
  if(el.dataset.stspecSel){
    const [owner,id,sIdxRaw,f]=el.dataset.stspecSel.split(':'), host=resolveStatusSpecHost(owner,id), sIdx=toInt(sIdxRaw,-1);
    if(host&&Array.isArray(host.list)&&host.list[sIdx]){
      const sp=host.list[sIdx], v=String(el.value||'').trim();
      if(f==='statusKey'){
        const conflicts=getConflictingStatusKeysForSpec(host.list,sIdx);
        if(conflicts.has(v)){
          const sNm=findStatusDef(v,S)?.name||v;
          toast(`⚠️ „${sNm}“ wird bereits ${sp.op==='remove'?'ausgelöst':'entfernt'} und kann nicht gleichzeitig ${sp.op==='remove'?'entfernt':'ausgelöst'} werden.`);
          renderMain();
          return;
        }
        sp.statusKey=v;
        sp.statusKeys=[v];
        sp.stacksByKey={ [v]: String(sp.stacks||'1').trim()||'1' };
      }else if(f==='target'){
        const nextTgt=['self','target','multi'].includes(v)?v:'target';
        sp.target=nextTgt;
        const conflicts=getConflictingStatusKeysForSpec(host.list,sIdx,sp.op,nextTgt);
        if(conflicts.size){
          const curKeys=getStatusSpecKeys(sp);
          const cleanKeys=curKeys.filter(k=>!conflicts.has(k));
          const dropped=curKeys.filter(k=>conflicts.has(k));
          if(dropped.length){
            const fallback=cleanKeys.length?cleanKeys:[pickFirstNonConflictingStatusKey(host.list.filter((_,i)=>i!==sIdx),sp.op,nextTgt,['gestaerkt','geschwaecht','beweglich','eingeschraenkt'],getAllStatusDefs(S))];
            sp.statusKeys=fallback;
            sp.statusKey=fallback[0]||'gestaerkt';
            const dNames=dropped.map(k=>findStatusDef(k,S)?.name||k).join(', ');
            toast(`⚠️ Konflikt auf demselben Ziel vermieden: ${dNames} wurde angepasst.`);
          }
        }
      }else if(f==='triggerWhen') sp.triggerWhen=['always','on_hit','on_crit','manual'].includes(v)?v:'on_hit';
      else if(f==='rollIdx'){
        if(v==='__add_roll__'&&(owner==='power'||owner==='augment')&&host.item){
          const it=host.item;
          if(!Array.isArray(it.extraRolls)) it.extraRolls=[];
          if(it.extraRolls.length<5){
            const prev=getPowerRollAt(it,it.extraRolls.length);
            const nextRoll=normActionRoll({
              enabled:true,
              rollLabel:'',
              rollCat:prev.rollCat||'Normaler Test',
              skillId:prev.skillId||'',
              skillName:prev.skillName||'',
              attrKey:prev.attrKey||'',
              dealsEgDmg:prev.dealsEgDmg,
              dmgMode:prev.dmgMode||'eg',
              dmgPool:prev.dmgPool==='ap'?'map':(prev.dmgPool==='lp'?'mlp':prev.dmgPool),
              oppDefMode:prev.oppDefMode||'attr',
              oppDefAttr:prev.oppDefAttr==='KO'?'WK':'KO',
              oppDefPreset:prev.oppDefPreset||'dodge',
              oppDefManualDiff:toInt(prev.oppDefManualDiff,40)
            });
            it.extraRolls.push(nextRoll);
            const newIdx=it.extraRolls.length;
            sp.rollIdx=newIdx;
            if(!UI.pwEditRollIdx) UI.pwEditRollIdx={};
            UI.pwEditRollIdx[it.id]=newIdx;
            syncDiceFromSheet();
            if(D.open) renderDice();
            toast(`🎲 Test #${newIdx+1} (${nextRoll.oppDefMode==='attr'?`vs. ${nextRoll.oppDefAttr}`:'neu'}) erstellt & verknüpft`);
          }
        }else{
          const nextRIdx=toInt(v,-1);
          sp.rollIdx=nextRIdx>=0?nextRIdx:-1;
          const conflicts=getConflictingStatusKeysForSpec(host.list,sIdx,sp.op,sp.target,sp.rollIdx);
          if(conflicts.size){
            const curKeys=getStatusSpecKeys(sp);
            const cleanKeys=curKeys.filter(k=>!conflicts.has(k));
            const dropped=curKeys.filter(k=>conflicts.has(k));
            if(dropped.length){
              const fallback=cleanKeys.length?cleanKeys:[pickFirstNonConflictingStatusKey(host.list.filter((_,i)=>i!==sIdx),sp.op,sp.target,['gestaerkt','geschwaecht','beweglich','eingeschraenkt'],getAllStatusDefs(S),sp.rollIdx)];
              sp.statusKeys=fallback;
              sp.statusKey=fallback[0]||'gestaerkt';
              const dNames=dropped.map(k=>findStatusDef(k,S)?.name||k).join(', ');
              toast(`⚠️ Konflikt bei diesem Test vermieden: ${dNames} wurde angepasst.`);
            }
          }
        }
      }
      else if(f==='durType') sp.durType=v||'default';
      else if(f==='durOwner') sp.durOwner=v==='caster'?'caster':'target';
      else if(f==='removeMode') sp.removeMode=v==='stacks'?'stacks':'all';
      host.list[sIdx]=normStatusSpec(sp);
      renderMain();
      save();
    }
    return;
  }
  if(el.dataset.stspecSavetestMode){
    const [owner,id,sIdxRaw]=el.dataset.stspecSavetestMode.split(':'), host=resolveStatusSpecHost(owner,id), sIdx=toInt(sIdxRaw,-1);
    if(host&&Array.isArray(host.list)&&host.list[sIdx]){
      const sp=host.list[sIdx];
      const nextMode=['target_attr','caster_vs_target','caster_sg'].includes(el.value)?el.value:'target_attr';
      const defTrig=nextMode==='target_attr'?'fail':'success';
      sp.saveTest={ ...(sp.saveTest||{enabled:true,attr:'KO',casterAttr:'WK',diff:40}), enabled:true, mode:nextMode, triggerOn:defTrig };
      host.list[sIdx]=normStatusSpec(sp);
      renderMain();
      save();
    }
    return;
  }
  if(el.dataset.stspecSavetestCattr){
    const [owner,id,sIdxRaw]=el.dataset.stspecSavetestCattr.split(':'), host=resolveStatusSpecHost(owner,id), sIdx=toInt(sIdxRaw,-1);
    if(host&&Array.isArray(host.list)&&host.list[sIdx]){
      const sp=host.list[sIdx];
      sp.saveTest={ ...(sp.saveTest||{enabled:true,mode:'caster_vs_target',attr:'KO',casterAttr:'WK',diff:40}), enabled:true, casterAttr:String(el.value||'WK').trim()||'WK' };
      host.list[sIdx]=normStatusSpec(sp);
      renderMain();
      save();
    }
    return;
  }
  if(el.dataset.stspecSavetestAttr){
    const [owner,id,sIdxRaw]=el.dataset.stspecSavetestAttr.split(':'), host=resolveStatusSpecHost(owner,id), sIdx=toInt(sIdxRaw,-1);
    if(host&&Array.isArray(host.list)&&host.list[sIdx]){
      const sp=host.list[sIdx];
      sp.saveTest={ ...(sp.saveTest||{enabled:true,mode:'target_attr',attr:'KO',casterAttr:'WK',diff:40}), enabled:true, attr:String(el.value||'KO').trim()||'KO' };
      host.list[sIdx]=normStatusSpec(sp);
      renderMain();
      save();
    }
    return;
  }
  if(el.dataset.stspecSavetestTrig){
    const [owner,id,sIdxRaw]=el.dataset.stspecSavetestTrig.split(':'), host=resolveStatusSpecHost(owner,id), sIdx=toInt(sIdxRaw,-1);
    if(host&&Array.isArray(host.list)&&host.list[sIdx]){
      const sp=host.list[sIdx];
      sp.saveTest={ ...(sp.saveTest||{enabled:true,mode:'target_attr',attr:'KO',casterAttr:'WK',diff:40}), enabled:true, triggerOn:el.value==='success'?'success':'fail' };
      host.list[sIdx]=normStatusSpec(sp);
      renderMain();
      save();
    }
    return;
  }
  if(el.dataset.stspecSavetestDiff){
    renderMain();
    save();
    return;
  }
  if(el.dataset.stspecAddKey){
    const [owner,id,sIdxRaw]=el.dataset.stspecAddKey.split(':'), host=resolveStatusSpecHost(owner,id), sIdx=toInt(sIdxRaw,-1);
    const k=String(el.value||'').trim();
    if(host&&Array.isArray(host.list)&&host.list[sIdx]&&k){
      const sp=host.list[sIdx];
      const conflicts=getConflictingStatusKeysForSpec(host.list,sIdx);
      if(conflicts.has(k)){
        const sNm=findStatusDef(k,S)?.name||k;
        toast(`⚠️ „${sNm}“ wird bereits ${sp.op==='remove'?'ausgelöst':'entfernt'} und kann nicht gleichzeitig ${sp.op==='remove'?'entfernt':'ausgelöst'} werden.`);
      }else{
        const cur=getStatusSpecKeys(sp);
        if(!cur.includes(k)){
          if(!sp.stacksByKey||typeof sp.stacksByKey!=='object') sp.stacksByKey={};
          cur.forEach(ck=>{
            if(sp.stacksByKey[ck]===undefined||String(sp.stacksByKey[ck]).trim()===''){
              sp.stacksByKey[ck]=getStatusSpecStacksForKey(sp,ck);
            }
          });
          sp.stacksByKey[k]='1';
          sp.statusKeys=[...cur,k];
          sp.statusKey=sp.statusKeys[0];
          host.list[sIdx]=normStatusSpec(sp);
          save();
        }
      }
      renderMain();
    }
    el.value='';
    return;
  }
  if(el.dataset.stspecAddChoice){
    const [owner,id,sIdxRaw]=el.dataset.stspecAddChoice.split(':'), host=resolveStatusSpecHost(owner,id), sIdx=toInt(sIdxRaw,-1);
    const k=String(el.value||'').trim();
    if(host&&Array.isArray(host.list)&&host.list[sIdx]&&k){
      const sp=host.list[sIdx];
      const conflicts=getConflictingStatusKeysForSpec(host.list,sIdx);
      if(conflicts.has(k)){
        const sNm=findStatusDef(k,S)?.name||k;
        toast(`⚠️ „${sNm}“ wird bereits ${sp.op==='remove'?'ausgelöst':'entfernt'} und kann nicht gleichzeitig als Option gewählt werden.`);
      }else{
        if(!Array.isArray(sp.choices)) sp.choices=[];
        if(!sp.choices.includes(k)) sp.choices.push(k);
        save();
      }
      renderMain();
    }
    el.value='';
    return;
  }
  if(el.dataset.fxSpEn!==undefined){
    const i=toInt(el.dataset.fxSpEn,-1);
    if(UI.fxPrompt&&Array.isArray(UI.fxPrompt.statusPicks)&&UI.fxPrompt.statusPicks[i]){
      UI.fxPrompt.statusPicks[i].enabled=Boolean(el.checked);
      renderFxPrompt();
    }
    return;
  }
  if(el.dataset.fxSpKey!==undefined){
    const i=toInt(el.dataset.fxSpKey,-1);
    if(UI.fxPrompt&&Array.isArray(UI.fxPrompt.statusPicks)&&UI.fxPrompt.statusPicks[i]){
      UI.fxPrompt.statusPicks[i].statusKey=String(el.value||'');
      renderFxPrompt();
    }
    return;
  }
  if(el.dataset.fxSpDur!==undefined){
    const i=toInt(el.dataset.fxSpDur,-1);
    if(UI.fxPrompt&&Array.isArray(UI.fxPrompt.statusPicks)&&UI.fxPrompt.statusPicks[i]){
      UI.fxPrompt.statusPicks[i].durType=String(el.value||'default');
      renderFxPrompt();
    }
    return;
  }
  if(el.dataset.fxSpDurowner!==undefined){
    const i=toInt(el.dataset.fxSpDurowner,-1);
    if(UI.fxPrompt&&Array.isArray(UI.fxPrompt.statusPicks)&&UI.fxPrompt.statusPicks[i]){
      UI.fxPrompt.statusPicks[i].durOwner=el.value==='caster'?'caster':'target';
      renderFxPrompt();
    }
    return;
  }
  if(el.dataset.fxSpTarget!==undefined){
    const i=toInt(el.dataset.fxSpTarget,-1);
    if(UI.fxPrompt&&Array.isArray(UI.fxPrompt.statusPicks)&&UI.fxPrompt.statusPicks[i]){
      UI.fxPrompt.statusPicks[i].targetId=String(el.value||S.charId||'');
      renderFxPrompt();
    }
    return;
  }
  if(el.dataset.combatAddStatus!==undefined){
    const hi=toInt(el.dataset.combatAddStatus,0), k=String(el.value||'').trim();
    if(k){
      const entry=buildStatusOfferPayloadEntry({k,stacks:1,durType:'default',durN:1,durOwner:'target',checked:true},S);
      if(entry){
        mutateCombatHit(hi,h=>{
          if(!Array.isArray(h.statusOffers)) h.statusOffers=[];
          h.statusOffers.push(entry);
          h.offerStatus=''; h.offerNote=''; h.directAppliedNote='';
        });
        renderDice();
      }
    }
    el.value='';
    return;
  }
  if(el.dataset.diceWeaponSel){selectDiceWeapon(el.value);return;}
  if(el.dataset.diceWpEdit){
    const f=el.dataset.diceWpEdit, wid=el.dataset.wid;
    const w=(S.weapons||[]).find(x=>x.id===wid);
    if(w){
      if(f==='wAttr'&&isWeaponMassiv(w)&&el.value!=='ST'){
        w.wAttr='ST';
        toast('Tag „Massiv“ aktiv: Attribut bleibt auf ST');
      }else if(f==='dmgType'){
        w.dmgType=normDmgType(el.value);
      }else{
        w[f]=el.value;
      }
      if(D.weaponId===w.id){
        if(f==='wAttr') D.attrKey=isWeaponMassiv(w)?'ST':w.wAttr;
        if(f==='skillId'){D.skillId=w.skillId||null; if(!D.skillId) D.cSkill='0';}
      }
      invalidateModsCache();
      syncDiceFromSheet();
      if(S.activeTab==='equipment') renderMain();
      renderDice();
      save();
    }
    return;
  }
  if(el.dataset.diceWpInp){
    const [id]=el.dataset.diceWpInp.split(':');
    if(COMBAT.active&&(COMBAT.weaponId===id||(Array.isArray(COMBAT.hits)&&COMBAT.hits.some(h=>h&&h.weaponId===id)))) renderDice();
    save();
    return;
  }
  if(el.dataset.diceShEdit){
    const f=el.dataset.diceShEdit, sid=el.dataset.sid;
    const ar=(S.armors||[]).find(x=>x.id===sid&&isArmorShield(x));
    if(ar){
      ar[f]=el.value;
      if(D.shieldId===ar.id){
        if(f==='wAttr') D.attrKey=ar.wAttr||'ST';
        if(f==='skillId'){D.skillId=ar.skillId||null; if(!D.skillId) D.cSkill='0';}
      }
      invalidateModsCache();
      syncDiceFromSheet();
      if(S.activeTab==='equipment') renderMain();
      renderDice();
      save();
    }
    return;
  }
  if(el.dataset.diceShInp){
    const [id]=el.dataset.diceShInp.split(':');
    if(COMBAT.active&&COMBAT.shieldId===id) renderDice();
    save();
    return;
  }
  if(el.dataset.diceSel){const f=el.dataset.diceSel;if(f==='crit'){const T=calcThreshold(),si=Math.max(0,CRIT_SEQ.indexOf(el.value));D.critOff=si-T.autoCrit;D.crit=CRIT_SEQ[si];}else{D[f]=f==='cnt'?toInt(el.value,1):el.value;}renderDice();return;}
  if(el.dataset.diceMultiOpp){
    const f=el.dataset.diceMultiOpp;
    const cid=String(el.dataset.cid||'').trim();
    if(cid){
      if(f==='weaponId'){updateMultiOppConfig(cid,{oppWeaponId:el.value,oppSitActive:{}});renderDice();return;}
      if(f==='skillId'){updateMultiOppConfig(cid,{oppSkillId:el.value,oppSitActive:{}});renderDice();return;}
    }
    return;
  }
  if(el.dataset.diceDualOpp){
    const f=el.dataset.diceDualOpp;
    const role=el.dataset.role==='off'?'off':'main';
    if(f==='weaponId'){setDualHandOppField(role,{oppWeaponId:el.value},true);applyDiceAutoAdvDis(false);renderDice();return;}
    if(f==='skillId'){setDualHandOppField(role,{oppSkillId:el.value},true);applyDiceAutoAdvDis(false);renderDice();return;}
    return;
  }
  if(el.dataset.diceOpp){
    const f=el.dataset.diceOpp;
    if(f==='charId'){selectDiceOpponent(el.value,{force:false,silent:true});return;}
    if(f==='weaponId'){D.oppWeaponId=el.value;D.oppSitActive={};applyDiceAutoAdvDis(false);renderDice();return;}
    if(f==='skillId'){D.oppSkillId=el.value;D.oppSitActive={};applyDiceAutoAdvDis(false);renderDice();return;}
  }
  if(el.dataset.wpmagCfg){
    const [wid,f]=el.dataset.wpmagCfg.split(':');
    if(f==='count') setWeaponMagCount(wid,el.value);
    else if(f==='cap') setWeaponMagDefaultCap(wid,el.value);
    return;
  }
  if(el.dataset.wpmagF){
    const [wid,mid,f]=el.dataset.wpmagF.split(':');
    const w=(S.weapons||[]).find(x=>x.id===wid), m=w?.magCfg?.mags?.find(x=>x.id===mid);
    if(w&&m){
      if(f==='cap'){
        const newCap=Math.max(1,Math.min(999,toInt(el.value,m.cap||6)));
        const wasFull=m.count>=m.cap;
        m.cap=newCap;
        if(wasFull&&w.magCfg.autoSyncAmmo) m.count=newCap;
        else m.count=Math.min(m.count,newCap);
        if(m.slotOverrides){
          Object.keys(m.slotOverrides).forEach(sk=>{if(toInt(sk,0)>newCap) delete m.slotOverrides[sk];});
        }
        if(w.magCfg.autoSyncAmmo) syncAmmoTotalsFromMagazines(S,{mode:'ensureMin'});
        invalidateModsCache(); syncDiceFromSheet();
        renderMain(); if(D.open) renderDice(); save();
      }else if(f==='name'){
        m.name=String(el.value||'').trim()||`Magazin #${w.magCfg.mags.indexOf(m)+1}`;
        renderMain(); if(D.open) renderDice(); save();
      }
    }
    return;
  }
  if(el.dataset.amf){
    const [id,f]=el.dataset.amf.split(':'),am=S.ammos.find(x=>x.id===id);
    if(am){
      if(f==='qty'){
        am.qty=Math.max(0,toInt(el.value,0));
        el.value=String(am.qty);
      }
      syncLinkedAmmoDOM(id,el);
      save();
    }
    return;
  }
  if(el.dataset.wpf||el.dataset.arf){
    const isW=Boolean(el.dataset.wpf);
    const [id,f]=(isW?el.dataset.wpf:el.dataset.arf).split(':');
    const kind=isW?'weapon':'armor';
    if(!isW&&f==='blockMod'){
      const ar=(S.armors||[]).find(a=>a.id===id);
      if(ar){
        const raw=String(el.value??'').trim();
        if(!raw||/^[+-]?\d+$/.test(raw)){
          const clamped=Math.max(-10,Math.min(10,toInt(raw,0)));
          ar.blockMod=String(clamped);
        }else{
          ar.blockMod=raw;
        }
        invalidateModsCache();
        syncDiceFromSheet();
        renderMain();
        if(D.open) renderDice();
        save();
        return;
      }
    }
    if(!isW&&['grp','mentalProt','protCut','protPierce','protImpact','dmgCut','dmgPierce','dmgImpact'].includes(f)){
      invalidateModsCache();
      renderHeader();
      if(f==='grp'||f==='mentalProt') renderMain();
    }
    syncEquipmentToInventory(S);
    const inv=(S.inventory||[]).find(it=>it?.linkedEq&&it.linkedEq.kind===kind&&it.linkedEq.id===id);
    if(inv&&!document.querySelector(`[data-inv-item="${inv.id}"]`)) renderMain();
    save();
    return;
  }
  if(el.dataset.eqmodVal){
    const [kind,id,mid]=el.dataset.eqmodVal.split(':'), it=findEqItem(kind,id);
    const m=(it&&Array.isArray(it.eqMods))?it.eqMods.find(x=>x.id===mid):null;
    if(m){
      if(m.kind==='stat') m.val=m.target==='moveBase'?String(toFlt(el.value,0)):String(toInt(el.value,0));
      else m.val=String(Math.max(1,Math.abs(toInt(el.value,1))));
      invalidateModsCache(); syncDiceFromSheet(); renderHeader(); renderMain(); if(D.open) renderDice(); save();
    }
    return;
  }
  if(el.dataset.eqmodSitlabel){
    const [kind,id,mid]=el.dataset.eqmodSitlabel.split(':'), it=findEqItem(kind,id);
    const m=(it&&Array.isArray(it.eqMods))?it.eqMods.find(x=>x.id===mid):null;
    if(m){
      m.sitLabel=String(el.value||'').trim();
      invalidateModsCache(); syncDiceFromSheet(); renderMain(); if(D.open) renderDice(); save();
    }
    return;
  }
  if(el.dataset.eqcv||el.dataset.inv||el.dataset.eqtagX){save();return;}
  if(el.dataset.wpSel){
    const [id,f]=el.dataset.wpSel.split(':'),w=S.weapons.find(x=>x.id===id);
    if(w){
      if(f==='wAttr'&&isWeaponMassiv(w)&&el.value!=='ST'){
        w.wAttr='ST';
        toast('Tag „Massiv“ aktiv: Attribut bleibt auf ST');
      }else{
        w[f]=el.value;
      }
      if(f==='wType'){
        if(isWeaponMassiv(w)) w.wAttr='ST';
        else if(w.wType==='ranged') w.wAttr='PR';
      }
      invalidateModsCache();
      if(D.weaponId===w.id&&(f==='wAttr'||f==='skillId'||f==='wType'||f==='ammoId')){
        const wm=getWeaponRollMeta(w);
        D.attrKey=wm.attrKey; D.skillId=wm.sk?wm.sk.id:null;
        if(!wm.sk) D.cSkill='0';
        syncDiceFromSheet(); if(D.open) renderDice();
      }
      renderMain();save();
    }
    return;
  }
  if(el.dataset.addEqtag){
    const [kind,id]=el.dataset.addEqtag.split(':');
    addEqTagToItem(kind,id,el.value);
    return;
  }
  if(el.id==='fileAvatar'&&el.files[0]){
    const ctx=UI.imgTargetKind==='formAvatar'?getImgMenuContext('formAvatar',UI.imgTargetId):getImgMenuContext('avatar','');
    if(ctx) compressImg(el.files[0],ctx.maxDim,ctx.quality,url=>applyImgUrlForContext(ctx,url,false));
    el.value='';return;
  }
  if(el.id==='fileBg'&&el.files[0]){const ctx=getImgMenuContext('bg','');compressImg(el.files[0],ctx.maxDim,ctx.quality,url=>applyImgUrlForContext(ctx,url,false));el.value='';return;}
  if(el.id==='fileItemImg'&&el.files[0]){
    const ctx=getImgMenuContext(UI.imgTargetKind,UI.imgTargetId);
    if(ctx) compressImg(el.files[0],ctx.maxDim,ctx.quality,url=>applyImgUrlForContext(ctx,url,false));
    el.value='';return;
  }
  if(el.id==='fileBioImg'&&el.files[0]){
    const ctx=getImgMenuContext('bio',UI.imgTargetKind==='bio'?UI.imgTargetId:'');
    if(ctx) compressImg(el.files[0],ctx.maxDim,ctx.quality,url=>applyImgUrlForContext(ctx,url,false));
    el.value='';return;
  }
  if(el.dataset.pwlibItemSec){
    const key=String(el.dataset.pwlibItemSec||'');
    if(!PWLIB.itemTargetSecs||typeof PWLIB.itemTargetSecs!=='object') PWLIB.itemTargetSecs={};
    if(el.value==='__new__'){
      el.value=String(PWLIB.itemTargetSecs[key]||'');
      PWLIB.newSecOpen=true;
      PWLIB.newSecForKey=key;
      PWLIB.newSecName='';
      PWLIB.newSecParentId='';
      PWLIB.pendingImport=null;
      refreshPwLibFooterDOM();
      setTimeout(()=>$('pwlibNewSecNameInp')?.focus({preventScroll:true}),10);
      return;
    }
    if(!el.value) delete PWLIB.itemTargetSecs[key];
    else PWLIB.itemTargetSecs[key]=el.value;
    if(UI.modal==='powerLibrary'){
      if(PWLIB.tab==='local') renderModal();
      else refreshPwLibListDOM();
    }
    return;
  }
  if(el.dataset.pwlibSel){
    const f=el.dataset.pwlibSel;
    if(f==='newSecParentId'){
      PWLIB.newSecParentId=el.value;
      return;
    }
    if(f==='keepPackSubsections'){
      PWLIB.keepPackSubsections=(el.value==='1');
    }else if(f==='targetSecId'&&el.value==='__new__'){
      el.value=String(PWLIB.targetSecId||'');
      PWLIB.newSecOpen=true;
      PWLIB.newSecForKey='';
      PWLIB.newSecName='';
      PWLIB.newSecParentId='';
      PWLIB.pendingImport=null;
      refreshPwLibFooterDOM();
      setTimeout(()=>$('pwlibNewSecNameInp')?.focus({preventScroll:true}),10);
      return;
    }else{
      PWLIB[f]=el.value;
    }
    if(f==='adminSrc'){
      if(el.value.startsWith('sec:')){
        const sObj=(S.powerSections||[]).find(s=>s.id===el.value.slice(4));
        if(sObj&&!String(PWLIB.adminName||'').trim()) PWLIB.adminName=String(sObj.name||'').trim();
      }
    }
    if(UI.modal==='powerLibrary'){
      if(f==='targetSecId'&&PWLIB.tab!=='local'){
        refreshPwLibListDOM();
      }else{
        renderModal();
      }
    }
    return;
  }
  if(el.dataset.pwlibEd && CLOUD.isAdmin && PWLIB.adminEdit?.draft){
    PWLIB.adminEdit.draft[el.dataset.pwlibEd]=el.value;
    return;
  }
  if(el.dataset.pwlibEdChk && CLOUD.isAdmin && PWLIB.adminEdit?.draft){
    PWLIB.adminEdit.draft[el.dataset.pwlibEdChk]=Boolean(el.checked);
    return;
  }
  if(el.dataset.pwlibChk==='adminIsBasis'){
    PWLIB.adminIsBasis=Boolean(el.checked);
    return;
  }
  if(el.id==='filePwImport'&&el.files[0]){
    const file=el.files[0];
    const r=new FileReader();
    r.onload=ev=>{
      try{
        const parsed=JSON.parse(ev.target.result);
        const valid=parsed&&typeof parsed==='object'&&(
          parsed.schema===POWER_PACK_SCHEMA||
          Array.isArray(parsed.packs)||
          Array.isArray(parsed.sections)||
          Array.isArray(parsed.powerSections)||
          Array.isArray(parsed.powers)||
          Array.isArray(parsed.augments)
        );
        if(!valid){toast('⚠️ Ungültige Datei: Keine Kräfte, Augmente oder Sektionen gefunden.');return;}
        const lbl=String(parsed.name||parsed.profile?.name||file.name.replace(/\.json$/i,'')).trim();
        startPwLibImport({label:lbl,jobs:[{pack:parsed,opts:buildPwLibJobOpts()}],clearSelAfter:true});
      }catch(err){
        toast('⚠️ Ungültige JSON-Datei.');
      }
    };
    r.readAsText(file);
    el.value='';
    return;
  }
  if(el.id==='fileNewCharImport'&&el.files&&el.files.length){
    const append=el.dataset.append==='1';
    el.dataset.append='0';
    loadNewCharImportFiles(Array.from(el.files),{append});
    el.value='';
    return;
  }
  if(el.id==='fileImport'&&el.files[0]){const r=new FileReader();r.onload=ev=>{try{mergeLoaded(JSON.parse(ev.target.result)); CLOUD.viewingRemote=false; CLOUD.remoteCharId=''; resetCloudSyncState({clearMeta:true,status:'saved',lastSyncTs:''}); UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null; syncBodyScrollLock(); exitLobbyNeutralDice(); renderAll(true);toast('Charakterbogen importiert!');}catch(err){toast('Ungültige JSON-Datei.');}};r.readAsText(el.files[0]);el.value='';}
});

function buildPwLibJobOpts(extra={}){
  const targetSectionId=(PWLIB.targetSecId&&Array.isArray(S.powerSections)&&S.powerSections.some(s=>s&&s.id===PWLIB.targetSecId))?String(PWLIB.targetSecId):'';
  return {
    targetSectionId,
    itemSectionMap:{...(PWLIB.itemTargetSecs||{})},
    flattenIntoTargetSection:!PWLIB.keepPackSubsections,
    ...extra
  };
}
function executePwLibImportJobs({label='',jobs=[],mode='renameNew',clearSelAfter=false}={}){
  const totals={addedSec:0,addedPw:0,addedAug:0,addedGenericAug:0,autoLinkedAugs:0,updatedPw:0,renamedOld:0,renamedNew:0,skipped:0,duplicateNames:[],fullSlotNotices:[],targetSectionNames:[]};
  (Array.isArray(jobs)?jobs:[]).forEach(job=>{
    if(!job||!job.pack) return;
    const r=importPowerPackIntoSheet(job.pack,{...(job.opts||{}),dedupeMode:mode,silent:true});
    totals.addedSec+=r.addedSec;
    totals.addedPw+=r.addedPw;
    totals.addedAug+=r.addedAug;
    totals.addedGenericAug+=(r.addedGenericAug||0);
    totals.autoLinkedAugs+=r.autoLinkedAugs;
    totals.updatedPw+=r.updatedPw;
    totals.renamedOld+=(r.renamedOld||0);
    totals.renamedNew+=(r.renamedNew||0);
    totals.skipped+=r.skipped;
    (r.fullSlotNotices||[]).forEach(n=>totals.fullSlotNotices.push(n));
    (r.targetSectionNames||[]).forEach(sn=>{if(sn&&!totals.targetSectionNames.includes(sn))totals.targetSectionNames.push(sn);});
  });
  if(clearSelAfter) clearPwLibSelection();
  PWLIB.pendingImport=null;
  toast(formatPwLibImportToast(totals,label),5000);
  renderAll();
  if(UI.modal==='powerLibrary'){
    if(PWLIB.tab==='local') renderModal();
    else refreshPwLibListDOM();
  }
  return totals;
}
function startPwLibImport({label='',jobs=[],clearSelAfter=false}={}){
  const validJobs=(Array.isArray(jobs)?jobs:[]).filter(j=>j&&j.pack);
  if(!validJobs.length) return;
  const dedupeMode=['ask','replaceInPlace','renameOld','renameNew','skipExisting'].includes(PWLIB.dedupeMode)?PWLIB.dedupeMode:'ask';
  if(dedupeMode==='ask'){
    const duplicates=[];
    let newCount=0;
    validJobs.forEach(job=>{
      const m=collectPowerPackExistingMatches(job.pack,job.opts||{});
      (m.duplicates||[]).forEach(d=>duplicates.push(d));
      newCount+=Number(m.newCount)||0;
    });
    if(duplicates.length>0){
      PWLIB.pendingImport={label,jobs:validJobs,duplicates,newCount,totalCount:duplicates.length+newCount,clearSelAfter:Boolean(clearSelAfter)};
      PWLIB.newSecOpen=false;
      refreshPwLibFooterDOM();
      return;
    }
  }
  executePwLibImportJobs({label,jobs:validJobs,mode:dedupeMode==='ask'?'renameNew':dedupeMode,clearSelAfter:Boolean(clearSelAfter)});
}
function createPwLibTargetSection(){
  const nm=String(PWLIB.newSecName||'').trim();
  if(!nm){
    toast('Bitte einen Namen für die neue Sektion eingeben.');
    $('pwlibNewSecNameInp')?.focus({preventScroll:true});
    return;
  }
  const rawParent=String(PWLIB.newSecParentId||'');
  const parentId=(rawParent&&Array.isArray(S.powerSections)&&S.powerSections.some(s=>s&&s.id===rawParent))?rawParent:'';
  const sec=makeSection(parentId);
  sec.name=nm;
  sec.collapsed=false;
  S.powerSections.push(sec);
  if(parentId){
    const par=S.powerSections.find(s=>s&&s.id===parentId);
    if(par) par.collapsed=false;
  }
  sanitizeSecHierarchy(S.powerSections);
  const forKey=String(PWLIB.newSecForKey||'');
  if(forKey){
    if(!PWLIB.itemTargetSecs||typeof PWLIB.itemTargetSecs!=='object') PWLIB.itemTargetSecs={};
    PWLIB.itemTargetSecs[forKey]=sec.id;
  }else{
    PWLIB.targetSecId=sec.id;
  }
  PWLIB.newSecOpen=false;
  PWLIB.newSecName='';
  PWLIB.newSecParentId='';
  PWLIB.newSecForKey='';
  save();
  renderMain();
  if(UI.modal==='powerLibrary'){
    if(PWLIB.tab==='local') renderModal();
    else refreshPwLibListDOM();
  }
  toast(`Sektion „${nm}“ erstellt und als Ziel gewählt`);
}

function updateNewCharDupHintDOM(){
  const box=$('newCharDupHint'), txt=$('newCharDupHintText');
  if(!box||!txt) return;
  const effName=String(CLOUD.newCharName||CLOUD.newCharImportPreview?.name||'').trim();
  const dup=findDuplicateCharacterName(effName);
  if(dup){
    txt.textContent=`Ein Charakter namens „${dup.name}“ existiert bereits – beim Import wird automatisch eine eigene ID angelegt, sodass keine Konflikte entstehen.`;
    box.classList.remove('hidden');
  }else{
    txt.textContent='';
    box.classList.add('hidden');
  }
}

async function readFileAsText(file){
  if(typeof file?.text==='function') return file.text();
  return new Promise((resolve,reject)=>{
    const r=new FileReader();
    r.onload=ev=>resolve(String(ev.target?.result||''));
    r.onerror=()=>reject(new Error('Datei konnte nicht gelesen werden.'));
    r.readAsText(file);
  });
}

async function loadNewCharImportFiles(fileList,{append=false}={}){
  const files=Array.from(fileList||[]).filter(Boolean);
  if(!files.length) return;
  const existing=append?getNewCharImportItems().map(it=>({...it})):[];
  const added=[];
  const errors=[];
  for(const file of files){
    const fname=String(file.name||'charakter.json');
    if(file.size>15*1024*1024){
      errors.push(`${fname}: Datei zu groß (max. 15 MB).`);
      continue;
    }
    try{
      const txt=await readFileAsText(file);
      const parsed=JSON.parse(txt);
      const check=validateImportedCharacterJson(parsed);
      if(!check.ok){
        errors.push(files.length===1?check.error:`${fname}: ${check.error}`);
        continue;
      }
      const defName=check.preview.name||fname.replace(/\.json$/i,'').trim();
      added.push({
        id:`imp_${uid()}`,
        fileName:fname,
        data:parsed,
        preview:check.preview,
        name:defName
      });
    }catch(err){
      errors.push(files.length===1?'Ungültige JSON-Datei (konnte nicht gelesen werden).':`${fname}: Ungültige JSON-Datei.`);
    }
  }
  CLOUD.newCharMode='import';
  if(added.length){
    CLOUD.newCharImportItems=[...existing,...added];
    syncNewCharImportLegacyFields();
    if(CLOUD.newCharImportItems.length===1){
      CLOUD.newCharName=CLOUD.newCharImportItems[0].name||'';
    }
  }else if(!append){
    CLOUD.newCharImportItems=[];
    syncNewCharImportLegacyFields();
  }
  CLOUD.newCharImportError=errors.length?errors.slice(0,3).join(' · ')+(errors.length>3?` (+${errors.length-3} weitere)`:''):'';
  renderMain();
  if(added.length===1&&!errors.length&&!append){
    toast(`📄 „${added[0].name||added[0].fileName}“ bereit zum Importieren.`);
  }else if(added.length>0&&!errors.length){
    toast(`📄 ${added.length} ${added.length===1?'Charakter-Datei':'Charakter-Dateien'} bereit zum Importieren.`);
  }else if(added.length>0&&errors.length){
    toast(`⚠️ ${added.length} bereit, ${errors.length} ungültig.`);
  }else if(errors.length){
    toast(`⚠️ ${errors[0]}`);
  }
}

document.addEventListener('dragover',e=>{
  const dz=e.target?.closest?.('[data-new-char-dropzone]');
  if(!dz) return;
  e.preventDefault();
  dz.style.borderColor='var(--st-ok)';
});
document.addEventListener('dragleave',e=>{
  const dz=e.target?.closest?.('[data-new-char-dropzone]');
  if(!dz) return;
  if(!dz.contains(e.relatedTarget)) dz.style.borderColor='';
});
document.addEventListener('drop',e=>{
  const dz=e.target?.closest?.('[data-new-char-dropzone]');
  if(!dz) return;
  e.preventDefault();
  dz.style.borderColor='';
  const files=Array.from(e.dataTransfer?.files||[]);
  if(files.length) loadNewCharImportFiles(files,{append:getNewCharImportItems().length>0});
});

function showLobbyAuthError(msg){
  const text=String(msg||'').trim();
  UI.lobbyAuthError=text;
  const box=$('lobbyAuthErr'), txt=$('lobbyAuthErrMsg');
  if(txt) txt.textContent=text;
  if(box){
    box.classList.toggle('hidden',!text);
    if(text){
      box.classList.remove('ring-2','ring-rose-400');
      void box.offsetWidth;
      box.classList.add('ring-2','ring-rose-400');
    }
  }
}
function clearLobbyAuthError(){
  UI.lobbyAuthError='';
  const box=$('lobbyAuthErr'), txt=$('lobbyAuthErrMsg');
  if(txt) txt.textContent='';
  if(box) box.classList.add('hidden');
}
function copyTextValue(value,okMsg='Kopiert!'){
  const txt=String(value||'');
  if(!txt) return;
  if(navigator.clipboard?.writeText){
    navigator.clipboard.writeText(txt).then(()=>toast(okMsg)).catch(()=>toast(txt));
  }else{
    try{
      const ta=document.createElement('textarea');
      ta.value=txt;ta.style.position='fixed';ta.style.opacity='0';
      document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();
      toast(okMsg);
    }catch(e){toast(txt);}
  }
}
function clearClientCloudSession({ clearStorage = true, expired = false } = {}){
  cancelPendingSheetLoad();
  stopLiveDiceChannel();
  stopSheetPresence();
  stopSheetRoom();
  resetRegistrySyncCooldown();
  resetCloudRuntimeState();
  CLOUD.currentUser=''; CLOUD.isAdmin=false; CLOUD.isSuperAdmin=false; CLOUD.has2fa=false; CLOUD.deviceTrusted=false; CLOUD.backupCodesRemaining=0; CLOUD.totpEnabledAtMs=0; CLOUD.usersWith2fa=[]; CLOUD.mustChangePassword=false;
  CLOUD.coAdmins=[]; CLOUD.hasInviteCode=false; CLOUD.inviteCode='';
  CLOUD.userMgmtOpen=false; CLOUD.filterMine=false; CLOUD.newTemplateOpen=false; CLOUD.newTemplateAsEnemyCampId='';
  D.open=false; D.secretMode=false; LD.open=false; INI.open=false; CN.open=false; FBW.open=false; DOCK.open=false;
  UI.inHome=true; UI.inLobby=false; UI.sheetLoaded=false; UI.mapOpen=false; UI.modal=null;
  UI.campDrawerOpen=false; UI.layoutEditMode=false;
  UI.lastSecretRollId=''; UI.adminReturnModal=''; UI.forcePwError=''; UI.adminResetPwResult=null;
  UI.adminBackupInfo=''; UI.adminBackupError='';
  UI.adminRecoveryBusy=false; UI.adminRecoveryScanned=false; UI.adminRecoveryOrphans=[]; UI.adminRecoveryNames={}; UI.adminRecoveryMismatchedChars=0; UI.adminRecoveryMismatchedEnemies=0; UI.adminRecoveryEmptyGm=false; UI.adminRecoveryInfo=''; UI.adminRecoveryError='';
  UI.adminSnapshotsBusy=false; UI.adminSnapshotsLoaded=false; UI.adminSnapshots=[]; UI.adminConfirmRestoreSnapId=''; UI.adminSnapshotsInfo=''; UI.adminSnapshotsError='';
  UI.mfaPendingUser=''; UI.mfaUseBackup=false; UI.confirmReset2faUser='';
  resetTotpUi();
  if(typeof document!=='undefined') document.body.classList.remove('map-mode');
  syncBodyScrollLock();
  if(clearStorage){
    try{
      localStorage.removeItem('scherbensturm_cloud_user');
      localStorage.removeItem('scherbensturm_cloud_admin');
      localStorage.removeItem('scherbensturm_lobby_registry');
      localStorage.removeItem('scherbensturm_live_dice_feed');
      localStorage.removeItem('scherbensturm_admin_secret_rolls');
      localStorage.removeItem(FEEDBACK_CACHE_KEY);
    }catch(e){warnCatch('Logout Speicher',e);}
  }
  try{window.history.replaceState({},'',`${window.location.pathname}?home=1`);}catch(e){}
  applySessionTheme({allowSheetFallback:false});
  applyTheme();
  renderAll(false);
  if(expired) toast('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.');
}
let authActionInFlight=false;
async function performUserRegister(){
  if(authActionInFlight) return;
  const u=($('inpLobbyUser')?.value||'').trim();
  const p=String($('inpLobbyPass')?.value??'');
  const p2=String($('inpLobbyPass2')?.value??'');
  const invite=($('inpLobbyInvite')?.value||'').trim();
  if(!u||!p){
    showLobbyAuthError('Bitte Spielername und Passwort eingeben.');
    toast('Bitte Spielername und Passwort eingeben.');
    if(u&&!p) $('inpLobbyPass')?.focus();
    else if(!u) $('inpLobbyUser')?.focus();
    return;
  }
  if(p.length<8){
    showLobbyAuthError('Das Passwort muss mindestens 8 Zeichen lang sein.');
    toast('Das Passwort muss mindestens 8 Zeichen lang sein.');
    $('inpLobbyPass')?.focus();
    return;
  }
  if(p!==p2){
    showLobbyAuthError('Die beiden Passwörter stimmen nicht überein.');
    toast('Die beiden Passwörter stimmen nicht überein.');
    $('inpLobbyPass2')?.focus();
    return;
  }
  authActionInFlight=true;
  try{
    const res=await authRegister(u,p,invite);
    if(!res.ok){
      const msg=res.data?.error||'Registrierung fehlgeschlagen.';
      showLobbyAuthError(msg);
      toast(msg);
      return;
    }
    clearLobbyAuthError();
    UI.authMode='login';
    cancelThemePrefsSync();
    await startAuthenticatedSession({ usePendingIntent: true });
    toast(`Account „${CLOUD.currentUser||u}“ registriert & angemeldet!`);
  }finally{
    authActionInFlight=false;
  }
}
async function performUserLogin(){
  if(authActionInFlight) return;
  const u=($('inpLobbyUser')?.value||'').trim();
  const p=String($('inpLobbyPass')?.value??'');
  if(!u||!p){
    showLobbyAuthError('Bitte Spielername und Passwort eingeben.');
    toast('Bitte Spielername und Passwort eingeben.');
    if(u&&!p) $('inpLobbyPass')?.focus();
    else if(!u) $('inpLobbyUser')?.focus();
    return;
  }
  authActionInFlight=true;
  try{
    const remEl=$('chkLobbyRemember');
    const rememberMe=remEl?Boolean(remEl.checked):UI.authRememberMe!==false;
    UI.authRememberMe=rememberMe;
    const res=await authLogin(u,p,{rememberMe});
    if(!res.ok){
      const msg=res.data?.error||'Anmeldung fehlgeschlagen: Benutzername oder Passwort ist falsch.';
      showLobbyAuthError(msg);
      toast(msg);
      $('inpLobbyPass')?.focus();
      $('inpLobbyPass')?.select?.();
      return;
    }
    if(res.data?.needs2fa){
      UI.mfaPendingUser=String(res.data.user||u).trim();
      UI.mfaUseBackup=false;
      UI.mfaTrustDevice=true;
      clearLobbyAuthError();
      renderMain();
      setTimeout(()=>$('inpLobbyMfaCode')?.focus(),20);
      return;
    }
    clearLobbyAuthError();
    cancelThemePrefsSync();
    applySessionTheme({allowSheetFallback:false});
    applyTheme();
    if(CLOUD.mustChangePassword){
      UI.forcePwError='';
      UI.modal='forcePasswordChange';
      renderHeader(); renderMain(); renderModal(false,true);
      toast('Bitte lege jetzt ein neues Passwort fest.');
      return;
    }
    await startAuthenticatedSession({ usePendingIntent: true });
    toast(`Willkommen zurück, ${CLOUD.currentUser||u}!`);
  }finally{
    authActionInFlight=false;
  }
}
async function performMfaVerify(){
  if(authActionInFlight) return;
  const code=String($('inpLobbyMfaCode')?.value||'').trim();
  if(!code){
    showLobbyAuthError(UI.mfaUseBackup?'Bitte gib einen Einmal-Backup-Code ein.':'Bitte gib den 6-stelligen Code aus deiner Authenticator-App ein.');
    $('inpLobbyMfaCode')?.focus();
    return;
  }
  authActionInFlight=true;
  try{
    const trustEl=$('chkLobbyTrustDevice');
    const trustDevice=trustEl?Boolean(trustEl.checked):UI.mfaTrustDevice!==false;
    UI.mfaTrustDevice=trustDevice;
    const res=await authVerify2fa(code,{trustDevice});
    if(!res.ok){
      const msg=res.data?.error||'Ungültiger 2FA- oder Backup-Code.';
      if(res.data?.mfaExpired){
        UI.mfaPendingUser='';
        UI.mfaUseBackup=false;
        renderMain();
        showLobbyAuthError(msg);
        setTimeout(()=>$('inpLobbyUser')?.focus(),20);
      }else{
        showLobbyAuthError(msg);
        $('inpLobbyMfaCode')?.focus();
        $('inpLobbyMfaCode')?.select?.();
      }
      toast(msg);
      return;
    }
    const usedBackup=Boolean(res.data?.usedBackupCode);
    const rem=Math.max(0,toInt(CLOUD.backupCodesRemaining,0));
    UI.mfaPendingUser='';
    UI.mfaUseBackup=false;
    clearLobbyAuthError();
    cancelThemePrefsSync();
    applySessionTheme({allowSheetFallback:false});
    applyTheme();
    if(CLOUD.mustChangePassword){
      UI.forcePwError='';
      UI.modal='forcePasswordChange';
      renderHeader(); renderMain(); renderModal(false,true);
      toast('Bitte lege jetzt ein neues Passwort fest.');
      return;
    }
    await startAuthenticatedSession({ usePendingIntent: true });
    toast(usedBackup
      ?`Angemeldet mit Backup-Code (${rem} von 8 übrig).`
      :`Willkommen zurück, ${CLOUD.currentUser}!`);
  }finally{
    authActionInFlight=false;
  }
}

document.addEventListener('submit',async e=>{
  e.preventDefault(); const id=e.target.id;
  if(id==='formLobbyAuth'){
    if(UI.mfaPendingUser) await performMfaVerify();
    else if(UI.authMode==='register') await performUserRegister();
    else await performUserLogin();
    return;
  }
  if(id==='formTotpSetupConfirm'){
    if(!CLOUD.currentUser||UI.totpUi?.busy) return;
    const code=String($('inpTotpConfirmCode')?.value||'').trim();
    if(!code){UI.totpUi={...UI.totpUi,error:'Bitte den 6-stelligen Code aus deiner Authenticator-App eingeben.'};renderModal();return;}
    UI.totpUi={...UI.totpUi,busy:true,error:''};
    renderModal();
    try{
      const res=await authTotpSetupConfirm(code);
      if(!res.ok){
        UI.totpUi={...UI.totpUi,busy:false,error:res.data?.error||'Der Code konnte nicht bestätigt werden.'};
        toast(UI.totpUi.error);
      }else{
        UI.totpUi={
          step:'backupCodes',
          busy:false,
          error:'',
          secret:'',
          otpauthUri:'',
          backupCodes:Array.isArray(res.data?.backupCodes)?res.data.backupCodes:[],
          backupSavedAck:false,
          backupDownloaded:false,
          fromRegen:false
        };
        toast('2FA aktiviert! Bitte sichere jetzt deine 8 Backup-Codes.');
      }
    }finally{
      if(UI.modal==='userProfile') renderModal();
    }
    return;
  }
  if(id==='formTotpRegen'){
    if(!CLOUD.currentUser||!CLOUD.has2fa||UI.totpUi?.busy) return;
    const pw=String($('inpTotpRegenPass')?.value??'');
    const code=String($('inpTotpRegenCode')?.value||'').trim();
    if(!pw||!code){UI.totpUi={...UI.totpUi,error:'Bitte Passwort und den 6-stelligen App-Code eingeben.'};renderModal();return;}
    UI.totpUi={...UI.totpUi,busy:true,error:''};
    renderModal();
    try{
      const res=await authRegenerateBackupCodes(pw,code);
      if(!res.ok){
        UI.totpUi={...UI.totpUi,busy:false,error:res.data?.error||'Neue Backup-Codes konnten nicht erzeugt werden.'};
        toast(UI.totpUi.error);
      }else{
        UI.totpUi={
          step:'backupCodes',
          busy:false,
          error:'',
          secret:'',
          otpauthUri:'',
          backupCodes:Array.isArray(res.data?.backupCodes)?res.data.backupCodes:[],
          backupSavedAck:false,
          backupDownloaded:false,
          fromRegen:true
        };
        toast('8 neue Backup-Codes erzeugt. Die alten Codes sind ungültig.');
      }
    }finally{
      if(UI.modal==='userProfile') renderModal();
    }
    return;
  }
  if(id==='formTotpDisable'){
    if(!CLOUD.currentUser||!CLOUD.has2fa||UI.totpUi?.busy) return;
    const pw=String($('inpTotpDisablePass')?.value??'');
    const code=String($('inpTotpDisableCode')?.value||'').trim();
    if(!pw||!code){UI.totpUi={...UI.totpUi,error:'Bitte Passwort und einen App- oder Backup-Code eingeben.'};renderModal();return;}
    UI.totpUi={...UI.totpUi,busy:true,error:''};
    renderModal();
    try{
      const res=await authTotpDisable(pw,code);
      if(!res.ok){
        UI.totpUi={...UI.totpUi,busy:false,error:res.data?.error||'2FA konnte nicht deaktiviert werden.'};
        toast(UI.totpUi.error);
      }else{
        resetTotpUi();
        toast('Zwei-Faktor-Authentifizierung wurde deaktiviert.');
      }
    }finally{
      if(UI.modal==='userProfile') renderModal();
    }
    return;
  }
  if(id==='formAdminInviteCode'){
    if(!CLOUD.isAdmin) return;
    const code=($('inpAdminInviteCode')?.value||'').trim();
    if(code.length<6){toast('Einladungscode muss mindestens 6 Zeichen lang sein.');$('inpAdminInviteCode')?.focus();return;}
    UI.adminSecurityBusy=true; UI.adminSecurityError=''; renderModal();
    try{
      const res=await authSetInviteCode({inviteCode:code});
      if(!res.ok){
        UI.adminSecurityError=res.data?.error||'Einladungscode konnte nicht gespeichert werden.';
        toast(UI.adminSecurityError);
      }else{
        if($('inpAdminInviteCode')) $('inpAdminInviteCode').value='';
        toast('Gruppen-Einladungscode gespeichert!');
      }
    }finally{
      UI.adminSecurityBusy=false;
      if(UI.modal==='adminPanel') renderModal();
    }
    return;
  }
  if(id==='formForceChangePw'){
    const np1=String($('inpForceNewPass')?.value??'');
    const np2=String($('inpForceNewPass2')?.value??'');
    if(np1.length<8){UI.forcePwError='Das neue Passwort muss mindestens 8 Zeichen lang sein.';renderModal();return;}
    if(np1!==np2){UI.forcePwError='Die beiden Passwörter stimmen nicht überein.';renderModal();return;}
    const res=await authChangePassword('',np1);
    if(!res.ok){
      UI.forcePwError=res.data?.error||'Passwort konnte nicht gespeichert werden.';
      renderModal();
      return;
    }
    CLOUD.mustChangePassword=false;
    UI.forcePwError='';
    UI.modal=null;
    await startAuthenticatedSession({ usePendingIntent: true });
    toast('Neues Passwort gespeichert!');
    return;
  }
  if(id==='formEmergencyRecovery'){
    const code=($('inpRecoveryCode')?.value||'').trim();
    const np1=String($('inpRecoveryNewPass')?.value??'');
    const np2=String($('inpRecoveryNewPass2')?.value??'');
    const reset2fa=Boolean($('chkRecoveryReset2fa')?.checked);
    if(!code){UI.recoveryError='Bitte den Wiederherstellungscode eingeben.';renderModal();return;}
    if(np1.length<8){UI.recoveryError='Das neue Passwort muss mindestens 8 Zeichen lang sein.';renderModal();return;}
    if(np1!==np2){UI.recoveryError='Die beiden Passwörter stimmen nicht überein.';renderModal();return;}
    const res=await authEmergencyRecovery(code,np1,reset2fa);
    if(!res.ok){
      UI.recoveryError=res.data?.error||'Wiederherstellung fehlgeschlagen.';
      UI.recoveryWarning='';
      renderModal();
      return;
    }
    UI.recoveryError='';
    UI.recoveryWarning=res.data?.warning||'WICHTIG: Entferne jetzt sofort ADMIN_RECOVERY_CODE in Netlify und löse ein kurzes Redeploy aus!';
    if($('inpRecoveryCode')) $('inpRecoveryCode').value='';
    if($('inpRecoveryNewPass')) $('inpRecoveryNewPass').value='';
    if($('inpRecoveryNewPass2')) $('inpRecoveryNewPass2').value='';
    resetRegistrySyncCooldown();
    initLiveDiceChannel();
    await syncCloudRegistry(false,{force:true});
    fetchLobbyList(true);
    refreshUserNotificationsBg(false);
    fetchCustomIcons(false);
    fetchTokenMarkers(false);
    renderHeader(); renderMain(); renderModal();
    if(D.open) renderDice();
    updateLobbyLiveDiceDOM();
    toast('Inhaber-Zugang wiederhergestellt! Bitte ADMIN_RECOVERY_CODE entfernen.');
    return;
  }
  if(id==='formEditEnemyCategory'){
    const cid=String(UI.editEnemyCatId||'').trim();
    const val=String($('inpEditEnemyCat')?.value||'').trim();
    if(cid){
      updateEnemyCategory(cid,val).then(ok=>{
        if(ok){
          UI.modal=null; UI.editEnemyCatId='';
          renderModal();
          if(UI.inLobby) renderMain();
          else renderHeader();
        }
      });
    }
    return;
  }
  if(id==='formAddSkill2') upsertSkill($('skName2').value,$('skAttr2').value,$('skCat2').value,$('skRank2').value,'Fertigkeiten',$('skBonOvr2')?$('skBonOvr2').value:'',$('skSec2')?$('skSec2').value:'');
  else if(id==='formAddSkillChron') upsertSkill($('skNameChr').value,$('skAttrChr')?$('skAttrChr').value:'PR',$('skCatChr').value,$('skRankChr').value,'Chronik');
  else if(id==='formAddEp'){const add=toInt($('inpAddEp').value,0);if(add!==0){applyEp(S.progression.ep+add,`${fmtSign(add)} EP`);renderAll();}}
  else if(id==='formLogNote'){const txt=$('inpLogNote').value.trim();if(txt){logChron(`Notiz: ${txt}`);renderMain();renderHeader();save();}}
  else if(id==='formAddAmmoModal'){
    const nm=($('inpAmmoModalName')?.value||'').trim()||`Munition #${S.ammos.length+1}`;
    const qty=Math.max(0,toInt($('inpAmmoModalQty')?.value,20));
    const na=makeAmmo(nm,qty);
    na.dmgCut=($('inpAmmoModalCut')?.value??'0').trim()||'0';
    na.dmgPierce=($('inpAmmoModalPierce')?.value??'0').trim()||'0';
    na.dmgImpact=($('inpAmmoModalImpact')?.value??'0').trim()||'0';
    S.ammos.push(na);
    if(UI.ammoModalWeaponId){
      const w=S.weapons.find(x=>x.id===UI.ammoModalWeaponId);
      if(w) w.ammoId=na.id;
    }
    invalidateModsCache(); syncDiceFromSheet();
    renderMain(); renderModal(); if(D.open) renderDice(); save(); toast(`Munition „${nm}“ (${qty} Stk.) hinzugefügt`);
    setTimeout(()=>$('inpAmmoModalName')?.focus(),0);
  }
  else if(id==='formAddListItem'){
    const val=$('inpListItem').value.trim(); if(!val) return;
    const desc=$('inpListDesc')?$('inpListDesc').value.trim():'';
    if(UI.listType==='weaponTags'||UI.listType==='armorTags'||UI.listType==='ammoTags'){
      const k={weaponTags:'weaponTagList',armorTags:'armorTagList',ammoTags:'ammoTagList'}[UI.listType];
      const ex=S[k].find(t=>t.name.toLowerCase()===val.toLowerCase());
      if(ex){ex.name=val;if(desc)ex.desc=desc;}else S[k].push({name:val,desc});
      S[k]=sortTagDefs(S[k]);
      if(D.open) renderDice();
    }else if(UI.listType==='pwTag'||UI.listType==='subcat'){
      if(isReservedPwTerm(val)){
        toast(`„${val}“ gehört zu Hauptaktionsart / Aktionsunterarten und kann nicht als Tag angelegt werden.`);
        return;
      }
      const canon=DEF_PW_TAGS.find(t=>t.toLowerCase()===val.toLowerCase())||val;
      S.pwTagList=sortAlpha([...(S.pwTagList||DEF_PW_TAGS),canon].filter(t=>!isReservedPwTerm(t)));
      
    }else if(UI.listType==='dmgTypes'){
      const list=getSheetDmgTypeList(S);
      if(!list.some(t=>t.toLowerCase()===val.toLowerCase())){
        list.push(val);
        S.dmgTypeList=list;
      }
      if(D.open) renderDice();
    }else if(UI.listType==='mlpDmgTypes'){
      const list=getSheetMlpDmgTypeList(S);
      if(!list.some(t=>t.toLowerCase()===val.toLowerCase())){
        list.push(val);
        S.mlpDmgTypeList=list;
      }
      if(D.open) renderDice();
    }else if(UI.listType==='useRes'&&!S.useResList.includes(val)) S.useResList.push(val);
    else if(UI.listType==='customStats') S.customStats=sortAlpha([...S.customStats,val]);
    renderMain(); renderModal(); save();
  }
});

const isAnyDragging=()=>Boolean(isWgDragging()||dragPwId||dragAugId||dragSecId||dragSkSecId||dragSkId||dragChrPw||dragChrSec||dragEqSec||dragEqItem||dragInvSecId||dragInvItemId||dragCampId||dragCnPageId||dragCnFolderId||dragEnemyId||dragStatusKey||dragToken);
function stopDragAutoScroll(){
  dragMouseY=null;
  if(dragScrollRaf){cancelAnimationFrame(dragScrollRaf);dragScrollRaf=null;}
}
function startDragAutoScroll(){
  if(dragScrollRaf) return;
  const step=()=>{
    if(!isAnyDragging()){stopDragAutoScroll();return;}
    if(dragMouseY!==null){
      const vh=window.innerHeight, hdrH=$('hdrMount')?.offsetHeight||80;
      const topZone=Math.min(vh*0.35,hdrH+75), botZone=vh-95;
      let dy=0;
      if(dragMouseY<topZone){
        const ratio=Math.max(0.15,Math.min(1,(topZone-dragMouseY)/Math.max(40,topZone)));
        dy=-Math.round(5+ratio*20);
      }else if(dragMouseY>botZone){
        const ratio=Math.max(0.15,Math.min(1,(dragMouseY-botZone)/95));
        dy=Math.round(5+ratio*20);
      }
      if(dy!==0) window.scrollBy(0,dy);
    }
    dragScrollRaf=requestAnimationFrame(step);
  };
  dragScrollRaf=requestAnimationFrame(step);
}

document.addEventListener('selectionchange',saveEffRangeIfActive);
document.addEventListener('mousedown',e=>{
  if(e.target.closest?.('[data-action="ins-token"]')){
    saveEffRangeIfActive();
    e.preventDefault();
  }else if(e.target.closest?.('[data-action="rtf-cmd"]')){
    e.preventDefault();
  }
});
window.addEventListener('wheel',e=>{
  if(isAnyDragging()) window.scrollBy(0,e.deltaY);
},{passive:true});
document.addEventListener('wheel',ev=>{
  if(!D.open) return;
  const diceMount=$('diceMount');
  if(!diceMount||!diceMount.contains(ev.target)) return;
  const multiManInp=ev.target.closest?.('input[data-dice-multi-manual]');
  if(multiManInp&&document.activeElement===multiManInp&&ev.deltaY){
    const cid=String(multiManInp.dataset.diceMultiManual||'').trim();
    if(cid){
      ev.preventDefault();
      const step=ev.deltaY<0?1:-1;
      const cur=getMultiOppConfig(cid);
      const nextVal=toInt(cur.oppManualDiff,40)+step;
      updateMultiOppConfig(cid,{oppKind:'manual',oppManualDiff:nextVal});
      multiManInp.value=nextVal;
      diceMount.querySelectorAll(`[data-action="dice-multi-manual-diff"][data-cid="${CSS.escape(cid)}"]`).forEach(b=>{
        const act=nextVal===toInt(b.dataset.val,0);
        b.classList.toggle('btn-pri',act);
        b.classList.toggle('font-black',act);
        b.classList.toggle('opacity-80',!act);
      });
      const dT=calcThreshold();
      if($('diceThBox')) $('diceThBox').innerHTML=buildThresholdInnerHtml(dT);
      refreshMultiOppThresholdBadges();
    }
    return;
  }
  const dualManInp=ev.target.closest?.('input[data-dice-dual-manual]');
  if(dualManInp&&document.activeElement===dualManInp&&ev.deltaY){
    const role=dualManInp.dataset.diceDualManual==='off'?'off':'main';
    ev.preventDefault();
    const step=ev.deltaY<0?1:-1;
    const cur=getDualHandOppConfig(role)||{oppManualDiff:40};
    const nextVal=toInt(cur.oppManualDiff,40)+step;
    setDualHandOppField(role,{oppKind:'manual',oppManualDiff:nextVal},true);
    dualManInp.value=nextVal;
    diceMount.querySelectorAll(`[data-action="dice-dual-opp-manual-diff"][data-role="${role}"]`).forEach(b=>{
      const act=nextVal===toInt(b.dataset.val,0);
      b.classList.toggle('btn-pri',act);
      b.classList.toggle('font-bold',act);
    });
    const dT=calcThreshold();
    if($('diceAdvDisBox')) $('diceAdvDisBox').innerHTML=buildAdvDisInnerHtml(dT);
    if($('diceThBox')) $('diceThBox').innerHTML=buildThresholdInnerHtml(dT);
    return;
  }
  const inp=ev.target.closest?.('input[data-dice]');
  if(!inp) return;
  if(document.activeElement!==inp) return;
  if(!ev.deltaY) return;
  const step=ev.deltaY<0?1:-1;
  const df=inp.dataset.dice;
  let targetField='';
  if(df==='cAttr'||df==='dAttr'||df==='cCustom'||df==='dCustom'||df==='blockFollowAtk'||df==='oppManualDiff'){
    targetField=df;
  }else if(df==='cDirect'){
    targetField=D.cMode==='direct'?'cDirect':'cAttr';
  }else if(df==='dDirect'){
    targetField=D.dMode==='direct'?'dDirect':(D.dMode==='breakdown'?'dAttr':'');
  }
  if(!targetField) return;
  ev.preventDefault();
  D[targetField]=toInt(D[targetField],0)+step;
  if(targetField==='blockFollowAtk'){
    inp.value=D.blockFollowAtk;
    const th2=D.blockFollowAtk+30, ch2=Math.max(1,Math.min(99,th2)), m2=calcEgMultiplier(th2), info=$('blockFollowThInfo');
    if(info) info.textContent=`Schw. 20 • Schwelle ≤ ${th2} (${ch2}%)${m2>1?` • EG ×${m2}`:''}`;
    return;
  }
  if(targetField==='cDirect'||targetField==='cAttr'||targetField==='cCustom'){
    if(targetField==='cDirect') D.cAttr=D.cDirect;
    else D.cDirect=toInt(D.cAttr,0)+getCSkVal();
  }
  inp.value=D[targetField];
  if($('diceCMath')) $('diceCMath').textContent=`${D.cAttr} + ${getCSkVal()} = ${toInt(D.cAttr)+getCSkVal()}`;
  if($('diceDMath')) $('diceDMath').textContent=`${D.dAttr} + ${getDSkVal()} = ${toInt(D.dAttr)+getDSkVal()}`;
  const dRstBtn=$('btnResetDiceDiff');
  if(dRstBtn){
    const isDiffChg=(getEffD()!==40||D.dMode!=='direct');
    dRstBtn.classList.toggle('!border-amber-400',isDiffChg);
    dRstBtn.classList.toggle('!bg-amber-500/25',isDiffChg);
    dRstBtn.classList.toggle('text-amber-300',isDiffChg);
    dRstBtn.classList.toggle('shadow-sm',isDiffChg);
    dRstBtn.classList.toggle('opacity-70',!isDiffChg);
  }
  diceMount.querySelectorAll('[data-action="dice-set-diff"]').forEach(b=>{
    const act=D.dMode==='direct'&&toInt(D.dDirect)===toInt(b.dataset.val,0);
    b.classList.toggle('btn-pri',act);
    b.classList.toggle('font-black',act);
    b.classList.toggle('opacity-85',!act);
  });
  if(targetField==='oppManualDiff'){
    diceMount.querySelectorAll('[data-action="dice-set-opp-manual-diff"]').forEach(b=>{
      const act=D.oppKind==='manual'&&toInt(D.oppManualDiff,40)===toInt(b.dataset.val,0);
      b.classList.toggle('btn-pri',act);
      b.classList.toggle('font-black',act);
      b.classList.toggle('opacity-80',!act);
    });
  }
  const dT=calcThreshold();
  if($('diceAdvDisBox')) $('diceAdvDisBox').innerHTML=buildAdvDisInnerHtml(dT);
  if($('diceThBox')) $('diceThBox').innerHTML=buildThresholdInnerHtml(dT);
  refreshMultiOppThresholdBadges();
},{passive:false});

document.addEventListener('dragstart',e=>{
  if(isSheetReadOnlyNow()&&isInsideSheetSurface(e.target)){
    e.preventDefault();
    return;
  }
  dragPwId=null; dragAugId=null; dragSecId=null; dragSkSecId=null; dragSkId=null; dragChrPw=null; dragChrSec=null; dragEqSec=null; dragEqItem=null; dragInvSecId=null; dragInvItemId=null; dragCampId=null; dragCnPageId=null; dragCnFolderId=null; dragTokenMarkerId=null; dragEnemyId=null; dragEnemyScope=''; dragStatusKey=null; dragToken='';
  const stTile=e.target.closest?.('[data-drag-status]');
  if(stTile&&!CLOUD.viewingRemote){
    dragStatusKey=String(stTile.dataset.dragStatus||'').trim();
    if(dragStatusKey){
      e.stopPropagation();
      e.dataTransfer.effectAllowed='move';
      e.dataTransfer.setData('text/plain',dragStatusKey);
      stTile.classList.add('st-tile-dragging');
      dragMouseY=e.clientY; startDragAutoScroll();
      return;
    }
  }
  if(handleWgDragStart(e)){dragMouseY=e.clientY;startDragAutoScroll();return;}
  const tmEl=e.target.closest?.('[data-drag-tmarker]');
  if(tmEl&&UI.modal==='tokenMarkers'&&canManageIconsOrMarkers()){
    if(e.target.closest('input,button')){e.preventDefault();return;}
    dragTokenMarkerId=tmEl.dataset.dragTmarker;
    e.dataTransfer.effectAllowed='move';
    e.dataTransfer.setData('text/plain',dragTokenMarkerId);
    return;
  }
  const enemyEl=e.target.closest?.('[data-drag-enemy]');
  if(enemyEl){
    if(e.target.closest('input,select,textarea,button,a')){return;}
    dragEnemyId=enemyEl.dataset.dragEnemy||'';
    dragEnemyScope=enemyEl.dataset.dragEnemyScope||'__templates__';
    e.dataTransfer.effectAllowed='move';
    e.dataTransfer.setData('text/plain',dragEnemyId);
    enemyEl.classList.add('opacity-60');
    dragMouseY=e.clientY; startDragAutoScroll();
    return;
  }
  const cnPgEl=e.target.closest('[data-drag-cnpage]');
  if(cnPgEl){dragCnPageId=cnPgEl.dataset.dragCnpage;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',dragCnPageId);return;}
  const cnFldEl=e.target.closest('[data-drag-cnfolder]');
  if(cnFldEl){dragCnFolderId=cnFldEl.dataset.dragCnfolder;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',dragCnFolderId);return;}
  const pw=e.target.closest('[data-drag-pw]'), ag=e.target.closest('[data-drag-aug]'), sec=e.target.closest('[data-drag-sec]'), sksec=e.target.closest('[data-drag-sksec]'), sk=e.target.closest('[data-drag-sk]'), cpw=e.target.closest('[data-drag-chr-pw]'), chs=e.target.closest('[data-drag-chrsec]'), invs=e.target.closest('[data-drag-invsec]'), invi=e.target.closest('[data-drag-invitem]'), eqs=e.target.closest('[data-drag-eqsec]'), eqi=e.target.closest('[data-drag-eqitem]'), cmp=CLOUD.currentUser?e.target.closest('[data-drag-camp]'):null, tk=e.target.closest('[data-drag-tok]');
  if(pw){dragPwId=pw.dataset.dragPw;e.dataTransfer.setData('text/plain',dragPwId);}
  else if(ag){dragAugId=ag.dataset.dragAug;e.dataTransfer.setData('text/plain',dragAugId);}
  else if(sec){dragSecId=sec.dataset.dragSec;e.dataTransfer.setData('text/plain',dragSecId);}
  else if(sksec){dragSkSecId=sksec.dataset.dragSksec;e.dataTransfer.setData('text/plain',dragSkSecId);}
  else if(sk){dragSkId=sk.dataset.dragSk;e.dataTransfer.setData('text/plain',dragSkId);}
  else if(cpw){dragChrPw=cpw.dataset.dragChrPw;e.dataTransfer.setData('text/plain',dragChrPw);}
  else if(chs){dragChrSec=chs.dataset.dragChrsec;e.dataTransfer.setData('text/plain',dragChrSec);}
  else if(invi){dragInvItemId=invi.dataset.dragInvitem;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',dragInvItemId);e.stopPropagation();}
  else if(invs){dragInvSecId=invs.dataset.dragInvsec;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',dragInvSecId);e.stopPropagation();}
  else if(eqs){dragEqSec=eqs.dataset.dragEqsec;e.dataTransfer.setData('text/plain',dragEqSec);}
  else if(eqi){dragEqItem=eqi.dataset.dragEqitem;e.dataTransfer.setData('text/plain',dragEqItem);}
  else if(cmp&&CLOUD.currentUser){dragCampId=cmp.dataset.dragCamp;e.dataTransfer.setData('text/plain',dragCampId);}
  else if(tk){const it=(tk.dataset.pwKind&&tk.dataset.pwId)?findPwItem(tk.dataset.pwKind,tk.dataset.pwId):null;const tok=it?getPwBuilderToken(it):(tk.dataset.dragTok||'');if(!tok){e.preventDefault();return;}dragToken=tok;tk.dataset.dragTok=tok;e.dataTransfer.setData('text/plain',dragToken);}
  if(isAnyDragging()){dragMouseY=e.clientY;startDragAutoScroll();}
});
function clearPwSecDropIndicators(){
  document.querySelectorAll('.pw-sec-slot.active').forEach(x=>x.classList.remove('active'));
  document.querySelectorAll('.pw-drop-before,.pw-drop-after,.pw-drop-over').forEach(x=>x.classList.remove('pw-drop-before','pw-drop-after','pw-drop-over'));
}
function placePowerSection(secId,newParentId,beforeSecId,afterSecId){
  if(!secId||secId===beforeSecId||secId===afterSecId) return false;
  const targetParent=String(newParentId||'');
  if(!canSetSecParent(S.powerSections,secId,targetParent)) return false;
  const oldIdx=S.powerSections.findIndex(s=>s.id===secId);
  if(oldIdx<0) return false;
  const [moved]=S.powerSections.splice(oldIdx,1);
  moved.parentSectionId=targetParent;
  let insertIdx=-1;
  if(beforeSecId){
    insertIdx=S.powerSections.findIndex(s=>s.id===beforeSecId);
  }else if(afterSecId){
    const ai=S.powerSections.findIndex(s=>s.id===afterSecId);
    if(ai>-1) insertIdx=ai+1;
  }else{
    let lastSibIdx=-1;
    for(let i=0;i<S.powerSections.length;i++){
      if(String(S.powerSections[i].parentSectionId||'')===targetParent) lastSibIdx=i;
    }
    insertIdx=lastSibIdx>-1?lastSibIdx+1:S.powerSections.length;
  }
  if(insertIdx<0||insertIdx>S.powerSections.length) insertIdx=S.powerSections.length;
  S.powerSections.splice(insertIdx,0,moved);
  sanitizeSecHierarchy(S.powerSections);
  syncSectionOrderToLayout('powers');
  save();
  renderMain();
  return true;
}
function placeSkillSection(secId,newParentId,beforeSecId,afterSecId){
  if(!secId||secId===beforeSecId||secId===afterSecId) return false;
  const targetParent=String(newParentId||'');
  if(!canSetSecParent(S.skillSections,secId,targetParent)) return false;
  const oldIdx=S.skillSections.findIndex(s=>s.id===secId);
  if(oldIdx<0) return false;
  const [moved]=S.skillSections.splice(oldIdx,1);
  moved.parentSectionId=targetParent;
  let insertIdx=-1;
  if(beforeSecId){
    insertIdx=S.skillSections.findIndex(s=>s.id===beforeSecId);
  }else if(afterSecId){
    const ai=S.skillSections.findIndex(s=>s.id===afterSecId);
    if(ai>-1) insertIdx=ai+1;
  }else{
    let lastSibIdx=-1;
    for(let i=0;i<S.skillSections.length;i++){
      if(String(S.skillSections[i].parentSectionId||'')===targetParent) lastSibIdx=i;
    }
    insertIdx=lastSibIdx>-1?lastSibIdx+1:S.skillSections.length;
  }
  if(insertIdx<0||insertIdx>S.skillSections.length) insertIdx=S.skillSections.length;
  S.skillSections.splice(insertIdx,0,moved);
  sanitizeSecHierarchy(S.skillSections);
  syncSectionOrderToLayout('skills');
  save();
  renderMain();
  return true;
}
function placeInvSection(secId,newParentId,beforeSecId,afterSecId){
  if(!Array.isArray(S.invSections)) S.invSections=[];
  if(!secId||secId===beforeSecId||secId===afterSecId) return false;
  const targetParent=String(newParentId||'');
  if(!canSetSecParent(S.invSections,secId,targetParent)) return false;
  const oldIdx=S.invSections.findIndex(s=>s.id===secId);
  if(oldIdx<0) return false;
  const [moved]=S.invSections.splice(oldIdx,1);
  moved.parentSectionId=targetParent;
  let insertIdx=-1;
  if(beforeSecId){
    insertIdx=S.invSections.findIndex(s=>s.id===beforeSecId);
  }else if(afterSecId){
    const ai=S.invSections.findIndex(s=>s.id===afterSecId);
    if(ai>-1) insertIdx=ai+1;
  }else{
    let lastSibIdx=-1;
    for(let i=0;i<S.invSections.length;i++){
      if(String(S.invSections[i].parentSectionId||'')===targetParent) lastSibIdx=i;
    }
    insertIdx=lastSibIdx>-1?lastSibIdx+1:S.invSections.length;
  }
  if(insertIdx<0||insertIdx>S.invSections.length) insertIdx=S.invSections.length;
  S.invSections.splice(insertIdx,0,moved);
  sanitizeSecHierarchy(S.invSections);
  save();
  renderMain();
  return true;
}
document.addEventListener('dragend',()=>{
  handleWgDragEnd();
  stopDragAutoScroll();
  clearPwSecDropIndicators();
  document.querySelectorAll('.sk-drop-over').forEach(x=>x.classList.remove('sk-drop-over'));
  document.querySelectorAll('[data-drop-tmarker].ring-2,#tokenMarkerDropZone.ring-2').forEach(el=>el.classList.remove('ring-2','ring-sky-400'));
  document.querySelectorAll('[data-admin-icon-drop].ring-2').forEach(el=>el.classList.remove('ring-2','ring-amber-400'));
  document.querySelectorAll('[data-enemy-folder-drop].ring-2').forEach(el=>el.classList.remove('ring-2','ring-amber-400','bg-amber-500/25'));
  document.querySelectorAll('[data-drag-enemy].opacity-60').forEach(el=>el.classList.remove('opacity-60'));
  document.querySelectorAll('.st-tile-dragging,.st-tile-drop-over').forEach(el=>el.classList.remove('st-tile-dragging','st-tile-drop-over'));
  dragCnPageId=null; dragCnFolderId=null; dragTokenMarkerId=null; dragEnemyId=null; dragEnemyScope=''; dragStatusKey=null;
  dragPwId=null; dragAugId=null; dragSecId=null; dragSkSecId=null; dragSkId=null; dragChrPw=null; dragChrSec=null; dragEqSec=null; dragEqItem=null; dragInvSecId=null; dragInvItemId=null; dragCampId=null; dragToken='';
});
document.addEventListener('dragover',e=>{
  if(dragStatusKey){
    const tgt=e.target?.closest?.('[data-status-tile]');
    if(tgt){
      e.preventDefault();
      if(e.dataTransfer) e.dataTransfer.dropEffect='move';
      document.querySelectorAll('.st-tile-drop-over').forEach(el=>{if(el!==tgt) el.classList.remove('st-tile-drop-over');});
      if(tgt.dataset.statusTile!==dragStatusKey) tgt.classList.add('st-tile-drop-over');
      dragMouseY=e.clientY; startDragAutoScroll();
      return;
    }
  }
  if(handleWgDragOver(e)){dragMouseY=e.clientY;startDragAutoScroll();return;}
  if(dragEnemyId){
    const dropFld=e.target?.closest?.('[data-enemy-folder-drop]');
    if(dropFld && (dropFld.dataset.dropScope||'__templates__')===dragEnemyScope){
      e.preventDefault();
      if(e.dataTransfer) e.dataTransfer.dropEffect='move';
      document.querySelectorAll('[data-enemy-folder-drop].ring-2').forEach(el=>{if(el!==dropFld) el.classList.remove('ring-2','ring-amber-400','bg-amber-500/25');});
      dropFld.classList.add('ring-2','ring-amber-400','bg-amber-500/25');
      dragMouseY=e.clientY; startDragAutoScroll();
      return;
    }
  }
  const adminIconDrop=e.target?.closest?.('[data-admin-icon-drop]');
  if(adminIconDrop && UI.modal==='adminIcons' && canManageIconsOrMarkers()){
    e.preventDefault();
    if(e.dataTransfer) e.dataTransfer.dropEffect='copy';
    document.querySelectorAll('[data-admin-icon-drop].ring-2').forEach(el=>{if(el!==adminIconDrop) el.classList.remove('ring-2','ring-amber-400');});
    adminIconDrop.classList.add('ring-2','ring-amber-400');
    return;
  }
  if(UI.modal==='tokenMarkers' && canManageIconsOrMarkers()){
    const tmTile=e.target?.closest?.('[data-drop-tmarker]');
    if(dragTokenMarkerId && tmTile && tmTile.dataset.dropTmarker!==dragTokenMarkerId){
      e.preventDefault();
      if(e.dataTransfer) e.dataTransfer.dropEffect='move';
      document.querySelectorAll('[data-drop-tmarker].ring-2').forEach(el=>{if(el!==tmTile) el.classList.remove('ring-2','ring-sky-400');});
      tmTile.classList.add('ring-2','ring-sky-400');
      return;
    }
    const tmZone=e.target?.closest?.('#tokenMarkerDropZone');
    if(!dragTokenMarkerId && tmZone && e.dataTransfer?.types?.includes('Files')){
      e.preventDefault();
      if(e.dataTransfer) e.dataTransfer.dropEffect='copy';
      tmZone.classList.add('ring-2','ring-sky-400');
      return;
    }
  }
  if(dragCnPageId&&(e.target.closest('[data-drop-cnpage]')||e.target.closest('[data-drop-cnfolder]'))){e.preventDefault();return;}
  if(dragCnFolderId&&e.target.closest('[data-drop-cnfolder]')){e.preventDefault();return;}
  if(isAnyDragging()){
    e.preventDefault();
    dragMouseY=e.clientY;
    startDragAutoScroll();
  }
  if(dragSecId){
    clearPwSecDropIndicators();
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const slot=tgt?.closest?.('[data-pw-sec-slot]');
    if(slot){
      const slotParentId=slot.dataset.pwSecSlot||'';
      const slotBeforeSecId=slot.dataset.beforeSec||'';
      if(slotBeforeSecId!==dragSecId&&canSetSecParent(S.powerSections,dragSecId,slotParentId)){
        slot.classList.add('active');
      }
      return;
    }
    const secBox=tgt?.closest?.('[data-pw-sec]');
    if(secBox){
      const targetId=secBox.dataset.pwSec||'';
      if(!targetId){
        const dragged=S.powerSections.find(s=>s.id===dragSecId);
        if(dragged&&dragged.parentSectionId) secBox.classList.add('pw-drop-over');
        return;
      }
      if(targetId!==dragSecId){
        const targetSec=S.powerSections.find(s=>s.id===targetId);
        if(targetSec){
          const rect=secBox.getBoundingClientRect();
          const relY=rect.height>0?(e.clientY-rect.top)/rect.height:0.5;
          const sibParentId=String(targetSec.parentSectionId||'');
          if(relY<0.22){
            if(canSetSecParent(S.powerSections,dragSecId,sibParentId)) secBox.classList.add('pw-drop-before');
          }else if(relY>0.78){
            if(canSetSecParent(S.powerSections,dragSecId,sibParentId)) secBox.classList.add('pw-drop-after');
          }else{
            if(canSetSecParent(S.powerSections,dragSecId,targetSec.id)) secBox.classList.add('pw-drop-over');
          }
        }
      }
    }
    return;
  }
  if(dragSkSecId){
    clearPwSecDropIndicators();
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const secBox=tgt?.closest?.('[data-sk-sec]');
    if(secBox){
      const targetId=secBox.dataset.skSec||'';
      if(!targetId){
        const dragged=S.skillSections.find(s=>s.id===dragSkSecId);
        if(dragged&&dragged.parentSectionId) secBox.classList.add('pw-drop-over');
        return;
      }
      if(targetId!==dragSkSecId){
        const targetSec=S.skillSections.find(s=>s.id===targetId);
        if(targetSec){
          const rect=secBox.getBoundingClientRect();
          const relY=rect.height>0?(e.clientY-rect.top)/rect.height:0.5;
          const sibParentId=String(targetSec.parentSectionId||'');
          if(relY<0.25){
            if(canSetSecParent(S.skillSections,dragSkSecId,sibParentId)) secBox.classList.add('pw-drop-before');
          }else if(relY>0.75){
            if(canSetSecParent(S.skillSections,dragSkSecId,sibParentId)) secBox.classList.add('pw-drop-after');
          }else{
            if(canSetSecParent(S.skillSections,dragSkSecId,targetSec.id)) secBox.classList.add('pw-drop-over');
          }
        }
      }
    }
    return;
  }
  if(dragInvSecId){
    clearPwSecDropIndicators();
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const slot=tgt?.closest?.('[data-inv-sec-slot]');
    if(slot){
      e.stopPropagation();
      const slotParentId=slot.dataset.invSecSlot||'';
      const slotBeforeSecId=slot.dataset.beforeSec||'';
      if(slotBeforeSecId!==dragInvSecId&&canSetSecParent(S.invSections,dragInvSecId,slotParentId)){
        slot.classList.add('active');
      }
      return;
    }
    const secBox=tgt?.closest?.('[data-inv-sec]');
    if(secBox){
      e.stopPropagation();
      const targetId=secBox.dataset.invSec||'';
      if(!targetId){
        const dragged=(S.invSections||[]).find(s=>s.id===dragInvSecId);
        if(dragged&&dragged.parentSectionId) secBox.classList.add('pw-drop-over');
        return;
      }
      if(targetId!==dragInvSecId){
        const targetSec=(S.invSections||[]).find(s=>s.id===targetId);
        if(targetSec){
          const rect=secBox.getBoundingClientRect();
          const relY=rect.height>0?(e.clientY-rect.top)/rect.height:0.5;
          const sibParentId=String(targetSec.parentSectionId||'');
          if(relY<0.22){
            if(canSetSecParent(S.invSections,dragInvSecId,sibParentId)) secBox.classList.add('pw-drop-before');
          }else if(relY>0.78){
            if(canSetSecParent(S.invSections,dragInvSecId,sibParentId)) secBox.classList.add('pw-drop-after');
          }else{
            if(canSetSecParent(S.invSections,dragInvSecId,targetSec.id)) secBox.classList.add('pw-drop-over');
          }
        }
      }
    }
    return;
  }
  if(dragInvItemId){
    clearPwSecDropIndicators();
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const itemRow=tgt?.closest?.('[data-inv-item]');
    if(itemRow&&itemRow.dataset.invItem!==dragInvItemId){
      e.stopPropagation();
      const rect=itemRow.getBoundingClientRect();
      const relY=rect.height>0?(e.clientY-rect.top)/rect.height:0.5;
      itemRow.classList.add(relY<0.5?'pw-drop-before':'pw-drop-after');
      return;
    }
    const invSecBox=tgt?.closest?.('[data-inv-sec]');
    if(invSecBox){
      e.stopPropagation();
      invSecBox.classList.add('pw-drop-over');
    }
    return;
  }
  if(dragAugId){
    clearPwSecDropIndicators();
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const srcAug=S.augments.find(a=>a.id===dragAugId);
    const agCard=tgt?.closest?.('[data-aug-card]');
    if(agCard&&srcAug){
      const targetAugId=agCard.dataset.augCard||'';
      if(targetAugId===dragAugId){e.stopPropagation();return;}
      const targetAug=S.augments.find(a=>a.id===targetAugId);
      if(targetAug){
        const targetIsFree=!targetAug.parentPowerId;
        const sameParent=Boolean(srcAug.parentPowerId&&targetAug.parentPowerId&&srcAug.parentPowerId===targetAug.parentPowerId);
        if(targetIsFree||sameParent){
          e.stopPropagation();
          const rect=agCard.getBoundingClientRect();
          const relY=rect.height>0?(e.clientY-rect.top)/rect.height:0.5;
          agCard.classList.add(relY<0.5?'pw-drop-before':'pw-drop-after');
          return;
        }
      }
    }
    const pwGrp=tgt?.closest?.('[data-pw-group]');
    if(pwGrp&&srcAug){
      e.stopPropagation();
      if(srcAug.parentPowerId!==(pwGrp.dataset.pwGroup||'')){
        pwGrp.classList.add('pw-drop-over');
      }
      return;
    }
    const pwSec=tgt?.closest?.('[data-pw-sec]');
    if(pwSec&&srcAug){
      e.stopPropagation();
      const targetSecId=getValidPwSecId(pwSec.dataset.pwSec||'');
      if(Boolean(srcAug.parentPowerId)||getValidPwSecId(srcAug.sectionId)!==targetSecId){
        pwSec.classList.add('pw-drop-over');
      }
    }
    return;
  }
  const grp=dragPwId?e.target.closest('[data-pw-group]'):null;
  const secBox=dragPwId?e.target.closest('[data-pw-sec]'):null;
  const skSecBox=(dragSkId||dragSkSecId)?e.target.closest('[data-sk-sec]'):null;
  const agCard=null;
  const skRow=dragSkId?e.target.closest('[data-sk-row]'):null;
  const cpwRow=dragChrPw?e.target.closest('[data-chr-pw]'):null;
  const chrSecBox=dragChrSec?e.target.closest('[data-chrsec]'):null;
  const eqSecBox=dragEqSec?e.target.closest('[data-eqsec]'):null;
  const eqItemBox=dragEqItem?e.target.closest('[data-eqitem]'):null;
  const campTabBox=(dragCampId&&CLOUD.currentUser)?e.target.closest('[data-camp-tab]'):null;
  const ta=dragToken?(/^\{\{[\s\S]*\}\}$/.test(dragToken)?e.target.closest('[data-pwf$=":desc"],[data-pwf$=":effects"],[data-pwf$=":rules"]'):e.target.closest('[id^="eff_"]')):null;
  if(grp||secBox||skSecBox||agCard||skRow||cpwRow||chrSecBox||eqSecBox||eqItemBox||campTabBox||ta){
    e.preventDefault();
    document.querySelectorAll('[data-pw-sec].pw-drop-over,[data-sk-sec].pw-drop-over,[data-camp-tab].pw-drop-over').forEach(x=>x.classList.remove('pw-drop-over','sk-drop-over'));
    if(grp) grp.classList.add('pw-drop-over');
    else if(secBox) secBox.classList.add('pw-drop-over');
    if(skRow) skRow.classList.add('sk-drop-over');
    else if(skSecBox) skSecBox.classList.add('pw-drop-over');
    if(agCard) agCard.classList.add('pw-drop-over');
    if(cpwRow) cpwRow.classList.add('sk-drop-over');
    if(chrSecBox) chrSecBox.classList.add('pw-drop-over');
    if(eqSecBox) eqSecBox.classList.add('pw-drop-over');
    if(eqItemBox) eqItemBox.classList.add('pw-drop-over');
    if(campTabBox) campTabBox.classList.add('pw-drop-over');
    if(ta){
      ta.classList.add('pw-drop-over');
      const r=getCaretRangeAtPoint(e.clientX,e.clientY);
      if(r&&ta.contains(r.startContainer)){
        if(document.activeElement!==ta) ta.focus();
        const sel=window.getSelection();
        if(sel){sel.removeAllRanges();sel.addRange(r);}
        if(ta.id?.startsWith('eff_')) savedEffRanges[ta.id.slice(4)]=r.cloneRange();
        if(ta.dataset?.pwf){const [,tid,tf]=ta.dataset.pwf.split(':');if(tid&&['desc','effects','rules'].includes(tf)){savedPwRanges[`${tid}:${tf}`]=r.cloneRange();lastPwFieldById[tid]=tf;}}
      }
    }
  }
  const avDrop=e.target.closest?.('#imgDropZone');
  if(avDrop&&e.dataTransfer?.types&&Array.from(e.dataTransfer.types).includes('Files')){
    e.preventDefault();
    avDrop.classList.add('pw-drop-over');
  }
});
document.addEventListener('dragleave',e=>{
  const enemyDrop=e.target?.closest?.('[data-enemy-folder-drop]');
  if(enemyDrop && (!e.relatedTarget || !enemyDrop.contains(e.relatedTarget))){
    enemyDrop.classList.remove('ring-2','ring-amber-400','bg-amber-500/25');
  }
  const adminIconDrop=e.target?.closest?.('[data-admin-icon-drop]');
  if(adminIconDrop && (!e.relatedTarget || !adminIconDrop.contains(e.relatedTarget))){
    adminIconDrop.classList.remove('ring-2','ring-amber-400');
  }
  const tmDrop=e.target?.closest?.('[data-drop-tmarker],#tokenMarkerDropZone');
  if(tmDrop && (!e.relatedTarget || !tmDrop.contains(e.relatedTarget))){
    tmDrop.classList.remove('ring-2','ring-sky-400');
  }
  if(dragSecId){
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const sl=tgt?.closest?.('[data-pw-sec-slot]');
    if(sl&&(!e.relatedTarget||!sl.contains(e.relatedTarget))) sl.classList.remove('active');
    const sb=tgt?.closest?.('[data-pw-sec]');
    if(sb&&(!e.relatedTarget||!sb.contains(e.relatedTarget))) sb.classList.remove('pw-drop-before','pw-drop-after','pw-drop-over');
    return;
  }
  if(dragSkSecId){
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const sb=tgt?.closest?.('[data-sk-sec]');
    if(sb&&(!e.relatedTarget||!sb.contains(e.relatedTarget))) sb.classList.remove('pw-drop-before','pw-drop-after','pw-drop-over');
    return;
  }
  if(dragInvSecId){
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const sl=tgt?.closest?.('[data-inv-sec-slot]');
    if(sl&&(!e.relatedTarget||!sl.contains(e.relatedTarget))) sl.classList.remove('active');
    const sb=tgt?.closest?.('[data-inv-sec]');
    if(sb&&(!e.relatedTarget||!sb.contains(e.relatedTarget))) sb.classList.remove('pw-drop-before','pw-drop-after','pw-drop-over');
    return;
  }
  if(dragAugId){
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const ac=tgt?.closest?.('[data-aug-card]');
    if(ac&&(!e.relatedTarget||!ac.contains(e.relatedTarget))) ac.classList.remove('pw-drop-before','pw-drop-after','pw-drop-over');
    const pg=tgt?.closest?.('[data-pw-group]');
    if(pg&&(!e.relatedTarget||!pg.contains(e.relatedTarget))) pg.classList.remove('pw-drop-over');
    const ps=tgt?.closest?.('[data-pw-sec]');
    if(ps&&(!e.relatedTarget||!ps.contains(e.relatedTarget))) ps.classList.remove('pw-drop-over');
    return;
  }
  if(dragInvItemId){
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const ir=tgt?.closest?.('[data-inv-item]');
    if(ir&&(!e.relatedTarget||!ir.contains(e.relatedTarget))) ir.classList.remove('pw-drop-before','pw-drop-after');
    const sb=tgt?.closest?.('[data-inv-sec]');
    if(sb&&(!e.relatedTarget||!sb.contains(e.relatedTarget))) sb.classList.remove('pw-drop-over');
    return;
  }
  ['[data-pw-group]','[data-pw-sec]','[data-sk-sec]','[data-aug-card]','[data-chrsec]','[data-eqsec]','[data-eqitem]','[data-inv-sec]','[data-camp-tab]','[id^="eff_"]','#imgDropZone'].forEach(sel=>{const x=e.target.closest?.(sel);if(x)x.classList.remove('pw-drop-over');});
  ['[data-sk-row]','[data-chr-pw]','[data-drop-cnpage]'].forEach(sel=>{const x=e.target.closest?.(sel);if(x)x.classList.remove('sk-drop-over');});
});
document.addEventListener('drop',e=>{
  if(isSheetReadOnlyNow()&&isInsideSheetSurface(e.target)){
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if(dragStatusKey){
    const srcKey=dragStatusKey;
    dragStatusKey=null;
    document.querySelectorAll('.st-tile-dragging,.st-tile-drop-over').forEach(el=>el.classList.remove('st-tile-dragging','st-tile-drop-over'));
    stopDragAutoScroll();
    const tgt=e.target?.closest?.('[data-status-tile]');
    const tgtKey=String(tgt?.dataset?.statusTile||'').trim();
    if(tgt&&tgtKey&&tgtKey!==srcKey&&!CLOUD.viewingRemote){
      e.preventDefault();
      e.stopPropagation();
      const grid=tgt.closest('.wg-compact-st-grid');
      const curKeys=grid?[...grid.querySelectorAll('[data-status-tile]')].map(n=>String(n.dataset.statusTile||'').trim()).filter(Boolean):[];
      const fromIdx=curKeys.indexOf(srcKey);
      const toIdx=curKeys.indexOf(tgtKey);
      if(fromIdx>=0&&toIdx>=0){
        const next=[...curKeys];
        const [moved]=next.splice(fromIdx,1);
        const insIdx=next.indexOf(tgtKey);
        const rect=tgt.getBoundingClientRect();
        const after=(e.clientX-rect.left)>(rect.width/2);
        next.splice(after?insIdx+1:insIdx,0,moved);
        S.statusOrder=next;
        save();
        renderMain();
      }
    }
    return;
  }
  if(handleWgDrop(e)){stopDragAutoScroll();return;}
  if(dragEnemyId){
    document.querySelectorAll('[data-enemy-folder-drop].ring-2').forEach(el=>el.classList.remove('ring-2','ring-amber-400','bg-amber-500/25'));
    document.querySelectorAll('[data-drag-enemy].opacity-60').forEach(el=>el.classList.remove('opacity-60'));
    const dropFld=e.target?.closest?.('[data-enemy-folder-drop]');
    const srcCid=dragEnemyId, srcScope=dragEnemyScope||'__templates__';
    dragEnemyId=null; dragEnemyScope='';
    stopDragAutoScroll();
    if(dropFld && (dropFld.dataset.dropScope||'__templates__')===srcScope){
      e.preventDefault();
      e.stopPropagation();
      const targetFid=String(dropFld.dataset.enemyFolderDrop||'').trim();
      moveEnemyToFolder(srcCid,srcScope,targetFid).then(()=>{
        if(UI.inLobby){
          if(srcScope==='__templates__') refreshTemplatesGridDOM();
          else refreshGmEnemiesGridDOM();
        }
      });
    }
    return;
  }
  const adminIconDrop=e.target?.closest?.('[data-admin-icon-drop]');
  if(adminIconDrop && UI.modal==='adminIcons'){
    e.preventDefault();
    e.stopPropagation();
    document.querySelectorAll('[data-admin-icon-drop].ring-2').forEach(el=>el.classList.remove('ring-2','ring-amber-400'));
    if(!canManageIconsOrMarkers()){toast('🔒 Nur Spielleiter und Admin können Standard-Icons ändern.');return;}
    const ikey=adminIconDrop.dataset.adminIconDrop||'';
    const f=e.dataTransfer?.files?.[0];
    if(f&&ikey) handleAdminIconFileUpload(f,ikey);
    return;
  }
  if(UI.modal==='tokenMarkers'){
    document.querySelectorAll('[data-drop-tmarker].ring-2,#tokenMarkerDropZone.ring-2').forEach(el=>el.classList.remove('ring-2','ring-sky-400'));
    if(dragTokenMarkerId){
      e.preventDefault();
      e.stopPropagation();
      const srcId=dragTokenMarkerId; dragTokenMarkerId=null;
      const tmTile=e.target?.closest?.('[data-drop-tmarker]');
      const dstId=tmTile?.dataset?.dropTmarker||'';
      if(srcId&&dstId&&srcId!==dstId&&canManageIconsOrMarkers()){
        const list=[...(TOKEN_MARKERS.items||[])];
        const i1=list.findIndex(x=>x&&x.id===srcId);
        const i2=list.findIndex(x=>x&&x.id===dstId);
        if(i1>=0&&i2>=0){
          const [moved]=list.splice(i1,1);
          list.splice(i2,0,moved);
          saveTokenMarkersToServer(list,'');
        }
      }
      return;
    }
    const tmZone=e.target?.closest?.('#tokenMarkerDropZone');
    if(tmZone&&e.dataTransfer?.files?.length){
      e.preventDefault();
      e.stopPropagation();
      handleTokenMarkerFilesUpload(e.dataTransfer.files);
      return;
    }
  }
  stopDragAutoScroll();
  clearPwSecDropIndicators();
  document.querySelectorAll('.sk-drop-over').forEach(x=>x.classList.remove('sk-drop-over'));
  if(dragCnFolderId){
    const dropFld=e.target.closest('[data-drop-cnfolder]');
    const targetFid=dropFld?.dataset.dropCnfolder;
    const srcFid=dragCnFolderId; dragCnFolderId=null;
    if(targetFid&&srcFid&&targetFid!==srcFid){
      ensureCampNotesStructure();
      const fIdx=S.campNoteFolders.findIndex(f=>f.id===srcFid);
      const tIdx=S.campNoteFolders.findIndex(f=>f.id===targetFid);
      if(fIdx>=0&&tIdx>=0){
        const [mv]=S.campNoteFolders.splice(fIdx,1);
        S.campNoteFolders.splice(tIdx,0,mv);
        save(); renderCampNotes();
      }
    }
    return;
  }
  if(dragCnPageId){
    const dropPg=e.target.closest('[data-drop-cnpage]');
    const dropFld=e.target.closest('[data-drop-cnfolder]');
    const srcId=dragCnPageId; dragCnPageId=null;
    ensureCampNotesStructure();
    const srcPg=S.campaignNotes.find(n=>n.id===srcId);
    if(!srcPg) return;
    if(dropPg&&dropPg.dataset.dropCnpage&&dropPg.dataset.dropCnpage!==srcId){
      const targetPg=S.campaignNotes.find(n=>n.id===dropPg.dataset.dropCnpage);
      if(targetPg){
        const targetFolder=S.campNoteFolders.find(f=>f.id===targetPg.folderId);
        srcPg.folderId=targetPg.folderId;
        srcPg.isPublic=Boolean(targetFolder?targetFolder.isPublic:targetPg.isPublic);
        srcPg.updatedAt=stamp();
        const fromIdx=S.campaignNotes.indexOf(srcPg);
        S.campaignNotes.splice(fromIdx,1);
        const toIdx=S.campaignNotes.indexOf(targetPg);
        S.campaignNotes.splice(toIdx,0,srcPg);
        syncPublicNotesAfterChange(srcPg);
        save(); renderCampNotes();
      }
    }else if(dropFld&&dropFld.dataset.dropCnfolder){
      const targetFolder=S.campNoteFolders.find(f=>f.id===dropFld.dataset.dropCnfolder);
      if(targetFolder){
        srcPg.folderId=targetFolder.id;
        srcPg.isPublic=Boolean(targetFolder.isPublic);
        srcPg.updatedAt=stamp();
        syncPublicNotesAfterChange(srcPg);
        save(); renderCampNotes();
      }
    }
    return;
  }
  if(dragPwId){
    const grp=e.target.closest('[data-pw-group]'), secBox=e.target.closest('[data-pw-sec]');
    if(grp&&grp.dataset.pwGroup!==dragPwId){
      e.preventDefault();
      const i1=S.powers.findIndex(p=>p.id===dragPwId), i2=S.powers.findIndex(p=>p.id===grp.dataset.pwGroup);
      if(i1>-1&&i2>-1){
        const targetSec=S.powers[i2].sectionId||'';
        const [it]=S.powers.splice(i1,1);
        it.sectionId=targetSec;
        const newI2=S.powers.findIndex(p=>p.id===grp.dataset.pwGroup);
        S.powers.splice(newI2>-1?newI2:S.powers.length,0,it);
        renderMain();save();
      }
    }else if(secBox){
      e.preventDefault();
      const p=S.powers.find(x=>x.id===dragPwId);
      if(p){p.sectionId=secBox.dataset.pwSec||'';renderMain();save();}
    }
    dragPwId=null;
  }else if(dragSecId){
    const srcId=dragSecId;
    dragSecId=null;
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const slot=tgt?.closest?.('[data-pw-sec-slot]');
    const dragged=S.powerSections.find(s=>s.id===srcId);
    if(slot&&dragged){
      e.preventDefault();
      const slotParentId=slot.dataset.pwSecSlot||'';
      const slotBeforeSecId=slot.dataset.beforeSec||'';
      if(!canSetSecParent(S.powerSections,srcId,slotParentId)){
        toast('⚠️ Zyklus verhindert: Eine Sektion kann nicht in ihre eigene Untersektion verschoben werden.');
      }else if(placePowerSection(srcId,slotParentId,slotBeforeSecId,'')){
        toast(slotParentId?`Sektion „${dragged.name||'Sektion'}“ in Unterebene einsortiert`:`Sektion „${dragged.name||'Sektion'}“ auf Hauptebene einsortiert`);
      }
    }else{
      const secBox=tgt?.closest?.('[data-pw-sec]');
      if(secBox&&dragged){
        const targetId=secBox.dataset.pwSec||'';
        if(!targetId){
          if(dragged.parentSectionId){
            e.preventDefault();
            if(placePowerSection(srcId,'','','')){
              toast(`Sektion „${dragged.name||'Sektion'}“ auf Hauptebene verschoben`);
            }
          }
        }else if(targetId!==srcId){
          const targetSec=S.powerSections.find(s=>s.id===targetId);
          if(targetSec){
            e.preventDefault();
            const rect=secBox.getBoundingClientRect();
            const relY=rect.height>0?(e.clientY-rect.top)/rect.height:0.5;
            const sibParentId=String(targetSec.parentSectionId||'');
            if(relY<0.22){
              if(!canSetSecParent(S.powerSections,srcId,sibParentId)){
                toast('⚠️ Zyklus verhindert: Eine Sektion kann nicht in ihre eigene Untersektion verschoben werden.');
              }else if(placePowerSection(srcId,sibParentId,targetSec.id,'')){
                toast(`Sektion „${dragged.name||'Sektion'}“ vor „${targetSec.name||'Sektion'}“ einsortiert`);
              }
            }else if(relY>0.78){
              if(!canSetSecParent(S.powerSections,srcId,sibParentId)){
                toast('⚠️ Zyklus verhindert: Eine Sektion kann nicht in ihre eigene Untersektion verschoben werden.');
              }else if(placePowerSection(srcId,sibParentId,'',targetSec.id)){
                toast(`Sektion „${dragged.name||'Sektion'}“ nach „${targetSec.name||'Sektion'}“ einsortiert`);
              }
            }else{
              if(!canSetSecParent(S.powerSections,srcId,targetSec.id)){
                toast('⚠️ Zyklus verhindert: Eine Sektion kann nicht in ihre eigene Untersektion verschoben werden.');
              }else{
                targetSec.collapsed=false;
                if(placePowerSection(srcId,targetSec.id,'','')){
                  toast(`Sektion „${dragged.name||'Sektion'}“ in „${targetSec.name||'Sektion'}“ verschoben`);
                }
              }
            }
          }
        }
      }
    }
  }else if(dragAugId){
    const srcId=dragAugId;
    dragAugId=null;
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const srcIdx=S.augments.findIndex(a=>a.id===srcId);
    const srcAug=srcIdx>-1?S.augments[srcIdx]:null;
    if(srcAug){
      const agCard=tgt?.closest?.('[data-aug-card]');
      const pwGrp=tgt?.closest?.('[data-pw-group]');
      const pwSec=tgt?.closest?.('[data-pw-sec]');
      let handled=false;
      if(agCard){
        const targetAugId=agCard.dataset.augCard||'';
        if(targetAugId===srcId){
          e.preventDefault();
          e.stopPropagation();
          handled=true;
        }else{
          const targetAug=S.augments.find(a=>a.id===targetAugId);
          const targetIsFree=Boolean(targetAug&&!targetAug.parentPowerId);
          const sameParent=Boolean(targetAug&&srcAug.parentPowerId&&targetAug.parentPowerId&&srcAug.parentPowerId===targetAug.parentPowerId);
          if(targetAug&&(targetIsFree||sameParent)){
            e.preventDefault();
            e.stopPropagation();
            const rect=agCard.getBoundingClientRect();
            const insertAfter=rect.height>0?((e.clientY-rect.top)/rect.height)>=0.5:false;
            const prevSec=getValidPwSecId(srcAug.sectionId), prevPar=String(srcAug.parentPowerId||'');
            const [moved]=S.augments.splice(srcIdx,1);
            if(targetIsFree){
              moved.parentPowerId='';
              moved.sectionId=getValidPwSecId(targetAug.sectionId);
            }
            const newTargetIdx=S.augments.findIndex(a=>a.id===targetAugId);
            const insIdx=newTargetIdx>-1?(insertAfter?newTargetIdx+1:newTargetIdx):S.augments.length;
            S.augments.splice(insIdx,0,moved);
            save();
            renderMain();
            if(targetIsFree&&(prevPar||prevSec!==moved.sectionId)){
              const secObj=moved.sectionId?S.powerSections.find(s=>s.id===moved.sectionId):null;
              toast(secObj?`Augment in Sektion „${secObj.name||'Sektion'}“ einsortiert`:'Augment in „Ohne Sektion“ einsortiert');
            }
            handled=true;
          }
        }
      }
      if(!handled&&pwGrp){
        const targetPid=pwGrp.dataset.pwGroup||'';
        const targetPw=S.powers.find(p=>p.id===targetPid);
        if(targetPw){
          e.preventDefault();
          e.stopPropagation();
          if(srcAug.parentPowerId!==targetPid){
            const linked=getLinkedAugs(targetPid);
            if(linked.length>=3){
              toast('⚠️ Maximal 3 Augmente pro Kraft!');
            }else{
              const grpMsp=calcPwCost(targetPw).msp+linked.reduce((s,a)=>s+calcPwCost(a).msp,0);
              const augMsp=calcPwCost(srcAug).msp;
              if(grpMsp+augMsp>1){
                toast('⚠️ Kollektives Limit: Maximal 1 MsP pro Kraft-Gruppe erlaubt!');
              }else{
                linkAugToPower(srcAug,targetPid);
                save();
                renderMain();
                toast(`Augment mit „${targetPw.name||'Unbenannte Kraft'}“ verknüpft`);
              }
            }
          }
          handled=true;
        }
      }
      if(!handled&&pwSec){
        e.preventDefault();
        e.stopPropagation();
        const targetSecId=getValidPwSecId(pwSec.dataset.pwSec||'');
        const changed=Boolean(srcAug.parentPowerId)||getValidPwSecId(srcAug.sectionId)!==targetSecId;
        srcAug.parentPowerId='';
        srcAug.sectionId=targetSecId;
        if(targetSecId){
          const secObj=S.powerSections.find(s=>s.id===targetSecId);
          if(secObj) secObj.collapsed=false;
          if(changed) toast(`Augment in Sektion „${secObj?.name||'Sektion'}“ verschoben`);
        }else if(changed){
          toast('Augment aus Sektion herausgelöst');
        }
        save();
        renderMain();
      }
    }
  }else if(dragSkSecId){
    const srcId=dragSkSecId;
    dragSkSecId=null;
    clearPwSecDropIndicators();
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const skSecBox=tgt?.closest?.('[data-sk-sec]');
    const dragged=S.skillSections.find(s=>s.id===srcId);
    if(skSecBox&&dragged){
      const targetId=skSecBox.dataset.skSec||'';
      if(!targetId){
        if(dragged.parentSectionId){
          e.preventDefault();
          if(placeSkillSection(srcId,'','','')){
            toast(`Sektion „${dragged.name||'Sektion'}“ auf Hauptebene verschoben`);
          }
        }
      }else if(targetId!==srcId){
        const targetSec=S.skillSections.find(s=>s.id===targetId);
        if(targetSec){
          e.preventDefault();
          const rect=skSecBox.getBoundingClientRect();
          const relY=rect.height>0?(e.clientY-rect.top)/rect.height:0.5;
          const sibParentId=String(targetSec.parentSectionId||'');
          if(relY<0.25){
            if(!canSetSecParent(S.skillSections,srcId,sibParentId)){
              toast('⚠️ Zyklus verhindert: Eine Sektion kann nicht in ihre eigene Untersektion verschoben werden.');
            }else if(placeSkillSection(srcId,sibParentId,targetSec.id,'')){
              toast(`Sektion „${dragged.name||'Sektion'}“ vor „${targetSec.name||'Sektion'}“ einsortiert`);
            }
          }else if(relY>0.75){
            if(!canSetSecParent(S.skillSections,srcId,sibParentId)){
              toast('⚠️ Zyklus verhindert: Eine Sektion kann nicht in ihre eigene Untersektion verschoben werden.');
            }else if(placeSkillSection(srcId,sibParentId,'',targetSec.id)){
              toast(`Sektion „${dragged.name||'Sektion'}“ nach „${targetSec.name||'Sektion'}“ einsortiert`);
            }
          }else{
            if(!canSetSecParent(S.skillSections,srcId,targetSec.id)){
              toast('⚠️ Zyklus verhindert: Eine Sektion kann nicht in ihre eigene Untersektion verschoben werden.');
            }else{
              targetSec.collapsed=false;
              if(placeSkillSection(srcId,targetSec.id,'','')){
                toast(`Sektion „${dragged.name||'Sektion'}“ in „${targetSec.name||'Sektion'}“ verschoben`);
              }
            }
          }
        }
      }
    }
  }else if(dragSkId){
    const skRow=e.target.closest('[data-sk-row]'), skSecBox=e.target.closest('[data-sk-sec]');
    if(skRow&&skRow.dataset.skRow!==dragSkId){
      e.preventDefault();
      const i1=S.skills.findIndex(s=>s.id===dragSkId), i2=S.skills.findIndex(s=>s.id===skRow.dataset.skRow);
      if(i1>-1&&i2>-1){
        const targetSec=S.skills[i2].sectionId||'';
        const [it]=S.skills.splice(i1,1);
        if(S.activeTab==='skills') it.sectionId=targetSec;
        const newI2=S.skills.findIndex(s=>s.id===skRow.dataset.skRow);
        S.skills.splice(newI2>-1?newI2:S.skills.length,0,it);
        renderMain();save();
      }
    }else if(skSecBox){
      e.preventDefault();
      const sk=S.skills.find(s=>s.id===dragSkId);
      if(sk){sk.sectionId=skSecBox.dataset.skSec||'';renderMain();save();}
    }
    dragSkId=null;
  }else if(dragChrPw){
    const cpwRow=e.target.closest('[data-chr-pw]');
    if(cpwRow&&cpwRow.dataset.chrPw!==dragChrPw){
      e.preventDefault();
      const [k1,id1]=dragChrPw.split(':'), [k2,id2]=cpwRow.dataset.chrPw.split(':');
      if(k1===k2){
        const arr=k1==='augment'?S.augments:S.powers;
        const i1=arr.findIndex(x=>x.id===id1), i2=arr.findIndex(x=>x.id===id2);
        if(i1>-1&&i2>-1){const [it]=arr.splice(i1,1);arr.splice(i2,0,it);renderMain();save();}
      }
    }
    dragChrPw=null;
  }else if(dragChrSec){
    const chrSecBox=e.target.closest('[data-chrsec]');
    if(chrSecBox&&chrSecBox.dataset.chrsec&&chrSecBox.dataset.chrsec!==dragChrSec){
      e.preventDefault();
      if(!Array.isArray(S.chrSecOrder)||S.chrSecOrder.length!==3) S.chrSecOrder=[...DEF_CHR_SEC_ORDER];
      const i1=S.chrSecOrder.indexOf(dragChrSec), i2=S.chrSecOrder.indexOf(chrSecBox.dataset.chrsec);
      if(i1>-1&&i2>-1){const [it]=S.chrSecOrder.splice(i1,1);S.chrSecOrder.splice(i2,0,it);renderMain();save();}
    }
    dragChrSec=null;
  }else if(dragInvSecId){
    const srcId=dragInvSecId;
    dragInvSecId=null;
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const slot=tgt?.closest?.('[data-inv-sec-slot]');
    const dragged=(S.invSections||[]).find(s=>s.id===srcId);
    if(slot&&dragged){
      e.preventDefault();
      e.stopPropagation();
      const slotParentId=slot.dataset.invSecSlot||'';
      const slotBeforeSecId=slot.dataset.beforeSec||'';
      if(!canSetSecParent(S.invSections,srcId,slotParentId)){
        toast('⚠️ Zyklus verhindert: Ein Beutel kann nicht in seinen eigenen Unterordner verschoben werden.');
      }else if(placeInvSection(srcId,slotParentId,slotBeforeSecId,'')){
        toast(slotParentId?`Beutel „${dragged.name||'Beutel'}“ in Unterebene einsortiert`:`Beutel „${dragged.name||'Beutel'}“ auf Hauptebene einsortiert`);
      }
    }else{
      const secBox=tgt?.closest?.('[data-inv-sec]');
      if(secBox&&dragged){
        const targetId=secBox.dataset.invSec||'';
        if(!targetId){
          if(dragged.parentSectionId){
            e.preventDefault();
            e.stopPropagation();
            if(placeInvSection(srcId,'','','')){
              toast(`Beutel „${dragged.name||'Beutel'}“ auf Hauptebene verschoben`);
            }
          }
        }else if(targetId!==srcId){
          const targetSec=(S.invSections||[]).find(s=>s.id===targetId);
          if(targetSec){
            e.preventDefault();
            e.stopPropagation();
            const rect=secBox.getBoundingClientRect();
            const relY=rect.height>0?(e.clientY-rect.top)/rect.height:0.5;
            const sibParentId=String(targetSec.parentSectionId||'');
            if(relY<0.22){
              if(!canSetSecParent(S.invSections,srcId,sibParentId)){
                toast('⚠️ Zyklus verhindert: Ein Beutel kann nicht in seinen eigenen Unterordner verschoben werden.');
              }else if(placeInvSection(srcId,sibParentId,targetSec.id,'')){
                toast(`Beutel „${dragged.name||'Beutel'}“ vor „${targetSec.name||'Beutel'}“ einsortiert`);
              }
            }else if(relY>0.78){
              if(!canSetSecParent(S.invSections,srcId,sibParentId)){
                toast('⚠️ Zyklus verhindert: Ein Beutel kann nicht in seinen eigenen Unterordner verschoben werden.');
              }else if(placeInvSection(srcId,sibParentId,'',targetSec.id)){
                toast(`Beutel „${dragged.name||'Beutel'}“ nach „${targetSec.name||'Beutel'}“ einsortiert`);
              }
            }else{
              if(!canSetSecParent(S.invSections,srcId,targetSec.id)){
                toast('⚠️ Zyklus verhindert: Ein Beutel kann nicht in seinen eigenen Unterordner verschoben werden.');
              }else{
                targetSec.collapsed=false;
                if(placeInvSection(srcId,targetSec.id,'','')){
                  toast(`Beutel „${dragged.name||'Beutel'}“ in „${targetSec.name||'Beutel'}“ verschoben`);
                }
              }
            }
          }
        }
      }
    }
  }else if(dragInvItemId){
    const srcId=dragInvItemId;
    dragInvItemId=null;
    const tgt=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
    const itemRow=tgt?.closest?.('[data-inv-item]');
    const invSecBox=tgt?.closest?.('[data-inv-sec]');
    if(itemRow&&itemRow.dataset.invItem!==srcId){
      e.preventDefault();
      e.stopPropagation();
      const i1=S.inventory.findIndex(x=>x.id===srcId), i2=S.inventory.findIndex(x=>x.id===itemRow.dataset.invItem);
      if(i1>-1&&i2>-1){
        const rect=itemRow.getBoundingClientRect();
        const insertAfter=rect.height>0?((e.clientY-rect.top)/rect.height)>=0.5:false;
        const targetSecId=S.inventory[i2].sectionId||'';
        const [moved]=S.inventory.splice(i1,1);
        moved.sectionId=targetSecId;
        const newI2=S.inventory.findIndex(x=>x.id===itemRow.dataset.invItem);
        const pos=newI2>-1?(insertAfter?newI2+1:newI2):S.inventory.length;
        S.inventory.splice(pos,0,moved);
        renderMain(); save();
      }
    }else if(invSecBox){
      e.preventDefault();
      e.stopPropagation();
      const it=S.inventory.find(x=>x.id===srcId);
      if(it){
        const targetSecId=invSecBox.dataset.invSec||'';
        it.sectionId=targetSecId;
        if(targetSecId){const par=(S.invSections||[]).find(s=>s.id===targetSecId);if(par)par.collapsed=false;}
        renderMain(); save();
      }
    }
  }else if(dragEqSec){
    const eqSecBox=e.target.closest('[data-eqsec]');
    if(eqSecBox&&eqSecBox.dataset.eqsec&&eqSecBox.dataset.eqsec!==dragEqSec){
      e.preventDefault();
      if(!Array.isArray(S.equipSecOrder)||S.equipSecOrder.length!==4) S.equipSecOrder=[...DEF_EQ_SEC_ORDER];
      const i1=S.equipSecOrder.indexOf(dragEqSec), i2=S.equipSecOrder.indexOf(eqSecBox.dataset.eqsec);
      if(i1>-1&&i2>-1){const [it]=S.equipSecOrder.splice(i1,1);S.equipSecOrder.splice(i2,0,it);renderMain();save();}
    }
    dragEqSec=null;
  }else if(dragEqItem){
    const eqItemBox=e.target.closest('[data-eqitem]');
    if(eqItemBox&&eqItemBox.dataset.eqitem!==dragEqItem){
      e.preventDefault();
      const [k1,id1]=dragEqItem.split(':'), [k2,id2]=eqItemBox.dataset.eqitem.split(':');
      if(k1===k2){
        const arr={weapon:S.weapons,ammo:S.ammos,armor:S.armors,inv:S.inventory}[k1];
        if(arr){const i1=arr.findIndex(x=>x.id===id1),i2=arr.findIndex(x=>x.id===id2);if(i1>-1&&i2>-1){const [it]=arr.splice(i1,1);arr.splice(i2,0,it);renderMain();save();}}
      }
    }
    dragEqItem=null;
  }else if(dragCampId){
    const campTabBox=CLOUD.currentUser?e.target.closest('[data-camp-tab]'):null;
    if(campTabBox&&campTabBox.dataset.campTab&&campTabBox.dataset.campTab!==dragCampId){
      e.preventDefault();
      const camps=getAccessibleCampaigns(CLOUD.currentUser);
      const ids=camps.map(c=>c.id);
      const i1=ids.indexOf(dragCampId), i2=ids.indexOf(campTabBox.dataset.campTab);
      if(i1>-1&&i2>-1){
        const [movedId]=ids.splice(i1,1);
        ids.splice(i2,0,movedId);
        setUserCampaignOrder(ids,CLOUD.currentUser);
        renderSidebar();
        renderMain();
        toast('🗺️ Deine Kampagnen-Reihenfolge wurde gespeichert!');
      }
    }
    dragCampId=null;

  }else if(dragToken){
    const ta=/^\{\{[\s\S]*\}\}$/.test(dragToken)?e.target.closest('[data-pwf$=":desc"],[data-pwf$=":effects"],[data-pwf$=":rules"]'):e.target.closest('[id^="eff_"]');
    if(ta){e.preventDefault();const [kind,id,field]=ta.dataset.pwf.split(':');insertTokenAtCursor(kind,id,dragToken,{x:e.clientX,y:e.clientY},field);}
    dragToken='';
  }else if(e.target.closest?.('#imgDropZone')&&e.dataTransfer?.files?.length){
    e.preventDefault();
    applyImgFileForCurrentTarget(e.dataTransfer.files[0],true);
  }
});

let activeTipEl = null, tipAutoHideTimer = null, lastTouchTipTs = 0;
const isCoarsePointer = () => window.matchMedia('(pointer: coarse)').matches;
const isHoverSuppressed = () => isCoarsePointer() || (Date.now() - lastTouchTipTs < 800);
function hideTooltip() {
  clearTimeout(tipAutoHideTimer);
  tipAutoHideTimer = null;
  activeTipEl = null;
  const tt = $('tooltip');
  if (!tt) return;
  tt.classList.add('opacity-0');
  tt.style.top = '-9999px';
  tt.style.left = '-9999px';
}
function positionTooltip(tt, x, y) {
  if (!tt) return;
  const r = tt.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - r.width - 8, x + 14));
  const top = Math.max(8, Math.min(window.innerHeight - r.height - 8, y + 16));
  tt.style.left = left + 'px';
  tt.style.top = top + 'px';
}
function showTooltipForEl(el, clientX, clientY, autoHideMs = 0) {
  const tt = $('tooltip');
  if (!tt || !el || !el.isConnected) { hideTooltip(); return; }
  const txt = el.getAttribute('data-tip');
  if (!txt) { hideTooltip(); return; }
  clearTimeout(tipAutoHideTimer);
  tipAutoHideTimer = null;
  activeTipEl = el;
  tt.textContent = txt;
  tt.classList.remove('opacity-0');
  positionTooltip(tt, clientX, clientY);
  if (autoHideMs > 0) tipAutoHideTimer = setTimeout(hideTooltip, autoHideMs);
}
document.addEventListener('touchstart', () => { lastTouchTipTs = Date.now(); }, { passive: true, capture: true });
document.addEventListener('mouseover', e => {
  if (isHoverSuppressed()) return;
  const el = e.target?.closest?.('[data-tip]');
  if (el) showTooltipForEl(el, e.clientX, e.clientY);
  else hideTooltip();
});
document.addEventListener('mousemove', e => {
  if (isHoverSuppressed()) return;
  if (!activeTipEl) return;
  const hoveredTip = e.target?.closest?.('[data-tip]');
  if (!activeTipEl.isConnected || !hoveredTip) { hideTooltip(); return; }
  if (hoveredTip !== activeTipEl) { showTooltipForEl(hoveredTip, e.clientX, e.clientY); return; }
  positionTooltip($('tooltip'), e.clientX, e.clientY);
}, { passive: true });
document.addEventListener('mouseout', e => {
  if (!activeTipEl) return;
  const rel = e.relatedTarget;
  if (!rel || (!activeTipEl.contains(rel) && !rel.closest?.('[data-tip]'))) {
    hideTooltip();
  }
});
document.addEventListener('mouseleave', hideTooltip);
window.addEventListener('blur', hideTooltip);
window.addEventListener('scroll', hideTooltip, { passive: true, capture: true });
document.addEventListener('click', e => {
  if (e.target?.closest?.('button, [data-action], a, select, input')) hideTooltip();
}, true);
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' || e.pointerType === 'pen') {
    lastTouchTipTs = Date.now();
    const el = e.target?.closest?.('[data-tip]');
    if (el && !el.closest('button, [data-action], a, input, select, textarea, [contenteditable="true"]')) {
      if (activeTipEl === el) hideTooltip();
      else showTooltipForEl(el, e.clientX, e.clientY, 3500);
    } else {
      hideTooltip();
    }
  }
}, { passive: true });
document.addEventListener('paste',e=>{
  const rtf=e.target.closest?.('[contenteditable="true"]');
  if(!rtf) return;
  e.preventDefault();
  const cd=e.clipboardData||window.clipboardData;
  const plain=String(cd?.getData('text/plain')||'').replace(/\r\n?/g,'\n');
  const htmlData=String(cd?.getData('text/html')||'');
  let clean='';
  if(htmlData){
    const tmp=document.createElement('div');
    tmp.innerHTML=htmlData;
    tmp.querySelectorAll('script,style,meta,link,head,title').forEach(n=>n.remove());
    const walk=node=>{
      if(node.nodeType===3){
        const rawTxt=String(node.nodeValue||'').replace(/\r\n?/g,'\n');
        if(!/\S/.test(rawTxt)&&node.parentNode&&['DIV','UL','OL','TR','TABLE','TBODY','THEAD'].includes(node.parentNode.tagName?.toUpperCase?.())){
          if(!node.previousSibling||!node.nextSibling||node.previousSibling.nodeType===1||node.nextSibling.nodeType===1) return '';
        }
        return esc(rawTxt);
      }
      if(node.nodeType!==1) return '';
      const tag=node.tagName.toUpperCase();
      if(tag==='BR') return '<br>';
      let inner='';
      node.childNodes.forEach(ch=>{inner+=walk(ch);});
      const fw=String(node.style?.fontWeight||'').trim().toLowerCase(), fwNum=parseInt(fw,10), fs=String(node.style?.fontStyle||'').trim().toLowerCase(), td=String(node.style?.textDecoration||node.style?.textDecorationLine||'').toLowerCase();
      const isGDocsRoot=String(node.id||'').startsWith('docs-internal-guid');
      const isNormalFw=fw==='normal'||fw==='lighter'||(fwNum>0&&fwNum<600)||isGDocsRoot;
      const hasBlockChild=/<(?:ul|ol|h1|h2|h3)\b/i.test(inner);
      const canWrapInline=!hasBlockChild&&!['UL','OL','TABLE','TBODY','THEAD','TR','H1','H2','H3','H4','H5','H6'].includes(tag);
      const isBoldTag=(tag==='B'||tag==='STRONG')&&!isNormalFw;
      const isBoldStyle=canWrapInline&&!isNormalFw&&(fw==='bold'||fw==='bolder'||fwNum>=600);
      const isItalicTag=(tag==='I'||tag==='EM')&&fs!=='normal';
      const isItalicStyle=canWrapInline&&!isGDocsRoot&&(fs==='italic'||fs==='oblique');
      const isUnderlineTag=tag==='U'&&!td.includes('none');
      const isUnderlineStyle=canWrapInline&&!isGDocsRoot&&td.includes('underline');
      if(isBoldTag||isBoldStyle) inner=`<b>${inner}</b>`;
      if(isItalicTag||isItalicStyle) inner=`<i>${inner}</i>`;
      if(isUnderlineTag||isUnderlineStyle) inner=`<u>${inner}</u>`;
      if(tag==='UL') return `<ul>${inner.replace(/^(?:<br\s*\/?>|\s)+|(?:<br\s*\/?>|\s)+$/gi,'')}</ul>`;
      if(tag==='OL') return `<ol>${inner.replace(/^(?:<br\s*\/?>|\s)+|(?:<br\s*\/?>|\s)+$/gi,'')}</ol>`;
      if(tag==='LI') return `<li>${inner.replace(/^(?:<br\s*\/?>|\s)+|(?:<br\s*\/?>|\s)+$/gi,'')}</li>`;
      if(['H1','H2','H3'].includes(tag)){
        const trimmed=inner.replace(/^(?:<br\s*\/?>|\s)+|(?:<br\s*\/?>|\s)+$/gi,'');
        return trimmed?`<${tag.toLowerCase()}>${trimmed}</${tag.toLowerCase()}>`:'';
      }
      if(['H4','H5','H6'].includes(tag)){
        const trimmed=inner.replace(/^(?:<br\s*\/?>|\s)+|(?:<br\s*\/?>|\s)+$/gi,'');
        return trimmed?`<b>${trimmed}</b><br>`:'';
      }
      if(['P','DIV','TR','BLOCKQUOTE'].includes(tag)){
        const trimmed=inner.replace(/^(?:<br\s*\/?>|\s)+/gi,'').replace(/(?:<br\s*\/?>|\s)+$/gi,'');
        if(!trimmed) return '<br>';
        return trimmed+(trimmed.endsWith('</li>')||trimmed.endsWith('</ul>')||trimmed.endsWith('</ol>')||trimmed.endsWith('</h1>')||trimmed.endsWith('</h2>')||trimmed.endsWith('</h3>')?'':'<br>');
      }
      return inner;
    };
    clean=walk(tmp)
      .replace(/<br\s*\/?>\s*(<(?:ul|ol|h1|h2|h3)\b)/gi,'$1')
      .replace(/(<\/(?:ul|ol|h1|h2|h3)>)\s*<br\s*\/?>/gi,'$1')
      .replace(/(?:<br\s*\/?>\s*){3,}/gi,'<br><br>')
      .replace(/^(?:<br\s*\/?>|\s)+/i,'')
      .replace(/(?:<br\s*\/?>|\s)+$/i,'');
  }
  if(!clean){
    clean=esc(plain)
      .replace(/\n/g,'<br>')
      .replace(/^(?:<br\s*\/?>|\s)+/i,'')
      .replace(/(?:<br\s*\/?>|\s)+$/i,'');
  }
  clean=clean.replace(/^(?:<br\s*\/?>|\s)+/i,'').replace(/(?:<br\s*\/?>|\s)+$/i,'');
  if(!rtf.textContent.trim()&&!rtf.querySelector('ul,ol,li')) rtf.innerHTML='';
  if(!clean.includes('<b>')&&document.queryCommandState?.('bold')) document.execCommand('bold',false,null);
  document.execCommand('insertHTML',false,clean);
  if(/^(?:<br\s*\/?>|\s)+/i.test(rtf.innerHTML)) rtf.innerHTML=rtf.innerHTML.replace(/^(?:<br\s*\/?>|\s)+/i,'');
  rtf.dispatchEvent(new Event('input',{bubbles:true}));
  if(rtf.dataset?.pnBoxh) requestAnimationFrame(()=>syncPatchnoteAutogrowBox(rtf,{fromInput:true}));
});

document.addEventListener('keydown',e=>{
  if(isSheetReadOnlyNow()&&e.key!=='Escape'&&isInsideSheetSurface(e.target)&&!isRoAllowedControl(e.target)){
    if(e.target?.isContentEditable||e.target?.tagName==='INPUT'||e.target?.tagName==='TEXTAREA'||e.target?.tagName==='SELECT'){
      e.preventDefault();
      return;
    }
  }
  if(e.target?.dataset?.dashGrpTitle){
    const gid=String(e.target.dataset.dashGrpTitle||'').trim();
    if(e.key==='Enter'){
      e.preventDefault();
      renameDashboardGroup(gid, e.target.value);
      UI.dashGrpEditId='';
      renderMain();
      return;
    }
    if(e.key==='Escape'){
      e.preventDefault();
      UI.dashGrpEditId='';
      renderMain();
      return;
    }
  }
  if((e.key==='Enter'||e.key===' ')&&e.target?.getAttribute?.('role')==='button'&&e.target?.dataset?.action&&!e.target.closest('input,textarea,select,[contenteditable="true"]')){
    e.preventDefault();
    e.target.click();
    return;
  }
  if(e.target?.dataset?.enemyFolderNewInp){
    const sc=e.target.dataset.enemyFolderNewInp||'__templates__';
    if(e.key==='Enter'){
      e.preventDefault();
      const btn=document.querySelector(`[data-action="create-enemy-folder-confirm"][data-scope="${CSS.escape?CSS.escape(sc):sc}"]`);
      if(btn) btn.click();
      return;
    }
    if(e.key==='Escape'){
      e.preventDefault();
      if(CLOUD.enemyFolderCreateOpen) delete CLOUD.enemyFolderCreateOpen[sc];
      if(UI.inLobby){if(sc==='__templates__') refreshTemplatesGridDOM(); else refreshGmEnemiesGridDOM();}
      return;
    }
  }
  if(e.target?.dataset?.enemyFolderRenameInp){
    const fid=e.target.dataset.enemyFolderRenameInp||'';
    if(e.key==='Enter'){
      e.preventDefault();
      const btn=document.querySelector(`[data-action="save-enemy-folder-rename"][data-fid="${CSS.escape?CSS.escape(fid):fid}"]`);
      if(btn) btn.click();
      return;
    }
    if(e.key==='Escape'){
      e.preventDefault();
      CLOUD.enemyFolderRenameId='';
      if(UI.inLobby){refreshGmEnemiesGridDOM();refreshTemplatesGridDOM();}
      return;
    }
  }
  if(e.key==='Enter'&&e.target?.dataset?.diceCustom){
    e.preventDefault();
    rollCustomDice();
    return;
  }
  if(e.key==='Enter'&&e.target?.dataset?.pwf?.endsWith(':name')){e.preventDefault();e.target.blur();return;}
  if(e.key==='Enter'&&e.target?.dataset?.newPwTagInp){
    e.preventDefault();
    const [kind,id]=e.target.dataset.newPwTagInp.split(':');
    addCustomPwTagFromInput(kind,id);
    return;
  }
  if(e.key==='Enter'&&e.target?.dataset?.pwArNewdt){
    e.preventDefault();
    const [kind,id,pool,rIdxRaw]=e.target.dataset.pwArNewdt.split(':');
    addCustomDmgTypeFromPwInput(kind,id,pool==='mlp'?'mlp':'lp',toInt(rIdxRaw,0));
    return;
  }
  const rtf=e.target.closest?.('[contenteditable="true"]');
  if((e.ctrlKey||e.metaKey)&&!e.altKey){
    const k=e.key.toLowerCase();
    if(rtf&&(k==='b'||k==='i'||k==='u')){
      e.preventDefault();
      applyRtfCommand(k==='b'?'bold':k==='i'?'italic':'underline','',rtf);
      return;
    }
  }
  if(rtf&&e.altKey&&!e.ctrlKey&&!e.metaKey&&['1','2','3','0'].includes(e.key)){
    e.preventDefault();
    applyRtfCommand(e.key==='0'?'DIV':`H${e.key}`,'',rtf);
    return;
  }
  if(rtf){
    const sel=window.getSelection();
    if(e.key===' '&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&sel&&sel.rangeCount&&sel.isCollapsed){
      const rng=sel.getRangeAt(0), node=rng.startContainer, off=rng.startOffset;
      if(node.nodeType===3){
        const txtBefore=node.nodeValue.slice(0,off);
        const curLi=node.parentElement?.closest('li');
        const mNl=txtBefore.match(/\n([ \t\u00a0]*)\*$/);
        const mStart=txtBefore.match(/^([ \t\u00a0]*)\*$/);
        let isLineStart=Boolean(mNl);
        if(!isLineStart&&mStart){
          let p=node.previousSibling;
          while(p&&p.nodeType===3&&p.nodeValue==='') p=p.previousSibling;
          if(!p||(p.nodeType===1&&['BR','DIV','P','UL','OL','BLOCKQUOTE'].includes(p.tagName))) isLineStart=true;
        }
        if(isLineStart){
          e.preventDefault();
          if(curLi&&mStart){
            node.nodeValue=node.nodeValue.slice(off);
            indentRtfLi(curLi);
            rtf.dispatchEvent(new Event('input',{bubbles:true}));
            return;
          }
          if(mNl){
            const nlIdx=txtBefore.lastIndexOf('\n');
            const beforeTxt=node.nodeValue.slice(0,nlIdx);
            node.nodeValue=node.nodeValue.slice(off);
            if(beforeTxt) node.before(document.createTextNode(beforeTxt));
          }else{
            node.nodeValue=node.nodeValue.slice(off);
            let p=node.previousSibling;
            while(p&&p.nodeType===3&&p.nodeValue==='') p=p.previousSibling;
            if(p&&p.nodeType===1&&p.tagName==='BR') p.remove();
          }
          const nextNl=node.nodeValue.indexOf('\n');
          if(nextNl!==-1){
            const afterLine=node.nodeValue.slice(nextNl+1);
            node.nodeValue=node.nodeValue.slice(0,nextNl);
            const br=document.createElement('br');
            node.after(br);
            if(afterLine) br.after(document.createTextNode(afterLine));
          }
          const ul=document.createElement('ul'), li=document.createElement('li');
          ul.appendChild(li);
          const blk=node.parentElement!==rtf&&['DIV','P'].includes(node.parentElement?.tagName)?node.parentElement:null;
          if(blk&&blk.parentElement===rtf){
            while(blk.firstChild) li.appendChild(blk.firstChild);
            blk.replaceWith(ul);
          }else{
            node.before(ul);
            let cur=node;
            while(cur){
              const nxt=cur.nextSibling;
              if(cur.nodeType===1&&['BR','DIV','P','UL','OL'].includes(cur.tagName)){
                if(cur.tagName==='BR') cur.remove();
                break;
              }
              li.appendChild(cur);
              cur=nxt;
            }
          }
          if(!li.textContent.trim()&&!li.querySelector('br')) li.appendChild(document.createElement('br'));
          const prevEl=ul.previousElementSibling;
          if(prevEl&&prevEl.tagName==='UL'){prevEl.appendChild(li);ul.remove();}
          placeCaretAtStart(li);
          rtf.dispatchEvent(new Event('input',{bubbles:true}));
          return;
        }
      }
    }
    if(e.key==='Tab'){
      e.preventDefault();
      const curLi=sel?.anchorNode?(sel.anchorNode.nodeType===1?sel.anchorNode.closest('li'):sel.anchorNode.parentElement?.closest('li')):null;
      if(curLi&&rtf.contains(curLi)){
        if(e.shiftKey) outdentRtfLi(curLi,rtf);
        else{indentRtfLi(curLi);rtf.dispatchEvent(new Event('input',{bubbles:true}));}
      }else{
        document.execCommand('insertText',false,'    ');
        rtf.dispatchEvent(new Event('input',{bubbles:true}));
      }
      return;
    }
    if(e.key==='Enter'&&!e.shiftKey&&sel&&sel.rangeCount){
      const rng=sel.getRangeAt(0);
      const curLi=rng.startContainer.nodeType===1?rng.startContainer.closest('li'):rng.startContainer.parentElement?.closest('li');
      if(curLi&&rtf.contains(curLi)){
        e.preventDefault();
        const isEmpty=curLi.textContent.replace(/\u200b/g,'').trim()===''&&!curLi.querySelector('ul,ol');
        if(isEmpty){
          outdentRtfLi(curLi,rtf);
          return;
        }
        const afterRng=document.createRange();
        afterRng.setStart(rng.endContainer,rng.endOffset);
        afterRng.setEnd(curLi,curLi.childNodes.length);
        const frag=afterRng.extractContents();
        if(!curLi.textContent.trim()&&!curLi.querySelector('br')) curLi.appendChild(document.createElement('br'));
        const newLi=document.createElement('li');
        newLi.appendChild(frag);
        if(!newLi.textContent.trim()&&!newLi.querySelector('br')) newLi.appendChild(document.createElement('br'));
        curLi.after(newLi);
        placeCaretAtStart(newLi);
        rtf.dispatchEvent(new Event('input',{bubbles:true}));
        return;
      }
    }
    if(e.key==='Backspace'&&sel&&sel.rangeCount&&sel.isCollapsed){
      const rng=sel.getRangeAt(0);
      const curLi=rng.startContainer.nodeType===1?rng.startContainer.closest('li'):rng.startContainer.parentElement?.closest('li');
      if(curLi&&rtf.contains(curLi)){
        const testRng=document.createRange();
        testRng.setStart(curLi,0);
        testRng.setEnd(rng.startContainer,rng.startOffset);
        if(testRng.toString().length===0){
          e.preventDefault();
          outdentRtfLi(curLi,rtf);
          return;
        }
      }
    }
  }else if(e.key===' '&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    const inp=e.target.closest?.('input[type="text"],textarea');
    if(inp&&typeof inp.selectionStart==='number'&&inp.selectionStart===inp.selectionEnd){
      const pos=inp.selectionStart, val=inp.value, before=val.slice(0,pos);
      if(/(?:^|\n)[ \t]*\*$/.test(before)){
        e.preventDefault();
        inp.value=val.slice(0,pos-1)+'• '+val.slice(pos);
        inp.selectionStart=inp.selectionEnd=pos+1;
        inp.dispatchEvent(new Event('input',{bubbles:true}));
        return;
      }
    }
  }
  if(e.key==='Enter'&&e.target.id==='inpCampaignName'){
    e.preventDefault();
    const btn=document.querySelector('[data-action="camp-new-save"],[data-action="camp-rename-save"]');
    if(btn) btn.click();
    return;
  }
  if(e.key==='Enter'&&e.target.id==='inpCampAddUser'){
    e.preventDefault();
    addCampaignAllowedUser(e.target.value);
    return;
  }
  if(e.key==='Enter'&&(e.target.dataset?.arZoneDraft||e.target.dataset?.arf?.endsWith(':customZones'))){
    e.preventDefault();
    const arId=e.target.dataset.arZoneDraft||e.target.dataset.arf.split(':')[0], ar=S.armors.find(a=>a.id===arId);
    if(ar){
      const parts=String(e.target.value||'').split(/[,;]+/).map(s=>s.trim()).filter(Boolean);
      if(parts.length){
        if(!Array.isArray(ar.extraZones)) ar.extraZones=[];
        if(!Array.isArray(ar.zones)) ar.zones=[];
        const hzNames=S.hitZones.map(z=>String(z.zone||'').trim()).filter(Boolean);
        parts.forEach(p=>{
          const hzMatch=hzNames.find(h=>h.toLowerCase()===p.toLowerCase());
          const canon=hzMatch||ar.extraZones.find(x=>x.toLowerCase()===p.toLowerCase())||p;
          if(!hzMatch&&!ar.extraZones.some(x=>x.toLowerCase()===canon.toLowerCase())) ar.extraZones.push(canon);
          if(!ar.zones.some(z=>z.toLowerCase()===canon.toLowerCase())) ar.zones.push(canon);
        });
        if(!UI.arZoneDrafts) UI.arZoneDrafts={};
        UI.arZoneDrafts[ar.id]='';
        delete ar.customZones;
        renderMain(); save();
        setTimeout(()=>$(`inpArCz_${ar.id}`)?.focus(),0);
      }
    }
    return;
  }
  if(e.target&&e.target.dataset?.iniCustom&&e.key==='Enter'){
    e.preventDefault();
    addCustomInitiativeEntry(getActiveInitiativeCampaignId());
    return;
  }
  if(e.target&&e.target.id==='pwlibNewSecNameInp'){
    if(e.key==='Enter'){
      e.preventDefault();
      createPwLibTargetSection();
      return;
    }
    if(e.key==='Escape'){
      e.preventDefault();
      e.stopPropagation();
      PWLIB.newSecOpen=false;
      PWLIB.newSecName='';
      PWLIB.newSecParentId='';
      PWLIB.newSecForKey='';
      refreshPwLibFooterDOM();
      return;
    }
  }
  if(e.target&&e.target.id&&e.target.id.startsWith('skNameInp_')&&(e.key==='Enter'||e.key==='Escape')){
    e.preventDefault();
    UI.editSkNameId=null;
    renderMain();
    updateCalcDOM();
    return;
  }
  if(e.key==='Escape'){
    if(CTX_MENU.open){closeCtxMenu();}
    else if(UI.openPwMenu){closePwDropdown();}
    else if(UI.modal){closeActiveModal();}
    else if(UI.mobileNavOpen){closeMobileNav();}
    else if(UI.campDrawerOpen){UI.campDrawerOpen=false;CLOUD.campAction='';syncBodyScrollLock();renderMain();}
    else if(UI.layoutEditMode){setLayoutEditMode(false);}
    else if(UI.invInspectId){UI.invInspectId='';renderMain();}
    else if(window.innerWidth<1280&&DOCK.open&&!UI.mapOpen){closeStudioDock();}
    else{
      const mk=['dice','livedice','ini','cnotes','fbadmin'].find(k=>{const s=getWinState(k);return Boolean(s?.open&&s?.maximized);});
      if(mk){toggleWinMaximize(mk);}
      else if(FBW.open){FBW.open=false;renderFbAdminWin();}
    }
  }
});
document.addEventListener('focusout',e=>{
  const inp=e.target;
  if(inp&&inp.dataset?.pwf?.endsWith(':name')){if(!enforceUniquePwName(inp))return;}
  flushPendingSave();
  if(inp&&inp.dataset?.pwSkcnt){
    const [kind,id]=inp.dataset.pwSkcnt.split(':'),it=findPwItem(kind,id);
    if(it){
      const clean=String(inp.value||'').replace(/\D/g,'').replace(/^0+/,'');
      const finalVal=clean||'1';
      if(inp.value!==finalVal) inp.value=finalVal;
      if(it.bldSkCnt!==finalVal){it.bldSkCnt=finalVal;save();}
      updatePwBuilderChipDOM(kind,id);
    }
    return;
  }
  if(inp&&inp.dataset?.pwSitcnt){
    const [kind,id]=inp.dataset.pwSitcnt.split(':'),it=findPwItem(kind,id);
    if(it){
      const clean=String(inp.value||'').replace(/\D/g,'').replace(/^0+/,'');
      const finalVal=clean||'1';
      if(inp.value!==finalVal) inp.value=finalVal;
      if(it.bldSitCnt!==finalVal){it.bldSitCnt=finalVal;save();}
      updatePwBuilderChipDOM(kind,id);
    }
    return;
  }
  if(inp&&inp.id&&inp.id.startsWith('skNameInp_')){
    const sid=inp.id.slice(10);
    if(UI.editSkNameId===sid){
      const rel=e.relatedTarget;
      if(rel&&rel.closest?.(`[data-action="toggle-sk-edit"][data-id="${sid}"]`)) return;
      UI.editSkNameId=null;
      renderMain();
      updateCalcDOM();
    }
  }
});
function handleExitFlush(){
  flushPendingSave(false);
  flushThemePrefsSync();
  flushAccountPresence(true);
  if(!CLOUD.viewingRemote&&UI.sheetLoaded&&!UI.inLobby&&canWriteCurrentSheetToCloud()){
    if(CLOUD_SYNC.dirty||CLOUD_SYNC.debounceTimer!==null||CLOUD_SYNC.status==='error'){
      flushCloudSyncNow({silent:true,keepalive:true});
    }
  }
}
window.addEventListener('pagehide',handleExitFlush);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')handleExitFlush();});
window.addEventListener('online',()=>{
  updateCloudSyncStatusDOM();
  if(!CLOUD.viewingRemote&&UI.sheetLoaded&&!UI.inLobby&&canWriteCurrentSheetToCloud()){
    if(CLOUD_SYNC.dirty||CLOUD_SYNC.status==='error'||CLOUD_SYNC.retryTimer!==null||CLOUD_SYNC.debounceTimer!==null){
      CLOUD_SYNC.retryStep=0;
      flushCloudSyncNow({silent:true,force:true});
    }
  }
});
window.addEventListener('offline',()=>{updateCloudSyncStatusDOM();});
function reapplyAllWinFrames(){
  if(D.open&&$('diceMount')) applyWinFrame('dice',$('diceMount'),$('diceBackdrop'),WIN_DEFAULTS.dice.dockClass);
  if(CN.open&&$('notesMount')) applyWinFrame('cnotes',$('notesMount'),$('notesBackdrop'),WIN_DEFAULTS.cnotes.dockClass);
  if(LD.open&&$('liveDiceMount')) applyWinFrame('livedice',$('liveDiceMount'),$('liveDiceBackdrop'),WIN_DEFAULTS.livedice.dockClass);
  if(INI.open&&$('iniMount')) applyWinFrame('ini',$('iniMount'),$('iniBackdrop'),WIN_DEFAULTS.ini.dockClass);
  if(FBW.open&&$('fbAdminMount')) applyWinFrame('fbadmin',$('fbAdminMount'),$('fbAdminBackdrop'),WIN_DEFAULTS.fbadmin.dockClass);
}
let lastMobileLayout=isMobileLayout(), lastTab1Phone=isTab1PhoneDefault(), lastMdLayout=window.innerWidth>=768, lastLgLayout=window.innerWidth>=1024, lastXlLayout=window.innerWidth>=1280, resizeTimer=null;
function handleViewportChange(){
  if(CTX_MENU.open) closeCtxMenu();
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(()=>{
    const nowMob=isMobileLayout(), nowTab1Phone=isTab1PhoneDefault(), nowMd=window.innerWidth>=768, nowLg=window.innerWidth>=1024, nowXl=window.innerWidth>=1280;
    const mobChanged=(nowMob!==lastMobileLayout);
    const bpChanged=mobChanged||(nowTab1Phone!==lastTab1Phone)||(nowMd!==lastMdLayout)||(nowLg!==lastLgLayout)||(nowXl!==lastXlLayout);
    if(bpChanged){
      lastMobileLayout=nowMob; lastTab1Phone=nowTab1Phone; lastMdLayout=nowMd; lastLgLayout=nowLg; lastXlLayout=nowXl;
      renderHeader();
      if(D.open) renderDice();
      if(CN.open) renderCampNotes();
      if(LD.open) renderLiveDice();
      if(INI.open) renderInitiativeWindow();
      if(FBW.open) renderFbAdminWin();
      renderStudioDock();
      if(UI.modal==='adminPanel') renderModal();
      if(UI.inLobby) updateInitiativeUI();
      if(!UI.inLobby&&(S.activeTab==='attributes'||(mobChanged&&S.activeTab==='skills'))) renderMain();
    }else{
      reapplyAllWinFrames();
      renderStudioDock();
    }
    if(UI.openPwMenu) repositionOpenPwMenus();
    syncBodyScrollLock();
    hideTooltip();
  },140);
}
window.addEventListener('resize',handleViewportChange);
window.addEventListener('orientationchange',handleViewportChange);
try{
  const mobMq=window.matchMedia('(max-width: 767px), ((max-height: 540px) and (pointer: coarse))');
  if(mobMq.addEventListener) mobMq.addEventListener('change',handleViewportChange);
  else if(mobMq.addListener) mobMq.addListener(handleViewportChange);
}catch(_){}
window.addEventListener('scroll',e=>{
  if(!CTX_MENU.open||isMobileLayout()) return;
  if(e.target&&e.target!==document&&e.target!==window&&e.target.closest?.('.ctx-menu')) return;
  const panel=$('ctxMenuPanel');
  if(!panel||panel.dataset.ctxMode!=='popover') return;
  const anchor=CTX_MENU.anchorEl;
  if(!anchor||!anchor.isConnected){closeCtxMenu();return;}
  const ar=anchor.getBoundingClientRect();
  if(ar.bottom<0||ar.top>window.innerHeight||ar.right<0||ar.left>window.innerWidth){
    closeCtxMenu();
  }else{
    positionFloatingMenu(panel,anchor,CTX_MENU.opts||{});
  }
},{passive:true,capture:true});
document.addEventListener('touchstart',e=>{
  const btn=e.target?.closest?.('[data-action="rtf-cmd"]');
  const tb=e.target?.closest?.('[data-rtf-toolbar]');
  if(btn||tb){
    saveEffRangeIfActive();
    clearTimeout(RTF_STATE.rtfBlurTimer);
    RTF_STATE.rtfToolbarTouchUntil=Date.now()+600;
    const wrap=(btn||tb).closest('.rtf-wrap');
    if(wrap) wrap.classList.add('rtf-focused');
    if(btn&&e.touches&&e.touches.length===1){
      const t=e.touches[0];
      RTF_STATE.rtfTouchTap={btn,x:t.clientX,y:t.clientY,ts:Date.now()};
      e.preventDefault();
    }
  }else if(e.target?.closest?.('[data-action="ins-token"]')){
    saveEffRangeIfActive();
  }else if(!e.target?.closest?.('.rtf-wrap')){
    RTF_STATE.rtfToolbarTouchUntil=0;
  }
},{passive:false,capture:true});
document.addEventListener('touchend',e=>{
  if(!RTF_STATE.rtfTouchTap) return;
  const tap=RTF_STATE.rtfTouchTap;
  RTF_STATE.rtfTouchTap=null;
  const t=e.changedTouches&&e.changedTouches[0];
  const moved=t?Math.hypot(t.clientX-tap.x,t.clientY-tap.y):0;
  if(moved<18&&tap.btn.isConnected&&Date.now()-tap.ts<1200){
    RTF_STATE.lastRtfTouchCmdAt=Date.now();
    RTF_STATE.rtfToolbarTouchUntil=Date.now()+600;
    applyRtfCommand(tap.btn.dataset.cmd,'',tap.btn);
  }
},{passive:true,capture:true});
document.addEventListener('touchcancel',()=>{RTF_STATE.rtfTouchTap=null;},{passive:true,capture:true});
document.addEventListener('pointerdown',e=>{
  const tb=e.target?.closest?.('[data-rtf-toolbar]');
  if(tb){
    saveEffRangeIfActive();
    clearTimeout(RTF_STATE.rtfBlurTimer);
    RTF_STATE.rtfToolbarTouchUntil=Date.now()+600;
    tb.closest('.rtf-wrap')?.classList.add('rtf-focused');
  }else if(e.target?.closest?.('[data-action="ins-token"]')){
    saveEffRangeIfActive();
  }else if(!e.target?.closest?.('.rtf-wrap')){
    RTF_STATE.rtfToolbarTouchUntil=0;
  }
},{capture:true});
document.addEventListener('focusin',e=>{
  const box=e.target?.closest?.('.rtf-box');
  if(box){
    if(box.getAttribute('contenteditable')==='true'){
      RTF_STATE.lastActiveRtfEl=box;
      syncPwFieldCursorState(box,null);
      saveEffRangeIfActive();
    }
    const wrap=box.closest('.rtf-wrap');
    if(wrap){
      clearTimeout(RTF_STATE.rtfBlurTimer);
      document.querySelectorAll('.rtf-wrap.rtf-focused').forEach(w=>{if(w!==wrap)w.classList.remove('rtf-focused');});
      wrap.classList.add('rtf-focused');
    }
  }else if(e.target?.closest?.('.rtf-wrap [data-rtf-toolbar]')){
    clearTimeout(RTF_STATE.rtfBlurTimer);
  }
});
document.addEventListener('focusout',e=>{
  if(e.target?.dataset?.dashGrpTitle){
    const gid=String(e.target.dataset.dashGrpTitle||'').trim();
    if(UI.dashGrpEditId===gid){
      renameDashboardGroup(gid, e.target.value);
      UI.dashGrpEditId='';
      renderMain();
    }
    return;
  }
  const wrap=e.target?.closest?.('.rtf-wrap');
  if(!wrap) return;
  const rel=e.relatedTarget;
  if(rel&&wrap.contains(rel)&&rel.closest?.('.rtf-box,[data-rtf-toolbar]')) return;
  clearTimeout(RTF_STATE.rtfBlurTimer);
  const delay=Math.max(240,RTF_STATE.rtfToolbarTouchUntil-Date.now()+60);
  RTF_STATE.rtfBlurTimer=setTimeout(()=>{
    const ae=document.activeElement;
    if(Date.now()<RTF_STATE.rtfToolbarTouchUntil&&(!ae||ae===document.body||wrap.contains(ae))) return;
    if(!ae||!wrap.contains(ae)||!ae.closest?.('.rtf-box,[data-rtf-toolbar]')) wrap.classList.remove('rtf-focused');
  },delay);
});

registerHooks({
  applySheetReadOnlyLock,
  hideTooltip,
  renderMain,
  updateLobbyLiveDiceDOM,
  canWriteCurrentSheetToCloud,
  scheduleCloudSync,
  syncCloudRegistry,
  publishCharLobbyChange,
  calcAutoSkCost,
  getBstAuto,
  getAllParsedEffectChips,
  getAllLibraryPacks,
  renderHeader,
  renderDice,
  renderModal,
  syncDiceFromSheet,
  getActiveDiceCampaignId,
  calcThreshold,
  exitLobbyNeutralDice,
  renderAll,
  renderCampNotes,
  renderFbAdminWin,
  renderLiveDice,
  renderInitiativeWindow,
  afterDeploy(info){
    if(info){
      if(info.autoRollAfter==='all'){
        D.pwCostAlreadySpent=true; D.autoSpendPwCost=false;
        renderAll();
        executeAllPowerTests();
        return;
      }
      if(info.autoRollAfter==='dual'){
        D.pwCostAlreadySpent=true; D.autoSpendPwCost=false;
        renderAll();
        executeDualWieldBothRolls();
        return;
      }
      if(info.autoRollAfter==='single'){
        D.pwCostAlreadySpent=true; D.autoSpendPwCost=false;
        renderAll();
        executeDiceRoll();
        return;
      }
      openPowerRoll(info.kind, info.id, { skipAutoSpend: true, rollIdx: info.rollIdx || 0 });
    }
    renderAll();
  },
  onPwMode(prev, next){ if(next==='edit') notePwBaseline(); if(prev==='edit'&&next==='view') flushPwEditLog(); },
  renderFxPrompt,
  updateInitiativeUI,
  handleInitiativeLiveEvent,
  buildTokBarInnerHtml,
  syncLiveCalculations,
  updatePwDynPreviewDOM,
  renderDuelBanner,
  initCombatFromRoll,
  initCombatFromDualWieldRoll,
  resetCombatState,
  renderCombatDamageBox,
  handleCombatLiveEvent,
  tickRestEvents: (kind) => tickSheet(kind, S, { forceRest: true }),
  syncLinkedAmmoDOM,
  refreshGmEnemiesGridDOM,
  invalidateModsCache,
  noteRollStats,
  noteDamageDealt,
  noteDamageTaken,
  noteCharRest,
  syncOwnCharToInitiative,
  broadcastSheetResources: (sheet, opts) => broadcastSheetResources(sheet || S, opts || { force: true }),
  getCloudEndpoint,
  sendLiveBroadcast,
  syncSheetRoom,
  stopSheetRoom,
  onSheetRoomEvent,
  onSheetEdited,
  sheetRoomIsActive,
  isWgDragging,
  renderStudioDock,
  syncDockOnToolOpen,
  syncDockOnToolClose,
  getActiveInitiativeCampaignId,
  getCampaignInitiative,
  ensureLobbyNeutralDiceOnOpen,
  isLobbyNeutralDice,
  onPossibleSessionExpired: () => verifySessionBeforeExpire(),
  onSessionExpired: () => clearClientCloudSession({ clearStorage: true, expired: true })
});
syncBetaDocumentTitle();
startAccountPresence();
hydrateWinPrefs();
load();
import('./map-chat.js').then((m) => { if (!hooks.onDiceRoll) hooks.onDiceRoll = (raw) => m.publishDiceChat(raw); });
document.addEventListener('scherbensturm:rerender-lobby',()=>{ if(UI.inLobby) renderMain(); });
const params=new URLSearchParams(window.location.search);
const reqCharId=(params.get('char')||'').trim();
const reqViewOnly=params.get('view')==='1';
const reqNotes=params.get('notes')==='1';
const forceSheet=params.get('sheet')==='1';
const forceLobby=params.get('lobby')==='1';
const forceMap=params.get('karte')==='1';
const forceEditor=params.get('editor')==='1';
const reqCamp=(params.get('camp')||'').trim();
const reqWin=(params.get('win')||'').trim().toLowerCase();
const reqModal=(params.get('modal')||'').trim().toLowerCase();
const reqUser=(params.get('user')||'').trim();
const reqMine=params.get('mine')==='1';
const reqNewChar=params.get('newchar')==='1';
const reqNewTpl=params.get('newtpl')==='1';
const reqTplCamp=(params.get('tplcamp')||'').trim();
const reqTemplates=params.get('templates')==='1';
const reqGmEnemies=params.get('gmenemies')==='1';
const reqPubNotes=params.get('pubnotes')==='1';

function bootMapModule(isEditor){
  UI.mapOpen=true; UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=false; UI.modal=null;
  document.body.classList.add('map-mode');
  setPageFavicon('map');
  applySessionTheme({allowSheetFallback:false,forSheet:false});
  applyTheme();
  import('./map.js').then((m)=>m.bootMap(params)).catch((err)=>{
    console.error('[map] Laden fehlgeschlagen:',err);
    toast(isEditor?'Editor konnte nicht geladen werden.':'Karte konnte nicht geladen werden.');
    const ma=$('mapApp');
    if(!ma){
      const div=document.createElement('div');
      div.id='mapApp';
      div.className=isEditor?'map-app map-editor':'map-app';
      document.body.appendChild(div);
      div.innerHTML=`<div class="map-empty"><h2>${isEditor?'Editor':'Karte'} konnte nicht geladen werden</h2><p class="map-note">Bitte prüfe deine Verbindung oder lade die Seite neu.</p><div class="map-list"><button type="button" class="btn btn-pri" data-action="reload-page">Erneut versuchen</button><a class="btn" href="?lobby=1">Zur Lobby</a></div></div>`;
    }else if(!$('mapStage')&&/Lade (?:Karte|Editor)/i.test(ma.textContent||'')){
      ma.innerHTML=`<div class="map-empty"><h2>${isEditor?'Editor':'Karte'} konnte nicht geladen werden</h2><p class="map-note">Bitte prüfe deine Verbindung oder lade die Seite neu.</p><div class="map-list"><button type="button" class="btn btn-pri" data-action="reload-page">Erneut versuchen</button><a class="btn" href="?lobby=1">Zur Lobby</a></div></div>`;
    }
  });
}

let pendingBootIntent = forceEditor ? null : {
  forceMap, reqCharId, reqViewOnly, reqNotes, forceSheet, forceLobby,
  reqCamp, reqWin, reqModal, reqUser, reqMine, reqNewChar, reqNewTpl,
  reqTplCamp, reqTemplates, reqGmEnemies, reqPubNotes
};

function applyPostBootUrlIntents(intent){
  if(!intent) return;
  if(intent.reqCamp){
    setActiveCampaign(intent.reqCamp);
  }
  if(intent.reqWin==='dice'){
    openDockTool('dice');
  }else if(intent.reqWin==='livedice'){
    openDockTool('livedice');
  }else if(intent.reqWin==='ini'){
    openDockTool('ini');
  }
  if(intent.reqModal==='admin'){
    openAdminPanel();
  }else if(intent.reqModal==='profile'){
    const targetUser=intent.reqUser||CLOUD.currentUser||'';
    if(targetUser) openUserProfile(targetUser);
  }else if(intent.reqModal==='settings'){
    S.appearance.editScope=UI.inLobby?'lobby':S.activeTab;
    UI.modal='settings'; UI.confirmNew=false; syncPalDraftFromSlot(); applyTheme(); renderModal();
  }else if(intent.reqModal==='info'||intent.reqModal==='wiki'){
    UI.modal='info'; renderModal(false,true); ensureWikiLoaded(false);
  }else if(intent.reqModal==='patchnotes'){
    if(CLOUD.currentUser||CLOUD.isAdmin){ UI.modal='notifs'; UI.notifsTab='patchnotes'; renderModal(); fetchPatchnotes(false); }
  }else if(intent.reqModal==='privacy'){
    UI.modal='privacy'; renderModal(false,true);
  }else if(intent.reqModal==='feedback'){
    UI.modal='feedback'; FEEDBACK.activeTab=CLOUD.isAdmin?'admin':'write'; renderModal(); fetchFeedback(true);
  }else if(intent.reqModal==='notifs'){
    if(CLOUD.currentUser||CLOUD.isAdmin){ UI.modal='notifs'; renderModal(); refreshUserNotificationsBg(true); }
  }
}

async function startAuthenticatedSession({ usePendingIntent = true } = {}){
  if(!CLOUD.currentUser||CLOUD.mustChangePassword) return;
  const intent=(usePendingIntent&&pendingBootIntent)?pendingBootIntent:null;
  if(usePendingIntent) pendingBootIntent=null;
  resetRegistrySyncCooldown();
  initLiveDiceChannel();
  if(intent?.forceMap){
    bootMapModule(false);
    return;
  }
  refreshUserNotificationsBg(false);
  fetchCustomIcons(false);
  fetchTokenMarkers(false);
  if(intent?.reqCharId){
    UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null;
    exitLobbyNeutralDice();
    applySessionTheme({allowSheetFallback:true});
    applyTheme();
    renderAll(false);
    loadCloudCharacter(intent.reqCharId,intent.reqViewOnly,!intent.reqViewOnly).then((ok)=>{
      if(!ok&&S.charId!==intent.reqCharId){
        toast('⚠️ Der angeforderte Charakterbogen konnte nicht vom Server geladen werden.');
        return;
      }
      if(ok&&intent.reqNotes&&!UI.inLobby&&!UI.inHome&&UI.sheetLoaded&&S.charId===intent.reqCharId){
        const pubPg=(S.campaignNotes||[]).find(n=>n&&n.isPublic);
        if(pubPg) S.activeCampNoteId=pubPg.id;
        else if(S.campaignNotes?.[0]) S.activeCampNoteId=S.campaignNotes[0].id;
        openDockTool('cnotes');
      }
    });
    fetchLobbyList(true);
  }else if(intent?.forceSheet&&!intent?.forceLobby){
    UI.inLobby=false; UI.inHome=false; UI.sheetLoaded=true; UI.modal=null;
    exitLobbyNeutralDice();
    applySessionTheme({allowSheetFallback:true});
    applyTheme();
    renderAll(false);
    fetchLobbyList(true);
  }else if(intent?.forceLobby){
    UI.inLobby=true; UI.inHome=false; UI.sheetLoaded=false; UI.modal=null;
    if(intent.reqCamp) setActiveCampaign(intent.reqCamp);
    if(intent.reqMine&&CLOUD.currentUser) CLOUD.filterMine=true;
    if(intent.reqNewChar&&CLOUD.currentUser) CLOUD.newCharOpen=true;
    if(intent.reqTemplates){CLOUD.templatesOpen=true;UI.lobbyTab='npcs';UI.npcSubScope='library';}
    if(intent.reqGmEnemies){CLOUD.gmEnemiesOpen=true;UI.lobbyTab='npcs';UI.npcSubScope='camp';}
    if(intent.reqPubNotes){CLOUD.publicNotesOpen=true;UI.lobbyTab='notes';}
    if(intent.reqNewTpl){
      CLOUD.newTemplateOpen=true;
      UI.lobbyTab='npcs';
      if(intent.reqTplCamp){ CLOUD.newTemplateAsEnemyCampId=intent.reqTplCamp; CLOUD.gmEnemiesOpen=true; UI.npcSubScope='camp'; }
      else { CLOUD.newTemplateAsEnemyCampId=''; CLOUD.templatesOpen=true; UI.npcSubScope='library'; }
    }
    applySessionTheme({allowSheetFallback:false});
    applyTheme();
    resetDiceToLobbyNeutral();
    renderAll(false);
    applyPostBootUrlIntents(intent);
    await syncCloudRegistry(false,{force:true});
    fetchLobbyList(true).then(()=>{
      if(intent.reqCamp){
        setActiveCampaign(intent.reqCamp);
        if(UI.inLobby) renderMain();
      }
      if(intent.reqModal==='profile'){
        const targetUser=intent.reqUser||CLOUD.currentUser||'';
        if(targetUser&&UI.modal!=='userProfile') openUserProfile(targetUser);
      }
    });
  }else{
    UI.inHome=true; UI.inLobby=false; UI.sheetLoaded=false; UI.modal=null;
    applySessionTheme({allowSheetFallback:false});
    applyTheme();
    if((intent?.reqModal==='stats'||intent?.reqModal==='settings')&&CLOUD.currentUser){ S.appearance.editScope='lobby'; UI.modal='settings'; syncPalDraftFromSlot(); }
    renderAll(false);
    await syncCloudRegistry(false,{force:true});
    fetchLobbyList(true).then(()=>{ if(UI.inHome) renderMain(); });
    if(intent?.reqModal==='admin'&&CLOUD.isAdmin) openAdminPanel();
  }
}

if(forceEditor){
  bootMapModule(true);
}else{
  UI.inHome=true; UI.inLobby=false; UI.sheetLoaded=false; UI.mapOpen=false; UI.modal=null;
  applySessionTheme({allowSheetFallback:false});
  applyTheme();
  renderAll(false);
  fetchAuthSession().then(async ()=>{
    if(!CLOUD.currentUser){
      resetCloudRuntimeState();
      UI.inHome=true; UI.inLobby=false; UI.sheetLoaded=false; UI.mapOpen=false; UI.modal=null;
      D.open=false; LD.open=false; INI.open=false; CN.open=false; DOCK.open=false;
      document.body.classList.remove('map-mode');
      applySessionTheme({allowSheetFallback:false});
      applyTheme();
      renderAll(false);
      return;
    }
    if(CLOUD.mustChangePassword===true){
      UI.inHome=true; UI.inLobby=false; UI.sheetLoaded=false; UI.mapOpen=false;
      UI.forcePwError='';
      UI.modal='forcePasswordChange';
      applySessionTheme({allowSheetFallback:false});
      applyTheme();
      renderAll(false);
      renderModal(false,true);
      return;
    }
    await startAuthenticatedSession({ usePendingIntent: true });
  });
}

const WIN_CFG={
  cnotes:{m:'notesMount',b:'notesBackdrop',c:WIN_DEFAULTS.cnotes.dockClass,r:()=>renderCampNotes()},
  livedice:{m:'liveDiceMount',b:'liveDiceBackdrop',c:WIN_DEFAULTS.livedice.dockClass,r:()=>renderLiveDice()},
  ini:{m:'iniMount',b:'iniBackdrop',c:WIN_DEFAULTS.ini.dockClass,r:()=>renderInitiativeWindow()},
  dice:{m:'diceMount',b:'diceBackdrop',c:WIN_DEFAULTS.dice.dockClass,r:()=>renderDice()},
  fbadmin:{m:'fbAdminMount',b:'fbAdminBackdrop',c:WIN_DEFAULTS.fbadmin.dockClass,r:()=>renderFbAdminWin()}
};
let winAct=null, lobbyDiceResize=null, dockResize=null, lastWinMaxToggleTs=0, lastTouchHdrTap=null;
function toggleWinMaximize(k){
  if(isMobileLayout()) return;
  const cfg=WIN_CFG[k], mount=$(cfg?.m), st=getWinState(k);
  if(!cfg||!mount||!st||!st.open) return;
  const now=performance.now();
  if(now-lastWinMaxToggleTs<120) return;
  lastWinMaxToggleTs=now;
  const fromRect=mount.getBoundingClientRect();
  cancelWinAnim(k);
  st.maximized=!st.maximized;
  bringWinToFront(k);
  cfg.r?.();
  animateWinTransition(k,mount,fromRect,{
    onViewportChanged:()=>applyWinFrame(k,mount,$(cfg.b),cfg.c)
  });
}
document.addEventListener('dblclick',e=>{
  if(isMobileLayout()) return;
  if(e.target.closest('[data-dock-resize]')){
    e.preventDefault();
    DOCK.width=STUDIO_DOCK_DEFAULT_W;
    saveDockPrefs();
    renderStudioDock();
    return;
  }
  const dEl=e.target.closest('[data-win-drag]');
  if(!dEl||e.target.closest('button,input,select,textarea,a,[contenteditable="true"],[data-action]')) return;
  const k=dEl.dataset.winDrag;
  if(!WIN_CFG[k]||isToolDockedInStudio(k)) return;
  e.preventDefault();
  lastTouchHdrTap=null;
  toggleWinMaximize(k);
});
document.addEventListener('pointerdown',e=>{
  const ldBar=e.target.closest('[data-lobby-dice-resize]');
  if(ldBar){
    if(e.target.closest('button')) return;
    const box=ldBar.closest('#lobbyLiveDiceMount')?.querySelector('[data-lobby-dice-body]')||ldBar.parentElement?.querySelector('[data-lobby-dice-body]');
    if(!box) return;
    e.preventDefault();
    const rect=box.getBoundingClientRect();
    const startH=Math.max(180,Math.min(1200,Math.round(rect.height)||toInt(CLOUD.lobbyDiceH,340)));
    const lbl=ldBar.querySelector('[data-lobby-dice-h-lbl]');
    lobbyDiceResize={box,lbl,startClientY:e.clientY,startH,curH:startH};
    try{ldBar.setPointerCapture?.(e.pointerId);}catch(err){}
    return;
  }
  if(isMobileLayout()) return;
  const drEl=e.target.closest('[data-dock-resize]');
  if(drEl&&DOCK.open&&!UI.mapOpen){
    const dockEl=$('studioDock');
    if(!dockEl) return;
    e.preventDefault();
    const startW=Math.round(dockEl.getBoundingClientRect().width)||DOCK.width;
    dockResize={startX:e.clientX,startW,curW:startW};
    document.body.classList.add('st-dock-resizing');
    try{drEl.setPointerCapture?.(e.pointerId);}catch(err){}
    return;
  }
  const rEl=e.target.closest('[data-win-resize],[data-win-resize-w]');
  if(rEl){
    try{if(e.pointerId!==undefined)rEl.setPointerCapture(e.pointerId);}catch(err){}
    const k=rEl.dataset.winResize||rEl.dataset.winResizeW, onlyW=Boolean(rEl.dataset.winResizeW), cfg=WIN_CFG[k], mount=$(cfg?.m);
    if(!mount) return;
    e.preventDefault();
    const st=getWinState(k);
    if(st.maximized) st.maximized=false;
    cancelWinAnim(k);
    const rect=mount.getBoundingClientRect();
    const isDock=Boolean(st.docked&&window.innerWidth>=1280&&!UI.inLobby&&!st.floating);
    bringWinToFront(k);
    const startX=rect.left, startY=rect.top, startW=rect.width, startH=rect.height;
    winAct={mode:onlyW?'rw':'rwh',k,cfg,mount,st,isDock,dirty:false,startClientX:e.clientX,startClientY:e.clientY,startX,startY,startW,startH};
    return;
  }
  const dEl=e.target.closest('[data-win-drag]');
  if(!dEl||e.target.closest('button,input,select,textarea,a,[contenteditable="true"],[data-action]')) return;
  const k=dEl.dataset.winDrag, cfg=WIN_CFG[k], mount=$(cfg?.m);
  if(!mount) return;
  e.preventDefault();
  const st=getWinState(k), rect=mount.getBoundingClientRect();
  bringWinToFront(k);
  const fromDocked=isToolDockedInStudio(k);
  winAct={mode:'drag',k,cfg,mount,st,dirty:false,fromDocked,detached:Boolean(st.floating&&!st.maximized&&!fromDocked),wasMaximized:Boolean(st.maximized),pointerType:e.pointerType||'mouse',startClientX:e.clientX,startClientY:e.clientY,startX:rect.left,startY:rect.top,startW:rect.width,startH:rect.height,ox:e.clientX-rect.left,oy:e.clientY-rect.top};
});
document.addEventListener('pointermove',e=>{
  if(lobbyDiceResize){
    const dy=e.clientY-lobbyDiceResize.startClientY;
    const nextH=Math.max(180,Math.min(1200,Math.round(lobbyDiceResize.startH+dy)));
    lobbyDiceResize.curH=nextH;
    lobbyDiceResize.box.style.height=nextH+'px';
    if(lobbyDiceResize.lbl) lobbyDiceResize.lbl.textContent=nextH+' px';
    return;
  }
  if(dockResize){
    const dockEl=$('studioDock');
    const nextW=clampDockWidth(Math.round(dockResize.startW-(e.clientX-dockResize.startX)),getMaxStudioDockWidth());
    dockResize.curW=nextW;
    if(dockEl) dockEl.style.setProperty('--dock-w',nextW+'px');
    return;
  }
  if(!winAct) return;
  const {mode,k,cfg,mount,st}=winAct;
  const vw=window.innerWidth, vh=window.innerHeight;
  if(mode==='drag'){
    const movedDist=Math.hypot(e.clientX-winAct.startClientX,e.clientY-winAct.startClientY);
    if(!winAct.dirty&&movedDist<(winAct.fromDocked?8:4)) return;
    cancelWinAnim(k);
    if(winAct.wasMaximized){
      const defCfg=WIN_DEFAULTS[k]||WIN_DEFAULTS.dice;
      const isIniCompact=Boolean(k==='ini'&&st.compact);
      const minW=isIniCompact?260:320;
      const minH=isIniCompact?200:280;
      const restW=Math.max(minW,Math.min(vw-24,st.w>=(isIniCompact?240:280)?st.w:(isIniCompact?340:defCfg.w)));
      const restH=Math.max(minH,Math.min(vh-24,st.h>0?st.h:(isIniCompact?Math.min(460,vh-120):Math.min(720,vh-80))));
      const ratioX=Math.max(0.12,Math.min(0.88,(e.clientX-winAct.startX)/Math.max(1,winAct.startW)));
      const nextX=Math.max(8,Math.min(vw-120,Math.round(e.clientX-restW*ratioX)));
      const nextY=Math.max(8,Math.min(vh-60,Math.round(e.clientY-Math.min(28,Math.max(10,winAct.oy)))));
      st.maximized=false;
      st.floating=true;
      st.docked=false;
      st.w=restW;
      st.h=restH;
      st.x=nextX;
      st.y=nextY;
      winAct.ox=e.clientX-nextX;
      winAct.oy=e.clientY-nextY;
      winAct.wasMaximized=false;
      winAct.detached=true;
      applyWinFrame(k,mount,$(cfg.b),cfg.c);
    }else if(!winAct.detached){
      const defCfg=WIN_DEFAULTS[k]||WIN_DEFAULTS.dice;
      const w=winAct.fromDocked?Math.max(320,Math.min(vw-24,defCfg.w||Math.round(winAct.startW))):Math.round(winAct.startW);
      const h=winAct.fromDocked?Math.max(280,Math.min(vh-80,Math.round(winAct.startH))):Math.round(winAct.startH);
      const nextX=Math.max(8,Math.min(vw-120,Math.round(winAct.fromDocked?(e.clientX-Math.min(w-40,Math.max(40,winAct.ox))):winAct.startX)));
      const nextY=Math.max(8,Math.min(vh-60,Math.round(winAct.fromDocked?(e.clientY-Math.min(28,Math.max(10,winAct.oy))):winAct.startY)));
      if(winAct.fromDocked){ DOCK.open=false; winAct.ox=e.clientX-nextX; winAct.oy=e.clientY-nextY; winAct.fromDocked=false; }
      st.w=w; st.h=h; st.x=nextX; st.y=nextY;
      st.floating=true; st.docked=false; st.maximized=false;
      winAct.detached=true;
      applyWinFrame(k,mount,$(cfg.b),cfg.c);
      renderStudioDock();
    }
    st.x=Math.max(8,Math.min(vw-120,Math.round(e.clientX-winAct.ox)));
    st.y=Math.max(8,Math.min(vh-60,Math.round(e.clientY-winAct.oy)));
    mount.style.left=st.x+'px'; mount.style.top=st.y+'px';
    winAct.dirty=true;
  }else if(mode==='rw'){
    const dx=e.clientX-winAct.startClientX;
    if(Math.abs(dx)<1&&!winAct.dirty) return;
    const minW=(k==='ini'&&st.compact)?260:320;
    if(st.floating){
      const rightEdge=winAct.startX+winAct.startW;
      const newW=Math.max(minW,Math.min(rightEdge-12,winAct.startW-dx));
      const newX=rightEdge-newW;
      st.w=Math.round(newW);
      st.x=Math.round(newX);
      if(st.y===null) st.y=Math.round(winAct.startY);
      if(!st.h) st.h=Math.round(winAct.startH);
      mount.style.width=st.w+'px';
      mount.style.left=st.x+'px';
    }else if(winAct.isDock){
      const layoutW=Math.min(vw,1600)-84;
      const maxDockW=Math.max(360,Math.min(Math.round(layoutW*0.48),layoutW-560));
      st.w=Math.max(320,Math.min(maxDockW,Math.round(winAct.startW-dx)));
      mount.style.width=st.w+'px';
    }else{
      const maxDw=Math.max(320,vw-32);
      st.w=Math.max(320,Math.min(maxDw,Math.round(winAct.startW-dx*2)));
      mount.style.width=st.w+'px';
    }
    winAct.dirty=true;
  }else{
    const dx=e.clientX-winAct.startClientX, dy=e.clientY-winAct.startClientY;
    if(Math.abs(dx)<1&&Math.abs(dy)<1&&!winAct.dirty) return;
    const minW=(k==='ini'&&st.compact)?260:320;
    const minH=(k==='ini'&&st.compact)?200:280;
    if(st.floating){
      const maxW=Math.max(minW,vw-winAct.startX-12);
      const maxH=Math.max(minH,vh-winAct.startY-12);
      st.w=Math.max(minW,Math.min(maxW,Math.round(winAct.startW+dx)));
      st.h=Math.max(minH,Math.min(maxH,Math.round(winAct.startH+dy)));
      if(st.x===null) st.x=Math.round(winAct.startX);
      if(st.y===null) st.y=Math.round(winAct.startY);
      mount.style.width=st.w+'px';
      mount.style.height=st.h+'px';
      mount.style.maxHeight=st.h+'px';
    }else if(winAct.isDock){
      const layoutW=Math.min(vw,1600)-84;
      const maxDockW=Math.max(360,Math.min(Math.round(layoutW*0.48),layoutW-560));
      const maxDockH=Math.max(280,vh-112);
      st.w=Math.max(320,Math.min(maxDockW,Math.round(winAct.startW+dx)));
      st.h=Math.max(280,Math.min(maxDockH,Math.round(winAct.startH+dy)));
      mount.style.width=st.w+'px';
      mount.style.height=st.h+'px';
      mount.style.maxHeight=maxDockH+'px';
    }else{
      const maxDw=Math.max(320,vw-32);
      const topOff=vh<640?12:80, botOff=vh<640?12:24;
      const maxDh=Math.max(280,vh-topOff-botOff);
      st.w=Math.max(320,Math.min(maxDw,Math.round(winAct.startW+dx*2)));
      st.h=Math.max(280,Math.min(maxDh,Math.round(winAct.startH+dy)));
      mount.style.width=st.w+'px';
      mount.style.bottom='auto';
      mount.style.height=st.h+'px';
      mount.style.maxHeight=maxDh+'px';
    }
    winAct.dirty=true;
  }
});
const finishPointerOps=(isCancel=false)=>{
  if(dockResize){
    DOCK.width=clampDockWidth(dockResize.curW,getMaxStudioDockWidth());
    dockResize=null;
    document.body.classList.remove('st-dock-resizing');
    saveDockPrefs();
    renderStudioDock();
  }
  if(lobbyDiceResize){
    const finalH=Math.max(180,Math.min(1200,Math.round(lobbyDiceResize.curH)));
    lobbyDiceResize=null;
    CLOUD.lobbyDiceH=finalH;
    safeStorageSet('scherbensturm_lobby_dice_h',String(finalH));
    updateLobbyLiveDiceDOM();
  }
  if(winAct){
    const act=winAct; winAct=null;
    if(act.dirty){
      lastTouchHdrTap=null;
      if(!isMobileLayout()) saveWinPref(act.k);
      if(act.cfg?.r) act.cfg.r();
    }else if(!isCancel&&act.mode==='drag'&&act.pointerType!=='mouse'&&!isMobileLayout()){
      const now=performance.now();
      if(lastTouchHdrTap&&lastTouchHdrTap.k===act.k&&now-lastTouchHdrTap.ts<=350&&Math.hypot(act.startClientX-lastTouchHdrTap.x,act.startClientY-lastTouchHdrTap.y)<=24){
        lastTouchHdrTap=null;
        toggleWinMaximize(act.k);
      }else{
        lastTouchHdrTap={k:act.k,ts:now,x:act.startClientX,y:act.startClientY};
      }
    }
  }
};
document.addEventListener('pointerup',()=>finishPointerOps(false));
document.addEventListener('pointercancel',()=>finishPointerOps(true));

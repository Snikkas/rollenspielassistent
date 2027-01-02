import {
  STATUS_DEFS, WIN_DEFAULTS, ACTION_WEIGHTS
} from './constants.js';
import {
  $, uid, esc, toInt, fmtSign, safeImgUrl
} from './utils.js';
import {
  hooks
} from './ui-hooks.js';
import {
  icon
} from './icons.js';
import {
  S, D, INI, UI, CLOUD, LIVE_TAB_ID,
  normalizeInitiativeState, normalizeInitiativeEntry, makeDefaultEntryActions, normalizeEntryActions,
  getCampaigns, getActiveLiveCampaignId, getCharCampaignId, getCharOwner,
  getInitiativeCampaignsForChar,
  canManageCampaign, isEnemySheet, getEnemyMeta, canViewEnemySheet, isEnemyDiceVisibleInCampaign,
  applyWinFrame, bringWinToFront, renderWinCtrlBtns, renderWinResizeHandles, saveWinPref,
  openCtxMenu, captureScrollState, restoreScrollState, saveRegistryLocal, save,
  toast, isMobileLayout, isToolDockedInStudio
} from './state.js';
import { isCharLobbyVisible } from './account.js';
import {
  calcActiveMods, getIniTot, getStatusEffValues
} from './calc.js';
import {
  syncCloudRegistry, sendLiveBroadcast, getCachedForeignSheet, fetchForeignCharacterSheet, updateLobbyLiveDiceDOM, broadcastSheetResources, broadcastSheetStatuses
} from './cloud.js';
import {
  tickEntryFx, mirrorEntryFx, fxLeftLabel
} from './fx.js';

export function getActiveInitiativeCampaignId(){
  if(document.body.classList.contains('map-mode') && CLOUD.activeCampaignId) return CLOUD.activeCampaignId;
  if(UI.inLobby) return getActiveLiveCampaignId();
  const charId = String(S?.charId || '').trim();
  if(isEnemySheet(S)){
    const meta = getEnemyMeta(S);
    const activeIniCamps = charId ? getInitiativeCampaignsForChar(charId, { activeOnly: true, visibleOnly: false }) : [];
    const anyIniCamps = charId ? getInitiativeCampaignsForChar(charId, { activeOnly: false, visibleOnly: false }) : [];
    if(CLOUD.activeCampaignId && (activeIniCamps.includes(CLOUD.activeCampaignId) || meta.campaignIds.includes(CLOUD.activeCampaignId))){
      return CLOUD.activeCampaignId;
    }
    if(activeIniCamps.length) return activeIniCamps[0];
    if(CLOUD.activeCampaignId && anyIniCamps.includes(CLOUD.activeCampaignId)) return CLOUD.activeCampaignId;
    if(meta.campaignIds.length) return meta.campaignIds[0];
    if(anyIniCamps.length) return anyIniCamps[0];
    return getActiveLiveCampaignId();
  }
  const ownCamp = getCharCampaignId(charId);
  if(CLOUD.registry?.initiatives?.[ownCamp]?.active) return ownCamp;
  if(charId){
    const activeIniCamps = getInitiativeCampaignsForChar(charId, { activeOnly: true, visibleOnly: false });
    if(activeIniCamps.length){
      if(CLOUD.activeCampaignId && activeIniCamps.includes(CLOUD.activeCampaignId)) return CLOUD.activeCampaignId;
      return activeIniCamps[0];
    }
  }
  return ownCamp;
}

export function getCampaignInitiative(campId = getActiveInitiativeCampaignId()){
  const cid = String(campId || 'default').trim() || 'default';
  const raw = CLOUD.registry?.initiatives?.[cid];
  return normalizeInitiativeState(raw);
}

export function computeSheetIniParts(sheet){
  if(!sheet || typeof sheet !== 'object'){
    return { baseIni: 0, statusIni: 0, statusNote: '', total: 0 };
  }
  const M = calcActiveMods(sheet);
  const total = getIniTot(M, sheet);
  let statusIni = 0;
  const noteParts = [];
  STATUS_DEFS.forEach(def => {
    if(def.statKey !== 'ini') return;
    const v = getStatusEffValues(def.k, sheet);
    if(!v.active || !v.effStat) return;
    statusIni += v.effStat;
    noteParts.push(`${def.name}${v.stacks > 1 ? ` ×${v.stacks}` : ''} ${fmtSign(v.effStat)}`);
  });
  return {
    baseIni: total - statusIni,
    statusIni,
    statusNote: noteParts.join(' • '),
    total
  };
}

export function getEntryTotalIni(entry){
  if(!entry) return 0;
  return toInt(entry.baseIni, 0) + toInt(entry.statusIni, 0) + toInt(entry.manualMod, 0);
}

export function getSortedInitiativeEntries(state, isGm = false){
  const list = Array.isArray(state?.entries) ? state.entries : [];
  return list
    .filter(e => e && (isGm || !e.hidden))
    .sort((a, b) => {
      const diff = getEntryTotalIni(b) - getEntryTotalIni(a);
      if(diff !== 0) return diff;
      if(Boolean(a.isEnemy) !== Boolean(b.isEnemy)) return a.isEnemy ? 1 : -1;
      return String(a.name || '').localeCompare(String(b.name || ''), 'de');
    });
}

export function canUserEditInitiativeEntry(entry, campId){
  if(!entry) return false;
  if(canManageCampaign(campId)) return true;
  if(entry.isEnemy || !entry.charId) return false;
  if(!UI.inLobby && S?.charId && S.charId === entry.charId && !CLOUD.viewingRemote) return true;
  const curUser = String(CLOUD.currentUser || '').trim().toLowerCase();
  if(curUser){
    const own = String(getCharOwner(entry.charId) || '').trim().toLowerCase();
    if(own && own === curUser) return true;
  }
  return false;
}

function getLiveEntryAvatar(entry){
  if(!entry) return '';
  if(entry.charId){
    if(!UI.inLobby && S?.charId === entry.charId && S.profile?.avatar) return S.profile.avatar;
    const match = (CLOUD.list || []).find(c => c && c.id === entry.charId);
    if(match?.avatar) return match.avatar;
  }
  return entry.avatar || '';
}

function buildEntryFromCharMeta(ch, sheetOpt = null, { nameOverride = '', isEnemyForce = null, hidden = false } = {}){
  const cid = String(ch?.id || sheetOpt?.charId || '').trim();
  const isEn = isEnemyForce !== null ? Boolean(isEnemyForce) : Boolean(ch ? isEnemySheet(ch.id) : isEnemySheet(sheetOpt));
  const rawName = String(nameOverride || sheetOpt?.profile?.name || ch?.name || '').trim() || (isEn ? 'NSC' : 'Held');
  let baseIni = toInt(ch?.ini, 0);
  let statusIni = 0;
  let statusNote = '';
  const sheet = sheetOpt || (cid && !UI.inLobby && S?.charId === cid ? S : null) || (cid ? getCachedForeignSheet(cid) : null);
  if(sheet){
    const parts = computeSheetIniParts(sheet);
    baseIni = parts.baseIni;
    statusIni = parts.statusIni;
    statusNote = parts.statusNote;
  }
  return normalizeInitiativeEntry({
    id: 'ini_' + uid(),
    charId: cid,
    name: rawName,
    isEnemy: isEn,
    hidden: Boolean(hidden),
    baseIni,
    statusIni,
    statusNote,
    manualMod: 0,
    avatar: String(sheet?.profile?.avatar || ch?.avatar || ''),
    note: ''
  });
}

function buildLightweightInitiativeBroadcastState(state){
  return {
    active: Boolean(state.active),
    round: Math.max(1, toInt(state.round, 1)),
    activeEntryId: String(state.activeEntryId || ''),
    rev: Math.max(0, toInt(state.rev, 0)),
    wipedAt: Math.max(0, toInt(state.wipedAt, 0)),
    updatedAtMs: Math.max(0, toInt(state.updatedAtMs, 0)),
    entries: (Array.isArray(state.entries) ? state.entries : []).map(e => ({
      id: e.id,
      charId: e.charId,
      name: e.name,
      isEnemy: Boolean(e.isEnemy),
      hidden: Boolean(e.hidden),
      baseIni: toInt(e.baseIni, 0),
      statusIni: toInt(e.statusIni, 0),
      statusNote: e.statusNote || '',
      manualMod: toInt(e.manualMod, 0),
      avatar: (e.avatar && !String(e.avatar).startsWith('data:') && String(e.avatar).length <= 240) ? e.avatar : '',
      note: e.note || '',
      actions: normalizeEntryActions(e.actions),
      fx: Array.isArray(e.fx) ? e.fx.map(f => ({ id:f.id, powerId:f.powerId, kind:f.kind, name:f.name, mode:f.mode, left:toInt(f.left,0), dmg:toInt(f.dmg,0), xfer:Boolean(f.xfer), adv:f.adv||null, ...(Array.isArray(f.statusEffects)&&f.statusEffects.length?{statusEffects:f.statusEffects}:{}) })) : []
    })),
    requests: Array.isArray(state.requests) ? state.requests : []

  };
}

export function commitInitiativeChange(campId, nextState, { broadcast = true, pushRegistry = true, tickEvents = null } = {}){
  const cid = String(campId || getActiveInitiativeCampaignId() || 'default').trim() || 'default';
  if(!CLOUD.registry.initiatives || typeof CLOUD.registry.initiatives !== 'object') CLOUD.registry.initiatives = {};
  const prev = getCampaignInitiative(cid);
  const nextRev = Math.max(toInt(prev?.rev, 0), toInt(nextState?.rev, 0)) + 1;
  const nextTs = Math.max(Date.now(), toInt(prev?.updatedAtMs, 0) + 1);
  const clean = normalizeInitiativeState({ ...nextState, rev: nextRev, updatedAtMs: nextTs });
  CLOUD.registry.initiatives[cid] = clean;
  saveRegistryLocal();
  if(broadcast){
    const liteState = buildLightweightInitiativeBroadcastState(clean);
    const fullPayload = {
      type: 'initiative_live',
      campaignId: cid,
      state: liteState,
      ...(tickEvents && Object.keys(tickEvents).length ? { tickEvents } : {}),
      senderTabId: LIVE_TAB_ID,
      rev: clean.rev,
      tsMs: clean.updatedAtMs
    };
    const serializedLen = JSON.stringify(fullPayload).length;
    if(serializedLen <= 3600){
      sendLiveBroadcast(fullPayload);
    }else{
      sendLiveBroadcast({
        type: 'initiative_live_ping',
        campaignId: cid,
        rev: clean.rev,
        tsMs: clean.updatedAtMs,
        senderTabId: LIVE_TAB_ID
      });
    }
  }
  if(pushRegistry){
    syncCloudRegistry(true);
  }
  updateInitiativeUI();
  if(D.open) hooks.renderDice?.();
  return clean;
}

function wipeInitiativeContents(cur){
  cur.entries = [];
  cur.requests = [];
  cur.activeEntryId = '';
  cur.atPhaseEnd = false;
  cur.active = false;
  cur.round = 1;
  cur.wipedAt = Date.now();
  iniOpen.clear();
}
export async function toggleCampaignInitiativeActive(campId = getActiveInitiativeCampaignId()){
  const cid = String(campId || 'default').trim() || 'default';
  if(!canManageCampaign(cid)){
    toast('🔒 Nur Spielleitung oder Admin kann die Initiative-Reihenfolge steuern.');
    return;
  }
  const cur = getCampaignInitiative(cid);
  const nextActive = !cur.active;
  if(!nextActive){
    wipeInitiativeContents(cur);
    commitInitiativeChange(cid, cur);
    toast('Initiative beendet. Die Liste bleibt leer, bis du neu startest.');
    return;
  }
  cur.active = true;
  cur.wipedAt = 0;
  if(!cur.entries.length){
    const heroes = (CLOUD.list || []).filter(c => c && c.id && !isEnemySheet(c.id) && isCharLobbyVisible(c.id) && getCharCampaignId(c.id) === cid);
    heroes.forEach(ch => {
      cur.entries.push(buildEntryFromCharMeta(ch, null, { isEnemyForce: false }));
    });
    const sorted = getSortedInitiativeEntries(cur, true);
    if(sorted.length) cur.activeEntryId = sorted[0].id;
    cur.round = 1;
  }else if(!cur.activeEntryId){
    const sorted = getSortedInitiativeEntries(cur, true);
    if(sorted.length) cur.activeEntryId = sorted[0].id;
  }
  cur.entries.forEach(e => {
    e.actions = makeDefaultEntryActions();
  });
  commitInitiativeChange(cid, cur);
  if(!UI.inLobby && S?.charId){
    const own = cur.entries.find(e => e.charId === S.charId);
    if(own){
      const res = mirrorEntryFx(own, S);
      if(res.changed) save();
    }
  }
  toast('⚡ Initiative gestartet (Runde 1)!');
  refreshAllInitiativeEntries(cid, { silent: true });
}

export async function loadCampaignHeroesIntoInitiative(campId = getActiveInitiativeCampaignId()){
  const cid = String(campId || 'default').trim() || 'default';
  if(!canManageCampaign(cid)){
    toast('🔒 Nur Spielleitung kann Spielercharaktere laden.');
    return;
  }
  const cur = getCampaignInitiative(cid);
  const heroes = (CLOUD.list || []).filter(c => c && c.id && !isEnemySheet(c.id) && isCharLobbyVisible(c.id) && getCharCampaignId(c.id) === cid);
  if(!heroes.length){
    toast('Keine Charaktere in dieser Kampagne gefunden.');
    return;
  }
  let added = 0;
  heroes.forEach(ch => {
    const existing = cur.entries.find(e => !e.isEnemy && e.charId === ch.id);
    if(!existing){
      cur.entries.push(buildEntryFromCharMeta(ch, null, { isEnemyForce: false }));
      added++;
    }
  });
  if(!cur.activeEntryId && cur.entries.length){
    const sorted = getSortedInitiativeEntries(cur, true);
    if(sorted.length) cur.activeEntryId = sorted[0].id;
  }
  commitInitiativeChange(cid, cur);
  await refreshAllInitiativeEntries(cid, { silent: true });
  toast(added > 0 ? `👥 ${added} Spielercharakter${added === 1 ? '' : 'e'} hinzugefügt.` : '🔄 Spielercharaktere aktualisiert.');
}

export async function addCharacterOrEnemyToInitiative(campId, charId, { isEnemy = false, allowDuplicate = false, hidden = false } = {}){
  const cid = String(campId || getActiveInitiativeCampaignId() || 'default').trim() || 'default';
  if(!canManageCampaign(cid)) return;
  const targetId = String(charId || '').trim();
  if(!targetId) return;
  const cur = getCampaignInitiative(cid);
  const ch = (CLOUD.list || []).find(c => c && c.id === targetId) || null;
  let sheet = (!UI.inLobby && S?.charId === targetId) ? S : getCachedForeignSheet(targetId);
  if(!sheet){
    sheet = await fetchForeignCharacterSheet(targetId, { force: false, silent: true });
  }
  const baseName = String(sheet?.profile?.name || ch?.name || '').trim() || (isEnemy ? 'NSC' : 'Held');
  if(!allowDuplicate){
    const ex = cur.entries.find(e => e.charId === targetId);
    if(ex){
      if(sheet){
        const p = computeSheetIniParts(sheet);
        ex.baseIni = p.baseIni;
        ex.statusIni = p.statusIni;
        ex.statusNote = p.statusNote;
        ex.name = baseName;
      }
      commitInitiativeChange(cid, cur);
      toast(`🔄 ${ex.name} in der Initiative aktualisiert.`);
      return;
    }
  }
  let finalName = baseName;
  const sameCount = cur.entries.filter(e => e.charId === targetId || String(e.name || '').toLowerCase().startsWith(baseName.toLowerCase())).length;
  if(sameCount > 0){
    finalName = `${baseName} #${sameCount + 1}`;
  }
  const entry = buildEntryFromCharMeta(ch, sheet, { nameOverride: finalName, isEnemyForce: isEnemy, hidden });
  cur.entries.push(entry);
  if(!cur.activeEntryId){
    const sorted = getSortedInitiativeEntries(cur, true);
    if(sorted.length) cur.activeEntryId = sorted[0].id;
  }
  commitInitiativeChange(cid, cur);
  toast(`${finalName} zur Initiative hinzugefügt.`);
}

export function addCustomInitiativeEntry(campId = getActiveInitiativeCampaignId()){
  const cid = String(campId || 'default').trim() || 'default';
  if(!canManageCampaign(cid)) return;
  const name = String(INI.customName || '').trim();
  if(!name){
    toast('Bitte einen Namen für den Teilnehmer eingeben.');
    return;
  }
  const cur = getCampaignInitiative(cid);
  const entry = normalizeInitiativeEntry({
    id: 'ini_' + uid(),
    charId: '',
    name,
    isEnemy: Boolean(INI.customIsEnemy),
    hidden: Boolean(INI.customHidden),
    baseIni: toInt(INI.customIni, 0),
    statusIni: 0,
    statusNote: '',
    manualMod: 0,
    avatar: '',
    note: ''
  });
  cur.entries.push(entry);
  if(!cur.activeEntryId){
    const sorted = getSortedInitiativeEntries(cur, true);
    if(sorted.length) cur.activeEntryId = sorted[0].id;
  }
  INI.customName = '';
  INI.customIni = '0';
  INI.addCustomOpen = false;
  commitInitiativeChange(cid, cur);
  toast(`${entry.name} (${fmtSign(entry.baseIni)} Ini) hinzugefügt.`);
}

export function getEnemyInitiativeCount(campId, charId){
  const cid = String(campId || getActiveInitiativeCampaignId() || 'default').trim() || 'default';
  const tid = String(charId || '').trim();
  if(!tid) return 0;
  const st = getCampaignInitiative(cid);
  return (st.entries || []).filter(e => e && e.charId === tid).length;
}

export async function addAllCampaignEnemiesToInitiative(campId = getActiveInitiativeCampaignId(), { onlyDiceVisible = true, hidden = false } = {}){
  const cid = String(campId || 'default').trim() || 'default';
  if(!canManageCampaign(cid)){
    toast('🔒 Nur Spielleitung oder Admin kann NPCs in die Initiative laden.');
    return;
  }
  const allCampEnemies = (CLOUD.list || []).filter(c => {
    if(!c || !c.id || !isEnemySheet(c.id)) return false;
    const m = getEnemyMeta(c.id);
    return Boolean(m.isEnemy && !m.archived && m.campaignIds.includes(cid));
  });
  const diceVisEnemies = allCampEnemies.filter(c => isEnemyDiceVisibleInCampaign(c.id, cid));
  const targetList = (onlyDiceVisible && diceVisEnemies.length) ? diceVisEnemies : allCampEnemies;
  if(!targetList.length){
    toast('Keine aktiven NPCs in dieser Kampagne gefunden.');
    return;
  }
  const cur = getCampaignInitiative(cid);
  let added = 0;
  for(const ch of targetList){
    const existing = cur.entries.find(e => e.isEnemy && e.charId === ch.id);
    if(!existing){
      let sheet = (!UI.inLobby && S?.charId === ch.id) ? S : getCachedForeignSheet(ch.id);
      if(!sheet){
        sheet = await fetchForeignCharacterSheet(ch.id, { force: false, silent: true });
      }
      cur.entries.push(buildEntryFromCharMeta(ch, sheet, { isEnemyForce: true, hidden }));
      added++;
    }
  }
  if(!cur.activeEntryId && cur.entries.length){
    const sorted = getSortedInitiativeEntries(cur, true);
    if(sorted.length) cur.activeEntryId = sorted[0].id;
  }
  commitInitiativeChange(cid, cur);
  if(added > 0){
    const scopeLbl = (onlyDiceVisible && diceVisEnemies.length) ? 'sichtbare ' : '';
    toast(`🎭 ${added} ${scopeLbl}NPCs zur Initiative hinzugefügt.`);
  }else{
    await refreshAllInitiativeEntries(cid, { silent: true });
    toast('🔄 Alle ausgewählten Kampagnen-NPCs sind bereits in der Initiative (Werte aktualisiert).');
  }
}

export function openInitiativePopout({ compact = null } = {}){
  INI.open = true;
  INI.collapsed = false;
  INI.maximized = false;
  if(!isMobileLayout()){
    INI.floating = true;
    INI.docked = false;
    if(compact !== null) INI.compact = Boolean(compact);
    saveWinPref('ini');
  }
  bringWinToFront('ini');
  syncCloudRegistry(false);
  updateInitiativeUI();
}

export function openInitiativeAddEnemyPicker(anchorEl, campId = getActiveInitiativeCampaignId(), forceOpen = false){
  const cid = String(campId || 'default').trim() || 'default';
  if(!canManageCampaign(cid)) return;
  const allList = CLOUD.list || [];
  const campMap = new Map(getCampaigns().map(c => [c.id, c.name || 'Kampagne']));
  const campEnemies = [];
  const templates = [];
  const campHeroes = [];
  const otherHeroes = [];
  allList.forEach(c => {
    if(!c || !c.id) return;
    if(isEnemySheet(c.id)){
      if(!canViewEnemySheet(c.id)) return;
      const m = getEnemyMeta(c.id);
      if(m.archived) return;
      if(m.isEnemy && m.campaignIds.includes(cid)) campEnemies.push(c);
      else templates.push(c);
    }else if(getCharCampaignId(c.id) === cid){
      campHeroes.push(c);
    }else{
      otherHeroes.push(c);
    }
  });
  campEnemies.sort((a, b) => {
    const va = isEnemyDiceVisibleInCampaign(a.id, cid) ? 1 : 0;
    const vb = isEnemyDiceVisibleInCampaign(b.id, cid) ? 1 : 0;
    if(va !== vb) return vb - va;
    return String(a.name || '').localeCompare(String(b.name || ''), 'de');
  });
  templates.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'de'));
  campHeroes.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'de'));
  otherHeroes.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'de'));

  const addHidden = Boolean(INI.pickerHidden);
  const sel = `[data-action="ini-open-add-picker"][data-camp="${CSS.escape ? CSS.escape(cid) : cid}"]`;
  const resolveAnchor = () => (anchorEl && anchorEl.isConnected) ? anchorEl : document.querySelector(sel);
  const diceVisCnt = campEnemies.filter(e => isEnemyDiceVisibleInCampaign(e.id, cid)).length;

  const items = [
    {
      icon: addHidden ? '🙈' : '👁️',
      label: addHidden ? 'Modus: Verborgen (Hinterhalt)' : 'Modus: Direkt sichtbar hinzufügen',
      sub: 'Klicken zum Umschalten für neu hinzugefügte NPCs',
      active: addHidden,
      badge: addHidden ? 'VERBORGEN' : 'SICHTBAR',
      keepOpen: true,
      onClick: () => {
        INI.pickerHidden = !INI.pickerHidden;
        openInitiativeAddEnemyPicker(resolveAnchor(), cid, true);
      }
    }
  ];

  if(campEnemies.length){
    items.push({ sep: true });
    if(diceVisCnt > 0){
      items.push({
        icon: '⚡',
        label: `Alle sichtbaren NPCs laden (${diceVisCnt})`,
        sub: 'Fügt alle im Würfelassistent sichtbaren NPCs dieser Kampagne ein',
        keepOpen: true,
        onClick: async () => {
          await addAllCampaignEnemiesToInitiative(cid, { onlyDiceVisible: true, hidden: Boolean(INI.pickerHidden) });
          openInitiativeAddEnemyPicker(resolveAnchor(), cid, true);
        }
      });
    }
    if(campEnemies.length > diceVisCnt){
      items.push({
        icon: '🎭',
        label: `Alle aktiven SL-NPCs laden (${campEnemies.length})`,
        sub: 'Fügt alle nicht archivierten NPCs dieser Kampagne ein',
        keepOpen: true,
        onClick: async () => {
          await addAllCampaignEnemiesToInitiative(cid, { onlyDiceVisible: false, hidden: Boolean(INI.pickerHidden) });
          openInitiativeAddEnemyPicker(resolveAnchor(), cid, true);
        }
      });
    }
    items.push({ type: 'label', label: '🎭 NPCs dieser Kampagne (mehrfach wählbar)' });
    campEnemies.forEach(e => {
      const vis = isEnemyDiceVisibleInCampaign(e.id, cid);
      const cnt = getEnemyInitiativeCount(cid, e.id);
      const subParts = [`Basis-Ini ${fmtSign(toInt(e.ini, 0))}`];
      if(vis) subParts.push('👁️ Im Würfel');
      if(cnt > 0) subParts.push(`im Kampf: ${cnt}×`);
      items.push({
        icon: vis ? '👁️' : '🎭',
        label: String(e.name || 'NPC').trim(),
        sub: subParts.join(' • '),
        badge: cnt > 0 ? `${cnt}× | ${fmtSign(toInt(e.ini, 0))}` : fmtSign(toInt(e.ini, 0)),
        active: cnt > 0,
        keepOpen: true,
        onClick: async () => {
          await addCharacterOrEnemyToInitiative(cid, e.id, { isEnemy: true, allowDuplicate: true, hidden: Boolean(INI.pickerHidden) });
          openInitiativeAddEnemyPicker(resolveAnchor(), cid, true);
        }
      });
    });
  }
  if(templates.length){
    items.push({ sep: true });
    items.push({ type: 'label', label: '📚 NPC-Sammlung / Andere Kampagnen' });
    templates.forEach(t => {
      const m = getEnemyMeta(t.id);
      const cat = m.category;
      const otherCamps = m.campaignIds.map(id => campMap.get(id) || id).filter(Boolean);
      const cnt = getEnemyInitiativeCount(cid, t.id);
      const subParts = [];
      if(cat) subParts.push(cat);
      if(otherCamps.length) subParts.push(`📁 ${otherCamps.join(', ')}`);
      subParts.push(`Basis-Ini ${fmtSign(toInt(t.ini, 0))}`);
      if(cnt > 0) subParts.push(`im Kampf: ${cnt}×`);
      items.push({
        icon: m.isEnemy ? '🎭' : '📋',
        label: String(t.name || 'Vorlage').trim(),
        sub: subParts.join(' • '),
        badge: cnt > 0 ? `${cnt}× | ${fmtSign(toInt(t.ini, 0))}` : fmtSign(toInt(t.ini, 0)),
        active: cnt > 0,
        keepOpen: true,
        onClick: async () => {
          await addCharacterOrEnemyToInitiative(cid, t.id, { isEnemy: true, allowDuplicate: true, hidden: Boolean(INI.pickerHidden) });
          openInitiativeAddEnemyPicker(resolveAnchor(), cid, true);
        }
      });
    });
  }
  if(campHeroes.length){
    items.push({ sep: true });
    items.push({ type: 'label', label: '👥 Kampagnen-Charaktere' });
    campHeroes.forEach(h => {
      const cnt = getEnemyInitiativeCount(cid, h.id);
      items.push({
        icon: '👤',
        label: String(h.name || 'Held').trim(),
        sub: `Ini ${fmtSign(toInt(h.ini, 0))}${cnt > 0 ? ' • bereits in Ini' : ''}`,
        badge: fmtSign(toInt(h.ini, 0)),
        active: cnt > 0,
        keepOpen: true,
        onClick: async () => {
          await addCharacterOrEnemyToInitiative(cid, h.id, { isEnemy: false, allowDuplicate: false });
          openInitiativeAddEnemyPicker(resolveAnchor(), cid, true);
        }
      });
    });
  }
  if(otherHeroes.length){
    items.push({ sep: true });
    items.push({ type: 'label', label: '🌐 Charaktere aus anderen Kampagnen' });
    otherHeroes.forEach(h => {
      const hCamp = getCharCampaignId(h.id);
      const hCampName = campMap.get(hCamp) || 'Allgemein';
      const cnt = getEnemyInitiativeCount(cid, h.id);
      items.push({
        icon: '👤',
        label: String(h.name || 'Held').trim(),
        sub: `📁 ${hCampName} • Ini ${fmtSign(toInt(h.ini, 0))}${cnt > 0 ? ' • bereits in Ini' : ''}`,
        badge: fmtSign(toInt(h.ini, 0)),
        active: cnt > 0,
        keepOpen: true,
        onClick: async () => {
          await addCharacterOrEnemyToInitiative(cid, h.id, { isEnemy: false, allowDuplicate: false });
          openInitiativeAddEnemyPicker(resolveAnchor(), cid, true);
        }
      });
    });
  }
  if(items.length <= 1){
    items.push({ sep: true });
    items.push({ label: 'Keine NPCs, Vorlagen oder Helden gefunden', disabled: true });
  }
  openCtxMenu({
    key: `ini-add-picker:${cid}`,
    title: 'Teilnehmer zur Initiative hinzufügen',
    anchorEl,
    align: 'left',
    minWidth: 285,
    showClose: true,
    forceOpen,
    items
  });
}

export async function refreshAllInitiativeEntries(campId = getActiveInitiativeCampaignId(), { silent = false } = {}){
  const cid = String(campId || 'default').trim() || 'default';
  const cur = getCampaignInitiative(cid);
  const linkedIds = [...new Set(cur.entries.map(e => e.charId).filter(Boolean))];
  if(!linkedIds.length){
    if(!silent) toast('Keine verknüpften Charakterbögen in der Initiative.');
    return;
  }
  const sheetMap = new Map();
  await Promise.all(linkedIds.map(async id => {
    if(!UI.inLobby && S?.charId === id && !CLOUD.viewingRemote){
      sheetMap.set(id, S);
      return;
    }
    const fetched = await fetchForeignCharacterSheet(id, { force: true, silent: true });
    if(fetched) sheetMap.set(id, fetched);
  }));
  let changed = false;
  cur.entries.forEach(e => {
    if(!e.charId) return;
    const sh = sheetMap.get(e.charId);
    if(!sh) return;
    const p = computeSheetIniParts(sh);
    if(e.baseIni !== p.baseIni || e.statusIni !== p.statusIni || e.statusNote !== p.statusNote){
      e.baseIni = p.baseIni;
      e.statusIni = p.statusIni;
      e.statusNote = p.statusNote;
      changed = true;
    }
  });
  if(changed){
    commitInitiativeChange(cid, cur, { broadcast: canManageCampaign(cid), pushRegistry: canManageCampaign(cid) });
  }else{
    updateInitiativeUI();
  }
  if(!silent) toast('🔄 Initiative-Werte (inkl. Statuseffekte) aus Bögen aktualisiert.');
}

export function stepInitiativeTurn(campId = getActiveInitiativeCampaignId(), delta = 1){
  const cid = String(campId || 'default').trim() || 'default';
  if(!canManageCampaign(cid)) return;
  const cur = getCampaignInitiative(cid);
  const sorted = getSortedInitiativeEntries(cur, true);
  if(!sorted.length) return;
  const last = sorted.length - 1;
  const idx = sorted.findIndex(e => e.id === cur.activeEntryId);
  const eventsByEntryId = new Map();
  const pushEv = (entryId, ev) => {
    if(!entryId) return;
    if(!eventsByEntryId.has(entryId)) eventsByEntryId.set(entryId, []);
    eventsByEntryId.get(entryId).push(ev);
  };
  if(delta > 0){
    if(cur.atPhaseEnd){
      cur.atPhaseEnd = false;
      cur.round = Math.max(1, toInt(cur.round, 1) + 1);
      cur.activeEntryId = sorted[0].id;
      cur.entries.forEach(e => { e.actions = makeDefaultEntryActions(); });
      sorted.forEach(e => { tickEntryFx(e, 'phaseStart'); pushEv(e.id, 'phaseStart'); });
      sorted.forEach(e => { tickEntryFx(e, 'turnStart', sorted[0].charId || ''); });
      pushEv(sorted[0].id, 'turnStart');
    }else if(idx < 0){
      cur.activeEntryId = sorted[0].id;
      sorted.forEach(e => { tickEntryFx(e, 'turnStart', sorted[0].charId || ''); });
      pushEv(sorted[0].id, 'turnStart');
    }else if(idx === last){
      sorted.forEach(e => { tickEntryFx(e, 'turnEnd', sorted[idx].charId || ''); });
      pushEv(sorted[idx].id, 'turnEnd');
      sorted.forEach(e => { tickEntryFx(e, 'phaseEnd'); pushEv(e.id, 'phaseEnd'); });
      cur.atPhaseEnd = true;
    }else{
      sorted.forEach(e => { tickEntryFx(e, 'turnEnd', sorted[idx].charId || ''); });
      pushEv(sorted[idx].id, 'turnEnd');
      cur.activeEntryId = sorted[idx + 1].id;
      sorted.forEach(e => { tickEntryFx(e, 'turnStart', sorted[idx + 1].charId || ''); });
      pushEv(sorted[idx + 1].id, 'turnStart');
    }
  }else if(cur.atPhaseEnd){
    cur.atPhaseEnd = false;
    cur.activeEntryId = sorted[last].id;
  }else if(idx <= 0){
    cur.atPhaseEnd = true;
    cur.round = Math.max(1, toInt(cur.round, 1) - 1);
  }else{
    cur.activeEntryId = sorted[idx - 1].id;
  }
  const tickEventsObj = eventsByEntryId.size ? Object.fromEntries(eventsByEntryId.entries()) : null;
  commitInitiativeChange(cid, cur, { tickEvents: tickEventsObj });
  let needHeader = false, needMain = false;
  const expiredAll = [], triggerAll = [], reminderAll = [];
  cur.entries.forEach(e => {
    if(e.charId !== S.charId) return;
    const res = mirrorEntryFx(e, S, { fromTick: true, tickEvents: eventsByEntryId.get(e.id) || [] });
    if(res.changed || res.expiredStatuses.length){ needHeader = true; needMain = true; }
    if(res.expiredStatuses.length) expiredAll.push(...res.expiredStatuses);
    if(res.triggerNotes?.length) triggerAll.push(...res.triggerNotes);
    if(res.reminders?.length) reminderAll.push(...res.reminders);
  });
  if(needHeader){
    hooks.renderHeader?.();
    if(!CLOUD.viewingRemote) save(true);
    if(needMain){
      broadcastSheetResources(S, { force: true });
      broadcastSheetStatuses(S);
    }
  }
  if(needMain){ hooks.renderMain?.(); if(D.open) hooks.renderDice?.(); }
  if(expiredAll.length) toast(`⏱ Statuseffekt abgelaufen: ${[...new Set(expiredAll)].join(', ')}`);
  else if(triggerAll.length) toast(`⚡ Statuseffekt: ${[...new Set(triggerAll)].join(' • ')}`);
  else if(reminderAll.length) toast(reminderAll[0], 4500);
}

export function setInitiativeActiveEntry(campId, entryId){
  const cid = String(campId || getActiveInitiativeCampaignId() || 'default').trim() || 'default';
  if(!canManageCampaign(cid)) return;
  const cur = getCampaignInitiative(cid);
  if(!cur.entries.some(e => e.id === entryId)) return;
  cur.activeEntryId = entryId;
  cur.atPhaseEnd = false;
  commitInitiativeChange(cid, cur);
}

export function resetInitiativeRound(campId = getActiveInitiativeCampaignId()){
  const cid = String(campId || 'default').trim() || 'default';
  if(!canManageCampaign(cid)) return;
  const cur = getCampaignInitiative(cid);
  const sorted = getSortedInitiativeEntries(cur, true);
  cur.round = 1;
  cur.atPhaseEnd = false;
  cur.activeEntryId = sorted[0]?.id || '';
  cur.entries.forEach(e => {
    e.actions = makeDefaultEntryActions();
  });
  commitInitiativeChange(cid, cur);
  toast('↺ Initiative auf Runde 1 zurückgesetzt.');
}

export function focusPhaseEnd(campId = getActiveInitiativeCampaignId()){
  const cid = String(campId || 'default').trim() || 'default';
  if(!canManageCampaign(cid)) return;
  const cur = getCampaignInitiative(cid);
  if(cur.atPhaseEnd) return;
  const sorted = getSortedInitiativeEntries(cur, true);
  if(!sorted.length) return;
  const idx = sorted.findIndex(e => e.id === cur.activeEntryId);
  const eventsByEntryId = new Map();
  const pushEv = (entryId, ev) => {
    if(!entryId) return;
    if(!eventsByEntryId.has(entryId)) eventsByEntryId.set(entryId, []);
    eventsByEntryId.get(entryId).push(ev);
  };
  if(idx >= 0){
    sorted.forEach(e => { tickEntryFx(e, 'turnEnd', sorted[idx].charId || ''); });
    pushEv(sorted[idx].id, 'turnEnd');
  }
  sorted.forEach(e => { tickEntryFx(e, 'phaseEnd'); pushEv(e.id, 'phaseEnd'); });
  cur.atPhaseEnd = true;
  const tickEventsObj = eventsByEntryId.size ? Object.fromEntries(eventsByEntryId.entries()) : null;
  commitInitiativeChange(cid, cur, { tickEvents: tickEventsObj });
  let needHeader = false, needMain = false;
  const expiredAll = [], triggerAll = [], reminderAll = [];
  cur.entries.forEach(e => {
    if(e.charId !== S.charId) return;
    const res = mirrorEntryFx(e, S, { fromTick: true, tickEvents: eventsByEntryId.get(e.id) || [] });
    if(res.changed || res.expiredStatuses.length){ needHeader = true; needMain = true; }
    if(res.expiredStatuses.length) expiredAll.push(...res.expiredStatuses);
    if(res.triggerNotes?.length) triggerAll.push(...res.triggerNotes);
    if(res.reminders?.length) reminderAll.push(...res.reminders);
  });
  if(needHeader){
    hooks.renderHeader?.();
    if(!CLOUD.viewingRemote) save(true);
    if(needMain){
      broadcastSheetResources(S, { force: true });
      broadcastSheetStatuses(S);
    }
  }
  if(needMain){ hooks.renderMain?.(); if(D.open) hooks.renderDice?.(); }
  if(expiredAll.length) toast(`⏱ Statuseffekt abgelaufen: ${[...new Set(expiredAll)].join(', ')}`);
  else if(triggerAll.length) toast(`⚡ Statuseffekt: ${[...new Set(triggerAll)].join(' • ')}`);
  else if(reminderAll.length) toast(reminderAll[0], 4500);
}

export function syncFxToIni(charId, fx){
  const cid = getActiveInitiativeCampaignId();
  const cur = getCampaignInitiative(cid);
  let hit = false;
  const cleanFx = Array.isArray(fx) ? fx : [];
  cur.entries.forEach(e => {
    if(e.charId !== charId) return;
    e.fx = cleanFx;
    hit = true;
  });
  if(!hit) return;
  if(canManageCampaign(cid)) commitInitiativeChange(cid, cur);
  else {
    cur.updatedAtMs = Date.now();
    CLOUD.registry.initiatives[cid] = cur;
    saveRegistryLocal();
    sendLiveBroadcast({
      type: 'initiative_fx_sync',
      campaignId: cid,
      charId,
      fx: cleanFx,
      senderTabId: LIVE_TAB_ID,
      tsMs: cur.updatedAtMs
    });
    updateInitiativeUI();
  }
}

export function pushFxRequest(req){
  const cid = getActiveInitiativeCampaignId();
  const cur = getCampaignInitiative(cid);
  if(!Array.isArray(cur.requests)) cur.requests = [];
  cur.requests = cur.requests.filter(r => r.id !== req.id);
  cur.requests.push(req);
  if(canManageCampaign(cid)) commitInitiativeChange(cid, cur);
  else { saveRegistryLocal(); updateInitiativeUI(); sendLiveBroadcast({ type:'initiative_live', campaignId:cid, state:cur, senderTabId:LIVE_TAB_ID, rev:cur.rev }); }

}
function publishInitiative(cid, cur){
  if(canManageCampaign(cid)) commitInitiativeChange(cid, cur);
  else { saveRegistryLocal(); updateInitiativeUI(); sendLiveBroadcast({ type:'initiative_live', campaignId:cid, state:cur, senderTabId:LIVE_TAB_ID, rev:cur.rev }); }
}
export function placeFxOnChar(charId, fx){
  const cid = getActiveInitiativeCampaignId();
  const cur = getCampaignInitiative(cid);
  let hit = false;
  cur.entries.forEach(e => {
    if(!e || e.charId !== charId) return;
    if(!Array.isArray(e.fx)) e.fx = [];
    const idx = e.fx.findIndex(x => x && x.powerId === fx.powerId && x.kind === fx.kind && Boolean(x.xfer) === Boolean(fx.xfer));
    if(idx >= 0) e.fx[idx] = { ...e.fx[idx], ...fx, id: e.fx[idx].id || fx.id };
    else e.fx.unshift(fx);
    e.fx = e.fx.filter(x => x && toInt(x.left, 0) > 0).slice(0, 40);
    hit = true;
  });
  if(!hit) return false;
  publishInitiative(cid, cur);
  return true;
}
export function clearPlacedFx(powerId, kind){
  const cid = getActiveInitiativeCampaignId();
  const cur = getCampaignInitiative(cid);
  let changed = false;
  const matchPid = pid => pid === powerId || String(pid || '').startsWith(`${powerId}:x:`);
  cur.entries.forEach(e => {
    if(!e || e.charId === S.charId) return;
    const next = (e.fx || []).filter(fx => !(fx && fx.xfer && matchPid(fx.powerId) && (!kind || fx.kind === kind)));
    if(next.length !== (e.fx || []).length){ e.fx = next; changed = true; }
  });
  const reqs = (cur.requests || []).filter(r => !matchPid(r.powerId));
  if(reqs.length !== (cur.requests || []).length){ cur.requests = reqs; changed = true; }
  if(changed) publishInitiative(cid, cur);
}

export function dropFxRequest(id){
  const cid = getActiveInitiativeCampaignId();
  const cur = getCampaignInitiative(cid);
  cur.requests = (cur.requests || []).filter(r => r.id !== id);
  if(canManageCampaign(cid)) commitInitiativeChange(cid, cur);
  else { saveRegistryLocal(); updateInitiativeUI(); }
}

export function listFxRequests(){
  const cur = getCampaignInitiative(getActiveInitiativeCampaignId());
  return (cur.requests || []).filter(r => r.toCharId === S.charId);
}

export function accelerateActionArt(art){
  const a = String(art || '').trim();
  if(a === 'Vollaktion') return 'Hauptaktion';
  if(a === 'Hauptaktion') return 'Schnellaktion';
  if(a === 'Schnellaktion') return 'Freiaktion';
  return a;
}

export function getEntryActionUsage(actions){
  const a = normalizeEntryActions(actions);
  const usedRaw = a.fullUsed ? 1 : ((a.mainUsed ? 0.6 : 0) + (a.quickUsed ? 0.4 : 0));
  const used = Math.round(usedRaw * 10) / 10;
  const remaining = Math.max(0, Math.round((1 - used) * 10) / 10);
  const pct = Math.min(100, Math.round(used * 100));
  return {
    ...a,
    used,
    remaining,
    pct,
    isFull: used >= 1,
    isOverdrawn: a.overdrawn > 0
  };
}

export function evaluateActionFit(actions, art, { accelerated = false } = {}){
  const baseArt = String(art || '').trim();
  const effArt = accelerated ? accelerateActionArt(baseArt) : baseArt;
  const cost = ACTION_WEIGHTS[effArt] ?? 0;
  const a = normalizeEntryActions(actions);
  if(cost <= 0){
    return {
      fits: true,
      cost: 0,
      baseArt,
      effArt,
      slot: 'free',
      usesQuickAsMain: false,
      canAccelerate: false,
      accelArt: effArt,
      accelFits: true
    };
  }
  let fits = false;
  let slot = 'main';
  let usesQuickAsMain = false;
  if(effArt === 'Vollaktion' || effArt === 'Übergreifende Aktion'){
    slot = 'full';
    fits = !a.fullUsed && !a.mainUsed && !a.quickUsed;
  }else if(effArt === 'Hauptaktion'){
    slot = 'main';
    fits = !a.fullUsed && !a.mainUsed;
  }else if(effArt === 'Schnellaktion'){
    if(!a.fullUsed && !a.quickUsed){
      slot = 'quick';
      fits = true;
    }else if(!a.fullUsed && !a.mainUsed){
      slot = 'main';
      fits = true;
      usesQuickAsMain = true;
    }else{
      slot = 'quick';
      fits = false;
    }
  }
  const accelArt = accelerateActionArt(baseArt);
  const canAccelerate = !accelerated && accelArt !== baseArt;
  let accelFits = false;
  if(canAccelerate){
    const ac = evaluateActionFit(a, baseArt, { accelerated: true });
    accelFits = ac.fits;
  }
  return {
    fits,
    cost,
    baseArt,
    effArt,
    slot,
    usesQuickAsMain,
    canAccelerate,
    accelArt,
    accelFits
  };
}

function findActiveInitiativeEntryForChar(charId){
  const tid = String(charId || '').trim();
  if(!tid) return null;
  const prefCid = getActiveInitiativeCampaignId();
  const prefSt = getCampaignInitiative(prefCid);
  if(prefSt.active){
    const entry = (prefSt.entries || []).find(e => e && e.charId === tid);
    if(entry) return { cid: prefCid, st: prefSt, entry };
  }
  const iniMap = CLOUD.registry?.initiatives || {};
  for(const cid of Object.keys(iniMap)){
    if(cid === prefCid) continue;
    const st = getCampaignInitiative(cid);
    if(!st.active) continue;
    const entry = (st.entries || []).find(e => e && e.charId === tid);
    if(entry) return { cid, st, entry };
  }
  return null;
}

export function checkInitiativeActionBudget(charId, actionArt, { accelerated = false } = {}){
  const tid = String(charId || '').trim();
  if(!tid) return { tracked: false, fits: true };
  if(tid === S?.charId && S?.iniAutoMode === 'manual') return { tracked: false, fits: true, manualMode: true };
  const found = findActiveInitiativeEntryForChar(tid);
  if(!found) return { tracked: false, fits: true };
  const { cid, st, entry } = found;
  const usage = getEntryActionUsage(entry.actions);
  const fit = evaluateActionFit(entry.actions, actionArt, { accelerated });
  return {
    tracked: true,
    cid,
    round: st.round,
    entryId: entry.id,
    entryName: entry.name,
    usage,
    ...fit
  };
}

function pushInitiativeActionsSync(cid, cur, entry){
  const now = Math.max(Date.now(), toInt(cur.updatedAtMs, 0) + 1);
  const normAct = normalizeEntryActions({ ...(entry.actions || {}), updatedAt: Math.max(now, toInt(entry.actions?.updatedAt, 0)) });
  entry.actions = normAct;
  if(canManageCampaign(cid)){
    commitInitiativeChange(cid, cur, { broadcast: true, pushRegistry: true });
    return;
  }
  cur.rev = toInt(cur.rev, 0) + 1;
  cur.updatedAtMs = now;
  if(!CLOUD.registry.initiatives || typeof CLOUD.registry.initiatives !== 'object') CLOUD.registry.initiatives = {};
  CLOUD.registry.initiatives[cid] = cur;
  saveRegistryLocal();
  sendLiveBroadcast({
    type: 'initiative_actions_sync',
    campaignId: cid,
    entryId: entry.id,
    charId: entry.charId || '',
    round: cur.round,
    actions: normAct,
    rev: cur.rev,
    senderTabId: LIVE_TAB_ID,
    tsMs: cur.updatedAtMs
  });
  syncCloudRegistry(true);
  updateInitiativeUI();
  if(D.open) hooks.renderDice?.();
}

export function spendInitiativeAction(charId, actionArt, { label = '', accelerated = false, force = false } = {}){
  const tid = String(charId || '').trim();
  if(!tid) return { ok: true, tracked: false };
  if(tid === S?.charId && S?.iniAutoMode === 'manual') return { ok: true, tracked: false, manualMode: true };
  const found = findActiveInitiativeEntryForChar(tid);
  if(!found) return { ok: true, tracked: false };
  const { cid } = found;
  const cur = getCampaignInitiative(cid);
  const e = cur.entries.find(x => x && x.charId === tid);
  if(!e) return { ok: true, tracked: false };
  const fit = evaluateActionFit(e.actions, actionArt, { accelerated });
  const now = Date.now();
  if(fit.cost <= 0){
    if(accelerated && label){
      const a = normalizeEntryActions(e.actions);
      a.updatedAt = now;
      a.history = [...(a.history || []), { art: fit.effArt, label: String(label).slice(0, 48), weight: 0, accelerated: true, overdrawn: false, ts: now }].slice(-12);
      e.actions = a;
      pushInitiativeActionsSync(cid, cur, e);
    }
    return { ok: true, tracked: true, spent: false, effArt: fit.effArt, cost: 0, usage: getEntryActionUsage(e.actions) };
  }
  if(!fit.fits && !force){
    return {
      ok: false,
      overflow: true,
      tracked: true,
      ...fit,
      usage: getEntryActionUsage(e.actions)
    };
  }
  const a = normalizeEntryActions(e.actions);
  if(fit.fits){
    if(fit.slot === 'full'){
      a.fullUsed = true;
      a.mainUsed = true;
      a.quickUsed = true;
      a.quickAsMain = false;
    }else if(fit.slot === 'main'){
      a.mainUsed = true;
      if(fit.usesQuickAsMain) a.quickAsMain = true;
    }else if(fit.slot === 'quick'){
      a.quickUsed = true;
    }
  }else{
    a.overdrawn = Math.min(20, toInt(a.overdrawn, 0) + 1);
    if(fit.slot === 'full'){ a.fullUsed = true; a.mainUsed = true; a.quickUsed = true; }
    else if(fit.slot === 'main'){ a.mainUsed = true; }
    else if(fit.slot === 'quick'){ a.quickUsed = true; }
  }
  a.updatedAt = now;
  a.history = [...(a.history || []), {
    art: fit.effArt,
    label: String(label || fit.effArt).slice(0, 48),
    weight: fit.cost,
    accelerated: Boolean(accelerated),
    overdrawn: !fit.fits,
    ts: now
  }].slice(-12);
  e.actions = a;
  pushInitiativeActionsSync(cid, cur, e);
  return {
    ok: true,
    tracked: true,
    spent: true,
    forced: !fit.fits,
    effArt: fit.effArt,
    cost: fit.cost,
    usesQuickAsMain: fit.usesQuickAsMain,
    usage: getEntryActionUsage(e.actions)
  };
}

export function toggleInitiativeEntryActionSlot(campId, entryId, slot){
  const cid = String(campId || getActiveInitiativeCampaignId() || 'default').trim() || 'default';
  const cur = getCampaignInitiative(cid);
  const e = cur.entries.find(x => x && x.id === entryId);
  if(!e || !canUserEditInitiativeEntry(e, cid)) return;
  const a = normalizeEntryActions(e.actions);
  if(slot === 'reset'){
    e.actions = { ...makeDefaultEntryActions(), updatedAt: Date.now() };
  }else if(slot === 'full'){
    if(a.fullUsed || (a.mainUsed && a.quickUsed)){
      e.actions = makeDefaultEntryActions();
    }else{
      a.fullUsed = true;
      a.mainUsed = true;
      a.quickUsed = true;
      a.quickAsMain = false;
      a.history = [...(a.history || []), { art: 'Vollaktion', label: 'Manuell (Vollaktion)', accelerated: false, overdrawn: false, ts: Date.now() }].slice(-12);
      e.actions = a;
    }
  }else if(slot === 'main'){
    if(a.mainUsed){
      a.mainUsed = false;
      a.fullUsed = false;
      a.quickAsMain = false;
    }else{
      a.mainUsed = true;
      a.history = [...(a.history || []), { art: 'Hauptaktion', label: 'Manuell (Hauptaktion)', accelerated: false, overdrawn: false, ts: Date.now() }].slice(-12);
    }
    e.actions = a;
  }else if(slot === 'quick'){
    if(a.quickUsed){
      a.quickUsed = false;
      a.fullUsed = false;
    }else{
      a.quickUsed = true;
      a.history = [...(a.history || []), { art: 'Schnellaktion', label: 'Manuell (Schnellaktion)', accelerated: false, overdrawn: false, ts: Date.now() }].slice(-12);
    }
    e.actions = a;
  }
  pushInitiativeActionsSync(cid, cur, e);
}

hooks.syncFxToIni = syncFxToIni;
hooks.pushFxRequest = pushFxRequest;
hooks.dropFxRequest = dropFxRequest;
hooks.listFxRequests = listFxRequests;
hooks.placeFxOnChar = placeFxOnChar;
hooks.clearPlacedFx = clearPlacedFx;
hooks.syncOwnCharToInitiative = syncOwnCharToInitiative;
hooks.checkInitiativeActionBudget = checkInitiativeActionBudget;
hooks.spendInitiativeAction = spendInitiativeAction;

export function adjustInitiativeEntryMod(campId, entryId, delta){
  const cid = String(campId || getActiveInitiativeCampaignId() || 'default').trim() || 'default';
  const cur = getCampaignInitiative(cid);
  const e = cur.entries.find(x => x.id === entryId);
  if(!e || !canUserEditInitiativeEntry(e, cid)) return;
  e.manualMod = toInt(e.manualMod, 0) + toInt(delta, 0);
  commitInitiativeChange(cid, cur);
}

export function resetInitiativeEntryMod(campId, entryId){
  const cid = String(campId || getActiveInitiativeCampaignId() || 'default').trim() || 'default';
  const cur = getCampaignInitiative(cid);
  const e = cur.entries.find(x => x.id === entryId);
  if(!e || !canUserEditInitiativeEntry(e, cid)) return;
  e.manualMod = 0;
  commitInitiativeChange(cid, cur);
}

export function toggleInitiativeEntryHidden(campId, entryId){
  const cid = String(campId || getActiveInitiativeCampaignId() || 'default').trim() || 'default';
  if(!canManageCampaign(cid)) return;
  const cur = getCampaignInitiative(cid);
  const e = cur.entries.find(x => x.id === entryId);
  if(!e) return;
  e.hidden = !e.hidden;
  commitInitiativeChange(cid, cur);
}

export function removeInitiativeEntry(campId, entryId){
  const cid = String(campId || getActiveInitiativeCampaignId() || 'default').trim() || 'default';
  if(!canManageCampaign(cid)) return;
  const cur = getCampaignInitiative(cid);
  cur.entries = cur.entries.filter(x => x.id !== entryId);
  if(cur.activeEntryId === entryId){
    const sorted = getSortedInitiativeEntries(cur, true);
    cur.activeEntryId = sorted[0]?.id || '';
  }
  commitInitiativeChange(cid, cur);
}

export function clearInitiativeEntries(campId = getActiveInitiativeCampaignId()){
  const cid = String(campId || 'default').trim() || 'default';
  if(!canManageCampaign(cid)) return;
  const cur = getCampaignInitiative(cid);
  wipeInitiativeContents(cur);
  commitInitiativeChange(cid, cur);
  toast('Initiative geleert. Sie bleibt leer, bis du neu startest.');
}

let lastOwnIniSyncSig = '';
const iniOpen = new Set();
export function toggleIniExpand(id){
  const key = String(id || '');
  if(iniOpen.has(key)) iniOpen.delete(key); else iniOpen.add(key);
  updateInitiativeUI();
}
export function sheetVitals(sheet){
  const se = sheet?.statusEffects || {};
  const sec = sheet?.secondary || {};
  const statuses = [];
  const seen = new Set();
  STATUS_DEFS.forEach(d => {
    if(se[d.k]?.active){
      seen.add(d.k);
      const n = Math.max(1, toInt(se[d.k].stacks, 1));
      statuses.push(n > 1 ? `${d.name} ×${n}` : d.name);
    }
  });
  (Array.isArray(sheet?.customStatusDefs) ? sheet.customStatusDefs : []).forEach(cd => {
    if(!cd || !cd.k || seen.has(cd.k) || !se[cd.k]?.active) return;
    seen.add(cd.k);
    const n = Math.max(1, toInt(se[cd.k].stacks, 1));
    const nm = String(cd.name || cd.k).trim();
    statuses.push(n > 1 ? `${nm} ×${n}` : nm);
  });
  return {
    lp: toInt(sec.lpCurrent, 0), mlp: toInt(sec.mlpCurrent, 0),
    ap: toInt(sec.apCurrent, 0), map: toInt(sec.mapCurrent, 0),
    status: statuses
  };
}
export function syncOwnCharToInitiative(sheet = S){
  if(UI.inLobby || CLOUD.viewingRemote || !sheet || !sheet.charId) return;
  const cid = isEnemySheet(sheet) ? getActiveInitiativeCampaignId() : getCharCampaignId(sheet.charId);
  const initMap = CLOUD.registry?.initiatives;
  if(!initMap || typeof initMap !== 'object') return;
  const targetCampIds = [];
  Object.entries(initMap).forEach(([campId, st]) => {
    if(st && Array.isArray(st.entries) && st.entries.some(e => e && e.charId === sheet.charId)){
      targetCampIds.push(campId);
    }
  });
  if(!targetCampIds.length) return;
  const parts = computeSheetIniParts(sheet);
  const dispName = String(sheet.profile?.name || '').trim();
  const vit = sheetVitals(sheet);
  const sig = `${sheet.charId}|${parts.baseIni}|${parts.statusIni}|${parts.statusNote}|${dispName}|${vit.lp}|${vit.mlp}|${vit.ap}|${vit.map}|${vit.status.join(',')}`;
  if(sig === lastOwnIniSyncSig) return;
  lastOwnIniSyncSig = sig;

  let anyChanged = false;
  targetCampIds.forEach(campId => {
    const cur = getCampaignInitiative(campId);
    let campChanged = false;
    cur.entries.forEach(e => {
      if(e.charId !== sheet.charId) return;
      if(e.baseIni !== parts.baseIni || e.statusIni !== parts.statusIni || e.statusNote !== parts.statusNote || JSON.stringify(e.vitals || null) !== JSON.stringify(vit)){
        e.baseIni = parts.baseIni;
        e.statusIni = parts.statusIni;
        e.statusNote = parts.statusNote;
        e.vitals = vit;
        campChanged = true;
      }
    });
    if(campChanged){
      anyChanged = true;
      cur.rev = toInt(cur.rev, 0) + 1;
      cur.updatedAtMs = Math.max(Date.now(), toInt(cur.updatedAtMs, 0) + 1);
      CLOUD.registry.initiatives[campId] = cur;
      sendLiveBroadcast({
        type: 'initiative_char_sync',
        campaignId: campId,
        charId: sheet.charId,
        baseIni: parts.baseIni,
        statusIni: parts.statusIni,
        statusNote: parts.statusNote,
        vitals: vit,
        rev: cur.rev,
        senderTabId: LIVE_TAB_ID,
        tsMs: cur.updatedAtMs
      });
    }
  });
  if(anyChanged){
    saveRegistryLocal();
    syncCloudRegistry(true);
    updateInitiativeUI();
  }
}

export function handleInitiativeLiveEvent(rawObj, isRealtimePush = false){
  if(!rawObj || typeof rawObj !== 'object') return;
  if(rawObj.senderTabId === LIVE_TAB_ID) return;
  const cid = String(rawObj.campaignId || 'default').trim() || 'default';
  if(!CLOUD.registry.initiatives || typeof CLOUD.registry.initiatives !== 'object') CLOUD.registry.initiatives = {};

  if(rawObj.type === 'initiative_live_ping'){
    syncCloudRegistry(false);
    return;
  }

  if(rawObj.type === 'initiative_live' && rawObj.state && typeof rawObj.state === 'object'){
    const prev = getCampaignInitiative(cid);
    const inc = normalizeInitiativeState(rawObj.state);
    if(rawObj.rev !== undefined && inc.rev === 0) inc.rev = Math.max(0, toInt(rawObj.rev, 0));
    const prevRev = toInt(prev.rev, 0), incRev = toInt(inc.rev, 0);
    if(incRev > 0 && prevRev > 0 && incRev < prevRev) return;
    if(incRev === prevRev && inc.updatedAtMs && prev.updatedAtMs && inc.updatedAtMs < prev.updatedAtMs) return;
    if(toInt(prev.wipedAt,0) && inc.entries.length && toInt(prev.wipedAt,0) >= toInt(inc.wipedAt,0) && toInt(prev.wipedAt,0) >= toInt(inc.updatedAtMs,0)) return;
    // Gestrippte Avatare lokal wieder aus prev / CLOUD.list / S ergänzen
    const prevAvById = new Map((prev.entries || []).filter(e => e && e.avatar).map(e => [e.id, e.avatar]));
    const prevAvByChar = new Map((prev.entries || []).filter(e => e && e.charId && e.avatar).map(e => [e.charId, e.avatar]));
    inc.entries.forEach(e => {
      if(!e.avatar){
        e.avatar = prevAvById.get(e.id) || (e.charId ? prevAvByChar.get(e.charId) : '') || getLiveEntryAvatar(e) || '';
      }
    });
    const justActivated = !prev.active && inc.active;
    CLOUD.registry.initiatives[cid] = inc;
    saveRegistryLocal();
    let needHeader = false, needMain = false;
    const expiredAll = [], triggerAll = [], reminderAll = [];
    const tickEventsMap = rawObj.tickEvents && typeof rawObj.tickEvents === 'object' ? rawObj.tickEvents : null;
    inc.entries.forEach(e => {
      if(e.charId !== S.charId) return;
      const entryTicks = tickEventsMap && Array.isArray(tickEventsMap[e.id]) ? tickEventsMap[e.id] : [];
      const res = mirrorEntryFx(e, S, entryTicks.length ? { fromTick: true, tickEvents: entryTicks } : {});
      if(res.changed || res.expiredStatuses.length){ needHeader = true; needMain = true; }
      if(res.expiredStatuses.length) expiredAll.push(...res.expiredStatuses);
      if(res.triggerNotes?.length) triggerAll.push(...res.triggerNotes);
      if(res.reminders?.length) reminderAll.push(...res.reminders);
    });
    if(needHeader){
      hooks.renderHeader?.();
      if(!CLOUD.viewingRemote && !UI.inLobby && UI.sheetLoaded) save(true);
      if(needMain && !CLOUD.viewingRemote && !UI.inLobby && UI.sheetLoaded){
        broadcastSheetResources(S, { force: true });
        broadcastSheetStatuses(S);
      }
    }
    if(needMain){ hooks.renderMain?.(); }
    if(expiredAll.length) toast(`⏱ Statuseffekt abgelaufen: ${[...new Set(expiredAll)].join(', ')}`);
    else if(triggerAll.length) toast(`⚡ Statuseffekt: ${[...new Set(triggerAll)].join(' • ')}`);
    else if(reminderAll.length) toast(reminderAll[0], 4500);
    updateInitiativeUI();
    if(D.open) hooks.renderDice?.();
    if(isRealtimePush && justActivated && cid === getActiveInitiativeCampaignId()){
      toast('⚡ Spielleitung hat die Initiative-Reihenfolge aktiviert!');
    }
    return;
  }

  if(rawObj.type === 'initiative_actions_sync' && (rawObj.entryId || rawObj.charId)){
    const cur = getCampaignInitiative(cid);
    const incRound = toInt(rawObj.round, 0);
    if(incRound > 0 && cur.round > 0 && incRound < cur.round) return;
    const normAct = normalizeEntryActions(rawObj.actions);
    const incTs = Math.max(toInt(normAct.updatedAt, 0), toInt(rawObj.tsMs, 0));
    if(incTs && !normAct.updatedAt) normAct.updatedAt = incTs;
    let hit = false;
    cur.entries.forEach(e => {
      if((rawObj.entryId && e.id === rawObj.entryId) || (rawObj.charId && e.charId === rawObj.charId)){
        if(incTs > 0 && toInt(e.actions?.updatedAt, 0) > incTs) return;
        e.actions = normAct;
        hit = true;
      }
    });
    if(hit){
      if(canManageCampaign(cid)){
        commitInitiativeChange(cid, cur, { broadcast:true, pushRegistry:true });
      }else{
        cur.rev = Math.max(toInt(cur.rev, 0), toInt(rawObj.rev, 0));
        cur.updatedAtMs = Math.max(cur.updatedAtMs, toInt(rawObj.tsMs, Date.now()));
        CLOUD.registry.initiatives[cid] = cur;
        saveRegistryLocal();
        updateInitiativeUI();
        if(D.open) hooks.renderDice?.();
      }
    }
    return;
  }

  if(rawObj.type === 'initiative_fx_sync' && rawObj.charId){
    const cur = getCampaignInitiative(cid);
    const normFx = normalizeInitiativeEntry({ id:'tmp', fx: rawObj.fx })?.fx || [];
    let hit = false;
    cur.entries.forEach(e => {
      if(e.charId !== rawObj.charId) return;
      e.fx = normFx;
      hit = true;
    });
    if(hit){
      if(canManageCampaign(cid)){
        commitInitiativeChange(cid, cur, { broadcast:true, pushRegistry:true });
      }else{
        cur.updatedAtMs = Math.max(cur.updatedAtMs, toInt(rawObj.tsMs, Date.now()));
        CLOUD.registry.initiatives[cid] = cur;
        saveRegistryLocal();
        updateInitiativeUI();
      }
    }
    return;
  }

  if(rawObj.type === 'initiative_char_sync' && rawObj.charId){
    const cur = getCampaignInitiative(cid);
    let hit = false;
    cur.entries.forEach(e => {
      if(e.charId !== rawObj.charId) return;
      e.baseIni = toInt(rawObj.baseIni, e.baseIni);
      e.statusIni = toInt(rawObj.statusIni, 0);
      e.statusNote = String(rawObj.statusNote || '').trim();
      if(rawObj.vitals && typeof rawObj.vitals === 'object'){
        e.vitals = {
          lp: toInt(rawObj.vitals.lp, e.vitals?.lp || 0),
          mlp: toInt(rawObj.vitals.mlp, e.vitals?.mlp || 0),
          ap: toInt(rawObj.vitals.ap, e.vitals?.ap || 0),
          map: toInt(rawObj.vitals.map, e.vitals?.map || 0),
          status: Array.isArray(rawObj.vitals.status) ? rawObj.vitals.status.map(s => String(s || '')).filter(Boolean).slice(0, 12) : (e.vitals?.status || [])
        };
      }
      hit = true;
    });
    if(hit){
      cur.rev = Math.max(toInt(cur.rev, 0), toInt(rawObj.rev, 0));
      cur.updatedAtMs = Math.max(cur.updatedAtMs, toInt(rawObj.tsMs, Date.now()));
      CLOUD.registry.initiatives[cid] = cur;
      saveRegistryLocal();
      updateInitiativeUI();
    }
  }
}

function renderEntryActionBudgetHtml(e, cid, { compact = false } = {}){
  const u = getEntryActionUsage(e.actions);
  const canEdit = canUserEditInitiativeEntry(e, cid);
  const histLines = (u.history || []).map(h => `• ${h.label || h.art} (${h.art}${h.accelerated ? ', beschl.' : ''}${h.overdrawn ? ', Override' : ''})`);
  const baseTip = `Runden-Aktionen: ${u.remaining.toFixed(1)} / 1.0 frei (Verbraucht: ${u.used.toFixed(1)})${u.overdrawn ? ` · ${u.overdrawn}× überzogen` : ''}${histLines.length ? '\n' + histLines.join('\n') : ''}`;
  if(compact){
    const tag = (slot, lbl, used, tip, isQuick = false) => {
      const cls = used ? 'is-used' : (isQuick ? 'is-quick' : 'is-main');
      return canEdit
        ? `<button type="button" data-action="ini-action-slot" data-camp="${esc(cid)}" data-id="${esc(e.id)}" data-slot="${slot}" data-tip="${esc(tip)}" class="st-ab-mini-tag cursor-pointer ${cls}">${lbl}</button>`
        : `<span data-tip="${esc(tip)}" class="st-ab-mini-tag ${cls}">${lbl}</span>`;
    };
    const overBadge = u.overdrawn ? `<span data-tip="${esc(baseTip)}" class="st-ab-mini-tag is-over">!+${u.overdrawn}</span>` : '';
    return `<div class="st-ab-mini">${tag('main', u.fullUsed ? 'V' : 'H', u.mainUsed, `Hauptaktion (0.6)${u.quickAsMain ? ' – durch 2. Schnellaktion belegt' : ''}\n${baseTip}`, false)}${tag('quick', 'S', u.quickUsed, `Schnellaktion (0.4)\n${baseTip}`, true)}${overBadge}</div>`;
  }
  const mainCls = u.mainUsed ? 'is-used' : 'is-main';
  const quickCls = u.quickUsed ? 'is-used' : 'is-quick';
  const mainLbl = u.fullUsed
    ? `${icon('close', 'w-2.5 h-2.5')}<span>Vollaktion (1.0)</span>`
    : (u.mainUsed
      ? `${icon('close', 'w-2.5 h-2.5')}<span>${u.quickAsMain ? 'Schnell (als Haupt)' : 'Haupt · 0.6'}</span>`
      : `<span>Haupt · 0.6</span>`);
  const quickLbl = u.quickUsed
    ? `${icon('close', 'w-2.5 h-2.5')}<span>Schnell · 0.4</span>`
    : `<span>Schnell · 0.4</span>`;
  const segWrap = u.fullUsed
    ? (canEdit
      ? `<button type="button" data-action="ini-action-slot" data-camp="${esc(cid)}" data-id="${esc(e.id)}" data-slot="full" data-tip="${esc('Vollaktion verbraucht (1.0) – klicken zum Freigeben\n' + baseTip)}" class="st-ab-slot is-used flex-1 cursor-pointer">${mainLbl}</button>`
      : `<span data-tip="${esc(baseTip)}" class="st-ab-slot is-used flex-1">${mainLbl}</span>`)
    : `<div class="st-ab-grid">
        ${canEdit
          ? `<button type="button" data-action="ini-action-slot" data-camp="${esc(cid)}" data-id="${esc(e.id)}" data-slot="main" data-tip="${esc((u.mainUsed ? 'Hauptaktion (0.6) verbraucht – klicken zum Freigeben' : 'Hauptaktion (0.6) frei – klicken zum Verbrauchen') + '\n' + baseTip)}" class="st-ab-slot cursor-pointer ${mainCls}">${mainLbl}</button>`
          : `<span data-tip="${esc(baseTip)}" class="st-ab-slot ${mainCls}">${mainLbl}</span>`}
        ${canEdit
          ? `<button type="button" data-action="ini-action-slot" data-camp="${esc(cid)}" data-id="${esc(e.id)}" data-slot="quick" data-tip="${esc((u.quickUsed ? 'Schnellaktion (0.4) verbraucht – klicken zum Freigeben' : 'Schnellaktion (0.4) frei – klicken zum Verbrauchen') + '\n' + baseTip)}" class="st-ab-slot cursor-pointer ${quickCls}">${quickLbl}</button>`
          : `<span data-tip="${esc(baseTip)}" class="st-ab-slot ${quickCls}">${quickLbl}</span>`}
      </div>`;
  const remCls = u.overdrawn ? 'is-over' : (u.remaining <= 0 ? 'is-empty' : '');
  return `<div class="st-ab-bar">
    ${segWrap}
    ${canEdit && !u.fullUsed ? `<button type="button" data-action="ini-action-slot" data-camp="${esc(cid)}" data-id="${esc(e.id)}" data-slot="full" data-tip="Vollaktion (1.0) direkt als verbraucht markieren" class="st-ab-full-btn">V</button>` : ''}
    <span data-tip="${esc(baseTip)}" class="st-ab-rem ${remCls}">${u.overdrawn ? `${icon('alertTriangle', 'w-3 h-3')}<span>+${u.overdrawn}</span>` : `${u.remaining.toFixed(1)}`}</span>
    ${canEdit && (u.used > 0 || u.overdrawn > 0) ? `<button type="button" data-action="ini-action-reset" data-camp="${esc(cid)}" data-id="${esc(e.id)}" aria-label="Aktionsbudget zurücksetzen" data-tip="Aktionsbudget dieser Runde zurücksetzen" class="st-ab-reset">${icon('rotateCcw', 'w-3 h-3')}</button>` : ''}
  </div>`;
}

export function renderInitiativeBodyHtml(campId = getActiveInitiativeCampaignId(), { inWindow = false } = {}){
  const cid = String(campId || 'default').trim() || 'default';
  const isGm = canManageCampaign(cid);
  const st = getCampaignInitiative(cid);
  const campObj = getCampaigns().find(c => c.id === cid);
  const campName = campObj?.name || 'Kampagne';
  const sorted = getSortedInitiativeEntries(st, isGm);
  const activeEntry = sorted.find(e => e.id === st.activeEntryId) || null;

  const gmControlsHtml = isGm ? `<div class="space-y-2 pb-2 border-b bdr-line">
    <div class="flex flex-wrap items-center gap-1.5">
      <button type="button" data-action="ini-toggle-active" data-camp="${esc(cid)}" class="btn py-1 px-2.5 text-xs ${st.active ? 'btn-err' : 'btn-ok'}">${icon(st.active ? 'stop' : 'play', 'w-3.5 h-3.5')}<span>${st.active ? 'Beenden' : 'Aktivieren'}</span></button>
      <button type="button" data-action="ini-load-heroes" data-camp="${esc(cid)}" data-tip="Alle Spielercharaktere dieser Kampagne laden" class="btn py-1 px-2 text-xs bdr-acc bg-acc-soft text-acc">${icon('users', 'w-3.5 h-3.5')}<span>Helden</span></button>
      <button type="button" data-action="ini-open-add-picker" data-camp="${esc(cid)}" aria-haspopup="menu" data-tip="NSCs, Vorlagen oder Charaktere (auch aus anderen Kampagnen) hinzufügen" class="btn py-1 px-2 text-xs" style="border-color:var(--st-npc-b);background:var(--st-npc-s);color:var(--st-npc)">${icon('npc', 'w-3.5 h-3.5')}<span>NSC / Vorlage</span></button>
      <button type="button" data-action="ini-toggle-custom" class="btn py-1 px-2 text-xs ${INI.addCustomOpen ? 'btn-pri' : ''}">${icon('plus', 'w-3.5 h-3.5')}<span>Frei</span></button>
      <button type="button" data-action="ini-refresh-all" data-camp="${esc(cid)}" aria-label="Werte abgleichen" data-tip="Alle verknüpften Bögen (inkl. Konzentriert/Abgelenkt ±10) frisch aus der Cloud abgleichen" class="btn btn-ghost !w-[30px] !h-[30px] !p-0">${icon('refresh', 'w-3.5 h-3.5')}</button>
      ${st.entries.length ? `<button type="button" data-action="ini-clear" data-camp="${esc(cid)}" aria-label="Alle Teilnehmer entfernen" data-tip="Alle Teilnehmer aus der Liste entfernen" class="btn btn-ghost !w-[30px] !h-[30px] !p-0 hover:text-[var(--st-danger)]">${icon('trash', 'w-3.5 h-3.5')}</button>` : ''}
    </div>
    ${INI.addCustomOpen ? `<div class="p-2.5 rounded-lg st-subtle-box space-y-2 text-xs">
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-end">
        <div class="sm:col-span-6 min-w-0">
          <label class="block text-[10px] font-semibold t-mut mb-0.5">Name</label>
          <input data-ini-custom="name" type="text" value="${esc(INI.customName)}" placeholder="z.B. Stadtwache #1" class="inp w-full py-1 px-2 text-xs font-semibold"/>
        </div>
        <div class="sm:col-span-3 min-w-0">
          <label class="block text-[10px] font-semibold t-mut mb-0.5">Initiative</label>
          <input data-ini-custom="ini" type="text" inputmode="numeric" value="${esc(INI.customIni)}" placeholder="0" class="inp w-full py-1 px-2 text-xs font-bold text-center tabular"/>
        </div>
        <div class="sm:col-span-3 flex items-center gap-1">
          <button type="button" data-action="ini-add-custom" data-camp="${esc(cid)}" class="btn btn-ok w-full py-1 px-2 text-xs">${icon('plus', 'w-3.5 h-3.5')}<span>Einfügen</span></button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
        <button type="button" data-action="ini-custom-toggle-enemy" class="btn py-0.5 px-2 text-[11px] ${INI.customIsEnemy ? '' : 'bdr-acc bg-acc-soft text-acc'}" style="${INI.customIsEnemy ? 'border-color:var(--st-npc-b);background:var(--st-npc-s);color:var(--st-npc)' : ''}">${icon(INI.customIsEnemy ? 'lock' : 'npc', 'w-3 h-3')}<span>${INI.customIsEnemy ? 'Verborgener NSC (INI verdeckt)' : 'Sichtbarer NSC (INI sichtbar)'}</span></button>
        <button type="button" data-action="ini-custom-toggle-hidden" class="btn py-0.5 px-2 text-[11px]" style="${INI.customHidden ? 'border-color:var(--st-warn-b);background:var(--st-warn-s);color:var(--st-warn)' : ''}">${icon(INI.customHidden ? 'eyeOff' : 'eye', 'w-3 h-3')}<span>${INI.customHidden ? 'Verborgen (Hinterhalt)' : 'In Reihenfolge sichtbar'}</span></button>
      </div>
    </div>` : ''}
    ${sorted.length ? `<div class="flex flex-wrap items-center justify-between gap-1.5 pt-1">
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="st-chip is-warn tabular font-bold">Runde ${st.round}</span>
        ${activeEntry ? `<span class="text-xs font-bold truncate max-w-[165px] inline-flex items-center gap-1">${icon('play', 'w-3 h-3')}<span class="truncate">${esc(activeEntry.name)}</span></span>` : ''}
      </div>
      <div class="flex items-center gap-1">
        <button type="button" data-action="ini-step" data-camp="${esc(cid)}" data-delta="-1" aria-label="Vorheriger Zug" data-tip="Vorheriger Zug" class="btn !w-7 !h-7 !p-0">${icon('chevronLeft', 'w-3.5 h-3.5')}</button>
        <button type="button" data-action="ini-step" data-camp="${esc(cid)}" data-delta="1" data-tip="Nächster Zug in der Reihenfolge" class="btn btn-pri py-1 px-2.5 text-xs"><span>Weiter</span>${icon('chevronRight', 'w-3.5 h-3.5')}</button>
        <button type="button" data-action="ini-reset-round" data-camp="${esc(cid)}" aria-label="Auf Runde 1 zurücksetzen" data-tip="Auf Runde 1 &amp; ersten Platz zurücksetzen" class="btn btn-ghost !w-7 !h-7 !p-0">${icon('rotateCcw', 'w-3.5 h-3.5')}</button>
      </div>
    </div>` : ''}
  </div>` : (st.active ? `<div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b bdr-line text-xs">
    <div class="flex items-center gap-1.5 min-w-0">
      <span class="st-chip is-warn tabular font-bold shrink-0">Runde ${st.round}</span>
      ${activeEntry ? `<span class="font-bold truncate inline-flex items-center gap-1">${icon('play', 'w-3 h-3')}<span class="truncate">${esc(activeEntry.name)}</span></span>` : '<span class="t-mut font-medium">Initiative aktiv</span>'}
    </div>
    <button type="button" data-action="ini-refresh-all" data-camp="${esc(cid)}" aria-label="Initiative-Werte abgleichen" data-tip="Initiative-Werte abgleichen" class="btn btn-ghost !w-7 !h-7 !p-0 shrink-0">${icon('refresh', 'w-3.5 h-3.5')}</button>
  </div>` : '');

  const hasLocalSheet = Boolean(!UI.inLobby && S?.charId);
  const iniManual = hasLocalSheet && S.iniAutoMode === 'manual';
  const autoTrackerBannerHtml = hasLocalSheet ? `<div class="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px]" style="${iniManual ? 'border-color:var(--st-warn-b);background:var(--st-warn-s);color:var(--st-warn)' : 'border-color:var(--st-info-b);background:var(--st-info-s);color:var(--st-info)'}">
    <div class="flex items-center gap-2 min-w-0 flex-1">
      ${icon(iniManual ? 'hand' : 'bolt', 'w-3.5 h-3.5')}
      <div class="min-w-0 leading-tight">
        <div class="font-bold">${iniManual ? 'Auto-Tracker aus (Manuell)' : 'Auto-Tracker aktiv'}</div>
        <div class="text-[10px] t-mut truncate">${iniManual ? 'Keine automatischen Änderungen an deinem Bogen.' : 'Aktionsbudget, Timer &amp; Trigger laufen automatisch.'}</div>
      </div>
    </div>
    <button type="button" data-action="toggle-ini-automode" data-tip="${iniManual ? 'Automatische Initiative-Tracker wieder einschalten' : 'Alle automatischen Initiative-Tracker für deinen Bogen abschalten (reiner manueller Modus)'}" class="btn py-0.5 px-2 text-[10px] font-bold shrink-0 ${iniManual ? 'btn-ok' : ''}" style="${iniManual ? '' : 'border-color:var(--st-warn-b);background:var(--st-warn-s);color:var(--st-warn)'}">${iniManual ? 'Auto ein' : 'Manuell'}</button>
  </div>` : '';

  const rowsHtml = !st.active && !isGm
    ? `<div class="subcard border-dashed py-6 px-4 text-center text-xs t-mut">Die Spielleitung hat aktuell keine Initiative-Reihenfolge für „${esc(campName)}“ aktiviert.</div>`
    : !sorted.length
      ? `<div class="subcard border-dashed py-6 px-4 text-center text-xs t-mut">${isGm ? 'Noch keine Teilnehmer. Oben <strong>Helden</strong> oder <strong>NSC / Vorlage</strong> hinzufügen.' : 'Noch keine sichtbaren Teilnehmer.'}</div>`
      : `<div class="space-y-1.5">${sorted.map((e, idx) => {
          const isCur = !st.atPhaseEnd && st.activeEntryId === e.id;
          const isOwn = Boolean(!UI.inLobby && S?.charId && e.charId === S.charId);
          const hideVal = Boolean(e.isEnemy && !isGm);
          const tot = getEntryTotalIni(e);
          const av = getLiveEntryAvatar(e);
          const canViewSheet = Boolean(e.charId && (!e.isEnemy || isGm || canViewEnemySheet(e.charId)));
          const canTargetDice = Boolean(e.charId && !isOwn && (!e.hidden || isGm));
          const breakParts = [];
          if(!hideVal){
            breakParts.push(`Basis ${fmtSign(e.baseIni)}`);
            if(e.statusIni || e.statusNote) breakParts.push(e.statusNote || `Status ${fmtSign(e.statusIni)}`);
            if(e.manualMod) breakParts.push(`Mod ${fmtSign(e.manualMod)}`);
          }
          const rowCls = [
            'st-ini-row',
            isCur ? 'is-active' : '',
            !isCur && e.isEnemy ? 'is-npc' : '',
            !isCur && !e.isEnemy && isOwn ? 'is-own' : '',
            e.hidden ? 'is-hidden' : ''
          ].filter(Boolean).join(' ');
          return `<div class="${rowCls}">
            <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0">
              <div class="flex items-center gap-2 min-w-0 flex-1">
                ${isGm
                  ? `<button type="button" data-action="ini-set-active" data-camp="${esc(cid)}" data-id="${esc(e.id)}" aria-label="Als aktiven Zug setzen" data-tip="Als aktiven Zug setzen" class="w-6 h-6 rounded-md font-bold text-[11px] shrink-0 flex items-center justify-center cursor-pointer border" style="${isCur ? 'background:var(--st-warn);color:#0f172a;border-color:transparent' : 'background:var(--st-subtle);border-color:var(--bdr);color:var(--mut)'}">${isCur ? icon('play', 'w-3 h-3') : (idx + 1)}</button>`
                  : `<span class="w-6 h-6 rounded-md font-bold text-[11px] shrink-0 flex items-center justify-center border" style="${isCur ? 'background:var(--st-warn);color:#0f172a;border-color:transparent' : 'background:var(--st-subtle);border-color:var(--bdr);color:var(--mut)'}">${isCur ? icon('play', 'w-3 h-3') : (idx + 1)}</span>`}
                <div class="st-entity-av !w-7 !h-7 ${e.isEnemy ? 'is-npc' : ''}">${safeImgUrl(av) ? `<img src="${esc(safeImgUrl(av))}" alt=""/>` : icon(e.isEnemy ? 'npc' : 'user', 'w-3.5 h-3.5')}</div>
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1 min-w-0">
                    <span class="font-bold text-xs truncate">${esc(e.name)}</span>
                    ${isCur ? `<span class="st-chip is-warn !py-0 !px-1.5 !text-[9px] font-bold uppercase shrink-0">Am Zug</span>` : ''}
                    ${isOwn ? `<span class="st-chip is-acc !py-0 !px-1.5 !text-[9px] font-bold shrink-0">Du</span>` : ''}
                    ${isOwn ? `<button type="button" data-action="toggle-ini-automode" data-tip="${iniManual ? 'Alle automatischen Initiative-Tracker sind AUS (klicken zum Einschalten)' : 'Auto-Tracker aktiv (klicken zum Abschalten für rein manuellen Modus)'}" class="st-chip ${iniManual ? 'is-warn' : 'is-ok'} !py-0 !px-1.5 !text-[9px] cursor-pointer shrink-0">${iniManual ? 'Manuell' : 'Auto'}</button>` : ''}
                    ${e.isEnemy ? `<span class="st-badge-npc">NSC</span>` : ''}
                    ${(e.fx||[]).slice(0,4).map(f=>{const isSt=Array.isArray(f.statusEffects)&&f.statusEffects.length>0;return `<span data-tip="${esc(`${f.name} · ${fxLeftLabel(f)}`)}" class="st-chip ${isSt?'is-info':''} !py-0 !px-1.5 !text-[9px] shrink-0">${icon(isSt?'sparkles':'clock','w-2.5 h-2.5')}<span>${esc(f.name)} · ${f.left}</span></span>`;}).join('')}${(e.fx||[]).length>4?`<span class="text-[9px] font-semibold t-mut">+${(e.fx||[]).length-4}</span>`:''}
                    ${e.hidden && isGm ? `<span class="st-chip !py-0 !px-1.5 !text-[9px] shrink-0">${icon('eyeOff', 'w-2.5 h-2.5')}<span>Verborgen</span></span>` : ''}
                  </div>
                  <div class="text-[10px] t-mut truncate">
                    ${hideVal
                      ? `<span class="inline-flex items-center gap-1">${icon('lock', 'w-2.5 h-2.5')}<span>Initiative verborgen (SL)</span></span>`
                      : `<span>${esc(breakParts.join(' • '))}</span>`}
                  </div>
                </div>
              </div>
              <div class="flex items-center justify-end gap-1 ml-auto shrink-0">
                ${!hideVal
                  ? `<span class="st-ini-val${e.statusIni ? ' is-mod' : ''}" data-tip="${esc(breakParts.join(' • '))}">${fmtSign(tot)}</span>`
                  : `<span class="st-ini-val is-locked" data-tip="Initiative verborgen">${icon('lock', 'w-3 h-3')}</span>`}
                ${canTargetDice ? `<button type="button" data-action="ini-target-dice" data-id="${esc(e.charId)}" aria-label="Als Ziel wählen" data-tip="${esc(e.name)} direkt als Ziel im Würfelassistenten auswählen" class="st-ini-act-btn">${icon('target', 'w-3.5 h-3.5')}</button>` : ''}
                ${canViewSheet ? `<a href="?char=${encodeURIComponent(e.charId)}${(isGm && e.isEnemy) ? '' : '&amp;view=1'}" data-action="${(isGm && e.isEnemy) ? 'cloud-edit-char' : 'cloud-view-char'}" data-id="${esc(e.charId)}" aria-label="Bogen öffnen" data-tip="Bogen von ${esc(e.name)} öffnen (Mittelklick = neuer Tab)" class="st-ini-act-btn">${icon('eye', 'w-3.5 h-3.5')}</a>` : ''}
                <button type="button" data-action="ini-expand" data-id="${esc(e.id)}" aria-label="Details umschalten" data-tip="LP, Ressourcen und Statuseffekte" class="st-ini-act-btn">${icon(iniOpen.has(e.id)?'chevronDown':'chevronRight', 'w-3.5 h-3.5')}</button>
                ${isGm ? `<button type="button" data-action="ini-toggle-hidden" data-camp="${esc(cid)}" data-id="${esc(e.id)}" aria-label="${e.hidden ? 'Sichtbar schalten' : 'Verbergen'}" data-tip="${e.hidden ? 'Für Spieler sichtbar schalten' : 'Vor Spielern verbergen'}" class="st-ini-act-btn">${icon(e.hidden ? 'eyeOff' : 'eye', 'w-3.5 h-3.5')}</button>
                <button type="button" data-action="ini-remove" data-camp="${esc(cid)}" data-id="${esc(e.id)}" aria-label="Entfernen" data-tip="Aus Initiative entfernen" class="st-ini-act-btn is-danger">${icon('close', 'w-3.5 h-3.5')}</button>` : ''}
              </div>
            </div>
            ${renderEntryActionBudgetHtml(e, cid, { compact: false })}
            ${iniOpen.has(e.id) ? `<div class="ini-detail">${(() => { const v = e.charId === S.charId ? sheetVitals(S) : e.vitals; const fxTags = (e.fx || []).map(f => `<span class="st-chip is-info !text-[10px]" data-tip="${esc(fxLeftLabel(f))}">${icon('clock','w-3 h-3')}<span>${esc(f.name)} (${esc(fxLeftLabel(f))})</span></span>`).join(''); if(!v) return (fxTags || '<span class="text-[10px] t-mut">Noch keine Werte synchronisiert.</span>'); const pools=[['LP','v-lp',v.lp],['mLP','v-mlp',v.mlp],['AP','v-ap',v.ap],['mAP','v-map',v.map]].map(([l,cls,n])=>`<span class="st-vital-chip ${cls}" data-tip="${l} aktuell"><span>${l}</span><strong>${n}</strong></span>`).join(''); const stChips=(v.status||[]).map(s=>`<span class="st-chip is-warn !text-[10px]" data-tip="${esc(s)}">${esc(s)}</span>`).join(''); return pools + fxTags + (stChips || (!fxTags ? '<span class="text-[10px] t-mut" data-tip="Aktive Statuseffekte">Keine Statuseffekte</span>' : '')); })()}</div>` : ''}
          </div>`;
        }).join('')}${sorted.length?`<button type="button" data-action="ini-set-phase-end" data-camp="${esc(cid)}" class="w-full rounded-lg border px-2 py-1.5 text-xs font-bold cursor-pointer transition-colors" style="${st.atPhaseEnd?'border-color:var(--st-warn-b);background:var(--st-warn-s);color:var(--st-warn)':'border-style:dashed;border-color:var(--bdr);background:transparent;color:var(--mut)'}">Rundenende${st.atPhaseEnd?' · aktiv':''}</button>`:''}</div>`;

  const statusHintHtml = `<div class="text-[10px] t-mut pt-1">Runden-Timer zählen am <strong>Rundenende</strong> herunter; Aktionsbudgets (Haupt 0.6 + Schnell 0.4 = Voll 1.0) setzen sich zu Beginn der nächsten Runde zurück.</div>`;
  const listWrapCls = inWindow
    ? (isMobileLayout() ? 'min-w-0 max-w-full overflow-x-hidden' : 'flex-1 min-h-0 min-w-0 max-w-full overflow-y-auto overflow-x-hidden overscroll-contain pr-0.5')
    : (isMobileLayout() ? 'min-w-0 max-w-full overflow-x-hidden' : 'ini-list-cap min-w-0 max-w-full overflow-y-auto overflow-x-hidden overscroll-contain pr-0.5');

  return `${gmControlsHtml}${autoTrackerBannerHtml}<div data-scroll-key="iniList" class="${listWrapCls}">${rowsHtml}</div>${statusHintHtml}`;
}

export function renderInitiativeCompactOverlayHtml(campId = getActiveInitiativeCampaignId()){
  const cid = String(campId || 'default').trim() || 'default';
  const isGm = canManageCampaign(cid);
  const st = getCampaignInitiative(cid);
  const sorted = getSortedInitiativeEntries(st, isGm);
  const activeEntry = sorted.find(e => e.id === st.activeEntryId) || null;
  const hasLocalSheet = Boolean(!UI.inLobby && S?.charId);
  const iniManual = hasLocalSheet && S.iniAutoMode === 'manual';
  const autoMiniBtn = hasLocalSheet
    ? `<button type="button" data-action="toggle-ini-automode" data-tip="${iniManual ? 'Auto-Tracker AUS (Alles manuell) – klicken zum Aktivieren' : 'Auto-Tracker AN – klicken, um alle automatischen Initiative-Tracker für dich abzuschalten'}" class="btn h-6 px-1.5 text-[10px] font-bold shrink-0" style="${iniManual ? 'border-color:var(--st-warn-b);background:var(--st-warn-s);color:var(--st-warn)' : ''}">${iniManual ? 'Manuell' : 'Auto'}</button>`
    : '';

  const ctrlBar = isGm
    ? `<div class="shrink-0 flex flex-wrap items-center justify-between gap-1 pb-1.5 border-b bdr-line">
        <div class="flex items-center gap-1">
          <button type="button" data-action="ini-step" data-camp="${esc(cid)}" data-delta="-1" aria-label="Vorheriger Zug" data-tip="Vorheriger Zug" class="btn !h-7 !w-7 !p-0">${icon('chevronLeft', 'w-3.5 h-3.5')}</button>
          <button type="button" data-action="ini-step" data-camp="${esc(cid)}" data-delta="1" data-tip="Nächster Zug" class="btn btn-pri h-7 px-2 text-xs"><span>Weiter</span>${icon('chevronRight', 'w-3 h-3')}</button>
          <button type="button" data-action="ini-reset-round" data-camp="${esc(cid)}" aria-label="Auf Runde 1 zurücksetzen" data-tip="Auf Runde 1 zurücksetzen" class="btn btn-ghost !h-7 !w-7 !p-0">${icon('rotateCcw', 'w-3 h-3')}</button>
        </div>
        <div class="flex items-center gap-1">
          ${autoMiniBtn}
          <button type="button" data-action="ini-open-add-picker" data-camp="${esc(cid)}" aria-haspopup="menu" aria-label="NSC oder Held hinzufügen" data-tip="NSC, Vorlage oder Held hinzufügen" class="btn h-7 px-2 text-[11px]" style="border-color:var(--st-npc-b);background:var(--st-npc-s);color:var(--st-npc)">${icon('npc', 'w-3.5 h-3.5')}</button>
          <button type="button" data-action="ini-refresh-all" data-camp="${esc(cid)}" aria-label="Werte aktualisieren" data-tip="Werte aktualisieren" class="btn btn-ghost !h-7 !w-7 !p-0">${icon('refresh', 'w-3 h-3')}</button>
          <button type="button" data-action="ini-toggle-active" data-camp="${esc(cid)}" aria-label="${st.active ? 'Initiative beenden' : 'Initiative aktivieren'}" data-tip="${st.active ? 'Initiative beenden' : 'Initiative aktivieren'}" class="btn !h-7 !w-7 !p-0 ${st.active ? 'btn-err' : 'btn-ok'}">${icon(st.active ? 'stop' : 'play', 'w-3 h-3')}</button>
        </div>
      </div>`
    : (st.active || hasLocalSheet ? `<div class="shrink-0 flex items-center justify-between gap-1.5 pb-1.5 border-b bdr-line text-[11px]">
        <span class="font-bold truncate inline-flex items-center gap-1">${activeEntry ? `${icon('play', 'w-3 h-3')}<span class="truncate">${esc(activeEntry.name)}</span>` : 'Initiative aktiv'}</span>
        <div class="flex items-center gap-1 shrink-0">${autoMiniBtn}<button type="button" data-action="ini-refresh-all" data-camp="${esc(cid)}" aria-label="Werte abgleichen" data-tip="Werte abgleichen" class="btn btn-ghost !h-6 !w-6 !p-0 shrink-0">${icon('refresh', 'w-3 h-3')}</button></div>
      </div>` : '');

  const rowsHtml = !st.active && !isGm
    ? `<div class="subcard border-dashed py-4 px-3 text-center text-[11px] t-mut">Aktuell keine Initiative aktiv.</div>`
    : !sorted.length
      ? `<div class="subcard border-dashed py-4 px-3 text-center text-[11px] t-mut">${isGm ? 'Liste leer – über das NSC-Icon Teilnehmer hinzufügen.' : 'Keine sichtbaren Teilnehmer.'}</div>`
      : `<div class="space-y-1">${sorted.map((e, idx) => {
          const isCur = st.activeEntryId === e.id;
          const isOwn = Boolean(!UI.inLobby && S?.charId && e.charId === S.charId);
          const hideVal = Boolean(e.isEnemy && !isGm);
          const tot = getEntryTotalIni(e);
          const rowCls = [
            'st-ini-row !flex-row !items-center !justify-between !gap-1.5 !py-1.5 !px-2',
            isCur ? 'is-active' : '',
            !isCur && e.isEnemy ? 'is-npc' : '',
            !isCur && !e.isEnemy && isOwn ? 'is-own' : '',
            e.hidden ? 'is-hidden' : ''
          ].filter(Boolean).join(' ');
          const fxCount = (e.fx || []).length;
          const fxTip = fxCount ? `\n${(e.fx || []).map(f => `${f.name} (${fxLeftLabel(f)})`).join(' • ')}` : '';
          const tipParts = hideVal ? ['Initiative verborgen (SL)'] : [
            `Basis ${fmtSign(e.baseIni)}`,
            ...(e.statusIni || e.statusNote ? [e.statusNote || `Status ${fmtSign(e.statusIni)}`] : []),
            ...(e.manualMod ? [`Mod ${fmtSign(e.manualMod)}`] : [])
          ];
          return `<div class="${rowCls}">
            <div class="flex items-center gap-1.5 min-w-0 flex-1">
              ${isGm
                ? `<button type="button" data-action="ini-set-active" data-camp="${esc(cid)}" data-id="${esc(e.id)}" aria-label="Als aktiven Zug setzen" data-tip="Als aktiven Zug setzen" class="w-5 h-5 rounded font-bold text-[10px] shrink-0 flex items-center justify-center cursor-pointer border" style="${isCur ? 'background:var(--st-warn);color:#0f172a;border-color:transparent' : 'background:var(--st-subtle);border-color:var(--bdr);color:var(--mut)'}">${isCur ? icon('play', 'w-2.5 h-2.5') : (idx + 1)}</button>`
                : `<span class="w-5 h-5 rounded font-bold text-[10px] shrink-0 flex items-center justify-center border" style="${isCur ? 'background:var(--st-warn);color:#0f172a;border-color:transparent' : 'background:var(--st-subtle);border-color:var(--bdr);color:var(--mut)'}">${isCur ? icon('play', 'w-2.5 h-2.5') : (idx + 1)}</span>`}
              <span class="font-bold text-xs truncate min-w-0" data-tip="${esc(`${e.name} • ${tipParts.join(' • ')}${fxTip}`)}">${esc(e.name)}${e.isEnemy ? ' <span class="st-badge-npc ml-1">NSC</span>' : ''}</span>
              ${isOwn ? `<span class="st-chip is-acc !py-0 !px-1 !text-[9px] shrink-0">Du</span>` : ''}
              ${fxCount ? `<span class="st-chip is-info !py-0 !px-1 !text-[9px] shrink-0" data-tip="${esc(fxTip.trim())}">${icon('clock', 'w-2.5 h-2.5')}${fxCount}</span>` : ''}
              ${e.hidden && isGm ? `<span class="t-mut shrink-0" data-tip="Vor Spielern verborgen">${icon('eyeOff', 'w-3 h-3')}</span>` : ''}
            </div>
            <div class="flex items-center gap-1 shrink-0">
              ${renderEntryActionBudgetHtml(e, cid, { compact: true })}
              ${!hideVal
                ? `<span class="st-ini-val !min-w-[32px] !py-0.5 !px-1 !text-[11px]${e.statusIni ? ' is-mod' : ''}" data-tip="${esc(tipParts.join(' • '))}">${fmtSign(tot)}</span>`
                : `<span class="st-ini-val is-locked !min-w-[26px] !py-0.5 !px-1">${icon('lock', 'w-3 h-3')}</span>`}
              ${isGm ? `<button type="button" data-action="ini-remove" data-camp="${esc(cid)}" data-id="${esc(e.id)}" aria-label="Entfernen" data-tip="Entfernen" class="st-ini-act-btn !w-5 !h-5 !min-w-[20px] is-danger">${icon('close', 'w-3 h-3')}</button>` : ''}
            </div>
          </div>`;
        }).join('')}</div>`;

  return `${ctrlBar}<div data-scroll-key="iniList" class="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5">${rowsHtml}</div>`;
}

export function renderLobbyInitiativeCardHtml(campId = getActiveLiveCampaignId()){
  const cid = String(campId || 'default').trim() || 'default';
  const isGm = canManageCampaign(cid);
  const st = getCampaignInitiative(cid);
  if(!st.active && !isGm) return '';
  const campObj = getCampaigns().find(c => c.id === cid);
  const campName = campObj?.name || 'Kampagne';
  const sorted = getSortedInitiativeEntries(st, isGm);
  const isPopoutActive = Boolean(INI.open && INI.floating);
  return `<section class="subcard p-3 space-y-2.5 min-w-0" style="${st.active ? 'border-color:var(--st-warn-b)' : ''}">
    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        <span class="text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">${icon('initiative', 'w-4 h-4 text-acc')}<span>Initiative-Reihenfolge</span></span>
        <span class="st-chip max-w-[180px]">${icon('folder', 'w-3 h-3')}<span class="truncate">${esc(campName)}</span></span>
        ${st.active
          ? `<span class="st-chip is-ok font-bold tabular"><span class="w-1.5 h-1.5 rounded-full" style="background:var(--st-ok)"></span>Aktiv • R${st.round} (${sorted.length})</span>`
          : `<span class="st-chip">Inaktiv (SL)</span>`}
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" data-action="ini-popout" data-tip="Initiative als schwebendes Fenster lösen" class="hidden md:inline-flex btn py-1 px-2 text-xs ${isPopoutActive ? 'btn-pri' : ''}">${icon('floatWin', 'w-3.5 h-3.5')}<span>Pop-Out</span></button>
        <button type="button" data-action="toggle-ini" class="btn py-1 px-2 text-xs ${INI.open && !INI.floating ? 'btn-pri' : 'bdr-acc bg-acc-soft text-acc'}">${icon('dockRight', 'w-3.5 h-3.5')}<span>Im Dock öffnen</span></button>
      </div>
    </div>
    ${st.active || isGm ? renderInitiativeBodyHtml(cid, { inWindow: false }) : ''}
  </section>`;
}

export function renderInitiativeWindow(){
  const mount = $('iniMount'), bd = $('iniBackdrop');
  if(!mount || !bd) return;
  const snap = mount.childElementCount > 0 ? captureScrollState(mount) : null;
  applyWinFrame('ini', mount, bd, WIN_DEFAULTS.ini.dockClass);
  if(!INI.open){ mount.innerHTML = ''; return; }
  const cid = getActiveInitiativeCampaignId();
  const isGm = canManageCampaign(cid);
  const st = getCampaignInitiative(cid);
  const campObj = getCampaigns().find(c => c.id === cid);
  const campName = campObj?.name || 'Kampagne';
  const mobFlow = isMobileLayout();
  const isDocked = isToolDockedInStudio('ini');
  const isOverlay = Boolean(!isDocked && INI.floating && !mobFlow);
  const isCompact = Boolean(isOverlay && INI.compact && !INI.maximized);
  const isCollapsed = Boolean(isOverlay && INI.collapsed && !INI.maximized);
  const sorted = getSortedInitiativeEntries(st, isGm);
  const activeEntry = sorted.find(e => e.id === st.activeEntryId) || null;
  const bodyHtml = isCollapsed
    ? ''
    : (isCompact ? renderInitiativeCompactOverlayHtml(cid) : renderInitiativeBodyHtml(cid, { inWindow: true }));

  if(isDocked){
    mount.innerHTML = `<div class="flex-1 h-full min-h-0 flex flex-col overflow-hidden">
      <div data-win-drag="ini" class="st-dock-subhdr win-drag-hdr">
        <div class="flex items-center gap-1.5 min-w-0 flex-1">
          <span class="st-chip max-w-[190px]">${icon('folder', 'w-3 h-3')}<span class="truncate">${esc(campName)}</span></span>
          ${st.active ? `<span class="st-chip is-warn tabular font-bold shrink-0">R${st.round}</span>` : `<span class="st-chip shrink-0">Inaktiv</span>`}
        </div>
        <span class="text-[11px] t-mut tabular shrink-0">${sorted.length} ${sorted.length === 1 ? 'Teiln.' : 'Teiln.'}</span>
      </div>
      <div data-scroll-key="iniDockBody" class="p-3 flex-1 min-h-0 flex flex-col gap-2.5 ${mobFlow ? 'overflow-y-auto overscroll-contain safe-pb' : 'overflow-hidden'}">${bodyHtml}</div>
    </div>`;
    if(snap) restoreScrollState(mount, snap, { preserveWindow: false });
    return;
  }

  const padCls = isCollapsed ? 'px-3 py-2' : (isCompact ? 'p-2.5 gap-2' : (mobFlow ? 'p-0' : 'p-3 gap-2.5'));
  mount.innerHTML = `<div class="st-float-card flex flex-col min-w-0 max-w-full ${mobFlow ? 'rounded-none border-0 flex-1 h-full overflow-hidden' : (isCollapsed ? '' : 'h-full overflow-hidden')} relative ${isOverlay ? 'ini-overlay-card' : ''}">
    <div data-win-drag="ini" class="st-win-hdr win-drag-hdr">
      <div class="flex items-center gap-1.5 min-w-0 flex-1">
        ${icon('initiative', 'w-4 h-4 text-acc')}
        <h3 class="text-xs sm:text-sm font-bold truncate">Initiative</h3>
        ${st.active ? `<span class="st-chip is-warn tabular font-bold shrink-0">R${st.round}</span>` : ''}
        ${isCollapsed && activeEntry
          ? `<span class="text-xs font-semibold truncate">${esc(activeEntry.name)}</span>`
          : `<span class="st-chip truncate max-w-[130px] hidden sm:inline-flex">${esc(campName)}</span>`}
      </div>
      <div class="flex items-center gap-0.5 shrink-0">
        ${isCollapsed && isGm && sorted.length ? `<button type="button" data-action="ini-step" data-camp="${esc(cid)}" data-delta="1" aria-label="Nächster Zug" data-tip="Nächster Zug" class="st-win-btn is-active">${icon('play', 'w-3.5 h-3.5')}</button>` : ''}
        ${isOverlay ? `<button type="button" data-action="ini-toggle-compact" data-tip="${INI.compact ? 'Zur ausführlichen Ansicht wechseln' : 'Kompaktes HUD-Overlay aktivieren'}" class="hidden md:inline-flex btn btn-ghost !py-0.5 !px-2 text-[11px] ${INI.compact ? 'text-acc' : ''}">${INI.compact ? 'Voll' : 'Kompakt'}</button>` : ''}
        ${isOverlay ? `<button type="button" data-action="ini-toggle-collapsed" data-tip="${INI.collapsed ? 'Overlay aufklappen' : 'Auf schmale Leiste einklappen'}" aria-label="${INI.collapsed ? 'Aufklappen' : 'Einklappen'}" class="hidden md:inline-flex st-win-btn">${icon(INI.collapsed ? 'chevronDown' : 'chevronUp', 'w-3.5 h-3.5')}</button>` : ''}
        ${renderWinCtrlBtns('ini')}
        <button type="button" data-action="close-ini" aria-label="Initiative schließen" class="st-win-btn is-danger">${icon('close', 'w-4 h-4')}</button>
      </div>
    </div>
    ${mobFlow ? `<div data-scroll-key="iniMobileBody" class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 flex flex-col gap-3 safe-pb">${bodyHtml}</div>` : (isCollapsed ? '' : `<div class="flex-1 min-h-0 flex flex-col overflow-hidden ${padCls}">${bodyHtml}</div>`)}
    ${!mobFlow && !isCollapsed ? renderWinResizeHandles('ini') : ''}
  </div>`;
  if(snap) restoreScrollState(mount, snap, { preserveWindow: false });
  if(iniOpen.size && !mobFlow && !INI.maximized && !isDocked){
    const vw=window.innerWidth, vh=window.innerHeight;
    const rect=mount.getBoundingClientRect();
    const card=mount.querySelector('.st-float-card');
    const need=card?card.scrollHeight:rect.height;
    const maxH=Math.max(220, vh-Math.max(8, rect.top)-8);
    const nextH=Math.min(maxH, Math.max(rect.height, Math.min(need+12, maxH)));
    const roomRight=Math.max(0, vw-8-rect.right);
    const grow=Math.min(240, roomRight);
    const nextW=Math.min(vw-16, rect.width+grow);
    mount.style.maxWidth='calc(100vw - 1rem)';
    mount.style.width=`${Math.max(rect.width, nextW)}px`;
    mount.style.height=`${nextH}px`;
    mount.style.maxHeight=`${maxH}px`;
    mount.style.overflow='hidden';
    if(rect.left+nextW>vw-8) mount.style.left=`${Math.max(8, vw-8-nextW)}px`;
  }
}

export function updateInitiativeUI(){
  const lobEl = $('lobbyIniMount');
  if(lobEl){
    const campId = getActiveLiveCampaignId();
    const snap = lobEl.childElementCount > 0 ? captureScrollState(lobEl) : null;
    lobEl.innerHTML = renderLobbyInitiativeCardHtml(campId);
    if(snap) restoreScrollState(lobEl, snap, { preserveWindow: false });
  }
  if(UI.inLobby) hooks.refreshGmEnemiesGridDOM?.();
  if(INI.open) renderInitiativeWindow();
  hooks.renderHeader?.();
  hooks.renderStudioDock?.();
}

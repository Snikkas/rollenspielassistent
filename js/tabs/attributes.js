import {
  ATTRS, DEF_ATTR_COLS, ATTR_GROUPS, STATUS_DEFS, CUSTOM_STATUS_TEMPLATES, SEC_META, TR_DEFS, QTABS, HZ_SIZE_OPTS, PW_TIERS, PW_TIER_BADGE_CLS, DEF_ACTION_SUBS, SK_RANKS, LP_REGEN_BASE, MLP_REGEN_BASE
} from '../constants.js';
import {
  $, esc, toInt, toFlt, fmtN, fmtSign, toRtfHtml, stripHtml, cardColorStyle, renderItemBadgeHtml
} from '../utils.js';
import {
  renderSystemIconHtml, S, isMobileLayout, UI, normIniDir, cycleIniDir, fmtIniDirLabel, getEnabledOptionalStatusKeys, getOrderedCompactStatusDefs, getPwTierKey, getPwTierTip, getPwMainArts, getPwTermTip, isReservedPwTerm, getPowerRollCount, isAlternateFormActive, isActiveFormSeparate, getActiveForm, getSheetDmgTypeList, getSheetMlpDmgTypeList
} from '../state.js';
import {
  getStatusEffValues, getReservedTotals, getEffectivePoolCap, getReservedSrcList, calcActiveMods, fmtSrcLines, buildAttrTip, buildSecTip, getMentalArmorSummary, getZoneArmorModEntries, getZoneGrpSummary, getTrCost, getResLabel, getAttrCol, getSecCol, getTrBonus, getAttrTot, getLpBase, getLpMax, getMlpBase, getMlpMax, getLpRegenAuto, getMlpRegenAuto, hasLpRegenOvr, hasMlpRegenOvr, getLpRegen, getMlpRegen, getIniBase, getIniTot, getApBase, getApMax, getMapBase, getMapMax, getCresBase, getCresMax, getExtraSecBase, getExtraSecMax, resolveSecFormula, isApScaling, isMapScaling, getBstAuto, hasBstOvr, getBstBase, getEffBst, getCharSizeList, getCharSizeInfo, formatPreparationLabel, getDefaultHitZoneSize, normHitZoneSize, findPwItem, formatPwUseCosts, getPowerActionRollMeta, parseStatusTokens, renderDynamicRtfHtml, getAllParsedEffectChips, getSkBonus, buildPowerScalingCtx
} from '../calc.js';
import {
  renderRtfToolbarHtml
} from '../notes.js';
import { renderActiveFxStrip, getStatusActiveTimer, fxLeftLabel, evalCustomStatusMaxStacks, needsDeployPrompt, normStatusDurType } from '../fx.js';
import {
  getTabLayout, isWidgetCompact, renderTabWidgetBar, renderWidgetCtrlGroup, renderWidgetGrid, parseDashboardPinId, isDashboardGroupId, getValidGroupEntries, inferDashboardGroupTitle
} from '../widgets.js';
import { buildPwActionRollTooltip } from './powers.js';
import { buildSkRollBtnMeta } from './skills.js';
import { icon } from '../icons.js';

export const renderTrPairs=(ak,n,src)=>{
  const tr=S.attributes[ak].tr;
  const sepTr=isActiveFormSeparate('separateTr',S);
  const tipFor=i=>{
    if(sepTr) return `${ak} Form-Training ${i+1}: +${TR_DEFS[i].b} ${n} (0 SP – eigenes Form-Training aktiv; SP zählen nur für die Grundform)`;
    const tc=getTrCost(ak,i);
    return `${ak} Training ${i+1}: +${TR_DEFS[i].b} ${n} (${tc.sp} SP${tc.msp?` + ${tc.msp} MsP`:''}${tc.manual?' • Manuell':''})`;
  };
  return `<div class="grid grid-cols-2 gap-1 w-full">${TR_DEFS.map(b=>`<button type="button" data-action="toggle-tr" data-attr="${ak}" data-idx="${b.i}" data-src="${src}" data-tip="${tipFor(b.i)}" class="tr-sm ${tr[b.i]?'on':''}">${tr[b.i]?'✓':b.i+1}</button>`).join('')}</div>`;
};
export const secGearBtn=(t,col)=>`<button type="button" data-action="open-sec-color" data-target="${t}" data-tip="Farbe anpassen" class="btn w-7 h-7 p-0 text-xs shrink-0" style="border-color:color-mix(in srgb,${esc(col)} 55%,var(--bdr))">⚙️</button>`;
export const modChip=v=>v?`<span class="px-1.5 rounded text-[10px] font-black ${v>0?'bg-emerald-500/20 text-emerald-400':'bg-rose-500/20 text-rose-400'}" data-tip="Aktiver Effekt-Bonus">${fmtSign(v)}</span>`:'';

export const isTab1PhoneDefault=()=>window.innerWidth<768||isMobileLayout();
export function isTab1SecCollapsed(key){
  const ov=UI.tab1?.[key];
  if(ov!==null&&ov!==undefined) return Boolean(ov);
  if(key==='size') return true;
  if(key==='attrs') return isTab1PhoneDefault();
  if(key==='sec') return false;
  if(key==='status') return S.statusCollapsed?true:isTab1PhoneDefault();
  if(key==='prep'||key==='insp'||key==='res'||key==='thresholds'||key==='move'||key==='hz'||key==='quick') return isTab1PhoneDefault();
  return false;
}

function renderInlineStatusTimerSelect(statusKey, timerFx){
  const curMode=timerFx?normStatusDurType(timerFx.mode):'manual';
  const presets=[
    ['manual','⏱ ∞ (manuell)'],
    ['pauseStart','🔥 Anfang Pause'],
    ['pauseEnd','🔥 Ende Pause'],
    ['restStart','🌙 Anfang Rast'],
    ['restEnd','🌙 Ende Rast'],
    ['phaseEnd','🏁 Rundenende'],
    ['turnEnd','⏹ Zugende (1)'],
    ['nextOwnTurn','⏭ Nächster Zug']
  ];
  const hasCur=presets.some(([k])=>k===curMode);
  const extraOpt=(timerFx&&!hasCur)?`<option value="__keep__" selected>⏱ ${esc(fxLeftLabel(timerFx))}</option>`:'';
  return `<select data-st-timer="${esc(statusKey)}" aria-label="Laufzeit festlegen" data-tip="Laufzeit dieses Statuseffekts direkt anpassen (z. B. bis Anfang/Ende Pause oder Erholsame Rast)" class="inp !py-0.5 !px-1.5 text-[11px] font-bold max-w-[148px] shrink-0 ${timerFx?'border-sky-400/60 bg-sky-500/15 st-txt-info':'opacity-80'}">${extraOpt}${presets.map(([k,l])=>`<option value="${k}" ${hasCur&&curMode===k?'selected':''}>${l}</option>`).join('')}</select>`;
}

export function renderStatusEffectCard(def){
  const v=getStatusEffValues(def.k), ac=S.attrColors?.[def.group]||'var(--acc)';
  const isPos=def.isPos, on=v.active;
  const timerFx=on?getStatusActiveTimer(def.k):null;
  const stCardCls=`st-status-card ${on?(isPos?'is-pos':'is-neg'):''}`;
  const badgeCls=isPos?'st-tone-ok':'st-tone-danger';
  const statSummary=`${fmtSign(v.effStat)} ${def.statLbl}`;
  const advLbl=def.appliesToScaling
    ?(isPos?(v.effAdv===1?'Test-/Skal.-Vorteil':'Test-/Skal.-Vorteile'):(v.effAdv===1?'Test-/Skal.-Nachteil':'Test-/Skal.-Nachteile'))
    :(isPos?(v.effAdv===1?'Vorteil':'Vorteile'):(v.effAdv===1?'Nachteil':'Nachteile'));
  const advSummary=`+${v.effAdv} ${advLbl} (${def.attrs.join('/')})`;
  const showIniPrompt=def.hasIniChoice&&UI.statusIniPromptKey===def.k;
  return `<div id="stCard_${def.k}" class="${stCardCls} space-y-2.5 min-w-0" style="border-left:3px solid ${esc(ac)}">
    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <button type="button" data-action="toggle-status-eff" data-key="${def.k}" data-tip="${esc(def.desc+'\nKlicken zum '+(on?'Deaktivieren':'Aktivieren'))}" class="btn py-1.5 sm:py-1 px-2.5 text-xs font-bold shrink-0 min-h-[36px] sm:min-h-0 ${on?(isPos?'btn-ok':'btn-err'):''}">
          ${on?icon('check','w-3.5 h-3.5'):''}
          ${renderSystemIconHtml('status_' + def.k, 'w-4 h-4')}
          <span>${esc(def.name)}</span>
          ${on&&v.stacks>1?`<span class="px-1.5 py-0.2 rounded st-subtle-box text-[10px] tabular">${v.stacks}×</span>`:''}
        </button>
        ${timerFx?`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border st-tone-info text-[10px] font-bold tabular shrink-0" data-tip="${esc(`Laufzeit via ${timerFx.name}: ${fxLeftLabel(timerFx)}`)}">${icon('clock','w-3 h-3')}<span>${esc(fxLeftLabel(timerFx))}</span><button type="button" data-action="detach-status-timer" data-key="${def.k}" data-tip="Timer lösen &amp; Status manuell behalten (Initiative ändert ihn nicht mehr)" class="inline-flex items-center ml-0.5 hover:opacity-75 cursor-pointer">${icon('pin','w-3 h-3')}</button></span>`:''}
        ${on?renderInlineStatusTimerSelect(def.k,timerFx):''}
        <div class="flex items-center gap-1 shrink-0">
          ${def.attrs.map(ak=>`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold border" style="color:${esc(ac)};border-color:color-mix(in srgb,${esc(ac)} 45%,transparent);background:color-mix(in srgb,${esc(ac)} 12%,transparent)">${ak}</span>`).join('')}
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 tabular min-w-0 max-w-full">
        ${def.hasIniChoice?`<div class="inline-flex rounded-lg p-0.5 st-subtle-box text-[11px] shrink-0" data-tip="Initiative-Wahl beim Erhalt (+10, ±0 oder −10 Initiative pro Stapel)">
          <button type="button" data-action="set-status-inidir" data-key="${def.k}" data-dir="1" class="px-2 py-1 sm:py-0.5 rounded font-bold transition-colors ${v.iniDir>0?(on?'st-tone-warn border':'bg-acc-soft text-acc'):'t-mut hover:text-[var(--txt)]'}">+10 Ini</button>
          <button type="button" data-action="set-status-inidir" data-key="${def.k}" data-dir="0" class="px-2 py-1 sm:py-0.5 rounded font-bold transition-colors ${v.iniDir===0?(on?'st-tone-warn border':'bg-acc-soft text-acc'):'t-mut hover:text-[var(--txt)]'}">±0</button>
          <button type="button" data-action="set-status-inidir" data-key="${def.k}" data-dir="-1" class="px-2 py-1 sm:py-0.5 rounded font-bold transition-colors ${v.iniDir<0?(on?'st-tone-warn border':'bg-acc-soft text-acc'):'t-mut hover:text-[var(--txt)]'}">−10 Ini</button>
        </div>`:''}
        <span id="stSumBadge_${def.k}" data-tip="${esc(def.desc)}" class="px-2 py-0.5 rounded-lg border text-[11px] font-bold cursor-help max-w-full break-words whitespace-normal leading-snug ${on?badgeCls:'st-tone-muted'}">${esc(statSummary)} • ${esc(advSummary)}</span>
      </div>
    </div>
    ${showIniPrompt?`<div class="p-2 rounded-lg border st-tone-warn flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
      <span class="font-bold inline-flex items-center gap-1.5 min-w-0 break-words">${icon('zap','w-3.5 h-3.5')}<span>Auswahl-Abfrage (${esc(def.name)}): Initiative +${10*v.stacks}, ±0 oder −${10*v.stacks} wählen?</span></span>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="confirm-status-inidir" data-key="${def.k}" data-dir="1" class="btn py-1 sm:py-0.5 px-2.5 text-xs font-bold ${v.iniDir>0?'st-tone-warn':'opacity-85'}">+${10*v.stacks} Ini</button>
        <button type="button" data-action="confirm-status-inidir" data-key="${def.k}" data-dir="0" class="btn py-1 sm:py-0.5 px-2.5 text-xs font-bold ${v.iniDir===0?'st-tone-warn':'opacity-85'}">±0 Ini</button>
        <button type="button" data-action="confirm-status-inidir" data-key="${def.k}" data-dir="-1" class="btn py-1 sm:py-0.5 px-2.5 text-xs font-bold ${v.iniDir<0?'st-tone-warn':'opacity-85'}">−${10*v.stacks} Ini</button>
      </div>
    </div>`:''}
    <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-1.5 border-t bdr-line text-[11px] tabular min-w-0">
      <div class="sm:col-span-5 flex items-center gap-1 flex-wrap min-w-0">
        <span class="font-bold t-mut mr-0.5" data-tip="Stapel-Stufe: Bei 2× oder 3× verdoppeln bzw. verdreifachen sich Schadensmodifikatoren/BSt/Ini sowie Vor-/Nachteile (höchste Stapel-Instanz zählt).">Stapel:</span>
        <button type="button" data-action="step-status-stack" data-key="${def.k}" data-d="-1" ${v.stacks<=1?'disabled':''} class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">−</button>
        ${[1,2,3].map(n=>`<button type="button" data-action="set-status-stack" data-key="${def.k}" data-val="${n}" class="btn min-h-[32px] sm:min-h-0 py-1 sm:py-0.5 px-2 sm:px-1.5 text-[11px] font-bold ${v.stacks===n?(on?'btn-pri':'st-tone-acc'):'opacity-75'}">${n}×</button>`).join('')}
        <button type="button" data-action="step-status-stack" data-key="${def.k}" data-d="1" class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">+</button>
        <input id="stStackInp_${def.k}" data-st-stacks="${def.k}" type="text" inputmode="numeric" value="${v.stacks}" data-tip="Stapel-Stufe direkt eingeben" class="inp w-14 md:w-10 text-center font-bold !py-1 md:!py-0.5 !px-1 text-[11px]"/>
      </div>
      <div class="sm:col-span-7 flex flex-wrap items-center justify-start sm:justify-end gap-2 min-w-0">
        <label class="inline-flex flex-wrap items-center gap-1 min-w-0" data-tip="Manueller Overwrite für ${esc(def.statLbl)} (Standard bei ${v.stacks}× Stapel: ${fmtSign(v.autoStat)})">
          <span class="font-bold t-mut">${esc(def.statKey==='lp'?'LP':def.statKey==='mlp'?'mLP':def.statKey==='dmgInPhys'?'Phys. Sch.':def.statKey==='dmgInMent'?'Ment. Sch.':def.statKey==='bst'?'BSt':'Ini')}:</span>
          <input id="stStatOvr_${def.k}" data-st-ovr="${def.k}:stat" type="text" inputmode="numeric" value="${fmtSign(v.effStat)}" class="inp w-[72px] md:w-14 text-center font-bold !py-1 md:!py-0.5 !px-1 text-[11px] ${v.hasStatOvr?'st-tone-warn':'text-acc'}"/>
          <button type="button" id="stStatRst_${def.k}" data-action="reset-status-ovr" data-key="${def.k}" data-field="stat" data-tip="Manueller Overwrite aktiv – Klicken für Standard (${fmtSign(v.autoStat)})" class="text-[10px] font-bold st-txt-warn hover:underline ${v.hasStatOvr?'':'hidden'}">(${fmtSign(v.autoStat)})</button>
        </label>
        <label class="inline-flex flex-wrap items-center gap-1 min-w-0" data-tip="Manueller Overwrite für ${isPos?'Vorteile':'Nachteile'} auf ${def.attrs.join(' & ')} (Standard bei ${v.stacks}× Stapel: +${v.autoAdv})">
          <span class="font-bold ${isPos?'st-txt-ok':'st-txt-danger'}">${isPos?'Vort.':'Nacht.'}:</span>
          <input id="stAdvOvr_${def.k}" data-st-ovr="${def.k}:adv" type="text" inputmode="numeric" value="+${v.effAdv}" class="inp w-16 md:w-12 text-center font-bold !py-1 md:!py-0.5 !px-1 text-[11px] ${v.hasAdvOvr?'st-tone-warn':(isPos?'st-txt-ok':'st-txt-danger')}"/>
          <button type="button" id="stAdvRst_${def.k}" data-action="reset-status-ovr" data-key="${def.k}" data-field="adv" data-tip="Manueller Overwrite aktiv – Klicken für Standard (+${v.autoAdv})" class="text-[10px] font-bold st-txt-warn hover:underline ${v.hasAdvOvr?'':'hidden'}">(+${v.autoAdv})</button>
        </label>
      </div>
    </div>
  </div>`;
}

export function renderPreparationSection(){
  const list=Array.isArray(S.preparations)?S.preparations:[];
  const hasAct=list.length>0;
  const compact=isWidgetCompact('attributes','prep');
  const isCol=!compact&&isTab1SecCollapsed('prep');
  const kind=['attr','skill','action'].includes(UI.prepDraftKind)?UI.prepDraftKind:'attr';
  const sortedSkills=[...(S.skills||[])].filter(sk=>sk&&String(sk.name||'').trim()).sort((a,b)=>String(a.name).localeCompare(String(b.name),'de'));
  const basisPowers=[...(S.powers||[])].filter(pw=>pw&&getPwTierKey(pw,false)==='basisaktion'&&String(pw.name||'').trim()).sort((a,b)=>String(a.name).localeCompare(String(b.name),'de'));
  const learnedPowers=[...(S.powers||[])].filter(pw=>pw&&getPwTierKey(pw,false)!=='basisaktion'&&String(pw.name||'').trim()).sort((a,b)=>String(a.name).localeCompare(String(b.name),'de'));
  const selAttr=ATTRS.some(a=>a.k===UI.prepDraftAttr)?UI.prepDraftAttr:'PR';
  const selSkillId=sortedSkills.some(sk=>sk.id===UI.prepDraftSkillId)?UI.prepDraftSkillId:(sortedSkills[0]?.id||'');
  const selActPowerId=String(UI.prepDraftActionPowerId||'');
  const actVal=String(UI.prepDraftAction||'');
  const defDraftN=kind==='attr'?1:(kind==='skill'?2:(selActPowerId&&basisPowers.some(p=>p.id===selActPowerId)?1:2));
  const draftN=Math.max(0,Math.min(10,toInt(UI.prepDraftN,defDraftN)));
  const prepIcon=(pk)=>pk==='attr'?icon('bolt','w-3 h-3'):pk==='skill'?icon('target','w-3 h-3'):icon('zap','w-3 h-3');
  const prepDefN=(p)=>p?.kind==='attr'?1:(p?.kind==='skill'?2:(p?.actionTier==='basisaktion'?1:2));
  return `<section id="preparationSec" class="card t1-card space-y-2.5 ${hasAct?'border-l-2':''}" ${hasAct?'style="border-left-color:var(--st-info)"':''}>
    <div class="flex flex-wrap items-center justify-between gap-2 ${isCol?'':'border-b bdr-line pb-2'}">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        ${!compact?`<button type="button" data-action="toggle-t1-sec" data-sec="prep" aria-expanded="${!isCol}" data-tip="${isCol?'Vorbereiten ausklappen':'Vorbereiten einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${isCol?'▸':'▾'}</button>`:''}
        <h3 class="text-sm sm:text-base font-extrabold inline-flex items-center gap-1.5 st-txt-info cursor-help" data-tip="Vorbereiten: Hauptattribut / Basisaktion = 1 Vorteil · Fertigkeit / erlernte Aktion = 2 Vorteile. Gilt für Tests UND Skalierungen (max. 1 Instanz von Vorbereitet gleichzeitig).">${icon('target','w-4 h-4')}<span>Vorbereiten</span></h3>
        <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular ${hasAct?'st-tone-info':''}">${list.length} aktiv</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        ${!compact&&!isCol&&list.length>1?`<button type="button" data-action="prep-clear-all" data-tip="Alle aktiven Vorbereitungen entfernen" class="btn btn-err py-0.5 px-2 text-[10px] font-bold shrink-0">${icon('rotateCcw','w-3 h-3')}<span>Alle</span></button>`:''}
        ${renderWidgetCtrlGroup('attributes','prep',{compactLabel:true})}
      </div>
    </div>
    ${compact
      ?(hasAct
        ?`<div class="flex flex-wrap items-center gap-1.5">${list.map(p=>{
            const lbl=formatPreparationLabel(p);
            const pn=Math.max(0,toInt(p.n,prepDefN(p)));
            return `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border st-tone-info text-xs font-bold tabular" data-tip="${esc(`Vorbereitung: ${lbl} (+${pn} Test- & Skal.-Vorteil${pn===1?'':'e'})`)}"><span>+${pn}V</span>${prepIcon(p.kind)}<span>${esc(lbl)}</span><button type="button" data-action="prep-remove" data-id="${esc(p.id)}" aria-label="Vorbereitung verbrauchen" data-tip="Vorbereitung verbrauchen / entfernen" class="inline-flex items-center ml-0.5 hover:opacity-75">${icon('close','w-3 h-3')}</button></span>`;
          }).join('')}</div>`
        :`<div class="text-xs t-mut italic">Keine Vorbereitung aktiv. Zum Setzen auf Bearbeiten wechseln.</div>`)
      :(!isCol?`<div class="space-y-2.5">
        <div class="st-prep-seg" role="group" aria-label="Vorbereitungsart">
          <button type="button" data-action="prep-set-kind" data-kind="attr" data-tip="Hauptattribut vorbereiten (Standard: +1V · Tests &amp; Skalierung)" class="st-prep-seg-btn ${kind==='attr'?'is-active':''}">${icon('bolt','w-3 h-3')}<span>Attribut</span></button>
          <button type="button" data-action="prep-set-kind" data-kind="skill" data-tip="Fertigkeit vorbereiten (Standard: +2V · Tests &amp; Skalierung)" class="st-prep-seg-btn ${kind==='skill'?'is-active':''}">${icon('target','w-3 h-3')}<span>Fertigkeit</span></button>
          <button type="button" data-action="prep-set-kind" data-kind="action" data-tip="Aktion vorbereiten (Basisaktion: +1V · Erlernte Aktion: +2V)" class="st-prep-seg-btn ${kind==='action'?'is-active':''}">${icon('zap','w-3 h-3')}<span>Aktion</span></button>
        </div>
        <div class="st-prep-form">
          ${kind==='attr'
            ?`<select id="selPrepAttr" data-prep-draft="attr" aria-label="Attribut zum Vorbereiten" class="inp py-1.5 px-2 text-xs font-bold">${ATTRS.map(a=>`<option value="${a.k}" ${selAttr===a.k?'selected':''}>${a.k} – ${esc(a.n)}</option>`).join('')}</select>`
            :kind==='skill'
              ?(sortedSkills.length
                ?`<select id="selPrepSkill" data-prep-draft="skill" aria-label="Fertigkeit zum Vorbereiten" class="inp py-1.5 px-2 text-xs font-bold">${sortedSkills.map(sk=>`<option value="${esc(sk.id)}" ${selSkillId===sk.id?'selected':''}>${esc(sk.name)} (${sk.linkedAttr})</option>`).join('')}</select>`
                :`<div class="flex-1 min-w-0 text-[11px] t-mut italic px-2 py-1">Keine Fertigkeiten im Tab 2 vorhanden.</div>`)
              :`<div class="flex flex-col sm:flex-row gap-1.5 flex-1 min-w-0">
                ${(basisPowers.length||learnedPowers.length)?`<select id="selPrepActionPower" data-prep-draft="actionPower" aria-label="Kraft oder Basisaktion wählen" class="inp py-1.5 px-2 text-xs font-bold flex-1 min-w-0">
                  <option value="" ${!selActPowerId?'selected':''}>— Freie Aktion eingeben —</option>
                  ${basisPowers.length?`<optgroup label="Basisaktionen (1 Vorteil)">${basisPowers.map(pw=>`<option value="${esc(pw.id)}" ${selActPowerId===pw.id?'selected':''}>${esc(pw.name)} (1V)</option>`).join('')}</optgroup>`:''}
                  ${learnedPowers.length?`<optgroup label="Erlernte Aktionen &amp; Kräfte (2 Vorteile)">${learnedPowers.map(pw=>`<option value="${esc(pw.id)}" ${selActPowerId===pw.id?'selected':''}>${esc(pw.name)} (2V)</option>`).join('')}</optgroup>`:''}
                </select>`:''}
                ${!selActPowerId?`<input id="inpPrepAction" data-prep-draft="action" type="text" value="${esc(actVal)}" placeholder="Angesagte Aktion (optional)..." class="inp py-1.5 px-2 text-xs font-bold flex-1 min-w-0"/>`:''}
              </div>`}
          <label class="flex items-center gap-1 text-[11px] font-bold shrink-0">V<input id="inpPrepN" data-prep-draft="n" type="number" min="0" max="10" value="${draftN}" class="inp w-12 text-center font-black py-1 text-xs" data-tip="Vorteile dieser Vorbereitung (Basisaktion/Attribut = 1, erlernte Aktion/Fertigkeit = 2; z. B. +1 durch Sorgfältige Vorbereitung)."></label>
          <button type="button" data-action="prep-add" ${(kind==='skill'&&!sortedSkills.length)?'disabled':''} data-tip="Vorbereitung mit der eingetragenen Vorteilzahl aktivieren" class="btn btn-pri py-1.5 px-2.5 text-xs font-bold shrink-0 inline-flex items-center gap-1">${icon('plus','w-3.5 h-3.5')}<span>Setzen</span></button>
        </div>
        ${hasAct
          ?`<div class="space-y-1.5">
              ${list.map(p=>{
                const lbl=formatPreparationLabel(p);
                const pn=Math.max(0,toInt(p.n,prepDefN(p)));
                return `<div class="subcard p-2 flex items-center justify-between gap-2 border st-tone-info min-w-0">
                  <div class="flex items-center gap-1.5 min-w-0 flex-1">
                    <input data-prep-n="${esc(p.id)}" type="number" min="0" max="10" value="${pn}" class="inp w-12 text-center font-black py-1 text-xs shrink-0" data-tip="Vorteile überschreiben (gilt für Tests &amp; Skalierungen)">
                    ${prepIcon(p.kind)}
                    <span class="text-xs font-bold truncate min-w-0" style="color:var(--txt)" data-tip="${esc(lbl)}">${esc(lbl)}</span>
                  </div>
                  <button type="button" data-action="prep-remove" data-id="${esc(p.id)}" aria-label="Vorbereitung entfernen" data-tip="Vorbereitung verbrauchen / entfernen" class="btn btn-err w-7 h-7 p-0 shrink-0">${icon('close','w-3.5 h-3.5')}</button>
                </div>`;
              }).join('')}
            </div>`
          :`<div class="subcard p-2.5 text-[11px] t-mut leading-relaxed">Basisaktion / Hauptattribut: <strong class="st-txt-info">1 Vorteil</strong> · Erlernte Aktion / Fertigkeit: <strong class="st-txt-info">2 Vorteile</strong>. Gilt für <strong>Tests &amp; Skalierungen</strong> (max. 1 Instanz gleichzeitig).</div>`}
      </div>`:'')}
  </section>`;
}

export function renderInspirationSection(){
  const stacks=Math.max(0,toInt(S.inspiration,0)), isAct=Boolean(S.inspirationActive);
  const compact=isWidgetCompact('attributes','insp');
  const isCol=!compact&&isTab1SecCollapsed('insp');
  return `<section id="inspirationSec" class="card t1-card space-y-2.5" ${isAct?'style="border-left:3px solid var(--st-warn)"':''}>
    <div class="flex flex-wrap items-center justify-between gap-2 ${isCol?'':'border-b bdr-line pb-2'}">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        ${!compact?`<button type="button" data-action="toggle-t1-sec" data-sec="insp" aria-expanded="${!isCol}" data-tip="${isCol?'Inspiration ausklappen':'Inspiration einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${isCol?'▸':'▾'}</button>`:''}
        <h3 class="text-sm sm:text-base font-extrabold inline-flex items-center gap-1.5 st-txt-warn cursor-help" data-tip="Inspiration: Du kannst direkt vor einem Test entscheiden, 1 Stapel Inspiration zu verbrauchen, um +1 Vorteil auf den Test zu erhalten. Pro Wurf kann nur 1 Stapel Inspiration verbraucht werden.">${icon('sparkles','w-4 h-4')}<span>Inspiration</span></h3>
        <span id="inspBadgeCnt" class="pill cursor-default text-[11px] py-0.5 px-2 tabular ${stacks>0?'st-tone-warn':''}">${stacks}×</span>
        ${isAct?`<span class="px-1.5 py-0.5 rounded-md border st-tone-warn font-extrabold text-[10px] tabular">+1V aktiv</span>`:''}
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        ${renderWidgetCtrlGroup('attributes','insp',{compactLabel:true})}
      </div>
    </div>
    ${compact
      ?`<div class="flex flex-wrap items-center justify-between gap-2 tabular">
        <div class="inline-flex items-center gap-1">
          <button type="button" data-action="insp-step" data-d="-1" ${stacks<=0?'disabled':''} class="btn btn-err w-8 h-8 p-0 text-xs font-black">−</button>
          <span class="px-2.5 py-1 rounded-lg st-subtle-box text-sm font-black st-txt-warn">${stacks}</span>
          <button type="button" data-action="insp-step" data-d="1" class="btn btn-ok w-8 h-8 p-0 text-xs font-black">+</button>
        </div>
        ${isAct
          ?`<button type="button" data-action="cancel-inspiration" data-tip="Aktivierung abbrechen und 1 Stapel zurücklegen" class="btn st-tone-warn py-1 px-2.5 text-xs font-bold">${icon('undo','w-3.5 h-3.5')}<span>Zurücklegen</span></button>`
          :`<button type="button" data-action="use-inspiration" ${stacks<=0?'disabled':''} data-tip="1 Inspirations-Stapel für +1 Vorteil beim nächsten Test verbrauchen" class="btn btn-pri py-1 px-2.5 text-xs font-bold">${icon('sparkles','w-3.5 h-3.5')}<span>Einsetzen</span></button>`}
      </div>`
      :(!isCol?`<div class="subcard p-3 flex items-center justify-between gap-2 tabular">
        <span class="text-xs font-bold t-mut">Inspirations-Stapel:</span>
        <div class="flex items-center gap-1.5">
          <button type="button" data-action="insp-step" data-d="-1" ${stacks<=0?'disabled':''} class="btn btn-err w-10 h-10 sm:w-8 sm:h-8 text-sm font-black shrink-0">−</button>
          <input id="inp_inspiration" data-insp-inp="1" type="text" inputmode="numeric" value="${stacks}" class="inp w-16 sm:w-14 text-center text-base font-black st-txt-warn"/>
          <button type="button" data-action="insp-step" data-d="1" class="btn btn-ok w-10 h-10 sm:w-8 sm:h-8 text-sm font-black shrink-0">+</button>
        </div>
      </div>
      ${isAct?`<div class="p-2.5 rounded-lg border st-tone-warn space-y-1.5 text-xs">
        <div class="font-bold flex items-center justify-between gap-2">
          <span class="inline-flex items-center gap-1.5">${icon('sparkles','w-3.5 h-3.5')}<span>Inspiration aktiv (+1 Vorteil)</span></span>
          <button type="button" data-action="cancel-inspiration" data-tip="Aktivierung abbrechen und 1 Stapel zurücklegen" class="btn py-0.5 px-2 text-[10px] font-bold">${icon('undo','w-3 h-3')}<span>Zurücklegen</span></button>
        </div>
        <div class="text-[11px] t-mut">Für deinen nächsten Wurf im Würfelassistenten vorgemerkt (setzt sich nach dem Wurf automatisch zurück).</div>
      </div>`:''}
      <button type="button" data-action="use-inspiration" ${stacks<=0||isAct?'disabled':''} data-tip="Verbraucht 1 Inspirations-Stapel und aktiviert automatisch +1 Vorteil für deinen nächsten Test im Würfelassistenten." class="btn w-full py-2 px-3 text-xs font-bold ${isAct?'st-tone-warn':'btn-pri'}">${icon('sparkles','w-3.5 h-3.5')}<span>Inspiration einsetzen (1 Stapel verbrauchen)</span></button>`:'')}
  </section>`;
}

export function renderReservationsSection(){
  const M=calcActiveMods(), R=getReservedTotals(), entries=R.entries||[];
  const compact=isWidgetCompact('attributes','res');
  const isCol=!compact&&isTab1SecCollapsed('res');
  const hasAct=entries.length>0;
  const resOrder=['lp','mlp','ap','map','cres',...(S.extraSecList||[]).map(x=>'ex_'+x.id)];
  const sumKeys=[...new Set([...resOrder,...Object.keys(R.byRes||{})])].filter(k=>(R.byRes?.[k]||0)>0);
  return `<section id="reservationsSec" class="card t1-card space-y-2.5" ${hasAct?'style="border-left:3px solid var(--st-warn)"':''}>
    <div class="flex flex-wrap items-center justify-between gap-2 ${isCol?'':'border-b bdr-line pb-2'}">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        ${!compact?`<button type="button" data-action="toggle-t1-sec" data-sec="res" aria-expanded="${!isCol}" data-tip="${isCol?'Reservierungen ausklappen':'Reservierungen einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${isCol?'▸':'▾'}</button>`:''}
        <h3 class="text-sm sm:text-base font-extrabold inline-flex items-center gap-1.5 st-txt-warn cursor-help" data-tip="Dauerhaft gebundene Ressourcen durch reservierte Kräfte &amp; Augmente. Reservierte Punkte senken das verfügbare Maximum für Pause, Erholsame Rast und Stepper.">${icon('lock','w-4 h-4')}<span>Reservierungen</span></h3>
        <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular ${hasAct?'st-tone-warn':''}">${entries.length} aktiv</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        ${renderWidgetCtrlGroup('attributes','res',{compactLabel:true})}
      </div>
    </div>
    ${compact
      ?(!hasAct
        ?`<div class="text-xs t-mut italic">Keine Ressourcen reserviert.</div>`
        :`<div class="space-y-1.5 tabular">
            <div class="flex flex-wrap items-center gap-1.5">
              ${sumKeys.map(k=>{
                const amt=R.byRes[k]||0, cap=getEffectivePoolCap(k,M), col=getSecCol(k)||'var(--st-warn)';
                return `<span data-tip="${esc(`${getResLabel(k)}: −${amt} reserviert → Frei max. ${cap.effMax} von ${cap.fullMax}`)}" class="px-2 py-0.5 rounded-lg border st-tone-warn text-xs font-bold cursor-help" style="color:${esc(col)}">−${amt} ${esc(getResLabel(k))}</span>`;
              }).join('')}
            </div>
            <div class="flex flex-wrap gap-1.5">${entries.map(e=>`<button type="button" data-action="toggle-reserve-pw" data-kind="${esc(e.kind)}" data-id="${esc(e.id)}" data-tip="${esc(`${e.name}: ${e.costs.map(c=>`−${c.amt} ${getResLabel(c.res)}`).join(', ')}\nKlicken zum Aufheben`)}" class="btn py-0.5 px-2 text-[11px] st-tone-warn font-bold">${icon('unlock','w-3 h-3')}<span>${esc(e.name)}</span></button>`).join('')}</div>
          </div>`)
      :(!isCol?(!hasAct
        ?`<div class="subcard p-3 text-xs t-mut leading-relaxed">Kräfte &amp; Augmente können im Tab „3. Kräfte &amp; Augmente“ über <strong class="st-txt-warn">„Reservieren“</strong> Ressourcen dauerhaft binden.</div>`
        :`<div class="flex flex-wrap items-center gap-1.5 tabular">
            ${sumKeys.map(k=>{
              const amt=R.byRes[k]||0, cap=getEffectivePoolCap(k,M), col=getSecCol(k)||'var(--st-warn)';
              return `<span data-tip="${esc(`${getResLabel(k)}: −${amt} reserviert → Frei max. ${cap.effMax} von ${cap.fullMax}`)}" class="px-2 py-0.5 rounded-lg border st-tone-warn text-xs font-bold cursor-help inline-flex items-center gap-1" style="color:${esc(col)}"><span>−${amt} ${esc(getResLabel(k))}</span><span class="text-[10px] t-mut font-semibold">(${cap.effMax}/${cap.fullMax})</span></span>`;
            }).join('')}
          </div>
          <div class="space-y-2">
            ${entries.map(e=>{
              const kindLbl=e.kind==='augment'?'Augment':'Kraft';
              const costTxt=e.costs.map(c=>`−${c.amt} ${getResLabel(c.res)}`).join(' • ');
              return `<div class="subcard p-2.5 flex items-center justify-between gap-2 min-w-0">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span class="font-bold text-xs truncate" ${e.color?`style="color:${esc(e.color)}"`:''}>${esc(e.name)}</span>
                    <span class="px-1.5 py-0.2 rounded text-[10px] font-bold border ${e.kind==='augment'?'st-tone-warn':'st-tone-acc'} shrink-0">${kindLbl}</span>
                  </div>
                  <div class="text-[11px] font-bold st-txt-warn tabular mt-0.5">${esc(costTxt)}</div>
                </div>
                <button type="button" data-action="toggle-reserve-pw" data-kind="${esc(e.kind)}" data-id="${esc(e.id)}" data-tip="Reservierung aufheben" class="btn py-1 px-2 text-[11px] st-tone-warn shrink-0 font-bold">${icon('unlock','w-3 h-3')}<span>Aufheben</span></button>
              </div>`;
            }).join('')}
          </div>
          <p class="text-[11px] t-mut italic leading-snug pt-0.5">Aufheben gibt das Maximum wieder frei, stellt verbrauchte Punkte nicht wieder her.</p>`):'')}
  </section>`;
}

export function renderExtendedStatusEffectCard(def){
  const v=getStatusEffValues(def.k);
  const ac=def.accent||S.attrColors?.[def.group]||'var(--st-mlp)';
  const on=v.active, isPos=Boolean(def.isPos);
  const timerFx=on?getStatusActiveTimer(def.k):null;
  const isStackable=def.stackable!==false;
  const hasStat=Boolean(def.statKey);
  const hasAdv=(Boolean(def.allTestsAdv)||(Array.isArray(def.attrs)&&def.attrs.length>0))&&toInt(def.baseAdv,0)>0;
  const scopeTxt=def.allTestsAdv?'alle Tests':(def.attrs||[]).join('/');
  const statSummary=hasStat?`${fmtSign(v.effStat)} ${def.statLbl} (frei nach erholsamer Rast)`:'';
  const advSummary=hasAdv?`+${v.effAdv} ${isPos?(v.effAdv===1?'Vorteil':'Vorteile'):(v.effAdv===1?'Nachteil':'Nachteile')} (${scopeTxt})`:(statSummary||def.summaryBadge||'');
  const stCardCls=`st-status-card ${on?(isPos?'is-pos':'is-neg'):''}`;
  const btnOnCls=isPos?'btn-ok':'btn-err';
  const sumOnCls=isPos?'st-tone-ok':'st-tone-danger';
  const isEnabledInSheet=getEnabledOptionalStatusKeys(S).includes(def.k);
  return `<div id="stCard_${def.k}" class="${stCardCls} flex flex-col justify-between gap-2 min-w-0" style="border-left:3px solid ${esc(ac)}">
    <div class="space-y-2 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <button type="button" data-action="toggle-status-eff" data-key="${def.k}" data-tip="${esc(def.desc+'\nKlicken zum '+(on?'Deaktivieren':'Aktivieren'))}" class="btn py-1.5 sm:py-1 px-2.5 text-xs font-bold shrink-0 min-h-[36px] sm:min-h-0 ${on?btnOnCls:''}">
            ${on?icon('check','w-3.5 h-3.5'):''}
            ${renderSystemIconHtml('status_' + def.k, 'w-4 h-4')}
            <span>${esc(def.name)}</span>
            ${isStackable&&on&&v.stacks>1?`<span class="px-1.5 py-0.2 rounded st-subtle-box text-[10px] tabular">${v.stacks}×</span>`:''}
          </button>
          ${timerFx?`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border st-tone-info text-[10px] font-bold tabular shrink-0" data-tip="${esc(`Laufzeit via ${timerFx.name}: ${fxLeftLabel(timerFx)}`)}">${icon('clock','w-3 h-3')}<span>${esc(fxLeftLabel(timerFx))}</span><button type="button" data-action="detach-status-timer" data-key="${def.k}" data-tip="Timer lösen &amp; Status manuell behalten (Initiative ändert ihn nicht mehr)" class="inline-flex items-center ml-0.5 hover:opacity-75 cursor-pointer">${icon('pin','w-3 h-3')}</button></span>`:''}
          ${on?renderInlineStatusTimerSelect(def.k,timerFx):''}
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${def.allTestsAdv?`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold border" style="color:${esc(ac)};border-color:color-mix(in srgb,${esc(ac)} 45%,transparent);background:color-mix(in srgb,${esc(ac)} 12%,transparent)">Alle Tests</span>`:''}
          ${(def.attrs&&def.attrs.length)?def.attrs.map(ak=>`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold border" style="color:${esc(ac)};border-color:color-mix(in srgb,${esc(ac)} 45%,transparent);background:color-mix(in srgb,${esc(ac)} 12%,transparent)">${ak}</span>`).join(''):''}
          ${isEnabledInSheet?`<button type="button" data-action="toggle-opt-status" data-key="${def.k}" aria-label="${esc(def.name)} entfernen" data-tip="Optionalen Statuseffekt „${esc(def.name)}“ aus diesem Charakterbogen entfernen (über „+ Statuseffekt“ jederzeit wieder hinzufügbar)" class="btn btn-ghost w-7 h-7 p-0 hover:text-[var(--st-danger)]">${icon('trash','w-3.5 h-3.5')}</button>`:`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold border st-tone-warn" data-tip="Temporär eingeblendet, da dieser Effekt gerade aktiv ist">Aktiv</span>`}
        </div>
      </div>
      ${advSummary?`<div><span id="stSumBadge_${def.k}" class="inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-bold max-w-full break-words whitespace-normal leading-snug ${on?sumOnCls:'st-tone-muted'}">${esc(advSummary)}</span></div>`:''}
      <p class="text-[11px] leading-relaxed t-mut break-words">${esc(def.desc)}</p>
    </div>
    ${isStackable?`<div class="flex items-center gap-1 flex-wrap pt-1.5 border-t bdr-line text-[11px] tabular min-w-0">
      <span class="font-bold t-mut mr-0.5" data-tip="Anzahl der Stapel für ${esc(def.name)}">Stapel:</span>
      <button type="button" data-action="step-status-stack" data-key="${def.k}" data-d="-1" ${v.stacks<=1?'disabled':''} class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">−</button>
      ${[1,2,3].map(n=>`<button type="button" data-action="set-status-stack" data-key="${def.k}" data-val="${n}" class="btn min-h-[32px] sm:min-h-0 py-1 sm:py-0.5 px-2 sm:px-1.5 text-[11px] font-bold ${v.stacks===n?(on?'btn-pri':'st-tone-acc'):'opacity-75'}">${n}×</button>`).join('')}
      <button type="button" data-action="step-status-stack" data-key="${def.k}" data-d="1" class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">+</button>
      <input id="stStackInp_${def.k}" data-st-stacks="${def.k}" type="text" inputmode="numeric" value="${v.stacks}" data-tip="Stapel-Anzahl direkt eingeben" class="inp w-14 md:w-10 text-center font-bold !py-1 md:!py-0.5 !px-1 text-[11px]"/>
    </div>`:''}
    ${(hasStat||hasAdv)?`<div class="flex flex-wrap items-center justify-end gap-2 pt-1.5 border-t bdr-line text-[11px] tabular">
      ${hasStat?`<label class="inline-flex items-center gap-1" data-tip="Manueller Overwrite für ${esc(def.statLbl)} (Standard: ${fmtSign(v.autoStat)})">
        <span class="font-bold ${isPos?'st-txt-ok':'st-txt-danger'}">${esc(def.statLbl)}:</span>
        <input id="stStatOvr_${def.k}" data-st-ovr="${def.k}:stat" type="text" inputmode="numeric" value="${fmtSign(v.effStat)}" class="inp w-16 md:w-12 text-center font-bold !py-1 md:!py-0.5 !px-1 text-[11px] ${v.hasStatOvr?'st-tone-warn':(isPos?'st-txt-ok':'st-txt-danger')}"/>
        <button type="button" id="stStatRst_${def.k}" data-action="reset-status-ovr" data-key="${def.k}" data-field="stat" data-tip="Manueller Overwrite aktiv – Klicken für Standard (${fmtSign(v.autoStat)})" class="text-[10px] font-bold st-txt-warn hover:underline ${v.hasStatOvr?'':'hidden'}">(${fmtSign(v.autoStat)})</button>
      </label>`:''}
      ${hasAdv?`<label class="inline-flex items-center gap-1" data-tip="Manueller Overwrite für ${isPos?'Vorteile':'Nachteile'} auf ${scopeTxt} (Standard: +${v.autoAdv})">
        <span class="font-bold ${isPos?'st-txt-ok':'st-txt-danger'}">${isPos?'Vort.':'Nacht.'}:</span>
        <input id="stAdvOvr_${def.k}" data-st-ovr="${def.k}:adv" type="text" inputmode="numeric" value="+${v.effAdv}" class="inp w-16 md:w-12 text-center font-bold !py-1 md:!py-0.5 !px-1 text-[11px] ${v.hasAdvOvr?'st-tone-warn':(isPos?'st-txt-ok':'st-txt-danger')}"/>
        <button type="button" id="stAdvRst_${def.k}" data-action="reset-status-ovr" data-key="${def.k}" data-field="adv" data-tip="Manueller Overwrite aktiv – Klicken für Standard (+${v.autoAdv})" class="text-[10px] font-bold st-txt-warn hover:underline ${v.hasAdvOvr?'':'hidden'}">(+${v.autoAdv})</button>
      </label>`:''}
    </div>`:''}
  </div>`;
}

export function fmtCustomStatusModuleSummary(mod){
  if(!mod||!mod.type) return '';
  if(mod.type==='stat') return `📊 ${mod.target}: ${mod.signChoice?'±'+String(mod.val||'0').replace(/^[+-]/,''):mod.val}${mod.perStack?' /Stapel':''}`;
  if(mod.type==='roll_mod'){
    const kLbl=mod.kind==='adv'?'Test-Vorteil(e)':mod.kind==='dis'?'Test-Nachteil(e)':mod.kind==='scale_adv'?'Skal.-Vorteil(e)':mod.kind==='scale_dis'?'Skal.-Nachteil(e)':mod.kind==='both_adv'?'Test+Skal.-Vort.':mod.kind==='both_dis'?'Test+Skal.-Nacht.':mod.kind==='ignore_dis'?'Test-Nacht. ign.':mod.kind==='th'?'Schwelle':'Wurf-Mod';
    const isPureScale=mod.kind==='scale_adv'||mod.kind==='scale_dis';
    const aks=Array.isArray(mod.attrKeys)&&mod.attrKeys.length?mod.attrKeys:(mod.attrKey?[mod.attrKey]:[]);
    const scLbl=isPureScale?(mod.scope==='attr'?(aks.join('/')||'Attr'):'Alle Attr.'):(mod.scope==='hit'?'Treffer':mod.scope==='defense'?'Abwehr':mod.scope==='attr'?(aks.join('/')||'Attr'):mod.scope==='skill'?(mod.skillName||'Fert.'):'Alle');
    const sitTxt=(!isPureScale&&mod.situational)?` [Situativ${mod.sitLabel?`: ${mod.sitLabel}`:''}]`:'';
    return `🎲 ${mod.kind==='th'||mod.kind==='rollmod'?fmtSign(toInt(mod.val,0)):`+${Math.abs(toInt(mod.val,1))}`} ${kLbl}${mod.perStack?' /Stapel':''} (${scLbl})${sitTxt}`;
  }
  if(mod.type==='roll_twice') return `⚖️ 2× W100 (${mod.pick==='highest'?'Höherer':'Niedrigerer'} zählt)`;
  if(mod.type==='damage_mod'){
    const dirLbl=mod.dir==='incoming'?'Erlittener':'Verursachter';
    const pLbl=mod.pool==='all'?'Schaden':mod.pool.toUpperCase();
    return `💥 ${dirLbl} ${pLbl} ${fmtSign(toInt(mod.val,0))}${mod.perStack!==false?' /Stapel':''}${mod.dmgTypes?` (${mod.dmgTypes})`:''}`;
  }
  if(mod.type==='trigger'){
    const evMap={turnStart:'Zugbeginn',turnEnd:'Zugende',phaseStart:'Rundenbeginn',phaseEnd:'Rundenende',pause:'Pause',pauseStart:'Anfang Pause',pauseEnd:'Ende Pause',rest:'Rast',restStart:'Anfang Rast',restEnd:'Ende Rast',attack:'Angriff',damaged:'Schaden',expire:'Ablauf'};
    let actTxt='';
    if(mod.action==='heal'){
      actTxt=mod.res==='lp_mlp_regen'?'💚 LP & mLP Regen':`💚 +${mod.expr||mod.delta} ${getResLabel(mod.res||'lp')}`;
    }else if(mod.action==='damage'){
      actTxt=`💥 −${mod.expr||mod.delta} ${getResLabel(mod.res||'lp')}${mod.dmgType?` (${mod.dmgType})`:''}`;
    }else if(mod.action==='mod_stacks'){
      actTxt=`Stapel ${mod.expr||fmtSign(toInt(mod.delta,-1))}`;
    }else if(mod.action==='remove'){
      actTxt='Entfernen';
    }else if(mod.action==='mod_res'){
      actTxt=`${getResLabel(mod.res||'lp')} ${mod.expr||fmtSign(toInt(mod.delta,-1))}`;
    }else{
      actTxt=mod.note||'Hinweis';
    }
    return `⏱ ${evMap[mod.event]||mod.event}: ${actTxt}`;
  }
  if(mod.type==='shake_off') return `🔓 Abschütteln (${mod.attrKey||'WK'} vs. ${toInt(mod.diff,50)}${toInt(mod.advPerFail,1)>0?`, +${toInt(mod.advPerFail,1)}V/Fehlversuch`:''})`;
  if(mod.type==='rest_rule'){
    const blk=[mod.blockLpRegen?'LP':'',mod.blockMlpRegen?'mLP':''].filter(Boolean).join(' & ');
    return blk?`🌙 Rast: keine ${blk}-Regen`:'🌙 Rast-Regel';
  }
  if(mod.type==='alias') return `🔗 Zählt als: ${(mod.keys||[]).join(', ')||'—'}`;
  return '';
}

export function renderCustomStatusCard(def,idx,total,M){
  const v=getStatusEffValues(def.k);
  const on=v.active, paused=Boolean(v.rulesPaused);
  const ac=def.color||(def.polarity==='pos'?'var(--st-ok)':def.polarity==='neutral'?'var(--st-info)':'var(--st-danger)');
  const timerFx=on?getStatusActiveTimer(def.k):null;
  const isStackable=def.stackable!==false;
  const maxSt=def.maxStacksExpr?evalCustomStatusMaxStacks(def,M,S):null;
  const polCls=def.polarity==='pos'?'is-pos':def.polarity==='neutral'?'is-neutral':'is-neg';
  const btnOnCls=def.polarity==='pos'?'btn-ok':def.polarity==='neutral'?'st-tone-info':'btn-err';
  const polBadgeCls=def.polarity==='pos'?'st-tone-ok':def.polarity==='neutral'?'st-tone-info':'st-tone-danger';
  const polTag=def.polarity==='pos'?'Positiv':def.polarity==='neutral'?'Neutral':'Negativ';
  const mods=Array.isArray(def.modules)?def.modules:[];
  const soMod=mods.find(m=>m&&m.type==='shake_off')||null;
  const trigMods=mods.filter(m=>m&&m.type==='trigger'&&m.action!=='reminder');
  const signMod=mods.find(m=>m&&m.type==='stat'&&m.signChoice)||null;
  const decayLbl=def.stackDecayMode==='decay_one'?'−1 Stapel/Ablauf':def.stackDecayMode==='independent'?'Getrennte Stapel':'Neuster Stapel verlängert alle';
  return `<div id="stCard_${esc(def.k)}" class="st-status-card ${on?polCls:''} flex flex-col justify-between gap-2 min-w-0" style="border-left:3px solid ${esc(ac)}">
    <div class="space-y-2 min-w-0">
      <div class="flex flex-wrap items-start justify-between gap-1.5 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
          <button type="button" data-action="toggle-status-eff" data-key="${esc(def.k)}" data-tip="${esc((def.desc||def.name)+'\nKlicken zum '+(on?'Deaktivieren':'Aktivieren'))}" class="btn py-1.5 sm:py-1 px-2.5 text-xs font-bold shrink-0 min-h-[36px] sm:min-h-0 ${on?btnOnCls:''}">
            ${on?icon('check','w-3.5 h-3.5'):''}
            <span>${esc(def.icon||'✨')}</span>
            <span>${esc(def.name)}</span>
            ${isStackable&&on?`<span class="px-1.5 py-0.2 rounded st-subtle-box text-[10px] tabular">${v.stacks}${maxSt!==null?`/${maxSt}`:'×'}</span>`:''}
          </button>
          ${timerFx?`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border st-tone-info text-[10px] font-bold tabular shrink-0" data-tip="${esc(`Laufzeit via ${timerFx.name}: ${fxLeftLabel(timerFx)}`)}">${icon('clock','w-3 h-3')}<span>${esc(fxLeftLabel(timerFx))}</span><button type="button" data-action="detach-status-timer" data-key="${esc(def.k)}" data-tip="Timer lösen &amp; Status manuell behalten (Initiative ändert ihn nicht mehr)" class="inline-flex items-center ml-0.5 hover:opacity-75 cursor-pointer">${icon('pin','w-3 h-3')}</button></span>`:''}
          ${on?renderInlineStatusTimerSelect(def.k,timerFx):''}
          <span class="px-1.5 py-0.5 rounded text-[10px] font-bold border ${polBadgeCls}">${polTag}</span>
          ${def.isResource?`<span class="px-1.5 py-0.5 rounded text-[10px] font-bold border st-tone-teal" data-tip="Als Kraft-Ressource nutzbar (z. B. bei den Kosten einer Kraft/eines Augments auswählbar)">Ressource</span>`:''}
          ${paused?`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border st-tone-warn">${icon('pause','w-2.5 h-2.5')}<span>Regeln pausiert</span></span>`:''}
        </div>
        <div class="inline-flex items-center gap-0.5 shrink-0">
          ${mods.length?`<button type="button" data-action="toggle-cust-st-pause" data-key="${esc(def.k)}" data-tip="${paused?'Systemische Bausteine wieder aktivieren':'Systemische Bausteine pausieren (Status bleibt rein visuell/manuell)'}" class="btn btn-ghost w-7 h-7 p-0 ${paused?'st-tone-warn border':''}">${icon(paused?'play':'pause','w-3.5 h-3.5')}</button>`:''}
          <button type="button" data-action="move-cust-st" data-key="${esc(def.k)}" data-dir="-1" ${idx<=0?'disabled':''} aria-label="Nach oben" data-tip="Nach oben sortieren" class="btn btn-ghost w-7 h-7 p-0">${icon('arrowUp','w-3.5 h-3.5')}</button>
          <button type="button" data-action="move-cust-st" data-key="${esc(def.k)}" data-dir="1" ${idx>=total-1?'disabled':''} aria-label="Nach unten" data-tip="Nach unten sortieren" class="btn btn-ghost w-7 h-7 p-0">${icon('arrowDown','w-3.5 h-3.5')}</button>
          <button type="button" data-action="open-cust-st-editor" data-key="${esc(def.k)}" aria-label="Bearbeiten" data-tip="Statuseffekt &amp; Bausteine bearbeiten" class="btn btn-ghost w-7 h-7 p-0">${icon('edit','w-3.5 h-3.5')}</button>
          <button type="button" data-action="dup-cust-st" data-key="${esc(def.k)}" aria-label="Duplizieren" data-tip="Duplizieren" class="btn btn-ghost w-7 h-7 p-0">${icon('copy','w-3.5 h-3.5')}</button>
          <button type="button" data-action="del-cust-st" data-key="${esc(def.k)}" aria-label="Löschen" data-tip="Löschen" class="btn btn-ghost w-7 h-7 p-0 hover:text-[var(--st-danger)]">${icon('trash','w-3.5 h-3.5')}</button>
        </div>
      </div>
      ${def.desc?`<p class="text-[11px] leading-relaxed t-mut break-words">${esc(def.desc)}</p>`:''}
      ${mods.length?`<div class="flex flex-wrap gap-1 ${paused?'opacity-50 line-through':''}">${mods.map(m=>{const txt=fmtCustomStatusModuleSummary(m);return txt?`<span class="px-1.5 py-0.5 rounded-md st-subtle-box text-[10px] font-semibold break-words">${esc(txt)}</span>`:'';}).join('')}</div>`:`<div class="text-[10px] t-mut italic">Reine Textbeschreibung (keine automatischen Bausteine).</div>`}
      ${(isStackable&&def.maxStacksExpr)?`<div class="text-[10px] font-bold st-txt-info tabular">Max. Stapel: <strong>${maxSt!==null?maxSt:'—'}</strong> <span class="t-mut font-normal">(${esc(def.maxStacksExpr)} • ${decayLbl})</span></div>`:''}
    </div>
    ${(isStackable||signMod)?`<div class="flex items-center gap-1 flex-wrap pt-1.5 border-t bdr-line text-[11px] tabular min-w-0">
      ${isStackable?`<span class="font-bold t-mut mr-0.5">Stapel:</span>
      <button type="button" data-action="step-status-stack" data-key="${esc(def.k)}" data-d="-1" ${v.stacks<=1?'disabled':''} class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">−</button>
      ${[1,2,3].map(n=>`<button type="button" data-action="set-status-stack" data-key="${esc(def.k)}" data-val="${n}" class="btn min-h-[32px] sm:min-h-0 py-1 sm:py-0.5 px-2 sm:px-1.5 text-[11px] font-bold ${v.stacks===n?(on?'btn-pri':'st-tone-acc'):'opacity-75'}">${n}×</button>`).join('')}
      <button type="button" data-action="step-status-stack" data-key="${esc(def.k)}" data-d="1" class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">+</button>
      <input id="stStackInp_${esc(def.k)}" data-st-stacks="${esc(def.k)}" type="text" inputmode="numeric" value="${v.stacks}" data-tip="Stapel direkt eingeben (manuell auch über Limit hinaus überschreibbar)" class="inp w-14 md:w-10 text-center font-bold !py-1 md:!py-0.5 !px-1 text-[11px]"/>`:''}
      ${signMod?`<div class="inline-flex items-center gap-1 ml-auto"><button type="button" data-action="set-status-inidir" data-key="${esc(def.k)}" data-dir="1" class="btn py-0.5 px-2 text-[10px] font-bold ${v.iniDir>0?'st-tone-warn':'opacity-75'}">+${esc(String(signMod.val||'').replace(/^[+-]/,''))} ${esc(signMod.target)}</button><button type="button" data-action="set-status-inidir" data-key="${esc(def.k)}" data-dir="-1" class="btn py-0.5 px-2 text-[10px] font-bold ${v.iniDir<0?'st-tone-warn':'opacity-75'}">−${esc(String(signMod.val||'').replace(/^[+-]/,''))} ${esc(signMod.target)}</button></div>`:''}
    </div>`:''}
    ${(on&&!paused&&trigMods.length)?`<div class="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t bdr-line text-[11px]">
      <span class="text-[10px] t-mut">Trigger manuell ausführen (auch ohne Initiative):</span>
      <button type="button" data-action="run-cust-st-triggers" data-key="${esc(def.k)}" class="btn py-1 px-2.5 text-[11px] font-bold st-tone-warn">${icon('play','w-3 h-3')}<span>Jetzt auslösen</span></button>
    </div>`:''}
    ${soMod?`<div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t bdr-line text-[11px] tabular">
      <button type="button" data-action="roll-cust-st-shakeoff" data-key="${esc(def.k)}" class="btn btn-pri py-1 px-2.5 text-[11px] font-bold">${icon('dice','w-3.5 h-3.5')}<span>Abschütteln (${esc(soMod.attrKey||'WK')} vs. ${toInt(soMod.diff,50)}${v.failCount*toInt(soMod.advPerFail,1)>0?` • +${v.failCount*toInt(soMod.advPerFail,1)}V`:''})</span></button>
      <div class="inline-flex items-center gap-1">
        <span class="text-[10px] font-bold t-mut">Fehlversuche:</span>
        <button type="button" data-action="step-cust-st-fail" data-key="${esc(def.k)}" data-d="-1" ${v.failCount<=0?'disabled':''} class="btn w-6 h-6 p-0 text-[10px] font-bold">−</button>
        <span class="min-w-[1.25rem] text-center font-bold st-txt-warn">${v.failCount}</span>
        <button type="button" data-action="step-cust-st-fail" data-key="${esc(def.k)}" data-d="1" class="btn w-6 h-6 p-0 text-[10px] font-bold">+</button>
      </div>
    </div>`:''}
  </div>`;
}

function renderCompactStatusTile(def, M){
  const v=getStatusEffValues(def.k);
  const on=v.active;
  const isCustom=Boolean(def.isCustom);
  const isStackable=def.stackable!==false;
  const timerFx=on?getStatusActiveTimer(def.k):null;
  const pol=isCustom?(def.polarity||'neg'):(def.isPos?'pos':'neg');
  const ac=def.accent||def.color||(S.attrColors?.[def.group])||(pol==='pos'?'var(--st-ok)':pol==='neutral'?'var(--st-info)':'var(--st-danger)');
  const onTileCls=pol==='pos'?'is-pos':pol==='neutral'?'is-neutral':'is-neg';
  const icoHtml=isCustom?`<span class="text-sm leading-none shrink-0">${esc(def.icon||'✨')}</span>`:renderSystemIconHtml('status_'+def.k,'w-4 h-4');
  const maxSt=isCustom&&def.maxStacksExpr?evalCustomStatusMaxStacks(def,M,S):null;
  const tipLines=[def.name];
  if(!isCustom&&!def.extended){
    tipLines.push(`${fmtSign(v.effStat)} ${def.statLbl} • +${v.effAdv} ${def.appliesToScaling?'Test-/Skal.-':''}${def.isPos?'Vort.':'Nacht.'} (${def.attrs.join('/')})`);
  }else if(!isCustom&&def.extended&&def.statKey){
    tipLines.push(`${fmtSign(v.effStat)} ${def.statLbl} (frei nach erholsamer Rast)`);
  }
  if(def.desc) tipLines.push(def.desc);
  if(timerFx) tipLines.push(`Laufzeit: ${fxLeftLabel(timerFx)}`);
  tipLines.push(on?'Klicken zum Deaktivieren':'Klicken zum Aktivieren');
  tipLines.push('Ziehen zum Umsortieren');
  const mods=isCustom&&Array.isArray(def.modules)?def.modules:[];
  const soMod=mods.find(m=>m&&m.type==='shake_off')||null;
  const trigMods=mods.filter(m=>m&&m.type==='trigger'&&m.action!=='reminder');
  const showIniPrompt=def.hasIniChoice&&on&&UI.statusIniPromptKey===def.k;

  const hasActiveCtrls=Boolean(on&&(isStackable||def.hasIniChoice||(!v.rulesPaused&&trigMods.length)||soMod));
  return `<div draggable="true" data-drag-status="${esc(def.k)}" data-status-tile="${esc(def.k)}" class="st-status-tile min-w-0 flex flex-col justify-between ${on?onTileCls:''}" style="--st-ac:${esc(ac)}">
    <div class="flex items-center justify-between gap-1 px-2 py-1.5 min-w-0">
      <span class="t-mut opacity-45 hover:opacity-100 cursor-grab select-none shrink-0 inline-flex items-center" title="Ziehen zum Umsortieren" aria-hidden="true">${icon('grip','w-3 h-3')}</span>
      <button type="button" data-action="toggle-status-eff" data-key="${esc(def.k)}" data-tip="${esc(tipLines.join('\n'))}" class="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer bg-transparent border-none p-0 text-inherit">
        <span class="inline-flex items-center justify-center w-3.5 h-3.5 rounded border ${on?'border-current':'bdr-line opacity-55'} shrink-0">${on?icon('check','w-2.5 h-2.5'):''}</span>
        ${icoHtml}
        <span class="text-xs font-bold truncate">${esc(def.name)}</span>
      </button>
      ${timerFx?`<span class="inline-flex items-center st-txt-info shrink-0" data-tip="${esc(`Laufzeit: ${fxLeftLabel(timerFx)}`)}">${icon('clock','w-3 h-3')}</span>`:''}
    </div>
    ${hasActiveCtrls?`<div class="px-2 pb-1.5 pt-1 border-t bdr-line flex flex-wrap items-center justify-between gap-1 tabular">
      ${isStackable?`<div class="inline-flex items-center gap-0.5 shrink-0">
        <button type="button" data-action="step-status-stack" data-key="${esc(def.k)}" data-d="-1" ${v.stacks<=1?'disabled':''} aria-label="Stapel minus 1" class="btn w-6 h-6 p-0 text-[11px] font-bold">−</button>
        <span class="px-1.5 text-[11px] font-bold">${v.stacks}${maxSt!==null?`/${maxSt}`:'×'}</span>
        <button type="button" data-action="step-status-stack" data-key="${esc(def.k)}" data-d="1" aria-label="Stapel plus 1" class="btn w-6 h-6 p-0 text-[11px] font-bold">+</button>
      </div>`:'<span></span>'}
      <div class="inline-flex items-center gap-1 shrink-0">
        ${def.hasIniChoice?`<button type="button" data-action="set-status-inidir" data-key="${esc(def.k)}" data-dir="${cycleIniDir(v.iniDir)}" data-tip="Initiative-Wahl umschalten (+10 / ±0 / −10 pro Stapel)" class="px-1.5 py-0.5 rounded border st-tone-warn text-[10px] font-bold">${fmtIniDirLabel(v.iniDir,v.stacks)}</button>`:''}
        ${!v.rulesPaused&&trigMods.length?`<button type="button" data-action="run-cust-st-triggers" data-key="${esc(def.k)}" aria-label="Trigger auslösen" data-tip="Trigger manuell auslösen" class="btn w-6 h-6 p-0 st-tone-warn">${icon('play','w-3 h-3')}</button>`:''}
        ${soMod?`<button type="button" data-action="roll-cust-st-shakeoff" data-key="${esc(def.k)}" aria-label="Abschütteln würfeln" data-tip="Abschütteln würfeln (${esc(soMod.attrKey||'WK')} vs. ${toInt(soMod.diff,50)})" class="btn w-6 h-6 p-0 btn-pri">${icon('dice','w-3 h-3')}</button>`:''}
      </div>
    </div>`:''}
    ${showIniPrompt?`<div class="px-2 pb-1.5 flex items-center justify-between gap-1 text-[10px] border-t bdr-line pt-1">
      <span class="font-bold st-txt-warn">Ini?</span>
      <div class="inline-flex gap-1">
        <button type="button" data-action="confirm-status-inidir" data-key="${esc(def.k)}" data-dir="1" class="btn py-0 px-1.5 text-[10px] font-bold st-tone-warn">+${10*v.stacks}</button>
        <button type="button" data-action="confirm-status-inidir" data-key="${esc(def.k)}" data-dir="0" class="btn py-0 px-1.5 text-[10px] font-bold st-tone-warn">±0</button>
        <button type="button" data-action="confirm-status-inidir" data-key="${esc(def.k)}" data-dir="-1" class="btn py-0 px-1.5 text-[10px] font-bold st-tone-warn">−${10*v.stacks}</button>
      </div>
    </div>`:''}
  </div>`;
}

export function renderStatusEffectsSection(){
  const M=calcActiveMods();
  const compact=isWidgetCompact('attributes','status');
  const baseList=STATUS_DEFS.filter(d=>!d.extended);
  const enabledOptKeys=new Set(getEnabledOptionalStatusKeys(S));
  // Optionale System-Effekte (Unruhe, Nass, Schock, Gepflegt, Getröstet, Wehrlos, Flink …) nur anzeigen, wenn für diesen Bogen aktiviert ODER gerade aktiv (Sicherheitsnetz)
  const visibleExtList=STATUS_DEFS.filter(d=>d.extended&&(enabledOptKeys.has(d.k)||Boolean(S.statusEffects?.[d.k]?.active)));
  const customList=Array.isArray(S.customStatusDefs)?S.customStatusDefs:[];
  const posList=baseList.filter(d=>d.isPos), negList=baseList.filter(d=>!d.isPos);
  const allDefs=[...STATUS_DEFS,...customList];
  const actList=allDefs.map(d=>getStatusEffValues(d.k)).filter(v=>v.active);
  const isCol=!compact&&isTab1SecCollapsed('status');
  const iniManual=S.iniAutoMode==='manual';

  const fmtActiveChip=(v)=>{
    if(v.def.isCustom){
      const stackTxt=(v.def.stackable!==false&&v.stacks>1)?` ${v.stacks}×`:'';
      const chipCls=v.def.polarity==='pos'?'!border-emerald-500/50 !bg-emerald-500/15 !st-txt-ok':v.def.polarity==='neutral'?'!border-sky-500/50 !bg-sky-500/15 !st-txt-info':'!border-rose-500/50 !bg-rose-500/15 !st-txt-danger';
      const tip=`${v.def.name}${stackTxt}${v.rulesPaused?' [Regeln pausiert]':''}: ${v.def.desc||'Benutzerdefinierter Statuseffekt'}\nKlicken zum Deaktivieren`;
      return `<button type="button" data-action="toggle-status-eff" data-key="${esc(v.def.k)}" data-tip="${esc(tip)}" class="tag inline-flex items-center gap-1 ${chipCls} tabular cursor-pointer"><span>${esc(v.def.icon||'✨')}</span><span>${esc(v.def.name)}${stackTxt}${v.rulesPaused?' ⏸':''} ✕</span></button>`;
    }
    if(v.def.extended){
      const stackTxt=(v.def.stackable!==false&&v.stacks>1)?` ${v.stacks}×`:'';
      const extChipCls=v.def.isPos?'!border-emerald-500/50 !bg-emerald-500/15 !st-txt-ok':'!border-rose-500/50 !bg-rose-500/15 !st-txt-danger';
      const tip=`${v.def.name}${stackTxt}: ${v.def.desc}\nKlicken zum Deaktivieren`;
      return `<button type="button" data-action="toggle-status-eff" data-key="${v.def.k}" data-tip="${esc(tip)}" class="tag inline-flex items-center gap-1 ${extChipCls} tabular cursor-pointer">${renderSystemIconHtml('status_' + v.def.k, 'w-3.5 h-3.5')}<span>${esc(v.def.name)}${stackTxt} ✕</span></button>`;
    }
    return `<button type="button" data-action="toggle-status-eff" data-key="${v.def.k}" data-tip="${esc(v.def.name+' ('+v.stacks+'×): '+fmtSign(v.effStat)+' '+v.def.statLbl+', +'+v.effAdv+' '+(v.def.appliesToScaling?'Test-/Skal.-':'')+(v.def.isPos?'Vort.':'Nacht.')+' auf '+v.def.attrs.join('/')+'\nKlicken zum Deaktivieren')}" class="tag inline-flex items-center gap-1 ${v.def.isPos?'!border-emerald-500/50 !bg-emerald-500/15 !st-txt-ok':'!border-rose-500/50 !bg-rose-500/15 !st-txt-danger'} tabular cursor-pointer">${renderSystemIconHtml('status_' + v.def.k, 'w-3.5 h-3.5')}<span>${esc(v.def.name)}${v.stacks>1?` ${v.stacks}×`:''} ✕</span></button>`;
  };

  const compactAllList=getOrderedCompactStatusDefs(baseList,visibleExtList,customList,S);

  return `<section id="statusEffectsSec" class="card t1-card space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2 ${isCol?'':'border-b bdr-line pb-2'}">
      <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
        ${!compact?`<button type="button" data-action="toggle-status-sec" aria-expanded="${!isCol}" data-tip="${isCol?'Statuseffekte ausklappen':'Statuseffekte einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${isCol?'▸':'▾'}</button>`:''}
        <h3 class="text-sm sm:text-base font-extrabold cursor-help" data-tip="Positive &amp; negative Standard-Statuseffekte sowie pro Charakterbogen einzeln konfigurierbare optionale Effekte (Unruhe, Nass, Schock, Vorlagen &amp; Eigene).">⚡ Statuseffekte</h3>
        <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular ${actList.length?'bdr-acc bg-acc-soft text-acc':''}">${actList.length} aktiv</span>
        ${!compact&&isCol?actList.map(fmtActiveChip).join(''):''}
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        ${!compact?`<button type="button" data-action="open-status-add-menu" aria-haspopup="menu" data-tip="Vorlagen (inkl. Unruhe, Nass, Schock) importieren oder eigene Statuseffekte erstellen" class="btn py-1 px-2 text-xs font-extrabold bdr-acc bg-acc-soft text-acc">+ Statuseffekt</button>`:''}
        ${!compact?`<button type="button" data-action="toggle-ini-automode" data-tip="${iniManual?'Alle automatischen Initiative-Tracker sind AUS: Die Initiative verändert NICHTS automatisch am Charakterbogen. Anklicken zum Aktivieren.':'Auto-Tracker AN: Die Initiative synchronisiert Runden-Aktionen, Effekt-Timer &amp; Trigger automatisch. Anklicken, um alles manuell zu steuern.'}" class="btn py-1 px-2 text-[11px] font-extrabold ${iniManual?'border-amber-400/70 bg-amber-500/20 st-txt-warn':'opacity-85 hover:opacity-100'}">${iniManual?'✋ Ini-Auto: AUS':'⚡ Ini-Auto: AN'}</button>`:''}
        ${actList.length?`<button type="button" data-action="reset-all-status" data-tip="Alle aktiven Statuseffekte deaktivieren" class="btn btn-err py-1 px-2 text-xs">↺</button>`:''}
        ${renderWidgetCtrlGroup('attributes','status')}
      </div>
    </div>
    ${compact
      ?`<div class="wg-compact-st-wrap"><div class="wg-compact-st-grid">${compactAllList.map(d=>renderCompactStatusTile(d,M)).join('')}</div></div>`
      :(!isCol?`<div class="space-y-4">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-1">
              <span class="text-xs font-extrabold st-txt-ok uppercase tracking-wider">✨ Positive Statuseffekte</span>
              <span class="text-[11px] t-mut">Vorteile &amp; Bonus-Werte</span>
            </div>
            ${posList.map(d=>renderStatusEffectCard(d)).join('')}
          </div>
          <div class="space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-1">
              <span class="text-xs font-extrabold st-txt-danger uppercase tracking-wider">💀 Negative Statuseffekte</span>
              <span class="text-[11px] t-mut">Nachteile &amp; Abzüge</span>
            </div>
            ${negList.map(d=>renderStatusEffectCard(d)).join('')}
          </div>
        </div>
        ${(visibleExtList.length||customList.length)
          ?`<div class="pt-3 border-t bdr-line space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs font-extrabold st-txt-mlp uppercase tracking-wider">🧩 Optionale &amp; eigene Statuseffekte</span>
                  <span class="pill cursor-default text-[10px] py-0.5 px-2 tabular">${visibleExtList.length+customList.length}</span>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <button type="button" data-action="open-status-add-menu" class="btn py-1 px-2 text-xs font-bold bdr-acc bg-acc-soft text-acc">+ Verwalten / Import</button>
                  <button type="button" data-action="open-cust-st-templates" class="btn py-1 px-2 text-xs font-bold border-amber-400/50 bg-amber-500/12 st-txt-warn">📋 Vorlagen (${CUSTOM_STATUS_TEMPLATES.length})</button>
                </div>
              </div>
              ${visibleExtList.length?`<div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">${visibleExtList.map(d=>renderExtendedStatusEffectCard(d)).join('')}</div>`:''}
              ${customList.length?`<div class="grid grid-cols-1 lg:grid-cols-2 gap-2.5">${customList.map((d,i)=>renderCustomStatusCard(d,i,customList.length,M)).join('')}</div>`:''}
            </div>`
          :`<div class="pt-2 border-t bdr-line flex flex-wrap items-center justify-between gap-2 text-[11px] t-mut">
              <span>Optionale Zustände (Unruhe, Nass, Schock), Vorlagen &amp; eigene Statuseffekte sind pro Charakterbogen einzeln hinzufügbar.</span>
              <button type="button" data-action="open-status-add-menu" class="btn py-1 px-2.5 text-xs font-bold bdr-acc bg-acc-soft text-acc shrink-0">+ Statuseffekt hinzufügen</button>
            </div>`}
      </div>`:'')}
  </section>`;
}

export function tplAttributes(){
  const M=calcActiveMods(),iniBase=getIniBase(),ini=getIniTot(M),iniDiff=ini-iniBase,bst=getEffBst(M),crCol=getSecCol('cres'),iniCol=getSecCol('ini'),cresBase=getCresBase(),cresMax=getCresMax(M),lpRegAuto=getLpRegenAuto(M),lpReg=getLpRegen(M),lpRegOvr=hasLpRegenOvr(),lpRegTip=esc(buildSecTip('lpRegen',M)),mlpRegAuto=getMlpRegenAuto(M),mlpReg=getMlpRegen(M),mlpRegOvr=hasMlpRegenOvr(),mlpRegTip=esc(buildSecTip('mlpRegen',M));
  const lpMax=getLpMax(M), mlpMax=getMlpMax(M), apMax=getApMax(M), mapMax=getMapMax(M);
  const isMob=isMobileLayout();
  const sizeCol=isTab1SecCollapsed('size');
  const sizeInfo=getCharSizeInfo(S), sizeList=getCharSizeList(S);
  const customSizeEntries=Array.isArray(S.charSize?.customLevels)?S.charSize.customLevels:[];
  const iniTip=esc(buildSecTip('ini',M)), cresTip=esc(buildSecTip('cres',M)), bstTip=esc(buildSecTip('bst',M));
  const attrTips=Object.fromEntries(ATTRS.map(a=>[a.k,esc(buildAttrTip(a.k,M))]));
  const mRsInfo=getMentalArmorSummary(M);
  const wL=toInt(S.thresholds.woundLight,0)+(M.woundLight||0), wM=toInt(S.thresholds.woundMedium,0)+(M.woundMedium||0), wH=toInt(S.thresholds.woundHeavy,0)+(M.woundHeavy||0);
  const tL=toInt(S.thresholds.traumaLight,0)+(M.traumaLight||0), tM=toInt(S.thresholds.traumaMedium,0)+(M.traumaMedium||0), tH=toInt(S.thresholds.traumaHeavy,0)+(M.traumaHeavy||0);
  const bstDelta0=bst-getBstAuto(), mv0=S.movements?.[0]||null;
  const mv0Auto=mv0?Math.max(0,toFlt(mv0.base,5)+M.moveBase+bstDelta0):0;
  const mv0HasOvr=mv0&&mv0.ovr!==undefined&&mv0.ovr!==null&&String(mv0.ovr).trim()!=='';
  const mv0Bew=mv0?(mv0HasOvr?Math.max(0,toFlt(mv0.ovr,mv0Auto)):mv0Auto):0;
  const hitHzObj=S.lastHzRoll!==null?S.hitZones.find(z=>{const m=String(z.range||'').match(/\d+/g);return m&&S.lastHzRoll>=Math.min(+m[0],+(m[1]??m[0]))&&S.lastHzRoll<=Math.max(+m[0],+(m[1]??m[0]));}):null;
  const activeQTabObj=QTABS.find(q=>q.k===S.quickTab)||QTABS[0];

  const renderSizePanel=()=>{
    if(sizeCol) return '';
    const hasExactOpt=sizeList.some(x=>x.level===sizeInfo.baseLevel);
    return `<div class="subcard p-3 mb-3 space-y-2.5 border border-amber-400/35 bg-amber-500/5 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="text-xs font-black st-txt-warn">📏 Charaktergröße</span>
          <span class="px-2 py-0.5 rounded-md border text-[11px] font-black tabular ${sizeInfo.hasOvr?'border-amber-400 bg-amber-500/20 st-txt-warn':'bdr-acc bg-acc-soft text-acc'}">${esc(sizeInfo.formatted)}${sizeInfo.hasOvr?' • Overwrite':''}</span>
        </div>
        <button type="button" data-action="toggle-t1-sec" data-sec="size" class="btn py-0.5 px-2 text-[11px] shrink-0">▴ Einklappen</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end min-w-0">
        <div class="md:col-span-6 min-w-0">
          <label class="block text-[10px] font-extrabold t-mut uppercase tracking-wider mb-1">Größenkategorie (Dropdown)</label>
          <select data-char-size-sel="1" class="inp w-full font-bold py-1.5 px-2 text-xs">
            ${!hasExactOpt?`<option value="${sizeInfo.baseLevel}" selected>Stufe ${sizeInfo.baseLevel>0?'+'+sizeInfo.baseLevel:sizeInfo.baseLevel}</option>`:''}
            ${sizeList.map(opt=>`<option value="${opt.level}" ${opt.level===sizeInfo.baseLevel?'selected':''}>${esc(opt.label)} (${opt.level>0?'+'+opt.level:opt.level})${opt.isCustom?' ★':''}</option>`).join('')}
          </select>
        </div>
        <div class="md:col-span-6 min-w-0">
          <label class="block text-[10px] font-extrabold t-mut uppercase tracking-wider mb-1">Manueller Stufen-Overwrite (beliebige Zahl)</label>
          <div class="flex flex-wrap items-center gap-1.5 tabular">
            <button type="button" data-action="char-size-ovr-step" data-d="-1" class="btn w-9 h-9 md:w-7 md:h-7 p-0 text-xs font-black shrink-0">−</button>
            <input id="inpCharSizeOvr" data-char-size-ovr="1" type="text" inputmode="numeric" value="${esc(sizeInfo.lvlStr)}" placeholder="${sizeInfo.baseLevel}" data-tip="Direkt eine beliebige Größenstufe eingeben (z. B. -3, 0, +3, +5). Leer lassen für Dropdown-Auswahl." class="inp w-20 md:w-16 text-center font-black py-1 px-1.5 text-xs ${sizeInfo.hasOvr?'!border-amber-400 st-txt-warn':'text-acc'}"/>
            <button type="button" data-action="char-size-ovr-step" data-d="1" class="btn w-9 h-9 md:w-7 md:h-7 p-0 text-xs font-black shrink-0">+</button>
            ${sizeInfo.hasOvr?`<button type="button" data-action="char-size-ovr-reset" data-tip="Manuellen Overwrite zurücksetzen auf Dropdown-Stufe (${sizeInfo.baseLevel>0?'+'+sizeInfo.baseLevel:sizeInfo.baseLevel})" class="btn py-1 px-2 text-[10px] font-black border-amber-400/60 bg-amber-500/15 st-txt-warn">↺ (${sizeInfo.baseLevel>0?'+'+sizeInfo.baseLevel:sizeInfo.baseLevel})</button>`:`<span class="text-[10px] t-mut">Dropdown aktiv</span>`}
          </div>
        </div>
      </div>
      <div class="pt-2 border-t bdr-line space-y-2 min-w-0">
        <span class="text-[10px] font-extrabold t-mut uppercase tracking-wider">➕ Weitere Größenstufe hinzufügen / Bezeichnung anpassen (z. B. −3, +3, +4 …)</span>
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <input id="inpCharSizeNewLvl" type="text" inputmode="numeric" placeholder="Stufe (+3 / -3)" class="inp w-28 sm:w-28 text-center font-bold py-1 px-2 text-xs tabular"/>
          <input id="inpCharSizeNewLbl" type="text" placeholder="Bezeichnung (z. B. Riesig / Winzig)" class="inp flex-1 min-w-[150px] font-bold py-1 px-2 text-xs"/>
          <button type="button" data-action="char-size-add-custom" class="btn btn-ok py-1 px-2.5 text-xs font-black shrink-0">+ Hinzufügen</button>
        </div>
        ${customSizeEntries.length?`<div class="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span class="text-[10px] font-bold t-mut">Eigene / angepasste Stufen:</span>
          ${customSizeEntries.map(ce=>`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-400/45 bg-amber-500/10 text-[11px] font-bold st-txt-warn tabular"><span>${esc(ce.label)} (${ce.level>0?'+'+ce.level:ce.level})</span><button type="button" data-action="char-size-del-custom" data-level="${ce.level}" data-tip="Eintrag entfernen / Standard wiederherstellen" class="text-rose-400 hover:st-txt-danger font-black ml-0.5">✕</button></span>`).join('')}
        </div>`:''}
      </div>
    </div>`;
  };

  const mkRow=(lbl,f,tip)=>`<tr><td class="text-left text-xs font-extrabold t-mut cursor-help" data-tip="${tip}">${lbl}</td>${ATTRS.map(a=>`<td class="ac-cell" style="--ac:${getAttrCol(a.k)}"><input data-at="${a.k}:${f}" type="text" inputmode="numeric" value="${esc(S.attributes[a.k][f])}" class="inp w-full text-center font-bold py-1 px-1"/></td>`).join('')}<td class="text-right text-xs font-extrabold t-mut">${lbl}</td></tr>`;
  const resBadge=(resKey)=>{const cap=getEffectivePoolCap(resKey,M);const burned=toInt(S.burned?.[resKey],0);const why=(S.burnedWhy?.[resKey]||[]).filter(Boolean);const burnTip=`Ausgebrannt: ${burned} ${getResLabel(resKey)}${why.length?`\nDurch: ${why.join(', ')}`:''}\nWeg bei erholsamer Rast oder Antippen.`;const burn=burned?`<button type="button" data-action="clear-burn" data-res="${esc(resKey)}" data-tip="${esc(burnTip)}" class="px-1.5 py-0.5 rounded text-[10px] font-black border border-rose-400/50 bg-rose-500/15 st-txt-danger tabular shrink-0">🔥 ${burned}</button>`:'';const exhAmt=resKey==='lp'?(M.exhaustionLp||0):resKey==='mlp'?(M.fatigueMlp||0):0;const exhBadge=exhAmt>0?`<span data-tip="${esc(`${resKey==='lp'?'Erschöpfung':'Ermüdung'}: Max-${resKey==='lp'?'LP':'mLP'} um ${exhAmt} reduziert (üblicherweise erst nach erholsamer Rast wieder voll ausheilbar).`)}" class="px-1.5 py-0.5 rounded text-[10px] font-black border ${resKey==='lp'?'st-tone-danger':'st-tone-mlp'} cursor-help tabular shrink-0 whitespace-nowrap">💤 −${exhAmt}</span>`:'';if(cap.reserved<=0)return exhBadge+burn;const srcs=getReservedSrcList(resKey);const bTip=`Reserviert: −${cap.reserved} ${getResLabel(resKey)} (Frei max. ${cap.effMax} von ${cap.fullMax})${srcs.length?`\n• ${srcs.join('\n• ')}`:''}`;return `${exhBadge}<span data-tip="${esc(bTip)}" class="px-1.5 py-0.5 rounded text-[10px] font-black border border-amber-400/60 bg-amber-500/20 st-txt-warn cursor-help tabular shrink-0 whitespace-nowrap">🔒 ${cap.reserved}</span>${burn}`;};
  const fmtSecSubLabel=(key)=>{
    const rf=resolveSecFormula(key,M);
    const isScaling=(key==='ap'&&isApScaling(S))||(key==='map'&&isMapScaling(S));
    const roundWrap=(e,r)=>r==='ceil'?`⌈${e}⌉`:r==='round'?`round(${e})`:e;
    if(!rf){
      if(key==='ap'||key==='map') return 'Statisch';
      return '';
    }
    const prefix=(rf.source==='manual'||rf.source==='power')?'📐 ':'';
    const modePfx=(key==='ap'||key==='map')?(isScaling?'Skalierend · ':'Formel · '):'';
    const srcTag=rf.source==='power'?' (Kraft)':rf.source==='manual'?' (eigen)':'';
    return `${prefix}${modePfx}${roundWrap(rf.expr,rf.round)}${srcTag}`;
  };
  const pool=(key,lbl,form,curF,modF,maxId,baseVal,maxVal)=>{const col=getSecCol(key),diff=maxVal-baseVal,tip=esc(buildSecTip(key,M));return `<div class="md:col-span-4 subcard sc-card flex flex-col justify-between gap-2.5 p-3 min-w-0" style="--sc:${esc(col)}"><div class="flex items-center justify-between gap-2 min-w-0"><div id="tip_${maxId}_hdr" data-tip="${tip}" class="min-w-0 cursor-help"><div class="text-xs font-extrabold flex flex-wrap items-center gap-1.5" style="color:${esc(col)}"><span class="truncate">${lbl}</span><span id="chip_${key}Max">${modChip(diff)}</span>${resBadge(key)}</div><div id="sub_${key}Form" class="text-[11px] t-mut truncate">${esc(form)}</div></div><div class="flex items-center gap-1.5 shrink-0"><label class="text-xs t-mut flex items-center gap-1">Mod <input id="inp_${modF}" data-sec="${modF}" type="text" inputmode="numeric" value="${esc(S.secondary[modF])}" class="inp w-14 sm:w-12 text-center font-bold py-1 px-1"/></label>${secGearBtn(key,col)}</div></div><div class="flex items-center justify-between gap-1.5 min-w-0"><button type="button" data-action="sec-step" data-field="${curF}" data-delta="-1" class="btn btn-err w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">−</button><div class="flex items-center justify-center flex-wrap gap-1.5 min-w-0 flex-1"><input id="inp_${curF}" data-sec="${curF}" type="text" inputmode="numeric" value="${esc(S.secondary[curF])}" class="inp w-[62px] sm:w-14 text-center text-base font-black"/><span class="t-mut font-bold">/</span><input id="${maxId}" data-sec-max="${key}" data-tip="${tip}" type="text" inputmode="numeric" value="${maxVal}" style="color:${esc(col)}" class="inp w-[62px] sm:w-14 text-center text-base font-black cursor-help"/><span id="val_${key}MaxEff" data-tip="${tip}" class="text-xs font-black cursor-help ${diff?'':'hidden'}" style="color:${esc(col)}">(${baseVal})</span></div><button type="button" data-action="sec-step" data-field="${curF}" data-delta="1" class="btn btn-ok w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">+</button></div></div>`;};
  const stam=(key,lbl,curF,maxF,modF)=>{const col=getSecCol(key),rf=resolveSecFormula(key,M),isForm=Boolean(rf),base=key==='ap'?getApBase():getMapBase(),mx=key==='ap'?apMax:mapMax,diff=mx-base,tip=esc(buildSecTip(key,M)),subLbl=fmtSecSubLabel(key);return `<div class="md:col-span-4 subcard sc-card flex flex-col justify-between gap-2.5 p-3 min-w-0" style="--sc:${esc(col)}"><div class="flex items-center justify-between gap-2 min-w-0"><div id="tip_${key}Max_hdr" class="min-w-0 cursor-help" data-tip="${tip}"><div class="text-xs font-extrabold flex flex-wrap items-center gap-1.5" style="color:${esc(col)}"><span class="truncate">${lbl}</span><span id="chip_${key}Max">${modChip(diff)}</span>${resBadge(key)}</div><div id="sub_${key}Form" class="text-[11px] t-mut truncate">${esc(subLbl)}</div></div><div class="flex items-center gap-1.5 shrink-0">${isForm?`<label class="text-xs t-mut flex items-center gap-1">Mod <input id="inp_${modF}" data-sec="${modF}" type="text" inputmode="numeric" value="${esc(S.secondary[modF]||0)}" class="inp w-14 sm:w-12 text-center font-bold py-1 px-1"/></label>`:''}${secGearBtn(key,col)}</div></div><div class="flex items-center justify-between gap-1.5 min-w-0"><button type="button" data-action="sec-step" data-field="${curF}" data-delta="-1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">−</button><div class="flex items-center justify-center flex-wrap gap-1.5 min-w-0 flex-1"><input id="inp_${curF}" data-sec="${curF}" type="text" inputmode="numeric" value="${esc(S.secondary[curF])}" class="inp w-[62px] sm:w-14 text-center text-base font-black"/><span class="t-mut font-bold">/</span><input id="inp_${maxF}" data-sec="${maxF}" data-tip="${tip}" type="text" inputmode="numeric" value="${mx}" style="color:${esc(col)}" class="inp w-[62px] sm:w-14 text-center text-base font-black cursor-help"/><span id="val_${key}MaxEff" data-tip="${tip}" class="text-xs font-black cursor-help ${diff?'':'hidden'}" style="color:${esc(col)}">(${base})</span></div><button type="button" data-action="sec-step" data-field="${curF}" data-delta="1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">+</button></div></div>`;};

  const renderMobileAttrDetailCard=(a)=>{
    const c=getAttrCol(a.k),em=M[a.k]||0,tip=attrTips[a.k];
    return `<div class="subcard t1-mobile-card p-2.5 space-y-2.5 min-w-0" style="--ac:${c};background:color-mix(in srgb,var(--ac) 11%,var(--surf2));border-color:color-mix(in srgb,var(--ac) 34%,var(--bdr));border-top:3px solid var(--ac)">
      <div class="flex items-center gap-2 min-w-0">
        <button type="button" id="hdr_${a.k}" data-action="roll-attr" data-attr="${a.k}" data-tip="${tip}" class="btn ac-btn flex-1 py-1.5 px-2.5 justify-between min-w-0 min-h-[40px]" style="--ac:${c}"><span class="font-black text-xs shrink-0">🎲 ${a.k}</span><span class="text-[11px] font-semibold opacity-85 truncate">${a.n}</span></button>
        <button type="button" id="ges_${a.k}" data-action="roll-attr" data-attr="${a.k}" data-tip="${tip}" class="btn ac-btn shrink-0 px-3 py-1.5 min-h-[40px] text-base font-black tabular" style="--ac:${c}"><span>${getAttrTot(a.k,M)}</span>${em?`<span class="text-[10px]">(${fmtSign(em)})</span>`:''}</button>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <label class="flex flex-col items-center gap-0.5 min-w-0"><span class="text-[10px] font-extrabold t-mut cursor-help" data-tip="Volkswert (Standard: 20)">Vw</span><input data-at="${a.k}:vw" type="text" inputmode="numeric" value="${esc(S.attributes[a.k].vw)}" class="inp w-full min-w-0 text-center font-bold py-1.5 px-1"/></label>
        <label class="flex flex-col items-center gap-0.5 min-w-0"><span class="text-[10px] font-extrabold t-mut cursor-help" data-tip="Individuelles Startpotenzial">Pot</span><input data-at="${a.k}:pot" type="text" inputmode="numeric" value="${esc(S.attributes[a.k].pot)}" class="inp w-full min-w-0 text-center font-bold py-1.5 px-1"/></label>
        <label class="flex flex-col items-center gap-0.5 min-w-0"><span class="text-[10px] font-extrabold t-mut cursor-help" data-tip="Situative / permanente Modifikatoren">Mod</span><input data-at="${a.k}:mod" type="text" inputmode="numeric" value="${esc(S.attributes[a.k].mod)}" class="inp w-full min-w-0 text-center font-bold py-1.5 px-1"/></label>
      </div>
      <div class="space-y-1">
        <div class="flex items-center justify-between text-[10px] font-extrabold text-acc"><span class="cursor-help" data-tip="Block 1 & 2: je +5 (2 SP)\nBlock 3 & 4: je +5 (3 SP)\nBlock 5 & 6: je +5 (4 SP)\nSP-Kosten sind in der Steigerungschronik manuell überschreibbar.">Training (Tr)</span><span class="t-mut tabular">+${getTrBonus(a.k)}</span></div>
        <div class="flex flex-col items-center gap-1.5 w-full" style="--ac:${c}">${renderTrPairs(a.k,a.n,'Attributtabelle')}</div>
      </div>
    </div>`;
  };
  const renderAttrCompact4x2=(showPairToggles=false)=>{
    const openPairs=showPairToggles?ATTR_GROUPS.filter(g=>Boolean(UI.tab1.attrPairs?.[g.k])):[];
    return `<div class="space-y-2 tabular">
      <div class="grid grid-cols-4 gap-1.5 sm:gap-2">
        ${ATTRS.map(a=>{
          const c=getAttrCol(a.k), em=M[a.k]||0, tip=attrTips[a.k];
          return `<button type="button" id="chipAttr_${a.k}" data-action="roll-attr" data-attr="${a.k}" data-tip="${tip}" class="attr-chip" style="--ac:${c}">
            <span class="text-[11px] font-black tracking-wide leading-none flex items-center gap-0.5 max-w-full" style="color:${c}"><span>${a.k}</span>${em?`<span class="text-[9px] opacity-90">${fmtSign(em)}</span>`:''}</span>
            <span class="text-base sm:text-lg font-black leading-tight">${getAttrTot(a.k,M)}</span>
          </button>`;
        }).join('')}
      </div>
      ${showPairToggles&&isMob?`<div class="flex flex-wrap items-center gap-1.5 pt-0.5">
        <span class="text-[10px] font-extrabold t-mut">Paar öffnen:</span>
        ${ATTR_GROUPS.map(g=>{
          const gc=S.attrColors[g.k]||DEF_ATTR_COLS[g.k], isOpen=Boolean(UI.tab1.attrPairs?.[g.k]), pairTxt=g.k.replace('_','/');
          return `<button type="button" data-action="toggle-attr-pair" data-group="${g.k}" aria-expanded="${isOpen}" class="btn py-1 px-2 text-[11px] font-extrabold min-h-[32px]" style="border-color:color-mix(in srgb,${gc} ${isOpen?'90%':'48%'},var(--bdr));background:color-mix(in srgb,${gc} ${isOpen?'24%':'10%'},var(--surf2));color:${gc}">${isOpen?'▾':'▸'} ${pairTxt}</button>`;
        }).join('')}
      </div>`:''}
      ${showPairToggles&&isMob&&openPairs.length?`<div class="space-y-2.5 pt-1">${openPairs.map(g=>{
        const gc=S.attrColors[g.k]||DEF_ATTR_COLS[g.k], gAttrs=ATTRS.filter(a=>a.g===g.k);
        return `<div class="rounded-xl border p-2 space-y-2" style="border-color:color-mix(in srgb,${gc} 48%,var(--bdr));background:color-mix(in srgb,${gc} 6%,var(--surf2))">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-black" style="color:${gc}">${esc(g.l)}</span>
            <button type="button" data-action="toggle-attr-pair" data-group="${g.k}" class="btn py-0.5 px-2 text-[10px]">▴ Schließen</button>
          </div>
          <div class="grid grid-cols-1 min-[540px]:grid-cols-2 gap-2.5">${gAttrs.map(a=>renderMobileAttrDetailCard(a)).join('')}</div>
        </div>`;
      }).join('')}</div>`:''}
    </div>`;
  };
  const renderMobileAttrExpanded=()=>{
    return `<div class="space-y-2.5 tabular">${ATTR_GROUPS.map(g=>{
      const gc=S.attrColors[g.k]||DEF_ATTR_COLS[g.k], gAttrs=ATTRS.filter(a=>a.g===g.k), isOpen=UI.tab1.attrPairs?.[g.k]!==false;
      return `<div class="rounded-xl border p-2 space-y-2 min-w-0" style="border-color:color-mix(in srgb,${gc} 45%,var(--bdr));background:color-mix(in srgb,${gc} 6%,var(--surf2))">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" data-action="toggle-attr-pair" data-group="${g.k}" aria-expanded="${isOpen}" class="t1-hdr-title flex-1">
            <span class="btn w-7 h-7 p-0 text-xs font-black shrink-0" style="border-color:color-mix(in srgb,${gc} 55%,var(--bdr))">${isOpen?'▾':'▸'}</span>
            <span class="text-xs font-black truncate" style="color:${gc}">${esc(g.l)}</span>
          </button>
          <div id="pairSum_${g.k}" class="flex items-center gap-1 shrink-0">
            ${gAttrs.map(a=>`<button type="button" data-action="roll-attr" data-attr="${a.k}" data-tip="${attrTips[a.k]}" class="px-2 py-1 rounded-lg text-[11px] font-black border tabular" style="color:${gc};border-color:color-mix(in srgb,${gc} 50%,var(--bdr));background:color-mix(in srgb,${gc} 16%,var(--surf2))">🎲 ${a.k} ${getAttrTot(a.k,M)}</button>`).join('')}
          </div>
        </div>
        ${isOpen?`<div class="grid grid-cols-1 min-[540px]:grid-cols-2 gap-2.5">${gAttrs.map(a=>renderMobileAttrDetailCard(a)).join('')}</div>`:''}
      </div>`;
    }).join('')}</div>`;
  };

  const renderAttrsWidget=()=>{
    const compact=isWidgetCompact('attributes','attrs');
    const attrsCol=compact?true:isTab1SecCollapsed('attrs');
    const altForm=isAlternateFormActive(S)?getActiveForm(S):null;
    return `<section class="card t1-card">
      <div class="flex flex-wrap items-center justify-between gap-2 ${attrsCol?'mb-2.5':'mb-3'}">
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          ${!compact?`<button type="button" data-action="toggle-t1-sec" data-sec="attrs" aria-expanded="${!attrsCol}" data-tip="${attrsCol?'Attribut-Details (Vw, Pot, Tr, Mod) öffnen':'Auf kompakte 4×2-Schnellleiste einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${attrsCol?'▸':'▾'}</button>`:''}
          <h2 class="text-base sm:text-lg font-extrabold cursor-help" data-tip="4 gekoppelte Attributpaare:\n• ST &amp; KO (Körper / LP)\n• PR &amp; GW (Geschick)\n• WA &amp; IN (Verstand / Ini)\n• AU &amp; WK (Geist / mLP)">Attribute</h2>
          ${altForm?(()=>{
            const sepParts=[];
            if(altForm.separatePot) sepParts.push('Potenzial');
            if(altForm.separateTr) sepParts.push('Training');
            const tip=sepParts.length
              ?`Du bearbeitest Form „${altForm.name}“. Getrennt von Grundform: ${sepParts.join(' & ')} (SP-Kosten bleiben immer an der Grundform).`
              :`Du bearbeitest Form „${altForm.name}“ (Volkswert & Mod). Potenzial & Training synchronisieren sich live mit der Grundform.`;
            return `<span class="px-2 py-0.5 rounded-md border border-amber-400/60 bg-amber-500/15 st-txt-warn text-[11px] font-extrabold cursor-help shrink-0" data-tip="${esc(tip)}">${esc(altForm.icon||'🦋')} ${esc(altForm.name)}${sepParts.length?` <span class="opacity-80 font-bold">(Getrennt: ${esc(sepParts.join(', '))})</span>`:' <span class="opacity-80 font-bold">(Pot/Tr live)</span>'}</span>`;
          })():''}
          ${!compact?`<button type="button" data-action="open-attr-colors" aria-label="Farben der 4 Attributpaare anpassen" data-tip="Farben der 4 Attributpaare anpassen" class="btn btn-ghost w-7 h-7 p-0 shrink-0">${icon('palette','w-3.5 h-3.5')}</button>`:''}
          ${!compact
            ?`<button type="button" data-action="toggle-t1-sec" data-sec="size" aria-expanded="${!sizeCol}" data-tip="Charaktergröße ein-/ausklappen &amp; festlegen (wirkt automatisch bei Trefferwürfen im Würfelassistenten)" class="btn py-1 px-2 text-xs font-bold tabular shrink-0 ${sizeInfo.level!==0||sizeInfo.hasOvr?'st-tone-warn':'st-tone-acc'}">${icon('ruler','w-3.5 h-3.5')}<span class="hidden sm:inline">Größe: </span>${esc(sizeInfo.formatted)} ${sizeCol?'▸':'▾'}</button>`
            :`<span class="st-t1-prev-pill cursor-help ${sizeInfo.level!==0||sizeInfo.hasOvr?'st-tone-warn':'t-mut'}" data-tip="Charaktergröße (wirkt bei Trefferwürfen)">${icon('ruler','w-3 h-3')}<span>${esc(sizeInfo.formatted)}</span></span>`}
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${renderWidgetCtrlGroup('attributes','attrs')}
        </div>
      </div>
      ${!compact?renderSizePanel():''}
      ${compact
        ?renderAttrCompact4x2(false)
        :(attrsCol
          ?renderAttrCompact4x2(true)
          :(isMob
            ?renderMobileAttrExpanded()
            :`<div class="overflow-x-auto max-w-full min-w-0 pb-1"><table class="tbl table-fixed w-full min-w-[820px] text-center tabular"><thead><tr><th class="text-left w-12">Wert</th>${ATTRS.map(a=>{const c=getAttrCol(a.k);return `<th class="ac-cell rounded-t-lg" style="--ac:${c}"><button type="button" id="hdr_${a.k}" data-action="roll-attr" data-attr="${a.k}" data-tip="${attrTips[a.k]}" class="btn ac-btn w-full py-1.5 px-1 flex-col gap-0" style="--ac:${c}"><span class="font-black text-xs">🎲 ${a.k}</span><span class="text-[10px] font-semibold opacity-85 truncate max-w-full">${a.n}</span></button></th>`;}).join('')}<th class="text-right w-12">Wert</th></tr></thead>
            <tbody>${mkRow('Vw','vw','Volkswert (Standard: 20)')}${mkRow('Pot','pot','Individuelles Startpotenzial')}
            <tr><td class="text-left text-xs font-extrabold text-acc cursor-help" data-tip="Block 1 &amp; 2: je +5 (2 SP)\nBlock 3 &amp; 4: je +5 (3 SP)\nBlock 5 &amp; 6: je +5 (4 SP)">Tr</td>${ATTRS.map(a=>{const c=getAttrCol(a.k);return `<td class="ac-cell" style="--ac:${c}"><div class="flex flex-col items-center gap-1 max-w-[96px] mx-auto" style="--ac:${c}">${renderTrPairs(a.k,a.n,'Attributtabelle')}</div></td>`;}).join('')}<td class="text-right text-xs font-extrabold text-acc">Tr</td></tr>
            ${mkRow('Mod','mod','Situative / permanente Modifikatoren')}
            <tr><td class="text-left text-xs font-black">Ges</td>${ATTRS.map(a=>{const c=getAttrCol(a.k),em=M[a.k]||0;return `<td class="ac-cell rounded-b-lg" style="--ac:${c}"><button type="button" id="ges_${a.k}" data-action="roll-attr" data-attr="${a.k}" data-tip="${attrTips[a.k]}" class="btn ac-btn w-full py-1.5 text-base font-black" style="--ac:${c}"><span>${getAttrTot(a.k,M)}</span>${em?`<span class="text-[10px]">(${fmtSign(em)})</span>`:''}</button></td>`;}).join('')}<td class="text-right text-xs font-black">Ges</td></tr></tbody></table></div>`))}
      ${compact||attrsCol
        ?`<div class="mt-2 pt-1.5 border-t bdr-line flex flex-wrap items-center justify-between gap-2 text-[11px] t-mut tabular">
            <span class="cursor-help" data-tip="${lpRegTip}\n\n${mlpRegTip}">Regen: <strong id="t1Regen_lp" style="color:${esc(getSecCol('lp'))}">LP ${lpReg}</strong> • <strong id="t1Regen_mlp" style="color:${esc(getSecCol('mlp'))}">mLP ${mlpReg}</strong></span>
            <span class="text-[10px] opacity-80">Klick auf Attribut = Probe würfeln</span>
          </div>`
        :`<div class="mt-2 pt-1.5 border-t bdr-line flex flex-wrap items-center justify-between gap-2 text-[11px] t-mut tabular min-w-0">
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0">
            <span class="inline-flex items-center gap-1 font-semibold">
              <span class="text-acc">•</span>
              <span class="cursor-help" data-tip="Standard-Regenerationsrate für LP und mLP ist separat jeweils 5.\nAnpassbar über Kräfte/Augmente oder direkt hier per manuellem Overwrite.">Regenerationsrate:</span>
            </span>
            <label id="tip_lpRegen" data-tip="${lpRegTip}" class="inline-flex flex-wrap items-center gap-1 cursor-help max-w-full">
              <span class="font-extrabold" style="color:${esc(getSecCol('lp'))}">LP</span>
              <input id="inp_lpRegenOvr" data-regen-ovr="lp" type="text" inputmode="numeric" value="${lpReg}" class="inp !py-0 !px-1 w-14 h-9 md:w-10 md:h-6 text-center text-[11px] font-black ${lpRegOvr?'!border-amber-400 st-txt-warn':'text-acc'}"/>
              <span id="chip_lpRegen">${modChip(lpRegAuto - LP_REGEN_BASE)}</span>
              <button type="button" id="rst_lpRegenOvr" data-action="reset-regen-ovr" data-key="lp" data-tip="Manueller Overwrite aktiv – Klicken für Standardberechnung (${lpRegAuto})" class="text-[10px] font-black text-amber-400 hover:underline ${lpRegOvr?'':'hidden'}">(${lpRegAuto})</button>
            </label>
            <span class="opacity-40">•</span>
            <label id="tip_mlpRegen" data-tip="${mlpRegTip}" class="inline-flex flex-wrap items-center gap-1 cursor-help max-w-full">
              <span class="font-extrabold" style="color:${esc(getSecCol('mlp'))}">mLP</span>
              <input id="inp_mlpRegenOvr" data-regen-ovr="mlp" type="text" inputmode="numeric" value="${mlpReg}" class="inp !py-0 !px-1 w-14 h-9 md:w-10 md:h-6 text-center text-[11px] font-black ${mlpRegOvr?'!border-amber-400 st-txt-warn':'text-acc'}"/>
              <span id="chip_mlpRegen">${modChip(mlpRegAuto - MLP_REGEN_BASE)}</span>
              <button type="button" id="rst_mlpRegenOvr" data-action="reset-regen-ovr" data-key="mlp" data-tip="Manueller Overwrite aktiv – Klicken für Standardberechnung (${mlpRegAuto})" class="text-[10px] font-black text-amber-400 hover:underline ${mlpRegOvr?'':'hidden'}">(${mlpRegAuto})</button>
            </label>
          </div>
          <span class="text-[10px] opacity-75 min-w-0 break-words">Erholsame Rast: <strong id="val_lpReg4" style="color:${esc(getSecCol('lp'))}">+${lpReg} LP</strong> / <strong id="val_mlpReg4" style="color:${esc(getSecCol('mlp'))}">+${mlpReg} mLP</strong></span>
        </div>`}
    </section>`;
  };

  const renderCompactSecTile=(key,name,curVal,maxVal,curAttr,stepAct,stepAttrs,tip,col,extraBadge='')=>{
    return `<div class="subcard sc-card p-2 flex flex-col gap-1.5 min-w-0 cursor-help" style="--sc:${esc(col)}" data-tip="${tip}">
      <div class="flex items-center justify-between gap-1 min-w-0">
        <span class="text-xs font-black truncate" style="color:${esc(col)}">${esc(name)}</span>
        <div class="inline-flex items-center gap-1 shrink-0">${extraBadge}</div>
      </div>
      <div class="flex items-center justify-between gap-1 tabular min-w-0">
        <button type="button" data-action="${stepAct}" ${stepAttrs} data-delta="-1" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">−</button>
        <div class="flex items-baseline justify-center gap-0.5 min-w-0 flex-1">
          <input ${curAttr} type="text" inputmode="numeric" value="${esc(curVal)}" class="inp !py-0.5 !px-1 w-11 text-center text-sm font-black"/>
          ${maxVal!==null?`<span class="text-xs font-bold t-mut">/</span><span id="val_compact_${esc(key)}_max" class="text-sm font-black" style="color:${esc(col)}">${esc(maxVal)}</span>`:''}
        </div>
        <button type="button" data-action="${stepAct}" ${stepAttrs} data-delta="1" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">+</button>
      </div>
    </div>`;
  };

  const renderSecWidget=()=>{
    const compact=isWidgetCompact('attributes','sec');
    const secCol=!compact&&isTab1SecCollapsed('sec');
    const compactTilesHtml=compact?`<div class="wg-compact-sec-grid tabular">
      ${renderCompactSecTile('lp','LP',S.secondary.lpCurrent,lpMax,'id="inp_lpCurrent" data-sec="lpCurrent"','sec-step','data-field="lpCurrent"',esc(buildSecTip('lp',M)),getSecCol('lp'),resBadge('lp'))}
      ${renderCompactSecTile('ini','Initiative',ini,null,'id="val_iniTot" data-sec-max="ini"','sec-step','data-field="iniMod"',iniTip,iniCol,modChip(iniDiff))}
      ${renderCompactSecTile('mlp','mLP',S.secondary.mlpCurrent,mlpMax,'id="inp_mlpCurrent" data-sec="mlpCurrent"','sec-step','data-field="mlpCurrent"',esc(buildSecTip('mlp',M)),getSecCol('mlp'),resBadge('mlp'))}
      ${renderCompactSecTile('ap','AP',S.secondary.apCurrent,apMax,'id="inp_apCurrent" data-sec="apCurrent"','sec-step','data-field="apCurrent"',esc(buildSecTip('ap',M)),getSecCol('ap'),resBadge('ap'))}
      ${renderCompactSecTile('map','mAP',S.secondary.mapCurrent,mapMax,'id="inp_mapCurrent" data-sec="mapCurrent"','sec-step','data-field="mapCurrent"',esc(buildSecTip('map',M)),getSecCol('map'),resBadge('map'))}
      ${(String(S.customRes?.name||'').trim()&&String(S.customRes?.name||'').trim()!=='Benutzerdefiniert')||toInt(S.customRes?.max,3)!==3||toInt(S.customRes?.current,3)!==3
        ?renderCompactSecTile('cres',S.customRes.name||'Ressource',S.customRes.current,cresMax,'id="inp_cresCurrent" data-cres="current"','cres-step','',cresTip,crCol,resBadge('cres'))
        :''}
      ${(S.extraSecList||[]).map(ex=>{
        const exKey='ex_'+ex.id, exCol=getSecCol(exKey), exMax=getExtraSecMax(ex,M), exTip=esc(buildSecTip(exKey,M));
        return renderCompactSecTile(exKey,ex.name||'Ressource',ex.current,exMax,`id="inp_ex_${ex.id}_cur" data-exsec="${ex.id}:current"`,'exsec-step',`data-id="${ex.id}"`,exTip,exCol,resBadge(exKey));
      }).join('')}
    </div>`:'';

    return `<section class="card t1-card space-y-3 tabular">
      <div class="flex flex-wrap items-center justify-between gap-2 ${secCol?'':'border-b bdr-line pb-2'}">
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          ${!compact?`<button type="button" data-action="toggle-t1-sec" data-sec="sec" aria-expanded="${!secCol}" data-tip="${secCol?'Sekundärwerte ausklappen':'Sekundärwerte einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${secCol?'▸':'▾'}</button>`:''}
          <h3 class="text-sm sm:text-base font-extrabold">Sekundärwerte &amp; Ressourcen</h3>
          ${!compact&&secCol?`<div class="flex flex-wrap items-center gap-1 text-[11px] font-bold tabular">
            <span id="t1Prev_lp" class="st-t1-prev-pill" style="color:${esc(getSecCol('lp'))};border-color:color-mix(in srgb,${esc(getSecCol('lp'))} 42%,var(--bdr))">LP ${esc(S.secondary.lpCurrent)}/${lpMax}</span>
            <span id="t1Prev_mlp" class="st-t1-prev-pill" style="color:${esc(getSecCol('mlp'))};border-color:color-mix(in srgb,${esc(getSecCol('mlp'))} 42%,var(--bdr))">mLP ${esc(S.secondary.mlpCurrent)}/${mlpMax}</span>
            <span id="t1Prev_ap" class="st-t1-prev-pill" style="color:${esc(getSecCol('ap'))};border-color:color-mix(in srgb,${esc(getSecCol('ap'))} 42%,var(--bdr))">AP ${esc(S.secondary.apCurrent)}/${apMax}</span>
            <span id="t1Prev_map" class="st-t1-prev-pill" style="color:${esc(getSecCol('map'))};border-color:color-mix(in srgb,${esc(getSecCol('map'))} 42%,var(--bdr))">mAP ${esc(S.secondary.mapCurrent)}/${mapMax}</span>
            <span id="t1Prev_ini" class="st-t1-prev-pill" style="color:${esc(iniCol)};border-color:color-mix(in srgb,${esc(iniCol)} 42%,var(--bdr))">Ini ${fmtSign(ini)}</span>
          </div>`:''}
        </div>
        ${renderWidgetCtrlGroup('attributes','sec')}
      </div>
      ${compact
        ?compactTilesHtml
        :(!secCol?`<div class="st-sec-grid grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 tabular">
          ${pool('lp',SEC_META.lp,fmtSecSubLabel('lp'),'lpCurrent','lpMod','val_lpMax',getLpBase(),lpMax)}
          ${(()=>{const iniRf=resolveSecFormula('ini',M),iniSubTxt=iniRf&&iniRf.source!=='default'?`${iniRf.breakdown||iniRf.expr}${S.secondary.iniMod||M.ini?` + (${toInt(S.secondary.iniMod)+M.ini})`:''} = ${ini}`:`${getAttrTot('WA',M)} (WA) − ${getAttrTot('IN',M)} (IN)${S.secondary.iniMod||M.ini?` + (${toInt(S.secondary.iniMod)+M.ini})`:''} = ${ini}`;return `<div class="md:col-span-4 subcard sc-card flex flex-col justify-between gap-2 p-3 min-w-0" style="--sc:${esc(iniCol)}"><div class="flex items-center justify-between gap-2 min-w-0"><div id="tip_ini_hdr" data-tip="${iniTip}" class="cursor-help min-w-0"><div class="text-xs font-extrabold flex items-center gap-1.5" style="color:${esc(iniCol)}"><span class="truncate">${SEC_META.ini}</span><span id="chip_ini">${modChip(iniDiff)}</span></div><div id="sub_iniForm" class="text-[11px] t-mut truncate">${esc(fmtSecSubLabel('ini'))}</div></div><div class="flex items-center gap-1.5 shrink-0"><label class="text-xs t-mut flex items-center gap-1">Mod <input id="inp_iniMod" data-sec="iniMod" type="text" inputmode="numeric" value="${esc(S.secondary.iniMod)}" class="inp w-14 sm:w-12 text-center font-bold py-1 px-1"/></label>${secGearBtn('ini',iniCol)}</div></div><div class="flex items-center justify-between gap-1.5 min-w-0"><button type="button" data-action="sec-step" data-field="iniMod" data-delta="-1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">−</button><div class="flex items-center justify-center flex-wrap gap-1.5 min-w-0 flex-1"><input id="val_iniTot" data-sec-max="ini" data-tip="${iniTip}" type="text" inputmode="numeric" value="${ini}" style="color:${esc(iniCol)}" class="inp w-[70px] sm:w-16 text-center text-base font-black cursor-help"/><span id="val_iniOrig" data-tip="${iniTip}" class="text-xs font-black cursor-help ${iniDiff?'':'hidden'}" style="color:${esc(iniCol)}">(${iniBase})</span></div><button type="button" data-action="sec-step" data-field="iniMod" data-delta="1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">+</button></div><div id="val_iniSub" class="text-center text-[11px] t-mut">${esc(iniSubTxt)}</div></div>`;})()}
          ${pool('mlp',SEC_META.mlp,fmtSecSubLabel('mlp'),'mlpCurrent','mlpMod','val_mlpMax',getMlpBase(),mlpMax)}
          ${stam('ap',SEC_META.ap,'apCurrent','apMax','apMod')}
          ${stam('map',SEC_META.map,'mapCurrent','mapMax','mapMod')}
          ${(()=>{const crRf=resolveSecFormula('cres',M),crDiff=cresMax-cresBase;return `<div class="md:col-span-4 subcard sc-card flex flex-col justify-between gap-2.5 p-3 min-w-0" style="--sc:${esc(crCol)}"><div class="flex items-center justify-between gap-2 min-w-0"><div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-1.5 min-w-0"><input id="cresNameInp" data-cres="name" type="text" value="${esc(S.customRes.name)}" placeholder="Benutzerdefiniert" data-tip="${cresTip}" style="color:${esc(crCol)}" class="inp-sec-name text-xs font-extrabold flex-1 min-w-[90px]"/><span id="chip_cresMax">${modChip(crDiff)}</span>${resBadge('cres')}</div>${crRf?`<div id="sub_cresForm" class="text-[11px] t-mut truncate">${esc(fmtSecSubLabel('cres'))}</div>`:''}</div><div class="flex items-center gap-1 shrink-0">${crRf?`<label class="text-xs t-mut flex items-center gap-1">Mod <input id="inp_cresMod" data-cres="mod" type="text" inputmode="numeric" value="${esc(S.customRes.mod||0)}" class="inp w-12 text-center font-bold py-1 px-1"/></label>`:''}${secGearBtn('cres',crCol)}<button type="button" data-action="add-extra-sec" data-tip="Zusätzliches benutzerdefiniertes Sekundärattribut hinzufügen" class="btn w-7 h-7 p-0 text-xs font-black text-acc bdr-acc bg-acc-soft shrink-0">+</button></div></div><div class="flex items-center justify-between gap-1.5 min-w-0"><button type="button" data-action="cres-step" data-delta="-1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">−</button><div class="flex items-center justify-center flex-wrap gap-1.5 min-w-0 flex-1"><input id="inp_cresCurrent" data-cres="current" type="text" inputmode="numeric" value="${esc(S.customRes.current)}" class="inp w-[62px] sm:w-14 text-center text-base font-black"/><span class="t-mut font-bold">/</span><input id="inp_cresMax" data-cres="max" data-tip="${cresTip}" type="text" inputmode="numeric" value="${cresMax}" style="color:${esc(crCol)}" class="inp w-[62px] sm:w-14 text-center text-base font-black cursor-help"/><span id="val_cresMaxEff" data-tip="${cresTip}" class="text-xs font-black cursor-help ${crDiff?'':'hidden'}" style="color:${esc(crCol)}">(${cresBase})</span></div><button type="button" data-action="cres-step" data-delta="1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">+</button></div></div>`;})()}
          ${(S.extraSecList||[]).map(ex=>{const exKey='ex_'+ex.id,exCol=getSecCol(exKey),exRf=resolveSecFormula(exKey,M),exBase=getExtraSecBase(ex),exMax=getExtraSecMax(ex,M),exDiff=exMax-exBase,exTip=esc(buildSecTip(exKey,M)),isDelAsk=UI.confirmDelExSecId===ex.id;return `<div class="md:col-span-4 subcard sc-card flex flex-col justify-between gap-2.5 p-3 min-w-0" style="--sc:${esc(exCol)}"><div class="flex items-center justify-between gap-2 min-w-0"><div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-1.5 min-w-0"><input id="exName_${ex.id}" data-exsec="${ex.id}:name" type="text" value="${esc(ex.name)}" placeholder="Sekundärattribut..." data-tip="${exTip}" style="color:${esc(exCol)}" class="inp-sec-name text-xs font-extrabold flex-1 min-w-[90px]"/><span id="chip_ex_${ex.id}Max">${modChip(exDiff)}</span>${resBadge(exKey)}</div>${exRf?`<div id="sub_ex_${ex.id}Form" class="text-[11px] t-mut truncate">${esc(fmtSecSubLabel(exKey))}</div>`:''}</div><div class="flex items-center gap-1 shrink-0">${exRf?`<label class="text-xs t-mut flex items-center gap-1">Mod <input id="inp_ex_${ex.id}_mod" data-exsec="${ex.id}:mod" type="text" inputmode="numeric" value="${esc(ex.mod||0)}" class="inp w-12 text-center font-bold py-1 px-1"/></label>`:''}${secGearBtn(exKey,exCol)}${isDelAsk?`<span class="inline-flex items-center gap-1"><button type="button" data-action="confirm-del-extra-sec" data-id="${ex.id}" class="btn bg-rose-600 text-white border-rose-600 py-1 px-2 text-[11px] font-black">Sicher? (2/2)</button><button type="button" data-action="cancel-del-extra-sec" class="btn w-7 h-7 p-0 text-xs">✕</button></span>`:`<button type="button" data-action="ask-del-extra-sec" data-id="${ex.id}" data-tip="Sekundärattribut entfernen (zweistufige Sicherheitsabfrage)" class="btn btn-err w-7 h-7 p-0 text-xs font-black shrink-0">✕</button>`}</div></div><div class="flex items-center justify-between gap-1.5 min-w-0"><button type="button" data-action="exsec-step" data-id="${ex.id}" data-delta="-1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">−</button><div class="flex items-center justify-center flex-wrap gap-1.5 min-w-0 flex-1"><input id="inp_ex_${ex.id}_cur" data-exsec="${ex.id}:current" type="text" inputmode="numeric" value="${esc(ex.current)}" class="inp w-[62px] sm:w-14 text-center text-base font-black"/><span class="t-mut font-bold">/</span><input id="inp_ex_${ex.id}_max" data-exsec="${ex.id}:max" data-tip="${exTip}" type="text" inputmode="numeric" value="${exMax}" style="color:${esc(exCol)}" class="inp w-[62px] sm:w-14 text-center text-base font-black cursor-help"/><span id="val_ex_${ex.id}_eff" data-tip="${exTip}" class="text-xs font-black cursor-help ${exDiff?'':'hidden'}" style="color:${esc(exCol)}">(${exBase})</span></div><button type="button" data-action="exsec-step" data-id="${ex.id}" data-delta="1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">+</button></div></div>`;}).join('')}
          <div class="st-sec-full md:col-span-12 flex justify-end -mt-1"><button type="button" data-action="add-extra-sec" class="btn py-1.5 sm:py-1 px-2.5 text-xs bdr-acc bg-acc-soft text-acc">+ Sekundärattribut hinzufügen</button></div>
        </div>`:'')}
    </section>`;
  };

  const renderThresholdsWidget=()=>{
    const compact=isWidgetCompact('attributes','thresholds');
    const thCol=!compact&&isTab1SecCollapsed('thresholds');
    const wounds=Array.isArray(S.wounds)?S.wounds:[];
    const woundCnt=wounds.filter(w=>w&&w.kind!=='trauma').length;
    const traumaCnt=wounds.filter(w=>w&&w.kind==='trauma').length;
    const wd=UI.woundDraft||{open:false,kind:'wound',severity:'light',dmgType:'',location:'',source:'',note:''};
    const isDraftTrauma=wd.kind==='trauma';
    const dmgTypeSuggestions=[...new Set([
      ...(isDraftTrauma?getSheetMlpDmgTypeList(S):getSheetDmgTypeList(S)),
      ...(isDraftTrauma?['Stress','Angst','Schock','Alptraum','Erschöpfung','Verlust']:['Sturz','Quetschung','Gift','Verbrennung','Kälte','Ertrinken'])
    ])].filter(Boolean);
    const allDmgTypeSuggestions=[...new Set([...getSheetDmgTypeList(S),...getSheetMlpDmgTypeList(S),'Sturz','Gift','Verbrennung','Kälte','Stress','Angst','Schock'])].filter(Boolean);
    const locSuggestions=[];
    (Array.isArray(S.hitZones)?S.hitZones:[]).forEach(hz=>{
      const zn=String(hz?.zone||'').trim();
      if(!zn) return;
      locSuggestions.push(zn);
      if(Array.isArray(hz.subZones)){
        hz.subZones.forEach(sz=>{
          const sn=String(sz?.name||'').trim();
          if(sn) locSuggestions.push(`${zn} → ${sn}`);
        });
      }
    });
    const sevMeta=(kind,sev)=>{
      const isT=kind==='trauma';
      const tCls=isT?'is-trauma':'';
      if(sev==='heavy') return {
        lbl:isT?'Schweres Trauma':'Schwere Verwundung',
        cardCls:`st-wound-card ${tCls} is-heavy`,
        badgeCls:isT?'st-tone-mlp':'st-tone-danger'
      };
      if(sev==='medium') return {
        lbl:isT?'Mittleres Trauma':'Mittlere Verwundung',
        cardCls:`st-wound-card ${tCls} is-medium`,
        badgeCls:isT?'st-tone-mlp':'st-tone-warn'
      };
      return {
        lbl:isT?'Leichtes Trauma':'Leichte Verwundung',
        cardCls:`st-wound-card ${tCls} is-light`,
        badgeCls:isT?'st-tone-info':'st-tone-warn'
      };
    };

    const renderWoundEntryCard=(w)=>{
      const isT=w.kind==='trauma';
      const sm=sevMeta(w.kind,w.severity);
      const isEditing=UI.woundEditId===w.id;
      const hasNote=Boolean(String(w.note||'').trim());
      return `<div class="${sm.cardCls} min-w-0">
        <div class="flex flex-wrap items-start justify-between gap-1.5 min-w-0">
          <div class="flex flex-wrap items-center gap-1 min-w-0 flex-1">
            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[11px] font-bold leading-tight ${sm.badgeCls}">${icon(isT?'brain':'heartPulse','w-3 h-3')}<span>${sm.lbl}</span></span>
            ${w.dmgType?`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md st-subtle-box text-[10px] font-bold">${icon(isT?'brain':'sword','w-2.5 h-2.5')}<span>${esc(w.dmgType)}</span></span>`:''}
            ${w.location?`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md st-subtle-box text-[10px] font-bold">${icon('pin','w-2.5 h-2.5')}<span>${esc(w.location)}</span></span>`:''}
            ${w.dmgAmount>0?`<span class="px-1.5 py-0.5 rounded-md st-subtle-box text-[10px] font-bold tabular ${isT?'st-txt-mlp':'st-txt-danger'}">−${w.dmgAmount} ${isT?'mLP':'LP'}</span>`:''}
            ${w.auto?`<span data-tip="Automatisch durch Trefferwurf/Schaden eingetragen" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border st-tone-info text-[10px] font-bold">${icon('zap','w-2.5 h-2.5')}<span>Auto</span></span>`:''}
          </div>
          <div class="inline-flex items-center gap-1 shrink-0">
            ${w.ts?`<span class="text-[10px] t-mut hidden sm:inline tabular">${esc(w.ts)}</span>`:''}
            <button type="button" data-action="toggle-wound-edit" data-id="${esc(w.id)}" aria-label="Eintrag bearbeiten" data-tip="${isEditing?'Details schließen':'Typ, Schwere, Schadensart, Ort oder Ursache bearbeiten'}" class="btn w-7 h-7 sm:w-6 sm:h-6 p-0 ${isEditing?'btn-pri':''}">${icon('edit','w-3 h-3')}</button>
            <button type="button" data-action="del-wound-entry" data-id="${esc(w.id)}" aria-label="Eintrag entfernen" data-tip="Verwundung / Trauma entfernen (geheilt)" class="btn btn-err w-7 h-7 sm:w-6 sm:h-6 p-0">${icon('close','w-3 h-3')}</button>
          </div>
        </div>
        ${w.source?`<div class="text-[11px] leading-snug"><span class="t-mut font-bold">Auslöser:</span> <span class="font-semibold">${esc(w.source)}</span></div>`:''}
        ${isEditing?`<div class="p-2 rounded-lg st-subtle-box space-y-2 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <label class="space-y-0.5 min-w-0">
              <span class="text-[10px] font-bold t-mut uppercase">Typ</span>
              <select data-wound-edit="${esc(w.id)}:kind" class="inp w-full py-1 px-2 text-xs font-bold">
                <option value="wound" ${!isT?'selected':''}>Verwundung (LP)</option>
                <option value="trauma" ${isT?'selected':''}>Trauma (mLP)</option>
              </select>
            </label>
            <label class="space-y-0.5 min-w-0">
              <span class="text-[10px] font-bold t-mut uppercase">Schwere</span>
              <select data-wound-edit="${esc(w.id)}:severity" class="inp w-full py-1 px-2 text-xs font-bold">
                <option value="light" ${w.severity==='light'?'selected':''}>Leicht</option>
                <option value="medium" ${w.severity==='medium'?'selected':''}>Mittel</option>
                <option value="heavy" ${w.severity==='heavy'?'selected':''}>Schwer</option>
              </select>
            </label>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            <label class="space-y-0.5 min-w-0">
              <span class="text-[10px] font-bold t-mut uppercase">Schadensart</span>
              <input data-wound-edit="${esc(w.id)}:dmgType" list="dlWoundAllDmgTypes" type="text" value="${esc(w.dmgType||'')}" placeholder="z. B. Schnitt, Sturz…" class="inp w-full py-1 px-2 text-xs"/>
            </label>
            <label class="space-y-0.5 min-w-0">
              <span class="text-[10px] font-bold t-mut uppercase">Ort / Zone</span>
              <input data-wound-edit="${esc(w.id)}:location" list="dlWoundLocations" type="text" value="${esc(w.location||'')}" placeholder="z. B. Rumpf, Kopf…" class="inp w-full py-1 px-2 text-xs"/>
            </label>
            <label class="space-y-0.5 min-w-0">
              <span class="text-[10px] font-bold t-mut uppercase">Ursache / Auslöser</span>
              <input data-wound-edit="${esc(w.id)}:source" type="text" value="${esc(w.source||'')}" placeholder="z. B. Vom Baum gefallen" class="inp w-full py-1 px-2 text-xs"/>
            </label>
          </div>
        </div>`:''}
        <div class="space-y-0.5">
          <div class="flex items-center justify-between gap-1">
            <label for="wndNote_${esc(w.id)}" class="text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 ${hasNote?'text-acc':'t-mut'}">${icon('notes','w-2.5 h-2.5')}<span>Effekt / Notiz</span></label>
            ${!hasNote?`<span class="text-[10px] t-mut italic">Auswirkung hier ergänzen</span>`:''}
          </div>
          <textarea id="wndNote_${esc(w.id)}" data-wound-note="${esc(w.id)}" rows="${hasNote&&String(w.note).length>65?2:1}" placeholder="Konkreten Effekt notieren (z. B. −1N auf Klettern, blutet, zittert, Angst vor Feuer)…" class="inp w-full text-xs leading-snug resize-y py-1.5 px-2 ${hasNote?'bdr-acc':'border-dashed'}">${esc(w.note||'')}</textarea>
        </div>
      </div>`;
    };

    const renderWoundDraftForm=()=>!wd.open?'':`<div class="subcard p-2.5 sm:p-3 border space-y-2.5 text-xs" style="border-color:var(--st-danger-b)">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-bold text-xs st-txt-danger inline-flex items-center gap-1.5">${icon('plus','w-3.5 h-3.5')}<span>Neue Verwundung / Neues Trauma eintragen</span></span>
        <div class="inline-flex rounded-lg p-0.5 st-subtle-box text-[11px]">
          <button type="button" data-action="wound-draft-set-kind" data-kind="wound" class="inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold cursor-pointer ${!isDraftTrauma?'btn-pri':'t-mut'}">${icon('heartPulse','w-3 h-3')}<span>Verwundung (LP)</span></button>
          <button type="button" data-action="wound-draft-set-kind" data-kind="trauma" class="inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold cursor-pointer ${isDraftTrauma?'btn-pri':'t-mut'}">${icon('brain','w-3 h-3')}<span>Trauma (mLP)</span></button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-[11px] font-bold t-mut mr-1">Schwere:</span>
        ${[['light','Leicht'],['medium','Mittel'],['heavy','Schwer']].map(([sk,sl])=>`<button type="button" data-action="wound-draft-set-sev" data-sev="${sk}" class="btn py-1 px-2.5 text-xs font-bold ${wd.severity===sk?'btn-pri':''}">${sl}</button>`).join('')}
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <label class="space-y-0.5 min-w-0">
          <span class="text-[10px] font-bold t-mut uppercase">Schadensart</span>
          <input data-wound-draft="dmgType" list="dlWoundDmgTypes" type="text" value="${esc(wd.dmgType||'')}" placeholder="${isDraftTrauma?'z. B. Stress, Angst, Schock…':'z. B. Schnitt, Sturz, Feuer…'}" class="inp w-full py-1.5 px-2 text-xs"/>
        </label>
        <label class="space-y-0.5 min-w-0">
          <span class="text-[10px] font-bold t-mut uppercase">Ort / Trefferzone ${isDraftTrauma?'(optional)':''}</span>
          <input data-wound-draft="location" list="dlWoundLocations" type="text" value="${esc(wd.location||'')}" placeholder="${isDraftTrauma?'z. B. Psyche, Erinnerung…':'z. B. Rechtes Bein, Kopf…'}" class="inp w-full py-1.5 px-2 text-xs"/>
        </label>
        <label class="space-y-0.5 min-w-0">
          <span class="text-[10px] font-bold t-mut uppercase">Ursache / Auslöser</span>
          <input data-wound-draft="source" type="text" value="${esc(wd.source||'')}" placeholder="${isDraftTrauma?'z. B. Grausiger Anblick…':'z. B. Vom Baum gefallen…'}" class="inp w-full py-1.5 px-2 text-xs"/>
        </label>
      </div>
      <label class="block space-y-0.5">
        <span class="text-[10px] font-bold t-mut uppercase">Effekt / Notiz (optional, jederzeit editierbar)</span>
        <textarea data-wound-draft="note" rows="2" placeholder="Was bewirkt die Verwundung / das Trauma konkret im Spiel? (z. B. Hinkt, −1N auf Klettern, zitternde Hände…)" class="inp w-full py-1.5 px-2 text-xs leading-snug resize-y">${esc(wd.note||'')}</textarea>
      </label>
      <div class="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
        <button type="button" data-action="toggle-wound-draft" class="btn py-1 px-3 text-xs">Abbrechen</button>
        <button type="button" data-action="add-wound-entry" class="btn btn-pri py-1 px-3.5 text-xs font-bold">${icon('check','w-3.5 h-3.5')}<span>${isDraftTrauma?'Trauma eintragen':'Verwundung eintragen'}</span></button>
      </div>
    </div>`;

    const datalistsHtml=`<datalist id="dlWoundDmgTypes">${dmgTypeSuggestions.map(t=>`<option value="${esc(t)}"></option>`).join('')}</datalist>
      <datalist id="dlWoundAllDmgTypes">${allDmgTypeSuggestions.map(t=>`<option value="${esc(t)}"></option>`).join('')}</datalist>
      <datalist id="dlWoundLocations">${locSuggestions.map(l=>`<option value="${esc(l)}"></option>`).join('')}</datalist>`;

    const renderWoundsTrackerBlock=()=>`<div class="pt-2.5 border-t bdr-line space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="text-xs font-extrabold tracking-wide inline-flex items-center gap-1.5">${icon('heartPulse','w-3.5 h-3.5 st-txt-danger')}<span>Verwundungen &amp; Traumata</span></span>
          <span class="px-1.5 py-0.2 rounded-md st-subtle-box text-[10px] font-bold tabular t-mut">${wounds.length}</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          <button type="button" data-action="toggle-wound-draft" class="btn py-1 px-2.5 text-[11px] font-bold ${wd.open?'btn-pri':'st-tone-danger'}">${icon(wd.open?'close':'plus','w-3 h-3')}<span>${wd.open?'Formular schließen':'Verwundung / Trauma'}</span></button>
        </div>
      </div>
      ${renderWoundDraftForm()}
      ${wounds.length
        ?`<div class="space-y-2">${wounds.map(renderWoundEntryCard).join('')}</div>`
        :(!wd.open?`<div class="text-[11px] t-mut italic px-1">Keine aktiven Verwundungen oder Traumata. Bei Treffern ab einer Schwelle werden sie automatisch hier protokolliert – oder jederzeit manuell über „+ Verwundung / Trauma“ ergänzen.</div>`:'')}
      ${datalistsHtml}
    </div>`;

    const mkCompactRow=(title,col,vals)=>`<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg st-subtle-box">
      <span class="text-[11px] font-bold uppercase tracking-wider shrink-0" style="color:${esc(col)}">${title}</span>
      <div class="grid grid-cols-3 gap-1.5 text-center tabular">
        ${vals.map(([k,lbl,val,cls])=>`<div data-tip="${esc(buildSecTip(k,M))}" class="px-2 py-0.5 rounded-md st-subtle-box cursor-help"><span class="text-[9px] font-bold ${cls} block leading-none">${lbl}</span><span class="text-sm font-black leading-tight">${val}</span></div>`).join('')}
      </div>
    </div>`;
    return `<section class="card t1-card space-y-2.5 tabular">
      <div class="flex flex-wrap items-center justify-between gap-2 ${thCol?'':'border-b bdr-line pb-2'}">
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          ${!compact?`<button type="button" data-action="toggle-t1-sec" data-sec="thresholds" aria-expanded="${!thCol}" data-tip="${thCol?'Verwundungs- &amp; Traumaschwellen ausklappen':'Verwundungs- &amp; Traumaschwellen einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${thCol?'▸':'▾'}</button>`:''}
          <h3 class="text-sm sm:text-base font-extrabold">Schwellen</h3>
          ${!compact&&thCol?`<span id="t1Prev_wound" class="st-t1-prev-pill" style="color:${esc(getSecCol('lp'))};border-color:color-mix(in srgb,${esc(getSecCol('lp'))} 42%,var(--bdr))">Verw. ${wL}/${wM}/${wH}</span><span id="t1Prev_trauma" class="st-t1-prev-pill" style="color:${esc(getSecCol('mlp'))};border-color:color-mix(in srgb,${esc(getSecCol('mlp'))} 42%,var(--bdr))">Trauma ${tL}/${tM}/${tH}</span>`:''}
          ${woundCnt>0?`<span data-tip="${woundCnt} aktive Verwundung${woundCnt===1?'':'en'}" class="st-t1-prev-pill st-tone-danger">${icon('heartPulse','w-3 h-3')}<span>${woundCnt}</span></span>`:''}
          ${traumaCnt>0?`<span data-tip="${traumaCnt} aktive${traumaCnt===1?'s Trauma':' Traumata'}" class="st-t1-prev-pill st-tone-mlp">${icon('brain','w-3 h-3')}<span>${traumaCnt}</span></span>`:''}
          <span id="t1Prev_mRs" data-tip="${esc(mRsInfo.tip)}" class="st-t1-prev-pill st-tone-mlp cursor-help ${mRsInfo.total?'':'hidden'}">${icon('brain','w-3 h-3')}<span>mRP ${mRsInfo.total}</span></span>
        </div>
        ${renderWidgetCtrlGroup('attributes','thresholds')}
      </div>
      ${compact
        ?`<div class="space-y-1.5">
            ${mkCompactRow('Verwundung',getSecCol('lp'),[['woundLight','leicht',wL,'t-mut'],['woundMedium','mittel',wM,'text-amber-400'],['woundHeavy','schwer',wH,'text-rose-400']])}
            ${mkCompactRow('Trauma',getSecCol('mlp'),[['traumaLight','leicht',tL,'t-mut'],['traumaMedium','mittel',tM,'text-amber-400'],['traumaHeavy','schwer',tH,'text-indigo-400']])}
            ${renderWoundsTrackerBlock()}
          </div>`
        :(!thCol?`<div class="space-y-3">
            <div class="grid grid-cols-1 md:grid-cols-2 wg-th-stack gap-3 tabular">${[['VERWUNDUNGSSCHWELLEN',getSecCol('lp'),[['woundLight','leicht','t-mut'],['woundMedium','mittel','text-amber-500'],['woundHeavy','schwer','text-rose-500']]],['TRAUMASCHWELLEN',getSecCol('mlp'),[['traumaLight','leicht','t-mut'],['traumaMedium','mittel','text-amber-500'],['traumaHeavy','schwer','text-indigo-400']]]].map(([h,hc,arr])=>`<div class="subcard p-2.5"><h4 class="text-xs font-extrabold tracking-wider mb-2" style="color:${esc(hc)}">${h}</h4><div class="grid grid-cols-3 gap-2 text-center">${arr.map(([k,l,c])=>{const b=toInt(S.thresholds[k],0),em=M[k]||0,eff=b+em,thTip=esc(buildSecTip(k,M));return `<div id="thBox_${k}" data-tip="${thTip}" class="rounded-lg border bdr-line bg-[var(--st-subtle)] p-2 cursor-help min-w-0"><label class="block text-[11px] font-bold ${c} mb-1">${l} <span id="thEff_${k}" class="text-[10px] text-emerald-400 ${em?'':'hidden'}">(${b})</span></label><input id="thInp_${k}" data-th="${k}" type="text" inputmode="numeric" value="${eff}" class="inp w-full min-w-0 text-center text-lg font-black py-1 sm:py-0.5 ${em?'!border-emerald-500/60 st-txt-ok':''}"/></div>`;}).join('')}</div></div>`).join('')}</div>
            ${renderWoundsTrackerBlock()}
          </div>`:'')}
    </section>`;
  };

  const renderMoveWidget=()=>{
    const compact=isWidgetCompact('attributes','move');
    const mvCol=!compact&&isTab1SecCollapsed('move');
    return `<section class="card t1-card space-y-2.5 tabular">
      <div class="flex flex-wrap items-center justify-between gap-2 ${mvCol?'':'border-b bdr-line pb-2'}">
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          ${!compact?`<button type="button" data-action="toggle-t1-sec" data-sec="move" aria-expanded="${!mvCol}" data-tip="${mvCol?'Bewegungen ausklappen':'Bewegungen einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${mvCol?'▸':'▾'}</button>`:''}
          <h3 class="text-sm sm:text-base font-extrabold cursor-help" data-tip="Meter pro Bewegen-Aktion (Standard-BSt = 1/5 der Basis-Bewegung).">Bewegung</h3>
          <span id="t1Prev_bst" data-tip="${bstTip}" class="st-t1-prev-pill cursor-help ${hasBstOvr()?'st-tone-warn':'st-tone-acc'}">BSt ${bst}</span>
          ${M.moveBase?`<span data-tip="${esc('Aktive BEW-Modifikatoren:\n'+fmtSrcLines(M,'moveBase'))}" class="st-t1-prev-pill cursor-help ${M.moveBase>0?'st-tone-ok':'st-tone-danger'}">BEW ${fmtSign(M.moveBase)}</span>`:''}
          ${!compact&&mvCol&&mv0?`<span id="t1Prev_move0" class="st-t1-prev-pill"><span>${esc(mv0.type)}: <strong>${fmtN(mv0Bew)} m</strong></span>${S.movements.length>1?` <span class="t-mut">(+${S.movements.length-1})</span>`:''}</span>`:''}
        </div>
        ${renderWidgetCtrlGroup('attributes','move')}
      </div>
      ${compact
        ?`<div class="overflow-x-auto max-w-full min-w-0"><table class="wg-inv-tbl tabular"><thead><tr><th>Art</th><th class="text-center">Bew</th><th class="text-center">½</th><th class="text-center">×2</th></tr></thead><tbody>${S.movements.map(mv=>{
            const bstDelta=bst-getBstAuto(), autoBew=Math.max(0,toFlt(mv.base,5)+M.moveBase+bstDelta), hasOvr=mv.ovr!==undefined&&mv.ovr!==null&&String(mv.ovr).trim()!=='', bew=hasOvr?Math.max(0,toFlt(mv.ovr,autoBew)):autoBew;
            return `<tr><td class="font-bold">${esc(mv.type)}</td><td class="text-center font-black text-acc" data-tip="${esc(`Basis ${mv.base} m • BSt ${bst}`)}">${fmtN(bew)} m</td><td class="text-center t-mut font-semibold">${fmtN(bew/2)} m</td><td class="text-center font-semibold">${fmtN(bew*2)} m</td></tr>`;
          }).join('')}</tbody></table></div>`
        :(!mvCol?`<div class="flex flex-wrap items-center justify-between gap-2">
          <div id="bstBox" data-tip="${bstTip}" class="subcard py-1.5 px-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2 cursor-help max-w-full"><span class="text-xs font-extrabold text-acc">BSt:</span><button type="button" data-action="bst-step" data-delta="-1" class="btn w-9 h-9 md:w-7 md:h-7 p-0">−</button><input id="val_bstEff" data-bst-inp="1" type="text" inputmode="numeric" value="${bst}" class="inp w-16 md:w-12 text-center font-black text-sm tabular py-1 md:py-0.5 px-1 ${hasBstOvr()?'st-tone-warn':'text-acc'}"/><button type="button" id="rst_bstOvr" data-action="reset-bst-ovr" data-tip="Manueller Overwrite aktiv – Klicken für Standardberechnung (${getBstAuto()})" class="text-[10px] font-bold st-txt-warn hover:underline ${hasBstOvr()?'':'hidden'}">(${getBstAuto()})</button><span id="val_bstOrig" class="text-xs font-bold text-acc ${M.bst?'':'hidden'}">(${getBstBase()})</span><span id="chip_bstMod">${modChip(M.bst)}</span><button type="button" data-action="bst-step" data-delta="1" class="btn w-9 h-9 md:w-7 md:h-7 p-0">+</button></div>
          <button type="button" data-action="add-move" class="btn py-1.5 px-2.5 text-xs">${icon('plus','w-3.5 h-3.5')}<span>Bewegungsart</span></button>
        </div>
        <div class="overflow-x-auto max-w-full min-w-0"><table class="tbl r-tbl md:min-w-[460px] text-sm tabular"><thead><tr><th class="text-left">Art</th><th class="text-center">Basis (m)</th><th class="text-center">Bew (BSt)</th><th class="text-center">Bew/2</th><th class="text-center">Bew*2</th><th></th></tr></thead><tbody>${S.movements.map((mv,idx)=>{const bstDelta=bst-getBstAuto(),autoBew=Math.max(0,toFlt(mv.base,5)+M.moveBase+bstDelta),hasOvr=mv.ovr!==undefined&&mv.ovr!==null&&String(mv.ovr).trim()!=='',bew=hasOvr?Math.max(0,toFlt(mv.ovr,autoBew)):autoBew;return `<tr><td data-lbl="Art"><input data-mv="${mv.id}:type" type="text" value="${esc(mv.type)}" class="inp-line w-full min-w-0 text-right md:text-left font-bold"/></td><td data-lbl="Basis (m)" class="text-center"><input data-mv="${mv.id}:base" type="text" inputmode="decimal" value="${esc(mv.base)}" class="inp w-20 md:w-16 text-center font-bold py-1"/></td><td data-lbl="Bew (BSt)" class="text-center"><div class="inline-flex flex-wrap items-center justify-end md:justify-center gap-1"><input id="mv1_${mv.id}" data-mv="${mv.id}:ovr" type="text" inputmode="decimal" value="${fmtN(bew)}" data-tip="${hasOvr?`Manueller Overwrite aktiv (Automatisch: ${fmtN(autoBew)} m)\nFeld leeren oder auf (${fmtN(autoBew)}) klicken für Automatik`:`Automatisch berechnet: ${fmtN(autoBew)} m (Basis + BSt)\nDirekt eintippen für manuellen Overwrite`}" class="inp w-20 md:w-16 text-center font-bold py-1 text-acc ${hasOvr?'st-tone-warn':''}"/><span class="text-xs font-bold t-mut">m</span><button type="button" id="mvOvrReset_${mv.id}" data-action="reset-mv-ovr" data-id="${mv.id}" data-tip="Manueller Overwrite aktiv – Klicken für Standardberechnung (${fmtN(autoBew)} m)" class="text-xs font-bold st-txt-warn hover:underline ${hasOvr?'':'hidden'}">(${fmtN(autoBew)})</button></div></td><td id="mv2_${mv.id}" data-lbl="Bew/2" class="text-center font-bold">${fmtN(bew/2)} m</td><td id="mv3_${mv.id}" data-lbl="Bew*2" class="text-center font-bold">${fmtN(bew*2)} m</td><td class="text-right justify-end">${idx>0?`<button type="button" data-action="del-move" data-id="${mv.id}" aria-label="Bewegungsart entfernen" class="t-mut hover:text-[var(--st-danger)] px-2 py-1 inline-flex items-center">${icon('close','w-3.5 h-3.5')}</button>`:''}</td></tr>`;}).join('')}</tbody></table></div>`:'')}
    </section>`;
  };

  const renderHzWidget=()=>{
    const compact=isWidgetCompact('attributes','hz');
    const hzCol=!compact&&isTab1SecCollapsed('hz');
    const renderZoneGrpBadges=(z,isCompact=false)=>{
      const g=getZoneGrpSummary(z.zone,'',M,S);
      const mainCls=g.total<0?'st-tone-danger':'st-tone-ok';
      const mainBadge=g.total!==0
        ?`<span id="hzGrpBadge_${z.id}" data-tip="${esc(g.tip)}" class="tag ${mainCls} text-[10px] py-0 px-1.5 cursor-help shrink-0 tabular${isCompact?' ml-1':''}">${icon('shield','w-2.5 h-2.5')}<span>${g.total} gRP</span></span>`
        :`<span id="hzGrpBadge_${z.id}" class="hidden"></span>`;
      const subBadge=g.subOnlyEntries.length
        ?`<span data-tip="${esc(g.subOnlyTip)}" class="tag st-tone-info text-[10px] py-0 px-1.5 cursor-help shrink-0 tabular${isCompact?' ml-1':''}">${icon('search','w-2.5 h-2.5')}<span>Teil-gRP</span></span>`
        :'';
      return `${mainBadge}${subBadge}`;
    };
    return `<section class="card t1-card space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2 ${hzCol?'':'border-b bdr-line pb-2'}">
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          ${!compact?`<button type="button" data-action="toggle-t1-sec" data-sec="hz" aria-expanded="${!hzCol}" data-tip="${hzCol?'Trefferzonen ausklappen':'Trefferzonen einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${hzCol?'▸':'▾'}</button>`:''}
          <h3 class="text-sm sm:text-base font-extrabold">Trefferzonen</h3>
          ${M.armor?`<span class="tag st-tone-ok cursor-help" data-tip="${esc(`Globale gRP-Effekte (zählen zu jeder Trefferzone hinzu): ${fmtSign(M.armor)} gRP${(M.src?.armor||[]).length?'\n'+fmtSrcLines(M.src.armor):''}`)}">${icon('shield','w-3 h-3')}<span>${fmtSign(M.armor)} gRP (Überall)</span></span>`:''}
          <span id="t1Hz_mRs" data-tip="${esc(mRsInfo.tip)}" class="tag st-tone-mlp cursor-help ${mRsInfo.total?'':'hidden'}">${icon('brain','w-3 h-3')}<span>${mRsInfo.total} mRP (Geist)</span></span>
          ${S.lastHzRoll!==null?`<span class="pill cursor-default st-txt-warn text-xs tabular">W100 = ${S.lastHzRoll}${hitHzObj?` • ${esc(hitHzObj.zone)}`:''}${S.lastSubHzRoll!==null&&S.lastSubHzZone?` → <strong class="st-txt-info">${esc(S.lastSubHzZone)}</strong> (${S.lastSubHzRoll})`:''}</span>`:''}
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          ${hitHzObj&&Array.isArray(hitHzObj.subZones)&&hitHzObj.subZones.length?`<button type="button" data-action="roll-subhz" data-tip="Würfelt eine Detail-Trefferzone innerhalb von „${esc(hitHzObj.zone)}“ aus (W100)" class="btn st-tone-info py-1 px-2 text-xs font-bold">${icon('search','w-3.5 h-3.5')}<span>Detail</span></button>`:''}
          <button type="button" data-action="roll-hz" data-tip="Sofort einen W100-Trefferzonenwurf auslösen" class="btn st-tone-warn py-1 px-2 text-xs font-bold">${icon('crosshair','w-3.5 h-3.5')}<span>W100</span></button>
          ${renderWidgetCtrlGroup('attributes','hz',{compactLabel:true})}
        </div>
      </div>
      ${compact
        ?`<div class="overflow-x-auto max-w-full min-w-0"><table class="wg-inv-tbl tabular"><thead><tr><th class="w-20">Wurf</th><th>Zone</th><th class="text-right">Rüstung / Notiz</th></tr></thead><tbody>${S.hitZones.map(z=>{
            const m=String(z.range||'').match(/\d+/g), hit=S.lastHzRoll!==null&&m&&S.lastHzRoll>=Math.min(+m[0],+(m[1]??m[0]))&&S.lastHzRoll<=Math.max(+m[0],+(m[1]??m[0]));
            return `<tr class="${hit?'st-tone-warn font-bold':''}"><td class="t-mut font-bold whitespace-nowrap">${esc(z.range)}</td><td class="font-bold"><span class="inline-flex flex-wrap items-center gap-1">${hit?icon('crosshair','w-3 h-3 st-txt-warn'):''}${esc(z.zone)}${renderZoneGrpBadges(z,true)}</span></td><td class="text-right text-xs t-mut">${esc(z.armor||'—')}</td></tr>`;
          }).join('')}</tbody></table></div>`
        :(!hzCol?`<div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="text-[11px] t-mut">Angelegte Rüstungen zeigen ihre <strong>gRP</strong> automatisch an den markierten Zonen. <strong>mRP</strong> gilt immer global (Geist). Tippe auf die Lupe für Detailzonen.</span>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" data-action="add-hz" class="btn py-1 px-2.5 text-xs">${icon('plus','w-3.5 h-3.5')}<span>Zone</span></button>
            <button type="button" data-action="reset-hz" data-tip="Standard-Trefferzonen wiederherstellen (mit doppelter Sicherheitsabfrage)" class="btn py-1 px-2.5 text-xs">Standard</button>
          </div>
        </div>
        <div class="overflow-x-auto max-w-full min-w-0"><table class="tbl r-tbl text-sm tabular"><thead><tr><th class="text-left w-[62px]">Wurf</th><th class="text-left min-w-[78px]">Zone</th><th class="text-left w-[86px]">Größe</th><th class="text-right min-w-[62px]">Notiz</th><th class="w-[50px] text-right">Detail</th></tr></thead><tbody>${S.hitZones.map(z=>{const m=String(z.range||'').match(/\d+/g),hit=S.lastHzRoll!==null&&m&&S.lastHzRoll>=Math.min(+m[0],+(m[1]??m[0]))&&S.lastHzRoll<=Math.max(+m[0],+(m[1]??m[0]));const subs=Array.isArray(z.subZones)?z.subZones:[];const subOpen=Boolean(UI.hzSubExp?.[z.id]);const curSz=normHitZoneSize(z.size,z.zone), defSz=getDefaultHitZoneSize(z.zone), isSzOvr=curSz!==defSz;const zBadges=renderZoneGrpBadges(z,false);return `<tr class="${hit?'st-tone-warn font-bold':''}"><td data-lbl="Wurf"><input data-hz="${z.id}:range" type="text" value="${esc(z.range)}" class="inp-line w-28 md:w-14 text-right md:text-left font-bold text-xs"/></td><td data-lbl="Zone"><div class="flex flex-wrap md:flex-nowrap items-center justify-end md:justify-start gap-1 min-w-0 flex-1 md:flex-none">${hit?icon('crosshair','w-3.5 h-3.5 st-txt-warn'):''}<input data-hz="${z.id}:zone" type="text" value="${esc(z.zone)}" class="inp-line w-full min-w-0 text-right md:text-left font-bold"/>${zBadges}</div></td><td data-lbl="Größe"><div class="inline-flex items-center gap-0.5 justify-end md:justify-start max-w-full"><select data-hz="${z.id}:size" aria-label="Körperzonen-Größe für ${esc(z.zone)}" data-tip="Zielen-Modifikator für „${esc(z.zone)}“: Groß = +1 Vorteil, Normal/Mittel = ±0, Klein = +1 Nachteil (Standard: ${defSz})" class="inp !py-1 !px-1 text-xs font-bold max-w-[82px] ${isSzOvr?'st-tone-warn':''}">${HZ_SIZE_OPTS.map(o=>`<option value="${o.k}" ${curSz===o.k?'selected':''}>${esc(o.short)}</option>`).join('')}</select>${isSzOvr?`<button type="button" data-action="reset-hz-size" data-id="${z.id}" aria-label="Größe zurücksetzen" data-tip="Größe auf Standard (${defSz}) zurücksetzen" class="st-txt-warn hover:opacity-75 px-0.5 shrink-0 inline-flex items-center">${icon('rotateCcw','w-3 h-3')}</button>`:''}</div></td><td data-lbl="Rüstung / Notiz" class="text-right"><input data-hz="${z.id}:armor" type="text" value="${esc(z.armor)}" placeholder="Notiz" class="inp w-full min-w-0 text-right text-xs py-1 !px-1.5"/></td><td class="text-right justify-end"><div class="inline-flex items-center gap-0.5"><button type="button" data-action="toggle-hz-sub" data-id="${z.id}" data-tip="Detailzonen von „${esc(z.zone)}“ ${subOpen?'einklappen':'bearbeiten'} (${subs.length})" class="btn py-0.5 px-1.5 text-[10px] font-bold ${subOpen?'btn-pri':''}">${icon('search','w-3 h-3')}<span>${subs.length}</span></button>${S.hitZones.length>1?`<button type="button" data-action="del-hz" data-id="${z.id}" aria-label="Zone entfernen" class="t-mut hover:text-[var(--st-danger)] px-1 py-1 inline-flex items-center">${icon('close','w-3.5 h-3.5')}</button>`:''}</div></td></tr>${subOpen?`<tr class="st-sec-nested"><td colspan="5" class="!p-2.5"><div class="space-y-1.5"><div class="flex flex-wrap items-center justify-between gap-2"><span class="text-[10px] font-bold st-txt-info uppercase tracking-wider inline-flex items-center gap-1">${icon('search','w-3 h-3')}<span>Detailzonen für ${esc(z.zone)} (W100-Unterwurf)</span></span><button type="button" data-action="add-hz-sub" data-id="${z.id}" class="btn py-0.5 px-2 text-[10px] st-tone-info">${icon('plus','w-3 h-3')}<span>Detailzone</span></button></div>${subs.length?`<div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">${subs.map(sz=>{const sm=String(sz.range||'').match(/\d+/g),sHit=hit&&S.lastSubHzRoll!==null&&sm&&S.lastSubHzRoll>=Math.min(+sm[0],+(sm[1]??sm[0]))&&S.lastSubHzRoll<=Math.max(+sm[0],+(sm[1]??sm[0]));const sg=getZoneGrpSummary(z.zone,sz.zone,M,S);const sgBadge=sg.total!==0?`<span id="hzGrpSubBadge_${z.id}_${sz.id}" data-tip="${esc(sg.tip)}" class="tag ${sg.total<0?'st-tone-danger':'st-tone-ok'} text-[10px] py-0 px-1.5 cursor-help shrink-0 tabular">${icon('shield','w-2.5 h-2.5')}<span>${sg.total} gRP</span></span>`:`<span id="hzGrpSubBadge_${z.id}_${sz.id}" class="hidden"></span>`;return `<div class="flex items-center gap-1.5 px-2 py-1 rounded-lg border ${sHit?'st-tone-info':'st-subtle-box'}"><input data-hz-sub="${z.id}:${sz.id}:range" type="text" value="${esc(sz.range)}" placeholder="01 - 50" class="inp w-20 text-center text-[11px] font-bold py-0.5 px-1 shrink-0"/><input data-hz-sub="${z.id}:${sz.id}:zone" type="text" value="${esc(sz.zone)}" placeholder="Detailzone..." class="inp-line flex-1 min-w-0 text-xs font-bold"/>${sgBadge}<button type="button" data-action="del-hz-sub" data-id="${z.id}" data-subid="${sz.id}" aria-label="Detailzone entfernen" data-tip="Detailzone entfernen" class="t-mut hover:text-[var(--st-danger)] px-1 shrink-0 inline-flex items-center">${icon('close','w-3 h-3')}</button></div>`;}).join('')}</div>`:`<div class="text-[11px] t-mut">Keine Detailzonen eingetragen. Klicke auf „+ Detailzone“.</div>`}</div></td></tr>`:''}`;}).join('')}</tbody></table></div>`:'')}
    </section>`;
  };

  const renderQuickWidget=()=>{
    const compact=isWidgetCompact('attributes','quick');
    const qkCol=!compact&&isTab1SecCollapsed('quick');
    const curHtml=toRtfHtml(S.combatNotes?.[activeQTabObj.k]||'');
    const curPlain=stripHtml(S.combatNotes?.[activeQTabObj.k]||'').trim();
    return `<section class="card t1-card flex flex-col rtf-wrap min-w-0 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-1.5 ${qkCol?'':'border-b bdr-line pb-2'}">
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          ${!compact?`<button type="button" data-action="toggle-t1-sec" data-sec="quick" aria-expanded="${!qkCol}" data-tip="${qkCol?'Schnellzugriff ausklappen':'Schnellzugriff einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${qkCol?'▸':'▾'}</button>`:''}
          <h3 class="text-sm sm:text-base font-extrabold">Schnellzugriff</h3>
          ${!compact&&qkCol?`<span class="pill cursor-default text-[11px] py-0.5 px-2">${esc(activeQTabObj.l)}</span>`:''}
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          ${!compact&&!qkCol?renderRtfToolbarHtml(true):''}
          ${renderWidgetCtrlGroup('attributes','quick',{compactLabel:true})}
        </div>
      </div>
      ${compact
        ?`<div class="flex flex-wrap gap-1">${QTABS.map(q=>`<button type="button" data-action="switch-qtab" data-qtab="${q.k}" class="btn text-[11px] py-1 px-2 ${S.quickTab===q.k?'btn-pri':''}">${q.l}</button>`).join('')}</div>
          <div class="subcard p-2.5 text-xs rtf-box min-h-[72px] ${curPlain?'':'t-mut italic'}">${curPlain?curHtml:'Keine Notizen in diesem Bereich.'}</div>`
        :(!qkCol?`<div class="flex flex-wrap gap-1.5">${QTABS.map(q=>`<button type="button" data-action="switch-qtab" data-qtab="${q.k}" class="btn text-xs py-1.5 sm:py-1 px-2.5 ${S.quickTab===q.k?'btn-pri':''}">${q.l}</button>`).join('')}</div>${QTABS.filter(q=>q.k===S.quickTab).map(q=>`<div contenteditable="true" data-qnote="${q.k}" data-ph="${esc(q.ph)}" class="inp w-full flex-1 resize-y text-xs sm:text-sm rtf-box min-h-[140px]">${toRtfHtml(S.combatNotes[q.k])}</div>`).join('')}`:'')}
    </section>`;
  };

  const renderPinnedPowerWidget=(item,kind,targetId)=>{
    const it=findPwItem(kind,targetId,S);
    if(!it) return '';
    const isAug=kind==='augment';
    const col=Boolean(item.collapsed);
    const colStyle=it.color?`style="color:${esc(it.color)}"`:'', winStyle=cardColorStyle(it);
    const dispName=String(it.name||'').trim()||(isAug?'Unbenanntes Augment':'Unbenannte Kraft');
    const pwRollMeta=it.actionRoll?.enabled?getPowerActionRollMeta(it,M,S,0):null;
    const rollCount=it.actionRoll?.enabled?getPowerRollCount(it):0;
    const costSummary=formatPwUseCosts(it);
    const hasUseCost=Boolean(costSummary);
    const stToks=parseStatusTokens(it.effects);
    const hasDeployAction=Boolean(!it.hideSpendBtn&&(hasUseCost||needsDeployPrompt(it)||stToks.length||(Array.isArray(it.fxStatusSpecs)&&it.fxStatusSpecs.length)||it.fxHealOn||it.fxResOn||it.fxDmgOn));
    const tKey=getPwTierKey(it,isAug), tMeta=PW_TIERS[tKey]||PW_TIERS.marginal, tBadgeCls=PW_TIER_BADGE_CLS[tKey]||PW_TIER_BADGE_CLS.marginal;
    const itemActionSubs=DEF_ACTION_SUBS.filter(a=>Array.isArray(it.actionSubs)&&it.actionSubs.includes(a));
    const itemTags=Array.isArray(it.tags)?it.tags.filter(t=>String(t||'').trim()&&!isReservedPwTerm(t)):[];
    const tagPills=[`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-extrabold border cursor-help ${tBadgeCls}" data-tip="${esc(getPwTierTip(tKey))}">${esc(tMeta.l)}</span>`];
    getPwMainArts(it).forEach(a=>{
      const artTip=getPwTermTip(a);
      tagPills.push(`<span class="tag text-[10px] py-0.5 px-1.5 ${artTip?'cursor-help':''}" ${artTip?`data-tip="${esc(artTip)}"`:''}>${esc(a)}</span>`);
    });
    itemActionSubs.forEach(asub=>{
      const tip=getPwTermTip(asub);
      tagPills.push(`<span class="tag text-[10px] py-0.5 px-1.5 !border-indigo-400/55 !bg-indigo-500/15 !text-indigo-700 dark:!st-txt-mlp ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(asub)}</span>`);
    });
    itemTags.forEach(tg=>{
      const tip=getPwTermTip(tg);
      tagPills.push(`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold border bdr-line bg-[var(--st-subtle)] t-mut ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(tg)}</span>`);
    });
    if(hasUseCost){
      tagPills.push(`<span class="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-black border border-amber-400/60 bg-amber-500/15 st-txt-warn tabular" data-tip="Einsatzkosten">⚡ ${esc(costSummary)}</span>`);
    }
    const rollTip=pwRollMeta?esc(`${buildPwActionRollTooltip(it,pwRollMeta)}${hasUseCost?`\n⚡ Einsatzkosten (${costSummary}) werden beim Würfeln automatisch berücksichtigt`:''}`):'';
    const rollLabel=pwRollMeta?(String(pwRollMeta.rollName||'').trim()||(pwRollMeta.rollCat&&pwRollMeta.rollCat!=='Normaler Test'?pwRollMeta.rollCat:'Test')):'';
    const jumpLabel=isAug?'Zum Original-Augment':'Zur Originalkraft';
    const jumpBtnShort=`<button type="button" data-action="jump-to-power" data-kind="${kind}" data-id="${esc(it.id)}" data-tip="${jumpLabel} im Kräfte-Tab springen (öffnet im aktuellen Modus)" aria-label="${jumpLabel}" class="btn h-7 px-2 text-[11px] font-extrabold shrink-0 opacity-85 hover:opacity-100">${icon("arrowUpRight","w-3.5 h-3.5")}</button>`;
    const gearCtrl=`<div class="wg-ctrls inline-flex items-center gap-1 shrink-0">${col?(pwRollMeta?`<button type="button" data-action="roll-power" data-kind="${kind}" data-id="${esc(it.id)}" data-ridx="0" data-tip="${rollTip}" class="btn btn-pri h-7 px-2 text-[11px] font-black tabular whitespace-nowrap">${icon("dice","w-3 h-3")}<span>${pwRollMeta.pool}</span></button>`:(hasDeployAction?`<button type="button" data-action="spend-pw" data-kind="${kind}" data-id="${esc(it.id)}" data-tip="${hasUseCost?`Einsetzen (${esc(costSummary)})`:'Kraft einsetzen'}" class="btn btn-pri h-7 px-2 text-[11px] font-extrabold whitespace-nowrap">${icon("zap","w-3 h-3")}<span>${hasUseCost?esc(costSummary):'Einsetzen'}</span></button>`:'')):''}${col?jumpBtnShort:''}<button type="button" data-action="wg-menu" data-tab="attributes" data-wid="${esc(item.id)}" aria-haspopup="menu" aria-label="Widget-Optionen" data-tip="Breite, Ausrichtung, Höhe, Vom Dashboard lösen" class="st-wg-btn is-icon shrink-0">${icon("settings","w-3.5 h-3.5")}</button></div>`;
    const colBtn=`<button type="button" data-action="wg-toggle-collapse" data-tab="attributes" data-wid="${esc(item.id)}" aria-expanded="${!col}" data-tip="${col?'Mini-Widget ausklappen':'Mini-Widget einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${col?'▸':'▾'}</button>`;

    if(col){
      const colActionSubsHtml=itemActionSubs.map(asub=>{const tip=getPwTermTip(asub);return `<span class="hidden sm:inline-flex items-center rounded px-1 py-0 text-[10px] font-bold border border-indigo-400/55 bg-indigo-500/15 st-txt-mlp shrink-0 ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(asub)}</span>`;}).join('');
      return `<section data-dash-pin="${kind}:${esc(it.id)}" class="card p-2.5 min-w-0 ${isAug?'border-amber-500/45':''}" ${winStyle}>
        <div class="flex items-center justify-between gap-1.5 min-w-0">
          <div class="flex items-center gap-1.5 min-w-0 flex-1">
            ${colBtn}
            ${renderItemBadgeHtml(it,{compact:true})}
            <h3 class="text-xs sm:text-sm font-extrabold truncate min-w-0" ${colStyle} data-tip="${esc(dispName)}">${esc(dispName)}</h3>
            ${colActionSubsHtml}
          </div>
          ${gearCtrl}
        </div>
      </section>`;
    }

    const hasDesc=Boolean(stripHtml(it.desc).trim());
    const hasEffects=Boolean(stripHtml(it.effects).trim());
    const hasRules=Boolean(stripHtml(it.rules).trim());
    const effChips=hasEffects?getAllParsedEffectChips(it.effects):[];
    const effChipsHtml=effChips.length?`<div class="flex flex-wrap items-center gap-1 mt-1">${effChips.map(tk=>{
      const isAdv=tk.chipType==='adv', isDis=tk.chipType==='dis', isScaleAdv=tk.chipType==='scale_adv', isScaleDis=tk.chipType==='scale_dis', isSt=tk.chipType==='status', isSit=tk.chipType==='sit', isAr=tk.chipType==='armor';
      const cls=isSt?'!border-amber-400/60 !bg-amber-500/15 !st-txt-warn':isAr?(tk.kind==='gmrp'?'!border-indigo-400/60 !bg-indigo-500/15 !st-txt-mlp':'!border-emerald-400/60 !bg-emerald-500/15 !st-txt-ok'):isSit?(tk.kind==='dis'?'!border-fuchsia-400/60 !bg-fuchsia-500/15 !st-txt-mlp':'!border-cyan-400/60 !bg-cyan-500/15 !st-txt-info'):isScaleDis?'!border-rose-500/50 !bg-rose-500/15 !st-txt-danger':isScaleAdv?'!border-teal-400/55 !bg-teal-500/15 !st-txt-teal':isDis?'!border-rose-500/45 !bg-rose-500/15 !st-txt-danger':isAdv?'!border-sky-400/50 !bg-sky-500/15 !st-txt-info':'!border-emerald-500/40 !bg-emerald-500/10 !st-txt-ok';
      return `<span class="tag text-[10px] py-0 px-1.5 ${cls} tabular">${esc(tk.raw)}</span>`;
    }).join('')}</div>`:'';
    const pinScaleCtx=buildPowerScalingCtx(it,M,S);
    const extraRollBtns=[];
    if(pwRollMeta&&rollCount>1){
      for(let rIdx=1;rIdx<rollCount;rIdx++){
        const rPm=getPowerActionRollMeta(it,M,S,rIdx);
        const rNm=String(rPm.rollName||'').trim()||`#${rIdx+1}`;
        extraRollBtns.push(`<button type="button" data-action="roll-power" data-kind="${kind}" data-id="${esc(it.id)}" data-ridx="${rIdx}" data-tip="${esc(buildPwActionRollTooltip(it,rPm))}" class="btn py-1 px-2 text-[11px] font-black bdr-acc bg-acc-soft text-acc tabular whitespace-nowrap">${icon("dice","w-3 h-3")}<span>${esc(rNm)} · ${rPm.pool}</span></button>`);
      }
    }
    const primaryActionHtml=pwRollMeta
      ?`<button type="button" data-action="roll-power" data-kind="${kind}" data-id="${esc(it.id)}" data-ridx="0" data-tip="${rollTip}" class="btn btn-pri py-1 px-2.5 text-xs font-black tabular whitespace-nowrap">${icon("dice","w-3.5 h-3.5")}<span>${esc(rollLabel)}</span> <span class="px-1.5 py-0.2 rounded st-pri-chip text-[11px]">${pwRollMeta.pool}</span>${hasUseCost?`<span class="text-[10px] opacity-90">· ${esc(costSummary)}</span>`:''}</button>${extraRollBtns.join('')}`
      :(hasDeployAction?`<button type="button" data-action="spend-pw" data-kind="${kind}" data-id="${esc(it.id)}" data-tip="${hasUseCost?`Einsatzkosten (${esc(costSummary)}) abziehen & Effekte auslösen`:'Effekte / Status aktivieren'}" class="btn btn-pri py-1 px-2.5 text-xs font-extrabold whitespace-nowrap">${icon("zap","w-3 h-3")}<span>${hasUseCost?esc(costSummary):'Einsetzen'}</span></button>`:'');

    return `<section data-dash-pin="${kind}:${esc(it.id)}" class="card p-2.5 sm:p-3 space-y-2 min-w-0 ${isAug?'border-amber-500/45':''}" ${winStyle}>
      <div class="flex items-start justify-between gap-1.5 border-b bdr-line pb-1.5 min-w-0">
        <div class="flex items-start gap-1.5 min-w-0 flex-1">
          ${colBtn}
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex items-center gap-1.5 min-w-0">
              ${renderItemBadgeHtml(it,{compact:true})}
              <h3 class="text-sm font-extrabold leading-tight truncate min-w-0" ${colStyle} data-tip="${esc(dispName)}">${esc(dispName)}</h3>
            </div>
            <div class="flex flex-wrap items-center gap-1">${tagPills.join('')}</div>
          </div>
        </div>
        ${gearCtrl}
      </div>
      <div class="space-y-1.5 text-xs leading-snug min-w-0">
        ${hasDesc?`<div class="italic t-mut rtf-box break-words">${renderDynamicRtfHtml(it.desc,M,S,pinScaleCtx)}</div>`:''}
        ${hasEffects?`<div class="${hasDesc?'pt-1 border-t bdr-line':''}"><div class="rtf-box break-words">${renderDynamicRtfHtml(it.effects,M,S,pinScaleCtx)}</div>${effChipsHtml}</div>`:''}
        ${(!hasDesc&&!hasEffects&&hasRules)?`<div class="t-mut rtf-box break-words">${renderDynamicRtfHtml(it.rules,M,S,pinScaleCtx)}</div>`:''}
        ${(!hasDesc&&!hasEffects&&!hasRules)?`<div class="text-[11px] t-mut italic">Keine Kurzbeschreibung hinterlegt.</div>`:''}
      </div>
      <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t bdr-line">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">${primaryActionHtml}</div>
        <button type="button" data-action="jump-to-power" data-kind="${kind}" data-id="${esc(it.id)}" data-tip="${jumpLabel} im Kräfte-Tab öffnen (behält deinen eingestellten Ansichts-/Bearbeitungsmodus bei)" class="btn py-1 px-2 text-[11px] font-extrabold shrink-0 whitespace-nowrap opacity-90 hover:opacity-100">${icon("arrowUpRight","w-3 h-3")}<span>${jumpLabel}</span></button>
      </div>
    </section>`;
  };

  const renderPinnedSkillWidget=(item,targetId)=>{
    const sk=(S.skills||[]).find(s=>s&&s.id===targetId);
    if(!sk) return '';
    const col=Boolean(item.collapsed);
    const bm=buildSkRollBtnMeta(sk,M);
    const dispName=String(sk.name||'').trim()||'Unbenannte Fertigkeit';
    const colStyle=sk.color?`style="color:${esc(sk.color)}"`:'', winStyle=cardColorStyle(sk);
    const rankObj=SK_RANKS[toInt(sk.rank,0)]||SK_RANKS[0];
    const attrKey=sk.linkedAttr||'PR';
    const colBtn=`<button type="button" data-action="wg-toggle-collapse" data-tab="attributes" data-wid="${esc(item.id)}" aria-expanded="${!col}" data-tip="${col?'Mini-Widget ausklappen':'Mini-Widget einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${col?'▸':'▾'}</button>`;
    const jumpBtnShort=`<button type="button" data-action="jump-to-skill" data-id="${esc(sk.id)}" data-tip="Zur Fertigkeit im Fertigkeiten-Tab springen (öffnet im aktuellen Modus)" aria-label="Zur Fertigkeit" class="btn h-7 px-2 text-[11px] font-extrabold shrink-0 opacity-85 hover:opacity-100">${icon("arrowUpRight","w-3.5 h-3.5")}</button>`;
    const gearCtrl=`<div class="wg-ctrls inline-flex items-center gap-1 shrink-0">${col?`<button type="button" data-action="roll-skill" data-id="${esc(sk.id)}" data-tip="${esc(bm.tip)}" class="btn btn-pri h-7 px-2 text-[11px] font-black tabular whitespace-nowrap">${icon("dice","w-3 h-3")}<span>${bm.pool}</span></button>${jumpBtnShort}`:''}<button type="button" data-action="wg-menu" data-tab="attributes" data-wid="${esc(item.id)}" aria-haspopup="menu" aria-label="Widget-Optionen" data-tip="Breite, Ausrichtung, Höhe, Vom Dashboard lösen" class="st-wg-btn is-icon shrink-0">${icon("settings","w-3.5 h-3.5")}</button></div>`;

    if(col){
      return `<section data-dash-pin="skill:${esc(sk.id)}" class="card p-2.5 min-w-0" ${winStyle}>
        <div class="flex items-center justify-between gap-1.5 min-w-0">
          <div class="flex items-center gap-1.5 min-w-0 flex-1">
            ${colBtn}
            ${renderItemBadgeHtml(sk,{compact:true})}
            <h3 class="text-xs sm:text-sm font-extrabold truncate min-w-0" ${colStyle} data-tip="${esc(dispName)}">${esc(dispName)}</h3>
          </div>
          ${gearCtrl}
        </div>
      </section>`;
    }

    const noteTxt=String(sk.notes||'').trim();
    const tagsHtml=[
      `<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black border bdr-acc bg-acc-soft text-acc tabular">${esc(attrKey)} ${bm.av}</span>`,
      `<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-extrabold border border-emerald-500/45 bg-emerald-500/15 st-txt-ok tabular">${esc(rankObj.n)} ${fmtSign(bm.effB)}</span>`,
      sk.category?`<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold border bdr-line bg-[var(--st-subtle)] t-mut">${esc(sk.category)}</span>`:''
    ].filter(Boolean).join('');

    return `<section data-dash-pin="skill:${esc(sk.id)}" class="card p-2.5 sm:p-3 space-y-2 min-w-0" ${winStyle}>
      <div class="flex items-start justify-between gap-1.5 border-b bdr-line pb-1.5 min-w-0">
        <div class="flex items-start gap-1.5 min-w-0 flex-1">
          ${colBtn}
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex items-center gap-1.5 min-w-0">
              ${renderItemBadgeHtml(sk,{compact:true})}
              <h3 class="text-sm font-extrabold leading-tight truncate min-w-0" ${colStyle} data-tip="${esc(dispName)}">${esc(dispName)}</h3>
            </div>
            <div class="flex flex-wrap items-center gap-1">${tagsHtml}${bm.wpBadge||''}${bm.shBadge||''}${bm.skBadge||''}</div>
          </div>
        </div>
        ${gearCtrl}
      </div>
      ${noteTxt?`<div class="text-xs leading-snug break-words min-w-0">${esc(noteTxt)}</div>`:''}
      <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t bdr-line">
        <button type="button" data-action="roll-skill" data-id="${esc(sk.id)}" data-tip="${esc(bm.tip)}" class="btn btn-pri py-1 px-2.5 text-xs font-black tabular whitespace-nowrap">${icon("dice","w-3.5 h-3.5")}<span>Würfeln</span> <span class="px-1.5 py-0.2 rounded st-pri-chip text-[11px]">${bm.pool}</span></button>
        <button type="button" data-action="jump-to-skill" data-id="${esc(sk.id)}" data-tip="Zur Fertigkeit im Fertigkeiten-Tab öffnen (behält deinen eingestellten Ansichts-/Bearbeitungsmodus bei)" class="btn py-1 px-2 text-[11px] font-extrabold shrink-0 whitespace-nowrap opacity-90 hover:opacity-100">${icon("arrowUpRight","w-3 h-3")}<span>Zur Fertigkeit</span></button>
      </div>
    </section>`;
  };

  const renderDashboardGroupWidget=(item)=>{
    const entries=getValidGroupEntries(item,S);
    const col=Boolean(item.collapsed);
    const grpTitle=String(item.title||'').trim()||inferDashboardGroupTitle(entries);
    const isEditingTitle=UI.dashGrpEditId===item.id;
    const colBtn=`<button type="button" data-action="wg-toggle-collapse" data-tab="attributes" data-wid="${esc(item.id)}" aria-expanded="${!col}" data-tip="${col?'Gruppe ausklappen':'Gruppe einklappen'}" class="btn w-7 h-7 p-0 text-xs font-black shrink-0">${col?'▸':'▾'}</button>`;
    const addBtn=`<button type="button" data-action="open-dash-pin-picker" data-grpid="${esc(item.id)}" data-tip="Kräfte, Augmente oder Fertigkeiten zu dieser Gruppe hinzufügen" aria-label="Einträge hinzufügen" class="btn h-7 px-2 text-xs font-black bdr-acc bg-acc-soft text-acc shrink-0">+</button>`;
    const gearBtn=`<button type="button" data-action="wg-menu" data-tab="attributes" data-wid="${esc(item.id)}" aria-haspopup="menu" aria-label="Gruppen-Optionen" data-tip="Umbenennen, alle auf-/zuklappen, auflösen, Breite/Höhe" class="st-wg-btn is-icon shrink-0">${icon("settings","w-3.5 h-3.5")}</button>`;
    const titleHtml=isEditingTitle
      ?`<input type="text" data-dash-grp-title="${esc(item.id)}" value="${esc(grpTitle)}" placeholder="Gruppenname..." class="inp py-0.5 px-2 text-xs sm:text-sm font-extrabold flex-1 min-w-0"/>`
      :`<h3 class="text-sm sm:text-base font-extrabold truncate min-w-0 inline-flex items-center gap-1.5" data-tip="Ziehen zum Verschieben oder Zusammenlegen mit anderen Mini-Widgets/Gruppen">${icon("folder","w-4 h-4 st-txt-warn")}<span>${esc(grpTitle)}</span></h3>`;
    const hdrRow=`<div class="flex items-center justify-between gap-1.5 min-w-0 ${col?'':'border-b bdr-line pb-2'}">
      <div class="flex items-center gap-1.5 min-w-0 flex-1">
        ${colBtn}
        ${titleHtml}
        <span class="pill cursor-default text-[10px] py-0 px-1.5 font-black tabular shrink-0">${entries.length}</span>
      </div>
      <div class="wg-ctrls inline-flex items-center gap-1 shrink-0">
        ${addBtn}
        ${gearBtn}
      </div>
    </div>`;

    if(col){
      return `<section data-dash-grp="${esc(item.id)}" class="card p-2.5 sm:p-3 min-w-0">${hdrRow}</section>`;
    }

    const renderGroupRow=(e)=>{
      if(e.kind==='skill'){
        const sk=(S.skills||[]).find(s=>s&&s.id===e.id);
        if(!sk) return '';
        const bm=buildSkRollBtnMeta(sk,M);
        const dispName=String(sk.name||'').trim()||'Unbenannte Fertigkeit';
        const colStyle=sk.color?`style="color:${esc(sk.color)}"`:'';
        const rankObj=SK_RANKS[toInt(sk.rank,0)]||SK_RANKS[0];
        const attrKey=sk.linkedAttr||'PR';
        const noteTxt=String(sk.notes||'').trim();
        const exp=Boolean(e.expanded);
        return `<div class="dash-grp-row" data-dash-grp-row="skill:${esc(sk.id)}" data-grpid="${esc(item.id)}" data-kind="skill" data-id="${esc(sk.id)}">
          <div class="dash-grp-row-main">
            <button type="button" data-action="toggle-dash-grp-row" data-grpid="${esc(item.id)}" data-kind="skill" data-id="${esc(sk.id)}" aria-expanded="${exp}" data-tip="${exp?'Details einklappen':'Details & Kurzinfo aufklappen'}" class="btn w-6 h-6 p-0 text-[10px] font-black shrink-0">${exp?'▾':'▸'}</button>
            <div class="dash-grp-drag-handle flex items-center gap-1.5 min-w-0 flex-1" data-dash-grp-drag="1" data-grpid="${esc(item.id)}" data-kind="skill" data-id="${esc(sk.id)}" data-title="${esc(dispName)}" data-tip="${esc(dispName)}&#10;Ziehen zum Herauslösen, Umsortieren oder Ablegen in einer anderen Gruppe">
              ${renderItemBadgeHtml(sk,{compact:true})}
              <span class="text-xs shrink-0" aria-hidden="true">${icon("target","w-3.5 h-3.5 text-acc")}</span>
              <span class="text-xs sm:text-[13px] font-extrabold truncate min-w-0" ${colStyle}>${esc(dispName)}</span>
              <span class="dash-grp-sub-tag hidden sm:inline-flex items-center rounded px-1 py-0 text-[10px] font-bold border bdr-acc bg-acc-soft text-acc tabular shrink-0">${esc(attrKey)}</span>
              <span class="dash-grp-sub-tag hidden md:inline-flex items-center rounded px-1 py-0 text-[10px] font-bold border border-emerald-500/40 bg-emerald-500/12 st-txt-ok tabular shrink-0">${esc(rankObj.n)} ${fmtSign(bm.effB)}</span>
              ${bm.wpBadge||''}${bm.shBadge||''}
            </div>
            <div class="inline-flex items-center gap-1 shrink-0 tabular">
              <button type="button" data-action="roll-skill" data-id="${esc(sk.id)}" data-tip="${esc(bm.tip)}" class="btn btn-pri h-7 px-2 text-[11px] font-black whitespace-nowrap">${icon("dice","w-3 h-3")}<span>${bm.pool}</span></button>
              <button type="button" data-action="jump-to-skill" data-id="${esc(sk.id)}" data-tip="Zur Fertigkeit im Fertigkeiten-Tab springen (behält Modus bei)" aria-label="Zur Fertigkeit" class="btn w-7 h-7 p-0 text-[11px] font-extrabold opacity-85 hover:opacity-100">${icon("arrowUpRight","w-3.5 h-3.5")}</button>
              <button type="button" data-action="open-dash-grp-row-menu" data-grpid="${esc(item.id)}" data-kind="skill" data-id="${esc(sk.id)}" aria-haspopup="menu" aria-label="Eintrags-Aktionen" data-tip="Sortieren, als eigenes Widget herauslösen oder entfernen" class="btn w-6 h-7 p-0 text-xs font-black opacity-75 hover:opacity-100">${icon("moreVertical","w-3.5 h-3.5")}</button>
            </div>
          </div>
          ${exp?`<div class="dash-grp-row-detail space-y-1.5 text-xs">
            <div class="flex flex-wrap items-center gap-1">
              <span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-black border bdr-acc bg-acc-soft text-acc tabular">${esc(attrKey)} ${bm.av}</span>
              <span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-extrabold border border-emerald-500/45 bg-emerald-500/15 st-txt-ok tabular">${esc(rankObj.n)} ${fmtSign(bm.effB)}</span>
              ${sk.category?`<span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold border bdr-line bg-[var(--st-subtle)] t-mut">${esc(sk.category)}</span>`:''}
            </div>
            ${noteTxt?`<div class="text-xs leading-snug break-words">${esc(noteTxt)}</div>`:`<div class="text-[11px] t-mut italic">Keine Notizen hinterlegt.</div>`}
            <div class="flex justify-end"><button type="button" data-action="jump-to-skill" data-id="${esc(sk.id)}" class="btn py-0.5 px-2 text-[10px] font-extrabold">${icon("arrowUpRight","w-3 h-3")}<span>Zur Fertigkeit</span></button></div>
          </div>`:''}
        </div>`;
      }

      const it=findPwItem(e.kind,e.id,S);
      if(!it) return '';
      const isAug=e.kind==='augment';
      const dispName=String(it.name||'').trim()||(isAug?'Unbenanntes Augment':'Unbenannte Kraft');
      const colStyle=it.color?`style="color:${esc(it.color)}"`:'';
      const pwRollMeta=it.actionRoll?.enabled?getPowerActionRollMeta(it,M,S,0):null;
      const rollCount=it.actionRoll?.enabled?getPowerRollCount(it):0;
      const costSummary=formatPwUseCosts(it);
      const hasUseCost=Boolean(costSummary);
      const stToks=parseStatusTokens(it.effects);
      const hasDeployAction=Boolean(!it.hideSpendBtn&&(hasUseCost||needsDeployPrompt(it)||stToks.length||(Array.isArray(it.fxStatusSpecs)&&it.fxStatusSpecs.length)||it.fxHealOn||it.fxResOn||it.fxDmgOn));
      const tKey=getPwTierKey(it,isAug), tMeta=PW_TIERS[tKey]||PW_TIERS.marginal, tBadgeCls=PW_TIER_BADGE_CLS[tKey]||PW_TIER_BADGE_CLS.marginal;
      const rollTip=pwRollMeta?esc(`${buildPwActionRollTooltip(it,pwRollMeta)}${hasUseCost?`\n⚡ Einsatzkosten (${costSummary}) werden beim Würfeln automatisch berücksichtigt`:''}`):'';
      const jumpLabel=isAug?'Zum Original-Augment':'Zur Originalkraft';
      const exp=Boolean(e.expanded);
      const actionBtn=pwRollMeta
        ?`<button type="button" data-action="roll-power" data-kind="${e.kind}" data-id="${esc(it.id)}" data-ridx="0" data-tip="${rollTip}" class="btn btn-pri h-7 px-2 text-[11px] font-black whitespace-nowrap">${icon("dice","w-3 h-3")}<span>${pwRollMeta.pool}</span></button>`
        :(hasDeployAction?`<button type="button" data-action="spend-pw" data-kind="${e.kind}" data-id="${esc(it.id)}" data-tip="${hasUseCost?`Einsetzen (${esc(costSummary)})`:'Effekte / Status aktivieren'}" class="btn btn-pri h-7 px-2 text-[11px] font-extrabold whitespace-nowrap">${icon("zap","w-3 h-3")}<span>${hasUseCost?esc(costSummary):'Einsetzen'}</span></button>`:'');

      const itemActionSubs=DEF_ACTION_SUBS.filter(a=>Array.isArray(it.actionSubs)&&it.actionSubs.includes(a));
      let detailHtml='';
      if(exp){
        const itemMainArts=getPwMainArts(it);
        const itemTags=Array.isArray(it.tags)?it.tags.filter(t=>String(t||'').trim()&&!isReservedPwTerm(t)):[];
        const tagPills=[`<span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-extrabold border cursor-help ${tBadgeCls}" data-tip="${esc(getPwTierTip(tKey))}">${esc(tMeta.l)}</span>`];
        itemMainArts.forEach(a=>{const tip=getPwTermTip(a);tagPills.push(`<span class="tag text-[10px] py-0 px-1.5 inline-flex items-center gap-1 ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(a)}</span>`);});
        itemActionSubs.forEach(a=>{const tip=getPwTermTip(a);tagPills.push(`<span class="tag text-[10px] py-0 px-1.5 st-tone-mlp ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(a)}</span>`);});
        itemTags.forEach(tg=>tagPills.push(`<span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold border bdr-line bg-[var(--st-subtle)] t-mut">${esc(tg)}</span>`));
        if(hasUseCost) tagPills.push(`<span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-black border st-tone-warn tabular inline-flex items-center gap-0.5">${icon('zap','w-2.5 h-2.5')}${esc(costSummary)}</span>`);
        const hasDesc=Boolean(stripHtml(it.desc).trim());
        const hasEffects=Boolean(stripHtml(it.effects).trim());
        const hasRules=Boolean(stripHtml(it.rules).trim());
        const effChips=hasEffects?getAllParsedEffectChips(it.effects):[];
        const effChipsHtml=effChips.length?`<div class="flex flex-wrap items-center gap-1 mt-1">${effChips.map(tk=>{
          const cls=tk.chipType==='scale_dis'?'st-tone-danger':tk.chipType==='scale_adv'?'st-tone-teal':'';
          return `<span class="tag text-[10px] py-0 px-1.5 ${cls} tabular">${esc(tk.raw)}</span>`;
        }).join('')}</div>`:'';
        const grpScaleCtx=buildPowerScalingCtx(it,M,S);
        const extraRolls=[];
        if(pwRollMeta&&rollCount>1){
          for(let rIdx=1;rIdx<rollCount;rIdx++){
            const rPm=getPowerActionRollMeta(it,M,S,rIdx);
            const rNm=String(rPm.rollName||'').trim()||`#${rIdx+1}`;
            extraRolls.push(`<button type="button" data-action="roll-power" data-kind="${e.kind}" data-id="${esc(it.id)}" data-ridx="${rIdx}" data-tip="${esc(buildPwActionRollTooltip(it,rPm))}" class="btn py-0.5 px-2 text-[10px] font-black bdr-acc bg-acc-soft text-acc tabular">${icon("dice","w-3 h-3")}<span>${esc(rNm)} · ${rPm.pool}</span></button>`);
          }
        }
        detailHtml=`<div class="dash-grp-row-detail space-y-1.5 text-xs">
          <div class="flex flex-wrap items-center gap-1">${tagPills.join('')}</div>
          ${hasDesc?`<div class="italic t-mut rtf-box break-words">${renderDynamicRtfHtml(it.desc,M,S,grpScaleCtx)}</div>`:''}
          ${hasEffects?`<div class="${hasDesc?'pt-1 border-t bdr-line':''}"><div class="rtf-box break-words">${renderDynamicRtfHtml(it.effects,M,S,grpScaleCtx)}</div>${effChipsHtml}</div>`:''}
          ${(!hasDesc&&!hasEffects&&hasRules)?`<div class="t-mut rtf-box break-words">${renderDynamicRtfHtml(it.rules,M,S,grpScaleCtx)}</div>`:''}
          ${(!hasDesc&&!hasEffects&&!hasRules)?`<div class="text-[11px] t-mut italic">Keine Kurzbeschreibung hinterlegt.</div>`:''}
          <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t bdr-line">
            <div class="flex flex-wrap items-center gap-1">${extraRolls.join('')}</div>
            <button type="button" data-action="jump-to-power" data-kind="${e.kind}" data-id="${esc(it.id)}" class="btn py-0.5 px-2 text-[10px] font-extrabold">${icon("arrowUpRight","w-3 h-3")}<span>${jumpLabel}</span></button>
          </div>
        </div>`;
      }

      const rowMainArts=getPwMainArts(it);
      const rowMainArtsTip=rowMainArts.map(a=>getPwTermTip(a)).filter(Boolean).join('\n\n');
      return `<div class="dash-grp-row" data-dash-grp-row="${e.kind}:${esc(it.id)}" data-grpid="${esc(item.id)}" data-kind="${e.kind}" data-id="${esc(it.id)}">
        <div class="dash-grp-row-main">
          <button type="button" data-action="toggle-dash-grp-row" data-grpid="${esc(item.id)}" data-kind="${e.kind}" data-id="${esc(it.id)}" aria-expanded="${exp}" data-tip="${exp?'Details einklappen':'Kurzbeschreibung & Tags aufklappen'}" class="btn w-6 h-6 p-0 text-[10px] font-black shrink-0">${exp?'▾':'▸'}</button>
          <div class="dash-grp-drag-handle flex items-center gap-1.5 min-w-0 flex-1" data-dash-grp-drag="1" data-grpid="${esc(item.id)}" data-kind="${e.kind}" data-id="${esc(it.id)}" data-title="${esc(dispName)}" data-tip="${esc(dispName)}&#10;Ziehen zum Herauslösen, Umsortieren oder Ablegen in einer anderen Gruppe">
            ${renderItemBadgeHtml(it,{compact:true})}
            <span class="text-xs shrink-0" aria-hidden="true">${icon(isAug?"puzzle":"sparkles","w-3.5 h-3.5 "+(isAug?"st-txt-warn":"text-acc"))}</span>
            <span class="text-xs sm:text-[13px] font-extrabold truncate min-w-0" ${colStyle}>${esc(dispName)}</span>
            <span class="dash-grp-sub-tag hidden sm:inline-flex items-center rounded px-1 py-0 text-[10px] font-extrabold border shrink-0 cursor-help ${tBadgeCls}" data-tip="${esc(getPwTierTip(tKey))}">${esc(tMeta.l)}</span>
            ${rowMainArts.length?`<span class="dash-grp-sub-tag hidden md:inline-flex items-center rounded px-1 py-0 text-[10px] font-bold border bdr-line bg-[var(--st-subtle)] t-mut shrink-0 ${rowMainArtsTip?'cursor-help':''}" ${rowMainArtsTip?`data-tip="${esc(rowMainArtsTip)}"`:''}>${esc(rowMainArts.join(' / '))}</span>`:''}
            ${itemActionSubs.map(asub=>{const tip=getPwTermTip(asub);return `<span class="dash-grp-sub-tag hidden md:inline-flex items-center rounded px-1 py-0 text-[10px] font-bold border st-tone-mlp shrink-0 ${tip?'cursor-help':''}" ${tip?`data-tip="${esc(tip)}"`:''}>${esc(asub)}</span>`;}).join('')}
            ${hasUseCost?`<span class="dash-grp-sub-tag hidden sm:inline-flex items-center gap-0.5 rounded px-1 py-0 text-[10px] font-black border st-tone-warn tabular shrink-0">${icon('zap','w-2.5 h-2.5')}${esc(costSummary)}</span>`:''}
          </div>
          <div class="inline-flex items-center gap-1 shrink-0 tabular">
            ${actionBtn}
            <button type="button" data-action="jump-to-power" data-kind="${e.kind}" data-id="${esc(it.id)}" data-tip="${jumpLabel} im Kräfte-Tab öffnen (behält Modus bei)" aria-label="${jumpLabel}" class="btn w-7 h-7 p-0 text-[11px] font-extrabold opacity-85 hover:opacity-100">${icon("arrowUpRight","w-3.5 h-3.5")}</button>
            <button type="button" data-action="open-dash-grp-row-menu" data-grpid="${esc(item.id)}" data-kind="${e.kind}" data-id="${esc(it.id)}" aria-haspopup="menu" aria-label="Eintrags-Aktionen" data-tip="Sortieren, als eigenes Widget herauslösen oder entfernen" class="btn w-6 h-7 p-0 text-xs font-black opacity-75 hover:opacity-100">${icon("moreVertical","w-3.5 h-3.5")}</button>
          </div>
        </div>
        ${detailHtml}
      </div>`;
    };

    return `<section data-dash-grp="${esc(item.id)}" class="card p-2.5 sm:p-3 space-y-2 min-w-0">
      ${hdrRow}
      ${entries.length
        ?`<div class="dash-grp-list">${entries.map(renderGroupRow).join('')}</div>`
        :`<div class="subcard border-dashed py-4 px-3 text-center space-y-1.5 text-xs t-mut">
            <div>Noch keine Einträge in dieser Gruppe.</div>
            <div class="text-[11px] opacity-80">Ziehe Mini-Widgets per Drag &amp; Drop hierher oder klicke oben auf <strong>+</strong>.</div>
          </div>`}
    </section>`;
  };

  const renderByWidgetId=(item)=>{
    if(isDashboardGroupId(item.id)) return renderDashboardGroupWidget(item);
    const pin=parseDashboardPinId(item.id);
    if(pin){
      if(pin.kind==='skill') return renderPinnedSkillWidget(item,pin.id);
      return renderPinnedPowerWidget(item,pin.kind,pin.id);
    }
    switch(item.id){
      case 'attrs': return renderAttrsWidget();
      case 'sec': return renderSecWidget();
      case 'status': return renderStatusEffectsSection();
      case 'prep': return renderPreparationSection();
      case 'res': return renderReservationsSection();
      case 'insp': return renderInspirationSection();
      case 'thresholds': return renderThresholdsWidget();
      case 'move': return renderMoveWidget();
      case 'hz': return renderHzWidget();
      case 'quick': return renderQuickWidget();
      default: return '';
    }
  };

  const lay=getTabLayout('attributes',S);
  const visibleItems=lay.items.filter(x=>x.visible);
  const pinAddBtn=`<button type="button" data-action="open-dash-pin-picker" data-tip="Einzelne Kräfte, Augmente, Fertigkeiten oder Gruppen ins Dashboard holen" class="btn py-1 px-2.5 text-xs font-bold st-tone-acc whitespace-nowrap">${icon('pin','w-3.5 h-3.5')}<span>Kraft / Fertigkeit</span></button>`;

  return `${renderActiveFxStrip()}
  ${renderTabWidgetBar('attributes',{label:'Attribute & Dashboard',extraRightHtml:pinAddBtn})}
  ${renderWidgetGrid('attributes',visibleItems,renderByWidgetId)}`;
}

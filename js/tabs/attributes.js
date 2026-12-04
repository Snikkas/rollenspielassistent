import {
  ATTRS, DEF_ATTR_COLS, ATTR_GROUPS, STATUS_DEFS, CUSTOM_STATUS_TEMPLATES, SEC_META, TR_DEFS, QTABS, HZ_SIZE_OPTS
} from '../constants.js';
import {
  $, esc, toInt, toFlt, fmtN, fmtSign, toRtfHtml
} from '../utils.js';
import {
  renderSystemIconHtml, S, isMobileLayout, UI
} from '../state.js';
import {
  getStatusEffValues, getReservedTotals, getEffectivePoolCap, getReservedSrcList, calcActiveMods, fmtSrcLines, buildAttrTip, buildSecTip, getMentalArmorSummary, getZoneArmorModEntries, getTrCost, getResLabel, getAttrCol, getSecCol, getTrBonus, getAttrTot, getLpBase, getLpMax, getMlpBase, getMlpMax, getLpRegenAuto, getMlpRegenAuto, hasLpRegenOvr, hasMlpRegenOvr, getLpRegen, getMlpRegen, getIniBase, getIniTot, getApMax, getMapMax, getCresBase, getCresMax, getExtraSecBase, getBstAuto, hasBstOvr, getBstBase, getEffBst, getCharSizeList, getCharSizeInfo, formatPreparationLabel, getDefaultHitZoneSize, normHitZoneSize
} from '../calc.js';
import {
  renderRtfToolbarHtml
} from '../notes.js';
import { renderActiveFxStrip, getStatusActiveTimer, fxLeftLabel, evalCustomStatusMaxStacks } from '../fx.js';

export const renderTrPairs=(ak,n,src)=>{
  const tr=S.attributes[ak].tr;
  const tipFor=i=>{const tc=getTrCost(ak,i);return `${ak} Training ${i+1}: +${TR_DEFS[i].b} ${n} (${tc.sp} SP${tc.msp?` + ${tc.msp} MsP`:''}${tc.manual?' • Manuell':''})`;};
  return `<div class="grid grid-cols-2 gap-1 w-full">${[0,1,2,3].map(i=>`<button type="button" data-action="toggle-tr" data-attr="${ak}" data-idx="${i}" data-src="${src}" data-tip="${tipFor(i)}" class="tr-sm ${tr[i]?'on':''}">${tr[i]?'✓':i+1}</button>`).join('')}</div><button type="button" data-action="toggle-tr" data-attr="${ak}" data-idx="4" data-src="${src}" data-tip="${tipFor(4)}" class="tr-lg ${tr[4]?'on':''}">5</button>`;
};
export const secGearBtn=(t,col)=>`<button type="button" data-action="open-sec-color" data-target="${t}" data-tip="Farbe anpassen" class="btn w-7 h-7 p-0 text-xs shrink-0" style="border-color:color-mix(in srgb,${esc(col)} 55%,var(--bdr))">⚙️</button>`;
export const renderColorPairBtns=(action,extraAttrs,item,isSmall=false,textTip='Textfarbe anpassen',bgTip='Fensterfarbe anpassen')=>{
  const sz=isSmall?'w-6 h-6 p-0 text-[10px]':'w-7 h-7 p-0 text-xs', ea=extraAttrs?` ${extraAttrs}`:'';
  const stTxt=item?` ${item.color?`style="border-color:${esc(item.color)}"`:''}`:'';
  const stBg=item?` ${item.bgColor?`style="border-color:${esc(item.bgColor)};background:color-mix(in srgb,${esc(item.bgColor)} 35%,var(--surf2))"`:''}`:'';
  return `<button type="button" data-action="${action}"${ea} data-cmode="text" data-tip="${esc(textTip)}" class="btn ${sz} shrink-0"${stTxt}>🎨</button><button type="button" data-action="${action}"${ea} data-cmode="bg" data-tip="${esc(bgTip)}" class="btn ${sz} shrink-0"${stBg}>🪟</button>`;
};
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

export function renderStatusEffectCard(def){
  const v=getStatusEffValues(def.k), ac=S.attrColors?.[def.group]||'#38bdf8';
  const isPos=def.isPos, on=v.active;
  const timerFx=on?getStatusActiveTimer(def.k):null;
  const bdrCls=on?(isPos?'border-emerald-500/70 bg-emerald-500/10 ring-1 ring-emerald-400/30':'border-rose-500/70 bg-rose-500/10 ring-1 ring-rose-400/30'):'bdr-line opacity-90 hover:opacity-100';
  const badgeCls=isPos?'bg-emerald-500/20 text-emerald-300 border-emerald-500/40':'bg-rose-500/20 text-rose-300 border-rose-500/40';
  const statSummary=`${fmtSign(v.effStat)} ${def.statLbl}`;
  const advSummary=`+${v.effAdv} ${isPos?(v.effAdv===1?'Vorteil':'Vorteile'):(v.effAdv===1?'Nachteil':'Nachteile')} (${def.attrs.join('/')})`;
  const showIniPrompt=def.hasIniChoice&&UI.statusIniPromptKey===def.k;
  return `<div id="stCard_${def.k}" class="subcard p-2.5 sm:p-3 space-y-2.5 border transition-all min-w-0 ${bdrCls}" style="border-left:4px solid ${esc(ac)}">
    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <button type="button" data-action="toggle-status-eff" data-key="${def.k}" data-tip="${esc(def.desc+'\nKlicken zum '+(on?'Deaktivieren':'Aktivieren'))}" class="btn py-1.5 sm:py-1 px-2.5 text-xs font-black shrink-0 min-h-[36px] sm:min-h-0 ${on?(isPos?'btn-ok':'bg-rose-600 text-white border-rose-500'):''}">
          <span>${on?'☑':'☐'}</span>
          ${renderSystemIconHtml('status_' + def.k, 'w-4 h-4')}
          <span>${esc(def.name)}</span>
          ${on&&v.stacks>1?`<span class="px-1.5 py-0.2 rounded bg-black/30 text-[10px] tabular">${v.stacks}×</span>`:''}
        </button>
        ${timerFx?`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-sky-400/60 bg-sky-500/20 text-sky-200 text-[10px] font-black tabular shrink-0" data-tip="${esc(`Laufzeit via ${timerFx.name}: ${fxLeftLabel(timerFx)}`)}">⏱ ${esc(fxLeftLabel(timerFx))}<button type="button" data-action="detach-status-timer" data-key="${def.k}" data-tip="Timer lösen &amp; Status manuell behalten (Initiative ändert ihn nicht mehr)" class="ml-0.5 hover:text-amber-300 cursor-pointer">📌</button></span>`:''}
        <div class="flex items-center gap-1 shrink-0">
          ${def.attrs.map(ak=>`<span class="px-1.5 py-0.5 rounded text-[10px] font-black border" style="color:${esc(ac)};border-color:color-mix(in srgb,${esc(ac)} 45%,transparent);background:color-mix(in srgb,${esc(ac)} 14%,transparent)">${ak}</span>`).join('')}
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 tabular min-w-0 max-w-full">
        ${def.hasIniChoice?`<div class="inline-flex rounded-lg p-0.5 bg-black/25 border bdr-line text-[11px] shrink-0" data-tip="Initiative-Wahl beim Aktivieren (+10 oder −10 Initiative pro Stapel)">
          <button type="button" data-action="set-status-inidir" data-key="${def.k}" data-dir="1" class="px-2 py-1 sm:py-0.5 rounded font-extrabold transition-colors ${v.iniDir>0?(on?'bg-amber-500 text-slate-950 font-black':'bg-acc-soft text-acc'):'t-mut hover:text-white'}">+10 Ini</button>
          <button type="button" data-action="set-status-inidir" data-key="${def.k}" data-dir="-1" class="px-2 py-1 sm:py-0.5 rounded font-extrabold transition-colors ${v.iniDir<0?(on?'bg-amber-500 text-slate-950 font-black':'bg-acc-soft text-acc'):'t-mut hover:text-white'}">−10 Ini</button>
        </div>`:''}
        <span id="stSumBadge_${def.k}" data-tip="${esc(def.desc)}" class="px-2 py-0.5 rounded-lg border text-[11px] font-extrabold cursor-help max-w-full break-words whitespace-normal leading-snug ${on?badgeCls:'bg-black/20 bdr-line t-mut'}">${esc(statSummary)} • ${esc(advSummary)}</span>
      </div>
    </div>
    ${showIniPrompt?`<div class="p-2 rounded-lg border border-amber-400/70 bg-amber-500/15 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
      <span class="font-extrabold text-amber-300 min-w-0 break-words">⚡ Auswahl-Abfrage (${esc(def.name)}): Initiative +10 oder −10 wählen?</span>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="confirm-status-inidir" data-key="${def.k}" data-dir="1" class="btn py-1 sm:py-0.5 px-2.5 text-xs font-black ${v.iniDir>0?'bg-amber-500 text-slate-950 border-amber-400':'border-amber-400/50 text-amber-200'}">⚡ +${10*v.stacks} Initiative</button>
        <button type="button" data-action="confirm-status-inidir" data-key="${def.k}" data-dir="-1" class="btn py-1 sm:py-0.5 px-2.5 text-xs font-black ${v.iniDir<0?'bg-amber-500 text-slate-950 border-amber-400':'border-amber-400/50 text-amber-200'}">⚡ −${10*v.stacks} Initiative</button>
      </div>
    </div>`:''}
    <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-1.5 border-t border-white/10 text-[11px] tabular min-w-0">
      <div class="sm:col-span-5 flex items-center gap-1 flex-wrap min-w-0">
        <span class="font-bold t-mut mr-0.5" data-tip="Stapel-Stufe: Bei 2× oder 3× verdoppeln bzw. verdreifachen sich LP/mLP/BSt/Ini sowie Vor-/Nachteile (höchste Stapel-Instanz zählt).">Stapel:</span>
        <button type="button" data-action="step-status-stack" data-key="${def.k}" data-d="-1" ${v.stacks<=1?'disabled':''} class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">−</button>
        ${[1,2,3].map(n=>`<button type="button" data-action="set-status-stack" data-key="${def.k}" data-val="${n}" class="btn min-h-[32px] sm:min-h-0 py-1 sm:py-0.5 px-2 sm:px-1.5 text-[11px] font-black ${v.stacks===n?(on?'btn-pri':'bdr-acc bg-acc-soft text-acc'):'opacity-75'}">${n}×</button>`).join('')}
        <button type="button" data-action="step-status-stack" data-key="${def.k}" data-d="1" class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">+</button>
        <input id="stStackInp_${def.k}" data-st-stacks="${def.k}" type="text" inputmode="numeric" value="${v.stacks}" data-tip="Stapel-Stufe direkt eingeben" class="inp w-14 md:w-10 text-center font-black !py-1 md:!py-0.5 !px-1 text-[11px]"/>
      </div>
      <div class="sm:col-span-7 flex flex-wrap items-center justify-start sm:justify-end gap-2 min-w-0">
        <label class="inline-flex flex-wrap items-center gap-1 min-w-0" data-tip="Manueller Overwrite für ${esc(def.statLbl)} (Standard bei ${v.stacks}× Stapel: ${fmtSign(v.autoStat)})">
          <span class="font-bold t-mut">${esc(def.statKey==='lp'?'LP':def.statKey==='mlp'?'mLP':def.statKey==='bst'?'BSt':'Ini')}:</span>
          <input id="stStatOvr_${def.k}" data-st-ovr="${def.k}:stat" type="text" inputmode="numeric" value="${fmtSign(v.effStat)}" class="inp w-[72px] md:w-14 text-center font-black !py-1 md:!py-0.5 !px-1 text-[11px] ${v.hasStatOvr?'!border-amber-400 text-amber-300':'text-acc'}"/>
          <button type="button" id="stStatRst_${def.k}" data-action="reset-status-ovr" data-key="${def.k}" data-field="stat" data-tip="Manueller Overwrite aktiv – Klicken für Standard (${fmtSign(v.autoStat)})" class="text-[10px] font-black text-amber-400 hover:underline ${v.hasStatOvr?'':'hidden'}">(${fmtSign(v.autoStat)})</button>
        </label>
        <label class="inline-flex flex-wrap items-center gap-1 min-w-0" data-tip="Manueller Overwrite für ${isPos?'Vorteile':'Nachteile'} auf ${def.attrs.join(' & ')} (Standard bei ${v.stacks}× Stapel: +${v.autoAdv})">
          <span class="font-bold ${isPos?'text-emerald-400':'text-rose-400'}">${isPos?'Vort.':'Nacht.'}:</span>
          <input id="stAdvOvr_${def.k}" data-st-ovr="${def.k}:adv" type="text" inputmode="numeric" value="+${v.effAdv}" class="inp w-16 md:w-12 text-center font-black !py-1 md:!py-0.5 !px-1 text-[11px] ${v.hasAdvOvr?'!border-amber-400 text-amber-300':(isPos?'text-emerald-300':'text-rose-300')}"/>
          <button type="button" id="stAdvRst_${def.k}" data-action="reset-status-ovr" data-key="${def.k}" data-field="adv" data-tip="Manueller Overwrite aktiv – Klicken für Standard (+${v.autoAdv})" class="text-[10px] font-black text-amber-400 hover:underline ${v.hasAdvOvr?'':'hidden'}">(+${v.autoAdv})</button>
        </label>
      </div>
    </div>
  </div>`;
}
export function renderPreparationSection(){
  const list=Array.isArray(S.preparations)?S.preparations:[];
  const hasAct=list.length>0, isCol=isTab1SecCollapsed('prep');
  const kind=['attr','skill','action'].includes(UI.prepDraftKind)?UI.prepDraftKind:'attr';
  const sortedSkills=[...(S.skills||[])].filter(sk=>sk&&String(sk.name||'').trim()).sort((a,b)=>String(a.name).localeCompare(String(b.name),'de'));
  const selAttr=ATTRS.some(a=>a.k===UI.prepDraftAttr)?UI.prepDraftAttr:'PR';
  const selSkillId=sortedSkills.some(sk=>sk.id===UI.prepDraftSkillId)?UI.prepDraftSkillId:(sortedSkills[0]?.id||'');
  const actVal=String(UI.prepDraftAction||'');
  return `<section id="preparationSec" class="card t1-card space-y-3 border-2 ${hasAct?'border-cyan-400/80 bg-cyan-500/10 ring-1 ring-cyan-400/25':'bdr-acc'}">
    <div class="flex flex-wrap items-center justify-between gap-2 ${isCol?'':'border-b bdr-line pb-2.5'}">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <button type="button" data-action="toggle-t1-sec" data-sec="prep" aria-expanded="${!isCol}" data-tip="${isCol?'Vorbereiten ausklappen':'Vorbereiten einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${isCol?'▸':'▾'}</button>
        <button type="button" data-action="toggle-t1-sec" data-sec="prep" class="t1-hdr-title">
          <h3 class="text-sm sm:text-base font-extrabold text-cyan-300 cursor-pointer" data-tip="Vorbereiten: Standard sind 2 Vorteile. Die Zahl lässt sich pro Eintrag überschreiben. Pro Test zählt höchstens eine Vorbereitung.">🎯 Vorbereiten</h3>
        </button>
        <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular ${hasAct?'border-cyan-400/60 bg-cyan-500/15 text-cyan-200':''}">${list.length} aktiv</span>
        ${isCol&&hasAct?list.slice(0,2).map(p=>`<span class="px-1.5 py-0.5 rounded-md border border-cyan-400/50 bg-cyan-500/15 text-cyan-200 text-[10px] font-extrabold truncate max-w-[140px]">+${Math.max(0,toInt(p.n,2))}V ${esc(formatPreparationLabel(p))}</span>`).join('')+(list.length>2?`<span class="text-[10px] font-bold text-cyan-300">+${list.length-2}</span>`:''):''}
      </div>
      ${!isCol&&list.length>1?`<button type="button" data-action="prep-clear-all" data-tip="Alle aktiven Vorbereitungen entfernen" class="btn btn-err py-0.5 px-2 text-[10px] font-extrabold shrink-0">↺ Alle</button>`:''}
    </div>
    ${!isCol?`<div class="space-y-2.5">
      <div class="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-black/25 border bdr-line text-[11px]">
        <button type="button" data-action="prep-set-kind" data-kind="attr" class="btn py-1 px-1 text-[11px] font-extrabold ${kind==='attr'?'btn-pri':'border-transparent bg-transparent'}">⚡ Attribut</button>
        <button type="button" data-action="prep-set-kind" data-kind="skill" class="btn py-1 px-1 text-[11px] font-extrabold ${kind==='skill'?'btn-pri':'border-transparent bg-transparent'}">🎯 Fertigkeit</button>
        <button type="button" data-action="prep-set-kind" data-kind="action" class="btn py-1 px-1 text-[11px] font-extrabold ${kind==='action'?'btn-pri':'border-transparent bg-transparent'}">🎬 Aktion</button>
      </div>
      <div class="flex items-center gap-1.5 min-w-0">
        ${kind==='attr'
          ?`<select id="selPrepAttr" data-prep-draft="attr" aria-label="Attribut zum Vorbereiten" class="inp flex-1 min-w-0 py-1.5 px-2 text-xs font-bold">${ATTRS.map(a=>`<option value="${a.k}" ${selAttr===a.k?'selected':''}>${a.k} – ${esc(a.n)}</option>`).join('')}</select>`
          :kind==='skill'
            ?(sortedSkills.length
              ?`<select id="selPrepSkill" data-prep-draft="skill" aria-label="Fertigkeit zum Vorbereiten" class="inp flex-1 min-w-0 py-1.5 px-2 text-xs font-bold">${sortedSkills.map(sk=>`<option value="${esc(sk.id)}" ${selSkillId===sk.id?'selected':''}>${esc(sk.name)} (${sk.linkedAttr})</option>`).join('')}</select>`
              :`<div class="flex-1 min-w-0 text-[11px] t-mut italic px-2 py-1">Keine Fertigkeiten im Tab 2 vorhanden.</div>`)
            :`<input id="inpPrepAction" data-prep-draft="action" type="text" value="${esc(actVal)}" placeholder="Angesagte Aktion (optional)..." class="inp flex-1 min-w-0 py-1.5 px-2 text-xs font-bold"/>`}
        <label class="flex items-center gap-1 text-[11px] font-bold shrink-0">V<input id="inpPrepN" data-prep-draft="n" type="number" min="0" max="10" value="${Math.max(0,Math.min(10,toInt(UI.prepDraftN,2)))}" class="inp w-12 text-center font-black py-1 text-xs" data-tip="Vorteile dieser Vorbereitung. Standard 2."></label>
        <button type="button" data-action="prep-add" ${(kind==='skill'&&!sortedSkills.length)?'disabled':''} data-tip="Vorbereitung mit der eingetragenen Vorteilzahl aktivieren" class="btn btn-pri py-1.5 px-2.5 text-xs font-black shrink-0">+ Setzen</button>
      </div>
      ${hasAct
        ?`<div class="space-y-1.5">
            ${list.map(p=>{
              const lbl=formatPreparationLabel(p);
              const icon=p.kind==='attr'?'⚡':p.kind==='skill'?'🎯':'🎬';
              return `<div class="subcard p-2 flex items-center justify-between gap-2 border border-cyan-400/45 bg-cyan-500/10 min-w-0">
                <div class="flex items-center gap-1.5 min-w-0 flex-1">
                  <input data-prep-n="${esc(p.id)}" type="number" min="0" max="10" value="${Math.max(0,toInt(p.n,2))}" class="inp w-12 text-center font-black py-1 text-xs shrink-0" data-tip="Vorteile überschreiben">
                  <span class="text-xs font-extrabold truncate min-w-0" data-tip="${esc(lbl)}">${icon} ${esc(lbl)}</span>
                </div>
                <button type="button" data-action="prep-remove" data-id="${esc(p.id)}" aria-label="Vorbereitung entfernen" data-tip="Vorbereitung verbrauchen / entfernen" class="btn btn-err w-7 h-7 p-0 text-xs font-black shrink-0">✕</button>
              </div>`;
            }).join('')}
          </div>`
        :`<div class="subcard p-2.5 text-[11px] t-mut leading-relaxed">Standard sind <strong class="text-cyan-300">2 Vorteile</strong>. Die Zahl lässt sich pro Eintrag überschreiben. Pro Test zählt höchstens eine Vorbereitung.</div>`}
    </div>`:''}
  </section>`;
}
export function renderInspirationSection(){
  const stacks=Math.max(0,toInt(S.inspiration,0)), isAct=Boolean(S.inspirationActive), isCol=isTab1SecCollapsed('insp');
  return `<section id="inspirationSec" class="card t1-card space-y-3 border-2 ${isAct?'border-amber-400 bg-amber-500/10 ring-1 ring-amber-400/30':'bdr-acc'}">
    <div class="flex flex-wrap items-center justify-between gap-2 ${isCol?'':'border-b bdr-line pb-2.5'}">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <button type="button" data-action="toggle-t1-sec" data-sec="insp" aria-expanded="${!isCol}" data-tip="${isCol?'Inspiration ausklappen':'Inspiration einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${isCol?'▸':'▾'}</button>
        <button type="button" data-action="toggle-t1-sec" data-sec="insp" class="t1-hdr-title">
          <h3 class="text-sm sm:text-base font-extrabold text-amber-400 cursor-pointer" data-tip="Inspiration: Du kannst direkt vor einem Test entscheiden, 1 Stapel Inspiration zu verbrauchen, um +1 Vorteil auf den Test zu erhalten. Pro Wurf kann nur 1 Stapel Inspiration verbraucht werden.">✨ Inspiration</h3>
        </button>
        <span id="inspBadgeCnt" class="pill cursor-default text-[11px] py-0.5 px-2 tabular ${stacks>0?'border-amber-400/60 bg-amber-500/15 text-amber-300':''}">${stacks} Stapel</span>
        ${isAct?`<span class="px-2 py-0.5 rounded-lg bg-amber-500 text-slate-950 font-black text-[11px] tabular animate-pulse">✨ Aktiv (+1V)</span>`:''}
      </div>
      ${isCol&&stacks>0&&!isAct?`<div class="flex items-center gap-1.5 shrink-0"><button type="button" data-action="use-inspiration" data-tip="1 Inspirations-Stapel für +1 Vorteil einsetzen" class="btn btn-pri py-1 px-2 text-xs font-black">✨ Einsetzen</button></div>`:''}
    </div>
    ${!isCol?`<div class="subcard p-3 flex items-center justify-between gap-2 tabular">
      <span class="text-xs font-extrabold t-mut">Inspirations-Stapel:</span>
      <div class="flex items-center gap-1.5">
        <button type="button" data-action="insp-step" data-d="-1" ${stacks<=0?'disabled':''} class="btn btn-err w-10 h-10 sm:w-8 sm:h-8 text-sm font-black shrink-0">−</button>
        <input id="inp_inspiration" data-insp-inp="1" type="text" inputmode="numeric" value="${stacks}" class="inp w-16 sm:w-14 text-center text-base font-black text-amber-400"/>
        <button type="button" data-action="insp-step" data-d="1" class="btn btn-ok w-10 h-10 sm:w-8 sm:h-8 text-sm font-black shrink-0">+</button>
      </div>
    </div>
    ${isAct?`<div class="p-2.5 rounded-xl border border-amber-400/70 bg-amber-500/20 space-y-2 text-xs">
      <div class="font-extrabold text-amber-300 flex items-center justify-between gap-1">
        <span>✨ Inspiration aktiv (+1 Vorteil)</span>
        <button type="button" data-action="cancel-inspiration" data-tip="Aktivierung abbrechen und 1 Stapel zurücklegen" class="text-[10px] font-bold text-amber-200 hover:underline">↺ Zurücklegen</button>
      </div>
      <div class="text-[11px] text-amber-100/90">Für deinen nächsten Wurf im Würfelassistenten vorgemerkt (setzt sich nach dem Wurf automatisch zurück).</div>
    </div>`:''}
    <button type="button" data-action="use-inspiration" ${stacks<=0||isAct?'disabled':''} data-tip="Verbraucht 1 Inspirations-Stapel und aktiviert automatisch +1 Vorteil für deinen nächsten Test im Würfelassistenten." class="btn w-full py-2 px-3 text-xs font-black ${isAct?'bg-amber-500 text-slate-950 border-amber-400':'btn-pri'}">✨ Inspiration einsetzen (1 Stapel verbrauchen)</button>`:''}
  </section>`;
}
export function renderReservationsSection(){
  const M=calcActiveMods(), R=getReservedTotals(), entries=R.entries||[], isCol=isTab1SecCollapsed('res');
  const hasAct=entries.length>0;
  const resOrder=['lp','mlp','ap','map','cres',...(S.extraSecList||[]).map(x=>'ex_'+x.id)];
  const sumKeys=[...new Set([...resOrder,...Object.keys(R.byRes||{})])].filter(k=>(R.byRes?.[k]||0)>0);
  return `<section id="reservationsSec" class="card t1-card space-y-3 border-2 ${hasAct?'border-amber-400/80 bg-amber-500/10':'bdr-acc'}">
    <div class="flex flex-wrap items-center justify-between gap-2 ${isCol?'':'border-b bdr-line pb-2.5'}">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <button type="button" data-action="toggle-t1-sec" data-sec="res" aria-expanded="${!isCol}" data-tip="${isCol?'Reservierungen ausklappen':'Reservierungen einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${isCol?'▸':'▾'}</button>
        <button type="button" data-action="toggle-t1-sec" data-sec="res" class="t1-hdr-title">
          <h3 class="text-sm sm:text-base font-extrabold text-amber-400 cursor-pointer" data-tip="Dauerhaft gebundene Ressourcen durch reservierte Kräfte &amp; Augmente. Reservierte Punkte senken das verfügbare Maximum für Pause, Erholsame Rast und Stepper.">🔒 Reservierungen</h3>
        </button>
        <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular ${hasAct?'border-amber-400/60 bg-amber-500/15 text-amber-300':''}">${entries.length} aktiv</span>
        ${isCol&&hasAct?sumKeys.map(k=>{const amt=R.byRes[k]||0,col=getSecCol(k)||'#f59e0b';return `<span class="px-1.5 py-0.5 rounded-md border border-amber-400/50 bg-amber-500/15 text-[11px] font-black tabular" style="color:${esc(col)}">−${amt} ${esc(getResLabel(k))}</span>`;}).join(''):''}
      </div>
    </div>
    ${!isCol?(!hasAct
      ?`<div class="subcard p-3 text-xs t-mut leading-relaxed">Kräfte &amp; Augmente können im Tab „3. Kräfte &amp; Augmente“ über <strong class="text-amber-300">„🔒 Reservieren“</strong> Ressourcen dauerhaft binden.</div>`
      :`<div class="flex flex-wrap items-center gap-1.5 tabular">
          ${sumKeys.map(k=>{
            const amt=R.byRes[k]||0, cap=getEffectivePoolCap(k,M), col=getSecCol(k)||'#f59e0b';
            return `<span data-tip="${esc(`${getResLabel(k)}: −${amt} reserviert → Frei max. ${cap.effMax} von ${cap.fullMax}`)}" class="px-2 py-0.5 rounded-lg border border-amber-400/50 bg-amber-500/15 text-xs font-black cursor-help inline-flex items-center gap-1" style="color:${esc(col)}"><span>−${amt} ${esc(getResLabel(k))}</span><span class="text-[10px] t-mut font-bold">(${cap.effMax}/${cap.fullMax})</span></span>`;
          }).join('')}
        </div>
        <div class="space-y-2">
          ${entries.map(e=>{
            const kindLbl=e.kind==='augment'?'Augment':'Kraft';
            const costTxt=e.costs.map(c=>`−${c.amt} ${getResLabel(c.res)}`).join(' • ');
            return `<div class="subcard p-2.5 flex items-center justify-between gap-2 border border-amber-500/35 min-w-0">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span class="font-extrabold text-xs truncate" ${e.color?`style="color:${esc(e.color)}"`:''}>${esc(e.name)}</span>
                  <span class="px-1.5 py-0.2 rounded text-[10px] font-bold border ${e.kind==='augment'?'border-amber-500/40 bg-amber-500/15 text-amber-300':'bdr-acc bg-acc-soft text-acc'} shrink-0">${kindLbl}</span>
                </div>
                <div class="text-[11px] font-bold text-amber-300 tabular mt-0.5">${esc(costTxt)}</div>
              </div>
              <button type="button" data-action="toggle-reserve-pw" data-kind="${esc(e.kind)}" data-id="${esc(e.id)}" data-tip="Reservierung aufheben" class="btn py-1 px-2 text-[11px] border-amber-400/60 bg-amber-500/15 text-amber-200 hover:border-amber-300 shrink-0 font-extrabold">🔓 Aufheben</button>
            </div>`;
          }).join('')}
        </div>
        <p class="text-[11px] t-mut italic leading-snug pt-0.5">Aufheben gibt das Maximum wieder frei, stellt verbrauchte Punkte nicht wieder her.</p>`):''}
  </section>`;
}
export function renderExtendedStatusEffectCard(def){
  const v=getStatusEffValues(def.k);
  const ac=def.accent||S.attrColors?.[def.group]||'#818cf8';
  const on=v.active;
  const timerFx=on?getStatusActiveTimer(def.k):null;
  const isStackable=def.stackable!==false;
  const hasAdv=Array.isArray(def.attrs)&&def.attrs.length>0&&toInt(def.baseAdv,0)>0;
  const advSummary=hasAdv?`+${v.effAdv} ${def.isPos?(v.effAdv===1?'Vorteil':'Vorteile'):(v.effAdv===1?'Nachteil':'Nachteile')} (${def.attrs.join('/')})`:(def.summaryBadge||'');
  const bdrCls=on?'border-rose-500/70 bg-rose-500/10 ring-1 ring-rose-400/30':'bdr-line opacity-90 hover:opacity-100';
  return `<div id="stCard_${def.k}" class="subcard p-2.5 sm:p-3 flex flex-col justify-between gap-2 border transition-all min-w-0 ${bdrCls}" style="border-left:4px solid ${esc(ac)}">
    <div class="space-y-2 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <button type="button" data-action="toggle-status-eff" data-key="${def.k}" data-tip="${esc(def.desc+'\nKlicken zum '+(on?'Deaktivieren':'Aktivieren'))}" class="btn py-1.5 sm:py-1 px-2.5 text-xs font-black shrink-0 min-h-[36px] sm:min-h-0 ${on?'bg-rose-600 text-white border-rose-500':''}">
            <span>${on?'☑':'☐'}</span>
            ${renderSystemIconHtml('status_' + def.k, 'w-4 h-4')}
            <span>${esc(def.name)}</span>
            ${isStackable&&on&&v.stacks>1?`<span class="px-1.5 py-0.2 rounded bg-black/30 text-[10px] tabular">${v.stacks}×</span>`:''}
          </button>
          ${timerFx?`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-sky-400/60 bg-sky-500/20 text-sky-200 text-[10px] font-black tabular shrink-0" data-tip="${esc(`Laufzeit via ${timerFx.name}: ${fxLeftLabel(timerFx)}`)}">⏱ ${esc(fxLeftLabel(timerFx))}<button type="button" data-action="detach-status-timer" data-key="${def.k}" data-tip="Timer lösen &amp; Status manuell behalten (Initiative ändert ihn nicht mehr)" class="ml-0.5 hover:text-amber-300 cursor-pointer">📌</button></span>`:''}
        </div>
        ${(def.attrs&&def.attrs.length)?`<div class="flex items-center gap-1 shrink-0">${def.attrs.map(ak=>`<span class="px-1.5 py-0.5 rounded text-[10px] font-black border" style="color:${esc(ac)};border-color:color-mix(in srgb,${esc(ac)} 45%,transparent);background:color-mix(in srgb,${esc(ac)} 14%,transparent)">${ak}</span>`).join('')}</div>`:''}
      </div>
      ${advSummary?`<div><span id="stSumBadge_${def.k}" class="inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-extrabold max-w-full break-words whitespace-normal leading-snug ${on?'bg-rose-500/20 text-rose-200 border-rose-500/45':'bg-black/20 bdr-line t-mut'}">${esc(advSummary)}</span></div>`:''}
      <p class="text-[11px] leading-relaxed t-mut break-words">${esc(def.desc)}</p>
    </div>
    ${isStackable?`<div class="flex items-center gap-1 flex-wrap pt-1.5 border-t border-white/10 text-[11px] tabular min-w-0">
      <span class="font-bold t-mut mr-0.5" data-tip="Anzahl der Stapel für ${esc(def.name)}">Stapel:</span>
      <button type="button" data-action="step-status-stack" data-key="${def.k}" data-d="-1" ${v.stacks<=1?'disabled':''} class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">−</button>
      ${[1,2,3].map(n=>`<button type="button" data-action="set-status-stack" data-key="${def.k}" data-val="${n}" class="btn min-h-[32px] sm:min-h-0 py-1 sm:py-0.5 px-2 sm:px-1.5 text-[11px] font-black ${v.stacks===n?(on?'btn-pri':'bdr-acc bg-acc-soft text-acc'):'opacity-75'}">${n}×</button>`).join('')}
      <button type="button" data-action="step-status-stack" data-key="${def.k}" data-d="1" class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">+</button>
      <input id="stStackInp_${def.k}" data-st-stacks="${def.k}" type="text" inputmode="numeric" value="${v.stacks}" data-tip="Stapel-Anzahl direkt eingeben" class="inp w-14 md:w-10 text-center font-black !py-1 md:!py-0.5 !px-1 text-[11px]"/>
    </div>`:''}
    ${hasAdv?`<div class="flex flex-wrap items-center justify-end gap-2 pt-1.5 border-t border-white/10 text-[11px] tabular">
      <label class="inline-flex items-center gap-1" data-tip="Manueller Overwrite für Nachteile auf ${def.attrs.join(', ')} (Standard: +${v.autoAdv})">
        <span class="font-bold text-rose-400">Nacht.:</span>
        <input id="stAdvOvr_${def.k}" data-st-ovr="${def.k}:adv" type="text" inputmode="numeric" value="+${v.effAdv}" class="inp w-16 md:w-12 text-center font-black !py-1 md:!py-0.5 !px-1 text-[11px] ${v.hasAdvOvr?'!border-amber-400 text-amber-300':'text-rose-300'}"/>
        <button type="button" id="stAdvRst_${def.k}" data-action="reset-status-ovr" data-key="${def.k}" data-field="adv" data-tip="Manueller Overwrite aktiv – Klicken für Standard (+${v.autoAdv})" class="text-[10px] font-black text-amber-400 hover:underline ${v.hasAdvOvr?'':'hidden'}">(+${v.autoAdv})</button>
      </label>
    </div>`:''}
  </div>`;
}
export function fmtCustomStatusModuleSummary(mod){
  if(!mod||!mod.type) return '';
  if(mod.type==='stat') return `📊 ${mod.target}: ${mod.signChoice?'±'+String(mod.val||'0').replace(/^[+-]/,''):mod.val}${mod.perStack?' /Stapel':''}`;
  if(mod.type==='roll_mod'){
    const kLbl=mod.kind==='adv'?'Vorteil(e)':mod.kind==='dis'?'Nachteil(e)':mod.kind==='ignore_dis'?'Nachteil ign.':mod.kind==='th'?'Schwelle':'Wurf-Mod';
    const aks=Array.isArray(mod.attrKeys)&&mod.attrKeys.length?mod.attrKeys:(mod.attrKey?[mod.attrKey]:[]);
    const scLbl=mod.scope==='hit'?'Treffer':mod.scope==='defense'?'Abwehr':mod.scope==='attr'?(aks.join('/')||'Attr'):mod.scope==='skill'?(mod.skillName||'Fert.'):'Alle';
    const sitTxt=mod.situational?` [Situativ${mod.sitLabel?`: ${mod.sitLabel}`:''}]`:'';
    return `🎲 ${mod.kind==='th'||mod.kind==='rollmod'?fmtSign(toInt(mod.val,0)):`+${Math.abs(toInt(mod.val,1))}`} ${kLbl}${mod.perStack?' /Stapel':''} (${scLbl})${sitTxt}`;
  }
  if(mod.type==='roll_twice') return `⚖️ 2× W100 (${mod.pick==='highest'?'Höherer':'Niedrigerer'} zählt)`;
  if(mod.type==='damage_mod'){
    const dirLbl=mod.dir==='incoming'?'Erlittener':'Verursachter';
    const pLbl=mod.pool==='all'?'Schaden':mod.pool.toUpperCase();
    return `💥 ${dirLbl} ${pLbl} ${fmtSign(toInt(mod.val,0))}${mod.perStack!==false?' /Stapel':''}${mod.dmgTypes?` (${mod.dmgTypes})`:''}`;
  }
  if(mod.type==='trigger'){
    const evMap={turnStart:'Zugbeginn',turnEnd:'Zugende',phaseStart:'Phasenbeginn',phaseEnd:'Phasenende',pause:'Pause',rest:'Rast',attack:'Angriff',damaged:'Schaden',expire:'Ablauf'};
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
  const ac=def.color||(def.polarity==='pos'?'#34d399':def.polarity==='neutral'?'#38bdf8':'#fb7185');
  const timerFx=on?getStatusActiveTimer(def.k):null;
  const isStackable=def.stackable!==false;
  const maxSt=def.maxStacksExpr?evalCustomStatusMaxStacks(def,M,S):null;
  const polCls=def.polarity==='pos'?'border-emerald-500/70 bg-emerald-500/10 ring-1 ring-emerald-400/25':def.polarity==='neutral'?'border-sky-500/70 bg-sky-500/10 ring-1 ring-sky-400/25':'border-rose-500/70 bg-rose-500/10 ring-1 ring-rose-400/25';
  const btnOnCls=def.polarity==='pos'?'btn-ok':def.polarity==='neutral'?'bg-sky-600 text-white border-sky-400':'bg-rose-600 text-white border-rose-500';
  const polTag=def.polarity==='pos'?'Positiv':def.polarity==='neutral'?'Neutral':'Negativ';
  const mods=Array.isArray(def.modules)?def.modules:[];
  const soMod=mods.find(m=>m&&m.type==='shake_off')||null;
  const trigMods=mods.filter(m=>m&&m.type==='trigger'&&m.action!=='reminder');
  const signMod=mods.find(m=>m&&m.type==='stat'&&m.signChoice)||null;
  const decayLbl=def.stackDecayMode==='decay_one'?'−1 Stapel/Ablauf':def.stackDecayMode==='independent'?'Getrennte Stapel':'Neuster Stapel verlängert alle';
  return `<div id="stCard_${esc(def.k)}" class="subcard p-2.5 sm:p-3 flex flex-col justify-between gap-2 border transition-all min-w-0 ${on?polCls:'bdr-line opacity-95 hover:opacity-100'}" style="border-left:4px solid ${esc(ac)}">
    <div class="space-y-2 min-w-0">
      <div class="flex flex-wrap items-start justify-between gap-1.5 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
          <button type="button" data-action="toggle-status-eff" data-key="${esc(def.k)}" data-tip="${esc((def.desc||def.name)+'\nKlicken zum '+(on?'Deaktivieren':'Aktivieren'))}" class="btn py-1.5 sm:py-1 px-2.5 text-xs font-black shrink-0 min-h-[36px] sm:min-h-0 ${on?btnOnCls:''}">
            <span>${on?'☑':'☐'}</span>
            <span>${esc(def.icon||'✨')}</span>
            <span>${esc(def.name)}</span>
            ${isStackable&&on?`<span class="px-1.5 py-0.2 rounded bg-black/30 text-[10px] tabular">${v.stacks}${maxSt!==null?`/${maxSt}`:'×'}</span>`:''}
          </button>
          ${timerFx?`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-sky-400/60 bg-sky-500/20 text-sky-200 text-[10px] font-black tabular shrink-0" data-tip="${esc(`Laufzeit via ${timerFx.name}: ${fxLeftLabel(timerFx)}`)}">⏱ ${esc(fxLeftLabel(timerFx))}<button type="button" data-action="detach-status-timer" data-key="${esc(def.k)}" data-tip="Timer lösen &amp; Status manuell behalten (Initiative ändert ihn nicht mehr)" class="ml-0.5 hover:text-amber-300 cursor-pointer">📌</button></span>`:''}
          <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${def.polarity==='pos'?'border-emerald-400/45 bg-emerald-500/15 text-emerald-300':def.polarity==='neutral'?'border-sky-400/45 bg-sky-500/15 text-sky-300':'border-rose-400/45 bg-rose-500/15 text-rose-300'}">${polTag}</span>
          ${def.isResource?`<span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold border border-cyan-400/50 bg-cyan-500/15 text-cyan-200" data-tip="Als Kraft-Ressource nutzbar (z. B. bei den Kosten einer Kraft/eines Augments auswählbar)">🌀 Ressource</span>`:''}
          ${paused?`<span class="px-1.5 py-0.5 rounded text-[10px] font-black border border-amber-400/60 bg-amber-500/20 text-amber-200">⏸ Regeln pausiert</span>`:''}
        </div>
        <div class="inline-flex items-center gap-1 shrink-0">
          ${mods.length?`<button type="button" data-action="toggle-cust-st-pause" data-key="${esc(def.k)}" data-tip="${paused?'Systemische Bausteine wieder aktivieren':'Systemische Bausteine pausieren (Status bleibt rein visuell/manuell)'}" class="btn w-7 h-7 p-0 text-[11px] ${paused?'border-amber-400 bg-amber-500/20 text-amber-200':'opacity-80 hover:opacity-100'}">${paused?'▶':'⏸'}</button>`:''}
          <button type="button" data-action="move-cust-st" data-key="${esc(def.k)}" data-dir="-1" ${idx<=0?'disabled':''} data-tip="Nach oben sortieren" class="btn w-7 h-7 p-0 text-[11px]">↑</button>
          <button type="button" data-action="move-cust-st" data-key="${esc(def.k)}" data-dir="1" ${idx>=total-1?'disabled':''} data-tip="Nach unten sortieren" class="btn w-7 h-7 p-0 text-[11px]">↓</button>
          <button type="button" data-action="open-cust-st-editor" data-key="${esc(def.k)}" data-tip="Statuseffekt &amp; Bausteine bearbeiten" class="btn w-7 h-7 p-0 text-[11px]">✏️</button>
          <button type="button" data-action="dup-cust-st" data-key="${esc(def.k)}" data-tip="Duplizieren" class="btn w-7 h-7 p-0 text-[11px]">📄</button>
          <button type="button" data-action="del-cust-st" data-key="${esc(def.k)}" data-tip="Löschen" class="btn w-7 h-7 p-0 text-[11px] hover:text-rose-400">🗑️</button>
        </div>
      </div>
      ${def.desc?`<p class="text-[11px] leading-relaxed t-mut break-words">${esc(def.desc)}</p>`:''}
      ${mods.length?`<div class="flex flex-wrap gap-1 ${paused?'opacity-50 line-through':''}">${mods.map(m=>{const txt=fmtCustomStatusModuleSummary(m);return txt?`<span class="px-1.5 py-0.5 rounded-md border bdr-line bg-black/25 text-[10px] font-bold break-words">${esc(txt)}</span>`:'';}).join('')}</div>`:`<div class="text-[10px] t-mut italic">Reine Textbeschreibung (keine automatischen Bausteine).</div>`}
      ${(isStackable&&def.maxStacksExpr)?`<div class="text-[10px] font-bold text-cyan-300 tabular">Max. Stapel: <strong>${maxSt!==null?maxSt:'—'}</strong> <span class="t-mut font-normal">(${esc(def.maxStacksExpr)} • ${decayLbl})</span></div>`:''}
    </div>
    ${(isStackable||signMod)?`<div class="flex items-center gap-1 flex-wrap pt-1.5 border-t border-white/10 text-[11px] tabular min-w-0">
      ${isStackable?`<span class="font-bold t-mut mr-0.5">Stapel:</span>
      <button type="button" data-action="step-status-stack" data-key="${esc(def.k)}" data-d="-1" ${v.stacks<=1?'disabled':''} class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">−</button>
      ${[1,2,3].map(n=>`<button type="button" data-action="set-status-stack" data-key="${esc(def.k)}" data-val="${n}" class="btn min-h-[32px] sm:min-h-0 py-1 sm:py-0.5 px-2 sm:px-1.5 text-[11px] font-black ${v.stacks===n?(on?'btn-pri':'bdr-acc bg-acc-soft text-acc'):'opacity-75'}">${n}×</button>`).join('')}
      <button type="button" data-action="step-status-stack" data-key="${esc(def.k)}" data-d="1" class="btn w-8 h-8 sm:w-6 sm:h-6 p-0 text-xs">+</button>
      <input id="stStackInp_${esc(def.k)}" data-st-stacks="${esc(def.k)}" type="text" inputmode="numeric" value="${v.stacks}" data-tip="Stapel direkt eingeben (manuell auch über Limit hinaus überschreibbar)" class="inp w-14 md:w-10 text-center font-black !py-1 md:!py-0.5 !px-1 text-[11px]"/>`:''}
      ${signMod?`<div class="inline-flex items-center gap-1 ml-auto"><button type="button" data-action="set-status-inidir" data-key="${esc(def.k)}" data-dir="1" class="btn py-0.5 px-2 text-[10px] font-black ${v.iniDir>0?'bg-amber-500 text-slate-950 border-amber-400':'opacity-75'}">+${esc(String(signMod.val||'').replace(/^[+-]/,''))} ${esc(signMod.target)}</button><button type="button" data-action="set-status-inidir" data-key="${esc(def.k)}" data-dir="-1" class="btn py-0.5 px-2 text-[10px] font-black ${v.iniDir<0?'bg-amber-500 text-slate-950 border-amber-400':'opacity-75'}">−${esc(String(signMod.val||'').replace(/^[+-]/,''))} ${esc(signMod.target)}</button></div>`:''}
    </div>`:''}
    ${(on&&!paused&&trigMods.length)?`<div class="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-white/10 text-[11px]">
      <span class="text-[10px] t-mut">Trigger manuell ausführen (auch ohne Initiative):</span>
      <button type="button" data-action="run-cust-st-triggers" data-key="${esc(def.k)}" class="btn py-1 px-2.5 text-[11px] font-black border-amber-400/55 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25">▶ Jetzt auslösen</button>
    </div>`:''}
    ${soMod?`<div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-[11px] tabular">
      <button type="button" data-action="roll-cust-st-shakeoff" data-key="${esc(def.k)}" class="btn btn-pri py-1 px-2.5 text-[11px] font-black">🎲 Abschütteln (${esc(soMod.attrKey||'WK')} vs. ${toInt(soMod.diff,50)}${v.failCount*toInt(soMod.advPerFail,1)>0?` • +${v.failCount*toInt(soMod.advPerFail,1)}V`:''})</button>
      <div class="inline-flex items-center gap-1">
        <span class="text-[10px] font-bold t-mut">Fehlversuche:</span>
        <button type="button" data-action="step-cust-st-fail" data-key="${esc(def.k)}" data-d="-1" ${v.failCount<=0?'disabled':''} class="btn w-6 h-6 p-0 text-[10px] font-black">−</button>
        <span class="min-w-[1.25rem] text-center font-black text-amber-300">${v.failCount}</span>
        <button type="button" data-action="step-cust-st-fail" data-key="${esc(def.k)}" data-d="1" class="btn w-6 h-6 p-0 text-[10px] font-black">+</button>
      </div>
    </div>`:''}
  </div>`;
}
export function renderStatusEffectsSection(){
  const M=calcActiveMods();
  const baseList=STATUS_DEFS.filter(d=>!d.extended);
  const extList=STATUS_DEFS.filter(d=>d.extended);
  const customList=Array.isArray(S.customStatusDefs)?S.customStatusDefs:[];
  const posList=baseList.filter(d=>d.isPos), negList=baseList.filter(d=>!d.isPos);
  const allDefs=[...STATUS_DEFS,...customList];
  const actList=allDefs.map(d=>getStatusEffValues(d.k)).filter(v=>v.active);
  const extActCnt=extList.filter(d=>Boolean(S.statusEffects?.[d.k]?.active)).length + customList.filter(d=>Boolean(S.statusEffects?.[d.k]?.active)).length;
  const isCol=isTab1SecCollapsed('status');
  const extOpen=Boolean(UI.statusExtOpen);
  const iniManual=S.iniAutoMode==='manual';
  const inspStacks=Math.max(0,toInt(S.inspiration,0)), inspAct=Boolean(S.inspirationActive);
  const inspMiniChip=inspAct
    ?`<span class="tag !border-amber-400 !bg-amber-500/25 !text-amber-200 animate-pulse tabular">✨ Insp. aktiv (+1V)${inspStacks>0?` • ${inspStacks}×`:''}</span>`
    :(inspStacks>0?`<span id="t1StatusInspChip" class="tag !border-amber-400/50 !bg-amber-500/15 !text-amber-300 tabular">✨ Insp. ${inspStacks}×</span>`:'');
  const fmtActiveChip=(v)=>{
    if(v.def.isCustom){
      const stackTxt=(v.def.stackable!==false&&v.stacks>1)?` ${v.stacks}×`:'';
      const chipCls=v.def.polarity==='pos'?'!border-emerald-500/50 !bg-emerald-500/15 !text-emerald-300':v.def.polarity==='neutral'?'!border-sky-500/50 !bg-sky-500/15 !text-sky-300':'!border-rose-500/50 !bg-rose-500/15 !text-rose-300';
      const tip=`${v.def.name}${stackTxt}${v.rulesPaused?' [Regeln pausiert]':''}: ${v.def.desc||'Benutzerdefinierter Statuseffekt'}\nKlicken zum Deaktivieren`;
      return `<button type="button" data-action="toggle-status-eff" data-key="${esc(v.def.k)}" data-tip="${esc(tip)}" class="tag inline-flex items-center gap-1 ${chipCls} tabular cursor-pointer"><span>${esc(v.def.icon||'✨')}</span><span>${esc(v.def.name)}${stackTxt}${v.rulesPaused?' ⏸':''} ✕</span></button>`;
    }
    if(v.def.extended){
      const hasAdv=Array.isArray(v.def.attrs)&&v.def.attrs.length>0&&v.effAdv>0;
      const detail=hasAdv?`+${v.effAdv}N (${v.def.attrs.join('/')})`:(v.def.summaryBadge||'');
      const stackTxt=(v.def.stackable!==false&&v.stacks>1)?` ${v.stacks}×`:'';
      const tip=`${v.def.name}${stackTxt}: ${v.def.desc}\nKlicken zum Deaktivieren`;
      return `<button type="button" data-action="toggle-status-eff" data-key="${v.def.k}" data-tip="${esc(tip)}" class="tag inline-flex items-center gap-1 !border-rose-500/50 !bg-rose-500/15 !text-rose-300 tabular cursor-pointer">${renderSystemIconHtml('status_' + v.def.k, 'w-3.5 h-3.5')}<span>${esc(v.def.name)}${stackTxt}${(!isCol&&detail)?`: ${esc(detail)}`:''} ✕</span></button>`;
    }
    return `<button type="button" data-action="toggle-status-eff" data-key="${v.def.k}" data-tip="${esc(v.def.name+' ('+v.stacks+'×): '+fmtSign(v.effStat)+' '+v.def.statLbl+', +'+v.effAdv+' '+(v.def.isPos?'Vort.':'Nacht.')+' auf '+v.def.attrs.join('/')+'\nKlicken zum Deaktivieren')}" class="tag inline-flex items-center gap-1 ${v.def.isPos?'!border-emerald-500/50 !bg-emerald-500/15 !text-emerald-300':'!border-rose-500/50 !bg-rose-500/15 !text-rose-300'} tabular cursor-pointer">${renderSystemIconHtml('status_' + v.def.k, 'w-3.5 h-3.5')}<span>${esc(v.def.name)}${v.stacks>1?` ${v.stacks}×`:''}${isCol?'':`: ${fmtSign(v.effStat)} ${v.def.statKey==='lp'?'LP':v.def.statKey==='mlp'?'mLP':v.def.statKey==='bst'?'BSt':'Ini'} | +${v.effAdv}${v.def.isPos?'V':'N'} (${v.def.attrs.join('/')})`} ✕</span></button>`;
  };
  return `<section id="statusEffectsSec" class="card t1-card space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2 ${isCol?'':'border-b bdr-line pb-2.5'}">
      <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
        <button type="button" data-action="toggle-status-sec" aria-expanded="${!isCol}" data-tip="${isCol?'Statuseffekte ausklappen':'Statuseffekte einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${isCol?'▸':'▾'}</button>
        <button type="button" data-action="toggle-status-sec" class="t1-hdr-title">
          <h3 class="text-sm sm:text-base font-extrabold cursor-pointer" data-tip="Positive & negative Standard-Statuseffekte.\n• Stapel-Stufe (1×, 2×, 3×...) skaliert LP/mLP/BSt/Ini und Vor-/Nachteile automatisch.\n• Werte sind jederzeit manuell überschreibbar.\n• Manuell geklickte Statuseffekte werden niemals automatisch von der Initiative verändert.">⚡ Statuseffekte</h3>
        </button>
        <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular ${actList.length?'bdr-acc bg-acc-soft text-acc':''}">${actList.length} aktiv</span>
        ${actList.map(fmtActiveChip).join('')}
        ${inspMiniChip}
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        <button type="button" data-action="toggle-ini-automode" data-tip="${iniManual?'Komplett manueller Modus aktiv: Die Initiative verändert NICHTS automatisch am Charakterbogen (keine Timer, keine Phasenwechsel, keine Trigger). Anklicken für Standard-Modus.':'Standard-Modus aktiv: Die Initiative zählt NUR Effekte herunter, die über „Einsetzen“ oder Würfeln einer konfigurierten Kraft/Waffe ausgelöst wurden. Manuell geklickte Statuseffekte bleiben immer unberührt. Anklicken für komplett manuelles Tracking.'}" class="btn py-1 px-2 text-[11px] font-extrabold ${iniManual?'border-amber-400/70 bg-amber-500/20 text-amber-200':'opacity-85 hover:opacity-100'}">${iniManual?'✋ Ini: Manuell':'⚡ Ini: Nur Einsatz/Wurf'}</button>
        <button type="button" data-action="toggle-status-ext" aria-expanded="${extOpen}" data-tip="${extOpen?'Fenster für erweiterte Statuseffekte zuklappen':'Eigenes Fenster für erweiterte &amp; benutzerdefinierte Statuseffekte (Beta) öffnen'}" class="btn py-1 px-2.5 text-xs font-extrabold ${extOpen?'btn-pri':(extActCnt?'border-indigo-400/65 bg-indigo-500/15 text-indigo-200':'')}"><span>${extOpen?'▾':'▸'}</span><span>Erweitert</span>${extActCnt?`<span class="px-1.5 py-0 rounded bg-rose-500/30 text-rose-200 text-[10px] font-black tabular">${extActCnt}</span>`:''}</button>
        ${actList.length?`<button type="button" data-action="reset-all-status" data-tip="Alle aktiven Statuseffekte deaktivieren" class="btn btn-err py-1 px-2 sm:px-2.5 text-xs">↺ <span class="hidden sm:inline">Alle deaktivieren</span></button>`:''}
      </div>
    </div>
    ${!isCol?`<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="space-y-2.5">
        <div class="flex items-center justify-between px-1">
          <span class="text-xs font-extrabold text-emerald-400 uppercase tracking-wider">✨ Positive Statuseffekte</span>
          <span class="text-[11px] t-mut">Vorteile &amp; Bonus-Werte</span>
        </div>
        ${posList.map(d=>renderStatusEffectCard(d)).join('')}
      </div>
      <div class="space-y-2.5">
        <div class="flex items-center justify-between px-1">
          <span class="text-xs font-extrabold text-rose-400 uppercase tracking-wider">💀 Negative Statuseffekte</span>
          <span class="text-[11px] t-mut">Nachteile &amp; Abzüge</span>
        </div>
        ${negList.map(d=>renderStatusEffectCard(d)).join('')}
      </div>
    </div>`:''}
  </section>${extOpen?`
  <section id="statusEffectsExtSec" class="card t1-card space-y-4 border border-indigo-400/45 shadow-lg">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b bdr-line pb-2">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <button type="button" data-action="toggle-status-ext" aria-expanded="true" data-tip="Erweiterte Statuseffekte einklappen" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">▾</button>
        <h3 class="text-sm sm:text-base font-extrabold text-indigo-300">🧩 Erweiterte Statuseffekte</h3>
        <span class="pill cursor-default text-[11px] py-0.5 px-2 tabular ${extActCnt?'border-rose-400/60 bg-rose-500/15 text-rose-200':''}">${extActCnt} aktiv</span>
      </div>
      <button type="button" data-action="toggle-status-ext" aria-label="Erweiterte Statuseffekte schließen" class="btn py-1 px-2.5 text-xs shrink-0">✕ Einklappen</button>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
      ${extList.map(d=>renderExtendedStatusEffectCard(d)).join('')}
    </div>
    <div class="pt-3 border-t border-indigo-400/35 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <h4 class="text-xs sm:text-sm font-black text-amber-300">🧪 Benutzerdefinierte Statuseffekte</h4>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border border-amber-400/75 bg-amber-500/20 text-amber-200">BETA</span>
          <span class="pill cursor-default text-[10px] py-0.5 px-2 tabular">${customList.length} erstellt</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-action="open-cust-st-editor" data-key="" class="btn btn-pri py-1 px-2.5 text-xs font-black">+ Neuer Statuseffekt</button>
          <button type="button" data-action="open-cust-st-templates" class="btn py-1 px-2.5 text-xs font-extrabold border-amber-400/55 bg-amber-500/15 text-amber-200">📋 Vorlagen (${CUSTOM_STATUS_TEMPLATES.length})</button>
          ${customList.length?`<button type="button" data-action="export-cust-st" data-tip="Benutzerdefinierte Statuseffekte als JSON exportieren" class="btn py-1 px-2 text-xs font-bold">📤 Export</button>`:''}
          <button type="button" data-action="import-cust-st" data-tip="Benutzerdefinierte Statuseffekte aus JSON importieren" class="btn py-1 px-2 text-xs font-bold">📥 Import</button>
        </div>
      </div>
      <div class="p-2.5 rounded-xl border border-amber-400/35 bg-amber-500/8 text-[11px] leading-relaxed text-amber-100/90">
        <strong>🧪 Beta-Baukasten:</strong> Erstelle eigene Statuseffekte wahlweise als reine Textbeschreibung oder mit systemischen Bausteinen (Attribute/Sekundärwerte, Proben &amp; Situativ-Auswahl, 2× W100 Vorsicht/Arroganz, Schaden/Schutz, Zeit-Trigger, Abschüttel-Tests oder Stapel-Ressourcen für Kräfte). Alle Effekte sind jederzeit manuell überschreibbar oder pausierbar.
      </div>
      ${customList.length
        ?`<div class="grid grid-cols-1 lg:grid-cols-2 gap-2.5">${customList.map((d,i)=>renderCustomStatusCard(d,i,customList.length,M)).join('')}</div>`
        :`<div class="subcard p-4 text-center space-y-2 text-xs t-mut">
            <div>Noch keine benutzerdefinierten Statuseffekte angelegt.</div>
            <div class="flex flex-wrap justify-center gap-2">
              <button type="button" data-action="open-cust-st-editor" data-key="" class="btn btn-pri py-1.5 px-3 text-xs font-black">+ Eigenen Effekt bauen</button>
              <button type="button" data-action="open-cust-st-templates" class="btn py-1.5 px-3 text-xs font-extrabold border-amber-400/55 bg-amber-500/15 text-amber-200">📋 Beispiel-Vorlagen ansehen (Mal des Firmaments, Verstärkung, Aufgedreht, Blenden, Schutz, Tapferkeit, Vorsicht, Arroganz)</button>
            </div>
          </div>`}
    </div>
  </section>`:''}`;
}

export function tplAttributes(){
  const M=calcActiveMods(),iniBase=getIniBase(),ini=getIniTot(M),iniDiff=ini-iniBase,bst=getEffBst(M),crCol=getSecCol('cres'),iniCol=getSecCol('ini'),cresBase=getCresBase(),cresMax=getCresMax(M),lpRegAuto=getLpRegenAuto(M),lpReg=getLpRegen(M),lpRegOvr=hasLpRegenOvr(),lpRegTip=esc(buildSecTip('lpRegen',M)),mlpRegAuto=getMlpRegenAuto(M),mlpReg=getMlpRegen(M),mlpRegOvr=hasMlpRegenOvr(),mlpRegTip=esc(buildSecTip('mlpRegen',M));
  const lpMax=getLpMax(M), mlpMax=getMlpMax(M), apMax=getApMax(M), mapMax=getMapMax(M);
  const isMob=isMobileLayout();
  const attrsCol=isTab1SecCollapsed('attrs'), sizeCol=isTab1SecCollapsed('size'), secCol=isTab1SecCollapsed('sec'), thCol=isTab1SecCollapsed('thresholds'), mvCol=isTab1SecCollapsed('move'), hzCol=isTab1SecCollapsed('hz'), qkCol=isTab1SecCollapsed('quick');
  const sizeInfo=getCharSizeInfo(S), sizeList=getCharSizeList(S);
  const customSizeEntries=Array.isArray(S.charSize?.customLevels)?S.charSize.customLevels:[];
  const renderSizePanel=()=>{
    if(sizeCol) return '';
    const hasExactOpt=sizeList.some(x=>x.level===sizeInfo.baseLevel);
    return `<div class="subcard p-3 mb-3 space-y-2.5 border border-amber-400/35 bg-amber-500/5 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="text-xs font-black text-amber-300">📏 Charaktergröße</span>
          <span class="px-2 py-0.5 rounded-md border text-[11px] font-black tabular ${sizeInfo.hasOvr?'border-amber-400 bg-amber-500/20 text-amber-200':'bdr-acc bg-acc-soft text-acc'}">${esc(sizeInfo.formatted)}${sizeInfo.hasOvr?' • Overwrite':''}</span>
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
            <input id="inpCharSizeOvr" data-char-size-ovr="1" type="text" inputmode="numeric" value="${esc(sizeInfo.hasOvr?sizeInfo.lvlStr:sizeInfo.lvlStr)}" placeholder="${sizeInfo.baseLevel}" data-tip="Direkt eine beliebige Größenstufe eingeben (z. B. -3, 0, +3, +5). Leer lassen für Dropdown-Auswahl." class="inp w-20 md:w-16 text-center font-black py-1 px-1.5 text-xs ${sizeInfo.hasOvr?'!border-amber-400 text-amber-300':'text-acc'}"/>
            <button type="button" data-action="char-size-ovr-step" data-d="1" class="btn w-9 h-9 md:w-7 md:h-7 p-0 text-xs font-black shrink-0">+</button>
            ${sizeInfo.hasOvr?`<button type="button" data-action="char-size-ovr-reset" data-tip="Manuellen Overwrite zurücksetzen auf Dropdown-Stufe (${sizeInfo.baseLevel>0?'+'+sizeInfo.baseLevel:sizeInfo.baseLevel})" class="btn py-1 px-2 text-[10px] font-black border-amber-400/60 bg-amber-500/15 text-amber-200">↺ (${sizeInfo.baseLevel>0?'+'+sizeInfo.baseLevel:sizeInfo.baseLevel})</button>`:`<span class="text-[10px] t-mut">Dropdown aktiv</span>`}
          </div>
        </div>
      </div>
      <div class="pt-2 border-t border-white/10 space-y-2 min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[10px] font-extrabold t-mut uppercase tracking-wider">➕ Weitere Größenstufe hinzufügen / Bezeichnung anpassen (z. B. −3, +3, +4 …)</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <input id="inpCharSizeNewLvl" type="text" inputmode="numeric" placeholder="Stufe (+3 / -3)" class="inp w-28 sm:w-28 text-center font-bold py-1 px-2 text-xs tabular"/>
          <input id="inpCharSizeNewLbl" type="text" placeholder="Bezeichnung (z. B. Riesig / Winzig)" class="inp flex-1 min-w-[150px] font-bold py-1 px-2 text-xs"/>
          <button type="button" data-action="char-size-add-custom" class="btn btn-ok py-1 px-2.5 text-xs font-black shrink-0">+ Hinzufügen</button>
        </div>
        ${customSizeEntries.length?`<div class="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span class="text-[10px] font-bold t-mut">Eigene / angepasste Stufen:</span>
          ${customSizeEntries.map(ce=>`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-400/45 bg-amber-500/10 text-[11px] font-bold text-amber-200 tabular"><span>${esc(ce.label)} (${ce.level>0?'+'+ce.level:ce.level})</span><button type="button" data-action="char-size-del-custom" data-level="${ce.level}" data-tip="Eintrag entfernen / Standard wiederherstellen" class="text-rose-400 hover:text-rose-300 font-black ml-0.5">✕</button></span>`).join('')}
        </div>`:''}
      </div>
      <div class="text-[11px] t-mut leading-relaxed">
        💡 <strong class="text-acc">Trefferwurf-Effekt:</strong> Größenunterschiede geben relativ zueinander Vor- oder Nachteile <strong>ausschließlich auf Trefferwürfe</strong> (<span class="tabular font-bold">Ziel − Angreifer</span>). Beispiel: <em>Normal (0)</em> gegen <em>Sehr Groß (+2)</em> = <strong class="text-emerald-300">+2 Vorteile</strong>; gegen <em>Klein (−1)</em> = <strong class="text-rose-300">+1 Nachteil</strong>. Wird im Würfelassistenten automatisch verrechnet.
      </div>
    </div>`;
  };
  const mkRow=(lbl,f,tip)=>`<tr><td class="text-left text-xs font-extrabold t-mut cursor-help" data-tip="${tip}">${lbl}</td>${ATTRS.map(a=>`<td class="ac-cell" style="--ac:${getAttrCol(a.k)}"><input data-at="${a.k}:${f}" type="text" inputmode="numeric" value="${esc(S.attributes[a.k][f])}" class="inp w-full text-center font-bold py-1 px-1"/></td>`).join('')}<td class="text-right text-xs font-extrabold t-mut">${lbl}</td></tr>`;
  const resBadge=(resKey)=>{const cap=getEffectivePoolCap(resKey,M);const burned=toInt(S.burned?.[resKey],0);const why=(S.burnedWhy?.[resKey]||[]).filter(Boolean);const burnTip=`Ausgebrannt: ${burned} ${getResLabel(resKey)}${why.length?`\nDurch: ${why.join(', ')}`:''}\nWeg bei erholsamer Rast oder Antippen.`;const burn=burned?`<button type="button" data-action="clear-burn" data-res="${esc(resKey)}" data-tip="${esc(burnTip)}" class="px-1.5 py-0.5 rounded text-[10px] font-black border border-rose-400/50 bg-rose-500/15 text-rose-200 tabular shrink-0">🔥 ${burned}</button>`:'';if(cap.reserved<=0)return burn;const srcs=getReservedSrcList(resKey);const bTip=`Reserviert: −${cap.reserved} ${getResLabel(resKey)} (Frei max. ${cap.effMax} von ${cap.fullMax})${srcs.length?`\n• ${srcs.join('\n• ')}`:''}`;return `<span data-tip="${esc(bTip)}" class="px-1.5 py-0.5 rounded text-[10px] font-black border border-amber-400/60 bg-amber-500/20 text-amber-300 cursor-help tabular shrink-0 whitespace-nowrap">🔒 ${cap.reserved}</span>${burn}`;};
  const pool=(key,lbl,form,curF,modF,maxId,baseVal,maxVal)=>{const col=getSecCol(key),diff=maxVal-baseVal,tip=esc(buildSecTip(key,M));return `<div class="md:col-span-4 subcard sc-card flex flex-col justify-between gap-2.5 p-3 min-w-0" style="--sc:${esc(col)}"><div class="flex items-center justify-between gap-2 min-w-0"><div id="tip_${maxId}_hdr" data-tip="${tip}" class="min-w-0 cursor-help"><div class="text-xs font-extrabold flex flex-wrap items-center gap-1.5" style="color:${esc(col)}"><span class="truncate">${lbl}</span><span id="chip_${key}Max">${modChip(diff)}</span>${resBadge(key)}</div><div class="text-[11px] t-mut">${form}</div></div><div class="flex items-center gap-1.5 shrink-0"><label class="text-xs t-mut flex items-center gap-1">Mod <input id="inp_${modF}" data-sec="${modF}" type="text" inputmode="numeric" value="${esc(S.secondary[modF])}" class="inp w-14 sm:w-12 text-center font-bold py-1 px-1"/></label>${secGearBtn(key,col)}</div></div><div class="flex items-center justify-between gap-1.5 min-w-0"><button type="button" data-action="sec-step" data-field="${curF}" data-delta="-1" class="btn btn-err w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">−</button><div class="flex items-center justify-center flex-wrap gap-1.5 min-w-0 flex-1"><input id="inp_${curF}" data-sec="${curF}" type="text" inputmode="numeric" value="${esc(S.secondary[curF])}" class="inp w-[62px] sm:w-14 text-center text-base font-black"/><span class="t-mut font-bold">/</span><input id="${maxId}" data-sec-max="${key}" data-tip="${tip}" type="text" inputmode="numeric" value="${maxVal}" style="color:${esc(col)}" class="inp w-[62px] sm:w-14 text-center text-base font-black cursor-help"/><span id="val_${key}MaxEff" data-tip="${tip}" class="text-xs font-black cursor-help ${diff?'':'hidden'}" style="color:${esc(col)}">(${baseVal})</span></div><button type="button" data-action="sec-step" data-field="${curF}" data-delta="1" class="btn btn-ok w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">+</button></div></div>`;};
  const stam=(key,lbl,curF,maxF,effVal)=>{const col=getSecCol(key),base=toInt(S.secondary[maxF],3),mx=base+effVal,tip=esc(buildSecTip(key,M));return `<div class="md:col-span-4 subcard sc-card flex flex-col justify-between gap-2.5 p-3 min-w-0" style="--sc:${esc(col)}"><div class="flex items-center justify-between gap-2 min-w-0"><span id="tip_${key}Max_hdr" class="text-xs font-extrabold flex flex-wrap items-center gap-1.5 min-w-0 cursor-help" style="color:${esc(col)}" data-tip="${tip}"><span class="truncate">${lbl}</span><span id="chip_${key}Max">${modChip(effVal)}</span>${resBadge(key)}</span>${secGearBtn(key,col)}</div><div class="flex items-center justify-between gap-1.5 min-w-0"><button type="button" data-action="sec-step" data-field="${curF}" data-delta="-1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">−</button><div class="flex items-center justify-center flex-wrap gap-1.5 min-w-0 flex-1"><input id="inp_${curF}" data-sec="${curF}" type="text" inputmode="numeric" value="${esc(S.secondary[curF])}" class="inp w-[62px] sm:w-14 text-center text-base font-black"/><span class="t-mut font-bold">/</span><input id="inp_${maxF}" data-sec="${maxF}" data-tip="${tip}" type="text" inputmode="numeric" value="${mx}" style="color:${esc(col)}" class="inp w-[62px] sm:w-14 text-center text-base font-black cursor-help"/><span id="val_${key}MaxEff" data-tip="${tip}" class="text-xs font-black cursor-help ${effVal?'':'hidden'}" style="color:${esc(col)}">(${base})</span></div><button type="button" data-action="sec-step" data-field="${curF}" data-delta="1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">+</button></div></div>`;};
  const iniTip=esc(buildSecTip('ini',M)), cresTip=esc(buildSecTip('cres',M)), bstTip=esc(buildSecTip('bst',M));
  const attrTips=Object.fromEntries(ATTRS.map(a=>[a.k,esc(buildAttrTip(a.k,M))]));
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
        <div class="flex items-center justify-between text-[10px] font-extrabold text-acc"><span class="cursor-help" data-tip="Block 1 & 2: je +5 (2 SP)\nBlock 3 & 4: je +5 (3 SP)\nBlock 5: +10 (5 SP + 1 MsP)\nSP-Kosten sind in der Steigerungschronik manuell überschreibbar.">Training (Tr)</span><span class="t-mut tabular">+${getTrBonus(a.k)}</span></div>
        <div class="flex flex-col items-center gap-1.5 w-full" style="--ac:${c}">${renderTrPairs(a.k,a.n,'Attributtabelle')}</div>
      </div>
    </div>`;
  };
  const renderAttrCompact4x2=()=>{
    const openPairs=ATTR_GROUPS.filter(g=>Boolean(UI.tab1.attrPairs?.[g.k]));
    return `<div class="space-y-2.5 tabular">
      <div class="grid grid-cols-4 gap-1.5 sm:gap-2">
        ${ATTRS.map(a=>{
          const c=getAttrCol(a.k), em=M[a.k]||0, tip=attrTips[a.k];
          return `<button type="button" id="chipAttr_${a.k}" data-action="roll-attr" data-attr="${a.k}" data-tip="${tip}" class="attr-chip" style="--ac:${c}">
            <span class="text-[11px] font-black tracking-wide leading-none flex items-center gap-0.5 max-w-full" style="color:${c}"><span>${a.k}</span>${em?`<span class="text-[9px] opacity-90">${fmtSign(em)}</span>`:''}</span>
            <span class="text-base sm:text-lg font-black leading-tight">${getAttrTot(a.k,M)}</span>
          </button>`;
        }).join('')}
      </div>
      ${isMob?`<div class="flex flex-wrap items-center gap-1.5 pt-0.5">
        <span class="text-[10px] font-extrabold t-mut">Paar öffnen:</span>
        ${ATTR_GROUPS.map(g=>{
          const gc=S.attrColors[g.k]||DEF_ATTR_COLS[g.k], isOpen=Boolean(UI.tab1.attrPairs?.[g.k]), pairTxt=g.k.replace('_','/');
          return `<button type="button" data-action="toggle-attr-pair" data-group="${g.k}" aria-expanded="${isOpen}" class="btn py-1 px-2 text-[11px] font-extrabold min-h-[32px]" style="border-color:color-mix(in srgb,${gc} ${isOpen?'90%':'48%'},var(--bdr));background:color-mix(in srgb,${gc} ${isOpen?'24%':'10%'},var(--surf2));color:${gc}">${isOpen?'▾':'▸'} ${pairTxt}</button>`;
        }).join('')}
      </div>`:''}
      ${isMob&&openPairs.length?`<div class="space-y-2.5 pt-1">${openPairs.map(g=>{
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
  const mRsInfo=getMentalArmorSummary(M);
  const wL=toInt(S.thresholds.woundLight,0)+(M.woundLight||0), wM=toInt(S.thresholds.woundMedium,0)+(M.woundMedium||0), wH=toInt(S.thresholds.woundHeavy,0)+(M.woundHeavy||0);
  const tL=toInt(S.thresholds.traumaLight,0)+(M.traumaLight||0), tM=toInt(S.thresholds.traumaMedium,0)+(M.traumaMedium||0), tH=toInt(S.thresholds.traumaHeavy,0)+(M.traumaHeavy||0);
  const bstDelta0=bst-getBstAuto(), mv0=S.movements?.[0]||null;
  const mv0Auto=mv0?Math.max(0,toFlt(mv0.base,5)+M.moveBase+bstDelta0):0;
  const mv0HasOvr=mv0&&mv0.ovr!==undefined&&mv0.ovr!==null&&String(mv0.ovr).trim()!=='';
  const mv0Bew=mv0?(mv0HasOvr?Math.max(0,toFlt(mv0.ovr,mv0Auto)):mv0Auto):0;
  const hitHzObj=S.lastHzRoll!==null?S.hitZones.find(z=>{const m=String(z.range||'').match(/\d+/g);return m&&S.lastHzRoll>=Math.min(+m[0],+(m[1]??m[0]))&&S.lastHzRoll<=Math.max(+m[0],+(m[1]??m[0]));}):null;
  const activeQTabObj=QTABS.find(q=>q.k===S.quickTab)||QTABS[0];

  return `${renderActiveFxStrip()}<section class="card t1-card">
    <div class="flex flex-wrap items-center justify-between gap-2 ${attrsCol?'mb-2.5':'mb-3'}">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <button type="button" data-action="toggle-t1-sec" data-sec="attrs" aria-expanded="${!attrsCol}" data-tip="${attrsCol?'Attribut-Details (Vw, Pot, Tr, Mod) öffnen':'Auf kompakte 4×2-Schnellleiste einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${attrsCol?'▸':'▾'}</button>
        <button type="button" data-action="toggle-t1-sec" data-sec="attrs" class="t1-hdr-title">
          <h2 class="text-base sm:text-lg font-extrabold cursor-pointer" data-tip="4 gekoppelte Attributpaare:\n• ST & KO (Körper / LP)\n• PR & GW (Geschick)\n• WA & IN (Verstand / Ini)\n• AU & WK (Geist / mLP)">Attribute</h2>
        </button>
        <button type="button" data-action="open-attr-colors" data-tip="Farben der 4 Attributpaare anpassen" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs shrink-0">⚙️</button>
        <button type="button" data-action="toggle-t1-sec" data-sec="size" aria-expanded="${!sizeCol}" data-tip="Charaktergröße ein-/ausklappen &amp; festlegen (wirkt automatisch bei Trefferwürfen im Würfelassistenten)" class="btn py-1 px-2 text-xs font-extrabold tabular shrink-0 ${sizeInfo.level!==0||sizeInfo.hasOvr?'border-amber-400/65 bg-amber-500/15 text-amber-200':'bdr-acc bg-acc-soft/50 text-acc'}">📏 <span class="hidden sm:inline">Größe: </span>${esc(sizeInfo.formatted)} ${sizeCol?'▸':'▾'}</button>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        ${!attrsCol&&!isMob?`<span class="hidden lg:inline text-xs t-mut">Klicke auf ein Attribut oder den Gesamtwert, um den Test zu starten.</span>`:''}
        ${attrsCol?`<span class="hidden sm:inline text-[11px] t-mut">Tippen = Probe würfeln</span>`:''}
      </div>
    </div>
  ${renderSizePanel()}
  ${attrsCol
    ?renderAttrCompact4x2()
    :(isMob
      ?renderMobileAttrExpanded()
      :`      <div class="overflow-x-auto max-w-full min-w-0 pb-1"><table class="tbl table-fixed w-full min-w-[900px] text-center tabular"><thead><tr><th class="text-left w-12">Wert</th>${ATTRS.map(a=>{const c=getAttrCol(a.k);return `<th class="ac-cell rounded-t-lg" style="--ac:${c}"><button type="button" id="hdr_${a.k}" data-action="roll-attr" data-attr="${a.k}" data-tip="${attrTips[a.k]}" class="btn ac-btn w-full py-1.5 px-1 flex-col gap-0" style="--ac:${c}"><span class="font-black text-xs">🎲 ${a.k}</span><span class="text-[10px] font-semibold opacity-85 truncate max-w-full">${a.n}</span></button></th>`;}).join('')}<th class="text-right w-12">Wert</th></tr></thead>
  <tbody>${mkRow('Vw','vw','Volkswert (Standard: 20)')}${mkRow('Pot','pot','Individuelles Startpotenzial')}
  <tr><td class="text-left text-xs font-extrabold text-acc cursor-help" data-tip="Block 1 & 2: je +5 (2 SP)\nBlock 3 & 4: je +5 (3 SP)\nBlock 5: +10 (5 SP + 1 MsP)\nSP-Kosten sind in der Steigerungschronik manuell überschreibbar.">Tr</td>${ATTRS.map(a=>{const c=getAttrCol(a.k);return `<td class="ac-cell" style="--ac:${c}"><div class="flex flex-col items-center gap-1 max-w-[96px] mx-auto" style="--ac:${c}">${renderTrPairs(a.k,a.n,'Attributtabelle')}</div></td>`;}).join('')}<td class="text-right text-xs font-extrabold text-acc">Tr</td></tr>
  ${mkRow('Mod','mod','Situative / permanente Modifikatoren')}
  <tr><td class="text-left text-xs font-black">Ges</td>${ATTRS.map(a=>{const c=getAttrCol(a.k),em=M[a.k]||0;return `<td class="ac-cell rounded-b-lg" style="--ac:${c}"><button type="button" id="ges_${a.k}" data-action="roll-attr" data-attr="${a.k}" data-tip="${attrTips[a.k]}" class="btn ac-btn w-full py-1.5 text-base font-black" style="--ac:${c}"><span>${getAttrTot(a.k,M)}</span>${em?`<span class="text-[10px]">(${fmtSign(em)})</span>`:''}</button></td>`;}).join('')}<td class="text-right text-xs font-black">Ges</td></tr></tbody></table></div>`)}
  ${attrsCol
    ?`<div class="mt-2 pt-1.5 border-t bdr-line flex flex-wrap items-center justify-between gap-2 text-[11px] t-mut tabular">
        <span class="cursor-help" data-tip="${lpRegTip}\n\n${mlpRegTip}">Regen: <strong id="t1Regen_lp" style="color:${esc(getSecCol('lp'))}">LP ${lpReg}</strong> • <strong id="t1Regen_mlp" style="color:${esc(getSecCol('mlp'))}">mLP ${mlpReg}</strong></span>
        <span class="text-[10px] opacity-80">Rast: <strong style="color:${esc(getSecCol('lp'))}">+${lpReg}</strong> / <strong style="color:${esc(getSecCol('mlp'))}">+${mlpReg}</strong></span>
      </div>`
    :`<div class="mt-2 pt-1.5 border-t bdr-line flex flex-wrap items-center justify-between gap-2 text-[11px] t-mut tabular min-w-0">
    <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0">
      <span class="inline-flex items-center gap-1 font-semibold">
        <span class="text-acc">•</span>
        <span class="cursor-help" data-tip="Standard-Regenerationsrate für LP und mLP ist separat jeweils 5.\nAnpassbar über Kräfte/Augmente ([+1 LP-Regeneration], [+1 mLP-Regeneration]) oder direkt hier per manuellem Overwrite.">Regenerationsrate:</span>
      </span>
      <label id="tip_lpRegen" data-tip="${lpRegTip}" class="inline-flex flex-wrap items-center gap-1 cursor-help max-w-full">
        <span class="font-extrabold" style="color:${esc(getSecCol('lp'))}">LP</span>
        <input id="inp_lpRegenOvr" data-regen-ovr="lp" type="text" inputmode="numeric" value="${lpReg}" class="inp !py-0 !px-1 w-14 h-9 md:w-10 md:h-6 text-center text-[11px] font-black ${lpRegOvr?'!border-amber-400 text-amber-300':'text-acc'}"/>
        <span id="chip_lpRegen">${modChip(M.lpRegen)}</span>
        <button type="button" id="rst_lpRegenOvr" data-action="reset-regen-ovr" data-key="lp" data-tip="Manueller Overwrite aktiv – Klicken für Standardberechnung (${lpRegAuto})" class="text-[10px] font-black text-amber-400 hover:underline ${lpRegOvr?'':'hidden'}">(${lpRegAuto})</button>
      </label>
      <span class="opacity-40">•</span>
      <label id="tip_mlpRegen" data-tip="${mlpRegTip}" class="inline-flex flex-wrap items-center gap-1 cursor-help max-w-full">
        <span class="font-extrabold" style="color:${esc(getSecCol('mlp'))}">mLP</span>
        <input id="inp_mlpRegenOvr" data-regen-ovr="mlp" type="text" inputmode="numeric" value="${mlpReg}" class="inp !py-0 !px-1 w-14 h-9 md:w-10 md:h-6 text-center text-[11px] font-black ${mlpRegOvr?'!border-amber-400 text-amber-300':'text-acc'}"/>
        <span id="chip_mlpRegen">${modChip(M.mlpRegen)}</span>
        <button type="button" id="rst_mlpRegenOvr" data-action="reset-regen-ovr" data-key="mlp" data-tip="Manueller Overwrite aktiv – Klicken für Standardberechnung (${mlpRegAuto})" class="text-[10px] font-black text-amber-400 hover:underline ${mlpRegOvr?'':'hidden'}">(${mlpRegAuto})</button>
      </label>
    </div>
    <span class="text-[10px] opacity-75 min-w-0 break-words">Erholsame Rast: <strong id="val_lpReg4" style="color:${esc(getSecCol('lp'))}">+${lpReg} LP</strong> / <strong id="val_mlpReg4" style="color:${esc(getSecCol('mlp'))}">+${mlpReg} mLP</strong></span>
  </div>`}</section>
  <section class="card t1-card space-y-3 tabular">
    <div class="flex flex-wrap items-center justify-between gap-2 ${secCol?'':'border-b bdr-line pb-2.5'}">
      <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
        <button type="button" data-action="toggle-t1-sec" data-sec="sec" aria-expanded="${!secCol}" data-tip="${secCol?'Sekundärwerte ausklappen':'Sekundärwerte einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${secCol?'▸':'▾'}</button>
        <button type="button" data-action="toggle-t1-sec" data-sec="sec" class="t1-hdr-title">
          <h3 class="text-sm sm:text-base font-extrabold cursor-pointer">Sekundärwerte &amp; Ressourcen</h3>
        </button>
        <div class="flex flex-wrap items-center gap-1 text-[11px] font-black tabular">
          <span id="t1Prev_lp" class="px-1.5 py-0.5 rounded-md border bg-black/20" style="color:${esc(getSecCol('lp'))};border-color:color-mix(in srgb,${esc(getSecCol('lp'))} 45%,var(--bdr))">LP ${esc(S.secondary.lpCurrent)}/${lpMax}</span>
          <span id="t1Prev_mlp" class="px-1.5 py-0.5 rounded-md border bg-black/20" style="color:${esc(getSecCol('mlp'))};border-color:color-mix(in srgb,${esc(getSecCol('mlp'))} 45%,var(--bdr))">mLP ${esc(S.secondary.mlpCurrent)}/${mlpMax}</span>
          <span id="t1Prev_ap" class="px-1.5 py-0.5 rounded-md border bg-black/20" style="color:${esc(getSecCol('ap'))};border-color:color-mix(in srgb,${esc(getSecCol('ap'))} 45%,var(--bdr))">AP ${esc(S.secondary.apCurrent)}/${apMax}</span>
          <span id="t1Prev_map" class="px-1.5 py-0.5 rounded-md border bg-black/20" style="color:${esc(getSecCol('map'))};border-color:color-mix(in srgb,${esc(getSecCol('map'))} 45%,var(--bdr))">mAP ${esc(S.secondary.mapCurrent)}/${mapMax}</span>
          <span id="t1Prev_ini" class="px-1.5 py-0.5 rounded-md border bg-black/20" style="color:${esc(iniCol)};border-color:color-mix(in srgb,${esc(iniCol)} 45%,var(--bdr))">Ini ${fmtSign(ini)}</span>
        </div>
      </div>
    </div>
    ${!secCol?`<div class="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 tabular">
      ${pool('lp',SEC_META.lp,'(KO + ST) / 5','lpCurrent','lpMod','val_lpMax',getLpBase(),lpMax)}
      <div class="md:col-span-4 subcard sc-card flex flex-col justify-between gap-2 p-3 min-w-0" style="--sc:${esc(iniCol)}"><div class="flex items-center justify-between gap-2 min-w-0"><div id="tip_ini_hdr" data-tip="${iniTip}" class="cursor-help min-w-0"><div class="text-xs font-extrabold flex items-center gap-1.5" style="color:${esc(iniCol)}"><span class="truncate">${SEC_META.ini}</span><span id="chip_ini">${modChip(iniDiff)}</span></div><div class="text-[11px] t-mut">WA − IN</div></div><div class="flex items-center gap-1.5 shrink-0"><label class="text-xs t-mut flex items-center gap-1">Mod <input id="inp_iniMod" data-sec="iniMod" type="text" inputmode="numeric" value="${esc(S.secondary.iniMod)}" class="inp w-14 sm:w-12 text-center font-bold py-1 px-1"/></label>${secGearBtn('ini',iniCol)}</div></div><div class="flex items-center justify-between gap-1.5 min-w-0"><button type="button" data-action="sec-step" data-field="iniMod" data-delta="-1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">−</button><div class="flex items-center justify-center flex-wrap gap-1.5 min-w-0 flex-1"><input id="val_iniTot" data-sec-max="ini" data-tip="${iniTip}" type="text" inputmode="numeric" value="${ini}" style="color:${esc(iniCol)}" class="inp w-[70px] sm:w-16 text-center text-base font-black cursor-help"/><span id="val_iniOrig" data-tip="${iniTip}" class="text-xs font-black cursor-help ${iniDiff?'':'hidden'}" style="color:${esc(iniCol)}">(${iniBase})</span></div><button type="button" data-action="sec-step" data-field="iniMod" data-delta="1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">+</button></div><div id="val_iniSub" class="text-center text-[11px] t-mut">${getAttrTot('WA',M)} (WA) − ${getAttrTot('IN',M)} (IN)${S.secondary.iniMod||M.ini?` + (${toInt(S.secondary.iniMod)+M.ini})`:''} = ${ini}</div></div>
      ${pool('mlp',SEC_META.mlp,'(AU + WK) / 5','mlpCurrent','mlpMod','val_mlpMax',getMlpBase(),mlpMax)}
      ${stam('ap',SEC_META.ap,'apCurrent','apMax',M.apMax)}
      ${stam('map',SEC_META.map,'mapCurrent','mapMax',M.mapMax)}
      <div class="md:col-span-4 subcard sc-card flex flex-col justify-between gap-2.5 p-3 min-w-0" style="--sc:${esc(crCol)}"><div class="flex items-center justify-between gap-2 min-w-0"><div class="flex flex-wrap items-center gap-1.5 flex-1 min-w-0"><input id="cresNameInp" data-cres="name" type="text" value="${esc(S.customRes.name)}" placeholder="Benutzerdefiniert" data-tip="${cresTip}" style="color:${esc(crCol)}" class="inp-sec-name text-xs font-extrabold flex-1 min-w-[90px]"/><span id="chip_cresMax">${modChip(M.cresMax)}</span>${resBadge('cres')}</div><div class="flex items-center gap-1 shrink-0">${secGearBtn('cres',crCol)}<button type="button" data-action="add-extra-sec" data-tip="Zusätzliches benutzerdefiniertes Sekundärattribut hinzufügen" class="btn w-7 h-7 p-0 text-xs font-black text-acc bdr-acc bg-acc-soft shrink-0">+</button></div></div><div class="flex items-center justify-between gap-1.5 min-w-0"><button type="button" data-action="cres-step" data-delta="-1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">−</button><div class="flex items-center justify-center flex-wrap gap-1.5 min-w-0 flex-1"><input id="inp_cresCurrent" data-cres="current" type="text" inputmode="numeric" value="${esc(S.customRes.current)}" class="inp w-[62px] sm:w-14 text-center text-base font-black"/><span class="t-mut font-bold">/</span><input id="inp_cresMax" data-cres="max" data-tip="${cresTip}" type="text" inputmode="numeric" value="${cresMax}" style="color:${esc(crCol)}" class="inp w-[62px] sm:w-14 text-center text-base font-black cursor-help"/><span id="val_cresMaxEff" data-tip="${cresTip}" class="text-xs font-black cursor-help ${M.cresMax?'':'hidden'}" style="color:${esc(crCol)}">(${cresBase})</span></div><button type="button" data-action="cres-step" data-delta="1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">+</button></div></div>
      ${(S.extraSecList||[]).map(ex=>{const exKey='ex_'+ex.id,exCol=getSecCol(exKey),exBase=getExtraSecBase(ex),exEff=M.extraSec?.[ex.id]||0,exMax=exBase+exEff,exTip=esc(buildSecTip(exKey,M)),isDelAsk=UI.confirmDelExSecId===ex.id;return `<div class="md:col-span-4 subcard sc-card flex flex-col justify-between gap-2.5 p-3 min-w-0" style="--sc:${esc(exCol)}"><div class="flex items-center justify-between gap-2 min-w-0"><div class="flex flex-wrap items-center gap-1.5 flex-1 min-w-0"><input id="exName_${ex.id}" data-exsec="${ex.id}:name" type="text" value="${esc(ex.name)}" placeholder="Sekundärattribut..." data-tip="${exTip}" style="color:${esc(exCol)}" class="inp-sec-name text-xs font-extrabold flex-1 min-w-[90px]"/><span id="chip_ex_${ex.id}Max">${modChip(exEff)}</span>${resBadge(exKey)}</div><div class="flex items-center gap-1 shrink-0">${secGearBtn(exKey,exCol)}${isDelAsk?`<span class="inline-flex items-center gap-1"><button type="button" data-action="confirm-del-extra-sec" data-id="${ex.id}" class="btn bg-rose-600 text-white border-rose-600 py-1 px-2 text-[11px] font-black">Sicher? (2/2)</button><button type="button" data-action="cancel-del-extra-sec" class="btn w-7 h-7 p-0 text-xs">✕</button></span>`:`<button type="button" data-action="ask-del-extra-sec" data-id="${ex.id}" data-tip="Sekundärattribut entfernen (zweistufige Sicherheitsabfrage)" class="btn btn-err w-7 h-7 p-0 text-xs font-black shrink-0">✕</button>`}</div></div><div class="flex items-center justify-between gap-1.5 min-w-0"><button type="button" data-action="exsec-step" data-id="${ex.id}" data-delta="-1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">−</button><div class="flex items-center justify-center flex-wrap gap-1.5 min-w-0 flex-1"><input id="inp_ex_${ex.id}_cur" data-exsec="${ex.id}:current" type="text" inputmode="numeric" value="${esc(ex.current)}" class="inp w-[62px] sm:w-14 text-center text-base font-black"/><span class="t-mut font-bold">/</span><input id="inp_ex_${ex.id}_max" data-exsec="${ex.id}:max" data-tip="${exTip}" type="text" inputmode="numeric" value="${exMax}" style="color:${esc(exCol)}" class="inp w-[62px] sm:w-14 text-center text-base font-black cursor-help"/><span id="val_ex_${ex.id}_eff" data-tip="${exTip}" class="text-xs font-black cursor-help ${exEff?'':'hidden'}" style="color:${esc(exCol)}">(${exBase})</span></div><button type="button" data-action="exsec-step" data-id="${ex.id}" data-delta="1" class="btn w-10 h-10 sm:w-8 sm:h-8 shrink-0 text-sm">+</button></div></div>`;}).join('')}
      <div class="md:col-span-12 flex justify-end -mt-1"><button type="button" data-action="add-extra-sec" class="btn py-1.5 sm:py-1 px-2.5 text-xs bdr-acc bg-acc-soft text-acc">+ Sekundärattribut hinzufügen</button></div>
    </div>`:''}
  </section>
  <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start"><div class="xl:col-span-8 2xl:col-span-9">${renderStatusEffectsSection()}</div><div class="xl:col-span-4 2xl:col-span-3 space-y-4">${renderPreparationSection()}${renderReservationsSection()}${renderInspirationSection()}</div></div>
  <section class="card t1-card space-y-3 tabular">
    <div class="flex flex-wrap items-center justify-between gap-2 ${thCol?'':'border-b bdr-line pb-2.5'}">
      <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
        <button type="button" data-action="toggle-t1-sec" data-sec="thresholds" aria-expanded="${!thCol}" data-tip="${thCol?'Verwundungs- & Traumaschwellen ausklappen':'Verwundungs- & Traumaschwellen einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${thCol?'▸':'▾'}</button>
        <button type="button" data-action="toggle-t1-sec" data-sec="thresholds" class="t1-hdr-title">
          <h3 class="text-sm sm:text-base font-extrabold cursor-pointer">Verwundungs- &amp; Traumaschwellen</h3>
        </button>
        <span id="t1Prev_wound" class="px-2 py-0.5 rounded-md border text-[11px] font-black bg-black/20 tabular" style="color:${esc(getSecCol('lp'))};border-color:color-mix(in srgb,${esc(getSecCol('lp'))} 45%,var(--bdr))">Verw. ${wL}/${wM}/${wH}</span>
        <span id="t1Prev_trauma" class="px-2 py-0.5 rounded-md border text-[11px] font-black bg-black/20 tabular" style="color:${esc(getSecCol('mlp'))};border-color:color-mix(in srgb,${esc(getSecCol('mlp'))} 45%,var(--bdr))">Trauma ${tL}/${tM}/${tH}</span>
        <span id="t1Prev_mRs" data-tip="${esc(mRsInfo.tip)}" class="px-2 py-0.5 rounded-md border border-indigo-400/50 bg-indigo-500/15 text-indigo-300 text-[11px] font-black cursor-help tabular ${mRsInfo.total?'':'hidden'}">🧠 mRS ${mRsInfo.total}</span>
      </div>
    </div>
    ${!thCol?`<div class="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 tabular">${[['VERWUNDUNGSSCHWELLEN',getSecCol('lp'),[['woundLight','leicht','t-mut'],['woundMedium','mittel','text-amber-500'],['woundHeavy','schwer','text-rose-500']]],['TRAUMASCHWELLEN',getSecCol('mlp'),[['traumaLight','leicht','t-mut'],['traumaMedium','mittel','text-amber-500'],['traumaHeavy','schwer','text-indigo-400']]]].map(([h,hc,arr])=>`<div class="subcard p-3"><h4 class="text-xs font-extrabold tracking-wider mb-2" style="color:${esc(hc)}">${h}</h4><div class="grid grid-cols-3 gap-2 text-center">${arr.map(([k,l,c])=>{const b=toInt(S.thresholds[k],0),em=M[k]||0,eff=b+em,thTip=esc(buildSecTip(k,M));return `<div id="thBox_${k}" data-tip="${thTip}" class="rounded-lg border bdr-line bg-black/20 p-2 cursor-help min-w-0"><label class="block text-[11px] font-bold ${c} mb-1">${l} <span id="thEff_${k}" class="text-[10px] text-emerald-400 ${em?'':'hidden'}">(${b})</span></label><input id="thInp_${k}" data-th="${k}" type="text" inputmode="numeric" value="${eff}" class="inp w-full min-w-0 text-center text-lg font-black py-1 sm:py-0.5 ${em?'!border-emerald-500/60 text-emerald-300':''}"/></div>`;}).join('')}</div></div>`).join('')}</div>`:''}
  </section>
  <section class="card t1-card space-y-3 tabular">
    <div class="flex flex-wrap items-center justify-between gap-2 ${mvCol?'':'border-b bdr-line pb-2.5'}">
      <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
        <button type="button" data-action="toggle-t1-sec" data-sec="move" aria-expanded="${!mvCol}" data-tip="${mvCol?'Bewegungen ausklappen':'Bewegungen einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${mvCol?'▸':'▾'}</button>
        <button type="button" data-action="toggle-t1-sec" data-sec="move" class="t1-hdr-title">
          <h3 class="text-sm sm:text-base font-extrabold cursor-pointer" data-tip="Meter pro Bewegen-Aktion (Standard-BSt = 1/5 der Basis-Bewegung; Änderungen der BSt durch Overwrite oder Statuseffekte wirken auf Bew (BSt)). Bew (BSt) kann pro Zeile auch manuell überschrieben werden.">Bewegungen (Bew &amp; BSt)</h3>
        </button>
        <span id="t1Prev_bst" data-tip="${bstTip}" class="px-2 py-0.5 rounded-md border text-[11px] font-black cursor-help tabular ${hasBstOvr()?'border-amber-400/60 bg-amber-500/15 text-amber-300':'bdr-acc bg-acc-soft text-acc'}">BSt ${bst}</span>
        ${M.moveBase?`<span data-tip="${esc('Aktive BEW-Modifikatoren:\n'+fmtSrcLines(M,'moveBase'))}" class="px-2 py-0.5 rounded-md border text-[11px] font-black cursor-help tabular ${M.moveBase>0?'border-emerald-500/50 bg-emerald-500/15 text-emerald-300':'border-rose-500/50 bg-rose-500/15 text-rose-300'}">BEW ${fmtSign(M.moveBase)}</span>`:''}
        ${mv0?`<span id="t1Prev_move0" class="px-2 py-0.5 rounded-md border bdr-line bg-black/20 text-[11px] font-bold tabular">${esc(mv0.type)}: <strong>${fmtN(mv0Bew)} m</strong>${S.movements.length>1?` <span class="t-mut">(+${S.movements.length-1})</span>`:''}</span>`:''}
      </div>
    </div>
    ${!mvCol?`<div class="flex flex-wrap items-center justify-between gap-2">
      <div id="bstBox" data-tip="${bstTip}" class="subcard py-1.5 px-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2 cursor-help max-w-full"><span class="text-xs font-extrabold text-acc">BSt:</span><button type="button" data-action="bst-step" data-delta="-1" class="btn w-9 h-9 md:w-7 md:h-7 p-0">−</button><input id="val_bstEff" data-bst-inp="1" type="text" inputmode="numeric" value="${bst}" class="inp w-16 md:w-12 text-center font-black text-sm tabular py-1 md:py-0.5 px-1 ${hasBstOvr()?'!border-amber-400 text-amber-300':'text-acc'}"/><button type="button" id="rst_bstOvr" data-action="reset-bst-ovr" data-tip="Manueller Overwrite aktiv – Klicken für Standardberechnung (${getBstAuto()})" class="text-[10px] font-black text-amber-400 hover:underline ${hasBstOvr()?'':'hidden'}">(${getBstAuto()})</button><span id="val_bstOrig" class="text-xs font-black text-acc ${M.bst?'':'hidden'}">(${getBstBase()})</span><span id="chip_bstMod">${modChip(M.bst)}</span><button type="button" data-action="bst-step" data-delta="1" class="btn w-9 h-9 md:w-7 md:h-7 p-0">+</button></div>
      <button type="button" data-action="add-move" class="btn py-1.5 px-2.5 text-xs">+ Bewegungsart</button>
    </div>
    <div class="overflow-x-auto max-w-full min-w-0"><table class="tbl r-tbl md:min-w-[540px] text-sm tabular"><thead><tr><th class="text-left">Art</th><th class="text-center">Basis (m)</th><th class="text-center">Bew (BSt)</th><th class="text-center">Bew/2</th><th class="text-center">Bew*2</th><th></th></tr></thead><tbody>${S.movements.map((mv,idx)=>{const bstDelta=bst-getBstAuto(),autoBew=Math.max(0,toFlt(mv.base,5)+M.moveBase+bstDelta),hasOvr=mv.ovr!==undefined&&mv.ovr!==null&&String(mv.ovr).trim()!=='',bew=hasOvr?Math.max(0,toFlt(mv.ovr,autoBew)):autoBew;return `<tr><td data-lbl="Art"><input data-mv="${mv.id}:type" type="text" value="${esc(mv.type)}" class="inp-line w-full min-w-0 text-right md:text-left font-bold"/></td><td data-lbl="Basis (m)" class="text-center"><input data-mv="${mv.id}:base" type="text" inputmode="decimal" value="${esc(mv.base)}" class="inp w-20 md:w-16 text-center font-bold py-1"/></td><td data-lbl="Bew (BSt)" class="text-center"><div class="inline-flex flex-wrap items-center justify-end md:justify-center gap-1"><input id="mv1_${mv.id}" data-mv="${mv.id}:ovr" type="text" inputmode="decimal" value="${fmtN(bew)}" data-tip="${hasOvr?`Manueller Overwrite aktiv (Automatisch: ${fmtN(autoBew)} m)\nFeld leeren oder auf (${fmtN(autoBew)}) klicken für Automatik`:`Automatisch berechnet: ${fmtN(autoBew)} m (Basis + BSt)\nDirekt eintippen für manuellen Overwrite`}" class="inp w-20 md:w-16 text-center font-extrabold py-1 text-acc ${hasOvr?'!border-amber-400 text-amber-300':''}"/><span class="text-xs font-bold t-mut">m</span><button type="button" id="mvOvrReset_${mv.id}" data-action="reset-mv-ovr" data-id="${mv.id}" data-tip="Manueller Overwrite aktiv – Klicken für Standardberechnung (${fmtN(autoBew)} m)" class="text-xs font-black text-amber-400 hover:underline ${hasOvr?'':'hidden'}">(${fmtN(autoBew)})</button></div></td><td id="mv2_${mv.id}" data-lbl="Bew/2" class="text-center font-bold">${fmtN(bew/2)} m</td><td id="mv3_${mv.id}" data-lbl="Bew*2" class="text-center font-bold">${fmtN(bew*2)} m</td><td class="text-right justify-end">${idx>0?`<button type="button" data-action="del-move" data-id="${mv.id}" class="t-mut hover:text-rose-500 font-bold px-2 py-1">✕</button>`:''}</td></tr>`;}).join('')}</tbody></table></div>`:''}
  </section>
  <section class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
    <div class="lg:col-span-7 card t1-card space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2 ${hzCol?'':'border-b bdr-line pb-2'}">
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          <button type="button" data-action="toggle-t1-sec" data-sec="hz" aria-expanded="${!hzCol}" data-tip="${hzCol?'Trefferzonen ausklappen':'Trefferzonen einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${hzCol?'▸':'▾'}</button>
          <button type="button" data-action="toggle-t1-sec" data-sec="hz" class="t1-hdr-title">
            <h3 class="text-sm sm:text-base font-extrabold cursor-pointer">Trefferzonen</h3>
          </button>
          <button type="button" data-action="toggle-t1-sec" data-sec="size" data-tip="Charaktergröße: ${esc(sizeInfo.formatted)} (Klicken zum Bearbeiten im Attribut-Bereich)" class="tag cursor-pointer tabular ${sizeInfo.level!==0||sizeInfo.hasOvr?'!border-amber-400/65 !bg-amber-500/15 !text-amber-200':''}">📏 ${esc(sizeInfo.formatted)}</button>
          ${M.armor?`<span class="tag !border-emerald-400/55 !bg-emerald-500/15 !text-emerald-300 cursor-help" data-tip="${esc(`Generelle Rüstungspunkte (Überall): ${fmtSign(M.armor)} gRP${(M.src?.armor||[]).length?'\n'+fmtSrcLines(M.src.armor):''}`)}">🛡️ ${fmtSign(M.armor)} gRP</span>`:''}
          <span id="t1Hz_mRs" data-tip="${esc(mRsInfo.tip)}" class="tag !border-indigo-400/55 !bg-indigo-500/15 !text-indigo-300 cursor-help ${mRsInfo.total?'':'hidden'}">🧠 ${mRsInfo.total} gmRP</span>
          ${S.lastHzRoll!==null?`<span class="pill cursor-default text-amber-400 text-xs tabular">W100 = ${S.lastHzRoll}${hitHzObj?` • ${esc(hitHzObj.zone)}`:''}${S.lastSubHzRoll!==null&&S.lastSubHzZone?` → <strong class="text-cyan-300">${esc(S.lastSubHzZone)}</strong> (${S.lastSubHzRoll})`:''}</span>`:''}
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          ${hitHzObj&&Array.isArray(hitHzObj.subZones)&&hitHzObj.subZones.length?`<button type="button" data-action="roll-subhz" data-tip="Würfelt eine Detail-Trefferzone innerhalb von „${esc(hitHzObj.zone)}“ aus (W100)" class="btn border-cyan-400/60 text-cyan-300 py-1.5 sm:py-1 px-2.5 text-xs font-extrabold">🔍 Detail</button>`:''}
          <button type="button" data-action="roll-hz" data-tip="Sofort einen W100-Trefferzonenwurf auslösen" class="btn border-amber-400/60 text-amber-400 py-1.5 sm:py-1 px-2.5 text-xs font-extrabold">🎯 W100</button>
        </div>
      </div>
      ${!hzCol?`<div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="text-[11px] t-mut">Tippe auf <strong>🔍</strong> pro Zone, um Detailzonen (z. B. Gesicht, Hand) anzupassen.</span>
        <div class="flex flex-wrap gap-1.5">
          <button type="button" data-action="add-hz" class="btn py-1 px-2.5 text-xs">+ Zone</button>
          <button type="button" data-action="reset-hz" data-tip="Standard-Trefferzonen wiederherstellen (mit doppelter Sicherheitsabfrage)" class="btn py-1 px-2.5 text-xs">Standard</button>
        </div>
      </div>
      <div class="overflow-x-auto max-w-full min-w-0"><table class="tbl r-tbl md:min-w-[520px] text-sm tabular"><thead><tr><th class="text-left w-24">Wurf</th><th class="text-left">Zone</th><th class="text-left w-36">Größe (Zielen)</th><th class="text-right w-40">Rüstung / Notiz</th><th class="w-16 text-right">Detail</th></tr></thead><tbody>${S.hitZones.map(z=>{const m=String(z.range||'').match(/\d+/g),hit=S.lastHzRoll!==null&&m&&S.lastHzRoll>=Math.min(+m[0],+(m[1]??m[0]))&&S.lastHzRoll<=Math.max(+m[0],+(m[1]??m[0]));const subs=Array.isArray(z.subZones)?z.subZones:[];const subOpen=Boolean(UI.hzSubExp?.[z.id]);const curSz=normHitZoneSize(z.size,z.zone), defSz=getDefaultHitZoneSize(z.zone), isSzOvr=curSz!==defSz;const zMod=getZoneArmorModEntries(M,z.zone);const zModTip=zMod.entries.length?zMod.entries.map(e=>`• ${e.srcKind}: ${e.srcName} (${fmtSign(e.val)} gRP)`).join('\n'):'';const zModBadge=zMod.total?`<span data-tip="${esc(`Zonen-gRP auf ${z.zone}:\n${zModTip}`)}" class="tag !border-emerald-400/60 !bg-emerald-500/15 !text-emerald-300 text-[10px] py-0 px-1.5 cursor-help shrink-0">🛡️ ${fmtSign(zMod.total)} gRP</span>`:'';return `<tr class="${hit?'bg-amber-500/20 font-bold':''}"><td data-lbl="Wurf"><input data-hz="${z.id}:range" type="text" value="${esc(z.range)}" class="inp-line w-28 md:w-20 text-right md:text-left font-bold text-xs"/></td><td data-lbl="Zone"><div class="flex items-center justify-end md:justify-start gap-1 min-w-0 flex-1 md:flex-none">${hit?'<span>🎯</span>':''}<input data-hz="${z.id}:zone" type="text" value="${esc(z.zone)}" class="inp-line w-full min-w-0 text-right md:text-left font-bold"/>${zModBadge}</div></td><td data-lbl="Größe"><div class="inline-flex items-center gap-1 justify-end md:justify-start"><select data-hz="${z.id}:size" aria-label="Körperzonen-Größe für ${esc(z.zone)}" data-tip="Zielen-Modifikator für „${esc(z.zone)}“: Groß = +1 Vorteil, Normal/Mittel = ±0, Klein = +1 Nachteil (Standard: ${defSz})" class="inp !py-1 !px-1.5 text-xs font-bold ${isSzOvr?'!border-amber-400 text-amber-300':''}">${HZ_SIZE_OPTS.map(o=>`<option value="${o.k}" ${curSz===o.k?'selected':''}>${esc(o.short)}</option>`).join('')}</select>${isSzOvr?`<button type="button" data-action="reset-hz-size" data-id="${z.id}" data-tip="Größe auf Standard (${defSz}) zurücksetzen" class="text-[10px] font-black text-amber-400 hover:underline px-0.5 shrink-0">↺</button>`:''}</div></td><td data-lbl="Rüstung / Notiz" class="text-right"><input data-hz="${z.id}:armor" type="text" value="${esc(z.armor)}" placeholder="Notiz" class="inp w-full min-w-0 text-right text-xs py-1"/></td><td class="text-right justify-end"><div class="inline-flex items-center gap-1"><button type="button" data-action="toggle-hz-sub" data-id="${z.id}" data-tip="Detailzonen von „${esc(z.zone)}“ ${subOpen?'einklappen':'bearbeiten'} (${subs.length})" class="btn py-0.5 px-1.5 text-[10px] font-extrabold ${subOpen?'btn-pri':''}">🔍 ${subs.length}</button>${S.hitZones.length>1?`<button type="button" data-action="del-hz" data-id="${z.id}" class="t-mut hover:text-rose-500 text-xs font-bold px-1.5 py-1">✕</button>`:''}</div></td></tr>${subOpen?`<tr class="bg-black/20"><td colspan="5" class="!p-2.5"><div class="space-y-1.5"><div class="flex flex-wrap items-center justify-between gap-2"><span class="text-[10px] font-extrabold text-cyan-300 uppercase tracking-wider">🔍 Detailzonen für ${esc(z.zone)} (W100-Unterwurf)</span><button type="button" data-action="add-hz-sub" data-id="${z.id}" class="btn py-0.5 px-2 text-[10px] border-cyan-400/50 text-cyan-300">+ Detailzone</button></div>${subs.length?`<div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">${subs.map(sz=>{const sm=String(sz.range||'').match(/\d+/g),sHit=hit&&S.lastSubHzRoll!==null&&sm&&S.lastSubHzRoll>=Math.min(+sm[0],+(sm[1]??sm[0]))&&S.lastSubHzRoll<=Math.max(+sm[0],+(sm[1]??sm[0]));return `<div class="flex items-center gap-1.5 px-2 py-1 rounded-lg border ${sHit?'border-cyan-400 bg-cyan-500/20':'bdr-line bg-black/25'}"><input data-hz-sub="${z.id}:${sz.id}:range" type="text" value="${esc(sz.range)}" placeholder="01 - 50" class="inp w-20 text-center text-[11px] font-bold py-0.5 px-1 shrink-0"/><input data-hz-sub="${z.id}:${sz.id}:zone" type="text" value="${esc(sz.zone)}" placeholder="Detailzone..." class="inp-line flex-1 min-w-0 text-xs font-bold"/><button type="button" data-action="del-hz-sub" data-id="${z.id}" data-subid="${sz.id}" data-tip="Detailzone entfernen" class="t-mut hover:text-rose-400 text-xs font-bold px-1 shrink-0">✕</button></div>`;}).join('')}</div>`:`<div class="text-[11px] t-mut">Keine Detailzonen eingetragen. Klicke auf „+ Detailzone“.</div>`}</div></td></tr>`:''}`;}).join('')}</tbody></table></div>`:''}
    </div>
    <div class="lg:col-span-5 card t1-card flex flex-col rtf-wrap min-w-0 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-1.5 ${qkCol?'':'border-b bdr-line pb-2'}">
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          <button type="button" data-action="toggle-t1-sec" data-sec="quick" aria-expanded="${!qkCol}" data-tip="${qkCol?'Schnellzugriff ausklappen':'Schnellzugriff einklappen'}" class="btn w-8 h-8 sm:w-7 sm:h-7 p-0 text-xs font-black shrink-0">${qkCol?'▸':'▾'}</button>
          <button type="button" data-action="toggle-t1-sec" data-sec="quick" class="t1-hdr-title">
            <h3 class="text-sm sm:text-base font-extrabold cursor-pointer">Schnellzugriff</h3>
          </button>
          ${qkCol?`<span class="pill cursor-default text-[11px] py-0.5 px-2">${esc(activeQTabObj.l)}</span>`:''}
        </div>
        ${!qkCol?`<div class="flex items-center gap-1.5 shrink-0">${renderRtfToolbarHtml(true)}</div>`:''}
      </div>
      ${!qkCol?`<div class="flex flex-wrap gap-1.5">${QTABS.map(q=>`<button type="button" data-action="switch-qtab" data-qtab="${q.k}" class="btn text-xs py-1.5 sm:py-1 px-2.5 ${S.quickTab===q.k?'btn-pri':''}">${q.l}</button>`).join('')}</div>${QTABS.filter(q=>q.k===S.quickTab).map(q=>`<div contenteditable="true" data-qnote="${q.k}" data-ph="${esc(q.ph)}" class="inp w-full flex-1 resize-y text-xs sm:text-sm rtf-box min-h-[140px]">${toRtfHtml(S.combatNotes[q.k])}</div>`).join('')}`:''}
    </div>
  </section>`;
}

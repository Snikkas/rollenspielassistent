import {
  $, esc, toInt
} from './utils.js';
import {
  DUEL
} from './state.js';
import {
  durLabel
} from './fx.js';
import {
  icon
} from './icons.js';

export function renderDuelBanner(){
  const mount=$('duelBannerMount');
  if(!mount) return;
  const offers=(DUEL.damageOffers||[]).filter(Boolean);
  const stOffers=(DUEL.statusOffers||[]).filter(Boolean);
  if(!offers.length && !stOffers.length){
    mount.innerHTML='';
    return;
  }
  const chkBox=on=>`<span class="w-3.5 h-3.5 rounded-[4px] border inline-flex items-center justify-center shrink-0 ${on?'border-current':'bdr-line'}">${on?icon('check','w-2.5 h-2.5'):''}</span>`;
  const offerCards=offers.map(of=>{
    const p=String(of.pool||'lp').toLowerCase();
    const isStamina=p==='ap'||p==='map';
    const poolLbl=p==='mlp'?'mLP':p==='ap'?'AP':p==='map'?'mAP':'LP';
    const ovLbl=p==='ap'?'LP':'mLP';
    const curAmt=Math.max(0,toInt(of.editOpen?of.editAmount:of.amount,0));
    const thCls=of.thresholdLevel==='heavy'
      ?'st-tone-danger'
      :of.thresholdLevel==='medium'
        ?'st-tone-warn'
        :of.thresholdLevel==='light'
          ?'st-tone-warn'
          :'';
    const editBox=of.editOpen
      ?`<div class="flex items-center justify-between gap-2 p-2 rounded-xl st-subtle-box tabular">
          <span class="text-[11px] font-extrabold t-mut shrink-0">${isStamina?'Abzug':'Schaden'} (${poolLbl}):</span>
          <div class="flex items-center gap-1.5">
            <button type="button" data-action="combat-offer-step" data-id="${esc(of.offerId)}" data-d="-1" class="btn w-8 h-8 p-0 text-sm font-black">−</button>
            <input data-combat-offer-inp="${esc(of.offerId)}" type="text" inputmode="numeric" value="${curAmt}" class="inp w-14 text-center font-black py-1 px-1 tabular"/>
            <button type="button" data-action="combat-offer-step" data-id="${esc(of.offerId)}" data-d="1" class="btn w-8 h-8 p-0 text-sm font-black">+</button>
          </div>
        </div>`
      :'';
    const ovOn=of.apOverflowToLp!==false;
    const ovRow=isStamina
      ?`<button type="button" data-action="combat-offer-toggle-overflow" data-id="${esc(of.offerId)}" class="w-full text-left px-2 py-1.5 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1.5 ${ovOn?'st-tone-warn':'st-subtle-box t-mut'}">${chkBox(ovOn)}${icon('alertTriangle','w-3.5 h-3.5 shrink-0')}<span>${poolLbl}-Überlauf unter 0 → ×2 ${ovLbl}-Verlust anwenden</span></button>`
      :'';
    const attSt=Array.isArray(of.statusOffers)?of.statusOffers.filter(Boolean):[];
    const attStHtml=attSt.length?`<div class="space-y-1 pt-1.5 border-t bdr-line">
      <div class="text-[10px] font-black st-txt-info uppercase inline-flex items-center gap-1">${icon('sparkles','w-3 h-3')}<span>Mitgelieferte Statuseffekte:</span></div>
      ${attSt.map((st,sIdx)=>{
        const on=st.checked!==false;
        return `<button type="button" data-action="combat-offer-toggle-st" data-id="${esc(of.offerId)}" data-sidx="${sIdx}" class="w-full text-left px-2 py-1 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1.5 ${on?'st-tone-info':'st-subtle-box t-mut opacity-70'}">${chkBox(on)}<span aria-hidden="true">${esc(st.icon||'✨')}</span><span class="min-w-0 truncate">${esc(st.name||st.k)}${toInt(st.stacks,1)>1?` ×${toInt(st.stacks,1)}`:''} <span class="opacity-75 font-bold">(${esc(durLabel(st.durType||'phaseEnd',st.durN||1))})</span></span></button>`;
      }).join('')}
    </div>`:'';
    return `<div data-damage-offer="${esc(of.offerId)}" class="card duel-banner-card p-3 rounded-2xl space-y-2 min-w-0 ${isStamina?'is-warn':'is-danger'}">
      <div class="flex items-start justify-between gap-2 min-w-0">
        <div class="min-w-0 flex-1">
          <div class="text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 ${isStamina?'st-txt-warn':'st-txt-danger'}">${icon(isStamina?'zap':'sword','w-3 h-3')}<span>${isStamina?'Eingehender Ressourcen-Abzug':'Eingehender Schaden'}${of.targetName?` • ${esc(of.targetName)}`:''}</span></div>
          <div class="text-xs sm:text-sm font-black break-words leading-snug mt-0.5">${esc(of.attackerName||'Angreifer')} trifft <span class="st-txt-warn">${esc(of.zoneName||'Zone')}</span>: <span class="${isStamina?'st-txt-warn':'st-txt-danger'} tabular">−${curAmt} ${poolLbl}</span></div>
          ${of.thresholdLabel?`<div class="inline-block mt-1 px-2 py-0.5 rounded-md border text-[10px] font-black ${thCls}">${esc(of.thresholdLabel)}</div>`:''}
          ${of.formula?`<div class="text-[10px] t-mut break-words mt-0.5 tabular">${esc(of.formula)}</div>`:''}
        </div>
        <button type="button" data-action="combat-offer-decline" data-id="${esc(of.offerId)}" aria-label="Ablehnen" class="btn w-8 h-8 p-0 shrink-0">${icon('close','w-3.5 h-3.5')}</button>
      </div>
      ${ovRow}
      ${attStHtml}
      ${editBox}
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="combat-offer-accept" data-id="${esc(of.offerId)}" class="btn btn-ok flex-1 min-h-[36px] py-1.5 px-3 text-xs font-black inline-flex items-center justify-center gap-1">${icon('check','w-3.5 h-3.5')}<span>${isStamina?'Abzug übernehmen':'Schaden übernehmen'}</span></button>
        <button type="button" data-action="combat-offer-toggle-edit" data-id="${esc(of.offerId)}" class="btn min-h-[36px] py-1.5 px-2.5 text-xs font-extrabold inline-flex items-center gap-1 ${of.editOpen?'btn-pri':''}">${icon('edit','w-3.5 h-3.5')}<span>Anpassen</span></button>
        <button type="button" data-action="combat-offer-decline" data-id="${esc(of.offerId)}" class="btn min-h-[36px] py-1.5 px-2.5 text-xs font-bold inline-flex items-center gap-1">${icon('close','w-3.5 h-3.5')}<span>Ablehnen</span></button>
      </div>
    </div>`;
  }).join('');

  const statusOfferCards=stOffers.map(of=>{
    const entries=Array.isArray(of.entries)?of.entries:[];
    return `<div data-status-offer="${esc(of.offerId)}" class="card duel-banner-card is-info p-3 rounded-2xl space-y-2 min-w-0">
      <div class="flex items-start justify-between gap-2 min-w-0">
        <div class="min-w-0 flex-1">
          <div class="text-[10px] font-black uppercase tracking-wider st-txt-info inline-flex items-center gap-1">${icon('sparkles','w-3 h-3')}<span>Statuseffekt-Vorschlag${of.targetName?` • ${esc(of.targetName)}`:''}</span></div>
          <div class="text-xs sm:text-sm font-black break-words leading-snug mt-0.5">${esc(of.fromName||'Aktion')} setzt <span class="st-txt-info">„${esc(of.sourceName||'Effekt')}“</span> ein</div>
        </div>
        <button type="button" data-action="status-offer-decline" data-id="${esc(of.offerId)}" aria-label="Ablehnen" class="btn w-8 h-8 p-0 shrink-0">${icon('close','w-3.5 h-3.5')}</button>
      </div>
      <div class="space-y-1">
        ${entries.map((st,sIdx)=>{
          const on=st.checked!==false;
          return `<div class="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg border text-xs ${on?'st-tone-info':'st-subtle-box t-mut opacity-70'}">
            <button type="button" data-action="status-offer-toggle-entry" data-id="${esc(of.offerId)}" data-sidx="${sIdx}" class="text-left font-extrabold flex-1 min-w-0 cursor-pointer inline-flex items-center gap-1.5">${chkBox(on)}<span aria-hidden="true">${esc(st.icon||'✨')}</span><span class="truncate min-w-0">${esc(st.name||st.k)} <span class="text-[10px] opacity-80 font-bold">(${esc(durLabel(st.durType||'phaseEnd',st.durN||1))})</span></span></button>
            <div class="inline-flex items-center gap-1 shrink-0 tabular">
              <button type="button" data-action="status-offer-step" data-id="${esc(of.offerId)}" data-sidx="${sIdx}" data-d="-1" class="btn w-6 h-6 p-0 text-[10px] font-black">−</button>
              <span class="min-w-[1.5rem] text-center text-[11px] font-black">${Math.max(1,toInt(st.stacks,1))}×</span>
              <button type="button" data-action="status-offer-step" data-id="${esc(of.offerId)}" data-sidx="${sIdx}" data-d="1" class="btn w-6 h-6 p-0 text-[10px] font-black">+</button>
            </div>
          </div>`;
        }).join('')}
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-action="status-offer-accept" data-id="${esc(of.offerId)}" class="btn btn-ok flex-1 min-h-[36px] py-1.5 px-3 text-xs font-black inline-flex items-center justify-center gap-1">${icon('check','w-3.5 h-3.5')}<span>Übernehmen</span></button>
        <button type="button" data-action="status-offer-decline" data-id="${esc(of.offerId)}" class="btn min-h-[36px] py-1.5 px-2.5 text-xs font-bold inline-flex items-center gap-1">${icon('close','w-3.5 h-3.5')}<span>Ablehnen</span></button>
      </div>
    </div>`;
  }).join('');

  mount.innerHTML=offerCards+statusOfferCards;
}

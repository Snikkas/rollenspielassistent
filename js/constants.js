export const STORE_KEY='scherbensturm_v20', OLD_KEYS=Array.from({length:15},(_,i)=>'scherbensturm_v'+(19-i));
export const DEF_WEAPON_TAGS=[
  {name:'Aerodynamisch',desc:'Beim Werfen dieser Waffe verursachst du nicht abgeschwächten Schaden und hast keinen Nachteil auf Trefferwurf, der durch das Waffenwerfen normalerweise anfällt.'},
  {name:'Ausbalanciert (X)',desc:'Paradeversuche mit der Waffe haben X Vorteile.'},
  {name:'Blockfähig (X)',desc:'Diese Waffe kann blocken und hat dabei X Nachteil.'},
  {name:'Durchschlag (X)',desc:'Wird bei erfolgreichem Blocken gegen diese Waffe der Schaden vollständig negiert, so wird dennoch X Schaden verursacht.'},
  {name:'Einhändig',desc:'Für das Führen und Bedienen dieser Waffe wird nur eine Hand benötigt. (Zum Nachladen jedoch zwei.)'},
  {name:'Handlich',desc:'Diese Waffe kann im Handgemenge verwendet werden.'},
  {name:'Klobig (X)',desc:'X Nachteile auf Trefferwürfe bei Schüssen im verwickelten Nahkampf, beim Reiten oder in anderweitig eingeschränkten Raumverhältnissen.'},
  {name:'Langsam (X)',desc:'Abwehrversuche gegen diese Waffe haben X Vorteile.'},
  {name:'Leise (X)',desc:'Tests, um dich zu entdecken, auf Grundlage des Geräusches des Angriffs, sind um X Nachteile erschwert.'},
  {name:'Massiv',desc:'Du benutzt [ST] für Trefferwürfe anstelle von [PR].'},
  {name:'Mehrfachschuss (X)',desc:'Bei einem Treffer mit dieser Fernkampfwaffe wird alle X EG +1 zusätzlicher Schaden addiert (z. B. bei 4 EG mit Mehrfachschuss (2): +2 Bonusschaden, da 2×2 EG hineinpassen).'},
  {name:'Mobiler Schütze (X)',desc:'Würden Nachteile durch das Angreifen im Nahkampf oder beim Reiten anfallen, werden diese um X verringert.'},
  {name:'Nicht parierbar',desc:'Erfolgreiches Parieren gegen diese Waffe wird wie Blocken mit einem blockfähigen Gegenstand behandelt. (ggf. Rüstungsabzug kommt dann bei Trefferzonen)'},
  {name:'Reichweite (X)',desc:'Deine Nahkampfreichweite ist um X m erhöht.'},
  {name:'Schnell (X)',desc:'Gegnerische Abwehrversuche gegen die Waffe sind um X Nachteil erschwert.'},
  {name:'Schwere Deckung (X)',desc:'Trefferwürfe mit der Waffe aus Deckung heraus sind um X Nachteile erschwert.'},
  {name:'Tödlich (X)',desc:'Die kritische Ziffer ist um X erhöht.'},
  {name:'Überschlagend (X)',desc:'Parade- und Blockentests haben gegen diese Waffe X Nachteile.'},
  {name:'Unhandlich (X)',desc:'Diese Waffe hat X Nachteile auf Paradeversuche.'},
  {name:'Verborgen (X)',desc:'Auf einen Test zum Verstecken oder Verbergen der Waffe erhältst du 1 Vorteil (bzw. X Vorteile).'},
  {name:'Verhaken (X)',desc:'Paradeversuche gegen diese Waffe haben X Nachteil.'},
  {name:'Verheerend (X)',desc:'Bei einem Treffer mit mehr als 5 EG oder mehr verursacht diese Waffe +X Schaden.'},
  {name:'Vielseitig (X)',desc:'Kann sowohl einhändig als auch zweihändig geführt werden. (Zweihändiges Führen erhöht den verursachten Stichschaden um X.)'},
  {name:'Weitereichende Klinge',desc:'Bei schneidenden Angriffen ohne „Zweiter Griff“ attackierst du immer in einem 45° Winkel (meistens sind also 2-3 Felder betroffen).'},
  {name:'Wuchtklinge',desc:'Bei einem Treffer mit der Waffe wird Einschlag-Schnittschaden verursacht.'},
  {name:'Beidhändig',desc:'Du kannst als Schnellaktion die Waffe in der Mitte auseinander drehen, um in jeder Hand einen Teil der Waffe zu führen. Dabei verlierst du „Reichweite (1)“.'},
  {name:'Schwungvoll (X)',desc:'+X auf das Würfelergebnis. (Nach einem Würfelwurf wird das Ergebnis der geworfenen Zahl um +X erhöht.)'},
  {name:'Wuchtpieke',desc:'Bei einem Treffer mit der Waffe wird Einschlag-Stichschaden verursacht.'},
  {name:'Zweiter Griff',desc:'Stoßende Attacken mit der Waffe ignorieren die Reichweite(1)- und Langsam(1)-Eigenschaften.'}
].sort((a,b)=>a.name.localeCompare(b.name,'de'));
export const DEF_ARMOR_TAGS=[
  {name:'Überwurf',desc:'Diese Rüstung kann üblicherweise mit anderen Rüstungsteilen kombiniert werden, die dieselbe Körperzone abdecken.'},
  {name:'Warm',desc:'+1 Vorteil bei Tests gegen Kälte.'},
  {name:'Wasserundurchlässig',desc:'Kann effektiv vor Regen schützen.'}
].sort((a,b)=>a.name.localeCompare(b.name,'de'));
export const ATTRS=[{k:'ST',n:'Stärke',g:'ST_KO'},{k:'KO',n:'Konstitution',g:'ST_KO'},{k:'PR',n:'Präzision',g:'PR_GW'},{k:'GW',n:'Gewandtheit',g:'PR_GW'},{k:'WA',n:'Wahrnehmung',g:'WA_IN'},{k:'IN',n:'Intelligenz',g:'WA_IN'},{k:'AU',n:'Ausdruck',g:'AU_WK'},{k:'WK',n:'Willenskraft',g:'AU_WK'}];
export const DEF_ATTR_COLS={ST_KO:'#d97777',PR_GW:'#6eb888',WA_IN:'#6aa3d8',AU_WK:'#a58ad6'};
export const ATTR_GROUPS=[{k:'ST_KO',l:'ST & KO (Körper)'},{k:'PR_GW',l:'PR & GW (Geschick)'},{k:'WA_IN',l:'WA & IN (Verstand)'},{k:'AU_WK',l:'AU & WK (Geist)'}];
export const STATUS_DEFS=[
  {k:'gestaerkt',name:'Gestärkt',isPos:true,group:'ST_KO',attrs:['ST','KO'],appliesToScaling:true,statKey:'dmgInPhys',statLbl:'eintr. phys. Schaden',baseStat:-1,baseAdv:1,hasIniChoice:false,desc:'Verringert erlittenen physischen Schaden um 1 pro Stapel. Du hast +1 Test- und Skalierungs-Vorteil pro Stapel auf alle ST- und KO-Tests und -Skalierungen.'},
  {k:'geschwaecht',name:'Geschwächt',isPos:false,group:'ST_KO',attrs:['ST','KO'],appliesToScaling:true,statKey:'dmgInPhys',statLbl:'eintr. phys. Schaden',baseStat:1,baseAdv:1,hasIniChoice:false,desc:'Erhöht erlittenen physischen Schaden um 1 pro Stapel. Du hast +1 Test- und Skalierungs-Nachteil pro Stapel auf alle ST- und KO-Tests und -Skalierungen.'},
  {k:'beweglich',name:'Beweglich',isPos:true,group:'PR_GW',attrs:['PR','GW'],appliesToScaling:true,statKey:'bst',statLbl:'BSt',baseStat:1,baseAdv:1,hasIniChoice:false,desc:'Deine Bewegungen sind um 1 Bewegungsstufe (+1 BSt) pro Stapel erhöht. Du hast +1 Test- und Skalierungs-Vorteil pro Stapel auf alle PR- und GW-Tests und -Skalierungen.'},
  {k:'eingeschraenkt',name:'Eingeschränkt',isPos:false,group:'PR_GW',attrs:['PR','GW'],appliesToScaling:true,statKey:'bst',statLbl:'BSt',baseStat:-1,baseAdv:1,hasIniChoice:false,desc:'Deine Bewegungen sind um 1 Bewegungsstufe (−1 BSt) pro Stapel verringert. Du hast +1 Test- und Skalierungs-Nachteil pro Stapel auf alle PR- und GW-Tests und -Skalierungen.'},
  {k:'konzentriert',name:'Konzentriert',isPos:true,group:'WA_IN',attrs:['WA','IN'],appliesToScaling:true,statKey:'ini',statLbl:'Initiative',baseStat:10,baseAdv:1,hasIniChoice:true,desc:'Du hast +10, ±0 oder −10 Initiative nach eigener Wahl beim Erhalt (pro Stapel). Du hast +1 Test- und Skalierungs-Vorteil pro Stapel auf alle WA- und IN-Tests und -Skalierungen.'},
  {k:'abgelenkt',name:'Abgelenkt',isPos:false,group:'WA_IN',attrs:['WA','IN'],appliesToScaling:true,statKey:'ini',statLbl:'Initiative',baseStat:10,baseAdv:1,hasIniChoice:true,desc:'Du hast +10, ±0 oder −10 Initiative nach eigener Wahl beim Erhalt (pro Stapel). Du hast +1 Test- und Skalierungs-Nachteil pro Stapel auf alle WA- und IN-Tests und -Skalierungen.'},
  {k:'entschlossen',name:'Entschlossen',isPos:true,group:'AU_WK',attrs:['AU','WK'],appliesToScaling:true,statKey:'dmgInMent',statLbl:'eintr. ment. Schaden',baseStat:-1,baseAdv:1,hasIniChoice:false,desc:'Verringert erlittenen mentalen Schaden um 1 pro Stapel. Du hast +1 Test- und Skalierungs-Vorteil pro Stapel auf alle AU- und WK-Tests und -Skalierungen.'},
  {k:'verunsichert',name:'Verunsichert',isPos:false,group:'AU_WK',attrs:['AU','WK'],appliesToScaling:true,statKey:'dmgInMent',statLbl:'eintr. ment. Schaden',baseStat:1,baseAdv:1,hasIniChoice:false,desc:'Erhöht erlittenen mentalen Schaden um 1 pro Stapel. Du hast +1 Test- und Skalierungs-Nachteil pro Stapel auf alle AU- und WK-Tests und -Skalierungen.'},
  {k:'unruhe',name:'Unruhe',extended:true,stackable:true,isPos:false,group:'AU_WK',accent:'#818cf8',attrs:[],statKey:null,statLbl:'',baseStat:0,baseAdv:0,hasIniChoice:false,summaryBadge:'Rast: −2 mLP, −1 Stapel (keine mLP-Reg.)',desc:'Du kannst bei einer erholsamen Rast keine mLP regenerieren und verlierst stattdessen 2 mLP. Jede erholsame Rast baut automatisch 1 Stapel Unruhe ab; erst wenn alle Stapel entfernt sind, ist der Effekt weg und du regenerierst wieder normal.'},
  {k:'nass',name:'Nass',extended:true,stackable:false,isPos:false,group:'WA_IN',accent:'#38bdf8',attrs:[],statKey:null,statLbl:'',baseStat:0,baseAdv:0,hasIniChoice:false,summaryBadge:'+1 Blitzschaden • Nachteil vs. Blitz',desc:'Nasse Ziele erleiden 1 zusätzlichen Schaden durch Blitzschaden und haben Nachteile auf direkte Tests durch verursachte Blitzeffekte.'},
  {k:'schock',name:'Schock',extended:true,stackable:false,isPos:false,group:'PR_GW',accent:'#facc15',attrs:['ST','PR','GW'],statKey:null,statLbl:'',baseStat:0,baseAdv:1,hasIniChoice:false,summaryBadge:'−1N auf ST/PR/GW',desc:'Du hast einen Nachteil auf ST-, PR- und GW-Tests bis zum Ende deines nächsten Zuges.'},
  {k:'leidenschaft',name:'Leidenschaft',extended:true,stackable:true,isPos:true,group:'AU_WK',accent:'#f97316',attrs:[],statKey:null,statLbl:'',baseStat:0,baseAdv:0,hasIniChoice:false,summaryBadge:'Bestandener Test: −1 Stapel → +1 EG (1×/Test)',desc:'Du kannst direkt nachdem du einen Test bestanden hast, einen Stapel verbrauchen, um die Erfolgsgrade bei einem Test um 1 zu erhöhen. (Nur einmal pro Test)'},
  {k:'schmerz',name:'Schmerz',extended:true,stackable:false,isPos:false,group:'ST_KO',accent:'#f43f5e',attrs:[],allTestsAdv:true,statKey:null,statLbl:'',baseStat:0,baseAdv:1,hasIniChoice:false,summaryBadge:'−1N auf alle Tests',desc:'Du hast auf alle Tests einen Nachteil.'},
  {k:'gepflegt',name:'Gepflegt',extended:true,stackable:true,isPos:true,group:'ST_KO',accent:'#10b981',attrs:[],statKey:null,statLbl:'',baseStat:0,baseAdv:0,hasIniChoice:false,summaryBadge:'Rast: −1 Stapel → 2× LP-Regen & Verwundungsheilung',desc:'Bei deiner nächsten erholsamen Rast verbrauchst du 1 Stapel, um während der Rast die Regeneration von LP und den Heilungsfortschritt von Verwundungen zu verdoppeln.'},
  {k:'getroestet',name:'Getröstet',extended:true,stackable:true,isPos:true,group:'AU_WK',accent:'#6366f1',attrs:[],statKey:null,statLbl:'',baseStat:0,baseAdv:0,hasIniChoice:false,summaryBadge:'Rast: −1 Stapel → 2× mLP-Regen & Traumaheilung',desc:'Bei deiner nächsten erholsamen Rast verbrauchst du 1 Stapel, um während der Rast die Regeneration von mLP und den Heilungsfortschritt von Traumata zu verdoppeln.'},
  {k:'wehrlos',name:'Wehrlos',extended:true,stackable:false,isPos:false,group:'ST_KO',accent:'#ef4444',attrs:[],statKey:null,statLbl:'',baseStat:0,baseAdv:0,hasIniChoice:false,summaryBadge:'Keine Aktionen einsetzbar',desc:'Du kannst keine Aktionen einsetzen.'},
  {k:'flink',name:'Flink',extended:true,stackable:true,isPos:true,group:'PR_GW',accent:'#06b6d4',attrs:[],statKey:null,statLbl:'',baseStat:0,baseAdv:0,hasIniChoice:false,summaryBadge:'Trefferwürfe gegen dich: +X Test-Nachteile',desc:'Flink(X): Trefferwürfe gegen dich haben X Test-Nachteile.'},
  {k:'erschoepfung',name:'Erschöpfung',extended:true,stackable:true,isPos:false,group:'ST_KO',accent:'#f43f5e',attrs:[],statKey:'lpMaxCap',statLbl:'Max-LP',baseStat:-1,baseAdv:0,hasIniChoice:false,summaryBadge:'Max-LP −X (frei nach erholsamer Rast)',desc:'Erschöpfung(X): Deine maximalen LP sind um X reduziert und können üblicherweise erst durch eine erholsame Rast wieder freigegeben werden, damit sie ausheilbar sind. (Jederzeit manuell anpassbar oder durch Kräfte beeinflussbar.)'},
  {k:'ermuedung',name:'Ermüdung',extended:true,stackable:true,isPos:false,group:'AU_WK',accent:'#818cf8',attrs:[],statKey:'mlpMaxCap',statLbl:'Max-mLP',baseStat:-1,baseAdv:0,hasIniChoice:false,summaryBadge:'Max-mLP −X (frei nach erholsamer Rast)',desc:'Ermüdung(X): Deine maximalen mLP sind um X reduziert und können üblicherweise erst durch eine erholsame Rast wieder freigegeben werden, damit sie ausheilbar sind. (Jederzeit manuell anpassbar oder durch Kräfte beeinflussbar.)'}
];
export const SYSTEM_ICON_DEFS=[
  ...STATUS_DEFS.map(d=>({key:`status_${d.k}`,group:'status',groupLabel:'Statuseffekte',label:d.name,statusKey:d.k,isPos:Boolean(d.isPos)}))
];
export const DEFAULT_SYSTEM_ICON_SVGS={
  status_gestaerkt:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6l7-3z" fill="#34d399" fill-opacity=".18"/><path d="M9 13l3-3 3 3M12 10v6"/></svg>`,
  status_geschwaecht:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6l7-3z" fill="#fb7185" fill-opacity=".16"/><path d="M13 6l-2.5 4.5H14L11 16"/></svg>`,
  status_beweglich:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M13.5 2.5L5.5 13h6l-1 8.5L18.5 11h-6l1-8.5z" fill="#34d399" fill-opacity=".2"/></svg>`,
  status_eingeschraenkt:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><rect x="3.5" y="9.5" width="7" height="5" rx="2.5" fill="#fb7185" fill-opacity=".16"/><rect x="13.5" y="9.5" width="7" height="5" rx="2.5" fill="#fb7185" fill-opacity=".16"/><path d="M9 12h6M5 5l14 14"/></svg>`,
  status_konzentriert:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" fill="#34d399" fill-opacity=".16"/><circle cx="12" cy="12" r="2.8" fill="#34d399"/></svg>`,
  status_abgelenkt:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" fill="#fb7185" fill-opacity=".14"/><circle cx="12" cy="12" r="2.3"/><path d="M4 4l16 16"/></svg>`,
  status_entschlossen:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M3.5 17.5L5 7.5l4.5 4 2.5-5.5 2.5 5.5 4.5-4 1.5 10z" fill="#34d399" fill-opacity=".2"/><path d="M4.5 20h15"/></svg>`,
  status_verunsichert:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M3.5 17.5L5 8l4 3.5L12 6l3 5.5L19 8l1.5 9.5z" fill="#fb7185" fill-opacity=".16"/><path d="M12 10.5v3.5M12 16.6h.01M4.5 20h15"/></svg>`,
  status_unruhe:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M18.5 14.5A6.5 6.5 0 0 1 9.5 5.5a6.5 6.5 0 1 0 9 9z" fill="#818cf8" fill-opacity=".2"/><path d="M14.5 4.5l1.5 2-1.5 2M18 6.5l1.5 2-1.5 2"/></svg>`,
  status_nass:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M12 3.2C9.5 7 6 10.5 6 14.2a6 6 0 0 0 12 0C18 10.5 14.5 7 12 3.2z" fill="#38bdf8" fill-opacity=".22"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/></svg>`,
  status_schock:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#facc15" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M13.5 2.5L5.5 13h6l-1 8.5L18.5 11h-6l1-8.5z" fill="#facc15" fill-opacity=".24"/></svg>`,
  status_leidenschaft:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#f97316" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M12.5 2.8c1.5 3.3 5.2 5.4 5.2 10.2a5.7 5.7 0 0 1-11.4 0c0-2.6 1.4-4.7 2.8-6.2 0 1.8 1.1 2.7 1.7 2.7-.4-2.8.5-5 1.7-6.7z" fill="#f97316" fill-opacity=".24"/><path d="M12 11.8c1.1 1.7 2.5 3 2.5 5a2.5 2.5 0 0 1-5 0c0-1.3.8-2.3 1.5-3.2.2.8.7 1.1 1 1.1z" fill="#fde047" stroke="none"/></svg>`,
  status_schmerz:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#f43f5e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M12 3l2.2 4.8 5.3-.5-3.1 4.2 3.1 4.2-5.3-.5L12 20l-2.2-4.8-5.3.5 3.1-4.2-3.1-4.2 5.3.5L12 3z" fill="#f43f5e" fill-opacity=".2"/><path d="M12 8.5v4.2M12 15.6h.01"/></svg>`,
  status_gepflegt:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M19.5 12.6c0 4.4-7.5 8.4-7.5 8.4s-7.5-4-7.5-8.4a4.4 4.4 0 0 1 7.5-3.1 4.4 4.4 0 0 1 7.5 3.1z" fill="#10b981" fill-opacity=".2"/><path d="M12 10.5v4.5M9.75 12.75h4.5"/></svg>`,
  status_getroestet:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#6366f1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M19.5 12.6c0 4.4-7.5 8.4-7.5 8.4s-7.5-4-7.5-8.4a4.4 4.4 0 0 1 7.5-3.1 4.4 4.4 0 0 1 7.5 3.1z" fill="#6366f1" fill-opacity=".2"/><path d="M12 9.8l.9 2 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.5 2.1-.3z" fill="#6366f1" fill-opacity=".45"/></svg>`,
  status_wehrlos:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6l7-3z" fill="#ef4444" fill-opacity=".16"/><path d="M5 5l14 14"/></svg>`,
  status_flink:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#06b6d4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M4 8h10a2.5 2.5 0 1 0-2.5-2.5M4 13h13.5a2.5 2.5 0 1 1-2.5 2.5M4 18h6.5"/></svg>`,
  status_erschoepfung:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#f43f5e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><rect x="3" y="7" width="16" height="10" rx="2" fill="#f43f5e" fill-opacity=".16"/><path d="M21 10v4M7 10v4M10 12h4"/></svg>`,
  status_ermuedung:(cls)=>`<svg viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls} shrink-0 pointer-events-none"><path d="M18.5 14.5A6.5 6.5 0 0 1 9.5 5.5a6.5 6.5 0 1 0 9 9z" fill="#818cf8" fill-opacity=".18"/><path d="M4 4l16 16"/></svg>`
};
export const DEF_SEC_COLS={lp:'#f43f5e',ini:'#f59e0b',mlp:'#818cf8',ap:'#fde047',map:'#38bdf8'};
export const STATUS_DUR_TYPES=[
  {k:'default',l:'Standard des Effekts behalten',hasN:false},
  {k:'manual',l:'Ohne Timer (∞ / manuell)',hasN:false},
  {k:'turnEnd',l:'Bis Ende von X Zügen',hasN:true},
  {k:'turnStart',l:'Bis Anfang von X Zügen',hasN:true},
  {k:'phaseEnd',l:'Bis Rundenende (diese Runde)',hasN:false},
  {k:'phases',l:'Bis Ende von X Runden',hasN:true},
  {k:'phaseStart',l:'Bis Anfang von X Runden',hasN:true},
  {k:'nextOwnTurn',l:'Bis Ende des nächsten Zugs',hasN:false},
  {k:'pauseStart',l:'Bis Anfang der nächsten Pause',hasN:false},
  {k:'pauseEnd',l:'Bis Ende der nächsten Pause',hasN:false},
  {k:'restStart',l:'Bis Anfang der nächsten Erholsamen Rast',hasN:false},
  {k:'restEnd',l:'Bis Ende der nächsten Erholsamen Rast',hasN:false}
];
export const CUSTOM_STATUS_TEMPLATES=[
  {
    tplId:'mal_des_firmaments',
    name:'Mal des Firmaments',
    polarity:'neg',
    icon:'🌌',
    color:'#a855f7',
    stackable:true,
    maxStacksExpr:'',
    stackDecayMode:'decay_one',
    isResource:false,
    desc:'Entferne am Ende deines Zuges einen Stapel von Mal des Firmaments von dir selbst. Solange du mindestens einen Stapel hast, hast du einen Nachteil auf alle Trefferwürfe. Pro Stapel hast du einen Nachteil bei Tests gegen Magie (Kosmos), die gegen dich gerichtet sind.',
    modules:[
      {type:'roll_mod',kind:'dis',val:1,perStack:false,scope:'hit',situational:false,sitLabel:''},
      {type:'roll_mod',kind:'dis',val:1,perStack:true,scope:'all',situational:true,sitLabel:'Gegen Magie (Kosmos)'},
      {type:'trigger',event:'turnEnd',action:'mod_stacks',delta:-1,expr:'-1',note:'Am Zugende −1 Stapel'}
    ]
  },
  {
    tplId:'regeneration',
    name:'Regeneration',
    polarity:'pos',
    icon:'💚',
    color:'#10b981',
    stackable:false,
    maxStacksExpr:'1',
    stackDecayMode:'refresh_all',
    isResource:false,
    desc:'Zum Beginn deines Zuges erhältst du LP- und mLP-Heilung in Höhe deiner Regeneration.',
    modules:[
      {type:'trigger',event:'turnStart',action:'heal',res:'lp_mlp_regen',expr:'LP-Regen',overMax:false,note:'Heilung in Höhe der LP- & mLP-Regeneration'}
    ]
  },
  {
    tplId:'frost',
    name:'Frost',
    polarity:'neg',
    icon:'❄️',
    color:'#38bdf8',
    stackable:true,
    maxStacksExpr:'',
    stackDecayMode:'decay_one',
    isResource:false,
    desc:'Frost(X): Am Ende deines Zuges erleidest du X Kälteschaden. Dann entfernst du einen Stapel. Du hast pro Stapel einen Nachteil auf alle PR- und GW-basierten Tests.',
    modules:[
      {type:'trigger',event:'turnEnd',action:'damage',res:'lp',expr:'X',dmgType:'Kälte',useProtection:true,note:'Erleidet X Kälteschaden'},
      {type:'trigger',event:'turnEnd',action:'mod_stacks',delta:-1,expr:'-1',note:'Entfernt 1 Stapel am Zugende'},
      {type:'roll_mod',kind:'dis',val:1,perStack:true,scope:'attr',attrKey:'PR',attrKeys:['PR','GW'],situational:false,sitLabel:''}
    ]
  },
  {
    tplId:'verstaerkung',
    name:'Verstärkung',
    polarity:'pos',
    icon:'⚔️',
    color:'#10b981',
    stackable:true,
    maxStacksExpr:'',
    stackDecayMode:'refresh_all',
    isResource:false,
    desc:'Tätigst du einen Angriff, so verursachen deine Treffer X mehr Schaden.',
    modules:[
      {type:'damage_mod',dir:'outgoing',pool:'all',val:1,perStack:true,dmgTypes:''}
    ]
  },
  {
    tplId:'aufgedreht',
    name:'Aufgedreht',
    polarity:'neutral',
    icon:'🌀',
    color:'#06b6d4',
    stackable:true,
    maxStacksExpr:'floor(GW/10)',
    stackDecayMode:'refresh_all',
    isResource:true,
    desc:'Dies ist eine Ressource für [Aktions-/Kraftname]. Du kannst bis zu GW/10 Stapel aktiv haben. Nur die Dauer des neuesten Stapels zählt, aber wenn sie ausläuft, verlierst du alle Stapel.',
    modules:[]
  },
  {
    tplId:'blenden',
    name:'Blenden',
    polarity:'neg',
    icon:'👁️‍🗨️',
    color:'#f59e0b',
    stackable:false,
    maxStacksExpr:'1',
    stackDecayMode:'refresh_all',
    isResource:false,
    desc:'Ein geblendetes Ziel erleidet 2 Nachteile auf alle sichtbasierten Tests. Ein Charakter kann am Ende jedes seiner Züge versuchen, den Zustand abzuschütteln. Hierzu wird ein WK-basierter Test gegen die Schwierigkeit 50 fällig. Gelingt dieser nicht, ist das Ziel noch immer geblendet. In darauffolgenden Tests hierfür hat das Ziel jedoch für jeden misslungenen Test einen Vorteil, bis er erfolgreich war.',
    modules:[
      {type:'roll_mod',kind:'dis',val:2,perStack:false,scope:'all',situational:true,sitLabel:'Sichtbasierter Test'},
      {type:'shake_off',event:'turnEnd',attrKey:'WK',diff:50,advPerFail:1,removeMode:'all'}
    ]
  },
  {
    tplId:'tapferkeit',
    name:'Tapferkeit',
    polarity:'pos',
    icon:'🧠',
    color:'#818cf8',
    stackable:true,
    maxStacksExpr:'',
    stackDecayMode:'refresh_all',
    isResource:false,
    desc:'Du senkst den erlittenen mLP-Schaden um X.',
    modules:[
      {type:'damage_mod',dir:'incoming',pool:'mlp',val:-1,perStack:true,dmgTypes:''}
    ]
  },
  {
    tplId:'schutz',
    name:'Schutz',
    polarity:'pos',
    icon:'🛡️',
    color:'#34d399',
    stackable:true,
    maxStacksExpr:'',
    stackDecayMode:'refresh_all',
    isResource:false,
    desc:'Du senkst den erlittenen LP-Schaden um X.',
    modules:[
      {type:'damage_mod',dir:'incoming',pool:'lp',val:-1,perStack:true,dmgTypes:''}
    ]
  },
  {
    tplId:'vorsicht',
    name:'Vorsicht',
    polarity:'pos',
    icon:'⚖️',
    color:'#38bdf8',
    stackable:false,
    maxStacksExpr:'1',
    stackDecayMode:'refresh_all',
    isResource:false,
    desc:'Du würfelst zweimal für deine Tests. Das niedrigere Würfelergebnis zählt.',
    modules:[
      {type:'roll_twice',pick:'lowest',scope:'all'}
    ]
  },
  {
    tplId:'arroganz',
    name:'Arroganz',
    polarity:'neg',
    icon:'👑',
    color:'#f43f5e',
    stackable:false,
    maxStacksExpr:'1',
    stackDecayMode:'refresh_all',
    isResource:false,
    desc:'Du würfelst zweimal für deine Tests. Das höhere Würfelergebnis zählt.',
    modules:[
      {type:'roll_twice',pick:'highest',scope:'all'}
    ]
  }
];
export const SEC_META={lp:'LP • Lebenspunkte',ini:'Ini • Initiative',mlp:'mLP • Mentale LP',ap:'AP • Ausdauerpunkte',map:'mAP • Mentale Ausdauerpunkte',cres:'Benutzerdefinierte Ressource'};
export const DEF_MAIN_ARTS=['Vollaktion','Hauptaktion','Schnellaktion','Freiaktion','Übergreifende Aktion','Einsatz'];
export const DEF_ACTION_SUBS=['Reaktion','Sofortaktion','Fokusaktion'];
export const ACTION_WEIGHTS={Vollaktion:1,Hauptaktion:0.6,Schnellaktion:0.4,Freiaktion:0,'Übergreifende Aktion':1,Einsatz:0};
export const PW_ACTION_WEIGHT_LABELS={Vollaktion:'1',Hauptaktion:'0.6',Schnellaktion:'0.4',Freiaktion:'0','Übergreifende Aktion':'>1',Einsatz:'Zeit'};
export const DEF_PW_TAGS=['Abwehr','Angriff','Berührungsangriff','Bewegung','Eigenschaft','Unterstützung','Wurfmanipulation','Zauber'];
export const PW_ACTION_TIPS={
  'Vollaktion':'Eine langwierige Aktion, die deinen gesamten Zug verbraucht (1). Du kannst keine Hauptaktion und keine Schnellaktion mehr in derselben Runde einsetzen.',
  'Hauptaktion':'Deine hauptsächliche Handlung für diese Runde (0.6). Pro Zug ist maximal eine Hauptaktion möglich (zusammen mit einer Schnellaktion).',
  'Schnellaktion':'Eine schnelle Aktion, die zusätzlich zu deiner Hauptaktion ausgeführt werden kann (0.4). Du kannst pro Zug auch 2 Schnellaktionen einsetzen.',
  'Freiaktion':'Eine blitzschnelle Aktion, die kaum Zeit verbraucht (0). Du kannst während deines Zuges beliebig viele Freiaktionen einsetzen.',
  'Übergreifende Aktion':'Diese Aktion braucht so viel Zeit (>1), dass sie über mehrere Runden hinweg in einzelnen Teilaktionen ausgeführt werden muss.',
  'Einsatz':'Diese Aktion benötigt so viel Zeit und Aufwand, dass sie üblicherweise nicht für Kampfsituationen geeignet ist.',
  'Reaktion':'Du kannst diese Aktion außerhalb deines Zuges einsetzen, wenn bestimmte Umstände eintreten.',
  'Sofortaktion':'Du kannst diese Aktion jederzeit einsetzen — auch außerhalb deines Zuges und sogar innerhalb laufender Aktionen.',
  'Fokusaktion':'Diese Aktion benötigt zusätzliche vorangegangene Handlungen, bevor sie einsetzbar ist.',
  'Eigenschaft':'Dies ist eine passive Befähigung.',
  'Abwehrreaktion':'Du kannst pro Trefferversuch nur eine Abwehrreaktion einsetzen (z. B. Ausweichen, Parieren oder Blocken).',
  'Wurfmanipulation':'Nur einsetzbar, wenn soeben ein Wurf ausgeführt wurde, an dem du beteiligt bist (vor Ausführung der Konsequenzen). Pro Wurf ist insgesamt nur eine Wurfmanipulation erlaubt.',
  'Limitiert':'Diese Aktion unterliegt einer Nutzungsbegrenzung (z. B. 1× pro Runde oder 1× pro Spielrunde).',
  'Überbrückung':'Du kannst entscheiden, dass die Effekte dieser Aktion stattdessen für die Dauer der nächsten Runde aktiv sind.',
  'Duplikat':'Dieses Augment kann mehrmals erworben werden.',
  'Upgrade':'Erweitert oder verbessert eine bestehende Aktion bzw. Kraft (nach Spielleiter-Absprache bei generischen Augmenten).'
};
export const DEF_USERES=['ap','map'];
export const DEF_DMG_TYPES=['Schnitt','Durchstoß','Einschlag','Blitz','Feuer','Energie','Säure','Explosion'];
export const DEF_MLP_DMG_TYPES=['Stress','Angst','Seele'];
export const TR_DEFS=[{i:0,b:5,sp:2,msp:0},{i:1,b:5,sp:2,msp:0},{i:2,b:5,sp:3,msp:0},{i:3,b:5,sp:3,msp:0},{i:4,b:5,sp:4,msp:0},{i:5,b:5,sp:4,msp:0}];
export const SK_CATS={marginal:{l:'Marginal',s:[0,1,1,2,2]},fundamental:{l:'Fundamental',s:[0,2,2,3,3]},grandios:{l:'Grandios',s:[0,3,2,3,4]}};
export const SK_RANKS=[{r:0,n:'Ungelernt',b:0},{r:1,n:'Novize',b:10},{r:2,n:'Geselle',b:15},{r:3,n:'Experte',b:20},{r:4,n:'Meister',b:30}];
export const SK_CAT_SHORT={marginal:'Marg.',fundamental:'Fund.',grandios:'Grand.'};
export const PW_TIERS={
  basisaktion:{
    l:'Basisaktion',
    tierTag:'Basis',
    full:'Basisaktion: 0 SP',
    sp:0,
    msp:0,
    shortDesc:'Allgemeine Grundmanöver, die jedem Charakter kostenfrei zur Verfügung stehen.',
    traits:['kostenfrei (0 SP)','grundlegende Spielmechanik'],
    examples:['Standard-Bewegung, Deckung suchen, einfache Kampfmanöver'],
    balancing:'Basisaktionen stellen die gemeinsamen Grundmöglichkeiten dar und kosten keine Steigerungspunkte.'
  },
  marginal:{
    l:'Options',
    tierTag:'Tier 1',
    full:'Tier 1 · Options: 1 SP',
    sp:1,
    msp:0,
    shortDesc:'Zusätzliche taktische Optionen — entweder abgeschwächte Versionen von Core-Kräften oder an besondere Umstände geknüpft.',
    traits:['abgeschwächt, aber nützlich','situationell gut'],
    examples:[
      'Ein kleiner, schneller Feuerball, der einem nahkampforientierten Charakter eine Fernkampf-Option gibt',
      'Ein Angriff, der besonders gut gegen fliegende Ziele ist',
      'Eine Abwehr speziell gegen Feuerschaden'
    ],
    balancing:'Nie so gut, dass sie regelmäßig verwendet werden — immer besondere Umstände machen sie zur bevorzugten Wahl. Diese Umstände müssen aber realistisch auftreten, damit die Kraft nicht zu selten nützlich ist.'
  },
  fundamental:{
    l:'Core',
    tierTag:'Tier 2',
    full:'Tier 2 · Core: 2 SP',
    sp:2,
    msp:0,
    shortDesc:'Grundlegende Werkzeuge für den regelmäßigen Einsatz — simpel, gut und zuverlässig, oft in nahezu jeder Runde genutzt.',
    traits:['simpel, erfüllen eine klare Aufgabe','zuverlässig einsetzbar','gut'],
    examples:[
      'Ein Schuss mit gutem Schaden',
      'Eine Eigenschaft, die zusätzliche Lebenspunkte gibt',
      'Eine Aktion zum Blocken mit Telekinese-Magie'
    ],
    balancing:'Stellen das grundlegende Power-Level (Benchmark) dar, an dem sich das Balancing aller anderen Tiers orientiert. Möglichst simpel halten und eine klare Rolle zuverlässig erfüllen.'
  },
  exzeptionell:{
    l:'Ace',
    tierTag:'Tier 3',
    full:'Tier 3 · Ace: 3 SP',
    sp:3,
    msp:0,
    shortDesc:'Das Ass im Ärmel eines Charakters — übersteigt die Stärke von Core-Kräften, ist aber stets an spürbare Einschränkungen gebunden.',
    traits:['starker Effekt mit starken Einschränkungen'],
    examples:[
      'Ein großer Feuerball, der den Zauberer erschöpft zurücklässt',
      'Ein brutaler Angriff, der über mehrere Runden angesammelten Zorn entfesselt',
      'Eine Eigenschaft, die einmal pro Tag verhindert, dass die LP auf 0 sinken'
    ],
    balancing:'Wie Tier 1 keine regelmäßige Anwendung. Die erhöhte Stärke muss immer an Einschränkungen gekoppelt sein: Kosten (z. B. AP, mAP), Voraussetzungen (z. B. Vorarbeit über Ressource/Statuseffekt), Limitierungen (z. B. Cooldowns) oder Nebenwirkungen (z. B. negativer Statuseffekt).'
  },
  grandios:{
    l:'Game Changer',
    tierTag:'Meister',
    full:'Game Changer: 3 SP + 1 MsP',
    sp:3,
    msp:1,
    shortDesc:'Mächtige Meister-Kräfte & Schlüssel-Augmente, die den Spielstil eines Charakters tiefgreifend prägen.',
    traits:['kostet 3 SP + 1 MsP','max. 1 MsP pro Kraft-Gruppe'],
    examples:['Charakterprägende Schlüsselkräfte oder Meister-Augmente'],
    balancing:'Eine Kraft und ihre bis zu 3 verknüpften Augmente dürfen zusammen maximal 1 MsP kosten (höchstens ein Game-Changer-Eintrag pro Kraft-Gruppe).'
  }
};
export const PW_TIER_BADGE_CLS={basisaktion:'st-tier-basis',marginal:'st-tier-marginal',fundamental:'st-tier-fundamental',exzeptionell:'st-tier-exzeptionell',grandios:'st-tier-grandios'};
export const DEF_HZ=[
  {id:'hz1',range:'01 - 10',zone:'Kopf',size:'klein',armor:'',subZones:[{id:'hz1_s1',range:'01 - 40',zone:'Gesicht'},{id:'hz1_s2',range:'41 - 80',zone:'Schädel / Hinterkopf'},{id:'hz1_s3',range:'81 - 100',zone:'Hals / Nacken'}]},
  {id:'hz2',range:'11 - 50',zone:'Rumpf',size:'groß',armor:'',subZones:[{id:'hz2_s1',range:'01 - 35',zone:'Brust'},{id:'hz2_s2',range:'36 - 60',zone:'Bauch'},{id:'hz2_s3',range:'61 - 85',zone:'Rücken'},{id:'hz2_s4',range:'86 - 100',zone:'Schultern / Hüfte'}]},
  {id:'hz3',range:'51 - 62',zone:'Arm links',size:'normal',armor:'',subZones:[{id:'hz3_s1',range:'01 - 25',zone:'Schulter'},{id:'hz3_s2',range:'26 - 55',zone:'Oberarm'},{id:'hz3_s3',range:'56 - 85',zone:'Unterarm'},{id:'hz3_s4',range:'86 - 100',zone:'Hand'}]},
  {id:'hz4',range:'63 - 74',zone:'Arm rechts',size:'normal',armor:'',subZones:[{id:'hz4_s1',range:'01 - 25',zone:'Schulter'},{id:'hz4_s2',range:'26 - 55',zone:'Oberarm'},{id:'hz4_s3',range:'56 - 85',zone:'Unterarm'},{id:'hz4_s4',range:'86 - 100',zone:'Hand'}]},
  {id:'hz5',range:'75 - 87',zone:'Bein links',size:'normal',armor:'',subZones:[{id:'hz5_s1',range:'01 - 40',zone:'Oberschenkel'},{id:'hz5_s2',range:'41 - 55',zone:'Knie'},{id:'hz5_s3',range:'56 - 85',zone:'Unterschenkel'},{id:'hz5_s4',range:'86 - 100',zone:'Fuß'}]},
  {id:'hz6',range:'88 - 100',zone:'Bein rechts',size:'normal',armor:'',subZones:[{id:'hz6_s1',range:'01 - 40',zone:'Oberschenkel'},{id:'hz6_s2',range:'41 - 55',zone:'Knie'},{id:'hz6_s3',range:'56 - 85',zone:'Unterschenkel'},{id:'hz6_s4',range:'86 - 100',zone:'Fuß'}]}
];
export const TABS=[{id:'attributes',icon:'⚡',svg:'bolt',short:'Dash.',label:'Attribute',l:'1. Attribute & Dashboard'},{id:'skills',icon:'🎯',svg:'target',short:'Fert.',label:'Fertigkeiten',l:'2. Fertigkeiten'},{id:'powers',icon:'✨',svg:'sparkles',short:'Kräfte',label:'Kräfte',l:'3. Kräfte & Augmente'},{id:'equipment',icon:'🎒',svg:'backpack',short:'Ausr.',label:'Ausrüstung',l:'4. Ausrüstung & Bio'},{id:'chronicle',icon:'📜',svg:'scroll',short:'Chronik',label:'Chronik',l:'5. Steigerungschronik & Log'}];
export const QTABS=[{k:'bestehen',l:'Testen / Bestehen',ph:'Notizen zu Proben, Vorteilen & Bestehen...'},{k:'schaden',l:'Schaden',ph:'Waffenschaden, Schadenscodes & Effekte...'},{k:'ruestung',l:'Rüstung / Widerstände',ph:'Rüstungsschutz, Resistenzen & Immunitäten...'}];
export const BIO_FIELDS=[{k:'aussehen',l:'Aussehen'},{k:'persoenlichkeit',l:'Persönlichkeit'},{k:'faehigkeiten',l:'Fähigkeiten & Volksmerkmale'},{k:'persoenlicheDaten',l:'Persönliche Daten'},{k:'geschichte',l:'Geschichte'},{k:'notizen',l:'Allgemeine Notizen'}];
export const COL_PRESETS=['#ffffff','#000000','#d97777','#f43f5e','#fb923c','#f59e0b','#fde047','#6eb888','#34d399','#22d3ee','#38bdf8','#6aa3d8','#818cf8','#a58ad6','#c084fc','#f472b6','#e2d9c5','#94a3b8'];
export const CRIT_SEQ=['1','2','3','4','5','6','7','8','9','0'];
export const DEFAULT_PALETTE_ID='wada_indigo';
export const PALETTES={
  wada_indigo:['Indigo & Ocker','Wada #219 · Indigo & Roh-Ocker',['#141c2e','#d89c4a','#6d96bf'],[0,'#111827','#d89c4a','#6d96bf','#f3eee3','#a9b0bc','#16120a'],[1,'#f5f1e6','#264573','#9c601c','#161f30','#4c576b','#fbf8f1']],
  wada_bremen:['Bremen & Zinnober','Wada #139 · Bremen-Türkis & Terrakotta',['#102026','#52afa6','#df7249'],[0,'#0e1d22','#52afa6','#df7249','#f2ece1','#9db5b5','#081917'],[1,'#f6efe3','#1b6c66','#b54724','#14262b','#486166','#faf6ee']],
  wada_cinnabar:['Zinnober & Pflaume','Wada #247 · Karmin & Aprikosen-Gold',['#1b1116','#e06360','#e2a656'],[0,'#191015','#e06360','#e2a656','#f6efe9','#bca9ae','#1f0a0b'],[1,'#f7f0e9','#a82b33','#9c5d18','#261419','#674d54','#fdf8f4']],
  wada_celadon:['Seladon & Kiefer','Wada #197 · Jade-Moos & Zitronengold',['#101b15','#74b889','#cfc065'],[0,'#0f1914','#74b889','#cfc065','#eff2e8','#9eb2a4','#0b1a11'],[1,'#f3f2e8','#296643','#7d6c18','#15241b','#4c6053','#f8f7f0']],
  wada_wisteria:['Glyzinie & Altrosa','Wada #271 · Wisteria & Rosenholz',['#181326','#a98ed9','#db849b'],[0,'#161124','#a98ed9','#db849b','#f3eff8','#afa6c2','#160f24'],[1,'#f5f1f8','#5b3e91','#9e3e58','#211933','#5d5273','#fbf9fc']],
  wada_ochre:['Umbra & Pfau','Wada #120 · Senfgold & Pfauenblau',['#1a140e','#dfa543','#4da8a6'],[0,'#17120d','#dfa543','#4da8a6','#f5efe4','#b5aa98','#1c1306'],[1,'#f6f0e4','#8a560f','#1b696b','#241c12','#635645','#fbf7ee']],
  wada_coral:['Koralle & Meerschaum','Wada #089 · Lachskoralle & Türkis',['#12181e','#e37f6b','#5cb8aa'],[0,'#11171c','#e37f6b','#5cb8aa','#f5f1ea','#a2b0b8','#210d0a'],[1,'#f7f4ee','#ad4230','#1d6e64','#1a2329','#505f68','#fcfaf6']],
  wada_cerulean:['Himmel & Messing','Wada #340 · Coelinblau & Sandgold',['#0f1924','#5ea8db','#d4b36a'],[0,'#0e1823','#5ea8db','#d4b36a','#eff4f8','#9db0c2','#0a1724'],[1,'#eef3f8','#1d6091','#8c671a','#122233','#4a5f75','#f7fafd']],
  wada_garnet:['Granat & Antikgold','Wada #205 · Burgund & Altgold',['#180e13','#db687f','#d9b25e'],[0,'#170d12','#db687f','#d9b25e','#f7f0ec','#ba9fa7','#210a10'],[1,'#f8f2ee','#94243c','#8a6316','#261219','#694b55','#fdf9f7']],
  wada_matcha:['Matcha & Terrakotta','Wada #152 · Salbei & Tonerde',['#141913','#92b874','#d68156'],[0,'#131812','#92b874','#d68156','#f3f1e7','#a8b0a1','#111a0c'],[1,'#f4f1e7','#41692e','#9e4722','#1d2419','#555f4d','#faf8f2']],
  wada_kurokin:['Kuro & Kin','Wada #311 · Tusche & Blattgold',['#131210','#dab24e','#b39c7a'],[0,'#121110','#dab24e','#b39c7a','#f5f0e5','#b2a898','#1a1407'],[1,'#f6f1e5','#855e10','#5e4a30','#1f1b15','#5e5547','#fbf8f0']],
  wada_orchid:['Orchidee & Jade','Wada #225 · Pflaumenmauve & Minze',['#171220','#cc82bf','#64bba5'],[0,'#15111e','#cc82bf','#64bba5','#f5f0f5','#b0a4ba','#1d0f1c'],[1,'#f7f3f6','#7a3670','#1d6e5d','#241929','#605069','#fcf9fb']],
  wada_copper:['Kupfer & Stahl','Wada #064 · Rostkupfer & Stahlblau',['#13171d','#df7d4d','#6fa0c9'],[0,'#12161c','#df7d4d','#6fa0c9','#f2f3f5','#a1adb8','#211008'],[1,'#f2f3f5','#a3431b','#265982','#182029','#4e5c6b','#fafbfc']],
  wada_glacier:['Gletscher & Kobalt','Wada #184 · Eisminze & Periwinkle',['#0c1923','#5fc4cf','#8ca6e3'],[0,'#0b1822','#5fc4cf','#8ca6e3','#edf6f9','#9bb4c2','#07191c'],[1,'#eef6f9','#156875','#385696','#102430','#466170','#f7fbfc']],
  wada_saffron:['Safran & Lackrot','Wada #103 · Safrangelb & Lackrot',['#121626','#e6b447','#df6259'],[0,'#111524','#e6b447','#df6259','#f6f2e8','#a6acc0','#1c1405'],[1,'#f7f3e8','#915e0a','#a82b24','#181d30','#505870','#fcfaf2']],
  wada_sumi:['Sumi & Nebel','Wada #042 · Tusche & Silbergrün',['#131519','#a1b3c4','#75aba0'],[0,'#121417','#a1b3c4','#75aba0','#f0f2f4','#a1aab3','#0f141a'],[1,'#f2f3f2','#364759','#29665c','#181e24','#515d69','#f8fafb']]
};
export const LEGACY_PALETTES={
  azur:['Azur-Sturm','Blau & Indigo',['#020617','#0ea5e9','#6366f1'],[0,'#020617','#0ea5e9','#6366f1','#f1f5f9','#94a3b8','#fff'],[1,'#f1f5f9','#0284c7','#4f46e5','#0f172a','#64748b','#fff']],
  necro:['Knochig & Nekrotisch','Elfenbein & Grün',['#07120b','#dfd5b8','#22c55e'],[0,'#07120b','#22c55e','#d6c79c','#f3ebd7','#a9b8a4','#061209'],[1,'#f2ead7','#15803d','#3f6212','#0d2114','#4c5e4f','#f7f3e8']],
  bloodfire:['Blut & Feuer','Scharlach & Glut',['#140608','#ef4444','#f97316'],[0,'#140608','#ef4444','#f97316','#fef2f2','#cda3a8','#fff'],[1,'#fff5f5','#dc2626','#ea580c','#29090d','#7f434a','#fff']],
  icewater:['Eis & Wasser','Eisblau & Weiß',['#041524','#00d4ff','#f8fdff'],[0,'#041524','#00d4ff','#e0f7ff','#f8fdff','#9cc7e6','#031321'],[1,'#eaf8ff','#0095ff','#00c8ff','#062338','#3e6d8c','#fff']],
  seastorm:['Meer & Sturm','Blitzgelb & Sturm',['#111b2b','#facc15','#38bdf8'],[0,'#111b2b','#facc15','#38bdf8','#f1f5f9','#9cb0cc','#0f172a'],[1,'#e5edf7','#0284c7','#eab308','#0f1d30','#4b6280','#fff']],
  fae:['Fee & Arkan','Violett & Pink',['#160a29','#c084fc','#f472b6'],[0,'#160a29','#c084fc','#f472b6','#fff','#d5bff5','#19082b'],[1,'#fcf7ff','#9333ea','#ec4899','#260d42','#6e4994','#fff']],
  orokin:['Orokin','Elfenbein & Gold',['#f5efe0','#c5961f','#fffdf7'],[1,'#f5efe0','#c5961f','#e5b83b','#21190b','#6e5b36','#171105'],[1,'#faf7f0','#b8860b','#eab308','#1c1508','#695632','#fff']],
  darkprimed:['Dark Primed','Schwarz & Gold',['#070709','#d4af37','#f7d560'],[0,'#070709','#d4af37','#f7d560','#f7f3e6','#a69a7c','#120e04'],[0,'#0f0f14','#e0b841','#fde047','#faf6eb','#b5a989','#120e04']],
  cyberneon:['Cyber-Neon','Cyan & Magenta',['#070614','#00f5d4','#f72585'],[0,'#070614','#00f5d4','#f72585','#f0fdfa','#9490c7','#061017'],[1,'#f0f4ff','#00a896','#e11d74','#0d0b29','#505485','#fff']],
  holomatrix:['Holo-Tech','Orbital & Türkis',['#03101c','#00dcff','#3b82f6'],[0,'#03101c','#00dcff','#3b82f6','#e6f8ff','#7daac9','#031321'],[1,'#edf8ff','#0284c7','#2563eb','#061f36','#456d8a','#fff']],
  voidquant:['Void-Singularität','Kosmos & Türkis',['#040b0e','#2dd4bf','#818cf8'],[0,'#040b0e','#2dd4bf','#818cf8','#ecfeff','#82a4ab','#041412'],[1,'#f0fdfa','#0d9488','#4f46e5','#082226','#456b70','#fff']],
  emerald:['Smaragd-Wildnis','Smaragd & Jade',['#04130e','#10b981','#14b8a6'],[0,'#04130e','#10b981','#14b8a6','#ecfdf5','#8ab5a5','#041710'],[1,'#f0fdf4','#059669','#0d9488','#062919','#46735e','#fff']],
  crimson:['Karmesin-Glut','Karmesin & Schiefer',['#12080d','#f43f5e','#ec4899'],[0,'#12080d','#f43f5e','#ec4899','#fff1f2','#bfa0ad','#fff'],[1,'#fff1f2','#e11d48','#db2777','#2b0914','#7a4355','#fff']],
  amethyst:['Arkanes Amethyst','Violett & Orchidee',['#0d081c','#8b5cf6','#d946ef'],[0,'#0d081c','#8b5cf6','#d946ef','#f5f3ff','#a599c9','#fff'],[1,'#f5f3ff','#7c3aed','#c026d3','#1e103d','#5e4d87','#fff']],
  amber:['Bernstein-Gold','Bernstein & Anthrazit',['#120e07','#f59e0b','#eab308'],[0,'#120e07','#f59e0b','#eab308','#fffbeb','#bfb093','#171004'],[1,'#fffbeb','#d97706','#ca8a04','#291a05','#785c32','#fff']],
  slate:['Schiefer-Stahl','Stahlgrau & Petrol',['#0b1118','#64748b','#06b6d4'],[0,'#0b1118','#64748b','#06b6d4','#f1f5f9','#94a3b8','#fff'],[1,'#f1f5f9','#334155','#0891b2','#0f172a','#64748b','#fff']]
};
export const GLOSSARY_CATS=["Attribute & Sekundärwerte","Würfel & Kampf","Aktionen, Zustände & Ressourcen","Fortschritt & Kräfte"];
export const GLOSSARY=[
  ["ST / KO","Stärke & Konstitution","Körperkraft & Zähigkeit; bilden zusammen die maximalen LP: ⌊(KO + ST) / 5⌋ + Mod.","Attribute & Sekundärwerte"],
  ["PR / GW","Präzision & Gewandtheit","Zielgenauigkeit, Feinmotorik, Balance, Reflexe & Ausweichen.","Attribute & Sekundärwerte"],
  ["WA / IN","Wahrnehmung & Intelligenz","Sinnesschärfe & Logik; bilden zusammen die Initiative: WA − IN + Mod.","Attribute & Sekundärwerte"],
  ["AU / WK","Ausdruck & Willenskraft","Präsenz, Ausstrahlung & mentaler Fokus; bilden zusammen die maximalen mLP: ⌊(AU + WK) / 5⌋ + Mod.","Attribute & Sekundärwerte"],
  ["Vw / Pot / Tr","Attributs-Bausteine","Volkswert (Standard 20) + individuelles Potenzial + Training (6 Blöcke je +5: Blöcke 1–2 je 2 SP, 3–4 je 3 SP, 5–6 je 4 SP; gesamt +30 für 18 SP).","Attribute & Sekundärwerte"],
  ["LP / mLP","Lebens- & Mentale LP","Physische (⌊(KO+ST)/5⌋) und mentale (⌊(AU+WK)/5⌋) Belastbarkeit. Basis-Regenerationsrate jeweils 5.","Attribute & Sekundärwerte"],
  ["AP / mAP","Ausdauerpunkte","Physische & mentale Aktionsressourcen für Manöver, Kräfte und Reaktionen (Standard 3/3). Überlauf unter 0 geht ×2 auf LP bzw. mLP.","Attribute & Sekundärwerte"],
  ["Bew / BSt","Bewegung & Bewegungsstufe","Meter pro Bewegen-Aktion (Basis + aktive BSt). Automatische Basis-BSt = ⌊Basis-Bewegung / 5⌋ (manuell überschreibbar).","Attribute & Sekundärwerte"],
  ["Verw. / Trauma","Verwundungs- & Traumaschwellen","Physische bzw. mentale Schadensstufen (leicht / mittel / schwer, Standard 4 / 7 / 10), die erreicht werden müssen (z. B. Schwelle 7 → ab 7 Schaden), damit eine Verwundung bzw. ein Trauma eintritt. Ein einzelner Treffer verursacht maximal so viel LP-/mLP-Verlust wie die schwere Schwelle (inkl. Eigenschaften/Kräfte).","Attribute & Sekundärwerte"],
  ["EG / MEG","Erfolgs- & Misserfolgsgrade","Qualität eines W100-Wurfs. Bei Erfolg: EG = ⌈Wurf / 10⌉ (je höher, desto besser); bei Misserfolg: MEG = ⌈(101 − Wurf) / 10⌉. Eine Testschwelle über 100 bringt keine doppelten oder dreifachen EG (100 bleibt immer ein Patzer).","Würfel & Kampf"],
  ["Krit / Patzer","Kritische Ziffer & Patzer","Eine gewürfelte 1 ist immer ein kritischer Erfolg, eine 100 immer ein Patzer. Standardmäßig ist Endziffer 1 bei Erfolg kritisch (erweiterbar in Reihe 1→2→…→9→0, z. B. durch „Tödlich (X)“). Kritische Erfolge bei einem Trefferwurf verursachen +2 Extraschaden.","Würfel & Kampf"],
  ["Test-Vorteile","Test-Vorteile & Test-Nachteile","Verrechnen sich 1:1 zur Netto-Differenz (gedeckelt bei ±5): ±1 = ±10, ±2 = ±15, ±3 = ±20, ±4 = ±25, ±5+ = ±30 auf die W100-Testschwelle. Stapeln sich nicht mit Skalierungs-Vorteilen.","Würfel & Kampf"],
  ["Skal.-Vorteile","Skalierungs-Vorteile & -Nachteile","Gleiche Netto-Staffelung wie Test-Vorteile (±5 gedeckelt: ±1 = ±10 … ±5+ = ±30), wirken aber ausschließlich auf dynamische Attribut-Skalierungen in Kräften, Augmenten, Ausrüstung, Kraft-Schaden (z. B. ST/10) und eigenen Statusformeln ({{...}}, Ergebnis ≥ 0). Ändern weder Basisattribute noch LP-Max, mLP-Max oder Initiative und stapeln sich nicht mit Test-Vorteilen.","Würfel & Kampf"],
  ["Blocken","Blocken (1-Wurf-System)","Es gibt nur noch einen Trefferwurf gegen den Blocker. Schafft der Angreifer den Wurf, trifft er durch den Block (normale EG + ggf. Krit). Scheitert er am Block (außer Patzer 100), gilt der Treffer statisch als 3 EG ohne kritischen Treffer — der Verteidiger bestimmt die geblockte Trefferzone (mit Schild / blockfähiger Waffe + dahinterliegender Rüstung).","Würfel & Kampf"],
  ["Abwehrreaktion","Abwehrreaktion (1× pro Trefferversuch)","Reaktion gegen einen Trefferwurf: Ausweichen (GW gegen alle Angriffe), Parieren (PR im Nahkampf; Krit entwaffnet Angreifer) oder Blocken (ST im Nahbereich; lenkt auf dich um, statisch 3 EG ohne Krit, du wählst Zone). Pro Trefferversuch ist höchstens eine Abwehrreaktion erlaubt.","Würfel & Kampf"],
  ["Zonen / GRP","Trefferzonen & Rüstung","W100-Trefferzonentabelle (Kopf 01–10, Rumpf 11–50, Arme 51–74, Beine 75–100) sowie Rüstungsschutz gegen Schnitt, Durchstoß, Einschlag, generelle Rüstungspunkte (gRP) und mentale Rüstungspunkte (mRP).","Würfel & Kampf"],
  ["Zielen","Gezielter Trefferwurf","Erlaubt das Anvisieren einer Körperzone beim Trefferwurf: Große Zone (Standard: Rumpf) = +1 Vorteil, Normale/Mittlere Zone (Standard: Arme, Beine) = ±0, Kleine Zone (Standard: Kopf) = +1 Nachteil. Pro Trefferzone anpassbar und beim Zielen per Overwrite überschreibbar.","Würfel & Kampf"],
  ["Größe","Charaktergröße & Trefferwürfe","Größenkategorien von Sehr klein (−2) über Klein (−1), Normal (0), Groß (+1) bis Sehr Groß (+2) sowie frei erweiterbare Stufen (±3+). Bei Trefferwürfen gilt relativ zum Ziel: Ziel-Stufe − Angreifer-Stufe = Vorteile (+) bzw. Nachteile (−) ausschließlich auf Trefferwürfe.","Würfel & Kampf"],
  ["Runde & Zug","Kampfrunden, Zug-Budget & Initiative","Eine Kampfsituation wird in Runden ausgeführt. In absteigender Initiative-Reihenfolge bekommt jeder Charakter einen Zug aus: 1 Hauptaktion + 1 Schnellaktion, 2 Schnellaktionen oder 1 Vollaktion — plus beliebig viele Freiaktionen. Das Zug-Budget (1.0) wird zu Beginn jeder neuen Runde automatisch zurückgesetzt.","Aktionen, Zustände & Ressourcen"],
  ["Aktionsarten","Haupt-, Schnell-, Voll-, Frei-, Übergreifende Aktion & Einsatz","Hauptaktion (0.6): hauptsächliche Handlung für die Runde. Schnellaktion (0.4): zusätzlich zur Hauptaktion (oder 2 Schnellaktionen). Vollaktion (1): verbraucht den gesamten Zug. Freiaktion (0): blitzschnell, beliebig viele im Zug. Übergreifende Aktion (>1): über mehrere Runden in einzelnen Teilaktionen. Einsatz: benötigt so viel Zeit und Aufwand, dass sie üblicherweise nicht für Kampfsituationen geeignet ist.","Aktionen, Zustände & Ressourcen"],
  ["Unterarten","Reaktion, Sofortaktion & Fokusaktion","Ergänzen Hauptaktionsarten auf Kräften: Reaktion (außerhalb des eigenen Zuges bei bestimmtem Auslöser), Sofortaktion (jederzeit — auch außerhalb des Zuges und innerhalb laufender Aktionen) und Fokusaktion (benötigt vorangegangene Handlungen).","Aktionen, Zustände & Ressourcen"],
  ["Beschleunigt","Aktionsstufe um 1 verkürzen","Senkt die benötigte Aktionsart im Zug-Budget um eine Stufe: Vollaktion (1) → Hauptaktion (0.6) → Schnellaktion (0.4) → Freiaktion (0). Direkt im Initiative-Tracker, Einsatz-Dialog und Würfelassistenten umschaltbar.","Aktionen, Zustände & Ressourcen"],
  ["Wendung","Wurfmanipulation (1× pro Spielrunde)","Freiaktion, die nach einem Wurf — aber vor Ausführung der Konsequenzen — den Wurf unter gleichen Bedingungen wiederholen lässt (neues Ergebnis zählt). Limitiert auf 1× pro Spielrunde (echte Sitzung); max. 1 Wurfmanipulation pro Wurf.","Aktionen, Zustände & Ressourcen"],
  ["Statuseffekte","Evergreen-Statuseffekte (Attributpaare)","Stapelbare Effekte je Attributpaar: Gestärkt/Geschwächt (−1/+1 eintr. phys. Schaden, ST/KO), Beweglich/Eingeschränkt (+1/−1 BSt, PR/GW), Konzentriert/Abgelenkt (+10/±0/−10 Ini nach Wahl, WA/IN), Entschlossen/Verunsichert (−1/+1 eintr. ment. Schaden, AU/WK) — jeweils +1 Test- und Skalierungs-Vorteil bzw. -Nachteil pro Stapel.","Aktionen, Zustände & Ressourcen"],
  ["Erw. Status","Optionale & Eigene Statuseffekte","Pro Charakterbogen zuschaltbare Zustände wie Unruhe (Rast: −2 mLP, −1 Stapel), Nass (+1 Blitzschaden, Nachteil vs. Blitz), Schock (−1N auf ST/PR/GW bis nächstes Zugende), Leidenschaft (nach bestandenem Test −1 Stapel → +1 EG), Schmerz (−1N auf alle Tests), Gepflegt (Rast: −1 Stapel → 2× LP-Regen & Verwundungsheilung), Getröstet (Rast: −1 Stapel → 2× mLP-Regen & Traumaheilung; bleibt bei Unruhe erhalten), Wehrlos (keine Aktionen einsetzbar) und Flink(X) (Trefferwürfe gegen dich erhalten X Test-Nachteile) sowie eigene Vorlagen.","Aktionen, Zustände & Ressourcen"],
  ["Vorbereiten","Vorbereitung (+1V / +2V · Tests & Skalierung)","Hauptattribut oder Basisaktion vorbereitet = +1 Vorteil; Fertigkeit oder erlernte Aktion = Vorbereitet(2) (+2 Vorteile). Gilt für Tests UND Skalierungen (max. 1 Instanz von Vorbereitet gleichzeitig). Mit Überbrückung wirkt der Effekt stattdessen für die nächste Runde.","Aktionen, Zustände & Ressourcen"],
  ["Inspiration","Inspirations-Stapel (+1 Test-Vorteil)","Vor einem Test kann 1 Stapel verbraucht werden für +1 Test-Vorteil auf genau diesen Wurf (max. 1 Stapel pro Wurf).","Aktionen, Zustände & Ressourcen"],
  ["Reservierung","Gebundene Ressourcen","Kräfte/Augmente können LP, mLP, AP, mAP oder eigene Ressourcen dauerhaft reservieren; das senkt das freie Maximum bei Pause und Rast bis zur Aufhebung.","Aktionen, Zustände & Ressourcen"],
  ["Ausbrennen","Ausgebrannte Ressourcen","Als „Ausbrennen“ markierte Einsatzkosten regenerieren bei einer kurzen Pause nicht — sie werden erst durch eine erholsame Rast wiederhergestellt.","Aktionen, Zustände & Ressourcen"],
  ["Pause / Rast","Erholung & Regeneration","Pause stellt AP & mAP wieder her (keine ausgebrannten Ressourcen). Erholsame Rast heilt 1× LP- & mLP-Regenerationsrate und stellt AP, mAP sowie ausgebrannte Ressourcen wieder her.","Aktionen, Zustände & Ressourcen"],
  ["EP / SP / MsP","Erfahrung, Steigerung & Meisterschaft","100 EP = +1 Stufe (mit Rest-Übertrag). Pro Stufe +5 SP (inkl. Stufe 1); jede 10. Stufe +1 MsP. Alle Ausgaben werden in Tab 5 (Steigerungschronik & Log) summiert.","Fortschritt & Kräfte"],
  ["Kräfte-Tiers","Tier 1 Options, Tier 2 Core, Tier 3 Ace & Game Changer","Basisaktion (0 SP): Grundmanöver. Tier 1 · Options (1 SP): abgeschwächte oder situationelle taktische Optionen (kein regelmäßiger Einsatz). Tier 2 · Core (2 SP): simple, zuverlässige Werkzeuge für regelmäßigen Einsatz (Balancing-Benchmark). Tier 3 · Ace (3 SP): starkes Ass im Ärmel mit klaren Einschränkungen (Kosten, Voraussetzungen, Limitierungen, Nebenwirkungen). Game Changer (3 SP + 1 MsP): charakterprägende Meister-Kräfte.","Fortschritt & Kräfte"],
  ["Augmente","Kraft-Augmente & Gruppen-Limits","Erweitern bestehende Kräfte um neue Effekte, Aktionsarten oder Boni. Pro Kraft sind bis zu 3 Augmente direkt verknüpfbar; Kraft + Augmente dürfen zusammen maximal 1 MsP kosten (höchstens ein Game-Changer-Eintrag pro Kraft-Gruppe).","Fortschritt & Kräfte"]
];
export const HZ_SIZE_OPTS=[
  {k:'groß',l:'Groß',short:'Groß (+1V)',mod:1},
  {k:'normal',l:'Normal / Mittel',short:'Normal (±0)',mod:0},
  {k:'klein',l:'Klein',short:'Klein (+1N)',mod:-1}
];
export const DEF_SIZE_CATS = [
  { level: -2, label: 'Sehr klein' },
  { level: -1, label: 'Klein' },
  { level: 0, label: 'Normal' },
  { level: 1, label: 'Groß' },
  { level: 2, label: 'Sehr Groß' }
];
export const WEAPON_SUBTYPES = [
  { key: 'melee', label: 'Nahkampfwaffe', icon: '⚔️' },
  { key: 'ranged', label: 'Fernkampfwaffe', icon: '🏹' }
];
export const ARMOR_SUBTYPES = [
  { key: 'armor', label: 'Rüstung', icon: '🛡️' },
  { key: 'shield', label: 'Schild', icon: '🛡️' }
];
export const DEF_EQ_SEC_ORDER=['weapons','ammos','armors','inventory'];
export const DEF_CHR_SEC_ORDER=['training','skills','powers'];
export const DICE_DEF={open:false,docked:false,floating:false,maximized:false,x:null,y:null,w:0,h:0,z:50,label:'Freie Probe',skillId:null,attrKey:null,weaponId:null,shieldId:null,powerKind:null,powerId:null,powerRollIdx:0,wRollCat:'Normaler Test',atkPool:'lp',dualWieldOvr:'off',rollTwiceOvr:'auto',shakeOffKey:'',aimActive:false,aimZone:'',aimSizeOvr:'auto',wpEditOpen:false,advSrcOpen:false,logOpen:false,cMode:'direct',cDirect:0,cAttr:0,cSkill:'0',cCustom:25,dMode:'direct',dDirect:40,dAttr:30,dSkill:'10',dCustom:25,oppCharId:'',oppMultiMode:false,oppCharIds:[],oppMultiConfigs:{},oppMultiExpanded:{},oppDualSplit:false,oppDualMain:null,oppDualOff:null,oppKind:'preset',oppPreset:'dodge',oppAttrKey:'GW',oppSkillId:'',oppWeaponId:'',oppManualDiff:40,oppSitActive:{},autoSpendPwCost:true,pwCostAlreadySpent:false,actionCostOvr:'auto',adv:0,dis:0,advAdj:0,disAdj:0,cnt:1,crit:'1',critOff:0,critMode:'range',sitActive:{},prepPaused:false,blockFollowAtk:40,customCnt:1,customSides:20,customMod:0,customOpen:false,_lobbyNeutral:false,secretMode:false};
export const CNOTES_DEF={open:false,docked:false,floating:false,maximized:false,x:null,y:null,w:0,h:0,z:50,tocOpen:true,confirmDelId:null,confirmDelFolderId:null,newFolderOpen:false,newFolderName:'',newFolderPublic:false};
export const LIVEDICE_DEF={open:false,docked:false,floating:false,maximized:false,x:null,y:null,w:0,h:0,z:50};
export const INI_DEF={open:false,docked:false,floating:false,maximized:false,compact:false,collapsed:false,pickerHidden:false,x:null,y:null,w:0,h:0,z:50,addCustomOpen:false,customName:'',customIni:'0',customIsEnemy:true,customHidden:false};
export const FBW_DEF={open:false,docked:false,floating:false,maximized:false,x:null,y:null,w:0,h:0,z:50};
export const WIN_PREFS_KEY='scherbensturm_win_prefs_v1';
export const WIN_KEYS=['dice','cnotes','livedice','ini','fbadmin'];
export const WIN_DEFAULTS={
  dice:{w:680,dockClass:'xl:w-[440px] 2xl:w-[480px]'},
  livedice:{w:720,dockClass:'xl:w-[440px] 2xl:w-[480px]'},
  ini:{w:540,dockClass:'xl:w-[380px] 2xl:w-[430px]'},
  cnotes:{w:840,dockClass:'xl:w-[480px] 2xl:w-[520px]'},
  fbadmin:{w:740,dockClass:'xl:w-[480px] 2xl:w-[520px]'}
};
export const STUDIO_DOCK_KEY='scherbensturm_studio_dock_v1';
export const DOCK_TOOLS=['dice','livedice','ini','cnotes'];
export const STUDIO_DOCK_DEFAULT_W=420;
export const STUDIO_DOCK_MIN_W=320;
export const STUDIO_DOCK_MAX_W=680;
export const PW_MODE_KEY='scherbensturm_pw_mode';
export const PW_READ_WIDTH_KEY='scherbensturm_pw_read_width';
export const PW_READ_WIDTH_PRESETS=[
  {k:'narrow',l:'Schmal',css:'56ch',tip:'Schmale Textbreite (~56 Zeichen pro Zeile) im Ansichtsmodus'},
  {k:'normal',l:'Standard',css:'72ch',tip:'Lesefreundliche Textbreite (~72 Zeichen pro Zeile, Standard) im Ansichtsmodus'},
  {k:'wide',l:'Breit',css:'96ch',tip:'Breite Textspalte (~96 Zeichen pro Zeile) im Ansichtsmodus'},
  {k:'full',l:'Voll',css:'none',tip:'Volle Kartenbreite (ohne Zeilenbegrenzung) im Ansichtsmodus'}
];
export const REGISTRY_ID='_lobby_meta_registry_';
export const LIBRARY_ID='_power_library_';
export const REPO_LIBRARY_URL='./data/powers-library.json';
export const PWLIB_CACHE_KEY='scherbensturm_power_library_cache';
export const PATCHNOTES_ID = '_patchnotes_';
export const PATCHNOTES_CACHE_KEY = 'scherbensturm_patchnotes_cache';
export const FEEDBACK_ID = '_feedback_store_';
export const FEEDBACK_CACHE_KEY = 'scherbensturm_feedback_cache';
export const DEF_FB_FOLDERS = [{ id:'fb_inbox', name:'📥 Posteingang', isSystem:true }, { id:'fb_saved', name:'⭐ Aufbewahrt', isSystem:false }];
export const ICON_STORE_ID = '_custom_icons_';
export const CUSTOM_ICONS_CACHE_KEY = 'scherbensturm_custom_icons_cache';
export const TOKEN_MARKERS_STORE_ID = '_token_markers_';
export const TOKEN_MARKERS_CACHE_KEY = 'scherbensturm_token_markers_cache';
export const GUEST_THEME_KEY='scherbensturm_guest_theme_v1';
export const USER_BG_LOCAL_PREFIX='scherbensturm_user_bg_local_';
export const THEME_BG_SYNC_LIMIT=180000;
export const THEME_SYNC_DEBOUNCE_MS=750;
export const CLOUD_SYNC_DEBOUNCE_MS=1100;
export const CLOUD_SYNC_RETRY_DELAYS=[5000,15000,30000];
export const CLOUD_SYNC_KEEPALIVE_LIMIT=60*1024;
export const SCROLL_KEY_SEL='[data-scroll-key],[data-pwlib-scroll],[data-fb-minichat],[data-lobby-dice-body],[data-lobby-camp-tabs],[data-dice-scroll-body],.modal-body,.ctx-body,.st-drawer-body,.st-wiki-sidebar,.sb-scroll';
export const SCROLL_Y_SEL='.modal-body,.ctx-body,.overflow-y-auto,.overflow-auto,[class*="overflow-y-auto"],[class*="overflow-auto"]';
export const SCROLL_X_SEL='.overflow-x-auto,.overflow-auto,[class*="overflow-x-auto"],[class*="overflow-auto"]';
export const DYN_FACTOR_PRESETS=[
  {v:'',l:'direkt (×1)'},
  {v:'/2',l:'/2'},
  {v:'/3',l:'/3'},
  {v:'/4',l:'/4'},
  {v:'/5',l:'/5'},
  {v:'/10',l:'/10'},
  {v:'×2',l:'×2'},
  {v:'×3',l:'×3'},
  {v:'+1',l:'+1'},
  {v:'-1',l:'-1'}
];
export const DYN_ROUND_OPTS=[
  {v:'',l:'Exakt'},
  {v:'floor',l:'⌊ Abrunden'},
  {v:'ceil',l:'⌈ Aufrunden'},
  {v:'round',l:'≈ Runden'}
];
export const DYN_TARGET_OPTS=[
  {v:'desc',l:'Beschreibung'},
  {v:'effects',l:'Effekte'},
  {v:'rules',l:'Zusatzinfos'}
];
export const DYN_FUNCS={
  floor:{arity:1,fn:a=>Math.floor(a[0])},
  abrunden:{arity:1,fn:a=>Math.floor(a[0])},
  ceil:{arity:1,fn:a=>Math.ceil(a[0])},
  aufrunden:{arity:1,fn:a=>Math.ceil(a[0])},
  round:{arity:1,fn:a=>Math.round(a[0])},
  runden:{arity:1,fn:a=>Math.round(a[0])},
  min:{arity:-2,fn:a=>Math.min(...a)},
  max:{arity:-2,fn:a=>Math.max(...a)}
};
export const DYN_FUNC_NAMES=Object.keys(DYN_FUNCS).sort((a,b)=>b.length-a.length);
export const POWER_PACK_SCHEMA='scherbensturm_power_pack_v1';
export const LP_REGEN_BASE=5, MLP_REGEN_BASE=5;
export const DUAL_COL_TARGETS=new Set(['pw','sec-folder','sksec-folder','invsec-folder','sk-item','eq','eqsec','chrsec','camp']);

export const SPECIAL_NEUTRALIZED_MARKER_ID='def_neutralized';
const _mkBadgeSvg=(bg,inner)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${bg}"/>${inner}</svg>`
);
export const DEFAULT_TOKEN_MARKERS=[
  {
    id:SPECIAL_NEUTRALIZED_MARKER_ID,
    name:'Neutralisiert',
    scope:'global',
    owner:'',
    isDefault:true,
    overlayMode:'full_x',
    url:_mkBadgeSvg('#2a0b10',
      '<path d="M12 12L52 52M52 12L12 52" stroke="#450a0a" stroke-width="14" stroke-linecap="round"/>'
      +'<path d="M12 12L52 52M52 12L12 52" stroke="#ef4444" stroke-width="9" stroke-linecap="round"/>'
      +'<path d="M12 12L52 52M52 12L12 52" stroke="#fca5a5" stroke-width="2.2" stroke-linecap="round" opacity=".75"/>'
    )
  },
  {
    id:'def_prone',
    name:'Hinfallen',
    scope:'global',
    owner:'',
    isDefault:true,
    url:_mkBadgeSvg('#1e1b18',
      '<line x1="8" y1="50" x2="56" y2="50" stroke="#92400e" stroke-width="4" stroke-linecap="round"/>'
      +'<circle cx="17" cy="39" r="6.5" fill="#fbbf24"/>'
      +'<path d="M25 41l15-1 13 5" stroke="#f59e0b" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
      +'<path d="M28 41l4-9" stroke="#fbbf24" stroke-width="4.5" stroke-linecap="round"/>'
      +'<path d="M18 22l4 5M28 17l1 6M38 21l-3 5" stroke="#fde68a" stroke-width="2.8" stroke-linecap="round"/>'
    )
  },
  {
    id:'def_slowed',
    name:'Verlangsamt',
    scope:'global',
    owner:'',
    isDefault:true,
    url:_mkBadgeSvg('#1c1917',
      '<path d="M22 10l3 16 9 11 1 13 10 2" stroke="#e2e8f0" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
      +'<path d="M14 34l12-4-3 6 13-5" stroke="#ef4444" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
      +'<path d="M44 13v16m0 0l-5-5m5 5l5-5" stroke="#fbbf24" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
    )
  },
  {
    id:'def_blinded',
    name:'Geblendet',
    scope:'global',
    owner:'',
    isDefault:true,
    url:_mkBadgeSvg('#172033',
      '<path d="M32 6v7M32 51v7M8 32h7M49 32h7M14 14l5 5M45 45l5 5M50 14l-5 5M19 45l-5 5" stroke="#fde047" stroke-width="3" stroke-linecap="round" opacity=".85"/>'
      +'<path d="M10 32c5.5-9.5 13-14 22-14s16.5 4.5 22 14c-5.5 9.5-13 14-22 14s-16.5-4.5-22-14z" fill="#fef9c3" stroke="#facc15" stroke-width="2.5"/>'
      +'<circle cx="32" cy="32" r="7" fill="#38bdf8" stroke="#0f172a" stroke-width="2"/>'
      +'<line x1="14" y1="50" x2="50" y2="14" stroke="#ef4444" stroke-width="5.5" stroke-linecap="round"/>'
    )
  },
  {
    id:'def_burn',
    name:'Brand',
    scope:'global',
    owner:'',
    isDefault:true,
    url:_mkBadgeSvg('#27100c',
      '<path d="M33 8c4 9 14 15 14 28 0 10-7 18-16 18s-15-7-15-16c0-7 4-13 8-17 0 5 3 7 4 7-1-8 2-15 5-20z" fill="#f97316" stroke="#ef4444" stroke-width="2" stroke-linejoin="round"/>'
      +'<path d="M32 25c3 6 8 10 8 17 0 5-3.8 9-8.5 9S23 47 23 42c0-4 2.5-8 5-10 0 3 2 4 2.5 4-.5-4 0-8 1.5-11z" fill="#fde047"/>'
    )
  },
  {
    id:'def_frost',
    name:'Frost',
    scope:'global',
    owner:'',
    isDefault:true,
    url:_mkBadgeSvg('#0c1e33',
      '<g stroke="#7dd3fc" stroke-width="3.6" stroke-linecap="round" fill="none">'
      +'<path d="M32 8v48M11 20l42 24M53 20L11 44"/>'
      +'<path d="M26 14l6 5 6-5M26 50l6-5 6 5M14 28l7-1-3-7M50 36l-7 1 3 7M50 28l-7-1 3-7M14 36l7 1-3 7" stroke="#e0f2fe" stroke-width="2.8"/>'
      +'</g><circle cx="32" cy="32" r="5" fill="#e0f2fe" stroke="#38bdf8" stroke-width="2"/>'
    )
  },
  {
    id:'def_poison',
    name:'Gift',
    scope:'global',
    owner:'',
    isDefault:true,
    url:_mkBadgeSvg('#0d2217',
      '<path d="M46 10l8 8-6 6-8-8z" fill="#92400e" stroke="#d97706" stroke-width="1.8"/>'
      +'<path d="M36 16l12 12" stroke="#fbbf24" stroke-width="4.5" stroke-linecap="round"/>'
      +'<path d="M41 23L16 48l-4-2 2-4 21-25z" fill="#cbd5e1" stroke="#64748b" stroke-width="1.5" stroke-linejoin="round"/>'
      +'<path d="M26 36l-10 12-4-2 2-4 8-10z" fill="#22c55e"/>'
      +'<path d="M14 52c0 3 4 5.5 4 8a4 4 0 0 1-8 0c0-2.5 4-5 4-8z" fill="#4ade80"/>'
      +'<path d="M27 47c0 2.5 3.2 4.5 3.2 6.8a3.2 3.2 0 0 1-6.4 0c0-2.3 3.2-4.3 3.2-6.8z" fill="#4ade80"/>'
    )
  },
  {
    id:'def_disease',
    name:'Krankheit',
    scope:'global',
    owner:'',
    isDefault:true,
    url:_mkBadgeSvg('#191f17',
      '<circle cx="13" cy="18" r="2.6" fill="#84cc16" opacity=".65"/>'
      +'<circle cx="52" cy="22" r="2.2" fill="#a3e635" opacity=".55"/>'
      +'<circle cx="48" cy="49" r="2.8" fill="#84cc16" opacity=".5"/>'
      +'<circle cx="15" cy="46" r="2" fill="#a3e635" opacity=".45"/>'
      +'<path d="M32 13c-10.5 0-18 7.6-18 17.5 0 6 3 10.5 7 13v5.5c0 2 1.5 3.5 3.5 3.5h15c2 0 3.5-1.5 3.5-3.5v-5.5c4-2.5 7-7 7-13C50 20.6 42.5 13 32 13z" fill="#d9e5cf" stroke="#84cc16" stroke-width="2"/>'
      +'<circle cx="24.5" cy="31" r="4.2" fill="#1a2e05"/>'
      +'<circle cx="39.5" cy="31" r="4.2" fill="#1a2e05"/>'
      +'<path d="M32 36l-2.3 4.2h4.6z" fill="#1a2e05"/>'
      +'<path d="M26 46v6M32 46v6M38 46v6" stroke="#365314" stroke-width="2.2" stroke-linecap="round"/>'
    )
  },
  {
    id:'def_shield',
    name:'Schild',
    scope:'global',
    owner:'',
    isDefault:true,
    url:_mkBadgeSvg('#0f1d30',
      '<path d="M32 8l20 7v16c0 13-8.5 21.5-20 26C20.5 52.5 12 44 12 31V15l20-7z" fill="#2563eb" stroke="#93c5fd" stroke-width="3.5" stroke-linejoin="round"/>'
      +'<path d="M32 11v42c9.5-4 16.5-11 16.5-22V17.5L32 11z" fill="#60a5fa" opacity=".35"/>'
      +'<path d="M32 18v24M22 27h20" stroke="#e0f2fe" stroke-width="3.5" stroke-linecap="round"/>'
    )
  },
  {
    id:'def_fist',
    name:'Faust',
    scope:'global',
    owner:'',
    isDefault:true,
    url:_mkBadgeSvg('#26150d',
      '<rect x="16" y="18" width="8" height="15" rx="3.5" fill="#fb923c" stroke="#7c2d12" stroke-width="2"/>'
      +'<rect x="24" y="15" width="8" height="17" rx="3.5" fill="#fdba74" stroke="#7c2d12" stroke-width="2"/>'
      +'<rect x="32" y="16" width="8" height="16" rx="3.5" fill="#fb923c" stroke="#7c2d12" stroke-width="2"/>'
      +'<rect x="40" y="19" width="8" height="14" rx="3.5" fill="#f97316" stroke="#7c2d12" stroke-width="2"/>'
      +'<path d="M16 30h32v11c0 7-5 12-12 12h-8c-7 0-12-5-12-12V30z" fill="#fb923c" stroke="#7c2d12" stroke-width="2"/>'
      +'<path d="M15 32c0-3 2.5-5 6-5h11c3 0 5 2 5 4.5S35 36 32 36H22" fill="#fed7aa" stroke="#7c2d12" stroke-width="2.2" stroke-linecap="round"/>'
    )
  },
  {
    id:'def_star',
    name:'Stern',
    scope:'global',
    owner:'',
    isDefault:true,
    url:_mkBadgeSvg('#1f1a0a',
      '<path d="M32 8l7.2 14.6 16.1 2.3-11.6 11.4 2.7 16L32 44.7 17.6 52.3l2.7-16L8.7 24.9l16.1-2.3z" fill="#facc15" stroke="#fef08a" stroke-width="2.6" stroke-linejoin="round"/>'
    )
  }
];


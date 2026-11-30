// Singapore date presentation: DD/MM/YYYY for display and entry; ISO YYYY-MM-DD stays the stored form.
const ISO=/^(\d{4})-(\d{2})-(\d{2})/;
export function isValidIso(iso){const m=ISO.exec(String(iso||''));if(!m)return false;const [y,mo,d]=[+m[1],+m[2],+m[3]];const dt=new Date(Date.UTC(y,mo-1,d));return dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d}
// Unrecognised text is returned unchanged unless a fallback is given.
// Date-only strings are formatted from their digits (no timezone shift); full timestamps use the Singapore calendar date.
export function formatDate(value,fallback){
 if(value==null||value==='')return fallback??'';
 const s=String(value);
 if(/^\d{4}-\d{2}-\d{2}$/.test(s))return isValidIso(s)?`${s.slice(8,10)}/${s.slice(5,7)}/${s.slice(0,4)}`:fallback??s;
 const d=/^\d{4}-\d{2}-\d{2}T/.test(s)?new Date(s):null;if(!d||Number.isNaN(d.getTime()))return fallback??s;
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',day:'2-digit',month:'2-digit',year:'numeric'}).formatToParts(d).map(p=>[p.type,p.value]));
 return `${parts.day}/${parts.month}/${parts.year}`;
}
// Strict DD/MM/YYYY (also D/M/YYYY, with / - or . separators). Never MM/DD.
// Phone number pads have no "/" key: the date box adds it as you type (19061993 → 19/06/1993).
export function typeDisplayDate(text){const d=String(text||'').replace(/\D/g,'').slice(0,8);return d.length>4?`${d.slice(0,2)}/${d.slice(2,4)}/${d.slice(4)}`:d.length>2?`${d.slice(0,2)}/${d.slice(2)}`:d}
export function parseDisplayDate(text){
 const m=/^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(String(text||''))||/^\s*(\d{2})(\d{2})(\d{4})\s*$/.exec(String(text||''));if(!m)return null;
 const iso=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return isValidIso(iso)?iso:null;
}
// Replace ISO dates in human-readable text (labels, histories, captions) with DD/MM/YYYY.
export function localiseDatesInText(text){return String(text).replace(/\b(\d{4})-(\d{2})-(\d{2})(?:T[\d:.]+Z?)?\b/g,(all,y,mo,d)=>isValidIso(`${y}-${mo}-${d}`)?`${d}/${mo}/${y}`:all)}
// Same, for generated report HTML: only text between tags is touched, never attributes.
export function localiseDatesInHtml(html){return String(html).replace(/>([^<]+)</g,(all,text)=>`>${localiseDatesInText(text)}<`)}
// DD/MM/YYYY, HH:MM for local Singapore date-times (YYYY-MM-DDTHH:MM); date-only values show the date.
export function formatDateTime(value,fallback){
 const s=String(value??'');const m=/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(s);
 if(m&&!/Z|[+-]\d{2}:?\d{2}$/.test(s))return `${formatDate(m[1])}, ${m[2]}`;
 if(m){const d=new Date(s);if(!Number.isNaN(d.getTime())){const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));return `${formatDate(s)}, ${p.hour}:${p.minute}`}}
 return formatDate(value,fallback);
}
// Days left in the calendar year, counting today: 365 (or 366) on 1 January, 1 on 31 December.
export function yearCountdown(date){
 const y=Number(String(date).slice(0,4)),t=Date.UTC(y,Number(date.slice(5,7))-1,Number(date.slice(8,10))),total=(Date.UTC(y+1,0,1)-Date.UTC(y,0,1))/86400000;
 const left=(Date.UTC(y+1,0,1)-t)/86400000;return {year:y,left,total,dayOfYear:total-left+1};
}

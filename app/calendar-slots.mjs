// Time slots inside each calendar day (owner request, 17 Nov 2026): tap a slot to book an appointment with that slot's
// times filled in. Three slots by default; the owner can add, rename or retime them (saved in the encrypted vault).
export const CAL_SLOTS_ID='alfred-calendar-slots-v1';
export const DEFAULT_SLOTS=Object.freeze([{label:'Morning',start:'09:00',end:'13:00'},{label:'Afternoon',start:'13:00',end:'17:00'},{label:'Evening',start:'17:00',end:'21:00'}]);
const HHMM=/^([01]\d|2[0-3]):[0-5]\d$/;
const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));

export function validateSlots(list){
 if(!Array.isArray(list)||!list.length)throw Error('Keep at least one time slot.');
 if(list.length>8)throw Error('Use at most 8 time slots.');
 const out=list.map((s,i)=>{const label=String(s?.label||'').trim().slice(0,20)||`Slot ${i+1}`,start=String(s?.start||''),end=String(s?.end||'');
  if(!HHMM.test(start)||!HHMM.test(end))throw Error(`${label}: use times like 09:00.`);
  if(mins(end)<=mins(start))throw Error(`${label}: the end time must be after the start time.`);
  return {label,start,end}}).sort((a,b)=>mins(a.start)-mins(b.start));
 for(let i=1;i<out.length;i++)if(mins(out[i].start)<mins(out[i-1].end))throw Error(`${out[i-1].label} and ${out[i].label} overlap.`);
 return out;
}
export function calendarSlots(records){
 const row=(records||[]).find(r=>r.id===CAL_SLOTS_ID);
 try{return row?validateSlots(row.slots):DEFAULT_SLOTS.map(s=>({...s}))}catch{return DEFAULT_SLOTS.map(s=>({...s}))}
}
export const slotsRecord=slots=>({id:CAL_SLOTS_ID,kind:'form',category:'calendar_slots',title:'Calendar time slots',slots:validateSlots(slots)});
// Which slot a time belongs to: inside a slot, or the nearest one (an 08:00 meeting shows in the first slot).
export function slotIndex(time,slots){
 if(!HHMM.test(String(time||'')))return null;
 const t=mins(time),inside=slots.findIndex(s=>t>=mins(s.start)&&t<mins(s.end));if(inside>=0)return inside;
 let best=0,gap=Infinity;slots.forEach((s,i)=>{const d=t<mins(s.start)?mins(s.start)-t:t-mins(s.end)+1;if(d<gap){gap=d;best=i}});return best;
}
export const slotMinutes=s=>mins(s.end)-mins(s.start);
export const slotLabel=t=>{const h=Number(t.slice(0,2)),m=t.slice(3,5);return `${h%12||12}${m==='00'?'':':'+m}${h<12?'am':'pm'}`};

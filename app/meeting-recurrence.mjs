// Expand private meeting series using Singapore civil dates. No timezone offset is
// applied to the saved local time; operational handoff converts it separately.
const DAY=86400000;
const dateNumber=date=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return null;const n=Date.parse(date+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===date?n:null};
const dayString=n=>new Date(n).toISOString().slice(0,10);
const monthEnd=(year,month)=>new Date(Date.UTC(year,month,0)).getUTCDate();
const weekday=n=>(new Date(n).getUTCDay()+6)%7; // Monday = 0

export function validateRecurrence(input){
 if(!input||input.frequency==='none')return null;
 const frequency=String(input.frequency||'');
 if(!['daily','weekly','monthly','yearly'].includes(frequency))throw Error('Choose a valid repeat interval.');
 const interval=Number(input.interval??1);
 if(!Number.isInteger(interval)||interval<1||interval>100)throw Error('Repeat interval must be a whole number from 1 to 100.');
 const until=input.until||null,count=input.count===''||input.count==null?null:Number(input.count);
 if(until&&dateNumber(until)===null)throw Error('Repeat end date is invalid.');
 if(count!==null&&(!Number.isInteger(count)||count<1||count>1000))throw Error('Occurrence count must be from 1 to 1000.');
 const weekdays=frequency==='weekly'?(input.weekdays||[]).map(Number):[];
 if(weekdays.some(day=>!Number.isInteger(day)||day<0||day>6)||new Set(weekdays).size!==weekdays.length)throw Error('Selected weekdays are invalid.');
 const exceptions={};
 for(const [date,change] of Object.entries(input.exceptions||{})){
  if(dateNumber(date)===null||!change||typeof change!=='object')throw Error('Meeting exception is invalid.');
  if(change.startsAt&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(change.startsAt))throw Error('Moved meeting time is invalid.');
  if(change.status&&!['Planned','Confirmed','Completed','Cancelled'].includes(change.status))throw Error('Meeting exception status is invalid.');
  if(change.notes!==undefined&&(typeof change.notes!=='string'||change.notes.length>4000))throw Error('Meeting occurrence notes are invalid.');
  if(change.reminderAt!==undefined&&change.reminderAt!==''&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(change.reminderAt))throw Error('Meeting occurrence reminder is invalid.');
  exceptions[date]={...(change.startsAt?{startsAt:change.startsAt}:{}),...(change.status?{status:change.status}:{}),...(change.notes!==undefined?{notes:change.notes}:{}),...(change.reminderAt!==undefined?{reminderAt:change.reminderAt}:{})};
 }
 return {frequency,interval,until,count,weekdays,exceptions};
}

export function meetingOccurrences(meeting,year){
 const start=meeting?.startsAt?.slice(0,10),startNumber=dateNumber(start);
 if(startNumber===null)return [];
 const recurrence=validateRecurrence(meeting.recurrence);
 if(!recurrence)return meeting.status==='Cancelled'||Number(start.slice(0,4))!==year?[]:[{...meeting,seriesId:meeting.id,occurrenceDate:start}];
 const endOfYear=dateNumber(`${year}-12-31`),until=recurrence.until?dateNumber(recurrence.until):Infinity;
 const end=Math.min(endOfYear,until);
 if(end<startNumber)return [];
 const firstYear=Number(start.slice(0,4));
 if(year-firstYear>100)throw Error('Meeting recurrence exceeds the 100-year display limit.');
 const startDate=new Date(startNumber),startDay=startDate.getUTCDate(),startMonth=startDate.getUTCMonth()+1,startWeekday=weekday(startNumber);
 const selected=recurrence.weekdays.length?recurrence.weekdays:[startWeekday];
 const rows=[];let index=0;
 for(let current=startNumber;current<=end;current+=DAY){
  const d=new Date(current),days=(current-startNumber)/DAY,months=(d.getUTCFullYear()-firstYear)*12+d.getUTCMonth()-startDate.getUTCMonth();
  let match=false;
  if(recurrence.frequency==='daily')match=days%recurrence.interval===0;
  else if(recurrence.frequency==='weekly')match=Math.floor((current-(startNumber-startWeekday*DAY))/(7*DAY))%recurrence.interval===0&&selected.includes(weekday(current));
  else if(recurrence.frequency==='monthly')match=months%recurrence.interval===0&&d.getUTCDate()===Math.min(startDay,monthEnd(d.getUTCFullYear(),d.getUTCMonth()+1));
  else match=(d.getUTCFullYear()-firstYear)%recurrence.interval===0&&d.getUTCMonth()+1===startMonth&&d.getUTCDate()===Math.min(startDay,monthEnd(d.getUTCFullYear(),startMonth));
  if(!match)continue;
  index++;
  if(recurrence.count!==null&&index>recurrence.count)break;
  const date=dayString(current),change=recurrence.exceptions[date]||{},status=change.status||meeting.status||'Planned';
  if(status==='Cancelled')continue;
  const startsAt=change.startsAt||date+meeting.startsAt.slice(10);
  if(Number(startsAt.slice(0,4))===year)rows.push({...meeting,...change,startsAt,status,seriesId:meeting.id,occurrenceDate:date,id:meeting.id+'@'+date});
 }
 return rows.sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
}

// Split on the original civil date, not an exception's rescheduled date. Both
// records remain encrypted meetings; callers save both in their existing vault.
export function splitMeetingSeries(meeting,occurrenceDate,changes,newId){
 const recurrence=validateRecurrence(meeting?.recurrence),start=meeting?.startsAt?.slice(0,10);
 if(!recurrence||dateNumber(occurrenceDate)===null||dateNumber(start)===null||occurrenceDate<=start)throw Error('Choose a later occurrence in this series.');
 const selected=meetingOccurrences({...meeting,recurrence:{...recurrence,exceptions:{}},status:'Planned'},Number(occurrenceDate.slice(0,4))).some(row=>row.occurrenceDate===occurrenceDate);
 if(!selected)throw Error('Selected date is not an occurrence in this series.');
 if(!UUID_RE.test(newId||''))throw Error('A new series identity is required.');
 let before=0;
 for(let year=Number(start.slice(0,4));year<=Number(occurrenceDate.slice(0,4));year++){
  for(const row of meetingOccurrences({...meeting,recurrence:{...recurrence,exceptions:{}},status:'Planned'},year))if(row.occurrenceDate<occurrenceDate)before++;
 }
 const previousDate=dayString(dateNumber(occurrenceDate)-DAY);
 const oldExceptions=Object.fromEntries(Object.entries(recurrence.exceptions).filter(([date])=>date<occurrenceDate));
 const old={...meeting,recurrence:{...recurrence,until:recurrence.until&&recurrence.until<previousDate?recurrence.until:previousDate,count:recurrence.count===null?null:before,exceptions:oldExceptions}};
 const startsAt=changes.startsAt||occurrenceDate+meeting.startsAt.slice(10);
 if(dateNumber(startsAt.slice(0,10))===null||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(startsAt))throw Error('New meeting date and time are invalid.');
 const dateShift=(dateNumber(startsAt.slice(0,10))-dateNumber(occurrenceDate))/DAY;
 const shifted=date=>dayString(dateNumber(date)+dateShift*DAY);
 const newExceptions=Object.fromEntries(Object.entries(recurrence.exceptions).filter(([date])=>date>occurrenceDate).map(([date,value])=>[shifted(date),value]));
 const shift=(weekday(dateNumber(startsAt.slice(0,10)))-weekday(dateNumber(occurrenceDate))+7)%7;
 const weekdays=recurrence.frequency==='weekly'&&shift?recurrence.weekdays.map(day=>(day+shift)%7).sort((a,b)=>a-b):recurrence.weekdays;
 const next={...meeting,...changes,id:newId,startsAt,recurrence:{...recurrence,weekdays,until:recurrence.until?shifted(recurrence.until):null,count:recurrence.count===null?null:recurrence.count-before,exceptions:newExceptions}};
 validateRecurrence(old.recurrence);validateRecurrence(next.recurrence);
 return {old,next};
}
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

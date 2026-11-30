const SINGAPORE='Asia/Singapore';
const DAYPARTS=[['Morning',0,12],['Afternoon',12,18],['Night',18,24]];

export function meetingSlot(startsAt){
 const source=String(startsAt||'');
 let date, hour, minute;
 const local=source.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?:$|:\d{2}$)/);
 if(local){date=local[1];hour=Number(local[2]);minute=Number(local[3])}
 else {
  const instant=new Date(source);
  if(!Number.isFinite(instant.getTime()))return null;
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:SINGAPORE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(instant).map(part=>[part.type,part.value]));
  date=`${parts.year}-${parts.month}-${parts.day}`;hour=Number(parts.hour);minute=Number(parts.minute);
 }
 if(hour<0||hour>23||minute<0||minute>59)return null;
 const period=DAYPARTS.find(([,start,end])=>hour>=start&&hour<end)?.[0];
 return {date,period,time:`${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`,sortKey:`${date}T${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`};
}

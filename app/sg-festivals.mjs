// Singapore public holidays and festivals for the Planner calendar (owner request, 27 Oct 2026):
// for wishing clients, and for spotting a weekly meeting that falls on a holiday.
// Public holidays are MOM's gazetted lists (2026 announced 2025; 2027 announced 18 Jun 2026), including the
// Monday in lieu when a holiday falls on a Sunday. Islamic, Hindu and Buddhist dates follow those lists only.
// Chinese festivals come from the browser's Chinese calendar; Western observances are computed.
const PUBLIC_HOLIDAYS={
 2026:[['01-01',"New Year's Day"],['02-17','Chinese New Year'],['02-18','Chinese New Year (2nd day)'],['03-21','Hari Raya Puasa'],['04-03','Good Friday'],['05-01','Labour Day'],['05-27','Hari Raya Haji'],['05-31','Vesak Day'],['06-01','Vesak Day (in lieu)'],['08-09','National Day'],['08-10','National Day (in lieu)'],['11-08','Deepavali'],['11-09','Deepavali (in lieu)'],['12-25','Christmas Day']],
 2027:[['01-01',"New Year's Day"],['02-06','Chinese New Year'],['02-07','Chinese New Year (2nd day)'],['02-08','Chinese New Year (in lieu)'],['03-10','Hari Raya Puasa'],['03-26','Good Friday'],['05-01','Labour Day'],['05-17','Hari Raya Haji'],['05-20','Vesak Day'],['08-09','National Day'],['10-28','Deepavali'],['12-25','Christmas Day']],
};
// Solar-term festivals (Qingming, Dongzhi) shift by a day between years, so they are listed, not computed.
const SOLAR_TERMS={2026:[['04-05','Qingming Festival'],['12-22','Dongzhi (Winter Solstice)']],2027:[['04-05','Qingming Festival'],['12-22','Dongzhi (Winter Solstice)']]};
const LUNAR=[['1/15','Chap Goh Mei (Lantern Festival)'],['5/5','Dragon Boat Festival'],['7/7','Qixi (Chinese Valentine’s Day)'],['7/15','Hungry Ghost Festival'],['8/15','Mid-Autumn Festival'],['9/9','Double Ninth Festival']];
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.toISOString().slice(0,10);
// nth weekday (0=Sun) of a month, e.g. Mother's Day = 2nd Sunday of May.
const nthWeekday=(year,month,weekday,n)=>{const first=new Date(Date.UTC(year,month-1,1)).getUTCDay();return `${year}-${pad(month)}-${pad(1+(weekday-first+7)%7+(n-1)*7)}`};
function easter(year){const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);return `${year}-${pad(Math.floor((h+l-7*m+114)/31))}-${pad((h+l-7*m+114)%31+1)}`}
function lunarDays(year){
 let fmt;try{fmt=new Intl.DateTimeFormat('en-u-ca-chinese',{timeZone:'UTC',month:'numeric',day:'numeric'})}catch{return []}
 const out=[];
 for(let t=Date.UTC(year,0,1);t<Date.UTC(year+1,0,1);t+=86400000){
  const parts=fmt.formatToParts(new Date(t)),md=`${parts.find(p=>p.type==='month')?.value}/${parts.find(p=>p.type==='day')?.value}`;// leap months read "6bis" and never match
  const hit=LUNAR.find(([k])=>k===md);if(hit)out.push([ymd(new Date(t)),hit[1]]);
  if(md==='1/1'){out.push([ymd(new Date(t-86400000)),'Chinese New Year’s Eve']);if(!PUBLIC_HOLIDAYS[year])out.push([ymd(new Date(t)),'Chinese New Year',true])}
 }
 return out;
}
const cache=new Map();
// [{date,name,holiday}] for one calendar year, sorted by date. holiday=true only for gazetted public holidays.
export function sgFestivals(year){
 year=Number(year);if(cache.has(year))return cache.get(year);
 const holidays=(PUBLIC_HOLIDAYS[year]||[['01-01',"New Year's Day"],['05-01','Labour Day'],['08-09','National Day'],['12-25','Christmas Day']]).map(([md,name])=>({date:`${year}-${md}`,name,holiday:true}));
 const goodFriday=ymd(new Date(Date.parse(easter(year)+'T00:00:00Z')-2*86400000));
 if(!PUBLIC_HOLIDAYS[year])holidays.push({date:goodFriday,name:'Good Friday',holiday:true});
 const observances=[[`${year}-02-14`,'Valentine’s Day'],[`${year}-03-08`,'International Women’s Day'],[easter(year),'Easter Sunday'],[nthWeekday(year,5,0,2),'Mother’s Day'],[nthWeekday(year,6,0,3),'Father’s Day'],
  [nthWeekday(year,9,5,1),'Teachers’ Day'],[nthWeekday(year,10,5,1),'Children’s Day'],[`${year}-10-31`,'Halloween'],[`${year}-12-24`,'Christmas Eve'],[`${year}-12-31`,'New Year’s Eve'],
  ...(SOLAR_TERMS[year]||[]).map(([md,name])=>[`${year}-${md}`,name]),...lunarDays(year)].map(([date,name,holiday=false])=>({date,name,holiday}));
 const rows=[...holidays,...observances].filter(r=>r.date.startsWith(String(year))).sort((a,b)=>a.date.localeCompare(b.date)||Number(b.holiday)-Number(a.holiday));
 cache.set(year,rows);return rows;
}
export const publicHolidayOn=date=>sgFestivals(Number(String(date).slice(0,4))).find(r=>r.date===date&&r.holiday)||null;
export const festivalsOn=date=>sgFestivals(Number(String(date).slice(0,4))).filter(r=>r.date===date);

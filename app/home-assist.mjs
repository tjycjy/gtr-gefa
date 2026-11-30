// Home assist (owner request, 16 Nov 2026: "key in less, more automation").
// "Coming up": relationship moments worked out from what is already recorded (policy anniversaries, maturities, last premiums,
// CPF-age milestones, a child turning 18/21, birthdays this week), each with a WhatsApp draft (text only; the adviser picks the contact).
// "To complete": the few missing details that stop G.T.R. from forecasting, reminding or matching on its own.
import {addMonths} from './commission-schedule.mjs';
import {GENERAL_CATEGORIES} from './products.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const first=p=>String(p?.alias||p?.name||'').trim().split(/\s+/)[0]||'there';
const wa=text=>'https://wa.me/?text='+encodeURIComponent(text);
const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'');
const plus=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const dmy=d=>d.split('-').reverse().join('/');
const GI=new Set(GENERAL_CATEGORIES);
const live=p=>!p.archivedAt&&!p.deletedAt;
// Next occurrence of a yearly date (month-day of `date`) on or after `from`; 29 Feb falls on 28 Feb in other years.
export function nextYearly(date,from){
 if(!iso(date))return null;const y=Number(from.slice(0,4));
 for(const year of [y,y+1]){const md=date.slice(5);const cand=`${year}-${md==='02-29'&&!(year%4===0&&(year%100!==0||year%400===0))?'02-28':md}`;if(cand>=from&&cand>date)return cand}
 return null;
}
const ageOn=(birth,on)=>Number(on.slice(0,4))-Number(birth.slice(0,4))-(on.slice(5)<birth.slice(5)?1:0);

export function comingUp(records,today,days=30){
 const until=plus(today,days),out=[];
 const people=(records||[]).filter(r=>r.kind==='client'&&!r.deletedAt&&!r.archivedAt);
 for(const person of people){
  const n=first(person);
  for(const policy of (person.policies||[]).filter(live)){
   if(GI.has(policy.category))continue;  // GI renewals live on the General insurance page
   const what=policy.productName||'policy',mine=policy.soldBy!=='other';
   const ann=mine&&nextYearly(policy.startDate,today);
   if(ann&&ann<=until){const years=Number(ann.slice(0,4))-Number(policy.startDate.slice(0,4));out.push({date:ann,person,kind:'Policy anniversary',detail:`${what} · ${years} year${years===1?'':'s'}`,message:`Hi ${n}! Your ${what} turns ${years} on ${dmy(ann)}. Thank you for trusting me all this while. Shall we do a quick review to make sure your cover still fits where you are now?`})}
   const mat=policy.detailFacts?.maturityDate;
   if(iso(mat)&&mat>=today&&mat<=plus(today,60))out.push({date:mat,person,kind:'Maturity',detail:what,message:`Hi ${n}! Your ${what} matures on ${dmy(mat)}. Let's plan what to do with the payout before it comes in. When are you free for a short chat?`});
   const end=policy.paymentEndDate;
   if(mine&&iso(end)&&end>=today&&end<=plus(today,60))out.push({date:end,person,kind:'Last premium',detail:what,message:`Hi ${n}! Good news: your last premium for ${what} is due around ${dmy(end)}, after that it's fully paid up. Happy to walk you through what this means for your plan.`});
  }
  if(iso(person.birthday)){
   const bd=nextYearly(person.birthday,today);
   if(bd&&bd<=until){const age=ageOn(person.birthday,bd);
    if([55,62,63,65].includes(age))out.push({date:bd,person,kind:`Turns ${age}`,detail:age===55?'CPF: Retirement Account forms; withdrawals above the retirement sum':age===65?'CPF LIFE payouts can start; MediShield Life premiums rise':'CPF LIFE payout eligibility age',message:`Hi ${n}! You're turning ${age} soon. That's a big CPF milestone. Want me to walk you through your options so you get the most out of it?`});
    else if(bd<=plus(today,7))out.push({date:bd,person,kind:'Birthday',detail:`turns ${age}`,message:`Happy birthday ${n}! 🎉 Wishing you a great year ahead!`});}
  }
  if(iso(person.childBirthday)){
   const cb=nextYearly(person.childBirthday,today),age=cb&&ageOn(person.childBirthday,cb);
   if(cb&&cb<=until&&[18,21].includes(age))out.push({date:cb,person,kind:`Child turns ${age}`,detail:age===18?'Juvenile policies can move to the child; first own cover':'Adult cover, first job',message:`Hi ${n}! Your child turns ${age} soon. Time flies! It's a good moment to look at their own cover${age===18?' and whether any policies should be transferred to them':''}. Want to chat?`});
  }
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date));
}

export function toComplete(records){
 const out=[],cases=(records||[]).filter(r=>r.kind==='production'&&!r.deletedAt&&r.caseStatus!=='CANCELLED');
 for(const person of (records||[]).filter(r=>['client','lead'].includes(r.kind)&&!r.deletedAt&&!r.archivedAt)){
  if(person.kind==='client'&&!iso(person.birthday))out.push({person,what:'Birthday',why:'age milestones, birthday wishes and premium estimates'});
  for(const policy of (person.policies||[]).filter(p=>live(p)&&p.soldBy!=='other')){
   const name=policy.productName||'a policy';
   if(!iso(policy.startDate)&&!iso(policy.firstPaymentDate))out.push({person,what:`Start date · ${name}`,why:GI.has(policy.category)?'renewal reminders':'commission forecast and anniversaries'});
   else if(!(Number(policy.premiumAmount)>0))out.push({person,what:`Premium · ${name}`,why:'commission forecast and premium reminders'});
   if(policy.premiumType==='limited'&&!policy.paymentTermYears&&!policy.paymentEndDate)out.push({person,what:`Premium term · ${name}`,why:'GEFA commission rate (depends on the term)'});
  }
 }
 const noRate=cases.filter(c=>!c.scheduleId).length;
 if(noRate)out.push({person:null,what:`${noRate} commission case${noRate===1?'':'s'} without a rate`,why:'open Performance & Earnings: the autopilot can attach GEFA rates'});
 return out;
}

export function mountHomeAssist(container,{records,today,openPerson=()=>{},openPage=()=>{}}){
 const rs=records(),up=comingUp(rs,today),todo=toComplete(rs);
 if(!up.length&&!todo.length)return;
 const section=document.createElement('section');section.className='card home-assist';
 section.innerHTML=`${up.length?`<div class="home-card-head"><div><span class="eyebrow">COMING UP · NEXT 30 DAYS</span><h3>Moments to reach out</h3></div></div>
  <div class="list">${up.slice(0,8).map(x=>`<div class="list-row gi-row"><div><strong>${esc(dmy(x.date))} · ${esc(x.person.name)}</strong><small class="muted">${esc(x.kind)} · ${esc(x.detail)}</small></div><div class="form-actions"><a class="secondary small" target="_blank" rel="noopener" href="${wa(x.message)}">WhatsApp draft</a><button type="button" class="quiet small" data-person="${esc(x.person.id)}">Open</button></div></div>`).join('')}</div>${up.length>8?`<p class="fine">+${up.length-8} more this month.</p>`:''}`:''}
  ${todo.length?`<details ${up.length?'':'open'}><summary>To complete (${todo.length}): details that let G.T.R. work on its own</summary><div class="list">${todo.slice(0,12).map(x=>`<div class="list-row gi-row"><div><strong>${esc(x.person?x.person.name+' · ':'')}${esc(x.what)}</strong><small class="muted">needed for ${esc(x.why)}</small></div>${x.person?`<button type="button" class="quiet small" data-person="${esc(x.person.id)}">Fix</button>`:'<button type="button" class="quiet small" data-page="commission">Open</button>'}</div>`).join('')}</div>${todo.length>12?`<p class="fine">+${todo.length-12} more.</p>`:''}</details>`:''}`;
 container.append(section);
 section.querySelectorAll('[data-person]').forEach(b=>b.onclick=()=>openPerson(b.dataset.person));
 section.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>openPage(b.dataset.page));
}

// Calendar → meetings: external calendar events (title + time, when a calendar is linked) whose title names a client become one-tap meetings.
// A client matches on the full name, or on two of its words, or a unique alias; events already logged are skipped.
const words=s=>String(s||'').toLowerCase().replace(/^test\s*\/\s*synthetic\s*/,'').replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(w=>w.length>1);
export function matchClient(title,people){
 const t=` ${words(title).join(' ')} `,hits=[];
 for(const p of people){const name=words(p.name),alias=words(p.alias);
  if(name.length>1&&t.includes(` ${name.join(' ')} `))hits.push([3,p]);
  else if(name.length>1&&name.filter(w=>t.includes(` ${w} `)).length>=2)hits.push([2,p]);
  else if(alias.length&&t.includes(` ${alias.join(' ')} `))hits.push([1,p]);}
 hits.sort((a,b)=>b[0]-a[0]);
 return hits.length&&(hits.length===1||hits[0][0]>hits[1][0])?hits[0][1]:null;
}
export function calendarMeetings(events,records){
 const people=(records||[]).filter(r=>['client','lead'].includes(r.kind)&&!r.deletedAt&&!r.archivedAt);
 const meetings=(records||[]).filter(r=>r.kind==='meeting'&&!r.deletedAt);
 const out=[];
 for(const e of events||[]){
  if(e.allDay||!e.title)continue;const person=matchClient(e.title,people);if(!person)continue;
  const startsAt=`${e.date}T${e.start}`;if(meetings.some(m=>m.clientId===person.id&&String(m.startsAt).slice(0,16)===startsAt))continue;
  const [sh,sm]=e.start.split(':').map(Number),[eh,em]=e.end.split(':').map(Number),mins=Math.min(480,Math.max(15,(eh*60+em)-(sh*60+sm)||60));
  out.push({event:e,person,record:{id:crypto.randomUUID(),kind:'meeting',clientId:person.id,title:e.title.slice(0,140),startsAt,durationMinutes:mins,status:'Planned',source:'Linked calendar',createdAt:new Date().toISOString()}});
 }
 return out;
}
export async function mountCalendarMeetings(container,{records,fetchEvents,onSaveMany,openPerson=()=>{}}){
 let result;try{result=await fetchEvents()}catch{return}
 if(result?.state!=='ok')return;
 const found=calendarMeetings(result.busy,records());if(!found.length)return;
 const section=document.createElement('section');section.className='card home-assist';
 section.innerHTML=`<div class="home-card-head"><div><span class="eyebrow">FROM YOUR GOOGLE CALENDAR</span><h3>${found.length} client appointment${found.length===1?'':'s'} not in G.T.R. yet</h3></div></div>
  <div class="list">${found.map((f,i)=>`<div class="list-row gi-row"><div><strong>${esc(dmy(f.event.date))} ${esc(f.event.start)} · ${esc(f.person.name)}</strong><small class="muted">${esc(f.event.title)}</small></div><button type="button" class="secondary small" data-log="${i}">Log meeting</button></div>`).join('')}</div>
  <div class="form-actions"><button type="button" class="primary small" id="logAllMeetings">Log all ${found.length}</button></div>`;
 container.append(section);
 section.querySelectorAll('[data-log]').forEach(b=>b.onclick=()=>onSaveMany([found[Number(b.dataset.log)].record],'Meeting logged from your calendar.'));
 section.querySelector('#logAllMeetings').onclick=()=>onSaveMany(found.map(f=>f.record),`${found.length} meeting(s) logged from your calendar.`);
}

// Home in the approved "G.T.R. Fresh" layout (17 Nov 2026): greeting, green month card,
// 8 Grab-style shortcuts and "Needs you today". The older Home widgets sit below in "More on your day".
import {weeklyBriefing,briefingState} from './client-insights.mjs';
import {coverMap,strategyPlan} from './whole-life.mjs';
import {ageOf} from './audiences.mjs';
import {earningsSnapshot} from './performance-earnings.mjs';
import {yearCountdown} from './dates.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'S$'+Math.round(Number(n)||0).toLocaleString('en-SG');
const initials=name=>String(name||'?').replace(/^TEST\s*\/\s*SYNTHETIC\s*/i,'').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'?';
const TONES=[['#E3F5EC','#006B47'],['#FFF4D6','#8A5A00'],['#EEF1EF','#3E4A44']]; // palette only: green, sun, tinted grey (17 Nov)
const tone=id=>TONES[[...String(id)].reduce((n,c)=>n+c.charCodeAt(0),0)%TONES.length];
const TAG={followup:['Review','sun'],premium:['Overdue','red'],birthday:['Life event','green'],anniversary:['Review','sun'],contact:['Check in','grey'],gap:['Upsell','sun'],data:['Check','grey'],upsell:['Upsell','sun'],switch:['Switch','sun']};
const icon=(bg,fg,path)=>`<span class="fh-icon" style="background:${bg}"><svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span>`;
export const FRESH_SHORTCUTS=[
 ['Reviews','data-page="clients" data-fresh-filter="followup"','#E3F5EC','#00875A','<path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4"/>'],
 ['GI leads','data-page="gi"','#FFF4D6','#B87800','<path d="M4 17l6-6 4 4 6-7M14 8h6v6"/>'],
 ['New client','data-new="client"','#E6F0FF','#2F6FD6','<circle cx="10" cy="8" r="3.5"/><path d="M3 20c1-4 4-6 7-6M18 13v6M15 16h6"/>'],
 ['Quick capture','data-page="capture"','#FDECEB','#D3342B','<path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="4"/>'],
 ['Whiteboard','data-page="whiteboard"','#F1EAFE','#7A4CD9','<path d="M3 5h18v12H3zM8 21h8M12 17v4M7 13l3-3 2 2 4-4"/>'],
 ['Forms','data-page="forms"','#E3F5EC','#00875A','<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"/>'],
 ['Commission rates','data-page="commissionrates"','#FFF4D6','#B87800','<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5"/>'],
 ['All tools','data-page="tools"','#E6F0FF','#2F6FD6','<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>']];

// Commission paid this year: GE statements when imported (the official figure), else case receipts.
export function paidSoFar(records,year){
 try{const e=earningsSnapshot(records,year),o=e.official;const months=o.rows.map(r=>r.period).sort();
  return {paid:o.rows.length?o.totals.paidCommission:e.paid,fyc:o.rows.length?o.totals.fyc:e.recognised,cases:e.caseCount,source:o.rows.length?'GE statements':'case receipts',latest:months.at(-1)||null}}
 catch(error){console.warn('paid so far',error);return {paid:0,fyc:0,cases:0,source:'',latest:null}}
}

// Items for "Needs you today": switches due, then the weekly briefing (follow-ups, premiums, life events, gaps),
// then lifestyle upsells (e.g. a driver with no motor plan), one card per person.
export function needsYou(records,day){
 const clients=records.filter(r=>r.kind==='client'&&!r.archivedAt&&!r.deletedAt),byId=new Map(records.filter(r=>['client','lead'].includes(r.kind)).map(r=>[r.id,r])),out=[],seen=new Set();
 const add=(person,kind,line,why)=>{if(!person||seen.has(person.id))return;seen.add(person.id);out.push({person,kind,line,why})};
 for(const c of clients)for(const s of strategyPlan(c,{today:day}).due)add(c,'switch',`Age ${s.age}: ${s.label}`,s.note||'Plan the switch at the next review.');
 let brief=[];try{brief=weeklyBriefing(records,day,briefingState(records))}catch(error){console.warn('needs you',error)}
 for(const b of brief)if(b.personId)add(byId.get(b.personId),b.kind,b.detail,b.title.split(' · ')[0]);
 for(const c of clients){let m;try{m=coverMap(c,{today:day})}catch{continue}const miss=m.lifestyle.filter(x=>x.status==='missing');if(miss.length)add(c,'upsell',`${m.withUs} ${m.withUs===1?'policy':'policies'} with you`,`${miss.map(x=>x.why).join(', ')}: no ${miss.map(x=>x.label.split(' · ').pop()).join(' or ')} plan with you yet.`)}
 return out;
}

// What sits behind the three month-card numbers (owner, 20 Nov 2026: "so I know what to do"): tap one to list the
// clients, each opening their page. dd/mm for dates.
const dm=d=>d?`${d.slice(8,10)}/${d.slice(5,7)}`:'';
export function statLists(clients,maps,day){
 const month=day.slice(0,7),names=m=>m.missing.map(x=>{const n=x.label.split(' · ').pop();return n.charAt(0).toUpperCase()+n.slice(1)});
 const policies=maps.map(m=>({person:m.person,badge:String(m.withUs),line:`${m.withUs} ${m.withUs===1?'policy':'policies'} with you${m.missing.length?` · no plan yet for ${names(m).slice(0,3).join(', ')}`:''}`,sort:m.withUs})).sort((a,b)=>a.sort-b.sort||a.person.name.localeCompare(b.person.name));
 const reviews=clients.flatMap(c=>{const due=[['reviewDue','Review due'],['followUp','Follow-up']].filter(([k])=>String(c[k]||'').slice(0,7)===month).map(([k,l])=>({date:String(c[k]).slice(0,10),label:l}));
  return due.length?[{person:c,badge:dm(due[0].date),line:due.map(x=>`${x.label} ${dm(x.date)}${x.date<day?' · overdue':''}`).join(' · '),sort:due[0].date}]:[]}).sort((a,b)=>a.sort.localeCompare(b.sort));
 const upsell=maps.filter(m=>m.missing.length).map(m=>({person:m.person,badge:String(m.missing.length),line:names(m).join(', '),sort:-m.missing.length})).sort((a,b)=>a.sort-b.sort||a.person.name.localeCompare(b.person.name));
 return {policies,reviews,upsell};
}
const STAT_TITLES={policies:['Policies per client','Fewest policies with you first'],reviews:['Reviews this month','By due date'],upsell:['Upsell chances','Covers each client has no plan for yet, most first']};
function statPanel(key,list){
 const [title,hint]=STAT_TITLES[key];
 return `<section class="fh-stat-list" data-fh-list="${key}" hidden><div class="fh-right-head"><h2>${title}</h2><button type="button" class="fh-link" data-fh-close>Close</button></div><p class="fine">${hint}</p>
 ${list.length?`<div class="fh-stat-rows">${list.map(x=>{const [bg,fg]=tone(x.person.id);return `<button type="button" class="fh-need" data-person="${esc(x.person.id)}"><span class="fh-avatar" style="background:${bg};color:${fg}">${esc(initials(x.person.name))}</span><div class="fh-who"><strong>${esc(x.person.name)}</strong><small>${esc(x.line)}</small></div><span class="fh-tag sun">${esc(x.badge)}</span></button>`}).join('')}</div>`:'<p class="fine">Nothing here right now.</p>'}</section>`;
}

export function freshHomeHTML(records,{day}){
 const year=day.slice(0,4),earn=paidSoFar(records,year);
 const clients=records.filter(r=>r.kind==='client'&&!r.archivedAt&&!r.deletedAt);
 const maps=clients.map(c=>{try{return {...coverMap(c,{today:day}),person:c}}catch{return null}}).filter(Boolean),lists=statLists(clients,maps,day);
 const perClient=maps.length?maps.reduce((n,m)=>n+m.withUs,0)/maps.length:0,upsell=maps.reduce((n,m)=>n+m.missing.length,0);
 const month=day.slice(0,7),reviews=clients.filter(c=>String(c.reviewDue||'').slice(0,7)===month||String(c.followUp||'').slice(0,7)===month).length;
 const d=new Date(day+'T12:00:00+08:00'),hour=Number(new Intl.DateTimeFormat('en-SG',{timeZone:'Asia/Singapore',hour:'numeric',hourCycle:'h23'}).format(new Date()));
 const greet=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
 const dateText=d.toLocaleDateString('en-SG',{weekday:'long',day:'numeric',month:'short',timeZone:'Asia/Singapore'});
 const items=needsYou(records,day);
 const card=(x,i)=>{const [bg,fg]=tone(x.person.id),[tag,t]=TAG[x.kind]||['Follow up','grey'],age=ageOf(x.person,day);
  const head=`<span class="fh-avatar" style="background:${bg};color:${fg}">${esc(initials(x.person.name))}</span><div class="fh-who"><strong>${esc(x.person.name)}${age!=null?` · ${age}`:''}</strong><small>${esc(x.line)}</small></div><span class="fh-tag ${t}">${tag}</span>`;
  return i===0?`<article class="fh-need first"><div class="fh-need-head">${head}</div><p>${esc(x.why)}</p><div class="fh-need-actions"><button type="button" class="primary" data-person="${esc(x.person.id)}">Open client</button><button type="button" class="secondary" data-fresh-report="${esc(x.person.id)}">Make report</button></div></article>`
   :`<button type="button" class="fh-need" data-person="${esc(x.person.id)}">${head}</button>`};
 // Greeting and "Needs you today" share the top row so the month card and the first card start level (20 Nov 2026).
 return `<div class="fresh-home"><div class="fh-greet"><p class="fh-date">${esc(dateText)}</p><h1 class="fh-title">${greet}, ready to grow?</h1></div>
 <div class="fh-right-head fh-needs-head"><h2>Needs you today</h2>${items.length>5?`<button type="button" class="fh-link" data-fresh-more>See all ${items.length}</button>`:''}</div>
 <div class="fh-left">
 <section class="fh-month" aria-label="This month"><div class="fh-month-top"><div><small>${year} commission so far${earn.latest?` · to ${esc(earn.latest.slice(5,7))}/${esc(earn.latest.slice(0,4))}`:''}</small><strong>${money(earn.paid)}</strong></div><button type="button" class="fh-pill" data-page="commission">Earnings</button></div>
 ${(c=>`<div class="fh-year" aria-label="Year countdown"><div class="fh-year-top"><span>Day ${c.dayOfYear} of ${c.total}</span><span><b>${c.left}</b> ${c.left===1?'day':'days'} left in ${c.year}</span></div><div class="fh-year-bar" role="progressbar" aria-valuemin="1" aria-valuemax="${c.total}" aria-valuenow="${c.dayOfYear}"><i style="width:${(c.dayOfYear/c.total*100).toFixed(1)}%"></i></div></div>`)(yearCountdown(day))}
 <div class="fh-stats"><button type="button" data-fh-stat="policies" aria-expanded="false"><b>${perClient.toFixed(1)}</b><small>average policies per client</small></button><button type="button" data-fh-stat="reviews" aria-expanded="false"><b>${reviews}</b><small>reviews this month</small></button><button type="button" data-fh-stat="upsell" aria-expanded="false"><b>${upsell}</b><small>upsell chances</small></button></div></section>
 ${Object.entries(lists).map(([k,l])=>statPanel(k,l)).join('')}
 <nav class="fh-shortcuts" aria-label="Shortcuts">${FRESH_SHORTCUTS.map(([label,attrs,bg,fg,path])=>`<button type="button" class="fh-shortcut" ${attrs}>${icon(bg,fg,path)}<span>${label}</span></button>`).join('')}</nav>
 </div><div class="fh-right">
 ${items.length?items.map((x,i)=>i<5?card(x,i):card(x,i).replace(/^<(\w+) /,'<$1 hidden data-fh-extra ')).join(''):'<div class="fh-empty empty-state"><span aria-hidden="true">☀️</span><p>Nothing urgent today. A good day to review a client.</p><button type="button" class="primary" data-page="clients">Pick a client to review</button></div>'}</div></div>`;
}

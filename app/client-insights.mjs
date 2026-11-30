// Client insights computed on this device (owner request, 27 Oct 2026): the weekly "who to contact" briefing,
// the one-page meeting brief, and the de-identified view used for the optional AI chat and the anonymised export.
// Nothing here sends data anywhere. De-identified output carries no names, NRIC, contact details, policy numbers,
// addresses or free-text notes; people become "Client A", "Client B", ….
import {inPlanning} from './policy-state.mjs';
import {advisoryRules,advisorySnapshot} from './advisory-rules.mjs';
import {coverageEntries,hospitalIncomeEntries} from './composite-policy.mjs';
import {contactStatus} from './relationship-contact.mjs';
import {premiumWatch,servicingSettings} from './premium-servicing.mjs';
import {sgFestivals} from './sg-festivals.mjs';
import {householdFor,relationBetween} from './household.mjs';
import {meetingOccurrences} from './meeting-recurrence.mjs';
import {financialSnapshot} from './planning.mjs';
import {recordIssues} from './record-checks.mjs';
import {isGeneral} from './products.mjs';
import {isCompany,companyGaps} from './company.mjs';

export const BRIEFING_STATE_ID='alfred-briefing-state-v1';
const DAY=86400000;
const iso=v=>/^\d{4}-\d{2}-\d{2}/.test(String(v||''));
const addDays=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*DAY).toISOString().slice(0,10);
const between=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/DAY);
const people=records=>(records||[]).filter(r=>['client','lead'].includes(r.kind)&&!r.archivedAt&&!r.deletedAt);
export const firstName=p=>String(p?.alias||p?.name||'').trim().split(/\s+/)[0]||'there';
// Next yearly occurrence of a month-day on or after `from` (29 Feb falls on 28 Feb in other years).
function nextYearly(date,from){
 if(!iso(date))return null;const md=date.slice(5,10);
 for(const y of [Number(from.slice(0,4)),Number(from.slice(0,4))+1]){const leap=(y%4===0&&y%100!==0)||y%400===0,d=`${y}-${md==='02-29'&&!leap?'02-28':md}`;if(d>=from)return d}
 return null;
}
export function ageOn(birthday,on){if(!iso(birthday)||Number(birthday.slice(0,4))<1900)return null;let a=Number(on.slice(0,4))-Number(birthday.slice(0,4));if(on.slice(5,10)<birthday.slice(5,10))a--;return a>=0&&a<130?a:null}
const band=a=>a==null?null:a<20?'under 20':a>=70?'70+':`${Math.floor(a/5)*5}–${Math.floor(a/5)*5+4}`;
const sum=rows=>{const known=rows.filter(r=>r.amount!==''&&r.amount!=null);return known.length?known.reduce((t,r)=>t+Number(r.amount),0):null};
const WARD=['Private','A','B1','B2','C'];

// Everything the app knows about one person, in one structured object (identifying fields kept separate).
export function clientProfile(person,records,today){
 const active=(person.policies||[]).filter(inPlanning),fin=financialSnapshot(person);
 // A half-recorded policy (e.g. no premium frequency yet) must not hide the rest of the client.
 let adv={};try{adv=advisorySnapshot(person,advisoryRules(records,person))}catch{const c=k=>sum(coverageEntries(active,k));adv={deathCover:c('death'),ciCover:c('ci'),eciCover:c('eci'),tpdCover:null,deathTarget:null,ciTarget:null,deathShortfall:null,ciShortfall:null,annualPremiumTotal:null,premiumPercent:null}}
 const hospital=active.filter(p=>p.category==='hospital').map(p=>{const f=p.detailFacts||{};const cls=f.hospitalClass||(f.wardType==='Private'?'Private':f.wardType?'Government':'');return {product:p.productName||'Hospital plan',class:cls||null,ward:f.wardType||null,rider:f.rider||null}});
 const best=[...hospital].sort((a,b)=>(a.class==='Private'?0:WARD.indexOf(a.ward)+1||9)-(b.class==='Private'?0:WARD.indexOf(b.ward)+1||9))[0];
 const income=hospitalIncomeEntries(active),ip=active.filter(p=>p.category==='income_protection').map(p=>Number(p.detailFacts?.monthlyBenefit)).filter(Number.isFinite);
 let contact=null;try{contact=contactStatus(person,today)}catch{}
 const meetings=(records||[]).filter(r=>r.kind==='meeting'&&r.clientId===person.id&&!r.deletedAt);
 const past=meetings.filter(m=>String(m.startsAt).slice(0,10)<=today).sort((a,b)=>String(b.startsAt).localeCompare(String(a.startsAt)));
 const next=meetings.flatMap(m=>m.recurrence?[Number(today.slice(0,4)),Number(today.slice(0,4))+1].flatMap(y=>meetingOccurrences(m,y)).map(o=>({...m,startsAt:o.startsAt,status:o.status||m.status})):[m]).filter(m=>String(m.startsAt).slice(0,10)>=today&&(m.status||'Planned')!=='Cancelled').sort((a,b)=>String(a.startsAt).localeCompare(String(b.startsAt)))[0]||null;
 const household=householdFor(person.id,records),byId=new Map((records||[]).map(r=>[r.id,r]));
 const family=(household?.members||[]).filter(m=>m.personId!==person.id&&m.status!=='former').map(m=>{const r=byId.get(m.personId);return {personId:m.personId,name:r?.name||'',role:relationBetween(household,person.id,m.personId)||m.roleLabel||m.role,age:ageOn(r?.birthday,today),dependant:!!m.financialDependant,isClient:['client','lead'].includes(r?.kind)}});
 const policies=active.map(p=>({id:p.id,product:p.productName||'Policy',insurer:p.insurer==='Other'||p.insurer==='Other / Overseas'?p.otherInsurer||p.insurer:p.insurer||'',category:p.category,sumAssured:p.sumAssured??null,premium:p.premiumAmount??null,frequency:p.premiumFrequency||p.premiumType||'',startDate:p.startDate||null,soldBy:p.soldBy==='other'?'other':'me',riders:[...(p.productModel==='gla4'&&p.ciRider?.name?[{name:p.ciRider.name,covers:p.ciRider.name==='GREAT CI Advantage Plus Rider'?'ci_eci':'ci',sumAssured:p.ciRider.sumAssured??null,recordedIn:'GLA4 section'}]:[]),...(p.riders||[]).map(r=>({name:r.name,covers:r.covers,sumAssured:r.sumAssured??null}))]}));
 const profile={id:person.id,kind:person.kind,stage:person.stage||null,name:person.name,age:ageOn(person.birthday,today),occupation:person.occupation||null,// Left blank, the dependant count comes from the people linked as financial dependants in Family (auto-fill).
  dependantCount:person.dependantCount===''||person.dependantCount==null?(household?family.filter(f=>f.dependant).length:null):Number(person.dependantCount),
  annualIncome:fin.annualIncome,monthlyExpenses:fin.monthlyExpenses,netWorth:fin.netWorth,
  cover:{death:adv.deathCover,tpd:adv.tpdCover,ci:adv.ciCover,eci:adv.eciCover,accident:sum(coverageEntries(active,'accident')),longTermCare:active.some(p=>p.category==='long_term_care')||coverageEntries(active,'long_term_care').length>0,incomeProtectionMonthly:ip.length?ip.reduce((a,b)=>a+b,0):null,
   hospital:best?{class:best.class,ward:best.ward,plans:hospital.length}:null,hospitalIncomePerDay:income.length?income.reduce((t,r)=>t+Number(r.perDay||0),0):null},
  targets:{death:adv.deathTarget,ci:adv.ciTarget},shortfall:{death:adv.deathShortfall,ci:adv.ciShortfall},annualPremium:adv.annualPremiumTotal,premiumPercentOfIncome:adv.premiumPercent==null?null:Math.round(adv.premiumPercent*10)/10,
  policies,family,contact:contact?{status:contact.status,daysSince:contact.daysSinceContact,interval:contact.intervalDays}:null,
  lastMeeting:past[0]?{date:String(past[0].startsAt).slice(0,10),title:past[0].title||'',notes:past[0].notes||'',questions:past[0].questions||''}:null,nextMeeting:next?{date:String(next.startsAt).slice(0,10),time:String(next.startsAt).slice(11,16),title:next.title||''}:null,
  openTasks:(records||[]).filter(r=>r.kind==='task'&&r.status==='OPEN'&&r.clientId===person.id).map(t=>({title:t.title,due:t.dueDate})),
  dates:{birthday:nextYearly(person.birthday,today),policyAnniversary:nextYearly(person.policyAnniversary,today),followUp:person.followUp||null,reviewDue:person.reviewDue||null}};
 profile.entityType=isCompany(person)?'company':'individual';profile.industry=person.industry||null;
 profile.gaps=isCompany(person)?companyGaps(person):gapsFor(profile);
 return profile;
}
// Plain-language gaps from recorded facts only; unknowns are named as unknowns, never guessed.
export function gapsFor(p){
 const g=[];if(p.kind!=='client'&&!p.policies.length)return g;
 if(!p.cover.hospital)g.push('No hospital (Shield) plan recorded');
 if(p.shortfall.death>0)g.push(`Death cover short of target by S$${Math.round(p.shortfall.death).toLocaleString('en-SG')}`);else if(p.cover.death==null&&p.annualIncome!=null)g.push('No death cover recorded');
 if(p.shortfall.ci>0)g.push(`Critical illness short of target by S$${Math.round(p.shortfall.ci).toLocaleString('en-SG')}`);else if(p.cover.ci==null)g.push('No critical illness cover recorded');
 if(p.cover.eci==null)g.push('No early critical illness cover');
 if(p.cover.incomeProtectionMonthly==null&&p.annualIncome!=null&&(p.age??0)<60)g.push('No income protection recorded');
 if(!p.cover.longTermCare&&(p.age??0)>=30)g.push('No long-term care plan recorded');
 if(p.cover.accident==null)g.push('No accident cover recorded');
 if(p.annualIncome==null)g.push('Income not recorded, so death and CI targets are unknown');
 return g;
}

// Short, warm drafts the adviser edits before sending. Nothing is sent by the app.
const GREETINGS={'Chinese New Year':'Wishing you and your family a happy and prosperous Chinese New Year! 新年快乐，身体健康，万事如意 🧧','Hari Raya Puasa':'Selamat Hari Raya Aidilfitri! Maaf zahir dan batin. Wishing you and your loved ones joy and blessings 🌙',
 'Hari Raya Haji':'Selamat Hari Raya Aidiladha to you and your family! Wishing you peace and blessings.','Deepavali':'Happy Deepavali! May the festival of lights bring you and your family joy, health and prosperity 🪔',
 'Christmas Day':'Merry Christmas! Wishing you and your family a joyful season and a wonderful year ahead 🎄',"New Year's Day":'Happy New Year! Thank you for your trust this year. Wishing you good health and success in the year ahead 🎉',
 'Mid-Autumn Festival':'Happy Mid-Autumn Festival! Wishing you and your family a joyful reunion and lots of mooncakes 🥮','Vesak Day':'Wishing you a peaceful and blessed Vesak Day.'};
export const GREETING_FESTIVALS=Object.keys(GREETINGS);
export function draftMessage(kind,{person,adviser='',festival='',label='',detail=''}={}){
 const hi=`Hi ${firstName(person)}`,sign=adviser?`\n\n— ${adviser}`:'';
 if(kind==='birthday')return label&&label!=='Birthday'?`${hi}! Just wanted to wish you a happy ${label.toLowerCase().replace('spouse','your spouse’s').replace('child','your child’s')} 🎉 Hope it’s a lovely day for the family!${sign}`:`${hi}! Wishing you a very happy birthday 🎂 May the year ahead bring you good health, happiness and success!${sign}`;
 if(kind==='festival')return `${hi}! ${GREETINGS[festival]||`Wishing you a happy ${festival}!`}${sign}`;
 if(kind==='anniversary')return `${hi}! Your policy anniversary is coming up, a good time for a quick review to make sure your cover still fits your plans. Would you have 30 minutes in the next two weeks?${sign}`;
 if(kind==='contact')return `${hi}! It’s been a while, hope you and the family are well. Let me know if anything has changed (job, family, home) and I’ll make sure your plans keep up. Coffee soon?${sign}`;
 if(kind==='premium')return `${hi}! A gentle reminder that the premium for your ${detail||'policy'} looks due. If it’s already paid, please ignore this. Thank you!${sign}`;
 if(kind==='gap')return `${hi}! While reviewing your portfolio I noticed a couple of areas worth a quick look. Could we find 30 minutes to go through them?${sign}`;
 return `${hi}!${sign}`;
}

// Ranked "who to contact this week". state = the saved briefing record ({done:{key:date}, snooze:{key:until}}).
export function weeklyBriefing(records,today,state={},{adviser=''}={}){
 const items=[],week=addDays(today,6),hidden=key=>state?.done?.[key]||(state?.snooze?.[key]&&state.snooze[key]>=today);
 const push=item=>{if(!hidden(item.key))items.push(item)};
 const list=people(records);
 for(const p of list){
  for(const [field,label] of [['birthday','Birthday'],['spouseBirthday','Spouse birthday'],['childBirthday','Child birthday'],['weddingAnniversary','Wedding anniversary']]){
   const d=nextYearly(p[field],today);if(d&&d<=week){const days=between(today,d);push({key:`${field}:${p.id}:${d}`,kind:'birthday',priority:95-days*3,personId:p.id,name:p.name,title:`${label} · ${p.name}`,detail:days===0?'Today':days===1?'Tomorrow':`In ${days} days · ${d.slice(8,10)}/${d.slice(5,7)}`,date:d,draft:draftMessage('birthday',{person:p,adviser,label})})}
  }
  const ann=[nextYearly(p.policyAnniversary,today),...(p.policies||[]).filter(inPlanning).map(x=>nextYearly(x.startDate,today))].filter(d=>d&&d<=addDays(today,13)).sort()[0];
  if(ann&&p.kind==='client'){const days=between(today,ann);push({key:`anniversary:${p.id}:${ann}`,kind:'anniversary',priority:60-days,personId:p.id,name:p.name,title:`Policy anniversary · ${p.name}`,detail:`${days===0?'Today':`In ${days} days`} · a natural time for a review`,date:ann,draft:draftMessage('anniversary',{person:p,adviser})})}
  for(const [field,label] of [['followUp','Follow-up'],['reviewDue','Review']]){if(iso(p[field])&&p[field]<=week){const late=p[field]<today;push({key:`${field}:${p.id}:${p[field]}`,kind:'followup',priority:late?85:70,personId:p.id,name:p.name,title:`${label} due · ${p.name}`,detail:late?`Overdue since ${p[field].slice(8,10)}/${p[field].slice(5,7)}`:`Due ${p[field].slice(8,10)}/${p[field].slice(5,7)}${p.nextAction?` · ${p.nextAction}`:''}`,date:p[field]})}}
  let c=null;try{c=contactStatus(p,today)}catch{}
  if(c?.status==='overdue'&&p.kind==='client')push({key:`contact:${p.id}:${c.lastMeaningfulContact}`,kind:'contact',priority:55+Math.min(20,Math.floor((c.daysSinceContact-c.intervalDays)/7)),personId:p.id,name:p.name,title:`Check in · ${p.name}`,detail:`No meaningful contact for ${c.daysSinceContact} days`,date:today,draft:draftMessage('contact',{person:p,adviser})});
 }
 // Festival greetings: one item per festival, listing the clients to wish.
 const clients=list.filter(p=>p.kind==='client');
 for(const f of [...sgFestivals(Number(today.slice(0,4))),...sgFestivals(Number(today.slice(0,4))+1)].filter(f=>f.date>=today&&f.date<=week&&GREETINGS[f.name])){
  const days=between(today,f.date);push({key:`festival:${f.name}:${f.date}`,kind:'festival',priority:80-days*2,personId:null,name:'',title:`${f.name} wishes · ${clients.length} client${clients.length===1?'':'s'}`,detail:`${days===0?'Today':days===1?'Tomorrow':`In ${days} days`} · ${f.date.slice(8,10)}/${f.date.slice(5,7)}`,date:f.date,festival:f.name,recipients:clients.map(p=>({id:p.id,name:p.name})),draft:draftMessage('festival',{person:{name:'{first name}'},adviser,festival:f.name})});
 }
 // Premiums: overdue (from a recorded next-due date) and due within the week.
 try{const w=premiumWatch(records,today,servicingSettings(records));
  for(const r of w.overdue)push({key:`premium:${r.policyId}:${r.dueDate}`,kind:'premium',priority:75,personId:r.personId,name:r.name,title:`Premium unpaid · ${r.name}`,detail:`${r.product} · due ${r.dueDate.slice(8,10)}/${r.dueDate.slice(5,7)} · ${r.daysOverdue} days`,date:r.dueDate,draft:draftMessage('premium',{person:list.find(p=>p.id===r.personId),adviser,detail:r.product})});
  // General insurance renews yearly and needs a quote before it lapses, so it shows a month ahead as "Renewal due".
  for(const r of w.upcoming.filter(r=>r.dueDate<=week||isGeneral(r.category)&&r.dueDate<=addDays(today,30)))push({key:`premium:${r.policyId}:${r.dueDate}`,kind:'premium',priority:35,personId:r.personId,name:r.name,title:`${isGeneral(r.category)?'Renewal due':'Premium due'} · ${r.name}`,detail:`${r.product} · ${r.dueDate.slice(8,10)}/${r.dueDate.slice(5,7)}${r.amount!=null?` · S$${r.amount}`:''}`,date:r.dueDate});
 }catch{}
 // Coverage gaps: one item per client, the most material first; a lower priority than time-bound items.
 const gaps=[];for(const p of clients){let prof;try{prof=clientProfile(p,records,today)}catch{continue}if(!prof.policies.length||!prof.gaps.length)continue;
  const key=`gap:${p.id}:${prof.gaps.join('|')}`;if(hidden(key))continue;gaps.push({key,kind:'gap',priority:30+Math.min(15,prof.gaps.length*3),personId:p.id,name:p.name,title:`Coverage gaps · ${p.name}`,detail:prof.gaps.slice(0,3).join(' · ')+(prof.gaps.length>3?` · +${prof.gaps.length-3} more`:''),date:today,draft:draftMessage('gap',{person:p,adviser})})}
 items.push(...gaps.sort((a,b)=>b.priority-a.priority).slice(0,6));
 // Records that look mistyped (record-checks.mjs): one item per client; reappears if the issues change.
 for(const p of list){let issues=[];try{issues=recordIssues(p,today,records)}catch{}if(!issues.length)continue;const key=`data:${p.id}:${issues.map(i=>i.message).join('|')}`;push({key,kind:'data',priority:issues.some(i=>i.policyId&&!i.minor)?50:20,personId:p.id,name:p.name,title:`Records to check · ${p.name}`,detail:issues[0].message+(issues.length>1?` · +${issues.length-1} more`:''),date:today})}
 return items.sort((a,b)=>b.priority-a.priority||a.date.localeCompare(b.date));
}
export function briefingState(records){return (records||[]).find(r=>r.id===BRIEFING_STATE_ID)||{id:BRIEFING_STATE_ID,kind:'form',category:'briefing_state',done:{},snooze:{}}}
export function markBriefing(state,key,action,today){
 const next={...state,done:{...state.done},snooze:{...state.snooze}};
 if(action==='done')next.done[key]=today;else if(action==='snooze')next.snooze[key]=addDays(today,7);
 // Keep the record small: forget entries older than a year.
 for(const k of Object.keys(next.done))if(next.done[k]<addDays(today,-400))delete next.done[k];
 for(const k of Object.keys(next.snooze))if(next.snooze[k]<today)delete next.snooze[k];
 return next;
}

// De-identified portfolio: the only shape that may leave the device (AI chat, anonymised export).
const tokenFor=i=>'Client '+(i<26?String.fromCharCode(65+i):String.fromCharCode(65+Math.floor(i/26)-1)+String.fromCharCode(65+i%26));
export function deidentify(records,today){
 const list=people(records).sort((a,b)=>String(a.createdAt||a.id).localeCompare(String(b.createdAt||b.id)));
 const tokens=new Map(list.map((p,i)=>[p.id,tokenFor(i)]));
 const clients=list.map(p=>{let prof;try{prof=clientProfile(p,records,today)}catch{return {token:tokens.get(p.id),kind:p.kind,error:'profile unavailable'}}
  return {token:tokens.get(p.id),kind:p.kind,entityType:prof.entityType,industry:prof.industry,stage:prof.stage,ageBand:band(prof.age),occupation:prof.occupation,dependants:prof.dependantCount,annualIncome:prof.annualIncome,monthlyExpenses:prof.monthlyExpenses,
   cover:prof.cover,targets:prof.targets,shortfall:prof.shortfall,annualPremium:prof.annualPremium,premiumPercentOfIncome:prof.premiumPercentOfIncome,gaps:prof.gaps,
   policies:prof.policies.map(x=>({product:x.product,insurer:x.insurer,category:x.category,sumAssured:x.sumAssured,premium:x.premium,frequency:x.frequency,startYear:x.startDate?Number(String(x.startDate).slice(0,4)):null,soldBy:x.soldBy,riders:x.riders})),
   family:prof.family.map(f=>({role:f.role,ageBand:band(f.age),dependant:f.dependant,...(tokens.has(f.personId)?{token:tokens.get(f.personId)}:{})})),
   contact:prof.contact,daysSinceLastMeeting:prof.lastMeeting?between(prof.lastMeeting.date,today):null,daysToNextMeeting:prof.nextMeeting?between(today,prof.nextMeeting.date):null,
   birthdayInDays:prof.dates.birthday?between(today,prof.dates.birthday):null,openTasks:prof.openTasks.length}});
 return {asOf:today,note:'De-identified on the adviser’s device: no names, NRIC, contact details, policy numbers, addresses or free-text notes.',clients,tokens};
}
// Replace client names (full name, alias, or a name word unique to one client) and identifiers with tokens.
export function redactText(text,records,tokens){
 let out=String(text||'');const list=people(records),words=new Map();
 for(const p of list)for(const w of String(p.name||'').split(/[\s/,]+/).filter(w=>w.length>=3&&!/^(bin|binti|test|synthetic)$/i.test(w))){const k=w.toLowerCase();words.set(k,words.has(k)&&words.get(k)!==p.id?null:p.id)}
 const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const names=list.flatMap(p=>[p.name,p.alias].filter(Boolean).map(n=>[n,p.id])).sort((a,b)=>b[0].length-a[0].length);
 for(const [n,id] of names)out=out.replace(new RegExp(`\\b${esc(n)}\\b`,'gi'),tokens.get(id));
 for(const [w,id] of words)if(id)out=out.replace(new RegExp(`\\b${esc(w)}\\b`,'gi'),tokens.get(id));
 out=out.replace(/\b(Client [A-Z]{1,2})(\s+\1\b)+/g,'$1');
 return out.replace(/\b[STFGM]\d{7}[A-Z]\b/gi,'[NRIC]').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g,'[email]').replace(/(?:\+?65[\s-]?)?\b[689]\d{3}[\s-]?\d{4}\b/g,'[phone]').replace(/\b\d{7,}\b/g,'[number]');
}
// Put real names back into an AI answer: "Client A" → "Fionella Foo Ying Lun".
export function restoreText(text,records,tokens){
 const byToken=new Map([...tokens].map(([id,t])=>[t,(records||[]).find(r=>r.id===id)?.name||t]));
 return String(text||'').replace(/\bClient [A-Z]{1,2}\b/g,t=>byToken.get(t)||t);
}

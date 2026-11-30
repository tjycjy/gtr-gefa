// One-page meeting brief for the adviser (owner request, 27 Oct 2026): cover, gaps, family, last meeting,
// open questions and dates for one client, from saved records only. Adviser-only; not a client document.
import {CATEGORY_NAMES} from './products.mjs';
import {clientProfile} from './client-insights.mjs';
import {formatDate} from './dates.mjs';
import {unanswered,lifeItems,insuranceStatus,ITEM_TYPES} from './life-details.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>v==null||v===''?'Not recorded':'S$'+Number(v).toLocaleString('en-SG',{maximumFractionDigits:0});
const CAT={...CATEGORY_NAMES,death:'Death / TPD',ci:'Critical illness',eci:'Early CI',long_term_care:'Long-term care',income_protection:'Income protection',hospital:'Hospital / Shield',accident:'Accident',savings:'Savings',investment:'Investment'};
const ROLE={self:'Self',spouse:'Spouse',child:'Child',parent:'Parent',sibling:'Sibling',grandparent:'Grandparent',grandchild:'Grandchild',dependant:'Dependant',other:'Other'};

export function meetingBriefModel(person,records,today){
 const p=clientProfile(person,records,today),children=p.family.filter(f=>f.role==='child');
 let ask=[],items=[];try{ask=unanswered(person,{children});const st=insuranceStatus(person,records);items=lifeItems(person).map(x=>({icon:ITEM_TYPES[x.type].icon,name:x.name||ITEM_TYPES[x.type].label,cover:ITEM_TYPES[x.type].cover,status:st.get(x.id)?.status||''}))}catch(error){console.warn('brief life details',error)}
 return {...p,ask,items};
}
export function meetingBriefHTML(p,today){
 const c=p.cover,row=(label,value,extra='')=>`<tr><th>${esc(label)}</th><td>${value}</td><td>${extra}</td></tr>`;
 const hospital=c.hospital?`${esc(c.hospital.class==='Private'?'Private hospital':c.hospital.class?`Government${c.hospital.ward?` · Ward ${c.hospital.ward}`:''}`:c.hospital.ward?`Ward ${c.hospital.ward}`:'Ward not recorded')}`:'None recorded';
 const short=v=>v>0?`<span class="brief-gap">short ${money(v)}</span>`:v===0?'<span class="brief-ok">on target</span>':'';
 return `<article class="meeting-brief">
 <header><h2>${esc(p.name)}</h2><p>${[p.age!=null?`${p.age} years old`:null,p.occupation,p.kind==='lead'?'Prospect':'Client',p.dependantCount!=null?`${p.dependantCount} dependant${Number(p.dependantCount)===1?'':'s'}`:null].filter(Boolean).map(esc).join(' · ')}</p>
 <p class="fine">Brief prepared ${esc(formatDate(today))} from recorded facts only. Adviser use; check each figure against the policy documents.</p></header>
 <section><h3>Talking points</h3>${p.gaps.length?`<ul>${p.gaps.map(g=>`<li>${esc(g)}</li>`).join('')}</ul>`:'<p>No gaps found in the recorded facts.</p>'}
 ${p.lastMeeting?.questions?`<p><strong>Open questions from last time:</strong> ${esc(p.lastMeeting.questions)}</p>`:''}
 ${p.openTasks.length?`<p><strong>Open tasks:</strong> ${p.openTasks.map(t=>`${esc(t.title)}${t.due?` (due ${esc(formatDate(t.due))})`:''}`).join('; ')}</p>`:''}</section>
 ${p.ask?.length?`<section><h3>Ask this time (${p.ask.length})</h3><ul>${p.ask.map(q=>`<li>${esc(q.ask)}</li>`).join('')}</ul></section>`:''}
 ${p.items?.length?`<section><h3>Things to insure</h3><ul>${p.items.map(x=>`<li>${x.icon} ${esc(x.name)}: ${esc(x.cover)} ${x.status==='me'?'<span class="brief-ok">with you</span>':x.status==='other'?'with another agent':'<span class="brief-gap">not insured / not asked</span>'}</li>`).join('')}</ul></section>`:''}
 <section><h3>Money</h3><table>${row('Annual income',money(p.annualIncome))}${row('Monthly expenses',money(p.monthlyExpenses))}${row('Net worth',money(p.netWorth))}${row('Premiums per year',money(p.annualPremium),p.premiumPercentOfIncome!=null?`${p.premiumPercentOfIncome}% of income`:'')}</table></section>
 <section><h3>Cover</h3><table>
 ${row('Death',money(c.death),`${p.targets.death!=null?`target ${money(p.targets.death)} `:''}${short(p.shortfall.death)}`)}${row('TPD',money(c.tpd))}
 ${row('Critical illness',money(c.ci),`${p.targets.ci!=null?`target ${money(p.targets.ci)} `:''}${short(p.shortfall.ci)}`)}${row('Early critical illness',money(c.eci))}
 ${row('Hospital',hospital,c.hospitalIncomePerDay?`+ ${money(c.hospitalIncomePerDay)} / day hospital income`:'')}${row('Accident',money(c.accident))}
 ${row('Income protection',c.incomeProtectionMonthly!=null?`${money(c.incomeProtectionMonthly)} / month`:'Not recorded')}${row('Long-term care',c.longTermCare?'Recorded':'Not recorded')}</table></section>
 <section><h3>Policies (${p.policies.length})</h3>${p.policies.length?`<table class="brief-policies"><thead><tr><th>Plan</th><th>Type</th><th>Sum assured</th><th>Premium</th><th>Since</th></tr></thead><tbody>${p.policies.map(x=>`<tr><td>${esc(x.product)}${x.insurer?`<br><small>${esc(x.insurer)}</small>`:''}${x.riders.length?`<br><small>Riders: ${x.riders.map(r=>esc(r.name)).join(', ')}</small>`:''}</td><td>${esc(CAT[x.category]||x.category)}</td><td>${x.category==='hospital'?'—':money(x.sumAssured)}</td><td>${x.premium!=null&&x.premium!==''?`${money(x.premium)}${x.frequency?` ${esc(String(x.frequency).replaceAll('_',' '))}`:''}`:'—'}</td><td>${x.startDate?esc(formatDate(x.startDate)):'—'}</td></tr>`).join('')}</tbody></table>`:'<p>No active policies recorded.</p>'}</section>
 <section><h3>Family</h3>${p.family.length?`<ul>${p.family.map(f=>`<li>${esc(ROLE[f.role]||f.role)}: ${esc(f.name||'Unnamed')}${f.age!=null?`, ${f.age}`:''}${f.dependant?' · financial dependant':''}${f.isClient?' · also your client':''}</li>`).join('')}</ul>`:'<p>No household linked.</p>'}</section>
 <section><h3>Relationship</h3><ul>
 <li>Last meaningful contact: ${p.contact?.daysSince!=null?`${p.contact.daysSince} days ago`:'not recorded'}</li>
 <li>Last meeting: ${p.lastMeeting?`${esc(formatDate(p.lastMeeting.date))}${p.lastMeeting.title?` · ${esc(p.lastMeeting.title)}`:''}`:'none recorded'}</li>
 ${p.lastMeeting?.notes?`<li>Notes: ${esc(p.lastMeeting.notes)}</li>`:''}
 <li>Next meeting: ${p.nextMeeting?`${esc(formatDate(p.nextMeeting.date))} ${esc(p.nextMeeting.time)}${p.nextMeeting.title?` · ${esc(p.nextMeeting.title)}`:''}`:'not scheduled'}</li>
 ${p.dates.birthday?`<li>Next birthday: ${esc(formatDate(p.dates.birthday))}</li>`:''}${p.dates.policyAnniversary?`<li>Policy anniversary: ${esc(formatDate(p.dates.policyAnniversary))}</li>`:''}
 </ul></section></article>`;
}
export const MEETING_BRIEF_CSS=`.meeting-brief{font:14px/1.5 'DM Sans',system-ui,sans-serif;color:#1f2547;max-width:820px}.meeting-brief h2{margin:0;font-size:24px}.meeting-brief h3{margin:18px 0 6px;font-size:15px;color:#3FB081;border-bottom:1px solid #E1F5ED;padding-bottom:4px}.meeting-brief table{width:100%;border-collapse:collapse}.meeting-brief th,.meeting-brief td{text-align:left;padding:4px 8px 4px 0;vertical-align:top;border-bottom:1px solid #EDF7F3}.meeting-brief th{font-weight:600;width:34%}.meeting-brief .brief-policies th{width:auto}.meeting-brief small,.meeting-brief .fine{color:#6b6f86;font-size:12px}.brief-gap{color:#b3261e;font-weight:700}.brief-ok{color:#1d7a5a;font-weight:700}.meeting-brief ul{margin:4px 0;padding-left:20px}@media print{.meeting-brief{max-width:none}}`;
export function meetingBriefDocument(p,today){return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Meeting brief · ${esc(p.name)}</title><style>body{margin:24px}${MEETING_BRIEF_CSS}</style></head><body>${meetingBriefHTML(p,today)}</body></html>`}

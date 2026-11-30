// Whole-life report for the client (rebuilt 17 Nov 2026 at the owner's request: "more details, action, goals and how
// far away"). Overview of their life, goals with progress, protection, things they own and whether each is insured,
// retirement, a prioritised action plan, coming dates, policies and what we still need to talk about.
import {clientProfile} from './client-insights.mjs';
import {CATEGORY_NAMES} from './products.mjs';
import {ITEM_TYPES,lifeItems,insuranceStatus,itemDates,goalList,unanswered,ESTATE_KEYS,estateStatus} from './life-details.mjs';
import {adviserProfile} from './client-report.mjs';
import {childrenOf,itemLine} from './life-details-panel.mjs';
import {wholeLifeReport} from './whole-life.mjs';
import {lifeTimeline,whatIfList,DEFAULT_ASSUMPTIONS} from './life-timeline.mjs';
import {proposalList,needOf,RIDER_NEEDS} from './client-proposal.mjs';
import {clientSafeProposal} from './suitability.mjs';
import {calculatorCards,calculatorFieldLabels} from './calculators.mjs';

// Every section of the report, in order (owner, 20 Nov 2026: "every single thing", then choose what to remove).
// The adviser's choices are saved as person.reportHidden (keys left out) and person.reportNote.
export const REPORT_SECTIONS=[['hero','Headline scores'],['note',"Adviser's note"],['life','Your life today'],['family','Your family'],['goals','Goals'],['protection','How protected'],['retirement','Retirement'],
 ['cashflow','Cashflow chart'],['protectionTable','Protection item by item'],['items','What you own'],['proposals','Proposed plans and why'],['calculations','Calculations'],['actions','Action plan'],
 ['estate','Legacy and estate'],['chosen','The path you chose'],['coming','Coming up'],['policies','Your policies'],['ask','Still to talk about'],['adviser','Your adviser']];
const NEED_NAMES={death:'Death / TPD',ci:'Critical illness',eci:'Early critical illness',accident:'Accident',hospital:'Hospital',ltc:'Long-term care',savings:'Savings',investment:'Investment',legacy:'Legacy',gi:'General insurance',other:'Other'};
const words=k=>{const s=k.replace(/([A-Z])/g,' $1').toLowerCase();return s.charAt(0).toUpperCase()+s.slice(1)};

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $$=n=>n==null||!Number.isFinite(Number(n))?'—':'S$'+Math.round(Number(n)).toLocaleString('en-SG');
const big=n=>n==null?'—':n>=1e6?'S$'+(n/1e6).toFixed(2)+'M':n>=1e4?'S$'+Math.round(n/1e3)+'k':$$(n);
const dmy=d=>d?`${d.slice(8,10)}/${d.slice(5,7)}/${d.slice(0,4)}`:'';
const CAT={...CATEGORY_NAMES,death:'Life',ci:'Critical illness',eci:'Early critical illness',long_term_care:'Long-term care',income_protection:'Income protection',hospital:'Hospital',accident:'Accident'};
const monthlyFor=(gap,years,growthPercent)=>{if(!(gap>0))return 0;const m=Math.max(1,years*12),rm=Math.pow(1+growthPercent/100,1/12)-1;return rm?gap*rm/(Math.pow(1+rm,m)-1):gap/m};

const CORE_ACTION={
 hospital:['now','Get a hospital plan (Integrated Shield)','A private or A-ward stay without one can cost tens of thousands of dollars.'],
 accident:['now','Add accident cover','Pays for injuries, medical bills and recovery after an accident.'],
 long_term_care:['next','Add a CareShield Life supplement','Pays a monthly amount if you can no longer look after yourself.'],
 income_protection:['next','Protect your monthly income','Pays you a monthly income if illness or injury stops you working.'],
 legacy:['later','Plan the legacy you want to leave','Whole life or universal life cover passes on a set amount to your family.']};
const ITEM_WHY={pet:'Vet bills for surgery or illness can run into thousands of dollars.',helper:'Maid insurance is required for her work permit (MOM), with S$60,000 medical cover.',
 home:'HDB fire insurance covers only the structure, not your renovation or belongings.',vehicle:'Motor insurance is compulsory; we can compare quotes before the renewal date.',company:'Covers the business, staff (WICA) and claims from the public.'};
const LEGAL={will:['📜','Will','Make a will','Your assets go to the people you choose, without delay or family disputes.'],
 lpa:['🤝','Lasting Power of Attorney (LPA)','Make a Lasting Power of Attorney','Someone you trust can decide for you if you lose mental capacity, without a court order.'],
 nomination:['✍️','CPF and insurance nominations','Update your CPF and insurance nominations','Payouts go straight to the people you name, outside your estate.'],
 trust:['🛡️','Trust','Set up a trust for your family','Keeps money for your children safe and paid out the way you want, even if they are young.']};
const ESTATE_TONE={complete:['ok','Done'],in_progress:['warn','In progress'],needs_discussion:['bad','Not yet'],not_recorded:['grey',"Let's talk"]};
// Great Eastern Financial Advisers is always named; the owner's agency (Settings → Branding) is shown too when it differs.
const GEFA='Great Eastern Financial Advisers';
export function adviserLines(profile={}){
 const name=String(profile.agentName||'').trim(),rnf=String(profile.rnfNumber||'').trim();
 const firms=[profile.agency,profile.company].map(x=>String(x||'').trim()).filter(x=>x&&!/great eastern financial advis/i.test(x));
 return {name,rnf,firms:[...new Set(firms)],gefa:GEFA,phone:String(profile.phone||'').trim(),email:String(profile.email||'').trim()};
}

// Action plan: each item says what, why and roughly how much, in three priorities.
export function actionPlan({map,snapshot,rules,need,s,age,items,status,goals,estate={}}){
 const out=[],add=(priority,title,why)=>out.push({priority,title,why});
 for(const x of map.core){
  if(x.key==='life'&&(x.status==='under'||x.status==='missing')&&snapshot?.deathTarget)add('now',`${x.status==='missing'?'Get life cover of':'Top up life cover by'} ${$$(snapshot.deathShortfall??snapshot.deathTarget)}`,`Your family would keep about ${rules.deathMultiplier} years of your income (${$$(snapshot.deathTarget)} in total).`);
  else if(x.key==='ci'&&(x.status==='under'||x.status==='missing')&&snapshot?.ciTarget)add('now',`${x.status==='missing'?'Get critical illness cover of':'Top up critical illness cover by'} ${$$(snapshot.ciShortfall??snapshot.ciTarget)}`,`Replaces ${rules.ciMultiplier} years of income while you recover (${$$(snapshot.ciTarget)} in total).`);
  else if(x.key==='retirement'&&need?.gap>0)add('next',`Save ${$$(monthlyFor(need.gap,Math.max(1,(s.retirementAge||65)-(age??s.retirementAge-20)),Number(s.ownGrowthPercent)||0))} a month for retirement`,`Closes the ${big(need.gap)} gap so your income lasts to age ${s.lifeExpectancy}.`);
  else if(x.status==='missing'&&CORE_ACTION[x.key])add(...CORE_ACTION[x.key]);
 }
 for(const x of items){const st=status.get(x.id)?.status||'',t=ITEM_TYPES[x.type],name=x.name||t.label;
  if(st===''||st==='none')add(x.type==='helper'||x.type==='vehicle'?'now':'next',`${t.cover} for ${name}`,ITEM_WHY[x.type]+(x.type==='vehicle'&&x.renewalDate?` Renews ${dmy(x.renewalDate).slice(0,5)} each year.`:''));
  else if(st==='other')add('later',`Compare ${name}'s ${t.cover.toLowerCase()} at renewal`,'Currently with another agent; we can check you are getting the best cover and price.');
  else if(x.type==='company'&&status.get(x.id)?.missing?.length)add('next',`Complete ${name}'s business covers`,status.get(x.id).missing.join('; ')+'.');
 }
 // Lifestyle gaps known only from tags (e.g. "Pet owners" ticked, no pet row yet) or travel.
 const ROW={motor:'vehicle',maid:'helper',pet:'pet',home:'home',business:'company'};
 for(const x of map.lifestyle||[])if(x.status==='missing'&&!items.some(i=>i.type===ROW[x.key]))add(x.key==='maid'?'now':'next',`Add ${x.label.split(' · ').pop().toLowerCase()} insurance`,`You ${x.why}; for example ${x.product}.`);
 for(const g of goals){
  if(g.unset||g.type==='retirement')continue;
  if(g.type==='emergency'&&g.auto&&g.gap>0)add('next',`Build your emergency fund by ${$$(g.gap)}`,`Six months of expenses (${$$(g.target)}) in cash keeps you safe if income stops.`);
  else if(!g.auto&&!g.onTrack)add('next',`Save ${$$(g.extraMonthly)} more a month for ${g.label}`,`Reaches ${$$(g.future)} by ${g.targetYear} (today's ${$$(g.target)} grown by inflation).`);
 }
 for(const k of ESTATE_KEYS){const st=estate[k];if(st==='needs_discussion'||st==='in_progress')add('next',st==='in_progress'?`Finish your ${LEGAL[k][1].replace(/ \(LPA\)/,'')}`:LEGAL[k][2],LEGAL[k][3])}
 const rank={now:0,next:1,later:2};return out.sort((a,b)=>rank[a.priority]-rank[b.priority]);
}

export function lifeReportModel(person,records,m){
 const base=wholeLifeReport(person,{snapshot:m.snapshot,map:m.map,need:m.need,cpf:m.cpf,routes:m.routes,strategies:m.strategy.saved,today:m.day});
 let profile={};try{profile=clientProfile(person,records,m.day)}catch(error){console.warn('report profile',error)}
 const children=childrenOf(person,records,m.day),status=insuranceStatus(person,records),items=lifeItems(person);
 const goals=goalList(person,{year:Number(m.day.slice(0,4)),children,need:m.need,inflationPercent:Number(m.s.inflationPercent),growthPercent:Number(m.s.ownGrowthPercent)});
 const estate=Object.fromEntries(ESTATE_KEYS.map(k=>[k,estateStatus(person,k)]));
 const actions=actionPlan({map:m.map,snapshot:m.snapshot,rules:m.rules,need:m.need,s:m.s,age:m.age,items,status,goals,estate});
 const adviser=adviserLines(adviserProfile(records)||{});
 const coming=[...itemDates(person,m.day,180),...base.strategies.map(x=>({date:null,age:x.age,label:x.label}))];
 const income=person.annualIncome?.value>0?person.annualIncome.value/12:null,expenses=person.monthlyExpenses?.value??null;
 // Cashflow over their life: the Financial plan timeline on the same assumptions, with their what-ifs.
 const plan=person.retirementPlan||{},latest=records.filter(x=>x.kind==='plan'&&x.tool==='life-timeline'&&x.clientId===person.id).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];
 let timeline=null;try{timeline=lifeTimeline({person,records,asOf:m.day,whatIfs:whatIfList(person),assumptions:{...DEFAULT_ASSUMPTIONS,retirementAge:plan.retirementAge??DEFAULT_ASSUMPTIONS.retirementAge,planningAge:Math.max(Number(plan.planningAge)||0,DEFAULT_ASSUMPTIONS.planningAge),cpfLifeMonthly:plan.cpfLifeMonthlyPayout??'',retirementMonthlySpend:plan.desiredMonthlyIncome??'',returnPercent:plan.annualGrowthPercent??DEFAULT_ASSUMPTIONS.returnPercent,...latest?.inputs?.assumptions}})}catch{}
 const proposals=proposalList(person).filter(p=>p.status!=='declined').map(p=>({...p,needName:NEED_NAMES[needOf(p)]||'Other',riderNames:(p.riders||[]).map(k=>RIDER_NEEDS.find(([r])=>r===k)?.[1]).filter(Boolean)}));
 const approved=records.filter(x=>x.kind==='plan'&&x.tool==='solution-proposal'&&x.clientId===person.id&&x.result?.status==='adviser_approved').sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];
 const titles=Object.fromEntries(calculatorCards.map(c=>[c.id,c.title]));
 const calculations=records.filter(x=>x.kind==='plan'&&x.clientId===person.id&&titles[x.tool]&&!x.deletedAt).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).map(x=>({id:x.id,label:x.label,title:titles[x.tool],date:String(x.createdAt).slice(0,10),
  inputs:Object.entries(x.inputs||{}).filter(([,v])=>v!==''&&v!=null&&typeof v!=='object').map(([k,v])=>[calculatorFieldLabels[x.tool]?.[k]||words(k),v]),
  results:Object.entries(x.result||{}).filter(([,v])=>typeof v==='number'&&Number.isFinite(v)).slice(0,8).map(([k,v])=>[words(k),v])}));
 return {...base,summary:base.family,relationshipStatus:person.relationshipStatus,s:m.s,profile,children,items,status,goals,actions,coming,income,expenses,budget:m.budget,policies:profile.policies||[],family:profile.family||[],ask:unanswered(person,{children}),estate,adviser,
  timeline,proposals,solution:clientSafeProposal(approved),calculations,hidden:Array.isArray(person.reportHidden)?person.reportHidden:[],note:String(person.reportNote||'')};
}

const TONE={covered:'ok',missing:'bad',under:'warn',later:'grey'},TONE_LABEL={covered:'In place',missing:'Missing',under:'Below target',later:'Later'};
const ITEM_TONE={me:['ok','Insured'],other:['ok','Insured elsewhere'],none:['bad','Not insured'],'':['bad','Not insured yet']};

// Cashflow over their life (print-friendly SVG): savings and CPF by age, then money in minus money out each year
// (an insured critical illness shows as a jump up, an uninsured one as a drop), and a table of key ages.
function cashflowHTML(t){
 if(!t)return '<p class="fine">Add a birthday to draw the cashflow chart.</p>';
 const rows=t.rows,W=760,H=190,L=56,R=10,T=10,B=24,x0=rows[0].age,x1=rows.at(-1).age,X=a=>L+(a-x0)/((x1-x0)||1)*(W-L-R);
 const fmt=v=>`${v<0?'−':''}${Math.abs(v)>=1e6?(Math.abs(v)/1e6).toFixed(1)+'M':Math.abs(v)>=1e3?Math.round(Math.abs(v)/1e3)+'k':Math.round(Math.abs(v))}`;
 const frame=(lo,hi,Y)=>`${[...new Set([lo,0,hi])].map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${v===0?'#B9BFC8':'#EDEFF2'}"/><text x="${L-6}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end">${fmt(v)}</text>`).join('')}
  ${[x0,t.assumptions.retirementAge,x1].filter(a=>a>=x0&&a<=x1).map(a=>`<text x="${X(a).toFixed(1)}" y="${H-6}" text-anchor="middle">${a}</text>`).join('')}`;
 const ys=rows.flatMap(r=>[r.liquid,r.cpfTotal]),lo=Math.min(0,...ys),hi=Math.max(1,...ys),Y=v=>T+(1-(v-lo)/((hi-lo)||1))*(H-T-B);
 const path=k=>rows.map((r,i)=>`${i?'L':'M'}${X(r.age).toFixed(1)},${Y(r[k]).toFixed(1)}`).join('');
 const nets=rows.map(r=>r.net),nlo=Math.min(0,...nets),nhi=Math.max(1,...nets),NY=v=>T+(1-(v-nlo)/((nhi-nlo)||1))*(H-T-B),bw=Math.max(1,(W-L-R)/rows.length-1);
 const marks=rows.filter(r=>r.events.some(ev=>ev.kind==='whatif'||ev.kind==='milestone'));
 const keyAges=[...new Set([...rows.filter((r,i)=>i%5===0).map(r=>r.age),...marks.map(r=>r.age),...(t.depletionAge!=null?[t.depletionAge]:[])])].sort((a,b)=>a-b).slice(0,16);
 return `<p class="legend"><i style="background:#00a693"></i>Savings you can use <i style="background:#00875A;opacity:.55"></i>CPF</p>
 <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Savings and CPF by age">${frame(lo,hi,Y)}<path d="${path('cpfTotal')}" fill="none" stroke="#00875A" stroke-opacity=".55" stroke-width="2.5"/><path d="${path('liquid')}" fill="none" stroke="#00a693" stroke-width="3"/>
 ${marks.map(r=>`<circle cx="${X(r.age).toFixed(1)}" cy="${Y(r.liquid).toFixed(1)}" r="4" fill="#E6A23C"/>`).join('')}</svg>
 <p class="legend"><i style="background:#00875A"></i>Money in more than out <i style="background:#D3342B"></i>Money out more than in · each year</p>
 <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Yearly cashflow">${frame(nlo,nhi,NY)}${rows.map(r=>{const y=NY(Math.max(0,r.net)),h=Math.abs(NY(r.net)-NY(0));return `<rect x="${(X(r.age)-bw/2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(.5,h).toFixed(1)}" fill="${r.net>=0?'#00875A':'#D3342B'}"/>`}).join('')}</svg>
 <table><thead><tr><th>Age</th><th>Income</th><th>Spending</th><th>Premiums</th><th>Money left</th><th>Savings</th><th>CPF</th><th>What happens</th></tr></thead><tbody>${keyAges.map(a=>{const r=rows.find(x=>x.age===a);return `<tr><td><b>${a}</b> <small>${r.year}</small></td><td>${$$(r.income+r.cpfLife+(r.whatIfPayout||0))}</td><td>${$$(r.expenses)}</td><td>${$$(r.premiums)}</td><td class="${r.net<0?'badtext':''}">${r.net<0?'−':''}${$$(Math.abs(r.net))}</td><td class="${r.liquid<0?'badtext':''}">${r.liquid<0?'−':''}${$$(Math.abs(r.liquid))}</td><td>${$$(r.cpfTotal)}</td><td><small>${r.events.map(ev=>esc(ev.label)).join('<br>')}</small></td></tr>`}).join('')}</tbody></table>
 ${t.depletionAge!=null?`<p class="badtext"><b>At these assumptions your savings run out at age ${t.depletionAge}.</b></p>`:''}<p class="fine">Income includes CPF LIFE and insurance payouts. Amounts grow with inflation; a projection, not a guarantee.</p>`;
}

export function lifeReportHTML(r){
 const e=esc,pct=(a,b)=>b?Math.min(100,(a||0)/b*100):0,goalsSet=r.goals.filter(g=>!g.unset),onTrack=goalsSet.filter(g=>g.onTrack).length;
 const bar=(l,a,b)=>b?`<div class="r"><span>${l}</span><b>${a==null?'Not recorded':$$(a)} of ${$$(b)}</b></div><div class="bar"><i style="width:${pct(a,b).toFixed(0)}%"></i></div>`:'';
 const tile=(icon,title,lines)=>`<div class="tile"><div class="th"><span>${icon}</span><b>${e(title)}</b></div>${lines.length?lines.join(''):'<p class="muted">Not recorded yet</p>'}</div>`;
 const line=(text,tone)=>`<p class="ln">${tone?`<i class="dot ${tone}"></i>`:''}${e(text)}</p>`;
 const itemsOf=t=>r.items.filter(x=>x.type===t).map(x=>{const [tone,label]=ITEM_TONE[r.status.get(x.id)?.status||''];return line(`${x.name||ITEM_TYPES[t].label}${x.type==='pet'&&x.animal?` (${x.animal})`:''} · ${label}`,tone)});
 const spouse=r.family.filter(f=>/spouse|husband|wife|partner/i.test(f.role)),others=r.family.filter(f=>!/spouse|husband|wife|partner|child/i.test(f.role));
 const fam=[...spouse.map(f=>line(`${f.name||'Spouse'}${f.age!=null?`, ${f.age}`:''} · spouse`)),...r.children.map(c=>line(`${c.name}${c.age!=null?`, ${c.age}`:''} · child`)),...others.map(f=>line(`${f.name||f.role}${f.age!=null?`, ${f.age}`:''} · ${f.role}`))];
 if(!fam.length&&r.relationshipStatus&&r.relationshipStatus!=='Not recorded')fam.push(line(r.relationshipStatus));
 const money=[r.income!=null?line(`Income ${$$(r.income)} a month`):'',r.expenses!=null?line(`Spending ${$$(r.expenses)} a month`):'',r.income!=null&&r.expenses!=null?line(`Left over ${$$(r.income-r.expenses)} a month`,r.income-r.expenses>0?'ok':'bad'):'',r.budget!=null?line(`Protection budget guide ${$$(r.budget)} a month`):''].filter(Boolean);
 const goalRow=g=>g.unset?`<div class="goal unset"><span>${g.icon}</span><div><b>${e(g.label)}</b><small>To set together</small></div></div>`
  :`<div class="goal"><span>${g.icon}</span><div class="gm"><div class="r"><b>${e(g.label)}</b><b class="${g.onTrack?'oktext':'badtext'}">${g.onTrack?'On track':g.type==='retirement'?`Gap ${big(g.gap)}`:g.auto?`${$$(g.gap)} to go`:`Save ${$$(g.needMonthly)}/mo`}</b></div><div class="bar g"><i class="p" style="width:${(g.percentProjected??g.percentNow).toFixed(0)}%"></i><i style="width:${g.percentNow.toFixed(0)}%"></i></div><small>${g.type==='retirement'?`${g.percentNow.toFixed(0)}% of the ${big(g.future)} you need is on track`:g.auto?`${g.cashKnown===false?'Cash savings not recorded yet':`${$$(g.saved)} of ${$$(g.target)}`} (6 months of spending)`:`${$$(g.saved)} saved of ${$$(g.future)} by ${g.targetYear} · ${g.years} year${g.years===1?'':'s'} away`}</small></div></div>`;
 const corePolicies=k=>r.map.core.find(x=>x.key===k)?.policies.map(p=>p.productName).filter(Boolean).join(', ')||'';
 const groups=[['now','Do now'],['next','At our next review'],['later','Later']].map(([k,l])=>[l,r.actions.filter(a=>a.priority===k)]).filter(([,l])=>l.length);
 // Each section carries data-sec so the report dialog can leave it out; r.hidden lists the ones left out.
 const hidden=new Set(r.hidden||[]),S=k=>` data-sec="${k}"${hidden.has(k)?' hidden':''}`;
 const famRows=r.family.map(f=>`<tr><td><b>${e(f.name||f.role)}</b></td><td>${e(f.role||'')}</td><td>${f.age!=null?e(f.age):'—'}</td><td>${f.dependant?'<span class="pill warn">Depends on you</span>':'—'}</td></tr>`).join('');
 const famCard=`<div class="card"${S('family')}><h2>Your family</h2>${famRows?`<table><thead><tr><th>Name</th><th>Relationship</th><th>Age</th><th>Support</th></tr></thead><tbody>${famRows}</tbody></table>`:`<p class="fine">${e([r.relationshipStatus&&r.relationshipStatus!=='Not recorded'?r.relationshipStatus:'',r.profile.dependantCount!=null?`${r.profile.dependantCount} ${r.profile.dependantCount===1?'person depends':'people depend'} on your income`:''].filter(Boolean).join(' · ')||'Family not recorded yet.')}</p>`}</div>`;
 const num=(l,v)=>typeof v!=='number'?e(v):/percent|rate|%|age|year|month|period|count/i.test(l)?e(v.toLocaleString('en-SG',{maximumFractionDigits:2})):$$(v);
 const proposalCard=r.proposals.length||r.solution?`<div class="card"${S('proposals')}><h2>Plans we propose and why</h2>
  ${r.proposals.length?`<table><thead><tr><th>For</th><th>Plan</th><th>Cover</th><th>Premium</th><th>Why</th></tr></thead><tbody>${r.proposals.map(p=>`<tr><td>${e(p.needName)}</td><td><b>${e(p.product)}</b>${p.riderNames.length?`<br><small>+ ${e(p.riderNames.join(' + '))} rider</small>`:''}${p.status==='bought'?'<br><span class="pill ok">Bought</span>':''}</td><td>${p.sumAssured!=null?$$(p.sumAssured):'—'}</td><td>${p.premium!=null?`${$$(p.premium)} a year`:'—'}</td><td>${e(p.note||'')}</td></tr>`).join('')}</tbody></table>`:''}
  ${r.solution?`<h3>Solutions reviewed ${e(dmy(r.solution.date))}</h3>${r.solution.options.map(o=>`<div class="act"><span class="box"></span><div><b>${e(o.title||o.productName||'Option')}</b>${o.productName&&o.title!==o.productName?` · ${e(o.productName)}`:''}<small>${[o.benefitAmount?`Cover ${$$(o.benefitAmount)}`:'',o.premiumMonthly?`${$$(o.premiumMonthly)} a month${o.premiumYears?` for ${o.premiumYears} years`:''}`:''].filter(Boolean).map(e).join(' · ')}</small>${o.rationale?`<small><b>Why:</b> ${e(o.rationale)}</small>`:''}</div></div>`).join('')}`:''}</div>`:'';
 const calcCard=r.calculations.length?`<div class="card"${S('calculations')}><h2>The calculations we did together</h2>${r.calculations.map(c=>`<div class="calc"><h3>${e(c.title)}${c.label&&c.label!==c.title?` · ${e(c.label)}`:''} <small>${e(dmy(c.date))}</small></h3><div class="grid"><table><tbody>${c.inputs.map(([l,v])=>`<tr><td>${e(l)}</td><td><b>${num(l,v)}</b></td></tr>`).join('')}</tbody></table><table><tbody>${c.results.map(([l,v])=>`<tr><td>${e(l)}</td><td><b>${num(l,v)}</b></td></tr>`).join('')}</tbody></table></div></div>`).join('')}</div>`:'';
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${e(r.name)} · Whole-life report</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;800&display=swap"><style>
 body{margin:0;background:#F4F5F7;font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:#1F2328}main{max-width:880px;margin:0 auto;padding:32px 24px;display:grid;gap:16px}
 h1{margin:0;font-size:32px;font-weight:800}h2{margin:0 0 12px;font-size:18px;font-weight:800}.sub{color:#59606B;margin:4px 0 0}.card{background:#fff;border-radius:20px;padding:20px 22px}
 .hero{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.hero div{background:#00875A;color:#fff;border-radius:18px;padding:16px 18px}.hero b{display:block;font-size:30px;font-weight:800}.hero small{opacity:.9}
 .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
 .tile{background:#F4F5F7;border-radius:16px;padding:12px 14px}.th{display:flex;gap:8px;align-items:center;margin-bottom:6px}.th span{font-size:20px}.ln{margin:3px 0;font-size:13px;display:flex;gap:6px;align-items:center}.muted{color:#8A919C;font-size:13px;margin:3px 0}
 .dot{width:8px;height:8px;border-radius:4px;flex:none}.dot.ok{background:#00875A}.dot.bad{background:#D3342B}.score{font-size:44px;font-weight:800;color:#00875A}.r{display:flex;justify-content:space-between;gap:10px;font-size:14px;margin:8px 0 4px}
 .bar{height:10px;border-radius:5px;background:#FDECEB;overflow:hidden;position:relative}.bar i{position:absolute;left:0;top:0;height:100%;background:#00875A;border-radius:5px}.bar.g{background:#EDEFF2}.bar i.p{background:#A8DCC3}
 .goal{display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-top:1px solid #EDEFF2}.goal:first-of-type{border-top:0}.goal>span{font-size:22px}.gm{flex:1}.goal small{color:#59606B;font-size:12px}.goal.unset{opacity:.7}.goal.unset small{display:block}
 .oktext{color:#00875A}.badtext{color:#D3342B}table{width:100%;border-collapse:collapse;font-size:13px}th{text-align:left;color:#59606B;font-weight:600;padding:6px 8px;border-bottom:1px solid #E2E5EA}td{padding:8px;border-bottom:1px solid #EDEFF2;vertical-align:top}
 .pill{display:inline-block;border-radius:10px;padding:2px 8px;font-size:12px;font-weight:600}.pill.ok{background:#E3F5EC;color:#006B47}.pill.bad{background:#FDECEB;color:#B3261E}.pill.warn{background:#FFF4D6;color:#8A5A00}.pill.grey{background:#F4F5F7;color:#59606B}
 .act{display:flex;gap:10px;padding:8px 0;border-top:1px solid #EDEFF2}.act:first-of-type{border-top:0}.box{width:16px;height:16px;border:2px solid #00875A;border-radius:4px;flex:none;margin-top:2px}.act small{display:block;color:#59606B}
 h3{margin:14px 0 4px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#00875A}.chosen{background:#E3F5EC;border-radius:12px;padding:8px 12px;margin:6px 0;font-weight:600}
 .by{margin:6px 0 0;font-size:13px;color:#59606B}.by b{color:#1F2328}.est{display:flex;gap:12px;align-items:center;padding:10px 0;border-top:1px solid #EDEFF2}.est>span:first-child{font-size:22px}.est>div{flex:1}.est small{display:block;color:#59606B;font-size:12px}
 .adv p{margin:4px 0;font-size:14px}.an{font-size:18px}
 ul{margin:0;padding-left:20px;line-height:1.8}.fine{font-size:12px;color:#59606B}[hidden]{display:none!important}.grid:has(>[hidden]){grid-template-columns:1fr}
 .chart{width:100%;height:auto;margin:4px 0 10px}.chart text{font-size:11px;fill:#59606B}.legend{font-size:12px;color:#59606B;margin:4px 0}.legend i{display:inline-block;width:12px;height:6px;border-radius:3px;margin:0 5px 0 10px;vertical-align:middle}.legend i:first-child{margin-left:0}
 .note p{white-space:pre-wrap;margin:0;font-size:15px;line-height:1.6}.calc{padding-top:6px}.calc h3 small{color:#8A919C;letter-spacing:0;text-transform:none;font-weight:400}.calc .grid{gap:12px}td small{color:#59606B}
 @media print{body{background:#fff}.card{border:1px solid #E2E5EA;break-inside:avoid}.hero div{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
 @media(max-width:640px){.grid,.hero{grid-template-columns:1fr}.tiles{grid-template-columns:1fr 1fr}}</style></head><body><main>
 <div><h1>${e(r.name)}</h1><p class="sub">${[r.age!=null?'Age '+r.age:'',r.summary].filter(Boolean).map(e).join(' · ')}${r.age!=null||r.summary?' · ':''}Whole-life review ${e(dmy(r.today))}</p>${r.adviser?.name?`<p class="by">Prepared by <b>${e(r.adviser.name)}</b>${r.adviser.rnf?` · RNF ${e(r.adviser.rnf)}`:''} · ${[...r.adviser.firms,r.adviser.gefa].map(e).join(' · ')}</p>`:''}</div>
 <div class="hero"${S('hero')}><div><b>${r.insuredScore}%</b><small>of your core protection is in place</small></div><div><b>${r.need?r.need.coveredPercent.toFixed(0)+'%':'—'}</b><small>${r.need?'of your retirement is on track':'retirement goal to set together'}</small></div><div><b>${onTrack} of ${goalsSet.length}</b><small>goals on track</small></div></div>
 <div class="card note"${S('note')}${r.note.trim()?'':' data-empty hidden'}><h2>A note from your adviser</h2><p data-note>${e(r.note)}</p></div>
 <div class="card"${S('life')}><h2>Your life today</h2><div class="tiles">
 ${tile('👨‍👩‍👧','Family',fam)}${tile('💼','Work & money',[r.profile.occupation?line(r.profile.occupation):'',...money].filter(Boolean))}${tile('🏠','Home',itemsOf('home'))}
 ${tile('🚗','Car',itemsOf('vehicle'))}${tile('🐾','Pets',itemsOf('pet'))}${tile('🧹','Helper',itemsOf('helper'))}${r.items.some(x=>x.type==='company')?tile('🏢','Business',itemsOf('company')):''}</div></div>
 ${famCard}
 <div class="card"${S('goals')}><h2>Your goals and how far away they are</h2>${r.goals.map(goalRow).join('')}<p class="fine">Dark green: saved today. Light green: where your current saving gets you by the goal year.</p></div>
 <div class="grid"><div class="card"${S('protection')}><h2>How protected you are</h2><div class="score">${r.insuredScore}%</div><p class="fine">of the core protections are in place.</p>${bar('Life cover',r.deathCover,r.deathTarget)}${bar('Critical illness cover',r.ciCover,r.ciTarget)}</div>
 <div class="card"${S('retirement')}><h2>How close you are to retirement</h2>${r.need?`<div class="score">${r.need.coveredPercent.toFixed(0)}%</div><p class="fine">of the ${big(r.need.lumpSum)} you need is on track.</p><div class="r"><span>Monthly income you want (future dollars)</span><b>${$$(r.need.monthlyAtRetirement)}</b></div><div class="r"><span>CPF LIFE (estimate)</span><b>${$$(r.need.cpfMonthly)}/mo</b></div><div class="r"><span>Gap to close</span><b>${big(r.need.gap)}</b></div><div class="r"><span>Savings last until</span><b>${r.need.runOutAge?'age '+r.need.runOutAge:'beyond your plan'}</b></div>`:'<p class="fine">We will set your retirement goal together.</p>'}</div></div>
 <div class="card"${S('cashflow')}><h2>Your cashflow through life</h2>${cashflowHTML(r.timeline)}</div>
 <div class="card"${S('protectionTable')}><h2>Your protection, item by item</h2><table><thead><tr><th>Protection</th><th>Status</th><th>What you have</th></tr></thead><tbody>${r.map.core.map(x=>`<tr><td><b>${e(x.label)}</b></td><td><span class="pill ${TONE[x.status]}">${TONE_LABEL[x.status]}</span></td><td>${e(corePolicies(x.key)||(x.status==='covered'||x.status==='under'?x.detail:'—'))}</td></tr>`).join('')}</tbody></table></div>
 ${r.items.length?`<div class="card"${S('items')}><h2>What you own and its cover</h2><table><thead><tr><th></th><th>Details</th><th>Cover</th></tr></thead><tbody>${r.items.map(x=>{const st=r.status.get(x.id)||{status:''},[tone,label]=ITEM_TONE[st.status];return `<tr><td>${ITEM_TYPES[x.type].icon} <b>${e(x.name||ITEM_TYPES[x.type].label)}</b></td><td>${e(itemLine(x,r.today))}</td><td><span class="pill ${tone}">${label}</span>${st.detail?`<br><small>${e(st.detail)}</small>`:''}</td></tr>`}).join('')}</tbody></table></div>`:''}
 ${proposalCard}${calcCard}
 ${groups.length?`<div class="card"${S('actions')}><h2>Your action plan</h2>${groups.map(([l,list])=>`<h3>${e(l)}</h3>${list.map(a=>`<div class="act"><span class="box"></span><div><b>${e(a.title)}</b><small>${e(a.why)}</small></div></div>`).join('')}`).join('')}</div>`:''}
 <div class="card"${S('estate')}><h2>Your legacy and estate</h2><p class="fine">Making sure what you build reaches the people you love.</p>${ESTATE_KEYS.map(k=>{const [icon,label,,why]=LEGAL[k],[tone,txt]=ESTATE_TONE[r.estate[k]]||ESTATE_TONE.not_recorded;return `<div class="est"><span>${icon}</span><div><b>${e(label)}</b><small>${e(why)}</small></div><span class="pill ${tone}">${txt}</span></div>`}).join('')}</div>
 ${r.chosen.length?`<div class="card"${S('chosen')}><h2>The path you chose</h2>${r.chosen.map(c=>`<div class="chosen">${e(c.product)}${c.incomeMonthly?` · ${$$(c.incomeMonthly)}/month from ${e(c.incomeStartAge||65)}`:''}</div>`).join('')}</div>`:''}
 ${r.coming.length?`<div class="card"${S('coming')}><h2>Coming up</h2><ul>${r.coming.map(x=>`<li>${x.date?`<b>${e(dmy(x.date))}</b>`:`<b>Age ${e(x.age)}</b>`}: ${e(x.label)}</li>`).join('')}</ul></div>`:''}
 ${r.policies.length?`<div class="card"${S('policies')}><h2>Your policies (${r.policies.length})</h2><table><thead><tr><th>Plan</th><th>Type</th><th>Insurer</th><th>Cover</th><th>Premium</th></tr></thead><tbody>${r.policies.map(p=>`<tr><td><b>${e(p.product)}</b></td><td>${e(CAT[p.category]||p.category||'')}</td><td>${e(p.insurer||'')}</td><td>${p.sumAssured?$$(p.sumAssured):'—'}</td><td>${p.premium!=null?`${$$(p.premium)}${p.frequency?' '+e(String(p.frequency).toLowerCase()):''}`:'—'}</td></tr>`).join('')}</tbody></table></div>`:''}
 ${r.ask.length?`<div class="card"${S('ask')}><h2>To finish your plan, let's talk about</h2><ul>${r.ask.slice(0,12).map(q=>`<li>${e(q.client)}</li>`).join('')}</ul></div>`:''}
 ${r.adviser?.name?`<div class="card adv"${S('adviser')}><h2>Your adviser</h2><b class="an">${e(r.adviser.name)}</b><p>${[r.adviser.rnf?'RNF '+r.adviser.rnf:'',...r.adviser.firms].filter(Boolean).map(e).join(' · ')}</p><p><b>${e(r.adviser.gefa)}</b></p>${r.adviser.phone||r.adviser.email?`<p class="fine">${[r.adviser.phone,r.adviser.email].filter(Boolean).map(e).join(' · ')}</p>`:''}</div>`:''}
 <p class="fine">Illustration based on the information you shared and the assumptions we agreed (inflation ${e(r.s?.inflationPercent??3)}%, growth, life expectancy). It is not a guarantee. CPF figures are estimates; product figures come from each plan's benefit illustration.</p></main></body></html>`;
}

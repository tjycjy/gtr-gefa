// General insurance hub (owner request, 16 Nov 2026; licensed for personal GI with Great Eastern General only, BCP + PGI).
// 1) Opportunities: clients whose tags say they drive, travel, own a home, employ a helper or are active, but who have no such GI
//    policy recorded. 2) Renewals: GI policies renewing in the next 60 days, including ones another agent sold (a chance to
//    quote; change of servicing agent only at renewal). 3) Car quote comparison the adviser can print or save as PDF for the client.
// All on this device; message drafts open WhatsApp's share sheet with text only (the adviser picks the contact).
import {GENERAL_CATEGORIES,COMMERCIAL_CATEGORIES} from './products.mjs';
import {groupsOf} from './audiences.mjs';
import {openDocument} from './doc-viewer.mjs';
import {addMonths} from './commission-schedule.mjs';
import {GI_TYPES,insurersFor,insurerPlans,planFor,insurersWithPlans,blankQuotes,quoteName,compareGi,giSheet,giNum,afterDiscount,CTX_DEFAULT,CTX_FIELDS,lifeView as mixedView,rowApplies} from './gi-compare.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const first=p=>String(p?.alias||p?.name||'').trim().split(/\s+/)[0]||'there';
const wa=text=>'https://wa.me/?text='+encodeURIComponent(text);
const GI=new Set(GENERAL_CATEGORIES);
const isGiPolicy=p=>GI.has(p.category)||/PA Supreme|Prestige Global Health|Drive and Save|EV Protect|TravelCare|Home Protect|Maid Protect/i.test(p.productName||'');
const live=p=>!p.archivedAt&&!p.deletedAt;

// [tag, needed category (or 'accident'), product, why, can sell now with GEG?]
export const GI_RULES=[
 ['driver','motor','Drive and Save Plus / GREAT EV Protect','drives a car',true],
 ['traveller','travel','GREAT TravelCare (annual)','travels often',true],
 ['homeowner','home','GREAT Home Protect','owns a home',true],
 ['helper','maid','GREAT Maid Protect','employs a domestic helper',true],
 ['motorcyclist','accident','PA Supreme','rides a motorcycle (bike cover: China Taiping, Etiqa or Liberty)',true],
 ['gig_worker','accident','PA Supreme','does delivery / gig work',true],
 ['outdoor_worker','accident','PA Supreme','works outdoors or with tools',true],
 ['sports','accident','PA Supreme','is active and sporty',true],
 ['cyclist','accident','PA Supreme','cycles or uses a PMD',true],
 ['golfer','accident','PA Supreme (golf cover: Allied World, Liberty or MSIG)','plays golf',true],
 ['pet_owner','pet','Pet insurance (Etiqa / Liberty / MSIG)','owns a pet',true]];

const MESSAGES={motor:n=>`Hi ${n}! Quick one: when is your car insurance due for renewal? I can now quote Great Eastern's Drive and Save Plus (up to S$120k personal accident cover, excess waiver at authorised workshops, extra 5% off for safe drivers). Happy to compare it with your current renewal, no obligation.`,
 travel:n=>`Hi ${n}! Since you travel quite a bit, an annual travel plan may save you buying cover every trip. Great Eastern's TravelCare even has an option for pre-existing conditions. Want me to check the price for you?`,
 home:n=>`Hi ${n}! Is your home covered beyond the basic fire insurance? GREAT Home Protect pays claims on a first-loss basis (no under-insurance penalty) and includes 24/7 home emergency help. Happy to send you a quote.`,
 maid:n=>`Hi ${n}! When is your helper's insurance due? GREAT Maid Protect's Gold and Platinum plans have no co-payment on hospital bills. I can quote it for your next renewal.`,
 accident:n=>`Hi ${n}! With how active you are, a personal accident plan is worth having. PA Supreme pays up to S$500k and covers medical bills and weekly income if you're injured. Want me to show you the plans?`,
 pet:n=>`Hi ${n}! How's your pet? I'm putting together pet insurance options. Want me to include you when they're ready?`};

export function giOpportunities(people,today){
 const out=[];
 for(const person of people){
  const tags=groupsOf(person,today),policies=(person.policies||[]).filter(live);
  for(const [tag,category,product,why,sellable] of GI_RULES){
   if(!tags.has(tag))continue;
   const has=policies.some(p=>p.category===category||(category==='accident'&&/PA Supreme|accident/i.test(p.productName||'')));
   if(has||out.some(o=>o.person.id===person.id&&o.category===category))continue;
   out.push({person,tag,category,product,why,sellable,message:MESSAGES[category](first(person))});
  }
 }
 return out.sort((a,b)=>Number(b.sellable)-Number(a.sellable)||a.category.localeCompare(b.category)||a.person.name.localeCompare(b.person.name));
}

// The next renewal date of a yearly GI policy: coverage expiry if recorded, else the next anniversary of the start date.
export function nextRenewal(policy,today){
 const expiry=policy.detailFacts?.coverageExpiry||policy.expiryDate;
 if(/^\d{4}-\d{2}-\d{2}$/.test(expiry||'')&&expiry>=today)return expiry;
 const start=policy.startDate||policy.firstPaymentDate;if(!/^\d{4}-\d{2}-\d{2}$/.test(start||''))return null;
 if(policy.premiumFrequency==='single'||policy.category==='travel')return null;
 let d=start;for(let i=0;i<200&&d<today;i++)d=addMonths(start,12*(i+1));
 return d;
}
export function giRenewals(people,today,days=60,businessDays=90){
 const upto=d=>new Date(Date.parse(today+'T12:00:00Z')+d*86400000).toISOString().slice(0,10),until=upto(days),untilBiz=upto(businessDays),out=[];
 for(const person of people)for(const policy of (person.policies||[]).filter(p=>live(p)&&isGiPolicy(p))){
  // Business lines show 90 days ahead: time to collect the current schedule and get comparison quotes before reaching out.
  const date=nextRenewal(policy,today);if(!date||date>(COMMERCIAL_CATEGORIES.has(policy.category)?untilBiz:until))continue;
  const mine=policy.soldBy!=='other',n=first(person),what=policy.productName||'insurance';
  const message=mine?`Hi ${n}! Your ${what} renews on ${date.split('-').reverse().join('/')}. I'll prepare the renewal and check if there's a better option for you. Anything changed (new car, address, drivers) that I should know?`
   :`Hi ${n}! I noticed your ${what} is due around ${date.split('-').reverse().join('/')}. I can now quote general insurance too: want me to compare your renewal with Great Eastern's plan? No obligation.`;
  out.push({person,policy,date,mine,message});
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date));
}

// ---- car quote comparison ----------------------------------------------------------------------------------------
export const QUOTE_FIELDS=[['insurer','Insurer & plan','text'],['premium','Premium (S$, after NCD, incl. GST)','number'],['ncd','NCD %','number'],['excess','Own damage excess (S$)','number'],
 ['workshop','Workshop','text'],['pa','Personal accident cover (S$)','number'],['medical','Medical expenses (S$)','number'],['towing','Towing (S$)','number'],
 ['windscreen','Windscreen excess (S$)','number'],['unnamed','Unnamed driver extra excess (S$)','text'],['ncdProtector','NCD protector','text'],['lou','Loss of use','text'],['extras','Other benefits / notes','text']];
export const DRIVE_AND_SAVE_PLUS={insurer:'Great Eastern · Drive and Save Plus',workshop:'Authorised (excess waiver up to S$500 on 1st claim) or any workshop',pa:120000,medical:1000,towing:300,windscreen:100,
 unnamed:'S$2,500 if under 26 / over 69 / <3 yrs; else S$500',ncdProtector:'Optional (50% NCD)',lou:'Optional: S$80/day, up to 7 days',extras:'24/7 accident assistance SG, West Malaysia, S Thailand; extra 5% off for demerit-free drivers'};
export function compareQuotes(quotes){
 const filled=quotes.filter(q=>String(q.insurer||'').trim()&&Number(q.premium)>0);
 if(!filled.length)return {filled,cheapest:null,best:{}};
 const cheapest=filled.reduce((a,b)=>Number(b.premium)<Number(a.premium)?b:a);
 const best={};for(const [k,higher] of [['pa',true],['medical',true],['towing',true],['excess',false],['windscreen',false]]){const v=filled.map(q=>Number(q[k])).filter(Number.isFinite);if(v.length>1)best[k]=higher?Math.max(...v):Math.min(...v)}
 return {filled,cheapest,best};
}

// lifeOnly: the separate Plan comparison page (Tools) for Great Eastern life plans; the GI page shows Personal and Business GI only.
export function mountGiHub(root,{records,adviserName='',openPerson=()=>{},today,startTab='opps',startGroup='gi',lifeOnly=false}){
 if(lifeOnly){startTab='quotes';startGroup='life'}else if(startGroup==='life')startGroup='gi';
 const LIFE_ORDER=['term','wholelife','iul','ci','accident','shield','careshield','income','endowment','investment','retirement'];
 const typesIn=g=>{const list=Object.entries(GI_TYPES).filter(([,v])=>(v.group||'gi')===g);return g==='life'?list.sort((a,b)=>LIFE_ORDER.indexOf(a[0])-LIFE_ORDER.indexOf(b[0])):list};
 const people=records().filter(r=>['lead','client'].includes(r.kind)&&!r.deletedAt&&!r.archivedAt);
 const opps=giOpportunities(people,today),renewals=giRenewals(people,today);
 const FIRST_TYPE={gi:'motor',biz:'sme',life:'term'};
 const state={tab:startTab,group:startGroup,type:FIRST_TYPE[startGroup]||'motor',ctx:{...CTX_DEFAULT},client:'',subject:'',note:''};
 // Life page (owner, 19 Nov 2026): no type buttons; it opens with three different kinds of plan and each quote's Plan type can change.
 const LIFE_START=['term','wholelife','investment'];
 const startQuotes=()=>lifeOnly?LIFE_START.map(ty=>blankQuotes(ty,state.ctx)[0]):blankQuotes(state.type,state.ctx);
 state.quotes=startQuotes();
 // Shield / GTC2 / MediShield Life rates (same verified file as the Shield projector), loaded once for the Hospital comparison.
 fetch('./data/shield-rates.json').then(r=>r.ok?r.json():null).then(rates=>{if(!rates||!root.isConnected)return;state.ctx.shieldRates=rates;recalc();if(state.type==='shield'||state.quotes.some(q=>q.type==='shield'))draw()}).catch(()=>{});
 // Plans whose premium is worked out from the client's details (occupation class, sum assured) are recalculated when they change.
 // qt: a quote's own plan type. On the life page each quote can be a different type (term vs whole life vs ILP…).
 const qt=q=>q.type||state.type,typed=(q,type)=>q?(lifeOnly?{...q,type}:q):null;
 const recalc=()=>{state.quotes=state.quotes.map(q=>q.plan&&insurerPlans(qt(q),q.insurer)[q.plan]?.calc?{...typed(planFor(qt(q),q.insurer,q.plan,state.ctx),qt(q)),discount:q.discount}:q)};
 const draw=()=>{
  const tabs=[['opps',`Opportunities (${opps.length})`],['renewals',`Renewals (${renewals.length})`],['quotes','Quote comparison']];
  let body='';
  if(state.tab==='opps')body=opps.length?`<div class="list">${opps.map(o=>`<div class="list-row gi-row"><div><strong>${esc(o.person.name)}</strong><small class="muted">${esc(o.why)} · no ${esc(o.category)} policy recorded → ${esc(o.product)}</small></div><div class="form-actions">${`<a class="secondary small" target="_blank" rel="noopener" href="${wa(o.message)}">WhatsApp draft</a>`}<button type="button" class="quiet small" data-person="${esc(o.person.id)}">Open</button></div></div>`).join('')}</div>`
   :'<p class="muted">No opportunities yet. Tick tags on client pages (🚗 Car owners, ✈️ Frequent travellers, 🏠 Homeowners, 🧹 Employs a helper, 🏃 Active…) and they appear here.</p>';
  if(state.tab==='renewals')body=renewals.length?`<div class="list">${renewals.map(r=>`<div class="list-row gi-row"><div><strong>${esc(r.date.split('-').reverse().join('/'))} · ${esc(r.person.name)}</strong><small class="muted">${esc(r.policy.productName||r.policy.category)}${r.mine?'':' · sold by another agent: offer a quote (servicing agent can change at renewal)'}</small></div><div class="form-actions"><a class="secondary small" target="_blank" rel="noopener" href="${wa(r.message)}">WhatsApp draft</a><button type="button" class="quiet small" data-person="${esc(r.person.id)}">Open</button></div></div>`).join('')}</div>`
   :'<p class="muted">No GI renewals coming up (personal lines 60 days ahead, business lines 90 days ahead). Record GI policies with a start date, including a prospect company\'s current policies marked "sold by another agent", and renewals show up here automatically.</p>';
  if(state.tab==='quotes'){const t=lifeOnly?mixedView(state.quotes,state.type):GI_TYPES[state.type];
   const insurerSel=(q,i)=>{const withPlans=insurersWithPlans(qt(q));return `<select data-q="${i}" data-k="insurer" aria-label="Quote ${i+1} insurer"><option value="">Choose insurer…</option>${insurersFor(qt(q)).map(([c,l])=>`<option value="${esc(c)}" ${q.insurer===c?'selected':''}>${esc(l)}${withPlans.includes(c)?' ✓':''}</option>`).join('')}</select>${q.insurer==='Other'?`<input data-q="${i}" data-k="otherName" placeholder="Insurer name" value="${esc(q.otherName||'')}">`:''}`};
   const typeSel=(q,i)=>`<select data-qtype="${i}" aria-label="Quote ${i+1} plan type">${typesIn('life').map(([k,v])=>`<option value="${k}" ${qt(q)===k?'selected':''}>${v.icon} ${esc(v.label)}</option>`).join('')}</select>`;
   const planSel=(q,i)=>{const plans=Object.keys(insurerPlans(qt(q),q.insurer));return plans.length?`<select data-plan="${i}" aria-label="Quote ${i+1} plan">${plans.map(p=>`<option ${q.plan===p?'selected':''}>${esc(p)}</option>`).join('')}</select>`:`<input data-q="${i}" data-k="plan" placeholder="Plan name" value="${esc(q.plan||'')}">`};
   const ctxField=k=>{const [label,kind,opts]=CTX_FIELDS[k],v=state.ctx[k];return kind==='select'?`<label>${esc(label)}<select data-ctx="${k}">${opts.map(([o,l])=>`<option value="${esc(o)}" ${String(v)===String(o)?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`
    :`<label>${esc(label)}<input data-ctx="${k}" inputmode="decimal" value="${esc(kind==='money'?Number(v||0).toLocaleString('en-SG'):v)}"></label>`};
   const ctxRow=t.ctx?`<div class="form-grid gi-ctx">${t.ctx.map(ctxField).join('')}</div>`:'';
   body=`<div class="gi-group" ${lifeOnly?'hidden':''}>${[['gi','Personal GI'],['biz','Business GI']].map(([g,l])=>`<button type="button" data-gigroup="${g}" class="${state.group===g?'active':''}">${l}</button>`).join('')}</div>
   ${lifeOnly?'':`<div class="gi-types">${typesIn(state.group).map(([k,v])=>`<button type="button" data-gitype="${k}" class="${state.type===k?'active':''}">${v.icon} ${esc(v.label)}</button>`).join('')}</div>`}   ${t.note?`<p class="fine gi-note">${esc(t.note)}</p>`:''}${ctxRow}
   <div class="form-grid"><label>Client name (for the sheet)<input id="qClient" value="${esc(state.client)}"></label><label>${esc(t.subject)}<input id="qSubject" value="${esc(state.subject)}"></label></div>
   <div class="table-wrap"><table class="data-table gi-quotes"><thead><tr><th></th>${state.quotes.map((q,i)=>`<th>Quote ${i+1}</th>`).join('')}</tr></thead><tbody>
   ${lifeOnly?`<tr><th>Plan type</th>${state.quotes.map((q,i)=>`<td>${typeSel(q,i)}</td>`).join('')}</tr>`:''}<tr><th>Insurer</th>${state.quotes.map((q,i)=>`<td>${insurerSel(q,i)}</td>`).join('')}</tr><tr><th>Plan</th>${state.quotes.map((q,i)=>`<td>${planSel(q,i)}${q.source?`<small class="gi-src">From ${esc(q.source)}</small>`:''}</td>`).join('')}</tr>
   ${t.rows.filter(([k])=>k!=='typeLabel').map(([k,label,type])=>`<tr><th>${esc(label)}</th>${state.quotes.map((q,i)=>rowApplies(q,k)?`<td><input data-q="${i}" data-k="${k}" type="text" ${type==='number'?'inputmode="decimal"':''} value="${esc(typeof q[k]==='number'?q[k].toLocaleString('en-SG'):q[k]??'')}"></td>`:'<td class="muted">—</td>').join('')}</tr>`).join('')}
   ${state.quotes.some(q=>String(q.discount||'').trim())?`<tr class="gi-net"><th>Premium after discount</th>${state.quotes.map(q=>{const v=afterDiscount(q.premium,q.discount);return `<td><b>${Number.isFinite(v)?'S$'+v.toLocaleString('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2}):'—'}</b></td>`}).join('')}</tr>`:''}</tbody></table></div>
   <label>Your recommendation (optional)<input id="qNote" value="${esc(state.note)}" placeholder="e.g. Gold: S$40 more but no co-payment on hospital bills"></label>
   <p class="fine">${(()=>{if(t.mixed)return 'Different kinds of plan side by side: compare what each one gives (cover, term, cash value, returns), not just the premium.';const c=compareGi(t,state.quotes);return c.cheapest?`Lowest premium${String(c.cheapest.discount||'').trim()?' after discount':''}: ${esc(quoteName(c.cheapest))} (S$${afterDiscount(c.cheapest.premium,c.cheapest.discount).toLocaleString('en-SG')}).`:'Choose an insurer and enter the premium for each quote.'})()} Plans marked ✓ are prefilled from each insurer's brochure; check the premium against the actual quote.</p>
   <div class="form-actions"><button type="button" class="primary" id="qSheet">Client sheet (print / save PDF)</button><button type="button" class="quiet" id="qReset">Clear</button></div>`}
  const lifeView=lifeOnly;
  root.innerHTML=`<div class="section-head"><div><span class="eyebrow">${lifeView?'GREAT EASTERN LIFE':'GENERAL INSURANCE · GEG'}</span><h2>${lifeView?'Plan comparison':'General insurance'}</h2><p>${lifeView?'Compare Great Eastern plans side by side. Accident, Shield and CareShield premiums are worked out from the client\'s details; other plans use the premium from the quotation.':'Leads from your book, renewals coming up, and a client-ready quote comparison for every personal line.'}</p></div></div>
   <section class="card"><div class="news-pills" ${lifeOnly?'hidden':''}>${tabs.map(([k,l])=>`<button type="button" data-tab="${k}" class="${state.tab===k?'active':''}">${l}</button>`).join('')}</div><div style="margin-top:14px">${body}</div></section>
   <p class="fine">Drafts open WhatsApp with text only; nothing is sent automatically.</p>`;
  root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{state.tab=b.dataset.tab;draw()});
  root.querySelectorAll('[data-person]').forEach(b=>b.onclick=()=>openPerson(b.dataset.person));
  root.querySelectorAll('[data-q]').forEach(i=>i.onchange=()=>{const n=Number(i.dataset.q),k=i.dataset.k;
   if(k==='insurer'){const ty=qt(state.quotes[n]),plans=Object.keys(insurerPlans(ty,i.value));state.quotes[n]=typed(plans.length?planFor(ty,i.value,plans[0],state.ctx):{insurer:i.value},ty)}
   else state.quotes[n][k]=i.value;draw()});
  root.querySelectorAll('[data-plan]').forEach(sel=>sel.onchange=()=>{const n=Number(sel.dataset.plan),ty=qt(state.quotes[n]);state.quotes[n]=(p=>({...p,discount:p?.discount||state.quotes[n].discount}))(typed(planFor(ty,state.quotes[n].insurer,sel.value,state.ctx),ty));draw()});
  root.querySelectorAll('[data-qtype]').forEach(sel=>sel.onchange=()=>{const n=Number(sel.dataset.qtype),ty=sel.value,ins=state.quotes[n].insurer||'GELife',plans=Object.keys(insurerPlans(ty,ins));state.quotes[n]=typed(plans.length?planFor(ty,ins,plans[0],state.ctx):{insurer:ins},ty);draw()});
  root.querySelectorAll('[data-gitype]').forEach(b=>b.onclick=()=>{state.type=b.dataset.gitype;state.quotes=blankQuotes(state.type,state.ctx);state.subject='';draw()});
  root.querySelectorAll('[data-gigroup]').forEach(b=>b.onclick=()=>{if(state.group===b.dataset.gigroup)return;state.group=b.dataset.gigroup;state.type=FIRST_TYPE[state.group];state.quotes=blankQuotes(state.type,state.ctx);state.subject='';draw()});
  root.querySelectorAll('[data-ctx]').forEach(el=>el.onchange=()=>{const k=el.dataset.ctx,kind=CTX_FIELDS[k][1];if(kind==='select')state.ctx[k]=el.value;else{const v=giNum(el.value);if(!Number.isFinite(v))return;state.ctx[k]=v}recalc();draw()});
  for(const [id,key] of [['qClient','client'],['qSubject','subject'],['qNote','note']]){const el=root.querySelector('#'+id);if(el)el.onchange=()=>{state[key]=el.value}}
  const sheet=root.querySelector('#qSheet');if(sheet)sheet.onclick=()=>openDocument({title:'Comparison sheet',name:'comparison-'+(state.client||'quote').replace(/[^\w-]+/g,'-'),autoPrint:true,html:giSheet({type:lifeOnly?mixedView(state.quotes,state.type):state.type,client:state.client,subject:state.subject,quotes:state.quotes,adviser:adviserName,note:state.note})});
  const reset=root.querySelector('#qReset');if(reset)reset.onclick=()=>{state.quotes=startQuotes();state.client=state.subject=state.note='';draw()};
 };
 draw();
}

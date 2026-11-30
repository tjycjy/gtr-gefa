// Whole-life plan panel at the top of a client's Overview: cover map (7+ policies), protection targets,
// retirement gap, CPF retirement sums, product routes, strategy switches and the whole-life report.
import {advisoryRules,advisorySnapshot} from './advisory-rules.mjs';
import {coverMap,settingsOf,retirementNeed,cpfProjection,cpfGrowthTable,compareRoutes,validateRoute,validateStrategy,strategyPlan,ruleOf72,SUGGESTED_ROUTES,STRATEGY_TYPES,WHOLE_LIFE_DEFAULTS} from './whole-life.mjs';
import {currentAgeOf} from './life-timeline.mjs';
import {lifeReportModel,lifeReportHTML,REPORT_SECTIONS} from './life-report.mjs';
import {IPAD_APP,savePdfFromButton} from './pdf-export.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $$=(n,d=0)=>n==null||!Number.isFinite(Number(n))?'—':'S$'+Number(n).toLocaleString('en-SG',{maximumFractionDigits:d});
const big=n=>n==null?'—':n>=1e6?'S$'+(n/1e6).toFixed(2)+'M':n>=1e4?'S$'+Math.round(n/1e3)+'k':$$(n);
const ageTxt=a=>a==null?'not by 65':`age ${a}`;
const STATUS={covered:['Covered','wl-ok'],under:['Under target','wl-warn'],missing:['Missing','wl-bad'],later:['Later','wl-later']};
const ROUTE_LABEL={idea:'Idea',pitched:'Pitching at review',chosen:'Client chose this',declined:'Declined'};
const GAP_LABEL={retirement:'Retirement',life:'Life',ci:'Critical illness',income_protection:'Income',legacy:'Legacy'};
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

// A policy with incomplete premium details must not hide the whole plan; targets then show as unknown.
function safeSnapshot(person,rules){try{return advisorySnapshot(person,rules)}catch(error){console.warn('whole-life snapshot',error);const income=person.annualIncome?.value;return {deathTarget:income?income*rules.deathMultiplier:null,ciTarget:income?income*rules.ciMultiplier:null,deathCover:null,ciCover:null,premiumPercent:null}}}
export function wholeLifeModel(person,records){
 const day=today(),rules=advisoryRules(records,person),snapshot=safeSnapshot(person,rules),map=coverMap(person,{snapshot,today:day}),s=settingsOf(person),age=currentAgeOf(person,day);
 const cpfBase={age,year:Number(day.slice(0,4)),oa:person.cpfOa?.value,sa:person.cpfSa?.value,ra:person.cpfRa?.value,includeOa:!!s.includeOa,annualContribution:Number(s.cpfAnnualContribution)||0,sumGrowthPercent:Number(s.sumGrowthPercent)};
 const cpf=age==null?null:cpfProjection({...cpfBase,growthPercent:Number(s.cpfGrowthPercent)});
 const cpfMonthly=s.cpfMonthlyOverride!==''&&s.cpfMonthlyOverride!=null?Number(s.cpfMonthlyOverride):(cpf?.payoutAt65||0);
 const need=retirementNeed(s,{age,cpfMonthly});
 const routes=compareRoutes(person.wholeLife?.routes||[],{need,lifeExpectancy:s.lifeExpectancy});
 const strategy=strategyPlan(person,{today:day});
 const income=person.annualIncome?.value,budget=income>0?income*rules.guidelinePercent/100/12:null;
 return {day,rules,snapshot,map,s,age,cpfBase,cpf,cpfMonthly,need,routes,strategy,income,budget};
}

function ring(withUs,target){
 const c=2*Math.PI*21,f=Math.min(1,withUs/target)*c;
 return `<svg role="img" aria-label="${withUs} of ${target} policies" width="56" height="56" viewBox="0 0 52 52"><circle cx="26" cy="26" r="21" fill="none" stroke="#EDEFF2" stroke-width="6"/><circle cx="26" cy="26" r="21" fill="none" stroke="#00875A" stroke-width="6" stroke-linecap="round" stroke-dasharray="${f.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 26 26)"/><text x="26" y="31" text-anchor="middle" font-size="14" font-weight="800" fill="#1F2328">${withUs}/${target}</text></svg>`;
}

function coverHTML(m){
 const {map,snapshot,rules,budget,s}=m,pct=snapshot.premiumPercent;
 const tile=x=>{const [label,cls]=STATUS[x.status];return `<div class="wl-tile ${cls}" data-wl-tile="${esc(x.key)}" role="button" tabindex="0" title="Open the detail"><strong>${esc(x.label)}</strong><small>${esc(x.status==='covered'||x.status==='under'?x.detail:label)}</small></div>`};
 const chip=x=>`<span class="wl-chip ${x.status==='covered'?'wl-ok':'wl-bad'}" title="${esc(x.status==='covered'?'Covered':'Offer: '+x.product)}"><i aria-hidden="true"></i>${esc(x.label)}</span>`;
 const bar=(label,cover,target,mult)=>target==null?`<div class="wl-target"><span>${label} target</span><small>Add annual income in the fact-find to see the ${mult}× target</small></div>`:`<div class="wl-target"><div class="wl-row"><span>${label} · ${mult}× income</span><b>${$$(cover??0)} / ${$$(target)}</b></div><div class="wl-bar"><i style="width:${Math.min(100,(cover||0)/target*100).toFixed(1)}%"></i></div></div>`;
 return `<section class="wl-card wl-cover"><div class="wl-head"><h3>Whole-life cover</h3><div class="wl-ringbox">${ring(map.withUs,map.target)}<div><strong>${map.withUs} with you</strong><small>${map.total>map.withUs?`${map.total-map.withUs} sold by others`:'policies in force'}</small></div></div></div>
 <p class="wl-label">PROTECT</p><div class="wl-tiles">${map.core.map(tile).join('')}</div>
 <p class="wl-label">LIFESTYLE · FROM THEIR TAGS</p>${map.lifestyle.length?`<div class="wl-chips">${map.lifestyle.map(chip).join('')}</div>`:'<p class="fine">Tag them as a driver, helper employer, pet owner, homeowner, traveller or business owner to see lifestyle covers.</p>'}
 <p class="wl-label">TARGETS</p>${bar('Death',snapshot.deathCover,snapshot.deathTarget,rules.deathMultiplier)}${bar('Critical illness',snapshot.ciCover,snapshot.ciTarget,rules.ciMultiplier)}
 <div class="wl-row wl-budget"><span>Budget at ${rules.guidelinePercent}% of gross</span><b>${budget==null?'Add income':$$(budget)+'/mo'}</b></div>${pct!=null?`<div class="wl-row"><span>Paying now</span><b>${pct.toFixed(0)}% of income</b></div>`:''}
 <p class="fine">Rule of 72: at ${esc(s.inflationPercent)}% inflation, costs double every ${ruleOf72(Number(s.inflationPercent))?.toFixed(0)??'—'} years. Change the multipliers in the fact-find to push the target higher.</p></section>`;
}

function retirementHTML(m){
 const {need,s,age}=m;
 const chips=`<div class="wl-chips small"><span>Retire ${esc(s.retirementAge)}</span><span>Live to ${esc(s.lifeExpectancy)}</span><span>${s.desiredMonthlyToday?$$(s.desiredMonthlyToday)+'/mo today':'Income not set'}</span><span>Inflation ${esc(s.inflationPercent)}%</span><span>Growth ${esc(s.ownGrowthPercent)}%</span></div>`;
 if(age==null)return `<section class="wl-card"><h3>Retirement gap</h3><p class="fine">Add the client's birthday to plan retirement.</p></section>`;
 if(!need)return `<section class="wl-card"><h3>Retirement gap</h3>${chips}<p class="fine">Set their dream monthly income (in today's money) in Plan settings below.</p></section>`;
 return `<section class="wl-card"><div class="wl-head"><h3>Retirement gap</h3><b class="${need.gap>0?'wl-badtext':'wl-oktext'}">${need.gap>0?'Gap '+big(need.gap):'No gap'}</b></div>${chips}
 <div class="wl-bar wl-stack" role="img" aria-label="CPF LIFE ${need.cpfPercent.toFixed(0)}%, own savings ${need.ownPercent.toFixed(0)}%"><i style="width:${need.cpfPercent.toFixed(1)}%"></i><i class="b" style="width:${Math.min(100-need.cpfPercent,need.ownPercent).toFixed(1)}%"></i></div>
 <div class="wl-row"><span><i class="wl-key"></i>CPF LIFE ${$$(need.cpfMonthly)}/mo <i class="wl-key b"></i>Own savings</span><span>${need.coveredPercent.toFixed(0)}% covered</span></div>
 <div class="wl-facts"><div><small>Monthly need at ${esc(s.retirementAge)}</small><b>${$$(need.monthlyAtRetirement)}</b></div><div><small>Lump sum needed</small><b>${big(need.lumpSum)}</b></div><div><small>Own savings at ${esc(s.retirementAge)}</small><b>${big(need.ownAtRetirement)}</b></div><div><small>Savings run out</small><b class="${need.runOutAge&&need.runOutAge<s.lifeExpectancy?'wl-badtext':''}">${need.runOutAge?'age '+need.runOutAge:'Never'}</b></div><div><small>Left for family at ${esc(s.lifeExpectancy)}</small><b>${big(need.leftAtLifeExpectancy)}</b></div><div><small>Need doubles in</small><b>${need.doublesIn?need.doublesIn.toFixed(0)+' yrs':'—'}</b></div></div></section>`;
}

function cpfHTML(m){
 const {cpf,cpfBase,s,age}=m;
 if(age==null)return '';
 const rates=[...new Set([0,2.5,4,Number(s.cpfGrowthPercent)])].sort((a,b)=>a-b),rows=cpfGrowthTable(cpfBase,rates);
 const balance=(Number(cpfBase.sa)||0)+(Number(cpfBase.ra)||0)+(cpfBase.includeOa?Number(cpfBase.oa)||0:0);
 if(!balance&&!Number(s.cpfAnnualContribution))return `<section class="wl-card"><h3>CPF retirement sums</h3><p class="fine">Add their CPF SA/RA balances in the fact-find (or a yearly CPF amount in Plan settings) to see when they reach BRS, FRS and ERS.</p></section>`;
 return `<section class="wl-card"><div class="wl-head"><h3>CPF retirement sums</h3><small class="fine">${cpf?.sums.official?'CPF published':'Future sums grown '+esc(s.sumGrowthPercent)+'%/yr'}</small></div>
 <div class="wl-row"><span>${cpfBase.includeOa?'OA + SA + RA':'SA + RA'} now</span><b>${$$(balance)}</b></div><div class="wl-row"><span>BRS · FRS · ERS at 55</span><b>${big(cpf?.sums.brs)} · ${big(cpf?.sums.frs)} · ${big(cpf?.sums.ers)}</b></div>
 <div class="wl-table" role="table"><div role="row" class="wl-th"><span role="columnheader">Growth</span><span role="columnheader">BRS</span><span role="columnheader">FRS</span><span role="columnheader">ERS</span><span role="columnheader">At 65</span><span role="columnheader">CPF LIFE</span></div>${rows.map(r=>`<div role="row" class="${r.growthPercent===Number(s.cpfGrowthPercent)?'wl-pick':''}"><span role="cell">${r.growthPercent}%</span><span role="cell">${ageTxt(r.reach.brs)}</span><span role="cell">${ageTxt(r.reach.frs)}</span><span role="cell">${ageTxt(r.reach.ers)}</span><span role="cell">${big(r.at65)}</span><span role="cell">${$$(r.payoutAt65)}/mo</span></div>`).join('')}</div>
 <p class="fine">Amounts at 55 and 65 are in future dollars. CPF LIFE is an estimate from CPF's 2026 reference payouts${s.cpfMonthlyOverride!==''&&s.cpfMonthlyOverride!=null?`; the plan uses your entered ${$$(s.cpfMonthlyOverride)}/mo`:''}. Check the CPF Payout Estimator before showing a client. ${Number(s.cpfAnnualContribution)?`Adds ${$$(s.cpfAnnualContribution)} a year until 65.`:'No yearly contribution entered.'}</p></section>`;
}

function routesHTML(m){
 const {routes,need}=m,groups=Object.keys(GAP_LABEL).filter(g=>routes.some(r=>r.gap===g));
 const table=g=>{const list=routes.filter(r=>r.gap===g);return `<p class="wl-label">${esc(GAP_LABEL[g]).toUpperCase()}</p><div class="wl-compare" style="--cols:${list.length}"><span></span>${list.map(r=>`<b>${esc(r.product)}</b>`).join('')}
  <span>Premium / mo</span>${list.map(r=>`<span>${$$(r.monthlyPremium)}</span>`).join('')}<span>Total premium</span>${list.map(r=>`<span>${big(r.totalPremium)}</span>`).join('')}
  ${g==='retirement'||list.some(r=>r.incomeMonthly)?`<span>Income / mo</span>${list.map(r=>`<span>${r.incomeMonthly?$$(r.incomeMonthly)+(r.incomeStartAge?' from '+r.incomeStartAge:''):'—'}</span>`).join('')}<span>Total income</span>${list.map(r=>`<span>${r.totalIncome?big(r.totalIncome):'—'}</span>`).join('')}<span>Pays back</span>${list.map(r=>`<span>${r.multiple?r.multiple.toFixed(1)+'×':'—'}</span>`).join('')}`:''}
  ${list.some(r=>r.coverAmount)?`<span>Cover</span>${list.map(r=>`<span>${r.coverAmount?big(r.coverAmount):'—'}</span>`).join('')}`:''}
  ${g==='retirement'&&need?`<span>Gap closed</span>${list.map(r=>`<span class="wl-strong">${r.gapClosedPercent!=null?r.gapClosedPercent.toFixed(0)+'%':'—'}</span>`).join('')}`:''}
  <span>Status</span>${list.map(r=>`<span><em class="wl-status s-${r.status}">${ROUTE_LABEL[r.status]}</em></span>`).join('')}
  <span></span>${list.map(r=>`<span class="wl-actions">${r.status!=='pitched'&&r.status!=='chosen'?`<button type="button" class="quiet" data-wl-route="${esc(r.id)}" data-wl-status="pitched">Pitch</button>`:''}${r.status!=='chosen'?`<button type="button" class="quiet" data-wl-route="${esc(r.id)}" data-wl-status="chosen">Chosen</button>`:''}<button type="button" class="quiet" data-wl-edit-route="${esc(r.id)}">Edit</button></span>`).join('')}</div>`};
 const suggest=m.map.core.filter(x=>x.status!=='covered'&&x.status!=='later'&&SUGGESTED_ROUTES[x.key]).map(x=>x.key);
 return `<section class="wl-card wl-routes"><div class="wl-head"><h3>Product routes</h3><small class="fine">You choose · figures from the benefit illustration</small></div>
 ${groups.length?groups.map(table).join(''):'<p class="fine">No routes yet. Add the options you are weighing and G.T.R. lines them up side by side.</p>'}
 ${suggest.length?`<div class="wl-chips small">${suggest.flatMap(g=>SUGGESTED_ROUTES[g].filter(p=>!routes.some(r=>r.product===p)).map(p=>`<button type="button" class="wl-suggest" data-wl-add-route="${esc(g)}" data-wl-product="${esc(p)}">+ ${esc(p)}</button>`)).join('')}</div>`:''}
 <details class="wl-form" id="wlRouteForm"><summary>Add a route</summary>${routeForm({})}</details></section>`;
}
function routeForm(r){
 const f=(k,l,t='number',extra='')=>`<label>${l}<input name="${k}" type="${t}" ${t==='number'?'step="any" min="0" inputmode="decimal"':''} value="${esc(r[k]??'')}" ${extra}></label>`;
 return `<form class="form-grid" data-wl-route-form="${esc(r.id||'')}"><label>Gap<select name="gap">${Object.entries(GAP_LABEL).map(([k,l])=>`<option value="${k}" ${r.gap===k?'selected':''}>${l}</option>`).join('')}</select></label>${f('product','Product','text','required')}${f('monthlyPremium','Premium / month (S$)')}${f('premiumYears','Premium years')}${f('incomeMonthly','Income / month (S$)')}${f('incomeStartAge','Income from age')}${f('incomeYears','Income years (blank = to life expectancy)')}${f('coverAmount','Cover amount (S$)')}<label class="full">Note<input name="note" value="${esc(r.note||'')}"></label><label>Status<select name="status">${Object.entries(ROUTE_LABEL).map(([k,l])=>`<option value="${k}" ${r.status===k?'selected':''}>${l}</option>`).join('')}</select></label><div class="form-actions full"><button class="primary" type="submit">Save route</button>${r.id?`<button class="secondary" type="button" data-wl-del-route="${esc(r.id)}">Remove</button>`:''}</div></form>`;
}

function strategyHTML(m){
 const {strategy,s,age}=m,start=age??30,end=Math.max(Number(s.lifeExpectancy)||90,start+1),pos=a=>Math.min(100,Math.max(0,(a-start)/(end-start)*100));
 const marks=[...strategy.saved.map(x=>({...x,saved:true})),...strategy.suggestions];
 return `<section class="wl-card"><div class="wl-head"><h3>Strategy switches</h3><small class="fine">${strategy.due.length?`<b class="wl-badtext">${strategy.due.length} due within a year</b>`:'On their life timeline'}</small></div>
 <div class="wl-timeline" aria-hidden="true"><div class="wl-line"></div><span class="wl-pin now" style="left:0">Now ${age??''}</span><span class="wl-pin" style="left:${pos(Number(s.retirementAge))}%">Retire ${esc(s.retirementAge)}</span><span class="wl-pin" style="left:100%">${end}</span>${marks.map(x=>`<i class="wl-dot ${x.saved?'':'sug'}" style="left:${pos(x.age)}%" title="${esc(x.age+': '+x.label)}"></i>`).join('')}</div>
 <ul class="wl-list">${strategy.saved.map(x=>`<li><b>${esc(x.age)}</b><span><strong>${esc((STRATEGY_TYPES.find(([k])=>k===x.type)||[])[1])}: ${esc(x.label)}</strong>${x.note?`<small>${esc(x.note)}</small>`:''}</span><button type="button" class="quiet" data-wl-del-strategy="${esc(x.id)}" aria-label="Remove switch at ${esc(x.age)}">Remove</button></li>`).join('')}${strategy.suggestions.map((x,i)=>`<li class="sug"><b>${x.age}?</b><span><strong>G.T.R. suggests: ${esc(x.label)}</strong><small>${esc(x.note)}</small></span><button type="button" class="quiet" data-wl-use-suggestion="${i}">Add</button></li>`).join('')}</ul>
 ${!strategy.saved.length&&!strategy.suggestions.length?'<p class="fine">No switches yet, e.g. term to 65 then IUL at 55, or stop GLA at a set age.</p>':''}
 <details class="wl-form" id="wlStrategyForm"><summary>Add a switch</summary><form class="form-grid" data-wl-strategy-form><label>Type<select name="type">${STRATEGY_TYPES.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></label><label>At age<input name="age" type="number" min="0" max="120" step="1" inputmode="numeric" required></label><label class="full">What happens<input name="label" required placeholder="Stop GLA, mortality charges rising"></label><label class="full">Note<input name="note"></label><div class="form-actions full"><button class="primary" type="submit">Save switch</button></div></form></details></section>`;
}

function settingsHTML(m){
 const s=m.s,f=(k,l,extra='')=>`<label>${l}<input name="${k}" type="number" step="any" inputmode="decimal" value="${esc(s[k]??'')}" ${extra}></label>`;
 return `<details class="wl-card wl-settings" id="wlSettings"><summary>Plan settings · inflation ${esc(s.inflationPercent)}%, growth ${esc(s.ownGrowthPercent)}%, retire ${esc(s.retirementAge)}</summary><form class="form-grid" data-wl-settings>
 ${f('desiredMonthlyToday','Dream income / month, today’s S$','min="0"')}${f('retirementAge','Retire at age','min="18" max="110" step="1"')}${f('lifeExpectancy','Live to age','min="19" max="120" step="1"')}
 <label>Inflation %<span class="wl-quick"><input name="inflationPercent" type="number" step="any" min="0" max="15" value="${esc(s.inflationPercent)}"><button type="button" class="quiet" data-wl-infl="3">3%</button><button type="button" class="quiet" data-wl-infl="5">5%</button></span></label>
 ${f('ownAssets','Own savings for retirement now (S$)','min="0"')}${f('ownAnnualAdd','Adds each year (S$)','min="0"')}${f('ownGrowthPercent','Own investment growth %','min="-20" max="20"')}
 ${f('cpfGrowthPercent','CPF growth %','min="0" max="10"')}${f('cpfAnnualContribution','CPF to SA/RA each year (S$)','min="0"')}${f('cpfMonthlyOverride','CPF LIFE / month from estimator (optional)','min="0"')}${f('sumGrowthPercent','Future BRS growth %/yr','min="0" max="10"')}
 <label class="contact-check full"><input type="checkbox" name="includeOa" ${s.includeOa?'checked':''}>Count OA towards retirement sums</label>
 <div class="form-actions full"><button class="primary" type="submit">Save plan settings</button><span class="fine" role="status" id="wlMsg"></span></div></form></details>`;
}

export function mountWholeLifePanel(host,{person,records,onSave,onStatus=()=>{}}){
 const m=wholeLifeModel(person,records),wrap=document.createElement('div');wrap.className='wl-panel';wrap.dataset.wholeLife='';
 wrap.innerHTML=`<div class="wl-top"><div><h2>Whole-life plan</h2><p class="fine">Their life, cover and goals in one place. G.T.R. suggests; you decide.</p></div><button type="button" class="primary" data-wl-report>Whole-life report</button></div>
 <div class="wl-grid"><div class="wl-col">${coverHTML(m)}${strategyHTML(m)}</div><div class="wl-col">${retirementHTML(m)}${cpfHTML(m)}${routesHTML(m)}</div></div>${settingsHTML(m)}`;
 host.prepend(wrap);
 // client-tidy moves these cards into Overview sections and the Financial plan tab, so click-time lookups
 // search the whole page when the element has left this wrapper (ids here are unique).
 const find=sel=>wrap.querySelector(sel)||document.querySelector(sel);
 const wl=()=>({...(person.wholeLife||{})});
 const commit=async(patch,msg)=>{try{await onSave({...person,...patch});onStatus(msg)}catch(error){onStatus(error.message,true)}};
 const setRoutes=(routes,msg)=>commit({wholeLife:{...wl(),routes}},msg);
 wrap.querySelector('[data-wl-report]').onclick=()=>{
  // Owner, 20 Nov 2026: the report holds every section; tick which ones go in and write a note. Choices are saved
  // on the client (reportHidden, reportNote) when the window closes.
  const r=lifeReportModel(person,records,m),hidden=new Set(r.hidden);let note=r.note;
  const dialog=document.createElement('dialog');dialog.className='wl-dialog wl-report-dialog';dialog.innerHTML=`<div class="form-actions"><strong>Whole-life report · ${esc(person.name)}</strong><button type="button" class="primary" data-print>${IPAD_APP?'Save PDF':'Print / save PDF'}</button><button type="button" class="secondary" data-close>Close</button></div>
   <div class="wl-report-body"><aside class="wl-report-pick"><p class="wl-label">IN THIS REPORT</p>${REPORT_SECTIONS.map(([k,l])=>`<label class="contact-check"><input type="checkbox" data-sec-pick="${k}" ${hidden.has(k)?'':'checked'}>${esc(l)}</label>`).join('')}
   <label class="wl-report-note">Adviser's note<textarea rows="5" maxlength="2000" data-report-note placeholder="e.g. why we recommend these plans, what we agreed">${esc(note)}</textarea></label></aside><iframe title="Whole-life report preview"></iframe></div>`;
  document.body.append(dialog);const frame=dialog.querySelector('iframe');frame.srcdoc=lifeReportHTML(r);
  const doc=()=>frame.contentDocument;
  const apply=()=>{const d=doc();if(!d)return;for(const box of dialog.querySelectorAll('[data-sec-pick]')){const k=box.dataset.secPick,els=[...d.querySelectorAll(`[data-sec="${k}"]`)];
   box.disabled=k!=='note'&&!els.length;box.parentElement.classList.toggle('muted',box.disabled);box.parentElement.title=box.disabled?'Nothing to show for this client yet':'';
   els.forEach(el=>{el.hidden=!box.checked||(k==='note'&&!note.trim())})}
   const p=d.querySelector('[data-note]');if(p)p.textContent=note};
  frame.addEventListener('load',apply);
  dialog.querySelectorAll('[data-sec-pick]').forEach(box=>box.onchange=()=>{box.checked?hidden.delete(box.dataset.secPick):hidden.add(box.dataset.secPick);apply()});
  dialog.querySelector('[data-report-note]').oninput=e=>{note=e.target.value;apply()};
  dialog.querySelector('[data-print]').onclick=e=>IPAD_APP?savePdfFromButton(e.currentTarget,'<!doctype html>'+doc().documentElement.outerHTML,'Whole-life report - '+person.name):frame.contentWindow.print();dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{dialog.remove();const list=[...hidden];if(note!==r.note||list.join()!==r.hidden.join())commit({reportHidden:list,reportNote:note.slice(0,2000)},'Report choices saved.')});dialog.showModal();
 };
 wrap.querySelectorAll('[data-wl-infl]').forEach(b=>b.onclick=()=>{find('[data-wl-settings] [name=inflationPercent]').value=b.dataset.wlInfl});
 wrap.querySelector('[data-wl-settings]').onsubmit=event=>{
  event.preventDefault();const d=Object.fromEntries(new FormData(event.target)),n=k=>d[k]===''?'':Number(d[k]);
  const ret=Number(d.retirementAge)||WHOLE_LIFE_DEFAULTS.retirementAge,life=Number(d.lifeExpectancy)||WHOLE_LIFE_DEFAULTS.lifeExpectancy;
  if(life<=ret){find('#wlMsg').textContent='Live-to age must be after the retirement age.';return}
  const plan={...(person.retirementPlan||{}),retirementAge:ret,planningAge:life,desiredMonthlyIncome:n('desiredMonthlyToday'),currentRetirementAssets:n('ownAssets')||0,annualAdditions:n('ownAnnualAdd')||0,annualGrowthPercent:n('ownGrowthPercent')===''?WHOLE_LIFE_DEFAULTS.ownGrowthPercent:n('ownGrowthPercent'),cpfLifeMonthlyPayout:n('cpfMonthlyOverride'),...(m.age!=null?{currentAge:m.age}:{})};
  commit({retirementPlan:plan,wholeLife:{...wl(),inflationPercent:n('inflationPercent')===''?3:n('inflationPercent'),cpfGrowthPercent:n('cpfGrowthPercent')===''?4:n('cpfGrowthPercent'),sumGrowthPercent:n('sumGrowthPercent')===''?3.5:n('sumGrowthPercent'),cpfAnnualContribution:n('cpfAnnualContribution'),includeOa:d.includeOa==='on'}},'Plan settings saved.');
 };
 const routeSubmit=form=>form.onsubmit=event=>{
  event.preventDefault();const d=Object.fromEntries(new FormData(form)),id=form.dataset.wlRouteForm;
  try{const old=(person.wholeLife?.routes||[]).find(r=>r.id===id)||{},route=validateRoute({...old,...d,id:id||undefined,updatedAt:new Date().toISOString()});
   const routes=(person.wholeLife?.routes||[]).filter(r=>r.id!==route.id);setRoutes([...routes,route],'Route saved.')}catch(error){onStatus(error.message,true)}
 };
 wrap.querySelectorAll('[data-wl-route-form]').forEach(routeSubmit);
 wrap.querySelectorAll('[data-wl-add-route]').forEach(b=>b.onclick=()=>{const det=find('#wlRouteForm');det.open=true;det.querySelector('[name=gap]').value=b.dataset.wlAddRoute;det.querySelector('[name=product]').value=b.dataset.wlProduct;det.querySelector('[name=monthlyPremium]').focus()});
 wrap.querySelectorAll('[data-wl-route]').forEach(b=>b.onclick=()=>{const routes=(person.wholeLife?.routes||[]).map(r=>r.id===b.dataset.wlRoute?{...r,status:b.dataset.wlStatus,updatedAt:new Date().toISOString()}:r);setRoutes(routes,b.dataset.wlStatus==='chosen'?'Marked as the client’s chosen path.':'Set to pitch at the next review.')});
 wrap.querySelectorAll('[data-wl-edit-route]').forEach(b=>b.onclick=()=>{const r=(person.wholeLife?.routes||[]).find(x=>x.id===b.dataset.wlEditRoute);const det=find('#wlRouteForm');det.open=true;det.querySelector('summary').textContent='Edit route';det.querySelector('form').outerHTML=routeForm(r);const form=det.querySelector('form');routeSubmit(form);form.querySelector('[data-wl-del-route]')?.addEventListener('click',()=>setRoutes((person.wholeLife?.routes||[]).filter(x=>x.id!==r.id),'Route removed.'));form.querySelector('[name=product]').focus()});
 const strategies=()=>person.wholeLife?.strategies||[];
 wrap.querySelector('[data-wl-strategy-form]').onsubmit=event=>{event.preventDefault();try{const s=validateStrategy(Object.fromEntries(new FormData(event.target)));commit({wholeLife:{...wl(),strategies:[...strategies(),s]}},'Switch saved.')}catch(error){onStatus(error.message,true)}};
 wrap.querySelectorAll('[data-wl-use-suggestion]').forEach(b=>b.onclick=()=>{const x=m.strategy.suggestions[Number(b.dataset.wlUseSuggestion)],det=find('#wlStrategyForm'),f=det.querySelector('form');det.open=true;f.type.value=x.type;f.age.value=x.age;f.label.value=x.label;f.note.value='';f.age.focus();f.age.select()});
 wrap.querySelectorAll('[data-wl-del-strategy]').forEach(b=>b.onclick=()=>commit({wholeLife:{...wl(),strategies:strategies().filter(s=>s.id!==b.dataset.wlDelStrategy)}},'Switch removed.'));
 return wrap;
}

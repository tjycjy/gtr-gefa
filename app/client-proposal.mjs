// Proposals inside the Insurance portfolio (owner, 19 Nov 2026): under each need (Death / TPD, Critical illness, …,
// Savings, Investment, Legacy) and in General insurance, the adviser adds the plans he wants to propose: several choices
// per need, each marked "Proposed · not in force" until bought. He adds every product; nothing is suggested into the list.
// Typing offers GE plan names for that need as suggestions only; any name can be saved. Stored in person.proposals.
import {GI_TYPES,insurerPlans} from './gi-compare.mjs';

export const PROPOSAL_STATUS=[['to_pitch','To pitch'],['pitched','Pitched'],['bought','Bought'],['declined','Not interested']];
// Plan types (Plan comparison keys) that belong to each portfolio need, for typing suggestions and filing old proposals.
export const NEED_TYPES={death:['term','wholelife'],ci:['ci'],eci:['ci'],accident:['accident'],hospital:['shield'],ltc:['careshield','income'],
 savings:['endowment','retirement'],investment:['investment'],legacy:['iul','wholelife'],
 gi:Object.entries(GI_TYPES).filter(([,t])=>t.group!=='life').map(([k])=>k)};

// GE plan names (base name before " · ") with their plan type key.
let catalogue=null;
export function productCatalogue(){
 if(catalogue)return catalogue;
 const out=new Map();
 for(const [type,t] of Object.entries(GI_TYPES)){
  const insurer=t.group==='life'?'GELife':'GEG';
  for(const plan of Object.keys(insurerPlans(type,insurer))){
   const base=t.group==='life'?plan.split(' · ')[0]:`${t.label} · ${plan.split(' · ')[0]}`;
   if(!out.has(base))out.set(base,{type,label:t.label});
  }
 }
 return catalogue=out;
}
export const productType=name=>productCatalogue().get(String(name||'').trim())?.label||'';
export const suggestionsFor=need=>[...productCatalogue()].filter(([,v])=>(NEED_TYPES[need]||[]).includes(v.type)).map(([n])=>n);
// Which need a proposal belongs to: its own field, else the plan type of a known GE plan name.
export function needOf(p){
 if(p?.need)return p.need;
 const type=productCatalogue().get(String(p?.product||'').trim())?.type;
 return type?Object.keys(NEED_TYPES).find(k=>NEED_TYPES[k].includes(type))||'other':'other';
}

const num=v=>{const n=Number(String(v??'').replace(/S\$|,|\s/g,''));return String(v??'').trim()!==''&&Number.isFinite(n)&&n>=0?n:null};
// Riders on a proposed plan (e.g. GLA4 / a term plan / an ILP with a CI and an early-CI rider) also cover those needs.
export const RIDER_NEEDS=[['ci','Critical illness'],['eci','Early critical illness']];
const RIDER_HOSTS=new Set(['death','legacy','investment','savings']);
export function validateProposal(input){
 const product=String(input?.product||'').trim();
 if(!product)throw Error('Type the plan you want to propose.');
 const status=PROPOSAL_STATUS.some(([k])=>k===input.status)?input.status:'to_pitch';
 const riders=[...new Set([].concat(input.riders||[]).filter(r=>RIDER_NEEDS.some(([k])=>k===r)))];
 return {id:String(input.id||crypto.randomUUID()),need:String(input.need||'').slice(0,40)||undefined,product:product.slice(0,120),sumAssured:num(input.sumAssured),premium:num(input.premium),
  note:String(input.note||'').trim().slice(0,300),status,riders:riders.length?riders:undefined,
  replaces:String(input.replaces||'').slice(0,80)||undefined,replacesName:input.replaces?String(input.replacesName||'').slice(0,120)||undefined:undefined,
  addedAt:input.addedAt||new Date().toISOString().slice(0,10)};
}
export const proposalList=person=>(Array.isArray(person?.proposals)?person.proposals:[]).filter(p=>p&&p.product);
const OPEN=p=>p.status==='to_pitch'||p.status==='pitched';
// Proposals that reach a need through a rider (shown there as "via rider", counted as proposed).
export const viaRider=(list,need)=>list.filter(p=>(p.riders||[]).includes(need)&&needOf(p)!==need);

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>n==null?'':'S$'+Number(n).toLocaleString('en-SG',{maximumFractionDigits:2})+' / yr';
const cover=n=>'S$'+Number(n).toLocaleString('en-SG',{maximumFractionDigits:2})+' cover';
const riderText=p=>(p.riders||[]).map(r=>RIDER_NEEDS.find(([k])=>k===r)?.[1]).filter(Boolean).join(' + ');
const statusSelect=p=>`<select data-pp-status="${esc(p.id)}" aria-label="Status of ${esc(p.product)}">${PROPOSAL_STATUS.map(([k,l])=>`<option value="${k}" ${p.status===k?'selected':''}>${l}</option>`).join('')}</select>`;
const badge=p=>p.status==='bought'?'Bought · add it as a policy':p.status==='declined'?'Not interested':'Proposed · not in force';
const rowHTML=p=>`<li class="pp-row pp-${esc(p.status)}"><div class="pp-main"><span class="pp-badge">${badge(p)}</span><strong>${esc(p.product)}</strong>${p.riders?.length?`<span class="pp-chip">+ ${esc(riderText(p))} rider</span>`:''}</div>
 <div class="pp-detail">${p.sumAssured!=null?`<b>${esc(cover(p.sumAssured))}</b>`:''}${p.premium!=null?`<b>${esc(money(p.premium))}</b>`:''}${p.replaces?`<small class="pp-replaces">Replaces: ${esc(p.replacesName||'an existing policy')}</small>`:''}${p.note?`<small>${esc(p.note)}</small>`:''}</div>
 <div class="pp-actions">${statusSelect(p)}<button type="button" class="quiet small" data-pp-edit="${esc(p.id)}">Edit</button></div></li>`;
const viaHTML=(p,title)=>`<li class="pp-row pp-via pp-${esc(p.status)}"><div class="pp-main"><span class="pp-badge">${p.status==='bought'?'Bought':'Proposed'} · via rider</span><strong>${esc(p.product)}</strong></div>
 <div class="pp-detail"><small>${esc(riderText(p))} rider on this plan · proposed under ${esc(title)}</small></div><div></div></li>`;
const formHTML=(need,p={},existing=[])=>`<form class="form-grid pp-form" data-pp-form="${esc(p.id||'')}"><label class="full">Plan to propose<input name="product" list="ppList-${esc(need)}" required maxlength="120" value="${esc(p.product||'')}" placeholder="Type a plan"></label>
 <label>Sum assured (S$, optional)<input name="sumAssured" inputmode="decimal" value="${esc(p.sumAssured??'')}" placeholder="e.g. 300,000"></label><label>Premium / year (S$, optional)<input name="premium" inputmode="decimal" value="${esc(p.premium??'')}"></label><label>Status<select name="status">${PROPOSAL_STATUS.map(([k,l])=>`<option value="${k}" ${(p.status||'to_pitch')===k?'selected':''}>${l}</option>`).join('')}</select></label>
 ${RIDER_HOSTS.has(need)?`<fieldset class="full pp-riders"><legend>Riders on this plan (optional)</legend>${RIDER_NEEDS.map(([k,l])=>`<label class="contact-check"><input type="checkbox" name="riders" value="${k}" ${(p.riders||[]).includes(k)?'checked':''}>${l} rider</label>`).join('')}</fieldset>`:''}
 ${existing.length?`<label class="full">Replaces an existing policy (optional)<select name="replaces"><option value="">No, an extra plan</option>${existing.map(x=>`<option value="${esc(x.id)}" ${p.replaces===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`:''}
 <label class="full">Note (optional)<input name="note" maxlength="300" value="${esc(p.note||'')}" placeholder="e.g. option B if the budget is tight"></label>
 <div class="form-actions full"><button type="submit" class="primary">${p.id?'Save':'Add proposal'}</button><button type="button" class="quiet" data-pp-cancel>Cancel</button>${p.id?`<button type="button" class="quiet danger" data-pp-remove="${esc(p.id)}">Remove</button>`:''}</div></form>`;
// "+ Add existing policy": the normal Add Policy form with this need's category and "sold by another adviser" set.
const NEED_CATEGORY={death:'death',ci:'ci',eci:'eci',accident:'accident',hospital:'hospital',ltc:'long_term_care',savings:'savings',investment:'investment',legacy:'death'};

// Fills every [data-need] box's .pf-proposals slot. Proposals whose need has no box show in an "Other proposals" box.
export function mountNeedProposals(root,{person,onSave,onStatus=()=>{}}){
 const portfolio=root.querySelector('#insurancePortfolio .pf-needs');if(!portfolio)return;
 const list=proposalList(person);
 const save=async(proposals,msg)=>{try{await onSave({...person,proposals});onStatus(msg)}catch(error){onStatus(error.message,true)}};
 const boxes=new Map([...root.querySelectorAll('[data-need]')].filter(b=>b.querySelector(':scope > .pf-proposals')).map(b=>[b.dataset.need,b]));
 if(list.some(p=>!boxes.has(needOf(p)))){const other=document.createElement('article');other.className='card coverage-policy-card pf-need';other.dataset.need='other';
  other.innerHTML='<div class="coverage-policy-heading"><span class="module-icon" aria-hidden="true">+</span><div><h4>Other proposals</h4><small>Not filed under a need yet: Edit to keep, or remove</small></div></div><div class="pf-proposals"></div>';portfolio.append(other);boxes.set('other',other)}
 const titleOf=need=>boxes.get(need)?.querySelector('h4')?.textContent.trim()||need;
 for(const [need,box] of boxes){
  const mine=list.filter(p=>(boxes.has(needOf(p))?needOf(p):'other')===need),via=viaRider(list,need),slot=box.querySelector(':scope > .pf-proposals');
  const existing=[...box.querySelectorAll('.pf-rows > .policy-row')].map(r=>({id:r.querySelector('[data-policy-view]')?.dataset.policyView,name:r.querySelector('strong')?.textContent.trim()})).filter(x=>x.id);
  const open=mine.filter(OPEN).length+via.filter(OPEN).length;
  slot.innerHTML=`${mine.length||via.length?`<ul class="pp-list">${mine.map(rowHTML).join('')}${via.map(p=>viaHTML(p,titleOf(needOf(p)))).join('')}</ul>`:''}<div data-pp-slot></div>
   ${need==='other'?'':`<div class="pp-buttons"><button type="button" class="quiet small pp-add" data-pp-add>+ Propose a plan</button><button type="button" class="quiet small pp-add" data-pp-existing>+ Add existing policy</button></div>`}
   <datalist id="ppList-${esc(need)}">${suggestionsFor(need).map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist>`;
  if(open){box.classList.add('pf-has-proposal');const head=box.querySelector('.coverage-policy-heading > div');if(head&&!head.querySelector('.pp-count'))head.insertAdjacentHTML('beforeend',`<span class="pp-count">${open} proposed · not in force</span>`)}
  // The policy a proposal would replace says so on its own row.
  for(const p of mine.filter(x=>x.replaces&&OPEN(x))){const row=box.querySelector(`[data-policy-view="${CSS.escape(p.replaces)}"]`)?.closest('.policy-row');
   if(row){const tag=document.createElement('small');tag.className='pp-replace-tag';tag.textContent=`Proposed replacement: ${p.product}`;(row.firstElementChild||row).append(tag)}}
  const form=slot.querySelector('[data-pp-slot]');
  const openForm=(p={})=>{form.innerHTML=formHTML(need,p,existing);const f=form.querySelector('form');f.querySelector('[name=product]').focus();
   f.onsubmit=event=>{event.preventDefault();try{const data=Object.fromEntries(new FormData(f));data.riders=[...f.querySelectorAll('[name=riders]:checked')].map(c=>c.value);
     data.replacesName=existing.find(x=>x.id===data.replaces)?.name;
     const item=validateProposal({...p,need:need==='other'?p.need:need,...data});save([...list.filter(x=>x.id!==item.id),item],p.id?'Proposal updated.':'Proposal added.')}catch(error){onStatus(error.message,true)}};
   f.querySelector('[data-pp-cancel]').onclick=()=>{form.innerHTML=''};
   f.querySelector('[data-pp-remove]')?.addEventListener('click',()=>save(list.filter(x=>x.id!==p.id),'Proposal removed.'));
  };
  slot.querySelector('[data-pp-add]')?.addEventListener('click',()=>openForm());
  slot.querySelector('[data-pp-existing]')?.addEventListener('click',()=>{
   root.querySelector('#addPolicy')?.click();const pf=root.querySelector('#policyForm');if(!pf)return;
   const set=(name,value)=>{const el=pf.querySelector(`[name=${name}]`);if(el&&value&&[...el.options].some(o=>o.value===value)){el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}))}};
   set('category',NEED_CATEGORY[need]);set('soldBy','other');
   pf.scrollIntoView({behavior:'smooth',block:'start'});pf.querySelector('[name=insurer],[name=productName]')?.focus({preventScroll:true});
  });
  slot.querySelectorAll('[data-pp-edit]').forEach(b=>b.onclick=()=>openForm(list.find(x=>x.id===b.dataset.ppEdit)));
  slot.querySelectorAll('[data-pp-status]').forEach(sel=>sel.onchange=()=>save(list.map(x=>x.id===sel.dataset.ppStatus?{...x,status:sel.value}:x),`Marked ${PROPOSAL_STATUS.find(([k])=>k===sel.value)[1].toLowerCase()}.`));
 }
}

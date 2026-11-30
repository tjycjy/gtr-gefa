// Client Overview cards under the Whole-life plan (17 Nov 2026): "Ask next time", Goals and Things to insure.
// Logic lives in life-details.mjs; every save writes the real field through onSave.
import {ITEM_TYPES,INSURED_OPTIONS,GOAL_TYPES,LIFESTYLE_GOALS,validateItem,lifeItems,insuranceStatus,validateGoal,goalList,unanswered,applyAnswer} from './life-details.mjs';
import {clientProfile} from './client-insights.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $$=n=>n==null||!Number.isFinite(Number(n))?'—':'S$'+Math.round(Number(n)).toLocaleString('en-SG');
const dmy=d=>d?`${d.slice(8,10)}/${d.slice(5,7)}/${d.slice(0,4)}`:'';
const yearsSince=(d,day)=>{if(!d)return null;let n=Number(day.slice(0,4))-Number(d.slice(0,4));if(day.slice(5)<d.slice(5))n--;return n};
export const INSURED_LABEL={me:['With me','ld-ok'],other:['With another agent','ld-warn'],none:['Not insured','ld-bad'],'':['Not asked','ld-grey']};

export function childrenOf(person,records,day){
 try{return clientProfile(person,records,day).family.filter(f=>f.role==='child').map(f=>({name:f.name||'Child',age:f.age??null}))}catch{return []}
}
export function itemLine(x,day){
 const age=yearsSince(x.birthday,day);
 if(x.type==='pet')return [x.animal,x.breed,x.microchipped==='Yes'?'microchipped':x.microchipped==='No'?'not chipped':'',age!=null?`${age} yr${age===1?'':'s'} old`:'',x.birthday?`born ${dmy(x.birthday)}`:''].filter(Boolean).join(' · ');
 if(x.type==='helper')return [x.nationality,age!=null?`${age} yrs old`:'',x.startDate?`since ${dmy(x.startDate)}`:'',x.permitExpiry?`permit to ${dmy(x.permitExpiry)}`:''].filter(Boolean).join(' · ');
 if(x.type==='home')return [x.homeType,x.ownership,x.mortgage==='Yes'?'home loan':'',x.fromAssets?'from Assets':''].filter(Boolean).join(' · ');
 if(x.type==='vehicle')return [x.vehicleType,x.model,x.renewalDate?`renews ${dmy(x.renewalDate).slice(0,5)}`:'',x.ncd!=null?`NCD ${x.ncd}%`:''].filter(Boolean).join(' · ');
 if(x.type==='company')return [x.uen,x.industry,x.employeeCount!=null?`${x.employeeCount} staff`:''].filter(Boolean).join(' · ');
 return '';
}

function askControl(q){
 const i=q.input,k=esc(q.key),save=`<button type="button" class="secondary small" data-ld-answer="${k}">Save</button>`;
 if(i.kind==='date')return `<input type="date" data-ld-input="${k}" aria-label="${esc(q.ask)}">${save}`;
 if(i.kind==='number'||i.kind==='money')return `<input type="number" step="any" min="0" inputmode="decimal" ${i.kind==='number'?'data-affix="none"':''} data-ld-input="${k}" placeholder="${esc(i.hint||'')}" aria-label="${esc(q.ask)}">${save}${i.none?`<button type="button" class="quiet small" data-ld-quick="${k}" data-value="none">${esc(i.none)}</button>`:''}`;
 if(i.kind==='text')return `<input type="text" maxlength="400" data-ld-input="${k}" aria-label="${esc(q.ask)}">${save}${i.none?`<button type="button" class="quiet small" data-ld-quick="${k}" data-value="${esc(i.none)}">${esc(i.none)}</button>`:''}`;
 if(i.kind==='select')return `<select data-ld-input="${k}" aria-label="${esc(q.ask)}"><option value="">Choose…</option>${i.options.map(o=>Array.isArray(o)?o:[o,o]).map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>${save}`;
 if(i.kind==='yesno')return `<button type="button" class="secondary small" data-ld-quick="${k}" data-value="yes">Yes</button><button type="button" class="secondary small" data-ld-quick="${k}" data-value="no">No</button>`;
 if(i.kind==='item')return `<button type="button" class="secondary small" data-ld-add-item="${esc(i.type)}">Yes · add</button><button type="button" class="quiet small" data-ld-quick="${k}" data-value="no">No</button>`;
 if(i.kind==='goal')return `<button type="button" class="secondary small" data-ld-add-goal="${esc(i.type)}">Yes · add goal</button><button type="button" class="quiet small" data-ld-quick="${k}" data-value="no">No</button>`;
 return `<button type="button" class="secondary small" data-ld-edit>Fill in fact-find</button>`;
}

function askHTML(list){
 return `<section class="wl-card ld-ask"><div class="wl-head"><h3>Ask next time${list.length?` <b class="ld-count">${list.length}</b>`:''}</h3><small class="fine">${list.length?'No answer yet · also in the meeting brief':'Everything important is answered'}</small></div>
 ${list.length?`<ul class="ld-qs">${list.map((q,i)=>`<li${i>=6?' hidden data-ld-more':''}><span>${esc(q.ask)}</span><span class="ld-ctl">${askControl(q)}<button type="button" class="quiet small ld-skip" data-ld-quick="${esc(q.key)}" data-value="na" title="Not relevant for this client">Skip</button></span></li>`).join('')}</ul>${list.length>6?`<button type="button" class="quiet" data-ld-show>Show all ${list.length}</button>`:''}`:''}</section>`;
}

function goalRow(g){
 if(g.unset)return `<div class="ld-goal unset"><span class="ld-icon" aria-hidden="true">${g.icon}</span><div><strong>${esc(g.label)}</strong><small>${esc(g.why||'Not set yet')}</small></div>${g.type==='retirement'?'<button type="button" class="quiet small" data-ld-retire>Set</button>':`<button type="button" class="quiet small" data-ld-add-goal="${esc(g.type)}" data-child="${esc(g.childName||'')}">Set target</button>`}</div>`;
 const status=g.onTrack?'<b class="ld-oktext">On track</b>':g.type==='retirement'?`<b class="ld-badtext">Gap ${$$(g.gap)}</b>`:g.auto?`<b class="ld-badtext">${$$(g.gap)} to go</b>`:`<b class="ld-badtext">+${$$(g.extraMonthly)}/mo needed</b>`;
 const sub=g.type==='retirement'?`${g.percentNow.toFixed(0)}% of ${$$(g.future)} on track`:g.auto?`${g.cashKnown===false?'Cash not recorded':`${$$(g.saved)} of ${$$(g.target)}`} · 6 months of expenses`:`${$$(g.saved)} saved of ${$$(g.future)} by ${g.targetYear}${g.monthly?` · saving ${$$(g.monthly)}/mo`:''}`;
 return `<div class="ld-goal"><span class="ld-icon" aria-hidden="true">${g.icon}</span><div class="ld-goal-main"><div class="wl-row"><strong>${esc(g.label)}</strong>${status}</div><div class="ld-bar"><i class="p" style="width:${(g.percentProjected??g.percentNow).toFixed(1)}%"></i><i style="width:${g.percentNow.toFixed(1)}%"></i></div><small>${sub}</small></div>${g.id?`<button type="button" class="quiet small" data-ld-edit-goal="${esc(g.id)}" aria-label="Edit ${esc(g.label)}">Edit</button>`:g.type==='retirement'?'<button type="button" class="quiet small" data-ld-retire aria-label="Edit retirement">Edit</button>':g.type==='emergency'?'<button type="button" class="quiet small" data-ld-edit-emergency aria-label="Edit emergency fund">Edit</button>':''}</div>`;
}
function goalForm(g={}){
 const f=(k,l,extra='')=>`<label>${l}<input name="${k}" type="number" step="any" min="0" inputmode="decimal" value="${esc(g[k]??'')}" ${extra}></label>`;
 return `<form class="form-grid ld-form" data-ld-goal-form="${esc(g.id||'')}"><label>Goal<select name="type">${Object.entries(GOAL_TYPES).map(([k,v])=>`<option value="${k}" ${g.type===k?'selected':''}>${v.icon} ${esc(v.label)}</option>`).join('')}</select></label>
 <label>Name<input name="label" maxlength="60" value="${esc(g.label||'')}" placeholder="e.g. Japan trip, Tesla, uni in Australia"></label>${f('target',"Amount in today's S$",'required')}${f('targetYear','By year','required min="2000" max="2150" step="1"')}${f('saved','Saved so far (S$)')}${f('monthly','Saving each month (S$)')}
 <input type="hidden" name="childName" value="${esc(g.childName||'')}"><div class="form-actions full"><button class="primary" type="submit">Save goal</button>${g.id?`<button type="button" class="quiet danger" data-ld-del-goal="${esc(g.id)}">Remove</button>`:''}<button type="button" class="quiet" data-ld-cancel>Cancel</button></div></form>`;
}
function goalsHTML(rows){
 return `<section class="wl-card ld-goals"><div class="wl-head"><h3>Goals</h3><small class="fine">Today's amounts grown by inflation to the goal year</small></div>
 <div class="ld-goal-list">${rows.map(goalRow).join('')}</div>
 <p class="wl-label">ADD A LIFESTYLE GOAL</p><div class="wl-chips small">${LIFESTYLE_GOALS.map(t=>`<button type="button" class="wl-suggest" data-ld-add-goal="${t}">${GOAL_TYPES[t].icon} ${esc(GOAL_TYPES[t].label)}</button>`).join('')}</div><div data-ld-goal-slot></div></section>`;
}

function itemForm(type,x={},status,companies){
 const t=ITEM_TYPES[type],fixed=status?.fromPolicies;
 const field=([k,l,kind,options])=>kind==='select'?`<label>${l}<select name="${k}">${options.map(o=>`<option value="${esc(o)}" ${x[k]===o?'selected':''}>${esc(o||'Not sure')}</option>`).join('')}</select></label>`
  :`<label>${l}<input name="${k}" type="${kind==='date'?'date':kind==='number'?'number':'text'}" ${kind==='number'?'step="any" min="0" inputmode="decimal"':'maxlength="120"'} value="${esc(x[k]??'')}"></label>`;
 const pick=type==='company'&&companies.length?`<label class="full">Company client in G.T.R.<select name="companyId"><option value="">Not a client yet</option>${companies.map(c=>`<option value="${esc(c.id)}" ${x.companyId===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>`:'';
 return `<form class="form-grid ld-form" data-ld-item-form="${esc(type)}" data-id="${esc(x.fromAssets?'':x.id||'')}" data-asset="${esc(x.assetId||'')}"><p class="full wl-label">${t.icon} ${x.id?'EDIT':'ADD'} ${esc(t.label.toUpperCase())}</p>${pick}${t.fields.map(field).join('')}
 <label>${esc(t.cover)}<select name="insured" ${fixed?'disabled':''}>${INSURED_OPTIONS.map(([v,l])=>`<option value="${v}" ${(fixed?status.status:x.insured||'')===v?'selected':''}>${esc(l)}</option>`).join('')}</select>${fixed?`<small class="fine">From Policies: ${esc(status.detail)}</small>`:''}</label>
 <div class="form-actions full"><button class="primary" type="submit">Save</button>${x.id&&!x.fromAssets?`<button type="button" class="quiet danger" data-ld-del-item="${esc(x.id)}">Remove</button>`:''}<button type="button" class="quiet" data-ld-cancel>Cancel</button></div></form>`;
}
function itemsHTML(person,status,day){
 const items=lifeItems(person),groups=Object.keys(ITEM_TYPES).filter(t=>items.some(x=>x.type===t));
 const row=x=>{const s=status.get(x.id)||{status:''},[label,cls]=INSURED_LABEL[s.status]||INSURED_LABEL[''];
  return `<button type="button" class="ld-item" data-ld-edit-item="${esc(x.id)}"><span class="ld-icon" aria-hidden="true">${ITEM_TYPES[x.type].icon}</span><span class="ld-item-main"><strong>${esc(x.name||'Unnamed')}</strong><small>${esc(itemLine(x,day)||'Tap to add details')}</small></span><span class="ld-badge ${cls}">${esc(label)}${s.detail&&s.status!==''?`<small>${esc(s.detail)}</small>`:''}</span></button>`};
 // A tick box (e.g. "Pet owners") or employment type with no row yet becomes a prompt to add the details.
 const tags=new Set(person.tags||[]),hint=[['pet_owner','pet','Tagged as a pet owner'],['helper','helper','Tagged as employing a helper'],['driver','vehicle','Tagged as a car owner'],['homeowner','home','Tagged as a homeowner']].filter(([tag,type])=>tags.has(tag)&&!items.some(x=>x.type===type));
 if(['Business owner','Self-employed'].includes(person.employmentType)&&!items.some(x=>x.type==='company'))hint.push(['','company',person.employmentType]);
 const prompts=hint.map(([,type,why])=>`<button type="button" class="ld-item ld-prompt" data-ld-add-item="${type}"><span class="ld-icon" aria-hidden="true">${ITEM_TYPES[type].icon}</span><span class="ld-item-main"><strong>${esc(why)}</strong><small>Add the ${esc(ITEM_TYPES[type].label.toLowerCase())}'s details to track the cover</small></span><span class="ld-badge ld-grey">+ Add</span></button>`).join('');
 return `<section class="wl-card ld-items"><div class="wl-head"><h3>Things to insure</h3><small class="fine">Is the cover done for each one?</small></div>${prompts}
 ${groups.length?groups.map(t=>`<p class="wl-label">${esc(ITEM_TYPES[t].plural.toUpperCase())} · ${esc(ITEM_TYPES[t].cover.toUpperCase())}</p>${items.filter(x=>x.type===t).map(row).join('')}`).join(''):prompts?'':'<div class="empty-state"><span aria-hidden="true">🏠</span><p>Nothing recorded yet. Tap below to add a pet, helper, home, car or company.</p></div>'}
 <div class="wl-chips small">${Object.entries(ITEM_TYPES).map(([k,t])=>`<button type="button" class="wl-suggest" data-ld-add-item="${k}">+ ${t.icon} ${esc(t.label)}</button>`).join('')}</div><div data-ld-item-slot></div></section>`;
}

export function mountLifeDetails(host,{person,records,model,onSave,onStatus=()=>{}}){
 if(person?.entityType==='company')return null;
 const day=model?.day||new Date().toISOString().slice(0,10),children=childrenOf(person,records,day),status=insuranceStatus(person,records);
 const year=Number(day.slice(0,4)),goals=goalList(person,{year,children,need:model?.need,inflationPercent:Number(model?.s?.inflationPercent??3),growthPercent:Number(model?.s?.ownGrowthPercent??4)});
 const ask=unanswered(person,{children}),companies=records.filter(r=>r.kind==='client'&&r.entityType==='company'&&!r.deletedAt);
 const wrap=document.createElement('div');wrap.className='ld-panel';
 wrap.innerHTML=`<div class="ld-col">${askHTML(ask)}${goalsHTML(goals)}</div><div class="ld-col">${itemsHTML(person,status,day)}</div>`;
 host.append(wrap);
 // client-tidy moves these three cards into separate Overview sections: listen on each card and look up
 // elements across the page when they have left this wrapper (data attributes here are unique).
 const cards=[...wrap.querySelectorAll('section')];
 const find=sel=>wrap.querySelector(sel)||document.querySelector(sel),findAll=sel=>cards.flatMap(c=>[...c.querySelectorAll(sel)]);
 const commit=async(patch,msg)=>{try{await onSave({...person,...patch});onStatus(msg)}catch(error){onStatus(error.message,true)}};
 const answer=(key,value)=>{try{commit(applyAnswer(person,key,value),'Answer saved.')}catch(error){onStatus(error.message,true)}};
 const items=()=>Array.isArray(person.lifeItems)?person.lifeItems:[],plans=()=>Array.isArray(person.goalPlans)?person.goalPlans:[];
 const open=(slot,html)=>{const s=find(slot);s.innerHTML=html;s.querySelector('[data-ld-cancel]').onclick=()=>{s.innerHTML=''};s.scrollIntoView({behavior:'smooth',block:'nearest'});s.querySelector('input,select')?.focus();return s.querySelector('form')};
 const openItem=(type,x={})=>{
  const form=open('[data-ld-item-slot]',itemForm(type,x,status.get(x.id),companies));
  form.onsubmit=event=>{event.preventDefault();const d=Object.fromEntries(new FormData(form));const co=d.companyId&&companies.find(c=>c.id===d.companyId);if(co&&!d.name)d.name=co.name;
   try{const item=validateItem({...d,type,id:form.dataset.id||undefined,assetId:form.dataset.asset||undefined});commit({lifeItems:[...items().filter(i=>i.id!==item.id),item]},`${ITEM_TYPES[type].label} saved.`)}catch(error){onStatus(error.message,true)}};
  form.querySelector('[data-ld-del-item]')?.addEventListener('click',()=>commit({lifeItems:items().filter(i=>i.id!==x.id)},'Removed.'));
 };
 const openGoal=(g={})=>{
  const form=open('[data-ld-goal-slot]',goalForm(g));
  form.onsubmit=event=>{event.preventDefault();try{const goal=validateGoal({...Object.fromEntries(new FormData(form)),id:form.dataset.ldGoalForm||undefined});commit({goalPlans:[...plans().filter(x=>x.id!==goal.id),goal]},'Goal saved.')}catch(error){onStatus(error.message,true)}};
  form.querySelector('[data-ld-del-goal]')?.addEventListener('click',()=>commit({goalPlans:plans().filter(x=>x.id!==g.id)},'Goal removed.'));
 };
 const onClick=event=>{
  const t=event.target.closest('button');if(!t)return;
  if(t.dataset.ldAnswer){const input=find(`[data-ld-input="${t.dataset.ldAnswer}"]`);answer(t.dataset.ldAnswer,input?.value??'')}
  else if(t.dataset.ldQuick){const k=t.dataset.ldQuick,v=t.dataset.value;if(v==='na'||['yesno','item','goal'].includes(unanswered(person,{children}).find(q=>q.key===k)?.input.kind)){commit({lifeAnswers:{...(person.lifeAnswers||{}),[k]:v}},v==='na'?'Skipped for this client.':'Answer saved.')}else answer(k,v)}
  else if(t.dataset.ldAddItem)openItem(t.dataset.ldAddItem);
  else if(t.dataset.ldEditItem){const x=lifeItems(person).find(i=>i.id===t.dataset.ldEditItem);if(x)openItem(x.type,x)}
  else if(t.dataset.ldAddGoal){const type=t.dataset.ldAddGoal,child=t.dataset.child;openGoal({type,label:child?`${child}'s education`:GOAL_TYPES[type].label,childName:child||undefined,...(type==='emergency'?{targetYear:year+1}:{})})}
  // The auto emergency fund (6 months of expenses) becomes the adviser's own goal once edited and saved.
  else if('ldEditEmergency' in t.dataset){const g=goals.find(x=>x.type==='emergency'&&x.auto);if(g)openGoal({type:'emergency',label:g.label,target:g.target,saved:g.cashKnown?g.saved:'',targetYear:year+1})}
  else if(t.dataset.ldEditGoal){const g=plans().find(x=>x.id===t.dataset.ldEditGoal);if(g)openGoal(g)}
  else if('ldShow' in t.dataset){findAll('[data-ld-more]').forEach(li=>li.hidden=false);t.remove()}
  else if('ldEdit' in t.dataset)document.getElementById('cockpitEdit')?.click();
  else if('ldRetire' in t.dataset){const s=document.getElementById('wlSettings');if(s){s.open=true;s.scrollIntoView({behavior:'smooth',block:'start'})}}
 };
 for(const card of cards)card.addEventListener('click',onClick);
 return wrap;
}

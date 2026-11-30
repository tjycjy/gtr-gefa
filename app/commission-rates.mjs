// GEFA commission rates lookup (owner request, 16 Nov 2026). The Product Listing is an internal GE document, so the structured
// rates are fetched from the owner-only /api/commission/index and never cached. "Add to my schedules" turns one product and term
// into a verified GEFA schedule for the commission forecast, citing the listing.
import {COMMISSION_SETUP_ID,commissionSetup,validateSchedule} from './commission-schedule.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=v=>v==null?'—':`${Number(v).toFixed(2).replace(/\.?0+$/,'')}%`;
const money=v=>v==null?'—':'S$'+Number(v).toLocaleString('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2});
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();

export function searchRates(items,query='',status='current'){
 const list=(items||[]).filter(i=>status==='all'||(status==='current'?i.status!=='older':i.status==='older'));
 const q=norm(query);if(!q)return list;
 const words=q.split(' ');
 return list.map(i=>{const name=norm(i.product),alias=norm((i.aliases||[]).join(' '));let score=name===q||alias.split(' ').includes(q)?50:0;
  for(const w of words){if(name.includes(w))score+=5;if(alias.includes(w))score+=6}
  if(words.every(w=>name.includes(w)||alias.includes(w)))score+=10;return {i,score}})
  .filter(x=>x.score>0&&words.every(w=>norm(x.i.product+' '+(x.i.aliases||[]).join(' ')).includes(w)))
  .sort((a,b)=>b.score-a.score||a.i.product.localeCompare(b.i.product)).map(x=>x.i);
}
// Annual premium → commission per policy year (rates are % of premium received). GI: gross on premium before GST, rep share 74.07%.
export function commissionDollars(item,row,annualPremium){
 const p=Number(annualPremium);if(!Number.isFinite(p)||p<=0)return null;
 if(item.table==='GI'){const gross=p*row.rates[0]/100;return {gross:Math.round(gross*100)/100,rep:Math.round(gross*(item.repShare||74.07))/100}}
 return {years:row.rates.map(r=>r==null?null:Math.round(p*r)/100),deferred:row.deferred==null?null:Math.round(p*row.deferred)/100};
}
// One product + term as a GEFA schedule: equal consecutive years become one range; "throughout" keeps the last rate open-ended.
export function scheduleFrom(item,row,{source,sourceDate}){
 const rates=[];row.rates.forEach((r,i)=>{if(r==null)return;const last=rates.at(-1);if(last&&last.percent===r&&last.toYear===i)last.toYear=i+1;else rates.push({fromYear:i+1,toYear:i+1,percent:r})});
 if(!rates.length)throw Error('This product has no fixed rate to add.');
 const tail=rates.at(-1);if(item.throughout&&!item.single)tail.toYear=null;else if(item.upTo&&!item.single)tail.toYear=item.upTo;
 const beyond=item.single?'Single premium: one-off commission.':item.throughout?'Footnote 2: payable throughout the premium-paying term.':item.upTo?`Payable up to policy year ${item.upTo}.`:'The listing shows policy years 1–6 only; no rate is assumed after year 6.'+(row.deferred!=null?` Deferred benefit ${row.deferred}% from year 7 to end of premium term is separate (Table F).`:'');
 return validateSchedule({label:`${item.product} · ${row.term}`,channel:'GEFA',product:item.product,edition:'Listing as at 13 Nov 2026',term:row.term,source,sourceDate,page:item.page||'',rates,beyondTable:beyond,notes:item.notes||''});
}

// Ask G.T.R.: "commission for GLA4", "GT2 commission on 3000" (17 Nov 2026). Null when it is not a rates question.
export const isRateQuestion=text=>/\b(commission|comm|fyc|commission rates?)\b/i.test(String(text||''));
export function rateAnswer(items,text,sourceLabel=''){
 if(!isRateQuestion(text))return null;
 const premium=Number((String(text).match(/(?:s?\$|on|premium)\s*([\d,]+(?:\.\d+)?)/i)||[])[1]?.replace(/,/g,''))||null;
 const product=String(text).replace(/(?:s?\$|on|premium)\s*[\d,]+(?:\.\d+)?/ig,' ').replace(/\b(what(?:'s| is)?|how much|is|the|my|commission|comm|fyc|rates?|for|of|on|a|an|policy|plan|please|\?)\b/ig,' ').replace(/[?!.]/g,' ').replace(/\s+/g,' ').trim();
 if(!product)return {text:'Which product? For example "commission for GLA4" or "GT2 commission on 3000".'};
 let hits=searchRates(items,product,'current'),older=false;if(!hits.length){hits=searchRates(items,product,'older');older=hits.length>0}
 if(!hits.length)return {text:`I can't find "${product}" in the GEFA commission listing. Try the product's full name or open Commission rates.`,openRates:true};
 const item=hits[0],gi=item.table==='GI';
 const lines=item.terms.slice(0,4).map(row=>{
  if(gi){const c=commissionDollars(item,row,premium);return `${row.term}: ${pct(row.rates[0])} gross (you keep ${item.repShare||74.07}%)${c?` → ${money(c.gross)} gross, ${money(c.rep)} to you`:''}`}
  const c=commissionDollars(item,row,premium),yrs=row.rates.map((r,i)=>r==null?null:`   Year ${i+1} – ${pct(r)}${c?`  (${money(c.years[i])})`:''}`).filter(Boolean);
  return [`${row.term}:`,...yrs,...(row.deferred!=null?[`   Year 7 onwards – ${pct(row.deferred)} deferred benefit${c?`  (${money(c.deferred)} a year)`:''}`]:[])].join('\n')});
 const more=item.terms.length>4?`\n\n…and ${item.terms.length-4} more options in Commission rates.`:'';
 const also=hits.length>1?`\nAlso matches: ${hits.slice(1,4).map(h=>h.product).join(', ')}.`:'';
 return {text:`${item.product}${older?' (older product)':''}${premium?` on S$${premium.toLocaleString('en-SG')} a year`:''}\n${lines.join('\n\n')}${more}${also}${premium?'':'\nAdd a premium, e.g. "on 3000", to see dollars.'}`,source:`GEFA commission listing${sourceLabel?' · '+sourceLabel:''}${item.page?' · '+item.page:''} · basic rates before campaigns`,openRates:true};
}

export async function mountCommissionRates(root,{getToken,records,onSave,toast=()=>{}}){
 const state={items:[],query:'',status:'current',open:null,term:0,premium:'',meta:{}};
 root.innerHTML='<div class="card skel" aria-busy="true"><span class="sr-only">Loading commission rates…</span><i></i><i></i><i></i></div>';
 try{const token=await getToken();const response=await fetch('./api/commission/index',{cache:'no-store',headers:{Authorization:'Bearer '+token}});const body=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(body.error||`HTTP ${response.status}`);state.items=body.items||[];state.meta=body}
 catch(error){root.innerHTML=`<div class="section-head"><div><h2>Commission rates</h2></div></div><div class="card warning">${esc(error.message)}</div>`;return}
 function detail(item){
  const row=item.terms[Math.min(state.term,item.terms.length-1)],calc=commissionDollars(item,row,state.premium);
  const gi=item.table==='GI',years=gi?['Gross']:['Year 1','Year 2','Year 3','Year 4','Year 5','Year 6'];
  return `<section class="card rate-detail"><div class="home-card-head"><div><span class="eyebrow">${esc(gi?'GENERAL INSURANCE · GEG':'TABLE '+item.table)} · ${esc(item.status==='current'?'SELLING NOW':item.status==='check'?'CHECK IF STILL SOLD':'OLDER PRODUCT')}</span><h3>${esc(item.product)}</h3></div></div>
   ${item.terms.length>1?`<label>Premium term / option<select id="rateTerm">${item.terms.map((t,i)=>`<option value="${i}" ${i===state.term?'selected':''}>${esc(t.term)}</option>`).join('')}</select></label>`:`<p class="fine">${esc(row.term)}</p>`}
   <div class="table-wrap"><table class="data-table"><thead><tr>${years.map(y=>`<th>${y}</th>`).join('')}${!gi&&row.deferred!=null?'<th>Year 7+ deferred</th>':''}</tr></thead>
   <tbody><tr>${(gi?[row.rates[0]]:row.rates).map(r=>`<td>${pct(r)}</td>`).join('')}${!gi&&row.deferred!=null?`<td>${pct(row.deferred)}</td>`:''}</tr>
   ${calc?`<tr>${gi?`<td>${money(calc.gross)} gross · <b>${money(calc.rep)} to you</b></td>`:calc.years.map(v=>`<td>${money(v)}</td>`).join('')+(row.deferred!=null?`<td>${money(calc.deferred)}/yr</td>`:'')}</tr>`:''}</tbody></table></div>
   <label>${gi?'Premium before GST (S$)':'Annual premium (S$)'}<input id="ratePremium" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(state.premium)}" placeholder="e.g. 3000"></label>
   ${item.notes?`<p class="fine">${esc(item.notes)}</p>`:''}<p class="fine">Source: ${esc(state.meta.source)} · ${esc(item.page||'')}. Basic rates before campaigns; year 7+ deferred benefit is separate from commission.</p>
   <div class="form-actions">${gi||row.rates.every(r=>r==null)?'':`<button type="button" class="primary small" id="rateAdd">Add to my schedules</button>`}<button type="button" class="quiet small" id="rateBack">Back to list</button></div></section>`;
 }
 function draw(){
  const hits=searchRates(state.items,state.query,state.status),item=state.open!=null?state.items[state.open]:null;
  root.innerHTML=`<div class="section-head"><div><span class="eyebrow">GEFA · ${esc(state.meta.sourceDate||'')}</span><h2>Commission rates</h2><p>Search a product, pick the premium term, type the premium to see your commission by year.</p></div></div>
   ${item?detail(item):`<section class="card"><input id="rateSearch" type="search" placeholder="e.g. GREAT Term 2, GLA4, PA Supreme" value="${esc(state.query)}" aria-label="Search products" autocomplete="off">
   <div class="news-pills" style="margin-top:10px">${[['current','Selling now'],['older','Older products'],['all','All']].map(([k,l])=>`<button type="button" data-status="${k}" class="${state.status===k?'active':''}">${l}</button>`).join('')}</div>
   <p class="fine">${hits.length} products · ${esc(state.meta.basis||'')}</p></section>
   <div class="form-list">${hits.slice(0,60).map(i=>{const first=i.terms[0];return `<button type="button" class="card list-row rate-row" data-open="${state.items.indexOf(i)}"><strong>${esc(i.product)}</strong><small class="muted">${i.table==='GI'?`GEG ${pct(first.rates[0])} gross`:`${esc(first.term)}: Y1 ${pct(first.rates[0])}${first.rates[1]!=null?` · Y2 ${pct(first.rates[1])}`:''}${i.terms.length>1?` · ${i.terms.length} options`:''}`}${i.status==='check'?' · check if still sold':''}</small></button>`}).join('')||'<div class="card empty">No product matches.</div>'}</div>`}`;
  const search=root.querySelector('#rateSearch');if(search)search.oninput=()=>{state.query=search.value;const at=search.selectionStart;draw();const again=root.querySelector('#rateSearch');again.focus();again.setSelectionRange(at,at)};
  root.querySelectorAll('[data-status]').forEach(b=>b.onclick=()=>{state.status=b.dataset.status;draw()});
  root.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{state.open=Number(b.dataset.open);state.term=0;draw();root.scrollIntoView?.()});
  const term=root.querySelector('#rateTerm');if(term)term.onchange=()=>{state.term=Number(term.value);draw()};
  const prem=root.querySelector('#ratePremium');if(prem)prem.onchange=()=>{state.premium=prem.value;draw()};
  const back=root.querySelector('#rateBack');if(back)back.onclick=()=>{state.open=null;draw()};
  const add=root.querySelector('#rateAdd');if(add)add.onclick=async()=>{
   try{const item=state.items[state.open],row=item.terms[Math.min(state.term,item.terms.length-1)],setup=commissionSetup(records()),s=scheduleFrom(item,row,{source:state.meta.source,sourceDate:state.meta.sourceDate});
    if(setup.schedules.some(x=>x.label===s.label&&x.source===s.source&&x.sourceDate===s.sourceDate)){toast('Already in your schedules.');return}
    await onSave({...setup,schedules:[...setup.schedules,s],id:COMMISSION_SETUP_ID,kind:'form',category:'commission_setup',title:'Private commission setup',audit:[...setup.audit,{at:new Date().toISOString(),change:`Added schedule “${s.label}” (GEFA, ${state.meta.sourceDate})`}]});
    toast('Added to your commission schedules.')}catch(error){toast(error.message,true)}};
 }
 draw();
}

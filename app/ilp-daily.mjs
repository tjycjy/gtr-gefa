// Client page card: each investment / ILP policy's value today, moved daily from its last statement value
// (ilp-estimate.mjs). Read-only; the value, its date and the fund split are edited on the policy itself.
import {estimateValue,GAUGE_NOTE} from './ilp-estimate.mjs';
import {formatDate} from './dates.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const money=v=>v==null||!Number.isFinite(v)?'—':`S$${v.toLocaleString('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const pct=v=>v==null||!Number.isFinite(v)?'—':`${v>=0?'+':''}${(v*100).toFixed(2)}%`;
const tone=v=>!Number.isFinite(v)?'':v>=0?'fund-up':'fund-down';

let catalogueCache=null;
async function catalogue(){if(!catalogueCache)catalogueCache=fetch('./data/greatlink/catalogue.json').then(r=>r.json()).catch(()=>({funds:[]}));return catalogueCache}
// Official daily history (home PC archive); falls back to the bundled history plus today's official price.
export async function loadHistory(codes,cat){
 const out={};if(!codes.length)return out;
 try{const r=await fetch('./api/greatlink/history?codes='+codes.join(','));if(r.ok)Object.assign(out,(await r.json()).funds||{})}catch{}
 // Policies older than the daily archive (2021) use the bundled monthly history before it.
 await Promise.all(codes.filter(c=>out[c]).map(async code=>{const f=cat.funds.find(x=>x.code===code);if(!f?.history_file)return;
  try{const s=(await (await fetch('./data/'+f.history_file)).json()).series,first=out[code].dates[0],keep=s.dates.map((d,i)=>[d,Number(s.nav[i])]).filter(([d,v])=>d<first&&v>0);
   if(keep.length)out[code]={...out[code],dates:[...keep.map(x=>x[0]),...out[code].dates],bid:[...keep.map(x=>x[1]),...out[code].bid]}}catch{}}));
 const missing=codes.filter(c=>!out[c]);if(!missing.length)return out;
 let latest=null;try{const r=await fetch('./api/greatlink/daily');if(r.ok)latest=await r.json()}catch{}
 await Promise.all(missing.map(async code=>{const f=cat.funds.find(x=>x.code===code);if(!f?.history_file)return;
  try{const s=(await (await fetch('./data/'+f.history_file)).json()).series;const dates=[...s.dates],bid=s.nav.map(Number);
   const now=latest?.funds?.find(x=>Number(x.code)===Number(code));if(now&&now.valuation_date>dates.at(-1)){dates.push(now.valuation_date);bid.push(Number(now.bid))}
   out[code]={dates,bid,fallback:true}}catch{}}));
 return out;
}
function spark(path){
 if(path.length<2)return '';const v=path.map(p=>p.value),lo=Math.min(...v),hi=Math.max(...v),span=hi-lo||1;
 return `<svg class="mk-spark ${v.at(-1)>=v[0]?'up':'down'}" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="${v.map((y,i)=>`${i?'L':'M'}${(i/(v.length-1)*100).toFixed(1)},${(28-(y-lo)/span*28).toFixed(1)}`).join(' ')}" vector-effect="non-scaling-stroke"/></svg>`;
}
const MESSAGES={'no-value':'Add the premium and start date (Edit), or a statement value with its date (Edit → Investment details).','no-date':'Add the statement date ("Value as at") next to the current value (Edit → Investment details), so the daily change starts from the right day.','no-funds':'Tap Funds on this policy and key in which funds it holds and the % in each.','no-prices':'Waiting for daily prices around the statement date; the value appears once they load.'};

const PALETTE=['#00875A','#3b7ddd','#e0a100','#0b9b7c','#d65db1','#ef7d3c','#14a3a3','#9b5de5','#6b7894','#c2334f'];
// Donut of the fund split: slices = [{label,value}] (value = S$ today, or the % when no value is known).
export function donut(slices,{size=150,hole=0.62,center=''}={}){
 const total=slices.reduce((s,x)=>s+x.value,0);if(!total)return '';
 const r=size/2,ri=r*hole;let a=-Math.PI/2;
 const arc=(f,c)=>{const b=a+f*2*Math.PI,large=f>0.5?1:0,p=(ang,rad)=>`${(r+rad*Math.cos(ang)).toFixed(2)},${(r+rad*Math.sin(ang)).toFixed(2)}`;
  const d=f>=0.9999?`M${p(a,r)} A${r},${r} 0 1 1 ${p(a+Math.PI,r)} A${r},${r} 0 1 1 ${p(a,r)} M${p(a,ri)} A${ri},${ri} 0 1 0 ${p(a+Math.PI,ri)} A${ri},${ri} 0 1 0 ${p(a,ri)}Z`:`M${p(a,r)} A${r},${r} 0 ${large} 1 ${p(b,r)} L${p(b,ri)} A${ri},${ri} 0 ${large} 0 ${p(a,ri)}Z`;a=b;return `<path d="${d}" fill="${c}" fill-rule="evenodd"/>`};
 return `<svg class="ilp-donut" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(slices.map(x=>`${x.label} ${Math.round(x.value/total*100)}%`).join(', '))}">${slices.map((x,i)=>arc(x.value/total,PALETTE[i%PALETTE.length])).join('')}${center?`<text x="${r}" y="${r}" text-anchor="middle" dominant-baseline="central">${esc(center)}</text>`:''}</svg>`;
}
// Combined fund split across a client's investments, by today's estimated value (statement value if unpriced).
export function combinedSplit(estimates){
 const by=new Map();
 for(const e of estimates)for(const r of e.rows||[]){const v=r.value??r.startValue;if(!(v>0))continue;by.set(r.fund,(by.get(r.fund)||0)+v)}
 return [...by].map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value);
}

export async function mountIlpDaily(el,policies){
 const cat=await catalogue();
 const pre=policies.map(p=>({p,first:estimateValue(p,{catalogue:cat,history:{}})}));
 const codes=[...new Set(pre.flatMap(x=>(x.first.rows||[]).map(r=>r.gauge?.code).filter(Boolean)))];
 const history=await loadHistory(codes,cat);if(!el.isConnected)return;
 const rows=policies.map(p=>({p,e:estimateValue(p,{catalogue:cat,history})}));
 const ok=rows.filter(r=>r.e.status==='ok'),total=ok.reduce((s,r)=>s+r.e.value,0),fallback=codes.some(c=>history[c]?.fallback);
 const split=combinedSplit(rows.map(r=>r.e)),sum=split.reduce((s,x)=>s+x.value,0);
 const paidTotal=ok.reduce((t,r)=>t+(r.e.paid?.paid||0),0),roi=paidTotal>0?total/paidTotal-1:null;
 const status=e=>e.status==='no-funds'?'Tap Funds to add the funds':e.status==='no-date'?'Add the statement date':e.status==='no-value'?'Add premium & start date':'Prices loading';
 el.innerHTML=`<div class="ilp-head"><span class="eyebrow">INVESTMENTS · TODAY</span>${ok.length?`<strong>${money(total)}</strong>${roi!=null?`<div class="ilp-kpis"><span><small>Paid so far</small><b>${money(paidTotal)}</b></span><span><small>Return</small><b class="${tone(roi)}">${pct(roi)}</b></span></div>`:''}`:'<p class="fine">No value to show yet</p>'}${ok.some(r=>r.e.estimated)?'<span class="ilp-badge est">Estimate · ±5–10%</span>':ok.length?'<span class="ilp-badge ge">GreatLink prices</span>':''}</div>
  ${split.length?`<div class="ilp-split">${donut(split,{size:200,center:`${split.length} fund${split.length>1?'s':''}`})}<ul class="ilp-legend">${split.map((x,i)=>`<li><i style="background:${PALETTE[i%PALETTE.length]}"></i><span>${esc(x.label)}</span><b>${Math.round(x.value/sum*100)}%</b><small>${money(x.value)}</small></li>`).join('')}</ul></div>`:''}
  <ul class="ilp-policies">${rows.map(({p,e})=>`<li><div><b>${esc(p.productName||'Investment')}</b><small>${esc(p.insurer||'')}${e.status==='ok'?` · ${e.method==='premiums'?`built from ${e.premiumsCounted} premium${e.premiumsCounted>1?'s':''}`:'from statement'}`:''}</small></div>${e.status==='ok'?`<div class="ilp-pol-num"><strong>${money(e.value)}</strong>${e.roi!=null?`<span>Paid ${money(e.paid.paid)} · <em class="${tone(e.roi)}">${pct(e.roi)}</em></span>`:''}</div>`:`<em class="ilp-warn">${status(e)}</em>`}</li>`).join('')}</ul>
  <details class="ilp-more"><summary>Details by policy</summary>
  ${rows.map(({p,e})=>`<article class="ilp-daily-row"><header><div><b>${esc(p.productName||'Investment')}</b><small>${esc(p.insurer||'')}${e.method==='statement'?` · statement ${money(e.anchor.value)} on ${esc(formatDate(e.anchor.date))}`:e.paid?.count?` · ${e.paid.count} premiums since ${esc(formatDate(e.paid.first))}`:''}</small></div>${e.status==='ok'?`<div class="ilp-daily-value"><strong>${money(e.value)}</strong>${e.dayChange!=null?`<span class="${tone(e.dayChange)}">${pct(e.dayChange)} on the day</span>`:''}</div>`:''}</header>
   ${e.status==='ok'?`${spark(e.path)}<span class="ilp-badge ${e.estimated?'est':'ge'}">${e.estimated?'Estimate · ±5–10%':'GreatLink prices'}</span>
    <ul class="ilp-funds">${e.rows.map(r=>`<li><span>${esc(r.fund)} <small>${r.percent}%</small></span><span class="fine">${!r.gauge?'no price: kept as cash':r.waiting?'waiting for prices':r.own?'GreatLink price':`gauged by ${esc(r.gauge.name)}`}</span><span class="${tone(r.change)}">${r.change==null?'—':pct(r.change)}</span><b>${money(r.value)}</b></li>`).join('')}</ul>
    <p class="fine">${[e.terms.allocationPct!==100?`${e.terms.allocationPct}% of each premium invested`:'',e.terms.welcomeBonusPct?`welcome bonus ${e.terms.welcomeBonusPct}%`:'',e.terms.premiumDiscountPct?`premium discount ${e.terms.premiumDiscountPct}%`:'',e.terms.loyaltyBonusPct?`loyalty bonus ${e.terms.loyaltyBonusPct}% after year ${e.terms.loyaltyBonusYear}${e.loyaltyApplied?' (added)':''}`:''].filter(Boolean).join(' · ')||'No bonuses recorded (Funds → Premium & bonuses).'}</p>
    ${e.estimated?`<p class="fine ilp-warn">${esc(GAUGE_NOTE)}</p>`:''}<p class="fine">Prices to ${esc(formatDate(e.asOf))}. ${e.method==='premiums'?'Insurance charges and policy fees are not deducted, so the real value is lower; add a statement value under Edit for accuracy.':'Charges after the statement date are not deducted.'}${e.unpricedPremiums?` ${e.unpricedPremiums} premium(s) had no price nearby and are counted as cash.`:''}</p>`:`<p class="fine ilp-warn">${esc(MESSAGES[e.status]||'')}</p>`}</article>`).join('')}
  ${fallback?'<p class="fine">Some funds use the app\'s saved price history until the daily archive finishes loading.</p>':''}</details>`;
}

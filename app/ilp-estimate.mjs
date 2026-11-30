// Daily value of a client's investment / ILP policy (owner request, 29 Oct 2026).
// Start from the last statement value and its date, then move each fund's share by its price change since then.
// GreatLink funds move with Great Eastern's own daily bid prices. Funds of other insurers (e.g. AIA Global
// Technology) move with a GreatLink "gauge" fund of the same kind (GreatLink Global Technology), which is only an
// estimate (±5–10%). Premiums paid, withdrawals and charges after the statement date are not included.

import {pastPremiums,paidSoFar,addMonths} from './premium-history.mjs';

export const GAUGE_NOTE='Estimate only: a GreatLink fund is used as a gauge for another company\'s fund, so the value can be 5–10% off. Update the value from each statement.';

// Keyword → GreatLink fund, most specific first. Names, not codes, so the catalogue decides the code.
const GAUGES=[
 [/disruptive|innovation|artificial|\bai\b|robot|future/i,'GreatLink Global Disruptive Innovation Fund'],
 [/tech/i,'GreatLink Global Technology Fund'],
 [/health|pharma|bio|medical/i,'GreatLink International Health Care Fund'],
 [/india/i,'GreatLink Lion India Fund'],[/japan/i,'GreatLink Lion Japan Growth Fund'],[/vietnam/i,'GreatLink Lion Vietnam Fund'],
 [/china|greater china|hong kong/i,'GreatLink China Growth Fund'],[/asean|south ?east asia/i,'GreatLink ASEAN Growth Fund'],
 [/singapore|\bsg\b/i,'GreatLink Singapore Equities Fund'],[/emerging/i,'GreatLink Global Emerging Markets Equity Fund'],
 [/europe|euro/i,'GreatLink European Sustainable Equity Fund'],[/real estate|reit|property/i,'GreatLink Global Real Estate Securities Fund'],
 [/gold/i,'GreatLink Singapore Physical Gold Fund'],[/money market|cash|liquidity/i,'GreatLink Cash Fund'],
 [/short duration|short[- ]term bond/i,'GreatLink Short Duration Bond Fund'],[/asia.*(dividend|income)|(dividend|income).*asia/i,'GreatLink Asia High Dividend Equity Fund'],
 [/bond|fixed income|credit|treasury/i,'GreatLink Global Bond Fund'],[/income/i,'GreatLink Income Focus Fund'],
 [/us\b|u\.s\.|america/i,'GreatLink US Income and Growth Fund (Dis)'],[/asia|pacific/i,'GreatLink Asia Pacific Equity Fund'],
 [/balanced|multi[- ]asset|managed/i,'GreatLink Lifestyle Balanced Portfolio'],[/growth|dynamic|adventurous/i,'GreatLink Lifestyle Progressive Portfolio'],
 [/sustainab|esg|climate/i,'GreatLink Sustainable Global Thematic Fund'],[/global|world|equity/i,'GreatLink Global Equity Fund'],
];
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
// The GreatLink fund itself if the name is one; otherwise the closest gauge by theme.
export function suggestGauge(fundName,catalogue){
 const funds=catalogue?.funds||[],name=norm(fundName);if(!name)return null;
 const own=funds.find(f=>norm(f.name)===name||norm(f.name).replace(/ fund$/,'')===name.replace(/ fund$/,''));if(own)return {code:own.code,name:own.name,own:true};
 if(/greatlink/i.test(fundName)){const close=funds.find(f=>name.includes(norm(f.name).replace(/^greatlink /,'').replace(/ fund$/,'')));if(close)return {code:close.code,name:close.name,own:true}}
 for(const [rx,target] of GAUGES)if(rx.test(fundName)){const f=funds.find(x=>x.name===target);if(f)return {code:f.code,name:f.name,own:false}}
 return null;
}
// Price on or before a date from {dates,bid} (ascending).
export function priceOn(series,date){if(!series?.dates?.length)return null;let lo=0,hi=series.dates.length-1,at=-1;while(lo<=hi){const mid=(lo+hi)>>1;if(series.dates[mid]<=date){at=mid;lo=mid+1}else hi=mid-1}return at<0?null:{date:series.dates[at],price:series.bid[at]}}

// The statement value the estimate starts from.
export function valueAnchor(policy){
 const f=policy.detailFacts||{},a=policy.investmentAccount||{};
 const value=Number(f.currentValue??a.currentValue),date=f.valueDate||a.asOf||null;
 return Number.isFinite(value)&&value>0?{value,date:/^\d{4}-\d{2}-\d{2}$/.test(String(date||''))?date:null}:null;
}

// ILP terms the adviser keys in (Funds dialog): share of each premium invested, welcome bonus on first-year premiums,
// premium discount (what the client pays), and a one-off loyalty bonus on the account after N years.
export function ilpTerms(policy){const t=policy.ilpTerms||{},n=(v,d)=>{const x=Number(v);return Number.isFinite(x)&&v!==''&&v!=null?x:d};
 return {allocationPct:n(t.allocationPct,100),welcomeBonusPct:n(t.welcomeBonusPct,0),premiumDiscountPct:n(t.premiumDiscountPct,0),loyaltyBonusPct:n(t.loyaltyBonusPct,0),loyaltyBonusYear:n(t.loyaltyBonusYear,0)}}
const DAY=86400000,within=(a,b,days)=>Math.abs(Date.parse(a)-Date.parse(b))<=days*DAY;

// Value today by "buying units": the statement value (if dated) and every premium paid after it, or every premium
// since the start when there is no statement. history: {code: {dates,bid}}.
export function estimateValue(policy,{catalogue,history,asOf=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Singapore'})}){
 const anchor=valueAnchor(policy),alloc=(policy.fundAllocations||[]).filter(a=>a.fund&&a.percent>0),terms=ilpTerms(policy),paid=paidSoFar(policy,asOf);
 if(!alloc.length)return {status:'no-funds',anchor,paid};
 const premiums=pastPremiums(policy,asOf),start=[policy.firstPaymentDate,policy.startDate].find(d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||'')))||premiums[0]?.date;
 const method=anchor?.date?'statement':premiums.length?'premiums':null;
 if(!method)return {status:anchor?'no-date':'no-value',anchor,paid};
 const rows=alloc.map(a=>{const g=a.gauge?{code:a.gauge,...(catalogue?.funds||[]).filter(f=>f.code===a.gauge).map(f=>({name:f.name,own:norm(f.name)===norm(a.fund)}))[0]}:suggestGauge(a.fund,catalogue);
  const cat=g&&(catalogue?.funds||[]).find(f=>f.code===g.code),spread=g?.own&&cat?.offer>0&&cat?.bid>0?cat.offer/cat.bid:1,s=g&&history?.[g.code];
  return {fund:a.fund,percent:a.percent,gauge:g||null,own:!!g?.own,spread,series:s,units:0,cash:0,first:null,waiting:false}});
 // Events in date order: the statement, premiums after it (or all of them), and the loyalty bonus.
 const events=[];
 if(method==='statement')events.push({date:anchor.date,kind:'statement',amount:anchor.value});
 for(const pr of premiums)if(method==='premiums'||pr.date>anchor.date){const firstYear=start&&pr.date<addMonths(start,12);events.push({date:pr.date,kind:'premium',amount:pr.amount*terms.allocationPct/100*(1+(firstYear?terms.welcomeBonusPct/100:0))})}
 const loyaltyDate=terms.loyaltyBonusPct>0&&terms.loyaltyBonusYear>0&&start?addMonths(start,12*terms.loyaltyBonusYear):null;
 if(loyaltyDate&&loyaltyDate<=asOf&&(method==='premiums'||loyaltyDate>anchor.date))events.push({date:loyaltyDate,kind:'loyalty'});
 events.sort((a,b)=>a.date.localeCompare(b.date)||(a.kind==='loyalty'?-1:b.kind==='loyalty'?1:0)); // a loyalty bonus is credited before that day's premium
 let unpricedPremiums=0;
 for(const e of events){
  if(e.kind==='loyalty'){for(const r of rows){r.units*=1+terms.loyaltyBonusPct/100;r.cash*=1+terms.loyaltyBonusPct/100}continue}
  for(const r of rows){const part=e.amount*r.percent/100,p=r.series&&priceOn(r.series,e.date);
   // The statement needs a price within a week of its date; older premiums accept the monthly history (35 days).
   if(p&&within(p.date,e.date,e.kind==='statement'?7:35)){r.units+=part/(p.price*(e.kind==='statement'?1:r.spread));if(!r.first)r.first=p}
   else{r.cash+=part;if(e.kind==='statement')r.waiting=!!p;else unpricedPremiums++}}}
 const priced=rows.filter(r=>r.units>0&&r.series?.dates.length);
 if(!priced.length)return {status:'no-prices',anchor,paid,rows,method};
 for(const r of rows){const last=r.series?.dates.length?{date:r.series.dates.at(-1),price:r.series.bid.at(-1)}:null;r.last=last;r.value=r.units*(last?.price||0)+r.cash;r.change=r.first&&last?last.price/r.first.price-1:null;r.dayChange=r.series?.bid.length>1?r.series.bid.at(-1)/r.series.bid.at(-2)-1:null}
 const value=rows.reduce((t,r)=>t+r.value,0),lastDate=priced.map(r=>r.last.date).sort().at(-1);
 // Value path (weekly) for the sparkline: units held at each date × that date's price.
 const from=events[0].date,path=[];
 for(let d=from;d<=lastDate;d=new Date(Date.parse(d)+7*DAY).toISOString().slice(0,10)){
  const v=valueAt(d);if(v!=null)path.push({date:d,value:v})}
 path.push({date:lastDate,value});
 function valueAt(d){let t=0;for(const r of rows){let units=0,cash=0;for(const e of events){if(e.date>d)break;if(e.kind==='loyalty'){units*=1+terms.loyaltyBonusPct/100;cash*=1+terms.loyaltyBonusPct/100;continue}const part=e.amount*r.percent/100,p=r.series&&priceOn(r.series,e.date);if(p&&within(p.date,e.date,e.kind==='statement'?7:35))units+=part/(p.price*(e.kind==='statement'?1:r.spread));else cash+=part}const p=r.series&&priceOn(r.series,d);t+=units*(p?p.price:0)+cash}return t}
 const yesterday=priced[0].series.dates.length>1?valueAt(priced[0].series.dates.at(-2)):null;
 const invested=method==='statement'?anchor.value+premiums.filter(pr=>pr.date>anchor.date).reduce((t,pr)=>t+pr.amount*(1-terms.premiumDiscountPct/100),0):paid.paid;
 return {status:'ok',method,anchor,paid,terms,rows:rows.map(({series,...r})=>r),value,asOf:lastDate,path,
  change:method==='statement'?value/invested-1:null,roi:paid.paid>0?value/paid.paid-1:null,dayChange:yesterday?value/yesterday-1:null,
  estimated:rows.some(r=>!r.own),unpricedPremiums,premiumsCounted:events.filter(e=>e.kind==='premium').length,loyaltyApplied:!!events.find(e=>e.kind==='loyalty')};
}

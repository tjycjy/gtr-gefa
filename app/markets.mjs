// Funds tab (owner request, 29 Oct 2026): Markets (indices, popular stocks and ETFs, oil, gold, VIX, and the
// stocks inside GreatLink funds), GreatLink funds with their managers and top 10 holdings, and every iFAST
// (FSMOne) unit trust. Read-only research; nothing here touches the vault.
import {mountGreatLink} from './greatlink.mjs';
import {analyse,weightedRating,RATINGS,rate,indicatorCache} from './indicators.mjs';
import {proChartMarkup,mountProChart} from './chart-pro.mjs';
import {fundFacts,reviewPayload,runReview,VERDICTS} from './fund-review.mjs';
import {aiSettings,aiReady} from './alfred-ai.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export const pct=(v,digits=1)=>v===null||v===undefined||!Number.isFinite(v)?'—':`${v>=0?'+':''}${(v*100).toFixed(digits)}%`;
const tone=v=>!Number.isFinite(v)?'':v>=0?'fund-up':'fund-down';
const price=v=>!Number.isFinite(v)?'—':v>=1000?v.toLocaleString('en-SG',{maximumFractionDigits:0}):v>=10?v.toFixed(2):v.toPrecision(4);
const TABS=[['markets','Markets'],['greatlink','GreatLink funds'],['ifast','iFAST funds'],['calendar','Calendar']];
export const RANGES=[['1M',31],['6M',183],['1Y',366],['2Y',731],['5Y',1827],['10Y',3653]];
const remember=(key,value)=>{try{if(value===undefined)return localStorage.getItem(key);localStorage.setItem(key,value)}catch{return null}};

// ---------- pure helpers (tested) ----------
export function sparkPath(values,width=100,height=28){
 const v=(values||[]).filter(Number.isFinite);if(v.length<2)return '';
 const lo=Math.min(...v),hi=Math.max(...v),span=hi-lo||1;
 return v.map((y,i)=>`${i?'L':'M'}${(i/(v.length-1)*width).toFixed(1)},${(height-(y-lo)/span*height).toFixed(1)}`).join(' ');
}
export function sliceRange(series,days,end=series.at(-1)?.date){
 if(!series.length||!days)return series;
 const from=new Date(Date.parse(end+'T00:00:00Z')-days*86400000).toISOString().slice(0,10);
 return series.filter(p=>p.date>=from);
}
// Holding names differ between sources ("Nvidia Corporation", "NVIDIA Corp"), so match on a cleaned name.
export const nameKey=name=>String(name||'').toLowerCase().replace(/\(us[0-9a-z]{10}\)|\(reg\)/g,'').replace(/[-.](cl\s+)?[a-z]$/,'').replace(/\b(limited|ltd|inc|corp|corporation|company|co|plc|n\.?v|s\.?a|ag|pcl|holdings?|group|class [a-z])\b\.?/g,'').replace(/[^a-z0-9]+/g,' ').trim();
export function symbolFor(name,aliases={},symbols=[]){
 if(aliases[name])return aliases[name];
 const key=nameKey(name);if(!key)return null;
 for(const [alias,symbol] of Object.entries(aliases))if(nameKey(alias)===key)return symbol;
 const hit=symbols.find(row=>nameKey(row.name)===key);return hit?hit.s:null;
}
export function returnsOf(series){
 if(series.length<2)return {};
 const last=series.at(-1),back=days=>{const target=new Date(Date.parse(last.date+'T00:00:00Z')-days*86400000).toISOString().slice(0,10);const base=[...series].reverse().find(p=>p.date<=target);return base?last.value/base.value-1:null};
 const ytdBase=[...series].reverse().find(p=>p.date<last.date.slice(0,4)+'-01-01');
 return {m1:back(30),m6:back(182),y1:back(365),y3:back(1095),y5:back(1826),ytd:ytdBase?last.value/ytdBase.value-1:null};
}

// Last price in each week (ISO week starting Monday) or month, for the 6-month-review timeframe.
export function resample(series,unit='week'){
 const key=d=>{if(unit==='month')return d.slice(0,7);const t=Date.parse(d+'T00:00:00Z'),day=(new Date(t).getUTCDay()+6)%7;return new Date(t-day*86400000).toISOString().slice(0,10)};
 const out=new Map();for(const p of series)if(Number.isFinite(p.value))out.set(key(p.date),p);
 return [...out.values()];
}
// How a series moved around past announcement dates: event day vs the close before, and 5 bars later.
export function eventReaction(series,dates,today=series.at(-1)?.date){
 const day=[],five=[];
 for(const d of dates||[]){if(d>today)continue;const i=series.findIndex(p=>p.date>=d);if(i<1)continue;const before=series[i-1].value;
  if(series[i].date>new Date(Date.parse(d+'T00:00:00Z')+4*86400000).toISOString().slice(0,10))continue; // no price near the event
  day.push(series[i].value/before-1);if(i+5<series.length)five.push(series[i+5].value/before-1)}
 if(!day.length)return null;const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
 return {n:day.length,avgAbsDay:avg(day.map(Math.abs)),avgDay:avg(day),up5:five.length?five.filter(x=>x>0).length/five.length:null,avg5:avg(five)};
}
// News impact panel: the theme's market gauge (e.g. oil) and what tends to move with or against it.
const shortFund=name=>String(name||'').replace(/^GreatLink /i,'').replace(/ Fund$/i,'');
export function impactMarkup(themes,{index,macro}={}){
 const sens=macro?.sensitivity||{},theme=(themes||[]).find(t=>sens[t]);if(!theme)return '';
 const s=sens[theme],row=(index?.symbols||[]).find(r=>r.s===s.proxy),name=l=>l.kind==='fund'?shortFund(l.name):((index?.symbols||[]).find(r=>r.s===l.symbol)?.name||l.symbol);
 const list=(arr,cls)=>arr.slice(0,4).map(l=>`<span class="${cls}" title="Weekly correlation ${l.corr} over ${l.weeks} weeks">${esc(name(l))}</span>`).join('');
 return `<div class="news-impact"><div class="news-impact-gauge"><small>${esc(s.label)}${row?` · 1M <b class="${tone(row.m1)}">${pct(row.m1)}</b>`:''}</small>${row?spark(row.spark):''}</div><div class="news-impact-links">${s.with.length?`<small>Tends to rise with it</small><div>${list(s.with,'up')}</div>`:''}${s.against.length?`<small>Tends to fall when it rises</small><div>${list(s.against,'down')}</div>`:''}${!s.with.length&&!s.against.length?'<small>No fund or stock moved closely with it over 3 years.</small>':''}</div></div>`;
}
// ---------- charts ----------
function lineChart(series,{label='Price',height=220,overlays=[],levels=[]}={}){
 if(series.length<2)return '<p class="fine">Not enough prices to draw a chart.</p>';
 const w=600,h=height,pad=6,vals=series.map(p=>p.value),extra=overlays.flatMap(o=>o.values.filter(Number.isFinite)),lo=Math.min(...vals,...extra),hi=Math.max(...vals,...extra),span=hi-lo||1;
 const x=i=>(pad+i/(series.length-1)*(w-2*pad)).toFixed(1),y=v=>(pad+(1-(v-lo)/span)*(h-2*pad)).toFixed(1);
 const up=vals.at(-1)>=vals[0],path=series.map((p,i)=>`${i?'L':'M'}${x(i)},${y(p.value)}`).join(' ');
 return `<svg class="mk-chart ${up?'up':'down'}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(label)} from ${esc(series[0].date)} to ${esc(series.at(-1).date)}"><path d="${path} L${x(series.length-1)},${h} L${x(0)},${h} Z" class="mk-area"/><path d="${path}" class="mk-line" vector-effect="non-scaling-stroke"/>${overlays.map(o=>{const d=o.values.map((v,i)=>Number.isFinite(v)?`${x(i)},${y(v)}`:null).filter(Boolean);return d.length>1?`<path d="M${d.join(' L')}" class="mk-ov ${o.cls}" vector-effect="non-scaling-stroke"/>`:''}).join('')}${levels.filter(l=>l.price>=lo&&l.price<=hi).map(l=>`<line x1="0" x2="${w}" y1="${y(l.price)}" y2="${y(l.price)}" class="mk-level ${l.cls}" vector-effect="non-scaling-stroke"/>`).join('')}</svg>${overlays.length?`<div class="mk-legend">${overlays.map(o=>`<span class="${o.cls}">${esc(o.name)}</span>`).join('')}${levels.length?'<span class="fib">Fibonacci</span><span class="sr">Support / resistance</span>':''}</div>`:''}<div class="chart-axis"><span>${esc(series[0].date)}</span><span>Low ${price(lo)} · High ${price(hi)}</span><span>${esc(series.at(-1).date)}</span></div>`;
}

// Technical panel: rating, the indicators behind it, Fibonacci and support/resistance, and its past record here.
const UNIT={week:['week','weeks',26],month:['month','months',6]};
export function technical(series,unit='week'){
 const [one,many,horizon]=UNIT[unit],values=series.map(p=>p.value),a=analyse(values,{horizon,fibLookback:unit==='week'?104:24});
 return a&&{...a,unit,one,many,dates:series.map(p=>p.date),last:values.at(-1)};
}
const fmtVal=(name,v)=>v==null?'—':name.startsWith('Momentum')?pct(v):name.startsWith('RSI')?v.toFixed(0):price(v);
const SIG={1:['Buy','fund-up'],0:['Neutral',''],'-1':['Sell','fund-down']};
function ratingStrip(rating,title){return `<div class="mk-rating"><small>${esc(title)}</small><div class="mk-steps">${RATINGS.map((r,i)=>`<span class="${i===rating?'on r'+i:''}">${r}</span>`).join('')}</div></div>`}
function techPanel(t,{name}){
 if(!t)return '<p class="fine">Not enough price history yet for indicators (they need about 5 years of weekly prices).</p>';
 const n=t.now,rec=t.record,first=t.dates[60]?.slice(0,4),sr=t.sr;
 const recText=rec.count?`Since ${first}, ${name} was rated <b>${RATINGS[n.rating]}</b> in ${rec.count} ${t.many}. ${t.horizon} ${t.many} later it was higher <b>${Math.round(rec.positive*100)}%</b> of the time; the middle result was <b class="${tone(rec.median)}">${pct(rec.median)}</b>, and 8 in 10 outcomes fell between ${pct(rec.low)} and ${pct(rec.high)}.`:`No past ${t.many} with this rating to compare.`;
 return `<section class="mk-tech">${ratingStrip(n.rating,`Overall · ${t.one}ly chart, for a ${t.horizon}-${t.one} view`)}<div class="mk-subratings">${ratingStrip(n.maRating,'Moving averages')}${ratingStrip(n.oscRating,'Oscillators')}</div>
  <p class="mk-record">${recText} <span class="fine">This is history, not a forecast.</span></p>
  <details><summary>Indicators behind the rating</summary><div class="table-wrap"><table class="data-table mk-ind"><thead><tr><th>Indicator</th><th>Value</th><th>Signal</th></tr></thead><tbody>${[...n.osc,...n.ma].map(x=>`<tr><td>${esc(x.name)}</td><td>${fmtVal(x.name,x.value)}</td><td class="${SIG[x.signal][1]}">${SIG[x.signal][0]}</td></tr>`).join('')}</tbody></table></div></details>
  </section>`;
}
function rsiStrip(values){
 const w=600,h=60,pts=values.map((v,i)=>v==null?null:`${(i/(values.length-1)*w).toFixed(1)},${(h-v/100*h).toFixed(1)}`).filter(Boolean);
 return pts.length>1?`<svg class="mk-rsi" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="RSI"><rect x="0" y="${h*0.3}" width="${w}" height="${h*0.4}" class="mk-rsi-band"/><path d="M${pts.join(' L')}" vector-effect="non-scaling-stroke"/></svg><div class="chart-axis"><span>RSI 14 (above 70 stretched, below 30 washed out)</span><span>${values.at(-1)?.toFixed(0)??''}</span></div>`:'';
}
// Chart + indicators for a series on the chosen range; weekly (or monthly) bars drive the indicators.
// Interactive chart (chart-pro.mjs) on daily bars up to 2 years and weekly (or monthly) bars beyond; the
// rating panel underneath always uses weekly (or monthly) bars, to suit the 6-month review.
const pending=new Map();let chartSeq=0;
export function chartWithTech(series,{range,unit='week',name}){
 const bars=resample(series,unit),t=technical(bars,unit),days=RANGES.find(([k])=>k===range)?.[1]||366,end=series.at(-1)?.date;
 const from=end&&new Date(Date.parse(end+'T00:00:00Z')-days*86400000).toISOString().slice(0,10);
 const recent=series.filter(p=>p.date>=from),daily=days<=731&&recent.length>sliceRange(bars,days).length*3;
 const id='pro'+(++chartSeq);// Patterns need a long history: weekly bars over the full series unless there are 3+ years of daily prices.
 // Only the trailing run of genuinely daily prices counts as daily (stock series are weekly before 2 years ago).
 let k=series.length-1;while(k>0&&(Date.parse(series[k].date)-Date.parse(series[k-1].date))<=5*86400000)k--;const dailyRun=series.slice(k);
 const base=dailyRun.length>=750?{dates:dailyRun.map(b=>b.date),values:dailyRun.map(b=>b.value),unit:'day'}:{dates:bars.map(b=>b.date),values:bars.map(b=>b.value),unit};
 pending.set(id,{patternBase:base,bars:daily?series.filter(p=>p.date>=new Date(Date.parse(end+'T00:00:00Z')-Math.max(days,731)*86400000).toISOString().slice(0,10)):bars,unit:daily?'day':unit,name,visibleFrom:from});
 return {html:`${proChartMarkup(id)}${techPanel(t,{name})}`,tech:t};
}
// Charts mount once their placeholder is in the page (sheets, GreatLink detail and re-renders alike).
export function hydrateCharts(scope){for(const el of scope.querySelectorAll('[data-pro]:not([data-ready])')){const spec=pending.get(el.dataset.pro);if(!spec)continue;el.dataset.ready='1';pending.delete(el.dataset.pro);mountProChart(el,spec)}}
const spark=values=>{const d=sparkPath(values);return d?`<svg class="mk-spark ${values.at(-1)>=values[0]?'up':'down'}" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" vector-effect="non-scaling-stroke"/></svg>`:''};
const rangeButtons=active=>`<div class="greatlink-ranges" role="group" aria-label="Chart range">${RANGES.map(([key])=>`<button type="button" data-mk-range="${key}" class="${key===active?'active':''}">${key}</button>`).join('')}</div>`;
const tiles=r=>`<div class="greatlink-tiles">${[['1 MONTH',r.m1],['6 MONTHS',r.m6],['YTD',r.ytd],['1 YEAR',r.y1],['3 YEARS',r.y3],['5 YEARS',r.y5]].map(([k,v])=>`<div><small>${k}</small><strong class="${tone(v)}">${pct(v)}</strong></div>`).join('')}</div>`;
function holdingBars(holdings,{aliases,symbols}){
 if(!holdings?.length)return '<p class="fine">No holdings published for this fund.</p>';
 const max=Math.max(...holdings.map(h=>h.weight),1);
 return `<ol class="mk-holdings">${holdings.map(h=>{const symbol=symbolFor(h.name,aliases,symbols),row=symbol&&symbols.find(s=>s.s===symbol);
  return `<li><span class="mk-hname">${symbol?`<button type="button" class="link-button" data-symbol="${esc(symbol)}">${esc(h.name)}</button>`:esc(h.name)}${h.sector?`<small>${esc(h.sector)}</small>`:''}</span><span class="mk-bar"><i style="width:${(h.weight/max*100).toFixed(1)}%"></i></span><b>${h.weight.toFixed(2)}%</b>${row?`<span class="mk-hchg ${tone(row.y1)}" title="1-year change">${pct(row.y1,0)}</span>${spark(row.spark)}`:'<span></span><span></span>'}</li>`}).join('')}</ol>`;
}

// Each priced holding's weekly rating, weighted by its share of the fund.
async function lookThrough(holdings,{aliases,symbols,load}){
 const rows=await Promise.all((holdings||[]).map(async h=>{const s=symbolFor(h.name,aliases,symbols);if(!s)return {...h,score:null};
  try{const item=await load(s),weekly=resample([...item.weekly.t.map((d,i)=>({date:d,value:item.weekly.c[i]})).filter(p=>p.date<item.daily.t[0]),...item.daily.t.map((d,i)=>({date:d,value:item.daily.c[i]}))],'week').map(p=>p.value);
   const r=rate(weekly);return {...h,symbol:s,score:r?r.score:null,rating:r?.rating}}catch{return {...h,score:null}}}));
 return {rows,summary:weightedRating(rows)};
}
function lookThroughMarkup(lt,total){
 if(!lt?.summary)return '';
 return `<section class="mk-tech">${ratingStrip(lt.summary.rating,`Holdings look-through · ${lt.summary.covered.toFixed(0)}% of the fund${total?` (of ${total.toFixed(0)}% in the top 10)`:''} has stock prices`)}<p class="fine">${lt.rows.filter(r=>r.rating!=null).map(r=>`${esc(r.name)}: <b>${RATINGS[r.rating]}</b>`).join(' · ')}</p></section>`;
}
// Which news themes a fund or stock belongs to, from its name and sector (for the AI review's headlines).
const THEME_WORDS=[['technology',/tech|semicond|software|digital|innovation|artificial|\bai\b|nvidia|apple|microsoft|alphabet|amazon|meta|broadcom|tsmc|nasdaq/i],['China and Hong Kong',/china|hong kong|greater china|hang seng/i],['India',/india/i],['Japan',/japan|nikkei/i],['Singapore stocks',/singapore|sgx|straits|dbs|ocbc|uob/i],['Southeast Asia',/asean|vietnam|indonesia|thai|malaysia|philippine/i],['Europe',/europe|euro|dax|ftse/i],['US stocks',/\bus\b|america|s&p|dow|russell/i],['emerging markets',/emerging/i],['bonds and interest rates',/bond|income|fixed|treasury|credit|duration/i],['gold',/gold/i],['oil and energy',/oil|energy/i],['healthcare',/health|pharma|bio/i],['property',/real estate|reit|property/i]];
export const themesFor=text=>THEME_WORDS.filter(([,rx])=>rx.test(text||'')).map(([t])=>t);
const VERDICT_TONE={'Suitable to consider':'fund-up','Consider with caution':'','Not suitable now':'fund-down','No client chosen':''};
function reviewMarkup(r){
 const li=a=>`<ul>${(a||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
 return `<div class="mk-review-out"><p><span class="mk-impact">${esc(r.review.stance)}</span> ${esc(r.review.outlook_6m)}</p><div class="mk-levels"><div><h4>What drives it</h4>${li(r.review.drivers)}</div><div><h4>Risks</h4>${li(r.review.risks)}</div></div><h4>Watch before the next review</h4>${li(r.review.watch)}
  <h4>Client fit · <span class="${VERDICT_TONE[r.review.verdict]}">${esc(r.review.verdict)}</span></h4><p>${esc(r.review.client_fit)}</p><h4>Talking points</h4>${li(r.review.talking_points)}
  <p class="fine">Draft by ${esc(r.model)} from the facts above${r.usage?` (${r.usage.input_tokens+r.usage.output_tokens} tokens)`:''}. Ratings and track records describe the past and are not forecasts. You remain responsible for suitability under the Financial Advisers Act.</p><button type="button" class="secondary" data-review-copy>Copy review</button></div>`;
}
// ---------- the tab ----------
export async function mountFundsHub(outer,{getToken,records=[],onSave=null}){
 // A fresh host each mount, so listeners never pile up on the shared <main>.
 outer.innerHTML='<div class="mk-hub"></div>';const root=outer.firstElementChild;
 new MutationObserver(()=>hydrateCharts(root)).observe(root,{childList:true,subtree:true});
 const state={headlines:undefined,macro:null,macroError:'',tab:remember('alfred.funds.tab')||'markets',group:'Indices',search:'',index:null,indexError:'',ifast:null,ifastError:'',ifastQuery:'',ifastAsset:'Equity',ifastSort:'y1',fund:null,symbol:null,range:'1Y'};
 if(!TABS.some(([k])=>k===state.tab))state.tab='markets';
 const authed=async path=>{let token;try{token=await getToken()}catch(error){throw Error('Sign in to Cloud Sync in Settings to load market data. '+error.message)}
  const response=await fetch(path,{headers:{Authorization:'Bearer '+token}});const body=await response.json().catch(()=>({}));if(!response.ok)throw Error(body.error||`HTTP ${response.status}`);return body};
 const symbolMemo=new Map(),loadSymbol=s=>{if(!symbolMemo.has(s))symbolMemo.set(s,authed('./api/markets/symbol?s='+encodeURIComponent(s)).catch(e=>{symbolMemo.delete(s);throw e}));return symbolMemo.get(s)};
 const loadIndex=async()=>{if(state.index||state.indexError)return;try{state.index=await authed('./api/markets/index')}catch(error){state.indexError=error.message}};
 const aliases=()=>state.index?.aliases||{},symbols=()=>state.index?.symbols||[];
 const loadHeadlines=async()=>{if(state.headlines!==undefined)return state.headlines;try{state.headlines=(await authed('./api/news/headlines')).items||[]}catch{state.headlines=[]}return state.headlines};
 const people=()=>(records||[]).filter(r=>['client','lead'].includes(r.kind)&&r.name).sort((a,b)=>a.name.localeCompare(b.name));
 // AI 6-month review panel, shared by every fund and stock sheet. subject() builds the facts when asked.
 const reviewPanel=()=>`<section class="mk-tech mk-review" id="mkReview"><h4>AI 6-month review</h4>${aiReady(aiSettings(records))?`<form id="mkReviewForm" class="form-grid"><label>Client (optional)<select name="client"><option value="">No client: fund view only</option>${people().map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label><label>Risk profile (if not on record)<input name="riskProfile" maxlength="40" placeholder="e.g. Balanced"></label><label>Horizon (years)<input name="horizonYears" type="number" min="1" max="40"></label><label>Amount (S$)<input name="amountSgd" type="number" min="0" step="100"></label><div class="form-actions"><button type="submit" class="primary">Write review</button><button type="button" class="secondary" data-review-preview>What will be sent</button></div></form><pre class="mk-review-preview" hidden></pre><div id="mkReviewOut"></div>`:'<p class="fine">Turn on AI under G.T.R. → AI settings (your own Anthropic key) to get a written 6-month review with a client-fit draft. Client names never leave this device.</p>'}</section>`;
 async function subjectFacts(base){
  const [headlines]=await Promise.all([loadHeadlines(),loadMacro()]),themes=themesFor(`${base.name} ${base.sector||''} ${(base.holdings||[]).map(h=>h.name).join(' ')}`);
  const news=headlines.filter(h=>h.relevant!==false&&(h.themes||[]).some(t=>themes.includes(t))).slice(0,12).map(h=>({title:h.title,source:h.source,published:String(h.published||'').slice(0,10),themes:h.themes}));
  const soon=(state.macro?.upcoming||[]).filter(e=>e.impact==='High').slice(0,15).map(e=>({at:e.at,country:e.country,title:e.title,forecast:e.forecast,previous:e.previous}));
  const reactions=Object.values(state.macro?.families||{}).map(f=>({event:f.label,next:f.next,...(base.series?eventReaction(base.series,f.dates)||{}:{})})).filter(x=>x.n);
  return fundFacts({...base,reactions,upcoming:soon,headlines:news,extraFacts:{themes}});
 }
 function bindReview(subject){
  const form=root.querySelector('#mkReviewForm');if(!form)return;const out=root.querySelector('#mkReviewOut'),pre=root.querySelector('.mk-review-preview');
  const args=async()=>{const v=Object.fromEntries(new FormData(form)),client=people().find(p=>p.id===v.client)||null;return {fund:await subject(),client,records,today:new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Singapore'}),extra:{riskProfile:v.riskProfile||null,horizonYears:Number(v.horizonYears)||null,amountSgd:Number(v.amountSgd)||null},settings:aiSettings(records)}};
  root.querySelector('[data-review-preview]').onclick=async()=>{const a=await args(),{facts,body}=reviewPayload(a);pre.textContent=`Model: ${body.model}\n\n${JSON.stringify(facts,null,1)}`;pre.hidden=!pre.hidden};
  form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector('[type=submit]');btn.disabled=true;out.innerHTML='<p class="fine">Writing the review… (about 20 seconds)</p>';
   try{const r=await runReview(await args());out.innerHTML=reviewMarkup(r);out.querySelector('[data-review-copy]').onclick=()=>{const v=r.review;navigator.clipboard?.writeText([`Outlook (6 months, ${v.stance}): ${v.outlook_6m}`,`Drivers:\n- ${v.drivers.join('\n- ')}`,`Risks:\n- ${v.risks.join('\n- ')}`,`Watch:\n- ${v.watch.join('\n- ')}`,`Client fit (${v.verdict}): ${v.client_fit}`,`Talking points:\n- ${v.talking_points.join('\n- ')}`].join('\n\n'))}}
   catch(error){out.innerHTML=`<p class="error" role="alert">${esc(error.message)}</p>`}finally{btn.disabled=false}};
 }
 const loadMacro=async()=>{if(state.macro||state.macroError)return;try{state.macro=await authed('./api/markets/macro')}catch(error){state.macroError=error.message}};
 // "Around big announcements": this series' own past reactions to each tracked event family.
 const reactionMarkup=(series,name)=>{const fams=state.macro?.families;if(!fams)return '';const rows=Object.values(fams).map(f=>({f,r:eventReaction(series,f.dates)})).filter(x=>x.r);
  if(!rows.length)return '';return `<section class="mk-tech"><h4>Around big announcements</h4><div class="table-wrap"><table class="data-table mk-ind"><thead><tr><th>Event</th><th>Times</th><th>Typical move that day</th><th>Up 5 days later</th><th>Next</th></tr></thead><tbody>${rows.map(({f,r})=>`<tr><td>${esc(f.label)}</td><td>${r.n}</td><td>±${(r.avgAbsDay*100).toFixed(1)}%</td><td>${r.up5==null?'—':Math.round(r.up5*100)+'%'}</td><td>${esc(f.next||'—')}</td></tr>`).join('')}</tbody></table></div><p class="fine">How ${esc(name)} moved on past announcement days (close before to close after). CPI and jobs-report history builds up from 29 Oct 2026, when G.T.R. started keeping the calendar.</p></section>`};

 function shell(body){root.innerHTML=`<div class="section-head"><div><span class="eyebrow">RESEARCH</span><h2>Funds & markets</h2><p>Indices, stocks, GreatLink and iFAST funds in one place.</p></div></div><nav class="mk-tabs" role="tablist">${TABS.map(([k,l])=>`<button type="button" role="tab" data-mk-tab="${k}" aria-selected="${k===state.tab}" class="${k===state.tab?'active':''}">${l}</button>`).join('')}</nav><div id="mkBody">${body}</div><dialog class="mk-sheet" id="mkSheet"></dialog>`;
  root.querySelectorAll('[data-mk-tab]').forEach(b=>b.onclick=()=>{state.tab=b.dataset.mkTab;remember('alfred.funds.tab',state.tab);render()});}

 // Calendar of upcoming announcements, in Singapore time, with how markets reacted to the same event before.
 function calendarMarkup(){
  if(state.macroError)return `<div class="card"><p class="error" role="alert">Calendar unavailable: ${esc(state.macroError)}</p></div>`;
  if(!state.macro)return '<div class="card skel" aria-busy="true"><span class="sr-only">Loading the economic calendar…</span><i></i><i></i><i></i></div>';
  const m=state.macro,byDay=new Map();for(const e of m.upcoming){const d=new Date(e.at).toLocaleDateString('en-SG',{timeZone:'Asia/Singapore',weekday:'short',day:'numeric',month:'short'});if(!byDay.has(d))byDay.set(d,[]);byDay.get(d).push(e)}
  const fam=k=>m.families?.[k],reaction=k=>{const f=fam(k);if(!f?.assets?.length)return '';const a=f.assets;return `<div class="mk-react">${a.slice(0,5).map(x=>`<span title="${x.n} past events">${esc(x.label)} <b>±${(x.avg_abs_day*100).toFixed(1)}%</b></span>`).join('')}</div>`};
  return `<section class="card"><div class="home-card-head"><div><span class="eyebrow">ECONOMIC CALENDAR · SINGAPORE TIME</span><h3>What's coming up</h3><p class="fine">High and medium impact announcements. Under each tracked event: how big markets typically moved on the day, the last ${m.families?.fomc?.assets?.[0]?.n||'few'} times.</p></div></div>
   ${[...byDay].map(([d,list])=>`<h4 class="mk-cal-day">${esc(d)}</h4><ul class="mk-cal">${list.map(e=>`<li class="${e.impact==='High'?'high':''}"><time>${new Date(e.at).toLocaleTimeString('en-SG',{timeZone:'Asia/Singapore',hour:'numeric',minute:'2-digit'})}</time><div><b>${esc(e.country)}</b> · ${esc(e.title)} <span class="mk-impact">${esc(e.impact)}</span>${e.forecast||e.previous?`<small>Forecast ${esc(e.forecast||'—')} · previous ${esc(e.previous||'—')}</small>`:''}${e.family?reaction(e.family):''}</div></li>`).join('')}</ul>`).join('')||'<p class="fine">No high or medium impact announcements in the next few days.</p>'}
   <h4>Past reactions</h4><div class="table-wrap"><table class="data-table mk-ind"><thead><tr><th>Event</th><th>Market</th><th>Times</th><th>Typical move that day</th><th>Up that day</th><th>Up 5 days later</th></tr></thead><tbody>${Object.values(m.families||{}).flatMap(f=>f.assets.map((a,i)=>`<tr><td>${i?'':esc(f.label)}</td><td>${esc(a.label)}</td><td>${a.n}</td><td>±${(a.avg_abs_day*100).toFixed(2)}%</td><td>${Math.round(a.up_day*100)}%</td><td>${a.up_5d==null?'—':Math.round(a.up_5d*100)+'%'}</td></tr>`)).join('')||'<tr><td colspan="6">Reactions appear once events have happened.</td></tr>'}</tbody></table></div>
   <p class="fine">Calendar: ForexFactory · Fed decisions: federalreserve.gov · prices: Yahoo Finance. Updated ${esc(new Date(m.generated_at).toLocaleString('en-SG'))}.</p></section>`;
 }
 // Markets list
 function marketsMarkup(){
  if(state.indexError)return `<div class="card"><p class="error" role="alert">Market prices unavailable: ${esc(state.indexError)}</p></div>`;
  if(!state.index)return '<div class="card skel" aria-busy="true"><span class="sr-only">Loading market prices…</span><i></i><i></i><i></i></div>';
  const groups=[...new Set(symbols().map(r=>r.group))],q=state.search.trim().toLowerCase();
  const rows=symbols().filter(r=>q?(r.name+' '+r.s).toLowerCase().includes(q):r.group===state.group);
  return `<section class="card"><div class="greatlink-toolbar"><label>Search<input id="mkSearch" type="search" placeholder="S&P 500, Nvidia, oil…" value="${esc(state.search)}"></label><div class="greatlink-filters">${groups.map(g=>`<button type="button" data-mk-group="${esc(g)}" class="${g===state.group&&!q?'active':''}">${esc(g)}</button>`).join('')}</div></div>
   <div class="table-wrap"><table class="data-table mk-table"><thead><tr><th>Name</th><th>Last</th><th>1D</th><th>1M</th><th>YTD</th><th>1Y</th><th>3 months</th></tr></thead><tbody>${rows.map(r=>`<tr><td><button type="button" class="link-button" data-symbol="${esc(r.s)}">${esc(r.name)}</button><small>${esc(r.s)}</small></td><td>${price(r.last)}</td><td class="${tone(r.d1)}">${pct(r.d1)}</td><td class="${tone(r.m1)}">${pct(r.m1)}</td><td class="${tone(r.ytd)}">${pct(r.ytd)}</td><td class="${tone(r.y1)}">${pct(r.y1)}</td><td>${spark(r.spark)}</td></tr>`).join('')||'<tr><td colspan="7">Nothing matches.</td></tr>'}</tbody></table></div>
   <p class="fine">Prices from Yahoo Finance (last refreshed ${esc(new Date(state.index.generated_at).toLocaleString('en-SG'))}). Daily closing prices, not live quotes. Updated every day at about <b>7:30 am</b> and <b>5:30 pm</b> (Singapore time).</p></section>`;
 }
 // iFAST list + detail
 function ifastMarkup(){
  if(state.ifastError)return `<div class="card"><p class="error" role="alert">iFAST fund list unavailable: ${esc(state.ifastError)}</p></div>`;
  if(!state.ifast)return '<div class="card skel" aria-busy="true"><span class="sr-only">Loading 2,600+ iFAST funds…</span><i></i><i></i><i></i></div>';
  const q=state.ifastQuery.trim().toLowerCase(),assets=['All',...new Set(state.ifast.funds.map(f=>f.asset).filter(Boolean))];
  const list=state.ifast.funds.filter(f=>(state.ifastAsset==='All'||f.asset===state.ifastAsset)&&(!q||`${f.name} ${f.manager} ${f.sector} ${f.region}`.toLowerCase().includes(q))).sort((a,b)=>(b[state.ifastSort]??-1e9)-(a[state.ifastSort]??-1e9));
  return `<section class="card"><div class="greatlink-toolbar"><label>Search iFAST funds<input id="ifSearch" type="search" placeholder="Fund, manager or theme (e.g. technology)" value="${esc(state.ifastQuery)}"></label><div class="greatlink-filters">${assets.map(a=>`<button type="button" data-if-asset="${esc(a)}" class="${a===state.ifastAsset?'active':''}">${esc(a)}</button>`).join('')}</div></div>
   <div class="table-wrap"><table class="data-table mk-table"><thead><tr><th>Fund</th>${[['ytd','YTD'],['y1','1Y'],['y3','3Y p.a.'],['y5','5Y p.a.']].map(([k,l])=>`<th><button type="button" class="link-button" data-if-sort="${k}">${l}${state.ifastSort===k?' ▼':''}</button></th>`).join('')}<th>Risk</th></tr></thead><tbody>${list.slice(0,60).map(f=>`<tr><td><button type="button" class="link-button" data-ifast="${esc(f.id)}">${esc(f.name)}</button><small>${esc(f.manager)} · ${esc([f.sector,f.region].filter(Boolean).join(' · '))}</small></td>${['ytd','y1','y3','y5'].map(k=>`<td class="${tone(f[k])}">${f[k]==null?'—':`${f[k]>=0?'+':''}${f[k].toFixed(1)}%`}</td>`).join('')}<td>${f.risk??'—'}</td></tr>`).join('')||'<tr><td colspan="6">No funds match.</td></tr>'}</tbody></table></div>
   <p class="fine">${list.length.toLocaleString('en-SG')} of ${state.ifast.funds.length.toLocaleString('en-SG')} funds${list.length>60?' · showing the top 60, narrow the search to see others':''}. Source: FSMOne (iFAST) website data; FSMOne returns are its own calculation.</p></section>`;
 }
 async function openIfast(id){
  const sheet=root.querySelector('#mkSheet');sheet.innerHTML='<div class="card skel" aria-busy="true"><span class="sr-only">Loading fund factsheet…</span><i></i><i></i><i></i></div>';if(!sheet.open)sheet.showModal();
  state.look=null;try{state.fund=await authed('./api/ifast/fund?id='+encodeURIComponent(id))}catch(error){sheet.innerHTML=`<div class="card"><p class="error">${esc(error.message)}</p><button class="secondary" data-mk-close>Close</button></div>`;return}
  await loadMacro();drawFund();
  const fund=state.fund;state.look=await lookThrough(fund.holdings,{aliases:aliases(),symbols:symbols(),load:loadSymbol});
  if(state.fund===fund){const box=root.querySelector('#mkLook');if(box)box.innerHTML=lookThroughMarkup(state.look,fund.holdingsTotal)||'<p class="fine">None of the top holdings has stock prices yet.</p>'}
 }
 function drawFund(){
  const f=state.fund,sheet=root.querySelector('#mkSheet'),series=f.prices.map(p=>({date:p.date,value:p.nav})),days=RANGES.find(([k])=>k===state.range)?.[1];
  sheet.innerHTML=`<div class="mk-sheet-head"><div><span class="eyebrow">iFAST FUND · ${esc(f.sector)}</span><h3>${esc(f.name)}</h3><p class="fine">Managed by <b>${esc(f.manager)}</b>${f.launched?` · launched ${esc(f.launched)}`:''}${f.fundSize?` · size ${esc(f.fundSizeCurrency)} ${f.fundSize.toLocaleString('en-SG')}m`:''}${f.risk?` · ${esc(f.risk)}`:''}${f.annualCharge!=null?` · annual charge ${f.annualCharge}%`:''}</p></div><button type="button" class="secondary" data-mk-close>Close</button></div>
   ${tiles(returnsOf(series))}${rangeButtons(state.range)}${chartWithTech(series,{range:state.range,name:f.name}).html}
   ${reactionMarkup(series,f.name)}<div id="mkLook">${state.look?lookThroughMarkup(state.look,f.holdingsTotal):'<p class="fine">Rating the holdings…</p>'}</div>
   <h4>Top 10 holdings${f.holdingsDate?` · as at ${esc(f.holdingsDate)}`:''}${f.holdingsTotal?` · ${f.holdingsTotal.toFixed(1)}% of the fund`:''}</h4>${holdingBars(f.holdings,{aliases:aliases(),symbols:symbols()})}
   ${reviewPanel()}<p class="fine">Tap a holding with a chart to see its price. ${esc(f.source)}, fetched ${esc(new Date(f.fetched_at).toLocaleString('en-SG'))}. Past performance is not a guide to the future.</p>`;
  sheet.querySelectorAll('[data-mk-range]').forEach(b=>b.onclick=()=>{state.range=b.dataset.mkRange;drawFund()});
  bindReview(()=>subjectFacts({kind:'iFAST unit trust',name:f.name,manager:f.manager,sector:f.sector,currency:f.currency,series,returns:returnsOf(series),tech:technical(resample(series,'week'),'week'),lookThrough:state.look?.summary?{rating:RATINGS[state.look.summary.rating],coveredPercent:Math.round(state.look.summary.covered),holdings:state.look.rows.filter(r=>r.rating!=null).map(r=>({name:r.name,rating:RATINGS[r.rating]}))}:null,holdings:f.holdings,holdingsAsOf:f.holdingsDate,extraFacts:{fundSize:f.fundSize&&`${f.fundSizeCurrency} ${f.fundSize}m`,risk:f.risk,annualChargePct:f.annualCharge,launched:f.launched}}));
 }
 async function openSymbol(s){
  const sheet=root.querySelector('#mkSheet'),back=state.fund&&sheet.open?state.fund:null;sheet.innerHTML='<div class="card skel" aria-busy="true"><span class="sr-only">Loading prices…</span><i></i><i></i><i></i></div>';if(!sheet.open)sheet.showModal();
  let item;try{item=await loadSymbol(s)}catch(error){sheet.innerHTML=`<div class="card"><p class="error">${esc(error.message)}</p><button class="secondary" data-mk-close>Close</button></div>`;return}
  const daily=item.daily.t.map((d,i)=>({date:d,value:item.daily.c[i],o:item.daily.o[i],h:item.daily.h[i],l:item.daily.l[i]})).filter(p=>Number.isFinite(p.value)),weekly=item.weekly.t.map((d,i)=>({date:d,value:item.weekly.c[i]})).filter(p=>Number.isFinite(p.value));
  const full=[...weekly.filter(p=>p.date<daily[0].date),...daily];await loadMacro();
  const draw=()=>{
   sheet.innerHTML=`<div class="mk-sheet-head"><div><span class="eyebrow">${esc(item.group)} · ${esc(item.s)}</span><h3>${esc(item.name)}</h3><p class="fine">Last close ${price(daily.at(-1).value)} on ${esc(daily.at(-1).date)}</p></div><div class="form-actions">${back?'<button type="button" class="secondary" data-mk-back>Back to fund</button>':''}<button type="button" class="secondary" data-mk-close>Close</button></div></div>
    ${tiles(returnsOf(full))}${rangeButtons(state.range)}${chartWithTech(full,{range:state.range,name:item.name}).html}${reactionMarkup(daily,item.name)}${reviewPanel()}<p class="fine">Daily closes for 2 years, weekly before that (Yahoo Finance). Ratings use weekly bars to suit a 6-month review.</p>`;
   sheet.querySelectorAll('[data-mk-range]').forEach(b=>b.onclick=()=>{state.range=b.dataset.mkRange;draw()});
   sheet.querySelector('[data-mk-back]')?.addEventListener('click',()=>{state.fund=back;drawFund()});
   bindReview(()=>subjectFacts({kind:item.group==='Indices'?'market index':item.group==='ETFs'?'ETF':'stock',name:item.name,sector:item.group,series:daily,returns:returnsOf(full),tech:technical(resample(full,'week'),'week')}));};
  draw();
 }

 // GreatLink review: history from the bundled files, managers and holdings from the GE report.
 async function openGreatLinkReview(name){
  const sheet=root.querySelector('#mkSheet');sheet.innerHTML='<div class="card">Gathering the fund\'s facts…</div>';if(!sheet.open)sheet.showModal();
  try{
   const [cat,hold]=await Promise.all([fetch('./data/greatlink/catalogue.json').then(r=>r.json()),fetch('./data/greatlink/holdings.json').then(r=>r.json()).catch(()=>({funds:[]}))]);
   const fund=cat.funds.find(f=>f.name===name),h=hold.funds.find(f=>f.name===name);if(!fund?.history_file)throw Error('No price history for '+name);
   const raw=(await (await fetch('./data/'+fund.history_file)).json()).series,series=raw.dates.map((d,i)=>({date:d,value:Number(raw.nav[i])})).filter(p=>p.value>0);
   const tech=technical(resample(series,'month'),'month');await loadIndex();
   const lt=h?await lookThrough(h.holdings,{aliases:aliases(),symbols:symbols(),load:loadSymbol}):null;
   sheet.innerHTML=`<div class="mk-sheet-head"><div><span class="eyebrow">GREATLINK FUND · ${esc(fund.category)}</span><h3>${esc(name)}</h3><p class="fine">${h?.managers?.length?`Managed by <b>${h.managers.map(esc).join(', ')}</b>`:''}${h?.sub_managers?.length?` · sub-manager ${h.sub_managers.map(esc).join(', ')}`:''}</p></div><button type="button" class="secondary" data-mk-close>Close</button></div>${tiles(returnsOf(series))}${tech?ratingStrip(tech.now.rating,'Overall · monthly chart, for a 6-month view'):''}${lt?lookThroughMarkup(lt):''}${reviewPanel()}`;
   bindReview(()=>subjectFacts({kind:'GreatLink ILP sub-fund (Great Eastern)',name,manager:h?.managers?.join(', ')||null,subManagers:h?.sub_managers||[],sector:fund.category,currency:'SGD',series,returns:returnsOf(series),tech,
    lookThrough:lt?.summary?{rating:RATINGS[lt.summary.rating],coveredPercent:Math.round(lt.summary.covered)}:null,holdings:h?.holdings||[],holdingsAsOf:h?.as_at,extraFacts:{holdingsOf:h?.holdings_of,latestBid:fund.bid,valuationDate:fund.valuation_date}}));
  }catch(error){sheet.innerHTML=`<div class="card"><p class="error">${esc(error.message)}</p><button class="secondary" data-mk-close>Close</button></div>`}
 }
 async function render(){
  if(state.tab==='greatlink'){shell('<div id="mkGreatLink"></div>');await loadIndex();await mountGreatLink(root.querySelector('#mkGreatLink'),{records,onSave,holdingsView:h=>holdingBars(h,{aliases:aliases(),symbols:symbols()}),techView:(rows,name)=>chartWithTech(rows,{range:'10Y',unit:'month',name}).html,lookThrough:h=>lookThrough(h,{aliases:aliases(),symbols:symbols(),load:loadSymbol}).then(lt=>lookThroughMarkup(lt))});return}
  if(state.tab==='ifast'&&!state.ifast&&!state.ifastError){shell(ifastMarkup());try{state.ifast=await authed('./api/ifast/list')}catch(error){state.ifastError=error.message}if(state.tab!=='ifast')return;loadIndex()}
  if(state.tab==='calendar'){if(!state.macro&&!state.macroError){shell(calendarMarkup());await loadMacro();if(state.tab!=='calendar')return}shell(calendarMarkup());return}
  if(state.tab==='markets'&&!state.index&&!state.indexError){shell(marketsMarkup());await loadIndex();if(state.tab!=='markets')return}
  shell(state.tab==='ifast'?ifastMarkup():marketsMarkup());
  const search=root.querySelector('#mkSearch');if(search)search.oninput=e=>{state.search=e.target.value;const pos=e.target.selectionStart;render();const again=root.querySelector('#mkSearch');again.focus();again.setSelectionRange(pos,pos)};
  root.querySelectorAll('[data-mk-group]').forEach(b=>b.onclick=()=>{state.group=b.dataset.mkGroup;state.search='';render()});
  const ifs=root.querySelector('#ifSearch');if(ifs)ifs.oninput=e=>{state.ifastQuery=e.target.value;const pos=e.target.selectionStart;render();const again=root.querySelector('#ifSearch');again.focus();again.setSelectionRange(pos,pos)};
  root.querySelectorAll('[data-if-asset]').forEach(b=>b.onclick=()=>{state.ifastAsset=b.dataset.ifAsset;render()});
  root.querySelectorAll('[data-if-sort]').forEach(b=>b.onclick=()=>{state.ifastSort=b.dataset.ifSort;render()});
 }
 // One listener for chart links anywhere in the tab, including inside the GreatLink page and the sheet.
 root.addEventListener('click',e=>{
  const gl=e.target.closest('[data-review-gl]');if(gl){e.preventDefault();openGreatLinkReview(gl.dataset.reviewGl);return}
  const sym=e.target.closest('[data-symbol]'),fund=e.target.closest('[data-ifast]'),close=e.target.closest('[data-mk-close]');
  if(sym){e.preventDefault();openSymbol(sym.dataset.symbol)}else if(fund){e.preventDefault();openIfast(fund.dataset.ifast)}
  else if(close){const sheet=root.querySelector('#mkSheet');state.fund=null;sheet.close()}
 });
 await render();
}

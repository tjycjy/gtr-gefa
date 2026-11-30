// Interactive price chart for the Funds tab (owner request, 29 Oct 2026: "show the current price, put the
// indicators on the graph, let me switch each one on and off, and tell me in plain words what each one says").
// Uses TradingView Lightweight Charts (Apache-2.0, vendored in vendor/lightweight-charts). Indicators are drawn
// on the bars being shown: daily bars up to 2 years, weekly beyond.
import {ema,sma,rsi,macd,bollinger,fibonacci,supportResistance,findAnalogs,analogBacktest} from './indicators.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const fmt=v=>!Number.isFinite(v)?'—':Math.abs(v)>=1000?v.toLocaleString('en-SG',{maximumFractionDigits:0}):Math.abs(v)>=10?v.toFixed(2):v.toPrecision(4);
const pct=v=>!Number.isFinite(v)?'—':`${v>=0?'+':''}${(v*100).toFixed(1)}%`;

export const TOGGLES=[
 ['ema20','EMA 20','#e0a100'],['ema50','EMA 50','#3b7ddd'],['ema200','EMA 200','#9b5de5'],['bb','Bollinger','#14a3a3'],
 ['fib','Fibonacci','#c08a2d'],['sr','Support / resistance','#6b7894'],['rsi','RSI','#00875A'],['macd','MACD','#ef7d3c'],['pattern','Similar past patterns','#d65db1'],['candles','Candles','#26a69a'],
];
const DEFAULT_ON=['ema20','ema50','sr','rsi'];
const STORE='alfred.chart.toggles';
export function savedToggles(){try{const v=JSON.parse(localStorage.getItem(STORE)||'null');if(Array.isArray(v))return new Set(v)}catch{}return new Set(DEFAULT_ON)}
function saveToggles(set){try{localStorage.setItem(STORE,JSON.stringify([...set]))}catch{}}

// Every indicator for a bar series, computed once.
export function computeIndicators(bars){
 const c=bars.map(b=>b.value);
 return {e20:ema(c,20),e50:ema(c,50),e200:ema(c,200),rsi:rsi(c),macd:macd(c),bb:bollinger(c),fib:c.length>=20?fibonacci(c,Math.min(c.length,bars.unit==='week'?104:bars.unit==='month'?24:500)):null,sr:c.length>=20?supportResistance(c.slice(-Math.min(c.length,260))):null};
}

// Plain-English readings of the latest bar: one card per indicator, with a traffic light.
export function readings(bars,ind,unit='day'){
 const n=bars.length-1,price=bars[n]?.value,u=['week','month'].includes(unit)?unit:'day',out=[];
 const avgCard=(key,len,label,word)=>{const v=ind[key][n];if(v==null)return;const above=price>v,gap=price/v-1,flat=Math.abs(gap)<0.003;
  out.push({key:{e20:'ema20',e50:'ema50',e200:'ema200'}[key],title:`${label} · ${fmt(v)}`,status:flat?'neutral':above?'good':'bad',
   reading:flat?`Price is sitting right on its ${len}-${u} average: the ${word} trend is undecided, watch which way it breaks.`:above?`Price is ${pct(gap)} above its ${len}-${u} average: the ${word} trend is up.`:`Price is ${pct(gap)} below its ${len}-${u} average: the ${word} trend is down.`,
   how:`The line is the average price of the last ${len} ${u}s. Price above the line = trend up (good). Price below = trend down. The line itself turning up or down shows the ${word} direction.`})};
 avgCard('e20',20,'EMA 20','short-term');avgCard('e50',50,'EMA 50','medium-term');avgCard('e200',200,'EMA 200','long-term');
 const e50=ind.e50[n],e200=ind.e200[n];
 if(e50!=null&&e200!=null){const card=out.find(c=>c.key==='ema200');if(card)card.reading+=e50>e200?' The 50 is above the 200: a healthy long-term setup (a "golden cross" zone).':' The 50 is below the 200: the long-term setup is weak (a "death cross" zone).'}
 const r=ind.rsi[n],r5=ind.rsi[Math.max(0,n-5)];
 if(r!=null){const rising=r5!=null&&r>r5;let status='neutral',reading;
  if(r>=70){status='warn';reading=`RSI is ${r.toFixed(0)}: overheated. It has risen fast and often cools off or pauses from here.`}
  else if(r<=30){status='warn';reading=`RSI is ${r.toFixed(0)}: oversold. It has fallen hard and often bounces from here, but can stay low in a sell-off.`}
  else if(r>=50){status=rising?'good':'neutral';reading=`RSI is ${r.toFixed(0)} and ${rising?'rising':'easing'}: buyers are in control${rising?' and getting stronger':' but losing a little steam'}.`}
  else{status=rising?'neutral':'bad';reading=`RSI is ${r.toFixed(0)} and ${rising?'rising':'falling'}: sellers have the upper hand${rising?', though buyers are starting to return':''}.`}
  out.push({key:'rsi',title:`RSI · ${r.toFixed(0)}`,status,reading,how:'RSI (0 to 100) compares recent gains with recent losses. RSI going up = buyers getting stronger (good). Above 70 = overheated, may pull back. Below 30 = oversold, may bounce. Around 50 = balanced.'})}
 const m=ind.macd.line[n],s=ind.macd.signal[n],h=ind.macd.hist[n],h1=ind.macd.hist[n-1];
 if(m!=null&&s!=null){const up=m>s,grow=h1!=null&&Math.abs(h)>Math.abs(h1);
  out.push({key:'macd',title:`MACD · ${up?'above':'below'} signal`,status:up?'good':'bad',reading:up?`Momentum is improving${grow?' and speeding up':' but the push is slowing'}.`:`Momentum is fading${grow?' and the fall is speeding up':', but the selling is slowing'}.`,
   how:'MACD measures momentum. When the MACD line (orange) is above its signal line (grey) and the bars are green, momentum is up (good). Crossing below = momentum turning down. Bars shrinking = the move is losing force.'})}
 const up=ind.bb.upper[n],lo=ind.bb.lower[n];
 if(up!=null&&lo!=null){const pos=(price-lo)/(up-lo);let status='neutral',reading;
  if(pos>1){status='warn';reading='Price is above its normal range: stretched, often pauses or pulls back.'}
  else if(pos<0){status='warn';reading='Price is below its normal range: unusually cheap versus recent prices, often snaps back.'}
  else reading=`Price sits ${Math.round(pos*100)}% of the way up its normal range (${fmt(lo)} to ${fmt(up)}).`;
  out.push({key:'bb',title:'Bollinger Bands',status,reading,how:`The shaded lines mark the normal range: the 20-${u} average ± 2 standard deviations. Near the top = stretched. Near the bottom = cheap versus recent prices. Bands squeezing tight often come before a big move.`})}
 if(ind.fib){const lv=ind.fib.levels,below=[...lv].filter(l=>l.price<=price).sort((a,b)=>b.price-a.price)[0],above=[...lv].filter(l=>l.price>price).sort((a,b)=>a.price-b.price)[0];
  const depth=ind.fib.trend==='up'?(ind.fib.high-price)/(ind.fib.high-ind.fib.low):(price-ind.fib.low)/(ind.fib.high-ind.fib.low);
  const status=ind.fib.trend==='up'?(depth<0.382?'good':depth>0.618?'bad':'neutral'):(depth<0.382?'bad':'neutral');
  out.push({key:'fib',title:'Fibonacci levels',status,reading:`${ind.fib.trend==='up'?`It has given back ${Math.round(depth*100)}% of its last big rise.`:`It has recovered ${Math.round(depth*100)}% of its last big fall.`} Next level below ${below?`${fmt(below.price)} (${(below.ratio*100).toFixed(1)}%)`:'none'}, above ${above?`${fmt(above.price)} (${(above.ratio*100).toFixed(1)}%)`:'none'}.`,
   how:'After a big move, prices often pause at 38.2%, 50% or 61.8% of it. A shallow pullback (less than 38.2%) in an uptrend is healthy (good). Falling past 61.8% means the uptrend is in doubt.'})}
 if(ind.sr){const sp=ind.sr.support?.price,rp=ind.sr.resistance?.price,toS=sp?price/sp-1:null,toR=rp?rp/price-1:null;
  const status=toR!=null&&toR<0.02?'warn':toS!=null&&toS<0.03?'good':'neutral';
  out.push({key:'sr',title:'Support & resistance',status,reading:`Floor (support) ${sp?`at ${fmt(sp)}, ${pct(-toS)} away`:'none nearby'}. Ceiling (resistance) ${rp?`at ${fmt(rp)}, ${pct(toR)} away`:'none nearby: it is near its highs'}.${status==='warn'?' It is close to the ceiling, where it stalled before.':status==='good'?' It is close to the floor, where buyers stepped in before.':''}`,
   how:'Support is a price where it stopped falling before (buyers stepped in). Resistance is where it stopped rising (sellers stepped in). Breaking above resistance is a strong sign; breaking below support is a weak one.'})}
 return out;
}

// Similar past patterns on a series: strict matches first, looser ones (labelled) if too few are close.
export function patternView(dates,values,unit){
 const [window,horizon]=unit==='day'?[40,20]:unit==='month'?[12,6]:[26,13];
 let a=findAnalogs(values,{window,horizon,minCorr:0.75}),loose=false;
 if(a.matches.length<3){const b=findAnalogs(values,{window,horizon,minCorr:0.55});if(b.matches.length>a.matches.length){a=b;loose=true}}
 const step=unit==='day'?1:unit==='month'?30:7,future=[];let d=new Date(dates.at(-1)+'T00:00:00Z');
 while(future.length<horizon){d=new Date(d.getTime()+step*86400000);if(unit==='day'&&[0,6].includes(d.getUTCDay()))continue;future.push(d.toISOString().slice(0,10))}
 return {...a,loose,unit,dates:[dates.at(-1),...future],from:dates,test:analogBacktest(values,{window,horizon,minCorr:loose?0.55:0.75})};
}
export function patternCard(p,name,last){
 const u=p.unit==='day'?'trading days':p.unit==='month'?'months':'weeks',n=p.matches.length;
 if(!n)return {key:'pattern',title:'Similar past patterns',status:'neutral',reading:`No past stretch of ${name} looks enough like the last ${p.window} ${u}, so there is nothing reliable to compare with right now.`,how:patternHow(p)};
 const med=p.medianAfter,status=p.up/n>=0.7&&med>0?'good':p.up/n<=0.3&&med<0?'bad':'neutral',when=p.matches.map(m=>p.from[m.end]?.slice(0,7)).join(', ');
 return {key:'pattern',title:`Similar past patterns · ${n} found`,status,
  reading:`${p.loose?'Loose matches only. ':''}The last ${p.window} ${u} look most like ${when}. After those, ${p.up} of ${n} went higher over the next ${p.horizon} ${u}; the middle path ends ${med>=0?'+':''}${(med*100).toFixed(1)}% (about ${fmt(last*(1+med))}).${p.test.total?` Tested on earlier dates of this chart, this method called the direction right ${p.test.right} of ${p.test.total} times (${Math.round(p.test.rate*100)}%).`:''}`,how:patternHow(p)};
}
const patternHow=p=>`The pink lines replay what happened after past stretches that had a similar shape (similarity ${p.loose?'0.55':'0.75'} or more, out of 1). The bold dashed line is their middle path. It is history repeating, not a promise: a score near 50% means the patterns are no better than a coin toss on this chart.`;
const DRAW_KEY=name=>'alfred.chart.draw.'+name;
function loadDrawings(name){try{return JSON.parse(localStorage.getItem(DRAW_KEY(name))||'[]')}catch{return []}}
function saveDrawings(name,list){try{localStorage.setItem(DRAW_KEY(name),JSON.stringify(list))}catch{}}
const dayDiff=(a,b)=>(Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000;
// A trend line through two clicked points, extended to the last date shown.
export function trendPoints(a,b,lastDate){
 const [p,q]=a.t<=b.t?[a,b]:[b,a];if(p.t===q.t)return [];const slope=(q.p-p.p)/dayDiff(p.t,q.t);
 const pts=[{time:p.t,value:p.p},{time:q.t,value:q.p}];if(lastDate>q.t)pts.push({time:lastDate,value:q.p+slope*dayDiff(q.t,lastDate)});return pts;
}
function theme(){
 const dark=document.documentElement.dataset.theme==='dark'||(document.documentElement.dataset.theme!=='light'&&matchMedia?.('(prefers-color-scheme: dark)').matches);
 return dark?{text:'#c9c3d3',grid:'rgba(255,255,255,.06)',border:'rgba(255,255,255,.14)',up:'#2fc29b',down:'#ff6f87',area:'rgba(47,194,155,.12)',areaDown:'rgba(255,111,135,.12)'}:{text:'#4d5470',grid:'rgba(31,35,40,.06)',border:'rgba(31,35,40,.14)',up:'#0b9b7c',down:'#d75d76',area:'rgba(11,155,124,.10)',areaDown:'rgba(215,93,118,.10)'};
}
const time=d=>d; // 'YYYY-MM-DD' strings are business days for Lightweight Charts

let lib=null;
async function loadLib(){if(!lib)lib=import('./vendor/lightweight-charts/lightweight-charts.standalone.production.mjs');return lib}

// Markup placeholder; mountProChart() fills it once it is in the page.
export function proChartMarkup(id){
 const on=savedToggles();
 return `<div class="pro-chart" data-pro="${esc(id)}"><div class="pro-toggles" role="group" aria-label="Indicators">${TOGGLES.map(([k,l,c])=>`<button type="button" data-pro-toggle="${k}" aria-pressed="${on.has(k)}" class="${on.has(k)?'on':''}" style="--c:${c}">${esc(l)}</button>`).join('')}</div><div class="pro-draw" role="group" aria-label="Drawing"><button type="button" data-pro-draw="trend">✎ Trend line</button><button type="button" data-pro-draw="level">― Price level</button><button type="button" data-pro-draw="clear">Clear my lines</button><span class="pro-hint" aria-live="polite"></span></div><div class="pro-wrap"><div class="pro-legend" aria-live="polite"></div><div class="pro-canvas"></div></div><div class="pro-guide"></div></div>`;
}

const mounted=new Set();
// bars: [{date,value,o?,h?,l?}] ascending; visibleFrom: first date to show.
export async function mountProChart(el,{bars,unit='day',name='',visibleFrom=null,patternBase=null}){
 for(const m of [...mounted])if(!m.el.isConnected){m.chart.remove();mounted.delete(m)}
 const canvas=el.querySelector('.pro-canvas'),legend=el.querySelector('.pro-legend'),guide=el.querySelector('.pro-guide');
 let L;try{L=await loadLib()}catch{canvas.innerHTML='<p class="fine">The interactive chart could not load (offline?).</p>';return}
 bars.unit=unit;const ind=computeIndicators(bars),on=savedToggles(),t=theme(),hasOhlc=unit==='day'&&bars.some(b=>Number.isFinite(b.o)&&Number.isFinite(b.h));
 let current=null,pattern=null,drawMode=null,firstPoint=null,drawings=loadDrawings(name);
 const getPattern=()=>{if(!pattern){const base=patternBase||{dates:bars.map(b=>b.date),values:bars.map(b=>b.value),unit};pattern=patternView(base.dates,base.values,base.unit)}return pattern};
 const hint=el.querySelector('.pro-hint');
 function build(){
  if(current){current.chart.remove();mounted.delete(current)}
  canvas.innerHTML='';
  const chart=L.createChart(canvas,{autoSize:true,layout:{background:{type:'solid',color:'transparent'},textColor:t.text,fontSize:11,attributionLogo:true,panes:{separatorColor:t.border}},
   grid:{vertLines:{color:t.grid},horzLines:{color:t.grid}},rightPriceScale:{borderColor:t.border},timeScale:{borderColor:t.border,timeVisible:false},crosshair:{mode:L.CrosshairMode.Normal},
   handleScale:{axisPressedMouseMove:true},localization:{priceFormatter:fmt}});
  const upTrend=bars.at(-1).value>=(bars.find(b=>!visibleFrom||b.date>=visibleFrom)||bars[0]).value;
  const main=on.has('candles')&&hasOhlc?chart.addSeries(L.CandlestickSeries,{upColor:t.up,downColor:t.down,borderVisible:false,wickUpColor:t.up,wickDownColor:t.down}):
   chart.addSeries(L.AreaSeries,{lineColor:upTrend?t.up:t.down,topColor:upTrend?t.area:t.areaDown,bottomColor:'transparent',lineWidth:2,priceLineVisible:true,lastValueVisible:true});
  main.setData(on.has('candles')&&hasOhlc?bars.filter(b=>Number.isFinite(b.o)).map(b=>({time:time(b.date),open:b.o,high:b.h,low:b.l,close:b.value})):bars.map(b=>({time:time(b.date),value:b.value})));
  const line=(vals,color,opts={},pane=0)=>{const s=chart.addSeries(L.LineSeries,{color,lineWidth:1.5,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false,...opts},pane);s.setData(bars.map((b,i)=>vals[i]==null?{time:time(b.date)}:{time:time(b.date),value:vals[i]}));return s};
  const series={};
  if(on.has('ema20'))series.ema20=line(ind.e20,'#e0a100');
  if(on.has('ema50'))series.ema50=line(ind.e50,'#3b7ddd');
  if(on.has('ema200'))series.ema200=line(ind.e200,'#9b5de5',{lineWidth:2});
  if(on.has('bb')){series.bbU=line(ind.bb.upper,'#14a3a3',{lineStyle:L.LineStyle.Dashed});series.bbL=line(ind.bb.lower,'#14a3a3',{lineStyle:L.LineStyle.Dashed});series.bbM=line(ind.bb.mid,'rgba(20,163,163,.45)')}
  if(on.has('fib')&&ind.fib)for(const lv of ind.fib.levels)main.createPriceLine({price:lv.price,color:'#c08a2d',lineWidth:1,lineStyle:L.LineStyle.Dotted,axisLabelVisible:true,title:`Fib ${(lv.ratio*100).toFixed(1)}%`});
  if(on.has('sr')&&ind.sr){if(ind.sr.support)main.createPriceLine({price:ind.sr.support.price,color:t.up,lineWidth:2,lineStyle:L.LineStyle.Dashed,axisLabelVisible:true,title:'Support'});if(ind.sr.resistance)main.createPriceLine({price:ind.sr.resistance.price,color:t.down,lineWidth:2,lineStyle:L.LineStyle.Dashed,axisLabelVisible:true,title:'Resistance'})}
  let pane=1;
  if(on.has('rsi')){const s=line(ind.rsi,'#00875A',{lineWidth:1.5,lastValueVisible:true},pane);s.createPriceLine({price:70,color:t.down,lineStyle:L.LineStyle.Dashed,lineWidth:1,axisLabelVisible:false,title:'70 overheated'});s.createPriceLine({price:30,color:t.up,lineStyle:L.LineStyle.Dashed,lineWidth:1,axisLabelVisible:false,title:'30 oversold'});series.rsi=s;pane++}
  if(on.has('macd')){const h=chart.addSeries(L.HistogramSeries,{priceLineVisible:false,lastValueVisible:false},pane);h.setData(bars.map((b,i)=>ind.macd.hist[i]==null?{time:time(b.date)}:{time:time(b.date),value:ind.macd.hist[i],color:ind.macd.hist[i]>=0?t.up:t.down}));
   series.macd=line(ind.macd.line,'#ef7d3c',{},pane);series.macdS=line(ind.macd.signal,'#8a8fa3',{},pane);pane++}
  let rangeEnd=bars.at(-1).date;
  if(on.has('pattern')){const p=getPattern(),last=bars.at(-1).value;
   for(const m of p.matches){const s=chart.addSeries(L.LineSeries,{color:'rgba(214,93,177,.35)',lineWidth:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});s.setData(p.dates.map((d,j)=>({time:d,value:last*m.path[j]})))}
   if(p.matches.length){const s=chart.addSeries(L.LineSeries,{color:'#d65db1',lineWidth:3,lineStyle:L.LineStyle.Dashed,priceLineVisible:false,lastValueVisible:true,title:'Pattern',crosshairMarkerVisible:false});s.setData(p.dates.map((d,j)=>({time:d,value:last*p.median[j]})));rangeEnd=p.dates.at(-1)}}
  for(const dr of drawings){if(dr.type==='level')main.createPriceLine({price:dr.p,color:'#f0b429',lineWidth:2,lineStyle:L.LineStyle.Solid,axisLabelVisible:true,title:'My level'});
   else{const pts=trendPoints(dr.a,dr.b,rangeEnd);if(pts.length){const s=chart.addSeries(L.LineSeries,{color:'#f0b429',lineWidth:2,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});s.setData(pts)}}}
  chart.subscribeClick(p=>{if(!drawMode||!p?.point)return;const tm=typeof p.time==='string'?p.time:p.time&&`${p.time.year}-${String(p.time.month).padStart(2,'0')}-${String(p.time.day).padStart(2,'0')}`,price=main.coordinateToPrice(p.point.y);if(!tm||!Number.isFinite(price))return;
   if(drawMode==='level'){drawings.push({type:'level',p:price});finishDraw();return}
   if(!firstPoint){firstPoint={t:tm,p:price};hint.textContent='Now tap the second point.';return}
   if(tm!==firstPoint.t){drawings.push({type:'trend',a:firstPoint,b:{t:tm,p:price}});finishDraw()}});
  const panes=chart.panes();panes[0]?.setStretchFactor(3);for(let i=1;i<panes.length;i++)panes[i].setStretchFactor(1);
  canvas.style.height=`${300+(panes.length-1)*110}px`;
  if(visibleFrom)chart.timeScale().setVisibleRange({from:visibleFrom,to:rangeEnd});else chart.timeScale().fitContent();
  // Readout of the bar under the cursor (or the latest): date, price, change, and each indicator shown.
  const show=i=>{const b=bars[i],prev=bars[i-1],chg=prev?b.value/prev.value-1:null,val=(k,v,c)=>v==null?'':`<span style="--c:${c}"><i></i>${k} <b>${k==='RSI'?v.toFixed(0):fmt(v)}</b></span>`;
   legend.innerHTML=`<strong>${esc(name)}</strong> <span class="pro-date">${esc(b.date)}${unit==='week'?' (week)':unit==='month'?' (month)':''}</span><div class="pro-price">${fmt(b.value)} <em class="${chg>=0?'fund-up':'fund-down'}">${pct(chg)}</em></div><div class="pro-vals">${on.has('ema20')?val('EMA 20',ind.e20[i],'#e0a100'):''}${on.has('ema50')?val('EMA 50',ind.e50[i],'#3b7ddd'):''}${on.has('ema200')?val('EMA 200',ind.e200[i],'#9b5de5'):''}${on.has('rsi')?val('RSI',ind.rsi[i],'#00875A'):''}${on.has('macd')&&ind.macd.line[i]!=null?val('MACD',ind.macd.line[i]-ind.macd.signal[i],'#ef7d3c'):''}</div>`};
  const index=new Map(bars.map((b,i)=>[b.date,i]));
  chart.subscribeCrosshairMove(p=>{const key=typeof p?.time==='string'?p.time:p?.time&&`${p.time.year}-${String(p.time.month).padStart(2,'0')}-${String(p.time.day).padStart(2,'0')}`;show(index.has(key)?index.get(key):bars.length-1)});
  show(bars.length-1);
  current={el,chart};mounted.add(current);
 }
 function drawGuide(){
  const cards=[...readings(bars,ind,unit).filter(c=>on.has(c.key)),...(on.has('pattern')?[patternCard(getPattern(),name,bars.at(-1).value)]:[])];
  const word={good:'Good sign',bad:'Weak sign',warn:'Take note',neutral:'Neutral'};
  guide.innerHTML=cards.length?`<h4>What your indicators say now</h4><div class="pro-cards">${cards.map(c=>`<article class="pro-card ${c.status}"><header><span class="pro-dot"></span><b>${esc(c.title)}</b><small>${word[c.status]}</small></header><p>${esc(c.reading)}</p><details><summary>How to read it</summary><p>${esc(c.how)}</p></details></article>`).join('')}</div><p class="fine">Signals describe what the price has done, not what it will do. Use them together, not one alone.</p>`:'<p class="fine">Switch on an indicator above to see what it says.</p>';
 }
 el.querySelectorAll('[data-pro-toggle]').forEach(b=>b.onclick=()=>{const k=b.dataset.proToggle;if(on.has(k))on.delete(k);else on.add(k);saveToggles(on);
  b.classList.toggle('on',on.has(k));b.setAttribute('aria-pressed',on.has(k));build();drawGuide()});
 function finishDraw(){saveDrawings(name,drawings);drawMode=null;firstPoint=null;hint.textContent='';el.querySelectorAll('[data-pro-draw]').forEach(b=>b.classList.remove('on'));build()}
 el.querySelectorAll('[data-pro-draw]').forEach(b=>b.onclick=()=>{const k=b.dataset.proDraw;
  if(k==='clear'){drawings=[];finishDraw();return}
  const same=drawMode===k;drawMode=same?null:k;firstPoint=null;el.querySelectorAll('[data-pro-draw]').forEach(x=>x.classList.toggle('on',!same&&x===b));
  hint.textContent=same?'':k==='trend'?'Tap the first point on the price.':'Tap the price where you want the line.'});
 const candle=el.querySelector('[data-pro-toggle="candles"]');if(candle&&!hasOhlc)candle.hidden=true;
 build();drawGuide();
}

// Technical indicators and a 5-step rating for the Funds tab (owner request, 29 Oct 2026).
// Works on any close series (weekly for stocks and iFAST funds, monthly for GreatLink history), because the
// owner reviews client portfolios every 6 months; "horizon" is that 6 months in bars of the series.
// The rating follows the common moving-average + oscillator vote (as on TradingView's technical summary).
// It describes the trend; it is not a forecast. trackRecord() shows how this rating fared on this series before.

export const RATINGS=['Strong sell','Sell','Neutral','Buy','Strong buy'];

export function sma(values,n){const out=Array(values.length).fill(null);let sum=0;for(let i=0;i<values.length;i++){sum+=values[i];if(i>=n)sum-=values[i-n];if(i>=n-1)out[i]=sum/n}return out}
export function ema(values,n){const out=Array(values.length).fill(null),k=2/(n+1);let prev=null;for(let i=0;i<values.length;i++){if(i===n-1)prev=values.slice(0,n).reduce((a,b)=>a+b,0)/n;else if(i>=n)prev=values[i]*k+prev*(1-k);out[i]=prev}return out}
// Wilder's RSI.
export function rsi(values,n=14){
 const out=Array(values.length).fill(null);if(values.length<=n)return out;
 let gain=0,loss=0;for(let i=1;i<=n;i++){const d=values[i]-values[i-1];if(d>0)gain+=d;else loss-=d}
 gain/=n;loss/=n;out[n]=loss===0?100:100-100/(1+gain/loss);
 for(let i=n+1;i<values.length;i++){const d=values[i]-values[i-1];gain=(gain*(n-1)+Math.max(d,0))/n;loss=(loss*(n-1)+Math.max(-d,0))/n;out[i]=loss===0?100:100-100/(1+gain/loss)}
 return out;
}
export function macd(values,fast=12,slow=26,signal=9){
 const f=ema(values,fast),s=ema(values,slow),line=values.map((_,i)=>f[i]==null||s[i]==null?null:f[i]-s[i]);
 const start=line.findIndex(v=>v!=null),sig=Array(values.length).fill(null);
 if(start>=0){const e=ema(line.slice(start),signal);e.forEach((v,i)=>{sig[start+i]=v})}
 return {line,signal:sig,hist:line.map((v,i)=>v==null||sig[i]==null?null:v-sig[i])};
}
// Fibonacci retracement of the biggest swing in the window: levels between its high and low.
export function fibonacci(values,lookback=104){
 const w=values.slice(-lookback),hi=Math.max(...w),lo=Math.min(...w),hiAt=w.lastIndexOf(hi),loAt=w.lastIndexOf(lo),up=loAt<hiAt;
 const levels=[0,0.236,0.382,0.5,0.618,0.786,1].map(r=>({ratio:r,price:up?hi-(hi-lo)*r:lo+(hi-lo)*r}));
 return {high:hi,low:lo,trend:up?'up':'down',levels};
}
// Swing highs/lows (a bar higher/lower than k bars each side), clustered within 3%, nearest each side of price.
export function supportResistance(values,k=4,tolerance=0.03){
 const swings=[];
 for(let i=k;i<values.length-k;i++){const win=values.slice(i-k,i+k+1);if(values[i]===Math.max(...win)||values[i]===Math.min(...win))swings.push(values[i])}
 const levels=[];for(const p of swings.sort((a,b)=>a-b)){const last=levels.at(-1);if(last&&p/last.price-1<tolerance){last.price=(last.price*last.touches+p)/(last.touches+1);last.touches++}else levels.push({price:p,touches:1})}
 const price=values.at(-1),strong=levels.filter(l=>l.touches>=2);
 const pool=strong.length>=2?strong:levels;
 return {levels:pool,support:[...pool].reverse().find(l=>l.price<price*0.995)||null,resistance:pool.find(l=>l.price>price*1.005)||null};
}

const vote=(cond,against)=>cond?1:against?-1:0;
const label=score=>score>0.5?4:score>0.1?3:score<-0.5?0:score<-0.1?1:2;
// Rating at bar i (defaults to the latest). Returns null until there is enough history.
export function rate(values,i=values.length-1,cache=null){
 if(i<60)return null;
 const c=cache||indicatorCache(values),price=values[i],ma=[];
 for(const n of [10,20,50,100,200]){for(const series of [c.ema[n],c.sma[n]]){const v=series[i];if(v!=null)ma.push({name:`${series===c.ema[n]?'EMA':'SMA'} ${n}`,value:v,signal:vote(price>v,price<v)})}}
 const r=c.rsi[i],m=c.macd.line[i],s=c.macd.signal[i],mom=i>=10?values[i]/values[i-10]-1:null,prevR=c.rsi[i-1];
 const osc=[
  {name:'RSI 14',value:r,signal:r==null?0:r<30&&r>prevR?1:r>70&&r<prevR?-1:0},
  {name:'MACD 12/26/9',value:m,signal:m==null||s==null?0:vote(m>s,m<s)},
  {name:'Momentum 10',value:mom,signal:mom==null?0:vote(mom>0,mom<0)},
 ];
 const avg=list=>list.length?list.reduce((a,x)=>a+x.signal,0)/list.length:0,maScore=avg(ma),oscScore=avg(osc),score=(maScore+oscScore)/2;
 return {score,rating:label(score),maScore,oscScore,ma,osc,maRating:label(maScore),oscRating:label(oscScore)};
}
export function indicatorCache(values){
 const c={ema:{},sma:{},rsi:rsi(values),macd:macd(values)};
 for(const n of [10,20,50,100,200]){c.ema[n]=ema(values,n);c.sma[n]=sma(values,n)}
 return c;
}
// What happened `horizon` bars after each past bar with the same rating as today, on this series.
export function trackRecord(values,horizon,rating){
 const c=indicatorCache(values),out=[];
 for(let i=60;i+horizon<values.length;i++){const r=rate(values,i,c);if(r&&r.rating===rating)out.push(values[i+horizon]/values[i]-1)}
 if(!out.length)return {count:0};
 const s=[...out].sort((a,b)=>a-b),q=p=>s[Math.min(s.length-1,Math.max(0,Math.round(p*(s.length-1))))];
 return {count:s.length,positive:s.filter(x=>x>0).length/s.length,median:q(0.5),low:q(0.1),high:q(0.9)};
}
// Everything the chart sheet needs in one call.
export function analyse(values,{horizon=26,fibLookback=104}={}){
 if(values.length<61)return null;
 const c=indicatorCache(values),now=rate(values,values.length-1,c);
 return {now,cache:c,fib:fibonacci(values,Math.min(fibLookback,values.length)),sr:supportResistance(values.slice(-Math.min(values.length,260))),record:trackRecord(values,horizon,now.rating),horizon};
}
// A fund's look-through view: its holdings' ratings weighted by holding size (only holdings with prices count).
export function weightedRating(rows){
 const usable=rows.filter(r=>r.score!=null&&r.weight>0),total=usable.reduce((a,r)=>a+r.weight,0);
 if(!total)return null;
 const score=usable.reduce((a,r)=>a+r.score*r.weight,0)/total;
 return {score,rating:label(score),covered:total};
}
// Bollinger Bands: the 20-bar average ± 2 standard deviations, the "normal range" of recent prices.
export function bollinger(values,n=20,k=2){
 const mid=sma(values,n),upper=Array(values.length).fill(null),lower=Array(values.length).fill(null);
 for(let i=n-1;i<values.length;i++){const w=values.slice(i-n+1,i+1),m=mid[i],sd=Math.sqrt(w.reduce((a,v)=>a+(v-m)**2,0)/n);upper[i]=m+k*sd;lower[i]=m-k*sd}
 return {mid,upper,lower};
}

// "Similar past patterns" (owner request, 29 Oct 2026): find past stretches whose shape matches the latest
// `window` bars, and what happened in the `horizon` bars after each. Shape = z-scored log prices, so a match
// is about the path, not the price level. Matches never overlap each other or the latest window, and every
// match's "after" period finished before the latest window began.
const zs=a=>{const m=a.reduce((x,y)=>x+y,0)/a.length,sd=Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length)||1;return a.map(v=>(v-m)/sd)};
const pearson=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s/a.length};
export function findAnalogs(values,{window=40,horizon=20,k=5,minCorr=0.8,end=values.length-1}={}){
 if(end+1<window*2+horizon)return {matches:[],window,horizon};
 const logs=values.map(v=>Math.log(v)),target=zs(logs.slice(end-window+1,end+1)),cands=[];
 for(let e=window-1;e+horizon<=end-window;e++){const c=pearson(target,zs(logs.slice(e-window+1,e+1)));if(c>=minCorr)cands.push({end:e,corr:c})}
 cands.sort((a,b)=>b.corr-a.corr);const picked=[];
 for(const c of cands){if(picked.every(p=>Math.abs(p.end-c.end)>=window))picked.push(c);if(picked.length>=k)break}
 const matches=picked.map(p=>({...p,path:values.slice(p.end,p.end+horizon+1).map(v=>v/values[p.end]),after:values[p.end+horizon]/values[p.end]-1})).sort((a,b)=>a.end-b.end);
 const median=Array.from({length:horizon+1},(_,j)=>{const s=matches.map(m=>m.path[j]).sort((a,b)=>a-b);return s.length?s[Math.floor(s.length/2)]:null});
 return {matches,median,window,horizon,up:matches.filter(m=>m.after>0).length,medianAfter:median.at(-1)==null?null:median.at(-1)-1};
}
// How often the matches' middle path got the direction right on this same series, tested at earlier points
// using only the prices known at each point.
export function analogBacktest(values,opts={},tests=40){
 const {window=40,horizon=20}=opts,start=window*2+horizon,last=values.length-1-horizon,step=Math.max(horizon,Math.floor((last-start)/tests));
 let right=0,total=0;
 for(let e=start;e<=last;e+=step){const a=findAnalogs(values.slice(0,e+1),{...opts,end:e});if(a.matches.length<3||a.medianAfter==null)continue;total++;if(Math.sign(a.medianAfter)===Math.sign(values[e+horizon]/values[e]-1))right++}
 return {right,total,rate:total?right/total:null};
}

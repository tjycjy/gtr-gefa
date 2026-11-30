import test from 'node:test';
import assert from 'node:assert/strict';
import {computeIndicators,readings,TOGGLES} from './chart-pro.mjs';
import {bollinger} from './indicators.mjs';

const bars=(vals,start='2025-01-01')=>vals.map((value,i)=>({date:new Date(Date.parse(start+'T00:00:00Z')+i*86400000).toISOString().slice(0,10),value}));
test('Bollinger bands contain a flat series exactly',()=>{const b=bollinger(Array(25).fill(10));assert.equal(b.upper.at(-1),10);assert.equal(b.lower.at(-1),10);assert.equal(b.mid[18],null)});
test('a steady rise reads as good on the averages and MACD, in plain words',()=>{
 const b=bars([...Array(260).keys()].map(i=>100*1.003**i));
 const cards=readings(b,computeIndicators(b),'day'),by=k=>cards.find(c=>c.key===k);
 assert.equal(by('ema20').status,'good');assert.match(by('ema20').reading,/above its 20-day average: the short-term trend is up/);
 assert.match(by('ema200').reading,/golden cross/);assert.equal(by('macd').status,'good');
 assert.ok(by('rsi').how.includes('RSI going up = buyers getting stronger'));
 assert.ok(['fib','sr','bb'].every(k=>by(k)));
});
test('overheated RSI and a price on its average are called out',()=>{
 const up=bars([...Array(80).fill(100),...[...Array(15).keys()].map(i=>100+i*4)]);
 assert.equal(readings(up,computeIndicators(up),'day').find(c=>c.key==='rsi').status,'warn');
 const flat=bars(Array(60).fill(50).map((v,i)=>v+(i%2?0.01:-0.01)));
 const e=readings(flat,computeIndicators(flat),'week').find(c=>c.key==='ema20');
 assert.equal(e.status,'neutral');assert.match(e.reading,/right on its 20-week average/);
});
test('every toggle has a label and colour',()=>assert.ok(TOGGLES.every(([k,l,c])=>k&&l&&/^#/.test(c))));
import {patternView,patternCard,trendPoints} from './chart-pro.mjs';
test('similar past patterns: a repeating wave finds its earlier copies and projects forward',()=>{
 const vals=[...Array(400).keys()].map(i=>100+10*Math.sin(i/8)+i*0.05),dates=vals.map((_,i)=>new Date(Date.UTC(2020,0,1)+i*7*86400000).toISOString().slice(0,10));
 const p=patternView(dates,vals,'week');
 assert.ok(p.matches.length>=3);assert.equal(p.dates.length,p.horizon+1);assert.ok(p.dates[1]>dates.at(-1));
 assert.ok(p.matches.every(m=>m.corr>=0.75));const card=patternCard(p,'Test',vals.at(-1));
 assert.match(card.reading,/went higher over the next 13 weeks/);assert.match(card.reading,/called the direction right/);
 const none=patternCard({...p,matches:[]},'Test',1);assert.match(none.reading,/nothing reliable/);
});
test('trend lines extend to the last date and ignore a zero-length line',()=>{
 const pts=trendPoints({t:'2026-01-10',p:110},{t:'2026-01-01',p:100},'2026-01-19');
 assert.deepEqual(pts.map(x=>x.time),['2026-01-01','2026-01-10','2026-01-19']);assert.equal(pts[2].value,120);
 assert.deepEqual(trendPoints({t:'2026-01-01',p:1},{t:'2026-01-01',p:2},'2026-02-01'),[]);
});

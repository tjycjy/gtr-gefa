import test from 'node:test';
import assert from 'node:assert/strict';
import {sma,ema,rsi,macd,fibonacci,supportResistance,rate,trackRecord,analyse,weightedRating,RATINGS} from './indicators.mjs';

const close=(a,b)=>Math.abs(a-b)<1e-6;
test('moving averages',()=>{
 assert.deepEqual(sma([1,2,3,4,5],3),[null,null,2,3,4]);
 const e=ema([1,2,3,4,5],3);assert.equal(e[2],2);assert.ok(close(e[3],3));assert.ok(close(e[4],4));
});
test('RSI: only gains is 100, only losses is 0, and a textbook series',()=>{
 assert.equal(rsi([1,2,3,4,5,6],3).at(-1),100);
 assert.equal(rsi([6,5,4,3,2,1],3).at(-1),0);
 // Wilder's 14-period example (StockCharts): first RSI ≈ 70.53
 const p=[44.34,44.09,44.15,43.61,44.33,44.83,45.10,45.42,45.84,46.08,45.89,46.03,45.61,46.28,46.28];
 assert.ok(Math.abs(rsi(p,14)[14]-70.5)<0.1);
});
test('MACD crosses above its signal in a turn up',()=>{
 const v=[...Array(60).keys()].map(i=>100-i*0.5).concat([...Array(30).keys()].map(i=>70+i*2));
 const m=macd(v);assert.ok(m.line.at(-1)>m.signal.at(-1));
});
test('Fibonacci levels run between the swing high and low',()=>{
 const f=fibonacci([10,20,15,30,25],5);
 assert.equal(f.high,30);assert.equal(f.low,10);assert.equal(f.trend,'up');
 assert.equal(f.levels.find(l=>l.ratio===0.5).price,20);assert.equal(f.levels[0].price,30);
});
test('support below and resistance above the price',()=>{
 const wave=[...Array(120).keys()].map(i=>100+10*Math.sin(i/6));
 const sr=supportResistance([...wave,100]);
 assert.ok(sr.support.price<100&&sr.resistance.price>100);
});
test('steady rise rates as a buy, steady fall as a sell, with a track record',()=>{
 const up=[...Array(300).keys()].map(i=>100*1.004**i+Math.sin(i)*0.5),down=up.map(v=>40000/v);
 assert.ok(RATINGS[rate(up).rating].toLowerCase().endsWith('buy'));
 assert.ok(RATINGS[rate(down).rating].toLowerCase().endsWith('sell'));
 assert.equal(rate(up.slice(0,50)),null);
 const rec=trackRecord(up,26,rate(up).rating);assert.ok(rec.count>50);assert.equal(rec.positive,1);
 const a=analyse(up);assert.equal(a.horizon,26);assert.ok(a.record.count>0);assert.equal(analyse(up.slice(0,40)),null);
});
test('a fund view weights its holdings and ignores ones without prices',()=>{
 const w=weightedRating([{weight:10,score:1},{weight:30,score:0},{weight:5,score:null}]);
 assert.equal(w.covered,40);assert.ok(close(w.score,0.25));assert.equal(RATINGS[w.rating],'Buy');
 assert.equal(weightedRating([{weight:5,score:null}]),null);
});

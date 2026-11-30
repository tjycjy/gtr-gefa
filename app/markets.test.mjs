import test from 'node:test';
import assert from 'node:assert/strict';
import {sparkPath,sliceRange,nameKey,symbolFor,returnsOf,pct} from './markets.mjs';
import {compactIfastList,compactIfastFund,validateMarkets,validateMarketIndex} from './_worker.js';

test('holding names from different sources match the same ticker',()=>{
 const aliases={'Nvidia Corporation':'NVDA','Taiwan Semiconductor Manufacturing Co. Ltd':'TSM','Alphabet Inc.-A':'GOOGL'};
 assert.equal(symbolFor('NVIDIA Corp',aliases),'NVDA');
 assert.equal(symbolFor('Taiwan Semiconductor Manufacturing Co Ltd',aliases),'TSM');
 assert.equal(symbolFor('Alphabet Inc',aliases),'GOOGL');
 assert.equal(symbolFor('Apple Inc',{},[{s:'AAPL',name:'Apple Inc.'}]),'AAPL');
 assert.equal(symbolFor('UMBS 5.00%, TBA',aliases),null);
 assert.equal(nameKey('Novartis AG (REG)'),'novartis');
});

test('ranges, returns and sparklines',()=>{
 const series=[['2025-01-02',100],['2025-06-30',110],['2025-12-31',120],['2026-06-30',90],['2026-10-28',150]].map(([date,value])=>({date,value}));
 assert.deepEqual(sliceRange(series,183).map(p=>p.date),['2026-06-30','2026-10-28']);
 const r=returnsOf(series);
 assert.equal(r.ytd.toFixed(4),(150/120-1).toFixed(4));
 assert.equal(r.y1.toFixed(4),(150/110-1).toFixed(4)); // last price on or before 28 Oct 2025
 assert.equal(r.y5,null);
 assert.match(sparkPath([1,2,3]),/^M0\.0,28\.0 L50\.0,14\.0 L100\.0,0\.0$/);
 assert.equal(sparkPath([5]),'');
 assert.equal(pct(0.1234),'+12.3%');assert.equal(pct(null),'—');
});

test('iFAST list and factsheet are compacted to what the tab shows',()=>{
 const row={productId:'370167',productName:'abrdn Global Technology SGD',managerName:"abrdn Asia Limited (''abrdn'')",currency:'SGD',assetClassEn:'Equity',specialistSectorEn:'Technology',geographicSectorEn:'Global',riskRating:'5',currentNavPrice:2.914,currentNavPriceDate:1793116800000,performance1Y:12.27,cpfApproved:'N',srsApproved:'Y'};
 const list=compactIfastList({data:{results:Array(600).fill(row)}});
 assert.equal(list.length,600);assert.equal(list[0].manager,'abrdn Asia Limited');assert.equal(list[0].y1,12.27);assert.equal(list[0].srs,true);
 assert.throws(()=>compactIfastList({data:{results:[row]}}),/short/);
 const fund=compactIfastFund('370167',{data:{fundInfoDisplay:{amgName:'abrdn Asia Limited',fsmRiskRatingDesc:'Highest Risk',fundInfo:{fundName:'abrdn Global Technology SGD',sectormainname:'Equity',sectorspecname:'Technology',fundlaunched:941126400000,annualcharge:1.5}},fundHoldings:{holdings:[{underlyingHoldingName:'NVIDIA Corp',underlyingHoldingWeightage:9.1},{underlyingHoldingName:'',underlyingHoldingWeightage:1}],createdDate:1793116800000,totalWeightage:35.5}}},
  {dailyPriceHistory:[{dailyPricePk:{showDate:1793116800000},navPrice:2.9},{dailyPricePk:{showDate:1793030400000},navPrice:2.8}]});
 assert.equal(fund.manager,'abrdn Asia Limited');assert.equal(fund.holdings.length,1);assert.equal(fund.prices[0].nav,2.8);assert.equal(fund.prices.length,2);
});

test('market feed pushes are validated before storage',()=>{
 const daily={t:Array(30).fill('2026-10-01'),o:Array(30).fill(1),h:Array(30).fill(1),l:Array(30).fill(1),c:Array(30).fill(1)};
 assert.equal(validateMarkets({generated_at:'2026-10-29T00:00:00Z',symbols:[{s:'^GSPC',daily}]}).length,1);
 assert.throws(()=>validateMarkets({generated_at:'2026-10-29T00:00:00Z',symbols:[{s:'bad symbol!',daily}]}),/Invalid/);
 assert.throws(()=>validateMarkets({generated_at:'2026-10-29T00:00:00Z',symbols:[{s:'SPY',daily:{...daily,c:[1]}}]}),/Invalid/);
 const rows=Array(10).fill({s:'SPY',last:1});
 assert.deepEqual(validateMarketIndex({generated_at:'2026-10-29T00:00:00Z',symbols:rows}).aliases,{});
 assert.throws(()=>validateMarketIndex({generated_at:'2026-10-29T00:00:00Z',symbols:rows.slice(0,3)}),/needs/);
});

import {eventReaction,impactMarkup} from './markets.mjs';
import {validateMacro} from './_worker.js';
test('reaction to past announcements uses the close before and skips dates without nearby prices',()=>{
 const s=['2026-01-05','2026-01-06','2026-01-07','2026-01-08','2026-01-09','2026-01-12','2026-01-13','2026-01-14','2026-03-02'].map((date,i)=>({date,value:[100,102,101,103,104,105,106,107,90][i]}));
 const r=eventReaction(s,['2026-01-06','2026-02-01','2027-01-01']);
 assert.equal(r.n,1);assert.ok(Math.abs(r.avgAbsDay-0.02)<1e-9);assert.equal(r.up5,1);
 assert.equal(eventReaction(s,['2025-01-01']),null);
});
test('news impact shows the theme gauge and what moves with it',()=>{
 const macro={sensitivity:{'oil and energy':{proxy:'CL=F',label:'Oil (WTI)',with:[{kind:'stock',symbol:'XOM',corr:0.6,weeks:150}],against:[{kind:'fund',name:'GreatLink Lion India Fund',corr:-0.3,weeks:100}]}}};
 const index={symbols:[{s:'CL=F',name:'WTI crude oil',m1:0.05,spark:[1,2,3]},{s:'XOM',name:'Exxon Mobil'}]};
 const html=impactMarkup(['technology','oil and energy'],{index,macro});
 assert.match(html,/Oil \(WTI\)/);assert.match(html,/Exxon Mobil/);assert.match(html,/Lion India/);assert.match(html,/\+5\.0%/);
 assert.equal(impactMarkup(['gold'],{index,macro}),'');assert.equal(impactMarkup([],{}),'');
});
test('macro feed is validated',()=>{
 assert.ok(validateMacro({generated_at:'2026-10-29T00:00:00Z',upcoming:[{title:'CPI m/m',at:'2026-11-12T13:30+00:00'}],families:{},sensitivity:{}}));
 assert.throws(()=>validateMacro({generated_at:'2026-10-29T00:00:00Z',upcoming:[{at:'x'}],families:{},sensitivity:{}}),/title/);
});

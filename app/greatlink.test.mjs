import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyseGreatLink} from './greatlink.mjs';
import worker,{normalizeOfficialFunds} from './_worker.js';

const catalogue=JSON.parse(readFileSync(new URL('./data/greatlink/catalogue.json',import.meta.url)));
test('official catalogue is populated and every fund has sourced history',()=>{
 assert.equal(catalogue.funds.length,40);
 assert.ok(catalogue.funds.every(fund=>fund.history_file&&fund.valuation_date&&fund.bid>0));
 const first=catalogue.funds[0],detail=JSON.parse(readFileSync(new URL('./data/'+first.history_file,import.meta.url)));
 assert.ok(detail.series.dates.length>12);
 assert.equal(detail.series.dates.length,detail.series.nav.length);
});
test('NAV analysis calculates returns, drawdown and a monthly matrix from actual observations',()=>{
 const rows=[{date:'2025-12-31',nav:1},{date:'2026-01-31',nav:1.1},{date:'2026-02-28',nav:.99},{date:'2026-03-31',nav:1.2}];
 const result=analyseGreatLink(rows);
 assert.equal(Number(result.maxDrawdown.toFixed(3)),-.1);
 assert.equal(Number(result.monthly['2026'].months[1].toFixed(3)),.1);
 assert.equal(result.latest.nav,1.2);
 assert.equal(result.day,null,'monthly observations must not be presented as a daily return');
});
test('official response rejects malformed prices and excludes non-GreatLink funds',()=>{
 const funds=normalizeOfficialFunds({statusCode:'0',funds:[{fundName:'GreatLink Example Fund',fundCode:'03',fundBidPrice:'1.234',fundOfferPrice:'1.500',fundValueDate:'2026-10-07',fundPriceStatusDescription:'Confirmed'},{fundName:'Other Provider',fundCode:'999',fundBidPrice:'9',fundValueDate:'2026-10-07'}]});
 assert.equal(funds.length,1);assert.equal(funds[0].bid,1.234);
 assert.throws(()=>normalizeOfficialFunds({statusCode:'0',funds:[{fundName:'GreatLink Bad',fundCode:'05',fundBidPrice:'NaN',fundValueDate:'2026-10-07'}]}),/Invalid/);
});
test('Pages endpoint serves official prices while preserving static assets',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({statusCode:'0',funds:Array.from({length:30},(_,index)=>({fundName:`GreatLink Test ${index}`,fundCode:String(index+1),fundBidPrice:'1.25',fundValueDate:'2026-10-07'}))});
 try{
  const env={ASSETS:{fetch:async()=>new Response('static asset')}};
  const prices=await worker.fetch(new Request('https://preview.example/api/greatlink/daily'),env);
  assert.equal(prices.status,200);assert.equal((await prices.json()).funds.length,30);
  const asset=await worker.fetch(new Request('https://preview.example/'),env);
  assert.equal(await asset.text(),'static asset');
  const unknown=await worker.fetch(new Request('https://preview.example/api/private'),env);
  assert.equal(unknown.status,404);
 }finally{globalThis.fetch=original}
});

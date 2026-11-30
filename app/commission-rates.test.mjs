import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './_worker.js';
import {searchRates,commissionDollars,scheduleFrom} from './commission-rates.mjs';
import {rateFor} from './commission-schedule.mjs';

const SRC={source:'Product List (GEFA) - Updated Product Listing as at 13 Nov 2026',sourceDate:'2026-11-13'};
const GT2={product:'GREAT Term 2',table:'A',status:'current',aliases:['GT2'],throughout:false,single:false,upTo:null,page:'Table A p.4',notes:'',terms:[{term:'20 years',termYears:20,rates:[44,16,5,5,5,5],deferred:2.5},{term:'5 years',termYears:5,rates:[10.45,7.05,.5,.5,.5,null],deferred:null}]};
const PAS={product:'PA Supreme',table:'GI',status:'current',aliases:['GEG'],repShare:74.07,terms:[{term:'Each policy',rates:[35,null,null,null,null,null],deferred:null}]};
const GSH={product:'GREAT SupremeHealth P Prime',table:'C',status:'current',aliases:['GSH'],throughout:true,single:false,upTo:null,terms:[{term:'All terms',rates:[10,5,5,5,5,5],deferred:null}]};
const CSS={product:'GREAT CareShield Supreme',table:'C',status:'current',aliases:[],throughout:false,upTo:10,single:false,terms:[{term:'All terms',rates:[40,5,5,5,5,5],deferred:null}]};
const OLD={product:'GREAT Life Advantage III',table:'A',status:'older',aliases:['GLA3'],terms:[{term:'Full pay',rates:[58,23,10,5,5,5],deferred:2.8}]};

test('search by name or alias, current products first, older ones on request',()=>{
 const all=[GT2,PAS,GSH,CSS,OLD];
 assert.equal(searchRates(all,'gt2')[0].product,'GREAT Term 2');
 assert.equal(searchRates(all,'great term 2')[0].product,'GREAT Term 2');
 assert.equal(searchRates(all,'pa supreme')[0].product,'PA Supreme');
 assert.equal(searchRates(all,'GLA3').length,0,'older products hidden by default');
 assert.equal(searchRates(all,'GLA3','older')[0].product,'GREAT Life Advantage III');
 assert.equal(searchRates(all,'','all').length,5);
});
test('commission in dollars per year, deferred benefit apart, GI split 74.07%',()=>{
 assert.deepEqual(commissionDollars(GT2,GT2.terms[0],3000),{years:[1320,480,150,150,150,150],deferred:75});
 assert.deepEqual(commissionDollars(GT2,GT2.terms[1],1000).years,[104.5,70.5,5,5,5,null]);
 assert.deepEqual(commissionDollars(PAS,PAS.terms[0],260),{gross:91,rep:67.4});
 assert.equal(commissionDollars(GT2,GT2.terms[0],''),null);
});
test('a product and term become a verified GEFA schedule the forecast can use',()=>{
 const s=scheduleFrom(GT2,GT2.terms[0],SRC);
 assert.equal(s.channel,'GEFA');assert.equal(s.verified,true);assert.equal(s.sourceDate,'2026-11-13');assert.equal(s.label,'GREAT Term 2 · 20 years');
 assert.deepEqual(s.rates,[{fromYear:1,toYear:1,percent:44},{fromYear:2,toYear:2,percent:16},{fromYear:3,toYear:6,percent:5}]);
 assert.equal(rateFor(s,7),null,'no rate assumed after year 6');assert.match(s.beyondTable,/Deferred benefit 2.5%/);
 assert.equal(rateFor(scheduleFrom(GSH,GSH.terms[0],SRC),15),5,'footnote 2: payable throughout');
 const c=scheduleFrom(CSS,CSS.terms[0],SRC);assert.equal(rateFor(c,10),5);assert.equal(rateFor(c,11),null);
 assert.deepEqual(scheduleFrom(GT2,GT2.terms[1],SRC).rates.at(-1),{fromYear:3,toYear:5,percent:.5});
});
test('commission rates are open to everyone using the app',async()=>{
 const OWNER='11111111-2222-4333-8444-555555555555',map=new Map([['commission:index',JSON.stringify({items:[GT2]})]]);
 const env={FEEDS:{get:async(k,t)=>map.has(k)?(t==='json'?JSON.parse(map.get(k)):map.get(k)):null},SUPABASE_URL:'https://ref.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_x',OWNER_ID:OWNER,ASSETS:{fetch:async()=>new Response('x')}};
 const original=globalThis.fetch;globalThis.fetch=async(url,init={})=>{const a=new Headers(init.headers).get('Authorization');return a==='Bearer owner-token'?Response.json({id:OWNER}):new Response('{}',{status:401})};
 try{
  for(const t of [null,'bad'])assert.equal((await worker.fetch(new Request('https://a.example/api/commission/index',{headers:t?{Authorization:'Bearer '+t}:{}}),env)).status,200);
  const ok=await worker.fetch(new Request('https://a.example/api/commission/index',{headers:{Authorization:'Bearer owner-token'}}),env);
  assert.equal(ok.status,200);assert.equal(ok.headers.get('cache-control'),'private, no-store');assert.equal((await ok.json()).items[0].product,'GREAT Term 2');
 }finally{globalThis.fetch=original}
});

test('Ask G.T.R. answers commission questions from the listing',async()=>{
 const {rateAnswer,isRateQuestion}=await import('./commission-rates.mjs');
 const all=[GT2,PAS,GSH,CSS,OLD];
 assert.equal(rateAnswer(all,'show Grace'),null);assert.ok(isRateQuestion('commission for GLA4'));
 const a=rateAnswer(all,'commission for GT2');assert.match(a.text,/GREAT Term 2/);assert.match(a.text,/20 years:\n   Year 1 – 44%\n   Year 2 – 16%/);assert.match(a.text,/Year 7 onwards – 2\.5% deferred/);
 assert.match(rateAnswer(all,'GT2 commission on 3,000').text,/Year 1 – 44%  \(S\$1,320\.00\)/);
 assert.match(rateAnswer(all,'what is the commission for GLA3?').text,/older product/);
 assert.match(rateAnswer(all,'commission for PA Supreme on $260').text,/S\$67\.40 to you/);
 assert.match(rateAnswer(all,'commission for xyz123').text,/can't find "xyz123"/);
});

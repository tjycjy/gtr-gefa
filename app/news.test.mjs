import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{validateNews,validateHeadlines} from './_worker.js';
import {briefingAge,filterStories,fundRows,percent,STALE_HOURS,HEADLINES_STALE_HOURS,visibleHeadlines,headlinesForFund} from './news.mjs';

const OWNER='11111111-2222-4333-8444-555555555555';
const official=count=>({statusCode:'0',funds:Array.from({length:count},(_,i)=>({fundName:`GreatLink Fund ${i+1}`,fundCode:String(i+1),fundBidPrice:'1.5',fundOfferPrice:'1.6',fundValueDate:'2026-10-19',fundPriceStatusDescription:'Confirmed'}))});
const briefing={generated_at:'2026-10-21T07:30:00+08:00',headline:'h',stories:[{id:'s1',region:'world'},{id:'s2',region:'singapore'}],funds:[]};
const headlines={generated_at:'2026-10-21T07:30:00+08:00',items:[{title:'t',url:'https://example.com/a',source:'BT',region:'singapore',published:'2026-10-21T07:00+08:00'}],errors:[]};
function kv(){const map=new Map();return {map,get:async(key,type)=>map.has(key)?(type==='json'?JSON.parse(map.get(key)):map.get(key)):null,put:async(key,value)=>{map.set(key,value)}}}
function environment(){return {FEEDS:kv(),FEED_TOKEN:'relay-secret',SUPABASE_URL:'https://ref.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_x',OWNER_ID:OWNER,ASSETS:{fetch:async()=>new Response('static asset')}}}
// Great Eastern answers 403 to Cloudflare; Supabase recognises exactly one token as the owner.
function upstream(){return async(url,init={})=>{url=String(url);if(url.includes('greateasternlife.com'))return new Response('blocked',{status:403});if(url.endsWith('/auth/v1/user')){const auth=new Headers(init.headers).get('Authorization');return auth==='Bearer owner-token'?Response.json({id:OWNER}):auth==='Bearer other-token'?Response.json({id:'someone-else'}):new Response('{}',{status:401})}throw Error('Unexpected fetch '+url)}}
const push=(env,body,token='relay-secret')=>worker.fetch(new Request('https://alfred.example/api/feeds/push',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(body)}),env);
const read=(env,token,path='latest')=>worker.fetch(new Request('https://alfred.example/api/news/'+path,{headers:token?{Authorization:'Bearer '+token}:{}}),env);

test('blocked official feed falls back to the price snapshot relayed by the home PC',async()=>{
 const original=globalThis.fetch;globalThis.fetch=upstream();const env=environment();
 try{
  const before=await worker.fetch(new Request('https://alfred.example/api/greatlink/daily'),env);
  assert.equal(before.status,503);assert.match((await before.json()).detail,/403/);
  const pushed=await push(env,{kind:'greatlink',payload:official(30)});
  assert.equal(pushed.status,200);assert.deepEqual(await pushed.json(),{ok:true,kind:'greatlink',funds:30,valuation_date:'2026-10-19'});
  const after=await worker.fetch(new Request('https://alfred.example/api/greatlink/daily'),env),body=await after.json();
  assert.equal(after.status,200);assert.equal(body.relayed,true);assert.equal(body.funds.length,30);assert.equal(body.valuation_date,'2026-10-19');
 }finally{globalThis.fetch=original}
});

test('relay pushes need the secret and valid official data',async()=>{
 const env=environment();
 assert.equal((await push(env,{kind:'greatlink',payload:official(30)},'wrong')).status,401);
 assert.equal((await push({...env,FEED_TOKEN:''},{kind:'greatlink',payload:official(30)},'')).status,401);
 assert.equal((await push(env,{kind:'greatlink',payload:official(5)})).status,400);
 assert.equal((await push(env,{kind:'greatlink',payload:{statusCode:'1'}})).status,400);
 assert.equal((await push(env,{kind:'secrets',payload:{}})).status,400);
 assert.equal((await push(env,{kind:'news',payload:{headline:'no date'}})).status,400);
 assert.equal((await push(env,{kind:'headlines',payload:{...headlines,items:[]}})).status,400);
 assert.equal((await push(env,{kind:'headlines',payload:headlines},'wrong')).status,401);
 assert.equal(env.FEEDS.map.size,0);
});

test('the briefing is open to everyone using the app',async()=>{
 const original=globalThis.fetch;globalThis.fetch=upstream();const env=environment();
 try{
  assert.equal((await read(env,'owner-token')).status,404);
  assert.equal((await push(env,{kind:'news',payload:briefing})).status,200);
  assert.equal((await read(env)).status,200);
  assert.equal((await read(env,'other-token')).status,200);
  const ok=await read(env,'owner-token');
  assert.equal(ok.status,200);assert.equal(ok.headers.get('Cache-Control'),'private, no-store');assert.equal((await ok.json()).headline,'h');
 }finally{globalThis.fetch=original}
});

test('briefing validation requires a date, stories and fund outlooks',()=>{
 assert.equal(validateNews(briefing),briefing);
 assert.throws(()=>validateNews({...briefing,stories:[]}));
 assert.throws(()=>validateNews({...briefing,funds:undefined}));
});

test('news helpers filter, sort and flag stale briefings',()=>{
 assert.equal(filterStories(briefing.stories,'singapore').length,1);
 assert.equal(filterStories(briefing.stories,'all').length,2);
 const funds=[{name:'GreatLink B',stance:'neutral',tilt_pct:0,category:'Equity'},{name:'GreatLink A',stance:'positive',tilt_pct:1,category:'Bond'},{name:'GreatLink C',stance:'negative',tilt_pct:-2,category:'Equity'},{name:'GreatLink D',stance:'positive',tilt_pct:3,category:'Equity'}];
 assert.deepEqual(fundRows(funds).map(f=>f.name),['GreatLink C','GreatLink D','GreatLink A','GreatLink B']);
 assert.deepEqual(fundRows(funds,{stance:'positive',category:'Equity'}).map(f=>f.name),['GreatLink D']);
 assert.deepEqual(fundRows(funds,{search:'greatlink a'}).map(f=>f.name),['GreatLink A']);
 const now=Date.parse('2026-10-21T07:30:00+08:00');
 assert.equal(briefingAge('2026-10-21T07:30:00+08:00',now+(STALE_HOURS-1)*3600000).stale,false);
 assert.equal(briefingAge('2026-10-21T07:30:00+08:00',now+(STALE_HOURS+1)*3600000).stale,true);
 assert.equal(briefingAge('not a date',now).stale,true);
 assert.equal(percent(0.1234),'+12.3%');assert.equal(percent(-0.05),'-5.0%');assert.equal(percent(null),'—');
});

test('daily headlines are stored separately and open to everyone using the app',async()=>{
 const original=globalThis.fetch;globalThis.fetch=upstream();const env=environment();
 try{
  assert.equal((await read(env,'owner-token','headlines')).status,404);
  const pushed=await push(env,{kind:'headlines',payload:headlines});
  assert.deepEqual(await pushed.json(),{ok:true,kind:'headlines',items:1});
  assert.equal((await read(env,'owner-token')).status,404,'the monthly briefing is untouched');
  assert.equal((await read(env,undefined,'headlines')).status,200);
  assert.equal((await read(env,'other-token','headlines')).status,200);
  const ok=await read(env,'owner-token','headlines');
  assert.equal(ok.status,200);assert.equal(ok.headers.get('Cache-Control'),'private, no-store');assert.equal((await ok.json()).items[0].title,'t');
 }finally{globalThis.fetch=original}
});

test('headline validation needs a date and linked titles; briefings go stale after a month, headlines after a day',()=>{
 assert.equal(validateHeadlines(headlines),headlines);
 assert.throws(()=>validateHeadlines({...headlines,generated_at:''}));
 assert.throws(()=>validateHeadlines({...headlines,items:[{title:'x',url:'javascript:alert(1)'}]}));
 assert.throws(()=>validateHeadlines({...headlines,items:[{url:'https://example.com'}]}));
 const now=Date.parse('2026-10-21T07:30:00+08:00');
 assert.equal(briefingAge('2026-10-21T07:30:00+08:00',now+30*24*3600000).stale,false);
 assert.equal(briefingAge('2026-10-21T07:30:00+08:00',now+36*24*3600000).stale,true);
 assert.equal(briefingAge('2026-10-21T07:30:00+08:00',now+(HEADLINES_STALE_HOURS+1)*3600000,HEADLINES_STALE_HOURS).stale,true);
 assert.equal(filterStories(headlines.items,'world').length,0);
});

test('headline views hide non-market items, filter by theme and find the headlines behind a fund',()=>{
 const items=[{title:'a',region:'singapore',relevant:true,themes:['Singapore stocks'],funds:['18','02']},{title:'b',region:'world',relevant:false,themes:[],funds:[]},{title:'c',region:'world'},{title:'d',region:'world',relevant:true,themes:['technology'],funds:['09']}];
 assert.deepEqual(visibleHeadlines(items).map(i=>i.title),['a','c','d'],'untagged headlines stay visible');
 assert.deepEqual(visibleHeadlines(items,{showHidden:true}).map(i=>i.title),['a','b','c','d']);
 assert.deepEqual(visibleHeadlines(items,{theme:'technology'}).map(i=>i.title),['d']);
 assert.deepEqual(visibleHeadlines(items,{region:'world'}).map(i=>i.title),['c','d']);
 assert.deepEqual(headlinesForFund(items,'18').map(i=>i.title),['a']);
 assert.deepEqual(headlinesForFund(items,'2').map(i=>i.title),['a'],'fund codes match with or without leading zeros');
 assert.deepEqual(headlinesForFund(undefined,'18'),[]);
});

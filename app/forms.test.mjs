import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './_worker.js';
import {searchForms,formSize,howtoAnswer} from './forms.mjs';

// Admin Q&A (29 Nov 2026): a life question must never get the GI change-of-agent answer, and ASK entries say they are unconfirmed.
const HOWTO=[
 {q:'Who do I submit a GI (personal lines) Change of Servicing Agent form to?',a:'Email it to GEFAOps@greateasternlife.com.',status:'CONFIRMED',source:'GEFA BM GI Orientation Deck',keywords:['change of agent','change of servicing agent','takeover','GI']},
 {q:'How do I change the servicing agent on a LIFE policy?',a:'Not in the library yet.',status:'ASK',source:'not found',keywords:['life policy','change of agent','change of servicing agent']},
 {q:'Who do I submit nomination forms (trust or revocable nomination) to?',a:'Where a GEFA rep sends originals is not known.',status:'ASK',source:'nomination forms',keywords:['nomination','trust nomination','beneficiary']},
 {q:'Who do I email about commission?',a:'RepCommission-SG@greateasternlife.com.',status:'CONFIRMED',source:'deck',keywords:['commission','pay']}
];
test('admin Q&A answers who-to-submit questions and keeps life and GI apart',()=>{
 assert.match(howtoAnswer(HOWTO,'who do i submit the GI change of agent form to').text,/GEFAOps/);
 const life=howtoAnswer(HOWTO,'life policy change of agent submit to who');
 assert.match(life.text,/^Not confirmed yet\./);assert.match(life.source,/^To ask/);
 assert.match(howtoAnswer(HOWTO,'nomination form submit to who').text,/Not confirmed yet/);
 assert.match(howtoAnswer(HOWTO,'who do I email about commission').text,/RepCommission/);
 assert.match(howtoAnswer(HOWTO,'change of agent form submit to who').text,/^Which one do you mean\?[\s\S]*GI[\s\S]*LIFE/); // no life/GI hint → ask
 assert.equal(howtoAnswer(HOWTO,'show me John Tan'),null);  // not an admin question
 assert.equal(howtoAnswer(HOWTO,'who is my best client'),null); // admin words but no matching answer
});

const OWNER='11111111-2222-4333-8444-555555555555';
const FORMS=[
 {title:'Form 1 - Trust Nomination',code:'Form 1',group:'Nominations & Trusts',purpose:'Trust nomination: policy money goes to spouse and/or children in trust.',keywords:['trust','kids','children','beneficiary'],files:[{id:'a'.repeat(32),label:'Standard',bytes:245143}]},
 {title:'Form 4 - Revocable Nomination',code:'Form 4',group:'Nominations & Trusts',purpose:'Name anyone as beneficiary and keep the right to change it.',keywords:['nominate','beneficiary','parents'],files:[]},
 {title:'CS149 - Full or Partial Surrender Request (Non-ILP)',code:'CS149',group:'Policy Servicing',purpose:'Full or partial surrender (non-ILP).',keywords:['surrender','terminate','cash out'],files:[]},
 {title:'CDM 100 - Update of Personal Particulars',code:'CDM 100',group:'Policy Servicing',purpose:'Update personal particulars (address, phone, email).',keywords:['address','change address'],files:[]}
];

test('search finds forms by what the client wants, by code, and by group',()=>{
 assert.equal(searchForms(FORMS,'client wants his kids as beneficiary in trust')[0].code,'Form 1');
 assert.equal(searchForms(FORMS,'cs 149')[0].code,'CS149');
 assert.equal(searchForms(FORMS,'cash out policy')[0].code,'CS149');
 assert.equal(searchForms(FORMS,'change address')[0].code,'CDM 100');
 assert.deepEqual(searchForms(FORMS,'','Policy Servicing').map(f=>f.code),['CS149','CDM 100']);
 assert.equal(searchForms(FORMS,'zzzz').length,0);
 assert.equal(searchForms(FORMS,'').length,4);
 assert.equal(formSize(245143),'239 KB');assert.equal(formSize(3*1048576),'3.0 MB');
});

function kv(){const map=new Map();return {map,get:async(key,type)=>{if(!map.has(key))return null;const v=map.get(key);return type==='json'?JSON.parse(v):type==='arrayBuffer'?v:v},put:async(key,value)=>{map.set(key,value)}}}
const env=()=>({FEEDS:kv(),FEED_TOKEN:'relay-secret',SUPABASE_URL:'https://ref.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_x',OWNER_ID:OWNER,ASSETS:{fetch:async()=>new Response('static asset')}});
const supabase=async(url,init={})=>{if(String(url).endsWith('/auth/v1/user')){const auth=new Headers(init.headers).get('Authorization');return auth==='Bearer owner-token'?Response.json({id:OWNER}):auth==='Bearer other-token'?Response.json({id:'someone-else'}):new Response('{}',{status:401})}throw Error('unexpected fetch '+url)};
const get=(e,path,token)=>worker.fetch(new Request('https://alfred.example'+path,{headers:token?{Authorization:'Bearer '+token}:{}}),e);

test('forms list and PDFs are open to everyone using the app and never cached publicly',async()=>{
 const original=globalThis.fetch;globalThis.fetch=supabase;const e=env(),id='b'.repeat(32),pdf=new TextEncoder().encode('%PDF-1.4 synthetic').buffer;
 e.FEEDS.map.set('forms:index',JSON.stringify({schemaVersion:1,forms:FORMS}));e.FEEDS.map.set('form:'+id,pdf);
 try{
  for(const token of [null,'other-token','bad-token']){
   assert.equal((await get(e,'/api/forms/index',token)).status,200);
   assert.equal((await get(e,'/api/forms/file?id='+id,token)).status,200);
  }
  const index=await get(e,'/api/forms/index','owner-token');
  assert.equal(index.status,200);assert.equal(index.headers.get('cache-control'),'private, no-store');assert.equal((await index.json()).forms.length,4);
  const file=await get(e,'/api/forms/file?id='+id,'owner-token');
  assert.equal(file.status,200);assert.equal(file.headers.get('content-type'),'application/pdf');assert.equal(file.headers.get('cache-control'),'private, no-store');
  assert.match(new TextDecoder().decode(await file.arrayBuffer()),/^%PDF/);
  assert.equal((await get(e,'/api/forms/file?id=../news:latest','owner-token')).status,400);
  assert.equal((await get(e,'/api/forms/file?id='+'c'.repeat(32),'owner-token')).status,404);
 }finally{globalThis.fetch=original}
});

test('forms are not part of the public site or the offline cache',async()=>{
 const {readFileSync}=await import('node:fs');
 const sw=readFileSync(new URL('./sw.js',import.meta.url),'utf8');
 assert.ok(sw.includes("'./forms.mjs'"));assert.ok(!/forms:index|api\/forms|\.pdf'/.test(sw));
 assert.ok(sw.includes("!url.pathname.includes('/api/')"),'API responses (form PDFs) must never enter the service worker cache');
});

test('Ask G.T.R. finds library forms and offers Open buttons',async()=>{
 const {formAnswer,isFormQuestion}=await import('./forms.mjs');
 const list=[...FORMS,{title:'Change of Servicing Agent / Letter of Appointment',code:'',group:'Policy Servicing',purpose:'Change the servicing representative (take over a policy).',keywords:['servicing agent','take over','transfer agent'],files:[{id:'b'.repeat(32),label:'Standard',bytes:1000}]}];
 assert.equal(formAnswer(list,'show Grace'),null);assert.ok(isFormQuestion('give me change of agent form'));
 const a=formAnswer(list,'give me change of agent form');
 assert.match(a.text,/^1\. Change of Servicing Agent/);assert.equal(a.actions[0].formId,'b'.repeat(32));
 assert.match(formAnswer(list,'trust form for kids').text,/Trust Nomination/);
 assert.match(formAnswer(list,'form zzzz').text,/No form in the Great Eastern library matches "zzzz"/);
});

test('the product library (/api/docs) is open to everyone using the app and never cached publicly',async()=>{
 const original=globalThis.fetch;globalThis.fetch=supabase;const e=env(),id='d'.repeat(32),pdf=new TextEncoder().encode('%PDF-1.4 synthetic').buffer;
 e.FEEDS.map.set('docs:index',JSON.stringify({schemaVersion:1,docs:[{id,title:'X'}]}));e.FEEDS.map.set('doc:'+id,pdf);
 try{
  for(const token of [null,'other-token']){assert.equal((await get(e,'/api/docs/index',token)).status,200);assert.equal((await get(e,'/api/docs/file?id='+id,token)).status,200)}
  const index=await get(e,'/api/docs/index','owner-token');assert.equal(index.status,200);assert.equal(index.headers.get('cache-control'),'private, no-store');
  const file=await get(e,'/api/docs/file?id='+id,'owner-token');assert.equal(file.status,200);assert.equal(file.headers.get('cache-control'),'private, no-store');
  assert.equal((await get(e,'/api/docs/file?id=../forms:index','owner-token')).status,400);
  assert.equal((await get(e,'/api/docs/file?id='+'e'.repeat(32),'owner-token')).status,404);
 }finally{globalThis.fetch=original}
});

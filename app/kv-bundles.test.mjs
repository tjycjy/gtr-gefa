import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './_worker.js';

// Cloudflare's free tier allows 1,000 KV writes a day (31 Oct 2026 alert at 50%): market batches and fund history are bundled.
function fakeEnv(){
 const store=new Map(),writes=[];
 const FEEDS={
  async get(k,type){const v=store.get(k);return v===undefined?null:type==='json'?JSON.parse(v):v},
  async put(k,v){writes.push(k);store.set(k,v)},
 };
 return {env:{FEEDS,FEED_TOKEN:'secret-token'},store,writes};
}
const auth={Authorization:'Bearer secret-token'};
const push=(env,kind,payload)=>worker.fetch(new Request('https://preview.example/api/feeds/push',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({kind,payload})}),env);
const get=(env,path)=>worker.fetch(new Request('https://preview.example'+path,{headers:auth}),env);
const series=s=>({s,name:s,group:'Test',daily:{t:Array.from({length:30},(_,i)=>`2026-09-${String(i+1).padStart(2,'0')}`),...Object.fromEntries(['o','h','l','c'].map(k=>[k,Array(30).fill(10)]))}});
const at='2026-10-31T10:00:00+00:00';

test('a numbered market batch is one write, and each symbol is still served',async()=>{
 const {env,writes}=fakeEnv();
 const names=Array.from({length:12},(_,i)=>'S'+i);
 assert.equal((await push(env,'markets',{generated_at:at,batch:0,symbols:names.slice(0,6).map(series)})).status,200);
 assert.equal((await push(env,'markets',{generated_at:at,batch:1,symbols:names.slice(6).map(series)})).status,200);
 const where=Object.fromEntries(names.map((s,i)=>[s,i<6?0:1]));
 assert.equal((await push(env,'markets-index',{generated_at:at,symbols:names.map(s=>({s,last:10})),where})).status,200);
 assert.deepEqual(writes,['mkt:b:0','mkt:b:1','mkt:index']);  // 3 writes for 12 symbols, not 13
 const item=await (await get(env,'/api/markets/symbol?s=S7')).json();
 assert.equal(item.s,'S7');assert.equal(item.generated_at,at);
});

test('an old-style push (no batch or chunk number) and old per-symbol keys still work',async()=>{
 const {env,writes}=fakeEnv();
 await push(env,'markets',{generated_at:at,symbols:['AA','BB'].map(series)});
 await push(env,'greatlink-history',{generated_at:at,funds:{'05':{dates:['2026-10-30'],bid:[1]}}});
 assert.deepEqual(writes,['mkt:AA','mkt:BB','glh:05']);
 assert.equal((await (await get(env,'/api/markets/symbol?s=BB')).json()).s,'BB');
});

test('each numbered fund-history chunk is one write, read back per fund, newest copy winning',async()=>{
 const {env,writes,store}=fakeEnv();
 const fund=bid=>({dates:['2026-10-29','2026-10-30'],bid:[bid,bid+0.01]});
 await push(env,'greatlink-history',{generated_at:'2026-10-30T10:00:00+00:00',chunk:1,funds:{'09':fund(1.0)}});  // an older run had 09 in chunk 1
 await push(env,'greatlink-history',{generated_at:at,chunk:0,funds:{'09':fund(1.2),'18':fund(2.5)}});
 await push(env,'greatlink-history',{generated_at:at,chunk:1,funds:{'31':fund(0.9)}});
 assert.deepEqual(writes,['glh:c:1','glh:c:0','glh:c:1']);
 store.set('glh:44',JSON.stringify(fund(3)));  // written before the change: still found
 const body=await (await get(env,'/api/greatlink/history?codes=09,31,44')).json();
 assert.deepEqual(Object.keys(body.funds).sort(),['09','31','44']);
 assert.equal(body.funds['18'],undefined);
 assert.equal(body.funds['09'].bid[0],1.2);
});

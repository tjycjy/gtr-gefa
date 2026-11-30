import test from 'node:test';
import assert from 'node:assert/strict';
import {giOpportunities,giRenewals,nextRenewal,compareQuotes,DRIVE_AND_SAVE_PLUS} from './gi-hub.mjs';

const P=(id,tags,policies=[])=>({id,kind:'client',name:'Client '+id,tags,policies});
test('opportunities come from tags with no matching GI policy; non-GEG products are marked',()=>{
 const people=[P('a',['driver','traveller']),P('b',['driver'],[{id:'x',category:'motor',productName:'Car'}]),P('c',['pet_owner','sports']),P('d',['helper','homeowner'],[{id:'y',category:'home',archivedAt:'2026-01-01'}])];
 const o=giOpportunities(people,'2026-11-16'),key=o.map(x=>x.person.id+':'+x.category);
 assert.ok(key.includes('a:motor')&&key.includes('a:travel'));assert.ok(!key.includes('b:motor'),'already has motor');
 assert.ok(key.includes('d:home'),'archived policies do not count');assert.ok(key.includes('d:maid'));
 const pet=o.find(x=>x.category==='pet');assert.equal(pet.sellable,true,'owner getting ComGI (17 Nov 2026)');
 assert.match(o.find(x=>x.person.id==='a'&&x.category==='motor').message,/^Hi Client!.*Drive and Save Plus/);
});
test('renewals in the next 60 days, including policies sold by other agents',()=>{
 assert.equal(nextRenewal({startDate:'2024-12-20',premiumFrequency:'annual'},'2026-11-16'),'2026-12-20');
 assert.equal(nextRenewal({detailFacts:{coverageExpiry:'2027-01-05'},startDate:'2020-01-01'},'2026-11-16'),'2027-01-05');
 assert.equal(nextRenewal({category:'travel',startDate:'2026-01-01'},'2026-11-16'),null);
 const people=[P('a',[],[{id:'m',category:'motor',productName:'Drive and Save Plus',startDate:'2025-12-01'},{id:'h',category:'home',startDate:'2025-06-01'}]),P('b',[],[{id:'o',category:'maid',soldBy:'other',startDate:'2024-01-10'}])];
 const r=giRenewals(people,'2026-11-16');
 assert.deepEqual(r.map(x=>x.policy.id),['m','o']);assert.equal(r[1].mine,false);assert.match(r[1].message,/compare your renewal/);
});
test('quote comparison finds the cheapest and best values',()=>{
 const c=compareQuotes([{...DRIVE_AND_SAVE_PLUS,premium:'1338',excess:'600'},{insurer:'Other A',premium:'1290',pa:'50000',excess:'750'},{insurer:'',premium:''}]);
 assert.equal(c.filled.length,2);assert.equal(c.cheapest.insurer,'Other A');assert.equal(c.best.pa,120000);assert.equal(c.best.excess,600);
});

test('business lines show 90 days before renewal, personal lines 60',()=>{
 const p=[{id:'c',name:'Acme Pte Ltd',kind:'client',policies:[{id:'1',category:'marine_cargo',status:'active',soldBy:'other',startDate:'2025-02-10'},{id:'2',category:'motor',status:'active',soldBy:'other',startDate:'2025-02-10'}]}];
 assert.deepEqual(giRenewals(p,'2026-11-18').map(r=>r.policy.category),['marine_cargo']);
 assert.deepEqual(giRenewals(p,'2026-12-20').map(r=>r.policy.category).sort(),['marine_cargo','motor']);
});
test('plan comparison page opens and each quote can be a different plan type (owner, 19 Nov 2026)',async()=>{
 const {mountGiHub}=await import('./gi-hub.mjs');globalThis.fetch??=()=>Promise.resolve({ok:false});
 const handlers={};const root={innerHTML:'',isConnected:true,querySelector:()=>null,
  querySelectorAll:sel=>{const m=sel.match(/^\[data-(qtype)\]$/);if(!m)return [];return [0,1,2].map(i=>handlers[i]??={dataset:{qtype:String(i)},value:''})}};
 mountGiHub(root,{records:()=>[],today:'2026-11-19',lifeOnly:true});
 assert.match(root.innerHTML,/Plan comparison/);assert.equal((root.innerHTML.match(/data-qtype=/g)||[]).length,3);
 assert.doesNotMatch(root.innerHTML,/data-gitype/,'no type buttons on the life page');
 const chosen=()=>[...root.innerHTML.matchAll(/<option value="(\w+)" selected>/g)].map(m=>m[1]).filter(v=>/^(term|wholelife|iul|ci|accident|shield|careshield|income|endowment|investment|retirement)$/.test(v));
 assert.deepEqual(chosen(),['term','wholelife','investment'],'opens with three different kinds of plan');
 assert.match(root.innerHTML,/Different kinds of plan side by side/);
 assert.match(root.innerHTML,/<th>Funds<\/th><td class="muted">—<\/td><td class="muted">—<\/td><td><input/);
 handlers[1].value='iul';handlers[1].onchange();
 assert.deepEqual(chosen(),['term','iul','investment']);
});

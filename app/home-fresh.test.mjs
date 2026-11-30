import test from 'node:test';
import assert from 'node:assert/strict';
import {freshHomeHTML,statLists} from './home-fresh.mjs';

test('month-card numbers open the clients behind them (owner, 20 Nov 2026)',()=>{
 const day='2026-11-20';
 const a={id:'a',kind:'client',name:'Ann',reviewDue:'2026-11-25',policies:[{id:'p',status:'active',category:'hospital',productName:'Shield'}]};
 const b={id:'b',kind:'client',name:'Ben',followUp:'2026-11-03'};
 const c={id:'c',kind:'client',name:'Cat',reviewDue:'2026-12-02'};
 const html=freshHomeHTML([a,b,c],{day});
 for(const k of ['policies','reviews','upsell'])assert.ok(html.includes(`data-fh-stat="${k}"`)&&html.includes(`data-fh-list="${k}"`),k);
 const {policies,reviews,upsell}=statLists([a,b,c],[a,b,c].map(p=>({person:p,withUs:p.id==='a'?1:0,target:7,toGo:p.id==='a'?6:7,missing:p.id==='a'?[{label:'Accident'}]:[{label:'Hospital'},{label:'Accident'}]})),day);
 assert.deepEqual(policies.map(x=>x.person.id),['b','c','a'],'fewest policies first');
 assert.deepEqual(reviews.map(x=>x.person.id),['b','a'],'this month only, by date');assert.match(reviews[0].line,/overdue/);assert.equal(reviews[1].badge,'25/11');
 assert.deepEqual(upsell.map(x=>[x.person.id,x.badge]),[['b','2'],['c','2'],['a','1']]);assert.equal(upsell[0].line,'Hospital, Accident');
 assert.ok(html.includes('data-person="a"'),'each row opens the client');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {validateItem,lifeItems,insuranceStatus,itemDates,validateGoal,goalProgress,goalList,unanswered,applyAnswer,itemTags} from './life-details.mjs';
import {groupsOf} from './audiences.mjs';

test('pets, helpers, homes and cars are validated and matched to recorded policies',()=>{
 const milo=validateItem({type:'pet',name:'Milo',animal:'Dog',breed:'Corgi',birthday:'2022-03-01',microchipped:'Yes'});
 assert.equal(milo.animal,'Dog');assert.throws(()=>validateItem({type:'pet',animal:'Dog'}),/name/);assert.throws(()=>validateItem({type:'pet',name:'X',birthday:'01/03/2022'}),/DD\/MM/);
 const p={lifeItems:[milo,{id:'b',type:'pet',name:'Luna',animal:'Cat'},{id:'c',type:'helper',name:'Siti',permitExpiry:'2026-12-20',insured:'other'}],
  assetLedger:[{id:'h1',type:'Property',name:'Blk 123 Tampines'}],policies:[{id:'x',status:'active',category:'pet',productName:'PetCare'}]};
 assert.equal(lifeItems(p).length,4,'property asset shows as a home row');
 const s=insuranceStatus(p);
 assert.equal(s.get(milo.id).status,'me');assert.ok(s.get(milo.id).fromPolicies);assert.equal(s.get('b').status,'');assert.equal(s.get('c').status,'other');assert.equal(s.get('asset:h1').status,'');
 assert.deepEqual([...itemTags(p)].sort(),['helper','homeowner','pet_owner']);
 assert.ok(groupsOf(p,'2026-11-17').has('pet_owner'),'rows feed the lifestyle tags');
 assert.match(itemDates(p,'2026-11-17')[0].label,/Siti's work permit/);
});

test('goal progress grows today\'s target by inflation and works out the monthly saving',()=>{
 const g=validateGoal({type:'holiday',label:'Japan',target:10000,targetYear:2028,saved:2000,monthly:0});
 const r=goalProgress(g,{year:2026,inflationPercent:3,growthPercent:0});
 assert.equal(Math.round(r.future),10609);assert.equal(Math.round(r.needMonthly),Math.round((10609-2000)/24));assert.equal(r.onTrack,false);
 assert.throws(()=>validateGoal({type:'holiday',target:0,targetYear:2028}),/amount/);
 const list=goalList({monthlyExpenses:{state:'known',value:3000},assetLedger:[{type:'Cash',currentValue:9000}],goalPlans:[g]},{year:2026,children:[{name:'Ava',age:5}]});
 const em=list.find(x=>x.type==='emergency');assert.equal(em.target,18000);assert.equal(em.percentNow,50);
 assert.ok(list.find(x=>x.type==='education').unset);assert.ok(list.find(x=>x.type==='retirement').unset);assert.ok(list.some(x=>x.label==='Japan'));
});

test('unanswered questions turn answers into the real fields',()=>{
 const p={name:'A',birthday:'1990-01-01',annualIncome:{state:'not_collected',value:null}};
 const keys=unanswered(p).map(q=>q.key);
 assert.ok(!keys.includes('birthday'));assert.ok(keys.includes('annualIncome'));assert.ok(keys.includes('pet'));
 assert.deepEqual(applyAnswer(p,'annualIncome','5000'),{annualIncome:{state:'known',value:60000}});
 assert.deepEqual(applyAnswer(p,'desiredIncome','4000').retirementPlan,{desiredMonthlyIncome:4000});
 assert.equal(applyAnswer(p,'pet','no').lifeAnswers.pet,'no');
 assert.throws(()=>applyAnswer(p,'birthday','1/1/1990'),/DD\/MM/);
 assert.deepEqual(applyAnswer({estate:{will:'complete'}},'lpa','needs_discussion'),{estate:{will:'complete',lpa:'needs_discussion'}});
 assert.throws(()=>applyAnswer(p,'trust','Yes'),/Choose/);
 assert.ok(keys.includes('trust'));assert.ok(!unanswered({...p,estate:{trust:'complete'}}).some(q=>q.key==='trust'));
 assert.ok(!unanswered({...p,lifeAnswers:{will:'Yes'}}).some(q=>q.key==='will'));
 assert.deepEqual(unanswered({entityType:'company'}),[]);
});

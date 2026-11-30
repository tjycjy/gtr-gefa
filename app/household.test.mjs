import test from 'node:test';
import assert from 'node:assert/strict';
import {validateHousehold,validateHouseholdPerson,validateHouseholdItem,householdFor,householdSnapshot,createHouseholdPositionPlan} from './household.mjs';
import {householdReportHTML} from './household-panel.mjs';

const fact=value=>({state:'known',value});
const people=[
 {id:'adult-a',kind:'client',name:'TEST / SYNTHETIC Adult A',annualIncome:fact(120000),monthlyExpenses:fact(3000),assets:fact(200000),liabilities:fact(40000),assetLedger:[{id:'joint-1',currentValue:200000}]},
 {id:'adult-b',kind:'lead',name:'TEST / SYNTHETIC Adult B',annualIncome:fact(60000),monthlyExpenses:fact(2000),assets:fact(200000),liabilities:fact(10000),assetLedger:[{id:'joint-1',currentValue:200000}]},
 {id:'child',kind:'lead',name:'TEST / SYNTHETIC Child',annualIncome:fact(0),monthlyExpenses:fact(0),assets:fact(0),liabilities:fact(0)}
];
const members=[{personId:'adult-a',role:'self'},{personId:'adult-b',role:'spouse'},{personId:'child',role:'child'}];
test('explicit household links distinct unchanged people',()=>{const before=structuredClone(people);const h=validateHousehold({id:'house-1',name:'Synthetic family',members},people);assert.equal(h.kind,'form');assert.equal(h.category,'household');assert.equal(householdFor('adult-b',[...people,h]).id,'house-1');assert.deepEqual(people,before)});
test('household rejects duplicate, unknown and multiple reference members',()=>{assert.throws(()=>validateHousehold({name:'x',members:[members[0],members[0]]},people),/once/);assert.throws(()=>validateHousehold({name:'x',members:[members[0],{personId:'absent',role:'child'}]},people),/saved people/);assert.throws(()=>validateHousehold({name:'x',members:[members[0],{personId:'adult-b',role:'self'}]},people),/exactly one/)});
test('household sums adults and counts a shared holding ID once',()=>{const h=validateHousehold({id:'house-1',name:'Synthetic family',members},people);const s=householdSnapshot(h,people);assert.equal(s.annualIncome,180000);assert.equal(s.monthlyExpenses,5000);assert.equal(s.monthlySurplus,10000);assert.equal(s.assets,200000);assert.equal(s.liabilities,50000);assert.equal(s.netWorth,150000);assert.deepEqual(s.duplicateAssetIds,['joint-1'])});
test('missing fact keeps household aggregate unknown',()=>{const h=validateHousehold({name:'Synthetic family',members},people);const changed=structuredClone(people);changed[1].annualIncome={state:'not_collected',value:null};assert.equal(householdSnapshot(h,changed).annualIncome,null);assert.equal(householdSnapshot(h,changed).monthlySurplus,null)});
test('household export uses an allowlist and escapes names',()=>{const h=validateHousehold({name:'Synthetic <family>',members},people);const source=structuredClone(people);source[0].privateNotes='SECRET ADVISER NOTE';source[1].expectedCommission=9999;const html=householdReportHTML(h,householdSnapshot(h,source));assert.match(html,/Synthetic &lt;family&gt;/);assert.match(html,/S\$150,000/);assert.doesNotMatch(html,/SECRET ADVISER NOTE|9999|expectedCommission/)});
test('dated plan freezes the household result and rejects empty facts',()=>{const h=validateHousehold({id:'house-1',name:'Synthetic family',members},people),snapshot=householdSnapshot(h,people);const plan=createHouseholdPositionPlan({household:h,snapshot,clientId:'adult-a',id:'plan-1',now:'2026-10-12T00:00:00Z'});assert.equal(plan.result.netWorth,150000);snapshot.netWorth=999;assert.equal(plan.result.netWorth,150000);assert.throws(()=>createHouseholdPositionPlan({household:h,snapshot:{members:snapshot.members,annualIncome:null,monthlyExpenses:null,assets:null,liabilities:null},clientId:'adult-a'}),/at least one financial fact/)});

const share=(personId,percent)=>({personId,percent});
const syntheticFamily=[
 {...people[0],assetLedger:[],annualIncome:fact(120000),monthlyExpenses:fact(9999)},
 {...people[1],assetLedger:[],annualIncome:fact(60000),monthlyExpenses:fact(9999)},
 validateHouseholdPerson({id:'child-1',name:'TEST / SYNTHETIC Child One'}),
 validateHouseholdPerson({id:'child-2',name:'TEST / SYNTHETIC Child Two'}),
 validateHouseholdPerson({id:'parent-1',name:'TEST / SYNTHETIC Parent'})
];
const familyMembers=[{personId:'adult-a',role:'self'},{personId:'adult-b',role:'spouse'},{personId:'child-1',role:'child'},{personId:'child-2',role:'child'},{personId:'parent-1',role:'parent'}];
const familyItems=[
 {id:'home-1',type:'asset',name:'Joint home',amount:1000000,owners:[share('adult-a',50),share('adult-b',50)]},
 {id:'mortgage-1',type:'liability',name:'Joint mortgage',amount:400000,owners:[share('adult-a',50),share('adult-b',50)],payers:[share('adult-a',70),share('adult-b',30)]},
 {id:'investment-a',type:'asset',name:'Individual investment A',amount:100000,owners:[share('adult-a',100)]},
 {id:'investment-b',type:'asset',name:'Individual investment B',amount:50000,owners:[share('adult-b',100)]},
 {id:'savings-1',type:'asset',name:'Joint savings',amount:20000,owners:[share('adult-a',50),share('adult-b',50)]},
 {id:'expenses-1',type:'expense',name:'Household living costs',amount:5000,payers:[share('adult-a',60),share('adult-b',40)]}
];
test('five-person household uses dependant forms and counts each canonical item once',()=>{
 const h=validateHousehold({id:'family-1',name:'TEST / SYNTHETIC Family',members:familyMembers,items:familyItems},syntheticFamily);
 assert.equal(h.schemaVersion,2);assert.equal(syntheticFamily.filter(row=>['lead','client'].includes(row.kind)).length,2);
 const s=householdSnapshot(h,syntheticFamily);assert.equal(s.members.length,5);assert.equal(s.assets,1170000);assert.equal(s.liabilities,400000);assert.equal(s.netWorth,770000);assert.equal(s.annualIncome,180000);assert.equal(s.monthlyExpenses,5000);assert.equal(s.monthlySurplus,10000);
 assert.deepEqual(s.attributed.slice(0,2).map(row=>row.assets),[610000,560000]);assert.deepEqual(s.attributed.slice(0,2).map(row=>row.liabilities),[200000,200000]);assert.deepEqual(s.attributed.slice(0,2).map(row=>row.monthlyPayments),[3000,2000]);
 assert.deepEqual(s.attributed.slice(0,2).map(row=>row.netWorth),[410000,360000]);
 assert.equal(s.attributed[2].assets,0);
});
test('household report renders ownership, attribution and unknown protection without private records',()=>{
 const h=validateHousehold({name:'TEST / SYNTHETIC Family',members:familyMembers,items:familyItems,goals:'Education <review>'},syntheticFamily);
 const html=householdReportHTML(h,householdSnapshot(h,[...syntheticFamily,{id:'private',kind:'note',text:'SECRET PRIVATE NOTE'}]));
 assert.match(html,/Joint home/);assert.match(html,/TEST \/ SYNTHETIC Adult A 50%/);
 assert.match(html,/S\$610,000/);assert.match(html,/S\$200,000/);
 assert.match(html,/Education &lt;review&gt;/);assert.match(html,/Not collected/);
 assert.doesNotMatch(html,/SECRET PRIVATE NOTE|undefined|NaN/);
});
test('allocation validation rejects duplicate identity, missing member, bad percentage and duplicate canonical IDs',()=>{
 const ids=familyMembers.map(row=>row.personId);
 assert.throws(()=>validateHouseholdItem({...familyItems[0],owners:[share('adult-a',60),share('adult-b',30)]},ids),/100%/);
 assert.throws(()=>validateHouseholdItem({...familyItems[0],owners:[share('adult-a',50),share('adult-a',50)]},ids),/distinct/);
 assert.throws(()=>validateHouseholdItem({...familyItems[0],owners:[share('absent',100)]},ids),/distinct/);
 assert.throws(()=>validateHouseholdItem({...familyItems[5],payers:[share('adult-a',101)]},ids),/distinct/);
 assert.throws(()=>validateHousehold({name:'x',members:familyMembers,items:[familyItems[0],familyItems[0]]},syntheticFamily),/canonical ID/);
});
test('unlinking an allocated person blocks until holdings are reallocated; identities are preserved',()=>{
 const original=structuredClone(syntheticFamily);
 const withoutSpouse=familyMembers.filter(row=>row.personId!=='adult-b');
 assert.throws(()=>validateHousehold({name:'x',members:withoutSpouse,items:familyItems},syntheticFamily),/allocation/);
 const withoutParent=familyMembers.filter(row=>row.personId!=='parent-1');
 const h=validateHousehold({name:'x',members:withoutParent,items:familyItems},syntheticFamily);
 assert.equal(h.members.length,4);assert.deepEqual(syntheticFamily,original);
});
test('separate same-name holdings remain distinct and itemized category excludes legacy summary',()=>{
 const h=validateHousehold({name:'x',members:familyMembers,items:[familyItems[0],{...familyItems[0],id:'home-2'}]},syntheticFamily);
 assert.equal(householdSnapshot(h,syntheticFamily).assets,2000000);
 assert.equal(householdSnapshot(h,syntheticFamily).liabilities,50000);
});
test('household planning keeps explicit dependant needs, protection and retirement illustrations separate',()=>{
 const adults=structuredClone(syntheticFamily);
 adults[0].policies=[{id:'death-a',category:'death',status:'active',productName:'Synthetic death A',sumAssured:200000,premiumFrequency:'annual',premiumAmount:0}];
 adults[1].policies=[{id:'death-b',category:'death',status:'active',productName:'Synthetic death B',sumAssured:100000,premiumFrequency:'annual',premiumAmount:0}];
 adults[0].retirementPlan={currentAge:40,retirementAge:65,planningAge:90,desiredMonthlyIncome:5000,cpfLifeMonthlyPayout:1000,currentRetirementAssets:100000,annualAdditions:12000,annualGrowthPercent:0};
 adults[1].retirementPlan={currentAge:40,retirementAge:65,planningAge:90,desiredMonthlyIncome:3000,cpfLifeMonthlyPayout:1000,currentRetirementAssets:50000,annualAdditions:6000,annualGrowthPercent:0};
 const detailed=familyMembers.map(row=>({...row,financialDependant:['child','parent'].includes(row.role),annualSupportNeed:row.role==='child'?row.personId==='child-1'?10000:8000:row.role==='parent'?6000:null,supportYears:row.role==='child'?row.personId==='child-1'?10:12:row.role==='parent'?5:null}));
 const h=validateHousehold({name:'x',members:detailed,items:familyItems,goals:'Synthetic education and eldercare'},adults),s=householdSnapshot(h,adults);
 assert.equal(s.householdDeathTarget,1620000);assert.equal(s.householdDeathCover,300000);assert.equal(s.householdDeathShortfall,1320000);
 assert.equal(s.retirementShortfall,1200000);assert.equal(s.dependantFundingNeed,226000);assert.equal(s.goals,'Synthetic education and eldercare');
 assert.equal(s.householdCiShortfall,null); // Unknown CI coverage is not an invented zero.
});
test('household CI and early CI stay unknown until each adult records coverage, then accept explicit zero',()=>{
 const adults=structuredClone(syntheticFamily);
 const h=validateHousehold({name:'Synthetic protection',members:familyMembers,items:familyItems},adults);
 assert.equal(householdSnapshot(h,adults).householdCiShortfall,null);
 adults[0].ciCover=fact(0);adults[0].eciCover=fact(0);
 assert.equal(householdSnapshot(h,adults).householdCiShortfall,null);
 adults[1].ciCover=fact(0);adults[1].eciCover=fact(0);
 const result=householdSnapshot(h,adults);
 assert.equal(result.householdCiShortfall,720000);
 assert.equal(result.householdEciShortfall,360000);
});
test('family roles are additive, reciprocal and never stored one-sided',async()=>{
 const {relationBetween,familyView,HOUSEHOLD_ROLES}=await import('./household.mjs');
 for(const r of ['self','spouse','partner','child','parent','dependant','other'])assert.ok(HOUSEHOLD_ROLES.includes(r));// existing households stay valid
 const gp={id:'gp',kind:'lead',name:'TEST / SYNTHETIC Grandparent',annualIncome:fact(0),assets:fact(0),liabilities:fact(0)};
 const h=validateHousehold({id:'house-1',name:'Synthetic family',members:[...members,{personId:'gp',role:'parent'},{personId:'aunt',role:'other',roleLabel:'Godmother'}]},[...people,gp,{id:'aunt',kind:'lead',name:'TEST / SYNTHETIC Aunt',assets:fact(0),liabilities:fact(0)}]);
 assert.equal(h.members.find(m=>m.personId==='aunt').roleLabel,'Godmother');assert.equal(h.members.find(m=>m.personId==='gp').roleLabel,undefined);
 assert.equal(relationBetween(h,'adult-a','child'),'Child');assert.equal(relationBetween(h,'child','adult-a'),'Parent');
 assert.equal(relationBetween(h,'child','adult-b'),'Parent');assert.equal(relationBetween(h,'child','gp'),'Grandparent');assert.equal(relationBetween(h,'gp','child'),'Grandchild');
 assert.equal(relationBetween(h,'adult-a','aunt'),'Godmother');assert.equal(relationBetween(h,'child','child'),null);
 // Historical and complex arrangements save; two current spouses/partners only warn.
 const {householdWarnings}=await import('./household.mjs');
 const two=validateHousehold({name:'x',members:[...members,{personId:'gp',role:'partner'}]},[...people,gp]);assert.equal(householdWarnings(two).length,1);
 const hist=validateHousehold({name:'x',members:[...members,{personId:'gp',role:'spouse',status:'former',since:'2001-05-01',until:'2010-02-01'}]},[...people,gp]);
 assert.deepEqual(householdWarnings(hist),[]);assert.equal(hist.members.at(-1).status,'former');assert.equal(relationBetween(hist,'adult-a','gp'),'Former spouse');
 assert.equal(householdSnapshot(hist,[...people,gp]).members.length,3);// a former spouse is not in combined finances
 assert.throws(()=>validateHousehold({name:'x',members:[...members,{personId:'gp',role:'spouse',since:'2010-01-01',until:'2001-01-01'}]},[...people,gp]),/end before/);
 assert.throws(()=>validateHousehold({name:'x',members:[members[0],{personId:'adult-a',role:'child'}]},people),/themselves/);
 const view=familyView(h,[...people,gp,{id:'aunt',kind:'lead',name:'TEST / SYNTHETIC Aunt',assets:fact(0),liabilities:fact(0)}],'child');
 assert.equal(view.members.find(m=>m.personId==='gp').generation,-2);assert.equal(view.members.find(m=>m.personId==='child').generation,0);
 assert.equal(view.snapshot.assets,200000);// the shared holding is counted once
});

test('families that share someone are joined, each relationship worked out through the shared person',async()=>{
 const {joinFamily,composeRole}=await import('./household.mjs');
 const mine={members:[{personId:'jy',role:'self'},{personId:'ss',role:'sibling'}]};
 const dads=[{personId:'bl',role:'self'},{personId:'jy',role:'child'},{personId:'ss',role:'child'},{personId:'mum',role:'spouse'},{personId:'gma',role:'parent'},{personId:'bro',role:'sibling'}];
 const roles=Object.fromEntries(joinFamily(mine,dads,'jy').map(m=>[m.personId,m.role==='other'?m.roleLabel:m.role]));
 assert.deepEqual(roles,{jy:'self',ss:'sibling',bl:'parent',mum:'parent',gma:'grandparent',bro:'Aunt / Uncle'});
 const sisters={members:[{personId:'ss',role:'self'},{personId:'jy',role:'sibling'}]};
 assert.equal(joinFamily(sisters,dads,'jy').find(m=>m.personId==='bl').role,'parent','same answer from the other side');
 assert.equal(joinFamily(mine,dads,'jy').find(m=>m.personId==='bro').gen,-1,'an uncle sits with the parents in the tree');
 assert.deepEqual(composeRole('parent','child'),{role:'sibling'});
 assert.equal(composeRole('sibling','child').roleLabel,'Niece / Nephew');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {GI_TYPES,INSURERS,gePlan,planFor,insurerPlans,insurersWithPlans,blankQuotes,quoteName,compareGi,giSheet,afterDiscount,GE_PROMOS,lifeView,rowApplies} from './gi-compare.mjs';

test('every type has rows; GE plans come prefilled from the brochures',()=>{
 for(const [k,t] of Object.entries(GI_TYPES)){assert.ok(t.rows.length>=5,k);assert.equal(t.rows[0][0],'premium',k)}
 assert.equal(gePlan('maid','Platinum').hospital,90000);assert.equal(gePlan('maid','Gold').copay,'No co-payment');assert.match(gePlan('maid','Silver').copay,/75%/);
 assert.equal(gePlan('home','Premier').liability,1000000);assert.equal(gePlan('travel','Gold').medicalOverseas,500000);
 assert.equal(gePlan('pa','Plan D').premium,606.04);assert.equal(gePlan('ev','GREAT EV Protect').charger,5000);
 assert.deepEqual(blankQuotes('pet').map(q=>q.insurer),['Etiqa','Liberty','MSIG']);assert.doesNotMatch(GI_TYPES.pet.note,/ComGI/);
});
test('other insurers prefill from their brochures, three quotes ready to compare',()=>{
 assert.equal(INSURERS[0][0],'GEG');assert.ok(!INSURERS.some(([,l])=>/ComGI/.test(l)));
 assert.deepEqual(insurersWithPlans('travel'),['GEG','AIG','Etiqa','MSIG','Sompo','Tokio Marine']);assert.deepEqual(blankQuotes('travel').map(q=>q.insurer),['GEG','AIG','Etiqa']);
 const golf=planFor('golf','MSIG','Plan C');assert.equal(golf.premium,109);assert.equal(golf.holeInOne,2000);assert.match(golf.source,/Golfer/);
 assert.deepEqual(blankQuotes('golf').map(q=>q.insurer),['Liberty','MSIG',undefined]);assert.equal(planFor('golf','Liberty','Premier').premium,130.8);
 assert.equal(planFor('maid','Sompo','Prestige').premium,865);assert.equal(planFor('maid','AIG','Superior').copay,'No co-insurance');
 assert.equal(planFor('pa','Sompo','Elite Max').death,1000000);assert.equal(planFor('familypa','Liberty','Elite').premium,1064.93);assert.equal(planFor('home','AIG','Homes Essential').premium,75.76);
 assert.equal(planFor('motor','MSIG','MotorMax Plus').pa,100000);assert.equal(planFor('pet','Liberty','Pawsh').surgery,18000);
 assert.equal(planFor('maid','MSIG','Premier').hospital,120000);assert.equal(planFor('maid','MSIG','Premier').premium,728.12);assert.match(planFor('maid','MSIG','Standard').source,/QMA141224/);
 assert.equal(planFor('travel','MSIG','Premier').medicalOverseas,1000000);assert.equal(planFor('travel','Etiqa','Savvy').medicalOverseas,500000);
 assert.equal(planFor('pet','Etiqa','Pawfect').surgery,15000);assert.equal(planFor('familypa','MSIG','Gold').premium,403.85);assert.equal(planFor('familypa','GEG','Plan D + Child').adultDeath,500000);
 assert.deepEqual(Object.keys(insurerPlans('home','Etiqa')),['HDB','Condo / landed','Tenant']);assert.ok(GI_TYPES.motorcycle&&GI_TYPES.golf&&GI_TYPES.health);
 assert.equal(quoteName({insurer:'Other',otherName:'Income',plan:'Maid Plan'}),'Income · Maid Plan');
});
test('comparison finds the cheapest and the best value per row, and the sheet cites the source',()=>{
 const q=[{...gePlan('maid','Gold'),premium:'320',discount:''},{insurer:'MSIG',plan:'Maid Plus',premium:'290',hospital:'45000',paDeath:'60000'},{}];
 const c=compareGi('maid',q);assert.equal(c.filled.length,2);assert.equal(c.cheapest.insurer,'MSIG');assert.equal(c.best.hospital,60000);
 const html=giSheet({type:'maid',client:'Sample',subject:'Helper',quotes:q,note:'Gold'});
 assert.match(html,/Maid insurance comparison/);assert.match(html,/GREAT Maid Protect brochure, as at 26 Aug 2025/);assert.match(html,/S\$60,000 ✓/);
});
test('figures typed with commas still compare',async()=>{
 const {compareGi,giNum}=await import('./gi-compare.mjs');
 assert.equal(giNum('1,200'),1200);assert.equal(giNum('S$ 85.50'),85.5);assert.ok(Number.isNaN(giNum('Not covered')));
 const c=compareGi('travel',[{insurer:'GEG',plan:'Gold',premium:'1,050',baggage:'5,000'},{insurer:'MSIG',plan:'Elite',premium:'980',baggage:5000},{insurer:'Etiqa',plan:'Savvy',premium:'45',baggage:'Not covered'}]);
 assert.equal(c.cheapest.insurer,'Etiqa');assert.equal(c.best.baggage,5000);
});
test('GE accident plans: premiums from the rate cards by occupation class and sum assured',async()=>{
 const {planFor,blankQuotes,insurersFor,GI_TYPES}=await import('./gi-compare.mjs');
 assert.equal(GI_TYPES.accident.group,'life');assert.deepEqual(insurersFor('accident').map(([c])=>c),['GELife','Other']);
 assert.deepEqual(blankQuotes('accident').map(q=>q.premium),[325.99,303.57,252.64]);
 assert.equal(planFor('accident','GELife','Prestige PACare · with medical',{occClass:2,sumAssured:2000000}).premium,3224.66);
 assert.equal(planFor('accident','GELife','Prestige PACare · without medical',{occClass:1,sumAssured:500000}).premium,1085,'sum assured floors at S$1m');
 assert.equal(planFor('accident','GELife','AccidentCare Plus II · S$100k',{occClass:1}).premium,196.38);
 assert.ok(planFor('accident','GELife','AccidentCare Plus II · S$100k',{occClass:3}).premium>196.38);
 assert.equal(planFor('accident','GELife','GREAT Golden Protector · Plan C').hospital,200);
});
test('Shield premiums by age from the GE rate file: MediSave vs cash; CareShield by age, gender and benefit',async()=>{
 const fs=await import('node:fs'),m=await import('./gi-compare.mjs');
 const rates=JSON.parse(fs.readFileSync(new URL('./data/shield-rates.json',import.meta.url)));
 const p=m.planFor('shield','GELife','GSH P Plus + GTC2 P',{age:35,shieldRates:rates});
 assert.equal(p.shield,631.11);assert.equal(p.msl,503);assert.equal(p.rider,935.22);assert.equal(p.premium,2069.33);assert.equal(p.medisave,803);assert.equal(p.cash,1266.33);
 assert.match(m.planFor('shield','GELife','GSH Standard',{age:35}).extras,/Loading/);
 const c=m.planFor('careshield','GELife','CareShield Supreme · pay to 67',{age:41,gender:'F',monthlyBenefit:2000});assert.equal(c.premium,2886.4);assert.match(c.discount,/20%/);
 assert.equal(m.planFor('careshield','GELife','CareShield Supreme · 20 years',{age:41}).premium,'');
});
test('business lines: WICA from earnings by job type, SME packages, PI tables, FWMI',async()=>{
 const m=await import('./gi-compare.mjs');
 assert.equal(m.planFor('wica','GEG','WICA (BizSupreme rates)',{wicaAdmin:300000,wicaDriver:50000}).premium,550);
 assert.equal(m.planFor('wica','GEG','WICA (BizSupreme rates)',{wicaAdmin:10000}).premium,30,'minimum premium');
 assert.deepEqual(m.blankQuotes('sme').map(q=>q.premium),[138,179,232]);
 assert.equal(Object.keys(m.insurerPlans('pi','GEG')).length,21);assert.equal(m.planFor('fwmi','GEG','Plan 100').premium,261.6);
 for(const k of ['wica','pl','productliab','marine','fire','fwmi','fwb','commmotor','car','pi','dno','cyber','groupeb','biztravel'])assert.equal(m.GI_TYPES[k].group,'biz',k);
});
test('life page categories each have Great Eastern plans prefilled',async()=>{
 const m=await import('./gi-compare.mjs');
 const counts=Object.fromEntries(['term','wholelife','iul','ci','accident','shield','careshield','endowment','investment','retirement'].map(k=>[k,Object.keys(m.insurerPlans(k,'GELife')).length]));
 for(const [k,n] of Object.entries(counts))assert.ok(n>=1,k);
 assert.equal(counts.term,3);assert.equal(counts.wholelife,7);assert.equal(counts.endowment,7);assert.equal(counts.retirement,6);
 assert.match(m.planFor('iul','GELife','Prestige Legacy Index').crediting,/0% p\.a\. floor/);
 assert.equal(m.GI_TYPES.savings,undefined);assert.equal(m.GI_TYPES.protection,undefined);
});
test('GLA4 insurance charges and LifeSecure premiums come from the GE rate tables',async()=>{
 const m=await import('./gi-compare.mjs'),c={age:40,gender:'M',smoker:'N',lifeSA:500000};
 assert.equal(m.planFor('wholelife','GELife','GREAT Life Advantage 4',c).coi,617.5);
 const ci=m.planFor('wholelife','GELife','GREAT Life Advantage 4 + CI Advantage Plus',c);assert.equal(ci.coi,2927.5);
 assert.equal(ci.premium,6000,'suggested premium = 2x charge rounded up to S$500');assert.match(ci.range,/S\$2,927\.5 – S\$6,000 a year \(S\$244 – S\$500 a month\)/);
 assert.equal(m.planFor('wholelife','GELife','GREAT Life Advantage 4',{...c,gender:'F',smoker:'S'}).coi,576.5);
 assert.equal(m.planFor('income','GELife','LifeSecure · lifetime cover, pay to 80',{age:40,gender:'M',monthlyBenefit:2000}).premium,1302);
 assert.equal(m.planFor('income','GELife','LifeSecure · cover to 65',{age:60}).premium,'');
});
test('IUL insurance charge from the Prestige Legacy Index table; Lifetime Boost payouts from the annual premium',async()=>{
 const m=await import('./gi-compare.mjs');
 assert.equal(m.planFor('iul','GELife','Prestige Legacy Index',{age:46,gender:'M',smoker:'N',usdSA:1000000}).coi,633.72);
 assert.equal(m.planFor('iul','GELife','Prestige Legacy Index',{age:10,smoker:'S',usdSA:100000}).coi,'','no smoker rate under 18');
 const lb=m.planFor('retirement','GELife','Lifetime Boost',{annualPremium:20000});assert.match(lb.payout,/S\$2,300 a year from year 3 \(S\$800 guaranteed\), up to S\$3,350/);
 assert.match(m.planFor('retirement','GELife','Lifetime Boost',{annualPremium:10000}).guarantee,/later/);
});
test('discounts: percent, dollars, or a code with a percent; cheapest uses the price after discount',async()=>{
 const {afterDiscount,compareGi}=await import('./gi-compare.mjs');
 assert.equal(afterDiscount(325.99,'15%'),277.09);assert.equal(afterDiscount('1,050','S$30'),1020);assert.equal(afterDiscount(100,'GE15 – 10%'),90);
 assert.equal(afterDiscount(100,'GE15'),100);assert.equal(afterDiscount(100,'30'),70);assert.equal(afterDiscount(100,''),100);
 const c=compareGi('maid',[{insurer:'GEG',plan:'Gold',premium:400,discount:'30%'},{insurer:'MSIG',plan:'Classic',premium:300}]);assert.equal(c.cheapest.insurer,'GEG');
});

test('GE promotions prefill the discount and expire after their end date',()=>{
 const t=planFor('travel','GEG',Object.keys(insurerPlans('travel','GEG'))[0],undefined,'2026-11-18');
 assert.equal(t.discount,'FLY45S – 45%');assert.match(t.promo,/FLY45S/);
 assert.equal(afterDiscount(100,'20%PSU – 20%'),80);
 assert.equal(planFor('travel','GEG',Object.keys(insurerPlans('travel','GEG'))[0],undefined,'2027-01-05').discount,undefined);
 assert.match(planFor('iul','GELife','Prestige Legacy Index',undefined,'2026-11-18').promo,/Grow Your Legacy/);
 for(const p of GE_PROMOS)assert.ok(GI_TYPES[p.type]?.rows.some(r=>r[0]==='promo'),p.type);
});
test('life comparison mixes plan types: term vs whole life vs ILP (owner, 19 Nov 2026)',()=>{
 const pick=type=>({...planFor(type,'GELife',Object.keys(insurerPlans(type,'GELife'))[0]),type,premium:1200});
 const quotes=[pick('term'),pick('wholelife'),pick('investment')];
 assert.equal(lifeView(blankQuotes('term'),'term'),GI_TYPES.term,'one type keeps that type\'s rows');
 const v=lifeView(quotes,'term'),keys=v.rows.map(r=>r[0]);
 assert.ok(v.mixed);assert.equal(keys[0],'typeLabel');
 assert.ok(keys.includes('funds')&&keys.includes('coi')&&keys.includes('policyTerm'),'rows from every type');
 assert.equal(new Set(keys).size,keys.length,'no duplicate rows');
 assert.equal(rowApplies(quotes[0],'funds'),false);assert.equal(rowApplies(quotes[2],'funds'),true);
 assert.equal(compareGi(v,quotes).cheapest,null,'no lowest-premium pick across different kinds of plan');
 const html=giSheet({type:v,client:'A',quotes});
 assert.match(html,/Plan type<\/th><td[^>]*>Term<\/td><td[^>]*>Whole life<\/td><td[^>]*>Investment \(ILP\)<\/td>/);
 assert.doesNotMatch(html,/Lowest premium/);
 assert.equal(compareGi('term',blankQuotes('term').map(q=>({...q,premium:100}))).cheapest!=null,true,'same-type comparison unchanged');
});

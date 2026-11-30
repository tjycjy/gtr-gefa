import test from 'node:test';
import assert from 'node:assert/strict';
import {policyDeathBenefit,policyTpdBenefit,capEarlyCi,disabilityBenefits,ageNextBirthday,GE_EARLY_CI_CAP} from './benefit-rules.mjs';
import {advisorySnapshot,DEFAULT_ADVISORY_RULES} from './advisory-rules.mjs';
import {coverageEntries} from './composite-policy.mjs';

const premium={premiumType:'regular',premiumFrequency:'annual',premiumAmount:1000,firstPaymentDate:'2025-01-01',premiumDueDate:'2027-01-01'};
const gla4=(extra={})=>({id:'gla4',status:'active',category:'death',productModel:'gla4',insurer:'Great Eastern',productName:'GREAT Life Advantage 4',sumAssured:300000,...premium,...extra});
const gwa4=(extra={})=>({id:'gwa4',status:'active',category:'investment',productModel:'gwa4',insurer:'Great Eastern',productName:'GREAT Wealth Advantage 4',planChoice:'Choice 10',...premium,...extra});
const rules={...DEFAULT_ADVISORY_RULES};

test('GLA4 death benefit = higher of (SA + top-ups − withdrawals) or account value, less debt (PIP p.9)',()=>{
 assert.equal(policyDeathBenefit(gla4()).amount,300000);
 assert.equal(policyDeathBenefit(gla4({topUpsPaid:10000,withdrawals:5000,policyDebt:20000,investmentAccount:{currentValue:200000}})).amount,285000);
 assert.equal(policyDeathBenefit(gla4({investmentAccount:{currentValue:400000},policyDebt:20000})).amount,380000);
 assert.equal(policyDeathBenefit(gla4({sumAssured:'',investmentAccount:{currentValue:50000}})).lowerBound,true);
});

test('GLA4 TPD is the same benefit as death, never additional, and stops counting at age 65 next birthday (PIP pp.9–11)',()=>{
 const at='2026-10-13T00:00:00Z';
 const young=policyTpdBenefit(gla4({detailFacts:{tpdBenefit:999999}}),{birthday:'1986-03-14'},at);
 assert.equal(young.amount,300000);assert.equal(young.shared,true);
 assert.equal(ageNextBirthday('1962-01-01',at),65);
 assert.equal(policyTpdBenefit(gla4(),{birthday:'1962-01-01'},at).amount,null);
 assert.match(policyTpdBenefit(gla4(),{},at).basis,/not checked/);
 const snap=advisorySnapshot({annualIncome:{state:'known',value:100000},birthday:'1986-03-14',policies:[gla4()]},rules);
 assert.equal(snap.deathCover,300000);assert.equal(snap.tpdCover,300000);assert.equal(snap.tpdShared,true);
});

test('GLA4 CI riders are additional; only Plus counts for early CI, capped at S$350,000 across GE riders (PIP pp.41–46)',()=>{
 const plus=amount=>gla4({id:`plus-${amount}`,ciRider:{name:'GREAT CI Advantage Plus Rider',sumAssured:amount}});
 const adv=gla4({id:'adv',ciRider:{name:'GREAT CI Advantage Rider',sumAssured:200000}});
 assert.equal(coverageEntries([adv],'eci').length,0);
 assert.deepEqual(capEarlyCi(coverageEntries([plus(400000)],'eci')),{amount:GE_EARLY_CI_CAP,capped:true});
 assert.deepEqual(capEarlyCi(coverageEntries([plus(200000),{...plus(200000),id:'second'}],'eci')),{amount:350000,capped:true});
 const other={id:'other',status:'active',category:'eci',sumAssured:50000,...premium};
 assert.deepEqual(capEarlyCi(coverageEntries([plus(400000),other],'eci')),{amount:400000,capped:true});
 const snap=advisorySnapshot({annualIncome:{state:'known',value:100000},policies:[plus(400000)]},rules);
 assert.equal(snap.ciCover,400000);assert.equal(snap.eciCover,350000);assert.equal(snap.eciCapped,true);
 assert.equal(snap.deathCover,300000);
});

test('GWA4 death and TPD benefit follow the 101% net-premium rule and are counted once (PIP p.9)',()=>{
 assert.equal(policyDeathBenefit(gwa4({basicPremiumsPaid:100000,topUpsPaid:20000,withdrawals:10000,investmentAccount:{currentValue:90000}})).amount,111100);
 assert.equal(policyDeathBenefit(gwa4({basicPremiumsPaid:100000,investmentAccount:{currentValue:150000},policyDebt:5000})).amount,145000);
 const onlyValue=policyDeathBenefit(gwa4({investmentAccount:{currentValue:80000}}));assert.equal(onlyValue.amount,80000);assert.equal(onlyValue.lowerBound,true);
 assert.equal(policyDeathBenefit(gwa4()).amount,null);
 const snap=advisorySnapshot({annualIncome:{state:'known',value:100000},policies:[gwa4({basicPremiumsPaid:100000,investmentAccount:{currentValue:90000}}),gla4()]},rules);
 assert.equal(snap.deathCover,300000+101000);assert.equal(snap.tpdCover,300000+101000);
});

test('contract rules never leak onto other products',()=>{
 const term={id:'term',status:'active',category:'death',sumAssured:200000,investmentAccount:{currentValue:900000},topUpsPaid:50000,detailFacts:{tpdBenefit:150000},...premium};
 assert.equal(policyDeathBenefit(term).amount,200000);
 assert.deepEqual([policyTpdBenefit(term).amount,policyTpdBenefit(term).shared],[150000,false]);
 const archived=gla4({status:'lapsed'});
 assert.equal(advisorySnapshot({policies:[archived]},rules).deathCover,null);
});

test('long-term care and temporary accident weekly cash are never summed (GPA riders PIP p.2)',()=>{
 const policies=[{id:'ltc',status:'active',category:'long_term_care',detailFacts:{monthlyBenefit:1200}},{id:'pa',status:'active',category:'accident',detailFacts:{weeklyIncomeBenefit:200}}];
 assert.deepEqual(disabilityBenefits(policies),{longTermCareMonthly:1200,accidentWeeklyTemporary:200,incomeProtectionMonthly:null});
 assert.deepEqual(disabilityBenefits([]),{longTermCareMonthly:null,accidentWeeklyTemporary:null,incomeProtectionMonthly:null});
 // Income protection is its own figure, never added to LTC or accident cash.
 assert.deepEqual(disabilityBenefits([...policies,{id:'ip',status:'active',category:'income_protection',detailFacts:{monthlyBenefit:3000}}]),{longTermCareMonthly:1200,accidentWeeklyTemporary:200,incomeProtectionMonthly:3000});
});

import {tpdWorkLimbEnd} from './benefit-rules.mjs';
test('O1/O4: exact TPD work-limb end is the policy anniversary at age 65 next birthday, for GLA4 and GWA4',()=>{
 const person={birthday:'1962-08-20'};
 // ANB on 2026-03-01 is 64 (63 before birthday +1); on 2027-03-01 it is 65.
 assert.equal(tpdWorkLimbEnd({startDate:'2015-03-01'},person),'2027-03-01');
 assert.equal(tpdWorkLimbEnd({},person),null);
 const before=policyTpdBenefit(gla4({startDate:'2015-03-01'}),person,'2027-02-28T00:00:00Z');
 assert.equal(before.amount,300000);assert.equal(before.limbEnds,'2027-03-01');
 assert.equal(policyTpdBenefit(gla4({startDate:'2015-03-01'}),person,'2027-03-01T00:00:00Z').amount,null);
 const g=policyTpdBenefit(gwa4({startDate:'2015-03-01',basicPremiumsPaid:100000}),person,'2027-03-02T00:00:00Z');
 assert.equal(g.amount,null);assert.match(g.basis,/2027-03-01 policy anniversary/);
 assert.match(policyTpdBenefit(gla4(),{birthday:'1986-03-14'},'2026-10-13T00:00:00Z').basis,/Record the policy start date/);
});

import {shieldPremiumSplit} from './benefit-rules.mjs';
import {lifeTimeline} from './life-timeline.mjs';
test('Integrated Shield premium split: MediShield Life + AWL by MediSave, rider cash only (GSH p.44, GTC2 p.53)',()=>{
 assert.deepEqual([shieldPremiumSplit({annualPremium:1000,mshlPremium:300,anb:35}).medisave,shieldPremiumSplit({annualPremium:1000,mshlPremium:300,anb:35}).cash],[600,400]);
 assert.equal(shieldPremiumSplit({annualPremium:1000,mshlPremium:300,anb:41}).medisave,900);
 assert.equal(shieldPremiumSplit({annualPremium:3000,mshlPremium:800,anb:75}).medisave,1700);
 const withRider=shieldPremiumSplit({annualPremium:1500,mshlPremium:300,riderPremium:500,anb:45});
 assert.deepEqual([withRider.medisave,withRider.cash],[900,600]);
 assert.equal(shieldPremiumSplit({annualPremium:100,mshlPremium:300,anb:35}),null);
 const policy={id:'h',status:'active',category:'hospital',premiumType:'regular',premiumFrequency:'annual',premiumAmount:1000,firstPaymentDate:'2025-01-15',premiumDueDate:'2027-01-15',detailFacts:{mshlPremium:300}};
 const t=lifeTimeline({person:{id:'x',name:'X',birthday:'1990-06-01',cpfMa:{state:'known',value:20000},policies:[policy]},asOf:'2026-10-13',assumptions:{retirementAge:60,planningAge:62}});
 assert.equal(t.rows[0].medisavePremiums,600);assert.equal(t.rows[0].premiums,400);
});

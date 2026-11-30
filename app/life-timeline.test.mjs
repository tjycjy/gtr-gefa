import test from 'node:test';
import assert from 'node:assert/strict';
import {lifeTimeline,combineTimelines,validateTimelineAssumptions} from './life-timeline.mjs';
import {retirementSums,cpfInterest,basicHealthcareSum} from './sg-rules.mjs';
import {cpf} from './planning.mjs';

const k=v=>({state:'known',value:v});
const asOf='2026-10-13';

test('source-dated CPF sums: published cohorts official, unpublished flagged, never presented as official',()=>{
 assert.deepEqual([retirementSums(2026).brs,retirementSums(2026).frs,retirementSums(2026).ers],[110200,220400,440800]);
 assert.deepEqual([retirementSums(2027).frs,retirementSums(2027).official],[228200,true]);
 assert.equal(retirementSums(2035).official,false);assert.match(retirementSums(2035).note,/Not yet announced/);
 assert.match(retirementSums(2015).note,/check the member's CPF statement/);
 assert.equal(basicHealthcareSum(2026).amount,79000);assert.equal(basicHealthcareSum(2030).official,false);
});

test('CPF interest: OA 2.5%, SMRA 4%, extra 1% on first 60k below 55 (OA capped at 20k)',()=>{
 const r=cpfInterest({oa:150000,sa:100000,ma:50000,ra:0},54);
 assert.deepEqual(r.base,{oa:3750,sa:4000,ma:2000,ra:0});assert.equal(r.extra,600);assert.equal(r.creditTo,'sa');
 const s=cpfInterest({oa:30000,ra:228200,ma:52000},56);assert.equal(s.extra,900);assert.equal(s.creditTo,'ra');
});

test('turning 55: SA then OA set aside to the cohort FRS, SA closes into OA; interest and extra interest applied',()=>{
 // Born 1 Jun 1972: 54 on 13 Oct 2026, turns 55 in 2027 (FRS S$228,200).
 const person={id:'p',name:'TEST / SYNTHETIC 54',birthday:'1972-06-01',cpfOa:k(150000),cpfSa:k(100000),cpfMa:k(50000),cpfRa:k(0)};
 const t=lifeTimeline({person,asOf,assumptions:{retirementAge:60,planningAge:70}});
 const [y54,y55]=t.rows;
 assert.equal(y54.age,54);assert.deepEqual(y54.cpf,{oa:153750,sa:104600,ma:52000,ra:0});
 assert.equal(y55.age,55);assert.equal(y55.retirementSums.frs,228200);
 // After set-aside: RA 228,200 (SA 104,600 + OA 123,600); OA 30,150; SA 0. Then interest:
 // OA +753.75; RA +9,128 + extra 900 (2% on 30k + 1% on next 30k); MA +2,080.
 assert.deepEqual(y55.cpf,{oa:30904,sa:0,ma:54080,ra:238228});
 assert.ok(y55.events.some(e=>/Turns 55/.test(e.label)));
});

test('contributions follow the shared 2026 CPF engine; employee share leaves take-home pay',()=>{
 const person={id:'w',name:'Worker',birthday:'1991-01-01',annualIncome:k(120000),monthlyExpenses:k(3000)};
 const t=lifeTimeline({person,asOf,assumptions:{planningAge:70}});
 const c=cpf({monthlyWage:10000,age:35});
 assert.equal(t.rows[0].employeeCpf,c.employee*12);assert.equal(t.rows[0].takeHome,120000-c.employee*12);
 assert.equal(t.rows[0].cpf.ma>0,true);assert.equal(t.rows[0].deathTarget,120000*9);
});

test('CPF LIFE appears only from 65 and only when the adviser enters an estimate; unknowns are listed',()=>{
 const person={id:'r',name:'Retiree',birthday:'1963-01-01',annualIncome:k(60000),monthlyExpenses:k(2000),savings:k(200000)};
 const none=lifeTimeline({person,asOf,assumptions:{retirementAge:65,planningAge:75}});
 assert.ok(none.rows.every(r=>r.cpfLife===0));assert.ok(none.unknown.some(u=>/CPF LIFE estimate not entered/.test(u)));
 const est=lifeTimeline({person,asOf,assumptions:{retirementAge:65,planningAge:75,cpfLifeMonthly:1780}});
 assert.equal(est.rows.find(r=>r.age===64).cpfLife,0);assert.equal(est.rows.find(r=>r.age===65).cpfLife,21360);
});

test('premiums stop after their end year; cover drops after expiry; support ends; depletion detected',()=>{
 const policies=[{id:'t',status:'active',category:'death',productName:'Synthetic term',sumAssured:500000,premiumType:'limited',premiumFrequency:'annual',premiumAmount:1000,firstPaymentDate:'2020-01-15',premiumDueDate:'2027-01-15',paymentEndDate:'2028-01-15',detailFacts:{coverageExpiry:'2030-12-31'}}];
 const person={id:'x',name:'X',birthday:'1986-01-01',annualIncome:k(50000),monthlyExpenses:k(6000),savings:k(10000),policies};
 const t=lifeTimeline({person,asOf,assumptions:{retirementAge:58,planningAge:60,returnPercent:0,inflationPercent:0},supports:[{name:'Child',annual:12000,years:2}]});
 const y=year=>t.rows.find(r=>r.year===year);
 assert.equal(y(2028).premiums,1000);assert.equal(y(2029).premiums,0);
 assert.equal(y(2030).deathCover,500000);assert.equal(y(2031).deathCover,0);
 assert.equal(y(2026).expenses,6000*12+12000);assert.equal(y(2028).expenses,6000*12);
 assert.ok(t.depletionAge!==null);
});

test('combined household timeline adds adults by calendar year and keeps unknown net worth unknown',()=>{
 const a=lifeTimeline({person:{id:'a',name:'A',birthday:'1986-01-01',annualIncome:k(100000),monthlyExpenses:k(3000),assets:k(500000),liabilities:k(100000),savings:k(50000)},asOf,assumptions:{retirementAge:60,planningAge:62}});
 const b=lifeTimeline({person:{id:'b',name:'B',birthday:'1988-01-01',annualIncome:k(60000),monthlyExpenses:k(2000)},asOf,assumptions:{retirementAge:60,planningAge:62}});
 const c=combineTimelines([a,b]);
 assert.equal(c[0].income,100000+60000);assert.equal(c[0].netWorth,null);
 assert.equal(c.length,Math.min(a.rows.length,b.rows.length));
});

test('assumptions are validated',()=>{
 assert.throws(()=>validateTimelineAssumptions({retirementAge:70,planningAge:65}),/Planning age/);
 assert.throws(()=>lifeTimeline({person:{id:'n',name:'No age'},asOf}),/birthday/);
});

test('home loan amortises monthly to closed-form values and frees the instalment after payoff',()=>{
 const person={id:'m',name:'Loan',birthday:'1986-01-01',annualIncome:k(100000),monthlyExpenses:k(4000),assets:k(900000),liabilities:k(320000),savings:k(50000)};
 const t=lifeTimeline({person,asOf,assumptions:{planningAge:90,returnPercent:0,inflationPercent:0,mortgageBalance:300000,mortgageRatePercent:3,mortgageMonthlyPayment:1500}});
 const r=0.03/12,g=Math.pow(1+r,12),closed=300000*g-1500*(g-1)/r;
 assert.ok(Math.abs(t.rows[0].mortgage-closed)<1,`${t.rows[0].mortgage} vs ${closed}`);
 assert.equal(t.rows[0].liabilities,Math.round(20000+t.rows[0].mortgage));
 const months=-Math.log(1-r*300000/1500)/Math.log(1+r),paidIndex=Math.floor(months/12);
 const paid=t.rows.find(row=>row.events.some(e=>/Home loan fully repaid/.test(e.label)));
 assert.equal(paid.age,t.startAge+paidIndex);
 const after=t.rows.find(row=>row.age===paid.age+1),before=t.rows.find(row=>row.age===paid.age-1);
 assert.equal(after.net-before.net,18000,'instalment no longer paid after payoff');
 assert.throws(()=>validateTimelineAssumptions({mortgageBalance:300000,mortgageRatePercent:3,mortgageMonthlyPayment:500}),/does not cover the monthly interest/);
});

test('guaranteed maturity values come only from the policy schedule; proposals apply for their term',()=>{
 const policies=[{id:'e',status:'active',category:'savings',productName:'Synthetic endowment',detailFacts:{maturityDate:'2030-06-01',maturityGuaranteed:50000}},{id:'f',status:'active',category:'savings',productName:'No value',detailFacts:{maturityDate:'2031-06-01'}}];
 const person={id:'q',name:'Q',birthday:'1986-01-01',annualIncome:k(100000),monthlyExpenses:k(3000),policies};
 const base=lifeTimeline({person,asOf,assumptions:{planningAge:80,returnPercent:0}});
 const y=(t,year)=>t.rows.find(r=>r.year===year);
 assert.equal(y(base,2030).maturity,50000);assert.equal(y(base,2031).maturity,0);
 assert.ok(y(base,2031).events.some(e=>/value not recorded/.test(e.label)));
 const proposal={options:[{need:'death',benefitAmount:500000,premiumMonthly:100,premiumYears:10}]};
 const withP=lifeTimeline({person,asOf,assumptions:{planningAge:80,returnPercent:0},proposal});
 assert.equal(withP.rows[0].premiums-base.rows[0].premiums,1200);assert.equal(withP.rows[10].premiums,base.rows[10].premiums);
 assert.equal(withP.rows[9].deathCover-base.rows[9].deathCover,500000);assert.equal(withP.rows[10].deathCover,base.rows[10].deathCover);
});

test('CPF contribution tick, CPF LIFE estimates and what-if events (owner, 20 Nov 2026)',async()=>{
 const {cpfContributes,cpfLifeEstimate,validateWhatIf}=await import('./life-timeline.mjs');
 const base={id:'p',name:'A',birthday:'1993-06-19',residency:'citizen',annualIncome:k(60000),monthlyExpenses:k(2000),savings:k(50000)};
 assert.equal(cpfContributes(base),true);assert.equal(cpfContributes({employmentType:'Business owner'}),false,'business owners start unticked');
 assert.equal(cpfContributes({employmentType:'Business owner',cpfContributing:true}),true,'the tick wins');
 const on=lifeTimeline({person:base,asOf}),off=lifeTimeline({person:{...base,cpfContributing:false},asOf});
 assert.ok(on.rows[0].employeeCpf>0);assert.equal(off.rows[0].employeeCpf,0);assert.equal(off.rows[0].takeHome,60000);
 assert.ok(off.rows[0].cpfTotal<on.rows[0].cpfTotal);assert.ok(off.unknown.some(u=>/Not contributing/.test(u)));
 const s=retirementSums(2026);
 assert.deepEqual([cpfLifeEstimate(s.brs,s),cpfLifeEstimate(s.frs,s),cpfLifeEstimate(s.ers,s)],[950,1780,3440]);
 assert.equal(cpfLifeEstimate(s.ers*2,s),3440,'capped at the ERS');assert.equal(cpfLifeEstimate(0,s),0);
 // CI at 40 with no income for 2 years: insured gets the payout, uninsured does not.
 const ci=ins=>validateWhatIf({type:'ci',age:40,oneOff:20000,monthly:500,years:5,stopYears:2,insured:ins,payout:200000});
 const plain=lifeTimeline({person:base,asOf}),yes=lifeTimeline({person:base,asOf,whatIfs:[ci(true)]}),no=lifeTimeline({person:base,asOf,whatIfs:[ci(false)]});
 const at=(t,age)=>t.rows.find(r=>r.age===age);
 assert.equal(at(no,40).income,0);assert.equal(at(no,42).income>0,true);assert.ok(at(no,40).expenses>at(plain,40).expenses);
 assert.equal(at(yes,40).whatIfPayout,200000);assert.equal(at(no,40).whatIfPayout,0);
 assert.ok(at(yes,40).net>at(plain,40).net,'insured: cashflow goes up');assert.ok(at(no,40).net<at(plain,40).net,'uninsured: cashflow drops');
 assert.equal(at(no,40).deathTarget,at(plain,40).deathTarget,'protection target unchanged');
 assert.ok(at(no,40).events.some(e=>/no insurance payout/.test(e.label)));
 const off2=lifeTimeline({person:base,asOf,whatIfs:[{...ci(false),active:false}]});assert.equal(at(off2,60).liquid,at(plain,60).liquid,'unticked what-if is left out');
 assert.throws(()=>validateWhatIf({type:'ci',age:40.5}),/whole numbers/);
});

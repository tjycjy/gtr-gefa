import test from 'node:test';
import assert from 'node:assert/strict';
import {bsd,absd,ssd,ltvLimit,propertyTax,instalment,irr,propertyInvestment} from './property-investment.mjs';

test('IRAS stamp duties (hand-computed from the published bands)',()=>{
 assert.equal(bsd(1_000_000),24_600);assert.equal(bsd(3_500_000),149_600);
 assert.equal(absd(1_000_000,'SC',1),0);assert.equal(absd(1_000_000,'SC',2),200_000);assert.equal(absd(1_000_000,'SPR',1),50_000);assert.equal(absd(1_000_000,'FR',1),600_000);assert.equal(absd(1_000_000,'SC',5),300_000);
 assert.deepEqual(ssd(1_000_000,1),{rate:.16,amount:160_000});assert.equal(ssd(1_000_000,2.5).amount,80_000);assert.equal(ssd(1_000_000,4).amount,40_000);assert.equal(ssd(1_000_000,5).amount,0);
});
test('MAS LTV tiers with tenure and age limbs',()=>{
 assert.equal(ltvLimit({outstandingLoans:0,tenureYears:30,borrowerAge:35}).ltv,.75);
 assert.equal(ltvLimit({outstandingLoans:0,tenureYears:30,borrowerAge:40}).ltv,.55);
 assert.equal(ltvLimit({outstandingLoans:0,tenureYears:26,borrowerAge:30,type:'hdb'}).ltv,.55);
 assert.equal(ltvLimit({outstandingLoans:1,tenureYears:20,borrowerAge:40}).ltv,.45);assert.equal(ltvLimit({outstandingLoans:3,tenureYears:20,borrowerAge:40}).ltv,.35);
});
test('property tax, amortisation and IRR',()=>{
 assert.equal(propertyTax(30_000,true),720);assert.equal(propertyTax(36_000,false),4_800);
 assert.equal(Math.round(instalment(750_000,.03,30)*100)/100,3162.03);
 assert.ok(Math.abs(irr([-100,110])-.1)<1e-9);
});
test('fair comparison: same cash in and out, zero returns isolates transaction costs',()=>{
 const r=propertyInvestment({price:1_000_000,loanPercent:0,holdYears:5,appreciation:0,sellingAgentPercent:0,ownerOccupied:'yes',annualValue:0,legalFees:0,maintenance:0,investReturn:0,investFee:0});
 assert.equal(r.upfrontOutlay,1_024_600);assert.equal(r.investmentPlanEndValue,1_024_600);assert.equal(r.endEquity,1_000_000);assert.equal(r.propertyVsPlan,-24_600);assert.equal(r.ssd,0);
});
test('loan request is capped at the LTV limit and TDSR uses the 4% floor',()=>{
 const r=propertyInvestment({price:1_000_000,loanPercent:90,tenureYears:30,borrowerAge:35,interestRate:2,monthlyIncome:6_000,monthlyRent:3500,holdYears:3});
 assert.equal(r.loanPercent,75);assert.equal(r.loan,750_000);assert.equal(r.minimumCash,50_000);
 assert.equal(r.stressInstalment,Math.round(instalment(750_000,.04,30)*100)/100);assert.equal(r.tdsrPass,false);
 assert.equal(r.ssdRatePercent,8);assert.equal(r.series.length,3);assert.ok(r.series[2].loanBalance<r.series[0].loanBalance);
});

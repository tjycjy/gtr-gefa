// Singapore residential property investment illustration. Deterministic; every statutory rate is
// source-dated below. Fees, rent, vacancy, growth and returns are adviser-entered assumptions.
import {residentTax} from './planning.mjs';

export const PROPERTY_RULES={
 verified:'2026-10-13',
 bsd:{effective:'2023-02-15',source:"IRAS · Buyer's Stamp Duty (residential, on or after 15 Feb 2023)",bands:[[180000,.01],[180000,.02],[640000,.03],[500000,.04],[1500000,.05],[Infinity,.06]]},
 absd:{effective:'2023-04-27',source:'IRAS · Additional Buyer’s Stamp Duty (on or after 27 Apr 2023)',rates:{SC:[0,.2,.3],SPR:[.05,.3,.35],FR:[.6,.6,.6],ENTITY:[.65,.65,.65]}},
 ssd:{effective:'2025-07-04',source:'IRAS · Seller’s Stamp Duty (residential acquired on or after 4 Jul 2025)',rates:[.16,.12,.08,.04]},
 ltv:{effective:'2018-07-06',source:'MAS · Loan tenure and LTV limits (OTP on or after 6 Jul 2018; page updated 27 Mar 2024)',limits:[[.75,.55,.05,.10],[.45,.25,.25,.25],[.35,.15,.25,.25]],maxTenure:{private:35,hdb:30},tenureLimb:{private:30,hdb:25},ageLimb:65},
 tdsr:{effective:'2021-12-16',source:'MAS · TDSR 55% (OTP on or after 16 Dec 2021); medium-term rate floor 4% p.a. for residential loans (OTP on or after 30 Sep 2022)',threshold:.55,floor:.04},
 propertyTax:{source:'IRAS · Property tax rates: owner-occupier from 1 Jan 2025; non-owner-occupier from 1 Jan 2024',owner:[[12000,0],[28000,.04],[10000,.06],[25000,.10],[10000,.14],[15000,.20],[40000,.26],[Infinity,.32]],nonOwner:[[30000,.12],[15000,.20],[15000,.28],[Infinity,.36]]},
 rentalTax:{source:'IRAS · Income from property rented out: deemed expenses 15% of gross rent plus mortgage interest',deemedRate:.15},
};
const band=(amount,bands)=>{let left=Math.max(0,amount),total=0;for(const [width,rate] of bands){const part=Math.min(left,width);total+=part*rate;left-=part;if(left<=0)break}return total};
const num=(v,label,min=0,max=1e10)=>{const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)throw Error(`${label} must be between ${min} and ${max}`);return n};
const r0=n=>Math.round(n),r2=n=>Math.round(n*100)/100;

export const bsd=price=>Math.floor(band(price,PROPERTY_RULES.bsd.bands));
export function absd(price,profile='SC',count=1){const rates=PROPERTY_RULES.absd.rates[profile];if(!rates)throw Error('Unknown buyer profile');return Math.floor(price*rates[Math.min(Math.max(1,count),3)-1])}
export function ssd(salePrice,holdYears){const i=Math.ceil(holdYears)-1;const rate=holdYears<=4&&i>=0?PROPERTY_RULES.ssd.rates[i]:0;return {rate,amount:Math.floor(salePrice*rate)}}
export function ltvLimit({outstandingLoans=0,tenureYears,borrowerAge,type='private'}){
 const L=PROPERTY_RULES.ltv,row=L.limits[Math.min(outstandingLoans,2)],longer=tenureYears>L.tenureLimb[type]||borrowerAge+tenureYears>L.ageLimb;
 return {ltv:longer?row[1]:row[0],minCash:longer?row[3]:row[2],reduced:longer};
}
export const propertyTax=(annualValue,ownerOccupied)=>r2(band(annualValue,ownerOccupied?PROPERTY_RULES.propertyTax.owner:PROPERTY_RULES.propertyTax.nonOwner));
export const instalment=(loan,annualRate,years)=>{const n=years*12,i=annualRate/12;return loan<=0?0:i?loan*i/(1-(1+i)**-n):loan/n};
export function irr(flows){const npv=r=>flows.reduce((s,f,t)=>s+f/(1+r)**t,0);let lo=-.99,hi=1;if(npv(lo)*npv(hi)>0)return null;for(let k=0;k<200;k++){const mid=(lo+hi)/2;npv(lo)*npv(mid)<=0?hi=mid:lo=mid}return (lo+hi)/2}

// What this illustration does and does not cover (owner audit, 14 Oct 2026). Anything "not modelled"
// must be checked with the lender, HDB, CPF Board or IRAS before a decision.
export const PROPERTY_LIMITS=Object.freeze([
 {item:'Stamp duties (BSD, ABSD, SSD)',status:'modelled',note:'IRAS residential rates; ABSD remission (e.g. married couples) and refunds are not applied.'},
 {item:'Loan-to-value and minimum cash',status:'modelled',note:'MAS limits for one individual borrower. Joint borrowers (income-weighted average age) are not modelled.'},
 {item:'TDSR',status:'simplified',note:'55% using the 4% floor on the entered monthly income. Lender income haircuts for variable or rental income are not applied.'},
 {item:'MSR (HDB / EC with a bank loan)',status:'not modelled',note:'The 30% mortgage servicing ratio is not checked.'},
 {item:'HDB concessionary loan',status:'not modelled',note:'HDB loan rates, its 3% assessment floor and HDB eligibility are not modelled; the HDB option only changes the tenure limb.'},
 {item:'CPF usage',status:'not modelled',note:'CPF OA use, Valuation and Withdrawal Limits, accrued interest and the refund to CPF on sale are not calculated. The upfront figure is cash and CPF combined; net sale proceeds are before any CPF refund.'},
 {item:'Mortgage interest',status:'simplified',note:'One constant rate for the whole loan; repricing and lock-in penalties are not modelled.'},
 {item:'Property tax',status:'simplified',note:'IRAS bands (owner-occupier 2025, non-owner-occupier 2024); rebates are not applied; annual value defaults to the annual rent.'},
 {item:'Rental income tax',status:'simplified',note:'15% deemed expenses plus interest at resident rates, all rent to one owner.'},
 {item:'Fees, vacancy, maintenance, growth, investment return',status:'assumption',note:'Adviser-entered; not guaranteed.'},
]);
export function propertyInvestment(input){
 const price=num(input.price,'Purchase price',1),profile=input.buyerProfile||'SC',count=num(input.propertyCount??1,'Property count',1,20);
 const type=input.propertyType==='hdb'?'hdb':'private',tenure=num(input.tenureYears??30,'Loan tenure',1,PROPERTY_RULES.ltv.maxTenure[type]),age=num(input.borrowerAge??35,'Borrower age',18,100);
 const outstanding=num(input.outstandingLoans??0,'Outstanding housing loans',0,10),rate=num(input.interestRate??3,'Interest rate',0,20)/100;
 const hold=num(input.holdYears??10,'Holding period',1,50),growth=num(input.appreciation??2,'Appreciation',-20,30)/100;
 const owner=input.ownerOccupied==='yes'||input.ownerOccupied===true,rent=owner?0:num(input.monthlyRent??0,'Monthly rent',0,1e7);
 const vacancy=num(input.vacancyMonths??1,'Vacancy months',0,12),agentMonths=num(input.rentalAgentMonths??0.5,'Rental agent fee (months per year)',0,12);
 const maintenance=num(input.maintenance??0,'Maintenance and other costs per year',0,1e8),fees=num(input.legalFees??3000,'Legal and other purchase fees',0,1e8);
 const sellPct=num(input.sellingAgentPercent??2,'Selling agent fee',0,10)/100,otherIncome=num(input.otherChargeableIncome??0,'Other chargeable income',0,1e9);
 const investReturn=num(input.investReturn??5,'Investment plan return',-20,30)/100,investFee=num(input.investFee??1,'Investment plan fee',0,10)/100;
 const annualValue=input.annualValue!==undefined&&input.annualValue!==''?num(input.annualValue,'Annual value',0,1e9):rent*12;
 const limit=ltvLimit({outstandingLoans:outstanding,tenureYears:tenure,borrowerAge:age,type});
 const loanPct=Math.min(num(input.loanPercent??limit.ltv*100,'Loan percentage',0,100)/100,limit.ltv);
 const loan=r0(price*loanPct),down=price-loan,duty={bsd:bsd(price),absd:absd(price,profile,count)};
 const upfront=down+duty.bsd+duty.absd+fees,pay=instalment(loan,rate,tenure),stressPay=instalment(loan,Math.max(rate,PROPERTY_RULES.tdsr.floor),tenure);
 const monthlyIncome=Number(input.monthlyIncome)||0,otherDebt=Number(input.otherMonthlyDebt)||0;
 const tdsr=monthlyIncome>0?(stressPay+otherDebt)/monthlyIncome:null;
 let balance=loan,value=price,cash=[-upfront],plain=[-(price+duty.bsd+duty.absd+fees)],rows=[];
 for(let y=1;y<=hold;y++){
  let interest=0,principal=0;for(let m=0;m<12&&balance>0.005;m++){const i=balance*rate/12,p=Math.min(balance,pay-i);interest+=i;principal+=p;balance-=p}
  const gross=rent*Math.max(0,12-vacancy),agent=rent*agentMonths,pt=propertyTax(annualValue,owner);
  const taxable=Math.max(0,gross-gross*PROPERTY_RULES.rentalTax.deemedRate-interest),rentTax=gross>0?residentTax({chargeableIncome:otherIncome+taxable}).tax-residentTax({chargeableIncome:otherIncome}).tax:0;
  const taxablePlain=Math.max(0,gross-gross*PROPERTY_RULES.rentalTax.deemedRate),rentTaxPlain=gross>0?residentTax({chargeableIncome:otherIncome+taxablePlain}).tax-residentTax({chargeableIncome:otherIncome}).tax:0;
  const net=gross-agent-maintenance-pt-rentTax-interest-principal,netPlain=gross-agent-maintenance-pt-rentTaxPlain;
  value*=1+growth;rows.push({year:y,grossRent:r0(gross),agentFee:r0(agent),propertyTax:r0(pt),rentalTax:r0(rentTax),interest:r0(interest),principal:r0(principal),netCashFlow:r0(net),loanBalance:r0(balance),value:r0(value)});
  cash.push(net);plain.push(netPlain);
 }
 const sale=value,stamp=ssd(sale,hold),sellCost=sale*sellPct,equityEnd=sale-sellCost-stamp.amount-balance;
 cash[cash.length-1]+=equityEnd;plain[plain.length-1]+=sale-sellCost-stamp.amount;
 // Fair comparison: the investment plan receives exactly the same cash at the same times
 // (initial outlay and any yearly top-ups); yearly surpluses are withdrawn, as with the property.
 let plan=upfront;for(let y=1;y<=hold;y++){plan*=(1+investReturn)*(1-investFee);plan-=rows[y-1].netCashFlow}
 const totalIn=upfront+rows.reduce((s,r)=>s+Math.max(0,-r.netCashFlow),0),lev=irr(cash),unlev=irr(plain);
 return {
  buyerProfile:profile,propertyCount:count,loan,loanPercent:r2(loanPct*100),ltvLimitPercent:limit.ltv*100,ltvReduced:limit.reduced,minCashPercent:limit.minCash*100,downPayment:r0(down),minimumCash:r0(price*limit.minCash),
  bsd:duty.bsd,absd:duty.absd,purchaseFees:fees,upfrontOutlay:r0(upfront),monthlyInstalment:r2(pay),stressInstalment:r2(stressPay),tdsrPercent:tdsr==null?null:r2(tdsr*100),tdsrPass:tdsr==null?null:tdsr<=PROPERTY_RULES.tdsr.threshold,
  annualPropertyTax:propertyTax(annualValue,owner),grossYieldPercent:rent?r2(rent*12/price*100):0,salePrice:r0(sale),ssdRatePercent:stamp.rate*100,ssd:stamp.amount,sellingCosts:r0(sellCost),loanBalanceAtSale:r0(balance),
  endEquity:r0(equityEnd),totalCashIn:r0(totalIn),leveragedIrrPercent:lev==null?null:r2(lev*100),unleveragedIrrPercent:unlev==null?null:r2(unlev*100),
  investmentPlanEndValue:r0(plan),propertyVsPlan:r0(equityEnd-plan),series:rows,
  sources:Object.values(PROPERTY_RULES).filter(r=>r.source).map(r=>r.source),verified:PROPERTY_RULES.verified,
  limits:PROPERTY_LIMITS,
  notes:['Illustration only. Rates verified with IRAS and MAS on 13/10/2026; confirm with the official calculators and the lender before any commitment.','Rental tax assumes the 15% deemed-expense option plus mortgage interest and resident rates; actual-expense claims may differ.','The investment comparison uses the same cash in and out on the same dates; its return and fee are assumptions, not a product projection.']
 };
}

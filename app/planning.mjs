// Deterministic illustrations. Inputs are assumptions, never product recommendations.
export const RULES={tax:'Singapore resident YA 2026 (rates from YA 2024)',cpf:'Singapore citizen / PR year 3+, ordinary wages from 1 Jan 2026'};
const finite=(value,name,min=0,max=1e9)=>{const n=Number(value);if(value===null||value===undefined||String(value).trim()===''||!Number.isFinite(n)||n<min||n>max)throw Error(`${name} must be between ${min} and ${max}`);return n};
const round2=n=>Math.round((n+Number.EPSILON)*100)/100;
const percent=(value,name)=>finite(value,name,-100,100)/100;

export function compound({principal=0,monthly=0,years=0,rate=0,fee=0}){
 const p=finite(principal,'Starting capital'),c=finite(monthly,'Monthly contribution'),months=Math.round(finite(years,'Years',0,100)*12),net=percent(rate,'Growth rate')-finite(fee,'Annual fee',0,100)/100,r=net/12;if(net< -1)throw Error('Net annual return cannot be below -100%');
 let balance=p;const series=[round2(balance)];for(let i=0;i<months;i++){balance=balance*(1+r)+c;if(!Number.isFinite(balance))throw Error('Projection exceeds supported range');if((i+1)%12===0||i===months-1)series.push(round2(balance))}
 return {value:round2(balance),contributed:round2(p+c*months),gain:round2(balance-p-c*months),series,assumptions:{contributions:'month end',compounding:'monthly',rate:'nominal annual less annual fee'}};
}
export function timeValue({present=0,payment=0,periods=0,rate=0,mode='future'}){
 const n=Math.round(finite(periods,'Periods',0,1200)),r=percent(rate,'Rate')/12,p=finite(present,'Present amount'),pay=finite(payment,'Monthly payment');
 if(mode==='future')return {value:round2(compound({principal:p,monthly:pay,years:n/12,rate}).value),assumptions:{period:'monthly',payment:'month end'}};
 if(mode==='present'){const factor=(1+r)**n;if(factor<=0)throw Error('Rate and periods cannot be combined');return {value:round2(p/factor+(r===0?pay*n:pay*(1-1/factor)/r)),assumptions:{period:'monthly',payment:'month end'}}}
 if(mode==='payment'){if(n===0)throw Error('Periods must exceed zero');const factor=(1+r)**n,needed=p/(r===0?n:(factor-1)/r);return {value:round2(needed),assumptions:{target:'future value',period:'monthly',payment:'month end'}}}
 throw Error('Unknown time-value mode');
}
export function roi({initial,final,years=1}){const a=finite(initial,'Initial amount',0.01),b=finite(final,'Final amount'),y=finite(years,'Years',0.001,100);return {profit:round2(b-a),totalPercent:round2((b/a-1)*100),annualizedPercent:round2(((b/a)**(1/y)-1)*100)}}

const BANDS=[[20000,0],[10000,.02],[10000,.035],[40000,.07],[40000,.115],[40000,.15],[40000,.18],[40000,.19],[40000,.195],[40000,.20],[180000,.22],[500000,.23],[Infinity,.24]];
export function residentTax({chargeableIncome}){let left=finite(chargeableIncome,'Chargeable income',0,1e10),tax=0;for(const [width,rate] of BANDS){const amount=Math.min(left,width);tax+=amount*rate;left-=amount;if(left<=0)break}return {tax:round2(tax),effectivePercent:chargeableIncome?round2(tax/chargeableIncome*100):0,rule:RULES.tax,scope:'chargeable income after verified reliefs; rebates excluded'}}

const CPF_RATES=[[55,.17,.20],[60,.16,.18],[65,.125,.125],[70,.09,.075],[Infinity,.075,.05]];
const CPF_ALLOCATION=[[35,.1621,.2162],[45,.1891,.2432],[50,.2162,.2702],[55,.3108,.2837],[60,.3382,.3088],[65,.44,.42],[70,.303,.6363],[Infinity,.08,.84]];
export function cpf({monthlyWage,age,residency='citizen',additionalWages=0,priorCpfWages=0,raAtFrs=null}){
 const wage=finite(monthlyWage,'Monthly ordinary wages',0,1e7),a=finite(age,'Age',0,120),aw=finite(additionalWages,'Additional wages',0,1e7),prior=finite(priorCpfWages,'Prior CPF wages this year',0,1e7);
 if(!['citizen','pr3'].includes(residency))throw Error('Only Singapore citizen and PR year 3+ full rates are supported');
 if(aw>0)throw Error('Additional wage estimate needs verified annual wage history; use the CPF Board calculator');
 const [,,employeeRate]=CPF_RATES.find(([end])=>a<=end),employerRate=CPF_RATES.find(([end])=>a<=end)[1],ow=Math.min(wage,8000,Math.max(0,102000-prior));
 if(prior>102000)throw Error('Prior CPF wages exceed the annual salary ceiling');
 let totalRaw=0,employeeRaw=0;
 if(wage>50&&wage<=500)totalRaw=ow*employerRate;
 else if(wage>500&&wage<=750){totalRaw=ow*employerRate+(ow-500)*employeeRate*3;employeeRaw=(ow-500)*employeeRate*3}
 else if(wage>750){totalRaw=ow*(employerRate+employeeRate);employeeRaw=ow*employeeRate}
 const total=Math.round(totalRaw),employee=Math.floor(employeeRaw+1e-9),employer=total-employee;
 const [,middleRatio,medisaveRatio]=CPF_ALLOCATION.find(([end])=>a<=end),medisave=round2(total*medisaveRatio),retirementOrSpecial=round2(total*middleRatio),ordinary=round2(total-medisave-retirementOrSpecial),raStatus=raAtFrs===true||raAtFrs==='yes'?true:raAtFrs===false||raAtFrs==='no'?false:null;
 const allocation=a<=55?{ordinary,special:retirementOrSpecial,medisave}:raStatus===null?{ordinary,retirementOrOrdinary:retirementOrSpecial,medisave}:raStatus?{ordinary:round2(ordinary+retirementOrSpecial),medisave}:{ordinary,retirement:retirementOrSpecial,medisave};
 return {employee,employer,total,contributableWage:ow,allocation,rule:RULES.cpf,scope:'private-sector ordinary wages only; age band takes effect after birthday month; employer filing should use CPF Board calculator'};
}
export function salary({grossMonthly,age,residency='citizen',priorCpfWages=0}){const gross=finite(grossMonthly,'Gross monthly salary'),contribution=cpf({monthlyWage:gross,age,residency,priorCpfWages});return {netBeforeTax:round2(gross-contribution.employee),employerCost:round2(gross+contribution.employer),contribution,scope:'excludes income tax, other deductions and additional wages'}}

export function retirement({currentAge,retirementAge,lifeExpectancy,capital=0,monthlySaving=0,monthlySpending,monthlyOtherIncome=0,returnPercent=0,inflationPercent=0,feePercent=0}){
 const age=finite(currentAge,'Current age',0,100),start=finite(retirementAge,'Retirement age',age,110),end=finite(lifeExpectancy,'Life expectancy',start,120),saving=finite(monthlySaving,'Monthly saving'),spending=finite(monthlySpending,'Monthly retirement spending'),other=finite(monthlyOtherIncome,'Other monthly income'),infl=percent(inflationPercent,'Inflation'),net=percent(returnPercent,'Return')-finite(feePercent,'Fee',0,100)/100;if(net< -1)throw Error('Net annual return cannot be below -100%');
 const accumulation=compound({principal:capital,monthly:saving,years:start-age,rate:net*100}),months=Math.round((end-start)*12),monthlyRate=net/12,monthlyInflation=(1+infl)**(1/12)-1;
 let balance=accumulation.value,depletionAge=null,withdrawn=0;const series=[{age:start,balance:round2(balance)}];for(let m=0;m<months;m++){const expense=spending*(1+infl)**(start-age)*(1+monthlyInflation)**m,netWithdrawal=Math.max(0,expense-other);balance=balance*(1+monthlyRate)-netWithdrawal;withdrawn+=netWithdrawal;if(balance<0&&depletionAge===null)depletionAge=round2(start+(m+1)/12);if((m+1)%12===0||m===months-1)series.push({age:round2(start+(m+1)/12),balance:round2(balance)})}
 return {capitalAtRetirement:accumulation.value,endBalance:round2(balance),shortfall:round2(Math.max(0,-balance)),depletionAge,totalWithdrawn:round2(withdrawn),series,assumptions:{cashFlow:'month-end withdrawal',returns:'constant hypothetical net return',inflation:'applied to today’s retirement-spending target',otherIncome:'fixed nominal monthly amount'}};
}
export function goalSavings({target,startingCapital=0,years,rate=0,fee=0}){const t=finite(target,'Target'),p=finite(startingCapital,'Starting capital'),n=Math.round(finite(years,'Years',1/12,100)*12),net=percent(rate,'Return')-finite(fee,'Fee',0,100)/100,r=net/12;if(net< -1)throw Error('Net annual return cannot be below -100%');const factor=(1+r)**n;const needed=Math.max(0,(t-p*factor)/(r===0?n:(factor-1)/r));return {monthlyRequired:round2(needed),projected:compound({principal:p,monthly:needed,years:n/12,rate,fee}).value,assumptions:{contributions:'month end',target:'nominal'}}}
export function premiumFinancing({capital,annualPremium,years,returnPercent=0,feePercent=0,downsidePercent=-10,loanPrincipal=0,loanRatePercent=0,financedPremiumPercent=0,annualLoanRepayment=0}){
 const p=finite(capital,'Invested capital'),premium=finite(annualPremium,'Annual premium'),n=Math.round(finite(years,'Years',1,100)),fee=finite(feePercent,'Annual fee',0,100),loan=finite(loanPrincipal,'Opening loan'),loanRate=finite(loanRatePercent,'Loan interest',0,100)/100,financed=finite(financedPremiumPercent,'Financed premium share',0,100)/100,repayment=finite(annualLoanRepayment,'Annual loan repayment');
 const run=rate=>{if(rate-fee< -100)throw Error('Net annual return cannot be below -100%');let balance=p,debt=loan,shortfallYear=null,interestAccrued=0,cashPremiumTotal=0,financedPremiumTotal=0,repaymentTotal=0;const series=[round2(balance)],debtSeries=[round2(debt)];for(let y=1;y<=n;y++){const interest=debt*loanRate,financedPremium=premium*financed,cashPremium=premium-financedPremium,payment=Math.min(repayment,debt+interest+financedPremium);interestAccrued+=interest;cashPremiumTotal+=cashPremium;financedPremiumTotal+=financedPremium;repaymentTotal+=payment;debt=debt+interest+financedPremium-payment;balance=balance*(1+(rate-fee)/100)-cashPremium-payment;if(balance<0&&shortfallYear===null)shortfallYear=y;series.push(round2(balance));debtSeries.push(round2(debt))}return {endBalance:round2(balance),endDebt:round2(debt),netEquity:round2(balance-debt),interestAccrued:round2(interestAccrued),cashPremiumTotal:round2(cashPremiumTotal),financedPremiumTotal:round2(financedPremiumTotal),loanRepaymentTotal:round2(repaymentTotal),shortfallYear,series,debtSeries}};
 return {base:run(finite(returnPercent,'Assumed return',-100,100)),downside:run(finite(downsidePercent,'Downside return',-100,100)),assumptions:{premium:'year-end; financed share added to debt',loanInterest:'year-end on opening debt; unpaid interest capitalised',loanRepayment:'year-end, capped at debt then due',returns:'hypothetical, not guaranteed',feePercent:fee}};
}
export function financialSnapshot(person){
 const value=key=>{const item=person?.[key];return item&&['known','estimated'].includes(item.state)&&Number.isFinite(Number(item.value))?Number(item.value):null};
 const annualIncome=value('annualIncome'),monthlyExpenses=value('monthlyExpenses'),assets=value('assets'),liabilities=value('liabilities'),savings=value('savings'),investments=value('investments');
 return {annualIncome,monthlyExpenses,monthlySurplus:annualIncome===null||monthlyExpenses===null?null:round2(annualIncome/12-monthlyExpenses),assets,liabilities,netWorth:assets===null||liabilities===null?null:round2(assets-liabilities),savings,investments,source:'recorded or adviser-estimated client facts; missing and undisclosed values remain unknown'};
}

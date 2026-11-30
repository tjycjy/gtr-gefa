const number=(value,label,min=0,max=1e12)=>{const n=Number(value);if(!Number.isFinite(n)||n<min||n>max)throw Error(`${label} must be between ${min} and ${max}.`);return n};
export function validateRetirementPlan(input){
 const plan={
  currentAge:number(input.currentAge,'Current age',18,100),retirementAge:number(input.retirementAge,'Retirement age',18,110),planningAge:number(input.planningAge,'Planning age',18,120),
  desiredMonthlyIncome:number(input.desiredMonthlyIncome,'Desired monthly income'),cpfLifeMonthlyPayout:number(input.cpfLifeMonthlyPayout,'CPF LIFE payout'),
  currentRetirementAssets:number(input.currentRetirementAssets,'Retirement assets'),annualAdditions:number(input.annualAdditions,'Annual additions'),annualGrowthPercent:number(input.annualGrowthPercent,'Annual growth assumption',-20,20),
  brs:input.brs===''||input.brs==null?null:number(input.brs,'BRS'),frs:input.frs===''||input.frs==null?null:number(input.frs,'FRS'),ers:input.ers===''||input.ers==null?null:number(input.ers,'ERS'),medisaveBenchmark:input.medisaveBenchmark===''||input.medisaveBenchmark==null?null:number(input.medisaveBenchmark,'MediSave benchmark'),benchmarkYear:String(input.benchmarkYear||'').trim()
 };
 if(plan.retirementAge<plan.currentAge)throw Error('Retirement age must be at or after current age.');
 if(plan.planningAge<=plan.retirementAge)throw Error('Planning age must be after retirement age.');
 if(!Number.isInteger(plan.currentAge)||!Number.isInteger(plan.retirementAge)||!Number.isInteger(plan.planningAge))throw Error('Ages must be whole years.');
 if(Object.values({brs:plan.brs,frs:plan.frs,ers:plan.ers,medisaveBenchmark:plan.medisaveBenchmark}).some(v=>v!==null)&&!/^\d{4}$/.test(plan.benchmarkYear))throw Error('Enter the year for your CPF benchmarks.');
 return plan;
}
export function retirementProjection(input){
 const p=validateRetirementPlan(input),years=p.retirementAge-p.currentAge,rate=p.annualGrowthPercent/100;
 let balance=p.currentRetirementAssets;const path=[{age:p.currentAge,balance}];
 for(let i=1;i<=years;i++){balance=balance*(1+rate)+p.annualAdditions;path.push({age:p.currentAge+i,balance})}
 const monthlyGap=Math.max(0,p.desiredMonthlyIncome-p.cpfLifeMonthlyPayout);
 const target=monthlyGap*12*(p.planningAge-p.retirementAge);
 return {...p,years,projectedAssets:balance,monthlyGap,illustrativeTarget:target,illustrativeShortfall:Math.max(0,target-balance),path,
  caveat:'Straight-line planning illustration using adviser-entered assumptions. It excludes inflation, taxes, fees, CPF allocation rules, investment volatility and official CPF LIFE calculations.'};
}

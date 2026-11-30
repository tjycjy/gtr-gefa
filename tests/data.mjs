// Invented five-person household. Expected figures are derived here with plain arithmetic,
// independently of the application's planning modules.
export const A='TEST / SYNTHETIC Adult A',B='TEST / SYNTHETIC Adult B';
export const C1='TEST / SYNTHETIC Child One',C2='TEST / SYNTHETIC Child Two',P='TEST / SYNTHETIC Parent';

export const PRIVATE_NOTE='PRIVATE-ADVISER-NOTE-7731';
export const adultA={kind:'client',name:A,fields:{privateNotes:PRIVATE_NOTE},
 profile:{occupation:'Synthetic engineer',birthday:'1986-03-14',employmentType:'Employee',relationshipStatus:'Married',riskProfile:'Balanced',dependantCount:3},
 family:{family:'Synthetic spouse, two children and a dependent parent',goals:'Synthetic: education fund and retirement at 65'},
 facts:{income:['known',120000],expenses:['known',3000],ordinaryWage:['known',8000],grossSalary:['known',10000],chargeableIncome:['known',100000],savings:['known',10000],investments:['known',100000],assets:['known',610000],liabilities:['known',210000],cpfOa:['known',40000],cpfSa:['known',20000],cpfMa:['known',15000],eciCover:['known',0],disabilityIncomeMonthly:['not_collected']}};
export const adultB={kind:'lead',name:B,
 profile:{occupation:'Synthetic teacher',birthday:'1988-07-02',employmentType:'Employee',relationshipStatus:'Married',riskProfile:'Conservative',dependantCount:3},
 family:{family:'Synthetic spouse, two children and a dependent parent',goals:'Synthetic: part-time work at 60'},
 facts:{income:['known',60000],expenses:['known',2000],ordinaryWage:['known',5000],grossSalary:['known',5000],chargeableIncome:['known',50000],savings:['known',10000],investments:['known',50000],assets:['known',560000],liabilities:['known',200000],cpfOa:['known',20000],cpfSa:['known',10000],cpfMa:['known',8000],ciCover:['known',50000],eciCover:['known',0],tpdCover:['not_collected'],disabilityIncomeMonthly:['known',0]}};

// Policies (step 7). TPD is captured on the death policy; A's accident plan pays a weekly income.
export const policiesA=[
 {category:'death',productName:'Synthetic Term A',premiumAmount:600,sumAssured:300000,details:{deathBenefit:300000,tpdBenefit:300000}},
 {category:'ci',productName:'Synthetic CI A',premiumAmount:900,sumAssured:100000,details:{ciBenefit:100000}},
 {category:'accident',productName:'Synthetic PA A',premiumAmount:300,sumAssured:200000,details:{weeklyIncomeBenefit:200}},
];
export const policiesB=[{category:'death',productName:'Synthetic Term B',premiumAmount:250,sumAssured:100000,details:{deathBenefit:100000,tpdBenefit:100000}}];

export const dependants=[{name:C1,role:'child',annual:10000,years:10},{name:C2,role:'child',annual:8000,years:12},{name:P,role:'parent',annual:6000,years:5}];

// Household items: owners/payers are percent by person name.
export const items=[
 {type:'asset',name:'Synthetic joint home',amount:1000000,owners:{[A]:50,[B]:50}},
 {type:'asset',name:'Synthetic investments A',amount:100000,owners:{[A]:100}},
 {type:'asset',name:'Synthetic investments B',amount:50000,owners:{[B]:100}},
 {type:'asset',name:'Synthetic joint savings',amount:20000,owners:{[A]:50,[B]:50}},
 {type:'liability',name:'Synthetic joint mortgage',amount:400000,owners:{[A]:50,[B]:50}},
 {type:'liability',name:'Synthetic personal loan A',amount:10000,owners:{[A]:100}},
 {type:'expense',name:'Synthetic household spending',amount:5000,owners:{[A]:50,[B]:50},payers:{[A]:60,[B]:40}},
];

export const retirementA={currentAge:40,retirementAge:65,planningAge:85,desiredMonthlyIncome:5000,cpfLifeMonthlyPayout:1500,currentRetirementAssets:100000,annualAdditions:12000,annualGrowthPercent:4};
export const retirementB={currentAge:38,retirementAge:65,planningAge:85,desiredMonthlyIncome:3500,cpfLifeMonthlyPayout:1000,currentRetirementAssets:50000,annualAdditions:6000,annualGrowthPercent:3};

// --- independent expectations ---
const sum=(xs)=>xs.reduce((a,b)=>a+b,0);
export function householdExpect(savings=20000){
 const assets=sum(items.filter(i=>i.type==='asset').map(i=>i.name==='Synthetic joint savings'?savings:i.amount));
 const liabilities=sum(items.filter(i=>i.type==='liability').map(i=>i.amount));
 const share=(who,type)=>sum(items.filter(i=>i.type===type).map(i=>(i.name==='Synthetic joint savings'?savings:i.amount)*(i.owners[who]||0)/100));
 return {assets,liabilities,netWorth:assets-liabilities,income:180000,expenses:5000,surplus:180000/12-5000,
  attributed:{[A]:{assets:share(A,'asset'),liabilities:share(A,'liability')},[B]:{assets:share(B,'asset'),liabilities:share(B,'liability')}},
  support:sum(dependants.map(d=>d.annual*d.years))};
}
export function protectionExpect(death=9){
 const a={death:death*120000-300000,ci:4*120000-100000,eci:2*120000-0,tpd:death*120000-300000,accidentWeekly:200};
 const b={death:death*60000-100000,ci:4*60000-50000,eci:2*60000-0,tpd:death*60000-100000};
 return {a,b,household:{death:a.death+b.death,ci:a.ci+b.ci,eci:a.eci+b.eci,tpd:a.tpd+b.tpd}};
}
export function retirementExpect(p){
 let balance=p.currentRetirementAssets;for(let i=0;i<p.retirementAge-p.currentAge;i++)balance=balance*(1+p.annualGrowthPercent/100)+p.annualAdditions;
 const target=Math.max(0,p.desiredMonthlyIncome-p.cpfLifeMonthlyPayout)*12*(p.planningAge-p.retirementAge);
 return {projectedAssets:balance,shortfall:Math.max(0,target-balance)};
}
// Calculator vectors with values known from first principles or official tables.
export const calculators=[
 {id:'compound',inputs:{principal:1000,monthly:100,years:1,rate:0,fee:0},expect:{'Value':2200,'Contributed':2200}},
 {id:'time',inputs:{present:0,payment:100,periods:12,rate:0,mode:'future'},expect:{'Value':1200}},
 {id:'roi',inputs:{initial:100,final:121,years:2},expect:{'Profit':21},text:[/Total Percent 21%/,/Annualized Percent 10%/]},
 {id:'tax',inputs:{chargeableIncome:80000},expect:{'Tax':3350}},
 {id:'cpf',inputs:{monthlyWage:5000,age:35},expect:{'Employee':1000,'Employer':850,'Total':1850}},
 {id:'salary',inputs:{grossMonthly:5000,age:35},expect:{'Net Before Tax':4000,'Employer Cost':5850}},
 {id:'retirement',inputs:{currentAge:65,retirementAge:65,lifeExpectancy:66,capital:1200,monthlySaving:0,monthlySpending:100,monthlyOtherIncome:0,returnPercent:0,inflationPercent:0,feePercent:0},expect:{'Shortfall':0}},
 {id:'goal',inputs:{target:1200,startingCapital:0,years:1,rate:0,fee:0},expect:{'Monthly Required':100}},
 {id:'premium',inputs:{capital:10000,annualPremium:1000,years:2,returnPercent:10,feePercent:0,downsidePercent:-10,loanPrincipal:0,loanRatePercent:0,financedPremiumPercent:0,annualLoanRepayment:0},text:[/invested balance S\$10,000/,/cash premiums S\$2,000/]},
];

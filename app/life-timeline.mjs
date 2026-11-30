// Deterministic life and retirement timeline. Illustration only: adviser-entered assumptions,
// source-dated CPF rules (sg-rules.mjs), the shared 2026 CPF contribution engine (planning.mjs) and
// recorded facts. No guaranteed return, insurer payout or CPF LIFE amount is generated here.
import {cpf} from './planning.mjs';
import {retirementSums,basicHealthcareSum,cpfInterest,CPF_LIFE_PAYOUT_AGE,CPF_LIFE_REFERENCE_2026,SG_RULES_VERIFIED} from './sg-rules.mjs';
import {premiumObligation} from './premium-obligations.mjs';
import {policyDeathBenefit,shieldPremiumSplit} from './benefit-rules.mjs';
import {ageNextBirthday} from './benefit-rules.mjs';
import {inPlanning} from './policy-state.mjs';

const fact=v=>v&&['known','estimated'].includes(v.state)&&Number.isFinite(Number(v.value))?Number(v.value):null;
const r0=n=>Math.round(n);
const finite=(value,label,min,max)=>{const n=Number(value);if(value===''||value==null||!Number.isFinite(n)||n<min||n>max)throw Error(`${label} must be between ${min} and ${max}.`);return n};

export const DEFAULT_ASSUMPTIONS=Object.freeze({salaryGrowthPercent:0,inflationPercent:2.5,returnPercent:3,retirementAge:65,planningAge:95,cpfLifeMonthly:'',retirementMonthlySpend:'',mortgageEndAge:'',mortgageBalance:'',mortgageRatePercent:'',mortgageMonthlyPayment:''});

export function validateTimelineAssumptions(input={}){
 const a={...DEFAULT_ASSUMPTIONS,...input};
 const out={salaryGrowthPercent:finite(a.salaryGrowthPercent,'Salary growth',-10,20),inflationPercent:finite(a.inflationPercent,'Inflation',0,15),returnPercent:finite(a.returnPercent,'Investment return',-10,15),retirementAge:finite(a.retirementAge,'Retirement age',40,80),planningAge:finite(a.planningAge,'Planning age',60,110)};
 if(!Number.isInteger(out.retirementAge)||!Number.isInteger(out.planningAge))throw Error('Ages must be whole years.');
 if(out.planningAge<=out.retirementAge)throw Error('Planning age must be after retirement age.');
 out.cpfLifeMonthly=a.cpfLifeMonthly===''||a.cpfLifeMonthly==null?null:finite(a.cpfLifeMonthly,'CPF LIFE estimate',0,20000);
 out.retirementMonthlySpend=a.retirementMonthlySpend===''||a.retirementMonthlySpend==null?null:finite(a.retirementMonthlySpend,'Retirement spending',0,1e6);
 out.mortgageEndAge=a.mortgageEndAge===''||a.mortgageEndAge==null?null:finite(a.mortgageEndAge,'Mortgage end age',18,110);
 const opt=(v,label,min,max)=>v===''||v==null?null:finite(v,label,min,max);
 out.mortgageBalance=opt(a.mortgageBalance,'Outstanding home loan',0,1e8);out.mortgageRatePercent=opt(a.mortgageRatePercent,'Home loan interest rate',0,20);out.mortgageMonthlyPayment=opt(a.mortgageMonthlyPayment,'Monthly home loan instalment',0,1e6);
 if(out.mortgageBalance&&out.mortgageRatePercent!==null&&out.mortgageMonthlyPayment!==null&&out.mortgageMonthlyPayment<=out.mortgageBalance*out.mortgageRatePercent/1200)throw Error('The instalment does not cover the monthly interest; check the loan figures.');
 return out;
}

// Owner, 20 Nov 2026: many business owners and freelancers do not contribute to CPF. person.cpfContributing is the
// adviser's tick; untouched, Self-employed and Business owner start unticked.
export const cpfContributes=person=>typeof person?.cpfContributing==='boolean'?person.cpfContributing:!['Self-employed','Business owner'].includes(person?.employmentType);

// Rough CPF LIFE payout a month from 65 for the RA set aside at 55, scaled from the CPF Board's 2026-cohort
// reference points to the cohort's BRS / FRS / ERS (RA above the ERS cannot be set aside). Not an official quotation.
export function cpfLifeEstimate(ra,sums){
 const pts=[[0,0],...['brs','frs','ers'].map((k,i)=>[sums[k],CPF_LIFE_REFERENCE_2026[i].monthlyFrom65*sums[k]/CPF_LIFE_REFERENCE_2026[i].setAside])];
 const x=Math.min(Math.max(0,Number(ra)||0),sums.ers);
 for(let k=1;k<pts.length;k++)if(x<=pts[k][0]){const [x0,y0]=pts[k-1],[x1,y1]=pts[k];return Math.round(y0+(y1-y0)*(x-x0)/((x1-x0)||1))}
 return Math.round(pts[3][1]);
}

// What-if events on the timeline (owner, 20 Nov 2026): from an age, a one-off cost (today's S$, inflated), a change
// in monthly spending for some years (blank = for life), years without income, and an insurance payout received
// (only when insured: a CI with cover lifts cashflow, without cover it drops).
export const WHAT_IF_TYPES={marriage:{label:'Get married',icon:'💍',oneOff:30000,monthly:800,years:'',stopYears:0},
 ci:{label:'Critical illness',icon:'🏥',oneOff:20000,monthly:500,years:5,stopYears:2},
 baby:{label:'Have a baby',icon:'👶',oneOff:10000,monthly:1500,years:22,stopYears:0},
 custom:{label:'Own what-if',icon:'⭐',oneOff:0,monthly:0,years:'',stopYears:0}};
export function validateWhatIf(input={}){
 if(!WHAT_IF_TYPES[input.type])throw Error('Choose a what-if.');
 const opt=(v,label,min,max)=>v===''||v==null?null:finite(v,label,min,max);
 const age=finite(input.age,'Age',0,120),years=opt(input.years,'For how many years',1,100),stopYears=opt(input.stopYears,'Years without income',0,60)??0;
 if(!Number.isInteger(age)||(years!==null&&!Number.isInteger(years))||!Number.isInteger(stopYears))throw Error('Ages and years must be whole numbers.');
 const insured=input.insured===true||input.insured==='on'||input.insured==='true';
 return {id:String(input.id||crypto.randomUUID()),type:input.type,label:String(input.label||'').trim().slice(0,60)||WHAT_IF_TYPES[input.type].label,age,
  oneOff:opt(input.oneOff,'One-off cost',0,1e8)??0,monthly:opt(input.monthly,'Monthly spending change',-1e6,1e6)??0,years,stopYears,
  insured,payout:opt(input.payout,'Insurance payout',0,1e8)??0,active:input.active!==false&&input.active!=='false'};
}
export const whatIfList=person=>(Array.isArray(person?.timelineWhatIfs)?person.timelineWhatIfs:[]).filter(w=>w&&WHAT_IF_TYPES[w.type]);

export function currentAgeOf(person,asOf){
 const anb=ageNextBirthday(person?.birthday,asOf);if(anb!==null)return anb-1;
 const fromPlan=Number(person?.retirementPlan?.currentAge);return Number.isInteger(fromPlan)?fromPlan:null;
}

export function lifeTimeline({person,records=[],assumptions={},asOf=new Date().toISOString().slice(0,10),supports=[],proposal=null,whatIfs=[]}){
 const a=validateTimelineAssumptions(assumptions);
 const age0=currentAgeOf(person,asOf);if(age0===null)throw Error('Record a birthday (or a retirement-plan current age) to build a timeline.');
 if(age0>=a.planningAge)throw Error('Planning age must be after current age.');
 const year0=Number(asOf.slice(0,4)),income0=fact(person.annualIncome),expenses0=fact(person.monthlyExpenses);
 const liquid0=(fact(person.savings)??0)+(fact(person.investments)??0),assets0=fact(person.assets),liabilities0=fact(person.liabilities);
 const otherAssets=assets0===null?null:Math.max(0,assets0-liquid0);
 const contributing=cpfContributes(person),residentCpf=!['foreigner','not_applicable'].includes(person.residency)&&contributing;
 const ifs=whatIfs.filter(w=>w.active!==false);
 // Home loan: amortised monthly when balance, rate and instalment are known; otherwise the recorded
 // liabilities are held constant or reduced linearly to an entered end age (both labelled).
 const amortise=a.mortgageBalance!==null&&a.mortgageRatePercent!==null&&a.mortgageMonthlyPayment!==null;
 let loan=amortise?a.mortgageBalance:null,loanPaidAge=null;const otherDebt=liabilities0===null?null:Math.max(0,liabilities0-(amortise?a.mortgageBalance:0));
 let oa=fact(person.cpfOa)??0,sa=fact(person.cpfSa)??0,ma=fact(person.cpfMa)??0,ra=fact(person.cpfRa)??0,liquid=liquid0,frsFixed=null,bhsFixed=null,depleted=null;
 const cohortYear=year0+(55-age0),cohort=retirementSums(cohortYear);if(age0>55)frsFixed=cohort.frs;
 const policies=(person.policies||[]).filter(inPlanning);
 const multiplier=Number(person.multipliers?.death)||9;
 const rows=[],unknown=[];
 if(income0===null)unknown.push('Annual income not recorded: income, CPF contributions and protection targets are shown as zero.');
 if(expenses0===null)unknown.push('Monthly expenses not recorded: spending is shown as zero.');
 if(!contributing)unknown.push('Not contributing to CPF: no CPF contributions are added; balances grow by interest only.');
 if(a.cpfLifeMonthly===null)unknown.push('CPF LIFE estimate not entered: use the official CPF Payout Estimator and enter the monthly figure.');
 for(let i=0;age0+i<=a.planningAge;i++){
  const age=age0+i,year=year0+i,events=[],grow=Math.pow(1+a.salaryGrowthPercent/100,i),infl=Math.pow(1+a.inflationPercent/100,i);
  const employed=age<a.retirementAge&&income0!==null,during=w=>age>=w.age&&(w.years==null||age<w.age+w.years);
  const working=employed&&!ifs.some(w=>w.stopYears>0&&age>=w.age&&age<w.age+w.stopYears);
  let whatIfOneOff=0,whatIfPayout=0;const whatIfMonthly=ifs.filter(during).reduce((t,w)=>t+w.monthly,0);
  for(const w of ifs.filter(w=>w.age===age)){const paid=w.insured?w.payout:0;whatIfOneOff+=w.oneOff*infl;whatIfPayout+=paid;
   events.push({kind:'whatif',label:`What if: ${w.label}${w.type==='ci'?paid?` · insurance pays S$${paid.toLocaleString('en-SG')}`:' · no insurance payout':''}`})}
  const income=working?r0(income0*grow):0;
  // CPF contributions (2026 rates and allocation; future rate changes are not projected).
  let employeeCpf=0;
  if(working&&residentCpf&&income>0){
   const frs=frsFixed??retirementSums(year).frs;
   const c=cpf({monthlyWage:income/12,age,raAtFrs:age>55?ra>=frs:null});
   employeeCpf=c.employee*12;const al=c.allocation;
   oa+=(al.ordinary||0)*12;sa+=(al.special||0)*12;ma+=(al.medisave||0)*12;ra+=((al.retirement||al.retirementOrOrdinary)||0)*12;
  }
  // MediSave cap at the Basic Healthcare Sum; excess flows to SA (below 55) or RA up to FRS, then OA.
  const bhs=bhsFixed??basicHealthcareSum(year).amount;
  if(ma>bhs){const excess=ma-bhs;ma=bhs;if(age<55)sa+=excess;else{const frs=frsFixed??retirementSums(year).frs,room=Math.max(0,frs-ra);ra+=Math.min(room,excess);oa+=Math.max(0,excess-room)}}
  // Turning 55: SA then OA set aside in RA up to the cohort FRS; remaining SA moves to OA (SA closure from 2025).
  if(age===55){const sums=retirementSums(year);frsFixed=sums.frs;const fromSa=Math.min(sa,Math.max(0,frsFixed-ra));ra+=fromSa;sa-=fromSa;const fromOa=Math.min(oa,Math.max(0,frsFixed-ra));ra+=fromOa;oa-=fromOa;oa+=sa;sa=0;
   events.push({kind:'cpf',label:`Turns 55: RA set aside up to the ${year} FRS ${sums.official?'':'(not yet announced) '}of S$${sums.frs.toLocaleString('en-SG')}`})}
  if(age===CPF_LIFE_PAYOUT_AGE){bhsFixed=bhs;events.push({kind:'cpf',label:`CPF LIFE payouts can start; BHS fixed at S$${bhs.toLocaleString('en-SG')}`})}
  // Interest (annual approximation).
  const interest=cpfInterest({oa,sa,ma,ra},age);oa+=interest.base.oa;sa+=interest.base.sa;ma+=interest.base.ma;ra+=interest.base.ra;if(interest.creditTo==='sa')sa+=interest.extra;else ra+=interest.extra;
  const cpfLife=age>=CPF_LIFE_PAYOUT_AGE&&a.cpfLifeMonthly!==null?a.cpfLifeMonthly*12:0;
  // Spending: recorded expenses inflated; in retirement, the adviser's retirement spending if entered.
  const retired=age>=a.retirementAge;
  const baseSpend=retired&&a.retirementMonthlySpend!==null?a.retirementMonthlySpend:(expenses0??0);
  const support=supports.filter(s=>i<s.years).reduce((t,s)=>t+s.annual,0);
  const expenses=r0(Math.max(0,baseSpend*12*infl+support*infl+whatIfMonthly*12*infl+whatIfOneOff));
  // Premiums until each policy's recorded payment end date.
  let premiums=0,medisavePremiums=0;for(const p of policies){try{const o=premiumObligation(p,asOf);if(!o.annualized)continue;const end=o.endDate?Number(String(o.endDate).slice(0,4)):null;const split=p.category==='hospital'&&p.detailFacts?.mshlPremium!=null?shieldPremiumSplit({annualPremium:o.annualized,mshlPremium:p.detailFacts.mshlPremium,riderPremium:p.detailFacts.riderPremium,anb:age+1}):null;if(end===null||year<=end){if(split){const fromMa=Math.min(split.medisave,ma);medisavePremiums+=fromMa;ma-=fromMa;premiums+=o.annualized-fromMa}else premiums+=o.annualized}if(end===year)events.push({kind:'policy',label:`${p.productName||'Policy'}: last premium year`})}catch{}}
  // Adviser-approved proposed options (only when this projection is asked to include them).
  for(const o of proposal?.options||[])if(o.premiumYears==null||i<o.premiumYears)premiums+=o.premiumMonthly*12;
  // Guaranteed maturity values recorded from the policy schedule; nothing non-guaranteed is projected.
  let maturity=0;for(const p of policies){const d=p.detailFacts?.maturityDate,v=Number(p.detailFacts?.maturityGuaranteed);if(d&&Number(String(d).slice(0,4))===year){events.push({kind:'policy',label:`${p.productName||'Policy'} matures${Number.isFinite(v)&&v>0?` · guaranteed S$${v.toLocaleString('en-SG')}`:' (value not recorded)'}`});if(Number.isFinite(v)&&v>0)maturity+=v}}
  premiums=r0(premiums);
  // Protection: cover in force this year (coverage expiry recorded on the policy), target while working.
  let deathCover=0;for(const p of policies){if(!['death'].includes(p.category)&&p.productModel!=='gwa4')continue;const exp=p.detailFacts?.coverageExpiry?Number(String(p.detailFacts.coverageExpiry).slice(0,4)):null;if(exp!==null&&year>exp)continue;if(exp===year)events.push({kind:'policy',label:`${p.productName||'Policy'}: cover ends`});deathCover+=policyDeathBenefit(p).amount||0}
  for(const o of proposal?.options||[])if(o.need==='death'&&o.benefitAmount&&(o.premiumYears==null||i<o.premiumYears))deathCover+=o.benefitAmount;
  const deathTarget=employed?r0(income0*grow)*multiplier:null,deathGap=deathTarget===null?null:Math.max(0,deathTarget-deathCover);
  let loanSaving=0;
  if(amortise&&loan>0){const r=a.mortgageRatePercent/1200;for(let m=0;m<12&&loan>0;m++){loan=loan*(1+r)-a.mortgageMonthlyPayment;if(loan<=0){loan=0;loanPaidAge=age;events.push({kind:'housing',label:'Home loan fully repaid (amortised)'})}}}
  else if(amortise&&loanPaidAge!==null&&age>loanPaidAge)loanSaving=a.mortgageMonthlyPayment*12;// instalment assumed inside recorded expenses
  const takeHome=income-employeeCpf,net=takeHome+cpfLife+maturity+loanSaving+whatIfPayout-expenses-premiums;
  liquid=liquid*(1+a.returnPercent/100)+net;
  if(liquid<0&&depleted===null){depleted=age;events.push({kind:'warning',label:'Liquid savings run out at these assumptions'})}
  const liabilities=amortise?(otherDebt===null?null:r0(otherDebt+loan)):liabilities0===null?null:a.mortgageEndAge?Math.max(0,r0(liabilities0*(1-Math.min(1,i/Math.max(1,a.mortgageEndAge-age0))))):liabilities0;
  if(!amortise&&a.mortgageEndAge&&age===a.mortgageEndAge)events.push({kind:'housing',label:'Recorded liabilities fully repaid (linear assumption)'});
  if(age===a.retirementAge)events.push({kind:'milestone',label:'Planned retirement'});
  for(const s of supports)if(i===s.years)events.push({kind:'family',label:`${s.name}: recorded support period ends`});
  const sums=cohort;
  const cpfTotal=r0(oa+sa+ma+ra);
  rows.push({medisavePremiums:r0(medisavePremiums),mortgage:amortise?r0(loan):null,maturity,age,year,income,takeHome:r0(takeHome),employeeCpf:r0(employeeCpf),expenses,premiums,cpfLife,net:r0(net),whatIfPayout:r0(whatIfPayout),liquid:r0(liquid),
   cpf:{oa:r0(oa),sa:r0(sa),ma:r0(ma),ra:r0(ra)},cpfTotal,bhs,retirementSums:sums,
   netWorth:otherAssets===null||liabilities===null?null:r0(liquid+cpfTotal+otherAssets-liabilities),liabilities,
   deathTarget,deathCover:r0(deathCover),deathGap,events});
 }
 return {personId:person.id,name:person.name,startAge:age0,cpfContributing:contributing,assumptions:a,rows,depletionAge:depleted,unknown,
  rulesVerified:SG_RULES_VERIFIED,caveat:'Illustration only. CPF rules as published on the verification date; future rate, sum and policy changes are not projected. CPF LIFE uses your CPF Payout Estimator figure, not an official quotation. Investment returns are assumptions and are not guaranteed.'};
}

// Combined timeline by calendar year for a couple or household. Each adult keeps their own projection;
// dependant support is added once at household level.
export function combineTimelines(timelines){
 const years=new Map();
 for(const t of timelines)for(const row of t.rows){const y=years.get(row.year)||{year:row.year,members:[],income:0,expenses:0,premiums:0,cpfLife:0,liquid:0,cpfTotal:0,netWorth:0,netWorthKnown:true,deathGap:0,events:[]};
  y.members.push({name:t.name,age:row.age});y.income+=row.income;y.expenses+=row.expenses;y.premiums+=row.premiums;y.cpfLife+=row.cpfLife;y.liquid+=row.liquid;y.cpfTotal+=row.cpfTotal;if(row.netWorth===null)y.netWorthKnown=false;else y.netWorth+=row.netWorth;y.deathGap+=row.deathGap||0;y.events.push(...row.events.map(e=>({...e,label:`${t.name}: ${e.label}`})));years.set(row.year,y)}
 const complete=[...years.values()].filter(y=>y.members.length===timelines.length).sort((a,b)=>a.year-b.year);
 return complete.map(y=>({...y,netWorth:y.netWorthKnown?y.netWorth:null}));
}

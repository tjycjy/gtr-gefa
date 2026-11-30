// Whole-life planning (17 Nov 2026, owner's selling method): cover map toward 7+ policies, the retirement
// lump sum (today's income inflated to retirement × 12 × years retired), CPF retirement sums, product routes,
// strategy switches and the client's whole-life report. Pure functions; the panel lives in whole-life-panel.mjs.
import {groupsOf} from './audiences.mjs';
import {GI_RULES} from './gi-hub.mjs';
import {inPlanning} from './policy-state.mjs';
import {retirementSums,CPF_LIFE_REFERENCE_2026,LATEST_PUBLISHED_COHORT} from './sg-rules.mjs';
import {currentAgeOf} from './life-timeline.mjs';

export const POLICY_TARGET=7;
export const WHOLE_LIFE_DEFAULTS=Object.freeze({inflationPercent:3,ownGrowthPercent:4,cpfGrowthPercent:4,sumGrowthPercent:3.5,retirementAge:65,lifeExpectancy:90,desiredMonthlyToday:'',includeOa:false,cpfAnnualContribution:'',cpfMonthlyOverride:''});
const num=(v,d=0)=>{const n=Number(v);return v===''||v==null||!Number.isFinite(n)?d:n};
const has=(policies,test)=>policies.filter(test);
const name=p=>String(p.productName||p.product||p.planName||'');

// ---------- Stage 2: whole-life cover map ----------
const CORE=[
 ['hospital','Hospital',p=>p.category==='hospital'],
 ['accident','Accident',p=>p.category==='accident'||/accident|PA Supreme/i.test(name(p))],
 ['long_term_care','CareShield',p=>p.category==='long_term_care'||/careshield/i.test(name(p))],
 ['life','Life',p=>p.category==='death'||p.productModel==='gla4'],
 ['ci','Critical illness',p=>p.category==='ci'||p.category==='eci'],
 ['income_protection','PayAssure',p=>p.category==='income_protection'||/pay ?assure/i.test(name(p))],
 ['retirement','Retirement',p=>p.productModel==='gwa4'||/GWA|wealth advantage|PLR|prestige life ?rewards|lifetime boost|retire|income/i.test(name(p))||p.category==='savings'],
 ['legacy','Legacy',p=>/IUL|universal life|legacy|whole ?life/i.test(name(p))]];
const LIFESTYLE_LABEL={motor:'Car · motor',travel:'Travel',home:'Home',maid:'Helper · maid',pet:'Pet',business:'Business · PL'};

export function coverMap(person,{snapshot=null,today=new Date().toISOString().slice(0,10)}={}){
 const live=(person?.policies||[]).filter(inPlanning),age=currentAgeOf(person,today);
 const core=CORE.map(([key,label,test])=>{
  const rows=has(live,test),riderCover=key==='life'?snapshot?.deathCover>0:key==='ci'?snapshot?.ciCover>0||snapshot?.eciCover>0:false;
  let status=rows.length||riderCover?'covered':'missing',detail=rows.length?`${rows.length} plan${rows.length>1?'s':''}`:riderCover?'As a rider':'Not covered';
  if(key==='life'&&snapshot?.deathShortfall>0&&snapshot.deathCover!=null){status=rows.length||riderCover?'under':'missing';detail=`Short S$${Math.round(snapshot.deathShortfall).toLocaleString('en-SG')}`}
  if(key==='ci'&&snapshot?.ciShortfall>0&&snapshot.ciTarget!=null){status=rows.length||riderCover?'under':'missing';detail=`Short S$${Math.round(snapshot.ciShortfall).toLocaleString('en-SG')}`}
  if(key==='legacy'&&!rows.length&&age!=null&&age<50){status='later';detail='Plan later'}
  return {key,label,status,detail,policies:rows};
 });
 const tags=groupsOf(person||{},today),lifestyle=[];
 for(const [tag,category,product,why] of GI_RULES){
  if(!LIFESTYLE_LABEL[category]||lifestyle.some(x=>x.key===category))continue;
  const covered=live.some(p=>p.category===category);
  if(tags.has(tag)||covered)lifestyle.push({key:category,label:LIFESTYLE_LABEL[category],status:covered?'covered':'missing',product,why});
 }
 const business=live.some(p=>['business','liability','wica'].includes(p.category));
 if(tags.has('business')||tags.has('self_employed')||business)lifestyle.push({key:'business',label:LIFESTYLE_LABEL.business,status:business?'covered':'missing',product:'Public liability / business cover',why:'runs a business'});
 const withUs=(person?.policies||[]).filter(p=>inPlanning(p)&&p.soldBy!=='other').length;
 const missing=[...core.filter(x=>x.status==='missing'),...lifestyle.filter(x=>x.status==='missing')];
 return {core,lifestyle,withUs,total:live.length,target:POLICY_TARGET,toGo:Math.max(0,POLICY_TARGET-withUs),missing,under:core.filter(x=>x.status==='under')};
}

// ---------- Stage 3: retirement and CPF ----------
// Rule of 72: years for money (or a need) to double at a yearly rate.
export const ruleOf72=rate=>rate>0?72/rate:null;

export function settingsOf(person){
 const plan=person?.retirementPlan||{},saved=person?.wholeLife||{};
 return {...WHOLE_LIFE_DEFAULTS,
  retirementAge:num(plan.retirementAge,WHOLE_LIFE_DEFAULTS.retirementAge),lifeExpectancy:num(plan.planningAge,WHOLE_LIFE_DEFAULTS.lifeExpectancy),
  desiredMonthlyToday:plan.desiredMonthlyIncome??'',ownAssets:num(plan.currentRetirementAssets),ownAnnualAdd:num(plan.annualAdditions),
  ownGrowthPercent:plan.annualGrowthPercent!=null&&plan.annualGrowthPercent!==''?num(plan.annualGrowthPercent):WHOLE_LIFE_DEFAULTS.ownGrowthPercent,
  cpfMonthlyOverride:plan.cpfLifeMonthlyPayout??'',
  ...Object.fromEntries(Object.entries(saved).filter(([k])=>!['routes','strategies'].includes(k)))};
}

// BRS for the cohort turning 55 in `year`: CPF's published figure, else the latest grown at sumGrowthPercent (flagged).
export function cohortSums(year,sumGrowthPercent=WHOLE_LIFE_DEFAULTS.sumGrowthPercent){
 const base=retirementSums(year);
 if(base.official||year<LATEST_PUBLISHED_COHORT)return {brs:base.brs,frs:base.frs,ers:base.brs*4,official:base.official};
 const brs=base.brs*Math.pow(1+sumGrowthPercent/100,year-LATEST_PUBLISHED_COHORT);
 return {brs,frs:brs*2,ers:brs*4,official:false};
}

// CPF LIFE monthly payout from 65, interpolated from CPF's 2026 reference points and scaled to the cohort's sums.
export function cpfLifeEstimate(raAt65,sums){
 if(!(raAt65>0))return 0;
 const scale=sums.brs/CPF_LIFE_REFERENCE_2026[0].setAside,pts=CPF_LIFE_REFERENCE_2026.map(r=>({x:r.setAside*scale,y:r.monthlyFrom65*scale}));
 const x=Math.min(raAt65,pts[2].x);
 if(x<=pts[0].x)return pts[0].y*x/pts[0].x;
 const [a,b]=x<=pts[1].x?[pts[0],pts[1]]:[pts[1],pts[2]];
 return a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x);
}

// Retirement CPF (SA + RA, optionally OA) growing at `growthPercent` with yearly contributions.
// Returns when it first reaches BRS / FRS / ERS (each against that year's sums), the balance at 55 and 65, and the payout.
export function cpfProjection({age,year,oa=0,sa=0,ra=0,includeOa=false,annualContribution=0,growthPercent=4,sumGrowthPercent=3.5}){
 if(age==null)return null;
 const year55=year+Math.max(0,55-age),sums=cohortSums(year55,sumGrowthPercent);
 let balance=num(sa)+num(ra)+(includeOa?num(oa):0);const reach={brs:null,frs:null,ers:null},path=[];
 for(let a=age;a<=65;a++){
  for(const k of ['brs','frs','ers'])if(reach[k]==null&&balance>=sums[k])reach[k]=a;
  path.push({age:a,balance});
  balance=balance*(1+growthPercent/100)+(a<65?num(annualContribution):0);
 }
 const at=a=>path.find(p=>p.age===a)?.balance??null;
 const at65=at(65)??path.at(-1).balance,raAt65=Math.min(at65,sums.ers);
 return {reach,sums,at55:at(55),at65,payoutAt65:cpfLifeEstimate(raAt65,sums),path};
}

export function cpfGrowthTable(base,rates=[0,2.5,4,6]){return rates.map(growthPercent=>({growthPercent,...cpfProjection({...base,growthPercent})}))}

// The owner's maths: today's monthly income inflated to retirement, × 12 × years retired = lump sum needed.
// Own savings grow at ownGrowthPercent; CPF LIFE pays from 65 for life. The drawdown shows when savings run out
// and what is left for the family at the life-expectancy age.
export function retirementNeed(s,{age,cpfMonthly=0}){
 if(age==null||!(num(s.desiredMonthlyToday)>0))return null;
 const years=Math.max(0,s.retirementAge-age),infl=s.inflationPercent/100,g=s.ownGrowthPercent/100;
 const monthlyAtRetirement=num(s.desiredMonthlyToday)*Math.pow(1+infl,years),yearsRetired=Math.max(0,s.lifeExpectancy-s.retirementAge);
 const lumpSum=monthlyAtRetirement*12*yearsRetired;
 let own=num(s.ownAssets);for(let i=0;i<years;i++)own=own*(1+g)+num(s.ownAnnualAdd);
 const cpfYears=Math.max(0,s.lifeExpectancy-Math.max(65,s.retirementAge)),cpfTotal=cpfMonthly*12*cpfYears;
 const gap=Math.max(0,lumpSum-own-cpfTotal);
 let pot=own,runOutAge=null,leftAtLifeExpectancy=null;
 for(let a=s.retirementAge;a<100;a++){
  pot=pot*(1+g)-Math.max(0,monthlyAtRetirement-(a>=65?cpfMonthly:0))*12;
  if(pot<0&&runOutAge==null)runOutAge=a+1;
  if(a+1===s.lifeExpectancy)leftAtLifeExpectancy=Math.max(0,pot);
 }
 const monthlyGap=Math.max(0,monthlyAtRetirement-cpfMonthly);
 return {years,yearsRetired,monthlyAtRetirement,lumpSum,ownAtRetirement:own,cpfTotal,cpfMonthly,gap,monthlyGap,
  coveredPercent:lumpSum>0?Math.min(100,(own+cpfTotal)/lumpSum*100):100,ownPercent:lumpSum>0?Math.min(100,own/lumpSum*100):0,cpfPercent:lumpSum>0?Math.min(100,cpfTotal/lumpSum*100):0,
  runOutAge,leftAtLifeExpectancy:leftAtLifeExpectancy??Math.max(0,pot),doublesIn:ruleOf72(s.inflationPercent)};
}

// ---------- Stage 4: product routes ----------
export const ROUTE_STATUSES=['idea','pitched','chosen','declined'];
export const SUGGESTED_ROUTES={
 retirement:['GREAT Wealth Advantage 4 (GWA4)','Prestige Life Rewards (PLR)','Lifetime Boost'],
 life:['Term to 65','GREAT Life Advantage 4 (GLA4)','Whole life'],
 ci:['CI rider top-up','Standalone CI plan'],
 income_protection:['PayAssure'],
 legacy:['IUL']};
export function validateRoute(r){
 const route={id:String(r.id||crypto.randomUUID()),gap:String(r.gap||'retirement'),product:String(r.product||'').trim(),monthlyPremium:num(r.monthlyPremium),premiumYears:num(r.premiumYears),
  incomeMonthly:num(r.incomeMonthly),incomeStartAge:num(r.incomeStartAge),incomeYears:num(r.incomeYears),coverAmount:num(r.coverAmount),note:String(r.note||'').trim().slice(0,400),status:ROUTE_STATUSES.includes(r.status)?r.status:'idea',updatedAt:r.updatedAt||new Date().toISOString()};
 if(!route.product)throw Error('Name the product for this route.');
 if(route.monthlyPremium<0||route.premiumYears<0||route.incomeMonthly<0)throw Error('Amounts cannot be negative.');
 return route;
}
export function compareRoutes(routes,{need=null,lifeExpectancy=90}={}){
 return (routes||[]).map(r=>{
  const totalPremium=r.monthlyPremium*12*r.premiumYears,years=r.incomeYears||Math.max(0,lifeExpectancy-(r.incomeStartAge||65)),totalIncome=r.incomeMonthly*12*years;
  return {...r,totalPremium,incomeYearsUsed:years,totalIncome,multiple:totalPremium>0&&totalIncome>0?totalIncome/totalPremium:null,
   gapClosedPercent:r.gap==='retirement'&&need?.monthlyGap>0&&r.incomeMonthly>0?Math.min(100,r.incomeMonthly/need.monthlyGap*100):null};
 });
}

// ---------- Stage 5: strategy switches ----------
export const STRATEGY_TYPES=[['switch','Switch'],['stop','Stop'],['start','Start'],['review','Review']];
export function validateStrategy(s){
 const out={id:String(s.id||crypto.randomUUID()),type:STRATEGY_TYPES.some(([k])=>k===s.type)?s.type:'switch',age:num(s.age,NaN),label:String(s.label||'').trim().slice(0,120),note:String(s.note||'').trim().slice(0,400)};
 if(!Number.isInteger(out.age)||out.age<0||out.age>120)throw Error('Enter the age for this switch as a whole number.');
 if(!out.label)throw Error('Describe the switch, e.g. "Stop GLA, mortality charges rising".');
 return out;
}
// Saved switches plus G.T.R.'s suggestions (a GLA with no stop age; term cover with no follow-on plan).
export function strategyPlan(person,{today=new Date().toISOString().slice(0,10)}={}){
 const saved=(person?.wholeLife?.strategies||[]).slice().sort((a,b)=>a.age-b.age),age=currentAgeOf(person,today),live=(person?.policies||[]).filter(inPlanning),suggestions=[];
 const gla=live.some(p=>p.productModel==='gla4'||/GLA|life advantage/i.test(name(p))),term=live.some(p=>/term/i.test(name(p)));
 if(gla&&!saved.some(s=>s.type==='stop'&&/GLA/i.test(s.label)))suggestions.push({type:'stop',age:55,label:'Stop GLA before mortality charges eat the investment',note:'Set the age for this client. 55 is a starting point only.'});
 if(term&&!saved.some(s=>/IUL|term/i.test(s.label)))suggestions.push({type:'switch',age:55,label:'Term cover → IUL for legacy',note:'Lock in legacy cover before the term ends.'});
 const due=age==null?[]:saved.filter(s=>s.age>=age&&s.age<=age+1);
 return {saved,suggestions,due,age};
}

// ---------- Stage 6: whole-life report model ----------
export function wholeLifeReport(person,{snapshot,map,need,cpf,routes,strategies,today}){
 const family=[person.relationshipStatus,person.family,person.dependantCount?`${person.dependantCount} dependant(s)`:'',person.occupation].filter(Boolean).join(' · ');
 const coreCovered=map.core.filter(x=>x.status==='covered').length,coreCount=map.core.filter(x=>x.status!=='later').length;
 const insuredScore=coreCount?Math.round(coreCovered/coreCount*100):0;
 const next=[...map.under.map(x=>`Top up ${x.label.toLowerCase()} cover (${x.detail.toLowerCase()})`),...map.missing.map(x=>`Add ${x.label.toLowerCase()} cover`),...(need?.gap>0?[`Close the retirement gap of S$${Math.round(need.gap).toLocaleString('en-SG')}`]:[])].slice(0,6);
 const chosen=(routes||[]).filter(r=>r.status==='chosen');
 return {name:person.name,age:currentAgeOf(person,today),family,insuredScore,deathTarget:snapshot?.deathTarget,deathCover:snapshot?.deathCover,ciTarget:snapshot?.ciTarget,ciCover:snapshot?.ciCover,map,need,cpf,next,chosen,strategies:(strategies||[]).filter(s=>s.age>=(currentAgeOf(person,today)??0)),today};
}

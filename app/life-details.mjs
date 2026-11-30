// Life details, goals and "ask next time" (owner request, 17 Nov 2026). Pure functions; the client-page cards live
// in life-details-panel.mjs and the client report in life-report.mjs.
// - Things to insure: pets, helpers, homes, vehicles and companies, each with its own details and whether its
//   insurance is done. Recorded GI policies count first ("from Policies"); otherwise the row's own answer.
// - Goals: retirement (whole-life maths), emergency fund, children's education, home/renovation and lifestyle goals,
//   each with how far away it is and the monthly saving that gets there.
// - Questions: the facts the owner needs for a whole-life plan. Unanswered ones become "Ask next time".
import {inPlanning} from './policy-state.mjs';
import {companyGaps,COMPANY_COVERS} from './company.mjs';

const num=v=>v===''||v==null||!Number.isFinite(Number(v))?null:Number(v);
const id=()=>globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2);
const str=(v,max=120)=>String(v??'').trim().slice(0,max);
const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?v:'';

// ---------- Things to insure ----------
export const INSURED_OPTIONS=[['','Not asked yet'],['none','Not insured'],['other','With another agent'],['me','With me']];
export const ITEM_TYPES={
 pet:{label:'Pet',plural:'Pets',icon:'🐾',cover:'Pet insurance',categories:['pet'],fields:[
  ['name','Name','text'],['animal','Animal','select',['Dog','Cat','Rabbit','Hamster','Bird','Fish','Other']],['breed','Breed / type','text'],
  ['birthday','Birthday','date'],['microchipped','Microchipped','select',['','Yes','No']]]},
 helper:{label:'Helper',plural:'Helpers',icon:'🧹',cover:'Maid insurance',categories:['maid'],fields:[
  ['name','Name','text'],['nationality','Nationality','select',['Indonesia','Philippines','Myanmar','India','Sri Lanka','Other']],
  ['birthday','Birthday','date'],['startDate','Started work','date'],['permitExpiry','Work permit expiry','date']]},
 home:{label:'Home',plural:'Homes',icon:'🏠',cover:'Home insurance',categories:['home'],fields:[
  ['name','Address or name','text'],['homeType','Type','select',['HDB','Condo','Landed','Overseas','Commercial']],
  ['ownership','Lives there?','select',['Owns and lives there','Rents it out','Renting it']],['mortgage','Home loan','select',['','Yes','No']]]},
 vehicle:{label:'Vehicle',plural:'Vehicles',icon:'🚗',cover:'Motor insurance',categories:['motor'],fields:[
  ['name','Car plate','text'],['model','Make and model','text'],['vehicleType','Type','select',['Car','Electric car','Motorcycle','Van / lorry']],
  ['renewalDate','Insurance renewal','date'],['ncd','No-claim discount %','number']]},
 company:{label:'Company',plural:'Companies',icon:'🏢',cover:'Business insurance',categories:['business','liability','wica','group_life','group_health','group_accident'],fields:[
  ['name','Company name','text'],['uen','UEN','text'],['industry','Industry','text'],['employeeCount','Employees','number']]}};

export function validateItem(input){
 const t=ITEM_TYPES[input?.type];if(!t)throw Error('Choose what to add.');
 const out={id:input.id||id(),type:input.type};
 for(const [key,label,kind,options] of t.fields){
  const v=input[key];
  if(kind==='date'){if(v&&!iso(v))throw Error(`${label}: use DD/MM/YYYY.`);if(v)out[key]=v}
  else if(kind==='number'){if(v!==''&&v!=null){const n=num(v);if(n==null||n<0)throw Error(`${label} must be a number.`);out[key]=n}}
  else if(kind==='select'){if(v&&!options.includes(v))throw Error(`Choose ${label.toLowerCase()}.`);if(v)out[key]=v}
  else if(str(v))out[key]=str(v);
 }
 if(!out.name&&!out.companyId)throw Error(`Enter the ${t.fields[0][1].toLowerCase()}.`);
 if(input.insured&&!INSURED_OPTIONS.some(([k])=>k===input.insured))throw Error('Choose an insurance answer.');
 if(input.insured)out.insured=input.insured;
 if(input.companyId)out.companyId=String(input.companyId);
 if(input.assetId)out.assetId=String(input.assetId);
 return out;
}

// Rows to show: saved items, plus Property assets that have no home row yet (one fact, one place).
export function lifeItems(person){
 const saved=Array.isArray(person?.lifeItems)?person.lifeItems.filter(x=>ITEM_TYPES[x?.type]):[];
 const linked=new Set(saved.map(x=>x.assetId).filter(Boolean));
 const fromAssets=(Array.isArray(person?.assetLedger)?person.assetLedger:[]).filter(a=>a?.type==='Property'&&a.id&&!linked.has(a.id))
  .map(a=>({id:'asset:'+a.id,type:'home',name:a.name||'Property',assetId:a.id,fromAssets:true}));
 return [...saved,...fromAssets];
}

// Insurance per row. Recorded policies of the right category are matched to rows in order (yours first), so two
// pets and one pet policy show one insured and one not; a row's own answer covers the rest.
export function insuranceStatus(person,records=[]){
 const live=(person?.policies||[]).filter(inPlanning),out=new Map();
 const byType={};for(const item of lifeItems(person))(byType[item.type]||=[]).push(item);
 for(const [type,items] of Object.entries(byType)){
  const t=ITEM_TYPES[type];
  if(type==='company'){for(const item of items){
   const co=item.companyId&&records.find(r=>r.id===item.companyId);
   if(co){const gaps=companyGaps(co),have=COMPANY_COVERS.length-gaps.length;out.set(item.id,{status:have?'me':item.insured||'',fromPolicies:!!have,detail:`${have} of ${COMPANY_COVERS.length} business covers`,missing:gaps})}
   else out.set(item.id,{status:item.insured||'',fromPolicies:false,detail:''});
  }continue}
  const policies=live.filter(p=>t.categories.includes(p.category)).sort((a,b)=>(a.soldBy==='other')-(b.soldBy==='other'));
  let i=0;for(const item of items){
   if(!item.insured&&i<policies.length){const p=policies[i++];out.set(item.id,{status:p.soldBy==='other'?'other':'me',fromPolicies:true,detail:p.productName||t.cover,policy:p})}
   else out.set(item.id,{status:item.insured||'',fromPolicies:false,detail:''});
  }
 }
 return out;
}

// Dates worth a reminder in the next `days` days: work permit expiry, motor renewal, pet birthdays.
export function itemDates(person,today,days=90){
 const end=new Date(Date.parse(today+'T00:00:00Z')+days*864e5).toISOString().slice(0,10),out=[];
 const nextYearly=d=>{if(!d)return null;let y=Number(today.slice(0,4)),n=`${y}${d.slice(4)}`;if(n<today)n=`${y+1}${d.slice(4)}`;return n};
 for(const x of lifeItems(person)){
  if(x.type==='helper'&&x.permitExpiry&&x.permitExpiry>=today&&x.permitExpiry<=end)out.push({date:x.permitExpiry,label:`${x.name}'s work permit expires: renew maid insurance with it`});
  if(x.type==='vehicle'&&x.renewalDate){const d=nextYearly(x.renewalDate);if(d<=end)out.push({date:d,label:`${x.name} motor insurance renewal: compare a quote`})}
  if(x.type==='pet'&&x.birthday){const d=nextYearly(x.birthday);if(d<=end)out.push({date:d,label:`${x.name} the ${String(x.animal||'pet').toLowerCase()} turns ${Number(d.slice(0,4))-Number(x.birthday.slice(0,4))}`})}
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date));
}

// ---------- Goals ----------
export const GOAL_TYPES={
 emergency:{label:'Emergency fund',icon:'🛟'},education:{label:"Children's education",icon:'🎓'},home:{label:'Home / renovation',icon:'🏡'},
 holiday:{label:'Dream holiday',icon:'✈️'},car:{label:'Buy a car',icon:'🚗'},yacht:{label:'Buy a yacht',icon:'⛵'},holiday_home:{label:'Holiday home',icon:'🏖️'},
 wedding:{label:'Wedding',icon:'💍'},custom:{label:'Own goal',icon:'⭐'}};
export const LIFESTYLE_GOALS=['holiday','car','yacht','holiday_home','wedding','custom'];

export function validateGoal(input){
 if(!GOAL_TYPES[input?.type])throw Error('Choose a goal.');
 const target=num(input.target),saved=num(input.saved)??0,monthly=num(input.monthly)??0,year=num(input.targetYear);
 if(target==null||target<=0)throw Error('Enter the goal amount.');
 if(year==null||year<2000||year>2150||!Number.isInteger(year))throw Error('Enter the year to reach it.');
 if(saved<0||monthly<0)throw Error('Amounts cannot be negative.');
 return {id:input.id||id(),type:input.type,label:str(input.label,60)||GOAL_TYPES[input.type].label,target,targetYear:year,saved,monthly,...(input.childName?{childName:str(input.childName,60)}:{})};
}

// Where a goal stands: today's target grown by inflation to the target year, what the savings and monthly top-ups
// reach at the growth rate, and the monthly amount that closes the gap.
export function goalProgress(g,{year,inflationPercent=3,growthPercent=4}){
 const n=Math.max(0,g.targetYear-year),infl=inflationPercent/100,r=growthPercent/100,rm=Math.pow(1+r,1/12)-1,months=n*12;
 const future=g.target*Math.pow(1+infl,n),grown=g.saved*Math.pow(1+r,n),fromMonthly=months?(rm?g.monthly*((Math.pow(1+rm,months)-1)/rm):g.monthly*months):0;
 const projected=grown+fromMonthly,gap=Math.max(0,future-projected);
 const needMonthly=months?Math.max(0,(future-grown)*(rm?rm/(Math.pow(1+rm,months)-1):1/months)):Math.max(0,future-g.saved);
 return {years:n,future,projected,gap,percentNow:Math.min(100,g.saved/future*100),percentProjected:Math.min(100,projected/future*100),onTrack:gap<=0.5,needMonthly,extraMonthly:Math.max(0,needMonthly-g.monthly)};
}

const cashOf=person=>{const ledger=(person?.assetLedger||[]).filter(a=>a?.type==='Cash');if(ledger.length)return ledger.reduce((n,a)=>n+(num(a.currentValue)||0),0);return num(person?.lifeAnswers?.cashSavings)};

// Every client's goal list: retirement and the emergency fund are worked out from recorded facts; each child gets an
// education goal; home and lifestyle goals appear once set. Unset defaults come back as {unset:true} rows.
export function goalList(person,{year,children=[],need=null,inflationPercent=3,growthPercent=4}){
 const saved=Array.isArray(person?.goalPlans)?person.goalPlans.filter(g=>GOAL_TYPES[g?.type]):[];
 const rows=[];
 rows.push(need?{type:'retirement',label:'Retirement',icon:'🌅',auto:true,percentNow:Math.min(100,need.coveredPercent),onTrack:need.gap<=0,gap:need.gap,future:need.lumpSum,years:null}:{type:'retirement',label:'Retirement',icon:'🌅',unset:true,why:'Set the dream monthly income in Plan settings'});
 const emergency=saved.find(g=>g.type==='emergency'),expenses=person?.monthlyExpenses?.value,cash=cashOf(person);
 if(emergency)rows.push({...emergency,icon:'🛟',...goalProgress(emergency,{year,inflationPercent:0,growthPercent:0})});
 else if(expenses>0){const target=expenses*6;rows.push({type:'emergency',label:'Emergency fund',icon:'🛟',auto:true,target,saved:cash??0,future:target,percentNow:Math.min(100,(cash??0)/target*100),onTrack:(cash??0)>=target,gap:Math.max(0,target-(cash??0)),cashKnown:cash!=null,years:0})}
 else rows.push({type:'emergency',label:'Emergency fund',icon:'🛟',unset:true,why:'Ask their monthly expenses (target = 6 months)'});
 const edu=saved.filter(g=>g.type==='education');
 for(const g of edu)rows.push({...g,icon:'🎓',...goalProgress(g,{year,inflationPercent,growthPercent})});
 for(const c of children)if(!edu.some(g=>g.childName&&g.childName===c.name))rows.push({type:'education',label:`${c.name||'Child'}'s education`,childName:c.name,icon:'🎓',unset:true,why:c.age!=null?`University in about ${Math.max(0,19-c.age)} years`:'Set a target'});
 const home=saved.filter(g=>g.type==='home');
 for(const g of home)rows.push({...g,icon:'🏡',...goalProgress(g,{year,inflationPercent,growthPercent})});
 if(!home.length&&!person?.lifeAnswers?.homeGoal)rows.push({type:'home',label:'Home / renovation',icon:'🏡',unset:true,why:'Buying, upgrading or renovating soon?'});
 for(const g of saved.filter(g=>LIFESTYLE_GOALS.includes(g.type)))rows.push({...g,icon:GOAL_TYPES[g.type].icon,...goalProgress(g,{year,inflationPercent,growthPercent})});
 return rows;
}

// ---------- Questions ----------
const fact=v=>v&&['known','estimated','declined'].includes(v.state);
const ans=(p,k)=>p?.lifeAnswers?.[k];
const hasItem=(p,t)=>lifeItems(p).some(x=>x.type===t);
// Will, LPA, nomination and trust live in person.estate (the client page's Estate readiness); older answers saved in
// lifeAnswers before 17 Nov still count.
export const ESTATE_KEYS=['will','lpa','trust','nomination'];
const ESTATE_INPUT={kind:'select',options:[['complete','Done'],['in_progress','In progress'],['needs_discussion','Not yet']]};
const OLD_ESTATE={Yes:'complete','All done':'complete','Planning one':'in_progress',Some:'in_progress',No:'needs_discussion',None:'needs_discussion'};
export const estateStatus=(p,k)=>{const v=p?.estate?.[k];return v&&v!=='not_recorded'?v:OLD_ESTATE[p?.lifeAnswers?.[k]]||'not_recorded'};
const estateKnown=(p,k)=>estateStatus(p,k)!=='not_recorded';
const kidsKnown=p=>Number(p?.dependantCount)===0||!!p?.childBirthday;
// [key, adviser question, client wording, answered(person,ctx), input]
// input: {kind:'date'|'number'|'money'|'text'|'select'|'yesno'|'item'|'goal'|'edit', ...}
export const QUESTIONS=[
 ['birthday','Birthday?','Your date of birth',p=>!!(p.birthday||p.approxAge),{kind:'date'}],
 ['relationshipStatus','Married or single?','Your family situation',p=>!!p.relationshipStatus&&p.relationshipStatus!=='Not recorded',{kind:'select',options:['Single','Partnered','Married','Separated','Widowed']}],
 ['dependantCount','How many people depend on their income?','Who depends on you',p=>p.dependantCount!=null&&p.dependantCount!=='',{kind:'number'}],
 ['childBirthday','Children\'s ages (eldest child\'s birthday)?','Your children\'s ages',(p,c)=>kidsKnown(p)||c.children.length>0,{kind:'date'}],
 ['occupation','What do they work as?','Your work',p=>!!str(p.occupation),{kind:'text'}],
 ['annualIncome','Monthly income (gross)?','Your income',p=>fact(p.annualIncome),{kind:'money',hint:'per month'}],
 ['monthlyExpenses','Monthly expenses?','What you spend each month',p=>fact(p.monthlyExpenses),{kind:'money',hint:'per month'}],
 ['protectionBudget','Monthly budget for insurance?','Your budget for protection',p=>ans(p,'protectionBudget')!=null,{kind:'money',hint:'per month · guide 25% of gross'}],
 ['cashSavings','Cash set aside for emergencies?','Your emergency savings',p=>cashOf(p)!=null,{kind:'money'}],
 ['otherCover','Any policies with other insurers or agents?','Policies you hold elsewhere',p=>(p.policies||[]).some(x=>x.soldBy==='other')||fact(p.existingCover)||!!ans(p,'otherCover'),{kind:'yesno',yes:'Record them in Policies'}],
 ['health','Any medical conditions or hospital stays?','Your health history',p=>ans(p,'health')!=null,{kind:'text',none:'None'}],
 ['smokingStatus','Smoker?','Smoking',p=>!!p.smokingStatus,{kind:'select',options:[['non_smoker','Non-smoker'],['smoker','Smoker']]}],
 ['retirementAge','Age they want to retire?','When you want to retire',p=>p.retirementPlan?.retirementAge!=null&&p.retirementPlan.retirementAge!=='',{kind:'number'}],
 ['desiredIncome','Monthly income wanted in retirement (today\'s money)?','The retirement lifestyle you want',p=>num(p.retirementPlan?.desiredMonthlyIncome)!=null,{kind:'money',hint:'per month, today\'s S$'}],
 ['lifeExpectancy','How long do they think they\'ll live?','How long to plan for',p=>p.retirementPlan?.planningAge!=null&&p.retirementPlan.planningAge!=='',{kind:'number',hint:'default 90'}],
 ['cpf','CPF balances (OA / SA / RA)?','Your CPF balances',p=>fact(p.cpfSa)||fact(p.cpfRa)||fact(p.cpfOa),{kind:'edit'}],
 ['parentsSupport','Supporting parents each month?','Support for your parents',p=>ans(p,'parentsSupport')!=null,{kind:'money',none:'No'}],
 ['vehicle','Drive a car?','Your car',p=>hasItem(p,'vehicle')||!!ans(p,'vehicle'),{kind:'item',type:'vehicle'}],
 ['home','Own a home? HDB, condo or landed?','Your home',p=>hasItem(p,'home')||!!ans(p,'home'),{kind:'item',type:'home'}],
 ['pet','Any pets?','Your pets',p=>hasItem(p,'pet')||!!ans(p,'pet'),{kind:'item',type:'pet'}],
 ['helper','Employ a domestic helper?','Your helper',p=>hasItem(p,'helper')||!!ans(p,'helper'),{kind:'item',type:'helper'}],
 ['company','Own a business?','Your business',p=>hasItem(p,'company')||!!ans(p,'company'),{kind:'item',type:'company'}],
 ['travel','How often do they travel overseas?','Your travel',p=>!!ans(p,'travel')||(p.tags||[]).includes('traveller'),{kind:'select',options:['Rarely','1–2 times a year','3+ times a year']}],
 ['educationGoal','Plans for the children\'s education (local / overseas uni)?','Your children\'s education',(p,c)=>!(c.children.length||Number(p.dependantCount)>0)||(p.goalPlans||[]).some(g=>g.type==='education')||!!ans(p,'educationGoal'),{kind:'goal',type:'education'}],
 ['homeGoal','Buying, upgrading or renovating a home soon?','Home plans',p=>(p.goalPlans||[]).some(g=>g.type==='home')||!!ans(p,'homeGoal'),{kind:'goal',type:'home'}],
 ['lifestyleGoal','Big dreams: holiday, car, yacht, holiday home?','Your lifestyle dreams',p=>(p.goalPlans||[]).some(g=>LIFESTYLE_GOALS.includes(g.type))||!!ans(p,'lifestyleGoal'),{kind:'goal',type:'holiday'}],
 ['will','Have a will?','Your will',p=>estateKnown(p,'will'),ESTATE_INPUT],
 ['lpa','Made an LPA (Lasting Power of Attorney)?','Your LPA',p=>estateKnown(p,'lpa'),ESTATE_INPUT],
 ['nomination','CPF and insurance nominations done?','Your nominations',p=>estateKnown(p,'nomination'),ESTATE_INPUT],
 ['trust','Any trust set up (e.g. insurance trust nomination for the kids)?','A trust for your family',p=>estateKnown(p,'trust'),ESTATE_INPUT]];

export function unanswered(person,{children=[]}={}){
 if(person?.entityType==='company')return [];
 const ctx={children};
 return QUESTIONS.filter(([key,,,answered])=>person?.lifeAnswers?.[key]!=='na'&&!answered(person||{},ctx)).map(([key,ask,client,,input])=>({key,ask,client,input}));
}

// Turns one answer into a patch on the real field, so each fact still lives in one place.
export function applyAnswer(person,key,value){
 const q=QUESTIONS.find(x=>x[0]===key);if(!q)throw Error('Unknown question.');
 const input=q[4],v=typeof value==='string'?value.trim():value,answers={...(person.lifeAnswers||{})};
 const money=()=>{const n=num(v);if(n==null||n<0)throw Error('Enter an amount.');return n};
 const plan=()=>({...(person.retirementPlan||{})});
 if(v===''||v==null)throw Error('Enter an answer.');
 if(input.kind==='date'&&!iso(v))throw Error('Use DD/MM/YYYY.');
 switch(key){
  case 'birthday':case 'childBirthday':return {[key]:v};
  case 'relationshipStatus':case 'occupation':case 'smokingStatus':return {[key]:str(v)};
  case 'dependantCount':{const n=num(v);if(n==null||n<0||!Number.isInteger(n))throw Error('Enter a whole number.');return {dependantCount:n}}
  case 'annualIncome':return {annualIncome:{state:'known',value:money()*12}};
  case 'monthlyExpenses':return {monthlyExpenses:{state:'known',value:money()}};
  case 'retirementAge':{const n=num(v);if(n==null||n<30||n>100)throw Error('Enter an age between 30 and 100.');return {retirementPlan:{...plan(),retirementAge:n}}}
  case 'lifeExpectancy':{const n=num(v);if(n==null||n<50||n>120)throw Error('Enter an age between 50 and 120.');return {retirementPlan:{...plan(),planningAge:n}}}
  case 'desiredIncome':return {retirementPlan:{...plan(),desiredMonthlyIncome:money()}};
  case 'will':case 'lpa':case 'nomination':case 'trust':if(!ESTATE_INPUT.options.some(([o])=>o===v))throw Error('Choose an answer.');return {estate:{...(person.estate||{}),[key]:v}};
  case 'protectionBudget':case 'cashSavings':case 'parentsSupport':answers[key]=v==='none'?0:money();return {lifeAnswers:answers};
  default:answers[key]=str(v,400);return {lifeAnswers:answers};
 }
}

// Tags that follow from the rows, so the lifestyle cover map and the GI hub see them without a second tick.
export function itemTags(person){
 const out=new Set();
 for(const x of lifeItems(person)){
  if(x.type==='pet')out.add('pet_owner');if(x.type==='helper')out.add('helper');if(x.type==='home')out.add('homeowner');
  if(x.type==='vehicle')out.add(x.vehicleType==='Motorcycle'?'motorcyclist':'driver');if(x.type==='company')out.add('business');
 }
 return out;
}

import {premiumObligation,clientPremiumSummary} from './premium-obligations.mjs';
import {coverageEntries,validateCompositePolicy} from './composite-policy.mjs';
import {policyDeathBenefit,policyTpdBenefit,capEarlyCi,disabilityBenefits} from './benefit-rules.mjs';
import {inPlanning} from './policy-state.mjs';
export const ADVISORY_SETTINGS_ID='alfred-advisory-rules-v1';
export const DEFAULT_ADVISORY_RULES=Object.freeze({deathMultiplier:9,ciMultiplier:4,guidelinePercent:25,reviewPercent:50});

function bounded(value,min,max,label){
 const number=Number(value);
 if(!Number.isFinite(number)||number<min||number>max)throw Error(`${label} must be between ${min} and ${max}.`);
 return number;
}
export function validateAdvisoryRules(input){
 const rules={
  deathMultiplier:bounded(input.deathMultiplier,0,100,'Death multiplier'),
  ciMultiplier:bounded(input.ciMultiplier,0,100,'Critical illness multiplier'),
  guidelinePercent:bounded(input.guidelinePercent,0,100,'Advisory benchmark'),
  reviewPercent:bounded(input.reviewPercent,0,100,'Review threshold')
 };
 if(rules.reviewPercent<rules.guidelinePercent)throw Error('Review threshold must be at least the advisory benchmark.');
 return rules;
}
export const DEFAULT_MULTIPLIERS=Object.freeze({death:9,critical_illness:4,early_critical_illness:2});
const SETTINGS_KEY={death:'deathMultiplier',critical_illness:'ciMultiplier'};
const finite=value=>value!==''&&value!=null&&Number.isFinite(Number(value));
const savedSettings=records=>records.find(row=>row.id===ADVISORY_SETTINGS_ID&&row.kind==='form'&&row.category==='advisory_rules')?.rules||{};

// A per-client multiplier wins only when the adviser set it deliberately. Older records were
// stamped with 9/4/2 on every save and carry no flag, so an unflagged default is not an override.
function clientMultiplier(person,key){
 const value=person?.multipliers?.[key];
 if(finite(value)){
  const flagged=person.multiplierExplicit&&typeof person.multiplierExplicit==='object';
  if(flagged?person.multiplierExplicit[key]===true:Number(value)!==DEFAULT_MULTIPLIERS[key])return Number(value);
 }
 const legacy=SETTINGS_KEY[key]&&person?.advisoryRuleOverrides?.[SETTINGS_KEY[key]];
 return finite(legacy)?Number(legacy):null;
}
// Precedence: explicit per-client override → adviser Settings → default 9/4/2.
export function effectiveMultipliers(person,records=[]){
 const saved=savedSettings(records),out={source:{}};
 for(const key of Object.keys(DEFAULT_MULTIPLIERS)){
  const client=clientMultiplier(person,key),setting=SETTINGS_KEY[key]?saved[SETTINGS_KEY[key]]:undefined;
  const [value,source]=client!==null?[client,'client']:finite(setting)?[Number(setting),'settings']:[DEFAULT_MULTIPLIERS[key],'default'];
  out[key]=bounded(value,0,100,'Multiplier');out.source[key]=source;
 }
 return out;
}
// Apply multipliers submitted from a form. A value is explicit if it was already explicit or the
// adviser changed it from the Settings/default value it would otherwise inherit.
export function clientMultiplierPatch(person,records,submitted){
 const inherited=effectiveMultipliers({},records),current=effectiveMultipliers(person,records);
 const multipliers={...person?.multipliers},multiplierExplicit={},overrides={...person?.advisoryRuleOverrides};
 for(const key of Object.keys(DEFAULT_MULTIPLIERS)){
  const value=finite(submitted?.[key])?bounded(submitted[key],0,100,'Multiplier'):current[key];
  multipliers[key]=value;multiplierExplicit[key]=current.source[key]==='client'||value!==inherited[key];
  if(SETTINGS_KEY[key])delete overrides[SETTINGS_KEY[key]];
 }
 return {multipliers,multiplierExplicit,advisoryRuleOverrides:Object.keys(overrides).length?overrides:undefined};
}
export function advisoryRules(records=[],person=null){
 const saved=savedSettings(records),m=effectiveMultipliers(person,records);
 return validateAdvisoryRules({...DEFAULT_ADVISORY_RULES,...saved,...person?.advisoryRuleOverrides,deathMultiplier:m.death,ciMultiplier:m.critical_illness});
}
export function annualPremium(policy){
 return premiumObligation(policy).annualized;
}
export function advisorySnapshot(person,rules){
 const income=person.annualIncome?.value;
 const active=(person.policies||[]).filter(inPlanning);
 // Out-of-pocket (cash) premiums: the MediSave part of Shield and CareShield premiums is left out (medisave.mjs).
 const premiums=clientPremiumSummary(person.policies,undefined,person);
 const annualPremiumTotal=premiums.cashAnnualized??premiums.annualized;
 const covered=category=>{const rows=coverageEntries(active,category).filter(row=>row.amount!==''&&row.amount!=null);return rows.length?rows.reduce((sum,row)=>sum+Number(row.amount),0):null};
 const deathTarget=income==null?null:income*rules.deathMultiplier;
 const ciTarget=income==null?null:income*rules.ciMultiplier;
 const premiumPercent=income>0&&annualPremiumTotal!==null?annualPremiumTotal/income*100:null;
 // Death: contract formulas for GLA4/GWA4 (benefit-rules.mjs); recorded sum assured otherwise.
 const deathRows=[...coverageEntries(active,'death').map(row=>row.component==='base'?{...row,amount:policyDeathBenefit(row.policy).amount}:row),...active.filter(row=>row.productModel==='gwa4').map(policy=>({policy,component:'base',amount:policyDeathBenefit(policy).amount}))].filter(row=>row.amount!=null);
 const deathCover=deathRows.length?deathRows.reduce((sum,row)=>sum+Number(row.amount),0):null;
 const tpdRows=active.map(policy=>policyTpdBenefit(policy,person)).filter(row=>row.amount!=null);
 const eciRows=coverageEntries(active,'eci').filter(row=>row.amount!==''&&row.amount!=null),eci=eciRows.length?capEarlyCi(eciRows):null;
 const disability=disabilityBenefits(person.policies);
 return {deathTarget,ciTarget,deathCover,ciCover:covered('ci'),eciCover:eci?eci.amount:null,eciCapped:!!eci?.capped,tpdCover:tpdRows.length?tpdRows.reduce((sum,row)=>sum+row.amount,0):null,tpdShared:tpdRows.some(row=>row.shared),...disability,annualPremiumTotal,premiumPercent,premiums,
  deathShortfall:deathTarget==null||deathCover==null?null:Math.max(0,deathTarget-deathCover),
  ciShortfall:ciTarget==null||covered('ci')==null?null:Math.max(0,ciTarget-covered('ci')),
  guidance:premiumPercent==null?'income_needed':premiumPercent>rules.reviewPercent?'review_required':premiumPercent>rules.guidelinePercent?'above_guideline':'within_guideline'};
}
import {GENERAL_CATEGORIES} from './products.mjs';
// Personal protection and wealth first, then general insurance and group / business covers (products.mjs).
export const POLICY_CATEGORIES=['death','ci','eci','long_term_care','income_protection','hospital','accident','savings','investment',...GENERAL_CATEGORIES];
export const POLICY_STATUSES=['active','pending','lapsed','surrendered','ended'];
export const INSURERS=['Great Eastern','AIA','Prudential','Income / NTUC Income','Singlife','HSBC Life','Manulife','Tokio Marine','FWD','Etiqa','Allianz','China Taiping','Raffles Health Insurance','Liberty Insurance','MSIG','QBE','Chubb','Other / Overseas','Other'];
export const POLICY_DETAIL_FIELDS={
 death:[['deathBenefit','Death coverage (S$)','money'],['tpdBenefit','TPD coverage (S$)','money'],['coverageExpiry','Coverage expiry','date'],['riders','Riders','text'],['payoutStructure','Payout structure','text']],
 ci:[['ciBenefit','CI sum assured (S$)','money'],['benefitType','Standalone or accelerated','choice','Standalone','Accelerated','Rider'],['linkedType','Legacy linked type','choice','Standalone','Rider'],['coverageExpiry','Coverage expiry','date']],
 eci:[['eciBenefit','ECI sum assured (S$)','money'],['benefitType','Standalone or accelerated','choice','Standalone','Accelerated','Rider'],['linkedType','Legacy linked type','choice','Standalone','Rider'],['coverageExpiry','Coverage expiry','date']],
 long_term_care:[['monthlyBenefit','Monthly benefit (S$)','money'],['payoutDuration','Payout duration','text'],['adlEligibility','ADL eligibility','text'],['adl1','1 ADL benefit (S$)','money'],['adl2','2 ADL benefit (S$)','money'],['adl3','3 ADL benefit (S$)','money'],['waitingPeriod','Waiting period','text'],['payoutConditions','Payout conditions','text']],
 // Income protection (disability income): fields are recorded from each contract. No product's conditions
 // (waiting period, offset cap, benefit age) are assumed or applied; PayAssure's 2013 terms are not current rules.
 income_protection:[['monthlyBenefit','Monthly benefit insured (S$, policy schedule)','money'],['waitingPeriod','Waiting (pre-benefit) period, per contract','text'],['benefitEndAge','Benefits payable to age, per contract','text'],['disabilityDefinition','Disability definition','choice','Own occupation','Any occupation','ADL-based','Other'],['offsetRule','Offset or cap on combined benefits, per contract','text'],['deathBenefit','Death benefit, if any (S$; counted separately)','money'],['premiumGuaranteed','Premium guaranteed','choice','Yes','No'],['sourceEdition','Contract or PIP edition used','text']],
 // Hospital plans have no sum assured: cover is the hospital class and ward, so those come first.
 hospital:[['hospitalClass','Private or government','choice','Private','Government'],['wardType','Ward type','choice','Private','A','B1','B2','C'],['rider','Rider','choice','Yes','No'],['riderName','Rider name','text'],['dailyIncome','Hospital income per day warded (S$, if the plan pays one)','money'],['mshlPremium','MediShield Life portion of annual premium (S$, premium schedule)','money'],['riderPremium','Rider portion of annual premium (S$, cash only)','money'],['deductible','Deductible (S$)','money'],['coPayment','Co-payment (S$)','money'],['coInsurance','Co-insurance (%)','money'],['annualLimit','Annual limit (S$)','money'],['cashPremium','Cash premium component (S$)','money'],['medisavePremium','MediSave premium component (S$)','money'],['lastReviewDate','Last review date','date']],
 accident:[['medicalReimbursement','Medical reimbursement (S$)','money'],['tcmCover','TCM coverage (S$)','money'],['outpatientCover','Outpatient coverage (S$)','money'],['hospitalizationBenefit','Hospital cash (S$)','money'],['weeklyIncomeBenefit','Weekly income benefit (S$)','money'],['deathBenefit','Accidental death (S$)','money'],['disabilityBenefit','Disability benefit (S$)','money'],['motorcyclingBenefit','Motorcycle benefit','choice','Yes','No'],['motorcyclingDetails','Motorcycle benefit details','text']],
 savings:[['maturityDate','Maturity date (policy schedule)','date'],['maturityGuaranteed','Guaranteed maturity value (S$, policy schedule)','money'],['custodian','Company / platform','text'],['currentValue','Current value (S$)','money'],['costBasis','Cost / contributions (S$)','money'],['contributionFrequency','Legacy contribution frequency','choice','Monthly','Quarterly','Annual','Single'],['distributionDate','Legacy distribution date','date'],['distributionHandling','Legacy distribution handling','choice','Reinvest','Cash out'],['maturityDate','Maturity date','date'],['allocation','Investment allocation','text']],
 // General insurance and group covers (owner, 28 Oct 2026): the facts needed to service and renew them.
 travel:[['tripType','Trip type','choice','Single trip','Annual multi-trip'],['destination','Destination / region','text'],['travelFrom','Travel from','date'],['travelTo','Travel to','date'],['travellers','Travellers covered','text']],
 pet:[['petName','Pet name','text'],['species','Species','choice','Dog','Cat','Other'],['breed','Breed','text'],['petBirthday','Pet date of birth','date']],
 home:[['propertyType','Property type','choice','HDB','Condominium','Landed','Commercial'],['contentsSum','Contents sum insured (S$)','money'],['renovationSum','Renovation sum insured (S$)','money']],
 motor:[['vehicleNumber','Vehicle number','text'],['vehicleModel','Make and model','text'],['ncd','No-claim discount (%)','money'],['coverType','Cover','choice','Comprehensive','Third party, fire & theft','Third party']],
 maid:[['helperName','Helper name','text'],['permitExpiry','Work permit expiry','date'],['securityBond','Security bond guarantee','choice','Yes','No']],
 business:[['premises','Premises','text'],['propertySum','Property sum insured (S$)','money'],['businessInterruption','Business interruption cover (S$)','money']],
 wica:[['employeesCovered','Employees covered','money'],['annualWages','Annual wages declared (S$)','money'],['occupations','Occupations covered','text']],
 liability:[['limitOfLiability','Limit of liability (S$)','money'],['premises','Premises / activities','text']],
 group_life:[['employeesCovered','Employees covered','money'],['basisOfCover','Basis of cover (e.g. 24× monthly salary or flat S$)','text']],
 group_health:[['employeesCovered','Employees covered','money'],['planTiers','Plan tiers / ward class','text'],['dependantsCovered','Dependants covered','choice','Yes','No']],
 group_accident:[['employeesCovered','Employees covered','money'],['basisOfCover','Basis of cover','text']],
 other_general:[['coverDetails','What is covered','text']],
 investment:[['custodian','Company / platform','text'],['currentValue','Current value (S$)','money'],['valueDate','Value as at (statement date)','date'],['costBasis','Cost / contributions (S$)','money'],['contributionFrequency','Legacy contribution frequency','choice','Monthly','Quarterly','Annual','Single'],['distributionDate','Legacy distribution date','date'],['distributionHandling','Legacy distribution handling','choice','Reinvest','Cash out'],['maturityDate','Maturity date','date'],['allocation','Investment allocation','text']]
};
export function validatePolicy(policy,person,rules){
 if(!POLICY_CATEGORIES.includes(policy.category))throw Error('Choose a valid policy category.');
 if(!String(policy.productName||'').trim())throw Error('Enter a product or policy name.');
 if(!INSURERS.includes(policy.insurer))throw Error('Choose an insurer.');
 if(['Other','Other / Overseas'].includes(policy.insurer)&&!String(policy.otherInsurer||'').trim())throw Error('Name the other insurer.');
 if(!POLICY_STATUSES.includes(policy.status))throw Error('Choose a valid policy status.');
 if(!['regular','limited','single'].includes(policy.premiumType))throw Error('Choose a premium type.');
 if(policy.premiumType!=='single'&&!['monthly','bimonthly','quarterly','half_yearly','annual'].includes(policy.premiumFrequency))throw Error('Choose a premium frequency.');
 for(const key of ['premiumAmount','sumAssured'])if(policy[key]!==''&&policy[key]!=null&&(!Number.isFinite(Number(policy[key]))||Number(policy[key])<0))throw Error(`${key} must be nonnegative.`);
 const normalized={...policy,premiumAmount:policy.premiumAmount===''||policy.premiumAmount==null?null:Number(policy.premiumAmount),sumAssured:policy.sumAssured===''||policy.sumAssured==null?null:Number(policy.sumAssured)};
 if(policy.premiumType==='limited'&&!policy.paymentEndDate&&!policy.paymentTermYears&&!policy.remainingInstallments)throw Error('Limited-pay policies need a payment end date, term or remaining installments.');
 if(policy.premiumType==='limited'&&policy.paymentTermYears&&(!Number.isFinite(Number(policy.paymentTermYears))||Number(policy.paymentTermYears)<=0))throw Error('Payment term must be positive.');
 if(policy.premiumType==='limited'&&policy.remainingInstallments&&(!Number.isInteger(Number(policy.remainingInstallments))||Number(policy.remainingInstallments)<0))throw Error('Remaining installments must be a whole number.');
 if(normalized.premiumAmount!==null)premiumObligation(normalized);
 const permitted=POLICY_DETAIL_FIELDS[policy.category],details={};
 for(const [key,,type,...choices] of permitted){
  const value=policy.detailFacts?.[key];
  if(value===''||value==null)continue;
  if(type==='money'){
   if(!Number.isFinite(Number(value))||Number(value)<0)throw Error(`${key} must be nonnegative.`);
   details[key]=Number(value);
  }else if(type==='choice'){
   if(!choices.includes(value))throw Error(`Choose a valid ${key}.`);
   details[key]=value;
  }else if(type==='date'){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error(`Choose a valid ${key} date.`);
   details[key]=value;
  }else details[key]=String(value).trim().slice(0,500);
 }
 normalized.detailFacts=details;
 const policies=[...(person.policies||[]).filter(row=>row.id!==policy.id),normalized];
 const picture=advisorySnapshot({...person,policies},rules);
 if(policy.acceptHighLoad&&picture.guidance==='review_required'&&!String(normalized.adviserRationale||'').trim())throw Error('Record a private client-specific rationale before accepting a premium load above the review threshold.');
 return validateCompositePolicy(normalized);
}

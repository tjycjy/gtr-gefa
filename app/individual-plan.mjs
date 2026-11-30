import {financialSnapshot} from './planning.mjs';
import {advisoryRules,advisorySnapshot} from './advisory-rules.mjs';
import {retirementProjection} from './retirement-plan.mjs';
import {householdFor} from './household.mjs';
import {dashboardMetrics} from './financial-dashboard.mjs';

const recorded=value=>value&&['known','estimated'].includes(value.state)&&Number.isFinite(Number(value.value))?Number(value.value):null;

// Freeze only this person's planning position. Household records remain separate;
// the shared plan is linked by ID and must be reviewed independently.
export function createIndividualPositionPlan({person,records=[],now=new Date().toISOString(),id=crypto.randomUUID()}){
 if(!person?.id||!['client','lead'].includes(person.kind))throw Error('Choose a saved client or prospect.');
 const financial=financialSnapshot(person);
 if(['annualIncome','monthlyExpenses','assets','liabilities'].every(key=>financial[key]===null))throw Error('Record a financial fact before saving an individual plan.');
 const cover=advisorySnapshot(person,advisoryRules(records,person));
 const dashboard=dashboardMetrics(person,records);
 // An invalid stored retirement plan must not block the whole snapshot; record it as unavailable.
 let retirement=null,retirementError=null;
 if(person.retirementPlan){try{retirement=retirementProjection(person.retirementPlan)}catch(error){retirementError=String(error.message||error).slice(0,200)}}
 const household=householdFor(person.id,records);
 const linkedHouseholdPlan=household?records.filter(row=>row.kind==='plan'&&row.tool==='household-position'&&row.inputs?.householdId===household.id).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0]:null;
 const result={financial,protection:{deathTarget:cover.deathTarget,deathCover:cover.deathCover??recorded(person.existingCover),deathShortfall:dashboard.cover.death.shortfall,ciTarget:cover.ciTarget,ciCover:cover.ciCover??recorded(person.ciCover),ciShortfall:dashboard.cover.criticalIllness.shortfall,eciCover:cover.eciCover??recorded(person.eciCover),eciShortfall:dashboard.cover.earlyCriticalIllness.shortfall,tpdTarget:dashboard.cover.tpd.required??cover.deathTarget,tpdCover:dashboard.coverFacts.tpd?.value??null,tpdShortfall:dashboard.cover.tpd.shortfall,tpdBasis:'TPD target follows the death multiplier (adviser assumption).',longTermCareMonthly:dashboard.coverFacts.longTermCareMonthly?.value??null,accidentWeeklyTemporary:dashboard.coverFacts.accidentWeeklyTemporary?.value??null,disabilityIncomeNeed:'Not assessed: no income-replacement target is assumed. Accident weekly cash is temporary and is not counted as income replacement.',multipliers:{death:dashboard.multipliers.death,criticalIllness:dashboard.multipliers.critical_illness,earlyCriticalIllness:dashboard.multipliers.early_critical_illness,source:{...dashboard.multipliers.source}}},cpf:{oa:recorded(person.cpfOa),sa:recorded(person.cpfSa),ma:recorded(person.cpfMa),ra:recorded(person.cpfRa)},retirement:retirement?{retirementAge:retirement.retirementAge,planningAge:retirement.planningAge,projectedAssets:retirement.projectedAssets,illustrativeShortfall:retirement.illustrativeShortfall,caveat:retirement.caveat}:retirementError?{unavailable:`Saved retirement assumptions are incomplete or invalid: ${retirementError}`}:null,goals:String(person.goals||'').slice(0,1000),householdId:household?.id||null,householdPlanId:linkedHouseholdPlan?.id||null,qualification:'Recorded facts and illustrative targets only. Missing cover remains unknown. Household ownership may differ from individual summary facts; review both records before advice.'};
 return {id,kind:'plan',schemaVersion:1,clientId:person.id,tool:'individual-position',inputs:{personId:person.id,householdId:result.householdId,householdPlanId:result.householdPlanId},result:structuredClone(result),mode:'recorded_snapshot',label:`${person.name} · individual position · ${now.slice(0,10)}`,createdAt:now,updatedAt:now,adviserReviewRequired:true};
}

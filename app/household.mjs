import {financialSnapshot} from './planning.mjs';
import {isValidIso} from './dates.mjs';
import {retirementProjection} from './retirement-plan.mjs';
import {dashboardMetrics} from './financial-dashboard.mjs';

// Roles describe each member relative to the household's reference person ('self'). Added roles are
// additive: existing households (self/spouse/partner/child/parent/dependant/other) stay valid.
export const HOUSEHOLD_ROLES=['self','spouse','partner','child','parent','sibling','grandparent','grandchild','guardian','ward','dependant','other'];
export const ROLE_LABELS={self:'Reference person',spouse:'Spouse',partner:'Partner',child:'Child',parent:'Parent',sibling:'Sibling',grandparent:'Grandparent',grandchild:'Grandchild',guardian:'Guardian',ward:'Ward (under guardianship)',dependant:'Dependant',other:'Other'};
const RECIPROCAL={spouse:'spouse',partner:'partner',child:'parent',parent:'child',sibling:'sibling',grandparent:'grandchild',grandchild:'grandparent',guardian:'ward',ward:'guardian',dependant:'supporter',other:'other'};
const DEPENDANT_ROLES=['child','dependant','ward','grandchild'];
const GEN={grandparent:-2,parent:-1,guardian:-1,self:0,spouse:0,partner:0,sibling:0,other:0,dependant:1,child:1,ward:1,grandchild:2};
export const HOUSEHOLD_ITEM_TYPES=['asset','liability','expense'];
const personRecord=row=>['client','lead'].includes(row.kind)||(row.kind==='form'&&row.category==='household_person');
const round=value=>Math.round((value+Number.EPSILON)*100)/100;
const moneyValue=value=>value===null||value===undefined?null:Number(value);
const sumKnown=values=>values.every(value=>value!==null&&Number.isFinite(value))?values.reduce((sum,value)=>sum+value,0):null;

export function validateHouseholdPerson(input){
 const name=String(input.name||'').trim();
 if(!name||name.length>120)throw Error('Enter a dependant name of 1–120 characters.');
 return {id:input.id||crypto.randomUUID(),kind:'form',category:'household_person',schemaVersion:1,name,createdAt:input.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
}

function allocations(rows,ids,label,required){
 if(!Array.isArray(rows)||(!rows.length&&required))throw Error(`${label} allocation is required.`);
 const seen=new Set(),result=[];
 for(const row of rows){const personId=String(row.personId||''),percent=Number(row.percent);
  if(!ids.has(personId)||seen.has(personId)||!Number.isFinite(percent)||percent<=0||percent>100)throw Error(`${label} allocation needs distinct household people and percentages above 0.`);
  seen.add(personId);result.push({personId,percent});
 }
 if(result.length&&Math.abs(result.reduce((sum,row)=>sum+row.percent,0)-100)>0.001)throw Error(`${label} percentages must total 100%.`);
 return result;
}

export function validateHouseholdItem(input,memberIds){
 const ids=new Set(memberIds),id=String(input.id||crypto.randomUUID()),type=String(input.type||''),name=String(input.name||'').trim(),amount=Number(input.amount);
 if(!HOUSEHOLD_ITEM_TYPES.includes(type)||!name||name.length>120||!Number.isFinite(amount)||amount<0||!id)throw Error('Enter a valid item type, name and nonnegative amount.');
 const owners=type==='expense'?[]:allocations(input.owners,ids,'Ownership',true);
 const payers=type==='expense'?allocations(input.payers,ids,'Payment',true):allocations(input.payers||[],ids,'Payment',false);
 return {id,type,name,amount:round(amount),owners,payers};
}

export function validateHousehold(input,people=[]){
 const name=String(input.name||'').trim();
 if(!name||name.length>120)throw Error('Enter a household name of 1–120 characters.');
 const members=(input.members||[]).map(row=>{const role=String(row.role||''),annualSupportNeed=row.annualSupportNeed==null||row.annualSupportNeed===''?null:Number(row.annualSupportNeed),supportYears=row.supportYears==null||row.supportYears===''?null:Number(row.supportYears);if(annualSupportNeed!==null&&(!Number.isFinite(annualSupportNeed)||annualSupportNeed<0)||supportYears!==null&&(!Number.isInteger(supportYears)||supportYears<0||supportYears>100))throw Error('Dependant support needs and years must be valid nonnegative values.');const status=row.status==='former'?'former':'current',since=String(row.since||''),until=String(row.until||'');if(since&&!isValidIso(since)||until&&!isValidIso(until))throw Error('Relationship dates must be valid dates.');if(since&&until&&until<since)throw Error('A relationship cannot end before it starts.');if(role==='self'&&status==='former')throw Error('The reference person is always current.');
  return {personId:String(row.personId||''),role,...(role==='other'&&String(row.roleLabel||'').trim()?{roleLabel:String(row.roleLabel).trim().slice(0,60)}:{}),...(role==='other'&&[-2,-1,1,2].includes(Number(row.gen))?{gen:Number(row.gen)}:{}),...(status==='former'?{status}:{}),...(since?{since}:{}),...(until?{until}:{}),financialDependant:Boolean(row.financialDependant??DEPENDANT_ROLES.includes(role)),annualSupportNeed,supportYears}});
 if(members.length<2)throw Error('A household needs at least two distinct people.');
 if(members.some(row=>!row.personId))throw Error('Choose a saved person for every row.');
 if(new Set(members.map(row=>row.personId)).size!==members.length)throw Error('A person can appear only once in a household (this also prevents linking someone to themselves).');
 const ids=new Set(people.filter(personRecord).map(row=>row.id));
 if(members.some(row=>!ids.has(row.personId)||!HOUSEHOLD_ROLES.includes(row.role)))throw Error('Choose saved people and valid relationships.');
 if(members.filter(row=>row.role==='self').length!==1)throw Error('Choose exactly one reference person.');
 const memberIds=members.map(row=>row.personId),items=(input.items||[]).map(row=>validateHouseholdItem(row,memberIds));
 if(new Set(items.map(row=>row.id)).size!==items.length)throw Error('Each household item needs a distinct canonical ID.');
 const basis={...input.basis};
 for(const type of HOUSEHOLD_ITEM_TYPES){if(!['legacy','itemized'].includes(basis[type]))basis[type]=items.some(row=>row.type===type)?'itemized':'legacy'}
 for(const item of items)if(basis[item.type]!=='itemized')throw Error(`Set ${item.type} to itemized before recording canonical items.`);
 return {id:input.id||crypto.randomUUID(),kind:'form',category:'household',schemaVersion:2,name,members,items,basis,goals:String(input.goals||'').trim().slice(0,1000),createdAt:input.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
}

export function householdFor(personId,records){return records.find(row=>row.kind==='form'&&row.category==='household'&&row.members?.some(member=>member.personId===personId))||null}

export function householdSnapshot(household,records){
 const byId=new Map(records.filter(personRecord).map(row=>[row.id,row]));
 const members=household.members.filter(m=>m.status!=='former').map(({personId,role})=>{const person=byId.get(personId);if(!person)throw Error('A household member record is missing.');return {personId,role,name:person.name,kind:person.kind,financial:financialSnapshot(person),assetLedger:person.assetLedger||[]}});
 const contributors=members.filter(row=>!DEPENDANT_ROLES.includes(row.role)&&row.kind!=='form');
 const income=sumKnown(contributors.map(row=>moneyValue(row.financial.annualIncome)));
 const itemized=type=>household.basis?.[type]==='itemized';
 const items=household.items||[];
 const itemTotal=type=>round(items.filter(row=>row.type===type).reduce((sum,row)=>sum+row.amount,0));
 const expenses=itemized('expense')?itemTotal('expense'):sumKnown(contributors.map(row=>moneyValue(row.financial.monthlyExpenses)));
 const assets=[];const seen=new Set();const duplicateIds=[];
 for(const member of members){for(const item of member.assetLedger){if(!item.id)continue;if(seen.has(item.id)){duplicateIds.push(item.id);continue}seen.add(item.id);assets.push({id:item.id,personId:member.personId,value:moneyValue(item.currentValue)})}}
 // Summary asset facts may overlap the detailed ledger. Use one source per person, never both.
 const assetValues=members.filter(row=>row.kind!=='form').map(row=>row.assetLedger.length?sumKnown(assets.filter(item=>item.personId===row.personId).map(item=>item.value)):moneyValue(row.financial.assets));
 const liabilities=itemized('liability')?itemTotal('liability'):sumKnown(members.filter(row=>row.kind!=='form').map(row=>moneyValue(row.financial.liabilities)));
 const totalAssets=itemized('asset')?itemTotal('asset'):sumKnown(assetValues);
 const monthlySurplus=income===null||expenses===null?null:income/12-expenses;
 const attributed=members.map(member=>{const assets=itemized('asset')?round(items.filter(row=>row.type==='asset').reduce((sum,item)=>sum+item.amount*(item.owners.find(row=>row.personId===member.personId)?.percent||0)/100,0)):null,liabilities=itemized('liability')?round(items.filter(row=>row.type==='liability').reduce((sum,item)=>sum+item.amount*(item.owners.find(row=>row.personId===member.personId)?.percent||0)/100,0)):null,monthlyPayments=itemized('expense')?round(items.filter(row=>row.type==='expense').reduce((sum,item)=>sum+item.amount*(item.payers.find(row=>row.personId===member.personId)?.percent||0)/100,0)):null;return {personId:member.personId,name:member.name,assets,liabilities,netWorth:assets===null||liabilities===null?null:round(assets-liabilities),monthlyPayments}});
 const protection=contributors.map(member=>{const person=byId.get(member.personId);try{const view=dashboardMetrics(person,records);return {personId:member.personId,name:member.name,deathTarget:view.cover.death.required,deathCover:view.coverFacts.death?.value??null,deathShortfall:view.cover.death.shortfall,ciTarget:view.cover.criticalIllness.required,ciCover:view.coverFacts.criticalIllness?.value??null,ciShortfall:view.cover.criticalIllness.shortfall,eciTarget:view.cover.earlyCriticalIllness.required,eciCover:view.coverFacts.earlyCriticalIllness?.value??null,eciShortfall:view.cover.earlyCriticalIllness.shortfall,tpdCover:view.coverFacts.tpd?.value??null,tpdShortfall:view.cover.tpd.shortfall,longTermCareMonthly:view.coverFacts.longTermCareMonthly?.value??null,accidentWeeklyTemporary:view.coverFacts.accidentWeeklyTemporary?.value??null}}catch{return {personId:member.personId,name:member.name,deathTarget:null,deathCover:null,deathShortfall:null,ciTarget:null,ciCover:null,ciShortfall:null,eciTarget:null,eciCover:null,eciShortfall:null,tpdCover:null,tpdShortfall:null,longTermCareMonthly:null,accidentWeeklyTemporary:null}}});
 const retirement=contributors.map(member=>{const plan=byId.get(member.personId)?.retirementPlan;let result=null;if(plan)try{const view=retirementProjection(plan);result={retirementAge:view.retirementAge,planningAge:view.planningAge,illustrativeShortfall:round(view.illustrativeShortfall),projectedAssets:round(view.projectedAssets)}}catch{}return {personId:member.personId,name:member.name,result}});
 const dependants=household.members.filter(row=>row.status!=='former'&&(row.financialDependant??DEPENDANT_ROLES.includes(row.role))),dependantFundingNeed=dependants.length&&dependants.every(row=>row.annualSupportNeed!==null&&row.annualSupportNeed!==undefined&&row.supportYears!==null&&row.supportYears!==undefined)?round(dependants.reduce((sum,row)=>sum+row.annualSupportNeed*row.supportYears,0)):null;
 return {householdId:household.id,members:members.map(({personId,role,name,kind})=>({personId,role,name,kind})),annualIncome:income,monthlyExpenses:expenses,monthlySurplus:monthlySurplus===null?null:round(monthlySurplus),assets:totalAssets,liabilities,netWorth:totalAssets===null||liabilities===null?null:round(totalAssets-liabilities),attributed,protection,householdDeathTarget:sumKnown(protection.map(row=>row.deathTarget)),householdDeathCover:sumKnown(protection.map(row=>row.deathCover)),householdDeathShortfall:sumKnown(protection.map(row=>row.deathShortfall)),householdCiShortfall:sumKnown(protection.map(row=>row.ciShortfall)),householdEciShortfall:sumKnown(protection.map(row=>row.eciShortfall)),householdTpdShortfall:sumKnown(protection.map(row=>row.tpdShortfall)),retirement,retirementShortfall:sumKnown(retirement.map(row=>row.result?.illustrativeShortfall??null)),dependantFundingNeed,goals:household.goals||'',duplicateAssetIds:itemized('asset')?[]:[...new Set(duplicateIds)],qualification:'Only recorded values are included. Children and dependants are excluded from income. Itemized categories count each canonical holding once; individual attribution follows ownership percentages, while expenses follow payment percentages. A category marked itemized excludes its legacy summary, so every holding in that category must be entered. Protection targets and retirement outcomes are illustrations, not advice. Missing values remain unknown.'};
}

export function createHouseholdPositionPlan({household,snapshot,clientId,now=new Date().toISOString(),id=crypto.randomUUID()}){
 if(!household?.id||!clientId||!household.members?.some(member=>member.personId===clientId))throw Error('Select a household member to own this plan snapshot.');
 if(['annualIncome','monthlyExpenses','assets','liabilities'].every(key=>snapshot?.[key]===null||snapshot?.[key]===undefined))throw Error('Record at least one financial fact before saving a household plan.');
 return {id,kind:'plan',schemaVersion:1,clientId,tool:'household-position',inputs:{householdId:household.id,memberIds:snapshot.members.map(row=>row.personId)},result:structuredClone(snapshot),mode:'recorded_snapshot',label:`${household.name} · household position · ${now.slice(0,10)}`,createdAt:now,updatedAt:now,adviserReviewRequired:true};
}

const roleName=member=>member.role==='other'&&member.roleLabel?member.roleLabel:ROLE_LABELS[member.role]||member.role;
// How `to` relates to `from`, derived from both members' roles towards the reference person. Nothing is
// stored, so a link can never be one-sided, duplicated or circular.
export function relationBetween(household,fromId,toId){
 const from=household.members.find(m=>m.personId===fromId),to=household.members.find(m=>m.personId===toId);
 if(!from||!to||from===to)return null;
 // A former link is "former" only for the direct relationship to the reference person; an ended
 // marriage does not end, say, parenthood, so indirect links get a neutral label.
 if(to.status==='former'||from.status==='former'){if(from.role!=='self'&&to.role!=='self')return 'Related through a former relationship';const base=relationBetween({members:household.members.map(m=>({...m,status:undefined}))},fromId,toId);return base?`Former ${base.charAt(0).toLowerCase()}${base.slice(1)}`:null}
 if(from.role==='self')return roleName(to);
 if(to.role==='self')return from.role==='other'?(from.roleLabel?`Related (${from.roleLabel})`:'Other'):cap(RECIPROCAL[from.role]||'other');
 const pair=[from.role,to.role].join('>');
 const derived={'spouse>child':'Child','partner>child':'Child','child>spouse':'Parent','child>partner':'Parent','child>child':'Sibling','sibling>sibling':'Sibling','parent>parent':'Wife / Husband (or co-parent)','child>parent':'Grandparent','parent>child':'Grandchild','grandchild>child':'Parent or relative','child>grandchild':'Child or relative','spouse>parent':'Parent-in-law','parent>spouse':'Child-in-law','sibling>parent':'Parent','parent>sibling':'Child','sibling>child':'Niece / nephew','child>sibling':'Aunt / uncle'}[pair];
 return derived||'Family member';
}
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
// Family view for one viewer: every member with their relationship to the viewer, a generation for the
// tree, and the combined snapshot. Assets are counted once (householdSnapshot de-duplicates them).
export function familyView(household,records,viewerId){
 const snapshot=householdSnapshot(household,records),viewer=household.members.find(m=>m.personId===viewerId);
 if(!viewer)throw Error('This person is not in the household.');
 const base=GEN[viewer.role]??0,byId=new Map(records.map(r=>[r.id,r]));
 const members=household.members.map(m=>{const person=byId.get(m.personId),protection=snapshot.protection.find(p=>p.personId===m.personId)||null;
  return {personId:m.personId,name:person?.name||'Missing record',kind:person?.kind||'missing',role:m.role,roleLabel:roleName(m),relation:m.personId===viewerId?'You are viewing':relationBetween(household,viewerId,m.personId),status:m.status||'current',since:m.since||'',until:m.until||'',generation:(m.role==='other'&&m.gen!=null?m.gen:GEN[m.role]??0)-base,financialDependant:Boolean(m.financialDependant),goals:String(person?.goals||'').trim(),annualIncome:person&&person.kind!=='form'?financialSnapshot(person).annualIncome:null,protection}});
 return {household:{id:household.id,name:household.name,goals:household.goals||''},viewerId,members,snapshot,generations:[...new Set(members.map(m=>m.generation))].sort((a,b)=>a-b)};
}

// Joining families (owner, 5 Nov 2026: "why cannot add more family member?"): real families overlap (you are in your own
// family and in your father's), so a family that shares someone with an existing one is merged into it, each new person's
// relationship re-worked from the shared person. composeRole(a,b): Y is X's a, Z is Y's b → what Z is to X.
const IN_LAW={spouse:1,partner:1};
export function composeRole(a,b){
 if(a==='self')return {role:b};if(b==='self')return {role:a};
 const other=(roleLabel,gen=0)=>({role:'other',roleLabel,...(gen?{gen}:{})});
 const key=a+'>'+b,table={
  'parent>child':{role:'sibling'},'child>parent':{role:'spouse'},'sibling>sibling':{role:'sibling'},'sibling>parent':{role:'parent'},
  'parent>parent':{role:'grandparent'},'child>child':{role:'grandchild'},'spouse>child':{role:'child'},'partner>child':{role:'child'},
  'parent>spouse':{role:'parent'},'parent>partner':{role:'parent'},'grandparent>child':other('Aunt / Uncle or parent',-1),'parent>sibling':other('Aunt / Uncle',-1),
  'sibling>child':other('Niece / Nephew',1),'child>spouse':other('Son / Daughter-in-law',1),'child>partner':other('Son / Daughter-in-law',1),
  'spouse>parent':other('Parent-in-law',-1),'partner>parent':other('Parent-in-law',-1),'spouse>sibling':other('Brother / Sister-in-law'),
  'sibling>spouse':other('Brother / Sister-in-law'),'grandchild>parent':{role:'child'},'child>grandchild':other('Great-grandchild',2),'grandparent>grandchild':other('Cousin or sibling'),
  'spouse>spouse':other('Relative')};
 return table[key]||(IN_LAW[a]&&IN_LAW[b]?{role:'self'}:other('Relative',Math.max(-2,Math.min(2,(GEN[a]??0)+(GEN[b]??0)))));
}
const inverse=r=>r.role==='self'?r:r.role==='other'?{role:'other',roleLabel:'Relative',...(r.gen?{gen:-r.gen}:{})}:{role:RECIPROCAL[r.role]||'other'};
const chain=(x,y)=>x.role==='self'?y:y.role==='self'?x:x.role==='other'||y.role==='other'?{role:'other',roleLabel:'Relative',gen:Math.max(-2,Math.min(2,(x.role==='other'?x.gen||0:GEN[x.role]??0)+(y.role==='other'?y.gen||0:GEN[y.role]??0)))}:composeRole(x.role,y.role);
const asRel=m=>({role:m.role,...(m.roleLabel?{roleLabel:m.roleLabel}:{}),...(m.gen?{gen:m.gen}:{})});
// target: the saved family; members: the rows being saved (roles relative to their own 'self'); shared: a personId in both.
// Each new person's role in target = target self → shared person → new family's self → that person.
export function joinFamily(target,members,shared){
 const inTarget=target.members.find(m=>m.personId===shared),inNew=members.find(m=>m.personId===shared);
 if(!inTarget||!inNew)throw Error('The two families do not share this person.');
 const toNewSelf=chain(asRel(inTarget),inverse(asRel(inNew))),out=[...target.members];
 for(const m of members){
  if(out.some(x=>x.personId===m.personId))continue;
  const r=chain(toNewSelf,m.role==='self'?{role:'self'}:asRel(m));
  if(r.role==='self')continue;
  const {role,roleLabel,gen}=r,row={...m,role};delete row.roleLabel;delete row.gen;
  if(role==='other'){if(roleLabel)row.roleLabel=roleLabel;if(gen)row.gen=gen}
  if(m.role==='self')row.financialDependant=false;
  out.push(row);
 }
 return out;
}

// Non-blocking checks shown to the adviser after saving; complex and historical arrangements stay valid.
export function householdWarnings(household){
 const current=household.members.filter(m=>['spouse','partner'].includes(m.role)&&m.status!=='former');
 return current.length>1?[`${current.length} current spouses or partners are recorded. If one relationship has ended, mark it Former with an end date.`]:[];
}

// Archive, contract status and deletion are different things:
// - Contract status (active, lapsed, surrendered, terminated…) is what happened to the policy; history stays in planning records.
// - Archive hides a correct record from active work (an inactive relationship, a policy no longer relevant); restore is one click.
// - Delete is for a record entered by mistake. It goes to Recently deleted (recoverable, contents intact) and is excluded
//   everywhere. Only "Erase permanently" removes the contents, leaving a minimal tombstone so sync cannot resurrect it.
// Nothing here writes; callers save the returned records through the vault.
const reasonText=reason=>{const text=String(reason||'').trim();if(!text)throw Error('Give a reason for deleting this record.');return text.slice(0,200)};
const PEOPLE=['lead','client'];
export const isDeletedRecord=row=>Boolean(row?.deletedAt||row?.erased);
export const activeRecords=records=>(records||[]).filter(row=>!isDeletedRecord(row));
export const deletedPeople=records=>(records||[]).filter(row=>PEOPLE.includes(row.kind)&&row.deletedAt&&!row.erased);

// ── Policies (stored inside the person record) ──
// Delete moves the policy out of `policies` into `deletedPolicies`, so every existing calculation ignores it.
export function deletePolicy(person,policyId,reason,at=new Date().toISOString()){
 const why=reasonText(reason),policy=(person.policies||[]).find(row=>row.id===policyId);
 if(!policy)throw Error('Policy not found on this record.');
 return {...person,policies:person.policies.filter(row=>row.id!==policyId),deletedPolicies:[...(person.deletedPolicies||[]),{...policy,deletedAt:at,deleteReason:why}],
  policyAudit:[...(person.policyAudit||[]),{at,policyId,action:'delete',reason:why,fromStatus:policy.status,toStatus:policy.status}]};
}
export function restoreDeletedPolicy(person,policyId,at=new Date().toISOString()){
 const policy=(person.deletedPolicies||[]).find(row=>row.id===policyId);
 if(!policy)throw Error('Deleted policy not found.');
 const {deletedAt,deleteReason,...rest}=policy;
 return {...person,policies:[...(person.policies||[]),{...rest,restoredAt:at}],deletedPolicies:person.deletedPolicies.filter(row=>row.id!==policyId),
  policyAudit:[...(person.policyAudit||[]),{at,policyId,action:'restore_deleted',fromStatus:policy.status,toStatus:policy.status}]};
}
// Erase keeps only what the audit trail legitimately needs: the policy ID, when, and the reason. No policy contents.
export function erasePolicy(person,policyId,at=new Date().toISOString()){
 if(!(person.deletedPolicies||[]).some(row=>row.id===policyId))throw Error('Only a deleted policy can be erased permanently.');
 return {...person,deletedPolicies:person.deletedPolicies.filter(row=>row.id!==policyId),policyAudit:[...(person.policyAudit||[]),{at,policyId,action:'erase'}]};
}

// ── People ──
// Records that belong to this person alone. Policies on other people that merely name this person, and other
// people's own records, are never changed.
export function deletionImpact(person,records){
 const own=row=>row.clientId===person.id&&!isDeletedRecord(row);
 const by=kind=>(records||[]).filter(row=>row.kind===kind&&own(row));
 const households=(records||[]).filter(row=>row.kind==='form'&&row.category==='household'&&!isDeletedRecord(row)&&row.members?.some(m=>m.personId===person.id));
 const named=(records||[]).filter(row=>PEOPLE.includes(row.kind)&&row.id!==person.id&&!isDeletedRecord(row)&&(row.policies||[]).some(p=>[p.insuredPerson,p.payer,p.policyholder].includes(person.name))).map(row=>row.name);
 return {meetings:by('meeting'),tasks:by('task'),production:by('production'),plans:by('plan'),households,namedOnOtherPeoplesPolicies:named};
}
// Returns every record to save. A household where the person is the reference person, or which would be left with
// fewer than two people, is deleted with them; otherwise only their membership is removed (and kept for restore).
export function deletePerson(person,records,reason,at=new Date().toISOString()){
 const why=reasonText(reason);
 if(!PEOPLE.includes(person?.kind))throw Error('Only a relationship record can be deleted here.');
 const impact=deletionImpact(person,records),cascade=[],writes=[];
 for(const row of [...impact.meetings,...impact.tasks,...impact.production,...impact.plans]){
  // A deleted meeting is marked cancelled in the generic calendar; restore puts the status back.
  const extra=row.kind==='meeting'?{statusBeforeDelete:row.status||'Planned',status:'Cancelled'}:{};
  writes.push({...row,...extra,deletedAt:at,deletedWithPerson:person.id});cascade.push({id:row.id,kind:row.kind,action:'deleted'});
 }
 for(const household of impact.households){
  const member=household.members.find(m=>m.personId===person.id),rest=household.members.filter(m=>m.personId!==person.id);
  if(member.role==='self'||rest.length<2){writes.push({...household,deletedAt:at,deletedWithPerson:person.id});cascade.push({id:household.id,kind:'form',action:'deleted'})}
  else{writes.push({...household,members:rest,removedMembers:[...(household.removedMembers||[]),{...member,removedAt:at,removedWithPerson:person.id}],updatedAt:at});cascade.push({id:household.id,kind:'form',action:'member_removed'})}
 }
 writes.unshift({...person,deletedAt:at,deleteReason:why,deletion:{at,reason:why,cascade}});
 return writes;
}
export function restorePerson(person,records,at=new Date().toISOString()){
 if(!person?.deletedAt||person.erased)throw Error('This record is not in Recently deleted.');
 const {deletedAt,deleteReason,deletion,...rest}=person,writes=[{...rest,restoredAt:at,deletionHistory:[...(person.deletionHistory||[]),{deletedAt,reason:deleteReason,restoredAt:at}]}];
 const byId=new Map((records||[]).map(row=>[row.id,row]));
 for(const item of deletion?.cascade||[]){
  const row=byId.get(item.id);if(!row||row.erased)continue;
  if(item.action==='deleted'&&row.deletedWithPerson===person.id){const {deletedAt:_,deletedWithPerson,statusBeforeDelete,...clean}=row;writes.push({...clean,...(row.kind==='meeting'?{status:statusBeforeDelete||'Planned'}:{})})}
  if(item.action==='member_removed'){const member=(row.removedMembers||[]).find(m=>m.removedWithPerson===person.id);if(!member||row.members.some(m=>m.personId===person.id))continue;const {removedAt,removedWithPerson,...m}=member;writes.push({...row,members:[...row.members,m],removedMembers:row.removedMembers.filter(x=>x!==member),updatedAt:at})}
 }
 return writes;
}
// Tombstones keep only identity, kind and dates. A meeting keeps its generic time/status fields, so erasing it does
// not emit a new operational event.
function tombstone(row,at){
 const base={id:row.id,kind:row.kind,erased:true,deletedAt:row.deletedAt||at,erasedAt:at};
 if(row.kind==='meeting')for(const key of ['startsAt','durationMinutes','status','category','locationCategory','operationalVersion'])if(row[key]!==undefined)base[key]=row[key];
 if(row.kind==='form')base.category=row.category;
 return base;
}
export function erasePerson(person,records,at=new Date().toISOString()){
 if(!person?.deletedAt||person.erased)throw Error('Delete the record first; only a record in Recently deleted can be erased.');
 const byId=new Map((records||[]).map(row=>[row.id,row])),writes=[tombstone(person,at)];
 for(const item of person.deletion?.cascade||[]){
  const row=byId.get(item.id);if(!row||row.erased)continue;
  if(item.action==='deleted'&&row.deletedWithPerson===person.id)writes.push(tombstone(row,at));
  if(item.action==='member_removed')writes.push({...row,removedMembers:(row.removedMembers||[]).filter(m=>m.removedWithPerson!==person.id),updatedAt:at});
 }
 return writes;
}

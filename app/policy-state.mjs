// Policy status (active / lapsed / ended …, from the contract) is separate from archive state (the
// adviser hiding a record from planning). A policy counts in planning only when active and not archived.
export const isArchived=policy=>Boolean(policy?.archivedAt);
export const inPlanning=policy=>policy?.status==='active'&&!isArchived(policy);
// Archive never changes the contractual status.
export function archivePolicy(policy,at=new Date().toISOString(),reason=''){return {...policy,archivedAt:at,...(reason?{archiveReason:String(reason).slice(0,200)}:{})}}
// Restore clears the archive flag. Records archived by the earlier convention (status forced to 'ended'
// with statusBeforeArchive) get their original status back.
export function restorePolicy(policy,at=new Date().toISOString()){
 const {archivedAt,archiveReason,...rest}=policy;
 const legacy=policy.status==='ended'&&policy.statusBeforeArchive&&policy.statusBeforeArchive!=='ended';
 return {...rest,...(legacy?{status:policy.statusBeforeArchive}:{}),restoredAt:at};
}

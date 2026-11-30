// Adviser-only statement facts. These never change a case forecast or imply cash received.
export const GE_RECONCILIATION_PREFIX='alfred-ge-reconciliation-v1:';
const fields=['fyc','fyp','eligibleCases','lifeProduction','ahProduction','singlePremiumProduction','regularPremiumProduction','adjustments','paidCommission'];
const nonnegative=new Set(fields.filter(field=>field!=='adjustments'));
export function validateGeReconciliation(input){
 const period=String(input.period||'');
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw Error('Reporting period must be a valid month.');
 const sourceDate=String(input.sourceDate||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(sourceDate)||Number.isNaN(Date.parse(sourceDate)))throw Error('Statement source date is required.');
 const source=String(input.source||'').trim();
 if(!source)throw Error('Identify the GE statement source.');
 const result={period,sourceDate,source};
 for(const field of fields){
  const raw=input[field];
  if(raw===''||raw==null){result[field]=null;continue}
  const value=Number(raw);
  if(!Number.isFinite(value)||(nonnegative.has(field)&&value<0)||(field==='eligibleCases'&&!Number.isInteger(value)))throw Error(`${field} needs a valid amount.`);
  result[field]=value;
 }
 return result;
}
export function geReconciliationSnapshot(records,year){
 const rows=(records||[]).filter(row=>row.kind==='form'&&row.category==='ge_reconciliation'&&String(row.period||'').startsWith(year)).sort((a,b)=>a.period.localeCompare(b.period));
 const sum=field=>rows.reduce((total,row)=>total+Number(row[field]||0),0);
 return {rows,year,totals:Object.fromEntries(fields.map(field=>[field,sum(field)]))};
}
export function geReconciliationChange(previous,input,reason,at=new Date().toISOString()){
 const values=validateGeReconciliation(input);
 const changed=previous&&fields.concat(['source','sourceDate']).some(field=>previous[field]!==values[field]);
 if(changed&&!String(reason||'').trim())throw Error('Give a reason for correcting official figures.');
 const audit=changed?[...(previous.audit||[]),{at,reason:String(reason).trim(),before:Object.fromEntries(fields.concat(['source','sourceDate']).map(field=>[field,previous[field]??null]))}]:previous?.audit||[];
 return {...previous,...values,id:GE_RECONCILIATION_PREFIX+values.period,kind:'form',category:'ge_reconciliation',title:'Private GE statement reconciliation',audit};
}

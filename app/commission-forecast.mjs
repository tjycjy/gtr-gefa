// Reference scenario only. Official recognition and adviser payout require statements.
export function referenceCommissionForecast(row){
 const fyp=row.fyp===''||row.fyp==null?null:Number(row.fyp);
 const rate=row.referenceRatePercent===''||row.referenceRatePercent==null?null:Number(row.referenceRatePercent);
 if(fyp!==null&&(!Number.isFinite(fyp)||fyp<0))throw Error('FYP must be nonnegative.');
 if(rate!==null&&(!Number.isFinite(rate)||rate<0||rate>100))throw Error('Reference rate must be 0–100%.');
 if(fyp===null||rate===null)return {status:'unavailable',fyp,rate,amount:null};
 return {status:'reference_scenario',fyp,rate,amount:Math.round(fyp*rate)/100};
}

export function renewalReferenceForecast(row){
 const term=Number(row.paymentTermYears),rate=Number(row.renewalRatePercent),fyp=Number(row.fyp);
 if(row.renewalRatePercent===''||row.renewalRatePercent==null||row.paymentTermYears===''||row.paymentTermYears==null||row.fyp===''||row.fyp==null)return {status:'unavailable',years:[]};
 if(!Number.isInteger(term)||term<2||term>100||!Number.isFinite(rate)||rate<0||rate>100||!Number.isFinite(fyp)||fyp<0)throw Error('Renewal scenario needs a valid term, FYP and adviser-entered rate.');
 if(!['ISSUED','ACTIVE'].includes(row.caseStatus))return {status:'not_closed',years:[]};
 const years=Array.from({length:term-1},(_,index)=>({commissionYear:index+2,amount:Math.round(fyp*rate)/100}));
 return {status:'reference_scenario',rate,years,total:years.reduce((total,item)=>total+item.amount,0)};
}

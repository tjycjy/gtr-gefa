export const ASSET_TYPES=['Insurance savings','Unit trust / iFAST','Stock','Bond','ETF','Crypto','Property','Gold','Silver','Cash','CPF','Other'];
export const ASSET_SOURCES=['Unverified','Client reported','Statement checked'];
const CURRENCIES=['SGD','USD','EUR','GBP','AUD','MYR','HKD','JPY','Other'];
export function validateDistribution(input){
 const amount=number(input.grossAmount,'Gross distribution');
 if(amount===null)throw Error('Enter the gross distribution amount.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.paymentDate||'')||Number.isNaN(Date.parse(`${input.paymentDate}T00:00:00Z`)))throw Error('Enter a valid payment date.');
 if(!CURRENCIES.includes(input.currency))throw Error('Choose a supported currency.');
 if(!['Cash','Reinvested'].includes(input.handling))throw Error('Choose cash or reinvested.');
 if(!['Confirmed','Projected'].includes(input.status))throw Error('Mark this distribution confirmed or projected.');
 if(!['One-off','Monthly','Quarterly','Half-yearly','Annual'].includes(input.frequency))throw Error('Choose a distribution frequency.');
 return {id:input.id||crypto.randomUUID(),grossAmount:amount,paymentDate:input.paymentDate,currency:input.currency,handling:input.handling,status:input.status,frequency:input.frequency,source:String(input.source||'').trim().slice(0,160)};
}
const number=(value,label)=>{
 if(value===''||value==null)return null;
 const parsed=Number(value);
 if(!Number.isFinite(parsed)||parsed<0)throw Error(`${label} must be a nonnegative amount.`);
 return parsed;
};
export function validateAsset(input){
 if(!ASSET_TYPES.includes(input.type))throw Error('Choose an asset type.');
 if(!String(input.name||'').trim())throw Error('Enter an asset name.');
 if(!ASSET_SOURCES.includes(input.sourceStatus))throw Error('Choose a source status.');
 if(!['None','Monthly','Quarterly','Annual','One-off'].includes(input.contributionFrequency))throw Error('Choose a contribution frequency.');
 if(!['Not set','Reinvest','Cash out'].includes(input.distributionHandling))throw Error('Choose how distributions are handled.');
 for(const key of ['asOf','distributionDate'])if(input[key]&&!/^\d{4}-\d{2}-\d{2}$/.test(input[key]))throw Error(`Enter a valid ${key} date.`);
 const currentValue=number(input.currentValue,'Current value');
 const costBasis=number(input.costBasis,'Cost basis');
 const contributionAmount=number(input.contributionAmount,'Contribution amount');
 const lastDistribution=number(input.lastDistribution,'Last distribution');
 if(currentValue!==null&&!input.asOf)throw Error('Date the current valuation.');
 return {id:input.id||crypto.randomUUID(),type:input.type,name:String(input.name).trim().slice(0,140),custodian:String(input.custodian||'').trim().slice(0,140),currentValue,costBasis,contributionAmount,contributionFrequency:input.contributionFrequency,distributionDate:input.distributionDate||'',distributionHandling:input.distributionHandling,lastDistribution,distributions:(input.distributions||[]).map(validateDistribution),asOf:input.asOf||'',sourceStatus:input.sourceStatus,notes:String(input.notes||'').trim().slice(0,1200)};
}
export function assetSnapshot(assets=[]){
 const valued=assets.filter(row=>row.currentValue!=null),costed=assets.filter(row=>row.costBasis!=null);
 const paired=assets.filter(row=>row.currentValue!=null&&row.costBasis!=null);
 const byType=Object.fromEntries(ASSET_TYPES.map(type=>[type,valued.filter(row=>row.type===type).reduce((sum,row)=>sum+row.currentValue,0)]));
 const distributions=assets.flatMap(row=>(row.distributions||[]).map(item=>validateDistribution(item)));
 const confirmedCashSgd=distributions.filter(row=>row.status==='Confirmed'&&row.handling==='Cash'&&row.currency==='SGD').reduce((sum,row)=>sum+row.grossAmount,0);
 return {count:assets.length,valuedCount:valued.length,totalValue:valued.length?valued.reduce((sum,row)=>sum+row.currentValue,0):null,totalCost:costed.length?costed.reduce((sum,row)=>sum+row.costBasis,0):null,pairedGain:paired.length?paired.reduce((sum,row)=>sum+row.currentValue-row.costBasis,0):null,pairedCount:paired.length,byType,distributionCount:distributions.length,confirmedCashSgd};
}

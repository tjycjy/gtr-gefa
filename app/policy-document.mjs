// Drop a policy document, get the policy filled in (owner request, 16 Nov 2026). Reads Great Eastern policy schedules
// ("THE SCHEDULE": policy no, type of plan, sum assured, premium and frequency, commencement / expiry dates, supplementary
// benefits) on this device with pdf.js; nothing is uploaded. Built on GE's specimen contracts; the adviser checks before saving.
import {GE_PRODUCTS} from './products.mjs';

const FREQ={YEARLY:'annual',ANNUALLY:'annual',ANNUAL:'annual','HALF-YEARLY':'half_yearly','HALF YEARLY':'half_yearly',QUARTERLY:'quarterly',MONTHLY:'monthly'};
const money=s=>Number(String(s).replace(/[^\d.]/g,''));
const isoDate=dmy=>{const m=String(dmy).match(/(\d{2})\/(\d{2})\/(\d{4})/);return m?`${m[3]}-${m[2]}-${m[1]}`:''};
const titleCase=s=>s.toLowerCase().replace(/(\d)([a-z])\b/g,(m,d,l)=>d+l.toUpperCase()).replace(/\b([a-z])/g,c=>c.toUpperCase()).replace(/\bGreat\b/g,'GREAT').replace(/\b(Ii|Iii|Iv)\b/g,x=>x.toUpperCase()).replace(/\b(Tpd|Ci|Usd|Sgd|Sp)\b/g,x=>x.toUpperCase());

// Rows of cells, top to bottom. Fragments closer than ~1.5 pt are one word ("$ 2,208 .90" -> "$2,208.90"); each cell keeps its x.
export function pdfCells(pages){
 const out=[];
 for(const items of pages){const rows=[];
  for(const item of items){if(!String(item.str||'').trim())continue;const y=item.transform[5];let row=rows.find(r=>Math.abs(r.y-y)<=Math.max(3,(item.height||0)*0.6));if(!row)rows.push(row={y,items:[]});row.items.push(item)}
  for(const row of rows.sort((a,b)=>b.y-a.y)){const cells=[];
   for(const it of row.items.sort((a,b)=>a.transform[4]-b.transform[4])){const x=it.transform[4],w=it.width||0,last=cells.at(-1);
    if(last&&x-(last.x+last.w)<1.5)last.s+=it.str,last.w=x+w-last.x;else cells.push({s:it.str,x,w});}
   out.push(cells.map(c=>({...c,s:c.s.replace(/\s+/g,' ').trim()})).filter(c=>c.s));}
 }
 return out;
}
export const pdfRows=pages=>pdfCells(pages).map(r=>r.map(c=>c.s));
// A value printed under a label in a column table: the cell in the next rows whose centre is nearest the label's.
function underLabel(cells,label,re,span=3){
 for(let i=0;i<cells.length;i++){const lab=cells[i].find(c=>c.s.toUpperCase().includes(label));if(!lab)continue;const cx=lab.x+lab.w/2;
  const inline=lab.s.toUpperCase().split(label)[1]?.match(re);if(inline)return inline[1]||inline[0];
  for(const row of cells.slice(i+1,i+1+span)){const hit=row.filter(c=>re.test(c.s)).sort((a,b)=>Math.abs(a.x+a.w/2-cx)-Math.abs(b.x+b.w/2-cx))[0];if(hit&&Math.abs(hit.x+hit.w/2-cx)<160){const all=[...hit.s.matchAll(new RegExp(re.source.replace(/^\^|\$$/g,''),'g'))];const m=all.at(-1)||hit.s.match(re);return m[1]||m[0]}}}
 return '';
}
// The catalogue product a schedule's plan line names ("50 YEARS GREAT TERM 2" -> GREAT Term 2), longest match first.
export function catalogueName(plan){
 const p=' '+String(plan).toUpperCase().replace(/[^A-Z0-9 ]+/g,' ').replace(/\s+/g,' ')+' ';
 const hit=GE_PRODUCTS.map(p=>p.name).filter(n=>p.includes(' '+n.toUpperCase().replace(/[^A-Z0-9 ]+/g,' ').replace(/\s+/g,' ')+' ')).sort((a,b)=>b.length-a.length)[0];
 return hit||titleCase(String(plan).replace(/^\s*\d+\s*(YEARS?|YRS?)\s*/i,'').replace(/\(.*?\)/g,'').trim());
}

export function parsePolicySchedule(cellsOrRows){
 const cells=cellsOrRows.map(r=>r.map(c=>typeof c==='string'?{s:c,x:0,w:0}:c)),rows=cells.map(r=>r.map(c=>c.s));
 const lines=rows.map(r=>r.join('  ')),text=lines.join('\n'),U=text.toUpperCase();
 const start=U.indexOf('THE SCHEDULE'),body=start>=0?text.slice(start):text,B=body.toUpperCase();
 const after=(label,re,span=6)=>{const i=lines.findIndex((l,k)=>k>=(start>=0?lines.findIndex(x=>/THE SCHEDULE/i.test(x)):0)&&l.toUpperCase().includes(label));if(i<0)return '';for(const l of lines.slice(i,i+span)){const m=l.replace(new RegExp('.*'+label.replace(/[.*+?^${}()|[\]\\&]/g,'\\$&'),'i'),'').match(re)||l.match(re);if(m)return m[1]||m[0]}return ''};
 const policyNo=(B.match(/POLICY NO\.?:?\s*([0-9]{6,12}-?[0-9A-Z]?)/)||U.match(/POLICY NUMBER\s*([0-9]{6,12}-?[0-9A-Z]?)/)||[])[1]||'';
 const planLine=after('TYPE OF PLAN',/^(?!TYPE OF PLAN)(?!THIS IS A)([A-Z0-9][A-Z0-9 ():&\-+'.]{3,})$/i,4)||(U.match(/YOUR PLAN NAME\s+(.+)/)||[])[1]||'';
 const termFromPlan=Number((planLine.match(/^\s*(\d{1,2})\s*(?:YEARS?|YRS?)\b/i)||[])[1])||null;
 const pay=B.match(/\$\s?([\d,]+\.\d{2})\s+PAYABLE\s+(HALF-YEARLY|HALF YEARLY|YEARLY|ANNUALLY|QUARTERLY|MONTHLY|SINGLE)?[^\n]*?(?:FOR\s+(\d{1,2})\s+YEARS)?/i);
 const single=/SINGLE PREMIUM/i.test(B)&&!/PAYABLE\s+(YEARLY|HALF|QUARTERLY|MONTHLY)/i.test(B);
 const D=/(\d{2}\/\d{2}\/\d{4})/,AMT=/^\$?\s?([\d,]{3,}(?:\.\d{2})?)$/;
 const sum=underLabel(cells,'BASIC SUM ASSURED',AMT)||underLabel(cells,'SUM ASSURED',AMT)||after('BASIC SUM ASSURED',/\$\s?([\d,]{3,}(?:\.\d{2})?)/,4);
 const commencement=isoDate(underLabel(cells,'DATE OF COMMENCEMENT',D)||after('DATE OF COMMENCEMENT',D,8));
 const expiry=isoDate(underLabel(cells,'DATE OF EXPIRY',D)||after('DATE OF EXPIRY',D,8)),issued=isoDate(underLabel(cells,'DATE OF ISSUE',D)||after('DATE OF ISSUE',D,4));
 const holderLine=(()=>{const i=lines.findIndex(l=>/POLICYHOLDER/i.test(l)&&/LIFE ASSURED|:/.test(l));if(i<0)return '';for(const l of lines.slice(i+1,i+6)){const c=l.replace(/\b[STFGM]\d{7}[A-Z]\b/g,'').trim();if(/^(MR|MRS|MS|MDM|MISS|DR)\.?\s+[A-Z]/i.test(c)||/^[A-Z][A-Z '\-]{3,}$/.test(c)&&!/PLAN|SCHEDULE|ASSURED|POLICY|BENEFIT|DETAILS|NRIC|PASSPORT/.test(c))return c}return ''})();
 const holder=holderLine.replace(/^(MR|MRS|MS|MDM|MISS|DR)\.?\s+/i,'').trim();
 const currency=/US DOLLAR|USD/.test(B)?'USD':'SGD';
 // Supplementary benefits: a table (name | premium term | expiry | amount | premium | annexure). A row with an expiry date or an
 // annexure ref starts a rider; following rows with only a name cell continue its name.
 const head=cells.findIndex(r=>r.some(c=>/^SUPPLEMENTARY BENEFITS/i.test(c.s))&&r.some(c=>/PREMIUM|EXPIRY|AMOUNT/i.test(c.s)));
 const riderRows=[];
 if(head>=0){const hdr=cells[head],colX=re=>{const c=hdr.find(x=>re.test(x.s));return c?c.x+c.w/2:null},amtX=colX(/AMOUNT/i),premX=colX(/^PREMIUM$/i)??colX(/PREMIUM/i);
  for(const row of cells.slice(head+1,head+40)){const line=row.map(c=>c.s).join(' ');if(/SPECIAL PROVISIONS|ENDORSEMENT|^THE GREAT EASTERN/i.test(line))break;
   const nameCell=row[0],nums=row.slice(1),isRider=nums.some(c=>/\d{2}\/\d{2}\/\d{4}|^T\d{3,5}$/.test(c.s));
   if(isRider){const near=x=>x==null?null:nums.filter(c=>/^\$?[\d,]+(\.\d{2})?$/.test(c.s)).sort((a,b)=>Math.abs(a.x+a.w/2-x)-Math.abs(b.x+b.w/2-x))[0];
    const a=near(amtX),pr=near(premX);riderRows.push({name:nameCell.s,sumAssured:a&&a!==pr?money(a.s):null,premium:pr?money(pr.s):null})}
   else if(riderRows.length&&row.length===1&&!/\d/.test(nameCell.s.replace(/\(.*?\)/g,''))&&nameCell.x<200)riderRows.at(-1).name+=' '+nameCell.s;
   else if(riderRows.length&&row.length===1&&/^\(/.test(nameCell.s))riderRows.at(-1).name+=' '+nameCell.s;}
  riderRows.forEach(r=>{r.name=titleCase(r.name.replace(/^\d+\s*YEARS?\s*/i,'').replace(/\s+/g,' ').trim())});}
 const result={policyReference:policyNo,plan:planLine.trim(),productName:planLine?catalogueName(planLine):'',insurer:/GREAT EASTERN GENERAL/i.test(U)?'Great Eastern General':'Great Eastern',
  holderName:holder,sumAssured:sum?money(sum):null,currency,premiumAmount:pay?money(pay[1]):((B.match(/SINGLE PREMIUM[^\n$]{0,60}\$\s?([\d,]+\.\d{2})/)||[])[1]?money(B.match(/SINGLE PREMIUM[^\n$]{0,60}\$\s?([\d,]+\.\d{2})/)[1]):null),premiumFrequency:single?'single':pay?.[2]?FREQ[pay[2].toUpperCase()]||null:null,
  paymentTermYears:Number(pay?.[3])||Number((B.match(/PAYABLE[^\n]{0,90}?FOR\s+(\d{1,2})\s+YEARS/i)||[])[1])||termFromPlan,startDate:commencement||issued,issueDate:issued,coverageExpiry:expiry,riders:riderRows};
   if(/^9{4}/.test(result.coverageExpiry)||Number(result.coverageExpiry.slice(0,4))>2200)result.coverageExpiry='';
 result.found=['policyReference','productName','sumAssured','premiumAmount','startDate'].filter(k=>result[k]).length;
 return result;
}
// The policy fields G.T.R.'s policy form uses, ready for the adviser to check.
export function policyFromSchedule(s){
 return {productName:s.productName,insurer:s.insurer,policyReference:s.policyReference,sumAssured:s.sumAssured??'',premiumAmount:s.premiumAmount??'',
  premiumFrequency:s.premiumFrequency&&s.premiumFrequency!=='single'?s.premiumFrequency:'annual',premiumType:s.premiumFrequency==='single'?'single':s.paymentTermYears?'limited':'regular',
  paymentTermYears:s.paymentTermYears||'',startDate:s.startDate,firstPaymentDate:s.startDate,soldBy:'me',detailFacts:{...(s.coverageExpiry?{coverageExpiry:s.coverageExpiry}:{}),...(s.issueDate?{issueDate:s.issueDate}:{})},
  notes:s.riders.length?'Riders on the schedule: '+s.riders.map(r=>`${r.name}${r.sumAssured?` S$${r.sumAssured.toLocaleString('en-SG')}`:''}${r.premium?` (premium S$${r.premium.toFixed(2)})`:''}`).join('; '):''};
}
export async function readPolicyPdf(file,pdfjs){
 const pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
 const pages=[];for(let n=1;n<=Math.min(pdf.numPages,12);n++)pages.push((await (await pdf.getPage(n)).getTextContent()).items);
 return parsePolicySchedule(pdfCells(pages));
}

// GE "Representative's Detailed Commission Statement" PDF import (owner rules, 27 Oct 2026). Adviser only.
// Commission = life + accident & hospital riders + standalone A&H. Recruitment start-up support (Miscellaneous
// Taxable) is a bonus, not commission. Fees (Miscellaneous Items) are excluded and listed on their own.
// FYC follows the GE app's Field Force Evaluation: first-year regular-premium commission only; single-premium
// commission is added for the International Dragon Award figure. Identical paired lines are kept: monthly plans
// collect the first two months together. Nothing is saved unless every section matches GE's printed totals.
import {GE_RECONCILIATION_PREFIX,geReconciliationChange} from './ge-reconciliation.mjs';

const MONTHS=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const cents=value=>Math.round(value*100)/100;
const amount=text=>{const s=String(text).trim().replace(/,/g,''),neg=/^\(.*\)$/.test(s)||s.startsWith('-');return Number(s.replace(/[()\-]/g,''))*(neg?-1:1)};
const AMOUNT=/^\(?-?[\d,]+\.\d{2}\)?$/;
const isoDate=dmy=>{const [d,m,y]=dmy.split('/');return `20${y}-${m}-${d}`};
const longDate=text=>{const m=/^(\d{2})-([A-Z]{3})-(\d{2})$/.exec(text.trim());return m&&MONTHS.includes(m[2])?`20${m[3]}-${String(MONTHS.indexOf(m[2])+1).padStart(2,'0')}-${m[1]}`:null};
const periodOf=text=>{const m=/\b([A-Z]{3})-(\d{4})\b/.exec(text);return m&&MONTHS.includes(m[1])?`${m[2]}-${String(MONTHS.indexOf(m[1])+1).padStart(2,'0')}`:null};

// GELAC 2027 Achievers Credits factor table (notice 010/26/DAE/EVENTS): credits = FYC × factor.
export const GELAC_FACTORS=Object.freeze({sp_universal_life:0.5,sp_non_ilp:1,sp_ilp:1,regular_non_ilp:1.5,regular_ilp:1.75,ah:2.25});
// Plan codes whose product type is known. Unknown regular life plans count as non-ILP (1.5×), unknown single premium as 1×.
export const PLAN_TYPES=Object.freeze({'10040-FA':{name:'GREAT Life Advantage 4',type:'regular_ilp'},'10162-FS':{name:'GREAT Invest Advantage (single premium)',type:'sp_ilp'}});
export function gelacType(line){
 if(line.section!=='life')return 'ah';
 const known=PLAN_TYPES[line.plan]?.type;
 if(line.single)return known?.startsWith('sp_')?known:'sp_non_ilp';
 return known&&!known.startsWith('sp_')?known:'regular_non_ilp';
}

const SUMMARY={'Brought forward':'broughtForward','Life Commission':'life','Accident & Hospital Rider Commission':'rider','Standalone Accident & Health Commission':'ah','Miscellaneous Items':'fees','Miscellaneous Taxable':'bonus','Total':'total'};
const BOILERPLATE=/Great Eastern Financial Advisers Private Limited|Pickering Street|Tel \(65\)|Co\. Reg No|greateasternfa\.com|Wholly owned by/;
const SECTIONS={'Life Commission':'life','Accident & Hospital Rider Commission':'rider','Standalone Accident & Health':'ah','Miscellaneous Items':'fees','Miscellaneous Taxable':'bonus'};

// rows: each printed row as an array of text cells, in reading order (see pdfRows).
export function parseGeStatement(rows){
 const cells=rows.map(row=>row.map(c=>String(c).replace(/\s+/g,' ').trim()).filter(Boolean)).filter(row=>row.length);
 const title=cells.find(row=>/DETAILED COMMISSION STATEMENT/.test(row.join(' ')));
 if(!title)throw Error('This is not a GE Representative\'s Detailed Commission Statement.');
 const period=periodOf(title.join(' '));
 if(!period)throw Error('Could not find the statement month.');
 const summary={},subtotals={},otherSummary=[],lines=[],fees=[],bonuses=[],payments=new Map(),unread=[];
 let inDetail=false,section=null,label='',balance=null,lastMisc=null;
 for(const row of cells){
  const text=row.join(' | '),first=row[0],last=row[row.length-1];
  if(/^STATEMENT FOR PERIOD ENDED/.test(first)){inDetail=true;section=null;continue}
  const pay=/^Amount Payable On (\d{2}-[A-Z]{3}-\d{2})/.exec(first);
  if(pay&&AMOUNT.test(last)){payments.set(longDate(pay[1]),amount(last));continue}
  if(/^Balance for period ended/.test(first)&&AMOUNT.test(last)){balance=amount(last);continue}
  if(!inDetail){
   if(row.length>=2&&AMOUNT.test(last)&&(row[1]==='SGD'||row.length===3)){
    const key=Object.entries(SUMMARY).find(([name])=>first===name||first.startsWith(name+' from')||(name==='Brought forward'&&first.startsWith(name)))?.[1];
    if(key&&!(key in summary))summary[key]=amount(last);
    else if(amount(last)!==0)otherSummary.push({name:key?`${first} (adjustment)`:first,amount:amount(last)});
   }
   continue;
  }
  if(SECTIONS[first]&&row.length===1){section=SECTIONS[first];label='';lastMisc=null;continue}
  if(/^(Brought forward|LESS : Retained|Name|Address|IAC No|IAC NO|Transaction types|Date|Commission$|New Business$|Renewal$|Page \d|REPRESENTATIVE|MB\d)/.test(first)||/Page \d+ of \d+/.test(text)||BOILERPLATE.test(text)||(row.length===1&&AMOUNT.test(first)))continue;
  if(first==='Net total'&&AMOUNT.test(row[1])){if(section)subtotals[section]=cents((subtotals[section]||0)+amount(row[1]));lastMisc=null;continue}
  if(section==='life'||section==='rider'||section==='ah'){
   const m=/(?:^|\| )(\d{2}\/\d{2}\/\d{2}) \| (?:(\d{2}\/\d{2}\/\d{2}) )?\|? ?(?:[A-Z]{3}-\d{4} \| )?(\d{10}) \| (\S+) \| (\(?-?[\d,]+\.\d{2}\)?) \| (-?[\d.]+) \| (\(?-?[\d,]+\.\d{2}\)?)/.exec(text.replace(/(\d{2}\/\d{2}\/\d{2}) (\d{2}\/\d{2}\/\d{2})/,'$1 | $2'));
   if(m){
    const lead=text.slice(0,m.index).replace(/\|/g,' ').trim();
    if(lead)label=lead;
    lines.push({section,label,single:/single premium/i.test(label),firstYear:!/renewal/i.test(label),txDate:isoDate(m[1]),issueDate:m[2]?isoDate(m[2]):null,policy:m[3],plan:m[4],premium:amount(m[5]),rate:Number(m[6]),commission:amount(m[7])});
   }else if(!/^Commission$/.test(text))unread.push(text);
   continue;
  }
  if(section==='fees'||section==='bonus'){
   const m=/^(\S+) \| (\d{2}\/\d{2}\/\d{2}) \| (\S+) \| (.+?) \| (\(?-?[\d,]+\.\d{2}\)?)(?: \| (\(?-?[\d,]+\.\d{2}\)?))?$/.exec(text);
   if(m){lastMisc={code:m[1],date:isoDate(m[2]),reference:m[3],description:m[4],amount:amount(m[6]??m[5])};(section==='fees'?fees:bonuses).push(lastMisc)}
   else if(lastMisc&&row.length===1&&!AMOUNT.test(first))lastMisc.description+=' '+first;
   else unread.push(text);
  }
 }
 const sum=list=>cents(list.reduce((t,x)=>t+x,0));
 const by=key=>sum(lines.filter(l=>l.section===key).map(l=>l.commission));
 const commission={life:by('life'),rider:by('rider'),ah:by('ah')};
 const fyLines=lines.filter(l=>l.firstYear&&!l.single);
 const fyc=sum(fyLines.map(l=>l.commission));
 const singlePremiumFyc=sum(lines.filter(l=>l.single).map(l=>l.commission));
 const renewalCommission=sum(lines.filter(l=>!l.firstYear&&!l.single).map(l=>l.commission));
 const feesTotal=sum(fees.map(f=>f.amount)),bonusTotal=sum(bonuses.map(b=>b.amount));
 const commissionTotal=cents(commission.life+commission.rider+commission.ah);
 const credits={};for(const l of lines.filter(l=>l.firstYear)){const type=gelacType(l);credits[type]=cents((credits[type]||0)+l.commission*GELAC_FACTORS[type])}
 const premium=filter=>sum(lines.filter(filter).map(l=>l.premium));
 const paymentList=[...payments].map(([date,value])=>({date,amount:value})).sort((a,b)=>a.date.localeCompare(b.date));
 const checks=[];
 const check=(name,ours,theirs)=>checks.push({name,ours,theirs,ok:theirs!=null&&Math.abs(ours-theirs)<0.005});
 check('Life commission',commission.life,summary.life??0);
 check('Accident & hospital rider commission',commission.rider,summary.rider??0);
 check('Standalone accident & health commission',commission.ah,summary.ah??0);
 check('Fees (miscellaneous items)',feesTotal,summary.fees??0);
 check('Bonus (miscellaneous taxable)',bonusTotal,summary.bonus??0);
 for(const [key,name] of [['life','Life'],['rider','Rider'],['ah','Standalone A&H'],['fees','Fees'],['bonus','Bonus']])if(key in subtotals)check(`${name} net total`,{life:commission.life,rider:commission.rider,ah:commission.ah,fees:feesTotal,bonus:bonusTotal}[key],subtotals[key]);
 check('Statement total',cents((summary.broughtForward||0)+commissionTotal+feesTotal+bonusTotal),summary.total);
 if(paymentList.length||balance!=null)check('Paid by GIRO + balance carried',cents(sum(paymentList.map(p=>p.amount))+(balance||0)),summary.total);
 const problems=[...checks.filter(c=>!c.ok).map(c=>`${c.name}: read ${c.ours.toFixed(2)}, GE shows ${c.theirs==null?'nothing':c.theirs.toFixed(2)}`),...otherSummary.map(o=>`Not handled yet: ${o.name} ${o.amount.toFixed(2)}`),...unread.map(t=>`Line not understood: ${t.slice(0,90)}`)];
 const [y,mo]=period.split('-').map(Number);
 return {period,periodEnd:`${period}-${String(new Date(Date.UTC(y,mo,0)).getUTCDate()).padStart(2,'0')}`,lines,fees,bonuses,payments:paymentList,
  broughtForward:summary.broughtForward||0,balanceCarried:balance||0,totalCredited:summary.total??null,
  commission:{...commission,total:commissionTotal},fyc,singlePremiumFyc,dragonFyc:cents(fyc+singlePremiumFyc),renewalCommission,
  bonusTotal,feesTotal,gelac:{byType:credits,total:sum(Object.values(credits))},
  production:{life:premium(l=>l.section==='life'&&!l.single&&l.firstYear),ah:premium(l=>l.section!=='life'&&l.firstYear),single:premium(l=>l.single)},
  pairedLines:pairs(lines),checks,problems,ok:problems.length===0};
}
// Identical lines on the same policy: the first two monthly premiums collected together. Kept, only labelled.
function pairs(lines){const seen=new Map();let n=0;for(const l of lines){const k=[l.section,l.txDate,l.policy,l.plan,l.premium,l.commission].join('|');seen.set(k,(seen.get(k)||0)+1);if(seen.get(k)===2)n++}return n}

// pdf.js text items → printed rows of cells (top to bottom, left to right).
export function pdfRows(pages){
 const out=[];
 for(const items of pages){
  const rows=[];
  for(const item of items){if(!String(item.str||'').trim())continue;const y=item.transform[5];let row=rows.find(r=>Math.abs(r.y-y)<=Math.max(3,(item.height||0)*0.6));if(!row)rows.push(row={y,items:[]});row.items.push(item)}
  for(const row of rows.sort((a,b)=>b.y-a.y))out.push(row.items.sort((a,b)=>a.transform[4]-b.transform[4]).map(i=>i.str));
 }
 return out;
}
export async function readGeStatementPdf(file,pdfjs){
 const pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
 const pages=[];for(let n=1;n<=pdf.numPages;n++)pages.push((await (await pdf.getPage(n)).getTextContent()).items);
 return parseGeStatement(pdfRows(pages));
}

// Vault record: the month's reconciliation row plus the full statement detail (policy numbers stay in G.T.R.).
export function geStatementRecord(parsed,previous,fileName='',at=new Date().toISOString()){
 if(!parsed.ok)throw Error(`${parsed.period}: figures do not match GE's totals, so nothing was saved.`);
 const input={period:parsed.period,sourceDate:parsed.periodEnd,source:`GE commission statement ${parsed.period} (PDF import)`,
  fyc:parsed.fyc,fyp:cents(parsed.production.life+parsed.production.ah),eligibleCases:previous?.eligibleCases??null,
  lifeProduction:parsed.production.life,ahProduction:parsed.production.ah,singlePremiumProduction:parsed.production.single,
  regularPremiumProduction:cents(parsed.production.life+parsed.production.ah),
  adjustments:cents(parsed.lines.filter(l=>l.commission<0).reduce((t,l)=>t+l.commission,0)),
  paidCommission:cents(parsed.commission.total)};
 const row=geReconciliationChange(previous||null,input,previous?'Re-imported from GE statement PDF':'',at);
 const {lines,fees,bonuses,payments,broughtForward,balanceCarried,totalCredited,commission,singlePremiumFyc,dragonFyc,renewalCommission,bonusTotal,feesTotal,gelac,pairedLines}=parsed;
 return {...row,id:GE_RECONCILIATION_PREFIX+parsed.period,statement:{importedAt:at,fileName:String(fileName).slice(0,120),lines,fees,bonuses,payments,broughtForward,balanceCarried,totalCredited,commission,singlePremiumFyc,dragonFyc,renewalCommission,bonusTotal,feesTotal,gelac,pairedLines}};
}

// Year totals the GE app shows, from imported statements only.
export function geScorecard(records,year){
 const rows=(records||[]).filter(r=>r.kind==='form'&&r.category==='ge_reconciliation'&&String(r.period||'').startsWith(year)&&!r.deletedAt).sort((a,b)=>a.period.localeCompare(b.period));
 const add=pick=>cents(rows.reduce((t,r)=>t+Number(pick(r)||0),0));
 const fees=rows.flatMap(r=>(r.statement?.fees||[]).map(f=>({...f,period:r.period})));
 const bonuses=rows.flatMap(r=>(r.statement?.bonuses||[]).map(b=>({...b,period:r.period})));
 const payments=rows.flatMap(r=>(r.statement?.payments||[]).map(p=>({...p,period:r.period}))).sort((a,b)=>a.date.localeCompare(b.date));
 return {year,months:rows.map(r=>r.period),imported:rows.filter(r=>r.statement).length,
  fyc:add(r=>r.fyc),singlePremiumFyc:add(r=>r.statement?.singlePremiumFyc),dragonFyc:add(r=>r.statement?r.statement.dragonFyc:r.fyc),
  gelacCredits:add(r=>r.statement?.gelac?.total),commission:add(r=>r.paidCommission),
  bonus:cents(bonuses.reduce((t,b)=>t+b.amount,0)),bonuses,fees,feesTotal:cents(fees.reduce((t,f)=>t+f.amount,0)),payments,
  paidOut:cents(payments.reduce((t,p)=>t+p.amount,0))};
}

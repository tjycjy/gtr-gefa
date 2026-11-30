// Commission forecasting. Six figures are kept apart and never substituted for one another:
//   forecast premium due · premium actually collected · forecast commission (scenario)
//   officially recognised FYC/production (statements only) · commission actually paid (statements only) · adjustments/clawbacks.
// Rates come only from schedules the adviser enters with a source. A GELS listing is never treated as a GEFA rate, a
// collected premium is never treated as recognised FYC, and a payment-run date never implies eligibility.
export const COMMISSION_SETUP_ID='alfred-commission-setup-v1';
export const FREQUENCIES=Object.freeze([['monthly','Monthly',1],['bimonthly','Every two months',2],['quarterly','Quarterly',3],['half_yearly','Half-yearly',6],['annual','Yearly',12],['single','Single premium',0]]);
// GELS_GEFA_EQ: the owner confirmed (14 Oct 2026) that GEFA uses the same rates as the relevant GELS schedules.
// It is labelled as owner-confirmed equivalence, never as independently verified GEFA documentation.
export const SCHEDULE_CHANNELS=Object.freeze([['GELS_GEFA_EQ','GELS schedule / GEFA equivalence owner-confirmed'],['GEFA','GEFA schedule (official document)'],['GELS','GELS listing (reference only)'],['assumption','Adviser assumption']]);
export const channelLabel=c=>({GELS_GEFA_EQ:'GELS schedule / GEFA equivalence owner-confirmed',GEFA:'GEFA schedule',GELS:'GELS reference',assumption:'adviser assumption'})[c]||'unknown source';
const months=f=>FREQUENCIES.find(([k])=>k===f)?.[2];
const round=v=>Math.round((v+Number.EPSILON)*100)/100;
const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
const num=(v,label,{min=0,max=Infinity,allowNull=true}={})=>{if(v===''||v==null){if(allowNull)return null;throw Error(`${label} is required.`)}const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)throw Error(`${label} must be between ${min} and ${max}.`);return n};
export function addMonths(date,count){const [y,m,d]=date.split('-').map(Number),first=new Date(Date.UTC(y,m-1+count,1)),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();return `${first.getUTCFullYear()}-${String(first.getUTCMonth()+1).padStart(2,'0')}-${String(Math.min(d,last)).padStart(2,'0')}`}
const addDays=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const monthsBetween=(a,b)=>{const [ay,am,ad]=a.split('-').map(Number),[by,bm,bd]=b.split('-').map(Number);return (by-ay)*12+(bm-am)-(bd<ad?1:0)};

// Singapore public holidays (MOM, checked 14 Oct 2026) including the Monday after a Sunday holiday. Editable.
export const SG_PUBLIC_HOLIDAYS=Object.freeze(['2026-01-01','2026-02-17','2026-02-18','2026-03-21','2026-04-03','2026-05-01','2026-05-27','2026-05-31','2026-06-01','2026-08-09','2026-08-10','2026-11-08','2026-11-09','2026-12-25',
 '2027-01-01','2027-02-06','2027-02-07','2027-02-08','2027-03-10','2027-03-26','2027-05-01','2027-05-17','2027-05-20','2027-08-09','2027-10-28','2027-12-25']);
export const DEFAULT_SETUP=Object.freeze({schedules:[],paymentRuns:{days:[12,25],status:'unconfirmed',source:'',adjustment:'unconfirmed',cutoffDays:null,holidays:SG_PUBLIC_HOLIDAYS,holidaySource:'MOM public holidays page, checked 14 Oct 2026'},scenario:{collection:'on_due',delayDays:0,persistencyPercent:100},audit:[]});
export const commissionSetup=records=>{const row=(records||[]).find(r=>r.id===COMMISSION_SETUP_ID);return row?{...DEFAULT_SETUP,...row,paymentRuns:{...DEFAULT_SETUP.paymentRuns,...row.paymentRuns},scenario:{...DEFAULT_SETUP.scenario,...row.scenario}}:{...DEFAULT_SETUP}};

export function validateSchedule(input){
 const label=String(input.label||'').trim().slice(0,120);if(!label)throw Error('Name the schedule (product and edition).');
 const channel=SCHEDULE_CHANNELS.find(([k])=>k===input.channel)?.[0];if(!channel)throw Error('Choose where the rates come from.');
 const source=String(input.source||'').trim().slice(0,200),sourceDate=String(input.sourceDate||'');
 if(channel!=='assumption'&&(!source||!iso(sourceDate)))throw Error('A GEFA or GELS schedule needs its document name and date.');
 const page=String(input.page||'').trim().slice(0,40),term=String(input.term||'').trim().slice(0,60),beyondTable=String(input.beyondTable||'').trim().slice(0,200);
 const rates=(input.rates||[]).map(r=>({fromYear:num(r.fromYear,'From year',{min:1,max:100,allowNull:false}),toYear:r.toYear===''||r.toYear==null?null:num(r.toYear,'To year',{min:1,max:100}),percent:num(r.percent,'Commission %',{max:100,allowNull:false})}));
 if(!rates.length)throw Error('Enter at least one policy-year rate.');
 const sorted=[...rates].sort((a,b)=>a.fromYear-b.fromYear);
 for(const [i,r] of sorted.entries()){if(r.toYear!=null&&r.toYear<r.fromYear)throw Error('A rate range ends before it starts.');const next=sorted[i+1];if(next&&(r.toYear==null||r.toYear>=next.fromYear))throw Error('Policy-year rate ranges overlap.')}
 const modalFactors={};for(const [k] of FREQUENCIES){const v=input.modalFactors?.[k];if(v!==''&&v!=null)modalFactors[k]=num(v,'Modal factor',{max:5})}
 return {id:input.id||crypto.randomUUID(),label,channel,verified:channel==='GEFA',product:String(input.product||'').trim().slice(0,120),edition:String(input.edition||'').trim().slice(0,80),source,sourceDate:iso(sourceDate)?sourceDate:'',rates:sorted,modalFactors,notes:String(input.notes||'').trim().slice(0,500),...(page?{page}:{}),...(term?{term}:{}),...(beyondTable?{beyondTable}:{})};
}
export const rateFor=(schedule,policyYear)=>schedule?.rates?.find(r=>policyYear>=r.fromYear&&(r.toYear==null||policyYear<=r.toYear))?.percent??null;
export const rateBasis=s=>!s?'no schedule':s.channel==='GELS'?'GELS reference (not GEFA)':channelLabel(s.channel);

export function validatePaymentRuns(input){
 const days=String(input.days??'').split(/[ ,]+/).filter(Boolean).map(Number);
 if(!days.length||days.some(d=>!Number.isInteger(d)||d<1||d>28)||new Set(days).size!==days.length)throw Error('Payment-run days must be distinct days 1–28, e.g. 12, 25.');
 const status=input.status==='confirmed'?'confirmed':'unconfirmed',source=String(input.source||'').trim().slice(0,200);
 if(status==='confirmed'&&!source)throw Error('Name the GEFA document that confirms the payment runs.');
 const adjustment=['previous_working_day','next_working_day'].includes(input.adjustment)?input.adjustment:'unconfirmed';
 const cutoffDays=input.cutoffDays===''||input.cutoffDays==null?null:num(input.cutoffDays,'Cut-off',{max:60});
 const holidays=String(input.holidays||'').split(/[\s,]+/).filter(Boolean);if(holidays.some(d=>!iso(d)))throw Error('Holidays must be YYYY-MM-DD dates.');
 return {days:days.sort((a,b)=>a-b),status,source,adjustment,cutoffDays,holidays:[...new Set(holidays)].sort(),holidaySource:String(input.holidaySource||'').trim().slice(0,200)};
}
const isWorkingDay=(date,holidays)=>{const wd=new Date(date+'T12:00:00Z').getUTCDay();return wd!==0&&wd!==6&&!holidays.includes(date)};
export function adjustRunDate(date,runs){
 if(isWorkingDay(date,runs.holidays||[]))return {date,adjusted:false,flag:null};
 if(runs.adjustment==='unconfirmed')return {date,adjusted:false,flag:'Falls on a weekend or public holiday; the working-day convention is not confirmed.'};
 let d=date;const step=runs.adjustment==='previous_working_day'?-1:1;for(let i=0;i<10&&!isWorkingDay(d,runs.holidays||[]);i++)d=addDays(d,step);
 return {date:d,adjusted:true,flag:null};
}
// The first run on or after collection (+ cut-off when known). A scenario, never an eligibility rule.
export function expectedRun(collectionDate,runs){
 const earliest=runs.cutoffDays==null?addDays(collectionDate,1):addDays(collectionDate,runs.cutoffDays);
 for(let m=0;m<3;m++){const month=addMonths(earliest.slice(0,8)+'01',m).slice(0,7);for(const day of runs.days){const nominal=`${month}-${String(day).padStart(2,'0')}`,adj=adjustRunDate(nominal,runs);if(adj.date>=earliest)return {...adj,nominal,basis:runs.status==='confirmed'?'confirmed run calendar':'unconfirmed run calendar',cutoffKnown:runs.cutoffDays!=null}}}
 return null;
}

// Premium basis for a case: the case's own fields, else its linked policy's recorded premium.
export function caseTerms(row,policy=null){
 const frequency=row.forecastFrequency||(policy?.premiumType==='single'?'single':policy?.premiumFrequency)||null;
 const premium=num(row.instalmentPremium!==''&&row.instalmentPremium!=null?row.instalmentPremium:policy?.premiumAmount,'Premium per instalment');
 const start=[row.policyStartDate,policy?.firstPaymentDate,policy?.startDate].find(iso)||null;
 const termYears=num(row.premiumTermYears!==''&&row.premiumTermYears!=null?row.premiumTermYears:policy?.paymentTermYears,'Premium term',{min:1,max:100});
 const end=iso(policy?.paymentEndDate)?policy.paymentEndDate:null;
 const missing=[!frequency&&'frequency',premium==null&&'premium',!start&&'start date',!row.scheduleId&&'commission schedule'].filter(Boolean);
 return {frequency,premium,start,termYears,end,issueDate:iso(row.issueDate)?row.issueDate:null,missing};
}
export function premiumDueDates(terms,until){
 if(!terms.start||!terms.frequency)return [];
 if(terms.frequency==='single')return terms.start<=until?[terms.start]:[];
 const step=months(terms.frequency);if(!step)return [];
 const out=[];for(let i=0;i<1200;i++){const d=addMonths(terms.start,i*step);if(d>until)break;if(terms.termYears!=null&&monthsBetween(terms.start,d)>=terms.termYears*12)break;if(terms.end&&d>terms.end)break;out.push(d)}
 return out;
}
const live=list=>(list||[]).filter(x=>!x.removedAt&&!x.voidedAt);

// One row per premium instalment in [from, to]. Statements stay on their own rows (statementRows).
export function commissionLedger(cases,setup,{from,to,today,policies=new Map(),monitorDays=90}){
 const schedules=new Map((setup.schedules||[]).map(s=>[s.id,s])),runs=setup.paymentRuns,scenario=setup.scenario||{};
 const rows=[],incomplete=[];
 for(const c of cases){
  if(c.caseStatus==='CANCELLED')continue;
  const terms=caseTerms(c,policies.get(c.policyId)),schedule=schedules.get(c.scheduleId);
  if(terms.missing.length){incomplete.push({caseId:c.id,title:c.title,missing:terms.missing});if(!terms.start||!terms.frequency||terms.premium==null)continue}
  // Premiums marked paid on the linked policy (servicing) also count as collected.
  const collected=new Map([...live(policies.get(c.policyId)?.premiumPayments).map(x=>[x.dueDate,{dueDate:x.dueDate,amount:x.amount,collectedOn:x.paidOn}]),...live(c.collections).map(x=>[x.dueDate,x])]);
  for(const due of premiumDueDates(terms,to)){
   if(due<from&&!collected.has(due))continue;
   const policyYear=Math.floor(monthsBetween(terms.start,due)/12)+1,rate=rateFor(schedule,policyYear),factor=schedule?.modalFactors?.[terms.frequency]??1;
   const got=collected.get(due),pending=c.caseStatus==='SUBMITTED';
   // Overdue means due within the adviser's monitoring window and not marked collected; older gaps are 'not recorded'.
   const status=got?'collected':pending?'pending_issue':due<addDays(today,-monitorDays)?'not_recorded':due<today?'overdue':'scheduled';
   const persistency=got?1:(Number(scenario.persistencyPercent??100)/100);
   const forecastCommission=rate==null?null:round(terms.premium*factor*rate/100*persistency);
   const collectionDate=got?got.collectedOn:addDays(due,Number(scenario.delayDays||0));
   const run=['overdue','not_recorded'].includes(status)?null:expectedRun(collectionDate,runs);
   rows.push({caseId:c.id,clientId:c.clientId,title:c.title||'Case',product:c.productName||schedule?.product||'Unspecified product',policyId:c.policyId||null,dueDate:due,policyYear,commissionType:policyYear===1?'first_year':'renewal',
    frequency:terms.frequency,premiumDue:terms.premium,collected:got?Number(got.amount):null,collectedOn:got?.collectedOn||null,ratePercent:rate,rateBasis:rateBasis(schedule),modalFactor:factor===1?null:factor,
    forecastCommission,status,expectedRunDate:run?.date||null,runBasis:run?.basis||null,runFlag:run?.flag||(run&&!run.cutoffKnown?'Cut-off not confirmed.':null)});
  }
 }
 return {rows:rows.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)),incomplete};
}
// Official figures: per-case statement lines plus monthly GE statements (aggregate). Never derived from forecasts.
export function statementRows(cases){return cases.flatMap(c=>live(c.statementLines).map(l=>({caseId:c.id,clientId:c.clientId,title:c.title,product:c.productName||'Unspecified product',period:l.period,statementDate:l.statementDate,source:l.source,recognisedFyc:l.recognisedFyc,paidCommission:l.paidCommission,adjustment:l.adjustment})))}
export function validateStatementLine(input){
 const period=String(input.period||'');if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw Error('Statement period must be a month.');
 const statementDate=String(input.statementDate||'');if(!iso(statementDate))throw Error('Statement date is required.');
 const source=String(input.source||'').trim().slice(0,160);if(!source)throw Error('Name the GE statement.');
 const line={id:input.id||crypto.randomUUID(),period,statementDate,source,recognisedFyc:num(input.recognisedFyc,'Recognised FYC'),paidCommission:num(input.paidCommission,'Commission paid'),adjustment:input.adjustment===''||input.adjustment==null?null:num(input.adjustment,'Adjustment',{min:-1e9}),note:String(input.note||'').trim().slice(0,200),recordedAt:input.recordedAt||new Date().toISOString()};
 if([line.recognisedFyc,line.paidCommission,line.adjustment].every(v=>v==null))throw Error('Enter at least one statement figure.');
 return line;
}
// Statement lines and collections are append-only. Voiding keeps the line, with who/when/why.
export const voidEntry=(list,id,reason,at=new Date().toISOString())=>{if(!String(reason||'').trim())throw Error('Give a reason for the correction.');return (list||[]).map(x=>x.id===id?{...x,voidedAt:at,voidReason:String(reason).trim().slice(0,200)}:x)};
export function recordCollection(c,{dueDate,amount,collectedOn},at=new Date().toISOString()){
 if(!iso(dueDate)||!iso(collectedOn))throw Error('Enter the due date and the date the premium was collected.');
 const value=num(amount,'Collected amount',{allowNull:false});
 if(live(c.collections).some(x=>x.dueDate===dueDate))throw Error('This instalment is already marked collected.');
 return {...c,collections:[...(c.collections||[]),{id:crypto.randomUUID(),dueDate,amount:value,collectedOn,recordedAt:at}]};
}

const sum=(rows,key)=>round(rows.reduce((t,r)=>t+(Number(r[key])||0),0));
const group=(rows,key)=>{const m=new Map();for(const r of rows){const k=r[key];if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return m};
// Summary for Performance & Earnings. `ge` is the monthly GE reconciliation snapshot (official aggregate).
export function commissionOutlook({cases,setup,today,policies,ge,monitorDays=90}){
 const month=today.slice(0,7),horizon=addMonths(today,12);
 const {rows,incomplete}=commissionLedger(cases,setup,{from:addMonths(today,-12),to:horizon,today,policies,monitorDays});
 const forward=rows.filter(r=>!['overdue','not_recorded'].includes(r.status)&&r.expectedRunDate&&r.expectedRunDate>=today&&r.expectedRunDate<horizon);
 const nextRun=forward.map(r=>r.expectedRunDate).sort()[0]||null;
 const statements=statementRows(cases);
 // Months this year that already have statements are shown before the 12 months ahead, so imported figures are visible.
 const past=[...statements.map(s=>s.period),...(ge?.rows||[]).map(r=>r.period)].filter(p=>p&&p<month&&p.startsWith(today.slice(0,4))).sort()[0];
 const span=past?monthsBetween(past+'-01',month+'-01'):0;
 const monthsAhead=Array.from({length:12+span},(_,i)=>addMonths((past||month)+'-01',i).slice(0,7));
 const monthly=monthsAhead.map(m=>{const due=rows.filter(r=>r.dueDate.startsWith(m)),runs=forward.filter(r=>r.expectedRunDate.startsWith(m)),st=statements.filter(s=>s.period===m),g=ge?.rows?.find(r=>r.period===m);
  return {month:m,past:m<month,premiumDue:sum(due,'premiumDue'),collected:sum(due.filter(r=>r.collected!=null),'collected'),forecastCommission:sum(runs,'forecastCommission'),
   recognisedFyc:g?.fyc??(st.length?sum(st,'recognisedFyc'):null),paidCommission:g?.paidCommission??(st.length?sum(st,'paidCommission'):null),adjustments:g?.adjustments??(st.length?sum(st,'adjustment'):null)}});
 const by=key=>[...group(forward,key)].map(([k,list])=>({key:k,clientId:list[0].clientId,title:list[0].title,product:list[0].product,forecastCommission:sum(list,'forecastCommission'),premiumDue:sum(list,'premiumDue'),instalments:list.length,
  recognisedFyc:sum(statements.filter(s=>s[key]===k),'recognisedFyc'),paidCommission:sum(statements.filter(s=>s[key]===k),'paidCommission')})).sort((a,b)=>b.forecastCommission-a.forecastCommission);
 const live12=cases.filter(c=>c.caseStatus!=='CANCELLED');
 const freqOf=c=>caseTerms(c,policies.get(c.policyId)).frequency;
 const thisYear=today.slice(0,4),nextYear=String(Number(thisYear)+1);
 const yearForecast=y=>{const {rows:yr}=commissionLedger(cases,setup,{from:`${y}-01-01`,to:`${y}-12-31`,today,policies,monitorDays});return sum(yr.filter(r=>!['overdue','not_recorded'].includes(r.status)),'forecastCommission')};
 return {rows,incomplete,monthly,nextRun,nextRunAmount:nextRun?sum(forward.filter(r=>r.expectedRunDate===nextRun),'forecastCommission'):null,
  thisMonth:sum(forward.filter(r=>r.expectedRunDate.startsWith(month)),'forecastCommission'),next12:sum(forward,'forecastCommission'),
  firstYear:sum(forward.filter(r=>r.commissionType==='first_year'),'forecastCommission'),renewal:sum(forward.filter(r=>r.commissionType==='renewal'),'forecastCommission'),
  overdue:rows.filter(r=>r.status==='overdue'),pending:rows.filter(r=>r.status==='pending_issue'),collectedPremium:sum(rows.filter(r=>r.collected!=null),'collected'),
  counts:{recurring:live12.filter(c=>{const f=freqOf(c);return f&&!['annual','single'].includes(f)}).length,annual:live12.filter(c=>freqOf(c)==='annual').length,single:live12.filter(c=>freqOf(c)==='single').length,pending:live12.filter(c=>c.caseStatus==='SUBMITTED').length},
  official:{recognisedFyc:ge?.rows?.length?ge.totals.fyc:sum(statements.filter(s=>s.period.startsWith(thisYear)),'recognisedFyc'),paidCommission:ge?.rows?.length?ge.totals.paidCommission:sum(statements.filter(s=>s.period.startsWith(thisYear)),'paidCommission'),adjustments:ge?.rows?.length?ge.totals.adjustments:sum(statements.filter(s=>s.period.startsWith(thisYear)),'adjustment'),basis:ge?.rows?.length?'monthly GE statements':'case statement lines'},
  byClient:by('clientId'),byPolicy:by('caseId'),byProduct:by('product'),annual:{[thisYear]:yearForecast(thisYear),[nextYear]:yearForecast(nextYear)},runs:setup.paymentRuns,usesUnverified:rows.some(r=>r.rateBasis!=='GEFA schedule'&&r.ratePercent!=null),usesEquivalence:rows.some(r=>r.rateBasis===channelLabel('GELS_GEFA_EQ')&&r.ratePercent!=null)};
}

// A private schedule file (kept outside the public app bundle) is imported into the encrypted setup record.
export function importScheduleFile(json,existing=[]){
 if(json?.format!=='ALFRED-COMMISSION-SCHEDULES-V1'||!Array.isArray(json.schedules))throw Error('Not an G.T.R. commission schedule file.');
 const key=s=>[s.label,s.source,s.sourceDate].join('|'),have=new Set(existing.map(key)),added=[];
 for(const row of json.schedules){const s=validateSchedule({...row,id:undefined});if(!have.has(key(s))){added.push(s);have.add(key(s))}}
 return {added,skipped:json.schedules.length-added.length};
}

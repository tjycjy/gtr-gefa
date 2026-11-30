// Import GE statement PDFs (read in this browser, never uploaded), the GE scorecard and the Fees tab. Adviser only.
import {readGeStatementPdf,geStatementRecord,geScorecard,GELAC_FACTORS} from './ge-statement.mjs';
import {GE_RECONCILIATION_PREFIX} from './ge-reconciliation.mjs';
import {formatDate} from './dates.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>`${Number(v)<0?'-':''}S$${Math.abs(Number(v)||0).toLocaleString('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const credits=v=>Math.round(Number(v)||0).toLocaleString('en-SG');
const monthLabel=p=>new Date(p+'-01T00:00:00').toLocaleString('en-SG',{month:'long',year:'numeric'});
const TYPE_LABEL={sp_universal_life:'Single premium universal life',sp_non_ilp:'Single premium non-ILP',sp_ilp:'Single premium ILP',regular_non_ilp:'Regular premium non-ILP',regular_ilp:'Regular premium ILP',ah:'Accident & health'};

export function mountGeImport(root,{records,onSaveMany}){
 const dialog=document.createElement('dialog');dialog.className='reconcile-sheet';dialog.id='geImportSheet';dialog.setAttribute('aria-labelledby','geImportTitle');
 dialog.innerHTML=`<div class="sheet-head"><div><span class="eyebrow">ADVISER ONLY</span><h2 id="geImportTitle">Import GE statement</h2></div><button type="button" class="icon-button" data-close aria-label="Close">×</button></div>
 <div class="reconcile-body"><p class="fine">Choose one or more “Representative's Detailed Commission Statement” PDFs. They are read on this device and saved only in your encrypted vault. A month is saved only when every figure matches GE's printed totals.</p>
 <label class="secondary ge-file">Choose PDFs<input type="file" id="geImportFiles" accept="application/pdf,.pdf" multiple hidden></label>
 <p id="geImportStatus" role="status" class="fine"></p><div id="geImportPreview"></div>
 <div class="form-actions"><button type="button" class="primary" id="geImportSave" hidden>Save to vault</button></div></div>`;
 root.append(dialog);
 let parsed=[];
 const q=sel=>dialog.querySelector(sel),status=text=>q('#geImportStatus').textContent=text;
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();
 q('#geImportFiles').onchange=async event=>{
  const files=Array.from(event.target.files||[]);parsed=[];q('#geImportPreview').innerHTML='';q('#geImportSave').hidden=true;
  if(!files.length)return;
  try{
   const pdfjs=await import('./vendor/pdfjs/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='./vendor/pdfjs/pdf.worker.mjs';
   for(const [n,file] of files.entries()){
    status(`Reading ${n+1} of ${files.length}: ${file.name}`);
    if(file.size>20_000_000){parsed.push({file,error:'File is larger than 20 MB.'});continue}
    try{parsed.push({file,statement:await readGeStatementPdf(file,pdfjs)})}catch(error){parsed.push({file,error:error.message})}
   }
  }catch(error){status(`Could not open the PDF reader: ${error.message}`);return}
  parsed.sort((a,b)=>String(a.statement?.period||'').localeCompare(String(b.statement?.period||'')));
  draw();
 };
 const draw=()=>{
  const good=parsed.filter(p=>p.statement?.ok);
  q('#geImportPreview').innerHTML=parsed.map(({file,statement:s,error})=>{
   if(error)return `<div class="card ge-preview bad"><strong>${esc(file.name)}</strong><p class="error">${esc(error)}</p></div>`;
   const existing=records.find(r=>r.id===GE_RECONCILIATION_PREFIX+s.period);
   return `<div class="card ge-preview ${s.ok?'':'bad'}"><div class="home-card-head"><h3>${esc(monthLabel(s.period))}</h3><span class="pill ${s.ok?'':'amber'}">${s.ok?'Matches GE totals':'Does not add up'}</span></div>
   <div class="list">
    <div class="list-row"><div><strong>FYC</strong><small>Life ${money(s.commission.life-s.singlePremiumFyc)} · riders ${money(s.commission.rider)} · A&amp;H ${money(s.commission.ah)}</small></div><div><strong>${money(s.fyc)}</strong></div></div>
    ${s.singlePremiumFyc?`<div class="list-row"><div><strong>Single premium commission</strong><small>Counts for the Dragon Award, not Field Force FYC</small></div><div><strong>${money(s.singlePremiumFyc)}</strong></div></div>`:''}
    ${s.renewalCommission?`<div class="list-row"><div><strong>Renewal commission</strong></div><div><strong>${money(s.renewalCommission)}</strong></div></div>`:''}
    ${s.bonuses.map(b=>`<div class="list-row"><div><strong>Bonus</strong><small>${esc(b.description)}</small></div><div><strong>${money(b.amount)}</strong></div></div>`).join('')}
    ${s.fees.map(f=>`<div class="list-row"><div><strong>Fee</strong><small>${esc(f.description)}</small></div><div><strong>${money(f.amount)}</strong></div></div>`).join('')}
    <div class="list-row"><div><strong>GELAC credits</strong><small>${Object.entries(s.gelac.byType).map(([t,v])=>`${esc(TYPE_LABEL[t])} ${credits(v)}`).join(' · ')}</small></div><div><strong>${credits(s.gelac.total)}</strong></div></div>
    <div class="list-row"><div><strong>Paid by GIRO</strong><small>${s.payments.map(p=>`${esc(formatDate(p.date))} ${money(p.amount)}`).join(' · ')||'none'}${s.balanceCarried?` · ${money(s.balanceCarried)} carried to next month`:''}${s.broughtForward?` · includes ${money(s.broughtForward)} brought forward`:''}</small></div><div><strong>${money(s.payments.reduce((t,p)=>t+p.amount,0))}</strong></div></div>
   </div>
   ${s.pairedLines?`<p class="fine">${s.pairedLines} paired line(s): first two monthly premiums collected together. Kept as GE lists them.</p>`:''}
   ${existing?`<p class="fine">${esc(s.period)} is already in your vault. Saving replaces it and keeps the old figures in the correction history.</p>`:''}
   ${s.ok?'':`<ul class="error">${s.problems.map(p=>`<li>${esc(p)}</li>`).join('')}</ul><p class="fine">This month will not be saved.</p>`}</div>`;
  }).join('');
  q('#geImportSave').hidden=!good.length;q('#geImportSave').textContent=`Save ${good.length} month${good.length===1?'':'s'} to vault`;
  status(`${good.length} of ${parsed.length} ready to save.`);
 };
 q('#geImportSave').onclick=async()=>{
  try{
   const rows=parsed.filter(p=>p.statement?.ok).map(({file,statement})=>geStatementRecord(statement,records.find(r=>r.id===GE_RECONCILIATION_PREFIX+statement.period),file.name));
   await onSaveMany(rows,`${rows.length} GE statement month(s) saved in your encrypted vault.`);
   dialog.close();
  }catch(error){status(error.message)}
 };
 return ()=>{q('#geImportFiles').value='';parsed=[];q('#geImportPreview').innerHTML='';q('#geImportSave').hidden=true;status('');dialog.showModal()};
}

// What the GE app shows: Field Force FYC, International Dragon Award FYC and GELAC credits, from imported statements.
export function mountGeScorecard(section,records,year){
 const c=geScorecard(records,year);
 if(!c.months.length){section.innerHTML=`<h3>GE scorecard · ${esc(year)}</h3><p class="fine">Import a GE statement to see your FYC, Dragon Award FYC and GELAC credits the way the GE app counts them.</p>`;return}
 section.innerHTML=`<div class="home-card-head"><h3>GE scorecard · ${esc(year)}</h3><span class="pill">${c.months.length} statement month(s)</span></div>
 <div class="list">
  <div class="list-row"><div><strong>FYC · Field Force Evaluation</strong><small>First-year regular-premium commission (life, riders, A&amp;H)</small></div><div><strong>${money(c.fyc)}</strong></div></div>
  <div class="list-row"><div><strong>FYC · International Dragon Award</strong><small>Adds single-premium commission ${money(c.singlePremiumFyc)}</small></div><div><strong>${money(c.dragonFyc)}</strong></div></div>
  <div class="list-row"><div><strong>GELAC credits</strong><small>FYC × factor: A&amp;H ${GELAC_FACTORS.ah}× · regular ILP ${GELAC_FACTORS.regular_ilp}× · regular non-ILP ${GELAC_FACTORS.regular_non_ilp}× · single premium ${GELAC_FACTORS.sp_ilp}×</small></div><div><strong>${credits(c.gelacCredits)}</strong></div></div>
  <div class="list-row"><div><strong>Bonus</strong><small>Not commission</small></div><div><strong>${money(c.bonus)}</strong></div></div>
  <div class="list-row"><div><strong>Fees</strong><small>See the Fees tab</small></div><div><strong>${money(c.feesTotal)}</strong></div></div>
 </div>
 <p class="fine">From statements only (${esc(c.months.join(', '))}). The GE app also counts business not yet on a statement, so it can be ahead.</p>`;
}

export function mountGeFees(section,records,year){
 const c=geScorecard(records,year),byMonth=new Map();
 for(const f of c.fees)byMonth.set(f.period,[...(byMonth.get(f.period)||[]),f]);
 section.innerHTML=`<div class="section-head"><div><h3>Fees &amp; charges · ${esc(year)}</h3><p class="fine">Deducted by GE from your commission. Not counted as commission.</p></div><div><strong class="ge-fee-total">${money(c.feesTotal)}</strong></div></div>
 ${c.fees.length?`<div class="list">${[...byMonth].map(([period,list])=>list.map(f=>`<div class="list-row"><div><strong>${esc(f.description)}</strong><small>${esc(monthLabel(period))} statement · ${esc(formatDate(f.date))} · ${esc(f.code)}</small></div><div><strong>${money(f.amount)}</strong></div></div>`).join('')).join('')}</div>`:`<p class="muted">${c.months.length?'No fees on your imported statements.':'Import a GE statement to list its fees.'}</p>`}
 ${c.payments.length?`<h3 style="margin-top:20px">Paid to your bank · ${esc(year)}</h3><div class="list">${c.payments.map(p=>`<div class="list-row"><div><strong>${esc(formatDate(p.date))}</strong><small>${esc(monthLabel(p.period))} statement · GIRO</small></div><div><strong>${money(p.amount)}</strong></div></div>`).join('')}</div><p class="fine">Total paid out ${money(c.paidOut)} (commission and bonus, after fees).</p>`:''}`;
}

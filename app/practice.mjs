import {mountCommissionForecast} from './commission-panel.mjs';
import {today} from './core.mjs';
import {meetingOccurrences} from './meeting-recurrence.mjs';
import {referenceCommissionForecast,renewalReferenceForecast} from './commission-forecast.mjs';
import {EARNINGS_SETTINGS_ID,earningsSnapshot,validateEarningsSettings,AWARD_CRITERIA_ID,AWARDS,AWARD_MEASURES,validateAwardCriterion,awardProgress} from './performance-earnings.mjs';
import {mountSalesGoals} from './sales-goals-panel.mjs';
import {GE_RECONCILIATION_PREFIX,geReconciliationSnapshot,geReconciliationChange} from './ge-reconciliation.mjs';
import {formatDate,localiseDatesInText} from './dates.mjs';
import {sgFestivals} from './sg-festivals.mjs';
import {mountGeImport,mountGeScorecard,mountGeFees} from './ge-import-panel.mjs';
// No external calendar is linked in this app: the calendar shows saved appointments only (busy lists stay empty).
const fetchBusy=async()=>({state:'unlinked',busy:[]}),busyByDate=()=>new Map(),eventLabel=b=>b.title||'Busy',clashingEvent=()=>null;
import {commissionSetup,FREQUENCIES,rateFor} from './commission-schedule.mjs';
import {calendarSlots,slotIndex,slotMinutes,slotLabel} from './calendar-slots.mjs';
let earningsTab='earnings';
const dateKey=value=>typeof value==='string'?value.slice(0,10):'';
const num=value=>Number(value)||0;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>`S$${n.toLocaleString('en-SG',{maximumFractionDigits:2})}`;
export function calendarItems(records,year=Number(today().slice(0,4))){
 const items=[];
 for(const row of records){
  if(row.kind==='meeting'&&dateKey(row.startsAt))for(const occurrence of meetingOccurrences(row,year))items.push({id:row.id,clientId:row.clientId,date:dateKey(occurrence.startsAt),kind:'meeting',title:row.title||'Meeting',time:occurrence.startsAt?.slice(11,16)||'',occurrenceDate:occurrence.occurrenceDate,recurrent:!!row.recurrence});
  if(row.kind==='task'&&row.status==='OPEN'&&dateKey(row.dueDate))items.push({id:row.id,clientId:row.clientId||null,date:dateKey(row.dueDate),kind:'task',title:row.title,time:''});
  if(['client','lead'].includes(row.kind))for(const [field,kind,title] of [['followUp','follow-up','Follow up'],['reviewDue','review','Client review'],['birthday','birthday','Birthday'],['policyAnniversary','anniversary','Policy anniversary']])if(dateKey(row[field])){const original=dateKey(row[field]),recurring=kind==='birthday'||kind==='anniversary',monthDay=original.slice(5),day=monthDay==='02-29'&&!((year%4===0&&year%100!==0)||year%400===0)?'02-28':monthDay;items.push({id:row.id,clientId:row.id,date:recurring?`${year}-${day}`:original,kind,title})}
 }
 return items.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
}
export function commissionSummary(records){
 const seen=new Set();
 const rows=records.filter(x=>{
  if(x.kind!=='production'||x.caseStatus==='CANCELLED')return false;
  const reference=String(x.policyReference||x.id||'').trim().toLowerCase();
  if(!reference)return false;
  const key=[reference,String(x.month||''),String(x.commissionYear||1)].join('|');
  if(seen.has(key))return false;
  seen.add(key);return true;
 }).map(row=>({id:row.id,clientId:row.clientId,month:String(row.month||''),title:String(row.title||'Case'),production:num(row.production),expected:num(row.expectedCommission),received:num(row.receivedCommission),forecast:referenceCommissionForecast(row),renewals:renewalReferenceForecast(row)}));
 const totals=rows.reduce((sum,row)=>({production:sum.production+row.production,expected:sum.expected+row.expected,received:sum.received+row.received}),{production:0,expected:0,received:0});
 return {rows,totals:{...totals,outstanding:Math.max(0,totals.expected-totals.received)}};
}
export function commissionCsv(records,nameFor){const {rows}=commissionSummary(records),quote=value=>`"${String(value??'').replaceAll('"','""')}"`;return ['Month,Client,Case,Production,Expected commission,Received commission',...rows.map(row=>[row.month,nameFor(row.clientId),row.title,row.production,row.expected,row.received].map(quote).join(','))].join('\r\n')+'\r\n'}
export function mountCalendar(root,records,nameFor,opts={}){
 const current=today().slice(0,7);root.innerHTML=`<div class="section-head"><div><h2>Calendar</h2><p>Meetings and important relationship dates from saved records.</p></div><button class="primary" data-new="meeting">+ Appointment</button></div><div class="card"><div class="calendar-top"><label class="calendar-picker">Month <input id="calendarMonth" type="month" value="${current}"></label>${opts.onEditSlots?'<button type="button" class="quiet small" id="calendarSlots">Time slots</button>':''}</div><p class="fine" id="calendarBusyNote" role="status"></p><div id="calendarBody"></div></div>`;
 const input=root.querySelector('#calendarMonth'),body=root.querySelector('#calendarBody');
 // One line per entry ("10:00 Monday Meeting", "Birthday · Lin"), Singapore holidays and festivals on each day,
 // and a warning when an appointment lands on a public holiday (owner request, 27 Oct 2026).
 const WEEKDAY=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
 const text=item=>item.kind==='meeting'?`${item.time?item.time+' ':''}${item.title}${item.clientId?' · '+nameFor(item.clientId):''}`:item.kind==='task'?`Task · ${item.title}`:`${item.title} · ${nameFor(item.clientId)}`;
 const open=item=>item.kind==='meeting'?`data-meeting="${esc(item.id)}" ${item.recurrent?`data-occurrence="${esc(item.occurrenceDate)}"`:''}`:item.kind==='task'?'data-page="tasks"':`data-person="${esc(item.clientId)}"`;
 const render=()=>{const month=input.value,year=Number(month.slice(0,4)),all=calendarItems(records,year).filter(item=>item.date.startsWith(month)),fests=sgFestivals(year).filter(f=>f.date.startsWith(month)),first=new Date(month+'-01T12:00:00'),days=new Date(first.getFullYear(),first.getMonth()+1,0).getDate(),offset=(first.getDay()+6)%7,now=today();
  const na=busy.month===month?busy.days:new Map();
  const on=key=>({items:all.filter(item=>item.date===key),fests:fests.filter(f=>f.date===key),na:na.get(key)||[]});
  // External calendar events (title and time), if one is ever linked. Shown, never saved.
  const gcalChips=blocks=>blocks.map(b=>`<span class="cal-gcal" title="${esc(eventLabel(b))} · Google Calendar">${esc(`${b.allDay?'All day':b.start} ${b.title||'Busy'}`)}</span>`).join(''); // start time + title; full times in the tooltip (17 Nov)
  // Each day is split into time slots (owner, 17 Nov 2026): timed meetings and Google events sit in their slot; tap an
  // empty part of a slot to book an appointment with that slot's times filled in.
  const slots=calendarSlots(records);
  const eventBtn=(item,holiday,n)=>`<button class="calendar-event cal-${esc(item.kind)}${item.kind==='meeting'&&(holiday||clashingEvent(n,item.time))?' clash':''}" title="${esc(text(item))}" ${open(item)}>${esc(text(item))}</button>`;
  const cell=i=>{const key=`${month}-${String(i+1).padStart(2,'0')}`,{items,fests:f,na:n}=on(key),holiday=f.some(x=>x.holiday);
   const timed=items.filter(x=>x.kind==='meeting'&&x.time),untimed=items.filter(x=>!(x.kind==='meeting'&&x.time)),gTimed=n.filter(b=>!b.allDay);
   const slotHtml=slots.map((sl,si)=>{const ev=[...gTimed.filter(b=>slotIndex(b.start,slots)===si).map(b=>[b.start,gcalChips([b])]),...timed.filter(x=>slotIndex(x.time,slots)===si).map(x=>[x.time,eventBtn(x,holiday,n)])].sort((a,b)=>a[0].localeCompare(b[0]));
    return `<div class="cal-slot${ev.length?'':' is-empty'}" data-slot-date="${key}" data-slot="${si}" title="Add appointment · ${esc(sl.label)} ${slotLabel(sl.start)}–${slotLabel(sl.end)}">${ev.map(x=>x[1]).join('')}<span class="cal-slot-add" aria-hidden="true">+ ${slotLabel(sl.start)}</span></div>`}).join('');
   return `<div class="calendar-day${holiday?' is-holiday':''}${key===now?' is-today':''}"><strong>${i+1}</strong>${f.map(x=>`<span class="cal-fest${x.holiday?' holiday':''}" title="${esc(x.name)}${x.holiday?' · public holiday':''}">${esc(x.name)}</span>`).join('')}${gcalChips(n.filter(b=>b.allDay))}${untimed.map(x=>eventBtn(x,holiday,n)).join('')}<div class="cal-slots">${slotHtml}</div></div>`};
  // In the current month the list starts from today: past days stay on the grid only (owner request, 29 Oct 2026).
  const isCurrent=month===now.slice(0,7);
  const dates=[...new Set([...all.map(x=>x.date),...fests.map(x=>x.date),...na.keys()])].filter(key=>key.startsWith(month)&&(!isCurrent||key>=now)).sort();
  const list=dates.map(key=>{const {items,fests:f,na:n}=on(key),holiday=f.some(x=>x.holiday),d=new Date(key+'T12:00:00');
   return `<div class="cal-list-day${key===now?' is-today':''}"><div class="cal-list-date"><b>${WEEKDAY[d.getDay()]}</b> ${esc(formatDate(key).slice(0,5))}</div><div class="cal-list-rows">${f.map(x=>`<div class="cal-list-row"><span class="cal-fest${x.holiday?' holiday':''}">${esc(x.name)}</span>${x.holiday?'<small>Public holiday</small>':''}</div>`).join('')}${n.length?`<div class="cal-list-row">${gcalChips(n)}</div>`:''}${items.map(item=>`<div class="cal-list-row"><button class="link-button" ${open(item)}>${esc(text(item))}</button>${item.kind==='meeting'&&holiday?'<small class="cal-warn">On a public holiday · still on?</small>':''}${item.kind==='meeting'&&!holiday&&clashingEvent(n,item.time)?`<small class="cal-warn">Clashes with “${esc(clashingEvent(n,item.time).title||'Busy')}” in Google Calendar · still on?</small>`:''}</div>`).join('')}</div></div>`}).join('');
  body.innerHTML=`<div class="calendar-grid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=>`<strong class="weekday">${day}</strong>`).join('')}${Array.from({length:offset},()=>'<span class="calendar-blank"></span>').join('')}${Array.from({length:days},(_,i)=>cell(i)).join('')}</div><div class="calendar-agenda"><h3>${isCurrent?'Rest of this month':'This month'}</h3>${list||`<p class="muted">${isCurrent?'Nothing else this month.':'Nothing this month.'}</p>`}</div>`};
 const busy={month:null,days:new Map()},note=root.querySelector('#calendarBusyNote');
 const loadBusy=async()=>{const month=input.value;if(!/^\d{4}-\d{2}$/.test(month))return;const last=new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate();
  const r=await fetchBusy(month+'-01',`${month}-${String(last).padStart(2,'0')}`);if(input.value!==month||!root.isConnected)return;
  note.textContent=r.state==='ok'?`Blue entries are from your ${r.source} (${r.checkedAt?', '+new Date(r.checkedAt).toLocaleTimeString('en-SG',{hour:'numeric',minute:'2-digit'}):''}).`:r.state==='unlinked'?'':`Google Calendar not shown: ${r.message}`;
  if(r.state==='ok'){busy.month=month;busy.days=busyByDate(r.busy);render()}};
 body.addEventListener('click',event=>{if(event.target.closest('button,.cal-gcal'))return;const el=event.target.closest('[data-slot-date]');if(!el||!opts.onNew)return;const sl=calendarSlots(records)[Number(el.dataset.slot)];if(sl)opts.onNew({startsAt:`${el.dataset.slotDate}T${sl.start}`,durationMinutes:slotMinutes(sl)})});
 root.querySelector('#calendarSlots')?.addEventListener('click',()=>opts.onEditSlots());
 input.addEventListener('change',()=>{render();loadBusy()});render();loadBusy();
}
export function mountCommission(root,records,nameFor,onSave,onEdit,onSaveMany){
 const {rows,totals}=commissionSummary(records);
 const year=today().slice(0,4),period=today().slice(0,7),saved=records.find(row=>row.id===EARNINGS_SETTINGS_ID),summary=earningsSnapshot(records,year,saved||{}),ge=geReconciliationSnapshot(records,year);
 const known=v=>v==null?'Not recorded':money(v),hasGe=ge.rows.length>0;
 const paidValue=hasGe?ge.totals.paidCommission:summary.paid,goal=summary.annualGoal,goalPct=goal>0?Math.min(100,Math.round(paidValue/goal*100)):null;
 // Monthly chart: recognised and paid from dated GE statements; forecast from case reference scenarios. Never mixed.
 const monthKeys=Array.from({length:12},(_,i)=>`${year}-${String(i+1).padStart(2,'0')}`);
 const byMonth=monthKeys.map(month=>{const st=ge.rows.find(row=>row.period===month);const forecast=summary.cases.filter(row=>row.month===month).reduce((t,row)=>t+(referenceCommissionForecast(row).amount||0),0);return {month,recognised:st?.fyc??null,paid:st?.paidCommission??null,forecast:forecast||null}});
 const peak=Math.max(1,...byMonth.flatMap(m=>[m.recognised||0,m.paid||0,m.forecast||0]));
 const bar=(value,cls)=>value==null?'<i class="earn-bar empty"></i>':`<i class="earn-bar ${cls}" style="height:${Math.max(3,value/peak*100)}%" title="${money(value)}"></i>`;
 // Renewal outlook: reference scenarios only, mapped to calendar years from each issued case.
 const renewal={};for(const row of rows){let r;try{r=renewalReferenceForecast(row)}catch{continue}if(r.status!=='reference_scenario')continue;const issued=Number(String(row.month||year).slice(0,4));for(const item of r.years){const y=issued+item.commissionYear-1;renewal[y]=(renewal[y]||0)+item.amount}}
 const nextYears=[1,2,3].map(n=>Number(year)+n);
 const awardRecord=records.find(row=>row.id===AWARD_CRITERIA_ID),awards=awardProgress(awardRecord?.items||[],ge);
 root.innerHTML=`<div class="section-head"><div><h2>Performance &amp; Earnings</h2><p>${esc(year)} · private adviser view. Forecasts, recognised production and paid commission are kept separate.</p></div><div class="form-actions"><button class="secondary" id="commissionExport">Export CSV</button><button class="secondary" id="openGeImport" type="button">Import GE statement</button><button class="secondary" id="openReconcile" type="button">Reconcile GE statement</button><button class="primary" data-new="production">+ Case</button></div></div>
 <div class="ge-tabs" role="tablist" aria-label="Performance views"><button type="button" role="tab" data-earn-tab="earnings">Earnings</button><button type="button" role="tab" data-earn-tab="fees">Fees</button></div>
 <section class="card ge-fees" id="geFeesTab"></section>
 <div class="earn-summary">
  <div class="earn-card forecast"><small>FYC forecast · scenario</small><strong>${money(summary.forecast)}</strong><span>From adviser-entered reference rates on ${summary.caseCount} case(s). Never counted as earned.</span></div>
  <div class="earn-card recognised"><small>FYC recognised · official</small><strong>${hasGe?money(ge.totals.fyc):'Not recorded'}</strong><span>${hasGe?`FYP ${money(ge.totals.fyp)} · ${ge.rows.length} dated statement(s)`:'Reconcile a dated GE statement to record it.'}${summary.recognised?` · case entries ${money(summary.recognised)}`:''}</span></div>
  <div class="earn-card paid"><small>Commission paid</small><strong>${money(paidValue)}</strong><span>${hasGe?'From GE statements':'Case receipts recorded'}${hasGe&&summary.paid?` · case receipts ${money(summary.paid)}`:''}</span></div>
  <div class="earn-card cases"><small>New cases · ${esc(year)}</small><strong>${summary.caseCount}</strong><span>Life ${summary.counts.life} · A&amp;H ${summary.counts.ah} · regular ${summary.counts.regular} · single ${summary.counts.single}</span></div>
 </div>
 <section class="card ge-scorecard" id="geScorecard"></section>
 <section class="card commission-forecast" id="commissionForecast"></section>
 <div class="earn-grid">
  <section class="card earn-chart-card"><div class="home-card-head"><h3>Recognised vs paid · ${esc(year)}</h3><div class="earn-legend"><span><i class="recognised"></i>Recognised</span><span><i class="paid"></i>Paid</span><span><i class="forecast"></i>Forecast</span></div></div>
   <div class="earn-chart" role="img" aria-label="Monthly recognised FYC and paid commission from GE statements, with case forecasts">${byMonth.map(m=>`<div class="earn-col"><div class="earn-bars">${bar(m.recognised,'recognised')}${bar(m.paid,'paid')}${bar(m.forecast,'forecast')}</div><span>${new Date(m.month+'-01T00:00:00').toLocaleString('en-SG',{month:'short'})}</span></div>`).join('')}</div>
   ${hasGe||summary.forecast?'':'<p class="fine">Record a case or reconcile a statement to see the monthly picture.</p>'}</section>
  <section class="card"><div class="home-card-head"><h3>Annual target</h3><button type="button" class="quiet small" id="editGoals" aria-expanded="false">Edit</button></div>
   <div class="earn-target"><div><span>Paid vs goal</span><strong>${money(paidValue)} / ${goal?money(goal):'not set'}</strong></div><div class="earn-track"><i style="width:${goalPct??0}%"></i></div><small>${goal?`${goalPct}% · remaining ${money(summary.goalRemaining)} · based on ${esc(summary.goalPaidBasis)}`:'Set an annual paid goal to track progress.'}</small></div>
   <form id="earningsSettings" class="form-grid" hidden><label>Annual paid goal (S$)<input name="annualGoal" type="number" min="0" step="0.01" value="${summary.annualGoal}"></label><label>iFAST annual scenario (%)<input name="ifastAnnualPercent" type="number" min="1" max="3" step="0.1" value="${summary.ifastAnnualPercent}"></label><button class="primary full" type="submit">Save private goals</button></form>
   <p class="fine">Progress uses paid figures only, never forecasts.</p></section>
 </div>
 <div class="earn-grid three">
  <section class="card"><h3>Renewal outlook</h3><p class="fine">Reference scenarios from rates you entered on issued cases.</p><div class="list">${nextYears.map(y=>`<div class="list-row"><div><strong>${y}</strong></div><div><strong>${renewal[y]?money(Math.round(renewal[y]*100)/100):'—'}</strong></div></div>`).join('')}</div></section>
  <section class="card" id="salesGoalsCard"></section>
  <section class="card" id="awardsCard"><div class="home-card-head"><h3>Awards &amp; qualification</h3><button type="button" class="quiet small" id="addAward" aria-expanded="false">+ Criteria</button></div>${awards.length?`<div class="award-list">${awards.map(a=>`<div class="award-row"><div class="award-head"><strong>${esc(a.label)} · ${esc(a.year)}</strong><span class="pill ${a.met?'':'amber'}">${a.value==null?'Awaiting statement':a.met?'Met':`${a.percent}%`}</span></div><div class="earn-track"><i style="width:${a.percent??0}%"></i></div><small>${esc(AWARD_MEASURES.find(([k])=>k===a.measure)[1])}: ${a.value==null?'not recorded':a.measure==='persistency'?a.value+'%':a.measure==='eligible_cases'?a.value:money(a.value)} of ${a.measure==='persistency'?a.threshold+'%':a.measure==='eligible_cases'?a.threshold:money(a.threshold)} · ${a.remaining==null?'distance unknown until a statement is reconciled':a.met?'target met':`${a.measure==='persistency'?a.remaining+' points':a.measure==='eligible_cases'?a.remaining+' case(s)':money(a.remaining)} to go`} · source: ${esc(a.source)}</small><button type="button" class="quiet small" data-remove-award="${esc(a.id)}">Remove</button></div>`).join('')}</div>`:'<div class="empty-state"><span aria-hidden="true">🏆</span><p>No awards tracked yet. Tap + Criteria and copy the target from your official award schedule.</p></div>'}<form id="awardForm" class="form-grid" hidden><label>Award<select name="award">${AWARDS.map(a=>`<option>${a}</option>`).join('')}</select></label><label>Measure<select name="measure">${AWARD_MEASURES.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></label><label>Official threshold<input name="threshold" type="number" min="0" step="0.01" required data-affix="none"></label><label>Year<input name="year" inputmode="numeric" maxlength="4" value="${esc(year)}" required></label><label class="full">Source (schedule name and date)<input name="source" required maxlength="160"></label><label data-persistency-only hidden>Current persistency %<input name="currentPersistency" type="number" min="0" max="100" step="0.1"></label><p class="fine full" id="awardStatus" role="status"></p><div class="full form-actions"><button class="primary" type="submit">Save criteria</button></div></form><p class="fine">Progress counts only figures from your dated GE statements, never forecasts.</p></section>
  <section class="card"><h3>iFAST AUM scenario</h3><p class="fine">Dated, sourced valuations only${summary.ifastSourceDates.length?' · '+esc(summary.ifastSourceDates.join(', ')):''}.</p><div class="earn-target"><div><span>Sourced AUM</span><strong>${money(summary.ifastAum)}</strong></div><div><span>${summary.ifastAnnualPercent}% annual scenario</span><strong>${money(summary.ifastAnnualScenario)} / year</strong></div></div><p class="fine">A scenario you set, not an entitlement.</p></section>
 </div>
 <section class="card cases-card" style="margin-top:16px"><div class="home-card-head"><div><h3>Cases sold (${rows.length})</h3><p class="fine">Each policy you sold, its premium and the year-1 commission it should earn. Paid amounts come from your GE statements.</p></div></div>${(()=>{const sorted=rows.slice().sort((a,b)=>b.month.localeCompare(a.month));if(!sorted.length)return '<div id="commissionLog"><div class="empty-state"><span aria-hidden="true">📄</span><p>No cases yet. They appear when you import a GE statement or record a policy.</p></div></div>';
  const raw=new Map(records.map(r=>[r.id,r])),setup=commissionSetup(records),freq=new Map(FREQUENCIES.map(([k,l,m])=>[k,[l,m]]));
  const line=row=>{const r=raw.get(row.id)||{},f=freq.get(r.forecastFrequency),prem=Number(r.instalmentPremium)||row.production||null,yearly=prem&&f?(f[1]>=12||r.forecastFrequency==='single'?prem:prem*12/f[1]):null,sch=(setup.schedules||[]).find(x=>x.id===r.scheduleId),rate=sch?rateFor(sch,1):null,est=yearly!=null&&rate!=null?Math.round(yearly*rate)/100:row.expected||null;
   const title=String(row.title).replace(/\s*…\d+$/,''),ref=(String(row.title).match(/…(\d+)$/)||[])[1];
   return `<tr><td>${esc(formatDate(row.month+'-01').slice(3))}</td><td><b>${esc(title)}</b>${ref?`<small> …${esc(ref)}</small>`:''}</td><td>${esc(nameFor(row.clientId))}</td><td>${prem?`${money(prem)}${f?`<small> ${esc(f[0].toLowerCase())}</small>`:''}`:'<span class="muted">—</span>'}</td><td>${est!=null?`${money(est)}${rate!=null?`<small> (${rate}%)</small>`:''}`:'<span class="muted">—</span>'}</td><td>${row.received?money(row.received):'<span class="muted">—</span>'}</td><td><button type="button" class="quiet small" data-edit-production="${esc(row.id)}">Edit</button></td></tr>`};
  const head='<thead><tr><th>Month</th><th>Plan</th><th>Client</th><th>Premium</th><th>Year-1 commission</th><th>Paid</th><th></th></tr></thead>';
  return `<div class="table-wrap" id="commissionLog"><table class="data-table cases-table">${head}<tbody>${sorted.slice(0,8).map(line).join('')}</tbody></table>${sorted.length>8?`<details class="cases-more"><summary>Show all ${sorted.length} cases</summary><table class="data-table cases-table">${head}<tbody>${sorted.slice(8).map(line).join('')}</tbody></table></details>`:''}</div>`})()}</section>
 <dialog id="reconcileSheet" class="reconcile-sheet" aria-labelledby="reconcileTitle"><div class="sheet-head"><div><span class="eyebrow">ADVISER ONLY</span><h2 id="reconcileTitle">Reconcile a GE statement</h2></div><button type="button" class="icon-button" id="closeReconcile" aria-label="Close">×</button></div>
  <div class="reconcile-body"><p class="fine">Enter figures exactly as shown on a dated statement. Blank means unknown. Forecasts and case receipts are never overwritten.</p><label>Reporting month <input id="gePeriod" type="month" value="${period}"></label><form id="geActualForm" class="form-grid"></form><p id="geActualStatus" role="status" class="error"></p>
  <h3>Statements this year</h3><p><strong>Totals:</strong> FYC ${money(ge.totals.fyc)} · FYP ${money(ge.totals.fyp)} · eligible cases ${ge.totals.eligibleCases} · paid ${money(ge.totals.paidCommission)}</p><div class="list">${ge.rows.map(row=>`<div class="list-row"><div><strong>${esc(row.period)} · ${esc(row.source)}</strong><small>Source date ${esc(formatDate(row.sourceDate))} · ${row.audit?.length||0} correction(s) kept in history</small></div><div>FYC ${row.fyc==null?'unknown':money(row.fyc)} · paid ${row.paidCommission==null?'unknown':money(row.paidCommission)}</div></div>`).join('')||'<p class="muted">No GE statements entered for this year.</p>'}</div></div></dialog>
 <p class="fine">Expected commission is an adviser estimate. Reconcile with provider statements before relying on it. This screen is excluded from Client Presentation.</p>`;
 const scenarios=rows.filter(row=>row.forecast.status==='reference_scenario'||row.renewals.status==='reference_scenario');
 if(scenarios.length)root.querySelector('#commissionLog').insertAdjacentHTML('afterend',`<details class="earn-scenarios"><summary>Reference FYC scenarios · adviser only (${scenarios.length})</summary><p class="fine">Editable assumptions, not a verified GELS schedule or GEFA payout.</p>${scenarios.map(row=>`<p>${esc(row.title)} · ${row.forecast.status==='reference_scenario'?`FYP ${money(row.forecast.fyp)} × ${row.forecast.rate}% = ${money(row.forecast.amount)} first-year reference forecast`:''}${row.renewals.status==='reference_scenario'?` · future renewal assumption ${row.renewals.years.length} years × ${row.renewals.rate}% = ${money(row.renewals.total)}`:''}</p>`).join('')}</details>`);
 root.querySelector('#commissionExport').onclick=()=>{const blob=new Blob([commissionCsv(records,nameFor)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='alfred-commission-'+new Date().toISOString().slice(0,10)+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 root.querySelectorAll('[data-edit-production]').forEach(button=>button.onclick=()=>onEdit?.(button.dataset.editProduction));
 mountSalesGoals(root.querySelector('#salesGoalsCard'),{records,year,onSave});
 mountGeScorecard(root.querySelector('#geScorecard'),records,year);mountGeFees(root.querySelector('#geFeesTab'),records,year);
 const openImport=mountGeImport(root,{records,onSaveMany:onSaveMany||(async rows=>{for(const row of rows)await onSave?.(row)})});
 root.querySelector('#openGeImport').onclick=openImport;
 const showTab=tab=>{earningsTab=tab;for(const el of root.children){if(el.matches('.section-head,.ge-tabs,dialog'))continue;el.hidden=(tab==='fees')!==(el.id==='geFeesTab')}root.querySelectorAll('[data-earn-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.earnTab===tab)))};
 root.querySelectorAll('[data-earn-tab]').forEach(b=>b.onclick=()=>showTab(b.dataset.earnTab));showTab(earningsTab);
 mountCommissionForecast(root.querySelector('#commissionForecast'),{records,today:today(),nameFor,ge,onSave,onEdit,onSaveMany});
 const goals=root.querySelector('#earningsSettings'),editGoals=root.querySelector('#editGoals');
 editGoals.onclick=()=>{goals.hidden=!goals.hidden;editGoals.setAttribute('aria-expanded',String(!goals.hidden));if(!goals.hidden)goals.elements.annualGoal.focus()};
 goals.onsubmit=async event=>{event.preventDefault();const values=validateEarningsSettings(Object.fromEntries(new FormData(event.target)));await onSave?.({id:EARNINGS_SETTINGS_ID,kind:'form',category:'earnings_settings',title:'Private earnings settings',...values})};
 const awardForm=root.querySelector('#awardForm'),addAward=root.querySelector('#addAward');
 addAward.onclick=()=>{awardForm.hidden=!awardForm.hidden;addAward.setAttribute('aria-expanded',String(!awardForm.hidden))};
 {const m=awardForm.elements.measure,p=awardForm.querySelector('[data-persistency-only]');m.onchange=()=>{p.hidden=m.value!=='persistency'};m.onchange()}
 const saveAwards=items=>onSave?.({...(awardRecord||{}),id:AWARD_CRITERIA_ID,kind:'form',category:'award_criteria',title:'Private award criteria',items});
 awardForm.onsubmit=async event=>{event.preventDefault();try{const c=validateAwardCriterion(Object.fromEntries(new FormData(awardForm)));await saveAwards([...(awardRecord?.items||[]),c])}catch(error){root.querySelector('#awardStatus').textContent=error.message}};
 root.querySelectorAll('[data-remove-award]').forEach(b=>b.onclick=()=>saveAwards((awardRecord?.items||[]).filter(i=>i.id!==b.dataset.removeAward)));
 const sheet=root.querySelector('#reconcileSheet');
 root.querySelector('#openReconcile').onclick=()=>{sheet.showModal();periodInput.focus()};
 root.querySelector('#closeReconcile').onclick=()=>sheet.close();
 const periodInput=root.querySelector('#gePeriod'),actualForm=root.querySelector('#geActualForm');
 const drawActual=()=>{const previous=records.find(row=>row.id===GE_RECONCILIATION_PREFIX+periodInput.value)||{};const input=(name,label,type='number')=>`<label>${label}<input name="${name}" type="${type}" ${type==='number'?'step="0.01"':''} value="${esc(previous[name]??'')}"></label>`;
  actualForm.innerHTML=`<fieldset class="full reconcile-group"><legend>Statement</legend><div class="form-grid">${input('source','GE statement name / reference','text')}${input('sourceDate','Statement date','date')}</div></fieldset><fieldset class="full reconcile-group"><legend>Recognised production</legend><div class="form-grid">${input('fyc','Official FYC (S$)')}${input('fyp','Official FYP (S$)')}${input('eligibleCases','Official eligible cases')}${input('lifeProduction','Life production (S$)')}${input('ahProduction','A&H production (S$)')}${input('singlePremiumProduction','Single-premium production (S$)')}${input('regularPremiumProduction','Regular-premium production (S$)')}</div></fieldset><fieldset class="full reconcile-group"><legend>Paid and adjustments</legend><div class="form-grid">${input('adjustments','Adjustments / clawbacks (S$)')}${input('paidCommission','Commission actually paid (S$)')}</div></fieldset>${previous.id?`<fieldset class="full reconcile-group"><legend>Correction</legend><p class="fine">This month already has a statement. Corrections keep the earlier values in the audit history.</p>${input('correctionReason','Correction reason','text')}</fieldset>`:''}<div class="full form-actions"><button class="primary" type="submit">${previous.id?'Save correction':'Save statement figures'}</button></div>`;
  actualForm.elements.eligibleCases.step='1';actualForm.elements.source.required=true;actualForm.elements.sourceDate.required=true;if(actualForm.elements.correctionReason)actualForm.elements.correctionReason.required=true};
 periodInput.onchange=drawActual;drawActual();
 actualForm.onsubmit=async event=>{event.preventDefault();try{const input=Object.fromEntries(new FormData(actualForm));input.period=periodInput.value;const previous=records.find(row=>row.id===GE_RECONCILIATION_PREFIX+input.period);const row=geReconciliationChange(previous,input,input.correctionReason);await onSave?.(row)}catch(error){root.querySelector('#geActualStatus').textContent=error.message}};
}

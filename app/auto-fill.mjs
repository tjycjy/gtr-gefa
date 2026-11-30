// Auto-fill (owner request, 28 Oct 2026): "fill in as little as possible". Answers that follow from what is already
// recorded are filled in for the adviser: insurer and category from a known product name, payment dates from the
// start date and frequency, a meeting title from the client, and the next review after a completed review meeting.
// Only empty fields are filled; anything the adviser typed is kept.
import {catalogueProduct} from './products.mjs';
const STEP={monthly:1,bimonthly:2,quarterly:3,half_yearly:6,annual:12};
const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
const blank=v=>v===''||v==null;
export function addMonths(date,count){const [y,m,d]=date.split('-').map(Number),first=new Date(Date.UTC(y,m-1+count,1)),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();return `${first.getUTCFullYear()}-${String(first.getUTCMonth()+1).padStart(2,'0')}-${String(Math.min(d,last)).padStart(2,'0')}`}
const addDays=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);

// Products in the owner's book and common Singapore plans. Patterns are tried in order; the first match wins.
const PRODUCTS=[
 [/^great life advantage 4$/i,'Great Eastern','death'],[/^great wealth advantage 4$/i,'Great Eastern','investment'],
 [/^great invest advantage/i,'Great Eastern','investment'],[/^my protector/i,'Great Eastern','death'],
 [/^dependants'? protection scheme|^dps\b/i,'Great Eastern','death'],[/^pay assure/i,'Great Eastern','income_protection'],
 [/^great (protector active|accident care|golden protector)/i,'Great Eastern','accident'],
 [/^great supreme health|^supremehealth/i,'Great Eastern','hospital'],[/^great careshield|^careshield supreme/i,'Great Eastern','long_term_care'],
 [/^great /i,'Great Eastern',null],
 [/^aia healthshield|^healthshield gold/i,'AIA','hospital'],[/^prushield/i,'Prudential','hospital'],[/^(income )?incomeshield|^enhanced incomeshield/i,'Income / NTUC Income','hospital'],
 [/^singlife shield/i,'Singlife','hospital'],[/^raffles shield/i,'Raffles Health Insurance','hospital'],[/^hsbc life shield/i,'HSBC Life','hospital'],
 [/^careshield life$/i,null,'long_term_care'],[/eldershield|careshield/i,null,'long_term_care'],
 [/travel/i,null,'travel'],[/\bpet\b|dog|cat\b/i,null,'pet'],[/\bmotor\b|\bcar\b|vehicle|\bev\b/i,null,'motor'],[/\bmaid\b|helper|\bfdw\b/i,null,'maid'],
 [/\bhome\b|household contents|fire insurance/i,null,'home'],[/work injury|\bwica\b/i,null,'wica'],[/public liability|liability/i,null,'liability'],
 [/group (term|life|critical|disability)|\bgtl\b/i,null,'group_life'],[/group (hospital|medical|outpatient|dental|health)|\bghs\b/i,null,'group_health'],[/group (personal )?accident|\bgpa\b/i,null,'group_accident'],
 [/bizsupreme|business|office package|commercial/i,null,'business'],
 [/shield|hospital|health plan/i,null,'hospital'],[/personal accident|accident/i,null,'accident'],[/early ci|early critical/i,null,'eci'],
 [/critical illness|\bci\b/i,null,'ci'],[/term|whole life|life plan|protector/i,null,'death'],[/disability income|income protect/i,null,'income_protection'],
 [/endowment|savings|retire/i,null,'savings'],[/invest|ilp|link/i,null,'investment']];
export function productDefaults(name){
 const t=String(name||'').trim();if(!t)return {insurer:null,category:null,payment:null};
 const known=catalogueProduct(t);if(known)return {insurer:known.insurer,category:known.category,payment:known.payment};
 let insurer=null,category=null;
 for(const [re,ins,cat] of PRODUCTS)if(re.test(t)){insurer??=ins;category??=cat;if(insurer&&category)break}
 // General insurance is bought for a year (or one trip) at a time.
 return {insurer,category,payment:category==='travel'?'single':['pet','home','motor','maid','business','wica','liability','group_life','group_health','group_accident'].includes(category)?'annual':null};
}

// Next instalment on or after `today`, stepping from the first payment date by the frequency.
export function nextDueDate(first,frequency,today){
 const months=STEP[frequency];if(!iso(first)||!months)return null;
 if(first>=today)return first;
 const n=Math.ceil(((Number(today.slice(0,4))-Number(first.slice(0,4)))*12+Number(today.slice(5,7))-Number(first.slice(5,7)))/months);
 for(let i=Math.max(0,n-1);i<n+3;i++){const d=addMonths(first,i*months);if(d>=today)return d}
 return null;
}
// Limited pay: premiums stop the day before the term ends, so the schedule has exactly term × frequency instalments.
export function paymentEndFor(first,termYears){const t=Number(termYears);return iso(first)&&Number.isFinite(t)&&t>0?addDays(addMonths(first,Math.round(t*12)),-1):null}

// Fills the payment fields a policy can work out for itself. Returns the filled keys so the form can mark them.
export function policyAutofill(policy,{today,personName=''}={}){
 const p={...policy},filled=[];const set=(k,v)=>{if(blank(p[k])&&!blank(v)){p[k]=v;filled.push(k)}};
 const d=productDefaults(p.productName);set('insurer',d.insurer);
 const type=p.premiumType||'regular',start=iso(p.startDate)?p.startDate:null;
 if(type==='single')set('paymentDate',start);
 else{
  set('firstPaymentDate',start);
  const first=iso(p.firstPaymentDate)?p.firstPaymentDate:start;
  if(type==='limited')set('paymentEndDate',paymentEndFor(first,p.paymentTermYears));
  const next=nextDueDate(first,p.premiumFrequency,today);
  if(next&&(!iso(p.paymentEndDate)||next<=p.paymentEndDate))set('premiumDueDate',next);
 }
 set('payer',personName);
 return {policy:p,filled};
}

// "Annual review · Jane" from the category and client; empty when there is nothing to go on.
const TITLES={client_review:'Review',fact_find:'Fact-find',follow_up:'Follow-up'};
export function meetingTitle(category,clientName){const first=String(clientName||'').trim().split(/\s+/)[0];return first?`${TITLES[category]||'Meeting'} · ${first}`:''}
// After a completed review or fact-find, the next review falls due a year later (unless one is already set later).
export function reviewDueAfter(meeting,person){
 const date=String(meeting?.startsAt||'').slice(0,10);
 if(meeting?.status!=='Completed'||!['client_review','fact_find'].includes(meeting.category)||!iso(date))return null;
 const next=addMonths(date,12);return iso(person?.reviewDue)&&person.reviewDue>=next?null:next;
}
// A production case linked to a policy takes its product, premium basis, term and first-year premium from it.
export function caseFromPolicy(policy){
 if(!policy)return {};
 const months=STEP[policy.premiumFrequency],amount=Number(policy.premiumAmount),single=policy.premiumType==='single';
 return {productName:policy.productName||'',premiumBasis:single?'single':'regular',paymentTermYears:policy.premiumType==='limited'&&!blank(policy.paymentTermYears)?policy.paymentTermYears:'',
  fyp:blank(policy.premiumAmount)||!Number.isFinite(amount)?'':single?amount:months?Math.round(amount*12/months*100)/100:''};
}

// Premiums already recorded for the same product in the adviser's book (most recent first), so a product without a
// published rate table still gets a suggestion. Each comes with the insured's current age for comparison.
const normName=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function pastPremiums(records,productName,{today,excludePolicyId=null,limit=3}={}){
 const name=normName(productName);if(!name)return [];const out=[];
 for(const person of (records||[]).filter(r=>['client','lead'].includes(r.kind)&&!r.deletedAt))
  for(const p of person.policies||[]){if(p.id===excludePolicyId||normName(p.productName)!==name||p.premiumAmount===''||p.premiumAmount==null)continue;
   let age=null;if(iso(person.birthday)&&today){age=Number(today.slice(0,4))-Number(person.birthday.slice(0,4));if(today.slice(5,10)<person.birthday.slice(5,10))age--}
   out.push({amount:Number(p.premiumAmount),premiumType:p.premiumType||'regular',frequency:p.premiumFrequency||'',age,startDate:p.startDate||'',company:person.entityType==='company'})}
 const seen=new Set();return out.sort((a,b)=>b.startDate.localeCompare(a.startDate)).filter(r=>{const k=`${r.amount}|${r.frequency}|${r.premiumType}`;if(seen.has(k))return false;seen.add(k);return true}).slice(0,limit);
}

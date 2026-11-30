// Company clients (owner request, 28 Oct 2026): a business is a client with entityType 'company'. It has group and
// general insurance (group term, group hospital, WICA, public liability, property) instead of a personal fact-find,
// so its workspace shows business covers, renewals and the usual covers not yet recorded.
import {inPlanning} from './policy-state.mjs';
import {CATEGORY_NAMES} from './products.mjs';
import {premiumObligation} from './premium-obligations.mjs';

export const isCompany=person=>person?.entityType==='company';
// Covers most Singapore businesses review, in the order they usually come up.
export const COMPANY_COVERS=[
 ['wica','Work injury (WICA)','Required by law for employees doing manual work, and for others earning up to S$2,600 a month (MOM).'],
 ['group_health','Group hospital & medical','Hospital and surgical, outpatient and dental benefits for staff.'],
 ['group_life','Group term / CI','Death, disability and critical illness cover for staff.'],
 ['liability','Public liability','Claims by the public for injury or damage at the premises or from the business.'],
 ['business','Business / property','Fire, theft, money and business interruption (e.g. a BizSupreme package).'],
 ['group_accident','Group personal accident','Accident cover for staff, on and off duty.']];

// Covers not recorded for this company, for the weekly briefing and the company page.
export function companyGaps(person){
 const have=new Set((person.policies||[]).filter(inPlanning).map(p=>p.category));
 return COMPANY_COVERS.filter(([key])=>!have.has(key)).map(([,label])=>`No ${label.charAt(0).toLowerCase()+label.slice(1)} recorded`);
}

const money=v=>v==null?'Not recorded':'S$'+Number(v).toLocaleString('en-SG',{maximumFractionDigits:2});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dmy=d=>d?`${d.slice(8,10)}/${d.slice(5,7)}/${d.slice(0,4)}`:'';

// Summary cards and business covers for the company workspace (replaces the personal protection view).
export function companyOverviewHTML(person,today){
 const active=(person.policies||[]).filter(inPlanning);let yearly=0,known=true;const renewals=[];
 for(const p of active){try{const o=premiumObligation(p,today);if(o.annualized==null)known=false;else yearly+=o.annualized;if(o.nextDate)renewals.push({date:o.nextDate,product:p.productName})}catch{known=false}}
 renewals.sort((a,b)=>a.date.localeCompare(b.date));
 const byCat=new Map();for(const p of active){if(!byCat.has(p.category))byCat.set(p.category,[]);byCat.get(p.category).push(p)}
 const card=(key,label,note)=>{const rows=byCat.get(key)||[];return `<article class="card company-cover ${rows.length?'has':'missing'}" data-company-cover="${key}"><h4>${esc(label)}</h4>${rows.length?rows.map(p=>`<p><strong>${esc(p.productName||'Policy')}</strong><small>${esc(p.insurer==='Other'||p.insurer==='Other / Overseas'?p.otherInsurer:p.insurer)}${p.premiumAmount!=null&&p.premiumAmount!==''?` · ${money(p.premiumAmount)} ${p.premiumType==='single'?'single':p.premiumFrequency||''}`:''}${p.premiumDueDate?` · renews ${dmy(p.premiumDueDate)}`:''}</small></p>`).join(''):`<p class="fine">Not recorded with you. ${esc(note)}</p>`}</article>`};
 const others=[...byCat.keys()].filter(k=>!COMPANY_COVERS.some(([c])=>c===k));
 return `<div class="cockpit-summary company-summary"><div class="card"><small>POLICIES IN FORCE</small><strong>${active.length}</strong><span>${person.employeeCount!=null&&person.employeeCount!==''?`${esc(person.employeeCount)} employees`:'Employees not recorded'}</span></div><div class="card"><small>YEARLY PREMIUMS</small><strong>${active.length?known?money(Math.round(yearly*100)/100):'Some unknown':'None recorded'}</strong><span>${esc(person.industry||'Industry not recorded')}</span></div><div class="card"><small>NEXT RENEWAL</small><strong class="action-text">${renewals[0]?dmy(renewals[0].date):'Not scheduled'}</strong><span>${esc(renewals[0]?.product||'Add start dates to track renewals')}</span></div></div>
 <section class="card company-covers wide"><div class="home-card-head"><div><h3>Business covers</h3><p class="fine">${person.contactPerson?`Contact: ${esc(person.contactPerson)}${person.contactRole?' · '+esc(person.contactRole):''}${person.uen?' · UEN '+esc(person.uen):''}`:person.uen?'UEN '+esc(person.uen):'Add the contact person in Edit details.'}</p></div></div><div class="company-cover-grid">${COMPANY_COVERS.map(([k,l,n])=>card(k,l,n)).join('')}${others.map(k=>card(k,CATEGORY_NAMES[k]||k,'')).join('')}</div></section>`;
}

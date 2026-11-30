import {GENERAL_CATEGORIES} from './products.mjs';
// Progressive disclosure for the policy form (owner defect §1). Layout only: fields keep their names,
// values and handlers; collapsed sections still submit. Sections open when they already hold data.
const hasValue=el=>el.type==='checkbox'?el.checked:el.tagName==='SELECT'?!['','unverified'].includes(el.value):String(el.value||'').trim()!=='';
function section(form,anchor,summary,key){
 const details=document.createElement('details');details.className='full policy-more';details.dataset.more=key;
 details.innerHTML=`<summary>${summary}</summary><div class="form-grid"></div>`;anchor.before(details);return details;
}
export function progressivePolicyForm(form,names={},defaults={}){
 if(!form||form.dataset.progressive)return;form.dataset.progressive='1';
 // Other insurer only when the insurer is Other / Overseas (or a value was already stored).
 const insurer=form.elements.insurer,other=form.elements.otherInsurer?.closest('label');
 if(insurer&&other){const sync=()=>{other.hidden=!(/^other/i.test(insurer.value)||form.elements.otherInsurer.value)};insurer.addEventListener('input',sync);insurer.addEventListener('change',sync);sync()}
 // Product details for the chosen category.
 const detail=form.querySelector('#policyDetailFields');
 if(detail){const box=section(form,detail,'','product');box.querySelector('.form-grid').replaceWith(detail);
  const label=()=>{const hospital=form.elements.category.value==='hospital';box.querySelector('summary').textContent=hospital?`${names.hospital||'Hospital'} cover · hospital class, ward and rider`:`${names[form.elements.category.value]||'Product'} details · optional`;if(hospital||GENERAL_CATEGORIES.includes(form.elements.category.value)||[...detail.querySelectorAll('input,select,textarea')].some(hasValue))box.open=true;
   // A hospital plan has no sum assured; its cover is the class and ward above.
   const sa=form.elements.sumAssured?.closest('label');if(sa)sa.hidden=hospital&&!String(form.elements.sumAssured.value||'').trim()};
  form.elements.category.addEventListener('change',()=>queueMicrotask(label));label()}
 // Record-keeping fields.
 const record=['policyReference','payer','insuredPerson','sourceStatus'].map(n=>form.elements[n]?.closest('label')).filter(Boolean);
 if(record.length){const anchor=form.querySelector('label:has([name=notes])')||record.at(-1).nextSibling;const box=section(form,anchor,'Policy record details · reference, payer, insured person, source','record');box.querySelector('.form-grid').append(...record);if(record.some(l=>{const el=l.querySelector('input,select');return hasValue(el)&&el.value!==defaults[el.name]}))box.open=true}
}

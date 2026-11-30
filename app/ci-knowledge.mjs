// Ask G.T.R.: critical illness questions (owner, 17 Nov 2026: "is major head trauma inside the 73 CI?").
// Answers from CI_DATA (GE product summaries): which plans and riders cover an illness, at which stages, whether it is
// one of LIA's 37 standard definitions, and full lists per product.
import {CI_DATA} from './ci-data.mjs';

const norm=s=>String(s||'').toLowerCase().replace(/[’']/g,"'").replace(/open-heart/g,'open chest').replace(/[^a-z0-9' ]+/g,' ').replace(/\s+/g,' ').trim();
// Everyday words → the GE illness name.
const ALIASES=[['head trauma','major head trauma'],['head injury','major head trauma'],['brain injury','major head trauma'],['heart attack','heart attack of specified severity'],
 ['cancer','major cancer'],['stroke','stroke with permanent neurological deficit'],['kidney failure','end stage kidney failure'],['renal failure','end stage kidney failure'],
 ['liver failure','end stage liver failure'],['lung disease','end stage lung disease'],['dementia','alzheimer s disease severe dementia'],['alzheimer','alzheimer s disease severe dementia'],
 ['parkinson','idiopathic parkinson s disease'],['bypass','coronary artery by pass surgery'],['by-pass','coronary artery by pass surgery'],['cabg','coronary artery by pass surgery'],
 ['angioplasty','angioplasty and other invasive treatment for coronary artery'],['heart valve','open chest heart valve surgery'],['aorta','surgery to aorta'],
 ['transplant','major organ bone marrow transplantation'],['burns','major burns'],['blind','blindness irreversible loss of sight'],['deaf','deafness irreversible loss of hearing'],
 ['paralysis','paralysis irreversible loss of use of limbs'],['lupus','systemic lupus erythematosus with lupus nephritis'],['sle','systemic lupus erythematosus with lupus nephritis'],
 ['ms','multiple sclerosis'],['mnd','motor neurone disease'],['terminal illness','terminal illness'],['vegetative','persistent vegetative state apallic syndrome'],
 ['meningitis','severe bacterial meningitis'],['encephalitis','severe encephalitis'],['aplastic','irreversible aplastic anaemia'],['speech','irreversible loss of speech'],
 ['hiv','hiv due to blood transfusion and occupationally acquired hiv'],['pancreatitis','acute necrohemorrhagic pancreatitis'],['scoliosis','surgery for idiopathic scoliosis'],
 ['myasthenia','severe myasthenia gravis'],['colitis','severe ulcerative colitis'],['hepatitis','fulminant hepatitis'],['loss of independent','loss of independent existence']];
const ALL=(()=>{const m=new Map();for(const p of CI_DATA.products)for(const it of [...p.items,...(p.extras||[])])if(!m.has(norm(it.name)))m.set(norm(it.name),it.name);return m})();
const STAGES=new Map(Object.entries(CI_DATA.stages).map(([k,v])=>[norm(k),v]));
const stageOf=name=>STAGES.get(norm(name))||STAGES.get(norm(name).replace('open chest surgery to aorta','surgery to aorta'));

export function findIllness(text){
 const q=' '+norm(text)+' ';
 let best=null;for(const [k,name] of ALL)if(q.includes(' '+k+' ')&&(!best||k.length>best[0].length))best=[k,name];
 if(best)return best[1];
 for(const [a,target] of ALIASES)if(q.includes(' '+norm(a)+' ')){const hit=[...ALL].find(([k])=>k===norm(target)||k.includes(norm(target))||norm(target).includes(k));if(hit)return hit[1]}
 return null;
}
const findProduct=text=>{const q=norm(text);const keys=[['complete living care','Complete Living Care Rider 2'],['living care','Living Care Rider 2'],['ci advantage plus','GREAT CI Advantage Plus Rider'],
 ['ci advantage','GREAT CI Advantage Rider'],['top 3','GREAT Critical Cover: Top 3 CIs'],['gcc complete','GREAT Critical Cover Complete'],['critical cover complete','GREAT Critical Cover Complete'],['gcc','GREAT Critical Cover Complete'],
 ['e&i','Critical Illness Multiplier Rider (E&I)'],['e i','Critical Illness Multiplier Rider (E&I)'],['multiplier','Critical Illness Multiplier Rider'],['premium waiver','Premium Waiver Enhanced (CI) Rider'],['pwe','Premium Waiver Enhanced (CI) Rider']];
 const hit=keys.find(([k])=>q.includes(norm(k)));return hit?CI_DATA.products.find(p=>p.name===hit[1]):null};

export const isCiQuestion=text=>/\b(ci|cis|eci|critical illness(es)?|early stage|intermediate stage|late stage|severe stage)\b/i.test(String(text||''))||(!!findIllness(text)&&/\b(cover|covered|inside|include|included|claim|stage|list)\b/i.test(String(text||'')));

export function ciAnswer(text){
 if(!isCiQuestion(text))return null;
 const illness=findIllness(text),product=findProduct(text),num=(String(text).match(/\b(\d{2,3})\s*(?:ci|cis|critical)/i)||[])[1];
 const numNote=num&&!['37','52','53','3','120'].includes(num)?`Note: GE's lists have 52–53 critical illnesses (and CI Advantage Plus counts 120 across early, intermediate and late stages); LIA's standard list has 37. There is no ${num}-CI list in GE's documents.\n`:'';
 if(illness){
  const st=stageOf(illness),stageTxt=st?['early','intermediate','critical'].filter(k=>st[k]).join(', '):'critical (late) stage';
  const rows=CI_DATA.products.map(p=>{const it=p.items.find(x=>norm(x.name)===norm(illness));
   if(!it){const ex=(p.extras||[]).find(x=>norm(x.name)===norm(illness));return ex?`✓ ${p.name}: ${ex.kind} (${ex.pay})`:`✗ ${p.name}: not listed`}
   const when=p.coverage==='all'?(st?stageTxt:'late stage'):p.coverage==='early-intermediate'?'early / intermediate stage':p.coverage==='waiver'?'waives premiums':'late stage only';return `✓ ${p.name} (no. ${it.n}): ${when}`});
  const lia=CI_DATA.products.some(p=>p.items.some(x=>norm(x.name)===norm(illness)&&x.lia)),inMain=CI_DATA.products.some(p=>p.items.some(x=>norm(x.name)===norm(illness)));
  const head=inMain?`${illness}${lia?' is one of LIA\'s 37 standard critical illness definitions.':' is a GE-defined condition (not one of LIA\'s 37 standard definitions).'}\nStages GE covers it at (multi-stage plans): ${stageTxt}.`
   :`${illness} is not one of the main critical illnesses; some GE riders pay it as an extra (partial) benefit.`;
  return {text:`${numNote}${head}\n\n${rows.join('\n')}`,source:`GE product summaries in your library (${CI_DATA.asOf}); the policy wording decides cover`};
 }
 if(product)return {text:`${numNote}${product.name}: ${product.about}\n${product.items.length} conditions:\n${product.items.map(x=>`${x.n}. ${x.name}${x.lia?' *':''}`).join('\n')}${product.extras?.length?`\n\nExtra benefits:\n${product.extras.map(x=>`• ${x.name} (${x.kind}, ${x.pay})`).join('\n')}`:''}\n\n* = LIA standard definition`,source:product.source};
 return {text:`${numNote}Which illness or plan? For example "is major head trauma covered", "is angioplasty in Living Care Rider 2" or "list the CIs in GCC Complete".\nGE CI plans and riders: ${CI_DATA.products.map(p=>p.name).join(', ')}.`};
}

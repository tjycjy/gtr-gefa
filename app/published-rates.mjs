// Published Great Eastern premiums for products other than Shield (shield-rates.mjs), for a rough cost in the policy form.
// Owner, 28 Oct 2026: public Great Eastern sources only. The internal product packs (PIPs) are used to cross-check figures and
// are never bundled, because this app is served from a public host.
const round=n=>Math.round(n*100)/100;

export const PUBLISHED_RATES={
 gpa:{name:'GREAT Protector Active',
  source:'GREAT Protector Active brochure, information correct as at 26 Aug 2025 (premiums incl. GST, not guaranteed, same at every age)',
  url:'https://www.greateasternlife.com/content/dam/corp-site/great-eastern/sg/gels-ftrp-imc-cm/personal-accident/great-protector-active/gpa-web-brochure.pdf',
  plans:{Basic:325.99,Classic:529.72,Elite:865.89},
  riders:{'GREAT Protector Active Lifestyle Rider':127.53,'GREAT Protector Active Recovery Cash Rider':127.53}},
 // The public table was printed at 8% GST; Great Eastern's own page quotes S$256.15 for ages 31–35 (= 253.80 × 1.09 / 1.08),
 // so the table is moved to 9% GST. It matches the internal PIP table exactly.
 ghc:{name:'GREAT Hospital Cash',
  source:'Great Eastern Lifepedia "Hospital cash insurance plans" premium table, moved from 8% to 9% GST (Great Eastern quotes S$256.15 at 31–35, Plan A)',
  url:'https://www.greateasternlife.com/sg/en/personal-insurance/lifepedia/medical-coverage/elevate-your-coverage-game-with-hospital-cash-insurance-plans.html',
  gst:1.09/1.08,gshDiscount:0.2,renewalDiscount:0.05,plans:['Plan A','Plan B','Plan C','Plan D'],
  bands:[[1,5,[286.20,486.00,null,null]],[6,18,[151.20,256.50,null,null]],[19,30,[210.60,367.20,675.00,969.30]],[31,35,[253.80,432.00,810.00,1167.75]],
   [36,40,[272.70,459.00,870.75,1242.00]],[41,45,[291.60,492.75,924.75,1323.00]],[46,50,[321.30,526.50,1026.00,1478.25]],[51,55,[386.10,634.50,1235.25,1775.25]],
   [56,60,[515.70,877.50,1649.70,2376.00]],[61,65,[685.80,1174.50,2193.75,3152.25]],[66,70,[935.55,1590.30,2990.25,4306.50]],[71,75,[1212.30,2062.80,3874.50,5575.50]]]}
};

export const isHospitalCash=name=>/hospital\s*cash/i.test(String(name||''));
const isGpa=name=>/protector\s*active/i.test(String(name||''));

// Rough yearly premium options for one product: {product, options:[{label, annual}], notes, source, url}, or null when
// no public table covers it. `anb` = age next birthday; `hasShield` = the client already holds GREAT SupremeHealth.
export function publishedQuote({productName,anb,hasShield=false}){
 const name=String(productName||'');
 if(isGpa(name)&&!/rider/i.test(name)){
  const r=PUBLISHED_RATES.gpa,want=Object.keys(r.plans).find(p=>new RegExp(`\\b${p}\\b`,'i').test(name));
  const options=Object.entries(r.plans).filter(([p])=>!want||p===want).map(([p,annual])=>({label:p,annual}));
  return {product:r.name,options,notes:[`Each rider (Lifestyle, Recovery Cash) adds S$${Object.values(r.riders)[0].toFixed(2)} a year.`],source:r.source,url:r.url};
 }
 if(isHospitalCash(name)){
  const r=PUBLISHED_RATES.ghc,band=Number.isInteger(anb)?r.bands.find(([lo,hi])=>anb>=lo&&anb<=hi):null;
  if(!band)return Number.isInteger(anb)?{product:r.name,options:[],notes:['No published premium at this age (entry ages 1–75).'],source:r.source,url:r.url}:null;
  const want=r.plans.findIndex(p=>new RegExp(`\\b${p}\\b`,'i').test(name)),factor=r.gst*(hasShield?1-r.gshDiscount:1);
  const options=band[2].map((v,i)=>v==null||(want>=0&&i!==want)?null:{label:r.plans[i],annual:round(v*factor)}).filter(Boolean);
  const notes=[hasShield?'Includes the 20% GREAT SupremeHealth discount (only if the Shield plan started before this plan).':'Holders of GREAT SupremeHealth get 20% off.',
   'First-year premium; 5% renewal discount from year 2. Plans C and D start at age 19.'];
  return {product:r.name,options,notes,source:r.source,url:r.url};
 }
 return null;
}

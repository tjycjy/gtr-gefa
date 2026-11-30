// General insurance quote comparison (owner request, 17 Nov 2026: "change car quote comparison to all general").
// Pick a type (car, EV, maid, home, travel, PA, pet), pick each quote's insurer and plan. Great Eastern General plans are
// prefilled from their brochures (source + date kept); other insurers' figures are typed from their quote, because the
// library holds no brochures or wordings for them. Figures are illustrative; the policy wording decides cover.

import {CSS_RATES} from './careshield-rates.mjs';
import {LIFE_RATES} from './life-rates.mjs';
// GEFA's general insurers (GEFA GI Orientation Deck, Dec 25). The owner is getting ComGI; no licence flags in the UI.
export const INSURERS=[['GEG','Great Eastern General'],['AIG','AIG'],['Allied World','Allied World'],['Chubb','Chubb'],['EQ','EQ Insurance'],['Etiqa','Etiqa (Tiq)'],['HSBC Life (GI)','HSBC Life (GI)'],
 ['Liberty','Liberty'],['MSIG','MSIG'],['QBE','QBE'],['Sompo','Sompo'],['Tokio Marine','Tokio Marine'],['Delta','Delta Underwriting'],['Other','Other insurer (e.g. client\'s current)']];
const N='number',T='text';
// [key, label, input type, better: 'high' | 'low' | null]
const MOTOR_ROWS=[['premium','Premium (S$, after NCD, incl. GST)',N,'low'],['ncd','NCD %',N,null],['excess','Own damage excess (S$)',N,'low'],['workshop','Workshop',T,null],
 ['pa','Personal accident cover (S$)',N,'high'],['medical','Medical expenses (S$)',N,'high'],['towing','Towing (S$)',N,'high'],['windscreen','Windscreen excess (S$)',N,'low'],
 ['unnamed','Unnamed driver extra excess',T,null],['ncdProtector','NCD protector',T,null],['lou','Loss of use',T,null]];
export const GI_TYPES={
 motor:{label:'Car',icon:'🚗',subject:'Car (model, year)',rows:[...MOTOR_ROWS,['extras','Other benefits / notes',T,null]],
  plans:{'Drive and Save Plus':{source:'Drive and Save Plus brochure',workshop:'Authorised (excess waiver up to S$500 on 1st claim) or any workshop',pa:120000,medical:1000,towing:300,windscreen:100,
   unnamed:'S$2,500 if under 26 / over 69 / <3 yrs; else S$500',ncdProtector:'Optional (50% NCD)',lou:'Optional: S$80/day, up to 7 days',extras:'24/7 accident assistance SG, West Malaysia, S Thailand; extra 5% off for demerit-free drivers'}}},
 ev:{label:'Electric car',icon:'⚡',subject:'Car (model, year)',rows:[...MOTOR_ROWS,['charger','Private charging station (S$)',N,'high'],['homeFire','Home contents fire from charger (S$)',N,'high'],['shock','Electric shock outpatient (S$)',N,'high'],['extras','Other benefits / notes',T,null]],
  plans:{'GREAT EV Protect':{source:'GREAT EV Protect brochure, as at 1 Dec 2025',workshop:'Any workshop of your choice',pa:120000,medical:1000,towing:300,windscreen:100,
   unnamed:'S$2,500 if under 26 / over 69 / <3 yrs; else S$500',ncdProtector:'Optional (40% NCD and above)',lou:'Optional: S$80/day, up to 15 days',charger:5000,homeFire:20000,shock:1000,extras:'24/7 roadside assistance SG, West Malaysia, Thailand; third-party property up to S$5m'}}},
 maid:{label:'Maid',icon:'🧹',subject:'Helper (name, nationality)',rows:[['premium','Premium (S$, incl. GST)',N,'low'],['period','Cover period',T,null],['hospital','Hospital & surgical per year (S$)',N,'high'],['copay','Co-payment',T,null],
   ['paDeath','Accidental death / disability (S$)',N,'high'],['paMedical','Accident medical expenses (S$)',N,'high'],['repatriation','Repatriation (S$)',N,'high'],['guarantee','Insurance guarantee (MOM, S$)',N,'high'],
   ['wages','Wages, compensation & levy refund',T,null],['replacement','Ending employment & hiring a replacement (S$)',N,'high'],['grant','Special grant (S$)',N,'high'],
   ['employerLiability','Employer\'s liability (S$)',N,'high'],['thirdParty','Liability to third parties (S$)',N,'high'],['fidelity','Fidelity guarantee (S$)',N,'high'],['bond','Bond protector (optional)',T,null],['extras','Other benefits / notes',T,null]],
  plans:Object.fromEntries([['Nanny',0],['Silver',1],['Gold',2],['Platinum',3]].map(([p,i])=>[p,{source:'GREAT Maid Protect brochure, as at 26 Aug 2025',
   hospital:[60000,60000,60000,90000][i],copay:i<2?'Insurer pays first S$15,000, then 75% (employer 25%)':'No co-payment',paDeath:60000,paMedical:[2000,2000,3000,3000][i],repatriation:10000,
   guarantee:i?5000:'',wages:i?'S$35/day, up to 60 days':'Not covered',replacement:[null,350,350,500][i]??'',grant:[null,1000,1000,3000][i]??'',employerLiability:i?50000:'',thirdParty:i?50000:'',fidelity:i?5000:'',
   bond:i?'Optional: S$5,000 (excess S$250)':'Not available',extras:i?`Recuperation S$${i===3?30:20}/day (max 60 days); helper's belongings S$300`:'Physician S$150 per accident'}]))},
 home:{label:'Home',icon:'🏠',subject:'Property (address, type)',rows:[['premium','Premium (S$, incl. GST)',N,'low'],['basis','Claims basis',T,null],['building','Building & renovation (S$)',N,'high'],['contents','Contents (S$)',N,'high'],
   ['valuables','Valuables per item (S$)',N,'high'],['laptops','Laptops & computers in total (S$)',N,'high'],['phones','Mobile phones in total (S$)',N,'high'],['liability','Personal liability (S$)',N,'high'],
   ['familyPa','Family personal accident',T,null],['emergency','Home emergency (locksmith, plumber, electrician)',T,null],['removal','Household removal (S$)',N,'high'],['locks','Replacement locks & keys (S$)',N,'high'],['extras','Other benefits / notes',T,null]],
  plans:Object.fromEntries([['Premier',0],['Superior',1],['Standard (Tenant)',2],['Value',3]].map(([p,i])=>[p,{source:'GREAT Home Protect brochure, as at 9 Oct 2026',basis:i<3?'First loss, all risks':'First loss, named events (fire, burglary…)',
   building:[150000,60000,'',60000][i],contents:[50000,30000,40000,30000][i],valuables:[5000,2000,2000,2000][i],laptops:[3000,2000,2000,2000][i],phones:[2000,1000,1000,1000][i],liability:[1000000,500000,500000,500000][i],
   familyPa:'S$10,000 per person, up to S$50,000',emergency:i<3?'S$150 per event, up to 2 a year':'Not covered',removal:[10000,5000,5000,''][i],locks:[2000,1000,1000,500][i],
   extras:i===0?'Solar panels up to S$25,000; EV charger (landed) up to S$10,000; 10% off a 2-year plan':'10% off a 2-year plan'}]))},
 travel:{label:'Travel',icon:'✈️',subject:'Trip (where, dates)',rows:[['premium','Premium (S$, incl. GST)',N,'low'],['trip','Single trip or annual',T,null],['medicalOverseas','Overseas medical, adult under 70 (S$)',N,'high'],['medicalSg','Follow-up medical in Singapore (S$)',N,'high'],
   ['death','Accidental death / disability (S$)',N,'high'],['evacuation','Emergency medical evacuation (S$)',N,'high'],['cancellation','Trip cancellation (S$)',N,'high'],['disruption','Trip disruption (S$)',N,'high'],
   ['baggage','Baggage loss (S$)',N,'high'],['delay','Travel delay payout',T,null],['anyReason','Cancel for any reason',T,null],['preExisting','Pre-existing conditions',T,null],['extras','Other benefits / notes',T,null]],
  plans:Object.fromEntries([['Basic',0],['Gold',1],['Platinum',2]].map(([p,i])=>[p,{source:'GREAT TravelCare training slides (benefit overview, individual cover)',medicalOverseas:[100000,500000,1000000][i],medicalSg:[5000,15000,25000][i],
   death:[100000,250000,500000][i],evacuation:[200000,1000000,1000000][i],cancellation:[2000,10000,15000][i],disruption:[2000,10000,15000][i],baggage:[2500,5000,8000][i],delay:i===2?'Every 4 hours':'Every 6 hours',
   anyReason:i?`Cancel up to S$${[0,3000,6000][i].toLocaleString('en-SG')} (buy within 30 days of booking)`:'Not covered',preExisting:i?'Optional add-on (extra premium)':'Not covered',extras:i?'Leisure adventure activities covered':''}]))},
 pa:{label:'Personal accident',icon:'🏃',subject:'Person (occupation class)',rows:[['premium','Annual premium (S$, incl. GST)',N,'low'],['death','Accidental death / disability (S$)',N,'high'],['weekly','Temporary disability, weekly (S$)',N,'high'],['hospital','Daily hospital allowance (S$)',N,'high'],
   ['medical','Accident medical expenses (S$)',N,'high'],['physician','Physician (S$, S$50 excess)',N,'high'],['mobility','Mobility aid (S$)',N,'high'],['belongings','Personal belongings (S$)',N,'high'],['evacuation','Evacuation & repatriation (S$)',N,'high'],['funeral','Funeral expenses (S$)',N,'high'],['extras','Other benefits / notes',T,null]],
  plans:Object.fromEntries([['Plan A',0],['Plan B',1],['Plan C',2],['Plan D',3],['Child',4]].map(([p,i])=>[p,{source:'PA Supreme brochure, as at 17 Aug 2026',premium:[161.32,283.40,393.49,606.04,56.68][i],death:[100000,200000,300000,500000,25000][i],
   weekly:[100,200,300,500,''][i],hospital:[100,200,250,300,''][i],medical:[2000,4000,5000,7000,500][i],physician:150,mobility:1000,belongings:[200,300,400,500,''][i],evacuation:[50000,50000,50000,50000,25000][i],funeral:3000,
   extras:i<4?'Premium shown is occupation Class 1; Class 2–3 cost more':'Child premium as listed under Class 2'}]))},
 familypa:{label:'Family PA',icon:'👨‍👩‍👧',subject:'Family (who is covered)',rows:[['premium','Annual premium (S$, incl. GST)',N,'low'],['adultDeath','Accidental death, each adult (S$)',N,'high'],['childDeath','Accidental death, each child (S$)',N,'high'],
   ['adultMedical','Accident medical, each adult (S$)',N,'high'],['childMedical','Accident medical, each child (S$)',N,'high'],['hospital','Hospital cash',T,null],['weekly','Temporary disability, weekly (S$)',N,'high'],['children','How children are covered',T,null],['extras','Other benefits / notes',T,null]],
  plans:Object.fromEntries([['Plan A + Child',0],['Plan B + Child',1],['Plan C + Child',2],['Plan D + Child',3]].map(([p,i])=>[p,{source:'PA Supreme brochure, as at 17 Aug 2026',adultDeath:[100000,200000,300000,500000][i],childDeath:25000,adultMedical:[2000,4000,5000,7000][i],childMedical:500,
   hospital:`S$${[100,200,250,300][i]}/day (adults)`,weekly:[100,200,300,500][i],children:'Child plan, S$56.68 each a year',extras:`Each adult S$${[161.32,283.40,393.49,606.04][i]} a year (Class 1)`}]))},
 health:{label:'Health (expat / global)',icon:'🩺',subject:'Person (nationality, age)',rows:[['premium','Annual premium (S$, incl. GST)',N,'low'],['area','Area of cover',T,null],['annual','Annual limit (S$)',N,'high'],['ward','Ward / room',T,null],['outpatient','Outpatient',T,null],['deductible','Deductible / co-pay',T,null],['maternity','Maternity',T,null],['dental','Dental',T,null],['extras','Other benefits / notes',T,null]],plans:{},note:'GEG Prestige Global Health Options: type the figures from the GEARS quote (the library brochure is from 2019).'},
 motorcycle:{label:'Motorcycle',icon:'🏍️',subject:'Bike (model, cc, year)',rows:[...MOTOR_ROWS.filter(r=>!['windscreen','workshop'].includes(r[0])),['extras','Other benefits / notes',T,null]],plans:{},note:'Great Eastern General does not write motorcycles; China Taiping, Etiqa and Liberty (400cc+) do.'},
 golf:{label:'Golf',icon:'⛳',subject:'Golfer',rows:[['premium','Annual premium (S$, incl. GST)',N,'low'],['equipment','Golf equipment (S$)',N,'high'],['holeInOne','Hole-in-one (S$)',N,'high'],['liability','Third-party liability (S$)',N,'high'],['pa','Personal accident (S$)',N,'high'],['extras','Other benefits / notes',T,null]],plans:{},note:'Golf cover comes from Allied World, Liberty or MSIG.'},
 pet:{label:'Pet',icon:'🐾',subject:'Pet (name, breed, age)',rows:[['premium','Premium (S$, incl. GST)',N,'low'],['vet','Vet bills per year (S$)',N,'high'],['surgery','Surgery (S$)',N,'high'],['copay','Excess / co-payment',T,null],
   ['liability','Third-party liability (S$)',N,'high'],['death','Death / euthanasia (S$)',N,'high'],['ages','Entry age limits',T,null],['extras','Other benefits / notes',T,null]],
  plans:{},note:'Great Eastern General has no pet plan; compare Etiqa, MSIG or Liberty.'}
};

// Other insurers' plans, from their official public brochures (fetched 17 Nov 2026; source + version kept per plan).
export const OTHER_PLANS={
 maid:{MSIG:{source:'MSIG MaidPlus brochure (QMA141224); premium = 26 months, helper aged 50 and below',plans:Object.fromEntries([['Standard',0],['Classic',1],['Premier',2]].map(([p,i])=>[p,{premium:[585.33,644.19,728.12][i],period:'26 months',
   hospital:[60000,80000,120000][i],copay:'First S$15,000 no co-payment, then 25% (optional add-on cuts it to 10% or 0%)',paDeath:60000,paMedical:[1000,2000,3000][i],repatriation:[10000,15000,20000][i],guarantee:5000,
   wages:`S$30/day, up to ${[30,45,60][i]} days`,replacement:[500,500,750][i],grant:[2000,3000,3000][i],employerLiability:'Optional: S$300k–S$1m',thirdParty:[5000,10000,20000][i],bond:'Optional waiver of counter indemnity (S$54.50, excess S$250)',
   extras:`Alternative domestic help S$50/day up to ${[30,45,60][i]} days; termination expenses S$${[300,600,600][i]}`}]))}},
 travel:{
  MSIG:{source:'MSIG TravelEasy brochure (QTD051025B), single trip, individual',plans:Object.fromEntries([['Lite',0],['Standard',1],['Elite',2],['Premier',3]].map(([p,i])=>[p,{medicalOverseas:[50000,250000,500000,1000000][i],medicalSg:['Not covered',25000,50000,75000][i],
   death:[50000,150000,200000,500000][i],evacuation:[100000,1000000,1000000,1000000][i],cancellation:['Not covered',5000,10000,15000][i],disruption:[300,1000,2000,3000][i],baggage:[1000,3000,5000,7500][i],
   delay:i?`S$100 every 6 hours, up to S$${[0,500,1000,1500][i].toLocaleString('en-SG')}`:'Not covered',preExisting:'Not covered (separate TravelEasy Pre-Ex plan)',extras:i===0?'Lite: single return trips only; S$100 medical excess':''}]))},
  Etiqa:{source:'Tiq Travel brochure (as at 24 Sep 2024), single trip, individual',plans:Object.fromEntries([['Entry',0],['Savvy',1],['Luxury',2]].map(([p,i])=>[p,{medicalOverseas:[200000,500000,1000000][i],medicalSg:['Not covered',7500,10000][i],
   death:[150000,300000,500000][i],evacuation:[1000000,1500000,1800000][i],cancellation:[5000,5000,10000][i],disruption:[3000,3000,5000][i],baggage:[2000,2000,3000][i],delay:`S$50 every 3 hours, up to S$${i===2?500:300}`,
   preExisting:`Pre-Ex version: overseas medical up to S$${[75000,125000,150000][i].toLocaleString('en-SG')}`,extras:`Overseas hospital income S$200/day up to S$${[5000,10000,20000][i].toLocaleString('en-SG')}`}]))}},
 home:{
  MSIG:{source:'MSIG Enhanced HomePlus brochure (QHE120625)',plans:Object.fromEntries([['Standard',0],['Superior',1],['Ultimate',2]].map(([p,i])=>[p,{building:[75000,115000,150000][i],contents:[50000,80000,120000][i],liability:1000000,
   familyPa:`Accidental death S$${[20000,30000,30000][i].toLocaleString('en-SG')} each adult, S$${[10000,15000,15000][i].toLocaleString('en-SG')} each child`,emergency:'Emergency home assist covered',removal:'Up to 10% of contents + renovation sum insured',locks:[500,750,750][i],
   extras:'Building cover optional (up to sum insured); renovation limit shown in the building row'}]))},
  Etiqa:{source:'Tiq Home brochure (2025); you choose the sum insured within the range',plans:{'HDB':{building:'S$37,900–176,700 (renovation S$20k–180k)',contents:'S$15,000–120,000',valuables:'30% of contents',liability:500000,familyPa:'Add-on S$50,000 (age 70 and below)',emergency:'S$200, up to 4 times a year (3+ year plans)',removal:'Debris 10% of renovation',extras:'Emergency cash up to S$5,000 if home uninhabitable'},
   'Condo / landed':{building:'S$300,000–2,000,000 (renovation S$100k–1m)',contents:'S$50,000–150,000',valuables:'30% of contents',liability:1000000,familyPa:'Add-on S$50,000 (age 70 and below)',emergency:'S$200, up to 4 times a year (3+ year plans)',removal:'Debris 10% of renovation',extras:'Emergency cash up to S$5,000 if home uninhabitable'},
   'Tenant':{building:'Not available',contents:'S$15,000–120,000',valuables:'30% of contents',liability:500000,familyPa:'Not available',emergency:'S$200, up to 4 times a year (3+ year plans)',extras:'Emergency cash up to S$500 if home uninhabitable'}}}},
 pa:{MSIG:{source:'MSIG ProtectionPlus brochure (QPA191224); premium = applicant aged 59 and below, occupation group 1',plans:Object.fromEntries([['Silver',0],['Gold',1],['Platinum',2]].map(([p,i])=>[p,{premium:[125.35,212.55,354.25][i],death:[100000,150000,250000][i],
   weekly:[100,300,600][i],hospital:[50,100,200][i],medical:[1000,3000,5000][i],funeral:[3000,5000,10000][i],extras:`Permanent total disablement S$${[150000,225000,375000][i].toLocaleString('en-SG')}; medical includes TCM, dental and mobility aids`}]))}},
 familypa:{MSIG:{source:'MSIG ProtectionPlus brochure (QPA191224); premium = applicant + spouse, aged 59 and below, occupation group 1',plans:Object.fromEntries([['Silver',0],['Gold',1],['Platinum',2]].map(([p,i])=>[p,{premium:[238.17,403.85,673.08][i],adultDeath:[100000,150000,250000][i],
   childDeath:[10000,15000,25000][i],adultMedical:[1000,3000,5000][i],childMedical:[100,300,500][i],hospital:`S$${[50,100,200][i]}/day`,weekly:[100,300,600][i],children:'Up to 3 children FREE when you and your spouse enrol together',extras:''}]))}},
 pet:{
  MSIG:{source:'MSIG PawEasy brochure (PWE010425)',plans:Object.fromEntries([['PawPat',0],['PawRun',1],['PawPlay',2]].map(([p,i])=>[p,{vet:`Optional outpatient add-on S$${[1500,3000,5000][i].toLocaleString('en-SG')}`,surgery:[5000,10000,20000][i],copay:'S$200 per surgery, then 20% (enrolled before 5) or 40% (5–9)',
   liability:`Optional S$${[100,300,500][i]}k`,death:[200,300,400][i],ages:'16 weeks to 9 years',extras:'Optional chemotherapy (S$3k/6k lifetime) and pet boarding'}]))},
  Etiqa:{source:'Tiq Pet brochure (as at 31 Jul 2026)',plans:Object.fromEntries([['Pawsome',0],['Pawmazing',1],['Pawtastic',2],['Pawfect',3]].map(([p,i])=>[p,{vet:[500,1000,2500,3500][i],surgery:[2000,5000,10000,15000][i],copay:'S$200 deductible (S$50 for accidents), then 20% (enrolled before 4) or 30% (before 9)',
   liability:['Not covered',100000,250000,500000][i],death:['Not covered',250,350,500][i],ages:'From 8 weeks, up to 9 years',extras:`Lifetime limit S$${[10000,20000,30000,45000][i].toLocaleString('en-SG')}; congenital & hereditary covered`}]))}}
};
// Second batch (17 Nov 2026): official brochures and product pages. Merged into OTHER_PLANS below.
const P=(names,f)=>Object.fromEntries(names.map((n,i)=>[n,f(i)]));
const kf=n=>n.toLocaleString('en-SG');
const MORE_PLANS={
 golf:{
  MSIG:{source:'MSIG Golfer Insurance Application Form (Aug 2025)',plans:P(['Plan A','Plan B','Plan C'],i=>({premium:[54.50,87.20,109][i],equipment:[1000,3000,3000][i],holeInOne:[1000,1000,2000][i],liability:[300000,500000,500000][i],pa:[20000,50000,50000][i],
   extras:`Medical S$${[0,500,500][i]}; per club S$${[200,300,300][i]}; belongings S$${kf([1000,1000,1500][i])}; ages 16–70`}))},
  Liberty:{source:'Liberty GolfCare product page (read 17 Nov 2026)',plans:P(['Classic','Premier'],i=>({premium:[98.10,130.80][i],equipment:[3000,5000][i],holeInOne:['S$500 (S$750 with receipts)','S$750 (S$1,000 with receipts)'][i],liability:[250000,500000][i],pa:[50000,75000][i],
   extras:`Medical S$${kf([500,1000][i])}; per club S$${[300,500][i]}; S$50 excess; ${i?'evacuation S$250,000; ':''}not over age 75`}))}},
 motor:{MSIG:{source:'MSIG Private Motor brochure (QMX141224)',plans:P(['MotorMax','MotorMax Plus'],i=>({workshop:['MSIG authorised workshops','Any workshop'][i],pa:[20000,100000][i],medical:1000,windscreen:100,
   unnamed:'Extra S$3,000 if under 27 or new licence (other than policyholder)',ncdProtector:'Optional (30% NCD and above)',lou:i?'Transport allowance up to S$60/day':'',
   extras:i?'Loan protection up to S$100,000; lock & key S$250; drivers/passengers PA S$50,000 each':'Drivers/passengers PA S$10,000 each; third-party property S$5m'}))}},
 motorcycle:{Etiqa:{source:'Tiq ePROTECT motorcycle brochure (as at 12 Mar 2024)',plans:P(['Comprehensive','Third-party fire & theft','Third-party only'],i=>({excess:i===2?'':300,extras:'Third-party property up to S$500,000'+(i<2?'; theft overseas covered':'')}))}},
 maid:{
  AIG:{source:'AIG Domestic Helper Insurance page (read 17 Nov 2026), annual limits',plans:P(['Classic','Superior','Elite','Premier'],i=>({hospital:[60000,60000,100000,100000][i],copay:i%2?'No co-insurance':'20% co-insurance',paDeath:[60000,60000,100000,100000][i],
   paMedical:[1000,1000,2000,2000][i],repatriation:10000,guarantee:5000,wages:'S$30/day',replacement:200,thirdParty:100000,
   extras:`Employer's contents S$${kf([15000,15000,30000,30000][i])}; termination S$${[250,250,500,500][i]}; part-time help S$${[300,300,500,500][i]}`}))},
  Sompo:{source:'Sompo MaidEase brochure; premium = 26 months, helper 50 and below, insurance + letter of guarantee',plans:P(['Standard','Prestige','Prestige Plus'],i=>({premium:[580,865,1043][i],period:'26 months',hospital:[60000,70000,80000][i],
   copay:'First S$15,000 no co-payment, then 25% (optional waiver)',paDeath:[60000,70000,70000][i],paMedical:[2000,3000,4000][i],repatriation:10000,guarantee:5000,wages:`S$${i===2?40:30}/day, up to 60 days`,
   replacement:[300,500,500][i],grant:[2000,2500,3000][i],thirdParty:[5000,10000,20000][i],fidelity:['',3000,5000][i],bond:'Waiver of counter indemnity S$5,000 (excess S$250)',extras:`Recuperation S$${[20,30,30][i]}/day${i?'; dread disease S$2,500':''}`}))}},
 travel:{
  AIG:{source:'AIG Travel brochure (2025), single trip, individual',plans:P(['Essential','Enhanced','Elite'],i=>({medicalOverseas:[200000,1000000,2500000][i],medicalSg:[10000,25000,50000][i],death:[100000,200000,300000][i],evacuation:[500000,'Unlimited','Unlimited'][i],
   cancellation:[5000,10000,15000][i],disruption:[5000,10000,15000][i],baggage:[3000,5000,10000][i],delay:`S$100 every 6 hours, up to S$${kf([1000,2000,3000][i])}`,preExisting:'Repatriation for pre-existing conditions S$150,000',extras:i===2?'Golf protection up to S$1,500':''}))},
  Sompo:{source:'Sompo Travel brochure, single trip, per insured person',plans:P(['Essential','Superior'],i=>({medicalOverseas:[200000,400000][i],medicalSg:[5000,10000][i],death:[200000,500000][i],evacuation:[500000,800000][i],cancellation:[5000,10000][i],
   disruption:[5000,10000][i],baggage:1000,delay:`S$100 every 6 hours overseas, up to S$${kf([800,1200][i])}`,extras:`Overseas hospital allowance S$${[100,200][i]}/day`}))},
  'Tokio Marine':{source:'TM Xplora Plus brochure (Sep 2024), individual',plans:P(['Classic','Premier'],i=>({medicalOverseas:[300000,500000][i],medicalSg:[15000,25000][i],death:[200000,300000][i],evacuation:[500000,1000000][i],cancellation:[5000,10000][i],
   disruption:[7500,15000][i],baggage:[5000,7500][i],delay:`S$100 every 6 hours overseas, up to S$${kf([600,1000][i])}`}))}},
 home:{AIG:{source:'AIG Homes Essential product profile',plans:{'Homes Essential':{premium:75.76,building:'S$100,000 (complimentary)',contents:150000,liability:400000,familyPa:'S$20,000',emergency:'S$150 per service, 3 times a year',removal:'Alternative accommodation S$20,000',extras:'Contents + renovation S$150,000 combined; 5-year premium S$378.78'}}}},
 pa:{
  Liberty:{source:'Liberty PACare Plus Enhanced page (read 17 Nov 2026); premium = self, occupation class 1',plans:P(['Essential','Economy','Executive','Elite','Exclusive'],i=>({premium:[146.06,227.81,389.13,547.18,819.68][i],death:[50000,100000,200000,300000,500000][i],
   weekly:[50,100,200,300,500][i],hospital:[50,100,200,300,400][i],medical:[1000,3000,5000,7500,10000][i],physician:[100,400,500,750,1000][i],mobility:[500,1000,3000,5000,5000][i],evacuation:[500000,1000000,1000000,1000000,1000000][i],funeral:[1000,1000,2000,3000,4000][i],
   extras:`Double indemnity S$${kf([100000,200000,400000,600000,1000000][i])}; family support fund S$${kf([20000,30000,40000,50000,60000][i])}`}))},
  Sompo:{source:'Sompo PAStar brochure; premium = occupation class 1',plans:P(['Deluxe','Elite','Elite Plus','Elite Max'],i=>({premium:[196.20,316.10,720.49,1106.35][i],death:[100000,200000,500000,1000000][i],weekly:[300,500,1000,2000][i],
   hospital:[100,150,300,400][i],medical:[3000,4000,7000,7500][i],physician:i?'S$100/visit, S$600/accident':'S$50/visit, S$300/accident',mobility:[3000,4000,4000,4000][i],belongings:[300,400,400,400][i],evacuation:'S$50,000 per adult',
   extras:`Free child cover; family allowance S$${kf([2000,3000,3000,3000][i])}/month for 12 months`}))}},
 familypa:{
  Sompo:{source:'Sompo PAStar brochure; premium = each adult, occupation class 1',plans:P(['Deluxe','Elite','Elite Plus','Elite Max'],i=>({adultDeath:[100000,200000,500000,1000000][i],childDeath:[50000,100000,100000,100000][i],adultMedical:[3000,4000,7000,7500][i],
   hospital:`S$${[100,150,300,400][i]}/day`,weekly:[300,500,1000,2000][i],children:'Children covered FREE (50% of parent\'s sum insured)',extras:`Each adult S$${[196.20,316.10,720.49,1106.35][i]} a year`}))},
  Liberty:{source:'Liberty PACare Plus Enhanced page (read 17 Nov 2026); premium = self + spouse, class 1',plans:P(['Essential','Economy','Executive','Elite','Exclusive'],i=>({premium:[285.58,445.81,758.64,1064.93,1596.85][i],adultDeath:[50000,100000,200000,300000,500000][i],
   adultMedical:[1000,3000,5000,7500,10000][i],hospital:`S$${[50,100,200,300,400][i]}/day`,weekly:[50,100,200,300,500][i],children:'Child cover 30% of parent\'s sum insured (10% if one parent only)',extras:''}))}},
 pet:{Liberty:{source:'Liberty PetCare product page (read 17 Nov 2026)',plans:P(['Adogable','Ameowing','Furtastic','Ultipaw','Pawsh'],i=>({vet:[700,1500,3500,4000,5000][i],surgery:[2500,4000,11000,14000,18000][i],
   copay:'Surgery 20% (enrolled before 5) or 30% (before 9); non-surgical 50%; injury S$50 deductible',liability:[100000,250000,500000,500000,500000][i],death:[1000,2000,3000,5000,8000][i],
   extras:`Accidental injury S$${kf([700,1500,3500,5000,7000][i])}; theft (dogs) S$${kf([300,500,1500,2000,3000][i])}`}))}}
};
for(const [type,byInsurer] of Object.entries(MORE_PLANS))OTHER_PLANS[type]={...(OTHER_PLANS[type]||{}),...byInsurer};

// ---- Life (Great Eastern Life) — owner request 17 Nov 2026: same comparison for GE life plans, premiums worked out from the
// client's details where GE prints a rate table (accident plans). GLA4 / term / GWA / CI plans have no published rate table,
// so their premium is typed from the quotation.
export const LIFE_INSURERS=[['GELife','Great Eastern Life'],['Other','Other insurer (e.g. client\'s current)']];
export const CTX_DEFAULT={occClass:1,sumAssured:1000000,age:35,residency:'SCPR',gender:'M',smoker:'N',lifeSA:100000,usdSA:1000000,annualPremium:20000,monthlyBenefit:1000,wicaAdmin:0,wicaSales:0,wicaCleaner:0,wicaDriver:0};
// Client details a type can ask for; the comparison page draws these as inputs above the table.
export const CTX_FIELDS={occClass:['Occupation class','select',[[1,'Class 1 (office, indoor)'],[2,'Class 2 (supervisory, outdoor, light manual)'],[3,'Class 3 (manual, tools)']]],
 sumAssured:['Sum assured for Prestige PACare (S$1m–3.5m)','money'],age:['Age next birthday','number'],residency:['Residency','select',[['SCPR','Singaporean / PR'],['FOREIGNER','Foreigner']]],
 gender:['Gender','select',[['M','Male'],['F','Female']]],smoker:['Smoker','select',[['N','Non-smoker'],['S','Smoker']]],lifeSA:['Sum assured (S$)','money'],usdSA:['Sum assured (US$)','money'],annualPremium:['Annual premium (S$)','money'],monthlyBenefit:['Monthly benefit wanted (S$)','money'],
 wicaAdmin:['Annual earnings: management / admin (S$)','money'],wicaSales:['Annual earnings: outdoor sales (S$)','money'],wicaCleaner:['Annual earnings: office cleaners (S$)','money'],wicaDriver:['Annual earnings: dispatch / chauffeur (S$)','money']};
// AccidentCare Plus II rate card (PIP, 8 Jan 2026): annual premium per unit, by occupational class 1/2/3; independent of age.
const ACCP={death:[7.00,9.42,12.65],disable:[1.75,2.37,3.18],med:{2000:[55.88,66.53,91.80],3000:[61.13,72.75,100.05],5000:[69.23,83.10,114.53]},hosp10:[1.32,1.67,2.16],evac:[28.90,37.00,53.10]};
const accp=(sa,med,hosp)=>ctx=>{const c=Math.min(3,Math.max(1,Number(ctx.occClass)||1))-1,p=sa/10000*(ACCP.death[c]+2*ACCP.disable[c])+ACCP.med[med][c]+hosp/10*ACCP.hosp10[c]+ACCP.evac[c];
 return {premium:Math.max(60,Math.round(p*100)/100),extras:`Built from the ACCP II rate card for occupation class ${c+1}: death + major and other disablement S$${kf(sa)}, medical S$${kf(med)}, hospital S$${hosp}/day, evacuation S$50,000`}};
const PPAC=[10.85,14.63,19.63],PPAC_MED=[252.88,298.66,396.76];
const ppac=withMed=>ctx=>{const c=Math.min(3,Math.max(1,Number(ctx.occClass)||1))-1,sa=Math.min(3500000,Math.max(1000000,Number(ctx.sumAssured)||1000000));
 return {premium:Math.round((sa/10000*PPAC[c]+(withMed?PPAC_MED[c]:0))*100)/100,death:sa,mpd:sa,medical:withMed?20000:'Not included',extras:`Sum assured S$${kf(sa)} (S$1m–3.5m), occupation class ${c+1}; 5% renewal discount from year 2`}};
const LIFE_ROWS_ACC=[['premium','Annual premium (S$, incl. GST)',N,'low'],['death','Accidental death (S$)',N,'high'],['mpd','Major permanent disablement (S$)',N,'high'],['medical','Accident medical, per accident (S$)',N,'high'],
 ['hospital','Daily hospital cash (S$)',N,'high'],['weekly','Temporary disability, weekly',T,null],['fracture','Fractures / dislocations / burns (S$)',N,'high'],['ages','Who can buy',T,null],['extras','Other benefits / notes',T,null]];
Object.assign(GI_TYPES,{
 accident:{group:'life',label:'Accident plans',icon:'🛡️',subject:'Life assured (age, occupation)',ctx:['occClass','sumAssured'],rows:LIFE_ROWS_ACC,plans:{}}
});
OTHER_PLANS.accident={GELife:{source:'Great Eastern Life brochures / PIP in your library',plans:{
 ...P(['GREAT Protector Active · Basic','GREAT Protector Active · Classic','GREAT Protector Active · Elite'],i=>({source:'GREAT Protector Active brochure, as at 26 Aug 2025',premium:[325.99,529.72,865.89][i],death:[200000,500000,1000000][i],mpd:[600000,1500000,3000000][i],
  medical:[3000,4000,5000][i],weekly:'S$200 with Recovery Cash Rider (S$127.53 a year)',ages:'Ages 17–65 (juveniles 1–16: Basic only)',extras:'Lifestyle Rider S$127.53 a year; up to 150% payout for some events'})),
 ...P(['GREAT Golden Protector · Plan A','GREAT Golden Protector · Plan B','GREAT Golden Protector · Plan C'],i=>({source:'GREAT Golden Protector brochure, as at 29 Jan 2026',premium:[303.57,436.00,517.50][i],death:[30000,60000,90000][i],mpd:[45000,90000,135000][i],
  medical:[2000,3000,4000][i],hospital:[100,150,200][i],fracture:[8000,12000,25000][i],ages:'Age 40 and above (guaranteed acceptance)',extras:'3x payout on public transport, PMD or private car'})),
 ...P(['GREAT Junior Protector · Plan A','GREAT Junior Protector · Plan B','GREAT Junior Protector · Plan C'],i=>({source:'GREAT Junior Protector brochure, as at 1 Jan 2024',premium:[252.64,364.69,446.19][i],death:[25000,50000,100000][i],mpd:[37500,75000,150000][i],
  medical:[3000,6000,9000][i],hospital:[50,100,150][i],ages:'Children',extras:''})),
 'Prestige PACare · with medical':{source:'Prestige PACare brochure, as at 26 Aug 2025',calc:ppac(true),ages:'Renewable to age 75'},
 'Prestige PACare · without medical':{source:'Prestige PACare brochure, as at 26 Aug 2025',calc:ppac(false),ages:'Renewable to age 75'},
 'AccidentCare Plus II · S$100k':{source:'AccidentCare Plus II PIP (8 Jan 2026) rate card',death:100000,mpd:100000,medical:2000,hospital:50,calc:accp(100000,2000,50)},
 'AccidentCare Plus II · S$200k':{source:'AccidentCare Plus II PIP (8 Jan 2026) rate card',death:200000,mpd:200000,medical:3000,hospital:100,calc:accp(200000,3000,100)},
 'AccidentCare Plus II · S$500k':{source:'AccidentCare Plus II PIP (8 Jan 2026) rate card',death:500000,mpd:500000,medical:5000,hospital:150,calc:accp(500000,5000,150)}}}};
// ---- Health (life group): Shield + rider from the verified GE rate file, CareShield Supreme from its rate table.
const AWL=age=>age<=40?300:age<=70?600:900; // MediSave withdrawal limit for the private part of an Integrated Shield plan
const shieldCalc=(plan,rider)=>ctx=>{const r=ctx.shieldRates;if(!r)return {extras:'Loading Great Eastern premium rates…'};const age=String(Math.min(101,Math.max(1,Math.round(Number(ctx.age)||35)))),res=ctx.residency==='FOREIGNER'?'FOREIGNER':'SCPR';
 const gsh=r.gsh_new?.[res]?.[plan]?.[age],gtc=rider?r.gtc2_new?.[rider]?.[age]:0,msl=res==='SCPR'?r.medishield_life?.[age]??0:0;if(gsh==null)return {premium:'',extras:`${plan.replace('_',' ')} is not offered to ${res==='FOREIGNER'?'foreigners':'this residency'}`};
 const awl=AWL(Number(age)),fromMs=msl+Math.min(gsh,awl),cash=Math.max(0,gsh-awl)+(gtc||0),r2=v=>Math.round(v*100)/100;
 return {premium:r2(msl+gsh+(gtc||0)),msl,shield:gsh,rider:gtc||'No rider',medisave:r2(fromMs),cash:r2(cash),extras:`Age ${age} next birthday, ${res==='SCPR'?'Singaporean / PR':'foreigner'}; MediSave pays MediShield Life + up to S$${awl} of the Shield part; riders are cash only`}};
const cssCalc=col=>ctx=>{const age=Math.round(Number(ctx.age)||40)-1,g=ctx.gender==='F'?1:0,idx=col*2+g,mb=Math.max(100,Number(ctx.monthlyBenefit)||1000),full=CSS_RATES.full[age]?.[idx],disc=CSS_RATES.discounted[age]?.[idx];
 if(full==null)return {premium:'',monthlyBenefit:mb,extras:`Not available at entry age ${age} for this premium term (table covers ages 30–64; 20-year pay from 48, pay to 67 up to 47)`};
 const k=mb/100;return {premium:Math.round(full*k*100)/100,monthlyBenefit:mb,discount:'20% (perpetual discount, if eligible)',extras:`Entry age ${age} (last birthday), ${g?'female':'male'}; with the 20% perpetual discount S$${(Math.round(disc*k*100)/100).toLocaleString('en-SG')} a year`}};
Object.assign(GI_TYPES,{
 shield:{group:'life',label:'Hospital (Shield)',icon:'🏥',subject:'Life assured (age, residency)',ctx:['age','residency'],rows:[['premium','Total annual premium (S$)',N,'low'],['msl','MediShield Life (S$)',N,null],['shield','Integrated Shield part (S$)',N,'low'],
  ['rider','Rider (S$, cash)',N,'low'],['medisave','Paid from MediSave (S$)',N,'high'],['cash','Paid in cash (S$)',N,'low'],['ward','Ward / hospital',T,null],['extras','Other benefits / notes',T,null]],plans:{}},
 careshield:{group:'life',label:'Long-term care (CareShield)',icon:'🤝',subject:'Life assured (age, gender)',ctx:['age','gender','monthlyBenefit'],rows:[['premium','Annual premium (S$, before discount)',N,'low'],['monthlyBenefit','Monthly benefit (S$)',N,'high'],
  ['payTerm','Premium term',T,null],['extras','Other benefits / notes',T,null]],plans:{}}
});
const SHIELD_SRC='Great Eastern premium rates (GSH new business from 1 Nov 2025; GTC2 from 1 Apr 2026), incl. GST';
OTHER_PLANS.shield={GELife:{source:SHIELD_SRC,plans:{
 'GSH P Plus + GTC2 P':{ward:'Private hospitals',calc:shieldCalc('P_PLUS','P')},'GSH P Plus (no rider)':{ward:'Private hospitals',calc:shieldCalc('P_PLUS',null)},
 'GSH P Prime + GTC2 Prime':{ward:'Private, GE panel',calc:shieldCalc('P_PRIME','PRIME')},'GSH A Plus + GTC2 A':{ward:'Public, A ward',calc:shieldCalc('A_PLUS','A')},
 'GSH A Plus (no rider)':{ward:'Public, A ward',calc:shieldCalc('A_PLUS',null)},'GSH B Plus + GTC2 B':{ward:'Public, B1 ward',calc:shieldCalc('B_PLUS','B')},'GSH Standard':{ward:'Public, B1 ward (standard plan)',calc:shieldCalc('STANDARD',null)}}}};
OTHER_PLANS.careshield={GELife:{source:'GREAT CareShield Supreme premium rates (as of 1 Jan 2024)',plans:{
 'CareShield Supreme · pay to 67':{payTerm:'Pay to age 67',calc:cssCalc(1)},'CareShield Supreme · pay to 95':{payTerm:'Pay to age 95',calc:cssCalc(2)},'CareShield Supreme · 20 years':{payTerm:'20 years',calc:cssCalc(0)}}}};

// ---- Life protection, CI and savings: plan details from the GE brochures / PIPs; GE prints no rate table for these, so the
// premium comes from the quotation or benefit illustration.
const PROT_ROWS=[['premium','Annual premium (S$, from the quotation)',N,'low'],['sumAssured','Sum assured (S$)',N,'high'],['coverage','What it covers',T,null],['policyTerm','Policy term',T,null],
 ['premiumTerm','Premium term',T,null],['entryAge','Entry age',T,null],['riders','Riders',T,null],['extras','Other benefits / notes',T,null]];
const QUOTE_NOTE='GE does not print rate tables for these plans; type the premium from the quotation or benefit illustration.';
const ENDOW_ROWS=[['premium','Premium (S$)',N,'low'],['premiumTerm','Premium term',T,null],['policyTerm','Policy term',T,null],['guaranteed','Guarantee',T,null],['projected','Projected return / maturity',T,null],['payouts','Payouts',T,null],['extras','Other benefits / notes',T,null]];
const RETIRE_ROWS=[['premium','Premium (S$)',N,'low'],['premiumTerm','Premium term',T,null],['payoutStart','Payouts start',T,null],['payout','Payout',T,null],['payoutPeriod','Payout period',T,null],['guarantee','Guarantee',T,null],['extras','Other benefits / notes',T,null]];
Object.assign(GI_TYPES,{
 term:{group:'life',label:'Term',icon:'⏳',subject:'Life assured (age, smoker?)',rows:PROT_ROWS,plans:{},note:QUOTE_NOTE},
 wholelife:{group:'life',label:'Whole life',icon:'❤️',subject:'Life assured (age, smoker?)',ctx:['age','gender','smoker','lifeSA'],rows:[...PROT_ROWS.slice(0,2),['coi','Insurance charge, year 1 (S$, GE rate table)',N,'low'],['range','Premium range (charge → suggested)',T,null],...PROT_ROWS.slice(2)],plans:{},
  note:'GLA4 / GLA4 Plus are investment-linked: the insurance charge (from GE\'s rate table) is the minimum, and the premium is filled in at about double so the portfolio can grow. Change it to what the client will put in. Other plans\' premiums come from the quotation.'},
 income:{group:'life',label:'Disability income',icon:'🦽',subject:'Life assured (age, gender)',ctx:['age','gender','monthlyBenefit'],rows:[['premium','Annual premium (S$)',N,'low'],['monthlyBenefit','Monthly benefit (S$)',N,'high'],['coverage','Coverage term',T,null],['premiumTerm','Premium term',T,null],['extras','Other benefits / notes',T,null]],plans:{}},
 iul:{group:'life',label:'IUL / universal life',icon:'📈',subject:'Life assured (age)',ctx:['age','gender','smoker','usdSA'],rows:[['premium','Premium (from the illustration)',N,'low'],['sumAssured','Sum assured (US$)',N,'high'],['coi','Insurance charge, year 1 (US$, GE rate table)',N,'low'],['premiumTerm','Premium term',T,null],['crediting','Crediting rates',T,null],['guarantee','Guarantees',T,null],['extras','Other benefits / notes',T,null]],plans:{},
  note:'The insurance charge comes from GE\'s Prestige Legacy Index rate table (Region S, standard life); the premium is single or flexible and comes from the illustration.'},
 endowment:{group:'life',label:'Endowment / savings',icon:'🐷',subject:'Life assured (age)',rows:ENDOW_ROWS,plans:{},note:QUOTE_NOTE},
 investment:{group:'life',label:'Investment (ILP)',icon:'💰',subject:'Life assured (age)',rows:[['premium','Premium (S$)',N,'low'],['premiumTerm','Premium term',T,null],['welcomeBonus','Welcome bonus',T,null],['extraBonus','Additional welcome bonus',T,null],['funds','Funds',T,null],['protection','Protection',T,null],['extras','Other benefits / notes',T,null]],plans:{},note:'Type the premium and any campaign welcome bonus from the benefit illustration.'},
 retirement:{group:'life',label:'Retirement income',icon:'🌴',subject:'Life assured (age)',ctx:['annualPremium'],rows:RETIRE_ROWS,plans:{},note:'Lifetime Boost payouts are worked out from the annual premium; for the other plans type the premium and payouts from the illustration.'},
 ci:{group:'life',label:'Critical illness',icon:'🎗️',subject:'Life assured (age, smoker?)',rows:[['premium','Annual premium (S$, from the quotation)',N,'low'],['sumAssured','Sum assured (S$)',N,'high'],['coverage','What it covers',T,null],['claims','Claims',T,null],['policyTerm','Policy term',T,null],['premiumTerm','Premium term',T,null],['riders','Riders',T,null],['extras','Other benefits / notes',T,null]],plans:{},note:'Type the premium from the quotation; benefits are from the GE brochure and PIP.'}
});
const GL=(source,plans)=>({GELife:{source,plans}});
OTHER_PLANS.term=GL('GE brochures and product information packs in your library',{
 'GREAT Term 2':{source:'GREAT Term 2 brochure and PIP',coverage:'Death and terminal illness; TPD with TPD Benefit Rider 2; CI with Living Care Rider 2 / Complete Living Care Rider 2',policyTerm:'To age 65, 70, 75, 80 or 85',premiumTerm:'Same as policy term',entryAge:'1 to 75 (age next birthday)',
  riders:'TPD Benefit Rider 2, Living Care Rider 2, Complete Living Care Rider 2',extras:'Premiums vary with age, gender, term and smoking. GE\'s sample: male 35 (next birthday), non-smoker, cover to 85 with riders: S$2,325.15 a year before the bundle discount (S$2,208.90 after)'},
 'GREAT Term (Digital)':{source:'GREAT Term (Digital) PIP',coverage:'Death and terminal illness, with the compulsory TPD Benefit (Digital) rider',policyTerm:'6 years up to age 100',premiumTerm:'Same as policy term',extras:'Premium rates guaranteed and level; bought online'},
 'GoGreat Term Life':{source:'GoGreat Term Life PIP (14 Feb 2023)',coverage:'Death (accidental or not)',policyTerm:'Up to age 65',extras:'Premiums not guaranteed'}});
OTHER_PLANS.wholelife=GL('GE brochures and product information packs in your library',{
 'GREAT Life Advantage 4':{source:'GREAT Life Advantage 4 brochure and PIP',coverage:'Death, total & permanent disability, terminal illness; optional CI cover at early, intermediate and critical stages',policyTerm:'Whole of life',premiumTerm:'As chosen in the benefit illustration',
  riders:'GREAT CI Advantage Plus and other CI riders; premium waiver riders',extras:'Investment-linked (GreatLink Dynamic Portfolios); child cover up to S$20,000 per child; option to raise sum assured by up to S$50,000 without underwriting; partial withdrawals'},
 'GREAT Life Advantage 4 Plus':{source:'GREAT Life Advantage 4 Plus brochure',coverage:'Death, TPD and terminal illness for life; increase cover at 8 key life events',policyTerm:'Whole of life',riders:'GREAT CI Advantage Plus (all stages of CI)',extras:'Investment-linked (GreatLink Dynamic Portfolios); partial withdrawals'},
 'GREAT Life Multiplier':{source:'GREAT Life Multiplier brochure',coverage:'Death and terminal illness; age-related conditions (Alzheimer\'s / severe dementia, Parkinson\'s)',policyTerm:'Whole of life',riders:'Add-on critical illness riders',extras:'Participating; multiply cover 3, 5, 8 or 10 times until age 65, 75 or 85'},
 'Prestige Life Gold 4':{source:'Prestige Life Gold (SGD/USD) brochure',coverage:'Death and terminal illness, multiplied up to 3.15x (SGD) or 3.45x (USD) of sum assured to age 85; extendable to 100',policyTerm:'Whole of life',premiumTerm:'Single premium',extras:'Participating, non-guaranteed bonuses; SGD or USD'},
 'Prestige Wealth Legacy':{source:'Prestige Wealth Legacy brochure',coverage:'Whole life legacy plan with guaranteed cash value',policyTerm:'Whole of life',premiumTerm:'Single premium or limited pay',extras:'100% capital guarantee from end of year 7; no medical underwriting up to age 80'}});
// GLA4 / GLA4 Plus insurance charge for year 1 = rate per S$1,000 net sum assured per annum x sum assured / 1,000 (net sum
// assured is close to the full sum assured in year 1). Riders on the same sum assured add their own rate. Rates are not guaranteed.
const COI_COL=ctx=>(ctx.gender==='F'?2:0)+(ctx.smoker==='S'?1:0);
const coiCalc=(base,riders=[])=>ctx=>{const age=Math.min(99,Math.max(1,Math.round(Number(ctx.age)||35))),sa=Math.max(0,Number(ctx.lifeSA)||100000),col=COI_COL(ctx);
 const rate=t=>{const r=LIFE_RATES[t];if(!r)return null;for(let a=age;a>=1;a--)if(r[a])return r[a][col];return null};
 const parts=[base,...riders].map(t=>({t,r:rate(t)})),total=parts.reduce((s,p)=>s+(p.r||0),0);
 const name={gla4:'base plan',gla4plus:'base plan',ciAdv:'CI Advantage',ciAdvPlus:'CI Advantage Plus'};
 // ILP premium: the charge is the floor; the owner usually puts about double so the portfolio can grow (e.g. charge
 // S$2,927.50 → S$6,000 a year, S$500 a month). Suggested = 2x charge rounded up to S$500; editable.
 const coi=Math.round(total*sa/10)/100,suggest=Math.ceil(coi*2/500)*500,m=v=>'S$'+Math.round(v/12).toLocaleString('en-SG');
 return {sumAssured:sa,coi,premium:suggest,range:`S$${coi.toLocaleString('en-SG')} – S$${suggest.toLocaleString('en-SG')} a year (${m(coi)} – ${m(suggest)} a month)`,entryAge:`Age ${age} next birthday, ${ctx.gender==='F'?'female':'male'}, ${ctx.smoker==='S'?'smoker':'non-smoker'}`,
  extras:`Year-1 insurance charge per S$1,000: ${parts.map(p=>`${name[p.t]} S$${p.r??'—'}`).join(' + ')}; charges rise with age and are deducted from the policy account. ${OTHER_PLANS.wholelife.GELife.plans[base==='gla4'?'GREAT Life Advantage 4':'GREAT Life Advantage 4 Plus']?.extras||''}`}};
{const W=OTHER_PLANS.wholelife.GELife.plans,src='GLA4 / GLA4 Plus sample product summaries (rates of insurance charge)';
 W['GREAT Life Advantage 4'].calc=coiCalc('gla4');W['GREAT Life Advantage 4 Plus'].calc=coiCalc('gla4plus');
 W['GREAT Life Advantage 4 + CI Advantage']={...W['GREAT Life Advantage 4'],source:src,riders:'GREAT CI Advantage rider (same sum assured)',calc:coiCalc('gla4',['ciAdv'])};
 W['GREAT Life Advantage 4 + CI Advantage Plus']={...W['GREAT Life Advantage 4'],source:src,riders:'GREAT CI Advantage Plus rider (all stages, same sum assured)',calc:coiCalc('gla4',['ciAdvPlus'])};}
// LifeSecure disability income: premium per S$100 monthly benefit (PIP printed 24 Jun 2011, so check against a current quote).
const lsCalc=col=>ctx=>{const age=Math.round(Number(ctx.age)||35),g=ctx.gender==='F'?1:0,mb=Math.max(100,Number(ctx.monthlyBenefit)||1000),r=LIFE_RATES.lifesecure[age]?.[col*2+g];
 if(r==null)return {premium:'',monthlyBenefit:mb,extras:`Not in the rate table for entry age ${age} (table covers 1–55)`};return {premium:Math.round(r*mb)/100,monthlyBenefit:mb,extras:`Entry age ${age} next birthday, ${g?'female':'male'}; table printed 24 Jun 2011, so confirm with a current quote`}};
OTHER_PLANS.income=GL('LifeSecure PIP (premium per S$100 monthly benefit, as at 24 Jun 2011)',{
 'LifeSecure · lifetime cover, pay to 80':{coverage:'Lifetime',premiumTerm:'To age 80',calc:lsCalc(0)},
 'LifeSecure · cover to 65':{coverage:'To age 65',premiumTerm:'To age 65',calc:lsCalc(1)},
 'LifeSecure · cover to 80':{coverage:'To age 80',premiumTerm:'To age 80',calc:lsCalc(2)}});
// Prestige Legacy Index: monthly charge per USD 1,000 net sum assured by age LAST birthday; year 1 = rate x 12 x SA / 1,000.
const iulCalc=ctx=>{const anb=Math.round(Number(ctx.age)||45),alb=Math.min(120,Math.max(0,anb-1)),sa=Math.max(0,Number(ctx.usdSA)||1000000),col=COI_COL(ctx),r=LIFE_RATES.iul?.[alb]?.[col];
 if(r==null)return {sumAssured:sa,coi:'',extras:'No smoker rate under age 18'};
 return {sumAssured:sa,coi:Math.round(r*12*sa/10)/100,extras:`Age ${alb} last birthday, ${ctx.gender==='F'?'female':'male'}, ${ctx.smoker==='S'?'smoker':'non-smoker'}: US$${r} a month per US$1,000 (Region S, standard life; charges rise with age, not guaranteed). Split between index and fixed accounts (100/75/50/0%); automatic premium spread`}};
OTHER_PLANS.iul=GL('Prestige Legacy Index brochure and sample illustration',{'Prestige Legacy Index':{calc:iulCalc,premiumTerm:'Single premium, or flexible premiums for 5 or 10 years',crediting:'Index accounts with 0% p.a. floor; fixed account 4.20% p.a. in year 1, minimum 2.00% p.a.',
 guarantee:'Non-lapse guarantee for the first 5 years',extras:'Split between index and fixed accounts (100/75/50/0%); automatic premium spread'}});
OTHER_PLANS.endowment=GL('GE brochures and product information packs in your library',{
 'GREAT Flexi Cashback':{source:'GREAT Flexi Cashback brochure',premiumTerm:'10, 15 or 20 years',policyTerm:'Premium term + 5 years',guaranteed:'Guaranteed lump sum at maturity, plus potential bonus',payouts:'Guaranteed yearly cash payouts from end of year 2 (withdraw or accumulate)'},
 'GREAT Flexi Goal':{source:'GREAT Flexi Goal brochure',premiumTerm:'15 years',policyTerm:'20 years',guaranteed:'Capital guaranteed at maturity (15-year pay)',projected:'Up to 3% p.a. at maturity'},
 'GREAT Wealth Multiplier 3':{source:'GREAT Wealth Multiplier 3 brochure',premiumTerm:'5, 10 or 15 years, or single premium',guaranteed:'100% capital guarantee from end of year 10',projected:'Up to 8x total premiums paid'},
 'GREAT SP (24-month)':{source:'GREAT SP (24-month) PIP',premiumTerm:'Single premium',policyTerm:'24 months',guaranteed:'Yearly survival benefit as declared: 0.60% p.a. from 1 Nov 2026 (rate notice 166; GREAT Lifetime Payout Rider 1.50%, Lifetime Boost Rider maturity 3.25%)',extras:'Death / TPD 105% of single premium (entry age 1–80)'},
 'GREAT SP USD (36-month)':{source:'GREAT SP USD (36-month) PIP (11 Sep 2025)',premiumTerm:'Single premium (USD)',policyTerm:'36 months',guaranteed:'Maturity 100% of single premium',payouts:'3.38% of single premium at months 12, 24 and 36',extras:'Guaranteed issuance'},
 'GREAT Flexi Saver':{source:'GREAT Flexi Saver PIP (12 Jan 2024)',premiumTerm:'Single (min S$10,000) or regular (min S$2,400 a year)',guaranteed:'Capital guaranteed; minimum crediting rate 0% p.a.',extras:'Universal life; crediting rate declared on GE website; retention bonus 0.10% from year 2; guaranteed issuance'},
 'GREAT Index Income':{source:'GREAT Index Income brochure',premiumTerm:'Single premium',guaranteed:'100% capital at maturity (no partial surrenders)',payouts:'Yearly income linked to the UBS Multi Asset Engle SGD Index (non-guaranteed)'}});
OTHER_PLANS.investment=GL('GE brochures in your library',{
 'GREAT Wealth Advantage 4':{source:'GREAT Wealth Advantage 4 brochure',premiumTerm:'Choice of premium term (e.g. Choice 15)',welcomeBonus:'Up to 55% (depends on plan choice and annual premium)',extraBonus:'Loyalty Bonus and Premium Bonus when you stay invested',
  funds:'J.P. Morgan-managed Dynamic Portfolios or dividend funds',extras:'Premium holiday allowed; values depend on fund returns'},
 'GREAT Flexi Advantage':{source:'GREAT Flexi Advantage brochure',premiumTerm:'Single or recurrent single premium',funds:'Dividend-paying funds',protection:'Accidental death 105% of total premiums',extras:'Investment-linked, for retirement income'}});
OTHER_PLANS.retirement=GL('GE brochures in your library',{
 'GREAT Lifetime Payout 3':{source:'GREAT Lifetime Payout 3 brochure',premiumTerm:'3 years',payoutStart:'After 3.5 years',payout:'Monthly, up to 3.15% p.a., for life',guarantee:'100% protection on 3 years of premiums',extras:'Participating whole life; optional GREAT Lifetime Payout Rider'},
 'GREAT Retire Income':{source:'GREAT Retire Income brochure',premiumTerm:'5, 10, 15 or 20 years',payoutStart:'Age 56, 61, 66 or 71',payout:'Monthly; total up to 5.4x premiums paid',payoutPeriod:'10 or 20 years',guarantee:'Capital guaranteed',extras:'Extra 50% payout on loss of independence; death / TPD cover'},
 'GREAT Prime Rewards 3':{source:'GREAT Prime Rewards 3 brochure',premiumTerm:'Single premium',payoutStart:'After a 5-year accumulation',payout:'Annual payouts up to 1.47x single premium (up to 1.82x if reinvested)',payoutPeriod:'10, 15, 17 or 20 years',guarantee:'100% capital from end of year 5'},
 'Lifetime Boost':{source:'Lifetime Boost brochure',premiumTerm:'5 years',payoutStart:'End of policy year 3',payoutPeriod:'To policy year 100',
  // Payouts are a % of total premiums (brochure: S$20,000 x 5 = S$100,000 → S$2,300 a year from year 3, S$3,350 from year 9).
  calc:ctx=>{const ap=Math.max(0,Number(ctx.annualPremium)||20000),tot=ap*5,f=v=>'S$'+Math.round(v).toLocaleString('en-SG');
   return {premium:ap,payout:`${f(tot*0.023)} a year from year 3 (${f(tot*0.008)} guaranteed), up to ${f(tot*0.0335)} a year from year 9`,
    guarantee:ap>=20000?'Capital guaranteed from end of year 6 (annual premium S$20,000 and above); guaranteed maturity lump sum':'Capital guaranteed later for annual premiums under S$20,000 (see brochure); guaranteed maturity lump sum',
    extras:`Total premiums ${f(tot)}. Up to 2.30% p.a. (0.80% guaranteed) from year 3, boosted to up to 3.35% p.a. from year 9; optional Lifetime Boost Rider (single premium ${f(ap*4)}) pays the next 4 premiums; universal wealth transfer option`}}},
 'Prestige Life Rewards 5':{source:'Prestige Life Rewards Series brochure',premiumTerm:'Single premium',payout:'Monthly payouts for life (incl. non-guaranteed bonus)',guarantee:'Guaranteed surrender value of 80% of single premium (per brochure)',extras:'Payouts can pass to the next generation'},
 'Legacy Income (USD)':{source:'Legacy Income (USD) brochure',premiumTerm:'Single premium (USD)',payoutStart:'2nd policy year',payout:'Monthly, up to 4.20% p.a. of single premium',extras:'Participating; payouts can be reinvested; death and terminal illness cover'}});
OTHER_PLANS.ci={GELife:{source:'GREAT Critical Cover Series brochure and PIPs',plans:{
 'GREAT Critical Cover Complete':{coverage:'53 critical illnesses at early, intermediate and critical stage',claims:'Covers again beyond the first claim (Protect Me Again rider)',policyTerm:'To age 65 or 85',premiumTerm:'Full pay (same as policy term)',
  riders:'PMA COMPLETE rider; PWE (PMA CI) premium waiver',extras:'Non-participating term plan; premium depends on gender, smoking, sum assured, term and age'},
 'GREAT Critical Cover: Top 3 CIs':{coverage:'All stages of cancer, heart attack and stroke',claims:'Multiple claims across stages; PMA: Top 3 CIs rider covers 2 more claims',policyTerm:'To age 85',premiumTerm:'Full pay (same as policy term)',
  riders:'PMA: Top 3 CIs rider',extras:'Cancer, heart attack and stroke make up about 90% of CI claims in Singapore'}}}};

// ---- Business lines (need ComGI). GEG figures from its Aug 2025 proposal forms / training decks where printed; the rest
// are quoted per risk, so the rows are there to fill from each insurer's quote.
const BZP_RATES={wicaAdmin:0.0010,wicaSales:0.0025,wicaCleaner:0.0030,wicaDriver:0.0050};
const wicaCalc=ctx=>{const parts=Object.entries(BZP_RATES).map(([k,r])=>(Number(ctx[k])||0)*r),sum=parts.reduce((a,b)=>a+b,0),earn=Object.keys(BZP_RATES).reduce((a,k)=>a+(Number(ctx[k])||0),0);
 return {premium:earn?Math.max(30,Math.round(sum*100)/100):'',earnings:earn||'',rates:'Admin 0.10%, outdoor sales 0.25%, cleaners 0.30%, dispatch / chauffeur 0.50% of annual earnings (min S$30)',extras:'GEG BizSupreme WICA section; earnings up to S$500,000 in total'}};
const LIAB_ROWS=[['premium','Annual premium (S$)',N,'low'],['limit','Limit of liability (S$)',N,'high'],['excess','Excess / deductible (S$)',N,'low'],['territory','Territory / jurisdiction',T,null],['extensions','Key extensions',T,null],['extras','Other benefits / notes',T,null]];
const piPlans=(name,tiers,src)=>Object.fromEntries(tiers.flatMap(([tier,prices])=>[250000,500000,1000000].map((lim,i)=>[`${name} · ${tier} · S$${kf(lim)}`,{source:src,premium:prices[i],limit:lim,profession:tier}])));
Object.assign(GI_TYPES,{
 sme:{group:'biz',label:'SME package',icon:'🏪',subject:'Business (trade, address)',rows:[['premium','Basic annual premium (S$)',N,'low'],['contents','Contents & stock',T,null],['allRisks','All risks on contents',T,null],['bi','Business interruption',T,null],
  ['liability','Public liability (S$)',N,'high'],['money','Money',T,null],['glass','Plate glass (S$)',N,'high'],['extras','Other benefits / notes',T,null]],plans:{}},
 wica:{group:'biz',label:'WICA',icon:'👷',subject:'Company (staff count)',ctx:['wicaAdmin','wicaSales','wicaCleaner','wicaDriver'],rows:[['premium','Annual premium (S$)',N,'low'],['earnings','Annual earnings covered (S$)',N,null],['rates','Rates',T,null],['liability','Limits',T,null],['commonLaw','Common law liability',T,null],['extras','Other benefits / notes',T,null]],plans:{}},
 pl:{group:'biz',label:'Public liability',icon:'🏛️',subject:'Business (activity)',rows:LIAB_ROWS,plans:{}},
 productliab:{group:'biz',label:'Product liability',icon:'📦',subject:'Business (products sold)',rows:[...LIAB_ROWS.slice(0,4),['products','Products / turnover',T,null],...LIAB_ROWS.slice(4)],plans:{}},
 marine:{group:'biz',label:'Marine cargo',icon:'🚢',subject:'Shipment (goods, route)',rows:[['premium','Premium (S$)',N,'low'],['value','Sum insured / cargo value (S$)',N,'high'],['rate','Rate',T,null],['basis','Cover basis (ICC A / B / C)',T,null],['voyage','Single voyage or open policy',T,null],['excess','Excess (S$)',N,'low'],['extras','Other benefits / notes',T,null]],plans:{}},
 fire:{group:'biz',label:'Fire / property',icon:'🔥',subject:'Premises (address)',rows:[['premium','Annual premium (S$)',N,'low'],['building','Building (S$)',N,'high'],['contents','Contents / stock (S$)',N,'high'],['perils','Perils covered',T,null],['excess','Excess (S$)',N,'low'],['extras','Other benefits / notes',T,null]],plans:{}},
 fwmi:{group:'biz',label:'Foreign worker medical',icon:'🩹',subject:'Employer (number of workers)',rows:[['premium','Premium per worker (S$, incl. GST)',N,'low'],['inpatient','Inpatient & day surgery per year (S$)',N,'high'],['copay','Co-payment',T,null],['funeral','Funeral benefit (S$)',N,'high'],['pa','Personal accident, non-work (S$)',N,'high'],['extras','Other benefits / notes',T,null]],plans:{}},
 fwb:{group:'biz',label:'Foreign worker bond',icon:'📄',subject:'Employer (number of workers)',rows:[['premium','Premium per worker (S$)',N,'low'],['bond','Security bond (S$)',N,null],['indemnity','Counter-indemnity waiver',T,null],['extras','Other benefits / notes',T,null]],plans:{}},
 commmotor:{group:'biz',label:'Commercial vehicle',icon:'🚚',subject:'Vehicle (type, year)',rows:[...MOTOR_ROWS,['extras','Other benefits / notes',T,null]],plans:{}},
 car:{group:'biz',label:'Contractor\'s all risks',icon:'🏗️',subject:'Project (contract value, period)',rows:[['premium','Premium (S$)',N,'low'],['contract','Contract works value (S$)',N,'high'],['tpl','Third-party liability (S$)',N,'high'],['excess','Excess (S$)',N,'low'],['period','Period incl. maintenance',T,null],['extras','Other benefits / notes',T,null]],plans:{}},
 pi:{group:'biz',label:'Professional indemnity',icon:'⚖️',subject:'Professional (field)',rows:[['premium','Annual premium (S$, incl. GST)',N,'low'],['limit','Limit of liability (S$)',N,'high'],['profession','Profession / tier',T,null],['deductible','Deductible (S$)',N,'low'],['retro','Retroactive date',T,null],['extras','Other benefits / notes',T,null]],plans:{}},
 dno:{group:'biz',label:'Directors & officers',icon:'👔',subject:'Company (turnover)',rows:[['premium','Annual premium (S$)',N,'low'],['limit','Limit of liability (S$)',N,'high'],['retention','Retention (S$)',N,'low'],['extras','Other benefits / notes',T,null]],plans:{}},
 cyber:{group:'biz',label:'Cyber',icon:'💻',subject:'Company (turnover, records)',rows:[['premium','Annual premium (S$)',N,'low'],['limit','Limit (S$)',N,'high'],['deductible','Deductible (S$)',N,'low'],['extras','Other benefits / notes',T,null]],plans:{},note:'Delta Underwriting writes cyber on a referred basis; Delta\'s cyber deck is in your library.'},
 groupeb:{group:'biz',label:'Group PA / employee benefits',icon:'🧑‍🤝‍🧑',subject:'Company (headcount)',rows:[['premium','Premium per employee (S$)',N,'low'],['gtl','Group term life (S$)',N,'high'],['ghs','Group hospital & surgical',T,null],['gpa','Group personal accident (S$)',N,'high'],['outpatient','Outpatient (GP / specialist)',T,null],['extras','Other benefits / notes',T,null]],plans:{}},
 biztravel:{group:'biz',label:'Business travel',icon:'🧳',subject:'Company (travellers, trips a year)',rows:[['premium','Annual premium (S$)',N,'low'],['medicalOverseas','Overseas medical (S$)',N,'high'],['death','Accidental death (S$)',N,'high'],['evacuation','Emergency evacuation (S$)',N,'high'],['cancellation','Trip cancellation (S$)',N,'high'],['extras','Other benefits / notes',T,null]],plans:{},note:'GEG Biz Travel Supreme training decks are in your library.'}
});
OTHER_PLANS.sme={GEG:{source:'GEG BizSupreme proposal form (Aug 2025)',plans:{
 'BizSupreme Office · Standard':{premium:138,contents:'S$100,000 fire & extraneous perils (first loss)',allRisks:'Not applicable',bi:'S$25,000 (S$250/day, up to 100 days)',liability:500000,money:'S$5,000 in transit / on premises; S$500 in locked drawer',glass:5000,extras:'Optional WICA, building fire cover and top-ups'},
 'BizSupreme Office · Deluxe':{premium:179,contents:'Covered under all risks',allRisks:'S$100,000 (theft up to S$50,000)',bi:'S$25,000 (S$250/day, up to 100 days)',liability:500000,money:'S$5,000 in transit / on premises; S$500 in locked drawer',glass:5000,extras:'Optional WICA, building fire cover and top-ups'},
 'BizSupreme Education · Standard':{premium:232,extras:'See the BizSupreme Education proposal form for sums insured'},'BizSupreme Education · Deluxe':{premium:265,extras:'See the BizSupreme Education proposal form for sums insured'}}}};
OTHER_PLANS.wica={GEG:{source:'GEG BizSupreme proposal form (Aug 2025), WICA section',plans:{'WICA (BizSupreme rates)':{liability:'Statutory WICA limits',calc:wicaCalc}}}};
OTHER_PLANS.fwmi={GEG:{source:'GEG Foreign Worker Medical Insurance (Aug 2025)',plans:{
 'Plan 60':{premium:152.60,inpatient:60000,copay:'MOM co-payment; waiver +S$54.50 per worker',funeral:3000,pa:10000,extras:'Group size up to 50; subject to no claims in the last 3 years'},
 'Plan 100':{premium:261.60,inpatient:100000,copay:'MOM co-payment; waiver +S$54.50 per worker',funeral:3000,pa:10000,extras:'Subject to no claims in the last 3 years'}}}};
OTHER_PLANS.pi={GEG:{source:'GEG PI Supreme proposal forms (26 Aug 2025)',plans:{
 ...piPlans('Sports',[['Tier 1 (chess, darts, bridge, cuesports)',[436,545,763]],['Tier 2 (archery, badminton, bowling, tennis, yoga…)',[621.30,790.25,1062.75]],['Tier 3 (basketball, hockey, cycling, dance, softball…)',[763,981,1308]],['Tier 4 (martial arts, taekwondo…)',[926.50,1171.75,1635]]],'GEG PI Supreme for Sports (Individual), 26 Aug 2025'),
 ...piPlans('Medical & wellness',[['Group 1 (meditation, audiology, nutrition, psychology…)',[708.50,926.50,1090]],['Group 2 (chiropody, physio, podiatry, TCM without acupuncture)',[981,1308,1526]],['Group 3 (massage, reflexology…)',[1308,1635,2016.50]]],'GEG PI Supreme for Med Mal (Individual), 26 Aug 2025')}}};
// Business lines are quoted by GEG or the other GEFA insurers; the GEG dropdown is only offered where a GEG plan exists.

// Every type gets a discount row (GI promo codes, life campaign discounts).
for(const t of Object.values(GI_TYPES))if(!t.rows.some(r=>r[0]==='discount'))t.rows.push(['discount','Discount / promo code (e.g. 15% or S$30)',T,null]);
// Premium after a discount like "15%", "S$30" or "GE15 – 10%".
export function afterDiscount(premium,discount){const p=giNum(premium),d=String(discount||'');if(!Number.isFinite(p))return NaN;
 const pct=d.match(/(\d+(?:\.\d+)?)\s*%/);if(pct)return Math.round(p*(1-Number(pct[1])/100)*100)/100;
 // A dollar discount needs "S$" or a bare number; a code like "GE15" alone is not S$15 off.
 const amt=d.match(/S\$\s*(\d[\d,]*(?:\.\d+)?)/)||d.match(/^\s*(\d[\d,]*(?:\.\d+)?)\s*$/);return amt?Math.max(0,Math.round((p-Number(amt[1].replace(/,/g,'')))*100)/100):p}
export const insurersFor=type=>GI_TYPES[type]?.group==='life'?LIFE_INSURERS:INSURERS;
// Plans for one insurer and type: GEG from GI_TYPES, others from OTHER_PLANS.
export function insurerPlans(type,insurer){return insurer==='GEG'?{...(GI_TYPES[type]?.plans||{}),...(OTHER_PLANS[type]?.GEG?.plans||{})}:OTHER_PLANS[type]?.[insurer]?.plans||{}}
export function planFor(type,insurer,plan,ctx=CTX_DEFAULT,today=new Date().toISOString().slice(0,10)){const p=insurerPlans(type,insurer)[plan];if(!p)return null;const src=p.source||OTHER_PLANS[type]?.[insurer]?.source||'';
 const {calc,...rest}=p,promo=promoFor(type,insurer,plan,today);
 return {insurer,plan,...rest,...(calc?calc({...CTX_DEFAULT,...ctx}):{}),...(promo?{promo:promo.note,...(promo.discount?{discount:promo.discount}:{})}:{}),source:src}}
// GE promotions from the LifeHub Notice Board (read 18 Nov 2026; PDFs in ~/Documents/Great Eastern/1. Products - Life/_Notices & Launches/Notice Board Nov 2026).
// Each one stops showing after its end date. discount = what prefills the discount box; note = what to tell the client.
export const GE_PROMOS=[
 {type:'travel',insurer:'GEG',until:'2026-12-30',discount:'FLY45S – 45%',note:'Single trip bought online: 45% off (code FLY45S). Manual single trip 10% (10SGTC), annual plan 15% (FLY15A). Base plan only, not the pre-existing condition add-on. Notice 52, till 30 Dec 2026'},
 {type:'maid',insurer:'GEG',until:'2026-12-30',discount:'20MAID – 20%',note:'20% off with code 20MAID (helpers aged 50 and below only). Notice 45, till 30 Dec 2026'},
 {type:'home',insurer:'GEG',until:'2026-12-30',discount:'15HOME – 15%',note:'1-year plan 15% (15HOME); 2-year plan 10% embedded + 15% (25HOME). Notice 45, till 30 Dec 2026'},
 {type:'pa',insurer:'GEG',until:'2026-12-30',discount:'20%PSU – 20%',note:'PA Supreme 20% off (code 20%PSU). Notice 45, till 30 Dec 2026'},
 {type:'familypa',insurer:'GEG',until:'2026-12-30',discount:'20%PSU – 20%',note:'PA Supreme 20% off (code 20%PSU). Notice 45, till 30 Dec 2026'},
 {type:'ev',insurer:'GEG',until:'2026-12-30',note:'S$200 WOGIflex e-vouchers with every Comprehensive (any workshop) policy; not for policies bought through comparison sites. Notice 50, till 30 Dec 2026'},
 {type:'investment',insurer:'GELife',plan:/Wealth Advantage 4/,until:'2026-12-31',note:'Choice 15 with annual premium S$3,600–19,999: extra 20% campaign welcome bonus units; new-to-GE customers also get 5% cashback (PayNow/GIRO). Submit and in force by 31 Dec 2026, limited allocation'},
 {type:'iul',insurer:'GELife',plan:/Prestige Legacy Index/,until:'2026-12-31',note:'"Grow Your Legacy": single premium US$100k+ → 1% (cap US$10k); flexible premium US$6k–19,999 → 10%, US$20k+ → 15% (cap US$10k); paid by USD cheque. In force by 31 Dec 2026, limited allocation'},
 {type:'retirement',insurer:'GELife',plan:/Legacy Income/,until:'2026-12-31',note:'"Grow Your Legacy": single premium US$150k+ → 1% reward (cap US$10k), USD cheque. In force by 31 Dec 2026, limited allocation'}];
export function promoFor(type,insurer,plan,today=new Date().toISOString().slice(0,10)){
 return GE_PROMOS.find(p=>p.type===type&&p.insurer===insurer&&(!p.plan||p.plan.test(plan||''))&&today<=p.until)||null}
for(const t of new Set(GE_PROMOS.map(p=>p.type)))if(GI_TYPES[t]&&!GI_TYPES[t].rows.some(r=>r[0]==='promo'))GI_TYPES[t].rows.push(['promo','Current GE promotion',T,null]);
export const gePlan=(type,plan)=>planFor(type,'GEG',plan);
export const insurersWithPlans=type=>insurersFor(type).map(([c])=>c).filter(c=>Object.keys(insurerPlans(type,c)).length);
// Life types compare three different GE plans side by side; GI types start with three different insurers.
export function blankQuotes(type,ctx=CTX_DEFAULT){
 if(GI_TYPES[type]?.group==='life'){const names=Object.keys(insurerPlans(type,'GELife')),pick=names.length<=3?names:[0,3,6].map(i=>names[i]).filter(Boolean);const out=pick.map(n=>planFor(type,'GELife',n,ctx));while(out.length<3)out.push({insurer:'GELife'});return out.map(q=>({...q,type}))}
 const withPlans=insurersWithPlans(type);
 if(withPlans.length===1){const c=withPlans[0],out=Object.keys(insurerPlans(type,c)).slice(0,3).map(n=>planFor(type,c,n,ctx));while(out.length<3)out.push({});return out}
 const firsts=withPlans.slice(0,3).map(c=>planFor(type,c,Object.keys(insurerPlans(type,c))[0],ctx));while(firsts.length<3)firsts.push({});return firsts}
export const quoteName=q=>{const ins=[...INSURERS,...LIFE_INSURERS].find(([c])=>c===q.insurer);return [q.insurer==='Other'?q.otherName||'Other insurer':ins?.[1]||'',q.plan].filter(x=>String(x||'').trim()).join(' · ')};

// Ask G.T.R.: "tell me about Lifetime Boost" → the plan's details from the comparison data (any type, any insurer).
const plainName=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function planFacts(text){
 const q=' '+plainName(text)+' ';let best=null;
 const labels=Object.fromEntries([...INSURERS,...LIFE_INSURERS].map(([c,l])=>[c,plainName(c==='GELife'?'great eastern':l.split(' (')[0])]));
 for(const [type,t] of Object.entries(GI_TYPES))for(const insurer of Object.keys(labels))for(const plan of Object.keys(insurerPlans(type,insurer))){
  const base=plainName(plan.split(' · ')[0]);if(base.length<=3||!q.includes(' '+base+' '))continue;
  const named=q.includes(' '+labels[insurer]+' ')||(insurer==='GEG'&&/ (ge|geg|great eastern) /.test(q));
  // Tier names like "Premier" or "Gold" are shared by several insurers: only match them when the insurer is named.
  const generic=base.split(' ').length<=2&&!/^(great|prestige|lifetime|gsh|legacy|careshield|accidentcare|bizsupreme|drive|pa supreme)/.test(base);
  if(generic&&!named)continue;
  const score=base.length+(named?100:0);if(!best||score>best.score||(score===best.score&&plan.length<best.plan.length))best={type,insurer,plan,score}}
 if(!best)return null;
 const t=GI_TYPES[best.type],p=planFor(best.type,best.insurer,best.plan),fmt=v=>typeof v==='number'?v.toLocaleString('en-SG'):v;
 const lines=t.rows.filter(([k])=>p[k]!==''&&p[k]!=null&&k!=='discount').map(([k,label])=>`${label}: ${fmt(p[k])}`);
 return {text:`${quoteName(p)} (${t.label})\n${lines.join('\n')}${t.ctx?`\n\nWorked out for the default client details; change them in Tools → Plan comparison.`:''}`,source:p.source||''};
}
// Typed figures may carry commas or S$ ("1,200"); text like "Not covered" is not a number.
export const giNum=v=>{if(typeof v==='number')return v;const t=String(v??'').replace(/S\$|,|\s/g,'');return t!==''&&Number.isFinite(Number(t))?Number(t):NaN};
// Cheapest by premium, and the best value in each numeric row (higher or lower is better), across filled quotes.
// Life page (owner, 19 Nov 2026): each quote can be a different plan type (term vs whole life vs ILP vs IUL).
// One type → that type's rows. Mixed → every row the chosen types use, generic labels where they differ, and no
// "lowest premium" or ✓ marks (different products and currencies are not comparable on price).
const MIXED_LABEL={premium:'Premium (from the quotation / illustration)',sumAssured:'Sum assured'};
export function lifeView(quotes,fallback){
 const types=[...new Set(quotes.map(q=>q.type||fallback).filter(t=>GI_TYPES[t]))];
 if(types.length<=1)return GI_TYPES[types[0]||fallback];
 const rows=new Map();for(const ty of types)for(const [k,label,kind] of GI_TYPES[ty].rows)if(!rows.has(k))rows.set(k,[k,MIXED_LABEL[k]||label,kind,null]);
 return {group:'life',mixed:true,types,label:'Life plan',icon:'⇄',subject:'Life assured (age, smoker?)',rows:[['typeLabel','Plan type',T,null],...rows.values()],
  ctx:[...new Set(types.flatMap(ty=>GI_TYPES[ty].ctx||[]))],note:[...new Set(types.map(ty=>GI_TYPES[ty].note).filter(Boolean))].join(' ')};
}
// A row that the quote's own plan type does not have (e.g. "Funds" for a term plan).
export const rowApplies=(q,k)=>!q.type||k==='typeLabel'||GI_TYPES[q.type]?.rows.some(r=>r[0]===k);
export function compareGi(type,quotes){
 const t=typeof type==='object'?type:GI_TYPES[type],rows=t.rows,filled=quotes.filter(q=>quoteName(q)&&giNum(q.premium)>0);
 if(!filled.length||t.mixed)return {filled,cheapest:null,best:{}};
 const net=q=>afterDiscount(q.premium,q.discount);
 const cheapest=filled.reduce((a,b)=>net(b)<net(a)?b:a),best={};
 for(const [k,,type,better] of rows){if(type!==N||!better||k==='premium')continue;const v=filled.map(q=>giNum(q[k])).filter(Number.isFinite);if(v.length>1)best[k]=better==='high'?Math.max(...v):Math.min(...v)}
 return {filled,cheapest,best};
}

const escH=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function giSheet({type,client,subject,quotes,adviser,note,date=new Date()}){
 const t=typeof type==='object'?type:GI_TYPES[type],{filled,cheapest,best}=compareGi(t,quotes.map(q=>({...q,typeLabel:GI_TYPES[q.type]?.label||''})));
 const money=k=>t.rows.find(r=>r[0]===k)?.[2]===N&&!/%/.test(t.rows.find(r=>r[0]===k)[1]);
 const cell=(q,k)=>{const v=q[k];if(v===''||v==null||!rowApplies(q,k))return '—';const n=giNum(v),shown=money(k)&&Number.isFinite(n)?'S$'+n.toLocaleString('en-SG'):k==='ncd'&&Number.isFinite(n)?n+'%':escH(v);return best[k]!=null&&n===best[k]?`<b>${shown} ✓</b>`:shown};
 return `<!doctype html><html><head><meta charset="utf-8"><title>${escH(t.label)} insurance comparison${client?' – '+escH(client):''}</title><style>body{font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#1F2328;margin:32px}h1{font-size:22px;margin:0}p{color:#59606B}table{border-collapse:collapse;width:100%;margin-top:18px;font-size:13px}th,td{border:1px solid #E2E5EA;padding:8px;text-align:left;vertical-align:top}th{background:#F4F5F7;width:24%}.win{background:#E3F5EC}small{color:#59606B}@media print{body{margin:12mm}}</style></head><body>
 <h1>${t.icon} ${escH(t.label)} insurance comparison</h1><p>${client?'Prepared for '+escH(client)+' · ':''}${subject?escH(subject)+' · ':''}${date.toLocaleDateString('en-SG',{day:'numeric',month:'long',year:'numeric'})}</p>
 <table><tr><th></th>${filled.map(q=>`<th class="${q===cheapest?'win':''}">${escH(quoteName(q))}${q===cheapest?'<br><small>Lowest premium</small>':''}</th>`).join('')}</tr>
 ${t.rows.map(([k,label])=>`<tr><th>${escH(label)}</th>${filled.map(q=>`<td class="${q===cheapest&&k==='premium'?'win':''}">${cell(q,k)}</td>`).join('')}</tr>`).join('')}
 ${filled.some(q=>String(q.discount||'').trim())?`<tr><th>Premium after discount</th>${filled.map(q=>`<td class="${q===cheapest?'win':''}"><b>S$${afterDiscount(q.premium,q.discount).toLocaleString('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2})}</b></td>`).join('')}</tr>`:''}</table>
 ${note?`<p><b>Recommendation:</b> ${escH(note)}</p>`:''}<p><small>${filled.filter(q=>q.source).map(q=>`${escH(quoteName(q))}: ${escH(q.source)}.`).join(' ')} Other figures as quoted by each insurer on the date above. Brochure figures are a summary; the policy wording decides cover. ${t.group==='life'?'Premiums are not guaranteed; the benefit illustration and policy contract apply.':'No free-look period applies to general insurance; premium must be paid before cover starts.'}${adviser?' Prepared by '+escH(adviser)+'.':''}</small></p></body></html>`;
}

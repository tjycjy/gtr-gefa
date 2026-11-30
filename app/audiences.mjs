// Client groups (5 Nov 2026: "tags ... motorcyclist rider ... sort by motorcyclist then all of them will pop up ... news about
// motorcyclist ... alfred will know what group i need to reach out to"). Pure functions; runs on the device with the unlocked vault.
// TAGS the owner ticks on the client page. SMART groups are worked out from birthday, sex, family and work fields.
// NEWS_GROUPS is the fixed list Claude Haiku may put on a public headline (tools/alfred_feeds.py AUDIENCES must match it);
// matching a headline's groups to clients happens here, so no client record ever leaves the device.
import {ageOn} from './client-insights.mjs';
import {sgFestivals} from './sg-festivals.mjs';
import {itemTags} from './life-details.mjs';

export const TAGS=[
 ['motorcyclist','Motorcyclists','🏍️'],['driver','Car owners','🚗'],['cyclist','Cyclists & PMD users','🚴'],['gig_worker','Delivery & gig workers','🛵'],
 ['outdoor_worker','Outdoor & manual workers','👷'],['healthcare_worker','Healthcare workers','🩺'],['golfer','Golfers','⛳'],['diver','Divers & water sports','🤿'],
 ['sports','Active & sporty','🏃'],['traveller','Frequent travellers','✈️'],['smoker','Smokers','🚬'],['pet_owner','Pet owners','🐶'],['helper','Employs a domestic helper','🧹'],
 ['homeowner','Homeowners','🏠'],['property_investor','Property investors','🏢'],['investor','Investment gurus','📈'],['crypto','Crypto holders','🪙'],
 ['legacy','Legacy planning','📜'],['estate','Estate planning (will, LPA)','🏛️'],['expecting','Pregnant / expecting','🤰'],['caregiver','Caring for elderly parents','🧓'],
 ['health_condition','Has a health condition','💊']];
// what the owner plans to offer someone (prospect or client), e.g. IUL → a "To offer: IUL" call list
export const OFFERS=[
 ['iul','IUL','📈'],['careshield','CareShield supplement','🛡️'],['ci','Critical illness','🎗️'],['eci','Early critical illness','🩺'],['accident','Personal accident','🩹'],
 ['hospital','Hospital plan (IP)','🏥'],['term','Term life','⏳'],['whole_life','Whole life','🏛️'],['savings','Savings / endowment','💰'],['ilp','Investment (ILP)','📊'],
 ['retirement','Retirement income','🌅'],['legacy_plan','Legacy / estate plan','📜'],['disability','Disability income','♿'],['maternity','Maternity / child plan','👶'],['business','Business / group cover','🏢']];
export const SMART=[
 ['female','Women','👩'],['male','Men','👨'],['mother','Mothers','🤱'],['father','Fathers','👨‍👧'],['parent','Parents','👪'],['young_kids','Parents of young kids','🧸'],
 ['married','Married','💍'],['single','Single','🙋'],['age_u21','Under 21','🧒'],['young_adult','20s','🎓'],['age_30s','30s','3️⃣'],['age_40s','40s','4️⃣'],['age_50s','50s','5️⃣'],['age_60p','60+','6️⃣'],
 ['turning_30','Turning 30 (CareShield)','🎂'],['turning_40','Turning 40 soon','🎂'],['turning_50','Turning 50 soon','🎂'],['turning_55','Turning 55 (CPF)','🎂'],['turning_65','Turning 65 soon','🎂'],
 ['birthday_soon','Birthday in the next 2 weeks','🎈'],['fest_cny','Chinese New Year soon','🧧'],['fest_raya','Hari Raya soon','🌙'],['fest_deepavali','Deepavali soon','🪔'],
 ['race_chinese','Chinese','🏮'],['race_malay','Malay','🕌'],['race_indian','Indian','🪷'],['race_eurasian','Eurasian','🌏'],['race_other','Other race','👤'],
 ['near_retirement','Near retirement (55–64)','🌅'],['retiree','Retirees','🏖️'],['self_employed','Self-employed & business owners','💼'],['birthday_month','Birthday this month','🎉']];
// One fact, one place (5 Nov 2026: "do not allow me fill up something twice"): these groups come from fields the client page
// already has, so they are never ticked by hand. The picker shows them ticked and greyed out, with where they came from.
export const AUTO_ONLY=new Set(['smoker','legacy']);  // only ever worked out (Smoking status, planning goals), never shown as a tick box
const OCCUPATION=[[/nurse|doctor|physician|clinic|hospital|physio|pharmac|dentist|paramedic|caregiver at|healthcare/i,'healthcare_worker'],
 [/grab|gojek|tada|ryde|foodpanda|deliveroo|lalamove|delivery|despatch|dispatch|courier|rider|private hire|phv/i,'gig_worker'],
 [/construction|technician|electrician|plumber|landscap|security|cleaner|mechanic|welder|site |outdoor|logistics|warehouse|aircon/i,'outdoor_worker'],
 [/taxi|private hire|phv|grab driver|chauffeur|lorry|bus driver/i,'driver']];
export function autoGroups(person){
 const out=new Map(),add=(k,why)=>{if(!out.has(k))out.set(k,why)};
 if(person.smokingStatus==='smoker')add('smoker','Smoking status');
 const goals=String(person.goals||'');
 if(/legacy/i.test(goals))add('legacy','Planning goals');if(/estate|\bwill\b|\blpa\b/i.test(goals))add('estate','Planning goals');
 const assets=Array.isArray(person.assetLedger)?person.assetLedger:[],has=t=>assets.filter(a=>a?.type===t).length;
 if(has('Property'))add('homeowner','Assets');if(has('Property')>=2)add('property_investor','Assets');if(has('Crypto'))add('crypto','Assets');
 if(['Stock','ETF','Bond','Unit trust / iFAST'].some(t=>has(t)))add('investor','Assets');
 for(const [re,k] of OCCUPATION)if(re.test(person.occupation||''))add(k,'Occupation');
 for(const k of itemTags(person))add(k,'Life details');
 if(person.lifeAnswers?.travel==='3+ times a year')add('traveller','Life details');
 return out;
}
export const NEWS_GROUPS=[...TAGS.map(t=>t[0]),'parent','young_kids','mother','female','male','married','young_adult','near_retirement','retiree','self_employed'];
const ALL=new Map([...TAGS,...SMART,...OFFERS.map(([k,l,e])=>['offer:'+k,'To offer: '+l,'🎯'])].map(([k,l,e])=>[k,{key:k,label:l,emoji:e}]));
const placeInfo=key=>{const [kind,name]=key.split(':'),c=COUNTRY.get(name);if(!c)return null;return kind==='nat'?{key,label:c[1],emoji:c[2]}:{key,label:'Lives in '+(name==='Other'?'another country':name),emoji:c[2]}};
ALL.set('overseas',{key:'overseas',label:'Overseas clients',emoji:'🌏'});
for(const [k,l] of [['res_citizen','Singapore citizens'],['res_pr','Singapore PRs'],['res_foreigner','Foreigners (no CPF)']])ALL.set(k,{key:k,label:l,emoji:k==='res_foreigner'?'🛂':'🪪'});
export const groupInfo=key=>ALL.get(key)||(/^(nat|lives):/.test(key)?placeInfo(key):null)||(String(key).startsWith('#')?{key,label:key.slice(1),emoji:'🏷️'}:{key,label:key,emoji:'•'});

const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''));
const addYears=(d,n)=>`${Number(d.slice(0,4))+n}${d.slice(4)}`;
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
// turns `age` in the next 12 months, or did in the last 3 (so someone who just turned 30 is still on the CareShield list)
function turning(person,age,today){
 if(iso(person.birthday)){const day=addYears(person.birthday,age);return day>=addDays(today,-91)&&day<=addYears(today,1)}
 const rough=ageOf(person,today);return rough!==null&&!iso(person.birthday)&&(rough===age-1||rough===age)&&person.approxAge!=null;
}
// birthday if known, else the rough age typed for a prospect, moved on by the years since it was typed
export function ageOf(person,today){
 const a=ageOn(person.birthday||'',today);if(a!==null)return a;
 const r=Number(person.approxAge);if(!person.approxAge||!Number.isFinite(r)||r<0||r>120)return null;
 const at=iso(person.approxAgeAt)?person.approxAgeAt:today;return Math.floor(r+(Date.parse(today)-Date.parse(at))/(365.25*864e5));
}
export const RACES=['Chinese','Malay','Indian','Eurasian','Other'];
// nationality and where they live (5 Nov 2026: "add group of nationaity because i want to have overseas client too")
export const COUNTRIES=[['Singapore','Singaporean','🇸🇬'],['Malaysia','Malaysian','🇲🇾'],['Indonesia','Indonesian','🇮🇩'],['China','Chinese (PRC)','🇨🇳'],['India','Indian','🇮🇳'],
 ['Philippines','Filipino','🇵🇭'],['Vietnam','Vietnamese','🇻🇳'],['Thailand','Thai','🇹🇭'],['Myanmar','Myanmar','🇲🇲'],['Hong Kong','Hong Konger','🇭🇰'],['Taiwan','Taiwanese','🇹🇼'],
 ['South Korea','Korean','🇰🇷'],['Japan','Japanese','🇯🇵'],['Australia','Australian','🇦🇺'],['United Kingdom','British','🇬🇧'],['United States','American','🇺🇸'],['Other','Other','🌐']];
const COUNTRY=new Map(COUNTRIES.map(c=>[c[0],c]));
// festival greetings (5 Nov 2026: "sort them by race ... who to wish for deepavali, chinese new year"): a festival in the next 30 days
const FEST={race_chinese:['fest_cny',/^Chinese New Year$/],race_malay:['fest_raya',/^Hari Raya (Puasa|Haji)$/],race_indian:['fest_deepavali',/^Deepavali$/]};
function festivalSoon(re,today){const y=Number(today.slice(0,4)),end=addDays(today,30);return [...sgFestivals(y),...sgFestivals(y+1)].some(f=>re.test(f.name)&&f.date>=today&&f.date<=end)}
export function customTags(person){return (Array.isArray(person.customTags)?person.customTags:String(person.customTags||'').split(',')).map(s=>String(s).trim()).filter(Boolean).slice(0,20)}

export function groupsOf(person,today){
 const out=new Set((person.tags||[]).filter(t=>ALL.has(t)&&!AUTO_ONLY.has(t)));
 for(const k of autoGroups(person).keys())out.add(k);
 for(const o of person.offers||[])if(ALL.has('offer:'+o))out.add('offer:'+o);
 for(const t of customTags(person))out.add('#'+t.toLocaleLowerCase());
 const age=ageOf(person,today),sex=person.sex,kids=Number(person.dependantCount)>0||iso(person.childBirthday);
 if(sex==='Female')out.add('female');if(sex==='Male')out.add('male');
 if(kids){out.add('parent');if(sex==='Female')out.add('mother');if(sex==='Male')out.add('father')}
 if(iso(person.childBirthday)){const k=ageOn(person.childBirthday,today);if(k!==null&&k<7)out.add('young_kids')}
 if(person.relationshipStatus==='Married'||iso(person.spouseBirthday)||iso(person.weddingAnniversary))out.add('married');if(person.relationshipStatus==='Single')out.add('single');
 if(age!==null){
  if(age<21)out.add('age_u21');else if(age<30)out.add('young_adult');else if(age<40)out.add('age_30s');else if(age>=40&&age<50)out.add('age_40s');else if(age>=50&&age<60)out.add('age_50s');else if(age>=60)out.add('age_60p');
  if(age>=55&&age<65&&person.employmentType!=='Retired')out.add('near_retirement');
 }
 for(const n of [30,40,50,55,65])if(turning(person,n,today))out.add('turning_'+n);
 if(person.employmentType==='Retired'||(age!==null&&age>=65&&!['Employee','Self-employed','Business owner'].includes(person.employmentType)))out.add('retiree');
 if(['Self-employed','Business owner'].includes(person.employmentType))out.add('self_employed');
 if(iso(person.birthday)&&person.birthday.slice(5,7)===today.slice(5,7))out.add('birthday_month');
 if(iso(person.birthday)){const y=Number(today.slice(0,4));for(const yy of [y,y+1]){const d=`${yy}${person.birthday.slice(4)}`;if(d>=today&&d<=addDays(today,14))out.add('birthday_soon')}}
 const nat=person.residency==='citizen'?'Singapore':person.nationality;  // a Singapore citizen is Singaporean: no need to pick it twice
 if(COUNTRY.has(nat))out.add('nat:'+nat);
 if(COUNTRY.has(person.livesIn)&&person.livesIn!=='Singapore'){out.add('overseas');out.add('lives:'+person.livesIn)}
 if(['citizen','pr','foreigner'].includes(person.residency))out.add('res_'+person.residency);
 const race=RACES.includes(person.race)?'race_'+person.race.toLowerCase():null;
 if(race){out.add(race);if(FEST[race]&&festivalSoon(FEST[race][1],today))out.add(FEST[race][0])}
 return out;
}
// every group that has at least one person, biggest first: who to wish soon (festivals, birthdays, milestones), plans to offer, tags you set, smart groups, then your own #tags
export function groupCounts(people,today){
 const n=new Map();for(const p of people)for(const g of groupsOf(p,today))n.set(g,(n.get(g)||0)+1);
 const rank=k=>/^(fest_|birthday_soon|turning_)/.test(k)?0:k.startsWith('offer:')?1:TAGS.some(t=>t[0]===k)?2:k.startsWith('#')?4:3;
 return [...n].map(([key,count])=>({...groupInfo(key),count})).sort((a,b)=>rank(a.key)-rank(b.key)||b.count-a.count||a.label.localeCompare(b.label));
}
export function peopleIn(people,keys,today){const want=[...(keys||[])];return want.length?people.filter(p=>{const g=groupsOf(p,today);return want.every(k=>g.has(k))}):people}
// a headline's groups (from Haiku) → the clients to reach out to, per group; groups with nobody are left out
export function reachOut(item,people,today){
 return (item?.audiences||[]).filter(k=>NEWS_GROUPS.includes(k)).map(key=>({...groupInfo(key),people:peopleIn(people,[key],today)})).filter(g=>g.people.length);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {TAGS,NEWS_GROUPS,groupsOf,groupCounts,peopleIn,reachOut,customTags,groupInfo,ageOf,autoGroups} from './audiences.mjs';

// Synthetic people only.
const T='2026-11-05';
const mum={id:'m',kind:'client',name:'TEST / SYNTHETIC Mei Ling',sex:'Female',birthday:'1996-11-20',childBirthday:'2023-03-01',relationshipStatus:'Married',tags:['motorcyclist','golfer'],customTags:'Tampines, church'};
const pop={id:'p',kind:'client',name:'TEST / SYNTHETIC Ahmad',sex:'Male',birthday:'1962-01-10',employmentType:'Retired',goals:'Legacy, estate',dependantCount:'2'};
const boss={id:'b',kind:'client',name:'TEST / SYNTHETIC Ravi',sex:'Male',birthday:'1970-12-01',employmentType:'Business owner',tags:['motorcyclist']};

test('smart groups come from birthday, sex, family and work; tags and own tags are kept',()=>{
 const g=groupsOf(mum,T);
 for(const k of ['motorcyclist','golfer','female','mother','parent','young_kids','married','young_adult','turning_30','birthday_month','#tampines','#church'])assert.ok(g.has(k),k);
 assert.ok(!g.has('retiree')&&!g.has('father'));
 const p=groupsOf(pop,T);
 for(const k of ['retiree','age_60p','father','parent','legacy','estate','turning_65'])assert.ok(p.has(k),k);
 assert.ok(!p.has('near_retirement'),'retired people are not "near retirement"');
 const b=groupsOf(boss,T);
 for(const k of ['self_employed','age_50s'])assert.ok(b.has(k),k);
 assert.ok(!groupsOf({name:'x',birthday:'1995-06-01'},T).has('turning_30'),'30 was in June 2025, too long ago');
 assert.ok(groupsOf({name:'x',birthday:'1996-09-01'},T).has('turning_30'),'turned 30 two months ago: still on the CareShield list');
 assert.deepEqual(customTags({customTags:[' a ','','b']}),['a','b']);
 assert.equal(groupInfo('#tampines').label,'tampines');
});

test('filter by one or more groups; counts list every group with people, who to wish first, then your tags',()=>{
 const people=[mum,pop,boss];
 assert.deepEqual(peopleIn(people,['motorcyclist'],T).map(p=>p.id),['m','b']);
 assert.deepEqual(peopleIn(people,['motorcyclist','male'],T).map(p=>p.id),['b']);
 assert.equal(peopleIn(people,[],T).length,3);
 const c=groupCounts(people,T);
 assert.ok(/^(turning_|birthday_soon|fest_)/.test(c[0].key),'who to wish soon comes first');
 const mi=c.findIndex(x=>x.key==='motorcyclist');assert.equal(c[mi].count,2);
 assert.ok(mi<c.findIndex(x=>x.key==='female'),'tags you set come before smart groups');
 assert.ok(c.findIndex(x=>x.key.startsWith('#'))>c.findIndex(x=>x.key==='female'),'own #tags come last');
});

test('a headline\'s groups become the clients to reach out to; unknown or empty groups are dropped',()=>{
 const r=reachOut({title:'Bike accident in Tampines',audiences:['motorcyclist','retiree','pet_owner','made_up']},[mum,pop,boss],T);
 assert.deepEqual(r.map(g=>[g.key,g.people.map(p=>p.id)]),[['motorcyclist',['m','b']],['retiree',['p']]]);
 assert.deepEqual(reachOut({title:'x'},[mum],T),[]);
 assert.ok(NEWS_GROUPS.includes('motorcyclist')&&NEWS_GROUPS.includes('retiree')&&!NEWS_GROUPS.includes('birthday_month'));
});

test('prospects: rough age moves on with time, plans to offer make call lists that come first',()=>{
 const lead={id:'l',kind:'lead',name:'TEST / SYNTHETIC Prospect',approxAge:29,approxAgeAt:'2026-11-01',offers:['iul','careshield','bogus'],sex:'Male'};
 assert.equal(ageOf(lead,T),29);assert.equal(ageOf(lead,'2028-11-02'),31);
 const g=groupsOf(lead,T);
 for(const k of ['offer:iul','offer:careshield','young_adult','turning_30','male'])assert.ok(g.has(k),k);
 assert.ok(!g.has('offer:bogus'));
 assert.equal(groupInfo('offer:iul').label,'To offer: IUL');
 assert.ok(groupsOf({name:'k',approxAge:17},T).has('age_u21'));
 const c=groupCounts([lead,mum],T);
 assert.ok(/^(turning_|offer:)/.test(c[0].key),'who to wish and plans to offer come first');
 assert.deepEqual(peopleIn([lead,mum,pop],['offer:iul'],T).map(p=>p.id),['l']);
});

test('race gives festival greetings 30 days ahead from the SG calendar; birthdays in the next 2 weeks',()=>{
 const raj={id:'r',name:'TEST / SYNTHETIC Raj',race:'Indian',birthday:'1988-11-12'},tan={id:'t',name:'TEST / SYNTHETIC Tan',race:'Chinese'},siti={id:'s',name:'TEST / SYNTHETIC Siti',race:'Malay'};
 const g=groupsOf(raj,T);
 for(const k of ['race_indian','fest_deepavali','birthday_soon'])assert.ok(g.has(k),k);   // Deepavali 8 Nov 2026
 assert.ok(!groupsOf(tan,T).has('fest_cny'),'CNY is in February');
 assert.ok(groupsOf(tan,'2027-01-20').has('fest_cny'),'CNY 6 Feb 2027 is within 30 days');
 assert.ok(groupsOf(siti,'2027-02-20').has('fest_raya'),'Hari Raya Puasa 10 Mar 2027');
 assert.ok(groupsOf({name:'x',birthday:'1990-01-03'},'2026-12-25').has('birthday_soon'),'across the new year');
 assert.equal(groupCounts([raj,tan],T)[0].key.startsWith('fest_')||groupCounts([raj,tan],T)[0].key==='birthday_soon',true,'who to wish soon comes first');
});

test('nationality, where they live and residency become groups; overseas clients are grouped',()=>{
 const kl={id:'k',name:'TEST / SYNTHETIC Wei',nationality:'Malaysia',livesIn:'Malaysia',residency:'foreigner'},sg={id:'s',name:'TEST / SYNTHETIC Hui',nationality:'Singapore',livesIn:'Singapore',residency:'citizen'};
 const g=groupsOf(kl,T);
 for(const k of ['nat:Malaysia','overseas','lives:Malaysia','res_foreigner'])assert.ok(g.has(k),k);
 const h=groupsOf(sg,T);assert.ok(h.has('nat:Singapore')&&h.has('res_citizen')&&!h.has('overseas'));
 assert.deepEqual(groupInfo('nat:Malaysia'),{key:'nat:Malaysia',label:'Malaysian',emoji:'🇲🇾'});
 assert.equal(groupInfo('lives:Malaysia').label,'Lives in Malaysia');assert.equal(groupInfo('overseas').label,'Overseas clients');
 assert.deepEqual(peopleIn([kl,sg],['overseas'],T).map(p=>p.id),['k']);
});

test('one fact, one place: groups come from fields the client page already has',()=>{
 const p={id:'x',name:'TEST / SYNTHETIC Lim',smokingStatus:'smoker',goals:'Protection, Legacy',occupation:'Staff nurse at a hospital',spouseBirthday:'1990-01-01',residency:'citizen',
  assetLedger:[{type:'Property'},{type:'Property'},{type:'Crypto'},{type:'ETF'}],tags:['smoker','legacy','golfer']};
 const g=groupsOf(p,T);
 for(const k of ['smoker','legacy','healthcare_worker','married','nat:Singapore','homeowner','property_investor','crypto','investor','golfer'])assert.ok(g.has(k),k);
 assert.ok(!groupsOf({name:'y',tags:['smoker','legacy']},T).has('smoker'),'smoker and legacy are never hand-ticked');
 assert.equal(autoGroups(p).get('homeowner'),'Assets');assert.equal(autoGroups(p).get('smoker'),'Smoking status');
 assert.ok(groupsOf({name:'z',occupation:'Grab delivery rider'},T).has('gig_worker'));
 assert.ok(groupsOf({name:'w',residency:'pr',nationality:'Malaysia'},T).has('nat:Malaysia'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {weeklyBriefing,markBriefing,briefingState,clientProfile,deidentify,redactText,restoreText,draftMessage,ageOn} from './client-insights.mjs';

// Synthetic people only.
const A={id:'a',kind:'client',name:'TEST / SYNTHETIC Mei Ling Tan',createdAt:'2026-01-01',birthday:'1990-10-29',occupation:'Engineer',annualIncome:{value:100000,state:'known'},contactIntervalDays:60,interactions:[{date:'2026-06-01',type:'call',countsTowardContact:true}],
 policies:[{id:'p1',status:'active',category:'death',productName:'Synthetic Life',insurer:'Great Eastern',sumAssured:300000,premiumAmount:200,premiumFrequency:'monthly',startDate:'2020-11-03',policyReference:'0012345678'}]};
const B={id:'b',kind:'client',name:'TEST / SYNTHETIC Ahmad Rizal',createdAt:'2026-02-01',policies:[{id:'p2',status:'active',category:'hospital',productName:'Synthetic Shield',detailFacts:{hospitalClass:'Private'}}]};
const records=[A,B];

test('briefing ranks birthdays, festivals, anniversaries, lapsed contact and gaps; done and snooze hide items',()=>{
 const items=weeklyBriefing(records,'2026-10-27',{},{adviser:'Synthetic Adviser'});
 const kinds=items.map(i=>i.kind);
 assert.ok(kinds.includes('birthday'));assert.ok(kinds.includes('anniversary'));assert.ok(kinds.includes('contact'));assert.ok(kinds.includes('gap'));
 const bday=items.find(i=>i.kind==='birthday');assert.equal(bday.detail,'In 2 days · 29/10');assert.match(bday.draft,/Hi TEST.*happy birthday.*— Synthetic Adviser/s);
 assert.ok(items.findIndex(i=>i.kind==='birthday')<items.findIndex(i=>i.kind==='gap'));
 const fest=weeklyBriefing(records,'2026-11-05',{}).find(i=>i.kind==='festival');
 assert.equal(fest.festival,'Deepavali');assert.equal(fest.recipients.length,2);
 let state=markBriefing(briefingState([]),bday.key,'done','2026-10-27');
 assert.ok(!weeklyBriefing(records,'2026-10-27',state).some(i=>i.key===bday.key));
 state=markBriefing(state,items.find(i=>i.kind==='contact').key,'snooze','2026-10-27');
 assert.ok(!weeklyBriefing(records,'2026-10-30',state).some(i=>i.kind==='contact'));
 assert.ok(weeklyBriefing(records,'2026-11-04',state).some(i=>i.kind==='contact'));
});

test('profile and gaps come from recorded facts only',()=>{
 const p=clientProfile(A,records,'2026-10-27');
 assert.equal(p.age,35);assert.equal(p.cover.death,300000);assert.equal(p.cover.hospital,null);
 assert.ok(p.gaps.includes('No hospital (Shield) plan recorded'));assert.ok(p.gaps.includes('No early critical illness cover'));
 assert.equal(clientProfile(B,records,'2026-10-27').cover.hospital.class,'Private');
 assert.equal(ageOn('2000-02-29','2026-02-28'),25);
});

test('de-identified data has no names, policy numbers or exact birthdays; tokens round-trip',()=>{
 const d=deidentify(records,'2026-10-27'),json=JSON.stringify(d.clients);
 assert.ok(!/Mei|Ahmad|0012345678|1990-10-29|Synthetic Adviser/.test(json));
 assert.equal(d.clients[0].token,'Client A');assert.equal(d.clients[0].ageBand,'35–39');
 const q=redactText('Does Mei Ling need more CI? Her NRIC is S1234567D, call 9123 4567, policy 0012345678',records,d.tokens);
 assert.equal(q,'Does Client A need more CI? Her NRIC is [NRIC], call [phone], policy [number]');
 assert.equal(restoreText('Client A should review CI; Client B is fine.',records,d.tokens),'TEST / SYNTHETIC Mei Ling Tan should review CI; TEST / SYNTHETIC Ahmad Rizal is fine.');
 assert.match(draftMessage('festival',{person:{name:'Mei'},festival:'Mid-Autumn Festival'}),/Hi Mei! Happy Mid-Autumn/);
});
test('family roles are from this client’s point of view; the GLA4 CI rider is listed',()=>{
 const P={id:'p',kind:'client',name:'TEST / SYNTHETIC Parent',policies:[]},K={id:'k',kind:'client',name:'TEST / SYNTHETIC Kid',policies:[{id:'g',status:'active',category:'death',productModel:'gla4',productName:'GREAT Life Advantage 4',sumAssured:100000,premiumAmount:1,premiumFrequency:'annual',ciRider:{name:'GREAT CI Advantage Rider',sumAssured:80000}}]};
 const H={id:'h',kind:'form',category:'household',name:'Synthetic',members:[{personId:'k',role:'self'},{personId:'p',role:'parent'}]};
 assert.equal(clientProfile(P,[P,K,H],'2026-10-27').family[0].role,'Child');
 assert.equal(clientProfile(K,[P,K,H],'2026-10-27').family[0].role,'Parent');
 assert.deepEqual(clientProfile(K,[P,K,H],'2026-10-27').policies[0].riders,[{name:'GREAT CI Advantage Rider',covers:'ci',sumAssured:80000,recordedIn:'GLA4 section'}]);
});

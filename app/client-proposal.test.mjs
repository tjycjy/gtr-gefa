import test from 'node:test';
import assert from 'node:assert/strict';
import {validateProposal,proposalList,productCatalogue,productType,suggestionsFor,needOf,PROPOSAL_STATUS} from './client-proposal.mjs';

test('the adviser adds the plans, under a need; nothing is suggested into the list (owner, 19 Nov 2026)',()=>{
 assert.deepEqual(proposalList({}),[],'a new client starts with no proposals');
 assert.deepEqual(proposalList({wholeLife:{proposal:{ci:'pitch'}}}),[],'old automatic rows are not shown');
 assert.throws(()=>validateProposal({product:'  '}),/Type the plan/);
 const p=validateProposal({need:'death',product:' GREAT Term 2 ',premium:'1,200',note:'option A',status:'nonsense'});
 assert.equal(p.need,'death');assert.equal(p.product,'GREAT Term 2');assert.equal(p.premium,1200);assert.equal(p.status,'to_pitch');assert.ok(p.id&&p.addedAt);
 assert.equal(validateProposal({product:'My own idea',premium:''}).premium,null,'premium is optional; any plan name is allowed');
 assert.equal(validateProposal({product:'GREAT Life Advantage 4',sumAssured:'S$300,000'}).sumAssured,300000,'amount to insure');
 assert.equal(validateProposal({product:'x',sumAssured:''}).sumAssured,null,'sum assured is optional');
 assert.deepEqual(PROPOSAL_STATUS.map(([k])=>k),['to_pitch','pitched','bought','declined']);
});

test('suggestions per need come from the GE plan list; older proposals are filed by plan type',()=>{
 assert.ok(suggestionsFor('death').includes('GREAT Term 2'));assert.ok(!suggestionsFor('death').includes('CareShield Supreme'));
 assert.ok(suggestionsFor('ltc').includes('CareShield Supreme'));assert.ok(suggestionsFor('investment').includes('GREAT Wealth Advantage 4'));
 assert.ok(suggestionsFor('gi').some(n=>/Maid/.test(n)),'general insurance suggestions');
 assert.equal(productCatalogue().size>40,true);assert.equal(productType('GREAT Term 2'),'Term');
 assert.equal(needOf({need:'ci',product:'x'}),'ci');assert.equal(needOf({product:'GREAT Term 2'}),'death');
 assert.equal(needOf({product:'CareShield Supreme'}),'ltc');assert.equal(needOf({product:'Something else'}),'other');
});

test('a proposed plan with CI / early-CI riders also counts under those needs; it can replace an existing policy',async()=>{
 const {viaRider}=await import('./client-proposal.mjs');
 const p=validateProposal({need:'death',product:'GREAT Life Advantage 4',riders:['ci','eci','bogus'],replaces:'pol-1',replacesName:'Old term (other agent)'});
 assert.deepEqual(p.riders,['ci','eci']);assert.equal(p.replaces,'pol-1');assert.equal(p.replacesName,'Old term (other agent)');
 assert.equal(validateProposal({product:'x'}).riders,undefined,'no riders unless ticked');
 const list=[p,validateProposal({need:'ci',product:'GREAT Critical Cover Complete'})];
 assert.deepEqual(viaRider(list,'ci').map(x=>x.product),['GREAT Life Advantage 4'],'the full CI plan is under CI itself, the GLA4 shows there via its rider');
 assert.deepEqual(viaRider(list,'eci').map(x=>x.product),['GREAT Life Advantage 4']);assert.deepEqual(viaRider(list,'death'),[]);
});

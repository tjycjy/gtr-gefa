import test from 'node:test';
import assert from 'node:assert/strict';
import {CI_DATA} from './ci-data.mjs';
import {ciAnswer,findIllness,isCiQuestion} from './ci-knowledge.mjs';
import {planFacts} from './gi-compare.mjs';

test('CI lists match the counts GE prints',()=>{
 const n=name=>CI_DATA.products.find(p=>p.name===name).items.length;
 assert.equal(n('GREAT Critical Cover Complete'),53);assert.equal(n('GREAT CI Advantage Plus Rider'),52);assert.equal(n('Living Care Rider 2'),53);assert.equal(n('Complete Living Care Rider 2'),53);
 const st=Object.values(CI_DATA.stages);assert.equal(st.filter(s=>s.early).length,35);assert.equal(st.filter(s=>s.intermediate).length,33);assert.equal(st.filter(s=>s.critical).length,53);
});
test('owner\'s question: is major head trauma inside the CIs (and there is no 73-CI list)',()=>{
 const a=ciAnswer('is major head trauma inside the 73 CI?').text;
 assert.match(a,/no 73-CI list/);assert.match(a,/one of LIA's 37/);assert.match(a,/early, intermediate, critical/);assert.match(a,/GREAT Critical Cover Complete \(no\. 27\)/);
 assert.equal(findIllness('head injury'),'Major Head Trauma');assert.equal(findIllness('heart attack'),'Heart Attack of Specified Severity');
});
test('extra benefits and lists; ordinary chat is left alone',()=>{
 assert.match(ciAnswer('is angioplasty covered').text,/GREAT CI Advantage Plus Rider: special benefit \(10% of sum assured, max S\$25,000\)/);
 assert.match(ciAnswer('is kawasaki disease covered').text,/juvenile benefit/);
 assert.match(ciAnswer('list the CIs in GCC Top 3').text,/1\. Major Cancer/);
 assert.equal(ciAnswer('show Grace'),null);assert.equal(isCiQuestion('commission for GLA4'),false);
});
test('plan facts by name; generic tier names need the insurer',()=>{
 assert.match(planFacts('tell me about Lifetime Boost').text,/S\$2,300 a year from year 3/);
 assert.match(planFacts('MSIG MaidPlus Premier details').text,/^MSIG · Premier/);
 assert.equal(planFacts('what is premier'),null);assert.equal(planFacts('show grace'),null);
});

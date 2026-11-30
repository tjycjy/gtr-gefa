import test from 'node:test';
import assert from 'node:assert/strict';
import {searchPages} from './knowledge-library.mjs';

test('local search returns exact page citations and a bounded snippet',()=>{
 const hits=searchPages({pages:['Introduction only','Critical illness benefit has a waiting period.','Exclusions elsewhere.']},'critical illness');
 assert.equal(hits.length,1);assert.equal(hits[0].page,2);assert.match(hits[0].snippet,/waiting period/);
});
test('all query terms must be supported by the same page',()=>{
 assert.deepEqual(searchPages({pages:['death benefit','critical illness']},'death illness'),[]);
});

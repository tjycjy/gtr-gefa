import test from 'node:test';
import assert from 'node:assert/strict';
import {meetingSlot} from './planner-dayparts.mjs';

test('Singapore dayparts use exact morning, afternoon and night boundaries',()=>{
 assert.equal(meetingSlot('2026-10-12T11:59').period,'Morning');
 assert.equal(meetingSlot('2026-10-12T12:00').period,'Afternoon');
 assert.equal(meetingSlot('2026-10-12T17:59').period,'Afternoon');
 assert.equal(meetingSlot('2026-10-12T18:00').period,'Night');
});
test('offset timestamps group on the correct Singapore day',()=>{
 assert.deepEqual(meetingSlot('2026-10-11T17:00:00Z'),{date:'2026-10-12',period:'Morning',time:'01:00',sortKey:'2026-10-12T01:00'});
 assert.equal(meetingSlot('unknown'),null);
});

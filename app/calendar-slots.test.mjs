import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SLOTS,CAL_SLOTS_ID,validateSlots,calendarSlots,slotsRecord,slotIndex,slotMinutes,slotLabel} from './calendar-slots.mjs';

test('three default slots: 9am-1pm, 1pm-5pm, 5pm-9pm',()=>{
 assert.deepEqual(calendarSlots([]).map(s=>[s.start,s.end]),[['09:00','13:00'],['13:00','17:00'],['17:00','21:00']]);
 assert.equal(slotMinutes(DEFAULT_SLOTS[0]),240);
 assert.deepEqual(DEFAULT_SLOTS.map(s=>slotLabel(s.start)),['9am','1pm','5pm']);
});
test('owner can add and retime slots; bad slots are refused',()=>{
 const four=validateSlots([...DEFAULT_SLOTS,{label:'Late',start:'21:00',end:'23:00'}]);
 assert.equal(four.length,4);assert.equal(slotsRecord(four).id,CAL_SLOTS_ID);
 assert.equal(calendarSlots([slotsRecord(four)]).length,4);
 assert.throws(()=>validateSlots([{label:'X',start:'10:00',end:'09:00'}]),/after the start/);
 assert.throws(()=>validateSlots([{label:'A',start:'09:00',end:'12:00'},{label:'B',start:'11:00',end:'13:00'}]),/overlap/);
 assert.throws(()=>validateSlots([]),/at least one/);
 assert.equal(calendarSlots([{id:CAL_SLOTS_ID,slots:'broken'}]).length,3,'broken saved slots fall back to the defaults');
});
test('each time lands in its slot, or the nearest one',()=>{
 const s=calendarSlots([]);
 assert.equal(slotIndex('10:00',s),0);assert.equal(slotIndex('13:00',s),1);assert.equal(slotIndex('17:30',s),2);
 assert.equal(slotIndex('08:00',s),0);assert.equal(slotIndex('22:00',s),2);assert.equal(slotIndex('',s),null);
});

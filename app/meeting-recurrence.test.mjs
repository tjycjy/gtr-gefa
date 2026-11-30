import test from 'node:test';
import assert from 'node:assert/strict';
import {meetingOccurrences,validateRecurrence,splitMeetingSeries} from './meeting-recurrence.mjs';
const series={id:'test-series',kind:'meeting',title:'TEST / SYNTHETIC Team Meeting',startsAt:'2026-10-12T09:00',status:'Planned',recurrence:{frequency:'weekly',interval:1,count:5,weekdays:[0],exceptions:{'2026-10-19':{startsAt:'2026-10-20T09:00'},'2026-10-26':{status:'Cancelled'}}}};

test('weekly series can move one Monday and cancel another without duplicating entries',()=>{
 const rows=meetingOccurrences(series,2026);
 assert.deepEqual(rows.map(row=>row.startsAt),['2026-10-12T09:00','2026-10-20T09:00','2026-11-02T09:00','2026-11-09T09:00']);
 assert.equal(new Set(rows.map(row=>row.id)).size,4);
 assert.equal(rows[1].occurrenceDate,'2026-10-19');
});
test('daily, monthly, yearly and selected-weekday intervals use civil dates',()=>{
 const daily=meetingOccurrences({...series,startsAt:'2026-12-30T15:00',recurrence:{frequency:'daily',interval:2,count:3}},2027);
 assert.deepEqual(daily.map(row=>row.startsAt),['2027-01-01T15:00','2027-01-03T15:00']);
 const monthly=meetingOccurrences({...series,startsAt:'2026-01-31T09:00',recurrence:{frequency:'monthly',interval:1,count:3}},2026);
 assert.deepEqual(monthly.map(row=>row.startsAt),['2026-01-31T09:00','2026-02-28T09:00','2026-03-31T09:00']);
 const yearly=meetingOccurrences({...series,startsAt:'2024-02-29T09:00',recurrence:{frequency:'yearly',interval:1,count:3}},2025);
 assert.deepEqual(yearly.map(row=>row.startsAt),['2025-02-28T09:00']);
 const weekdays=meetingOccurrences({...series,startsAt:'2026-10-16T09:00',recurrence:{frequency:'weekly',interval:2,count:4,weekdays:[0,4]}},2026);
 assert.deepEqual(weekdays.map(row=>row.startsAt),['2026-10-16T09:00','2026-10-26T09:00','2026-10-30T09:00','2026-11-09T09:00']);
});
test('recurrence validation rejects malformed intervals, dates and exception status',()=>{
 assert.throws(()=>validateRecurrence({frequency:'weekly',interval:0,weekdays:[0]}),/interval/);
 assert.throws(()=>validateRecurrence({frequency:'daily',until:'2026-02-30'}),/end date/);
 assert.throws(()=>validateRecurrence({frequency:'daily',exceptions:{'2026-10-12':{status:'Maybe'}}}),/status/);
});
test('future split preserves past edits, cancels and remaining bounded occurrences',()=>{
 const id='71a18375-2947-4cda-8376-6da5f83bbdde';
 const {old,next}=splitMeetingSeries(series,'2026-11-02',{startsAt:'2026-11-03T10:00',notes:'New future notes'},id);
 assert.equal(old.recurrence.count,3);
 assert.equal(next.recurrence.count,2);
 assert.equal(next.recurrence.weekdays[0],1);
 assert.deepEqual(meetingOccurrences(old,2026).map(row=>row.startsAt),['2026-10-12T09:00','2026-10-20T09:00']);
 assert.deepEqual(meetingOccurrences(next,2026).map(row=>row.startsAt),['2026-11-03T10:00','2026-11-10T10:00']);
 assert.equal(next.notes,'New future notes');
 assert.throws(()=>splitMeetingSeries(series,'2026-10-21',{},id),/not an occurrence/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {operationalEvent,validateOperationalEvent,applyOperationalEvents,operationalFieldsChanged} from './operational-events.mjs';
const id='a7e274c1-554d-426a-9ae0-112233445566';
const meeting={id,kind:'meeting',clientId:'private-client-id',title:'Private client title',notes:'Private medical and financial note',startsAt:'2026-10-09T15:00',durationMinutes:60,category:'client_review',locationCategory:'office',status:'Confirmed'};
test('appointment projection has only allowlisted fields and no client facts',()=>{const event=operationalEvent(meeting);assert.equal(event.type,'appointment.created');assert.equal(event.startsAt,'2026-10-09T07:00:00.000Z');assert.equal(event.endsAt,'2026-10-09T08:00:00.000Z');assert.equal(event.version,1);assert.doesNotMatch(JSON.stringify(event),/Private|medical|clientId|financial/);validateOperationalEvent(event)});
test('edit, cancellation and duplicate versions are deterministic',()=>{const first=operationalEvent(meeting);const edited=operationalEvent({...meeting,startsAt:'2026-10-09T16:00'}, {...meeting,operationalVersion:1});assert.equal(edited.type,'appointment.updated');assert.equal(applyOperationalEvents(first,edited).state,'APPLIED');assert.equal(applyOperationalEvents(edited,first).state,'DUPLICATE_OR_OLD');const cancelled=operationalEvent({...meeting,status:'Cancelled'},{...meeting,operationalVersion:2});assert.equal(cancelled.type,'appointment.cancelled');assert.equal(applyOperationalEvents(edited,cancelled).state,'APPLIED')});
test('schema rejects extra fields, malformed time and version gaps',()=>{const first=operationalEvent(meeting);assert.throws(()=>validateOperationalEvent({...first,notes:'leak'}));assert.throws(()=>operationalEvent({...meeting,durationMinutes:0}));assert.equal(applyOperationalEvents(null,{...first,version:2}).state,'VERSION_GAP')});
test('private recurrence edits do not publish a duplicate first appointment',()=>{
 assert.equal(operationalFieldsChanged({...meeting,recurrence:{frequency:'weekly'},notes:'Updated private note'},meeting),false);
 assert.equal(operationalFieldsChanged({...meeting,startsAt:'2026-10-09T16:00'},meeting),true);
});

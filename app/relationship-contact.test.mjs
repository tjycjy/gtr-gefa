import test from 'node:test';
import assert from 'node:assert/strict';
import {contactStatus, appendInteraction} from './relationship-contact.mjs';

const onDay = '2026-10-10';
test('unknown contact remains unknown', () => {
  assert.deepEqual(contactStatus({interactions: []}, onDay).status, 'unknown');
});
test('61-day-old meaningful contact is overdue; unanswered message does not reset timer', () => {
  const person = {interactions: [{id:'call',date:'2026-08-10',countsTowardContact:true}]};
  assert.equal(contactStatus(person,onDay).daysSinceContact,61);
  const withMessage=appendInteraction(person,{id:'message',date:onDay,type:'WhatsApp',outcome:'Unanswered',countsTowardContact:false});
  assert.equal(contactStatus(withMessage,onDay).daysSinceContact,61);
  const withCall=appendInteraction(withMessage,{id:'new-call',date:onDay,type:'Phone call',outcome:'Spoke',countsTowardContact:true});
  assert.equal(contactStatus(withCall,onDay).daysSinceContact,0);
  assert.equal(contactStatus(withCall,onDay).status,'current');
});
test('snooze and pause leave contact history intact',()=>{
  const person={contactSnoozeUntil:'2026-10-12',interactions:[{date:'2026-08-10',countsTowardContact:true}]};
  assert.equal(contactStatus(person,onDay).status,'snoozed');
  assert.equal(contactStatus({...person,contactPaused:true},onDay).status,'paused');
  assert.equal(contactStatus(person,'2026-10-13').status,'overdue');
});
test('per-client interval and future interactions',()=>{
  const person={contactIntervalDays:90,interactions:[{date:'2026-08-10',countsTowardContact:true},{date:'2026-11-01',countsTowardContact:true}]};
  assert.equal(contactStatus(person,onDay).status,'current');
  assert.equal(contactStatus(person,onDay).lastMeaningfulContact,'2026-08-10');
});
test('impossible calendar dates are rejected',()=>assert.throws(()=>appendInteraction({interactions:[]},{date:'2026-02-31',type:'Call'}),/valid interaction date/));

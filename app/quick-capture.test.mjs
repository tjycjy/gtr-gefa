import test from 'node:test';
import assert from 'node:assert/strict';
import {parseContactText,parseVcard,leadFromContact,actionItems,meetingFromNotes} from './quick-capture.mjs';
import {validateRecord} from './core.mjs';

test('business card text and vCards become lead details',()=>{
 const c=parseContactText('Jason Lim\nSenior Sales Manager\nAcme Logistics Pte Ltd\nM: +65 9123 4567\njason.lim@acme.com.sg\nwww.acme.com.sg');
 assert.deepEqual([c.name,c.job,c.company,c.phone,c.email],['Jason Lim','Senior Sales Manager','Acme Logistics Pte Ltd','+65 9123 4567','jason.lim@acme.com.sg']);
 const v=parseVcard('BEGIN:VCARD\nVERSION:3.0\nN:Tan;Mei Ling;;;\nFN:Mei Ling Tan\nTEL;TYPE=CELL:+6581234567\nEMAIL:ml@x.com\nORG:Clinic A;\nTITLE:Nurse\nBDAY:19850304\nEND:VCARD');
 assert.deepEqual([v.name,v.phone,v.company,v.job,v.birthday],['Mei Ling Tan','+6581234567','Clinic A','Nurse','1985-03-04']);
 const lead=leadFromContact(v);assert.equal(lead.kind,'lead');assert.equal(lead.stage,'NEW_LEAD');assert.equal(lead.birthday,'1985-03-04');assert.match(lead.contact,/6581234567/);validateRecord(lead);
 assert.throws(()=>leadFromContact({phone:'1'}),/name/);
});
test('Note-orious notes become a completed meeting plus planner tasks',()=>{
 const notes='Review with Mei Ling\n\nTOPIC SUMMARY\nWe reviewed her cover.\n\nKEY POINTS\n- Wants more CI\n\nHOMEWORK AND THINGS TO REMEMBER\n- Send GREAT Critical Cover quote\n- Ask for her Shield renewal letter\n\nQUESTIONS ASKED AND ANSWERS\nNone mentioned';
 assert.deepEqual(actionItems(notes),['Send GREAT Critical Cover quote','Ask for her Shield renewal letter']);
 assert.deepEqual(actionItems('Action items:\n1. Call back Friday\n2) Email brochure'),['Call back Friday','Email brochure']);
 assert.deepEqual(actionItems('HOMEWORK AND THINGS TO REMEMBER\nNone mentioned'),[]);
 const {meeting,tasks}=meetingFromNotes({clientId:'a',notes,date:'2026-11-16'});
 assert.equal(meeting.status,'Completed');assert.equal(meeting.title,'Review with Mei Ling');validateRecord(meeting);
 assert.equal(tasks.length,2);assert.equal(tasks[0].dueDate,'2026-11-19');tasks.forEach(validateRecord);assert.equal(tasks[1].meetingId,meeting.id);
});

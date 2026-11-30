import test from 'node:test';
import assert from 'node:assert/strict';
import {newTask,completeTask,taskGroups} from './tasks.mjs';
import {calendarItems} from './practice.mjs';

test('dedicated tasks classify overdue and appear on the calendar',()=>{
 const task=newTask({id:'task-1',title:' Prepare synthetic review ',dueDate:'2026-10-08',clientId:'client-1',now:'2026-10-07T08:00:00Z'});
 assert.equal(task.title,'Prepare synthetic review');
 assert.equal(taskGroups([task],'2026-10-09').overdue[0].id,'task-1');
 assert.equal(calendarItems([task],2026).find(row=>row.kind==='task').date,'2026-10-08');
 assert.equal(taskGroups([completeTask(task)],'2026-10-09').overdue.length,0);
});

test('task requires a real due date shape and title',()=>{
 assert.throws(()=>newTask({title:'',dueDate:'2026-10-08'}),/Task needs/);
 assert.throws(()=>newTask({title:'Review',dueDate:'tomorrow'}),/Task needs/);
});

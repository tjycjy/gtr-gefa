import {validateRecord,today} from './core.mjs';
import {formatDate,localiseDatesInText} from './dates.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function taskGroups(records,on=today()){
 const tasks=records.filter(row=>row.kind==='task');
 return {overdue:tasks.filter(row=>row.status==='OPEN'&&row.dueDate<on).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)),upcoming:tasks.filter(row=>row.status==='OPEN'&&row.dueDate>=on).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)),done:tasks.filter(row=>row.status==='DONE').sort((a,b)=>String(b.completedAt).localeCompare(String(a.completedAt)))};
}
export function newTask({title,dueDate,clientId='',notes='',id=crypto.randomUUID(),now=new Date().toISOString()}){
 return validateRecord({id,kind:'task',schemaVersion:1,title:String(title||'').trim().slice(0,160),dueDate,status:'OPEN',clientId:clientId||null,notes:String(notes||'').slice(0,2000),createdAt:now,updatedAt:now});
}
export function completeTask(task,now=new Date().toISOString()){
 if(task?.kind!=='task')throw Error('Select a task');
 return validateRecord({...task,status:'DONE',completedAt:now,updatedAt:now});
}
export function mountTasks(root,records,nameFor,onSave){
 const groups=taskGroups(records),people=records.filter(row=>['client','lead'].includes(row.kind));
 const list=(items,empty)=>items.length?items.map(row=>`<div class="list-row"><div><strong>${esc(row.title)}</strong><small>${esc(formatDate(row.dueDate))}${row.clientId?' · '+esc(nameFor(row.clientId)):''}${row.notes?' · '+esc(row.notes):''}</small></div>${row.status==='OPEN'?`<button type="button" class="secondary" data-complete-task="${esc(row.id)}">Complete</button>`:'<span class="pill">Done</span>'}</div>`).join(''):`<p class="muted">${empty}</p>`;
 root.innerHTML=`<div class="section-head"><div><h2>Tasks</h2><p>Private follow-through that works in the encrypted device vault.</p></div></div><div class="grid two"><section class="card"><h3>New task</h3><form id="taskForm" class="form-grid"><label class="full">What needs doing?<input name="title" required maxlength="160" placeholder="Prepare a client review"></label><label>Due date<input name="dueDate" type="date" required value="${today()}"></label><label>Client (optional)<select name="clientId"><option value="">General practice</option>${people.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label><label class="full">Notes<textarea name="notes" maxlength="2000" placeholder="The next concrete step"></textarea></label><button class="primary" type="submit">Save task</button></form></section><section class="card"><span class="eyebrow">NEEDS ATTENTION</span><h3>${groups.overdue.length} overdue · ${groups.upcoming.length} upcoming</h3><div class="list">${list(groups.overdue,'No overdue tasks.')}</div></section></div><section class="card" style="margin-top:16px"><h3>Upcoming</h3>${list(groups.upcoming,'No upcoming tasks.')}</section><section class="card" style="margin-top:16px"><h3>Completed</h3>${list(groups.done.slice(0,20),'No completed tasks yet.')}</section>`;
 root.querySelector('#taskForm').onsubmit=async event=>{event.preventDefault();try{await onSave(newTask(Object.fromEntries(new FormData(event.currentTarget))))}catch(error){root.querySelector('#taskForm').insertAdjacentHTML('beforeend',`<p class="error" role="alert">${esc(error.message)}</p>`)}};
 root.addEventListener('click',async event=>{const button=event.target.closest('[data-complete-task]');if(!button)return;const task=records.find(row=>row.id===button.dataset.completeTask&&row.kind==='task');if(task)await onSave(completeTask(task))});
}

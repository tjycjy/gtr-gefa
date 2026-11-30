// Pure adviser-domain rules. No client message, policy application, or recommendation leaves this module.
import {meetingOccurrences} from './meeting-recurrence.mjs';
export const STAGES=['NEW_LEAD','CONTACTED','FACT_FIND','PROPOSAL','FOLLOW_UP','CLOSED','REVIEW'];
export const DISCLOSURE=['not_collected','declined','known','estimated'];
export const DEFAULTS={death:9,critical_illness:4,early_critical_illness:2};
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function fact(state='not_collected',value=null){
 if(!DISCLOSURE.includes(state))throw Error('Invalid disclosure state');
 if(state==='declined'||state==='not_collected')return {state,value:null};
 if(value===null||value===''||!Number.isFinite(Number(value))||Number(value)<0)throw Error('Enter a nonnegative amount');
 return {state,value:Number(value)};
}
export function gap(income,coverage,multiplier){
 const factor=Number(multiplier);
 if(!Number.isFinite(factor)||factor<0||factor>100)throw Error('Multiplier must be between 0 and 100');
 if(income?.value==null||coverage?.value==null)return {status:'INCOMPLETE',required:null,shortfall:null,adviserReviewRequired:true};
 const required=income.value*factor;
 return {status:income.state==='estimated'||coverage.state==='estimated'?'ESTIMATE_REVIEW':'CALCULATED_REVIEW',required,shortfall:Math.max(0,required-coverage.value),adviserReviewRequired:true};
}
export function validateRecord(record){
 if(!record||!['lead','client','meeting','production','knowledge','form','plan','task','fund'].includes(record.kind))throw Error('Unknown record kind');
 if(typeof record.id!=='string'||!record.id)throw Error('Record ID required');
 if(['lead','client'].includes(record.kind)){
  if(!String(record.name||'').trim())throw Error('Name required');
  if(!STAGES.includes(record.stage||'NEW_LEAD'))throw Error('Invalid lead stage');
 }
 if(record.kind==='meeting'&&(!record.startsAt||!['Planned','Confirmed','Completed','Cancelled'].includes(record.status||'Planned')||!Number.isInteger(Number(record.durationMinutes||60))||Number(record.durationMinutes||60)<15||Number(record.durationMinutes||60)>480))throw Error('Meeting needs a valid time, duration and status');
 if(record.kind==='production'&&(!record.clientId||!Number.isFinite(Number(record.production||0))))throw Error('Production needs client and amount');
 if(record.kind==='plan'&&(!record.clientId||!record.tool||!record.inputs||!record.result||!Number.isInteger(record.schemaVersion)||record.schemaVersion!==1))throw Error('Plan needs a client, calculator result and supported schema');
 if(record.kind==='task'&&(!String(record.title||'').trim()||!/^\d{4}-\d{2}-\d{2}$/.test(record.dueDate||'')||!['OPEN','DONE'].includes(record.status)))throw Error('Task needs a title, due date and status');
 if(record.kind==='fund'&&(!String(record.name||'').trim()||!String(record.source||'').trim()||!Array.isArray(record.nav)||record.nav.length<2||record.schemaVersion!==1))throw Error('Fund needs a source and NAV history');
 return record;
}
export function clientByName(records,query){
 const words=String(query||'').toLocaleLowerCase().replace(/^(open|show|find|prepare|brief|what did i discuss with|when should i follow up with)\s+/,'').replace(/[?.!]+$/,'').trim();
 const people=records.filter(x=>['lead','client'].includes(x.kind));
 const normalized=value=>String(value||'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const needle=normalized(words);
 const names=x=>[x.name,String(x.name||'').replace(/^TEST\s*\/\s*SYNTHETIC\s*/i,''),x.alias].map(normalized).filter(Boolean);
 const exact=people.filter(x=>names(x).includes(needle));
 if(exact.length===1)return {record:exact[0]};
 const matches=exact.length?exact:people.filter(x=>names(x).some(name=>name.includes(needle)||needle.includes(name)));
 if(matches.length===1)return {record:matches[0]};
 return {matches:matches.map(x=>({id:x.id,name:x.name})),reason:matches.length?'AMBIGUOUS':'NOT_FOUND'};
}
export function reminders(records,on=today()){
 const result=[];
 for(const person of records.filter(x=>['lead','client'].includes(x.kind))){
  for(const [key,label] of [['followUp','Follow up'],['reviewDue','Review due'],['policyAnniversary','Policy anniversary'],['maturity','Maturity']]){
   if(person[key]&&person[key]<=on)result.push({id:person.id,label,name:person.name,date:person[key],overdue:person[key]<on});
  }
  for(const [key,label] of [['birthday','Birthday'],['spouseBirthday','Spouse birthday'],['childBirthday','Child birthday'],['weddingAnniversary','Wedding anniversary']]){
   if(person[key]?.slice(5)===on.slice(5))result.push({id:person.id,label,name:person.name,date:on,overdue:false});
  }
 }
 for(const meeting of records.filter(row=>row.kind==='meeting')){
  const years=[Number(on.slice(0,4))-1,Number(on.slice(0,4)),Number(on.slice(0,4))+1];
  for(const occurrence of years.flatMap(year=>meetingOccurrences(meeting,year))){
   const override=meeting.recurrence?.exceptions?.[occurrence.occurrenceDate];
   const lead=Number(meeting.reminderMinutesBefore||0);
   const reminderAt=override?.reminderAt||occurrence.reminderAt||(lead>0?new Date(Date.parse(occurrence.startsAt+':00+08:00')-lead*60000).toISOString().replace('Z',''):null);
   if(!reminderAt)continue;
   const reminderDate=override?.reminderAt?override.reminderAt.slice(0,10):lead>0?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.parse(occurrence.startsAt+':00+08:00')-lead*60000)):reminderAt.slice(0,10);
   if(reminderDate===on)result.push({id:meeting.id,label:'Appointment reminder',name:meeting.title||'Client meeting',date:on,overdue:false,occurrenceDate:occurrence.occurrenceDate});
  }
 }
 return result.sort((a,b)=>a.date.localeCompare(b.date));
}
export function meetingBrief(person,records){
 if(!person)throw Error('Select a saved client');
 const notes=records.filter(x=>x.kind==='meeting'&&x.clientId===person.id).sort((a,b)=>String(b.startsAt).localeCompare(String(a.startsAt)));
 return {name:person.name,lastDiscussion:notes[0]?.notes||person.lastInteraction||'Not recorded',family:person.family||'Not recorded',goals:person.goals||'Not recorded',existingCover:person.existingPolicies||'Not recorded',outstandingFactFind:person.outstandingFactFind||'Not recorded',objections:person.objections||'Not recorded',followUp:person.followUp||'Not set',documentsNeeded:person.documentsNeeded||'Not recorded',source:'Saved G.T.R. records only',adviserReviewRequired:true};
}
export function clientProjection(person){
 if(!person||!['lead','client'].includes(person.kind))throw Error('Select a client');
 // Explicit allowlist: never spread the adviser record into Client View or PDF.
 return {name:person.name,goals:person.clientSafeGoals||'',family:person.clientSafeFamily||'',portfolio:person.clientSafePortfolio||'',protection:person.clientSafeProtection||'',cpf:person.clientSafeCpf||'',retirement:person.clientSafeRetirement||'',assumptions:person.clientSafeAssumptions||'',nextReview:person.clientSafeNextReview||'',adviserReviewRequired:true};
}
export function operationalSummary(record){
 if(!record||!['lead','client','meeting'].includes(record.kind))throw Error('Unsupported summary');
 return {kind:record.kind==='meeting'?'meeting':record.kind==='lead'?'lead':'review',event:record.kind==='meeting'?'meeting_recorded':record.followUp?'follow_up_due':'record_updated',due:record.followUp||record.reviewDue||null,clientRef:record.id.slice(0,8),source:'ALFRED',containsSensitiveDetails:false};
}
export function knowledgeAnswer(question,records){
 const terms=String(question||'').toLocaleLowerCase().match(/[a-z0-9]{3,}/g)||[];
 const facts=records.filter(x=>x.kind==='knowledge'&&x.approved===true&&x.document&&x.page&&x.section&&x.fact);
 const matched=facts.filter(x=>terms.some(t=>String(x.topic||'').toLocaleLowerCase().includes(t)));
 if(matched.length!==1)return {answer:matched.length?'Several approved facts match. Specify the document or product.':'No approved saved document fact supports an answer.',sources:[]};
 const x=matched[0];return {answer:x.fact,sources:[{document:x.document,version:x.version||'Unspecified',page:x.page,section:x.section}]};
}
export function alfred(query,records,currentClientId=null){
 const text=String(query||'').trim(),lower=text.toLocaleLowerCase();
 if(!text)return {text:'Ask me about a saved client, meeting, follow-up or approved document fact.'};
 if(/\b(form|nomination)\b/.test(lower)){
  const words=lower.match(/[a-z0-9]{4,}/g)||[];
  const forms=records.filter(x=>x.kind==='form'&&String(x.url||'').startsWith('https://')&&words.some(w=>String(x.title||'').toLocaleLowerCase().includes(w)));
  if(forms.length!==1)return {text:forms.length?'Several verified forms match. Please name the exact form.':'No verified saved form matches that request. I will not invent a link.'};
  return {text:`Verified saved form: ${forms[0].title}. Review the source before use.`,sources:[{document:forms[0].title,version:forms[0].source||'Unspecified',page:'—',section:forms[0].url}]};
 }
 if(/\b(entry age|policy|pip|product fact)\b/.test(lower)){
  const found=knowledgeAnswer(text,records);return {text:found.answer,sources:found.sources};
 }
 const search=text.replace(/^(open|show|find|prepare(?: me for)?|brief(?: me on)?|what did i discuss with|when should i follow up with|draft (?:a )?follow.?up (?:for|to))\s+/i,'').replace(/^.*\b(?:for|with|on)\s+/i,'').trim();
 const found=/\b(this client|him|her|them)\b/i.test(search)&&currentClientId?{record:records.find(x=>x.id===currentClientId)}:clientByName(records,search);
 if(!found.record)return {text:found.reason==='AMBIGUOUS'?'Which client do you mean? '+found.matches.map(x=>x.name).join(' or ')+'.':'I cannot find that client in saved records. I will not guess.',choices:found.matches};
 const person=found.record;
 if(/\b(brief|prepare|meeting)\b/.test(lower))return {text:`Meeting brief for ${person.name}`,brief:meetingBrief(person,records),clientId:person.id};
 if(/\b(last time|discuss|conversation)\b/.test(lower))return {text:`Last saved discussion with ${person.name}: ${meetingBrief(person,records).lastDiscussion}${/\bfollow.?up\b/.test(lower)?` Follow-up: ${person.followUp||'no date saved'}.`:''}`,clientId:person.id};
 if(/\b(follow.?up|follow up)\b/.test(lower)&&!/\bdraft\b/.test(lower))return {text:person.followUp?`${person.name}: follow up on ${person.followUp}.`:`No follow-up date is saved for ${person.name}.`,clientId:person.id};
 if(/\bdraft\b/.test(lower))return {text:`DRAFT — review before sending:\nHi ${person.name}, thank you for speaking with me. Would you be available to continue our conversation?\n\nNo message was sent.`,clientId:person.id,draftOnly:true};
 return {text:`Opening ${person.name}'s saved profile.`,clientId:person.id};
}

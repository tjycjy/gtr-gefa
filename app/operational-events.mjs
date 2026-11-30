// An explicit, versioned projection. Never spread private adviser records into another system.
export const OPERATIONAL_SCHEMA_VERSION=1;
const TYPES=new Set(['appointment.created','appointment.updated','appointment.cancelled','appointment.completed']);
const CATEGORIES=new Set(['client_review','fact_find','follow_up','other']);
const STATUSES=new Set(['planned','confirmed','cancelled','completed']);
const ALLOWED_KEYS=new Set(['schemaVersion','eventId','origin','company','type','version','occurredAt','startsAt','endsAt','timezone','category','location','status']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function operationalFieldsChanged(meeting,previous){
 if(!previous)return true;
 return ['startsAt','durationMinutes','status','category','locationCategory'].some(key=>String(meeting?.[key]??'')!==String(previous?.[key]??''));
}
export function operationalEvent(meeting,previous=null,occurredAt=new Date().toISOString()){
 if(meeting?.kind!=='meeting'||!UUID.test(meeting.id))throw Error('A saved meeting UUID is required');
 const status=String(meeting.status||'Planned').toLowerCase();
 if(!STATUSES.has(status))throw Error('Unsupported appointment status');
 const start=new Date(meeting.startsAt.endsWith('Z')||/[+-]\d\d:\d\d$/.test(meeting.startsAt)?meeting.startsAt:meeting.startsAt+':00+08:00');
 const duration=Number(meeting.durationMinutes??60);
 if(!Number.isFinite(start.getTime())||!Number.isInteger(duration)||duration<15||duration>480)throw Error('Appointment time or duration is invalid');
 const category=meeting.category||'client_review',location=meeting.locationCategory||'other';
 if(!CATEGORIES.has(category)||!['office','online','other'].includes(location))throw Error('Use a generic appointment category and location');
 const version=(Number(previous?.operationalVersion)||0)+1;
 const type=status==='cancelled'?'appointment.cancelled':status==='completed'?'appointment.completed':previous?'appointment.updated':'appointment.created';
 return {schemaVersion:OPERATIONAL_SCHEMA_VERSION,eventId:meeting.id,origin:'ALFRED',company:'PERSONAL',type,version,occurredAt,
  startsAt:start.toISOString(),endsAt:new Date(start.getTime()+duration*60000).toISOString(),timezone:'Asia/Singapore',category,location,status};
}
export function validateOperationalEvent(event){
 if(!event||Object.keys(event).some(key=>!ALLOWED_KEYS.has(key))||event.schemaVersion!==1||!UUID.test(event.eventId)||event.origin!=='ALFRED'||event.company!=='PERSONAL'||!TYPES.has(event.type)||!Number.isSafeInteger(event.version)||event.version<1||!CATEGORIES.has(event.category)||!['office','online','other'].includes(event.location)||!STATUSES.has(event.status)||event.timezone!=='Asia/Singapore')throw Error('Invalid operational event');
 const start=Date.parse(event.startsAt),end=Date.parse(event.endsAt),occurred=Date.parse(event.occurredAt);
 if(!Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(occurred)||end<=start||end-start>480*60000)throw Error('Invalid appointment timestamps');
 if(event.type==='appointment.cancelled'&&event.status!=='cancelled'||event.type==='appointment.completed'&&event.status!=='completed')throw Error('Appointment event/status mismatch');
 return event;
}
export function applyOperationalEvents(current,event){
 validateOperationalEvent(event);
 if(current&&current.eventId!==event.eventId)throw Error('Appointment identity mismatch');
 if(current&&event.version<=current.version)return {state:'DUPLICATE_OR_OLD',event:current};
 if(current&&event.version!==current.version+1)return {state:'VERSION_GAP',event:current};
 if(!current&&event.version!==1)return {state:'VERSION_GAP',event:null};
 return {state:'APPLIED',event};
}

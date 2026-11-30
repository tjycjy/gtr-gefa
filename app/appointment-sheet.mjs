// Progressive-disclosure layout for the appointment form (#meetingForm). Layout only: every
// control keeps its name, value and validation, so saving, recurrence, exceptions and the
// privacy-filtered operational projection are unchanged. Native selects stay as the source of truth.
const DAYS=[['M','Monday'],['T','Tuesday'],['W','Wednesday'],['T','Thursday'],['F','Friday'],['S','Saturday'],['S','Sunday']];
const REPEAT_LABELS={none:'Never',daily:'Daily',weekly:'Weekly',monthly:'Monthly',yearly:'Yearly'};
const LOCATION_LABELS={office:'Office',online:'Online',other:'Other'};

function group(title,extraClass=''){const el=document.createElement('section');el.className=`appt-group ${extraClass}`.trim();if(title){const h=document.createElement('h3');h.className='appt-group-title';h.textContent=title;el.append(h)}return el}

// A segmented control mirroring a <select>; the select stays in the form (visually hidden).
export function segmentFromSelect(select,labels,ariaLabel){
 const seg=document.createElement('div');seg.className='segmented';seg.setAttribute('role','radiogroup');seg.setAttribute('aria-label',ariaLabel);
 const buttons=[...select.options].map(option=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','radio');b.dataset.value=option.value;b.textContent=labels[option.value]||option.textContent;b.onclick=()=>{select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));sync()};return b});
 const sync=()=>buttons.forEach(b=>{const on=b.dataset.value===select.value;b.setAttribute('aria-checked',String(on));b.setAttribute('aria-pressed',String(on));b.tabIndex=on?0:-1});
 seg.addEventListener('keydown',event=>{const i=buttons.indexOf(document.activeElement);const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[event.key];if(i<0||!step)return;event.preventDefault();const next=buttons[(i+step+buttons.length)%buttons.length];next.click();next.focus()});
 select.addEventListener('change',sync);seg.append(...buttons);select.classList.add('visually-hidden');select.tabIndex=-1;select.setAttribute('aria-hidden','true');sync();
 return seg;
}

export function enhanceAppointmentForm(form){
 if(!form||form.dataset.apptEnhanced)return;form.dataset.apptEnhanced='1';form.classList.add('appointment-form');
 // Resolve controls before moving anything: once moved into a detached group, form.querySelector cannot see them.
 const NAMES=['clientId','title','startsAt','durationMinutes','locationCategory','locationDetail','repeatFrequency','repeatInterval','repeatUntil','repeatCount','reminderMinutesBefore','category','status','notes','questions'];
 const fields=Object.fromEntries(NAMES.map(name=>[name,form.querySelector(`[name="${name}"]`)]));
 const field=name=>fields[name];const label=name=>fields[name]?.closest('label');
 const actions=form.querySelector('.form-actions'),privacy=[...form.querySelectorAll(':scope > p.fine')];

 const primary=group('');primary.classList.add('appt-primary');
 for(const name of ['clientId','title'])if(label(name))primary.append(label(name));
 const when=document.createElement('div');when.className='appt-row';for(const name of ['startsAt','durationMinutes'])if(label(name))when.append(label(name));primary.append(when);
 const duration=field('durationMinutes');
 if(duration){const chips=document.createElement('div');chips.className='segmented appt-duration';chips.setAttribute('role','group');chips.setAttribute('aria-label','Quick duration');
  const sync=()=>chips.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.minutes===String(duration.value))));
  for(const m of [30,45,60,90]){const b=document.createElement('button');b.type='button';b.dataset.minutes=String(m);b.textContent=`${m} min`;b.onclick=()=>{duration.value=String(m);duration.dispatchEvent(new Event('input',{bubbles:true}));sync()};chips.append(b)}
  duration.addEventListener('input',sync);sync();label('durationMinutes').after(chips)}
 const location=field('locationCategory');
 if(location){const wrap=document.createElement('div');wrap.className='appt-field';const caption=document.createElement('span');caption.className='appt-caption';caption.textContent='Location';wrap.append(caption,segmentFromSelect(location,LOCATION_LABELS,'Location'));label('locationCategory').classList.add('visually-hidden-label');wrap.append(label('locationCategory'));if(label('locationDetail')){label('locationDetail').classList.add('appt-location-detail');wrap.append(label('locationDetail'))}primary.append(wrap)}

 const repeat=group('Repeat');const freq=field('repeatFrequency');
 const advanced=document.createElement('div');advanced.className='appt-advanced';
 if(freq){label('repeatFrequency').classList.add('visually-hidden-label');repeat.append(segmentFromSelect(freq,REPEAT_LABELS,'Repeat'),label('repeatFrequency'))}
 const ends=document.createElement('div');ends.className='appt-row three';for(const name of ['repeatInterval','repeatUntil','repeatCount'])if(label(name))ends.append(label(name));
 const days=form.querySelector('fieldset:has([name=repeatWeekday])');
 if(days){days.classList.add('day-picker-set');const legend=days.querySelector('legend');if(legend)legend.textContent='Repeat on';const picker=document.createElement('div');picker.className='day-picker';
  [...days.querySelectorAll('label')].forEach((dayLabel,i)=>{const input=dayLabel.querySelector('input');input.setAttribute('aria-label',DAYS[i]?.[1]||dayLabel.textContent.trim());for(const node of [...dayLabel.childNodes])if(node.nodeType===3)node.remove();const s=document.createElement('span');s.setAttribute('aria-hidden','true');s.textContent=DAYS[i]?.[0]||'';dayLabel.append(s);picker.append(dayLabel)});
  days.append(picker);advanced.append(days)}
 advanced.append(ends);repeat.append(advanced);
 const syncRepeat=()=>{const on=freq&&freq.value!=='none';advanced.hidden=!on;if(days)days.hidden=freq?.value!=='weekly'};
 freq?.addEventListener('change',syncRepeat);syncRepeat();

 const more=document.createElement('details');more.className='appt-group appt-more';
 const summary=document.createElement('summary');summary.textContent='More options · reminder, category, status, notes';more.append(summary);
 const moreBody=document.createElement('div');moreBody.className='appt-more-body';
 for(const name of ['reminderMinutesBefore','category','status','notes','questions'])if(label(name))moreBody.append(label(name));
 moreBody.append(...privacy);more.append(moreBody);
 if([...more.querySelectorAll('textarea')].some(t=>t.value.trim()))more.open=true;

 form.prepend(primary,repeat,more);
 if(actions){actions.classList.add('appt-actions');form.append(actions)}
}

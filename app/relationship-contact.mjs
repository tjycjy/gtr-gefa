// Contact history stays inside each encrypted person record. A message is not
// meaningful contact unless the adviser explicitly marks it as such.
const DAY_MS = 86400000;
const validDay = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0,10) === value;
const dayNumber = value => Math.floor(Date.parse(`${value}T12:00:00Z`) / DAY_MS);

export function contactStatus(person, onDay, defaultInterval = 60) {
  if (!validDay(onDay)) throw new Error('A valid reporting date is required.');
  const interval = Number(person.contactIntervalDays ?? defaultInterval);
  if (!Number.isInteger(interval) || interval < 1 || interval > 3650) throw new Error('Contact interval must be 1–3650 days.');
  const contacts = (person.interactions || []).filter(item => item.countsTowardContact === true && validDay(item.date) && item.date <= onDay);
  const last = contacts.sort((a, b) => b.date.localeCompare(a.date))[0]?.date || null;
  const days = last ? dayNumber(onDay) - dayNumber(last) : null;
  const paused = person.contactPaused === true;
  const snoozed = validDay(person.contactSnoozeUntil) && person.contactSnoozeUntil >= onDay;
  const status = paused ? 'paused' : snoozed ? 'snoozed' : days === null ? 'unknown' : days >= interval ? 'overdue' : days >= interval - 7 ? 'due_soon' : 'current';
  return {status, lastMeaningfulContact: last, daysSinceContact: days, intervalDays: interval, daysRemaining: days === null ? null : Math.max(0, interval - days)};
}

export function appendInteraction(person, input) {
  if (!validDay(input.date)) throw new Error('Choose a valid interaction date.');
  if (!String(input.type || '').trim()) throw new Error('Choose an interaction type.');
  if (input.followUpDate && !validDay(input.followUpDate)) throw new Error('Choose a valid follow-up date.');
  const interaction = {
    id: input.id || crypto.randomUUID(), date: input.date, type: String(input.type).trim(),
    outcome: String(input.outcome || '').trim().slice(0, 120),
    note: String(input.note || '').trim().slice(0, 500),
    countsTowardContact: input.countsTowardContact === true,
    nextAction: String(input.nextAction || '').trim().slice(0, 200),
    followUpDate: input.followUpDate || null
  };
  if ((person.interactions || []).some(item => item.id === interaction.id)) throw new Error('Interaction already exists.');
  return {...person, interactions: [...(person.interactions || []), interaction],
    ...(interaction.nextAction ? {nextAction: interaction.nextAction} : {}),
    ...(interaction.followUpDate ? {followUp: interaction.followUpDate} : {})};
}

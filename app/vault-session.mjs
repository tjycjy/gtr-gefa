export const AUTO_LOCK_SETTINGS_ID = '50c389b7-b833-4521-b747-5733ff83a345';
export const DEFAULT_LOCK_MINUTES = 15;
export function lockMinutes(value) {
  const minutes=Number(value);
  if (![5,15,30,60].includes(minutes)) throw new Error('Choose a supported auto-lock interval.');
  return minutes;
}
export function sessionExpired(lastActivity,now,minutes=DEFAULT_LOCK_MINUTES) {
  return Number.isFinite(lastActivity)&&Number.isFinite(now)&&now-lastActivity>=lockMinutes(minutes)*60_000;
}

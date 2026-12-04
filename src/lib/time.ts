export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
const TZ = 'America/New_York';

/** Dec 4, 2026, 9:00 AM ET (EST = UTC-5) */
export const SEED_NOW = Date.UTC(2026, 11, 4, 14, 0, 0);

export function fmtClock(ms: number): string {
  const d = new Date(ms);
  const day = d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
  return `${day}, ${time}`;
}
export function fmtDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
}
export function fmtDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' })}`;
}
export function daysBetween(from: number, to: number): number {
  return Math.max(0, Math.floor((to - from) / DAY));
}
export function fmtIdle(days: number): string {
  if (days === 0) return 'Today';
  return days === 1 ? '1 day' : `${days} days`;
}
export function relDay(at: number, now: number): string {
  const d = daysBetween(at, now);
  if (d === 0) return 'today';
  if (d === 1) return 'yesterday';
  return `${d} days ago`;
}

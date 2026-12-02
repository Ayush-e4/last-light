/** What the sun is doing at a cam right now, in words a caption can use. */
import { nextGoldenHour, nextSunset } from '@/sun';

const MINUTE = 60_000;

export type SunStatus =
  /** Golden hour, sun still up: it sets at [sunset]. */
  | { kind: 'golden'; sunset: number }
  /** Golden hour after sunset: the glow lasts until [ends]. */
  | { kind: 'afterglow'; ends: number }
  /** Golden hour hasn't started; it does at [starts]. */
  | { kind: 'waiting'; starts: number }
  /** No golden hour in the next couple of days (polar day or night). */
  | { kind: 'none' };

export function sunStatus(now: number, lat: number, lon: number): SunStatus {
  const window = nextGoldenHour(now, lat, lon);
  if (!window) return { kind: 'none' };
  if (window.start > now) return { kind: 'waiting', starts: window.start };
  const sunset = nextSunset(now, lat, lon);
  if (sunset !== null && sunset <= window.end) return { kind: 'golden', sunset };
  return { kind: 'afterglow', ends: window.end };
}

/** "45 min", "3 h 20 min", "under a minute". */
export function formatSpan(ms: number): string {
  const minutes = Math.round(ms / MINUTE);
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function describeStatus(status: SunStatus, now: number): string {
  switch (status.kind) {
    case 'golden':
      return `Golden hour now · sun sets in ${formatSpan(status.sunset - now)}`;
    case 'afterglow':
      return `Afterglow · fades in ${formatSpan(status.ends - now)}`;
    case 'waiting':
      return `Golden hour in ${formatSpan(status.starts - now)}`;
    case 'none':
      return 'No sunset here for now';
  }
}

/** What the sun is doing at a cam right now, in words a caption can use. */
import { skyLabel } from '@/sky/score';
import { nextGoldenHour, nextSunset } from '@/sun';
import type { CamStatus, SunsetSky } from './api';

const MINUTE = 60_000;
/** A forecast further than this from now is for some other sunset. */
const SKY_RELEVANT = 18 * 60 * MINUTE;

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

/** "Sky looks vivid tonight", for a forecast that's for the coming (or just-passed) sunset. */
export function describeSky(sky: SunsetSky | null, now: number): string | null {
  if (!sky || Math.abs(sky.at - now) > SKY_RELEVANT) return null;
  const label = skyLabel(sky.score);
  return sky.at >= now ? `Sky forecast: ${label}` : `Sky was forecast ${label}`;
}

/** The time at the cam, like "6:42 pm", or null without a time zone. */
export function localTime(now: number, timezone: string | null): string | null {
  if (!timezone) return null;
  try {
    return new Intl.DateTimeFormat('en', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone,
    })
      .format(now)
      .toLowerCase();
  } catch {
    return null; // A zone this browser doesn't know.
  }
}

export function describeStream(status: CamStatus): string | null {
  if (status === 'live') return 'Live';
  if (status === 'offline' || status === 'blocked') return 'Stream offline right now';
  return null;
}

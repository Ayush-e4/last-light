/**
 * The catalogue brought up to date by the API: which cams are live, on which video, and how
 * their sunset sky looks. Without the API (offline, or not running) the site still works from
 * the catalogue alone, with every cam's status unknown.
 */
import { parseCamsResponse, type CamState, type CamStatus, type SunsetSky } from './api';
import type { Cam } from './catalog';

export interface LiveCam extends Cam {
  status: CamStatus;
  sky: SunsetSky | null;
  timezone: string | null;
}

/** Where the API is: the configured URL, the local worker in development, or nowhere. */
export function apiBase(configured: string | undefined, hostname: string): string | null {
  if (configured) return configured.replace(/\/+$/, '');
  return hostname === 'localhost' || hostname === '127.0.0.1' ? 'http://127.0.0.1:8787' : null;
}

/** The catalogue with whatever the API knows laid over it, in catalogue order. */
export function mergeLive(catalogue: readonly Cam[], states: readonly CamState[]): LiveCam[] {
  const byId = new Map(states.map((state) => [state.id, state]));
  return catalogue.map((cam) => {
    const state = byId.get(cam.id);
    return {
      ...cam,
      video: state?.video ?? cam.video,
      status: state?.status ?? 'unknown',
      sky: state?.sky ?? null,
      timezone: state?.timezone ?? null,
    };
  });
}

/** The cams' live state from the API at [base]. Throws if it can't be had. */
export async function fetchCamStates(base: string, signal?: AbortSignal): Promise<CamState[]> {
  const response = await fetch(`${base}/api/cams`, { signal });
  if (!response.ok) throw new Error(`The API answered HTTP ${response.status}`);
  const body = parseCamsResponse(await response.json());
  if (!body) throw new Error('The API sent something that isn’t a cam list');
  return body.cams;
}

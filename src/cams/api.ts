/**
 * The contract between the site and the API for GET /api/cams. The worker produces it; the site
 * checks every field before trusting it, since it comes over the network.
 */

export type CamStatus = 'unknown' | 'live' | 'offline' | 'blocked';

export interface SunsetSky {
  /** The sunset the forecast is for, ms since the epoch. */
  at: number;
  /** 0 (grey) to 1 (vivid). */
  score: number;
  low: number;
  mid: number;
  high: number;
  rain: number;
  /** Low cloud on the sunward light path, percent. */
  horizon: number;
}

/** What the site needs on top of the catalogue it already ships: is each cam up, and on which video. */
export interface CamState {
  id: string;
  video: string;
  status: CamStatus;
  /** When the stream was last checked / last seen live, in ms since the epoch. */
  checkedAt: number | null;
  liveAt: number | null;
  /** IANA time zone, once the first forecast has arrived. */
  timezone: string | null;
  /** The forecast sky at the cam's next (or just-passed) sunset. */
  sky: SunsetSky | null;
}

export interface CamsResponse {
  generatedAt: number;
  cams: CamState[];
}

const STATUSES: ReadonlySet<string> = new Set(['unknown', 'live', 'offline', 'blocked']);
const VIDEO = /^[\w-]{11}$/;

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const numberOrNull = (value: unknown): number | null => (isNumber(value) ? value : null);

function parseSky(value: unknown): SunsetSky | null {
  if (!isObject(value) || !isNumber(value.at) || !isNumber(value.score)) return null;
  const layer = (key: string) => (isNumber(value[key]) ? value[key] : 0);
  return {
    at: value.at,
    score: Math.min(1, Math.max(0, value.score)),
    low: layer('low'),
    mid: layer('mid'),
    high: layer('high'),
    rain: layer('rain'),
    horizon: layer('horizon'),
  };
}

function parseState(value: unknown): CamState | null {
  if (!isObject(value)) return null;
  const { id, video, status, timezone } = value;
  if (typeof id !== 'string' || typeof video !== 'string' || !VIDEO.test(video)) return null;
  if (typeof status !== 'string' || !STATUSES.has(status)) return null;
  return {
    id,
    video,
    status: status as CamStatus,
    checkedAt: numberOrNull(value.checkedAt),
    liveAt: numberOrNull(value.liveAt),
    timezone: typeof timezone === 'string' && timezone.length > 0 ? timezone : null,
    sky: parseSky(value.sky),
  };
}

/** The cams in a /api/cams body, skipping any malformed entry; null if the body isn't one. */
export function parseCamsResponse(body: unknown): CamsResponse | null {
  if (!isObject(body) || !Array.isArray(body.cams)) return null;
  const cams = body.cams.map(parseState).filter((cam): cam is CamState => cam !== null);
  return { generatedAt: numberOrNull(body.generatedAt) ?? 0, cams };
}

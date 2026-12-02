/**
 * The audience channel's messages, shared by the site and the API.
 *
 * Browser to server: {"type":"watch","cam":"santa-monica"} (or "cam": null to stop).
 * Server to browser: {"type":"audience","total":1204,"cams":{"santa-monica":38}}.
 */

export interface WatchMessage {
  type: 'watch';
  cam: string | null;
}

export interface AudienceMessage {
  type: 'audience';
  /** Everyone connected, whether or not they're watching a cam. */
  total: number;
  /** Viewers per cam; cams with nobody are left out. */
  cams: Record<string, number>;
}

export function watchMessage(cam: string | null): string {
  return JSON.stringify({ type: 'watch', cam } satisfies WatchMessage);
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** An audience message from the server, or null for anything else. */
export function parseAudience(data: unknown): AudienceMessage | null {
  if (typeof data !== 'string') return null;
  let message: unknown;
  try {
    message = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof message !== 'object' || message === null) return null;
  const { type, total, cams } = message as Record<string, unknown>;
  if (type !== 'audience' || !isCount(total) || typeof cams !== 'object' || cams === null) {
    return null;
  }
  const counts: Record<string, number> = {};
  for (const [id, count] of Object.entries(cams)) {
    if (isCount(count)) counts[id] = count;
  }
  return { type: 'audience', total, cams: counts };
}

/** "38 watching", or "Just you watching" when it's only you. */
export function describeWatching(count: number): string {
  return count <= 1 ? 'Just you watching' : `${count.toLocaleString('en')} watching`;
}

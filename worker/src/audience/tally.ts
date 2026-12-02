/**
 * The audience protocol and counting, free of the Workers runtime so it can be tested anywhere.
 *
 * Browser to server: {"type":"watch","cam":"santa-monica"} (or "cam": null to stop).
 * Server to browser: {"type":"audience","total":1204,"cams":{"santa-monica":38}}.
 * Nothing about a viewer is kept beyond which cam their open socket is on.
 */

export interface Viewer {
  cam: string | null;
}

export interface AudienceMessage {
  type: 'audience';
  /** Everyone connected, whether or not they've picked a cam. */
  total: number;
  /** Viewers per cam; cams with nobody are left out. */
  cams: Record<string, number>;
}

/** Longest message worth reading; a watch message is well under this. */
const MAX_MESSAGE = 200;

/**
 * The cam a message asks to watch: an id from [known], null to stop watching, or undefined if
 * the message isn't a valid watch request (which is then ignored).
 */
export function parseWatch(
  message: string | ArrayBuffer,
  known: ReadonlySet<string>,
): string | null | undefined {
  if (typeof message !== 'string' || message.length > MAX_MESSAGE) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(message);
  } catch {
    return undefined;
  }
  if (!data || typeof data !== 'object') return undefined;
  const { type, cam } = data as { type?: unknown; cam?: unknown };
  if (type !== 'watch') return undefined;
  if (cam === null) return null;
  return typeof cam === 'string' && known.has(cam) ? cam : undefined;
}

export function tally(viewers: Iterable<Viewer | null>): AudienceMessage {
  const cams: Record<string, number> = {};
  let total = 0;
  for (const viewer of viewers) {
    total++;
    if (viewer?.cam) cams[viewer.cam] = (cams[viewer.cam] ?? 0) + 1;
  }
  return { type: 'audience', total, cams };
}

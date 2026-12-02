/**
 * Reading YouTube's public pages: a watch page says whether a video is live and embeddable; a
 * channel's streams tab lists its live streams. Both embed their data as JSON in the HTML.
 */

export type VideoState =
  | { kind: 'live'; title: string }
  /** The stream exists but isn't live now (ended, or a replay). */
  | { kind: 'ended'; title: string }
  /** Live, but its owner doesn't allow embedding. */
  | { kind: 'blocked'; title: string }
  /** Removed, private, or otherwise unplayable. */
  | { kind: 'gone' }
  /** The page didn't say (a consent wall, a rate limit, a layout change). Try again later. */
  | { kind: 'unknown' };

export interface LiveStream {
  video: string;
  title: string;
}

/** The end (exclusive) of the JSON object starting at [open], respecting strings and escapes. */
function objectEnd(text: string, open: number): number {
  let depth = 0;
  let inString = false;
  for (let i = open; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (char === '\\') i++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return i + 1;
  }
  return -1;
}

/**
 * The page data YouTube calls [name] (like ytInitialData), if present. Older pages assign it
 * in an inline script; newer ones put it in a JSON script element (id yt-initial-data).
 */
function embeddedJson(html: string, name: string): unknown {
  const assigned = html.indexOf(`var ${name} = {`);
  if (assigned >= 0) {
    const open = html.indexOf('{', assigned);
    const end = objectEnd(html, open);
    return end < 0 ? null : parse(html.slice(open, end));
  }
  const id = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  const element = html.indexOf(`<script id="${id}" type="application/json"`);
  if (element < 0) return null;
  const open = html.indexOf('>', element) + 1;
  const close = html.indexOf('</script>', open);
  return close < 0 ? null : parse(html.slice(open, close));
}

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Walks [node] and calls [visit] for every value stored under [key]. */
function each(node: unknown, key: string, visit: (value: unknown) => void): void {
  if (Array.isArray(node)) {
    for (const item of node) each(item, key, visit);
  } else if (node && typeof node === 'object') {
    for (const [name, value] of Object.entries(node)) {
      if (name === key) visit(value);
      each(value, key, visit);
    }
  }
}

function field(node: unknown, ...path: string[]): unknown {
  let current = node;
  for (const name of path) {
    if (!current || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[name];
  }
  return current;
}

export function parseWatchPage(html: string): VideoState {
  const player = embeddedJson(html, 'ytInitialPlayerResponse');
  if (!player) return { kind: 'unknown' };
  const status = field(player, 'playabilityStatus', 'status');
  if (status === 'ERROR' || status === 'LOGIN_REQUIRED' || status === 'UNPLAYABLE') {
    return { kind: 'gone' };
  }
  if (status !== 'OK') return { kind: 'unknown' };
  const title = String(field(player, 'videoDetails', 'title') ?? '');
  const live =
    field(
      player,
      'microformat',
      'playerMicroformatRenderer',
      'liveBroadcastDetails',
      'isLiveNow',
    ) === true;
  if (!live) return { kind: 'ended', title };
  const embeddable = field(player, 'playabilityStatus', 'playableInEmbed');
  return embeddable === false ? { kind: 'blocked', title } : { kind: 'live', title };
}

/** The live streams listed on a channel's streams tab (or a search page), in the order shown. */
export function parseChannelStreams(html: string): LiveStream[] | null {
  const data = embeddedJson(html, 'ytInitialData');
  if (!data) return null;
  const streams: LiveStream[] = [];
  const seen = new Set<string>();
  const add = (video: unknown, title: unknown) => {
    if (typeof video !== 'string' || typeof title !== 'string' || seen.has(video)) return;
    seen.add(video);
    streams.push({ video, title });
  };
  // Current layout: lockup view models with a LIVE thumbnail badge.
  each(data, 'lockupViewModel', (lockup) => {
    let live = false;
    each(lockup, 'thumbnailBadgeViewModel', (badge) => {
      if (field(badge, 'badgeStyle') === 'THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE') live = true;
    });
    if (live) {
      add(
        field(lockup, 'contentId'),
        field(lockup, 'metadata', 'lockupMetadataViewModel', 'title', 'content'),
      );
    }
  });
  // Older layout (and search results): video renderers marked live by a time-status overlay
  // or a "LIVE NOW" badge.
  each(data, 'videoRenderer', (renderer) => {
    let live = false;
    each(renderer, 'thumbnailOverlayTimeStatusRenderer', (overlay) => {
      if (field(overlay, 'style') === 'LIVE') live = true;
    });
    each(renderer, 'metadataBadgeRenderer', (badge) => {
      if (field(badge, 'style') === 'BADGE_STYLE_TYPE_LIVE_NOW') live = true;
    });
    const runs = field(renderer, 'title', 'runs');
    const title = Array.isArray(runs)
      ? runs.map((run) => field(run, 'text') ?? '').join('')
      : undefined;
    if (live) add(field(renderer, 'videoId'), title);
  });
  return streams;
}

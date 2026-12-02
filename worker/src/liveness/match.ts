/**
 * Recognising a cam's stream after its channel restarts it under a new video id. Channels often
 * run several cams at once, so we match on the title rather than take whatever is live.
 */
import type { LiveStream } from '../youtube/pages';

/** Words every cam title has, which say nothing about which cam it is. */
const NOISE = new Set(
  'live cam camera webcam stream streaming 24 7 247 4k hd uhd 2160p 1080p ultra hd now view views the a an of in at from on and with by'.split(
    ' ',
  ),
);

function words(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 1 && !NOISE.has(word)),
  );
}

/** Jaccard similarity of two titles' meaningful words, from 0 to 1. */
export function titleSimilarity(a: string, b: string): number {
  const left = words(a);
  const right = words(b);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared++;
  return shared / (left.size + right.size - shared);
}

/** How alike two titles must be to count as the same cam. */
export const SAME_CAM = 0.5;

/**
 * The stream that is most likely this cam's new one, or null. [taken] holds video ids other
 * cams already use; [soleCam] says this is the only cam we list from the channel, in which case
 * a single live stream there is taken even without a title to compare.
 */
export function pickReplacement(
  streams: readonly LiveStream[],
  lastTitle: string | null,
  taken: ReadonlySet<string>,
  soleCam: boolean,
): LiveStream | null {
  const free = streams.filter((stream) => !taken.has(stream.video));
  if (lastTitle) {
    let best: LiveStream | null = null;
    let bestScore = SAME_CAM;
    for (const stream of free) {
      const score = titleSimilarity(lastTitle, stream.title);
      if (score >= bestScore) {
        best = stream;
        bestScore = score;
      }
    }
    if (best) return best;
  }
  return soleCam && free.length === 1 ? (free[0] ?? null) : null;
}

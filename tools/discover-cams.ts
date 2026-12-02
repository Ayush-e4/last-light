/**
 * Finds candidate sunset cams: searches YouTube's live results for each query, keeps streams
 * that are live now and allowed to play embedded, and skips ones already in the catalogue.
 * The output is a shortlist for a person to check (does it face the sunset, is there sky?),
 * never something to add blindly.
 *
 *   node tools/discover-cams.ts "live beach cam goa" "dubai live cam" > candidates.json
 */
import { readFileSync } from 'node:fs';
import { parseChannelStreams, parseWatchPage } from '../worker/src/youtube/pages.ts';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; LastLight/1.0; +https://github.com/Ayush-e4/last-light)',
  'Accept-Language': 'en-US,en;q=0.9',
  Cookie: 'SOCS=CAI; CONSENT=YES+1',
};
/** YouTube's "Live" search filter. */
const LIVE_FILTER = 'EgJAAQ%3D%3D';
/** Pause between requests, to stay a polite, occasional visitor. */
const PAUSE = 2000;
/** Streams that are live but aren't a camera on a place: music, ambience, games, news. */
const NOT_A_CAM =
  /\b(music|mix|lofi|lo-fi|relax\w*|sleep|asmr|radio|news|gaming|game|playlist|meditation|ambien\w*|chill\w*|study|aurora|volcano|wildlife|animal|bird|eagle|zoo)\b/i;

interface Candidate {
  query: string;
  video: string;
  title: string;
  channel: string | null;
  description: string;
}

const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE));

async function page(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { headers: HEADERS });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

function known(): Set<string> {
  const data = JSON.parse(readFileSync('data/cams.json', 'utf8')) as { cams: { video: string }[] };
  return new Set(data.cams.map((cam) => cam.video));
}

async function main(queries: string[]) {
  if (queries.length === 0) {
    console.error('Give one or more search queries.');
    process.exit(1);
  }
  const skip = known();
  const found: Candidate[] = [];
  for (const query of queries) {
    const search = await page(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=${LIVE_FILTER}`,
    );
    const streams = search ? (parseChannelStreams(search) ?? []) : [];
    console.error(`${query}: ${streams.length} live results`);
    await pause();
    for (const stream of streams.slice(0, 12)) {
      if (skip.has(stream.video) || NOT_A_CAM.test(stream.title)) continue;
      skip.add(stream.video);
      const html = await page(`https://www.youtube.com/watch?v=${stream.video}`);
      await pause();
      if (!html || parseWatchPage(html).kind !== 'live') continue;
      const channel = /"channelId":"(UC[\w-]{22})"/.exec(html)?.[1] ?? null;
      const description = /"shortDescription":"((?:[^"\\]|\\.){0,400})/.exec(html)?.[1] ?? '';
      found.push({ query, video: stream.video, title: stream.title, channel, description });
    }
  }
  console.log(JSON.stringify(found, null, 2));
}

await main(process.argv.slice(2));

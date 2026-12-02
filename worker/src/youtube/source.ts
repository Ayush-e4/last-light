/** Where liveness comes from: YouTube's public pages, fetched politely. */
import { parseChannelStreams, parseWatchPage, type LiveStream, type VideoState } from './pages';

export interface LiveSource {
  video(id: string): Promise<VideoState>;
  /** The channel's live streams, or null if the page couldn't be read. */
  channelStreams(channel: string): Promise<LiveStream[] | null>;
}

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; LastLight/1.0; +https://github.com/Ayush-e4/last-light)',
  'Accept-Language': 'en-US,en;q=0.9',
  // Skip the EU cookie-consent interstitial, which hides the page data.
  Cookie: 'SOCS=CAI; CONSENT=YES+1',
};

export function youtubePages(fetchPage: typeof fetch = fetch): LiveSource {
  const text = async (url: string) => {
    const response = await fetchPage(url, { headers: HEADERS, redirect: 'follow' });
    return response.ok ? response.text() : null;
  };
  return {
    async video(id) {
      const html = await text(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}`);
      return html ? parseWatchPage(html) : { kind: 'unknown' };
    },
    async channelStreams(channel) {
      const html = await text(
        `https://www.youtube.com/channel/${encodeURIComponent(channel)}/streams`,
      );
      return html ? parseChannelStreams(html) : null;
    },
  };
}

import { describe, expect, it } from 'vitest';
import { streamsPage, watchPage } from '../test/youtube';
import { parseChannelStreams, parseWatchPage } from './pages';

describe('parseWatchPage', () => {
  it('reads a live, embeddable stream', () => {
    expect(parseWatchPage(watchPage({ title: 'Siesta Key Beach - LIVE' }))).toEqual({
      kind: 'live',
      title: 'Siesta Key Beach - LIVE',
    });
  });

  it('tells ended, blocked and gone apart', () => {
    expect(parseWatchPage(watchPage({ live: false, title: 'x' })).kind).toBe('ended');
    expect(parseWatchPage(watchPage({ embeddable: false })).kind).toBe('blocked');
    expect(parseWatchPage(watchPage({ status: 'ERROR' })).kind).toBe('gone');
    expect(parseWatchPage(watchPage({ status: 'LOGIN_REQUIRED' })).kind).toBe('gone');
  });

  it("says unknown when the page doesn't carry the data", () => {
    expect(parseWatchPage('<html>Before you continue to YouTube</html>').kind).toBe('unknown');
    expect(parseWatchPage('var ytInitialPlayerResponse = {"broken": ;</script>').kind).toBe(
      'unknown',
    );
    expect(parseWatchPage(watchPage({ status: 'LIVE_STREAM_OFFLINE' })).kind).toBe('unknown');
  });

  it('copes with braces and quotes inside strings', () => {
    const page = watchPage({ title: 'Cam {"north"} \\ view' });
    expect(parseWatchPage(page)).toEqual({ kind: 'live', title: 'Cam {"north"} \\ view' });
  });
});

describe('parseChannelStreams', () => {
  it('lists only the live streams, in order', () => {
    const page = streamsPage([
      { video: 'aaaaaaaaaaa', title: 'Waikiki Beach LIVE Cam', live: true },
      { video: 'bbbbbbbbbbb', title: 'Yesterday’s sunset', live: false },
      { video: 'ccccccccccc', title: 'Kaanapali Beach Cam', live: true },
    ]);
    expect(parseChannelStreams(page)).toEqual([
      { video: 'aaaaaaaaaaa', title: 'Waikiki Beach LIVE Cam' },
      { video: 'ccccccccccc', title: 'Kaanapali Beach Cam' },
    ]);
  });

  it('is null for a page without data and empty for a channel with nothing live', () => {
    expect(parseChannelStreams('<html></html>')).toBeNull();
    expect(parseChannelStreams(streamsPage([]))).toEqual([]);
  });
});

describe('pages in the newer layout', () => {
  it('reads data from a JSON script element and live-now badges, as search results use', () => {
    const data = {
      contents: [
        {
          videoRenderer: {
            videoId: 'aaaaaaaaaaa',
            title: { runs: [{ text: 'Goa beach ' }, { text: 'live' }] },
            badges: [{ metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_LIVE_NOW' } }],
          },
        },
        {
          videoRenderer: {
            videoId: 'bbbbbbbbbbb',
            title: { runs: [{ text: 'Yesterday’s sunset' }] },
            badges: [],
          },
        },
      ],
    };
    const html = `<html><script id="yt-initial-data" type="application/json" nonce="x">${JSON.stringify(
      data,
    )}</script><script>var ytDataEl = 1;</script></html>`;
    expect(parseChannelStreams(html)).toEqual([{ video: 'aaaaaaaaaaa', title: 'Goa beach live' }]);
  });

  it('is null when the element holds broken JSON', () => {
    const html = '<script id="yt-initial-data" type="application/json">{"contents": [</script>';
    expect(parseChannelStreams(html)).toBeNull();
  });
});

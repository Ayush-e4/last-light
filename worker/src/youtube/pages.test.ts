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
